"use strict";
/* ============================================================
   KIRA – Rezeptbuch, Wochenplan, Erinnerungen
   ============================================================ */

const WEEKDAYS = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
function isoDate(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function todayIso(offset) { const d = new Date(); d.setDate(d.getDate() + (offset || 0)); return isoDate(d); }
function dayName(iso, short) {
  const d = new Date(iso + "T12:00");
  const diff = Math.round((d - new Date(todayIso() + "T12:00")) / 864e5);
  if (diff === 0) return "Heute"; if (diff === 1) return "Morgen";
  return d.toLocaleDateString("de-AT", { weekday: short ? "short" : "long" });
}
/* „Mittwoch“, „morgen“ oder „2026-12-02“ → ISO-Datum */
function resolveDate(x) {
  const t = norm(x || "");
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(x).trim())) return String(x).trim();
  if (!t || t === "heute") return todayIso();
  if (t === "morgen") return todayIso(1);
  if (t === "ubermorgen" || t === "uebermorgen") return todayIso(2);
  const wd = WEEKDAYS.findIndex(w => norm(w) === t || norm(w).slice(0, 2) === t.slice(0, 2) && t.length <= 3);
  if (wd >= 0) { const d = new Date(); let add = (wd - d.getDay() + 7) % 7; d.setDate(d.getDate() + add); return isoDate(d); }
  return null;
}

/* ================= Rezeptbuch ================= */
let book = store.get("recipes", []);
function bookSave() { store.set("recipes", book); renderBook(); renderRecipeStar();  if (typeof markDirty === "function") markDirty("recipes"); }
function bookFind(title) {
  const q = norm(title || "");
  return book.find(r => norm(r.title) === q) || book.find(r => norm(r.title).includes(q) || (q.length > 3 && q.includes(norm(r.title))));
}
function bookSaveCurrent() {
  if (!recipe) return null;
  const r = { id: shopId(), title: recipe.title, servings: recipe.baseServings, ingredients: recipe.ingredients, steps: recipe.steps, saved: Date.now() };
  book = book.filter(b => norm(b.title) !== norm(r.title)); book.unshift(r); bookSave();
  return r;
}
function bookOpen(r) {
  toolRecipe({ title: r.title, servings: r.servings, ingredients: r.ingredients, steps: r.steps });
  if (recipe) recipe.speakFirst = false;
  $("book").classList.remove("open");
}
function toolRecipeBook(input) {
  switch (input.action) {
    case "save_current": { const r = bookSaveCurrent(); return r ? { gespeichert: r.title } : { fehler: "Gerade ist kein Rezept offen." }; }
    case "open": { const r = bookFind(input.title); if (!r) return { fehler: "Nicht im Rezeptbuch: " + input.title, vorhanden: book.map(b => b.title) }; bookOpen(r); return { geoeffnet: r.title, hinweis: "Koch-Modus ist offen. Kurz bestätigen." }; }
    case "delete": { const r = bookFind(input.title); if (!r) return { fehler: "Nicht gefunden" }; book = book.filter(b => b !== r); bookSave(); return { geloescht: r.title }; }
    default: return { rezepte: book.map(b => ({ titel: b.title, portionen: b.servings })) };
  }
}
function renderBook() {
  const ul = $("bookList"); ul.innerHTML = "";
  book.forEach(r => {
    const li = el("li"), t = el("span", "t", r.title);
    t.appendChild(el("small", null, r.servings + " Portionen · " + r.steps.length + " Schritte"));
    t.addEventListener("click", () => bookOpen(r));
    const del = el("button", null, "✕"); del.title = "Löschen";
    del.addEventListener("click", async () => { if (await confirmDialog("Rezept löschen?", "„" + r.title + "“ aus dem Rezeptbuch entfernen.", "Löschen")) { book = book.filter(b => b !== r); bookSave(); } });
    li.append(el("span", null, "📖"), t, del); ul.appendChild(li);
  });
  $("bookEmpty").hidden = book.length > 0;
}
function renderRecipeStar() {
  const on = !!(recipe && book.some(b => norm(b.title) === norm(recipe.title)));
  $("rSave").classList.toggle("on", on); $("rSave").textContent = on ? "★" : "☆";
}
$("rSave").addEventListener("click", () => {
  if (!recipe) return;
  const ex = book.find(b => norm(b.title) === norm(recipe.title));
  if (ex) { book = book.filter(b => b !== ex); bookSave(); setStatus("Aus dem Rezeptbuch entfernt."); }
  else { bookSaveCurrent(); setStatus("⭐ Im Rezeptbuch gespeichert."); }
});

