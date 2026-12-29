/* TMA Contraktor PWA service worker
 * Network-first untuk halaman aplikasi agar perubahan terbaru tetap tampil.
 * Hanya menyimpan app shell; tidak menyimpan request API/Google Sheets/R2.
 */
const CACHE_NAME = "tma-contraktor-shell-v10";
const APP_SHELL = [
  "/TMA-admin/",
  "/TMA-admin/index.html",
  "/TMA-admin/manifest.json",
  "/TMA-admin/icons/tma-icon.svg",
  "/TMA-admin/icons/icon-192.png",
  "/TMA-admin/icons/icon-512.png",
  "/TMA-admin/icons/icon-maskable-512.png",
  "/TMA-admin/icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith("tma-contraktor-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // Navigation: ambil versi terbaru dari jaringan, gunakan cache jika offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("/TMA-admin/", copy));
          }
          return response;
        })
        .catch(async () => {
          return (await caches.match("/TMA-admin/")) ||
                 (await caches.match("/TMA-admin/index.html")) ||
                 Response.error();
        })
    );
    return;
  }

  // Cache hanya file app-shell yang tercantum, bukan API atau data pengguna.
  if (APP_SHELL.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request))
    );
  }
});

self.addEventListener("push", (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch {
      data = { body: event.data.text() };
    }
  }
  const title = data.title || "TMA Contraktor";
  const options = {
    body: data.body || "Ada pembaruan data proyek dari Admin.",
    icon: "/TMA-admin/icons/icon-192.png",
    badge: "/TMA-admin/icons/icon-192.png",
    tag: data.tag || "tma-update",
    renotify: true,
    data: { url: data.url || "/TMA-admin/" }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetPath = (event.notification && event.notification.data && event.notification.data.url) || "/TMA-admin/";
  const targetUrl = new URL(targetPath, self.location.origin).href;
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin + "/TMA-admin") && "focus" in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
