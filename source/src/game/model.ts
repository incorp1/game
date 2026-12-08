// Модель профиля, предметов, экономики и добычи по кодексу «Колодец погасших маяков» (ред. 1.0).

export type Slot = 'weapon' | 'armor' | 'boots' | 'ring' | 'amulet';
export const SLOTS: Slot[] = ['weapon', 'armor', 'boots', 'ring', 'amulet'];
export const SLOT_NAMES: Record<Slot, string> = {
  weapon: 'Оружие', armor: 'Куртка', boots: 'Сапоги', ring: 'Кольцо', amulet: 'Амулет',
};
export const Q_NAMES = ['Простое', 'Добротное', 'Редкое', 'Эпическое', 'Легендарное', 'Реликтовое'];
export const Q_COLORS = ['#a59d92', '#6fbf73', '#5f9fd9', '#b27ad9', '#f2b544', '#e07a5f'];

export type PropKey = 'arrowSpeed' | 'crit' | 'range' | 'hp' | 'armor' | 'moveSpeed';
export const PROPS: Record<PropKey, string> = {
  arrowSpeed: '+2% скорость стрелы', crit: '+2 п.п. шанс крита', range: '+0,3 дальность',
  hp: '+4 здоровья', armor: '+2 брони', moveSpeed: '+2% скорость шага',
};
export const SLOT_PROPS: Record<Slot, PropKey[]> = {
  weapon: ['arrowSpeed', 'crit', 'range'],
  armor: ['hp', 'armor', 'moveSpeed'],
  boots: ['hp', 'armor', 'moveSpeed'],
  ring: ['hp', 'crit', 'range'],
  amulet: ['hp', 'crit', 'range'],
};

export interface Base {
  id: string; slot: Slot; name: string; desc: string;
  dmg?: number; period?: number; speed?: number; armor?: number; hp?: number;
}
export const BASES: Base[] = [
  { id: 'bow', slot: 'weapon', name: 'Короткий лук', dmg: 30, period: 0.75, speed: 12, desc: '30 урона / 0,75 с. Ровный темп.' },
  { id: 'crossbow', slot: 'weapon', name: 'Тяжёлый арбалет', dmg: 55, period: 1.35, speed: 14, desc: '55 / 1,35 с. Для редких коротких остановок.' },
  { id: 'needler', slot: 'weapon', name: 'Игломёт', dmg: 14, period: 0.36, speed: 15, desc: '14 / 0,36 с. Копит метки на одной цели.' },
  { id: 'jacket', slot: 'armor', name: 'Куртка штольника', armor: 6, desc: '6 брони.' },
  { id: 'boots', slot: 'boots', name: 'Сапоги', armor: 2, desc: '2 брони.' },
  { id: 'ring', slot: 'ring', name: 'Медное кольцо', hp: 6, desc: '+6 здоровья.' },
  { id: 'amulet', slot: 'amulet', name: 'Соляной амулет', hp: 6, desc: '+6 здоровья.' },
];
export const baseOf = (id: string) => BASES.find((b) => b.id === id)!;

export interface Item {
  id: string; base: string; q: number; props: PropKey[];
  temper: number; sharp: number; cond?: boolean; named?: string; dust: number; crafted?: boolean;
}

export interface Profile {
  v: 1;
  level: number; xp: number; mastery: number;
  attr: { str: number; vit: number; dex: number }; respecs: number;
  coins: number; ore: number; dust: number; scrolls: number; seals: number; potions: number; horns: number; pages: number;
  items: Item[]; equip: Record<Slot, string | null>; nextId: number;
  horizon: number; bookRank: number; branch: 'hunt' | 'trail' | null; notches: number;
  pity: number; legendTarget: boolean; sharpFails: Record<string, number>;
  takePotion: boolean; flaskLeft: boolean; shake: boolean;
  flags: { gift: boolean; forge: boolean; firstBook: boolean; seenBull: boolean };
  stats: { runs: number; wins: number; bossKills: number };
  lastLesson: string;
}

