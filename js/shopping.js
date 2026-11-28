"use strict";
/* ============================================================
   KIRA – Einkaufsliste (lokal + optional Todoist-Sync)
   ============================================================ */

let shop = store.get("shop", []);   // [{ id, text, done, tid }]
const TD = "https://api.todoist.com/api/v1";
let tdProjectId = null, tdBusy = false;

function shopSave() { store.set("shop", shop); renderShop(); if (typeof markDirty === "function") markDirty("shop"); }
function shopId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function shopFind(q) {
  const n = norm(q);
  return shop.filter(i => { const t = norm(i.text); return t === n || t.includes(n) || (n.length > 2 && n.includes(t)); });
}

function shopAdd(items) {
  const added = [];
  for (const raw of items) {
    const text = String(raw).trim(); if (!text) continue;
    const existing = shop.find(i => norm(i.text) === norm(text));
    if (existing) { if (existing.done) { existing.done = false; tdReopen(existing); } continue; }
    const it = { id: shopId(), text, done: false, tid: null };
    shop.push(it); added.push(text); tdCreate(it);
  }
  shopSave();
  return added;
}
function shopSetDone(it, done) { it.done = done; done ? tdClose(it) : tdReopen(it); shopSave(); }
function shopRemove(it) { shop = shop.filter(i => i !== it); tdDelete(it); shopSave(); }
function shopClearDone() { shop = shop.filter(i => !i.done); shopSave(); }
function shopClearAll() { shop.forEach(i => { if (!i.done) tdClose(i); }); shop = []; shopSave(); }

function toolShopping(input) {
  const items = (input.items || []).map(String);
  switch (input.action) {
    case "add": { const a = shopAdd(items); return { hinzugefuegt: a, schon_vorhanden: items.length - a.length, offen: shop.filter(i => !i.done).length }; }
    case "remove": { let n = 0; items.forEach(q => shopFind(q).forEach(it => { shopRemove(it); n++; })); return { entfernt: n }; }
    case "check": { let n = 0; items.forEach(q => shopFind(q).forEach(it => { if (!it.done) { shopSetDone(it, true); n++; } })); return { abgehakt: n }; }
    case "clear_done": { const n = shop.filter(i => i.done).length; shopClearDone(); return { geloescht: n }; }
    case "clear_all": { const n = shop.length; shopClearAll(); return { geloescht: n }; }
    case "list":
    default: return { offen: shop.filter(i => !i.done).map(i => i.text), erledigt: shop.filter(i => i.done).map(i => i.text) };
  }
}

/* ---------------- Anzeige ---------------- */
function renderShop() {
  const ul = $("shopList"); ul.innerHTML = "";
  const sorted = shop.filter(i => !i.done).concat(shop.filter(i => i.done));
  for (const it of sorted) {
    const li = el("li", it.done ? "done" : "");
    const cb = el("input"); cb.type = "checkbox"; cb.checked = it.done;
    cb.addEventListener("change", () => shopSetDone(it, cb.checked));
    const del = el("button", null, "✕"); del.title = "Entfernen";
    del.addEventListener("click", () => shopRemove(it));
    li.append(cb, el("span", null, it.text + (it.tid ? "" : (S.todoistToken ? " ·" : ""))), del);
    ul.appendChild(li);
  }
  $("shopEmpty").hidden = shop.length > 0;
  const open = shop.filter(i => !i.done).length;
  $("shopBadge").textContent = open ? String(open) : "";
  $("shopSync").hidden = !S.todoistToken;
  renderDashShop(); renderSide();
}
function shopText() {
  const open = shop.filter(i => !i.done).map(i => "• " + i.text);
  return "🛒 Einkaufsliste\n" + (open.length ? open.join("\n") : "(leer)");
}

