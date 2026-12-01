"use strict";
/* ============================================================
   KIRA – Schule & Papierkram
   - Stundenplan/Wochenplan der Kinder: „Was braucht Lena morgen?“,
     abends Erinnerung zum Taschepacken (am Tablet und als Push am Handy)
   - Briefe per Foto: Elternbriefe, Behörden, Rechnungen → Zusammenfassung,
     Fristen als Erinnerung und im Familienkalender
   - Foto-Knopf mit Auswahl, wofür das Foto ist
   ============================================================ */

const WD = ["", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const WD_SHORT = ["", "Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
function isoWeekday(iso) { const d = new Date(iso + "T12:00").getDay(); return d === 0 ? 7 : d; }
/* „morgen“, „Dienstag“, 2, „di“ → 1…7 */
function parseWeekday(x) {
  if (x == null || x === "") return null;
  if (typeof x === "number" || /^\d$/.test(String(x))) { const n = Number(x); return n >= 1 && n <= 7 ? n : null; }
  const n = norm(x).replace(/^(am|jeden|jeder|immer)\s+/, "").replace(/s$/, "");
  const i = WD.findIndex(w => w && (norm(w) === n || norm(w).startsWith(n) && n.length >= 2));
  if (i > 0) return i;
  const iso = resolveDate(n); return iso ? isoWeekday(iso) : null;
}

/* ---------------- Stundenplan ---------------- */
let timetable = store.get("timetable", []);   // { id, member, day 1–7, time "08:00"|"", what, bring }
function ttSave() {
  timetable.sort((a, b) => a.day - b.day || (a.time || "99").localeCompare(b.time || "99"));
  store.set("timetable", timetable); renderSchool();
  if (typeof markDirty === "function") markDirty("timetable");
}
function ttFor(day, memberId) { return timetable.filter(t => t.day === day && (!memberId || t.member === memberId)); }
function ttBringText(day) {
  const by = {};
  ttFor(day).filter(t => t.bring).forEach(t => { const n = memAboutName(t.member); (by[n] = by[n] || []).push(t.bring); });
  return Object.entries(by).map(([n, l]) => n + ": " + [...new Set(l)].join(", ")).join(". ");
}
function timetablePromptBlock() {
  if (!timetable.length) return "";
  const byM = {};
  timetable.forEach(t => (byM[t.member] = byM[t.member] || []).push(t));
  return "\n\nStundenplan/Wochenplan (für „Was braucht … morgen?“, „Wann hat … Schluss?“):\n" + Object.entries(byM).map(([m, l]) =>
    "- " + memAboutName(m) + ": " + l.map(t => WD_SHORT[t.day] + (t.time ? " " + t.time : "") + " " + t.what + (t.bring ? " (mitnehmen: " + t.bring + ")" : "")).join("; ")).join("\n");
}
const T_TIMETABLE = { name: "timetable",
  description: "Stundenplan und feste Wochentermine der Kinder (Schule, Turnen, Musikschule …) samt was mitzunehmen ist. list: member/day optional (day = 'heute', 'morgen' oder Wochentag). add: member, day (Wochentag), time (HH:MM, optional), what, bring (optional, z. B. 'Turnsachen'). remove: id. clear: member (nur Erwachsene). Für einmalige Termine stattdessen calendar.",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["list", "add", "remove", "clear"] }, member: { type: "string" }, day: { type: "string" },
    time: { type: "string" }, what: { type: "string" }, bring: { type: "string" }, id: { type: "string" } }, required: ["action"] } };
function toolTimetable(input) {
  const a = input.action;
  const m = input.member ? findMemberByName(input.member) : null;
  if (input.member && !m && a !== "list") return { fehler: "Unbekannte Person: " + input.member, familie: members().map(x => x.name) };
  if (a === "add") {
    const day = parseWeekday(input.day);
    if (!m || !day || !input.what) return { fehler: "member, day und what sind nötig" };
    const time = /^\d{1,2}[:.]\d{2}$/.test(input.time || "") ? input.time.replace(".", ":").padStart(5, "0") : "";
    const dup = timetable.find(t => t.member === m.id && t.day === day && norm(t.what) === norm(input.what) && t.time === time);
    if (dup) { if (input.bring) dup.bring = input.bring; ttSave(); return { ok: true, aktualisiert: true }; }
    timetable.push({ id: shopId(), member: m.id, day, time, what: String(input.what).slice(0, 80), bring: String(input.bring || "").slice(0, 120) });
    ttSave();
    return { ok: true, eingetragen: m.name + " " + WD[day] + (time ? " " + time : "") + ": " + input.what + (input.bring ? " (mitnehmen: " + input.bring + ")" : "") };
  }
  if (a === "remove") { const before = timetable.length; timetable = timetable.filter(t => t.id !== input.id); ttSave(); return { geloescht: before - timetable.length }; }
  if (a === "clear") {
    const g = speakerGate("plan_clear"); if (g) return g;
    if (!m) return { fehler: "member fehlt" };
    timetable = timetable.filter(t => t.member !== m.id); ttSave(); return { ok: true };
  }
  const day = parseWeekday(input.day);
  const list = timetable.filter(t => (!m || t.member === m.id) && (!day || t.day === day));
  return { eintraege: list.map(t => ({ id: t.id, wer: memAboutName(t.member), tag: WD[t.day], zeit: t.time || undefined, was: t.what, mitnehmen: t.bring || undefined })),
    hinweis: list.length ? undefined : "Kein Eintrag – Stundenplan per Foto (📷 → Stundenplan) oder Sprache anlegen." };
}

