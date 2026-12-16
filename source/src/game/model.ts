import { ARCHERO_GEAR, GEAR_SLOTS, gearEffectText, type GearSlot, type GearBonus, type GearEffect } from './gear-catalog';
import { WEAPONS, WEAPON_TIERS, weaponEffects, weaponOf, weaponPower, weaponRank, weaponTempo, type WeaponId } from './weapons';
import { awardHeroMastery, addChestShards, chestMisses, chestReward, HERO_CHEST_PRICE, heroBuild, HERO_BASE, migrateHeroes, STARTER, type HeroArchive, type HeroBuild, type HeroId, type HeroProgress } from './heroes';

// Модель профиля, предметов, экономики и добычи по кодексу «Колодец погасших маяков» (ред. 1.0).

export type Slot = GearSlot;
export type EquipSlot = Slot | 'ring2';
export const SLOTS: Slot[] = [...GEAR_SLOTS];
export const EQUIP_SLOTS: readonly EquipSlot[] = [...SLOTS, 'ring2'];
export const slotKind = (slot: EquipSlot): Slot => slot === 'ring2' ? 'ring' : slot;
export const SLOT_NAMES: Record<EquipSlot, string> = {
  weapon: 'Оружие', armor: 'Броня', ring: 'Кольцо', ring2: 'Кольцо 2', amulet: 'Амулет', bracelet: 'Браслет',
};
export const Q_NAMES = ['Простое', 'Добротное', 'Редкое', 'Эпическое', 'Легендарное', 'Реликтовое', 'Идеальное эпическое', 'Древнее легендарное', 'Мифическое', 'Мифическое +1', 'Мифическое +2', 'Истории титанов', 'Истории титанов +1', 'Истории титанов +2', 'Истории титанов +3', 'Хаос'];
export const Q_COLORS = ['#a59d92', '#6fbf73', '#5f9fd9', '#b27ad9', '#f2b544', '#e07a5f', '#c88cf2', '#ffc45c', '#ee776b', '#ee776b', '#ee776b', '#72dcd9', '#72dcd9', '#72dcd9', '#72dcd9', '#dcb9ff'];

export type PropKey = 'arrowSpeed' | 'crit' | 'range' | 'hp' | 'armor' | 'moveSpeed';
export const PROPS: Record<PropKey, string> = {
  arrowSpeed: 'Скорость стрел +2%', crit: 'CRIT +2%', range: 'RANGE +0,3',
  hp: 'HP +4', armor: 'DEF +2', moveSpeed: 'SPEED +2%',
};
export const SLOT_PROPS: Record<Slot, PropKey[]> = {
  weapon: ['arrowSpeed', 'crit', 'range'],
  armor: ['hp', 'armor', 'moveSpeed'],
  bracelet: ['arrowSpeed', 'crit', 'range'],
  ring: ['hp', 'crit', 'range'],
  amulet: ['hp', 'crit', 'range'],
};

export interface Base {
  id: string; slot: Slot; name: string; desc: string;
  effects?: GearEffect[]; traits?: string[];
  dmg?: number; period?: number; speed?: number; armor?: number; hp?: number;
}
export const BASES: Base[] = [
  ...Object.entries(WEAPONS).map(([id, w]): Base => ({ id, slot: 'weapon', name: w.name,
    dmg: 30 * w.atk, period: .75 / w.rate, speed: w.speed, desc: w.trait })),
  ...ARCHERO_GEAR.map((gear): Base => ({ ...gear, desc: ('armor' in gear ? `Защита +${gear.armor}` : 'hp' in gear ? `Здоровье +${gear.hp}` : gear.slot === 'bracelet' ? 'Эффект начала комнаты' : 'Бонус против выбранного типа врагов') })),
];
const BASE_BY_ID = new Map(BASES.map((base) => [base.id, base]));
export const baseOf = (id: string) => BASE_BY_ID.get(id)!;

export interface Item {
  id: string; base: string; q: number; props: PropKey[];
  sharp: number; cond?: boolean; named?: string; dust: number; crafted?: boolean;
  /** Реликт: есть вторая надпись; ins — выбранная (0/1). */
  alt?: boolean; ins?: number;
  /** Условное (эпическое) свойство; у старых вещей без поля — «pierce». */
  epic?: string;
}

export const EPICS: Record<string, [string, string]> = {
  pierce: ['Сквозной шаг', 'После 2 клеток пути первая стрела пробивает одну цель (перерыв 4 с).'],
  regen: ['Корневой вдох', 'После 2 клеток пути остановка лечит 4 здоровья (перерыв 4 с).'],
  toll: ['Звонкая стойка', 'После 2 клеток пути первая стрела с остановки +25% урона (перерыв 4 с).'],
};
export type SkinShape = 'line' | 'bolt' | 'feather' | 'flame' | 'star' | 'frost';
export type SkinTrail = 'none' | 'spark' | 'ember' | 'leaf' | 'frost' | 'star';
export type SkinKill = 'blood' | 'coins' | 'shatter' | 'wisp' | 'nova' | 'flame';
export interface Skin { id: string; name: string; rar: number; price: { coins: number; dust: number }; c: string; c2: string; shape: SkinShape; trail: SkinTrail; kill: SkinKill; fx: string; feat?: { icon: string; goal: string; need: number; cur: (p: Profile) => number } }
export const RAR = [['Обычный', '#a59d92'], ['Редкий', '#5f9fd9'], ['Эпический', '#b27ad9'], ['Легендарный', '#f2b544'], ['Мифический', '#e05f7a']] as const;
/** Скины стрел: у каждого — своя форма, след, эффект убийства. Мифик и легенда требуют подвига до покупки. */
export const SKINS: Skin[] = [
  { id: '#ece6da', name: 'Кость', rar: 0, price: { coins: 0, dust: 0 }, c: '#ece6da', c2: '#ece6da', shape: 'line', trail: 'none', kill: 'blood', fx: 'Простая стрела' },
  { id: '#6fbf73', name: 'Ивовый лист', rar: 1, price: { coins: 250, dust: 5 }, c: '#6fbf73', c2: '#bfe8a0', shape: 'feather', trail: 'leaf', kill: 'wisp', fx: 'Перьевое древко, кружащиеся листья; враг уходит духом' },
  { id: '#7fb3d9', name: 'Иней', rar: 2, price: { coins: 450, dust: 12 }, c: '#9fd6ff', c2: '#e8f6ff', shape: 'frost', trail: 'frost', kill: 'shatter', fx: 'Ледяной наконечник; враг рассыпается кристаллами' },
  { id: '#e07a5f', name: 'Горн', rar: 2, price: { coins: 450, dust: 12 }, c: '#ff8a3d', c2: '#ffd36b', shape: 'flame', trail: 'ember', kill: 'flame', fx: 'Горящая стрела, искры углей; враг сгорает вспышкой' },
  { id: '#f2b544', name: 'Златоструй', rar: 3, price: { coins: 900, dust: 25 }, c: '#f2b544', c2: '#fff2b0', shape: 'bolt', trail: 'spark', kill: 'coins', fx: 'Сияющий болт; из врага сыплются золотые монеты',
    feat: { icon: 'tab-run', goal: 'Победы', need: 5, cur: (p) => p.stats.wins } },
  { id: '#c8a2ff', name: 'Погасший маяк', rar: 4, price: { coins: 1500, dust: 40 }, c: '#c8a2ff', c2: '#ffffff', shape: 'star', trail: 'star', kill: 'nova', fx: 'Звёздный луч со шлейфом света; убийство — сверхновая',
    feat: { icon: 'horn', goal: 'Все хранители', need: 3, cur: (p) => [p.flags.seenBull, p.flags.seenMother, p.flags.seenBell].filter(Boolean).length } },
];
export const skinOf = (id: string) => SKINS.find((s) => s.id === id) ?? SKINS[0];
export const TRAILS: [string, string][] = SKINS.map((s) => [s.id, s.name]);
export const skinOwned = (p: Profile, id: string) => id === SKINS[0].id || p.cosmetics.includes(id);
export const skinFeatOk = (p: Profile, s: Skin) => !s.feat || s.feat.cur(p) >= s.feat.need;
export const trailOpen = skinOwned;
export const collectionHp = (p: Profile) => SKINS.reduce((a, s) => a + (s.rar && skinOwned(p, s.id) ? s.rar * 2 : 0), 0);
import { ROUTE_BOSS_BONUS, relicDifficulty, type Route, type RunRoute } from './difficulty';
export { ROUTES, ROUTE_BOSS_BONUS } from './difficulty';
export type { Route } from './difficulty';

export function routeUnlocked(p: Profile, route: Route, depth: number) {
  if (!Number.isInteger(depth) || depth < 1 || depth > p.maxHorizon) return false;
  if (route === 'standard') return true;
  if (route === 'heroic') return depth < p.maxHorizon || p.routeClears.standard.includes(depth);
  return p.routeClears.heroic.includes(depth);
}

