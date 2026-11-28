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
   ============================================================ */

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    const allowed = String(env.ALLOWED_ORIGIN || "*").split(",").map(s => s.trim()).filter(Boolean);
    const allowOrigin = allowed.includes("*") ? "*" : (allowed.includes(origin) ? origin : allowed[0] || "");
    const cors = {
      "Access-Control-Allow-Origin": allowOrigin,
      "Access-Control-Allow-Headers": "content-type, x-kira-token, anthropic-version, anthropic-beta",
      "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    const json = (obj, status) => new Response(JSON.stringify(obj), { status: status || 200, headers: { ...cors, "content-type": "application/json" } });
    const fail = (msg, status) => json({ error: { type: "kira_server", message: msg } }, status);

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (!allowed.includes("*") && origin && !allowed.includes(origin)) return fail("Herkunft nicht erlaubt", 403);
    if (!env.KIRA_TOKEN) return fail("KIRA_TOKEN ist auf dem Server nicht gesetzt", 500);
    if (!safeEqual(req.headers.get("x-kira-token") || "", env.KIRA_TOKEN)) return fail("Falsches Zugangs-Token", 401);

    const url = new URL(req.url);

    /* Status */
    if (url.pathname === "/health") return json({ ok: true, claude: !!env.ANTHROPIC_API_KEY, sync: !!env.KIRA });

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
        headers: { "content-type": "application/json", "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": req.headers.get("anthropic-version") || "2023-06-01" },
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
