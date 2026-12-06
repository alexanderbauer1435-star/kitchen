/* KIRA – Service Worker: Netz zuerst, Offline-Rückfall auf die App-Dateien */
const CACHE = "kira-v21";
const SHELL = ["./", "index.html", "css/kira.css", "vendor/qrcode.js", "js/store.js", "js/ui.js", "js/voice.js", "js/voiceid.js", "js/wakepv.js", "js/calendar.js", "js/family.js", "js/memory.js", "js/school.js", "js/media.js", "js/kids.js", "js/story.js", "js/iconvoice.js", "js/owl.js", "img/awake.mp4", "js/radio.js", "js/pantry.js", "js/briefing.js", "js/backup.js", "js/tools.js",
  "js/recipe.js", "js/planner.js", "js/commands.js", "js/motion.js", "js/quick.js", "js/home.js", "js/shopping.js", "js/dashboard.js", "js/claude.js", "js/hub.js", "js/settings.js", "js/main.js", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "manifest.webmanifest"];

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).catch(() => {})); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;   // APIs nie cachen
  e.respondWith(
    // no-cache: immer beim Server nachfragen, ob es eine neue Version gibt (GitHub Pages hält Dateien sonst bis zu 10 Min.)
    fetch(e.request, { cache: "no-cache" }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {}); return r; })
      .catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});
