import * as journal from './telemetry';
import { keeperDamage, keeperPulse, linksFor, type Bargain } from './expedition';
import { arrival, paintCourt, guide }  from './court';
import type { GearBonus } from './gear-catalog';
import { ARROW_TUNING, ELEMENTS, ELEMENT_IDS, ELEMENT_BOOST, ELEMENT_CRIT_CHANCE, ELEMENT_CRIT_POWER, extraArrowPattern, type Element } from './run-arrows';
import { returnRatio, weaponRank, addCrossbowCharge, crossbowMultiplier, CROSSBOW_CHARGE_TIME, inMeleeArea, meleeArea, type MeleeWeapon, type WeaponId } from './weapons';
import { drawBuffs, drawMelee, MELEE_DURATION, PROJECTILES, type MeleeFx } from './combat-art';
import { roomPopulation, combatBalance, type RunRoute } from './difficulty';
import { HeroAbility, HEROES, HERO_IDS, heroBattleSprite, STARTER, type HeroBuild } from './heroes';
// Боевой движок: один 2D-холст, мир 12×16 клеток, фиксированный шаг 1/30 с.
import { type FightStyle, dodgeValue, guardValue, enemyDefense, dmgMulH, hpMul, BIOMES, biomeOf, lawsOf, Q_COLORS, type HeroStats, type DropVis, type Biome, type Law } from './model';
import { sfx } from './sfx';
import { RELIC_BY_ID, RELIC_RARITIES, relicFraction } from './relics';

import { INSPIRE_SECONDS, auraTimeLeft, RUN_UPGRADES, runUpgradeBonuses, TIMED_PERKS } from './run-upgrades';
import { nearestOpenPoint, nextWaypoint, type Point } from './navigation';
import { BATTLE_STONE, battleView, drawBattleBlock, drawBattleShadow, drawBattleSprite, screenToBattle, type BattleView } from './battle-view';

const SPR: Record<string, HTMLImageElement> = {};
function loadSprite(key: string, src: string) {
  if (SPR[key]) return;
  const image = new Image(); image.decoding = 'async'; image.src = src; SPR[key] = image;
}

function loadRoomSprites(spec: RoomSpec, hero: HeroBuild, weapon: string) {

  loadSprite('court', './assets/ui/floors.webp');
  const baseSprite = heroBattleSprite(hero.id);
  const equippedSprite = heroBattleSprite(hero.id, weapon);
  loadSprite(hero.id, baseSprite);
  for (const wave of spec.waves) for (const enemy of wave) loadSprite(enemy.type, `./assets/spr/iso-enemy-${enemy.type}.webp`);
  if (equippedSprite === baseSprite) return;
  loadSprite(equippedSprite, equippedSprite);
  return SPR[equippedSprite];
}
const ok = (i?: HTMLImageElement) => !!i && i.complete && i.naturalWidth > 0;
interface Pickup { x: number; y: number; vx: number; vy: number; art: { kind: 'gear'; base: string; q: number } | { kind: 'relic'; icon: number; color: string; tier: number }; age: number; got?: boolean }

export const COLS = 12, CELL = 30, W = COLS * CELL;
/** Высота мира подстраивается под экран (16–26 клеток), ширина всегда 12. */
export let ROWS = 16, H = ROWS * CELL;
export function setRows(r: number) { H = Math.floor(Math.max(16, Math.min(26, r)) * CELL); ROWS = H / CELL; }
const isBoss = (t: string) => t === 'bull' || t === 'mother' || t === 'bell';
const STEP = 1 / 30;
// Начало шага для интерполяции и проверок столкновения в относительном движении.
type RenderPosition = { x: number; y: number; prevX?: number; prevY?: number };
function snapshotPosition(p: RenderPosition) { p.prevX = p.x; p.prevY = p.y; }
const drawX = (p: RenderPosition, alpha: number) => p.x + ((p.prevX ?? p.x) - p.x) * (1 - alpha);
const drawY = (p: RenderPosition, alpha: number) => p.y + ((p.prevY ?? p.y) - p.y) * (1 - alpha);
function retain<T>(items: T[], keep: (item: T) => boolean) {
  let end = 0;
  for (const item of items) if (keep(item)) items[end++] = item;
  items.length = end;
}

import { skinOf, type Skin } from './model';
/** Отрисовка стрелы по скину — общая для боя и превью в лагере. */
export function drawArrow(g: CanvasRenderingContext2D, x: number, y: number, ang: number, s: Skin, crit = false) {
  const c = crit ? '#f2b544' : s.c, cs = Math.cos(ang), sn = Math.sin(ang);
  if (s.shape === 'line') { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x - cs * 10, y - sn * 10); g.stroke(); return; }
  g.save(); g.translate(x, y); g.rotate(ang);
  g.globalAlpha = 0.3; g.fillStyle = s.c; g.beginPath(); g.ellipse(-8, 0, 14, 4, 0, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
  g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(-13, 0); g.stroke();
  g.fillStyle = s.c2;
  if (s.shape === 'feather') { g.fillStyle = s.c; g.beginPath(); g.moveTo(-9, 0); g.lineTo(-14, -4); g.lineTo(-12, 0); g.lineTo(-14, 4); g.closePath(); g.fill(); g.fillStyle = s.c2; g.beginPath(); g.moveTo(2, 0); g.lineTo(-3, -2.5); g.lineTo(-3, 2.5); g.fill(); }
  else if (s.shape === 'frost') { g.beginPath(); g.moveTo(4, 0); g.lineTo(-1, -3.5); g.lineTo(-3, 0); g.lineTo(-1, 3.5); g.closePath(); g.fill(); }
  else if (s.shape === 'flame') { g.fillStyle = '#ffd36b'; g.beginPath(); g.arc(0, 0, 3.5, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,138,61,0.6)'; g.beginPath(); g.moveTo(-2, -3); g.quadraticCurveTo(-12, 0, -2, 3); g.fill(); }
  else if (s.shape === 'bolt') { g.lineWidth = 3; g.strokeStyle = s.c2; g.beginPath(); g.moveTo(3, 0); g.lineTo(-10, 0); g.stroke(); g.beginPath(); g.moveTo(5, 0); g.lineTo(-1, -3.5); g.lineTo(-1, 3.5); g.fill(); }
  else { g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 1.8 : 4.5, a = (i / 10) * Math.PI * 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); }
  g.restore();
}
export type EType = 'salt' | 'moth' | 'watcher' | 'root' | 'binder' | 'bull' | 'mother' | 'copper' | 'bell';
export const ENEMY_BASE_HP: Record<EType, number> = { salt: 60, moth: 45, watcher: 90, root: 75, binder: 90, bull: 960, mother: 880, copper: 80, bell: 1040 };
export const ENAMES: Record<EType, string> = {
  salt: 'Солевик', moth: 'Мольписец', watcher: 'Щитоносец', root: 'Корневик', binder: 'Переплётчик', bull: BIOMES.salt.boss, mother: BIOMES.archive.boss, copper: 'Медник', bell: BIOMES.bronze.boss,
};
export function motherThreshold(route?: RunRoute) {
  return route === 'epic' ? .60 : route === 'heroic' ? .50 : .40;
}
export const ATTACK_NAMES: Record<string, string> = {
  bellHammer: 'Удар молота Бронтара', junctionPulse: 'Обвал', singleMark: 'Метка ауры', epicMark: 'Разлом ауры',
  contact: 'Касание врага', bossContact: 'Касание босса',
  salt: 'Кирка Солевика', moth: 'Чернильная капля', watcher: 'Рывок Щитоносца', root: 'Корень из-под пола',
  chime: 'Волна Камертона', motherFan: 'Пепельный веер Морвейны', motherRoot: 'Корни Морвейны', leafTrap: 'Лист-ловушка', bullFeint: 'Ложный рывок Варкана', bullCharge: 'Рывок Варкана', bullStomp: 'Топот Варкана', bullBack: 'Обратный рывок Варкана', echo: 'Эхо элиты', copper: 'Рикошет Медника', bellToll: 'Звон Бронтара',
};
export const LESSONS: Record<string, string> = {
  singleMark: 'Одна метка фиксируется под ногами. Шагни за контур и стреляй.',
  epicMark: 'Круг фиксирует твою позицию. Выйди из него и не останавливайся, пока босс не поставит вторую метку.',
  junctionPulse: 'Выйди из заштрихованного круга, затем остановись для выстрела.',
  contact: 'Держи дистанцию: активные враги наносят урон при касании.',
  bossContact: 'Не подходи вплотную к боссу, даже когда он не атакует. Оглушённые враги безопасны при касании.',
  salt: 'Солевик поднимает кирку на 0,6 с. Сделай шаг назад — и у тебя 0,9 с на выстрел.',
  moth: 'Мольписец фиксирует направление при раскрытии крыльев. Уходи вбок, а не назад, или прячься за колонну.',
  watcher: 'Щитоносец фиксирует полосу за 0,85 с. Шагни вбок или укройся за опорой — от столкновения он уязвим 1,5 с.',
  root: 'Корневик фиксирует круг под тобой или впереди. Короткий шаг в сторону, не беги через весь зал.',
  binder: 'Лечит раненых, под ударами — себя. Каждый третий раз лечит до трёх целей. Пересеки любую нить, чтобы сорвать лечение и получить щит 10 на 3 с.',
  motherFan: 'Морвейна раскрывает листы-укрытия. В ярости выпускает второй веер с новым прицелом: останься за листом или смени сторону.',
  motherRoot: 'Если два круга появились вместе, уходи поперёк линии между ними. Двигайся до последней отметки, затем используй паузу для выстрелов.',
  leafTrap: 'Лист с трещиной исчезает до веера. Выбери другой или отойди от круга.',
  bullFeint: 'Вместо рывка Варкан метит пол. Выйди из круга и приготовься к топоту.',
  bullCharge: 'Варкан фиксирует линию за 1 с. Встань за опору — он застрянет на 1,8 с.',
  chime: 'Зелёный луч Камертона указывает на проход в волне.',
  bullStomp: 'В кольце топота есть разрыв шириной 2 клетки — он отмечен лучом заранее.',
  bullBack: 'Если к концу первого рывка осталось не более 50% HP, Варкан идёт назад по фиолетовой полосе. После второго — топот.',
  echo: 'Эхо повторяет атаку элиты через 1,3 с по штрихованному следу. Не возвращайся в него.',
  copper: 'Яркие отрезки показывают путь после отскока. С эпической аурой Медник отражает выстрел дважды.',
  bellToll: 'Зелёная полоса безопасна. Если видишь стрелку, сместись по ней после первого удара. После серии Бронтар снова идёт за тобой и отмечает удар молотом — не стой на месте.',
  bellHammer: 'Бронтар фиксирует круг удара заранее. Выйди из отметки и используй передышку, чтобы выстрелить.',
};

type Specialty = 'sculptor' | 'ink' | 'chime';
export interface Rect { x: number; y: number; w: number; h: number; hp?: number; leaf?: boolean; expires?: number; cracked?: boolean }
export interface RoomSpec {
  reinforcement?: boolean;
  challenge?: true;
  challengeVersion?: 2;
  kind: 'fight' | 'elite' | 'boss'; node: number; horizon: number;
  plan?: 'classic' | 'alternate'; bargain?: Bargain; extendedDeal?: boolean;
  scenario?: 'vein'|'siege'|'ambush'|'intercept'|'shatter'|'duel'|'trial';
  style?: FightStyle; victories?: number; empowered?: string; staged?: boolean; waves: { role?: Specialty; type: EType; mod?: 'echo' | 'sealed'; x?: number; y?: number }[][]; pillars: Rect[]; route?: RunRoute; seed?: number; name?: string;
}

type Trick = 'sprint' | 'sidestep' | 'cutoff' | 'lead' | 'retreat' | 'bank' | 'pair' | 'rebound' | 'fan' | 'pulse';
interface Maneuver {
  kind: Trick; dx: number; dy: number; duration: number; elapsed: number;
  wait: number; fired: number; angle: number;
}
interface Enemy extends RenderPosition {
  impulse?: { dx: number; dy: number; left: number; strength: number };
  impactUntil?: number;
  verdict?: number;
  maneuver?: Maneuver;
  lastTrick?: Trick;
  nextRoll?: number;
  pendingTrick?: Trick;
  exposedByDash?: number;
  guardUntil?: number;
  role?: Specialty;
  cast?: { x: number; y: number; until: number };
  aura?: boolean;
  elemental?: Partial<Record<Element, number>>;
  burns?: { id: 'ember' | 'poisonArrow'; next: number; remaining: number; damage: number }[];
  frostUntil?: number;
  darkUntil?: number;
  exposedUntil?: number;
  exposureStacks?: number;
  tacticAt?: number; windowUntil?: number;
  id: number; type: EType; x: number; y: number; r: number; hp: number; max: number;
  windup?: number; spawnTime?: number; st: 'spawn' | 'pos' | 'sig' | 'atk' | 'rec' | 'stun'; t: number; cd: number;
  fx: number; fy: number; dash: number; mod?: 'echo' | 'sealed'; elite: boolean;
  nav?: { point: Point; goal: Point; t: number; pillars: Rect[] };
  shield: number; attacks: number; dot: number; dotT: number;
  flash?: number; reverse?: boolean; charges: number; back: boolean; ax: number; ay: number; hitHero: boolean; slow: number; link: number; healTargets?: number[]; threatenedUntil?: number; passUntil?: number;
}
type ElementBurst = 'boltArrow' | 'darkArrow' | 'holyArrow';
interface Arrow { returning?: boolean; outward?: number; struck?: number; origin?: Enemy; rush?: boolean; x: number; y: number; vx: number; vy: number; dist: number; dmg: number; crit: boolean; pierce: number; hit: Set<number>; target: number; ranged: number; heroBonus?: number; chargedShot?: boolean; melee?: boolean; twoHand?: boolean; passesCover?: boolean; bounce?: number; homing?: boolean; perkBounce?: boolean; ricochet?: boolean; banked?: boolean; elementalOnly?: boolean; maxRange?: number; volleyBursts?: Set<ElementBurst>; stormStrike?: boolean }
interface Shot { owner?: Enemy; x: number; y: number; vx: number; vy: number; dmg: number; src: string; bounce?: number; ribbon?: boolean }
interface Hazard { cancelled?: boolean; repeatShot?: Shot; dashLength?: number; owner?: Enemy; warn?: number; w?: number; h?: number; label?: string; kind: 'arc' | 'circle' | 'ring' | 'rect'; x: number; y: number; r: number; dir: number; half: number; t: number; dmg: number; src: string; echo?: boolean; R?: number; gap?: number; fired?: boolean; threatened?: boolean }
interface Fx { targetId?: number; slip?: number; x: number; y: number; t: number; text: string; color: string; }

export const PERK_RARITY = {
  common: { name: 'Обычное', color: '#d0c1af' }, rare: { name: 'Редкое', color: '#8fc5f6' }, epic: { name: 'Эпическое', color: '#dcb2f1' },
};
type PerkRole = 'attack' | 'defense' | 'utility';
type Perk = { id: string; name: string; desc: string; rarity: keyof typeof PERK_RARITY; role: PerkRole; icon: number; glyph?: string; tint?: string; art?: string };
export const STYLE = {
  dash: {name:'Наскок с разбега',desc:'Бег 3 с подряд → первый залп +25%'},
  focus: {name:'Твёрдая стойка',desc:'Стой 1 с → атака +24% до движения'},
  guard: {name:'Ответный щит',desc:'5-й залп: щит 6% HP на 3 с · Откат 5 с'},
} as const;
export const STYLE_ORDER:FightStyle[] = ['dash','focus','guard'];
const BASIC_PERK_BONUS = 0.05;
export const PERKS: Perk[] = [
  { id: 'force', name: 'Сила', desc: `+${BASIC_PERK_BONUS * 100}% к атаке.`, rarity: 'common', role: 'attack', icon: 0 },
  { id: 'vitality', name: 'Запас сил', desc: 'HP и максимум +5% · Залп +4%', rarity: 'common', role: 'defense', icon: 12 },
  { id: 'quick', name: 'Быстрые руки', desc: 'Темп стрельбы +3%', rarity: 'common', role: 'attack', icon: 4 },
  { id: 'padding', name: 'Подкладка', desc: 'Урон −3% · После ранения залп +25%', rarity: 'common', role: 'defense', icon: 7 },
  { id: 'bowline', name: 'Дальний выстрел', desc: 'Дальность +8%', rarity: 'common', role: 'utility', icon: 5 },
  { id: 'close', name: 'В упор', desc: 'До 3 клеток: урон стрел +18%', rarity: 'rare', role: 'attack', icon: 15 },
  { id: 'ward', name: 'Первый заслон', desc: 'На старте щит 16 на 8 с · Под щитом залп +15%', rarity: 'rare', role: 'defense', icon: 2 },
  { id: 'swift', name: 'Лёгкий шаг', desc: 'Бег +8% (лимит +15%)', rarity: 'common', role: 'utility', icon: 3 },
  { id: 'string', name: 'Тугая тетива', desc: 'Пауза между выстрелами −12%', rarity: 'rare', role: 'attack', icon: 4 },
  { id: 'pierce', name: 'Просвет', desc: 'Пробитие · Второй цели 65% урона', rarity: 'rare', role: 'attack', icon: 5 },
  { id: 'eye', name: 'Зоркий глаз', desc: 'Шанс крита +10 п. п. до лимита', rarity: 'common', role: 'attack', icon: 6 },
  { id: 'hide', name: 'Дублёная кожа', desc: 'HP и максимум +24 · При HP ≤50% залп +10%', rarity: 'rare', role: 'defense', icon: 7 },
  { id: 'ember', name: 'Огненная стрела', desc: 'Поджог: 38% атаки за 1,5 с.', rarity: 'rare', role: 'attack', icon: 8, glyph: 'flame', tint: ELEMENTS.ember.color },
  { id: 'sole', name: 'Мягкая подошва', desc: 'После 2 клеток бега остановись: щит 8 на 1 с. Раз в 4 с.', rarity: 'rare', role: 'defense', icon: 9 },
  { id: 'split', name: 'Раздвоение', desc: '2 стрелы по 65% · Навык 1 раз', rarity: 'epic', role: 'attack', icon: 10 },
  { id: 'respite', name: 'Передышка', desc: 'После боя +5% макс. HP', rarity: 'epic', role: 'defense', icon: 12 },
  { id: 'tempo', name: 'Ответный выстрел', desc: 'Бег 3 с подряд → первый выстрел +30%', rarity: 'rare', role: 'attack', icon: 14 },
  { id: 'finisher', name: 'Последняя стрела', desc: 'Враг ниже 30% HP: стрелы +40% (кроме боссов)', rarity: 'common', role: 'attack', icon: 15 },
  { id: 'multishot', name: 'Мультивыстрел', desc: 'Вторая стрела: 38% базового урона', rarity: 'epic', role: 'attack', icon: 10, glyph: 'multi' },
  { id: 'ricochetArrow', name: 'Рикошет', desc: 'Основная стрела: 1 рикошет в соседа · 55% урона', rarity: 'rare', role: 'attack', icon: 10, glyph: 'ricochet' },
  { id: 'wallBounce', name: 'Отскок', desc: 'Отскок от стены · 72% урона', rarity: 'common', role: 'attack', icon: 5, glyph: 'bounce' },
  { id: 'diagonalArrow', name: 'Диагональная стрела', desc: '2 стрелы под 45° · По 42% урона', rarity: 'common', role: 'attack', icon: 10, glyph: 'diagonal' },
  { id: 'sideArrow', name: 'Боковая стрела', desc: '2 боковые стрелы · По 50% урона', rarity: 'common', role: 'attack', icon: 10, glyph: 'side' },
  { id: 'rearArrow', name: 'Задняя стрела', desc: 'Назад · 55% урона', rarity: 'common', role: 'attack', icon: 5, glyph: 'rear' },
  { id: 'frostArrow', name: 'Ледяная стрела', desc: '10% атаки и мороз до 0,65 с. Боссы лишь замедляются.', rarity: 'rare', role: 'attack', icon: 8, glyph: 'frost', tint: ELEMENTS.frostArrow.color },
  { id: 'poisonArrow', name: 'Ядовитая стрела', desc: 'Яд: 54% атаки за 4,5 с.', rarity: 'rare', role: 'attack', icon: 8, glyph: 'poison', tint: ELEMENTS.poisonArrow.color },
  { id: 'boltArrow', name: 'Грозовая стрела', desc: '19% атаки цели и по 23% двум соседям.', rarity: 'epic', role: 'attack', icon: 8, glyph: 'bolt', tint: ELEMENTS.boltArrow.color },
  { id: 'darkArrow', name: 'Стрела тьмы', desc: 'Через 1 с взрыв по области · 44% атаки', rarity: 'rare', role: 'attack', icon: 8, glyph: 'dark', tint: ELEMENTS.darkArrow.color },
  { id: 'holyArrow', name: 'Светлая стрела', desc: '2 сквозных луча в стороны · По 30% атаки', rarity: 'rare', role: 'attack', icon: 8, glyph: 'holy', tint: ELEMENTS.holyArrow.color },
  { id: 'elementBoost', name: 'Сила стихий', desc: 'Урон стихий +30% (кроме света)', rarity: 'rare', role: 'attack', icon: 8, glyph: 'holy' },
  { id: 'elementCrit', name: 'Взрыв стихий', desc: 'Стихии: шанс 15% на ×1,5 урона (кроме света)', rarity: 'common', role: 'attack', icon: 8, glyph: 'bolt' },
  ...RUN_UPGRADES.map((upgrade) => ({ ...upgrade, art: `./assets/spr/perk-${upgrade.id}.webp` })),
  { id: 'resolve', name: 'Стойкость', desc: 'Ниже 40% HP: входящий урон −20%', rarity: 'rare', role: 'defense', icon: 2 },
];

export function perkOptions(taken: Set<string>, seed: number, node = 2, innate?: string, eyeGain = .1) {
  const random = rng(seed);
  const hasElement = (!!innate && innate !== 'holyArrow') || ELEMENT_IDS.some((id) => id !== 'holyArrow' && taken.has(id));
  const pool = PERKS.filter((p) => !taken.has(p.id) && (p.id !== 'eye' || eyeGain > 0) && (hasElement || !['elementBoost', 'elementCrit'].includes(p.id)));
  const epicChance = node >= 6 ? .28 : node >= 3 ? .18 : .09;
  const rareChance = node >= 5 ? .47 : .40;
  const pick = (choices: Perk[]) => {
    const roll = random();
    const epicAllowed = roll < epicChance && !result.some((p) => p.rarity === 'epic');
    const tiers = epicAllowed ? ['epic', 'rare', 'common'] : roll < epicChance + rareChance ? ['rare', 'common'] : ['common', 'rare'];
    const tier = tiers.find((r) => choices.some((p) => p.rarity === r)) ??
      (!result.some((p) => p.rarity === 'epic') ? 'epic' : undefined);
    const eligible = choices.filter((p) => p.rarity === tier);
    return eligible[Math.floor(random() * eligible.length)];
  };
  const result: Perk[] = [];
  for (const match of [(p: Perk) => p.role === 'attack', (p: Perk) => p.role === 'defense', () => true]) {
    const perk = pick(pool.filter((p) => !result.includes(p) && match(p))) ?? pick(pool.filter((p) => !result.includes(p)));
    if (perk) result.push(perk);
  }
  // Третья карта может завершать связку, но не вытесняет гарантированную защиту.
  if (node >= 3 && result.length === 3 && !result.some(p => linksFor(taken,p.id).length) && random() < (node >= 5 ? .56 : .30)) {
    const options = pool.filter(p => linksFor(taken,p.id).length &&
      (p.rarity !== 'epic' || !result.slice(0,2).some(other => other.rarity === 'epic')));
    if (options.length) result[2] = options[Math.floor(random() * options.length)];
  }
  // Если сохранённый забег уже выбрал почти весь пул, не скрываем последние варианты.
  return result.length ? result : pool.slice(0, 3);
}

export function stickPower(distance: number) {
  return Math.min(1, Math.max(0, (distance - 5) / 30)) ** 1.45;
}
export interface Hud { expiring?: number; hp: number; max: number; shield: number; potionRegen: boolean; alive: number; ability?: { charge: number; active: boolean }; boss?: { hp: number; max: number } }
export interface Zap { color?: string; x1: number; y1: number; x2: number; y2: number; t: number }
export interface EngineCb { onDefeat?: (src: string) => void; onClear: (kills: number, seconds: number) => void; onDeath: (src: string) => void; onHud: (h: Hud) => void }

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

// Радиус корпуса без оружия и плаща. Высота фигуры — 1,2 клетки.
const HERO_RADIUS = .34;
const HERO_HEIGHT = CELL * 1.2;
// Высота тела и ось опоры в исходном кадре Атрея, без прозрачных полей.
const ATREUS_FRAMES: Record<string, [number, number]> = {
  crossbow: [108, 80], demon: [99, 68], needler: [75, 82], scythe: [75, 82],
  spear: [58, 77], sword: [67, 84], staff: [122, 65], 's-0-0': [122, 81],
  's-1-0': [67, 84], 's-2-0': [122, 94], 'ss-weapon': [57, 87],
};
const ARROW_RADIUS = .1, SHOT_RADIUS = 4 / CELL;
const HEART_SECONDS = 4;
const WALL_GAP = .0001, HIT_EPSILON = 1e-7;

function movingHit(x: number, y: number, dx: number, dy: number, target: RenderPosition,
  radius: number, start = 0, end = 1) {
  const px = target.prevX ?? target.x, py = target.prevY ?? target.y;
  const vx = target.x - px, vy = target.y - py;
  return segCircle(x, y, dx - vx * (end - start), dy - vy * (end - start),
    px + vx * start, py + vy * start, radius);
}

const positionAt = (p: RenderPosition, t: number) => ({ x: drawX(p, t), y: drawY(p, t) });

function segRect(x0: number, y0: number, dx: number, dy: number, r: Rect, pad: number): number {
  let t0 = 0, t1 = 1;
  const left = r.x - pad, right = r.x + r.w + pad;
  const top = r.y - pad, bottom = r.y + r.h + pad;
  if (Math.abs(dx) < 1e-9) {
    if (x0 < left || x0 > right) return Infinity;
  } else {
    const a = (left - x0) / dx, b = (right - x0) / dx;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return Infinity;
  }
  if (Math.abs(dy) < 1e-9) {
    if (y0 < top || y0 > bottom) return Infinity;
  } else {
    const a = (top - y0) / dy, b = (bottom - y0) / dy;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return Infinity;
  }
  return t0;
}
function segCircle(x0: number, y0: number, dx: number, dy: number, cx: number, cy: number, r: number): number {
  const fx = x0 - cx, fy = y0 - cy, a = dx * dx + dy * dy, b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0; const D = b * b - 4 * a * c; if (D < 0 || a === 0) return Infinity;
  const t = (-b - Math.sqrt(D)) / (2 * a); return t >= 0 && t <= 1 ? t : Infinity;
}

function firstWall(x: number, y: number, dx: number, dy: number, pillars: Rect[], pad: number) {
  let t = Infinity, flipX = false, flipY = false, pillar: Rect | undefined;
  const contact = (v: number, fx: boolean, fy: boolean, p?: Rect) => {
    if (v < 0 || v > 1) return;
    if (v < t - HIT_EPSILON) { t = v; flipX = fx; flipY = fy; pillar = p; }
    else if (Math.abs(v - t) <= HIT_EPSILON) { flipX ||= fx; flipY ||= fy; pillar ??= p; }
  };
  if (!dx && !dy) return null;
  if (dx) contact(Math.max(0, ((dx > 0 ? COLS - pad : pad) - x) / dx), true, false);
  if (dy) contact(Math.max(0, ((dy > 0 ? ROWS - pad : pad) - y) / dy), false, true);
  for (const p of pillars) {
    const v = segRect(x, y, dx, dy, p, pad);
    if (v > 1) continue;
    const ax = dx ? ((dx > 0 ? p.x - pad : p.x + p.w + pad) - x) / dx : -Infinity;
    const ay = dy ? ((dy > 0 ? p.y - pad : p.y + p.h + pad) - y) / dy : -Infinity;
    const inside = x > p.x - pad && x < p.x + p.w + pad && y > p.y - pad && y < p.y + p.h + pad;
    // С касательной или при движении от поверхности не должно быть удара в момент 0.
    if (!inside && Math.max(ax, ay) < -HIT_EPSILON) continue;
    if (!inside && ((!dx && (x === p.x - pad || x === p.x + p.w + pad)) ||
        (!dy && (y === p.y - pad || y === p.y + p.h + pad)))) continue;
    contact(v, ax >= ay - HIT_EPSILON, ay >= ax - HIT_EPSILON, p);
  }
  return t <= 1 ? { t, flipX, flipY, pillar } : null;
}

function circleTouchesArc(dx: number, dy: number, reach: number, direction: number, half: number, radius: number) {
  const angle = Math.atan2(dy, dx) - direction;
  const offset = Math.atan2(Math.sin(angle), Math.cos(angle));
  if (Math.abs(offset) <= half) return true; // Внешний радиус уже проверен.
  const edge = direction + Math.sign(offset) * half;
  const ux = Math.cos(edge), uy = Math.sin(edge);
  const along = Math.max(0, Math.min(reach, dx * ux + dy * uy));
  return Math.hypot(dx - ux * along, dy - uy * along) <= radius;
}

function rng(seed: number) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(1664525, state) + 1013904223) >>> 0; return state / 4294967296; };
}

export class Engine {
  private ctx: CanvasRenderingContext2D; private hatch: CanvasPattern | null = null; private hatchV: CanvasPattern | null = null;
  private raf = 0; private last = 0; private acc = 0; private running = false;
  private isPaused = false;
  set paused(value: boolean) {
    if (value === this.isPaused) return;
    this.isPaused = value;
    if (value) { cancelAnimationFrame(this.raf); this.raf = 0; }
    else this.schedule();
  }
  private schedule() {
    if (!this.running || this.isPaused || this.raf) return;
    this.last = performance.now(); this.acc = 0; this.snapshotPositions();
    this.raf = requestAnimationFrame(this.loop);
  }
  private spec!: RoomSpec; private pillars: Rect[] = [];
  private nova: { x: number; y: number; t: number; c: string }[] = []; private enemies: Enemy[] = []; private arrows: Arrow[] = []; private shots: Shot[] = []; private hazards: Hazard[] = []; private fx: Fx[] = [];
  veinTaken = false;
  private vein: Point | null = null;
  private styleShots = 0;
  private styleReady = 0;
  private stopDistance = 0;
  private runSeconds = 0;
  private dashReady = false;