function recordRouteClear(p: Profile, route: RunRoute, depth: number) {
  if (route === 'ricochet' || route === 'siege') return;
  if (!routeUnlocked(p, route, depth)) return;
  if (!p.routeClears[route].includes(depth)) p.routeClears[route].push(depth);
  if (route === 'standard' && depth === p.maxHorizon && depth < MAX_OPEN_HORIZON) {
    p.maxHorizon++;
    if (p.horizon === depth) p.horizon = p.maxHorizon;
  }
}
export interface RunSave { gearBases?: string[]; angelUsed?: boolean; weaponProgress?: { swordHits: number; painCrit: number }; combatVersion?: 2; pending?: PendingRoom[]; inv?: number; schoolBuild?: { id: School; power: number; branch: string | null }; hero?: HeroBuild; heroFocus?: HeroId; junction?: 'elite' | 'rest'; route?: RunRoute; seed?: number; h: number; node: number; cleared: boolean; perks: string[]; hp: number; max: number; flask?: number; potionRegen?: { left: number; rate: number }[]; roll: Roll | null; total: Reward }

export type School = 'mark' | 'echo' | 'watch';
export const SCHOOL_IDS: School[] = ['mark', 'echo', 'watch'];
export interface Book { rank: number; branch: string | null; notches: number }
export const SCHOOLS: Record<School, { name: string; desc: (v: number) => string; notch: string; branches: [string, string, string][] }> = {
  mark: {
    name: 'Серия', notch: '+4 п. п. к урону срабатывания', desc: (v) => `Каждое 4-е прямое попадание по цели: дополнительный урон ${v}% от силы атаки.`,
    branches: [['hunt', 'Охота', 'Бонус каждый 3-й удар; промах сбрасывает.'], ['trail', 'След', 'Счётчик переходит на соседа после убийства.']],
  },
  echo: {
    name: 'Цепная молния', notch: '+5 п. п. к урону молнии', desc: (v) => `Раз в 2,4 с прямое попадание бьёт до двух соседей: ${v}% ATK первому и половина второму.`,
    branches: [['arc', 'Дуга', 'Третий сосед получает 35% урона молнии.'], ['fork', 'Камертон', 'Без соседей цель получает 55% урона молнии.']],
  },
  watch: {
    name: 'Щит', notch: '+2 к прочности', desc: (v) => `Остановись после 1,5 клетки движения: щит ${v} на 2 с. Перезарядка 4 с.`,
    branches: [['bulwark', 'Оплот', 'Щит на 35% прочнее, но движение его снимает.'], ['step', 'Дозорный шаг', 'Щит держится 3 с, даже при отходе.']],
  },
};
export function schoolPower(p: Profile, s: School) {
  const b = p.books[s]; const r = Math.max(0, b.rank - 1);
  return s === 'mark' ? 48 + 5 * r + 4 * b.notches : s === 'echo' ? 82 + 8 * r + 5 * b.notches : 15 + 3 * r + 2 * b.notches;
}

import { grantRelicDrop, normalizeRelics, relicBonuses, relicFraction, rollRelicDrop, type RelicBonuses, type RelicDrop, type RelicState } from './relics';

export interface Profile extends RelicState {
  v: 1;
  activeHero: HeroId; heroArchive?: HeroArchive; heroMastery?: Partial<Record<HeroId, HeroProgress>>;
  level: number; xp: number; mastery: number; rng?: number; engraving?: string | null;
  attr: Record<Talent, number>;
  legendaryChestMisses?: number;
  heroChestMisses?: Partial<Record<HeroId, number>>;
  gearProgress?: Record<string, GearProgress>;
  coins: number; dust: number; scrolls: number; seals: number; pages: number; specialStones: number;
  maxHorizon: number;
  items: Item[]; equip: Record<EquipSlot, string | null>; nextId: number;
  horizon: number; bookRank?: number; branch?: string | null; notches?: number;
  sharpFails: Record<string, number>;
  route: Route;
  routeClears: Record<Route, number[]>;
  shake: boolean; sound: boolean; chestAnimation: boolean;
  run?: RunSave | null; lastEnc?: string; trail: string; cosmetics: string[];
  books: Record<School, Book>; school: School;
  flags: { gift: boolean; forge: boolean; firstBook: boolean; seenBull: boolean; seenMother?: boolean; seenBell?: boolean };
  stats: { runs: number; wins: number; bossKills: number; kills?: number };
  lastLesson: string;
  notices?: { key: string; title: string; detail: string; tab?: 'run' | 'forge' | 'school' | 'hero' | 'bestiary' | 'shop' }[];
}

export const MAX_LEVEL = 30;
export const xpNeed = (l: number) => 80 + 20 * l;
export const hpMul = (h: number) => 1 + 0.12 * Math.min(h - 1, 11);
export const dmgMulH = (h: number) => 1 + 0.045 * Math.min(h - 1, 11);

