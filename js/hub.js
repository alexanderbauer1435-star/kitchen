"use strict";
/* ============================================================
   KIRA – Tablet-Zentrale
   Das Küchen-Tablet ist die Zentrale: Dort liegen alle gemeinsamen Daten.
   Die Handys verbinden sich über ntfy – jede Nachricht ist mit einem
   Familienschlüssel (AES-256-GCM) verschlüsselt, den nur eure Geräte kennen
   (er steckt im QR-Code). ntfy sieht nur unlesbare Zeichen und löscht sie
   nach spätestens 12 Stunden.

   Nachrichten (alle verschlüsselt):
   Handy → Tablet  (Kanal <topic>-h):  hello · ops · ask · say
   Tablet → Handys (Kanal <topic>-c):  state · ops · ack · answer
   ============================================================ */

const HUB_CHUNK = 3500;                       // ntfy erlaubt 4096 Bytes je Nachricht
let hubCryptoKey = null, hubES = null, hubFlushTimer = null, hubStatus = "", hubLastContact = 0;
let hubSnap = {};                             // Stand je Liste beim letzten Abgleich (für Änderungs-Erkennung)
let hubV = store.get("hubV", 0);              // Versionszähler (Zentrale) bzw. zuletzt übernommene Version (Handy)
let hubClients = store.get("hubClients", {}); // Zentrale: verbundene Handys { dev: { name, member, seen } }
let hubRemoteMember = null;                   // während ein Handy fragt: wer fragt
const hubOwnIds = new Set(), hubChunks = {}, hubAsks = {}, hubDone = new Set(store.get("hubDone", []));
const hubDev = store.get("hubDev", "") || (() => { const id = "d" + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join(""); store.set("hubDev", id); return id; })();

function hubIsHub() { return !!(S.hubEnabled && S.deviceRole !== "phone" && S.hubKey && S.hubTopic); }
function hubIsClient() { return !!(S.hubClient && S.deviceRole === "phone" && S.hubKey && S.hubTopic); }
function hubActive() { return hubIsHub() || hubIsClient(); }
/* Handy ohne eigenen Key und ohne Server: Fragen gehen ans Tablet */
function hubRelay() { return hubIsClient() && !S.key && !serverClaude(); }

/* ---------------- Schlüssel & Verschlüsselung ---------------- */
function b64uEnc(bytes) { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function b64uDec(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; const b = atob(s), out = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i); return out; }
function hubNewSecrets() {
  S.hubKey = b64uEnc(crypto.getRandomValues(new Uint8Array(32)));
  S.hubTopic = "kira-" + b64uEnc(crypto.getRandomValues(new Uint8Array(12))).toLowerCase().replace(/[^a-z0-9]/g, "x");
  hubCryptoKey = null;
}
async function hubKeyObj() {
  if (!hubCryptoKey) hubCryptoKey = await crypto.subtle.importKey("raw", b64uDec(S.hubKey), "AES-GCM", false, ["encrypt", "decrypt"]);
  return hubCryptoKey;
}
async function hubZip(bytes, dir) {
  const S2 = dir === "in" ? CompressionStream : DecompressionStream;
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new S2("gzip"))).arrayBuffer());
}
async function hubSeal(obj) {
  let data = new TextEncoder().encode(JSON.stringify(obj)), z = false;
  if (typeof CompressionStream !== "undefined" && data.length > 300) { data = await hubZip(data, "in"); z = true; }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(S.hubTopic) }, await hubKeyObj(), data));
  const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
  return (z ? "z" : "j") + b64uEnc(all);
}
async function hubOpen(s) {
  const all = b64uDec(s.slice(1));
  let data = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12), additionalData: new TextEncoder().encode(S.hubTopic) }, await hubKeyObj(), all.slice(12)));
  if (s[0] === "z") data = await hubZip(data, "out");
  return JSON.parse(new TextDecoder().decode(data));
}

