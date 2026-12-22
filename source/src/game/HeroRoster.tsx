import { Values } from './QuickInfo';
import * as Dialog from '@radix-ui/react-dialog';
import { NoticeMark } from './NoticeMark';
import { HeroStatsDialog } from './HeroStatsDialog';
import { useState, type CSSProperties } from 'react';
import { Check, ChevronDown, Gem, LockKeyhole, Target } from 'lucide-react';
import { type Profile } from './model';
import {
  HEROES, heroAbilityScales, levelPreview, heroBase, heroLevelPrice, heroLevelFloor, levelUpHero, HERO_MAX_LEVEL, HERO_IDS, MAX_HERO_RANK, RARITIES, SPEC_RANK, equipHero, heroBuild, heroEffect,
  heroArt, heroPortrait, heroProgress, rewardsFor, ascendHero, ascensionRecipe, rankGoal, rankShardCost, rankUpHero,
  specializeHero, heroSpecEffect, unlockHero, type HeroId,
} from './heroes';
import './hero-roster.css';
import './hero-gallery.css';
import { PowerChange } from './PowerBadge';
import { gearScore } from './gear-score';
import { scoreWithHero } from './score-details';

type Act = (fn: () => string | null, message?: string) => void;

function Progress({ label, value, goal }: { label: string; value: number; goal: number }) {
  const actual = Math.min(value, goal);
  return <div className="hr-progress">
    <div><span>{label}</span><b>{actual} / {goal}</b></div>
    <div className="hr-track" role="progressbar" aria-label={label} aria-valuenow={actual} aria-valuemin={0} aria-valuemax={goal}>
      <i style={{ width: `${100 * actual / goal}%` }} />
    </div>
  </div>;
}