  private trackRun(moved: boolean, dt: number) {
    if (!moved) {
      this.runSeconds = 0;
      return;
    }
    this.runSeconds = Math.min(3, (this.runSeconds || 0) + dt);
    if (this.runSeconds < 3 - 1e-8) return;
    if (this.spec.style === 'dash') this.dashReady = true;
    if (this.perks.has('tempo') && this.tempoCd <= 1e-8) this.tempoReady = true;
  }
  private resonance?: PerkRole;
  private nextShooter = 0;
  private laneEntered = false;
  private meteorAt = 0;
  private goldUntil = 0;
  private walking = false;
  private walkedOnce = false;
  onFirstStopShot?: () => void;
  private linkHint = false;
  private enraged = false;
  private heartsTaken = 0;
  private landedCrit = false;
  private lostHealth = false;
  private armorReadyAt = 0;
  private counterWindowUntil = 0;
  private potionAt = Infinity;
  private potionRandom = Math.random;
  private potion: { x: number; y: number; left: number } | null = null;
  potionRegen: { left: number; rate: number }[] = [];
  angelUsed = false;
  get heroRevived() { return this.ability.revived; }
  set heroRevived(value: boolean) { this.ability.revived = value; }
  private braceletUntil = 0;
  private nextElementAt = 0;
  private rescueUsed = false;
  private divineGuardUntil = 0;
  private phantomUntil = 0;
  private gearBonus(key: GearBonus) { return this.stats?.gear?.[key] ?? 0; }
  private gearRank(id: string) {
    const quality = this.stats?.gearRanks?.[id];
    return quality === undefined ? -1 : weaponRank(quality);
  }
  private inspireUntil = 0;
  private meleeFx: MeleeFx[] = [];
  private readonly buffTimers = [0, 0, 0, 0];
  private openingWave = false;
  private closeTarget: Enemy | null = null;
  private nextTrick = Infinity;
  private counterShot = 0;
  private defensiveVolley() {
    const {hp, max, still, shield} = this.hero;
    const ratio = hp / max;
    const cards = this.perks;
    let bonus = 0;
    if (cards.has('vitality')) bonus += .04;
    if (cards.has('satisfaction') && ratio >= .75) bonus += .06;
    if (cards.has('hide') && ratio <= .5) bonus += .10;
    if (cards.has('agility')) bonus += .12 * (1 - ratio);
    if (cards.has('slowProjectile') && still >= 1) bonus += .12;
    if (cards.has('ward') && shield > 0) bonus += .15;
    const counter = this.counterShot || 0;
    this.counterShot = 0;
    return 1 + Math.min(.25, bonus) + counter;
  }
  private roomClock = 0; private junctionClock = 0; private pulseClock = 0;
  private waveIdx = 0; private kills = 0; private nextId = 1; private cleared = false; private clearT = 0;
  hero = { reloadCd: 0, shotN: 0, x: 6, y: 13, vx: 0, vy: 0, hp: 120, max: 120, inv: 0, still: 0, cd: 0, shield: 0, run: 0, soleCd: 0, aim: -Math.PI / 2, target: -1, dead: false };
  perks = new Set<string>(); dmgBy: Record<string, number> = {};
  laws: Law[] = []; sound = true;
  private tempoReady = false; private tempoCd = 0;
  private charged = false; private zaps: Zap[] = [];
  private parts: { x: number; y: number; vx: number; vy: number; t: number; c: string }[] = [];
  private contactCd = 0; private shotAngle = 0;
  private aimReady = false; private dodgeCd = 0; private releaseT = 0; private aimEnemy: Enemy | null = null; private deadTimer = 0;
  private roomRandom = Math.random;
  private spawnRandom = Math.random;
  private hudLast?: Hud;
  private safe: { x: number; t: number; next?: number; second?: number } | null = null; trail = '#ece6da'; engr: { c: string; rune: string } | null = null; skin: Skin = skinOf('#ece6da');
  private stick = { on: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };
  private arenaLayer: HTMLCanvasElement | null = null;
  private arenaLayerBiome: Biome | null = null;
  private arenaFloor = 0;
  private courtReady = false;
  private view = battleView(W, H);
  private lantern: HTMLCanvasElement | null = null;
  private impacts: { x: number; y: number; r: number; dir: number; half: number; arc: boolean; t: number; c: string }[] = [];
  private shakeT = 0; private hudT = 0;
  biome: Biome = 'salt'; private drops: Pickup[] = []; private dropQueue: DropVis[] = []; private delayed: { t: number; fn: () => void }[] = [];
  setDrops(v: DropVis[]) {
    this.dropQueue = [...v];
    for (const drop of v) {
      for (const { base } of drop.gear ?? []) loadSprite(`loot:${base}`, `./assets/item/${base}.webp`);
      if (drop.relic) loadSprite('loot:relics', './assets/relic-atlas.webp');
    }
  }

  private readonly ability: HeroAbility;

