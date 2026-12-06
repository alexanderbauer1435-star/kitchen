"use strict";
/* ============================================================
   KIRA – Bilder zeigen, Malen & Ausmalen, Lieder (YouTube)
   - show_picture: echte Fotos aus Wikipedia (freie Lizenzen)
   - draw: KIRA malt selbst (SVG) – bunte Bilder oder Ausmalbilder zum
     Antippen-und-Ausmalen am Tablet bzw. zum Ausdrucken. Nur eigene,
     neu erfundene Figuren (keine geschützten Film-/Serienfiguren).
   - video: Lieder aus der Familien-Liederliste über den offiziellen
     YouTube-Player (youtube-nocookie) abspielen
   ============================================================ */

/* ---------------- Vollbild-Ansicht ---------------- */
let mediaEl = null, mediaKind = "";
function mediaOpen(kind, title) {
  mediaClose();
  mediaKind = kind;
  mediaEl = el("div", "media-view mv-" + kind);
  const bar = el("div", "mv-bar"), tools = el("div", "mv-tools");
  const close = el("button", "mv-close", "✕"); close.title = "Schließen"; close.addEventListener("click", mediaClose);
  const h = el("h2", null, title || "");
  bar.append(h, tools, close);
  const body = el("div", "mv-body");
  mediaEl.append(bar, body);
  document.body.appendChild(mediaEl);
  activity();
  return { root: mediaEl, bar, tools, body, title: h };
}
function mediaClose() {
  if (!mediaEl) return;
  if (mediaKind === "video") videoTeardown();
  if (mediaKind === "camera") camStop();
  if (mediaKind === "color" && colorState) colorSave();
  if (mediaKind === "story" && typeof storyClosed === "function") storyClosed();
  if (mediaKind === "brush" && typeof brushStop === "function") brushStop();
  const wasNight = mediaKind === "night";
  mediaEl.remove(); mediaEl = null; mediaKind = "";
  document.body.classList.remove("print-media");
  if (wasNight && typeof goodnightEnd === "function") goodnightEnd(true);
  activity();
}
function mediaBtn(label, fn, cls) { const b = el("button", "mv-btn " + (cls || ""), label); b.addEventListener("click", fn); return b; }

