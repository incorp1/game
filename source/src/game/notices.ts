import { ascensionRecipe, HEROES, HERO_IDS, heroLevelFloor, heroLevelPrice, heroProgress, HERO_MAX_LEVEL, MAX_HERO_RANK, rankGoal, rankShardCost } from './heroes';
import { BIOMES, biomeOf, engravingsOpen, isAtlas, lawsOf, LAWS, SKINS, skinFeatOk, type Profile } from './model';
import { RELIC_BY_ID, relicCost, relicProgress } from './relics';

/** Считаем карточки, для которых прямо сейчас доступно хотя бы одно действие. */
export function availableUpgradeCounts(p: Profile) {
  const hero = HERO_IDS.filter((id) => {
    const r = heroProgress(p, id);
    if (!r.open) return HEROES[id].cost > 0 && r.shards >= HEROES[id].cost;
    if (r.rank < MAX_HERO_RANK && r.xp >= rankGoal(r.rank) && r.shards >= rankShardCost(r.rank, id)) return true;
    const level = r.level ?? 1;
    if (level < HERO_MAX_LEVEL && p.maxHorizon >= heroLevelFloor(level + 1) && p.coins >= heroLevelPrice(level)) return true;
    return (['sun', 'courage'] as const).some((kind) => {
      const recipe = ascensionRecipe(p, id, kind);
      return recipe.step <= recipe.max && r.rank >= recipe.rank && r.shards >= recipe.shards && p.coins >= recipe.coins;
    });
  }).length;
  const relic = Object.keys(p.relics ?? {}).filter((id) => {
    const entry = RELIC_BY_ID.get(id);
    if (!entry) return false;
    const progress = relicProgress(p, id);
    return (['level', 'star'] as const).some((track) => {
      const cost = relicCost(entry, progress, track);
      return cost && progress.shards >= cost.shards && p.coins >= cost.coins;
    });
  }).length;
  return { hero, relic };
}

export type Notice = NonNullable<Profile['notices']>[number];

/** Снимок порогов, а не расходуемых наград: события появляются только при переходе. */
export function milestones(p: Profile): Notice[] {
  const result: Notice[] = [];
  const add = (key: string, title: string, detail: string, tab?: Notice['tab']) => result.push({ key, title, detail, tab });
  if (p.flags.forge) add('forge', 'Кузница открыта', 'Улучшай виды экипировки за опыт и монеты.', 'forge');
  if (isAtlas(p.maxHorizon)) add('atlas', 'Открыт Атлас', 'На этажах с 13-го действуют дополнительные законы.', 'run');
  for (const h of [5, 9]) if (p.maxHorizon >= h) add(`chapter:${h}`, BIOMES[biomeOf(h)].name, 'Новая глава доступна на вкладке «Бой».', 'run');
  for (const law of ['bell', 'draft'] as const) {
    const first = law === 'bell' ? 4 : 7;
    if (p.maxHorizon >= first && lawsOf(first).includes(law)) add(`law:${law}`, LAWS[law].name, LAWS[law].desc, 'run');
  }
  for (const [biome, info] of Object.entries(BIOMES)) {
    if (p.flags[info.seen]) add(`training:${biome}`, `Тренировка: ${info.boss}`, 'Бой без потери ресурсов доступен в «Монстрах».', 'bestiary');
  }
  for (const id of HERO_IDS) {
    const r = heroProgress(p, id);
    if (!r.open && HEROES[id].cost > 0 && r.shards >= HEROES[id].cost) add(`hero:${id}`, `Можно открыть: ${HEROES[id].name}`, 'Используй собранные осколки на вкладке «Герои».', 'hero');
    if (r.open && r.rank < MAX_HERO_RANK && r.xp >= rankGoal(r.rank) && r.shards >= rankShardCost(r.rank, id)) add(`rank:${id}:${r.rank + 1}`, `${HEROES[id].short}: доступен ранг ${r.rank + 1}`, 'Повысь ранг на вкладке «Герои».', 'hero');
  }
  const engravings = engravingsOpen(p);
  if (engravings) add(`engraving:${engravings}`, 'Доступна новая гравировка', 'Найди её на вкладке «Герои».', 'hero');
  for (const skin of SKINS) if (skin.feat && skinFeatOk(p, skin)) add(`skin:${skin.id}`, `Доступен облик «${skin.name}»`, 'Найди его в разделе «Облики стрел» на вкладке «Магазин».', 'shop');
  return result;
}

export function collectNotices(p: Profile, before: Notice[]) {
  const previous = new Set(before.map(({ key }) => key));
  const added = milestones(p).filter(({ key }) => !previous.has(key));
  if (added.length) {
    const queued = p.notices ?? [];
    const keys = new Set(added.map(({ key }) => key));
    p.notices = [...queued.filter(({ key }) => !keys.has(key)), ...added];
  }
  return added;
}
