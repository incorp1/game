import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = mkdtempSync(join(tmpdir(), 'kpm-heroes-'));
const root = fileURLToPath(new URL('..', import.meta.url));
let details, gearScore, shopModule, expedition, game, roster, relicModule, weapons, combatBalance, Engine, journeyRoom, makeRoom, milestones, collectNotices, availableUpgradeCounts, perkOptions, missRate, evadeRate, PERKS, ENEMY_BASE_HP, runUpgradeBonuses, RUN_UPGRADES;
try {
  const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', 'src/game/model.ts', 'src/game/gear-score.ts', 'src/game/score-details.ts', 'src/game/engine.ts', 'src/game/notices.ts', '--target', 'ES2022', '--module', 'commonjs', '--skipLibCheck', '--outDir', out], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  details = (await import(join(out,'score-details.js'))).default;
  gearScore = (await import(join(out, 'gear-score.js'))).default.gearScore;
  expedition = (await import(join(out, 'expedition.js'))).default;
  game = (await import(join(out, 'model.js'))).default;
  weapons = (await import(join(out, 'weapons.js'))).default;
  ({ combatBalance } = (await import(join(out, 'difficulty.js'))).default);
  roster = (await import(join(out, 'heroes.js'))).default;
  shopModule = (await import(join(out, "relic-chest.js"))).default;
  relicModule = (await import(join(out, 'relics.js'))).default;
  ({ Engine, journeyRoom, makeRoom, perkOptions, missRate, evadeRate, PERKS, ENEMY_BASE_HP } = (await import(join(out, 'engine.js'))).default);
  ({ runUpgradeBonuses, RUN_UPGRADES } = (await import(join(out, 'run-upgrades.js'))).default);
  ({ milestones, collectNotices, availableUpgradeCounts } = (await import(join(out, 'notices.js'))).default);
} finally { rmSync(out, { recursive: true, force: true }); }
const { newProfile, importProfile, rollRoom, commitRoom, emptyReward, mergeReward } = game;

test('Кольцо: дробное лечение, общий индикатор, амулет и запрет лечения', () => {
  const hero = {hp: 50, max: 100};
  const gearRanks = {vilebat_ring: 3};
  const eng = Object.assign(Object.create(Engine.prototype), { hero, stats: {gearRanks, named: []}, perks: new Set(), enemies: [], kills: 0, enemyArmor: () => 1, addFx() {}, killFx() {}, spawnDrops() {} });
  const kill = () => {
    const mob = {type:'moth', hp:1, max:1};
    eng.enemies.push(mob); eng.damageEnemy(mob, 1); eng.damageEnemy(mob, 1);
  };
  kill(); kill();
  assert.ok(Math.abs(hero.hp - 51.4) < 1e-8); assert.equal(eng.healNotice.label, '+1,4');
  eng.healNotice = undefined; hero.hp = 99.8; kill(); kill();
  assert.equal(hero.hp, 100); assert.equal(eng.healNotice.label, '+0,2');
  eng.healNotice = undefined; hero.hp = 10; eng.spec = {bargain:'silence'}; kill();
  assert.equal(hero.hp,10); assert.equal(eng.healNotice, undefined);
  eng.spec = {}; gearRanks.bloodthirsty_locket = 8; eng.stats.named = ['killHeal']; eng.ability = {onKill:()=>.01}; kill();
  assert.ok(Math.abs(hero.hp - 18.04) < 1e-8);
  hero.hp = 0; kill(); assert.equal(hero.hp,0);
});

test('Босс: порог кольца по редкости, периодический урон и отсутствие повторного лечения', () => {
  for (const [q, gain] of [[2,0],[3,7],[10,10],[15,13.3]]) {
    const boss = {type:'bull',hp:100,max:100};
    const eng = Object.assign(Object.create(Engine.prototype), {hero:{hp:30,max:100},stats:{gearRanks:{vilebat_ring:q},named:[]},enemies:[boss],perks:new Set(),kills:0,enemyArmor:()=>1,addFx(){},killFx(){},spawnDrops(){}});
    eng.damageEnemy(boss,49); assert.equal(eng.hero.hp,30);
    if (q === 3) eng.damageEnemyQuiet(boss,1); else eng.damageEnemy(boss,2);
    assert.equal(eng.hero.hp,30+gain);
    boss.hp=65; eng.damageEnemy(boss,65); assert.equal(eng.hero.hp,30+gain);
  }
});

test('Спрайт Атрея следует за надетым оружием, а другие герои сохраняют свой образ', () => {
  const p = newProfile();
  const sprite = () => roster.heroBattleSprite(p.activeHero, game.heroStats(p).weapon);
  assert.equal(sprite(), './assets/spr/iso-hero-atreus.webp');
  const weapon = p.items.find(({ id }) => id === p.equip.weapon);
  for (const base of Object.keys(weapons.WEAPONS).filter((id) => id !== 'bow')) {
    weapon.base = base;
    assert.equal(sprite(), `./assets/spr/iso-hero-atreus-${base}.webp`);
  }
  p.equip.weapon = null;
  assert.equal(sprite(), './assets/spr/iso-hero-atreus.webp');
  assert.equal(roster.heroBattleSprite('atreus', 'unknown'), './assets/spr/iso-hero-atreus.webp');
  assert.equal(roster.heroBattleSprite('gugu', 's-0-0'), './assets/spr/iso-hero-gugu.webp');
});

test('Опыт останавливается на 52 до повышения с уровня 3 на 4', () => {
  const p = newProfile();
  const base = p.items.find(({ id }) => id === p.equip.weapon).base;
  p.gearProgress = { [base]: { level: 3, xp: 51 } };
  game.bindRng(p);
  const clear = () => {
    const boss = rollRoom(p, 'boss', 1, 9, 'salt');
    p.run = { h: 1, node: 9, route: 'standard', roll: boss, total: emptyReward(), gearBases: [base] };
    assert.ok(game.finishFloor(p, boss, 1, p.activeHero, 1));
  };
  clear();
  assert.deepEqual(game.gearProgress(p, base), { level: 3, xp: 52 });
  clear();
  assert.equal(game.gearProgress(p, base).xp, 52);
  p.gearProgress[base].xp = 100;
  assert.deepEqual(game.gearProgress(restore(p), base), { level: 3, xp: 52 });
  p.coins = game.GEAR_UPGRADES[3].coins;
  assert.equal(game.upgradeGear(p, base), null);
  assert.deepEqual(game.gearProgress(p, base), { level: 4, xp: 52 });
  clear();
  assert.equal(game.gearProgress(p, base).xp, 56);
});

test('Счётчики показывают только доступные карточки, по одной на героя или реликвию', () => {
  const p = newProfile();
  p.coins = 0;
  assert.deepEqual(availableUpgradeCounts(p), { hero: 0, relic: 0 });
  p.coins = roster.heroLevelPrice(1);
  assert.equal(availableUpgradeCounts(p).hero, 0, 'Доступный уровень не включает индикатор');
  assert.equal(roster.levelUpHero(p, 'atreus'), null);
  assert.equal(availableUpgradeCounts(p).hero, 0);
  const relic = relicModule.RELICS[0];
  const shards = relicModule.RELIC_RARITIES[relic.tier].unlock;
  p.relics = { [relic.id]: { level: -1, stars: 0, shards } };
  assert.equal(availableUpgradeCounts(p).relic, 1);
  assert.equal(relicModule.upgradeRelic(p, relic.id), null);
  assert.equal(availableUpgradeCounts(p).relic, 0);
  p.relics[relic.id].shards = 999;
  p.coins = 10000;
  assert.equal(availableUpgradeCounts(p).relic, 1);
});

test('Проекция боя сохраняет направление джойстика и помещает комнату в холст', async () => {
  const view = await import('../src/game/battle-view.ts');
  for (const height of [480, 540, 660]) {
    const camera = view.battleView(360, height);
    for (const halfHeight of [18, .36*30*1.45, .85*30*1.45]) {
      const feet = camera.feetY(180, halfHeight);
      assert.ok(Math.abs(camera.y(feet) - camera.y(180) - halfHeight) < 1e-6);
    }
    for (const x of [0, 360]) assert.ok(camera.x(x) >= 12 && camera.x(x) <= 348);
    assert.equal(camera.y(0), 23);
    assert.equal(camera.y(height), height - 11);
    let matrix;
    camera.ground({ transform: (...args) => { matrix = args; } });
    assert.equal(matrix[1], 0, 'горизонтальные линии не наклонены');
    assert.equal(matrix[2], 0, 'вертикальные линии не наклонены');
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, -1], [2, -1]]) {
      const world = view.screenToBattle(dx, dy, height);
      const x = camera.x(world.x) - camera.x(0);
      const y = camera.y(world.y) - camera.y(0);
      assert.ok(Math.abs(x * dy - y * dx) < 1e-9);
      assert.ok(x * dx + y * dy > 0);
    }
  }
});

test('Карточка героев показывает реальные пределы прокачки и эффекты специализаций', () => {
  const p = newProfile();
  const before = JSON.stringify(p);
  for (const id of roster.HERO_IDS) {
    const start = roster.heroBase(roster.heroBuild(p, id));
    const build = roster.maxHeroBuild(id);
    const max = roster.heroBase(build);
    assert.equal(build.level, roster.HERO_MAX_LEVEL);
    assert.equal(build.rank, roster.MAX_HERO_RANK);
    assert.equal(build.sun, roster.ascensionRecipe(p, id, 'sun').max);
    assert.equal(build.courage, roster.ascensionRecipe(p, id, 'courage').max);
    assert.ok(max.damage > start.damage && max.hp > start.hp && max.armor > start.armor);
    assert.equal(max.rate, start.rate);
    assert.equal(max.move, start.move);
  }
  assert.equal(JSON.stringify(p), before);
  assert.match(roster.heroSpecEffect(roster.STARTER, 'tempo'), /3-й залп/);
  const tempo = new roster.HeroAbility({ ...roster.STARTER, rank: roster.SPEC_RANK, spec: 'tempo' });
  assert.deepEqual([tempo.volley(), tempo.volley(), tempo.volley()], [0, 0, 41]);
  assert.match(roster.heroSpecEffect(roster.heroBuild(p, 'urasil'), 'power'), /Атака/);
});

test('Сундук экипировки: оплата, граничные шансы, камни и гарантия', () => {
  const p = newProfile();
  assert.ok('error' in game.openEquipmentChest(p));
  const initialItems = p.items.length;
  p.coins = 1350;
  const first = game.openEquipmentChest(p, () => 0);
  assert.equal(first.item.base, 's-0-0');
  assert.equal(first.item.q, 3);
  assert.equal(first.stones, 3);
  assert.equal(p.specialStones, 3);
  const ordinary = game.openEquipmentChest(p, () => .9999);
  assert.equal(ordinary.item.q, 3);
  assert.doesNotMatch(ordinary.item.base, /^s-/);
  assert.equal(p.equipmentMisses, 1);
  p.equipmentMisses = 59;
  assert.match(game.openEquipmentChest(p, () => .9999).item.base, /^s-/);
  assert.equal(p.coins, 0);
  assert.equal(p.equipmentMisses, 0);
  assert.equal(p.items.length, initialItems + 3);
});

test('Кузница SS не расходует надетые вещи, повторяющийся ID или материалы при отказе', () => {
  const p = newProfile();
  const item = (id, base, q = 8) => ({ id, base, q, props: [] });
  p.items = [item('a', 's-0-0'), item('b', 's-1-0'), item('c', 's-1-1')];
  p.forgeEssence = 2500;
  p.equip.weapon = 'b';
  assert.ok(game.forgeDivineGear(p, 'ss-weapon', ['a', 'b']));
  assert.ok(game.forgeDivineGear(p, 'ss-weapon', ['a', 'a']));
  assert.equal(p.forgeEssence, 2500);
  p.equip.weapon = null;
  assert.equal(game.forgeDivineGear(p, 'ss-weapon', ['a', 'b']), null);
  const result = p.items.find((entry) => entry.base === 'ss-weapon');
  assert.equal(result.q, 8);
  assert.equal(p.items.length, 2);
  assert.equal(p.forgeEssence, 0);
  p.equip.weapon = result.id;
  assert.equal(game.heroStats(p).weapon, 'ss-weapon');
  assert.ok(game.heroStats(p).dmg > 90);
  assert.equal(game.fuseAllItems(p), 0);
});

test('Карточка оружия: порядок редкостей, эффекты одной ступени и Хаос', () => {
  const item = { base: 'crossbow', q: 3 };
  const rows = game.itemRarityChecklist(item);
  assert.deepEqual(rows.map(({ q }) => q), [...weapons.WEAPON_TIERS]);
  assert.deepEqual(rows.slice(3, 6).map(({ q, status }) => [game.Q_NAMES[q], status]), [
    ['Эпическое', 'current'], ['Идеальное эпическое', 'next'], ['Легендарное', 'locked'],
  ]);
  assert.deepEqual(rows[2].effects, ['Заряженная стрела пробивает цель.']);
  assert.ok(!rows[3].effects.some(x => /Случайный условный/.test(x)));
  assert.match(rows.at(-1).effects[0], /Шанс крита растёт с расстоянием/);
  const max = game.itemRarityChecklist({ ...item, q: 15 });
  assert.equal(max.at(-1).status, 'current');
  assert.ok(max.slice(0, -1).every(({ status }) => status === 'open'));
  const legacy = game.itemRarityChecklist({ ...item, q: 5 });
  assert.equal(legacy.find(({ status }) => status === 'current').q, 5);
  assert.equal(legacy.find(({ status }) => status === 'next').q, 7);
});

test('Старый лечебный эффект удаляется без подмены и потери предмета', () => {
  const p = newProfile();
  Object.assign(p.items[0], { q: 3, cond: true, epic: 'regen' });
  const restored = importProfile(JSON.stringify(p));
  assert.equal(restored.items[0].id, p.items[0].id);
  assert.equal(restored.items[0].epic, undefined);
  assert.ok(!restored.items[0].cond && !restored.items[0].epic);
});

test('У кольца сокола ускорение не масштабируется вместе с базовым уроном', () => {
  const p = newProfile();
  p.items.push({id:'falcon',base:'falcon_ring',q:13,props:[]});
  p.equip.ring = 'falcon';
  const stats = game.heroStats(p);
  assert.equal(stats.gear.rate, .08);
  assert.ok(Math.abs(stats.gear.air - .15) < 1e-8);
});

test('Карточка брони и старого именного трофея показывает правильную лестницу', () => {
  const armor = game.itemRarityChecklist({ base: 'golden_chestplate', q: 2 });
  assert.deepEqual(armor.map(({ q }) => q), weapons.WEAPON_TIERS);
  assert.deepEqual(armor[1].effects, []);
  assert.equal(armor[3].status, 'next');
  assert.ok(armor[3].effects.some((text) => text.includes('поджигает')));
  assert.ok(armor.find(({ q }) => q === 11).effects.some((text) => text.includes('здоровья')));
  const trophy = game.itemRarityChecklist({ base: 'bow', named: 'Глухая медь', q: 4 });
  assert.deepEqual(trophy.map(({ q }) => q), [0, 1, 2, 3, 4, 5]);
  assert.match(trophy[4].effects[0], /перебежка/);
  assert.equal(trophy[5].status, 'next');
  assert.match(trophy[5].effects[0], /Вторая надпись «Обратный звон»/);
});

test('Реликвии: выпадение без цели поиска, редкость и целые находки', () => {
  const { RELICS, RELIC_BY_ID, rollRelicDrop } = relicModule;
  assert.equal(RELICS.length, 110);
  assert.deepEqual([0, 1, 2, 3].map((tier) => RELICS.filter((r) => r.tier === tier).length), [23, 45, 37, 5]);
  const p = { maxHorizon: 40, coins: 0, relicFocus: RELICS[0].id };
  const sequence = (...rolls) => () => rolls.shift();
  assert.equal(rollRelicDrop(p, 2, 'boss', 1, 0, () => 0), undefined);
  assert.deepEqual(rollRelicDrop(p, 3, 'boss', 1, 0, sequence(0, .5, .99)), { id: RELICS[11].id, amount: 4 });
  assert.equal(rollRelicDrop(p, 12, 'fight', 10, 0, () => .08), undefined);
  assert.equal(RELIC_BY_ID.get(rollRelicDrop(p, 25, 'elite', 1, 2, () => 0).id).tier, 1);
  assert.equal(rollRelicDrop(p, 13, 'boss', 1, 0, () => 0).amount, 30);
  assert.equal(rollRelicDrop(p, 25, 'boss', 1, 2, () => 0).amount, 60);
});

test('Реликвии: сборка, личные осколки, монеты, звёзды и сохранения', () => {
  const { RELICS, relicCost, relicProgress, upgradeRelic, grantRelicDrop, relicBonuses, relicLevelCap, RESONANCES, resonanceProgress } = relicModule;
  const p = newProfile(); p.coins = 1000;
  const r = RELICS[0];
  assert.match(upgradeRelic(p, r.id), /осколков/);
  assert.deepEqual(relicBonuses(p), {});
  grantRelicDrop(p, { id: r.id, amount: 30 });
  assert.equal(upgradeRelic(p, r.id), null);
  assert.equal(relicLevelCap(0), 7);
  assert.equal(relicCost(r, { shards: 9, level: 7, stars: 0 }), null);
  const beforeUpgrade = relicBonuses(p).air;
  grantRelicDrop(p, { id: r.id, amount: 30, complete: true });
  const cost = relicCost(r, relicProgress(p, r.id));
  const beforeCoins = p.coins;
  assert.equal(upgradeRelic(p, r.id), null);
  assert.equal(p.coins, beforeCoins - cost.coins);
  const starCost = relicCost(r, relicProgress(p, r.id), 'star');
  assert.equal(upgradeRelic(p, r.id, 'star'), null);
  assert.deepEqual(relicProgress(p, r.id), { shards: 30 - starCost.shards - cost.shards, level: 1, stars: 1 });
  assert.ok(relicBonuses(p).air > beforeUpgrade);
  const set = RESONANCES[0];
  assert.equal(resonanceProgress(p, set).value, 0);
  for (const id of set.ids) grantRelicDrop(p, { id, amount: 30, complete: true });
  assert.equal(resonanceProgress(p, set).value, set.value);
  const restored = importProfile(JSON.stringify({ ...p, relicSlots: [r.id], relicFocus: r.id }));
  assert.deepEqual(restored.relics, p.relics);
  assert.equal('relicSlots' in restored || 'relicFocus' in restored, false);
  assert.deepEqual(relicBonuses(restored), relicBonuses(p));
});

test('Реликвии: у полной коллекции сохраняется вклад каждой реликвии и резонанса', async () => {
  const { RELICS, relicEffects, RESONANCES, resonanceProgress, relicBonuses } = await relicModule;
  const p = newProfile();
  const sword = RELICS.find(({ id }) => id === 'giant-greatsword');
  const maxed = { shards: 0, level: 30, stars: 8 };
  p.relics = Object.fromEntries(RELICS.filter(({ id }) => id !== sword.id).map(({ id }) => [id, maxed]));
  const before = relicBonuses(p);
  p.relics[sword.id] = maxed;
  const complete = relicBonuses(p);
  assert.ok(complete.attack > before.attack);
  assert.ok(complete.boss > before.boss);
  const expected = {};
  for (const relic of RELICS) for (const {key,value} of relicEffects(relic,30,8,p)) {
    if (value > 0) expected[key] = (expected[key] ?? 0) + value;
  }
  for (const set of RESONANCES) expected[set.key] = (expected[set.key] ?? 0) + resonanceProgress(p,set).value;
  for (const [key,value] of Object.entries(expected)) assert.ok(Math.abs(complete[key]-value)<1e-8,key);
});

test('Реликвии: добыча сохраняется только при закрытии этажа и не дублируется', async () => {
  const { relicProgress } = await relicModule;
  const p = newProfile(); p.maxHorizon = 3; p.horizon = 3; game.bindRng(p);
  const boss = rollRoom(p, 'boss', 1, 9, 'salt');
  const { id, amount, complete } = boss.r.relicDrops[0];
  assert.equal(relicProgress(p, id).shards, 0);
  assert.equal(game.finishFloor(p, boss, 1, 'atreus', 3), null);
  p.run = { node: 9, h: 3, roll: boss, total: emptyReward() };
  const total = game.finishFloor(p, boss, 1, 'atreus', 3);
  assert.equal(total.relicDrops[0].amount, amount);
  const granted = complete ? { level: 0, stars: 0, shards: 0 } : { level: -1, stars: 0, shards: amount };
  const progress = relicProgress(p, id);
  assert.deepEqual({ level: progress.level, stars: progress.stars, shards: progress.shards }, granted);
  assert.equal(game.finishFloor(p, boss, 1, 'atreus', 3), null);
  assert.deepEqual(relicProgress(p, id), progress);
});

test('Подсказки показывают суммарный бонус с учётом знака и дробной части', () => {
  assert.equal(game.talentBonus('str', 3), '+6% базового урона');
  assert.equal(game.talentBonus('dex', 5), '−5% к паузе между выстрелами');
  assert.equal(game.talentBonus('recovery',7), '+14% лечения от сердец');
});