/* ---------------- Fotos aus Wikipedia ---------------- */
async function wikiPictures(q) {
  const out = [], langs = [S.lang && S.lang.startsWith("en") ? "en" : "de", "en"];
  for (const lang of [...new Set(langs)]) {
    const u = "https://" + lang + ".wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&generator=search&gsrlimit=8&gsrnamespace=0" +
      "&gsrsearch=" + encodeURIComponent(q) + "&prop=pageimages&piprop=thumbnail&pithumbsize=1000&pilicense=free";
    let j; try { const r = await fetch(u); if (!r.ok) continue; j = await r.json(); } catch (e) { continue; }
    const pages = Object.values((j.query && j.query.pages) || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
    for (const p of pages) {
      if (!p.thumbnail || out.some(x => x.src === p.thumbnail.source)) continue;
      out.push({ src: p.thumbnail.source, title: p.title, page: "https://" + lang + ".wikipedia.org/wiki/" + encodeURIComponent(p.title.replace(/ /g, "_")) });
    }
    if (out.length >= 3) break;
  }
  return out.slice(0, 6);
}
async function toolPicture(input, remote) {
  const q = String(input.query || "").trim();
  if (!q) return { fehler: "Kein Suchbegriff" };
  const pics = await wikiPictures(q);
  if (!pics.length) return { gefunden: 0, hinweis: "Kein Foto gefunden. Versuch einen genaueren Begriff – oder mal selbst ein Bild mit draw." };
  const att = { type: "pics", title: input.title || q, items: pics };
  if (!remote) mediaRender(att);
  return Object.assign({ gezeigt: pics.map(p => p.title), hinweis: "Die Bilder sind am Bildschirm zu sehen. Sag kurz etwas dazu." }, remote ? { _att: att } : {});
}
function picViewer(items, i) {
  const v = mediaOpen("pics", "");
  const img = el("img", "mv-img"), cap = el("a", "mv-cap");
  cap.target = "_blank"; cap.rel = "noopener";
  const show = k => { i = (k + items.length) % items.length; const it = items[i]; img.src = it.src; img.alt = it.title; v.title.textContent = it.title; cap.textContent = "Bild: Wikipedia – " + it.title + (items.length > 1 ? " · " + (i + 1) + "/" + items.length : ""); cap.href = it.page; };
  v.body.append(img, cap);
  if (items.length > 1) {
    v.tools.append(mediaBtn("◀", () => show(i - 1)), mediaBtn("▶", () => show(i + 1)));
    img.addEventListener("click", e => show(e.offsetX < img.clientWidth / 2 ? i - 1 : i + 1));
  }
  show(i || 0);
}

/* ---------------- Malen (SVG) ---------------- */
let drawings = store.get("drawings", []);
function drawingsSave() { drawings = drawings.slice(0, 24); try { store.set("drawings", drawings); } catch (e) { drawings = drawings.slice(0, 12); store.set("drawings", drawings); } }
function drawSystem(coloring) {
  return `Du bist Kinderbuch-Illustratorin und zeichnest mit SVG. Antworte NUR mit einem einzigen <svg …>…</svg> – ohne Erklärung, ohne Markdown, ohne Code-Block.
Regeln:
- <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">, keine width/height.
- Nur path, circle, ellipse, rect, polygon, polyline, line, g (bei bunten Bildern auch linearGradient/radialGradient in defs). Kein Text, keine Bilder, keine Skripte, keine Filter, keine externen Verweise.
- Kindgerecht, freundlich, klar erkennbar, mit Szene im Hintergrund. Figuren mit lieben Gesichtern.
- Nur eigene, neu erfundene Figuren und Motive. Geschützte Figuren aus Filmen, Serien, Büchern, Spielen oder Marken zeichnest du nie – auch keine Abwandlung mit ihren typischen Merkmalen (Frisur, Kleidung, Farben, Begleiter, Logos). Ist so eine Figur genannt, zeichne stattdessen eine ganz eigene Figur zum allgemeinen Thema.
` + (coloring
    ? `- AUSMALBILD: Jede Fläche fill="#ffffff", alle Umrisse stroke="#1a1a1a" stroke-width="4" stroke-linejoin="round" stroke-linecap="round". Viele (25–60) große, geschlossene Flächen, jede als eigenes Element, damit ein Kind sie antippen und ausmalen kann. Keine Schraffuren, keine winzigen Flächen. Reine Detail-Linien mit fill="none".`
    : `- BUNTES BILD: fröhliche, kräftige Farben, weiche Formen, dunkle Konturen (stroke-width 3).`);
}
const SVG_TAGS = new Set(["svg", "g", "path", "circle", "ellipse", "rect", "polygon", "polyline", "line", "defs", "lineargradient", "radialgradient", "stop", "title", "desc", "clippath", "use"]);
/* KI-erzeugtes SVG entschärfen: nur Zeichen-Elemente, keine Skripte/Handler/externen Verweise */
function svgSanitize(src) {
  let s = String(src || "");
  const m = s.match(/<svg[\s\S]*?(<\/svg>|$)/i); if (!m) return null;
  s = m[0];
  if (!/<\/svg>\s*$/i.test(s)) {                       // abgeschnitten → sauber schließen
    s = s.slice(0, s.lastIndexOf(">") + 1);
    const open = (s.match(/<g[\s>]/gi) || []).length - (s.match(/<\/g>/gi) || []).length;
    s += "</g>".repeat(Math.max(0, open)) + "</svg>";
  }
  if (!/xmlns=/.test(s.slice(0, 200))) s = s.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  const doc = new DOMParser().parseFromString(s, "image/svg+xml");
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== "svg" || doc.getElementsByTagName("parsererror").length) return null;
  const clean = n => {
    for (const a of [...n.attributes]) {
      const nm = a.name.toLowerCase(), v = a.value;
      if (nm.startsWith("on") || /javascript:|data:/i.test(v) || (/href$/.test(nm) && !v.startsWith("#")) || /url\(\s*['"]?(?!#)/i.test(v)) n.removeAttribute(a.name);
    }
    for (const c of [...n.children]) { if (!SVG_TAGS.has(c.nodeName.toLowerCase())) c.remove(); else clean(c); }
  };
  clean(root);
  root.removeAttribute("width"); root.removeAttribute("height");
  if (!root.getAttribute("viewBox")) root.setAttribute("viewBox", "0 0 800 600");
  if (root.querySelectorAll("path,circle,ellipse,rect,polygon,polyline,line").length < 3) return null;
  return new XMLSerializer().serializeToString(root);
}
function svgNode(svg) {
  const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
  return document.importNode(doc.documentElement, true);
}
function svgDataUrl(svg) { return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); }

async function toolDraw(input, remote) {
  const p = profile(), bd = budgetDecision();          // vor dem ersten await: richtige Person (auch bei Fragen vom Handy)
  const subject = String(input.subject || input.title || "").trim();
  if (!subject) return { fehler: "Was soll ich malen?" };
  if (bd.blocked) return { fehler: bd.note };
  const coloring = input.coloring !== false && (input.coloring === true || /ausmal|malvorlage|zum ausmalen/i.test(subject));
  const model = S.drawModel && allModels()[S.drawModel] && bd.model === p.model ? S.drawModel : bd.model;
  const title = String(input.title || subject).slice(0, 60);
  let prog = null;
  if (!remote) {
    prog = el("div", "card draw-card drawing");
    const bar = el("div", "draw-prog"); bar.append(el("i"));
    prog.append(el("h3", null, "🎨 Ich male " + (coloring ? "ein Ausmalbild" : "ein Bild") + " …"), bar);
    addEl(prog);
  }
  let svg;
  try { svg = await drawSvgFor(p, model, subject, coloring, pct => { if (prog) prog.querySelector(".draw-prog i").style.width = pct + "%"; }); }
  catch (e) { if (prog) prog.remove(); return { fehler: "Malen hat nicht geklappt: " + e.message }; }
  if (prog) prog.remove();
  if (!svg) return { fehler: "Das Bild ist mir nicht gelungen – bitte nochmal versuchen." };
  const att = { type: "svg", title, svg, coloring, by: p.id };
  if (!remote) mediaRender(att);
  return Object.assign({ gemalt: true, ausmalbild: coloring, hinweis: "Das Bild ist am Bildschirm zu sehen" + (coloring ? " – das Kind kann es antippen und ausmalen oder ausdrucken" : "") + ". Sag nur kurz etwas dazu." }, remote ? { _att: att } : {});
}
/* SVG von Claude malen lassen (Kosten bei der Person verbucht) – auch für den Adventkalender */
async function drawSvgFor(p, model, subject, coloring, onPct) {
  let chars = 0;
  const data = await streamClaude(model, p, [{ role: "user", content: [{ type: "text", text: "Zeichne: " + subject }] }],
    { onText: d => { chars += d.length; if (onPct) onPct(Math.min(96, Math.round(chars / 90))); } },
    { system: drawSystem(coloring), noTools: true, maxTokens: 9000 });
  const us = data.usage || {}, tally = { in: us.input_tokens || 0, out: us.output_tokens || 0, cr: us.cache_read_input_tokens || 0, cw: us.cache_creation_input_tokens || 0, searches: 0 };
  recordUsage(p.id, tally, costOf(model, tally)); renderUsage();
  return svgSanitize(data.content.filter(b => b.type === "text").map(b => b.text).join(""));
}
function drawingKeep(att) {
  const d = { id: shopId(), title: att.title, svg: att.svg, orig: att.svg, coloring: !!att.coloring, by: att.by || "", ts: Date.now() };
  drawings.unshift(d); drawingsSave();
  return d;
}
let drawingCur = null;
function drawingOpen(d) { drawingCur = d; d.coloring ? colorOpen(d) : svgViewer(d); }
function svgViewer(d) {
  const v = mediaOpen("svg", "🎨 " + d.title);
  const box = el("div", "mv-svg"); box.appendChild(svgNode(d.svg));
  v.body.appendChild(box);
  drawingCur = d;
  v.tools.append(mediaBtn("📤 Schicken", () => pictureSend(d)), mediaBtn("🖨️ Drucken", mediaPrint), mediaBtn("🖼️ Alle Bilder", galleryOpen));
}

/* ---------------- Ausmalen am Tablet ---------------- */
const COLORS = ["#e53935", "#fb8c00", "#fdd835", "#7cb342", "#2e7d32", "#29b6f6", "#1e40af", "#8e24aa", "#f48fb1", "#8d6e63", "#bdbdbd", "#212121", "#ffffff"];
let colorState = null;
function colorOpen(d) {
  const v = mediaOpen("color", "🖍️ " + d.title);
  const box = el("div", "mv-svg color-box"), svg = svgNode(d.svg);
  box.appendChild(svg);
  colorState = { d, svg, color: COLORS[0], undo: [] };
  svg.addEventListener("click", e => {
    const t = e.target;
    if (!t || t === svg || !(t instanceof SVGElement) || /^(line|polyline|g|svg)$/i.test(t.nodeName)) return;
    if ((t.getAttribute("fill") || "").toLowerCase() === "none") return;
    colorState.undo.push([t, t.getAttribute("fill")]);
    t.setAttribute("fill", colorState.color); t.style.fill = "";
    activity();
  });
  const pal = el("div", "palette");
  COLORS.forEach(c => {
    const b = el("button", "swatch" + (c === colorState.color ? " on" : "")); b.style.background = c; b.title = c === "#ffffff" ? "Radiergummi" : c;
    if (c === "#ffffff") b.textContent = "🧽";
    b.addEventListener("click", () => { colorState.color = c; pal.querySelectorAll(".swatch").forEach(x => x.classList.toggle("on", x === b)); });
    pal.appendChild(b);
  });
  v.body.append(box, pal);
  v.tools.append(
    mediaBtn("↩️", () => { const u = colorState.undo.pop(); if (u) { if (u[1] == null) u[0].removeAttribute("fill"); else u[0].setAttribute("fill", u[1]); } }),
    mediaBtn("🧹 Neu", async () => { if (!(await confirmDialog("Alles wieder weiß machen?", "", "Ja, neu anfangen"))) return; colorState = null; d.svg = d.orig || d.svg; drawingsSave(); colorOpen(d); }),
    mediaBtn("🖨️", mediaPrint),
    mediaBtn("📤 Schicken", () => pictureSend(d)),
    mediaBtn("✅ Fertig", mediaClose, "primary"));
}
function colorSave() {
  const st = colorState; colorState = null;
  if (!st) return;
  st.d.svg = new XMLSerializer().serializeToString(st.svg);
  drawingsSave();
  renderDrawCards(st.d);
}
function mediaPrint() {
  document.body.classList.add("print-media");
  const done = () => { document.body.classList.remove("print-media"); window.removeEventListener("afterprint", done); };
  window.addEventListener("afterprint", done);
  setTimeout(() => window.print(), 50);
}
function galleryOpen() {
  const v = mediaOpen("gallery", "🎨 Meine Bilder");
  v.tools.append(mediaBtn("🎤 Neues Bild", () => { mediaClose(); unlockAudio(); speak("Was soll ich dir malen?").then(() => startListening()); }, "primary"));
  const grid = el("div", "gallery");
  if (!drawings.length) grid.append(el("p", "note", "Noch keine Bilder. Sag zum Beispiel: „Mal mir ein Ausmalbild von einem Drachen.“"));
  drawings.forEach(d => {
    const c = el("button", "g-item"), img = el("img"); img.src = svgDataUrl(d.svg); img.alt = d.title;
    const del = el("span", "g-del", "🗑");
    del.addEventListener("click", async e => { e.stopPropagation(); if (!(await confirmDialog("Bild löschen?", d.title, "Löschen"))) return; drawings = drawings.filter(x => x !== d); drawingsSave(); galleryOpen(); });
    c.append(img, el("span", "g-title", (d.coloring ? "🖍️ " : "🎨 ") + d.title), del);
    c.addEventListener("click", () => drawingOpen(d));
    grid.appendChild(c);
  });
  v.body.appendChild(grid);
}
function renderDrawCards(d) {
  document.querySelectorAll('.draw-card[data-id="' + d.id + '"] img').forEach(img => { img.src = svgDataUrl(d.svg); });
}

/* ---------------- Ergebnis im Chat anzeigen ---------------- */
function mediaRender(att) {
  if (!att) return;
  if (att.type === "pics") {
    const card = el("div", "card pic-card"), grid = el("div", "pic-grid");
    att.items.slice(0, 4).forEach((it, i) => { const im = el("img"); im.src = it.src; im.alt = it.title; im.loading = "lazy"; im.addEventListener("click", () => picViewer(att.items, i)); grid.appendChild(im); });
    card.append(el("h3", null, "🖼️ " + att.title), grid, el("div", "host", "Bilder: Wikipedia"));
    addEl(card); picViewer(att.items, 0);
    return;
  }
  if (att.type === "svg") {
    const d = drawingKeep(att);
    const card = el("div", "card draw-card"); card.dataset.id = d.id;
    const img = el("img"); img.src = svgDataUrl(d.svg); img.alt = d.title; img.addEventListener("click", () => drawingOpen(d));
    const row = el("div", "row");
    row.append(mediaBtn(d.coloring ? "🖍️ Ausmalen" : "🔍 Groß", () => drawingOpen(d), "primary"), mediaBtn("🖼️ Alle Bilder", galleryOpen));
    card.append(el("h3", null, (d.coloring ? "🖍️ " : "🎨 ") + d.title), img, row);
    addEl(card); drawingOpen(d);
    return;
  }
  if (att.type === "video") { videoPlay(att.items); return; }
}

/* ---------------- Lieder & Videos (YouTube) ---------------- */
const SONG_SEED = [["uQ7LjdPp8s0", "Wunschknopf"], ["cZGE8eaOGEY", ""], ["6bE_MM8awYo", ""], ["L0MK7qz13bU", ""], ["yebNIHKAC4A", ""]];
let songs = store.get("songs", null);
if (!Array.isArray(songs)) { songs = SONG_SEED.map(([vid, alias], i) => ({ id: "s" + vid, vid, title: "", alias, ts: Date.now() + i })); store.set("songs", songs); }
/* Wunschknopf: jede Folge = ein Lied + eine Geschichte → als Serie mit Teilen */
const SONG_SERIES_SEED = [["uQ7LjdPp8s0", 1], ["WZws7p35CD8", 2], ["WuswnhV0L_g", 3]];
if (!store.get("songsV2", false)) {
  SONG_SERIES_SEED.forEach(([vid, part]) => {
    let s = songs.find(x => x.vid === vid);
    if (!s) { s = { id: "s" + vid, vid, title: "", alias: "", ts: Date.now() + part }; songs.push(s); }
    s.series = "Wunschknopf"; s.part = part; if (!s.alias || s.alias === "Wunschknopf") s.alias = "Wunschknopf Teil " + part;
  });
  store.set("songs", songs); store.set("songsV2", true);
}
/* Neue Lieder, die die Familie sich gewünscht hat */
const SONG_ADD_V3 = [["YVVTZgwYwVo", "Let It Go (Die Eiskönigin)", "Let It Go · Eiskönigin · Elsa · Frozen · Lass jetzt los"]];
if (!store.get("songsV3", false)) {
  SONG_ADD_V3.forEach(([vid, title, alias]) => { if (!songs.some(x => x.vid === vid)) songs.push({ id: "s" + vid, vid, title, alias, ts: Date.now() }); });
  store.set("songs", songs); store.set("songsV3", true);     // jedes Gerät ergänzt das Lied selbst (gleiche ID)
}
const SONG_ADD_V4 = [["EX8LqZ9_8RI", "Eine Muh, eine Mäh", "Muh Mäh · Täterätätä · Eine Muh eine Mäh · Weihnachtsmann", "weihnachten"]];
if (!store.get("songsV4", false)) {
  SONG_ADD_V4.forEach(([vid, title, alias, tag]) => { if (!songs.some(x => x.vid === vid)) songs.push({ id: "s" + vid, vid, title, alias, tag, ts: Date.now() }); });
  store.set("songs", songs); store.set("songsV4", true);
}
function songsSave() { store.set("songs", songs); markDirty("songs"); renderSongs(); }
const XMAS = s => s.tag === "weihnachten";
/* Teil-Nummer aus „Teil 2“, „den zweiten“, „Wunschknopf 3“ … */
function partFromText(q) {
  const t = norm(q), m = t.match(/\b(\d{1,2})\b/);
  if (m) return +m[1];
  const w = [["eins|erste[nrs]?|ersten", 1], ["zwei|zweite[nrs]?", 2], ["drei|dritte[nrs]?", 3], ["vier|vierte[nrs]?", 4], ["funf|fuenf|funfte[nrs]?", 5], ["sechs|sechste[nrs]?", 6]];
  for (const [re, n] of w) if (new RegExp("\\b(" + re + ")\\b").test(t)) return n;
  return 0;
}
/* Was soll gespielt werden? Serien: gewünschter Teil, sonst der nächste nach dem zuletzt gehörten */
function songPick(q) {
  const t = norm(q);
  if (/\b(weihnachtslied\w*|weihnachtsmusik|adventlied\w*|christkindlied\w*|nikololied\w*)\b/.test(t)) {
    const xs = songs.filter(XMAS); if (!xs.length) return [];
    return /\b(zufall\w*|zufallig|mix|durcheinander|gemischt)\b/.test(t) ? xs.sort(() => Math.random() - 0.5) : xs;
  }
  const s = songFind(q); if (!s) return null;
  if (!s.series) return [s];
  const parts = songs.filter(x => x.series === s.series).sort((a, b) => (a.part || 0) - (b.part || 0));
  const n = partFromText(q);
  if (n) return [parts.find(x => x.part === n) || s];
  if (/\b(von vorne|von anfang|anfang)\b/.test(t)) return [parts[0]];
  const last = (store.get("seriesLast", {})[s.series]) || 0;
  if (/\b(nochmal|gleiche\w*|letzte\w*|wieder)\b/.test(t) && last) return [parts.find(x => x.part === last) || parts[0]];
  return [parts.find(x => (x.part || 0) > last) || parts[0]];
}
function seriesMark(it) {
  const s = it && songs.find(x => x.vid === it.vid);
  if (s && s.series) { const l = store.get("seriesLast", {}); l[s.series] = s.part || 0; store.set("seriesLast", l); }
}
SYNC_COLS.songs = { get: () => songs, set: v => { songs = v; store.set("songs", songs); renderSongs(); } };
function ytId(s) { const m = String(s || "").match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})/); return m ? m[1] : null; }
function songName(s) { return (s.series ? s.series + " · Teil " + s.part : "") || s.title || s.alias || "Lied"; }
function songAdd(vid, title, tag) {
  let s = songs.find(x => x.vid === vid);
  if (s) { if ((title && !s.alias) || (tag && s.tag !== tag)) { if (title && !s.alias) s.alias = title; if (tag) s.tag = tag; songsSave(); } return s; }
  s = { id: "s" + vid, vid, title: "", alias: title || "", ts: Date.now() };
  if (tag) s.tag = tag;
  songs.push(s); songsSave(); songTitles();
  return s;
}
const SONG_STOP = /\b(das|die|der|den|dem|des|vom|von|ein|eine|einen|lied|lieder|liedchen|song|songs|video|musikvideo|official|offizielles|kinderlied|kinderlieder|bitte|mir|uns|spiel|spiele|spielen|abspielen|zeig|zeige|nochmal|noch|mal|mach|an|hor|horen|kira|wir|ich|will|mochte|kannst|du|vor|singen|sing)\b/g;
function songNorm(s) { return norm(s || "").replace(SONG_STOP, " ").replace(/\s+/g, " ").trim(); }
function songFind(q) {
  const qt = songNorm(q).split(" ").filter(w => w.length >= 3);
  if (!qt.length) return null;
  let best = null, bs = 0;
  for (const s of songs) {
    const hay = " " + songNorm(s.title + " " + (s.alias || "")) + " ";
    let sc = 0;
    for (const w of qt) { if (hay.includes(w)) sc += w.length; else if (w.length >= 6 && hay.includes(w.slice(0, 5))) sc += 3; }
    // kurze Wörter („Let it go“): ganze Titel/Namen ohne Leerzeichen vergleichen
    const sq = songNorm(q).replace(/\s+/g, "");
    for (const part of String(s.title + "·" + (s.alias || "")).split(/[·(),]/)) { const p = songNorm(part).replace(/\s+/g, ""); if (p.length >= 6 && sq.includes(p)) sc += 10; }
    if (sc > bs) { bs = sc; best = s; }
  }
  return bs >= 4 ? best : null;
}
/* Titel von YouTube holen (öffentliche oEmbed-Schnittstelle, ohne Schlüssel) */
let songTitleRun = false;
async function songTitles() {
  if (songTitleRun) return; songTitleRun = true;
  try {
    for (const s of songs.filter(x => !x.title)) {
      const url = "https://www.youtube.com/watch?v=" + s.vid;
      for (const api of ["https://www.youtube.com/oembed?format=json&url=", "https://noembed.com/embed?url="]) {
        try { const r = await fetch(api + encodeURIComponent(url)); if (!r.ok) continue; const j = await r.json(); if (j.title) { s.title = String(j.title).slice(0, 120); break; } } catch (e) {}
      }
    }
    if (songs.some(x => x.title)) { store.set("songs", songs); renderSongs(); }
  } finally { songTitleRun = false; }
}