/* ---------------- Senden ---------------- */
function hubCount() {
  const d = todayIso(), c = store.get("hubSent", { d, n: 0 });
  if (c.d !== d) { c.d = d; c.n = 0; }
  c.n++; store.set("hubSent", c);
}
async function hubPost(topic, message) {
  for (let attempt = 0; attempt < 5; attempt++) {
    let r = null;
    try { r = await fetch(ntfyBase() + "/", { method: "POST", body: JSON.stringify({ topic, message }) }); } catch (e) {}
    if (r && r.ok) { const j = await r.json().catch(() => ({})); if (j.id) hubOwnIds.add(j.id); hubCount(); return true; }
    await sleep((r && r.status === 429 ? 6000 : 1500) * (attempt + 1));   // Kontingent kurz erschöpft → warten
  }
  hubStatus = "⚠️ ntfy nicht erreichbar"; renderHubStatus();
  return false;
}
async function hubSend(side, obj) {
  if (!hubActive()) return false;
  obj.dev = hubDev; obj.ts = Date.now();
  const sealed = await hubSeal(obj), topic = S.hubTopic + "-" + side;
  if (sealed.length <= HUB_CHUNK) return hubPost(topic, sealed);
  const id = shopId(), n = Math.ceil(sealed.length / HUB_CHUNK);
  for (let i = 0; i < n; i++) if (!(await hubPost(topic, "~" + id + "." + i + "." + n + "." + sealed.slice(i * HUB_CHUNK, (i + 1) * HUB_CHUNK)))) return false;
  return true;
}

/* ---------------- Empfangen ---------------- */
function hubListen() {
  if (hubES) { hubES.close(); hubES = null; }
  if (!hubActive() || typeof EventSource === "undefined") { renderHubStatus(); return; }
  const topic = S.hubTopic + (hubIsHub() ? "-h" : "-c");
  const since = store.get("hubSince", "") || "2m";
  hubES = new EventSource(ntfyBase() + "/" + topic + "/sse?since=" + encodeURIComponent(since));
  hubES.onopen = () => { hubStatus = "verbunden"; renderHubStatus(); if (hubIsClient()) setTimeout(hubHello, 2500); };
  hubES.onerror = () => { hubStatus = "Verbindung unterbrochen – verbinde neu …"; renderHubStatus(); };
  hubES.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch (err) { return; }
    if (!m || m.event !== "message") return;
    store.set("hubSince", m.id);
    if (hubOwnIds.has(m.id) || typeof m.message !== "string") return;
    hubRaw(m.message).catch(err => console.warn("Zentrale:", err.message));
  };
}
async function hubRaw(msg) {
  if (msg[0] === "~") {                                  // Teilstück einer großen Nachricht
    const mm = msg.match(/^~([a-z0-9]+)\.(\d+)\.(\d+)\.(.*)$/); if (!mm) return;
    const c = hubChunks[mm[1]] = hubChunks[mm[1]] || { n: +mm[3], parts: [], ts: Date.now() };
    c.parts[+mm[2]] = mm[4];
    for (const [k, v] of Object.entries(hubChunks)) if (Date.now() - v.ts > 180000) delete hubChunks[k];
    if (c.parts.filter(x => x != null).length < c.n) return;
    delete hubChunks[mm[1]];
    msg = c.parts.join("");
  }
  if (msg[0] !== "z" && msg[0] !== "j") return;
  let obj;
  try { obj = await hubOpen(msg); } catch (e) { return; }   // fremd oder falscher Schlüssel → ignorieren
  if (!obj || obj.dev === hubDev) return;
  hubLastContact = Date.now();
  if (hubIsHub()) return hubOnHub(obj);
  if (hubIsClient()) return hubOnClient(obj);
}

