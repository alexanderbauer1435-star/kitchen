"use strict";
/* ============================================================
   KIRA – Sprache: Erkennung, Aktivierungswort, Ausgabe
   ============================================================ */

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let listening = false, busy = false, speaking = false;

const IS_ANDROID = /Android/i.test(navigator.userAgent);
const IS_SAMSUNG_BROWSER = /SamsungBrowser/i.test(navigator.userAgent);
function isInstalledApp() {
  try { return matchMedia("(display-mode: fullscreen)").matches || matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { return false; }
}

function updateMic() {
  const b = $("micBtn");
  b.className = "";
  const hearing = listening || micPending || !!wakeCapture;
  if (hearing) { b.classList.add("listening"); if (micPending && !listening) b.classList.add("starting"); b.textContent = "⏹"; }
  else if (busy) { b.classList.add("busy"); b.textContent = "⏳"; }
  else if (speaking) { b.classList.add("speaking"); b.textContent = "🔊"; }
  else b.textContent = "🎤";
  b.setAttribute("aria-label", hearing ? "Zuhören beenden" : "Sprechen");
  const rm = $("rMic"); if (rm) { rm.classList.toggle("listening", hearing); rm.textContent = hearing ? "⏹" : "🎤"; }
}

/* ---------------- Protokoll für die Mikrofon-Diagnose ---------------- */
const micLogBuf = [];
function micLog(x) {
  const d = new Date();
  micLogBuf.push(d.toLocaleTimeString("de-AT", { hour12: false }) + "." + String(d.getMilliseconds()).padStart(3, "0") + "  " + x);
  if (micLogBuf.length > 80) micLogBuf.shift();
}

/* Ergebnisse zusammenführen: Android liefert Teile manchmal doppelt oder aufsummiert */
function mergeTranscript(acc, t) {
  t = String(t || "").trim(); acc = String(acc || "").trim();
  if (!t) return acc; if (!acc) return t;
  const a = norm(acc), b = norm(t);
  if (!b || a === b) return acc;
  if (b.startsWith(a)) return t;
  if (a.endsWith(b) || a.includes(b)) return acc;
  return acc + " " + t;
}

/* Erkennungssprache – fällt automatisch auf Deutsch (Deutschland) zurück, falls das Gerät z. B. de-AT nicht kann */
function sttLang() { const fb = store.get("sttFallback", null); return fb && fb.from === S.lang ? fb.to : S.lang; }
function setSttFallback(to) { store.set("sttFallback", { from: S.lang, to }); micLog("Sprache → " + to); }

/* ---------------- Mikrofon-Knopf: einmal zuhören ----------------
   Immer eine eigene, frische Erkennung. Vorher wird alles beendet, was das
   Mikrofon belegt (Aktivierungswort, Picovoice, Stimm-Abgriff) – Android
   erlaubt nur eine Aufnahme gleichzeitig. */
let rec = null, recWatchdog = null, recStartGuard = null, micPending = false, micUserStop = false, micDiscard = false, micFailCount = 0;
/* Sprechpause abwarten: Kinder brauchen länger, um ihre Gedanken zu Ende zu sagen.
   Android beendet die Erkennung schon nach kurzer Stille → KIRA hört dann einfach weiter zu. */
let micCarry = null;
function micPauseMs() {
  const v = S.micPause || "auto";
  if (v !== "auto" && Number(v) > 0) return Math.round(Number(v) * 1000);
  const p = profile(), sp = typeof speakerInfo === "function" ? speakerInfo() : null;
  const kidNow = (p && p.kid) || (typeof kidMode !== "undefined" && kidMode) || (sp && sp.known && (memberById(sp.id) || {}).kid);
  if (kidNow) return 4000;
  return typeof kidMembers === "function" && kidMembers().length ? 2500 : 1500;
}

async function releaseMic() {
  const waits = [];
  if (wakeCapture) { clearTimeout(wakeCapture.timer); wakeCapture = null; }
  if (wakeRec) waits.push(wakeStopGoogle());
  if (typeof pv !== "undefined" && pv && pv.subscribed) waits.push(pvPause());
  if (typeof vidTap !== "undefined" && vidTap && IS_ANDROID) { vidTapStop(); waits.push(sleep(150)); }
  if (!waits.length) return false;
  micLog("Mikrofon wird freigegeben");
  await Promise.race([Promise.all(waits), sleep(1000)]);
  if (IS_ANDROID) await sleep(200);
  return true;
}

async function startListening(sink) {
  if (typeof sink !== "function") sink = null;
  if (!SR) { if (sink) sink("", "unsupported"); else micProblem("unsupported"); return; }
  if (busy && !sink) { setStatus("⏳ Moment, ich antworte noch …"); return; }
  if (listening || micPending) return;
  micPending = true; micUserStop = false; micDiscard = false;
  updateMic(); setStatus("🎤 Mikrofon startet …"); setPartial("");
  micLog(sink ? "Test gestartet" : "Mikrofon-Knopf");
  stopSpeaking(); unlockAudio(); activity();
  if (typeof dashClose === "function") dashClose();
  await releaseMic();
  if (!micPending || micUserStop) { micPending = false; updateMic(); setStatus("Gestoppt."); setTimeout(wakeStart, 500); return; }
  if (Date.now() - vidTurnTs > 4000) vidMarkTurn();
  micCarry = null;
  runRecognition(sttLang(), 0, sink);
}

function runRecognition(lang, attempt, sink, carry) {
  const r = new SR(); rec = r;
  r.lang = lang; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  let finalText = "", interim = "", lastErr = null, started = false, heard = false, lastSpeech = 0, waitTimer = null;
  const spoke = () => { lastSpeech = Date.now(); clearTimeout(waitTimer); };
  r.onstart = () => {
    if (rec !== r) return;
    started = true; micPending = false; listening = true; updateMic();
    setStatus(carry ? "🎤 Sprich ruhig weiter …" : "🎤 Ich höre zu …"); radioDuck("listen", true); micLog("hört zu (" + lang + ")" + (carry ? " – weiter" : ""));
    // Folgesitzung: kommt nichts mehr innerhalb der Sprechpause, ist der Satz fertig
    if (carry) waitTimer = setTimeout(() => { if (rec === r && !lastSpeech) { micLog("Sprechpause vorbei"); try { r.abort(); } catch (e) {} setTimeout(() => { if (rec === r) r.onend(); }, 700); } }, Math.max(600, carry.until - Date.now()));
  };
  r.onaudiostart = () => micLog("Ton kommt an");
  r.onspeechstart = () => { heard = true; spoke(); micLog("Sprache erkannt"); };
  r.onresult = e => {
    let fin = "", inter = "";
    for (let i = 0; i < e.results.length; i++) {
      const x = e.results[i];
      if (x.isFinal) fin = mergeTranscript(fin, x[0].transcript); else inter += " " + x[0].transcript;
    }
    if (fin) finalText = mergeTranscript(finalText, fin);
    interim = inter.trim();
    if (finalText || interim) { heard = true; spoke(); }
    const shown = mergeTranscript(carry ? carry.text : "", mergeTranscript(finalText, interim));
    setPartial(shown); if (sink && sink.onPartial) sink.onPartial(shown);
  };
  r.onnomatch = () => { if (!lastErr) lastErr = "no-match"; micLog("nicht verstanden"); };
  r.onerror = e => { lastErr = e.error; micLog("Fehler: " + e.error + (e.message ? " (" + e.message + ")" : "")); };
  r.onend = () => {
    if (rec !== r) return;
    clearTimeout(recWatchdog); clearTimeout(recStartGuard); clearTimeout(waitTimer);
    rec = null; listening = false; radioDuck("listen", false);
    const own = mergeTranscript(finalText, interim).trim();      // ohne Endergebnis zählt das letzte Zwischenergebnis
    const text = carry ? mergeTranscript(carry.text, own).trim() : own;
    micLog("Ende" + (own ? ": „" + own + "“" : lastErr ? " (" + lastErr + ")" : ""));
    // Neue Worte gehört und nicht selbst beendet → kurz weiter zuhören, ob noch etwas kommt
    if (own && !sink && !micUserStop && !micDiscard && (carry ? carry.n : 0) < 8 && lastErr !== "not-allowed") {
      const pause = micPauseMs();
      micCarry = { text, n: (carry ? carry.n : 0) + 1, until: (lastSpeech || Date.now()) + pause };
      micPending = true; updateMic(); setPartial(text + " …"); setStatus("🎤 Sprich ruhig weiter …");
      const c = micCarry;
      setTimeout(() => { if (micCarry === c && micPending && !micUserStop && !micDiscard) runRecognition(lang, 0, null, c); }, IS_ANDROID ? 150 : 50);
      return;
    }
    micCarry = null;
    if (!text && !micUserStop && !micDiscard) {
      // Sprache vom Gerät nicht unterstützt → Deutsch (Deutschland)
      if (lastErr === "language-not-supported" && lang !== "de-DE" && attempt < 2) {
        setSttFallback("de-DE"); micPending = true; updateMic();
        setTimeout(() => runRecognition("de-DE", attempt + 1, sink), 150); return;
      }
      // Mikrofon war noch belegt (z. B. vom Aktivierungswort) oder die Erkennung kam nicht in Gang → einmal neu
      if (attempt === 0 && (lastErr === "aborted" || lastErr === "audio-capture" || (!started && !lastErr))) {
        micPending = true; updateMic(); micLog("zweiter Versuch");
        setTimeout(() => runRecognition(lang, attempt + 1, sink), 700); return;
      }
    }
    micPending = false; updateMic(); setPartial("");
    setTimeout(wakeStart, 500);
    if (sink) { sink(micDiscard ? "" : text, text ? null : (lastErr || (started ? (heard ? "no-match" : "no-speech") : "no-start"))); return; }
    if (micDiscard) { setStatus("Gestoppt."); return; }
    if (text) { micFailCount = 0; routeVoice(text); return; }
    if (micUserStop) { setStatus("Gestoppt."); return; }
    micProblem(lastErr || (started ? (heard ? "no-match" : "no-speech") : "no-start"));
  };
  try { r.start(); micLog("Erkennung gestartet (" + lang + ")"); }
  catch (e) {
    rec = null; micPending = false; listening = false; updateMic(); micLog("Start fehlgeschlagen: " + e.message);
    if (sink) sink("", "start-failed"); else micProblem("start-failed", e.message);
    return;
  }
  // Kommt die Erkennung nicht in Gang, nach 6 s abbrechen (dann ein zweiter Versuch)
  recStartGuard = setTimeout(() => {
    if (rec === r && !started) { micLog("startet nicht"); try { r.abort(); } catch (e) {} setTimeout(() => { if (rec === r) r.onend(); }, 900); }
  }, 6000);
  // Sicherheitsnetz: manche Android-Versionen melden das Ende nie
  recWatchdog = setTimeout(() => {
    if (rec === r) { micLog("Zeitlimit"); try { r.stop(); } catch (e) {} setTimeout(() => { if (rec === r) r.onend(); }, 1500); }
  }, 20000);
}
/* Zweites Tippen = fertig gesprochen (das Gesagte wird verarbeitet) */
function stopListening() {
  if (!rec && !micPending) return;
  micUserStop = true;
  if (micPending && !rec && micCarry) {                         // zwischen zwei Sitzungen: das Gesagte gilt
    const t = micCarry.text; micCarry = null; micPending = false; updateMic(); setPartial("");
    setTimeout(wakeStart, 500); micFailCount = 0; routeVoice(t); return;
  }
  if (micPending && !rec) { micPending = false; updateMic(); setStatus("Gestoppt."); return; }
  if (rec) { try { rec.stop(); } catch (e) {} const r = rec; setTimeout(() => { if (rec === r) r.onend(); }, 2500); }
}
/* Stopp-Knopf / Einstellungen: abbrechen, nichts verarbeiten */
function abortListening() {
  if (!rec && !micPending) return;
  micDiscard = true; micUserStop = true;
  if (micPending && !rec) { micPending = false; micCarry = null; updateMic(); return; }
  if (rec) { try { rec.abort(); } catch (e) {} const r = rec; setTimeout(() => { if (rec === r) r.onend(); }, 1500); }
}

/* Verständliche Hilfe bei Mikrofon-Problemen */
const micProblemShown = {};
function micProblemText(code, detail) {
  const app = isInstalledApp();
  const permHelp = app
    ? "Android: das KIRA-Symbol am Startbildschirm lange drücken → App-Info (ⓘ) → Berechtigungen → Mikrofon → „Bei Nutzung der App zulassen“. Danach KIRA schließen und neu öffnen."
    : "Chrome: links neben der Adresse auf das Symbol tippen → Berechtigungen → Mikrofon → Zulassen, dann die Seite neu laden.";
  const T = {
    "not-allowed": ["Das Mikrofon ist für KIRA gesperrt.", permHelp],
    "service-not-allowed": ["Die Spracherkennung ist auf diesem Gerät gesperrt.",
      (IS_SAMSUNG_BROWSER ? "Samsung Internet kann keine Sprache erkennen – KIRA bitte in Google Chrome öffnen. " : "") +
      "Android-Einstellungen → Apps → Chrome → Berechtigungen → Mikrofon → Zulassen. Außerdem muss die App „Google“ aktiv sein – sie erkennt die Sprache."],
    "audio-capture": ["Das Mikrofon ist belegt oder nicht erreichbar.", "Andere Apps mit Mikrofon (Anruf, Sprachaufnahme, Videochat) schließen und nochmal tippen."],
    "network": ["Die Spracherkennung braucht Internet.", "WLAN prüfen und nochmal tippen."],
    "no-speech": ["Ich habe nichts gehört.", "Nach dem Antippen kurz warten, bis der Knopf rot pulsiert, dann sprechen – ruhig etwas lauter oder näher am Tablet."],
    "no-match": ["Ich habe dich nicht verstanden.", "Bitte nochmal, etwas deutlicher."],
    "language-not-supported": ["Die eingestellte Sprache wird nicht unterstützt.", "Einstellungen → Zugang → Sprache auf „Deutsch (Deutschland)“ stellen."],
    "no-start": ["Das Mikrofon startet nicht.", "KIRA einmal ganz schließen und neu öffnen. Bleibt es so: Android-Einstellungen → Apps → „Google“ aktivieren bzw. aktualisieren."],
    "start-failed": ["Das Mikrofon konnte nicht starten.", detail || "Nochmal tippen."],
    "aborted": ["Die Spracherkennung wurde unterbrochen.", "Nochmal tippen."],
    "unsupported": ["Dieser Browser kann keine Sprache erkennen.", "KIRA bitte in Google Chrome öffnen (nicht Samsung Internet oder Firefox) und von dort installieren. Tippen geht immer."]
  };
  return T[code] || ["Spracherkennung meldet: " + code, "Nochmal tippen. Hilft das nicht, die Mikrofon-Diagnose öffnen."];
}
function micProblem(code, detail) {
  const [title, help] = micProblemText(code, detail);
  micFailCount++;
  setStatus("🎤 " + title + " Nochmal tippen.");
  const minor = code === "no-speech" || code === "no-match" || code === "aborted";
  if (minor && micFailCount < 3) return;
  if (micProblemShown[code] && Date.now() - micProblemShown[code] < 3 * 60000) return;
  micProblemShown[code] = Date.now();
  const box = el("div", "msg warn mic-help");
  box.append(el("b", null, "🎤 " + title), el("div", null, help));
  const b = el("button", "btn", "🔧 Mikrofon-Diagnose");
  b.addEventListener("click", () => micDiagnose());
  box.appendChild(b);
  newGroup(); addEl(box); scrollDown();
}

/* Diagnose: zeigt, was Browser und Spracherkennung wirklich tun – für Screenshots */
async function micDiagnose() {
  abortListening();
  const ua = navigator.userAgent;
  const chrome = (ua.match(/Chrome\/(\d+)/) || [])[1], android = (ua.match(/Android (\d+(?:\.\d+)?)/) || [])[1];
  let perm = "unbekannt";
  try { perm = (await navigator.permissions.query({ name: "microphone" })).state; } catch (e) {}
  const permDe = { granted: "erlaubt ✅", denied: "gesperrt ❌", prompt: "wird beim ersten Mal gefragt" }[perm] || perm;
  const info = [
    ["Gerät", (android ? "Android " + android : navigator.platform || "?") + (IS_SAMSUNG_BROWSER ? " · Samsung Internet ⚠️" : chrome ? " · Chrome " + chrome : "")],
    ["Als App installiert", isInstalledApp() ? "ja" : "nein (im Browser)"],
    ["Spracherkennung vorhanden", SR ? "ja" : "nein ❌"],
    ["Mikrofon-Erlaubnis", permDe],
    ["Erkennungssprache", sttLang()],
    ["Aktivierungswort", S.wakeEnabled ? (S.wakeEngine === "picovoice" && pvConfigured() ? "offline (Picovoice) – " + pvState : "Google" + (wakeFatal ? " – blockiert" : "")) : "aus"],
    ["Version", (document.querySelector(".note.center") || {}).textContent ? document.querySelector(".note.center").textContent.split("·").pop().trim() : "?"]
  ];
  const tbl = el("div", "diag-table");
  info.forEach(([k, v]) => { const r = el("div", "diag-row"); r.append(el("span", null, k), el("b", null, v)); tbl.appendChild(r); });
  const out = el("div", "diag-result", "Tippe auf „Test starten“ und sag z. B. „Wie spät ist es?“");
  const logBox = el("pre", "diag-log", micLogBuf.slice(-25).join("\n") || "(noch keine Einträge)");
  const startBtn = el("button", "btn primary", "▶ Test starten");
  startBtn.addEventListener("click", () => {
    startBtn.disabled = true; out.textContent = "🎤 Jetzt sprechen …";
    const sink = (text, err) => {
      startBtn.disabled = false; logBox.textContent = micLogBuf.slice(-25).join("\n");
      if (text) out.textContent = "✅ Verstanden: „" + text + "“ – das Mikrofon funktioniert.";
      else { const [t, h] = micProblemText(err); out.textContent = "❌ " + t + " " + h; }
    };
    sink.onPartial = t => { out.textContent = "🎤 " + t; logBox.textContent = micLogBuf.slice(-25).join("\n"); };
    startListening(sink);
    const iv = setInterval(() => { if (!document.body.contains(logBox)) return clearInterval(iv); logBox.textContent = micLogBuf.slice(-25).join("\n"); }, 400);
  });
  const copyBtn = el("button", "btn", "📋 Bericht kopieren");
  copyBtn.addEventListener("click", () => {
    const txt = info.map(([k, v]) => k + ": " + v).join("\n") + "\nErgebnis: " + out.textContent + "\n\n" + micLogBuf.join("\n") + "\n\n" + ua;
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => copyBtn.textContent = "✓ Kopiert").catch(() => { copyBtn.textContent = "Kopieren nicht möglich – bitte Screenshot"; });
  });
  const row = el("div", "row"); row.append(startBtn, copyBtn);
  await dialog("🔧 Mikrofon-Diagnose", [tbl, row, out, el("p", "note", "Protokoll:"), logBox], [{ label: "Schließen", value: true, primary: true }]);
  abortListening();
}

