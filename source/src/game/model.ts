
import {reason,snapshot} from './ledger';
import {log} from './telemetry';
import { ASCENDED_BY_ID, ASCENDED_DROPS, ASCENDED_GEAR, EQUIPMENT_CHEST_PRICE, EQUIPMENT_GUARANTEE, FORGE_ESSENCE, S_REDEEM_COST, NORMAL_CHEST_ODDS, STONE_CHANCE } from './ascended';
import { ARCHERO_GEAR, GEAR_SLOTS, gearEffectText, type GearSlot, type GearBonus, type GearEffect } from './gear-catalog';
import { braceletUpgrades, WEAPONS, WEAPON_TIERS, weaponEffects, weaponOf, weaponPower, weaponRank, weaponTempo, type WeaponId } from './weapons';
import { collectionStats } from './hero-rewards';
import { awardHeroMastery, addChestShards, chestMisses, chestReward, HERO_CHEST_PRICE, heroBuild, HEROES, heroBase, migrateHeroes, STARTER, type HeroArchive, type HeroBuild, type HeroId, type HeroProgress } from './heroes';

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
const STANDARD_BASES: Base[] = [
  ...Object.entries(WEAPONS).sort(([a], [b]) => Number(ASCENDED_BY_ID.has(a)) - Number(ASCENDED_BY_ID.has(b))).map(([id, w]): Base => ({ id, slot: 'weapon', name: w.name,
    dmg: 30 * w.atk, period: .75 / w.rate, speed: w.speed, desc: w.trait, effects: ASCENDED_BY_ID.get(id)?.effects })),
  ...ARCHERO_GEAR.map((gear): Base => ({ ...gear, desc: ('armor' in gear ? `Защита +${gear.armor}` : 'hp' in gear ? `Здоровье +${gear.hp}` : gear.slot === 'bracelet' ? 'Эффект начала комнаты' : 'Бонус против выбранного типа врагов') })),
];
export const BASES: Base[] = [...STANDARD_BASES, ...ASCENDED_GEAR.map((item): Base => {
  const armor = item.slot === 'armor';
  return { ...item, desc: item.series, ...(armor ? { armor: item.grade === 'SS' ? 22 : 15, hp: 14 } : {}) };
}).filter((item) => item.slot !== 'weapon')];
const BASE_BY_ID = new Map(BASES.map((base) => [base.id, base]));
export const baseOf = (id: string) => BASE_BY_ID.get(id)!;

export interface Item {
  isNew?: boolean;
  id: string; base: string; q: number; props: PropKey[];
  cond?: boolean; named?: string; crafted?: boolean;
  /** Реликт: есть вторая надпись; ins — выбранная (0/1). */
  alt?: boolean; ins?: number;
  epic?: string;
}

export type SkinShape = 'line' | 'bolt' | 'feather' | 'flame' | 'star' | 'frost';
export type SkinTrail = 'none' | 'spark' | 'ember' | 'leaf' | 'frost' | 'star';
export type SkinKill = 'blood' | 'coins' | 'shatter' | 'wisp' | 'nova' | 'flame';
export interface Skin { id: string; name: string; rar: number; price: { coins: number }; c: string; c2: string; shape: SkinShape; trail: SkinTrail; kill: SkinKill; fx: string; feat?: { icon: string; goal: string; need: number; cur: (p: Profile) => number } }
export const RAR = [['Обычный', '#a59d92'], ['Редкий', '#5f9fd9'], ['Эпический', '#b27ad9'], ['Легендарный', '#f2b544'], ['Мифический', '#e05f7a']] as const;
/** Скины стрел: у каждого — своя форма, след, эффект убийства. Мифик и легенда требуют подвига до покупки. */
export const SKINS: Skin[] = [
  { id: '#ece6da', name: 'Кость', rar: 0, price: { coins: 0 }, c: '#ece6da', c2: '#ece6da', shape: 'line', trail: 'none', kill: 'blood', fx: 'Простая стрела' },
  { id: '#6fbf73', name: 'Ивовый лист', rar: 1, price: { coins: 250 }, c: '#6fbf73', c2: '#bfe8a0', shape: 'feather', trail: 'leaf', kill: 'wisp', fx: 'Перьевое древко, кружащиеся листья; враг уходит духом' },
  { id: '#7fb3d9', name: 'Иней', rar: 2, price: { coins: 450 }, c: '#9fd6ff', c2: '#e8f6ff', shape: 'frost', trail: 'frost', kill: 'shatter', fx: 'Ледяной наконечник; враг рассыпается кристаллами' },
  { id: '#e07a5f', name: 'Горн', rar: 2, price: { coins: 450 }, c: '#ff8a3d', c2: '#ffd36b', shape: 'flame', trail: 'ember', kill: 'flame', fx: 'Горящая стрела, искры углей; враг сгорает вспышкой' },
  { id: '#f2b544', name: 'Златоструй', rar: 3, price: { coins: 900 }, c: '#f2b544', c2: '#fff2b0', shape: 'bolt', trail: 'spark', kill: 'coins', fx: 'Сияющий болт; из врага сыплются золотые монеты',
    feat: { icon: 'tab-run', goal: 'Победы', need: 5, cur: (p) => p.stats.wins } },
  { id: '#c8a2ff', name: 'Погасший маяк', rar: 4, price: { coins: 1500 }, c: '#c8a2ff', c2: '#ffffff', shape: 'star', trail: 'star', kill: 'nova', fx: 'Звёздный луч со шлейфом света; убийство — сверхновая',
    feat: { icon: 'horn', goal: 'Все хранители', need: 3, cur: (p) => [p.flags.seenBull, p.flags.seenMother, p.flags.seenBell].filter(Boolean).length } },
];
export const skinOf = (id: string) => SKINS.find((s) => s.id === id) ?? SKINS[0];
export const TRAILS: [string, string][] = SKINS.map((s) => [s.id, s.name]);
export const skinOwned = (p: Profile, id: string) => id === SKINS[0].id || p.cosmetics.includes(id);
export const skinFeatOk = (p: Profile, s: Skin) => !s.feat || s.feat.cur(p) >= s.feat.need;
export const trailOpen = skinOwned;
export const collectionHp = (p: Profile) => SKINS.reduce((a, s) => a + (s.rar && skinOwned(p, s.id) ? s.rar * 2 : 0), 0);
import { ROUTE_REWARDS, relicDifficulty, type Route, type RunRoute } from './difficulty';
export { ROUTES, ROUTE_REWARDS } from './difficulty';
export type { Route } from './difficulty';

export function routeUnlocked(p: Profile, route: Route, depth: number) {
  if (!Number.isInteger(depth) || depth < 1 || depth > p.maxHorizon) return false;
  if (route === 'standard') return true;
  if (route === 'heroic') return depth < p.maxHorizon || p.routeClears.standard.includes(depth);
  return p.routeClears.heroic.includes(depth);
}

// Свет зависит от глубины открытого маршрута, а не от времени боя.
export const lightNeed = (depth: number) => depth <= 10 ? 1 : Math.ceil(.84 * (depth - 10) ** 1.5);
export function beaconGain(depth: number, frontier: number, route: Route) {
  if (depth < frontier - 8 || frontier >= MAX_OPEN_HORIZON) return 0;
  if (frontier <= 10) return depth === frontier && route === 'standard' ? 1 : 0;
  const base = 4 + 2 * Math.floor(frontier / 10);
  return base * (route === 'epic' ? 2 : route === 'heroic' ? 1.5 : 1);
}
// Промежуточная цель не требует серии без поражений и не зависит от времени.
export function beaconMilestone(p:Profile, depth:number) {
  const frontier = p.maxHorizon;
  if (frontier < 40 || frontier >= MAX_OPEN_HORIZON || depth < frontier - 8 || depth > frontier) return null;
  const steps = Math.max(0,Math.min(2,Math.floor(Number(p.beaconSteps)||0)));
  return { steps, reward:beaconGain(frontier,frontier,'standard') * 2 };
}
export function victoryLight(p: Profile, depth: number, route: Route) {
  const first = p.maxHorizon > 10 && !p.routeClears[route].includes(depth);
  return beaconGain(depth, p.maxHorizon, route) * (first ? 2 : 1);
}
function recordRouteClear(p: Profile, route: RunRoute, depth: number) {
  if (route === 'ricochet' || route === 'siege') return;
  if (!routeUnlocked(p, route, depth)) return;
  const gain = victoryLight(p, depth, route);
  if (!p.routeClears[route].includes(depth)) p.routeClears[route].push(depth);
  if (p.maxHorizon >= MAX_OPEN_HORIZON) return;
  const goal = beaconMilestone(p,depth);
  if (goal && gain > 0) p.beaconSteps = (goal.steps + 1) % 3;
  log('lightIncome',{gain,bonus:goal?.steps===2&&gain>0?goal.reward:0});p.light = (p.light ?? 0) + gain + (goal?.steps === 2 && gain > 0 ? goal.reward : 0);
  if (p.routeClears.standard.includes(p.maxHorizon) && p.light >= lightNeed(p.maxHorizon)) {
    log('unlock',{cost:lightNeed(p.maxHorizon),floor:p.maxHorizon+1});p.light -= lightNeed(p.maxHorizon);
    p.maxHorizon++;
    p.horizon = p.maxHorizon;
  }
}
import { bargainFor, type Bargain } from './expedition';
export type FightStyle = 'dash' | 'focus' | 'guard';
export interface RunSave {
  tactics?: 1; style?: FightStyle; arenaRows?: number;
  journey?: number; damage?: Record<string,number>; restCards?: string[]; trial?: string; keeperVersion?: 2; bargain?: Bargain; openingOptions?: string[]; battleStats?: HeroStats; heroRevived?: boolean; combatSeconds?: number; gearBases?: string[]; angelUsed?: boolean; weaponProgress?: { swordHits: number; painCrit: number }; combatVersion?: 2; pending?: PendingRoom[]; inv?: number; hero?: HeroBuild; heroFocus?: HeroId; junction?: 'elite' | 'rest'; route?: RunRoute; seed?: number; h: number; node: number; cleared: boolean; perks: string[]; hp: number; max: number; flask?: number; potionRegen?: { left: number; rate: number }[]; roll: Roll | null; total: Reward }

