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
    case "save": {
      const x = input.recipe || {};
      if (!x.title || !Array.isArray(x.ingredients) || !Array.isArray(x.steps) || !x.steps.length) return { fehler: "Rezept unvollständig (title, ingredients, steps nötig)" };
      const r = { id: shopId(), title: String(x.title).slice(0, 120), servings: Math.max(1, Math.round(x.servings || 4)),
        ingredients: x.ingredients.filter(i => i && i.name).map(i => ({ amount: typeof i.amount === "number" ? i.amount : null, unit: i.unit || "", name: String(i.name) })),
        steps: x.steps.filter(st => st && st.text).map(st => ({ text: String(st.text), timer_minutes: st.timer_minutes || undefined })),
        source: x.source || "", saved: Date.now() };
      const existed = book.some(b => norm(b.title) === norm(r.title));
      book = book.filter(b => norm(b.title) !== norm(r.title)); book.unshift(r); bookSave();
      return { gespeichert: r.title, portionen: r.servings, zutaten: r.ingredients.length, schritte: r.steps.length, ersetzt: existed || undefined };
    }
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

/* KI-Wochenplaner: Vorlieben, Vorrat und Budget berücksichtigen */
$("planAuto").addEventListener("click", async () => {
  const box = el("div");
  const days = el("select"); [["7", "7 Tage ab heute"], ["5", "Montag–Freitag"], ["3", "die nächsten 3 Tage"]].forEach(([v, t]) => { const o = el("option", null, t); o.value = v; days.appendChild(o); });
  const wish = el("textarea"); wish.placeholder = "Wünsche, z. B. „einmal Fisch, Freitag Pizza, viel Gemüse“";
  const chk = (label, on) => { const r = el("div", "toggle"), c = el("input"); c.type = "checkbox"; c.checked = on; r.append(el("span", null, label), c); return { r, c }; };
  const useP = chk("Vorrat zuerst verbrauchen", true), toShop = chk("Fehlende Zutaten auf die Einkaufsliste", true), keep = chk("Bereits geplante Tage behalten", true);
  const strong = chk("Gründlicher planen (Sonnet, etwas teurer)", false);
  const f1 = el("div", "field"); f1.append(el("label", null, "Zeitraum"), days);
  const f2 = el("div", "field"); f2.append(el("label", null, "Wünsche (optional)"), wish);
  box.append(f1, f2, useP.r, toShop.r, keep.r, strong.r,
    el("p", "note", "Berücksichtigt: " + [S.foodPrefs ? "Vorlieben (" + S.foodPrefs.slice(0, 60) + (S.foodPrefs.length > 60 ? "…" : "") + ")" : "noch keine Vorlieben (Einstellungen → Essen & Wochenplaner)", (S.planPeople || 4) + " Personen", S.planMaxMinutes ? "max. " + S.planMaxMinutes + " Min. werktags" : null, S.planBudget ? "Budget " + S.planBudget + " €" : null].filter(Boolean).join(" · ")));
  const ok = await dialog("✨ Wochenplan erstellen", [box], [{ label: "Abbrechen", value: false }, { label: "Planen", value: true, primary: true }]);
  if (!ok) return;
  $("plan").classList.remove("open");
  const n = Number(days.value);
  let dates;
  if (n === 5) { const d = new Date(), wd = d.getDay(); d.setDate(d.getDate() + (wd === 1 ? 0 : (8 - wd) % 7)); dates = []; for (let i = 0; i < 5; i++) { const x = new Date(d); x.setDate(d.getDate() + i); dates.push(isoDate(x)); } }
  else { dates = []; for (let i = 0; i < n; i++) dates.push(todayIso(i)); }
  const planned = dates.filter(d => plan[d]).map(d => d + ": " + plan[d]);
  const favs = book.slice(0, 15).map(b => b.title);
  const prompt = "Erstelle einen Abendessen-Plan für " + dates.map(d => dayName(d) + " " + d).join(", ") + "." +
    (useP.c.checked ? " Schau zuerst mit pantry list in den Vorrat und verplane, was bald abläuft." : "") +
    (keep.c.checked && planned.length ? " Diese Tage sind schon geplant und bleiben: " + planned.join("; ") + "." : "") +
    (favs.length ? " Unsere gespeicherten Lieblingsrezepte (gern 1–2 einbauen): " + favs.join(", ") + "." : "") +
    (wish.value.trim() ? " Wünsche: " + wish.value.trim() + "." : "") +
    " Trag alles mit meal_plan set ein." +
    (toShop.c.checked ? " Setz danach die fehlenden Zutaten (zusammengefasst, Mengen für " + (S.planPeople || 4) + " Personen, ohne Salz/Pfeffer/Öl, nichts was im Vorrat ist oder schon auf der Liste steht) mit shopping_list add auf die Einkaufsliste." : "") +
    " Fasse am Ende in 2–3 Sätzen zusammen.";
  handleInput(prompt, null, { model: strong.c.checked ? "claude-sonnet-5-5" : null, label: "✨ Wochenplan erstellen" });
});

