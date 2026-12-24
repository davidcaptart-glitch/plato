// Service worker de Plato. vite.config.ts sustituye __VERSION__ y __ARCHIVOS__ al compilar.
// Comparte dominio con Táper y otras apps: solo toca las cachés que empiezan por "plato-".
const CACHE = 'plato-__VERSION__';
// Lector de etiquetas: se guarda al usarlo por primera vez y no se vuelve a bajar en cada versión.
const OCR = 'plato-ocr-__OCR_VERSION__';
const ARCHIVOS = __ARCHIVOS__;

/** Guarda los archivos que falten. Repara la app si otra del mismo dominio borró la caché. */
async function completar() {
  const cache = await caches.open(CACHE);
  const hay = new Set((await cache.keys()).map((r) => r.url));
  const faltan = ARCHIVOS.filter((a) => !hay.has(new URL(a, self.registration.scope).href));
  if (faltan.length) await cache.addAll(faltan.map((a) => new Request(new URL(a, self.registration.scope), { cache: 'reload' })));
}

self.addEventListener('install', (e) => e.waitUntil(completar().then(() => self.skipWaiting())));

self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('plato-') && k !== CACHE && k !== OCR).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  // La web de presentación va aparte: siempre de la red.
  if (url.pathname.startsWith(`${new URL(self.registration.scope).pathname}landing`)) return;
  if (url.pathname.startsWith(`${new URL(self.registration.scope).pathname}ocr/`)) {
    e.respondWith((async () => {
      const cache = await caches.open(OCR);
      const hay = await cache.match(url.origin + url.pathname);
      if (hay) return hay;
      const r = await fetch(e.request);
      // Se espera a guardarlo: así queda entero o no queda.
      if (r.ok) await cache.put(url.origin + url.pathname, r.clone()).catch(() => undefined);
      return r;
    })());
    return;
  }
  const navega = e.request.mode === 'navigate';
  if (navega) e.waitUntil(completar().catch(() => undefined));
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const esPagina = navega && !/\.\w+$/.test(url.pathname.replace(/index\.html$/, ''));
    const clave = esPagina ? new URL('./index.html', self.registration.scope).href : url.origin + url.pathname;
    return (await cache.match(clave)) ?? fetch(e.request);
  })());
});
