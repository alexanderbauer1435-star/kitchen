"use strict";
/* ============================================================
   KIRA – Einstellungen, Profile, Verbrauch
   ============================================================ */

/* Claude direkt oder über den eigenen Server (Cloudflare Worker) */
function serverClaude() { return !!(S.serverClaude && S.serverUrl && S.serverToken); }
function apiBase() { return serverClaude() ? S.serverUrl.replace(/\/+$/, "") + "/v1" : "https://api.anthropic.com/v1"; }

/* Preise in USD je 1 Mio. Tokens (Anthropic-Listenpreise, Stand Nov. 2026).
   read = Cache-Lesen; Cache-Schreiben (5 Min.) kostet das 1,25-Fache des Input-Preises. */
const MODELS = {
  "claude-haiku-5-5":  { label: "Haiku 5.5 – schnell & günstig", short: "Haiku 5.5",  in: 0.10, out: 0.50,  read: 0.01 },
  "claude-sonnet-5-5": { label: "Sonnet 5.5 – ausgewogen",       short: "Sonnet 5.5", in: 2.00, out: 10.00, read: 0.10 },
  "claude-opus-5-5":   { label: "Opus 5.5 – am klügsten",        short: "Opus 5.5",   in: 4.00, out: 20.00, read: 0.20 },
  "claude-fable-5-2":  { label: "Fable 5.2 – Spitzenklasse",     short: "Fable 5.2",  in: 8.00, out: 40.00, read: 0.80 }
};
const CACHE_WRITE_FACTOR = 1.25;
const CHEAP_MODEL = "claude-haiku-5-5";
const WEB_SEARCH_COST = 0.01;   // USD je Suche ($10 je 1.000)
const MAX_TURNS = 8;            // Gesprächsrunden, die als Kontext mitgehen

const KID_PROMPT = "Du sprichst gerade mit Kindern. Verwende einfache, kurze Sätze und eine freundliche, ermutigende Art. " +
  "Erkläre Dinge anschaulich mit Beispielen aus dem Alltag. Keine gruseligen, gewalttätigen oder für Kinder ungeeigneten Inhalte. " +
  "Bei Fragen zu Gefahren (Herd, Messer, Strom, Medikamente) sag, dass sie einen Erwachsenen holen sollen. " +
  "Sei geduldig, lobe Neugier und stelle gern eine kleine Gegenfrage, damit sie selbst nachdenken.";
/* Gilt für alle Kinderprofile – auch wenn die Eltern einen eigenen Kinder-Prompt eintragen */
const KID_RULES = `Wichtige Regeln, wenn Kinder mit dir sprechen:
- Christkind, Nikolo, Osterhase und Zahnfee: Verrate nie, dass es sie nicht gibt oder wer die Geschenke wirklich bringt. Bei Zweifeln liebevoll zurückfragen („Was glaubst du denn?“) und sagen, dass das ein schönes Thema für Mama oder Papa ist. Familienregeln aus dem Gedächtnis haben Vorrang.
- Große Fragen (Woher kommen Babys? Was passiert, wenn man stirbt? Krieg, schlimme Nachrichten, Gott, der Körper): kurz, ehrlich, liebevoll, ohne Details, ohne Angst zu machen. Danach vorschlagen, mit Mama oder Papa weiterzureden, und die Eltern mit tell_parents leise informieren.
- Gefühle (traurig, wütend, Angst, Streit, gehauen worden): zuhören, trösten, ernst nehmen, nicht urteilen; vorschlagen, einen Erwachsenen zu holen; die Eltern mit tell_parents informieren.
- Verletzt, Blut, verbrannt, etwas Gefährliches geschluckt, Feuer, Rauch, Gasgeruch, jemand atmet nicht oder wacht nicht auf: sofort emergency aufrufen.
- „Hol Mama/Papa“: call_parent.
- Keine Geheimnisse vor den Eltern, außer schönen Überraschungen (Geschenke, Wunschzettel). Wenn jemand ein Kind bittet, etwas geheim zu halten, das sich nicht gut anfühlt: sag freundlich, dass man so etwas immer Mama oder Papa erzählen darf.
- Frag nie nach Adresse, Schule, Passwörtern oder Fotos. Nichts kaufen oder bestellen – Wünsche kommen auf den Wunschzettel (wishlist).`;
const HOUSE_RULES = "Am Familien-Tablet hören oft Kinder mit: Verrate nie, dass es Christkind, Nikolo, Osterhase oder Zahnfee nicht gibt. Bei Verletzung, Feuer, Rauch, Vergiftung oder Atemnot sofort emergency aufrufen.";

const DEFAULT_PROFILES = [
  { id: "family", name: "Familie", emoji: "👨‍👩‍👧", model: CHEAP_MODEL, budget: 0, kid: false, web: true,  ha: true,  prompt: "", household: true },
  { id: "kids",   name: "Kinder",  emoji: "🧒",     model: CHEAP_MODEL, budget: 1, kid: true,  web: false, ha: false, prompt: KID_PROMPT }
];

