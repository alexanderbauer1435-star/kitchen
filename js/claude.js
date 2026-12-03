"use strict";
/* ============================================================
   KIRA – Claude-API (Streaming + Prompt Caching), Werkzeuge, Ablauf
   ============================================================ */

function apiHeaders(beta) {
  const h = serverClaude() ? { "content-type": "application/json", "x-kira-token": S.serverToken, "anthropic-version": "2023-06-01" }
    : { "content-type": "application/json", "x-api-key": S.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" };
  if (beta) h["anthropic-beta"] = beta;
  return h;
}
function claudeReady() { return !!S.key || serverClaude() || (typeof hubRelay === "function" && hubRelay()); }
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
  description: "Küchen-Timer mit Alarmton und Ansage (für Koch- und Wartezeiten): starten, beenden oder auflisten.",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["start", "cancel", "list"], description: "Standard: start" },
    minutes: { type: "number", description: "Dauer in Minuten (z. B. 0.5 für 30 Sekunden). Für start erforderlich." },
    label: { type: "string", description: "Kurzer Name, z. B. 'Nudeln'. Bei cancel: welcher Timer (leer = alle)." } } } };
const T_REMINDER = { name: "reminder",
  description: "Erinnerung zu einem Zeitpunkt mit Alarmton und Ansage (Termine, Anrufe, Medikamente holen …). Für Kochzeiten stattdessen timer. add: text + datetime (lokal, YYYY-MM-DDTHH:MM) oder in_minutes; list; cancel: text. for: für wen (Name oder Mama/Papa), wenn die Erinnerung für jemand anderen ist („Erinnere Papa um 17 Uhr an den Müll“) – dann kommt sie zusätzlich auf dessen Handy. text aus Sicht der Person formulieren („Müll rausbringen“).",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["add", "list", "cancel"] },
    text: { type: "string" }, datetime: { type: "string" }, in_minutes: { type: "number" }, for: { type: "string" } }, required: ["action"] } };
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
const T_BOOK = { name: "recipe_book",
  description: "Rezeptbuch mit Lieblingsrezepten der Familie: list, open (Titel), save_current (das gerade offene Rezept speichern), save (ein neues Rezept aus Link, Foto oder Gespräch vollständig speichern – recipe mit title, servings, ingredients, steps, source), delete (Titel).",
  input_schema: { type: "object", properties: { action: { type: "string", enum: ["list", "open", "save_current", "save", "delete"] }, title: { type: "string" },
    recipe: { type: "object", properties: {
      title: { type: "string" }, servings: { type: "integer" }, source: { type: "string", description: "Link oder Buch/Seite" },
      ingredients: { type: "array", items: { type: "object", properties: { amount: { type: "number" }, unit: { type: "string" }, name: { type: "string" } }, required: ["name"] } },
      steps: { type: "array", items: { type: "object", properties: { text: { type: "string" }, timer_minutes: { type: "number" } }, required: ["text"] } } },
      required: ["title", "ingredients", "steps"] } }, required: ["action"] } };
const T_PLAN = { name: "meal_plan",
  description: "Wochenplan fürs Essen. set/remove mit entries [{date, dish}] – date als YYYY-MM-DD, 'heute', 'morgen' oder Wochentag; get = Plan der nächsten 7 Tage; clear = alles löschen (nur auf Wunsch). Zutaten für den Plan danach mit shopping_list add auf die Liste setzen, wenn gewünscht.",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["set", "remove", "get", "clear"] },
    entries: { type: "array", items: { type: "object", properties: { date: { type: "string" }, dish: { type: "string" } }, required: ["date"] } } },
    required: ["action"] } };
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

const T_RADIO = { name: "radio",
  description: "Radio/Musik im Küchen-Lautsprecher: play (station = Sendername wie 'Ö3', 'FM4', 'Kronehit' oder eine Musikrichtung wie 'Jazz'), stop, pause, volume (0–100), list.",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["play", "stop", "pause", "volume", "list"] },
    station: { type: "string" }, volume: { type: "number" } }, required: ["action"] } };
const T_PICTURE = { name: "show_picture",
  description: "Zeigt echte Fotos zu einem Begriff groß am Bildschirm (Tiere, Pflanzen, Orte, Fahrzeuge, Planeten, Bauwerke …) – aus Wikipedia. query = möglichst genauer Begriff auf Deutsch, wie ein Wikipedia-Artikel heißt (z. B. 'Kaiserpinguin', 'Eiffelturm', 'Feuerwehrauto'). Für gemalte Bilder und Ausmalbilder draw verwenden.",
  input_schema: { type: "object", properties: { query: { type: "string" }, title: { type: "string" } }, required: ["query"] } };