/** Детерминированный ГСЧ (mulberry32); состояние хранится в профиле — перезагрузка не перебрасывает исход. */
let rngP: Profile | null = null;
export function bindRng(p: Profile) { if (!Number.isFinite(p.rng)) p.rng = (Math.random() * 2 ** 31) | 0; rngP = p; }
const rnd = () => {
  if (!rngP) return Math.random();
  let t = (rngP.rng = ((rngP.rng ?? 1) + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Гравировки мастерства: открываются каждые 1000 опыта после 30-го уровня; только облик, не сила. */
export const ENGRAVINGS: { id: string; name: string; c: string; rune: string }[] = [
  { id: 'salt', name: 'Соляной круг', c: '#d9e2e6', rune: '◇' },
  { id: 'root', name: 'Корневая вязь', c: '#6fbf73', rune: '❦' },
  { id: 'bell', name: 'Бронзовый звон', c: '#e0b070', rune: '♫' },
  { id: 'ink', name: 'Чернильный знак', c: '#b27ad9', rune: '✒' },
  { id: 'ember', name: 'Тлеющий уголь', c: '#ff8a3d', rune: '✹' },
  { id: 'frost', name: 'Иней колодца', c: '#9fd6ff', rune: '❄' },
  { id: 'beacon', name: 'Свет маяка', c: '#f2b544', rune: '✦' },
  { id: 'void', name: 'Погасший свет', c: '#e05f7a', rune: '☾' },
];
export const engravingsOpen = (p: Profile) => Math.min(ENGRAVINGS.length, Math.floor(p.mastery / 1000));
export function setEngraving(p: Profile, id: string | null): Err {
  if (id && ENGRAVINGS.findIndex((e) => e.id === id) >= engravingsOpen(p)) return '🔒 Мастерство';
  p.engraving = id; return null;
}
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

function mkItem(p: Profile, base: string, q: number, props: PropKey[] = []): Item {
  return { id: `i${p.nextId++}`, base, q, props, sharp: 0, dust: 0, cond: q >= 3 || undefined, epic: q >= 3 ? pick(Object.keys(EPICS)) : undefined };
}

export function newProfile(): Profile {
  const p: Profile = {
    v: 1, activeHero: STARTER.id, level: 1, xp: 0, mastery: 0, attr: { str: 0, vit: 0, dex: 0, guard: 0, aim: 0, reach: 0, accuracy: 0, dodge: 0, impact: 0 },
    coins: 0, dust: 0, scrolls: 0, seals: 0, pages: 0, specialStones: 0, maxHorizon: 1,
    items: [], equip: { weapon: null, armor: null, bracelet: null, ring: null, ring2: null, amulet: null }, nextId: 1,
    horizon: 1, sharpFails: {},
    route: 'standard', routeClears: { standard: [], heroic: [], epic: [] },
    shake: true, sound: true, chestAnimation: true, trail: '#ece6da', cosmetics: [], run: null,
    books: { mark: { rank: 0, branch: null, notches: 0 }, echo: { rank: 0, branch: null, notches: 0 }, watch: { rank: 0, branch: null, notches: 0 } },
    school: 'mark',
    flags: { gift: false, forge: false, firstBook: false, seenBull: false },
    stats: { runs: 0, wins: 0, bossKills: 0 }, lastLesson: '',
  };
  const bow = mkItem(p, 'bow', 0); const jacket = mkItem(p, 'golden_chestplate', 0);
  p.items.push(bow, jacket); p.equip.weapon = bow.id; p.equip.armor = jacket.id;
  return p;
}

/** Заменяем содержимое, сохраняя ссылку, которую держит приложение. */
export function replaceProfile(target: Profile, next: Profile) {
  for (const key of Object.keys(target) as (keyof Profile)[]) delete target[key];
  Object.assign(target, next);
  bindRng(target);
}

const KEY = 'kpm_profile_v1';
export function loadProfile(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const p = JSON.parse(raw); if (p && p.v === 1) { const m = migrate({ ...newProfile(), ...p }); bindRng(m); return m; } }
  } catch { /* повреждённое сохранение — новый профиль */ }
  const n = newProfile(); bindRng(n); return n;
}
const LEGACY_GEAR: Record<string, string> = { jacket: 'golden_chestplate', boots: 'shield_bracelet', ring: 'bear_ring', amulet: 'iron_locket' };
function migrateEquipment(p: Profile) {
  const oldEquip = p.equip as Profile['equip'] & { boots?: string | null };
  const loadout: Profile['equip'] = { weapon: null, armor: null, ring: null, ring2: null, amulet: null, bracelet: null };
  const migrateItems = (items: Item[]) => items.filter((item) => {
    const replacement = Object.prototype.hasOwnProperty.call(LEGACY_GEAR, item.base) ? LEGACY_GEAR[item.base] : undefined;
    if (replacement) {
      item.base = replacement;
      delete item.named; delete item.alt; delete item.ins;
    }
    delete (item as Item & { set?: unknown }).set;
    if (!baseOf(item.base)) return false;
    item.props = (item.props ?? []).filter((prop) => SLOT_PROPS[baseOf(item.base).slot].includes(prop));
    return true;
  });
  p.items = migrateItems(p.items);
  for (const roll of [p.run?.roll, ...(p.run?.pending ?? []).map(({ roll }) => roll)]) if (roll) roll.r.items = migrateItems(roll.r.items);
  if (p.run?.total) p.run.total.items = migrateItems(p.run.total.items);
  for (const slot of EQUIP_SLOTS) {
    const item = findItem(p, oldEquip?.[slot] ?? (slot === 'bracelet' ? oldEquip?.boots : null) ?? null);
    if (item && baseOf(item.base).slot === slotKind(slot) && !Object.values(loadout).includes(item.id)) loadout[slot] = item.id;
  }
  p.equip = loadout;
}

function migrate(p: Profile): Profile {
  normalizeRelics(p);
  if (!Number.isSafeInteger(p.specialStones) || p.specialStones < 0) p.specialStones = 0;
  for (const key of ['pity', 'pityArchive', 'pityBronze', 'contract', 'cProg', 'records', 'patterns']) {
    delete (p as unknown as Record<string, unknown>)[key];
  }
  for (const roll of [p.run?.roll, ...(p.run?.pending ?? []).map((room) => room.roll)]) {
    if (!roll || roll.kind !== 'boss') continue;
    roll.r = withoutBossTrophies(roll.r);
    const top = roll.r.items.reduce<number | undefined>((max, item) => max === undefined ? item.q : Math.max(max, item.q), undefined);
    roll.vis = roll.vis.map((drop) => (drop.item ?? 0) >= 4 ? { ...drop, item: top } : drop);
    delete (roll.eff as Roll['eff'] & { pity?: unknown }).pity;
  }
  migrateEquipment(p);
  migrateGearProgress(p);
  const obsolete = p as Profile & LegacyMaterials & { blueprints?: unknown; legendTarget?: unknown; ore?: number };
  const compensation = legacyMaterialCount(obsolete);
  p.coins += (gearInteger(obsolete.ore, Number.MAX_SAFE_INTEGER / 10) + compensation * 4) * 10;
  delete obsolete.ore;
  if (compensation) p.dust += compensation * 2;
  delete obsolete.horns; delete obsolete.leaves; delete obsolete.tongues; delete obsolete.blueprints; delete obsolete.legendTarget;
  for (const roll of [p.run?.roll, ...(p.run?.pending ?? []).map(({ roll }) => roll)]) {
    if (!roll) continue;
    const old = roll.r as Reward & LegacyMaterials;
    const routeMaterials = roll.kind === 'boss' && legacyMaterialCount(old) > 0
      ? p.run?.route === 'siege' ? 2 : p.run?.route === 'ricochet' ? 1 : 0 : 0;
    roll.r = convertLegacyReward(old, routeMaterials);
    roll.vis = (roll.vis ?? []).map((drop: DropVis & { ore?: number }) => {
      const { ore, ...remaining } = drop;
      return remaining.extra === 'mat' ? { ...remaining, extra: 'dust' } : remaining;
    });
  }
  if (p.run?.total) p.run.total = convertLegacyReward(p.run.total);
  p.notices = p.notices?.filter(({ key }) => !key.startsWith('blueprint:') && !key.startsWith('level:') && !key.startsWith('talent:'));
  const legacy = p as Profile & { bowStyle?: unknown; takePotion?: unknown; potions?: unknown; respecs?: unknown };
  delete legacy.bowStyle; delete legacy.takePotion; delete legacy.potions; delete legacy.respecs;
  if (p.run) {
    const oldRun = p.run as RunSave & { flaskUsed?: unknown; wallKills?: unknown };
    delete oldRun.flask; delete oldRun.flaskUsed; delete oldRun.wallKills;
    if (p.run.potionRegen !== undefined) p.run.potionRegen = Array.isArray(p.run.potionRegen)
      ? p.run.potionRegen.filter((effect) => effect && Number.isFinite(effect.left) && effect.left > 0 && effect.left <= 5 && Number.isFinite(effect.rate) && effect.rate > 0)
      : [];
    p.run.perks = (p.run.perks ?? []).filter((id) => id !== 'fracture' && id !== 'recovery' && id !== 'tonic');
  }
  const d = newProfile();
  p.attr = Object.fromEntries(TALENT_IDS.map((id) => {
    const level = p.attr?.[id];
    return [id, Number.isFinite(level) ? Math.max(0, Math.min(TALENTS[id].max, Math.floor(level))) : 0];
  })) as Profile['attr'];
  p.maxHorizon = Math.max(p.maxHorizon || 1, p.horizon); p.flags = { ...d.flags, ...p.flags };
  const savedClears = p.routeClears;
  const cleanFloors = (values: unknown): number[] => Array.isArray(values)
    ? [...new Set(values.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= Math.min(p.maxHorizon, MAX_OPEN_HORIZON)))] : [];
  p.routeClears = { standard: cleanFloors(savedClears?.standard), heroic: [], epic: [] };
  p.routeClears.heroic = cleanFloors(savedClears?.heroic).filter((depth) => routeUnlocked(p, 'heroic', depth));
  p.routeClears.epic = cleanFloors(savedClears?.epic).filter((depth) => routeUnlocked(p, 'epic', depth));
  if (p.route !== 'heroic' && p.route !== 'epic') p.route = 'standard';
  if (!routeUnlocked(p, p.route, p.horizon)) p.route = 'standard';
  if (p.run && !['standard', 'heroic', 'epic', 'ricochet', 'siege'].includes(p.run.route ?? 'standard')) p.run.route = 'standard';

  if (!p.books || !p.books.mark) {
    p.books = d.books; p.books.mark = { rank: p.bookRank ?? 0, branch: p.branch ?? null, notches: p.notches ?? 0 };
  }
  for (const s of SCHOOL_IDS) p.books[s] = { ...d.books[s], ...p.books[s] };
  delete p.bookRank; delete p.branch; delete p.notches;
  migrateHeroes(p);
  if (p.legendaryChestMisses !== undefined || p.heroChestMisses) {
    p.legendaryChestMisses = chestMisses(p);
    delete p.heroChestMisses;
  }
  p.notices = p.notices?.map((notice) => notice.key === 'atlas'
    ? { ...notice, title: 'Открыт Атлас', detail: 'На этажах с 13-го действуют дополнительные законы.' }
    : notice.key.startsWith('skin:') && notice.tab === 'hero'
    ? { ...notice, tab: 'shop', detail: 'Найди его в разделе «Облики стрел» на вкладке «Магазин».' }
    : notice);
  return p;
}
export function saveProfile(p: Profile) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* нет места */ }
}
export function importProfile(text: string): Profile | null {
  try {
    const p = JSON.parse(text);
    if (!p || p.v !== 1 || !Array.isArray(p.items) || typeof p.coins !== 'number') return null;
    return migrate({ ...newProfile(), ...p });
  } catch { return null; }
}

export type Biome = 'salt' | 'archive' | 'bronze';
type LegacyMaterials = Partial<Record<'horns' | 'leaves' | 'tongues', number>>;
function legacyMaterialCount(old: LegacyMaterials) {
  return [old.horns, old.leaves, old.tongues].reduce<number>((sum, value) => sum + (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0), 0);
}
function convertLegacyReward(r: Reward & LegacyMaterials & { ore?: number }, extra = 0): Reward {
  const count = legacyMaterialCount(r) + extra;
  const reward = { ...r, coins: r.coins + (gearInteger(r.ore, Number.MAX_SAFE_INTEGER / 10) + count * 4) * 10, dust: (r.dust ?? 0) + count * 2 };
  delete reward.ore;
  delete reward.horns; delete reward.leaves; delete reward.tongues;
  return reward;
}
const BIOME_ORDER: Biome[] = ['salt', 'archive', 'bronze'];
/** Три биома по четыре горизонта; после 12-го атлас повторяет биомы по кругу. */
export const biomeOf = (h: number): Biome => BIOME_ORDER[Math.floor((h - 1) / 4) % 3];
export const isAtlas = (h: number) => h > 12;
export interface BiomeInfo {
  name: string; boss: string;
  seen: 'seenBull' | 'seenMother' | 'seenBell'; train: number;
}
export const BIOMES: Record<Biome, BiomeInfo> = {
  salt: { name: 'Глава 1 · Шахты', boss: 'Варкан, Владыка Солёных Недр', seen: 'seenBull', train: 1 },
  archive: { name: 'Глава 2 · Архив', boss: 'Морвейна, Королева Пепла', seen: 'seenMother', train: 5 },
  bronze: { name: 'Глава 3 · Колокольня', boss: 'Бронтар, Вестник Раскола', seen: 'seenBell', train: 9 },
};
export const MAX_OPEN_HORIZON = 99;

