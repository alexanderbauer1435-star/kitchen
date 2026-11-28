"use strict";
/* ============================================================
   KIRA – Einstellungen, Profile, Schalter
   ============================================================ */

const FIELDS = {   // Eingabefeld-ID → Einstellung
  sKey: "key", sLoc: "location", sCountry: "country", sLang: "lang", sPin: "pin",
  sTtsProvider: "ttsProvider", sVoice: "voice", sRate: "rate",
  sOaKey: "openaiKey", sOaModel: "openaiModel", sOaVoice: "openaiVoice",
  sElKey: "elevenKey", sElVoice: "elevenVoice", sElModel: "elevenModel",
  sWakeWord: "wakeWord", sIdle: "idleMinutes", sCal: "calendarUrl", sPhotoSec: "photoSeconds", sNightFrom: "nightFrom", sNightTo: "nightTo",
  sTdToken: "todoistToken", sTdProject: "todoistProject", sHaUrl: "haUrl", sHaToken: "haToken",
  sBudget: "budget", sBudgetAction: "budgetAction", sSleep: "sleepMinutes",
  sBriefTime: "briefingTime", sBriefDays: "briefingDays", sBriefRadio: "briefingRadio",
  sSrvUrl: "serverUrl", sSrvToken: "serverToken"
};
const CHECKS = { sWeb: "webSearch", sConvo: "convo", sKeepAwake: "keepAwake", sTts: "tts", sWake: "wakeEnabled", sNight: "nightDim",
  sBigView: "bigView", sSplit: "splitView", sLocal: "localCommands", sMotion: "motion",
  sBriefing: "briefing", sBriefMotion: "briefingWaitMotion", sBriefNews: "briefingNews", sSrvClaude: "serverClaude", sSrvSync: "serverSync" };
const NUMERIC = new Set(["rate", "idleMinutes", "photoSeconds", "nightFrom", "nightTo", "budget", "sleepMinutes"]);
let draftProfiles = null;

async function openSettings() {
  if (claudeReady() && !(await requirePin("Einstellungen sind mit der Eltern-PIN geschützt."))) return;
  wakePause(); stopListening();
  for (const [id, k] of Object.entries(FIELDS)) if ($(id)) $(id).value = S[k] == null ? "" : S[k];
  for (const [id, k] of Object.entries(CHECKS)) $(id).checked = !!S[k];
  $("rateVal").textContent = Number(S.rate).toFixed(2);
  $("originHint").textContent = location.origin;
  draftProfiles = JSON.parse(JSON.stringify(S.profiles));
  renderProfilesEditor();
  showProviderFields();
  renderUsage(); fetchElevenSub(true);
  $("photoCount").textContent = await photoCount();
  ["testResult", "tdResult", "haResult", "ttsResult"].forEach(id => $(id).textContent = "");
  $("srvResult").textContent = syncReady() ? syncInfo : "";
  $("settings").classList.add("open");
  if (!S.key) { $("settings").querySelector("details").open = true; setTimeout(() => $("sKey").focus(), 100); }
}
function closeSettings() { $("settings").classList.remove("open"); activity(); }
$("settingsBtn").addEventListener("click", openSettings);
$("saveTop").addEventListener("click", () => $("saveBtn").click());
$("settingsClose").addEventListener("click", () => { if (claudeReady()) closeSettings(); });
$("sRate").addEventListener("input", e => { $("rateVal").textContent = Number(e.target.value).toFixed(2); });
$("sTtsProvider").addEventListener("change", showProviderFields);
function showProviderFields() {
  const v = $("sTtsProvider").value;
  document.querySelectorAll("[data-show]").forEach(n => n.hidden = n.dataset.show !== v);
}

function readForm() {
  const o = {};
  for (const [id, k] of Object.entries(FIELDS)) { if (!$(id)) continue; let v = $(id).value; if (typeof v === "string") v = v.trim(); o[k] = NUMERIC.has(k) ? Number(v) || 0 : v; }
  for (const [id, k] of Object.entries(CHECKS)) o[k] = $(id).checked;
  o.country = (o.country || "AT").toUpperCase();
  o.location = o.location || "Wien";
  o.wakeWord = o.wakeWord || "Kira";
  o.rate = o.rate || 1;
  return o;
}