test('Три редких нагрудника превращаются в одни эпические без потери улучшений основы', () => {
  const p = newProfile();
  const make = (base = 'golden_chestplate', q = 2) => ({ id: `i${p.nextId++}`, base, q, props: ['armor'] });
  const armor = make();
  p.gearProgress = { [armor.base]: { level: 2, xp: 120 } };
  const copy = make(), other = make(), upgraded = { ...make(), crafted: true }, different = make('vest_of_dexterity'), lower = make('golden_chestplate', 1);
  p.items.push(armor, copy, other, upgraded, different, lower);
  const before = JSON.stringify(p);
  for (const ids of [[copy.id, copy.id], [copy.id, upgraded.id], [copy.id, different.id], [copy.id, lower.id], [copy.id, 'missing']]) {
    assert.ok(game.fuseItem(p, armor.id, ids).error);
    assert.equal(JSON.stringify(p), before);
  }
  p.equip.armor = other.id;
  assert.ok(game.fuseItem(p, armor.id, [copy.id, other.id]).error);
  p.equip.armor = armor.id;
  assert.deepEqual(game.fusionCopies(p, armor).map((it) => it.id), [copy.id, other.id]);
  const { item } = game.fuseItem(p, armor.id, [copy.id, other.id]);
  assert.equal(item.base, 'golden_chestplate');
  assert.equal(p.equip.armor,item.id);
  assert.equal(item.isNew,true);
  assert.equal(item.q, 3);
  assert.equal(game.gearProgress(p, item.base).level, 2);
  assert.equal(item.props[0], 'armor');
  assert.ok(!item.cond && !item.epic);
  assert.equal(p.items.length, 6);
  assert.equal(importProfile(JSON.stringify(p)).items.find((it) => it.id === armor.id).q, 3);
  assert.ok(game.fuseItem(p, armor.id, [copy.id, other.id]).error);
  item.q = 15;
  assert.match(game.fuseItem(p, armor.id, [copy.id, other.id]).error, /максимальная/);
});

test('Сумка группирует одинаковый тип внутри редкости', () => {
  const items = [
    { base: 'vest_of_dexterity', q: 2 }, { base: 'bear_ring', q: 2 },
    { base: 'vest_of_dexterity', q: 2 }, { base: 'bear_ring', q: 3 },
  ];
  assert.deepEqual(items.sort(game.compareGearByRarity).map(({ base, q }) => [base, q]), [
    ['bear_ring', 3], ['bear_ring', 2], ['vest_of_dexterity', 2], ['vest_of_dexterity', 2],
  ]);
});

test('Счётчик учитывает непересекающиеся тройки и пересчитывается после объединения', () => {
  const p = newProfile();
  const add = (base, q, crafted = false) => {
    const item = { id: `i${p.nextId++}`, base, q, crafted, props: [] };
    p.items.push(item);
    return item;
  };
  const equipped = add('vest_of_dexterity', 2);
  p.equip.armor = equipped.id;
  for (let i = 0; i < 4; i++) add('vest_of_dexterity', 2);
  const main = add('vest_of_dexterity', 2, true);
  add('vest_of_dexterity', 2);
  for (let i = 0; i < 3; i++) add('bear_ring', 15);
  for (let i = 0; i < 3; i++) add('bear_ring', 2);
  const recipes = () => game.fusionRecipes(p.items.filter((item) => !game.isEquipped(p, item.id)));
  assert.deepEqual(recipes().map(({ item, count }) => [item.base, count]), [['bear_ring', 1], ['vest_of_dexterity', 2]]);
  assert.equal(recipes().find(({ item }) => item.base === 'vest_of_dexterity').item.id, main.id);
  const result = game.fuseItem(p, main.id, game.fusionCopies(p, main).slice(0, 2).map(({ id }) => id));
  assert.equal(result.item.q, 3);
  assert.deepEqual(recipes().map(({ item, count }) => [item.base, count]), [['bear_ring', 1], ['vest_of_dexterity', 1]]);
});

test('Массовое объединение тратит только готовые тройки, сохраняет улучшения и не запускает цепочку', () => {
  const p = newProfile();
  const add = (base, q, crafted = false) => {
    const item = { id: `i${p.nextId++}`, base, q, crafted, props: [] };
    p.items.push(item);
    return item;
  };
  const equipped = add('vest_of_dexterity', 2);
  p.equip.armor = equipped.id;
  const upgraded = add('vest_of_dexterity', 2, true);
  for (let i = 0; i < 5; i++) add('vest_of_dexterity', 2);
  const next = add('vest_of_dexterity', 3);
  for (let i = 0; i < 3; i++) add('bear_ring', 1);
  for (let i = 0; i < 3; i++) add('iron_locket', 15);
  const count = game.fusionRecipes(p.items.filter((item) => !game.isEquipped(p, item.id))).reduce((sum, recipe) => sum + recipe.count, 0);
  assert.equal(count, 3);
  assert.equal(game.fuseAllItems(p), count);
  assert.equal(equipped.q, 3);
  assert.equal(equipped.isNew,true);
  assert.equal(p.equip.armor, equipped.id);
  assert.equal(upgraded.q, 3);
  assert.equal(upgraded.crafted, true);
  assert.equal(next.q, 3);
  assert.equal(p.items.filter(({ base, q }) => base === 'vest_of_dexterity' && q === 3).length, 3);
  assert.equal(p.items.filter(({ base, q }) => base === 'bear_ring' && q === 2).length, 1);
  assert.equal(p.items.filter(({ base, q }) => base === 'iron_locket' && q === 15).length, 3);
  // Одна надетая и одна ремесленная основа не могут стать материалом друг для друга.
  assert.equal(game.fuseAllItems(p), 0);
  add('vest_of_dexterity',3);
  assert.equal(game.fuseAllItems(p), 1);
  assert.equal(equipped.q,6);
  assert.ok(p.items.includes(upgraded));
  assert.equal(game.fuseAllItems(p), 0);
});

test('Слава, цена, лимит, распределение и сохранение старых бонусов', () => {
  const old = importProfile(JSON.stringify({...newProfile(),attr:{dex:15,reach:7,vit:3}}));
  assert.equal(old.attr.tempo,5); assert.equal(old.attr.reach,7); assert.equal(old.attr.vit,3);
  const p = newProfile();
  assert.match(game.trainTalent(p).error,/монет/);
  p.coins = 3000000;
  assert.equal(game.talentPrice(p),80);
  assert.equal(game.trainTalent(p).id,'glory');
  assert.equal(p.coins,2999920);
  assert.match(game.trainTalent(p).error,/доступных/);
  assert.deepEqual([70,110,115,120].map(game.talentLimit),[111,191,201,206]);
  p.level=30; p.mastery=1080000;
  let last=80;
  for(let i=1;i<206;i++) {
    const price=game.talentPrice(p); assert.ok(price>=last);last=price;
    const before=p.coins;
    assert.ok(game.trainTalent(p,()=>.375).id);
    assert.equal(before-p.coins,price);
  }
  for(const id of game.TALENT_IDS) assert.equal(p.attr[id],game.TALENTS[id].max);
  assert.equal(game.talentPool(p).length,0);
});
test('Базовые параметры растут без экипировки и не сбрасываются на раннем этаже', () => {
  const p = newProfile(); p.equip = {};
  const first = game.heroStats(p);
  assert.deepEqual([first.accuracy,first.crit,first.critPower,first.dodge,first.armor,first.range],[.85,.02,1.35,.01,0,9]);
  assert.ok(Math.abs(missRate(first.accuracy,1,false,false)-.15)<1e-8);
  assert.equal(evadeRate(0,99,true),0);
  p.maxHorizon = 99;
  const late = game.heroStats(p);
  assert.deepEqual([late.accuracy,late.crit,late.critPower,late.dodge],[.99,.08,1.59,.05]);
  assert.ok(missRate(late.accuracy,99,true,false)<.10);
  p.attr.accuracy=8; assert.equal(game.heroStats(p).accuracy,1);
});
test('Маяк: бонус один раз, перенос, граница девяти этажей и темп боя', () => {
  for (const seconds of [0, 90, 180, 300]) {
    const p = newProfile(); game.bindRng(p); p.horizon = p.maxHorizon = 50;
    const base = game.equippedGearBases(p)[0];
    p.gearProgress = { [base]: { level: 0, xp: 9 } }; p.coins = 1000;
    const clear = route => {
      const boss = rollRoom(p, 'boss', 50, 9, 'salt');
      p.run = { h:50, node:9, route, combatSeconds:seconds, roll:boss, total:emptyReward(), gearBases:[base,base] };
      return game.finishFloor(p,boss,1,p.activeHero,50);
    };
    const first = clear('standard');
    assert.equal(first.equipmentXp,1); assert.match(first.forgeHint,/Кузница/);
    assert.equal(p.light,28); assert.match(first.beacon,/28\/213/);
    assert.equal(clear('standard').forgeHint,undefined); assert.equal(p.light,42);
    clear('heroic'); assert.equal(p.light,112);
    clear('epic'); assert.equal(p.light,168);
    clear('epic'); assert.equal(p.light,196);
    p.light = 210.5; clear('epic'); assert.equal(p.maxHorizon,51); assert.equal(p.light,53.5);
    assert.equal(game.victoryLight(p,42,'epic'),0);
    assert.ok(game.victoryLight(p,43,'epic')>0);
  }
});

for (const hz of [60, 120]) {
  test(`Canvas следует RAF ${hz} Гц, симуляция остаётся на 30 Гц и останавливается на паузе`, (t) => {
    const noop = () => {};
    const ctx = { scale: noop, createPattern: () => null, beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop };
    const makeCanvas = () => ({ getContext: () => ctx });
    let next, renders = 0, updates = 0;
    const globals = {
      window: { devicePixelRatio: 1 },
      document: { createElement: makeCanvas, addEventListener: noop, removeEventListener: noop },
      requestAnimationFrame: (fn) => { next = fn; return 1; },
      cancelAnimationFrame: () => { next = undefined; },
    };
    const descriptors = Object.getOwnPropertyDescriptors(globalThis);
    let engine;
    t.after(() => {
      try { engine?.destroy(); } finally {
        for (const key of Object.keys(globals)) {
          if (descriptors[key]) Object.defineProperty(globalThis, key, descriptors[key]);
          else delete globalThis[key];
        }
      }
    });
    Object.assign(globalThis, globals);
    engine = new Engine(makeCanvas(), game.heroStats(newProfile()), {});
    const positions = [];
    Object.assign(engine, { running: true, render(alpha) {
      renders++;
      const { x, prevX } = this.hero;
      positions.push(prevX + (x - prevX) * alpha);
      assert.ok(alpha >= 0 && alpha <= 1);
    }, update() { updates++; this.hero.x++; }, emitHud: noop, sanitize: noop });
    engine.paused = true;
    engine.paused = false;
    const start = engine.last;
    for (let i = 1; i <= hz; i++) next(start + i * 1000 / hz);
    assert.equal(renders, hz);
    assert.ok(updates >= 29 && updates <= 30, `Шагов: ${updates}`);
    assert.ok(positions.some((x) => x % 1 !== 0));
    assert.ok(positions.every((x, i) => i === 0 || (x >= positions[i - 1] && x - positions[i - 1] <= 30 / hz + 1e-9)));
    const beforeStall = updates;
    next(start + 2000);
    assert.equal(updates - beforeStall, 3);
    engine.paused = true;
    assert.equal(next, undefined);
    engine.paused = false;
    next(engine.last + 1);
    assert.equal(updates, beforeStall + 3);
    assert.equal(positions.at(-1), engine.hero.x);
  });
}

test('Старый поход сохраняется без стойки и ручной фляги', () => {
  const legacy = { ...newProfile(), horizon: 13, maxHorizon: 14, coins: 90, bowStyle: 'focus', takePotion: true, potions: 3,
    run: { h: 13, route: 'siege', node: 4, cleared: false, perks: ['pierce', 'fracture'], hp: 80, max: 120, flask: 2, roll: null, total: emptyReward() } };
  const restored = importProfile(JSON.stringify(legacy));
  assert.ok(restored?.run);
  assert.equal(restored.coins, 90);
  assert.equal(restored.maxHorizon, 14);
  const { flask, ...savedRun } = legacy.run;
  assert.deepEqual(restored.run, { ...savedRun, perks: ['pierce'], hero: { id: 'atreus', rank: 1, level: 1, spec: null } });
  assert.ok(!('bowStyle' in restored) && !('takePotion' in restored) && !('potions' in restored));
});

test('Сердце появляется с шансом 50%, не чаще одного раза за бой, не ближе шести клеток, и исчезает через четыре секунды', () => {
  const eng = Object.assign(Object.create(Engine.prototype), {
    hero: { x: 6, y: 13, hp: 60, max: 120 }, pillars: [{ x: 0, y: 3, w: 2, h: 5 }],
    enemies: [{}], roomClock: 0, potionRegen: [],
  });
  eng.schedulePotion(() => .5);
  eng.roomClock = 20;
  eng.updatePotion(.1);
  assert.equal(eng.potion, null);
  const draws = [.499, .25, .6];
  eng.schedulePotion(() => draws.shift());
  eng.roomClock = 1.9;
  eng.updatePotion(.1);
  assert.equal(eng.potion, null);
  eng.roomClock = 2;
  eng.updatePotion(.1);
  const { x, y } = eng.potion;
  assert.ok(Math.hypot(x - 6, y - 13) >= 6);
  assert.equal(eng.inPillar(x, y, 0), false);
  eng.updatePotion(3.99);
  assert.ok(eng.potion);
  Object.assign(eng.hero, { x, y });
  eng.updatePotion(.01);
  assert.equal(eng.potion, null);
  assert.equal(eng.potionRegen.length, 0);
  eng.updatePotion(2);
  assert.equal(eng.potion, null);
});

test('Подбор сердца автоматически восстанавливает ровно 10% здоровья за пять секунд с ограничением максимума', () => {
  const eng = Object.assign(Object.create(Engine.prototype), {
    hero: { x: 6, y: 13, hp: 60, max: 120 }, enemies: [{}], potion: { x: 6, y: 13, left: 3 },
    potionRegen: [], potionAt: Infinity, addFx() {},
  });
  eng.updatePotion(.1);
  assert.equal(eng.hero.hp, 60);
  assert.equal(eng.potion, null);
  eng.updatePotion(2.5);
  assert.equal(eng.hero.hp, 66);
  eng.cleared = true;
  eng.updatePotion(4);
  assert.equal(eng.hero.hp, 72);
  assert.equal(eng.potionRegen.length, 0);
  Object.assign(eng.hero, { hp: 119 });
  eng.potionRegen.push({ left: 5, rate: 2.4 });
  eng.updatePotion(5);
  assert.equal(eng.hero.hp, 120);
});
const { HeroAbility, HERO_IDS, STARTER, heroOpen, heroBuild, heroProgress, equipHero, specializeHero, unlockHero, rankUpHero } = roster;

test('Сундук героев: граница 10%, три в день, перенос и бесплатное открытие', () => {
  const p = game.newProfile(); p.coins = 0;
  const day = new Date(2026, 11, 21, 23, 59);
  assert.equal(game.awardHeroTicket(p, .10, day), false);
  for (const roll of [0, .05, .09999]) assert.ok(game.awardHeroTicket(p, roll, day));
  const q = game.importProfile(JSON.stringify(p));
  assert.equal(game.awardHeroTicket(q, 0, day), false);
  assert.equal(q.heroTickets, 3);
  assert.ok('id' in game.openHeroChest(q));
  assert.equal(q.coins, 0);
  assert.equal(q.heroTickets, 2);
  assert.equal(game.awardHeroTicket(q, 0, day), false);
  assert.ok(game.awardHeroTicket(q, 0, new Date(2026,11,22)));
  assert.equal(q.heroTickets, 3);
});

test('Коллекция: закрытые герои не дают наград; все ступени учитываются ровно один раз', () => {
  const p = game.newProfile(), initial = game.heroStats(p);
  roster.migrateHeroes(p);
  for (const id of HERO_IDS) {
    const entry = p.heroArchive.entries[id] = {...roster.maxHeroBuild(id),open:false,xp:0,shards:0};
    assert.equal(roster.rewardsFor(entry,false).filter(r=>r.earned).length,0);
    assert.ok(!/NaN|undefined/.test(roster.heroEffect(entry)));
  }
  assert.deepEqual(roster.collectionStats(p),roster.collectionStats(game.newProfile()));
  for (const id of HERO_IDS) {
    const h=p.heroArchive.entries[id]; h.open=true; h.rank=1; h.level=1;
    for(const step of roster.rewardsFor(h,true)) {
      if(step.star) h.rank=step.at; else h.level=step.at-1;
      const before=roster.collectionStats(p);
      if(step.star) h.rank++; else h.level++;
      const gain=roster.collectionStats(p)[step.stat]-before[step.stat];
      assert.ok(Math.abs(gain-step.amount/(step.stat==='armor'?1:100))<1e-8);
    }
    assert.equal(roster.rewardsFor(h,true).filter(r=>r.earned).length,8);
  }
  const all=roster.collectionStats(p);
  assert.ok(all.attack<.13 && all.health<.20 && all.rate<.09 && all.armor<16 && all.critPower<.54);
  const final=game.heroStats(p,roster.STARTER);
  assert.ok(final.maxHp>initial.maxHp && final.period<initial.period && final.dmg>initial.dmg);
  assert.equal(final.crit,initial.crit);
  assert.deepEqual(roster.collectionStats(JSON.parse(JSON.stringify(p))),all);
});
test('Разные стихии не сливаются с обычным уроном и не показывают подписи',()=>{
  const target=arrowTarget(1,4,3), eng=arrowEngine(['ember','poisonArrow','darkArrow'],[target]);
  eng.fx=[];delete eng.addFx;
  eng.applyArrowElements(target,{...testArrow(4,3,20,0),hit:new Set([1])});
  assert.equal(eng.fx.length,0);
  for(const color of ['#ece6da','#a9df77','#ffab6b','#ffab6b'])eng.addFx(4,3,'12',color,1);
  assert.deepEqual(eng.fx.map(f=>f.text),['12','12','24']);
  assert.equal(new Set(eng.fx.map(f=>f.x)).size,3);
});
const restore = (p) => importProfile(JSON.stringify(p));

function combatFixture() {
  return Object.assign(Object.create(Engine.prototype), {
    spec:{route:'standard',horizon:1}, balance:combatBalance('standard'), laws:[],
    hero:{x:3.1,y:6,hp:120,max:120,inv:0,shield:0,aim:0},
    stats:{armor:0,dodge:0,named:[]}, ability:{defend:()=>0},
    perks:new Set(), runBonuses:()=>({dodge:0}), dmgBy:{}, roomClock:0,
    pillars:[], enemies:[], shots:[], hazards:[], delayed:[],
    addFx(){},attackImpact(){},los:()=>true,
  });
}

test('Добыча: все 37 обычных основ доступны на каждой ступени до эпической', () => {
  const p = newProfile(); p.rng = 48219; game.bindRng(p);
  const bases = new Map();
  const slots = Object.fromEntries(game.SLOTS.map(slot => [slot, 0]));
  for (let i = 0; i < 100000; i++) {
    const item = game.genItem(p, 'enemy');
    slots[game.baseOf(item.base).slot]++;
    if (!bases.has(item.base)) bases.set(item.base, [0,0,0,0]);
    bases.get(item.base)[item.q]++;
    if (item.q === 3) {
      const recipe = game.fusionRule(item);
      assert.equal(recipe.next, 6);
      assert.equal(recipe.count, 2);
      assert.equal(recipe.same, true);
    }
  }
  console.log('Распределение по слотам', slots, 'основ', bases.size);
  assert.equal(bases.size, 37);
  for (const count of Object.values(slots)) assert.ok(Math.abs(count - 20000) < 650);
  for (const counts of bases.values()) assert.ok(counts.every(n => n > 0));
});

test('Порядок реликвий сохраняется, дубликат не меняет позицию', () => {
  const p = newProfile();
  const [a,b] = relicModule.RELICS.filter(r => r.tier === 0);
  relicModule.grantRelicDrop(p,{id:a.id,amount:30});
  assert.equal(relicModule.upgradeRelic(p,a.id),null);
  for (const id of [b.id,a.id]) relicModule.grantRelicDrop(p,{id,amount:30,complete:true});
  relicModule.normalizeRelics(p);
  assert.deepEqual(p.relicOrder,[b.id,a.id]);
});

test('Переплётчик: реакция на удар и три цели без перелечения', () => {
  const eng = combatFixture();
  const [binder,a,b,c] = eng.enemies = ['binder','salt','root','moth'].map((type,i) => ({
    ...enemy(type,2+i,4),id:i+1,hp:i ? i*10 : 90,max:90,
  }));
  eng.position(binder,1,0,4,1/60);
  assert.equal(binder.link,a.id);
  eng.applyEnemyDamage(binder,20);
  assert.equal(binder.link,binder.id);
  eng.release(binder,1);
  assert.equal(binder.hp,90); assert.equal(a.hp,10); assert.equal(binder.cd,4);
  Object.assign(binder,{st:'pos',cd:0,attacks:2,hp:65});
  eng.position(binder,1,0,4,1/60);
  assert.deepEqual(binder.healTargets,[binder.id,a.id,b.id]);
  eng.release(binder,1);
  assert.deepEqual([binder.hp,a.hp,b.hp,c.hp],[87.5,32.5,42.5,30]);
});

test('Время этажа не обрезается на трёх минутах', () => {
  assert.equal(game.floorTime(7.1), '00:07');
  assert.equal(game.floorTime(59.8), '01:00');
  assert.equal(game.floorTime(308), '05:08');
});

