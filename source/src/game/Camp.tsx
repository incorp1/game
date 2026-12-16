import { GEAR_LABEL, gearEffectText, type GearBonus } from './gear-catalog';
import { weaponOf, weaponEffects, weaponRank, WEAPON_TIERS, type WeaponId } from './weapons';
import { itemQualityRank, itemRarityChecklist, nextItemQuality } from './model';
import { routeName } from './difficulty';
import { GameTip } from './GameTip';
import RelicVault from './RelicVault';
import { Gem as RelicGem } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { HeroShop } from './HeroShop';
import { AbilityIcon } from './AbilityIcon';
import HeroRoster from './HeroRoster';
import { NoticeContext, NoticeMark } from './NoticeMark';
import { collectNotices, milestones } from './notices';
import { HEROES, heroArt } from './heroes';
import * as Dialog from '@radix-ui/react-dialog';
import './inventory.css';
import './gear-detail.css';
import './camp-layout.css';
import './talents.css';
import { ArrowDownWideNarrow, ChevronLeft, ChevronRight, Clock3, Wind, Zap, Crosshair, Gift, Grid2X2, Heart, Layers, Lock, Shield, Sparkles, Swords, TriangleAlert, X } from 'lucide-react';
import { Fragment, useState } from 'react';
import {
  ROUTES, routeUnlocked, ROUTE_BOSS_BONUS, type Biome, type Route,  BASES, SLOTS, gearSlotFor, toggleEquipment, slotKind, type EquipSlot, SLOT_NAMES, PROPS, Q_COLORS, Q_NAMES, baseOf, itemName, isEquipped, findItem, heroStats,
  setInscription, NAMED_FX, SCHOOLS, SCHOOL_IDS, schoolPower, BOOK_STUDY, lawsOf, LAWS, isAtlas, floorLoot, gearQualityWeights, type School, gearProgress, GEAR_UPGRADES, upgradeGear, fuseItem, previewFusion, fuseAllItems, fusionCopies, fusionRecipes, fusionRule, compareGearByRarity,
  bookUpgrade, bookUpgradeCost, bookBind, setBranch, notch, NOTCH, TALENTS, TALENT_IDS, TALENT_RARITIES, talentPrice, talentBonus, talentFloor, talentPool, trainTalent, type Talent,
  saveProfile, importProfile, newProfile, replaceProfile, biomeOf, BIOMES, MAX_OPEN_HORIZON, type Profile, type Item, type Err, type Slot,
} from './model';
import { ENAMES, LESSONS, ATTACK_NAMES } from './engine';
import { useEffect } from 'react';
import { subscribePwa, applyUpdate, type PwaState } from './pwa';
import { ENGRAVINGS, engravingsOpen, setEngraving } from './model';
import { EPICS, buyTrail, collectionHp, SKINS, RAR, skinOf, skinOwned, skinFeatOk, type Skin } from './model';
import { drawArrow } from './engine';
import { useRef } from 'react';
import { createContext, useContext } from 'react';

type Tab = 'run' | 'gear' | 'forge' | 'school' | 'hero' | 'bestiary' | 'shop' | 'relic';
const TABS: [Tab, string][] = [['run', 'Бой'], ['gear', 'Инвентарь'], ['school', 'Навыки'], ['bestiary', 'Монстры'], ['shop', 'Магазин']];
const INVENTORY_TABS = [['gear', 'Снаряжение'], ['forge', 'Кузница'], ['hero', 'Герои'], ['relic', 'Реликвии']] as const;
const mainTab = (tab: Tab) => tab === 'forge' || tab === 'hero' || tab === 'relic' ? 'gear' : tab;
const RES_INFO: Record<string, [string, string, string]> = {
  coin: ['Монеты', 'Оплата талантов, улучшений и навыков.', 'монстр 2, элита 15, босс 70.'],
  page: ['Страница', 'Изучение и ранги навыков.', 'элита 25%, босс 1.'],
};
type Act = (fn: () => Err | string | null, ok?: string) => void;

const Ico = ({ n, s = 16, className = '' }: { n: string; s?: number; className?: string }) =>
  <img src={`./assets/ui/${n}.png`} width={s} height={s} alt="" className={`inline-block shrink-0 [image-rendering:pixelated] ${className}`} />;
const ItemImg = ({ base, s = 40 }: { base: string; s?: number }) => (
  <img src={`./assets/item/${base}.webp`} width={s} height={s} alt="" className="object-contain" />
);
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
  <section className={`rounded-lg bg-[#1d1a20] p-2 leading-snug ${className}`}>{children}</section>;
const Title = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) =>
  <div className="mb-1.5 flex items-center justify-between"><h2 className="font-display text-[15px]">{children}</h2>{right && <span className="text-[11px] text-[#a59d92]">{right}</span>}</div>;

