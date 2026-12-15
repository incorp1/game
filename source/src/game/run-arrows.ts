export const ELEMENTS = {
  ember: { color: '#ffab6b', total: .38, duration: 1.5, interval: .5 },
  poisonArrow: { color: '#a9df77', total: .54, duration: 4.5, interval: 1.5 },
  frostArrow: { color: '#8fdbf7', damage: .10, duration: .65, cooldown: 2, bossDuration: .45, bossSpeed: .88 },
  boltArrow: { color: '#f7d46f', damage: .19, splash: .23, radius: 3, cooldown: .9, targets: 2 },
  darkArrow: { color: '#dfa3f7', damage: .44, duration: 1, cooldown: 1.8, radius: 1.8, targets: 4 },
  holyArrow: { color: '#fff0bb', damage: .30, cooldown: 1, reach: 3.5 },
} as const;

export type Element = keyof typeof ELEMENTS;
export const ELEMENT_IDS = Object.keys(ELEMENTS) as Element[];
export const ELEMENT_BOOST = 1.3;
export const ELEMENT_CRIT_CHANCE = .15;
export const ELEMENT_CRIT_POWER = 1.5;

export const ARROW_TUNING = {
  multiDelay: .14, multiDamage: .38, diagonalDamage: .42, sideDamage: .50, rearDamage: .55,
  ricochetDamage: .55, ricochetRadius: 3.5, wallDamage: .72, bankRange: 2,
  extraElementPower: .60,
} as const;

/** Углы относительно направления прицела. */
export function extraArrowPattern(perks: ReadonlySet<string>) {
  const pattern: { offset: number; damage: number }[] = [];
  const add = (id: string, damage: number, ...angles: number[]) => {
    if (perks.has(id)) for (const offset of angles) pattern.push({ offset, damage });
  };
  add('diagonalArrow', ARROW_TUNING.diagonalDamage, -Math.PI / 4, Math.PI / 4);
  add('sideArrow', ARROW_TUNING.sideDamage, -Math.PI / 2, Math.PI / 2);
  add('rearArrow', ARROW_TUNING.rearDamage, Math.PI);
  return pattern;
}
