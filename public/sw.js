// Service worker mínimo de Efigenia.
// Objetivo: (1) que la app sea "instalable" en Android/Chrome (requisito técnico
// de un service worker con fetch handler), y (2) mostrar una pantalla amable en
// vez de un error del navegador si no hay conexión. NO cachea agresivamente los
// datos de la app a propósito: Efigenia siempre debe mostrar información al día
// (registros, citas, etc.), así que la estrategia es "red primero" y solo se
// recurre al cache/offline como último recurso.

const CACHE_NAME = "efigenia-shell-v1";
const SHELL_ASSETS = ["/offline.html", "/icon-192.png", "/icon-512.png", "/manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Nunca interceptar nada que no sea GET (server actions, formularios, subidas).
  if (request.method !== "GET") return;

  // Navegación de páginas: red primero, y si falla, la pantalla de "sin conexión".
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(() => caches.match("/offline.html"))
    );
    return;
  }

  // Assets estáticos propios (íconos, manifest): red primero, cache como respaldo.
  const url = new URL(request.url);
  if (url.origin === self.location.origin && SHELL_ASSETS.includes(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return res;
        })
        .catch(() => caches.match(request))
    );
  }
  // Todo lo demás (datos, JS, CSS de Next) pasa directo a la red sin tocar.
});