let ytApi = null, ytPlayer = null, videoQueue = [], videoIdx = 0;
const videoDuckSet = new Set(); let videoDucked = false;
function videoIsOpen() { return mediaKind === "video"; }
function ytLoad() {
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApi) return ytApi;
  ytApi = new Promise((res, rej) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (prev) try { prev(); } catch (e) {} res(); };
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => { ytApi = null; rej(new Error("YouTube nicht erreichbar")); };
    document.head.appendChild(s);
    setTimeout(() => { if (!(window.YT && window.YT.Player)) { ytApi = null; rej(new Error("YouTube lädt nicht")); } }, 15000);
  });
  return ytApi;
}
/* ---------------- Video-Regel der Eltern: 1 Video pro Tag (oder pro x Minuten) ---------------- */
let videoLimit = store.get("videoLimit", { last: 0 }), videoBypass = false, videoGame = false;
function videoRule() { return S.videoRule || "day"; }       // "day" | "min" | "off"
function videoLimitMin() { return Number(S.videoLimitMin) || 0; }
function videoLimitApplies() {
  if (videoRule() === "off" || (videoRule() === "min" && !videoLimitMin()) || S.deviceRole === "phone") return false;
  const who = typeof whoSpeaks === "function" ? whoSpeaks() : null, p = profile();
  if (who && !who.kid) return false;                        // erkannter Erwachsener
  if (p && !p.kid && !p.household) return false;            // Erwachsenen-Profil aktiv
  return true;
}
function videoWaitMs() {
  if (videoRule() === "day") {
    if (!videoLimit.last || new Date(videoLimit.last).toDateString() !== new Date().toDateString()) return 0;
    const mid = new Date(); mid.setHours(24, 0, 0, 0); return mid - Date.now();   // morgen wieder
  }
  return Math.max(0, (videoLimit.last || 0) + videoLimitMin() * 60000 - Date.now());
}
function videoSwapOk() { return videoIsOpen() && Date.now() - (videoLimit.last || 0) < 90000; }   // falsches Lied erwischt → tauschen erlaubt
function videoMayStart(o) {
  if ((o && o.force) || videoBypass || !videoLimitApplies() || videoSwapOk()) return true;
  return videoWaitMs() <= 0;
}
function videoCount() { if (videoSwapOk()) return; videoLimit = { last: Date.now() }; store.set("videoLimit", videoLimit); }
function videoBlocked(items, o) {
  o = o || {};
  const day = videoRule() === "day";
  const v = mediaOpen("vpause", day ? "🌙 Video für heute geschaut" : "⏳ Video-Pause");
  const min = Math.max(1, Math.ceil(videoWaitMs() / 60000));
  const clock = el("div", "vp-clock", day ? "🌙" : "🕰️"), left = el("div", "vp-left");
  const tick = () => { const ms = videoWaitMs(); if (!left.isConnected) return clearInterval(t); left.textContent = ms <= 0 ? "Jetzt geht wieder ein Video! 🎉" : day ? "Morgen gibt es wieder ein Video!" : "Nächstes Video in " + Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0"); };
  const why = el("p", "vp-why", day ? "Heute habt ihr schon ein Video geschaut. Bei uns gibt es ein Video pro Tag – einmal schlafen, dann gibt's das nächste! Bis dahin – wie wär's mit etwas anderem?"
    : "Ihr habt gerade schon ein Video geschaut. Damit sich eure Augen ausruhen können, gibt es ein Video pro " + videoLimitMin() + " Minuten. Bis dahin – wie wär's mit etwas anderem?");
  const ideas = el("div", "vp-ideas");
  [["📖", "Geschichte", () => setKidMode("story")], ["🖍️", "Ausmalen", galleryOpen], ["❓", "Quiz", () => setKidMode("quiz")]]
    .concat(adventToday() && adventToday() <= 24 ? [["🎄", "Adventkalender", () => adventOpen()]] : [])
    .forEach(([i, l, f]) => { const b = el("button", "vp-idea"); b.append(el("span", null, i), el("b", null, l)); b.addEventListener("click", () => { mediaClose(); f(); }); ideas.appendChild(b); });
  const over = mediaBtn("🔓 Eltern: trotzdem abspielen", async () => {
    if (!(await parentCheck("Video trotzdem abspielen?"))) return;
    videoBypass = true; videoPlay(items);
  });
  v.body.append(clock, left, why, ideas, over);
  const t = setInterval(tick, 1000); tick();
  if (!o.silent) speak((day ? "Heute gab es schon ein Video. Morgen gibt es wieder eines!" : "Für ein neues Video ist es noch zu früh. Das nächste gibt es in " + min + (min === 1 ? " Minute." : " Minuten.")) + " Tipp auf das Buch für eine Geschichte, auf den Stift zum Ausmalen oder auf das Fragezeichen für ein Quiz.", true);
}
/* Eltern-Bestätigung: mit PIN, sonst eine Rechenaufgabe für Große */
async function parentCheck(reason) {
  if (S.pin) return requirePin(reason);
  const a = 6 + Math.floor(Math.random() * 4), b = 6 + Math.floor(Math.random() * 4);
  const inp = el("input", "pin-input"); inp.inputMode = "numeric"; inp.maxLength = 3; inp.autocomplete = "off";
  const wrap = el("div", "field"); wrap.appendChild(inp);
  inp.addEventListener("keydown", e => { if (e.key === "Enter") closeDialog(inp.value); });
  const v = await dialog("🔓 Nur für Eltern", [reason + " Wie viel ist " + a + " × " + b + "?", wrap, el("p", "note", "Tipp: Mit einer Eltern-PIN (⚙️ → Kinder & Sicherheit) fragt KIRA stattdessen die PIN.")],
    [{ label: "Abbrechen", value: null }, { label: "OK", value: () => inp.value, primary: true }]);
  return v != null && Number(String(v).trim()) === a * b;
}
async function videoPlay(items, o) {
  items = (items || []).filter(x => x && x.vid);
  if (!items.length) return false;
  if (!videoMayStart(o)) { videoBlocked(items, o); return false; }
  videoBypass = false; videoCount(); videoGame = !!(o && o.game);
  stopSpeaking();
  if (radioIsOn()) radioStop();
  const v = mediaOpen("video", "🎵 " + songName(items[0]));
  videoQueue = items; videoIdx = 0; videoDuckSet.clear(); videoDucked = false; seriesMark(items[0]);
  const box = el("div", "yt-box"), slot = el("div"); slot.id = "ytSlot"; box.appendChild(slot);
  const shield = el("div", "yt-shield"); box.appendChild(shield);     // keine Links in die YouTube-App (dort wäre evtl. ein Google-Konto angemeldet)
  shield.addEventListener("click", () => { activity(); try { if (ytPlayer.getPlayerState() === 1) { ytPlayer.pauseVideo(); videoUserPaused = true; } else { ytPlayer.playVideo(); videoUserPaused = false; } } catch (e) {} });
  const msg = el("div", "yt-msg"); msg.hidden = true;
  v.body.append(box, msg);
  v.tools.append(
    mediaBtn("🎤", () => { unlockAudio(); startListening(); }),
    mediaBtn("🔀 Was anderes", () => videoOther()),
    mediaBtn("🎵 Liste", songsOpen),
    mediaBtn("⛶", () => { try { (box.requestFullscreen || box.webkitRequestFullscreen).call(box); } catch (e) {} }),
    mediaBtn("⏹ Stopp", mediaClose, "primary"));
  // Aktivierungswort: Picovoice hört weiter (stört die Musik nicht); die Google-Erkennung pausiert am Android-Tablet
  setTimeout(() => { wakeStart(); renderWake(); }, 150);
  try { await ytLoad(); } catch (e) { videoFail(e.message); return true; }
  if (!videoIsOpen()) return true;
  ytPlayer = new window.YT.Player("ytSlot", {
    host: "https://www.youtube-nocookie.com", videoId: items[0].vid, width: "100%", height: "100%",
    playerVars: { autoplay: 1, rel: 0, playsinline: 1, modestbranding: 1, iv_load_policy: 3, fs: 0, disablekb: 1 },
    events: {
      onReady: e => { if (e.target !== ytPlayer) return; try { e.target.playVideo(); } catch (x) {} },
      onStateChange: e => {
        if (!videoIsOpen() || e.target !== ytPlayer) return;   // späte Meldung eines schon geschlossenen Players
        if (e.data === 1) {   // läuft
          activity();
          const cur = videoQueue[videoIdx], s = cur && songs.find(x => x.vid === cur.vid);
          try { const t = e.target.getVideoData().title; if (t && s && !s.title) { s.title = t.slice(0, 120); store.set("songs", songs); renderSongs(); } if (t && mediaEl) mediaEl.querySelector(".mv-bar h2").textContent = "🎵 " + t; } catch (x) {}
        }
        if (e.data === 0) videoGo(videoIdx + 1, true);   // zu Ende → nächstes oder schließen
      },
      onError: e => {
        if (!videoIsOpen() || e.target !== ytPlayer) return;
        const cur = videoQueue[videoIdx] || {};
        videoFail(e.data === 101 || e.data === 150 ? "Dieses Video darf nur direkt bei YouTube laufen." : "Das Video ist nicht verfügbar.", cur.vid);
        if (videoIdx + 1 < videoQueue.length) setTimeout(() => videoGo(videoIdx + 1, true), 4000);
      }
    }
  });
  return true;
}
function videoFail(text, vid) {
  if (!mediaEl) return;
  const m = mediaEl.querySelector(".yt-msg"); if (!m) return;
  m.hidden = false; m.innerHTML = "";
  m.append(el("p", null, "⚠️ " + text));
  if (vid) {   // führt in die YouTube-App (evtl. mit Google-Konto) → bei Kindern nur mit Eltern-Bestätigung
    const a = el("button", "btn primary", "▶ In YouTube öffnen");
    a.addEventListener("click", async () => { if (videoLimitApplies() && !(await parentCheck("In der YouTube-App öffnen?"))) return; window.open("https://www.youtube.com/watch?v=" + vid, "_blank", "noopener"); });
    m.appendChild(a);
  }
}
function videoGo(i, auto) {
  if (!videoIsOpen()) return;
  if (i >= videoQueue.length || i < 0) { if (auto) setTimeout(() => { if (videoIsOpen()) mediaClose(); }, 1200); return; }
  if (!videoGame) {                                          // nächstes Video: Elternregel beachten
    if (!videoMayStart()) { const rest = videoQueue.slice(i); mediaClose(); videoBlocked(rest, { silent: !!auto }); if (auto) speak(videoRule() === "day" ? "Das war das Video für heute. Morgen gibt es wieder eines!" : "Das war's für jetzt mit Videos. Das nächste gibt es später!", true); return; }
    videoCount();
  }
  videoIdx = i;
  const cur = videoQueue[i], m = mediaEl.querySelector(".yt-msg"); if (m) m.hidden = true;
  seriesMark(cur);
  mediaEl.querySelector(".mv-bar h2").textContent = "🎵 " + songName(cur);
  try { ytPlayer.loadVideoById(cur.vid); } catch (e) {}
}
function videoNext() { videoGo(videoIdx + 1); }
/* „Was anderes“: nächstes aus der Wiedergabeliste – sonst ein anderes Lied aus der Liste */
function videoOther() {
  if (!videoIsOpen()) return;
  if (videoIdx + 1 < videoQueue.length) return videoGo(videoIdx + 1);
  const cur = videoQueue[videoIdx] || {}, others = songs.filter(s => s.vid !== cur.vid);
  if (!others.length) { setStatus("Es gibt noch kein anderes Lied in der Liste."); return; }
  const s = others[Math.floor(Math.random() * others.length)];
  videoQueue.push({ vid: s.vid, title: songName(s) });
  videoGo(videoQueue.length - 1);
}
let videoUserPaused = false;
/* Sprachbefehle, solange ein Lied läuft – ohne KI, sofort (auch mit „Kira“ davor) */
function videoCommand(text) {
  if (!videoIsOpen()) return false;
  const w = norm(S.wakeWord || "Kira");
  const n = norm(text).replace(new RegExp("^(hey |hallo |he )?" + w + "\\b[ ,]*"), "").replace(/\b(bitte|mal|jetzt|doch)\b/g, " ").replace(/\s+/g, " ").trim();
  const ok = t => { setStatus(t); activity(); return true; };
  if (/^(stopp?|stop|aus|ausmachen|mach aus|mach es aus|schalt aus|ende|schluss|halt|genug|aufhoren|hor auf|ruhe|sei still|beenden|fertig)$/.test(n)
    || /^((mach|schalt) )?((die|das|den) )?(musik|video|lied|youtube|fernseher) (aus|stopp|stop|beenden|ausmachen|abschalten)$/.test(n)) { mediaClose(); return ok("Okay."); }
  if (/^(pause|pausieren|anhalten|kurz stopp|warte)$/.test(n)) { try { ytPlayer.pauseVideo(); videoUserPaused = true; } catch (e) {} return ok("⏸ Pause – sag „weiter“."); }
  if (videoUserPaused && /^(weiter|weiterspielen|weiter spielen|play|los|spiel weiter)$/.test(n)) { try { ytPlayer.playVideo(); videoUserPaused = false; } catch (e) {} return ok("▶ Weiter."); }
  if (/^(was anderes|etwas anderes|was andres|ein anderes|ein anderes lied|anderes lied|anderes video|ein anderes video|nachstes|nachstes lied|nachstes video|naechstes|weiter|skip|neues lied|das nachste)$/.test(n)) { videoUserPaused = false; videoOther(); return ok("🔀 Was anderes."); }
  if (/^(nochmal|noch mal|von vorne|nochmal von vorne)$/.test(n)) { try { ytPlayer.seekTo(0, true); ytPlayer.playVideo(); } catch (e) {} return ok("↩️ Von vorne."); }
  if (/^(lauter|viel lauter|mach lauter)$/.test(n) || /^(leiser|viel leiser|mach leiser)$/.test(n)) {
    try { const up = /lauter/.test(n), step = /viel/.test(n) ? 30 : 15, v = Math.max(5, Math.min(100, (ytPlayer.getVolume() || 60) + (up ? step : -step))); ytPlayer.setVolume(v); ytPlayer.unMute(); return ok("🔊 Lautstärke " + v + " %"); } catch (e) { return ok("Lautstärke geht gerade nicht."); }
  }
  return false;
}
function videoTeardown() {
  try { if (ytPlayer) ytPlayer.destroy(); } catch (e) {}
  ytPlayer = null; videoQueue = []; videoDuckSet.clear(); videoDucked = false; videoUserPaused = false;
  if (typeof freezeTimer !== "undefined") clearTimeout(freezeTimer);
  setTimeout(() => { renderWake(); wakeStart(); }, 300);
}
/* Während KIRA zuhört oder spricht, pausiert das Video kurz */
function videoDuck(reason, on) {
  if (!ytPlayer || !videoIsOpen()) return;
  on ? videoDuckSet.add(reason) : videoDuckSet.delete(reason);
  try {
    if (videoDuckSet.size && !videoDucked && ytPlayer.getPlayerState() === 1) { ytPlayer.pauseVideo(); videoDucked = true; }
    else if (!videoDuckSet.size && videoDucked) { videoDucked = false; if (!videoUserPaused && videoIsOpen()) ytPlayer.playVideo(); }
  } catch (e) {}
}

function toolVideo(input, remote) {
  const p = profile(), a = input.action || "play";
  if (a === "list") return { lieder: songs.map(songName) };
  if (a === "stop") { if (videoIsOpen()) mediaClose(); return { gestoppt: true }; }
  if (a === "next") { if (videoIsOpen()) videoNext(); return { ok: true }; }
  if (a === "add" || a === "remove") {
    if (p.kid) return { fehler: "Die Liederliste ändern nur Erwachsene." };
    if (a === "add") {
      const vid = ytId(input.url); if (!vid) return { fehler: "Kein gültiger YouTube-Link" };
      songAdd(vid, input.title || "", input.tag === "weihnachten" || /weihnacht|advent|christkind|nikolo/i.test(input.title || "") ? "weihnachten" : ""); return { gespeichert: input.title || "Video" };
    }
    const s = songFind(input.query || input.title || ""); if (!s) return { fehler: "Nicht in der Liederliste" };
    songs = songs.filter(x => x !== s); songsSave(); return { entfernt: songName(s) };
  }
  let items = [];
  const q = String(input.query || "").trim();
  if (/^(alle|alles|alle lieder|playlist|liederliste|zufall|zufällig|mix|durcheinander)$/i.test(q)) {
    items = songs.slice(); if (/zuf|mix|durch/i.test(q)) items.sort(() => Math.random() - 0.5);
  } else if (input.url) {
    const vid = ytId(input.url); if (!vid) return { fehler: "Kein YouTube-Link" };
    const s = songs.find(x => x.vid === vid);
    if (!s && p.kid && S.kidsSongListOnly) return { fehler: "Kinder hören nur Lieder aus der Liederliste. Mama oder Papa können das Lied hinzufügen." };
    items = [s || { vid, title: String(input.title || "Video").slice(0, 120) }];
  } else items = songPick(q) || [];
  if (!items.length && /weihnacht|advent|christkind|nikolo/i.test(q)) return { gefunden: false, hinweis: "Noch keine Weihnachtslieder in der Liste. Mama oder Papa können welche hinzufügen: in der YouTube-App „Teilen → KIRA“ und „🎄 Weihnachtslied“ wählen." };
  if (!items.length) return {
    gefunden: false, liste: songs.map(songName).slice(0, 40),
    hinweis: p.kid || !p.web ? "Nicht in der Liederliste. Sag freundlich, dass Mama oder Papa das Lied in der YouTube-App mit „Teilen → KIRA“ hinzufügen können."
      : "Nicht in der Liederliste. Du kannst per Websuche einen passenden YouTube-Link suchen und play mit url aufrufen."
  };
  const att = { type: "video", items: items.map(s => ({ vid: s.vid, title: songName(s) })) };
  if (!remote && !videoMayStart()) {
    videoBlocked(att.items, { silent: true });
    const mins = Math.max(1, Math.ceil(videoWaitMs() / 60000));
    if (videoRule() === "day") return { video_pause: true, wieder: "morgen", hinweis: "Elternregel: ein Video pro Tag – heute gab es schon eines. Erkläre lieb und kurz, dass es morgen wieder ein Video gibt, und schlag etwas anderes vor (Geschichte, Ausmalbild, Quiz). Am Bildschirm gibt es einen Knopf, mit dem Mama oder Papa übersteuern können." };
    return { video_pause: true, noch_minuten: mins, hinweis: "Elternregel: höchstens ein Video pro " + videoLimitMin() + " Minuten. Erkläre lieb und kurz, dass das nächste Video in " + mins + " Minuten geht (die Augen brauchen eine Pause), und schlag etwas anderes vor (Geschichte, Ausmalbild, Quiz). Am Bildschirm gibt es einen Knopf, mit dem Mama oder Papa übersteuern können." };
  }
  if (!remote) videoPlay(att.items);
  return Object.assign({ spielt: att.items.map(x => x.title).slice(0, 5), hinweis: "Läuft schon – nichts mehr dazu sagen." }, remote ? { _att: att } : {});
}
/* Ohne KI: „Spiel das Lied vom Wunschknopf“, oder ein YouTube-Link im Text */
function songLocal(text) {
  const vid = ytId(text);
  if (vid) {
    const s = songs.find(x => x.vid === vid);
    newGroup(); add("user", text);
    if (!s && profile().kid && S.kidsSongListOnly) { add("assistant", "Dieses Video ist nicht in der Liederliste."); return true; }
    const it = s || { vid, title: "Video" };
    add("assistant", "🎵 " + songName(it));
    if (!s && !profile().kid) { const row = el("div", "row"); row.appendChild(mediaBtn("➕ In die Liederliste", () => { songAdd(vid, ""); row.remove(); addSystem("🎵 Gespeichert."); })); addEl(row); }
    videoPlay([it]);
    return true;
  }
  const t = norm(text);
  if (!/\b(spiel|spiele|spielen|abspielen|hor|horen|sing|singen|leg|zeig|zeige|mach)\b/.test(t)) return false;
  if (/\b(radio|sender|o3|fm4|o1|kronehit|ausmal\w*|mal|male|malen|bild|bilder|foto|fotos|zeichne\w*|quiz|spiel mit|spielen wir|geschichte)\b/.test(t)) return false;
  let items = null;
  if (/\b(alle|meine|unsere) (lieder|songs)\b|\bliederliste\b/.test(t)) items = songs.slice();
  else items = songPick(text);
  if (items && !items.length) { newGroup(); add("user", text); add("assistant", "🎄 Es sind noch keine Weihnachtslieder in der Liste. Mama oder Papa können welche hinzufügen."); return true; }
  if (!items || !items.length) return false;
  newGroup(); add("user", text); add("assistant", "🎵 " + (items.length > 1 ? items.length + " Lieder" : songName(items[0])));   // nichts ansagen – das Lied startet gleich
  videoPlay(items);
  return true;
}

/* Lieder-Auswahl zum Antippen (für Kinder) */
function songsOpen() {
  const v = mediaOpen("songs", "🎵 Unsere Lieder");
  const grid = el("div", "gallery songs-grid");
  if (!songs.length) grid.append(el("p", "note", "Noch keine Lieder. In der YouTube-App bei einem Video auf „Teilen“ → „KIRA“ tippen."));
  const xmasTime = new Date().getMonth() === 11 || (new Date().getMonth() === 10 && new Date().getDate() > 20);
  const ordered = songs.slice().sort((a, b) => (xmasTime ? (XMAS(b) ? 1 : 0) - (XMAS(a) ? 1 : 0) : 0) || ((a.series || "") > (b.series || "") ? 1 : (a.series || "") < (b.series || "") ? -1 : (a.part || 0) - (b.part || 0)));
  ordered.forEach(s => {
    const c = el("button", "g-item"), img = el("img"); img.src = "https://i.ytimg.com/vi/" + s.vid + "/mqdefault.jpg"; img.alt = ""; img.loading = "lazy";
    c.append(img, el("span", "g-title", (XMAS(s) ? "🎄 " : s.series ? "📖 " : "") + songName(s)));
    c.addEventListener("click", () => videoPlay([s]));
    grid.appendChild(c);
  });
  if (songs.some(XMAS)) v.tools.append(mediaBtn("🎄 Weihnachtslieder", () => videoPlay(songs.filter(XMAS))));
  if (songs.length > 1) v.tools.append(mediaBtn("▶ Alle", () => videoPlay(songs.slice())), mediaBtn("🔀", () => videoPlay(songs.slice().sort(() => Math.random() - 0.5))));
  v.body.appendChild(grid);
}
/* Einstellungen: Liederliste */
function renderSongs() {
  const box = $("songList"); if (!box) return;
  box.innerHTML = "";
  if (!songs.length) { box.append(el("p", "note", "Noch keine Lieder.")); return; }
  songs.forEach(s => {
    const row = el("div", "song-item"), img = el("img"); img.src = "https://i.ytimg.com/vi/" + s.vid + "/default.jpg"; img.alt = ""; img.loading = "lazy";
    const name = el("input"); name.value = s.alias || ""; name.placeholder = s.title || "Name, unter dem die Kinder es rufen";
    name.title = s.title || "";
    name.addEventListener("change", () => { s.alias = name.value.trim(); songsSave(); });
    const info = el("div", "song-info"); info.append(el("div", "song-title", (s.series ? "📖 " + s.series + " · Teil " + s.part + " – " : "") + (s.title || "(Titel wird geladen …)")), name);
    const xm = el("button", "btn" + (XMAS(s) ? " on" : ""), "🎄"); xm.title = "Weihnachtslied"; xm.addEventListener("click", () => { s.tag = XMAS(s) ? "" : "weihnachten"; songsSave(); });
    const play = el("button", "btn", "▶"); play.addEventListener("click", () => { closeSettings(); videoPlay([s], { force: true }); });
    const del = el("button", "btn danger", "🗑"); del.addEventListener("click", () => { songs = songs.filter(x => x !== s); songsSave(); });
    row.append(img, info, xm, play, del);
    box.appendChild(row);
  });
}
async function songShareDialog(url) {
  const vid = ytId(url); if (!vid) return false;
  const name = el("input"); name.placeholder = "z. B. Wunschknopf";
  const v = await dialog("🎵 Lied für KIRA speichern", [el("p", "note", "Unter welchem Namen sollen die Kinder es rufen können? (Optional – der YouTube-Titel geht auch.)"), name],
    [{ label: "Nur abspielen", value: "play" }, { label: "🎄 Weihnachtslied", value: () => "xmas" }, { label: "Speichern", value: () => "save", primary: true }]);
  if (v === "save" || v === "xmas") { songAdd(vid, name.value.trim(), v === "xmas" ? "weihnachten" : ""); addSystem((v === "xmas" ? "🎄 Als Weihnachtslied" : "🎵 In der Liederliste") + " gespeichert" + (name.value.trim() ? ": „" + name.value.trim() + "“" : "") + "."); }
  if (v) videoPlay([songs.find(x => x.vid === vid) || { vid, title: name.value.trim() || "Video" }], { force: true });
  return true;
}

/* ---------------- Kamera direkt in KIRA ----------------
   Früher öffnete das Foto die Kamera-App. Android beendet Chrome dabei oft im Hintergrund
   („zu wenig Speicher für vorherige Operation“) und das Foto geht verloren.
   Jetzt läuft die Kamera in KIRA selbst – kein App-Wechsel. */
let camStream = null;
function camStop() { if (camStream) { camStream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} }); camStream = null; } }
function photoPickFile() { unlockAudio(); $("photoPick").click(); }
async function photoTake() {
  unlockAudio();
  if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) return photoPickFile();
  const v = mediaOpen("camera", "📷 Foto");
  const vid = el("video", "cam-video"); vid.muted = true; vid.playsInline = true; vid.autoplay = true; vid.setAttribute("playsinline", ""); vid.setAttribute("muted", "");
  const hint = el("div", "cam-hint note", "Kamera startet …");
  const shoot = el("button", "cam-shoot"); shoot.title = "Foto machen"; shoot.setAttribute("aria-label", "Foto machen"); shoot.disabled = true;
  const gal = mediaBtn("🖼️ Galerie", () => { mediaClose(); photoPickFile(); });
  const flip = mediaBtn("🔄 Andere Kamera", () => { facing = facing === "environment" ? "user" : "environment"; store.set("camFacing", facing); start(); });
  const row = el("div", "cam-row"); row.append(gal, shoot, flip);
  v.body.append(vid, hint, row);
  let facing = store.get("camFacing", "environment");
  const start = async () => {
    camStop(); shoot.disabled = true;
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      if (mediaKind !== "camera") { st.getTracks().forEach(t => t.stop()); return; }
      camStream = st; vid.srcObject = st;
      await vid.play().catch(() => {});
      vid.classList.toggle("mirror", facing === "user");
      hint.hidden = true; shoot.disabled = false;
      try { const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput"); flip.hidden = cams.length < 2; } catch (e) {}
    } catch (e) {
      hint.hidden = false;
      hint.textContent = e.name === "NotAllowedError" ? "KIRA darf die Kamera noch nicht benutzen. Oben in der Adressleiste auf das Schloss/Einstellungen tippen → Kamera erlauben. Oder ein Foto aus der Galerie nehmen."
        : "Kamera nicht verfügbar (" + (e.message || e.name) + "). Du kannst ein Foto aus der Galerie nehmen.";
    }
  };
  shoot.addEventListener("click", async () => {
    if (!vid.videoWidth) return;
    const sc = Math.min(1, 1568 / Math.max(vid.videoWidth, vid.videoHeight));   // reicht für Claude, spart Speicher
    const c = document.createElement("canvas"); c.width = Math.round(vid.videoWidth * sc); c.height = Math.round(vid.videoHeight * sc);
    c.getContext("2d").drawImage(vid, 0, 0, c.width, c.height);
    v.root.classList.add("flash"); tone(1200, 0.05, 0.15);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
    c.width = c.height = 0;
    mediaClose();
    if (blob) photoSend(blob); else add("error", "⚠️ Foto konnte nicht gespeichert werden.");
  });
  start();
}
document.addEventListener("visibilitychange", () => { if (document.hidden && mediaKind === "camera") mediaClose(); });

