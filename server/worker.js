/* ============================================================
   KIRA-Server – Cloudflare Worker (kostenloser Plan reicht)

   Aufgaben:
   1. Weiterleitung an die Claude-API: Der Anthropic-Key liegt nur hier,
      nicht am Tablet. Streaming wird 1:1 durchgereicht.
   2. Abgleich (Sync) von Einkaufsliste, Wochenplan, Rezeptbuch,
      Erinnerungen und Vorrat zwischen mehreren Geräten (Workers KV).

   Einstellungen im Cloudflare-Dashboard (Worker → Settings):
   - Secret   ANTHROPIC_API_KEY  dein Anthropic-Key (sk-ant-…)
   - Secret   KIRA_TOKEN         ein langes, zufälliges Passwort für die App
   - Variable ALLOWED_ORIGIN     https://alexanderbauer1435-star.github.io
   - Variable MAX_TOKENS         optional, Obergrenze je Antwort (Standard 4096)
   - Variable ALLOWED_MODELS     optional, Komma-Liste erlaubter Modelle
   - KV-Bindung KIRA             ein KV-Namespace für den Sync
   Für den Google-Familienkalender zusätzlich (siehe README):
   - Secret   GOOGLE_CLIENT_ID     OAuth-Client (Typ „Webanwendung“)
   - Secret   GOOGLE_CLIENT_SECRET
   - Variable TIMEZONE             optional, Standard Europe/Vienna
   Weiterleitungs-URI im Google-Client: https://<dein-worker>/google/callback
   ============================================================ */

const G_SCOPE = "https://www.googleapis.com/auth/calendar.app.created";
const G_API = "https://www.googleapis.com/calendar/v3";

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = String(env.ALLOWED_ORIGIN || "*").split(",").map(s => s.trim()).filter(Boolean);
    const allowOrigin = allowed.includes("*") ? "*" : (allowed.includes(origin) ? origin : allowed[0] || "");
    const cors = {
      "Access-Control-Allow-Origin": allowOrigin,
      "Access-Control-Allow-Headers": "content-type, x-kira-token, anthropic-version, anthropic-beta",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { ...cors, "content-type": "application/json" } });
    const fail = (msg, status) => json({ error: { type: "kira_server", message: msg } }, status);

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });

    /* Google-Anmeldung: Rückkehr von Google (Browser-Weiterleitung, daher ohne Token – geschützt über „state“) */
    const url0 = new URL(req.url);
    if (url0.pathname === "/google/callback" && req.method === "GET") return googleCallback(url0, env);
    if (!allowed.includes("*") && origin && !allowed.includes(origin)) return fail("Herkunft nicht erlaubt", 403);
    if (!env.KIRA_TOKEN) return fail("KIRA_TOKEN ist auf dem Server nicht gesetzt", 500);
    if (!safeEqual(req.headers.get("x-kira-token") || "", env.KIRA_TOKEN)) return fail("Falsches Zugangs-Token", 401);

    const url = new URL(req.url);

    /* Status */
    if (url.pathname === "/health") return json({ ok: true, claude: !!env.ANTHROPIC_API_KEY, sync: !!env.KIRA, google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) });

    /* Google-Familienkalender */
    if (url.pathname.startsWith("/google/") || url.pathname.startsWith("/calendar/")) {
      try { return await calendarRoute(req, url, env, json, fail); }
      catch (e) { return fail(e.message || "Kalender-Fehler", e.status || 502); }
    }

    /* Claude: Nachrichten (mit Streaming) */
    if (url.pathname === "/v1/messages" && req.method === "POST") {
      if (!env.ANTHROPIC_API_KEY) return fail("ANTHROPIC_API_KEY ist auf dem Server nicht gesetzt", 500);
      let body;
      try { body = await req.json(); } catch (e) { return fail("Ungültige Anfrage", 400); }
      const models = String(env.ALLOWED_MODELS || "").split(",").map(s => s.trim()).filter(Boolean);
      if (models.length && !models.includes(body.model)) return fail("Modell auf diesem Server nicht freigegeben: " + body.model, 403);
      const cap = Number(env.MAX_TOKENS) || 4096;
      if (!body.max_tokens || body.max_tokens > cap) body.max_tokens = cap;
      const up = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: Object.assign({ "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": req.headers.get("anthropic-version") || "2023-06-01" },
          req.headers.get("anthropic-beta") ? { "anthropic-beta": req.headers.get("anthropic-beta") } : {}),
        body: JSON.stringify(body)
      });
      return new Response(up.body, { status: up.status, headers: { ...cors, "content-type": up.headers.get("content-type") || "application/json", "cache-control": "no-cache" } });
    }

    /* Claude: Modell-Liste */
    if (url.pathname === "/v1/models" && req.method === "GET") {
      if (!env.ANTHROPIC_API_KEY) return fail("ANTHROPIC_API_KEY ist auf dem Server nicht gesetzt", 500);
      const up = await fetch("https://api.anthropic.com/v1/models" + url.search, { headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" } });
      return new Response(up.body, { status: up.status, headers: { ...cors, "content-type": "application/json" } });
    }

    /* Sync: je Liste gewinnt der neuere Stand */
    if (url.pathname === "/sync") {
      if (!env.KIRA) return fail("KV-Bindung KIRA fehlt", 500);
      const current = (await env.KIRA.get("sync", "json")) || {};
      if (req.method === "GET") return json({ data: current });
      if (req.method === "PUT") {
        let incoming;
        try { incoming = (await req.json()).data || {}; } catch (e) { return fail("Ungültige Daten", 400); }
        let changed = false;
        for (const [k, v] of Object.entries(incoming)) {
          if (!/^[a-z]{2,20}$/.test(k) || !v || typeof v.ts !== "number") continue;
          if (!current[k] || v.ts > (current[k].ts || 0)) { current[k] = { ts: v.ts, value: v.value }; changed = true; }
        }
        if (changed) await env.KIRA.put("sync", JSON.stringify(current));
        return json({ data: current });
      }
    }

    return fail("Nicht gefunden", 404);
  }
};

