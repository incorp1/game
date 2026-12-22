import { More, Values } from './QuickInfo';
import * as Dialog from '@radix-ui/react-dialog';
import { Heart, LockKeyhole, Shield, Swords, Wind, X, Zap } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import type { Profile } from './model';
import {
  HEROES, RARITIES, HERO_MAX_LEVEL, MAX_HERO_RANK, SPEC_RANK,
  ascensionRank, ascensionRecipe, heroAbilityScales, heroAbilityStrength, heroArt,
  levelPreview, rewardsFor, heroBase, heroBuild, heroEffect, heroProgress, heroSpecEffect, maxHeroBuild, type HeroId,
} from './heroes';

const number = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const multiplier = (value: number) => `×${number.format(value)}`;

function Stage({ name, note, locked, children }: { name: string; note: string; locked: boolean; children: ReactNode }) {
  return <li className="hero-stat-stage" data-locked={locked}>
    <div><strong>{name}</strong><span>{locked && <LockKeyhole size={12} aria-hidden="true" />}{note}</span></div>
    <p>{children}</p>
  </li>;
}

export function HeroStatsDialog({ p, id, restoreFocus }: { p: Profile; id: HeroId; restoreFocus: () => void }) {
  const hero = HEROES[id];
  const build = heroBuild(p, id);
  const { open } = heroProgress(p, id);
  const now = heroBase(build);
  const full = maxHeroBuild(id);
  const max = heroBase({ ...full, spec: 'power' });
  const rewards = rewardsFor(build, open);
  const earned = rewards.filter(step => step.earned).length;
  const sun = ascensionRecipe(p, id, 'sun');
  const courage = ascensionRecipe(p, id, 'courage');
  const specLocked = !open || build.rank < SPEC_RANK;
  const rows = [
    { label: 'Атака', icon: Swords, now: multiplier(now.damage), max: multiplier(max.damage) },
    { label: 'Здоровье', icon: Heart, now: 120 + now.hp, max: 120 + max.hp },
    { label: 'Защита', icon: Shield, now: number.format(now.armor), max: number.format(max.armor), locked: !build.courage },
    { label: 'Темп стрельбы', icon: Zap, now: multiplier(now.rate), max: multiplier(heroBase({...full,spec:'tempo'}).rate) },
    { label: 'Скорость движения', icon: Wind, now: multiplier(now.move), max: multiplier(max.move) },
  ];
  return <Dialog.Portal>
    <Dialog.Overlay className="inv-overlay" />
    <Dialog.Content className="inv-sheet gear-detail-sheet hero-stat-sheet" style={{ '--hero-accent': RARITIES[hero.rarity].color } as CSSProperties}
      onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus(); }}>
      <header className="hero-stat-header">
        <img src={heroArt(id)} width="52" height="52" alt="" />
        <div>
          <p>{hero.gradeS && 'S · '}{hero.role} · {RARITIES[hero.rarity].label}</p>
          <Dialog.Title className="font-display">{hero.name}</Dialog.Title>
          <Dialog.Description>{open ? `Уровень ${build.level ?? 1} · Ранг ${build.rank}` : 'Герой не открыт'}</Dialog.Description>
        </div>
        <Dialog.Close className="gear-detail-close" aria-label="Закрыть характеристики"><X size={19} aria-hidden="true" /></Dialog.Close>
      </header>
      <div className="inv-sheet-scroll hero-stat-scroll">
        <section aria-label="Характеристики героя">
          <table className="hero-stat-table">
            <thead><tr><th scope="col">Характеристика</th><th scope="col">{open ? 'Сейчас' : 'На старте'}</th><th scope="col">Максимум</th></tr></thead>
            <tbody>{rows.map(({ label, icon: Icon, now: value, max: limit, locked }) => <tr key={label}>
              <th scope="row"><span><Icon size={14} aria-hidden="true" />{label}</span></th>
              <td data-locked={!open || !!locked}>{locked && open && <><LockKeyhole size={11} aria-hidden="true" /><span className="sr-only">Пока недоступно: </span></>}{value}</td><td data-locked={!open || value !== limit}>
                {(!open || value !== limit) && <><LockKeyhole size={11} aria-hidden="true" /><span className="sr-only">Пока недоступно: </span></>}{limit}
              </td>
            </tr>)}</tbody>
          </table>
          <p className="hero-stat-caption">Личные параметры. Максимум для каждой строки отдельно.</p>
        </section>
        <section className="hero-stat-skill" aria-labelledby="hero-stat-skill-title" data-locked={!open}>
          <h3 id="hero-stat-skill-title">{!open && <LockKeyhole size={13} aria-hidden="true" />}{hero.skill}</h3>
          <p><Values text={heroEffect(build)}/></p>
        </section>
        <More title={`Бонусы всем героям · ${earned}/${rewards.length}`}>
          <div className="hero-reward-list">
            {rewards.map(step => <div key={step.title} data-earned={step.earned}>
              <b>{step.title}</b><span>{step.text}</span>
              <span aria-label={step.earned ? 'Получено' : 'Закрыто'}>{step.earned ? '✓' : <LockKeyhole size={12}/>}</span>
            </div>)}
          </div>
          <p className="hero-stat-caption">Действуют и без выбора героя. Звёзды начинаются со 2-го ранга.</p>
        </More>
        <More title="Как развивать героя">
          <ul className="hero-stat-stages">
            <Stage name="Уровень" note={`${build.level ?? 1}/${HERO_MAX_LEVEL}`} locked={!open}>{levelPreview(build)}</Stage>
            <Stage name="Ранг" note={`${build.rank}/${MAX_HERO_RANK}`} locked={!open}>
              Повышает атаку.{heroAbilityScales(id) && <> Сила навыка от ранга: {multiplier(heroAbilityStrength({ ...build, spec: null, courage: 0 }))} → {multiplier(heroAbilityStrength({ ...full, courage: 0 }))}.</>}
            </Stage>
            <Stage name="Специализация" note={specLocked ? `С ранга ${SPEC_RANK}` : build.spec === 'power' ? 'Выбрана Мощь' : build.spec === 'tempo' ? 'Выбран Темп' : 'Доступна'} locked={specLocked}>
              <b>{hero.specs[0]}:</b> {heroSpecEffect(build, 'power')} <b>{hero.specs[1]}:</b> {heroSpecEffect(build, 'tempo')}
            </Stage>
            <Stage name="Храбрость" note={!open || (!build.courage && build.rank < ascensionRank('courage')) ? `С ранга ${ascensionRank('courage')}` : `${build.courage ?? 0}/${courage.max}`} locked={!open || (!build.courage && build.rank < ascensionRank('courage'))}>
              До +{number.format(max.armor)} к защите{heroAbilityScales(id) && ` и +${number.format(100 * (heroAbilityStrength({ ...full, rank: 1 }) - 1))}% к базовой силе навыка`}.
            </Stage>
            <Stage name="Возвышение" note={!open || build.rank < ascensionRank('sun') ? `С ранга ${ascensionRank('sun')}` : `${build.sun ?? 0}/${sun.max}`} locked={!open || build.rank < ascensionRank('sun')}>
              До +{number.format(100 * (heroBase(full).damage - heroBase({ ...full, sun: 0 }).damage))} п. п. к множителю атаки.
            </Stage>
          </ul>
        </More>
      </div>
    </Dialog.Content>
  </Dialog.Portal>;
}
