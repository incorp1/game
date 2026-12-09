import { useState } from 'react';
import type { Profile } from './model';
import { HEROES, HERO_IDS, MAX_HERO_RANK, SPEC_RANK, equipHero, heroBuild, heroEffect, heroOpen, heroProgress, rankGoal, specializeHero, type HeroSpec } from './heroes';

export default function HeroRoster({ p, act }: { p: Profile; act: (fn: () => string | null, message?: string) => void }) {
  const [id, setId] = useState(p.activeHero);
  const hero = HEROES[id];
  const build = heroBuild(p, id);
  const { xp } = heroProgress(p, id);
  const open = heroOpen(p, id);
  const equipped = p.activeHero === id;
  const maxed = build.rank === MAX_HERO_RANK;
  const goal = rankGoal(build.rank);
  return (
    <section className="overflow-hidden rounded-xl border border-[#3a3440] bg-[#1d1a20]" aria-labelledby="roster-title">
      <header className="px-3 pb-2 pt-3">
        <h2 id="roster-title" className="font-display text-base text-[#f2b544]">Герои колодца</h2>
        <p className="mt-1 text-xs text-[#cbbdaf]">Способности срабатывают сами. Снаряжение и уровень профиля общие.</p>
      </header>
      <div className="grid grid-cols-4 gap-1.5 px-3" aria-label="Выбор героя" role="group">
        {HERO_IDS.map((key, index) => {
          const h = HEROES[key]; const available = heroOpen(p, key);
          const status = p.activeHero === key ? 'В бою' : available ? 'Открыт' : 'Закрыт';
          return <button key={key} type="button" aria-label={`${h.name}: ${status}`} aria-pressed={key === id} onClick={() => setId(key)}
            className="min-h-11 min-w-0 rounded-md border bg-[#27232b] py-1.5" style={{ borderColor: key === id ? h.color : '#3a3440' }}>
            <span aria-hidden="true" className="block text-lg leading-6" style={{ color: h.color }}>{h.sigil}</span>
            <span className="block text-[10px] text-[#cbbdaf]">{available ? status : `Этаж ${h.goal?.need ?? index + 1}`}</span>
          </button>;
        })}
      </div>
      <div className="m-3 rounded-lg border border-[#3a3440] bg-[#121014] p-3">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-md border bg-[#27232b] text-2xl" style={{ color: hero.color, borderColor: hero.color }}>{hero.sigil}</span>
          <div className="min-w-0"><h3 className="font-display text-base leading-tight">{hero.name}</h3><p className="mt-0.5 text-xs text-[#cbbdaf]">{hero.role} · {open ? `ранг ${build.rank}/${MAX_HERO_RANK}` : 'закрыт'}</p></div>
        </div>
        <div className="mt-2 text-xs leading-relaxed text-[#cbbdaf]"><b style={{ color: hero.color }}>{hero.skill}</b><p>{heroEffect(build)}</p></div>
        {!open && hero.goal && <div className="mt-3 rounded-md bg-[#27232b] p-2 text-xs text-[#ece6da]">{hero.goal.label} <b className="text-[#f2b544]">· {hero.goal.current(p)}/{hero.goal.need}</b><p className="mt-1 text-[#cbbdaf]">Откроется бесплатно после победы на предыдущем этаже.</p></div>}
        {open && <>
          <div className="mt-3 text-xs text-[#cbbdaf]">
            <div className="flex flex-wrap justify-between gap-x-2"><b className="text-[#ece6da]">Мастерство героя</b><span>{maxed ? 'Максимальный ранг' : `${xp}/${goal} до ранга ${build.rank + 1}`}</span></div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-[#3a3440]"><div className="h-full rounded" style={{ width: `${maxed ? 100 : 100 * xp / goal}%`, backgroundColor: hero.color }} /></div>
            <p className="mt-1.5">Комната +1 · элита +2 · босс +3. Тренировка не считается.</p>
            {!maxed && <p className="mt-1"><b className="text-[#ece6da]">На ранге {build.rank + 1}:</b> {heroEffect({ ...build, rank: build.rank + 1 })}</p>}
          </div>
          <button type="button" className={`${equipped ? 'btn-sec' : 'btn-primary'} mt-3 min-h-11 w-full`} disabled={equipped} onClick={() => act(() => equipHero(p, id), `Выбран: ${hero.name}`)}>{equipped ? 'Выбран для нового забега' : 'Выбрать героя'}</button>
          <fieldset className="mt-3 space-y-1.5">
            <legend className="text-xs font-semibold text-[#f2b544]">Специализация {build.rank < SPEC_RANK ? '· с ранга 3' : '· одна на выбор'}</legend>
            {(['power', 'tempo'] as const).map((spec: HeroSpec, i) => <label key={spec} className="flex min-h-11 gap-2 rounded-md border bg-[#1d1a20] p-2 text-xs" style={{ borderColor: build.spec === spec ? hero.color : '#3a3440' }}>
              <input type="radio" name="hero-spec" className="mt-0.5 self-start accent-[#f2b544]" checked={build.spec === spec} disabled={build.rank < SPEC_RANK} onChange={() => act(() => specializeHero(p, id, spec), hero.specs[i])} />
              <span><b>{hero.specs[i]}</b><span className="mt-0.5 block text-[#cbbdaf]">{heroEffect({ ...build, rank: Math.max(build.rank, SPEC_RANK), spec })}</span></span>
            </label>)}
            <p className="text-xs text-[#cbbdaf]">Меняется бесплатно; сохранённый забег не изменится.</p>
          </fieldset>
        </>}
      </div>
    </section>
  );
}
