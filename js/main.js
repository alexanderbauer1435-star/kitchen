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
  if (listening || micPending) return stopListening();   // erneut tippen = fertig gesprochen
  if (wakeCapture) return armCapture(10);
  if (speaking) stopSpeaking();
  startListening();
});
$("stopBtn").addEventListener("click", () => {
  abortListening(); stopSpeaking(); stopAlarm();
  if (wakeCapture) { clearTimeout(wakeCapture.timer); wakeCapture = null; setPartial(""); updateMic(); }
  setStatus("Gestoppt.");
});
function sendText() { const i = $("textInput"); const t = i.value.trim(); if (!t) return; i.value = ""; unlockAudio(); routeInput(t); }
$("sendBtn").addEventListener("click", sendText);
$("textInput").addEventListener("keydown", e => { if (e.key === "Enter") sendText(); });

/* Chrome erlaubt Ton und Sprachausgabe erst nach der ersten Berührung.
   An der Wand sieht man das sonst nicht – daher ein deutlicher Hinweis. */
let audioArmed = !!(navigator.userActivation && navigator.userActivation.hasBeenActive);
function armAudio() {
  if (audioArmed) return;
  audioArmed = true;
  unlockAudio();
  try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; speechSynthesis.speak(u); } catch (e) {}
  const b = $("tapHint"); if (b) setTimeout(() => b.remove(), 450);   // erst nach dem Tipp entfernen, damit nichts verrutscht
}
document.addEventListener("pointerdown", armAudio, { capture: true });
if (!audioArmed && claudeReady()) {
  const hint = el("div", "tap-hint"); hint.id = "tapHint";
  hint.textContent = "👆 Einmal auf den Bildschirm tippen, damit KIRA sprechen und zuhören darf";
  $("alerts").appendChild(hint);
}
let lastFatalRetry = 0;
document.addEventListener("pointerdown", () => {
  if (S.wakeEnabled && wakeFatal && Date.now() - lastFatalRetry > 10000) { lastFatalRetry = Date.now(); wakeFatal = false; wakeBlockedUntil = 0; wakeStart(); }
}, { capture: true });

/* Als App installierbar (Startbildschirm) */
if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

/* Start */
async function start() {
  applyAll();
  renderShop();
  if (S.todoistToken) tdSync(false);
  if (location.protocol === "file:") addSystem( "Hinweis: Als lokale Datei geöffnet – Mikrofon, Aktivierungswort und „Bildschirm an“ funktionieren nur über die https-Adresse (GitHub Pages).");
  if (!SR) addSystem( "Spracherkennung wird in diesem Browser nicht unterstützt – bitte Chrome verwenden. Tippen geht trotzdem.");
  else if (IS_SAMSUNG_BROWSER) addSystem("Du nutzt Samsung Internet – dort funktioniert die Spracheingabe nicht zuverlässig. Bitte KIRA in Google Chrome öffnen und von dort installieren.");
  if (/^#setup=/.test(location.hash)) { try { if (await phoneSetupFromHash()) applyAll(); } catch (e) { console.warn(e); } }
  calHandleReturn();
  if (!claudeReady()) showWelcome();
  showHome();
  setStatus(idleStatus());
  ntfyRestart(); renderNotes(); hubStart();
  if (calReady()) calLoad(false);
  const shared = sharedRecipeFromUrl();
  if (shared && claudeReady()) setTimeout(() => importRecipeLink(shared), 700);
}
start();