/* ---------------- Aktivierungswort („Hey Kira“) ---------------- */
let wakeRec = null, wakeCapture = null, wakeErrors = 0, wakeBlockedUntil = 0, wakeFatal = false, wakeAborts = 0;
/* Selbstheilung: Android meldet das Ende einer Sitzung manchmal nie (dann hängt das Aktivierungswort,
   bis man es aus- und einschaltet) oder lehnt einmalig ab („service-not-allowed“). */
const WAKE_WATCH = { startMs: 6000, idleAndroid: 15000, idleDesktop: 75000, denyMs: 2500 };
let wakeOkEver = false, wakeDenied = 0, wakeHangs = 0, wakeFatalAuto = 0;
/* Nachfragen ohne „Kira“: Direkt nach einer gesprochenen Antwort darf man einfach weiterreden.
   (Android startet die Erkennung nach jeder Antwort neu – ein sofort gesagtes „Kira“ geht dabei oft verloren.) */
const FOLLOW = { ms: 8000 };
let wakeFollowUntil = 0, voiceTurnAt = 0;
function wakeFollowActive() { return Date.now() < wakeFollowUntil && S.wakeEnabled && !!wakeRec; }
function wakeFollowStart() {
  if (S.followUp === false || !S.wakeEnabled || (typeof pvWanted === "function" && pvWanted())) return;
  wakeFollowUntil = Date.now() + FOLLOW.ms;
  setTimeout(() => { if (wakeFollowActive() && !wakeCapture && !listening) setStatus("💬 Du kannst direkt weiterreden – ohne „" + (S.wakeWord || "Kira") + "“"); }, 600);
  setTimeout(() => { if (!wakeFollowActive() && !wakeCapture && !busy && !speaking && !listening && /weiterreden/.test($("status").textContent)) setStatus(idleStatus()); }, FOLLOW.ms + 300);
}

