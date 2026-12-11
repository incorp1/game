import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = mkdtempSync(join(tmpdir(), 'kpm-heroes-'));
const root = fileURLToPath(new URL('..', import.meta.url));
let game, roster, Engine, makeRoom, milestones, collectNotices, perkOptions, PERKS;
try {
  const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', 'src/game/model.ts', 'src/game/engine.ts', 'src/game/notices.ts', '--target', 'ES2022', '--module', 'commonjs', '--skipLibCheck', '--outDir', out], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  game = (await import(join(out, 'model.js'))).default;
  roster = (await import(join(out, 'heroes.js'))).default;
  ({ Engine, makeRoom, perkOptions, PERKS } = (await import(join(out, 'engine.js'))).default);
  ({ milestones, collectNotices } = (await import(join(out, 'notices.js'))).default);
} finally { rmSync(out, { recursive: true, force: true }); }
const { newProfile, importProfile, rollRoom, commitRoom, emptyReward, mergeReward } = game;

test('Подсказки показывают суммарный бонус с учётом знака и дробной части', () => {
  assert.equal(game.talentBonus('str', 3), '+6% базового урона');
  assert.equal(game.talentBonus('dex', 5), '−5% к паузе между выстрелами');
  assert.equal(game.talentBonus('reach', 7), '+0,56 клетки дальности');
});

test('Три редких сапога превращаются в одни эпические без потери улучшений основы', () => {
  const p = newProfile();
  const make = (base = 'boots', q = 2) => ({ id: `i${p.nextId++}`, base, q, props: ['armor'], sharp: 0, temper: 0, dust: 0 });
  const boots = { ...make(), sharp: 3, temper: 2 };
  const copy = make(), other = make(), upgraded = { ...make(), temper: 1 }, different = make('jacket'), lower = make('boots', 1);
  p.items.push(boots, copy, other, upgraded, different, lower);
  const before = JSON.stringify(p);
  for (const ids of [[copy.id, copy.id], [copy.id, upgraded.id], [copy.id, different.id], [copy.id, lower.id], [copy.id, 'missing']]) {
    assert.ok(game.fuseItem(p, boots.id, ids).error);
    assert.equal(JSON.stringify(p), before);
  }
  p.equip.boots = other.id;
  assert.ok(game.fuseItem(p, boots.id, [copy.id, other.id]).error);
  assert.ok(game.fuseItem(p, other.id, [copy.id, boots.id]).error);
  p.equip.boots = null;
  assert.deepEqual(game.fusionCopies(p, boots).map((it) => it.id), [copy.id, other.id]);
  const { item } = game.fuseItem(p, boots.id, [copy.id, other.id]);
  assert.equal(item.base, 'boots');
  assert.equal(item.q, 3);
  assert.equal(item.sharp, 3);
  assert.equal(item.temper, 2);
  assert.equal(item.props[0], 'armor');
  assert.ok(item.cond && game.EPICS[item.epic]);
  assert.equal(p.items.length, 6);
  assert.equal(importProfile(JSON.stringify(p)).items.find((it) => it.id === boots.id).q, 3);
  assert.ok(game.fuseItem(p, boots.id, [copy.id, other.id]).error);
  item.q = 5;
  assert.match(game.fuseItem(p, boots.id, [copy.id, other.id]).error, /максимальная/);
});

test('Сумка группирует одинаковый тип внутри редкости до сортировки по заточке', () => {
  const items = [
    { base: 'boots', q: 2, sharp: 0 }, { base: 'ring', q: 2, sharp: 2 },
    { base: 'boots', q: 2, sharp: 4 }, { base: 'ring', q: 3, sharp: 0 },
  ];
  assert.deepEqual(items.sort(game.compareGearByRarity).map(({ base, q, sharp }) => [base, q, sharp]), [
    ['ring', 3, 0], ['boots', 2, 4], ['boots', 2, 0], ['ring', 2, 2],
  ]);
});

