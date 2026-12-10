import { AbilityIcon } from './AbilityIcon';
import HeroRoster from './HeroRoster';
import { NoticeContext, NoticeMark } from './NoticeMark';
import { collectNotices, milestones } from './notices';
import { HEROES, heroArt, heroBuild, heroFocus, heroPortrait, readHeroBuild } from './heroes';
import * as Dialog from '@radix-ui/react-dialog';
import './inventory.css';
import { useState } from 'react';
import {
  ROUTES, BOW_STYLES, TROPHY_COST, craftTrophy, trophyProgress, type Biome, type Route, type BowStyle, BASES, SLOTS, SLOT_NAMES, SLOT_PROPS, PROPS, Q_COLORS, Q_NAMES, baseOf, itemName, isEquipped, findItem, heroStats,
  reforgeItem, REFORGE_COST, MAT_EPIC, craftEpic, craftRelic, EPIC_RECIPE, RELIC_RECIPE, setInscription, NAMED_FX, MAT_ICON, MAT_NAME, SCHOOLS, SCHOOL_IDS, schoolPower, BOOK_STUDY, SUPPLY_COST, SEAL_FLOOR, temperMaterials, CONTRACTS, lawsOf, LAWS, isAtlas, JUNCTION_REWARD, type Mat, type School, craftPotion, craftScroll, craftSeal, temper, temperCost, disassemble, dustValue,
  sharpInfo, sharpen, bookUpgrade, bookUpgradeCost, bookBind, setBranch, notch, NOTCH, xpNeed, freePoints,
  saveProfile, importProfile, newProfile, biomeOf, BIOMES, type Profile, type Item, type PropKey, type Err, type Slot,
} from './model';
import { ENAMES, LESSONS, ATTACK_NAMES } from './engine';
import { useEffect } from 'react';
import { subscribePwa, applyUpdate, type PwaState } from './pwa';
import { ENGRAVINGS, engravingsOpen, setEngraving, transferTemper, TRANSFER_COST, bindRng } from './model';
import { EPICS, buyTrail, collectionHp, SKINS, RAR, skinOf, skinOwned, skinFeatOk, type Skin } from './model';
import { drawArrow } from './engine';
import { useRef } from 'react';
import { createContext, useContext } from 'react';

type Tab = 'run' | 'gear' | 'forge' | 'school' | 'hero' | 'bestiary';
const TABS: [Tab, string][] = [['run', 'Бой'], ['gear', 'Инвентарь'], ['forge', 'Кузница'], ['school', 'Навыки'], ['hero', 'Герои'], ['bestiary', 'Монстры']];
const SHARP_FX: Record<Slot, [string, number, string]> = { weapon: ['ATK', 2, '%'], armor: ['DEF', 1, ''], boots: ['DEF', 1, ''], ring: ['HP', 2, ''], amulet: ['HP', 2, ''] };
const TEMPER_FX: Record<Slot, [string, number, string]> = { weapon: ['ATK', 3, '%'], armor: ['DEF', 2, ''], boots: ['DEF', 2, ''], ring: ['HP', 3, ''], amulet: ['HP', 3, ''] };
const RES_INFO: Record<string, [string, string, string]> = {
  coin: ['Монеты', 'Оплата заточки, улучшения, крафта, навыков и сброса очков.', 'монстр 2, элита 15, босс 70.'],
  ore: ['Руда', 'Нужна для крафта вещей, улучшения и зелий.', 'монстр 20% на 1 шт., элита 2, босс 6.'],
  dust: ['Пыль', 'Для крафта эпиков, свитков заточки и защиты от отката.', 'разбор лишних вещей в Сумке (1/2/5/12/24 по редкости).'],
  potion: ['Зелье', 'Лечит 25% HP в бою (одно доп. зелье на забег).', 'элита 10%, крафт в Кузнице.'],
  page: ['Страница', 'Изучение и ранги навыков.', 'элита 25%, босс 1.'],
  horn: ['Соляной рог', 'Крафт редких/эпических вещей Штолен.', 'босс Шахтный Бык.'],
  livepage: ['Живая страница', 'Крафт редких/эпических вещей Архива.', 'босс Мать Страниц.'],
  tongue: ['Бронзовый язык', 'Крафт редких/эпических вещей Звонницы.', 'босс Звонарь.'],
  scroll: ['Свиток заточки', 'Одна попытка заточки любой вещи (на поздних ступенях — до четырёх свитков).', 'каждая элита 1, разовый дар в комнате 2, крафт в Кузне.'],
};
type Act = (fn: () => Err | string | null, ok?: string) => void;

const Ico = ({ n, s = 16, className = '' }: { n: string; s?: number; className?: string }) =>
  <img src={`./assets/ui/${n}.png`} width={s} height={s} alt="" className={`inline-block shrink-0 [image-rendering:pixelated] ${className}`} />;
const ItemImg = ({ base, s = 40 }: { base: string; s?: number }) =>
  <img src={`./assets/item/${base}.png`} width={s} height={s} alt="" className="[image-rendering:pixelated]" />;
const TipCtx = createContext<(k: string) => void>(() => undefined);
/** Иконка ресурса: тап показывает тот же тултип, что и в шапке. */
const Res = ({ n, v, s = 16, className = '' }: { n: string; v?: React.ReactNode; s?: number; className?: string }) => {
  const show = useContext(TipCtx);
  return <span role="button" tabIndex={0} onClick={(e) => { if (RES_INFO[n]) { e.stopPropagation(); show(n); } }} className={`inline-flex items-center gap-0.5 ${className}`}><Ico n={n} s={s} />{v}</span>;
};
const Cost = ({ c }: { c: [string, number][] }) => (
  <span className="inline-flex items-center gap-1.5">{c.filter(([, v]) => v).map(([k, v]) => <Res key={k} n={k} v={v} s={14} />)}</span>
);
const Card = ({ children, className = '' }: { children: React.ReactNode; className?: string }) =>
  <section className={`rounded-lg bg-[#1d1a20] p-2.5 ${className}`}>{children}</section>;
const Title = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) =>
  <div className="mb-1.5 flex items-center justify-between"><h2 className="font-display text-[15px]">{children}</h2>{right && <span className="text-[11px] text-[#a59d92]">{right}</span>}</div>;

