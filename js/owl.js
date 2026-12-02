"use strict";
/* ============================================================
   KIRA – die Eule
   Schwebt unten neben dem Mikrofon, fliegt ab und zu von einer Seite
   zur anderen (manchmal in einem großen Bogen über den Bildschirm)
   und zeigt, was KIRA gerade tut: zuhören, nachdenken, sprechen,
   sich freuen, schlafen. Antippen = mit KIRA sprechen.
   ============================================================ */

const OWL = { flyMs: [2600, 4000], gap: [16000, 34000], bigFlight: 0.4 };
const OWL_SVG = `
<svg class="owl-svg" viewBox="-30 -40 260 290" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <radialGradient id="owBody" cx="42%" cy="30%" r="75%"><stop offset="0" stop-color="#48d3b6"/><stop offset=".55" stop-color="#2bb497"/><stop offset="1" stop-color="#1b8f78"/></radialGradient>
    <radialGradient id="owBelly" cx="45%" cy="35%" r="70%"><stop offset="0" stop-color="#c4f2e3"/><stop offset="1" stop-color="#94dcc6"/></radialGradient>
    <radialGradient id="owWing" cx="35%" cy="25%" r="85%"><stop offset="0" stop-color="#2fb699"/><stop offset="1" stop-color="#16806b"/></radialGradient>
    <radialGradient id="owEye" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e1efec"/></radialGradient>
    <clipPath id="owClipL"><circle cx="70" cy="100" r="28"/></clipPath>
    <clipPath id="owClipR"><circle cx="130" cy="100" r="28"/></clipPath>
  </defs>
  <circle class="ow-ring" cx="100" cy="120" r="104" fill="none" stroke="#7c9cff" stroke-width="5"/>
  <g class="ow-perch"><path d="M-6 214 Q100 200 206 214 L206 226 Q100 214 -6 226 Z" fill="#8d6e63"/><path d="M176 210 q14 -18 30 -10 q-12 14 -30 10z" fill="#43a047"/></g>
  <g class="ow-all">
    <g class="ow-feet" fill="#f0a032">
      <ellipse cx="74" cy="204" rx="6.5" ry="8.5"/><ellipse cx="83" cy="206" rx="6.5" ry="8.5"/><ellipse cx="92" cy="204" rx="6.5" ry="8.5"/>
      <ellipse cx="108" cy="204" rx="6.5" ry="8.5"/><ellipse cx="117" cy="206" rx="6.5" ry="8.5"/><ellipse cx="126" cy="204" rx="6.5" ry="8.5"/>
    </g>
    <g class="ow-ear ow-earL"><path d="M44 74 L38 10 Q40 6 46 10 L88 50 Z" fill="#23a487"/></g>
    <g class="ow-ear ow-earR"><path d="M156 74 L162 10 Q160 6 154 10 L112 50 Z" fill="#23a487"/></g>
    <g class="ow-wing ow-wingL"><path d="M40 110 C14 118 8 168 24 198 C38 180 46 152 48 122 Z" fill="url(#owWing)"/></g>
    <g class="ow-wing ow-wingR"><path d="M160 110 C186 118 192 168 176 198 C162 180 154 152 152 122 Z" fill="url(#owWing)"/></g>
    <ellipse cx="100" cy="120" rx="70" ry="82" fill="url(#owBody)"/>
    <ellipse cx="100" cy="154" rx="45" ry="43" fill="url(#owBelly)"/>
    <g fill="none" stroke="#5bbda4" stroke-width="3.2" stroke-linecap="round">
      <path d="M72 140 q8 7 16 0"/><path d="M92 136 q8 7 16 0"/><path d="M112 140 q8 7 16 0"/>
      <path d="M80 158 q8 7 16 0"/><path d="M104 158 q8 7 16 0"/>
      <path d="M90 176 q8 7 16 0"/>
    </g>
    <g class="ow-eyes">
      <circle cx="70" cy="100" r="28" fill="url(#owEye)"/><circle cx="130" cy="100" r="28" fill="url(#owEye)"/>
      <g class="ow-pupils">
        <circle cx="73" cy="103" r="14" fill="#0d3838"/><circle cx="127" cy="103" r="14" fill="#0d3838"/>
        <circle cx="78" cy="96" r="5" fill="#fff"/><circle cx="132" cy="96" r="5" fill="#fff"/>
        <circle cx="69" cy="109" r="2" fill="#fff" opacity=".7"/><circle cx="123" cy="109" r="2" fill="#fff" opacity=".7"/>
      </g>
      <g clip-path="url(#owClipL)"><rect class="ow-lid" x="40" y="70" width="60" height="60" fill="#2aae92"/></g>
      <g clip-path="url(#owClipR)"><rect class="ow-lid" x="100" y="70" width="60" height="60" fill="#2aae92"/></g>
    </g>
    <g class="ow-closed" fill="none" stroke="#0d3838" stroke-width="4.5" stroke-linecap="round">
      <path d="M52 104 Q70 116 88 104"/><path d="M112 104 Q130 116 148 104"/>
    </g>
    <g class="ow-joy" fill="none" stroke="#0d3838" stroke-width="5.5" stroke-linecap="round">
      <path d="M54 108 Q70 88 86 108"/><path d="M114 108 Q130 88 146 108"/>
    </g>
    <g class="ow-cheeks" fill="#ff8fa3" opacity=".0"><ellipse cx="52" cy="128" rx="9" ry="5"/><ellipse cx="148" cy="128" rx="9" ry="5"/></g>
    <g class="ow-beak">
      <ellipse class="ow-mouth" cx="100" cy="133" rx="7" ry="6" fill="#7a2f17"/>
      <path class="ow-jaw" d="M93 130 Q100 142 107 130 Z" fill="#d98325"/>
      <path class="ow-upper" d="M90 122 Q100 118 110 122 Q104 132 100 138 Q96 132 90 122 Z" fill="#f5a63d"/>
    </g>
  </g>
  <g class="ow-think" fill="#fff"><circle cx="162" cy="22" r="6"/><circle cx="180" cy="4" r="8.5"/><circle cx="202" cy="-18" r="11"/></g>
  <g class="ow-zzz" fill="#cfe2ff" font-family="system-ui,sans-serif" font-weight="800">
    <text x="150" y="30" font-size="22">z</text><text x="170" y="6" font-size="30">z</text><text x="194" y="-20" font-size="38">Z</text>
  </g>
  <g class="ow-spark" fill="#ffd54a">
    <path d="M10 20 l6 -16 l6 16 l16 6 l-16 6 l-6 16 l-6 -16 l-16 -6z"/><path d="M188 52 l4 -11 l4 11 l11 4 l-11 4 l-4 11 l-4 -11 l-11 -4z"/>
    <path d="M-6 150 l4 -10 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4z"/><path d="M200 160 l5 -13 l5 13 l13 5 l-13 5 l-5 13 l-5 -13 l-13 -5z"/>
  </g>
  <g class="ow-notes" fill="#ffe08a" font-family="system-ui,sans-serif" font-size="30"><text x="168" y="40">♪</text><text x="-14" y="60">♫</text></g>
</svg>`;

