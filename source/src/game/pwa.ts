// Состояние PWA: готовность офлайн и ожидающее обновление (применяется только из лагеря).
export interface PwaState { offline: boolean; update: boolean }
const st: PwaState = { offline: false, update: false };
const subs = new Set<(s: PwaState) => void>();
const emit = () => subs.forEach((f) => f({ ...st }));
let waiting: ServiceWorker | null = null; let applying = false; let started = false;

export function subscribePwa(f: (s: PwaState) => void) { subs.add(f); f({ ...st }); return () => { subs.delete(f); }; }

export function initPwa() {
  if (started || !('serviceWorker' in navigator)) return; started = true;
  const sw = navigator.serviceWorker;
  sw.addEventListener('message', (e) => { if (e.data?.type === 'ready') { st.offline = true; emit(); } });
  sw.addEventListener('controllerchange', () => { if (applying) location.reload(); });
  const ask = () => sw.ready.then((r) => r.active?.postMessage({ type: 'check' }));
  sw.register('./sw.js').then((reg) => {
    const found = (w: ServiceWorker | null) => { if (w && sw.controller) { waiting = w; st.update = true; emit(); } };
    found(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed') found(w); if (w.state === 'activated') ask(); });
    });
    setInterval(() => { reg.update().catch(() => undefined); }, 30 * 60 * 1000);
  }).catch(() => undefined);
  ask(); setTimeout(ask, 4000);
}
export function applyUpdate() { if (!waiting) return; applying = true; waiting.postMessage({ type: 'skip' }); }
