export type Route = 'standard' | 'heroic' | 'epic';
export type RunRoute = Route | 'ricochet' | 'siege';

export const ROUTES = {
  standard: { name: 'Обычный', risk: 'Базовый' },
  heroic: { name: 'Героический', risk: 'Враги заходят сбоку. Бей босса после атаки.' },
  epic: { name: 'Эпический', risk: 'Не стой под меткой. Босс ставит 2 круга подряд.' },
} as const;
export const routeName = (route: RunRoute) => route === 'ricochet' ? 'Каменное эхо' : route === 'siege' ? 'Осада' : ROUTES[route].name;

export const COMBAT_BALANCE = {
  standard: { hp: 1, bossHp: 1, damage: 1, speed: 1, radius: 1, cooldown: 1, hazard: 1, projectile: 1, extra: 0 },
  heroic: { hp: 1.35, bossHp: 1.25, damage: 1.25, speed: 1.10, radius: 1.13, cooldown: .90, hazard: 1.08, projectile: 1.06, extra: 1 },
  epic: { hp: 1.75, bossHp: 1.55, damage: 1.50, speed: 1.18, radius: 1.22, cooldown: .80, hazard: 1.16, projectile: 1.12, extra: 2 },
} as const;
export const combatBalance = (route?: RunRoute) => COMBAT_BALANCE[route === 'heroic' || route === 'epic' ? route : 'standard'];

export function roomPopulation(depth: number, route?: RunRoute) {
  const base = depth <= 5 ? 5 : depth <= 15 ? 6 : depth <= 30 ? 7 : depth <= 50 ? 8 : depth <= 75 ? 9 : 10;
  return base + combatBalance(route).extra;
}

const normalRewards = { coins: 1, xp: 0, equipment: 1, items: 1, epicPoints: 0, marks: 1, stones: 0 };
export const ROUTE_REWARDS = {
  standard: normalRewards,
  heroic: { coins: 1.8, xp: 25, equipment: 1.8, items: 1.4, epicPoints: 6.8, marks: 2, stones: 1 },
  epic: { coins: 3.2, xp: 55, equipment: 3.2, items: 1.9, epicPoints: 16.8, marks: 3, stones: 3 },
  ricochet: { ...normalRewards, equipment: 1.25, stones: 1 },
  siege: { ...normalRewards, equipment: 1.5, stones: 1 },
} as const;
export const relicDifficulty = (route: RunRoute) => route === 'epic' || route === 'siege' ? 2 : route === 'standard' ? 0 : 1;
