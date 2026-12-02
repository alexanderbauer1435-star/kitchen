"use strict";
/* ============================================================
   KIRA – Stimmerkennung: Wer spricht gerade?

   Ablauf:
   - Ein Ringpuffer hält die letzten Sekunden Mikrofon-Audio (16 kHz).
     Quelle: das Offline-Aktivierungswort (Picovoice) oder ein eigener
     Mikrofon-Abgriff parallel zur Google-Spracherkennung.
   - Aus der Sprache werden Klangmerkmale berechnet (MFCC-Mittel/Streuung
     und Stimmhöhe) und mit den angelernten Stimmproben verglichen.
   - Ist die Zuordnung sicher, gilt das Profil der Person. Sonst bleibt das
     Familienprofil aktiv und Claude fragt nur nach, wenn es darauf ankommt.
   Alles läuft am Gerät – es werden keine Stimmen hochgeladen.
   ============================================================ */

const VID_SR = 16000, VID_RING_SEC = 12;
const vidRing = new Float32Array(VID_SR * VID_RING_SEC);
let vidPos = 0, vidFilled = 0, vidLastFrameTs = 0;

function vidPush(frame) {
  const isInt = frame instanceof Int16Array, L = vidRing.length;
  for (let i = 0; i < frame.length; i++) { vidRing[vidPos] = isInt ? frame[i] / 32768 : frame[i]; vidPos = (vidPos + 1) % L; }
  vidFilled = Math.min(L, vidFilled + frame.length); vidLastFrameTs = Date.now();
}
/* Audio ab Zeitpunkt ts (ms) bis zum letzten empfangenen Block */
function vidSince(ts, maxSec) {
  const L = vidRing.length;
  const sec = Math.max(0, Math.min(maxSec || 8, (vidLastFrameTs - ts) / 1000));
  const n = Math.min(vidFilled, Math.round(sec * VID_SR));
  const out = new Float32Array(n), start = (vidPos - n + L) % L;
  for (let i = 0; i < n; i++) out[i] = vidRing[(start + i) % L];
  return out;
}

/* ---------------- Eigener Mikrofon-Abgriff ---------------- */
let vidTap = null, vidTapStarting = false;
function vidTapWanted() {
  // Android teilt das Mikrofon nicht zwischen zwei Aufnahmen – dort nur über das Offline-Aktivierungswort
  return !IS_ANDROID && S.voiceId && S.voiceTap && !S.voiceTapBroken && S.deviceRole !== "phone" && members().some(m => vidSamples(m).length) &&
         !(typeof pvActive === "function" && pvActive()) && !document.hidden;
}
async function vidTapStart() {
  if (vidTap || vidTapStarting || !vidTapWanted()) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  vidTapStarting = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    let ctx;
    try { ctx = new AudioContext({ sampleRate: VID_SR }); } catch (e) { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    const src = ctx.createMediaStreamSource(stream), node = ctx.createScriptProcessor(2048, 1, 1);
    const ratio = ctx.sampleRate / VID_SR;
    node.onaudioprocess = e => { const d = e.inputBuffer.getChannelData(0); vidPush(ratio === 1 ? d : vidResample(d, ratio)); };
    src.connect(node); node.connect(ctx.destination);
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    vidTap = { ctx, stream, node, src, started: Date.now() };
  } catch (e) { console.warn("Stimm-Abgriff:", e.message); }
  vidTapStarting = false;
}
function vidTapStop() {
  const t = vidTap; vidTap = null; if (!t) return;
  try { t.node.disconnect(); t.src.disconnect(); } catch (e) {}
  t.stream.getTracks().forEach(tr => tr.stop());
  t.ctx.close().catch(() => {});
}
function vidResample(d, ratio) {
  const n = Math.floor(d.length / ratio), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio), b = Math.min(d.length, Math.floor((i + 1) * ratio));
    let s = 0; for (let j = a; j < b; j++) s += d[j]; out[i] = s / Math.max(1, b - a);
  }
  return out;
}
/* Verträgt sich der Abgriff nicht mit der Google-Erkennung (manche Android-Geräte),
   wird er automatisch abgeschaltet – dann zählt nur das Offline-Aktivierungswort. */
