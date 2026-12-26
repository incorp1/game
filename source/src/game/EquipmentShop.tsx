import { Effect } from './QuickInfo';
import * as Dialog from '@radix-ui/react-dialog';
import { Gem, Info } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { ASCENDED_BY_ID, ASCENDED_GEAR, EQUIPMENT_CHEST_PRICE, EQUIPMENT_GUARANTEE, FORGE_ESSENCE, NORMAL_CHEST_ODDS, SIGNATURES, S_REDEEM_COST, STONE_CHANCE, S_TOTAL_WEIGHT } from './ascended';
import { dismantleForEssence, divineMaterials, equipmentMisses, essenceMaterials, essenceYield, forgeDivineGear, forgeEssence, forgeMarks, itemName, openEquipmentChest, redeemSAtForge, Q_COLORS, Q_NAMES, type Profile } from './model';
import './ascended.css';
import './forge-panel.css';

type Props = { p: Profile; act: (fn: () => string | null, message?: string) => void };
type Prize = Extract<ReturnType<typeof openEquipmentChest>, { item: unknown }>;
const percent = (n: number) => `${n.toLocaleString('ru-RU')}%`;
export function GearArt({ base, size = 48 }: { base: string; size?: number }) {
  const grade = ASCENDED_BY_ID.get(base)?.grade;
  return <span className="asc-art" style={{ width: size, height: size }}><img src={`./assets/item/${base}.webp`} width={size} height={size} alt="" className="object-contain" />{grade && <b className="asc-insignia" data-grade={grade} aria-label={`Класс ${grade}`}>{grade}</b>}</span>;
}
export function EquipmentShop({ p, act, onBag }: Props & { onBag: (id: string) => void }) {
  const [confirm, setConfirm] = useState(false);
  const [prize, setPrize] = useState<Prize | null>(null);
  const [sequence, setSequence] = useState(0);
  const misses = equipmentMisses(p), left = EQUIPMENT_GUARANTEE - misses;
  return <section className="market-stack" aria-label="Сундук экипировки">
    <article className="market-chest asc-chest relative">
      <Dialog.Root><Dialog.Trigger className="expedition-loot" aria-label="Шансы выпадения"><Info size={19} /></Dialog.Trigger><Dialog.Portal><Dialog.Overlay className="inv-overlay" /><Dialog.Content className="inv-sheet" aria-describedby={undefined}>
        <div className="inv-sheet-head"><Dialog.Title className="font-display">Шансы выпадения</Dialog.Title><Dialog.Close className="btn-sec" aria-label="Закрыть">×</Dialog.Close></div>
        <div className="market-odds inv-sheet-scroll"><div className="asc-odds">
          <p><b>Эпическая экипировка S</b><strong>{percent(left === 1 ? 100 : S_TOTAL_WEIGHT / 100)}</strong></p>
          {NORMAL_CHEST_ODDS.map(({ q, weight }) => <p key={q}><b>{Q_NAMES[q]}</b><strong>{percent(left === 1 ? 0 : weight / 100)}</strong></p>)}
          <p><b>Дополнительно: 3 камня</b><strong>{percent(STONE_CHANCE)}</strong></p>
        </div><p>1 предмет. Шансы S: оружие 0,10%, броня 0,14%, кольцо 0,17%, браслет и амулет по 0,13% на серию.</p><p>После 59 открытий подряд без S следующий сундук даёт один из 15 S-предметов с равными шансами. SS создаётся только в кузнице.</p></div>
      </Dialog.Content></Dialog.Portal></Dialog.Root>
      <div className="market-intro asc-intro"><img src="./assets/ui/shop-chest.webp" width="100" height="100" alt="" /><div><p className="market-kicker">АРСЕНАЛ МАЯКОВ</p><h2 className="font-display">Призматический сундук</h2><p className="asc-subtitle">1 предмет · Шанс на 3 камня</p></div></div>
      <div className="asc-samples" aria-label="Примеры S-наград">{['s-0-0', 's-1-1', 's-2-2'].map((id) => <div key={id} className="asc-sample" title={ASCENDED_BY_ID.get(id)?.name}><GearArt base={id} size={40} /></div>)}<div className="asc-sample asc-stone" title="Камни возвышения"><Gem size={24} /></div></div>
      <div className="market-guarantee"><div><b>Гарантия S</b><span>{left === 1 ? 'Следующий' : `Макс. через ${left} откр.`}</span></div><div className="asc-track" role="progressbar" aria-label="Гарантия класса S" aria-valuemin={0} aria-valuemax={60} aria-valuenow={misses}><i style={{ width: `${misses / 59 * 100}%` }} /></div></div>
      {confirm ? <div className="grid grid-cols-2 gap-2"><button className="btn-sec" onClick={() => setConfirm(false)}>Отмена</button><button className="btn-primary" onClick={() => { setConfirm(false); act(() => { const next = openEquipmentChest(p); if ('error' in next) return next.error; setPrize(next); setSequence(sequence + 1); return null; }, 'Сундук открыт'); }}>Открыть · {EQUIPMENT_CHEST_PRICE}</button></div> : <button className="btn-primary w-full" disabled={p.coins < EQUIPMENT_CHEST_PRICE} onClick={() => setConfirm(true)}>{p.coins < EQUIPMENT_CHEST_PRICE ? `Не хватает ${EQUIPMENT_CHEST_PRICE - p.coins} монет` : `Открыть · ${EQUIPMENT_CHEST_PRICE} монет`}</button>}
    </article>
    <label className="market-motion"><input type="checkbox" checked={p.chestAnimation} onChange={(event) => { const checked = event.target.checked; act(() => { p.chestAnimation = checked; return null; }); }} /> Анимация сундука</label>
    <div aria-live="polite">{prize && <div key={sequence} className={`market-reward asc-reward ${p.chestAnimation ? 'market-reveal' : ''}`} style={{ '--rarity': Q_COLORS[prize.item.q] } as CSSProperties}><GearArt base={prize.item.base} size={54} /><div><small>{Q_NAMES[prize.item.q]}</small><b>{itemName(prize.item)}</b>{prize.stones > 0 && <strong>+{prize.stones} камня</strong>}</div><button className="btn-sec" onClick={() => onBag(prize.item.id)}>В сумку ›</button></div>}</div>
  </section>;
}

