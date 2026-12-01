"use strict";
/* ============================================================
   KIRA – Radio (ORF-Sender + Suche über radio-browser.info)
   Wird automatisch leiser, während KIRA spricht oder zuhört.
   ============================================================ */

const ORF = "https://orf-live.ors-shoutcast.at/";
const RADIO_PRESETS = [
  { id: "oe3", name: "Ö3", url: ORF + "oe3-q2a", query: "Hitradio Ö3", aliases: ["o3", "oe3", "hitradio", "hitradio o3", "ostereich 3"] },
  { id: "fm4", name: "FM4", url: ORF + "fm4-q2a", query: "FM4", aliases: ["fm4", "fm 4", "fm vier", "effem vier"] },
  { id: "oe1", name: "Ö1", url: ORF + "oe1-q2a", query: "Ö1 ORF", aliases: ["o1", "oe1", "osterreich 1", "osterreich eins"] },
  { id: "wien", name: "Radio Wien", url: ORF + "wie-q2a", query: "Radio Wien ORF", aliases: ["radio wien", "wien"] },
  { id: "noe", name: "Radio NÖ", url: ORF + "noe-q2a", query: "Radio Niederösterreich", aliases: ["radio no", "radio noe", "niederosterreich", "radio niederosterreich"] },
  { id: "ktn", name: "Radio Kärnten", url: ORF + "ktn-q2a", query: "Radio Kärnten", aliases: ["radio karnten", "karnten"] },
  { id: "kronehit", name: "Kronehit", query: "Kronehit", aliases: ["kronehit", "krone hit", "krone"] },
  { id: "arabella", name: "Radio Arabella", query: "Radio Arabella", aliases: ["arabella", "radio arabella"] }
];
const RB_MIRRORS = ["https://de1.api.radio-browser.info", "https://at1.api.radio-browser.info", "https://nl1.api.radio-browser.info"];

const radioEl = new Audio();
radioEl.preload = "none";
let radioNow = null;           // { name, url, preset }
/* radioWanted = die Familie will Radio hören. Android unterbricht den Stream immer wieder
   (Spracherkennung, Vorlesen, Funkloch) – dann setzt KIRA selbst wieder fort. */
let radioWanted = false, radioRetry = 0, radioResumeTimer = null, radioLastProgress = 0;
const duckReasons = new Set();

function radioIsOn() { return !!radioNow && !radioEl.paused; }
function radioApplyVolume() {
  const v = Math.max(0, Math.min(1, Number(S.radioVolume) || 0.6));
  radioEl.volume = duckReasons.has("listen") ? v * 0.05 : duckReasons.size ? v * 0.2 : v;
}
function radioDuck(reason, on) {
  if (typeof videoDuck === "function") videoDuck(reason, on);
  on ? duckReasons.add(reason) : duckReasons.delete(reason); radioApplyVolume();
  if (!on && radioWanted && radioEl.paused) radioResumeSoon(400);   // Android hat das Radio fürs Zuhören/Sprechen angehalten
}

function findPreset(q) {
  const n = norm(q || "").replace(/^(radio|sender) /, "radio ").trim();
  if (!n) return null;
  return RADIO_PRESETS.find(p => norm(p.name) === n || p.aliases.some(a => a === n || n === "radio " + a)) ||
         RADIO_PRESETS.find(p => p.aliases.some(a => a.length > 3 && n.includes(a)));
}

/* Sender suchen: erst Name, dann Genre (Tag); nur https-Streams, HLS vermeiden */
async function radioSearch(q, limit) {
  const tries = [
    "/json/stations/search?name=" + encodeURIComponent(q) + "&hidebroken=true&order=clickcount&reverse=true&limit=20",
    "/json/stations/search?tag=" + encodeURIComponent(q.toLowerCase()) + "&hidebroken=true&order=clickcount&reverse=true&limit=20&countrycode=" + (S.country || "AT"),
    "/json/stations/search?tag=" + encodeURIComponent(q.toLowerCase()) + "&hidebroken=true&order=clickcount&reverse=true&limit=20"
  ];
  for (const path of tries) {
    for (const m of RB_MIRRORS) {
      try {
        const r = await fetch(m + path);
        if (!r.ok) continue;
        const list = (await r.json()).filter(s => /^https:/.test(s.url_resolved || "") && !/\.m3u8(\?|$)/i.test(s.url_resolved));
        if (list.length) return list.slice(0, limit || 8).map(s => ({ name: s.name.trim(), url: s.url_resolved, tags: s.tags, country: s.countrycode }));
        break;   // Server antwortet, nur ohne Treffer → nächste Suchart
      } catch (e) { /* nächster Spiegelserver */ }
    }
  }
  return [];
}