import { grantRelicDrop, normalizeRelics, relicBonuses, relicFraction, rollRelicDrop, type RelicBonuses, type RelicDrop, type RelicState } from './relics';

export interface Profile extends RelicState {
  beaconSteps?: number;
  attempts?: Record<number,number>; practiceSeed?: Record<number,number>; practicePlan?: Record<number,'classic'|'alternate'>; learnedMove?: boolean;
  v: 1;
  activeHero: HeroId; heroArchive?: HeroArchive; heroMastery?: Partial<Record<HeroId, HeroProgress>>;
  keeperChest?: Item[];
  level: number; xp: number; mastery: number; rng?: number; engraving?: string | null;
  light?: number;
  attr: Record<Talent, number> & {guard:number;aim:number;reach:number;accuracy:number;dodge:number;impact:number;tempo:number};
  legendaryChestMisses?: number;
  heroTickets?: number;
  heroDrops?: { day: string; count: number };
  heroChestMisses?: Record<string, number>;
  gearProgressVersion?: 2;
  gearProgress?: Record<string, GearProgress>;
  coins: number; specialStones: number; equipmentMisses?: number; forgeEssence?: number; forgeMarks?: number;
  maxHorizon: number;
  items: Item[]; equip: Record<EquipSlot, string | null>; nextId: number;
  horizon: number;
  route: Route;
  routeClears: Record<Route, number[]>;
  shake: boolean; sound: boolean; chestAnimation: boolean;
  run?: RunSave | null; lastEnc?: string; trail: string; cosmetics: string[];
  flags: { gift: boolean; forge: boolean; seenBull: boolean; seenMother?: boolean; seenBell?: boolean };
  stats: { runs: number; wins: number; bossKills: number; kills?: number };
  lastLesson: string;
  notices?: { key: string; title: string; detail: string; tab?: 'run' | 'forge' | 'hero' | 'bestiary' | 'shop' }[];
}

export const MAX_LEVEL = 30;
export const xpNeed = (l: number) => 80 + 20 * l;
const depthIndex = (h: number) => Math.max(0, Math.min(98, h - 1));
export const hpMul = (h: number, boss = false) => 1 + (boss ? 8 : 10) * (1.02 ** depthIndex(h) - 1);
export const dmgMulH = (h: number) => 1 + 3 * (1.01 ** depthIndex(h) - 1);
export const enemyDefense = (h: number) => .15 * depthIndex(h) / 98;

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
  if (id !== null && !ENGRAVINGS.slice(0, engravingsOpen(p)).some(e => e.id === id)) return '🔒 Мастерство';
  p.engraving = id; return null;
}
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

function mkItem(p: Profile, base: string, q: number, props: PropKey[] = []): Item {
  return { id: `i${p.nextId++}`, base, q, props };
}

export function newProfile(): Profile {
  const p: Profile = {
    v: 1, activeHero: STARTER.id, level: 1, xp: 0, mastery: 0, attr: { glory:0, recovery:0, block:0, contact:0, inspire:0, patrol:0, equipment:0, hero:0, rune:0, tempo:0, str: 0, vit: 0, dex: 0, guard: 0, aim: 0, reach: 0, accuracy: 0, dodge: 0, impact: 0 },
    coins: 0, gearProgressVersion: 2, specialStones: 0, maxHorizon: 1,
    items: [], equip: { weapon: null, armor: null, bracelet: null, ring: null, ring2: null, amulet: null }, nextId: 1,
    horizon: 1,
    route: 'standard', routeClears: { standard: [], heroic: [], epic: [] },
    shake: true, sound: true, chestAnimation: true, trail: '#ece6da', cosmetics: [], run: null,
    flags: { gift: false, forge: false, seenBull: false },
    stats: { runs: 0, wins: 0, bossKills: 0 }, lastLesson: '',
  };
  const bow = mkItem(p, 'bow', 0); const jacket = mkItem(p, 'golden_chestplate', 0);
  p.items.push(bow, jacket); p.equip.weapon = bow.id; p.equip.armor = jacket.id;
  return p;
}

/** Заменяем содержимое, сохраняя ссылку, которую держит приложение. */
export function replaceProfile(target: Profile, next: Profile) {
  reason('replaceProfile');
  for (const key of Object.keys(target) as (keyof Profile)[]) delete target[key];
  Object.assign(target, next);
  bindRng(target);
}

