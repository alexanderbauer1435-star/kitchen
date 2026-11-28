"use strict";
/* ============================================================
   KIRA – Google-Familienkalender (über den eigenen KIRA-Server)

   Der Server hält den Google-Zugang (OAuth) – das Tablet bekommt nie
   ein Google-Passwort oder -Token zu sehen. KIRA darf nur den eigenen,
   von ihr angelegten Kalender lesen und ändern (Scope calendar.app.created).
   ============================================================ */

let calEvents = store.get("calCache", { at: 0, items: [] });
let calError = "";

function calReady() { return !!(S.calEnabled && S.serverUrl && S.serverToken); }
function calApi(path, opts) { return serverFetch(path, opts); }

/* Termine laden (Standard: heute bis +14 Tage) */
async function calLoad(force) {
  if (!calReady()) return [];
  if (!force && Date.now() - calEvents.at < 10 * 60000) return calEvents.items;
  try {
    const from = new Date(); from.setHours(0, 0, 0, 0);
    const to = new Date(from); to.setDate(to.getDate() + 15);
    const j = await calApi("/calendar/events?from=" + encodeURIComponent(from.toISOString()) + "&to=" + encodeURIComponent(to.toISOString()));
    calEvents = { at: Date.now(), items: j.items || [] }; store.set("calCache", calEvents); calError = "";
  } catch (e) { calError = e.message; }
  renderCalendar();
  return calEvents.items;
}
setInterval(() => { if (calReady() && !document.hidden) calLoad(false); }, 60000);

function evDay(ev) { return (ev.start || "").slice(0, 10); }
function evTime(ev) { return ev.allDay ? "ganztägig" : new Date(ev.start).toLocaleTimeString("de-AT", { hour: "2-digit", minute: "2-digit" }); }
function calOn(iso) { return calEvents.items.filter(ev => ev.allDay ? (evDay(ev) <= iso && (ev.end || "").slice(0, 10) > iso) : isoDate(new Date(ev.start)) === iso); }
function calSpoken(iso) {
  const evs = calOn(iso);
  if (!evs.length) return null;
  return evs.map(ev => (ev.allDay ? "" : "um " + evTime(ev) + " ") + ev.title).join(", ");
}

/* Anzeige: Seitenleiste + Ruhemodus */
function renderCalendar() {
  const today = todayIso(), tm = isoDate(new Date(Date.now() + 864e5));
  const fill = box => {
    if (!box) return;
    box.innerHTML = "";
    if (!calReady()) { box.hidden = true; return; }
    box.hidden = false;
    box.appendChild(el("h3", null, "📅 Termine"));
    const list = [[today, "Heute"], [tm, "Morgen"]].map(([iso, lbl]) => ({ lbl, evs: calOn(iso) })).filter(x => x.evs.length);
    if (!list.length) box.appendChild(el("div", "muted", calError ? "⚠️ " + calError : "Heute und morgen nichts eingetragen."));
    list.forEach(x => {
      box.appendChild(el("div", "cal-day", x.lbl));
      x.evs.slice(0, 5).forEach(ev => { const r = el("div", "cal-ev"); r.append(el("b", null, evTime(ev)), el("span", null, " " + ev.title)); box.appendChild(r); });
    });
  };
  fill($("sCalendar")); fill($("dEvents"));
}

/* ---------------- Werkzeug für Claude ---------------- */
const T_CAL = { name: "calendar",
  description: "Google-Familienkalender (gemeinsam, auch auf den Handys sichtbar). list: Termine (from/to als YYYY-MM-DD oder days ab heute, Standard 7). add: title, date (YYYY-MM-DD, 'heute', 'morgen', Wochentag), time (HH:MM, leer = ganztägig), duration_minutes (Standard 60) oder end_time, location, notes, for (für wen, z. B. 'Lena'). delete: id aus list. Für Termine, die alle sehen sollen, calendar statt reminder verwenden; reminder nur für einen Alarm hier am Tablet.",
  input_schema: { type: "object", properties: {
    action: { type: "string", enum: ["list", "add", "delete"] },
    from: { type: "string" }, to: { type: "string" }, days: { type: "integer" },
    title: { type: "string" }, date: { type: "string" }, time: { type: "string" }, end_time: { type: "string" },
    duration_minutes: { type: "number" }, location: { type: "string" }, notes: { type: "string" }, for: { type: "string" }, id: { type: "string" } },
    required: ["action"] } };

