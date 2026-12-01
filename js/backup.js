"use strict";
/* ============================================================
   KIRA – Sicherung (Export/Import) und Sync über den eigenen Server
   ============================================================ */

/* Gemeinsame Listen, die gesichert und synchronisiert werden */
const SYNC_COLS = {
  shop:      { get: () => shop,      set: v => { shop = v;      store.set("shop", shop);           renderShop(); } },
  plan:      { get: () => plan,      set: v => { plan = v;      store.set("plan", plan);           renderPlan(); renderSide(); } },
  recipes:   { get: () => book,      set: v => { book = v;      store.set("recipes", book);        renderBook(); } },
  reminders: { get: () => reminders, set: v => { reminders = v; store.set("reminders", reminders); renderReminders(); renderSide(); } },
  pantry:    { get: () => pantry,    set: v => { pantry = v;    store.set("pantry", pantry);       renderPantry(); renderSide(); } },
  notes:     { get: () => notes,     set: v => { notes = v;     store.set("notes", notes);         renderNotes(); renderSide(); } },
  memory:    { get: () => memory,    set: v => { memory = v;    store.set("memory", memory);       renderMemory(); } },
  timetable: { get: () => timetable, set: v => { timetable = v; store.set("timetable", timetable); renderSchool(); } },
  letters:   { get: () => letters,   set: v => { letters = v;   store.set("letters", letters);     renderSchool(); renderSide(); } }
};
const SECRET_KEYS = ["key", "openaiKey", "elevenKey", "todoistToken", "haToken", "serverToken", "pin", "pvKey", "ntfyTopic", "hubKey", "hubTopic"];

/* ---------------- Export / Import ---------------- */
function exportBackup(withSecrets) {
  const settings = JSON.parse(JSON.stringify(S));
  if (!withSecrets) SECRET_KEYS.forEach(k => { delete settings[k]; });
  const data = { app: "KIRA", version: 4, exported: new Date().toISOString(), withSecrets: !!withSecrets, settings, usage };
  for (const [k, c] of Object.entries(SYNC_COLS)) data[k] = c.get();
  downloadFile("kira-sicherung-" + todayIso() + ".json", JSON.stringify(data, null, 2));
}
async function importBackup(file) {
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { infoDialog("Ungültige Datei", ["Das ist keine KIRA-Sicherung (JSON)."]); return; }
  if (data.app !== "KIRA") { infoDialog("Ungültige Datei", ["Das ist keine KIRA-Sicherung."]); return; }
  const counts = Object.keys(SYNC_COLS).map(k => Array.isArray(data[k]) ? data[k].length + " " + k : data[k] ? Object.keys(data[k]).length + " " + k : null).filter(Boolean).join(", ");
  const ok = await confirmDialog("Sicherung wiederherstellen?",
    "Stand " + new Date(data.exported).toLocaleString("de-AT") + " · " + counts + ". Die aktuellen Listen und Einstellungen werden ersetzt" +
    (data.withSecrets ? "." : " (deine Schlüssel und die PIN bleiben erhalten)."), "Wiederherstellen");
  if (!ok) return;
  const keep = {}; SECRET_KEYS.forEach(k => { keep[k] = S[k]; });
  const next = Object.assign({}, JSON.parse(JSON.stringify(DEFAULTS)), data.settings || {});
  if (!data.withSecrets) Object.assign(next, keep);
  store.set("settings", next);
  if (data.usage) store.set("usage", data.usage);
  for (const k of Object.keys(SYNC_COLS)) if (data[k] != null) store.set(k, data[k]);
  location.reload();
}
$("backupExport").addEventListener("click", () => exportBackup($("backupSecrets").checked));
$("backupImport").addEventListener("click", () => $("backupFile").click());
$("backupFile").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) importBackup(f); });

/* ---------------- Sync über den eigenen Server ---------------- */
let syncMeta = store.get("syncMeta", {});   // { col: Zeitstempel der letzten lokalen Änderung }
let syncSynced = store.get("syncSynced", {}); // { col: Stand, der zuletzt mit dem Server übereinstimmte }
let syncBase = store.get("syncBase", {});     // { col: IDs/Schlüssel beim letzten Abgleich } – erkennt Löschungen

/* Zusammenführen statt Überschreiben, wenn beide Seiten geändert haben
   (z. B. Mama setzt am Handy Milch auf die Liste, während am Tablet Brot dazukommt) */
function syncIds(v) { return Array.isArray(v) ? v.map(x => x && x.id).filter(Boolean) : (v && typeof v === "object" ? Object.keys(v) : []); }
function mergeCol(local, remote, baseIds) {
  const base = new Set(baseIds || []);
  if (Array.isArray(local) && Array.isArray(remote)) {
    const lMap = new Map(local.filter(x => x && x.id).map(x => [x.id, x]));
    const rIds = new Set(remote.map(x => x && x.id));
    const out = [];
    for (const r of remote) {
      if (!r || !r.id) { out.push(r); continue; }
      if (base.has(r.id) && !lMap.has(r.id)) continue;            // hier gelöscht
      out.push(lMap.has(r.id) ? lMap.get(r.id) : r);               // auf beiden Seiten: hiesige Fassung
    }
    for (const l of local) if (l && l.id && !rIds.has(l.id) && !base.has(l.id)) out.push(l);   // hier neu
    return out;
  }
  if (local && remote && typeof local === "object" && typeof remote === "object") {
    const out = {};
    for (const k of Object.keys(remote)) { if (base.has(k) && !(k in local)) continue; out[k] = k in local ? local[k] : remote[k]; }
    for (const k of Object.keys(local)) if (!(k in remote) && !base.has(k)) out[k] = local[k];
    return out;
  }
  return local;
}
let syncTimer = null, syncBusy = false, syncApplying = false, syncInfo = "";

