import type { Profile } from './model';

export const HERO_IDS = ['marksman', 'warden', 'scout', 'huntress'] as const;
export type HeroId = typeof HERO_IDS[number];
export type HeroSpec = 'power' | 'tempo';
export interface HeroBuild { id: HeroId; rank: number; spec: HeroSpec | null }
export interface HeroRecord extends HeroBuild { xp: number; shards: number; open: boolean }
export interface HeroArchive { focus: HeroId; entries: Partial<Record<HeroId, HeroRecord>> }
export interface HeroProgress { xp: number; spec: HeroSpec | null }

const RANK_XP = [0, 12, 36, 80, 150, 245] as const;
const RANK_SHARDS = [4, 9, 16, 26, 40] as const;
const OLD_XP = [0, 4, 12, 24] as const;
export const MAX_HERO_RANK = RANK_XP.length;
export const SPEC_RANK = 3;
const MAX_HERO_XP = RANK_XP[MAX_HERO_RANK - 1];
const SHARD_CAP = 9999;
export const STARTER: HeroBuild = { id: 'marksman', rank: 1, spec: null };

export const RARITIES = {
  common: { label: 'Обычный', color: '#d5c7ac', rune: 'I' },
  rare: { label: 'Редкий', color: '#98c9e7', rune: 'II' },
  epic: { label: 'Эпический', color: '#d5ade6', rune: 'III' },
  legendary: { label: 'Легендарный', color: '#f4be68', rune: 'IV' },
};
type RosterEntry = {
  name: string; short: string; role: string; sigil: string; color: string; skill: string;
  rarity: keyof typeof RARITIES; cost: number; specs: [string, string];
};
export const HEROES: Record<HeroId, RosterEntry> = {
  marksman: { name: 'Маячный стрелок', short: 'Стрелок', role: 'Стабильный урон', sigil: '✦', color: '#f2b544', skill: 'Маячная вспышка', rarity: 'common', cost: 0, specs: ['Яркое пламя', 'Быстрый фитиль'] },
  warden: { name: 'Соляной дозорный', short: 'Дозорный', role: 'Выживание', sigil: '⬡', color: '#a8d7fb', skill: 'Соляной заслон', rarity: 'rare', cost: 12, specs: ['Крепкая соль', 'Новая кладка'] },
  scout: { name: 'Следопыт корней', short: 'Следопыт', role: 'Урон после перебежек', sigil: '❧', color: '#b6dc93', skill: 'Корневой импульс', rarity: 'epic', cost: 28, specs: ['Глубокий корень', 'Лёгкий шаг'] },
  huntress: { name: 'Звонкая охотница', short: 'Охотница', role: 'Дуэль с боссом', sigil: '◎', color: '#f0b58b', skill: 'Точный раскол', rarity: 'legendary', cost: 54, specs: ['Глубокий раскол', 'Быстрая пристрелка'] },
};

export const HERO_BASE = {
  marksman: { hp: 0, armor: 0, damage: 1, rate: 1, move: 1, text: 'Базовые характеристики. Не требует особого стиля игры.' },
  warden: { hp: 20, armor: 2, damage: 1.04, rate: 1, move: 1, text: '+20 здоровья · +2 защиты · +4% к атаке' },
  scout: { hp: 8, armor: 0, damage: 1.06, rate: 1.08, move: 1.08, text: '+8 здоровья · +6% к атаке · +8% к скорострельности и бегу' },
  huntress: { hp: 12, armor: 0, damage: 1.14, rate: 1.06, move: 1, text: '+12 здоровья · +14% к атаке · +6% к скорострельности' },
} as const;

const isId = (x: unknown): x is HeroId => HERO_IDS.some((id) => id === x);
const cleanSpec = (x: unknown): HeroSpec | null => x === 'power' || x === 'tempo' ? x : null;
const int = (x: unknown, min: number, max: number) => typeof x === 'number' && Number.isFinite(x) ? Math.max(min, Math.min(max, Math.floor(x))) : min;
const blank = (id: HeroId): HeroRecord => ({ id, open: id === STARTER.id, rank: 1, xp: 0, shards: 0, spec: null });
const archive = (p: Profile): HeroArchive => (p.heroArchive ??= { focus: 'warden', entries: {} });
export const heroFocus = (p: Profile): HeroId => p.heroArchive?.focus ?? 'warden';
export const heroProgress = (p: Profile, id: HeroId): HeroRecord => p.heroArchive?.entries[id] ?? blank(id);
export const heroOpen = (p: Profile, id: HeroId) => heroProgress(p, id).open;
export const rankGoal = (rank: number) => RANK_XP[rank] ?? MAX_HERO_XP;
export const rankShardCost = (rank: number) => RANK_SHARDS[rank - 1] ?? 0;
export const heroArt = (id: HeroId) => `./assets/spr/${id}.svg`;

