"use strict";
/* ============================================================
   KIRA – Startseite (Kacheln) und Willkommen beim ersten Start
   ============================================================ */

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 14 ? "Mahlzeit" : h < 18 ? "Hallo" : "Guten Abend";
}

function homeTiles() {
  const p = profile();
  const openTimers = [...timers.values()].filter(t => !t.done).length;
  const openShop = shop.filter(i => !i.done).length;
  const exp = pantryExpiring(2).length;
  const todayDish = plan[todayIso()];
  const adv = adventToday(), advTile = adv && adv <= 24 ? [["🎄", "Adventkalender", "Türchen " + adv + " wartet!", () => adventOpen(), true]] : [];
  if (p.kid) return advTile.concat([
    ["📚", "Hausaufgaben", "Ich helfe beim Verstehen", () => setKidMode("homework"), !advTile.length],
    ["❓", "Quiz", "Wer weiß die Antwort?", () => setKidMode("quiz")],
    ["📖", "Geschichte", "Mit Bild – KIRA erzählt", () => setKidMode("story")],
    ["🪥", "Zähneputzen", (() => { const n = starsOf(p.id); return n ? "⭐ " + n + (n === 1 ? " Stern" : " Sterne") : "2 Minuten mit Musik"; })(), () => brushStart()],
    ["🌙", "Gute Nacht", "Geschichte, Spieluhr, Licht aus", () => goodnightStart("Gute Nacht")],
    ["🌤", "Wetter", "Was ziehe ich an?", () => routeInput("Wie ist das Wetter?")],
    ["⏲", "Timer", openTimers ? openTimers + " läuft" : "Zähneputzen, Spielen …", timerPicker],
    ["🖍️", "Ausmalen", drawings.length ? drawings.length + " Bilder" : "KIRA malt dir ein Bild", galleryOpen],
    ["🎵", "Lieder", songs.length ? songs.length + " Lieder" : "Lieblingslieder", songsOpen],
    ["🎁", "Wunschzettel", wishesOf(p.id).length ? wishesOf(p.id).length + " Wünsche" : "Was wünschst du dir?", () => wishesOpen(memberById(p.id) || p)],
    ["💃", "Stopptanz", "Wenn die Musik stoppt: einfrieren!", freezeStart],
    ["📻", "Radio", radioNow ? radioNow.name + " läuft" : "Musik an", radioPicker]
  ]).concat(openNotes().length ? [["📌", "Pinnwand", "Nachrichten lesen", () => routeInput("Was steht auf der Pinnwand?")]] : []);
  const on = openNotes(), rem = reminders.filter(r => !r.fired).length;
  const calToday = calReady() ? calOn(todayIso()) : [];
  return advTile.map(t => [t[0], t[1], "Für die Kinder: Türchen " + adv, t[3]]).concat([
    ["☀️", "Tagesüberblick", "Termine, Wetter, Essen, Pinnwand", () => runBriefing("manual"), true],
    calReady()
      ? ["📅", "Termine", calToday.length ? "Heute: " + calToday[0].title + (calToday.length > 1 ? " +" + (calToday.length - 1) : "") : "Familienkalender", () => routeInput("Welche Termine haben wir heute?")]
      : ["🔔", "Erinnerungen", rem ? rem + " geplant" : "Termine nicht vergessen", () => openDrawer("remind")],
    ["📌", "Familie", on.length ? on.length + " Nachricht" + (on.length > 1 ? "en" : "") + " auf der Pinnwand" : "Nachricht an alle", () => on.length ? routeInput("Was steht auf der Pinnwand?") : familyMessageDialog()],
    ["🛒", "Einkaufsliste", openShop ? openShop + " offen" : "leer", () => openDrawer("shop")],
    ["👩‍🍳", "Kochen", recipe ? "Weiter mit " + recipe.title : todayDish ? "Heute: " + todayDish : "Rezept mit Schritt-für-Schritt", cookTile],
    ["⏲", "Timer", openTimers ? openTimers + " Timer läuft" : "Eier, Nudeln, Backofen", timerPicker],
    ["🌤", "Wetter", dashWeather.data ? Math.round(dashWeather.data.current.temperature_2m) + "° · " + wmo(dashWeather.data.current.weather_code)[1] : "Heute & die nächsten Tage", () => routeInput("Wie ist das Wetter?")],
    ["📻", "Radio", radioNow ? radioNow.name + " läuft" : "Ö3, FM4, Ö1 …", radioPicker],
    ["🎵", "Lieder & Bilder", songs.length + " Lieder · " + drawings.length + " Bilder", songsOpen],
    ["🎁", "Wunschzettel", wishes.length ? wishes.length + " Wünsche · " + wishes.filter(w => w.got).length + " besorgt" : "Die Wünsche der Kinder", () => wishesOpen()],
    ["🌙", "Gute Nacht", "Geschichte mit den Kindern, Spieluhr", () => goodnightStart("Gute Nacht")],
    ["🎒", "Schule & Briefe", (() => { const d = openDeadlines(7); return d.length ? "⏰ " + dayName(d[0].d.date) + ": " + d[0].d.what : timetable.length ? "Stundenplan & Fristen" : "Stundenplan, Elternbriefe"; })(), () => openDrawer("school")],
    ["🗓", "Wochenplan", todayDish ? "Heute: " + todayDish : "Essen planen", () => openDrawer("plan")]
  ].concat(calReady() ? [["🔔", "Erinnerungen", rem ? rem + " geplant" : "Alarm hier am Tablet", () => openDrawer("remind")]] : [])
   .concat([["🥫", "Vorrat", exp ? "⚠️ " + exp + " läuft bald ab" : pantry.length + " Sachen", () => openDrawer("pantry")]])
   .concat(hubIsClient() ? [["📢", "Durchsage", "In der Küche laut sagen", hubAnnounce], ["⏹", "Küche: Musik aus", "Stoppt Lied, Video oder Radio am Tablet", () => kitchenCmd("Musik in der Küche aus")]] : [])
   .concat(hubIsClient() && myNtfyTopic() && !store.get("ntfySubDone", false) ? [["📲", "Benachrichtigungen", "Auch wenn KIRA zu ist (ntfy-App)", () => { openSettings(); setTimeout(() => { const d = [...document.querySelectorAll("#settings details")].find(x => /Handys/.test(x.querySelector("summary").textContent)); if (d) { d.open = true; $("ntfySubBox").scrollIntoView(); } }, 200); }]] : []));
}
const HOME_EXAMPLES = ["Was braucht Lena morgen?", "Merk dir: Max mag keine Pilze", "Was steht morgen an?", "Sag den Kindern, das Essen ist fertig", "Setz Milch auf die Einkaufsliste", "Ich will Kaiserschmarrn machen",
  "Trag Freitag um 15 Uhr Zahnarzt für Lena ein", "Timer 8 Minuten für die Eier", "Erinnere mich um 17 Uhr an den Elternabend", "Erinnere Papa um 18 Uhr an den Müll", "Plan uns die Woche", "Spiel Ö3", "Wie wird das Wetter morgen?"];