/* Abends: „Für morgen einpacken …“ (nur am Tablet; Kinder bekommen es zusätzlich aufs Handy) */
function packCheck(force) {
  if (!S.packReminder || S.deviceRole === "phone" || !timetable.length) return;
  const now = new Date(), [hh, mm] = String(S.packTime || "19:00").split(":").map(Number);
  const today = todayIso();
  if (store.get("packDone", "") === today) return;
  if (!force && (now.getHours() * 60 + now.getMinutes() < hh * 60 + (mm || 0) || now.getHours() >= 22)) return;   // nach 22 Uhr nicht mehr stören
  store.set("packDone", today);
  const tomorrow = isoWeekday(todayIso(1)), text = ttBringText(tomorrow);
  if (!text) return;
  const msg = "Für morgen einpacken – " + text + ".";
  const node = el("div", "timer reminder ringing");
  const x = el("button", null, "✕");
  node.append(el("span", "tl", "🎒 Tasche packen"), el("span", "tt", text), x);
  x.addEventListener("click", e => { e.stopPropagation(); node.remove(); });
  $("alerts").appendChild(node); setTimeout(() => node.remove(), 30 * 60000);
  dashClose(); tone(660, 0.15, 0.25);
  if (!busy && !listening) speak(msg);
  // Push an die Kinder (eigener Kanal), falls eingerichtet
  if (S.ntfyTopic) {
    const kids = [...new Set(ttFor(tomorrow).filter(t => t.bring).map(t => t.member))];
    kids.forEach(id => { const m = memberById(id); if (m) ntfyPublish(memberTopic(m), S.pushPrivate && (hubIsHub() || syncReady()) ? "Denk ans Taschepacken für morgen – in KIRA steht, was du brauchst." : "Für morgen einpacken: " + [...new Set(ttFor(tomorrow, id).filter(t => t.bring).map(t => t.bring))].join(", "), "🎒 KIRA").catch(() => {}); });
  }
}
setInterval(() => packCheck(false), 30000);

/* ---------------- Briefe & Fristen ---------------- */
let letters = store.get("letters", []);   // { id, title, from, summary, todo, deadlines:[{date,time,what,done}], ts }
function letSave() { letters = letters.slice(-100); store.set("letters", letters); renderSchool(); renderSide(); if (typeof markDirty === "function") markDirty("letters"); }
function openDeadlines(days) {
  const today = todayIso(), until = days != null ? todayIso(days) : "9999";
  const out = [];
  letters.forEach(l => (l.deadlines || []).forEach(d => { if (!d.done && d.date >= today && d.date <= until) out.push({ letter: l, d }); }));
  return out.sort((a, b) => a.d.date.localeCompare(b.d.date));
}
const T_LETTER = { name: "letter",
  description: "Briefe und Schreiben (Elternbrief, Schule, Behörde, Rechnung, Vertrag) ablegen. save: title, from (Absender), summary (1–2 Sätze), todo (was zu tun ist, z. B. 'unterschreiben und 5 € mitgeben'), deadlines [{date YYYY-MM-DD, time HH:MM optional, what}]. KIRA legt dann selbst Erinnerungen (Vortag 18 Uhr) und – falls verbunden – ganztägige Einträge im Familienkalender an; dafür NICHT zusätzlich reminder/calendar aufrufen. list: offene Fristen. done: id des Briefs.",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["save", "list", "done"] }, title: { type: "string" }, from: { type: "string" }, summary: { type: "string" }, todo: { type: "string" },
    deadlines: { type: "array", items: { type: "object", properties: { date: { type: "string" }, time: { type: "string" }, what: { type: "string" } }, required: ["date", "what"] } },
    id: { type: "string" } }, required: ["action"] } };
