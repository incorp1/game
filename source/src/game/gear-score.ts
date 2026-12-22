import { HEROES, heroAbilityCadence, heroAbilityScales, heroAbilityStrength, heroBuild, usesCadence } from './heroes';
import { EQUIP_SLOTS, baseOf, dodgeValue, findItem, guardValue, heroStats, itemQualityRank, slotKind, type Profile } from './model';
import { relicFraction, type RelicBonuses } from './relics';
import { returnRatio } from './weapons';
import type { GearBonus } from './gear-catalog';

// Приближённая доля времени, когда работают эффекты без постоянной характеристики.
const passives: Record<string, number> = {
  angel_locket: .075, bloodthirsty_locket: .04, agile_locket: .02,
  counterattack_charm: .03, piercer_locket: .025, phantom_cloak: .025,
  vest_of_dexterity: .018, void_robe: .025, vilebat_ring: .018,
  frozen_bracelet: .025, invincible_bracelet: .04, quickshot_bracelet: .035,
  blazing_bracelet: .02, split_bracelet: .035, thunder_bracelet: .025,
  shield_bracelet: .035, 'ss-armor': .07, 'ss-bracelet': .06,
  's-0-4': .04, 's-1-1': .04, 's-1-3': .04,
};

function equipmentUtility(p: Profile) {
  const seen = new Set<string>();
  let utility = 0;
  for (const slot of EQUIP_SLOTS) {
    const item = findItem(p, p.equip[slot]);
    if (!item || seen.has(item.id) || baseOf(item.base)?.slot !== slotKind(slot)) continue;
    seen.add(item.id);
    const rank = Math.max(0, itemQualityRank(item));
    // Небольшая премия за ступень: основные параметры уже входят в heroStats.
    utility += .003 * rank + (passives[item.base] ?? 0) * (1 + .05 * rank);
    if (item.base === 'golden_chestplate' && rank >= 7) utility += rank >= 13 ? .07 : .05;
    if (item.base === 'shadow_robe' && rank >= 7) utility += rank >= 13 ? .048 : .03;
    if (item.base === 'bulletproof_locket') utility += rank >= 7 ? .036 : .012;
    if (item.base === 'iron_locket') utility += .006;
    if (slot === 'weapon' && item.base !== 'bow') utility += .02 + .01 * Math.floor(rank / 3);
  }
  return utility;
}

/** Оценка постоянной сборки, без случайных карт, временных состояний и выбранного этажа. */
export function gearScore(p: Profile, st = heroStats(p)) {
  const t = p.attr;
  const g = (key: GearBonus) => st.gear?.[key] ?? 0;
  const r = (key: keyof RelicBonuses) => relicFraction(st.relic, key);
  const hero = heroBuild(p, p.activeHero);
  const kind = HEROES[hero.id].kind;
  const cadence = usesCadence(kind) ? 4 / heroAbilityCadence(hero) : 1;
  // Оценка личного навыка на смешанной арене; базовые параметры уже в st.
  const skill = (1 + .10 * cadence * (heroAbilityScales(hero.id) ? heroAbilityStrength(hero) : 1)) / 1.10 - 1;

  // Типовой этаж: 50% урона по обычным врагам, 15% по элите, 35% по боссу.
  const target = (bonus: (key: 'mob'|'elite'|'boss'|'air'|'ground'|'ranged'|'melee') => number) =>
    .50 * bonus('mob') + .15 * bonus('elite') + .35 * bonus('boss') +
    .15 * bonus('air') + .85 * bonus('ground') + .50 * (bonus('ranged') + bonus('melee'));
  const conditional = .22 * r('afterHeart') + .65 * r('afterKill') + .45 * r('afterHit') +
    .60 * (1 - (1 - st.crit) ** 12) * r('afterCrit');
  const elements = .02 * t.rune + r('skill') + Math.min(.6, g('magic') +
    (g('frostArrow') + g('ember') + g('boltArrow') + g('poisonArrow') + g('darkArrow') + g('holyArrow')) / 6);
  // При движении часть обратных проходов не задевает исходную цель.
  const rank = st.weaponRank ?? 0;
  const flight = st.weapon === 'boomerang' ? (1 + .65 * returnRatio(rank)) * (rank >= 5 ? 1.04 : 1) * (rank >= 13 ? 1.10 : rank >= 7 ? 1.06 : 1) : 1;
  const damage = flight * st.dmg / st.period * st.accuracy * (1 + st.crit * (st.critPower - 1)) *
    (1 + Math.min(.16, target(r) + .20 * r('first'))) * (1 + conditional) *
    (1 + Math.min(.30, target(g) + .30 * g('human'))) * (1 + .20 * g('fullHealth') + .25 * g('closeHit')) *
    (1 + .20 * elements + skill + .08 * t.glory);

  // 60% входящего урона — снаряды, 30% — касания, остальное — зоны.
  const guard = guardValue(g('guard') + .60 * g('projectile') + .30 * g('contact') +
    .65 * g('front') + .35 * g('rear') + .85 * g('groundGuard') + .15 * g('airGuard') +
    .50 * (g('meleeGuard') + g('rangedGuard')) + .50 * g('mobGuard') + .35 * g('bossGuard'));
  const relicGuard = Math.min(.16, r('guard') + .60 * r('projectile') + .30 * r('contact'));
  const dodge = dodgeValue((st.rawDodge ?? st.dodge) + .45 * g('movingDodge'));
  const incoming = Math.max(.55, 100 / (100 + st.armor)) * (1 - dodge) * (1 - guard) *
    (1 - relicGuard) * (1 - .55 * .006 * t.block) * (1 - .30 * .01 * t.contact);
  const hearts = Math.min(1.4, 1 + r('heartDrop') + g('heart')) *
    (1 + .02 * t.recovery + g('heal') + r('heal') + r('redHeal'));
  const survival = st.maxHp / incoming * (1 + .20 * (hearts - 1) + .015 * t.inspire);
  const economy = .02 * t.patrol + r('gold') + r('xp') + r('gearDrop') + Math.min(.25, g('coins')) + g('xp');
  const utility = 1 + equipmentUtility(p) + .035 * st.named.length + .06 * economy +
    .30 * (st.moveMul - 1) + .10 * (st.range / 9 - 1) + .05 * (st.arrowSpeed / 12 - 1);
  // Эталон: 120 здоровья, 1% уклонения, 40 урона/с, 85% точности и 2% крита ×1,35.
  const offense = damage / (40 * .85 * 1.007);
  const defense = survival / (120 / .99);
  return Math.round(1000 * offense ** .55 * defense ** .45 * utility);
}
