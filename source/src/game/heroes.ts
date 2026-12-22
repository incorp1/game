import {reason} from './operation';
import { HERO_CATALOG } from './hero-catalog';
import type { Profile } from './model';
import { weaponOf } from './weapons';

export type HeroId = typeof HERO_CATALOG[number][0];
export const HERO_IDS: HeroId[] = HERO_CATALOG.map(([id]) => id);
type LegacyHeroId = 'marksman' | 'warden' | 'scout' | 'huntress';
const LEGACY: Record<LegacyHeroId, HeroId> = { marksman: 'atreus', warden: 'gugu', scout: 'iris', huntress: 'melinda' };
const remap = (id: unknown) => typeof id === 'string' ? LEGACY[id as LegacyHeroId] ?? id : id;
export type HeroSpec = 'power' | 'tempo';
export interface HeroBuild { id: HeroId; rank: number; level?: number; sun?: number; courage?: number; spec: HeroSpec | null }
export interface HeroRecord extends HeroBuild { xp: number; shards: number; open: boolean }
export interface HeroArchive { entries: Partial<Record<HeroId, HeroRecord>> }
export interface HeroProgress { xp: number; spec: HeroSpec | null }

const RANK_XP = [0, 12, 36, 80, 150, 245, 550, 1100, 2300] as const;
const RANK_SHARDS = [10, 20, 40, 80, 150, 250, 400, 600] as const;
export const MAX_HERO_RANK = RANK_XP.length;
export const SPEC_RANK = 3;
const ASCENSION_MAX = { sun: 4, courage: 10 } as const;
export const ascensionRank = (kind: keyof typeof ASCENSION_MAX, step = 1) =>
  kind === 'sun' ? MAX_HERO_RANK : Math.min(MAX_HERO_RANK, SPEC_RANK + Math.floor((step - 1) / 2));
export function maxHeroBuild(id: HeroId): HeroBuild {
  return { id, level: HERO_MAX_LEVEL, rank: MAX_HERO_RANK, ...ASCENSION_MAX, spec: null };
}
const MAX_HERO_XP = RANK_XP[MAX_HERO_RANK - 1];
const SHARD_CAP = 9999;
export const STARTER: HeroBuild = { id: 'atreus', rank: 1, level: 1, spec: null };

export const RARITIES = {
  common: { label: 'Обычный', color: '#d5c7ac', rune: 'I' },
  rare: { label: 'Редкий', color: '#98c9e7', rune: 'II' },
  epic: { label: 'Эпический', color: '#d5ade6', rune: 'III' },
  legendary: { label: 'Легендарный', color: '#f4be68', rune: 'IV' },
};
type RosterEntry = {
  name: string; short: string; role: string; sigil: string; color: string; skill: string;
  rarity: keyof typeof RARITIES; cost: number; specs: [string, string]; atk: number; hp: number; atkGain: number; hpGain: number; kind: string; gradeS: boolean;
};
export const HEROES = Object.fromEntries(HERO_CATALOG.map(([id, name, kind, skill, rarity, cost, atk, hp, atkGain, hpGain, , gradeS]) => [id, {
  name, short: name, kind, skill, rarity, cost, atk, hp, atkGain, hpGain, gradeS,
  role: ['ward','revive','bubble','bulwark','evade'].includes(kind) ? 'Защита' : ['vine','frost','ice','charm','dance'].includes(kind) ? 'Контроль' : 'Атака',
  sigil: gradeS ? '✵' : '✦', color: RARITIES[rarity].color, specs: ['Мощь', 'Темп'],
}])) as Record<HeroId, RosterEntry>;

