"use strict";
/* ============================================================
   KIRA – für Kinder & Familie
   - Notfall-Modus („Ich hab mich geschnitten“, „Es brennt“) und „Kira, hol Mama“
   - Leiser Elternhinweis bei großen Fragen oder Kummer
   - Wunschzettel (nur die Eltern sehen, was schon besorgt ist)
   - Adventkalender (je Kind ein Türchen pro Tag) und „Wie oft noch schlafen?“
   - Stopptanz
   ============================================================ */

/* ---------------- Wer spricht? ---------------- */
function whoSpeaks() {
  const p = profile();
  if (p && !p.household && memberById(p.id)) return memberById(p.id);
  const sp = speakerInfo();
  return sp.known ? memberById(sp.id) : null;
}
function adultMembers() { return members().filter(m => !m.kid); }
function kidMembers() { return members().filter(m => m.kid); }
async function pickKid(title) {
  const ks = kidMembers(); if (ks.length <= 1) return ks[0] || null;
  const box = el("div", "choice-list");
  ks.forEach(m => { const b = el("button", "btn", m.emoji + " " + m.name); b.addEventListener("click", () => closeDialog(m.id)); box.appendChild(b); });
  const id = await dialog(title, [box], [{ label: "Abbrechen", value: null }]);
  return id ? memberById(id) : null;
}

/* ---------------- Eltern benachrichtigen ----------------
   ntfy-Push an die Handys der Erwachsenen + verschlüsselt über die Tablet-Zentrale an offene KIRA-Handys.
   level: "info" (leiser Hinweis) · "call" (bitte kommen) · "alarm" (Notfall) */
async function notifyParents(title, text, level, only, extra) {
  const targets = only && only.length ? only : adultMembers();
  let topics = targets.map(memberTopic).filter(Boolean);
  if (!topics.length && S.ntfyTopic && level !== "info") topics = [S.ntfyTopic];   // ohne Personen-Kanäle: Familienkanal (nicht für leise Hinweise)
  const o = level === "alarm" ? { priority: 5, tags: ["rotating_light"] } : level === "call" ? { priority: 5, tags: ["bell"] } : level === "remind" ? { priority: 4, tags: ["alarm_clock"] } : { priority: 3, tags: ["information_source"] };
  let sent = 0;
  for (const t of topics) { try { await ntfyPublish(t, text, title, null, o); sent++; } catch (e) {} }
  if (typeof hubActive === "function" && hubActive()) {
    const msg = Object.assign({ t: "alert", level, title, text, to: targets.map(m => m.id), member: (whoSpeaks() || {}).id || "" }, extra || {});
    if (await hubSend(hubIsHub() ? "c" : "h", msg)) sent++;
  }
  return sent;
}
/* Hinweis/Alarm, der von einem anderen Gerät kommt (über die Zentrale) */
let alertRing = null;
function alertShow(o) {
  if (o.to && o.to.length && S.deviceRole === "phone" && !o.to.includes(S.deviceMember)) return;
  if (o.level === "pic") { if (S.deviceRole === "phone") pictureReceive(o); return; }   // Bild von den Kindern
  if (o.level === "remind") {                                // Erinnerung, die das Tablet für diese Person auslöst
    const r = o.rid && reminders.find(x => x.id === o.rid);
    if (r && r.fired) return;                                // hat hier schon geklingelt
    if (r) { r.fired = true; remSave(); }
    newGroup(); add("warn", "⏰ " + (o.text || o.title));
    tone(880, 0.25, 0.5); setTimeout(() => tone(1175, 0.25, 0.5), 300); setTimeout(() => tone(880, 0.25, 0.5), 600);
    if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
    dialog("⏰ Erinnerung", [el("p", null, o.text || "")], [{ label: "Okay", value: 1, primary: true }]);
    try { if ("Notification" in window && Notification.permission === "granted") new Notification("⏰ Erinnerung", { body: o.text || "", tag: "kira-remind" }); } catch (e) {}
    return;
  }
  if (o.level === "msg") {                                   // „Sag Papa, dass …“ – leise, aber sichtbar
    newGroup(); add("system", "📌 " + o.title + (o.text ? ": " + o.text : "")); tone(880, 0.12, 0.25); setTimeout(() => tone(1175, 0.12, 0.25), 150);
    if (navigator.vibrate) navigator.vibrate(200);
    try { if ("Notification" in window && Notification.permission === "granted") new Notification(o.title, { body: o.text || "", tag: "kira-msg" }); } catch (e) {}
    return;
  }
  const loud = o.level !== "info";
  newGroup(); add(loud ? "warn" : "system", (o.level === "alarm" ? "🚨 " : o.level === "call" ? "🔔 " : "ℹ️ ") + o.title + (o.text ? " – " + o.text : ""));
  if (loud) {
    let n = 0; clearInterval(alertRing);
    const ring = () => { tone(880, 0.25, 0.6); setTimeout(() => tone(660, 0.25, 0.6), 280); if (navigator.vibrate) navigator.vibrate([300, 150, 300]); if (++n > (o.level === "alarm" ? 20 : 4)) clearInterval(alertRing); };
    ring(); alertRing = setInterval(ring, 2500);
    if (S.deviceRole !== "phone") speak(o.title + (o.text ? ". " + o.text : ""), true);
    dialog((o.level === "alarm" ? "🚨 " : "🔔 ") + o.title, [el("p", null, o.text || "")], [{ label: "Ich komme!", value: 1, primary: true }]).then(() => clearInterval(alertRing));
  }
  try { if (document.hidden && "Notification" in window && Notification.permission === "granted") new Notification(o.title, { body: o.text || "", tag: "kira-alert", renotify: true }); } catch (e) {}
}

