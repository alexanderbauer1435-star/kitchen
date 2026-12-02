"use strict";
/* ============================================================
   KIRA – Familien-Pinnwand, Push aufs Handy (ntfy), Handy-Einrichtung,
   Regeln, wann KIRA nachfragt, wer spricht
   ============================================================ */

/* ---------------- Nachfragen nur, wenn es darauf ankommt ---------------- */
/* Gibt einen Hinweis für Claude zurück (statt die Aktion auszuführen), wenn der
   Sprecher unklar ist und die Aktion nicht von einem Kind kommen sollte. */
const ADULT_ACTIONS = new Set(["smarthome_control", "calendar_delete", "shopping_clear_all", "plan_clear"]);
const PERSONAL_ACTIONS = new Set(["calendar_add", "family_message"]);
function speakerGate(action) {
  if (S.deviceRole === "phone") return null;
  const p = profile(), info = speakerInfo();
  if (p.kid && ADULT_ACTIONS.has(action)) return { fehler: "Das dürfen nur Erwachsene. Sag freundlich, dass ein Erwachsener das machen soll." };
  if (info.known || !members().length) return null;
  if (ADULT_ACTIONS.has(action) && (info.kidLikely || members().some(m => m.kid)))
    return { fehler: "Sprecher unklar (" + info.text + "). Frag kurz „Wer spricht gerade?“ und rufe nach der Antwort set_speaker auf, dann diese Aktion erneut." };
  if (PERSONAL_ACTIONS.has(action) && info.kidLikely)
    return { fehler: "Sprecher unklar (" + info.text + "). Frag kurz, wer spricht, damit es der richtigen Person zugeordnet wird; danach set_speaker und erneut aufrufen." };
  return null;
}
const T_SPEAKER = { name: "set_speaker",
  description: "Merkt sich, wer gerade spricht – aufrufen, sobald sich jemand vorstellt oder auf „Wer spricht?“ antwortet (z. B. „Ich bin's, Lena“).",
  input_schema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] } };
function toolSetSpeaker(input) {
  const m = findMemberByName(input.name || "");
  if (!m) return { fehler: "Unbekannt: " + input.name, familie: members().map(x => x.name) };
  const r = claimSpeaker(m);
  return r.ok ? { ok: true, sprecher: m.name, kind: !!m.kid } : { fehler: r.why };
}

/* ---------------- Pinnwand ---------------- */
let notes = store.get("notes", []);   // { id, text, from, to, ts, src, done }
function notesSave() {
  const cut = Date.now() - 14 * 864e5;
  notes = notes.filter(n => !(n.done && n.ts < cut)).slice(0, 60);
  store.set("notes", notes); renderNotes(); renderSide();
  if (typeof markDirty === "function") markDirty("notes");
}
function openNotes() { return notes.filter(n => !n.done); }
function noteAdd(text, from, to, src, id) {
  const n = { id: id || shopId(), text: String(text).trim().slice(0, 500), from: from || "", to: to || "alle", ts: Date.now(), src: src || "tablet", done: false };
  if (!n.text) return null;
  notes.unshift(n); notesSave();
  return n;
}
function renderNotes() {
  const fill = (box, max) => {
    if (!box) return;
    const list = openNotes();
    box.innerHTML = ""; box.hidden = !list.length;
    if (!list.length) return;
    box.appendChild(el("h3", null, "📌 Pinnwand"));
    list.slice(0, max).forEach(n => {
      const r = el("div", "note-item");
      const t = el("span", "t"); t.append(el("b", null, (n.to && n.to !== "alle" ? "An " + n.to : "Für alle") + (n.from ? " · von " + n.from : "") + " "), document.createTextNode(n.text));
      const ok = el("button", "mini", "✓"); ok.title = "Erledigt";
      ok.addEventListener("click", e => { e.stopPropagation(); n.done = true; notesSave(); });
      r.append(t, ok); box.appendChild(r);
    });
  };
  fill($("sNotes"), 4); fill($("dNotes"), 3);
}

