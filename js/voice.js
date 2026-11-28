"use strict";
/* ============================================================
   KIRA – Sprache: Erkennung, Aktivierungswort, Ausgabe
   ============================================================ */

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let listening = false, busy = false, speaking = false;

function updateMic() {
  const b = $("micBtn");
  b.className = "";
  const hearing = listening || !!wakeCapture;
  if (hearing) { b.classList.add("listening"); b.textContent = "⏹"; }
  else if (busy) { b.classList.add("busy"); b.textContent = "⏳"; }
  else if (speaking) { b.classList.add("speaking"); b.textContent = "🔊"; }
  else b.textContent = "🎤";
  const rm = $("rMic"); if (rm) { rm.classList.toggle("listening", hearing); rm.textContent = hearing ? "⏹" : "🎤"; }
}

const STT_ERRORS = {
  "not-allowed": "Mikrofon blockiert – in Chrome beim Schloss-Symbol neben der Adresse erlauben.",
  "service-not-allowed": "Spracherkennung nicht erlaubt (die Seite muss über https laufen).",
  "network": "Spracherkennung braucht Internet – Verbindung prüfen.",
  "no-speech": "Nichts gehört – nochmal tippen und sprechen.",
  "audio-capture": "Kein Mikrofon gefunden.",
  "aborted": "Abgebrochen."
};

/* ---------------- Einmal zuhören (Mikrofon-Knopf) ---------------- */
let rec = null, recWatchdog = null;
function startListening() {
  if (!SR) { setStatus("Spracherkennung nicht verfügbar – bitte Chrome verwenden oder tippen."); return; }
  if (busy) { setStatus("⏳ Moment, ich antworte noch …"); return; }
  if (listening) return;
  stopSpeaking();
  unlockAudio();
  activity();
  // Läuft schon die „Hey Kira“-Erkennung, einfach diese zum Zuhören nutzen (kein Neustart, keine Lücke)
  if (wakeRec) { wakeListenNow(); return; }
  rec = new SR();
  rec.lang = S.lang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
  let finalText = "", lastErr = null;
  if (Date.now() - vidTurnTs > 4000) vidMarkTurn();
  rec.onstart = () => { listening = true; updateMic(); setStatus("🎤 Ich höre zu …"); radioDuck("listen", true); };
  rec.onresult = e => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += r[0].transcript; else interim += r[0].transcript;
    }
    setPartial((finalText + " " + interim).trim());
  };
  rec.onerror = e => { lastErr = e.error; };
  rec.onend = () => {
    clearTimeout(recWatchdog);
    listening = false; rec = null; updateMic(); setPartial(""); radioDuck("listen", false);
    if (lastErr && vidTapConflict(lastErr) && !finalText.trim()) { setTimeout(startListening, 300); return; }
    setTimeout(wakeStart, 400);
    const t = finalText.trim();
    if (t) routeVoice(t);
    else setStatus(lastErr ? (STT_ERRORS[lastErr] || "Fehler: " + lastErr) : "Nichts verstanden – nochmal?");
  };
  try {
    rec.start(); listening = true; updateMic();
    // Sicherheitsnetz: manche Android-Versionen melden das Ende nie
    const mine = rec;
    recWatchdog = setTimeout(() => { if (rec === mine && listening) { try { mine.abort(); } catch (e) {} setTimeout(() => { if (rec === mine) mine.onend && mine.onend(); }, 600); } }, 15000);
  } catch (e) { rec = null; listening = false; updateMic(); setStatus("Mikrofon konnte nicht starten: " + e.message); }
}
function stopListening() { if (rec && listening) { try { rec.stop(); } catch (e) {} } }

/* ---------------- Aktivierungswort („Hey Kira“) ---------------- */
let wakeRec = null, wakeCapture = null, wakeErrors = 0, wakeBlockedUntil = 0, wakeFatal = false;

function wakeVariants() {
  const w = norm(S.wakeWord || "Kira");
  const v = new Set([w]);
  if (w === "kira") ["kyra", "kiera", "keira", "kirra", "kiara", "kiro", "kia", "kirah", "khira", "chira", "kiraa"].forEach(x => v.add(x));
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
function norm(s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ß ]/g, "").trim(); }

