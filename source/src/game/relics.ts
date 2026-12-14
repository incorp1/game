import { RELIC_LEVEL_GROWTH, RELIC_ROWS, RELIC_STAR_MULT } from './relic-catalog';

export const RELIC_FLOOR = 3;
export const RELIC_SLOTS = 3;
export const RELIC_RARITIES = [
  { name: 'Добротная', short: 'Добротные', color: '#8bc679', floor: 3, unlock: 4 },
  { name: 'Эпическая', short: 'Эпические', color: '#c09ae4', floor: 7, unlock: 8 },
  { name: 'Легендарная', short: 'Легендарные', color: '#f2b544', floor: 13, unlock: 12 },
  { name: 'Высшая', short: 'Высшие', color: '#ec897d', floor: 25, unlock: 18 },
] as const;
export type Tier = 0 | 1 | 2 | 3;
export const RELICS = RELIC_ROWS.map(([id, name, rarity, base, baseValue, advanced, stars, exclusive, milestones], icon) =>
  ({ id, name, tier: rarity as Tier, base, baseValue, advanced, stars, exclusive, milestones, icon }));
export type Relic = typeof RELICS[number];
export const RELIC_BY_ID = new Map(RELICS.map((relic) => [relic.id, relic]));
const POOLS = RELIC_RARITIES.map((_, tier) => RELICS.filter((relic) => relic.tier === tier));

export type RelicProgress = { shards: number; level: number; stars: number };
export type RelicDrop = { id: string; amount: number };
export type RelicState = {
  relics?: Record<string, RelicProgress>;
  relicSlots?: string[];
  relicFocus?: string;
  maxHorizon: number;
  dust: number;
};
const EMPTY: Readonly<RelicProgress> = Object.freeze({ shards: 0, level: -1, stars: 0 });
const integer = (value: unknown, min: number, max: number, fallback = min) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : fallback;
export const relicProgress = (p: RelicState, id: string): Readonly<RelicProgress> => p.relics?.[id] ?? EMPTY;
export const relicLevelCap = (stars: number) => Math.min(30, 4 + stars * 5);
export function normalizeRelics(p: RelicState) {
  const clean: Record<string, RelicProgress> = {};
  for (const relic of RELICS) {
    const old = p.relics?.[relic.id];
    if (!old || typeof old !== 'object') continue;
    const level = integer(old.level, -1, 30, -1);
    const stars = level < 0 ? 0 : integer(old.stars, 0, 8);
    const shards = integer(old.shards, 0, 9999);
    if (level >= 0 || shards) clean[relic.id] = { level: Math.min(level, relicLevelCap(stars)), stars, shards };
  }
  p.relics = clean;
  p.relicSlots = Array.isArray(p.relicSlots) ? [...new Set(p.relicSlots)].filter((id) => RELIC_BY_ID.has(id) && clean[id]?.level >= 0).slice(0, RELIC_SLOTS) : [];
  const focus = RELIC_BY_ID.get(p.relicFocus ?? '');
  if (!focus || p.maxHorizon < RELIC_RARITIES[focus.tier].floor) delete p.relicFocus;
}
export function relicCost(relic: Relic, progress: Readonly<RelicProgress>) {
  const { level, stars } = progress;
  if (level < 0) return { kind: 'unlock', shards: RELIC_RARITIES[relic.tier].unlock, dust: 0 } as const;
  if (level >= relicLevelCap(stars) || (level === 30 && stars < 8)) {
    if (stars === 8) return null;
    return { kind: 'star', shards: RELIC_RARITIES[relic.tier].unlock + (2 + relic.tier) * (stars + 1), dust: 1 + relic.tier + Math.floor(stars / 2) } as const;
  }
  return { kind: 'level', shards: 0, dust: 1 + relic.tier + Math.floor(level / 5) } as const;
}
export function upgradeRelic(p: RelicState, id: string): string | null {
  const relic = RELIC_BY_ID.get(id);
  if (!relic) return 'Реликвия не найдена';
  const old = relicProgress(p, id), cost = relicCost(relic, old);
  if (!cost) return 'Достигнут максимум';
  if (old.shards < cost.shards || p.dust < cost.dust) return 'Не хватает осколков или пыли';
  p.dust -= cost.dust;
  (p.relics ??= {})[id] = { shards: old.shards - cost.shards, level: old.level + Number(cost.kind !== 'star'), stars: old.stars + Number(cost.kind === 'star') };
  return null;
}
export function toggleRelic(p: RelicState, id: string): string | null {
  if (!RELIC_BY_ID.has(id) || relicProgress(p, id).level < 0) return 'Сначала соберите реликвию';
  const slots = p.relicSlots ?? [];
  if (slots.includes(id)) p.relicSlots = slots.filter((key) => key !== id);
  else if (slots.length >= RELIC_SLOTS) return 'Сначала освободите один из трёх слотов';
  else p.relicSlots = [...slots, id];
  return null;
}
export function focusRelic(p: RelicState, id: string): string | null {
  const relic = RELIC_BY_ID.get(id);
  if (!relic || p.maxHorizon < RELIC_RARITIES[relic.tier].floor) return 'Эта редкость ещё не встречается в походах';
  p.relicFocus = p.relicFocus === id ? undefined : id;
  return null;
}
export function grantRelicDrop(p: RelicState, drop: RelicDrop) {
  if (!drop || !RELIC_BY_ID.has(drop.id)) return;
  const amount = integer(drop.amount, 0, 12);
  if (!amount) return;
  const old = relicProgress(p, drop.id);
  (p.relics ??= {})[drop.id] = { ...old, shards: Math.min(9999, old.shards + amount) };
}