type Start = (training: boolean, resume?: boolean, horizon?: number) => void;
export default function Camp({ profile, onStart }: { profile: Profile; onStart: Start }) {
  const [pwa, setPwa] = useState<PwaState>({ offline: false, update: false });
  useEffect(() => subscribePwa(setPwa), []);
  const [shopPage, setShopPage] = useState<'chest' | 'skins'>('chest');
  const [gearPreview] = useState(() => window.location.hash === '#gear-card');
  const [tab, setTab] = useState<Tab>(() => window.location.hash === '#relics' ? 'relic' : gearPreview ? 'gear' : 'run');
  const [avatarPage, setAvatarPage] = useState<'training' | 'settings' | 'notices' | null>(null);
  const [, force] = useState(0);
  const [msg, setMsg] = useState('');
  const [tip, setTip] = useState<string | null>(null);
  const [jump, setJump] = useState<{ key: string } | null>(null);
  const main = useRef<HTMLElement>(null);
  const openTab = (next: Tab) => {
    setTab(next);
    if (main.current) main.current.scrollTop = 0;
  };
  useEffect(() => {
    if (!jump) return;
    const marker = main.current?.querySelector(`[data-notice-keys~="${CSS.escape(jump.key)}"]`);
    const target = marker;
    const panel = target?.closest('details');
    if (panel) panel.open = true;
    target?.scrollIntoView({ block: 'center', inline: 'nearest' });
    setJump(null);
  }, [jump]);
  const p = profile;
  const queued = p.notices ?? [];
  const dismiss = (keys: string[]) => {
    p.notices = queued.filter((notice) => !keys.includes(notice.key));
    saveProfile(p); force((x) => x + 1);
  };
  const openNotice = (notice: (typeof queued)[number]) => {
    if (!notice.tab) return;
    if (notice.key.startsWith('skin:')) setShopPage('skins');
    setAvatarPage(null);
    openTab(notice.tab);
    const key = notice.key.startsWith('chapter:') || notice.key.startsWith('law:') ? 'atlas' : notice.key;
    setJump({ key });
  };
  const act: Act = (fn, ok = 'Готово') => {
    const before = milestones(p);
    const e = fn();
    if (typeof e !== 'string') collectNotices(p, before);
    saveProfile(p); force((x) => x + 1); setMsg(e ?? ok); clearTimeout((window as unknown as { _mt?: number })._mt); (window as unknown as { _mt?: number })._mt = window.setTimeout(() => setMsg(''), 1200);
  };
  return (
    <NoticeContext.Provider value={{ queued, dismiss }}><TipCtx.Provider value={setTip}>
    <div className="relative flex h-full flex-col bg-[#121014] text-[#ece6da]">
      <header className="camp-header">
        <Dialog.Root open={avatarPage !== null} onOpenChange={(open) => setAvatarPage(open ? 'training' : null)}>
          <Dialog.Trigger className="camp-avatar" aria-label={queued.length ? `Меню аватара, новых событий: ${queued.length}` : 'Меню аватара'}>
            <img src={`./assets/spr/${p.activeHero}-thumb.webp`} width="44" height="44" alt="" />
            {queued.length > 0 && <span className="camp-avatar-badge" aria-hidden="true">{queued.length > 9 ? '9+' : queued.length}</span>}
          </Dialog.Trigger>
          {avatarPage && <Dialog.Portal>
            <Dialog.Overlay className="inv-overlay" />
            <Dialog.Content className={`inv-sheet ${avatarPage === 'training' ? 'talent-sheet' : ''}`} aria-describedby={undefined}>
              <div className="inv-sheet-head">
                {avatarPage !== 'training' && <button type="button" className="btn-sec" aria-label="Назад в тренировку" onClick={() => setAvatarPage('training')}><ChevronLeft size={18} /></button>}
                <Dialog.Title className="font-display">{{ training: 'Таланты', settings: 'Настройки', notices: 'Уведомления' }[avatarPage]}</Dialog.Title>
                <Dialog.Close className="btn-sec" aria-label="Закрыть меню аватара">×</Dialog.Close>
              </div>
              {avatarPage === 'training' && <>
                <div className="avatar-actions">
                  <button type="button" className="btn-sec" onClick={() => setAvatarPage('settings')}>Настройки</button>
                  <button type="button" className="btn-sec" onClick={() => setAvatarPage('notices')}>Уведомления{queued.length > 0 && ` (${queued.length})`}</button>
                </div>
                <TrainingPanel p={p} act={act} />
              </>}
              {avatarPage === 'settings' && <div className="inv-sheet-scroll space-y-2"><SettingsPanel p={p} act={act} />{msg && <p role="status" className="text-center text-sm text-[#f2ce93]">{msg}</p>}</div>}
              {avatarPage === 'notices' && <div className="notice-feed">
                {queued.length ? <>
                  <div className="notice-feed-bar"><span>Новых: {queued.length}</span>
                    <button type="button" onClick={() => dismiss(queued.map(({ key }) => key))}>Прочитать все</button></div>
                  <ul className="notice-feed-list inv-sheet-scroll">{[...queued].reverse().map((notice) => {
                    const section = [...INVENTORY_TABS, ...TABS].find(([id]) => id === notice.tab)?.[1];
                    const body = <><span className="notice-feed-copy">{section && <small>{section}</small>}<strong>{notice.title}</strong><span>{notice.detail}</span></span>{notice.tab && <span className="notice-feed-arrow" aria-hidden="true">›</span>}</>;
                    return <li key={notice.key}>{notice.tab ? <button type="button" className="notice-feed-row" onClick={() => openNotice(notice)}>{body}</button> : <div className="notice-feed-row">{body}</div>}</li>;
                  })}</ul>
                </> : <p className="notice-feed-empty">Новых уведомлений нет.</p>}
              </div>}
            </Dialog.Content>
          </Dialog.Portal>}
        </Dialog.Root>
        <div className="camp-brand">
          <b title="Колодец погасших маяков">Колодец маяков</b>
          <span>Ур. {p.level}{pwa.offline && ' · офлайн'}</span>
        </div>
        <div className="flex items-center gap-0.5 text-[11.5px] font-semibold">
          {([['coin', p.coins], ['page', p.pages]] as [string, number][]).map(([k, v]) => (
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
      <main ref={main} className="camp-main flex-1 space-y-1.5 overflow-y-auto px-2 pb-2">
        {tab === 'run' && <RunTab p={p} onStart={onStart} act={act} />}
        {mainTab(tab) === 'gear' && <>
          <header className="inventory-heading"><h1 className="font-display">Инвентарь</h1><span>Личный арсенал</span></header>
          <div className="inventory-tabs" role="group" aria-label="Раздел инвентаря">
            {INVENTORY_TABS.map(([id, label]) => <button key={id} aria-pressed={tab === id} onClick={() => openTab(id)}>
              {id === 'relic' ? <RelicGem size={15} className="relic-nav-icon" aria-hidden="true" /> : <Ico n={`tab-${id}`} s={16} />}{label}{queued.some((notice) => notice.tab === id) && <i aria-label="Есть новые события" />}
            </button>)}
          </div>
        </>}
        {tab === 'relic' && <RelicVault profile={p} act={act} />}
        {tab === 'gear' && <GearTab p={p} act={act} initialItem={gearPreview ? p.equip.weapon : null} />}
        {tab === 'forge' && <ForgeTab p={p} act={act} />}
        {tab === 'school' && <SchoolTab p={p} act={act} />}
        {tab === 'hero' && <HeroTab p={p} act={act} onShop={() => { setShopPage('chest'); openTab('shop'); }} />}
        {tab === 'shop' && <>
          <header className="market-header"><h1 className="font-display">Магазин</h1><span><Ico n="coin" /> {p.coins.toLocaleString('ru-RU')}</span></header>
          <div className="market-switch" role="group" aria-label="Раздел магазина">
            <button aria-pressed={shopPage === 'chest'} onClick={() => setShopPage('chest')}>Сундук героев</button>
            <button aria-pressed={shopPage === 'skins'} onClick={() => setShopPage('skins')}>Облики стрел</button>
          </div>
          {shopPage === 'chest' ? <HeroShop p={p} act={act} onHeroes={() => { openTab('hero'); }} /> : <SkinShop p={p} act={act} />}
        </>}
        {tab === 'bestiary' && <BestiaryTab p={p} onStart={onStart} />}
      </main>
      {msg && <div className="pointer-events-none absolute left-1/2 top-12 z-50 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#27232b]/95 px-3 py-1 text-[11.5px] font-semibold shadow ring-1 ring-[#3a3440]">{msg}</div>}
      <nav className="camp-nav grid grid-cols-5 border-t border-[#2a2530] bg-[#17141a] px-1">
        {TABS.map(([k, n]) => {
          const selected = mainTab(tab) === k;
          const count = k === 'run' ? 0 : queued.filter((notice) => notice.tab && mainTab(notice.tab) === k).length;
          return (
          <button key={k} aria-label={count ? `${n}, новых: ${count}` : n} aria-current={selected ? 'page' : undefined} onClick={() => openTab(k)}
            className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 ${selected ? 'text-[#f2b544]' : 'text-[#b5a79b]'}`}>
            <span className={`relative rounded-md p-0.5 ${selected ? 'bg-[#f2b544]/15' : 'opacity-70'}`}>{k === 'shop' ? <img src="./assets/ui/tab-shop.webp" width="24" height="24" className="rounded" alt="" /> : <Ico n={`tab-${k}`} s={24} />}{count > 0 && <span aria-hidden="true" className="absolute -right-2 -top-0.5 rounded-full bg-[#f2b544] px-1 text-[9px] font-bold leading-4 text-[#121014]">{count > 9 ? '9+' : count}</span>}</span>
            <span className="text-[11px] font-semibold leading-none">{n}</span>
          </button>
        ); })}
      </nav>
    </div>
    </TipCtx.Provider></NoticeContext.Provider>
  );
}

function RunTab({ p, onStart, act }: { p: Profile; onStart: Start; act: Act }) {
  const saved = p.run, area = biomeOf(p.horizon), zone = BIOMES[area];
  const laws = lawsOf(p.horizon);
  const route = routeUnlocked(p, p.route, p.horizon) ? p.route : 'standard';
  const selected = ROUTES[route];
  const bonus = ROUTE_BOSS_BONUS[route];
  const requirement = !routeUnlocked(p, 'heroic', p.horizon) ? `Героический: пройди этаж ${p.horizon} на обычном.`
    : !routeUnlocked(p, 'epic', p.horizon) ? `Эпический: пройди этаж ${p.horizon} на героическом.` : null;
  const selectFloor = (h: number) => act(() => {
    p.horizon = h;
    if (!routeUnlocked(p, p.route, h)) p.route = 'standard';
    return null;
  }, '');
  const startNew = () => {
    if (!saved) { onStart(false); return; }
    if (window.confirm('Начать новый поход? Текущий поход завершится, а добыча этого похода не будет начислена.')) {
      act(() => { p.run = null; onStart(false); return null; });
    }
  };
  return <>
    {saved && <section className="saved-expedition">
      <div><h2 className="font-display">Поход в процессе</h2><p>Этаж {saved.h} · {routeName(saved.route ?? 'standard')} · комната {saved.node}/9</p></div>
      <button className="btn-primary" onClick={() => onStart(false, true)}>Продолжить</button>
    </section>}
    <section className="expedition" aria-label="Новый поход">
      <LootSheet area={area} depth={p.horizon} route={route} />
      <div className="expedition-hero">
        <img src={`./assets/spr/${{ salt: 'bull', archive: 'mother', bronze: 'bell' }[area]}.png`} alt="" />
        <p>{zone.name}</p><h1 className="font-display">Этаж {p.horizon}</h1><small>9 комнат · {zone.boss}</small>
      </div>
      <div className="floor-stepper">
        <button aria-label="Предыдущий этаж" disabled={p.horizon <= 1} onClick={() => selectFloor(p.horizon - 1)}><ChevronLeft size={20} /></button>
        <FloorMap current={p.horizon} unlocked={p.maxHorizon} onSelect={selectFloor} />
        <button aria-label="Следующий этаж" disabled={p.horizon >= p.maxHorizon} onClick={() => selectFloor(p.horizon + 1)}><ChevronRight size={20} /></button>
      </div>
      <div className="expedition-route" data-notice-keys="atlas">
        <div className="expedition-caption"><h2>Сложность</h2></div>
        <div className="route-options" role="group" aria-label="Сложность похода">
          {(Object.keys(ROUTES) as Route[]).map((id, index) => {
            const locked = !routeUnlocked(p, id, p.horizon);
            const cleared = p.routeClears[id].includes(p.horizon) || id === 'standard' && p.horizon < p.maxHorizon;
            return <button key={id} type="button" disabled={locked} aria-pressed={route === id}
              onClick={() => act(() => { p.route = id; return null; }, '')}>
              <span className="route-option-name">{locked ? <Lock size={12} aria-hidden="true" /> : <span className="route-rank" aria-hidden="true">{'▮'.repeat(index + 1)}</span>}{ROUTES[id].name}</span>
              <small>{locked ? 'Закрыт' : cleared ? '✓ Пройден' : id === 'standard' ? 'Базовая добыча' : 'Больше добычи'}</small>
            </button>;
          })}
        </div>
        <div className="route-summary" aria-live="polite">
          <span><TriangleAlert size={13} aria-hidden="true" /><b>Риск</b>{selected.risk}</span>
          <strong><Gift size={13} aria-hidden="true" /><b>Награда</b>{route === 'standard' ? 'Базовая добыча' : `За босса: +${bonus.coins} монет`}</strong>
        </div>
        {requirement && <p className="mt-1 text-[11px] text-[#cbbdaf]">{requirement}</p>}
      </div>
      {laws.length > 0 && <div className="expedition-laws game-info-row"><span>{laws.map((id) => LAWS[id].name).join(' · ')}</span><GameTip label="Как действуют законы этажа">{laws.map((id) => <p key={id}><b>{LAWS[id].name}:</b> {LAWS[id].desc}</p>)}</GameTip></div>}
      <button className={saved ? 'btn-sec w-full' : 'btn-primary w-full'} onClick={startNew}>{saved ? 'Начать новый поход' : 'В бой'}</button>
    </section>
    {p.lastLesson && LESSONS[p.lastLesson] && <Card><div className="game-info-row text-xs text-[#e9beb1]"><b>Совет после боя</b><GameTip label="Совет после боя">{LESSONS[p.lastLesson]}</GameTip></div></Card>}
  </>;
}

function LootSheet({ area, depth, route }: { area: Biome; depth: number; route: Route }) {
  return <Dialog.Root>
    <Dialog.Trigger className="expedition-loot" aria-label="Добыча на этаже" title="Добыча"><Gift size={19} aria-hidden="true" /></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="inv-overlay" />
      <Dialog.Content className="inv-sheet gear-detail-sheet loot-sheet">
        <div className="inv-sheet-head"><Dialog.Title className="font-display">Добыча · этаж {depth} · {ROUTES[route].name}</Dialog.Title><Dialog.Close className="btn-sec" aria-label="Закрыть добычу">×</Dialog.Close></div>
        <Dialog.Description className="sr-only">Награды и шансы выпадения на выбранном этаже</Dialog.Description>
        <div className="inv-sheet-scroll"><DropTable b={area} depth={depth} route={route} /></div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

function FloorMap({ current, unlocked, onSelect }: { current: number; unlocked: number; onSelect: (floor: number) => void }) {
  const finalFloor = Math.min(MAX_OPEN_HORIZON, Math.ceil((unlocked + 1) / 4) * 4);
  const firstInChapter = Math.floor((current - 1) / 4) * 4 + 1;
  const chapterSize = Math.min(4, MAX_OPEN_HORIZON - firstInChapter + 1);
  const chapterOpen = Math.min(chapterSize, unlocked - firstInChapter + 1);
  const chapterName = BIOMES[biomeOf(current)].name.split(' · ')[1];
  return <Dialog.Root>
    <Dialog.Trigger className="floor-map-trigger" aria-label={`Карта этажей. Выбран этаж ${current}, открыто этажей: ${unlocked}`}>
      <Layers size={17} aria-hidden="true" /><span>Карта этажей</span><small>{current} / {unlocked}</small>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="inv-overlay" />
      <Dialog.Content className="inv-sheet floor-sheet" onOpenAutoFocus={(e) => {
        const selected = document.querySelector<HTMLButtonElement>('.floor-sheet [aria-current="true"]');
        if (selected) { e.preventDefault(); selected.focus(); }
      }}>
        <div className="inv-sheet-head"><Dialog.Title className="font-display">Карта этажей</Dialog.Title><Dialog.Close className="btn-sec" aria-label="Закрыть карту">×</Dialog.Close></div>
        <Dialog.Description className="floor-map-hint">Победи босса последнего открытого этажа, чтобы пройти глубже.</Dialog.Description>
        <div className="floor-chapter-progress"><div><b>{isAtlas(current) ? 'Атлас' : 'Текущая глава'} · {chapterName}</b><span>Открыто {chapterOpen}/{chapterSize}</span></div>
          <progress aria-label="Открыто этажей в текущей главе" value={chapterOpen} max={chapterSize} />
        </div>
        <div className="inv-sheet-scroll">
          {Array.from({ length: Math.ceil(finalFloor / 4) }, (_, index) => {
            const first = index * 4 + 1;
            const zone = BIOMES[biomeOf(first)];
            return <section key={first} className="floor-map-group" data-current={first === firstInChapter}>
              <h3>{isAtlas(first) ? `Атлас · ${zone.name.split(' · ')[1]}` : zone.name}<small>{first}–{Math.min(first + 3, finalFloor)}</small></h3>
              <div className="floor-map-grid">
                {Array.from({ length: Math.min(4, finalFloor - first + 1) }, (_, i) => first + i).map((floor) => floor > unlocked
                  ? <button key={floor} type="button" disabled aria-label={`Этаж ${floor} закрыт`}><Lock size={13} aria-hidden="true" />{floor}</button>
                  : <Dialog.Close key={floor} aria-current={floor === current ? 'true' : undefined} aria-label={`Выбрать этаж ${floor}`} onClick={() => onSelect(floor)}>{floor}</Dialog.Close>)}
              </div>
            </section>;
          })}
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

function GearMastery({ p, item, act }: { p: Profile; item: Item; act?: Act }) {
  const { xp, level } = gearProgress(p, item.base);
  const next = GEAR_UPGRADES[level];
  const previous = GEAR_UPGRADES[level - 1]?.xp ?? 0;
  const stat = { weapon: 'Атака', bracelet: 'Атака', armor: 'Защита', ring: 'Здоровье', amulet: 'Здоровье' }[baseOf(item.base).slot];
  return <section className="gear-mastery" aria-label="Улучшение вида экипировки">
    <div className="gear-mastery-heading"><strong>Улучшение вида</strong><b>◆ {level} / {GEAR_UPGRADES.length}</b></div>
    {next ? <>
      <div className="gear-mastery-heading"><span>Опыт экипировки</span><span>{xp} / {next.xp}</span></div>
      <progress max={next.xp - previous} value={Math.min(xp, next.xp) - previous} aria-label="Опыт до следующего улучшения" />
    </> : <p>Достигнут максимальный уровень.</p>}
    <p>Опыт за победы на этажах общий для всех копий этого вида, независимо от редкости.</p>
    <p>{stat}: <strong>+{level}%</strong>{next && <> → <strong>+{level + 1}%</strong></>}</p>
    {next && act && <>
      <button className="btn-primary mt-2 min-h-11 w-full" disabled={xp < next.xp || p.coins < next.coins} onClick={() => act(() => upgradeGear(p, item.base), 'Вид экипировки улучшен')}>Улучшить · <Cost c={[["coin", next.coins]]} /></button>
      <p role="status">{xp < next.xp ? `Не хватает опыта: ${next.xp - xp}` : p.coins < next.coins ? `Не хватает монет: ${next.coins - p.coins}` : 'Опыт не расходуется при улучшении.'}</p>
    </>}
  </section>;
}

function GearXpMark({ p, item }: { p: Profile; item: Item }) {
  const { xp, level } = gearProgress(p, item.base);
  if (!xp && !level) return null;
  const next = GEAR_UPGRADES[level]?.xp;
  const previous = GEAR_UPGRADES[level - 1]?.xp ?? 0;
  return <span className="gear-xp-mark" aria-hidden="true"><b>◆{level}</b><i style={{ width: `${next ? Math.min(100, 100 * (xp - previous) / (next - previous)) : 100}%` }} /></span>;
}

function ItemDetails({ it, p }: { it: Item; p: Profile }) {
  const b = baseOf(it.base);
  const weapon = weaponOf(it.base); const [, setTick] = useState(0);
  const name = itemName(it);
  const icon = <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md border-2 bg-[#27232b]" style={{ borderColor: Q_COLORS[it.q] }}><ItemImg base={it.base} s={44} /></div>;
  const meta = <>{SLOT_NAMES[b.slot]}{gearProgress(p, it.base).level ? ` · улучшение ${gearProgress(p, it.base).level}/${GEAR_UPGRADES.length}` : ''}{isEquipped(p, it.id) ? ' · надето' : ''}</>;
  const properties = <>
    <p className="text-[#a59d92]">{b.desc}</p>
    {weapon && <>
      <p className="mt-1 text-[11px] text-[#cbbdaf]">Урон ×{weapon.atk.toLocaleString('ru-RU')} · темп ×{weapon.rate.toLocaleString('ru-RU')}</p>
      {weaponEffects(it.base as WeaponId, it.q).length > 0 && <details className="mt-1 text-xs text-[#dcc8b3]" open>
        <summary className="cursor-pointer text-[#f2ce93]">Эффекты редкости</summary>
        {weaponEffects(it.base as WeaponId, it.q).map(([rank, text], index) => <p className="mt-1" key={index}><b>{Q_NAMES[WEAPON_TIERS[rank]]}:</b> {text}</p>)}
      </details>}
    </>}
    {it.props.map((k) => <div key={k}>• {PROPS[k]}</div>)}
    {it.cond && <div className="text-[#cf9ce9]">• «{EPICS[it.epic ?? 'pierce'][0]}»: {EPICS[it.epic ?? 'pierce'][1]}</div>}
    {it.named && NAMED_FX[it.named] && (it.alt ? NAMED_FX[it.named] : NAMED_FX[it.named].slice(0, 1)).map(([, n, d], i) => (
      <div key={n} className={`${!it.alt || (it.ins ?? 0) === i ? 'text-[#f2b544]' : 'text-[#bcb0a7]'}`}>• «{n}»: {d}</div>))}
    {it.alt && it.named && NAMED_FX[it.named] && <div className="mt-1 flex flex-wrap gap-1">{NAMED_FX[it.named].map(([, n], i) => (
      <button key={n} aria-pressed={(it.ins ?? 0) === i} onClick={() => { setInscription(p, it.id, i); saveProfile(p); setTick((x) => x + 1); }}
        className={`rounded px-1.5 py-0.5 text-[10.5px] ${(it.ins ?? 0) === i ? 'bg-[#e07a5f] text-[#121014]' : 'bg-[#27232b] text-[#a59d92]'}`}>{n}</button>))}</div>}
  </>;
  return <div className="flex gap-2.5">
    {icon}
    <div className="min-w-0 flex-1 text-[12px]">
      <div className="font-semibold" style={{ color: Q_COLORS[it.q] }}>{name}</div>
      <div className="text-[10.5px] text-[#a59d92]">{meta} · {Q_NAMES[it.q]}</div>
      {properties}
    </div>
  </div>;
}

const rarityStatus = { open: 'Открыто', current: 'Текущая', next: 'Следующая', locked: 'Закрыто' } as const;
const rarityStyle = (q: number) => ({ '--gear-rarity': Q_COLORS[q] }) as React.CSSProperties;
const rarityFrame = (q: number) => q === 15 ? 'chaos' : q >= 11 ? 'titan' : q >= 8 ? 'mythic' : q === 7 ? 'ancient' : q === 6 ? 'perfect' : q === 4 || q === 5 ? 'legendary' : 'plain';
const rarityPlus = (q: number) => q === 9 || q === 10 ? q - 8 : q >= 12 && q <= 14 ? q - 11 : 0;
function RarityMarks({ q }: { q: number }) {
  const plus = rarityPlus(q);
  return plus ? <span className="rarity-pips" aria-hidden="true">{'◆'.repeat(plus)}</span> : null;
}
const gemStyle = (q: number) => ({ '--gear-gem': Q_COLORS[q] }) as React.CSSProperties;

function GearMarker({ kind = 'gem' }: { kind?: 'gem' | 'base' | 'lock' | 'action' }) {
  return <span className={`gear-detail-marker is-${kind}`} aria-hidden="true">
    {kind === 'base' && <Swords size={17} />}{kind === 'lock' && <Lock size={11} />}
  </span>;
}

function GearCardBody({ it, p, act }: { it: Item; p: Profile; act: Act }) {
  const b = baseOf(it.base);
  const weapon = weaponOf(it.base);
  const SlotIcon = { weapon: Swords, armor: Shield, bracelet: Zap, ring: Sparkles, amulet: RelicGem }[b.slot];
  const inscription = it.named ? NAMED_FX[it.named] : undefined;
  const next = nextItemQuality(it);
  const bonuses: { key: string; q: number; text: React.ReactNode }[] = [];
  if (b.armor) bonuses.push({ key: 'base-armor', q: 0, text: `Броня +${b.armor}` });
  if (b.hp) bonuses.push({ key: 'base-hp', q: 0, text: `Максимум здоровья +${b.hp}` });
  (b.effects ?? []).forEach((effect, i) => {
    if (weaponRank(effect[0]) <= weaponRank(it.q)) bonuses.push({ key: `catalog-${i}`, q: effect[0], text: gearEffectText(effect) });
  });
  for (const [i, trait] of (b.traits ?? []).entries()) if (it.q >= 3 || !trait.startsWith('С эпического:')) bonuses.push({ key: `trait-${i}`, q: trait.startsWith('С эпического:') ? 3 : 0, text: trait });
  it.props.forEach((k, i) => bonuses.push({ key: `prop-${i}`, q: i ? 2 : 1, text: PROPS[k] }));
  if (it.cond) { const [name, desc] = EPICS[it.epic ?? 'pierce']; bonuses.push({ key: 'epic', q: 3, text: <><strong>{name}:</strong> {desc}</> }); }
  (it.alt ? inscription : inscription?.slice(0, 1))?.forEach(([, name, desc], index) => {
    bonuses.push({ key: `ins-${index}`, q: 5, text: <><strong>{name}:</strong> {desc}
      {it.alt && <button type="button" className="gear-inscription" aria-pressed={(it.ins ?? 0) === index}
        onClick={() => act(() => setInscription(p, it.id, index), '')}>{(it.ins ?? 0) === index ? 'Активная надпись' : 'Выбрать надпись'}</button>}</> });
  });
  return <>
    <div className="gear-detail-hero">
      <div className="gear-detail-icon">
        <ItemImg base={it.base} s={62} />
        {[0, 1].map((wing) => <svg key={wing} className="gear-detail-wing" viewBox="0 0 28 22" aria-hidden="true"><path className="gear-rarity-fold" strokeWidth="1.5" d="M27 5Q18 7 3 2l6 7-6 1 9 5-3 2q8 5 18 2z"/><path fill="none" stroke="var(--gear-rarity)" d="m8 5 17 5m-14 3 14 3"/></svg>)}
        <span className="gear-detail-seal"><SlotIcon size={13} aria-hidden="true" /></span>
      </div>
      <div><p className="gear-detail-meta">{SLOT_NAMES[b.slot]}{isEquipped(p, it.id) && <small>Надето</small>}</p><p className="gear-detail-desc">{b.desc}</p></div>
    </div>
    <GearMastery p={p} item={it} />
    <section className="gear-detail-panel" aria-label="Свойства предмета и ступени редкости">
      <h3>Свойства предмета</h3>
      <ul>
        {weapon && <li className="gear-detail-row"><GearMarker kind="base" /><strong>Урон ×{weapon.atk.toLocaleString('ru-RU')} · темп ×{weapon.rate.toLocaleString('ru-RU')}</strong></li>}
        {bonuses.map(({ key, q, text }) => <li key={key} className="gear-detail-row" style={gemStyle(q)}><GearMarker /><div>{text}</div></li>)}
      </ul>
      <details className="gear-detail-extra"><summary>Ступени редкости</summary><ul>
        {itemRarityChecklist(it).map(({ q, effects, status }) => <li key={q} className="gear-detail-row" style={gemStyle(q)} data-status={status} aria-current={status === 'current' ? 'step' : undefined}>
          <GearMarker kind={status === 'locked' || status === 'next' ? 'lock' : 'gem'} />
          <div><div className="gear-rarity-label"><strong>{Q_NAMES[q]}</strong><small>{status === 'current' && next === undefined ? 'Максимум' : rarityStatus[status]}</small></div>
            <ul>{effects.map((text) => <li key={text}>{text}</li>)}</ul></div>
        </li>)}
      </ul></details>
    </section>
  </>;
}

function GearTab({ p, act, initialItem = null }: { p: Profile; act: Act; initialItem?: string | null }) {
  const [sel, setSel] = useState<string | null>(initialItem);
  const [filter, setFilter] = useState<'all' | Slot>('all');
  const [sort, setSort] = useState<'rarity' | 'recent'>('rarity');
  const [fusion, setFusion] = useState(false);
  const [outcome, setOutcome] = useState('');

  const st = heroStats(p);
  const unequipped = p.items.filter((i) => !isEquipped(p, i.id));
  const bag = unequipped.filter((i) => filter === 'all' || baseOf(i.base).slot === filter).reverse();
  if (sort === 'rarity') bag.sort(compareGearByRarity);
  const it = findItem(p, sel);
  const equipped = !!it && isEquipped(p, it.id);
  const [ringTarget, setRingTarget] = useState<'ring' | 'ring2' | null>(null);
  const target = it ? (baseOf(it.base).slot === 'ring' && !equipped ? ringTarget : null) ?? gearSlotFor(p, it) : null;
  const replacement = !!target && !!p.equip[target];
  const openItem = (id: string) => { setFusion(false); setRingTarget(null); setSel(id); };
  const closeItem = () => { setFusion(false); setSel(null); };

  const slots = (group: readonly EquipSlot[], label: string) => <div className="inv-slots" role="group" aria-label={label}>{group.map((slot) => {
    const item = findItem(p, p.equip[slot]);
    return <button key={slot} type="button" aria-label={`${SLOT_NAMES[slot]}: ${item ? itemName(item) : 'пусто, показать предметы'}`} aria-pressed={!item ? filter === slotKind(slot) : undefined} onClick={() => item ? openItem(item.id) : setFilter(slotKind(slot))} className={item ? 'inv-slot-equipped' : undefined} style={item ? rarityStyle(item.q) : undefined}>
      {item && <GearXpMark p={p} item={item} />}<span className={item ? '' : 'inv-slot-ghost'}><ItemImg s={32} base={item?.base ?? BASES.find((b) => b.slot === slotKind(slot))!.id} /></span>
      <b>{SLOT_NAMES[slot]}</b>
    </button>;
  })}</div>;

  return <section className="inv" aria-label="Снаряжение">
    <div className="inv-loadout">
      <div className="inv-title"><span>АКТИВНЫЙ ГЕРОЙ</span><h2 className="font-display">{HEROES[p.activeHero].name}</h2></div>
      <div className="inv-paperdoll">
        {slots(['weapon', 'armor', 'bracelet'], 'Оружие и доспехи')}
        <div className="inv-stage"><div className="inv-pedestal" /><img src={heroArt(p.activeHero)} alt="" /></div>
        {slots(['ring', 'ring2', 'amulet'], 'Украшения')}
      </div>
      <dl className="inv-stats">{([
        ['Атака', st.dmg.toFixed(0), Crosshair], ['Здоровье', st.maxHp, Heart],
        ['Защита', Number(st.armor.toFixed(1)), Shield], ['Крит', `${Number((st.crit * 100).toFixed(1))}%`, Sparkles],
        ['Точность', Math.round(st.accuracy * 100) + '%', Crosshair], ['Уворот', Number((st.dodge * 100).toFixed(1)) + '%', Wind],
        ['Сила крита', Math.round(st.critPower * 100) + '%', Zap], ['Темп', (1 / st.period).toFixed(2) + '/с', Clock3],
      ] as const).map(([name, value, Icon]) => <div key={name}><dt><Icon size={12} aria-hidden="true" />{name}</dt><dd>{value}</dd></div>)}</dl>
    </div>
    <div className="inv-bag">
      <header><h2 className="font-display">Сумка <span>{unequipped.length}</span></h2>
        <div className="inv-bag-tools"><FusionDialog p={p} bag={unequipped} act={act} /></div>
      </header>
      <div className="inv-category-strip" role="group" aria-label="Категория предметов">
        {(['all', ...SLOTS] as const).map((slot) => {
          const name = slot === 'all' ? 'Все предметы' : SLOT_NAMES[slot];
          return <button key={slot} title={name} aria-label={name} aria-pressed={filter === slot} onClick={() => setFilter(slot)}>
            {slot === 'all' ? <Grid2X2 size={18} aria-hidden="true" /> : <ItemImg s={23} base={BASES.find((b) => b.slot === slot)!.id} />}
          </button>;
        })}
      </div>
      <div className="inv-sort-row"><span>{filter === 'all' ? 'Все предметы' : SLOT_NAMES[filter]}</span><div role="group" aria-label="Сортировка предметов">
        <button aria-pressed={sort === 'rarity'} onClick={() => setSort('rarity')}><ArrowDownWideNarrow size={13} aria-hidden="true" />Редкость</button>
        <button aria-pressed={sort === 'recent'} onClick={() => setSort('recent')}><Clock3 size={13} aria-hidden="true" />Новые</button>
      </div></div>
      {outcome && <p className="inv-fusion-result" role="status">{outcome}</p>}
      {bag.length ? <div className="inv-grid">{bag.map((item) => <button key={item.id} type="button" className="inv-item rarity-cell" data-plus={rarityPlus(item.q) > 0} data-frame={rarityFrame(item.q)} style={rarityStyle(item.q)} aria-label={`${itemName(item)}, ${Q_NAMES[item.q]}`} onClick={() => openItem(item.id)}>
        <ItemImg base={item.base} s={39} /><GearXpMark p={p} item={item} />
      <RarityMarks q={item.q} /></button>)}</div> : <p className="inv-empty">{filter === 'all' ? 'Новые предметы появятся здесь после боя или получения трофея.' : 'В этой категории пока пусто.'}</p>}
    </div>
    <section className="inv-bag inv-materials" aria-labelledby="inventory-materials"><h2 id="inventory-materials" className="font-display">Материалы и расходники</h2>
      <div className="inv-grid">{([
        ['page', p.pages, 'Страницы'],
      ] as const).map(([key, count, label]) => {
        const [name, use, source] = RES_INFO[key];
        return <Popover.Root key={key}>
          <Popover.Trigger className="inv-item inv-material" aria-label={`${name}: ${count}, подробнее`}>
            <Ico n={key} s={29} /><em>{count}</em><span className="sr-only">{label}</span>
          </Popover.Trigger>
          <Popover.Portal><Popover.Content className="inv-resource-tip" side="top" sideOffset={8} collisionPadding={10} aria-label={name}>
            <h3>{name}</h3><p>{use}</p><p>Где взять: {source}</p><Popover.Arrow className="fill-[#31262b]" />
          </Popover.Content></Popover.Portal>
        </Popover.Root>;
      })}</div>
    </section>
    <Dialog.Root open={!!it} onOpenChange={(open) => { if (!open) closeItem(); }}>
      {it && <Dialog.Portal>
        <Dialog.Overlay className="inv-overlay" />
        <Dialog.Content className="inv-sheet gear-detail-sheet" style={rarityStyle(it.q)} onCloseAutoFocus={(e) => e.preventDefault()}>
          <header className="gear-detail-heading">
            <div className="gear-detail-ribbon">
              <svg viewBox="0 0 320 60" preserveAspectRatio="none" aria-hidden="true">
                <path d="M25 3H295l23 15-9 12 9 12-23 15H25L2 42l9-12L2 18z" className="gear-rarity-fold" strokeWidth="2" />
                <path d="M25 7H295l19 12m0 22-19 12H25L6 41m0-22L25 7" fill="none" stroke="var(--gear-rarity)" strokeWidth="2" />
                <ellipse cx="13" cy="30" rx="5" ry="8" className="gear-rarity-pin" strokeWidth="2" /><ellipse cx="307" cy="30" rx="5" ry="8" className="gear-rarity-pin" strokeWidth="2" />
              </svg>
              <Dialog.Title className="font-display">{itemName(it)}</Dialog.Title>
            </div>
            <p className="gear-detail-grade">{Q_NAMES[it.q]}</p>
            <Dialog.Close className="gear-detail-close" aria-label="Закрыть карточку"><X size={19} aria-hidden="true" /></Dialog.Close>
          </header>
          <Dialog.Description className="sr-only">Свойства, ступени редкости, сравнение и действия с предметом</Dialog.Description>
          <div className="inv-sheet-scroll" key={it.id}><GearCardBody it={it} p={p} act={act} /><Compare p={p} it={it} slot={target ?? undefined} parchment /></div>
          {fusion ? <FusionPanel p={p} item={it} onCancel={() => setFusion(false)} onConfirm={(ids) => act(() => {
            const result = fuseItem(p, it.id, ids);
            if ('error' in result) return result.error;
            setOutcome(`Объединено: ${itemName(result.item)} · ${Q_NAMES[result.item.q]}`);
            closeItem();
            return null;
          }, '')} /> : <div className="inv-actions">
            {!equipped && baseOf(it.base).slot === 'ring' && <div className="basis-full grid grid-cols-2 gap-2" role="group" aria-label="Выбор слота кольца">{(['ring', 'ring2'] as const).map((slot) => <button type="button" key={slot} aria-pressed={target === slot} className={target === slot ? 'btn-primary' : 'btn-sec'} onClick={() => setRingTarget(slot)}>{SLOT_NAMES[slot]}</button>)}</div>}
            <button className={equipped ? 'btn-sec' : 'btn-primary'} onClick={() => {
              act(() => toggleEquipment(p, it, target ?? undefined), equipped ? 'Предмет снят' : 'Предмет экипирован');
              closeItem();
            }}>{equipped ? 'Снять' : replacement ? 'Заменить' : 'Надеть'}</button>
            {!confirm && !equipped && nextItemQuality(it) !== undefined && <button type="button" className="btn-sec" onClick={() => setFusion(true)}>Объединить</button>}
          </div>}
        </Dialog.Content>
      </Dialog.Portal>}
    </Dialog.Root>
  </section>;
}

function FusionDialog({ p, bag, act }: { p: Profile; bag: Item[]; act: Act }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState('');
  const [confirmAll, setConfirmAll] = useState(false);
  const recipes = fusionRecipes(bag, p.specialStones);
  const materials = recipes.reduce((sum, recipe) => sum + recipe.copies, 0);
  const stoneCost = recipes.reduce((sum, recipe) => sum + recipe.stones, 0);
  const count = recipes.reduce((sum, recipe) => sum + recipe.count, 0);
  const recipe = recipes.find(({ key }) => key === selected);
  const sample = recipe?.item;

  return <Dialog.Root onOpenChange={() => { setSelected(null); setResult(''); setConfirmAll(false); }}>
    <Dialog.Trigger className="inv-fusion-trigger" data-ready={count > 0} aria-label={`Объединить: доступно ${count}`}>
      Объединить <span>{count}</span>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="inv-overlay" />
      <Dialog.Content className="inv-sheet gear-detail-sheet fusion-sheet" style={rarityStyle(sample?.q ?? 0)}>
        <header className="fusion-header"><Dialog.Title className="font-display">Объединение</Dialog.Title><Dialog.Close className="gear-detail-close" aria-label="Закрыть объединение"><X size={18} /></Dialog.Close></header>
        <Dialog.Description className="sr-only">Повышение редкости экипировки по рецептам.</Dialog.Description>
        <div className="inv-sheet-scroll">
          {result && <p className="inv-fusion-status" role="status">{result}</p>}
          {confirmAll && count > 0 ? <p className="inv-fusion-desc">Будет потрачено предметов: <b>{materials}</b>{stoneCost > 0 && <> · специальных камней: <b>{stoneCost}</b></>}. Основные предметы сохранят улучшения.</p> : recipe ? <>
            <h3 className="fusion-item-title">{itemName(recipe.item)}</h3>
            <FusionPanel p={p} item={recipe.item} onCancel={() => setSelected(null)} onConfirm={(ids) => act(() => {
              const fused = fuseItem(p, recipe.item.id, ids);
              if ('error' in fused) return fused.error;
              setResult(`Получено: ${itemName(fused.item)} · ${Q_NAMES[fused.item.q]}`);
              setSelected(null);
              return null;
            }, '')} />
          </> : recipes.length ? <ul className="fusion-grid" aria-label="Доступные объединения">{recipes.map(({ key, item, count: uses }) => (
            <li key={key}><button type="button" className="fusion-option" style={rarityStyle(item.q)} onClick={() => { setResult(''); setSelected(key); }}>
              <ItemImg base={item.base} s={32} />
              <span><strong>{itemName(item)}</strong><small><span style={{ color: Q_COLORS[item.q] }}>{Q_NAMES[item.q]}</span> → <span style={{ color: Q_COLORS[nextItemQuality(item) ?? item.q] }}>{Q_NAMES[nextItemQuality(item) ?? item.q]}</span></small></span>
              <span className="inv-fusion-uses" aria-label={`Доступно: ${uses}`}>×{uses}</span>
            </button></li>
          ))}</ul> : <p className="inv-empty">Пока нет готовых объединений. Открой карточку предмета, чтобы увидеть его рецепт.</p>}
        </div>
        {!recipe && count > 0 && <div className="inv-actions">
          {confirmAll && <button type="button" className="btn-sec" onClick={() => setConfirmAll(false)}>Отмена</button>}
          <button type="button" className="btn-primary" onClick={() => {
            if (!confirmAll) { setResult(''); setConfirmAll(true); return; }
            act(() => {
              const total = fuseAllItems(p);
              setResult(total ? `Объединено: ${total}` : 'Нет готовых объединений');
              setConfirmAll(false);
              return null;
            }, '');
          }}>{confirmAll ? `Подтвердить (${count})` : `Объединить всё (${count})`}</button>
        </div>}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

function FusionChanges({ p, item }: { p: Profile; item: Item }) {
  const preview = previewFusion(p, item);
  if (!preview) return null;
  const { before: a, after: b, effects, randomCount, pool } = preview;
  const rows = [
    ['Атака', a.dmg, b.dmg], ['Темп', 1 / a.period, 1 / b.period, '/с'],
    ['Здоровье', a.maxHp, b.maxHp], ['Защита', a.armor, b.armor],
    ['Шанс крита', a.crit * 100, b.crit * 100, '%'], ['Сила крита', a.critPower * 100, b.critPower * 100, '%'],
    ['Дальность', a.range, b.range], ['Скорость стрелы', a.arrowSpeed, b.arrowSpeed],
    ['Скорость движения', a.moveMul * 100, b.moveMul * 100, '%'],
    ['Точность', a.accuracy * 100, b.accuracy * 100, '%'], ['Уворот', a.dodge * 100, b.dodge * 100, '%'],
  ] as const;
  const format = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
  const changed = rows.filter(([, from, to]) => format(from) !== format(to));
  return <section className="fusion-changes" aria-label="Изменения после объединения">
    <h4>Что изменится</h4>
    {changed.length > 0 && <><p className="fusion-muted">Характеристики героя с этим предметом, без случайных бонусов</p>
      <dl>{changed.map(([name, from, to, unit = '']) => <div key={name}><dt>{name}</dt><dd>{format(from)}{unit} → <b data-decrease={to < from}>{format(to)}{unit}</b></dd></div>)}</dl></>}
    {effects.length > 0 && <ul>{effects.map((effect) => <li key={effect}>{effect}</li>)}</ul>}
    {randomCount > 0 && <details><summary>Случайные свойства: +{randomCount}</summary><ul>{pool.map((key) => <li key={key}>{PROPS[key]}</li>)}</ul></details>}
    {!changed.length && !effects.length && !randomCount && <p className="fusion-muted">Характеристики и эффекты не изменятся.</p>}
  </section>;
}

function FusionPanel({ p, item, onCancel, onConfirm }: { p: Profile; item: Item; onCancel: () => void; onConfirm: (ids: string[]) => void }) {
  const [materialId, setMaterialId] = useState('');
  const rule = fusionRule(item);
  if (!rule) return null;
  const copies = fusionCopies(p, item);
  const selected = (rule.count === 1 && copies.find((copy) => copy.id === materialId)) || copies[0];
  const materials = rule.count === 1 ? (selected ? [selected] : []) : copies.slice(0, rule.count);
  const hasStones = p.specialStones >= rule.stones;
  const materialLabel = `${Q_NAMES[rule.q]} · ${rule.same ? 'та же основа' : 'любая основа'}`;
  const tile = (q: number, copy: Item | undefined, label: string, size: number) => <span className="fusion-tile rarity-cell" data-frame={rarityFrame(q)} data-empty={!copy} style={rarityStyle(q)} aria-label={label} title={label}>
    {copy ? <ItemImg base={copy.base} s={size} /> : '+'}<RarityMarks q={q} />
  </span>;
  return <div className="inv-fusion">
    <div className="fusion-board" aria-label="Рецепт объединения">
      <div className="fusion-result" style={rarityStyle(rule.next)}>{tile(rule.next, item, Q_NAMES[rule.next], 42)}<strong>{Q_NAMES[rule.next]}</strong></div>
      <span className="fusion-arrow" aria-hidden="true">↑</span>
      <div className="fusion-inputs">
        {tile(item.q, item, `Основа: ${itemName(item)}`, 35)}
        {Array.from({ length: rule.count }, (_, i) => <Fragment key={i}>
          <span className="fusion-plus" aria-hidden="true">+</span>
          {tile(materials[i]?.q ?? rule.q, materials[i], materials[i] ? itemName(materials[i]) : materialLabel, 35)}
        </Fragment>)}
        {rule.stones > 0 && <><span className="fusion-plus" aria-hidden="true">+</span><span className="fusion-stones" title="Специальные камни"><RelicGem size={18} aria-hidden="true" />×{rule.stones}</span></>}
      </div>
      <p className="fusion-muted">Материал: {rule.count} × {materialLabel}</p>
      {rule.stones > 0 && <p className="fusion-muted">Специальные камни: {p.specialStones} / {rule.stones}{!hasStones && ' · добыча пока недоступна'}</p>}
      {rule.count === 1 && copies.length > 1 && <label className="fusion-material">Выбрать материал
        <select value={selected?.id ?? ''} onChange={(e) => setMaterialId(e.target.value)}>
          {copies.map((copy) => <option key={copy.id} value={copy.id}>{itemName(copy)} · {Q_NAMES[copy.q]}</option>)}
        </select>
      </label>}
    </div>
    <FusionChanges p={p} item={item} />
    <p className="fusion-caption">Материалы расходуются; улучшения основной вещи сохраняются.</p>
    <div className="inv-actions">
      <button type="button" className="btn-sec" onClick={onCancel}>Назад</button>
      <button type="button" className="btn-primary" disabled={materials.length !== rule.count || !hasStones} onClick={() => onConfirm(materials.map((copy) => copy.id))}>
        {!hasStones ? 'Не хватает камней' : materials.length < rule.count ? 'Не хватает материалов' : 'Подтвердить объединение'}
      </button>
    </div>
  </div>;
}

function ForgeTab({ p, act }: { p: Profile; act: Act }) {
  const [selected, setSelected] = useState('');
  const byBase = new Map<string, Item>();
  for (const copy of p.items) {
    const current = byBase.get(copy.base);
    if (!current || copy.q > current.q) byBase.set(copy.base, copy);
  }
  const gear = [...byBase.values()].sort(compareGearByRarity);
  const item = byBase.get(selected) ?? findItem(p, p.equip.weapon) ?? gear[0];
  return <section className="space-y-3" aria-label="Кузница">
    {item ? <>
      <label className="block text-sm">Вид экипировки
        <select className="btn-sec mt-1 block min-h-11 w-full" value={item.base} onChange={(event) => setSelected(event.target.value)}>
          {gear.map((choice) => <option key={choice.base} value={choice.base}>{baseOf(choice.base).name}</option>)}
        </select>
      </label>
      <GearMastery p={p} item={item} act={act} />
    </> : <p>Нет экипировки для улучшения.</p>}
  </section>;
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
      </header>
      <div className="skill-tiles" role="group" aria-label="Выбор навыка для просмотра">{SCHOOL_IDS.map((k, icon) => (
        <button key={k} type="button" className="skill-tile" aria-pressed={s === k} onClick={() => setS(k)}>
          <AbilityIcon icon={icon} />
          <strong>{SCHOOLS[k].name}<NoticeMark match={`book:${k}`} compact /></strong>
          <span className="skill-tile-status" data-active={p.school === k && p.books[k].rank > 0}>{p.books[k].rank ? `Ранг ${p.books[k].rank}/5${p.school === k ? ' · ✓' : ''}` : 'Не изучен'}</span>
        </button>
      ))}</div>
      <div className="px-2 pb-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <h2 className="font-display text-[15px] text-[#f2ce93]">{S.name} <NoticeMark match={`book:${s}`} /></h2>
          <span className="text-xs text-[#cbbdaf]">{SCHOOL_ROLE[s]}</span>
        </div>
        <p className="mt-1 text-[13px] leading-snug text-[#ece6da]">{S.desc(schoolPower(p, s))}</p>
        <p className="mt-1 text-xs text-[#cbbdaf]">Один активный навык на поход.</p>
        <div className="my-1.5 flex gap-1" aria-hidden="true">{[1, 2, 3, 4, 5].map((r) => <span key={r} className={`h-1.5 flex-1 rounded ${r <= bk.rank ? 'bg-[#f2b544]' : 'bg-[#453840]'}`} />)}</div>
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

function TrainingPanel({ p, act }: { p: Profile; act: Act }) {
  const [result, setResult] = useState<Talent | null>(null);
  const pool = talentPool(p);
  const totalWeight = pool.reduce((sum, entry) => sum + entry.weight, 0);
  const price = talentPrice(p);
  const canBuy = pool.length > 0 && p.coins >= price;
  const format = (value: number) => value.toLocaleString('ru-RU');
  const nextFloor = Math.min(...TALENT_IDS.filter((key) => p.attr[key] < TALENTS[key].max).map((key) => talentFloor(key, p.attr[key])));
  return <>
      <div className="inv-sheet-scroll">
        <div className="talent-intro"><p>Случайный талант · бонус для всех героев</p><b><Ico n="coin" />{format(p.coins)}</b></div>
        <ul className="talent-grid" aria-label="Таланты и шансы улучшения">{TALENT_IDS.map((key, i) => {
          const info = TALENTS[key], rank = p.attr[key];
          const floor = talentFloor(key, rank);
          const maxed = rank >= info.max;
          const weight = pool.find((entry) => entry.id === key)?.weight;
          return <li key={key}><Popover.Root>
            <Popover.Trigger type="button" className="talent-card" data-rarity={info.rarity} data-result={result === key} aria-label={`${info.name}, уровень ${rank} из ${info.max}, подробнее`}>
              <span className="talent-level">{maxed ? 'МАКС.' : `${rank} / ${info.max}`}</span>
              {i < 6 ? <span aria-hidden="true" className="talent-art" style={{ backgroundPosition: `${(i % 3) * 50}% ${Math.floor(i / 3) * 100}%` }} /> : <span className="grid h-12 w-12 place-items-center rounded-md bg-[#21182c] text-[#ffcf89]" aria-hidden="true">{key === 'accuracy' ? <Crosshair /> : key === 'dodge' ? <Wind /> : <Zap />}</span>}
              <b>{info.name}</b>
              <small>{TALENT_RARITIES[info.rarity].label}</small>
              <small>{maxed ? 'Улучшен полностью' : weight ? `${(100 * weight / totalWeight).toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%` : `С этажа ${floor}`}</small>
            </Popover.Trigger>
            <Popover.Portal><Popover.Content className="talent-tip" aria-label={info.name} side="top" sideOffset={7} collisionPadding={10} onOpenAutoFocus={(event) => event.preventDefault()}>
              <div><strong>{info.name}</strong><span>Ур. {rank} / {info.max}</span></div>
              <p>За уровень: {talentBonus(key, 1)}</p>
              <p>Сейчас: <b>{rank ? talentBonus(key, rank) : 'нет бонуса'}</b></p>
              {key === 'aim' && <p>Общий шанс крита не выше 30%.</p>}
              {!maxed && !weight && <p>Следующее улучшение с этажа {floor}.</p>}
              <Popover.Arrow className="talent-tip-arrow" />
            </Popover.Content></Popover.Portal>
          </Popover.Root></li>;
        })}</ul>
      </div>
      <div className="talent-purchase">
        <div role="status">{result ? <><b>{TALENTS[result].name} · ур. {p.attr[result]}</b><p>{talentBonus(result, p.attr[result])}</p></> : <p>Редкие таланты выпадают реже</p>}</div>
        <button type="button" className="btn-primary w-full" disabled={!canBuy} onClick={() => act(() => {
          const draw = trainTalent(p);
          if ('error' in draw) return draw.error;
          setResult(draw.id);
          return null;
        }, '')}>
          {!pool.length ? (Number.isFinite(nextFloor) ? `Следующее улучшение с этажа ${nextFloor}` : 'Все таланты улучшены') : <>{canBuy ? 'Улучшить' : 'Не хватает монет'} · <Ico n="coin" /> {format(price)}</>}
        </button>
      </div>
  </>;
}

function HeroTab({ p, act, onShop }: { p: Profile; act: Act; onShop: () => void }) {
  return <><HeroRoster p={p} act={act} onShop={onShop} /><EngravingCard p={p} act={act} /></>;
}

function SettingsPanel({ p, act }: { p: Profile; act: Act }) {
  const [text, setText] = useState('');
  return (<>
    <Card>
      <Title>Настройки</Title>
      {([['shake', 'Тряска'], ['sound', 'Звук'], ['chestAnimation', 'Анимация сундука']] as const).map(([k, n]) => (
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
        <button className="btn-sec !min-h-[38px] text-[12px]" onClick={() => act(() => { const n = importProfile(text); if (!n) return 'Ошибочный импорт: профиль не изменён'; replaceProfile(p, n); return null; }, 'Импортировано')}>Импорт</button>
      </div>
      <label className="btn-sec mt-1.5 flex !min-h-[38px] w-full cursor-pointer items-center justify-center text-[12px]">Импорт из файла
        <input type="file" accept=".json,application/json,text/plain" className="hidden" onChange={(e) => {
          const f = e.target.files?.[0]; if (!f) return;
          void f.text().then((t) => act(() => { const n = importProfile(t); if (!n) return 'Ошибочный импорт: профиль не изменён'; replaceProfile(p, n); return null; }, 'Импортировано'));
        }} /></label>
      <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Сохранение для импорта" className="mt-1 min-h-11 w-full rounded-md bg-[#27232b] px-1.5 py-1 text-base leading-tight" />
      <button className="mt-1 w-full py-1.5 text-[11.5px] text-[#d9543f]" onClick={() => { if (confirm('Начать заново? Прогресс будет удалён.')) act(() => { replaceProfile(p, newProfile()); setText(''); return null; }, 'Новый стрелок'); }}>Начать заново</button>
    </Card>
  </>);
}

function BestiaryTab({ p, onStart }: { p: Profile; onStart: Start }) {
  const [open, setOpen] = useState<string | null>(null);
  const bosses = [
    { k: 'bull', hp: 960, seen: p.flags.seenBull, h: 1, text: [LESSONS.bullCharge, LESSONS.bullStomp] },
    { k: 'mother', hp: 880, seen: !!p.flags.seenMother, h: 5, text: [LESSONS.motherFan, LESSONS.motherRoot] },
    { k: 'bell', hp: 1040, seen: !!p.flags.seenBell, h: 9, text: [LESSONS.bellToll, LESSONS.bellHammer] },
  ];
  const list: [string, number][] = [['salt', 60], ['moth', 45], ['watcher', 90], ['root', 75], ['binder', 60], ['copper', 80]];
  const tip = open && (bosses.find((b) => b.k === open)?.text ?? [LESSONS[open]]);
  return (<>
    <div className="grid grid-cols-3 gap-1.5">
      {bosses.map((b) => (
        <Card key={b.k} className={`!p-1.5 text-center ${open === b.k ? 'ring-1 ring-[#f2b544]' : ''}`}>
          <button className="w-full" onClick={() => setOpen(open === b.k ? null : b.k)}>
            <img src={`./assets/spr/${b.k}.png`} alt={ENAMES[b.k as keyof typeof ENAMES]} className={`mx-auto h-14 w-14 [image-rendering:pixelated] ${b.seen ? '' : 'brightness-0 opacity-50'}`} />
            <div className="truncate text-[11px] font-semibold">{b.seen ? ENAMES[b.k as keyof typeof ENAMES] : '???'}</div>
            <div className="text-[10.5px] text-[#d9543f]">♥ {b.hp}</div>
          </button>
          <div><NoticeMark match={`training:${biomeOf(b.h)}`} /></div>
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

function DropTable({ b, depth, route }: { b: Biome; depth: number; route: Route }) {
  const { enemy, elite, boss, junction } = floorLoot(depth, route);
  const pct = (x: number) => `${Number((x * 100).toFixed(1))}%`;
  const amount = (x: number) => Number.isInteger(x) ? String(x) : `${Math.floor(x)}–${Math.ceil(x)}`;
  const rows = [
    { name: 'Враг', art: 'salt', entries: [['coin', amount(enemy.coins), `До ${pct(enemy.coinChance)} за врага`], ['tab-gear', `≤${pct(enemy.gearChance)}`]], quality: 'enemy' },
    { name: 'Элита', art: { salt: 'watcher', archive: 'root', bronze: 'copper' }[b], entries: [['coin', amount(elite.coins), `${pct(elite.coinChance)} за врага`], ['page', pct(elite.pageChance)], ['tab-gear', pct(elite.gearChance)]], quality: 'elite' },
    { name: 'Развилка', art: '', entries: [['coin', amount(junction.coins)], ['tab-gear', pct(junction.gearChance), `${pct(junction.gearChance - junction.epicChance)} редкая · ${pct(junction.epicChance)} эпическая`]] },
    { name: 'Босс', art: { salt: 'bull', archive: 'mother', bronze: 'bell' }[b], entries: [['coin', amount(boss.coins)], ['page', amount(boss.pages)], ['tab-gear', boss.extraGearChance > 0 ? '1–2' : '1', `Дополнительная вещь: ${pct(boss.extraGearChance)}`], ['tab-school', pct(boss.bookChance)]], quality: 'boss' },
  ] as const;
  return <div className="floor-loot">
    {rows.map((row) => <section className="floor-loot-row" key={row.name}>
      <div className="floor-loot-source">{row.art ? <img src={`./assets/spr/${row.art}.png`} alt="" /> : <Swords size={22} aria-hidden="true" />}<strong>{row.name}</strong></div>
      <div className="floor-loot-items">{row.entries.map(([icon, value, ...note]: readonly [string, string, ...string[]]) => {
        const name = RES_INFO[icon]?.[0] ?? (icon === 'tab-school' ? 'Книга навыка' : 'Экипировка');
        return <Popover.Root key={`${icon}-${value}`}><Popover.Trigger className="floor-loot-chip" aria-label={`${name}: ${value}`}><Ico n={icon} s={17} />{value}</Popover.Trigger>
          <Popover.Portal><Popover.Content className="inv-resource-tip" sideOffset={5} collisionPadding={10}><strong>{name} · {value}</strong>{note[0] && <p>{note[0]}</p>}</Popover.Content></Popover.Portal>
        </Popover.Root>;
      })}{'quality' in row && <Popover.Root><Popover.Trigger className="floor-loot-chip floor-loot-info" aria-label={`Шансы редкости: ${row.name}`}>ⓘ</Popover.Trigger>
        <Popover.Portal><Popover.Content className="inv-resource-tip" sideOffset={5} collisionPadding={10}><strong>Редкость выпавшей вещи</strong>{gearQualityWeights(row.quality, depth).map((x, q) => x > 0 && <p key={q} style={{ color: Q_COLORS[q] }}>{Q_NAMES[q]} · {pct(x / 100)}</p>)}</Popover.Content></Popover.Portal>
      </Popover.Root>}</div>
    </section>)}
    <p className="floor-loot-note">Награды начисляются после победы над боссом.</p>
  </div>;
}

function statsOf(p: Profile, slot: EquipSlot, id: string | null) {
  const q = { ...p, equip: { ...p.equip, [slot]: id } } as Profile; return heroStats(q);
}
function Compare({ p, it, slot = gearSlotFor(p, it), parchment = false }: { p: Profile; it: Item; slot?: EquipSlot; parchment?: boolean }) {
  const cur = p.equip[slot];
  if (cur === it.id) return null;
  const a = statsOf(p, slot, cur), b = statsOf(p, slot, it.id);
  const rows: [string, number, number, number][] = [
    ['ATK', a.dmg, b.dmg, 0], ['ATK SPD', 1 / a.period, 1 / b.period, 2], ['DPS', a.dmg / a.period, b.dmg / b.period, 1],
    ['HP', a.maxHp, b.maxHp, 0], ['DEF', a.armor, b.armor, 0], ['CRIT %', a.crit * 100, b.crit * 100, 1],
    ['Точность %', a.accuracy * 100, b.accuracy * 100, 0], ['Уворот %', a.dodge * 100, b.dodge * 100, 1],
    ['Сила крита %', a.critPower * 100, b.critPower * 100, 0],
    ['RANGE', a.range, b.range, 1], ['SPEED %', a.moveMul * 100, b.moveMul * 100, 0],
  ];
  for (const key of Object.keys(GEAR_LABEL) as GearBonus[]) {
    if (!['hp', 'attack', 'rate', 'crit', 'critPower', 'dodge', 'speed'].includes(key)) rows.push([`${GEAR_LABEL[key]} %`, (a.gear?.[key] ?? 0) * 100, (b.gear?.[key] ?? 0) * 100, 1]);
  }
  const diff = rows.filter(([, x, y]) => Math.abs(x - y) > 0.001);
  const curIt = findItem(p, cur);
  const label = <>Сравнение с надетым: {curIt ? itemName(curIt) : 'пусто'}</>;
  const values = (better: boolean) => better ? (parchment ? '#355e32' : '#6fbf73') : (parchment ? '#922f2e' : '#d9543f');
  const changes = <>
    {diff.length === 0 && <div>Числа не меняются.</div>}
    {diff.map(([n, x, y, d]) => <div key={n} className="flex justify-between gap-2"><span>{n}</span><span>{x.toFixed(d)} → <b style={{ color: values(y > x) }}>{y.toFixed(d)} ({y > x ? '+' : ''}{(y - x).toFixed(d)})</b></span></div>)}
  </>;
  return parchment ? <details className="gear-detail-extra"><summary>{label}</summary><div className="gear-compare">{changes}</div></details>
    : <div className="mt-2 rounded-md bg-[#121014] p-1.5 text-[11.5px]"><div className="mb-0.5 text-[#a59d92]">{label}</div>{changes}</div>;
}

/** Живое превью скина: стрела летит по кругу, оставляя след, и «убивает» манекен. */
function SkinPreview({ s }: { s: Skin }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!; const g = cv.getContext('2d')!;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { g.clearRect(0, 0, 300, 90); drawArrow(g, 150, 45, 0, s); return; }
    let raf = 0; let t = 0; let last = performance.now();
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
  const [sel, setSel] = useState(p.trail); const [confirming, confirm] = useState(false); const s = skinOf(sel); const own = skinOwned(p, s.id); const featOk = skinFeatOk(p, s);
  const [rn, rc] = RAR[s.rar];
  const affordable = p.coins >= s.price.coins;
  const cost = `${s.price.coins} монет`;
  return <section className="market-skins" style={{ borderColor: rc }}>
    <div className="market-intro-skin"><div><p className="market-kicker">КОЛЛЕКЦИЯ СТРЕЛ</p><h2 className="font-display" style={{ color: rc }}>{s.name}</h2></div><span>Коллекция · +{collectionHp(p)} здоровья</span></div>
    <div className="market-preview" style={{ borderColor: rc }}><SkinPreview s={s} /></div>
    <div className="market-skin-list" role="group" aria-label="Выбрать облик">{SKINS.map((k) => <button key={k.id} aria-pressed={sel === k.id} onClick={() => { setSel(k.id); confirm(false); }} style={{ borderBottomColor: RAR[k.rar][1] }}>
      <span aria-hidden="true" style={{ color: k.c }}>➶</span><b>{k.name}</b>{p.trail === k.id && <small>Надет</small>}<NoticeMark match={`skin:${k.id}`} compact />
    </button>)}</div>
    <div className="market-skin-info"><b style={{ color: rc }}>{rn}{s.rar && !own ? ` · +${s.rar * 2} здоровья в коллекцию` : ''}</b><p>{s.fx}</p>
      {!own && !featOk && s.feat && <p>{s.feat.goal}: {s.feat.cur(p)} / {s.feat.need}</p>}
    </div>
    {p.trail === s.id ? <p className="market-note text-[#a3d9a3]">✓ Облик используется</p> : own ? <button className="btn-primary w-full" onClick={() => act(() => buyTrail(p, s.id), 'Облик надет')}>Надеть</button> : confirming && featOk ? <div className="grid grid-cols-2 gap-2"><button className="btn-sec" onClick={() => confirm(false)}>Отмена</button><button className="btn-primary" disabled={!affordable} onClick={() => { confirm(false); act(() => buyTrail(p, s.id), 'Облик куплен и надет'); }}>Подтвердить</button></div> : <button className="btn-primary w-full" disabled={!featOk || !affordable} onClick={() => confirm(true)}>Купить · {cost}</button>}
    {!own && featOk && !affordable && <p className="market-note">Не хватает ресурсов для покупки</p>}
  </section>;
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