type ForgePanel = 'upgrade' | 'ss' | 'scrap' | 'engrave' | 'exchange';
const choices = ASCENDED_GEAR.filter(item => item.grade === 'S');

export function DivineForge({ p, act, panel, onPanel, children }: Props & {
  panel: ForgePanel; onPanel: (panel: ForgePanel) => void; children: React.ReactNode;
}) {
  const [id, setId] = useState('ss-weapon');
  const [scrap, setScrap] = useState('');
  const [sTarget, setSTarget] = useState('s-0-0');
  const [confirm, setConfirm] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const target = ASCENDED_BY_ID.get(id)!;
  const materials = panel === 'ss' ? divineMaterials(p, id) : [];
  const eligible = selected.filter((id) => materials.some((item) => item.id === id));
  const allScrap = panel === 'scrap' ? essenceMaterials(p) : [];
  const scrapItem = allScrap.find((item) => item.id === scrap);
  const essence = forgeEssence(p);
  const marks = forgeMarks(p);
  const ready = marks >= S_REDEEM_COST;
  const exchange = panel === 'exchange';
  const reward = ASCENDED_BY_ID.get(sTarget)!;
  return <div className="smith">
    <button className="smith-marks" aria-expanded={exchange} onClick={() => onPanel(exchange ? 'upgrade' : 'exchange')}>
      <span className="smith-rank">S</span>
      <span className="smith-balance">
        <span>Знаки экспедиции <b>{marks} / {S_REDEEM_COST}</b></span>
        <span className="smith-track"><span style={{ width: Math.min(100, marks * 100 / S_REDEEM_COST) + '%' }} /></span>
      </span>
      <strong>{exchange ? 'Свернуть' : ready ? 'Обменять' : 'Выбрать'}</strong>
    </button>
    {children}
    {exchange && <section className="smith-body" aria-label="Обмен знаков">
      <h3 className="font-display">Эпический предмет S</h3>
      <p>За босса с 7-го этажа: 1 знак на обычном, 2 на героическом, 3 на эпическом.</p>
      <div className="smith-grid" role="group" aria-label="Выбрать награду">
        {choices.map(item => <button key={item.id} aria-label={item.name} aria-pressed={item.id === sTarget}
          onClick={() => { setSTarget(item.id); setConfirm(false); }}><GearArt base={item.id} size={36} /></button>)}
      </div>
      <div className="smith-preview" aria-live="polite"><b>{reward.name}</b>
        {SIGNATURES[sTarget] && <div className="field-tip"><Effect text={SIGNATURES[sTarget]} /></div>}
      </div>
      <button className="btn-primary w-full" disabled={!ready} onClick={() => {
        if (!confirm) return setConfirm(true);
        setConfirm(false);
        act(() => redeemSAtForge(p, sTarget), 'Получено: ' + reward.name);
      }}>{!ready ? 'Осталось собрать: ' + (S_REDEEM_COST - marks) : (confirm ? 'Подтвердить' : 'Обменять') + ' · ' + S_REDEEM_COST + ' знаков'}</button>
      {confirm && <button className="btn-sec w-full" onClick={() => setConfirm(false)}>Отмена</button>}
    </section>}
    {panel === 'ss' && <section className="asc-forge smith-body" aria-label="Ковка SS">
    <label>Предмет<select className="btn-sec" value={id} onChange={(e) => { setId(e.target.value); setSelected([]); setConfirm(false); }}>{ASCENDED_GEAR.filter((item) => item.grade === 'SS').map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
    <div className="asc-recipe"><GearArt base={id} size={60} /><div><b>{target.name}</b><div className="field-tip"><Effect text={SIGNATURES[id]}/></div></div></div>
    <p>Мифические S в слоте: {materials.length} доступны · нужно 2</p>
    {materials.length > 0 && <label>Материалы<select className="btn-sec" value="" onChange={(e) => { const item = e.target.value; setSelected((prior) => prior.includes(item) ? prior.filter((id) => id !== item) : [...prior.slice(-1), item]); setConfirm(false); }}><option value="">Выбрано: {eligible.length} из 2</option>{materials.map((item) => <option key={item.id} value={item.id}>{eligible.includes(item.id) ? '✓ ' : ''}{itemName(item)} · {item.id}</option>)}</select></label>}
    <p>Эссенция: <b>{essence} / {FORGE_ESSENCE}</b> · Камни: <b>{p.specialStones}</b></p>
    <button className="btn-primary w-full" disabled={eligible.length !== 2 || essence < FORGE_ESSENCE} onClick={() => { if (!confirm) return setConfirm(true); setConfirm(false); act(() => forgeDivineGear(p, id, eligible), 'Предмет SS создан'); }}>{confirm ? 'Подтвердить расход материалов' : 'Выковать SS'}</button>
    {confirm && <button className="btn-sec" onClick={() => setConfirm(false)}>Отмена</button>}
    </section>}
    {panel === 'scrap' && <section className="asc-forge smith-body">
      <h3 className="font-display">Разбор · {essence} эссенции</h3>
      <p>Эссенция нужна для ковки SS. Разбор нельзя отменить.</p>
      <label>Обычная экипировка<select className="btn-sec" value={scrapItem?.id ?? ''} onChange={(e) => { setScrap(e.target.value); setConfirm(false); }}><option value="">Выбрать из сумки</option>{allScrap.map((item) => <option key={item.id} value={item.id}>{itemName(item)} · {Q_NAMES[item.q]} · {item.id}</option>)}</select></label>
    <button className="btn-sec" disabled={!scrapItem} onClick={() => { if (!confirm) return setConfirm(true); setConfirm(false); if (scrapItem) act(() => dismantleForEssence(p, scrapItem.id), 'Эссенция получена'); setScrap(''); }}>{scrapItem ? `${confirm ? 'Подтвердить' : 'Разобрать'} · +${essenceYield(scrapItem)} эссенции` : 'Разобрать'}</button>
      {confirm && <button className="btn-sec" onClick={() => setConfirm(false)}>Отмена</button>}
    </section>}
  </div>;
}
