// Короткие синтезированные звуки (WebAudio). Контекст создаётся только после касания — требование iOS.
let ac: AudioContext | null = null;
let last: Record<string, number> = {};
export function unlockAudio() {
  if (ac) { if (ac.state === 'suspended') void ac.resume(); return; }
  const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (C) ac = new C();
}
const SPEC: Record<string, [number, number, number, OscillatorType, number]> = {
  // частота, конечная частота, длительность, форма, громкость
  intercept: [470, 940, .18, 'sine', .08], opening: [300, 720, .25, 'triangle', .08], link: [700, 1400, .22, 'sine', .07],
  shot: [880, 520, 0.06, 'triangle', 0.05], kill: [300, 120, 0.12, 'square', 0.05], hurt: [160, 60, 0.18, 'sawtooth', 0.08],
  block: [530, 260, 0.08, 'triangle', 0.045], break: [900, 390, 0.12, 'square', 0.035],
  bell: [660, 640, 0.45, 'sine', 0.09], coin: [1200, 1600, 0.08, 'sine', 0.05], win: [520, 1040, 0.5, 'triangle', 0.08],
};
export function sfx(k: string) {
  if (!ac || ac.state !== 'running') return;
  const now = ac.currentTime; if (now - (last[k] ?? 0) < 0.05) return; last[k] = now;
  const [f0, f1, d, type, vol] = SPEC[k]; const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f1, now + d);
  g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(0.001, now + d);
  o.connect(g).connect(ac.destination); o.start(now); o.stop(now + d);
}
export function resetSfx() { last = {}; }