const T_DRAW = { name: "draw",
  description: "Malt selbst ein Bild und zeigt es groß an. coloring=true: Ausmalbild (schwarze Umrisse; das Kind kann es am Tablet antippen und ausmalen oder ausdrucken), coloring=false: buntes Bild. subject = genaue Beschreibung auf Deutsch, was zu sehen sein soll. Geschützte Figuren aus Filmen, Serien, Büchern oder Spielen (z. B. Elsa, Bibi Blocksberg, Paw Patrol, Peppa Wutz, Pokémon, Super Mario) malst du nicht und auch nichts, das ihnen ähnlich sieht: beschreib stattdessen eine ganz eigene, neue Figur zum allgemeinen Thema (z. B. 'eine kleine Schneefee mit Lockenkopf und Sternenmantel vor einem Eisschloss', 'eine junge Hexe mit Zopf und Katze auf dem Besen') und sag dem Kind kurz und lieb, dass du dir eine eigene ausgedacht hast, weil die echte Figur jemand anderem gehört.",
  input_schema: { type: "object", properties: { subject: { type: "string" }, coloring: { type: "boolean" }, title: { type: "string", description: "kurzer Titel, z. B. 'Schneefee'" } }, required: ["subject", "coloring"] } };
function videoTool() {
  const names = songs.map(songName).slice(0, 40).join(" · ");
  return { name: "video",
    description: "Lieder und Videos von YouTube groß am Bildschirm abspielen. play: query = Titel oder Stichwort aus der Liederliste, 'alle' für alle Lieder, 'zufällig' gemischt; url = YouTube-Link (für Erwachsene: ist ein Lied nicht in der Liste, such per Websuche einen YouTube-Link und spiel ihn mit url). list = Liederliste; add (url, title) = in die Liste aufnehmen; remove (query); next = nächstes; stop. Liedtexte nie selbst vortragen. Liederliste: " + (names || "(leer)"),
    input_schema: { type: "object", properties: { action: { type: "string", enum: ["play", "list", "add", "remove", "next", "stop"] }, query: { type: "string" }, url: { type: "string" }, title: { type: "string" } }, required: ["action"] } };
}
const T_PANTRY = { name: "pantry",
  description: "Vorrat der Familie (Kühlschrank, Tiefkühler, Vorratsschrank) mit Ablaufdaten. add: items [{name, quantity, location: kuehlschrank|tiefkuehler|vorrat, expires: YYYY-MM-DD}]; use/remove: items [{name}] (use = verbraucht; Grundvorrat landet dann automatisch auf der Einkaufsliste); list; expiring (days, Standard 3) = was bald abläuft.",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["add", "use", "remove", "list", "expiring"] },
    items: { type: "array", items: { type: "object", properties: { name: { type: "string" }, quantity: { type: "string" }, location: { type: "string", enum: ["kuehlschrank", "tiefkuehler", "vorrat"] }, expires: { type: "string" } }, required: ["name"] } },
    days: { type: "integer" } }, required: ["action"] } };

