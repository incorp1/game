import { gearScore } from './gear-score';
import { STARTER, type HeroId } from './heroes';
import { newProfile, toggleEquipment, type EquipSlot, type Item, type Profile } from './model';

export function scoreWithItem(p: Profile, item: Item, slot: EquipSlot) {
  const candidate = { ...p, equip: { ...p.equip } };
  toggleEquipment(candidate, item, slot);
  return gearScore(candidate);
}

export function scoreWithHero(p: Profile, id: HeroId) {
  return gearScore({ ...p, activeHero: id });
}

const labels = ['Герой', 'Экипировка', 'Таланты', 'Реликвии'];
// Значение Шепли для четырёх источников. 16 сборок вместо 24 перестановок.
// Сила без усилений, рекорд и коллекции относятся к герою.
export function scoreBreakdown(p: Profile) {
  const blank = newProfile();
  const scores = Array.from({ length: 16 }, (_, mask) => gearScore({
    ...p,
    ...(!(mask & 1) && { activeHero: STARTER.id, heroArchive: undefined, maxHorizon: 1, cosmetics: [] }),
    ...(!(mask & 2) && { items: [], equip: blank.equip }),
    ...(!(mask & 4) && { attr: blank.attr }),
    ...(!(mask & 8) && { relics: undefined }),
  }));
  const values = labels.map((_, i) => {
    let value = i === 0 ? scores[0] : 0;
    const bit = 1 << i;
    for (let mask = 0; mask < 16; mask++) {
      if (mask & bit) continue;
      const weight = mask === 0 || (mask | bit) === 15 ? 1 / 4 : 1 / 12;
      value += (scores[mask | bit] - scores[mask]) * weight;
    }
    return value;
  });
  const rounded = values.map(Math.floor);
  const remainder = scores[15] - rounded.reduce((sum, n) => sum + n, 0);
  const order = values.map((n, i) => ({ i, part: n - rounded[i] })).sort((a,b) => b.part - a.part);
  for (const {i} of order.slice(0, remainder)) rounded[i]++;
  return labels.map((label, i) => ({ label, points: rounded[i] }));
}

// Ориентир пересчитывается вне браузера скриптом score-ceiling при смене баланса.
export const SCORE_PEAK = 471210;
const ranks = [
  [0, 'Искра', 203], [.0035, 'Разведчик', 159], [.008, 'Хранитель', 188],
  [.02, 'Мастер', 216], [.05, 'Чародей', 269], [.12, 'Легенда', 315],
  [.26, 'Вознесённый', 8], [.50, 'Солнце', 31], [.80, 'Свет маяка', 47],
] as const;
export function scoreRank(score: number) {
  let index = 0;
  while (index + 1 < ranks.length && score >= Math.ceil(ranks[index + 1][0] * SCORE_PEAK)) index++;
  const [start, name, hue] = ranks[index];
  const next = ranks[index + 1];
  const floor = Math.ceil(start * SCORE_PEAK);
  const ceiling = next ? Math.ceil(next[0] * SCORE_PEAK) : SCORE_PEAK;
  const progress = Math.max(0, Math.min(1, (score - floor) / (ceiling - floor)));
  return { index, name, hue, progress, next: next?.[1], remaining: Math.max(0, ceiling - score),
    intensity: (index + progress) / ranks.length };
}
