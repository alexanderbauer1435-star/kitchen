"use strict";
/* ============================================================
   KIRA – Start
   ============================================================ */

/* Uhr */
function tickClock() { $("clock").textContent = new Date().toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" }); }
setInterval(tickClock, 1000); tickClock();

/* Bildschirm an lassen */
let wakeLock = null;
async function applyWakeLock() {
  try {
    if (S.keepAwake && "wakeLock" in navigator && document.visibilityState === "visible") {
      if (!wakeLock) { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => { wakeLock = null; }); }
    } else if (!S.keepAwake && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) {}
}
document.addEventListener("visibilitychange", applyWakeLock);
document.addEventListener("pointerdown", applyWakeLock, { once: true });

/* Bedienung */
$("micBtn").addEventListener("click", () => {
  unlockAudio(); activity();
  if (listening) return stopListening();
  if (speaking) stopSpeaking();
  startListening();
});
$("stopBtn").addEventListener("click", () => {
  stopListening(); stopSpeaking(); stopAlarm();
  if (wakeCapture) { clearTimeout(wakeCapture.timer); wakeCapture = null; setPartial(""); }
  setStatus("Gestoppt.");
});
function sendText() { const i = $("textInput"); const t = i.value.trim(); if (!t) return; i.value = ""; unlockAudio(); routeInput(t); }
$("sendBtn").addEventListener("click", sendText);
$("textInput").addEventListener("keydown", e => { if (e.key === "Enter") sendText(); });

/* Als App installierbar (Startbildschirm) */
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

/* Start */
applyAll();
renderShop();
if (S.todoistToken) tdSync(false);
if (location.protocol === "file:") addSystem( "Hinweis: Als lokale Datei geöffnet – Mikrofon, Aktivierungswort und „Bildschirm an“ funktionieren nur über die https-Adresse (GitHub Pages).");
if (!SR) addSystem( "Spracherkennung wird in diesem Browser nicht unterstützt – bitte Chrome verwenden. Tippen geht trotzdem.");
if (!S.key) { addSystem("Willkommen bei KIRA! Trag zuerst deinen Anthropic API-Key ein."); openSettings(); }
else {
  const p = profile();
  newGroup();
  add("system", "Hallo, ich bin KIRA. " + p.emoji + " Profil „" + p.name + "“ · " + modelInfo(p.model).short + ".");
  add("system", "Probier z. B.: „Wie wird das Wetter morgen?“ · „Timer 8 Minuten für die Eier“ · „Setz Milch auf die Einkaufsliste“ · „Ich will Kaiserschmarrn machen“ · „Erinnere mich um 17 Uhr an den Elternabend“ · „Plan für Freitag Pizza ein“ · oder 📷 ein Foto vom Kühlschrank.");
}
setStatus(idleStatus());