let owl = null, owlForce = null;   // owlForce: Zustand erzwingen (Vorschau/Test)
function owlEnabled() { return S.owl !== false && S.deviceRole !== "phone"; }
function owlBuild() {
  const w = el("div", "owl s-idle"); w.id = "owl";
  w.innerHTML = '<div class="owl-shadow"></div><div class="owl-float">' + OWL_SVG + '</div><div class="owl-bubble" hidden></div>';
  w.title = "KIRA – antippen zum Sprechen, schnell mehrmals tippen kitzelt";
  w.addEventListener("click", owlTap);
  document.body.appendChild(w);
  owl = { el: w, x: -300, y: -300, side: "R", flight: null, nextFly: Date.now() + 9000, nextSnack: Date.now() + 90000, state: "", cheer: 0, eatUntil: 0, holdUntil: 0, look: 0, shown: false, size: 140, taps: [], tapTimer: null };
}
function owlChirp() { tone(988, 0.09, 0.22); setTimeout(() => tone(784, 0.14, 0.22), 110); }
function owlSay(text, voice) {
  if (!owl) return;
  const b = owl.el.querySelector(".owl-bubble");
  b.textContent = text; b.hidden = false; clearTimeout(owl.bubbleT);
  owl.bubbleT = setTimeout(() => { b.hidden = true; }, 2600);
  if (voice && !busy && !listening && !micPending && !speaking) speak(text);
}
const OWL_TICKLE = ["Hihi! Das kitzelt!", "Hahaha, nicht so doll!", "Huhu, hihi!", "Hihi, das kitzelt am Bauch!"];
/* Antippen: einmal = sprechen, zweimal = Looping, mehrmals = kitzeln */
function owlTap(e) {
  e.stopPropagation(); unlockAudio(); activity();
  if (!owl || owl.flight) return;
  owl.taps.push(Date.now());
  clearTimeout(owl.tapTimer);
  owl.tapTimer = setTimeout(() => {
    const n = owl.taps.length; owl.taps = [];
    if (n >= 3) {
      owl.el.classList.remove("tickle"); void owl.el.offsetWidth; owl.el.classList.add("tickle");
      setTimeout(() => owl.el.classList.remove("tickle"), 1600);
      owlCheer(1800); owlChirp(); owlSay(OWL_TICKLE[Math.floor(Math.random() * OWL_TICKLE.length)], true);
    } else if (n === 2) {
      owl.el.classList.remove("loop"); void owl.el.offsetWidth; owl.el.classList.add("loop");
      setTimeout(() => owl.el.classList.remove("loop"), 1100);
      owlCheer(1200); owlChirp(); owlSay("Wuiii!");
    } else {
      owlChirp(); $("micBtn").click();
    }
  }, 380);
}

