import { useState } from 'react';
import {
  BASES, SLOTS, SLOT_NAMES, SLOT_PROPS, PROPS, Q_COLORS, Q_NAMES, baseOf, itemName, isEquipped, findItem, heroStats,
  craftBlank, craftPattern, craftEpic, craftPotion, craftScroll, craftSeal, temper, temperCost, disassemble, dustValue,
  sharpInfo, sharpen, bookUpgrade, bookUpgradeCost, bookBind, setBranch, notch, NOTCH, markDamage, xpNeed, freePoints,
  saveProfile, importProfile, newProfile, type Profile, type Item, type PropKey, type Err,
} from './model';
import { ENAMES, LESSONS, ATTACK_NAMES } from './engine';

type Tab = 'run' | 'gear' | 'forge' | 'school' | 'hero' | 'bestiary';
const TABS: [Tab, string][] = [['run', 'Поход'], ['gear', 'Снаряжение'], ['forge', 'Кузница'], ['school', 'Школа'], ['hero', 'Герой'], ['bestiary', 'Бестиарий']];

export default function Camp({ profile, onStart }: { profile: Profile; onStart: (training: boolean) => void }) {
  const [tab, setTab] = useState<Tab>('run');
  const [, force] = useState(0);
  const [msg, setMsg] = useState<string>('');
  const p = profile;
  const act = (fn: () => Err | string | null, ok = 'Готово') => {
    const e = fn(); saveProfile(p); force((x) => x + 1); setMsg(e ?? ok); setTimeout(() => setMsg(''), 2200);
  };
  return (
    <div className="flex h-full flex-col bg-[#121014] text-[#ece6da]">
      <header className="flex items-center justify-between border-b border-[#3a3440] px-3 py-2">
        <div>
          <div className="font-display text-base leading-tight text-[#f2b544]">Колодец погасших маяков</div>
          <div className="text-[11px] text-[#a59d92]">Ур. {p.level} · горизонт {p.horizon} · побед {p.stats.wins}</div>
        </div>
        <Wallet p={p} />
      </header>
      <main className="flex-1 overflow-y-auto px-3 py-3">
        {tab === 'run' && <RunTab p={p} onStart={onStart} act={act} />}
        {tab === 'gear' && <GearTab p={p} act={act} />}
        {tab === 'forge' && <ForgeTab p={p} act={act} />}
        {tab === 'school' && <SchoolTab p={p} act={act} />}
        {tab === 'hero' && <HeroTab p={p} act={act} />}
        {tab === 'bestiary' && <BestiaryTab p={p} onStart={onStart} />}
      </main>
      {msg && <div className="mx-3 mb-2 rounded border border-[#3a3440] bg-[#27232b] px-3 py-2 text-center text-sm">{msg}</div>}
      <nav className="grid grid-cols-6 border-t border-[#3a3440] bg-[#1d1a20]">
        {TABS.map(([k, n]) => (
          <button key={k} onClick={() => setTab(k)} className={`min-h-[48px] text-[10.5px] font-semibold ${tab === k ? 'text-[#f2b544]' : 'text-[#a59d92]'}`}>{n}</button>
        ))}
      </nav>
    </div>
  );
}

type Act = (fn: () => Err | string | null, ok?: string) => void;

function Wallet({ p }: { p: Profile }) {
  return (
    <div className="grid grid-cols-3 gap-x-2 text-right text-[10.5px] text-[#a59d92]">
      <span>🪙<b className="text-[#f2b544]">{p.coins}</b></span><span>⛏{p.ore}</span><span>✧{p.dust}</span>
      <span>📜{p.scrolls}</span><span>📄{p.pages}</span><span>🦴{p.horns}</span>
    </div>
  );
}

const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) =>
  <section className={`rounded-lg border border-[#3a3440] bg-[#1d1a20] p-3 ${className}`}>{children}</section>;
const H2 = ({ children }: { children: React.ReactNode }) => <h2 className="font-display mb-2 text-lg">{children}</h2>;