function playUrl(url) {
  return new Promise((res, rej) => {
    const ok = () => { cleanup(); res(); }, bad = () => { cleanup(); rej(new Error("Stream nicht erreichbar")); };
    const t = setTimeout(bad, 12000);
    function cleanup() { clearTimeout(t); radioEl.removeEventListener("playing", ok); radioEl.removeEventListener("error", bad); }
    radioEl.addEventListener("playing", ok); radioEl.addEventListener("error", bad);
    radioEl.src = url; radioApplyVolume(); radioLastProgress = Date.now();
    radioEl.play().catch(e => { cleanup(); rej(e); });
  });
}

/* Liefert { ok, name } oder { fehler } */
async function radioPlay(query) {
  unlockAudio();
  let q = (query || "").trim();
  if (!q || /^(radio|musik)$/i.test(q)) q = S.radioLast || "Ö3";
  const preset = findPreset(q);
  setRadioBar("⏳ " + (preset ? preset.name : "Suche „" + q + "“") + " …");
  const tryList = async list => {
    for (const c of list) {
      try {
        await playUrl(c.url);
        radioNow = { name: preset ? preset.name : c.name, url: c.url };
        radioWanted = true; radioRetry = 0;
        S.radioLast = radioNow.name; saveS();
        radioMediaSession(); renderRadio();
        if (IS_ANDROID && S.wakeEnabled && !pvWanted()) { renderWake(); setStatus("📻 " + radioNow.name + " läuft – „Hey Kira“ pausiert, damit das Radio nicht abbricht. Zum Sprechen auf 🎤 tippen."); }
        return true;
      } catch (e) { /* nächsten Kandidaten probieren */ }
    }
    return false;
  };
  if (preset && preset.url && await tryList([{ name: preset.name, url: preset.url }])) return { ok: true, sender: radioNow.name };
  if (await tryList(await radioSearch(preset ? preset.query : q, 4))) return { ok: true, sender: radioNow.name };
  radioNow = null; renderRadio();
  return { fehler: "Keinen funktionierenden Stream für „" + q + "“ gefunden." };
}
function radioStop() {
  radioWanted = false; clearTimeout(radioResumeTimer);
  radioEl.pause(); radioEl.removeAttribute("src"); radioEl.load(); radioNow = null; renderRadio();
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  setTimeout(wakeStart, 300);
}
function radioToggle() {
  if (!radioNow) return radioPlay("");
  if (radioEl.paused) { radioWanted = true; radioRetry = 0; radioEl.play().catch(() => radioResumeSoon(800)); }
  else { radioWanted = false; radioEl.pause(); setTimeout(wakeStart, 300); }
  renderRadio();
}

/* ---------------- Automatisch fortsetzen ---------------- */
function radioHold() { return listening || micPending; }          // während der Spracherkennung nicht dazwischenfunken
function radioResumeSoon(ms) { clearTimeout(radioResumeTimer); radioResumeTimer = setTimeout(radioResume, ms || 800); }
function radioResume() {
  if (!radioWanted || !radioNow) return;
  if (radioHold()) return radioResumeSoon(700);
  const stuck = !radioEl.paused && Date.now() - radioLastProgress > 9000;
  if (!radioEl.paused && !stuck) return;
  if (radioRetry >= 8) { radioWanted = false; renderRadio(); setRadioBar("📻 " + radioNow.name + " · Verbindung weg – ▶ tippen"); return; }
  radioRetry++;
  // Fehler, Stream-Ende oder hängt → neu verbinden; sonst (nur pausiert) einfach weiter
  if (radioEl.error || radioEl.ended || stuck || radioRetry > 2) { radioEl.src = radioNow.url; radioLastProgress = Date.now(); }
  radioApplyVolume();
  radioEl.play().then(() => renderRadio()).catch(() => radioResumeSoon(Math.min(15000, 1500 * radioRetry)));
}
radioEl.addEventListener("timeupdate", () => { radioLastProgress = Date.now(); if (radioRetry && radioEl.currentTime > 2) radioRetry = 0; });
radioEl.addEventListener("pause", () => { if (radioWanted) radioResumeSoon(900); });
["error", "ended", "stalled"].forEach(ev => radioEl.addEventListener(ev, () => { if (radioWanted) radioResumeSoon(1500); }));
setInterval(() => { if (radioWanted && radioNow && !radioHold() && (radioEl.paused || Date.now() - radioLastProgress > 10000)) radioResume(); }, 4000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && radioWanted) radioResumeSoon(300); });