export type Law = 'bell' | 'draft';
export const LAWS: Record<Law, { name: string; desc: string }> = {
  bell: { name: 'Закон колокола', desc: 'Место следующей волны видно на 2 с раньше, но враги входят ближе к середине зала.' },
  draft: { name: 'Сквозняк', desc: 'В средней полосе ветер сносит вправо только вражеские снаряды с золотым контуром.' },
};
/** Горизонты 1–3 без закона, затем по одному на тройку; после 24-го — два совместимых. */
export function lawsOf(h: number): Law[] {
  if (h < 4) return []; if (h > 24) return ['bell', 'draft'];
  return [Math.floor((h - 1) / 3) % 2 ? 'bell' : 'draft'];
}

/** Именные свойства: [основная надпись, реликтовая надпись]. */
export const NAMED_FX: Record<string, [string, string, string][]> = {
  'Соляной заряд': [['dodgeShield', 'Соляной дозор', 'Выйди из отмеченной зоны атаки перед ударом: щит 8 на 2 с (раз в 6 с).'], ['critReload', 'Соляная отдача', 'Крит мгновенно перезаряжает выстрел (раз в 3 с).']],
  'Живой переплёт': [['killHeal', 'Живой переплёт', 'Каждое убийство лечит на 3.'], ['killShield', 'Тугой переплёт', 'Каждое убийство даёт щит 6 на 1,5 с.']],
  'Глухая медь': [['bellDmg', 'Глухая медь', 'Молния (или каждая 5-я стрела): следующая стрела +20% ATK.'], ['bellShield', 'Обратный звон', 'Молния (или каждая 5-я стрела): щит 6 на 2 с.']],
};
const NAMED: Record<string, string> = { 'Соляной заряд': 'Рог-оберег', 'Живой переплёт': 'Кольцо переплёта', 'Глухая медь': 'Лук «Глухая медь»' };
export function nextItemQuality(item: Item): number | undefined {
  if (!item.named) return WEAPON_TIERS[weaponRank(item.q) + 1];
  return item.q < 5 ? item.q + 1 : undefined;
}
export function itemQualityRank(item: Item) { return !item.named ? weaponRank(item.q) : item.q; }

/** Справочник ступеней: не меняет предмет и не разыгрывает случайные свойства. */
export function itemRarityChecklist(item: Item) {
  const weapon = weaponOf(item.base);
  const extended = !item.named;
  const tiers = extended ? WEAPON_TIERS.map((q) => item.q === 5 && q === 4 ? 5 : q) : [0, 1, 2, 3, 4, 5];
  const current = itemQualityRank(item);
  const next = nextItemQuality(item);
  const weaponLines = weapon ? weaponEffects(item.base as WeaponId, tiers[tiers.length - 1]) : [];
  return tiers.map((q, index) => {
    const effects: string[] = [];
    if (q === 0) effects.push(weapon?.trait ?? 'Базовые свойства предмета.');
    if (q === 1) effects.push('Одно случайное свойство для этого слота.');
    if (q === 2) effects.push('Второе случайное свойство для этого слота.');
    if (q === 3) effects.push('Случайный условный эпический эффект.');
    const base = baseOf(item.base);
    if (base?.effects) effects.push(...base.effects.filter(([tier]) => weaponRank(tier) === weaponRank(q) && (extended || q !== 5)).map(gearEffectText));
    for (const trait of base?.traits ?? []) if (q === (trait.startsWith('С эпического:') ? 3 : 0)) effects.push(trait);
    if (weapon && index > 0) {
      const previous = weaponRank(tiers[index - 1]);
      const rank = weaponRank(q);
      effects.push(...weaponLines.filter(([r]) => r > previous && r <= rank).map(([, text]) => text));
    }
    const inscription = q === 5 && item.named ? NAMED_FX[item.named]?.[1] : undefined;
    if (inscription) effects.push(`Вторая надпись «${inscription[1]}»: ${inscription[2]}`);
    if (!effects.length) effects.push('Нет новых гарантированных эффектов.');
    const status = q === item.q ? 'current' : q === next ? 'next' : index < current ? 'open' : 'locked';
    return { q, effects, status } as const;
  });
}

export function itemName(it: Item) { return it.named ? NAMED[it.named] ?? it.named : baseOf(it.base).name; }
export function isEquipped(p: Profile, id: string) { return Object.values(p.equip).includes(id); }
export function findItem(p: Profile, id: string | null) { return id ? p.items.find((i) => i.id === id) : undefined; }

export interface HeroStats {
  relic?: RelicBonuses; gear?: Partial<Record<GearBonus, number>>; gearRanks?: Record<string, number>;
  maxHp: number; armor: number; dmg: number; period: number; arrowSpeed: number; range: number;
  accuracy: number; dodge: number; critPower: number; crit: number; moveMul: number; pierceMove: boolean; named: string[]; epics: string[]; weapon: string; weaponRank?: number;
}

export function gearSlotFor(p: Profile, item: Item): EquipSlot {
  const equipped = EQUIP_SLOTS.find((slot) => p.equip[slot] === item.id);
  if (equipped) return equipped;
  const slot = baseOf(item.base).slot;
  return slot === 'ring' && p.equip.ring && !p.equip.ring2 ? 'ring2' : slot;
}
export function toggleEquipment(p: Profile, item: Item, slot = gearSlotFor(p, item)): Err {
  if (!p.items.includes(item) || slotKind(slot) !== baseOf(item.base).slot) return 'Предмет не подходит к слоту';
  const existing = EQUIP_SLOTS.find((key) => p.equip[key] === item.id);
  if (existing) p.equip[existing] = null;
  if (existing !== slot) p.equip[slot] = item.id;
  return null;
}

function equipmentBonuses(p: Profile) {
  const gear: Partial<Record<GearBonus, number>> = {};
  const gearRanks: Record<string, number> = {};
  const seen = new Set<string>();
  for (const slot of EQUIP_SLOTS) {
    const item = findItem(p, p.equip[slot]);
    if (!item || seen.has(item.id) || baseOf(item.base)?.slot !== slotKind(slot)) continue;
    seen.add(item.id);
    const rank = weaponRank(item.q);
    const previous = gearRanks[item.base];
    if (previous === undefined || rank > weaponRank(previous)) gearRanks[item.base] = item.q;
    for (const [tier, key, value] of baseOf(item.base).effects ?? []) if (weaponRank(tier) <= rank) gear[key] = (gear[key] ?? 0) + value;
  }
  return { gear, gearRanks };
}

export function heroStats(p: Profile, build = heroBuild(p, p.activeHero)): HeroStats {
  const hero = HERO_BASE[build.id];
  let hp = 120 + p.attr.vit * 4, armor = p.attr.guard ?? 0, crit = 0.05 + (p.attr.aim ?? 0) * 0.005, range = 9 + (p.attr.reach ?? 0) * 0.08, as = 0, ms = 0;
  let dmgBonus = p.attr.str * 0.02, pierceMove = false; const named: string[] = []; const epics: string[] = [];
  let w = baseOf('bow'), wq = 0;
  const equippedIds = new Set<string>();
  for (const s of EQUIP_SLOTS) {
    const it = findItem(p, p.equip[s]); if (!it) continue;
    const b = baseOf(it.base);
    if (b?.slot !== slotKind(s) || equippedIds.has(it.id)) continue;
    equippedIds.add(it.id);
    if (s === 'weapon') { w = b; wq = it.q; dmgBonus += gearProgress(p, it.base).level * 0.03 + it.sharp * 0.02; }
    if (b.armor) armor += b.armor; if (b.hp) hp += b.hp;
    if (s === 'armor') armor += gearProgress(p, it.base).level * 2 + it.sharp;
    if (s === 'ring' || s === 'ring2' || s === 'amulet') hp += gearProgress(p, it.base).level * 3 + it.sharp * 2;
    if (s === 'bracelet') dmgBonus += gearProgress(p, it.base).level * .03 + it.sharp * .02;
    for (const pr of it.props) {
      if (pr === 'hp') hp += 4; if (pr === 'armor') armor += 2; if (pr === 'crit') crit += 0.02;
      if (pr === 'range') range += 0.3; if (pr === 'arrowSpeed') as++; if (pr === 'moveSpeed') ms++;
    }
    if (it.cond) { const ep = it.epic ?? 'pierce'; epics.push(ep); if (ep === 'pierce') pierceMove = true; }
    if (it.named && NAMED_FX[it.named]) named.push(NAMED_FX[it.named][it.alt ? it.ins ?? 0 : 0][0]);
  }
  const { gear, gearRanks } = equipmentBonuses(p);
  const g = (key: GearBonus) => gear[key] ?? 0;
  const relic = relicBonuses(p);
  const bonus = (key: keyof RelicBonuses) => relicFraction(relic, key);
  return {
    accuracy: .96 + p.attr.accuracy * .01,
    relic, gear, gearRanks, dodge: .04 + bonus('dodge') + p.attr.dodge * .008 + g('dodge'),
    critPower: 1.5 + (w.id === 'bow' && weaponRank(wq) >= 3 ? (weaponRank(wq) >= 9 ? .75 : .50) : 0) + bonus('critPower') + p.attr.impact * .04 + g('critPower'),
    maxHp: Math.round((hp + collectionHp(p) + hero.hp) * (1 + bonus('hp') + g('hp'))), armor: armor + hero.armor + (relic.armor ?? 0), dmg: w.dmg! * weaponPower(w.id as WeaponId, wq) * (1 + dmgBonus + g('attack')) * hero.damage * (1 + bonus('attack')), period: w.period! * (1 - p.attr.dex * 0.01) / (hero.rate * (1 + g('rate')) * (1 + bonus('rate')) * weaponTempo(w.id as WeaponId, wq)),
    arrowSpeed: w.speed! * (1 + as * 0.02 + bonus('arrow') + g('arrow')), range, crit: Math.max(0, Math.min(0.3, crit + bonus('crit') + g('crit') + (w.id === 'bow' && weaponRank(wq) === 14 || w.id === 'sword' && weaponRank(wq) >= 3 ? .05 : w.id === 'demon' && weaponRank(wq) >= 3 ? -.05 : 0))), moveMul: Math.min(1.15, 1 + ms * 0.02 + bonus('speed') + g('speed')) * hero.move,
    pierceMove, named, epics, weapon: w.id, weaponRank: weaponRank(wq),
  };
}

