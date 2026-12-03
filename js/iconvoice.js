"use strict";
/* ============================================================
   KIRA – Symbole erklären (für Kinder, die noch nicht lesen können)
   - Antippen: KIRA sagt kurz, was der Knopf ist („Ausmalen!“) und tut es
   - Lange drücken: KIRA erklärt nur („Das ist der Stift. Damit kannst du Bilder ausmalen.“)
   - „🔊 Was ist was?“ / „Kira, was bedeuten die Bilder?“: KIRA zeigt und erklärt alle Knöpfe
   ============================================================ */

/* Symbol → wie ein Kind es nennt */
const ICON_NAME = {
  "📖": "das Buch", "📚": "die Bücher", "❓": "das Fragezeichen", "🪥": "die Zahnbürste", "🌙": "der Mond", "🌤": "die Sonne mit der Wolke",
  "⏲": "die Uhr", "🖍️": "der Stift", "🖍": "der Stift", "🎵": "die Musiknote", "🎁": "das Geschenk", "💃": "die Tänzerin", "📻": "das Radio",
  "📌": "die Pinnadel", "🎄": "der Christbaum", "🔊": "der Lautsprecher", "🔇": "der durchgestrichene Lautsprecher", "📷": "die Kamera",
  "✋": "die Hand", "🏠": "das Haus", "🎤": "das Mikrofon", "✕": "das Kreuz", "⏹": "das Viereck", "🔀": "die gekreuzten Pfeile",
  "📝": "der Zettel", "🔁": "die Pfeile im Kreis", "📤": "der Pfeil", "🖨️": "der Drucker", "🖼️": "das Bilderrahmen", "↩️": "der Pfeil zurück",
  "✅": "das Häkchen", "💡": "die Glühbirne", "⛶": "das Vollbild-Zeichen", "🎶": "die Noten", "☀️": "die Sonne", "🔓": "das Schloss",
  "🎅": "der Nikolo", "⭐": "der Stern", "👩‍🍳": "die Köchin", "☀": "die Sonne", "🛒": "der Einkaufswagen", "🕰️": "die Uhr", "⏳": "die Sanduhr"
};
/* Kachel/Knopf-Name → Erklärung für Kinder */
const ICON_EXPLAIN = {
  "Adventkalender": "Das ist dein Adventkalender. Da machst du jeden Tag ein Türchen auf.",
  "Hausaufgaben": "Da helfe ich dir bei den Hausaufgaben.",
  "Quiz": "Das ist das Quiz. Ich stelle dir lustige Fragen.",
  "Geschichte": "Da male ich dir ein Bild und erzähle dir eine Geschichte.",
  "Zähneputzen": "Wir putzen zusammen Zähne, mit Musik. Am Ende gibt es einen Stern.",
  "Gute Nacht": "Gute Nacht: eine Geschichte und leise Musik zum Einschlafen.",
  "Wetter": "Ich sag dir, wie das Wetter wird und was du anziehen sollst.",
  "Timer": "Das ist der Timer. Der klingelt, wenn die Zeit um ist.",
  "Ausmalen": "Da kannst du Bilder ausmalen.",
  "Lieder": "Da sind deine Lieder.",
  "Lieder & Bilder": "Da sind die Lieder und die Bilder.",
  "Wunschzettel": "Das ist dein Wunschzettel für das Christkind.",
  "Stopptanz": "Stopptanz! Wenn die Musik stoppt, musst du ganz still stehen.",
  "Radio": "Da kommt Musik aus dem Radio.",
  "Pinnwand": "Da stehen Nachrichten für die Familie.",
  "Ton an": "Damit schaltest du meine Stimme aus oder ein.", "Ton aus": "Damit schaltest du meine Stimme wieder ein.",
  "Foto": "Damit machst du ein Foto.",
  "Stopp": "Stopp. Dann bin ich still.",
  "Start": "Damit kommst du zurück zum Anfang.",
  "Schließen": "Damit machst du das hier zu.",
  "Was anderes": "Ein anderes Lied.",
  "Liste": "Alle Lieder zum Aussuchen.",
  "Text": "Damit zeige ich den Text an – für die Großen zum Lesen.",
  "Nochmal": "Ich erzähle es nochmal.", "Nochmal vorlesen": "Ich lese es nochmal vor.",
  "Schicken": "Damit schickst du dein Bild an Mama oder Papa.", "Bild schicken": "Damit schickst du das Bild an Mama oder Papa.",
  "Drucken": "Damit wird das Bild ausgedruckt.",
  "Alle Bilder": "Da sind alle deine Bilder.",
  "Fertig": "Fertig! Dein Bild wird gespeichert.",
  "Kalender": "Zurück zum Adventkalender.",
  "Lösung": "Da steht die Lösung vom Rätsel.",
  "Musik": "Damit machst du die Musik an oder aus.",
  "Beenden": "Damit ist die Nacht vorbei.",
  "Aufhören": "Damit hörst du mit dem Zähneputzen auf.",
  "Eltern: trotzdem abspielen": "Das ist nur für Mama und Papa."
};
const COLOR_NAME = { "#e53935": "Rot", "#fb8c00": "Orange", "#fdd835": "Gelb", "#7cb342": "Hellgrün", "#2e7d32": "Dunkelgrün", "#29b6f6": "Hellblau", "#1e40af": "Dunkelblau",
  "#8e24aa": "Lila", "#f48fb1": "Rosa", "#8d6e63": "Braun", "#bdbdbd": "Grau", "#212121": "Schwarz", "#ffffff": "Radiergummi" };