test('Браслет сохраняется за щитом, блокирует опасный удар только раз и спасает от смертельного', () => {
  for (const [q, duration] of [[0,1.5],[8,2.5],[15,2.5]]) {
    const e = combatFixture();
    e.stats.gearRanks = {invincible_bracelet:q};
    e.roomClock = 22;
    e.braceletUntil = 0;
    e.hero.shield = 80;
    e.hurt(80, 'contact');
    assert.equal(e.braceletUntil, 0);
    e.hurt(10, 'contact');
    assert.equal(e.hero.hp, 110);
    e.hero.inv = 0;
    e.hurt(q === 0 ? 50 : 150, 'contact');
    assert.equal(e.hero.hp, 110);
    assert.equal(e.hero.inv, duration);
    assert.equal(e.braceletUntil, 22 + duration);
    e.hurt(150, 'contact');
    assert.equal(e.hero.hp, 110);
    e.roomClock = 30; e.hero.inv = 0;
    e.hurt(60, 'contact');
    assert.equal(e.hero.hp, 50);
  }
});

test('Одна волна списывает урон ровно один раз, даже при полном поглощении', () => {
  for (const src of ['bullStomp','chime']) for (const shield of [0,22,30,50]) {
    const e = combatFixture();
    if (shield) e.giveShield(shield,4);
    e.hazards.push({kind:'ring',R:3.6,r:.45,x:3.1,y:2,dmg:22,gap:0,src});
    for (let i=0;i<12;i++) e.updateHazards(1/30);
    assert.equal(e.hero.hp,120-Math.max(0,22-shield));
    assert.equal(e.hero.shield,Math.max(0,shield-22));
    if (shield>=22) assert.deepEqual(e.dmgBy,{});
  }
});

test('Волна достигает дальнего угла, безопасная полоса учитывает радиус героя', () => {
  const e = combatFixture();
  e.hero.x=11; e.hero.y=15;
  e.hazards.push({kind:'ring',R:14.95,r:.22,x:1,y:1,dmg:12,gap:0,src:'chime'});
  for(let i=0;i<30;i++) e.updateHazards(1/30);
  assert.equal(e.hero.hp,108);
  e.hero.inv=0; e.hero.x=3.35;
  e.hazards=[{kind:'rect',x:0,y:0,w:3,h:16,t:0,dmg:22,src:'bellToll'}];
  e.updateHazards(1/30);assert.equal(e.hero.hp,108);
  e.hero.x=3.33; e.hazards=[{kind:'rect',x:0,y:0,w:3,h:16,t:0,dmg:22,src:'bellToll'}];
  e.updateHazards(1/30);assert.equal(e.hero.hp,86);
});

test('Эхо повторяет выпущенный снаряд или полосу рывка без повторного прицела', () => {
  for(const type of ['moth','copper','watcher']) {
    const e=combatFixture(), mob={type,x:1,y:6,fx:1,fy:0,attacks:1,mod:'echo',elite:true,dash:4,r:.45};
    e.enemies=[mob]; e.release(mob,e.attackMultiplier(mob));
    assert.equal(e.hazards.length,1); mob.x=8; e.updateHazards(1);
    assert.equal(e.hazards.length,1); e.updateHazards(.31);
    assert.equal(e.hazards.length,0);
    if(type==='watcher') assert.equal(e.hero.hp,106);
    else { assert.equal(e.shots.length,2);assert.equal(e.shots[1].x,1);assert.equal(e.shots[1].dmg,e.shots[0].dmg/2); }
  }
});

test('Три завершённые волны Камертона активируют Печать', () => {
  const e=combatFixture(), c={role:'chime',type:'copper',x:3,y:2,attacks:0,cd:0,shield:0,mod:'sealed'};
  for(let i=0;i<3;i++) {
    e.specialty(c,.01,0,1,4);e.roomClock+=1.4;e.specialty(c,.01,0,1,4);c.cd=0;e.roomClock+=5;
  }
  assert.equal(c.attacks,3);assert.equal(c.shield,30);
});

test('Повтор тренировки возвращает оба спасения и сбрасывает урон', () => {
  const e=combatFixture(); Object.assign(e,{angelUsed:true,arsenal:{},stick:{id:-1},dmgBy:{root:20}});
  e.heroRevived=true;e.hero.dead=true;e.hero.hp=0;e.resetTraining();
  assert.equal(e.heroRevived,false);assert.equal(e.angelUsed,false);assert.equal(e.hero.hp,120);assert.deepEqual(e.dmgBy,{});
});

test('Героическая защита Морвейны действует до последней метки', () => {
  const e=combatFixture(); e.spec.route='heroic';e.balance=combatBalance('heroic');
  const mother={type:'mother',x:3.1,y:1,st:'pos',hp:45,max:100,charges:1,attacks:0,cd:0,aura:true,id:1};
  e.steer=()=>{};e.enemies=[mother];e.position(mother,0,1,5,.01);
  assert.equal(e.delayed.length,2);e.roomClock=1.9;assert.equal(e.heroicGuard(mother),true);
  e.roomClock=2.1;assert.equal(e.heroicGuard(mother),false);
});

test('Восстановление Славы сохраняет порядок предложений', () => {
  const p=newProfile(); const openingOptions=perkOptions(new Set(),123,0).map(o=>o.id);
  p.run={openingOptions,seed:123,h:1,node:1,perks:[],hp:120,max:120,total:emptyReward()};
  assert.deepEqual(restore(p).run.openingOptions,openingOptions);
});

test('Мастерство принимает остаток при переходе на 30-й и в старом профиле', () => {
  const p = newProfile(); p.level = 29; p.xp = game.xpNeed(29) - 1;
  game.addXp(p,100);
  assert.deepEqual([p.level,p.xp,p.mastery],[30,0,99]);
  p.xp = 7;
  const migrated = restore(p);
  assert.equal(restore(migrated).mastery,106);
});

test('Все 110 особых эффектов работают, ни один порог испытания не отнимает силу', () => {
  const { RELICS, relicEffects, relicTrial } = relicModule;
  const p = newProfile();
  for (const relic of RELICS) {
    assert.ok(relicEffects(relic,30,6)[2].value > 0, relic.id);
    p.relics = { [relic.id]: {level:30, stars:6, shards:0, trialStart:0} };
    const trial = relicTrial(p,relic.id,30);
    if (!trial) continue;
    for(let n=0;n<=trial.cap;n++) {
      p.stats.kills = p.stats.bossKills = n * trial.step;
      let previous = 0;
      for(let level=0;level<=30;level++) {
        const value = relicEffects(relic,level,0,p)[2].value;
        assert.ok(value + 1e-9 >= previous, relic.id + ' +' + level);
        previous = value;
      }
    }
  }
});

test('Порог легендарного, независимые сроки щитов и пределы характеристик', () => {
  const e = Object.assign(Object.create(Engine.prototype), {hero:{shield:0},stats:{gearRanks:{shield_bracelet:6,'s-0-4':4}}});
  assert.equal(e.gearRank('shield_bracelet'),4); assert.equal(e.gearRank('s-0-4'),5);
  e.giveShield(7,6,'ward'); e.giveShield(8,1,'sole'); e.updateShields(0,4);
  assert.equal(e.hero.shield,11); e.updateShields(1); assert.equal(e.hero.shield,7);
  const notes = game.limitNotes({rawCrit:.29,gear:{heart:.4}},{rawCrit:.35,gear:{heart:.5}});
  assert.match(notes[0], /\+0 п/); assert.match(notes[1], /\+1 п/);
});

test('Снимок не зависит от последующей прокачки и сохраняется при импорте', () => {
  const p = newProfile(), battleStats = game.heroStats(p);
  p.run = { battleStats, h:1, node:1, perks:[], hp:100, max:120, total:emptyReward(), heroRevived:true };
  p.attr.rune = 4;
  const saved = restore(p).run;
  assert.equal(saved.battleStats.training.rune,0); assert.equal(saved.heroRevived,true);
});

test('Мастерство ограничено порогом текущего ранга и снова растёт после повышения', () => {
  const p = restore(newProfile());
  const record = { ...roster.heroProgress(p, 'atreus'), xp: 11, shards: 40 };
  p.heroArchive.entries.atreus = record;
  assert.equal(roster.awardHeroMastery(p, 'atreus', 'boss', 10), 1);
  assert.equal(roster.awardHeroMastery(p, 'atreus', 'boss', 10), 0);
  assert.equal(roster.rankUpHero(p, 'atreus'), null);
  assert.equal(roster.awardHeroMastery(p, 'atreus', 'boss', 10), 6);
  assert.equal(roster.heroProgress(p, 'atreus').xp, 18);
  p.heroArchive.entries.atreus = { ...record, rank: 9, xp: 2300 };
  assert.equal(roster.awardHeroMastery(p, 'atreus', 'boss', 10), 0);
});

test('Выбор усилений детерминирован, предлагает атаку и защиту и не повторяет взятое', () => {
  const taken = new Set(['hide', 'eye']);
  for (let i = 0; i < 200; i++) {
    const seed = Math.imul(i, 2654435761);
    const options = perkOptions(taken, seed, 5);
    assert.deepEqual(options, perkOptions(taken, seed, 5));
    assert.equal(new Set(options.map((p) => p.id)).size, 3);
    assert.ok(options.some((p) => p.role === 'attack') && options.some((p) => p.role === 'defense'));
    assert.ok(options.every((p) => !taken.has(p.id) && p.id !== 'fracture'));
    assert.ok(options.filter((p) => p.rarity === 'epic').length <= 1);
  }
  assert.deepEqual(perkOptions(new Set(PERKS.map((p) => p.id)), 1), []);
});

const arrowTarget = (id, x, y, type = 'salt') => ({ id, x, y, type, hp: 1000, max: 1000, st: 'pos', r: .3 });
const arrowEngine = (perks, enemies = []) => Object.assign(Object.create(Engine.prototype), {
  hero:{x:2,y:3,shield:0}, parts:[], perks: new Set(perks), enemies, pillars: [], arrows: [], weaponFollowup: [], darkMarks: [], zaps: [], nova: [], impacts: [], meleeFx: [],
  roomClock: 5, stats: { range: 10, arrowSpeed: 20 }, balance: { speed: 1 },
  attackPower: () => 100, addFx() {}, hitEnemy(e, a) { e.hp -= a.dmg; }, damageEnemy(e, dmg) { e.hp -= dmg; },
});
const testArrow = (x, y, vx, vy) => ({ x, y, vx, vy, dmg: 100, dist: 0, hit: new Set(), ranged: 0, pierce: 0 });

test('Рикошет поражает другого врага, не зацикливается и уступает укрытию', () => {
  const a = arrowTarget(1, 3, 3), b = arrowTarget(2, 3, 5), c = arrowTarget(3, 4, 5);
  const eng = arrowEngine(['ricochetArrow'], [a, b, c]);
  eng.arrows.push(testArrow(1, 3, 20, 0));
  eng.updateArrows(.1); eng.updateArrows(.15); eng.updateArrows(.2);
  assert.deepEqual([a.hp, b.hp, c.hp, eng.arrows.length], [900, 945, 1000, 0]);
  a.hp = 1000; b.hp = 1000;
  eng.enemies = [a, b]; eng.pillars = [{ x: 2, y: 4, w: 2, h: .2 }];
  eng.arrows.push(testArrow(1, 3, 20, 0)); eng.updateArrows(.1);
  assert.deepEqual([a.hp, b.hp, eng.arrows.length], [900, 1000, 0]);
});

test('Отскок отражает стрелу один раз и снижает урон', () => {
  const eng = arrowEngine([]);
  eng.arrows.push({ ...testArrow(2, 3, -20, 0), perkBounce: true });
  eng.updateArrows(.12);
  assert.ok(eng.arrows[0].vx > 0);
  assert.equal(eng.arrows[0].dmg, 72);
  assert.equal(eng.arrows[0].perkBounce, false);
  eng.pillars = [{ x: 2, y: 2, w: 1, h: 2 }]; eng.updateArrows(.15);
  assert.equal(eng.arrows.length, 0);
});

test('Огонь и яд не складываются сами с собой, мороз на боссе не прерывает атаку', () => {
  const boss = arrowTarget(1, 3, 3, 'bull'); boss.st = 'atk';
  const eng = arrowEngine(['ember', 'poisonArrow', 'frostArrow'], [boss]);
  const arrow = { ...testArrow(3, 3, 20, 0), hit: new Set([1]) };
  eng.applyArrowElements(boss, arrow); eng.applyArrowElements(boss, arrow);
  assert.equal(boss.hp, 990);
  assert.deepEqual(boss.burns.map((dot) => dot.remaining), [3, 3]);
  assert.ok(Math.abs(boss.burns.reduce((dmg, dot) => dmg + dot.damage * dot.remaining, 0) - 92) < 1e-9);
  assert.equal(eng.movementMultiplier(boss), .88);
  assert.equal(boss.st, 'atk');
  eng.roomClock += .46;
  assert.equal(eng.movementMultiplier(boss), 1);
});

test('Гроза ограничивает число целей, тьма срабатывает с задержкой, свет не запускает стихии повторно', () => {
  const [a, b, c, d] = [arrowTarget(1, 3, 3), arrowTarget(2, 3, 4), arrowTarget(3, 3, 2), arrowTarget(4, 5, 3)];
  const eng = arrowEngine(['boltArrow', 'darkArrow', 'holyArrow'], [a, b, c, d]);
  const arrow = { ...testArrow(3, 3, 20, 0), hit: new Set([1]) };
  eng.applyArrowElements(a, arrow); eng.applyArrowElements(a, arrow);
  assert.deepEqual([a.hp, b.hp, c.hp, d.hp], [981, 977, 977, 1000]);
  eng.updateDarkMarks(); assert.equal(a.hp, 981);
  eng.roomClock += 1; eng.updateDarkMarks();
  assert.equal(eng.hero.shield,8);
  assert.deepEqual([a.hp, b.hp, c.hp, d.hp], [937, 933, 933, 1000]);
  assert.equal(eng.weaponFollowup.length, 2);
  assert.ok(eng.weaponFollowup.every((ray) => ray.elementalOnly));
  eng.arrows.push(...eng.weaponFollowup.splice(0)); eng.updateArrows(.1);
  assert.deepEqual([b.hp, c.hp], [903, 903]);
  assert.equal(eng.darkMarks.length, 0);
});

test('Рикошет, пробитие и дополнительные стрелы делят лимит всплесков одного залпа', () => {
  const a = arrowTarget(1, 3, 3), b = arrowTarget(2, 3, 5);
  const eng = arrowEngine(['boltArrow', 'darkArrow', 'holyArrow', 'ember', 'ricochetArrow'], [a, b]);
  eng.hitEnemy = (enemy, arrow) => eng.applyArrowElements(enemy, arrow);
  const bursts = new Set();
  eng.arrows.push({ ...testArrow(1, 3, 20, 0), pierce: 1, volleyBursts: bursts });
  eng.updateArrows(.1); eng.updateArrows(.15);
  eng.applyArrowElements(b, { ...testArrow(3, 5, 20, 0), ranged: 1, hit: new Set([2]), volleyBursts: bursts });
  assert.deepEqual([...bursts].sort(), ['boltArrow', 'darkArrow', 'holyArrow']);
  assert.equal(eng.darkMarks.length, 1);
  assert.equal(eng.weaponFollowup.length, 2);
  assert.equal(eng.zaps.length, 1);
  assert.equal(a.burns.length, 1); assert.equal(b.burns.length, 1);
  assert.ok(Math.abs(b.burns[0].damage / a.burns[0].damage - .6) < 1e-9);
});

test('Недостижимый рикошет не отбирает пробитие', () => {
  const a = arrowTarget(1, 3, 3), b = arrowTarget(2, 3, 5);
  const eng = arrowEngine(['ricochetArrow'], [a, b]); eng.stats.range = 2;
  eng.arrows.push({ ...testArrow(1, 3, 20, 0), pierce: 1 });
  eng.updateArrows(.1);
  assert.equal(eng.arrows[0].ricochet, undefined);
  assert.equal(eng.arrows[0].dmg, 65);
});

test('Редкость отражает пользу усилений, а усилители стихий не выпадают без стихии', () => {
  const rarity = (id) => PERKS.find((perk) => perk.id === id).rarity;
  assert.deepEqual(['elementCrit', 'elementBoost', 'darkArrow', 'boltArrow', 'string', 'multishot'].map(rarity),
    ['common', 'rare', 'rare', 'epic', 'rare', 'epic']);
  for (let i = 0; i < 100; i++) {
    assert.ok(perkOptions(new Set(['holyArrow']), Math.imul(i, 2654435761), 6)
      .every((perk) => !['elementBoost', 'elementCrit'].includes(perk.id)));
  }
});

test('Новый каталог содержит 32 разных героя и переносит ранг и осколки', () => {
  const p = newProfile();
  p.activeHero = 'huntress';
  p.heroArchive = { focus: 'huntress', entries: { huntress: { id: 'huntress', open: true, rank: 4, xp: 100, shards: 27, spec: 'power' } } };
  const q = importProfile(JSON.stringify(p));
  assert.equal(roster.HERO_IDS.length, 32);
  assert.equal(new Set(roster.HERO_IDS).size, 32);
  assert.equal(q.activeHero, 'melinda');
  assert.deepEqual(roster.heroBuild(q, 'melinda'), { id:'melinda', rank:4, level:1, spec:'power' });
  assert.equal(roster.heroProgress(q, 'melinda').shards, 27);
  assert.ok(!q.heroArchive.entries.huntress);
});

test('Покупка сундука списывает монеты, а гарантия выдаёт героя S', () => {
  const p = newProfile();
  assert.ok('error' in game.openHeroChest(p));
  p.coins = 350; p.legendaryChestMisses = 29;
  assert.ok(roster.chestPool(p).every(({ id }) => roster.HEROES[id].gradeS));
  const result = game.openHeroChest(p);
  assert.ok(roster.HEROES[result.id].gradeS);
  assert.equal(p.coins, 0);
  assert.equal(p.legendaryChestMisses, 0);
  assert.equal(roster.heroProgress(p, result.id).shards, result.amount);
});

test('Сундук исключает полностью развитого героя и меняет диапазон по рангу', () => {
  const p = newProfile();
  const base = roster.chestPool(p).find(({ id }) => id === 'atreus');
  roster.migrateHeroes(p);
  p.heroArchive.entries.atreus = { ...roster.heroProgress(p,'atreus'), rank:5 };
  assert.equal(roster.chestPool(p).find(({ id }) => id === 'atreus').max, base.max + 2);
  Object.assign(p.heroArchive.entries.atreus, { rank:9, sun:4, courage:10 });
  assert.ok(!roster.chestPool(p).some(({ id }) => id === 'atreus'));
  assert.ok(Math.abs(roster.chestPool(p).reduce((n,row) => n + row.chance,0)-100)<1e-8);
});

test('Боевая роль и улучшение уровня влияют на героя', () => {
  const p = newProfile(); p.coins = 100;
  const prior = game.heroStats(p);
  assert.equal(roster.levelUpHero(p,'atreus'), null);
  assert.ok(game.heroStats(p).dmg > prior.dmg);
  assert.ok(roster.unlockHero(p,'urasil'));
  const gugu = new roster.HeroAbility({id:'gugu',rank:1,spec:null});
  assert.deepEqual([gugu.defend(),gugu.defend()],[45,0]);
  gugu.tick(5); assert.equal(gugu.defend(),45); assert.equal(gugu.defend(),0);
  gugu.tick(5); assert.equal(gugu.defend(),45); gugu.tick(10); assert.equal(gugu.defend(),0);
  const arthur = new roster.HeroAbility({id:'kingarthur',rank:1,spec:null});
  assert.equal(arthur.defend(),0); for(let i=0;i<5;i++){arthur.walk(.4);arthur.tick(.25);} assert.equal(arthur.defend(),30);
  const sylvan = new roster.HeroAbility({id:'sylvan',rank:1,spec:null});
  const random = Math.random;
  try {
    for (const [i, element] of ['poisonArrow','ember','frostArrow','boltArrow'].entries()) {
      Math.random = () => i/4;
      assert.equal(sylvan.element(), element);
    }
  } finally { Math.random = random; }
  const helix = new roster.HeroAbility({id:'helix',rank:1,spec:null});
  assert.equal(helix.power(.5,1,'bow'),1.19);
  const elaine = new roster.HeroAbility({id:'elaine',rank:1,spec:null});
  elaine.tick(15); assert.equal(elaine.defend(),100);
  elaine.tick(2); assert.equal(elaine.defend(),0);
  const ryan = new roster.HeroAbility({id:'ryan',rank:1,spec:null});
  assert.ok(ryan.revive()); ryan.reset(); assert.equal(ryan.revive(),false);
});

const enemy = (type = 'watcher', x = 2, y = 6) => ({ type, x, y, r: 0.5, st: 'pos', cd: 0, t: 0, attacks: 0, fx: 1, fy: 0 });
test('Отбрасывание: вес, ближний режим, заряд, стены и устойчивость к повторам', () => {
  function push(weapon, options = {}) {
    const eng = combatFixture();
    eng.stats.weapon = weapon;
    const mob = { ...enemy(options.type ?? 'salt', 5, 6), r: .36, elite: options.elite };
    if (options.wall) eng.pillars = [{x:5.5,y:5,w:.1,h:2}];
    const shot = {vx:14, vy:0, ...options};
    eng.pushOnHit(mob, shot);
    if (options.repeat) eng.pushOnHit(mob, shot);
    const fps = options.fps ?? 60;
    for (let i=0; i<fps; i++) eng.stepImpulse(mob, 1/fps);
    assert.equal(mob.impulse, undefined);
    return mob.x - 5;
  }
  const heavy = push('scythe');
  assert.ok(Math.abs(heavy - .338) < 1e-8);
  assert.ok(push('crossbow') > 0 && push('crossbow') < push('crossbow',{chargedShot:true}));
  assert.ok(push('crossbow',{chargedShot:true}) < heavy);
  for (const w of ['sword','demon']) {
    assert.equal(push(w), 0);
    assert.ok(push(w,{melee:true}) > 0);
  }
  assert.ok(push('sword',{melee:true,twoHand:true}) > push('sword',{melee:true}));
  for (const type of ['mother','bull','bell']) assert.equal(push('scythe',{type}),0);
  assert.equal(push('bow'),0);
  assert.ok(push('scythe',{elite:true}) > 0 && push('scythe',{elite:true}) < heavy/2);
  assert.ok(push('scythe',{type:'watcher'}) < heavy);
  assert.ok(push('scythe',{wall:true}) <= .141);
  assert.equal(push('scythe',{repeat:true}),heavy);
  assert.ok(Math.abs(push('scythe',{fps:30}) - heavy) < 1e-8);
});