function HeroDetail({ p, id, act, onShop, showStats }: { showStats: () => void; p: Profile; id: HeroId; act: Act; onShop: () => void }) {
  const [growth, setGrowth] = useState(false);
  const hero = HEROES[id];
  const build = heroBuild(p, id);
  const { xp, open, shards } = heroProgress(p, id);
  const rarity = RARITIES[hero.rarity];
  const equipped = p.activeHero === id;
  const level = build.level ?? 1, stats = heroBase(build), levelPrice = heroLevelPrice(level);
  const maxed = build.rank === MAX_HERO_RANK;
  const cost = open ? rankShardCost(build.rank, id) : hero.cost;
  const goal = rankGoal(build.rank);
  const rankStart = rankGoal(build.rank - 1);
  const canUnlock = !open && shards >= cost;
  const canRank = open && !maxed && shards >= cost && xp >= goal;
  const hunt = onShop;
  const rank = () => act(() => rankUpHero(p, id), `Получен ранг ${build.rank + 1}`);
  const equip = () => act(() => equipHero(p, id), `Выбран: ${hero.name}`);
  const cta = id === 'urasil' && !open ? null : canUnlock ? { text: 'Открыть героя', action: () => act(() => unlockHero(p, id), `Открыт: ${hero.name}`) }
    : !open ? { text: 'Сундук героев', action: hunt }
    : canRank ? { text: `Получить ранг ${build.rank + 1}`, action: rank }
    : !equipped ? { text: 'Взять в бой', action: equip }
    : !maxed && shards < cost ? { text: 'К сундуку героев', action: hunt } : null;
  const tone = { '--hero-accent': rarity.color } as CSSProperties;
  const skill = heroEffect(build);
  const pending = rewardsFor(build, open).filter(step => !step.earned);
  const nextLevel = pending.find(step => !step.star);
  const nextStar = pending.find(step => step.star);
  const first = skill.split(/[.!?] (?=[А-ЯЁ])/)[0];
  return <article className="hero-dock" style={tone}>
    <button className="hero-preview" type="button" aria-haspopup="dialog" onClick={showStats} aria-label={hero.name + ' · Все характеристики'}>
      <span className="hero-figure">
        <img src={heroArt(id)} alt="" width="108" height="108"/>
        <b>{hero.name}</b>
        <span aria-label={`Ранг ${build.rank} из ${MAX_HERO_RANK}`}>{'★'.repeat(build.rank - 1)}{'☆'.repeat(MAX_HERO_RANK-build.rank)}</span>
      </span>
      <span className="hero-brief">
        <span className="hero-type">{hero.gradeS && 'S · '}{hero.role} · {open ? 'Ур. '+level : 'Закрыт'}</span>
        <b>{hero.skill}</b>
        <span className="hero-effect"><Values text={first}/></span>
        <span className="hero-attributes">Атака ×{Number(stats.damage.toFixed(3)).toLocaleString('ru-RU')} · HP {120+stats.hp}</span>
        <span className="hero-more">Навык и бонусы ›</span>
      </span>
    </button>
    {!equipped && <PowerChange before={gearScore(p)} after={scoreWithHero(p, id)} />}
    <div className="hero-commands">
      {equipped && !canRank ? <button type="button" className="btn-sec" onClick={showStats}>Характеристики</button> : <button type="button" className="btn-sec" onClick={()=>setGrowth(true)}>{open ? 'Развитие' : 'Как открыть'}</button>}
      {equipped && !canRank ? <button type="button" className="btn-primary" onClick={()=>setGrowth(true)}>Развитие · Ур. {level}</button> : cta ? <button className="btn-primary" type="button" onClick={cta.action}>{cta.text}</button> : <span>Пройди этаж 2</span>}
    </div>
    <Dialog.Root open={growth} onOpenChange={setGrowth}>
      <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/75"/>
        <Dialog.Content className="hero-growth hr" style={tone}>
          <header><Dialog.Title>{hero.name}</Dialog.Title><Dialog.Close aria-label="Закрыть">×</Dialog.Close></header>
          <Dialog.Description>{rarity.label} · {equipped ? 'В бою' : open ? 'Открыт' : 'Не открыт'}</Dialog.Description>
    {open && <div className="hr-panel hr-level"><div><b>Уровень {level} / {HERO_MAX_LEVEL}</b>
      <small>{levelPreview(build)}</small>
      {nextLevel && <small className="hero-reward-note">Всем · {nextLevel.title}: {nextLevel.text}</small>}
      {level < HERO_MAX_LEVEL && p.maxHorizon < heroLevelFloor(level + 1) && <small>С этажа {heroLevelFloor(level + 1)}</small>}
    </div>{level < HERO_MAX_LEVEL && <button type="button" className="btn-sec" disabled={p.coins < levelPrice || p.maxHorizon < heroLevelFloor(level + 1)} onClick={() => act(() => levelUpHero(p, id), 'Уровень повышен')}>Улучшить · {levelPrice} монет</button>}</div>}
    <div className="hr-panel">
      <div className="hr-mission"><Gem size={17} /><b>{!open ? 'До открытия' : maxed ? 'Макс. ранг' : `До ранга ${build.rank + 1}`}</b></div>
      {!open && id === 'urasil' ? <p>Пройди этаж 2 · Обычный</p> : !maxed && cost > 0 && <Progress label="Осколки" value={shards} goal={cost} />}
      {open && !maxed && <Progress label="Мастерство" value={xp - rankStart} goal={goal - rankStart} />}

      {open && !maxed && <p className="hr-hint">Атака +1,2 п. п.{heroAbilityScales(id) && ' · Навык +2,5%'}{xp < goal && ' · Мастерство за комнаты'}{nextStar && <span className="hero-reward-note">Всем · {nextStar.title}: {nextStar.text}</span>}</p>}
      {cta && <button type="button" className="btn-primary w-full" onClick={cta.action}>{cta.text}</button>}
      {open && !equipped && canRank && <PowerChange before={gearScore(p)} after={scoreWithHero(p, id)} />}
      {open && !equipped && canRank && <button type="button" className="btn-sec w-full" onClick={equip}>Выбрать для боя</button>}
      {open && !maxed && shards < cost && cta?.action !== hunt && <button type="button" className="hr-text-button" onClick={hunt}><Target size={15} /> К сундуку героев</button>}
    </div>
    {open && <details className="hr-disclosure"><summary>Возвышение и храбрость<ChevronDown size={16} /></summary><div className="hr-disclosure-body">
      {(['sun', 'courage'] as const).map((kind) => {
        const recipe = ascensionRecipe(p, id, kind), done = recipe.step > recipe.max;
        return <div className="hr-branch" key={kind}><span><b>{kind === 'sun' ? 'Возвышение' : 'Храбрость'} · {recipe.step - 1}/{recipe.max}</b><small>{kind === 'sun' ? 'Атака +2,5 п. п.' : heroAbilityScales(id) ? 'Защита +0,7 · Навык +1%' : 'Защита +0,7'}{!done && ` · ранг ${recipe.rank} · ${recipe.shards} оск. · ${recipe.coins} монет`}</small></span><button className="btn-sec" disabled={done || build.rank < recipe.rank || shards < recipe.shards || p.coins < recipe.coins} onClick={() => act(() => ascendHero(p, id, kind))}>↑</button></div>;
      })}
    </div></details>}
    {open && <details className="hr-disclosure"><summary>Специализация {build.rank < SPEC_RANK && '· с ранга 3'}<ChevronDown size={16} /></summary>
      <div className="hr-disclosure-body"><p>Смена между походами · бесплатно</p>
      {(['power', 'tempo'] as const).map((spec, i) => <label key={spec} className="hr-branch">
        <input type="radio" name="hero-spec" checked={build.spec === spec} disabled={build.rank < SPEC_RANK} onChange={() => act(() => specializeHero(p, id, spec), hero.specs[i])} />
        <span><b>{hero.specs[i]}</b><small>{heroSpecEffect(build, spec)}</small></span>
      </label>)}</div>
    </details>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </article>;
}

export default function HeroRoster({ p, act, onShop }: { p: Profile; act: Act; onShop: () => void }) {
  const [id, setId] = useState(p.activeHero);
  const [statsOpen, setStatsOpen] = useState(false);

  const unlocked = HERO_IDS.filter((key) => heroProgress(p, key).open).length;
  return <Dialog.Root open={statsOpen} onOpenChange={setStatsOpen}><section className="hr hero-gallery" aria-labelledby="roster-title">
    <header className="hr-head"><h2 id="roster-title" className="font-display">Герои</h2><span>Открыто <b>{unlocked}/{HERO_IDS.length}</b></span></header>
    <HeroDetail key={id} p={p} id={id} act={act} onShop={onShop} showStats={()=>setStatsOpen(true)} />
    <div className="hr-strip" role="group" aria-label="Выбор героя">
      {HERO_IDS.map((key) => {
        const h = HEROES[key];
        const record = heroProgress(p, key);
        const equipped = p.activeHero === key;
        const goal = record.open ? rankShardCost(record.rank, key) : h.cost;
        return <button key={key} type="button" aria-label={`${h.name}: ${equipped ? `в бою, ранг ${record.rank}` : record.open ? `ранг ${record.rank}` : 'не открыт'}`} aria-pressed={key === id} onClick={() => setId(key)} style={{ '--hero-accent': RARITIES[h.rarity].color } as CSSProperties} className="hr-thumb" data-equipped={equipped} data-locked={!record.open}>
          <img src={heroPortrait(key, true)} width="82" height="82" loading="lazy" alt="" />
          {record.open && <span className="star-count" aria-hidden="true">★ {record.rank - 1}</span>}
          {(equipped || !record.open) && <span className="hr-thumb-status" aria-hidden="true">{equipped ? <><Check size={11} />В бою</> : <LockKeyhole size={10} />}</span>}
          <b>{h.gradeS && <em>S </em>}{h.short}</b>{record.open && record.rank === MAX_HERO_RANK ? <small>Макс. ранг</small> : goal > 0 ? <><progress aria-label="Осколки" value={Math.min(goal, record.shards)} max={goal} /><small>{record.shards}/{goal}</small></> : <small>{record.open ? 'Макс. ранг' : 'Этаж 2'}</small>}<NoticeMark match={`hero:${key}`} compact /><NoticeMark match={`rank:${key}:`} compact />
        </button>;
      })}
    </div>
    <div className="flex"><NoticeMark match={`hero:${id}`} /><NoticeMark match={`rank:${id}:`} /></div>
  </section><HeroStatsDialog p={p} id={id} restoreFocus={() => document.querySelector<HTMLButtonElement>('.hero-preview')?.focus({ preventScroll: true })} /></Dialog.Root>;
}