export function heroBase(build: HeroBuild) {
  const d = HEROES[build.id], level = build.level ?? 1;
  const tier = d.gradeS ? 4 : {common:0, rare:1, epic:2, legendary:3}[d.rarity];
  // Ограничиваем разброс внутри ступени, оставляя разницу между классами.
  const attack = [150,145,170,205,370][tier], health = [600,575,650,900,1250][tier];
  const gain = [9,11,13,17,28][tier];
  const growth = (level - 1) * (.0014 + tier*.00012 + (d.atkGain-gain)*.000025);
  return {
    hp: Math.round(tier*5 + (d.hp-health)*.018 + (level-1)*(.075+d.hpGain*.0008)),
    armor: (build.courage ?? 0)*.7,
    damage: 1 + [0,.045,.105,.145,.21][tier] + (d.atk-attack)/1600 + growth + (build.rank-1)*.012 + (build.sun ?? 0)*.025 + (build.spec === 'power' ? .05 : 0),
    rate: build.spec === 'tempo' && !usesCadence(d.kind) ? 1.055 : 1,
    move: build.id === 'iris' ? 1.08 : 1,
  };
}
export const HERO_MAX_LEVEL = 160;
export const heroLevelPrice = (level: number) => 20 + Math.floor(level * level / 12);
export const heroLevelFloor = (level: number) => Math.min(99, 1 + Math.floor((level - 1) / 2));
export function levelUpHero(p: Profile, id: HeroId) {
  reason('levelUpHero',{id});
  const hero = heroProgress(p, id), level = hero.level ?? 1, price = heroLevelPrice(level);
  if (!hero.open || level >= HERO_MAX_LEVEL || p.maxHorizon < heroLevelFloor(level + 1) || p.coins < price) return 'Не выполнены условия повышения уровня.';
  p.coins -= price;
  archive(p).entries[id] = { ...hero, level: level + 1 };
  return null;
}

const isId = (x: unknown): x is HeroId => HERO_IDS.some((id) => id === x);
const cleanSpec = (x: unknown): HeroSpec | null => x === 'power' || x === 'tempo' ? x : null;
const int = (x: unknown, min: number, max: number) => typeof x === 'number' && Number.isFinite(x) ? Math.max(min, Math.min(max, Math.floor(x))) : min;
const blank = (id: HeroId): HeroRecord => ({ id, open: id === STARTER.id, level: 1, rank: 1, xp: 0, shards: 0, spec: null });
const archive = (p: Profile): HeroArchive => (p.heroArchive ??= { entries: {} });
export const heroProgress = (p: Profile, id: HeroId): HeroRecord => p.heroArchive?.entries[id] ?? blank(id);
export const heroOpen = (p: Profile, id: HeroId) => heroProgress(p, id).open;
export { collectionStats, rewardsFor } from './hero-rewards';
export const rankGoal = (rank: number) => RANK_XP[rank] ?? MAX_HERO_XP;
export const rankShardCost = (rank: number, id?: HeroId) => (id && HEROES[id].gradeS ? [20, 30, 50, 80, 120, 180, 260, 400][rank - 1] : RANK_SHARDS[rank - 1]) ?? 0;
export const heroArt = (id: HeroId) => `./assets/spr/hero-${id}.webp`;
export function heroBattleSprite(id: HeroId, weapon?: string) {
  const variant = id === 'atreus' && weapon && weapon !== 'bow' && weaponOf(weapon) ? `-${weapon}` : '';
  return `./assets/spr/iso-hero-${id}${variant}.webp`;
}