function arena(e, x, y, pillars = []) {
  const hits = [];
  const eng = Object.assign(Object.create(Engine.prototype), {
    balance: combatBalance(),
    enemies: [e], pillars, hero: { x, y, inv: 0 }, contactCd: 0, fx: [], impacts: [], meleeFx: [],
    hurt: (damage, source) => hits.push([damage, source]),
  });
  return { eng, hits };
}

test('Рывок Щитоносца достигает зафиксированной цели, но не доворачивает за героем', () => {
  for (const dodge of [false, true]) {
    const e = enemy(); const { eng, hits } = arena(e, 6.4, 6);
    eng.position(e, 1, 0, 4.4, 1 / 60);
    assert.equal(e.st, 'sig'); assert.equal(e.t, 0.85);
    if (dodge) eng.hero.y += 1;
    eng.release(e, 1);
    for (let n = 0; n < 60 && e.st === 'atk'; n++) eng.attackStep(e, 1 / 60, 1);
    assert.deepEqual(hits, dodge ? [] : [[24, 'watcher']]);
    assert.equal(e.st, 'rec'); assert.equal(e.y, 6);
  }
});

test('Колонна останавливает рывок и защищает героя даже за тонким укрытием', () => {
  const e = enemy(); const { eng, hits } = arena(e, 6, 6);
  eng.position(e, 1, 0, 4, 1 / 60);
  assert.equal(e.st, 'sig');
  eng.pillars = [{ x: 4, y: 5, w: 0.1, h: 2 }]; eng.hero.x = 4.38;
  eng.release(e, 1);
  for (let n = 0; n < 60 && e.st === 'atk'; n++) eng.attackStep(e, 1 / 60, 1);
  assert.equal(e.st, 'stun'); assert.equal(e.t, 1.5); assert.ok(e.x < 3.5); assert.deepEqual(hits, []);
});

test('Быстрая стрела попадает в пересекающего траекторию моба или босса, но не за тонкой стеной', () => {
  for (const type of ['salt', 'bull']) {
    for (const covered of [false, true]) {
      const target = { ...arrowTarget(1, 5, 5, type), prevX: 5, prevY: 3 };
      const eng = arrowEngine([], [target]);
      eng.impacts = [];
      if (covered) eng.pillars = [{ x: 4.6, y: 2, w: .08, h: 4 }];
      eng.arrows.push(testArrow(3, 4, 40, 0));
      eng.updateArrows(.1);
      assert.equal(target.hp, covered ? 1000 : 900);
      assert.equal(eng.arrows.length, 0);
    }
  }
});

test('Рывок Варкана разбивает первую колонну без урона герою за ней', () => {
  const e = { ...enemy('bull'), st: 'atk', dash: 6 };
  const cover = { x: 4, y: 5, w: .09, h: 2 };
  const { eng, hits } = arena(e, 4.35, 6, [cover]);
  eng.attackStep(e, .25, 1);
  assert.ok(e.x < 3.5);
  assert.equal(e.st, 'stun');
  assert.equal(eng.pillars.length, 0);
  assert.deepEqual(hits, []);
});

test('Развилка ускоряет только врагов элитной ветки', () => {
  const eng = combatFixture(), mob = enemy('salt');
  const standard = eng.movementMultiplier(mob);
  eng.spec.kind = 'elite';
  assert.equal(eng.movementMultiplier(mob),standard);
  eng.spec.challenge = true;
  assert.equal(eng.movementMultiplier(mob),standard*1.3);
  Object.assign(mob,{hp:60,max:60,cd:2,st:'rec',t:1});
  eng.enemies = [mob];
  eng.updateEnemies(.1);
  assert.ok(Math.abs(mob.cd-1.87)<1e-6);
});

test('Варкан отступает после рывка в героя у стены', () => {
  const {eng,mob} = motionArena('bull');
  Object.assign(eng.hero,{x:.35,y:5,prevX:.35,prevY:5});
  Object.assign(mob,{x:2,y:5,fx:-1,fy:0,dash:6,st:'atk',r:.7});
  eng.hurt=()=>{};
  eng.attackStep(mob,.1,1);
  assert.ok(mob.hitHero);
  assert.ok(mob.x-eng.hero.x > 1.5);
  assert.equal(eng.hero.x,.35);
});

test('Граница корпуса: касание снарядом и пролёт рядом', () => {
  for (const offset of [.46,.49]) {
    const {eng,hits} = arena(enemy(),5,5);
    eng.shots = [{x:3,y:5+offset,vx:40,vy:0,dmg:16,src:'moth'}];
    eng.updateShots(.1);
    assert.equal(hits.length,Number(offset < .47));
  }
});

test('Вражеские снаряды проверяют движение героя и останавливаются на стене', () => {
  for (const src of ['moth', 'motherFan', 'copper']) {
    for (const covered of [false, true]) {
      const { eng, hits } = arena(enemy(), 5, 5, covered ? [{ x: 4.6, y: 2, w: .08, h: 4 }] : []);
      Object.assign(eng.hero, { prevX: 5, prevY: 3 });
      eng.shots = [{ x: 3, y: 4, vx: 40, vy: 0, dmg: 16, src }];
      eng.updateShots(.1);
      assert.deepEqual(hits, covered ? [] : [[16, src]]);
      assert.equal(eng.shots.length, 0);
    }
  }
});

test('Герой не пересекает основание босса, а движение вдоль стены не застревает', () => {
  const boss = { ...enemy('bull', 5, 6), r: .85 };
  const { eng } = arena(boss, 2, 6);
  eng.moveCircle(eng.hero, 6, 0, .25, [boss]);
  assert.ok(Math.abs(eng.hero.x - 3.9) < 1e-7);
  eng.moveCircle(eng.hero, -1, 0, .25, [boss]);
  assert.ok(eng.hero.x < 3);
  eng.pillars = [{ x: 4, y: 5, w: 1, h: 4 }];
  Object.assign(eng.hero, { x: 3.75, y: 6 });
  eng.moveCircle(eng.hero, 0, 2, .25);
  assert.equal(eng.hero.y, 8);
  eng.moveCircle(eng.hero, 4, -.5, .25);
  assert.ok(eng.hero.x <= 3.75 && eng.hero.y < 8);
});

test('Касания не суммируются, учитывают паузу, укрытие и состояние врага', () => {
  const mob = enemy('salt'), elite = { ...enemy('watcher'), elite: true }, boss = enemy('bull');
  const { eng, hits } = arena(mob, 2.7, 6);
  eng.enemies.push(elite, boss); eng.hero.inv = 0.1; eng.updateContact(0.1); assert.deepEqual(hits, []);
  eng.hero.inv = 0; eng.updateContact(0.1); eng.updateContact(0.5);
  eng.updateContact(0.61);
  assert.deepEqual(hits, [[12, 'bossContact'], [12, 'bossContact']]);
  boss.st = 'stun'; eng.updateContact(1.2); assert.deepEqual(hits.at(-1), [8, 'contact']);
  elite.st = 'spawn'; eng.updateContact(1.2); assert.deepEqual(hits.at(-1), [6, 'contact']);
  eng.pillars.push({ x: 2.25, y: 5, w: 0.15, h: 2 }); eng.updateContact(1.2);
  eng.pillars = []; mob.st = 'atk'; eng.updateContact(1.2);
  assert.equal(hits.length, 4);
});


test('Выстрел запоминает тот же угол, что скорость стрелы, во всех квадрантах', () => {
  for (const [dx, dy] of [[0, -2], [-2, 0], [2, 2], [-1, 2]]) {
    const { eng } = arena(enemy(), 6, 6);
    Object.assign(eng, { stats: { dmg: 30, crit: 0, arrowSpeed: 12 }, arrows: [], perks: new Set(), ability: { volley: () => 0 } });
    eng.fire({ x: 6 + dx, y: 6 + dy, id: 1 });
    const [a] = eng.arrows;
    assert.equal(eng.hero.aim, eng.shotAngle);
    assert.ok(Math.abs(Math.atan2(a.vy, a.vx) - eng.shotAngle) < 1e-9);
  }
});


test('Монеты мобов выпадают примерно в 60% случаев при базовой плотности, значения на поле совпадают с наградой', () => {
  for (const kind of ['fight', 'elite']) {
    const p = newProfile(); p.rng = 42; game.bindRng(p);
    let hits = 0;
    for (let i = 0; i < 400; i++) {
      const roll = rollRoom(p, kind, 5, 3, 'salt');
      assert.equal(roll.vis.reduce((a, d) => a + d.coins, 0), roll.r.coins);
      assert.equal(roll.vis.reduce((a, d) => a + d.xp, 0), roll.r.xp);
      hits += roll.vis.filter((d) => d.coins > 0).length;
    }
    assert.ok(Math.abs(hits / 2000 - 0.60) < 0.03);
  }
  const p = newProfile(); assert.equal(rollRoom(p, 'boss', 1, 9, 'salt').r.coins, 70);
});

test('Развилка сохраняет прежние версии и бросает награду один раз на комнату', () => {
  for (const h of [1, 5, 9, 25]) {
    const room = makeRoom(6, h, 'standard', 42);
    assert.equal(room.challengeVersion, 2);
    assert.deepEqual(room.waves.map((wave) => wave.length), [2, 3]);
    assert.ok(room.waves.every((wave) => wave.filter((enemy) => enemy.mod).length === 1));
    assert.equal(makeRoom(6, h, 'standard', 42, true).waves.flat().length, 2);
    assert.equal(makeRoom(6, h, 'standard', 42, false, true).challengeVersion, undefined);
    assert.equal(makeRoom(3, h).challengeVersion, undefined);
  }
  const p = newProfile(); p.rng = 4171; game.bindRng(p);
  const results = [0, 0, 0, 0];
  for (let i = 0; i < 6000; i++) {
    const roll = rollRoom(p, 'elite', i % 2 ? 5 : 9, 6, 'salt', true);
    assert.equal(roll.challengeVersion, 2);
    assert.ok(!Object.hasOwn(roll.r, 'ore'));
    assert.equal(roll.r.coins, 20);
    assert.ok(roll.r.items.length <= 1);
    results[roll.r.items[0]?.q ?? 0]++;
    assert.equal(roll.vis.reduce((a, d) => a + d.coins, 0), roll.r.coins);
  }
  assert.ok(results[0] / 6000 > 0.67 && results[0] / 6000 < 0.73);
  assert.equal(results[1], 0);
  assert.ok(results[2] / 6000 > 0.24 && results[2] / 6000 < 0.30);
  assert.ok(results[3] / 6000 > 0.023 && results[3] / 6000 < 0.037);
});

test('При выпадении добычи в бою создаются иконки без текста монет и опыта', async () => {
  const { RELICS, RELIC_RARITIES } = await relicModule;
  const mob = enemy('salt', 3, 4);
  const { eng } = arena(mob, 6, 12);
  const relic = RELICS[0];
  eng.drops = []; eng.fx = [];
  eng.dropQueue = [{ coins: 12, xp: 7, gear: [{ base: 'bow', q: 2 }, { base: 'bear_ring', q: 1 }], relic: { id: relic.id, amount: 2 } }];
  eng.spawnDrops(mob);
  assert.deepEqual(eng.fx, []);
  assert.deepEqual(eng.drops.map(({ art }) => art), [
    { kind: 'gear', base: 'bow', q: 2 }, { kind: 'gear', base: 'bear_ring', q: 1 },
    { kind: 'relic', tier: relic.tier, icon: relic.icon, color: RELIC_RARITIES[relic.tier].color },
  ]);
  assert.equal(new Set(eng.drops.map(({ x }) => x)).size, 3);
  eng.dropQueue = [{ coins: 2, xp: 3 }]; eng.spawnDrops(mob);
  assert.equal(eng.drops.length, 3); assert.deepEqual(eng.fx, []);
});

test('Развилка вызывает подкрепление до зачистки и даёт время уйти из обвала', () => {
  const { eng, hits } = arena({ ...enemy('watcher', 3, 4), elite: true }, 6, 12);
  Object.assign(eng, { spec: makeRoom(6, 1), waveIdx: 1, junctionClock: 0, pulseClock: 4, fx: [], hazards: [], sound: false });
  let spawned = false;
  eng.spawnWave = () => { eng.waveIdx++; spawned = true; };
  eng.updateJunction(4.1);
  assert.equal(spawned, true);
  assert.equal(eng.enemies.length, 1);
  assert.equal(eng.hazards[0].src, 'junctionPulse');
  eng.updateHazards(0.65); assert.deepEqual(hits, []);
  eng.hero.x += 2.1;
  eng.updateHazards(0.6); assert.deepEqual(hits, []);
  eng.updateJunction(3.3);
  eng.updateHazards(1.2); assert.deepEqual(hits, [[25, 'junctionPulse']]);
});

test('Моб и крупный босс обходят широкую опору, не проходя сквозь неё', () => {
  for (const type of ['salt', 'bell']) {
    const e = { ...enemy(type, 2, 6), r: type === 'bell' ? 0.85 : 0.36 };
    const pillar = { x: 4, y: 3.5, w: 2, h: 5 };
    const { eng } = arena(e, 9, 6, [pillar]);
    for (let i = 0; i < 530; i++) {
      eng.steer(e, 9, 6, 2.2, 1 / 60);
      assert.ok(!eng.inPillar(e.x, e.y, e.r));
    }
    assert.ok(e.x > 6 + e.r && Math.abs(Math.hypot(e.x - 9, e.y - 6) - (e.r + .34)) < .001, JSON.stringify(e));
  }
});

test('Поздние боссы: переход после удара, парные корни и ложный рывок', () => {
  for (const [type,horizon] of [['bell',22],['mother',18],['bull',98]]) {
    const e = { ...enemy(type,2,3), hp:100,max:100,charges:1,attacks:0,back:false };
    const { eng } = arena(e,2,12);
    Object.assign(eng,{ spec:{horizon,route:'standard'}, roomClock:0, enemies:[e], hazards:[], delayed:[], roomRandom:()=>.3, sound:false });
    eng.position(e,0,1,9,1/60);
    assert.ok(eng.hazards.every(z=>z.t>=1.2));
    if(type==='bell') {
      assert.equal(eng.safe.next,0); assert.equal(eng.safe.x,3);
      eng.hero.x=4.5; eng.updateHazards(1.41); eng.delayed[0].fn();
      assert.equal(eng.safe.x,0); assert.ok(eng.hazards.every(z=>z.x!==0));
      assert.ok(eng.hazards.some(z=>z.x===3 && z.t>=1.3));
    } else if(type==='mother') {
      assert.equal(eng.hazards.length,2); assert.notEqual(eng.hazards[0].x,eng.hazards[1].x);
    } else {
      assert.equal(eng.hazards[0].src,'bullFeint'); assert.equal(e.charges,2);
    }
  }
});

test('Бронтар движется, заставляет покинуть прежнюю полосу и фиксирует цель молота', () => {
  const e = { ...enemy('bell', 2, 3), hp: 1000, max: 1000, r: 0.85 };
  const { eng, hits } = arena(e, 2, 12);
  Object.assign(eng, { hazards: [], roomRandom: () => 0.3, sound: false });
  eng.position(e, 0, 1, 9, 1 / 60);
  assert.ok(e.y > 3); assert.equal(eng.safe.x, 3); assert.equal(eng.hazards[0].x, 0);
  eng.updateHazards(1.26); assert.deepEqual(hits, [[22, 'bellToll']]);
  eng.hazards = []; eng.hero.x = 4; eng.position(e, 0, 1, 9, 1 / 60);
  assert.equal(eng.hazards[0].src, 'bellHammer'); assert.equal(eng.hazards[0].x, 4);
  eng.hero.y -= 2.5; eng.updateHazards(1); assert.equal(hits.length, 1);
});

test('Открытия сохраняются, но уведомления о талантах и уровнях удаляются', () => {
  const p = restore(newProfile()); p.maxHorizon = 12; const b = milestones(p);
  p.maxHorizon = 13; p.level = 2; p.flags.forge = true;
  assert.deepEqual(collectNotices(p, b).map((n) => n.key), ['forge', 'atlas']);
  const prior = milestones(p); p.level = 3; assert.deepEqual(collectNotices(p, prior), []);
  p.notices.push({ key: 'level:2' }, { key: 'talent:str' }, { key: 'book:mark' });
  assert.deepEqual(restore(p).notices.map((n) => n.key), ['forge', 'atlas']);
  assert.deepEqual(collectNotices(p, milestones(p)), []);
});


test('Сила и Запас сил дают 5% и не начисляются повторно', () => {
  const engine = Object.assign(Object.create(Engine.prototype), {
    balance: combatBalance(),
    stats: { dmg: 40 }, hero: { hp: 80, max: 120 }, perks: new Set(),
  });
  engine.addPerk('force'); engine.addPerk('vitality'); engine.addPerk('vitality');
  assert.equal(engine.attackPower(), 42);
  assert.equal(engine.hero.max, 126);
  assert.equal(engine.hero.hp, 86);
});

test('Опыт идёт только видам из сохранённого комплекта, без удвоения и без повторной выдачи', () => {
  const p = newProfile(); p.rng = 123; game.bindRng(p);
  const boss = rollRoom(p, 'boss', 1, 9, 'salt');
  const base = p.items[0].base;
  const other = game.BASES.find((entry) => entry.slot === 'weapon' && entry.id !== base).id;
  p.items.push({ ...p.items[0], id: 'other', base: other });
  p.equip.weapon = 'other';
  p.run = { h: 1, node: 9, route: 'standard', roll: boss, total: emptyReward(), gearBases: [base, base] };
  const q = restore(p);
  const loot = game.finishFloor(q, q.run.roll, 1, q.activeHero, 1);
  assert.ok(loot && !Object.hasOwn(loot, 'gearXp'));
  assert.equal(game.gearProgress(q, other).xp, 0);
  assert.equal(game.finishFloor(q, boss, 1, q.activeHero, 1), null);
  assert.equal(game.gearProgress(q, base).xp, 4);
  assert.equal(game.gearClearXp(99, 'epic'), 22);
  assert.ok(!Object.hasOwn(boss.r, 'ore'));
});

