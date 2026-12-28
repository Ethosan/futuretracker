/* Service worker for Floe. vite.config.js builds it: PRECACHE (every
   file of this build) and VERSION are added in front of this file.
   - Install: save the whole app, so it opens offline from the first launch.
   - Pages: network first, falling back to the saved copy when offline.
   - Fingerprinted assets, icons and fonts: from the cache.
   - Trades never go through here: Google, Apps Script and imgbb are other
     origins and are left alone, so no trade data is cached by this worker.
   - A new version waits until the page says "skip-waiting" (Reload button). */
/* global PRECACHE, VERSION */
const CACHE = "tj-" + VERSION;
// A script or stylesheet that came back as a web page is a host's "not found" page, never the real file.
const isPage = res => (res.headers.get("content-type") || "").includes("text/html");
const wantsCode = req => ["script", "style", "worker"].includes(req.destination) || /\.(js|css)$/.test(new URL(req.url).pathname);
// Fetch from the network; when a bad saved copy is being replaced, or the network sent a page for a
// script or stylesheet, skip the browser's own long-lived cache and ask the server again.
const fresh = (req, hadBadCopy) => (hadBadCopy ? fetch(req, { cache: "reload" }) : fetch(req))
  .then(res => (wantsCode(req) && isPage(res) && !hadBadCopy) ? fetch(req, { cache: "reload" }) : res);
const FONTS = new Set(["fonts.googleapis.com", "fonts.gstatic.com"]);

self.addEventListener("install", e => {
  // Fetch every file fresh and refuse a page sent in place of a script or stylesheet (a host can do that
  // for a moment during a release), so a bad copy is never saved; the install then simply retries later.
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(PRECACHE.map(path =>
    fetch(path, { cache: "reload" }).then(res => {
      if (!res.ok || ((path.endsWith(".js") || path.endsWith(".css")) && isPage(res))) throw new Error("bad copy of " + path);
      // Cloudflare answers /privacy.html with a redirect to /privacy. A page saved from a redirect
      // can't be shown for a visit, so save a plain copy of it instead.
      return c.put(path, res.redirected ? new Response(res.body, { status: res.status, statusText: res.statusText, headers: res.headers }) : res);
    })
  ))));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("tj-") && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", e => {
  if (e.data === "skip-waiting") self.skipWaiting();
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname === "/floe-extension.zip" || url.pathname === "/download/floe.apk") return;
  if (url.origin !== location.origin && !FONTS.has(url.hostname)) return;

  if (req.mode === "navigate") {
    /* The app is one page: "/app" (with ?demo or #view). Only it refreshes the
       offline copy; other pages (the landing page at "/", privacy.html) are cached under their own URL. */
    const app = url.pathname === "/app" || url.pathname === "/app.html";
    e.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(app ? "/app" : url.pathname, copy)); }
          return res;
        })
        // Offline: the page itself, then its saved .html copy (links use clean addresses like /terms), then the app.
        .catch(() => caches.match(app ? "/app" : url.pathname)
          .then(hit => hit || (app || url.pathname.endsWith(".html") ? undefined : caches.match(url.pathname + ".html")))
          .then(hit => hit || caches.match("/app")))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(hit => (hit && !(wantsCode(req) && isPage(hit))) ? hit : fresh(req, hit).then(res => {
      if ((res.ok || res.type === "opaque") && !(wantsCode(req) && isPage(res))) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }))
  );
});

// Tapping a rule alert opens the app (or brings it to the front) on Home.
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      const open = list.find(c => new URL(c.url).pathname === "/app");
      return open ? open.focus() : self.clients.openWindow("/app#today");
    })
  );
});
