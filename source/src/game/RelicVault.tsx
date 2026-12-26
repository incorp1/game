import { Values } from './QuickInfo';
import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Coins, Gem, LockKeyhole, X } from 'lucide-react';
import { heroStats, limitNotes, type Profile } from './model';
import { BONUS, RELICS, RELIC_BY_ID, RELIC_RARITIES, RESONANCES, relicBonuses, relicCost, relicEffects, relicLevelCap, relicProgress, relicTrial, resonanceProgress, upgradeRelic, type Bonus, type Relic, type RelicTrack } from './relics';
import './relics.css';

export const RelicIcon = ({ relic, size = 40 }: { relic: Relic; size?: number }) => (
  <span aria-hidden="true" className="relic-icon" style={{ width: size, height: size, backgroundSize: `${size * 10}px ${size * 11}px`,
    backgroundPosition: `-${(relic.icon % 10) * size}px -${Math.floor(relic.icon / 10) * size}px` }} />
);
const amountText = (value: number, key: Bonus) => `+${value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}${['armor', 'crit', 'critPower', 'dodge'].includes(key) ? '' : '%'}`;
const number = (v: number) => v.toLocaleString('ru-RU');
const groups = RELIC_RARITIES.map((rarity, tier) => ({ ...rarity, cards: RELICS.filter((item) => item.tier === tier) })).reverse();

type Act = (fn: () => string | null, ok?: string) => void;
export default function RelicVault({ profile: p, act }: { profile: Profile; act: Act }) {
  const [onlyOwned, setOnlyOwned] = useState(false);
  const order = new Map(p.relicOrder?.map((id, index) => [id, index] as const));
  const owned = RELICS.filter(item => relicProgress(p, item.id).level >= 0).length;
  const ready = new Set(RELICS.filter(relic => canUpgrade(p, relic)));
  const bonuses = Object.entries(relicBonuses(p)) as [Bonus, number][];
  return <section className="relic-vault">
    <header className="relic-header">
      <div className="relic-emblem"><Gem size={25} aria-hidden="true" /></div>
      <div><small>АРХИВ МАЯКА</small><h2 className="font-display">Реликвии</h2></div>
      <span className="relic-count" aria-label={`Собрано ${owned} из ${RELICS.length}`}><b>{owned}</b> / {RELICS.length}</span>
    </header>
    <details className="relic-bonuses">
      <summary>Бонусы коллекции</summary>
      {bonuses.length ? <dl>{bonuses.map(([key, value]) => <div key={key}><dt>{BONUS[key][0]}</dt><dd>{amountText(value, key)}</dd></div>)}</dl>
        : <p>Активны после сборки</p>}
    </details>
    <details className="relic-bonuses">
      <summary>Бонусы комплектов</summary>
      <dl>{RESONANCES.map((set) => {
        const { collected, value } = resonanceProgress(p, set);
        return <div key={set.name}><dt>{set.name}<small>{set.ids.map((id) => RELIC_BY_ID.get(id)?.name).join(' · ')}</small></dt>
          <dd>{collected} / {set.ids.length}{value > 0 && <small>{BONUS[set.key][0]} {amountText(value, set.key)}</small>}</dd></div>;
      })}</dl>
    </details>
    <div className="relic-toolbar"><span>КОЛЛЕКЦИЯ</span><button type="button" aria-pressed={onlyOwned} onClick={() => setOnlyOwned(!onlyOwned)}>Только собранные</button></div>
    {onlyOwned && !owned && <p className="relic-empty">Осколки · с этажа 3</p>}
    {groups.map(({ short, color, cards }) => {
      const acquired = cards.filter(item => relicProgress(p,item.id).level >= 0);
      const recent = acquired.reduce((first,item) => Math.min(first, order.get(item.id) ?? Infinity), Infinity);
      const priority = (item: Relic) => order.get(item.id) === recent ? 0 : ready.has(item) ? 1 : relicProgress(p,item.id).level >= 0 ? 2 : 3;
      const visible = (onlyOwned ? acquired : [...cards]).sort((a,b) => priority(a) - priority(b) ||
        (order.get(a.id) ?? RELICS.length) - (order.get(b.id) ?? RELICS.length));
      return visible.length > 0 && <section className="relic-group" key={short} style={{ borderTopColor: color }}>
        <h3>{short}<span>{acquired.length} / {cards.length}</span></h3>
        <div className="relic-grid">{visible.map((item) => <RelicCard key={item.id} relic={item} profile={p} act={act} ready={ready.has(item)} />)}</div>
      </section>;
    })}
  </section>;
}

function canUpgrade(profile: Profile, relic: Relic) {
  const progress = relicProgress(profile, relic.id);
  return (['level', 'star'] as const).some(track => {
    const cost = relicCost(relic, progress, track);
    return cost && cost.shards <= progress.shards && cost.coins <= profile.coins;
  });
}