test('Миграция один раз компенсирует материалы включая страницы, и сохраняет ожидающую добычу', () => {
  const p = newProfile(); p.pages = 8; p.rng = 123;
  p.books = { mark: { rank: 3 } }; p.school = 'mark'; p.flags.firstBook = true;
  delete p.gearProgressVersion;
  p.gearProgress = { [p.items[0].base]: { level: 2, xp: 120 } };
  p.items[0].epic = 'guard'; p.items[0].cond = true;
  const item = { ...p.items[0] };
  Object.assign(p.items[0], { sharp: 3, dust: 12 });
  const pending = rollRoom(p, 'boss', 1, 9, 'salt');
  pending.r = { ...emptyReward(), ore: 4, pages: 1, horns: 1, dust: 2, scrolls: 1 };
  pending.eff.learn = 'mark'; pending.eff.firstBook = true;
  pending.r.notes = ['Навык «Серия» изучен'];
  pending.vis = [{ coins: 0, ore: 4, xp: 75, extra: 'mat' }, { xp: 0, coins: 0, extra: 'page' }];
  const deferred = rollRoom(p, 'normal', 1, 1, 'salt');
  deferred.r = { ...emptyReward(), dust: 1, seals: 1 };
  Object.assign(p, { ore: 2, dust: 1, scrolls: 2, seals: 1, horns: 1, leaves: 2, tongues: 3, blueprints: ['salt'], notices: [{ key: 'blueprint:salt' }],
    run: { route: 'ricochet', schoolBuild: { id: 'mark', power: 50 }, roll: pending, pending: [{ node: 1, roll: deferred }], total: { ...emptyReward(), horns: 2, dust: 4 } } });
  const q = restore(p);
  assert.deepEqual(q.coins, 655);
  assert.deepEqual(q.items[0], item);
  assert.deepEqual(q.notices, []);
  assert.ok(!('horns' in q) && !('blueprints' in q));
  assert.deepEqual(q.run.roll.r.coins, 210);
  assert.equal(q.run.roll.vis[0].extra, undefined);
  assert.equal(q.run.roll.vis[1].extra, undefined);
  assert.ok(!('schoolBuild' in q.run) && !('school' in q) && !('books' in q));
  assert.ok(!('firstBook' in q.flags) && !('learn' in q.run.roll.eff));
  assert.deepEqual(q.run.roll.r.notes, []);
  assert.equal(q.run.pending[0].roll.r.coins, 155);
  assert.deepEqual(game.gearProgress(q, item.base), { level: 12, xp: 252 });
  for (const obj of [q, q.run.roll.r, q.run.pending[0].roll.r, q.run.total])
    for (const key of ['dust', 'scrolls', 'seals', 'ore', 'pages']) assert.ok(!Object.hasOwn(obj, key));
  let raw = JSON.stringify(p);
  const storage = globalThis.localStorage;
  globalThis.localStorage = { getItem: () => raw, setItem: (_, value) => { raw = value; } };
  try {
    const loaded = game.loadProfile();
    assert.deepEqual(loaded, q);
    game.saveProfile(loaded);
    assert.deepEqual(game.loadProfile(), loaded);
  } finally {
    if (storage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = storage;
  }
  assert.deepEqual(q.run.total.coins, 120);
  assert.deepEqual(restore(q), q);
  commitRoom(q, q.run.roll, q.activeHero);
  commitRoom(q, q.run.roll, q.activeHero);
  assert.deepEqual(q.coins, 865);
});

test('Боссы не выдают легендарные вещи на любом этаже и сложности', () => {
  const p = newProfile(); p.rng = 6651; game.bindRng(p);
  for (const route of ['standard', 'heroic', 'epic', 'ricochet', 'siege']) {
    for (const [depth, biome] of [[1, 'salt'], [16, 'archive'], [99, 'bronze']]) {
      const expected = game.floorLoot(depth, route).boss;
      for (let i = 0; i < 150; i++) {
        const { r, vis } = rollRoom(p, 'boss', 1, 9, biome, false, depth, route);
        assert.ok(Math.abs(r.coins - expected.coins) < 1);
        assert.ok(r.items.length >= 1 && r.items.length <= 2);
        assert.ok(r.items.every((item) => item.q <= 3));
        assert.deepEqual(vis[0].gear, r.items.map(({ base, q }) => ({ base, q })));
      }
    }
  }
});

test('Старый поход теряет только невыданный трофей, полученная экипировка сохраняется', () => {
  const p = newProfile(); game.bindRng(p);
  const boss = rollRoom(p, 'boss', 1, 9, 'salt');
  const retained = JSON.parse(JSON.stringify(boss.r.items[0]));
  const owned = { ...JSON.parse(JSON.stringify(p.items[0])), id: 'owned-trophy', q: 4, named: 'Соляной заряд' };
  p.items.push(owned);
  boss.r.items.push({ ...owned, id: 'pending-trophy' });
  boss.r.notes.push('Именной трофей: Рог-оберег!');
  delete boss.vis[0].gear; boss.vis[0].item = 4; boss.eff.pity = 'hit';
  Object.assign(p, { pity: 23, contract: 'wall', cProg: {}, records: 1, patterns: [], run: { h: 1, node: 9, roll: boss, total: emptyReward() } });
  const q = restore(p);
  assert.ok(['pity', 'contract', 'cProg', 'records', 'patterns'].every((key) => !(key in q)));
  assert.deepEqual(q.items.at(-1), owned);
  assert.deepEqual(q.run.roll.r.items, [retained]);
  assert.deepEqual(q.run.roll.vis[0].gear, [{ base: retained.base, q: retained.q }]);
  assert.ok(!('pity' in q.run.roll.eff));
  const reward = game.finishFloor(q, q.run.roll, 1, q.activeHero, 1);
  assert.deepEqual(reward.items, [{...retained,isNew:true}]);
  assert.deepEqual(q.items.filter((item) => item.q >= 4), [owned]);
  assert.ok(reward.notes.every((note) => !note.startsWith('Именной трофей:')));
});

test('Добыча содержит пять типов снаряжения без комплектов', () => {
  const p = newProfile(); game.bindRng(p);
  const slots = new Set();
  for (let i = 0; i < 500; i++) {
    const item = game.genItem(p, 'boss', 3, 'salt');
    assert.equal(item.set, undefined);
    slots.add(game.baseOf(item.base).slot);
  }
  assert.deepEqual([...slots].sort(), [...game.SLOTS].sort());
});

test('Улучшение в кузнице доступно только для надетых предметов, включая оба кольца', () => {
  const p = newProfile();
  const weapon = p.items.find((item) => item.id === p.equip.weapon);
  const ringBase = game.BASES.find((base) => base.slot === 'ring').id;
  const ring = { ...weapon, id: 'forge-ring', base: ringBase };
  const secondRing = { ...ring, id: 'forge-ring-2', q: 3 };
  p.items.push(ring, secondRing);
  p.equip.ring = ring.id;
  p.equip.ring2 = secondRing.id;
  assert.ok(game.equippedGearItems(p).includes(ring));
  assert.ok(game.equippedGearItems(p).includes(secondRing));
  assert.equal(game.equippedGearBases(p).filter((base) => base === ringBase).length, 1);
  for (const slot of game.EQUIP_SLOTS) p.equip[slot] = null;
  assert.deepEqual(game.equippedGearItems(p), []);
  p.gearProgress = { [weapon.base]: { level: 0, xp: 10 } };
  p.coins = 70;
  assert.match(game.upgradeGear(p, weapon.base), /надень/);
  assert.equal(p.coins, 70);
  assert.equal(game.gearProgress(p, weapon.base).level, 0);
  p.equip.weapon = weapon.id;
  assert.deepEqual(game.equippedGearItems(p), [weapon]);
  assert.equal(game.upgradeGear(p, weapon.base), null);
});

test('100 уровней, +1% к базовой атаке за уровень и общий опыт для всех редкостей', () => {
  const p = newProfile(); const item = p.items[0];
  const upgrades = game.GEAR_UPGRADES;
  assert.equal(upgrades.length, 100);
  upgrades.forEach(({ xp, coins }, i) => {
    assert.equal(xp, (i + 1) * (i + 10));
    assert.equal(coins, 70 + 7 * i + Math.floor(i * i / 20));
  });
  const fastest = Math.max(...['standard', 'heroic', 'epic'].flatMap((route) =>
    Array.from({ length: 99 }, (_, i) => game.gearClearXp(i + 1, route))));
  const clears = Math.ceil(upgrades.at(-1).xp / fastest);
  assert.equal(clears, 496);
  assert.equal(clears * 3 / 60, 24.8);
  const baseline = game.heroStats(p).dmg;
  p.gearProgress = { [item.base]: { level: 0, xp: 9 } };
  p.coins = 69;
  assert.match(game.upgradeGear(p, item.base), /опыта/);
  p.gearProgress[item.base].xp = 10;
  assert.match(game.upgradeGear(p, item.base), /монет/);
  assert.equal(p.coins, 69);
  p.coins = 70;
  assert.equal(game.upgradeGear(p, item.base), null);
  assert.equal(p.coins, 0);
  assert.ok(Math.abs(game.heroStats(p).dmg / baseline - 1.01) < 1e-9);
  p.items.push({ ...item, id: 'rare-copy', q: 3 });
  assert.deepEqual(game.gearProgress(restore(p), p.items.at(-1).base), { level: 1, xp: 10 });
  Object.assign(p.gearProgress[item.base], { level: 99, xp: 10900 });
  p.coins = upgrades.at(-1).coins;
  assert.equal(game.upgradeGear(p, item.base), null);
  assert.deepEqual(game.gearProgress(restore(p), item.base), { level: 100, xp: 10900 });
  assert.match(game.upgradeGear(p, item.base), /максим/i);
  assert.equal(p.coins, 0);
});

test('Фланговая волна ограничена пятью активными врагами, старые комнаты воспроизводятся', () => {
  assert.deepEqual(makeRoom(1, 1), makeRoom(1, 1, 'standard', 0, false, false, true));
  const spec = makeRoom(7, 17, 'standard', 42);
  assert.deepEqual(spec.waves.map((w) => w.length), [4, 3]);
  assert.ok(spec.waves[0].some((e) => e.type === 'binder'));
  assert.deepEqual(makeRoom(7, 5, 'standard', 42, false, false, true).waves.map((w) => w.length), [3, 2]);
  const { eng } = arena(enemy(), 6, 12, spec.pillars);
  Object.assign(eng, { spec, waveIdx: 1, roomClock: 5.9 });
  eng.enemies.push(enemy('salt', 4, 4));
  eng.spawnWave = () => { eng.waveIdx++; eng.enemies.push(...spec.waves[1]); };
  eng.updateReinforcement(); assert.equal(eng.waveIdx, 1);
  eng.roomClock = 6; eng.updateReinforcement();
  assert.equal(eng.waveIdx, 2);
  assert.equal(eng.enemies.length, 5);
});

test('Морвейна предупреждает о втором веере и трёх метках, затем восстанавливается', () => {
  for (const hp of [90, 39]) {
    const e = { ...enemy('mother', 6, 4), hp, max: 100, id: 1, charges: 0 };
    const { eng } = arena(e, 6, 10);
    Object.assign(eng, { roomClock: 0, hazards: [], delayed: [], shots: [] });
    eng.position(e, 0, 1, 6, 1 / 60);
    assert.equal(e.st, 'sig'); assert.ok(e.t >= 0.9); assert.equal(eng.shots.length, 0);
    eng.release(e, 1); assert.equal(eng.shots.length, 5);
    if (hp < 40) {
      assert.equal(e.st, 'sig'); assert.ok(e.t >= 0.6);
      eng.release(e, 1); assert.equal(eng.shots.length, 10);
    }
    assert.equal(e.st, 'rec'); assert.ok(e.t >= 1);
    e.cd = 0; e.st = 'pos'; eng.position(e, 0, 1, 6, 1 / 60);
    assert.equal(eng.delayed.length, hp < 40 ? 2 : 1);
    eng.delayed.forEach(({ fn }, i) => { eng.hero.x += 1.7; fn(); assert.equal(eng.hazards[i + 1].x, eng.hero.x); });
    assert.ok(eng.hazards.every((h) => h.t >= 0.9));
    assert.ok(e.t - eng.delayed.at(-1).t - eng.hazards[0].t >= 1.2);
  }
});


test('Цель не меняется от сближения другого врага и выбирается заново после движения', () => {
  const a = { ...enemy('salt', 6, 8), id: 1, hp: 60 };
  const b = { ...enemy('moth', 10, 9), id: 2, hp: 45 };
  const { eng } = arena(a, 6, 11);
  const p = newProfile();
  Object.assign(eng, { stats: game.heroStats(p), perks: new Set(), ability: { tick() {}, walk() {} }, nova: [], zaps: [], parts: [], hazards: [], delayed: [],
    roomClock: 0, spec: { waves: [[]] }, waveIdx: 1, shakeT: 0, tempoCd: 0, dodgeCd: 0, releaseT: 0, sound: false, skin: game.skinOf('#ece6da'),
    stick: { on: false, dx: 0, dy: 0 }, updateArrows() {}, updateEnemies() {}, updateShots() {}, updateHazards() {}, updateContact() {}, updateDrops() {} });
  Object.assign(eng.hero, { target: -1, still: 0.05, cd: 8, vx: 0, vy: 0, run: 0, flaskCd: 0 });
  eng.enemies.push(b);
  eng.update(1 / 60); assert.equal(eng.aimEnemy, a);
  b.x = 6; b.y = 10;
  eng.update(1 / 60); assert.equal(eng.aimEnemy, a);
  eng.stick = { on: true, dx: 9, dy: 0 }; eng.update(1 / 60);
  assert.ok(eng.hero.x > 6); assert.equal(eng.aimEnemy, null);
  eng.stick.on = false; eng.update(1 / 60); assert.equal(eng.aimEnemy, b);
  b.hp = 0; eng.update(1 / 60); assert.equal(eng.aimEnemy, a);
});

test('Новые спауны варьируются в одной комнате и соблюдают безопасные дистанции', () => {
  const spec = makeRoom(7, 17, 'standard', 42);
  const { eng } = arena(enemy('salt', 8, 8), 6, 12, spec.pillars);
  eng.laws = [];
  let state = 143;
  eng.spawnRandom = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const positions = new Set();
  const spawn = spec.waves[1][0];
  for (let i = 0; i < 60; i++) {
    const { x, y } = eng.spawnPoint(0.45, spawn.x, spawn.y, 3);
    assert.equal(eng.inPillar(x, y, 0.51), false);
    assert.ok(Math.hypot(x - 6, y - 12) >= 3);
    assert.ok(Math.hypot(x - 8, y - 8) > 1.25);
    positions.add(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  assert.ok(positions.size > 55);
});

test('HUD не перерисовывается при неизменном состоянии', () => {
  const { eng } = arena(enemy(), 6, 10);
  const sent = [];
  Object.assign(eng, { flask: 1, ability: { get meter() { return { charge: 0, active: false }; } }, cb: { onHud: (h) => sent.push(h) } });
  Object.assign(eng.hero, { hp: 100, max: 120, shield: 0, flaskCd: 0 });
  eng.emitHud(); eng.emitHud(); eng.hero.hp -= 2; eng.emitHud();
  assert.deepEqual(sent.map((h) => h.hp), [100, 98]);
});


test('После потери здоровья повторные попадания заблокированы на 1,5 секунды', () => {
  const { eng } = arena(enemy(), 6, 10);
  delete eng.hurt;
  Object.assign(eng, { spec: { horizon: 1 }, stats: { armor: 0 }, perks: new Set(), dmgBy: {}, ability: { defend: () => 0 }, sound: false, shake: false });
  Object.assign(eng.hero, { hp: 100, max: 100, shield: 25 });
  eng.hurt(20, 'moth'); assert.equal(eng.hero.hp, 100); assert.equal(eng.hero.inv, 0);
  eng.hurt(20, 'contact'); assert.equal(eng.hero.hp, 85); assert.equal(eng.hero.inv, 1.5);
  eng.hurt(40, 'root'); assert.equal(eng.hero.hp, 85);
  eng.hero.inv -= 1.49;
  eng.hurt(40, 'watcher'); assert.equal(eng.hero.hp, 85);
  eng.hero.inv = 0;
  eng.hurt(20, 'moth'); assert.equal(eng.hero.hp, 65);
});

test('Ожидающая добыча переживает загрузку, но начисляется только один раз за полный этаж', () => {
  const p = newProfile(); game.bindRng(p);
  const rooms = [rollRoom(p, 'fight', 5, 2, 'salt'), rollRoom(p, 'elite', 2, 3, 'salt')];
  const boss = rollRoom(p, 'boss', 1, 9, 'salt');
  const baseline = [p.coins, p.items.length, p.xp];
  p.run = { h: 1, node: 3, cleared: true, roll: null, total: emptyReward(), pending: rooms.map((roll) => ({ roll, kills: 2 })) };
  const restored = restore(p);
  assert.equal(game.finishFloor(restored, boss, 1, p.activeHero, 1), null);
  assert.deepEqual([restored.coins, restored.items.length, restored.xp], baseline);
  restored.run = null;
  assert.equal(game.finishFloor(restored, boss, 1, p.activeHero, 1), null);
  assert.deepEqual([restored.coins, restored.items.length, restored.xp], baseline);
  p.run.node = 9; p.run.cleared = false; p.run.roll = boss;
  const won = restore(p);
  const loot = game.finishFloor(won, boss, 1, p.activeHero, 1);
  assert.equal(loot.coins, 45 + [...rooms, boss].reduce((sum, r) => sum + r.r.coins, 0));
  for (const [depth, role] of [[1, 'sculptor'], [5, 'ink'], [9, 'chime']]) {
    const room = makeRoom(2, depth, 'epic');
    assert.deepEqual(room.waves.map(w => w.length), [1, 1, 2]);
    assert.equal(room.waves[2][0].role, role);
    assert.equal(makeRoom(4, depth).waves.flat().length, 1);
    assert.equal(makeRoom(5, depth, 'heroic').waves[1][0].mod, 'sealed');
  }
  assert.equal(won.coins, baseline[0] + loot.coins);
  assert.equal(won.items.length, baseline[1] + loot.items.length);
  assert.equal(won.run, null);
  assert.equal(game.finishFloor(won, boss, 1, p.activeHero, 1), null);
});

test('Враг выходит из опоры и добирается до героя, прижатого к противоположной стороне', () => {
  const pillar = { x: 4, y: 4, w: 2, h: 4 };
  for (const start of [2.5, 5, 3.1499]) {
    const mob = { ...enemy('bell', start, 6), r: 0.85 };
    const { eng } = arena(mob, 6.36, 6, [pillar]);
    for (let i = 0; i < 650; i++) {
      eng.steer(mob, 6.36, 6, 2.2, 1 / 60);
      assert.ok(!eng.inPillar(mob.x, mob.y, mob.r));
    }
    assert.ok(mob.x > 6.85 && Math.abs(Math.hypot(mob.x - 6.36, mob.y - 6) - 1.19) < .001, JSON.stringify(mob));
  }
});

test('Два кольца дают независимые бонусы и не дублируют один предмет', () => {
  const p = newProfile();
  const bear = { id: 'bear', base: 'bear_ring', q: 8, props: [], sharp: 0, temper: 0, dust: 0 };
  const wolf = { ...bear, id: 'wolf', base: 'wolf_ring', q: 2 };
  p.items.push(bear, wolf);
  assert.equal(game.toggleEquipment(p, bear, 'ring'), null);
  assert.equal(game.toggleEquipment(p, wolf, 'ring2'), null);
  assert.equal(game.heroStats(p).gear.groundGuard, .07);
  assert.equal(game.heroStats(p).gear.crit, .05);
  assert.equal(game.toggleEquipment(p, bear, 'bracelet'), 'Предмет не подходит к слоту');
  assert.equal(game.toggleEquipment(p, bear, 'ring2'), null);
  assert.equal(p.equip.ring, null);
  assert.equal(p.equip.ring2, bear.id);
  p.equip.ring = bear.id;
  assert.equal(game.heroStats(p).gear.ground, .04);
});

test('Этаж 10: победа на том же этаже открывает следующий режим, но не соседний этаж', () => {
  const p = newProfile();
  p.horizon = p.maxHorizon = 10;
  game.bindRng(p);
  const win = (route, h = 10) => {
    const boss = rollRoom(p, 'boss', 1, 9, game.biomeOf(h), false, h, route);
    p.run = { route, h, node: 9, roll: boss, total: emptyReward() };
    assert.ok(game.finishFloor(p, boss, 1, 'atreus', h));
    assert.equal(game.finishFloor(p, boss, 1, 'atreus', h), null);
  };
  assert.equal(game.routeUnlocked(p, 'heroic', 10), false);
  assert.equal(game.routeUnlocked(p, 'epic', 10), false);
  win('standard');
  assert.equal(p.maxHorizon, 11);
  assert.ok(game.routeUnlocked(p, 'heroic', 10));
  assert.equal(game.routeUnlocked(p, 'heroic', 11), false);
  assert.equal(game.routeUnlocked(p, 'epic', 10), false);
  win('heroic');
  assert.equal(p.maxHorizon, 11);
  assert.ok(game.routeUnlocked(p, 'epic', 10));
  assert.equal(game.routeUnlocked(p, 'epic', 9), false);
  assert.equal(game.routeUnlocked(p, 'epic', 11), false);
  win('epic');
  assert.deepEqual(importProfile(JSON.stringify(p)).routeClears, { standard: [10], heroic: [10], epic: [10] });
});

test('Старое сохранение сохраняет обычные этажи и маршрут начатого похода', () => {
  const p = importProfile(JSON.stringify({ ...newProfile(), maxHorizon: 18, horizon: 16, route: 'siege', routeClears: undefined, run: { h: 16, route: 'siege', perks: [] } }));
  assert.equal(p.route, 'standard');
  assert.equal(p.run.route, 'siege');
  assert.ok(game.routeUnlocked(p, 'heroic', 17));
  assert.equal(game.routeUnlocked(p, 'heroic', 18), false);
  assert.equal(game.routeUnlocked(p, 'epic', 17), false);
});

test('Награды босса возрастают со сложностью', () => {
  const routes = ['standard', 'heroic', 'epic'];
  const p = newProfile();
  game.bindRng(p);
  for (const depth of [1, 10, 25, 45, 99]) {
    const rolls = routes.map((route) => rollRoom(p, 'boss', 1, 9, game.biomeOf(depth), false, depth, route));
    routes.forEach((route, i) => {
      const expected = game.floorLoot(depth, route).boss;
      for (const key of ['coins']) assert.ok(Math.abs(rolls[i].r[key] - expected[key]) < 1);
      if (i > 0) assert.ok(rolls[i].r.coins > rolls[i - 1].r.coins);
    });
    assert.deepEqual(rolls.map(({ r }) => r.xp), [75, 100, 130]);
  }
});

test('Аура ровно у одного врага, переживает повторный вход, у босса здоровье масштабируется один раз', () => {
  const bossHP = [];
  for (const route of ['standard', 'heroic', 'epic']) {
    for (const depth of [1, 10, 25, 99]) for (const node of [1, 3, 6, 9]) {
      const spec = makeRoom(node, depth, route, 42);
      const spawn = () => {
        const { eng } = arena(enemy(), 6, 14);
        Object.assign(eng, { spec, roomRandom: () => .5,
          waveIdx: 0, nextId: 0, enemies: [], laws: [], spawnPoint: () => ({ x: 6, y: 4 }) });
        eng.prepareAura(spec);
        for (const wave of spec.waves) { assert.ok(wave.length); eng.spawnWave(); }
        return eng.enemies;
      };
      const enemies = spawn();
      const aura = enemies.filter((e) => e.aura);
      assert.equal(aura.length, route === 'standard' ? 0 : 1);
      assert.deepEqual(spawn().map((e) => e.aura), enemies.map((e) => e.aura));
      if (depth === 1 && node === 9) bossHP.push(enemies[0].hp);
    }
  }
  assert.ok(bossHP[1] / bossHP[0] > 1.24 && bossHP[1] / bossHP[0] < 1.26);
  assert.ok(bossHP[2] / bossHP[0] > 1.54 && bossHP[2] / bossHP[0] < 1.56);
});

test('Только на Героическом второй боец обходит героя, а босс защищён до конца атаки', () => {
  const front = { ...enemy('salt', 4, 6), hp: 60 };
  const flank = { ...enemy('watcher', 6, 6), hp: 90 };
  const { eng } = arena(front, 6, 10);
  eng.enemies.push(flank);
  const targets = [];
  eng.steer = (_, x, y) => targets.push([x, y]);
  const boss = { ...enemy('bull', 6, 4), aura: true };
  for (const route of ['standard', 'heroic', 'epic']) {
    eng.spec = { route };
    eng.balance = combatBalance(route);
    assert.equal(eng.heroicFlank(front, 0, 1, 4, 1.5, 1 / 30), false);
    assert.equal(eng.heroicFlank(flank, 0, 1, 4, 1.5, 1 / 30), route === 'heroic');
    assert.equal(eng.heroicFlank(flank, 0, 1, 2.6, 1.5, 1 / 30), false);
    for (const st of ['sig', 'atk', 'rec', 'stun']) {
      boss.st = st;
      const armor = (route === 'heroic' && ['sig', 'atk'].includes(st) ? .68 : 1);
      assert.equal(eng.enemyArmor(boss), armor);
    }
  }
  assert.deepEqual(targets, [[8.1, 10]]);
});

test('Эпический моб метит остановку, а босс фиксирует две отдельные позиции', () => {
  const mob = { ...enemy('moth', 6, 5), aura: true, cd: 0 };
  const { eng } = arena(mob, 6, 10);
  Object.assign(eng, { roomClock: 9, hazards: [], delayed: [], balance: combatBalance('epic') });
  for (const route of ['standard', 'heroic']) {
    eng.spec = { route }; eng.hero.still = 1;
    assert.equal(eng.epicTactic(mob), false);
  }
  eng.spec = { route: 'epic' }; eng.hero.still = .64;
  assert.equal(eng.epicTactic(mob), false);
  eng.hero.still = .65;
  assert.equal(eng.epicTactic({ ...mob, aura: false }), false);
  assert.equal(eng.epicTactic(mob), true);
  assert.equal(eng.hazards[0].t, 1);
  mob.cd = 0;
  assert.equal(eng.epicTactic(mob), false);
  const boss = { ...enemy('bell', 6, 5), aura: true, cd: 0 };
  eng.enemies = [boss]; eng.hazards = []; eng.hero.still = 0;
  assert.equal(eng.epicTactic(boss), true);
  const [{ fn, t }] = eng.delayed;
  eng.hero.x = 9; fn();
  assert.deepEqual(eng.hazards.map(({ x, label }) => [x, label]), [[6, '1'], [9, '2']]);
  assert.ok(boss.t - t - eng.hazards[1].t >= .5);
  eng.enemies = []; fn();
  assert.equal(eng.hazards.length, 2);
});


test('Все предметы: характеристики конечны, улучшения не снижают расчётную силу', () => {
  for (const base of game.BASES) {
    const p = newProfile();
    const item = {id: 'check', base: base.id, props: [], q: 0};
    p.items.push(item);
    p.equip[base.slot] = item.id;
    let previous = 0;
    const start = base.id.startsWith('ss-') ? 7 : base.id.startsWith('s-') ? 3 : 0;
    for (const q of weapons.WEAPON_TIERS.slice(start)) {
      item.q = q;
      const stats = game.heroStats(p);
      const score = gearScore(p);
      assert.ok([stats.maxHp,stats.dmg,stats.period,score].every(v => Number.isFinite(v) && v > 0), base.id);
      assert.ok(score >= previous, `${base.id} q=${q}: ${previous} → ${score}`);
      previous = score;
    }
  }
});

test('Оружейный каталог: девять баз, исходные множители и достижимый Хаос', () => {
  const { WEAPONS, WEAPON_TIERS, weaponPower } = weapons;
  const ordinary = Object.keys(WEAPONS).filter((id) => !/^(s|ss)-/.test(id));
  assert.equal(Object.keys(WEAPONS).length, 13);
  assert.equal(ordinary.length, 9);
  for (const id of ['s-0-0', 's-1-0', 's-2-0']) {
    assert.equal(weaponPower(id, 3), 1);
    assert.equal(weaponPower(id, 9), 1.1);
    assert.equal(weaponPower(id, 11), id === 's-2-0' ? 1.1 : 1.1 * 1.15);
  }
  assert.equal(weaponPower('s-2-0', 14), 1.2 * 1.15);
  assert.equal(weaponPower('ss-weapon', 8), 1.15);
  assert.equal(weaponPower('ss-weapon', 10), 1.30);
  assert.equal(weaponPower('ss-weapon', 12), 1.30 * 1.12);
  assert.deepEqual(ordinary.map((id) => WEAPONS[id].atk), [1, 1.55, .8, 1, 1.2, 1.45, 1.5, 1.5, .8]);
  assert.deepEqual(ordinary.map((id) => WEAPONS[id].rate), [1.10, .70, 1.5, 1.15, .95, .81, .70, .72, .91]);
  for (const id of ordinary) {
    const p = newProfile();
    assert.equal(game.baseOf(id).period, .75 / WEAPONS[id].rate);
    const item = { id: 'weapon', base: id, q: 3, props: ['crit', 'range'], temper: 2, sharp: 4, dust: 0 };
    p.items.push(item);
    p.maxHorizon = 40; delete p.gearProgressVersion;
    p.specialStones = 380;
    const requirements = [[3, 2, true, 0], [6, 2, true, 0], [4, 1, false, 0], [7, 1, true, 0], [7, 1, false, 0], [7, 1, false, 0], [8, 1, true, 10], [8, 1, false, 20], [8, 1, false, 50], [8, 1, true, 100], [8, 1, true, 200]];
    for (const [i, q] of WEAPON_TIERS.slice(4).entries()) {
      const [materialQ, count, same, stones] = requirements[i];
      assert.deepEqual(game.fusionRule(item), { next: q, q: materialQ, count, same, stones });
      const material = { ...item, q: materialQ, sharp: 0, temper: 0 };
      const candidates = Array.from({ length: count }, (_, j) => ({ ...material, id: `copy-${i}-${j}`, base: same ? id : 'iron_locket' }));
      const wrong = { ...material, id: 'wrong', base: 'iron_locket', q: same ? materialQ : 1 };
      p.items.push(...candidates, wrong);
      const ids = candidates.map(({ id }) => id);
      assert.ok('error' in game.fuseItem(p, item.id, ids.slice(1)));
      assert.ok('error' in game.fuseItem(p, item.id, [ids[0], ids[0]]));
      assert.ok('error' in game.fuseItem(p, item.id, [wrong.id, ...ids.slice(1)]));
      const available = p.specialStones;
      if (stones) {
        p.specialStones = stones - 1;
        const snapshot = JSON.stringify(p);
        assert.match(game.fuseItem(p, item.id, ids).error, /камней/);
        assert.equal(JSON.stringify(p), snapshot);
        p.specialStones = available;
      }
      assert.equal(game.fuseItem(p, item.id, ids).item, item);
      assert.equal(item.q, q);
      assert.equal(p.specialStones, available - stones);
      assert.ok(!p.items.some(({ id }) => ids.includes(id)));
      p.items = p.items.filter(({ id }) => id !== wrong.id);
    }
    assert.equal(p.specialStones, 0);
    p.equip.weapon = item.id;
    assert.equal(game.nextItemQuality(item), undefined);
    const expected = 1.05 ** 2 * (1 + WEAPONS[id].titan) * 1.10 ** 2 * (id === 'demon' ? 1.18 : 1);
    assert.ok(Math.abs(weaponPower(id, item.q) - expected) < 1e-12);
    const restored = importProfile(JSON.stringify(p));
    assert.equal(game.heroStats(restored).weapon, id);
    assert.equal(game.heroStats(restored).weaponRank, 14);
    assert.deepEqual([item.sharp, game.gearProgress(restored, item.base).level, item.props, item.set], [4, 14, ['crit', 'range'], undefined]);
  }
  assert.equal(game.nextItemQuality({ base: 'golden_chestplate', q: 3 }), 6);
  assert.equal(game.nextItemQuality({ base: 'bow', named: 'trophy', q: 4 }), 5);
});

test('Бумеранг: два прохода, одна цель не срабатывает дважды на проходе', () => {
  for (const rank of [0, 3, 5, 7, 9, 13, 14]) {
    const e = combatFixture(), hits = [];
    Object.assign(e.stats, { weapon: 'boomerang', weaponRank: rank, range: 6, arrowSpeed: 15 });
    e.enemies = [arrowTarget(1, 5, 6), arrowTarget(2, 7, 6)];
    e.arrows = [{ x: 3.1, y: 6, vx: 15, vy: 0, dist: 0, dmg: 80, ranged: 0, pierce: 0, hit: new Set() }];
    e.hitEnemy = (enemy, arrow) => hits.push([enemy.id, arrow.dmg, arrow.ranged]);
    for (let i = 0; i < 100; i++) e.updateArrows(1 / 60);
    assert.deepEqual(hits.map(h => h[0]), [1, 2, 2, 1]);
    assert.equal(e.arrows.length, 0);
    assert.equal(hits[2][2], 1);
    if (!rank) assert.ok(Math.abs(hits[2][1] - 53.6) < .001);
  }
});

test('Сила бури: накопление и предел урона при чередовании движения и выстрелов', () => {
  const { addCrossbowCharge, crossbowMultiplier, CROSSBOW_CHARGE_TIME, WEAPONS } = weapons;
  assert.equal(addCrossbowCharge(1.54, .15), 1.55);
  assert.equal(addCrossbowCharge(0, .85), .85);
  for (const [rank, multiplier] of [[0,1.36],[6,1.36],[7,1.42],[12,1.42],[13,1.48],[14,1.48]]) {
    assert.equal(crossbowMultiplier(rank), multiplier);
    for (const [movement, expected] of [[0,0],[.4,30],[.88,60],[1.55,120]]) {
      let charge = 0, hits = 0;
      for (let shot = 0; shot < 120; shot++) {
        charge = addCrossbowCharge(charge, movement);
        if (charge >= CROSSBOW_CHARGE_TIME) { hits++; charge = 0; }
      }
      assert.equal(hits, expected);
      const {atk, rate} = WEAPONS.crossbow;
      const relative = atk * .75 * (1 + (multiplier - 1) * hits / 120) / Math.max(.75 / rate, movement + .12);
      assert.ok(relative < 1.36);
    }
  }
});

test('Арбалет расходует заряд, посох наводится, копьё и меч меняют поведение с редкостью', () => {
  function fire(weapon, weaponRank = 0, still = 0, split = false) {
    const t = { ...enemy('salt', 7.8, 6), id: 1, hp: 50, max: 50 };
    const { eng } = arena(t, 6, 6);
    eng.hero.still = still; eng.hero.hp = eng.hero.max = 100;
    Object.assign(eng, { stats: { weapon, weaponRank, dmg: 30, crit: 0, arrowSpeed: 12 }, arrows: [], perks: new Set(), ability: { volley: () => 0 }, roomClock: 2 });
    const hits = [];
    eng.hitEnemy = (_enemy, hit) => hits.push(hit);
    eng.fire(t);
    if (split) { eng.perks.add('split'); eng.perks.add('pierce'); }
    if (weapon === 'crossbow') eng.arsenal.charge = weapons.CROSSBOW_CHARGE_TIME;
    eng.fire(t); eng.fire(t);
    return [...eng.arrows, ...hits];
  }
  const bolts = fire('crossbow', 2);
  assert.deepEqual(bolts.map(a => [a.dmg.toFixed(1), a.pierce]), [['30.0', 0], ['40.8', 1], ['30.0', 0]]);
  const [main, secondary] = fire('crossbow', 2, 0, true).slice(1, 3);
  assert.deepEqual([main.chargedShot, secondary.chargedShot, main.pierce, secondary.pierce], [true, false, 2, 1]);
  assert.ok(Math.abs(secondary.dmg - 19.5) < 1e-6);
  assert.ok(fire('staff').every((a) => a.homing));
  assert.ok(fire('spear').every((a) => a.passesCover));
  assert.ok(fire('spear', 5).every((a) => a.bounce === 2 && a.passesCover));
  assert.ok(fire('sword', 0).every((a) => a.dmg === 36));
  assert.ok(fire('sword', 0, 1).every((a) => a.dmg === 39));
  assert.ok(fire('sword', 1, 1).every((a) => a.melee && a.pierce === 1));
});


test('Демонический клинок бьёт по всем открытым целям в полукруге и стреляет только на дистанции', () => {
  const target = arrowTarget(1, 7.8, 6);
  const side = arrowTarget(2, 6, 7.9);
  const rear = arrowTarget(3, 5.9, 6);
  const far = arrowTarget(4, 8.3, 6);
  const covered = arrowTarget(5, 6.8, 4.9);
  const spawning = { ...arrowTarget(6, 6.5, 6), st: 'spawn' };
  const targets = [side, covered, far, rear, target, spawning];
  const eng = arrowEngine([], targets);
  Object.assign(eng, {
    hero: { x: 6, y: 6, hp: 100, max: 100 },
    ability: { volley: () => 0 },
    stats: { weapon: 'demon', crit: 0, arrowSpeed: 12 },
    pillars: [{ x: 6.3, y: 5.3, w: .3, h: .3 }],
  });
  const hits = [];
  eng.hitEnemy = (e, attack) => hits.push([e.id, attack.hit.size, attack.melee]);
  eng.fire(target);
  assert.deepEqual(hits, [[1, 1, true], [2, 2, true]]);
  assert.equal(eng.arrows.length, 0);
  assert.equal(eng.meleeFx[0].kind, 'demon');
  eng.fire(far);
  assert.equal(eng.arrows.length, 1);
  assert.equal(eng.arrows[0].melee, false);
});

test('Направленные усиления складываются в одно ближнее попадание и не создают снарядов', () => {
  const front = arrowTarget(1, 7.5, 6);
  const rear = arrowTarget(2, 4.5, 6);
  const far = arrowTarget(3, 9, 6);
  const eng = arrowEngine(['diagonalArrow', 'sideArrow', 'rearArrow', 'multishot'], [front, rear, far]);
  Object.assign(eng, {
    hero: { x: 6, y: 6, hp: 100, max: 100 }, ability: { volley: () => 0 },
    stats: { weapon: 'demon', crit: 0, arrowSpeed: 12 }, attackPower: () => 150,
  });
  const hits = [];
  eng.hitEnemy = (e, attack) => hits.push([e.id, Math.round(attack.dmg * 100) / 100]);
  eng.fire(front);
  assert.deepEqual(hits, [[1, 595.7], [2, 286.75]]);
  assert.equal(eng.arrows.length, 0);
  assert.equal(eng.repeats?.length ?? 0, 0);
  assert.deepEqual(eng.meleeFx.map(({ angle }) => angle), [0, -Math.PI / 4, Math.PI / 4, -Math.PI / 2, Math.PI / 2, Math.PI]);
  eng.fire(far);
  assert.equal(eng.arrows.length, 6);
  assert.equal(eng.repeats.length, 1);
  assert.equal(eng.meleeFx.length, 6);
});

test('Сохранение переносит старые вещи, слоты и ожидающую награду без сброса прогресса', () => {
  const p = newProfile();
  p.maxHorizon = 12;
  p.equip = { weapon: p.items[0].id, armor: p.items[1].id, boots: 'boots-old', amulet: 'amulet-old', ring: 'ring-old' };
  delete p.gearProgressVersion;
  Object.assign(p.items[1], { base: 'jacket', set: 'hunter', q: 3, sharp: 3, temper: 1, cond: true, epic: 'toll' });
  for (const base of ['boots', 'amulet', 'ring']) p.items.push({ ...p.items[1], id: `${base}-old`, base, sharp: 0 });
  const reward = { ...emptyReward(), items: [{ ...p.items[2], id: 'reward' }] };
  p.run = { h: 12, roll: { r: reward, vis: [] }, total: reward, pending: [{ roll: { r: reward } }] };
  const saved = importProfile(JSON.stringify(p));
  assert.equal(saved.maxHorizon, 12);
  assert.equal(saved.equip.bracelet, 'boots-old');
  assert.equal(saved.equip.ring2, null);
  assert.equal(saved.equip.boots, undefined);
  assert.deepEqual(saved.items.slice(1).map(({ base }) => base), ['golden_chestplate', 'shield_bracelet', 'iron_locket', 'bear_ring']);
  assert.deepEqual([saved.items[1].sharp, game.gearProgress(saved, saved.items[1].base).level, saved.items[1].epic], [undefined, 9, undefined]);
  for (const item of [...saved.items, saved.run.roll.r.items[0], saved.run.total.items[0], saved.run.pending[0].roll.r.items[0]]) assert.equal(item.set, undefined);
  assert.equal(saved.run.pending[0].roll.r.items[0].base, 'shield_bracelet');
});

test('Прогноз объединения не меняет сохранение и совпадает с гарантированным результатом', () => {
  const p = newProfile();
  const item = { id: 'fusion-base', base: 'bow', q: 2, props: ['range', 'crit'], sharp: 2, temper: 1, dust: 0 };
  p.items.push(item, { ...item, id: 'fusion-a', sharp: 0, temper: 0 }, { ...item, id: 'fusion-b', sharp: 0, temper: 0 });
  const snapshot = JSON.stringify(p);
  const preview = game.previewFusion(p, item);
  assert.equal(JSON.stringify(p), snapshot);
  assert.ok(preview.after.critPower > preview.before.critPower);
  assert.equal(preview.randomCount, 0);
  assert.ok(!preview.effects.some((effect) => effect.includes('случайный эпический эффект')));
  const result = game.fuseItem(p, item.id, ['fusion-a', 'fusion-b']);
  assert.ok(result.item);
  p.equip.weapon = item.id;
  assert.equal(game.heroStats(p).critPower, preview.after.critPower);
  assert.equal(game.heroStats(p).dmg, preview.after.dmg);
});

test('Прогноз показывает возможные свойства, эффект брони и вторую надпись', () => {
  const p = newProfile();
  const item = { id: 'fusion-test', base: 'golden_chestplate', q: 0, props: [], sharp: 0, temper: 0, dust: 0 };
  const random = game.previewFusion(p, item);
  assert.equal(random.randomCount, 1);
  assert.deepEqual(random.pool, game.SLOT_PROPS.armor);
  const epic = game.previewFusion(p, { ...item, q: 2, props: ['hp', 'armor'] });
  assert.ok(epic.effects.some((effect) => effect.includes('поджигает')));
  const trophy = game.previewFusion(p, { ...item, base: 'bow', q: 4, named: 'Глухая медь' });
  assert.ok(trophy.effects.some((effect) => effect.includes('Обратный звон')));
  assert.equal(game.previewFusion(p, { ...item, q: 15 }), null);
});

test('Добыча плавно растёт на этажах 1–99 на всех сложностях', () => {
  for (const route of ['standard', 'heroic', 'epic']) {
    for (let depth = 2; depth <= 99; depth++) {
      const prev = game.floorLoot(depth - 1, route), now = game.floorLoot(depth, route);
      for (const source of Object.keys(now)) for (const [key, value] of Object.entries(now[source])) {
        assert.ok(value >= prev[source][key], `${depth} ${route} ${source}.${key}`);
        if (key.endsWith('Chance')) assert.ok(value <= 1);
      }
      for (const type of ['enemy', 'elite', 'boss']) {
        const weights = game.gearQualityWeights(type, depth);
        const before = game.gearQualityWeights(type, depth - 1);
        assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 100) < 1e-8);
        assert.ok(weights[2] + weights[3] > before[2] + before[3]);
        assert.ok(weights[3] > before[3]);
      }
      assert.ok(now.boss.coins > prev.boss.coins);
      assert.ok(now.boss.extraGearChance > prev.boss.extraGearChance);
    }
  }
});

test('Реликвии изменяют нужный параметр, а не постоянную атаку или здоровье', () => {
  const { RELIC_BY_ID, relicEffects } = relicModule;
  for (const [id, key] of Object.entries({ 'holy-water': 'afterHeart', 'smilling-mask': 'afterCrit',
    'unmerciful-mask': 'afterKill', 'shiny-gemmed-belt': 'afterHit', 'healing-potion': 'heartDrop',
    'princess-teddy-bear': 'gearDrop', 'healing-grail': 'redHeal' })) {
    assert.equal(relicEffects(RELIC_BY_ID.get(id), 0, 0)[1].key, key);
  }
  const base = game.floorLoot(99), boosted = game.floorLoot(99, 'standard', {gearDrop: 5});
  assert.equal(base.boss.coins, 160);
  assert.equal(boosted.boss.extraGearChance, base.boss.extraGearChance * 1.05);
  assert.equal(boosted.enemy.gearChance, base.enemy.gearChance * 1.05);
  assert.equal(boosted.boss.coins, base.boss.coins);
});

test('Средняя добыча босса соответствует предпросмотру на ранних, средних и поздних этажах', () => {
  for (const depth of [1, 12, 30, 60, 99]) {
    const p = newProfile(); p.rng = 4242; game.bindRng(p);
    const expected = game.floorLoot(depth).boss;
    const n = 3000;
    const total = { coins: 0, gear: 0, epics: 0 };
    for (let i = 0; i < n; i++) {
      const { r } = rollRoom(p, 'boss', 1, 9, game.biomeOf(depth), false, depth);
      total.coins += r.coins;
      total.gear += r.items.filter((item) => !item.named).length;
      total.epics += r.items.filter((item) => item.q === 3).length;
    }
    for (const [sum, mean] of [[total.coins, expected.coins], [total.gear, 1 + expected.extraGearChance], [total.epics, (1 + expected.extraGearChance) * game.gearQualityWeights('boss', depth)[3] / 100]]) {
      assert.ok(Math.abs(sum / n - mean) < .05, `Этаж ${depth}: ${sum / n} вместо ${mean}`);
    }
  }
});


test('Сопротивления кольца и брони учитывают именно источник атаки', () => {
  const source = { ...enemy('watcher', 3, 6), hp: 50 };
  const { eng } = arena({ ...enemy('moth', 6.1, 6), hp: 50 }, 6, 6);
  const p = newProfile();
  p.items.push({ id: 'r', base: 'bear_ring', q: 8, props: [], sharp: 0, temper: 0, dust: 0 });
  p.equip.ring2 = 'r';
  Object.assign(eng, { hurt: Engine.prototype.hurt, stats: { ...game.heroStats(p), dodge: 0, armor: 0 }, perks: new Set(), spec: { horizon: 1 }, ability: { defend: () => 0 }, dmgBy: {}, roomClock: 1 });
  Object.assign(eng.hero, { hp: 120, max: 120, aim: 0, shield: 0 });
  eng.stats.rawDodge = 0; // Проверяем сопротивление гарантированному попаданию.
  eng.hurt(100, 'watcher', source);
  assert.equal(eng.hero.hp, 32); // нагрудник 5% + кольцо 7%
});


test('Массовое объединение не обещает один материал дважды и резервирует баланс камней', () => {
  const p = newProfile();
  const add = (id, q, base = 'bear_ring') => p.items.push({ id, q, base, sharp: 0, temper: 0, props: [], dust: 0 });
  add('first', 12); add('second', 12, 'wolf_ring'); add('material', 8, 'iron_locket');
  p.specialStones = 50;
  let ready = game.fusionRecipes(p.items, p.specialStones);
  assert.equal(ready.length, 1);
  assert.equal(ready[0].copies, 1);
  assert.equal(ready[0].stones, 50);
  add('other', 8, 'falcon_ring');
  ready = game.fusionRecipes(p.items, p.specialStones);
  assert.equal(ready.length, 1);
  assert.equal(game.fuseAllItems(p), 1);
  assert.equal(p.specialStones, 0);
  assert.equal(p.items.filter(({ q }) => q === 13).length, 1);
  assert.equal(p.items.filter(({ q }) => q === 8).length, 1);
});

test('Камни сохраняются, а в старом сохранении баланс начинается с нуля', () => {
  const p = newProfile();
  p.specialStones = 75;
  assert.equal(importProfile(JSON.stringify(p)).specialStones, 75);
  delete p.specialStones;
  assert.equal(importProfile(JSON.stringify(p)).specialStones, 0);
});


test('Новые умения: пул, численные бонусы, окно аур и цена силы', () => {
  assert.equal(RUN_UPGRADES.length, 19);
  assert.equal(new Set(PERKS.map(({id}) => id)).size, PERKS.length);
  const set = new Set(['attackMajor', 'attackMinor', 'speedMajor', 'speedMinor', 'criticalAura', 'inspire', 'hermesShoes']);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
  const idle = runUpgradeBonuses(set, 1, 0);
  near(idle.attack, .22); near(idle.rate, .15); near(idle.dodge, .04);
  const active = runUpgradeBonuses(set, 1, 8, 9);
  near(active.rate, .40); near(active.crit, .25);
  near(runUpgradeBonuses(set, 1, 10, 9).crit, 0);
  const { eng } = arena(enemy(), 4, 6);
  Object.assign(eng, { perks: new Set(), hero: { hp: 40, max: 100 } });
  eng.addPerk('satisfaction'); assert.equal(eng.hero.hp, 70);
  eng.addPerk('priceOfPower'); assert.deepEqual(eng.hero, { hp: 56, max: 80 });
  eng.addPerk('satisfaction'); assert.equal(eng.hero.hp, 56);
});

test('Близкий спавн сохраняет зазор; замедление не меняет собственную скорость снаряда', () => {
  const { eng } = arena(enemy('salt', 9, 9), 5, 6);
  eng.laws = []; eng.spawnRandom = () => .5;
  const point = eng.spawnPoint(.36, 6.8, 6);
  assert.ok(Math.hypot(point.x - 5, point.y - 6) < 3);
  assert.ok(Math.hypot(point.x - 5, point.y - 6) >= 1.55);
  eng.perks = new Set(['slowProjectile']);
  eng.shots = [{ x: 1, y: 2, vx: 4, vy: 0, dmg: 10, src: 'moth' }];
  eng.updateShots(1);
  assert.equal(eng.shots[0].x, 4); assert.equal(eng.shots[0].vx, 4);
  const pillar = { x: 4, y: 5, w: 1, h: 2 };
  eng.pillars = [pillar]; eng.perks = new Set(['throughWall']);
  Object.assign(eng.hero, { x: 3, y: 6 });
  eng.moveCircle(eng.hero, 3, 0, .25, [], true);
  assert.equal(eng.hero.x, 6);
});

test('Поздние этажи усиливают рядовых врагов и боссов без скачка на 12-м', () => {
  assert.equal(game.hpMul(1), 1);
  for (let floor = 2; floor <= 99; floor++) {
    assert.ok(game.hpMul(floor) > game.hpMul(floor - 1));
    assert.ok(game.dmgMulH(floor) > game.dmgMulH(floor - 1));
  }
  assert.ok(game.hpMul(99, true) < game.hpMul(99));
  assert.ok(ENEMY_BASE_HP.bell > ENEMY_BASE_HP.watcher);
});

// Без основного попадания жилет не атакует, даже если цель рядом.
for (const [base, epic, mythic, cooldown, splash] of [
  ['golden_chestplate', 24, 24, 1.5, 2], ['void_robe', 30, 40, 2, 2], ['shadow_robe', 54, 72, 3, 1],
]) {
  test(base + ': только попадание, порог, радиус, предел целей и откат', () => {
    for (const [q, amount] of [[2, 0], [3, epic], [9, epic], [10, mythic]]) {
      const target = { x: 1, y: 0, hp: 500 };
      const hits = [];
      const eng = Object.assign(Object.create(Engine.prototype), {
        hero: {x: 0, y: 0}, roomClock: 30, armorReadyAt: 0, stats: {gearRanks: {[base]: q}},
        enemies: [target, ...[9, 2, 2, 2, 2].map(x => ({...target, x}))],
        los: () => true, attackPower: () => 100, damageEnemy: (e, n) => hits.push([e.x, n]),
      });
      assert.equal(eng.armorPulse, undefined);
      if (base === 'golden_chestplate') eng.armorStrike({...target, x: 4});
      assert.deepEqual(hits, []);
      eng.armorStrike(target);
      eng.roomClock += cooldown - .01;
      eng.armorStrike(target);
      assert.deepEqual(hits, amount ? [[1, amount], ...Array(splash).fill([2, amount / 2])] : []);
      eng.roomClock = 30 + cooldown;
      eng.armorStrike(target);
      assert.equal(hits.length, amount ? 2 * (1 + splash) : 0);
    }
  });
}
for (const [rank, expected] of [[2, 0], [3, 44], [9, 44], [10, 60]]) {
  const target = { x: 1, y: 0, hp: 500 };
  let damage = 0;
  const eng = Object.assign(Object.create(Engine.prototype), {
    hero: { x: 0, y: 0 }, enemies: [target], zaps: [], roomClock: 0, armorReadyAt: 0,
    stats: { gearRanks: { vest_of_dexterity: rank } },
    attackPower: () => 100, gearBonus: () => 0, damageEnemy: (_, n) => { damage += n; },
  });
  assert.equal(eng.armorPulse, undefined);
  assert.equal(damage, 0);
  eng.armorStrike(target);
  eng.roomClock = 1.99;
  eng.armorStrike(target);
  assert.equal(damage, expected);
  eng.roomClock = 2;
  eng.armorStrike({ ...target, x: 5 });
  assert.equal(damage, expected);
  eng.armorStrike(target);
  assert.equal(damage, expected * 2);
}

test('Планы всех трёх боссов меняются между походами, но не при продолжении',()=>{
  for(const h of [2,5,9,98]) {
    const plans=new Set();
    for(let i=0;i<64;i++) {
      const spec=makeRoom(9,h,'standard',i);
      assert.deepEqual(spec,makeRoom(9,h,'standard',i)); plans.add(spec.plan);
      if(spec.waves[0][0].type==='bull') assert.equal(spec.pillars.filter(p=>p.cracked).length,spec.plan==='alternate'?2:0);
    }
    assert.equal(plans.size,2);
  }
});

test('Смотритель: частота, выбор после перезагрузки, отсутствие повторной награды',()=>{
  let offers=0;
  const seen=new Set();
  for(let seed=0;seed<900;seed++) {
    const bargain=expedition.bargainFor(seed,8);
    assert.equal(expedition.bargainFor(seed,2),undefined);
    if(!bargain)continue;
    offers++;
    if(seen.has(bargain))continue;
    seen.add(bargain);
    const p=newProfile();p.horizon=p.maxHorizon=8; game.bindRng(p);
    const boss=rollRoom(p,'boss',1,9,'archive');
    p.run={seed,bargain,h:8,node:9,route:'standard',roll:boss,total:emptyReward(),perks:[],hp:100,max:120};
    const q=importProfile(JSON.stringify(p));
    assert.equal(q.run.bargain,bargain);
    const loot=game.finishFloor(q,q.run.roll,1,q.activeHero,8);
    assert.equal(game.finishFloor(q,boss,1,q.activeHero,8),null);
    if(bargain==='peril') {assert.match(loot.bargainReward,/120/);continue;}
    const saved=importProfile(JSON.stringify(q));
    assert.equal(new Set(saved.keeperChest.map(it=>it.base)).size,3);
    assert.equal(saved.keeperChest.filter(it=>it.q===3).length,Number(bargain==='collapse'));
    const id=saved.keeperChest[1].id;
    assert.equal(game.claimKeeperItem(saved,id).id,id);assert.equal(game.claimKeeperItem(saved,id),undefined);
    assert.equal(saved.items.filter(it=>it.id===id).length,1);
  }
  assert.equal(seen.size,3);assert.ok(offers>260 && offers<340);
});

test('Разрыв лечебной связи требует пересечения отрезка и даёт щит',()=>{
  const eng=combatFixture(), binder={...enemy('binder',2,4),st:'sig',link:2};
  eng.enemies=[binder,{...enemy('salt',8,4),id:2}];
  eng.interruptLink(binder);assert.equal(binder.st,'sig');
  eng.hero.y=4;eng.interruptLink(binder);assert.equal(binder.st,'rec');assert.equal(eng.hero.shield,10);
});

test('Ледокол бьёт только в секторе за целью, не повторяется в откат',()=>{
  const front=arrowTarget(1,4,3), back=arrowTarget(2,5,3), near=arrowTarget(3,3,3);
  const eng=arrowEngine(['pierce','frostArrow'],[front,back,near]);
  const arrow={...testArrow(3,3,20,0),hit:new Set([1])};
  eng.applyArrowElements(front,arrow); eng.applyArrowElements(front,arrow);
  assert.deepEqual([front.hp,back.hp,near.hp],[990,965,1000]);
});

test('Подбор связок не ломает редкость и сохраняет выбор защиты',()=>{
  assert.equal(PERKS.length,51);
  for(const {pair:[a,b]} of expedition.combinations){
    const taken=new Set([a]);assert.equal(expedition.linksFor(taken,b).length,1);
    let hits=0;
    for(let i=0;i<250;i++){
      const cards=perkOptions(taken,i,5);
      assert.equal(cards.length,3);assert.ok(cards.some(c=>c.role==='defense'));
      assert.ok(cards.filter(c=>c.rarity==='epic').length<=1);
      if(cards.some(c=>c.id===b)) hits++;
    }
    assert.ok(hits>65,`${a} → ${b}: ${hits}`);
  }
});

test('Смотритель: новые правила до босса, старые только в восьмой комнате',()=>{
  const {activeBargain,keeperOfferRoom,keeperDamage}=expedition;
  assert.equal(keeperOfferRoom,4);
  for (const deal of Object.keys(expedition.bargains)) {
    for(let node=1; node<=9; node++) {
      assert.equal(activeBargain(deal,node,true),node>=5 ? deal : undefined);
      assert.equal(activeBargain(deal,node,false),node===8 ? deal : undefined);
    }
  }
  assert.equal(keeperDamage('peril',true),1.35);
  assert.equal(keeperDamage('peril',false),1.25);
  assert.equal(keeperDamage('silence',true),1.15);
  assert.equal(keeperDamage(undefined,true),1);
  const e=combatFixture(); e.emitHud=()=>{}; e.hero.hp=50;
  Object.assign(e.spec,{bargain:'silence',extendedDeal:true});
  e.cleared=false;e.heal(.25);assert.equal(e.hero.hp,50);
  e.cleared=true;e.heal(.25);assert.equal(e.hero.hp,80);
});

test('Сделка без лечения не переносит запрет в следующую комнату',()=>{
  const e=combatFixture();e.emitHud=()=>{};e.hero.hp=50;e.spec.bargain='silence';e.heal(.25);assert.equal(e.hero.hp,50);
  delete e.spec.bargain;e.heal(.25);assert.equal(e.hero.hp,80);
});

const {relicChestOdds,purchaseRelicChest}=shopModule;
const {openRelicChest}=game;
const {RELICS,RELIC_RARITIES}=relicModule;

test('Этажи, веса, отказ без списания',()=>{
 const p=newProfile();p.coins=300;
 assert.ok(openRelicChest(p).error);assert.equal(p.coins,300);
 for(const [floor,count] of [[3,1],[7,2],[13,3],[25,4]]){
  p.maxHorizon=floor;
  const rows=relicChestOdds(p).rows;
  assert.equal(rows.filter(r=>r.chance>0).length,count);
  assert.ok(Math.abs(rows.reduce((n,r)=>n+r.chance,0)-100)<1e-6);
 }
 assert.deepEqual(relicChestOdds(p).rows.map(r=>r.chance),[44,34,17,5]);
 const {relic,amount}=openRelicChest(p);assert.equal(p.coins,0);assert.equal(p.relics[relic.id].shards,amount);
 assert.ok(openRelicChest(p).error);assert.equal(p.coins,0);
});

test('Гарантия каждой ступени сохраняется и сбрасывается',()=>{
 for(const [floor,limit,tier] of [[7,5,1],[13,10,2],[25,25,3]]){
  const p=newProfile();p.coins=300*limit;p.maxHorizon=floor;
  for(let i=1;i<limit;i++)assert.equal(purchaseRelicChest(p,()=>0).relic.tier,0);
  const saved=importProfile(JSON.stringify(p));assert.ok(relicChestOdds(saved).forced);
  assert.equal(purchaseRelicChest(saved,()=>0).relic.tier,tier);
  assert.equal(saved.relicChestStreak.misses,0);
 }
});

test('Завершённая коллекция, последняя порция, отсутствие переплаты сверх максимума',()=>{
 const p=newProfile();p.coins=600;p.maxHorizon=25;
 p.relics=Object.fromEntries(RELICS.map(r=>[r.id,{stars:RELIC_RARITIES[r.tier].stars,level:30,shards:0}]));
 assert.ok(openRelicChest(p).error);assert.equal(p.coins,600);
 const last=RELICS[0];p.relics[last.id].level=29;p.relics[last.id].shards=6;
 assert.equal(openRelicChest(p).amount,1);assert.ok(openRelicChest(p).error);assert.equal(p.coins,300);
});

test('Распределение на 50 000 открытий с гарантией',()=>{
 const p=newProfile();p.rng=725;p.maxHorizon=25;p.coins=15000000;
 const counts=[0,0,0,0], sums=[0,0,0,0];let gap=0;
 for(let i=0;i<50000;i++){
  p.relics={};const {relic,amount}=openRelicChest(p);const t=relic.tier;
  counts[t]++;sums[t]+=amount;gap=t===3?0:gap+1;assert.ok(gap<25);
 }
 const top=.05/(1-.95**25);
 for(let i=0;i<4;i++){
  const expected=i===3?top:[44,34,17][i]/95*(1-top);
  assert.ok(Math.abs(counts[i]/50000-expected)<.01);
  assert.ok(Math.abs(sums[i]/counts[i]-[15,12.5,10,20][i])<.45);
 }
 console.log('Частоты и средние порции',counts,sums.map((s,i)=>s/counts[i]));
});


test('Сохранение: повреждение основного слота и переполнение хранилища',t=>{
  const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  t.after(()=>{ if (original) Object.defineProperty(globalThis,'localStorage',original); else delete globalThis.localStorage; });
  const data = new Map();
  const storage = { getItem:key=>data.get(key)??null, setItem:(key,value)=>data.set(key,value) };
  Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true});
  const p = newProfile(); p.coins=921; assert.ok(game.saveProfile(p));
  const key = [...data.keys()][0]; p.coins=1440; assert.ok(game.saveProfile(p));
  data.set(key,'{'); assert.equal(game.loadProfile().coins,921);
  storage.setItem=()=>{throw Error('Нет места')}; assert.equal(game.saveProfile(p),false);
  assert.equal(game.loadProfile().coins,921);
});

