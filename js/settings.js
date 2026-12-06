"use strict";
/* ============================================================
   KIRA – Einstellungen, Profile, Schalter
   ============================================================ */

const FIELDS = {   // Eingabefeld-ID → Einstellung
  sKey: "key", sLoc: "location", sCountry: "country", sLang: "lang", sPin: "pin",
  sTtsProvider: "ttsProvider", sVoice: "voice", sRate: "rate",
  sOaKey: "openaiKey", sOaModel: "openaiModel", sOaVoice: "openaiVoice",
  sElKey: "elevenKey", sElVoice: "elevenVoice", sElModel: "elevenModel", sDrawModel: "drawModel",
  sWakeWord: "wakeWord", sMicPause: "micPause", sGoodnightMin: "goodnightMin", sVideoLimit: "videoLimitMin", sVideoRule: "videoRule", sIconVoice: "iconVoice", sIdle: "idleMinutes", sCal: "calendarUrl", sPhotoSec: "photoSeconds", sNightFrom: "nightFrom", sNightTo: "nightTo",
  sTdToken: "todoistToken", sTdProject: "todoistProject", sHaUrl: "haUrl", sHaToken: "haToken",
  sBudget: "budget", sBudgetAction: "budgetAction", sSleep: "sleepMinutes",
  sBriefTime: "briefingTime", sBriefDays: "briefingDays", sBriefRadio: "briefingRadio",
  sSrvUrl: "serverUrl", sSrvToken: "serverToken",
  sVoiceTrust: "voiceTrust", sWakeEngine: "wakeEngine", sPvKey: "pvKey", sPvSens: "pvSensitivity",
  sRole: "deviceRole", sRoleMember: "deviceMember", sNtfyServer: "ntfyServer", sNtfyTopic: "ntfyTopic",
  sCalName: "calName", sFoodPrefs: "foodPrefs", sPlanPeople: "planPeople", sPlanBudget: "planBudget", sPlanMax: "planMaxMinutes"
};
const CHECKS = { sWeb: "webSearch", sConvo: "convo", sKeepAwake: "keepAwake", sTts: "tts", sWake: "wakeEnabled", sNight: "nightDim",
  sBigView: "bigView", sSplit: "splitView", sLocal: "localCommands", sMotion: "motion",
  sBriefing: "briefing", sBriefMotion: "briefingWaitMotion", sBriefNews: "briefingNews", sSrvClaude: "serverClaude", sSrvSync: "serverSync",
  sHubEnabled: "hubEnabled", sPushPrivate: "pushPrivate", sKidsSongs: "kidsSongListOnly", sNightSleep: "nightSleep", sParentNotes: "parentNotes", sSosNumbers: "sosNumbers",
  sFollowUp: "followUp", sOwl: "owl", sOwlGame: "owlGame", sStoryText: "storyText", sVoiceId: "voiceId", sVoiceTap: "voiceTap", sNtfyListen: "ntfyListen", sNotesAnnounce: "notesAnnounce", sCalEnabled: "calEnabled", sWebFetch: "webFetch" };
const NUMERIC = new Set(["goodnightMin", "videoLimitMin", "rate", "idleMinutes", "photoSeconds", "nightFrom", "nightTo", "budget", "sleepMinutes", "voiceTrust", "pvSensitivity", "planPeople", "planMaxMinutes"]);
let draftProfiles = null, draftPvKeyword = null;