function wakeVariants() {
  const w = norm(S.wakeWord || "Kira");
  const v = new Set([w]);
  if (w === "kira") ["kyra", "kiera", "keira", "kirra", "kiara", "kiro", "kia", "kirah", "khira", "chira", "kiraa", "kiri", "kierra", "ciara", "chiara", "kuhra", "gira", "hira", "tira", "kiehra", "kyrah", "kiraah"].forEach(x => v.add(x));
  return v;
}
/* Erkennt auch zusammengezogene Formen wie „Heikira“, „HeyKira“, „Kiras“ */
function isWakeWord(word) {
  const n = norm(word), v = wakeVariants();
  if (v.has(n)) return true;
  const base = norm(S.wakeWord || "Kira");
  if (n.length <= base.length + 4 && (n.endsWith(base) && /^(hey|hei|hi|he|ei|ok)/.test(n))) return true;
  if (n === base + "s" || n === base + "n") return true;
  return false;
}
function norm(s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ß ]/g, "").replace(/\s+/g, " ").trim(); }

function wakeAllowed() {
  return S.wakeEnabled && SR && !wakeFatal && !listening && !micPending && !busy && !speaking && !document.hidden && !enrolling &&
         !$("settings").classList.contains("open") && !$("dialog").classList.contains("open") && Date.now() > wakeBlockedUntil;
}
function wakeStart() {
  // Offline-Aktivierungswort (Picovoice): Google-Erkennung nur im Koch-Modus („weiter“ ohne Aktivierungswort)
  if (pvWanted() && !recipeIsOpen()) { if (wakeRec) wakeStopGoogle(); if (wakeAllowed()) pvEnsure(); return; }
  if (pvActive() && pv.subscribed) pvPause();
  if (radioBlocksWake()) { if (wakeRec) wakeStopGoogle(); return; }
  if (wakeRec || !wakeAllowed()) return;
  const r = new SR();
  // Android beendet jede Sitzung nach einem Satz und liefert bei „continuous“ doppelte Ergebnisse – daher dort Einzelsätze
  r.lang = sttLang(); r.continuous = !IS_ANDROID; r.interimResults = true; r.maxAlternatives = 1;
  let err = null, handled = "", lastInterim = "";
  r._alive = Date.now();
  const alive = () => { r._alive = Date.now(); };
  r.onstart = () => { r._ok = true; wakeOkEver = true; wakeDenied = 0; alive(); };
  r.onaudiostart = r.onsoundstart = r.onspeechstart = alive;
  r.onresult = e => {
    alive();
    let fin = "", inter = "";
    for (let i = 0; i < e.results.length; i++) {
      const x = e.results[i];
      if (x.isFinal) fin = mergeTranscript(fin, x[0].transcript); else inter += " " + x[0].transcript;
    }
    if (fin && norm(fin) !== norm(handled)) {
      let fresh = fin;
      const hw = handled.trim() ? handled.trim().split(/\s+/) : [];
      if (hw.length && norm(fin).startsWith(norm(handled))) fresh = fin.trim().split(/\s+/).slice(hw.length).join(" ");
      handled = fin;
      if (fresh.trim()) onWakeFinal(fresh);
    }
    lastInterim = inter.trim();
    if (lastInterim) onWakeInterim(lastInterim);
  };
  r.onerror = e => { err = e.error; alive(); };
  r.onend = () => {
    (r._waiters || []).forEach(f => f());
    if (wakeRec === r) wakeRec = null;
    if (r._stopped) { renderWake(); return; }
    if (r._ok && (!err || err === "no-speech")) wakeHangs = 0;
    // Android liefert manchmal kein Endergebnis – dann zählt das letzte Zwischenergebnis
    if (!handled && lastInterim && !err) onWakeFinal(lastInterim);
    if (vidTapConflict(err)) err = null;
    if (err === "not-allowed" || err === "service-not-allowed") {
      // Hat es schon funktioniert, ist das meist ein vorübergehendes Nein von Android → kurz warten, weiter
      if (wakeOkEver && ++wakeDenied <= 4) {
        micLog("Aktivierungswort: " + err + " – kurz warten (" + wakeDenied + ")");
        wakeBlockedUntil = Date.now() + WAKE_WATCH.denyMs * wakeDenied; renderWake();
        setTimeout(wakeStart, WAKE_WATCH.denyMs * wakeDenied + 50); return;
      }
      wakeFatal = true; wakeFatalAuto = Date.now(); renderWake(); micLog("Aktivierungswort: " + err);
      if (!rec && !micPending) setStatus("👂 " + micProblemText(err)[0] + " Aktivierungswort pausiert – Mikrofon-Knopf geht trotzdem.");
      return;
    }
    if (err === "language-not-supported" && sttLang() !== "de-DE") setSttFallback("de-DE");
    if (err === "aborted") { wakeAborts++; if (wakeAborts > 5) { wakeBlockedUntil = Date.now() + 5000; wakeAborts = 0; } }
    else wakeAborts = 0;
    if (err && err !== "no-speech" && err !== "aborted") { wakeErrors++; wakeBlockedUntil = Date.now() + Math.min(30000, 2000 * wakeErrors); }
    else if (!err) wakeErrors = 0;
    renderWake();
    setTimeout(wakeStart, err === "aborted" ? 400 : wakeCapture || wakeFollowActive() || Date.now() < wakeFollowUntil ? 60 : !err ? 120 : 250);   // Android beendet nach jedem Satz – sofort weiter zuhören
  };
  try { r.start(); wakeRec = r; renderWake(); } catch (e) { wakeBlockedUntil = Date.now() + 3000; }
}
/* Android: jeder Neustart der Google-Erkennung nimmt dem Radio kurz den Ton weg (und piept).
   Solange Radio läuft, daher nur Mikrofon-Knopf – außer mit dem Offline-Aktivierungswort. */