/* ---------------- Push über ntfy ---------------- */
function slug(s) { return norm(s).replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x"; }
function memberTopic(m) { return S.ntfyTopic ? S.ntfyTopic + "-" + slug(m.name) : ""; }
function ntfyBase() { return (S.ntfyServer || "https://ntfy.sh").replace(/\/+$/, ""); }
const ntfySent = new Set();
async function ntfyPublish(topic, message, title, nid, o) {
  o = o || {};
  const r = await fetch(ntfyBase() + "/", { method: "POST", body: JSON.stringify({ topic, message, title: title || "KIRA", tags: (o.tags || ["pushpin"]).concat(["kira", "nid-" + (nid || "x")]), priority: o.priority || 4 }) });
  if (!r.ok) throw new Error("ntfy HTTP " + r.status);
  const j = await r.json().catch(() => ({})); if (j.id) ntfySent.add(j.id);
  return j;
}
/* Empfänger auflösen: „alle“, „Kinder“, „Eltern“ oder Namen */
function resolveRecipients(to) {
  const t = norm(to || "alle");
  if (!t || /^(alle|familie|everyone|all)$/.test(t)) return { label: "alle", topics: S.ntfyTopic ? [S.ntfyTopic] : [] };
  if (/^(kinder|kids|die kinder)$/.test(t)) { const ks = members().filter(m => m.kid); return { label: "die Kinder", topics: ks.map(memberTopic).filter(Boolean), names: ks.map(m => m.name) }; }
  if (/^(eltern|erwachsene|mama und papa)$/.test(t)) { const ks = members().filter(m => !m.kid); return { label: "die Eltern", topics: ks.map(memberTopic).filter(Boolean), names: ks.map(m => m.name) }; }
  const names = String(to).split(/,|\bund\b|&/).map(x => x.trim()).filter(Boolean);
  const ms = names.map(findMemberByName).filter(Boolean);
  if (!ms.length) return { label: to, topics: S.ntfyTopic ? [S.ntfyTopic] : [], unknown: true };
  return { label: ms.map(m => m.name).join(" und "), topics: ms.map(memberTopic).filter(Boolean), names: ms.map(m => m.name) };
}
const T_MESSAGE = { name: "family_message",
  description: "Nachricht an Familienmitglieder: erscheint auf der Pinnwand am Tablet und – falls eingerichtet – als Push am Handy. Für „Sag den Kindern …“, „Schreib Papa …“, „Erinner alle …“. to: 'alle', 'Kinder', 'Eltern' oder Namen. text: die Nachricht in eigenen Worten, kurz und freundlich, aus Sicht des Absenders formuliert. push: false, wenn nur die Pinnwand gewünscht ist.",
  input_schema: { type: "object", properties: { to: { type: "string" }, text: { type: "string" }, push: { type: "boolean" } }, required: ["text"] } };
async function toolFamilyMessage(input) {
  const gate = speakerGate("family_message"); if (gate) return gate;
  const rc = resolveRecipients(input.to);
  const sp = speakerInfo(), from = sp.known ? (memberById(sp.id) || {}).name : "";
  const n = noteAdd(input.text, from, rc.label, "tablet");
  if (!n) return { fehler: "Text fehlt" };
  let pushed = 0, pushErr = null;
  if (input.push !== false && rc.topics.length) {
    const body = S.pushPrivate && (hubIsHub() || syncReady()) ? "Neue Nachricht" + (from ? " von " + from : "") + " – in KIRA ansehen" : input.text;
    for (const tp of rc.topics) { try { await ntfyPublish(tp, body, "📌 " + (from ? "Von " + from : "Von KIRA") + (rc.label !== "alle" ? " an " + rc.label : ""), n.id); pushed++; } catch (e) { pushErr = e.message; } }
  }
  // zusätzlich verschlüsselt über die Tablet-Zentrale an offene KIRA-Handys (mit vollem Text)
  let viaHub = false;
  if (input.push !== false && typeof hubActive === "function" && hubActive()) {
    const names = rc.names || (rc.label === "alle" ? members().map(m => m.name) : []);
    const to = names.map(findMemberByName).filter(Boolean).filter(m => !from || m.name !== from).map(m => m.id);
    if (to.length) viaHub = await hubSend(hubIsHub() ? "c" : "h", { t: "alert", level: "msg", title: "Von " + (from || "KIRA") + (rc.label !== "alle" ? " an " + rc.label : ""), text: input.text, to });
  }
  return { ok: true, pinnwand: true, an: rc.label, push: pushed ? "an " + pushed + " Kanal/Kanäle gesendet" : viaHub ? "an die KIRA-Handys geschickt" : (S.ntfyTopic ? "Push fehlgeschlagen: " + pushErr : "kein Push eingerichtet, nur Pinnwand"), unbekannt: rc.unknown || undefined };
}
const T_NOTES = { name: "pinboard",
  description: "Pinnwand lesen oder aufräumen: list (offene Nachrichten), done (id oder text-Teil → als erledigt markieren), clear (alle erledigt).",
  input_schema: { type: "object", properties: { action: { type: "string", enum: ["list", "done", "clear"] }, id: { type: "string" }, text: { type: "string" } }, required: ["action"] } };
function toolPinboard(input) {
  if (input.action === "clear") { notes.forEach(n => n.done = true); notesSave(); return { ok: true }; }
  if (input.action === "done") {
    const q = norm(input.text || ""); const n = notes.find(x => x.id === input.id) || (q && notes.find(x => !x.done && norm(x.text).includes(q)));
    if (!n) return { fehler: "Nicht gefunden" }; n.done = true; notesSave(); return { ok: true, erledigt: n.text };
  }
  return { nachrichten: openNotes().map(n => ({ id: n.id, an: n.to, von: n.from || undefined, text: n.text, wann: new Date(n.ts).toLocaleString("de-AT", { weekday: "short", hour: "2-digit", minute: "2-digit" }) })) };
}

/* Kachel „Familie“: Nachricht ohne Sprechen an die Pinnwand (und aufs Handy) */
async function familyMessageDialog() {
  const to = el("select");
  [["alle", "👨‍👩‍👧 Alle"], ["Kinder", "🧒 Kinder"], ["Eltern", "🧑 Eltern"]].concat(members().map(m => [m.name, m.emoji + " " + m.name]))
    .forEach(([v, t]) => { const o = el("option", null, t); o.value = v; to.appendChild(o); });
  const txt = el("textarea"); txt.placeholder = "z. B. Bin um 18 Uhr zu Hause, bitte Nudelwasser aufsetzen.";
  const f1 = el("div", "field"); f1.append(el("label", null, "An"), to);
  const f2 = el("div", "field"); f2.append(el("label", null, "Nachricht"), txt);
  const ok = await dialog("📌 Nachricht an die Familie", [f1, f2, el("p", "note", S.ntfyTopic ? "Erscheint auf der Pinnwand und als Push am Handy." : "Erscheint auf der Pinnwand. Für Push aufs Handy: Einstellungen → Handys & Pinnwand.")],
    [{ label: "Abbrechen", value: false }, { label: "Senden", value: true, primary: true }]);
  if (!ok || !txt.value.trim()) return;
  const r = await toolFamilyMessage({ to: to.value, text: txt.value.trim() });
  newGroup(); add("system", r.fehler ? "⚠️ " + r.fehler : "📌 An " + r.an + ": „" + txt.value.trim() + "“" + (r.push && /gesendet/.test(r.push) ? " · aufs Handy geschickt" : ""));
}

/* Nachrichten von den Handys empfangen (ntfy-App → Familien-Kanal) */
let ntfyES = null;
function ntfyTopicsToListen() {
  if (!S.ntfyTopic || !S.ntfyListen) return [];
  const t = [S.ntfyTopic];
  if (S.deviceRole === "phone" && S.deviceMember) { const m = memberById(S.deviceMember); if (m) t.push(memberTopic(m)); }
  return t;
}
function ntfyRestart() {
  if (ntfyES) { ntfyES.close(); ntfyES = null; }
  const topics = ntfyTopicsToListen();
  if (!topics.length || typeof EventSource === "undefined") return;
  const since = store.get("ntfySince", "10m");
  try {
    ntfyES = new EventSource(ntfyBase() + "/" + topics.map(encodeURIComponent).join(",") + "/sse?since=" + encodeURIComponent(since));
    ntfyES.onmessage = e => { try { ntfyIncoming(JSON.parse(e.data)); } catch (err) {} };
  } catch (e) { console.warn("ntfy:", e.message); }
}
function ntfyIncoming(m) {
  if (!m || m.event !== "message") return;
  store.set("ntfySince", m.id);
  if (ntfySent.has(m.id)) return;
  const tags = m.tags || [];
  const nidTag = tags.find(t => t.startsWith("nid-")), nid = nidTag ? nidTag.slice(4) : "ntfy-" + m.id;
  if (nidTag && typeof hubActive === "function" && hubActive()) return;   // kommt verschlüsselt über die Zentrale
  if (notes.some(n => n.id === nid)) return;
  const from = (m.title || "").replace(/^📌\s*/, "").replace(/^Von\s+/i, "").replace(/\s+an\s+.*$/, "") || "Handy";
  const toMe = S.deviceRole === "phone" && S.deviceMember && m.topic !== S.ntfyTopic ? (memberById(S.deviceMember) || {}).name : "alle";
  noteAdd(m.message || "", from, toMe, "push", nid);
  if (Date.now() / 1000 - (m.time || 0) < 120) announceNote(from, m.message || "");
}
function announceNote(from, text) {
  if (S.deviceRole === "phone" || !S.notesAnnounce) return;
  tone(740, 0.12, 0.25);
  const say = () => speak("Neue Nachricht" + (from && from !== "Handy" ? " von " + from : "") + ": " + text);
  if (!busy && !speaking && !listening) say(); else setTimeout(() => { if (!busy && !speaking && !listening) say(); }, 8000);
}

/* ---------------- Handy verbinden ---------------- */
function b64url(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function unb64url(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "="; return decodeURIComponent(escape(atob(s))); }
function phoneSetupLink() {
  const cfg = { v: 1, u: S.serverUrl || "", t: S.serverToken || "", n: S.ntfyServer, c: S.ntfyTopic, cal: !!S.calEnabled, cn: S.calName, loc: S.location, lang: S.lang,
    hk: hubIsHub() ? S.hubKey : "", ht: hubIsHub() ? S.hubTopic : "", pp: !!S.pushPrivate,
    m: members().map(m => ({ id: m.id, name: m.name, emoji: m.emoji, kid: !!m.kid, aliases: m.aliases || "", model: m.model, web: m.web, budget: m.budget })) };
  return location.origin + location.pathname + "#setup=" + b64url(JSON.stringify(cfg));
}
$("phoneConnect").addEventListener("click", () => {
  Object.assign(S, { serverUrl: $("sSrvUrl").value.trim(), serverToken: $("sSrvToken").value.trim(), ntfyServer: $("sNtfyServer").value.trim() || "https://ntfy.sh", ntfyTopic: $("sNtfyTopic").value.trim() });
  if ($("sHubEnabled").checked && !hubIsHub()) { S.hubEnabled = true; saveS(); hubStart(); }
  if (!S.serverUrl && !S.ntfyTopic && !hubIsHub()) { infoDialog("Erst einrichten", ["Für die Verbindung mit Handys oben „Tablet ist die Zentrale“ einschalten (oder einen eigenen Server eintragen)."]); return; }
  const link = phoneSetupLink();
  const warn = el("p", "note", "⚠️ Der Code enthält den Familienschlüssel – nur Familienmitgliedern zeigen.");
  const steps = el("ol", "steps");
  ["Am Handy die Kamera auf den Code richten und den Link in Chrome (Android) bzw. Safari (iPhone) öffnen.",
   "Auswählen, wessen Handy es ist – fertig.",
   "Im Browser-Menü „Zum Startbildschirm hinzufügen“ – dann ist KIRA eine App.",
   S.ntfyTopic ? "Für Benachrichtigungen, wenn KIRA am Handy zu ist: App „ntfy“ installieren und den angezeigten Kanal abonnieren." : "Tipp: Für Push-Nachrichten oben einen ntfy-Kanal erzeugen."
  ].forEach(t => steps.appendChild(el("li", null, t)));
  if (!members().some(m => !m.kid)) steps.appendChild(el("li", null, "Mama und Papa sind noch nicht als Personen angelegt: beim Scannen einfach „Ich bin nicht dabei – neu anlegen“ wählen – das Tablet übernimmt die Person automatisch."));
  const copy = el("button", "btn", "Link kopieren");
  copy.addEventListener("click", () => { navigator.clipboard && navigator.clipboard.writeText(link).then(() => copy.textContent = "✓ Kopiert"); });
  infoDialog("📱 Handy verbinden", [qrNode(link), steps, warn, copy]);
});
$("ntfyGen").addEventListener("click", () => {
  const a = new Uint8Array(9); crypto.getRandomValues(a);
  $("sNtfyTopic").value = "kira-" + Array.from(a, b => (b % 36).toString(36)).join("") + "-" + slug(S.location || "home");
});
$("ntfyTest").addEventListener("click", async () => {
  const saved = { s: S.ntfyServer, t: S.ntfyTopic };
  S.ntfyServer = $("sNtfyServer").value.trim() || "https://ntfy.sh"; S.ntfyTopic = $("sNtfyTopic").value.trim();
  if (!S.ntfyTopic) { $("ntfyResult").textContent = "Bitte zuerst einen Kanal eintragen oder erzeugen."; Object.assign(S, { ntfyServer: saved.s, ntfyTopic: saved.t }); return; }
  try { await ntfyPublish(S.ntfyTopic, "Hallo von KIRA aus der Küche 👋", "KIRA – Test"); $("ntfyResult").textContent = "✅ Gesendet. In der ntfy-App den Kanal „" + S.ntfyTopic + "“ abonnieren."; }
  catch (e) { $("ntfyResult").textContent = "❌ " + e.message; }
  S.ntfyServer = saved.s; S.ntfyTopic = saved.t;
});

/* Einrichtung am Handy über den Link aus dem QR-Code */
/* Typische Familienrollen – zum schnellen Anlegen ohne Tippen */
const ROLE_PRESETS = [["Papa", "👨"], ["Mama", "👩"], ["Oma", "👵"], ["Opa", "👴"]];
function missingRoles(list) { return ROLE_PRESETS.filter(([n]) => !(list || []).some(m => norm(m.name) === norm(n))); }
function makeMember(name, emoji, kid) {
  return Object.assign(newMember(!!kid), { id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: String(name).trim().slice(0, 30), emoji: emoji || (kid ? "🧒" : "🧑") });
}
async function askNewPerson() {
  const name = el("input"); name.placeholder = "z. B. Tante Eva oder Alex"; name.autocomplete = "given-name";
  const kind = await dialog("👤 Wer bist du?", [el("p", "note", "Der Name, so wie die Familie dich ruft."), name],
    [{ label: "Abbrechen", value: null }, { label: "🧒 Kind", value: () => name.value.trim() ? "kid" : null }, { label: "🧑 Erwachsen", value: () => name.value.trim() ? "adult" : null, primary: true }]);
  return kind ? makeMember(name.value, null, kind === "kid") : null;
}
async function phoneSetupFromHash() {
  const m = location.hash.match(/^#setup=([A-Za-z0-9_-]+)/);
  if (!m) return false;
  history.replaceState(null, "", location.pathname + location.search);   // Zugangsdaten nicht in der Adresszeile lassen
  let cfg;
  try { cfg = JSON.parse(unb64url(m[1])); } catch (e) { addSystem("⚠️ Der Einrichtungs-Link ist ungültig."); return false; }
  const box = el("div", "choice-list");
  let pick = await new Promise(resolve => {
    (cfg.m || []).forEach(x => { const b = el("button", "btn", x.emoji + " " + x.name + (x.kid ? " (Kind)" : "")); b.addEventListener("click", () => { closeDialog(x.id); }); box.appendChild(b); });
    missingRoles(cfg.m).forEach(([n, e]) => { const b = el("button", "btn", e + " " + n); b.addEventListener("click", () => closeDialog("__role:" + n)); box.appendChild(b); });
    const nw = el("button", "btn", "👤 Jemand anderes …"); nw.addEventListener("click", () => closeDialog("__new")); box.appendChild(nw);
    const tab = el("button", "btn", "📟 Das ist ein weiteres Tablet"); tab.addEventListener("click", () => closeDialog("__tablet")); box.appendChild(tab);
    dialog("📱 KIRA einrichten", ["Wessen Gerät ist das?", box], [{ label: "Abbrechen", value: null }]).then(resolve);
  });
  if (pick && (pick === "__new" || pick.startsWith("__role:"))) {
    const role = pick.startsWith("__role:") ? ROLE_PRESETS.find(r => r[0] === pick.slice(7)) : null;
    const x = role ? makeMember(role[0], role[1], false) : await askNewPerson();
    if (!x) return false;
    const same = (cfg.m || []).find(y => norm(y.name) === norm(x.name));
    if (same) pick = same.id;
    else { cfg.m = (cfg.m || []).concat([{ id: x.id, name: x.name, emoji: x.emoji, kid: x.kid, aliases: "", model: x.model, web: x.web, budget: x.budget }]); pick = x.id; }
  }
  if (!pick) return false;
  const profiles = S.profiles.filter(p => p.household).concat((cfg.m || []).map(x => Object.assign({ prompt: x.kid ? KID_PROMPT : "", ha: false, voice: { s: [] } }, memberById(x.id) || {}, x)));
  const viaHub = !!(cfg.hk && cfg.ht);
  Object.assign(S, {
    serverUrl: cfg.u || S.serverUrl, serverToken: cfg.t || S.serverToken, serverClaude: !!(cfg.u && cfg.t) && !S.key, serverSync: !!(cfg.u && cfg.t) && !viaHub,
    hubClient: viaHub && pick !== "__tablet", hubKey: cfg.hk || S.hubKey, hubTopic: cfg.ht || S.hubTopic, pushPrivate: cfg.pp != null ? !!cfg.pp : S.pushPrivate,
    ntfyServer: cfg.n || S.ntfyServer, ntfyTopic: cfg.c || S.ntfyTopic, calEnabled: !!cfg.cal && !!cfg.u, calName: cfg.cn || S.calName,
    location: cfg.loc || S.location, lang: cfg.lang || S.lang, profiles,
    deviceRole: pick === "__tablet" ? "tablet" : "phone", deviceMember: pick === "__tablet" ? "" : pick
  });
  if (S.deviceRole === "phone") Object.assign(S, { wakeEnabled: false, idleMinutes: 0, briefing: false, motion: false, splitView: false, notesAnnounce: false });
  saveS();
  if (viaHub) hubStart();   // gleich verbinden, nicht erst nach dem Schließen des Dialogs
  const me = memberById(S.deviceMember);
  const info = [el("p", "note", "✅ Fertig" + (me ? " – hallo " + me.name + "!" : "") + " Listen, Rezepte, Pinnwand" + (S.calEnabled ? " und Kalender" : "") + " sind jetzt verbunden" + (viaHub ? " – verschlüsselt über das Küchen-Tablet." : "."))];
  if (S.ntfyTopic && me) {
    info.push(el("p", "note", "Für Push-Nachrichten: App „ntfy“ installieren → ＋ → diese zwei Kanäle abonnieren:"));
    const code = el("div", "code-box"); code.textContent = S.ntfyTopic + "\n" + memberTopic(me); info.push(code);
    const a = el("a", "btn", "ntfy-App öffnen"); a.href = "ntfy://" + (S.ntfyServer || "https://ntfy.sh").replace(/^https:\/\//, "") + "/" + memberTopic(me); info.push(a);
  }
  info.push(el("p", "note", "Tipp: Im Browser-Menü „Zum Startbildschirm hinzufügen“."));
  await infoDialog("📱 Eingerichtet", info);
  if (syncReady()) syncNow();
  return true;
}

/* Geteilte Links (Handy: „Teilen → KIRA“) als Rezept importieren */
function sharedRecipeFromUrl() {
  const q = new URLSearchParams(location.search);
  const raw = q.get("url") || q.get("text") || "";
  const url = (raw.match(/https?:\/\/\S+/) || [])[0];
  if (!url) return null;
  history.replaceState(null, "", location.pathname);
  return url;
}

/* Handy: Benachrichtigungen auch bei geschlossener KIRA → ntfy-App mit dem eigenen Kanal */
function ntfySubLink(topic, label) {
  const host = (S.ntfyServer || "https://ntfy.sh").replace(/^https?:\/\//, "").replace(/\/+$/, "");
  return "ntfy://" + host + "/" + encodeURIComponent(topic) + "?display=" + encodeURIComponent(label || "KIRA");
}
function myNtfyTopic() { const me = memberById(S.deviceMember); return me && S.ntfyTopic ? memberTopic(me) : ""; }
function renderNtfySub() {
  const box = $("ntfySubBox"); if (!box) return;
  box.innerHTML = "";
  const t = S.deviceRole === "phone" ? myNtfyTopic() : "";
  if (!t) return;
  box.append(el("p", "note", "📲 Damit Nachrichten auch ankommen, wenn KIRA am Handy zu ist: kostenlose App „ntfy“ installieren (Play Store / App Store), dann hier tippen – oder in ntfy „+“ → Kanal: " + t));
  const a = el("a", "btn primary", "📲 In der ntfy-App abonnieren"); a.href = ntfySubLink(t, "KIRA – " + ((memberById(S.deviceMember) || {}).name || ""));
  a.addEventListener("click", () => store.set("ntfySubDone", true));
  const c = el("button", "btn", "Kanal kopieren"); c.addEventListener("click", () => { try { navigator.clipboard.writeText(t); addSystem("📋 Kanal kopiert: " + t); } catch (e) {} });
  const row = el("div", "row"); row.append(a, c); box.appendChild(row);
}
