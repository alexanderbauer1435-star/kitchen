"use strict";
/* ============================================================
   KIRA – Claude-API, Werkzeuge, Gesprächsablauf
   ============================================================ */

function apiHeaders() {
  return { "content-type": "application/json", "x-api-key": S.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" };
}
async function apiError(r) {
  let msg = "HTTP " + r.status;
  try { const j = await r.json(); if (j.error && j.error.message) msg = j.error.message; } catch (e) {}
  if (/credit balance/i.test(msg)) msg += " – bitte Guthaben in der Claude Console aufladen.";
  const hints = { 401: " – API-Key ungültig.", 403: " – kein Zugriff.", 404: " – Modell nicht gefunden?", 429: " – zu viele Anfragen, kurz warten.", 529: " – Anthropic ist gerade überlastet, gleich nochmal." };
  const e = new Error(msg + (hints[r.status] || "")); e.status = r.status; e.raw = msg; return e;
}

/* ---------------- Werkzeug-Definitionen ---------------- */
const T_WEATHER = { name: "get_weather",
  description: "Holt aktuelles Wetter und Vorhersage und zeigt eine Wetterkarte an. Immer verwenden bei Fragen zu Wetter, Temperatur, Regen, Schnee, Wind oder was man anziehen soll.",
  input_schema: { type: "object", properties: {
    location: { type: "string", description: "Ortsname, z. B. 'Wien'. Leer lassen für den Standardort." },
    days: { type: "integer", description: "Tage Vorhersage, 1–7, Standard 3." } } } };
const T_TIMER = { name: "timer",
  description: "Küchen-Timer mit Alarmton und Ansage: starten, beenden oder auflisten.",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["start", "cancel", "list"], description: "Standard: start" },
    minutes: { type: "number", description: "Dauer in Minuten (z. B. 0.5 für 30 Sekunden). Für start erforderlich." },
    label: { type: "string", description: "Kurzer Name, z. B. 'Nudeln'. Bei cancel: welcher Timer (leer = alle)." } } } };
const T_WEBSITE = { name: "open_website",
  description: "Zeigt einen großen Link-Button zu einer Webseite (Rezeptseite, Nachrichten, Karte, Öffnungszeiten …). Ohne konkrete Seite eine Google-Suche verwenden: https://www.google.com/search?q=…",
  input_schema: { type: "object", properties: { url: { type: "string" }, title: { type: "string" } }, required: ["url", "title"] } };
const T_SHOP = { name: "shopping_list",
  description: "Gemeinsame Einkaufsliste der Familie (wird angezeigt und ggf. mit den Handys synchronisiert). add = hinzufügen, remove = entfernen, check = als gekauft abhaken, list = Inhalt abfragen, clear_done = Abgehakte löschen, clear_all = alles löschen (nur auf ausdrücklichen Wunsch).",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["add", "remove", "check", "list", "clear_done", "clear_all"] },
    items: { type: "array", items: { type: "string" }, description: "Artikel, je Eintrag ein Artikel mit Menge falls genannt, z. B. '2 l Milch'." } },
    required: ["action"] } };
const T_RECIPE = { name: "show_recipe",
  description: "Öffnet den Koch-Modus: Zutaten (Mengen skalierbar) und Schritt-für-Schritt-Anleitung im Großformat, bedienbar per Stimme mit 'weiter'/'zurück'. Verwenden, sobald jemand etwas kochen oder backen will oder ein Rezept möchte. Schritte kurz und klar formulieren, je Schritt eine Tätigkeit; bei Wartezeiten timer_minutes setzen.",
  input_schema: { type: "object", properties: {
    title: { type: "string" },
    servings: { type: "integer", description: "Portionen, für die die Mengen gelten" },
    ingredients: { type: "array", items: { type: "object", properties: {
      amount: { type: "number", description: "Menge als Zahl, leer bei 'nach Geschmack'" }, unit: { type: "string" }, name: { type: "string" } }, required: ["name"] } },
    steps: { type: "array", items: { type: "object", properties: { text: { type: "string" }, timer_minutes: { type: "number" } }, required: ["text"] } } },
    required: ["title", "servings", "ingredients", "steps"] } };
const T_HA_FIND = { name: "smarthome_find",
  description: "Sucht Smart-Home-Geräte in Home Assistant (Lichter, Steckdosen, Heizung, Rollos, Szenen, Lautsprecher) und liefert entity_id und Zustand. Vor smarthome_control verwenden.",
  input_schema: { type: "object", properties: {
    query: { type: "string", description: "Suchbegriffe, z. B. 'küche licht'" },
    domain: { type: "string", enum: HA_DOMAINS } } } };