function RunTab({ p, onStart, act }: { p: Profile; onStart: (t: boolean) => void; act: Act }) {
  const st = heroStats(p);
  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-lg border border-[#b9822a] bg-gradient-to-b from-[#2a2018] to-[#121014] p-4">
        <div className="absolute -right-6 -top-6 h-32 w-32 rounded-full bg-[#f2b544]/20 blur-2xl" />
        <div className="text-xs uppercase tracking-wider text-[#a59d92]">Следующий горизонт</div>
        <div className="font-display text-3xl text-[#f2b544]">Соляные штольни · {p.horizon}</div>
        <p className="mt-1 text-sm text-[#a59d92]">9 узлов: стычки, элита, привал и Шахтный Бык. Для атаки нужно остановиться.</p>
        <button className="btn-primary mt-4 w-full text-base" onClick={() => onStart(false)}>Спуститься</button>
      </div>
      <Card>
        <div className="flex items-center justify-between text-sm">
          <span>Взять настойку (+1 доза)</span>
          <button className={`btn-sec px-3 ${p.takePotion ? '!border-[#6fbf73] text-[#6fbf73]' : ''}`} disabled={p.potions === 0 && !p.takePotion}
            onClick={() => act(() => { p.takePotion = !p.takePotion; return null; }, p.takePotion ? 'Настойка не берётся' : 'Настойка в сумке')}>
            {p.takePotion ? 'Да' : 'Нет'} · {p.potions}
          </button>
        </div>
        <div className="mt-2 text-xs text-[#a59d92]">Урон {st.dmg.toFixed(1)} / {st.period.toFixed(2)} с · здоровье {st.maxHp} · броня {st.armor} · крит {(st.crit * 100).toFixed(0)}%</div>
      </Card>
      <Card>
        <H2>Цели</H2>
        <ul className="space-y-1 text-sm text-[#a59d92]">
          <li>🦴 Рогов {p.horns}/2 — <span className="text-[#ece6da]">именная выкройка</span> (редкая вещь с выбранным свойством)</li>
          <li>✦ Рог-оберег: <span className="text-[#f2b544]">{p.pity}/12</span> побед без трофея; осталось не более {12 - p.pity}</li>
          <li>📖 Школа «Метка»: {p.bookRank ? `ранг ${p.bookRank}` : 'первый хранитель даст книгу'}</li>
          {p.lastLesson && LESSONS[p.lastLesson] && <li className="text-[#d9543f]">⚠ Прошлая гибель — {ATTACK_NAMES[p.lastLesson]}. {LESSONS[p.lastLesson]}</li>}
        </ul>
      </Card>
    </div>
  );
}

function ItemCard({ it, p, children }: { it: Item; p: Profile; children?: React.ReactNode }) {
  const b = baseOf(it.base);
  return (
    <div className="rounded-lg border bg-[#27232b] p-2.5" style={{ borderColor: Q_COLORS[it.q] }}>
      <div className="flex justify-between gap-2">
        <div className="font-semibold" style={{ color: Q_COLORS[it.q] }}>{itemName(it)}{it.sharp ? ` +${it.sharp}` : ''}</div>
        <div className="text-[11px] text-[#a59d92]">{SLOT_NAMES[b.slot]} · {Q_NAMES[it.q]}{isEquipped(p, it.id) ? ' · надето' : ''}</div>
      </div>
      <div className="text-xs text-[#a59d92]">{b.desc}{it.temper ? ` Закалка ${it.temper}/5.` : ''}</div>
      {it.props.map((k) => <div key={k} className="text-xs text-[#ece6da]">• {PROPS[k]}</div>)}
      {it.cond && <div className="text-xs text-[#b27ad9]">• После 2 клеток пути первая стрела пробивает цель (перерыв 4 с)</div>}
      {it.named && <div className="text-xs text-[#f2b544]">• «Соляной заряд»: крит даёт щит 6 на 2 с (раз в 4 с)</div>}
      {children && <div className="mt-2 flex flex-wrap gap-1.5">{children}</div>}
    </div>
  );
}

function GearTab({ p, act }: { p: Profile; act: Act }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <H2>Надето</H2>
      {SLOTS.map((s) => { const it = findItem(p, p.equip[s]); return it
        ? <ItemCard key={s} it={it} p={p}><button className="btn-sec" onClick={() => act(() => { p.equip[s] = null; return null; }, 'Снято')}>Снять</button></ItemCard>
        : <div key={s} className="rounded-lg border border-dashed border-[#3a3440] p-2.5 text-sm text-[#6f675f]">{SLOT_NAMES[s]} — пусто</div>; })}
      <H2>Сумка ({p.items.filter((i) => !isEquipped(p, i.id)).length})</H2>
      {p.items.filter((i) => !isEquipped(p, i.id)).sort((a, b) => b.q - a.q).map((it) => (
        <ItemCard key={it.id} it={it} p={p}>
          <button className="btn-primary" onClick={() => act(() => { p.equip[baseOf(it.base).slot] = it.id; return null; }, 'Надето')}>Надеть</button>
          {p.flags.forge && (confirm === it.id
            ? <button className="btn-sec !border-[#d9543f] text-[#d9543f]" onClick={() => { setConfirm(null); act(() => disassemble(p, it.id), `Разобрано: +${dustValue(it)} пыли`); }}>Точно разобрать?</button>
            : <button className="btn-sec" onClick={() => (it.q >= 2 ? setConfirm(it.id) : act(() => disassemble(p, it.id), `Разобрано: +${dustValue(it)} пыли`))}>Разобрать (+{dustValue(it)} ✧)</button>)}
        </ItemCard>
      ))}
    </div>
  );
}