/* ---------------- Änderungen erkennen und anwenden ---------------- */
function hubClone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
function hubSnapAll() { for (const [k, c] of Object.entries(SYNC_COLS)) hubSnap[k] = hubClone(c.get()); }
function hubDiff(col, before, after) {
  const ops = [];
  if (Array.isArray(after) || Array.isArray(before)) {
    const b = new Map((before || []).filter(x => x && x.id).map(x => [x.id, JSON.stringify(x)]));
    const a = new Map((after || []).filter(x => x && x.id).map(x => [x.id, x]));
    for (const [id, x] of a) if (b.get(id) !== JSON.stringify(x)) ops.push({ c: col, u: x });
    for (const id of b.keys()) if (!a.has(id)) ops.push({ c: col, d: id });
  } else {
    const b = before || {}, a = after || {};
    for (const k of Object.keys(a)) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) ops.push({ c: col, k, v: a[k] });
    for (const k of Object.keys(b)) if (!(k in a)) ops.push({ c: col, k, del: true });
  }
  return ops;
}
function hubOpsApply(v, ops) {                // reine Funktion: Änderungen auf einen Stand anwenden
  v = hubClone(v);
  for (const op of ops) {
    if (op.u || op.d) {
      v = Array.isArray(v) ? v : [];
      if (op.u) { const i = v.findIndex(x => x && x.id === op.u.id); if (i >= 0) v[i] = op.u; else v.push(op.u); }
      else v = v.filter(x => !(x && x.id === op.d));
    } else {
      v = v && !Array.isArray(v) ? v : {};
      if (op.del) delete v[op.k]; else v[op.k] = op.v;
    }
  }
  return v;
}
function hubItemOf(v, op) {
  if (op.u || op.d) { const id = op.u ? op.u.id : op.d; return JSON.stringify((Array.isArray(v) ? v : []).find(x => x && x.id === id) || null); }
  return JSON.stringify(v && !Array.isArray(v) && op.k in v ? v[op.k] : null);
}
/* Fremde Änderungen übernehmen. Eigene, noch nicht gesendete Änderungen am selben Eintrag gewinnen
   (sie gehen gleich danach raus und setzen sich dann überall durch). */
function hubApply(ops) {
  const byCol = {};
  for (const op of ops || []) if (SYNC_COLS[op.c]) (byCol[op.c] = byCol[op.c] || []).push(op);
  let changed = false;
  syncApplying = true;
  try {
    for (const [col, list] of Object.entries(byCol)) {
      const c = SYNC_COLS[col], cur = c.get(), snap = hubSnap[col];
      const take = list.filter(op => hubItemOf(cur, op) === hubItemOf(snap, op));
      hubSnap[col] = hubOpsApply(snap, list);
      if (!take.length) continue;
      const nv = hubOpsApply(cur, take);
      if (JSON.stringify(nv) !== JSON.stringify(cur)) { c.set(nv); changed = true; }
    }
  } finally { syncApplying = false; }
  if (changed) renderSide();
}
/* Wird von markDirty() aufgerufen, sobald sich eine gemeinsame Liste ändert */
function hubChanged() { if (!hubActive()) return; clearTimeout(hubFlushTimer); hubFlushTimer = setTimeout(hubFlush, 1800); }
async function hubFlush() {
  if (!hubActive()) return;
  const ops = [];
  for (const [k, c] of Object.entries(SYNC_COLS)) { const cur = c.get(); ops.push(...hubDiff(k, hubSnap[k], cur)); hubSnap[k] = hubClone(cur); }
  if (!ops.length) return;
  if (hubIsHub()) { hubV++; store.set("hubV", hubV); await hubSend("c", { t: "ops", v: hubV, ops }); }
  else {
    const pend = store.get("hubPending", []); pend.push(...ops); store.set("hubPending", pend);
    await hubSendPending();
  }
}
/* Handy: Änderungen ans Tablet schicken. Sie bleiben gemerkt, bis das Tablet sie bestätigt –
   auch wenn das Tablet länger aus war (ntfy hebt Nachrichten nur 12 Stunden auf). */