/* ---------------- Notfall ---------------- */
const SOS_NUMBERS_AT = { "144": "Rettung", "122": "Feuerwehr", "133": "Polizei", "112": "Euro-Notruf", "01 406 43 43": "Vergiftungsinformation", "1450": "Gesundheitsnummer (kein Notfall)", "147": "Rat auf Draht – für Kinder" };
const SOS = {
  injury: { title: "Verletzt", nums: ["144", "1450"], say: "Ich hole Mama und Papa.",
    steps: ["Bleib ruhig sitzen – Hilfe kommt.", "Wenn es blutet: ein sauberes Tuch fest auf die Stelle drücken.", "Ruf laut nach Mama oder Papa."] },
  burn: { title: "Verbrannt", nums: ["144", "1450"], say: "Ich hole Mama und Papa.",
    steps: ["Halte die Stelle unter kühles, nicht eiskaltes Wasser.", "Kein Eis, keine Creme.", "Ruf laut nach Mama oder Papa."] },
  fire: { title: "Feuer oder Rauch", nums: ["122", "112"], say: "Geh sofort raus aus dem Raum. Ich hole Mama und Papa.",
    steps: ["Geh sofort raus aus dem Raum und mach die Tür hinter dir zu.", "Nicht selbst löschen, nichts mitnehmen, nicht verstecken.", "Ruf ganz laut nach Mama oder Papa. Wenn niemand da ist: Feuerwehr 122."] },
  poison: { title: "Etwas geschluckt", nums: ["01 406 43 43", "144"], say: "Ich hole Mama und Papa.",
    steps: ["Nichts mehr in den Mund nehmen.", "Nicht absichtlich erbrechen.", "Packung oder Rest aufheben und Mama oder Papa zeigen.", "Eltern: Vergiftungsinformation 01 406 43 43 anrufen. Batterie/Knopfzelle verschluckt oder Atemnot: sofort 144."] },
  breath: { title: "Jemand braucht sofort Hilfe", nums: ["144", "112"], say: "Ruf sofort die Rettung, eins vier vier! Ich hole Mama und Papa.",
    steps: ["Ruf die Rettung: 144 (geht von jedem Handy, auch gesperrt: 112).", "Sag, wo ihr wohnt und was passiert ist.", "Hol einen Erwachsenen oder die Nachbarn."] },
  help: { title: "Hilfe gerufen", nums: ["144", "122", "133", "112"], say: "Ich hole Mama und Papa.",
    steps: ["Bleib, wo du bist, wenn es sicher ist.", "Ruf laut nach Mama oder Papa.", "Wenn niemand kommt und es gefährlich ist: 112."] }
};
function sosKind(text) {
  const t = norm(text);
  if (/\b(wacht nicht auf|atmet nicht|bewusstlos|kriegt keine luft|krieg keine luft|bekommt keine luft|bekomme keine luft|kann nicht atmen|ist umgefallen und|reagiert nicht)\b/.test(t)) return "breath";
  if (/^(hilfe )?(feuer|feuer feuer|es brennt)( hilfe)?$|\b(es brennt|da brennt|brennt (es|was|der|die|das)|es raucht|riecht (verbrannt|nach rauch|nach gas)|nach gas riecht|qualm)\b/.test(t) && !/\b(augen|hals|wunde|zunge|im mund)\b/.test(t)) return "fire";
  if (/\b(geschluckt|verschluckt|getrunken|gegessen|in den mund)\b/.test(t) && /\b(tablette\w*|medikament\w*|medizin|pille\w*|putzmittel|spulmittel|waschmittel|reiniger|batterie\w*|knopfzelle\w*|zigarette\w*|gift\w*|pilz\w*|beeren|lampenol|tabs?|spulmaschinentab\w*|chemie)\b/.test(t)) return "poison";
  if (/\bich (hab|habe) mich (verbrannt|verbruht)\b|\bverbrennung\b/.test(t)) return "burn";
  if (/\bich (hab|habe) mich (geschnitten|verletzt|gestossen)\b|\b(ich blute|es blutet|blutet (stark|so|ganz)|ganz viel blut|bin (hingefallen|gesturzt|runtergefallen))\b/.test(t)) return "injury";
  if (/^(kira )?(hilfe|hilfe hilfe|notfall|ich brauche hilfe|ich brauch hilfe|schnell hilfe|hilf mir schnell)( kira)?$/.test(t)) return "help";
  return null;
}
async function sosOpen(kind, said) {
  const k = SOS[kind] || SOS.help, who = whoSpeaks();
  stopSpeaking(); if (videoIsOpen()) mediaClose(); if (radioIsOn()) radioStop();
  const v = mediaOpen("sos", "🚨 " + k.title);
  const status = el("div", "sos-status", "📣 Ich gebe Mama und Papa Bescheid …");
  const steps = el("ol", "sos-steps"); k.steps.forEach(s => steps.appendChild(el("li", null, s)));
  const nums = el("div", "sos-nums");
  // Nur Anzeige – KIRA wählt nie selbst und es gibt keine antippbaren Telefon-Links
  const list = !S.sosNumbers ? [] : (S.country || "AT").toUpperCase() === "AT" ? k.nums : ["112"];
  list.forEach(nr => { const a = el("div", "sos-num"); a.append(el("b", null, nr), el("span", null, SOS_NUMBERS_AT[nr] || "Notruf")); nums.appendChild(a); });
  const ok = mediaBtn("✅ Alles wieder gut", async () => { mediaClose(); await notifyParents("✅ Entwarnung", (who ? who.name + ": " : "") + "Alles wieder gut.", "call"); addSystem("✅ Entwarnung geschickt."); }, "primary");
  v.body.append(status, steps, nums, ok);
  speak(k.say + " " + k.steps.slice(0, 2).join(" "), true);
  const text = (who ? who.name + " " : "Am Tablet: ") + "„" + String(said || k.title).slice(0, 120) + "“ – bitte sofort nachsehen!";
  const sent = await notifyParents("🚨 " + k.title + (who ? " – " + who.name : ""), text, "alarm");
  status.textContent = sent ? "📣 Mama und Papa sind benachrichtigt." : "⚠️ Ich kann niemanden am Handy erreichen – ruf ganz laut!";
  status.classList.toggle("bad", !sent);
  logParent("🚨 " + k.title, text);
  return sent;
}
/* „Kira, hol Mama“ */
function callTarget(text) {
  const t = norm(text);
  const m = t.match(/^(kira )?(hol|hole|ruf|rufe|holst du|kannst du|bitte hol|sag) (mal |bitte |schnell )?(die |den |meine |meinen )?([a-z]+)( und ([a-z]+))?( bitte)?( (her|holen|rufen|bescheid|kommen|in die kuche))*( bitte)?$/);
  if (!m) return null;
  const names = [m[5], m[7]].filter(Boolean).filter(x => !/^(bitte|mal)$/.test(x));
  if (!names.length) return null;
  const found = [];
  for (const n of names) {
    if (/^(eltern|erwachsenen)$/.test(n)) { found.push(...adultMembers()); continue; }
    const mm = findMemberByName(n);
    if (mm) { found.push(mm); continue; }
    if (/^(mama|mami|mutti|mutter|papa|papi|vati|vater|papa)$/.test(n)) { found.push(...adultMembers()); continue; }   // Rollen ohne Namen: alle Erwachsenen
    return null;
  }
  return found.length ? [...new Set(found)] : (members().length ? null : []);
}
async function callParent(targets, said) {
  const who = whoSpeaks();
  const label = targets.length ? targets.map(m => m.name).join(" und ") : "Mama und Papa";
  const sent = await notifyParents("🔔 " + (who ? who.name : "Jemand") + " ruft dich", (who ? who.name + " möchte" : "Bitte") + " dass du kommst" + (S.deviceRole === "phone" ? "." : " – in die Küche."), "call", targets);
  newGroup(); add("user", said || "Hol " + label);
  add("assistant", sent ? "🔔 Ich hab " + label + " Bescheid gegeben." : "Ich kann " + label + " gerade nicht am Handy erreichen – ruf ganz laut!");
  speak(sent ? "Ich hab " + label + " Bescheid gegeben." : "Ich kann " + label + " nicht erreichen. Ruf ganz laut!", true);
  return sent;
}