test('Новые походы: четыре разные задачи, меняющиеся первые встречи и оба плана',()=>{
  for (let h=2;h<=99;h++) for (const route of ['standard','heroic','epic']) {
    const room=(n,i)=>journeyRoom(makeRoom(n,h,route,42,false,false,false,i%2?'alternate':'classic'),i);
    for (let attempt=1;attempt<=4;attempt++) {
      const tasks=[1,2,5,7].map(n=>room(n,attempt));
      assert.equal(new Set(tasks.map(r=>r.scenario)).size,4);
      assert.equal(new Set(tasks.map(r=>JSON.stringify(r.waves.map(w=>w.map(e=>e.type))))).size,4);
      const count = (h <= 5 ? 5 : h <= 15 ? 6 : h <= 30 ? 7 : h <= 50 ? 8 : h <= 75 ? 9 : 10) + ['standard','heroic','epic'].indexOf(route);
      for (const task of [...tasks, room(8,attempt)]) assert.equal(task.waves.flat().length,count);
      for(const n of [1,2]) assert.notEqual(room(n,attempt).scenario,room(n,attempt+1).scenario);
      assert.notEqual(room(9,attempt).plan,room(9,attempt+1).plan);
      assert.equal(journeyRoom(room(8,attempt),attempt,'force').scenario,'trial');
      const old = makeRoom(2,h,route,42);
      assert.deepEqual(journeyRoom(old,undefined,undefined,old.waves.flat().length),old);
    }
  }
});