export function heroBuild(p: Profile, id: HeroId): HeroBuild {
  const { rank, spec, level, sun, courage } = heroProgress(p, id);
  return { id, rank, spec, level, ...(sun ? { sun } : {}), ...(courage ? { courage } : {}) };
}
export function readHeroBuild(build: HeroBuild | undefined): HeroBuild {
  const id = remap(build?.id);
  if (!build || !isId(id)) return { ...STARTER };
  const rank = int(build.rank, 1, MAX_HERO_RANK);
  return { id, rank, level: int(build.level, 1, HERO_MAX_LEVEL), ...(build.sun ? { sun: int(build.sun, 0, 4) } : {}), ...(build.courage ? { courage: int(build.courage, 0, 10) } : {}), spec: rank >= SPEC_RANK ? cleanSpec(build.spec) : null };
}
export function migrateHeroes(p: Profile) {
  const previous = p.heroArchive;
  const entries: HeroArchive['entries'] = {};
  const oldEntries = previous?.entries as Record<string, HeroRecord> | undefined;
  for (const id of HERO_IDS) {
    const legacy = (Object.keys(LEGACY) as LegacyHeroId[]).find((key) => LEGACY[key] === id);
    const older = legacy ? (p.heroMastery as Record<string, HeroProgress> | undefined)?.[legacy] : undefined;
    const olderRank = older ? [0,4,12,24].filter((n) => older.xp >= n).length : 1;
    const source = oldEntries?.[id] ?? (legacy ? oldEntries?.[legacy] : undefined) ?? (older ? { id, shards:0, open:true, rank:olderRank, xp:RANK_XP[olderRank - 1] ?? 0, spec:older.spec, level:1 } : undefined);
    const record = blank(id);
    record.open ||= source?.open === true || id === 'urasil' && p.maxHorizon >= 3;
    record.shards = int(source?.shards, 0, SHARD_CAP);
    if (record.open) {
      record.rank = int(source?.rank, 1, MAX_HERO_RANK);
      record.xp = Math.max(RANK_XP[record.rank - 1], int(source?.xp, 0, MAX_HERO_XP));
      record.level = int(source?.level, 1, HERO_MAX_LEVEL);
      if ('sun' in (source ?? {})) record.sun = int((source as HeroRecord).sun, 0, 4);
      if ('courage' in (source ?? {})) record.courage = int((source as HeroRecord).courage, 0, 10);
      record.spec = record.rank >= SPEC_RANK ? cleanSpec(source?.spec) : null;
    }
    entries[id] = record;
  }
  const active = remap(p.activeHero);
  p.heroArchive = { entries };
  delete p.heroMastery;
  p.activeHero = isId(active) && heroOpen(p, active) ? active : STARTER.id;
  if (p.run) {
    const build = readHeroBuild(p.run.hero);
    p.run.hero = heroOpen(p, build.id) ? build : { ...STARTER };
    delete p.run.heroFocus;
  }
}