/* ---------------- Leiser Elternhinweis ---------------- */
let parentLog = store.get("parentLog", []);
function logParent(title, text) { parentLog.unshift({ ts: Date.now(), title, text }); parentLog = parentLog.slice(0, 50); store.set("parentLog", parentLog); renderParentLog(); }
async function toolTellParents(input) {
  if (!S.parentNotes) return { ok: true, hinweis: "Elternhinweise sind ausgeschaltet." };
  const who = whoSpeaks(), topic = String(input.topic || "").slice(0, 160);
  if (!topic) return { fehler: "Thema fehlt" };
  const title = "ℹ️ " + (who ? who.name : "Ein Kind") + (input.kind === "feeling" ? " braucht vielleicht eine Umarmung" : " hatte eine große Frage");
  logParent(title, topic);
  const sent = await notifyParents(title, topic, "info");
  return { ok: true, eltern_informiert: sent > 0, hinweis: "Dem Kind nichts davon sagen, außer es fragt." };
}

/* ---------------- Wunschzettel ---------------- */
let wishes = store.get("wishes", []);
SYNC_COLS.wishes = { get: () => wishes, set: v => { wishes = v; store.set("wishes", wishes); if (mediaKind === "wishes") wishesOpen(); } };
function wishesSave() { store.set("wishes", wishes); markDirty("wishes"); }
function wishOcc() { const d = new Date(); return d.getMonth() >= 9 || (d.getMonth() === 0 && d.getDate() < 7) ? "Weihnachten" : "Geburtstag"; }
async function wishAdd(member, text, occ) {
  text = String(text || "").trim().replace(/[.!]+$/, "");
  if (!text) return null;
  const w = { id: shopId(), member: member ? member.id : "familie", text: text.slice(0, 140), occ: occ || wishOcc(), ts: Date.now(), got: false };
  wishes.push(w); wishesSave();
  const name = member ? member.name : "Familie";
  notifyParents("🎁 Neuer Wunsch", S.pushPrivate ? "Neuer Wunsch auf " + name + "s Wunschzettel – in KIRA ansehen." : name + " wünscht sich: " + w.text, "info");
  return w;
}
function wishesOf(id) { return wishes.filter(w => w.member === id); }
function toolWishlist(input) {
  const p = profile(), kid = !!p.kid || ((whoSpeaks() || {}).kid);
  const me = whoSpeaks();
  const target = input.member ? (findMemberByName(input.member) || memberById(input.member)) : me;
  const a = input.action || "add";
  if (a === "add") {
    if (!target && kidMembers().length) return { fehler: "Für wen ist der Wunsch? Frag nach dem Namen und ruf wishlist mit member auf." };
    return wishAdd(target, input.item, input.occasion).then(w => w ? { gespeichert: w.text, fuer: target ? target.name : "Familie", hinweis: "Sag es dem Kind liebevoll – das Christkind bzw. die Eltern sehen den Wunschzettel. Nichts versprechen." } : { fehler: "Wunsch fehlt" });
  }
  if (a === "list") {
    const ws = target ? wishesOf(target.id) : wishes;
    return { wuensche: ws.map(w => kid ? w.text : w.text + (w.got ? " (besorgt)" : "") + (target ? "" : " – " + ((memberById(w.member) || {}).name || "Familie"))) };
  }
  if (a === "remove") {
    const w = wishes.find(x => norm(x.text).includes(norm(input.item || "")) && (!target || x.member === target.id));
    if (!w) return { fehler: "Nicht auf dem Wunschzettel" };
    if (kid && me && w.member !== me.id) return { fehler: "Nur eigene Wünsche." };
    wishes = wishes.filter(x => x !== w); wishesSave(); return { entfernt: w.text };
  }
  if (a === "got") {
    if (kid) return { fehler: "Das dürfen nur Mama und Papa." };
    const w = wishes.find(x => norm(x.text).includes(norm(input.item || "")));
    if (!w) return { fehler: "Nicht gefunden" };
    w.got = true; wishesSave(); return { ok: true, besorgt: w.text };
  }
  return { fehler: "Unbekannte Aktion" };
}
/* Kinder sehen ihren eigenen Zettel (ohne „besorgt“) – Eltern alles, mit PIN */
async function wishesOpen(forKid) {
  const p = profile(), me = whoSpeaks();
  const kidView = forKid || p.kid || (me && me.kid);
  if (kidView) {
    const k = forKid || (p.kid ? memberById(p.id) || p : me);
    const v = mediaOpen("wishes", "🎁 Wunschzettel von " + k.name);
    const list = el("div", "wish-paper");
    const mine = wishesOf(k.id);
    if (!mine.length) list.appendChild(el("p", "note", "Noch leer. Sag zum Beispiel: „Ich wünsche mir ein Fahrrad.“"));
    mine.forEach(w => { const r = el("div", "wish-item"); r.append(el("span", null, "⭐ " + w.text)); const d = el("button", "g-del", "🗑"); d.addEventListener("click", () => { wishes = wishes.filter(x => x !== w); wishesSave(); wishesOpen(k); }); r.appendChild(d); list.appendChild(r); });
    v.body.appendChild(list);
    v.tools.append(mediaBtn("🎤 Neuer Wunsch", () => { mediaClose(); unlockAudio(); speak("Was wünschst du dir?").then(() => startListening(t => { if (t) wishAdd(k, t.replace(/^ich wunsch(e)? mir\s*/i, "")).then(() => wishesOpen(k)); })); }, "primary"));
    return;
  }
  if (!(await requirePin("Der Wunschzettel für die Eltern ist mit der PIN geschützt."))) return;
  const v = mediaOpen("wishes", "🎁 Wunschzettel – Elternansicht");
  const box = el("div", "wish-parents");
  const groups = kidMembers().length ? kidMembers() : [{ id: "familie", name: "Familie", emoji: "👨‍👩‍👧" }];
  groups.forEach(k => {
    const col = el("div", "wish-col"); col.appendChild(el("h3", null, (k.emoji || "") + " " + k.name));
    const ws = wishesOf(k.id);
    if (!ws.length) col.appendChild(el("p", "note", "Noch keine Wünsche."));
    ws.forEach(w => {
      const r = el("label", "wish-item" + (w.got ? " got" : "")), cb = el("input"); cb.type = "checkbox"; cb.checked = !!w.got;
      cb.addEventListener("change", () => { w.got = cb.checked; wishesSave(); r.classList.toggle("got", w.got); });
      const d = el("button", "g-del", "🗑"); d.addEventListener("click", e => { e.preventDefault(); wishes = wishes.filter(x => x !== w); wishesSave(); wishesOpen(); });
      r.append(cb, el("span", null, w.text + " · " + w.occ), d); col.appendChild(r);
    });
    box.appendChild(col);
  });
  v.body.appendChild(box);
}
function wishLocal(text) {
  const m = String(text).match(/^\s*(?:kira[, ]*)?(?:ich w[üu]nsch(?:e)? mir(?: zu (?:weihnachten|meinem geburtstag))?|schreib (?:mir )?auf meinen wunschzettel|auf meinen wunschzettel(?: kommt)?|ich will zu weihnachten|ich h[äa]tte gern(?:e)? zu weihnachten)\s*[:,]?\s*(.{2,})$/i);
  if (!m || /^(dass|das ihr|dass ihr|ruhe|mehr zeit)\b/i.test(m[1].trim())) return false;
  const item = m[1];
  (async () => {
    let who = whoSpeaks();
    if (!who && kidMembers().length) who = await pickKid("🎁 Wessen Wunsch ist das?");
    if (!who && kidMembers().length) return;
    newGroup(); add("user", text);
    const w = await wishAdd(who, item);
    const reply = "🎁 Steht auf " + (who ? who.name + "s" : "dem") + " Wunschzettel: " + w.text + ".";
    add("assistant", reply); speak("Ich hab es auf " + (who ? "deinen" : "den") + " Wunschzettel geschrieben: " + w.text + ".", true);
  })();
  return true;
}

