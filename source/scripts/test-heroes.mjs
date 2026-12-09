import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = mkdtempSync(join(tmpdir(), 'kpm-heroes-'));
const root = fileURLToPath(new URL('..', import.meta.url));
let game, roster;
try {
  const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', 'src/game/model.ts', '--target', 'ES2022', '--module', 'commonjs', '--skipLibCheck', '--outDir', out], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  game = (await import(join(out, 'model.js'))).default;
  roster = (await import(join(out, 'heroes.js'))).default;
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