function radioBlocksWake() { return IS_ANDROID && ((typeof radioWanted !== "undefined" && radioWanted) || (typeof videoIsOpen === "function" && videoIsOpen()) || (typeof lullabyPlaying === "function" && lullabyPlaying())) && !recipeIsOpen(); }
/* Aktivierungswort-Erkennung beenden; das Versprechen erfüllt sich, sobald das Mikrofon frei ist */
function wakeStopGoogle() {
  const r = wakeRec; wakeRec = null;
  if (!r) return Promise.resolve();
  r._stopped = true; r.onresult = null;
  return new Promise(res => {
    const t = setTimeout(res, 1000);
    (r._waiters = r._waiters || []).push(() => { clearTimeout(t); res(); });
    try { r.abort(); } catch (e) { clearTimeout(t); res(); }
  });
}
function wakePause() {
  wakeStopGoogle();
  pvPause();
  if (wakeCapture) { clearTimeout(wakeCapture.timer); wakeCapture = null; updateMic(); }
  renderWake();
}
function renderWake() {
  const b = $("wakeBtn");
  b.classList.toggle("on", !!S.wakeEnabled && !wakeFatal);
  const offline = S.wakeEngine === "picovoice" && pvConfigured();
  $("wakeLbl").textContent = !S.wakeEnabled ? "Aus" : wakeFatal ? "Blockiert" : (offline && pvState === "loading") ? "Lädt …" :
    (!(offline && pvState !== "error") && radioBlocksWake()) ? (typeof videoIsOpen === "function" && videoIsOpen() ? "Pause (Video)" : typeof lullabyPlaying === "function" && lullabyPlaying() ? "Pause (Musik)" : "Pause (Radio)") : "„" + (S.wakeWord || "Kira") + "“" + (offline && pvState !== "error" ? " ⚡" : "");
  b.classList.toggle("hearing", !!wakeRec || !!(pv && pv.subscribed));
  b.title = S.wakeEnabled ? (wakeFatal ? "Aktivierungswort: Mikrofon blockiert" : "Aktivierungswort aktiv – tippen zum Ausschalten") : "Aktivierungswort aus – tippen zum Einschalten";
}
/* Wächter: hängende Sitzung abbrechen und neu starten; vorübergehende Sperre nach einer Minute erneut versuchen */
let speakIdle = 0;
function wakeWatch() {
  // Vorlesen hängt (nichts spielt mehr, „speaking“ bleibt gesetzt) → Mikrofon freigeben
  const playing = (currentAudio && !currentAudio.paused) || ("speechSynthesis" in window && (speechSynthesis.speaking || speechSynthesis.pending));
  speakIdle = speaking && !playing && !busy ? speakIdle + 1 : 0;
  if (speakIdle > 20) { micLog("Vorlesen hing – gebe Mikrofon frei"); speakIdle = 0; stopSpeaking(); }
  const r = wakeRec;
  if (r) {
    const idle = Date.now() - (r._alive || 0), limit = !r._ok ? WAKE_WATCH.startMs : IS_ANDROID ? WAKE_WATCH.idleAndroid : WAKE_WATCH.idleDesktop;
    if (idle > limit) {
      micLog("Aktivierungswort hing (" + Math.round(idle / 1000) + " s ohne Lebenszeichen) – starte neu");
      wakeRec = null; r._stopped = true; r.onresult = null;
      (r._waiters || []).forEach(f => f()); r._waiters = [];
      try { r.abort(); } catch (e) {}
      wakeHangs++; wakeBlockedUntil = Date.now() + (wakeHangs > 3 ? 4000 : 500);
      renderWake();
    }
  }
  if (wakeFatal && wakeOkEver && S.wakeEnabled && Date.now() - wakeFatalAuto > 60000) { wakeFatalAuto = Date.now(); wakeFatal = false; wakeDenied = 0; micLog("Aktivierungswort: neuer Versuch"); }
}
setInterval(() => { wakeWatch(); if (!wakeRec || (pvWanted() && !recipeIsOpen())) wakeStart(); }, 1000);
document.addEventListener("visibilitychange", () => { if (document.hidden) wakePause(); });

