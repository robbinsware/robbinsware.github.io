/* PilotDocket offline service worker.
   Bump CACHE whenever pilotdocket.html, cloudsurf.html, desk-wood.svg or the
   vendored libraries change, so clients pick up the new copies. */
const CACHE = "pilotdocket-v35";

const ASSETS = [
    "pilotdocket.html",
    "cloudsurf.html",
    "tripview.html",
    "desk-wood.svg",
    "vendor/pdf.min.js",
    "vendor/pdf.worker.min.js",
    "vendor/pdf-lib.min.js"
];

self.addEventListener("install", function (e) {
    e.waitUntil(
        caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); })
            .then(function () { return self.skipWaiting(); })
    );
});

self.addEventListener("activate", function (e) {
    e.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.filter(function (k) { return k !== CACHE; })
                .map(function (k) { return caches.delete(k); }));
        }).then(function () { return self.clients.claim(); })
    );
});

self.addEventListener("fetch", function (e) {
    const req = e.request;
    if (req.method !== "GET") return;

    const url = new URL(req.url);
    const sameOrigin = url.origin === self.location.origin;
    const path = url.pathname;

    /* Our pages (and the game): network-first so edits go live online, cache as
       offline fallback. Other same-origin projects are left untouched. */
    if (sameOrigin && (req.mode === "navigate" || /\.html$/.test(path))) {
        const ours = path.endsWith("/pilotdocket") || path.endsWith("/pilotdocket.html") || path.endsWith("/cloudsurf.html") || path.endsWith("/tripview.html");
        if (ours) {
            e.respondWith(
                fetch(req).then(function (res) {
                    const copy = res.clone();
                    caches.open(CACHE).then(function (c) { c.put(req, copy); });
                    return res;
                }).catch(function () {
                    return caches.match(req, { ignoreSearch: true }).then(function (hit) {
                        return hit || caches.match(path.indexOf("cloudsurf") >= 0 ? "cloudsurf.html" : "pilotdocket.html");
                    });
                })
            );
        }
        return;
    }

    /* Bundled assets (desk image + PDF libraries): cache-first. */
    if (sameOrigin && (/\/vendor\//.test(path) || /desk-wood\.svg$/.test(path))) {
        e.respondWith(
            caches.match(req, { ignoreSearch: true }).then(function (hit) {
                return hit || fetch(req).then(function (res) {
                    const copy = res.clone();
                    caches.open(CACHE).then(function (c) { c.put(req, copy); });
                    return res;
                });
            })
        );
        return;
    }

    /* Game fonts: serve cached, refresh in the background, so text works offline. */
    if (url.host === "fonts.googleapis.com" || url.host === "fonts.gstatic.com") {
        e.respondWith(
            caches.open(CACHE).then(function (c) {
                return c.match(req).then(function (hit) {
                    const net = fetch(req).then(function (res) { c.put(req, res.clone()); return res; }).catch(function () { return hit; });
                    return hit || net;
                });
            })
        );
        return;
    }

    /* Everything else (radar image, route/flight lookups, other projects): network. */
});
