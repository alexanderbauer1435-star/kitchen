"use strict";
/* ============================================================
   KIRA – Ruhemodus-Dashboard (Uhr, Wetter, Timer, Liste, Kalender, Fotos)
   ============================================================ */

let dashWeather = { at: 0, data: null }, dashPhotos = [], dashPhotoIdx = 0, dashPhotoTimer = null, dashFlip = false, dashSince = 0;

function dashIsOpen() { return $("dash").classList.contains("open"); }

async function dashOpen() {
  if (dashIsOpen()) return;
  $("dash").classList.add("open");
  $("dash").classList.remove("sleeping");
  dashSince = Date.now();
  wakePause();
  renderDashClock(); renderDashTimers(); renderDashShop(); renderDashPlan(); renderDashCalendar(); renderNotes(); renderCalendar(); applyNight();
  motionStart();
  refreshDashWeather();
  await loadDashPhotos();
  nextPhoto();
}
function dashClose() {
  if (!dashIsOpen()) return;
  $("dash").classList.remove("open", "sleeping");
  motionStop();
  clearInterval(dashPhotoTimer); dashPhotoTimer = null;
  dashPhotos.forEach(u => URL.revokeObjectURL(u)); dashPhotos = [];
  ["dashPhotoA", "dashPhotoB"].forEach(id => { $(id).classList.remove("show"); $(id).removeAttribute("src"); });
  activity();
}
$("dash").addEventListener("click", () => { if ($("dash").classList.contains("sleeping")) dashWake(); else dashClose(); });
function dashWake() { dashSince = Date.now(); $("dash").classList.remove("sleeping"); applyNight(); }

/* Leerlauf erkennen */
["pointerdown", "keydown", "touchstart"].forEach(ev => document.addEventListener(ev, activity, { passive: true }));
setInterval(() => {
  renderSide();
  if (dashIsOpen()) {
    renderDashClock(); applyNight();
    if (Date.now() - dashWeather.at > 20 * 60000) refreshDashWeather();
    const sl = Number(S.sleepMinutes) || 0;
    if (sl > 0 && !$("dash").classList.contains("sleeping") && Date.now() - Math.max(dashSince, motionLast) > sl * 60000) $("dash").classList.add("sleeping");
    return;
  }
  const idle = Number(S.idleMinutes) || 0;
  if (idle > 0 && !busy && !listening && !micPending && !speaking && !wakeCapture && !recipeIsOpen() && !(typeof goodnightOn === "function" && goodnightOn()) &&
      !(typeof brush !== "undefined" && brush) && !["story", "brush", "night", "color", "video"].includes(mediaKind) &&
      !$("settings").classList.contains("open") && !$("dialog").classList.contains("open") && !$("shop").classList.contains("open") &&
      ![...timers.values()].some(t => t.done) && Date.now() - lastActivity > idle * 60000) {
    dashOpen();
  }
}, 1000);

