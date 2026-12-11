/* Bandcade service worker (v3.46, Practice d58 run R: own cache per folder; only ever clears its own folder's entries, never another app's). One per app folder (/live/, /practice/, /beta/live/, /beta/practice/): scope = that folder.
   The page is ONE file, so caching it makes the app open offline. Network first for the page (updates arrive as soon as you're
   online), cache first for the small icons/manifest. Supabase (leaderboards, buzzers, usage counts) and anything on another
   site is never touched: it stays online-only. */
const SCOPE = new URL(self.registration.scope).pathname, VER = "bc-3.71" + SCOPE;
const CORE = ["./", "manifest.webmanifest", "icons/APP-192.png", "icons/APP-512.png"];
const APP = self.registration.scope.includes("/practice/") ? "practice" : "live";
self.addEventListener("install", e => { e.waitUntil(caches.open(VER).then(c => c.addAll(CORE.map(u => u.replace("APP", APP)))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil((async () => {
  const ks = await caches.keys();
  await Promise.all(ks.filter(k => k.startsWith("bc-") && k !== VER && k.endsWith(SCOPE)).map(k => caches.delete(k)));   /* older caches of THIS folder */
  for (const k of ks.filter(k => k === "bc-3.43")){ const c = await caches.open(k); for (const r of await c.keys()) if (r.url.startsWith(self.registration.scope)) await c.delete(r); }   /* the old shared cache: only this folder's entries */
  await self.clients.claim(); })()); });
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (req.mode === "navigate"){
    e.respondWith((async () => {
      try {
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
        const res = await fetch(req, {signal: ctl.signal, cache: "no-cache"}); clearTimeout(t);
        const top = url.pathname === SCOPE || url.pathname === SCOPE + "index.html";   /* d62: sub-pages (staff-defender/, key-trap/) keep their own cache entry */
        if (res.ok){ const c = await caches.open(VER); c.put(top ? "./" : req, res.clone()); }
        return res;
      } catch (err) {
        const top = url.pathname === SCOPE || url.pathname === SCOPE + "index.html";
        const hit = (top ? await caches.match("./", {ignoreSearch: true}) : await caches.match(req, {ignoreSearch: true})) || await caches.match("./", {ignoreSearch: true});
        return hit || new Response("<h1>Offline</h1><p>Open Bandcade once while online, then it works offline.</p>", {headers: {"Content-Type": "text/html"}});
      }
    })());
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok){ const cp = res.clone(); caches.open(VER).then(c => c.put(req, cp)); } return res; })));
});