const ICON_SEL = ".tile, .side, .mv-btn, .vp-idea, .mv-close, .swatch, .door";
const ICON_SKIP = "#micBtn, #owl, input, textarea, select, #settings *, .owl-snack";

function iconVoiceOn() {
  const m = S.iconVoice || "kids";
  if (m === "off" || S.deviceRole === "phone") return false;
  if (m === "always") return true;
  const p = profile(), who = typeof whoSpeaks === "function" ? whoSpeaks() : null;
  return !!(p.kid || kidMode || (who && who.kid) || (p.household && kidMembers().length));
}
function splitIcon(t) {
  t = String(t || "").trim();
  const m = t.match(/^((?:\p{Extended_Pictographic}|[\uFE0F\u200D\u20E3]|[\u{1F3FB}-\u{1F3FF}]|[✕⏹⛶↩☀⏲⏳])+)\s*(.*)$/u);
  return m ? [m[1].replace(/\s/g, ""), m[2].trim()] : ["", t];
}
function iconName(icon) { return ICON_NAME[icon] || ICON_NAME[icon.replace(/️/g, "")] || ""; }
/* Was sagt KIRA zu diesem Knopf? → { short, long } */
function iconInfo(b) {
  if (b.dataset.say) return { short: b.dataset.say, long: b.dataset.explain || b.dataset.say };
  if (b.classList.contains("swatch")) { const n = COLOR_NAME[(b.title || "").toLowerCase()] || ""; return n ? { short: n, long: n === "Radiergummi" ? "Das ist der Radiergummi. Damit wird es wieder weiß." : "Das ist " + n + "." } : null; }
  if (b.classList.contains("door")) { const n = (b.querySelector(".door-n") || {}).textContent; return n ? { short: "Türchen " + n, long: "Das ist Türchen " + n + "." } : null; }
  let icon = "", label = "";
  if (b.classList.contains("tile")) { icon = (b.querySelector(".ti") || {}).textContent || ""; label = (b.querySelector(".tt") || {}).textContent || ""; }
  else if (b.classList.contains("vp-idea")) { icon = (b.querySelector("span") || {}).textContent || ""; label = (b.querySelector("b") || {}).textContent || ""; }
  else if (b.classList.contains("side")) { icon = b.textContent.trim(); const w = b.closest(".side-wrap"); label = w ? (w.querySelector("span") || {}).textContent || "" : b.title || ""; }
  else if (b.classList.contains("mv-close")) { icon = "✕"; label = "Schließen"; }
  else [icon, label] = splitIcon(b.textContent);
  icon = icon.trim(); label = label.replace(/\s+/g, " ").trim();
  const name = iconName(icon);
  if (!label && !name) return null;
  const expl = ICON_EXPLAIN[label] || ICON_EXPLAIN[label.replace(/^🔓\s*/, "")] || "";
  return {
    short: label || name.replace(/^(der|die|das) /, ""),
    long: (name ? "Das ist " + name + ". " : "") + (expl || (label ? label + "." : ""))
  };
}
/* Antippen → kurz sagen; lange drücken → nur erklären */
let iconPress = null, iconSuppress = 0;
document.addEventListener("pointerdown", e => {
  if (!iconVoiceOn()) return;
  const b = e.target.closest && e.target.closest(ICON_SEL);
  if (!b || b.closest(ICON_SKIP) || b.matches(ICON_SKIP)) return;
  const x = e.clientX, y = e.clientY;
  clearTimeout(iconPress && iconPress.t);
  iconPress = { b, x, y, t: setTimeout(() => {
    const info = iconInfo(b); if (!info) return;
    iconSuppress = Date.now() + 1500;                         // das folgende „click“ nicht ausführen
    b.classList.add("say-now"); setTimeout(() => b.classList.remove("say-now"), 2200);
    if (navigator.vibrate) navigator.vibrate(30);
    speak(info.long);
  }, 550) };
}, true);
const iconPressEnd = e => { if (iconPress && (e.type !== "pointermove" || Math.hypot(e.clientX - iconPress.x, e.clientY - iconPress.y) > 12)) { clearTimeout(iconPress.t); iconPress = null; } };
document.addEventListener("pointerup", iconPressEnd, true);
document.addEventListener("pointercancel", iconPressEnd, true);
document.addEventListener("pointermove", iconPressEnd, true);
document.addEventListener("contextmenu", e => { if (iconVoiceOn() && e.target.closest && e.target.closest(ICON_SEL)) e.preventDefault(); }, true);
document.addEventListener("click", e => {
  const b = e.target.closest && e.target.closest(ICON_SEL);
  if (!b) return;
  if (Date.now() < iconSuppress) { iconSuppress = 0; e.preventDefault(); e.stopPropagation(); return; }
  if (!iconVoiceOn() || b.closest(ICON_SKIP) || b.matches(ICON_SKIP) || b.classList.contains("door")) return;
  if (b.id === "stopBtn" || b.id === "muteBtn") return;   // Stopp soll still sein; Ton aus soll nicht reden
  if (speaking || listening || micPending || wakeCapture) return;   // laufende Geschichte/Ansage nicht unterbrechen, Mikrofon nicht stören
  const info = iconInfo(b); if (!info) return;
  speak(info.short + (b.classList.contains("swatch") ? "" : "!"));
}, true);