export function heroBuild(p: Profile, id: HeroId): HeroBuild {
  const { rank, spec } = heroProgress(p, id);
  return { id, rank, spec };
}
export function readHeroBuild(build: HeroBuild | undefined): HeroBuild {
  if (!isId(build?.id)) return { ...STARTER };
  const rank = int(build.rank, 1, MAX_HERO_RANK);
  return { id: build.id, rank, spec: rank >= SPEC_RANK ? cleanSpec(build.spec) : null };
}
export function migrateHeroes(p: Profile) {
  const previous = p.heroArchive;
  const oldFloors = [1, 2, 4, 6];
  const entries: HeroArchive['entries'] = {};
  for (const [index, id] of HERO_IDS.entries()) {
    const source = previous?.entries?.[id];
    const record = blank(id);
    if (previous) {
      record.open ||= source?.open === true;
      record.shards = int(source?.shards, 0, SHARD_CAP);
      if (record.open) {
        record.rank = int(source?.rank, 1, MAX_HERO_RANK);
        record.xp = Math.max(RANK_XP[record.rank - 1], int(source?.xp, 0, MAX_HERO_XP));
        record.spec = record.rank >= SPEC_RANK ? cleanSpec(source?.spec) : null;
      }
    } else if (p.maxHorizon >= oldFloors[index]) {
      const legacy = p.heroMastery?.[id];
      const xp = int(legacy?.xp, 0, OLD_XP[OLD_XP.length - 1]);
      const rank = OLD_XP.filter((threshold) => xp >= threshold).length;
      const start = OLD_XP[rank - 1];
      const share = rank < OLD_XP.length ? (xp - start) / (OLD_XP[rank] - start) : 0;
      record.open = true;
      record.rank = rank;
      record.xp = RANK_XP[rank - 1] + Math.floor(share * (rankGoal(rank) - RANK_XP[rank - 1]));
      record.spec = rank >= SPEC_RANK ? cleanSpec(legacy?.spec) : null;
    }
    entries[id] = record;
  }
  const firstLocked = HERO_IDS.find((id) => !entries[id]?.open) ?? STARTER.id;
  p.heroArchive = { focus: isId(previous?.focus) ? previous.focus : firstLocked, entries };
  delete p.heroMastery;
  p.activeHero = isId(p.activeHero) && heroOpen(p, p.activeHero) ? p.activeHero : STARTER.id;
  if (p.run) {
    const build = readHeroBuild(p.run.hero);
    p.run.hero = heroOpen(p, build.id) ? build : { ...STARTER };
    p.run.heroFocus = isId(p.run.heroFocus) ? p.run.heroFocus : p.heroArchive.focus;
  }
}

export function setHeroFocus(p: Profile, id: HeroId) { archive(p).focus = id; return null; }
export function unlockHero(p: Profile, id: HeroId) {
  const record = heroProgress(p, id);
  if (record.open) return 'Герой уже открыт.';
  const cost = HEROES[id].cost;
  if (record.shards < cost) return `Не хватает осколков: ${cost - record.shards}.`;
  archive(p).entries[id] = { ...record, open: true, shards: record.shards - cost };
  return null;
}
export function rankUpHero(p: Profile, id: HeroId) {
  const record = heroProgress(p, id);
  if (!record.open) return 'Сначала открой героя.';
  if (record.rank >= MAX_HERO_RANK) return 'Достигнут максимальный ранг.';
  if (record.xp < rankGoal(record.rank)) return 'Не хватает мастерства.';
  const cost = rankShardCost(record.rank);
  if (record.shards < cost) return 'Не хватает осколков.';
  archive(p).entries[id] = { ...record, rank: record.rank + 1, shards: record.shards - cost };
  return null;
}
export function equipHero(p: Profile, id: HeroId) {
  if (!heroOpen(p, id)) return 'Сначала собери осколки и открой героя.';
  p.activeHero = id;
  return null;
}
export function specializeHero(p: Profile, id: HeroId, spec: HeroSpec) {
  const current = heroProgress(p, id);
  if (!current.open || current.rank < SPEC_RANK) return 'Нужен ранг 3.';
  archive(p).entries[id] = { ...current, spec };
  return null;
}
export type EncounterKind = 'fight' | 'elite' | 'boss';
export function awardHeroMastery(p: Profile, id: HeroId, kind: EncounterKind, depth: number) {
  const record = heroProgress(p, id);
  const cap = rankGoal(record.rank);
  if (!record.open || record.rank >= MAX_HERO_RANK || record.xp >= cap) return 0;
  const gain = depth >= 7 ? { fight: 1, elite: 3, boss: 6 }[kind] : { fight: 1, elite: 2, boss: 4 }[kind];
  const xp = Math.min(cap, record.xp + gain);
  archive(p).entries[id] = { ...record, xp };
  return xp - record.xp;
}
export const HERO_CHEST_PRICE = 350;
export const LEGENDARY_GUARANTEE = 15;
export const HERO_CHEST_ODDS = {
  marksman: { chance: 38, min: 2, weights: [50, 28, 15, 7] },
  warden: { chance: 29, min: 2, weights: [42, 26, 16, 10, 6] },
  scout: { chance: 21, min: 2, weights: [38, 24, 16, 11, 7, 4] },
  huntress: { chance: 12, min: 3, weights: [42, 26, 16, 10, 6] },
} as const;
export function chestMisses(p: Profile) {
  // Переносим уже накопленную серию легендарного героя без потери прогресса.
  return int(p.legendaryChestMisses ?? p.heroChestMisses?.huntress, 0, LEGENDARY_GUARANTEE - 1);
}
function weightedIndex(weights: readonly number[], roll: number) {
  let bound = 0;
  const index = weights.findIndex((weight) => roll < (bound += weight) / 100);
  return index < 0 ? weights.length - 1 : index;
}
export function chestReward(misses: number, heroRoll: number, quantityRoll: number) {
  const id = misses >= LEGENDARY_GUARANTEE - 1 ? 'huntress' : HERO_IDS[weightedIndex(HERO_IDS.map((key) => HERO_CHEST_ODDS[key].chance), heroRoll)];
  const { min, weights } = HERO_CHEST_ODDS[id];
  return { id, amount: min + weightedIndex(weights, quantityRoll) };
}
export function addChestShards(p: Profile, id: HeroId, amount: number) {
  const record = heroProgress(p, id);
  const shards = Math.min(SHARD_CAP, record.shards + amount);
  archive(p).entries[id] = { ...record, shards };
  return shards - record.shards;
}