$("saveBtn").addEventListener("click", () => {
  const o = readForm();
  if (o.key && !o.key.startsWith("sk-")) { $("testResult").textContent = "❌ Der Anthropic-Key muss mit sk- beginnen."; $("settings").querySelector("details").open = true; return; }
  if (o.pin && !/^\d{4,8}$/.test(o.pin)) { infoDialog("PIN ungültig", ["Die PIN muss aus 4 bis 8 Ziffern bestehen."]); return; }
  if (o.haUrl && location.protocol === "https:" && o.haUrl.startsWith("http:")) {
    infoDialog("Home Assistant", ["Die App läuft über https – der Browser blockiert dann http-Adressen. Bitte die https-Adresse von Home Assistant verwenden (z. B. Nabu Casa)."]);
  }
  const keyChanged = o.key !== S.key, tdChanged = o.todoistToken !== S.todoistToken || o.todoistProject !== S.todoistProject;
  Object.assign(S, o);
  S.profiles = draftProfiles.filter(p => p.name.trim());
  if (!S.profiles.length) S.profiles = JSON.parse(JSON.stringify(DEFAULT_PROFILES));
  if (!S.profiles.some(p => p.id === S.activeProfile)) S.activeProfile = S.profiles[0].id;
  saveS();
  wakeFatal = false; webSearchDisabled = false;
  if (tdChanged) { tdProjectId = null; tdSync(true); }
  if (syncReady()) syncNow();
  applyAll();
  closeSettings();
  if (!claudeReady()) { addSystem("Ohne API-Key kann ich nicht antworten."); return; }
  if (keyChanged) fetchModels().catch(() => {});
  addSystem("Gespeichert ✓");
});

/* ---------------- Tests ---------------- */
$("testBtn").addEventListener("click", async () => {
  const k = $("sKey").value.trim(); if (!k) { $("testResult").textContent = "Bitte erst einen Key eintragen."; return; }
  const old = S.key; S.key = k; $("testResult").textContent = "Teste …";
  try { const n = await fetchModels(); $("testResult").textContent = "✅ Verbindung OK – " + n + " Modelle verfügbar."; }
  catch (e) { $("testResult").textContent = "❌ " + (e.message === "Failed to fetch" ? "Keine Verbindung zu api.anthropic.com" : e.message); }
  S.key = old;
});
$("tdTest").addEventListener("click", async () => {
  const saved = { t: S.todoistToken, p: S.todoistProject };
  S.todoistToken = $("sTdToken").value.trim(); S.todoistProject = $("sTdProject").value.trim() || "Einkauf"; tdProjectId = null;
  $("tdResult").textContent = "Teste …";
  try { await tdProject(); $("tdResult").textContent = "✅ Verbunden – Projekt „" + S.todoistProject + "“ ist bereit."; }
  catch (e) { $("tdResult").textContent = "❌ " + tdErr(e); }
  S.todoistToken = saved.t; S.todoistProject = saved.p; tdProjectId = null;
});
$("haTest").addEventListener("click", async () => {
  const saved = { u: S.haUrl, t: S.haToken };
  S.haUrl = $("sHaUrl").value.trim(); S.haToken = $("sHaToken").value.trim(); haCache.at = 0;
  $("haResult").textContent = "Teste …";
  try {
    if (location.protocol === "https:" && S.haUrl.startsWith("http:")) throw new Error("http-Adressen werden von https-Seiten blockiert – bitte die https-Adresse verwenden.");
    await haFetch("/api/");
    const n = (await haStates()).length;
    $("haResult").textContent = "✅ Verbunden – " + n + " steuerbare Geräte gefunden.";
  } catch (e) { $("haResult").textContent = "❌ " + (e.message === "Failed to fetch" ? "Nicht erreichbar. Adresse prüfen und " + location.origin + " in Home Assistant bei CORS eintragen." : e.message); }
  S.haUrl = saved.u; S.haToken = saved.t; haCache.at = 0;
});
$("ttsTest").addEventListener("click", async () => {
  const saved = Object.assign({}, S);
  Object.assign(S, readForm(), { tts: true });
  unlockAudio();
  const out = $("ttsResult");
  const restore = () => Object.assign(S, { tts: saved.tts, ttsProvider: saved.ttsProvider, voice: saved.voice, rate: saved.rate, openaiKey: saved.openaiKey, openaiModel: saved.openaiModel,
    openaiVoice: saved.openaiVoice, elevenKey: saved.elevenKey, elevenVoice: saved.elevenVoice, elevenModel: saved.elevenModel, lang: saved.lang });
  const text = "Hallo, ich bin Kira. So klinge ich in der Küche.";
  if (S.ttsProvider === "device") { out.textContent = "Tablet-Stimme wird abgespielt …"; await speak(text, true); out.textContent = "✅ Tablet-Stimme abgespielt."; restore(); return; }
  if (!cloudReady()) { out.textContent = "❌ Bitte " + (S.ttsProvider === "openai" ? "den OpenAI-Key" : "API-Key und Voice-ID") + " eintragen."; restore(); return; }
  out.textContent = "Verbinde mit " + (S.ttsProvider === "openai" ? "OpenAI" : "ElevenLabs") + " …";
  try {
    stopSpeaking();
    const blob = await cloudFetch(text);
    out.textContent = "✅ Verbindung OK – Stimme wird abgespielt (" + Math.round(blob.size / 1024) + " KB).";
    const my = ++speakToken; speaking = true; updateMic();
    await playBlob(blob, my);
    if (my === speakToken) { speaking = false; updateMic(); }
  } catch (e) {
    out.textContent = "❌ " + ttsErrorHint(e.message);
  }
  restore();
});
function ttsErrorHint(m) {
  const t = String(m || "");
  if (/failed to fetch|network/i.test(t)) return "Keine Verbindung zum Sprachdienst (Internet oder Adresse prüfen).";
  if (/free|paid|subscription|not available/i.test(t)) return t + " – Diese Stimme ist im Gratis-Plan über die API nicht nutzbar. Nimm eine Standardstimme (Voices → My Voices / Default) oder erstelle eine eigene mit Voice Design.";
  if (/voice.*not.*found|voice_not_found|404/i.test(t)) return t + " – Die Voice-ID stimmt nicht. Bitte erneut kopieren.";
  if (/401|invalid.*api|api.?key|unauthori/i.test(t)) return t + " – Der API-Key ist ungültig oder hat keine Berechtigung für Text to Speech.";
  if (/permission|missing_permissions|403/i.test(t)) return t + " – Dem API-Key fehlt die Berechtigung „Text to Speech“.";
  if (/quota|credits|limit/i.test(t)) return t + " – Das Guthaben ist für diesen Monat aufgebraucht.";
  return t;
}