let vidTapErrs = 0;
function vidTapConflict(err) {
  if (!vidTap || !err || err === "no-speech" || err === "aborted") { if (!err) vidTapErrs = 0; return false; }
  if (err !== "audio-capture" && ++vidTapErrs < 2) return false;   // wiederholte Fehler nur, solange der Abgriff läuft
  vidTapErrs = 0;
  S.voiceTapBroken = true; saveS(); vidTapStop();
  addSystem("🎙️ Die Stimmerkennung kann das Mikrofon auf diesem Gerät nicht mit der Google-Spracherkennung teilen. Für die Stimmerkennung bitte das Offline-Aktivierungswort (Picovoice) in den Einstellungen verwenden – bis dahin frage ich nach, wenn es wichtig ist.");
  return true;
}
setInterval(() => { if (vidTapWanted()) vidTapStart(); else if (vidTap) vidTapStop(); }, 3000);
document.addEventListener("visibilitychange", () => { if (document.hidden) vidTapStop(); });
document.addEventListener("pointerdown", () => { if (vidTap && vidTap.ctx.state === "suspended") vidTap.ctx.resume().catch(() => {}); }, { capture: true });

/* ---------------- Merkmale (MFCC + Stimmhöhe) ---------------- */
const VF = (() => {
  const N = 512, WIN = 400, HOP = 160, MELS = 26, CEPS = 13;
  const hamming = new Float32Array(WIN);
  for (let i = 0; i < WIN; i++) hamming[i] = 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (WIN - 1));
  const mel = f => 2595 * Math.log10(1 + f / 700), imel = m => 700 * (Math.pow(10, m / 2595) - 1);
  const lo = mel(90), hi = mel(7600), pts = [];
  for (let i = 0; i < MELS + 2; i++) pts.push(Math.floor((N + 1) * imel(lo + (hi - lo) * i / (MELS + 1)) / VID_SR));
  const fb = [];
  for (let m = 1; m <= MELS; m++) {
    const w = new Float32Array(N / 2 + 1);
    for (let k = pts[m - 1]; k < pts[m]; k++) w[k] = (k - pts[m - 1]) / Math.max(1, pts[m] - pts[m - 1]);
    for (let k = pts[m]; k < pts[m + 1]; k++) w[k] = (pts[m + 1] - k) / Math.max(1, pts[m + 1] - pts[m]);
    fb.push(w);
  }
  const dct = [];
  for (let c = 0; c < CEPS; c++) { const r = new Float32Array(MELS); for (let m = 0; m < MELS; m++) r[m] = Math.cos(Math.PI * c * (m + 0.5) / MELS); dct.push(r); }
  // FFT (radix 2)
  const rev = new Uint16Array(N), cosT = new Float32Array(N / 2), sinT = new Float32Array(N / 2);
  for (let i = 0, bits = Math.log2(N); i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  for (let i = 0; i < N / 2; i++) { cosT[i] = Math.cos(2 * Math.PI * i / N); sinT[i] = -Math.sin(2 * Math.PI * i / N); }
  function power(frame, re, im, out) {
    for (let i = 0; i < N; i++) { re[rev[i]] = i < frame.length ? frame[i] : 0; im[rev[i]] = 0; }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let i = 0; i < N; i += size) for (let j = 0; j < half; j++) {
        const k = j * step, a = i + j, b = a + half;
        const tr = re[b] * cosT[k] - im[b] * sinT[k], ti = re[b] * sinT[k] + im[b] * cosT[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let k = 0; k <= N / 2; k++) out[k] = re[k] * re[k] + im[k] * im[k];
  }
  return { N, WIN, HOP, MELS, CEPS, hamming, fb, dct, power };
})();