export function addXp(p: Profile, n: number) {
  if (p.level >= MAX_LEVEL) { p.mastery += n; return; }
  p.xp += n;
  while (p.level < MAX_LEVEL && p.xp >= xpNeed(p.level)) { p.xp -= xpNeed(p.level); p.level++; }
}
export const TALENT_RARITIES = {
  common: { label: 'Обычный', weight: 50 },
  uncommon: { label: 'Необычный', weight: 25 },
  rare: { label: 'Редкий', weight: 10 },
  epic: { label: 'Эпический', weight: 4 },
} as const;
// Редкость отражает отдачу одного ранга: +4 HP на старте ≈ +3,3% запаса,
// атака даёт до +2% урона, темп/защита/точность/уворот — около +1%,
// крит зависит от второй критической характеристики, дальность — от позиции.
export const TALENTS = {
  str: { name: 'Атака', step: 2, unit: '% базового урона', rarity: 'rare', max: 15, floor: 1 },
  vit: { name: 'Здоровье', step: 4, unit: ' здоровья', rarity: 'epic', max: 15, floor: 1 },
  dex: { name: 'Темп стрельбы', step: -1, unit: '% к паузе между выстрелами', rarity: 'uncommon', max: 15, floor: 1 },
  guard: { name: 'Защита', step: 1, unit: ' брони', rarity: 'uncommon', max: 10, floor: 3 },
  aim: { name: 'Шанс крита', step: 0.5, unit: ' п. п. шанса крита', rarity: 'common', max: 10, floor: 5 },
  reach: { name: 'Дальность', step: 0.08, unit: ' клетки дальности', rarity: 'common', max: 10, floor: 7 },
  accuracy: { name: 'Точность', step: 1, unit: ' п. п. точности', rarity: 'uncommon', max: 8, floor: 3 },
  dodge: { name: 'Уворот', step: 0.8, unit: ' п. п. уворота', rarity: 'uncommon', max: 10, floor: 5 },
  impact: { name: 'Сила крита', step: 4, unit: ' п. п. урона крита', rarity: 'common', max: 10, floor: 7 },
} as const;
export type Talent = keyof typeof TALENTS;
export const TALENT_IDS = Object.keys(TALENTS) as Talent[];
export function talentBonus(id: Talent, rank: number): string {
  const { step, unit } = TALENTS[id];
  const sign = rank === 0 ? '' : step < 0 ? '−' : '+';
  return `${sign}${Math.abs(step * rank).toLocaleString('ru-RU', { maximumFractionDigits: 2 })}${unit}`;
}
export function talentPrice(p: Pick<Profile, 'attr'>): number {
  // Уровни новых веток вдвое слабее влияют на цену следующего розыгрыша.
  const n = TALENT_IDS.reduce((total, id) => total + p.attr[id] * (['accuracy', 'dodge', 'impact'].includes(id) ? .5 : 1), 0);
  return 5 * Math.ceil((80 + 12 * n + n ** 2 / 3) / 5);
}
export function talentFloor(id: Talent, level: number): number {
  return TALENTS[id].floor + (level >= 10 ? 15 : level >= 5 ? 6 : 0);
}
export function talentPool(p: Pick<Profile, 'attr' | 'maxHorizon'>) {
  return TALENT_IDS.filter((id) => p.attr[id] < TALENTS[id].max && p.maxHorizon >= talentFloor(id, p.attr[id]))
    .map((id) => ({ id, weight: TALENT_RARITIES[TALENTS[id].rarity].weight }));
}
export function trainTalent(p: Profile, random = Math.random): { id: Talent } | { error: string } {
  const pool = talentPool(p);
  if (!pool.length) return { error: 'Нет доступных улучшений' };
  const price = talentPrice(p);
  if (p.coins < price) return { error: 'Не хватает монет' };
  const weight = pool.reduce((total, entry) => total + entry.weight, 0);
  let roll = random() * weight;
  for (const entry of pool) {
    roll -= entry.weight;
    if (roll < 0) {
      p.coins -= price;
      p.attr[entry.id]++;
      return { id: entry.id };
    }
  }
  return { error: 'Не удалось разыграть талант' };
}

// ——— Добыча ———
const QROWS = { enemy: [70, 25, 4.8, 0.2], elite: [35, 45, 18, 2], boss: [0, 60, 35, 5] };
export function gearQualityWeights(row: keyof typeof QROWS, depth: number) {
  const t = lootDepth(depth);
  const high = { enemy: [37, 38, 22, 3], elite: [8, 33, 45, 14], boss: [0, 19, 55, 26] }[row];
  return QROWS[row].map((n, i) => n + (high[i] - n) * t);
}
function rollQ(row: keyof typeof QROWS, depth = 1) {
  let r = rnd() * 100; const t = gearQualityWeights(row, depth);
  for (let i = 0; i < t.length; i++) { if (r < t[i]) return i; r -= t[i]; }
  return 0;
}
function rollProps(slot: Slot, n: number, have: PropKey[] = []) {
  const pool = SLOT_PROPS[slot].filter((k) => !have.includes(k)); const out = [...have];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}
export function genItem(p: Profile, row: keyof typeof QROWS, quality = rollQ(row)): Item {
  const slot = pick(SLOTS); const base = pick(BASES.filter((b) => b.slot === slot));
  return mkItem(p, base.id, quality, rollProps(slot, quality === 0 ? 0 : quality === 1 ? 1 : 2));
}

export interface Reward {
  coins: number; scrolls: number; pages: number; dust?: number;
  relicDrops?: RelicDrop[];
  gearXp?: { base: string; amount: number }[];
  xp: number; items: Item[]; notes: string[]; heroXp?: number; heroShards?: number; shardHero?: HeroId;
}
export const emptyReward = (): Reward => ({ coins: 0, scrolls: 0, pages: 0, dust: 0, xp: 0, items: [], notes: [] });
export function mergeReward(a: Reward, b: Reward): Reward {
  return {
    coins: a.coins + b.coins, scrolls: a.scrolls + b.scrolls, pages: a.pages + b.pages,
    dust: (a.dust ?? 0) + (b.dust ?? 0), xp: a.xp + b.xp,
    heroXp: (a.heroXp ?? 0) + (b.heroXp ?? 0),
    heroShards: (a.heroShards ?? 0) + (b.heroShards ?? 0), shardHero: b.shardHero ?? a.shardHero,
    ...((a.relicDrops?.length || b.relicDrops?.length) ? { relicDrops: [...(a.relicDrops ?? []), ...(b.relicDrops ?? [])] } : {}),
    items: [...a.items, ...b.items], notes: [...a.notes, ...b.notes],
  };
}

/** Что видно на полу после смерти конкретного врага. */
export interface DropVis { relic?: RelicDrop; coins: number; xp: number; item?: number; extra?: 'scroll' | 'page' | 'dust' | 'mat' | 'potion' }
export interface Roll {
  enc: string; r: Reward; vis: DropVis[]; biome: Biome; kind: 'fight' | 'elite' | 'boss'; shardRoll?: number; challenge?: true; challengeVersion?: 2;
  eff: { gift?: boolean; forge?: boolean; firstBook?: boolean; learn?: School };
}

/** Предопределяет добычу комнаты на её границе (повторная попытка не перебрасывает). */
// Рост быстрее в начале, затем плавно замедляется без ступеней до 99-го этажа.
const lootDepth = (depth: number) => Math.log1p(Math.max(0, Math.min(MAX_OPEN_HORIZON, depth) - 1) / 12) / Math.log1p((MAX_OPEN_HORIZON - 1) / 12);
export const MOB_COIN_CHANCE = 0.8;
export const bossScrollChance = (depth: number, route: RunRoute = 'standard') => .25 + .48 * lootDepth(depth) + ROUTE_BOSS_BONUS[route].scroll;
export function floorLoot(depth: number, route: RunRoute = 'standard') {
  const t = lootDepth(depth);
  const bonus = ROUTE_BOSS_BONUS[route];
  return {
    enemy: { coins: 2 + 5 * t, coinChance: MOB_COIN_CHANCE, gearChance: .02 + .09 * t },
    elite: { coins: 15 + 31 * t, coinChance: MOB_COIN_CHANCE, scrollChance: .42 + .32 * t, gearChance: .25 + .35 * t, pageChance: .25 + .36 * t },
    junction: { coins: 20 + 55 * t, scrollChance: .55 + .33 * t, gearChance: .30 + .47 * t, epicChance: .03 + .27 * t },
    boss: { coins: 70 + 230 * t + bonus.coins, dust: 2 + 7 * t + bonus.dust,
      pages: 1 + 6 * t + bonus.pages, scrollChance: bossScrollChance(depth, route), extraGearChance: .80 * t, bookChance: .10 + .10 * t },
  };
}