let hubSending = false;
async function hubSendPending(resend) {
  if (!hubIsClient() || hubSending) return;
  hubSending = true;
  try {
    const pend = store.get("hubPending", []), un = store.get("hubUnacked", {});
    if (pend.length) { un[shopId()] = { ops: pend, sent: 0, ts: Date.now() }; store.set("hubPending", []); store.set("hubUnacked", un); }
    for (const [cid, x] of Object.entries(un)) {
      if (Date.now() - (x.ts || 0) > 7 * 864e5) { delete un[cid]; continue; }
      if (x.sent && !resend) continue;
      if (!(await hubSend("h", { t: "ops", cid, member: S.deviceMember, ops: x.ops }))) break;
      x.sent = Date.now();
    }
    store.set("hubUnacked", un);
  } finally { hubSending = false; }
}
function hubAcked(cid) { const un = store.get("hubUnacked", {}); if (cid && un[cid]) { delete un[cid]; store.set("hubUnacked", un); } }

/* ---------------- Zentrale (Tablet) ---------------- */
function hubState() { const cols = {}; for (const [k, c] of Object.entries(SYNC_COLS)) cols[k] = c.get(); return cols; }
async function hubOnHub(o) {
  if (o.dev) { hubClients[o.dev] = { name: o.name || (memberById(o.member) || {}).name || "Handy", member: o.member || "", seen: Date.now() }; store.set("hubClients", hubClients); renderHubStatus(); }
  if (o.t === "hello" && o.member && o.name && !memberById(o.member)) hubAddMember(o);
  if (o.t === "hello") hubSend("c", { t: "cfg", to: o.dev, n: S.ntfyServer, c: S.ntfyTopic, pp: !!S.pushPrivate });
  if (o.t === "cmd") {                                     // „Kira stopp“ am Handy → Musik/Video in der Küche
    const who = (memberById(o.member) || {}).name || "Handy", txt = String(o.text || "").slice(0, 200);
    let did = "";
    if (videoIsOpen() && videoCommand(txt)) did = "Erledigt.";
    else if (/\b(stopp?|stop|aus|ende|schluss|halt|leise)\b/.test(norm(txt)) && radioIsOn()) { radioStop(); did = "Radio ist aus."; }
    else if (/\b(spiel|spiele|mach|leg)\b/.test(norm(txt))) {
      const m = memberById(o.member); if (m && !m.kid) videoBypass = true;   // Eltern am Handy: keine Video-Pause
      if (songLocal(txt)) did = videoIsOpen() ? "Läuft in der Küche." : "Video-Pause – noch nicht."; videoBypass = false;
    }
    addSystem("📱 " + who + ": „" + txt + "“" + (did ? " – " + did : ""));
    await hubSend("c", { t: "cmdres", to: o.dev, ok: !!did, what: did || (videoIsOpen() || radioIsOn() ? "Das habe ich nicht verstanden." : "In der Küche läuft gerade nichts.") });
    return;
  }
  if (o.t === "hello") {
    if ((o.v || 0) < hubV || o.v > hubV) await hubSend("c", { t: "state", to: o.dev, v: hubV, cols: hubState() });
    return;
  }
  if (o.t === "ops") {
    if (o.cid && hubDone.has(o.cid)) { await hubSend("c", { t: "acked", cid: o.cid, to: o.dev }); return; }   // schon übernommen
    if (o.cid) { hubDone.add(o.cid); store.set("hubDone", [...hubDone].slice(-300)); }
    hubApply(o.ops);
    hubV++; store.set("hubV", hubV);
    await hubSend("c", { t: "ops", v: hubV, from: o.dev, cid: o.cid, ops: o.ops });
    return;
  }
  if (o.t === "ask") {
    if (o.rid && hubDone.has(o.rid)) return;
    if (o.rid) { hubDone.add(o.rid); store.set("hubDone", [...hubDone].slice(-200)); }
    hubSend("c", { t: "ack", rid: o.rid, to: o.dev });
    let res = { text: "", atts: [] }, err = null;
    try { res = await hubAnswer(o); if (typeof res === "string") res = { text: res, atts: [] }; } catch (e) { err = e.message; }
    await hubSend("c", { t: "answer", rid: o.rid, to: o.dev, text: res.text, att: res.atts, err });
    return;
  }
  if (o.t === "alert") {                                   // Notfall/„hol Mama“ von einem Handy
    alertShow(Object.assign({}, o, { to: [] }));
    await hubSend("c", Object.assign({}, o, { from: o.dev }));
    return;
  }
  if (o.t === "say") {                                     // Durchsage vom Handy in der Küche
    const from = (memberById(o.member) || {}).name || "Handy";
    newGroup(); add("system", "📢 Durchsage von " + from + ": „" + o.text + "“");
    tone(740, 0.12, 0.25); dashClose();
    if (!busy && !listening) speak(from + " sagt: " + o.text, true);
    return;
  }
}
/* Am Handy neu angelegte Person in die Familie übernehmen (oder einer gleichnamigen zuordnen) */
function hubAddMember(o) {
  const same = members().find(m => norm(m.name) === norm(o.name));
  if (same) {
    hubSend("c", { t: "member-id", to: o.dev, id: same.id, m: { id: same.id, name: same.name, emoji: same.emoji, kid: !!same.kid, model: same.model, web: same.web, budget: same.budget } });
    if (hubClients[o.dev]) { hubClients[o.dev].member = same.id; hubClients[o.dev].name = same.name; store.set("hubClients", hubClients); }
    return;
  }
  const m = Object.assign(newMember(!!o.kid), { id: o.member, name: String(o.name).slice(0, 30), emoji: o.emoji || (o.kid ? "🧒" : "🧑") });
  S.profiles.push(m); saveS();
  if (typeof draftProfiles !== "undefined" && Array.isArray(draftProfiles)) { draftProfiles.push(JSON.parse(JSON.stringify(m))); if ($("settings") && $("settings").classList.contains("open")) renderProfilesEditor(); }
  addSystem("👤 " + m.name + " hat KIRA am Handy eingerichtet und ist jetzt " + (m.kid ? "als Kind" : "als Erwachsene/r") + " in der Familie.");
  renderHubStatus();
}
/* Frage vom Handy mit dem Key des Tablets beantworten – im Profil der fragenden Person */
async function hubAnswer(o) {
  const m = memberById(o.member) || S.profiles.find(x => x.household) || S.profiles[0];
  const p = Object.assign({}, m, { remote: true });
  let bd;
  hubRemoteMember = m.id; try { bd = budgetDecision(); } finally { hubRemoteMember = null; }   // gleiche Budgetregeln wie am Tablet
  if (bd.blocked) return m.kid ? "Für diesen Monat ist leider Schluss. Frag bitte Mama oder Papa." : bd.note;
  const model = allModels()[bd.model] ? bd.model : CHEAP_MODEL;
  const messages = [];
  (o.hist || []).slice(-3).forEach(h => { if (h.q && h.a) messages.push({ role: "user", content: [{ type: "text", text: String(h.q).slice(0, 800) }] }, { role: "assistant", content: [{ type: "text", text: String(h.a).slice(0, 1500) }] }); });
  const ctx = "<kontext>Uhrzeit: " + new Date().toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" }) + ". Sprecher: " + m.name + (m.kid ? " (Kind)" : "") +
    " – fragt am eigenen Handy, nicht in der Küche. Timer, Radio und Koch-Modus laufen direkt am Handy; wird danach gefragt, sag kurz, dass das am Handy über die Knöpfe geht.</kontext>";
  messages.push({ role: "user", content: [{ type: "text", text: ctx }, { type: "text", text: String(o.text || "").slice(0, 4000) }] });
  const tally = { in: 0, out: 0, cr: 0, cw: 0, searches: 0 };
  let answer = "";
  const atts = [];
  for (let step = 0; step < 6; step++) {
    let data;
    try { data = await streamClaude(model, p, messages, {}); }
    catch (e) {
      if (e.status === 400 && /web.?search/i.test(e.raw || "") && !webSearchDisabled) { webSearchDisabled = true; step--; continue; }
      throw e;
    }
    const us = data.usage || {};
    tally.in += us.input_tokens || 0; tally.out += us.output_tokens || 0; tally.cr += us.cache_read_input_tokens || 0; tally.cw += us.cache_creation_input_tokens || 0;
    tally.searches += (us.server_tool_use && us.server_tool_use.web_search_requests) || 0;
    const blocks = data.content.filter(b => !(b.type === "text" && !b.text));
    messages.push({ role: "assistant", content: blocks.length ? blocks : [{ type: "text", text: "…" }] });
    answer = blocks.filter(b => b.type === "text").map(b => b.text).join(" ").trim() || answer;
    if (data.stop_reason === "pause_turn") continue;
    if (data.stop_reason !== "tool_use") break;
    const results = [];
    for (const b of blocks.filter(b => b.type === "tool_use")) {
      let out, pr;
      hubRemoteMember = m.id;                          // nur während des synchronen Teils: Werkzeuge sehen die fragende Person
      try { pr = runTool(b.name, b.input || {}, true); } catch (e) { pr = Promise.resolve({ fehler: e.message }); } finally { hubRemoteMember = null; }
      try { out = await pr; } catch (e) { out = { fehler: e.message }; }
      if (out && out._att) { atts.push(out._att); delete out._att; }
      results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out) });
    }
    messages.push({ role: "user", content: results });
  }
  recordUsage(m.id, tally, costOf(model, tally));
  renderUsage();
  return { text: answer || "Erledigt.", atts };
}

