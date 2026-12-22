import type { HeroBuild, HeroId } from './heroes';
import type { Profile } from './model';

// У каждого героя четыре направления. Две ступени каждого направления
// дают одинаковый суммарный вклад независимо от редкости и порядка открытия.
const rewards = {
  attack: ['Атака', 0.35, '%'], health: ['Здоровье', 0.55, '%'],
  rate: ['Темп стрельбы', 0.25, '%'], armor: ['Защита', 0.45, ''],
  critPower: ['Сила крита', 1.5, ' п. п.'], arrow: ['Скорость стрел', 0.5, '%'],
  heal: ['Лечение', 0.4, '%'], element: ['Урон стихий', 0.55, '%'],
} as const;
type Stat = keyof typeof rewards;
const paths = {
  hunter: ['attack','arrow','health','critPower'],
  keeper: ['health','heal','rate','armor'],
  mystic: ['element','attack','armor','heal'],
  storm: ['rate','critPower','element','arrow'],
} as const;
const path: Record<HeroId, keyof typeof paths> = {
  atreus:'hunter', urasil:'mystic', phoren:'storm', taranis:'storm',
  helix:'hunter', meowgik:'hunter', shari:'keeper', ayana:'mystic', onir:'mystic',
  rolla:'keeper', bonnie:'hunter', sylvan:'storm', shade:'storm', ophelia:'mystic',
  ryan:'keeper', lina:'storm', aquea:'keeper', shingen:'hunter', gugu:'keeper', iris:'hunter',
  blazo:'mystic', melinda:'hunter', elaine:'keeper', bobo:'keeper', stella:'storm', taiga:'mystic',
  wukong:'hunter', dragongirl:'mystic', zeus:'storm', raidara:'storm', kingarthur:'keeper', athena:'mystic',
};
const steps = [20, 50, 90, 140, 2, 4, 6, 8];
function milestones(id: HeroId, offset: number) {
  const pool = paths[path[id]];
  return steps.map((at, index) => {
    const star = index >= 4;
    const stat = pool[(offset + index + (star ? 2 : 0)) % 4];
    const [label, value, unit] = rewards[stat];
    const amount = value * (star ? 1.2 : 1);
    return { at, star, stat, amount, title: star ? `${at} ★` : `Ур. ${at}`,
      text: `${label} +${amount.toLocaleString('ru-RU', {maximumFractionDigits:2})}${unit}` };
  });
}
export const tracks = Object.fromEntries((Object.keys(path) as HeroId[]).map((id, i) => [id, milestones(id, i)])) as Record<HeroId,ReturnType<typeof milestones>>;
export function rewardsFor(build: HeroBuild, open: boolean) {
  return tracks[build.id].map(step => ({...step, earned: open && (step.star ? build.rank - 1 : build.level ?? 1) >= step.at}));
}
export function collectionStats(p: Profile) {
  const total: Record<Stat,number> = { attack:0,health:0,rate:0,armor:0,critPower:0,arrow:0,heal:0,element:0 };
  const entries = p.heroArchive?.entries;
  if (entries) for (const id of Object.keys(entries) as HeroId[]) {
    const h = entries[id];
    if (!h?.open || !tracks[id]) continue;
    for (const step of tracks[id]) {
      if ((step.star ? h.rank - 1 : h.level ?? 1) >= step.at) total[step.stat] += step.amount;
    }
  }
  for (const key of Object.keys(total) as Stat[]) total[key] = Math.round(total[key]*100) / (key === 'armor' ? 100 : 10000);
  return total;
}
