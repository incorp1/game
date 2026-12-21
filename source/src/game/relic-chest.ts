import {reason} from './operation';
import { RELICS, RELIC_RARITIES, relicProgress, relicCost, grantRelicDrop, type RelicState, type Relic } from './relics';

export const RELIC_PRICE = 300;
export const STACK_CHANCES = [60, 30, 10];
const tiers = [
  { weight: 44, stacks: [12, 18, 24] },
  { weight: 34, stacks: [10, 15, 20] },
  { weight: 17, stacks: [8, 12, 16] },
  { weight: 5, stacks: [16, 24, 32] },
];
// Считаем полную потребность один раз: текущий потолок уровня не означает максимум.
function demand(relic: Relic, level: number, stars: number) {
  const rarity = RELIC_RARITIES[relic.tier];
  let total = level < 0 ? rarity.unlock : 0;
  for (let s = stars; s < rarity.stars; s++) {
    total += relicCost(relic, { level: 0, stars: s, shards: 0 }, 'star')!.shards;
  }
  for (let l = Math.max(0, level); l < 30; l++) {
    total += relicCost(relic, { level: l, stars: rarity.stars, shards: 0 })!.shards;
  }
  return total;
}
const needs = tiers.map((_, tier) => {
  const sample = RELICS.find(r => r.tier === tier)!;
  return Array.from({ length: 32 }, (_, i) => Array.from({ length: RELIC_RARITIES[tier].stars + 1 }, (_, s) => demand(sample, i - 1, s)));
});
export function relicChestOdds(p: RelicState) {
  const rows = tiers.map((rule, tier) => {
    const rarity = RELIC_RARITIES[tier];
    const pool = p.maxHorizon < rarity.floor ? [] : RELICS.filter(r => r.tier === tier).flatMap(relic => {
      const { level, stars, shards } = relicProgress(p, relic.id);
      const left = needs[tier][level + 1][Math.min(stars, rarity.stars)] - shards;
      return left > 0 ? [{ relic, left }] : [];
    });
    return { ...rule, tier, rarity, pool, chance: 0 };
  });
  const active = rows.filter(row => row.pool.length);
  const top = active[active.length - 1]?.tier ?? 0;
  const limit = [0, 5, 10, 25][top];
  const misses = p.relicChestStreak?.tier === top ? Math.min(limit - 1, Math.max(0, Math.floor(p.relicChestStreak.misses) || 0)) : 0;
  const guarantee = active.length > 1 ? limit : 0;
  const forced = guarantee > 0 && misses + 1 >= guarantee;
  const total = active.reduce((sum, row) => sum + row.weight, 0);
  for (const row of active) row.chance = forced ? Number(row.tier === top) * 100 : 100 * row.weight / total;
  return { rows, top, guarantee, misses, forced };
}
export function purchaseRelicChest(p: RelicState, random: () => number) {
  if (p.maxHorizon < RELIC_RARITIES[0].floor) return { error: 'Доступно с 3-го этажа' } as const;
  if (p.coins < RELIC_PRICE) return { error: 'Не хватает монет' } as const;
  const { rows, top, guarantee, misses } = relicChestOdds(p);
  const eligible = rows.filter(r => r.chance > 0);
  if (!eligible.length) return { error: 'Для доступных реликвий осколков достаточно' } as const;
  let roll = random() * 100;
  const row = eligible.find(r => (roll -= r.chance) < 0) ?? eligible[eligible.length - 1];
  const { relic, left } = row.pool[Math.floor(random() * row.pool.length)];
  const size = random() * 100;
  const amount = Math.min(left, row.stacks[size < STACK_CHANCES[0] ? 0 : size < STACK_CHANCES[0] + STACK_CHANCES[1] ? 1 : 2]);
  grantRelicDrop(p, { id: relic.id, amount });
  p.coins -= RELIC_PRICE;
  p.relicChestStreak = { tier: top, misses: guarantee && row.tier !== top ? misses + 1 : 0 };
  reason('relicChest',{id:relic.id,amount,misses,guarantee,guaranteed:!!guarantee&&misses+1>=guarantee});return { relic, amount } as const;
}
