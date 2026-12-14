import { useState } from 'react';
import { Gem, Search, X } from 'lucide-react';
import type { Profile } from './model';
import { BONUS, focusRelic, RELICS, RELIC_BY_ID, RELIC_RARITIES, RELIC_SLOTS, relicCost, relicEffects, relicProgress, toggleRelic, upgradeRelic, type Relic, type Tier } from './relics';
import './relics.css';

const PAGE_SIZE = 15;
export const RelicIcon = ({ relic, size = 40 }: { relic: Relic; size?: number }) => (
  <span aria-hidden="true" className="relic-icon" style={{ width: size, height: size, backgroundSize: `${size * 10}px ${size * 11}px`,
    backgroundPosition: `-${(relic.icon % 10) * size}px -${Math.floor(relic.icon / 10) * size}px` }} />
);
const amountText = (value: number, key: keyof typeof BONUS) => `+${value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}${['armor', 'crit', 'critPower', 'dodge'].includes(key) ? '' : '%'}`;

export default function RelicVault({ profile: p, act }: { profile: Profile; act: (fn: () => string | null, ok?: string) => void }) {
  const [filter, setFilter] = useState<Tier | 'all' | 'owned'>('all');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<string | null>(null);
  const owned = RELICS.filter((relic) => relicProgress(p, relic.id).level >= 0).length;
  const slots = p.relicSlots ?? [];
  const cards = RELICS.filter((relic) => (filter === 'all' || (filter === 'owned' ? relicProgress(p, relic.id).level >= 0 : relic.tier === filter)) &&
    `${relic.name} ${relicEffects(relic, 0, 0).map(({ key }) => BONUS[key][0]).join(' ')}`.toLowerCase().includes(search.trim().toLowerCase()));
  const relic = RELIC_BY_ID.get(selected ?? '');
  const progress = relic && relicProgress(p, relic.id);
  const planned = RELIC_BY_ID.get(p.relicFocus ?? '') ?? RELICS[0];
  const cost = relic && progress && relicCost(relic, progress);
  const rarity = relic && RELIC_RARITIES[relic.tier];
  return <section className="relic-vault">
    <header className="relic-header"><div><Gem size={15} aria-hidden="true" /> <span>КОЛЛЕКЦИЯ МАЯКА</span></div><h2>Реликвии</h2><p>Собирайте осколки в походах и используйте до трёх реликвий за раз.</p></header>
    <div className="relic-slots" aria-label="Активные реликвии">{Array.from({ length: RELIC_SLOTS }, (_, i) => {
      const item = RELIC_BY_ID.get(slots[i] ?? '');
      return item ? <button type="button" key={i} aria-label={item.name} onClick={() => setSelected(item.id)}><RelicIcon relic={item} size={34} /><span>{item.name}</span></button>
        : <div key={i}><Gem size={20} aria-hidden="true" /><span>Свободный слот</span></div>;
    })}</div>
    <p className="relic-hint">Поиск: <b>{planned.name}</b> · добыча сохраняется после победы над боссом. Этажи более чем на 6 ниже открытого не дают осколков.</p>
    <label className="relic-search"><Search size={16} aria-hidden="true" /><input aria-label="Поиск реликвии" placeholder="Название или эффект" value={search} onChange={(e) => { setSearch(e.target.value); setLimit(PAGE_SIZE); }} /></label>
    <div className="relic-toolbar"><label>Коллекция <select aria-label="Фильтр реликвий" value={filter} onChange={(e) => {
      const value = e.target.value; setFilter(value === 'all' || value === 'owned' ? value : Number(value) as Tier); setLimit(PAGE_SIZE);
    }}><option value="all">Все редкости</option><option value="owned">Собранные</option>{RELIC_RARITIES.map((r, tier) => <option key={r.short} value={tier}>{r.short}</option>)}</select></label><span>{owned} / {RELICS.length}</span></div>
    <div className="relic-cards">{cards.slice(0, limit).map((item) => {
      const current = relicProgress(p, item.id), quality = RELIC_RARITIES[item.tier];
      return <button type="button" key={item.id} className="relic-card" style={{ borderTopColor: quality.color }} onClick={() => setSelected(item.id)}>
        <RelicIcon relic={item} /><b>{item.name}</b><span style={{ color: quality.color }}>{slots.includes(item.id) ? 'Активна' : current.level >= 0 ? `Ур. ${current.level} · ${current.stars}★` : `${current.shards}/${quality.unlock} оск.`}</span>
      </button>;
    })}</div>
    {!cards.length && <p className="relic-hint">Подходящих реликвий нет.</p>}
    {cards.length > limit && <button className="btn-sec w-full" onClick={() => setLimit((value) => value + PAGE_SIZE)}>Показать ещё · {cards.length - limit}</button>}
    {relic && progress && rarity && <div className="relic-backdrop" onClick={() => setSelected(null)}>
      <section role="dialog" aria-modal="true" aria-label={relic.name} className="relic-detail" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') setSelected(null); }}>
        <button className="relic-close" autoFocus aria-label="Закрыть карточку" onClick={() => setSelected(null)}><X size={19} /></button>
        <header><RelicIcon relic={relic} size={62} /><div><span style={{ color: rarity.color }}>{rarity.name} · с этажа {rarity.floor}</span><h3>{relic.name}</h3><p>{progress.level < 0 ? 'Не собрана' : `Уровень ${progress.level}/30 · ${progress.stars}/8 ★`}</p></div></header>
        <dl>{relicEffects(relic, Math.max(0, progress.level), progress.stars).filter(({ value }) => value > 0).map(({ key, value, label }) => <div key={label}><dt><small>{label}</small>{BONUS[key][0]}</dt><dd>{amountText(value, key)}</dd></div>)}</dl>
        <p className="relic-hint">Осколки: <b>{progress.shards}</b> · Пыль: <b>{p.dust}</b></p>
        {cost ? <button type="button" className="btn-primary w-full" disabled={progress.shards < cost.shards || p.dust < cost.dust} onClick={() => act(() => upgradeRelic(p, relic.id), 'Реликвия обновлена')}>
          {cost.kind === 'unlock' ? 'Собрать' : cost.kind === 'star' ? 'Добавить звезду' : 'Повысить уровень'} · {[cost.shards ? `${cost.shards} оск.` : '', cost.dust ? `${cost.dust} пыли` : ''].filter(Boolean).join(' + ')}
        </button> : <p className="relic-hint">Максимальный уровень и звёзды.</p>}
        {progress.level >= 0 && <button type="button" className="btn-sec w-full" onClick={() => act(() => toggleRelic(p, relic.id), 'Активные реликвии обновлены')}>{slots.includes(relic.id) ? 'Снять' : 'В активный слот'}</button>}
        <button type="button" className="btn-sec w-full" disabled={p.maxHorizon < rarity.floor} onClick={() => act(() => focusRelic(p, relic.id), 'Цель поиска обновлена')}>{p.relicFocus === relic.id ? 'Снять цель поиска' : `Искать осколки${p.maxHorizon < rarity.floor ? ` · с этажа ${rarity.floor}` : ''}`}</button>
      </section>
    </div>}
  </section>;
}
