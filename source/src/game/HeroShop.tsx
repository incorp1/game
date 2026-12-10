import { useState } from 'react';
import { Gem, PackageOpen } from 'lucide-react';
import { chestInfo, HERO_CHEST_PRICE, HEROES, HERO_IDS, heroFocus, heroProgress, RARITIES, type HeroId } from './heroes';
import { openHeroChest, type Profile } from './model';

export function HeroShop({ p, act }: { p: Profile; act: (fn: () => string | null, message?: string) => void }) {
  const [id, select] = useState<HeroId>(() => heroFocus(p));
  const [confirming, confirm] = useState(false);
  const [result, setResult] = useState('');
  const hero = HEROES[id], odds = chestInfo(p, id), rarity = RARITIES[hero.rarity];
  const buy = () => {
    confirm(false);
    act(() => {
      const reward = openHeroChest(p, id);
      if ('error' in reward) { setResult(reward.error); return reward.error; }
      setResult(reward.amount ? `Получено: ${reward.amount} оск. · ${hero.name}` : 'Осколков нет. Гарантия стала ближе.');
      return null;
    }, 'Сундук открыт');
  };
  return <section className="overflow-hidden rounded-xl border border-[#634b32] bg-[#201b20]">
    <header className="flex items-center gap-3 border-b border-[#634b32] bg-[#352720] p-4">
      <span className="rounded-lg border border-[#8a653c] bg-[#231a17] p-3 text-[#f2b544]"><PackageOpen size={28} aria-hidden="true" /></span>
      <div><p className="text-xs uppercase tracking-widest text-[#dec29d]">Магазин</p><h1 className="font-display text-lg text-[#ffdda5]">Сундук героев</h1><p className="text-xs text-[#dfcabb]">Только за игровые монеты</p></div>
    </header>
    <div className="space-y-3 p-3">
      <label className="block text-sm font-semibold">Чьи осколки искать?
        <select className="mt-1 block min-h-11 w-full rounded border border-[#665248] bg-[#2c2429] px-2 text-sm" value={id} onChange={(e) => { select(e.target.value as HeroId); confirm(false); setResult(''); }}>
          {HERO_IDS.map((key) => <option key={key} value={key}>{HEROES[key].name} · {RARITIES[HEROES[key].rarity].label}</option>)}
        </select>
      </label>
      <div className="rounded-lg border border-[#4d4048] bg-[#171419] p-3">
        <div className="flex items-center gap-2 text-sm font-semibold" style={{color: rarity.color}}><Gem size={18} aria-hidden="true" />{hero.name}</div>
        <dl className="mt-2 space-y-1 text-sm text-[#ded0c4]">
          <div className="flex justify-between gap-2"><dt>Шанс в этом сундуке</dt><dd className="font-bold text-[#f6d6a7]">{odds.chance}%</dd></div>
          <div className="flex justify-between gap-2"><dt>Осколков при успехе</dt><dd>{odds.amount}</dd></div>
          <div className="flex justify-between gap-2"><dt>Уже собрано</dt><dd>{heroProgress(p, id).shards}</dd></div>
        </dl>
        <p className="mt-2 text-xs text-[#cbbdaf]">{odds.chance === 100 ? 'Следующий сундук гарантированно даст осколки.' : `Гарантия не позднее чем через ${odds.guarantee - odds.misses} открытий без успеха. Счётчик отдельный для каждого героя.`}</p>
      </div>
      <p className="text-xs text-[#cbbdaf]">Осколки дают только сундуки. Если осколки не выпали, монеты не возвращаются, но попытка приближает гарантию.</p>
      {confirming ? <div className="grid grid-cols-2 gap-2"><button className="btn-sec" onClick={() => confirm(false)}>Отмена</button><button className="btn-primary" disabled={p.coins < HERO_CHEST_PRICE} onClick={buy}>Открыть за {HERO_CHEST_PRICE}</button></div> :
        <button className="btn-primary w-full" disabled={p.coins < HERO_CHEST_PRICE} onClick={() => confirm(true)}>{p.coins < HERO_CHEST_PRICE ? `Не хватает ${HERO_CHEST_PRICE - p.coins} монет` : `Купить сундук · ${HERO_CHEST_PRICE} монет`}</button>}
      {result && <p role="status" className="rounded border border-[#66513a] bg-[#302820] p-2 text-sm text-[#f6d6a7]">{result}</p>}
    </div>
  </section>;
}