function ForgeTab({ p, act }: { p: Profile; act: Act }) {
  const [sel, setSel] = useState<string>(p.equip.weapon ?? '');
  const [base, setBase] = useState('crossbow');
  const [prop, setProp] = useState<PropKey>('crit');
  const [seal, setSeal] = useState(false);
  const [result, setResult] = useState('');
  if (!p.flags.forge) return <Card><H2>Кузница закрыта</H2><p className="text-sm text-[#a59d92]">Победи первую элиту (узел 3), чтобы открыть кузницу и разбор. Заточка доступна уже сейчас — свиток даст комната 2.</p><SharpBlock /></Card>;
  const it = findItem(p, sel);
  const info = it ? sharpInfo(p, it) : null;
  const slotProps = SLOT_PROPS[baseOf(base).slot];
  function SharpBlock() { return null; }
  return (
    <div className="space-y-3">
      <Card>
        <H2>Вещь</H2>
        <select className="w-full rounded-md border border-[#3a3440] bg-[#27232b] p-2.5" value={sel} onChange={(e) => setSel(e.target.value)}>
          {p.items.map((i) => <option key={i.id} value={i.id}>{itemName(i)} +{i.sharp} · {Q_NAMES[i.q]}{isEquipped(p, i.id) ? ' (надето)' : ''}</option>)}
        </select>
      </Card>
      {it && info && (
        <Card>
          <H2>Заточка +{it.sharp} → +{info.target}</H2>
          <div className="grid grid-cols-2 gap-1 text-sm">
            <span className="text-[#a59d92]">Шанс</span><span className="text-right font-semibold">{Math.round(info.chance * 100)}%</span>
            <span className="text-[#a59d92]">Цена</span><span className="text-right">{info.coins} 🪙 + {info.scrolls} 📜</span>
            <span className="text-[#a59d92]">При неудаче</span><span className="text-right">{info.rollback && !seal ? `откат до +${Math.max(8, it.sharp - 1)}` : 'ступень сохранится'}</span>
            <span className="text-[#a59d92]">До гарантии</span><span className="text-right">{info.guaranteed ? 'эта попытка' : `${info.guaranteeIn} попыт.`}</span>
            <span className="text-[#a59d92]">Эффект</span><span className="text-right">{baseOf(it.base).slot === 'weapon' ? `+${it.sharp * 2}% → +${info.target * 2}% урона` : baseOf(it.base).slot === 'armor' || baseOf(it.base).slot === 'boots' ? `+${it.sharp} → +${info.target} брони` : `+${it.sharp * 2} → +${info.target * 2} здоровья`}</span>
          </div>
          {info.rollback && <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={seal} onChange={(e) => setSeal(e.target.checked)} /> Печать сохранения ({p.seals})</label>}
          <button className="btn-primary mt-3 w-full" onClick={() => act(() => { const r = sharpen(p, it.id, seal); setResult(r.msg ?? ''); return r.err ?? r.msg ?? null; })}>Точить</button>
          {result && <p className={`mt-2 text-center font-semibold ${result.startsWith('Успех') ? 'text-[#f2b544]' : 'text-[#d9543f]'}`}>{result}</p>}
        </Card>
      )}
      {it && (
        <Card>
          <H2>Закалка {it.temper}/5</H2>
          <p className="text-sm text-[#a59d92]">Надёжно: оружию +3% урона, куртке/сапогам +2 брони, украшениям +3 здоровья за ступень.</p>
          {it.temper < 5 && <button className="btn-sec mt-2 w-full" onClick={() => act(() => temper(p, it.id), 'Закалено')}>Закалить: {temperCost(it).coins} 🪙 + {temperCost(it).ore} ⛏</button>}
          {it.q === 2 && <button className="btn-sec mt-2 w-full" onClick={() => act(() => craftEpic(p, it.id), 'Эпическое клеймо нанесено')}>Эпическое клеймо: 250 🪙 + 15 ✧ + 3 🦴</button>}
        </Card>
      )}
      <Card>
        <H2>Рецепты</H2>
        <select className="mb-2 w-full rounded-md border border-[#3a3440] bg-[#27232b] p-2.5" value={base} onChange={(e) => { setBase(e.target.value); setProp(SLOT_PROPS[baseOf(e.target.value).slot][0]); }}>
          {BASES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <button className="btn-sec w-full" onClick={() => act(() => craftBlank(p, base), 'Заготовка готова')}>Заготовка: 40 🪙 + 4 ⛏</button>
        <div className="mt-2 flex gap-2">
          <select className="flex-1 rounded-md border border-[#3a3440] bg-[#27232b] p-2" value={prop} onChange={(e) => setProp(e.target.value as PropKey)}>
            {slotProps.map((k) => <option key={k} value={k}>{PROPS[k]}</option>)}
          </select>
        </div>
        <button className="btn-primary mt-2 w-full" onClick={() => act(() => craftPattern(p, base, prop), 'Редкая вещь выкована!')}>Именная выкройка: 140 🪙 + 12 ⛏ + 2 🦴</button>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          <button className="btn-sec text-xs" onClick={() => act(() => craftPotion(p), 'Настойка')}>Настойка<br />20🪙+1⛏</button>
          <button className="btn-sec text-xs" onClick={() => act(() => craftScroll(p), 'Свиток')}>Свиток<br />35🪙+2✧</button>
          <button className="btn-sec text-xs" onClick={() => act(() => craftSeal(p), 'Печать')}>Печать<br />60🪙+4✧</button>
        </div>
      </Card>
    </div>
  );
}

function SchoolTab({ p, act }: { p: Profile; act: Act }) {
  const c = bookUpgradeCost(p);
  return (
    <div className="space-y-3">
      <Card>
        <H2>Школа «Метка» {p.bookRank ? `· ранг ${p.bookRank}` : ''}</H2>
        <p className="text-sm text-[#a59d92]">Каждое {p.branch === 'hunt' ? '3-е' : '4-е'} прямое попадание в ту же цель добавляет <b className="text-[#f2b544]">{markDamage(p)}</b> урона.</p>
        {p.bookRank === 0 && <p className="mt-2 text-sm">Книга не изучена: её даст первый хранитель — или переплёт.</p>}
        {p.bookRank === 0 && <button className="btn-sec mt-2 w-full" onClick={() => act(() => bookBind(p), 'Книга изучена')}>Переплёт: 6 📄 + 180 🪙</button>}
        {p.bookRank > 0 && p.bookRank < 5 && <button className="btn-primary mt-3 w-full" onClick={() => act(() => bookUpgrade(p), 'Ранг повышен')}>Ранг {p.bookRank + 1}: {c.pages} 📄 + {c.coins} 🪙</button>}
      </Card>
      <Card>
        <H2>Развилка (ранг 3)</H2>
        {(['hunt', 'trail'] as const).map((b) => (
          <button key={b} disabled={p.bookRank < 3} onClick={() => act(() => setBranch(p, b), 'Ветка выбрана')}
            className={`mb-2 w-full rounded-lg border p-3 text-left disabled:opacity-40 ${p.branch === b ? 'border-[#f2b544]' : 'border-[#3a3440]'} bg-[#27232b]`}>
            <div className="font-semibold text-[#f2b544]">{b === 'hunt' ? '«Охота»' : '«След»'}</div>
            <div className="text-xs text-[#a59d92]">{b === 'hunt' ? 'Срабатывание после 3 попаданий, но промах обрывает цепь.' : 'После смерти метка переходит на ближайшего врага в 3 клетках.'}</div>
          </button>
        ))}
        {p.branch && <p className="text-xs text-[#6f675f]">Смена ветки стоит 3 страницы, ранг не теряется.</p>}
      </Card>
      <Card>
        <H2>Насечки {p.notches}/3</H2>
        <p className="text-sm text-[#a59d92]">После ранга 5: гарантированно +2 урона метки за насечку.</p>
        {p.notches < 3 && <button className="btn-sec mt-2 w-full" disabled={p.bookRank < 5} onClick={() => act(() => notch(p), 'Насечка сделана')}>Насечка: {NOTCH[p.notches].pages} 📄 + {NOTCH[p.notches].coins} 🪙</button>}
      </Card>
      <Card><p className="text-sm text-[#6f675f]">Школы «Отзвук» и «Дозор» откроются в следующих биомах.</p></Card>
    </div>
  );
}

function HeroTab({ p, act }: { p: Profile; act: Act }) {
  const [text, setText] = useState('');
  const fp = freePoints(p);
  const attrs: [keyof Profile['attr'], string, string][] = [['str', 'Сила', '+2% базового урона'], ['vit', 'Живучесть', '+4 здоровья'], ['dex', 'Сноровка', '−1% периода атаки']];
  return (
    <div className="space-y-3">
      <Card>
        <H2>Уровень {p.level}</H2>
        <div className="h-2 overflow-hidden rounded bg-[#27232b]"><div className="h-full bg-[#f2b544]" style={{ width: `${p.level >= 30 ? 100 : (p.xp / xpNeed(p.level)) * 100}%` }} /></div>
        <p className="mt-1 text-xs text-[#a59d92]">{p.level >= 30 ? `Журнал мастерства: ${p.mastery}` : `${p.xp} / ${xpNeed(p.level)} опыта`} · свободно пунктов: {fp}</p>
        {attrs.map(([k, n, d]) => (
          <div key={k} className="mt-2 flex items-center justify-between">
            <div><div className="text-sm font-semibold">{n} {p.attr[k]}/15</div><div className="text-xs text-[#a59d92]">{d}</div></div>
            <button aria-label={`Повысить ${n}`} className="btn-primary w-11" disabled={fp <= 0 || p.attr[k] >= 15} onClick={() => act(() => { p.attr[k]++; return null; }, `${n} +1`)}>+</button>
          </div>
        ))}
        <button className="btn-sec mt-3 w-full" onClick={() => act(() => {
          if (p.respecs > 0) { if (p.coins < 120) return 'Не хватает монет'; p.coins -= 120; }
          p.respecs++; p.attr = { str: 0, vit: 0, dex: 0 }; return null;
        }, 'Пункты сброшены')}>Перераздача {p.respecs ? '(120 🪙)' : '(бесплатно)'}</button>
      </Card>
      <Card>
        <H2>Настройки</H2>
        <label className="flex items-center justify-between py-1 text-sm">Тряска экрана<input type="checkbox" checked={p.shake} onChange={(e) => act(() => { p.shake = e.target.checked; return null; })} /></label>
        <label className="flex items-center justify-between py-1 text-sm">Фляга слева<input type="checkbox" checked={p.flaskLeft} onChange={(e) => act(() => { p.flaskLeft = e.target.checked; return null; })} /></label>
      </Card>
      <Card>
        <H2>Резервная копия</H2>
        <button className="btn-sec w-full" onClick={() => { navigator.clipboard?.writeText(JSON.stringify(p)); setText(JSON.stringify(p)); }}>Экспорт (скопировать)</button>
        <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Вставь сохранение для импорта" className="mt-2 h-20 w-full rounded-md border border-[#3a3440] bg-[#27232b] p-2 text-xs" />
        <button className="btn-sec mt-2 w-full" onClick={() => act(() => { const n = importProfile(text); if (!n) return 'Ошибочный импорт: профиль не изменён'; Object.assign(p, n); return null; }, 'Профиль импортирован')}>Импорт</button>
        <button className="btn-sec mt-2 w-full !text-[#d9543f]" onClick={() => { if (confirm('Начать заново? Прогресс будет удалён.')) act(() => { Object.assign(p, newProfile()); return null; }, 'Новый стрелок'); }}>Начать заново</button>
      </Card>
    </div>
  );
}

function BestiaryTab({ p, onStart }: { p: Profile; onStart: (t: boolean) => void }) {
  const list: [string, string, string][] = [
    ['salt', ENAMES.salt + ' · 60', LESSONS.salt], ['moth', ENAMES.moth + ' · 45', LESSONS.moth],
    ['watcher', ENAMES.watcher + ' · 90', LESSONS.watcher], ['root', ENAMES.root + ' · 75', LESSONS.root],
  ];
  return (
    <div className="space-y-3">
      <Card className="border-[#a8573f]">
        <H2>Шахтный Бык · 960</H2>
        <p className="text-sm text-[#a59d92]">{LESSONS.bullCharge} {LESSONS.bullStomp} {LESSONS.bullBack}</p>
        <button className="btn-primary mt-3 w-full" disabled={!p.flags.seenBull} onClick={() => onStart(true)}>
          {p.flags.seenBull ? 'Тренировка (без наград)' : 'Сначала встреть Быка'}
        </button>
      </Card>
      {list.map(([k, n, d]) => <Card key={k}><div className="font-semibold">{n}</div><p className="text-sm text-[#a59d92]">{d}</p></Card>)}
      <Card><div className="font-semibold">Элиты</div><p className="text-sm text-[#a59d92]">×2,5 здоровья, ×1,2 урона. «Эхо» повторяет атаку по фиолетовому следу; «Запечатанный» получает щит 30 после каждой третьей атаки.</p></Card>
    </div>
  );
}
