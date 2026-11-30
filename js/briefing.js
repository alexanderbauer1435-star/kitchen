"use strict";
/* ============================================================
   KIRA – Morgen-Briefing (lokal erstellt, kostenlos)
   ============================================================ */

let briefingRunning = false;

async function buildBriefing() {
  const now = new Date(), h = now.getHours();
  const greet = h < 11 ? "Guten Morgen" : h < 17 ? "Hallo" : "Guten Abend";
  const lines = [];   // [emoji, gesprochener Text]
  lines.push(["👋", greet + "! Heute ist " + now.toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long" }) + "."]);

  try {
    const w = await fetchWeather(S.location, 2);
    dashWeather = { at: Date.now(), data: w };
    const [, desc] = wmo(w.current.weather_code), [, dayDesc] = wmo(w.daily.weather_code[0]);
    const max = Math.round(w.daily.temperature_2m_max[0]), min = Math.round(w.daily.temperature_2m_min[0]);
    const rp = w.daily.precipitation_probability_max ? w.daily.precipitation_probability_max[0] : null;
    let t = "In " + w.shortName + " hat es jetzt " + Math.round(w.current.temperature_2m) + " Grad, " + desc + ". Heute " + dayDesc + ", " + min + " bis " + max + " Grad.";
    if (rp != null && rp >= 50) t += " Regenwahrscheinlichkeit " + rp + " Prozent – Schirm nicht vergessen.";
    if (min <= 0 && rp != null && rp >= 30) t += " Vorsicht, es kann glatt sein.";
    else if (max <= 3) t += " Zieht euch warm an.";
    lines.push([wmo(w.current.weather_code)[0], t]);
  } catch (e) { /* ohne Wetter weiter */ }

  const today = isoDate(now), endOfDay = new Date(now); endOfDay.setHours(23, 59, 59);
  const rem = reminders.filter(r => !r.fired && r.at <= endOfDay.getTime());
  if (rem.length) lines.push(["🔔", "Heute " + (rem.length === 1 ? "eine Erinnerung" : rem.length + " Erinnerungen") + ": " +
    rem.map(r => r.text + " um " + new Date(r.at).toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" }) + " Uhr").join(", ") + "."]);

  if (calReady()) {
    try { await calLoad(false); } catch (e) {}
    const c = calSpoken(today);
    if (c) lines.push(["📅", "Im Familienkalender heute: " + c + "."]);
  }
  const tt = ttFor(isoWeekday(today));
  if (tt.length) {
    const byM = {}; tt.forEach(t => (byM[memAboutName(t.member)] = byM[memAboutName(t.member)] || []).push(t));
    lines.push(["🎒", "Heute: " + Object.entries(byM).map(([n, l]) => n + " " + l.map(t => t.what + (t.bring ? " (" + t.bring + ")" : "")).join(", ")).join("; ") + "."]);
  }
  const dl = openDeadlines(3);
  if (dl.length) lines.push(["⏰", "Fristen: " + dl.slice(0, 3).map(x => dayName(x.d.date) + " " + x.d.what).join(", ") + "."]);
  const on = openNotes();
  if (on.length) lines.push(["📌", "Auf der Pinnwand: " + on.slice(0, 3).map(n => (n.to && n.to !== "alle" ? "für " + n.to + ": " : "") + n.text).join(". ") + "."]);

  if (plan[today]) lines.push(["🍽", "Zum Essen steht heute " + plan[today] + " auf dem Plan."]);
  else if (plan[todayIso(1)]) lines.push(["🍽", "Für heute ist noch nichts geplant, morgen gibt es " + plan[todayIso(1)] + "."]);

  const exp = pantryExpiring(1);
  if (exp.length) lines.push(["⚠️", exp.length === 1 ? exp[0].name + " läuft " + expiryText(exp[0].expires) + " ab." :
    "Bald ablaufend: " + exp.map(i => i.name + " " + expiryText(i.expires)).join(", ") + "."]);

  const open = shop.filter(i => !i.done);
  if (open.length) lines.push(["🛒", "Auf der Einkaufsliste " + (open.length === 1 ? "steht " + open[0].text : "stehen " + open.length + " Sachen") + "."]);

  return lines;
}

async function runBriefing(source) {
  if (briefingRunning) return;
  briefingRunning = true;
  try {
    dashClose(); activity(); unlockAudio();
    const lines = await buildBriefing();
    newGroup();
    const card = el("div", "card briefing");
    card.appendChild(el("h3", null, "☀️ Dein Tag"));
    lines.forEach(([e, t]) => { const r = el("div", "b-line"); r.append(el("span", "e", e), el("span", null, t)); card.appendChild(r); });
    addEl(card);
    if (source === "auto") { S.lastBriefing = todayIso(); saveS(); }
    await speak(lines.map(l => l[1]).join(" "), true);
    if (S.briefingNews && claudeReady()) {
      await handleInput("Fasse die drei wichtigsten Nachrichten aus " + (S.country === "DE" ? "Deutschland" : "Österreich") + " von heute in je einem kurzen Satz zusammen.");
    }
    if (S.briefingRadio && source === "auto") await radioPlay(S.briefingRadio);
  } finally { briefingRunning = false; setStatus(idleStatus()); }
}

/* Planung: zur eingestellten Zeit – auf Wunsch erst, wenn jemand in die Küche kommt */
function briefingDue() {
  if (!S.briefing || S.lastBriefing === todayIso()) return false;
  const now = new Date(), [hh, mm] = String(S.briefingTime || "07:00").split(":").map(Number);
  const at = new Date(now); at.setHours(hh || 0, mm || 0, 0, 0);
  if (now < at || now - at > 4 * 3600e3) return false;                       // Fenster: 4 Stunden
  const wd = now.getDay();
  if (S.briefingDays === "weekdays" && (wd === 0 || wd === 6)) return false;
  if (S.briefingDays === "weekend" && wd > 0 && wd < 6) return false;
  if (S.briefingWaitMotion && S.motion) return motionLast >= at.getTime() || lastActivity >= at.getTime();
  return true;
}
setInterval(() => { if (!busy && !listening && !speaking && briefingDue()) runBriefing("auto"); }, 15000);
