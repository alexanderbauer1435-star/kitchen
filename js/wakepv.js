"use strict";
/* ============================================================
   KIRA – Aktivierungswort offline am Tablet (Picovoice Porcupine)

   Statt dauernd die Google-Spracherkennung laufen zu lassen, hört
   Porcupine direkt am Gerät auf „Hey Kira“. Erst nach dem Wort wird
   die Google-Erkennung für den eigentlichen Satz gestartet.
   Vorteile: weniger Fehlstarts, schont Akku und Datenvolumen, und das
   Audio des Aktivierungsworts dient der Stimmerkennung (wer spricht?).
   Nötig: kostenloser AccessKey und eine selbst trainierte „Kira“-Datei
   (.ppn, Sprache Deutsch, Plattform Web) aus console.picovoice.ai.
   ============================================================ */

let pv = null, pvState = "off", pvError = "", pvBusyOp = null, pvErrorShown = false;

function pvConfigured() { return !!(S.pvKey && S.pvKeyword); }
function pvWanted() { return S.wakeEnabled && S.wakeEngine === "picovoice" && pvConfigured() && S.deviceRole !== "phone" && pvState !== "error"; }
function pvActive() { return !!pv && pvState !== "error"; }

function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector('script[data-src="' + src + '"]')) return res();
    const s = document.createElement("script"); s.src = src; s.dataset.src = src;
    s.onload = () => res(); s.onerror = () => rej(new Error("Datei nicht ladbar: " + src));
    document.head.appendChild(s);
  });
}
/* Wird von wakeStart() aufgerufen, wenn Picovoice gewählt ist */
async function pvEnsure() {
  if (pvBusyOp) return;
  if (!pv) return pvInit();
  if (!pv.subscribed) return pvResume();
}
async function pvInit() {
  pvBusyOp = "init"; pvState = "loading"; renderWake();
  try {
    await loadScript("vendor/picovoice/web-voice-processor.min.js");
    await loadScript("vendor/picovoice/porcupine-web.min.js");
    const worker = await PorcupineWeb.PorcupineWorker.create(
      S.pvKey,
      [{ base64: S.pvKeyword, label: "kira", sensitivity: Math.max(0.1, Math.min(0.95, Number(S.pvSensitivity) || 0.6)) }],
      det => pvOnWake(det),
      { publicPath: "vendor/picovoice/porcupine_params_de.pv", customWritePath: "kira_porcupine_de", forceWrite: false },
      { processErrorCallback: e => pvFail(e) });
    pv = { worker, ring: { onmessage: e => { if (e.data && e.data.command === "process") vidPush(e.data.inputFrame); } }, subscribed: false };
    pvBusyOp = null;
    await pvResume();
  } catch (e) { pvBusyOp = null; pvFail(e); }
}
async function pvResume() {
  if (!pv || pv.subscribed || pvBusyOp || !wakeAllowed() || recipeIsOpen()) return;
  pvBusyOp = "sub";
  try { await WebVoiceProcessor.WebVoiceProcessor.subscribe([pv.worker, pv.ring]); pv.subscribed = true; pvState = "on"; pvErrorShown = false; }
  catch (e) { pvFail(e); }
  pvBusyOp = null; renderWake();
}
async function pvPause() {
  if (!pv || !pv.subscribed) return;
  pv.subscribed = false; pvState = "paused";
  try { await WebVoiceProcessor.WebVoiceProcessor.unsubscribe([pv.worker, pv.ring]); } catch (e) {}
  renderWake();
}
async function pvRelease() {
  const p = pv; pv = null; pvState = "off";
  if (!p) return;
  try { if (p.subscribed) await WebVoiceProcessor.WebVoiceProcessor.unsubscribe([p.worker, p.ring]); } catch (e) {}
  try { await p.worker.release(); p.worker.terminate(); } catch (e) {}
  renderWake();
}
function pvFail(e) {
  const raw = (e && (e.message || e.name)) || String(e);
  let msg = raw;
  if (/AccessKey|activation|invalid.*key|00000136/i.test(raw)) msg = "AccessKey ungültig oder Kontingent erschöpft (console.picovoice.ai prüfen).";
  else if (/keyword|ppn|incompatible|language/i.test(raw)) msg = "Die Aktivierungswort-Datei passt nicht – bitte in der Picovoice Console mit Sprache Deutsch und Plattform „Web (WASM)“ erstellen.";
  else if (/NotAllowed|Permission/i.test(raw)) msg = "Mikrofon blockiert – in Chrome erlauben.";
  pvError = msg; pvState = "error";
  pvRelease().then(() => { pvState = "error"; renderWake(); });
  if (!pvErrorShown) { pvErrorShown = true; addSystem("⚠️ Offline-Aktivierungswort: " + msg + " Ich nutze solange die Google-Erkennung."); }
  renderWake();
  setTimeout(wakeStart, 600);
}
/* „Hey Kira“ erkannt */
async function pvOnWake() {
  if (!pv || !pv.subscribed) return;
  vidMarkTurn(Date.now() - 1800);          // Audio des Aktivierungsworts für die Stimmerkennung
  activity(); dashClose();
  await pvPause();                          // Mikrofon für die Google-Erkennung freigeben
  if (busy || listening) return;
  ackBeep();
  setTimeout(() => startListening(), 140);
}
/* Einstellungen geändert → neu starten */
async function pvRestart() { pvState = "off"; pvError = ""; pvErrorShown = false; await pvRelease(); setTimeout(wakeStart, 300); }
