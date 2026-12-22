import type { GearEffect, GearSlot } from './gear-catalog';

const SERIES = ['Экспедиция', 'Небожители', 'Владыка тьмы'] as const;
const SLOTS = ['weapon', 'armor', 'ring', 'bracelet', 'amulet'] as const;
// Базовые шансы одного предмета по таблице Prismastone, сентябрь 2025, в сотых долях процента.
const WEIGHTS = [10, 14, 17, 13, 13];
const NAMES = [
  ['Кулак экспедиции', 'Доспех экспедиции', 'Кольцо экспедиции', 'Браслет экспедиции', 'Амулет экспедиции'],
  ['Мощь небожителей', 'Небесный доспех', 'Небесное кольцо', 'Небесный браслет', 'Небесный амулет'],
  ['Копьё-щит владыки', 'Доспех владыки', 'Кольцо владыки', 'Браслет владыки', 'Амулет владыки'],
];
const ART = [
  ['expedition_fist_mythic_s', 'expedition_plate_s', 'expedition_ring_s', 'expedition_bracelet_s', 'expedition_locket_s'],
  ['celestial_might_s', 'celestial_warplate_s', 'celestial_band_s', 'celestial_bracer_s', 'celestial_talisman_s'],
  ['dk/dk-shieldspear', 'dk/dk-armour', 'dk/dk-ring', 'dk/dk-bracelet', 'dk/dk-locket'],
];
const EFFECTS: GearEffect[][][] = [
  [[[3,'crit',.08],[7,'attack',.15],[6,'movingDodge',.08]], [[3,'guard',.05],[3,'hp',.1],[3,'heart',.25],[4,'heal',.3],[11,'hp',.18]], [[3,'speed',.04],[3,'fullHealth',.15],[4,'crit',.07],[8,'boss',.09],[10,'fullHealth',.05],[11,'xp',.04],[14,'boss',.04]], [[3,'fullHealth',.20],[3,'crit',.04],[4,'critPower',.4],[7,'attack',.07],[11,'attack',.15]], [[3,'xp',.12],[7,'hp',.07],[11,'hp',.15]]],
  [[[3,'attack',.12]], [[3,'hp',.12],[11,'hp',.2],[15,'boss',.25]], [[3,'attack',.05],[3,'crit',.05],[6,'closeHit',.04],[4,'projectile',.06],[8,'boltArrow',.15],[10,'attack',.01],[10,'crit',.01],[14,'boltArrow',.05]], [[3,'boltArrow',.25],[3,'rate',.06],[4,'contact',.14],[7,'attack',.07],[11,'hp',.10]], [[3,'projectile',.10],[3,'boltArrow',.15],[7,'hp',.10],[11,'hp',.10]]],
  [[[3,'crit',.12],[6,'darkArrow',.12]], [[3,'hp',.15],[3,'crit',.04],[3,'darkArrow',.25]], [[3,'attack',.06],[3,'ranged',.1],[6,'rate',.06]], [[3,'attack',.08],[3,'dodge',.04],[7,'attack',.08]], [[3,'darkArrow',.25],[3,'heal',.25],[3,'dodge',.045],[11,'hp',.15]]],
];
export const SIGNATURES: Record<string, string> = {
  's-0-0': 'Вблизи — усиленный удар. На мифической редкости потерянное здоровье усиливает атаку.',
  's-0-4': 'С легендарного сердце даёт +25% атаки до конца комнаты. Один раз за комнату восстанавливает 30% здоровья, если после удара осталось не больше 25%.',
  's-1-0': 'Каждый четвёртый выстрел несёт цепную молнию.',
  's-2-0': 'Подобранное сердце даёт щит на 15% максимального здоровья. Щит не складывается.',
  'ss-weapon': 'Пробивает противников и укрытия. Крит имеет 10% шанс нанести ещё ×1,5 урона.',
  'ss-armor': 'Раз в 5 секунд снижает на 20% удар сильнее 10% максимального здоровья.',
  'ss-bracelet': 'Первые 6 секунд в комнате атака сильнее на 20% и выпускает дополнительный снаряд.',
};
const sItems = SERIES.flatMap((series, family) => SLOTS.map((slot, i) => ({
  id: `s-${family}-${i}`, slot, name: NAMES[family][i], grade: 'S' as const, series, weight: WEIGHTS[i],
  art: `/contributed_images/s-equipments/${ART[family][i]}.png`, effects: EFFECTS[family][i],
})));
const divine: { slot: GearSlot; name: string; art: string; effects: GearEffect[] }[] = [
  { slot: 'weapon', name: 'Трезубец пробуждения', art: '/weapon_image/trident.png', effects: [[8,'attack',.12],[8,'crit',.12],[10,'attack',.03],[10,'crit',.03]] },
  { slot: 'armor', name: 'Доспех бога войны', art: '/contributed_images/s-equipments/divine-warplate-1220401.png', effects: [[8,'crit',.05],[8,'hp',.3],[8,'projectile',.06]] },
  { slot: 'bracelet', name: 'Браслет бога войны', art: '/contributed_images/s-equipments/ss-bracelet-1260401.png', effects: [[8,'attack',.12],[9,'attack',.04],[11,'attack',.04],[12,'critPower',.3],[14,'hp',.15]] },
];
export const ASCENDED_GEAR = [...sItems, ...divine.map((d) => ({ ...d, id: `ss-${d.slot}`, grade: 'SS' as const, series: 'Пробуждение', weight: 0 }))];
// Старшие серии сохраняют ценность улучшений после мифического ранга.
for (const item of ASCENDED_GEAR) {
  if (item.slot === 'weapon') continue;
  const bonus = item.slot === 'armor' ? 'guard' : item.slot === 'amulet' ? 'hp' : item.slot === 'ring' ? 'boss' : 'attack';
  const effects: GearEffect[] = item.effects;
  effects.push([10, bonus, .025], [15, bonus, item.grade === 'SS' ? .065 : .045]);
  if (item.slot === 'bracelet') effects.push([9, 'baseStat', .06], [12, 'baseStat', .10], [13, 'baseStat', .10]);
}
export const ASCENDED_BY_ID = new Map(ASCENDED_GEAR.map((item) => [item.id, item]));
export const ASCENDED_DROPS = sItems;
export const S_TOTAL_WEIGHT = sItems.reduce((sum, item) => sum + item.weight, 0);
export const EQUIPMENT_CHEST_PRICE = 450;
export const EQUIPMENT_GUARANTEE = 60;
export const STONE_CHANCE = 3;
export const FORGE_ESSENCE = 2500;
export const NORMAL_CHEST_ODDS = [{ q: 1, weight: 5700 }, { q: 2, weight: 3500 }, { q: 3, weight: 599 }] as const;
export const S_REDEEM_COST = 150;
