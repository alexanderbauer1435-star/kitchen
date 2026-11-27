"use strict";
/* ============================================================
   KIRA – Ruhemodus-Dashboard (Uhr, Wetter, Timer, Liste, Kalender, Fotos)
   ============================================================ */

let dashWeather = { at: 0, data: null }, dashPhotos = [], dashPhotoIdx = 0, dashPhotoTimer = null, dashFlip = false;

function dashIsOpen() { return $("dash").classList.contains("open"); }

async function dashOpen() {
  if (dashIsOpen()) return;
  $("dash").classList.add("open");
  wakePause();
  renderDashClock(); renderDashTimers(); renderDashShop(); renderDashCalendar(); applyNight();
  refreshDashWeather();
  await loadDashPhotos();
  nextPhoto();
}
function dashClose() {
  if (!dashIsOpen()) return;
  $("dash").classList.remove("open");
  clearInterval(dashPhotoTimer); dashPhotoTimer = null;
  dashPhotos.forEach(u => URL.revokeObjectURL(u)); dashPhotos = [];
  ["dashPhotoA", "dashPhotoB"].forEach(id => { $(id).classList.remove("show"); $(id).removeAttribute("src"); });
  activity();
}
$("dash").addEventListener("click", () => { dashClose(); });

/* Leerlauf erkennen */
["pointerdown", "keydown", "touchstart"].forEach(ev => document.addEventListener(ev, activity, { passive: true }));
setInterval(() => {
  if (dashIsOpen()) { renderDashClock(); applyNight(); if (Date.now() - dashWeather.at > 20 * 60000) refreshDashWeather(); return; }
  const idle = Number(S.idleMinutes) || 0;
  if (idle > 0 && !busy && !listening && !speaking && !wakeCapture && !recipeIsOpen() &&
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
  renderDashWeather();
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
  if (!dashIsOpen()) return;
  const box = $("dTimers"); box.innerHTML = "";
  for (const [, t] of timers) {
    const n = el("div", "timer" + (t.done ? " ringing" : ""));
    n.append(el("span", "tl", "⏲ " + t.label), el("span", "tt", t.done ? "Fertig!" : fmtTime(Math.max(0, Math.ceil((t.end - Date.now()) / 1000)))));
    box.appendChild(n);
  }
}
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
function photoDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("kira", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("photos", { autoIncrement: true });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function photoTx(mode, fn) {
  const db = await photoDb();
  return new Promise((res, rej) => {
    const tx = db.transaction("photos", mode), st = tx.objectStore("photos");
    const out = fn(st);
    tx.oncomplete = () => res(out && out.result !== undefined ? out.result : out); tx.onerror = () => rej(tx.error);
  });
}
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