/* Liefert { v: Merkmalsvektor, f0: Stimmhöhe in Hz, sec: Sprechdauer } oder null */
function vidFeatures(x) {
  const { N, WIN, HOP, MELS, CEPS, hamming, fb, dct, power } = VF;
  if (!x || x.length < WIN * 4) return null;
  const nF = Math.floor((x.length - WIN) / HOP) + 1;
  const db = new Float32Array(nF);
  for (let f = 0; f < nF; f++) { let e = 0; for (let i = 0; i < WIN; i++) { const s = x[f * HOP + i]; e += s * s; } db[f] = 10 * Math.log10(e / WIN + 1e-10); }
  const sorted = Array.from(db).sort((a, b) => a - b);
  const peak = sorted[Math.floor(sorted.length * 0.97)], floor = sorted[Math.floor(sorted.length * 0.15)];
  const thr = Math.max(peak - 22, floor + 6, -58);
  const frame = new Float32Array(WIN), re = new Float32Array(N), im = new Float32Array(N), pw = new Float32Array(N / 2 + 1);
  const ceps = [], f0s = [];
  for (let f = 0; f < nF; f++) {
    if (db[f] < thr) continue;
    const o = f * HOP;
    for (let i = 0; i < WIN; i++) frame[i] = (x[o + i] - 0.97 * (o + i > 0 ? x[o + i - 1] : 0)) * hamming[i];
    power(frame, re, im, pw);
    const lm = new Float32Array(MELS);
    for (let m = 0; m < MELS; m++) { let s = 0; const w = fb[m]; for (let k = 0; k < w.length; k++) if (w[k]) s += w[k] * pw[k]; lm[m] = Math.log(s + 1e-9); }
    const c = new Float32Array(CEPS - 1);
    for (let k = 1; k < CEPS; k++) { let s = 0; const r = dct[k]; for (let m = 0; m < MELS; m++) s += r[m] * lm[m]; c[k - 1] = s; }
    ceps.push(c);
    const p = vidPitch(x, o, WIN); if (p) f0s.push(p);
  }
  if (ceps.length < 30) return null;
  const D = CEPS - 1, mean = new Array(D).fill(0), sd = new Array(D).fill(0);
  for (const c of ceps) for (let k = 0; k < D; k++) mean[k] += c[k] / ceps.length;
  for (const c of ceps) for (let k = 0; k < D; k++) sd[k] += (c[k] - mean[k]) ** 2 / ceps.length;
  for (let k = 0; k < D; k++) sd[k] = Math.sqrt(sd[k]);
  f0s.sort((a, b) => a - b);
  const f0 = f0s.length >= 8 ? f0s[Math.floor(f0s.length / 2)] : 0;
  return { v: mean.concat(sd).map(n => Math.round(n * 1000) / 1000), f0: Math.round(f0), sec: Math.round(ceps.length * HOP / VID_SR * 10) / 10 };
}
/* Stimmhöhe per normierter Autokorrelation (70–500 Hz) */
function vidPitch(x, o, len) {
  const minLag = Math.floor(VID_SR / 500), maxLag = Math.floor(VID_SR / 70);
  if (o + len + maxLag > x.length) return 0;
  let e0 = 0;
  for (let i = 0; i < len; i += 2) e0 += x[o + i] * x[o + i];
  if (e0 < 1e-7) return 0;
  const rs = new Float32Array(maxLag + 1);
  let best = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0, e1 = 0;
    for (let i = 0; i < len; i += 2) { s += x[o + i] * x[o + i + lag]; e1 += x[o + i + lag] * x[o + i + lag]; }
    rs[lag] = s / Math.sqrt(e0 * e1 + 1e-12);
    if (rs[lag] > best) best = rs[lag];
  }
  if (best < 0.5) return 0;
  // kleinste Verzögerung nahe am Maximum (vermeidet Oktavfehler)
  for (let lag = minLag + 1; lag < maxLag; lag++) {
    if (rs[lag] >= 0.88 * best && rs[lag] >= rs[lag - 1] && rs[lag] >= rs[lag + 1]) return VID_SR / lag;
  }
  return 0;
}