export function unlockHero(p: Profile, id: HeroId) {
  reason('unlockHero',{id});
  const record = heroProgress(p, id);
  if (id === 'urasil' && p.maxHorizon < 3) return 'Пройди второй этаж на обычной сложности.';
  if (record.open) return 'Герой уже открыт.';
  const cost = HEROES[id].cost;
  if (record.shards < cost) return `Не хватает осколков: ${cost - record.shards}.`;
  archive(p).entries[id] = { ...record, open: true, shards: record.shards - cost };
  return null;
}
export function rankUpHero(p: Profile, id: HeroId) {
  reason('rankUpHero',{id});
  const record = heroProgress(p, id);
  if (!record.open) return 'Сначала открой героя.';
  if (record.rank >= MAX_HERO_RANK) return 'Достигнут максимальный ранг.';
  if (record.xp < rankGoal(record.rank)) return 'Не хватает мастерства.';
  const cost = rankShardCost(record.rank, id);
  if (record.shards < cost) return 'Не хватает осколков.';
  archive(p).entries[id] = { ...record, rank: record.rank + 1, shards: record.shards - cost };
  return null;
}
export function equipHero(p: Profile, id: HeroId) {
  reason('equipHero',{id});
  if (!heroOpen(p, id)) return 'Сначала собери осколки и открой героя.';
  p.activeHero = id;
  return null;
}
export function specializeHero(p: Profile, id: HeroId, spec: HeroSpec) {
  reason('specializeHero',{id});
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
export const LEGENDARY_GUARANTEE = 30;
export function chestMisses(p: Profile) { return int(p.legendaryChestMisses ?? p.heroChestMisses?.huntress, 0, LEGENDARY_GUARANTEE - 1); }
export const heroNeedsShards = (p: Profile, id: HeroId) => {
  const r = heroProgress(p, id);
  return r.shards < SHARD_CAP && (r.rank < MAX_HERO_RANK || (r.sun ?? 0) < 4 || (r.courage ?? 0) < 10);
};
export function ascensionRecipe(p: Profile, id: HeroId, kind: 'sun' | 'courage') {
  const r = heroProgress(p, id), step = (r[kind] ?? 0) + 1;
  return { step, max: ASCENSION_MAX[kind], rank: ascensionRank(kind, step), coins: step * (kind === 'sun' ? 2500 : 320), shards: step * (kind === 'sun' ? 40 : 5) };
}
export function ascendHero(p: Profile, id: HeroId, kind: 'sun' | 'courage') {
  reason('ascendHero',{id});
  const r = heroProgress(p, id), recipe = ascensionRecipe(p, id, kind);
  if (!r.open || recipe.step > recipe.max || r.rank < recipe.rank || r.shards < recipe.shards || p.coins < recipe.coins) return 'Не выполнены условия улучшения.';
  p.coins -= recipe.coins;
  archive(p).entries[id] = { ...r, [kind]: recipe.step, shards: r.shards - recipe.shards };
  return null;
}
export function chestPool(p: Profile) {
  const guaranteed = chestMisses(p) === LEGENDARY_GUARANTEE - 1;
  const eligible = HERO_CATALOG.filter(([id]) => heroNeedsShards(p, id));
  const special = eligible.filter((row) => row[11]);
  const rows = guaranteed && special.length ? special : eligible;
  const total = rows.reduce((sum, row) => sum + row[10], 0);
  return rows.map(([id, , , , rarity, , , , , , weight, gradeS]) => {
    const rank = heroProgress(p, id).rank;
    const min = gradeS ? 2 : 3;
    const max = min + (rarity === 'common' ? 4 : 3) + (rank >= 5 ? 2 : rank >= 3 ? 1 : 0);
    return { id, chance: 100 * weight / total, min, max };
  });
}
export function chestReward(p: Profile, heroRoll: number, quantityRoll: number) {
  const pool = chestPool(p);
  if (!pool.length) return null;
  let remaining = heroRoll * 100;
  const entry = pool.find((row) => (remaining -= row.chance) < 0) ?? pool[pool.length - 1];
  const count = entry.max - entry.min + 1;
  return { id: entry.id, amount: entry.min + Math.min(count - 1, Math.floor(quantityRoll ** 1.65 * count)) };
}
export function addChestShards(p: Profile, id: HeroId, amount: number) {
  const record = heroProgress(p, id);
  const shards = Math.min(SHARD_CAP, record.shards + amount);
  archive(p).entries[id] = { ...record, shards };
  return shards - record.shards;
}


export const heroPortrait = (id: HeroId, _thumbnail = false) => heroArt(id);
export const ELEMENT: Record<string, 'ember' | 'boltArrow' | 'frostArrow' | 'darkArrow' | 'holyArrow' | 'poisonArrow'> = {
  poison:'poisonArrow', fire:'ember', bolt:'boltArrow', holy:'holyArrow', frost:'frostArrow', shadow:'darkArrow', ice:'frostArrow', thunder:'boltArrow', meteor:'ember', storm:'boltArrow', charm:'darkArrow', flare:'holyArrow', vine:'poisonArrow', dance:'frostArrow', dragon:'ember',
};
const format = (n: number) => Number(n.toFixed(3)).toString().replace('.', ',');
export function levelPreview(build: HeroBuild) {
  const level = build.level ?? 1;
  if (level >= HERO_MAX_LEVEL) return 'Максимальный уровень';
  const next = heroBase({ ...build, level: level + 1 });
  const hp = next.hp - heroBase(build).hp;
  return `Атака → ×${format(next.damage)}${hp ? ` · Здоровье +${hp}` : ''}`;
}
const VOLLEY_SKILLS = ['cat', 'blade', 'focus'];
const EXTRA_SKILLS = ['barrage', 'clone'];
// Максимум целей и доля атаки. Соседние цели получают половину.
const PULSES: Record<string, [number, number]> = {
  ice:[2,.31], thunder:[3,.30], meteor:[3,.30], staff:[3,.68], dragon:[2,.42],
  storm:[3,.43], vine:[1,.23], charm:[1,.14], dance:[2,.42], holy:[1,.35], frost:[1,.32],
};
export const usesCadence = (kind: string) => VOLLEY_SKILLS.includes(kind) || EXTRA_SKILLS.includes(kind) || !!PULSES[kind];
export const heroAbilityCadence = (build: HeroBuild) => build.spec === 'tempo' ? 3 : 4;
export const heroAbilityStrength = (build: HeroBuild) => 1 + (build.rank-1)*.025 + (build.courage ?? 0)*.01;
export const heroAbilityScales = (id: HeroId) => !['ward','revive','bubble','elements','double'].includes(HEROES[id].kind);
export function heroSpecEffect(build: HeroBuild, spec: HeroSpec) {
  const kind = HEROES[build.id].kind;
  if (spec === 'power') return 'Атака +5 п. п. к множителю.';
  if (kind === 'cat' || kind === 'barrage') return 'Шанс срабатывания: 25% → 33,3%.';
  if (!usesCadence(kind)) return 'Темп стрельбы +5,5%.';
  return VOLLEY_SKILLS.includes(kind) || EXTRA_SKILLS.includes(kind) ? 'Каждый 3-й залп вместо 4-го.' : 'Каждое 3-е попадание вместо 4-го.';
}
const scaleByKind: Record<string,number> = {
  poison:1, fire:.61, bolt:.55, holy:.82, vine:.76, charm:.39, shadow:.53, elements:.64,
  ice:.8, thunder:.47, meteor:.51, storm:.56, dragon:.54, flare:.62, dance:.68,
};
const volleyBonus: Record<string,number> = {focus:39,cat:57,blade:21,strike:86};
const rageFactor = (build:HeroBuild) => (build.rank >= 4 ? .41 : .38)*heroAbilityStrength(build);
export function heroEffect(build: HeroBuild) {
  const n = heroAbilityCadence(build), strength = heroAbilityStrength(build), kind = HEROES[build.id].kind;
  const bonus = (value:number) => format(value*strength);
  const volley = Math.round(volleyBonus[kind]*strength);
  const chance = n === 3 ? '33,3%' : '25%';
  const effects: Record<string,string> = {
    focus: `Каждый ${n}-й залп: +${volley}% к основному удару.`,
    poison: `Яд: ${bonus(54)}% атаки за 4,5 с. Повторный удар обновляет яд, не складывает.`,
    fire: `Огонь: ${bonus(23.18)}% атаки за 1,5 с. Поджог обновляется, не складывается.`,
    bolt: `Молния: ${bonus(10.45)}% атаки цели и по ${bonus(12.65)}% двум соседям. Откат 0,9 с.`,
    rage: `За каждые 10% потерянного HP урон +${format(10*rageFactor(build))}%. Предел при потере 70% HP.`,
    cat: `Шанс ${chance}: кот добавляет ${volley}% к основному удару.`,
    vine: 'Яд и цепкие корни. Корни останавливают врага на 0,75 с.',
    charm: 'Метка взрывается через 1 с. Опутанная цель наносит на 15% меньше урона.',
    holy: 'Два луча света бьют в стороны. Основная цель получает отдельный удар.',
    frost: 'Заморозка на 1 с раз в 2 с. Боссов замедляет на 0,45 с.',
    clone: `Каждый ${n}-й залп: двойник выпускает стрелу с ${bonus(61)}% урона.`,
    elements: 'Попадание выбирает огонь, яд, лёд или молнию. Стихии могут действовать вместе.',
    shadow: `Каждые 4 с меняет форму. Свет: метки тьмы. Тень: урон +${bonus(13)}%, темп +7%, уворот +4 п. п.`,
    soul: `Первые 8 убийств лечат по 1% HP и дают по +${bonus(2)}% урона до конца комнаты. В начале комнаты уже +${bonus(6)}%.`,
    revive: 'Один раз за поход встаёт с 30% HP. Защита на 1 с и ещё по 0,25 с за убийство в комнате, до 4 с. Урон +7%.',
    dance: 'Танцор замораживает цель и задевает соседа. Танец сдерживает врагов на 0,75 с.',
    ice: 'Ледяная волна сдерживает врагов. Ниже 35% HP: темп +15%, уворот +5 п. п.',
    blade: `Потеря HP ускоряет стрельбу до +18%. Сила крита +15 п. п., меч и клинок +5% урона. Каждый ${n}-й залп +${volley}%.`,
    ward: 'Сова смягчает три удара на 45%. Заряды в начале боя, на 5-й и 10-й секундах. Урон +6%.',
    double: 'Шанс 1 из 3 на вторую стрелу с 38% урона. Бег +8%, уворот +3,5 п. п.',
    flare: `Каждое третье основное попадание по одной цели наносит на ${bonus(48)}% больше урона. Лучи света бьют в стороны.`,
    barrage: `Шанс ${chance} выпустить 2 стрелы по ${bonus(33)}% урона. Ниже 45% HP — 3 стрелы.`,
    bubble: 'Каждые 17 с: 2 с защиты и +25% темпа. Вне щита урон +14%.',
    growth: `Стартовый урон +${bonus(10)}%. За победу в походе ещё +${bonus(2)}%, всего до +${bonus(26)}%.`,
    thunder: 'Цепная молния и звёздная волна. Волна отталкивает обычных врагов и сдерживает их.',
    meteor: 'Поджигает цель. Метеор лечит 1% HP не чаще раза в 2 с.',
    staff: 'Посох бьёт по группе. Основной удар сильнее на 12%, если у цели ниже 25% HP.',
    dragon: 'Рири поджигает цель и цепляет соседнего врага.',
    storm: 'Цепная молния и разряд по группе. Чем плотнее строй, тем больше целей.',
    strike: `За 4 с заряжает следующий залп на +${volley}%. Движение ускоряет заряд на 1 с за 3 клетки.`,
    bulwark: `После 1,25 с движения следующий удар слабее на ${bonus(30)}%. Урон +${bonus(13)}%.`,
    evade: `Урон +${bonus(5.5)}%, вблизи (до 3 клеток) ещё +18%. Отдельный уворот ${bonus(9)}%. После уворота +${bonus(20)}% урона на 0,55 с.`,
  };
  const pulse = PULSES[kind];
  if (!pulse) return effects[kind];
  const extra = pulse[0] > 1 ? ' Ещё до '+(pulse[0]-1)+' рядом — половина.' : '';
  return effects[kind] + ' Каждое '+n+'-е попадание: +'+bonus(100*pulse[1])+'% атаки.'+extra;
}
export class HeroAbility {
  readonly kind: string;
  private time = 0;
  private shots = 0;
  private hits = 0;
  private steps = 0;
  private blocks = 0;
  private souls = 0;
  private flash = 0;
  revived = false;
  constructor(readonly build: HeroBuild) { this.kind = HEROES[build.id].kind; }
  reset() { this.moving = false; this.time = this.shots = this.hits = this.steps = this.blocks = this.souls = this.flash = 0; }
  private moving = false;
  get hitStrength() { return this.strength; }
  get reviveTime() { return 1 + Math.min(12,this.souls)*.25; }
  get extraPower() { return this.kind === 'double' ? .38 : (this.kind === 'clone' ? .61 : .33)*this.strength; }
  elementScale() { return (scaleByKind[this.kind] ?? 1) * (['poison','fire','bolt'].includes(this.kind) ? this.strength : 1); }
  evasion(hp:number) {
    if (this.kind === 'shadow' && this.time % 8 >= 4) return .04;
    return this.kind === 'ice' && hp < .35 ? .05 : 0;
  }
  rate(hp: number) {
    if (this.kind === 'bubble') return this.time % 17 >= 15 ? 1.25 : 1;
    if (this.kind === 'blade') return 1 + (1-hp)*.18;
    if (this.kind === 'shadow' && this.time % 8 >= 4) return 1.07;
    return this.kind === 'ice' && hp < .35 ? 1.15 : 1;
  }
  tick(dt: number) {
    if (this.kind === 'strike') this.steps = Math.min(4,this.steps + dt);
    if (this.kind === 'bulwark' && this.steps < 1.25) this.steps = this.moving ? Math.min(1.25,this.steps+dt) : 0;
    this.moving = false; this.time += dt; this.flash = Math.max(0, this.flash - dt); }
  walk(distance: number) {
    this.moving = distance > 0;
    if (this.kind === 'strike') this.steps = Math.min(4,this.steps + distance/3);
  }
  onDodge() { if (this.kind === 'evade') this.flash = .55; }
  private get availableBlocks() { return Math.min(3,1+Math.floor((this.time+1e-8)/5)) - this.blocks; }
  get meter() {
    const k = this.kind;
    let charge: number;
    if (k === 'ward') charge = this.availableBlocks / 3;
    else if (k === 'revive') charge = this.revived ? 0 : 1;
    else if (k === 'soul') charge = this.souls / 8;
    else if (k === 'strike' || k === 'bulwark') charge = this.steps / (k === 'strike' ? 4 : 1.25);
    else if (PULSES[k]) charge = this.hits % this.cadence / this.cadence;
    else if (k === 'clone' || k === 'blade' || k === 'focus') charge = this.shots % this.cadence / this.cadence;
    else return undefined;
    return { charge, active: this.flash > 0 };
  }
  private get cadence() { return heroAbilityCadence(this.build); }
  private get strength() { return heroAbilityStrength(this.build); }
  volley() {
    this.shots++;
    const strike = this.kind === 'strike' && this.steps >= 4;
    if (strike) this.steps = 0;
    if (strike || (this.kind === 'cat' ? Math.random() < 1 / this.cadence : VOLLEY_SKILLS.includes(this.kind) && this.shots % this.cadence === 0)) { this.flash = .55; return Math.round(volleyBonus[this.kind] * this.strength); }
    return 0;
  }
  hit(_target: number) { return 0; }
  element() {
    this.hits++;
    if (this.kind === 'elements') return (['poisonArrow','ember','frostArrow','boltArrow'] as const)[Math.floor(Math.random()*4)];
    if (this.kind === 'shadow' && this.time % 8 >= 4) return undefined;
    return ELEMENT[this.kind];
  }
  power(hp: number, room: number, weapon: string) {
    switch (this.kind) {
      case 'rage': return 1 + Math.min(.7,1-hp)*rageFactor(this.build);
      case 'growth': return 1 + (.10 + Math.min(.16,room*.02))*this.strength;
      case 'shadow': return this.time % 8 >= 4 ? 1+.13*this.strength : 1;
      case 'bubble': return this.time % 17 < 15 ? 1.14 : 1;
      case 'soul': return 1 + (.06 + this.souls*.02)*this.strength;
      case 'blade': return ['demon','sword'].includes(weapon) ? 1.05 : 1;
      case 'evade': return 1 + (.055 + (this.flash > 0 ? .20 : 0))*this.strength;
      case 'ward': return 1.06;
      case 'revive': return 1.07;
      case 'bulwark': return 1+.13*this.strength;
      default: return 1;
    }
  }
  extras(hp: number) {
    if (this.kind === 'double' && Math.random() < 1/3) return 1;
    if (this.kind === 'barrage' ? Math.random() >= 1/this.cadence : this.shots % this.cadence) return 0;
    return this.kind === 'barrage' ? hp < .45 ? 3 : 2 : this.kind === 'clone' ? 1 : 0;
  }
  pulse(weapon?:string) {
    if (!this.hits || this.hits % this.cadence) return null;
    const value = PULSES[this.kind];
    if (!value) return null;
    this.flash = .55;
    return { limit:value[0], power:value[1] * this.strength * (weapon === 'needler' ? .8 : 1), slow:['ice','thunder','vine','charm','dance'].includes(this.kind), heal:this.kind === 'meteor' ? .01 : 0 };
  }
  onKill() {
    if (this.kind === 'revive') this.souls = Math.min(12,this.souls+1);
    if (this.kind !== 'soul' || this.souls >= 8) return 0;
    this.souls++; return .01;
  }
  revive() { if (this.kind !== 'revive' || this.revived) return false; this.revived = true; return true; }
  defend() {
    if (this.kind === 'ward' && this.availableBlocks > 0) { this.blocks++; this.flash = .55; return 45; }
    if (this.kind === 'bubble' && this.time % 17 >= 15) return 100;
    if (this.kind === 'bulwark' && this.steps >= 1.25) { this.steps = 0; this.flash = .55; return Math.min(65, 30 * this.strength); }
    if (this.kind === 'evade' && Math.random() < .09*this.strength) { this.flash = .55; return 100; }
    return 0;
  }
}