test('Сердце после зачистки под печатью даёт бонусы без лечения',()=>{
  const e=Object.assign(Object.create(Engine.prototype),{spec:{bargain:'silence'},cleared:true,hero:{hp:40,max:100,x:2,y:3},potion:{x:2,y:3,left:2},potionRegen:[],stats:{weapon:'s-2-0'},fx:[],shields:[]});
  e.updatePotion(.1); assert.equal(e.hero.hp,40); assert.equal(e.heartsTaken,1); assert.equal(e.hero.shield,15); assert.equal(e.potionRegen.length,0);
});

test('Ледокол срабатывает от врождённой заморозки один раз за откат',()=>{
  const e=Object.assign(Object.create(Engine.prototype),{roomClock:2,stats:{},perks:new Set(['pierce','frostArrow']),attackPower:()=>100,damageEnemy:()=>{},burst:()=>{},elementTargets:()=>[{}]});
  let count=0; e.zap=()=>count++;
  const target={type:'salt',hp:100}; const shot={ranged:0,hit:new Set([1]),vx:1,vy:0};
  e.applyArrowElements(target,shot,new Set(['frostArrow']),false); e.applyArrowElements(target,shot); assert.equal(count,1);
  e.roomClock=4; e.applyArrowElements(target,shot); assert.equal(count,2);
});


test('Сигнал: только доступные этажи и сохранение двух побед',()=>{
  const p=newProfile();p.maxHorizon=98;p.beaconSteps=2;
  assert.equal(game.beaconMilestone(p,89),null);
  assert.deepEqual(game.beaconMilestone(importProfile(JSON.stringify(p)),90),{steps:2,reward:44});
  p.maxHorizon=99;assert.equal(game.beaconMilestone(p,99),null);
});

test('Сборка: избыток защиты и уворота полезен, но ограничен',()=>{
  assert.ok(Math.abs(game.guardValue(.44)-.3725)<1e-8);
  assert.ok(game.dodgeValue(.295)>.25);assert.equal(game.dodgeValue(2),.35);assert.equal(game.guardValue(2),.45);
  const p=newProfile();p.maxHorizon=99;const hp=game.heroStats(p).maxHp;
  for(const [slot,base] of [['ring','wolf_ring'],['ring2','wolf_ring'],['amulet','iron_locket'],['armor','golden_chestplate'],['bracelet','frozen_bracelet']]) {
    p.items.push({id:slot,base,q:0,props:[]});p.equip[slot]=slot;
    (p.gearProgress??={})[base]={level:100,xp:10900};
  }
  const st=game.heroStats(p);assert.equal(st.maxHp,(hp+6)*3);assert.equal(st.armor,12);
  assert.ok(30*game.dmgMulH(99)<st.maxHp/2);
  p.gearProgress.frozen_bracelet.level=0;const dmg=game.heroStats(p).dmg;
  p.equip.bracelet=null;assert.ok(dmg>game.heroStats(p).dmg);
});