/* Rezept importieren: Link oder Foto aus dem Kochbuch */
$("bookImportLink").addEventListener("click", async () => {
  const inp = el("input"); inp.type = "url"; inp.placeholder = "https://…";
  const f = el("div", "field"); f.append(el("label", null, "Link zum Rezept"), inp);
  const url = await dialog("🔗 Rezept importieren", [f, el("p", "note", "Tipp am Handy: Auf der Rezeptseite „Teilen“ → KIRA (wenn KIRA am Startbildschirm installiert ist).")],
    [{ label: "Abbrechen", value: null }, { label: "Importieren", value: () => inp.value.trim(), primary: true }]);
  if (!url) return;
  if (!/^https?:\/\//.test(url)) { infoDialog("Ungültiger Link", ["Bitte den vollständigen Link mit https:// einfügen."]); return; }
  $("book").classList.remove("open");
  importRecipeLink(url);
});
function importRecipeLink(url) {
  handleInput("Importiere dieses Rezept in unser Rezeptbuch: " + url + " – ruf die Seite ab, übernimm Titel, Portionen, alle Zutaten mit Mengen und die Schritte (kurz, je Schritt eine Tätigkeit, Wartezeiten als timer_minutes) und speichere es mit recipe_book save (source = Link).");
}
$("bookImportPhoto").addEventListener("click", () => {
  pendingPhotoPrompt = "Das ist ein Foto aus einem Kochbuch oder ein Rezeptzettel. Lies das Rezept vollständig ab – Titel, Portionen, alle Zutaten mit Mengen und die Schritte (kurz, je Schritt eine Tätigkeit, Wartezeiten als timer_minutes) – und speichere es mit recipe_book save. Unleserliches sinnvoll ergänzen und kurz sagen.";
  $("book").classList.remove("open");
  photoTake();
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
  if (input.action === "list") return { erinnerungen: reminders.filter(r => !r.fired).map(r => Object.assign({ text: r.text, wann: fmtWhen(r.at) }, r.forName ? { fuer: r.forName } : {})) };
  if (input.action === "cancel") {
    const q = norm(input.text || ""); const before = reminders.length;
    reminders = reminders.filter(r => q && !norm(r.text).includes(q)); remSave(); return { geloescht: before - reminders.length };
  }
  const at = parseWhen(input);
  if (!at) return { fehler: "Zeitpunkt fehlt oder ist ungültig – datetime als YYYY-MM-DDTHH:MM oder in_minutes angeben." };
  if (at < Date.now() - 60000) return { fehler: "Dieser Zeitpunkt liegt in der Vergangenheit." };
  const r = { id: shopId(), text: String(input.text || "Erinnerung").slice(0, 120), at, fired: false };
  // Für eine andere Person (oder für den erkannten Erwachsenen selbst): zusätzlich aufs Handy
  let who = null;
  if (input.for && typeof findMemberByName === "function") {
    who = findMemberByName(String(input.for));
    if (!who && /^(mama|mami|papa|papi)$/i.test(String(input.for).trim())) { const ad = adultMembers(); if (ad.length === 1) who = ad[0]; }
    if (!who) return { fehler: "Ich kenne „" + input.for + "“ nicht. Bekannt: " + members().map(m => m.name).join(", ") };
  } else if (typeof whoSpeaks === "function") { const w = whoSpeaks(); if (w && !w.kid && memberTopic(w)) who = w; }
  if (who) { r.for = who.id; r.forName = who.name; }
  reminders.push(r); reminders.sort((a, b) => a.at - b.at); remSave();
  const phone = who && (memberTopic(who) || (typeof hubActive === "function" && hubActive()));
  return Object.assign({ gespeichert: true, text: r.text, wann: fmtWhen(at) }, who ? { fuer: who.name, handy: phone ? "kommt auch auf " + who.name + "s Handy" : "Handy nicht eingerichtet – nur hier am Gerät" } : {});
}
function fmtWhen(t) {
  const d = new Date(t), iso = isoDate(d);
  return dayName(iso) + " " + d.toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" }) + " Uhr";
}
function checkReminders() {
  let changed = false;
  for (const r of reminders) {
    if (!r.fired && r.at <= Date.now()) {
      if (r.for && S.deviceRole === "phone" && S.deviceMember !== r.for) continue;   // fremde Erinnerung: das Tablet bzw. das richtige Handy übernimmt
      r.fired = true; changed = true;
      ringReminder(r);
      if (r.for && !r.pushed && !(typeof hubIsClient === "function" && hubIsClient())) {
        r.pushed = true; const m = memberById(r.for);
        if (m && typeof notifyParents === "function") notifyParents("⏰ Erinnerung", r.text, "remind", [m], { rid: r.id }).catch(() => {});
      }
    }
  }
  if (changed) remSave();
}
function ringReminder(r) {
  dashClose(); activity();
  const node = el("div", "timer reminder ringing");
  const x = el("button", null, "✕");
  node.append(el("span", "tl", "🔔 Erinnerung" + (r.forName ? " für " + r.forName : "")), el("span", "tt", r.text), x);
  const dismiss = () => { node.remove(); reminders = reminders.filter(q => q.id !== r.id); remSave(); if (!document.querySelector(".timer.ringing")) stopAlarm(); };
  x.addEventListener("click", e => { e.stopPropagation(); dismiss(); });
  node.addEventListener("click", dismiss);
  $("alerts").appendChild(node);
  startAlarm();
  setTimeout(() => { if (node.isConnected) stopAlarm(); }, 60000);
  newGroup(); add("warn", "🔔 Erinnerung" + (r.forName ? " für " + r.forName : "") + ": " + r.text);
  speak("Erinnerung" + (r.forName && S.deviceMember !== r.for ? " für " + r.forName : "") + ": " + r.text, true);
}
setInterval(checkReminders, 5000);
function renderReminders() {
  const ul = $("remindList"); ul.innerHTML = "";
  const open = reminders.filter(r => !r.fired);
  open.forEach(r => {
    const li = el("li"), t = el("span", "t", r.text); t.appendChild(el("small", null, fmtWhen(r.at) + (r.forName ? " · für " + r.forName : "")));
    const del = el("button", null, "✕"); del.addEventListener("click", () => { reminders = reminders.filter(q => q !== r); remSave(); });
    li.append(el("span", null, "🔔"), t, del); ul.appendChild(li);
  });
  $("remindEmpty").hidden = open.length > 0;
}

/* Schubladen öffnen */
function openDrawer(id) {
  ["shop", "book", "plan", "remind", "pantry", "school"].forEach(d => $(d).classList.toggle("open", d === id));
  if (id === "school") renderSchool();
  activity();
  if (id === "pantry") renderPantry();
  if (id === "book") renderBook(); if (id === "plan") renderPlan(); if (id === "remind") renderReminders(); if (id === "shop") tdSync();
}