export const MAX_LEVEL = 30;
export const xpNeed = (l: number) => 80 + 20 * l;
export const hpMul = (h: number) => 1 + 0.12 * Math.min(h - 1, 11);
export const dmgMulH = (h: number) => 1 + 0.045 * Math.min(h - 1, 11);
export const markDamage = (p: Profile) => 12 + 3 * Math.max(0, p.bookRank - 1) + 2 * p.notches;

const rnd = Math.random;
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

function mkItem(p: Profile, base: string, q: number, props: PropKey[] = []): Item {
  return { id: `i${p.nextId++}`, base, q, props, temper: 0, sharp: 0, dust: 0, cond: q >= 3 || undefined };
}

export function newProfile(): Profile {
  const p: Profile = {
    v: 1, level: 1, xp: 0, mastery: 0, attr: { str: 0, vit: 0, dex: 0 }, respecs: 0,
    coins: 0, ore: 0, dust: 0, scrolls: 0, seals: 0, potions: 0, horns: 0, pages: 0,
    items: [], equip: { weapon: null, armor: null, boots: null, ring: null, amulet: null }, nextId: 1,
    horizon: 1, bookRank: 0, branch: null, notches: 0, pity: 0, legendTarget: true, sharpFails: {},
    takePotion: false, flaskLeft: false, shake: true,
    flags: { gift: false, forge: false, firstBook: false, seenBull: false },
    stats: { runs: 0, wins: 0, bossKills: 0 }, lastLesson: '',
  };
  const bow = mkItem(p, 'bow', 0); const jacket = mkItem(p, 'jacket', 0);
  p.items.push(bow, jacket); p.equip.weapon = bow.id; p.equip.armor = jacket.id;
  return p;
}

const KEY = 'kpm_profile_v1';
export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const p = JSON.parse(raw); if (p && p.v === 1) return { ...newProfile(), ...p }; }
  } catch { /* повреждённое сохранение — новый профиль */ }
  return newProfile();
}
export function saveProfile(p: Profile) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* нет места */ }
}
export function importProfile(text: string): Profile | null {
  try {
    const p = JSON.parse(text);
    if (!p || p.v !== 1 || !Array.isArray(p.items) || typeof p.coins !== 'number') return null;
    return { ...newProfile(), ...p };
  } catch { return null; }
}

export function itemName(it: Item) { return it.named ? 'Рог-оберег' : baseOf(it.base).name; }
export function isEquipped(p: Profile, id: string) { return Object.values(p.equip).includes(id); }
export function findItem(p: Profile, id: string | null) { return id ? p.items.find((i) => i.id === id) : undefined; }

export interface HeroStats {
  maxHp: number; armor: number; dmg: number; period: number; arrowSpeed: number; range: number;
  crit: number; moveMul: number; pierceMove: boolean; saltCharge: boolean; weapon: string;
}

export function heroStats(p: Profile): HeroStats {
  let hp = 120 + p.attr.vit * 4, armor = 0, crit = 0.05, range = 9, as = 0, ms = 0;
  let dmgBonus = p.attr.str * 0.02, pierceMove = false, saltCharge = false;
  let w = baseOf('bow');
  for (const s of SLOTS) {
    const it = findItem(p, p.equip[s]); if (!it) continue;
    const b = baseOf(it.base);
    if (s === 'weapon') { w = b; dmgBonus += it.temper * 0.03 + it.sharp * 0.02; }
    if (b.armor) armor += b.armor; if (b.hp) hp += b.hp;
    if (s === 'armor' || s === 'boots') armor += it.temper * 2 + it.sharp;
    if (s === 'ring' || s === 'amulet') hp += it.temper * 3 + it.sharp * 2;
    for (const pr of it.props) {
      if (pr === 'hp') hp += 4; if (pr === 'armor') armor += 2; if (pr === 'crit') crit += 0.02;
      if (pr === 'range') range += 0.3; if (pr === 'arrowSpeed') as++; if (pr === 'moveSpeed') ms++;
    }
    if (it.cond) pierceMove = true; if (it.named) saltCharge = true;
  }
  return {
    maxHp: hp, armor, dmg: w.dmg! * (1 + dmgBonus), period: w.period! * (1 - p.attr.dex * 0.01),
    arrowSpeed: w.speed! * (1 + as * 0.02), range, crit: Math.min(0.3, crit), moveMul: Math.min(1.15, 1 + ms * 0.02),
    pierceMove, saltCharge, weapon: w.id,
  };
}

