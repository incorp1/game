import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// node scripts/test-heroes.mjs (из source): компилируем только игровые модули.
const out = mkdtempSync(join(tmpdir(), 'kpm-heroes-'));
const root = fileURLToPath(new URL('..', import.meta.url));
let game, roster;
try {
  const result = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', 'src/game/model.ts', '--target', 'ES2022', '--module', 'commonjs', '--skipLibCheck', '--outDir', out], { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  game = (await import(join(out, 'model.js'))).default;
  roster = (await import(join(out, 'heroes.js'))).default;
} finally {
  rmSync(out, { recursive: true, force: true });
}
const { newProfile, importProfile, rollRoom, commitRoom, emptyReward, mergeReward } = game;
const { HeroAbility, HERO_IDS, STARTER, heroOpen, heroBuild, heroProgress, equipHero, specializeHero, heroRank } = roster;

test('Старый профиль открывает героев по этажам, старый забег получает стрелка', () => {
  const p = newProfile();
  assert.deepEqual(HERO_IDS.filter((id) => heroOpen(p, id)), ['marksman']);
  assert.ok(equipHero(p, 'warden'));
  delete p.activeHero;
  delete p.heroMastery;
  p.horizon = 4;
  p.run = { h: 1, node: 2, cleared: false, perks: [], hp: 80, max: 120, flask: 1, roll: null, total: emptyReward() };
  const imported = importProfile(JSON.stringify(p));
  assert.deepEqual(HERO_IDS.filter((id) => heroOpen(imported, id)), ['marksman', 'warden', 'scout']);
  assert.deepEqual(imported.run.hero, STARTER);
  assert.equal(imported.run.hp, 80);
  assert.deepEqual(imported.equip, p.equip);
});

test('Мастерство принадлежит герою забега и выдаётся один раз за встречу', () => {
  const p = newProfile();
  p.maxHorizon = 6;
  equipHero(p, 'scout');
  const rewards = ['fight', 'elite', 'boss'].map((kind, index) => {
    const roll = rollRoom(p, kind, 1, index + 1, 'salt');
    const reward = commitRoom(p, roll, 'warden');
    assert.equal(commitRoom(p, roll, 'warden').heroXp ?? 0, 0);
    return reward;
  });
  assert.equal(heroProgress(p, 'warden').xp, 6);
  assert.equal(heroProgress(p, 'scout').xp, 0);
  assert.equal(rewards.reduce(mergeReward, emptyReward()).heroXp, 6);
  assert.deepEqual([0, 3, 4, 11, 12, 23, 24].map(heroRank), [1, 1, 2, 2, 3, 3, 4]);
  assert.ok(specializeHero(p, 'warden', 'power'));
  p.heroMastery.warden = { xp: 23, spec: null };
  assert.equal(specializeHero(p, 'warden', 'power'), null);
  const saved = heroBuild(p, 'warden');
  p.run = { hero: saved };
  specializeHero(p, 'warden', 'tempo');
  const boss = rollRoom(p, 'boss', 1, 9, 'salt');
  const max = commitRoom(p, boss, 'warden');
  assert.equal(max.heroXp, 1);
  assert.match(max.notes.join(' '), /ранг 4/i);
  assert.deepEqual(importProfile(JSON.stringify(p)).run.hero, { id: 'warden', rank: 3, spec: 'power' });
  assert.equal(heroBuild(p, 'warden').spec, 'tempo');
  assert.equal(heroBuild(p, 'warden').rank, 4);
});

test('Все четыре способности используют разные триггеры и сбрасываются между комнатами', () => {
  const marksman = new HeroAbility(STARTER);
  assert.deepEqual(Array.from({ length: 5 }, () => marksman.volley()), [0, 0, 0, 45, 0]);
  const warden = new HeroAbility({ id: 'warden', rank: 3, spec: 'tempo' });
  assert.equal(warden.defend(), 47);
  warden.tick(4); assert.equal(warden.defend(), 0);
  warden.tick(1); assert.equal(warden.defend(), 47);
  warden.reset(); assert.equal(warden.defend(), 47);
  const scout = new HeroAbility({ id: 'scout', rank: 3, spec: 'power' });
  scout.walk(2); assert.equal(scout.volley(), 0);
  scout.walk(1); assert.equal(scout.volley(), 114);
  assert.equal(scout.volley(), 0);
  const huntress = new HeroAbility({ id: 'huntress', rank: 1, spec: null });
  assert.deepEqual([1, 1, 2, 2, 2].map((id) => huntress.hit(id)), [0, 0, 0, 0, 55]);
  huntress.hit(2); huntress.reset();
  assert.deepEqual([2, 2, 2].map((id) => huntress.hit(id)), [0, 0, 55]);
});