function RelicCard({ relic, profile, act, ready }: { relic: Relic; profile: Profile; act: Act; ready: boolean }) {
  const progress = relicProgress(profile, relic.id);
  const rarity = RELIC_RARITIES[relic.tier];
  const owned = progress.level >= 0;
  return <Dialog.Root>
    <Dialog.Trigger className="relic-card" data-owned={owned} aria-label={`${relic.name}: ${owned ? `уровень ${progress.level}, звёзд ${progress.stars}` : `${progress.shards} из ${rarity.unlock} осколков`}`}>
      <span className="relic-tile" style={{ borderColor: rarity.color }}>
        <RelicIcon relic={relic} size={43} />
        {owned ? <span className="relic-level">+{progress.level}</span> : <LockKeyhole className="relic-lock" size={12} aria-hidden="true" />}
        {ready && <i className="relic-ready" title="Доступно улучшение" />}
      </span>
      <span className="relic-card-meta">{owned ? <span className="relic-stars">★ {progress.stars}</span> : <>
        <span className="relic-progress"><i style={{ width: `${Math.min(100, progress.shards * 100 / rarity.unlock)}%` }} /></span>
        <span>{progress.shards}/{rarity.unlock}</span>
      </>}</span>
    </Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="relic-backdrop" /><Dialog.Content className="relic-detail">
      <RelicDetail relic={relic} profile={profile} act={act} />
    </Dialog.Content></Dialog.Portal>
  </Dialog.Root>;
}

function RelicDetail({ relic, profile, act }: { relic: Relic; profile: Profile; act: Act }) {
  const rarity = RELIC_RARITIES[relic.tier];
  const progress = relicProgress(profile, relic.id);
  const owned = progress.level >= 0;
  const [track, setTrack] = useState<RelicTrack>(() => progress.level >= relicLevelCap(progress.stars) && progress.stars < rarity.stars ? 'star' : 'level');
  const [status, setStatus] = useState('');
  const cost = relicCost(relic, progress, track);
  const affordable = !!cost && cost.shards <= progress.shards && cost.coins <= profile.coins;
  const label = !owned ? 'Собрать' : track === 'level' ? 'Усилить' : 'Добавить звезду';
  const trial = relicTrial(profile, relic.id, progress.level);
  const effects = relicEffects(relic, Math.max(0, progress.level), progress.stars, profile);
  const projected = { ...progress, level: progress.level + Number(cost?.kind !== 'star'), stars: progress.stars + Number(cost?.kind === 'star') };
  if (cost?.kind === 'unlock') projected.trialStart = relic.id === 'giant-greatsword' || relic.id === 'bloom-of-eternity' ? profile.stats.kills : profile.stats.bossKills;
  const notes = cost ? limitNotes(heroStats(profile), heroStats({ ...profile, relics: { ...profile.relics, [relic.id]: projected } })) : [];
  const next = cost && owned ? relicEffects(relic, progress.level + Number(track === 'level'), progress.stars + Number(track === 'star'), profile) : null;
  return <>
    <Dialog.Close className="relic-close" aria-label="Закрыть карточку"><X size={21} /></Dialog.Close>
    <header className="relic-detail-header">
      <div className="relic-plinth" style={{ borderColor: rarity.color }}><RelicIcon relic={relic} size={78} /></div>
      <small style={{ color: rarity.color }}>{rarity.name}</small>
      <Dialog.Title className="font-display">{relic.name}</Dialog.Title>
      <Dialog.Description>{owned ? `Уровень +${progress.level} / +${relicLevelCap(progress.stars)} · ★ ${progress.stars} / ${Math.max(rarity.stars, progress.stars)}` : `Не собрана · с этажа ${rarity.floor}`}</Dialog.Description>
    </header>
    {owned && <div className="relic-tracks" role="group" aria-label="Способ улучшения">
      <button type="button" aria-pressed={track === 'level'} onClick={() => { setStatus(''); setTrack('level'); }}>Усиление</button>
      <button type="button" aria-pressed={track === 'star'} onClick={() => { setStatus(''); setTrack('star'); }}>Звёзды</button>
    </div>}
    {notes.map(note => <p className="relic-note" key={note}><Values text={note}/></p>)}
    <dl className="relic-effects">{effects.map(({ key, value, label: effect }, i) => value > 0 || (next?.[i].value ?? 0) > 0 ? <div key={effect}>
      <dt><small>{effect}</small>{BONUS[key][0]}</dt><dd>{amountText(value, key)}{next && next[i].value > value && <b> → {amountText(next[i].value, key)}</b>}</dd>
    </div> : null)}</dl>
    {trial && <p className="relic-trial"><span>{trial.label}</span><b>{trial.count * trial.step} / {trial.cap * trial.step}</b></p>}
    {cost ? <>
      <div className="relic-prices">
        <div data-short={progress.shards < cost.shards}><Gem size={16} aria-hidden="true" /><span>Осколки <b>{number(progress.shards)} / {number(cost.shards)}</b></span></div>
        {!!cost.coins && <div data-short={profile.coins < cost.coins}><Coins size={16} aria-hidden="true" /><span>Монеты <b>{number(profile.coins)} / {number(cost.coins)}</b></span></div>}
      </div>
      <button type="button" className="btn-primary relic-action" disabled={!affordable} onClick={() => {
        const success = !owned ? 'Реликвия собрана' : track === 'level' ? 'Уровень повышен' : 'Звезда добавлена';
        act(() => { const error = upgradeRelic(profile, relic.id, track); setStatus(error ?? success); return error; }, success);
      }}>{label}</button>
      {!affordable && <p className="relic-note">{progress.shards < cost.shards ? `Не хватает осколков: ${number(cost.shards - progress.shards)}` : `Не хватает монет: ${number(cost.coins - profile.coins)}`}</p>}
    </> : <p className="relic-note">{track === 'level' && progress.level < 30 ? 'Нужна звезда для роста уровня' : 'Максимум'}</p>}
    {status && <p className="relic-feedback" role="status">{status}</p>}
  </>;
}
