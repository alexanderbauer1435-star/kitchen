"use strict";
/* ============================================================
   KIRA – Start
   ============================================================ */

/* Uhr */
function tickClock() { $("clock").textContent = new Date().toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" }); }
setInterval(tickClock, 1000); tickClock();

/* Bildschirm an lassen – solange KIRA offen ist (Screen Wake Lock).
   Android nimmt die Sperre manchmal weg (Energiesparen, kurz im Hintergrund) → regelmäßig neu anfordern.
   Klappt die Sperre gar nicht, hält ein winziges, stummes Video den Bildschirm wach. */
let wakeLock = null, wakeLockErr = "", noSleepVid = null;
function nightSleepNow() {
  if (!S.nightSleep) return false;
  const h = new Date().getHours(), a = Number(S.nightFrom), b = Number(S.nightTo);
  return a > b ? (h >= a || h < b) : (h >= a && h < b);
}
function noSleep(on) {
  if (on) {
    if (!noSleepVid) {
      noSleepVid = document.createElement("video");
      Object.assign(noSleepVid, { muted: true, loop: true, playsInline: true, src: "img/awake.mp4" });
      noSleepVid.setAttribute("muted", ""); noSleepVid.setAttribute("playsinline", "");
      noSleepVid.className = "nosleep"; document.body.appendChild(noSleepVid);
    }
    if (noSleepVid.paused) noSleepVid.play().catch(() => {});
  } else if (noSleepVid && !noSleepVid.paused) noSleepVid.pause();
}
async function applyWakeLock() {
  const want = S.keepAwake && S.deviceRole !== "phone" && !nightSleepNow() && !(typeof goodnightAsleep === "function" && goodnightAsleep()) && document.visibilityState === "visible";
  try {
    if (want) {
      if ("wakeLock" in navigator) {
        if (!wakeLock) {
          wakeLock = await navigator.wakeLock.request("screen");
          wakeLockErr = "";
          wakeLock.addEventListener("release", () => { wakeLock = null; setTimeout(applyWakeLock, 1500); });
        }
        noSleep(false);
      } else { wakeLockErr = "nicht unterstützt"; noSleep(true); }
    } else {
      if (wakeLock) { const w = wakeLock; wakeLock = null; await w.release(); }
      noSleep(false);
    }
  } catch (e) { wakeLock = null; wakeLockErr = e.name === "NotAllowedError" ? "vom Gerät abgelehnt" : (e.message || e.name); noSleep(want); }
  renderAwake();
}
function renderAwake() {
  const box = $("awakeStatus"); if (!box) return;
  box.textContent = !S.keepAwake ? "" : S.deviceRole === "phone" ? "Am Handy aus (spart Akku)." :
    nightSleepNow() ? "🌙 Nachtruhe – der Bildschirm darf ausgehen." :
    wakeLock ? "🔆 Bildschirm bleibt an, solange KIRA offen ist." :
    noSleepVid && !noSleepVid.paused ? "🔆 Bildschirm bleibt an (Ersatz-Methode" + (wakeLockErr ? ", Sperre " + wakeLockErr : "") + ")." :
    "⚠️ Noch nicht aktiv – einmal auf den Bildschirm tippen." + (wakeLockErr ? " (" + wakeLockErr + ")" : "");
}
document.addEventListener("visibilitychange", applyWakeLock);
window.addEventListener("focus", applyWakeLock);
document.addEventListener("pointerdown", () => { if (!wakeLock && S.keepAwake) applyWakeLock(); }, { passive: true });
setInterval(applyWakeLock, 30000);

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
  if (shared && ytId(shared)) setTimeout(() => songShareDialog(shared), 700);        // aus der YouTube-App geteilt → Liederliste
  else if (shared && claudeReady()) setTimeout(() => importRecipeLink(shared), 700);
  applyWakeLock();
  setTimeout(songTitles, 3000);
}
start();