test('Счётчик учитывает непересекающиеся тройки и пересчитывается после объединения', () => {
  const p = newProfile();
  const add = (base, q, sharp = 0, crafted = false) => {
    const item = { id: `i${p.nextId++}`, base, q, sharp, crafted, temper: 0, props: [], dust: 0 };
    p.items.push(item);
    return item;
  };
  const equipped = add('boots', 2);
  p.equip.boots = equipped.id;
  for (let i = 0; i < 4; i++) add('boots', 2);
  add('boots', 2, 2);
  const main = add('boots', 2, 3);
  add('boots', 2, 0, true);
  for (let i = 0; i < 3; i++) add('ring', 5);
  for (let i = 0; i < 3; i++) add('ring', 2);
  const recipes = () => game.fusionRecipes(p.items.filter((item) => !game.isEquipped(p, item.id)));
  assert.deepEqual(recipes().map(({ item, count }) => [item.base, count]), [['boots', 2], ['ring', 1]]);
  assert.equal(recipes()[0].item.id, main.id);
  const result = game.fuseItem(p, main.id, game.fusionCopies(p, main).slice(0, 2).map(({ id }) => id));
  assert.equal(result.item.q, 3);
  assert.deepEqual(recipes().map(({ item, count }) => [item.base, count]), [['boots', 1], ['ring', 1]]);
});

test('Массовое объединение тратит только готовые тройки, сохраняет улучшения и не запускает цепочку', () => {
  const p = newProfile();
  const add = (base, q, sharp = 0) => {
    const item = { id: `i${p.nextId++}`, base, q, sharp, temper: 0, props: [], dust: 0 };
    p.items.push(item);
    return item;
  };
  const equipped = add('boots', 2);
  p.equip.boots = equipped.id;
  const upgraded = add('boots', 2, 3);
  for (let i = 0; i < 5; i++) add('boots', 2);
  const next = add('boots', 3);
  for (let i = 0; i < 3; i++) add('ring', 1);
  for (let i = 0; i < 3; i++) add('amulet', 5);
  const count = game.fusionRecipes(p.items.filter((item) => !game.isEquipped(p, item.id))).reduce((sum, recipe) => sum + recipe.count, 0);
  assert.equal(count, 3);
  assert.equal(game.fuseAllItems(p), count);
  assert.equal(equipped.q, 2);
  assert.equal(p.equip.boots, equipped.id);
  assert.equal(upgraded.q, 3);
  assert.equal(upgraded.sharp, 3);
  assert.equal(next.q, 3);
  assert.equal(p.items.filter(({ base, q }) => base === 'boots' && q === 3).length, 3);
  assert.equal(p.items.filter(({ base, q }) => base === 'ring' && q === 2).length, 1);
  assert.equal(p.items.filter(({ base, q }) => base === 'amulet' && q === 5).length, 3);
  assert.equal(game.fuseAllItems(p), 1);
  assert.equal(game.fuseAllItems(p), 0);
});

test('Розыгрыш талантов учитывает редкость, пороги и старые уровни', () => {
  const p = importProfile(JSON.stringify({ ...newProfile(), coins: 1000, attr: { str: 2, vit: 4, dex: 1 } }));
  assert.deepEqual(p.attr, { str: 2, vit: 4, dex: 1, guard: 0, aim: 0, reach: 0 });
  assert.equal(game.talentPrice(newProfile()), 80);
  assert.equal(game.talentPrice(p), 185);
  assert.deepEqual(game.talentPool(p).map(({ id }) => id), ['str', 'vit', 'dex']);
  p.maxHorizon = 7;
  const pool = game.talentPool(p);
  assert.deepEqual(pool.map(({ weight }) => weight), [50, 50, 50, 25, 10, 4]);
  for (const [ticket, expected] of [[49, 'str'], [50, 'vit'], [149, 'dex'], [150, 'guard'], [175, 'aim'], [185, 'reach']]) {
    const copy = importProfile(JSON.stringify(p));
    assert.deepEqual(game.trainTalent(copy, () => (ticket + 0.5) / 189), { id: expected });
    assert.equal(copy.coins, 815);
    assert.deepEqual(copy.attr, { ...p.attr, [expected]: p.attr[expected] + 1 });
    assert.ok(game.talentPrice(copy) > 185);
  }
  const before = game.heroStats(p);
  for (const [id, roll] of [['guard', .82], ['aim', .94], ['reach', .99]]) assert.deepEqual(game.trainTalent(p, () => roll), { id });
  const after = game.heroStats(p);
  assert.equal(after.armor, before.armor + 1);
  assert.equal(after.crit, before.crit + 0.005);
  assert.equal(after.range, before.range + 0.08);
});

