import { braceletUpgrades } from './weapons';
import JournalPanel from './JournalPanel';
import {write} from './history';
import {snapshot} from './ledger';
import { More, Effect } from './QuickInfo';
import { DivineForge, EquipmentShop, GearArt } from './EquipmentShop';
import { ASCENDED_BY_ID, SIGNATURES } from './ascended';
import { GEAR_LABEL, gearEffectText, type GearBonus } from './gear-catalog';
import { weaponOf, weaponEffects, weaponRank, WEAPON_TIERS, type WeaponId } from './weapons';
import { itemQualityRank, itemRarityChecklist, nextItemQuality } from './model';
import { routeName } from './difficulty';
import { GameTip } from './GameTip';
import RelicVault from './RelicVault';
import { Gem as RelicGem } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { KeeperChest } from './KeeperChest';
import { claimKeeperItem } from './model';
import { RelicShop } from './RelicShop';
import { HeroShop } from './HeroShop';
import HeroRoster from './HeroRoster';
import { gearScore } from './gear-score';
import { PowerBadge, PowerChange } from './PowerBadge';
import { scoreWithItem } from './score-details';
import { NoticeContext, NoticeMark } from './NoticeMark';
import { availableUpgradeCounts, collectNotices, milestones } from './notices';
import { HEROES, heroArt, heroBattleSprite } from './heroes';
import * as Dialog from '@radix-ui/react-dialog';
import './inventory.css';
import './gear-detail.css';
import './camp-layout.css';
import './talents.css';
import { ArrowDownWideNarrow, ChevronLeft, ChevronRight, Clock3, Wind, Zap, Crosshair, Gift, Grid2X2, Heart, Layers, Lock, Shield, Sparkles, Swords, TriangleAlert, X } from 'lucide-react';
import { Fragment, useState } from 'react';
import {
  ROUTES, routeUnlocked, ROUTE_REWARDS, type Biome, type Route,  BASES, DROP_BASES, SLOTS, gearSlotFor, toggleEquipment, slotKind, type EquipSlot, SLOT_NAMES, PROPS, Q_COLORS, Q_NAMES, baseOf, itemName, isEquipped, findItem, heroStats,
  setInscription, NAMED_FX, lawsOf, LAWS, isAtlas, floorLoot, gearQualityWeights, gearProgress, equippedGearItems, GEAR_UPGRADES, upgradeGear, fuseItem, previewFusion, fuseAllItems, fusionCopies, fusionRecipes, fusionRule, compareGearByRarity,
  TALENTS, TALENT_IDS, talentPrice, talentBonus, talentCount, talentLimit, trainingLevel, beaconMilestone, lightNeed, victoryLight, talentPool, trainTalent, type Talent,
  saveProfile, importProfile, newProfile, replaceProfile, biomeOf, BIOMES, MAX_OPEN_HORIZON, type Profile, type Item, type Err, type Slot,
} from './model';
import { ENAMES, LESSONS, ATTACK_NAMES } from './engine';
import { useEffect } from 'react';
import { subscribePwa, applyUpdate, type PwaState } from './pwa';
import { ENGRAVINGS, engravingsOpen, setEngraving } from './model';
import { buyTrail, collectionHp, SKINS, RAR, skinOf, skinOwned, skinFeatOk, type Skin } from './model';
import { drawArrow } from './engine';
import { useRef } from 'react';
import { createContext, useContext } from 'react';

import { relicBonuses, relicWeights, RELIC_RARITIES, BOSS_SHARDS, WHOLE_CHANCE, MOB_SHARDS_CHANCE, ELITE_SHARDS_CHANCE } from './relics';
import { relicDifficulty } from './difficulty';
import { REPEAT_EPIC_PERCENT, SALVAGE_PERCENT } from './model';

type Tab = 'run' | 'gear' | 'forge' | 'hero' | 'bestiary' | 'shop' | 'relic';
const TABS: [Tab, string][] = [['run', 'Бой'], ['gear', 'Инвентарь'], ['bestiary', 'Монстры'], ['shop', 'Магазин']];
const INVENTORY_TABS = [['gear', 'Снаряжение'], ['forge', 'Кузница'], ['hero', 'Герои'], ['relic', 'Реликвии']] as const;
const mainTab = (tab: Tab) => tab === 'forge' || tab === 'hero' || tab === 'relic' ? 'gear' : tab;
const RES_INFO: Record<string, [string, string, string]> = {
  coin: ['Монеты', 'Оплата талантов, улучшений и покупки.', 'монстр 2, элита 15, босс 70.'],
};
type Act = (fn: () => Err | string | null, ok?: string) => void;

const Ico = ({ n, s = 16, className = '' }: { n: string; s?: number; className?: string }) =>
  <img src={`./assets/ui/${n}.png`} width={s} height={s} alt="" className={`inline-block shrink-0 [image-rendering:pixelated] ${className}`} />;
const ItemImg = ({ base, s = 40 }: { base: string; s?: number }) => (
  <GearArt base={base} size={s} />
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
  <section className={`rounded-lg bg-[#191e24] p-2 leading-snug ${className}`}>{children}</section>;
const Title = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) =>
  <div className="mb-1.5 flex items-center justify-between"><h2 className="font-display text-[15px]">{children}</h2>{right && <span className="text-[11px] text-[#a0a5ab]">{right}</span>}</div>;