async function toolLetter(input) {
  if (input.action === "list") return { fristen: openDeadlines().map(x => ({ id: x.letter.id, brief: x.letter.title, frist: dayName(x.d.date) + " " + x.d.date + (x.d.time ? " " + x.d.time : ""), was: x.d.what })), briefe: letters.slice(-10).map(l => ({ id: l.id, titel: l.title, todo: l.todo || undefined })) };
  if (input.action === "done") { const l = letters.find(x => x.id === input.id); if (!l) return { fehler: "Nicht gefunden" }; (l.deadlines || []).forEach(d => d.done = true); letSave(); return { ok: true }; }
  if (!input.title) return { fehler: "title fehlt" };
  const deadlines = (input.deadlines || []).map(d => ({ date: resolveDate(d.date) || d.date, time: /^\d{1,2}:\d{2}$/.test(d.time || "") ? d.time.padStart(5, "0") : "", what: String(d.what || "").slice(0, 120), done: false }))
    .filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d.date));
  const l = { id: shopId(), title: String(input.title).slice(0, 120), from: input.from || "", summary: input.summary || "", todo: input.todo || "", deadlines, ts: Date.now() };
  letters.push(l); letSave();
  const made = [];
  for (const d of deadlines) {
    if (d.date < todayIso()) continue;
    // Erinnerung am Vortag 18 Uhr – ist das schon vorbei, am Tag selbst um 7:30
    const prev = new Date(d.date + "T18:00"); prev.setDate(prev.getDate() - 1);
    const at = prev.getTime() > Date.now() + 60000 ? isoDate(prev) + "T18:00" : d.date + "T07:30";
    const r = toolReminder({ action: "add", text: (d.date === todayIso() ? "Heute: " : "Morgen: ") + d.what + " (" + l.title + ")", datetime: at });
    if (r.gespeichert) made.push("Erinnerung " + r.wann);
    if (calReady()) {
      try { const c = await toolCalendar({ action: "add", title: "Frist: " + d.what, date: d.date, time: d.time || undefined, notes: l.title + (l.todo ? " – " + l.todo : "") }); if (c.ok) made.push("Kalender " + d.date); } catch (e) {}
    }
  }
  return { ok: true, abgelegt: l.title, eingetragen: made, hinweis: "Sag kurz, worum es geht, was zu tun ist und welche Fristen eingetragen wurden." };
}

/* ---------------- Schublade „Schule & Briefe“ ---------------- */
function renderSchool() {
  const tt = $("ttList"); if (!tt) return;
  tt.innerHTML = "";
  const byM = {};
  timetable.forEach(t => (byM[t.member] = byM[t.member] || []).push(t));
  if (!timetable.length) tt.appendChild(el("p", "note", "Noch kein Stundenplan. Foto vom Stundenplan machen oder sagen: „Lena hat dienstags um 15 Uhr Turnen, Turnsachen mitnehmen.“"));
  Object.entries(byM).forEach(([m, list]) => {
    tt.appendChild(el("h4", null, memAboutName(m)));
    list.forEach(t => {
      const r = el("div", "mem-item");
      r.append(el("span", "t", WD_SHORT[t.day] + (t.time ? " " + t.time : "") + " · " + t.what + (t.bring ? " – 🎒 " + t.bring : "")));
      const x = el("button", "mini", "✕"); x.addEventListener("click", () => { timetable = timetable.filter(q => q !== t); ttSave(); });
      r.appendChild(x); tt.appendChild(r);
    });
  });
  const lb = $("letterList"); lb.innerHTML = "";
  const dl = openDeadlines();
  if (!letters.length) lb.appendChild(el("p", "note", "Noch keine Briefe. Tipp auf 📷 → Brief, dann trägt KIRA Fristen selbst ein."));
  letters.slice().reverse().slice(0, 30).forEach(l => {
    const open = (l.deadlines || []).filter(d => !d.done && d.date >= todayIso());
    const r = el("div", "letter-item" + (open.length ? "" : " done"));
    const head = el("div", "lt");
    head.append(el("b", null, l.title), el("span", "note", (l.from ? " · " + l.from : "") + " · " + new Date(l.ts).toLocaleDateString("de-AT")));
    r.appendChild(head);
    if (l.summary) r.appendChild(el("div", "ls", l.summary));
    if (l.todo) r.appendChild(el("div", "ls", "✅ Zu tun: " + l.todo));
    open.forEach(d => r.appendChild(el("div", "ld", "⏰ " + dayName(d.date) + " " + d.date.split("-").reverse().join(".") + (d.time ? " " + d.time : "") + " – " + d.what)));
    const row = el("div", "row");
    if (open.length) { const ok = el("button", "btn", "Erledigt"); ok.addEventListener("click", () => { (l.deadlines || []).forEach(d => d.done = true); letSave(); }); row.appendChild(ok); }
    const del = el("button", "btn danger", "Löschen"); del.addEventListener("click", () => { letters = letters.filter(q => q !== l); letSave(); });
    row.appendChild(del); r.appendChild(row);
    lb.appendChild(r);
  });
  $("schoolDeadlines").textContent = dl.length ? "Nächste Frist: " + dayName(dl[0].d.date) + " – " + dl[0].d.what : "";
  $("sPackReminder").checked = !!S.packReminder; $("sPackTime").value = S.packTime || "19:00";
}
$("sPackReminder").addEventListener("change", e => { S.packReminder = e.target.checked; saveS(); });
$("sPackTime").addEventListener("change", e => { S.packTime = e.target.value || "19:00"; saveS(); store.set("packDone", ""); });
$("ttPhoto").addEventListener("click", () => photoFor("timetable"));
$("letterPhoto").addEventListener("click", () => photoFor("letter"));