const KID_EXAMPLES = ["Erzähl mir eine Geschichte von einem kleinen Drachen", "Zähne putzen", "Schick mein Bild an Papa", "Mach mein Türchen auf", "Wie oft noch schlafen bis Weihnachten?", "Ich wünsche mir ein Fahrrad", "Mal mir ein Ausmalbild von einem Einhorn", "Zeig mir ein Bild von einem Pinguin", "Spiel das Lied vom Wunschknopf", "Kira, hol Mama"];

function showHome() {
  const g = newGroup(); g.classList.add("home"); document.body.classList.add("at-home");
  const p = profile();
  const hello = el("div", "home-hello");
  hello.append(document.createTextNode(greeting() + (p.kid ? "! " : ", ")), el("span", "grad", p.kid ? "Was machen wir?" : "was steht an?"));
  if (p.kid) hello.append(document.createTextNode(" " + p.emoji));
  g.append(hello, el("div", "home-sub", new Date().toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long" }) +
    " · " + (S.wakeEnabled ? "Sag „" + (S.wakeWord || "Kira") + "“ oder tippe auf eine Kachel" : "Tippe auf das Mikrofon oder eine Kachel")));
  if (typeof iconVoiceOn === "function" && iconVoiceOn()) {
    const wi = el("button", "whatis", "🔊 Was ist was?"); wi.title = "KIRA erklärt alle Bilder";
    wi.addEventListener("click", () => { unlockAudio(); activity(); iconTour(); });
    g.appendChild(wi);
  }
  const grid = el("div", "tiles");
  homeTiles().forEach(([icon, title, sub, fn, accent]) => {
    const b = el("button", "tile" + (accent ? " accent" : ""));
    b.append(el("span", "ti", icon), el("span", "tt", title), el("span", "ts", sub));
    b.addEventListener("click", () => { unlockAudio(); activity(); fn(); });
    grid.appendChild(b);
  });
  g.appendChild(grid);
  const ex = el("div", "examples");
  ex.appendChild(el("span", "lbl", "Zum Beispiel sagen"));
  (p.kid ? KID_EXAMPLES : HOME_EXAMPLES).forEach(t => { const b = el("button", null, "„" + t + "“"); b.addEventListener("click", () => { unlockAudio(); routeInput(t); }); ex.appendChild(b); });
  g.appendChild(ex);
  const top = () => { chatBox.scrollTop += g.getBoundingClientRect().top - chatBox.getBoundingClientRect().top - 12; };
  requestAnimationFrame(top); setTimeout(top, 120);
}
$("homeBtn").addEventListener("click", () => { activity(); showHome(); });