/* Sperrbildschirm/Benachrichtigung: Pause dort ist eine echte Pause */
function radioMediaSession() {
  if (!("mediaSession" in navigator) || !radioNow) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({ title: radioNow.name, artist: "KIRA Radio", artwork: [{ src: "icons/icon-192.png", sizes: "192x192", type: "image/png" }] });
    navigator.mediaSession.setActionHandler("play", () => { radioWanted = true; radioRetry = 0; radioEl.play().catch(() => {}); renderRadio(); });
    navigator.mediaSession.setActionHandler("pause", () => { radioWanted = false; radioEl.pause(); renderRadio(); });
    navigator.mediaSession.setActionHandler("stop", () => radioStop());
  } catch (e) {}
}
function radioVolume(delta, abs) {
  S.radioVolume = Math.max(0.05, Math.min(1, abs != null ? abs : (Number(S.radioVolume) || 0.6) + delta)); saveS();
  radioApplyVolume(); renderRadio();
  return Math.round(S.radioVolume * 100);
}
radioEl.addEventListener("pause", renderRadio);
radioEl.addEventListener("playing", () => { radioLastProgress = Date.now(); renderRadio(); });

/* ---------------- Anzeige ---------------- */
function setRadioBar(text) { const b = $("radioBar"); b.hidden = false; $("radioName").textContent = text; }
function renderRadio() {
  const b = $("radioBar");
  if (!radioNow) { b.hidden = true; return; }
  b.hidden = false;
  const off = radioEl.paused && !radioWanted;
  $("radioName").textContent = "📻 " + radioNow.name + (off ? " · Pause" : radioEl.paused ? " · verbinde …" : "");
  $("radioPlay").textContent = off ? "▶" : "⏸";
  $("radioVol").textContent = Math.round((Number(S.radioVolume) || 0.6) * 100) + " %";
  if (typeof renderSide === "function") renderSide();
}
$("radioPlay").addEventListener("click", () => radioToggle());
$("radioDown").addEventListener("click", () => radioVolume(-0.1));
$("radioUp").addEventListener("click", () => radioVolume(0.1));
$("radioOff").addEventListener("click", radioStop);

async function radioPicker() {
  const wrap = el("div", "radio-grid");
  RADIO_PRESETS.forEach(p => {
    const b = el("button", "btn", p.name);
    b.addEventListener("click", () => { closeDialog(true); radioPlay(p.name); });
    wrap.appendChild(b);
  });
  const inp = el("input"); inp.placeholder = "Anderen Sender oder Musikrichtung suchen (z. B. Jazz)";
  const f = el("div", "field"); f.appendChild(inp);
  inp.addEventListener("keydown", e => { if (e.key === "Enter" && inp.value.trim()) { closeDialog(true); radioPlay(inp.value.trim()); } });
  const v = await dialog("📻 Radio", [wrap, f], [{ label: "Schließen", value: null }, { label: "Suchen & spielen", value: () => inp.value.trim() || null, primary: true }]);
  if (typeof v === "string" && v) radioPlay(v);
}

/* ---------------- Werkzeug für Claude ---------------- */
async function toolRadio(input) {
  switch (input.action) {
    case "stop": radioStop(); return { gestoppt: true };
    case "pause": radioWanted = false; if (radioNow) radioEl.pause(); renderRadio(); return { pausiert: !!radioNow };
    case "volume": return { lautstaerke_pct: radioVolume(0, Math.max(5, Math.min(100, Number(input.volume) || 60)) / 100) };
    case "list": return { sender: RADIO_PRESETS.map(p => p.name), laeuft: radioNow ? radioNow.name : null };
    default: {
      const r = await radioPlay(input.station || "");
      return r.ok ? Object.assign(r, { hinweis: "Läuft. Nur kurz bestätigen." }) : r;
    }
  }
}