/* Wo darf die Eule sein? Unten links/rechts neben den Knöpfen; über Bildern und Uhr in den Ecken */
function owlSpots() {
  const vw = innerWidth, vh = innerHeight, big = (a, b, c) => Math.min(c, Math.max(b, a));
  if (mediaEl && mediaKind) { const s = big(vh * 0.22, 100, 180); return { size: s, L: { x: 14, y: vh - s * 1.12 - 8 }, R: { x: vw - s - 14, y: vh - s * 1.12 - 8 }, fixed: "L" }; }
  if (dashIsOpen()) { const s = big(vh * 0.24, 110, 190); return { size: s, L: { x: 24, y: vh - s * 1.12 - 20 }, R: { x: vw - s - 24, y: vh - s * 1.12 - 20 } }; }
  const f = document.querySelector("footer"), c = document.querySelector(".controls");
  if (!f || !c) return null;
  const fr = f.getBoundingClientRect(), cr = c.getBoundingClientRect();
  let s = big(fr.height * 0.95, 96, 175);
  const room = Math.min(cr.left - fr.left, fr.right - cr.right) - 12;
  if (room < s) s = room;
  if (s < 90) {                                              // schmaler Bildschirm: über der Fußleiste rechts
    s = 88;
    return { size: s, L: { x: fr.left + 8, y: fr.top - s * 1.05 }, R: { x: fr.right - s - 8, y: fr.top - s * 1.05 }, fixed: "R" };
  }
  const y = cr.bottom - s * 1.08;
  return { size: s, L: { x: (fr.left + cr.left) / 2 - s / 2, y }, R: { x: (cr.right + fr.right) / 2 - s / 2, y } };
}