// Целочисленный дроп с заданным средним, без плато из-за округления.
const lootAmount = (mean: number) => Math.floor(mean) + Number(mean % 1 > 0 && rnd() < mean % 1);

export function rollRoom(p: Profile, kind: 'fight' | 'elite' | 'boss', kills: number, node: number, biome: Biome, challenge = false, depth = p.horizon, route: RunRoute = 'standard'): Roll {
  const r = emptyReward(); const vis: DropVis[] = []; const eff: Roll['eff'] = {};
  const bonus = ROUTE_BOSS_BONUS[route];
  r.xp = kind === 'boss' ? 75 + bonus.xp : 15;
  const killXp = (i: number) => Math.floor(r.xp * (i + 1) / kills) - Math.floor(r.xp * i / kills);
  const { enemy, elite, junction, boss } = floorLoot(depth, route);
  if (kind === 'fight') {
    // Подкрепления меняют бой, но не увеличивают средний доход за комнату.
    const density = Math.min(1, 5 / kills);
    for (let i = 0; i < kills; i++) {
      const d: DropVis = { coins: rnd() < enemy.coinChance * density ? lootAmount(enemy.coins) : 0, xp: killXp(i) }; r.coins += d.coins;
      if (rnd() < enemy.gearChance * density) { const it = genItem(p, 'enemy', rollQ('enemy', depth)); r.items.push(it); d.item = it.q; }
      vis.push(d);
    }
    if (node === 2 && !p.flags.gift) { eff.gift = true; r.coins += 40; r.scrolls += 1; r.notes.push('Подарок: 40 монет и свиток заточки'); if (vis.length) { vis[vis.length - 1].extra = 'scroll'; vis[vis.length - 1].coins += 40; } }
  } else if (kind === 'elite') {
    for (let i = 0; i < kills; i++) {
      if (challenge) { vis.push({ coins: 0, xp: killXp(i) }); continue; }
      const d: DropVis = { coins: rnd() < elite.coinChance ? lootAmount(elite.coins) : 0, xp: killXp(i) };
      r.coins += d.coins;
      if (rnd() < elite.scrollChance) { r.scrolls++; d.extra = 'scroll'; }
      if (rnd() < elite.gearChance) { const it = genItem(p, 'elite', rollQ('elite', depth)); r.items.push(it); d.item = it.q; }
      if (rnd() < elite.pageChance) r.pages++;
      vis.push(d);
    }
    if (challenge) {
      const { scrollChance, gearChance, epicChance } = junction;
      const coins = lootAmount(junction.coins);
      Object.assign(r, { coins, scrolls: Number(rnd() < scrollChance) });
      const qualityRoll = rnd();
      const item = qualityRoll < gearChance ? genItem(p, 'elite', qualityRoll < epicChance ? 3 : 2) : undefined;
      if (item) r.items.push(item);
      const last = vis[vis.length - 1];
      if (last) Object.assign(last, { coins, item: item?.q, extra: r.scrolls ? 'scroll' : undefined });
    }
    if (!p.flags.forge && !p.run?.pending?.some(({ roll }) => roll.eff.forge)) { eff.forge = true; r.notes.push('Открыты кузница и разбор'); }
  } else {
    r.coins = lootAmount(boss.coins);
    r.pages = lootAmount(boss.pages); r.dust = lootAmount(boss.dust);
    r.scrolls += Number(rnd() < boss.scrollChance);
    const it = genItem(p, 'boss', rollQ('boss', depth)); r.items.push(it);
    let top = it.q;
    if (boss.extraGearChance > 0 && rnd() < boss.extraGearChance) {
      const extra = genItem(p, 'boss', rollQ('boss', depth));
      r.items.push(extra); top = Math.max(top, extra.q);
    }
    let learn: School | null = null;
    if (!p.flags.firstBook) { eff.firstBook = true; learn = p.school; }
    else if (rnd() < boss.bookChance) learn = pick(SCHOOL_IDS);
    if (learn) {
      if (p.books[learn].rank === 0) { eff.learn = learn; r.notes.push(`Навык «${SCHOOLS[learn].name}» изучен`); }
      else { r.pages += 3; r.notes.push(`Повторная книга «${SCHOOLS[learn].name}» → 3 страницы`); }
    }
    vis.push({ coins: r.coins, xp: r.xp, item: top, extra: 'dust' });
  }
  const enc = `${Date.now().toString(36)}-${Math.floor(rnd() * 1e9).toString(36)}`;
  const difficulty = relicDifficulty(route);
  for (let i = 0; i < vis.length; i++) {
    const drop = rollRelicDrop(p, depth, kind, kills, difficulty, rnd, !challenge || i === vis.length - 1);
    if (drop) { vis[i].relic = drop; (r.relicDrops ??= []).push(drop); }
  }
  return { enc, r, vis, biome, kind, eff, challenge: challenge ? true : undefined, challengeVersion: challenge ? 2 : undefined };
}

export interface PendingRoom { roll: Roll; kills: number }

/** Начисляет добычу только после победы в финальной комнате. Повторный вызов ничего не выдаёт. */
export function finishFloor(p: Profile, boss: Roll, kills: number, hero: HeroId, depth: number) {
  const run = p.run;
  if (!run || run.node !== 9 || run.h !== depth || run.roll?.enc !== boss.enc || boss.kind !== 'boss' || p.lastEnc === boss.enc) return null;
  let total = run.total;
  const applied = new Set<string>();
  for (const room of [...(run.pending ?? []), { roll: boss, kills }]) {
    if (applied.has(room.roll.enc) || room.roll.enc === p.lastEnc) continue;
    applied.add(room.roll.enc);
    p.stats.kills = (p.stats.kills ?? 0) + room.kills;
    total = mergeReward(total, commitRoom(p, room.roll, hero, depth));
  }
  const relic = relicBonuses(p);
  const { gear } = equipmentBonuses(p);
  const coins = Math.floor(total.coins * (relicFraction(relic, 'gold') + Math.min(.25, gear.coins ?? 0)));
  const xp = Math.floor(total.xp * (relicFraction(relic, 'xp') + (gear.xp ?? 0)));
  total.coins += coins; p.coins += coins;
  total.xp += xp; addXp(p, xp);
  total.gearXp = awardGearXp(p, run.gearBases ?? equippedGearBases(p), depth, run.route ?? 'standard');
  recordRouteClear(p, run.route ?? 'standard', depth);
  p.run = null;
  return total;
}

function withoutBossTrophies(reward: Reward): Reward {
  return { ...reward, items: reward.items.filter((item) => item.q < 4), notes: reward.notes.filter((note) => !note.startsWith('Именной трофей:')) };
}

/** Одной операцией фиксирует награду комнаты в профиле. */
export function commitRoom(p: Profile, roll: Roll, hero: HeroId, depth = p.horizon): Reward {
  const { eff } = roll;
  // Уникальный номер встречи: повторная загрузка не выдаёт награду ещё раз.
  if (p.lastEnc === roll.enc) return emptyReward(); p.lastEnc = roll.enc;
  const r = roll.kind === 'boss' ? withoutBossTrophies(roll.r) : { ...roll.r, notes: [...roll.r.notes] };
  r.heroXp = awardHeroMastery(p, hero, roll.kind, depth);
  delete r.heroShards; delete r.shardHero;
  if (eff.gift) p.flags.gift = true; if (eff.forge) p.flags.forge = true;
  if (eff.firstBook) p.flags.firstBook = true; if (eff.learn && p.books[eff.learn].rank === 0) p.books[eff.learn].rank = 1;
  if (roll.kind === 'boss') p.stats.bossKills++;
  p.coins += r.coins; p.scrolls += r.scrolls; p.pages += r.pages; p.dust += r.dust ?? 0;
  if (Array.isArray(r.relicDrops)) for (const drop of r.relicDrops) grantRelicDrop(p, drop);
  p.items.push(...r.items); addXp(p, r.xp);
  return r;
}

// ——— Мастерская ———
export type Err = string | null;
type Cost = { coins?: number; dust?: number; pages?: number; scrolls?: number };
const pay = (p: Profile, c: Cost): Err => {
  const lack: string[] = [];
  if ((c.coins ?? 0) > p.coins) lack.push('монет');
  if ((c.dust ?? 0) > p.dust) lack.push('пыли');
  if ((c.pages ?? 0) > p.pages) lack.push('страниц'); if ((c.scrolls ?? 0) > p.scrolls) lack.push('свитков');
  if (lack.length) return `Не хватает: ${lack.join(', ')}`;
  p.coins -= c.coins ?? 0; p.dust -= c.dust ?? 0; p.pages -= c.pages ?? 0; p.scrolls -= c.scrolls ?? 0;
  return null;
};