/* „Was ist was?“: alle Knöpfe auf dem Bildschirm nacheinander zeigen und erklären */
let iconTourRun = 0;
function iconTourTargets() {
  const root = mediaEl || document;
  const list = [...root.querySelectorAll(mediaEl ? ".vp-idea, .mv-tools .mv-btn, .door-row .mv-btn" : "#chatInner .home .tile")];
  if (!mediaEl) list.push(...document.querySelectorAll("footer .side"));
  return list.filter(b => b.offsetParent && !b.closest(ICON_SKIP) && iconInfo(b));
}
async function iconTour() {
  const my = ++iconTourRun;
  const list = iconTourTargets();
  if (!list.length) { speak("Hier gibt es gerade nichts zum Drücken."); return; }
  await speak("Ich zeig dir, was die Bilder bedeuten.", true);
  for (const b of list) {
    if (my !== iconTourRun) return;
    b.scrollIntoView({ block: "nearest", behavior: "smooth" });
    b.classList.add("say-now");
    await speak(iconInfo(b).long, true);
    b.classList.remove("say-now");
    if (my !== iconTourRun || !speakingAllowedAfterTour()) return;
  }
}
function speakingAllowedAfterTour() { return !listening && !busy; }
function iconTourLocal(text) {
  const n = norm(text);
  if (!/\b(was ist was|was bedeuten (die|diese) (bilder|knopfe|zeichen|symbole|bildchen)|was kann ich (hier )?(drucken|machen|tippen|antippen)|was heissen die (bilder|zeichen|symbole)|erklar (mir )?(die|alle) (bilder|knopfe|symbole|zeichen))\b/.test(n)) return false;
  newGroup(); add("user", text); iconTour();
  return true;
}
