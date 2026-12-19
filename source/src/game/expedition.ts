export const combinations = [
  { id:'storm', pair:['boltArrow','ricochetArrow'], name:'Грозовая цепь', effect:'Рикошет возвращает 35% атаки первой цели. Раз в 1,5 с.' },
  { id:'ice', pair:['frostArrow','pierce'], name:'Ледокол', effect:'При заморозке осколки бьют до 3 врагов позади цели на 35% атаки. Раз в 2 с.' },
  { id:'flash', pair:['ember','poisonArrow'], name:'Вспышка', effect:'Яд и огонь взрываются на 42% атаки в радиусе 2 клеток. Раз в 3 с.' },
  { id:'stride', pair:['sole','swift'], name:'Крылатый щит', effect:'Щит после бега теперь поглощает 12 урона и держится 2 с.' },
  { id:'rush', pair:['tempo','close'], name:'Наскок', effect:'Ответный выстрел в упор наносит ещё 25% атаки. Раз в 3 с.' },
  { id:'eclipse', pair:['holyArrow','darkArrow'], name:'Затмение', effect:'Взрыв тьмы даёт щит 8 на 3 с. Раз в 6 с.' },
] as const;
export const linksFor = (taken: Set<string>, id: string) => combinations.filter(({pair:[a,b]}) =>
  (a === id && taken.has(b)) || (b === id && taken.has(a)));

export const keeperOfferRoom = 4;
export function activeBargain(deal: Bargain | undefined, node: number, extended: boolean) {
  return (extended ? node > keeperOfferRoom && node <= 9 : node === 8) ? deal : undefined;
}
export const keeperDamage = (deal?: Bargain, extended = false) =>
  deal === 'peril' ? (extended ? 1.35 : 1.25) : extended && deal === 'silence' ? 1.15 : 1;
export const keeperPulse = { interval: 3.4, warning: 1.25, radius: 1.65, damage: 25 };
export const bargains = {
  silence: { name:'Печать тишины', risk:'С комнаты 5 до конца боя с боссом: в бою нет лечения, входящий урон +15%. На привале и между боями лечение работает.', legacyRisk:'В комнате 8 нет лечения. Щиты и воскрешение работают.', reward:'Один из трёх редких предметов на выбор' },
  peril: { name:'Хрупкое золото', risk:'С комнаты 5 до конца боя с боссом: весь входящий урон +35%.', legacyRisk:'В комнате 8 входящий урон выше на 25%.', reward:'120 дополнительных монет' },
  collapse: { name:'Гул глубин', risk:'С комнаты 5 до конца боя с боссом: каждые 3,4 с обвал метит твою позицию. На выход — 1,25 с. На развилке обвалы не дублируются.', legacyRisk:'В комнате 8 каждые 4 с обвал метит твою позицию. Выйди из круга за 1,4 с.', reward:'Один из трёх предметов. Один из них эпический' },
} as const;
export type Bargain = keyof typeof bargains;
export function bargainFor(seed: number, floor: number): Bargain | undefined {
  if (floor < 3) return;
  let hash = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  hash = Math.imul(hash ^ (hash >>> 15), 0x846ca68b);
  const slot = ((hash ^ (hash >>> 16)) >>> 0) % 9;
  return (['silence','peril','collapse'] as Bargain[])[slot];
}
