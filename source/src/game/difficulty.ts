export type Route = 'standard' | 'heroic' | 'epic';
export type RunRoute = Route | 'ricochet' | 'siege';

export const ROUTES = {
  standard: { name: 'Обычный', risk: 'Знакомые комнаты' },
  heroic: { name: 'Героический', risk: 'Ближние враги обходят с фланга. Босса выгоднее бить после атаки.' },
  epic: { name: 'Эпический', risk: 'Аура метит стоящего героя. На боссе выходи из двух кругов подряд.' },
} as const;
export const routeName = (route: RunRoute) => route === 'ricochet' ? 'Каменное эхо' : route === 'siege' ? 'Осада' : ROUTES[route].name;

const NORMAL = { hp: 1, damage: 1, speed: 1, auraHp: 1, radius: 1, auraDamage: 1, auraSpeed: 1, armor: 1, cooldown: 1, hazard: 1, projectile: 1 };
export const COMBAT_BALANCE = {
  standard: NORMAL,
  heroic: { hp: 1.20, damage: 1.10, speed: 1.04, auraHp: 1.18, radius: 1.13, auraDamage: 1.09, auraSpeed: 1.07, armor: .94, cooldown: .91, hazard: 1.08, projectile: 1.08 },
  epic: { hp: 1.43, damage: 1.23, speed: 1.09, auraHp: 1.24, radius: 1.22, auraDamage: 1.15, auraSpeed: 1.12, armor: .89, cooldown: .82, hazard: 1.16, projectile: 1.15 },
} as const;
export const combatBalance = (route?: RunRoute) => route === 'heroic' || route === 'epic' ? COMBAT_BALANCE[route] : NORMAL;

export const ROUTE_BOSS_BONUS = {
  standard: { coins: 0, ore: 0, dust: 0, pages: 0, xp: 0, scroll: 0 },
  heroic: { coins: 30, ore: 2, dust: 1, pages: 1, xp: 25, scroll: .10 },
  epic: { coins: 65, ore: 5, dust: 3, pages: 2, xp: 55, scroll: .20 },
  ricochet: { coins: 0, ore: 3, dust: 2, pages: 0, xp: 0, scroll: 0 },
  siege: { coins: 0, ore: 5, dust: 3, pages: 0, xp: 0, scroll: 0 },
} as const;
export const TROPHY_DROP = { standard: .04, heroic: .06, epic: .09, ricochet: .05, siege: .06 } as const;
export const relicDifficulty = (route: RunRoute) => route === 'epic' || route === 'siege' ? 2 : route === 'standard' ? 0 : 1;
