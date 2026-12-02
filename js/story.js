"use strict";
/* ============================================================
   KIRA – Geschichten, Gute Nacht, Spieluhr, Zähneputzen, Bilder-Post
   - Geschichte: KIRA malt zuerst ein passendes Bild, zeigt es groß und
     erzählt dann. Der Text ist nur auf Wunsch zu sehen.
   - Gute Nacht: dunkler Bildschirm, Geschichte mit den Namen der Kinder,
     leise Spieluhr, danach darf der Bildschirm ausgehen.
   - Zähneputzen: 2 Minuten mit Spieluhr und vier Ecken, am Ende ein Stern.
   - „Schick mein Bild an Papa“: gemaltes/ausgemaltes Bild aufs Handy.
   Spieluhr: nur alte, gemeinfreie Kinderlieder-Melodien und eigene Klänge.
   ============================================================ */

/* ================= Geschichten ================= */
const STORY = { drawWaitMs: 75000, words: "250 bis 400", nightWords: "300 bis 450" };
let storyLast = null, storyCur = null;

function storyAsked(text) {
  const n = norm(text);
  if (/\b(hausaufgab\w*|schularbeit|test|referat|unterricht|lehrer\w*|geschichtsbuch|im fach|epoche|weltkrieg\w*|mittelalter|romer\w*)\b/.test(n)) return null;
  const recent = storyLast && Date.now() - storyLast.at < 30 * 60000;
  if (recent && /\b(erzahl\w* weiter|weiter erzahl\w*|wie geht (es|die geschichte|das) weiter|fortsetzung|noch ein kapitel|nachstes kapitel)\b/.test(n)) return "more";
  const who = typeof whoSpeaks === "function" ? whoSpeaks() : null;
  const kid = kidMode === "story" || (profile() || {}).kid || (who && who.kid);
  const noun = /(geschicht|marchen)/.test(n);
  if (!noun) return kidMode === "story" ? "new" : null;      // im Geschichten-Modus wird jeder Wunsch zur Geschichte
  const verb = /\b(erzahl\w*|vorles\w*|vorzules\w*|lies|ausdenk\w*|ausgedacht\w*|denk dir)\b/.test(n);
  const history = /\bdie geschichte (von|der|des|vom)\b/.test(n);   // „Erzähl mir die Geschichte von Wien“ → Wissensfrage
  if (/(gute ?nacht ?geschicht|einschlafgeschicht|kindergeschicht|marchen)/.test(n) && !history) return "new";
  if (verb && (kid || !history)) return "new";
  if (kid && (/\b(von|uber|mit|vom|zum|zur)\b/.test(n) || /^(noch )?(eine |ne )?(\w+ ){0,2}(geschichte|marchen)( bitte)?$/.test(n))) return "new";
  return null;
}
function storyLocal(text) {
  if (hubRelay() || !claudeReady()) return false;
  const kind = storyAsked(text);
  if (!kind) return false;
  storyTell(text, kind);
  return true;
}
function storySystem(o) {
  const names = o.names || [];
  return `Du bist KIRA, eine liebe Erzählerin für Kinder. Deine Geschichte wird VORGELESEN (die Kinder sehen dazu ein Bild, lesen aber nicht).
Antworte genau in diesem Format:
BILD: <eine Zeile – was auf dem Bild zur Geschichte zu sehen ist: Hauptfigur(en), Ort, Stimmung. Ohne Schrift.>
TITEL: <kurzer Titel>

<die Geschichte>
Regeln:
- ${o.goodnight ? "Gute-Nacht-Geschichte: ruhig, langsam, warm, etwa " + STORY.nightWords + " Wörter, am Ende werden alle müde und schlafen gemütlich ein." : "Etwa " + STORY.words + " Wörter, ein kleines, freundliches Abenteuer mit gutem Ende."}
- Kurze, einfache Sätze zum Vorlesen. Kein Markdown, keine Aufzählungen, keine Emojis.
- Nichts Gruseliges, keine Gewalt, keine Angst.
- Nur eigene, neu erfundene Figuren. Wünscht sich das Kind eine Figur aus Filmen, Serien, Büchern oder Spielen (z. B. Elsa, Paw Patrol, Bibi Blocksberg), erfinde eine ganz eigene Figur zum Thema und sag im ersten Satz kurz und lieb, dass du dir eine eigene ausgedacht hast. Alte Märchen (Grimm, Andersen) darfst du frei nacherzählen.` +
    (names.length ? `\n- Die Kinder heißen ${names.join(" und ")} – sie spielen in der Geschichte mit.` : "");
}
function storyParse(raw) {
  const s = String(raw || "");
  const scene = ((s.match(/^\s*BILD:\s*(.+)$/mi) || [])[1] || "").trim();
  const title = ((s.match(/^\s*TITEL:\s*(.+)$/mi) || [])[1] || "Eine Geschichte").replace(/[*_#"„“]/g, "").trim().slice(0, 70);
  const body = s.replace(/^\s*(BILD|TITEL):.*$/gmi, "").replace(/[*_#]/g, "").replace(/\n{3,}/g, "\n\n").trim();
  return { scene, title, body };
}

/* Geschichte: erst das Bild, dann erzählen. Gibt die Geschichte zurück (oder null). */
async function storyTell(text, kind, o) {
  o = o || {};
  if (busy) return null;
  if (!claudeReady()) { addSystem("Bitte zuerst den API-Key in den Einstellungen eintragen."); return null; }
  abortListening(); stopSpeaking(); wakePause(); unlockAudio();
  const p = profile(), bd = budgetDecision();
  newGroup();
  if (!o.silentUser) add("user", o.label || text);
  if (bd.blocked) { add("warn", "⛔ " + bd.note); await speak(p.kid ? "Für diesen Monat ist leider Schluss. Frag bitte Mama oder Papa." : bd.note); return null; }
  busy = true; updateMic(); setStatus("📖 Ich denke mir eine Geschichte aus …");
  const card = el("div", "card story-card drawing"), bar = el("div", "draw-prog"), h = el("h3", null, "🎨 Ich male zuerst ein Bild zur Geschichte …");
  bar.append(el("i")); card.append(h, bar); addEl(card);
  let pctText = 0, pctDraw = 0;
  const upd = () => { bar.firstChild.style.width = Math.round(Math.min(98, pctText * 0.25 + pctDraw * 0.75)) + "%"; };
  speak(["Moment, ich male dir zuerst ein Bild dazu.", "Einen Augenblick – ich male schnell ein Bild zur Geschichte.", "Gleich geht's los. Zuerst male ich dir ein Bild."][Math.floor(Math.random() * 3)]);

  const drawModel = S.drawModel && allModels()[S.drawModel] && bd.model === p.model ? S.drawModel : bd.model;
  let raw = "", drawP = null;
  const startDraw = scene => {
    if (drawP || !scene) return;
    drawP = drawSvgFor(p, drawModel, scene + " – Bild zu einer Kindergeschichte" + (o.goodnight ? ", Abendstimmung, warmes Licht, ruhige Farben" : ""), false, x => { pctDraw = x; upd(); })
      .catch(e => { micLog("Geschichtenbild: " + e.message); return null; });
  };
  const msgs = [];
  if (kind === "more" && storyLast) {
    msgs.push({ role: "user", content: [{ type: "text", text: storyLast.ask || "Erzähl eine Geschichte." }] },
      { role: "assistant", content: [{ type: "text", text: "BILD: " + (storyLast.scene || storyLast.title) + "\nTITEL: " + storyLast.title + "\n\n" + storyLast.body }] },
      { role: "user", content: [{ type: "text", text: text + "\n(Erzähl, wie es weitergeht – neues Kapitel mit denselben Figuren, neues Bild.)" }] });
  } else msgs.push({ role: "user", content: [{ type: "text", text: text }] });
  let data;
  try {
    data = await streamClaude(bd.model, p, msgs, { onText: d => { raw += d; pctText = Math.min(100, raw.length / 20); upd(); const m = raw.match(/^\s*BILD:\s*(.+?)\s*\n/i); if (m) startDraw(m[1]); } },
      { system: storySystem(o), noTools: true, maxTokens: 2500 });
  } catch (e) {
    card.remove(); busy = false; updateMic();
    add("error", "⚠️ " + (e.message === "Failed to fetch" ? "Keine Verbindung zu Anthropic – WLAN prüfen." : e.message));
    return null;
  }
  const us = data.usage || {}, tally = { in: us.input_tokens || 0, out: us.output_tokens || 0, cr: us.cache_read_input_tokens || 0, cw: us.cache_creation_input_tokens || 0, searches: 0 };
  recordUsage(p.id, tally, costOf(bd.model, tally)); renderUsage();
  const st = storyParse(raw || data.content.filter(b => b.type === "text").map(b => b.text).join(""));
  if (!st.body) { card.remove(); busy = false; updateMic(); add("error", "⚠️ Die Geschichte ist mir nicht gelungen – bitte nochmal."); return null; }
  startDraw(st.scene || st.title);
  h.textContent = "🎨 Ich male noch am Bild zu „" + st.title + "“ …";
  const svg = drawP ? await Promise.race([drawP, sleep(STORY.drawWaitMs).then(() => null)]) : null;
  card.remove();
  Object.assign(st, { at: Date.now(), ask: text, by: p.id, svg: svg || "" });
  if (svg) st.drawing = drawingKeep({ title: st.title, svg, coloring: false, by: p.id });
  storyLast = st;
  turns.push([{ role: "user", content: [{ type: "text", text }] }, { role: "assistant", content: [{ type: "text", text: "📖 " + st.title + "\n\n" + st.body }] }]);
  storyCard(st);
  storyShow(st);
  busy = false; updateMic();
  await storyRead(st, o.goodnight);
  setStatus(idleStatus()); activity();
  return st;
}
async function storyRead(st, slow) {
  setStatus("📖 " + st.title);
  rateFactor = slow ? 0.85 : 0.92;
  const s = speechSession();
  storyCur = { st, speech: s };
  takeSentences(st.title + ". " + st.body, true).out.forEach(x => s.push(x));
  await s.end();
  rateFactor = 1;
  if (storyCur && storyCur.st === st) storyCur = null;
}
function storyClosed() { if (storyCur && storyCur.speech.alive) stopSpeaking(); storyCur = null; }
function storyTextBox(st, show) {
  const t = el("div", "story-text"); t.hidden = !show;
  st.body.split(/\n\n+/).forEach(par => t.appendChild(el("p", null, par)));
  return t;
}
function storyCard(st) {
  const card = el("div", "card story-card");
  card.append(el("h3", null, "📖 " + st.title));
  if (st.svg) { const img = el("img"); img.src = svgDataUrl(st.svg); img.alt = st.title; img.addEventListener("click", () => storyShow(st)); card.appendChild(img); }
  const txt = storyTextBox(st, !!S.storyText || !S.tts);
  const row = el("div", "row");
  row.append(mediaBtn("🔁 Nochmal vorlesen", () => { storyShow(st); storyRead(st); }, "primary"),
    mediaBtn("📝 Text", () => { txt.hidden = !txt.hidden; }));
  if (st.drawing) row.append(mediaBtn("📤 Bild schicken", () => pictureSend(st.drawing)));
  card.append(row, txt);
  addEl(card);
}
function storyShow(st) {
  const v = mediaOpen("story", "📖 " + st.title);
  const box = el("div", "mv-svg story-pic");
  if (st.svg) box.appendChild(svgNode(st.svg)); else box.appendChild(el("div", "story-nopic", "📖"));
  const txt = storyTextBox(st, !!S.storyText || !S.tts);
  v.body.append(box, txt);
  v.tools.append(mediaBtn("📝 Text", () => { txt.hidden = !txt.hidden; }), mediaBtn("🔁", () => { stopSpeaking(); storyRead(st); }));
}

/* ================= Spieluhr (Web Audio) ================= */
const NOTE_IX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function noteHz(n) { const m = /^([A-G])(#|b)?(\d)$/.exec(n); if (!m) return 0; return 440 * Math.pow(2, (NOTE_IX[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) - 4) * 12 - 9) / 12); }
function tuneParse(s) { return s.trim().split(/\s+/).map(t => { const [n, b] = t.split(":"); return [n === "-" ? 0 : noteHz(n), b ? Number(b) : 1]; }); }
const TUNES = {
  // „Ah vous dirai-je, maman“ (18. Jh.) – bei uns „Morgen kommt der Weihnachtsmann“
  twinkle: { bpm: 76, notes: "C5 C5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:2 G5 G5 F5 F5 E5 E5 D5:2 G5 G5 F5 F5 E5 E5 D5:2 C5 C5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:3" },
  // Johannes Brahms, Wiegenlied op. 49/4 (1868) – „Guten Abend, gut' Nacht“
  brahms: { bpm: 92, notes: "E5:.5 E5:.5 G5:1.5 E5:.5 E5:1 G5:2 E5:.5 G5:.5 C6:1 B5:1.5 A5:.5 A5:1 G5:1 D5:.5 E5:.5 F5:1 D5:1 D5:.5 E5:.5 F5:2 D5:.5 F5:.5 B5:.5 A5:.5 G5:1 B5:1 C6:2 C5:.5 C5:.5 C6:2 A5:.5 F5:.5 G5:2 E5:.5 C5:.5 F5:1 G5:1 A5:1 G5:2 C5:.5 C5:.5 C6:2 A5:.5 F5:.5 G5:2 E5:.5 C5:.5 F5:1 E5:1 D5:1 C5:3" },
  // „Alle meine Entchen“ (Volkslied)
  entchen: { bpm: 132, notes: "C5 D5 E5 F5 G5:2 G5:2 A5 A5 A5 A5 G5:4 A5 A5 A5 A5 G5:4 F5 F5 F5 F5 E5:2 E5:2 D5 D5 D5 D5 C5:4" },
  twinkleFast: { bpm: 126, notes: "C5 C5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:2 G5 G5 F5 F5 E5 E5 D5:2 G5 G5 F5 F5 E5 E5 D5:2 C5 C5 G5 G5 A5 A5 G5:2 F5 F5 E5 E5 D5 D5 C5:2" }
};
function tuneStars() {                                        // eigener ruhiger Sternenklang (Pentatonik)
  const sc = ["C5", "D5", "E5", "G5", "A5", "C6", "D6"]; let s = "";
  for (let i = 0; i < 24; i++) s += sc[Math.floor(Math.random() * sc.length)] + ":" + (Math.random() < 0.3 ? 2 : 1.5) + " ";
  return { bpm: 60, notes: s };
}
let lb = null;
function lullabyPlaying() { return !!lb; }
function lullabyStart(mode) {
  unlockAudio(); if (!actx) return false;
  lullabyStop(0);
  const base = mode === "brush" ? 0.2 : 0.14;
  const master = actx.createGain(); master.gain.value = base;
  const lp = actx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = mode === "brush" ? 4200 : 2600;
  master.connect(lp); lp.connect(actx.destination);
  const o = { mode, base, master, lp, list: mode === "brush" ? ["entchen", "twinkleFast"] : ["brahms", "stars", "twinkle", "stars"], ti: 0, ni: 0, cur: null, t: actx.currentTime + 0.3 };
  o.timer = setInterval(() => lullabySchedule(o), 200);
  lb = o; lullabySchedule(o);
  return true;
}
function lullabySchedule(o) {
  if (!actx) return;
  o.master.gain.setTargetAtTime(o.fading ? 0.0001 : o.base * (speaking ? 0.3 : 1), actx.currentTime, o.fading ? o.fading / 3 : 0.25);
  if (o.t < actx.currentTime) o.t = actx.currentTime + 0.05;
  while (o.t < actx.currentTime + 0.7) {
    if (!o.cur) { const k = o.list[o.ti % o.list.length], tn = k === "stars" ? tuneStars() : TUNES[k]; o.cur = { bpm: tn.bpm, notes: tuneParse(tn.notes) }; o.ni = 0; }
    if (o.ni >= o.cur.notes.length) { o.ti++; o.cur = null; o.t += o.mode === "brush" ? 0.6 : 2.2; continue; }
    const [f, beats] = o.cur.notes[o.ni++], dur = beats * 60 / o.cur.bpm;
    if (f) musicBoxNote(o, f, o.t, Math.max(1.1, dur * 2.2));
    o.t += dur;
  }
}
function musicBoxNote(o, f, t, len) {
  const a = actx.createOscillator(), b = actx.createOscillator(), g = actx.createGain(), g2 = actx.createGain();
  a.type = "sine"; a.frequency.value = f; b.type = "sine"; b.frequency.value = f * 3.01; g2.gain.value = 0.12;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  a.connect(g); b.connect(g2); g2.connect(g); g.connect(o.master);
  a.start(t); b.start(t); a.stop(t + len + 0.05); b.stop(t + len + 0.05);
}
function lullabyStop(fade) {
  const o = lb; if (!o) return;
  lb = null;
  if (fade > 0 && actx) {
    o.fading = fade; lullabySchedule(o);
    setTimeout(() => { clearInterval(o.timer); try { o.master.disconnect(); } catch (e) {} }, fade * 1000 + 300);
  } else { clearInterval(o.timer); try { o.master.disconnect(); } catch (e) {} }
}

/* ================= Gute Nacht ================= */
let gn = null;   // { names, phase: "story"|"music"|"sleep", until, timer, peek }
function goodnightOn() { return !!gn; }
function goodnightAsleep() { return !!gn && gn.phase === "sleep" && Date.now() > (gn.peek || 0); }
function goodnightLocal(text) {
  const n = norm(text);
  if (/\b(gute ?nacht ?modus|schlafenszeit|zeit zum schlafen|wir gehen (jetzt )?schlafen|ab ins bett|bettgehzeit)\b/.test(n)) { goodnightStart(text); return true; }
  if (/^(kira )?gute ?nacht( kira)?( bitte)?$/.test(n)) {
    const who = whoSpeaks(), p = profile();
    if ((who && who.kid) || (p && p.kid) || kidMode === "story") { goodnightStart(text); return true; }
    newGroup(); add("user", text); add("assistant", "Gute Nacht! 🌙"); speak("Gute Nacht! Schlaf gut.");
    if (kidMembers().length) setTimeout(() => { if (!gn) { const b = mediaBtn("🌙 Gute-Nacht-Geschichte für die Kinder", () => goodnightStart("Gute Nacht"), "primary"); addEl(b); } }, 300);
    return true;
  }
  return false;
}
async function goodnightStart(text) {
  if (gn) goodnightEnd(true);
  unlockAudio(); activity();
  const who = whoSpeaks(), ks = kidMembers();
  const names = [...new Set([].concat(who && who.kid ? [who.name] : [], ks.map(k => k.name)))];
  gn = { names, phase: "story" };
  document.body.classList.add("goodnight");
  newGroup(); add("user", text || "🌙 Gute Nacht");
  gn.timer = setInterval(goodnightTick, 1000);
  const st = await storyTell("Erzähl uns bitte eine Gute-Nacht-Geschichte" + (names.length ? " mit " + names.join(" und ") : "") + ".", "new", { goodnight: true, names, silentUser: true });
  if (gn && gn.phase === "story") goodnightMusic(st);
}
function goodnightMusic(st) {
  if (!gn) return;
  gn.phase = "music";
  gn.until = Date.now() + (Number(S.goodnightMin) || 15) * 60000;
  const v = mediaOpen("night", "🌙 Gute Nacht");
  const sky = el("div", "night-sky");
  for (let i = 0; i < 28; i++) { const s = el("i"); s.style.left = Math.random() * 100 + "%"; s.style.top = Math.random() * 70 + "%"; s.style.animationDelay = (Math.random() * 4).toFixed(1) + "s"; sky.appendChild(s); }
  const moon = el("div", "night-moon");
  const hello = el("div", "night-hello", "Schlaf gut" + (gn.names.length ? ", " + gn.names.join(" und ") : "") + "!");
  const info = el("div", "night-info"); gn.info = info;
  v.body.append(sky, moon, hello, info);
  if (st && st.svg) { const pic = el("img", "night-pic"); pic.src = svgDataUrl(st.svg); v.body.appendChild(pic); }
  v.tools.append(
    mediaBtn("🎶 Musik", () => { if (lullabyPlaying()) lullabyStop(1.5); else { lullabyStart("sleep"); gn.until = Math.max(gn.until, Date.now() + 10 * 60000); } goodnightTick(); }),
    mediaBtn("+10 Min.", () => { gn.until = Math.max(gn.until, Date.now()) + 10 * 60000; if (!lullabyPlaying()) lullabyStart("sleep"); gn.phase = "music"; goodnightTick(); }),
    mediaBtn("☀️ Beenden", () => goodnightEnd()));
  v.root.addEventListener("click", () => { if (gn && gn.phase === "sleep") { gn.peek = Date.now() + 20000; goodnightTick(); } });
  lullabyStart("sleep");
  goodnightTick();
}
function goodnightTick() {
  if (!gn) return;
  const left = Math.max(0, (gn.until || 0) - Date.now());
  if (gn.phase === "music" && gn.until && left <= 0) {
    lullabyStop(25); gn.phase = "sleep"; applyWakeLock();
  }
  document.body.classList.toggle("gn-sleep", goodnightAsleep());
  if (gn.info) gn.info.textContent = gn.phase === "music" && lullabyPlaying() ? "🎶 Spieluhr · noch " + Math.ceil(left / 60000) + " Min." : gn.phase === "sleep" ? "🌙 Psst … alle schlafen." : "";
  // Morgens von selbst beenden
  if (gn.phase === "sleep" && new Date().getHours() === Number(S.nightTo || 6)) goodnightEnd(true);
}
function goodnightEnd(quiet) {
  if (!gn) return;
  const g = gn; gn = null;
  clearInterval(g.timer); lullabyStop(quiet ? 0 : 1);
  document.body.classList.remove("goodnight", "gn-sleep");
  if (mediaKind === "night") mediaClose();
  applyWakeLock();
  if (!quiet) { setStatus("☀️ Gute-Nacht-Modus beendet."); activity(); }
}

/* ================= Zähneputzen ================= */
const BRUSH = { secs: 120, parts: ["oben links", "oben rechts", "unten links", "unten rechts"] };
let brush = null;
let stars = store.get("stars", {});   // { memberId: Anzahl }
SYNC_COLS.stars = { get: () => stars, set: v => { stars = v || {}; store.set("stars", stars); } };
function starsOf(id) { return Number(stars[id]) || 0; }
function starsAdd(id, n) { stars[id] = starsOf(id) + (n || 1); store.set("stars", stars); markDirty("stars"); return stars[id]; }
async function pickKids(title) {
  const ks = kidMembers();
  if (ks.length <= 1) return ks;
  const box = el("div", "choice-list");
  ks.forEach(m => { const b = el("button", "btn big", m.emoji + " " + m.name); b.addEventListener("click", () => closeDialog(m.id)); box.appendChild(b); });
  const all = el("button", "btn big primary", "👫 Alle zusammen"); all.addEventListener("click", () => closeDialog("*")); box.appendChild(all);
  const id = await dialog(title, [box], [{ label: "Abbrechen", value: null }]);
  return id === "*" ? ks : id ? [memberById(id)].filter(Boolean) : null;
}
function brushLocal(text) {
  if (!/\b(zahne ?putzen|zaehne ?putzen|zahneputz\w*|zahnputz\w*|zahne putz\w*)\b/.test(norm(text))) return false;
  newGroup(); add("user", text); brushStart();
  return true;
}
async function brushStart() {
  unlockAudio(); activity();
  const who = whoSpeaks();
  const kids = who && who.kid ? [who] : await pickKids("🪥 Wer putzt Zähne?");
  if (kids === null) return;
  brushStop();
  const v = mediaOpen("brush", "🪥 Zähneputzen");
  const R = 88, C = 2 * Math.PI * R;
  const wrap = el("div", "brush-wrap");
  wrap.innerHTML = `
    <div class="brush-ring"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="${R}" class="br-bg"/><circle cx="100" cy="100" r="${R}" class="br-fg" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
      <div class="br-time">2:00</div></div>
    <div class="brush-side">
      <div class="brush-mouth">${BRUSH.parts.map((p, i) => '<div class="bq bq' + i + '"><span>' + ["↖", "↗", "↙", "↘"][i] + "</span></div>").join("")}</div>
      <div class="br-part">Los geht's!</div>
      <div class="br-tooth">🦷<span class="br-brush">🪥</span></div>
    </div>`;
  const who2 = el("div", "br-kids", kids.length ? kids.map(k => k.emoji + " " + k.name + " · ⭐ " + starsOf(k.id)).join("   ") : "");
  v.body.append(wrap, who2);
  v.tools.append(mediaBtn("⏹ Aufhören", () => mediaClose()));
  brush = { kids, t0: Date.now(), part: -1, C, v, said10: false };
  lullabyStart("brush");
  speak("Los geht's! Zwei Minuten Zähne putzen. Wir fangen oben links an.", true);
  brush.timer = setInterval(brushTick, 250);
}
function brushTick() {
  const b = brush; if (!b) return;
  const el2 = (Date.now() - b.t0) / 1000, left = Math.max(0, BRUSH.secs - el2);
  const part = Math.min(3, Math.floor(el2 / (BRUSH.secs / 4)));
  const q = s => b.v.body.querySelector(s);
  q(".br-fg").setAttribute("stroke-dashoffset", String(b.C * (1 - Math.min(1, el2 / BRUSH.secs))));
  q(".br-time").textContent = Math.floor(left / 60) + ":" + String(Math.ceil(left % 60) === 60 ? 0 : Math.ceil(left % 60)).padStart(2, "0");
  if (part !== b.part) {
    b.part = part;
    b.v.body.querySelectorAll(".bq").forEach((x, i) => x.classList.toggle("on", i === part));
    q(".br-part").textContent = BRUSH.parts[part].replace(/^./, c => c.toUpperCase());
    if (part > 0) speak(["", "Jetzt oben rechts!", "Jetzt unten links!", "Und zum Schluss unten rechts!"][part], true);
  }
  if (!b.said10 && left <= 10.5) { b.said10 = true; speak("Noch zehn Sekunden!", true); }
  if (left <= 0) brushDone();
}
function brushDone() {
  const b = brush; if (!b) return;
  clearInterval(b.timer); brush = null; lullabyStop(1.2);
  const totals = b.kids.map(k => [k, starsAdd(k.id)]);
  const box = el("div", "brush-done");
  box.append(el("div", "bd-star", "⭐"), el("div", "bd-text", "Super gemacht!"),
    el("div", "bd-sub", totals.length ? totals.map(([k, n]) => k.name + ": " + n + (n === 1 ? " Stern" : " Sterne")).join(" · ") : "Die Zähne glänzen!"));
  b.v.body.innerHTML = ""; b.v.body.appendChild(box);
  tone(784, 0.15, 0.35); setTimeout(() => tone(988, 0.15, 0.35), 160); setTimeout(() => tone(1319, 0.35, 0.35), 320);
  if (typeof owlCheer === "function") owlCheer(5000);
  const names = totals.map(([k]) => k.name).join(" und ");
  const one = totals.length === 1 ? totals[0][1] : 0;
  speak("Super gemacht" + (names ? ", " + names : "") + "! Die Zähne glänzen." + (totals.length ? (totals.length === 1 ? " Du bekommst einen Stern. Jetzt hast du " + one + (one === 1 ? " Stern" : " Sterne") + "!" : " Ihr bekommt jeder einen Stern!") : "") +
    (one && one % 10 === 0 ? " Wow, schon " + one + " Sterne!" : ""), true);
}
function brushStop() { if (!brush) return; clearInterval(brush.timer); brush = null; lullabyStop(0.4); }

/* ================= Bild an Mama/Papa schicken ================= */
function membersInText(text) {
  const words = norm(text).split(" "), found = [];
  for (const w of words) {
    if (/^(eltern|erwachsenen)$/.test(w)) { found.push(...adultMembers()); continue; }
    if (w.length < 3 || /^(mein|meine|mir|das|den|dem|bild|schick\w*|kira|bitte|und|an|zu)$/.test(w)) continue;
    const m = findMemberByName(w); if (m) found.push(m);
  }
  if (!found.length && words.some(w => /^(mama|mami|papa|papi)$/.test(w))) found.push(...adultMembers());
  return [...new Set(found)];
}
function pictureLocal(text) {
  const n = norm(text);
  if (!/\b(schick\w*|send\w*)\b/.test(n) || !/\b(bild\w*|zeichnung\w*|gemalt\w*|ausmalbild\w*)\b/.test(n)) return false;
  newGroup(); add("user", text);
  const d = currentDrawing();
  if (!d) { const s = "Du hast noch kein Bild. Sag zum Beispiel: Mal mir ein Ausmalbild von einem Pferd."; add("assistant", s); speak(s, true); return true; }
  const me = whoSpeaks();
  pictureSend(d, membersInText(text).filter(m => !me || m.id !== me.id));
  return true;
}
function currentDrawing() {
  if (colorState && colorState.d) { colorState.d.svg = new XMLSerializer().serializeToString(colorState.svg); drawingsSave(); return colorState.d; }
  if (mediaKind === "svg" && drawingCur) return drawingCur;
  if (storyLast && storyLast.drawing && Date.now() - storyLast.at < 30 * 60000 && (!drawings[0] || drawings[0] === storyLast.drawing)) return storyLast.drawing;
  return drawingCur && drawings.includes(drawingCur) ? drawingCur : drawings[0] || null;
}
async function pickMembers(title, list) {
  const box = el("div", "choice-list");
  list.forEach(m => { const b = el("button", "btn big", m.emoji + " " + m.name); b.addEventListener("click", () => closeDialog(m.id)); box.appendChild(b); });
  if (list.length > 1) { const all = el("button", "btn big primary", "👪 Allen"); all.addEventListener("click", () => closeDialog("*")); box.appendChild(all); }
  const id = await dialog(title, [box], [{ label: "Abbrechen", value: null }]);
  return id === "*" ? list : id ? list.filter(m => m.id === id) : null;
}
async function svgToPng(svg, w) {
  w = w || 1000; const h = Math.round(w * 0.75);
  const img = new Image(); img.src = svgDataUrl(svg); await img.decode();
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
  return await new Promise(r => c.toBlob(r, "image/png"));
}
async function ntfyAttach(topic, blob, title, message) {
  const q = new URLSearchParams({ filename: "bild.png", title, message: message || "", tags: "art,kira", priority: "3" });
  const r = await fetch(ntfyBase() + "/" + encodeURIComponent(topic) + "?" + q.toString(), { method: "PUT", body: blob });
  if (!r.ok) throw new Error("ntfy HTTP " + r.status);
}
async function pictureSend(d, targets) {
  if (!d) return 0;
  if (!targets || !targets.length) {
    const ad = adultMembers();
    if (!ad.length) { infoDialog("📤 Bild schicken", ["Dafür braucht KIRA die Handys von Mama oder Papa: ⚙️ → Familie & Handys."]); return 0; }
    targets = ad.length === 1 ? ad : await pickMembers("📤 An wen soll das Bild gehen?", ad);
    if (!targets || !targets.length) return 0;
  }
  if (colorState && colorState.d === d) { d.svg = new XMLSerializer().serializeToString(colorState.svg); drawingsSave(); }
  const from = whoSpeaks() || ((profile() || {}).kid ? profile() : null);
  const title = from ? from.name + " schickt dir ein Bild" : "Ein Bild aus der Küche";
  const viaHub = typeof hubActive === "function" && hubActive();
  let sent = 0;
  setStatus("📤 Schicke das Bild …");
  if (viaHub) { try { if (await hubSend(hubIsHub() ? "c" : "h", { t: "alert", level: "pic", title: "🎨 " + title, text: d.title, to: targets.map(m => m.id), svg: d.svg, member: from ? from.id : "" })) sent++; } catch (e) {} }
  for (const m of targets) {
    const t = memberTopic(m); if (!t) continue;
    try {
      if (!S.pushPrivate || !viaHub) await ntfyAttach(t, await svgToPng(d.svg), "🎨 " + title, "„" + d.title + "“");
      else await ntfyPublish(t, "„" + d.title + "“ – in KIRA ansehen", "🎨 " + title, null, { priority: 3, tags: ["art"] });
      sent++;
    } catch (e) { micLog("Bild schicken: " + e.message); }
  }
  const names = targets.map(m => m.name).join(" und ");
  const msg = sent ? "Ich hab dein Bild an " + names + " geschickt!" : "Ich kann " + names + " gerade nicht erreichen.";
  addSystem((sent ? "📤 " : "⚠️ ") + msg); speak(msg, true); setStatus(idleStatus());
  if (sent && typeof owlCheer === "function") owlCheer(3000);
  return sent;
}
/* Am Handy: Bild von den Kindern empfangen */
function pictureReceive(o) {
  const svg = o.svg ? svgSanitize(o.svg) : "";
  if (!svg) return;
  const d = drawingKeep({ title: o.text || "Bild", svg, coloring: false, by: o.member || "" });
  newGroup(); add("system", o.title || "🎨 Ein Bild für dich");
  const card = el("div", "card draw-card"); card.dataset.id = d.id;
  const img = el("img"); img.src = svgDataUrl(d.svg); img.alt = d.title; img.addEventListener("click", () => svgViewer(d));
  card.append(el("h3", null, "🎨 " + d.title), img); addEl(card);
  tone(880, 0.12, 0.25); setTimeout(() => tone(1319, 0.18, 0.25), 150);
  if (navigator.vibrate) navigator.vibrate(200);
  try { if ("Notification" in window && Notification.permission === "granted") new Notification(o.title || "KIRA", { body: d.title, tag: "kira-pic" }); } catch (e) {}
}

/* ================= Ohne KI: Geschichte, Gute Nacht, Zähneputzen, Bild schicken, Musik aus ================= */
function storyFeaturesLocal(text) {
  if (goodnightLocal(text)) return true;
  if (brushLocal(text)) return true;
  if (pictureLocal(text)) return true;
  if (storyLocal(text)) return true;
  return false;
}
function musicBoxCommand(n) {
  if (!lullabyPlaying() && !brush) return false;
  if (!/^(kira )?(stopp?|aus|ruhe|musik aus|spieluhr aus|mach (die )?musik aus|leise|aufhoren|hor auf)( bitte)?$/.test(n)) return false;
  if (brush) { mediaClose(); return true; }
  lullabyStop(1.2); if (gn) goodnightTick();
  return true;
}
