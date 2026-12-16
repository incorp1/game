import { mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'game-balance-'));
try {
  execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', 'src/game/engine.ts', '--target', 'ES2022', '--module', 'commonjs', '--skipLibCheck', '--outDir', out], { cwd: root, stdio: 'inherit' });
  const { default: game } = await import(join(out, 'model.js'));
  const { default: heroes } = await import(join(out, 'heroes.js'));
  const { default: relics } = await import(join(out, 'relics.js'));
  const { default: engine } = await import(join(out, 'engine.js'));
  const { default: difficulty } = await import(join(out, 'difficulty.js'));
  const { default: upgrades } = await import(join(out, 'run-upgrades.js'));
  const scenarios = [
    { name: 'Быстрый', uptime: .53, retry: .10, quality: 5, gear: 85, hero: 1, perks: ['attackMajor', 'criticalMaster', 'speedMajor', 'runRage'] },
    { name: 'Уверенный', uptime: .41, retry: .25, quality: 4, gear: 65, hero: .72, perks: ['attackMajor', 'attackMinor', 'speedMinor'] },
    { name: 'Осторожный', uptime: .33, retry: .45, quality: 3, gear: 45, hero: .5, perks: ['attackMinor', 'speedMinor'] },
  ];
  for (const scenario of scenarios) {
    const times = { standard: 0, heroic: 0, epic: 0 };
    for (let floor = 1; floor <= game.MAX_OPEN_HORIZON; floor++) {
      const depth = (floor - 1) / (game.MAX_OPEN_HORIZON - 1);
      const p = game.newProfile();
      p.maxHorizon = floor;
      p.items[0].q = Math.round(scenario.quality * Math.sqrt(depth));
      p.gearProgress = { bow: { xp: 0, level: Math.round(scenario.gear * depth) } };
      p.attr.str = Math.round(10 * depth); p.attr.dex = Math.round(10 * depth);
      p.attr.aim = Math.round(8 * depth);
      p.relics = Object.fromEntries(relics.RELICS.slice(0, Math.round(relics.RELICS.length * depth * scenario.hero / 2)).map(({ id }) => [id, { shards: 0, stars: 1, level: Math.round(10 * depth) }]));
      const max = heroes.maxHeroBuild(p.activeHero);
      const scale = scenario.hero * depth;
      const build = { ...heroes.STARTER, level: 1 + Math.round((max.level - 1) * scale), rank: 1 + Math.round((max.rank - 1) * scale) };
      const stats = game.heroStats(p, build);
      for (const route of Object.keys(times)) {
        const b = difficulty.combatBalance(route);
        let seconds = 0;
        for (let node = 1; node <= 9; node++) {
          const room = engine.makeRoom(node, floor, route, 17 * floor + node);
          const boss = room.kind === 'boss';
          const available = Math.min(scenario.perks.length, node < 3 ? 0 : node < 4 ? 1 : node < 6 ? 2 : node < 7 ? 3 : 4);
          const bonus = upgrades.runUpgradeBonuses(new Set(scenario.perks.slice(0, available)), .65, 0);
          const dps = stats.dmg * (1 + bonus.attack) * (1 + bonus.rate) / stats.period *
            (1 + Math.min(.45, stats.crit + bonus.crit) * (stats.critPower + bonus.critPower - 1));
          const hp = room.waves.flat().reduce((sum, enemy) => sum + engine.ENEMY_BASE_HP[enemy.type] * (enemy.mod ? 2.5 : 1), 0) * game.hpMul(floor, boss) * b.hp;
          seconds += hp / (dps * scenario.uptime * (boss ? .65 : .9) * b.armor) + room.waves.length + 4;
        }
        times[route] += seconds * (1 + scenario.retry * game.dmgMulH(floor) * b.damage / 2);
      }
    }
    const campaign = times.standard / 3600;
    const full = Object.values(times).reduce((a, b) => a + b, 0) / 3600;
    console.log(`${scenario.name}: обычная кампания ${campaign.toFixed(1)} ч; все маршруты ${full.toFixed(1)} ч`);
  }
} finally { rmSync(out, { recursive: true, force: true }); }