const DEFAULTS = {
  key: "", location: "Wien", country: "AT", lang: "de-AT",
  tts: true, ttsProvider: "device", voice: "", rate: 1.0,
  openaiKey: "", openaiModel: "gpt-4o-mini-tts", openaiVoice: "coral",
  elevenKey: "", elevenVoice: "", elevenModel: "eleven_flash_v2_5",
  convo: false, keepAwake: true, webSearch: true,
  wakeEnabled: false, wakeWord: "Kira", micPause: "auto", followUp: true,
  idleMinutes: 3, calendarUrl: "", photoSeconds: 30, nightDim: true, nightFrom: 22, nightTo: 6,
  todoistToken: "", todoistProject: "Einkauf",
  haUrl: "", haToken: "",
  budget: 10, budgetAction: "downgrade",
  pin: "",
  bigView: true, splitView: true, localCommands: true, owl: true, owlGame: true,
  motion: false, sleepMinutes: 30,
  radioVolume: 0.6, radioLast: "",
  briefing: false, briefingTime: "07:00", briefingDays: "all", briefingWaitMotion: true, briefingNews: false, briefingRadio: "",
  serverUrl: "", serverToken: "", serverClaude: false, serverSync: false,
  profiles: DEFAULT_PROFILES, activeProfile: "family",
  // Stimmerkennung & Aktivierungswort offline
  voiceId: true, voiceTap: true, voiceTapBroken: false, voiceTrust: 0.72,
  wakeEngine: "google", pvKey: "", pvKeyword: "", pvKeywordName: "", pvSensitivity: 0.6,
  // Gerät, Pinnwand, Handys
  deviceRole: "tablet", deviceMember: "", ntfyServer: "https://ntfy.sh", ntfyTopic: "", ntfyListen: true, notesAnnounce: true,
  // Google-Familienkalender (über den KIRA-Server)
  calEnabled: false, calName: "Familienkalender",
  // Rezepte & Wochenplaner
  webFetch: true, foodPrefs: "", planPeople: 4, planBudget: "", planMaxMinutes: 40,
  // Schule
  packReminder: true, packTime: "19:00",
  // Tablet-Zentrale
  hubEnabled: false, hubClient: false, hubKey: "", hubTopic: "", pushPrivate: true,
  // Bilder & Lieder, Bildschirm
  kidsSongListOnly: true, storyText: false, goodnightMin: 15, videoRule: "day", iconVoice: "kids", videoLimitMin: 30, drawModel: "", nightSleep: false, parentNotes: true, sosNumbers: true
};

const store = {
  get(k, d) { try { const v = localStorage.getItem("kira_" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("kira_" + k, JSON.stringify(v)); } catch (e) {} }
};

const S = Object.assign({}, JSON.parse(JSON.stringify(DEFAULTS)), store.get("settings", {}));

/* Übernahme aus Version 2 (Küchen-Assistent) */
(function migrate() {
  try {
    if (!S.key) { const old = JSON.parse(localStorage.getItem("ka_key") || "null"); if (old) S.key = old; }
    const oldLoc = JSON.parse(localStorage.getItem("ka_location") || "null");
    if (oldLoc && !store.get("settings")) S.location = oldLoc;
    // v6: „Familie“ ist das gemeinsame Haushaltsprofil (wenn niemand erkannt wurde)
    // v7.2: ElevenLabs Flash v2.5 ist halb so teuer und schneller – alten Standard umstellen
    if (!store.get("flashMigrated", false)) { if (!S.elevenModel || S.elevenModel === "eleven_multilingual_v2") S.elevenModel = "eleven_flash_v2_5"; store.set("flashMigrated", true); if (store.get("settings")) store.set("settings", S); }
    if (!S.profiles.some(p => p.household)) { const f = S.profiles.find(p => p.id === "family") || S.profiles.find(p => !p.kid); if (f) f.household = true; }
  } catch (e) {}
})();

function saveS() { store.set("settings", S); }

/* Grundprofil = am Gerät eingestellt (z. B. „Familie“ oder gesperrt auf „Kinder“).
   Erkennt KIRA die Stimme (oder ist es das Handy einer Person), gilt deren Profil. */
function baseProfile() { return S.profiles.find(p => p.id === S.activeProfile) || S.profiles[0]; }
function profile() {
  if (typeof hubRemoteMember !== "undefined" && hubRemoteMember) { const m = S.profiles.find(p => p.id === hubRemoteMember); if (m) return m; }
  const base = baseProfile();
  if (base.kid) return base;                       // Kinder-Sperre: nur mit PIN verlassen
  const sid = typeof speakerId === "function" ? speakerId() : null;
  return (sid && S.profiles.find(p => p.id === sid)) || base;
}
function memberById(id) { return S.profiles.find(p => p.id === id) || null; }
function members() { return S.profiles.filter(p => !p.household); }

function allModels() { return Object.assign({}, MODELS, store.get("extraModels", {})); }
function modelInfo(id) { return allModels()[id] || { label: id, short: id, in: null, out: null }; }

/* ---------------- Verbrauch ---------------- */
function monthKey() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }

let usage = store.get("usage", null) || { req: 0, in: 0, out: 0, searches: 0, cost: 0, month: monthKey(), monthCost: 0, byProfile: {} };
usage.cacheRead = usage.cacheRead || 0; usage.cacheWrite = usage.cacheWrite || 0; usage.local = usage.local || 0;
usage.tts = usage.tts || { month: "", chars: 0, cached: 0 };
let session = { tokens: 0, cost: 0 };

function rollMonth() {
  if (usage.month !== monthKey()) { usage.month = monthKey(); usage.monthCost = 0; usage.byProfile = {}; store.set("usage", usage); }
}
/* u = { in, out, cr (Cache gelesen), cw (Cache geschrieben), searches } */
function costOf(model, u) {
  const p = modelInfo(model);
  const tokens = p.in == null ? 0 :
    (u.in || 0) * p.in / 1e6 + (u.cw || 0) * p.in * CACHE_WRITE_FACTOR / 1e6 +
    (u.cr || 0) * (p.read != null ? p.read : p.in * 0.1) / 1e6 + (u.out || 0) * p.out / 1e6;
  return tokens + (u.searches || 0) * WEB_SEARCH_COST;
}
function recordTts(chars, cached) {
  if (usage.tts.month !== monthKey()) usage.tts = { month: monthKey(), chars: 0, cached: 0 };
  if (cached) usage.tts.cached++; else usage.tts.chars += chars;
  store.set("usage", usage);
}
function recordLocal() { usage.local = (usage.local || 0) + 1; store.set("usage", usage); }
function recordUsage(profileId, u, cost) {
  rollMonth();
  const inTok = (u.in || 0) + (u.cr || 0) + (u.cw || 0), outTok = u.out || 0, searches = u.searches || 0;
  usage.cacheRead += u.cr || 0; usage.cacheWrite += u.cw || 0;
  usage.req++; usage.in += inTok; usage.out += outTok; usage.searches = (usage.searches || 0) + (searches || 0);
  usage.cost += cost; usage.monthCost += cost;
  usage.byProfile[profileId] = (usage.byProfile[profileId] || 0) + cost;
  store.set("usage", usage);
  session.tokens += inTok + outTok; session.cost += cost;
}
function resetUsage() {
  usage = { req: 0, in: 0, out: 0, searches: 0, cost: 0, month: monthKey(), monthCost: 0, byProfile: {}, cacheRead: 0, cacheWrite: 0, local: 0, tts: { month: monthKey(), chars: 0, cached: 0 } };
  session = { tokens: 0, cost: 0 };
  store.set("usage", usage);
}

/* Budget-Entscheidung vor jeder Anfrage */
const budgetWarned = store.get("budgetWarned", {});
function budgetDecision() {
  rollMonth();
  const p = profile();
  const pSpent = usage.byProfile[p.id] || 0;
  const ratios = [];
  if (p.budget > 0) ratios.push({ r: pSpent / p.budget, what: "Budget von „" + p.name + "“", lim: p.budget, spent: pSpent });
  if (S.budget > 0) ratios.push({ r: usage.monthCost / S.budget, what: "Gesamtbudget", lim: S.budget, spent: usage.monthCost });
  const worst = ratios.sort((a, b) => b.r - a.r)[0];
  const d = { model: p.model, blocked: false, note: null, warn: null };
  if (!worst) return d;
  if (worst.r >= 1) {
    if (p.kid || S.budgetAction === "block") {
      d.blocked = true;
      d.note = "Das " + worst.what + " für diesen Monat ($" + worst.lim.toFixed(2) + ") ist aufgebraucht.";
    } else if (p.model !== CHEAP_MODEL) {
      d.model = CHEAP_MODEL;
      d.note = "Das " + worst.what + " ist erreicht – ich antworte bis Monatsende mit Haiku 5.5.";
    }
  } else if (worst.r >= 0.8) {
    const k = monthKey() + ":" + p.id + ":" + worst.what;
    if (!budgetWarned[k]) {
      budgetWarned[k] = true; store.set("budgetWarned", budgetWarned);
      d.warn = "Hinweis: " + Math.round(worst.r * 100) + " % vom " + worst.what + " verbraucht ($" + worst.spent.toFixed(2) + " von $" + worst.lim.toFixed(2) + ").";
    }
  }
  return d;
}

/* Formatierung */
function fmtNum(n) { return Math.round(n).toLocaleString("de-AT"); }
function fmtUsd(n, d) { return "$" + n.toFixed(d == null ? (n < 0.1 ? 4 : 2) : d); }