test('Розыгрыш не списывает монеты при отказе и исключает максимальные таланты', () => {
  const p = newProfile();
  assert.match(game.trainTalent(p, () => assert.fail('не должно быть розыгрыша')).error, /монет/);
  assert.deepEqual(p.attr, newProfile().attr);
  p.coins = 1000;
  p.attr.str = p.attr.vit = p.attr.dex = 5;
  assert.match(game.trainTalent(p, () => assert.fail('не должно быть розыгрыша')).error, /доступных/);
  assert.equal(p.coins, 1000);
  p.maxHorizon = 7;
  p.attr.guard = 10;
  assert.deepEqual(game.talentPool(p).map(({ id }) => id), ['str', 'vit', 'dex', 'aim', 'reach']);
});

for (const hz of [60, 120]) {
  test(`Canvas рисуется около 30 раз в секунду при RAF ${hz} Гц и останавливается на паузе`, (t) => {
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
    Object.assign(engine, { running: true, render() { renders++; }, update() { updates++; }, emitHud: noop, sanitize: noop });
    engine.paused = true;
    engine.paused = false;
    const start = engine.last;
    for (let i = 1; i <= hz; i++) next(start + i * 1000 / hz);
    assert.ok(renders >= 29 && renders <= 31, `Отрисовок: ${renders}`);
    assert.ok(updates >= 29 && updates <= 30, `Шагов: ${updates}`);
    engine.paused = true;
    assert.equal(next, undefined);
    engine.paused = false;
    assert.equal(typeof next, 'function');
  });
}

test('Старый поход сохраняется без стойки, её усиления и дополнительной фляги', () => {
  const legacy = { ...newProfile(), horizon: 13, maxHorizon: 14, coins: 90, bowStyle: 'focus', takePotion: true, potions: 3,
    run: { h: 13, route: 'siege', node: 4, cleared: false, perks: ['pierce', 'fracture'], hp: 80, max: 120, flask: 2, roll: null, total: emptyReward() } };
  const restored = importProfile(JSON.stringify(legacy));
  assert.ok(restored?.run);
  assert.equal(restored.coins, 90);
  assert.equal(restored.maxHorizon, 14);
  assert.deepEqual(restored.run, { ...legacy.run, perks: ['pierce'], flask: 1, hero: { id: 'marksman', rank: 1, spec: null }, heroFocus: 'marksman' });
  assert.ok(!('bowStyle' in restored) && !('takePotion' in restored) && !('potions' in restored));
  legacy.run.flask = 0;
  assert.equal(importProfile(JSON.stringify(legacy)).run.flask, 0);
});
const { HeroAbility, HERO_IDS, STARTER, heroOpen, heroBuild, heroProgress, heroFocus, equipHero, specializeHero, setHeroFocus, unlockHero, rankUpHero } = roster;
const restore = (p) => importProfile(JSON.stringify(p));

test('Мастерство ограничено порогом текущего ранга и снова растёт после повышения', () => {
  const p = restore(newProfile());
  const record = { ...roster.heroProgress(p, 'marksman'), xp: 11, shards: 40 };
  p.heroArchive.entries.marksman = record;
  assert.equal(roster.awardHeroMastery(p, 'marksman', 'boss', 10), 1);
  assert.equal(roster.awardHeroMastery(p, 'marksman', 'boss', 10), 0);
  assert.equal(roster.rankUpHero(p, 'marksman'), null);
  assert.equal(roster.awardHeroMastery(p, 'marksman', 'boss', 10), 6);
  assert.equal(roster.heroProgress(p, 'marksman').xp, 18);
  p.heroArchive.entries.marksman = { ...record, rank: 6, xp: 245 };
  assert.equal(roster.awardHeroMastery(p, 'marksman', 'boss', 10), 0);
});

