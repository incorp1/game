import { NoticeMark } from './NoticeMark';
import { useState, type CSSProperties } from 'react';
import { Check, ChevronDown, Gem, LockKeyhole, Target } from 'lucide-react';
import { type Profile } from './model';
import {
  HEROES, HERO_BASE, HERO_IDS, MAX_HERO_RANK, RARITIES, SPEC_RANK, equipHero, heroBuild, heroEffect,
  heroPortrait, heroProgress, rankGoal, rankShardCost, rankUpHero,
  specializeHero, unlockHero, type HeroId,
} from './heroes';
import './hero-roster.css';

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

function HeroDetail({ p, id, act, onShop }: { p: Profile; id: HeroId; act: Act; onShop: () => void }) {
  const hero = HEROES[id];
  const build = heroBuild(p, id);
  const { xp, open, shards } = heroProgress(p, id);
  const rarity = RARITIES[hero.rarity];
  const equipped = p.activeHero === id;
  const maxed = build.rank === MAX_HERO_RANK;
  const cost = open ? rankShardCost(build.rank) : hero.cost;
  const goal = rankGoal(build.rank);
  const rankStart = rankGoal(build.rank - 1);
  const canUnlock = !open && shards >= cost;
  const canRank = open && !maxed && shards >= cost && xp >= goal;
  const hunt = onShop;
  const rank = () => act(() => rankUpHero(p, id), `Получен ранг ${build.rank + 1}`);
  const equip = () => act(() => equipHero(p, id), `Выбран: ${hero.name}`);
  const cta = canUnlock ? { text: 'Открыть героя', action: () => act(() => unlockHero(p, id), `Открыт: ${hero.name}`) }
    : !open ? { text: 'К сундуку героев', action: hunt }
    : canRank ? { text: `Повысить до ранга ${build.rank + 1}`, action: rank }
    : !equipped ? { text: 'Выбрать для боя', action: equip }
    : !maxed && shards < cost ? { text: 'К сундуку героев', action: hunt } : null;
  return <article className="hr-detail" style={{ '--hero-accent': rarity.color } as CSSProperties}>
    <header className="hr-portrait">
      <img src={heroPortrait(id)} width="720" height="540" alt="" />
      <div className="hr-status">{open ? equipped ? <Check size={13} /> : null : <LockKeyhole size={12} />}{open ? equipped ? `В бою · Ранг ${build.rank}` : `Ранг ${build.rank}` : 'Не открыт'}</div>
      <div className="hr-caption"><span>{rarity.label}</span><h3 className="font-display">{hero.name}</h3><p>{hero.role}</p></div>
    </header>
    <div className="hr-panel">
      <div className="hr-mission"><Gem size={17} /><b>{!open ? 'Открытие героя' : maxed ? 'Максимальный ранг' : `До ранга ${build.rank + 1}`}</b></div>
      {!maxed && <Progress label="Осколки" value={shards} goal={cost} />}
      {open && !maxed && <Progress label="Мастерство этого ранга" value={xp - rankStart} goal={goal - rankStart} />}

      {open && !maxed && !canRank && <p className="hr-hint">Для повышения нужно и мастерство, и осколки.{xp < goal && <> Не хватает мастерства: <b>{goal - xp}</b>. {equipped ? 'Побеждай в комнатах похода этим героем.' : 'Выбери этого героя для боя и побеждай в комнатах похода.'}</>}{xp >= goal && <> Мастерство заполнено и снова будет расти после повышения.</>}{shards < cost && <> Не хватает осколков: <b>{cost - shards}</b>.</>}</p>}
      {cta && <button type="button" className="btn-primary w-full" onClick={cta.action}>{cta.text}</button>}
      {open && !equipped && canRank && <button type="button" className="btn-sec w-full" onClick={equip}>Выбрать для боя</button>}
      {open && !maxed && shards < cost && cta?.action !== hunt && <button type="button" className="hr-text-button" onClick={hunt}><Target size={15} /> К сундуку героев</button>}
    </div>
    <div className="hr-skill"><span aria-hidden="true">{hero.sigil}</span><div><small>АВТОМАТИЧЕСКИЙ НАВЫК</small><b>{hero.skill}</b><p>{heroEffect(build)}</p><p>{HERO_BASE[id].text}</p></div></div>
    {open && <details className="hr-disclosure"><summary>Специализация {build.rank < SPEC_RANK && '· с ранга 3'}<ChevronDown size={16} /></summary>
      <div className="hr-disclosure-body"><p>Выберите одну ветку. Её можно бесплатно сменить между забегами.</p>
      {(['power', 'tempo'] as const).map((spec, i) => <label key={spec} className="hr-branch">
        <input type="radio" name="hero-spec" checked={build.spec === spec} disabled={build.rank < SPEC_RANK} onChange={() => act(() => specializeHero(p, id, spec), hero.specs[i])} />
        <span><b>{hero.specs[i]}</b><small>{heroEffect({ ...build, rank: Math.max(build.rank, SPEC_RANK), spec })}</small></span>
      </label>)}</div>
    </details>}
  </article>;
}

export default function HeroRoster({ p, act, onShop }: { p: Profile; act: Act; onShop: () => void }) {
  const [id, setId] = useState(p.activeHero);
  const unlocked = HERO_IDS.filter((key) => heroProgress(p, key).open).length;
  return <section className="hr" aria-labelledby="roster-title">
    <header className="hr-head"><h2 id="roster-title" className="font-display">Герои колодца</h2><span>Открыто <b>{unlocked}/{HERO_IDS.length}</b></span></header>
    <div className="hr-strip" role="group" aria-label="Выбор героя">
      {HERO_IDS.map((key) => {
        const h = HEROES[key];
        const record = heroProgress(p, key);
        const equipped = p.activeHero === key;
        return <button key={key} type="button" aria-label={`${h.name}: ${equipped ? 'в бою' : record.open ? `ранг ${record.rank}` : 'не открыт'}`} aria-pressed={key === id} onClick={() => setId(key)} style={{ '--hero-accent': RARITIES[h.rarity].color } as CSSProperties} className="hr-thumb">
          <img src={heroPortrait(key, true)} width="160" height="160" alt="" />
          {(equipped || !record.open) && <span className="hr-thumb-status" aria-hidden="true">{equipped ? <Check size={11} /> : <LockKeyhole size={10} />}</span>}
          <b>{h.short}</b><NoticeMark match={`hero:${key}`} compact /><NoticeMark match={`rank:${key}:`} compact />
        </button>;
      })}
    </div>
    <div className="flex"><NoticeMark match={`hero:${id}`} /><NoticeMark match={`rank:${id}:`} /></div>
    <HeroDetail key={id} p={p} id={id} act={act} onShop={onShop} />
  </section>;
}
