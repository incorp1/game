import {reason} from './operation';
import { RELIC_LEVEL_GROWTH, RELIC_ROWS, RELIC_STAR_MULT } from './relic-catalog';

export const RELIC_FLOOR = 3;
export const RELIC_RARITIES = [
  { name: 'Добротная', short: 'Добротные', color: '#8bc679', floor: 3, unlock: 30, stars: 8 },
  { name: 'Эпическая', short: 'Эпические', color: '#c09ae4', floor: 7, unlock: 30, stars: 6 },
  { name: 'Легендарная', short: 'Легендарные', color: '#f2b544', floor: 13, unlock: 30, stars: 6 },
  { name: 'Высшая', short: 'Высшие', color: '#ec897d', floor: 25, unlock: 60, stars: 6 },
] as const;
const LEVEL_CAPS = [7, 12, 17, 21, 25, 29, 30, 30, 30];
const STAR_SHARDS = [
  [25, 50, 75, 120, 180, 250, 360, 480], [20, 40, 60, 100, 160, 240],
  [20, 40, 60, 100, 160, 240], [60, 80, 110, 150, 220, 320],
];
// Стоимость по ступеням из вики в масштабе нашей экономики (~1:250).
const LEVEL_COINS = [
  [47000, 105000, 300000, 520000, 920000, 1428000, 500000],
  [52500, 162000, 450000, 780000, 1380000, 2130000, 750000],
  [64000, 210000, 600000, 1040000, 1840000, 2840000, 1000000],
  [222000, 450000, 950000, 1600000, 2600000, 4000000, 1400000],
];
export type Tier = 0 | 1 | 2 | 3;
export const RELICS = RELIC_ROWS.map(([id, name, rarity, base, baseValue, advanced, stars, exclusive, milestones], icon) =>
  ({ id, name, tier: rarity as Tier, base, baseValue, advanced, stars, exclusive, milestones, icon }));
export type Relic = typeof RELICS[number];
export const RELIC_BY_ID = new Map(RELICS.map((relic) => [relic.id, relic]));
const POOLS = RELIC_RARITIES.map((_, tier) => RELICS.filter((relic) => relic.tier === tier));