export function openHeroChest(p: Profile): { error: string } | { amount: number; id: HeroId } {
  const error = pay(p, { coins: HERO_CHEST_PRICE });
  if (error) return { error };
  const misses = chestMisses(p);
  const { id, amount } = chestReward(misses, rnd(), rnd());
  p.legendaryChestMisses = id === 'huntress' ? 0 : misses + 1;
  delete p.heroChestMisses;
  return { id, amount: addChestShards(p, id, amount) };
}

export function setInscription(p: Profile, id: string, ins: number): Err {
  const it = findItem(p, id); if (!it?.alt) return 'Нет второй надписи'; it.ins = ins; return null;
}
/** Скины: цвет следа стрелы, 600 монет + 20 пыли, только после 12-го горизонта. */
export function buyTrail(p: Profile, id: string): Err {
  const s = skinOf(id);
  if (!skinOwned(p, id)) {
    if (!skinFeatOk(p, s)) return `🔒 ${s.feat!.goal} ${s.feat!.cur(p)}/${s.feat!.need}`;
    const e = pay(p, s.price); if (e) return e; p.cosmetics.push(id);
  }
  p.trail = id; return null;
}
export const SUPPLY_COST = {
  scroll: { coins: 100, dust: 4 }, seal: { coins: 300, dust: 16 },
};
export const SEAL_FLOOR = 22;
export function buyScroll(p: Profile): Err { const e = pay(p, SUPPLY_COST.scroll); if (e) return e; p.scrolls++; return null; }
export function buySeal(p: Profile): Err {
  if (p.maxHorizon < SEAL_FLOOR) return `Печать доступна с этажа ${SEAL_FLOOR}`;
  const e = pay(p, SUPPLY_COST.seal); if (e) return e; p.seals++; return null;
}

export const GEAR_UPGRADES = [
  { xp: 40, coins: 120 }, { xp: 120, coins: 300 }, { xp: 270, coins: 650 },
  { xp: 520, coins: 1300 }, { xp: 900, coins: 2300 },
] as const;
export type GearProgress = { xp: number; level: number };
const EMPTY_GEAR_PROGRESS: Readonly<GearProgress> = Object.freeze({ xp: 0, level: 0 });
const MAX_GEAR_XP = GEAR_UPGRADES[GEAR_UPGRADES.length - 1].xp;
const gearInteger = (n: unknown, max: number) => typeof n === 'number' && Number.isFinite(n) ? Math.floor(Math.min(max, Math.max(0, n))) : 0;
export const gearProgress = (p: Profile, base: string): Readonly<GearProgress> => p.gearProgress?.[base] ?? EMPTY_GEAR_PROGRESS;

function migrateGearProgress(p: Profile) {
  const old = p.gearProgress;
  const legacy = new Map<string, number>();
  for (const item of p.items) {
    const previous = item as Item & { temper?: number };
    legacy.set(item.base, Math.max(legacy.get(item.base) ?? 0, gearInteger(previous.temper, GEAR_UPGRADES.length)));
  }
  for (const items of [p.items, p.run?.total?.items, p.run?.roll?.r.items, ...(p.run?.pending ?? []).map(({ roll }) => roll.r.items)]) {
    for (const item of items ?? []) delete (item as Item & { temper?: number }).temper;
  }
  const clean: Record<string, GearProgress> = {};
  for (const { id } of BASES) {
    const level = Math.max(legacy.get(id) ?? 0, gearInteger(old?.[id]?.level, GEAR_UPGRADES.length));
    const xp = Math.max(gearInteger(old?.[id]?.xp, MAX_GEAR_XP), level ? GEAR_UPGRADES[level - 1].xp : 0);
    if (xp || level) clean[id] = { xp, level };
  }
  p.gearProgress = clean;
  if (p.run?.gearBases !== undefined) p.run.gearBases = Array.isArray(p.run.gearBases)
    ? [...new Set(p.run.gearBases.filter((base) => BASE_BY_ID.has(base)))].slice(0, EQUIP_SLOTS.length)
    : equippedGearBases(p);
}

export function equippedGearBases(p: Profile): string[] {
  const bases = EQUIP_SLOTS.map((slot) => findItem(p, p.equip[slot])?.base);
  return [...new Set(bases.filter((base): base is string => !!base && BASE_BY_ID.has(base)))];
}
export function gearClearXp(depth: number, route: RunRoute) {
  const base = 20 + Math.min(30, Math.max(0, depth - 1));
  return Math.round(base * (route === 'epic' || route === 'siege' ? 1.5 : route === 'heroic' || route === 'ricochet' ? 1.25 : 1));
}
function awardGearXp(p: Profile, bases: string[], depth: number, route: RunRoute) {
  const earned = gearClearXp(depth, route);
  return [...new Set(bases)].flatMap((base) => {
    if (!BASE_BY_ID.has(base)) return [];
    const old = gearProgress(p, base);
    const amount = Math.min(earned, MAX_GEAR_XP - old.xp);
    if (amount <= 0) return [];
    (p.gearProgress ??= {})[base] = { ...old, xp: old.xp + amount };
    return [{ base, amount }];
  });
}
export function upgradeGear(p: Profile, base: string): Err {
  if (!p.items.some((item) => item.base === base)) return 'Нет предмета этого вида';
  const progress = gearProgress(p, base);
  const cost = GEAR_UPGRADES[progress.level];
  if (!cost) return 'Достигнут максимум';
  if (progress.xp < cost.xp) return 'Не хватает опыта экипировки';
  const error = pay(p, { coins: cost.coins });
  if (error) return error;
  (p.gearProgress ??= {})[base] = { xp: progress.xp, level: progress.level + 1 };
  return null;
}

const baseOrder = new Map(BASES.map(({ id }, index) => [id, index]));
export function compareGearByRarity(a: Item, b: Item): number {
  return itemQualityRank(b) - itemQualityRank(a) || baseOrder.get(a.base)! - baseOrder.get(b.base)!
    || b.sharp - a.sharp;
}

const canSpendFusionCopy = (item: Item) => !item.sharp && !item.crafted;
const fusionKey = (item: Item) => JSON.stringify([item.base, item.q, item.named]);
const TITAN_STONE_COST: Record<number, number> = { 11: 10, 12: 20, 13: 50, 14: 100, 15: 200 };

export function fusionRule(item: Item) {
  const next = nextItemQuality(item);
  if (next === undefined) return null;
  if (item.named || weaponRank(item.q) <= 4) return { next, q: item.q, count: 2, same: true, stones: 0 };
  const stones = TITAN_STONE_COST[next] ?? 0;
  return {
    next, q: stones ? 8 : next === 7 ? 4 : 7, count: 1,
    same: next === 8 || (stones > 0 && next !== 12 && next !== 13), stones,
  };
}

type FusionRule = NonNullable<ReturnType<typeof fusionRule>>;
function matchesFusionCopy(item: Item, copy: Item, rule: FusionRule) {
  if (copy.id === item.id || !canSpendFusionCopy(copy)) return false;
  if (item.named) return fusionKey(copy) === fusionKey(item);
  return weaponRank(copy.q) === weaponRank(rule.q) && (!rule.same || copy.base === item.base && !copy.named);
}

export function fusionCopies(p: Profile, item: Item): Item[] {
  const rule = fusionRule(item);
  return rule ? p.items.filter((copy) => !isEquipped(p, copy.id) && matchesFusionCopy(item, copy, rule)) : [];
}

/** Один проход по текущей сумке: ни цель, ни материал не используются дважды. */
function planFusion(bag: readonly Item[], stones: number) {
  const steps: { item: Item; copies: Item[]; rule: FusionRule }[] = [];
  const sorted = [...bag].sort(compareGearByRarity);
  const byRank = new Map<number, Item[]>();
  for (const item of sorted) {
    if (!canSpendFusionCopy(item)) continue;
    const rank = weaponRank(item.q);
    const pool = byRank.get(rank) ?? [];
    pool.push(item); byRank.set(rank, pool);
  }
  const spent = new Set<string>();
  const targets = sorted.sort((a, b) => itemQualityRank(b) - itemQualityRank(a) || Number(canSpendFusionCopy(a)) - Number(canSpendFusionCopy(b)) || compareGearByRarity(a, b));
  for (const item of targets) {
    if (spent.has(item.id)) continue;
    const rule = fusionRule(item);
    if (!rule || stones < rule.stones) continue;
    const copies: Item[] = [];
    for (const copy of byRank.get(weaponRank(rule.q)) ?? []) {
      if (!spent.has(copy.id) && matchesFusionCopy(item, copy, rule)) copies.push(copy);
      if (copies.length === rule.count) break;
    }
    if (copies.length < rule.count) continue;
    steps.push({ item, copies, rule });
    spent.add(item.id);
    for (const copy of copies) spent.add(copy.id);
    stones -= rule.stones;
  }
  return steps;
}

export function fusionRecipes(bag: readonly Item[], stones = 0) {
  const groups = new Map<string, { key: string; item: Item; count: number; copies: number; stones: number }>();
  for (const { item, rule } of planFusion(bag, stones)) {
    const key = fusionKey(item);
    const group = groups.get(key) ?? { key, item, count: 0, copies: 0, stones: 0 };
    group.count++; group.copies += rule.count; group.stones += rule.stones;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => compareGearByRarity(a.item, b.item));
}