/* ---------------- Handy ---------------- */
async function hubHello() {
  if (!hubIsClient()) return;
  await hubSendPending(true);
  const me = memberById(S.deviceMember);
  await hubSend("h", { t: "hello", v: hubV, member: S.deviceMember, name: me ? me.name : "Handy", emoji: me ? me.emoji : "", kid: !!(me && me.kid) });
}
function hubOnClient(o) {
  if (o.t === "acked") { if (o.to === hubDev) hubAcked(o.cid); return; }
  if (o.t === "member-id" && o.to === hubDev && o.id) {     // gleichnamige Person gibt es am Tablet schon → deren Profil übernehmen
    const old = S.deviceMember;
    if (!memberById(o.id) && o.m) S.profiles.push(Object.assign(newMember(!!o.m.kid), o.m));
    S.profiles = S.profiles.filter(p => p.id !== old || p.id === o.id);
    S.deviceMember = o.id; saveS(); hubHello();
    return;
  }
  if (o.t === "alert") { if (o.from !== hubDev) alertShow(o); return; }
  if (o.t === "cfg" && o.to === hubDev) {                   // Kanal & Einstellungen vom Tablet
    let ch = false;
    if (o.c && o.c !== S.ntfyTopic) { S.ntfyTopic = o.c; ch = true; }
    if (o.n && o.n !== S.ntfyServer) { S.ntfyServer = o.n; ch = true; }
    if (o.pp != null && !!o.pp !== !!S.pushPrivate) { S.pushPrivate = !!o.pp; ch = true; }
    if (ch) { saveS(); if (typeof renderNtfySub === "function") renderNtfySub(); }
    return;
  }
  if (o.t === "cmdres" && o.to === hubDev) { newGroup(); add(o.ok ? "system" : "warn", "🏠 Küche: " + o.what); setStatus("🏠 " + o.what); return; }
  if (o.t === "state") {
    if (o.to !== hubDev && (o.v || 0) <= hubV) return;
    // erstes Verbinden, oder das Tablet wurde zurückgesetzt: was am Handy ist, bleibt erhalten und geht ans Tablet
    const first = !hubV || (o.v || 0) < hubV;
    let mine = 0;
    syncApplying = true;
    try {
      for (const [k, v] of Object.entries(o.cols || {})) {
        if (!SYNC_COLS[k]) continue;
        const cur = SYNC_COLS[k].get();
        const local = first ? hubDiff(k, v, cur).filter(op => op.u || (op.k && !op.del)) : hubDiff(k, hubSnap[k], cur);
        mine += local.length;
        SYNC_COLS[k].set(hubOpsApply(v, local)); hubSnap[k] = hubClone(v);
      }
    } finally { syncApplying = false; }
    hubV = o.v || 0; store.set("hubV", hubV);
    hubStatus = "verbunden"; renderHubStatus(); renderSide();
    if (mine) hubChanged();                                // eigene Änderungen gleich nachreichen
    return;
  }
  if (o.t === "ops") {
    if (o.from === hubDev) hubAcked(o.cid);
    if ((o.v || 0) <= hubV) return;                          // schon bekannt
    if (o.v > hubV + 1) { hubHello(); return; }            // Lücke → kompletten Stand holen
    hubApply(o.ops);                                       // auch das Echo eigener Änderungen: so stimmt die Reihenfolge überall
    hubV = o.v; store.set("hubV", hubV);
    return;
  }
  if ((o.t === "ack" || o.t === "answer") && o.to === hubDev && hubAsks[o.rid]) hubAsks[o.rid](o);
}
/* Frage am Handy → Tablet beantwortet sie */
let hubHist = [];
async function hubHandleInput(text, image, opts) {
  opts = opts || {};
  if (busy) return;
  abortListening(); stopSpeaking();
  newGroup();
  add("user", opts.label || text || "📷");
  if (image) { add("warn", "📷 Fotos gehen über die Tablet-Zentrale nicht – bitte am Tablet fotografieren oder hier einen eigenen API-Key eintragen."); return; }
  busy = true; updateMic(); setStatus("📡 Frage das Tablet …");
  const thinking = el("div", "msg thinking"); thinking.append(el("span", "dots", "Moment")); addEl(thinking);
  const rid = shopId();
  let acked = false;
  const result = await new Promise(async resolve => {
    const done = v => { delete hubAsks[rid]; clearTimeout(t1); clearTimeout(t2); resolve(v); };
    hubAsks[rid] = o => { if (o.t === "ack") { acked = true; setStatus("💭 Das Tablet denkt nach …"); } else done(o); };
    const t1 = setTimeout(() => { if (!acked) done({ err: "offline" }); }, 25000);
    const t2 = setTimeout(() => done({ err: "timeout" }), 120000);
    const ok = await hubSend("h", { t: "ask", rid, member: S.deviceMember, text, hist: hubHist.slice(-3) });
    if (!ok) done({ err: "ntfy" });
  });
  thinking.remove();
  busy = false; updateMic();
  if (result.err) {
    const msg = result.err === "offline" ? "Das Tablet antwortet gerade nicht. Ist KIRA dort offen und mit dem Internet verbunden?" :
      result.err === "ntfy" ? "Keine Verbindung zum Nachrichtendienst (ntfy). Bitte Internet prüfen." :
      result.err === "timeout" ? "Das hat zu lange gedauert – bitte nochmal fragen." : "Fehler am Tablet: " + result.err;
    add("warn", "⚠️ " + msg); setStatus("Tippe auf das Mikrofon und sprich"); return;
  }
  const answer = result.text || "…";
  hubHist.push({ q: text, a: answer }); hubHist = hubHist.slice(-4);
  add("assistant", answer); scrollDown();
  setStatus("Tippe auf das Mikrofon und sprich");
  const atts = Array.isArray(result.att) ? result.att : [];
  atts.forEach(a => { try { if (a.type === "svg") a.svg = svgSanitize(a.svg); if (a.type !== "svg" || a.svg) mediaRender(a); } catch (e) {} });
  if (!atts.some(a => a.type === "video")) await speak(answer);
}
/* Fernbedienung: „Kira stopp“, „was anderes“, „lauter“ … oder „Spiel Wunschknopf in der Küche“ am Handy → Tablet */
function kitchenCmd(text) {
  if (!hubIsClient() || videoIsOpen()) return false;
  const n = norm(text).replace(/^(hey |hallo )?kira\b[ ,]*/, "");
  const here = /\b(in der kuche|in der kueche|kuche|kueche|am tablet|unten)\b/.test(n);
  const media = /\b(musik|video|lied|radio|youtube)\b/.test(n);
  const base = n.replace(/\b(in der kuche|in der kueche|kuche|kueche|am tablet|unten|bitte)\b/g, " ").replace(/\s+/g, " ").trim();
  const ctl = /^(stopp?|stop|aus|mach aus|ausmachen|ende|schluss|halt|pause|weiter|was anderes|etwas anderes|anderes lied|nachstes|nachstes lied|lauter|leiser|viel lauter|viel leiser|nochmal|von vorne)$/.test(base)
    || /^(mach |schalt )?(die |das )?(musik|video|lied|radio)( aus| stopp| leiser| lauter)?$/.test(base) || /^(musik|video|lied|radio) (aus|stopp|leiser|lauter)$/.test(base);
  const play = here && /\b(spiel|spiele|mach|leg)\b/.test(base);
  if (!(ctl && (here || media || !speaking)) && !play) return false;
  newGroup(); add("user", text); setStatus("📡 An die Küche …");
  hubSend("h", { t: "cmd", member: S.deviceMember, text: base }).then(ok => { if (!ok) add("warn", "⚠️ Die Küche ist gerade nicht erreichbar."); });
  return true;
}
/* Durchsage: am Handy etwas sagen, das Tablet spricht es in der Küche aus */
async function hubAnnounce() {
  const inp = el("textarea"); inp.placeholder = "z. B. Essen ist fertig, kommt bitte runter!";
  const v = await dialog("📢 Durchsage in die Küche", [inp], [{ label: "Abbrechen", value: null }, { label: "Senden", value: () => inp.value.trim(), primary: true }]);
  if (!v) return;
  const ok = await hubSend("h", { t: "say", member: S.deviceMember, text: v.slice(0, 300) });
  addSystem(ok ? "📢 Durchsage geschickt." : "⚠️ Durchsage nicht gesendet – keine Verbindung.");
}