export function addXp(p: Profile, n: number) {
  if (p.level >= MAX_LEVEL) { p.mastery += n; return; }
  p.xp += n;
  while (p.level < MAX_LEVEL && p.xp >= xpNeed(p.level)) { p.xp -= xpNeed(p.level); p.level++; }
}
export const freePoints = (p: Profile) => p.level - 1 - p.attr.str - p.attr.vit - p.attr.dex;

// ——— Добыча ———
const QROWS = { enemy: [70, 25, 4.8, 0.2], elite: [35, 45, 18, 2], boss: [0, 60, 35, 5] };
function rollQ(row: keyof typeof QROWS) {
  let r = rnd() * 100; const t = QROWS[row];
  for (let i = 0; i < t.length; i++) { if (r < t[i]) return i; r -= t[i]; }
  return 0;
}
function rollProps(slot: Slot, n: number, have: PropKey[] = []) {
  const pool = SLOT_PROPS[slot].filter((k) => !have.includes(k)); const out = [...have];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}
export function genItem(p: Profile, row: keyof typeof QROWS): Item {
  const q = rollQ(row); const slot = pick(SLOTS); const base = pick(BASES.filter((b) => b.slot === slot));
  return mkItem(p, base.id, q, rollProps(slot, q === 0 ? 0 : q === 1 ? 1 : 2));
}

export interface Reward {
  coins: number; ore: number; scrolls: number; pages: number; horns: number; potions: number;
  xp: number; items: Item[]; notes: string[];
}
export const emptyReward = (): Reward => ({ coins: 0, ore: 0, scrolls: 0, pages: 0, horns: 0, potions: 0, xp: 0, items: [], notes: [] });
export function mergeReward(a: Reward, b: Reward): Reward {
  return {
    coins: a.coins + b.coins, ore: a.ore + b.ore, scrolls: a.scrolls + b.scrolls, pages: a.pages + b.pages,
    horns: a.horns + b.horns, potions: a.potions + b.potions, xp: a.xp + b.xp,
    items: [...a.items, ...b.items], notes: [...a.notes, ...b.notes],
  };
}

/** Начисляет награду зачищенной комнаты в профиль одной операцией. */
export function grantRoom(p: Profile, kind: 'fight' | 'elite' | 'boss', kills: number, node: number): Reward {
  const r = emptyReward();
  if (kind === 'fight') {
    r.coins += 2 * kills;
    for (let i = 0; i < kills; i++) { if (rnd() < 0.2) r.ore++; if (rnd() < 0.02) r.items.push(genItem(p, 'enemy')); }
    if (node === 1 && !p.flags.gift) { p.flags.gift = true; r.coins += 40; r.scrolls += 1; r.notes.push('Разовый дар: 40 монет и свиток первой заточки'); }
  } else if (kind === 'elite') {
    for (let i = 0; i < kills; i++) {
      r.coins += 15; r.ore += 2; r.scrolls += 1;
      if (rnd() < 0.25) r.items.push(genItem(p, 'elite'));
      if (rnd() < 0.25) r.pages++;
      if (rnd() < 0.1) r.potions++;
    }
    if (!p.flags.forge) { p.flags.forge = true; r.notes.push('Открыты кузница и разбор'); }
  } else {
    r.coins += 70; r.ore += 6; r.horns += 1; r.pages += 1; r.items.push(genItem(p, 'boss'));
    p.stats.bossKills++;
    if (p.legendTarget) {
      if (p.pity >= 11 || rnd() < 0.08) {
        const it = mkItem(p, 'amulet', 4, rollProps('amulet', 2)); it.named = 'Соляной заряд';
        r.items.push(it); p.pity = 0; r.notes.push('Именной трофей: Рог-оберег!');
      } else p.pity++;
    }
    const book = rnd() < 0.1 || !p.flags.firstBook;
    if (!p.flags.firstBook) { p.flags.firstBook = true; r.notes.push('Первый хранитель: книга школы «Метка»'); }
    if (book) {
      if (p.bookRank === 0) p.bookRank = 1; else { r.pages += 3; r.notes.push('Повторная книга → 3 страницы'); }
    }
  }
  r.xp = kind === 'boss' ? 75 : 15;
  p.coins += r.coins; p.ore += r.ore; p.scrolls += r.scrolls; p.pages += r.pages; p.horns += r.horns; p.potions += r.potions;
  p.items.push(...r.items); addXp(p, r.xp);
  return r;
}