function renderDashClock() {
  const now = new Date();
  $("dClock").textContent = now.toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" });
  $("dDate").textContent = now.toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long" });
  $("dHint").textContent = S.wakeEnabled ? "Sag „" + (S.wakeWord || "Kira") + "“ oder tippe zum Aufwecken" : "Tippen zum Aufwecken";
}
async function refreshDashWeather() {
  try {
    const w = await fetchWeather(S.location, 4);
    dashWeather = { at: Date.now(), data: w };
  } catch (e) { dashWeather.at = Date.now() - 15 * 60000; }
  renderDashWeather(); renderSide();
}
function renderDashWeather() {
  const box = $("dWeather"); box.innerHTML = "";
  const w = dashWeather.data; if (!w) return;
  const [emo, desc] = wmo(w.current.weather_code);
  const now = el("div");
  now.append(el("div", "big", emo + " " + Math.round(w.current.temperature_2m) + "°"), el("div", null, desc + " · " + w.shortName));
  const days = el("div", "days");
  w.daily.time.slice(1, 4).forEach((dt, j) => {
    const i = j + 1, d = el("div");
    d.append(el("div", null, dayLabel(dt, i)), el("div", null, wmo(w.daily.weather_code[i])[0]),
      el("div", null, Math.round(w.daily.temperature_2m_max[i]) + "° / " + Math.round(w.daily.temperature_2m_min[i]) + "°"));
    days.appendChild(d);
  });
  box.append(now, days);
}
function renderDashTimers() {
  const targets = [];
  if (dashIsOpen()) targets.push($("dTimers"));
  if (sideVisible()) targets.push($("sTimers"));
  for (const box of targets) {
    // Nur neu aufbauen, wenn sich Timer oder ihr Zustand ändern – sonst nur die Zeit aktualisieren,
    // damit Fingertipps auf ✕ nicht verloren gehen.
    const key = [...timers].map(([id, t]) => id + (t.done ? "d" : "")).join(",");
    if (box.dataset.key !== key) {
      box.dataset.key = key; box.innerHTML = "";
      for (const [id, t] of timers) {
        const n = el("div", "timer" + (t.done ? " ringing" : "")); n.dataset.id = id;
        const x = el("button", null, "✕"); x.title = "Timer beenden";
        x.addEventListener("click", ev => { ev.stopPropagation(); removeTimer(id); });
        if (t.done) n.addEventListener("click", ev => { ev.stopPropagation(); removeTimer(id); });
        n.append(el("span", "tl", "⏲ " + t.label), el("span", "tt", ""), x);
        box.appendChild(n);
      }
    }
    for (const n of box.children) {
      const t = timers.get(Number(n.dataset.id)); if (!t) continue;
      const txt = t.done ? "Fertig!" : fmtTime(Math.max(0, Math.ceil((t.end - Date.now()) / 1000)));
      const tt = n.querySelector(".tt"); if (tt.textContent !== txt) tt.textContent = txt;
    }
  }
}
function renderDashPlan() {
  const p = $("dPlan"), r = $("dRem");
  const items = [0, 1].map(i => todayIso(i)).filter(d => plan[d]);
  p.hidden = !items.length; p.innerHTML = "";
  if (items.length) { p.appendChild(el("h3", null, "🍽 Essen")); const ul = el("ul"); items.forEach(d => ul.appendChild(el("li", null, dayName(d) + ": " + plan[d]))); p.appendChild(ul); }
  const exp = pantryExpiring(1);
  if (exp.length) { if (p.hidden) { p.hidden = false; } p.appendChild(el("h3", null, "⚠️ Läuft ab")); const ul2 = el("ul"); exp.slice(0, 3).forEach(i => ul2.appendChild(el("li", null, i.name + " · " + expiryText(i.expires)))); p.appendChild(ul2); }
  const rem = reminders.filter(x => !x.fired && x.at - Date.now() < 36 * 3600e3).slice(0, 3);
  r.hidden = !rem.length; r.innerHTML = "";
  if (rem.length) { r.appendChild(el("h3", null, "🔔 Erinnerungen")); const ul = el("ul"); rem.forEach(x => ul.appendChild(el("li", null, fmtWhen(x.at).replace(/^Heute /, "") + " · " + x.text))); r.appendChild(ul); }
}