/* ---------------- Foto: wofür ist es? ---------------- */
const PHOTO_PROMPTS = {
  food: "",
  letter: "Das ist ein Brief oder Schreiben (z. B. Elternbrief, Schule, Behörde, Rechnung). Lies es vollständig. Lege es mit letter save ab: kurzer Titel, Absender, Zusammenfassung in 1–2 Sätzen, was zu tun ist und alle Termine/Fristen mit Datum (Jahr ergänzen, wenn es fehlt). Sag danach in 2–3 Sätzen, worum es geht, was zu tun ist und was du eingetragen hast. Persönliche Daten wie Kontonummern nicht vorlesen.",
  timetable: m => "Das ist ein Stundenplan" + (m ? " von " + m : "") + ". Trag jede Stunde bzw. jeden festen Termin mit timetable add ein (member = " + (m || "das Kind, frag wenn unklar") + ", day, time = Beginn, what = Fach). Wenn Fächer wie Turnen, Sport, Schwimmen, Musik, Werken oder Kochen vorkommen, setze bring passend (z. B. Turnsachen, Badesachen, Flöte, Schürze). Sag danach kurz, wie viele Einträge es sind und an welchen Tagen etwas mitzunehmen ist.",
  recipe: "Das ist ein Foto aus einem Kochbuch oder ein Rezeptzettel. Lies das Rezept vollständig ab – Titel, Portionen, alle Zutaten mit Mengen und die Schritte (kurz, je Schritt eine Tätigkeit, Wartezeiten als timer_minutes) – und speichere es mit recipe_book save. Unleserliches sinnvoll ergänzen und kurz sagen.",
  pantry: "Trag die Lebensmittel auf diesem Foto in den Vorrat ein – mit Menge, passendem Ort und Ablaufdatum, wenn lesbar (sonst eine übliche Haltbarkeit schätzen). Sag danach kurz, was du eingetragen hast.",
  homework: "Hier ist meine Hausaufgabe. Hilf mir bitte beim ersten Schritt."
};
async function photoFor(kind) {
  if (kind === "timetable") {
    const kids = members().filter(m => m.kid), all = members();
    const list = kids.length ? kids : all;
    let who = null;
    if (list.length > 1) {
      const box = el("div", "choice-list");
      list.forEach(m => { const b = el("button", "btn", m.emoji + " " + m.name); b.addEventListener("click", () => closeDialog(m.name)); box.appendChild(b); });
      who = await dialog("📚 Wessen Stundenplan?", [box], [{ label: "Abbrechen", value: null }]);
      if (!who) return;
    } else if (list.length === 1) who = list[0].name;
    pendingPhotoPrompt = PHOTO_PROMPTS.timetable(who);
  } else pendingPhotoPrompt = PHOTO_PROMPTS[kind] || null;
  ["school", "book", "pantry"].forEach(d => $(d) && $(d).classList.remove("open"));
  unlockAudio(); $("photoInput").click();
}
async function photoMenu() {
  if (kidMode === "homework") return photoFor("homework");
  const p = profile();
  const opts = p.kid
    ? [["homework", "✏️ Hausaufgabe"], ["food", "🥕 Was kann ich damit kochen?"]]
    : [["letter", "✉️ Brief / Elternbrief → Fristen eintragen"], ["timetable", "📚 Stundenplan"], ["food", "🥕 Zutaten / Kühlschrank → Ideen"],
       ["pantry", "🧾 Einkauf → in den Vorrat"], ["recipe", "📖 Rezept aus dem Kochbuch"], ["homework", "✏️ Hausaufgabe"]];
  const box = el("div", "choice-list");
  opts.forEach(([k, t]) => { const b = el("button", "btn", t); b.addEventListener("click", () => closeDialog(k)); box.appendChild(b); });
  const k = await dialog("📷 Wofür ist das Foto?", [box], [{ label: "Abbrechen", value: null }]);
  if (k) photoFor(k);
}