/* ---------------- Anzeige & Einstellungen ---------------- */
function renderHubStatus() {
  const box = $("hubStatus"); if (!box) return;
  if (hubIsHub()) {
    const list = Object.values(hubClients).sort((a, b) => b.seen - a.seen);
    const sent = store.get("hubSent", { d: "", n: 0 });
    box.textContent = "📡 Zentrale " + (hubStatus || "startet …") + " · " + (list.length ? list.map(c => c.name + " (" + hubAgo(c.seen) + ")").join(", ") : "noch kein Handy verbunden") +
      " · heute " + (sent.d === todayIso() ? sent.n : 0) + " Nachrichten";
  } else if (hubIsClient()) {
    box.textContent = "📡 Mit der Tablet-Zentrale " + (hubStatus || "…") + (hubLastContact ? " · zuletzt " + hubAgo(hubLastContact) : "");
  } else box.textContent = "";
}
function hubAgo(t) { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "gerade eben" : m < 60 ? "vor " + m + " Min." : m < 1440 ? "vor " + Math.round(m / 60) + " Std." : "vor " + Math.round(m / 1440) + " Tagen"; }
setInterval(renderHubStatus, 30000);
function hubStart() {
  if (S.hubEnabled && S.deviceRole !== "phone" && !S.hubKey) { hubNewSecrets(); saveS(); }
  if (hubIsHub() && !hubV) { hubV = 1; store.set("hubV", 1); }
  if (hubIsHub() && !S.ntfyTopic) {   // Benachrichtigungs-Kanal für die ntfy-App (wenn KIRA am Handy zu ist)
    S.ntfyTopic = "kira-" + b64uEnc(crypto.getRandomValues(new Uint8Array(9))).toLowerCase().replace(/[^a-z0-9]/g, "x"); saveS();
  }
  if (!Object.keys(hubSnap).length) hubSnapAll();
  hubListen(); renderHubStatus(); if ($("annBtn")) $("annBtn").hidden = !hubIsClient();
  document.body.classList.toggle("hub-relay", hubRelay());   // Kosten & Modell laufen am Tablet
  if (hubIsClient()) setTimeout(hubHello, 1200);             // gleich beim Tablet melden (z. B. nach Wechsel der Person)
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { if (hubFlushTimer) { clearTimeout(hubFlushTimer); hubFlushTimer = null; hubFlush(); } }
  else if (hubIsClient()) hubHello();
});
window.addEventListener("pagehide", () => { if (hubFlushTimer) { clearTimeout(hubFlushTimer); hubFlushTimer = null; hubFlush(); } });
