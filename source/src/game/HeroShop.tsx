import { useState, type CSSProperties } from 'react';
import { chestMisses, CHEST_QUANTITY_WEIGHTS, HERO_CHEST_ODDS, HERO_CHEST_PRICE, HEROES, HERO_IDS, heroPortrait, heroProgress, LEGENDARY_GUARANTEE, rankShardCost, RARITIES } from './heroes';
import { bindRng, openHeroChest, type Profile } from './model';
import './shop.css';

type Reward = Extract<ReturnType<typeof openHeroChest>, { id: string }>;

export function HeroShop({ p, act, onHeroes }: { p: Profile; act: (fn: () => string | null, message?: string) => void; onHeroes: () => void }) {
  const [reward, setReward] = useState<Reward | null>(null);
  const [confirming, confirm] = useState(false);
  const left = LEGENDARY_GUARANTEE - chestMisses(p);
  const affordable = p.coins >= HERO_CHEST_PRICE;
  const open = () => {
    confirm(false);
    act(() => {
      bindRng(p);
      const result = openHeroChest(p);
      if ('error' in result) return result.error;
      setReward(result);
      return null;
    }, 'Сундук открыт');
  };
  return <section className="market-stack" aria-label="Сундук героев">
    <article className="market-chest">
      <div className="market-intro">
        <img src="./assets/ui/shop-chest.webp" width="104" height="104" alt="" />
        <div><p className="market-kicker">ОСКОЛКИ ГЕРОЕВ</p><h2 className="font-display">Сундук маяков</h2><p>Каждое открытие даёт осколки одного из четырёх героев.</p></div>
      </div>
      <div className="market-guarantee">
        <div><b>Гарантия охотницы</b><span>{left === 1 ? 'Следующий сундук' : `Не позднее чем через ${left} откр.`}</span></div>
        <div className="market-track" aria-hidden="true">{Array.from({ length: LEGENDARY_GUARANTEE }, (_, i) => <i key={i} className={i >= LEGENDARY_GUARANTEE - left ? '' : 'filled'} />)}</div>
      </div>
      {confirming ? <div className="grid grid-cols-2 gap-2"><button className="btn-sec" onClick={() => confirm(false)}>Отмена</button><button className="btn-primary" disabled={!affordable} onClick={open}>Открыть · {HERO_CHEST_PRICE}</button></div> : <button className="btn-primary w-full" disabled={!affordable} onClick={() => confirm(true)}>{affordable ? `Купить сундук · ${HERO_CHEST_PRICE} монет` : `Не хватает монет: ${HERO_CHEST_PRICE - p.coins}`}</button>}
      {!affordable && <p className="market-note">Цена: {HERO_CHEST_PRICE} монет · заработай их в походах</p>}
    </article>
    <div aria-live="polite">{reward && <div className="market-reward" style={{ '--rarity': RARITIES[HEROES[reward.id].rarity].color } as CSSProperties}>
      <img src={heroPortrait(reward.id, true)} width="44" height="44" alt="" /><div><small>ИЗ СУНДУКА</small><b>{HEROES[reward.id].name}</b><span>{reward.amount ? `+${reward.amount} осколков` : 'Достигнут предел запаса'}</span></div><button className="btn-sec" onClick={onHeroes}>Герои ›</button>
    </div>}</div>
    <details className="market-odds">
      <summary>Шансы и осколки героев</summary>
      <div className="market-table">
        {HERO_IDS.map((id) => {
          const hero = HEROES[id], r = heroProgress(p, id), odds = HERO_CHEST_ODDS[id];
          const goal = r.open ? rankShardCost(r.rank) : hero.cost;
          return <div className="market-row" key={id} style={{ '--rarity': RARITIES[hero.rarity].color } as CSSProperties}>
            <img src={heroPortrait(id, true)} width="36" height="36" alt="" /><div><b>{hero.name}</b><span>{r.open ? goal ? 'До ранга' : 'Макс. ранг' : 'До открытия'} · {r.shards}{goal ? `/${goal}` : ''} оск.</span></div>
            <div><b>{left === 1 ? id === 'huntress' ? 100 : 0 : odds.chance}%</b><span>{odds.min}–{odds.min + CHEST_QUANTITY_WEIGHTS.length - 1} оск.</span></div>
          </div>;
        })}
      </div>
      <p>От минимума к максимуму: {CHEST_QUANTITY_WEIGHTS.join('%, ')}%. Награда охотницы сбрасывает счётчик.</p>
    </details>
  </section>;
}
