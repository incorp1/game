// Офлайн-кеш всех файлов сборки. Новая версия ждёт команды из лагеря (не активируется посреди боя).
const VER = 'eb7b1fb56c'; const FILES = ["./assets/ability-atlas-DyzyJBuO.webp","./assets/form-vendor-DS8PIiVw.js","./assets/index-BN6zR26N.js","./assets/index-Bj0sEjBW.css","./assets/item/amulet.png","./assets/item/boots.png","./assets/item/bow.png","./assets/item/bow.webp","./assets/item/crossbow.png","./assets/item/crossbow.webp","./assets/item/demon.webp","./assets/item/jacket.png","./assets/item/needler.png","./assets/item/needler.webp","./assets/item/ring.png","./assets/item/scythe.webp","./assets/item/spear.webp","./assets/item/staff.webp","./assets/item/sword.webp","./assets/query-vendor-Bmzxpeh_.js","./assets/react-vendor-DS8PIiVw.js","./assets/relic-atlas.webp","./assets/router-vendor-CGqc7-ib.js","./assets/spr/bell.png","./assets/spr/binder.png","./assets/spr/bull.png","./assets/spr/copper.png","./assets/spr/hero.png","./assets/spr/huntress-battle.webp","./assets/spr/huntress-portrait.webp","./assets/spr/huntress-thumb.webp","./assets/spr/huntress.svg","./assets/spr/marksman-battle.webp","./assets/spr/marksman-portrait.webp","./assets/spr/marksman-thumb.webp","./assets/spr/marksman.svg","./assets/spr/mine-kit.webp","./assets/spr/moth.png","./assets/spr/mother.png","./assets/spr/root.png","./assets/spr/salt-arena.webp","./assets/spr/salt.png","./assets/spr/scout-battle.webp","./assets/spr/scout-portrait.webp","./assets/spr/scout-thumb.webp","./assets/spr/scout.svg","./assets/spr/warden-battle.webp","./assets/spr/warden-portrait.webp","./assets/spr/warden-thumb.webp","./assets/spr/warden.svg","./assets/spr/watcher.png","./assets/ui/coin.png","./assets/ui/dust.png","./assets/ui/heroes-stage.webp","./assets/ui/horn.png","./assets/ui/livepage.png","./assets/ui/ore.png","./assets/ui/page.png","./assets/ui/perk-emblems.webp","./assets/ui/potion.png","./assets/ui/scroll.png","./assets/ui/shop-chest.webp","./assets/ui/tab-bestiary.png","./assets/ui/tab-forge.png","./assets/ui/tab-gear.png","./assets/ui/tab-hero.png","./assets/ui/tab-run.png","./assets/ui/tab-school.png","./assets/ui/tab-shop.webp","./assets/ui/tongue.png","./assets/ui/training-talents.webp","./assets/ui-vendor-Ddp5zI8t.js","./assets/utils-vendor-o1uQRqWA.js","./favicon.svg","./index.html","./manifest.webmanifest","./robots.txt","./sitemap.xml","./"]; const C = 'kpm-' + VER;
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