function wakeAllowed() {
  return S.wakeEnabled && SR && !wakeFatal && !listening && !busy && !speaking && !document.hidden && !enrolling &&
         !$("settings").classList.contains("open") && Date.now() > wakeBlockedUntil;
}
function wakeStart() {
  // Offline-Aktivierungswort (Picovoice): Google-Erkennung nur im Koch-Modus („weiter“ ohne Aktivierungswort)
  if (pvWanted() && !recipeIsOpen()) { if (wakeRec) wakeStopGoogle(); if (wakeAllowed()) pvEnsure(); return; }
  if (pvActive() && pv.subscribed) pvPause();
  if (wakeRec || !wakeAllowed()) return;
  const r = new SR();
  r.lang = S.lang; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
  let err = null;
  r.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i], t = res[0].transcript;
      if (res.isFinal) onWakeFinal(t); else onWakeInterim(t);
    }
  };
  r.onerror = e => { err = e.error; };
  r.onend = () => {
    if (wakeRec === r) wakeRec = null;
    if (vidTapConflict(err)) err = null;
    if (err === "not-allowed" || err === "service-not-allowed") {
      wakeFatal = true; setStatus(STT_ERRORS[err]); renderWake(); return;
    }
    if (err && err !== "no-speech" && err !== "aborted") { wakeErrors++; wakeBlockedUntil = Date.now() + Math.min(30000, 2000 * wakeErrors); }
    else wakeErrors = 0;
    renderWake();
    if (err !== "aborted") setTimeout(wakeStart, wakeCapture ? 30 : 250);   // Android beendet nach jedem Satz – sofort weiter zuhören
  };
  try { r.start(); wakeRec = r; renderWake(); } catch (e) { wakeBlockedUntil = Date.now() + 3000; }
}
function wakeStopGoogle() { const r = wakeRec; wakeRec = null; if (r) { r.onresult = null; try { r.abort(); } catch (e) {} } }
function wakePause() {
  wakeStopGoogle();
  pvPause();
  if (wakeCapture) { clearTimeout(wakeCapture.timer); wakeCapture = null; updateMic(); }
  renderWake();
}
/* Mikrofon-Knopf, während „Hey Kira“ aktiv ist: gleich zuhören, ohne Aktivierungswort */
function wakeListenNow() {
  dashClose();
  wakeCapture = { parts: [], timer: null }; vidMarkTurn();
  ackBeep(); setPartial("Ja? …"); setStatus("🎤 Ich höre zu …");
  armCapture(8000); updateMic();
}
function renderWake() {
  const b = $("wakeBtn");
  b.classList.toggle("on", !!S.wakeEnabled && !wakeFatal);
  const offline = S.wakeEngine === "picovoice" && pvConfigured();
  $("wakeLbl").textContent = !S.wakeEnabled ? "Aus" : wakeFatal ? "Blockiert" : (offline && pvState === "loading") ? "Lädt …" : "„" + (S.wakeWord || "Kira") + "“" + (offline && pvState !== "error" ? " ⚡" : "");
  b.classList.toggle("hearing", !!wakeRec || !!(pv && pv.subscribed));
  b.title = S.wakeEnabled ? (wakeFatal ? "Aktivierungswort: Mikrofon blockiert" : "Aktivierungswort aktiv – tippen zum Ausschalten") : "Aktivierungswort aus – tippen zum Einschalten";
}
setInterval(() => { if (!wakeRec || (pvWanted() && !recipeIsOpen())) wakeStart(); }, 1000);
document.addEventListener("visibilitychange", () => { if (document.hidden) wakePause(); });

function onWakeInterim(t) {
  if (wakeCapture) { setPartial((wakeCapture.parts.join(" ") + " " + t).trim()); return; }
  if (t.trim().split(/\s+/).some(isWakeWord)) { setPartial("👂 …"); }
}
function onWakeFinal(t) {
  if (wakeCapture) { wakeCapture.parts.push(t.trim()); armCapture(1300); setPartial(wakeCapture.parts.join(" ")); return; }

  // Im Koch-Modus: kurze Befehle ohne Aktivierungswort
  if (recipeIsOpen() && t.trim().split(/\s+/).length <= 5 && recipeCommand(t)) { activity(); return; }

  const words = t.trim().split(/\s+/);
  const idx = words.findIndex(isWakeWord);
  if (idx < 0) return;
  activity(); dashClose();
  vidMarkTurn(Date.now() - Math.min(6000, 1200 + 380 * words.length));
  let rest = words.slice(idx + 1).join(" ").replace(/^[,.!?\s]+/, "");
  if (!rest && idx >= 2) rest = words.slice(0, idx).join(" ").replace(/^(hey|hallo|ok|okay)\s+/i, "");   // „Guten Morgen, Kira“
  wakeCapture = { parts: rest ? [rest] : [], timer: null }; updateMic();
  if (rest && rest.split(/\s+/).length >= 2) { armCapture(1300); setPartial(rest); }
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
function reportCloudError(e) {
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
  const useCloud = S.ttsProvider !== "device" && cloudReady();
  let chain = Promise.resolve(), any = false;
  function begin() { if (!any) { any = true; wakePause(); speaking = true; updateMic(); radioDuck("speak", true); } }
  return {
    push(text) {
      if (!on || my !== speakToken) return;
      const clean = cleanForSpeech(text); if (!clean) return;
      begin();
      if (useCloud) {
        const audio = cloudFetchCached(clean).catch(e => ({ err: e }));     // sofort laden, der Reihe nach abspielen
        chain = chain.then(async () => {
          if (my !== speakToken) return;
          const a = await audio;
          if (a && a.err) { reportCloudError(a.err); await deviceSpeak(clean, my); }
          else await playBlob(a, my);
        });
      } else {
        chain = chain.then(() => my === speakToken ? deviceSpeak(clean, my) : null);
      }
    },
    async end() {
      try { await chain; } catch (e) {}
      if (my === speakToken && any) { speaking = false; updateMic(); radioDuck("speak", false); setTimeout(wakeStart, 250); }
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
      u.lang = v ? v.lang : S.lang;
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
    if (model.startsWith("gpt")) body.instructions = "Sprich warm, freundlich und natürlich, in ruhigem Tempo, wie eine hilfsbereite Mitbewohnerin in der Küche.";
    if (rateFactor !== 1) body.speed = rateFactor;
    url = "https://api.openai.com/v1/audio/speech";
    opts = { method: "POST", headers: { "Authorization": "Bearer " + S.openaiKey, "Content-Type": "application/json" }, body: JSON.stringify(body) };
  } else {
    url = "https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(elevenVoiceId(S.elevenVoice)) + "?output_format=mp3_44100_128";
    const body = { text: text.slice(0, 4000) };
    if ((S.elevenModel || "").trim()) body.model_id = S.elevenModel.trim();
    opts = { method: "POST", headers: { "xi-api-key": (S.elevenKey || "").trim(), "Content-Type": "application/json", "Accept": "audio/mpeg" }, body: JSON.stringify(body) };
  }
  let r = await fetch(url, opts);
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
    await a.play();
    await new Promise(res => { a.onended = res; a.onerror = res; a.onpause = res; });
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