const T_HA_CTRL = { name: "smarthome_control",
  description: "Steuert ein Home-Assistant-Gerät. Nur entity_ids aus smarthome_find verwenden.",
  input_schema: { type: "object", properties: {
    entity_id: { type: "string" },
    action: { type: "string", enum: ["turn_on", "turn_off", "toggle", "set_brightness", "set_temperature", "open", "close", "stop", "activate", "play_pause", "set_volume"] },
    value: { type: "number", description: "Helligkeit/Lautstärke in % oder Temperatur in °C" } },
    required: ["entity_id", "action"] } };

function buildTools(p) {
  const t = [T_WEATHER, T_TIMER, T_WEBSITE, T_SHOP, T_RECIPE];
  if (p.ha && haReady()) t.push(T_HA_FIND, T_HA_CTRL);
  if (p.web && S.webSearch && !webSearchDisabled) {
    t.push({ type: "web_search_20250305", name: "web_search", max_uses: 3,
      user_location: { type: "approximate", city: S.location || "Wien", country: (S.country || "AT").toUpperCase(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Vienna" } });
  }
  return t;
}
let webSearchDisabled = false;

async function runTool(name, input) {
  switch (name) {
    case "get_weather": return toolWeather(input);
    case "timer": return toolTimer(input);
    case "open_website": return toolWebsite(input);
    case "shopping_list": return toolShopping(input);
    case "show_recipe": return toolRecipe(input);
    case "smarthome_find": return toolHaFind(input);
    case "smarthome_control": return toolHaControl(input);
  }
  return { fehler: "Unbekanntes Werkzeug" };
}
const TOOL_STATUS = { get_weather: "Hole das Wetter …", timer: "Stelle den Timer …", open_website: "Bereite den Link vor …", shopping_list: "Aktualisiere die Einkaufsliste …",
  show_recipe: "Öffne den Koch-Modus …", smarthome_find: "Suche Geräte …", smarthome_control: "Schalte …" };

function systemPrompt(p) {
  const now = new Date();
  const date = now.toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const time = now.toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" });
  const en = S.lang.startsWith("en");
  let s = `Du bist KIRA (Kitchen Intelligence for Recipes & Assistance), die Sprachassistentin auf dem Küchen-Tablet einer Familie. Standardort: ${S.location}. Heute ist ${date}, ${time} Uhr. Aktives Profil: ${p.name}.
Deine Antworten werden laut vorgelesen. Antworte ${en ? "auf Englisch" : "auf Deutsch"}, kurz (meist 1–3 Sätze) und natürlich gesprochen – ohne Markdown, Aufzählungszeichen, Tabellen oder Emojis.
Werkzeuge:
- Wetter: immer get_weather, danach in 1–2 Sätzen zusammenfassen (die Karte zeigt Details).
- Timer und Kochzeiten: timer.
- Einkaufsliste: shopping_list, danach kurz bestätigen, was draufsteht.
- Kochen/Backen/Rezepte: show_recipe mit vollständigem Rezept; danach nur kurz sagen, dass der Koch-Modus offen ist.
- Fotos von Kühlschrank oder Zutaten: erkannte Zutaten kurz nennen und 2–3 passende Gerichte vorschlagen; auf Wunsch show_recipe.
- Etwas im Browser ansehen: open_website.`;
  if (p.ha && haReady()) s += "\n- Smart Home: erst smarthome_find, dann smarthome_control. Nur schalten, was ausdrücklich gewünscht ist.";
  if (p.web && S.webSearch && !webSearchDisabled) s += "\n- Aktuelle Infos (Nachrichten, Öffnungszeiten, Ergebnisse, Preise): web_search, dann knapp zusammenfassen.";
  s += "\nWenn du etwas nicht sicher weißt, sag das ehrlich.";
  if (p.kid) s += "\n\n" + (p.prompt || KID_PROMPT);
  else if (p.prompt) s += "\n\nZusätzliche Anweisungen für dieses Profil: " + p.prompt;
  s += recipeContext();
  return s;
}

/* ---------------- Gesprächsablauf ---------------- */
let turns = [];   // je Runde eine Liste von Nachrichten

async function callClaude(model, p, messages) {
  const r = await fetch(API + "/messages", { method: "POST", headers: apiHeaders(),
    body: JSON.stringify({ model, max_tokens: 2048, system: systemPrompt(p), tools: buildTools(p), messages }) });
  if (!r.ok) throw await apiError(r);
  return r.json();
}

/* Eingabe verteilen: erst lokale Befehle (kostenlos), dann Claude */
function routeInput(text) {
  activity(); dashClose();
  if (recipe && text.trim().split(/\s+/).length <= 6 && recipeCommand(text)) { add("user", text); return; }
  const n = norm(text);
  if (/^(stopp?|stop|ruhe|sei still|halt|danke das wars|danke das ist alles)$/.test(n)) { stopSpeaking(); stopAlarm(); setStatus("Okay."); return; }
  handleInput(text);
}

async function handleInput(text, image) {
  if (busy) return;
  if (!S.key) { add("system", "Bitte zuerst den API-Key in den Einstellungen eintragen."); openSettings(); return; }
  stopListening(); stopSpeaking(); wakePause();

  const p = profile();
  const bd = budgetDecision();
  if (bd.warn) add("warn", "⚠️ " + bd.warn);
  if (bd.blocked) {
    add("user", text || "📷");
    add("warn", "⛔ " + bd.note);
    await speak(p.kid ? "Für diesen Monat ist leider Schluss. Frag bitte Mama oder Papa." : bd.note);
    return;
  }
  if (bd.note) add("warn", "ℹ️ " + bd.note);

  const u = add("user", text || "");
  let content = text;
  if (image) {
    const img = el("img"); img.src = image.preview; u.prepend(img);
    content = [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image.data } },
               { type: "text", text: text || "Was kann ich mit diesen Zutaten kochen? Nenne kurz, was du erkennst, und schlag 2–3 Gerichte vor." }];
  }

  busy = true; updateMic(); setStatus("KIRA denkt nach …");
  const thinking = el("div", "msg thinking"); thinking.append(el("span", "dots", "Moment"));
  addEl(thinking);
  const turn = [{ role: "user", content }];
  turns.push(turn);
  let tin = 0, tout = 0, searches = 0, spoken = [], cites = [];
  const model = bd.model;

  try {
    for (let step = 0; step < 8; step++) {
      let data;
      try { data = await callClaude(model, p, turns.slice(-MAX_TURNS).flat()); }
      catch (e) {
        // Websuche in der Console nicht freigeschaltet → ohne Websuche wiederholen
        if (e.status === 400 && /web.?search/i.test(e.raw || "") && !webSearchDisabled) {
          webSearchDisabled = true;
          add("warn", "ℹ️ Websuche ist für deinen API-Key nicht freigeschaltet (Claude Console → Settings → Privacy). Ich antworte ohne.");
          step--; continue;
        }
        throw e;
      }
      const us = data.usage || {};
      tin += (us.input_tokens || 0) + (us.cache_read_input_tokens || 0) + (us.cache_creation_input_tokens || 0);
      tout += us.output_tokens || 0;
      searches += (us.server_tool_use && us.server_tool_use.web_search_requests) || 0;
      turn.push({ role: "assistant", content: data.content });

      const txt = data.content.filter(b => b.type === "text").map(b => b.text).join("").trim();
      data.content.forEach(b => (b.citations || []).forEach(c => { if (c.url && !cites.some(x => x.url === c.url)) cites.push({ url: c.url, title: c.title || c.url }); }));
      if (txt) { thinking.remove(); add("assistant", txt); spoken.push(txt); }

      if (data.stop_reason === "pause_turn") { setStatus("🔎 Suche weiter …"); continue; }
      if (data.stop_reason !== "tool_use") break;

      const results = [];
      for (const b of data.content.filter(b => b.type === "tool_use")) {
        setStatus("⚙️ " + (TOOL_STATUS[b.name] || b.name));
        let out;
        try { out = await runTool(b.name, b.input || {}); } catch (e) { out = { fehler: e.message }; }
        results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out) });
      }
      turn.push({ role: "user", content: results });
      if (!thinking.isConnected) addEl(thinking);
    }
    thinking.remove();

    if (cites.length) {
      const box = el("div", "sources");
      cites.slice(0, 4).forEach(c => { const a = el("a", null, "🔗 " + c.title); a.href = c.url; a.target = "_blank"; a.rel = "noopener"; box.appendChild(a); });
      addEl(box);
    }
    const cost = costOf(model, tin, tout, searches);
    recordUsage(p.id, tin, tout, searches, cost);
    renderUsage();
    addEl(el("div", "meta", modelInfo(model).short + " · ↑" + fmtNum(tin) + " ↓" + fmtNum(tout) + " Tokens" + (searches ? " · " + searches + " Suche" + (searches > 1 ? "n" : "") : "") + " · " + fmtUsd(cost, 5)));

    if (turn[turn.length - 1].role !== "assistant") turns.pop(); else compactTurn(turn);
  } catch (e) {
    thinking.remove(); turns.pop();
    add("error", "⚠️ " + (e.message === "Failed to fetch" ? "Keine Verbindung zu Anthropic – WLAN prüfen." : e.message));
    if (e.status === 401) openSettings();
  }

  busy = false; updateMic();
  if (spoken.length) { setStatus("🔊 KIRA spricht …"); await speak(spoken.join(" ")); }
  if (recipe && recipe.speakFirst) { recipe.speakFirst = false; await sayStep(); }
  setStatus(S.wakeEnabled ? "Sag „" + (S.wakeWord || "Kira") + "“ oder tippe auf das Mikrofon" : "Tippe auf das Mikrofon und sprich");
  activity();
  if (S.convo && spoken.length && !listening && !recipeIsOpen()) setTimeout(startListening, 350);
}