export type RelicProgress = { shards: number; level: number; stars: number; trialStart?: number };
const TRIALS: Record<string, { stat: 'kills' | 'bossKills'; label: string; step: number; caps: number[] }> = {
  'giant-greatsword': { stat: 'kills', label: 'Побеждённые враги', step: 20, caps: [8, 20, 30, 40] },
  'bloom-of-eternity': { stat: 'kills', label: 'Побеждённые враги', step: 20, caps: [12, 20, 30, 45] },
  dragonscale: { stat: 'bossKills', label: 'Побеждённые боссы', step: 1, caps: [6, 10, 18, 32] },
  'whirlwind-mauler': { stat: 'bossKills', label: 'Побеждённые боссы', step: 1, caps: [5, 10, 15, 25] },
  'archmage-s-robe': { stat: 'bossKills', label: 'Побеждённые боссы', step: 1, caps: [6, 10, 18, 32] },
  'spirit-snake-gemcore': { stat: 'bossKills', label: 'Побеждённые боссы', step: 2, caps: [5, 10, 16, 24] },
};
const trialCount = (p: RelicState, id: string) => p.stats?.[TRIALS[id]?.stat] ?? 0;
const startTrial = (p: RelicState, id: string) => TRIALS[id] ? { trialStart: trialCount(p, id) } : {};
export function relicTrial(p: RelicState, id: string, level: number) {
  const trial = TRIALS[id], start = relicProgress(p, id).trialStart;
  if (!trial || start === undefined) return;
  const cap = trial.caps[level >= 25 ? 3 : level >= 15 ? 2 : level >= 5 ? 1 : 0];
  return { label: trial.label, count: Math.min(cap, Math.floor(Math.max(0, trialCount(p, id) - start) / trial.step)), cap, step: trial.step };
}
export type RelicDrop = { id: string; amount: number; complete?: boolean };
export type RelicState = {
  relicOrder?: string[];
  relicChestStreak?: { tier: number; misses: number };
  relics?: Record<string, RelicProgress>;
  maxHorizon: number;
  coins: number;
  stats?: { kills?: number; bossKills?: number };
};
const EMPTY: Readonly<RelicProgress> = Object.freeze({ shards: 0, level: -1, stars: 0 });
const integer = (value: unknown, min: number, max: number, fallback = min) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : fallback;
export const relicProgress = (p: RelicState, id: string): Readonly<RelicProgress> => p.relics?.[id] ?? EMPTY;
export const relicLevelCap = (stars: number) => LEVEL_CAPS[stars] ?? 30;
export function normalizeRelics(p: RelicState) {
  const clean: Record<string, RelicProgress> = {};
  for (const relic of RELICS) {
    const old = p.relics?.[relic.id];
    if (!old || typeof old !== 'object') continue;
    const level = integer(old.level, -1, 30, -1);
    const cap = RELIC_RARITIES[relic.tier].stars;
    const stars = level < 0 ? 0 : integer(old.stars, 0, 8);
    const shards = integer(old.shards, 0, 9999);
    // Уже заработанные уровни и звёзды не отнимаем, в том числе из старых сохранений.
    if (level >= 0 || shards) clean[relic.id] = {
      level: Math.min(level, relicLevelCap(Math.min(stars, cap))), stars, shards,
      ...(level >= 0 && TRIALS[relic.id] ? { trialStart: integer(old.trialStart, 0, trialCount(p, relic.id), 0) } : {}),
    };
  }
  p.relics = clean;
  p.relicOrder = [...new Set(Array.isArray(p.relicOrder) ? p.relicOrder : [])]
    .filter(id => RELIC_BY_ID.has(id) && clean[id]?.level >= 0);
  const legacy = p as RelicState & { relicSlots?: unknown; relicFocus?: unknown };
  delete legacy.relicSlots;
  delete legacy.relicFocus;
}
export type RelicTrack = 'level' | 'star';
export function relicCost(relic: Relic, progress: Readonly<RelicProgress>, track: RelicTrack = 'level') {
  const { level, stars } = progress;
  const rarity = RELIC_RARITIES[relic.tier];
  if (level < 0) return { kind: 'unlock', shards: rarity.unlock, coins: 0 } as const;
  if (track === 'star') {
    if (stars >= rarity.stars) return null;
    const shards = STAR_SHARDS[relic.tier][stars];
    return { kind: 'star', shards, coins: Math.ceil(shards * (relic.tier + 2) / 5) * 5 } as const;
  }
  if (level >= relicLevelCap(stars)) return null;
  const step = LEVEL_CAPS.findIndex((cap) => level < cap);
  const start = step ? LEVEL_CAPS[step - 1] : 0;
  const span = LEVEL_CAPS[step] - start;
  const weight = (span + level - start + 1) / (span * span + span * (span + 1) / 2);
  const coins = Math.max(5, Math.round(LEVEL_COINS[relic.tier][step] * weight / 1250) * 5);
  return { kind: 'level', shards: 1 + relic.tier + step, coins } as const;
}
export function upgradeRelic(p: RelicState, id: string, track: RelicTrack = 'level'): string | null {
  reason('upgradeRelic',{id});
  const relic = RELIC_BY_ID.get(id);
  if (!relic) return 'Реликвия не найдена';
  const old = relicProgress(p, id), cost = relicCost(relic, old, track);
  if (!cost) return track === 'level' && old.level < 30 ? 'Сначала добавьте звезду' : 'Достигнут максимум';
  if (old.shards < cost.shards) return 'Не хватает осколков этой реликвии';
  if (p.coins < cost.coins) return 'Не хватает монет';
  p.coins -= cost.coins;
  if (cost.kind === 'unlock') (p.relicOrder ??= []).unshift(id);
  (p.relics ??= {})[id] = { ...old, ...(cost.kind === 'unlock' ? startTrial(p, id) : {}), shards: old.shards - cost.shards, level: old.level + Number(cost.kind !== 'star'), stars: old.stars + Number(cost.kind === 'star') };
  return null;
}
export function grantRelicDrop(p: RelicState, drop: RelicDrop) {
  const relic = drop && RELIC_BY_ID.get(drop.id);
  if (!relic) return;
  const old = relicProgress(p, drop.id);
  const amount = drop.complete === true ? RELIC_RARITIES[relic.tier].unlock : integer(drop.amount, 0, 60);
  if (!amount) return;
  const unlocked = drop.complete === true && old.level < 0;
  if (unlocked) (p.relicOrder ??= []).unshift(drop.id);
  (p.relics ??= {})[drop.id] = unlocked
    ? { ...old, ...startTrial(p, drop.id), level: 0 }
    : { ...old, shards: Math.min(9999, old.shards + amount) };
}