test('На 10-м этаже поздние ранги, закалка и заточка закрыты без списания', () => {
  const p = newProfile();
  Object.assign(p, { maxHorizon: 10, coins: 5000, pages: 200, ore: 100, scrolls: 20, dust: 50 });
  const it = p.items.find((i) => i.id === p.equip.weapon);
  it.temper = 2; it.sharp = 6; p.books.mark.rank = 3;
  const before = JSON.stringify(p);
  assert.match(game.bookUpgrade(p, 'mark'), /13/);
  assert.match(game.temper(p, it.id), /12/);
  assert.match(game.sharpen(p, it.id, false).err, /12/);
  assert.match(game.craftSeal(p), /22/);
  assert.equal(JSON.stringify(p), before);
  p.books.mark.rank = 5; p.books.mark.notches = 2; it.sharp = 9; it.temper = 5;
  const q = restore(p);
  assert.deepEqual(q.books.mark, p.books.mark);
  assert.equal(q.items.find((i) => i.id === it.id).sharp, 9);
  assert.equal(q.items.find((i) => i.id === it.id).temper, 5);
  assert.match(game.notch(q, 'mark'), /42/);
});

test('Печать защищает только рискованную заточку и не тратится на гарантии', () => {
  const p = newProfile(); Object.assign(p, { maxHorizon: 31, coins: 5000, scrolls: 20, seals: 1 });
  const it = p.items.find((i) => i.id === p.equip.weapon); it.sharp = 9;
  assert.equal(game.sharpInfo(p, it).floor, 31);
  p.sharpFails[`${it.id}:10`] = 4;
  assert.equal(game.sharpen(p, it.id, true).ok, true);
  assert.equal(it.sharp, 10); assert.equal(p.seals, 1);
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

test('Миграция сохраняет героя, ветку, ранг и незаконченный забег', () => {
  const p = newProfile();
  delete p.heroArchive;
  p.maxHorizon = 4;
  p.activeHero = 'warden';
  p.heroMastery = { warden: { xp: 13, spec: 'power' }, scout: { xp: 24, spec: 'tempo' } };
  p.run = { h: 1, node: 2, cleared: false, perks: [], hp: 80, max: 120, flask: 1, roll: null, total: emptyReward() };
  const q = restore(p);
  assert.deepEqual(HERO_IDS.filter((id) => heroOpen(q, id)), ['marksman', 'warden', 'scout']);
  assert.deepEqual(q.run.hero, STARTER);
  assert.equal(q.run.hp, 80);
  assert.equal(q.activeHero, 'warden');
  assert.deepEqual(heroBuild(q, 'warden'), { id: 'warden', rank: 3, spec: 'power' });
  assert.equal(heroBuild(q, 'scout').rank, 4);
  assert.equal(heroFocus(q), 'huntress');
  q.maxHorizon = 10;
  assert.equal(heroOpen(restore(q), 'huntress'), false);
});

test('Даже сохранённый бросок больше не даёт боевых осколков; мастерство сохраняется', () => {
  const p = restore(newProfile());
  const rewards = ['fight', 'elite', 'boss'].map((kind, index) => {
    const roll = { ...rollRoom(p, kind, 1, index + 1, 'salt'), shardRoll: 0 };
    const reward = commitRoom(p, roll, 'marksman', 8);
    assert.deepEqual(commitRoom(p, roll, 'marksman', 8), emptyReward());
    return reward;
  });
  const total = rewards.reduce(mergeReward, emptyReward());
  assert.equal(total.heroShards ?? 0, 0);
  assert.equal(total.heroXp, 10);
  assert.equal(heroProgress(p, 'warden').shards, 0);
});

test('Открытие и ранги требуют осколков, ветка — ранга 3, снимок не меняется', () => {
  const p = restore(newProfile());
  assert.ok(unlockHero(p, 'warden'));
  const boss = () => commitRoom(p, { ...rollRoom(p, 'boss', 1, 9, 'salt'), shardRoll: 0 }, p.activeHero);
  roster.addChestShards(p, 'warden', 12);
  assert.equal(unlockHero(p, 'warden'), null);
  assert.ok(unlockHero(p, 'warden'));
  assert.equal(heroProgress(p, 'warden').shards, 0);
  assert.equal(equipHero(p, 'warden'), null);
  boss(); boss();
  assert.ok(rankUpHero(p, 'warden'));
  boss(); roster.addChestShards(p, 'warden', 4);
  assert.equal(rankUpHero(p, 'warden'), null);
  assert.ok(specializeHero(p, 'warden', 'power'));
  for (let i = 0; i < 6; i++) boss();
  roster.addChestShards(p, 'warden', 9);
  assert.equal(rankUpHero(p, 'warden'), null);
  assert.equal(specializeHero(p, 'warden', 'power'), null);
  p.run = { hero: heroBuild(p, 'warden'), heroFocus: 'warden' };
  assert.equal(specializeHero(p, 'warden', 'tempo'), null);
  setHeroFocus(p, 'scout');
  const q = restore(p);
  assert.deepEqual(q.run.hero, { id: 'warden', rank: 3, spec: 'power' });
  assert.equal(q.run.heroFocus, 'warden');
  assert.equal(heroBuild(q, 'warden').spec, 'tempo');
});

test('Общий сундук: все значения диапазонов доступны, крупные стопки реже', () => {
  for (const [index, heroRoll] of [0, .38, .67, .88].entries()) {
    const id = HERO_IDS[index];
    const { min, weights } = roster.HERO_CHEST_ODDS[id];
    let start = 0;
    for (const [step, weight] of weights.entries()) {
      assert.deepEqual(roster.chestReward(0, heroRoll, (start + weight / 2) / 100), { id, amount: min + step });
      if (step) assert.ok(weight < weights[step - 1]);
      start += weight;
    }
    assert.equal(start, 100);
  }
  assert.deepEqual([.3799, .6699, .8799, .999].map((r) => roster.chestReward(0, r, 0).id), HERO_IDS);
  assert.equal(roster.chestReward(13, 0, 0).id, 'marksman');
  assert.deepEqual(roster.chestReward(14, 0, 0), { id: 'huntress', amount: 3 });
});

test('Сундук стоит 350, сохраняет старые осколки и выдаёт гарантированную награду сразу', () => {
  const p = newProfile(); p.coins = 349;
  const before = JSON.stringify(p);
  assert.ok(game.openHeroChest(p).error);
  assert.equal(JSON.stringify(p), before);
  p.coins = 700; p.heroChestMisses = { huntress: 4, scout: 2 };
  roster.addChestShards(p, 'warden', 9);
  const q = restore(p);
  assert.equal(roster.chestMisses(q), 4);
  q.legendaryChestMisses = 14; game.bindRng(q);
  const reward = game.openHeroChest(q);
  assert.equal(reward.id, 'huntress'); assert.ok(reward.amount >= 3 && reward.amount <= 7);
  assert.equal(q.coins, 350);
  assert.equal(heroProgress(q, 'huntress').shards, reward.amount);
  const saved = restore(q);
  assert.equal(roster.chestMisses(saved), 0);
  assert.equal(heroProgress(saved, 'huntress').shards, reward.amount);
  assert.equal(heroProgress(saved, 'warden').shards, 9);
});

test('Дозорному с четырьмя осколками нужно 12 мастерства; после этого ранг доступен', () => {
  const p = restore(newProfile());
  roster.addChestShards(p, 'warden', 16);
  assert.equal(unlockHero(p, 'warden'), null);
  assert.equal(heroProgress(p, 'warden').shards, 4);
  assert.match(rankUpHero(p, 'warden'), /мастерства/);
  for (let i = 0; i < 3; i++) roster.awardHeroMastery(p, 'warden', 'boss', 1);
  assert.equal(rankUpHero(p, 'warden'), null);
  assert.equal(heroProgress(p, 'warden').rank, 2);
});

test('Начать заново удаляет героев, их осколки, гарантию и очередь событий', () => {
  const p = restore(newProfile());
  roster.addChestShards(p, 'warden', 16);
  unlockHero(p, 'warden'); equipHero(p, 'warden');
  p.legendaryChestMisses = 13; p.notices = [{ key: 'hero:warden' }];
  game.replaceProfile(p, newProfile());
  assert.equal(p.activeHero, STARTER.id);
  assert.equal(p.heroArchive, undefined);
  assert.equal(p.notices, undefined);
  const saved = restore(p);
  assert.equal(roster.chestMisses(saved), 0);
  assert.equal(heroProgress(saved, 'warden').shards, 0);
  assert.equal(heroOpen(saved, 'warden'), false);
});

test('Групповой разбор проверяет весь выбор и независимо бросает пыль для каждой вещи', () => {
  const totals = new Set();
  for (let seed = 0; seed < 64; seed++) {
    const p = newProfile(); p.rng = seed;
    const [bow, armor] = p.items;
    p.items.push({ ...bow, id: 'spare1' }, { ...armor, id: 'spare2' });
    const before = JSON.stringify(p);
    assert.ok(game.disassemble(p, [bow.id, 'spare1']).error);
    assert.ok(game.disassemble(p, ['missing', 'spare1']).error);
    assert.equal(JSON.stringify(p), before);
    const result = game.disassemble(p, ['spare1', 'spare2', 'spare1']);
    assert.equal(result.count, 2);
    assert.equal(p.dust, result.dust);
    assert.deepEqual(p.items.map((i) => i.id), [bow.id, armor.id]);
    totals.add(result.dust);
  }
  assert.deepEqual([...totals].sort(), [0, 1, 2]);
});

test('Редкие герои дают реальные преимущества и не подменяют героя сохранённого забега', () => {
  const p = restore(newProfile());
  const [base, tank, scout, boss] = HERO_IDS.map((id) => game.heroStats(p, { ...STARTER, id }));
  assert.equal(tank.maxHp - base.maxHp, 20);
  assert.equal(tank.armor - base.armor, 2);
  assert.ok(scout.moveMul > base.moveMul && scout.period < base.period);
  assert.ok(boss.dmg > scout.dmg && boss.period < base.period);
  for (const rank of [1, 3, 6]) for (const spec of [null, 'power', 'tempo']) {
    const dps = (id, st) => { const t = roster.heroTuning({ id, rank, spec }); return st.dmg / st.period * (1 + t.power / t.threshold / 100); };
    assert.ok(dps('huntress', boss) > dps('marksman', base));
  }
  p.activeHero = 'huntress';
  assert.equal(game.heroStats(p, STARTER).dmg, base.dmg);
});

test('У четырёх героев разные условия срабатывания', () => {
  const marksman = new HeroAbility(STARTER);
  assert.deepEqual(Array.from({ length: 5 }, () => marksman.volley()), [0, 0, 0, 0, 36]);
  const warden = new HeroAbility({ id: 'warden', rank: 3, spec: 'tempo' });
  assert.equal(warden.defend(), 58);
  warden.tick(3); assert.equal(warden.defend(), 0);
  warden.tick(1); assert.equal(warden.defend(), 58);
  const scout = new HeroAbility({ id: 'scout', rank: 3, spec: 'power' });
  scout.walk(2); assert.equal(scout.volley(), 0);
  scout.walk(1); assert.equal(scout.volley(), 126);
  assert.equal(scout.volley(), 0);
  const huntress = new HeroAbility({ id: 'huntress', rank: 1, spec: null });
  assert.deepEqual([1, 1, 2, 2, 2].map((id) => huntress.hit(id)), [0, 0, 0, 0, 100]);
  huntress.hit(2); huntress.reset();
  assert.deepEqual([2, 2, 2].map((id) => huntress.hit(id)), [0, 0, 100]);
});


const enemy = (type = 'watcher', x = 2, y = 6) => ({ type, x, y, r: 0.5, st: 'pos', cd: 0, t: 0, attacks: 0, fx: 1, fy: 0 });
function arena(e, x, y, pillars = []) {
  const hits = [];
  const eng = Object.assign(Object.create(Engine.prototype), {
    enemies: [e], pillars, hero: { x, y, inv: 0 }, contactCd: 0, fx: [],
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

test('Доработка меняет только выбранное свойство и списывает ресурсы только при успехе', () => {
  const p = newProfile();
  const it = p.items.find((item) => item.id === p.equip.weapon);
  Object.assign(it, { props: ['crit', 'range'], q: 5, sharp: 7, temper: 3, named: 'bull', epic: 'pierce', alt: true });
  p.coins = 500; p.dust = 20;
  assert.ok(game.reforgeItem(p, it.id, 'crit', 'arrowSpeed'));
  p.flags.forge = true;
  const before = structuredClone(p);
  for (const [from, to] of [['crit', 'range'], ['hp', 'arrowSpeed'], ['crit', 'hp']]) assert.ok(game.reforgeItem(p, it.id, from, to));
  assert.deepEqual(p, before);
  assert.equal(game.reforgeItem(p, it.id, 'crit', 'arrowSpeed'), null);
  assert.deepEqual(it, { ...before.items.find((item) => item.id === it.id), props: ['arrowSpeed', 'range'] });
  assert.equal(p.equip.weapon, it.id); assert.equal(p.items.length, before.items.length);
  assert.equal(p.coins, before.coins - game.REFORGE_COST.coins); assert.equal(p.dust, before.dust - game.REFORGE_COST.dust);
  p.dust = 0; assert.ok(game.reforgeItem(p, it.id, 'arrowSpeed', 'crit')); assert.equal(p.coins, 400);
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


test('Монеты мобов выпадают примерно в 80% случаев, значения на поле совпадают с наградой', () => {
  for (const kind of ['fight', 'elite']) {
    const p = newProfile(); p.rng = 42; game.bindRng(p);
    let hits = 0;
    for (let i = 0; i < 400; i++) {
      const roll = rollRoom(p, kind, 7, 3, 'salt');
      assert.equal(roll.vis.reduce((a, d) => a + d.coins, 0), roll.r.coins);
      assert.equal(roll.vis.reduce((a, d) => a + d.xp, 0), roll.r.xp);
      hits += roll.vis.filter((d) => d.coins > 0).length;
    }
    assert.ok(hits / 2800 > 0.77 && hits / 2800 < 0.83);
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
  const results = [0, 0, 0, 0]; let scrolls = 0;
  for (let i = 0; i < 6000; i++) {
    const roll = rollRoom(p, 'elite', i % 2 ? 5 : 9, 6, 'salt', true);
    assert.equal(roll.challengeVersion, 2);
    scrolls += roll.r.scrolls;
    assert.equal(roll.r.ore, 2);
    assert.equal(roll.r.coins, 20);
    assert.ok(roll.r.items.length <= 1);
    results[roll.r.items[0]?.q ?? 0]++;
    assert.equal(roll.vis.reduce((a, d) => a + d.coins, 0), roll.r.coins);
  }
  assert.ok(scrolls / 6000 > .52 && scrolls / 6000 < .58);
  assert.ok(results[0] / 6000 > 0.67 && results[0] / 6000 < 0.73);
  assert.equal(results[1], 0);
  assert.ok(results[2] / 6000 > 0.24 && results[2] / 6000 < 0.30);
  assert.ok(results[3] / 6000 > 0.023 && results[3] / 6000 < 0.037);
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
    assert.ok(Math.hypot(e.x - 9, e.y - 6) < 0.5, JSON.stringify(e));
  }
});

test('Звонарь движется, заставляет покинуть прежнюю полосу и фиксирует цель молота', () => {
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

test('Открытия появляются при пересечении порога, уровни сворачиваются, очередь переживает загрузку', () => {
  const p = restore(newProfile()); p.maxHorizon = 12; const b = milestones(p);
  p.maxHorizon = 13; p.level = 2; p.flags.forge = true; p.books.mark.rank = 1;
  assert.deepEqual(collectNotices(p, b).map((n) => n.key), ['level:2', 'forge', 'atlas', 'book:mark']);
  const prior = milestones(p); p.level = 3; collectNotices(p, prior);
  assert.deepEqual(restore(p).notices.map((n) => n.key), ['forge', 'atlas', 'book:mark', 'level:3']);
  assert.deepEqual(collectNotices(p, milestones(p)), []);
});


test('Сила и Запас сил дают 5% и не начисляются повторно', () => {
  const engine = Object.assign(Object.create(Engine.prototype), {
    stats: { dmg: 40 }, hero: { hp: 80, max: 120 }, perks: new Set(),
  });
  engine.addPerk('force'); engine.addPerk('vitality'); engine.addPerk('vitality');
  assert.equal(engine.attackPower(), 42);
  assert.equal(engine.hero.max, 126);
  assert.equal(engine.hero.hp, 86);
});

test('Руда за поход: 10% с обычных врагов, 1 с элиты, 4 с босса', () => {
  const p = newProfile(); p.rng = 123; game.bindRng(p);
  let ore = 0;
  for (let i = 0; i < 500; i++) {
    const roll = rollRoom(p, 'fight', 5, 1, 'salt');
    const visual = roll.vis.reduce((sum, v) => sum + v.ore, 0);
    assert.equal(roll.r.ore, visual); ore += visual;
  }
  assert.ok(ore >= 190 && ore <= 310, `Руда: ${ore}`);
  assert.equal(rollRoom(p, 'elite', 2, 3, 'salt').r.ore, 2);
  assert.equal(rollRoom(p, 'boss', 1, 9, 'salt').r.ore, 4);
});