$("shopBtn").addEventListener("click", () => openDrawer("shop"));
document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", () => $(b.dataset.close).classList.remove("open")));
$("shopAdd").addEventListener("click", () => { const i = $("shopInput"); if (i.value.trim()) shopAdd([i.value]); i.value = ""; i.focus(); });
$("shopInput").addEventListener("keydown", e => { if (e.key === "Enter") $("shopAdd").click(); });
$("shopClearDone").addEventListener("click", shopClearDone);
$("shopShare").addEventListener("click", async () => {
  const text = shopText();
  if (navigator.share) { try { await navigator.share({ title: "Einkaufsliste", text }); return; } catch (e) { if (e.name === "AbortError") return; } }
  const wa = el("a", "btn primary", "Per WhatsApp senden"); wa.href = "https://wa.me/?text=" + encodeURIComponent(text); wa.target = "_blank"; wa.rel = "noopener";
  infoDialog("Einkaufsliste teilen", [wa]);
});
$("shopQr").addEventListener("click", () => infoDialog("Mit dem Handy scannen", [qrNode(shopText()), "Kamera-App öffnen und auf den Code halten – die Liste erscheint als Text."]));
$("shopSync").addEventListener("click", () => tdSync(true));

/* ---------------- Todoist ---------------- */
async function td(path, opts) {
  const r = await fetch(TD + path, Object.assign({ headers: { "Authorization": "Bearer " + S.todoistToken, "Content-Type": "application/json" } }, opts || {}));
  if (!r.ok) throw new Error("Todoist: HTTP " + r.status + (r.status === 401 || r.status === 403 ? " (Token prüfen)" : ""));
  return r.status === 204 ? null : r.json().catch(() => null);
}
const tdList = j => Array.isArray(j) ? j : (j && j.results) || [];
async function tdProject() {
  if (tdProjectId) return tdProjectId;
  const name = (S.todoistProject || "Einkauf").trim();
  let cursor = null, found = null;
  do {
    const j = await td("/projects" + (cursor ? "?cursor=" + encodeURIComponent(cursor) : ""));
    found = tdList(j).find(p => p.name.toLowerCase() === name.toLowerCase());
    cursor = j && j.next_cursor;
  } while (!found && cursor);
  if (!found) found = await td("/projects", { method: "POST", body: JSON.stringify({ name }) });
  tdProjectId = found.id;
  return tdProjectId;
}
function tdInfo(t) { $("shopSyncInfo").textContent = t || ""; }
async function tdCreate(it) {
  if (!S.todoistToken) return;
  try { const pid = await tdProject(); const t = await td("/tasks", { method: "POST", body: JSON.stringify({ content: it.text, project_id: pid }) }); it.tid = t.id; store.set("shop", shop); renderShop(); }
  catch (e) { tdInfo("⚠️ " + tdErr(e)); }
}
async function tdClose(it) { if (S.todoistToken && it.tid) try { await td("/tasks/" + it.tid + "/close", { method: "POST" }); } catch (e) { tdInfo("⚠️ " + tdErr(e)); } }
async function tdReopen(it) { if (S.todoistToken && it.tid) try { await td("/tasks/" + it.tid + "/reopen", { method: "POST" }); } catch (e) { tdInfo("⚠️ " + tdErr(e)); } }
async function tdDelete(it) { if (S.todoistToken && it.tid) try { await td("/tasks/" + it.tid, { method: "DELETE" }); } catch (e) { tdInfo("⚠️ " + tdErr(e)); } }
function tdErr(e) { return e.message === "Failed to fetch" ? "Todoist nicht erreichbar" : e.message; }

/* Abgleich: Todoist ist die Quelle für offene Einträge */
async function tdSync(manual) {
  if (!S.todoistToken || tdBusy) return;
  tdBusy = true; if (manual) tdInfo("Synchronisiere …");
  try {
    const pid = await tdProject();
    let cursor = null, tasks = [];
    do {
      const j = await td("/tasks?project_id=" + encodeURIComponent(pid) + (cursor ? "&cursor=" + encodeURIComponent(cursor) : ""));
      tasks = tasks.concat(tdList(j)); cursor = j && j.next_cursor;
    } while (cursor);
    const openIds = new Set(tasks.map(t => String(t.id)));
    for (const it of shop) if (it.tid && !it.done && !openIds.has(String(it.tid))) it.done = true;   // am Handy erledigt
    for (const t of tasks) if (!shop.some(i => String(i.tid) === String(t.id))) shop.push({ id: shopId(), text: t.content, done: false, tid: t.id });
    for (const it of shop) if (!it.tid && !it.done) await tdCreate(it);
    shopSave();
    tdInfo("✓ Mit Todoist abgeglichen um " + new Date().toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" }));
  } catch (e) { tdInfo("⚠️ " + tdErr(e)); }
  tdBusy = false;
}
setInterval(() => tdSync(false), 3 * 60000);