function onWakeInterim(t) {
  if (!wakeCapture && Date.now() < wakeFollowUntil) wakeFollowUntil = Math.max(wakeFollowUntil, Date.now() + 4000);   // spricht schon → Fenster offen halten
  if (wakeCapture) { setPartial((wakeCapture.parts.join(" ") + " " + t).trim()); if (wakeCapture.parts.length) armCapture(micPauseMs()); return; }
  if (t.trim().split(/\s+/).some(isWakeWord)) { setPartial("👂 …"); }
}
function onWakeFinal(t) {
  if (wakeCapture) { wakeCapture.parts.push(t.trim()); armCapture(micPauseMs()); setPartial(wakeCapture.parts.join(" ")); return; }

  // Im Koch-Modus: kurze Befehle ohne Aktivierungswort
  if (recipeIsOpen() && t.trim().split(/\s+/).length <= 5 && recipeCommand(t)) { activity(); return; }

  const words = t.trim().split(/\s+/);
  // „Ki ra“ → „Kira“: getrennt erkannte Silben zusammenführen
  for (let i = 0; i < words.length - 1; i++) {
    const j = words[i] + words[i + 1];
    if (!isWakeWord(words[i]) && j.length <= 7 && isWakeWord(j)) { words.splice(i, 2, j); break; }
  }
  const idx = words.findIndex(isWakeWord);
  if (idx < 0) {
    // Nachfrage direkt nach einer Antwort – ohne Aktivierungswort
    if (Date.now() < wakeFollowUntil + 1500 && (words.length >= 2 || /^(ja|nein|danke|weiter|nochmal|stopp|stop|genau|okay|ok)$/i.test(norm(t)))) {
      wakeFollowUntil = 0; activity(); dashClose();
      micLog("Nachfrage ohne Aktivierungswort: „" + t.trim() + "“");
      vidMarkTurn(Date.now() - Math.min(6000, 1200 + 380 * words.length));
      wakeCapture = { parts: [t.trim()], timer: null }; updateMic();
      armCapture(micPauseMs()); setPartial(t.trim());
    }
    return;
  }
  activity(); dashClose();
  vidMarkTurn(Date.now() - Math.min(6000, 1200 + 380 * words.length));
  let rest = words.slice(idx + 1).join(" ").replace(/^[,.!?\s]+/, "");
  if (!rest && idx >= 2) rest = words.slice(0, idx).join(" ").replace(/^(hey|hallo|ok|okay)\s+/i, "");   // „Guten Morgen, Kira“
  wakeCapture = { parts: rest ? [rest] : [], timer: null }; updateMic();
  if (rest && rest.split(/\s+/).length >= 2) { armCapture(micPauseMs()); setPartial(rest); }
  else { ackBeep(); setPartial("Ja? …"); setStatus("👂 Ich höre …"); armCapture(7000); }
}
function armCapture(ms) {
  if (!wakeCapture) return;
  clearTimeout(wakeCapture.timer);
  wakeCapture.timer = setTimeout(() => {
    const text = wakeCapture ? wakeCapture.parts.join(" ").trim() : "";
    wakeCapture = null; setPartial(""); updateMic();
    if (text) routeVoice(text); else setStatus("Tippe auf das Mikrofon oder sag „" + (S.wakeWord || "Kira") + "“");
  }, ms);
}