const KEY = 'kpm_profile_v1';
export function loadProfile(): Profile {
  for (const key of [KEY, KEY + ':backup']) {
    try {
      const raw = localStorage.getItem(key);
      const profile = raw && importProfile(raw);
      if (profile) { bindRng(profile); return profile; }
    } catch { /* Попробуем второй слот. */ }
  }
  const n = newProfile(); bindRng(n); return n;
}
const LEGACY_GEAR: Record<string, string> = { jacket: 'golden_chestplate', boots: 'shield_bracelet', ring: 'bear_ring', amulet: 'iron_locket' };
function migrateEquipment(p: Profile) {
  const oldEquip = p.equip as Profile['equip'] & { boots?: string | null };
  const loadout: Profile['equip'] = { weapon: null, armor: null, ring: null, ring2: null, amulet: null, bracelet: null };
  const migrateItems = (items: Item[]) => items.filter((item) => {
    if (!item.epic || ['pierce', 'toll', 'regen'].includes(item.epic)) {
      delete item.epic;
      delete item.cond;
    }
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
  p.equipmentMisses = equipmentMisses(p);
  p.forgeEssence = forgeEssence(p);
  if (!Number.isSafeInteger(p.specialStones) || p.specialStones < 0) p.specialStones = 0;
  for (const key of ['pity', 'pityArchive', 'pityBronze', 'contract', 'cProg', 'records', 'patterns']) {
    delete (p as unknown as Record<string, unknown>)[key];
  }
  for (const roll of [p.run?.roll, ...(p.run?.pending ?? []).map((room) => room.roll)]) {
    if (!roll || roll.kind !== 'boss') continue;
    roll.r = withoutBossTrophies(roll.r);
    delete (roll.eff as Roll['eff'] & { pity?: unknown }).pity;
  }
  migrateEquipment(p);
  migrateGearProgress(p);
  const obsolete = p as Profile & LegacyMaterials & { blueprints?: unknown; legendTarget?: unknown; ore?: number; dust?: number; scrolls?: number; seals?: number; sharpFails?: unknown };
  const oldSkills = p as Profile & { pages?: number; books?: unknown; school?: unknown; bookRank?: unknown; branch?: unknown; notches?: unknown };
  p.coins += pageCompensation(oldSkills.pages);
  delete oldSkills.pages; delete oldSkills.books; delete oldSkills.school;
  delete oldSkills.bookRank; delete oldSkills.branch; delete oldSkills.notches;
  const compensation = legacyMaterialCount(obsolete);
  p.coins += (gearInteger(obsolete.ore, Number.MAX_SAFE_INTEGER / 10) + compensation * 4) * 10;
  delete obsolete.ore;
  p.coins += obsoleteCoins(obsolete) + compensation * 10;
  delete obsolete.dust; delete obsolete.scrolls; delete obsolete.seals; delete obsolete.sharpFails;
  delete obsolete.horns; delete obsolete.leaves; delete obsolete.tongues; delete obsolete.blueprints; delete obsolete.legendTarget;
  for (const roll of [p.run?.roll, ...(p.run?.pending ?? []).map(({ roll }) => roll)]) {
    if (!roll) continue;
    const old = roll.r as Reward & LegacyMaterials;
    const routeMaterials = roll.kind === 'boss' && legacyMaterialCount(old) > 0
      ? p.run?.route === 'siege' ? 2 : p.run?.route === 'ricochet' ? 1 : 0 : 0;
    roll.r = convertLegacyReward(old, routeMaterials);
    const legacyGear = [...roll.r.items];
    roll.vis = (roll.vis ?? []).map((drop, index) => {
      const { item, extra, ore, gear, ...remaining } = drop as DropVis & { item?: number; extra?: unknown; ore?: number };
      const matching = item === undefined ? -1 : legacyGear.findIndex(({ q }) => q === item);
      const items = gear ?? (roll.kind === 'boss' && index === 0 ? legacyGear : matching >= 0 ? legacyGear.splice(matching, 1) : []);
      return items.length ? { ...remaining, gear: items.map(({ base, q }) => ({ base, q })) } : remaining;
    });
    const effects = (roll.eff ??= {}) as Roll['eff'] & { firstBook?: unknown; learn?: unknown };
    delete effects.firstBook; delete effects.learn;
  }
  if (p.run?.total) p.run.total = convertLegacyReward(p.run.total);
  p.notices = p.notices?.filter(({ key }) => !key.startsWith('blueprint:') && !key.startsWith('level:') && !key.startsWith('talent:') && !key.startsWith('book:'));
  if (p.level >= MAX_LEVEL && p.xp > 0) addXp(p, 0);
  const legacy = p as Profile & { bowStyle?: unknown; takePotion?: unknown; potions?: unknown; respecs?: unknown };
  delete legacy.bowStyle; delete legacy.takePotion; delete legacy.potions; delete legacy.respecs;
  if (p.run) {
    const oldRun = p.run as RunSave & { schoolBuild?: unknown; flaskUsed?: unknown; wallKills?: unknown };
    delete oldRun.schoolBuild; delete oldRun.flask; delete oldRun.flaskUsed; delete oldRun.wallKills;
    if (p.run.potionRegen !== undefined) p.run.potionRegen = Array.isArray(p.run.potionRegen)
      ? p.run.potionRegen.filter((effect) => effect && Number.isFinite(effect.left) && effect.left > 0 && effect.left <= 5 && Number.isFinite(effect.rate) && effect.rate > 0)
      : [];
    p.run.perks = (p.run.perks ?? []).filter((id) => id !== 'fracture' && id !== 'recovery' && id !== 'tonic');
  }
  const d = newProfile();
  p.light = Number.isFinite(p.light) ? Math.max(0, p.light!) : 0;
  const old = p.attr;
  const savedRank = (n: number, max: number) => Number.isFinite(n) ? Math.max(0,Math.min(max,Math.floor(n))) : 0;
  p.attr = Object.fromEntries((Object.keys(d.attr) as (keyof Profile['attr'])[]).map((id) => {
    const level = p.attr?.[id];
    return [id, savedRank(level, id in TALENTS ? TALENTS[id as Talent].max : id === 'tempo' ? 5 : id === 'accuracy' ? 8 : 10)];
  })) as Profile['attr'];
  if (old && old.tempo === undefined) p.attr.tempo = savedRank(old.dex - 10,5);
  p.maxHorizon = Math.max(p.maxHorizon || 1, p.horizon); p.flags = { ...d.flags, ...p.flags };
  delete (p.flags as Profile['flags'] & { firstBook?: unknown }).firstBook;
  const savedClears = p.routeClears;
  const cleanFloors = (values: unknown): number[] => Array.isArray(values)
    ? [...new Set(values.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= Math.min(p.maxHorizon, MAX_OPEN_HORIZON)))] : [];
  p.routeClears = { standard: cleanFloors(savedClears?.standard), heroic: [], epic: [] };
  p.routeClears.heroic = cleanFloors(savedClears?.heroic).filter((depth) => routeUnlocked(p, 'heroic', depth));
  p.routeClears.epic = cleanFloors(savedClears?.epic).filter((depth) => routeUnlocked(p, 'epic', depth));
  if (p.route !== 'heroic' && p.route !== 'epic') p.route = 'standard';
  if (!routeUnlocked(p, p.route, p.horizon)) p.route = 'standard';
  if (p.run && !['standard', 'heroic', 'epic', 'ricochet', 'siege'].includes(p.run.route ?? 'standard')) p.run.route = 'standard';

  migrateHeroes(p);
  if (!Number.isSafeInteger(p.heroTickets) || !p.heroTickets || p.heroTickets < 0) delete p.heroTickets;
  if (p.heroDrops && (typeof p.heroDrops.day !== 'string' || !Number.isInteger(p.heroDrops.count) || p.heroDrops.count < 0 || p.heroDrops.count > DROP_LIMIT)) delete p.heroDrops;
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
  let ok = false;
  try {
    const text = JSON.stringify(p);
    const old = localStorage.getItem(KEY);
    if (old !== text && old) {
      try {
        const previous = JSON.parse(old);
        if (previous.v === 1 && Array.isArray(previous.items) && typeof previous.coins === 'number') localStorage.setItem(KEY + ':backup', old);
      } catch { /* Не заменяем рабочую копию повреждённой. */ }
    }
    if (old !== text) localStorage.setItem(KEY, text);
    ok = localStorage.getItem(KEY) === text;
  } catch { /* В памяти остаётся актуальное состояние. */ }
  if (typeof window !== 'undefined' && window.dispatchEvent) window.dispatchEvent(new CustomEvent('profile-write', {detail: ok ? null : p}));
  snapshot(p);return ok;
}
export function importProfile(text: string): Profile | null {
  try {
    const p = JSON.parse(text);
    if (!p || p.v !== 1 || !Array.isArray(p.items) || typeof p.coins !== 'number') return null;
    return migrate({ ...newProfile(), ...p, gearProgressVersion: p.gearProgressVersion });
  } catch { return null; }
}

export type Biome = 'salt' | 'archive' | 'bronze';
type LegacyMaterials = Partial<Record<'horns' | 'leaves' | 'tongues', number>>;
function legacyMaterialCount(old: LegacyMaterials) {
  return [old.horns, old.leaves, old.tongues].reduce<number>((sum, value) => sum + (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0), 0);
}
type RemovedResources = { dust?: number; scrolls?: number; seals?: number };
function obsoleteCoins(old: RemovedResources) {
  return gearInteger(old.dust, 1e9) * 5 + gearInteger(old.scrolls, 1e9) * 50 + gearInteger(old.seals, 1e9) * 150;
}
const pageCompensation = (pages: unknown) => gearInteger(pages, 1e9) * 10;
function convertLegacyReward(r: Reward & LegacyMaterials & RemovedResources & { ore?: number; pages?: number; gearXp?: unknown }, extra = 0): Reward {
  const count = legacyMaterialCount(r) + extra;
  const reward = { ...r, notes: (r.notes ?? []).filter((note) => !/^(Навык «|Повторная книга «)/.test(note)).map((note) => note.replace('Открыты кузница и разбор', 'Открыта кузница')), coins: r.coins + (gearInteger(r.ore, Number.MAX_SAFE_INTEGER / 10) + count * 4) * 10 + obsoleteCoins(r) + count * 10 + pageCompensation(r.pages) };
  delete reward.dust; delete reward.scrolls; delete reward.seals; delete reward.gearXp;
  delete reward.ore; delete reward.pages;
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

export function floorTime(seconds: number) {
  const whole = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
  return `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
}

/** Справочник ступеней: не меняет предмет и не разыгрывает случайные свойства. */
export function itemRarityChecklist(item: Item) {
  const weapon = weaponOf(item.base);
  const extended = !item.named;
  const grade = ASCENDED_BY_ID.get(item.base)?.grade;
  const tiers = extended ? WEAPON_TIERS.filter((q) => !grade || weaponRank(q) >= (grade === 'SS' ? 7 : 3)).map((q) => item.q === 5 && q === 4 ? 5 : q) : [0, 1, 2, 3, 4, 5];
  const current = itemQualityRank(item);
  const next = nextItemQuality(item);
  const weaponLines = weapon ? weaponEffects(item.base as WeaponId, tiers[tiers.length - 1]) : [];
  return tiers.map((q, index) => {
    const effects: string[] = [];
    if (q === 0 && weapon) effects.push(weapon.trait);
    const base = baseOf(item.base);
    if (base?.effects) effects.push(...base.effects.filter(([tier]) => weaponRank(tier) === weaponRank(q) && (extended || q !== 5)).map(gearEffectText));
    for (const trait of base?.traits ?? []) if (q === (trait.startsWith('С эпического:') ? 3 : 0)) effects.push(trait);
    if (weapon) {
      const previous = index === 0 ? -1 : weaponRank(tiers[index - 1]);
      const rank = weaponRank(q);
      effects.push(...weaponLines.filter(([r]) => r > previous && r <= rank).map(([, text]) => text));
    }
    if (item.base === 'invincible_bracelet') effects.push(...braceletUpgrades.filter(([rank]) => rank === weaponRank(q)).map(([, text]) => text));
    const inscription = q === 5 && item.named ? NAMED_FX[item.named]?.[1] : undefined;
    if (inscription) effects.push(`Вторая надпись «${inscription[1]}»: ${inscription[2]}`);
    const status = q === item.q ? 'current' : q === next ? 'next' : (extended ? weaponRank(q) : index) < current ? 'open' : 'locked';
    return { q, effects, status } as const;
  });
}

export function itemName(it: Item) { return it.named ? NAMED[it.named] ?? it.named : baseOf(it.base).name; }
export function isEquipped(p: Profile, id: string) { return Object.values(p.equip).includes(id); }
export function findItem(p: Profile, id: string | null) { return id ? p.items.find((i) => i.id === id) : undefined; }

export interface HeroStats {
  rawDodge?: number; rawCrit?: number; training?: Profile['attr'];
  relic?: RelicBonuses; gear?: Partial<Record<GearBonus, number>>; gearRanks?: Record<string, number>;
  maxHp: number; armor: number; dmg: number; period: number; arrowSpeed: number; range: number;
  accuracy: number; dodge: number; critPower: number; crit: number; moveMul: number; named: string[]; weapon: string; weaponRank?: number;
}

export function gearSlotFor(p: Profile, item: Item): EquipSlot {
  const equipped = EQUIP_SLOTS.find((slot) => p.equip[slot] === item.id);
  if (equipped) return equipped;
  const slot = baseOf(item.base).slot;
  return slot === 'ring' && p.equip.ring && !p.equip.ring2 ? 'ring2' : slot;
}
export function toggleEquipment(p: Profile, item: Item, slot = gearSlotFor(p, item)): Err {
  reason('toggleEquipment');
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
    const effects = baseOf(item.base).effects ?? [];
    const scale = 1 + .02 * p.attr.equipment + effects.reduce((sum, [q, key, value]) => key === 'baseStat' && weaponRank(q) <= rank ? sum + value : sum, 0);
    for (const [tier, key, value] of effects) {
      if (key === 'baseStat' || weaponRank(tier) > rank) continue;
      gear[key] = (gear[key] ?? 0) + value * (tier === 0 && slotKind(slot) === 'ring' ? scale : 1);
    }
  }
  return { gear, gearRanks };
}

// Вклад персонажа без героя и снаряжения. Рост зависит от рекорда, не от выбранного этажа.
export function characterBase(frontier: number) {
  const progress = Math.max(0, Math.min(98, Math.floor(frontier) - 1));
  return {
    hp: 120, armor: 0, range: 9,
    accuracy: (85 + Math.floor(14 * progress / 98)) / 100,
    dodge: (1 + Math.floor(progress / 24)) / 100,
    crit: (2 + Math.floor(progress / 16)) / 100,
    critPower: (135 + Math.floor(progress / 4)) / 100,
  };
}
// После обычного предела четверть избытка остаётся полезной.
export const dodgeValue = (n:number) => Math.max(0,Math.min(.35,n <= .25 ? n : .25 + (n-.25)*.25));
export const guardValue = (n:number) => Math.min(.45,n <= .35 ? n : .35 + (n-.35)*.25);
export const vitalityProgress = (levels:number) => Math.min(100,levels) + Math.max(0,levels-100)*.5;
export function heroStats(p: Profile, build = heroBuild(p, p.activeHero)): HeroStats {
  const hero = heroBase(build);
  const shared = collectionStats(p);
  const base = characterBase(p.maxHorizon);
  let hp = base.hp + p.attr.vit * 4, armor = base.armor + (p.attr.guard ?? 0);
  let crit = base.crit + (p.attr.aim ?? 0) * .005, range = base.range + (p.attr.reach ?? 0) * .08, as = 0, ms = 0;
  let hpLevels = 0;
  let dmgBonus = p.attr.str * 0.02; const named: string[] = [];
  let w = baseOf('bow'), wq = 0;
  const equippedIds = new Set<string>();
  for (const s of EQUIP_SLOTS) {
    const it = findItem(p, p.equip[s]); if (!it) continue;
    const b = baseOf(it.base);
    if (b?.slot !== slotKind(s) || equippedIds.has(it.id)) continue;
    equippedIds.add(it.id);
    if (s === 'weapon') { w = b; wq = it.q; dmgBonus += gearProgress(p, it.base).level / 100; }
    const baseScale = 1 + .02 * p.attr.equipment + (b.effects ?? []).reduce((sum, [q, key, value]) =>
      key === 'baseStat' && weaponRank(q) <= weaponRank(it.q) ? sum + value : sum, 0);
    if (b.armor) armor += b.armor * baseScale * (1 + gearProgress(p,it.base).level / 100);
    if (b.hp) hp += b.hp * baseScale;
    if (s === 'ring' || s === 'ring2' || s === 'amulet') hpLevels += gearProgress(p, it.base).level;
    if (s === 'bracelet') dmgBonus += (.03 + gearProgress(p, it.base).level / 100) * baseScale;
    for (const pr of it.props) {
      if (pr === 'hp') hp += 4; if (pr === 'armor') armor += 2; if (pr === 'crit') crit += 0.02;
      if (pr === 'range') range += 0.3; if (pr === 'arrowSpeed') as++; if (pr === 'moveSpeed') ms++;
    }
    if (it.named && NAMED_FX[it.named]) named.push(NAMED_FX[it.named][it.alt ? it.ins ?? 0 : 0][0]);
  }
  const { gear, gearRanks } = equipmentBonuses(p);
  const g = (key: GearBonus) => gear[key] ?? 0;
  const relic = relicBonuses(p);
  const bonus = (key: keyof RelicBonuses) => relicFraction(relic, key);
  const rawDodge = (build.id === 'iris' ? .035 : 0) + base.dodge + bonus('dodge') + p.attr.dodge * .008 + g('dodge');
  const rawCrit = crit + bonus('crit') + g('crit') + (w.id === 'bow' && weaponRank(wq) === 14 || w.id === 'sword' && weaponRank(wq) >= 3 ? .05 : w.id === 'demon' && weaponRank(wq) >= 3 ? -.05 : 0);
  return {
    rawCrit, training: { ...p.attr },
    accuracy: Math.min(1, base.accuracy + p.attr.accuracy * .01),
    relic: { ...relic, heal:(relic.heal ?? 0) + shared.heal*100, skill:(relic.skill ?? 0) + shared.element*100 },
    gear, gearRanks, rawDodge, dodge: dodgeValue(rawDodge),
    critPower: base.critPower + shared.critPower + (build.id === 'shingen' ? .15 : 0) + (w.id === 'bow' && weaponRank(wq) >= 3 ? (weaponRank(wq) >= 9 ? .75 : .50) : 0) + bonus('critPower') + p.attr.impact * .04 + g('critPower'),
    maxHp: Math.round((hp + collectionHp(p) + hero.hp + (base.hp + hero.hp)*.01*p.attr.hero) * (1 + shared.health + vitalityProgress(hpLevels) / 100 + bonus('hp') + g('hp'))), armor: armor + shared.armor + hero.armor + (relic.armor ?? 0), dmg: w.dmg! * (1 + .02*p.attr.equipment) * (1 + .01*p.attr.hero) * weaponPower(w.id as WeaponId, wq) * (1 + dmgBonus + g('attack')) * hero.damage * (1 + shared.attack + bonus('attack')), period: w.period! * (1 - (p.attr.dex + p.attr.tempo) * 0.01) / (hero.rate * (1 + shared.rate + g('rate')) * (1 + bonus('rate')) * weaponTempo(w.id as WeaponId, wq)),
    arrowSpeed: w.speed! * (1 + shared.arrow + as * 0.02 + bonus('arrow') + g('arrow')), range, crit: Math.max(0, Math.min(.30, rawCrit)), moveMul: Math.min(1.15, 1 + ms * 0.02 + bonus('speed') + g('speed')) * hero.move,
    named, weapon: w.id, weaponRank: weaponRank(wq),
  };
}

export function addXp(p: Profile, n: number) {
  if (p.level >= MAX_LEVEL) { p.mastery += n + p.xp; p.xp = 0; return; }
  p.xp += n;
  while (p.level < MAX_LEVEL && p.xp >= xpNeed(p.level)) { p.xp -= xpNeed(p.level); p.level++; }
  if (p.level === MAX_LEVEL) { p.mastery += p.xp; p.xp = 0; }
}
import { costs } from './talent-costs';
export const TALENTS = {
  vit: { name:'Здоровье', max:25, step:4, unit:' здоровья' },
  str: { name:'Сила', max:25, step:2, unit:'% базового урона' },
  recovery: { name:'Лечение', max:25, step:2, unit:'% лечения от сердец' },
  block: { name:'Блок', max:25, step:-.6, unit:'% урона по стоящему герою' },
  contact: { name:'Оплот', max:25, step:-1, unit:'% урона от касаний' },
  dex: { name:'Ловкость', max:10, step:-1, unit:'% к паузе между выстрелами' },
  inspire: { name:'Подъём', max:20, step:.5, unit:'% здоровья при выборе умения в походе' },
  glory: { name:'Слава', max:1, step:1, unit:' умение на выбор в начале похода' },
  patrol: { name:'Дозор', max:15, step:2, unit:'% монет за поход без бонуса первой победы' },
  equipment: { name:'Арсенал', max:10, step:2, unit:'% базы вещей и прибавки атаки браслета' },
  hero: { name:'Герой', max:10, step:1, unit:'% атаки и базового здоровья героя' },
  rune: { name:'Руны', max:15, step:2, unit:'% урона стихий стрел и брони' },
} as const;
export type Talent = keyof typeof TALENTS;
export const TALENT_IDS = Object.keys(TALENTS) as Talent[];
export function talentBonus(id: Talent, rank: number): string {
  const { step, unit } = TALENTS[id];
  return `${step < 0 ? '−' : '+'}${Math.abs(step * rank).toLocaleString('ru-RU', { maximumFractionDigits: 2 })}${unit}`;
}
export const talentCount = (p: Profile) => TALENT_IDS.reduce((n,id)=>n+p.attr[id],0);
export const trainingLevel = (p: Profile) => Math.min(120, p.level + Math.floor(p.mastery / 12000));
export const talentLimit = (l: number) => Math.min(206,l >= 115 ? l+86 : l >= 70 ? 2*l-29 : Math.floor(1.5*l));
export function talentPrice(p: Profile) {
  const cost = costs[talentCount(p)] ?? 0;
  return 5 * Math.round(16 * (cost / 200) ** .52);
}
export function talentPool(p: Profile) {
  if (!p.attr.glory) return [{id:'glory' as Talent,weight:1}];
  if (talentCount(p) >= talentLimit(trainingLevel(p))) return [];
  const ids = TALENT_IDS.filter(id => p.attr[id] < TALENTS[id].max);
  const lowest = Math.min(...ids.map(id=>p.attr[id]));
  return ids.filter(id=>p.attr[id] <= lowest+1).map(id=>({id,weight:p.attr[id] === lowest ? 3 : 1}));
}
export function trainTalent(p: Profile, random = Math.random): { id: Talent } | { error: string } {
  reason('trainTalent');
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
export function gearQualityWeights(row: keyof typeof QROWS, depth: number, route: RunRoute = 'standard') {
  const t = lootDepth(depth);
  const high = { enemy: [54, 35, 10, 1], elite: [22, 44, 28, 6], boss: [0, 45, 44, 11] }[row];
  const weights = QROWS[row].map((n, i) => n + (high[i] - n) * t);
  if (row === 'boss') {
    const points = ROUTE_REWARDS[route].epicPoints;
    weights[1] -= points;
    weights[3] += points;
  }
  return weights;
}
function rollQ(row: keyof typeof QROWS, depth = 1, route: RunRoute = 'standard') {
  let r = rnd() * 100; const t = gearQualityWeights(row, depth, route);
  for (let i = 0; i < t.length; i++) { if (r < t[i]) return i; r -= t[i]; }
  return 0;
}
function rollProps(slot: Slot, n: number, have: PropKey[] = []) {
  const pool = SLOT_PROPS[slot].filter((k) => !have.includes(k)); const out = [...have];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  return out;
}
export const DROP_BASES = STANDARD_BASES.filter(base => !ASCENDED_BY_ID.has(base.id));
const dropPools = new Map(SLOTS.map(slot => [slot, DROP_BASES.filter(base => base.slot === slot)] as const));
export function genItem(p: Profile, row: keyof typeof QROWS, quality = rollQ(row)): Item {
  const slot = pick(SLOTS); const base = pick(dropPools.get(slot)!);
  return mkItem(p, base.id, quality, rollProps(slot, quality === 0 ? 0 : quality === 1 ? 1 : 2));
}

export const equipmentMisses = (p: Profile) => Math.max(0, Math.min(EQUIPMENT_GUARANTEE - 1, Math.floor(Number(p.equipmentMisses) || 0)));
export const forgeMarks = (p: Profile) => Number.isSafeInteger(p.forgeMarks) && p.forgeMarks! > 0 ? p.forgeMarks! : 0;
export function redeemSAtForge(p: Profile, id: string): Err {
  reason('redeemSAtForge');
  const target = ASCENDED_BY_ID.get(id);
  if (target?.grade !== 'S') return 'Неизвестный предмет';
  if (forgeMarks(p) < S_REDEEM_COST) return 'Не хватает знаков';
  bindRng(p);
  p.items.push({ ...mkItem(p, id, 3, rollProps(target.slot, 2)), isNew: true });
  p.forgeMarks = forgeMarks(p) - S_REDEEM_COST;
  return null;
}
export const forgeEssence = (p: Profile) => Number.isSafeInteger(p.forgeEssence) && p.forgeEssence! > 0 ? p.forgeEssence! : 0;
export function openEquipmentChest(p: Profile, random?: () => number): { error: string } | { item: Item; stones: number } {
  if (p.coins < EQUIPMENT_CHEST_PRICE) return { error: 'Не хватает монет' };
  bindRng(p);
  const roll = random ?? rnd;
  const misses = equipmentMisses(p);
  let ticket = roll() * 10000;
  const entry = ASCENDED_DROPS.find((item) => (ticket -= item.weight) < 0);
  const guaranteed = misses >= EQUIPMENT_GUARANTEE - 1;
  const target = guaranteed ? ASCENDED_DROPS[Math.floor(roll() * ASCENDED_DROPS.length)] : entry;
  const q = NORMAL_CHEST_ODDS.find((row) => (ticket -= row.weight) < 0)?.q ?? 3;
  const item = target ? mkItem(p, target.id, 3, rollProps(target.slot, 2)) : genItem(p, 'boss', q);
  const stones = roll() < STONE_CHANCE / 100 ? 3 : 0;
  p.coins -= EQUIPMENT_CHEST_PRICE;
  item.isNew = true;
  p.items.push(item);
  p.equipmentMisses = target ? 0 : misses + 1;
  p.specialStones += stones;
  reason('equipmentChest',{misses,guaranteed,item,stones});return { item, stones };
}

const canConsume = (p: Profile, item: Item) => !item.crafted && !isEquipped(p, item.id);
export const essenceYield = (item: Item) => [5, 15, 45, 135, 220, 385, 640, 975][Math.min(7, weaponRank(item.q))] ?? 0;
export const essenceMaterials = (p: Profile) => p.items.filter((item) => canConsume(p, item) && !item.named && !ASCENDED_BY_ID.has(item.base));
export function dismantleForEssence(p: Profile, id: string): Err {
  reason('dismantleForEssence');
  const item = essenceMaterials(p).find((entry) => entry.id === id);
  if (!item) return 'Выбери обычный ненадетый предмет без улучшений';
  p.forgeEssence = forgeEssence(p) + essenceYield(item);
  p.items = p.items.filter((entry) => entry.id !== id);
  return null;
}
export const divineMaterials = (p: Profile, id: string) => p.items.filter((item) => canConsume(p, item) && item.q === 8 && ASCENDED_BY_ID.get(item.base)?.grade === 'S' && baseOf(item.base).slot === ASCENDED_BY_ID.get(id)?.slot);
export function forgeDivineGear(p: Profile, id: string, ids: readonly string[]): Err {
  reason('forgeDivineGear');
  if (ASCENDED_BY_ID.get(id)?.grade !== 'SS') return 'Неизвестный рецепт';
  if (forgeEssence(p) < FORGE_ESSENCE) return 'Не хватает эссенции';
  const eligible = new Set(divineMaterials(p, id).map((item) => item.id));
  if (ids.length !== 2 || new Set(ids).size !== 2 || !ids.every((id) => eligible.has(id))) return 'Нужны два разных ненадетых мифических S-предмета этого слота';
  bindRng(p);
  const result = mkItem(p, id, 8, rollProps(baseOf(id).slot, 2));
  result.isNew = true;
  p.items = [...p.items.filter((item) => !ids.includes(item.id)), result];
  p.forgeEssence = forgeEssence(p) - FORGE_ESSENCE;
  return null;
}

export interface Reward {
  beacon?: string;
  equipmentXp?: number;
  marksEarned?: number;
  forgeHint?: string;
  bargainReward?: string;
  coins: number;
  relicDrops?: RelicDrop[];
  xp: number; items: Item[]; notes: string[]; heroXp?: number; heroTicket?: boolean; heroShards?: number; shardHero?: HeroId;
}
export const emptyReward = (): Reward => ({ coins: 0, xp: 0, items: [], notes: [] });
export function mergeReward(a: Reward, b: Reward): Reward {
  return {
    coins: a.coins + b.coins,
    xp: a.xp + b.xp,
    heroXp: (a.heroXp ?? 0) + (b.heroXp ?? 0),
    ...((a.relicDrops?.length || b.relicDrops?.length) ? { relicDrops: [...(a.relicDrops ?? []), ...(b.relicDrops ?? [])] } : {}),
    items: [...a.items, ...b.items], notes: [...a.notes, ...b.notes],
  };
}

/** Что видно на полу после смерти конкретного врага. */
export interface DropVis { relic?: RelicDrop; coins: number; xp: number; gear?: Pick<Item, 'base' | 'q'>[] }
export interface Roll {
  enc: string; r: Reward; vis: DropVis[]; biome: Biome; kind: 'fight' | 'elite' | 'boss'; shardRoll?: number; challenge?: true; challengeVersion?: 2;
  eff: { gift?: boolean; forge?: boolean; };
}

/** Предопределяет добычу комнаты на её границе (повторная попытка не перебрасывает). */
// Рост быстрее в начале, затем плавно замедляется без ступеней до 99-го этажа.
const lootDepth = (depth: number) => Math.log1p(Math.max(0, Math.min(MAX_OPEN_HORIZON, depth) - 1) / 12) / Math.log1p((MAX_OPEN_HORIZON - 1) / 12);
export const MOB_COIN_CHANCE = 0.6;
export function floorLoot(depth: number, route: RunRoute = 'standard', relic?: RelicBonuses) {
  const gear = 1 + relicFraction(relic, 'gearDrop');
  const t = lootDepth(depth);
  const bonus = ROUTE_REWARDS[route];
  return {
    enemy: { coins: (2 + 1.5 * t) * bonus.coins, coinChance: MOB_COIN_CHANCE, gearChance: (.015 + .015 * t) * gear * bonus.items },
    elite: { coins: (12 + 10 * t) * bonus.coins, coinChance: MOB_COIN_CHANCE, gearChance: (.15 + .10 * t) * gear },
    junction: { coins: (20 + 20 * t) * bonus.coins, gearChance: (.30 + .15 * t) * gear, epicChance: (.03 + .03 * t) * gear },
    boss: { coins: (70 + 90 * t) * bonus.coins,
      extraGearChance: .28 * t * gear },
  };
}

// Целочисленный дроп с заданным средним, без плато из-за округления.
const lootAmount = (mean: number) => Math.floor(mean) + Number(mean % 1 > 0 && rnd() < mean % 1);

export function rollRoom(p: Profile, kind: 'fight' | 'elite' | 'boss', kills: number, node: number, biome: Biome, challenge = false, depth = p.horizon, route: RunRoute = 'standard', lootRelics = relicBonuses(p)): Roll {
  // После выхода из лагеря профиль может быть новой копией. Продвигаем именно сохраняемый поток.
  bindRng(p);
  const r = emptyReward(); const vis: DropVis[] = []; const eff: Roll['eff'] = {};
  const bonus = ROUTE_REWARDS[route];
  r.xp = kind === 'boss' ? 75 + bonus.xp : 15;
  const killXp = (i: number) => Math.floor(r.xp * (i + 1) / kills) - Math.floor(r.xp * i / kills);
  const { enemy, elite, junction, boss } = floorLoot(depth, route, lootRelics);
  if (kind === 'fight') {
    // Подкрепления меняют бой, но не увеличивают средний доход за комнату.
    const density = Math.min(1, 5 / kills);
    for (let i = 0; i < kills; i++) {
      const d: DropVis = { coins: rnd() < enemy.coinChance * density ? lootAmount(enemy.coins) : 0, xp: killXp(i) }; r.coins += d.coins;
      if (rnd() < enemy.gearChance * density) { const it = genItem(p, 'enemy', rollQ('enemy', depth)); r.items.push(it); d.gear = [{ base: it.base, q: it.q }]; }
      vis.push(d);
    }
  } else if (kind === 'elite') {
    for (let i = 0; i < kills; i++) {
      if (challenge) { vis.push({ coins: 0, xp: killXp(i) }); continue; }
      const d: DropVis = { coins: rnd() < elite.coinChance ? lootAmount(elite.coins) : 0, xp: killXp(i) };
      r.coins += d.coins;
      if (rnd() < elite.gearChance) { const it = genItem(p, 'elite', rollQ('elite', depth)); r.items.push(it); d.gear = [{ base: it.base, q: it.q }]; }
      vis.push(d);
    }
    if (challenge) {
      const { gearChance, epicChance } = junction;
      const coins = lootAmount(junction.coins);
      r.coins = coins;
      const qualityRoll = rnd();
      const item = qualityRoll < gearChance ? genItem(p, 'elite', qualityRoll < epicChance ? 3 : 2) : undefined;
      if (item) r.items.push(item);
      const last = vis[vis.length - 1];
      if (last) Object.assign(last, { coins, gear: item ? [{ base: item.base, q: item.q }] : undefined });
    }
    if (!p.flags.forge && !p.run?.pending?.some(({ roll }) => roll.eff.forge)) { eff.forge = true; r.notes.push('Открыта кузница'); }
  } else {
    r.coins = lootAmount(boss.coins);
    const it = genItem(p, 'boss', rollQ('boss', depth, route)); r.items.push(it);
    if (boss.extraGearChance > 0 && rnd() < boss.extraGearChance) {
      const extra = genItem(p, 'boss', rollQ('boss', depth, route));
      r.items.push(extra);
    }
    vis.push({ coins: r.coins, xp: r.xp, gear: r.items.map(({ base, q }) => ({ base, q })) });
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

export const REPEAT_EPIC_PERCENT = 15;
export const SALVAGE_PERCENT = 25;

// Привал тоже завершает узел 6. Незаконченная комната и бонусы босса не участвуют.
export function settleDefeat(p: Profile) {
  const run = p.run;
  if (!run) return 0;
  p.run = null;
  if (run.node < 7 || run.node > 9) return 0;
  const seen = new Set([p.lastEnc]);
  let bank = 0;
  for (const {roll} of run.pending ?? []) {
    if (seen.has(roll.enc) || roll.kind === 'boss') continue;
    seen.add(roll.enc);
    if (Number.isSafeInteger(roll.r.coins) && roll.r.coins > 0) bank += roll.r.coins;
  }
  const coins = Math.floor(bank * SALVAGE_PERCENT / 100);
  if (coins) { reason('salvage'); p.coins += coins; }
  return coins;
}

/** Начисляет добычу только после победы в финальной комнате. Повторный вызов ничего не выдаёт. */
export function finishFloor(p: Profile, boss: Roll, kills: number, hero: HeroId, depth: number) {
  const run = p.run;
  if (!run || run.node !== 9 || run.h !== depth || run.roll?.enc !== boss.enc || boss.kind !== 'boss' || p.lastEnc === boss.enc) return null;
  const readyBefore = new Set(readyGear(p));
  let total = run.total;
  const applied = new Set<string>();
  for (const room of [...(run.pending ?? []), { roll: boss, kills }]) {
    if (applied.has(room.roll.enc) || room.roll.enc === p.lastEnc) continue;
    applied.add(room.roll.enc);
    p.stats.kills = (p.stats.kills ?? 0) + room.kills;
    total = mergeReward(total, commitRoom(p, room.roll, hero, depth));
  }
  const relic = run.battleStats?.relic ?? relicBonuses(p);
  const gear = run.battleStats?.gear ?? equipmentBonuses(p).gear;
  const repeat = run.route === 'epic' && p.routeClears.epic.includes(depth)
    ? Math.floor(total.coins * REPEAT_EPIC_PERCENT / 100) : 0;
  const coins = Math.floor(total.coins * (.02*(run.battleStats?.training ?? p.attr).patrol + relicFraction(relic, 'gold') + Math.min(.25, gear.coins ?? 0)));
  const xp = Math.floor(total.xp * (relicFraction(relic, 'xp') + (gear.xp ?? 0)));
  log('passiveBonus',{coins,xp});total.coins += coins; p.coins += coins;
  if (repeat) {
    p.coins += repeat;
    total.coins += repeat;
    total.notes.push(`Повторная эпическая победа: +${repeat} монет`);
  }
  total.xp += xp; addXp(p, xp);
  total.equipmentXp = awardGearXp(p, run.gearBases ?? equippedGearBases(p), depth, run.route ?? 'standard');
  const rewards = ROUTE_REWARDS[run.route ?? 'standard'];
  if (depth >= 7) {
    total.marksEarned = rewards.marks;
    p.forgeMarks = forgeMarks(p) + rewards.marks;
    total.notes.push(`Кузница: знаки экспедиции ×${rewards.marks}`);
  }
  if (depth >= 13 && run.route !== undefined && run.route !== 'standard') {
    p.specialStones += rewards.stones;
    total.notes.push(`Кузница: камни возвышения ×${rewards.stones}`);
  }
  const route = run.route ?? 'standard';
  if (route !== 'ricochet' && route !== 'siege' && routeUnlocked(p, route, depth) && !p.routeClears[route].includes(depth)) {
    const bonus = { standard: 45, heroic: 75, epic: 110 }[route];
    log('firstWin',{depth,route,bonus});p.coins += bonus;
    total.coins += bonus;
    total.notes.push(`Первая победа: +${bonus} монет на сундук`);
  }
  if (run.bargain && run.bargain === bargainFor(run.seed ?? 0, depth)) {
    if (run.bargain === 'peril') {
      log('dealIncome',{coins:120});p.coins += 120; total.coins += 120;
      total.bargainReward = 'Смотритель · +120 монет в добыче';
    } else if (!p.keeperChest?.length) {
      bindRng(p);
      const pool = [...DROP_BASES];
      const epic = run.bargain === 'collapse' ? Math.floor(rnd() * 3) : -1;
      p.keeperChest = Array.from({ length: 3 }, (_, i) => {
        const [base] = pool.splice(Math.floor(rnd() * pool.length), 1);
        return mkItem(p, base.id, i === epic ? 3 : 2, rollProps(base.slot, 2));
      });
    }
  }
  const newlyReady = readyGear(p).find(base => !readyBefore.has(base));
  if (newlyReady) total.forgeHint = `Кузница: можно улучшить «${baseOf(newlyReady).name}»`;
  const frontier = p.maxHorizon;
  if (route !== 'ricochet' && route !== 'siege' && routeUnlocked(p, route, depth)) {
    const gain = victoryLight(p, depth, route);
    const first = gain > 0 && !p.routeClears[route].includes(depth);
    const goal = beaconMilestone(p,depth);
    recordRouteClear(p, route, depth);
    if (p.routeClears.epic.includes(depth)&&p.routeClears.heroic.includes(depth)&&p.routeClears.standard.includes(depth)) log('allModes',{depth});
    if (frontier > 10 && frontier < MAX_OPEN_HORIZON) {
      const progress = p.maxHorizon === MAX_OPEN_HORIZON ? 'Все этажи открыты'
        : `Маяк ${p.maxHorizon + 1} · ${Math.floor(p.light ?? 0)}/${lightNeed(p.maxHorizon)}`;
      total.beacon = `${progress} · +${gain} света${first ? ' (×2)' : ''}${goal && gain ? goal.steps === 2 ? ` · Сигнал +${goal.reward}` : ` · Сигнал ${goal.steps+1}/3` : ''}`;
    }
  }
  if (p.maxHorizon >= 3 && !p.heroArchive?.entries.urasil?.open) migrateHeroes(p);
  bindRng(p);
  if (awardHeroTicket(p, rnd())) total.heroTicket = true;
  p.run = null;
  return total;
}

export function claimKeeperItem(p: Profile, id: string) {
  reason('claimKeeperItem');
  const item = p.keeperChest?.find(choice => choice.id === id);
  if (!item || p.items.some(owned => owned.id === id)) return;
  item.isNew = true;
  p.items.push(item);
  delete p.keeperChest;
  return item;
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
  if (roll.kind === 'boss') p.stats.bossKills++;
  p.coins += r.coins;
  if (Array.isArray(r.relicDrops)) for (const drop of r.relicDrops) grantRelicDrop(p, drop);
  for (const item of r.items) item.isNew = true;
  p.items.push(...r.items); addXp(p, r.xp);
  return r;
}

// ——— Мастерская ———
export type Err = string | null;
type Cost = { coins?: number };
const pay = (p: Profile, c: Cost): Err => {
  const lack: string[] = [];
  if ((c.coins ?? 0) > p.coins) lack.push('монет');
  if (lack.length) return `Не хватает: ${lack.join(', ')}`;
  p.coins -= c.coins ?? 0;
  return null;
};

import { purchaseRelicChest } from './relic-chest';
export function openRelicChest(p: Profile) {
  bindRng(p);
  const prize=purchaseRelicChest(p, rnd);return prize;
}
export const DROP_LIMIT = 3;
export const DROP_CHANCE = 0.10;
const localDay = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-');
export function ticketsToday(p: Profile, now = new Date()) {
  return p.heroDrops?.day === localDay(now) ? p.heroDrops.count : 0;
}
export function awardHeroTicket(p: Profile, roll: number, now = new Date()) {
  const count = ticketsToday(p, now);
  if (count >= DROP_LIMIT || roll >= DROP_CHANCE) return false;
  p.heroDrops = { day: localDay(now), count: count + 1 };
  p.heroTickets = (p.heroTickets ?? 0) + 1;
  return true;
}
export function openHeroChest(p: Profile, freeOnly = false): { error: string } | { amount: number; id: HeroId } {
  const tickets = p.heroTickets ?? 0;
  if (freeOnly && !tickets) return { error: 'Нет бесплатных открытий' };
  if (!tickets && p.coins < HERO_CHEST_PRICE) return { error: 'Не хватает монет' };
  bindRng(p);
  const result = chestReward(p, rnd(), rnd());
  if (!result) return { error: 'Все герои достигли максимального ранга' };
  reason('heroChest',{tickets,misses:chestMisses(p),guaranteed:chestMisses(p)>=29,result});if (tickets) p.heroTickets = tickets - 1;
  else p.coins -= HERO_CHEST_PRICE;
  p.legendaryChestMisses = HEROES[result.id].gradeS ? 0 : Math.min(29, chestMisses(p) + 1);
  delete p.heroChestMisses;
  return { id: result.id, amount: addChestShards(p, result.id, result.amount) };
}

export function setInscription(p: Profile, id: string, ins: number): Err {
  reason('setInscription');
  const it = findItem(p, id); if (!it?.alt) return 'Нет второй надписи'; it.ins = ins; return null;
}
export function buyTrail(p: Profile, id: string): Err {
  reason('buyTrail');
  const s = skinOf(id);
  if (!skinOwned(p, id)) {
    if (!skinFeatOk(p, s)) return `🔒 ${s.feat!.goal} ${s.feat!.cur(p)}/${s.feat!.need}`;
    const e = pay(p, s.price); if (e) return e; p.cosmetics.push(id);
  }
  p.trail = id; return null;
}
export const GEAR_UPGRADES = Array.from({ length: 100 }, (_, i) => {
  const level = i + 1;
  return { xp: level * (level + 9), coins: 70 + 7 * i + Math.floor(i * i / 20) };
});
export type GearProgress = { xp: number; level: number };
const EMPTY_GEAR_PROGRESS: Readonly<GearProgress> = Object.freeze({ xp: 0, level: 0 });
const MAX_GEAR_XP = GEAR_UPGRADES[GEAR_UPGRADES.length - 1].xp;
const gearXpLimit = (level: number) => GEAR_UPGRADES[level]?.xp ?? MAX_GEAR_XP;
const gearInteger = (n: unknown, max: number) => typeof n === 'number' && Number.isFinite(n) ? Math.floor(Math.min(max, Math.max(0, n))) : 0;
export const gearProgress = (p: Profile, base: string): Readonly<GearProgress> => p.gearProgress?.[base] ?? EMPTY_GEAR_PROGRESS;

function migrateGearProgress(p: Profile) {
  const old = p.gearProgress;
  const legacy = new Map<string, number>();
  for (const item of p.items) {
    const previous = item as Item & { temper?: number; sharp?: number };
    if (p.gearProgressVersion === 2) continue;
    const level = Math.max(gearInteger(old?.[item.base]?.level, 5), gearInteger(previous.temper, 5));
    legacy.set(item.base, Math.max(legacy.get(item.base) ?? 0, level * 3 + gearInteger(previous.sharp, 10) * 2));
  }
  for (const items of [p.items, p.run?.total?.items, p.run?.roll?.r.items, ...(p.run?.pending ?? []).map(({ roll }) => roll.r.items)]) {
    for (const item of items ?? []) {
      const oldItem = item as Item & { temper?: number; sharp?: number; dust?: number };
      delete oldItem.temper; delete oldItem.sharp; delete oldItem.dust;
    }
  }
  const clean: Record<string, GearProgress> = {};
  for (const { id } of BASES) {
    const level = Math.max(legacy.get(id) ?? 0, p.gearProgressVersion === 2 ? gearInteger(old?.[id]?.level, 100) : gearInteger(old?.[id]?.level, 5) * 3);
    const xp = Math.max(gearInteger(old?.[id]?.xp, Math.min(p.gearProgressVersion === 2 ? MAX_GEAR_XP : 900, gearXpLimit(level))), level ? GEAR_UPGRADES[level - 1].xp : 0);
    if (xp || level) clean[id] = { xp, level };
  }
  p.gearProgress = clean;
  p.gearProgressVersion = 2;
  if (p.run?.gearBases !== undefined) p.run.gearBases = Array.isArray(p.run.gearBases)
    ? [...new Set(p.run.gearBases.filter((base) => BASE_BY_ID.has(base)))].slice(0, EQUIP_SLOTS.length)
    : equippedGearBases(p);
}

export function equippedGearItems(p: Profile): Item[] {
  return EQUIP_SLOTS.map((slot) => findItem(p, p.equip[slot]))
    .filter((item): item is Item => !!item && BASE_BY_ID.has(item.base));
}

export function equippedGearBases(p: Profile): string[] {
  return [...new Set(equippedGearItems(p).map((item) => item.base))];
}
export function gearClearXp(depth: number, route: RunRoute) {
  const base = 4 + Math.min(3, Math.floor(Math.max(0, depth - 1) / 10));
  return Math.floor(base * ROUTE_REWARDS[route].equipment);
}
function readyGear(p: Profile) {
  return equippedGearBases(p).filter(base => {
    const { level, xp } = gearProgress(p, base);
    const cost = GEAR_UPGRADES[level];
    return cost && xp >= cost.xp && p.coins >= cost.coins;
  });
}
function awardGearXp(p: Profile, bases: string[], depth: number, route: RunRoute) {
  let gained = 0;
  const earned = gearClearXp(depth, route);
  for (const base of new Set(bases)) {
    if (!BASE_BY_ID.has(base)) continue;
    const old = gearProgress(p, base);
    const xp = Math.min(old.xp + earned, gearXpLimit(old.level));
    if (xp === old.xp) continue;
    gained += xp - old.xp;
    (p.gearProgress ??= {})[base] = { ...old, xp };
  }
  return gained;
}
export function upgradeGear(p: Profile, base: string): Err {
  reason('upgradeGear');
  if (!equippedGearItems(p).some((item) => item.base === base)) return 'Сначала надень предмет этого вида';
  const progress = gearProgress(p, base);
  const cost = GEAR_UPGRADES[progress.level];
  if (!cost) return 'Достигнут максимум';
  if (progress.xp < cost.xp) return 'Не хватает опыта экипировки';
  const error = pay(p, { coins: cost.coins });
  if (error) return error;
  (p.gearProgress ??= {})[base] = { xp: cost.xp, level: progress.level + 1 };
  return null;
}

const baseOrder = new Map(BASES.map(({ id }, index) => [id, index]));
export function compareGearByRarity(a: Item, b: Item): number {
  return itemQualityRank(b) - itemQualityRank(a) || baseOrder.get(a.base)! - baseOrder.get(b.base)!;
}

const canSpendFusionCopy = (item: Item) => !item.crafted;
const fusionKey = (item: Item) => JSON.stringify([item.base, item.q, item.named]);
const TITAN_STONE_COST: Record<number, number> = { 11: 10, 12: 20, 13: 50, 14: 100, 15: 200 };

export function fusionRule(item: Item) {
  const next = nextItemQuality(item);
  if (next === undefined) return null;
  const grade = ASCENDED_BY_ID.get(item.base)?.grade;
  if (grade === 'S') {
    const recipes: Record<number, [number, number, boolean, number]> = {
      6: [3, 2, false, 0], 4: [6, 2, false, 0], 7: [4, 1, true, 0], 8: [7, 1, false, 0],
      9: [7, 1, false, 0], 10: [7, 1, false, 0], 11: [7, 1, true, 15], 12: [7, 1, true, 30],
      13: [7, 1, true, 75], 14: [7, 1, true, 100], 15: [8, 1, true, 300],
    };
    const recipe = recipes[next];
    if (recipe) { const [q, count, same, stones] = recipe; return { next, q, count, same, stones }; }
  }
  if (grade === 'SS') {
    const q = [9, 10, 12, 14].includes(next) ? 7 : 8;
    return { next, q, count: 1, same: false, stones: ([1, 1, 2, 3, 4, 5, 5][next - 9] ?? 0) * 300 };
  }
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
  const grade = ASCENDED_BY_ID.get(item.base)?.grade;
  const copyGrade = ASCENDED_BY_ID.get(copy.base)?.grade;
  if (grade) {
    if (copy.named || copyGrade === 'SS' || copy.q !== rule.q || baseOf(copy.base).slot !== baseOf(item.base).slot) return false;
    if (grade === 'SS' || rule.next === 8) return copyGrade === 'S';
    return rule.same ? copy.base === item.base : rule.next === 4 ? !copyGrade || copy.base === item.base : !copyGrade;
  }
  if (copyGrade) return false;
  return weaponRank(copy.q) === weaponRank(rule.q) && (!rule.same || copy.base === item.base && !copy.named);
}

export function fusionCopies(p: Profile, item: Item): Item[] {
  const rule = fusionRule(item);
  return rule ? p.items.filter((copy) => !isEquipped(p, copy.id) && matchesFusionCopy(item, copy, rule)).sort((a, b) => Number(b.base === item.base) - Number(a.base === item.base)) : [];
}

/** Один проход по текущей сумке: ни цель, ни материал не используются дважды. */
function planFusion(bag: readonly Item[], stones: number, equip?: Profile['equip']) {
  const worn = new Set(Object.values(equip ?? {}));
  const steps: { item: Item; copies: Item[]; rule: FusionRule }[] = [];
  const sorted = [...bag].sort(compareGearByRarity);
  const byRank = new Map<number, Item[]>();
  for (const item of sorted) {
    if (worn.has(item.id) || !canSpendFusionCopy(item)) continue;
    const rank = weaponRank(item.q);
    const pool = byRank.get(rank) ?? [];
    pool.push(item); byRank.set(rank, pool);
  }
  const spent = new Set<string>();
  const targets = sorted.sort((a, b) => Number(worn.has(b.id)) - Number(worn.has(a.id)) || itemQualityRank(b) - itemQualityRank(a) || Number(canSpendFusionCopy(a)) - Number(canSpendFusionCopy(b)) || compareGearByRarity(a, b));
  for (const item of targets) {
    if (spent.has(item.id)) continue;
    const rule = fusionRule(item);
    if (!rule || stones < rule.stones || ASCENDED_BY_ID.has(item.base)) continue;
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

export function fusionRecipes(bag: readonly Item[], stones = 0, equip?: Profile['equip']) {
  const groups = new Map<string, { key: string; item: Item; count: number; copies: number; stones: number }>();
  for (const { item, rule } of planFusion(bag, stones, equip)) {
    const key = fusionKey(item);
    const group = groups.get(key) ?? { key, item, count: 0, copies: 0, stones: 0 };
    group.count++; group.copies += rule.count; group.stones += rule.stones;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => compareGearByRarity(a.item, b.item));
}

export function fuseItem(p: Profile, id: string, copyIds: readonly string[]): { error: string } | { item: Item } {
  reason('fuseItem');
  const item = findItem(p, id);
  if (!item) return { error: 'Предмет не найден' };
  const rule = fusionRule(item);
  if (!rule) return { error: 'Уже максимальная редкость' };
  if (p.specialStones < rule.stones) return { error: `Нужно специальных камней: ${rule.stones}` };
  const copies = new Set(copyIds);
  const eligible = new Set(fusionCopies(p, item).map((copy) => copy.id));
  if (ASCENDED_BY_ID.get(item.base)?.grade === 'S' && rule.next === 4 && !p.items.some((copy) => copies.has(copy.id) && copy.base === item.base)) return { error: 'Нужна одна копия точно этой S-вещи' };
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
export function limitNotes(a: HeroStats, b: HeroStats) {
  const notes: string[] = [];
  const pct = (n: number) => (100 * n).toLocaleString('ru-RU', {maximumFractionDigits: 3});
  function compare(label: string, from: number, to: number, cap: number) {
    const gain = to - from;
    if (gain < .000001) return;
    const net = Math.max(0, Math.min(cap, to) - Math.max(0, from));
    notes.push(label + ': +' + pct(net) + ' п. п.' + (net + .000001 < gain ? ' из ' + pct(gain) + ' (предел ' + pct(cap) + '%)' : ''));
  }
  const heart = (s: HeroStats) => .5 * (1 + (s.gear?.heart ?? 0) + relicFraction(s.relic, 'heartDrop'));
  compare('Шанс сердца', heart(a), heart(b), .7);
  const moving = (s:HeroStats) => dodgeValue((s.rawDodge ?? s.dodge ?? 0) + (s.gear?.movingDodge ?? 0));
  compare('Уворот в движении',moving(a),moving(b),.35);
  compare('Базовый крит', a.rawCrit ?? a.crit, b.rawCrit ?? b.crit, .3);
  for (const [key,label] of [['projectile','Снаряды'], ['contact','Контакт']] as const) {
    const defense = (s: HeroStats) => (s.gear?.guard ?? 0) + (s.gear?.[key] ?? 0);
    compare(label + ' · защита вещей', guardValue(defense(a)), guardValue(defense(b)), .45);
    const resist = (s: HeroStats) => relicFraction(s.relic,'guard') + relicFraction(s.relic,key);
    compare(label + ' · защита реликвий', resist(a), resist(b), .16);
  }
  return notes;
}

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
  if (item.base === 'invincible_bracelet') effects.push(...braceletUpgrades.filter(([r]) => r > weaponRank(item.q) && r <= weaponRank(next)).map(([, text]) => text));
  effects.push(...(base.effects ?? []).filter(([tier]) => weaponRank(tier) > weaponRank(item.q) && weaponRank(tier) <= weaponRank(next)).map(gearEffectText));
  if (item.q < 3 && next >= 3) effects.push(...(base.traits ?? []).filter((trait) => trait.startsWith('С эпического:')));
  const inscription = next === 5 && item.named && !item.alt ? NAMED_FX[item.named]?.[1] : undefined;
  if (inscription) effects.push(`Вторая надпись «${inscription[1]}»: ${inscription[2]}`);
  if (item.alt && item.ins && next === 5 && item.named) {
    const names = NAMED_FX[item.named];
    if (names?.[item.ins]) effects.push(`Активная надпись: «${names[item.ins][1]}» → «${names[0][1]}»`);
  }
  const equipSlot = gearSlotFor(p, item);
  const stats = (value: Item) => heroStats({ ...p, items: [value, ...p.items.filter(({ id }) => id !== item.id)], equip: { ...p.equip, [equipSlot]: item.id } });
  const before = stats(item), after = stats(upgraded);
  return { before, after, effects: [...effects, ...limitNotes(before, after)], randomCount, pool };
}

function upgradeFusionItem(p: Profile, item: Item) {
  bindRng(p);
  item.isNew = true;
  item.q = nextItemQuality(item)!;
  item.props = rollProps(baseOf(item.base).slot, fusionPropertyTarget(item.q), item.props);
  if (item.q === 5 && item.named) { item.alt = true; item.ins = 0; }
}

export function fuseAllItems(p: Profile): number {
  const steps = planFusion(p.items, p.specialStones, p.equip);
  const spent = new Set(steps.flatMap(({ copies }) => copies.map(({ id }) => id)));
  for (const { item, rule } of steps) {
    p.specialStones -= rule.stones;
    upgradeFusionItem(p, item);
  }
  if (steps.length) p.items = p.items.filter(({ id }) => !spent.has(id));
  return steps.length;
}