/* Timer-Schnellwahl */
async function timerPicker() {
  const grid = el("div", "timer-grid");
  [1, 3, 5, 8, 10, 12, 15, 20, 25, 30, 45, 60].forEach(m => {
    const b = el("button", "btn", m + " Min");
    b.addEventListener("click", () => { closeDialog(true); addTimer(m, "Timer " + m + " Min"); speak("Timer läuft, " + spokenTime(m * 60) + "."); });
    grid.appendChild(b);
  });
  const inp = el("input"); inp.type = "number"; inp.min = "1"; inp.placeholder = "Andere Minuten …";
  const f = el("div", "field"); f.appendChild(inp);
  const v = await dialog("⏲ Timer stellen", [grid, f], [{ label: "Abbrechen", value: null }, { label: "Starten", value: () => inp.value, primary: true }]);
  const m = Number(v); if (m > 0) { addTimer(m, "Timer " + m + " Min"); speak("Timer läuft, " + spokenTime(Math.round(m * 60)) + "."); }
}
function cookTile() {
  if (recipe) return recipeOpen();
  const todayDish = plan[todayIso()], fav = todayDish && bookFind(todayDish);
  if (fav) return bookOpen(fav), setTimeout(sayStep, 100);
  if (book.length) return openDrawer("book");
  handleInput(todayDish ? "Ich will heute " + todayDish + " kochen." : "Schlag mir drei schnelle Gerichte für heute vor, gern mit dem, was im Vorrat ist.");
}

/* ---------------- Willkommen (erster Start) ---------------- */
function showWelcome() {
  $("wLoc").value = S.location || "Wien";
  $("welcome").classList.add("open");
  setTimeout(() => $("wKey").focus(), 200);
}
/* Echter Test der Spracherkennung (nicht nur die Mikrofon-Freigabe) */
$("wMic").addEventListener("click", () => {
  unlockAudio();
  $("wMicRes").textContent = "🎤 Sag jetzt etwas, z. B. „Hallo Kira“ …";
  const sink = (text, err) => { $("wMicRes").textContent = text ? "✅ Verstanden: „" + text + "“ – das Mikrofon funktioniert." : "❌ " + micProblemText(err).join(" "); };
  sink.onPartial = t => { if (t) $("wMicRes").textContent = "🎤 " + t; };
  startListening(sink);
});
$("wVoice").addEventListener("click", () => { unlockAudio(); speak("Hallo, ich bin Kira, eure Familien-Assistentin. Schön, dass ich bei euch wohnen darf.", true); });
$("wMore").addEventListener("click", () => { $("welcome").classList.remove("open"); openSettings(); });
$("wGo").addEventListener("click", async () => {
  const k = $("wKey").value.trim(), err = $("wErr");
  if (!k.startsWith("sk-")) { err.textContent = "Bitte einen gültigen API-Key eingeben (beginnt mit sk-)."; return; }
  err.textContent = "Prüfe den Zugang …"; $("wGo").disabled = true;
  const old = S.key; S.key = k;
  try { await fetchModels(); }
  catch (e) {
    S.key = old; $("wGo").disabled = false;
    err.textContent = "❌ " + (e.message === "Failed to fetch" ? "Keine Verbindung zu Anthropic – WLAN prüfen." : e.message);
    return;
  }
  S.location = $("wLoc").value.trim() || "Wien";
  saveS(); applyAll();
  $("welcome").classList.remove("open"); $("wGo").disabled = false; err.textContent = "";
  chatInner.innerHTML = ""; curGroup = null;
  showHome();
  unlockAudio();
  speak("Hallo, ich bin Kira! Tippe auf das Mikrofon oder eine Kachel, und los geht's.", true);
});