/* ---------------- Sprachausgabe ---------------- */
let voices = [], currentAudio = null, speakToken = 0;
function loadVoices() {
  if (!("speechSynthesis" in window)) return;
  voices = speechSynthesis.getVoices();
  const sel = $("sVoice"); if (!sel) return;
  sel.innerHTML = "";
  const auto = el("option", null, "Automatisch (passend zur Sprache)"); auto.value = ""; sel.appendChild(auto);
  const sorted = voices.slice().sort((a, b) => (b.lang.startsWith("de") - a.lang.startsWith("de")) || a.name.localeCompare(b.name));
  for (const v of sorted) { const o = el("option", null, v.name + " (" + v.lang + ")"); o.value = v.voiceURI; sel.appendChild(o); }
  sel.value = S.voice;
}
if ("speechSynthesis" in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

function pickVoice() {
  if (S.voice) { const v = voices.find(v => v.voiceURI === S.voice); if (v) return v; }
  const want = S.lang.slice(0, 2);
  return voices.find(v => v.lang.replace("_", "-") === S.lang) || voices.find(v => v.lang.startsWith(want)) || null;
}
function cleanForSpeech(t) {
  return String(t).replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_#`>~|]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/(\d)\s*°C/g, "$1 Grad").replace(/°/g, " Grad")
    .replace(/\s+/g, " ").trim();
}

let cloudErrorShown = false;
/* Stimme bleibt dieselbe: Cloud-Anfragen der Reihe nach (ElevenLabs erlaubt je nach Plan nur 2–3 gleichzeitig –
   zu viele parallele Sätze → „429 too_many_concurrent_requests“ → Tablet-Stimme mitten im Satz),
   bei kurzen Störungen nochmal versuchen, bei aufgebrauchtem Guthaben gleich die Tablet-Stimme. */
const TTS_Q = { max: 2, timeoutMs: 15000, retries: [700, 1600, 3200], mergeTo: 230 };
let ttsInflight = 0, ttsLimitUntil = 0, cloudDown = null;
const ttsWaiting = [];
let ttsLog = store.get("ttsLog", []);
function ttsLogAdd(msg) { ttsLog = [{ at: Date.now(), msg: String(msg).slice(0, 160) }].concat(ttsLog).slice(0, 8); store.set("ttsLog", ttsLog); micLog("Stimme: " + msg); }
function ttsMax() { return Date.now() < ttsLimitUntil ? 1 : TTS_Q.max; }
function ttsPermanent(m) { return /\b(401|402|403|404)\b|quota|credits|limit_reached|payment|invalid.*api|unauthori|missing_permissions|voice_not_found|not available|subscription/i.test(m) && !/concurrent|rate|busy|too_many/i.test(m); }
async function cloudFetchRetry(text, alive) {
  let last;
  for (let i = 0; i <= TTS_Q.retries.length; i++) {
    if (!alive()) throw new Error("abgebrochen");
    try { return await cloudFetchCached(text); }
    catch (e) {
      last = e; const m = String(e.message || e);
      if (/concurrent|too_many/i.test(m)) ttsLimitUntil = Date.now() + 10 * 60000;     // Plan erlaubt weniger → eine Anfrage nach der anderen
      if (ttsPermanent(m)) { cloudDown = { until: Date.now() + 30 * 60000, msg: m }; break; }
      if (i === TTS_Q.retries.length) break;
      ttsLogAdd("kurze Störung (" + m + ") – neuer Versuch " + (i + 1));
      await sleep(TTS_Q.retries[i]);
    }
  }
  throw last;
}
/* Warteschlange: höchstens 2 (bzw. 1) Anfragen gleichzeitig; Wartende werden zu einer Anfrage zusammengefasst */
function ttsPump() {
  while (ttsWaiting.length && ttsInflight < ttsMax()) {
    const job = ttsWaiting.shift();
    if (!job.alive()) { job.drop(); continue; }
    if (cloudDown && Date.now() < cloudDown.until) { job.rej(new Error(cloudDown.msg)); continue; }   // Guthaben leer o. Ä.: nicht weiter anfragen
    while (ttsWaiting.length && ttsWaiting[0].sess === job.sess && ttsWaiting[0].alive() && (job.text + " " + ttsWaiting[0].text).length <= TTS_Q.mergeTo) {
      const n = ttsWaiting.shift(); job.text += " " + n.text; n.merged = true; n.res(null);
    }
    ttsInflight++;
    cloudFetchRetry(job.text, job.alive).then(job.res, job.rej).finally(() => { ttsInflight--; ttsPump(); });
  }
}
function ttsQueue(text, sess, alive) {
  const job = { text, sess, alive, merged: false };
  job.p = new Promise((res, rej) => { job.res = res; job.rej = rej; });
  job.p.catch(() => {});                                    // Fehler wird beim Abspielen behandelt
  job.drop = () => job.rej(new Error("abgebrochen"));
  ttsWaiting.push(job); ttsPump();
  return job;
}
function reportCloudError(e) {
  const m = String((e && e.message) || e);
  ttsLogAdd("Tablet-Stimme statt Cloud-Stimme: " + m);
  if (ttsPermanent(m)) cloudDown = { until: Date.now() + 30 * 60000, msg: m };       // nicht bei jedem Satz neu scheitern
  setStatus("Cloud-Stimme nicht verfügbar – nutze Tablet-Stimme.");
  if (cloudErrorShown) return;
  cloudErrorShown = true;
  newGroup(); add("warn", "🔊 " + (S.ttsProvider === "openai" ? "OpenAI" : "ElevenLabs") + "-Stimme nicht verfügbar: " + (typeof ttsErrorHint === "function" ? ttsErrorHint(e.message) : e.message));
}

/* Sprech-Sitzung: Sätze nacheinander vorlesen, während die Antwort noch entsteht */
let rateFactor = 1;
function speechSession(force) {
  stopSpeaking();
  const my = ++speakToken;
  const on = (S.tts || force) && (("speechSynthesis" in window) || cloudReady());
  const useCloud = S.ttsProvider !== "device" && cloudReady() && !(cloudDown && Date.now() < cloudDown.until);
  const alive = () => my === speakToken;
  let chain = Promise.resolve(), any = false, cloudFailed = false;
  function begin() { if (!any) { any = true; wakePause(); speaking = true; updateMic(); radioDuck("speak", true); } }
  return {
    push(text) {
      if (!on || my !== speakToken) return;
      const clean = cleanForSpeech(text); if (!clean) return;
      begin();
      if (useCloud && !cloudFailed) {
        const job = ttsQueue(clean, my, alive);                 // laden (max. 2 gleichzeitig), der Reihe nach abspielen
        chain = chain.then(async () => {
          if (my !== speakToken) return;
          const a = await job.p.catch(e => ({ err: e }));
          if (job.merged) return;                               // steckt schon im vorigen Stück
          if (a && a.err) {
            if (my !== speakToken) return;
            reportCloudError(a.err);
            if (ttsPermanent(String(a.err.message || a.err))) cloudFailed = true;
            await deviceSpeak(job.text, my);
          } else await playBlob(a, my);
        });
      } else {
        chain = chain.then(() => my === speakToken ? deviceSpeak(clean, my) : null);
      }
    },
    async end() {
      try { await chain; } catch (e) {}
      if (my === speakToken && any) {
        speaking = false; updateMic(); radioDuck("speak", false);
        if (Date.now() - voiceTurnAt < 90000 && !(typeof storyCur !== "undefined" && storyCur)) wakeFollowStart();
        setTimeout(wakeStart, 150);
      }
    },
    get alive() { return my === speakToken; }
  };
}
async function speak(text, force) {
  if (!text) return;
  const s = speechSession(force);
  takeSentences(String(text), true).out.forEach(x => s.push(x));   // satzweise → schnellerer Start, Sätze landen im Cache
  await s.end();
}
function deviceSpeak(text, my) {
  return new Promise(resolve => {
    if (!("speechSynthesis" in window)) return resolve();
    const parts = (text.match(/[^.!?]+[.!?]*/g) || [text]).map(s => s.trim()).filter(Boolean);
    if (!parts.length) return resolve();
    const v = pickVoice();
    let left = parts.length, finished = false;
    const done = () => { if (!finished && --left <= 0) { finished = true; resolve(); } };
    parts.forEach(p => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = v ? v.lang : (S.lang.startsWith("de") ? "de-DE" : S.lang);   // Android hat meist nur eine deutsche Stimme (de-DE)
      if (v) u.voice = v;
      u.rate = S.rate * rateFactor;
      u.onend = u.onerror = done;
      speechSynthesis.speak(u);
    });
    // Sicherheitsnetz, falls Android kein onend liefert
    const guard = setInterval(() => {
      if (my !== speakToken || (!speechSynthesis.speaking && !speechSynthesis.pending)) { clearInterval(guard); setTimeout(() => { finished = true; resolve(); }, 300); }
    }, 700);
  });
}
function cloudReady() {
  return (S.ttsProvider === "openai" && S.openaiKey) || (S.ttsProvider === "elevenlabs" && S.elevenKey && S.elevenVoice);
}
/* ---------------- Sprach-Cache & Verbrauch ---------------- */
function ttsCacheKey(text) {
  const v = S.ttsProvider === "openai" ? (S.openaiModel || "") + "|" + (S.openaiVoice || "") : elevenVoiceId(S.elevenVoice) + "|" + (S.elevenModel || "");
  return [S.ttsProvider, v, rateFactor, text].join("|");
}
async function cloudFetchCached(text) {
  const k = ttsCacheKey(text), cacheable = text.length <= 240;
  if (cacheable) {
    try {
      const hit = await idbReq("tts", "readonly", st => st.get(k));
      if (hit && hit.blob) {
        recordTts(0, true); renderTtsUsage();
        idbReq("tts", "readwrite", st => st.put(Object.assign(hit, { at: Date.now() }))).catch(() => {});
        return hit.blob;
      }
    } catch (e) {}
  }
  const blob = await cloudFetch(text);
  recordTts(text.length, false); renderTtsUsage();
  if (S.ttsProvider === "elevenlabs") fetchElevenSub(false);
  if (cacheable) idbReq("tts", "readwrite", st => st.put({ k, blob, at: Date.now() })).then(pruneTtsCache).catch(() => {});
  return blob;
}
let ttsPruneCount = 0;
async function pruneTtsCache() {
  if (++ttsPruneCount % 20) return;
  const all = await idbReq("tts", "readonly", st => st.getAll());
  if (all.length <= 400) return;
  all.sort((a, b) => a.at - b.at);
  const del = all.slice(0, all.length - 400);
  await idbReq("tts", "readwrite", st => { del.forEach(d => st.delete(d.k)); return null; });
}
async function clearTtsCache() { try { await idbReq("tts", "readwrite", st => st.clear()); } catch (e) {} }