export const heroPortrait = (id: HeroId, thumbnail = false) => `./assets/spr/${id}-${thumbnail ? 'thumb' : 'portrait'}.webp`;

export function heroTuning({ id, rank, spec }: HeroBuild) {
  const power = spec === 'power'; const tempo = spec === 'tempo';
  const r = rank - 1;
  switch (id) {
    case 'marksman': return { threshold: tempo ? 4 : 5, power: 36 + r * 5 + (power ? 16 : 0) };
    case 'warden': return { threshold: tempo ? 4 : 6, power: 50 + r * 4 + (power ? 12 : 0) };
    case 'scout': return { threshold: tempo ? 2 : 3, power: 78 + r * 10 + (power ? 28 : 0) };
    case 'huntress': return { threshold: tempo ? 2 : 3, power: 100 + r * 12 + (power ? 30 : 0) };
  }
}
export function heroEffect(build: HeroBuild) {
  const { threshold, power } = heroTuning(build);
  switch (build.id) {
    case 'marksman': return `Каждый ${threshold}-й залп: главная стрела наносит +${power}% урона.`;
    case 'warden': return `Снижает урон от попадания на ${power}% до щита, не чаще раза в ${threshold} с.`;
    case 'scout': return `Пройди ${threshold} кл.: главная стрела следующего залпа наносит +${power}% урона.`;
    case 'huntress': return `Каждое ${threshold}-е попадание главной стрелой по той же цели наносит +${power}% урона. Смена цели сбрасывает серию.`;
  }
}

/** Состояние способности живёт только в текущей комнате. */
export class HeroAbility {
  private count = 0;
  private target = -1;
  private flash = 0;
  private readonly tuning;

  constructor(readonly build: HeroBuild) { this.tuning = heroTuning(build); }
  reset() { this.count = this.flash = 0; this.target = -1; }
  tick(dt: number) {
    if (this.build.id === 'warden') this.count = Math.max(0, this.count - dt);
    this.flash = Math.max(0, this.flash - dt);
  }
  get meter() {
    const { id } = this.build;
    const { threshold } = this.tuning;
    return {
      charge: id === 'warden' ? 1 - this.count / threshold : Math.min(1, this.count / (id === 'scout' ? threshold : threshold - 1)),
      active: this.flash > 0,
    };
  }
  walk(distance: number) {
    if (this.build.id === 'scout') this.count = Math.min(this.tuning.threshold, this.count + distance);
  }
  volley() {
    if (this.build.id === 'marksman' && ++this.count >= this.tuning.threshold) return this.use();
    if (this.build.id === 'scout' && this.count >= this.tuning.threshold) return this.use();
    return 0;
  }
  hit(target: number) {
    if (this.build.id !== 'huntress') return 0;
    if (this.target !== target) { this.target = target; this.count = 0; }
    return ++this.count >= this.tuning.threshold ? this.use() : 0;
  }
  defend() {
    if (this.build.id !== 'warden' || this.count > 0) return 0;
    const power = this.use();
    this.count = this.tuning.threshold;
    return power;
  }
  private use() { this.count = 0; this.flash = 0.55; return this.tuning.power; }
}