export const BOSS_SHARDS = [4, 5, 6, 8] as const;
export const WHOLE_CHANCE = [.045, .03, .02, .012] as const;
export const MOB_SHARDS_CHANCE = .065;
export const ELITE_SHARDS_CHANCE = .30;
export function relicWeights(depth: number, difficulty: number, boss = true, elite = false) {
  if (depth < RELIC_FLOOR) return [];
  const high = depth >= RELIC_RARITIES[3].floor && boss ? .018 + difficulty * .006 + Math.min(.027, (depth - 25) * .00065) : 0;
  const gold = depth >= RELIC_RARITIES[2].floor && boss ? .145 + difficulty * .025 : 0;
  const purple = depth >= RELIC_RARITIES[1].floor ? (boss ? .39 : elite ? .32 : .19) : 0;
  return [1 - high - gold - purple, purple, gold, high];
}

export function rollRelicDrop(_p: RelicState, depth: number, kind: 'fight' | 'elite' | 'boss', kills: number, difficulty: number, random: () => number, eliteEnemy = true): RelicDrop | undefined {
  if (depth < RELIC_FLOOR) return;
  const boss = kind === 'boss';
  const elite = kind === 'elite' && eliteEnemy;
  const chance = boss ? 1 : elite ? ELITE_SHARDS_CHANCE : MOB_SHARDS_CHANCE * Math.min(1, 5 / Math.max(1, kills));
  if (!boss && random() >= chance) return;
  const roll = random();
  const [, purple, gold, high] = relicWeights(depth, difficulty, boss, elite);
  const tier = (roll < high ? 3 : roll < high + gold ? 2 : roll < high + gold + purple ? 1 : 0) as Tier;
  const pool = POOLS[tier];
  const target = pool[Math.floor(random() * pool.length)];
  const complete = boss && random() < WHOLE_CHANCE[tier];
  return { id: target.id, amount: complete ? RELIC_RARITIES[tier].unlock : boss ? BOSS_SHARDS[tier] : elite ? 2 : 1, ...(complete ? { complete } : {}) };
}