/* ---------------- Vergleich ---------------- */
function vidSamples(m) { return (m && m.voice && Array.isArray(m.voice.s)) ? m.voice.s : []; }
function vidDist(a, b, scale) {
  let d = 0;
  for (let k = 0; k < a.v.length; k++) { const z = (a.v[k] - b.v[k]) / scale[k]; d += z * z; }
  d /= a.v.length;
  if (a.f0 && b.f0) { const p = Math.log2(a.f0 / b.f0) / 0.18; d += 0.5 * p * p; }   // Stimmhöhe zählt mit
  return Math.sqrt(d);
}
/* Ergebnis: { id, conf, ranked:[{id,p}], unknown } – conf = Sicherheit 0…1 */
function vidIdentify(feat) {
  const ms = members().filter(m => vidSamples(m).length);
  if (!feat || !ms.length) return null;
  const all = ms.flatMap(m => vidSamples(m));
  const D = feat.v.length, scale = new Array(D).fill(0), mu = new Array(D).fill(0);
  for (const s of all) for (let k = 0; k < D; k++) mu[k] += s.v[k] / all.length;
  for (const s of all) for (let k = 0; k < D; k++) scale[k] += (s.v[k] - mu[k]) ** 2 / all.length;
  for (let k = 0; k < D; k++) scale[k] = Math.max(Math.sqrt(scale[k]), k < D / 2 ? 0.6 : 0.25);
  // typischer Abstand innerhalb derselben Person (Kalibrierung)
  const intra = [];
  for (const m of ms) { const ss = vidSamples(m); for (let i = 0; i < ss.length; i++) for (let j = i + 1; j < ss.length; j++) intra.push(vidDist(ss[i], ss[j], scale)); }
  intra.sort((a, b) => a - b);
  const typical = Math.max(0.35, intra.length ? intra[Math.floor(intra.length * 0.6)] : 0.8);
  const scores = ms.map(m => {
    const d = vidSamples(m).map(s => vidDist(feat, s, scale)).sort((a, b) => a - b);
    const k = Math.min(3, d.length), dd = d.slice(0, k).reduce((a, b) => a + b, 0) / k;
    return { id: m.id, r: dd / typical };
  }).sort((a, b) => a.r - b.r);
  const w = scores.map(s => Math.exp(-2.5 * s.r * s.r));
  const sum = w.reduce((a, b) => a + b, 0) || 1;
  const ranked = scores.map((s, i) => ({ id: s.id, p: w[i] / sum, r: s.r }));
  const unknown = scores[0].r > 2.6;                  // klingt nach niemandem aus der Familie (Gast?)
  let conf = ranked[0].p;
  if (ms.length === 1) conf = Math.max(0, Math.min(1, 1.25 - scores[0].r / 2.2));   // nur eine Person angelernt
  if (unknown) conf = Math.min(conf, 0.3);
  return { id: ranked[0].id, conf, ranked, unknown, f0: feat.f0 };
}

/* ---------------- Wer spricht gerade? ---------------- */
// source: voice | screen | claim | phone
let speaker = { id: null, conf: 0, ts: 0, source: "", ranked: [], feat: null };
let vidTurnTs = 0, vidLastFeat = null, vidLastResult = null;
const SPEAKER_HOLD_MS = 4 * 60000;