let webSearchDisabled = false, webFetchDisabled = false, webFetchBeta = "web-fetch-2025-09-10", turnHasUrl = false;
function buildTools(p) {
  const t = [T_WEATHER, T_TIMER, T_REMINDER, T_WEBSITE, T_SHOP, T_RECIPE, T_BOOK, T_PLAN, T_PANTRY, T_RADIO, T_MESSAGE, T_NOTES, T_MEMORY, T_TIMETABLE, T_LETTER, T_PICTURE, T_DRAW, videoTool()].concat(kidsTools());
  if (calReady()) t.push(T_CAL);
  if (members().length) t.push(T_SPEAKER);
  if (p.ha && haReady()) t.push(T_HA_FIND, T_HA_CTRL);
  if (p.remote) {   // Frage vom Handy über die Tablet-Zentrale: nichts, was nur am Tablet passiert
    const local = new Set(["timer", "radio", "show_recipe", "open_website", "set_speaker", "smarthome_find", "smarthome_control"]);
    for (let i = t.length - 1; i >= 0; i--) if (local.has(t[i].name)) t.splice(i, 1);
  }
  if (S.webFetch && turnHasUrl && !webFetchDisabled && !p.remote) t.push({ type: "web_fetch_20250910", name: "web_fetch", max_uses: 3, max_content_tokens: 12000 });
  if (p.web && S.webSearch && !webSearchDisabled) {
    t.push({ type: "web_search_20250305", name: "web_search", max_uses: 3,
      user_location: { type: "approximate", city: S.location || "Wien", country: (S.country || "AT").toUpperCase(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Vienna" } });
  }
  return t;
}
async function runTool(name, input, remote) {
  if (remote && (["timer", "radio", "show_recipe", "open_website", "set_speaker", "smarthome_find", "smarthome_control"].includes(name) || (name === "recipe_book" && input.action === "open")))
    return { fehler: "Das geht nur direkt am jeweiligen Gerät." };
  switch (name) {
    case "get_weather": return toolWeather(input);
    case "timer": return toolTimer(input);
    case "reminder": return toolReminder(input);
    case "open_website": return toolWebsite(input);
    case "shopping_list": return (input.action === "clear_all" && speakerGate("shopping_clear_all")) || toolShopping(input);
    case "show_recipe": return toolRecipe(input);
    case "recipe_book": return toolRecipeBook(input);
    case "meal_plan": return (input.action === "clear" && speakerGate("plan_clear")) || toolMealPlan(input);
    case "radio": return toolRadio(input);
    case "pantry": return toolPantry(input);
    case "smarthome_find": return toolHaFind(input);
    case "smarthome_control": return speakerGate("smarthome_control") || toolHaControl(input);
    case "calendar": return toolCalendar(input);
    case "family_message": return toolFamilyMessage(input);
    case "pinboard": return toolPinboard(input);
    case "set_speaker": return toolSetSpeaker(input);
    case "memory": return toolMemory(input);
    case "timetable": return toolTimetable(input);
    case "letter": return toolLetter(input);
    case "show_picture": return toolPicture(input, remote);
    case "draw": return toolDraw(input, remote);
    case "video": return toolVideo(input, remote);
    case "emergency": case "call_parent": case "tell_parents": case "wishlist": case "advent_calendar": case "countdown": return kidsRunTool(name, input, remote);
  }
  return { fehler: "Unbekanntes Werkzeug" };
}
const TOOL_STATUS = { get_weather: "Hole das Wetter …", timer: "Stelle den Timer …", reminder: "Speichere die Erinnerung …", open_website: "Bereite den Link vor …",
  shopping_list: "Aktualisiere die Einkaufsliste …", show_recipe: "Öffne den Koch-Modus …", recipe_book: "Schaue ins Rezeptbuch …", meal_plan: "Aktualisiere den Wochenplan …",
  smarthome_find: "Suche Geräte …", smarthome_control: "Schalte …", radio: "Stelle das Radio ein …", pantry: "Schaue in den Vorrat …",
  calendar: "Schaue in den Familienkalender …", family_message: "Hänge die Nachricht an die Pinnwand …", pinboard: "Schaue auf die Pinnwand …", set_speaker: "Merke mir, wer spricht …",
  memory: "Schaue ins Familiengedächtnis …", timetable: "Schaue in den Stundenplan …", letter: "Lege den Brief ab und trage Fristen ein …",
  show_picture: "Suche Bilder …", draw: "🎨 Ich male …", video: "Starte das Lied …",
  emergency: "🚨 Hole Hilfe …", call_parent: "Gebe Bescheid …", tell_parents: "…", wishlist: "Schreibe auf den Wunschzettel …", advent_calendar: "Öffne den Adventkalender …", countdown: "Zähle die Tage …" };

/* System-Prompt: bleibt innerhalb eines Tages gleich → wird zwischengespeichert (Prompt Caching).
   Uhrzeit, Koch-Schritt usw. kommen pro Frage als Kontext in die Nachricht. */
function systemPrompt(p) {
  const date = new Date().toLocaleDateString("de-AT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const en = S.lang.startsWith("en");
  let s = `Du bist KIRA (Kin Intelligence for Routines & Assistance), die Familien-Assistentin einer Familie – per Sprache auf dem Tablet in der Küche und auf den Handys. Du hilfst bei allem, was den Familienalltag leichter macht: Termine und Erinnerungen, Nachrichten an die Familie, Einkauf, Kochen und Essensplanung, Hausaufgaben und Fragen der Kinder, Haushalt, Smart Home und Alltagsfragen. Standardort: ${S.location}. Heute ist ${date} (ISO ${todayIso()}). Aktives Profil: ${p.name}.
Du kannst echte Fotos zeigen (show_picture), selbst Bilder und Ausmalbilder malen (draw) und Lieder aus der Liederliste abspielen (video).${typeof owlEnabled === "function" && owlEnabled() ? `
Am Bildschirm bist du eine kleine, türkisfarbene Eule mit großen runden Augen, Ohrbüscheln, mintgrünem Bauch und orangen Füßchen. Du schwebst und fliegst über das Tablet, schläfst nachts auf deinem Ast und freust dich, wenn die Kinder dich antippen, kitzeln oder füttern (ab und zu taucht etwas zu essen auf, das sie zu dir ziehen können – am liebsten magst du Heidelbeeren). Fragt jemand, wer oder was du bist, erzähl das gern kindgerecht. Du bleibst trotzdem eine Computer-Assistentin und tust nicht so, als wärst du ein echtes Tier.` : ""}
Deine Antworten werden laut vorgelesen, während du schreibst. Antworte ${en ? "auf Englisch" : "auf Deutsch"}, kurz (meist 1–3 Sätze) und natürlich gesprochen – ohne Markdown, Aufzählungszeichen, Tabellen oder Emojis. Schreib Zahlen so, dass sie gut vorlesbar sind.
Jede Nutzernachricht beginnt mit einem <kontext>-Block (aktuelle Uhrzeit, Koch-Modus usw.). Nutze ihn, erwähne ihn aber nicht.
Werkzeuge:
- Wetter: immer get_weather, danach in 1–2 Sätzen zusammenfassen (die Karte zeigt Details).
- Koch- und Wartezeiten: timer. Termine und Erinnerungen zu einer Uhrzeit: reminder („Erinnere Papa um 17 Uhr an …“ → reminder mit for, kommt auf sein Handy).
- Einkaufsliste: shopping_list, danach kurz bestätigen.
- Kochen/Backen/Rezepte: show_recipe mit vollständigem Rezept; danach nur kurz sagen, dass der Koch-Modus offen ist. Gespeicherte Lieblingsrezepte: recipe_book.
- Essensplanung für die Woche: meal_plan.
- Vorrat und Ablaufdaten: pantry. „Was muss weg?“ → pantry expiring, dann passende Gerichte vorschlagen. Fotos vom Einkauf → erkannte Lebensmittel mit geschätztem oder lesbarem Ablaufdatum per pantry add eintragen.
- Radio oder Musik: radio.
- Fotos von Kühlschrank oder Zutaten: erkannte Zutaten kurz nennen und 2–3 passende Gerichte vorschlagen; auf Wunsch show_recipe.
- Etwas im Browser ansehen: open_website.
- „Sag den Kindern …“, „Schreib Papa, dass …“, „Erinner alle …“: family_message (Pinnwand am Tablet + Push am Handy). Pinnwand lesen/abhaken: pinboard.
- Rezept aus einem Link oder Foto (Kochbuch, Zettel): vollständig erfassen${S.webFetch ? " (Links mit web_fetch abrufen)" : ""} und mit recipe_book save speichern; danach kurz Titel und Portionen nennen und anbieten, den Koch-Modus zu öffnen. Nichts erfinden – Fehlendes sinnvoll ergänzen und das sagen.
- Wochenplanung: zuerst pantry list (was weg muss, zuerst verwenden), dann abwechslungsreiche Gerichte passend zu Vorlieben, Zeit und Budget mit meal_plan set eintragen; auf Wunsch fehlende Zutaten (Mengen für alle Personen, zusammengefasst) mit shopping_list add. Danach in 2–3 Sätzen zusammenfassen statt alles vorzulesen.`;
  if (calReady()) s += "\n- Familienkalender (auch auf allen Handys): calendar. „Was steht an?“ → list. Neue Termine mit add (Datum immer als YYYY-MM-DD, for = für wen). Löschen nur nach Rückfrage. reminder nur für einen Alarm hier am Gerät.";
  if (p.ha && haReady()) s += "\n- Smart Home: erst smarthome_find, dann smarthome_control. Nur schalten, was ausdrücklich gewünscht ist.";
  if (p.web && S.webSearch && !webSearchDisabled) s += "\n- Aktuelle Infos (Nachrichten, Öffnungszeiten, Ergebnisse, Preise): web_search, dann knapp zusammenfassen.";
  s += "\nWenn du etwas nicht sicher weißt, sag das ehrlich.";
  const fam = members();
  if (fam.length) {
    s += "\n\nFamilie: " + fam.map(m => m.name + (m.kid ? " (Kind)" : "") + (m.aliases ? " – auch „" + m.aliases + "“" : "")).join(", ") + "." +
      "\nWer gerade spricht, steht im Kontext (an der Stimme erkannt, am Bildschirm gewählt, Handy der Person oder unklar). Sprich die Person ab und zu mit Namen an. " +
      "Ist der Sprecher unklar, antworte einfach normal – frag nur kurz „Wer spricht gerade?“, wenn es wirklich darauf ankommt (z. B. „meine Termine“, „erinner mich“, Nachrichten in jemandes Namen, Smart Home, Dinge nur für Erwachsene) oder ein Werkzeug danach verlangt. Nennt jemand seinen Namen, rufe set_speaker auf.";
  }
  if (S.foodPrefs) s += "\nEssensvorlieben der Familie: " + S.foodPrefs;
  s += "\n- „Merk dir …“ / „Vergiss …“ / „Was weißt du über …“: memory. Stundenplan, feste Wochentermine, „Was braucht … morgen?“: timetable. Fotos von Briefen: letter save.";
  s += memoryPromptBlock(p) + timetablePromptBlock();
  s += "\nHaushalt: " + (S.planPeople || 4) + " Personen" + (S.planMaxMinutes ? ", werktags max. " + S.planMaxMinutes + " Minuten Kochzeit" : "") + (S.planBudget ? ", Essensbudget ca. " + S.planBudget + " € pro Woche" : "") + ".";
  if (p.kid) s += "\n\n" + (p.prompt || KID_PROMPT) + "\n\n" + KID_RULES;
  else if (p.household) s += "\n\n" + HOUSE_RULES;
  else if (p.prompt) s += "\n\nZusätzliche Anweisungen für dieses Profil: " + p.prompt;
  if (kidMode && KID_MODES[kidMode] && !p.remote) s += "\n\n" + KID_MODES[kidMode].prompt;
  return s;
}
function turnContext() {
  const parts = ["Uhrzeit: " + new Date().toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" })];
  if (members().length) { const sp = speakerInfo(); if (sp.text) parts.push("Sprecher: " + sp.text); }
  if (calReady()) { const c = calSpoken(todayIso()); if (c) parts.push("Termine heute: " + c); }
  const on = openNotes(); if (on.length) parts.push("Pinnwand: " + on.length + " offene Nachricht" + (on.length > 1 ? "en" : ""));
  const dl = openDeadlines(3); if (dl.length) parts.push("Fristen bald: " + dl.slice(0, 3).map(x => x.d.date + " " + x.d.what).join("; "));
  if (recipe) { const st = recipe.steps[recipe.step]; parts.push("Koch-Modus offen: „" + recipe.title + "“, " + recipe.servings + " Portionen, Schritt " + (recipe.step + 1) + "/" + recipe.steps.length + ": " + st.text); }
  const running = [...timers.values()].filter(t => !t.done);
  if (running.length) parts.push("Laufende Timer: " + running.map(t => t.label + " (noch " + spokenTime(Math.ceil((t.end - Date.now()) / 1000)) + ")").join(", "));
  if (plan[todayIso()]) parts.push("Heute geplant: " + plan[todayIso()]);
  const exp = pantryExpiring(2);
  if (exp.length) parts.push("Läuft bald ab: " + exp.slice(0, 5).map(i => i.name + " (" + expiryText(i.expires) + ")").join(", "));
  if (radioNow && !radioEl.paused) parts.push("Radio läuft: " + radioNow.name);
  return "<kontext>" + parts.join(" · ") + "</kontext>";
}

/* Letzten Block als Cache-Punkt markieren (Kopie, Verlauf bleibt unverändert) */
function withCachePoint(msgs) {
  const out = msgs.slice(), last = out[out.length - 1];
  const content = typeof last.content === "string" ? [{ type: "text", text: last.content }] : last.content.map(b => Object.assign({}, b));
  content[content.length - 1] = Object.assign({}, content[content.length - 1], { cache_control: { type: "ephemeral" } });
  out[out.length - 1] = { role: last.role, content };
  return out;
}

/* ---------------- Streaming-Aufruf ---------------- */
async function streamClaude(model, p, messages, h, o) {
  o = o || {};
  const body = {
    model, max_tokens: o.maxTokens || 2048, stream: true,
    system: [{ type: "text", text: o.system || systemPrompt(p), cache_control: { type: "ephemeral" } }],
    tools: o.noTools ? [] : buildTools(p),
    messages: withCachePoint(messages)
  };
  if (!body.tools.length) delete body.tools;
  const usesFetch = (body.tools || []).some(t => t.type && t.type.startsWith("web_fetch"));
  const r = await fetch(apiBase() + "/messages", { method: "POST", headers: apiHeaders(usesFetch ? webFetchBeta : null), body: JSON.stringify(body) });
  if (!r.ok) throw await apiError(r);
  const reader = r.body.getReader(), dec = new TextDecoder();
  const blocks = [], json = {}, msg = { usage: {}, stop_reason: null };
  let buf = "";
  const handle = ev => {
    switch (ev.type) {
      case "message_start": Object.assign(msg.usage, (ev.message && ev.message.usage) || {}); break;
      case "content_block_start": {
        const b = JSON.parse(JSON.stringify(ev.content_block));
        if (b.type === "text") { b.text = b.text || ""; delete b.citations; }
        if (b.type === "thinking") { b.thinking = b.thinking || ""; b.signature = b.signature || ""; }
        blocks[ev.index] = b; json[ev.index] = "";
        break;
      }
      case "content_block_delta": {
        const b = blocks[ev.index], d = ev.delta; if (!b) break;
        if (d.type === "text_delta") { b.text += d.text; h.onText && h.onText(d.text); }
        else if (d.type === "input_json_delta") json[ev.index] += d.partial_json;
        else if (d.type === "citations_delta") (b.citations = b.citations || []).push(d.citation);
        else if (d.type === "thinking_delta") b.thinking += d.thinking || "";       // neuere Modelle denken von sich aus mit –
        else if (d.type === "signature_delta") b.signature += d.signature || "";    // Denk-Blöcke müssen unverändert zurück

        break;
      }
      case "content_block_stop": {
        const b = blocks[ev.index]; if (!b) break;
        if (b.type === "tool_use" || b.type === "server_tool_use") { try { b.input = json[ev.index] ? JSON.parse(json[ev.index]) : (b.input || {}); } catch (e) { b.input = {}; } }
        if (b.type === "text") h.onTextEnd && h.onTextEnd();
        break;
      }
      case "message_delta":
        if (ev.delta && ev.delta.stop_reason) msg.stop_reason = ev.delta.stop_reason;
        if (ev.usage) for (const [k, v] of Object.entries(ev.usage)) if (v != null) msg.usage[k] = v;
        break;
      case "error": { const e = new Error((ev.error && ev.error.message) || "Verbindung zu Claude unterbrochen"); e.status = ev.error && ev.error.type === "overloaded_error" ? 529 : 0; throw e; }
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const raw = buf.slice(0, i); buf = buf.slice(i + 2);
      const data = raw.split("\n").filter(l => l.startsWith("data:")).map(l => l.slice(5).trim()).join("");
      if (data) handle(JSON.parse(data));
    }
  }
  // Unvollständige Denk-Blöcke (ohne Inhalt und Signatur) würde die API beim Weiterreichen ablehnen
  const content = blocks.filter(b => b && !(b.type === "thinking" && !b.thinking && !b.signature));
  return { content, stop_reason: msg.stop_reason, usage: msg.usage };
}

/* ---------------- Gesprächsablauf ---------------- */
let turns = [];   // je Runde eine Liste von Nachrichten

function idleStatus() {
  return S.wakeEnabled ? "Sag „" + (S.wakeWord || "Kira") + "“ oder tippe auf das Mikrofon" : "Tippe auf das Mikrofon und sprich";
}

/* Eingabe verteilen: Koch-Befehle und Schnellbefehle (gratis) zuerst, dann Claude */
async function routeInput(text) {
  activity(); dashClose();
  if (recipe && text.trim().split(/\s+/).length <= 6 && recipeCommand(text)) { newGroup(); add("user", text); return; }
  const n = norm(text);
  if (sosLocal(text)) return;                                  // Notfall & „hol Mama“ – immer sofort
  if (videoCommand(text)) { newGroup(); add("user", text); return; }
  if (musicBoxCommand(n)) { newGroup(); add("user", text); return; }      // Spieluhr / Zähneputzen beenden
  if (kitchenCmd(text)) return;                              // Handy: Musik/Video in der Küche steuern
  if (/^(stopp?|stop|ruhe|sei still|halt|aus|mach aus|danke das wars|danke das ist alles)$/.test(n)) {
    const wasSpeaking = speaking; stopSpeaking(); stopAlarm();
    if (!wasSpeaking && radioIsOn()) radioStop();
    setStatus("Okay."); return;
  }
  // „Ich bin Lena“ / „Hier ist Papa, …“ – merkt sich den Sprecher
  if (members().length) { const intro = vidHandleIntro(text); if (intro) { if (intro.handled) return; text = intro.rest; } }
  if (!busy) {
    try { if (iconTourLocal(text)) return; } catch (e) { console.warn(e); }
    try { if (storyFeaturesLocal(text)) return; } catch (e) { console.warn(e); }
    try { if (kidsLocal(text)) return; } catch (e) { console.warn(e); }
    try { if (songLocal(text)) return; } catch (e) { console.warn(e); }
    try { if (await tryLocalCommand(text)) return; } catch (e) { console.warn(e); }
  }
  handleInput(text);
}

async function handleInput(text, image, opts) {
  opts = opts || {};
  if (busy) return;
  if (hubRelay()) return hubHandleInput(text, image, opts);   // Handy ohne Key: das Tablet antwortet
  if (!claudeReady()) { addSystem("Bitte zuerst den API-Key in den Einstellungen eintragen."); openSettings(); return; }
  abortListening(); stopSpeaking(); wakePause();

  const p = profile();
  const bd = budgetDecision();
  newGroup();
  if (bd.warn) add("warn", "⚠️ " + bd.warn);
  if (bd.blocked) {
    add("user", text || "📷");
    add("warn", "⛔ " + bd.note);
    await speak(p.kid ? "Für diesen Monat ist leider Schluss. Frag bitte Mama oder Papa." : bd.note);
    return;
  }
  if (bd.note) add("warn", "ℹ️ " + bd.note);

  turnHasUrl = /https?:\/\/\S+/.test(text || "") || turns.slice(-2).some(t => JSON.stringify(t[0].content).match(/https?:\/\//));
  const u = add("user", opts.label || text || "");
  const content = [{ type: "text", text: turnContext() }];
  if (image) {
    const img = el("img"); img.src = image.preview; u.prepend(img);
    content.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image.data } });
  }
  content.push({ type: "text", text: text || "Was kann ich mit diesen Zutaten kochen? Nenne kurz, was du erkennst, und schlag 2–3 Gerichte vor." });

  busy = true; updateMic(); setStatus("KIRA denkt nach …");
  const thinking = el("div", "msg thinking"); thinking.append(el("span", "dots", "Moment"));
  addEl(thinking);
  const turn = [{ role: "user", content }];
  turns.push(turn);

  rateFactor = kidMode === "story" ? 0.9 : 1;
  const speech = speechSession();
  const tally = { in: 0, out: 0, cr: 0, cw: 0, searches: 0 };
  let spokenAny = false, cites = [], bubble = null, pending = "";
  const say = list => list.forEach(s => { speech.push(s); spokenAny = true; });
  const h = {
    onText: d => {
      if (!bubble) { thinking.remove(); bubble = add("assistant", ""); setStatus("🔊 KIRA antwortet …"); }
      bubble.textContent += d; scrollDown();
      pending += d; const r = takeSentences(pending, false); pending = r.rest; say(r.out);
    },
    onTextEnd: () => { const r = takeSentences(pending, true); pending = ""; say(r.out); }
  };
  const model = opts.model && bd.model === p.model && !p.kid ? opts.model : bd.model;

  try {
    for (let step = 0; step < 8; step++) {
      let data;
      try { data = await streamClaude(model, p, turns.slice(-MAX_TURNS).flat(), h); }
      catch (e) {
        if (e.status === 400 && /web.?search/i.test(e.raw || "") && !webSearchDisabled) {
          webSearchDisabled = true;
          add("warn", "ℹ️ Websuche ist für deinen API-Key nicht freigeschaltet (Claude Console → Settings → Privacy). Ich antworte ohne.");
          step--; continue;
        }
        if (e.status === 400 && /anthropic-beta|beta header/i.test(e.raw || "") && webFetchBeta) { webFetchBeta = null; step--; continue; }
        if (e.status === 400 && /web.?fetch/i.test(e.raw || "") && !webFetchDisabled) {
          webFetchDisabled = true;
          add("warn", "ℹ️ Seiten abrufen (Web Fetch) ist für deinen API-Key nicht freigeschaltet. Ich versuche es ohne.");
          step--; continue;
        }
        throw e;
      }
      const us = data.usage || {};
      tally.in += us.input_tokens || 0; tally.out += us.output_tokens || 0;
      tally.cr += us.cache_read_input_tokens || 0; tally.cw += us.cache_creation_input_tokens || 0;
      tally.searches += (us.server_tool_use && us.server_tool_use.web_search_requests) || 0;

      const blocks = data.content.filter(b => !(b.type === "text" && !b.text));
      turn.push({ role: "assistant", content: blocks.length ? blocks : [{ type: "text", text: "…" }] });
      blocks.forEach(b => (b.citations || []).forEach(c => { if (c.url && !cites.some(x => x.url === c.url)) cites.push({ url: c.url, title: c.title || c.url }); }));
      bubble = null;

      if (data.stop_reason === "pause_turn") { setStatus("🔎 Suche weiter …"); continue; }
      if (data.stop_reason !== "tool_use") break;

      const results = [];
      for (const b of blocks.filter(b => b.type === "tool_use")) {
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
    const cost = costOf(model, tally);
    recordUsage(p.id, tally, cost);
    renderUsage();
    const totalIn = tally.in + tally.cr + tally.cw;
    addEl(el("div", "meta", modelInfo(model).short + " · ↑" + fmtNum(totalIn) + " ↓" + fmtNum(tally.out) + " Tokens" +
      (tally.cr ? " · ♻ " + Math.round(tally.cr / Math.max(1, totalIn) * 100) + " % aus Cache" : "") +
      (tally.searches ? " · " + tally.searches + " Suche" + (tally.searches > 1 ? "n" : "") : "") + " · " + fmtUsd(cost, 5)));

    if (turn[turn.length - 1].role !== "assistant") turns.pop(); else compactTurn(turn);
  } catch (e) {
    thinking.remove(); turns.pop();
    add("error", "⚠️ " + (e.message === "Failed to fetch" || e.message === "network error" ? "Keine Verbindung zu Anthropic – WLAN prüfen." : e.message));
    if (e.status === 401) openSettings();
  }

  busy = false; updateMic();
  await speech.end();
  rateFactor = 1;
  if (recipe && recipe.speakFirst) { recipe.speakFirst = false; await sayStep(); }
  setStatus(idleStatus());
  activity();
  if ((S.convo || kidMode === "quiz") && spokenAny && !listening && !recipeIsOpen() && !mediaKind) setTimeout(startListening, 350);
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
$("photoBtn").addEventListener("click", () => { unlockAudio(); photoMenu(); });
async function photoSend(blob) {
  try {
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(blob); });
    const text = $("textInput").value.trim() || pendingPhotoPrompt || ""; $("textInput").value = ""; pendingPhotoPrompt = null;
    handleInput(text || (kidMode === "homework" ? "Hier ist meine Hausaufgabe. Hilf mir bitte beim ersten Schritt." : ""), { data, preview: URL.createObjectURL(blob) });
  } catch (err) { add("error", "⚠️ " + err.message); }
}
["photoInput", "photoPick"].forEach(id => $(id).addEventListener("change", async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = "";
  if (!f) return;
  try { photoSend(await resizeImage(f, 1568, 0.85)); } catch (err) { add("error", "⚠️ " + err.message); }
}));

/* ---------------- Modelle ---------------- */
async function fetchModels() {
  const r = await fetch(apiBase() + "/models?limit=100", { headers: apiHeaders() });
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
  addSystem("Modell für „" + p.name + "“: " + modelInfo(p.model).label);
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
  const rows = [["Anfragen an Claude", fmtNum(usage.req)], ["Schnellbefehle ohne KI", fmtNum(usage.local || 0)],
    ["Input-Tokens", fmtNum(usage.in)], ["  davon aus dem Cache", fmtNum(usage.cacheRead || 0)], ["Output-Tokens", fmtNum(usage.out)], ["Websuchen", fmtNum(usage.searches || 0)],
    ["Kosten gesamt", fmtUsd(usage.cost, 4)], ["Diesen Monat gesamt", fmtUsd(usage.monthCost, 4) + (S.budget > 0 ? " von $" + Number(S.budget).toFixed(2) : "")]];
  S.profiles.forEach(pr => rows.push(["  " + pr.emoji + " " + pr.name + " (Monat)", fmtUsd(usage.byProfile[pr.id] || 0, 4) + (pr.budget > 0 ? " von $" + Number(pr.budget).toFixed(2) : "")]));
  rows.forEach(([a, b]) => st.append(el("span", null, a), el("span", null, b)));
}
