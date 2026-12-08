// Офлайн-кеш всех файлов сборки. Новая версия ждёт команды из лагеря (не активируется посреди боя).
const VER = '__VER__'; const FILES = __FILES__; const C = 'kpm-' + VER;
self.addEventListener('install', (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(FILES))));
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('kpm-') && k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
));
self.addEventListener('message', (e) => {
  const t = e.data && e.data.type;
  if (t === 'skip') self.skipWaiting();
  if (t === 'check') caches.open(C).then((c) => c.keys()).then((ks) => { if (ks.length >= FILES.length && e.source) e.source.postMessage({ type: 'ready', ver: VER }); });
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url); if (u.origin !== location.origin) return;
  e.respondWith(caches.open(C).then((c) => c.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request).then((res) => {
    if (res.ok) c.put(e.request, res.clone()); return res;
  }).catch(() => (e.request.mode === 'navigate' ? c.match('./index.html') : null).then((x) => x || Response.error())))));
});