test('Офелия, Гугу и Тайга: ограничение лечения и срабатываний',()=>{
  const soul=new roster.HeroAbility({id:'ophelia',rank:1,spec:null});
  for(let n=0;n<8;n++)assert.equal(soul.onKill(),.01);
  assert.equal(soul.onKill(),0);soul.reset();assert.equal(soul.onKill(),.01);
  const e=combatFixture();e.ability=new roster.HeroAbility({id:'gugu',rank:1,spec:null});
  e.giveShield(20,4);e.hurt(10,'contact');assert.equal(e.hero.shield,10);assert.equal(e.ability.meter.charge,1/3);
  const hero=new roster.HeroAbility({id:'taiga',rank:1,spec:'tempo'});
  for(let n=0;n<3;n++)hero.element();
  assert.equal(hero.pulse('needler').power,hero.pulse('bow').power*.8);
  assert.equal(hero.pulse('needler').heal,hero.pulse('bow').heal);
});

test('Бронтар: край входа в полосу не засчитывает касание соседней зоны',()=>{
  for(const x of [3.02,3.33,3.35,5.65,5.67,5.98]) {
    const e=combatFixture();e.hero.x=x;e.enemies=[{hp:1}];
    e.hazards=[0,6].map(x=>({kind:'rect',x,y:0,w:3,h:16,t:0,dmg:22,src:'bellToll'}));
    e.updateHazards(1/30);assert.equal(e.hero.hp,x<=3.34||x>=5.66?98:120);
  }
});


test('Углы и узкие проходы: обвал откладывается, если нет пути наружу',()=>{
  const e=combatFixture(); e.hero.x=.32;e.hero.y=.32;
  assert.equal(e.canEscape(1.7),true);
  e.pillars=[{x:1.1,y:0,w:1,h:3},{x:0,y:1.1,w:1.1,h:1}];
  assert.equal(e.canEscape(1.7),false);
  Object.assign(e,{junctionClock:5,pulseClock:0,waveIdx:2,enemies:[{x:9,y:7,hp:1,r:.4,st:'pos'}]});e.spec.waves=[[],[]];
  e.updateJunction(1/30);assert.equal(e.hazards.length,0);
  e.pillars.pop();assert.equal(e.canEscape(1.7),true);
  e.updateJunction(.3);assert.equal(e.hazards.length,1);
});

test('Стили боя: заряд бега списывается один раз, стойка требует секунду, щит не дублируется',()=>{
  const target={...enemy('salt',8,6),id:1,hp:100,max:100};
  const {eng}=arena(target,6,6);
  Object.assign(eng,{spec:{style:'dash'},stats:{weapon:'bow',weaponRank:0,dmg:30,crit:0,arrowSpeed:12},arrows:[],perks:new Set(),ability:{volley:()=>0},roomClock:2,addFx(){},styleShots:0,styleReady:0});
  Object.assign(eng.hero,{still:.15,run:2,hp:100,max:100,shield:0});
  eng.fire(target);
  eng.hero.run=12; eng.fire(target);
  assert.deepEqual(eng.arrows.map(a=>a.dmg),[30,30]);
  eng.arrows=[];
  const run = frames => { for(let i=0;i<frames;i++) eng.trackRun(true,1/30); };
  run(89); assert.equal(!!eng.dashReady,false);
  eng.trackRun(false,1/30);
  run(89); assert.equal(!!eng.dashReady,false);
  run(1); eng.trackRun(false,1/30);
  eng.fire(target);eng.fire(target);assert.deepEqual(eng.arrows.map(a=>a.dmg),[37.5,30]);
  eng.spec.style='focus';eng.fire(target);eng.hero.still=1;eng.fire(target);
  assert.equal(eng.arrows[2].dmg,30);assert.ok(Math.abs(eng.arrows[3].dmg-37.2)<1e-6);
  eng.spec.style='guard';for(let i=0;i<10;i++)eng.fire(target);assert.equal(eng.hero.shield,6);
  eng.spec.style=null; eng.perks.add('tempo'); eng.tempoCd=0; eng.arrows=[];
  run(89); assert.equal(!!eng.tempoReady,false);
  run(1); eng.fire(target); eng.fire(target);
  assert.deepEqual(eng.arrows.map(a=>a.dmg),[39,30]);
});

test('Отмена касания снимает управление даже при запоздалом движении',()=>{
  const e=combatFixture();e.stick={id:-1,on:false};e.pointerDown(9,0,0);e.pointerMove(9,30,20);
  e.resetPointer();e.pointerMove(9,40,0);assert.equal(e.stick.on,false);assert.equal(e.stick.dx,0);
  e.pointerDown(10,0,0);e.pointerUp(9);assert.equal(e.stick.id,10);e.pointerUp(10);assert.equal(e.stick.on,false);
});


test('Сила: каждый талант влияет, монеты, запасные предметы и внешний вид — нет', () => {
  const p = game.newProfile();
  const base = gearScore(p);
  assert.ok(Number.isSafeInteger(base) && base > 0);
  for (const key of Object.keys(game.TALENTS)) {
    const q = game.newProfile(); q.attr[key]++;
    assert.ok(gearScore(q) > base, key);
  }
  p.coins += 10000; p.engraving = 'salt';
  p.items.push({...p.items[0], id:'spare', q:15});
  assert.equal(gearScore(p), base);
  p.items[0].q = 3;
  const epic = gearScore(p); assert.ok(epic > base);
  p.items[0].props.push('crit');
  const crit = gearScore(p); assert.ok(crit > epic);
  p.gearProgress = {bow:{level:10,xp:200}};
  assert.ok(gearScore(p) > crit);
  p.equip.weapon = null;
  assert.equal(gearScore(p), base);
});

test('Сила: герой, звёзды коллекции, реликвии и сохранение', () => {
  const p = game.newProfile(); roster.migrateHeroes(p);
  const base = gearScore(p);
  p.heroArchive.entries.atreus.level = 80;
  const level = gearScore(p); assert.ok(level > base);
  p.heroArchive.entries.melinda = {...heroProgress(p,'melinda'), open:true, rank:9,level:80};
  const stars = gearScore(p); assert.ok(stars > level);
  p.activeHero = 'melinda';
  const active = gearScore(p); assert.ok(active > stars);
  for (const {id} of relicModule.RELICS.slice(0,8)) {
    relicModule.grantRelicDrop(p, {id, amount: 30, complete: true});
    p.relics[id].level = 7;
  }
  assert.ok(gearScore(p) > active);
  assert.equal(gearScore(restore(p)),gearScore(p));
});


test('Сумма вкладов равна силе; сравнения не меняют профиль и совпадают с выбором', () => {
  const p = game.newProfile(); roster.migrateHeroes(p);
  p.heroArchive.entries.melinda.open=true;
  p.attr.equipment=7;
  relicModule.grantRelicDrop(p,{id:relicModule.RELICS[0].id,amount:30,complete:true});
  const ring={id:'r',base:'bear_ring',q:3,props:['hp','crit']};
  p.items.push(ring);
  for(const slot of ['ring','ring2','ring2','ring']) {
    const saved=JSON.stringify(p);
    const expected=details.scoreWithItem(p,ring,slot);
    assert.equal(JSON.stringify(p),saved);
    game.toggleEquipment(p,ring,slot);
    assert.equal(gearScore(p),expected);
    assert.equal(details.scoreBreakdown(p).reduce((sum,row)=>sum+row.points,0),expected);
  }
  const after=details.scoreWithHero(p,'melinda');
  assert.equal(p.activeHero,'atreus');
  roster.equipHero(p,'melinda');
  assert.equal(gearScore(p),after);
});

test('Ранги силы: интенсивность не падает, границы и максимум корректны', () => {
  let prev=0; const ranks=new Set();
  for(let score=0;score<=details.SCORE_PEAK+100;score+=37){
    const r=details.scoreRank(score); ranks.add(r.name);
    assert.ok(r.intensity>=prev && r.intensity<=1); prev=r.intensity;
    if(r.next)assert.equal(details.scoreRank(score+r.remaining).name,r.next);
  }
  assert.equal(ranks.size,9);assert.equal(prev,1);
});

test('Баланс всех этажей: численность, экспонента и защита',()=>{
  let previous = 0;
  for (let h=1; h<=99; h++) {
    const effective = n => game.hpMul(n)/(1-game.enemyDefense(n));
    const step = effective(h)-effective(h-1);
    if(h>1) assert.ok(step>previous);
    previous=step;
    for(const [i,route] of ['standard','heroic','epic'].entries()) {
      const count = (h<=5?5:h<=15?6:h<=30?7:h<=50?8:h<=75?9:10)+i;
      for(const node of [1,2,5,7,8]) {
        const room=journeyRoom(makeRoom(node,h,route),1);
        assert.equal(room.waves.flat().length,count,`${h}/${route}/${node}`);
      }
    }
  }
  assert.equal(Math.round(60*game.hpMul(28)/(1-game.enemyDefense(28))),505);
  assert.equal(game.enemyDefense(99),.15);
});

test('Бонус режима начисляется один раз, знаки и камни зачисляются в профиль',()=>{
  const base=game.floorLoot(28);
  for(const [i,route] of ['standard','heroic','epic'].entries()) {
    const loot=game.floorLoot(28,route);
    for(const key of ['enemy','elite','junction','boss']) assert.equal(loot[key].coins,base[key].coins*[1,1.8,3.2][i]);
    assert.equal(loot.enemy.gearChance,base.enemy.gearChance*[1,1.4,1.9][i]);
    const weights=game.gearQualityWeights('boss',28,route);
    assert.equal(+weights[3].toFixed(1),[8.2,15,25][i]);
    assert.ok(Math.abs(weights.reduce((a,b)=>a+b)-100)<1e-6);
    const p=newProfile(); p.maxHorizon=28; p.horizon=28; game.bindRng(p);
    const boss=rollRoom(p,'boss',1,9,game.biomeOf(28),false,28,route);
    p.run={node:9,h:28,route,roll:boss,total:game.emptyReward(),pending:[]};
    const stones=p.specialStones;
    const result=game.finishFloor(p,boss,1,p.activeHero,28);
    assert.equal(result.marksEarned,i+1);
    assert.equal(game.forgeMarks(p),i+1);
    assert.equal(p.specialStones-stones,[0,1,3][i]);
  }
});

function motionArena(type, depth=28) {
  const mob={...enemy(type,5,5),id:1,hp:100,max:100,charges:0,ax:0,ay:0,fx:0,fy:1};
  const {eng}=arena(mob,5,11);
  Object.assign(eng,{spec:{horizon:depth,route:'standard'},roomRandom:()=>0,roomClock:10,nextTrick:0,
    shots:[],hazards:[],delayed:[],laws:[],steer:()=>{},addFx:()=>{},nextShooter:0});
  Object.assign(eng.hero,{still:1,run:0,vx:0,vy:0});
  return {mob,eng};
}
function runMotion(eng,mob,steps=150) {
  for(let i=0;i<steps && mob.maneuver;i++) eng.stepManeuver(mob,mob.maneuver,1/60);
}
test('Манёвры учитывают этаж и общую паузу, рывок не доворачивает за героем',()=>{
  const {eng,mob}=motionArena('salt',5);
  eng.hero.y=9; eng.position(mob,0,1,4,.01); assert.ok(!mob.maneuver);
  eng.spec.horizon=6; eng.position(mob,0,1,4,.01);
  assert.equal(mob.maneuver.kind,'sprint'); assert.equal(eng.nextTrick,15);
  assert.equal(eng.chooseTrick(enemy('moth'),'sidestep',1),false);
  eng.hero.x=9; runMotion(eng,mob); assert.equal(mob.x,5);assert.ok(mob.y>7.6);
  for(const [route,first,delay] of [['standard',3,5],['heroic',2,3.5],['epic',1.5,2.5]]) {
    eng.spec.route=route; assert.equal(eng.trickDelay(true),first); assert.equal(eng.trickDelay(),delay);
  }
});
test('Мольписец: второй выстрел меняет направление и отменяется вблизи',()=>{
  for(const close of [false,true]) {
    const {eng,mob}=motionArena('moth'); eng.release(mob,1);
    assert.equal(eng.shots[0].vy,3.2); eng.hero.x=close?6:9; eng.hero.y=close?6:11;
    runMotion(eng,mob); assert.equal(eng.shots.length,close?1:2);
    if(!close) { const b=eng.shots[1]; assert.ok(b.vx>0 && Math.abs(Math.hypot(b.vx,b.vy)-6.5)<1e-6); }
  }
});
test('Перехват фиксирует направление, корни не следят за целью',()=>{
  for(const type of ['watcher','root']) {
    const {eng,mob}=motionArena(type); Object.assign(eng.hero,{vx:4,run:4});
    eng.position(mob,0,1,6,.01);eng.hero.vx=-4;
    if(type==='root') assert.equal(eng.hazards[0].x,6.3);
    else {runMotion(eng,mob);assert.ok(mob.x>5);}
  }
});
test('Скользящий веер: пять разных точек, затем пауза',()=>{
  const {eng,mob}=motionArena('mother'); eng.position(mob,0,1,6,.01);eng.release(mob,1);
  runMotion(eng,mob);assert.equal(eng.shots.length,5);assert.equal(new Set(eng.shots.map(s=>s.x)).size,5);
  assert.equal(mob.t,1.5);assert.equal(mob.st,'rec');
});
test('Бронтар откладывает второе кольцо до освобождения прохода',()=>{
  const {eng,mob}=motionArena('bell'); mob.attacks=1; eng.position(mob,0,1,6,.01);eng.release(mob,1);
  runMotion(eng,mob,110);assert.equal(eng.hazards.length,1);eng.hazards[0].R=12;
  runMotion(eng,mob);assert.equal(eng.hazards.length,2);assert.ok(Math.abs(eng.hazards[1].x-5)>2);assert.equal(mob.t,1.5);
});
test('Варкан: от стены короткий возврат, от опоры оглушение',()=>{
  for(const pillar of [false,true]) {
    const {eng,mob}=motionArena('bull');Object.assign(mob,{x:1.2,fx:-1,fy:0,dash:6,st:'atk'});
    if(pillar) eng.pillars=[{x:0,y:4,w:.5,h:2}];
    eng.attackStep(mob,.1,1);
    assert.equal(mob.st,pillar?'stun':'sig');assert.equal(mob.t,pillar?1.5:.7);
    if(!pillar){assert.ok(mob.fx>0);eng.release(mob,1);assert.equal(mob.dash,3);}
  }
});


test('Добыча изменяет поток копии профиля, а не предыдущего объекта', () => {
  const old = newProfile(); old.rng = 13579; game.bindRng(old);
  const current = {...old};
  const a = rollRoom(current, 'boss', 1, 9, 'salt', false, 7);
  assert.equal(old.rng,13579); assert.notEqual(current.rng,old.rng);
  const copy = JSON.parse(JSON.stringify({...current, run:{roll:a}}));
  assert.deepEqual(copy.run.roll.vis, JSON.parse(JSON.stringify(a.vis)));
  const b = rollRoom(copy, 'boss', 1, 9, 'salt', false, 7);
  assert.notEqual(current.rng,copy.rng); assert.notDeepEqual(a.vis,b.vis);
});

test('Поражение: только четверть монет завершённых комнат и только один раз', () => {
  for (const node of [6,7,8,9]) {
    const p = newProfile(); const start = p.coins;
    const roll = rollRoom(p, 'fight', 5, 1, 'salt'); roll.r.coins = 103;
    const boss = rollRoom(p, 'boss', 1, 9, 'salt');
    p.run = {node,pending:[{roll},{roll},{roll:boss}]};
    const expected = node === 6 ? 0 : 25;
    assert.equal(game.settleDefeat(p),expected); assert.equal(game.settleDefeat(p),0);
    assert.equal(p.coins,start+expected); assert.equal(p.run,null);
  }
});

test('Эпический повтор: надбавка от базовых монет без повторной выдачи', () => {
  const p = newProfile(); p.routeClears.heroic=[1]; p.routeClears.epic=[1];
  const boss = rollRoom(p,'boss',1,9,'salt',false,1,'epic'); boss.r.coins=200;
  p.run={node:9,route:'epic',h:1,roll:boss,total:emptyReward(),pending:[]};
  const before=p.coins;
  const result=game.finishFloor(p,boss,1,p.activeHero,1);
  assert.equal(result.coins,230);assert.equal(p.coins,before+230);
  assert.equal(game.finishFloor(p,boss,1,p.activeHero,1),null);
});

test('Защитные залпы: предел и расход контратаки', () => {
  const e=Object.create(Engine.prototype);
  e.hero={hp:100,max:100,shield:16,still:2};
  e.perks=new Set(['vitality','slowProjectile','ward','satisfaction']);
  e.counterShot=.45; assert.equal(e.defensiveVolley(),1.70); assert.equal(e.defensiveVolley(),1.25);
  e.hero.shield=0;e.hero.still=0;e.hero.hp=40;assert.equal(e.defensiveVolley(),1.04);
});

test('Реликвии: уровни доступности и сумма шансов',()=>{
  for(const [depth,count] of [[2,0],[3,1],[7,2],[13,3],[25,4],[99,4]]) {
    const weights=relicModule.relicWeights(depth,2);
    assert.equal(weights.filter(Boolean).length,count);
    if(count)assert.ok(Math.abs(weights.reduce((a,b)=>a+b)-1)<1e-10);
  }
});

// Стенд без брони: оцениваем вклад навыков при одинаковом числе попаданий.
// Не моделирует прицеливание, уклонение, потери времени и геометрию комнаты.
test('Сравнение героев: одиночная цель и плотная группа на двух стадиях', () => {
  const random = Math.random;
  try {
    for(const full of [false,true]) {
      const bands=new Map();
      for(const id of HERO_IDS) {
        const record=roster.HEROES[id];
        const build=full ? roster.maxHeroBuild(id) : {...roster.STARTER,id};
        const base=roster.heroBase(build), results=[];
        for(const count of [1,3]) {
          let seed=32;
          Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
          let score=0;
          for(let run=0;run<20;run++) {
            const enemies=Array.from({length:count},(_,i)=>({...arrowTarget(i+1,4,3+i*.7),hp:1e7,max:1e7}));
            const eng=arrowEngine([],enemies), skill=new HeroAbility(build);
            const hp=[.35,.6,.85,1][run%4];
            Object.assign(eng,{ability:skill,hero:{x:2,y:3,hp:hp*100,max:100},stats:{named:[],weapon:'bow',dmg:100},spec:{horizon:1},roomClock:0,restoreHealth(){},triggerBell(){},meteorAt:0});
            delete eng.hitEnemy;
            eng.attackPower=()=>100*skill.power(hp,run%9,'bow');
            let extra=0;
            for(let i=0;i<24;i++) {
              const dt=.7/skill.rate(hp);
              skill.walk(.4);skill.tick(dt);eng.roomClock+=dt;
              eng.updateDarkMarks();
              for(const dot of enemies[0].burns??[]) while(dot.remaining && dot.next<=eng.roomClock) {
                enemies[0].hp-=dot.damage;dot.remaining--;dot.next+=dot.id==='ember'?.5:1.5;
              }
              const a={...testArrow(4,3,12,0),hit:new Set([1]),dmg:eng.attackPower(),heroBonus:skill.volley(),dist:run%2?2:5};
              eng.hitEnemy(enemies[0],a);
              extra+=skill.extras(hp)*skill.extraPower*eng.attackPower()*.85;
              if(count===3)extra+=eng.weaponFollowup.reduce((v,s)=>v+s.dmg*.5,0);
              eng.weaponFollowup.length=0;
              if(count===3 && i%4===3)skill.onKill();
            }
            score+=(extra+enemies.reduce((v,e)=>v+1e7-e.hp,0))/eng.roomClock;
          }
          results.push(Math.round(score/20*base.damage*.7));
        }
        const band=record.gradeS?'S':record.rarity;
        const values=bands.get(band)??[];
        values.push((results[0]+results[1])/2);bands.set(band,values);
        if(process.env.BALANCE)console.log(id,...results);
      }
      let prior=0;
      for(const [tier,values] of bands) {
        const mean=values.reduce((a,b)=>a+b,0)/values.length;
        if(process.env.BALANCE)console.log(tier,Math.round(mean));
        assert.ok(mean>prior,tier);prior=mean;
        assert.ok(Math.max(...values)/Math.min(...values)<1.24,tier);
      }
    }
  } finally { Math.random=random; }
});

test('Обмен S: порог 300, списание ровно одной цены, выдача выбранного эпика', () => {
  const p=newProfile();
  const count=p.items.length;
  for (const balance of [150,299]) {
    p.forgeMarks=balance;
    assert.equal(game.redeemSAtForge(p,'s-0-0'),'Не хватает знаков');
    assert.equal(p.forgeMarks,balance);
    assert.equal(p.items.length,count);
  }
  p.forgeMarks=603;
  assert.equal(game.redeemSAtForge(p,'s-0-0'),null);
  assert.equal(p.forgeMarks,303);
  assert.equal(p.items.at(-1).base,'s-0-0');
  assert.equal(p.items.at(-1).q,3);
  p.forgeMarks=300;
  assert.equal(game.redeemSAtForge(p,'s-0-0'),null);
  assert.equal(p.forgeMarks,0);
});