/* ElevenLabs-Guthaben direkt vom Anbieter */
let elevenSub = { at: 0, data: null, err: null };
async function fetchElevenSub(force) {
  if (S.ttsProvider !== "elevenlabs" || !S.elevenKey) { renderTtsUsage(); return null; }
  if (!force && Date.now() - elevenSub.at < 2 * 60000) return elevenSub.data;
  elevenSub.at = Date.now();
  try {
    const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": S.elevenKey.trim() } });
    if (!r.ok) throw new Error("HTTP " + r.status + (r.status === 401 ? " – dem Key fehlt die Berechtigung „User: Read“" : ""));
    elevenSub.data = await r.json(); elevenSub.err = null;
  } catch (e) { elevenSub.data = null; elevenSub.err = e.message; }
  renderTtsUsage();
  return elevenSub.data;
}
function renderTtsUsage() {
  const box = $("uTts"); if (!box) return;
  const cloud = S.ttsProvider !== "device" && cloudReady();
  box.hidden = !cloud;
  const d = elevenSub.data, t = usage.tts || { chars: 0, cached: 0 };
  let short = fmtNum(t.chars) + " Zeichen", long = "Diesen Monat über KIRA: " + fmtNum(t.chars) + " Zeichen gesendet, " + fmtNum(t.cached) + "× aus dem Sprach-Cache (gratis).";
  if (S.ttsProvider === "elevenlabs" && d && d.character_limit) {
    const pct = Math.round(d.character_count / d.character_limit * 100);
    short = fmtNum(d.character_count) + " / " + fmtNum(d.character_limit);
    long = "ElevenLabs (" + (d.tier || "Plan") + "): " + fmtNum(d.character_count) + " von " + fmtNum(d.character_limit) + " Credits verbraucht (" + pct + " %)" +
      (d.next_character_count_reset_unix ? ", neu ab " + new Date(d.next_character_count_reset_unix * 1000).toLocaleDateString("de-AT", { day: "numeric", month: "long" }) : "") + ". " + long;
    box.classList.toggle("warn", pct >= 80);
  } else if (S.ttsProvider === "elevenlabs" && elevenSub.err) long = "ElevenLabs-Guthaben nicht abrufbar (" + elevenSub.err + "). " + long;
  if (ttsLog.length) long += " Letzte Stimmen-Probleme: " + ttsLog.slice(0, 3).map(x => new Date(x.at).toLocaleString("de-AT", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) + " " + x.msg).join(" · ");
  $("uTtsVal").textContent = short;
  const st = $("ttsUsage"); if (st) st.textContent = cloud ? long : "";
}