/* ================= Wochenplan ================= */
let plan = store.get("plan", {});   // { "2026-11-28": "Kaiserschmarrn" }
function planSave() {
  const keep = todayIso(-7);
  for (const k of Object.keys(plan)) if (k < keep || !plan[k]) delete plan[k];
  store.set("plan", plan); renderPlan(); renderSide(); renderDashPlan();
  if (typeof markDirty === "function") markDirty("plan");
}
function toolMealPlan(input) {
  const entries = input.entries || [];
  if (input.action === "clear") { plan = {}; planSave(); return { geleert: true }; }
  if (input.action === "set" || input.action === "remove") {
    const done = [];
    for (const e of entries) {
      const d = resolveDate(e.date); if (!d) continue;
      if (input.action === "remove") delete plan[d]; else plan[d] = String(e.dish || "").trim();
      done.push({ datum: d, tag: dayName(d), gericht: plan[d] || null });
    }
    planSave();
    return { ok: true, eintraege: done };
  }
  return { plan: planDays().map(d => ({ datum: d, tag: dayName(d), gericht: plan[d] || null })) };
}
function planDays() { return Array.from({ length: 7 }, (_, i) => todayIso(i)); }
function renderPlan() {
  const box = $("planDays"); box.innerHTML = "";
  planDays().forEach((d, i) => {
    const row = el("div", "plan-day" + (i === 0 ? " today" : ""));
    const lab = el("div", "d"); lab.append(el("b", null, dayName(d)), document.createTextNode(new Date(d + "T12:00").toLocaleDateString("de-AT", { day: "numeric", month: "short" })));
    const inp = el("input"); inp.value = plan[d] || ""; inp.placeholder = "Gericht …";
    inp.addEventListener("change", () => { plan[d] = inp.value.trim(); planSave(); });
    row.append(lab, inp);
    const fav = plan[d] && bookFind(plan[d]);
    if (fav) { const b = el("button", null, "📖"); b.title = "Rezept öffnen"; b.addEventListener("click", () => { $("plan").classList.remove("open"); bookOpen(fav); }); row.appendChild(b); }
    box.appendChild(row);
  });
}
$("planToShop").addEventListener("click", () => {
  const items = planDays().filter(d => plan[d]).map(d => dayName(d) + ": " + plan[d]);
  if (!items.length) { infoDialog("Wochenplan ist leer", ["Trag zuerst ein paar Gerichte ein."]); return; }
  $("plan").classList.remove("open");
  const favs = planDays().map(d => plan[d] && bookFind(plan[d])).filter(Boolean)
    .map(r => r.title + " (" + r.servings + " Portionen): " + r.ingredients.map(i => [i.amount, i.unit, i.name].filter(x => x != null && x !== "").join(" ")).join(", "));
  handleInput("Setz bitte alle Zutaten für unseren Wochenplan auf die Einkaufsliste. Fasse gleiche Zutaten zusammen, Grundzutaten wie Salz, Pfeffer und Öl weglassen, und nichts doppelt, was schon draufsteht. Plan: " +
    items.join("; ") + (favs.length ? ". Gespeicherte Rezepte: " + favs.join(" | ") : ". Für die übrigen Gerichte übliche Mengen für 4 Personen."));
});