/* ---------------- Seitenleiste (Querformat) ---------------- */
function sideVisible() { return document.body.classList.contains("split") && getComputedStyle($("side")).display !== "none"; }
let sideWeatherAsked = 0;
function renderSide() {
  if (!sideVisible()) return;
  if (typeof renderNotes === "function") { renderNotes(); renderCalendar(); }
  const now = new Date();
  $("sClock").textContent = now.toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" });
  $("sDate").textContent = now.toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long" });
  // Wetter
  const w = dashWeather.data, sw = $("sWeather");
  if (!w && Date.now() - sideWeatherAsked > 10 * 60000) { sideWeatherAsked = Date.now(); refreshDashWeather(); }
  if (w && Date.now() - dashWeather.at > 30 * 60000 && Date.now() - sideWeatherAsked > 10 * 60000) { sideWeatherAsked = Date.now(); refreshDashWeather(); }
  sw.hidden = !w;
  if (w) {
    const [emo, desc] = wmo(w.current.weather_code);
    sw.innerHTML = "";
    const r3 = el("div", "row3");
    w.daily.time.slice(1, 4).forEach((dt, j) => r3.appendChild(el("span", null, dayLabel(dt, j + 1) + " " + wmo(w.daily.weather_code[j + 1])[0] + " " + Math.round(w.daily.temperature_2m_max[j + 1]) + "°")));
    sw.append(el("div", "big", emo + " " + Math.round(w.current.temperature_2m) + "°"), el("div", "sub", desc + " · " + w.shortName), r3);
  }
  // Erinnerungen
  const rem = reminders.filter(x => !x.fired).slice(0, 3), sr = $("sReminders");
  sr.hidden = !rem.length; sr.innerHTML = "";
  if (rem.length) { sr.appendChild(el("h3", null, "🔔 Erinnerungen")); const ul = el("ul"); rem.forEach(x => ul.appendChild(el("li", null, fmtWhen(x.at) + " · " + x.text))); sr.appendChild(ul); }
  // Läuft bald ab
  const exp = pantryExpiring(2), se = $("sPantry");
  se.hidden = !exp.length; se.innerHTML = "";
  if (exp.length) { se.appendChild(el("h3", null, "⚠️ Läuft bald ab")); const ul = el("ul"); exp.slice(0, 5).forEach(i => ul.appendChild(el("li", null, i.name + " · " + expiryText(i.expires)))); se.appendChild(ul); }
  // Radio
  const sr2 = $("sRadio");
  sr2.hidden = !radioNow;
  if (radioNow) {
    const key = radioNow.name + "|" + radioEl.paused + "|" + S.radioVolume;
    if (sr2.dataset.key !== key) {
      sr2.dataset.key = key; sr2.innerHTML = "";
      const row = el("div", "radio-row");
      const mk = (t, title, fn) => { const b = el("button", null, t); b.title = title; b.addEventListener("click", e => { e.stopPropagation(); fn(); }); return b; };
      row.append(el("span", "rn", radioNow.name + (radioEl.paused ? " · Pause" : "")), mk(radioEl.paused ? "▶" : "⏸", "Pause/Weiter", radioToggle),
        mk("−", "Leiser", () => radioVolume(-0.1)), el("span", "rv", Math.round((Number(S.radioVolume) || 0.6) * 100) + "%"), mk("＋", "Lauter", () => radioVolume(0.1)), mk("✕", "Radio aus", radioStop));
      sr2.append(el("h3", null, "📻 Radio"), row);
    }
  }
  // Wochenplan
  const days = [0, 1, 2].map(i => todayIso(i)), sp = $("sPlan");
  sp.hidden = false; sp.innerHTML = "";
  sp.appendChild(el("h3", null, "🗓 Wochenplan"));
  const pul = el("ul");
  if (days.some(d => plan[d])) days.forEach(d => pul.appendChild(el("li", null, dayName(d) + ": " + (plan[d] || "–"))));
  else pul.appendChild(el("li", "sub", "Noch nichts geplant – tippen zum Planen"));
  sp.appendChild(pul);
  // Einkaufsliste
  const open = shop.filter(i => !i.done), ss = $("sShop");
  ss.hidden = false; ss.innerHTML = "";
  ss.appendChild(el("h3", null, "🛒 Einkaufsliste (" + open.length + ")"));
  const sul = el("ul");
  if (!open.length) sul.appendChild(el("li", "sub", "leer"));
  open.slice(0, 8).forEach(i => sul.appendChild(el("li", null, "• " + i.text)));
  if (open.length > 8) sul.appendChild(el("li", "sub", "… und " + (open.length - 8) + " weitere"));
  ss.appendChild(sul);
}
$("sShop").addEventListener("click", () => openDrawer("shop"));
$("sPlan").addEventListener("click", () => openDrawer("plan"));
$("sReminders").addEventListener("click", () => openDrawer("remind"));
$("sPantry").addEventListener("click", () => openDrawer("pantry"));
$("sRadio").addEventListener("click", () => {});
$("sWeather").addEventListener("click", () => routeInput("Wie ist das Wetter?"));
window.addEventListener("resize", () => { renderSide(); renderDashTimers(); });
function renderDashShop() {
  const box = $("dShop"); if (!box) return;
  const open = shop.filter(i => !i.done);
  box.innerHTML = "";
  box.hidden = !open.length;
  if (!open.length) return;
  box.appendChild(el("h3", null, "🛒 Einkaufsliste (" + open.length + ")"));
  const ul = el("ul");
  open.slice(0, 7).forEach(i => ul.appendChild(el("li", null, i.text)));
  if (open.length > 7) ul.appendChild(el("li", null, "… und " + (open.length - 7) + " weitere"));
  box.appendChild(ul);
}
function renderDashCalendar() {
  const url = (S.calendarUrl || "").trim();
  const ok = /^https:\/\/calendar\.google\.com\//.test(url);
  $("dCal").hidden = !ok;
  if (ok) {
    let u = url;
    if (!/mode=/.test(u)) u += (u.includes("?") ? "&" : "?") + "mode=AGENDA";
    if (!/showTitle=/.test(u)) u += "&showTitle=0&showPrint=0&showTabs=0&showCalendars=0&showTz=0";
    if ($("dCalFrame").src !== u) $("dCalFrame").src = u;
  }
}
function inNight() {
  if (!S.nightDim) return false;
  const h = new Date().getHours(), a = Number(S.nightFrom), b = Number(S.nightTo);
  return a > b ? (h >= a || h < b) : (h >= a && h < b);
}
function applyNight() { $("dNight").style.opacity = inNight() ? "0.7" : "0"; }

