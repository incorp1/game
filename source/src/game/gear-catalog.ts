export const GEAR_SLOTS = ['weapon', 'armor', 'ring', 'amulet', 'bracelet'] as const;
export type GearSlot = typeof GEAR_SLOTS[number];
export type GearBonus = 'baseStat' | 'fullHealth' | 'closeHit' | 'hp' | 'rate' | 'crit' | 'dodge' | 'guard' | 'projectile' | 'contact' | 'critPower' | 'attack' | 'heal' | 'heart' | 'coins' | 'xp' | 'speed' | 'arrow' | 'ground' | 'air' | 'melee' | 'ranged' | 'mob' | 'boss' | 'elite' | 'frostArrow' | 'ember' | 'boltArrow' | 'poisonArrow' | 'darkArrow' | 'holyArrow' | 'front' | 'rear' | 'groundGuard' | 'airGuard' | 'meleeGuard' | 'rangedGuard' | 'mobGuard' | 'bossGuard' | 'human' | 'magic' | 'movingDodge';
export type GearEffect = readonly [quality: number, bonus: GearBonus, value: number];
export const GEAR_LABEL: Record<GearBonus, string> = {
  baseStat: 'базовый параметр предмета', fullHealth: 'урон по целям с полным здоровьем', closeHit: 'урон ближних атак',
  hp: 'максимум здоровья', rate: 'темп стрельбы', crit: 'шанс крита', dodge: 'уворот', guard: 'сопротивление урону', projectile: 'защита от снарядов', contact: 'защита от столкновений',
  critPower: 'сила крита', attack: 'атака', heal: 'лечение сердцем', heart: 'относительный шанс сердца', coins: 'монеты за этаж', xp: 'опыт за этаж', speed: 'скорость бега', arrow: 'скорость стрел',
  ground: 'урон наземным', air: 'урон летающим', melee: 'урон ближним врагам', ranged: 'урон дальним врагам', mob: 'урон обычным врагам', boss: 'урон боссам', elite: 'урон элите', frostArrow: 'урон льдом', ember: 'урон огнём', boltArrow: 'урон грозой', poisonArrow: 'урон ядом', darkArrow: 'урон тьмой', holyArrow: 'урон светом', front: 'защита спереди', rear: 'защита сзади', groundGuard: 'защита от наземных', airGuard: 'защита от летающих', meleeGuard: 'защита от ближних врагов', rangedGuard: 'защита от дальних врагов', mobGuard: 'защита от обычных врагов', bossGuard: 'защита от боссов', human: 'урон человекоподобным врагам', magic: 'урон стихий', movingDodge: 'уворот в движении',
};
const ringGold: GearEffect[] = [[3, 'coins', .10], [10, 'coins', .05]];
const armorHeart: GearEffect = [2, 'heal', .20];
const armorHP: GearEffect = [11, 'hp', .10];
const locketHP: GearEffect = [4, 'hp', .04];
const locketRest: GearEffect[] = [[3, 'heart', .30], [10, 'heart', .10], [11, 'heal', .30]];
const elementWrist: GearEffect[] = [[3, 'critPower', .15], [4, 'attack', .04], [10, 'critPower', .05], [11, 'attack', .08]];
const ring = (id: string, name: string, kind: GearBonus, effects: GearEffect[]) => ({ id, name, slot: 'ring' as const, effects: [[0, kind, .04], ...effects] as GearEffect[] });
const armor = (id: string, name: string, effects: GearEffect[], traits: string[] = []) => ({ id, name, slot: 'armor' as const, armor: 6, effects, traits });
const amulet = (id: string, name: string, effects: GearEffect[], trait: string) => ({ id, name, slot: 'amulet' as const, hp: 6, effects: [locketHP, ...effects], traits: [trait] });
const wrist = (id: string, name: string, effects: GearEffect[], trait: string) => ({ id, name, slot: 'bracelet' as const, effects, traits: [trait] });
export const ARCHERO_GEAR = [
  ring('bear_ring', 'Кольцо медведя', 'ground', [[2, 'hp', .05], ...ringGold, [4, 'frostArrow', .18], [8, 'groundGuard', .07], [11, 'ground', .10], [14, 'groundGuard', .05], [15, 'ember', .05]]),
  ring('falcon_ring', 'Кольцо сокола', 'air', [[2, 'rate', .05], [8, 'rate', .03], [14, 'rate', .02], ...ringGold, [4, 'darkArrow', .12], [8, 'airGuard', .07], [11, 'air', .10], [14, 'airGuard', .05], [15, 'frostArrow', .40]]),
  ring('wolf_ring', 'Кольцо волка', 'melee', [[2, 'crit', .05], ...ringGold, [4, 'ember', .12], [8, 'meleeGuard', .07], [11, 'melee', .10], [14, 'meleeGuard', .05], [15, 'boltArrow', .15]]),
  ring('serpent_ring', 'Кольцо змеи', 'ranged', [[2, 'dodge', .07], ...ringGold, [4, 'poisonArrow', .14], [8, 'rangedGuard', .07], [11, 'ranged', .10], [14, 'rangedGuard', .05], [15, 'poisonArrow', .25]]),
  ring('bull_ring', 'Кольцо быка', 'mob', [[2, 'guard', .075], ...ringGold, [4, 'boltArrow', .07], [8, 'mobGuard', .05], [11, 'mob', .10], [14, 'mobGuard', .02], [15, 'melee', .03]]),
  ring('lion_ring', 'Кольцо льва', 'boss', [[2, 'critPower', .20], [3, 'attack', .05], [4, 'holyArrow', .08], [8, 'bossGuard', .05], [11, 'boss', .10], [14, 'bossGuard', .02], [15, 'ranged', .04]]),
  ring('dragon_ring', 'Кольцо дракона', 'elite', [[2, 'projectile', .09], [3, 'crit', .045], [4, 'magic', .20], [8, 'human', .15], [10, 'crit', .02], [11, 'elite', .12], [14, 'human', .07], [15, 'speed', .03]]),
  { ...ring('vilebat_ring', 'Кольцо летучей мыши', 'mob', [[2, 'heal', .20], [4, 'heart', .20], [8, 'contact', .15], [11, 'mob', .10], [14, 'contact', .07]]), traits: ['С эпического: убийство обычного врага или элиты лечит на 0,7% макс. HP. Когда здоровье босса впервые падает до 50% или ниже — на 7% макс. HP один раз за комнату. С мифического +2 — 0,9% и 10%, на Хаосе — 1,2% и 13,3%. Лечит только лучшее кольцо, остальные бонусы складываются.'] },
  amulet('agile_locket', 'Амулет ловкости', [...locketRest, [8, 'dodge', .06], [14, 'dodge', .03], [15, 'movingDodge', .15]], 'При здоровье ниже 20%: +8 п. п. уворота (с мифического — +24).'),
  amulet('iron_locket', 'Железный амулет', [...locketRest, [3, 'contact', .04], [8, 'contact', .08], [14, 'contact', .04], [15, 'closeHit', .15]], 'При здоровье ниже 20%: −15% урона от столкновений. С мифического — −32% при HP ниже 30%.'),
  amulet('angel_locket', 'Амулет ангела', [...locketRest, [8, 'hp', .05], [15, 'guard', .05]], 'После воскрешения героя, если оно есть, один раз за поход: 20% шанса выжить с 1 HP и 1,5 с неуязвимости; с мифического — 35% и 4 с.'),
  amulet('bulletproof_locket', 'Амулет защиты от снарядов', [...locketRest, [8, 'projectile', .08], [14, 'projectile', .04], [15, 'rate', .06]], 'При здоровье ниже 20%: −10% урона от снарядов; с мифического — −30% при HP ниже 25%.'),
  amulet('piercer_locket', 'Амулет проникновения', [[2, 'speed', .03], [15, 'guard', .05], [3, 'heart', .20], [8, 'speed', .03], [10, 'heart', .08], [11, 'heal', .20], [14, 'speed', .02]], 'При здоровье ниже 30% (с мифического — 45%) стрелы проходят сквозь укрытия.'),
  amulet('bloodthirsty_locket', 'Амулет кровожадности', [[2, 'mob', .05], [15, 'attack', .06], [3, 'heart', .20], [10, 'heart', .08], [11, 'heal', .20]], 'При здоровье ниже 16% убийства лечат на 2% HP. С мифического порог — 27%, а лечение за убийства на 20% сильнее.'),
  amulet('counterattack_charm', 'Амулет контратаки', [[0, 'guard', .025], [15, 'attack', .06]], 'С эпического: каждое подобранное сердце усиливает лечение сердцами на 10%, до 100% за комнату. Получив урон в течение 2 с после основного попадания, с шансом 30% отвечает атаковавшему врагу на 100% атаки. С мифического урон ответа боссу +120%; с Историй титанов шанс — 45%.'),
  armor('golden_chestplate', 'Золотой нагрудник', [[0, 'guard', .05], armorHeart, armorHP], ['С эпического: основное попадание с дистанции до 2,5 клетки поджигает цель на 24% атаки и до двух соседей в 1,5 клетки на 12%. Откат 1,5 с. С мифического после окончания неуязвимости от урона на 2 с отдельно включается сопротивление 25%, с Историй титанов +3 — 30%.']),
  armor('vest_of_dexterity', 'Жилет ловкости', [[0, 'dodge', .07], armorHeart, [8, 'movingDodge', .15], armorHP, [14, 'movingDodge', .075]], ['С эпического: основное попадание ближе 4 клеток вызывает разряд на 44% атаки (с мифического +2 — 60%). Не чаще раза в 2 с.']),
  armor('phantom_cloak', 'Призрачный плащ', [[0, 'projectile', .10], armorHeart, armorHP], ['С эпического: раз в 2 с при получении урона замораживает обидчика. В течение 2 с после основного попадания также отвечает на 90% атаки, с мифического +2 — 125%. С мифического замороженные цели получают на 10% больше урона, с Историй титанов +3 — на 15%.']),
  armor('void_robe', 'Одеяние пустоты', [[0, 'contact', .10], armorHeart, [8, 'heal', .10], armorHP, [14, 'heal', .10]], ['С эпического: раз в 2 с основное попадание наносит цели дополнительно 30% атаки ядом, с мифического +2 — 40%; до двух соседей в 3 клетках получают половину.']),
  armor('bright_robe', 'Светлое одеяние', [[0, 'front', .12], [2, 'xp', .25], [3, 'hp', .06], [8, 'heart', .10], [10, 'hp', .025], [11, 'hp', .12], [14, 'heart', .10]]),
  armor('shadow_robe', 'Тёмное одеяние', [[0, 'rear', .20], [2, 'hp', .07], [11, 'hp', .12]], ['С эпического: раз в 3 с основное попадание наносит цели 54% атаки тьмой, с мифического +2 — 72%. Один сосед в радиусе 2 клеток получает половину. С мифического при пяти врагах сопротивление +10%, с Историй титанов +3 — +16%.']),
  wrist('frozen_bracelet', 'Ледяной браслет', [...elementWrist, [8, 'frostArrow', .30], [14, 'frostArrow', .15]], 'Первое основное попадание и далее раз в 5 с при попадании замораживает цель.'),
  wrist('thunder_bracelet', 'Грозовой браслет', [...elementWrist, [8, 'boltArrow', .30], [14, 'boltArrow', .15]], 'Первое основное попадание и далее раз в 5 с при попадании запускает грозовой разряд.'),
  wrist('blazing_bracelet', 'Огненный браслет', [...elementWrist, [8, 'ember', .30], [14, 'ember', .15]], 'Первое основное попадание и далее раз в 5 с при попадании поджигает цель.'),
  wrist('split_bracelet', 'Браслет двойника', elementWrist.filter((effect) => effect[0] !== 4), 'Первый и далее каждый четвёртый выстрел дают дополнительный снаряд на 32% урона. С легендарного урон копии +15%; с мифического он также растёт при потере HP.'),
  wrist('invincible_bracelet', 'Браслет неуязвимости', [[3, 'attack', .06], [10, 'attack', .02], [11, 'attack', .10]], 'В начале комнаты даёт 1,5 с неуязвимости. С мифического — 3,5 с и +30 п. п. силы крита на это время; с Историй титанов +3 — +55 п. п. На Хаосе в это время темп +21%.'),
  wrist('quickshot_bracelet', 'Браслет скорострельности', [[3, 'attack', .06], [4, 'arrow', .06], [8, 'arrow', .10], [10, 'attack', .02], [11, 'attack', .10], [14, 'arrow', .05]], 'Первые 1,5 с комнаты интервал выстрелов короче на 20%; с мифического разгон длится 3,5 с.'),
  wrist('shield_bracelet', 'Браслет щита', [[3, 'attack', .07], [10, 'attack', .02], [11, 'attack', .12]], 'В начале комнаты даёт щит 8% макс. HP (минимум 10) на 2,5 с; с легендарного — 10% (минимум 12,5), с мифического — на 4 с. С мифического криты могут дать дополнительный щит.'),
];