function syncReady() { return !!(S.serverSync && S.serverUrl && S.serverToken); }
function markDirty(col) {
  if (syncApplying) return;
  syncMeta[col] = Date.now(); store.set("syncMeta", syncMeta);
  if (typeof hubChanged === "function") hubChanged();
  if (syncReady()) { clearTimeout(syncTimer); syncTimer = setTimeout(() => syncNow(), 2500); }
}
async function serverFetch(path, opts) {
  const r = await fetch(S.serverUrl.replace(/\/+$/, "") + path, Object.assign({}, opts || {}, {
    headers: Object.assign({ "content-type": "application/json", "x-kira-token": S.serverToken }, (opts && opts.headers) || {}) }));
  if (!r.ok) { let m = "HTTP " + r.status; try { const j = await r.json(); m = (j.error && j.error.message) || m; } catch (e) {} throw new Error(m); }
  return r.json();
}
async function syncNow() {
  if (!syncReady() || syncBusy) return;
  syncBusy = true;
  try {
    // 1. Neuere Stände vom Server übernehmen
    const remote = (await serverFetch("/sync")).data || {};
    syncApplying = true;
    for (const [k, c] of Object.entries(SYNC_COLS)) {
      const r = remote[k];
      if (!r || (r.ts || 0) <= (syncSynced[k] || 0)) continue;           // am Server nichts Neues
      const localDirty = (syncMeta[k] || 0) > (syncSynced[k] || 0);
      if (localDirty) { c.set(mergeCol(c.get(), r.value, syncBase[k])); syncMeta[k] = Math.max(Date.now(), (r.ts || 0) + 1); }   // beide geändert → zusammenführen
      else { c.set(r.value); syncMeta[k] = r.ts; syncSynced[k] = r.ts; syncBase[k] = syncIds(r.value); }
    }
    syncApplying = false;
    store.set("syncMeta", syncMeta);
    // 2. Eigene neuere Stände hochladen (auch Listen, die der Server noch gar nicht kennt)
    const up = {};
    for (const [k, c] of Object.entries(SYNC_COLS)) {
      const rts = (remote[k] && remote[k].ts) || 0, v = c.get();
      if (!remote[k] && !syncMeta[k] && syncIds(v).length) syncMeta[k] = Date.now();
      if ((syncMeta[k] || 0) > rts) up[k] = { ts: syncMeta[k], value: v };
    }
    if (Object.keys(up).length) await serverFetch("/sync", { method: "PUT", body: JSON.stringify({ data: up }) });
    for (const [k, c] of Object.entries(SYNC_COLS)) {
      const ts = up[k] ? up[k].ts : remote[k] && remote[k].ts;
      if (ts && (syncMeta[k] || 0) <= ts) { syncSynced[k] = ts; syncBase[k] = syncIds(c.get()); }
    }
    store.set("syncSynced", syncSynced); store.set("syncBase", syncBase); store.set("syncMeta", syncMeta);
    syncInfo = "✓ Synchronisiert um " + new Date().toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" });
  } catch (e) {
    syncApplying = false;
    syncInfo = "⚠️ Sync: " + (e.message === "Failed to fetch" ? "Server nicht erreichbar" : e.message);
  }
  syncBusy = false;
  if ($("srvResult") && $("settings").classList.contains("open")) $("srvResult").textContent = syncInfo;
}
setInterval(() => { if (syncReady() && !document.hidden) syncNow(); }, 60000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && syncReady()) syncNow(); });

$("srvTest").addEventListener("click", async () => {
  const saved = { u: S.serverUrl, t: S.serverToken };
  S.serverUrl = $("sSrvUrl").value.trim(); S.serverToken = $("sSrvToken").value.trim();
  $("srvResult").textContent = "Teste …";
  try {
    if (!/^https:\/\//.test(S.serverUrl)) throw new Error("Die Adresse muss mit https:// beginnen.");
    const h = await serverFetch("/health");
    $("srvResult").textContent = "✅ Server erreichbar – Claude-Weiterleitung: " + (h.claude ? "bereit" : "kein Anthropic-Key hinterlegt") + " · Sync-Speicher: " + (h.sync ? "bereit" : "KV-Speicher fehlt") + ".";
  } catch (e) { $("srvResult").textContent = "❌ " + (e.message === "Failed to fetch" ? "Nicht erreichbar (Adresse oder ALLOWED_ORIGIN prüfen)." : e.message); }
  S.serverUrl = saved.u; S.serverToken = saved.t;
});