/* Nach der Runde: Fotos und Suchergebnisse aus dem Verlauf entfernen (spart Tokens) */
function compactTurn(turn) {
  for (const m of turn) {
    if (!Array.isArray(m.content)) continue;
    if (m.role === "user") {
      m.content = m.content.map(b => b.type === "image" ? { type: "text", text: "[Foto wurde gesendet und bereits besprochen]" } : b);
    } else {
      const kept = m.content.filter(b => b.type === "text" || b.type === "tool_use")
        .map(b => b.type === "text" ? { type: "text", text: b.text } : b);
      m.content = kept.length ? kept : [{ type: "text", text: "(Websuche durchgeführt)" }];
    }
  }
}

/* ---------------- Foto senden ---------------- */
$("photoBtn").addEventListener("click", () => { unlockAudio(); $("photoInput").click(); });
$("photoInput").addEventListener("change", async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = "";
  if (!f) return;
  try {
    const blob = await resizeImage(f, 1280, 0.8);
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(blob); });
    const text = $("textInput").value.trim(); $("textInput").value = "";
    handleInput(text, { data, preview: URL.createObjectURL(blob) });
  } catch (err) { add("error", "⚠️ " + err.message); }
});

/* ---------------- Modelle ---------------- */
async function fetchModels() {
  const r = await fetch(API + "/models?limit=100", { headers: apiHeaders() });
  if (!r.ok) throw await apiError(r);
  const j = await r.json(), found = {};
  for (const m of (j.data || [])) if (!MODELS[m.id]) found[m.id] = { label: (m.display_name || m.id) + " – ohne Preisangabe", short: m.display_name || m.id, in: null, out: null };
  store.set("extraModels", found);
  fillModelSelects();
  return (j.data || []).length;
}
function fillModelSelects() {
  const sel = $("quickModel"), m = allModels(), p = profile();
  sel.innerHTML = "";
  for (const [id, info] of Object.entries(m)) { const o = el("option", null, info.short || id); o.value = id; sel.appendChild(o); }
  if (!m[p.model]) p.model = CHEAP_MODEL;
  sel.value = p.model;
  sel.disabled = !!p.kid;
}
$("quickModel").addEventListener("change", e => {
  const p = profile(); p.model = e.target.value; saveS();
  add("system", "Modell für „" + p.name + "“: " + modelInfo(p.model).label);
});