/* ================= Erinnerungen ================= */
let reminders = store.get("reminders", []);   // [{ id, text, at, fired }]
function remSave() { store.set("reminders", reminders); renderReminders(); renderSide(); if (typeof markDirty === "function") markDirty("reminders"); }
function parseWhen(input) {
  if (input.in_minutes > 0) return Date.now() + Number(input.in_minutes) * 60000;
  if (input.datetime) {
    let s = String(input.datetime).trim();
    if (/^\d{1,2}:\d{2}$/.test(s)) s = todayIso() + "T" + s.padStart(5, "0");
    const t = new Date(s.replace(" ", "T")).getTime();   // ohne Zeitzone = lokale Zeit
    if (!isNaN(t)) return t;
  }
  return null;
}
function toolReminder(input) {
  if (input.action === "list") return { erinnerungen: reminders.filter(r => !r.fired).map(r => ({ text: r.text, wann: fmtWhen(r.at) })) };
  if (input.action === "cancel") {
    const q = norm(input.text || ""); const before = reminders.length;
    reminders = reminders.filter(r => q && !norm(r.text).includes(q)); remSave(); return { geloescht: before - reminders.length };
  }
  const at = parseWhen(input);
  if (!at) return { fehler: "Zeitpunkt fehlt oder ist ungültig – datetime als YYYY-MM-DDTHH:MM oder in_minutes angeben." };
  if (at < Date.now() - 60000) return { fehler: "Dieser Zeitpunkt liegt in der Vergangenheit." };
  const r = { id: shopId(), text: String(input.text || "Erinnerung").slice(0, 120), at, fired: false };
  reminders.push(r); reminders.sort((a, b) => a.at - b.at); remSave();
  return { gespeichert: true, text: r.text, wann: fmtWhen(at) };
}
function fmtWhen(t) {
  const d = new Date(t), iso = isoDate(d);
  return dayName(iso) + " " + d.toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" }) + " Uhr";
}
function checkReminders() {
  let changed = false;
  for (const r of reminders) {
    if (!r.fired && r.at <= Date.now()) {
      r.fired = true; changed = true;
      ringReminder(r);
    }
  }
  if (changed) remSave();
}
function ringReminder(r) {
  dashClose(); activity();
  const node = el("div", "timer reminder ringing");
  const x = el("button", null, "✕");
  node.append(el("span", "tl", "🔔 Erinnerung"), el("span", "tt", r.text), x);
  const dismiss = () => { node.remove(); reminders = reminders.filter(q => q.id !== r.id); remSave(); if (!document.querySelector(".timer.ringing")) stopAlarm(); };
  x.addEventListener("click", e => { e.stopPropagation(); dismiss(); });
  node.addEventListener("click", dismiss);
  $("alerts").appendChild(node);
  startAlarm();
  setTimeout(() => { if (node.isConnected) stopAlarm(); }, 60000);
  newGroup(); add("warn", "🔔 Erinnerung: " + r.text);
  speak("Erinnerung: " + r.text, true);
}
setInterval(checkReminders, 5000);
function renderReminders() {
  const ul = $("remindList"); ul.innerHTML = "";
  const open = reminders.filter(r => !r.fired);
  open.forEach(r => {
    const li = el("li"), t = el("span", "t", r.text); t.appendChild(el("small", null, fmtWhen(r.at)));
    const del = el("button", null, "✕"); del.addEventListener("click", () => { reminders = reminders.filter(q => q !== r); remSave(); });
    li.append(el("span", null, "🔔"), t, del); ul.appendChild(li);
  });
  $("remindEmpty").hidden = open.length > 0;
}

/* Schubladen öffnen */
function openDrawer(id) {
  ["shop", "book", "plan", "remind", "pantry"].forEach(d => $(d).classList.toggle("open", d === id));
  activity();
  if (id === "pantry") renderPantry();
  if (id === "book") renderBook(); if (id === "plan") renderPlan(); if (id === "remind") renderReminders(); if (id === "shop") tdSync();
}