  constructor(private canvas: HTMLCanvasElement, private stats: HeroStats, private cb: EngineCb, public shake = true, build: HeroBuild = STARTER) {
    this.ability = new HeroAbility(build);
    // Арена рисуется в логических пикселях: при DPR 2–3 не растёт площадь перерисовки.
    canvas.width = W; canvas.height = H;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.hatch = this.mkHatch('rgba(255,67,87,0.48)'); this.hatchV = this.mkHatch('rgba(178,122,217,0.6)');
    this.hero.max = stats.maxHp; this.hero.hp = stats.maxHp;
    document.addEventListener('visibilitychange', this.onVis);
  }
  private mkHatch(color: string) {
    const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d')!;
    g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 8); g.lineTo(8, 0); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(6, 10); g.lineTo(10, 6); g.stroke();
    return this.ctx.createPattern(c, 'repeat');
  }
  private onVis = () => { if (document.hidden) { this.resetPointer(); this.paused = true; } };
  resetPointer() { this.pointerUp(this.stick.id); }
  destroy() { clearTimeout(this.deadTimer); this.running = false; cancelAnimationFrame(this.raf); document.removeEventListener('visibilitychange', this.onVis); }

  // ——— Ввод: плавающий стик ———
  pointerDown(id: number, x: number, y: number) { if (this.stick.on || !Number.isFinite(x) || !Number.isFinite(y)) return; this.stick = { on: true, id, ox: x, oy: y, dx: 0, dy: 0 }; }
  pointerMove(id: number, x: number, y: number) { if (!Number.isFinite(x) || !Number.isFinite(y)) return; if (this.stick.on && id === this.stick.id) { this.stick.dx = x - this.stick.ox; this.stick.dy = y - this.stick.oy; } }
  pointerUp(id: number) { if (id === this.stick.id) this.stick = { on: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 }; }

  addPerk(id: string) {
    if (this.perks.has(id)) return;
    this.perks.add(id);
    if (id === 'vitality') { const gain = Math.max(1, Math.round(this.hero.max * BASIC_PERK_BONUS)); this.hero.max += gain; this.hero.hp += gain; }
    if (id === 'satisfaction') this.restoreHealth(this.hero.max * .30);
    if (id === 'priceOfPower') {
      const fraction = this.hero.hp / this.hero.max;
      this.hero.max = Math.max(1, Math.round(this.hero.max * .8));
      this.hero.hp = this.hero.max * fraction;
    }
    if (id === 'hide') { this.hero.max += 24; this.hero.hp = Math.min(this.hero.max, this.hero.hp + 24); }
  }
  private recovery(amount: number) { return this.spec?.bargain === 'silence' && (!this.spec.extendedDeal || !this.cleared) ? 0 : amount * (1 + relicFraction(this.stats?.relic, 'heal')); }
  private healNotice?: { total: number; left: number; label: string };
  private bossHealUsed = false;

  private restoreHealth(amount: number, adjusted = false) {
    const h = this.hero;
    if (h.dead || h.hp <= 0 || h.hp >= h.max || !(amount > 0)) return 0;
    // У сердца коэффициенты уже учтены при подборе.
    const gain = Math.min(h.max - h.hp, adjusted ? amount : this.recovery(amount));
    if (!(gain > 0)) return 0;
    h.hp += gain; journal.heal(gain);
    const notice = this.healNotice ??= { total: 0, left: 0, label: '' };
    if (notice.left < .32) notice.total = 0;
    notice.total += gain;
    notice.left = .88;
    const rounded = Math.round(notice.total * 10) / 10;
    notice.label = rounded ? '+' + String(rounded).replace('.', ',') : '+<0,1';
    return gain;
  }

  heal(frac: number) { this.restoreHealth(this.hero.max * frac); this.emitHud(); }

  private applyEnemyDamage(e: Enemy, damage: number, raw=damage,crit=false,source="effect",arrow?:Arrow) {
    const before = e.hp;
    if (e.type === 'binder' && damage > 0) {
      e.threatenedUntil = this.roomClock + 4;
      if (e.st === 'sig' && e.healTargets && !e.healTargets.includes(e.id)) {
        e.healTargets[0] = e.link = e.id;
        this.addFx(e.x, e.y - 1, 'САМОЛЕЧЕНИЕ', '#97f2d7');
      }
    }
    e.hp -= damage; journal.hit(e,raw,damage,before,crit,source,arrow);
    if (this.bossHealUsed || !isBoss(e.type) || before <= e.max / 2 || e.hp > e.max / 2) return;
    this.bossHealUsed = true;
    const rank = this.gearRank('vilebat_ring');
    if (rank >= 3) this.restoreHealth(this.hero.max * (rank >= 14 ? .133 : rank >= 9 ? .10 : .07));
  }
  private schedulePotion(random: () => number) {
    this.potionRandom = random;
    this.potion = null;
    this.potionAt = random() < Math.min(.70, .5 * (1 + this.gearBonus('heart') + relicFraction(this.stats?.relic, 'heartDrop'))) ? 1 + 4 * random() : Infinity;
  }

  private updatePotion(dt: number) {
    const h = this.hero;
    if (h.dead) return;
    const silent = this.spec?.bargain === 'silence';
    if (silent) this.potionRegen = [];
    for (const regen of this.potionRegen ?? []) {
      const step = Math.min(dt, regen.left);
      this.restoreHealth(regen.rate * step, true);
      regen.left -= step;
    }
    if (this.potionRegen) retain(this.potionRegen, (regen) => regen.left > 1e-8);
    if (this.potion) {
      const p = this.potion;
      p.left -= dt;
      if (p.left <= 1e-8) this.potion = null;
      else if (dist(h.x, h.y, p.x, p.y) <= HERO_RADIUS + .35) {
        this.potion = null;
        if (this.stats?.weapon === 's-2-0') this.giveShield(Math.round(h.max * .15), 5, 'heart');
        this.heartsTaken = (this.heartsTaken ?? 0) + 1;
        const heartBoost = this.gearRank('counterattack_charm') >= 3 ? Math.min(1, this.heartsTaken * .1) : 0;
        if (!silent) this.potionRegen.push({ left: 5, rate: h.max * .02 * (1 + .02*(this.stats?.training?.recovery ?? 0)) * (1 + Math.min(.6, this.gearBonus('heal')) + heartBoost) *
          (1 + relicFraction(this.stats?.relic, 'heal') + relicFraction(this.stats?.relic, 'redHeal')) });
        this.addFx(h.x, h.y - .8, silent ? 'Сердце · без лечения' : 'Лечение', '#a5e4ad');
      }
    }
    if (this.cleared || !this.enemies.length || !(this.roomClock >= this.potionAt)) return;
    const cells: { x: number; y: number }[] = [];
    const far: typeof cells = [];
    for (let j = 0; j < Math.ceil(ROWS); j++) for (let i = 0; i < COLS; i++) {
      const y = j + .5, x = i + .5, d = dist(h.x, h.y, x, y);
      if (y > ROWS - .35 || d < 6 || this.inPillar(x, y, HERO_RADIUS) || !this.los(h.x, h.y, x, y)) continue;
      (d <= 8.5 ? cells : far).push({ x, y });
    }
    const eligible = cells.length ? cells : far;
    if (!eligible.length) return;
    this.potionAt = Infinity;
    this.potion = { ...eligible[Math.floor(this.potionRandom() * eligible.length)], left: HEART_SECONDS };
  }

  private equippedHeroSprite?: HTMLImageElement;

  resetTraining() {
    this.heroRevived = this.angelUsed = false;
    this.resetPointer();
    this.weaponProgress = undefined;
    this.hero.hp = this.hero.max; this.hero.dead = false; this.hero.inv = 0;
    this.hero.soleCd = this.hero.reloadCd = this.dodgeCd = 0;
    this.charged = false; this.potionRegen = []; this.dmgBy = {};
    this.nextId = 1;
  }

  startRoom(spec: RoomSpec) {
    this.equippedHeroSprite = loadRoomSprites(spec, this.ability.build, this.stats.weapon);
    if (this.stats.weapon === 'boomerang') loadSprite('loot:boomerang', './assets/item/boomerang.webp');
    loadSprite('projectiles', './assets/spr/weapon-projectiles.webp');
    for (const perk of TIMED_PERKS) {
      if (this.perks.has(perk)) loadSprite(`buff:${perk}`, `./assets/spr/perk-${perk}.webp`);
    }
    this.meleeFx.length = 0;
    this.ability.reset();
    this.prepareAura(spec);
    this.spec = spec; this.contactCd = 0; this.hudLast = undefined; this.roomRandom = rng(spec.seed ?? 1); this.aimEnemy = null; this.aimReady = false; this.shakeT = 0; this.releaseT = 0; this.pillars = spec.pillars.map((p) => ({ ...p }));
    this.nova = []; this.impacts = []; this.enemies = []; this.arrows = []; this.weaponFollowup = []; this.repeats = []; this.darkMarks = []; this.shots = []; this.hazards = []; this.fx = [];
    this.comboTimes = {};
    this.hero.soleCd = this.hero.reloadCd = this.dodgeCd = this.meteorAt = this.goldUntil = 0;
    this.charged = this.walking = this.enraged = false;
    this.tempoReady = this.dashReady = false; this.tempoCd = this.runSeconds = 0;
    Object.assign(this.arsenal, { heavySwings: 0, shots: 0, charge: 0, stacks: 0, stackUntil: 0, hasteUntil: 0, powerUntil: 0, hurtUntil: 0, guardUntil: 0, chain: 0, chainUntil: 0, shotStacks: 0, swordReady: false });
    this.styleShots = this.styleReady = this.stopDistance = this.hero.shotN = 0;
    this.resonance = spec.empowered && this.perks.has(spec.empowered) ? PERKS.find(p=>p.id===spec.empowered)?.role : undefined;
    this.veinTaken = this.laneEntered = false; this.nextShooter = 0;
    this.vein = spec.scenario === 'vein' ? {x:1.4,y:7} : null;
    this.heartsTaken = 0;
    this.landedCrit = this.lostHealth = false;
    this.armorReadyAt = 0;
    this.counterWindowUntil = 0;
    this.bossHealUsed = false;
    this.healNotice = undefined;
    this.nextTrick = this.trickDelay(true);
    this.counterShot = 0;
    this.roomClock = 0; this.inspireUntil = 0; this.schedulePotion(rng(((spec.seed ?? 1) ^ 0x81a56e39) >>> 0)); this.junctionClock = 0; this.pulseClock = spec.extendedDeal && spec.bargain === 'collapse' ? keeperPulse.interval : 4;
    if (spec.extendedDeal && spec.bargain === 'silence') this.potionRegen = [];
    this.inkTrail = []; this.waveIdx = 0; this.kills = 0; this.cleared = false; this.clearT = 0;
    this.biome = biomeOf(spec.horizon); this.drops = []; this.delayed = []; this.laws = lawsOf(spec.horizon); this.zaps = []; this.parts = []; this.safe = null;
    Object.assign(this.hero, { x: 6, y: ROWS - 1.8, vx: 0, vy: 0, still: 0, cd: 0, shield: 0, run: 0, target: -1 });
    this.shields = [];
    if (this.perks.has('ward')) this.giveShield(16, 8, 'ward');
    this.acc = 0; this.hudT = 0; this.snapshotPositions();
    this.nextElementAt = 0; this.phantomUntil = 0; this.rescueUsed = false; this.divineGuardUntil = 0;
    this.braceletUntil = 0;
    if (this.gearRank('shield_bracelet') >= 0) this.giveShield(Math.max(10, this.hero.max * .08) * (this.gearRank('shield_bracelet') >= 5 ? 1.25 : 1), this.gearRank('shield_bracelet') >= 7 ? 4 : 2.5);
    this.closeTarget = null;
    this.spawnWave();
    this.openingWave = this.enemies.length > 0;
    this.emitHud();
    this.running = true; this.schedule();
  }

  private auraIndex = -1;
  private balance = combatBalance();

  private prepareAura(spec: RoomSpec) {
    this.balance = combatBalance(spec.route);
    const count = spec.waves.reduce((total, wave) => total + wave.length, 0);
    this.auraIndex = this.balance.extra > 0 && count > 0
      ? Math.floor(rng(((spec.seed ?? 1) ^ 0x9e3779b9) >>> 0)() * count) : -1;
  }

  private spawnWave() {
    const wave = this.spec.waves[this.waveIdx]; if (!wave) return;
    // Закон колокола даёт дополнительные две секунды предупреждения о подкреплении.
    const entry = this.waveIdx === 0 ? .18 : this.laws.includes('bell') ? 2.55 : .55;
    const h = this.spec.horizon;
    for (const [index, w] of wave.entries()) {
      const aura = this.auraIndex === index;
      const elite = !!w.mod;
      const r = (w.type === 'bull' ? 0.7 : w.type === 'mother' || w.type === 'bell' ? 0.85 : elite ? 0.45 : 0.36) * (aura ? this.balance.radius : 1);
      const point = this.spawnPoint(r, w.x ?? (isBoss(w.type) ? COLS / 2 : undefined), w.y ?? (isBoss(w.type) ? 3.4 : undefined), isBoss(w.type) || elite ? 3 : 1.55);
      if (!point) continue;
      const { x, y } = point;
      const base = ENEMY_BASE_HP[w.type] * (w.role ? 1.35 : 1);
      const max = Math.round((isBoss(w.type) ? this.balance.bossHp : this.balance.hp) * base * hpMul(h, isBoss(w.type)) * (this.spec.challengeVersion === 2 ? (elite ? 3 : 1.15) : elite ? (this.spec.challenge ? 2.15 : 2.5) : 1));
      this.enemies.push({
        id: this.nextId++, role: w.role, type: w.type, x, y, r, hp: max, max, aura,
        st: 'spawn', t: entry, spawnTime: entry, cd: (w.type === 'copper' ? 1.4 : .08) + this.roomRandom() + (this.waveIdx === 0 ? 0 : entry), fx: 0, fy: 1, dash: 0, mod: w.mod, elite, shield: this.spec.challengeVersion === 2 && w.mod === 'sealed' ? 25 : 0, attacks: 0,
        dot: 0, dotT: 0, charges: 0, back: false, ax: 0, ay: 0, hitHero: false, slow: 0, link: 0,
      });
    }
    for(const enemy of this.enemies) if(enemy.st==='spawn' && enemy.t===entry) journal.spawn(enemy,this.waveIdx+1);
    this.auraIndex -= wave.length;
    this.waveIdx++;
    if (this.waveIdx > 1) this.vein = null;
  }

  private spawnPoint(r: number, anchorX?: number, anchorY?: number, minimum = 1.55) {
    const h = this.hero;
    const safe = (x: number, y: number) => x > r && x < COLS - r && y > r && y < ROWS - r &&
      (x - h.x) ** 2 + (y - h.y) ** 2 >= Math.max(minimum, r + HERO_RADIUS + .65) ** 2 && !this.inPillar(x, y, r + 0.06) &&
      this.enemies.every((e) => (x - e.x) ** 2 + (y - e.y) ** 2 > (r + e.r + 0.3) ** 2);
    const bell = this.laws.includes('bell');
    // Фланг задаёт район появления, а не фиксированную точку. Случайность не меняет бросок награды.
    for (let i = 0; i < 32; i++) {
      const u = this.spawnRandom(), v = this.spawnRandom();
      const x = i < 16 && anchorX !== undefined ? anchorX + (u - 0.5) * 3.4 : bell ? 3 + u * 6 : 1 + u * 10;
      const y = i < 16 && anchorY !== undefined ? anchorY + (v - 0.5) * 2.8 : bell ? 4 + v * 5 : 1.2 + v * ROWS * (minimum < 3 ? .82 : .52);
      if (safe(x, y)) return { x, y };
    }
    const offset = Math.floor(this.spawnRandom() * 100);
    for (let i = 0; i < 100; i++) {
      const n = (offset + i) % 100;
      const x = 1 + (n % 10) * 1.1, y = 1.2 + Math.floor(n / 10) * (ROWS - 2.4) / 9;
      if (safe(x, y)) return { x, y };
    }
    return null;
  }

  private loop = (ts: number) => {
    this.raf = 0;
    if (!this.running || this.isPaused) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.max(0, (ts - this.last) / 1000); this.last = ts;
    try {
      journal.frame(dt,this.enemies.length,this.arrows.length+this.shots.length,this.fx.length+this.hazards.length);
      const maxSteps = 3;
      this.acc += Math.min(dt, STEP * maxSteps);
      for (let steps = 0; steps < maxSteps && this.acc + 1e-9 >= STEP; steps++) {
        this.acc = Math.max(0, this.acc - STEP);
        this.snapshotPositions();
        this.update(STEP);
        if(journal.active()&&!this.hero.dead) journal.step(STEP,this.hero,this.walking,this.enemies,this.shots,this.hazards,this.checkSight);
        this.sanitize();
        if (this.isPaused || !this.running) break;
      }
      if (this.running) this.render(Math.min(1, this.acc / STEP), ts);
      this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.emitHud(); }
    } catch (err) {
      console.error('frame', err);
      const c = this.ctx;
      for (let i = 0; i < 16; i++) c.restore();
      c.globalAlpha = 1; c.setLineDash([]); c.lineWidth = 1; c.globalCompositeOperation = 'source-over';
      c.setTransform(1, 0, 0, 1, 0, 0);
      this.sanitize(true);
      this.snapshotPositions();
    }
  };

  private snapshotPositions() {
    snapshotPosition(this.hero);
    for (const e of this.enemies) snapshotPosition(e);
    for (const a of this.arrows) snapshotPosition(a);
    for (const s of this.shots) snapshotPosition(s);
    for (const d of this.drops) snapshotPosition(d);
  }

  /** Защита от NaN/выхода за поле: такие значения ломали отрисовку и «замораживали» экран. */
  private sanitize(hard = false) {
    const okN = (v: number) => Number.isFinite(v);
    const h = this.hero;
    if (!okN(h.x) || !okN(h.y) || hard) {
      if (!okN(h.x) || !okN(h.y)) { h.x = COLS / 2; h.y = ROWS - 1.8; snapshotPosition(h); }
      h.vx = 0; h.vy = 0;
    }
    if (!okN(h.hp)) h.hp = h.max; if (!okN(h.aim)) h.aim = -Math.PI / 2;
    h.x = Math.max(HERO_RADIUS, Math.min(COLS - HERO_RADIUS, h.x)); h.y = Math.max(HERO_RADIUS, Math.min(ROWS - HERO_RADIUS, h.y));
    for (const e of this.enemies) {
      if (!okN(e.x) || !okN(e.y)) { e.x = COLS / 2; e.y = 3; snapshotPosition(e); }
      if (!okN(e.fx) || !okN(e.fy)) { e.fx = 0; e.fy = 1; }
      if (!okN(e.hp)) e.hp = e.max;
      e.x = Math.max(e.r, Math.min(COLS - e.r, e.x)); e.y = Math.max(e.r, Math.min(ROWS - e.r, e.y));
    }
    retain(this.arrows, (a) => okN(a.x) && okN(a.y) && okN(a.vx));
    retain(this.shots, (s) => okN(s.x) && okN(s.y) && okN(s.vx));
    retain(this.drops, (d) => okN(d.x) && okN(d.y));
    retain(this.hazards, (z) => okN(z.x) && okN(z.y));
    if (hard) { this.ctx.restore?.(); this.fx = []; this.parts = []; }
  }

  private emitHud() {
    const b = this.enemies.find((e) => isBoss(e.type) || e.elite);
    const next: Hud = {
      expiring: this.shields?.reduce((sum,layer) => sum + (layer.time <= 1 ? layer.value : 0),0),
      hp: Math.max(0, Math.ceil(this.hero.hp)), max: this.hero.max, shield: this.hero.shield, potionRegen: !!this.potionRegen?.length,
      ability: this.ability.meter, alive: this.enemies.length, boss: b ? { hp: Math.max(0, Math.ceil(b.hp)), max: b.max } : undefined,
    };
    const last = this.hudLast;
    if (last && last.hp === next.hp && last.max === next.max && last.shield === next.shield && last.expiring === next.expiring && last.potionRegen === next.potionRegen &&
      last.ability?.charge === next.ability?.charge && last.ability?.active === next.ability?.active && last.alive === next.alive &&
      last.boss?.hp === next.boss?.hp && last.boss?.max === next.boss?.max) return;
    this.hudLast = next; this.cb.onHud(next);
  }

  private inPillar(x: number, y: number, pad: number) {
    return this.pillars.some((p) => x > p.x - pad && x < p.x + p.w + pad && y > p.y - pad && y < p.y + p.h + pad);
  }
  private moveCircle(o: RenderPosition, dx: number, dy: number, r: number, bodies: readonly (Point & { r: number })[] = [], phase = false) {
    for (let step = 0; step < 3 && (dx || dy); step++) {
      const wall = firstWall(o.x, o.y, dx, dy, phase ? [] : this.pillars, r);
      let contact = wall?.t ?? 1, bodyHit = false;
      for (const body of bodies) {
        const ox = o.x - body.x, oy = o.y - body.y, rr = r + body.r;
        // Уже пересекающиеся тела могут разойтись, но не пройти друг сквозь друга.
        if (ox * ox + oy * oy <= rr * rr + HIT_EPSILON && ox * dx + oy * dy >= -HIT_EPSILON) continue;
        const t = segCircle(o.x, o.y, dx, dy, body.x, body.y, rr);
        if (t < contact && this.los(o.x + dx * t, o.y + dy * t, body.x, body.y)) { contact = t; bodyHit = true; }
      }
      if (bodyHit || !wall) { o.x += dx * contact; o.y += dy * contact; return; }
      o.x += dx * contact - (wall.flipX ? Math.sign(dx) * WALL_GAP : 0);
      o.y += dy * contact - (wall.flipY ? Math.sign(dy) * WALL_GAP : 0);
      dx = wall.flipX ? 0 : dx * (1 - contact); dy = wall.flipY ? 0 : dy * (1 - contact);
    }
  }

  private steer(e: Enemy, x: number, y: number, speed: number, dt: number) {
    this.freeEnemy(e);
    const route = e.nav;
    if (!route || route.pillars !== this.pillars || route.t <= 0 ||
        dist(x, y, route.goal.x, route.goal.y) > 0.75 ||
        (dist(e.x, e.y, route.point.x, route.point.y) < 0.001 && dist(x, y, route.goal.x, route.goal.y) > 0.08)) {
      const point = nextWaypoint(e, { x, y }, this.pillars, e.r, COLS, ROWS,
        (a, b, p, pad) => segRect(a.x, a.y, b.x - a.x, b.y - a.y, p, pad) <= 1);
      e.nav = { point, goal: { x, y }, pillars: this.pillars, t: 0.22 };
    }
    const plan = e.nav!;
    plan.t -= dt;
    const dx = plan.point.x - e.x, dy = plan.point.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d > 0) {
      const f = Math.min(1, speed * dt / d);
      this.moveCircle(e, dx * f, dy * f, e.r, [{ x: this.hero.x, y: this.hero.y, r: HERO_RADIUS }]);
    }
  }

  private freeEnemy(e: Enemy) {
    if (!this.inPillar(e.x, e.y, e.r)) return;
    Object.assign(e, nearestOpenPoint(e, this.pillars, e.r + 0.002, COLS, ROWS));
    snapshotPosition(e); e.nav = undefined;
  }

  private freeHero() {
    const h = this.hero;
    if (this.perks.has('throughWall') || !this.inPillar(h.x, h.y, HERO_RADIUS)) return;
    Object.assign(h, nearestOpenPoint(h, this.pillars, HERO_RADIUS + 0.002, COLS, ROWS));
    snapshotPosition(h); h.vx = h.vy = 0;
  }
  private checkSight=(x:number,y:number,a:number,b:number)=>this.los(x,y,a,b);
  private los(ax: number, ay: number, bx: number, by: number) {
    return !this.pillars.some((p) => segRect(ax, ay, bx - ax, by - ay, p, 0) <= 1);
  }

  private update(dt: number) {
    const h = this.hero; if (h.dead) return;
    // До материализации первой волны не тратим щиты, ауры и время комнаты.
    // Джойстик остаётся активным; у подкреплений нет такой паузы.
    if (!this.openingWave) this.ability.tick(dt); this.tempoCd = Math.max(0, this.tempoCd - dt);
    if (!this.openingWave) h.inv = h.inv > dt + 1e-8 ? h.inv - dt : 0; h.cd = Math.max(0, h.cd - dt);
    h.soleCd -= dt; h.reloadCd -= dt;
    retain(this.impacts, (f) => (f.t -= dt) > 0);
    retain(this.nova, (n) => (n.t -= dt) > 0);
    retain(this.zaps, (z) => (z.t -= dt) > 0);
    for (const q of this.parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.9; q.vy *= 0.9; q.t -= dt; }
    retain(this.parts, (q) => q.t > 0);
    if (this.safe && (this.safe.t -= dt) <= 0) this.safe = null; this.shakeT = Math.max(0, this.shakeT - dt);
    if (!this.openingWave && h.shield > 0) this.updateShields(dt);

    // Гистерезис гасит дрожание пальца: 8 для старта, 5 для остановки.
    this.freeHero();
    this.dodgeCd = Math.max(0, this.dodgeCd - dt); this.releaseT = Math.max(0, this.releaseT - dt);
    const s = this.stick; const mag = Math.hypot(s.dx, s.dy);
    const moveBonus = this.runBonuses().move;
    const inInk = this.inkTrail?.some(p => dist(h.x, h.y, p.x, p.y) < .59);
    const speed = (inInk ? 2.7 : 3.6) * Math.min(1.15 + moveBonus, this.stats.moveMul + moveBonus + (this.stats.weapon === 'demon' && this.stats.weaponRank === 14 ? .10 * (1 - h.hp / h.max) : 0) + (this.perks.has('swift') ? 0.08 : 0));
    this.walking = false;
    const deadZone = h.still > 0 ? 8 : 5;
    if (s.on && mag > deadZone) {
      const k = stickPower(mag);
      const dir = screenToBattle(s.dx, s.dy, H);
      const m = Math.hypot(dir.x, dir.y);
      const tx = dir.x / m * k * speed, ty = dir.y / m * k * speed;
      const response = Math.hypot(h.vx, h.vy) > 0.05 && h.vx * tx + h.vy * ty < 0 ? 0.043 : 0.09;
      const blend = Math.min(1, dt / response);
      h.vx += (tx - h.vx) * blend; h.vy += (ty - h.vy) * blend;
      const ox = h.x, oy = h.y;
      this.moveCircle(h, h.vx * dt, h.vy * dt, HERO_RADIUS, this.enemies.filter((e) => e.hp > 0 && e.st !== 'spawn' && !(e.passUntil && e.passUntil > this.roomClock)), this.perks.has('throughWall'));
      const walked = dist(ox, oy, h.x, h.y);
      if (walked > 1e-6) { h.target = -1; this.walking = this.walkedOnce = true; }
      this.trackRun(walked > 1e-6, dt);
      this.ability.walk(walked);
      if (this.stats.weapon === 'crossbow' && walked > 1e-6) this.arsenal.charge = addCrossbowCharge(this.arsenal.charge, dt);
      this.stopDistance = 0; h.run += walked; h.still = 0; h.aim = Math.atan2(ty, tx);
    } else {
      if (h.still === 0 && h.run >= 2 && this.perks.has('sole') && h.soleCd <= 0) { const wing = this.perks.has('swift'); this.giveShield(wing ? 12 : 8, wing ? 2 : 1, 'sole');
        if (wing) this.nova.push({x:h.x,y:h.y,c:'#70efd9',t:.32}); h.soleCd = 4; }
      this.runSeconds = 0;
      if (h.still === 0) { this.stopDistance = h.run; h.run = 0; }
      h.vx = h.vy = 0; h.still += dt; if (h.still > 0.2) h.run = 0;
    }

    if (this.openingWave) {
      this.openingWave = false;
      for (const e of this.enemies) {
        e.t -= dt;
        if (e.t <= 1e-8) { e.t = 0; e.st = 'pos'; }
        else this.openingWave = true;
      }
      return;
    }

    // Стрельба через 0,12 с покоя
    const target = h.still > 0 ? this.pickTarget(this.enemies) : null;
    this.aimEnemy = target;
    const w = this.stats.weapon;
    const close = w === 'demon' || w === 'sword' || w === 's-0-0';
    const candidate = close && !h.still ? this.pickTarget(this.enemies, true) : target;
    this.closeTarget = close && candidate && this.los(h.x, h.y, candidate.x, candidate.y) && dist(h.x, h.y, candidate.x, candidate.y) <= meleeArea(w, w === 'sword' && h.still >= .9).reach ? candidate : null;
    this.aimReady = this.releaseT > 0;
    if (h.still >= (this.stats.weapon === 'staff' ? (this.stats.weaponRank ?? 0) >= 13 ? .036 : (this.stats.weaponRank ?? 0) >= 7 ? .06 : .12 : .12) && h.cd <= 0 && target) {
      this.fire(target); this.aimReady = true;
      if (this.walkedOnce && this.onFirstStopShot) { this.onFirstStopShot(); this.onFirstStopShot = undefined; }
      if (this.sound) sfx('shot'); h.cd = this.stats.period / (this.resonance === 'utility' ? 1.2 : 1) / (this.ability.rate?.(h.hp/h.max) ?? 1) / (this.roomClock < this.braceletUntil && this.gearRank('invincible_bracelet') >= 14 ? 1.21 : 1) * (this.gearRank('quickshot_bracelet') >= 0 && this.roomClock < (this.gearRank('quickshot_bracelet') >= 7 ? 3.5 : 1.5) ? .8 : 1) * (this.perks.has('string') ? 0.88 : 1) / ((this.perks.has('quick') ? 1.03 : 1) * this.weaponRate());
    }

    if (this.repeats?.length) retain(this.repeats, (shot) => {
      if (shot.at > this.roomClock) return true;
      if (!this.cleared) journal.arrows(this.arrows,shot.arrow);
      return false;
    });
    if (this.spec?.bargain === 'collapse' && this.roomClock >= this.pulseClock && !this.cleared && !this.crowded() && this.canEscape(this.spec.extendedDeal ? keeperPulse.radius : 1.45)) {
      const pulse = this.spec.extendedDeal ? keeperPulse : { interval: 4, radius: 1.45, warning: 1.4, damage: 18 };
      this.pulseClock = this.roomClock + pulse.interval;
      journal.trace(this.hazards,{ kind:'circle', x:h.x, y:h.y, r:pulse.radius, t:pulse.warning, dir:0, half:0, dmg:pulse.damage, src:'junctionPulse' });
    }
    this.updateEnemies(dt);
    this.updateArrows(dt);
    if (this.weaponFollowup?.length) journal.arrows(this.arrows,...this.weaponFollowup.splice(0));
    this.emitArrowTrails();
    this.updateDarkMarks();
    // Последний поверженный враг завершает бой до вражеской фазы урона.
    if (!this.enemies.length && this.waveIdx >= this.spec.waves.length) {
      this.shots = []; this.hazards = []; this.delayed = [];
    } else {
      this.updateShots(dt);
      if (!h.dead) this.updateHazards(dt);
    }
    if (h.dead) return;
    if (this.healNotice && (this.healNotice.left -= dt) <= 0) this.healNotice = undefined;
    retain(this.fx, f => (f.t -= dt) > 0);
    this.delayed = this.delayed.filter((d) => { d.t -= dt; if (d.t <= 0 && !this.cleared) { d.fn(); return false; } return d.t > 0; });
    this.updateContact(dt);
    this.updateDrops(dt);

    if (!this.cleared) {
      this.roomClock += dt;
    }
    retain(this.meleeFx, (fx) => (fx.life -= dt) > 0);
    this.updatePotion(dt);
    if (this.vein && this.waveIdx === 1 && dist(h.x,h.y,this.vein.x,this.vein.y) < .85) {
      this.veinTaken = true; this.vein = null;
      this.addFx(h.x,h.y-1,'+15 · в добычу','#ffdf80'); if (this.sound) sfx('coin');
    }
    if (!this.cleared) {
      if (h.dead) return;
      if (this.spec.challengeVersion === 2) this.updateJunction(dt);
      else if (this.spec.reinforcement && this.waveIdx === 1) this.updateReinforcement();
      else if (this.enemies.length <= (this.spec.challenge || this.spec.staged ? 0 : 1) && this.waveIdx < this.spec.waves.length && this.enemies.every((e) => e.st !== 'spawn')) this.spawnWave();
      if (!this.enemies.length && this.waveIdx >= this.spec.waves.length) {
        this.cleared = true; this.shots = []; this.hazards = []; this.clearT = 0.85;
      }
    } else if (this.clearT > 0) {
      this.clearT -= dt; if (this.clearT <= 0 || (this.drops.length === 0 && this.clearT < 0.42)) { this.clearT = 0; this.emitHud(); this.cb.onClear(this.kills, this.roomClock); }
    }
  }

  private updateReinforcement() {
    if (this.enemies.some((e) => e.st === 'spawn')) return;
    if (this.enemies.length > 1 && (this.roomClock < 6 || this.enemies.length > 2)) return;
    this.spawnWave();
    this.addFx(this.hero.x, this.hero.y - 1.3, 'Подкрепление с фланга', '#ffd2a0');
  }

  private updateJunction(dt: number) {
    this.junctionClock += dt;
    if (this.waveIdx < this.spec.waves.length && (!this.enemies.length || this.junctionClock >= 9 ||
      (this.junctionClock >= 4 && !this.enemies.some((e) => !e.elite)))) {
      this.spawnWave();
      this.addFx(this.hero.x, this.hero.y - 1.3, 'Вторая волна', '#ffd2a0');
    }
    if (!this.enemies.some((e) => e.st !== 'spawn')) return;
    if (this.spec.bargain === 'collapse' || (this.pulseClock -= dt) > 0 || this.crowded()) return;
    if (!this.canEscape(1.7)) { this.pulseClock=.25; return; }
    this.pulseClock = this.waveIdx > 1 ? 3.2 : 4.5;
    journal.trace(this.hazards,{ kind: 'circle', x: this.hero.x, y: this.hero.y, r: 1.7, dir: 0, half: 0, t: 1.15, dmg: 25, src: 'junctionPulse' });
  }

  private pickTarget(list: Enemy[], preview = false): Enemy | null {
    const h = this.hero, range = this.stats.range * (this.perks.has('bowline') ? 1.08 : 1);
    if (this.perks.has('throughWall') && this.inPillar(h.x, h.y, HERO_RADIUS)) return null;
    const d2 = (e: Enemy) => (e.x - h.x) ** 2 + (e.y - h.y) ** 2;
    const canAim = (e: Enemy) => this.canPierceCover() || (this.stats.weapon === 'ss-weapon' || this.stats.weapon === 'spear') || this.los(h.x, h.y, e.x, e.y);
    const current = list.find((e) => e.id === h.target && e.hp > 0 && e.st !== 'spawn');
    if (current && d2(current) <= range * range && canAim(current)) return current;
    let best: Enemy | null = null, bestDistance = range * range;
    for (const e of list) {
      if (e.st === 'spawn' || e.hp <= 0 || e === current) continue;
      const d = d2(e);
      if ((best ? d < bestDistance : d <= bestDistance) && canAim(e)) { best = e; bestDistance = d; }
    }
    if (!preview) h.target = best?.id ?? -1;
    return best;
  }

  private weaponFollowup: Arrow[] = [];
  private repeats: { at: number; arrow: Arrow }[] = [];
  private comboTimes: Record<string,number> = {};
  private comboReady(id: string, delay: number) {
    this.comboTimes ??= {};
    if (this.roomClock < (this.comboTimes[id] ?? 0)) return false;
    this.comboTimes[id] = this.roomClock + delay;
    return true;
  }
  private darkMarks: { enemy: Enemy; at: number; damage: number }[] = [];
  private arsenal = { heavySwings: 0, shots: 0, charge: 0, stacks: 0, stackUntil: 0, hasteUntil: 0, powerUntil: 0, hurtUntil: 0, guardUntil: 0, chain: 0, chainUntil: 0, shotStacks: 0, swordHits: 0, swordReady: false, painCrit: 0 };

  get weaponProgress() { return { swordHits: this.arsenal.swordHits, painCrit: this.arsenal.painCrit }; }
  set weaponProgress(progress: { swordHits: number; painCrit: number } | undefined) {
    this.arsenal.swordHits = Number.isFinite(progress?.swordHits) ? Math.min(10, Math.max(0, Math.floor(progress!.swordHits))) : 0;
    this.arsenal.painCrit = Number.isFinite(progress?.painCrit) ? Math.min(.45, Math.max(0, progress!.painCrit)) : 0;
  }

  private runBonuses() {
    return runUpgradeBonuses(this.perks, this.hero.hp / this.hero.max, this.roomClock, this.inspireUntil);
  }

  private weaponRate() {
    const { weapon: w, weaponRank: r = 0 } = this.stats, a = this.arsenal;
    const rate = 1 + this.runBonuses().rate;
    if (!a) return rate;
    const now = this.roomClock;
    return rate * (w === 'needler' && r >= 3 && now < (r >= 9 ? 5 : 3) ? 1.25 : 1) *
      (a.hasteUntil > now ? (r >= 13 ? 1.22 : 1.14) : 1) *
      (w === 'sword' && this.hero.still >= .9 ? .85 : 1) *
      (w === 'sword' && r >= 7 && a.hurtUntil > now ? (r >= 13 ? 1.20 : 1.12) : 1);
  }

  private fire(t: Enemy) {
    journal.fire(t);
    const h = this.hero, st = this.stats;
    const w = st.weapon, r = st.weaponRank ?? 0, a = this.arsenal ??= { heavySwings: 0, shots: 0, charge: 0, stacks: 0, stackUntil: 0, hasteUntil: 0, powerUntil: 0, hurtUntil: 0, guardUntil: 0, chain: 0, chainUntil: 0, shotStacks: 0, swordHits: 0, swordReady: false, painCrit: 0 };
    const rank = this.roomClock, distance = dist(h.x, h.y, t.x, t.y);
    const twoHand = w === 'sword' && h.still >= .9;
    const ang = Math.atan2(t.y - h.y, t.x - h.x);
    const meleeWeapon: MeleeWeapon | null = w === 'demon' || w === 'sword' || w === 's-0-0' ? w : null;
    const area = meleeWeapon ? meleeArea(meleeWeapon, twoHand) : null;
    const melee = area !== null && distance <= area.reach && this.los(h.x, h.y, t.x, t.y);
    const directions = extraArrowPattern(this.perks);
    a.shots++;
    const chargedShot = w === 'crossbow' && a.charge >= CROSSBOW_CHARGE_TIME;
    if (chargedShot) a.charge = 0;
    const secondPunch = w === 's-0-0' && melee && a.chain === 1 && a.chainUntil > rank;
    if (w === 's-0-0') {
      a.chain = melee && !secondPunch ? 1 : 0;
      a.chainUntil = rank + 3;
    }
    const stormHits = w === 's-1-0' ? a.chain : 0;
    const extraCrit = secondPunch && r >= 5 ? .1
      : stormHits ? Math.min(r >= 9 ? .28 : .20, stormHits * .01)
      : w === 'staff' && r >= 3 ? (1 - t.hp / t.max) * (r >= 9 ? .20 : .12)
      : w === 'crossbow' && r >= 3 && (!chargedShot || r >= 14) ? Math.min(1, distance / 8) * (chargedShot ? .09 : r >= 14 ? .17 : r >= 9 ? .11 : .06)
      : a.hurtUntil > rank && r >= 7 && (w === 'demon' || w === 'sword') ? (r >= 13 ? .15 : .09) : 0;
    const run = this.runBonuses();
    const criticalCap = run.critAura ? .65 : run.crit > 0 || extraCrit > 0 || r === 14 && w === 'bow' ? .45 : .30;
    const crit = Math.random() < Math.min(criticalCap, st.crit + extraCrit + run.crit + (this.perks.has('eye') ? .1 : 0));
    if (w === 'crossbow' && crit && r >= 5 && Math.random() < .65) a.charge = addCrossbowCharge(a.charge, .15);
    if (w === 'demon' && melee) a.guardUntil = rank + .23;
    const damageMul = chargedShot ? crossbowMultiplier(r)
      : w === 'sword' && melee ? (twoHand ? 1.95 : 1.80) / 1.5 : melee ? (secondPunch ? 2.30 : 1.85) / (w === 's-0-0' ? 1.75 : 1.5)
      : w === 'scythe' && r >= 7 ? 1 + Math.max(0, 1 - distance / 5) * (r >= 13 ? .27 : .18) : 1;
    const invincible = this.gearRank('invincible_bracelet');
    const critPower = st.critPower + Math.min(r >= 9 ? .50 : .44, stormHits * .02) + run.critPower + (invincible >= 7 && this.roomClock < this.braceletUntil ? invincible >= 13 ? .55 : .30 : 0) + (w === 'demon' && r >= 4 ? a.painCrit : 0);
    const distanceRun = this.stopDistance || h.run;
    const bowStep = w === 'bow' && distanceRun >= 1.6 && h.still < .22;
    this.releaseT = 0.10;
    const swordFinisher = w === 'sword' && twoHand && a.swordReady;
    if (swordFinisher) a.swordReady = false;
    const doubleCrit = crit && w === 'ss-weapon' && Math.random() < (.10 + (r >= 10 ? .05 * h.hp / h.max : 0));
    const warGod = this.gearRank('ss-bracelet') >= 0 && rank < 6;
    const rage = w === 's-0-0' && r >= 7 ? 1 + .35 * (1 - h.hp / h.max) : 1;
    const base = this.attackPower() * this.defensiveVolley() * (melee ? 1 + this.gearBonus('closeHit') : 1) * rage * (warGod ? 1.20 : 1) * (doubleCrit ? (r >= 10 ? 1.8 : 1.5) : 1) * damageMul * (swordFinisher ? 1.25 : 1) * (bowStep && r >= 7 ? (r >= 13 ? 1.25 : 1.16) : 1) * (crit ? critPower : 1) * (this.charged ? 1.2 : 1); this.charged = false;
    this.stopDistance = h.run = 0;
    const style = this.spec?.style;
    const dash = style === 'dash' && this.dashReady;
    this.dashReady = false;
    this.runSeconds = 0;
    const focused = style === 'focus' && h.still >= 1;
    const amp = (this.tempoReady ? 1.3 : 1) * (dash ? 1.25 : focused ? 1.24 : 1);
    if (dash) this.addFx(h.x,h.y-1,'С разбега +25%','#ffce79');
    if (style === 'guard' && ++this.styleShots % 5 === 0 && this.roomClock >= this.styleReady) {
      this.styleReady = this.roomClock + 5;
      const shield = Math.max(1,Math.round(h.max*.06));
      this.giveShield(shield,3,'style'); this.addFx(h.x,h.y-1,'◇ +'+shield,'#a6dcff');
    }
    const rush = this.tempoReady;
    if (this.tempoReady) { this.tempoReady = false; this.tempoCd = 3; }
    h.aim = this.shotAngle = ang;
    const pierce = (this.perks.has('pierce') ? 1 : 0) + (w === 'ss-weapon' ? 2 : 0) + Number(chargedShot && r >= 2 || w === 'spear' && r >= 14 || twoHand && r >= 1);
    const stormStrike = w === 's-1-0' && a.shots % 4 === 0;
    const volleyBursts = stormStrike || this.perks.has('boltArrow') || this.perks.has('darkArrow') || this.perks.has('holyArrow') ? new Set<ElementBurst>() : undefined;
    const mk = (a: number, mul: number): Arrow => ({
      volleyBursts,
      x: h.x, y: h.y, vx: Math.cos(a) * st.arrowSpeed, vy: Math.sin(a) * st.arrowSpeed, dist: 0,
      dmg: base * mul * amp, crit, pierce, hit: new Set(), target: t.id, ranged: 0, melee, twoHand, chargedShot, homing: w === 'staff', passesCover: w === 'ss-weapon' || w === 'spear' || this.canPierceCover(), bounce: w === 'spear' && r >= 5 ? 2 : 0, perkBounce: this.perks.has('wallBounce'),
    });
    const frontDamage = (this.perks.has('split') ? (melee ? 1.3 : .65) : 1) +
      (melee && this.perks.has('multishot') ? ARROW_TUNING.multiDamage : 0);
    const main = mk(ang, melee ? 1 : frontDamage);
    main.rush = rush && this.perks.has('close');
    main.stormStrike = stormStrike;
    main.heroBonus = this.ability.volley();
    if (melee && meleeWeapon && area) {
      const strikes = [{ offset: 0, damage: frontDamage }, ...directions];
      for (const { offset } of strikes) {
        this.meleeFx.push({ x: h.x, y: h.y, angle: ang + offset, life: MELEE_DURATION, kind: meleeWeapon, heavy: twoHand, crit, secondary: offset !== 0 });
      }
      // Сначала цель прицела; пересечения взмахов дают одно попадание, а не повторные эффекты.
      for (const e of [t, ...this.enemies.filter((e) => e !== t)]) {
        if (e.hp <= 0 || e.st === 'spawn') continue;
        const dx = e.x - h.x, dy = e.y - h.y;
        let multiplier = 0;
        for (const { offset, damage } of strikes) {
          if (inMeleeArea(dx, dy, ang + offset, area.reach, area.half)) multiplier += damage;
        }
        if (!multiplier || !this.los(h.x, h.y, e.x, e.y)) continue;
        if (st.accuracy && Math.random() < missRate(st.accuracy, this.spec.horizon, isBoss(e.type), e.elite)) {
          this.addFx(e.x, e.y - .6, 'Промах', '#d9e2e6');
          continue;
        }
        const angle = Math.atan2(dy, dx);
        main.hit.add(e.id);
        this.hitEnemy(e, { ...main, dmg: main.dmg * multiplier, vx: Math.cos(angle), vy: Math.sin(angle), dist: Math.hypot(dx, dy) });
      }
    } else if (this.perks.has('split')) {
      const px = -Math.sin(ang) * 0.2, py = Math.cos(ang) * 0.2;
      const extra = mk(ang, 0.65);
      if (chargedShot) {
        extra.chargedShot = false;
        extra.dmg /= damageMul;
        if (r >= 2) extra.pierce--;
      }
      main.x += px; main.y += py; extra.x -= px; extra.y -= py; extra.ranged = 1;
      journal.arrows(this.arrows,main, extra);
    } else journal.arrows(this.arrows,main);
    const extraShot = (angle: number, damage: number, homing = false): Arrow => ({
      ...mk(angle, damage), ranged: 1, homing: homing && w === 'staff', chargedShot: false, melee: false, twoHand: false,
      pierce: 0, bounce: 0, dmg: this.attackPower() * amp * damage * (crit ? critPower : 1),
    });
    const extras = this.ability.extras?.(h.hp / h.max) ?? 0;
    for (let i = 0; i < extras; i++) journal.arrows(this.arrows,extraShot(ang + (i % 2 === 0 ? 1 : -1) * (.06 + Math.floor(i / 2) * .075), this.ability.extraPower ?? .42));
    if (warGod) journal.arrows(this.arrows,extraShot(ang + .045, .7));
    const split = this.gearRank('split_bracelet');
    if (split >= 0 && a.shots % 4 === 1) journal.arrows(this.arrows,extraShot(ang, .32 * (split >= 5 ? 1.15 : 1) * (split >= 7 ? 1 + (1 - h.hp / h.max) * (split >= 14 ? .45 : .30) : 1), true));
    const shield = this.gearRank('shield_bracelet');
    if (shield >= 7 && crit && Math.random() < (shield >= 14 ? .25 : .15)) this.giveShield(8, 2.5, 'critical');
    if (!melee && this.perks.has('multishot')) {
      const arrow = extraShot(ang, ARROW_TUNING.multiDamage, true);
      (this.repeats ??= []).push({ at: rank + ARROW_TUNING.multiDelay, arrow });
    }
    if (!melee) for (const { offset, damage } of directions) journal.arrows(this.arrows,extraShot(ang + offset, damage));
    if (bowStep && r >= 5 && h.hp < h.max * .45 && Math.random() < .4) journal.arrows(this.arrows,{ ...mk(ang + .055, .55), ranged: 1 });
    if (twoHand && melee && r >= 3 && ++a.heavySwings % (r >= 5 ? (h.hp < h.max / 2 ? 2 : 3) : 4) === 0) {
      this.nova.push({ x: h.x, y: h.y, t: .25, c: '#f4cf8f' });
      for (const e of this.enemies.slice()) if (e.st !== 'spawn' && dist(h.x, h.y, e.x, e.y) <= 3 && this.los(h.x, h.y, e.x, e.y)) this.damageEnemy(e, base * (r >= 9 ? .65 : .45));
    }

  }

  private attackPower() {
    const a = this.arsenal, r = this.stats.weaponRank ?? 0;
    const power = this.ability?.power?.(this.hero.hp / this.hero.max, this.spec?.victories ?? this.spec?.node ?? 0, this.stats.weapon) ?? 1;
    if (!a) return this.stats.dmg * power * (1 + (this.perks.has('force') ? BASIC_PERK_BONUS : 0) + this.runBonuses().attack);
    const stacks = a.stackUntil > this.roomClock ? a.stacks : 0;
    const stormBoost = this.stats.weapon === 's-1-0' && r >= 7 && a.powerUntil > this.roomClock;
    const relic = this.stats.relic;
    const conditional = (this.heartsTaken ? relicFraction(relic, 'afterHeart') : 0) +
      (this.landedCrit ? relicFraction(relic, 'afterCrit') : 0) +
      (this.kills ? relicFraction(relic, 'afterKill') : 0) +
      (this.lostHealth ? relicFraction(relic, 'afterHit') : 0);
    const heartPower = this.heartsTaken && this.gearRank('s-0-4') >= 5 ? 1.25 : 1;
    return this.stats.dmg * power * (this.resonance === 'attack' ? 1.18 : 1) * (1 + conditional) * heartPower * (stormBoost ? 1.25 : 1) * (1 + (this.perks.has('force') ? BASIC_PERK_BONUS : 0) + this.runBonuses().attack) *
      (1 + stacks * (r >= 13 ? .023 : .016) + (this.stats.weapon === 'sword' && r >= 4 ? Math.min(.20, a.swordHits * .02) : 0) + (this.stats.weapon === 'needler' && r >= 14 && a.powerUntil > this.roomClock ? a.shotStacks * .045 : 0) + (this.stats.weapon === 'scythe' && a.powerUntil > this.roomClock ? .14 : 0));
  }

  private canPierceCover() {
    const rank = this.gearRank('piercer_locket');
    return rank >= 0 && this.hero.hp < this.hero.max * (rank >= 7 ? .45 : .30);
  }
  private recall(a: Arrow, rank: number) {
    a.returning = true;
    a.outward = a.dist;
    a.dist = 0;
    a.hit.clear();
    a.ranged = 1; // Обратный проход не повторяет основные навыки.
    a.perkBounce = false;
    a.passesCover = true;
    a.dmg *= returnRatio(rank) * (rank >= 14 ? 1 + .05 * Math.min(4, a.struck ?? 0) : 1);
    return true;
  }
  private updateArrows(dt: number) {
    const baseRange = this.stats.range * (this.perks.has('bowline') ? 1.08 : 1);
    this.arrows = this.arrows.filter((a) => {
      const blade = this.stats.weapon === 'boomerang' && !a.elementalOnly;
      const rank = this.stats.weaponRank ?? 0;
      if (a.returning) {
        const dx = this.hero.x - a.x, dy = this.hero.y - a.y;
        const remaining = Math.hypot(dx, dy);
        if (remaining < .12 || a.dist > baseRange * 3) return false;
        const speed = Math.min(remaining / dt, this.stats.arrowSpeed * (rank >= 5 ? 1.25 : 1));
        a.vx = dx * speed / remaining;
        a.vy = dy * speed / remaining;
      }
      const range = a.returning ? Infinity : a.maxRange ?? baseRange + (this.perks.has('wallBounce') && (a.banked || a.perkBounce) ? ARROW_TUNING.bankRange : 0);
      if (a.homing) {
        const target = this.enemies.find((e) => e.id === a.target && e.st !== 'spawn');
        if (target) {
          const from = Math.atan2(a.vy, a.vx), to = Math.atan2(target.y - a.y, target.x - a.x);
          const delta = Math.atan2(Math.sin(to - from), Math.cos(to - from));
          const turn = Math.sign(delta) * Math.min(Math.abs(delta), 4.5 * dt);
          const speed = Math.hypot(a.vx, a.vy);
          a.vx = Math.cos(from + turn) * speed; a.vy = Math.sin(from + turn) * speed;
        }
      }
      const speed = Math.hypot(a.vx, a.vy);
      const step = Math.min(dt, (range - a.dist) / speed);
      if (!(step > 0)) { if (blade && !a.returning) return this.recall(a, rank); this.miss(a); return false; }
      const dx = a.vx * step, dy = a.vy * step;
      const wall = firstWall(a.x, a.y, dx, dy, a.passesCover ? [] : this.pillars, ARROW_RADIUS);
      const tw = wall?.t ?? Infinity;
      const nx = a.x + dx, ny = a.y + dy;
      let te = Infinity, hitE: Enemy | null = null;
      for (const e of this.enemies) {
        if (e.hp <= 0 || e.st === 'spawn' || a.hit.has(e.id)) continue;
        const t = movingHit(a.x, a.y, dx, dy, e, e.r + ARROW_RADIUS, 0, step / dt);
        if (t >= te) continue;
        const at = positionAt(e, t * step / dt);
        if (!a.passesCover && !this.los(a.x + dx * t, a.y + dy * t, at.x, at.y)) continue;
        te = t; hitE = e;
      }
      if (tw <= te + HIT_EPSILON && tw <= 1) {
        if (!wall || !(a.bounce || a.perkBounce)) {
          if (blade && !a.returning) {
            a.x += dx * tw; a.y += dy * tw; a.dist += speed * step * tw;
            return this.recall(a, rank);
          }
          this.attackImpact(a.x + dx * tw, a.y + dy * tw, .2, 'arrow');
          this.miss(a); return false;
        }
        if (a.bounce) { a.bounce--; a.banked = true; a.dmg *= 1.13; }
        else { a.perkBounce = false; a.banked = true; a.dmg *= ARROW_TUNING.wallDamage; }
        a.homing = false;
        a.dist += Math.hypot(dx, dy) * wall.t;
        a.x += dx * wall.t; a.y += dy * wall.t;
        if (wall.flipX) { a.vx *= -1; a.x += Math.sign(a.vx) * .002; }
        if (wall.flipY) { a.vy *= -1; a.y += Math.sign(a.vy) * .002; }
        snapshotPosition(a);
        return true;
      } // при совпадении стена важнее
      if (hitE && te <= 1) {
        a.dist += Math.hypot(dx, dy) * te;
        a.x += dx * te; a.y += dy * te;
        if (this.stats.accuracy && Math.random() < missRate(this.stats.accuracy, this.spec.horizon, isBoss(hitE.type), hitE.elite)) {
          this.addFx(hitE.x, hitE.y - .6, 'Промах', '#d9e2e6');
          this.miss(a);
          if (blade) { a.hit.add(hitE.id); return true; }
          return false;
        }
        a.hit.add(hitE.id);
        if (a.elementalOnly) this.damageEnemy(hitE, a.dmg * this.elementalExposure(hitE), false, ELEMENTS.holyArrow.color);
        else {
          if (blade) {
            const length = a.outward ?? a.dist;
            const reach = Math.min(1, length / baseRange) * (rank >= 13 ? .16 : rank >= 7 ? .10 : 0);
            const falloff = a.pierce > 0 ? .85 : .67;
            const scale = (rank >= 5 ? 1.04 : 1) * (1 + reach) * Math.pow(falloff, a.hit.size - 1);
            if (!a.returning) a.struck = (a.struck ?? 0) + 1;
            this.hitEnemy(hitE, { ...a, dmg: a.dmg * scale });
          } else this.hitEnemy(hitE, a);
          if (a.ranged === 0 && !a.ricochet && this.perks.has('ricochetArrow')) {
            const to = this.elementTargets(hitE, ARROW_TUNING.ricochetRadius, 1, a.hit,
              (foe) => dist(a.x, a.y, foe.x, foe.y) - foe.r <= range - a.dist)[0];
            if (to) {
              const angle = Math.atan2(to.y - a.y, to.x - a.x), speed = Math.hypot(a.vx, a.vy);
              a.vx = Math.cos(angle) * speed; a.vy = Math.sin(angle) * speed;
              a.origin = hitE;
              a.dmg *= ARROW_TUNING.ricochetDamage; a.ricochet = true; a.homing = false; a.ranged = 1; a.chargedShot = false;
              return true;
            }
          }
        }
        if (blade) return true;
        if (a.pierce > 0) { a.pierce--; a.dmg *= a.elementalOnly ? 1 : a.chargedShot && (this.stats.weaponRank ?? 0) >= 3 ? (this.stats.weaponRank! >= 9 ? .95 : .65 * 1.35) : .65; return true; }
        return false;
      }
      a.x = nx; a.y = ny; a.dist += Math.hypot(dx, dy);
      if (a.dist > range + 0.5) { this.miss(a); return false; }
      return true;
    });
  }
  private miss(a: Arrow) {
    journal.event('miss',a.x,a.y);
  }


  private hitEnemy(e: Enemy, a: Arrow) {
    const primary = a.ranged === 0 && a.hit.size === 1 && !a.banked;
    const bonus = primary ? (a.heroBonus || this.ability.hit(e.id)) : 0;
    let dmg = a.dmg * (1 + bonus / 100) * (this.perks.has('close') && a.dist < 3 ? 1.18 : 1);
    if (this.ability?.build?.id === 'athena' && a.dist < 3) dmg *= 1.18;
    if (primary && this.ability?.kind === 'flare') {
      e.verdict = (e.verdict ?? 0) + 1;
      if (e.verdict === 3) { dmg *= 1 + .48 * this.ability.hitStrength; e.verdict = 0; }
    }
    if (primary && this.ability?.kind === 'staff' && e.hp < .25 * e.max) dmg *= 1.12;
    if (bonus) {
      const hero = HEROES[this.ability.build.id];
      this.addFx(e.x + 0.35, e.y - 1.25, hero.sigil, hero.color);
    }
    if (e.type === 'moth' && (e.exposedByDash ?? 0) > this.roomClock) dmg *= 1.25;
    if (e.type === 'watcher' && e.st !== 'stun') {
      const dot = (a.vx * e.fx + a.vy * e.fy) / Math.hypot(a.vx, a.vy);
      if (dot < -0.2) { dmg *= 0.4; if (this.sound) sfx('block'); }
    }
    if (this.perks.has('finisher') && !isBoss(e.type) && e.hp < e.max * .30) dmg *= 1.4;
    const nm = this.stats.named;
    if (primary && a.crit && nm.includes('critReload') && this.hero.reloadCd <= 0) { this.hero.cd = 0; this.hero.reloadCd = 3; this.addFx(this.hero.x, this.hero.y - 0.8, 'отдача', '#f2b544'); }
    const w = this.stats.weapon, r = this.stats.weaponRank ?? 0, state = this.arsenal, now = this.roomClock;
    if (w === 'demon' && r >= 3) dmg *= 1 + (r >= 9 ? .22 : .18) * Math.max(0, e.hp / e.max);
    const sizeBonus = Math.max(0, Math.min(.25, (e.r - .34) * .30));
    if (w === 'sword' && a.melee || w === 'staff' && r >= 14) dmg *= 1 + sizeBonus;
    if (w === 'spear' && r >= 3 && primary) {
      const chain = state.chainUntil > now ? state.chain : 0;
      dmg *= 1 + chain * (r >= 9 ? .04 : .03);
      state.chain = Math.min(10, chain + 1); state.chainUntil = now + 3;
    }
    if (w === 's-1-0' && primary) state.chain = Math.min(28, state.chain + 1);
    if (w === 'sword' && primary && r >= 4) state.swordHits = Math.min(10, state.swordHits + 1);
    if (w === 'sword' && r >= 14 && primary && a.twoHand && !a.melee) {
      const chain = state.chainUntil > now ? state.chain : 0;
      state.chain = (chain + 1) % 3; state.chainUntil = now + 3;
      if (state.chain === 0) state.swordReady = true;
    }
    const execute = w === 'scythe' && r >= 3 && primary && !isBoss(e.type) && !e.elite && e.hp / e.max < (r >= 9 ? .35 : .30) && Math.random() < .50;
    if (execute) { e.shield = 0; dmg = Math.max(dmg, e.hp / this.enemyArmor(e) + 1); }
    if (primary && w === 'crossbow' && a.chargedShot && r >= 7) e.slow = Math.max(e.slow, r >= 13 ? 1.6 : 1.1);
    if (primary && w === 'needler') {
      if (r >= 5) {
        e.exposureStacks = Math.min(3, ((e.exposedUntil ?? 0) > now ? e.exposureStacks ?? 0 : 0) + 1);
        e.exposedUntil = now + 3;
      }
      if (r >= 7 && Math.random() < .65) { state.stacks = Math.min(5, (state.stackUntil > now ? state.stacks : 0) + 1); state.stackUntil = now + 2; }
      if (r >= 14 && Math.random() < .22) { state.shotStacks = Math.min(3, (state.powerUntil > now ? state.shotStacks : 0) + 1); state.powerUntil = now + 2; }
    }
    if (primary && (a.crit && ((w === 'bow' && r >= 14) || (w === 'spear' && r >= 7)) || w === 'sword' && r >= 3)) state.hasteUntil = now + (w === 'sword' && r >= 9 ? 2.5 : 1.8);
    if (a.rush && primary && a.dist < 3 && this.comboReady('rush',3)) {
      dmg += this.attackPower() * .25;
      this.burst(e.x,e.y,'#ffbc59',5);
    }
    this.damageEnemy(e, dmg, a.crit,undefined,this.stats.weapon,a);
    if (e.hp > 0 && dmg > 0) this.pushOnHit(e, a);
    if (a.ricochet && a.origin && a.origin.hp > 0 && this.perks.has('boltArrow') &&
        this.los(e.x,e.y,a.origin.x,a.origin.y) && this.comboReady('storm',1.5)) {
      this.zap(e,a.origin,this.attackPower() * .35,'#75ecff');
    }
    if (primary && dmg > 0) {
      this.counterWindowUntil = this.roomClock + 2;
      if (e.hp > 0) this.armorStrike(e);
    }
    if (e.hp <= 0 && primary) {
      if (w === 'demon' && r >= 1 && a.melee && this.hero.hp < this.hero.max * .45) this.heal(.035);
      if (execute && r >= 5) state.hasteUntil = now + 2;
      if (execute && r >= 14) {
        state.powerUntil = now + 2;
        if (Math.random() < .4) for (const foe of this.enemies.slice()) if (foe.st !== 'spawn' && dist(e.x, e.y, foe.x, foe.y) < 1.8) this.damageEnemy(foe, this.attackPower() * .4);
      }
      if (w === 'staff' && r >= 5 && Math.random() < .38) {
        const next = this.enemies.find((foe) => foe.st !== 'spawn' && dist(e.x, e.y, foe.x, foe.y) < 6 && this.los(e.x, e.y, foe.x, foe.y));
        if (next) {
          const angle = Math.atan2(next.y - e.y, next.x - e.x);
          this.weaponFollowup.push({ ...a, x: e.x, y: e.y, vx: Math.cos(angle) * this.stats.arrowSpeed, vy: Math.sin(angle) * this.stats.arrowSpeed,
            dist: 0, dmg: this.attackPower() * .55, pierce: 0, hit: new Set([e.id]), target: next.id, ranged: 1, chargedShot: false });
        }
      }
    }
    if (primary && this.ability) {
      const element = this.ability.element?.();
      if (element) {
        const before = e.frostUntil ?? 0;
        this.applyArrowElements(e, a, new Set([element]), false, this.ability.elementScale?.() ?? 1);
        if (this.ability.build?.id === 'rolla' && !isBoss(e.type) && (e.frostUntil ?? 0) > before) e.frostUntil! += .35;
      }
      const pulse = this.ability.pulse?.(this.stats.weapon);
      if (pulse) {
        const color = element ? ELEMENTS[element].color : HEROES[this.ability.build.id].color;
        for (const target of [e, ...this.elementTargets(e, 3, pulse.limit - 1)]) {
          if (target.hp <= 0) continue;
          const falloff = target === e ? 1 : .5;
          this.damageEnemy(target, this.attackPower() * pulse.power * falloff, false, color);
          if (this.ability.kind === 'thunder' && target.hp > 0 && !isBoss(target.type) && target.st !== 'spawn' && !target.impulse && this.roomClock >= (target.impactUntil ?? 0)) {
            const dx = target.x - this.hero.x, dy = target.y - this.hero.y;
            const length = Math.hypot(dx,dy) || 1;
            target.impulse = {dx:dx*.12/length,dy:dy*.12/length,left:.14,strength:.12};
            target.impactUntil = this.roomClock + .22;
          }
          if (pulse.slow && target.hp > 0) {
            target.frostUntil = Math.max(target.frostUntil ?? 0,this.roomClock + (isBoss(target.type) ? .25 : .75));
            this.shatter(target,target.x-this.hero.x,target.y-this.hero.y);
          }
        }
        if (pulse.heal && this.roomClock >= this.meteorAt) {
          this.meteorAt = this.roomClock + 2;
          this.restoreHealth(this.hero.max * pulse.heal);
        }
      }
    }
    if (a.stormStrike) this.applyArrowElements(e, a, new Set(['boltArrow']), false);
    if (primary && this.roomClock >= this.nextElementAt && this.stats.gearRanks) {
      const gearElements = new Set<Element>();
      if (this.gearRank('frozen_bracelet') >= 0) gearElements.add('frostArrow');
      if (this.gearRank('thunder_bracelet') >= 0 || this.gearRank('s-1-1') >= 3 || this.gearRank('s-1-3') >= 3) gearElements.add('boltArrow');
      if (this.gearRank('blazing_bracelet') >= 0) gearElements.add('ember');
      this.nextElementAt = gearElements.size ? this.roomClock + 5 : Infinity;
      this.applyArrowElements(e, a, gearElements, false);
      this.applyArrowElements(e, a);
    } else this.applyArrowElements(e, a);
    if (e.hp > 0 && this.perks.has('ember') && this.perks.has('poisonArrow') &&
        e.burns?.some(dot=>dot.id==='ember') && e.burns.some(dot=>dot.id==='poisonArrow') && this.comboReady('flash',3)) {
      this.nova.push({x:e.x,y:e.y,t:.4,c:'#c7ff63'});
      this.burst(e.x,e.y,'#ff913d',6);
      const power = this.attackPower()*.42;
      for (const foe of [e,...this.elementTargets(e,2,3)]) this.damageEnemy(foe,power,false,'#e6ff88');
    }
    if (primary) this.triggerBell();
  }

  private elementTargets(origin: Enemy, radius: number, limit: number, visited?: Set<number>, eligible?: (enemy: Enemy) => boolean) {
    return this.enemies.filter((e) => e !== origin && e.hp > 0 && e.st !== 'spawn' && !visited?.has(e.id) && (!eligible || eligible(e)) &&
      dist(e.x, e.y, origin.x, origin.y) <= radius && this.los(origin.x, origin.y, e.x, e.y))
      .sort((a, b) => dist(a.x, a.y, origin.x, origin.y) - dist(b.x, b.y, origin.x, origin.y)).slice(0, limit);
  }

  private shatter(e:Enemy,vx:number,vy:number) {
    if (!this.perks.has('pierce') || !this.perks.has('frostArrow') || !this.comboReady('ice',2)) return;
    this.burst(e.x,e.y,'#9cecff',5);
    const behind = this.elementTargets(e,3,3,undefined,foe=>{
      const dx=foe.x-e.x, dy=foe.y-e.y;
      return dx*vx+dy*vy >= .5*Math.hypot(dx,dy)*Math.hypot(vx,vy);
    });
    for (const foe of behind) this.zap(e,foe,this.attackPower()*.35,'#a3ecff');
  }

  private applyArrowElements(e: Enemy, a: Arrow, granted?: Set<Element>, includePerks = true, heroScale = 1) {
    const activeElements = ELEMENT_IDS.filter((id) => granted?.has(id) || includePerks && this.perks.has(id));
    if (!activeElements.length) return false;
    let applied = false;
    const now = this.roomClock, timers = e.elemental ??= {};
    const power = this.attackPower() * (a.ranged === 0 && a.hit.size === 1 && !a.banked ? 1 : ARROW_TUNING.extraElementPower);
    const scale = (id: Element) => heroScale * power * (1 + relicFraction(this.stats?.relic, 'skill')) * (1 + .02*(this.stats.training?.rune ?? 0)) * (1 + Math.min(.6, this.gearBonus(id) + this.gearBonus('magic'))) * (id !== 'holyArrow' && this.perks.has('elementBoost') ? ELEMENT_BOOST : 1) *
      (id !== 'holyArrow' && this.perks.has('elementCrit') && Math.random() < ELEMENT_CRIT_CHANCE ? ELEMENT_CRIT_POWER : 1);
    for (const id of activeElements) {
      if ((timers[id] ?? 0) > now) continue;
      if (id === 'ember' || id === 'poisonArrow') {
        if (e.hp <= 0) continue;
        const current = e.burns?.find(dot => dot.id === id);
        const cfg = ELEMENTS[id];
        const ticks = cfg.duration / cfg.interval;
        const damage = scale(id) * cfg.total / ticks;
        if (current && current.damage > damage) continue;
        if (current) { current.damage = damage; current.remaining = ticks; }
        else (e.burns ??= []).push({ id, next: now + cfg.interval, remaining: ticks, damage });
        applied = true;
      } else if (id === 'frostArrow' && e.hp > 0) {
        applied = true;
        const cfg = ELEMENTS[id]; timers[id] = now + cfg.cooldown;
        e.frostUntil = now + (isBoss(e.type) ? cfg.bossDuration : cfg.duration);
        this.shatter(e,a.vx,a.vy);
        this.damageEnemy(e, scale(id) * cfg.damage * this.elementalExposure(e), false, cfg.color,id);
      } else if (id === 'boltArrow') {
        if (a.volleyBursts?.has(id)) continue;
        a.volleyBursts?.add(id);
        applied = true;
        const cfg = ELEMENTS[id]; timers[id] = now + cfg.cooldown;
        const damage = scale(id);
        if (e.hp > 0) this.damageEnemy(e, damage * cfg.damage * this.elementalExposure(e), false, cfg.color,id);
        for (const target of this.elementTargets(e, cfg.radius, cfg.targets)) this.zap(e, target, damage * cfg.splash, cfg.color);
      } else if (id === 'darkArrow') {
        if (a.volleyBursts?.has(id)) continue;
        a.volleyBursts?.add(id);
        applied = true;
        const cfg = ELEMENTS[id]; timers[id] = now + cfg.cooldown;
        (this.darkMarks ??= []).push({ enemy: e, at: now + cfg.duration, damage: scale(id) * cfg.damage });
      } else if (id === 'holyArrow') {
        if (a.volleyBursts?.has(id)) continue;
        a.volleyBursts?.add(id);
        applied = true;
        const cfg = ELEMENTS[id]; timers[id] = now + cfg.cooldown;
        const angle = Math.atan2(a.vy, a.vx), damage = scale(id) * cfg.damage;
        for (const offset of [-Math.PI / 2, Math.PI / 2]) {
          const ray = angle + offset;
          (this.weaponFollowup ??= []).push({ x: e.x, y: e.y, vx: Math.cos(ray) * 18, vy: Math.sin(ray) * 18, dist: 0,
            dmg: damage, crit: false, pierce: 2, hit: new Set([e.id]), target: -1, ranged: 1, maxRange: cfg.reach, elementalOnly: true });
        }
      }
    }
    return applied;
  }

  private updateDarkMarks() {
    if (!this.darkMarks?.length) return;
    retain(this.darkMarks, ({ enemy, at, damage }) => {
      if (this.cleared) return false;
      if (at > this.roomClock) return true;
      const cfg = ELEMENTS.darkArrow;
      this.nova.push({ x: enemy.x, y: enemy.y, t: .30, c: cfg.color });
      if (this.perks.has('darkArrow') && this.perks.has('holyArrow') && this.comboReady('eclipse',6)) {
        this.giveShield(8,3,'eclipse');
        this.nova.push({x:this.hero.x,y:this.hero.y,t:.35,c:'#dfadff'});
      }
      const targets = this.elementTargets(enemy, cfg.radius, cfg.targets - Number(enemy.hp > 0));
      if (enemy.hp > 0) targets.unshift(enemy);
      for (const target of targets) this.damageEnemy(target, damage * this.elementalExposure(target), false, cfg.color,'dark');
      return false;
    });
  }

  private triggerBell() {
    const named = this.stats.named;
    if ((named.includes('bellDmg') || named.includes('bellShield')) && ++this.hero.shotN % 5 === 0) this.bellFx();
  }
  private elementalExposure(e: Enemy) { return (e.exposedUntil ?? 0) > this.roomClock ? 1 + .12 * (e.exposureStacks ?? 1) : 1; }

  private zap(from: Enemy, to: Enemy, dmg: number, color?: string) {
    this.zaps.push({ x1: from.x, y1: from.y, x2: to.x, y2: to.y, t: 0.25, color });
    if (this.enemies.includes(to)) this.damageEnemy(to, dmg * this.elementalExposure(to), false, color);
  }
  private bellFx() {
    const nm = this.stats.named;
    if (nm.includes('bellDmg')) { this.charged = true; this.addFx(this.hero.x, this.hero.y - 0.8, 'заряд +20%', '#e0a060'); }
    if (nm.includes('bellShield')) this.giveShield(6, 2, 'bell');
  }

  private heroicGuard(e: Enemy) {
    return this.spec?.route === 'heroic' && isBoss(e.type) && (e.st === 'sig' || e.st === 'atk' || (e.guardUntil ?? 0) > this.roomClock);
  }

  private enemyArmor(e: Enemy) {
    return (1 - enemyDefense(this.spec?.horizon ?? 1)) * (this.heroicGuard(e) ? .68 : 1);
  }

  private vestStrike(e: Enemy) {
    if (this.roomClock < this.armorReadyAt) return;
    const rank = this.gearRank('vest_of_dexterity');
    if (rank < 3 || dist(this.hero.x, this.hero.y, e.x, e.y) >= 4) return;
    this.armorReadyAt = this.roomClock + 2;
    const damage = this.attackPower() * (rank >= 9 ? .60 : .44) * (1 + relicFraction(this.stats?.relic, 'skill')) * (1 + .02 * (this.stats?.training?.rune ?? 0)) * (1 + Math.min(.6, this.gearBonus('boltArrow') + this.gearBonus('magic')));
    this.zaps.push({ x1: this.hero.x, y1: this.hero.y, x2: e.x, y2: e.y, t: .25, color: '#99ddff' });
    this.damageEnemy(e, damage, false, ELEMENTS.boltArrow.color);
  }

  private armorStrike(target: Enemy) {
    if (this.roomClock < this.armorReadyAt) return;
    if (this.gearRank('vest_of_dexterity') >= 3) return this.vestStrike(target);
    const gold = this.gearRank('golden_chestplate');
    const poison = this.gearRank('void_robe');
    const dark = this.gearRank('shadow_robe');
    if (Math.max(gold, poison, dark) < 3) return;
    const close = dist(this.hero.x, this.hero.y, target.x, target.y) <= 2.5;
    if (gold >= 3 && !close) return;
    const element = gold >= 3 ? 'ember' : poison >= 3 ? 'poisonArrow' : 'darkArrow';
    const fraction = gold >= 3 ? .24 : poison >= 3 ? (poison >= 9 ? .40 : .30) : (dark >= 9 ? .72 : .54);
    const color = ELEMENTS[element].color;
    const power = this.attackPower() * fraction * (1 + .02*(this.stats?.training?.rune ?? 0)) * (1 + relicFraction(this.stats?.relic, 'skill')) *
      (1 + Math.min(.6, this.gearBonus(element) + this.gearBonus('magic')));
    this.armorReadyAt = this.roomClock + (gold >= 3 ? 1.5 : poison >= 3 ? 2 : 3);
    const nearby = gold >= 3 ? this.elementTargets(target, 1.5, 2) : dark >= 3 ? this.elementTargets(target, 2, 1) : this.elementTargets(target, 3, 2);
    this.damageEnemy(target, power, false, color);
    for (const foe of nearby) if (foe.hp > 0) this.damageEnemy(foe, power * .5, false, color);
  }

  private damageEnemy(e: Enemy, dmg: number, crit = false, color?: string, source=color??"effect", arrow?:Arrow) {
    if (e.hp <= 0 && !this.enemies.includes(e)) return;
    const relic = this.stats.relic;
    if (relic && dmg > 0) {
      const air = e.type === 'moth';
      const ranged = air || e.type === 'copper' || e.type === 'binder' || e.type === 'root' || e.type === 'mother';
      const boost = relicFraction(relic, isBoss(e.type) ? 'boss' : e.elite ? 'elite' : 'mob') +
        relicFraction(relic, air ? 'air' : 'ground') + relicFraction(relic, ranged ? 'ranged' : 'melee') +
        (e.hp === e.max ? relicFraction(relic, 'first') : 0);
      dmg *= 1 + Math.min(.16, boost);
    }
    if (e.shield > 0 && dmg > 0) {
      const absorbed = Math.min(e.shield, dmg);
      e.shield -= absorbed; dmg -= absorbed;
      this.addFx(e.x - 0.26, e.y - 0.88, `◇${Math.round(absorbed)}`, '#a8d7fb');
      if (this.sound) sfx(e.shield <= 0 ? 'break' : 'block');
      if (e.shield <= 0) this.burst(e.x, e.y, '#a8d7fb', 4);
    }
    if (dmg > 0 && this.stats.gear) {
      const flying = e.type === 'moth';
      const distant = flying || ['copper', 'binder', 'root', 'mother'].includes(e.type);
      if (e.hp === e.max) dmg *= 1 + this.gearBonus('fullHealth');
      dmg *= 1 + Math.min(.30, this.gearBonus(flying ? 'air' : 'ground') + this.gearBonus(distant ? 'ranged' : 'melee') +
        this.gearBonus(isBoss(e.type) ? 'boss' : e.elite ? 'elite' : 'mob') +
        (['salt', 'watcher', 'binder', 'warden'].includes(e.type) ? this.gearBonus('human') : 0));
      if (this.gearRank('phantom_cloak') >= 7 && e.frostUntil > this.roomClock) dmg *= this.gearRank('phantom_cloak') >= 13 ? 1.15 : 1.10;
    }
    const unarmored=dmg; dmg *= this.enemyArmor(e);
    if (crit && dmg > 0) this.landedCrit = true;
    if ((e.windowUntil ?? 0) > this.roomClock) dmg *= 1.25;
    if (e.type === 'mother' && !this.enraged && e.hp > dmg && e.hp - dmg < e.max * motherThreshold(this.spec?.route)) {
      this.enraged = true; this.addFx(e.x,e.y-1.4,'ЯРОСТЬ','#ffae71'); if (this.sound) sfx('bell');
    }
    this.applyEnemyDamage(e, dmg,unarmored,crit,source,arrow);
    if (dmg > 0) {
      e.flash = 0.10;
      this.addFx(e.x, e.y - 0.6, `${Math.max(1, Math.round(dmg))}`, color ?? (crit ? '#f2b544' : '#ece6da'), e.id);
    }
    if (e.hp <= 0) {
      const bat = this.gearRank('vilebat_ring'), blood = this.gearRank('bloodthirsty_locket');
      let fraction = bat < 3 || isBoss(e.type) ? 0 : bat >= 14 ? .012 : bat >= 9 ? .009 : .007;
      if (blood >= 0 && this.hero.hp < this.hero.max * (blood >= 7 ? .27 : .16)) fraction += .02;
      this.kills++;
      if (this.perks.has('inspire') && this.roomClock >= this.inspireUntil) {
        this.inspireUntil = this.roomClock + INSPIRE_SECONDS;
      }
      const soulHeal = this.ability?.onKill?.() ?? 0;
      const flat = this.stats.named.includes('killHeal') ? 3 : 0;
      this.restoreHealth((this.hero.max * (fraction + soulHeal) + flat) * (blood >= 7 ? 1.2 : 1));
      if (this.sound) sfx('kill');
      this.killFx(e.x, e.y);
      if (this.stats.named.includes('killShield')) this.giveShield(6, 1.5, 'kill');
      this.enemies = this.enemies.filter((o) => o !== e);
      // Летящие снаряды и выпущенные волны самостоятельны, подготовка отменяется.
      for (const hazard of this.hazards ?? []) {
        if (hazard.owner === e && hazard.kind !== 'ring') hazard.cancelled = true;
      }
      this.spawnDrops(e);
    }
  }

  private spawnDrops(e: Enemy) {
    const drop = this.dropQueue.shift();
    if (!drop) return;
    const icons: Pickup['art'][] = (drop.gear ?? []).map(({ base, q }) => ({ kind: 'gear', base, q }));
    const relic = drop.relic && RELIC_BY_ID.get(drop.relic.id);
    if (relic) icons.push({ kind: 'relic', tier: relic.tier, icon: relic.icon, color: RELIC_RARITIES[relic.tier].color });
    icons.forEach((art, index) => {
      const offset = index - (icons.length - 1) / 2;
      const x = Math.max(.55, Math.min(COLS - .55, e.x + offset * .8));
      this.drops.push({ x, y: e.y, vx: offset * 1.5, vy: -.8, art, age: 0 });
    });
  }

  private updateDrops(dt: number) {
    const h = this.hero;
    for (const p of this.drops) {
      p.age += dt;
      const dx = h.x - p.x, dy = h.y - p.y, dd = Math.hypot(dx, dy) || 0.01;
      if ((this.cleared && p.age > 0.65) || (dd < 1.4 && p.age > 0.65)) {
        const sp = 7 + p.age * 4, st = Math.min(dd, sp * dt);
        p.x += (dx / dd) * st; p.y += (dy / dd) * st; if (dd < 0.3) p.got = true;
      } else {
        p.x = Math.max(0.3, Math.min(COLS - 0.3, p.x + p.vx * dt)); p.y = Math.max(0.3, Math.min(ROWS - 0.3, p.y + p.vy * dt));
        p.vx *= 0.88; p.vy *= 0.88;
      }
    }
    this.drops = this.drops.filter((p) => !p.got);
  }

  private shields: { value: number; time: number; source: string }[] = [];
  private giveShield(value: number, time: number, source = 'bracelet') {
    journal.event('shield',source,value,time);
    const layers = this.shields ??= [];
    const old = layers.find(layer => layer.source === source);
    if (old) { old.value = Math.max(old.value, value); old.time = Math.max(old.time, time); }
    else layers.push({ value, time, source });
    layers.sort((a,b) => a.time - b.time);
    this.updateShields(0);
  }
  private updateShields(dt: number, absorbed = 0) {
    if (!this.shields?.length) { this.hero.shield = Math.max(0, this.hero.shield - absorbed); return; }
    let total = 0;
    retain(this.shields, layer => {
      layer.time -= dt;
      if (layer.time <= 0) return false;
      const used = Math.min(absorbed, layer.value);
      absorbed -= used; layer.value -= used; total += layer.value;
      return layer.value > 0;
    });
    this.hero.shield = total;
  }

  private hurt(raw: number, src: string, attacker?: Enemy, origin?: { x: number; y: number }, zone?:Hazard) {
    const h = this.hero; if (h.inv > 1e-8 || h.dead || this.cleared) return;
    const w = this.stats.weapon, r = this.stats.weaponRank ?? 0, a = this.arsenal;
    const agile = this.gearRank('agile_locket');
    const dodge = (this.ability?.evasion?.(h.hp/h.max) ?? 0) + (this.stats.rawDodge ?? this.stats.dodge) + this.runBonuses().dodge + (this.walking ? this.gearBonus('movingDodge') : 0) + (agile >= 0 && h.hp < h.max * .2 ? agile >= 7 ? .24 : .08 : 0) + (w === 'needler' && a?.stackUntil > this.roomClock ? a.stacks * (r >= 13 ? .009 : .006) : 0) +
      (w === 'demon' ? (r >= 5 && this.walking ? .10 : 0) + (r === 14 ? .10 * (1 - h.hp / h.max) : 0) : 0);
    if (src !== 'junctionPulse' && dodge && Math.random() < evadeRate(dodge, this.spec.horizon, this.spec.kind === 'boss')) {
      h.inv = .35;
      journal.hurt(src,attacker,origin??zone,raw,0,0,0,'dodge'); this.ability?.onDodge?.();
      if (this.perks.has('dodgeMaster')) this.counterShot = .45;
      this.addFx(h.x, h.y - .8, this.counterShot === .45 ? 'Уворот · залп +45%' : 'Уворот', '#8fe1cc');
      return;
    }
    let d = raw * keeperDamage(this.spec.bargain, this.spec.extendedDeal) * dmgMulH(this.spec.horizon) * (this.spec.challengeVersion === 2 && src !== 'junctionPulse' ? 1.3 : 1);
    const relic = this.stats.relic;
    if (this.ability?.kind === 'charm' && attacker && (attacker.frostUntil ?? 0) > this.roomClock) d *= .85;
    const beforeGuard=d;
    const projectile = src === 'copper' || src === 'moth' || src === 'motherFan' || src === 'ribbon' || (src === 'echo' && (attacker?.type === 'moth' || attacker?.type === 'copper'));
    const contact = src === 'contact' || src === 'bossContact';
    d *= 1 - Math.min(.16, relicFraction(relic, 'guard') + (projectile ? relicFraction(relic, 'projectile') : contact ? relicFraction(relic, 'contact') : 0));
    let protection = this.gearBonus('guard') + (projectile ? this.gearBonus('projectile') : contact ? this.gearBonus('contact') : 0);
    const direction = origin ?? attacker;
    if (direction) {
      const facing = Math.cos(h.aim) * (direction.x - h.x) + Math.sin(h.aim) * (direction.y - h.y);
      protection += this.gearBonus(facing >= 0 ? 'front' : 'rear');
    }
    if (attacker) {
      const flying = attacker.type === 'moth';
      const distant = flying || ['copper', 'binder', 'root', 'mother'].includes(attacker.type);
      protection += this.gearBonus(flying ? 'airGuard' : 'groundGuard') + this.gearBonus(distant ? 'rangedGuard' : 'meleeGuard');
      protection += isBoss(attacker.type) ? this.gearBonus('bossGuard') : attacker.elite ? 0 : this.gearBonus('mobGuard');
    }
    const bulletproof = this.gearRank('bulletproof_locket'), gold = this.gearRank('golden_chestplate'), shadow = this.gearRank('shadow_robe');
    if (projectile && bulletproof >= 0 && h.hp < h.max * (bulletproof >= 7 ? .25 : .2)) protection += bulletproof >= 7 ? .30 : .10;
    const iron = this.gearRank('iron_locket');
    if (contact && iron >= 0 && h.hp < h.max * (iron >= 7 ? .30 : .20)) protection += iron >= 7 ? .32 : .15;
    if (shadow >= 7 && this.enemies.filter((e) => e.hp > 0).length >= 5) protection += shadow >= 13 ? .16 : .10;
    if (gold >= 7 && this.goldUntil > this.roomClock) d *= gold >= 13 ? .70 : .75;
    d *= 1 - guardValue(protection);
    if (h.still > 0) d *= 1 - .006*(this.stats.training?.block ?? 0);
    if (contact) d *= 1 - .01*(this.stats.training?.contact ?? 0);
    if (this.resonance === 'defense') d *= .82;
    if (this.perks.has('padding')) d *= .97;
    if (h.hp < h.max * .40 && this.perks.has('resolve')) d *= .8;
    const protectedByShield = h.shield > 0 && Math.round(d * Math.max(.55,100/(100+this.stats.armor))) <= h.shield;
    const reduction = d > 0 && !(protectedByShield && this.ability.kind === 'ward') ? this.ability.defend() : 0;
    if (reduction === 100 && this.ability.kind === 'evade') { journal.hurt(src,attacker,origin??zone,beforeGuard,0,0,0,'dodge'); h.inv = .35; if (this.perks.has('dodgeMaster')) this.counterShot = .45; this.addFx(h.x,h.y-.8,this.counterShot === .45 ? 'Уворот · залп +45%' : 'Уворот','#8fe1cc'); return; }
    d = Math.round(d * Math.max(0.55, 100 / (100 + this.stats.armor)) * (1 - reduction / 100));
    if (this.gearRank('ss-armor') >= 0 && d > h.max * .10 && this.roomClock >= this.divineGuardUntil) {
      d = Math.round(d * .8); this.divineGuardUntil = this.roomClock + 5;
      this.addFx(h.x, h.y - 1.1, 'Защита SS', '#a8d7fb');
    }
    if (reduction) this.addFx(h.x + 0.25, h.y - 1.2, '⬡', HEROES[this.ability.build.id].color);
    const mitigated=d;
    if (d > 0 && h.shield > 0) { const ab = Math.min(h.shield, d); this.updateShields(0, ab); d -= ab; this.addFx(h.x - 0.24, h.y - 0.95, `◇${ab}`, '#a8d7fb'); if (this.sound) sfx(h.shield ? 'block' : 'break'); }
    // Сначала работают уворот, защита героя и щиты. Положительная отметка
    // остаётся после окончания эффекта, пока не начнётся новая комната.
    if (d > 0 && !this.braceletUntil && h.hp - d <= h.max * .5) {
      const bracelet = this.gearRank('invincible_bracelet');
      if (bracelet >= 0) {
        h.inv = bracelet >= 7 ? 2.5 : 1.5;
        this.braceletUntil = this.roomClock + h.inv;
        journal.hurt(src, attacker, origin ?? zone, beforeGuard, mitigated, 0, mitigated - d, 'block');
        this.addFx(h.x, h.y - .9, 'Неуязвимость', '#ffe298');
        if (this.sound) sfx('block');
        return;
      }
    }
    if (d > 0) this.lostHealth = true;
    journal.hurt(src,attacker,origin??zone,beforeGuard,mitigated,Math.min(h.hp,d),mitigated-d,reduction===100?'block':''); h.hp -= d;
    if (d > 0 && h.hp > 0 && h.hp <= h.max * .25 && !this.rescueUsed && this.gearRank('s-0-4') >= 0) {
      this.rescueUsed = this.restoreHealth(h.max * .30) > 0;
    }
    if (d > 0 && this.perks.has('padding')) this.counterShot = Math.max(this.counterShot || 0, .25);
    if (d > 0) { if (a) {
      a.hurtUntil = this.roomClock + 2.5;
      if (this.stats.weapon === 's-1-0') a.powerUntil = this.roomClock + 5;
      if (w === 'demon' && r >= 4) a.painCrit = Math.min(.45, a.painCrit + .45 * Math.min(d, h.max) / h.max);
    } this.goldUntil = this.roomClock + 3.5; h.inv = 1.5; if (this.sound) sfx('hurt');   this.dmgBy[src] = (this.dmgBy[src] ?? 0) + d;
    }
    if (d > 0) this.addFx(h.x, h.y - 0.7, `−${d}`, '#ff836c'); if (this.shake && d > 0) this.shakeT = 0.15;
    if (d > 0 && attacker && attacker.hp > 0) {
      if (this.gearRank('phantom_cloak') >= 3 && this.roomClock >= this.phantomUntil) {
        this.phantomUntil = this.roomClock + 2;
        if (h.hp > 0 && this.roomClock < this.counterWindowUntil) {
          this.damageEnemy(attacker, this.attackPower() * (this.gearRank('phantom_cloak') >= 9 ? 1.25 : .90));
        }
        attacker.frostUntil = Math.max(attacker.frostUntil ?? 0, this.roomClock + (isBoss(attacker.type) ? .45 : .65));
        this.shatter(attacker,attacker.x-h.x,attacker.y-h.y);
      }
      const counter = this.gearRank('counterattack_charm');
      if (h.hp > 0 && attacker.hp > 0 && counter >= 3 && this.roomClock < this.counterWindowUntil && Math.random() < (counter >= 10 ? .45 : .30)) this.damageEnemy(attacker, this.attackPower() * (counter >= 7 && isBoss(attacker.type) ? 2.2 : 1));
    }
    if (h.hp <= 0 && this.ability?.revive()) { journal.event('revive','hero'); h.hp = Math.ceil(h.max * .30); h.inv = this.ability.reviveTime ?? 2; }
    if (h.hp <= 0 && !this.angelUsed && this.gearRank('angel_locket') >= 0) {
      this.angelUsed = true;
      const angel = this.gearRank('angel_locket');
      if (Math.random() < (angel >= 7 ? .35 : .20)) { journal.event('revive','angel'); h.hp = 1; h.inv = Math.max(h.inv, angel >= 7 ? 4 : 1.5); this.addFx(h.x, h.y - 1, 'Спасение', '#fff0bb'); }
    }
    if (h.hp <= 0) { h.hp = 0; h.dead = true; journal.finalHp(0);this.cb.onDefeat?.(src); this.emitHud(); this.deadTimer = window.setTimeout(() => this.cb.onDeath(src), 600); }
  }

  private updateContact(dt: number) {
    this.contactCd = Math.max(0, this.contactCd - dt);
    const h = this.hero;
    if (this.contactCd || h.inv > 0 || h.dead || this.cleared) return;
    let raw = 0, src = 'contact', attacker: Enemy | undefined;
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.st === 'spawn' || e.st === 'stun' || e.st === 'atk' || (e.passUntil && e.passUntil > this.roomClock)) continue;
      const px = e.prevX ?? e.x, py = e.prevY ?? e.y;
      const touch = movingHit(px, py, e.x - px, e.y - py, h, e.r + HERO_RADIUS + HIT_EPSILON);
      if (touch > 1) continue;
      const enemyAt = positionAt(e, touch), heroAt = positionAt(h, touch);
      if (!this.los(enemyAt.x, enemyAt.y, heroAt.x, heroAt.y)) continue;
      if (this.stats?.weapon === 'demon' && this.arsenal?.guardUntil > this.roomClock && Math.cos(h.aim) * (e.x - h.x) + Math.sin(h.aim) * (e.y - h.y) > 0) continue;
      const boss = isBoss(e.type), damage = (boss ? 12 : e.elite ? 8 : 6) * this.balance.damage;
      if (damage > raw) { raw = damage; attacker = e; src = boss ? 'bossContact' : 'contact'; }
    }
    if (raw) { this.hurt(raw, src, attacker); this.contactCd = 1.1; }
  }

  private rangedActive() {
    if (this.spec?.scenario === 'siege' && this.roomClock < this.nextShooter - 1e-8) return 2;
    let count = this.shots.length;
    if (this.spec?.scenario === 'siege' && this.enemies.some(o=>o.st==='sig')) return 2;
    for (const e of this.enemies) if ((e.type === 'moth' || e.type === 'copper') && e.st === 'sig') count++;
    return count;
  }

  private inkTrail: {x: number; y: number; until: number}[] = [];

  private canPlacePillar(x: number, y: number) {
    return x > 1.8 && x < COLS-1.8 && y > 1.8 && y < ROWS-1.8 && !this.inPillar(x,y,1.8) &&
      dist(this.hero.x,this.hero.y,x,y) > 1.2 && !this.enemies.some(o => dist(o.x,o.y,x,y) < .8 + o.r);
  }

  private specialty(e: Enemy, dt: number, nx: number, ny: number, distance: number) {
    const now = this.roomClock, h = this.hero;
    if (e.role === 'ink') {
      const last = this.inkTrail[this.inkTrail.length - 1];
      if (!last || last.until <= now + 1.82) {
        this.inkTrail.push({ x: e.x, y: e.y, until: now + 2.2 });
      }
      if (this.spec.route !== 'standard' && distance > 2.3) {
        const side = e.id % 2 ? 1 : -1;
        this.steer(e, h.x - ny * side * 2, h.y + nx * side * 2, 1.95 * this.movementMultiplier(e), dt);
        return;
      }
      this.position(e, nx, ny, distance, dt);
      return;
    }
    if (!e.cast) {
      if (e.cd > 0) { this.position(e, nx, ny, distance, dt); return; }
      if (e.role === 'sculptor' && e.attacks % 2 === 1) {
        this.position(e, nx, ny, distance, dt);
        return;
      }
      const partner = this.enemies.find(o => o.type === 'watcher' && o.hp > 0);
      if (e.role === 'sculptor') e.attacks++;
      const origin = partner ?? e;
      const len = Math.max(.1, dist(origin.x, origin.y, h.x, h.y));
      const offset = this.spec.route === 'standard' ? 0 : (e.id % 2 ? .22 : -.22);
      const angle = Math.atan2(ny, nx) + offset;
      e.cast = e.role === 'chime'
        ? { x: Math.cos(angle), y: Math.sin(angle), until: now + 1.3 }
        : { x: h.x + (origin.x - h.x) * 1.95 / len, y: h.y + (origin.y - h.y) * 1.95 / len, until: now + 1.2 };
      if (e.role === 'sculptor' && !this.canPlacePillar(e.cast.x,e.cast.y)) {
        e.cast = undefined;
        e.attacks--;
        this.position(e,nx,ny,distance,dt);
        return;
      }
      if (partner && this.spec.route === 'epic' && partner.st === 'pos') partner.cd = .72;
      return;
    }
    if (now < e.cast.until) return;
    const { x, y } = e.cast;
    e.cast = undefined;
    e.cd = 4.8;
    if (e.role === 'chime') {
      e.attacks++; this.afterAttack(e,null);
      journal.trace(this.hazards,{ owner: e, kind: 'ring', x: e.x, y: e.y, r: .22, dir: 0, half: 0, t: 0,
        dmg: 12 * this.attackMultiplier(e), src: 'chime', R: .1, gap: Math.atan2(y, x) });
     } else if (this.canPlacePillar(x,y)) {
      this.pillars = [...this.pillars, { x:x-.5, y:y-.5, w:1, h:1, expires:now+4 }];
      this.afterAttack(e,null);
    } else {
      e.cd = 1.2;
      this.addFx(x,y,'Сорвано','#ffce85');
    }
  }

  private openWindow(e: Enemy, seconds:number) {
    e.windowUntil = this.roomClock + seconds;
    this.addFx(e.x,e.y-1,'КОНТРАТАКА +25%','#ffdb84');
    if (this.sound) sfx('opening');
  }

  private interruptLink(e: Enemy) {
    const ally = this.enemies.find(o => {
      if (o === e || o.hp <= 0 || !(e.healTargets?.includes(o.id) ?? (o.id === e.link))) return false;
      const dx = o.x-e.x, dy = o.y-e.y;
      const t = ((this.hero.x-e.x)*dx+(this.hero.y-e.y)*dy) / (dx*dx+dy*dy || 1);
      return t > .08 && t < .92 && dist(this.hero.x,this.hero.y,e.x+t*dx,e.y+t*dy) <= HERO_RADIUS+.12;
    });
    if (!ally) return;
    this.retreat(e); e.link = 0; e.healTargets = undefined; e.st = 'rec'; e.t = .8; e.cd = 4;
    this.giveShield(10,3,'intercept');
    ally.windowUntil = e.windowUntil = this.roomClock + 1.6;
    if (this.sound) sfx('intercept');
    this.addFx(this.hero.x,this.hero.y-1,'ПЕРЕХВАТ · +10','#9debd3');
  }

  private trickDelay(first = false) {
    const roll = this.roomRandom();
    if (this.spec.route === 'epic') return first ? 1.5 + roll : 2.5 + 1.5 * roll;
    if (this.spec.route === 'heroic') return first ? 2 + roll : 3.5 + 1.5 * roll;
    return first ? 3 + roll : 5 + 2 * roll;
  }

  // Проверка по игровому времени, а не на каждом кадре. Обычная атака сбрасывает запрет повтора.
  private chooseTrick(e: Enemy, kind: Trick, chance: number) {
    const from = { sprint:6, sidestep:6, cutoff:16, lead:16, retreat:12, bank:12, pair:16, rebound:20, fan:23, pulse:26 };
    if (!(this.roomClock >= this.nextTrick) || this.spec.horizon < from[kind] || e.role ||
        this.roomClock < (e.nextRoll ?? 0) || e.lastTrick === kind || this.crowded()) return false;
    e.nextRoll = this.roomClock + .65;
    if (this.roomRandom() >= chance) return false;
    e.lastTrick = kind;
    this.nextTrick = this.roomClock + this.trickDelay();
    return true;
  }

  private slide(e: Enemy, kind: Trick, dx: number, dy: number, duration: number, wait = 0) {
    e.maneuver = {kind,dx,dy,duration,wait,elapsed:0,fired:0,angle:Math.atan2(e.fy,e.fx)};
  }

  private sidePath(e: Enemy, x: number, y: number) {
    for (const side of [1,-1]) {
      const dx=x*side, dy=y*side;
      if (!firstWall(e.x,e.y,dx,dy,this.pillars,e.r) &&
          !this.enemies.some(o=>o!==e && dist(e.x+dx,e.y+dy,o.x,o.y)<o.r+e.r) &&
          dist(e.x+dx,e.y+dy,this.hero.x,this.hero.y)>e.r+HERO_RADIUS+.25) return {dx,dy};
    }
  }

  private retreat(e: Enemy) {
    const ally = this.enemies.find(o=>o!==e && o.id!==e.link && o.hp>0 && o.st!=='spawn' && this.los(e.x,e.y,o.x,o.y));
    if (!ally || !this.chooseTrick(e,'retreat',.85)) return;
    const d=dist(e.x,e.y,ally.x,ally.y) || 1;
    const f=Math.max(0,Math.min(1.9,d-e.r-ally.r-.2))/d;
    this.slide(e,'retreat',(ally.x-e.x)*f,(ally.y-e.y)*f,.4);
  }

  private pulse(e: Enemy, angle: number) {
    journal.trace(this.hazards,{owner:e,kind:'ring',x:e.x,y:e.y,r:.38,dir:0,half:0,t:0,
      dmg:22*this.attackMultiplier(e),src:'bellHammer',R:.5,gap:angle});
  }

  private stepManeuver(e: Enemy, m: Maneuver, dt: number) {
    if (m.wait>0) { m.wait-=dt; return; }
    const step=Math.min(dt,m.duration-m.elapsed);
    m.elapsed+=step;
    if (step>0 && (m.dx || m.dy)) {
      this.moveCircle(e,m.dx*step/m.duration,m.dy*step/m.duration,e.r,[{x:this.hero.x,y:this.hero.y,r:HERO_RADIUS}]);
    }
    if (m.kind==='fan') {
      while(m.fired<5 && m.elapsed+1e-6>=m.fired*m.duration/4) {
        const a=m.angle+(.5-m.fired*.25)*Math.sign(m.dx);
        const speed=4.8*this.balance.projectile;
        journal.trace(this.shots,{owner:e,x:e.x,y:e.y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,
          dmg:16*this.attackMultiplier(e),src:'motherFan'});
        m.fired++;
      }
    }
    if(m.elapsed+1e-6<m.duration) return;
    if (m.kind==='pulse') {
      if (!m.fired) {
        m.fired=1; m.wait=.8;
        m.angle=Math.atan2(this.hero.y-e.y,this.hero.x-e.x);
        return;
      }
      // Не запускаем второе кольцо, пока первое пересекает путь к проходу.
      const blocked=this.hazards.some(z=>z.kind==='ring' && z.owner===e &&
        (z.R ?? 0)<dist(z.x,z.y,this.hero.x,this.hero.y)+1.5);
      if (blocked || !this.canEscape(.8)) {
        if (++m.fired < 32) { m.wait=.15; return; }
        e.maneuver=undefined; e.st='rec'; e.t=e.cd=1.5; return;
      }
      this.pulse(e,m.angle);
    }
    e.maneuver=undefined;
    if (m.kind==='pair') {
      const d=dist(e.x,e.y,this.hero.x,this.hero.y);
      if(d>=3.5 && this.los(e.x,e.y,this.hero.x,this.hero.y)) {
        const speed=6.5*this.balance.projectile/d;
        journal.trace(this.shots,{owner:e,x:e.x,y:e.y,vx:(this.hero.x-e.x)*speed,vy:(this.hero.y-e.y)*speed,
          dmg:16*this.attackMultiplier(e),src:'moth',ribbon:false});
        this.nextShooter=this.roomClock+.55;
      }
    } else if (m.kind==='bank') {
      this.aimBank(e); e.st='sig'; e.t=e.windup=.9; e.attacks++;
    } else if (m.kind==='fan' || m.kind==='pulse') {
      if(m.kind==='fan') e.charges++;
      e.st='rec'; e.t=e.cd=1.5; this.openWindow(e,1.5);
    } else if (m.kind==='sprint') {
      e.st='rec'; e.t=.32;
    }
  }

  private aimBank(e: Enemy) {
    const tx = this.hero.x < COLS / 2 ? -this.hero.x : 2 * COLS - this.hero.x;
    const angle=Math.atan2(this.hero.y-e.y,tx-e.x);
    e.fx=Math.cos(angle); e.fy=Math.sin(angle);
  }

  private pushOnHit(e: Enemy, a: Arrow) {
    const w = this.stats.weapon;
    const force = w === 'scythe' ? .52 : w === 'crossbow' ? (a.chargedShot ? .34 : .23)
      : a.melee && w === 'sword' ? (a.twoHand ? .48 : .36)
      : a.melee && w === 'demon' ? .32 : 0;
    if (!force || a.elementalOnly || isBoss(e.type) || e.st === 'spawn') return;
    const speed = Math.hypot(a.vx, a.vy);
    if (!speed) return;
    const weight = e.type === 'watcher' ? 1.4 : e.type === 'root' ? 1.25 : e.type === 'moth' ? .9 : 1;
    const distance = force * .65 * (e.elite ? .45 : 1) / weight;
    // Сдвоенный выстрел и повторный залп не складываются. Более сильное
    // попадание добавляет только разницу, даже если пришло вторым.
    const active = this.roomClock < (e.impactUntil ?? 0);
    const previous = active ? e.impulse?.strength ?? Infinity : 0;
    if (previous >= distance) return;
    const move = distance - previous;
    const old = e.impulse;
    const remaining = old ? (old.left / .14) ** 2 : 0;
    e.impulse = {
      dx: (old?.dx ?? 0) * remaining + move * a.vx / speed,
      dy: (old?.dy ?? 0) * remaining + move * a.vy / speed,
      strength: distance, left: .14,
    };
    e.impactUntil = this.roomClock + .22;
    e.nav = undefined;
  }

  private stepImpulse(e: Enemy, dt: number) {
    const impulse = e.impulse;
    if (!impulse) return;
    const next = Math.max(0, impulse.left - dt);
    // Интеграл линейно убывающей скорости одинаков при разных частотах кадров.
    const fraction = (impulse.left ** 2 - next ** 2) / (.14 ** 2);
    this.moveCircle(e, impulse.dx * fraction, impulse.dy * fraction, e.r,
      [{ x: this.hero.x, y: this.hero.y, r: HERO_RADIUS }]);
    impulse.left = next;
    if (!next) { e.impulse = undefined; e.nav = undefined; }
  }

  private updateEnemies(dt: number) {
    if (this.inkTrail?.length) retain(this.inkTrail, p => p.until > this.roomClock);
    if (this.pillars.some(p => p.expires && p.expires <= this.roomClock)) {
      this.pillars = this.pillars.filter(p => !p.expires || p.expires > this.roomClock);
    }
    const h = this.hero;
    const enemies = this.enemies;
    const tempo = this.enemyTempo();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const cooldownStep = e.type === 'binder' ? dt : dt * tempo / this.balance.cooldown;
      if (e.impulse) this.stepImpulse(e, dt);
      if (e.dotT > 0) { e.dotT -= dt; this.damageEnemyQuiet(e, (e.dot / 3) * dt); if (e.hp <= 0) continue; }
      if (e.burns?.length) {
        retain(e.burns, (dot) => {
          if (e.hp <= 0) return false;
          if (dot.next > this.roomClock) return true;
          this.damageEnemy(e, dot.damage * this.elementalExposure(e), false, ELEMENTS[dot.id].color,dot.id);
          dot.next += ELEMENTS[dot.id].interval;
          return --dot.remaining > 0;
        });
        if (e.hp <= 0) continue;
      }
      if ((e.frostUntil ?? 0) > this.roomClock && !isBoss(e.type) && (e.st === 'pos' || e.st === 'rec')) {
        e.flash = Math.max(0,(e.flash ?? 0)-dt); e.slow = Math.max(0,(e.slow ?? 0)-dt);
        e.cd -= cooldownStep; continue;
      }
      if (e.maneuver) { e.flash=Math.max(0,(e.flash??0)-dt); this.stepManeuver(e,e.maneuver,dt * tempo); continue; }
      if (e.st !== 'pos') this.freeEnemy(e);
      e.slow = Math.max(0, (e.slow ?? 0) - dt);
      e.t -= e.st === 'rec' ? dt * tempo : dt; e.cd -= cooldownStep; e.flash = Math.max(0, (e.flash ?? 0) - dt);
      const dx = h.x - e.x, dy = h.y - e.y, d = Math.hypot(dx, dy) || 1;
      const em = this.attackMultiplier(e);
      switch (e.st) {
        case 'spawn': if (e.t <= 0) { e.st = 'pos'; } break;
        case 'stun': if (e.t <= 0) { e.st = 'rec'; e.t = 0.4; } break;
        case 'rec': if (e.t <= 0) e.st = 'pos'; break;
        case 'pos': {
          if ((this.spec?.staged || this.spec?.challenge) && !e.cast && e.cd <= 0) {
            const casting = this.enemies.filter(o => o.st === 'sig' || o.cast).length;
            const imminent = this.hazards.filter(z => !z.cancelled && z.owner?.st !== 'sig' && (z.kind === 'ring' ? !z.fired && Math.abs(dist(h.x,h.y,z.x,z.y)-z.R!) < 3 : z.t <= 1.3)).length;
            if (casting + imminent >= 2) e.cd = .2;
          }
          if (e.role) this.specialty(e, dt, dx / d, dy / d, d);
          else this.position(e, dx / d, dy / d, d, dt);
          break;
        }
        case 'sig':
          if (e.type === 'binder' && e.link) this.interruptLink(e);
          if (e.t <= 0) this.release(e, em);
          break;
        case 'atk': this.attackStep(e, dt, em); break;
      }
    }
  }
  private damageEnemyQuiet(e: Enemy, v: number) { if (e.hp > 0) this.applyEnemyDamage(e, v * this.enemyArmor(e),v); if (e.hp <= 0 && this.enemies.includes(e)) this.damageEnemy(e, 0); }

  private attackMultiplier(e: Enemy) {
    return this.balance.damage * (e.elite ? 1.2 : 1);
  }

  private enemyTempo() {
    return this.spec?.challenge && this.spec.kind === 'elite' ? 1.3 : 1;
  }

  private movementMultiplier(e: Enemy) {
    return ((e.frostUntil ?? 0) > this.roomClock && isBoss(e.type) ? ELEMENTS.frostArrow.bossSpeed : 1) * this.enemyTempo() * this.balance.speed * (e.slow > 0 ? (isBoss(e.type) ? .91 : .76) : 1);
  }

  private heroicFlank(e: Enemy, nx: number, ny: number, d: number, speed: number, dt: number) {
    if (this.spec?.route !== 'heroic' || d < 2.7 || d > 7) return false;
    const active = (o: Enemy) => o.st !== 'spawn' && o.st !== 'stun' && o.hp > 0;
    const front = this.enemies.find((o) => active(o) && (o.type === 'salt' || o.type === 'watcher'));
    const flank = this.enemies.find((o) => active(o) && o !== front && (o.type === 'salt' || o.type === 'watcher'));
    if (!front || flank !== e) return false;
    // Идём со стороны, противоположной союзнику; при сближении возвращаемся к обычной атаке.
    const side = (front.x - e.x) * ny - (front.y - e.y) * nx >= 0 ? 1 : -1;
    this.steer(e, this.hero.x - ny * side * 2.1, this.hero.y + nx * side * 2.1, speed, dt);
    return true;
  }

  // Проверяем только при постановке угрозы. Герой должен иметь место для выхода с запасом.
  private canEscape(radius:number) {
    const {x,y}=this.hero, length=radius+HERO_RADIUS+.14;
    for(let i=0;i<16;i++) {
      const angle=i*Math.PI/8, dx=Math.cos(angle)*length, dy=Math.sin(angle)*length;
      if(firstWall(x,y,dx,dy,this.perks?.has('throughWall')?[]:this.pillars,HERO_RADIUS)) continue;
      const blocked=this.enemies.some(e=>{
        if(e.st==='spawn'||e.hp<=0) return false;
        const k=Math.max(0,Math.min(1,((e.x-x)*dx+(e.y-y)*dy)/(length*length)));
        return Math.hypot(e.x-x-k*dx,e.y-y-k*dy)<e.r+HERO_RADIUS-.002;
      });
      if(!blocked) return true;
    }
    return false;
  }

  private crowded() {
    return this.hazards.some(z=>!z.cancelled && z.t>0 && z.t<1.45) || this.enemies.filter(e=>e.st==='sig' || e.cast).length >= 2;
  }

  private epicTactic(e: Enemy) {
    if (this.spec?.route !== 'epic' || !e.aura) return false;
    const boss = isBoss(e.type);
    if ((!boss && this.crowded()) || e.cd > 0 || this.roomClock < (e.tacticAt ?? (boss ? 7 : 4)) || (!boss && this.hero.still < .65)) return false;
    if (!boss && !this.canEscape(1.05)) { e.tacticAt=this.roomClock+.25; return false; }
    e.tacticAt = this.roomClock + (boss ? 12 : 8);
    const mark = (label: string) => journal.trace(this.hazards,{ owner: e, kind: 'circle', x: this.hero.x, y: this.hero.y,
      r: boss ? 1.26 : 1.05, dir: 0, half: 0, t: boss ? 1.12 : 1, dmg: (boss ? 19 : 14) * this.attackMultiplier(e),
      src: 'epicMark', echo: true, label });
    mark(boss ? '1' : '✦');
    this.addFx(e.x, e.y - 1.15, boss ? 'ДВОЙНОЙ РАЗЛОМ' : 'РАЗЛОМ', '#e7aaff');
    e.st = 'rec';
    e.t = boss ? 2.4 : 1;
    e.cd = e.t;
    if (boss) this.delayed.push({ t: .76, fn: () => { if (this.enemies.includes(e)) mark('2'); } });
    return true;
  }

  private position(e: Enemy, nx: number, ny: number, d: number, dt: number) {
    if (this.epicTactic(e)) return;
    const { x: hx, y: hy } = this.hero;
    const sight = this.los(e.x, e.y, hx, hy);
    const move = this.movementMultiplier(e);
    const am = this.attackMultiplier(e);
    const area = e.aura ? this.balance.hazard : 1;
    const chase = (speed: number) => this.steer(e, hx, hy, speed * move, dt);
    const meleeChase = (speed: number) => {
      if (!this.heroicFlank(e, nx, ny, d, speed * move, dt)) chase(speed);
    };
    const drift = (dx: number, dy: number, speed: number) => this.steer(e, e.x + dx * 1.65, e.y + dy * 1.65, speed * move, dt);
    const variant = this.spec?.plan ? this.spec.plan === 'alternate' : this.spec?.horizon >= 14 && this.spec.horizon % 2 === 0;
    const sig = (seconds: number) => { const t = seconds / this.enemyTempo(); if (!e.pendingTrick && e.type!=='moth' && e.type!=='binder' && e.type!=='bull') e.lastTrick=undefined; journal.warn(e,t); e.st = 'sig'; e.t = e.windup = t; e.attacks++; };
    switch (e.type) {
      case 'salt': {
        if (sight && d>=3 && d<=5 && this.chooseTrick(e,'sprint',this.hero.still > .65 ? .65 : .32)) {
          const length=2.3*move*1.7*.7;
          e.fx=nx; e.fy=ny; this.slide(e,'sprint',nx*length,ny*length,.7,.35); break;
        }
        const zone = this.hazards?.find(z=>z.src==='root' && !z.cancelled && z.t>0 && dist(hx,hy,z.x,z.y)<3);
        if (zone && d>1.25) {
          const angle = Math.atan2(hy-zone.y,hx-zone.x);
          this.steer(e,hx+Math.cos(angle)*.9,hy+Math.sin(angle)*.9,2.6*move,dt);
        } else if (d > 1.1 || !sight) meleeChase(2.3);
        if (sight && d < 1.4 * area && e.cd <= 0) {
          e.fx = nx; e.fy = ny; sig(0.6);
          journal.trace(this.hazards,{ owner: e, kind: 'arc', x: e.x, y: e.y, r: 1.5 * area, dir: Math.atan2(ny, nx), half: 1.05, t: e.t, dmg: 18 * am, src: 'salt' });
        }
        break;
      }
      case 'moth': {
        const guard = this.enemies.find(o => o.type === 'watcher' && o.st !== 'spawn');
        if (guard && guard.st === 'pos' && (e.exposedByDash ?? 0) <= this.roomClock) {
          const gap = dist(guard.x,guard.y,hx,hy) || 1;
          const tx = guard.x + (guard.x-hx)*1.35/gap, ty = guard.y + (guard.y-hy)*1.35/gap;
          if (dist(e.x,e.y,tx,ty) > .45) this.steer(e,tx,ty,2.15*move,dt);
          if (sight && e.cd <= 0 && this.rangedActive() < 2) { e.fx = nx; e.fy = ny; sig(.85); }
          break;
        }
        if ((e.exposedByDash ?? 0) > this.roomClock) break;
        const want = d < 4.5 ? -1 : d > 5.5 ? 1 : 0;
        const sx = -ny * 0.6, sy = nx * 0.6;
        if (!sight) chase(1.6);
        else drift(nx * want + sx * (e.id % 2 ? 1 : -1), ny * want + sy * (e.id % 2 ? 1 : -1), 1.6);
        if (sight && e.cd <= 0 && this.rangedActive() < 2) { e.fx = nx; e.fy = ny; sig(0.65); }
        break;
      }
      case 'watcher':
        if (this.hero.run>1.4 && d>2.7 && d<7 && this.chooseTrick(e,'cutoff',this.hero.run > 3 ? .4 : .2)) {
          const x=hx+this.hero.vx*.45-e.x, y=hy+this.hero.vy*.45-e.y;
          const f=Math.min(1,2.1*move/(Math.hypot(x,y)||1));
          this.slide(e,'cutoff',x*f,y*f,.6); break;
        }
        if (nx || ny) { e.fx = nx; e.fy = ny; }
        if (d > 3.55 && this.heroicFlank(e, nx, ny, d, 1.5 * move, dt)) break;
        if ((sight || (this.spec?.scenario === 'shatter' && this.pillars.some(p=>p.expires))) && d < 4.5 && e.cd <= 0) {
          e.dash = Math.max(1, d + 0.35);
          sig(0.85);
        } else if (d > 3.5 || !sight) chase(1.5);
        break;
      case 'root':
        if (!sight || d > 7) chase(0.85);
        else drift(Math.cos(e.id + performance.now() / 900), Math.sin(e.id + performance.now() / 1100), 0.55);
        if (e.cd <= 0) {
          e.attacks++; e.cd = 4;
          const partner = this.enemies.find(o=>o.type==='salt' && !o.role && o.st==='pos');
          const distance = partner ? dist(hx,hy,partner.x,partner.y) || 1 : 1;
          const velocity=Math.hypot(this.hero.vx,this.hero.vy);
          const predict = velocity>.2 && this.chooseTrick(e,'lead',this.hero.run > 2 ? .65 : .3);
          if(!predict) e.lastTrick=undefined;
          const x = predict ? hx + this.hero.vx*1.3/velocity : partner ? hx+(hx-partner.x)*1.25/distance : hx;
          const y = predict ? hy + this.hero.vy*1.3/velocity : partner ? hy+(hy-partner.y)*1.25/distance : hy;
          const open = (partner || predict) && x>1 && x<COLS-1 && y>1 && y<ROWS-1 && !this.inPillar(x,y,.5);
          const warning = open ? 1.45 : 1;
          journal.warn(e, warning);
          journal.attack(e);
          journal.trace(this.hazards,{ owner:e, kind:'circle', x:open?x:hx, y:open?y:hy, r:(open?1:.8)*area, label:open && predict ? '»' : undefined, dir:0,half:0,t:warning/this.enemyTempo(),dmg:20*am,src:'root' });
          this.afterAttack(e, { kind: 'circle', x: this.hero.x, y: this.hero.y, r: 0.8 * area, dir: 0, half: 0, t: 1, dmg: 20 * am, src: 'root' });
        }
        break;
      case 'binder': {
        const want = d < 3.5 ? -1 : d > 5 ? 1 : 0;
        if (!sight) chase(1.4);
        else if (want) drift(nx * want, ny * want, 1.4);
        if (e.cd <= 0) {
          const intercept = this.spec?.scenario === 'intercept' && !e.attacks;
          const targets = this.enemies.filter(o => o.hp > 0 && o.st !== 'spawn' && (o === e
            ? o.hp < o.max
            : o.type !== 'binder' && (o.hp < o.max || intercept) && this.los(e.x,e.y,o.x,o.y)));
          const priority = (o: Enemy) => o === e && (e.threatenedUntil ?? 0) > this.roomClock ? -1 : o.hp / o.max;
          targets.sort((a,b) => priority(a) - priority(b));
          if (targets.length) {
            e.healTargets = targets.slice(0, e.attacks % 3 === 2 ? 3 : 1).map(o => o.id);
            e.link = e.healTargets[0];
            sig(intercept ? 2 : 1.35);
            if (e.healTargets.length > 1 || e.link === e.id) {
              this.addFx(e.x,e.y-1,e.healTargets.length > 1 ? 'ОБЩЕЕ ЛЕЧЕНИЕ' : 'САМОЛЕЧЕНИЕ','#97f2d7');
            } else if (!this.linkHint) { this.linkHint = true; this.addFx(e.x,e.y-1,'Пересеки нить → щит','#97f2d7'); }
          } else e.cd = .45;
        }
        break;
      }
      case 'copper': {
        const want = d < 4 ? -1 : d > 6.5 ? 1 : 0;
        if (!sight) chase(1.3);
        else drift(nx * want - ny * 0.4, ny * want + nx * 0.4, 1.3);
        if (e.cd <= 0 && this.rangedActive() < 2) {
          // Банковый выстрел: целится в отражение героя относительно ближней боковой стены.
          const path=this.sidePath(e,0,e.y<hy?1.85:-1.85);
          if(path && this.chooseTrick(e,'bank',sight ? .35 : .8)) {
            this.slide(e,'bank',path.dx,path.dy,.42); break;
          }
          this.aimBank(e); sig(.9);
        }
        break;
      }
      case 'bell': {
        if (d > 2.6 || !sight) chase(e.hp <= e.max / 2 ? 2.05 : 1.65);
        if (e.cd > 0) break;
        if (e.attacks % 2 === 0) {
          const lanes = 4;
          const width = COLS / lanes;
          const current = Math.min(lanes - 1, Math.floor(hx / width));
          const free = current + (current === 0 || (current !== lanes - 1 && this.roomRandom() < 0.5) ? 1 : -1);
          const struck = Array.from({ length: lanes }, (_, i) => i).filter((i) => i !== free);
          struck.sort((a, b) => Math.abs(a - current) - Math.abs(b - current));
          const fast = e.hp <= e.max / 2;
          if (variant) {
            // Первый удар освобождает соседнюю полосу. До смены она опасна.
            const start = 1.4, shift = 1.35, total = start + shift + .75;
            const strike = (lane: number, t: number, label: string) => journal.trace(this.hazards,{ owner: e,
              kind: 'rect', x: lane * width, y: 0, w: width, h: ROWS, r: 0, dir: 0, half: 0,
              t, dmg: 22 * am, src: 'bellToll', label });
            this.laneEntered = false;
            this.safe = { x: free * width, next: current * width, t: total };
            struck.forEach(lane => strike(lane, start, '1'));
            this.delayed.push({ t: start, fn: () => {
              if (!this.enemies.includes(e)) return;
              this.laneEntered = Math.abs(this.hero.x-(free+.5)*width) < width/2-HERO_RADIUS;
              this.safe = { x: current * width, t: total - start };
              strike(free, shift, '2');
              struck.forEach(lane => { if (lane !== current) strike(lane, shift + .75, '3'); });
            } });
            this.delayed.push({t:total,fn:()=>{
              if (this.laneEntered && Math.abs(this.hero.x-(current+.5)*width) < width/2-HERO_RADIUS && this.enemies.includes(e)) this.openWindow(e,1.5);
            }});
            sig(total + .06);
            break;
          }
          if (this.spec?.plan === 'classic') {
            const second = current === 0 || current === 3 ? 3-current : current + (free>current?-1:1);
            const targets = struck.filter(lane=>lane!==second);
            this.safe = { x:free*width,second:second*width,t:2.15 };
            targets.forEach((lane,i)=>journal.trace(this.hazards,{owner:e,kind:'rect',x:lane*width,y:0,w:width,h:ROWS,r:0,dir:0,half:0,t:1.4+i*.75,dmg:22*am,src:'bellToll',label:String(i+1)}));
            sig(2.21); break;
          }
          const start = 1.25, interval = fast ? 0.6 : 0.75;
          const total = start + (struck.length - 1) * interval;
          this.safe = { x: free * width, t: total };
          struck.forEach((lane, i) => journal.trace(this.hazards,{ owner: e,
            kind: 'rect', x: lane * width, y: 0, w: width, h: ROWS, r: 0, dir: 0, half: 0,
            t: start + i * interval, dmg: 22 * am, src: 'bellToll', label: String(i + 1),
          }));
          sig(total + 0.06);
        } else {
          const path=this.sidePath(e,-ny*2.5,nx*2.5);
          if(path && this.chooseTrick(e,'pulse',.75)) {
            e.pendingTrick='pulse'; e.fx=nx; e.fy=ny;
            e.ax=path.dx; e.ay=path.dy; sig(.8); break;
          }
          const warn = 0.95;
          journal.trace(this.hazards,{ owner: e, kind: 'circle', x: hx, y: hy, r: 1.8 * area, dir: 0, half: 0, t: warn, dmg: 26 * am, src: 'bellHammer' });
          sig(warn + 0.04);
          this.addFx(e.x, e.y - 1.1, 'МОЛОТ', '#ffd2a0');
        }
        break;
      }
      case 'mother': {
        const fierce = e.hp < e.max * motherThreshold(e.aura ? this.spec.route : 'standard');
        if (!sight || d > 7.3) chase(fierce ? 1.25 : 0.9);
        else if (d < 3.3) drift(-nx, -ny, 1);
        else drift(Math.sin(this.roomClock * (fierce ? 1.5 : 0.8) + e.id), 0, fierce ? 1.15 : 0.8);
        if (e.cd > 0) break;
        if (e.charges % 2 === 0) {
          const path=this.sidePath(e,(fierce && this.roomClock>=this.nextTrick && this.roomRandom()<.5?-1:1)*3.5,0);
          if(path && sight && d>=3.3 && this.chooseTrick(e,'fan',.75)) {
            e.pendingTrick='fan'; e.ax=path.dx; e.fx=nx; e.fy=ny; sig(.95); break;
          }
          this.placeLeaves(fierce); e.fx = nx; e.fy = ny; e.dash = fierce ? -2 : -1;
          const leaves = this.pillars.filter(p=>p.leaf);
          if (variant && leaves.length === 2) {
            const distanceToBoss = (p:Rect) => dist(e.x,e.y,p.x+p.w/2,p.y+p.h/2);
            const trap = distanceToBoss(leaves[0]) > distanceToBoss(leaves[1]) ? leaves[0] : leaves[1];
            trap.cracked = true;
            journal.trace(this.hazards,{ owner:e, kind:'circle', x:trap.x+trap.w/2,y:trap.y+trap.h/2,r:1.45,dir:0,half:0,t:1.6,dmg:18*am,src:'leafTrap' });
            this.delayed.push({t:1.6,fn:()=>{this.pillars=this.pillars.filter(p=>p!==trap);}});
            sig(1.9);
          } else sig(.95);
          this.addFx(e.x, e.y - 1.1, fierce ? 'ДВОЙНОЙ ВЕЕР' : 'ПЕПЕЛЬНЫЙ ВЕЕР', '#ffd2a0');
        } else {
          if (variant) {
            // Пара перекрывает поперечный путь, но оставляет выход вдоль оси.
            const vertical = e.charges % 4 === 3;
            for (const side of [-.85, .85]) journal.trace(this.hazards,{ owner: e, kind: 'circle',
              x: hx + (vertical ? 0 : side), y: hy + (vertical ? side : 0), r: 1.25 * area,
              dir: 0, half: 0, t: 1.3, dmg: 20 * am, src: 'motherRoot' });
            this.addFx(e.x, e.y - 1.1, vertical ? 'КОРНИ · ВБОК' : 'КОРНИ · ВВЕРХ ИЛИ ВНИЗ', '#ffd2a0');
            e.charges++; e.attacks++; e.st = 'rec'; e.guardUntil = this.roomClock + 1.3;
            e.t = e.cd = 2.65;
            break;
          }
          const interval = fierce ? 0.58 : 0.7;
          const warn = fierce ? 0.9 : 1;
          const mark = () => this.enemies.includes(e) && journal.trace(this.hazards,{ owner: e, kind: 'circle', x: this.hero.x, y: this.hero.y, r: (fierce ? 1 : 0.8) * area, dir: 0, half: 0, t: warn, dmg: 20 * am, src: 'motherRoot' });
          mark(); this.delayed.push({ t: interval, fn: mark });
          if (fierce) this.delayed.push({ t: interval * 2, fn: mark });
          e.charges++; e.attacks++; e.st = 'rec';
          const duration = warn + interval * (fierce ? 2 : 1);
          e.guardUntil = this.roomClock + duration;
          e.t = duration + 1.25; e.cd = e.t;
          this.addFx(e.x, e.y - 1.1, fierce ? 'ТРИ МЕТКИ' : 'ДВЕ МЕТКИ', '#ffd2a0');
        }
        break;
      }
      case 'bull':
        if (d > 2.5 || !sight) chase(1.2);
        if (e.cd <= 0) {
          if (variant && e.charges === 1 && !e.back) {
            // Вместо второго рывка — отмеченная точка. Следующий приём — топот.
            this.addFx(e.x, e.y - 1.1, 'ЛОЖНЫЙ РЫВОК', '#ffd2a0');
            journal.trace(this.hazards,{ owner: e, kind: 'circle', x: hx, y: hy, r: 1.65 * area,
              dir: 0, half: 0, t: 1.25, dmg: 22 * am, src: 'bullFeint' });
            e.charges++; e.attacks++; e.st = 'rec'; e.guardUntil = this.roomClock + 1.25;
            e.t = e.cd = 2.5;
          } else if (e.charges >= 2) {
            e.charges = 0; e.ax = this.roomRandom() * Math.PI * 2; e.dash = -1; sig(1);
          } else if (e.back) {
            e.back = false; e.fx = -e.fx; e.fy = -e.fy; e.dash = -2; sig(1);
          } else { e.fx = nx; e.fy = ny; e.dash = 0; sig(1); }
        }
        break;
    }
  }

  private afterAttack(e: Enemy, hz: Hazard | null) {
    if (e.mod === 'echo' && !hz) {
      const dir = Math.atan2(e.fy,e.fx);
      const base = {owner:e, x:e.x, y:e.y, dir, half:0, t:1.3, src:'echo', echo:true};
      if (e.type === 'watcher') {
        const wall = firstWall(e.x,e.y,e.fx*e.dash,e.fy*e.dash,this.pillars,e.r);
        journal.trace(this.hazards,{...base,kind:'arc',r:e.r,dashLength:e.dash*(wall?.t ?? 1),dmg:12*this.attackMultiplier(e)});
      } else if (e.type === 'moth' || e.type === 'copper') {
        const shot = this.shots[this.shots.length-1];
        const repeatShot = {...shot, dmg:shot.dmg/2, src:'echo', ribbon:false};
        journal.trace(this.hazards,{...base,kind:'circle',r:SHOT_RADIUS,repeatShot,dmg:repeatShot.dmg});
      }
    }
    if (e.mod === 'echo' && hz) journal.trace(this.hazards,{ ...hz, t: hz.t + 1.3, dmg: hz.dmg / 2, src: 'echo', echo: true });
    if (e.mod === 'sealed' && e.attacks % 3 === 0) { e.shield = 30; this.addFx(e.x, e.y - 1, 'печать', '#7fb3d9'); }
  }

  private placeLeaves(swap: boolean) {
    this.pillars = this.pillars.filter((p) => !p.leaf);
    const pos = swap ? [{ x: 3.9, y: 8.6 }, { x: 6.5, y: 8.6 }] : [{ x: 1.8, y: 8.6 }, { x: 8.6, y: 8.6 }];
    if (this.spec?.plan === 'alternate') {
      const closer = this.hero.x < COLS / 2 ? 1 : 0;
      pos[closer].y = 6.6;
    }
    for (const q of pos) {
      const r: Rect = { x: q.x, y: q.y, w: 1.6, h: 0.5, leaf: true };
      const overlaps = (x: number, y: number, pad: number) => x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;
      if (!overlaps(this.hero.x, this.hero.y, 0.3) && !this.enemies.some((e) => overlaps(e.x, e.y, e.r + 0.05))) this.pillars.push(r);
    }
  }

  private rebounds(e: Enemy) {
    return this.spec.route === 'ricochet' || (e.aura && this.spec.route === 'epic') ? 2 : 1;
  }

  private release(e: Enemy, em: number) {
    journal.attack(e);
    const shotSpeed = this.balance.projectile;
    if(e.pendingTrick==='fan' || e.pendingTrick==='pulse') {
      const kind=e.pendingTrick; e.pendingTrick=undefined;
      if(kind==='pulse') this.pulse(e,Math.atan2(e.fy,e.fx));
      this.slide(e,kind,e.ax,kind==='pulse'?e.ay:0,kind==='pulse' ? .8 : 1);
      e.st='rec'; e.t=1; return;
    }
    switch (e.type) {
      case 'binder': {
        for (const a of this.enemies) {
          if (!e.healTargets?.includes(a.id) || a.hp <= 0 || a.hp >= a.max || a.st === 'spawn') continue;
          if (a !== e && !this.los(e.x,e.y,a.x,a.y)) continue;
          const heal = Math.min(a.max - a.hp, a.max * .25);
          a.hp += heal;
          this.addFx(a.x, a.y - .8, '+' + Math.round(heal), '#6fbf73');
        }
        e.healTargets = undefined; e.lastTrick=undefined; e.link = 0; e.st = 'rec'; e.t = .5; e.cd = 4; break;
      }
      case 'mother': {
        const base = Math.atan2(e.fy, e.fx);
        for (const o of [-0.5, -0.25, 0, 0.25, 0.5]) journal.trace(this.shots,{ owner: e, x: e.x, y: e.y, vx: Math.cos(base + o) * 4.8 * shotSpeed, vy: Math.sin(base + o) * 4.8 * shotSpeed, dmg: 16 * em, src: 'motherFan' });
        if (e.dash === -2) {
          e.dash = -1;
          const aim = Math.atan2(this.hero.y - e.y, this.hero.x - e.x);
          e.fx = Math.cos(aim); e.fy = Math.sin(aim); journal.warn(e,.65); e.st = 'sig'; e.t = e.windup = 0.65;
          this.addFx(e.x, e.y - 1.1, 'ВТОРОЙ ВЕЕР', '#ffd2a0');
        } else {
          e.charges++; e.st = 'rec'; e.t = 1.35; e.cd = e.t;
          if (this.spec?.plan === 'alternate') this.openWindow(e,e.t);
          this.afterAttack(e, null);
        }
        break;
      }
      case 'salt': {
        e.st = 'rec'; e.t = 0.9; e.cd = 1.4;
        const hz = this.hazards.find((z) => z.src === 'salt' && z.owner === e && !z.echo);
        this.afterAttack(e, hz ? { ...hz, t: 0 } : null);
        break;
      }
      case 'bell':
        e.st = 'stun'; e.t = e.attacks % 2 === 0 ? 1.15 : 0.8; e.cd = e.t + (e.hp <= e.max / 2 ? 1.1 : 1.6); this.addFx(e.x, e.y - 1.2, 'ОКНО ДЛЯ ВЫСТРЕЛА', '#f2b544'); this.afterAttack(e, null); break;
      case 'copper':
        this.nextShooter = this.roomClock + .55;
        journal.trace(this.shots,{ owner: e, x: e.x, y: e.y, vx: e.fx * 4.4 * shotSpeed, vy: e.fy * 4.4 * shotSpeed, dmg: 18 * em, src: 'copper', bounce: this.rebounds(e), ribbon: false });
        e.st = 'rec'; e.t = 0.6; e.cd = 2.6 + Math.random(); this.afterAttack(e, null); break;
      case 'moth': {
        const far=dist(e.x,e.y,this.hero.x,this.hero.y)>=4;
        const pair=far && this.chooseTrick(e,'pair',this.hero.still > .65 ? .65 : .28);
        const speed=(pair?3.2:5.2)*shotSpeed;
        this.nextShooter = this.roomClock + .55;
        journal.trace(this.shots,{ owner: e, x: e.x, y: e.y, vx: e.fx * speed, vy: e.fy * speed, dmg: 16 * em, src: 'moth', ribbon: this.ribbon() });
        e.st = 'rec'; e.t = 0.5; e.cd = 2.2 + Math.random(); this.afterAttack(e, null);
        if(pair) this.slide(e,'pair',0,0,.55);
        else {
          const path=this.sidePath(e,-e.fy*1.8,e.fx*1.8);
          const guarded=this.enemies.some(o=>o.type==='watcher' && o.hp>0);
          if(path && this.chooseTrick(e,'sidestep',guarded ? .3 : .7)) this.slide(e,'sidestep',path.dx,path.dy,.38);
          else e.lastTrick=undefined;
        }
        break;
      }
      case 'watcher': case 'bull':
        if (e.type === 'watcher') {
          const moth = this.enemies.find(o=>o.type==='moth' && o.st==='pos');
          if (moth) {
            moth.windowUntil = moth.exposedByDash = this.roomClock + 1.65;
            this.addFx(moth.x,moth.y-1,'ОТКРЫТ','#ffdb84');
          }
        }
        e.st = 'atk'; e.hitHero = false;
        if (e.type === 'bull' && e.dash === -1) {
          this.releaseBullPin(e);
          journal.trace(this.hazards,{ owner: e, kind: 'ring', x: e.x, y: e.y, r: 0.45 * (e.aura ? this.balance.hazard : 1), dir: 0, half: 0, t: 0, dmg: 22 * this.attackMultiplier(e), src: 'bullStomp', R: 0.5, gap: e.ax });
          e.st = 'rec'; e.t = 1.2; e.cd = 1.5;
        } else if (e.type === 'bull') { e.reverse = e.dash === -2; e.dash = e.reverse ? 3 : 6; }
        this.afterAttack(e, null);
        break;
    }
  }

  private attackStep(e: Enemy, dt: number, em: number) {
    const sp = e.type === 'bull' ? 11 : 9, step = Math.min(e.dash, sp * dt * this.movementMultiplier(e));
    const ox = e.x, oy = e.y;
    const dx = e.fx * step, dy = e.fy * step;
    const wall = firstWall(ox, oy, dx, dy, this.pillars, e.r);
    const travel = wall ? Math.max(0, wall.t - WALL_GAP / Math.max(step, WALL_GAP)) : 1;
    const h = this.hero;
    const hit = e.hitHero ? Infinity : movingHit(ox, oy, dx, dy, h, e.r + HERO_RADIUS);
    const heroAt = positionAt(h, Math.min(hit, 1));
    const reachesHero = hit <= travel && (!wall || hit < wall.t - HIT_EPSILON) &&
      this.los(ox + dx * hit, oy + dy * hit, heroAt.x, heroAt.y);
    e.x += dx * (reachesHero ? hit : travel); e.y += dy * (reachesHero ? hit : travel);
    e.dash -= step;
    if (reachesHero) {
      e.hitHero = true; e.dash = 0;
      this.hurt((e.type === 'bull' ? 30 : 24) * em, e.type === 'bull' ? (e.reverse ? 'bullBack' : 'bullCharge') : 'watcher', e);
    }
    if (wall && !reachesHero) {
      if (e.type === 'watcher') {
        if (wall.pillar?.expires) this.pillars = this.pillars.filter(p=>p!==wall.pillar);
        if (this.sound) sfx('opening');
        e.st = 'stun'; e.t = 1.5; e.cd = 2.5; this.addFx(e.x, e.y - 0.8, 'УЯЗВИМ!', '#f2b544'); return; }
      const hitP = wall.pillar;
      if (hitP) {
        const tough = this.spec?.route === 'heroic' || this.spec?.route === 'epic';
        if (this.spec?.plan === 'classic' || (this.spec?.plan === 'alternate' && !hitP.cracked)) hitP.cracked = false;
        else if (tough && this.pillars.length === 1) hitP.cracked = false;
        else if (tough && !hitP.cracked) hitP.cracked = true;
        else {
          this.pillars = this.pillars.filter(p => p !== hitP);
          if (tough && this.pillars.length === 1) this.pillars[0].cracked = false;
        } e.st = 'stun'; e.t = 1.5; e.reverse=true; e.back=false; if (this.sound) sfx('opening'); this.addFx(e.x, e.y - 1, 'ОГЛУШЁН!', '#f2b544'); }
      else if (!e.reverse && this.chooseTrick(e,'rebound',.85)) {
        const dx=wall.flipX?-e.fx:e.fx, dy=wall.flipY?-e.fy:e.fy;
        const angle=Math.atan2(dy,dx)+(wall.flipX?Math.sign(dx*(h.y-e.y)):Math.sign(-dy*(h.x-e.x)))*.32;
        e.fx=Math.cos(angle); e.fy=Math.sin(angle);
        if(wall.flipX) e.fx=Math.sign(dx)*Math.abs(e.fx);
        if(wall.flipY) e.fy=Math.sign(dy)*Math.abs(e.fy);
        e.dash=-2; e.back=false; e.st='sig'; e.t=e.windup=.7; return;
      } else { e.st = 'rec'; e.t = 1.25; this.addFx(e.x, e.y - 1, 'ОКНО ДЛЯ ВЫСТРЕЛА', '#f2b544'); }
      this.endCharge(e); return;
    }
    if (e.dash <= 0.001) {
      if (e.type === 'watcher') { e.st = 'rec'; e.t = 0.7; e.cd = 2.5; }
      else { e.st = 'rec'; e.t = 1.25; this.addFx(e.x, e.y - 1, 'ОКНО ДЛЯ ВЫСТРЕЛА', '#f2b544'); this.endCharge(e); }
    }
  }
  // Освобождаем пространство для выхода, не перемещая героя за стену.
  private releaseBullPin(e: Enemy) {
    const h = this.hero;
    const gap = e.r + HERO_RADIUS;
    if (dist(e.x,e.y,h.x,h.y) > gap + .45) return;
    const angle = Math.atan2(e.y-h.y,e.x-h.x);
    const target = gap + .85;
    for (const offset of [0, .42, -.42, .85, -.85, 1.3, -1.3, Math.PI]) {
      const dx = h.x + Math.cos(angle + offset)*target - e.x;
      const dy = h.y + Math.sin(angle + offset)*target - e.y;
      const wall = firstWall(e.x,e.y,dx,dy,this.pillars,e.r);
      const t = wall ? Math.max(0,wall.t - .003) : 1;
      const x = e.x + dx*t, y = e.y + dy*t;
      if (dist(x,y,h.x,h.y) < gap + .55 || this.inPillar(x,y,e.r)) continue;
      if ((e.x-h.x)*dx + (e.y-h.y)*dy < 0) continue;
      e.x = x; e.y = y; e.nav = undefined;
      return;
    }
    // В тесном тупике даём герою выйти сквозь босса на время восстановления.
    e.passUntil = this.roomClock + 1.25;
  }

  private endCharge(e: Enemy) {
    this.releaseBullPin(e);
    if (!e.reverse) e.lastTrick=undefined;
    e.cd = 0.6; e.charges++;
    if (e.hp <= e.max / 2 && !e.reverse && e.charges < 2) e.back = true;
  }

  private ribbon() { return this.laws.includes('draft') && Math.random() < 0.5; }
  private updateShots(dt: number) {
    const h = this.hero;
    const speed = this.perks?.has('slowProjectile') ? .75 : 1;
    this.shots = this.shots.filter((s) => {
      if (this.hero.dead || (this.enemies?.length === 0 && this.spec?.waves && this.waveIdx >= this.spec.waves.length)) return false;
      if (s.ribbon && s.y > ROWS * 0.4 && s.y < ROWS * 0.6) s.vx += 1.6 * dt;
      let time = dt;
      for (let i = 0; i < 3 && time > 0; i++) {
        const dx = s.vx * time * speed, dy = s.vy * time * speed;
        const wall = firstWall(s.x, s.y, dx, dy, this.pillars, SHOT_RADIUS);
        const start = 1 - time / dt;
        const hit = movingHit(s.x, s.y, dx, dy, h, HERO_RADIUS + SHOT_RADIUS, start);
        if (hit <= 1 && (!wall || hit < wall.t - HIT_EPSILON)) {
          const at = positionAt(h, start + hit * (1 - start));
          const x = s.x + dx * hit, y = s.y + dy * hit;
          if (this.los(x, y, at.x, at.y)) {
            s.x = x; s.y = y;
            this.attackImpact(x, y, .38, s.src); this.hurt(s.dmg, s.src, s.owner, s); return false;
          }
        }
        if (!wall) { s.x += dx; s.y += dy; return true; }
        this.attackImpact(s.x + dx * wall.t, s.y + dy * wall.t, 0.28, s.src);
        if (!s.bounce) return false;
        s.bounce--; time *= 1 - wall.t;
        s.x += dx * wall.t; s.y += dy * wall.t;
        if (wall.flipX) { s.vx = -s.vx; s.x += Math.sign(s.vx) * 0.001; }
        if (wall.flipY) { s.vy = -s.vy; s.y += Math.sign(s.vy) * 0.001; }
        snapshotPosition(s);
      }
      return true;
    });
  }

  private updateHazards(dt: number) {
    const h = this.hero, em = 1;
    this.hazards = this.hazards.filter((z) => {
      if (z.cancelled || h.dead || (this.enemies?.length === 0 && this.spec?.waves && this.waveIdx >= this.spec.waves.length)) return false;
      if (z.repeatShot || z.dashLength !== undefined) {
        z.t -= dt;
        if (z.t > 0) return true;
        if (z.repeatShot) journal.trace(this.shots,z.repeatShot);
        else {
          const dx = h.x - z.x, dy = h.y - z.y;
          const ux = Math.cos(z.dir), uy = Math.sin(z.dir);
          const travel = Math.max(0, Math.min(z.dashLength!, dx*ux + dy*uy));
          if (Math.hypot(dx - travel*ux, dy - travel*uy) <= z.r + HERO_RADIUS && this.los(z.x,z.y,h.x,h.y)) this.hurt(z.dmg, z.src, z.owner,undefined,z);
          this.attackImpact(z.x + z.dashLength!*ux, z.y + z.dashLength!*uy, z.r, z.src);
        }
        return false;
      }
      if (z.kind === 'ring') {
        z.R! += (z.src === 'chime' ? 2.8 : 4.5) * dt; const dd = dist(h.x, h.y, z.x, z.y);
        if (Math.abs(dd - z.R!) < z.r + HERO_RADIUS) {
          const ang = Math.atan2(h.y - z.y, h.x - z.x) - z.gap!;
          const along = Math.cos(ang) * dd, perp = Math.abs(Math.sin(ang) * dd);
          if (!z.fired && !(along > 0 && perp < (z.src === 'chime' ? 1.55 : 1))) {
            z.fired = true;
            this.hurt(z.dmg * em, z.src, z.owner,undefined,z);
          }
        }
        return z.R! < Math.hypot(Math.max(z.x, COLS-z.x), Math.max(z.y, ROWS-z.y)) + z.r + HERO_RADIUS;
      }
      z.warn ??= z.t;
      z.t -= dt;
      if (z.t > 0.65) return true;
      const dx = h.x - z.x, dy = h.y - z.y;
      const exposed = z.kind === 'rect'
        ? Math.hypot(dx - Math.max(0, Math.min(z.w!, dx)), dy - Math.max(0, Math.min(z.h!, dy))) <= HERO_RADIUS
        : dx * dx + dy * dy <= (z.r + HERO_RADIUS) ** 2 && (z.kind !== 'arc' ||
          (circleTouchesArc(dx, dy, z.r, z.dir, z.half, HERO_RADIUS) && this.los(z.x, z.y, h.x, h.y)));
      if (exposed && z.t <= 0.65) z.threatened = true;
      if (z.t > 0) return true;
      if (z.kind !== 'rect') this.attackImpact(z.x, z.y, z.r, z.src, z.kind === 'arc', z.dir, z.half);
      if ((z.kind === 'rect' || z.src === 'bellHammer') && this.sound) sfx('bell');
      if (exposed) this.hurt(z.dmg, z.src === 'epicMark' && z.owner && !isBoss(z.owner.type) ? 'singleMark' : z.src, z.owner,undefined,z);
      else if (z.threatened && this.dodgeCd <= 0 && this.stats.named.includes('dodgeShield')) {
        this.giveShield(8, 2, 'dodge'); this.dodgeCd = 6; this.addFx(h.x, h.y - 0.8, '◇ +8', '#a8d7fb');
      }
      return false;
    });
  }

  private attackImpact(x: number, y: number, r: number, src: string, arc = false, dir = 0, half = Math.PI) {
    if (this.impacts.length >= 8) this.impacts.shift();
    this.impacts.push({ x, y, r, arc, dir, half, t: 0.22,
      c: src === 'root' || src === 'motherRoot' ? '#b5ce7f' : src === 'moth' ? '#d4a5ef' : '#ffbb77' });
  }

  /** Декоративные частицы: не больше 24 одновременно (бюджет кодекса). */
  private burst(x: number, y: number, c: string, n: number) {
    for (let i = 0; i < n; i++) {
      if (this.parts.length >= 24) this.parts.shift();
      const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 3;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0.35, c });
    }
  }
  /** Эффект убийства по скину: монеты, осколки, дух, сверхновая, вспышка. */
  private killFx(x: number, y: number) {
    const k = this.skin.kill, c = this.skin.c;
    if (k === 'blood') { this.burst(x, y, '#ff5969', 8); return; }
    if (k === 'coins') { this.burst(x, y, '#f2b544', 6); this.burst(x, y, '#fff2b0', 3); this.addFx(x, y - 0.4, '✦', '#f2b544'); return; }
    if (k === 'shatter') { this.burst(x, y, '#e8f6ff', 5); this.burst(x, y, c, 5); return; }
    if (k === 'wisp') { for (let i = 0; i < 4; i++) { if (this.parts.length >= 24) this.parts.shift(); this.parts.push({ x: x + (Math.random() - 0.5) * 0.4, y, vx: (Math.random() - 0.5), vy: -2.5 - Math.random() * 2, t: 0.35, c }); } this.burst(x, y, '#bfe8a0', 3); return; }
    if (k === 'flame') { this.burst(x, y, '#ff8a3d', 5); this.burst(x, y, '#ffd36b', 4); this.nova.push({ x, y, t: 0.25, c: '#ff8a3d' }); return; }
    this.burst(x, y, c, 6); this.burst(x, y, '#ffffff', 3); this.nova.push({ x, y, t: 0.4, c });
  }
  private addFx(x: number, y: number, text: string, color: string, targetId?: number) {
    if (targetId !== undefined) {
      const previous = this.fx.find(f => f.targetId === targetId && f.color === color && f.t > .62);
      if (previous) { previous.text = String(+previous.text + +text); return; }
    }
    if (this.fx.length >= 24) {
      const number = this.fx.findIndex(f => f.targetId !== undefined);
      if (number < 0 && targetId !== undefined) return;
      this.fx.splice(Math.max(0, number),1);
    }
    if (targetId !== undefined) {
      // Разноцветные числа одной цели расходятся, но не меняют общий лимит эффектов.
      let lane = 0;
      for (const f of this.fx) if (f.targetId === targetId && f.t > .45) lane++;
      x += [0, -.58, .58, 0][lane % 4];
      y -= [0, .34, .34, .72][lane % 4];
    }
    const slip = text === 'Промах' ? -1 : text.startsWith('Уворот') ? 1 : 0;
    const duration = slip ? (text.length > 8 ? .95 : .68) : targetId === undefined ? 1.15 : .8;
    this.fx.push({ x, y, t: duration, text, color, targetId, slip });
  }

  // ——— Отрисовка ———
  private getArenaLayer() {
    const floor = this.spec.horizon;
    const ready = ok(SPR.court);
    const layer = this.arenaLayer ??= document.createElement('canvas');
    if (layer.width === W && layer.height === H && this.courtReady === ready && this.arenaFloor === floor && this.arenaLayerBiome === this.biome) return layer;
    layer.width = W; layer.height = H;
    this.arenaFloor = floor; this.arenaLayerBiome = this.biome;
    this.view = battleView(W, H);
    const g = layer.getContext('2d', { alpha: false })!;
    const voidLight = g.createRadialGradient(W * .5, H * .49, 20, W * .5, H * .49, H * .65);
    voidLight.addColorStop(0, this.biome === 'archive' ? '#253a36' : this.biome === 'bronze' ? '#3d2a27' : '#2b283e');
    voidLight.addColorStop(1, '#100e18');
    g.fillStyle = voidLight; g.fillRect(0, 0, W, H);
    const view = this.view;
    const stonePalette = BATTLE_STONE[this.biome] ?? BATTLE_STONE.salt;
    const left = view.x(0), right = view.x(W), top = view.y(0), bottom = view.y(H);
    g.save(); view.ground(g);
    this.courtReady = ready;
    if (ready) {
      const tile = (floor - 1) % 4;
      g.drawImage(SPR.court, tile % 2 * 384, Math.floor(tile / 2) * 512, 384, 512, 0, 0, W, H);
      g.fillStyle = this.biome === 'archive' ? '#0b1719a1' : this.biome === 'bronze' ? '#1a12129c' : '#0b111b96';
      g.fillRect(0,0,W,H);
    } else paintCourt(g, W, H, this.biome, floor);
    g.restore();
    // Борта стоят за границей коллизий, поэтому не закрывают героя и снаряды.
    g.fillStyle = stonePalette[0]; g.fillRect(left - 9, top - 23, right - left + 18, 23);
    g.fillRect(left - 9, bottom, right - left + 18, 11);
    g.fillStyle = stonePalette[1];
    g.fillRect(left - 8, top - 18, right - left + 16, 18);
    g.fillRect(left - 8, bottom, right - left + 16, 9);
    for (let x = left - 8; x < right + 7; x += 29) {
      const cap = Math.min(28, right + 8 - x);
      g.fillStyle = stonePalette[2]; g.fillRect(x, top - 23, cap, 7);
      g.fillStyle = stonePalette[3]; g.fillRect(x + 1, top - 22, Math.max(0, cap - 2), 1);
      g.fillStyle = stonePalette[0]; g.fillRect(x, top - 15, 1, 14);
    }
    for (const x of [left - 8, right]) {
      g.fillStyle = stonePalette[1]; g.fillRect(x, top - 10, 8, bottom - top + 13);
      for (let y = top - 10; y < bottom; y += 25) {
        g.fillStyle = stonePalette[2]; g.fillRect(x, y, 7, Math.min(23, bottom - y));
        g.fillStyle = stonePalette[3]; g.fillRect(x + 1, y + 1, 5, 1);
      }
    }
    g.strokeStyle = '#b9abc74a'; g.beginPath(); g.moveTo(left, bottom + .5); g.lineTo(right, bottom + .5); g.stroke();
    return layer;
  }

  private getLantern() {
    if (!this.lantern) {
      const c = document.createElement('canvas'); c.width = c.height = 70;
      const g = c.getContext('2d')!;
      const glow = g.createRadialGradient(35, 35, 1, 35, 35, 35);
      glow.addColorStop(0, '#f2b5442e'); glow.addColorStop(1, '#f2b54400');
      g.fillStyle = glow; g.fillRect(0, 0, 70, 70); this.lantern = c;
    }
    return this.lantern;
  }

  private emitArrowTrails() {
    if (this.skin.trail === 'none') return;
    for (const a of this.arrows) {
      if (this.parts.length >= 22) break;
      if (Math.random() < 0.4) {
        const ang = Math.atan2(a.vy, a.vx);
        const col = this.skin.trail === 'ember' ? (Math.random() < 0.5 ? '#ff8a3d' : '#ffd36b') : Math.random() < 0.5 ? this.skin.c : this.skin.c2;
        this.parts.push({ x: a.x - Math.cos(ang) * 0.3, y: a.y - Math.sin(ang) * 0.3, vx: (Math.random() - 0.5) * 1.2, vy: (Math.random() - 0.5) * 1.2 + (this.skin.trail === 'ember' ? -1 : this.skin.trail === 'leaf' ? 0.8 : 0), t: 0.3, c: col });
      }
    }
  }

  private render(alpha: number, ts: number) {
    const g = this.ctx, C = CELL;
    g.save(); g.imageSmoothingEnabled = true;
    if (this.shakeT > 0) g.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
    if (this.shakeT > 0) { g.fillStyle = '#211b2a'; g.fillRect(-4, -4, W + 8, H + 8); }
    g.drawImage(this.getArenaLayer(), 0, 0);
    const view = this.view;
    view.ground(g);
    if (this.laws.includes('draft')) {
      g.fillStyle = 'rgba(242,210,122,0.05)'; g.fillRect(0, ROWS * 0.4 * C, W, ROWS * 0.2 * C);
      g.fillStyle = 'rgba(242,210,122,0.25)'; g.font = '700 10px Rubik'; g.textAlign = 'left';
      for (let i = 0; i < 4; i++) g.fillText('→', 12 + i * 90 + ((ts / 40) % 90), ROWS * 0.5 * C);
    }
    if (this.safe) {
      if (this.safe.next !== undefined) {
        g.save(); g.textAlign = 'center'; g.font = 'bold 12px Rubik, sans-serif';
        g.fillStyle = '#ffdb9b';
        g.fillText(this.safe.next < this.safe.x ? '← ЗАТЕМ' : 'ЗАТЕМ →', (this.safe.x + COLS / 8) * C, ROWS * .45 * C);
        g.restore();
      }
      const inset = HERO_RADIUS * C + 2;
      for (const lane of [this.safe.x,this.safe.second]) {
      if (lane === undefined) continue;
      const sx = lane * C, width = COLS * C / 4;
      g.fillStyle = 'rgba(111,191,115,0.14)'; g.fillRect(sx + inset, 0, width - 2 * inset, ROWS * C);
      g.strokeStyle = '#6fbf73'; g.lineWidth = 2; g.setLineDash([6, 4]); g.strokeRect(sx + inset, 2, width - 2 * inset, ROWS * C - 4); g.setLineDash([]);
      g.fillStyle = '#8fdf93'; g.font = '700 11px Rubik, sans-serif'; g.textAlign = 'center'; g.fillText('↓ ПРОХОД ВОЛНЫ ↓', sx + 1.5 * C, ROWS * 0.72 * C);
      for (const y of [0.32, 0.55, 0.83]) { const cy = ROWS * y * C, cx = sx + 1.5 * C; g.beginPath(); g.moveTo(cx - 7, cy - 3); g.lineTo(cx, cy + 4); g.lineTo(cx + 7, cy - 3); g.stroke(); }
    }
    }
    // опасности: форма и направление штриховкой
    for (const z of this.hazards) {
      if (z.cancelled) continue;
      if (z.repeatShot || z.dashLength !== undefined) {
        const progress = 1 - z.t / 1.3;
        if (z.repeatShot) this.traceShot(z.x, z.y, z.dir, z.repeatShot.bounce ?? 0, progress, true);
        else {
          g.save(); g.translate(z.x*C,z.y*C); g.rotate(z.dir);
          g.lineCap = 'round'; g.strokeStyle = 'rgba(190,120,246,.35)'; g.lineWidth = 2*(z.r+HERO_RADIUS)*C;
          g.beginPath(); g.moveTo(0,0); g.lineTo(z.dashLength!*C,0); g.stroke(); g.restore();
          guide(g,z.x*C,z.y*C,z.dir,0,z.dashLength!*C,progress,'#e6afff');
        }
        continue;
      }
      if (z.kind === 'rect') {
        const near = z.t < 0.8;
        g.globalAlpha = near ? 1 : 0.62; g.fillStyle = this.hatch ?? '#ff596955';
        g.fillRect(z.x * C + 2, z.y * C, z.w! * C - 4, z.h! * C); g.strokeStyle = '#ff5969'; g.lineWidth = near ? 2 : 1;
        g.strokeRect(z.x * C + 2, z.y * C + 1, z.w! * C - 4, z.h! * C - 2);
        g.globalAlpha = 1; g.fillStyle = near ? '#ffd2a0' : '#d9a08a'; g.font = '700 16px Rubik'; g.textAlign = 'center';
        g.fillText(z.label ?? '', (z.x + z.w! / 2) * C, ROWS * 0.62 * C);
        continue;
      }
      g.fillStyle = (z.echo ? this.hatchV : this.hatch) ?? '#ff596955';
      g.strokeStyle = z.t < 0.25 ? '#ffd2a0' : z.echo ? '#b27ad9' : '#ff5969'; g.lineWidth = z.t < 0.25 ? 2.6 : 1.5;
      g.beginPath();
      if (z.kind === 'circle') g.arc(z.x * C, z.y * C, Math.max(0, z.r * C), 0, Math.PI * 2);
      else if (z.kind === 'arc') { g.moveTo(z.x * C, z.y * C); g.arc(z.x * C, z.y * C, Math.max(0, z.r * C), z.dir - z.half, z.dir + z.half); g.closePath(); }
      else if (z.kind === 'ring') {
        // Вырез — прямая полоса той же ширины, что в проверке столкновения.
        const width = (z.src === 'chime' ? 1.55 : 1) * C;
        const radius = z.R! * C, size = radius + z.r*C + 2;
        g.save(); g.translate(z.x*C,z.y*C); g.rotate(z.gap!);
        g.beginPath(); g.rect(-size,-size,size*2,size*2); g.rect(0,-width,size,width*2); g.clip('evenodd');
        g.lineWidth = z.r*C*2; g.strokeStyle='rgba(255,67,87,0.48)';
        g.beginPath(); g.arc(0,0,radius,0,Math.PI*2); g.stroke(); g.restore(); continue;
      }
      g.fill(); g.stroke();
      if (z.src === 'root' && z.label === '»') {
        g.save(); g.setLineDash([4,3]); g.lineWidth=2; g.strokeStyle='#ffd483'; g.stroke(); g.restore();
      }
      if (z.src === 'epicMark') {
        g.fillStyle = '#f4d6ff'; g.font = '700 15px Rubik, sans-serif'; g.textAlign = 'center';
        g.fillText(z.label ?? '✦', z.x * C, z.y * C + 5);
      }
      if (z.t > 0) {
        const x = z.x * C, y = z.y * C, r = z.r * C;
        const progress = 1 - Math.min(1, z.t / (z.warn || z.t));
        g.strokeStyle = '#ffd2a0'; g.lineWidth = 2;
        g.beginPath();
        const start = z.kind === 'arc' ? z.dir - z.half : -Math.PI / 2;
        const sweep = z.kind === 'arc' ? z.half * 2 : Math.PI * 2;
        g.arc(x, y, r, start, start + sweep * progress); g.stroke();
        g.save();
        g.strokeStyle = z.echo ? '#e6afff' : '#ff8590';
        g.lineWidth = 1.6; g.globalAlpha = .5 + progress*.5;
        g.beginPath(); g.arc(x,y,Math.max(0,r*progress),start,start+sweep); g.stroke();
        if(z.kind === 'arc') guide(g,x,y,z.dir,0,r,progress,'#ff767d');
        g.restore();
      }
    }
    for (const f of this.impacts) {
      const life = f.t / 0.22;
      g.globalAlpha = life * 0.9; g.strokeStyle = f.c; g.lineWidth = 1 + life * 2;
      g.beginPath(); g.arc(f.x * C, f.y * C, f.r * C * (1.1 - life * 0.38), f.dir - f.half, f.dir + f.half); g.stroke();
      if (!f.arc && f.r >= 0.7) {
        g.globalAlpha = life * 0.55; g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3 + f.x, dx = Math.cos(a) * f.r * C, dy = Math.sin(a) * f.r * C;
          g.moveTo(f.x * C + dx * 0.42, f.y * C + dy * 0.42); g.lineTo(f.x * C + dx, f.y * C + dy);
        }
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    g.save();
    for (const p of this.inkTrail) {
      g.globalAlpha = Math.min(.75, p.until - this.roomClock);
      g.fillStyle = '#49285e'; g.strokeStyle = '#ce97ed'; g.lineWidth = 1;
      g.beginPath(); g.arc(p.x*C, p.y*C, .59*C, 0, Math.PI*2); g.fill(); g.stroke();
    }
    g.restore();
    for (const e of this.enemies) this.drawEnemy(e, alpha, ts, view, true);
    const drawDrop = (p: Pickup) => {
      const x = drawX(p, alpha) * C, y = drawY(p, alpha) * C;
      drawBattleShadow(g, x, y, 7);
      g.save(); view.upright(g, x, y);
      const Y = -10 + Math.sin(p.age * 7) * 1.5;
      const art = p.art;
      const color = art.kind === 'gear' ? Q_COLORS[art.q] ?? Q_COLORS[0] : art.color;
      const rank = art.kind === 'gear' ? Math.min(5, art.q) : [1, 3, 4, 5][art.tier];
      const size = 17 + 2 * rank;
      const radius = size / 2 + 3;
      const pulse = .5 + .5 * Math.sin(p.age * 6);
      if (rank >= 2) {
        g.fillStyle = color;
        g.globalAlpha = .16 + .04 * rank + .08 * pulse;
        g.beginPath(); g.arc(0, Y, radius + rank + pulse * 2, 0, Math.PI * 2); g.fill();
        if (rank >= 3) {
          g.beginPath(); g.moveTo(-4, Y); g.lineTo(-7, Y - 9 * rank);
          g.lineTo(7, Y - 9 * rank); g.lineTo(4, Y); g.fill();
        }
        g.globalAlpha = 1;
      }
      g.fillStyle = '#111723'; g.strokeStyle = color; g.lineWidth = 1.2 + rank * .48;
      g.beginPath(); g.arc(0, Y, radius, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = color;
      for (let i = 0; i < rank; i++) {
        const dx = (i - (rank - 1) / 2) * 5;
        g.fillRect(dx - 1.75, Y + radius + 2, 3.5, 3);
      }
      if (art.kind === 'gear') {
        const image = SPR[`loot:${art.base}`];
        if (ok(image)) {
          const scale = size / Math.max(image.naturalWidth, image.naturalHeight);
          const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
          g.drawImage(image, -w / 2, Y - h / 2, w, h);
        }
      } else {
        const atlas = SPR['loot:relics'];
        if (ok(atlas)) {
          const tile = atlas.naturalWidth / 10;
          g.drawImage(atlas, (art.icon % 10) * tile, Math.floor(art.icon / 10) * tile, tile, tile, -size / 2, Y - size / 2, size, size);
        }
      }
      g.restore();
    };
    if (this.vein) {
      g.save(); view.upright(g,this.vein.x*C,this.vein.y*C);
      g.font = 'bold 16px Rubik'; g.textAlign = 'center'; g.fillStyle = '#ffda79';
      g.strokeStyle = '#34220a'; g.lineWidth = 4;
      g.strokeText('✦ 15',0,0); g.fillText('✦ 15',0,0); g.restore();
    }
    if (this.potion) {
      const { x, y, left } = this.potion;
      g.save();
      view.upright(g, x * C, y * C);
      g.translate(0, -9);
      g.fillStyle = '#142a20'; g.strokeStyle = '#a5e4ad'; g.lineWidth = 2;
      g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(0, 0, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left / HEART_SECONDS); g.stroke();
      g.fillStyle = '#70c782';
      g.beginPath(); g.moveTo(0, 8);
      g.bezierCurveTo(-3, 5, -9, 1, -9, -3);
      g.bezierCurveTo(-9, -8, -3, -10, 0, -5);
      g.bezierCurveTo(3, -10, 9, -8, 9, -3);
      g.bezierCurveTo(9, 1, 3, 5, 0, 8);
      g.closePath(); g.fill();
      g.restore();
    }
    const h = this.hero, hx = drawX(h, alpha), hy = drawY(h, alpha);
    const heroFeet = view.feetY(hy * C, HERO_HEIGHT / 2);
    const facing = this.releaseT > 0 ? this.shotAngle : h.aim;
    const drawHero = () => {
    // Контрастная пара засечек не перекрывает здоровье, щит и предупреждения.
    if (this.closeTarget && this.closeTarget.hp > 0 && !h.dead) {
      g.save(); view.upright(g, hx * C, hy * C);
      g.beginPath();
      for (const side of [-1, 1]) {
        g.moveTo(side * 23, -5); g.lineTo(side * 18, 0); g.lineTo(side * 23, 5);
      }
      g.lineJoin = 'round'; g.lineCap = 'round';
      g.strokeStyle = '#201712'; g.lineWidth = 5; g.stroke();
      g.strokeStyle = '#ffda79'; g.lineWidth = 2.5; g.stroke();
      g.restore();
    }
    if (!(h.inv > 0 && Math.floor(h.inv * 20) % 2)) {
      g.drawImage(this.getLantern(), hx * C - 70, hy * C - 70, 140, 140);
      if (this.engr) {
        const t = ts / 1600; g.save(); g.translate(hx * C, heroFeet); g.scale(1, 0.55);
        g.strokeStyle = this.engr.c; g.globalAlpha = 0.55; g.lineWidth = 1.5; g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.stroke();
        g.fillStyle = this.engr.c; g.font = '700 8px Rubik, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        for (let i = 0; i < 4; i++) { const a = t + (i * Math.PI) / 2; g.fillText(this.engr.rune, Math.cos(a) * 20, Math.sin(a) * 20); }
        g.restore(); g.globalAlpha = 1; g.textBaseline = 'alphabetic';
      }
      drawBattleShadow(g, hx * C, heroFeet, HERO_RADIUS * C);
      if (h.shield > 0) {
        g.save(); g.strokeStyle = '#7fb3d9'; g.lineWidth = 2;
        g.beginPath(); g.ellipse(hx*C, heroFeet, 17, 9, 0, 0, Math.PI*2); g.stroke(); g.restore();
      }
      g.save(); g.strokeStyle = '#70ffe2'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(hx*C, heroFeet, 13, 6, 0, 0, Math.PI*2); g.stroke(); g.restore();
      const outfit = ok(this.equippedHeroSprite) ? this.equippedHeroSprite : SPR[this.ability.build.id];
      if (ok(outfit)) {
        const bob = this.walking ? Math.sin(ts / 78) * 1.4 : 0;
        g.save(); view.upright(g, hx * C, hy * C);
        const flip = Math.cos(facing) < 0;
        const frame = this.ability.build.id === 'atreus' && outfit === this.equippedHeroSprite
          ? ATREUS_FRAMES[this.stats.weapon] : undefined;
        const scale = HERO_HEIGHT / (frame?.[0] ?? outfit.naturalHeight);
        const axis = frame?.[1] ?? outfit.naturalWidth / 2;
        if (flip) g.scale(-1, 1);
        g.drawImage(outfit, -axis * scale, bob + HERO_HEIGHT / 2 - outfit.naturalHeight * scale,
          outfit.naturalWidth * scale, outfit.naturalHeight * scale);
        g.restore();
      } else {
        g.fillStyle = '#f2b544'; g.beginPath(); g.arc(hx * C, hy * C, 0.3 * C, 0, Math.PI * 2); g.fill();
      }
    }
    if (this.releaseT > 0) {
      const x = (hx + 0.7 * Math.cos(facing)) * C, y = (hy + 0.7 * Math.sin(facing)) * C;
      g.fillStyle = '#ffd48a'; g.beginPath(); g.arc(x, y, 2 + this.releaseT * 25, 0, Math.PI * 2); g.fill();
    }
    {
      // Полоска здоровья над героем (видна всегда, даже при мигании неуязвимости).
      g.save(); view.upright(g, hx * C, hy * C);
      const bw = 32, bx = -bw / 2, by = -55, f = Math.max(0, h.hp / h.max);
      g.fillStyle = 'rgba(12,10,14,0.85)'; g.fillRect(bx - 1, by - 1, bw + 2, 6);
      g.fillStyle = f > 0.5 ? '#4af184' : f > 0.25 ? '#f2b544' : '#ff5969'; g.fillRect(bx, by, bw * f, 4);

      g.restore();
    }
    };
    const drawBolt = (a: Arrow) => {
      const x = drawX(a, alpha) * C, y = drawY(a, alpha) * C;
      const heading = Math.atan2(a.vy, a.vx);
      if (a.melee && !a.ricochet && !a.banked && a.hit.size === 0) return;
      const length = Math.min(a.dist * C, a.crit ? 55 : 36);
      if (length > 1) {
        g.save(); g.translate(x, y); g.rotate(heading);
        g.fillStyle = a.crit ? '#ff8b11' : a.elementalOnly ? '#ffe85c' : '#22baff';
        g.globalAlpha = .55;
        g.beginPath(); g.moveTo(-length, 0); g.lineTo(0, -4); g.lineTo(0, 4); g.fill();
        g.globalAlpha = .96; g.fillStyle = '#fffef1';
        g.beginPath(); g.moveTo(-length * .85, 0); g.lineTo(0, -1.6); g.lineTo(0, 1.6); g.fill();
        g.restore();
      }
      const atlas = SPR.projectiles;
      const weapon = this.stats.weapon ?? 'bow';
      if (weapon === 'boomerang' && !a.elementalOnly && ok(SPR['loot:boomerang'])) {
        const size = PROJECTILES.boomerang[1];
        g.save(); g.translate(x, y); g.rotate((a.dist + (a.outward ?? 0)) * 1.9);
        g.drawImage(SPR['loot:boomerang'], -size / 2, -size / 2, size, size);
        g.restore(); return;
      }
      if (a.elementalOnly || !ok(atlas) || weapon === 'boomerang') {
        drawArrow(g, x, y, heading, a.elementalOnly ? { ...this.skin, c: ELEMENTS.holyArrow.color, shape: 'line' } : this.skin, !!a.crit);
        return;
      }
      const [tile, size] = PROJECTILES[weapon as WeaponId] ?? PROJECTILES.bow;
      const width = size * (a.chargedShot || a.twoHand ? 1.2 : 1);
      const rotation = weapon === 'demon' ? Math.PI / 2 : weapon === 'needler' || weapon === 'scythe' ? a.dist * 1.7 : 0;
      g.save(); g.translate(x, y); g.rotate(heading);
      if (a.crit || a.chargedShot) {
        g.strokeStyle = a.chargedShot ? '#b5e4ff' : '#ffe3a0'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(-width * .7, 0); g.lineTo(0, 0); g.stroke();
      }
      g.rotate(rotation);
      const cell = 64, half = width / 2;
      g.drawImage(atlas, tile % 4 * cell, Math.floor(tile / 4) * cell, cell, cell, -half, -half, width, width);
      g.restore();
    };
    const drawShot = (s: Shot) => {
      const x = drawX(s, alpha) * C, y = drawY(s, alpha) * C, speed = Math.hypot(s.vx, s.vy) || 1;
      const dx = s.vx / speed, dy = s.vy / speed;
      const copper = s.src === 'copper', ash = s.src === 'motherFan';
      const color = s.ribbon ? '#f2d27a' : copper ? '#ff9b62' : ash ? '#f9ab82' : '#d1a0ed';
      const tail = copper ? 21 : 16;
      g.fillStyle = color + '55';
      g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
      g.strokeStyle = color; g.lineWidth = 1.4;
      g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = color; g.lineWidth = 2; g.globalAlpha = 0.55;
      g.beginPath(); g.moveTo(x - dx * tail, y - dy * tail); g.lineTo(x, y); g.stroke();
      g.globalAlpha = 1; g.fillStyle = color;
      g.beginPath(); g.moveTo(x + dx * 3, y + dy * 3); g.lineTo(x - dy * 3, y + dx * 3);
      g.lineTo(x - dx * 7, y - dy * 7); g.lineTo(x + dy * 3, y - dx * 3); g.closePath(); g.fill();
      g.fillStyle = '#fff0dc'; g.fillRect(x - 1, y - 1, 3, 3);
    };
    const stone = BATTLE_STONE[this.biome] ?? BATTLE_STONE.salt;
    const layers = [
      ...this.drops.map((p) => ({ depth: drawY(p, alpha), draw: () => drawDrop(p) })),
      ...this.arrows.map((a) => ({ depth: drawY(a, alpha), draw: () => drawBolt(a) })),
      ...this.shots.map((s) => ({ depth: drawY(s, alpha), draw: () => drawShot(s) })),
      ...this.pillars.map((p) => ({ depth: p.y + p.h, draw: () => {
        drawBattleBlock(g, view, p, C, stone);
        if (!p.cracked && !p.expires) return;
        g.save(); g.translate((p.x + p.w/2)*C, (p.y + p.h/2)*C);
        g.strokeStyle = p.cracked ? '#ffb36b' : '#a2faff'; g.lineWidth = 2.5; g.beginPath();
        if (p.cracked) { g.moveTo(5,-21); g.lineTo(-4,-9); g.lineTo(3,-8); g.lineTo(-5,7); }
        else g.arc(0,0,C*.67,-Math.PI/2,-Math.PI/2 + Math.PI*(p.expires! - this.roomClock)/2);
        g.stroke(); g.restore();
      } })),
      ...this.enemies.filter((e) => e.st !== 'spawn').map((e) => ({ depth: drawY(e, alpha) + e.r, draw: () => this.drawEnemy(e, alpha, ts, view, false) })),
      { depth: hy + HERO_RADIUS, draw: drawHero },
    ];
    for (const item of layers.sort((a, b) => a.depth - b.depth)) item.draw();
    for (const fx of this.meleeFx) drawMelee(g, fx, C);
    if (!h.dead && !this.cleared) {
      const now = this.roomClock, aura = auraTimeLeft(now), timers = this.buffTimers;
      for (let i = 0; i < 3; i++) timers[i] = this.perks.has(TIMED_PERKS[i]) ? aura / 2 : 0;
      timers[3] = Math.max(0, this.inspireUntil - now) / INSPIRE_SECONDS;
      const a = this.arsenal, r = this.stats.weaponRank ?? 0;
      const starter = this.stats.weapon === 'needler' && r >= 3 ? (r >= 9 ? 5 : 3) : 0;
      timers[4] = Math.max(0, starter && 1 - now / starter, (a.hasteUntil - now) / (this.stats.weapon === 'scythe' ? 2 : this.stats.weapon === 'sword' && r >= 9 ? 2.5 : 1.8), (a.stackUntil - now) / 2, (a.powerUntil - now) / 2, (a.hurtUntil - now) / 2.5);
      drawBuffs(g, timers, hx * C, hy * C, W, view, (i) => {
        const art = SPR[`buff:${TIMED_PERKS[i]}`];
        return ok(art) ? art : undefined;
      });
    }
    for (const q of this.parts) { g.globalAlpha = Math.max(0, q.t / 0.35); g.fillStyle = q.c; g.fillRect(q.x * C - 1.5, q.y * C - 1.5, 3, 3); }
    g.globalAlpha = 1;
    for (const n of this.nova) { g.globalAlpha = Math.max(0, n.t * 2); g.strokeStyle = n.c; g.lineWidth = 3; g.beginPath(); g.arc(n.x * C, n.y * C, (0.45 - n.t) * C * 3, 0, Math.PI * 2); g.stroke(); }
    g.globalAlpha = 1;
    for (const z of this.zaps) {
      const x = z.x2 * C, y = z.y2 * C, fade = Math.min(1, z.t * 6);
      const dx = (x - z.x1 * C), dy = (y - z.y1 * C);
      g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - dx, y - dy);
      g.lineTo(x - dx * .56 + dy * .06, y - dy * .56 - dx * .06);
      g.lineTo(x - dx * .46 - dy * .05, y - dy * .46 + dx * .05); g.lineTo(x, y);
      g.globalAlpha = .34 * fade; g.strokeStyle = '#5840ff'; g.lineWidth = 9; g.stroke();
      g.globalAlpha = fade; g.strokeStyle = z.color ?? '#42caff'; g.lineWidth = 5; g.stroke();
      g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.stroke();
      g.translate(x, y); g.rotate(z.t * 3); g.fillStyle = '#fffde1'; g.beginPath();
      for (let i = 0; i < 8; i++) {
        const radius = i % 2 ? 3 : 5 + z.t * 45;
        g.lineTo(radius * Math.cos(i * Math.PI / 4), radius * Math.sin(i * Math.PI / 4));
      }
      g.fill(); g.restore();
    }
    g.globalAlpha = 1;
    g.strokeStyle = '#121014';
    g.save(); g.strokeStyle='#ff927c'; g.lineWidth=1.6;
    for (const z of this.hazards) {
      if (z.cancelled || z.t <= 0 || z.t > .25 || z.kind === 'ring') continue;
      g.beginPath();
      if (z.kind==='rect') g.rect(z.x*C,z.y*C,z.w!*C,z.h!*C);
      else if (z.kind==='arc') { g.moveTo(z.x*C,z.y*C); g.arc(z.x*C,z.y*C,z.r*C,z.dir-z.half,z.dir+z.half); g.closePath(); }
      else g.arc(z.x*C,z.y*C,z.r*C,0,Math.PI*2);
      g.stroke();
    }
    g.restore();
    for (const f of this.fx) {
      g.globalAlpha = Math.min(1, f.t * 3); g.fillStyle = f.color;
      g.font = '900 15px Rubik, sans-serif';
      g.lineJoin = 'round';
      g.lineWidth = 3;
      g.save(); view.upright(g, f.x * C, f.y * C);
      let y = -32 - (0.8 - f.t) * C;
      if (f.slip) {
        const age = (f.text.length > 8 ? .95 : .68) - f.t;
        const ease = Math.max(0, 1 - age / .17);
        g.translate(f.slip * (5 - 11 * ease * ease), 0);
        y = -23 - age * 20;
      }
      g.textAlign = 'center'; g.strokeText(f.text, 0, y); g.fillText(f.text, 0, y); g.restore();
    }
    const heal = this.healNotice;
    if (heal && !h.dead) {
      g.save();
      view.upright(g, Math.max(38, Math.min(W - 38, hx * C)), hy * C);
      const y = view.y(hy * C) - view.y(0) < 96 ? 32 : -78 - 8 * (.88 - heal.left);
      g.globalAlpha = Math.min(1, heal.left * 4);
      g.font = '800 15px Rubik, sans-serif';
      g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 3;
      g.strokeStyle = '#10261c'; g.fillStyle = '#94ffac';
      g.strokeText(heal.label, 0, y); g.fillText(heal.label, 0, y);
      g.restore();
    }
    g.globalAlpha = 1;
    g.restore();
  }

  private traceShot(x: number, y: number, dir: number, rebounds: number, charge: number, echo = false) {
    let ux = Math.cos(dir), uy = Math.sin(dir);
    const reach = Math.hypot(COLS, ROWS);
    for (let i = 0; i <= rebounds; i++) {
      const wall = firstWall(x,y,ux*reach,uy*reach,this.pillars,SHOT_RADIUS);
      const length = reach*(wall?.t ?? 1);
      guide(this.ctx,x*CELL,y*CELL,Math.atan2(uy,ux),0,length*CELL,charge,echo ? '#e6afff' : i ? '#ffdfa0' : '#ff935d');
      if (!wall) break;
      x += ux*length; y += uy*length;
      if (wall.flipX) { ux = -ux; x += Math.sign(ux)*.001; }
      if (wall.flipY) { uy = -uy; y += Math.sign(uy)*.001; }
    }
  }

  private drawEnemy(e: Enemy, alpha: number, ts: number, view: BattleView, warnings: boolean) {
    const g = this.ctx, C = CELL, x = drawX(e, alpha) * C, y = drawY(e, alpha) * C, r = e.r * C;
    const halfHeight = r * 1.45;
    const feet = view.feetY(y, halfHeight);
    if (!warnings && e.impulse) {
      // След исчезает вместе с импульсом, без отдельных частиц.
      const fade = e.impulse.left / .14;
      const travel = (1 - fade * fade) * C;
      const px = x - e.impulse.dx * travel;
      const py = y + r * .85 - e.impulse.dy * travel;
      const spread = 8 - 5 * fade;
      const opacity = g.globalAlpha, fill = g.fillStyle;
      g.globalAlpha = opacity * fade * .62;
      g.fillStyle = '#ebd5ac';
      g.fillRect(px - spread, py - spread * .4, 3, 2);
      g.fillRect(px + spread, py - 2, 2, 2);
      g.fillRect(px - 1, py + 1, 4, 2);
      g.globalAlpha = opacity;
      g.fillStyle = fill;
    }
    if (warnings) {
    if (e.st === 'spawn') {
      const progress = 1 - Math.max(0, e.t) / (e.spawnTime ?? 1);
      arrival(g, x, y, r + 9, progress); return;
    }
    if (e.cast) {
      g.save(); g.strokeStyle = e.role === 'sculptor' ? '#ffbe63' : '#93f6d8'; g.lineWidth = 2.5; g.setLineDash([5,4]);
      if (e.role === 'sculptor') g.strokeRect((e.cast.x-.5)*C, (e.cast.y-.5)*C, C, C);
      else { g.beginPath(); g.moveTo(x,y); g.lineTo(x + e.cast.x*18*C, y + e.cast.y*18*C); g.stroke(); }
      g.restore(); return;
    }
    const m=e.maneuver;
    if(m?.kind==='pair' && (m.elapsed<.13 || (m.elapsed>.25 && m.elapsed<.40))) {
      g.save(); g.strokeStyle='#fff4ae'; g.lineWidth=3; g.beginPath(); g.ellipse(x,feet,r+5,(r+5)*.55,0,0,Math.PI*2); g.stroke(); g.restore();
    }
    if(m?.kind==='sprint' && m.wait>0) guide(g,x,y,m.angle,r,Math.hypot(m.dx,m.dy)*C,1-m.wait/.35,'#ffae6e');
    if(e.pendingTrick==='pulse' || (m?.kind==='pulse' && m.fired)) {
      const angle=m?.angle ?? Math.atan2(e.fy,e.fx);
      g.save(); g.strokeStyle='#89e5bb'; g.lineWidth=2; g.setLineDash([6,4]); g.beginPath();
      g.moveTo(x,y); g.lineTo(x+Math.cos(angle)*14*C,y+Math.sin(angle)*14*C); g.stroke();
      g.setLineDash([]); g.strokeStyle='#ff826e'; g.beginPath(); g.ellipse(x,feet,r+5,(r+5)*.55,0,0,Math.PI*2); g.stroke(); g.restore();
    }
    if(e.pendingTrick==='fan' || e.pendingTrick==='pulse') guide(g,x,y,Math.atan2(e.pendingTrick==='pulse'?e.ay:0,e.ax),r,Math.hypot(e.ax,e.pendingTrick==='pulse'?e.ay:0)*C,1-e.t/(e.windup||1),'#ffd489');
    // Предупреждения контактных атак и опасных зон.
    if (e.st === 'sig' && (e.type === 'watcher' || (e.type === 'bull' && e.dash !== -1))) {
      const len = e.type === 'bull' ? (e.dash === -2 ? 3 : 6) : e.dash;
      const wall = firstWall(e.x, e.y, e.fx * len, e.fy * len, this.pillars, e.r);
      const end = len * (wall?.t ?? 1) * C, radius = r + HERO_RADIUS * C;
      g.save(); g.translate(x, y); g.rotate(Math.atan2(e.fy, e.fx));
      g.fillStyle = (e.dash === -2 ? this.hatchV : this.hatch) ?? '#ff596955';
      g.strokeStyle = e.dash === -2 ? '#b27ad9' : '#ff5969';
      g.beginPath(); g.arc(0, 0, radius, Math.PI / 2, Math.PI * 1.5);
      g.arc(end, 0, radius, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); g.stroke();
      g.restore();
      guide(g,x,y,Math.atan2(e.fy,e.fx),r,end,1-e.t/(e.windup || 1),e.dash === -2 ? '#efa0ff' : '#ff7379');
      if (e.type === 'bull') { g.fillStyle = '#ffd2a0'; g.font = '700 11px Rubik'; g.textAlign = 'center'; g.fillText(e.dash === -2 ? 'ОБРАТНЫЙ РЫВОК' : 'РЫВОК', x, y - r - 9); }
    }
    if (e.st === 'sig' && e.type === 'bull' && e.dash === -1) {
      g.strokeStyle = '#6fbf73'; g.lineWidth = 2; g.setLineDash([6, 4]); g.beginPath();
      g.moveTo(x, y); g.lineTo(x + Math.cos(e.ax) * 14 * C, y + Math.sin(e.ax) * 14 * C); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#ff5969'; g.font = '700 12px Rubik'; g.textAlign = 'center'; g.fillText('ТОПОТ', x, y - r - 8);
    }
    if (e.st === 'sig' && (e.type === 'moth' || e.type === 'copper' || e.type === 'mother')) {
      const a = Math.atan2(e.fy, e.fx), charge = 1 - Math.max(0, e.t) / (e.windup ?? 1);
      const color = e.type === 'copper' ? '#ff9b62' : e.type === 'mother' ? '#f9ab82' : '#d1a0ed';
      if (e.type === 'copper') this.traceShot(e.x,e.y,a,this.rebounds(e),charge);
        else for (const offset of e.type === 'mother' ? [-.5,-.25,0,.25,.5] : [0]) {
        const dir = a + offset;
        const reach = 3.5;
        const wall = firstWall(e.x,e.y,Math.cos(dir)*reach,Math.sin(dir)*reach,this.pillars,SHOT_RADIUS);
        guide(g,x,y,dir,r,reach*C*(wall?.t ?? 1),charge,color);
      }
    }
    if (e.st === 'sig' && e.type === 'binder' && e.link) {
      g.strokeStyle = '#7cf3bb'; g.lineWidth = 3; g.setLineDash([5, 3]);
      for (const a of this.enemies) {
        if (a.hp <= 0 || !e.healTargets?.includes(a.id)) continue;
        g.beginPath();
        if (a === e) g.ellipse(x, feet, r + 4, (r + 4) * .55, 0, 0, Math.PI * 2);
        else { g.moveTo(x, y); g.lineTo(drawX(a, alpha) * C, drawY(a, alpha) * C); }
        g.stroke();
      }
      g.setLineDash([]);
    }
    return;
    }
    const spr = SPR[e.type];
    const col = { salt: '#d9e2e6', moth: '#8a6fb0', watcher: '#7a8a96', root: '#6b8a4e', binder: '#c9a46a', bull: '#a8573f', mother: '#d8cfa8', copper: '#c87a48', bell: '#b08a4a' }[e.type];
    g.fillStyle = col;
    drawBattleShadow(g, x, feet, r);
    g.save(); g.strokeStyle = isBoss(e.type) ? '#ffb055' : '#ff7785'; g.lineWidth = isBoss(e.type) ? 2 : 1.25;
    g.beginPath(); g.ellipse(x, feet, r+2, r*.58, 0, 0, Math.PI*2); g.stroke(); g.restore();
    // Кольца лежат у ног: спрайт закрывает дальнюю дугу, а преграды закрывают дальних врагов целиком.
    const ring = (radius: number, color: string, width: number, dash: number[] = [], start = 0, end = 2 * Math.PI) => {
      g.save(); g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash);
      g.beginPath(); g.ellipse(x, feet, radius, radius * .55, 0, start, end); g.stroke(); g.restore();
    };
    if (this.aimEnemy === e) ring(r + 5, this.aimReady ? '#f2b544' : '#ece6da', 1.5);
    if ((e.windowUntil ?? 0) > this.roomClock) ring(r + 7, '#ffdb84', 2);
    if (e.aura) {
      const epic = this.spec.route === 'epic';
      ring(r * 1.32, epic ? '#e7aaff' : '#ffc979', 2, epic ? [4, 3] : []);
    }
    if (this.heroicGuard(e)) ring(r * 1.38, '#ffd899', 2.5, [7, 3]);
    const frozen = (e.frostUntil ?? 0) > this.roomClock;
    if (frozen || (e.darkUntil ?? 0) > this.roomClock) ring(r + 3, frozen ? ELEMENTS.frostArrow.color : ELEMENTS.darkArrow.color, 1.5);
    if (e.elite) ring(r + 6, e.mod === 'echo' ? '#b27ad9' : '#7fb3d9', 2);
    if (e.shield > 0) ring(r + 9, '#7fb3d9', 3);
    if (e.type === 'watcher' && e.st !== 'stun') {
      const angle = Math.atan2(e.fy, e.fx);
      ring(r + 4, '#d9e2e6', 3, [], angle - .9, angle + .9);
    }
    if (e.st === 'sig' && (e.type === 'moth' || e.type === 'copper' || e.type === 'mother')) {
      const charge = 1 - Math.max(0, e.t) / (e.windup ?? 1);
      const color = e.type === 'copper' ? '#ff9b62' : e.type === 'mother' ? '#f9ab82' : '#d1a0ed';
      if (charge > 0) ring(r + 6, color, 1 + charge * 1.5, [], -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
    }
    if (ok(spr)) {
      const sc = (e.type === 'moth' && e.st === 'sig' ? 1.3 : 1) * (e.st === 'sig' ? 1.08 : 1);
      const sz = halfHeight * 2 * sc * (1 + Math.sin(ts / 220 + e.id) * 0.04);
      if (e.st === 'sig') { g.fillStyle = 'rgba(217,84,63,0.25)'; g.beginPath(); g.arc(x, y, r + 5, 0, Math.PI * 2); g.fill(); }
      g.save(); view.upright(g, x, feet);
      if (e.role) {
        g.save();
        const color = { ink: '#d894ff', sculptor: '#8ceaff', chime: '#ffd27a' }[e.role];
        g.fillStyle = '#151420'; g.strokeStyle = color; g.lineWidth = 2;
        g.beginPath(); g.arc(0,-sz+3,8,0,Math.PI*2); g.fill(); g.stroke();
        g.fillStyle = color; g.font = 'bold 12px sans-serif'; g.textAlign = 'center';
        g.fillText({ ink: '●', sculptor: '◆', chime: 'Ψ' }[e.role],0,-sz+7); g.restore();
      }
      if (e.type==='bell' && (e.windowUntil ?? 0) > this.roomClock) { g.rotate(-.16); g.scale(1.05,.84); }
      if(e.maneuver?.kind==='sprint' && e.maneuver.wait>0) g.scale(1.08,.78);
      drawBattleSprite(g, spr, 0, -2, sz, e.fx < 0);
      g.restore();
      if ((e.flash ?? 0) > 0) { g.globalAlpha = 0.55; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
    } else if (e.type === 'moth') {
      const open = e.st === 'sig' ? 1.6 : 1;
      g.beginPath(); g.ellipse(x - r * 0.7 * open, y, r * 0.8 * open, r * 0.5, -0.4, 0, Math.PI * 2);
      g.ellipse(x + r * 0.7 * open, y, r * 0.8 * open, r * 0.5, 0.4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2b1d3a'; g.beginPath(); g.arc(x, y, r * 0.45, 0, Math.PI * 2); g.fill();
    } else if (e.type === 'root') {
      g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill();
    } else if (e.type === 'salt') {
      g.fillRect(x - r, y - r, r * 2, r * 2);
      if (e.st === 'sig') { g.fillStyle = '#ff5969'; g.fillRect(x - 2, y - r - 10, 4, 8); }
    } else {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      if (e.type === 'bull') { g.fillStyle = '#ece6da'; g.beginPath(); g.moveTo(x - r, y - r * 0.5); g.lineTo(x - r * 1.4, y - r * 1.2); g.lineTo(x - r * 0.6, y - r * 0.8); g.moveTo(x + r, y - r * 0.5); g.lineTo(x + r * 1.4, y - r * 1.2); g.lineTo(x + r * 0.6, y - r * 0.8); g.fill(); }
    }
    if (e.st === 'stun') { g.save(); view.upright(g, x, y); g.fillStyle = '#f2b544'; g.font = '700 11px Rubik'; g.textAlign = 'center'; g.fillText('★', 0, -r * 3 - 6); g.restore(); }
    if (!isBoss(e.type)) {
      g.save(); view.upright(g, x, y);
      const top = -r * 3 - (e.type === 'moth' ? 10 : 5);
      g.fillStyle = '#121014'; g.fillRect(-15, top - 1, 30, 6);
      g.fillStyle = '#ff444f'; g.fillRect(-14, top, 28 * Math.max(0, e.hp / e.max), 4);
      g.restore();
    }

  }

  getStick() { return this.stick; }
}

// Уклонение противников растёт медленнее точности игрока.
export function missRate(accuracy: number, floor: number, boss: boolean, elite: boolean) {
  const depth = Math.min(1, Math.max(0, floor - 1) / 98);
  return Math.max(0, Math.min(.22, 1 - accuracy + depth * .03 + (boss ? .02 : elite ? .01 : 0)));
}
export function evadeRate(dodge: number, floor: number, boss: boolean) {
  return dodgeValue(dodge - Math.min(.01, Math.max(0, floor - 1) * .0001) - (boss ? .005 : 0));
}

// ——— Генерация маршрута ———
const TEMPLATES: Rect[][] = [
  [{ x: 5, y: 7, w: 2, h: 2 }],
  [{ x: 3, y: 6, w: 1.5, h: 1.5 }, { x: 7.5, y: 9, w: 1.5, h: 1.5 }],
  [{ x: 2, y: 8, w: 2, h: 1 }, { x: 8, y: 8, w: 2, h: 1 }, { x: 5.25, y: 5, w: 1.5, h: 1.5 }],
  [{ x: 4, y: 6, w: 1, h: 3 }, { x: 7, y: 9, w: 1, h: 3 }],
  [{ x: 1.5, y: 6, w: 2.5, h: 1 }, { x: 8, y: 6, w: 2.5, h: 1 }, { x: 5, y: 10, w: 2, h: 1 }],
  [{ x: 2, y: 9, w: 1.25, h: 2 }, { x: 5.25, y: 6, w: 1.5, h: 1.5 }, { x: 8.75, y: 9, w: 1.25, h: 2 }],
];
const BULL_PILLARS: Rect[] = [{ x: 2.5, y: 6, w: 1.2, h: 1.2 }, { x: 8.3, y: 6, w: 1.2, h: 1.2 }, { x: 2.5, y: 10.5, w: 1.2, h: 1.2 }, { x: 8.3, y: 10.5, w: 1.2, h: 1.2 }];

export const NODE_KINDS = ['fight', 'fight', 'elite', 'fight', 'fight', 'rest', 'fight', 'fight', 'boss'] as const;

const BOSS_ROOM: Record<Biome, () => { boss: EType; pillars: Rect[] }> = {
  salt: () => ({ boss: 'bull', pillars: BULL_PILLARS.map((p) => ({ ...p })) }),
  archive: () => ({ boss: 'mother', pillars: [{ x: 0.8, y: 12.5, w: 1.2, h: 1.2 }, { x: 10, y: 12.5, w: 1.2, h: 1.2 }] }),
  bronze: () => ({ boss: 'bell', pillars: [{ x: 1.2, y: 9, w: 1, h: 1 }, { x: 9.8, y: 9, w: 1, h: 1 }] }),
};
const ELITE_PAIR: Record<Biome, EType[]> = { salt: ['salt', 'watcher'], archive: ['root', 'moth'], bronze: ['copper', 'watcher'] };
const POOLS: Record<Biome, EType[][]> = {
  salt: [['salt'], ['salt', 'moth'], [], ['salt', 'moth', 'watcher'], ['moth', 'root', 'salt'], [], ['watcher', 'root', 'moth'], ['salt', 'moth', 'watcher', 'root']],
  archive: [['moth', 'root'], ['root', 'binder', 'moth'], [], ['moth', 'watcher', 'binder'], ['root', 'moth', 'binder'], [], ['watcher', 'root', 'binder', 'moth'], ['salt', 'moth', 'root', 'binder']],
  bronze: [['copper', 'salt'], ['copper', 'moth', 'watcher'], [], ['copper', 'root', 'watcher'], ['copper', 'binder', 'moth'], [], ['watcher', 'copper', 'root', 'binder'], ['copper', 'moth', 'salt', 'root']],
};

// Один порядок на попытку; старые походы не получают новые волны задним числом.
export const resonanceText = {attack:'атака +18%',defense:'входящий урон −18%',utility:'стрельба +20%'};

// Состав встречи определяется до розыгрыша добычи. Сохранённый бой сохраняет число целей.
export function journeyRoom(base: RoomSpec, attempt?: number, trial?: string, savedCount?: number): RoomSpec {
  const room = encounter(base, attempt, trial);
  if (room.kind !== 'fight' || room.node === 4 || room.scenario === 'trial' ||
      room.route === 'siege' || room.route === 'ricochet') return room;
  const target = savedCount ?? roomPopulation(room.horizon, room.route);
  const waves = room.waves.map(wave => wave.slice());
  if (savedCount === undefined && room.reinforcement && !room.scenario) {
    // У старой засады две тройки и иногда четвёртый противник в первой волне.
    while (waves.flat().length > target) {
      const largest = waves.reduce((a,b) => a.length > b.length ? a : b);
      largest.pop();
    }
  }
  let count = waves.reduce((sum, wave) => sum + wave.length, 0);
  const pool: EType[] = ['salt', 'moth', 'watcher', 'salt', 'root', 'copper'];
  // Распределяем подкрепления по существующим волнам без лимита активных целей.
  while (count < target) {
    const wave = waves.reduce((a, b) => a.length < b.length ? a : b);
    wave.push({ type: pool[(room.horizon + room.node + count) % pool.length] });
    count++;
  }
  return { ...room, waves };
}

function encounter(base: RoomSpec, attempt?: number, trial?: string): RoomSpec {
  const {node, horizon} = base;
  if (!attempt || horizon < 2 || base.kind !== 'fight') return base;
  if (node === 8 && trial) return { ...base, name:'Испытание резонанса', scenario:'trial', staged:true, pillars:[],
    waves:[[{type:'watcher',mod:'sealed',x:6,y:6},{type:'moth',x:6,y:3},{type:'root',mod:'echo',x:2,y:4}]] };
  if (node === 4) {
    if (attempt % 3 === 2) return {...base,scenario:'duel',name:'Дуэль · Корневик',waves:[[{type:'root',mod:'sealed',x:6,y:5}]]};
    if (attempt % 3 === 0) return {...base,scenario:'duel',name:'Дуэль · Медник',waves:[[{type:'copper',mod:'echo',x:6,y:5}]]};
    return {...base, scenario:'duel', name:base.name ?? 'Дуэль'};
  }
  const index = [1,2,5,7].indexOf(node);
  if (index < 0) return base;
  const offset = (attempt - 1 + horizon) % 4;
  const scenario = (['intercept','shatter','vein','siege'] as const)[(index+offset)%4];
  const room = {...base, scenario, staged:true, pillars:[] as Rect[]};
  switch (scenario) {
    case 'intercept': return {...room,name:'Перехват',waves:[[{type:'binder',x:2,y:6},{type:'watcher',x:10,y:6}],[{type:'salt'},{type:'moth'}]]};
    case 'shatter': return {...room,name:'Хрупкая опора',waves:[[{type:'watcher',x:6,y:5},{type:'root',role:'sculptor',x:3,y:4}],[{type:'moth'},{type:'watcher'}]]};
    case 'vein': return {...room,name:'Жила · +15 монет',pillars:[{x:3,y:8,w:1.5,h:1}],waves:[[{type:'root',x:9,y:5},{type:'salt',x:5,y:4}],[{type:'copper'},{type:'salt'},{type:'moth'}]]};
    case 'siege': return {...room,name:'Осада',pillars:[{x:5,y:8,w:2,h:1}],waves:[[{type:'moth',x:2,y:4},{type:'copper',x:10,y:4}],[{type:'root'},{type:'watcher'}]]};
  }
}

export function makeRoom(node: number, horizon: number, route: RunRoute = 'standard', runSeed = 0, legacyJunction = false, previousChallenge = false, legacyCombat = false, planOverride?: 'classic'|'alternate'): RoomSpec {
  const kind = NODE_KINDS[node - 1]; const biome = biomeOf(horizon);
  const seed = (runSeed + horizon * 997 + node * 131) >>> 0;
  const random = rng(seed);
  const flip = random() < 0.5;
  const arrange = (ps: Rect[]) => ps.map((p) => ({ ...p, x: flip ? COLS - p.x - p.w : p.x }));
  const meta = { node, horizon, route, seed };
  if (kind === 'boss') {
    const b = BOSS_ROOM[biome]();
    // На поздних этажах чередуем глубину опор, не меняя ширину проходов.
    if (horizon >= 13) b.pillars.forEach((pillar, i) => {
      pillar.y += ((horizon + i) % 3 - 1) * .65;
    });
    const plan = horizon > 1 && !legacyCombat ? planOverride ?? (random() < .5 ? 'alternate' : 'classic') : 'classic';
    if (b.boss === 'bull' && plan === 'alternate') b.pillars.forEach((pillar,i)=>{ pillar.cracked = i%2 === Number(flip); });
    const name = plan === 'alternate' ? { bull:'Хрупкие опоры', mother:'Лист-ловушка', bell:'Смена полос' }[b.boss as 'bull'|'mother'|'bell'] : undefined;
    return { ...meta, kind, plan, name, waves: [[{ type: b.boss }]], pillars: b.pillars };
  }
  if (kind === 'rest') {
    const pair = ELITE_PAIR[biome];
    if (legacyJunction) return { ...meta, kind: 'elite', name: 'Испытание элиты', waves: [[{ type: pair[0], mod: 'sealed' }], [{ type: pair[1], mod: 'echo' }]], pillars: arrange(TEMPLATES[2]) };
    const w = (type: EType, x: number, y: number, mod?: 'echo' | 'sealed') => ({ type, x: flip ? COLS - x : x, y, mod });
    if (previousChallenge) return { ...meta, kind: 'elite', challenge: true, name: 'Элитное испытание', pillars: arrange(TEMPLATES[2]), waves: [
      [w(pair[0], 3.1, 4.4, 'sealed'), w(biome === 'archive' ? 'binder' : biome === 'salt' ? 'moth' : 'salt', 8.8, 5.5)],
      [w(pair[1], 8.8, 4.3, 'echo'), w('watcher', 3.1, 5.2), w(biome === 'archive' ? 'salt' : 'moth', 6, 2.6)],
    ] };
    const lead = { salt: 'watcher', archive: 'root', bronze: 'copper' } as const;
    const support = { salt: 'moth', archive: 'binder', bronze: 'salt' } as const;
    return { ...meta, kind: 'elite', challenge: true, challengeVersion: 2, name: 'Элитное испытание', pillars: arrange(TEMPLATES[1]), waves: [
      [w(lead[biome], 3, 4.5, 'sealed'), w(support[biome], 8.8, 4.5)],
      [w(biome === 'salt' ? 'moth' : 'watcher', 9.6, 6.2, 'echo'), w('root', 2.2, 6.4), w(biome === 'bronze' ? 'moth' : 'salt', 6, 3)],
    ] };
  }
  if (kind === 'elite') {
    const mods: ('echo' | 'sealed')[] = random() < 0.5 ? ['echo', 'sealed'] : ['sealed', 'echo'];
    const pair = ELITE_PAIR[biome];
    return { ...meta, kind, waves: [[{ type: pair[0], mod: mods[0] }], [{ type: pair[1], mod: mods[1] }]], pillars: arrange(TEMPLATES[1]) };
  }
  const narrow: Rect[] = [{ x: 0.8, y: 7, w: 3.4, h: 1.1 }, { x: 7.8, y: 9.5, w: 3.4, h: 1.1 }];
  if (!legacyCombat && [2, 4, 5, 8].includes(node) && route !== 'siege' && route !== 'ricochet') {
    const role: Specialty = biome === 'salt' ? 'sculptor' : biome === 'archive' ? 'ink' : 'chime';
    const type: EType = biome === 'salt' ? 'root' : biome === 'archive' ? 'salt' : 'copper';
    const variant = horizon < 13 ? 0 : (horizon + node + Math.floor(horizon / 12)) % 3;
    const partner: EType = variant === 1 && node !== 4
      ? (biome === 'salt' ? 'moth' : biome === 'archive' ? 'watcher' : 'salt')
      : biome === 'salt' ? 'watcher' : biome === 'archive' ? 'moth' : 'root';
    const special = { type, role, x: flip ? 8 : 4, y: 5 };
    const ally = { type: partner, x: flip ? 4 : 8, y: 4 };
    const scout = { type: 'salt' as const, x: 6, y: 3 };
    const name = { sculptor: 'Соляной ваятель', ink: 'Клякса', chime: 'Камертон' }[role];
    const cover = variant === 2 && node !== 4
      ? [{x:2.3,y:8,w:1.5,h:1.1},{x:8.2,y:10,w:1.5,h:1.1}]
      : node === 5 ? narrow : [];
    const room = { ...meta, kind: 'fight' as const, staged: true, pillars: arrange(cover) };
    if (node === 4) return { ...room, name: `Дуэль · ${name}`, waves: [[{ ...special, mod: 'sealed' }]] };
    if (node === 8) return { ...room, name: `Дозор · ${name}`, waves: [[special, ally, scout]] };
    const waves = route === 'epic' ? [[special], [ally], [special, ally]]
      : route === 'heroic' ? [[ally, scout], [{ ...special, mod: 'sealed' as const }, ally]]
      : [[special, scout], [ally, scout]];
    return { ...room, name: `Арена · ${name}`, waves };
  }
  if (!legacyCombat && horizon > 1) {
    const crossfire = route === 'ricochet' || biome === 'bronze';
    const support: EType = route === 'siege' || biome === 'archive' ? 'binder' : crossfire ? 'copper' : 'moth';
    const flank: EType = biome === 'salt' ? 'salt' : biome === 'archive' ? 'moth' : 'copper';
    const lead: EType = node % 2 ? 'watcher' : 'root';
    const reinforcement = [2, 5, 7].includes(node);
    const crowded = horizon >= 5 && [4, 7, 8].includes(node);
    const w = (type: EType, x: number, y: number) => ({ type, x: flip ? COLS - x : x, y });
    const opening = [w(lead, 3, 5.3), w(support, 8.9, 3.4), w(flank, 9.7, 5.8)];
    if (crowded) opening.push(w('salt', 6, 2.4));
    return { ...meta, kind: 'fight', reinforcement, name: support === 'binder' ? 'Осада переплётчика' : crossfire ? 'Перекрёстный огонь' : 'Засада у опор',
      waves: [opening, [w(lead === 'watcher' ? 'root' : 'watcher', 2.3, 8.9), w(node % 2 ? flank : 'moth', 9.4, 8.1), w('salt', 5.8, 4.4)]],
      pillars: arrange(narrow) };
  }
  if ([2, 5, 7].includes(node) && (route === 'ricochet' || route === 'siege' || (node === 5 && horizon > 1))) {
    const siege = route === 'siege' || (route === 'standard' && biome === 'archive');
    const waves: EType[][] = siege ? [['watcher', 'binder', 'moth'], ['root', 'salt']]
      : route === 'ricochet' || biome === 'bronze' ? [['moth', 'copper', 'salt'], ['copper', 'moth']]
      : [['watcher', 'moth', 'salt'], ['root', 'moth']];
    return { ...meta, kind: 'fight', name: siege ? 'Осада' : waves[0][1] === 'copper' ? 'Перекрёстный огонь' : 'Засада у опор',
      waves: waves.map((wave) => wave.map((type, i) => ({ type, x: flip ? 10 - i * 4 : 2 + i * 4, y: i === 1 ? 3.5 : 5.4 }))),
      pillars: arrange(narrow) };
  }
  const pool = POOLS[biome][node - 1];
  const all: EType[] = Array.from({ length: 5 }, (_, i) => pool[i % pool.length]);
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const tpl = node === 1 && horizon === 1 ? [] : node === 2 ? TEMPLATES[0] : TEMPLATES[(node + horizon) % TEMPLATES.length];
  return { ...meta, kind: 'fight', waves: [all.slice(0, 3).map((type) => ({ type })), all.slice(3).map((type) => ({ type }))], pillars: arrange(tpl) };
}