function renderUsage() {
  rollMonth();
  const p = profile();
  $("uSession").textContent = fmtNum(session.tokens) + " Tokens · " + fmtUsd(session.cost, 4);
  const lim = p.budget > 0 ? p.budget : S.budget;
  const spent = p.budget > 0 ? (usage.byProfile[p.id] || 0) : usage.monthCost;
  $("uMonth").textContent = fmtUsd(spent) + (lim > 0 ? " / $" + Number(lim).toFixed(2) : "");
  const r = lim > 0 ? Math.min(1, spent / lim) : 0, bar = $("uBar");
  bar.style.width = (lim > 0 ? Math.max(2, r * 100) : 0) + "%";
  bar.className = r >= 1 ? "over" : r >= 0.8 ? "warn" : "";
  const st = $("usageStats"); if (!st) return;
  st.innerHTML = "";
  const rows = [["Anfragen gesamt", fmtNum(usage.req)], ["Input-Tokens", fmtNum(usage.in)], ["Output-Tokens", fmtNum(usage.out)], ["Websuchen", fmtNum(usage.searches || 0)],
    ["Kosten gesamt", fmtUsd(usage.cost, 4)], ["Diesen Monat gesamt", fmtUsd(usage.monthCost, 4) + (S.budget > 0 ? " von $" + Number(S.budget).toFixed(2) : "")]];
  S.profiles.forEach(pr => rows.push(["  " + pr.emoji + " " + pr.name + " (Monat)", fmtUsd(usage.byProfile[pr.id] || 0, 4) + (pr.budget > 0 ? " von $" + Number(pr.budget).toFixed(2) : "")]));
  rows.forEach(([a, b]) => st.append(el("span", null, a), el("span", null, b)));
}