/* ---------------- Weihnachtslieder finden ----------------
   KIRA kann YouTube nicht selbst durchsuchen. Hier: bekannte Titel → YouTube-Suche öffnen →
   passendes Video → „Teilen → KIRA“ → „🎄 Weihnachtslied“. */
const XMAS_SUGGEST = [
  ["In der Weihnachtsbäckerei", "Rolf Zuckowski"], ["Lasst uns froh und munter sein", "Nikolo"], ["Kling, Glöckchen", "Kinderlied"],
  ["Schneeflöckchen, Weißröckchen", "Kinderlied"], ["Leise rieselt der Schnee", "Kinderlied"], ["Stille Nacht", "Kinderchor"],
  ["O Tannenbaum", "Kinderlied"], ["Alle Jahre wieder", "Kinderlied"], ["Morgen, Kinder, wird's was geben", "Kinderlied"],
  ["Jingle Bells", "Kinder"], ["Feliz Navidad", ""], ["Rudolph the Red-Nosed Reindeer", "kids"]
];
function xmasFinder() {
  const v = mediaOpen("xmas", "🎄 Weihnachtslieder finden");
  const have = new Set(songs.filter(XMAS).map(s => norm(s.alias || s.title)));
  v.body.appendChild(el("p", "note", "So geht's: bei einem Lied auf „🔎 YouTube“ tippen → passendes Video öffnen → „Teilen“ → „KIRA“ → „🎄 Weihnachtslied“. Am besten am Handy, auf dem KIRA installiert ist."));
  const list = el("div", "xmas-list");
  XMAS_SUGGEST.forEach(([t, who]) => {
    const r = el("div", "xmas-item"), a = el("a", "btn", "🔎 YouTube");
    a.href = "https://www.youtube.com/results?search_query=" + encodeURIComponent(t + " " + who); a.target = "_blank"; a.rel = "noopener";
    r.append(el("span", null, ([...have].some(h => h.includes(norm(t).slice(0, 10))) ? "✅ " : "🎄 ") + t + (who ? " · " + who : "")), a);
    list.appendChild(r);
  });
  v.body.appendChild(list);
}