/* Vergleich in konstanter Zeit */
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/* ============================================================
   Google-Kalender
   KV-Schlüssel „google“: { refresh, access, exp, calendarId, calendarName, tz }
   ============================================================ */
async function gLoad(env) { return (await env.KIRA.get("google", "json")) || {}; }
async function gSave(env, g) { await env.KIRA.put("google", JSON.stringify(g)); }
function httpError(msg, status) { const e = new Error(msg); e.status = status; return e; }

async function googleCallback(url, env) {
  const html = (title, body) => new Response("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><title>" + title + "</title><body style='font-family:sans-serif;padding:2em'>" + body, { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  if (!env.KIRA || !env.GOOGLE_CLIENT_ID) return html("KIRA", "Server nicht eingerichtet.");
  const state = url.searchParams.get("state") || "", code = url.searchParams.get("code");
  const st = state && await env.KIRA.get("gstate:" + state, "json");
  if (!st) return html("KIRA", "Der Anmelde-Link ist abgelaufen. Bitte in KIRA erneut „Mit Google verbinden“ tippen.");
  await env.KIRA.delete("gstate:" + state);
  const back = (ok, msg) => Response.redirect(st.returnTo + "#cal=" + (ok ? "ok" : "error" + (msg ? "&msg=" + encodeURIComponent(msg) : "")), 302);
  if (!code) return back(false, url.searchParams.get("error") || "abgebrochen");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: url.origin + "/google/callback", grant_type: "authorization_code" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) return back(false, j.error_description || j.error || "Token-Fehler");
  const g = await gLoad(env);
  if (j.refresh_token) g.refresh = j.refresh_token;
  if (!g.refresh) return back(false, "Kein Refresh-Token – bitte unter myaccount.google.com/permissions den Zugriff von KIRA entfernen und erneut verbinden.");
  g.access = j.access_token; g.exp = Date.now() + (j.expires_in || 3600) * 1000 - 60000;
  await gSave(env, g);
  return back(true);
}
async function gToken(env) {
  const g = await gLoad(env);
  if (!g.refresh) throw httpError("Nicht mit Google verbunden – in KIRA „Mit Google verbinden“ tippen.", 409);
  if (g.access && g.exp > Date.now()) return { g, token: g.access };
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: g.refresh, grant_type: "refresh_token" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === "invalid_grant") { delete g.refresh; delete g.access; await gSave(env, g); throw httpError("Google-Zugang abgelaufen oder widerrufen – bitte neu verbinden (OAuth-App auf „In Produktion“ stellen, sonst läuft er nach 7 Tagen ab).", 409); }
    throw httpError("Google: " + (j.error_description || j.error || r.status), 502);
  }
  g.access = j.access_token; g.exp = Date.now() + (j.expires_in || 3600) * 1000 - 60000;
  await gSave(env, g);
  return { g, token: g.access };
}
async function gFetch(env, path, opts) {
  const { g, token } = await gToken(env);
  const r = await fetch(G_API + path, Object.assign({}, opts || {}, { headers: Object.assign({ authorization: "Bearer " + token, "content-type": "application/json" }, (opts && opts.headers) || {}) }));
  if (r.status === 204) return { g, data: {} };
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw httpError("Google: " + ((data.error && data.error.message) || r.status), r.status === 404 ? 404 : 502);
  return { g, data };
}
function simplifyEvent(ev) {
  const allDay = !!(ev.start && ev.start.date);
  return { id: ev.id, title: ev.summary || "(ohne Titel)", allDay, start: allDay ? ev.start.date : ev.start && ev.start.dateTime, end: allDay ? ev.end && ev.end.date : ev.end && ev.end.dateTime,
    location: ev.location || "", description: ev.description || "" };
}
async function calendarRoute(req, url, env, json, fail) {
  if (!env.KIRA) return fail("KV-Bindung KIRA fehlt", 500);
  const hasGoogle = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const tz = env.TIMEZONE || "Europe/Vienna";

  if (url.pathname === "/calendar/status") {
    const g = await gLoad(env);
    return json({ google: hasGoogle, connected: !!g.refresh, calendarId: g.calendarId || null, calendarName: g.calendarName || null });
  }
  if (!hasGoogle) return fail("GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET fehlen auf dem Server", 500);

  if (url.pathname === "/google/start" && req.method === "POST") {
    const allowed = String(env.ALLOWED_ORIGIN || "").split(",").map(s => s.trim()).filter(Boolean);
    const returnTo = String(body.returnTo || "");
    if (!/^https:\/\//.test(returnTo) || (allowed.length && !allowed.includes("*") && !allowed.some(o => returnTo.startsWith(o + "/")))) return fail("Ungültige Rücksprung-Adresse", 400);
    const a = new Uint8Array(18); crypto.getRandomValues(a);
    const state = [...a].map(b => b.toString(16).padStart(2, "0")).join("");
    await env.KIRA.put("gstate:" + state, JSON.stringify({ returnTo }), { expirationTtl: 900 });
    const q = new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: url.origin + "/google/callback", response_type: "code", scope: G_SCOPE,
      access_type: "offline", prompt: "consent", include_granted_scopes: "true", state });
    return json({ url: "https://accounts.google.com/o/oauth2/v2/auth?" + q });
  }
  if (url.pathname === "/google/disconnect" && req.method === "POST") {
    const g = await gLoad(env);
    if (g.refresh) await fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(g.refresh), { method: "POST" }).catch(() => {});
    await gSave(env, { calendarId: g.calendarId, calendarName: g.calendarName });
    return json({ ok: true });
  }
  if (url.pathname === "/calendar/setup" && req.method === "POST") {
    const name = String(body.name || "Familienkalender").slice(0, 80);
    let g = await gLoad(env);
    if (g.calendarId) {
      try { const r = await gFetch(env, "/calendars/" + encodeURIComponent(g.calendarId)); return json({ created: false, calendarId: g.calendarId, calendarName: r.data.summary || g.calendarName }); }
      catch (e) { if (e.status !== 404) throw e; }
    }
    const r = await gFetch(env, "/calendars", { method: "POST", body: JSON.stringify({ summary: name, description: "Familienkalender von KIRA (Küchen-Tablet)", timeZone: body.timeZone || tz }) });
    g = await gLoad(env); g.calendarId = r.data.id; g.calendarName = r.data.summary; await gSave(env, g);
    return json({ created: true, calendarId: g.calendarId, calendarName: g.calendarName });
  }
  const g = await gLoad(env);
  if (!g.calendarId) return fail("Noch kein Familienkalender angelegt – in KIRA „Kalender anlegen“ tippen.", 409);
  const cal = "/calendars/" + encodeURIComponent(g.calendarId);

  if (url.pathname === "/calendar/events" && req.method === "GET") {
    const q = new URLSearchParams({ singleEvents: "true", orderBy: "startTime", maxResults: "100", timeZone: tz,
      timeMin: url.searchParams.get("from") || new Date().toISOString(), timeMax: url.searchParams.get("to") || new Date(Date.now() + 14 * 864e5).toISOString() });
    const r = await gFetch(env, cal + "/events?" + q);
    return json({ items: (r.data.items || []).filter(e => e.status !== "cancelled").map(simplifyEvent) });
  }
  if (url.pathname === "/calendar/events" && req.method === "POST") {
    if (!body.title || !body.start || !body.end) return fail("title, start und end sind nötig", 400);
    const zone = body.timeZone || tz;
    const ev = { summary: String(body.title).slice(0, 200), location: body.location || undefined, description: body.description || undefined,
      start: body.allDay ? { date: body.start } : { dateTime: body.start, timeZone: zone }, end: body.allDay ? { date: body.end } : { dateTime: body.end, timeZone: zone } };
    const r = await gFetch(env, cal + "/events", { method: "POST", body: JSON.stringify(ev) });
    return json(simplifyEvent(r.data));
  }
  if (url.pathname === "/calendar/events" && req.method === "DELETE") {
    const id = url.searchParams.get("id"); if (!id) return fail("id fehlt", 400);
    await gFetch(env, cal + "/events/" + encodeURIComponent(id), { method: "DELETE" });
    return json({ ok: true });
  }
  if (url.pathname === "/calendar/share" && req.method === "POST") {
    const email = String(body.email || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Ungültige E-Mail", 400);
    const role = body.role === "reader" ? "reader" : "writer";
    await gFetch(env, cal + "/acl?sendNotifications=true", { method: "POST", body: JSON.stringify({ role, scope: { type: "user", value: email } }) });
    return json({ ok: true });
  }
  return fail("Nicht gefunden", 404);
}
