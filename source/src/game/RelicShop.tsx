import { useState, type CSSProperties } from 'react';
import { openRelicChest, type Profile } from './model';
import { RELIC_PRICE, relicChestOdds, STACK_CHANCES } from './relic-chest';
import { RELIC_RARITIES, relicProgress, type Relic } from './relics';
import { RelicIcon } from './RelicVault';
import './relic-shop.css';

interface Props {
  p: Profile;
  act: (action: () => string | null, message: string) => void;
  onCollection: () => void;
}
const percent = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + '%';
export function RelicShop({ p, act, onCollection }: Props) {
  const [confirm, setConfirm] = useState(false);
  const [reward, setReward] = useState<{ relic: Relic; amount: number; sequence: number }>();
  const { rows, top, guarantee, misses, forced } = relicChestOdds(p);
  const unavailable = p.maxHorizon < 3 ? 'Доступно с 3-го этажа' : !rows.some(r => r.pool.length) ? 'Все доступные осколки собраны' : p.coins < RELIC_PRICE ? `Не хватает монет: ${RELIC_PRICE - p.coins}` : '';
  const buy = () => {
    setConfirm(false);
    act(() => {
      const result = openRelicChest(p);
      if ('error' in result) return result.error ?? 'Сундук недоступен';
      setReward(old => ({ ...result, sequence: (old?.sequence ?? 0) + 1 }));
      return null;
    }, 'Осколки добавлены в коллекцию');
  };
  const progress = reward && relicProgress(p, reward.relic.id);
  const rarity = reward && RELIC_RARITIES[reward.relic.tier];
  return <section className="market-stack" aria-label="Сундук реликвий">
    <article className="market-chest relic-offer">
      <div className="market-intro">
        <img src="./assets/ui/shop-chest.webp" width={104} height={104} alt="" />
        <div><p className="market-kicker">ХРАНИЛИЩЕ МАЯКОВ</p><h2 className="font-display">Сундук реликвий</h2><p className="asc-subtitle">Осколки одной реликвии</p></div>
      </div>
      {guarantee > 0 && <div className="market-guarantee">
        <div><b>{rows[top].rarity.name} реликвия · осколки</b><span>{forced ? 'В следующем сундуке' : `Гарантия через ${guarantee - misses} откр.`}</span></div>
        <div className="market-track" style={{gridTemplateColumns:`repeat(${guarantee},1fr)`}} aria-hidden="true">{Array.from({length:guarantee},(_,i)=><i key={i} className={i<misses?'filled':''}/>)}</div>
      </div>}
      {confirm ? <div className="grid grid-cols-2 gap-2"><button className="btn-sec" onClick={()=>setConfirm(false)}>Отмена</button><button className="btn-primary" disabled={!!unavailable} onClick={buy}>Открыть · {RELIC_PRICE}</button></div> : <button className="btn-primary w-full" disabled={!!unavailable} onClick={()=>setConfirm(true)}>{unavailable || `Купить сундук · ${RELIC_PRICE} монет`}</button>}
    </article>
    <div aria-live="polite">{reward && progress && rarity && <div key={reward.sequence} className={`market-reward relic-prize ${p.chestAnimation?'market-reveal':''}`} style={{'--rarity':rarity.color} as CSSProperties}>
      <div className="market-prize-art"><RelicIcon relic={reward.relic} size={52}/>{p.chestAnimation && <img className="market-lid" src="./assets/ui/shop-chest.webp" alt="" width={56} height={56}/>}</div>
      <div><small>{rarity.name}</small><b>{reward.relic.name}</b><strong>+{reward.amount} оск. · {progress.level < 0 ? progress.shards >= rarity.unlock ? 'Можно собрать' : `${progress.shards}/${rarity.unlock}` : `Всего: ${progress.shards}`}</strong></div>
      <button className="btn-sec" onClick={onCollection}>Реликвии ›</button>
    </div>}</div>
    <section className="relic-odds"><h3>Шансы следующего открытия</h3>
      {rows.slice().reverse().map(row => <div key={row.tier} style={{color:row.rarity.color}}>
        <b>{row.rarity.name}</b><span>{p.maxHorizon<row.rarity.floor ? `С ${row.rarity.floor}-го этажа` : !row.pool.length ? 'Собрано' : `${row.stacks.join(' / ')} оск.`}</span><b>{percent(row.chance)}</b>
      </div>)}
      <details><summary>Как распределяются осколки</summary>
        <p>Три количества в строке выпадают с шансами {STACK_CHANCES.map(percent).join(' / ')} соответственно. Внутри редкости все доступные реликвии равновероятны.</p>
        <p>Сундук выдаёт не больше, чем нужно до полного развития. Если осколков уже достаточно, реликвия исключается. Шансы оставшихся редкостей пересчитываются.</p>
        <p>При двух и более редкостях гарантия действует на старшую: эпическая — за 5 открытий, легендарная — за 10, высшая — за 25. Выпадение старшей редкости или её смена начинает отсчёт заново.</p>
      </details>
    </section>
    <label className="market-motion"><input type="checkbox" checked={p.chestAnimation} onChange={e=>{const checked=e.target.checked; act(()=>{p.chestAnimation=checked;return null;},'Настройки сохранены');}}/> Анимация сундука</label>
  </section>;
}
