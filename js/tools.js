"use strict";
/* ============================================================
   KIRA – Werkzeuge: Wetter, Timer, Links, Home Assistant
   ============================================================ */

/* ---------------- Wetter (Open-Meteo, kostenlos, ohne Key) ---------------- */
const WMO = {0:["☀️","klar"],1:["🌤️","überwiegend klar"],2:["⛅","teils bewölkt"],3:["☁️","bedeckt"],45:["🌫️","Nebel"],48:["🌫️","Reifnebel"],
51:["🌦️","leichter Nieselregen"],53:["🌦️","Nieselregen"],55:["🌧️","starker Nieselregen"],56:["🌧️","gefrierender Niesel"],57:["🌧️","gefrierender Niesel"],
61:["🌦️","leichter Regen"],63:["🌧️","Regen"],65:["🌧️","starker Regen"],66:["🌧️","gefrierender Regen"],67:["🌧️","gefrierender Regen"],
71:["🌨️","leichter Schneefall"],73:["🌨️","Schneefall"],75:["❄️","starker Schneefall"],77:["🌨️","Schneegriesel"],
80:["🌦️","Regenschauer"],81:["🌧️","Regenschauer"],82:["⛈️","heftige Schauer"],85:["🌨️","Schneeschauer"],86:["❄️","starke Schneeschauer"],
95:["⛈️","Gewitter"],96:["⛈️","Gewitter mit Hagel"],99:["⛈️","Gewitter mit Hagel"]};
const wmo = c => WMO[c] || ["🌡️", "unbekannt"];

async function fetchWeather(place, days) {
  place = (place || S.location || "Wien").trim();
  const g = await fetch("https://geocoding-api.open-meteo.com/v1/search?count=1&language=de&name=" + encodeURIComponent(place)).then(r => r.json());
  if (!g.results || !g.results.length) throw new Error("Ort nicht gefunden: " + place);
  const loc = g.results[0];
  const url = "https://api.open-meteo.com/v1/forecast?latitude=" + loc.latitude + "&longitude=" + loc.longitude +
    "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation" +
    "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=" + (days || 3);
  const w = await fetch(url).then(r => r.json());
  if (!w.current) throw new Error("Wetterdienst nicht erreichbar");
  w.placeName = loc.name + (loc.admin1 && loc.admin1 !== loc.name ? ", " + loc.admin1 : "");
  w.shortName = loc.name;
  return w;
}
function dayLabel(dt, i) { return i === 0 ? "Heute" : new Date(dt + "T12:00").toLocaleDateString("de-AT", { weekday: "short" }); }

function weatherCard(w) {
  const [emo, desc] = wmo(w.current.weather_code);
  const card = el("div", "card");
  const now = el("div", "w-now");
  now.append(el("div", "w-emoji", emo), el("div", "w-temp", Math.round(w.current.temperature_2m) + "°"),
    el("div", "w-desc", "📍 " + w.placeName + "\n" + desc + " · gefühlt " + Math.round(w.current.apparent_temperature) + "°\nWind " + Math.round(w.current.wind_speed_10m) + " km/h"));
  card.appendChild(now);
  const grid = el("div", "w-days");
  w.daily.time.forEach((dt, i) => {
    const [de] = wmo(w.daily.weather_code[i]);
    const rp = w.daily.precipitation_probability_max ? w.daily.precipitation_probability_max[i] : null;
    const cell = el("div", "w-day");
    cell.append(el("div", null, dayLabel(dt, i)), el("div", "e", de), el("div", "mx", Math.round(w.daily.temperature_2m_max[i]) + "°"),
      el("div", "mn", Math.round(w.daily.temperature_2m_min[i]) + "°"), el("div", "rp", rp != null ? "💧" + rp + "%" : ""));
    grid.appendChild(cell);
  });
  card.appendChild(grid);
  const a = el("a", "big", "Im Browser öffnen"); a.target = "_blank"; a.rel = "noopener";
  a.href = "https://www.google.com/search?q=" + encodeURIComponent("Wetter " + w.shortName);
  card.appendChild(a);
  if (!w.shortName || norm(w.shortName) === norm(S.location)) { dashWeather = { at: Date.now(), data: w }; renderSide(); }
  return card;
}
async function toolWeather(input) {
  const days = Math.min(7, Math.max(1, parseInt(input.days, 10) || 3));
  let w;
  try { w = await fetchWeather(input.location, days); } catch (e) { return { fehler: e.message }; }
  addEl(weatherCard(w));
  const [, desc] = wmo(w.current.weather_code);
  const tage = w.daily.time.map((dt, i) => ({ tag: dayLabel(dt, i), datum: dt, wetter: wmo(w.daily.weather_code[i])[1], max: w.daily.temperature_2m_max[i], min: w.daily.temperature_2m_min[i],
    regenwahrscheinlichkeit: w.daily.precipitation_probability_max ? w.daily.precipitation_probability_max[i] : null }));
  return { ort: w.placeName, aktuell: { temperatur: w.current.temperature_2m, gefuehlt: w.current.apparent_temperature, wetter: desc, wind_kmh: w.current.wind_speed_10m, niederschlag_mm: w.current.precipitation }, tage };
}