$("briefNow").addEventListener("click", () => { closeSettings(); runBriefing("manual"); });
$("ttsCacheClear").addEventListener("click", async () => { await clearTtsCache(); $("ttsResult").textContent = "Sprach-Cache geleert."; });

/* ---------------- Fotos ---------------- */
$("photoAdd").addEventListener("click", () => $("photoFiles").click());
$("photoFiles").addEventListener("change", async e => {
  const files = [...(e.target.files || [])]; e.target.value = "";
  if (!files.length) return;
  $("photoCount").textContent = "lädt …";
  const n = await photoAddFiles(files);
  $("photoCount").textContent = await photoCount();
  setStatus(n + " Foto(s) hinzugefügt.");
});
$("photoClear").addEventListener("click", async () => {
  if (!(await confirmDialog("Alle Fotos löschen?", "Die Fotos werden nur aus KIRA entfernt, nicht aus der Galerie.", "Löschen"))) return;
  await photoClear(); $("photoCount").textContent = "0";
});
$("dashPreview").addEventListener("click", () => {
  Object.assign(S, { calendarUrl: $("sCal").value.trim(), photoSeconds: Number($("sPhotoSec").value) || 30 });
  closeSettings(); dashOpen();
});

/* ---------------- Verbrauch & Chat ---------------- */
$("resetUsageBtn").addEventListener("click", async () => {
  if (!(await confirmDialog("Zähler zurücksetzen?", "Alle Verbrauchszähler werden auf null gesetzt.", "Zurücksetzen"))) return;
  resetUsage(); renderUsage();
});
$("clearChatBtn").addEventListener("click", () => { turns = []; chatInner.innerHTML = ""; curGroup = null; closeSettings(); showHome(); });