// ——— Мастерская ———
export type Err = string | null;
const pay = (p: Profile, c: { coins?: number; ore?: number; dust?: number; horns?: number; pages?: number; scrolls?: number }): Err => {
  const lack: string[] = [];
  if ((c.coins ?? 0) > p.coins) lack.push('монет'); if ((c.ore ?? 0) > p.ore) lack.push('руды');
  if ((c.dust ?? 0) > p.dust) lack.push('пыли'); if ((c.horns ?? 0) > p.horns) lack.push('рогов');
  if ((c.pages ?? 0) > p.pages) lack.push('страниц'); if ((c.scrolls ?? 0) > p.scrolls) lack.push('свитков');
  if (lack.length) return `Не хватает: ${lack.join(', ')}`;
  p.coins -= c.coins ?? 0; p.ore -= c.ore ?? 0; p.dust -= c.dust ?? 0; p.horns -= c.horns ?? 0; p.pages -= c.pages ?? 0; p.scrolls -= c.scrolls ?? 0;
  return null;
};

export function craftBlank(p: Profile, base: string): Err {
  const e = pay(p, { coins: 40, ore: 4 }); if (e) return e;
  const it = mkItem(p, base, 0); it.crafted = true; p.items.push(it); return null;
}
export function craftPattern(p: Profile, base: string, prop: PropKey): Err {
  const e = pay(p, { coins: 140, ore: 12, horns: 2 }); if (e) return e;
  const it = mkItem(p, base, 2, rollProps(baseOf(base).slot, 2, [prop])); it.crafted = true; p.items.push(it); return null;
}
export function craftEpic(p: Profile, id: string): Err {
  const it = findItem(p, id); if (!it || it.q !== 2) return 'Нужна редкая вещь';
  const e = pay(p, { coins: 250, dust: 15, horns: 3 }); if (e) return e;
  it.q = 3; it.cond = true; it.dust += 15; it.crafted = true; return null;
}
export function craftPotion(p: Profile): Err { const e = pay(p, { coins: 20, ore: 1 }); if (e) return e; p.potions++; return null; }
export function craftScroll(p: Profile): Err { const e = pay(p, { coins: 35, dust: 2 }); if (e) return e; p.scrolls++; return null; }
export function craftSeal(p: Profile): Err { const e = pay(p, { coins: 60, dust: 4 }); if (e) return e; p.seals++; return null; }

export function temperCost(it: Item) { const k = it.temper + 1; return { coins: 50 * k, ore: 4 * k }; }
export function temper(p: Profile, id: string): Err {
  const it = findItem(p, id); if (!it) return 'Нет вещи'; if (it.temper >= 5) return 'Закалка завершена';
  const e = pay(p, temperCost(it)); if (e) return e; it.temper++; return null;
}