function speakerId() {
  if (typeof hubRemoteMember !== "undefined" && hubRemoteMember) return hubRemoteMember;
  if (S.deviceRole === "phone" && S.deviceMember && memberById(S.deviceMember)) return S.deviceMember;
  if (!speaker.id || Date.now() - speaker.ts > SPEAKER_HOLD_MS) return null;
  if (speaker.source === "voice" && speaker.conf < S.voiceTrust) return null;
  return speaker.id;
}
function speakerInfo() {
  if (typeof hubRemoteMember !== "undefined" && hubRemoteMember) { const m = memberById(hubRemoteMember); if (m) return { known: true, id: m.id, text: m.name + (m.kid ? " (Kind)" : "") + " (am Handy)" }; }
  if (S.deviceRole === "phone" && S.deviceMember) { const m = memberById(S.deviceMember); if (m) return { known: true, id: m.id, text: m.name + " (eigenes Handy)" }; }
  const fresh = Date.now() - speaker.ts < SPEAKER_HOLD_MS;
  const sid = speakerId();
  if (sid) {
    const m = memberById(sid), how = { voice: "an der Stimme erkannt, " + Math.round(speaker.conf * 100) + " %", screen: "am Bildschirm gewählt", claim: "hat sich vorgestellt" }[speaker.source] || "";
    return { known: true, id: sid, text: m.name + (m.kid ? " (Kind)" : "") + (how ? " – " + how : "") };
  }
  if (fresh && speaker.ranked && speaker.ranked.length && speaker.source === "voice") {
    const cand = speaker.ranked.slice(0, 2).filter(r => r.p > 0.15).map(r => { const m = memberById(r.id); return m ? m.name + (m.kid ? " (Kind)" : "") + " " + Math.round(r.p * 100) + " %" : null; }).filter(Boolean);
    return { known: false, kidLikely: vidKidLikely(), text: "unklar" + (cand.length ? " – vielleicht " + cand.join(" oder ") : "") };
  }
  return { known: false, kidLikely: false, text: members().some(m => vidSamples(m).length) ? "nicht erkannt" : "" };
}
/* Könnte gerade ein Kind sprechen? (nur bei unsicherer Erkennung relevant) */
function vidKidLikely() {
  if (Date.now() - speaker.ts > SPEAKER_HOLD_MS || speaker.source !== "voice" || !speaker.ranked) return false;
  const pk = speaker.ranked.filter(r => { const m = memberById(r.id); return m && m.kid; }).reduce((a, r) => a + r.p, 0);
  return pk >= 0.3;
}
function setSpeaker(id, source, conf, ranked) {
  const prev = profile();
  speaker = { id, conf: conf == null ? 1 : conf, ts: Date.now(), source, ranked: ranked || [] };
  onProfileMaybeChanged(prev);
}
function clearSpeaker() { const prev = profile(); speaker = { id: null, conf: 0, ts: 0, source: "", ranked: [] }; onProfileMaybeChanged(prev); }
function onProfileMaybeChanged(prev) {
  const now = profile();
  if (prev && now && prev.id !== now.id) {
    if (!!prev.kid !== !!now.kid) { turns = []; if (typeof kidMode !== "undefined") kidMode = null; }   // Kinder- und Erwachsenen-Gespräche nicht mischen
    renderQuick(); fillModelSelects(); renderUsage();
  }
  renderProfileBtn();
}

/* Beginn einer gesprochenen Eingabe merken (für den Audio-Ausschnitt) */
function vidMarkTurn(ts) { vidTurnTs = ts || Date.now(); }
/* Am Ende einer gesprochenen Eingabe: Sprecher bestimmen */
function vidIdentifyTurn() {
  vidLastFeat = null; vidLastResult = null;
  if (!S.voiceId || S.deviceRole === "phone" || !members().some(m => vidSamples(m).length)) return null;
  if (!vidTurnTs || Date.now() - vidLastFrameTs > 20000 || vidLastFrameTs < vidTurnTs) return null;
  const feat = vidFeatures(vidSince(vidTurnTs - 400, 8));
  vidTurnTs = 0;
  if (!feat) return null;
  vidLastFeat = feat;
  const res = vidIdentify(feat); vidLastResult = res;
  if (!res) return null;
  // Am Bildschirm gewählt oder vorgestellt: nur überschreiben, wenn die Stimme klar jemand anderen sagt
  const manual = speaker.id && (speaker.source === "screen" || speaker.source === "claim") && Date.now() - speaker.ts < SPEAKER_HOLD_MS;
  if (manual && !(res.id !== speaker.id && res.conf >= 0.85)) { speaker.ts = Date.now(); if (res.id === speaker.id && res.conf > 0.6) vidLearn(speaker.id, feat); return res; }
  setSpeaker(res.id, "voice", res.conf, res.ranked);
  if (res.conf >= 0.9 && !res.unknown) vidLearn(res.id, feat, true);   // lernt mit der Zeit dazu
  return res;
}
/* Stimmprobe zu einer Person hinzufügen (max. 24, älteste automatische zuerst raus) */
function vidLearn(id, feat, auto) {
  const m = memberById(id); if (!m || !feat) return;
  m.voice = m.voice || { s: [] };
  m.voice.s.push({ v: feat.v, f0: feat.f0, a: auto ? 1 : 0, t: Date.now() });
  while (m.voice.s.length > 24) { const i = m.voice.s.findIndex(s => s.a); m.voice.s.splice(i >= 0 ? i : 0, 1); }
  saveS();
}