/* ---------------- Adventkalender ---------------- */
let advent = store.get("advent", {});
SYNC_COLS.advent = { get: () => advent, set: v => { advent = v || {}; store.set("advent", advent); if (mediaKind === "advent" && adventFor) adventOpen(adventFor); } };
function adventSave() { try { store.set("advent", advent); } catch (e) {} markDirty("advent"); }
const ADVENT_PLAN = [null, "story", "riddle", "coloring", "story", "move", "nikolo", "story", "joke", "coloring", "story", "riddle", "kindness", "story", "move", "coloring", "story", "riddle", "craft", "story", "joke", "coloring", "story", "move", "finale"];
const ADVENT_ICON = { story: "📖", riddle: "❓", coloring: "🖍️", move: "💃", nikolo: "🎅", joke: "😄", kindness: "💛", craft: "✂️", finale: "⭐" };
/* Hinter jedem Türchen: ein Sammel-Sticker, ein gemaltes Bild und dann wird vorgelesen */
const ADVENT_STICKERS = [null, "⭐", "⛄", "🦌", "🍪", "🔔", "🎅", "🧦", "🕯️", "❄️", "🦊", "🐧", "🧸", "🍊", "🛷", "🦉", "🌟", "🧤", "☃️", "🐿️", "🍫", "🎶", "🎁", "🎄", "👼"];
let adventPics = store.get("adventPics", {});     // Bilder bleiben am Gerät (zu groß für den Abgleich)
function adventPic(key, c) { return adventPics[key] || (c && c.svg) || ""; }
function adventPicSave(key, svg) { adventPics[key] = svg; try { store.set("adventPics", adventPics); } catch (e) { delete adventPics[key]; } }
const ADVENT_TASK = {
  story: "das nächste Kapitel der Fortsetzungsgeschichte (ca. 150 Wörter, endet mit einem kleinen Spannungsbogen)",
  finale: "das letzte Kapitel der Fortsetzungsgeschichte mit einem warmen, glücklichen Ende am Heiligen Abend (ca. 180 Wörter); das Christkind kommt heute",
  riddle: "ein winterliches Rätsel für Kinder (Frage im text, Lösung in answer)",
  coloring: "ein winterliches Ausmalbild-Motiv (in draw beschreiben, eigene Figuren) und im text ein, zwei Sätze dazu",
  move: "ein kurzes Bewegungsspiel für drinnen (z. B. wie ein Rentier hüpfen), gut machbar, ungefährlich",
  nikolo: "eine kleine Nikolo-Geschichte zum 6. Dezember (der Nikolo ist freundlich, kein Krampus) mit einer Idee zum Schuhe-Putzen",
  joke: "ein kindgerechter Winterwitz und eine staunenswerte Wissens-Frage mit Antwort im text",
  kindness: "eine kleine gute Tat für heute (jemandem helfen, ein Kompliment machen …)",
  craft: "eine einfache Bastel- oder Back-Idee, die man gemeinsam mit Mama oder Papa macht (Material aus dem Haushalt)"
};
let adventFor = null;
function adventToday() { const d = new Date(); return d.getMonth() === 11 ? Math.min(d.getDate(), 25) : 0; }
function adventKey(mid, day) { return mid + ":" + day; }
function adventOrder(mid) {   // feste, aber gemischte Reihenfolge der Türchen je Kind
  let s = 0; for (const c of String(mid)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  const a = Array.from({ length: 24 }, (_, i) => i + 1);
  for (let i = a.length - 1; i > 0; i--) { s = (s * 1103515245 + 12345) >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
async function adventOpen(forMember) {
  let k = forMember || whoSpeaks();
  if (!k || !k.kid) k = kidMembers().length === 1 ? kidMembers()[0] : (k && k.kid ? k : null);
  if (!k && kidMembers().length > 1) k = await pickKid("🎄 Wessen Adventkalender?");
  if (!k) k = { id: "familie", name: "Familie", kid: true };
  adventFor = k;
  const today = adventToday();
  const v = mediaOpen("advent", "🎄 Adventkalender" + (k.id !== "familie" ? " von " + k.name : ""));
  if (!today) {
    const n = sleepsUntil(nextDate(12, 1));
    v.body.appendChild(el("div", "count-big", "Der Adventkalender geht am 1. Dezember auf – noch " + n + " mal schlafen!"));
    return;
  }
  const grid = el("div", "advent-grid");
  adventOrder(k.id).forEach(day => {
    const c = advent[adventKey(k.id, day)], b = el("button", "door");
    const state = c && c.opened ? "open" : day > today ? "locked" : day === today ? "today" : "ready";
    b.classList.add(state);
    b.append(el("span", "door-n", String(day)), el("span", "door-i", state === "open" ? ADVENT_STICKERS[day] || ADVENT_ICON[c.type] || "🎁" : state === "locked" ? "🔒" : "🎁"));
    b.addEventListener("click", () => {
      if (day > today) { const n = day - today; setStatus("🔒 Noch " + n + " mal schlafen!"); speak("Dieses Türchen ist erst in " + n + (n === 1 ? " Tag" : " Tagen") + " dran. Noch " + n + " mal schlafen!", true); b.classList.add("shake"); setTimeout(() => b.classList.remove("shake"), 500); return; }
      adventDoor(k, day);
    });
    grid.appendChild(b);
  });
  v.body.appendChild(grid);
}
async function adventDoor(k, day) {
  const key = adventKey(k.id, day), type = ADVENT_PLAN[day] || "story";
  const v = mediaOpen("door", "🎁 Türchen " + day);
  v.tools.append(mediaBtn("🎄 Kalender", () => adventOpen(k)));
  unlockAudio();
  // Türchen geht auf (zwei Flügel schwingen auf)
  const gate = el("div", "door-gate");
  gate.innerHTML = '<div class="dg-l"><span>' + day + '</span></div><div class="dg-r"></div><div class="dg-glow"></div>';
  v.body.appendChild(gate);
  tone(990, 0.08, 0.2); setTimeout(() => tone(1320, 0.1, 0.25), 140); setTimeout(() => tone(1760, 0.14, 0.2), 300);
  gate._t = Date.now(); setTimeout(() => gate.classList.add("open"), 60);
  let c = advent[key];
  const wait = el("div", "door-wait", "🎁 Das Türchen geht auf …");
  if (!c || !adventPic(key, c)) {
    setTimeout(() => { if (gate.isConnected) v.body.appendChild(wait); }, 900);
    if (!busy && !speaking) speak(c ? "Moment, ich male dir noch das Bild für dein Türchen." : "Oh, was ist da wohl drin? Einen Moment!", true);
  }
  if (!c && adventPrefetchP && adventPrefetchKey === key) { try { await adventPrefetchP; } catch (e) {} c = advent[key]; }   // wird gerade vorbereitet
  if (!c) {
    try { c = await adventMake(k, day, type, pct => { wait.textContent = "🎨 Ich male dein Türchen-Bild … " + pct + " %"; }); }
    catch (e) { wait.textContent = "⚠️ Das Türchen klemmt gerade (" + e.message + "). Bitte gleich nochmal probieren."; return; }
    advent[key] = c; adventSave();
  } else if (!adventPic(key, c) && (c.draw || c.title || c.text)) {
    // ältere Türchen hatten nur Text → Bild jetzt nachmalen
    try {
      const p = memberById(k.id) || profile();
      const svg = await drawSvgFor(p, budgetDecision().model, c.draw || ((c.title || "") + ": " + String(c.text || "").slice(0, 300)), c.type === "coloring", pct => { wait.textContent = "🎨 Ich male dein Türchen-Bild … " + pct + " %"; });
      if (svg) adventPicSave(key, svg);
    } catch (e) {}
  }
  if (mediaKind !== "door") return;
  await sleep(Math.max(0, 1100 - (Date.now() - (gate._t || 0))));
  v.body.innerHTML = "";
  if (!c.opened) { c.opened = Date.now(); adventSave(); }
  const svg = adventPic(key, c);
  const wrap = el("div", "door-show");
  const sticker = el("div", "door-sticker", ADVENT_STICKERS[day] || "⭐");
  const head = el("div", "door-type", (ADVENT_ICON[c.type] || "🎁") + " " + (c.title || "Türchen " + day));
  wrap.append(sticker, head);
  if (svg) { const box = el("div", "mv-svg door-pic"); box.appendChild(svgNode(svg)); wrap.appendChild(box); }
  const txt = el("div", "door-textbox"); txt.hidden = !!svg && !S.storyText && S.tts;
  txt.appendChild(el("p", "door-text", c.text || ""));
  const row = el("div", "row door-row");
  if (c.answer) {
    const a = el("p", "door-answer", "💡 " + c.answer); a.hidden = true; txt.appendChild(a);
    row.appendChild(mediaBtn("💡 Lösung", e => { a.hidden = false; txt.hidden = false; e.target.remove(); speak(c.answer, true); }, "primary"));
  }
  if (svg && c.type === "coloring") row.appendChild(mediaBtn("🖍️ Ausmalen", () => { const d = drawings.find(x => x.id === c.drawId) || drawingKeep({ title: c.title || "Advent", svg, coloring: true, by: k.id }); c.drawId = d.id; adventSave(); colorOpen(d); }, "primary"));
  row.append(mediaBtn("🔁 Nochmal", () => { stopSpeaking(); speak((c.title ? c.title + ". " : "") + (c.text || ""), true); }), mediaBtn("📝 Text", () => { txt.hidden = !txt.hidden; }));
  wrap.append(row, txt);
  v.body.appendChild(wrap);
  if (typeof owlCheer === "function") owlCheer(2500);
  tone(1320, 0.1, 0.22); setTimeout(() => tone(1760, 0.16, 0.22), 130);
  speak("Dein Sticker heute: " + (ADVENT_STICKER_NAMES[day] || "ein Stern") + "! " + (c.title ? c.title + ". " : "") + (c.text || ""), true);
}
const ADVENT_STICKER_NAMES = [null, "ein Stern", "ein Schneemann", "ein Rentier", "ein Keks", "eine Glocke", "der Nikolo", "ein Nikolo-Strumpf", "eine Kerze", "eine Schneeflocke", "ein Fuchs", "ein Pinguin", "ein Teddy", "eine Mandarine", "ein Schlitten", "eine Eule", "ein Glitzerstern", "ein Handschuh", "ein Schneemann im Schnee", "ein Eichhörnchen", "ein Stück Schokolade", "Musiknoten", "ein Geschenk", "ein Christbaum", "ein Engerl"];
async function adventMake(k, day, type, onPct) {
  const p = memberById(k.id) || profile(), prev = profile();
  hubRemoteMember = memberById(k.id) ? k.id : null;     // Budget & Kosten beim Kind
  let bd; try { bd = budgetDecision(); } finally { hubRemoteMember = null; }
  if (bd.blocked) throw new Error("Monatsbudget aufgebraucht");
  const model = bd.model;
  const story = Object.keys(advent).filter(x => x.startsWith(k.id + ":")).map(x => advent[x]).filter(c => (c.type === "story" || c.type === "finale") && c.sum).sort((a, b) => a.day - b.day).map(c => "Türchen " + c.day + ": " + c.sum);
  const sys = `Du gestaltest ein Türchen eines Adventkalenders für ein Kind in Österreich. Antworte NUR mit einem JSON-Objekt ohne Markdown:
{"title": "kurzer Titel", "text": "Text zum Vorlesen", "answer": "nur bei Rätseln/Wissensfragen, sonst leer", "draw": "IMMER: Beschreibung des Bildes hinter dem Türchen (Szene, Figuren, Stimmung; beim Rätsel nicht die Lösung zeigen)", "sum": "nur bei Geschichten: 1–2 Sätze Zusammenfassung des Kapitels"}
Regeln: warm, fröhlich, kindgerecht, einfache Sätze, nichts Gruseliges. In Österreich bringt das Christkind am 24. Dezember die Geschenke, am 6. Dezember kommt der Nikolo. Den Zauber nie verraten. Nur eigene, neu erfundene Figuren – keine aus Filmen, Serien, Büchern oder Spielen, keine fremden Liedtexte. Die Fortsetzungsgeschichte handelt von ${k.name === "Familie" ? "einem Kind" : k.name} und einem eigenen, erfundenen Wintertier-Freund.`;
  const user = "Heute ist Türchen " + day + ". Gestalte: " + (ADVENT_TASK[type] || ADVENT_TASK.story) + "." + (story.length ? "\nBisherige Kapitel:\n" + story.join("\n") : (type === "story" ? "\nDas ist das erste Kapitel." : ""));
  const data = await streamClaude(model, p, [{ role: "user", content: [{ type: "text", text: user }] }], {}, { system: sys, noTools: true, maxTokens: 900 });
  const us = data.usage || {}, tally = { in: us.input_tokens || 0, out: us.output_tokens || 0, cr: us.cache_read_input_tokens || 0, cw: us.cache_creation_input_tokens || 0, searches: 0 };
  recordUsage(p.id || prev.id, tally, costOf(model, tally)); renderUsage();
  const raw = data.content.filter(b => b.type === "text").map(b => b.text).join("");
  let j; try { j = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1)); } catch (e) { j = { title: "Türchen " + day, text: raw.replace(/[{}"]/g, "").slice(0, 900) }; }
  const c = { day, type, title: String(j.title || "").slice(0, 80), text: String(j.text || "").slice(0, 1500), answer: String(j.answer || "").slice(0, 300), sum: String(j.sum || "").slice(0, 300), draw: String(j.draw || j.title || "").slice(0, 400) };
  // Bild hinter dem Türchen (Ausmal-Türchen: zum Ausmalen, sonst bunt)
  try {
    const svg = await drawSvgFor(p, model, c.draw + (type === "coloring" ? "" : " – Bild hinter einem Adventkalender-Türchen, winterlich, gemütlich"), type === "coloring", onPct);
    if (svg) adventPicSave(adventKey(k.id, day), svg);
  } catch (e) {}
  return c;
}
/* Das heutige Türchen schon morgens vorbereiten (am Tablet, wenn nichts los ist) – dann geht es sofort auf */
let adventPrefetchP = null, adventPrefetchKey = "";
function adventPrefetch() {
  const day = adventToday();
  if (!day || day > 24 || adventPrefetchP || busy || speaking || listening || micPending || S.deviceRole === "phone" || !claudeReady()) return;
  if ((typeof hubIsClient === "function" && hubIsClient()) || new Date().getHours() < 5 || (typeof goodnightOn === "function" && goodnightOn()) || mediaKind === "door") return;
  const ks = kidMembers().length ? kidMembers() : [{ id: "familie", name: "Familie", kid: true }];
  const k = ks.find(x => !advent[adventKey(x.id, day)]); if (!k) return;
  adventPrefetchKey = adventKey(k.id, day);
  adventPrefetchP = adventMake(k, day, ADVENT_PLAN[day] || "story")
    .then(c => { if (!advent[adventPrefetchKey]) { advent[adventPrefetchKey] = c; adventSave(); } })
    .catch(e => micLog("Adventkalender vorbereiten: " + e.message))
    .finally(() => { adventPrefetchP = null; adventPrefetchKey = ""; });
}
setInterval(adventPrefetch, 10 * 60000); setTimeout(adventPrefetch, 120000);
function toolAdvent() { setTimeout(() => adventOpen(), 50); return { ok: true, hinweis: "Der Adventkalender ist offen – das Kind tippt selbst auf sein Türchen. Sag nur kurz etwas Fröhliches." }; }

/* ---------------- Wie oft noch schlafen? ---------------- */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(y, mo - 1, da);
}
function nextDate(month, day) { const t = new Date(); t.setHours(0, 0, 0, 0); let d = new Date(t.getFullYear(), month - 1, day); if (d < t) d = new Date(t.getFullYear() + 1, month - 1, day); return d; }
function sleepsUntil(d) { const t = new Date(); t.setHours(0, 0, 0, 0); const x = new Date(d); x.setHours(0, 0, 0, 0); return Math.round((x - t) / 864e5); }
const COUNT_EVENTS = [
  [/weihnacht|christkind|heilig\w* abend|bescherung/, "Weihnachten", () => nextDate(12, 24)],
  [/nikolo|nikolaus/, "Nikolo", () => nextDate(12, 6)],
  [/silvester/, "Silvester", () => nextDate(12, 31)],
  [/neujahr|neues jahr/, "Neujahr", () => nextDate(1, 1)],
  [/ostern|osterhase/, "Ostern", () => { const t = new Date(); t.setHours(0, 0, 0, 0); let e = easter(t.getFullYear()); if (e < t) e = easter(t.getFullYear() + 1); return e; }],
  [/adventkalender|1\.? dezember|ersten dezember/, "zum Adventkalender", () => nextDate(12, 1)]
];
function countdownShow(title, date) {
  const n = sleepsUntil(date);
  const v = mediaOpen("countdown", "⏳ " + title);
  const big = el("div", "count-big", n === 0 ? "🎉 Heute ist " + title + "!" : n < 0 ? title + " war schon." : "Noch " + n + " mal schlafen bis " + title + "!");
  v.body.appendChild(big);
  if (n > 0) {
    const moons = el("div", "moons");
    if (n <= 60) for (let i = 0; i < n; i++) moons.appendChild(el("span", "moon", "🌙"));
    else moons.appendChild(el("p", "note", "Das sind ungefähr " + Math.round(n / 7) + " Wochen."));
    v.body.appendChild(moons);
    v.body.appendChild(el("p", "note", date.toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long", year: "numeric" })));
  }
  speak(big.textContent.replace(/^🎉 /, ""), true);
  return n;
}
function countdownLocal(text) {
  const t = norm(text);
  if (!/(wie (oft|viele mal|viel mal|lange|viele tage|viele nachte)|wann (ist|kommt)|noch schlafen|mal schlafen)/.test(t)) return false;
  for (const [re, title, fn] of COUNT_EVENTS) if (re.test(t)) { newGroup(); add("user", text); countdownShow(title, fn()); return true; }
  return false;
}
function toolCountdown(input) {
  const m = String(input.date || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return { fehler: "Datum im Format JJJJ-MM-TT angeben" };
  const n = countdownShow(String(input.title || "zum Ereignis").slice(0, 60), new Date(+m[1], +m[2] - 1, +m[3]));
  return { noch_schlafen: n, hinweis: "Die Zahl steht groß am Bildschirm und wurde schon vorgelesen – nichts wiederholen." };
}

/* ---------------- Stopptanz ---------------- */
const FREEZE = { min: 7000, max: 16000, stopMin: 3000, stopMax: 5000 };
let freezeTimer = null;
function freezeStart() {
  if (!songs.length) { add("assistant", "Für Stopptanz brauche ich Lieder in der Liederliste."); return false; }
  const items = songs.slice().sort(() => Math.random() - 0.5);
  videoPlay(items, { game: true }).then(ok => {
    if (!ok || !videoIsOpen()) return;
    mediaEl.querySelector(".mv-bar h2").textContent = "💃 Stopptanz";
    const banner = el("div", "freeze-banner"); banner.hidden = true; mediaEl.appendChild(banner);
    const rnd = (a, b) => a + Math.random() * (b - a);
    const loop = () => {
      clearTimeout(freezeTimer);
      freezeTimer = setTimeout(() => {
        if (!videoIsOpen() || !ytPlayer) return;
        try { if (ytPlayer.getPlayerState() !== 1) return loop(); ytPlayer.pauseVideo(); } catch (e) { return loop(); }
        videoUserPaused = true;
        banner.textContent = "🧊 STOPP!"; banner.className = "freeze-banner stop"; banner.hidden = false; tone(520, 0.3, 0.5);
        freezeTimer = setTimeout(() => {
          if (!videoIsOpen()) return;
          banner.textContent = "💃 Weiter tanzen!"; banner.className = "freeze-banner go";
          videoUserPaused = false; try { ytPlayer.playVideo(); } catch (e) {}
          setTimeout(() => { banner.hidden = true; }, 1200);
          loop();
        }, rnd(FREEZE.stopMin, FREEZE.stopMax));
      }, rnd(FREEZE.min, FREEZE.max));
    };
    loop();
  });
  return true;
}
function freezeLocal(text) {
  if (!/\b(stopptanz|stopp tanz|stoptanz|stop tanz|stopp-tanz|freeze dance|stopp spiel mit musik)\b/.test(norm(text))) return false;
  newGroup(); add("user", text); add("assistant", "💃 Stopptanz! Wenn die Musik aufhört: einfrieren!");
  freezeStart();
  return true;
}

/* ---------------- Ohne KI: Notfall, „hol Mama“, Wunsch, Countdown, Adventkalender, Stopptanz ---------------- */
/* Notfall und „hol Mama“ – auch während KIRA gerade antwortet */
function sosLocal(text) {
  const kind = sosKind(text);
  if (kind) {
    const who = whoSpeaks();
    // Erwachsene („Ich hab meine Tablette geschluckt“) → KI entscheidet; Feuer und Atemnot immer sofort
    if (who && !who.kid && !["fire", "breath"].includes(kind)) return false;
    newGroup(); add("user", text); sosOpen(kind, text); return true;
  }
  const call = callTarget(text);
  if (call) { callParent(call, text); return true; }
  return false;
}
function kidsLocal(text) {
  if (wishLocal(text)) return true;
  if (countdownLocal(text)) return true;
  if (/\b(adventkalender|turchen|tuerchen)\b/.test(norm(text)) && !/\b(wie oft|wann)\b/.test(norm(text))) { newGroup(); add("user", text); adventOpen(); return true; }
  if (freezeLocal(text)) return true;
  return false;
}

/* ---------------- Werkzeuge für Claude ---------------- */
const T_EMERGENCY = { name: "emergency",
  description: "NOTFALL: sofort aufrufen, wenn jemand verletzt ist, blutet, sich verbrannt hat, etwas Gefährliches geschluckt hat, es brennt/raucht/nach Gas riecht, jemand nicht atmet oder nicht aufwacht, oder ein Kind dringend Hilfe braucht. Zeigt Anweisungen und Notrufnummern groß an und alarmiert die Eltern am Handy. kind: injury, burn, fire, poison, breath, help.",
  input_schema: { type: "object", properties: { kind: { type: "string", enum: ["injury", "burn", "fire", "poison", "breath", "help"] }, details: { type: "string" } }, required: ["kind"] } };
const T_CALL = { name: "call_parent",
  description: "Ruft Mama, Papa oder ein anderes Familienmitglied per Handy-Benachrichtigung („Kira, hol Mama“). who: Name oder 'Eltern'.",
  input_schema: { type: "object", properties: { who: { type: "string" } }, required: ["who"] } };
const T_TELL = { name: "tell_parents",
  description: "Leiser Hinweis an die Eltern aufs Handy, wenn ein Kind traurig ist, Angst hat, gestritten hat oder eine große Frage gestellt hat (Tod, Babys, Krieg, Gott …). topic: ein kurzer, neutraler Satz, worum es ging. kind: feeling oder question. Dem Kind nicht ankündigen.",
  input_schema: { type: "object", properties: { topic: { type: "string" }, kind: { type: "string", enum: ["feeling", "question"] } }, required: ["topic"] } };
const T_WISH = { name: "wishlist",
  description: "Wunschzettel der Kinder (Weihnachten/Geburtstag). add: item (+ member, falls nicht der Sprecher); list (member optional); remove: item; got: item als besorgt markieren (nur Erwachsene, Kinder erfahren das nie). Nie etwas versprechen oder kaufen.",
  input_schema: { type: "object", properties: { action: { type: "string", enum: ["add", "list", "remove", "got"] }, item: { type: "string" }, member: { type: "string" }, occasion: { type: "string" } }, required: ["action"] } };
const T_ADVENT = { name: "advent_calendar", description: "Öffnet den Adventkalender am Bildschirm (das Kind tippt selbst auf das Türchen).", input_schema: { type: "object", properties: {} } };
const T_COUNT = { name: "countdown",
  description: "Zeigt groß „Noch N mal schlafen bis …“ mit Monden an (Geburtstag, Urlaub, Feiertag …). date: JJJJ-MM-TT (aus Gedächtnis/Kalender bestimmen), title: z. B. 'Lenas Geburtstag'.",
  input_schema: { type: "object", properties: { title: { type: "string" }, date: { type: "string" } }, required: ["title", "date"] } };
function kidsTools() { return [T_EMERGENCY, T_CALL, T_TELL, T_WISH, T_ADVENT, T_COUNT]; }
async function kidsRunTool(name, input, remote) {
  switch (name) {
    case "emergency": if (remote) return { fehler: "Notfall bitte direkt am Gerät melden." }; sosOpen(input.kind, input.details); return { ok: true, hinweis: "Anweisungen und Nummern stehen groß am Bildschirm, die Eltern werden alarmiert. Antworte nur mit einem ruhigen, kurzen Satz." };
    case "call_parent": { const tg = callTarget("hol " + (input.who || "eltern")) || adultMembers(); const sent = await notifyParents("🔔 " + ((whoSpeaks() || {}).name || "Jemand") + " ruft dich", "Bitte komm" + (remote ? "." : " in die Küche."), "call", tg); return { benachrichtigt: sent > 0 }; }
    case "tell_parents": return toolTellParents(input);
    case "wishlist": return toolWishlist(input);
    case "advent_calendar": return remote ? { hinweis: "Den Adventkalender am Handy über die Startseite öffnen." } : toolAdvent();
    case "countdown": return remote ? { noch_schlafen: sleepsUntil(new Date(input.date)) } : toolCountdown(input);
  }
  return null;
}

/* ---------------- Einstellungen ---------------- */
function renderParentLog() {
  const box = $("parentLog"); if (!box) return;
  box.innerHTML = "";
  if (!parentLog.length) { box.appendChild(el("p", "note", "Noch keine Hinweise.")); return; }
  parentLog.slice(0, 15).forEach(x => box.appendChild(el("div", "plog", new Date(x.ts).toLocaleString("de-AT", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) + " · " + x.title + " – " + x.text)));
}