export function fuseItem(p: Profile, id: string, copyIds: readonly string[]): { error: string } | { item: Item } {
  const item = findItem(p, id);
  if (!item || isEquipped(p, id)) return { error: 'Выбери предмет из сумки' };
  const rule = fusionRule(item);
  if (!rule) return { error: 'Уже максимальная редкость' };
  if (p.specialStones < rule.stones) return { error: `Нужно специальных камней: ${rule.stones}` };
  const copies = new Set(copyIds);
  const eligible = new Set(fusionCopies(p, item).map((copy) => copy.id));
  if (copyIds.length !== rule.count || copies.size !== rule.count || copyIds.some((copyId) => !eligible.has(copyId))) {
    return { error: 'Нужны подходящие ненадетые материалы без улучшений' };
  }
  p.specialStones -= rule.stones;
  upgradeFusionItem(p, item);
  p.items = [...p.items.filter((copy) => copy.id !== id && !copies.has(copy.id)), item];
  return { item };
}

const fusionPropertyTarget = (quality: number) => quality === 1 ? 1 : 2;

/** Сравнивает один и тот же предмет в экипировке, не меняя сохранение и ГСЧ. */
export function previewFusion(p: Profile, item: Item) {
  const next = nextItemQuality(item);
  if (next === undefined) return null;
  const slot = baseOf(item.base).slot;
  const weapon = weaponOf(item.base);
  const pool = SLOT_PROPS[slot].filter((key) => !item.props.includes(key));
  const added = Math.max(0, Math.min(pool.length, fusionPropertyTarget(next) - item.props.length));
  const randomCount = added < pool.length ? added : 0;
  const upgraded: Item = { ...item, q: next, props: added === pool.length ? [...item.props, ...pool] : item.props };
  const effects: string[] = [];
  if (weapon) {
    const rank = weaponRank(item.q);
    effects.push(...weaponEffects(item.base as WeaponId, next).filter(([r]) => r > rank).map(([, text]) => text));
  }
  const base = baseOf(item.base);
  effects.push(...(base.effects ?? []).filter(([tier]) => weaponRank(tier) > weaponRank(item.q) && weaponRank(tier) <= weaponRank(next)).map(gearEffectText));
  if (item.q < 3 && next >= 3) effects.push(...(base.traits ?? []).filter((trait) => trait.startsWith('С эпического:')));
  if (next >= 3 && !item.cond) {
    const epic = item.epic;
    effects.push(epic && EPICS[epic] ? EPICS[epic].join(': ') : 'Откроется случайный эпический эффект.');
  }
  const inscription = next === 5 && item.named && !item.alt ? NAMED_FX[item.named]?.[1] : undefined;
  if (inscription) effects.push(`Вторая надпись «${inscription[1]}»: ${inscription[2]}`);
  if (item.alt && item.ins && next === 5 && item.named) {
    const names = NAMED_FX[item.named];
    if (names?.[item.ins]) effects.push(`Активная надпись: «${names[item.ins][1]}» → «${names[0][1]}»`);
  }
  const equipSlot = gearSlotFor(p, item);
  const stats = (value: Item) => heroStats({ ...p, items: [value, ...p.items.filter(({ id }) => id !== item.id)], equip: { ...p.equip, [equipSlot]: item.id } });
  return { before: stats(item), after: stats(upgraded), effects, randomCount, pool };
}

function upgradeFusionItem(p: Profile, item: Item) {
  bindRng(p);
  item.q = nextItemQuality(item)!;
  item.props = rollProps(baseOf(item.base).slot, fusionPropertyTarget(item.q), item.props);
  if (item.q >= 3) {
    item.cond = true;
    if (!item.epic) item.epic = pick(Object.keys(EPICS));
  }
  if (item.q === 5 && item.named) { item.alt = true; item.ins = 0; }
}

export function fuseAllItems(p: Profile): number {
  const steps = planFusion(p.items.filter((item) => !isEquipped(p, item.id)), p.specialStones);
  const spent = new Set(steps.flatMap(({ copies }) => copies.map(({ id }) => id)));
  for (const { item, rule } of steps) {
    p.specialStones -= rule.stones;
    upgradeFusionItem(p, item);
  }
  if (steps.length) p.items = p.items.filter(({ id }) => !spent.has(id));
  return steps.length;
}

export const DUST = [1, 2, 5, 12, 24, 24, 16, 32, 40, 45, 50, 55, 60, 65, 70, 80];
export function dustValue(it: Item) { return it.crafted ? Math.floor(it.dust / 2) : DUST[it.q]; }
export const DUST_CHANCE = 75;
export function disassemble(p: Profile, ids: readonly string[]): { error: string } | { count: number; dust: number } {
  const selected = new Set(ids);
  if (!selected.size) return { error: 'Выбери вещи для разбора' };
  if ([...selected].some((id) => isEquipped(p, id))) return { error: 'Надетое нельзя разобрать' };
  const items = p.items.filter((it) => selected.has(it.id));
  if (items.length !== selected.size) return { error: 'Некоторые вещи уже отсутствуют' };
  bindRng(p);
  const dust = items.reduce((total, it) => total + (rnd() < DUST_CHANCE / 100 ? dustValue(it) : 0), 0);
  p.items = p.items.filter((it) => !selected.has(it.id));
  p.dust += dust;
  return { count: items.length, dust };
}

export interface SharpInfo { target: number; floor: number; coins: number; scrolls: number; chance: number; fails: number; guaranteeIn: number; rollback: boolean; guaranteed: boolean }
export function sharpInfo(p: Profile, it: Item): SharpInfo | null {
  const target = it.sharp + 1; if (target > 10) return null;
  const fails = p.sharpFails[`${it.id}:${target}`] ?? 0;
  const floor = [1, 1, 2, 4, 6, 8, 12, 17, 23, 31][target - 1];
  const coins = [45, 65, 95, 145, 210, 290, 430, 630, 900, 1300][target - 1];
  const scrolls = target <= 5 ? 1 : target <= 7 ? 2 : target === 8 ? 3 : target === 9 ? 4 : 5;
  const chance = [1, 1, 1, 0.72, 0.63, 0.55, 0.44, 0.36, 0.29, 0.22][target - 1];
  const gAt = target <= 6 ? 2 : target <= 8 ? 3 : 4;
  const rollback = target === 10;
  const guaranteed = chance >= 1 || fails >= gAt;
  return { target, floor, coins, scrolls, chance: guaranteed ? 1 : chance, fails, guaranteeIn: guaranteed ? 0 : gAt - fails + 1, rollback, guaranteed };
}
export function sharpen(p: Profile, id: string, useSeal: boolean): { err: Err; ok?: boolean; msg?: string } {
  const it = findItem(p, id); if (!it) return { err: 'Нет вещи' };
  const info = sharpInfo(p, it); if (!info) return { err: 'Максимальная заточка' };
  if (p.maxHorizon < info.floor) return { err: `Заточка +${info.target} доступна с этажа ${info.floor}` };
  const seal = useSeal && info.rollback && !info.guaranteed;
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

// ——— Школы ———
export const BOOK_STUDY = { pages: 3, coins: 100 };
const BOOK_RANKS = [BOOK_STUDY, { floor: 4, pages: 4, coins: 180 }, { floor: 8, pages: 8, coins: 380 },
  { floor: 13, pages: 14, coins: 720 }, { floor: 19, pages: 22, coins: 1250 }] as const;
export function bookUpgradeCost(p: Profile, s: School) { return BOOK_RANKS[p.books[s].rank] as { floor?: number; pages: number; coins: number }; }
export function bookUpgrade(p: Profile, s: School): Err {
  const b = p.books[s]; if (b.rank === 0) return 'Книга не изучена'; if (b.rank >= 5) return 'Ранг 5 достигнут';
  const cost = bookUpgradeCost(p, s);
  if (p.maxHorizon < (cost.floor ?? 1)) return `Ранг ${b.rank + 1} доступен с этажа ${cost.floor}`;
  const e = pay(p, cost); if (e) return e; b.rank++; return null;
}
export function bookBind(p: Profile, s: School): Err {
  if (p.books[s].rank > 0) return 'Навык уже изучен';
  const e = pay(p, BOOK_STUDY); if (e) return e;
  p.books[s].rank = 1; return null;
}
export function setBranch(p: Profile, s: School, br: string): Err {
  if (!SCHOOLS[s].branches.some(([id]) => id === br)) return 'Неизвестная специализация';
  const b = p.books[s]; if (b.rank < 3) return 'Специализация на ранге 3'; if (b.branch === br) return null;
  if (b.branch) { const e = pay(p, { pages: 3 }); if (e) return e; }
  b.branch = br; return null;
}
export const NOTCH = [{ floor: 24, pages: 34, coins: 1950 }, { floor: 32, pages: 46, coins: 2850 }, { floor: 42, pages: 62, coins: 4100 }];
export function notch(p: Profile, s: School): Err {
  const b = p.books[s]; if (b.rank < 5) return 'Мастерство после ранга 5'; if (b.notches >= 3) return 'Все насечки сделаны';
  const cost = NOTCH[b.notches];
  if (p.maxHorizon < cost.floor) return `Мастерство ${b.notches + 1} доступно с этажа ${cost.floor}`;
  const e = pay(p, cost); if (e) return e; b.notches++; return null;
}
