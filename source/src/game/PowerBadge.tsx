import type { CSSProperties } from 'react';
import * as Popover from '@radix-ui/react-popover';
import type { Profile } from './model';
import { scoreBreakdown, scoreRank } from './score-details';
import './power.css';

const fmt = (value: number) => value.toLocaleString('ru-RU');

function tone(score: number) {
  const { hue, intensity } = scoreRank(score);
  return {
    '--power': `hsl(${hue}, ${Math.round(32 + 68 * intensity)}%, ${Math.round(81 - 19 * intensity)}%)`,
    '--shine': `hsla(${hue}, 100%, 65%, ${.5 * intensity ** 2})`,
  } as CSSProperties;
}

function Details({ p, score }: { p: Profile; score: number }) {
  const rank = scoreRank(score);
  const parts = scoreBreakdown(p);
  return <div className="power-detail" style={tone(score)}>
    <div className="power-top"><b>{rank.name}</b><strong>{fmt(score)} оч.</strong></div>
    <div className="power-track"><i style={{ width: `${rank.progress * 100}%` }} /></div>
    <small>{rank.next ? `До ранга «${rank.next}» ещё ${fmt(rank.remaining)} оч.` : 'Высший ранг'}</small>
    <dl>{parts.map(({ label, points }) => <div key={label}><dt>{label}</dt><dd>{fmt(points)}</dd></div>)}</dl>
    <p>Герой включает базовую силу, рекорд и коллекции. Общие эффекты распределены между источниками.</p>
  </div>;
}

export function PowerBadge({ p, score, inline = false }: { p: Profile; score: number; inline?: boolean }) {
  const rank = scoreRank(score);
  return <Popover.Root>
    <Popover.Trigger type="button" className={inline ? 'power-inline' : 'power-score'} style={tone(score)} aria-label={`Сила: ${fmt(score)} очков. ${rank.name}. Вклад в силу`}>
      <span>Сила</span><strong>{fmt(score)}</strong>
    </Popover.Trigger>
    <Popover.Portal><Popover.Content className="power-info" aria-label="Вклад в силу" side="bottom" collisionPadding={10} sideOffset={5}>
      <Details p={p} score={score} />
    </Popover.Content></Popover.Portal>
  </Popover.Root>;
}

export function PowerChange({ before, after }: { before: number; after: number }) {
  const diff = after - before;
  return <div className="power-change" role="status" style={tone(after)}>
    Сила <span>{fmt(before)}</span> → <strong>{fmt(after)}</strong>
    <em data-sign={Math.sign(diff)}>{diff > 0 ? '+' : ''}{fmt(diff)} оч.</em>
  </div>;
}