export function rollRelicDrop(p: RelicState, depth: number, kind: 'fight' | 'elite' | 'boss', kills: number, difficulty: number, random: () => number, eliteEnemy = true): RelicDrop | undefined {
  if (depth < RELIC_FLOOR || depth < p.maxHorizon - 6) return;
  const boss = kind === 'boss';
  const elite = kind === 'elite' && eliteEnemy;
  const chance = boss ? 1 : elite ? .22 : .035 * Math.min(1, 5 / Math.max(1, kills));
  if (!boss && random() >= chance) return;
  const roll = random();
  const high = depth >= 25 && boss ? .018 + difficulty * .006 + Math.min(.027, (depth - 25) * .00065) : 0;
  const gold = depth >= 13 ? (boss ? .145 + difficulty * .025 : elite ? .075 : .018) : 0;
  const purple = depth >= 7 ? (boss ? .39 : elite ? .32 : .19) : 0;
  const tier = (roll < high ? 3 : roll < high + gold ? 2 : roll < high + gold + purple ? 1 : 0) as Tier;
  const pool = POOLS[tier];
  const focus = RELIC_BY_ID.get(p.relicFocus ?? '') ?? POOLS[0][0];
  const target = focus.tier === tier && random() < (boss ? .8 : .55) ? focus : pool[Math.floor(random() * pool.length)];
  return { id: target.id, amount: boss ? [3, 4, 5, 6][tier] : elite && tier < 2 ? 2 : 1 };
}

export const BONUS = {
  attack: ['Атака', 8], hp: ['Макс. здоровье', 12], armor: ['Броня', 8], rate: ['Темп стрельбы', 6],
  crit: ['Шанс крита, п. п.', 4], critPower: ['Урон крита, п. п.', 18], dodge: ['Уворот, п. п.', 4],
  speed: ['Скорость бега', 5], arrow: ['Скорость стрел', 9], skill: ['Сила навыка', 12], heal: ['Лечение', 12],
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
export function relicEffects(relic: Relic, level: number, stars: number) {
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
  const exclusive = adaptEffect(relic.exclusive) ?? base;
  const exclusiveScale = lastNumber(relic.milestones, milestone);
  return [
    { key: base, value: primary, label: 'Базовый' },
    { key: advanced, value: advancedAmount, label: 'За звёзды' },
    { key: exclusive, value: exclusiveScale ? Math.min(2, .18 * Math.log2(2 + exclusiveScale) * (1 + milestone * .15)) : 0, label: 'За уровень' },
  ];
}
export function relicBonuses(p: RelicState): RelicBonuses {
  const sum: RelicBonuses = {};
  for (const id of (p.relicSlots ?? []).slice(0, RELIC_SLOTS)) {
    const relic = RELIC_BY_ID.get(id), progress = relicProgress(p, id);
    if (!relic || progress.level < 0) continue;
    for (const { key, value } of relicEffects(relic, progress.level, progress.stars)) sum[key] = Math.min(BONUS[key][1], (sum[key] ?? 0) + value);
  }
  return sum;
}
export const relicFraction = (stats: RelicBonuses | undefined, key: Bonus) => (stats?.[key] ?? 0) / 100;