export const DUST = [1, 2, 5, 12, 24, 24];
export function dustValue(it: Item) { return it.crafted ? Math.floor(it.dust / 2) : DUST[it.q]; }
export function disassemble(p: Profile, id: string): Err {
  if (isEquipped(p, id)) return 'Надетое нельзя разобрать';
  const it = findItem(p, id); if (!it) return 'Нет вещи';
  p.dust += dustValue(it); p.items = p.items.filter((i) => i.id !== id); return null;
}

export interface SharpInfo { target: number; coins: number; scrolls: number; chance: number; fails: number; guaranteeIn: number; rollback: boolean; guaranteed: boolean }
export function sharpInfo(p: Profile, it: Item): SharpInfo | null {
  const target = it.sharp + 1; if (target > 10) return null;
  const fails = p.sharpFails[`${it.id}:${target}`] ?? 0;
  let coins = 40, scrolls = 1, chance = 1, gAt = 0, rollback = false;
  if (target >= 4 && target <= 6) { coins = 65; chance = 0.65; gAt = 2; }
  else if (target >= 7 && target <= 8) { coins = 95; chance = 0.45; gAt = 4; }
  else if (target >= 9) { coins = 140; scrolls = 2; chance = 0.3; gAt = 6; rollback = true; }
  const guaranteed = chance >= 1 || fails >= gAt;
  return { target, coins, scrolls, chance: guaranteed ? 1 : chance, fails, guaranteeIn: guaranteed ? 0 : gAt - fails + 1, rollback, guaranteed };
}
export function sharpen(p: Profile, id: string, useSeal: boolean): { err: Err; ok?: boolean; msg?: string } {
  const it = findItem(p, id); if (!it) return { err: 'Нет вещи' };
  const info = sharpInfo(p, it); if (!info) return { err: 'Максимальная заточка' };
  const seal = useSeal && info.rollback;
  if (seal && p.seals < 1) return { err: 'Нет печати сохранения' };
  const e = pay(p, { coins: info.coins, scrolls: info.scrolls }); if (e) return { err: e };
  if (seal) p.seals--;
  const key = `${it.id}:${info.target}`;
  if (info.guaranteed || rnd() < info.chance) {
    it.sharp = info.target; delete p.sharpFails[key];
    return { err: null, ok: true, msg: `Успех: +${it.sharp}` };
  }
  p.sharpFails[key] = info.fails + 1;
  if (info.rollback && !seal) { it.sharp = Math.max(8, it.sharp - 1); return { err: null, ok: false, msg: `Неудача. Откат до +${it.sharp}` }; }
  return { err: null, ok: false, msg: `Неудача. Ступень +${it.sharp} сохранена` };
}

// ——— Школа «Метка» ———
export function bookUpgradeCost(p: Profile) { const r = p.bookRank + 1; return { pages: r, coins: 40 * r }; }
export function bookUpgrade(p: Profile): Err {
  if (p.bookRank === 0) return 'Книга не изучена'; if (p.bookRank >= 5) return 'Ранг 5 достигнут';
  const e = pay(p, bookUpgradeCost(p)); if (e) return e; p.bookRank++; return null;
}
export function bookBind(p: Profile): Err {
  const e = pay(p, { pages: 6, coins: 180 }); if (e) return e;
  if (p.bookRank === 0) p.bookRank = 1; else p.pages += 3; return null;
}
export function setBranch(p: Profile, b: 'hunt' | 'trail'): Err {
  if (p.bookRank < 3) return 'Развилка на ранге 3'; if (p.branch === b) return null;
  if (p.branch) { const e = pay(p, { pages: 3 }); if (e) return e; }
  p.branch = b; return null;
}
export const NOTCH = [{ pages: 2, coins: 80 }, { pages: 4, coins: 160 }, { pages: 6, coins: 240 }];
export function notch(p: Profile): Err {
  if (p.bookRank < 5) return 'Насечки после ранга 5'; if (p.notches >= 3) return 'Все насечки сделаны';
  const e = pay(p, NOTCH[p.notches]); if (e) return e; p.notches++; return null;
}