export const BONUS = {
  gearDrop: ['Шанс выпадения экипировки', 8], heartDrop: ['Шанс появления сердца', 10],
  afterHeart: ['Атака после сердца до конца комнаты', 5], afterCrit: ['Атака после крита до конца комнаты', 5],
  afterKill: ['Атака после убийства до конца комнаты', 5], afterHit: ['Атака после потери ОЗ до конца комнаты', 5],
  redHeal: ['Лечение сердцем', 10],
  attack: ['Атака', 8], hp: ['Макс. здоровье', 12], armor: ['Броня', 8], rate: ['Темп стрельбы', 6],
  crit: ['Шанс крита, п. п.', 4], critPower: ['Урон крита, п. п.', 18], dodge: ['Уворот, п. п.', 4],
  speed: ['Скорость бега', 5], arrow: ['Скорость стрел', 9], skill: ['Урон стихий', 12], heal: ['Лечение', 12],
  boss: ['Урон боссам', 12], elite: ['Урон элите', 10], mob: ['Урон обычным врагам', 9],
  air: ['Урон летающим', 9], ground: ['Урон наземным', 9], melee: ['Урон ближним врагам', 9], ranged: ['Урон дальним врагам', 9],
  projectile: ['Защита от снарядов', 9], contact: ['Защита от столкновений', 12], guard: ['Снижение входящего урона', 8],
  first: ['Урон по полной цели', 10], gold: ['Монеты за поход', 8], xp: ['Опыт за поход', 8],
} as const;
export type Bonus = keyof typeof BONUS;
export type RelicBonuses = Partial<Record<Bonus, number>>;
function adaptEffect(label: string | null): Bonus | undefined {
  const s = (label ?? '').toLowerCase().trim();
  if (/hero patrol|quick patrol|quick raid|^hero duel|^hero duo|chest|privilege|^privilege|pouch|fishing|undersea|ancient cavern|age of voyage|estate|mysterious mage|sub gem|s grade|random shards|random hero shard|energy|jewel drop|logg?ed in|^unlock/.test(s)) return;
  if (/equipment drop rate/.test(s)) return 'gearDrop';
  if (/^hp drops/.test(s)) return 'heartDrop';
  if (/healing effect of red heart/.test(s)) return 'redHeal';
  if (/attack after looting hearts/.test(s)) return 'afterHeart';
  if (/attack after crit hit/.test(s)) return 'afterCrit';
  if (/attack after killing/.test(s)) return 'afterKill';
  if (/attack when taking damage/.test(s)) return 'afterHit';
  if (/hp recovery/.test(s)) return 'heal';
  if (/projectile.*resist/.test(s)) return 'projectile';
  if (/collision/.test(s)) return 'contact';
  if (/resist|reduction|reduced|counterattack|revival|blue heart/.test(s)) return 'guard';
  if (/healing|hp drop|after looting hearts|bloodthirst/.test(s)) return 'heal';
  if (/airborne/.test(s)) return 'air';
  if (/ground/.test(s)) return 'ground';
  if (/damage to .*boss/.test(s)) return 'boss';
  if (/damage to .*elite/.test(s)) return 'elite';
  if (/damage to .*ranged/.test(s)) return 'ranged';
  if (/damage to .*melee/.test(s)) return 'melee';
  if (/damage to .*mobs|undead|humanoid/.test(s)) return 'mob';
  if (/full hp/.test(s)) return 'first';
  if (/crit.*damage/.test(s)) return 'critPower';
  if (/crit chance/.test(s)) return 'crit';
  if (/dodge/.test(s)) return 'dodge';
  if (/flight speed/.test(s)) return 'arrow';
  if (/movement/.test(s)) return 'speed';
  if (/attack speed|multishot|fire rate/.test(s)) return 'rate';
  if (/coin|\bgold\b/.test(s)) return 'gold';
  if (/\bxp\b|smart/.test(s)) return 'xp';
  if (/shield|\bmp\b|pet|summon|lightning|fire damage|elemental|meteor|knockback|dragon base/.test(s)) return 'skill';
  if (/armor/.test(s)) return 'armor';
  if (/hp|ring basic/.test(s)) return 'hp';
  if (/attack|damage|weapon|enhance|equipment altar|base stats/.test(s)) return 'attack';
}
function lastNumber(values: (number | string | null)[], max: number) {
  for (let i = max; i >= 0; i--) {
    const value = values[i];
    if (typeof value === 'number') return Math.abs(value);
    if (typeof value === 'string' && /^\d+(\.\d+)?%?$/.test(value.trim())) return parseFloat(value);
  }
  return 0;
}
const SPECIAL: Record<string, Bonus> = {
  'shiny-gemmed-belt': 'hp', 'stone-of-wisdom': 'xp', 'psionist-s-treasure': 'skill',
  'smilling-mask': 'dodge', 'reindeer-bell': 'heal', 'prosperity-band': 'gold',
  'fabled-cloaking-garment': 'projectile', 'unicorn-crown': 'crit',
  'octopus-cargo-ship': 'gearDrop', 'demon-king-weapon': 'attack',
};
export function relicEffects(relic: Relic, level: number, stars: number, profile?: RelicState) {
  const base = adaptEffect(relic.base) ?? 'attack';
  const tierFactor = [1, 1.18, 1.37, 1.62][relic.tier];
  const growth = RELIC_LEVEL_GROWTH[Math.min(2, relic.tier)];
  let scale = 1;
  for (let i = 0; i < level; i++) scale += growth[i] ?? growth[0] ?? .0625;
  const primary = Math.min(1.55, .54 + Math.log2(1 + (relic.baseValue ?? 60) / 55) * .19) * tierFactor * Math.sqrt(scale * RELIC_STAR_MULT[stars]);
  const advanced = adaptEffect(relic.advanced) ?? base;
  const advancedAmount = lastNumber(relic.stars, stars) * .17;
  const milestone = level >= 30 ? 5 : level >= 25 ? 4 : level >= 20 ? 3 : level >= 15 ? 2 : level >= 5 ? 1 : 0;
  // Системы другой игры (патруль, сундуки, события) не вводим: эксклюзив даёт меньший бонус родного профиля.
  const exclusive = SPECIAL[relic.id] ?? adaptEffect(relic.exclusive) ?? base;
  const strengthAt = (stage: number) => {
    const amount = SPECIAL[relic.id] ? 2 + stage : lastNumber(relic.milestones, stage);
    return amount ? Math.min(2, .18 * Math.log2(2 + amount) * (1 + stage * .15)) : 0;
  };
  const trial = profile && relicTrial(profile, relic.id, level);
  let exclusiveValue = strengthAt(milestone);
  if (trial) {
    // Новые победы заполняют лишь разницу между соседними потолками.
    let earned = 0, previousCap = 0, previousPower = 0, legacyFloor = 0;
    for (let stage = 0; stage <= milestone; stage++) {
      const cap = TRIALS[relic.id].caps[[0,1,2,2,3,3][stage]];
      const ceiling = Math.max(previousPower, strengthAt(stage));
      const share = cap === previousCap ? trial.count / cap : Math.max(0, Math.min(1, (trial.count - previousCap) / (cap - previousCap)));
      earned += (ceiling - previousPower) * share;
      legacyFloor = Math.max(legacyFloor, ceiling * Math.min(1, trial.count / cap));
      previousPower = ceiling; previousCap = cap;
    }
    exclusiveValue = Math.max(earned, legacyFloor);
  }
  return [
    { key: base, value: primary, label: 'Базовый эффект' },
    { key: advanced, value: advancedAmount, label: 'Эффект звёзд' },
    { key: exclusive, value: exclusiveValue, label: 'Особый эффект' },
  ];
}
export const RESONANCES: ReadonlyArray<{ name: string; ids: string[]; key: Bonus; value: number }> = [
  { name: 'Тихая охота', ids: ['assassin-s-dagger', 'stealt-boots'], key: 'first', value: 1.5 },
  { name: 'Снаряжение искателя', ids: ['mythril-flux-mail', 'shiny-gemmed-belt'], key: 'attack', value: .9 },
  { name: 'Три завета', ids: ['philosopher-s-stone', 'devil-s-whisper', 'angelic-heart'], key: 'hp', value: .9 },
  { name: 'Маски глубин', ids: ['unmerciful-mask', 'clown-mask', 'wraith-mask'], key: 'guard', value: 1.2 },
  { name: 'Три чаши', ids: ['healing-grail', 'bloodthisty-grail', 'light-grail'], key: 'heal', value: 1.5 },
];
export function resonanceProgress(p: RelicState, set: typeof RESONANCES[number]) {
  const members = set.ids.map((id) => relicProgress(p, id));
  const collected = members.filter(({ level }) => level >= 0).length;
  const value = collected === members.length ? set.value * (1 + Math.min(6, ...members.map(({ stars }) => stars)) * .15) : 0;
  return { collected, value };
}
export function relicBonuses(p: RelicState): RelicBonuses {
  const total: RelicBonuses = {};
  if (!p.relics) return total;
  for (const [id, progress] of Object.entries(p.relics)) {
    const relic = RELIC_BY_ID.get(id);
    if (!relic || progress.level < 0) continue;
    for (const { key, value } of relicEffects(relic, progress.level, progress.stars, p)) {
      if (value > 0) total[key] = (total[key] ?? 0) + value;
    }
  }
  for (const set of RESONANCES) {
    const { value } = resonanceProgress(p, set);
    if (value > 0) total[set.key] = (total[set.key] ?? 0) + value;
  }
  // Все вклады суммируются линейно; ограничения конкретных механик — в бою.
  return total;
}
export const relicFraction = (stats: RelicBonuses | undefined, key: Bonus) => (stats?.[key] ?? 0) / 100;