type Start = (training: boolean, resume?: boolean, horizon?: number) => void;
export default function Camp({ profile, onStart }: { profile: Profile; onStart: Start }) {
  const [pwa, setPwa] = useState<PwaState>({ offline: false, update: false });
  useEffect(() => subscribePwa(setPwa), []);
  useEffect(() => {
    const showRoster = () => {
      if (window.location.hash === '#heroes') setTab('hero');
    };
    window.addEventListener('hashchange', showRoster);
    return () => window.removeEventListener('hashchange', showRoster);
  }, []);
  const [shopPage, setShopPage] = useState<'chest' | 'equipment' | 'relics' | 'skins'>('equipment');
  const [rewardItem, setRewardItem] = useState<string | null>(null);
  const [gearPreview] = useState(() => window.location.hash === '#gear-card');
  const [tab, setTab] = useState<Tab>(() => {
    const hash = window.location.hash;
    if (hash === '#heroes' || (import.meta.env.DEV && !hash)) return 'hero';
    if (hash === '#equipment-shop') return 'shop';
    if (hash === '#relics') return 'relic';
    return gearPreview ? 'gear' : 'run';
  });
  const [avatarPage, setAvatarPage] = useState<'training' | 'settings' | 'notices' | null>(null);
  const [, force] = useState(0);
  const [msg, setMsg] = useState('');
  const [tip, setTip] = useState<string | null>(null);
  const [jump, setJump] = useState<{ key: string } | null>(null);
  const main = useRef<HTMLElement>(null);
  const openTab = (next: Tab) => {
    if (tab === 'gear' && next !== tab && p.items.some(item => item.isNew)) {
      for (const item of p.items) delete item.isNew;
      saveProfile(p);
    }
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
  const stats = heroStats(p);
  const score = gearScore(p, stats);
  const upgradeCounts = mainTab(tab) === 'gear' ? availableUpgradeCounts(p) : { hero: 0, relic: 0 };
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
  useEffect(()=>{snapshot(p)},[p]);
  const act: Act = (fn, ok = 'Готово') => {
    const before = milestones(p);
    const e = fn();
    if (typeof e !== 'string') collectNotices(p, before);
    saveProfile(p); force((x) => x + 1); setMsg(e ?? ok); clearTimeout((window as unknown as { _mt?: number })._mt); (window as unknown as { _mt?: number })._mt = window.setTimeout(() => setMsg(''), 1200);
  };
  return (
    <NoticeContext.Provider value={{ queued, dismiss }}><TipCtx.Provider value={setTip}>
    <div className="relative flex h-full flex-col bg-[#0e1319] text-[#e8edf3]">
      <header className="camp-header">
        <Dialog.Root open={avatarPage !== null} onOpenChange={(open) => setAvatarPage(open ? 'training' : null)}>
          <Dialog.Trigger className="camp-avatar" aria-label={queued.length ? `Меню аватара, новых событий: ${queued.length}` : 'Меню аватара'}>
            <img src={`./assets/spr/hero-${p.activeHero}.webp`} onError={event => { const img = event.currentTarget; if (!img.src.endsWith("/hero-atreus.webp")) img.src = "./assets/spr/hero-atreus.webp"; }} width="44" height="44" alt="" />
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
        <PowerBadge p={p} score={score} />
        <div className="flex items-center gap-0.5 text-[11.5px] font-semibold">
          {([['coin', p.coins]] as [string, number][]).map(([k, v]) => (
            <button key={k} aria-label={RES_INFO[k][0]} onClick={() => setTip(tip === k ? null : k)}
              className={`flex min-h-[36px] items-center gap-0.5 rounded px-1 ${tip === k ? 'bg-[#23282e]' : ''}`}><Ico n={k} s={14} />{v}</button>
          ))}
        </div>
      </header>
      {tip && (
        <div className="fixed inset-0 z-[60]" onClick={() => setTip(null)}>
          <div className="absolute right-2 top-12 w-[250px] rounded-lg border border-[#f2b544]/40 bg-[#191e24] p-2.5 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-1.5 font-semibold text-[#f2b544]"><Ico n={tip} s={18} />{RES_INFO[tip][0]}</div>
            <p className="mt-1 text-[12px] leading-snug text-[#e8edf3]">{RES_INFO[tip][1]}</p>
            <p className="mt-1 text-[11px] leading-snug text-[#a0a5ab]">Где взять: {RES_INFO[tip][2]}</p>
          </div>
        </div>
      )}
      {pwa.update && (
        <button onClick={applyUpdate} className="mx-2.5 mb-1.5 rounded-md bg-[#f2b544] px-3 py-2 text-[12.5px] font-semibold text-[#0e1319]">Обновить игру · Прогресс сохранится</button>
      )}
      <main data-section={tab} ref={main} className="camp-main flex-1 space-y-1.5 overflow-y-auto px-2 pb-2">
        {tab === 'run' && <RunTab p={p} onStart={onStart} act={act} />}
        {mainTab(tab) === 'gear' && <>
          <header className="inventory-heading"><h1 className="font-display">Инвентарь</h1><span>Личный арсенал</span></header>
          <div className="inventory-tabs" role="group" aria-label="Раздел инвентаря">
            {INVENTORY_TABS.map(([id, label]) => {
              const count = id === 'hero' || id === 'relic' ? upgradeCounts[id] : 0;
              return <button key={id} aria-pressed={tab === id} aria-label={count ? `${label}, можно улучшить или открыть: ${count}` : undefined} onClick={() => openTab(id)}>
                {id === 'relic' ? <RelicGem size={15} className="relic-nav-icon" aria-hidden="true" /> : <Ico n={`tab-${id}`} s={16} />}{label}
                {count > 0 ? <span className="inventory-tab-count" aria-hidden="true">{count}</span> : queued.some((notice) => notice.tab === id) && <i aria-label="Есть новые события" />}
              </button>;
            })}
          </div>
        </>}
        {tab === 'relic' && <RelicVault profile={p} act={act} />}
        {tab === 'gear' && <GearTab p={p} act={act} st={stats} score={score} initialItem={rewardItem ?? (gearPreview ? p.equip.weapon : null)} />}
        {tab === 'forge' && <ForgeTab p={p} act={act} />}
        {tab === 'hero' && <HeroTab p={p} act={act} onShop={() => { setShopPage('chest'); openTab('shop'); }} />}
        {tab === 'shop' && <>
          <header className="market-header"><h1 className="font-display">Магазин</h1><span><Ico n="coin" /> {p.coins.toLocaleString('ru-RU')}</span></header>
          <div className="market-switch relic-market-tabs" role="group" aria-label="Раздел магазина">
            <button aria-pressed={shopPage === 'equipment'} onClick={() => setShopPage('equipment')}>Экипировка</button>
            <button aria-pressed={shopPage === 'chest'} onClick={() => setShopPage('chest')}>Герои</button>
            <button aria-pressed={shopPage === 'relics'} onClick={() => setShopPage('relics')}>Реликвии</button>
            <button aria-pressed={shopPage === 'skins'} onClick={() => setShopPage('skins')}>Облики</button>
          </div>
          {shopPage === 'relics' ? <RelicShop p={p} act={act} onCollection={() => openTab('relic')} /> : shopPage === 'equipment' ? <EquipmentShop p={p} act={act} onBag={(id) => { setRewardItem(id); openTab('gear'); }} /> : shopPage === 'chest' ? <HeroShop p={p} act={act} onHeroes={() => { openTab('hero'); }} /> : <SkinShop p={p} act={act} />}
        </>}
        {tab === 'bestiary' && <BestiaryTab p={p} onStart={onStart} />}
      </main>
      {msg && <div className="pointer-events-none absolute left-1/2 top-12 z-50 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#23282e]/95 px-3 py-1 text-[11.5px] font-semibold shadow ring-1 ring-[#363b41]">{msg}</div>}
      <nav className="camp-nav grid grid-cols-4 border-t border-[#262b31] bg-[#13181e] px-1">
        {TABS.map(([k, n]) => {
          const selected = mainTab(tab) === k;
          const count = k === 'run' ? 0 : queued.filter((notice) => notice.tab && mainTab(notice.tab) === k).length;
          return (
          <button key={k} aria-label={count ? `${n}, новых: ${count}` : n} aria-current={selected ? 'page' : undefined} onClick={() => openTab(k)}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0 ${selected ? 'text-[#f2b544]' : 'text-[#acb1b7]'}`}>
            <span className={`relative rounded-md p-0.5 ${selected ? 'bg-[#f2b544]/15' : 'opacity-70'}`}><i aria-hidden="true" className={`nav-art nav-${k}`} />{count > 0 && <span aria-hidden="true" className="absolute -right-2 -top-0.5 rounded-full bg-[#f2b544] px-1 text-[9px] font-bold leading-4 text-[#0e1319]">{count > 9 ? '9+' : count}</span>}</span>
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
  const goal = beaconMilestone(p,p.horizon);
  const route = routeUnlocked(p, p.route, p.horizon) ? p.route : 'standard';
  const selected = ROUTES[route];
  const bonus = ROUTE_REWARDS[route];
  const requirement = !routeUnlocked(p, 'heroic', p.horizon) ? `Для героического: пройди обычный этаж ${p.horizon}.`
    : !routeUnlocked(p, 'epic', p.horizon) ? `Эпический: пройди этаж ${p.horizon} на героическом.` : null;
  const selectFloor = (h: number) => act(() => {
    p.horizon = h;
    if (!routeUnlocked(p, p.route, h)) p.route = 'standard';
    return null;
  }, '');
  const startNew = () => {
    if (!saved) { onStart(false); return; }
    if (window.confirm('Начать заново? Добыча текущего похода сгорит.')) {
      act(() => { if(p.run)write([p.run.h,p.run.route??'standard',p.run.journey,p.run.seed].join('-'),'exit',{reason:'restart'});p.run = null; onStart(false); return null; });
    }
  };
  return <>
    {!!p.keeperChest?.length && <KeeperChest items={p.keeperChest} choose={id=>act(()=>claimKeeperItem(p,id)?null:'Предмет недоступен','Предмет добавлен в сумку')}/>}
    {saved && <section className="saved-expedition">
      <div><h2 className="font-display">Поход в процессе</h2><p>Этаж {saved.h} · {routeName(saved.route ?? 'standard')} · {saved.openingOptions ? 'Выбор Славы' : `комната ${saved.node}/9`}</p></div>
      <button className="btn-primary" onClick={() => onStart(false, true)}>Продолжить</button>
    </section>}
    <section className="expedition" aria-label="Новый поход">
      <LootSheet profile={p} area={area} depth={p.horizon} route={route} />
      <div className="expedition-hero" data-area={area} data-route={route}>
        <img src={`./assets/spr/iso-enemy-${{ salt: 'bull', archive: 'mother', bronze: 'bell' }[area]}.webp`} alt="" />
        <p>{zone.name}</p><h1 className="font-display">Этаж {p.horizon}</h1><small>9 комнат · Босс: {zone.boss}</small>
      </div>
      <div className="floor-stepper">
        <button aria-label="Предыдущий этаж" disabled={p.horizon <= 1} onClick={() => selectFloor(p.horizon - 1)}><ChevronLeft size={20} /></button>
        <FloorMap current={p.horizon} unlocked={p.maxHorizon} onSelect={selectFloor} />
        <button aria-label="Следующий этаж" disabled={p.horizon >= p.maxHorizon} onClick={() => selectFloor(p.horizon + 1)}><ChevronRight size={20} /></button>
      </div>
      {p.maxHorizon > 10 && p.maxHorizon < 99 && <small className="beacon-progress">
        Маяк {p.maxHorizon+1} · {Math.floor(p.light ?? 0)}/{lightNeed(p.maxHorizon)} · {p.horizon < p.maxHorizon-8
          ? `Без света! Выбери этаж от ${p.maxHorizon-8}`
          : `+${victoryLight(p,p.horizon,route)} света${p.routeClears[route].includes(p.horizon) ? ' за победу' : ' за первую победу (×2)'}`}
        {goal && <span className="block">Сигнал {goal.steps}/3 · за 3 победы +{goal.reward} света</span>}
        {!p.routeClears.standard.includes(p.maxHorizon) && p.horizon !== p.maxHorizon && ` · Пройди ${p.maxHorizon} на обычном`}
      </small>}
      <div className="expedition-route" data-notice-keys="atlas">
        <div className="expedition-caption"><h2>Сложность</h2></div>
        <div className="route-options" role="group" aria-label="Сложность похода">
          {(Object.keys(ROUTES) as Route[]).map((id, index) => {
            const locked = !routeUnlocked(p, id, p.horizon);
            const cleared = p.routeClears[id].includes(p.horizon) || id === 'standard' && p.horizon < p.maxHorizon;
            return <button key={id} type="button" disabled={locked} aria-pressed={route === id}
              onClick={() => act(() => { p.route = id; return null; }, '')}>
              <span className="route-option-name">{locked ? <Lock size={12} aria-hidden="true" /> : <span className="route-rank" aria-hidden="true">{'▮'.repeat(index + 1)}</span>}{ROUTES[id].name}</span>
              <small>{locked ? 'Закрыт' : cleared ? '✓ Пройден' : id === 'standard' ? 'Старт' : 'Бонус'}</small>
            </button>;
          })}
        </div>
        <div className="route-summary" aria-live="polite">
          <span><TriangleAlert size={13} aria-hidden="true" /><b>Риск</b>{selected.risk}</span>
          <strong><Gift size={13} aria-hidden="true" /><b>Награда</b>{route === 'standard' ? 'Обычная' : `Монеты ×${String(bonus.coins).replace('.', ',')}`}</strong>
        </div>
        {requirement && <p className="mt-1 text-[13px] text-[#dae2ea]">{requirement}</p>}
      </div>
      {laws.length > 0 && <div className="expedition-laws game-info-row"><span>{laws.map((id) => LAWS[id].name).join(' · ')}</span><GameTip label="Как действуют законы этажа">{laws.map((id) => <p key={id}><b>{LAWS[id].name}:</b> {LAWS[id].desc}</p>)}</GameTip></div>}
      <button className={saved ? 'btn-sec w-full' : 'btn-primary w-full'} onClick={startNew}>{saved ? 'Начать новый поход' : 'В бой'}</button>
    </section>
    {p.lastLesson && LESSONS[p.lastLesson] && <Card><div className="game-info-row text-xs text-[#e9beb1]"><b>Как выжить</b><GameTip label="Совет после боя">{LESSONS[p.lastLesson]}</GameTip></div></Card>}
  </>;
}

function LootSheet({ profile, area, depth, route }: { profile: Profile; area: Biome; depth: number; route: Route }) {
  return <Dialog.Root>
    <Dialog.Trigger className="expedition-loot" aria-label="Добыча на этаже" title="Добыча"><Gift size={19} aria-hidden="true" /></Dialog.Trigger>
    <Dialog.Portal><Dialog.Overlay className="inv-overlay" />
      <Dialog.Content className="inv-sheet gear-detail-sheet loot-sheet">
        <div className="inv-sheet-head"><Dialog.Title className="font-display">Добыча · этаж {depth} · {ROUTES[route].name}</Dialog.Title><Dialog.Close className="btn-sec" aria-label="Закрыть добычу">×</Dialog.Close></div>
        <Dialog.Description className="sr-only">Награды и шансы выпадения на выбранном этаже</Dialog.Description>
        <div className="inv-sheet-scroll"><DropTable profile={profile} b={area} depth={depth} route={route} /></div>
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
        <Dialog.Description className="floor-map-hint">Победи босса на последнем открытом этаже.</Dialog.Description>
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
  const stat = { weapon: 'Атака', bracelet: 'Атака браслета', armor: 'Защита брони', ring: 'Здоровье', amulet: 'Здоровье' }[baseOf(item.base).slot];
  return <section className="gear-mastery" aria-label="Улучшение вида экипировки">
    <div className="gear-mastery-heading"><strong>Уровень</strong><b>◆ {level} / {GEAR_UPGRADES.length}</b></div>
    {next ? <>
      <div className="gear-mastery-heading"><span>Опыт</span><span>{xp} / {next.xp}</span></div>
      <progress max={next.xp - previous} value={Math.min(xp, next.xp) - previous} aria-label="Опыт до следующего улучшения" />
    </> : <p>Максимальный уровень</p>}

    <p>{stat}: <strong>+{level + (baseOf(item.base).slot==='bracelet'?3:0)}%</strong>{next && <> → <strong>+{level + (baseOf(item.base).slot==='bracelet'?4:1)}%</strong></>}</p>
    {baseOf(item.base).slot==='bracelet' && <p>База 3% + 1% за уровень. Арсенал усиливает всю прибавку.</p>}
    {['ring','amulet'].includes(baseOf(item.base).slot) && <p>Кольца и амулет: +1% HP за уровень до 100 суммарно, затем +0,5%.</p>}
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
  const icon = <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md border-2 bg-[#23282e]" style={{ borderColor: Q_COLORS[it.q] }}><ItemImg base={it.base} s={44} /></div>;
  const meta = <>{SLOT_NAMES[b.slot]}{gearProgress(p, it.base).level ? ` · улучшение ${gearProgress(p, it.base).level}/${GEAR_UPGRADES.length}` : ''}{isEquipped(p, it.id) ? ' · надето' : ''}</>;
  const properties = <>
    <p className="text-[#a0a5ab]">{b.desc}</p>
    {weapon && <>
      <p className="mt-1 text-[11px] text-[#c1c6cc]">Урон ×{weapon.atk.toLocaleString('ru-RU')} · темп ×{weapon.rate.toLocaleString('ru-RU')}</p>

    </>}
    <ActiveBonuses it={it} />
    {it.named && NAMED_FX[it.named] && (it.alt ? NAMED_FX[it.named] : NAMED_FX[it.named].slice(0, 1)).map(([, n, d], i) => (
      <div key={n} className={`${!it.alt || (it.ins ?? 0) === i ? 'text-[#f2b544]' : 'text-[#b5bac0]'}`}>• «{n}»: {d}</div>))}
    {it.alt && it.named && NAMED_FX[it.named] && <div className="mt-1 flex flex-wrap gap-1">{NAMED_FX[it.named].map(([, n], i) => (
      <button key={n} aria-pressed={(it.ins ?? 0) === i} onClick={() => { setInscription(p, it.id, i); saveProfile(p); setTick((x) => x + 1); }}
        className={`rounded px-1.5 py-0.5 text-[10.5px] ${(it.ins ?? 0) === i ? 'bg-[#e07a5f] text-[#0e1319]' : 'bg-[#23282e] text-[#a0a5ab]'}`}>{n}</button>))}</div>}
  </>;
  return <div className="flex gap-2.5">
    {icon}
    <div className="min-w-0 flex-1 text-[12px]">
      <div className="font-semibold" style={{ color: Q_COLORS[it.q] }}>{name}</div>
      <div className="text-[10.5px] text-[#a0a5ab]">{meta} · {Q_NAMES[it.q]}</div>
      {properties}
    </div>
  </div>;
}

const rarityStyle = (q: number) => ({ '--gear-rarity': Q_COLORS[q] }) as React.CSSProperties;
const rarityFrame = (q: number) => q === 15 ? 'chaos' : q >= 11 ? 'titan' : q >= 8 ? 'mythic' : q === 7 ? 'ancient' : q === 6 ? 'perfect' : q === 4 || q === 5 ? 'legendary' : 'plain';
const rarityPlus = (q: number) => q === 9 || q === 10 ? q - 8 : q >= 12 && q <= 14 ? q - 11 : 0;
function RarityMarks({ q }: { q: number }) {
  const plus = rarityPlus(q);
  return plus ? <span className="rarity-pips" aria-hidden="true">{'◆'.repeat(plus)}</span> : null;
}
const gemStyle = (q: number) => ({ '--gear-gem': Q_COLORS[q] }) as React.CSSProperties;

function ActiveBonuses({it}: {it: Item}) {
  const b = baseOf(it.base);
  const rows: {q:number; text:string}[] = [];
  const add = (q:number, text:string) => {
    if (!rows.some(row => row.q === q && row.text === text)) rows.push({q,text});
  };
  if (b.armor) add(0, 'Броня +' + b.armor);
  if (b.hp) add(0, 'Здоровье +' + b.hp);
  for (const effect of b.effects ?? []) if (weaponRank(effect[0]) <= weaponRank(it.q)) add(effect[0],gearEffectText(effect));
  for (const trait of b.traits ?? []) {
    const tier = trait.startsWith('С эпического:') ? 3 : 0;
    if (weaponRank(it.q) >= tier && trait !== b.desc) add(tier,trait.replace(/^С эпического: */,''));
  }
  if (it.base === 'invincible_bracelet') for (const [rank, text] of braceletUpgrades) {
    if (rank <= weaponRank(it.q)) add(WEAPON_TIERS[rank], text);
  }
  if (weaponOf(it.base)) for (const [rank,text] of weaponEffects(it.base as WeaponId,it.q)) {
    if(text !== b.desc) add(WEAPON_TIERS[rank],text);
  }
  it.props.forEach((k,i)=>add(i ? 2 : 1, PROPS[k]));
  const tiers = Array.from(new Set(rows.map(row => row.q))).sort((a,b)=>weaponRank(a)-weaponRank(b));
  if (!tiers.length) return null;
  return <div className="stat-stack">{tiers.map(q=><div className="stat-tier" key={q} style={gemStyle(q)}>
    <b>{q === 0 ? 'База' : Q_NAMES[q]}</b>
    <ul>{rows.filter(row=>row.q===q).map(({text})=><li key={text}><StatText text={text}/></li>)}</ul>
  </div>)}</div>;
}

function StatText({text}: {text:string}) { return <Effect text={text}/>; }

function GearCardBody({ it, p, act }: { it: Item; p: Profile; act: Act }) {
  const b = baseOf(it.base);
  const weapon = weaponOf(it.base);
  const SlotIcon = { weapon: Swords, armor: Shield, bracelet: Zap, ring: Sparkles, amulet: RelicGem }[b.slot];
  const inscription = it.named ? NAMED_FX[it.named] : undefined;
  const [showPath,setShowPath] = useState(false);
  const tiers = itemRarityChecklist(it).filter(tier => tier.effects.length > 0);
  return <>
    <div className="gear-detail-hero">
      <div className="gear-detail-icon" data-frame={rarityFrame(it.q)}>
        <ItemImg base={it.base} s={46} />
        {[0, 1].map((wing) => <svg key={wing} className="gear-detail-wing" viewBox="0 0 28 22" aria-hidden="true"><path className="gear-rarity-fold" strokeWidth="1.5" d="M27 5Q18 7 3 2l6 7-6 1 9 5-3 2q8 5 18 2z"/><path fill="none" stroke="var(--gear-rarity)" d="m8 5 17 5m-14 3 14 3"/></svg>)}
        <span className="gear-detail-seal"><SlotIcon size={13} aria-hidden="true" /></span>
      </div>
      <div><p className="gear-detail-meta">{SLOT_NAMES[b.slot]}{isEquipped(p, it.id) && <small>Надето</small>}</p>{(weapon || SIGNATURES[it.base]) && <p className="gear-detail-desc">{b.desc}</p>}</div>
    </div>
    {SIGNATURES[it.base] && <div className="field-tip"><Effect text={SIGNATURES[it.base]}/></div>}
    <div className="item-switch" role="group" aria-label="Сведения о предмете">
      <button aria-pressed={!showPath} onClick={()=>setShowPath(false)}>Свойства</button>
      <button aria-pressed={showPath} onClick={()=>setShowPath(true)}>Все редкости</button>
    </div>
    {showPath ? <ol className="stat-stack">{tiers.map(({q,effects,status})=><li key={q} className="stat-tier" style={gemStyle(q)} aria-current={status==='current'?'step':undefined}>
      <b>{Q_NAMES[q]}{status==='current' && <small>Сейчас</small>}</b>
      <ul>{effects.map(text=><li key={text}><StatText text={text}/></li>)}</ul>
    </li>)}</ol> : <>
      {weapon && <div className="weapon-metrics"><span>Урон <b>×{weapon.atk.toLocaleString('ru-RU')}</b></span><span>Темп <b>×{weapon.rate.toLocaleString('ru-RU')}</b></span></div>}
      <ActiveBonuses it={it}/>
      {(it.alt ? inscription : inscription?.slice(0,1))?.map(([,name,desc],i)=><div key={name} className="inscription-line"><strong>{name}</strong> · {desc}
        {it.alt && <button className="gear-inscription" aria-pressed={(it.ins??0)===i} onClick={()=>act(()=>setInscription(p,it.id,i),'')}>{(it.ins??0)===i?'Активна':'Выбрать'}</button>}
      </div>)}
      <GearMastery p={p} item={it} act={act} />
    </>}
  </>;
}

function GearTab({ p, act, st, score, initialItem = null }: { p: Profile; act: Act; st: ReturnType<typeof heroStats>; score: number; initialItem?: string | null }) {
  const [sel, setSel] = useState<string | null>(initialItem);
  const [filter, setFilter] = useState<'all' | Slot>('all');
  const [sort, setSort] = useState<'rarity' | 'recent'>('rarity');
  const [fusion, setFusion] = useState(false);
  const [outcome, setOutcome] = useState('');

  const baseSprite = heroBattleSprite(p.activeHero);
  const equippedSprite = heroBattleSprite(p.activeHero, st.weapon);
  const unequipped = p.items.filter((i) => !isEquipped(p, i.id));
  const bag = unequipped.filter((i) => filter === 'all' || baseOf(i.base).slot === filter).reverse();
  if (sort === 'rarity') bag.sort(compareGearByRarity);
  const it = findItem(p, sel);
  const equipped = !!it && isEquipped(p, it.id);
  const [ringTarget, setRingTarget] = useState<'ring' | 'ring2' | null>(null);
  const target = it ? (baseOf(it.base).slot === 'ring' && !equipped ? ringTarget : null) ?? gearSlotFor(p, it) : null;
  const replacement = !!target && !!p.equip[target];
  const openItem = (id: string) => {
    const item = findItem(p, id);
    if (item?.isNew) { delete item.isNew; saveProfile(p); }
    setFusion(false); setRingTarget(null); setSel(id);
  };
  const closeItem = () => { setFusion(false); setSel(null); };

  const slots = (group: readonly EquipSlot[], label: string) => <div className="inv-slots" role="group" aria-label={label}>{group.map((slot) => {
    const item = findItem(p, p.equip[slot]);
    return <button key={slot} type="button" aria-label={`${SLOT_NAMES[slot]}: ${item ? `${itemName(item)}, ${Q_NAMES[item.q]}` : 'пусто, показать предметы'}`} aria-pressed={!item ? filter === slotKind(slot) : undefined} onClick={() => item ? openItem(item.id) : setFilter(slotKind(slot))} className={item ? 'inv-slot-equipped' : undefined} data-frame={item && rarityFrame(item.q)} style={item ? rarityStyle(item.q) : undefined}>
      {item?.isNew && <span className="gear-new">new</span>}{item && <GearXpMark p={p} item={item} />}<span className={item ? '' : 'inv-slot-ghost'}><ItemImg s={32} base={item?.base ?? BASES.find((b) => b.slot === slotKind(slot))!.id} /></span>
      <b>{SLOT_NAMES[slot]}</b>
    </button>;
  })}</div>;

  return <section className="inv" aria-label="Снаряжение">
    <div className="inv-loadout">
      <div className="inv-title loadout-title"><h2 className="font-display">{HEROES[p.activeHero].name}</h2><PowerBadge p={p} score={score} inline /></div>
      <div className="inv-paperdoll">
        {slots(['weapon', 'armor', 'bracelet'], 'Оружие и доспехи')}
        <div className="inv-stage">
          <div className="inv-pedestal" />
          <img key={equippedSprite} src={equippedSprite} alt="" onError={(event) => {
            if (event.currentTarget.getAttribute('src') !== baseSprite) event.currentTarget.src = baseSprite;
          }} />
        </div>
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
        <div className="inv-bag-tools"><FusionDialog p={p} act={act} /></div>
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
        {item.isNew && <span className="gear-new">new</span>}<ItemImg base={item.base} s={39} /><GearXpMark p={p} item={item} />
      <RarityMarks q={item.q} /></button>)}</div> : <p className="inv-empty">{filter === 'all' ? 'Вещи выпадают в бою.' : 'В этой категории пока пусто.'}</p>}
    </div>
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
            {target && <PowerChange before={score} after={scoreWithItem(p, it, target)} />}
            {!equipped && baseOf(it.base).slot === 'ring' && <div className="basis-full grid grid-cols-2 gap-2" role="group" aria-label="Выбор слота кольца">{(['ring', 'ring2'] as const).map((slot) => <button type="button" key={slot} aria-pressed={target === slot} className={target === slot ? 'btn-primary' : 'btn-sec'} onClick={() => setRingTarget(slot)}>{SLOT_NAMES[slot]}</button>)}</div>}
            <button className={equipped ? 'btn-sec' : 'btn-primary'} onClick={() => {
              act(() => toggleEquipment(p, it, target ?? undefined), equipped ? 'Предмет снят' : 'Предмет экипирован');
              closeItem();
            }}>{equipped ? 'Снять' : replacement ? 'Заменить' : 'Надеть'}</button>
            {!confirm && nextItemQuality(it) !== undefined && <button type="button" className="btn-sec" onClick={() => setFusion(true)}>Объединить</button>}
          </div>}
        </Dialog.Content>
      </Dialog.Portal>}
    </Dialog.Root>
  </section>;
}

function FusionDialog({ p, act }: { p: Profile; act: Act }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState('');
  const [confirmAll, setConfirmAll] = useState(false);
  const recipes = fusionRecipes(p.items, p.specialStones, p.equip);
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
              <span><strong>{itemName(item)}{isEquipped(p,item.id) && ' · надето'}</strong><small><span style={{ color: Q_COLORS[item.q] }}>{Q_NAMES[item.q]}</span> → <span style={{ color: Q_COLORS[nextItemQuality(item) ?? item.q] }}>{Q_NAMES[nextItemQuality(item) ?? item.q]}</span></small></span>
              <span className="inv-fusion-uses" aria-label={`Доступно: ${uses}`}>×{uses}</span>
            </button></li>
          ))}</ul> : <p className="inv-empty">Нет пар для слияния. Рецепт — в карточке вещи.</p>}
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
    {changed.length > 0 && <><p className="fusion-muted">Изменения без случайных бонусов</p>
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
  const grade = ASCENDED_BY_ID.get(item.base)?.grade;
  const special = grade === 'SS' || grade === 'S' && [4, 8].includes(rule.next);
  const materialLabel = `${Q_NAMES[rule.q]} · ${rule.same ? 'та же основа' : special ? rule.next === 4 ? 'одна такая же S и один обычный предмет' : 'S того же слота' : grade ? 'обычный предмет того же слота' : 'любая обычная основа'}`;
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
      {rule.stones > 0 && <p className="fusion-muted">Специальные камни: {p.specialStones} / {rule.stones}{!hasStones && ' · можно получить в магазине'}</p>}
      {rule.count === 1 && copies.length > 1 && <label className="fusion-material">Выбрать материал
        <select value={selected?.id ?? ''} onChange={(e) => setMaterialId(e.target.value)}>
          {copies.map((copy) => <option key={copy.id} value={copy.id}>{itemName(copy)} · {Q_NAMES[copy.q]}</option>)}
        </select>
      </label>}
    </div>
    <FusionChanges p={p} item={item} />
    <p className="fusion-caption">{isEquipped(p,item.id) ? 'Останется надето · Копии исчезнут' : 'Копии исчезнут · Улучшения сохранятся'}</p>
    <div className="inv-actions">
      <button type="button" className="btn-sec" onClick={onCancel}>Назад</button>
      <button type="button" className="btn-primary" disabled={materials.length !== rule.count || !hasStones} onClick={() => onConfirm(materials.map((copy) => copy.id))}>
        {!hasStones ? 'Не хватает камней' : materials.length < rule.count ? 'Не хватает материалов' : 'Объединить'}
      </button>
    </div>
  </div>;
}

function ForgeTab({ p, act }: { p: Profile; act: Act }) {
  const [panel, setPanel] = useState<'upgrade' | 'ss' | 'scrap' | 'engrave' | 'exchange'>('upgrade');
  return <section className="space-y-2" aria-label="Кузница">
    <DivineForge key={panel} p={p} act={act} panel={panel} onPanel={setPanel}>
      <div className="smith-tabs" role="group" aria-label="Раздел кузницы">
        {([['upgrade','Улучшить'],['ss','Ковка SS'],['scrap','Разбор'],['engrave','Гравировка']] as const).map(([key, title]) =>
          <button key={key} aria-pressed={panel === key} onClick={() => setPanel(key)}>
            {title}{key === 'engrave' && <NoticeMark match="engraving:" compact />}
          </button>)}
      </div>
    </DivineForge>
    {panel === 'engrave' && <EngravingCard p={p} act={act} />}
    {panel === 'upgrade' && <ForgeGear p={p} act={act} />}
  </section>;
}

function ForgeGear({ p, act }: { p: Profile; act: Act }) {
  const [selected, setSelected] = useState('');
  const gear = equippedGearItems(p);
  const item = gear.find((choice) => choice.id === selected) ?? gear[0];
  return <section className="space-y-3" aria-label="Улучшение экипировки">
    <section aria-label="Улучшение экипировки">
      <h3 className="font-display text-sm">Улучшение экипировки</h3>
      <p className="forge-hint">Опыт за боссов · Уровень общий для всех копий</p>
      {item ? <>
        <div className="forge-gear-picker" role="group" aria-label="Надетая экипировка">
          {gear.map((choice) => {
            const { level } = gearProgress(p, choice.base);
            return <button key={choice.id} type="button" className="forge-gear-choice"
              style={{ borderColor: Q_COLORS[choice.q] }} aria-pressed={choice.id === item.id}
              aria-label={`${itemName(choice)} · ${Q_NAMES[choice.q]} · уровень ${level}`} title={itemName(choice)}
              onClick={() => setSelected(choice.id)}>
              <span aria-hidden="true"><ItemImg base={choice.base} s={32} /></span>
              <span className="forge-gear-level" aria-hidden="true">{level}</span>
            </button>;
          })}
        </div>
        <p className="text-sm font-semibold" style={{ color: Q_COLORS[item.q] }}>{itemName(item)}</p>
        <GearMastery p={p} item={item} act={act} />
      </> : <p className="mt-2 text-sm text-[#c1c6cc]">Для улучшения надень предмет.</p>}
    </section>
  </section>;
}

function TrainingPanel({ p, act }: { p: Profile; act: Act }) {
  const [result, setResult] = useState<Talent | null>(null);
  const pool = talentPool(p);
  const totalWeight = pool.reduce((sum, entry) => sum + entry.weight, 0);
  const price = talentPrice(p);
  const canBuy = pool.length > 0 && p.coins >= price;
  const format = (value: number) => value.toLocaleString('ru-RU');
  const count = talentCount(p), level = trainingLevel(p);
  let next = level;
  while (next < 120 && talentLimit(next) <= count) next++;
  return <>
      <div className="inv-sheet-scroll">
        <div className="talent-intro"><p>Таланты {count}/206 · Ранг {level}</p><b><Ico n="coin" />{format(p.coins)}</b></div>
        <ul className="talent-grid" aria-label="Таланты и шансы улучшения">{TALENT_IDS.map((key, i) => {
          const info = TALENTS[key], rank = p.attr[key];

          const maxed = rank >= info.max;
          const weight = pool.find((entry) => entry.id === key)?.weight;
          return <li key={key}><Popover.Root>
            <Popover.Trigger type="button" className="talent-card" data-rarity={i < 4 ? 'common' : i < 8 ? 'rare' : 'epic'} data-result={result === key} aria-label={`${info.name}, уровень ${rank} из ${info.max}, подробнее`}>
              <span className="talent-level">{maxed ? 'МАКС.' : `${rank} / ${info.max}`}</span>
              <span className="talent-art" aria-hidden="true" style={{backgroundPosition:`${(i%4)*100/3}% ${Math.floor(i/4)*50}%`}} />
              <b>{info.name}</b>
              <small>{maxed ? 'Готово' : weight ? `${(100 * weight / totalWeight).toLocaleString('ru-RU', {maximumFractionDigits:1})}%` : '—'}</small>
            </Popover.Trigger>
            <Popover.Portal><Popover.Content className="talent-tip" aria-label={info.name} side="top" sideOffset={7} collisionPadding={10} onOpenAutoFocus={(event) => event.preventDefault()}>
              <div><strong>{info.name}</strong><span>Ур. {rank} / {info.max}</span></div>
              <p><b>{rank ? talentBonus(key, rank) : 'Без бонуса'}</b>{!maxed && <> → {talentBonus(key, rank+1)}</>}</p>
              <p>За уровень: {talentBonus(key, 1)}</p>
              {!maxed && !weight && <p>{pool.length ? 'Сначала — отстающие таланты.' : `Нужен ранг ${next}.`}</p>}
              <Popover.Arrow className="talent-tip-arrow" />
            </Popover.Content></Popover.Portal>
          </Popover.Root></li>;
        })}</ul>
      </div>
      <div className="talent-purchase">
        <div role="status">{result ? <><b>{TALENTS[result].name} · ур. {p.attr[result]}</b><p>{talentBonus(result, p.attr[result])}</p></> : <p>{!p.attr.glory ? 'Первой откроется Слава' : `Лимит ранга: ${talentLimit(level)} · ${p.level < 30 ? 'Растёт с уровнем' : `${p.mastery % 12000}/12 000 опыта`}`}</p>}</div>
        <button type="button" className="btn-primary w-full" disabled={!canBuy} onClick={() => act(() => {
          const draw = trainTalent(p);
          if ('error' in draw) return draw.error;
          setResult(draw.id);
          return null;
        }, '')}>
          {!pool.length ? (count < 206 ? `Следующее улучшение · ранг ${next}` : 'Все таланты улучшены') : <>{canBuy ? 'Улучшить' : 'Не хватает монет'} · <Ico n="coin" /> {format(price)}</>}
        </button>
      </div>
  </>;
}

function HeroTab({ p, act, onShop }: { p: Profile; act: Act; onShop: () => void }) {
  return <HeroRoster p={p} act={act} onShop={onShop} />;
}

function SettingsPanel({ p, act }: { p: Profile; act: Act }) {
  const [text, setText] = useState('');
  return (<>
    <Card>
      <Title>Настройки</Title>
      {([['shake', 'Тряска экрана'], ['sound', 'Звук'], ['chestAnimation', 'Анимация сундука']] as const).map(([k, n]) => (
        <label key={k} className="flex items-center justify-between py-1 text-[12.5px]">{n}<input type="checkbox" checked={p[k]} onChange={(e) => act(() => { p[k] = e.target.checked; return null; })} /></label>
      ))}
    </Card>
    <Card>
      <Title>Журнал походов</Title><JournalPanel/>
    </Card>
    <Card>
      <Title>Сохранение</Title>
      <div className="save-pair"><button className="btn-sec !min-h-[38px] text-[12px]" onClick={() => {
          const s = JSON.stringify(p); setText(s); navigator.clipboard?.writeText(s).catch(() => undefined);
          const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'application/json' }));
          a.download = `mayaki-${new Date().toISOString().slice(0, 10)}.json`; a.click();
        }}>Скачать</button> <label className="btn-sec mt-1.5 flex !min-h-[38px] w-full cursor-pointer items-center justify-center text-[12px]">Загрузить файл
        <input type="file" accept=".json,application/json,text/plain" className="hidden" onChange={(e) => {
          const f = e.target.files?.[0]; if (!f) return;
          void f.text().then((t) => act(() => { const n = importProfile(t); if (!n) return 'Ошибочный импорт: профиль не изменён'; replaceProfile(p, n); return null; }, 'Импортировано'));
        }} /></label></div><More title="Вставить код сохранения"><textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Вставь код сохранения" className="mt-1 min-h-11 w-full rounded-md bg-[#23282e] px-1.5 py-1 text-base leading-tight" /> <button className="btn-sec !min-h-[38px] text-[12px]" onClick={() => act(() => { const n = importProfile(text); if (!n) return 'Ошибочный импорт: профиль не изменён'; replaceProfile(p, n); return null; }, 'Импортировано')}>Применить код</button></More>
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
          <button aria-label="Тренировка" className="btn-sec mt-1 w-full !min-h-[34px] text-[13px]" disabled={!b.seen} onClick={() => onStart(true, false, b.h)}>{b.seen ? 'Тренировка' : 'Закрыто'}</button>
        </Card>
      ))}
    </div>
    {tip && <Card className="!p-2"><b className="text-sm text-amber-200">{ENAMES[open as keyof typeof ENAMES]} · Тактика</b>{tip.filter(Boolean).map(t => <div className="field-tip" key={t}><Effect text={t}/></div>)}</Card>}
    <div className="grid grid-cols-3 gap-1.5">
      {list.map(([k, hp]) => (
        <button key={k} onClick={() => setOpen(open === k ? null : k)} className={`rounded-lg bg-[#191e24] p-1.5 text-center ${open === k ? 'ring-1 ring-[#f2b544]' : ''}`}>
          <img src={`./assets/spr/${k}.png`} alt="" className="mx-auto h-11 w-11 [image-rendering:pixelated]" />
          <div className="truncate text-[11px] font-semibold">{ENAMES[k as keyof typeof ENAMES]}</div>
          <div className="text-[10.5px] text-[#d9543f]">♥ {hp}</div>
        </button>
      ))}
    </div>
  </>);
}

function DropTable({ profile, b, depth, route }: { profile: Profile; b: Biome; depth: number; route: Route }) {
  const weights = relicWeights(depth, relicDifficulty(route));
  const { enemy, elite, boss, junction } = floorLoot(depth, route, relicBonuses(profile));
  const pct = (x: number) => `${Number((x * 100).toFixed(1))}%`;
  const amount = (x: number) => Number.isInteger(x) ? String(x) : `${Math.floor(x)}–${Math.ceil(x)}`;
  const rows = [
    { name: 'Враг', art: 'salt', entries: [['coin', amount(enemy.coins), `До ${pct(enemy.coinChance)} за врага`], ['tab-gear', `≤${pct(enemy.gearChance)}`]], quality: 'enemy' },
    { name: 'Элита', art: { salt: 'watcher', archive: 'root', bronze: 'copper' }[b], entries: [['coin', amount(elite.coins), `${pct(elite.coinChance)} за врага`], ['tab-gear', pct(elite.gearChance)]], quality: 'elite' },
    { name: 'Развилка', art: '', entries: [['coin', amount(junction.coins)], ['tab-gear', pct(junction.gearChance), `${pct(junction.gearChance - junction.epicChance)} редкая · ${pct(junction.epicChance)} эпическая`]] },
    { name: 'Босс', art: { salt: 'bull', archive: 'mother', bronze: 'bell' }[b], entries: [['coin', amount(boss.coins)], ['tab-gear', boss.extraGearChance > 0 ? '1–2' : '1', `Дополнительная вещь: ${pct(boss.extraGearChance)}`]], quality: 'boss' },
  ] as const;
  return <div className="floor-loot">
    {rows.map((row) => <section className="floor-loot-row" key={row.name}>
      <div className="floor-loot-source">{row.art ? <img src={`./assets/spr/${row.art}.png`} alt="" /> : <Swords size={22} aria-hidden="true" />}<strong>{row.name}</strong></div>
      <div className="floor-loot-items">{row.entries.map(([icon, value, ...note]: readonly [string, string, ...string[]]) => {
        const name = RES_INFO[icon]?.[0] ?? 'Экипировка';
        return <Popover.Root key={`${icon}-${value}`}><Popover.Trigger className="floor-loot-chip" aria-label={`${name}: ${value}`}><Ico n={icon} s={17} />{value}</Popover.Trigger>
          <Popover.Portal><Popover.Content className="inv-resource-tip" sideOffset={5} collisionPadding={10}><strong>{name} · {value}</strong>{note[0] && <p>{note[0]}</p>}</Popover.Content></Popover.Portal>
        </Popover.Root>;
      })}{'quality' in row && <Popover.Root><Popover.Trigger className="floor-loot-chip floor-loot-info" aria-label={`Шансы редкости: ${row.name}`}>ⓘ</Popover.Trigger>
        <Popover.Portal><Popover.Content className="inv-resource-tip" sideOffset={5} collisionPadding={10}><strong>Редкость выпавшей вещи</strong>{gearQualityWeights(row.quality, depth, route).map((x, q) => x > 0 && <p key={q} style={{ color: Q_COLORS[q] }}>{Q_NAMES[q]} · {pct(x / 100)}</p>)}</Popover.Content></Popover.Portal>
      </Popover.Root>}</div>
    </section>)}
    {weights.length ? <section className="text-xs leading-5 border-t border-[#414852] py-2">
      <strong>Реликвии · Босс даёт одну награду</strong>
      <p className="text-[#c6d1dc]">Редкость · шанс · осколки или целая</p>
      {weights.map((weight, i) => weight > 0 && <div key={i} className="flex justify-between tabular-nums">
        <span style={{color: RELIC_RARITIES[i].color}}>{RELIC_RARITIES[i].name} · {pct(weight)}</span>
        <span>×{BOSS_SHARDS[i]} или целая {pct(WHOLE_CHANCE[i])}</span>
      </div>)}
      <p className="text-[#c6d1dc]">Шанс целой указан внутри редкости.</p>
      <p>Враг: ×1 до {pct(MOB_SHARDS_CHANCE)} · Элита: ×2 {pct(ELITE_SHARDS_CHANCE)}</p>
    </section> : <p className="floor-loot-note">Реликвии — с 3-го этажа</p>}
    <details className="drop-catalog">
      <summary>Экипировка <span>{SLOTS.map(slot => <ItemImg key={slot} base={DROP_BASES.find(base => base.slot === slot)!.id} s={21} />)}</span></summary>
      {SLOTS.map(slot => <div key={slot}><small>{SLOT_NAMES[slot]}</small>
        <div>{DROP_BASES.filter(base => base.slot === slot).map(base => <span key={base.id} title={base.name} role="img" aria-label={base.name}><ItemImg base={base.id} s={22} /></span>)}</div>
      </div>)}
    </details>
    {route === 'epic' && <p className="floor-loot-note">Повторная победа: +{REPEAT_EPIC_PERCENT}% базовых монет</p>}
    <p className="floor-loot-note">Вся добыча — за победу. При гибели в комнатах 7–9 остаётся {SALVAGE_PERCENT}% собранных монет.</p>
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
  const label = <>Вместо: {curIt ? itemName(curIt) : 'пусто'}</>;
  const values = (better: boolean) => better ? '#82ebba' : '#ff9299';
  const changes = <>
    {diff.length === 0 && <div>Характеристики не изменятся.</div>}
    {diff.map(([n, x, y, d]) => <div key={n} className="flex justify-between gap-2"><span>{n}</span><span>{x.toFixed(d)} → <b style={{ color: values(y > x) }}>{y.toFixed(d)} ({y > x ? '+' : ''}{(y - x).toFixed(d)})</b></span></div>)}
  </>;
  return parchment ? <section className="compare-live"><h3>{label}</h3><div>{changes}</div></section>
    : <div className="mt-2 rounded-md bg-[#0e1319] p-1.5 text-[11.5px]"><div className="mb-0.5 text-[#a0a5ab]">{label}</div>{changes}</div>;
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
      g.clearRect(0, 0, 300, 90); g.fillStyle = '#13181e'; g.fillRect(0, 0, 300, 90);
      const k = (t % 1.4) / 1.1, x = 20 + Math.min(1, k) * 230, y = 45;
      g.fillStyle = '#363b41'; g.beginPath(); g.arc(265, 45, 10, 0, Math.PI * 2); g.fill();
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
    <div className="market-intro-skin"><div><p className="market-kicker">ОБЛИКИ СТРЕЛ</p><h2 className="font-display" style={{ color: rc }}>{s.name}</h2></div><span>Коллекция · +{collectionHp(p)} здоровья</span></div>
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
  const open = engravingsOpen(p);
  const [preview, inspect] = useState(p.engraving ?? ENGRAVINGS[0].id);
  const index = Math.max(0, ENGRAVINGS.findIndex(e => e.id === preview));
  const rune = ENGRAVINGS[index];
  const active = rune.id === p.engraving;
  const equipped = ENGRAVINGS.find(e => e.id === p.engraving);
  return <Card>
    <Title right={open + '/' + ENGRAVINGS.length}>Гравировка <NoticeMark match="engraving:" /></Title>
    <p className="text-xs text-[#cbd5dc]">Руны вращаются вокруг героя в бою. На характеристики не влияют.</p>
    <div className="rune-stage" style={{color: rune.c}} aria-hidden="true">
      <img src={heroArt(p.activeHero)} alt="" width="88" height="88" />
      <div key={rune.id}>{[0,1,2,3].map(i => <span key={i} style={{transform:'rotate(' + i*90 + 'deg) translateY(-51px)'}}>{rune.rune}</span>)}</div>
    </div>
    <div className="text-center text-sm mb-2" aria-live="polite"><b style={{color:rune.c}}>{rune.name}</b> · {active ? 'Надета' : 'Примерка'}</div>
    <div className="rune-grid">{ENGRAVINGS.map((e,i) => <button key={e.id} aria-label={e.name} aria-pressed={index===i} onClick={() => inspect(e.id)}>
      <span style={{color:e.c}}>{e.rune}</span><small>{i >= open ? (i+1)*1000 : p.engraving === e.id ? 'Надета' : 'Открыта'}</small>
    </button>)}</div>
    <p className="text-center text-xs text-[#cbd5dc] my-2">{p.level < 30 ? 'После ур. 30 — новая руна за каждую 1 000 мастерства' : 'Мастерство: ' + p.mastery.toLocaleString('ru-RU')}{!active && equipped && ' · Надета: ' + equipped.name}</p>
    <button className="btn-primary w-full" disabled={index >= open} onClick={() => act(() => setEngraving(p, active ? null : rune.id), active ? 'Гравировка снята' : rune.name)}>{index >= open ? 'Нужно мастерства: ' + (index+1)*1000 : active ? 'Снять' : 'Надеть'}</button>
  </Card>;
}
