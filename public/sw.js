// CENAME service worker: installable PWA + commission alerts.
// Pushes carry no payload; we ask the API what the latest alert was about.
const SHELL = "cename-shell-v2";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(SHELL).then((c) => c.addAll(["/", "/manifest.webmanifest", "/icons/icon-192.png"])).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
// network first for navigations (always fresh), cached shell only when offline
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match("/")));
});
self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    let title = "CENAME", body = "Tenés un aviso nuevo. Tocá para verlo.", url = "/mis-encargos";
    try {
      const r = await fetch("/api/notify/latest", { credentials: "include" });
      const j = await r.json();
      if (j.latest) {
        title = j.latest.title || title;
        body = j.latest.body || j.latest.title || body;
        url = j.latest.href || (j.latest.slug ? `/@${j.latest.slug}#/encargo/${j.latest.id}` : url);
      }
    } catch {}
    await self.registration.showNotification(title, { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url }, tag: "cename-commission" });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => { for (const c of cs) { if ("focus" in c) { c.navigate(url); return c.focus(); } } return self.clients.openWindow(url); }));
});