async function openSettings() {
  if (claudeReady() && !(await requirePin("Einstellungen sind mit der Eltern-PIN geschützt."))) return;
  wakePause(); abortListening();
  { const dm = $("sDrawModel"); dm.innerHTML = ""; const o0 = el("option", null, "wie das Profil (günstig)"); o0.value = ""; dm.appendChild(o0);
    for (const [id, info] of Object.entries(allModels())) { const o = el("option", null, (info.short || id) + (/sonnet|opus/i.test(id) ? " – schönere Bilder, teurer" : "")); o.value = id; dm.appendChild(o); } }
  for (const [id, k] of Object.entries(FIELDS)) {
    const n = $(id); if (!n) continue;
    const v = S[k] == null ? "" : String(S[k]);
    // Auswahlfeld mit eigenem Wert (z. B. anderes ElevenLabs-Modell): Wert als Option ergänzen
    if (id === "sElModel" && v && ![...n.options].some(o => o.value === v)) { const o = el("option", null, v); o.value = v; n.appendChild(o); }
    n.value = v;
  }
  for (const [id, k] of Object.entries(CHECKS)) $(id).checked = !!S[k];
  $("rateVal").textContent = Number(S.rate).toFixed(2);
  $("originHint").textContent = location.origin;
  draftProfiles = JSON.parse(JSON.stringify(S.profiles));
  draftPvKeyword = null;
  renderProfilesEditor(); fillRoleMembers(); showWakeFields(); showRoleFields(); renderPvStatus(); renderMemory(); fillMemoryAbout(); renderHubStatus(); renderSongs(); renderAwake(); renderParentLog(); renderNtfySub();
  $("notifPerm").hidden = !("Notification" in window) || Notification.permission === "granted";
  $("hubRow").hidden = S.deviceRole === "phone"; $("annBtn").hidden = !hubIsClient(); $("hubReset").hidden = !hubIsHub();
  $("sVoiceTrust").value = String(S.voiceTrust); $("sPvSens").value = String(S.pvSensitivity);
  $("voiceIdNote").textContent = (S.voiceTapBroken || IS_ANDROID) ? "Hinweis: Auf Android teilt sich das Mikrofon nicht mit der Google-Spracherkennung. Die Stimme wird daher am Aktivierungswort erkannt – dafür das Offline-Aktivierungswort (Picovoice) einrichten. Ohne erkennt KIRA niemanden automatisch und fragt nach, wenn es wichtig ist." : "";
  $("sVoiceTap").closest(".toggle").hidden = IS_ANDROID;
  ["calResult", "ntfyResult"].forEach(id => $(id).textContent = "");
  if (S.calEnabled && calReady()) calStatus().then(t => { $("calResult").textContent = t; }).catch(() => {});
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
  const pvChanged = o.wakeEngine !== S.wakeEngine || o.pvKey !== S.pvKey || o.pvSensitivity !== S.pvSensitivity || draftPvKeyword != null || o.wakeEnabled !== S.wakeEnabled;
  const ntfyChanged = o.ntfyTopic !== S.ntfyTopic || o.ntfyServer !== S.ntfyServer || o.ntfyListen !== S.ntfyListen;
  if (o.voiceTap && !S.voiceTap) S.voiceTapBroken = false;
  if (o.ntfyServer && !/^https:\/\//.test(o.ntfyServer) && !/^http:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(o.ntfyServer)) o.ntfyServer = "https://ntfy.sh";
  Object.assign(S, o);
  cloudDown = null; cloudErrorShown = false;                 // neue Stimmen-Einstellungen → Cloud-Stimme wieder probieren
  if (draftPvKeyword != null) { S.pvKeyword = draftPvKeyword.data; S.pvKeywordName = draftPvKeyword.name; }
  // Stimmproben, die während der Bearbeitung angelernt wurden, nicht verlieren
  draftProfiles.forEach(p => { const live = memberById(p.id); if (live && live.voice && (!p.voice || vidSamples(live).length > vidSamples(p).length)) p.voice = live.voice; });
  S.profiles = draftProfiles.filter(p => p.name.trim());
  if (!S.profiles.length) S.profiles = JSON.parse(JSON.stringify(DEFAULT_PROFILES));
  if (!S.profiles.some(p => p.id === S.activeProfile)) S.activeProfile = S.profiles[0].id;
  saveS();
  wakeFatal = false; webSearchDisabled = false;
  if (tdChanged) { tdProjectId = null; tdSync(true); }
  if (syncReady()) syncNow();
  hubStart(); applyWakeLock();
  if (pvChanged) pvRestart();
  if (ntfyChanged) ntfyRestart();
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
  const text = "Hallo, ich bin Kira. So klinge ich bei euch zu Hause.";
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
/* ElevenLabs: Stimmen des Kontos laden und per Antippen wählen (testet jede Stimme gleich mit) */
$("elPick").addEventListener("click", async () => {
  const key = $("sElKey").value.trim(), out = $("ttsResult");
  if (!key) { out.textContent = "❌ Bitte zuerst den ElevenLabs-API-Key eintragen."; return; }
  out.textContent = "Lade deine Stimmen von ElevenLabs …";
  let voices;
  try {
    const r = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": key } });
    if (!r.ok) throw new Error(r.status === 401 ? "Der Key darf die Stimmen nicht lesen – bei ElevenLabs dem Key die Berechtigung „Voices: Read“ geben (oder einen Key mit vollen Rechten erstellen)." : "HTTP " + r.status);
    voices = (await r.json()).voices || [];
  } catch (e) { out.textContent = "❌ " + (e.message === "Failed to fetch" ? "Keine Verbindung zu ElevenLabs." : e.message); return; }
  if (!voices.length) { out.textContent = "❌ Im Konto sind keine Stimmen."; return; }
  // Standardstimmen und eigene zuerst – Stimmen aus der Voice Library gehen im Gratis-Plan nicht
  const rank = v => ({ premade: 0, generated: 1, cloned: 1 }[v.category] ?? 2);
  voices.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  out.textContent = voices.length + " Stimmen gefunden – bitte eine antippen.";
  const list = el("div", "choice-list voice-list");
  voices.forEach(v => {
    const l = v.labels || {}, desc = [l.gender === "female" ? "weiblich" : l.gender === "male" ? "männlich" : "", l.accent, l.age, l.description].filter(Boolean).join(", ");
    const lib = rank(v) === 2;
    const b = el("button", "btn" + (lib ? " muted" : ""));
    b.append(el("b", null, v.name), el("span", "note", " " + (v.category === "premade" ? "Standard" : lib ? "Library – im Gratis-Plan meist gesperrt" : "eigene") + (desc ? " · " + desc : "")));
    b.addEventListener("click", () => closeDialog(v.voice_id));
    list.appendChild(b);
  });
  const id = await dialog("🎙️ Stimme wählen", ["Nach der Auswahl spielt KIRA gleich eine Probe ab.", list], [{ label: "Abbrechen", value: null }]);
  if (!id) { out.textContent = ""; return; }
  $("sElVoice").value = id;
  $("ttsTest").click();
});
function ttsErrorHint(m) {
  const t = String(m || "");
  if (/failed to fetch|network/i.test(t)) return "Keine Verbindung zum Sprachdienst (Internet oder Adresse prüfen).";
  if (/quota|credits|limit_reached/i.test(t)) return t + " – Das ElevenLabs-Guthaben ist für diesen Monat aufgebraucht. Bis zum Monatswechsel spricht KIRA mit der Tablet-Stimme (oder größeren Plan wählen).";
  if (/concurrent|too_many|system_busy|rate/i.test(t)) return t + " – Der Sprachdienst war kurz überlastet.";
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

/* ---------------- Familie (Profile + Stimmen) ---------------- */
function renderProfilesEditor() {
  const box = $("profilesEditor"); box.innerHTML = "";
  renderRoleButtons();
  draftProfiles.forEach((p, idx) => {
    const c = el("div", "profile-card" + (p.household ? " household" : "") + (p.kid ? " kid" : ""));
    c.appendChild(el("div", "pc-head", p.household ? "Gemeinsames Profil – gilt, wenn niemand erkannt wurde" : p.kid ? "Kind" : "Erwachsene Person"));
    const row1 = el("div", "row");
    row1.append(fieldInput("Symbol", p.emoji, v => p.emoji = v || "🙂", 4), fieldInput("Name", p.name, v => p.name = v));
    if (!p.household) row1.append(fieldInput("Auch genannt (Komma)", p.aliases || "", v => p.aliases = v));
    const modelSel = el("select");
    for (const [id, info] of Object.entries(allModels())) { const o = el("option", null, info.label); o.value = id; modelSel.appendChild(o); }
    modelSel.value = p.model; modelSel.addEventListener("change", () => p.model = modelSel.value);
    const row2 = el("div", "row");
    row2.append(wrapField("Modell", modelSel), fieldInput("Budget/Monat in USD (0 = keins)", p.budget, v => p.budget = Number(v) || 0, null, "number"));
    const ta = el("textarea"); ta.value = p.prompt || ""; ta.placeholder = p.kid ? "z. B. „Lena ist 8 und geht in die 3. Klasse.“" : "Zusätzliche Anweisungen, z. B. „Ich esse vegetarisch.“";
    ta.addEventListener("input", () => p.prompt = ta.value);
    c.append(row1, row2, wrapField("Eigene Anweisungen", ta));
    if (!p.household) c.appendChild(fieldInput("E-Mail (für die Kalender-Freigabe, optional)", p.email || "", v => p.email = v, null, "email"));
    c.append(
      toggleRow("Kind (kindgerecht, Budget-Stopp, keine Erwachsenen-Aktionen)", p.kid, v => { p.kid = v; if (v && !p.prompt) p.prompt = KID_PROMPT; renderProfilesEditor(); }),
      toggleRow("Websuche erlaubt", p.web, v => p.web = v),
      toggleRow("Smart Home erlaubt", p.ha, v => p.ha = v));
    if (!p.household) {
      const n = vidSamples(memberById(p.id) || p).length || vidSamples(p).length;
      const vr = el("div", "row");
      const learn = el("button", "btn" + (n ? "" : " primary"), "🎙️ Stimme anlernen" + (n ? " (" + n + " Proben)" : ""));
      learn.addEventListener("click", async () => { if (!p.name.trim()) return; ensureLiveMember(p); await enrollVoice(p, () => renderProfilesEditor()); });
      vr.appendChild(learn);
      if (n) {
        const clr = el("button", "btn danger", "Stimmproben löschen");
        clr.addEventListener("click", async () => {
          if (!(await confirmDialog("Stimmproben löschen?", "Die Stimme von " + p.name + " muss danach neu angelernt werden.", "Löschen"))) return;
          p.voice = { s: [] }; const live = memberById(p.id); if (live) { live.voice = { s: [] }; saveS(); } renderProfilesEditor();
        });
        vr.appendChild(clr);
      }
      c.appendChild(vr);
      if (S.ntfyTopic) c.appendChild(el("div", "note", "Push-Kanal am Handy: " + memberTopic(p)));
    }
    if (!p.household && draftProfiles.length > 1) {
      const del = el("button", "btn danger", "Person entfernen");
      del.addEventListener("click", () => { draftProfiles.splice(idx, 1); renderProfilesEditor(); });
      c.appendChild(del);
    }
    box.appendChild(c);
  });
}
/* Neue Person sofort übernehmen, damit die Stimmproben einen Platz haben */
function ensureLiveMember(p) {
  if (!memberById(p.id)) { S.profiles.push(JSON.parse(JSON.stringify(p))); }
  const live = memberById(p.id); live.voice = live.voice || p.voice || { s: [] }; p.voice = live.voice; saveS();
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
function newMember(kid) {
  return { id: "p" + Date.now().toString(36), name: kid ? "Kind" : "Neue Person", emoji: kid ? "🧒" : "🙂", aliases: "", email: "", model: CHEAP_MODEL,
    budget: kid ? 1 : 0, kid: !!kid, web: !kid, ha: !kid, prompt: kid ? KID_PROMPT : "", voice: { s: [] } };
}
$("addProfile").addEventListener("click", () => { draftProfiles.push(newMember(false)); renderProfilesEditor(); });
$("addKid").addEventListener("click", () => { draftProfiles.push(newMember(true)); renderProfilesEditor(); });
$("voiceTestBtn").addEventListener("click", () => testVoiceId());
$("annBtn").addEventListener("click", () => hubAnnounce());
$("sosTest").addEventListener("click", async () => {
  const n = await notifyParents("🔔 Test von KIRA", "So sieht es aus, wenn ein Kind „Kira, hol Mama“ sagt.", "call");
  infoDialog(n ? "Test geschickt" : "Niemand erreichbar", [n ? "Kam die Benachrichtigung an euren Handys an? Wenn nicht: ntfy-App installieren und den Kanal abonnieren, oder KIRA am Handy über den QR-Code einrichten." : "Es ist weder die Tablet-Zentrale noch ein Push-Kanal (ntfy) eingerichtet. Siehe „Handys & Pinnwand“."]);
});
$("notifPerm").addEventListener("click", async () => { try { await Notification.requestPermission(); } catch (e) {} $("notifPerm").hidden = Notification.permission === "granted"; });
$("wishParents").addEventListener("click", () => { closeSettings(); wishesOpen(); });
$("xmasFind").addEventListener("click", () => { closeSettings(); xmasFinder(); });
$("songAddBtn").addEventListener("click", () => {
  const vid = ytId($("songUrl").value);
  if (!vid) { infoDialog("Kein YouTube-Link", ["Bitte einen Link wie https://youtu.be/… oder https://www.youtube.com/watch?v=… einfügen."]); return; }
  songAdd(vid, $("songName").value.trim()); $("songUrl").value = ""; $("songName").value = "";
});
$("hubReset").addEventListener("click", async () => {
  if (!(await confirmDialog("Neuen Familienschlüssel erzeugen?", "Alle Handys müssen danach den QR-Code neu scannen. Sinnvoll, wenn ein Handy verloren ging.", "Neu erzeugen"))) return;
  hubNewSecrets(); hubClients = {}; store.set("hubClients", {}); store.set("hubSince", ""); saveS(); hubStart(); renderHubStatus();
});
$("micDiagBtn").addEventListener("click", () => { const l = $("sLang").value; if (l !== S.lang) { S.lang = l; saveS(); } micDiagnose(); });

/* Aktivierungswort-Felder */
$("sWakeEngine").addEventListener("change", showWakeFields);
function showWakeFields() { const v = $("sWakeEngine").value; document.querySelectorAll("[data-wake]").forEach(n => n.hidden = n.dataset.wake !== v); }
$("pvFileBtn").addEventListener("click", () => $("pvFile").click());
$("pvFile").addEventListener("change", async e => {
  const f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f) return;
  if (!/\.ppn$/i.test(f.name) || f.size > 200000) { $("pvFileName").textContent = "❌ Bitte die .ppn-Datei aus der Picovoice Console wählen."; return; }
  const buf = new Uint8Array(await f.arrayBuffer()); let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  draftPvKeyword = { name: f.name, data: btoa(bin) };
  $("pvFileName").textContent = "✓ " + f.name + " (wird beim Speichern übernommen)";
});
function renderPvStatus() {
  $("pvFileName").textContent = S.pvKeywordName ? "✓ " + S.pvKeywordName : "noch keine Datei";
  const st = { on: "✅ Läuft – hört offline auf „Kira“.", paused: "⏸ Bereit (gerade pausiert).", loading: "⏳ Wird geladen …", error: "❌ " + pvError, off: pvConfigured() ? "Aus" : "" }[pvState] || "";
  $("pvStatus").textContent = S.wakeEngine === "picovoice" ? st : "";
}

/* Gerät: Tablet oder Handy */
$("sRole").addEventListener("change", showRoleFields);
function showRoleFields() { $("roleMemberField").hidden = $("sRole").value !== "phone"; }
function fillRoleMembers(selectId) {
  const sel = $("sRoleMember"), list = (draftProfiles || S.profiles).filter(p => !p.household); sel.innerHTML = "";
  list.forEach(m => { const o = el("option", null, m.emoji + " " + m.name + (m.kid ? " (Kind)" : "")); o.value = m.id; sel.appendChild(o); });
  missingRoles(list).forEach(([n, e]) => { const o = el("option", null, e + " " + n + " – neu anlegen"); o.value = "__role:" + n; sel.appendChild(o); });
  const o = el("option", null, "👤 Jemand anderes …"); o.value = "__new"; sel.appendChild(o);
  sel.value = selectId || (list.some(m => m.id === S.deviceMember) ? S.deviceMember : (list[0] || {}).id || "");
}
/* „Handy von“: Papa, Mama, Oma, Opa oder jemand anderes direkt hier anlegen */
$("sRoleMember").addEventListener("change", async () => {
  const v = $("sRoleMember").value;
  if (v !== "__new" && !v.startsWith("__role:")) return;
  const role = v.startsWith("__role:") ? ROLE_PRESETS.find(r => r[0] === v.slice(7)) : null;
  const x = role ? makeMember(role[0], role[1], false) : await askNewPerson();
  if (!x) { fillRoleMembers(); return; }
  draftProfiles.push(x); renderProfilesEditor(); fillRoleMembers(x.id);
});
function renderRoleButtons() {
  const box = $("addRoles"); if (!box) return;
  box.innerHTML = "";
  missingRoles(draftProfiles || S.profiles).forEach(([n, e]) => {
    const b = el("button", "btn", "＋ " + e + " " + n);
    b.addEventListener("click", () => { draftProfiles.push(makeMember(n, e, false)); renderProfilesEditor(); fillRoleMembers($("sRoleMember").value); });
    box.appendChild(b);
  });
  const hint = $("noAdultsHint"); if (hint) hint.hidden = (draftProfiles || S.profiles).some(p => !p.household && !p.kid);
}

/* ---------------- Wer spricht? (Kopfzeile) ---------------- */
$("profileBtn").addEventListener("click", e => { e.stopPropagation(); openSpeakerMenu(); });
document.addEventListener("click", e => { if (!e.target.closest("#profileMenu")) $("profileMenu").classList.remove("open"); });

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
  document.body.classList.toggle("phone-role", S.deviceRole === "phone");
  renderProfileBtn(); fillModelSelects(); renderUsage(); renderMute(); renderWake(); renderShop(); renderQuick(); applyView(); applyWakeLock();
  renderNotes(); renderCalendar();
}