/* Eingabe per Stimme: erst Sprecher bestimmen, dann wie gewohnt verarbeiten */
function routeVoice(text) { voiceTurnAt = Date.now(); try { vidIdentifyTurn(); } catch (e) { console.warn(e); } routeInput(text); }

/* „Ich bin Lena“, „Hier ist Papa“, „Hier spricht Mama“ */
function findMemberByName(name) {
  const n = norm(name).replace(/^(die|der|das)\s+/, "");
  if (!n) return null;
  return members().find(m => [m.name].concat(String(m.aliases || "").split(",")).map(x => norm(x)).filter(Boolean).some(x => x === n || x.split(" ")[0] === n)) || null;
}
/* Prüft eine Selbstauskunft gegen die Stimme: Ein Kind kann sich nicht als Erwachsener ausgeben */
function speakerClaimAllowed(m) {
  if (!m) return { ok: false, why: "Diese Person kenne ich nicht." };
  if (baseProfile().kid && !m.kid) return { ok: false, why: "Die Kinder-Sperre ist aktiv – zum Wechseln bitte die Eltern-PIN am Bildschirm." };
  const r = vidLastResult || (Date.now() - speaker.ts < 60000 && speaker.source === "voice" ? { ranked: speaker.ranked } : null);
  if (r && r.ranked && r.ranked.length && !m.kid) {
    const top = r.ranked[0], tm = memberById(top.id);
    const pm = (r.ranked.find(x => x.id === m.id) || { p: 0 }).p;
    if (tm && tm.kid && top.p >= 0.7 && pm < 0.15) return { ok: false, why: "Die Stimme klingt nach " + tm.name + ". Zum Wechseln bitte oben auf den Namen tippen (Eltern-PIN)." };
  }
  return { ok: true };
}
function claimSpeaker(m) {
  const chk = speakerClaimAllowed(m);
  if (!chk.ok) return chk;
  const r = vidLastResult;
  if (vidLastFeat && (!r || (r.ranked.find(x => x.id === m.id) || { p: 0 }).p >= 0.1 || !vidSamples(m).length)) vidLearn(m.id, vidLastFeat);
  setSpeaker(m.id, "claim", 1);
  return { ok: true };
}
/* Lokal (ohne KI): gibt true zurück, wenn die Eingabe nur eine Vorstellung war; sonst den Rest-Text */
function vidHandleIntro(text) {
  const mm = String(text).trim().match(/^(?:hallo[, ]+|hi[, ]+|hey[, ]+)?(?:ich bin(?: es)?|hier ist|hier spricht|da ist|it'?s|i am|this is)\s+(?:die |der |das )?([a-zäöüß]+)\b[,.!]?\s*(.*)$/i);
  if (!mm || !members().length) return null;
  const m = findMemberByName(mm[1]);
  if (!m) return null;
  const res = claimSpeaker(m);
  const rest = mm[2].trim();
  if (!res.ok) { newGroup(); add("user", text); add("assistant", res.why); speak(res.why); return { handled: true }; }
  if (!rest) { newGroup(); add("user", text); const t = "Hallo " + m.name + "!"; add("assistant", t); speak(t); return { handled: true }; }
  return { handled: false, rest };
}

/* ---------------- Kopfzeile: Wer spricht? ---------------- */
function renderProfileBtn() {
  const b = $("profileBtn"); if (!b) return;
  const base = baseProfile(), p = profile(), info = speakerInfo();
  let txt;
  if (base.kid) txt = base.emoji + " " + base.name + " 🔒";
  else if (info.known) txt = p.emoji + " " + p.name + (speaker.source === "voice" && S.deviceRole !== "phone" ? " 🎙️" : "");
  else if (info.text.startsWith("unklar")) txt = "❔ Wer spricht?";
  else txt = p.emoji + " " + p.name;
  b.textContent = txt + " ▾";
  b.classList.toggle("unsure", !base.kid && !info.known && info.text.startsWith("unklar"));
}
function openSpeakerMenu() {
  const m = $("profileMenu"); m.innerHTML = "";
  const base = baseProfile(), info = speakerInfo();
  m.appendChild(el("div", "pm-head", base.kid ? "Kinder-Sperre aktiv" : "Gerade: " + (info.known ? info.text : (info.text || "niemand erkannt"))));
  const item = (label, active, fn) => { const b = el("button", active ? "active" : "", label); b.addEventListener("click", () => { m.classList.remove("open"); fn(); }); m.appendChild(b); };
  members().forEach(p => item(p.emoji + "  Ich bin " + p.name + (p.kid ? "  · Kind" : ""), speakerId() === p.id, () => chooseSpeaker(p.id)));
  S.profiles.filter(p => p.household).forEach(p => item(p.emoji + "  " + p.name + " (gemeinsam)", !speakerId() && !base.kid, () => chooseSpeaker(null)));
  if (!base.kid) {
    const kp = S.profiles.find(p => p.kid);
    if (kp) item("🔒  Kinder-Sperre einschalten", false, () => lockKids(kp.id));
  } else item("🔓  Kinder-Sperre beenden (PIN)", false, () => unlockKids());
  const r = $("profileBtn").getBoundingClientRect();
  m.style.left = Math.min(r.left, window.innerWidth - 260) + "px"; m.style.top = (r.bottom + 6) + "px";
  m.classList.add("open");
}
async function chooseSpeaker(id) {
  if (baseProfile().kid) { if (!(await requirePin("Zum Verlassen der Kinder-Sperre bitte die Eltern-PIN eingeben."))) return; S.activeProfile = (S.profiles.find(p => p.household) || S.profiles[0]).id; saveS(); }
  const target = id ? memberById(id) : null, cur = profile();
  if (cur.kid && target && !target.kid && speaker.id === cur.id && !(await requirePin("Wechsel vom Kinderprofil – bitte die Eltern-PIN eingeben."))) return;
  if (!id) { clearSpeaker(); setStatus("Gemeinsames Profil"); applyAll(); return; }
  // Hat die Stimme gerade jemand anderen vermutet? Dann lernen wir aus der Korrektur.
  if (vidLastFeat && vidLastResult && vidLastResult.id !== id) vidLearn(id, vidLastFeat);
  setSpeaker(id, "screen", 1);
  addSystem(target.emoji + " " + target.name + " spricht" + (target.budget > 0 ? " · Budget $" + Number(target.budget).toFixed(2) + "/Monat" : ""));
  applyAll();
}
async function lockKids(kidId) {
  S.activeProfile = kidId; saveS(); clearSpeaker(); turns = []; kidMode = null;
  applyAll(); showHome(); addSystem("🔒 Kinder-Sperre aktiv – zum Beenden die Eltern-PIN.");
}
async function unlockKids() {
  if (!(await requirePin("Zum Verlassen der Kinder-Sperre bitte die Eltern-PIN eingeben."))) return;
  S.activeProfile = (S.profiles.find(p => p.household) || S.profiles.find(p => !p.kid) || S.profiles[0]).id; saveS();
  turns = []; kidMode = null; applyAll(); showHome(); addSystem("🔓 Kinder-Sperre beendet.");
}

/* ---------------- Stimme anlernen ---------------- */
const ENROLL_PHRASES = [
  "Hey Kira",
  "Hey Kira, wie wird das Wetter morgen?",
  "Hey Kira",
  "Hey Kira, setz Milch auf die Einkaufsliste.",
  "Hey Kira, stell einen Timer auf zehn Minuten.",
  "Hey Kira"
];
async function vidRecord(ms, onLevel) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  let ctx; try { ctx = new AudioContext({ sampleRate: VID_SR }); } catch (e) { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
  if (ctx.state === "suspended") await ctx.resume().catch(() => {});
  const src = ctx.createMediaStreamSource(stream), node = ctx.createScriptProcessor(2048, 1, 1);
  const ratio = ctx.sampleRate / VID_SR, chunks = [];
  node.onaudioprocess = e => {
    const d = e.inputBuffer.getChannelData(0); chunks.push(ratio === 1 ? new Float32Array(d) : vidResample(d, ratio));
    if (onLevel) { let m = 0; for (let i = 0; i < d.length; i += 8) m = Math.max(m, Math.abs(d[i])); onLevel(m); }
  };
  src.connect(node); node.connect(ctx.destination);
  await sleep(ms);
  try { node.disconnect(); src.disconnect(); } catch (e) {}
  stream.getTracks().forEach(t => t.stop()); ctx.close().catch(() => {});
  const n = chunks.reduce((a, c) => a + c.length, 0), out = new Float32Array(n);
  let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}
let enrolling = false;
async function enrollVoice(member, onDone) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { infoDialog("Nicht möglich", ["Dieser Browser erlaubt keinen Mikrofon-Zugriff (nur über https)."]); return; }
  enrolling = true; wakePause(); if (typeof pvPause === "function") await pvPause(); vidTapStop();
  const box = el("div", "enroll");
  const phrase = el("div", "enroll-phrase", ""), meter = el("div", "enroll-meter"), bar = el("span"), info = el("p", "note", "");
  meter.appendChild(bar);
  box.append(el("p", "note", "Sprich die Sätze in normaler Lautstärke aus etwa einem Meter Abstand – so wie du später mit KIRA redest."), phrase, meter, info);
  let stop = false, got = 0;
  const run = async () => {
    for (let i = 0; i < ENROLL_PHRASES.length && !stop; i++) {
      phrase.textContent = "„" + ENROLL_PHRASES[i] + "“";
      info.textContent = "Probe " + (i + 1) + " von " + ENROLL_PHRASES.length + " – jetzt sprechen …";
      tone(880, 0.08, 0.2);
      let clip;
      try { clip = await vidRecord(ENROLL_PHRASES[i].length > 12 ? 3400 : 2200, l => { bar.style.width = Math.min(100, l * 160) + "%"; }); }
      catch (e) { info.textContent = "Mikrofon nicht verfügbar: " + e.message; stop = true; break; }
      bar.style.width = "0%";
      const f = vidFeatures(clip);
      if (!f) { info.textContent = "Zu leise oder zu kurz – bitte nochmal."; await sleep(1100); i--; if (++got > 20) break; continue; }
      vidLearn(member.id, f);
      await sleep(350);
    }
    if (!stop) { phrase.textContent = "✅ Fertig!"; info.textContent = member.name + ": " + vidSamples(member).length + " Stimmproben gespeichert."; }
  };
  const p = dialog("🎙️ Stimme von " + member.name + " anlernen", [box], [{ label: "Fertig", value: true, primary: true }]);
  run().finally(() => {});
  await p; stop = true; enrolling = false;
  if (onDone) onDone();
  setTimeout(wakeStart, 500);
}
/* Test: einmal sprechen, KIRA sagt, wen sie erkennt */
async function testVoiceId() {
  if (!members().some(m => vidSamples(m).length)) { infoDialog("Noch keine Stimmen", ["Lerne zuerst bei den Familienmitgliedern die Stimme an."]); return; }
  enrolling = true; wakePause(); if (typeof pvPause === "function") await pvPause(); vidTapStop();
  const out = el("p", "note", "Sag jetzt etwas, z. B. „Hey Kira, wie spät ist es?“ …");
  const p = dialog("🎙️ Wer spricht?", [out], [{ label: "Schließen", value: true, primary: true }]);
  try {
    const clip = await vidRecord(3200);
    const f = vidFeatures(clip), r = vidIdentify(f);
    if (!r) out.textContent = "Zu leise – bitte nochmal versuchen.";
    else {
      out.textContent = r.ranked.map(x => (memberById(x.id) || {}).name + ": " + Math.round(x.p * 100) + " %").join(" · ") + (f.f0 ? " · Stimmhöhe " + f.f0 + " Hz" : "") +
        (r.unknown ? " · klingt nach niemandem aus der Familie" : r.conf >= S.voiceTrust ? " → sicher: " + memberById(r.id).name : " → nicht sicher genug, ich würde nachfragen");
    }
  } catch (e) { out.textContent = "Mikrofon nicht verfügbar: " + e.message; }
  await p; enrolling = false; setTimeout(wakeStart, 500);
}