/* ---------------- Link-Karte ---------------- */
function toolWebsite(input) {
  let u;
  try { u = new URL(input.url); } catch (e) { return { fehler: "Ungültige URL" }; }
  if (u.protocol !== "https:") return { fehler: "Nur https-Links erlaubt" };
  const card = el("div", "card");
  const a = el("a", "big", "Öffnen"); a.href = u.href; a.target = "_blank"; a.rel = "noopener";
  card.append(el("h3", null, "🌐 " + (input.title || u.hostname)), el("div", "host", u.hostname), a);
  addEl(card);
  return { angezeigt: true };
}

/* ---------------- Timer ---------------- */
const timers = new Map(); let timerSeq = 0;
function fmtTime(s) { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); }

function addTimer(minutes, label) {
  const min = Number(minutes);
  if (!(min > 0) || min > 24 * 60) return null;
  const id = ++timerSeq; label = String(label || "Timer").slice(0, 30);
  const node = el("div", "timer");
  const x = el("button", null, "✕"); x.title = "Timer beenden";
  const tEl = el("span", "tt");
  node.append(el("span", "tl", "⏲ " + label), tEl, x);
  x.addEventListener("click", ev => { ev.stopPropagation(); removeTimer(id); });
  node.addEventListener("click", () => { const t = timers.get(id); if (t && t.done) removeTimer(id); });
  $("timers").appendChild(node);
  timers.set(id, { end: Date.now() + min * 60000, label, el: node, tEl, done: false });
  tickTimers();
  return id;
}
function toolTimer(input) {
  if (input.action === "cancel") {
    const q = norm(input.label || "");
    let n = 0;
    for (const [id, t] of [...timers]) if (!q || norm(t.label).includes(q)) { removeTimer(id); n++; }
    return { beendet: n };
  }
  if (input.action === "list") {
    return { timer: [...timers.values()].map(t => ({ label: t.label, rest_sekunden: Math.max(0, Math.ceil((t.end - Date.now()) / 1000)), fertig: t.done })) };
  }
  const id = addTimer(input.minutes, input.label);
  return id ? { gestartet: true, label: input.label || "Timer", minuten: Number(input.minutes) } : { fehler: "Ungültige Dauer" };
}
function removeTimer(id) {
  const t = timers.get(id); if (t) t.el.remove(); timers.delete(id);
  if (typeof renderDashTimers === "function") renderDashTimers();
  if (!document.querySelector(".timer.ringing")) stopAlarm();
}
function tickTimers() {
  for (const [, t] of timers) {
    const left = Math.max(0, Math.ceil((t.end - Date.now()) / 1000));
    t.tEl.textContent = t.done ? "Fertig!" : fmtTime(left);
    if (left === 0 && !t.done) {
      t.done = true; t.el.classList.add("ringing");
      dashClose(); activity();
      startAlarm();
      speak("Der Timer " + t.label + " ist abgelaufen.", true);
    }
  }
  if (typeof renderDashTimers === "function") renderDashTimers();
}
setInterval(tickTimers, 250);

/* ---------------- Home Assistant ---------------- */
const HA_DOMAINS = ["light", "switch", "fan", "cover", "climate", "scene", "script", "media_player", "input_boolean", "vacuum", "humidifier"];
const HA_ICONS = { light: "💡", switch: "🔌", fan: "🌀", cover: "🪟", climate: "🌡️", scene: "🎬", script: "📜", media_player: "🎵", input_boolean: "🔘", vacuum: "🧹", humidifier: "💧" };
let haCache = { at: 0, states: [] };

