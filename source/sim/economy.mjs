// Симуляция экономики по кодексу (раздел 11.3): 10 000 профилей на каждую долю побед 40/60/80%.
// Запуск: node sim/economy.mjs
const N = 10000, MAX_RUNS = 400;
const QROWS = { enemy: [70, 25, 4.8, 0.2], elite: [35, 45, 18, 2], boss: [0, 60, 35, 5] };
const rollQ = (row) => { let r = Math.random() * 100; for (let i = 0; i < 4; i++) { if (r < QROWS[row][i]) return i; r -= QROWS[row][i]; } return 0; };
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };

function profile(winRate) {
  const w = { coins: 0, ore: 0, scrolls: 0, pages: 0, mat: 0, dust: 0, items: [] };
  const t = { rare: null, book: null, epic: null, legend: null };
  let pity = 0, minutes = 0, maxPityCycle = 0, cycle = 0, negative = false;
  for (let run = 1; run <= MAX_RUNS && Object.values(t).some((v) => v === null); run++) {
    const win = Math.random() < winRate;
    const enemies = win ? 30 : 20, elites = 2;
    minutes += win ? 10 : 5;
    for (let i = 0; i < enemies; i++) { w.coins += 2; if (Math.random() < 0.2) w.ore++; if (Math.random() < 0.02) w.items.push(rollQ('enemy')); }
    for (let i = 0; i < elites; i++) {
      w.coins += 15; w.ore += 2; w.scrolls++;
      if (Math.random() < 0.25) w.items.push(rollQ('elite')); if (Math.random() < 0.25) w.pages++;
    }
    if (win) {
      w.coins += 70; w.ore += 6; w.mat++; w.pages++; w.items.push(rollQ('boss')); cycle++;
      if (t.book === null && run === 1) t.book = minutes; // первый хранитель всегда даёт книгу
      if (pity >= 11 || Math.random() < 0.08) { if (t.legend === null) t.legend = minutes; maxPityCycle = Math.max(maxPityCycle, cycle); pity = 0; cycle = 0; } else pity++;
    }
    // Разбор всего, что ниже редкого; редкие и эпические остаются.
    for (const q of w.items) if (q < 2) w.dust += [1, 2][q];
    if (t.rare === null && w.items.some((q) => q >= 2)) t.rare = minutes;
    if (t.epic === null && w.items.some((q) => q >= 3)) t.epic = minutes;
    w.items = w.items.filter((q) => q >= 2);
    // Явные траты: выкройка → клеймо → книга.
    if (t.rare === null && w.coins >= 140 && w.ore >= 12 && w.mat >= 2) { w.coins -= 140; w.ore -= 12; w.mat -= 2; w.items.push(2); t.rare = minutes; }
    if (t.epic === null && w.items.includes(2) && w.coins >= 250 && w.dust >= 15 && w.mat >= 3) { w.coins -= 250; w.dust -= 15; w.mat -= 3; t.epic = minutes; }
    if (t.book === null && w.pages >= 6 && w.coins >= 180) { w.pages -= 6; w.coins -= 180; t.book = minutes; }
    if (w.coins < 0) negative = true;
  }
  return { t, maxPityCycle, negative };
}

for (const wr of [0.4, 0.6, 0.8]) {
  const res = Array.from({ length: N }, () => profile(wr));
  console.log(`\nДоля побед ${wr * 100}% (${N} профилей), минуты игры:`);
  for (const k of ['rare', 'book', 'epic', 'legend']) {
    const v = res.map((r) => r.t[k] ?? Infinity);
    console.log(`  ${k.padEnd(7)} медиана ${String(pct(v, 0.5)).padStart(5)} · 90-й процентиль ${pct(v, 0.9)}`);
  }
  console.log(`  макс. цикл легенды: ${Math.max(...res.map((r) => r.maxPityCycle))} побед (норма ≤ 12); отрицательный баланс: ${res.some((r) => r.negative) ? 'ЕСТЬ' : 'нет'}`);
}