/* Voice-ID auch aus einem kopierten Link herausholen */
function elevenVoiceId(v) {
  v = String(v || "").trim();
  if (/^[A-Za-z0-9]{15,32}$/.test(v)) return v;
  const q = v.match(/[?&](?:voiceId|voice_id|voice)=([A-Za-z0-9]{15,32})/i); if (q) return q[1];
  const all = v.match(/[A-Za-z0-9]{20}/g); return all ? all[all.length - 1] : v;
}
async function cloudFetch(text) {
  let url, opts;
  if (S.ttsProvider === "openai") {
    const model = S.openaiModel || "gpt-4o-mini-tts";
    const body = { model, voice: S.openaiVoice || "coral", input: text.slice(0, 4000), response_format: "mp3" };
    if (model.startsWith("gpt")) body.instructions = "Sprich warm, freundlich und natürlich, in ruhigem Tempo, wie eine hilfsbereite Mitbewohnerin der Familie.";
    if (rateFactor !== 1) body.speed = rateFactor;
    url = "https://api.openai.com/v1/audio/speech";
    opts = { method: "POST", headers: { "Authorization": "Bearer " + S.openaiKey, "Content-Type": "application/json" }, body: JSON.stringify(body) };
  } else {
    url = "https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(elevenVoiceId(S.elevenVoice)) + "?output_format=mp3_44100_128";
    const body = { text: text.slice(0, 4000) };
    if ((S.elevenModel || "").trim()) body.model_id = S.elevenModel.trim();
    opts = { method: "POST", headers: { "xi-api-key": (S.elevenKey || "").trim(), "Content-Type": "application/json", "Accept": "audio/mpeg" }, body: JSON.stringify(body) };
  }
  const ctl = new AbortController(), tmo = setTimeout(() => ctl.abort(), TTS_Q.timeoutMs);
  opts.signal = ctl.signal;
  let r;
  try { r = await fetch(url, opts); }
  catch (e) { clearTimeout(tmo); throw new Error(e.name === "AbortError" ? "Zeitüberschreitung beim Sprachdienst" : e.message); }
  clearTimeout(tmo);
  // Unbekanntes Modell → ohne Modellangabe nochmal (ElevenLabs nimmt dann sein Standardmodell)
  if (!r.ok && S.ttsProvider === "elevenlabs" && (r.status === 400 || r.status === 422)) {
    const t = await r.clone().text().catch(() => "");
    if (/model/i.test(t)) { const b = JSON.parse(opts.body); delete b.model_id; r = await fetch(url, Object.assign({}, opts, { body: JSON.stringify(b) })); }
  }
  if (!r.ok) {
    let m = "";
    try {
      const j = await r.json();
      const d = j.detail || j.error || {};
      m = typeof d === "string" ? d : [d.message, d.status || d.code || d.type].filter(Boolean).join(" · ");
    } catch (e) {}
    throw new Error("HTTP " + r.status + (m ? ": " + m : ""));
  }
  return r.blob();
}
async function playBlob(blob, my) {
  if (my !== speakToken || !blob) return;
  const src = URL.createObjectURL(blob);
  const a = new Audio(src); currentAudio = a;
  try {
    // Android: play() oder „ended“ bleiben manchmal aus → Zeitgrenze, sonst wartet das Mikrofon ewig
    await Promise.race([a.play(), new Promise((_, rej) => setTimeout(() => rej(new Error("play-timeout")), 8000))]);
    await new Promise(res => {
      a.onended = res; a.onerror = res; a.onpause = res;
      setTimeout(res, (isFinite(a.duration) && a.duration > 0 ? a.duration * 1000 / (a.playbackRate || 1) : 45000) + 4000);
    });
  } catch (e) {} finally { URL.revokeObjectURL(src); if (currentAudio === a) currentAudio = null; }
}
function stopSpeaking() {
  speakToken++;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  if (currentAudio) { try { currentAudio.pause(); } catch (e) {} currentAudio = null; }
  speaking = false; updateMic();
  if (typeof radioDuck === "function") radioDuck("speak", false);
}

/* Text in fertige Sätze zerlegen (für Vorlesen während des Streamings) */
const ABBR = /\b(z\. ?b|ca|bzw|usw|nr|dr|inkl|evtl|ggf|bspw|u\. ?a|d\. ?h|min|std|tl|el|st|mio|mrd)\.$/i;
function takeSentences(buf, final) {
  const out = []; const re = /[.!?…]+["“”»)]*\s+/g; let m, last = 0;
  while ((m = re.exec(buf))) {
    const end = m.index + m[0].length, cand = buf.slice(last, end).trim();
    if (cand.length < 24 || ABBR.test(cand) || /\d\.$/.test(cand)) continue;
    out.push(cand); last = end;
  }
  let rest = buf.slice(last);
  if (final && rest.trim()) { out.push(rest.trim()); rest = ""; }
  return { out, rest };
}

/* ---------------- Töne ---------------- */
let actx = null, alarmIv = null;
function unlockAudio() {
  try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === "suspended") actx.resume(); } catch (e) {}
}
function tone(freq, dur, vol) {
  if (!actx) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = "sine"; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, actx.currentTime);
  g.gain.exponentialRampToValueAtTime(vol || 0.4, actx.currentTime + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
  o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + dur + 0.05);
}
function ackBeep() { tone(660, 0.12, 0.25); setTimeout(() => tone(990, 0.15, 0.25), 120); }
function startAlarm() { if (alarmIv) return; tone(880, 0.4, 0.5); alarmIv = setInterval(() => tone(880, 0.4, 0.5), 900); }
function stopAlarm() { clearInterval(alarmIv); alarmIv = null; }