function haReady() { return !!(S.haUrl && S.haToken); }
function haBase() { return S.haUrl.replace(/\/+$/, ""); }
async function haFetch(path, opts) {
  const r = await fetch(haBase() + path, Object.assign({ headers: { "Authorization": "Bearer " + S.haToken, "Content-Type": "application/json" } }, opts || {}));
  if (!r.ok) throw new Error("Home Assistant: HTTP " + r.status + (r.status === 401 ? " (Token ungültig)" : ""));
  return r.json();
}
async function haStates() {
  if (Date.now() - haCache.at < 20000) return haCache.states;
  const all = await haFetch("/api/states");
  haCache = { at: Date.now(), states: all.filter(s => HA_DOMAINS.includes(s.entity_id.split(".")[0])) };
  return haCache.states;
}
function haBlocked(s) {
  const d = s.entity_id.split(".")[0], dc = (s.attributes && s.attributes.device_class) || "";
  return d === "cover" && ["garage", "gate", "door"].includes(dc);
}
async function toolHaFind(input) {
  try {
    let list = await haStates();
    if (input.domain) list = list.filter(s => s.entity_id.startsWith(input.domain + "."));
    const words = norm(input.query || "").split(/\s+/).filter(w => w.length > 1);
    if (words.length) {
      const scored = list.map(s => {
        const hay = norm((s.attributes.friendly_name || "") + " " + s.entity_id.replace(/[._]/g, " "));
        return { s, score: words.filter(w => hay.includes(w)).length };
      }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
      list = scored.map(x => x.s);
    }
    return {
      geraete: list.slice(0, 25).map(s => ({
        entity_id: s.entity_id, name: s.attributes.friendly_name || s.entity_id, zustand: s.state,
        helligkeit_pct: s.attributes.brightness != null ? Math.round(s.attributes.brightness / 2.55) : undefined,
        temperatur: s.attributes.current_temperature, soll_temperatur: s.attributes.temperature,
        gesperrt: haBlocked(s) || undefined
      })),
      anzahl: list.length
    };
  } catch (e) { return { fehler: e.message === "Failed to fetch" ? "Home Assistant nicht erreichbar (Adresse/CORS prüfen)" : e.message }; }
}
async function toolHaControl(input) {
  const id = String(input.entity_id || ""), domain = id.split(".")[0];
  if (!HA_DOMAINS.includes(domain)) return { fehler: "Dieser Gerätetyp ist für die Sprachsteuerung gesperrt." };
  try {
    const st = (await haStates()).find(s => s.entity_id === id);
    if (!st) return { fehler: "Gerät nicht gefunden: " + id };
    if (haBlocked(st)) return { fehler: "Tore und Türen werden aus Sicherheitsgründen nicht per Sprache gesteuert." };
    const a = input.action, v = input.value;
    let service = null, data = { entity_id: id };
    if (a === "turn_on" || a === "turn_off" || a === "toggle") {
      if (domain === "cover") service = a === "turn_on" ? "open_cover" : a === "turn_off" ? "close_cover" : "toggle";
      else if (domain === "scene" || domain === "script") service = "turn_on";
      else if (domain === "vacuum") service = a === "turn_on" ? "start" : "return_to_base";
      else service = a;
    }
    else if (a === "set_brightness" && domain === "light") { service = "turn_on"; data.brightness_pct = Math.max(1, Math.min(100, Number(v) || 50)); }
    else if (a === "set_temperature" && domain === "climate") { service = "set_temperature"; data.temperature = Number(v); }
    else if (a === "open" && domain === "cover") service = "open_cover";
    else if (a === "close" && domain === "cover") service = "close_cover";
    else if (a === "stop" && domain === "cover") service = "stop_cover";
    else if (a === "activate") service = "turn_on";
    else if (a === "play_pause" && domain === "media_player") service = "media_play_pause";
    else if (a === "set_volume" && domain === "media_player") { service = "volume_set"; data.volume_level = Math.max(0, Math.min(1, (Number(v) || 30) / 100)); }
    if (!service) return { fehler: "Aktion " + a + " passt nicht zu " + domain };
    await haFetch("/api/services/" + domain + "/" + service, { method: "POST", body: JSON.stringify(data) });
    haCache.at = 0;
    const card = el("div", "card ha");
    card.append(el("span", "e", HA_ICONS[domain] || "🏠"), el("span", null, (st.attributes.friendly_name || id) + " → " + haActionText(a, v)));
    addEl(card);
    return { ok: true, geraet: st.attributes.friendly_name || id, aktion: a, wert: v };
  } catch (e) { return { fehler: e.message === "Failed to fetch" ? "Home Assistant nicht erreichbar (Adresse/CORS prüfen)" : e.message }; }
}
function haActionText(a, v) {
  return { turn_on: "an", turn_off: "aus", toggle: "umgeschaltet", set_brightness: v + " %", set_temperature: v + " °C", open: "öffnen", close: "schließen", stop: "stopp", activate: "aktiviert", play_pause: "Play/Pause", set_volume: "Lautstärke " + v + " %" }[a] || a;
}