/* ---------------- Fotos (IndexedDB, bleiben auf dem Tablet) ---------------- */
async function photoTx(mode, fn) { return idbReq("photos", mode, fn); }
async function photoCount() { try { return await photoTx("readonly", st => st.count()); } catch (e) { return 0; } }
async function photoAll() { try { return await photoTx("readonly", st => st.getAll()); } catch (e) { return []; } }
async function photoClear() { try { await photoTx("readwrite", st => st.clear()); } catch (e) {} }
async function photoAddFiles(files) {
  let n = 0;
  for (const f of files) {
    try { const blob = await resizeImage(f, 1920, 0.85); await photoTx("readwrite", st => st.add(blob)); n++; } catch (e) {}
  }
  return n;
}
function resizeImage(file, max, quality) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob(b => b ? res(b) : rej(new Error("Bild konnte nicht verarbeitet werden")), "image/jpeg", quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Bild konnte nicht gelesen werden")); };
    img.src = url;
  });
}
async function loadDashPhotos() {
  const blobs = await photoAll();
  dashPhotos = blobs.map(b => URL.createObjectURL(b));
  for (let i = dashPhotos.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [dashPhotos[i], dashPhotos[j]] = [dashPhotos[j], dashPhotos[i]]; }
  dashPhotoIdx = 0;
  clearInterval(dashPhotoTimer);
  if (dashPhotos.length > 1) dashPhotoTimer = setInterval(nextPhoto, Math.max(5, Number(S.photoSeconds) || 30) * 1000);
}
function nextPhoto() {
  if (!dashPhotos.length || !dashIsOpen()) return;
  const show = dashFlip ? $("dashPhotoA") : $("dashPhotoB"), hide = dashFlip ? $("dashPhotoB") : $("dashPhotoA");
  dashFlip = !dashFlip;
  show.onload = () => { show.classList.add("show"); hide.classList.remove("show"); };
  show.src = dashPhotos[dashPhotoIdx++ % dashPhotos.length];
}