async function toolCalendar(input) {
  if (!calReady()) return { fehler: "Der Familienkalender ist nicht eingerichtet (Einstellungen → Google-Familienkalender)." };
  const a = input.action || "list";
  if (a === "list") {
    const from = input.from ? resolveDate(input.from) : todayIso();
    let to = input.to ? resolveDate(input.to) : null;
    if (!to) { const d = new Date(from + "T12:00"); d.setDate(d.getDate() + Math.max(1, Math.min(60, input.days || 7))); to = isoDate(d); }
    const j = await calApi("/calendar/events?from=" + encodeURIComponent(new Date(from + "T00:00").toISOString()) + "&to=" + encodeURIComponent(new Date(to + "T23:59").toISOString()));
    const items = j.items || [];
    return { termine: items.map(ev => ({ id: ev.id, titel: ev.title, tag: dayName(evDay(ev)) + " " + evDay(ev), zeit: evTime(ev), ort: ev.location || undefined })), anzahl: items.length };
  }
  if (a === "add") {
    const gate = speakerGate("calendar_add"); if (gate) return gate;
    if (!input.title) return { fehler: "title fehlt" };
    const date = resolveDate(input.date || "heute");
    if (!date) return { fehler: "Datum nicht verstanden: " + input.date };
    const who = input.for ? " (" + input.for + ")" : "";
    const sp = speakerInfo();
    const body = { title: input.title + (who && !input.title.includes(input.for) ? who : ""), location: input.location || "",
      description: (input.notes ? input.notes + "\n" : "") + "Eingetragen über KIRA" + (sp.known ? " von " + (memberById(sp.id) || {}).name : ""), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Vienna" };
    if (input.time && /^\d{1,2}[:.]\d{2}$/.test(input.time)) {
      const t = input.time.replace(".", ":").padStart(5, "0");
      body.start = date + "T" + t + ":00";
      let end;
      if (input.end_time && /^\d{1,2}[:.]\d{2}$/.test(input.end_time)) end = date + "T" + input.end_time.replace(".", ":").padStart(5, "0") + ":00";
      else { const d = new Date(body.start); d.setMinutes(d.getMinutes() + (input.duration_minutes || 60)); end = isoDate(d) + "T" + d.toTimeString().slice(0, 8); }
      body.end = end;
    } else { body.allDay = true; body.start = date; const d = new Date(date + "T12:00"); d.setDate(d.getDate() + 1); body.end = isoDate(d); }
    const j = await calApi("/calendar/events", { method: "POST", body: JSON.stringify(body) });
    calLoad(true);
    return { ok: true, id: j.id, eingetragen: body.title + " am " + dayName(date) + " " + date + (body.allDay ? " (ganztägig)" : " um " + body.start.slice(11, 16)) };
  }
  if (a === "delete") {
    const gate = speakerGate("calendar_delete"); if (gate) return gate;
    if (!input.id) return { fehler: "id fehlt – zuerst list verwenden" };
    await calApi("/calendar/events?id=" + encodeURIComponent(input.id), { method: "DELETE" });
    calLoad(true);
    return { ok: true, geloescht: input.id };
  }
  return { fehler: "Unbekannte Aktion" };
}

/* ---------------- Einstellungen ---------------- */
async function calStatus() {
  const j = await calApi("/calendar/status");
  if (!j.google) return "⚠️ Auf dem Server fehlen GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET (siehe README).";
  if (!j.connected) return "Noch nicht mit Google verbunden – „Mit Google verbinden“ tippen.";
  return j.calendarId ? "✅ Verbunden – Kalender „" + j.calendarName + "“ ist bereit." : "✅ Mit Google verbunden – jetzt „Kalender anlegen“ tippen.";
}
function calSettingsReady() {
  const u = $("sSrvUrl").value.trim(), t = $("sSrvToken").value.trim();
  if (!u || !t) { $("calResult").textContent = "❌ Bitte zuerst unten den eigenen Server eintragen (Adresse + Token) und speichern."; return false; }
  S.serverUrl = u; S.serverToken = t; return true;
}
$("calConnect").addEventListener("click", async () => {
  if (!calSettingsReady()) return;
  $("calResult").textContent = "Verbinde …";
  try {
    S.calEnabled = true; S.calName = $("sCalName").value.trim() || "Familienkalender"; saveS();
    const j = await calApi("/google/start", { method: "POST", body: JSON.stringify({ returnTo: location.origin + location.pathname }) });
    location.href = j.url;   // Google-Anmeldung, danach zurück zu KIRA
  } catch (e) { $("calResult").textContent = "❌ " + e.message; }
});
$("calSetup").addEventListener("click", async () => {
  if (!calSettingsReady()) return;
  $("calResult").textContent = "Prüfe …";
  try {
    const j = await calApi("/calendar/setup", { method: "POST", body: JSON.stringify({ name: $("sCalName").value.trim() || "Familienkalender", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) });
    $("calResult").textContent = (j.created ? "✅ Kalender „" + j.calendarName + "“ angelegt." : "✅ Kalender „" + j.calendarName + "“ ist bereit.") + " Er erscheint in deiner Google-Kalender-App.";
    $("sCalEnabled").checked = true;
  } catch (e) { $("calResult").textContent = "❌ " + e.message; }
});
$("calShare").addEventListener("click", async () => {
  if (!calSettingsReady()) return;
  const emails = draftProfiles.filter(p => !p.household && p.email).map(p => p.email);
  const inp = el("input"); inp.type = "email"; inp.placeholder = "name@gmail.com"; inp.value = emails.join(", ");
  const f = el("div", "field"); f.append(el("label", null, "E-Mail-Adressen (Komma-getrennt)"), inp);
  const v = await dialog("👥 Kalender teilen", ["Die Personen bekommen eine Einladung und sehen den Kalender dann in ihrer Google-Kalender-App (mit Bearbeitungsrecht).", f],
    [{ label: "Abbrechen", value: null }, { label: "Teilen", value: () => inp.value, primary: true }]);
  if (!v) return;
  const list = v.split(/[,;\s]+/).filter(x => /@/.test(x));
  $("calResult").textContent = "Teile …";
  const res = [];
  for (const email of list) {
    try { await calApi("/calendar/share", { method: "POST", body: JSON.stringify({ email, role: "writer" }) }); res.push("✅ " + email); }
    catch (e) { res.push("❌ " + email + ": " + e.message + " (alternativ: calendar.google.com → Einstellungen des Kalenders → Für bestimmte Personen freigeben)"); }
  }
  $("calResult").textContent = res.join(" · ");
});
$("calDisconnect").addEventListener("click", async () => {
  if (!calSettingsReady()) return;
  if (!(await confirmDialog("Google trennen?", "KIRA verliert den Zugriff. Der Kalender selbst bleibt in deinem Google-Konto erhalten.", "Trennen"))) return;
  try { await calApi("/google/disconnect", { method: "POST", body: "{}" }); $("calResult").textContent = "Getrennt."; $("sCalEnabled").checked = false; }
  catch (e) { $("calResult").textContent = "❌ " + e.message; }
});

/* Rückkehr von der Google-Anmeldung */
function calHandleReturn() {
  const m = location.hash.match(/^#cal=(ok|error)(?:&msg=([^&]*))?/);
  if (!m) return;
  history.replaceState(null, "", location.pathname + location.search);
  if (m[1] === "error") { addSystem("⚠️ Google-Verbindung fehlgeschlagen: " + decodeURIComponent(m[2] || "")); return; }
  S.calEnabled = true; saveS();
  calApi("/calendar/setup", { method: "POST", body: JSON.stringify({ name: S.calName || "Familienkalender", timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }) })
    .then(j => { addSystem("📅 Mit Google verbunden – Kalender „" + j.calendarName + "“ ist " + (j.created ? "angelegt" : "bereit") + ". Sag z. B. „Trag morgen um 15 Uhr Zahnarzt für Lena ein“."); calLoad(true); })
    .catch(e => addSystem("⚠️ Kalender: " + e.message));
}