type Start = (training: boolean, resume?: boolean, horizon?: number) => void;
export default function Camp({ profile, onStart, hunt }: { profile: Profile; onStart: Start; hunt?: Biome }) {
  const [pwa, setPwa] = useState<PwaState>({ offline: false, update: false });
  useEffect(() => subscribePwa(setPwa), []);
  const [tab, setTab] = useState<Tab>(hunt ? 'bestiary' : 'run');
  const [, force] = useState(0);
  const [msg, setMsg] = useState('');
  const [tip, setTip] = useState<string | null>(null);
  const [jump, setJump] = useState<{ key: string } | null>(null);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!jump) return;
    const marker = main.current?.querySelector(`[data-notice-keys~="${CSS.escape(jump.key)}"]`);
    marker?.scrollIntoView({ block: 'center', inline: 'nearest' });
    setJump(null);
  }, [jump]);
  const p = profile;
  const queued = p.notices ?? [];
  const dismiss = (keys: string[]) => {
    p.notices = queued.filter((notice) => !keys.includes(notice.key));
    saveProfile(p); force((x) => x + 1);
  };
  const latestNotice = p.notices?.find((notice) => notice.key === 'atlas') ?? p.notices?.[p.notices.length - 1];
  const act: Act = (fn, ok = 'Готово') => {
    const before = milestones(p);
    const e = fn();
    if (typeof e !== 'string') collectNotices(p, before);
    saveProfile(p); force((x) => x + 1); setMsg(e ?? ok); clearTimeout((window as unknown as { _mt?: number })._mt); (window as unknown as { _mt?: number })._mt = window.setTimeout(() => setMsg(''), 1200);
  };
  return (
    <NoticeContext.Provider value={{ queued, dismiss }}><TipCtx.Provider value={setTip}>
    <div className="relative flex h-full flex-col bg-[#121014] text-[#ece6da]">
      <header className="flex items-center gap-2 px-3 pb-1.5 pt-2">
        <div className="min-w-0 flex-1">
          <div className="font-display truncate text-[13px] text-[#f2b544]">Колодец погасших маяков</div>
          <div className="text-[10.5px] text-[#a59d92]">Ур. {p.level} · побед {p.stats.wins}{pwa.offline && <span className="ml-1 text-[#6fbf73]">· ✓ офлайн</span>}</div>
        </div>
        <div className="flex items-center gap-0.5 text-[11.5px] font-semibold">
          {([['coin', p.coins], ['ore', p.ore], ['dust', p.dust], ['scroll', p.scrolls]] as [string, number][]).map(([k, v]) => (
            <button key={k} aria-label={RES_INFO[k][0]} onClick={() => setTip(tip === k ? null : k)}
              className={`flex min-h-[36px] items-center gap-0.5 rounded px-1 ${tip === k ? 'bg-[#27232b]' : ''}`}><Ico n={k} s={14} />{v}</button>
          ))}
        </div>
      </header>
      {tip && (
        <div className="fixed inset-0 z-[60]" onClick={() => setTip(null)}>
          <div className="absolute right-2 top-12 w-[250px] rounded-lg border border-[#f2b544]/40 bg-[#1d1a20] p-2.5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-1.5 font-semibold text-[#f2b544]"><Ico n={tip} s={18} />{RES_INFO[tip][0]}</div>
            <p className="mt-1 text-[12px] leading-snug text-[#ece6da]">{RES_INFO[tip][1]}</p>
            <p className="mt-1 text-[11px] leading-snug text-[#a59d92]">Где взять: {RES_INFO[tip][2]}</p>
          </div>
        </div>
      )}
      {pwa.update && (
        <button onClick={applyUpdate} className="mx-2.5 mb-1.5 rounded-md bg-[#f2b544] px-3 py-2 text-[12.5px] font-semibold text-[#121014]">Доступна новая версия — обновить (прогресс сохранится)</button>
      )}
      <main ref={main} className="flex-1 space-y-2 overflow-y-auto px-2.5 pb-3">
        {latestNotice && p.notices && <details className="rounded-lg border border-[#554437] bg-[#231c21] text-xs">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 font-semibold text-[#f2ce93]"><span aria-hidden="true">✦</span><span>{latestNotice.title}</span><span className="ml-auto shrink-0 font-normal text-[#cbbdaf]" aria-label={`Новых событий: ${p.notices.length}`}>{p.notices.length}</span></summary>
          <ul className="max-h-48 space-y-2 overflow-auto px-3 pb-2">{[...p.notices].reverse().map((notice) => <li key={notice.key} className="border-l border-[#69533c] pl-2">
            <b className="text-[#f2ce93]">{notice.title}</b><p className="mt-0.5 text-[#ded1c4]">{notice.detail}</p>
            {notice.tab && <button className="min-h-11 text-left text-[#f2ce93] underline underline-offset-2" onClick={() => {
              if (notice.key === 'atlas' && !isAtlas(p.horizon)) { p.horizon = 13; saveProfile(p); }
              setTab(notice.tab!); setJump({ key: notice.key });
            }}>Открыть «{TABS.find(([id]) => id === notice.tab)?.[1]}»</button>}
          </li>)}</ul>
          <button className="min-h-11 px-3 text-[#cbbdaf] underline underline-offset-2" onClick={() => { dismiss(queued.map(({ key }) => key)); }}>Отметить прочитанным</button>
        </details>}

        {tab === 'run' && <RunTab p={p} onStart={onStart} act={act} onHeroes={() => setTab('hero')} />}
        {tab === 'gear' && <GearTab p={p} act={act} />}
        {tab === 'forge' && <ForgeTab p={p} act={act} />}
        {tab === 'school' && <SchoolTab p={p} act={act} />}
        {tab === 'hero' && <HeroTab p={p} act={act} />}
        {tab === 'bestiary' && <BestiaryTab p={p} onStart={onStart} hunt={hunt} act={act} />}
      </main>
      {msg && <div className="pointer-events-none absolute left-1/2 top-12 z-50 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#27232b]/95 px-3 py-1 text-[11.5px] font-semibold shadow ring-1 ring-[#3a3440]">{msg}</div>}
      <nav className="grid grid-cols-6 border-t border-[#2a2530] bg-[#17141a] px-1">
        {TABS.map(([k, n]) => {
          const count = queued.filter((notice) => notice.tab === k).length;
          return (
          <button key={k} aria-label={count ? `${n}, новых: ${count}` : n} aria-current={tab === k ? 'page' : undefined} onClick={() => { setTab(k); if (main.current) main.current.scrollTop = 0; }}
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 ${tab === k ? 'text-[#f2b544]' : 'text-[#6f675f]'}`}>
            <span className={`relative rounded-md p-0.5 ${tab === k ? 'bg-[#f2b544]/15' : 'opacity-70'}`}><Ico n={`tab-${k}`} s={26} />{count > 0 && <span aria-hidden="true" className="absolute -right-2 -top-0.5 rounded-full bg-[#f2b544] px-1 text-[9px] font-bold leading-4 text-[#121014]">{count > 9 ? '9+' : count}</span>}</span>
            <span className="text-[9.5px] font-semibold leading-none">{n}</span>
          </button>
        ); })}
      </nav>
    </div>
    </TipCtx.Provider></NoticeContext.Provider>
  );
}

function RunTab({ p, onStart, act, onHeroes }: { p: Profile; onStart: Start; act: Act; onHeroes: () => void }) {
  const build = heroBuild(p, p.activeHero); const hero = HEROES[build.id];
  const saved = p.run ? readHeroBuild(p.run.hero) : null;
  const st = heroStats(p); const b = biomeOf(p.horizon); const B = BIOMES[b];
  const pity = p[B.pity]; const trophy = trophyProgress(p, b).owned;
  const bow = findItem(p, p.equip.weapon)?.base === 'bow'; const mat = p[B.mat]; const book = p.books[p.school]; const laws = lawsOf(p.horizon);
  return (<>
    <div className={`relative overflow-hidden rounded-xl p-3.5 ${b === 'salt' ? 'bg-gradient-to-br from-[#3a2a1a] via-[#1d1a20] to-[#121014]' : 'bg-gradient-to-br from-[#1f3322] via-[#1a1d1a] to-[#121014]'}`}>
      <img src={`./assets/spr/${{ salt: 'bull', archive: 'mother', bronze: 'bell' }[b]}.png`} alt="" className="absolute -right-3 -top-2 h-28 w-28 opacity-80 [image-rendering:pixelated]" />
      <div className="text-[10px] uppercase tracking-widest text-[#a59d92]">{B.name}</div>
      <div className="font-display text-[26px] leading-tight text-[#f2b544]">{isAtlas(p.horizon) ? 'Атлас' : 'Этаж'} {p.horizon}</div>
      <div className="text-[12px] text-[#a59d92]">Босс: {B.boss}</div>
      <div className="flex flex-wrap relative"><NoticeMark match="chapter:" /><NoticeMark match="law:" /></div>
      {laws.map((l) => <div key={l} className="mt-1 max-w-[75%] text-[11px] leading-snug text-[#f2d27a]">⚑ {LAWS[l].name}: {LAWS[l].desc}</div>)}
      <div className="mt-2 flex gap-1 overflow-x-auto pb-0.5">
        {Array.from({ length: p.maxHorizon }, (_, i) => i + 1).map((h) => (
          <button key={h} onClick={() => act(() => { p.horizon = h; return null; }, `Этаж ${h}`)}
            className={`h-8 min-w-8 rounded-md text-[12px] font-semibold ${h === p.horizon ? 'bg-[#f2b544] text-[#121014]' : { salt: 'bg-[#2a2420] text-[#d9cbb8]', archive: 'bg-[#1f2a20] text-[#a9c99a]', bronze: 'bg-[#2e2416] text-[#e0b070]' }[biomeOf(h)]}`}>{h}</button>
        ))}
      </div>
      <button type="button" onClick={onHeroes} aria-label="Выбрать героя" className="relative mt-2 flex min-h-11 w-full items-center gap-2 rounded-md border border-[#3a3440] bg-[#1d1a20] px-2 text-left">
        <img src={heroArt(build.id)} alt="" className="h-9 w-9 shrink-0" />
        <span className="min-w-0 flex-1 text-xs"><b className="block" style={{ color: hero.color }}>{hero.name} · ранг {build.rank}</b><span className="text-[#cbbdaf]">Розыск: {HEROES[heroFocus(p)].name}</span></span>
        <span aria-hidden="true" className="text-lg text-[#f2b544]">›</span>
      </button>
      {saved && <p className="mt-2 text-xs text-[#cbbdaf]">В сохранённом забеге: {HEROES[saved.id].name} · ранг {saved.rank}</p>}
      {p.run && <button className="btn-primary mt-3 w-full text-[15px]" onClick={() => act(() => { p.horizon = p.run!.h; onStart(false, true); return null; })}>Продолжить · этаж {p.run.h}, комната {p.run.node}/9</button>}
      {!isAtlas(p.horizon) && isAtlas(p.maxHorizon) && <div className="relative flex items-center gap-2"><button className="btn-sec mt-2" onClick={() => act(() => { p.horizon = 13; return null; }, 'Атлас 13')}>Перейти в Атлас</button><NoticeMark match="atlas" /></div>}
      {isAtlas(p.horizon) && <fieldset className="mt-3 space-y-1.5">
        <legend className="mb-1 text-xs font-semibold text-[#f2b544]">Маршрут нового забега <NoticeMark match="atlas" /></legend>
        {(Object.keys(ROUTES) as Route[]).map((id) => <label key={id} className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-md border p-2 text-xs ${p.route === id ? 'border-[#f2b544] bg-[#27232b]' : 'border-[#3a3440] bg-[#1d1a20]'}`}>
          <input className="mt-0.5 accent-[#f2b544]" type="radio" name="atlas-route" checked={p.route === id} onChange={() => act(() => { p.route = id; return null; }, ROUTES[id].name)} />
          <span><b className="text-[#ece6da]">{ROUTES[id].name}</b><br /><span className="text-[#cbbdaf]">{ROUTES[id].risk}</span> <span className="text-[#f2b544]">{ROUTES[id].reward}</span></span>
        </label>)}
      </fieldset>}
      {!p.run && <button className="btn-primary mt-3 w-full text-[15px]" onClick={() => onStart(false)}>В бой</button>}
      {p.run && <button className="btn-sec mt-2 w-full" onClick={() => {
        if (window.confirm('Заменить сохранённый забег? Уже полученная добыча останется.')) act(() => { p.run = null; onStart(false); return null; });
      }}>Начать новый забег</button>}
    </div>
    <Card>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-[13px]"><Ico n="potion" s={20} />Доп. зелье в бой <span className="text-[#6f675f]">({p.potions})</span></span>
        <button disabled={p.potions === 0 && !p.takePotion} onClick={() => act(() => { p.takePotion = !p.takePotion; return null; })}
          className={`relative h-7 w-12 rounded-full transition ${p.takePotion ? 'bg-[#6fbf73]' : 'bg-[#3a3440]'} disabled:opacity-40`} aria-label="Настойка">
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-[#ece6da] transition-all ${p.takePotion ? 'left-6' : 'left-1'}`} />
        </button>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[11px]">
        {[['ATK', st.dmg.toFixed(0)], ['ATK SPD', (1 / st.period).toFixed(2) + '/с'], ['HP', st.maxHp], ['DEF', st.armor]].map(([k, v]) => (
          <div key={k} className="rounded bg-[#27232b] py-1"><div className="font-semibold">{v}</div><div className="text-[#6f675f]">{k}</div></div>
        ))}
      </div>
    </Card>
    {bow && <Card>
      <fieldset><legend className="mb-1 text-xs font-semibold text-[#f2b544]">Стойка короткого лука · для нового забега</legend>
        {(Object.keys(BOW_STYLES) as BowStyle[]).map((id) => <label key={id} className="mt-1 flex min-h-11 cursor-pointer items-start gap-2 rounded border border-[#3a3440] p-2 text-xs">
          <input className="mt-0.5 accent-[#f2b544]" type="radio" name="bow-style" checked={p.bowStyle === id} onChange={() => act(() => { p.bowStyle = id; return null; }, BOW_STYLES[id].name)} />
          <span><b>{BOW_STYLES[id].name}</b><br /><span className="text-[#cbbdaf]">{BOW_STYLES[id].desc}</span></span>
        </label>)}
      </fieldset>
    </Card>}
    <DropTable b={b} />
    <ContractCard p={p} act={act} />
    <Card>
      <Title>Цели</Title>
      <Goal icon={B.matIcon} text={`Крафт редкой вещи: ${B.matName}`} v={Math.min(mat, 2)} max={2} />
      <Goal icon={B.matIcon} text={`Крафт эпика: ${B.matName}`} v={Math.min(mat, 3)} max={3} />
      <Goal icon="coin" text={trophy ? `${B.legend}: уже в коллекции` : p.legendTarget ? `${B.legend} · гарант через ${12 - pity} побед(ы) в этом биоме или раньше` : `${B.legend} · охота выключена`} v={trophy ? 11 : pity} max={11} />
      <TrophyGuide p={p} biome={b} act={act} />
      {book.rank < 5 && (() => { const next = bookUpgradeCost(p, p.school); return <Goal icon="page" text={book.rank ? `«${SCHOOLS[p.school].name}» · ранг ${book.rank + 1} с этажа ${next.floor}` : `«${SCHOOLS[p.school].name}» · изучение`} v={Math.min(p.pages, next.pages)} max={next.pages} />; })()}
      {p.lastLesson && LESSONS[p.lastLesson] && <p className="mt-1.5 rounded bg-[#d9543f]/10 p-1.5 text-[11.5px] text-[#e8a597]"><b>{ATTACK_NAMES[p.lastLesson]}:</b> {LESSONS[p.lastLesson]}</p>}
    </Card>
  </>);
}
const Goal = ({ icon, text, v, max }: { icon: string; text: string; v: number; max: number }) => (
  <div className="flex items-center gap-2 py-1">
    <Ico n={icon} s={18} />
    <div className="flex-1"><div className="flex justify-between text-[12px]"><span>{text}</span><span className="text-[#a59d92]">{v}/{max}</span></div>
      <div className="mt-0.5 h-1 rounded bg-[#27232b]"><div className="h-full rounded bg-[#f2b544]" style={{ width: `${(v / max) * 100}%` }} /></div></div>
  </div>
);

function SlotCell({ it, label, onClick, sel }: { it?: Item; label?: string; onClick?: () => void; sel?: boolean }) {
  return (
    <button onClick={onClick} className={`relative aspect-square w-full rounded-md border-2 bg-[#27232b] ${sel ? 'ring-2 ring-[#ece6da]' : ''}`}
      style={{ borderColor: it ? Q_COLORS[it.q] : '#2f2a34', boxShadow: it && it.q >= 2 ? `inset 0 0 12px ${Q_COLORS[it.q]}55` : undefined }}>
      {it ? <span className="flex h-full items-center justify-center"><ItemImg base={it.base} s={34} /></span>
        : <span className="text-[9px] text-[#4a4450]">{label}</span>}
      {it && it.sharp > 0 && <span className="absolute right-0.5 top-0 text-[10px] font-bold text-[#f2b544]">+{it.sharp}</span>}
      {it && it.temper > 0 && <span className="absolute bottom-0 left-0.5 text-[9px] text-[#7fb3d9]">◆{it.temper}</span>}
    </button>
  );
}

function ItemDetails({ it, p }: { it: Item; p: Profile }) {
  const b = baseOf(it.base); const [, setTick] = useState(0);
  return (
    <div className="flex gap-2.5">
      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md border-2 bg-[#27232b]" style={{ borderColor: Q_COLORS[it.q] }}><ItemImg base={it.base} s={44} /></div>
      <div className="min-w-0 flex-1 text-[12px]">
        <div className="font-semibold" style={{ color: Q_COLORS[it.q] }}>{itemName(it)}{it.sharp ? ` +${it.sharp}` : ''}</div>
        <div className="text-[10.5px] text-[#6f675f]">{SLOT_NAMES[b.slot]} · {Q_NAMES[it.q]}{it.temper ? ` · улучшение ${it.temper}/5` : ''}{isEquipped(p, it.id) ? ' · надето' : ''}</div>
        <div className="text-[#a59d92]">{b.desc}</div>
        {(it.sharp > 0 || it.temper > 0) && <div className="text-[#7fb3d9]">• {SHARP_FX[b.slot][0]} +{it.sharp * SHARP_FX[b.slot][1] + it.temper * TEMPER_FX[b.slot][1]}{SHARP_FX[b.slot][2]} (заточка/улучшение)</div>}
        {it.props.map((k) => <div key={k}>• {PROPS[k]}</div>)}
        {it.cond && <div className="text-[#b27ad9]">• «{EPICS[it.epic ?? 'pierce'][0]}»: {EPICS[it.epic ?? 'pierce'][1]}</div>}
        {it.named && NAMED_FX[it.named] && (it.alt ? NAMED_FX[it.named] : NAMED_FX[it.named].slice(0, 1)).map(([, n, d], i) => (
          <div key={n} className={`${!it.alt || (it.ins ?? 0) === i ? 'text-[#f2b544]' : 'text-[#6f675f]'}`}>• «{n}»: {d}</div>))}
        {it.alt && <div className="mt-1 flex gap-1">{NAMED_FX[it.named!].map(([, n], i) => (
          <button key={n} onClick={() => { setInscription(p, it.id, i); saveProfile(p); setTick((x) => x + 1); }}
            className={`rounded px-1.5 py-0.5 text-[10.5px] ${(it.ins ?? 0) === i ? 'bg-[#e07a5f] text-[#121014]' : 'bg-[#27232b] text-[#a59d92]'}`}>{n}</button>))}</div>}
      </div>
    </div>
  );
}

function GearTab({ p, act }: { p: Profile; act: Act }) {
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | Slot>('all');
  const [sort, setSort] = useState<'rarity' | 'recent'>('rarity');
  const [confirm, setConfirm] = useState(false);
  const st = heroStats(p);
  const unequipped = p.items.filter((i) => !isEquipped(p, i.id));
  const bag = unequipped.filter((i) => filter === 'all' || baseOf(i.base).slot === filter).reverse();
  if (sort === 'rarity') bag.sort((a, b) => b.q - a.q || b.sharp - a.sharp || b.temper - a.temper);
  const it = findItem(p, sel);
  const equipped = !!it && isEquipped(p, it.id);
  const replacement = !!it && !!p.equip[baseOf(it.base).slot];
  const openItem = (id: string) => { setConfirm(false); setSel(id); };
  const closeItem = () => { setConfirm(false); setSel(null); };

  const slots = (group: readonly Slot[], label: string) => <div className="inv-slots" role="group" aria-label={label}>{group.map((slot) => {
    const item = findItem(p, p.equip[slot]);
    return <button key={slot} type="button" aria-label={`${SLOT_NAMES[slot]}: ${item ? itemName(item) : 'пусто, показать предметы'}`} onClick={() => item ? openItem(item.id) : setFilter(slot)} style={{ borderColor: item ? Q_COLORS[item.q] : undefined }}>
      <span className={item ? '' : 'opacity-45'}><ItemImg s={23} base={item?.base ?? BASES.find((b) => b.slot === slot)!.id} /></span><b>{SLOT_NAMES[slot]}</b>
    </button>;
  })}</div>;

  return <section className="inv" aria-label="Инвентарь">
    <div className="inv-loadout">
      <div className="inv-title"><span>ЭКИПИРОВКА</span><h2 className="font-display">{HEROES[p.activeHero].name}</h2></div>
      <div className="inv-paperdoll">
        {slots(['weapon', 'armor', 'boots'], 'Оружие и доспехи')}
        <img className="inv-hero" src={heroPortrait(p.activeHero)} alt="" />
        {slots(['ring', 'amulet'], 'Украшения')}
      </div>
      <dl className="inv-stats">{([['Урон', st.dmg.toFixed(0)], ['Здоровье', st.maxHp], ['Защита', st.armor], ['Крит', `${Math.round(st.crit * 100)}%`]] as const).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    </div>
    <div className="inv-bag">
      <header><div><h2 className="font-display">Сумка</h2><p>В сумке: {unequipped.length}</p></div><label>Порядок<select aria-label="Порядок предметов" value={sort} onChange={(e) => setSort(e.target.value === 'recent' ? 'recent' : 'rarity')}><option value="rarity">По редкости</option><option value="recent">Сначала новые</option></select></label></header>
      <div className="inv-filters" role="group" aria-label="Категория предметов">{(['all', ...SLOTS] as const).map((slot) => <button key={slot} type="button" aria-pressed={filter === slot} onClick={() => setFilter(slot)}>{slot === 'all' ? 'Все' : SLOT_NAMES[slot]}</button>)}</div>
      {bag.length ? <div className="inv-grid">{bag.map((item) => <button key={item.id} type="button" className="inv-item" style={{ borderColor: Q_COLORS[item.q] }} aria-label={`${itemName(item)}${item.sharp ? ` +${item.sharp}` : ''}, ${Q_NAMES[item.q]}`} onClick={() => openItem(item.id)}>
        <ItemImg base={item.base} s={36} />{item.sharp > 0 && <em>+{item.sharp}</em>}<b style={{ color: Q_COLORS[item.q] }}>{itemName(item)}</b>
      </button>)}</div> : <p className="inv-empty">{filter === 'all' ? 'Новые предметы появятся здесь после боя или получения трофея.' : 'В этой категории пока пусто.'}</p>}
    </div>
    <details className="inv-resources"><summary>Материалы и расходники</summary><div>{([['potion', p.potions, 'Зелья'], ['ore', p.ore, 'Руда'], ['dust', p.dust, 'Пыль'], ['scroll', p.scrolls, 'Свитки'], ['page', p.pages, 'Страницы'], ['horn', p.horns, 'Соляной рог'], ['livepage', p.leaves, 'Живая страница'], ['tongue', p.tongues, 'Бронзовый язык']] as const).map(([key, count, name]) => <span key={key} title={name}><Ico n={key} s={20} />{count}<small>{name}</small></span>)}</div></details>
    <Dialog.Root open={!!it} onOpenChange={(open) => { if (!open) closeItem(); }}>
      {it && <Dialog.Portal>
        <Dialog.Overlay className="inv-overlay" />
        <Dialog.Content className="inv-sheet" onCloseAutoFocus={(e) => e.preventDefault()}>
          <div className="inv-sheet-head"><Dialog.Title>Карточка предмета</Dialog.Title><Dialog.Close className="btn-sec" aria-label="Закрыть карточку">×</Dialog.Close></div>
          <Dialog.Description className="sr-only">Свойства, сравнение и действия с предметом</Dialog.Description>
          <div className="inv-sheet-scroll"><ItemDetails it={it} p={p} /><Compare p={p} it={it} /></div>
          <div className="inv-actions">
            <button className={equipped ? 'btn-sec' : 'btn-primary'} onClick={() => {
              act(() => { p.equip[baseOf(it.base).slot] = equipped ? null : it.id; return null; }, equipped ? 'Предмет снят' : 'Предмет экипирован');
              closeItem();
            }}>{equipped ? 'Снять' : replacement ? 'Заменить' : 'Надеть'}</button>
            {!equipped && p.flags.forge && <button className="btn-sec" onClick={() => {
              if (!confirm) { setConfirm(true); return; }
              act(() => disassemble(p, it.id), `+${dustValue(it)} пыли`); closeItem();
            }}>{confirm ? 'Подтвердить разбор' : `Разобрать · ${dustValue(it)} пыли`}</button>}
            {confirm && <button className="btn-sec" onClick={() => setConfirm(false)}>Отмена</button>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>}
    </Dialog.Root>
  </section>;
}

function ForgeTab({ p, act }: { p: Profile; act: Act }) {
  const [sel, setSel] = useState<string>(p.equip.weapon ?? p.items[0]?.id ?? '');
  const [mode, setMode] = useState<'sharp' | 'temper' | 'craft'>('sharp');
  const [from, setFrom] = useState<PropKey | ''>('');
  const [to, setTo] = useState<PropKey | ''>('');
  const [mat, setMat] = useState<Mat>('horns');
  const [seal, setSeal] = useState(false);
  const [pendingSharp, setPendingSharp] = useState<string | null>(null);
  const [result, setResult] = useState('');
  const it = findItem(p, sel); const info = it ? sharpInfo(p, it) : null;
  const options = it ? SLOT_PROPS[baseOf(it.base).slot].filter((key) => !it.props.includes(key)) : [];
  return (<>
    <div className="flex items-center"><NoticeMark match="forge" /></div>
    <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#1d1a20] p-1">
      {([['sharp', 'Заточка'], ['temper', 'Улучшение'], ['craft', 'Рецепты']] as const).map(([k, n]) => (
        <button key={k} onClick={() => setMode(k)} className={`h-9 rounded-md text-[12px] font-semibold ${mode === k ? 'bg-[#f2b544] text-[#121014]' : 'text-[#a59d92]'}`}>{n}</button>
      ))}
    </div>
    {(mode !== 'craft' || p.flags.forge) && (
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[...p.items].sort((a, b) => Number(isEquipped(p, b.id)) - Number(isEquipped(p, a.id)) || b.q - a.q).map((i) => (
          <div key={i.id} className="w-12 shrink-0"><SlotCell it={i} sel={sel === i.id} onClick={() => { setSel(i.id); setFrom(''); setTo(''); setResult(''); setPendingSharp(null); }} /></div>
        ))}
      </div>
    )}
    {mode === 'sharp' && it && (
      <Card>
        <ItemDetails it={it} p={p} />
        {info ? (<>
          <div className="mt-2 flex items-center justify-center gap-3 font-display text-xl"><span>+{it.sharp}</span><span className="text-[#6f675f]">→</span><span className="text-[#f2b544]">+{info.target}</span></div>
          <div className="mt-1 text-center text-[13px]"><span className="text-[#a59d92]">{SHARP_FX[baseOf(it.base).slot][0]} </span>
            <b>+{it.sharp * SHARP_FX[baseOf(it.base).slot][1]}{SHARP_FX[baseOf(it.base).slot][2]}</b> → <b className="text-[#6fbf73]">+{info.target * SHARP_FX[baseOf(it.base).slot][1]}{SHARP_FX[baseOf(it.base).slot][2]}</b></div>
          <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-0.5 text-[12px]">
            <span className="text-[#a59d92]">Шанс успеха</span><b className="text-right">{Math.round(info.chance * 100)}%</b>
            <span className="text-[#a59d92]"><Ico n="coin" s={14} /></span><span className="text-right"><Cost c={[['coin', info.coins], ['scroll', info.scrolls]]} /></span>
            <span className="text-[#a59d92]">При неудаче</span><span className="text-right">{info.rollback && !seal ? <span className="text-[#d9543f]">↓ +{Math.max(8, it.sharp - 1)}</span> : <span className="text-[#6fbf73]">🛡 +{it.sharp}</span>}</span>
            <span className="text-[#a59d92]">Гарантия ступени</span><span className="text-right">{info.guaranteed ? <b className="text-[#6fbf73]">✓</b> : `${info.guaranteeIn} ⟳`}</span>
          </div>
          {info.rollback && !info.guaranteed && <label className="mt-1.5 flex min-h-11 items-center gap-2 text-[12px]"><input type="checkbox" checked={seal} disabled={!p.seals} onChange={(e) => { setSeal(e.target.checked); setPendingSharp(null); }} /> Печать сохранения: удержит +{it.sharp} при провале ({p.seals} шт.)</label>}
          {p.maxHorizon < info.floor ? <p className="mt-3 rounded bg-[#302522] p-2 text-sm text-[#f2ce93]">Откроется на этаже {info.floor}</p> : pendingSharp === `${it.id}:${info.target}` ? <div className="mt-2 rounded border border-[#3a3440] p-2 text-xs">
            <p>Заточить до +{info.target} за {info.coins} монет и {info.scrolls} свит.? Шанс {Math.round(info.chance * 100)}%.{info.rollback && !info.guaranteed ? seal ? ' Будет потрачена одна печать.' : ` При провале — откат до +${Math.max(8, it.sharp - 1)}.` : ''}</p>
            <div className="mt-2 flex gap-2"><button className="btn-sec flex-1" onClick={() => setPendingSharp(null)}>Отмена</button><button className="btn-primary flex-1" onClick={() => { setPendingSharp(null); act(() => { const r = sharpen(p, it.id, seal); setResult(r.msg ?? r.err ?? ''); return r.err ?? r.msg ?? null; }); }}>Подтвердить</button></div>
          </div> : <button className="btn-primary mt-2 w-full" onClick={() => setPendingSharp(`${it.id}:${info.target}`)}>Точить</button>}

          {result && <p className={`mt-1.5 text-center text-[13px] font-semibold ${result.startsWith('Успех') ? 'text-[#f2b544]' : 'text-[#d9543f]'}`}>{result}</p>}
        </>) : <p className="mt-2 text-center text-[#f2b544]">Максимальная заточка</p>}
      </Card>
    )}
    {mode !== 'sharp' && !p.flags.forge && <Card><p className="flex items-center justify-center gap-2 py-2 text-[13px] text-[#a59d92]">🔒 <img src="./assets/spr/watcher.png" alt="" className="h-7 w-7 [image-rendering:pixelated]" /> ×1</p></Card>}
    {mode === 'temper' && p.flags.forge && it && (
      <Card>
        <ItemDetails it={it} p={p} />
        <div className="mt-2 flex gap-1">{[1, 2, 3, 4, 5].map((k) => <div key={k} className={`h-1.5 flex-1 rounded ${k <= it.temper ? 'bg-[#7fb3d9]' : 'bg-[#27232b]'}`} />)}</div>
        <div className="mt-1 text-center text-[13px]"><span className="text-[#a59d92]">{TEMPER_FX[baseOf(it.base).slot][0]} </span>
          <b>+{it.temper * TEMPER_FX[baseOf(it.base).slot][1]}{TEMPER_FX[baseOf(it.base).slot][2]}</b>{it.temper < 5 && <> → <b className="text-[#6fbf73]">+{(it.temper + 1) * TEMPER_FX[baseOf(it.base).slot][1]}{TEMPER_FX[baseOf(it.base).slot][2]}</b></>}</div>
        <p className="mt-1 text-center text-[11.5px] text-[#6fbf73]">✓ 100%</p>
        {(() => {
          const slot = baseOf(it.base).slot;
          const donors = p.items.filter((d) => d.id !== it.id && baseOf(d.base).slot === slot && d.temper > it.temper).sort((a, b) => b.temper - a.temper);
          if (!donors.length) return null;
          return (
            <div className="mt-2 rounded-md bg-[#121014] p-1.5">
              <div className="mb-1 flex items-center gap-1 text-[11px] text-[#a59d92]">⇄ ◆ <span className="ml-auto"><Cost c={[['coin', TRANSFER_COST]]} /></span></div>
              <div className="flex gap-1.5 overflow-x-auto">{donors.map((d) => (
                <button key={d.id} onClick={() => act(() => transferTemper(p, d.id, it.id), `◆${d.temper} → ${itemName(it)}`)}
                  className="flex shrink-0 items-center gap-1 rounded-md bg-[#27232b] px-1.5 py-1 text-[12px]" style={{ boxShadow: `inset 0 0 0 1px ${Q_COLORS[d.q]}` }}>
                  <ItemImg base={d.base} s={24} /><span className="text-[#7fb3d9]">◆{d.temper}</span><span className="text-[#6f675f]">→</span><span className="text-[#6fbf73]">◆{d.temper}</span>
                </button>))}</div>
              <p className="mt-1 text-[10px] text-[#6f675f]">Старая вещь теряет закалку. Редкость и заточка не переносятся.</p>
            </div>);
        })()}
        {it.temper < 5 && (() => {
          const cost = temperCost(it);
          return <div className="mt-2 rounded border border-[#3a3440] p-2">
            <p className="text-xs text-[#cbbdaf]">Закалка {it.temper + 1}/5 · {cost.catalyst ? `материал босса: ${MAT_NAME[temperMaterials(it.temper)]}` : 'без материала босса'}</p>
            <button className="btn-primary mt-2 w-full" disabled={p.maxHorizon < cost.floor} onClick={() => act(() => temper(p, it.id), 'Закалено')}>{p.maxHorizon < cost.floor ? `Этаж ${cost.floor}` : 'Закалить'} · <Cost c={[["coin", cost.coins], ["ore", cost.ore], [MAT_ICON[temperMaterials(it.temper)], cost.catalyst]]} /></button>
          </div>;
        })()}
      </Card>
    )}
    {mode === 'craft' && p.flags.forge && (<>
      <Card>
        <Title>Доработка находки</Title>
        <p className="mb-2 text-xs text-[#cbbdb4]">Замени одно свойство без случайного броска. Редкость, заточка, закалка и особые эффекты сохранятся. Ненужные находки можно разобрать на пыль в сумке.</p>
        {it && <ItemDetails it={it} p={p} />}
        {it && it.props.length > 0 && options.length > 0 ? <>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="min-w-0 text-xs">Убрать<select className="mt-1 h-11 w-full rounded border border-[#51444a] bg-[#29232a] px-1" value={from} onChange={(e) => setFrom(e.target.value as PropKey | '')}><option value="">Выбери</option>{it.props.map((key) => <option key={key} value={key}>{PROPS[key]}</option>)}</select></label>
            <label className="min-w-0 text-xs">Добавить<select className="mt-1 h-11 w-full rounded border border-[#51444a] bg-[#29232a] px-1" value={to} onChange={(e) => setTo(e.target.value as PropKey | '')}><option value="">Выбери</option>{options.map((key) => <option key={key} value={key}>{PROPS[key]}</option>)}</select></label>
          </div>
          <button className="btn-primary mt-2 min-h-11 w-full disabled:opacity-50" disabled={!from || !to} onClick={() => {
            if (from && to) act(() => { const err = reforgeItem(p, it.id, from, to); if (!err) { setFrom(''); setTo(''); } return err; }, 'Свойство заменено');
          }}>Заменить · <Cost c={[["coin", REFORGE_COST.coins], ["dust", REFORGE_COST.dust]]} /></button>
        </> : <p className="mt-2 text-xs text-[#cbbdb4]">{it ? 'У этого предмета нет свойства, которое можно заменить.' : 'Выбери предмет из сумки или экипировки.'}</p>}
      </Card>
      {it?.q === 2 && <Card>
        <Title>Эпическая огранка</Title>
        <label className="block text-xs">Материал<select className="mt-1 h-11 w-full rounded border border-[#51444a] bg-[#29232a] px-2" value={mat} onChange={(e) => setMat(e.target.value as Mat)}>
          {(['horns', 'leaves', 'tongues'] as const).map((m) => <option key={m} value={m}>{MAT_NAME[m]} · {p[m]}</option>)}
        </select></label>
        <p className="mt-2 text-xs text-[#d4acec]">«{EPICS[MAT_EPIC[mat]][0]}»: {EPICS[MAT_EPIC[mat]][1]}</p>
        <button className="btn-sec mt-2 min-h-11 w-full" disabled={p.maxHorizon < EPIC_RECIPE.floor} onClick={() => act(() => craftEpic(p, it.id, mat), 'Предмет стал эпическим')}>{p.maxHorizon < EPIC_RECIPE.floor ? `Этаж ${EPIC_RECIPE.floor}` : 'Выполнить огранку'} · <Cost c={[["coin", EPIC_RECIPE.coins], ["dust", EPIC_RECIPE.dust], [MAT_ICON[mat], EPIC_RECIPE.material]]} /></button>
      </Card>}
      {it?.q === 4 && it.named && <Card><Title>Реликтовая надпись</Title><p className="text-xs text-[#cbbdaf]">Открывает вторую надпись именного трофея. Заточка и закалка сохраняются.</p>
        {(() => { const bm = Object.values(BIOMES).find((x) => x.named === it.named)!; return (
          <button className="btn-sec mt-1.5 w-full" disabled={p.maxHorizon < RELIC_RECIPE.floor} onClick={() => act(() => craftRelic(p, it.id), 'Реликтовая надпись!')}>{p.maxHorizon < RELIC_RECIPE.floor ? `Этаж ${RELIC_RECIPE.floor}` : 'Нанести надпись'} · <Cost c={[["coin", RELIC_RECIPE.coins], ["dust", RELIC_RECIPE.dust], [bm.matIcon, RELIC_RECIPE.material]]} /></button>); })()}
      </Card>}
      <Card>
        <Title>Припасы и расходники</Title>
        {([
          ['potion', 'Походное зелье', 'Дополнительное лечение. Включается перед походом.', p.potions, craftPotion, [['coin', SUPPLY_COST.potion.coins], ['ore', SUPPLY_COST.potion.ore]], 1],
          ['scroll', 'Свиток заточки', 'Расходуется при попытке, даже если она не удалась.', p.scrolls, craftScroll, [['coin', SUPPLY_COST.scroll.coins], ['dust', SUPPLY_COST.scroll.dust]], 1],
          ['dust', 'Печать сохранения', 'Защищает +9 от отката при попытке получить +10. Включается на вкладке «Заточка».', p.seals, craftSeal, [['coin', SUPPLY_COST.seal.coins], ['dust', SUPPLY_COST.seal.dust], ['scroll', SUPPLY_COST.seal.scrolls]], SEAL_FLOOR],
        ] as [string, string, string, number, (p: Profile) => Err, [string, number][], number][]).map(([ic, name, desc, owned, craft, cost, floor]) => (
          <section key={name} className="mt-2 rounded border border-[#3a3440] bg-[#242026] p-2">
            <div className="flex items-center gap-2"><Ico n={ic} s={25} /><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">{name} <span className="font-normal text-[#b8a99d]">· {owned} шт.</span></h3><p className="mt-1 text-xs text-[#cbbdaf]">{desc}</p></div></div>
            <button className="btn-sec mt-2 w-full" disabled={p.maxHorizon < floor} onClick={() => act(() => craft(p), `Создан предмет: ${name}`)}>{p.maxHorizon < floor ? `Этаж ${floor}` : 'Создать'} · <Cost c={cost} /></button>
          </section>
        ))}
      </Card>
    </>)}
  </>);
}

const SCHOOL_ROLE = { mark: 'Одиночная цель', echo: 'Группы врагов', watch: 'Выживание' } as const;
function SchoolTab({ p, act }: { p: Profile; act: Act }) {
  const [s, setS] = useState<School>(p.school);
  const bk = p.books[s]; const S = SCHOOLS[s];
  const c = bk.rank < 5 ? bookUpgradeCost(p, s) : null;
  const mastery = NOTCH[bk.notches];
  return (<>
    <section className="skill-book" aria-label="Книга навыков">
      <header className="skill-book-heading">
        <div className="flex items-center justify-between gap-2"><h1 className="font-display text-lg text-[#f4ddb1]">Книга навыков</h1><Res n="page" v={p.pages} /></div>
        <p className="mt-1 text-xs text-[#cabdb2]">Один активный навык на поход</p>
      </header>
      {SCHOOL_IDS.map((k, icon) => (
        <button key={k} className="skill-book-row" aria-pressed={s === k} onClick={() => setS(k)}>
          <AbilityIcon icon={icon} />
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{SCHOOLS[k].name}<NoticeMark match={`book:${k}`} compact /></span><span className="block text-xs text-[#cbbdaf]">{SCHOOL_ROLE[k]}</span></span>
          <span className="shrink-0 text-right text-xs text-[#f2ce93]">{p.books[k].rank ? `Ранг ${p.books[k].rank}/5` : 'Не изучен'}{p.school === k && p.books[k].rank > 0 && <span className="block text-[#a6d0a1]">Активен</span>}</span>
        </button>
      ))}
      <div className="p-3">
        <h2 className="font-display text-[15px] text-[#f2ce93]">{S.name} <NoticeMark match={`book:${s}`} /></h2>
        <p className="mt-1 text-sm text-[#ded0c4]">{S.desc(schoolPower(p, s))}</p>
        <div className="my-3 flex gap-1.5" aria-hidden="true">{[1, 2, 3, 4, 5].map((r) => <span key={r} className={`h-1.5 flex-1 rounded ${r <= bk.rank ? 'bg-[#f2b544]' : 'bg-[#453840]'}`} />)}</div>
        {bk.rank > 0 && p.school !== s && <button className="btn-primary mb-2 w-full" onClick={() => act(() => { p.school = s; return null; }, `Активен навык «${S.name}»`)}>Выбрать для похода</button>}
        {bk.rank === 0 && <button className="btn-primary w-full" onClick={() => act(() => bookBind(p, s), 'Навык изучен')}>Изучить · <Cost c={[["page", BOOK_STUDY.pages], ["coin", BOOK_STUDY.coins]]} /></button>}
        {bk.rank > 0 && c && <button className="btn-sec w-full" disabled={p.maxHorizon < (c.floor ?? 1)} onClick={() => act(() => bookUpgrade(p, s), 'Ранг повышен')}>{p.maxHorizon < (c.floor ?? 1) ? `Ранг ${bk.rank + 1} · этаж ${c.floor}` : `Повысить до ${bk.rank + 1}`} · <Cost c={[["page", c.pages], ["coin", c.coins]]} /></button>}
      </div>
    </section>
    <Card>
      <Title right={bk.rank < 3 ? 'С ранга 3' : bk.branch ? 'Смена: 3 страницы' : 'Первый выбор бесплатный'}>Специализация</Title>
      <div className="grid grid-cols-2 gap-1.5">
        {S.branches.map(([id, n, d]) => (
          <button key={id} disabled={bk.rank < 3} onClick={() => act(() => setBranch(p, s, id), 'Ветка выбрана')}
            className={`rounded-lg bg-[#27232b] p-2 text-left disabled:opacity-40 ${bk.branch === id ? 'ring-2 ring-[#f2b544]' : ''}`}>
            <div className="text-[12.5px] font-semibold text-[#f2b544]">{n}</div>
            <div className="text-[10.5px] leading-tight text-[#a59d92]">{d}</div>
          </button>
        ))}
      </div>
    </Card>
    <Card>
      <Title right={`${bk.notches}/3`}>Мастерство</Title>
      <p className="text-xs text-[#cbbdaf]">Каждая насечка: {S.notch}.</p>
      {mastery && <button className="btn-sec mt-2 w-full" disabled={bk.rank < 5 || p.maxHorizon < mastery.floor} onClick={() => act(() => notch(p, s), 'Мастерство повышено')}>{bk.rank < 5 ? 'Требуется ранг 5' : p.maxHorizon < mastery.floor ? `Насечка ${bk.notches + 1} · этаж ${mastery.floor}` : `Насечка ${bk.notches + 1}`} · <Cost c={[["page", mastery.pages], ["coin", mastery.coins]]} /></button>}
    </Card>
  </>);
}

function ContractCard({ p, act }: { p: Profile; act: Act }) {
  return (
    <Card>
      <Title right={`выполнено: ${p.records}`}>Задания</Title>
      <div className="space-y-1">
        {CONTRACTS.map((k) => (
          <button key={k.id} onClick={() => act(() => { p.contract = p.contract === k.id ? null : k.id; p.cProg = { biomes: [], school: p.school }; return null; }, p.contract === k.id ? 'Задание отменено' : 'Задание взято')}
            className={`w-full rounded-md p-1.5 text-left ${p.contract === k.id ? 'bg-[#f2b544]/15 ring-1 ring-[#f2b544]' : 'bg-[#27232b]'}`}>
            <div className="flex items-center gap-1.5 text-[12px] font-semibold"><Ico n={{ noPotion: 'potion', wall: 'tab-bestiary', twoBiomes: 'tab-school' }[k.id as string] ?? 'tab-run'} s={18} />{k.name}{p.contract === k.id && k.id === 'twoBiomes' ? ` · ${p.cProg.biomes.length}/2` : ''}</div>
            {p.contract === k.id && <div className="pl-6 text-[10.5px] leading-tight text-[#a59d92]">{k.desc}</div>}
          </button>
        ))}
      </div>
      {p.patterns.length > 0 && <p className="mt-1.5 text-[11px] text-[#e0b070]">Значки: {p.patterns.join(', ')}</p>}
    </Card>
  );
}

function HeroTab({ p, act }: { p: Profile; act: Act }) {
  const [text, setText] = useState('');
  const fp = freePoints(p);
  const attrs: [keyof Profile['attr'], string, string][] = [['str', 'ATK', '+2% урона'], ['vit', 'HP', '+4 HP'], ['dex', 'ATK SPD', '+1% скорости атаки']];
  return (<>
    <HeroRoster p={p} act={act} />
    <Card>
      <div className="flex items-center gap-2.5">
        <img src="./assets/spr/hero.png" alt="" className="h-14 w-14 [image-rendering:pixelated]" />
        <div className="flex-1">
          <Title right={`пунктов: ${fp}`}>Уровень профиля {p.level} <NoticeMark match="level:" /></Title>
          <div className="h-1.5 rounded bg-[#27232b]"><div className="h-full rounded bg-[#7fe0c0]" style={{ width: `${p.level >= 30 ? 100 : (p.xp / xpNeed(p.level)) * 100}%` }} /></div>
          <div className="mt-0.5 text-[10.5px] text-[#6f675f]">{p.level >= 30 ? `✦ ${p.mastery % 1000} / 1000` : `${p.xp} / ${xpNeed(p.level)} опыта`}</div>
        </div>
      </div>
      {attrs.map(([k, n, d]) => (
        <div key={k} className="mt-1.5 flex items-center gap-2">
          <div className="flex-1"><div className="text-[12.5px] font-semibold">{n} <span className="text-[#6f675f]">{p.attr[k]}/15</span></div><div className="text-[10.5px] text-[#a59d92]">{d}</div></div>
          <button aria-label={`Повысить ${n}`} className="btn-primary !min-h-[36px] w-11" disabled={fp <= 0 || p.attr[k] >= 15} onClick={() => act(() => { p.attr[k]++; return null; }, `${n} +1`)}>+</button>
        </div>
      ))}
      <button className="btn-sec mt-2 w-full !min-h-[36px] text-[12px]" onClick={() => act(() => {
        if (p.respecs > 0) { if (p.coins < 120) return 'Не хватает монет'; p.coins -= 120; }
        p.respecs++; p.attr = { str: 0, vit: 0, dex: 0 }; return null;
      }, 'Сброшено')}>Сброс очков {p.respecs ? '· 120' : '· бесплатно'}</button>
    </Card>
    <SkinShop p={p} act={act} />
    <EngravingCard p={p} act={act} />
    <Card>
      <Title>Настройки</Title>
      {([['shake', 'Тряска'], ['flaskLeft', 'Зелье слева'], ['sound', 'Звук']] as const).map(([k, n]) => (
        <label key={k} className="flex items-center justify-between py-1 text-[12.5px]">{n}<input type="checkbox" checked={p[k]} onChange={(e) => act(() => { p[k] = e.target.checked; return null; })} /></label>
      ))}
    </Card>
    <Card>
      <Title>Сохранение</Title>
      <div className="grid grid-cols-2 gap-1.5">
        <button className="btn-sec !min-h-[38px] text-[12px]" onClick={() => {
          const s = JSON.stringify(p); setText(s); navigator.clipboard?.writeText(s).catch(() => undefined);
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'application/json' }));
          a.download = `mayaki-${new Date().toISOString().slice(0, 10)}.json`; a.click();
        }}>Экспорт в файл</button>
        <button className="btn-sec !min-h-[38px] text-[12px]" onClick={() => act(() => { const n = importProfile(text); if (!n) return 'Ошибочный импорт: профиль не изменён'; Object.assign(p, n); bindRng(p); return null; }, 'Импортировано')}>Импорт</button>
      </div>
      <label className="btn-sec mt-1.5 flex !min-h-[38px] w-full cursor-pointer items-center justify-center text-[12px]">Импорт из файла
        <input type="file" accept=".json,application/json,text/plain" className="hidden" onChange={(e) => {
          const f = e.target.files?.[0]; if (!f) return;
          void f.text().then((t) => act(() => { const n = importProfile(t); if (!n) return 'Ошибочный импорт: профиль не изменён'; Object.assign(p, n); bindRng(p); return null; }, 'Импортировано'));
        }} /></label>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Сохранение для импорта" className="mt-1.5 h-14 w-full rounded-md bg-[#27232b] p-1.5 text-[10px]" />
      <button className="mt-1 w-full py-1.5 text-[11.5px] text-[#d9543f]" onClick={() => { if (confirm('Начать заново? Прогресс будет удалён.')) act(() => { Object.assign(p, newProfile()); p.rng = undefined; bindRng(p); return null; }, 'Новый стрелок'); }}>Начать заново</button>
    </Card>
  </>);
}

function TrophyGuide({ p, biome, act }: { p: Profile; biome: Biome; act: Act }) {
  const b = BIOMES[biome]; const goal = trophyProgress(p, biome);
  const atlas = Array.from({ length: p.maxHorizon }, (_, i) => i + 1).find((h) => isAtlas(h) && biomeOf(h) === biome);
  return <div className="mt-2 space-y-1 rounded border border-[#3a3440] p-2 text-xs text-[#cbbdaf]">
    <h3 className="font-semibold text-[#f2b544]">Охота: {b.legend} <NoticeMark match={`blueprint:${biome}`} /></h3>
    <p>{b.boss} · {b.name}</p>
    <p className="text-[#ece6da]">{NAMED_FX[b.named][0][2]}</p>
    {goal.owned ? <p className="text-[#a5e4ad]">Трофей получен.</p> : <>
      <p>Чертёж: {goal.blueprint ? 'получен' : 'победа в «Каменном эхе» в этом биоме'}.</p>
      <p>Материал «{b.matName}»: {TROPHY_COST.material - goal.materials}/{TROPHY_COST.material}. За победу над боссом: 1 на обычном маршруте, 2 в «Каменном эхе», 3 в «Осаде».</p>
      <p>Монеты: {goal.coins ? `не хватает ${goal.coins}` : 'собраны'} ({TROPHY_COST.coins} для крафта).</p>
      <button className="btn-sec mt-1 w-full" disabled={!goal.blueprint || !!goal.materials || !!goal.coins} onClick={() => act(() => craftTrophy(p, biome), `Создан трофей: ${b.legend}`)}>Выковать трофей</button>
    </>}
    {!goal.owned && !goal.blueprint && !atlas && <p className="text-[#a59d92]">Сначала открой горизонт Атласа в этом биоме.</p>}
  </div>;
}

function BestiaryTab({ p, onStart, hunt, act }: { p: Profile; onStart: Start; hunt?: Biome; act: Act }) {
  const [open, setOpen] = useState<string | null>(null);
  const bosses = [
    { k: 'bull', hp: 960, seen: p.flags.seenBull, h: 1, text: [LESSONS.bullCharge, LESSONS.bullStomp] },
    { k: 'mother', hp: 880, seen: !!p.flags.seenMother, h: 5, text: [LESSONS.motherFan, LESSONS.motherRoot] },
    { k: 'bell', hp: 1040, seen: !!p.flags.seenBell, h: 9, text: [LESSONS.bellToll, LESSONS.bellHammer] },
  ];
  const list: [string, number][] = [['salt', 60], ['moth', 45], ['watcher', 90], ['root', 75], ['binder', 60], ['copper', 80]];
  const tip = open && (bosses.find((b) => b.k === open)?.text ?? [LESSONS[open]]);
  const selected = bosses.find((b) => b.k === open);
  return (<>
    {hunt && !selected && <TrophyGuide p={p} biome={hunt} act={act} />}
    {selected && <TrophyGuide p={p} biome={biomeOf(selected.h)} act={act} />}
    <div className="grid grid-cols-3 gap-1.5">
      {bosses.map((b) => (
        <Card key={b.k} className={`!p-1.5 text-center ${open === b.k ? 'ring-1 ring-[#f2b544]' : ''}`}>
          <button className="w-full" onClick={() => setOpen(open === b.k ? null : b.k)}>
            <img src={`./assets/spr/${b.k}.png`} alt={ENAMES[b.k as keyof typeof ENAMES]} className={`mx-auto h-14 w-14 [image-rendering:pixelated] ${b.seen ? '' : 'brightness-0 opacity-50'}`} />
            <div className="truncate text-[11px] font-semibold">{b.seen ? ENAMES[b.k as keyof typeof ENAMES] : '???'}</div>
            <div className="text-[10.5px] text-[#d9543f]">♥ {b.hp}</div>
          </button>
          <div><NoticeMark match={`training:${biomeOf(b.h)}`} />{selected?.h !== b.h && hunt !== biomeOf(b.h) && <NoticeMark match={`blueprint:${biomeOf(b.h)}`} />}</div>
          <button aria-label="Тренировка" className="btn-sec mt-1 w-full !min-h-[34px] text-[13px]" disabled={!b.seen} onClick={() => onStart(true, false, b.h)}>{b.seen ? '⚔' : '🔒'}</button>
        </Card>
      ))}
    </div>
    {tip && <Card className="!p-2">{tip.map((t) => <p key={t} className="text-[11.5px] leading-snug text-[#a59d92]">{t}</p>)}</Card>}
    <div className="grid grid-cols-3 gap-1.5">
      {list.map(([k, hp]) => (
        <button key={k} onClick={() => setOpen(open === k ? null : k)} className={`rounded-lg bg-[#1d1a20] p-1.5 text-center ${open === k ? 'ring-1 ring-[#f2b544]' : ''}`}>
          <img src={`./assets/spr/${k}.png`} alt="" className="mx-auto h-11 w-11 [image-rendering:pixelated]" />
          <div className="truncate text-[11px] font-semibold">{ENAMES[k as keyof typeof ENAMES]}</div>
          <div className="text-[10.5px] text-[#d9543f]">♥ {hp}</div>
        </button>
      ))}
    </div>
  </>);
}

function DropTable({ b }: { b: ReturnType<typeof biomeOf> }) {
  const [open, setOpen] = useState(false); const B = BIOMES[b];
  const bossImg = { salt: 'bull', archive: 'mother', bronze: 'bell' }[b]; const eliteImg = { salt: 'watcher', archive: 'root', bronze: 'copper' }[b];
  type Pair = [string, string][];
  const rows: [string, string, Pair, Pair][] = [
    ['salt', '×30', [], [['coin', '2 · 80%'], ['ore', '20%'], ['tab-gear', '2%']]],
    [eliteImg, '×2', [['ore', '2'], ['scroll', '1']], [['coin', '15 · 80%'], ['tab-gear', '25%'], ['page', '25%'], ['potion', '10%']]],
    [bossImg, '👑', [['coin', '70'], ['ore', '6'], [B.matIcon, '1'], ['page', '1'], ['tab-gear', '1']], [['tab-gear', '8% ★'], ['tab-school', '10%']]],
  ];
  return (
    <Card>
      <button className="flex w-full items-center justify-between" onClick={() => setOpen(!open)}>
        <h2 className="font-display text-[15px]">Дроп: «{B.name}»</h2><span className="text-[14px] text-[#a59d92]">{open ? '▴' : '▾'}</span>
      </button>
      {!open && <div className="mt-1 flex flex-wrap items-center gap-2.5 text-[12px] font-semibold">
        {([['coin', '160'], ['ore', '~16'], ['scroll', '2'], ['page', '~1.5'], [B.matIcon, '1']] as [string, string][]).map(([k, v]) => <span key={k} className="inline-flex items-center gap-0.5"><Ico n={k} s={16} />{v}</span>)}
        <span className="inline-flex items-center gap-0.5 text-[#5f9fd9]">◆~2</span></div>}
      {open && (<div className="mt-1.5 space-y-1 text-[12px]">
        {rows.map(([img, cnt, g, ch]) => (
          <div key={img} className="flex items-center gap-2 rounded bg-[#27232b] p-1.5">
            <div className="relative shrink-0"><img src={`./assets/spr/${img}.png`} alt="" className="h-9 w-9 [image-rendering:pixelated]" /><span className="absolute -bottom-1 right-0 text-[10px] font-bold text-[#a59d92]">{cnt}</span></div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2 font-semibold">{g.map(([k, v]) => <Res key={k} n={k} v={v} s={15} />)}</div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#a59d92]">🎲 {ch.map(([k, v]) => <Res key={k + v} n={k} v={v} s={13} />)}</div>
            </div>
          </div>
        ))}
        <p className="px-1 py-2 text-[#cbbdaf]"><b className="text-[#f2ce93]">Развилка · за победу:</b> {JUNCTION_REWARD.coins} монет, {JUNCTION_REWARD.ore} руды, {JUNCTION_REWARD.scrolls} свиток. Вещь: {JUNCTION_REWARD.gearChance - JUNCTION_REWARD.epicChance}% редкая, {JUNCTION_REWARD.epicChance}% эпическая.</p>
        <div className="grid grid-cols-[auto_repeat(4,1fr)] gap-x-1 gap-y-0.5 rounded bg-[#27232b] p-1.5 text-center text-[11px]">
          <span />{[0, 1, 2, 3].map((q) => <span key={q} className="mx-auto h-2.5 w-2.5 rounded-sm" style={{ background: Q_COLORS[q] }} />)}
          {([['salt', [70, 25, 4.8, 0.2]], [eliteImg, [35, 45, 18, 2]], [bossImg, [0, 60, 35, 5]]] as [string, number[]][]).map(([im, v]) => (<>
            <img key={im} src={`./assets/spr/${im}.png`} alt="" className="h-5 w-5 [image-rendering:pixelated]" />
            {v.map((x, i) => <span key={im + i} style={{ color: Q_COLORS[i] }}>{x}%</span>)}</>))}
        </div>
      </div>)}
    </Card>
  );
}

function statsOf(p: Profile, slot: Slot, id: string | null) {
  const q = { ...p, equip: { ...p.equip, [slot]: id } } as Profile; return heroStats(q);
}
function Compare({ p, it }: { p: Profile; it: Item }) {
  const slot = baseOf(it.base).slot; const cur = p.equip[slot];
  if (cur === it.id) return null;
  const a = statsOf(p, slot, cur), b = statsOf(p, slot, it.id);
  const rows: [string, number, number, number][] = [
    ['ATK', a.dmg, b.dmg, 0], ['ATK SPD', 1 / a.period, 1 / b.period, 2], ['DPS', a.dmg / a.period, b.dmg / b.period, 1],
    ['HP', a.maxHp, b.maxHp, 0], ['DEF', a.armor, b.armor, 0], ['CRIT %', a.crit * 100, b.crit * 100, 0],
    ['RANGE', a.range, b.range, 1], ['SPEED %', a.moveMul * 100, b.moveMul * 100, 0],
  ];
  const diff = rows.filter(([, x, y]) => Math.abs(x - y) > 0.001);
  const curIt = findItem(p, cur);
  return (
    <div className="mt-2 rounded-md bg-[#121014] p-1.5 text-[11.5px]">
      <div className="mb-0.5 text-[#a59d92]">Сравнение с надетым: {curIt ? itemName(curIt) + (curIt.sharp ? ` +${curIt.sharp}` : '') : 'пусто'}</div>
      {diff.length === 0 && <div className="text-[#6f675f]">Числа не меняются.</div>}
      {diff.map(([n, x, y, d]) => {
        const better = y > x;
        return <div key={n} className="flex justify-between"><span>{n}</span><span>{x.toFixed(d)} → <b style={{ color: better ? '#6fbf73' : '#d9543f' }}>{y.toFixed(d)} ({y > x ? '+' : ''}{(y - x).toFixed(d)})</b></span></div>;
      })}
    </div>
  );
}

/** Живое превью скина: стрела летит по кругу, оставляя след, и «убивает» манекен. */
function SkinPreview({ s }: { s: Skin }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!; const g = cv.getContext('2d')!; let raf = 0; let t = 0; let last = performance.now();
    const parts: { x: number; y: number; vx: number; vy: number; t: number; c: string }[] = [];
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt; raf = requestAnimationFrame(loop);
      g.clearRect(0, 0, 300, 90); g.fillStyle = '#17141a'; g.fillRect(0, 0, 300, 90);
      const k = (t % 1.4) / 1.1, x = 20 + Math.min(1, k) * 230, y = 45;
      g.fillStyle = '#3a3440'; g.beginPath(); g.arc(265, 45, 10, 0, Math.PI * 2); g.fill();
      if (k < 1) {
        drawArrow(g, x, y, 0, s);
        if (s.trail !== 'none' && Math.random() < 0.7) parts.push({ x: x - 8, y, vx: -20 + (Math.random() - 0.5) * 20, vy: (Math.random() - 0.5) * 25 + (s.trail === 'ember' ? -15 : s.trail === 'leaf' ? 15 : 0), t: 0.5, c: Math.random() < 0.5 ? s.c : s.c2 });
      } else if (k < 1.03) for (let i = 0; i < 14; i++) { const a = Math.random() * 6.3, v = 30 + Math.random() * 50; parts.push({ x: 265, y: 45, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (s.kill === 'wisp' ? 40 : 0), t: 0.6, c: s.kill === 'blood' ? '#d9543f' : s.kill === 'coins' ? '#f2b544' : i % 2 ? s.c : s.c2 }); }
      else if (k < 1.2 && (s.kill === 'nova' || s.kill === 'flame')) { g.strokeStyle = s.c; g.lineWidth = 3; g.globalAlpha = 1.2 - k; g.beginPath(); g.arc(265, 45, (k - 1) * 200, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
      for (let i = parts.length - 1; i >= 0; i--) { const q = parts[i]; q.t -= dt; if (q.t <= 0) { parts.splice(i, 1); continue; } q.x += q.vx * dt; q.y += q.vy * dt; g.globalAlpha = q.t * 2; g.fillStyle = q.c; g.fillRect(q.x - 1.5, q.y - 1.5, 3, 3); }
      g.globalAlpha = 1;
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [s]);
  return <canvas ref={ref} width={300} height={90} className="h-[72px] w-full rounded-md" />;
}

function SkinShop({ p, act }: { p: Profile; act: Act }) {
  const [sel, setSel] = useState(p.trail); const s = skinOf(sel); const own = skinOwned(p, s.id); const featOk = skinFeatOk(p, s);
  const [rn, rc] = RAR[s.rar];
  return (
    <Card>
      <Title right={<span className="text-[#6fbf73]">♥ +{collectionHp(p)}</span>}>Стрелы <NoticeMark match={`skin:${s.id}`} /></Title>
      <div className="rounded-lg p-1.5" style={{ background: `linear-gradient(135deg, ${rc}33, #121014 70%)`, boxShadow: `inset 0 0 0 1px ${rc}66` }}>
        <SkinPreview s={s} />
        <div className="mt-1 flex items-center justify-between">
          <div><div className="font-display text-[15px]" style={{ color: rc }}>{s.name}</div><div className="text-[10px] uppercase tracking-wider" style={{ color: rc }}>{rn}{s.rar ? ` · ♥ +${s.rar * 2}` : ''}</div></div>
          {p.trail === s.id ? <span className="text-[13px] text-[#6fbf73]">✓</span>
            : own ? <button className="btn-primary !min-h-[36px] px-4 text-[13px]" onClick={() => act(() => buyTrail(p, s.id), `✓ ${s.name}`)}>Надеть</button>
            : featOk ? <button className="btn-primary !min-h-[36px] px-3 text-[13px]" onClick={() => act(() => buyTrail(p, s.id), `✦ ${s.name}!`)}><Cost c={[['coin', s.price.coins], ['dust', s.price.dust]]} /></button>
            : <span className="flex items-center gap-1 text-[11px] text-[#a59d92]">🔒 <Ico n={s.feat!.icon} s={14} />{s.feat!.cur(p)}/{s.feat!.need}</span>}
        </div>
        <p className="mt-0.5 text-[11px] leading-snug text-[#a59d92]">{s.fx}{s.feat && !own ? ` · ${s.feat.goal}: ${s.feat.need}` : ''}</p>
      </div>
      <div className="mt-1.5 grid grid-cols-6 gap-1">{SKINS.map((k) => { const c = RAR[k.rar][1]; return (
        <button key={k.id} aria-label={k.name} onClick={() => setSel(k.id)}
          className={`relative flex h-11 items-center justify-center rounded-md bg-[#27232b] ${sel === k.id ? 'ring-2' : ''}`} style={{ boxShadow: `inset 0 -3px 0 ${c}`, ['--tw-ring-color' as string]: c }}>
          <span className="h-1.5 w-6 rounded" style={{ background: k.c, boxShadow: k.rar >= 2 ? `0 0 6px ${k.c}` : undefined, opacity: skinOwned(p, k.id) ? 1 : 0.35 }} />
          {!skinOwned(p, k.id) && <span className="absolute right-0.5 top-0 text-[9px]">🔒</span>}
          <span className="absolute -left-1 top-0"><NoticeMark match={`skin:${k.id}`} compact /></span>
          {p.trail === k.id && <span className="absolute bottom-0.5 right-0.5 text-[9px] text-[#6fbf73]">✓</span>}
        </button>); })}</div>
    </Card>
  );
}

/** Журнал мастерства: после 30-го уровня опыт открывает гравировки — руны вокруг героя в бою. */
function EngravingCard({ p, act }: { p: Profile; act: Act }) {
  const open = engravingsOpen(p); const maxed = p.level >= 30;
  const pct = maxed ? (p.mastery % 1000) / 10 : (p.level / 30) * 100;
  return (
    <Card>
      <Title right={`${open}/${ENGRAVINGS.length}`}>Гравировки <NoticeMark match="engraving:" /></Title>
      <div className="mb-1.5 flex items-center gap-2 text-[11px] text-[#a59d92]">
        <span>{maxed ? '✦' : '🔒 30'}</span>
        <div className="h-1.5 flex-1 rounded bg-[#27232b]"><div className="h-full rounded bg-[#b27ad9]" style={{ width: `${open >= ENGRAVINGS.length ? 100 : pct}%` }} /></div>
        <span>{maxed ? (open >= ENGRAVINGS.length ? '✓' : `${p.mastery % 1000}/1000`) : `ур. ${p.level}/30`}</span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        <button onClick={() => act(() => setEngraving(p, null), '✓')} className={`flex h-14 flex-col items-center justify-center rounded-md bg-[#27232b] text-[10px] text-[#6f675f] ${!p.engraving ? 'ring-2 ring-[#f2b544]' : ''}`}><span className="text-[18px]">○</span>Нет</button>
        {ENGRAVINGS.slice(0, 7).map((e, i) => { const ok = i < open; return (
          <button key={e.id} aria-label={e.name} onClick={() => act(() => setEngraving(p, e.id), ok ? `✓ ${e.name}` : `🔒 ✦ ${(i + 1) * 1000}`)}
            className={`flex h-14 flex-col items-center justify-center rounded-md bg-[#27232b] text-[9.5px] leading-tight ${p.engraving === e.id ? 'ring-2 ring-[#f2b544]' : ''}`}>
            <span className="text-[18px]" style={{ color: ok ? e.c : '#4a4450', textShadow: ok ? `0 0 6px ${e.c}` : undefined }}>{ok ? e.rune : '🔒'}</span>
            <span className={ok ? '' : 'text-[#6f675f]'}>{ok ? e.name : `✦ ${(i + 1) * 1000}`}</span>
          </button>); })}
      </div>
      {ENGRAVINGS.length > 7 && open >= 8 && <button onClick={() => act(() => setEngraving(p, ENGRAVINGS[7].id), `✓ ${ENGRAVINGS[7].name}`)} className={`mt-1.5 w-full rounded-md bg-[#27232b] py-1.5 text-[12px] ${p.engraving === ENGRAVINGS[7].id ? 'ring-2 ring-[#f2b544]' : ''}`} style={{ color: ENGRAVINGS[7].c }}>{ENGRAVINGS[7].rune} {ENGRAVINGS[7].name}</button>}
    </Card>
  );
}
