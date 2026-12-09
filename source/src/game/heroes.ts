import type { Profile } from './model';

export const HERO_IDS = ['marksman', 'warden', 'scout', 'huntress'] as const;
export type HeroId = typeof HERO_IDS[number];
export type HeroSpec = 'power' | 'tempo';
export interface HeroBuild { id: HeroId; rank: number; spec: HeroSpec | null }
export interface HeroProgress { xp: number; spec: HeroSpec | null }

const RANK_XP = [0, 4, 12, 24] as const;
export const MAX_HERO_RANK = RANK_XP.length;
export const SPEC_RANK = 3;
export const MAX_HERO_XP = RANK_XP[RANK_XP.length - 1];
export const STARTER: HeroBuild = { id: 'marksman', rank: 1, spec: null };

type RosterEntry = {
  name: string; role: string; sigil: string; color: string; skill: string;
  specs: [string, string]; goal?: { label: string; need: number; current: (p: Profile) => number };
};
export const HEROES: Record<HeroId, RosterEntry> = {
  marksman: { name: 'Маячный стрелок', role: 'Ровный урон', sigil: '✦', color: '#f2b544', skill: 'Маячная вспышка', specs: ['Яркое пламя', 'Быстрый фитиль'] },
  warden: { name: 'Соляной дозорный', role: 'Защита от ошибок', sigil: '⬡', color: '#a8d7fb', skill: 'Соляной заслон', specs: ['Крепкая соль', 'Новая кладка'], goal: { label: 'Разблокируй этаж 2', need: 2, current: (p) => p.maxHorizon } },
  scout: { name: 'Следопыт корней', role: 'Перебежки', sigil: '❧', color: '#a5d6a0', skill: 'Корневой импульс', specs: ['Глубокий корень', 'Лёгкий шаг'], goal: { label: 'Разблокируй этаж 4', need: 4, current: (p) => p.maxHorizon } },
  huntress: { name: 'Звонкая охотница', role: 'Фокус на одной цели', sigil: '◎', color: '#ddbcf3', skill: 'Точный раскол', specs: ['Глубокий раскол', 'Быстрая пристрелка'], goal: { label: 'Разблокируй этаж 6', need: 6, current: (p) => p.maxHorizon } },
};

const isId = (x: unknown): x is HeroId => HERO_IDS.some((id) => id === x);
const cleanSpec = (x: unknown): HeroSpec | null => x === 'power' || x === 'tempo' ? x : null;
const int = (x: unknown, min: number, max: number) => typeof x === 'number' && Number.isFinite(x) ? Math.max(min, Math.min(max, Math.floor(x))) : min;
export const heroRank = (xp: number) => RANK_XP.filter((threshold) => xp >= threshold).length || 1;
export const rankGoal = (rank: number) => RANK_XP[rank] ?? MAX_HERO_XP;
export const heroOpen = (p: Profile, id: HeroId) => {
  const goal = HEROES[id].goal;
  return !goal || goal.current(p) >= goal.need;
};
export function heroProgress(p: Profile, id: HeroId): HeroProgress {
  const saved = p.heroMastery?.[id];
  const xp = int(saved?.xp, 0, MAX_HERO_XP);
  return { xp, spec: heroRank(xp) >= SPEC_RANK ? cleanSpec(saved?.spec) : null };
}
export function heroBuild(p: Profile, id: HeroId): HeroBuild {
  const { xp, spec } = heroProgress(p, id);
  return { id, rank: heroRank(xp), spec };
}
export function readHeroBuild(build: HeroBuild | undefined): HeroBuild {
  if (!isId(build?.id)) return { ...STARTER };
  const rank = int(build.rank, 1, MAX_HERO_RANK);
  return { id: build.id, rank, spec: rank >= SPEC_RANK ? cleanSpec(build.spec) : null };
}
export function migrateHeroes(p: Profile) {
  p.activeHero = isId(p.activeHero) && heroOpen(p, p.activeHero) ? p.activeHero : STARTER.id;
  p.heroMastery = Object.fromEntries(HERO_IDS.filter((id) => heroOpen(p, id)).map((id) => [id, heroProgress(p, id)]));
  if (p.run) {
    const build = readHeroBuild(p.run.hero);
    p.run.hero = heroOpen(p, build.id) ? build : { ...STARTER };
  }
}
export function equipHero(p: Profile, id: HeroId) {
  if (!heroOpen(p, id)) return 'Сначала выполни условие открытия.';
  p.activeHero = id;
  return null;
}
export function specializeHero(p: Profile, id: HeroId, spec: HeroSpec) {
  const current = heroProgress(p, id);
  if (!heroOpen(p, id) || heroRank(current.xp) < SPEC_RANK) return 'Нужен ранг 3.';
  p.heroMastery[id] = { ...current, spec };
  return null;
}
export function awardHeroMastery(p: Profile, id: HeroId, kind: 'fight' | 'elite' | 'boss' | 'rest') {
  const { xp, spec } = heroProgress(p, id);
  const next = Math.min(MAX_HERO_XP, xp + ({ rest: 0, fight: 1, elite: 2, boss: 3 }[kind]));
  p.heroMastery[id] = { xp: next, spec };
  return { gain: next - xp, rank: heroRank(next), rankedUp: heroRank(next) > heroRank(xp) };
}

export function heroTuning({ id, rank, spec }: HeroBuild) {
  const power = spec === 'power'; const tempo = spec === 'tempo';
  const r = rank - 1;
  switch (id) {
    case 'marksman': return { threshold: tempo ? 3 : 4, power: 45 + r * 10 + (power ? 25 : 0) };
    case 'warden': return { threshold: tempo ? 5 : 7, power: 35 + r * 6 + (power ? 18 : 0) };
    case 'scout': return { threshold: tempo ? 2 : 3, power: 60 + r * 12 + (power ? 30 : 0) };
    case 'huntress': return { threshold: tempo ? 2 : 3, power: 55 + r * 10 + (power ? 25 : 0) };
  }
}
export function heroEffect(build: HeroBuild) {
  const { threshold, power } = heroTuning(build);
  switch (build.id) {
    case 'marksman': return `Каждый ${threshold}-й залп: главная стрела наносит +${power}% урона.`;
    case 'warden': return `При попадании по тебе: входящий урон −${power}% до щита, не чаще раза в ${threshold} с.`;
    case 'scout': return `Пройди ${threshold} кл.: главная стрела следующего залпа наносит +${power}% урона.`;
    case 'huntress': return `Каждое ${threshold}-е попадание главной стрелой подряд по той же цели: +${power}% урона. Попадание по другой цели начинает новую серию.`;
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
