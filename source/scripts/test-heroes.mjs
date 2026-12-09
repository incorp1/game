import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = mkdtempSync(join(tmpdir(), 'kpm-heroes-'));
const root = fileURLToPath(new URL('..', import.meta.url));
let game, roster, Engine;
try {
  const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', 'src/game/model.ts', 'src/game/engine.ts', '--target', 'ES2022', '--module', 'commonjs', '--skipLibCheck', '--outDir', out], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  game = (await import(join(out, 'model.js'))).default;
  roster = (await import(join(out, 'heroes.js'))).default;
  ({ Engine } = (await import(join(out, 'engine.js'))).default);
} finally { rmSync(out, { recursive: true, force: true }); }
const { newProfile, importProfile, rollRoom, commitRoom, emptyReward, mergeReward } = game;
const { HeroAbility, HERO_IDS, STARTER, heroOpen, heroBuild, heroProgress, heroFocus, equipHero, specializeHero, setHeroFocus, unlockHero, rankUpHero } = roster;
const restore = (p) => importProfile(JSON.stringify(p));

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

test('Розыск даёт осколки выбранной цели, мастерство — герою забега, повтор награды ничего не даёт', () => {
  const p = restore(newProfile());
  setHeroFocus(p, 'scout');
  assert.ok(equipHero(p, 'scout'));
  const hunt = { id: 'scout', depth: 8, risky: true };
  setHeroFocus(p, 'warden');
  const rewards = ['fight', 'elite', 'boss'].map((kind, index) => {
    const roll = { ...rollRoom(p, kind, 1, index + 1, 'salt'), shardRoll: 0 };
    const reward = commitRoom(p, roll, 'marksman', hunt);
    assert.deepEqual(commitRoom(p, roll, 'marksman', hunt), emptyReward());
    return reward;
  });
  const total = rewards.reduce(mergeReward, emptyReward());
  assert.equal(total.heroShards, 7);
  assert.equal(total.shardHero, 'scout');
  assert.equal(total.heroXp, 10);
  assert.equal(heroProgress(p, 'scout').xp, 0);
  assert.equal(heroProgress(restore(p), 'scout').shards, 7);
  assert.equal(heroProgress(p, 'warden').shards, 0);
});

test('Открытие и ранги требуют осколков, ветка — ранга 3, снимок не меняется', () => {
  const p = restore(newProfile());
  assert.ok(unlockHero(p, 'warden'));
  const boss = () => commitRoom(p, { ...rollRoom(p, 'boss', 1, 9, 'salt'), shardRoll: 0 }, p.activeHero);
  for (let i = 0; i < 6; i++) boss();
  assert.equal(unlockHero(p, 'warden'), null);
  assert.ok(unlockHero(p, 'warden'));
  assert.equal(heroProgress(p, 'warden').shards, 0);
  assert.equal(equipHero(p, 'warden'), null);
  boss(); boss();
  assert.ok(rankUpHero(p, 'warden'));
  boss();
  assert.equal(rankUpHero(p, 'warden'), null);
  assert.ok(specializeHero(p, 'warden', 'power'));
  for (let i = 0; i < 6; i++) boss();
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

test('Бросок сохраняется при восстановлении комнаты, неудача не выдаёт осколки', () => {
  const p = restore(newProfile());
  const roll = rollRoom(p, 'boss', 1, 9, 'salt');
  assert.ok(roll.shardRoll >= 0 && roll.shardRoll < 1);
  const at = (shardRoll) => restore({ ...p, run: { roll: { ...roll, shardRoll } } });
  const miss = at(0.65);
  const hit = at(0.649);
  assert.equal(commitRoom(miss, miss.run.roll, 'marksman').heroShards ?? 0, 0);
  assert.equal(heroProgress(miss, 'warden').shards, 0);
  assert.equal(commitRoom(hit, hit.run.roll, 'marksman').heroShards, 2);
  assert.equal(roster.shardOdds('elite', 1, false).chance, 35);
  assert.deepEqual(roster.shardOdds('boss', 13, true), { chance: 90, amount: 5 });
});

test('У четырёх героев разные условия срабатывания', () => {
  const marksman = new HeroAbility(STARTER);
  assert.deepEqual(Array.from({ length: 5 }, () => marksman.volley()), [0, 0, 0, 48, 0]);
  const warden = new HeroAbility({ id: 'warden', rank: 3, spec: 'tempo' });
  assert.equal(warden.defend(), 48);
  warden.tick(4); assert.equal(warden.defend(), 0);
  warden.tick(1); assert.equal(warden.defend(), 48);
  const scout = new HeroAbility({ id: 'scout', rank: 3, spec: 'power' });
  scout.walk(2); assert.equal(scout.volley(), 0);
  scout.walk(1); assert.equal(scout.volley(), 120);
  assert.equal(scout.volley(), 0);
  const huntress = new HeroAbility({ id: 'huntress', rank: 1, spec: null });
  assert.deepEqual([1, 1, 2, 2, 2].map((id) => huntress.hit(id)), [0, 0, 0, 0, 84]);
  huntress.hit(2); huntress.reset();
  assert.deepEqual([2, 2, 2].map((id) => huntress.hit(id)), [0, 0, 84]);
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
  const e = enemy(); const { eng, hits } = arena(e, 4.38, 6, [{ x: 4, y: 5, w: 0.1, h: 2 }]);
  eng.position(e, 1, 0, 2.38, 1 / 60); eng.release(e, 1);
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
