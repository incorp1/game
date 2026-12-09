// Офлайн-кеш всех файлов сборки. Новая версия ждёт команды из лагеря (не активируется посреди боя).
const VER = '2c5e5a0815'; const FILES = ["./assets/form-vendor-aBYCB4a-.js","./assets/index-B84AEvuB.css","./assets/index-CFzWj4vE.js","./assets/item/amulet.png","./assets/item/boots.png","./assets/item/bow.png","./assets/item/crossbow.png","./assets/item/jacket.png","./assets/item/needler.png","./assets/item/ring.png","./assets/query-vendor-BASdi0Ib.js","./assets/react-vendor-aBYCB4a-.js","./assets/router-vendor-chjJMMH3.js","./assets/spr/bell.png","./assets/spr/binder.png","./assets/spr/bull.png","./assets/spr/copper.png","./assets/spr/hero.png","./assets/spr/moth.png","./assets/spr/mother.png","./assets/spr/root.png","./assets/spr/salt.png","./assets/spr/watcher.png","./assets/ui/coin.png","./assets/ui/dust.png","./assets/ui/horn.png","./assets/ui/livepage.png","./assets/ui/ore.png","./assets/ui/page.png","./assets/ui/potion.png","./assets/ui/scroll.png","./assets/ui/tab-bestiary.png","./assets/ui/tab-forge.png","./assets/ui/tab-gear.png","./assets/ui/tab-hero.png","./assets/ui/tab-run.png","./assets/ui/tab-school.png","./assets/ui/tongue.png","./assets/ui-vendor-B2iaeAY5.js","./assets/utils-vendor-DSfiGC7W.js","./favicon.svg","./index.html","./manifest.webmanifest","./robots.txt","./sitemap.xml","./"]; const C = 'kpm-' + VER;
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
