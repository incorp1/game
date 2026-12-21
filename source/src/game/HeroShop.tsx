import * as Dialog from '@radix-ui/react-dialog';
import { Gift } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { chestMisses, chestPool, HERO_CHEST_PRICE, HEROES, HERO_IDS, heroNeedsShards, heroPortrait, heroProgress, LEGENDARY_GUARANTEE, rankShardCost, RARITIES } from './heroes';
import { DROP_CHANCE, DROP_LIMIT, ticketsToday, openHeroChest, type Profile } from './model';
import './shop.css';

type Reward = Extract<ReturnType<typeof openHeroChest>, { id: string }>;

export function HeroShop({ p, act, onHeroes }: { p: Profile; act: (fn: () => string | null, message?: string) => void; onHeroes: () => void }) {
  const [reward, setReward] = useState<(Reward & { sequence: number }) | null>(null);
  const [confirming, confirm] = useState(false);
  const left = LEGENDARY_GUARANTEE - chestMisses(p);
  const odds = chestPool(p);
  const hasS = HERO_IDS.some((id) => HEROES[id].gradeS && heroNeedsShards(p, id));
  const tickets = p.heroTickets ?? 0;
  const affordable = p.coins >= HERO_CHEST_PRICE && odds.length > 0;
  const open = () => {
    confirm(false);
    act(() => {
      const result = openHeroChest(p, tickets > 0);
      if ('error' in result) return result.error;
      setReward((previous) => ({ ...result, sequence: (previous?.sequence ?? 0) + 1 }));
      return null;
    }, 'Сундук открыт');
  };
  return <section className="market-stack" aria-label="Сундук героев">
    <article className="market-chest relative">
      <Dialog.Root>
        <Dialog.Trigger className="expedition-loot" aria-label="Шансы и осколки героев"><Gift size={19} aria-hidden="true" /></Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="inv-overlay" />
          <Dialog.Content className="inv-sheet" aria-describedby={undefined}>
            <div className="inv-sheet-head"><Dialog.Title className="font-display">Шансы и осколки</Dialog.Title><Dialog.Close className="btn-sec" aria-label="Закрыть">×</Dialog.Close></div>
            <div className="market-odds inv-sheet-scroll">      <div className="market-table">
        {odds.map((entry) => {
          const { id } = entry;
          const hero = HEROES[id], r = heroProgress(p, id);
          const goal = r.open ? rankShardCost(r.rank, id) : hero.cost;
          return <div className="market-row" key={id} style={{ '--rarity': RARITIES[hero.rarity].color } as CSSProperties}>
            <img src={heroPortrait(id, true)} width="36" height="36" alt="" /><div><b>{hero.name}</b><span>{r.open ? goal ? 'До ранга' : 'Макс. ранг' : 'До открытия'} · {r.shards}{goal ? `/${goal}` : ''} оск.</span></div>
            <div><b>{entry.chance.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}%</b><span>{entry.min}–{entry.max} оск.</span></div>
          </div>;
        })}
      </div>
      <p>Малые наборы чаще. Больше осколков с рангов 3 и 5. Герои на максимуме не выпадают. Класс S сбрасывает гарантию.</p>
</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <div className="market-intro" style={{paddingRight: 46}}>
        <img src="./assets/ui/shop-chest.webp" width="104" height="104" alt="" />
        <div><p className="market-kicker">ОСКОЛКИ ОДНОГО ГЕРОЯ</p><h2 className="font-display">Сундук героев</h2></div>
      </div>
      {hasS && <div className="market-guarantee">
        <div><b>Осколки S</b><span>{left === 1 ? 'Следующий' : `Макс. через ${left} откр.`}</span></div>
        <div className="market-track" style={{ gridTemplateColumns: `repeat(${LEGENDARY_GUARANTEE}, minmax(0, 1fr))` }} aria-hidden="true">{Array.from({ length: LEGENDARY_GUARANTEE }, (_, i) => <i key={i} className={i >= LEGENDARY_GUARANTEE - left ? '' : 'filled'} />)}</div>
      </div>}
      <p className="text-center text-xs text-[#ced7df]">За победу на этаже · {DROP_CHANCE * 100}% на открытие<br/>Получено сегодня: {ticketsToday(p)}/{DROP_LIMIT}</p>
      {tickets > 0 ? <button className="btn-primary w-full" disabled={!odds.length} onClick={open}>{odds.length ? 'Открыть бесплатно · ×' + tickets : 'Все герои развиты'}</button> : confirming ? <div className="grid grid-cols-2 gap-2"><button className="btn-sec" onClick={() => confirm(false)}>Отмена</button><button className="btn-primary" disabled={!affordable} onClick={open}>Открыть · {HERO_CHEST_PRICE}</button></div> : <button className="btn-primary w-full" disabled={!affordable} onClick={() => confirm(true)}>{affordable ? `Открыть · ${HERO_CHEST_PRICE} монет` : !odds.length ? 'Все герои на максимальном ранге' : `Не хватает монет: ${HERO_CHEST_PRICE - p.coins}`}</button>}
    </article>
    <label className="market-motion"><input type="checkbox" checked={p.chestAnimation} onChange={(e) => { const checked = e.target.checked; act(() => { p.chestAnimation = checked; return null; }); }} /> Анимация сундука</label>
    <div aria-live="polite">{reward && <div key={reward.sequence} className={`market-reward ${p.chestAnimation ? 'market-reveal' : ''}`} style={{ '--rarity': RARITIES[HEROES[reward.id].rarity].color } as CSSProperties}>
      <div className="market-prize-art"><img src={heroPortrait(reward.id, true)} width="56" height="56" alt="" />{p.chestAnimation && <img className="market-lid" src="./assets/ui/shop-chest.webp" width="56" height="56" alt="" />}</div><div><small>ИЗ СУНДУКА</small><b>{HEROES[reward.id].name}</b><strong>{reward.amount ? `+${reward.amount} осколков` : 'Достигнут предел запаса'}</strong></div><button className="btn-sec" onClick={onHeroes}>Герои ›</button>
    </div>}</div>

  </section>;
}
