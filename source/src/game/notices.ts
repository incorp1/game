import { HEROES, HERO_IDS, heroProgress, MAX_HERO_RANK, rankGoal, rankShardCost } from './heroes';
import { BIOMES, biomeOf, engravingsOpen, isAtlas, lawsOf, LAWS, SCHOOL_IDS, SCHOOLS, SKINS, skinFeatOk, type Profile } from './model';

export type Notice = NonNullable<Profile['notices']>[number];

/** Снимок порогов, а не расходуемых наград: события появляются только при переходе. */
export function milestones(p: Profile): Notice[] {
  const result: Notice[] = [];
  const add = (key: string, title: string, detail: string, tab?: Notice['tab']) => result.push({ key, title, detail, tab });
  if (p.level > 1) add(`level:${p.level}`, `Уровень ${p.level}`, 'Распредели очки в разделе «Тренировка» на вкладке «Бой».', 'run');
  if (p.flags.forge) add('forge', 'Кузница открыта', 'Улучшай находки в «Кузнице» или разбирай их в «Инвентаре».', 'forge');
  if (isAtlas(p.maxHorizon)) add('atlas', 'Открыт Атлас: выбор маршрута', 'На вкладке «Бой» выбери этаж 13 или выше и маршрут перед новым забегом.', 'run');
  for (const h of [5, 9]) if (p.maxHorizon >= h) add(`chapter:${h}`, BIOMES[biomeOf(h)].name, 'Новая глава доступна на вкладке «Бой».', 'run');
  for (const law of ['bell', 'draft'] as const) {
    const first = law === 'bell' ? 4 : 7;
    if (p.maxHorizon >= first && lawsOf(first).includes(law)) add(`law:${law}`, LAWS[law].name, LAWS[law].desc, 'run');
  }
  for (const school of SCHOOL_IDS) if (p.books[school].rank > 0) add(`book:${school}`, `Изучен навык «${SCHOOLS[school].name}»`, 'Выбери или улучши его на вкладке «Навыки».', 'school');
  for (const [biome, info] of Object.entries(BIOMES)) {
    if (p.flags[info.seen]) add(`training:${biome}`, `Тренировка: ${info.boss}`, 'Бой без потери ресурсов доступен в «Монстрах».', 'bestiary');
    if (p.blueprints.some((b) => b === biome)) add(`blueprint:${biome}`, `Чертёж: ${info.legend}`, 'Рецепт и материалы — в «Монстрах».', 'bestiary');
  }
  for (const id of HERO_IDS) {
    const r = heroProgress(p, id);
    if (!r.open && r.shards >= HEROES[id].cost) add(`hero:${id}`, `Можно открыть: ${HEROES[id].name}`, 'Используй собранные осколки на вкладке «Герои».', 'hero');
    if (r.open && r.rank < MAX_HERO_RANK && r.xp >= rankGoal(r.rank) && r.shards >= rankShardCost(r.rank)) add(`rank:${id}:${r.rank + 1}`, `${HEROES[id].short}: доступен ранг ${r.rank + 1}`, 'Повысь ранг на вкладке «Герои».', 'hero');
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
    // Уровни сворачиваются в последнее достижение, даже если игрок долго не возвращался на базу.
    p.notices = [...queued.filter(({ key }) => !keys.has(key) && !(key.startsWith('level:') && added.some((n) => n.key.startsWith('level:')))), ...added];
  }
  return added;
}