// Усиливается только собственный параметр предмета, а не итоговая характеристика героя.
const finalTraits: Record<string, GearEffect> = {
  golden_chestplate: [15, 'contact', .08], vest_of_dexterity: [15, 'speed', .05],
  phantom_cloak: [15, 'projectile', .07], void_robe: [15, 'poisonArrow', .35],
  bright_robe: [15, 'heal', .25], shadow_robe: [15, 'darkArrow', .30],
  frozen_bracelet: [15, 'dodge', .04], thunder_bracelet: [15, 'crit', .035],
  blazing_bracelet: [15, 'boss', .08], quickshot_bracelet: [15, 'rate', .06],
};
for (const item of ARCHERO_GEAR) {
  if (finalTraits[item.id]) item.effects.push(finalTraits[item.id]);
  item.effects = [...item.effects, [9, 'baseStat', .05], [12, 'baseStat', .10], [13, 'baseStat', .10]];
}

export function gearEffectText([, key, value]: GearEffect) {
  return `${value >= 0 ? '+' : '−'}${Number((Math.abs(value) * 100).toFixed(2)).toLocaleString('ru-RU')}${['crit', 'dodge', 'critPower', 'movingDodge'].includes(key) ? ' п. п.' : '%'} · ${GEAR_LABEL[key]}`;
}