function owlStateNow() {
  if (!owlEnabled() || document.hidden) return "hidden";
  if (owlForce) return owlForce;
  if (["video", "camera"].includes(mediaKind) || document.body.classList.contains("print-media")) return "hidden";
  if ($("settings").classList.contains("open") || $("dialog").classList.contains("open")) return "hidden";
  if ((typeof goodnightAsleep === "function" && goodnightAsleep()) || $("dash").classList.contains("sleeping")) return "sleep";
  if (listening || micPending || wakeCapture || (typeof wakeFollowActive === "function" && wakeFollowActive())) return "listen";
  if (Date.now() < owl.eatUntil) return "eat";
  if (speaking) return "speak";
  if (busy) return "think";
  if (Date.now() < owl.cheer) return "happy";
  if (typeof lullabyPlaying === "function" && lullabyPlaying()) return "music";
  if (typeof nightSleepNow === "function" && nightSleepNow() && Date.now() - lastActivity > 120000) return "sleep";
  return "idle";
}
function owlCheer(ms) { if (owl) owl.cheer = Date.now() + (ms || 2500); }

function owlPlace(x, y, tilt) {
  owl.x = x; owl.y = y;
  owl.el.style.transform = "translate3d(" + Math.round(x) + "px," + Math.round(y) + "px,0) rotate(" + (tilt || 0).toFixed(1) + "deg)";
}
/* Jede Bewegung ist ein Flug – mit Flügelschlag */
function owlFly(to, big, done) {
  const from = { x: owl.x, y: owl.y }, dist = Math.hypot(to.x - from.x, to.y - from.y);
  if (dist < 3) { if (done) done(); return; }
  const dur = big ? Math.min(OWL.flyMs[1], Math.max(OWL.flyMs[0], dist * 4.5)) : Math.min(3200, Math.max(650, dist * 4));
  const arc = big ? Math.max(120, Math.min(innerHeight * 0.55, from.y - 60)) : Math.min(90, 10 + dist * 0.12);
  owl.flight = { from, to, t0: performance.now(), dur, arc, dir: Math.sign(to.x - from.x) || 1, done };
  owl.el.classList.add("flying");
  requestAnimationFrame(owlFrame);
}
function owlFrame(now) {
  const f = owl && owl.flight; if (!f) return;
  const t = Math.min(1, (now - f.t0) / f.dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const x = f.from.x + (f.to.x - f.from.x) * e;
  const y = f.from.y + (f.to.y - f.from.y) * e - Math.sin(Math.PI * t) * f.arc + Math.sin(t * Math.PI * 6) * 5;
  owlPlace(x, y, f.dir * Math.min(16, Math.abs(f.to.x - f.from.x) / 20) * Math.sin(Math.PI * t));
  if (t < 1) { requestAnimationFrame(owlFrame); return; }
  owl.flight = null; owl.el.classList.remove("flying");
  owlPlace(f.to.x, f.to.y, 0);
  if (f.done) f.done();
}

function owlTick() {
  if (!owl) { if (!owlEnabled()) return; owlBuild(); }
  const st = owlStateNow(), w = owl.el;
  if (st === "hidden") { w.classList.add("off"); owl.shown = false; if (snack && !snack.drag) snackRemove(); return; }
  const sp = owlSpots(); if (!sp) return;
  if (st !== owl.state) { w.className = w.className.replace(/\bs-\w+/g, "").trim() + " s-" + st; owl.state = st; }
  owl.size = sp.size;
  w.style.setProperty("--owl", sp.size + "px");
  if (sp.fixed) owl.side = sp.fixed;
  const target = sp[owl.side];
  if (!owl.shown) {                                          // erscheinen: von der Seite hereinfliegen
    owl.shown = true; w.classList.remove("off");
    owlPlace(owl.side === "R" ? innerWidth + 40 : -sp.size - 40, target.y - 80, 0);
    owlFly(target, false); return;
  }
  snackTick(st);
  if (owl.flight || Date.now() < owl.holdUntil) return;
  // Leerlauf: ab und zu auf die andere Seite fliegen
  if (st === "idle" && !sp.fixed && !snack && Date.now() > owl.nextFly && Date.now() - lastActivity > 4000) {
    owl.side = owl.side === "L" ? "R" : "L";
    owl.nextFly = Date.now() + OWL.gap[0] + Math.random() * (OWL.gap[1] - OWL.gap[0]);
    owlFly(sp[owl.side], Math.random() < OWL.bigFlight);
    return;
  }
  if (Math.abs(owl.x - target.x) > 3 || Math.abs(owl.y - target.y) > 3) owlFly(target, false);
  // Umherschauen (oder zum Futter schauen)
  if (snack) owlLookAt(snack.x, snack.y);
  else if (st === "idle" && Date.now() > owl.look) {
    owl.look = Date.now() + 2500 + Math.random() * 4000;
    const r = Math.random();
    w.style.setProperty("--lx", (r < 0.33 ? -5 : r < 0.66 ? 5 : 0) + "px");
    w.style.setProperty("--ly", (Math.random() < 0.3 ? -3 : 1) + "px");
  }
}
function owlLookAt(x, y) {
  const cx = owl.x + owl.size / 2, cy = owl.y + owl.size * 0.4, d = Math.hypot(x - cx, y - cy) || 1;
  owl.el.style.setProperty("--lx", ((x - cx) / d * 6).toFixed(1) + "px");
  owl.el.style.setProperty("--ly", ((y - cy) / d * 6).toFixed(1) + "px");
}

/* ---------------- Futter-Spiel: ab und zu taucht etwas zu essen auf ---------------- */
const SNACKS = [["🫐", "Heidelbeeren", "Heidelbeeren"], ["🍓", "Erdbeere", "eine Erdbeere"], ["🍪", "Keks", "ein Keks"], ["🍎", "Apfel", "ein Apfel"], ["🍌", "Banane", "eine Banane"],
  ["🥨", "Brezel", "eine Brezel"], ["🍒", "Kirschen", "Kirschen"], ["🥕", "Karotte", "eine Karotte"], ["🌰", "Nuss", "eine Nuss"], ["🧁", "Muffin", "ein Muffin"]];
const SNACK = { every: [150000, 420000], selfEat: 45000, full: 4, fullPause: 3600000 };
let snack = null;
let owlFed = store.get("owlFed", { day: "", n: 0, recent: [] });
function snackAllowed() {
  return S.owlGame !== false && owl && owl.state === "idle" && !mediaKind && !dashIsOpen() && !(typeof gn !== "undefined" && gn) &&
    !(typeof nightSleepNow === "function" && nightSleepNow()) && !$("settings").classList.contains("open");
}
function snackTick(st) {
  if (snack) {
    if (!snack.drag && st === "idle" && Date.now() - snack.born > SNACK.selfEat && !owl.flight) owlFetch();   // keiner füttert → selbst holen
    return;
  }
  if (Date.now() > owl.nextSnack && snackAllowed()) snackSpawn();
}
function snackSpawn(kind) {
  const c = $("chat").getBoundingClientRect();
  const k = kind ? SNACKS.find(x => x[0] === kind) || SNACKS[0] : SNACKS[Math.floor(Math.random() * SNACKS.length)];
  const e = el("div", "owl-snack", k[0]); e.title = k[1] + " – zu KIRA ziehen!";
  const x = c.left + 60 + Math.random() * Math.max(40, c.width - 200), y = c.top + 50 + Math.random() * Math.max(40, c.height - 200);
  snack = { el: e, kind: k, x, y, born: Date.now(), drag: null };
  snackPos(x, y);
  e.addEventListener("pointerdown", snackDown);
  e.addEventListener("pointermove", snackMove);
  e.addEventListener("pointerup", snackUp);
  e.addEventListener("pointercancel", snackUp);
  document.body.appendChild(e);
  owl.nextSnack = Date.now() + SNACK.every[0] + Math.random() * (SNACK.every[1] - SNACK.every[0]);
  if (owl.state === "idle") owlSay(["Oh, " + k[2] + "!", "Mmh, was ist das?", "Ich hab Hunger!"][Math.floor(Math.random() * 3)]);
  return snack;
}
function snackPos(x, y) { snack.x = x; snack.y = y; snack.el.style.transform = "translate3d(" + Math.round(x - 36) + "px," + Math.round(y - 36) + "px,0)"; }
function snackRemove() { if (!snack) return; snack.el.remove(); snack = null; }
function owlBeak() { return { x: owl.x + owl.size / 2, y: owl.y + owl.size * 0.62 }; }
function snackNear() { const b = owlBeak(); return Math.hypot(snack.x - b.x, snack.y - b.y) < owl.size * 0.75; }
function snackDown(e) {
  if (!snack || owl.flight) return;
  e.preventDefault(); e.stopPropagation(); unlockAudio(); activity();
  snack.drag = { sx: e.clientX, sy: e.clientY, ox: snack.x - e.clientX, oy: snack.y - e.clientY, moved: false };
  snack.el.classList.add("drag");
  try { snack.el.setPointerCapture(e.pointerId); } catch (err) {}
}
function snackMove(e) {
  const d = snack && snack.drag; if (!d) return;
  if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 8) d.moved = true;
  snackPos(e.clientX + d.ox, e.clientY + d.oy);
  owlLookAt(snack.x, snack.y);
  owl.el.classList.toggle("yum", snackNear());
  activity();
}
function snackUp(e) {
  const d = snack && snack.drag; if (!d) return;
  snack.drag = null; snack.el.classList.remove("drag"); owl.el.classList.remove("yum");
  if (!d.moved) { owlFetch(); return; }                     // nur angetippt → KIRA fliegt hin
  if (snackNear()) snackEat();
}
/* KIRA fliegt zum Futter, frisst es und fliegt zurück */
function owlFetch() {
  if (!snack || owl.flight) return;
  owl.holdUntil = Date.now() + 15000;
  owlFly({ x: snack.x - owl.size / 2, y: snack.y - owl.size * 0.62 }, false, () => { snackEat(); owl.holdUntil = Date.now() + 1900; });
}
function snackEat() {
  const s = snack; if (!s) return;
  snack = null;
  const b = owlBeak();
  s.el.classList.add("eaten");
  s.el.style.transform = "translate3d(" + Math.round(b.x - 36) + "px," + Math.round(b.y - 36) + "px,0) scale(.15)";
  setTimeout(() => s.el.remove(), 450);
  owl.eatUntil = Date.now() + 1500;
  tone(330, 0.06, 0.2); setTimeout(() => tone(392, 0.06, 0.2), 160); setTimeout(() => tone(330, 0.06, 0.2), 320);
  const today = todayIso();
  if (owlFed.day !== today) owlFed = { day: today, n: 0, recent: [] };
  owlFed.n++; owlFed.recent = owlFed.recent.filter(t => Date.now() - t < 1800000).concat(Date.now());
  store.set("owlFed", owlFed);
  const full = owlFed.recent.length >= SNACK.full;
  if (full) owl.nextSnack = Date.now() + SNACK.fullPause;
  const said = full ? "Uff, ich bin pappsatt! Danke schön!" : s.kind[0] === "🫐" ? "Heidelbeeren! Mein Lieblingsessen! Danke!" :
    ["Mmh, lecker! Danke!", "Mjam mjam, das war gut!", "Danke schön! Huhu!", "Lecker, " + s.kind[1] + "!"][Math.floor(Math.random() * 4)];
  setTimeout(() => { owlCheer(2200); owlSay(said, true); }, 1400);
}

setInterval(owlTick, 250);
window.addEventListener("resize", () => { if (owl && !owl.flight) owl.look = 0; });
