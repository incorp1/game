import { useState } from 'react';
import type { Profile } from './model';
import {
  HEROES, HERO_IDS, MAX_HERO_RANK, RARITIES, SPEC_RANK, equipHero, heroArt, heroBuild, heroEffect,
  heroFocus, heroProgress, rankGoal, rankShardCost, rankUpHero, setHeroFocus, specializeHero, unlockHero,
} from './heroes';
import './hero-roster.css';

function Progress({ label, value, goal }: { label: string; value: number; goal: number }) {
  return <div className="hr-progress">
    <div><span>{label}</span><b>{value} / {goal}</b></div>
    <div className="hr-track" role="progressbar" aria-label={label} aria-valuenow={Math.min(value, goal)} aria-valuemin={0} aria-valuemax={goal}>
      <i style={{ width: `${Math.min(100, value / goal * 100)}%` }} />
    </div>
  </div>;
}

export default function HeroRoster({ p, act }: { p: Profile; act: (fn: () => string | null, message?: string) => void }) {
  const [id, setId] = useState(p.activeHero);
  const hero = HEROES[id];
  const build = heroBuild(p, id);
  const { xp, open, shards } = heroProgress(p, id);
  const rarity = RARITIES[hero.rarity];
  const focus = heroFocus(p);
  const equipped = p.activeHero === id;
  const maxed = build.rank === MAX_HERO_RANK;
  const cost = open ? rankShardCost(build.rank) : hero.cost;
  const goal = rankGoal(build.rank);
  const unlocked = HERO_IDS.filter((key) => heroProgress(p, key).open).length;
  return <section className="hr" aria-labelledby="roster-title">
    <header className="hr-head"><div><span>ЛАГЕРЬ · КОЛЛЕКЦИЯ</span><h2 id="roster-title" className="font-display">Герои колодца</h2></div><b>{unlocked} / {HERO_IDS.length}</b></header>
    <div className="hr-strip" role="group" aria-label="Выбор героя">
      {HERO_IDS.map((key) => {
        const h = HEROES[key]; const tier = RARITIES[h.rarity]; const record = heroProgress(p, key);
        const status = p.activeHero === key ? 'В бою' : record.open ? `Ранг ${record.rank}` : `${record.shards}/${h.cost}`;
        return <button key={key} type="button" aria-label={`${h.name}: ${status}`} aria-pressed={key === id} onClick={() => setId(key)}
          style={{ color: tier.color }} className="hr-thumb">
          <small>{tier.rune}</small>{focus === key && <i aria-label="В розыске">◇</i>}
          <img src={heroArt(key)} alt="" /><b>{h.short}</b><span>{status}</span>
        </button>;
      })}
    </div>
    <div className="hr-detail" style={{ '--hero-accent': rarity.color } as React.CSSProperties}>
      <div className="hr-portrait">
        <div className="hr-portrait-copy"><span>{rarity.rune} · {rarity.label}</span><h3 className="font-display">{hero.name}</h3><p>{hero.role}</p><p>{open ? `Ранг ${build.rank} из ${MAX_HERO_RANK}` : 'Не открыт'}</p></div>
        <img src={heroArt(id)} alt="" />
      </div>
      <div className="hr-skill"><span aria-hidden="true">{hero.sigil}</span><div><b>{hero.skill}</b><p>{heroEffect(build)}</p></div></div>
      <div className="hr-growth">
        <div className="hr-label">{open ? 'РАЗВИТИЕ' : 'ОТКРЫТИЕ'}</div>
        {!maxed && <Progress label="Личные осколки" value={shards} goal={cost} />}
        {open && !maxed && <Progress label="Мастерство" value={xp} goal={goal} />}
        {maxed && <p>Максимальный ранг · в запасе {shards} оск.</p>}
        {!open && <button className="btn-primary w-full" disabled={shards < cost} onClick={() => act(() => unlockHero(p, id), `Открыт: ${hero.name}`)}>Открыть · {cost} оск.</button>}
        {open && !maxed && <button className="btn-sec w-full" disabled={xp < goal || shards < cost} onClick={() => act(() => rankUpHero(p, id), `Получен ранг ${build.rank + 1}`)}>Повысить до ранга {build.rank + 1}</button>}
        {open && <button className={equipped ? 'btn-sec w-full' : 'btn-primary w-full'} disabled={equipped} onClick={() => act(() => equipHero(p, id), `Выбран: ${hero.name}`)}>{equipped ? 'Выбран для нового забега' : 'Выбрать для боя'}</button>}
      </div>
      <div className="hr-hunt">
        <div><div className="hr-label">РОЗЫСК</div><b>{HEROES[focus].name}</b></div>
        <button className="btn-sec w-full" disabled={focus === id} onClick={() => act(() => setHeroFocus(p, id), `Цель розыска: ${hero.name}`)}>{focus === id ? 'Осколки следующего забега — ему' : 'Назначить целью розыска'}</button>
        <details><summary>Где добывать осколки?</summary><p>Цель получает +1 за элиту на развилке и +2 за босса. С этажей 4 и 8 босс даёт ещё по +1; «Каменное эхо» и «Осада» добавляют +1. Цель фиксируется в начале забега. Тренировка без наград.</p></details>
      </div>
      {open && <details className="hr-spec" open={build.rank >= SPEC_RANK || undefined}>
        <summary>Специализация {build.rank < SPEC_RANK ? '· с ранга 3' : ''}</summary>
        <p>Одну из двух веток можно бесплатно сменить между забегами.</p>
        {(['power', 'tempo'] as const).map((spec, i) => <label key={spec} className="hr-branch">
          <input type="radio" name="hero-spec" checked={build.spec === spec} disabled={build.rank < SPEC_RANK} onChange={() => act(() => specializeHero(p, id, spec), hero.specs[i])} />
          <span><b>{hero.specs[i]}</b><small>{heroEffect({ ...build, rank: Math.max(build.rank, SPEC_RANK), spec })}</small></span>
        </label>)}
      </details>}
    </div>
  </section>;
}