/* ---------------- Profile-Editor ---------------- */
function renderProfilesEditor() {
  const box = $("profilesEditor"); box.innerHTML = "";
  draftProfiles.forEach((p, idx) => {
    const c = el("div", "profile-card");
    const row1 = el("div", "row");
    row1.append(fieldInput("Symbol", p.emoji, v => p.emoji = v || "🙂", 4), fieldInput("Name", p.name, v => p.name = v));
    const modelSel = el("select");
    for (const [id, info] of Object.entries(allModels())) { const o = el("option", null, info.label); o.value = id; modelSel.appendChild(o); }
    modelSel.value = p.model; modelSel.addEventListener("change", () => p.model = modelSel.value);
    const row2 = el("div", "row");
    row2.append(wrapField("Modell", modelSel), fieldInput("Budget/Monat in USD (0 = keins)", p.budget, v => p.budget = Number(v) || 0, null, "number"));
    const ta = el("textarea"); ta.value = p.prompt || ""; ta.placeholder = "Zusätzliche Anweisungen, z. B. „Wir essen vegetarisch.“";
    ta.addEventListener("input", () => p.prompt = ta.value);
    c.append(row1, row2, wrapField("Eigene Anweisungen für dieses Profil", ta),
      toggleRow("Kinder-Profil (kindgerecht, Budget-Stopp, PIN zum Verlassen)", p.kid, v => p.kid = v),
      toggleRow("Websuche erlaubt", p.web, v => p.web = v),
      toggleRow("Smart Home erlaubt", p.ha, v => p.ha = v));
    if (draftProfiles.length > 1) {
      const del = el("button", "btn danger", "Profil löschen");
      del.addEventListener("click", () => { draftProfiles.splice(idx, 1); renderProfilesEditor(); });
      c.appendChild(del);
    }
    box.appendChild(c);
  });
}
function wrapField(label, input) { const f = el("div", "field"); f.append(el("label", null, label), input); return f; }
function fieldInput(label, value, onChange, maxLen, type) {
  const i = el("input"); i.value = value == null ? "" : value; if (maxLen) i.maxLength = maxLen; if (type) i.type = type;
  i.addEventListener("input", () => onChange(i.value.trim()));
  const f = wrapField(label, i); if (maxLen) f.style.maxWidth = "110px"; return f;
}
function toggleRow(label, value, onChange) {
  const r = el("div", "toggle"), cb = el("input"); cb.type = "checkbox"; cb.checked = !!value;
  cb.addEventListener("change", () => onChange(cb.checked));
  r.append(el("span", null, label), cb); return r;
}
$("addProfile").addEventListener("click", () => {
  draftProfiles.push({ id: "p" + Date.now().toString(36), name: "Neues Profil", emoji: "🙂", model: CHEAP_MODEL, budget: 0, kid: false, web: true, ha: true, prompt: "" });
  renderProfilesEditor();
});

/* ---------------- Profil wechseln ---------------- */
function renderProfileBtn() { const p = profile(); $("profileBtn").textContent = p.emoji + " " + p.name + " ▾"; }
$("profileBtn").addEventListener("click", e => {
  e.stopPropagation();
  const m = $("profileMenu"); m.innerHTML = "";
  S.profiles.forEach(p => {
    const b = el("button", p.id === S.activeProfile ? "active" : "", p.emoji + "  " + p.name + (p.kid ? "  · Kinder" : ""));
    b.addEventListener("click", () => { m.classList.remove("open"); switchProfile(p.id); });
    m.appendChild(b);
  });
  const r = $("profileBtn").getBoundingClientRect();
  m.style.left = Math.min(r.left, window.innerWidth - 240) + "px"; m.style.top = (r.bottom + 6) + "px";
  m.classList.add("open");
});
document.addEventListener("click", e => { if (!e.target.closest("#profileMenu")) $("profileMenu").classList.remove("open"); });
async function switchProfile(id) {
  if (id === S.activeProfile) return;
  if (profile().kid && !(await requirePin("Zum Verlassen des Kinder-Profils bitte die Eltern-PIN eingeben."))) return;
  S.activeProfile = id; saveS();
  turns = []; kidMode = null;
  applyAll();
  const p = profile();
  showHome();
  addSystem(p.emoji + " Profil „" + p.name + "“ aktiv · " + modelInfo(p.model).short + (p.budget > 0 ? " · Budget $" + Number(p.budget).toFixed(2) + "/Monat" : ""));
}

/* ---------------- Schalter in der Kopfzeile ---------------- */
$("wakeBtn").addEventListener("click", () => {
  if (!SR) { setStatus("Spracherkennung wird in diesem Browser nicht unterstützt."); return; }
  S.wakeEnabled = !S.wakeEnabled; wakeFatal = false; saveS();
  if (!S.wakeEnabled) wakePause();
  unlockAudio(); renderWake();
  setStatus(S.wakeEnabled ? "👂 Ich höre auf „" + S.wakeWord + "“." : "Aktivierungswort aus.");
});
$("muteBtn").addEventListener("click", () => {
  S.tts = !S.tts; saveS(); if (!S.tts) stopSpeaking();
  renderMute(); setStatus(S.tts ? "Vorlesen an" : "Vorlesen aus");
});
function renderMute() { $("muteBtn").textContent = S.tts ? "🔊" : "🔇"; $("muteLbl").textContent = S.tts ? "Ton an" : "Ton aus"; }
$("fsBtn").addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => setStatus("Vollbild nicht möglich – über „Zum Startbildschirm“ installieren."));
});

function applyAll() {
  renderTtsUsage(); fetchElevenSub(false);
  renderProfileBtn(); fillModelSelects(); renderUsage(); renderMute(); renderWake(); renderShop(); renderQuick(); applyView(); applyWakeLock();
}
