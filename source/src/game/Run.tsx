import { S_REDEEM_COST } from './ascended';
import './forge-panel.css';
import { floorTime, forgeMarks } from './model';
import * as journal from './telemetry';
import {snapshot,reason} from './ledger';
import { Values, More } from './QuickInfo';
import { routeName, type RunRoute } from './difficulty';
import { GameTip } from './GameTip';
import './battle-layout.css';
import { Award, Check, Crown, GitFork, BookOpen, Pause, Skull, Sparkles, Swords, Trophy } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import { RelicIcon } from './RelicVault';
import { KeeperChest, Rune } from './KeeperChest';
import { activeBargain, keeperOfferRoom, bargainFor, bargains, combinations, linksFor, type Bargain } from './expedition';
import { itemQualityRank, claimKeeperItem } from './model';
import { RELIC_BY_ID, RELIC_RARITIES, relicFraction } from './relics';
import { ELEMENT, HEROES, heroBuild, heroEffect, readHeroBuild } from './heroes';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Engine, H, W, motherThreshold, stickPower, COLS, setRows, PERKS, PERK_RARITY, ATTACK_NAMES, LESSONS, STYLE, STYLE_ORDER, ROWS, resonanceText, journeyRoom, makeRoom, NODE_KINDS, perkOptions, type Hud, type RoomSpec } from './engine';
import { sfx, unlockAudio } from './sfx';
import { settleDefeat, SALVAGE_PERCENT, rollRoom, finishFloor, biomeOf, BIOMES, lawsOf, LAWS, type Roll, heroStats, equippedGearBases, emptyReward, saveProfile, Q_COLORS, Q_NAMES, itemName, type Profile, type Reward, type RunSave, type PendingRoom, routeUnlocked, floorLoot } from './model';
import { skinOf, ENGRAVINGS } from './model';
import { milestones, collectNotices } from './notices';

const artIndex = (id: string) => PERKS.findIndex(perk=>perk.id===id);
const perkName = (id: string) => PERKS.find(perk=>perk.id===id)?.name;

type Overlay =
  | { k: 'none' } | { k: 'perk'; opening?: boolean; opts: typeof PERKS } | { k: 'rest' }
  | { k: 'trial' } | { k: 'bargain'; deal: Bargain } | { k: 'junction' } | { k: 'end'; win: boolean; src?: string } | { k: 'pause' };


const NODE_LABEL: Record<string, string> = { fight: 'Бой', elite: 'Элита', rest: 'Отдых', boss: 'Босс' };

export default function Run({ profile, training, trainingHorizon, trainingRoute, resume, onExit, onTrain }: { profile: Profile; training: boolean; trainingHorizon?: number; trainingRoute?: RunRoute; resume?: RunSave | null; onExit: (p: Profile) => void; onTrain: (h: number, route: RunRoute) => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const eng = useRef<Engine | null>(null);
  const [node, setNode] = useState(training ? 9 : resume?.node ?? 1);
  const combatSeconds = useRef(Number.isFinite(resume?.combatSeconds) ? Math.max(0, resume?.combatSeconds ?? 0) : 0);
  const [battleStats] = useState(() => (!training && resume?.battleStats) || heroStats(profile, resume && !training ? readHeroBuild(resume.hero) : heroBuild(profile, profile.activeHero)));
  const [hud, setHud] = useState<Hud>({ hp: 1, max: 1, shield: 0, potionRegen: false, alive: 0 });
  const [ov, setOv] = useState<Overlay>({ k: 'none' });
  const [confirmExit, setConfirmExit] = useState(false);
  const [showLearned, setShowLearned] = useState(false);
  const [total, setTotal] = useState<Reward>(resume?.total ?? emptyReward());
  const pending = useRef<PendingRoom[]>(resume?.pending ?? []);
  const idleStick = useRef<HTMLDivElement>(null);
  const stickUi = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ id: number; x: number; y: number; active: boolean } | null>(null);
  const [roomName, setRoomName] = useState('');
  const accepted = useRef(training ? undefined : resume?.bargain);
  const extended = !resume?.bargain || resume.keeperVersion === 2;
  const activeDeal = activeBargain(accepted.current, node, extended);
  const junction = useRef(resume?.junction);
  const nodeRef = useRef(node);
  const taken = useRef(new Set<string>(resume?.perks.filter((id) => PERKS.some((perk) => perk.id === id)) ?? []));
  const p = profile;
  const [gearBases] = useState(() => resume?.battleStats && resume.gearBases ? resume.gearBases : equippedGearBases(profile));
  const [build] = useState(() => resume && !training ? readHeroBuild(resume.hero) : heroBuild(p, p.activeHero));
  const hero = HEROES[build.id];
  const elementHint = (id: string) => {
    if (ELEMENT[hero.kind] === id) return 'Уже есть у героя';
    const wrist = ({ ember: 'blazing_bracelet', boltArrow: 'thunder_bracelet', frostArrow: 'frozen_bracelet' } as Record<string,string>)[id];
    return wrist && battleStats.gearRanks?.[wrist] !== undefined ? 'Браслет — раз за комнату' : '';
  };
  const roll = useRef<Roll | null>(null);
  const [startingMaxHorizon] = useState(p.maxHorizon);
  const [horizon] = useState(training ? trainingHorizon ?? p.horizon : resume?.h ?? p.horizon);
  const [route] = useState(() => training ? trainingRoute ?? 'standard' : resume ? resume.route ?? 'standard'
    : routeUnlocked(p, p.route, horizon) ? p.route : 'standard');
  const nextRoute = route === 'standard' ? 'heroic' : route === 'heroic' ? 'epic' : null;
  const [nextWasOpen] = useState(() => !!nextRoute && routeUnlocked(p, nextRoute, horizon));
  const [attempt] = useState(() => training ? undefined : resume ? resume.journey : (p.attempts?.[horizon] ?? 0) + 1);
  const [seed] = useState(() => {
    if (resume?.seed !== undefined) return resume.seed;
    if (training && p.practiceSeed?.[horizon] !== undefined) return p.practiceSeed[horizon];
    return (Math.random() * 2 ** 32) >>> 0;
  });
  const plan = training ? p.practicePlan?.[horizon] : attempt ? (attempt % 2 ? 'alternate' : 'classic') : undefined;
  const tactics = resume ? resume.tactics : 1;
  const style = useRef(resume?.style && STYLE_ORDER.includes(resume.style) ? resume.style : undefined);
  const chooseStyle = tactics && node===3 && !style.current;
  const trial = useRef(resume?.trial);
  const hasTrial = !!attempt && horizon > 1 && (attempt + horizon) % 3 !== 0;
  const [learnedMove,setLearnedMove] = useState(!!p.learnedMove);
  const eyeBonus = () => {
    const runCrit = (taken.current.has('criticalMaster') ? .1 : 0) + (taken.current.has('criticalMinor') ? .05 : 0);
    return Math.max(0,Math.min(.1,(runCrit || (battleStats.weapon === 'bow' && battleStats.weaponRank === 14) ? .45 : .30) - battleStats.crit - runCrit));
  };
  const biome = biomeOf(horizon); const B = BIOMES[biome]; const laws = lawsOf(horizon);
  const legacyCombat = !training && !!resume && resume.combatVersion !== 2;
  const room = (n:number, saved?: Roll | null) => journeyRoom(makeRoom(n,horizon,route,seed,
    !!saved && !saved.challenge, !!saved?.challenge && !saved.challengeVersion, legacyCombat, plan),attempt,trial.current,saved?.vis.length);
  const arena = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const area = arena.current!;
    // Размер игрового мира фиксируется на весь поход. При изменении окна меняется только масштаб.
    const ratio = COLS * area.clientHeight / Math.max(1, area.clientWidth);
    setRows(Number.isFinite(resume?.arenaRows) ? resume!.arenaRows! : Math.min(19,ratio));
    cv.current!.width = W;
    cv.current!.height = H;
  }, []);
  /** Снимок на границе комнаты: приёмы, здоровье и предопределённый дроп. */
  const snap = (n: number, cleared: boolean, openingOptions?: string[], restCards?: string[]) => {
    if (training) return; const e = eng.current!;
    p.run = { restCards, tactics, style:style.current, arenaRows:ROWS, journey:attempt, trial:trial.current, damage:{...e.dmgBy}, keeperVersion: extended ? 2 : undefined, bargain: accepted.current, openingOptions, battleStats, heroRevived: e.heroRevived, combatSeconds: combatSeconds.current, gearBases, combatVersion: legacyCombat ? undefined : 2, hero: build, h: horizon, route, seed, junction: junction.current, pending: pending.current, inv: e.hero.inv, angelUsed: e.angelUsed, weaponProgress: e.weaponProgress, node: n, cleared, perks: [...taken.current], hp: e.hero.hp, max: e.hero.max, potionRegen: e.potionRegen.map((effect) => ({ ...effect })), roll: cleared || (n === 6 && junction.current !== 'elite') ? null : roll.current, total: resume?.total ?? emptyReward() };
    saveProfile(p);
  };
  const startRoom = (spec: RoomSpec, saved?: Roll | null) => {
    spec.style = style.current;
    spec.victories = pending.current.length;
    if (spec.node === 9 && trial.current) {
      spec.empowered = trial.current;
      if (p.sound) sfx('link');
    }
    spec.bargain = activeBargain(accepted.current, spec.node, extended);
    spec.extendedDeal = !!spec.bargain && extended;
    setRoomName(spec.bargain && spec.kind !== 'boss' ? bargains[spec.bargain].name : spec.name ?? '');
    const kills = spec.waves.reduce((n, w) => n + w.length, 0);
    roll.current = training ? null : saved ?? rollRoom(p, spec.kind, kills, spec.node, biome, spec.challenge, horizon, route, battleStats.relic);
    snap(spec.node, false);
    eng.current!.setDrops(roll.current?.vis ?? []);
    journal.enter(spec,eng.current!.hero.hp); eng.current!.startRoom(spec);
  };

  const offer = (n: number, saved?: string[]) => {
    const restored = saved?.flatMap(id => PERKS.filter(perk => perk.id === id));
    const opts = restored?.length ? restored : perkOptions(taken.current, (seed + n * 268582165) >>> 0, n, hero.kind === 'elements' ? 'random' : ELEMENT[hero.kind], eyeBonus());
    if (n === 6 && junction.current === 'rest' && p.run && !restored?.length) {
      snap(6, false, undefined, opts.map(o=>o.id));
    }
    if (n === 0 && !restored?.length) snap(1, false, opts.map(o => o.id));
    journal.log('offer',{n,cards:opts.map(o=>o.id),active:[...taken.current],restored:!!restored?.length,styles:n===3&&tactics?STYLE_ORDER:undefined});
    setShowLearned(false);
    setOv({ k:'perk', opening:n === 0, opts });
  };
  const showRoom = (next: number) => {
    setNode(next); nodeRef.current = next; setOv({ k: 'none' });
    startRoom(room(next));
  };
  const advance = (n: number) => {
    const next = n + 1;
    if (next === 6) {
      setNode(6); nodeRef.current = 6; setOv({ k: 'junction' }); snap(6, false); return;
    }
    showRoom(next);
  };
  const nextOverlay = (n: number) => {
    if (n === 7 && hasTrial && taken.current.size) { setOv({k:'trial'}); return; }
    const deal = bargainFor(seed,horizon);
    if (n === keeperOfferRoom && deal && !training && !p.keeperChest?.length) { setOv({ k:'bargain', deal }); return; }
    if ([2, 3, 5, 6].includes(n) && perkOptions(taken.current, seed).length) offer(n);
    else advance(n);
  };

  useEffect(() => {
    const st = battleStats;
    const record=()=>journal.begin(training?'training-'+Date.now():[horizon,route,attempt,seed].join('-'),{horizon,route,attempt,seed,plan,training,build:snapshot(p),battleStats,hero:build,gearBases,perks:[...taken.current],node:nodeRef.current},!!resume);
    record();
    const e = new Engine(cv.current!, st, {
      onHud: setHud,
      onClear: (kills, seconds) => {
        const n = nodeRef.current;
        journal.log('clear',{kills,seconds,hp:e.hero.hp});
        if (training) { journal.end('win'); setOv({ k: 'end', win: true }); return; }
        combatSeconds.current += seconds;
        if (p.run) p.run.combatSeconds = combatSeconds.current;
        const encounter = roll.current!;
        if (e.veinTaken) encounter.r.coins += 15;
        journal.log('pending',{reward:encounter.r,vein:e.veinTaken});
        if (taken.current.has('respite')) e.heal(.05);
        if (encounter.kind !== 'boss') {
          if (p.lastEnc !== encounter.enc && !pending.current.some(({ roll: saved }) => saved.enc === encounter.enc)) {
            pending.current = [...pending.current, { roll: encounter, kills }];
          }
          snap(n, true); nextOverlay(n);
          return;
        }
        const previous = milestones(p);
        reason('floor');const reward = finishFloor(p, encounter, kills, build.id, horizon);
        if (!reward) return;
        p.stats.wins++; if (p.sound) sfx('win');
        p.flags[B.seen] = true;
        collectNotices(p, previous); saveProfile(p);
        journal.end('win',{reward,maxHorizon:p.maxHorizon});setTotal(reward); setOv({ k: 'end', win: true });
      },
      onDefeat: (src) => {
        const recovered = training ? 0 : settleDefeat(p);
        if (!training) {
          const previous = milestones(p);
          p.lastLesson = src; if (nodeRef.current === 9) {
            p.flags[B.seen] = true; (p.practiceSeed ??= {})[horizon] = seed;
            (p.practicePlan ??= {})[horizon] = room(9).plan ?? 'classic';
          }
          collectNotices(p, previous);
          saveProfile(p);
          setTotal({...emptyReward(), coins: recovered});
        }
        journal.end('death',{src,recovered});
      },
      onDeath: (src) => {
        setOv({ k: 'end', win: false, src });
      },
    }, p.shake, build);
    retryRecord.current=record; e.sound = p.sound;
    if (!training && !p.learnedMove) e.onFirstStopShot = () => { p.learnedMove = true; setLearnedMove(true); saveProfile(p); };
    e.trail = p.trail; e.skin = skinOf(p.trail); { const en = ENGRAVINGS.find((x) => x.id === p.engraving); e.engr = en ? { c: en.c, rune: en.rune } : null; } eng.current = e;
    if (resume && !training) {
      e.dmgBy = {...resume.damage};
      e.weaponProgress = resume.weaponProgress;
      for (const id of taken.current) e.addPerk(id);
      // В старом сохранении нет сборки: переносим долю здоровья, а не чужой максимум.
      if (resume.battleStats) e.hero.max = resume.max;
      e.hero.hp = resume.battleStats ? resume.hp : Math.min(e.hero.max, e.hero.max * resume.hp / Math.max(1, resume.max)); e.potionRegen = resume.potionRegen?.map((effect) => ({ ...effect })) ?? [];
      e.hero.inv = Math.max(e.hero.inv, resume.inv ?? 0); e.angelUsed = resume.angelUsed ?? false;
      e.heroRevived = resume.heroRevived ?? (hero.kind === 'revive' && !!resume.angelUsed);
      e.heal(0);
      if (resume.restCards?.length && resume.node === 6 && junction.current === 'rest') offer(6,resume.restCards);
      else if (resume.openingOptions) offer(0, resume.openingOptions);
      else if (resume.cleared) { nextOverlay(resume.node); }
      else if (resume.node === 6 && junction.current !== 'elite') setOv({ k: junction.current === 'rest' ? 'rest' : 'junction' });
      else startRoom(room(resume.node,resume.roll),resume.roll);
    } else {
      if (!training) { p.stats.runs++; (p.attempts ??= {})[horizon] = attempt!; }
      if (!training && battleStats.training?.glory) { e.heal(0); offer(0); }
      else startRoom(room(training ? 9 : 1));
    }
    const interrupt = () => { pointer.current = null; if (stickUi.current) stickUi.current.hidden = true; e.resetPointer(); setOv(o => o.k === 'none' ? {k:'pause'} : o); };
    const vis = () => { if (document.hidden) interrupt(); };
    window.addEventListener('blur',interrupt);
    window.addEventListener('pagehide',interrupt);
    document.addEventListener('visibilitychange', vis);
    return () => { journal.end(training?'exit':'suspended'); window.removeEventListener('pagehide',interrupt); window.removeEventListener('blur',interrupt); e.destroy(); document.removeEventListener('visibilitychange', vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!eng.current) return;
    journal.screen(ov.k);if(ov.k==='bargain')journal.log('dealOffer',{deal:ov.deal});
    eng.current.paused = ov.k !== 'none';
    if (ov.k !== 'none') {
      const id = pointer.current?.id;
      pointer.current = null;
      if (id !== undefined && root.current?.hasPointerCapture(id)) root.current.releasePointerCapture(id);
      eng.current.resetPointer();
      if (stickUi.current) stickUi.current.hidden = true;
    }
    if (idleStick.current) idleStick.current.hidden = ov.k !== 'none' || pointer.current !== null;
  }, [ov]);

  const retryRecord=useRef<()=>void>(()=>undefined);
  const retryTraining = () => {
    retryRecord.current();
    const e = eng.current!;
    e.resetTraining();
    setOv({ k: 'none' }); startRoom(room(9));
  };

  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const surface = root.current;
    if (!surface || ov.k !== 'none') return;
    // Safari распознаёт удержание до touchend. Джойстик использует Pointer Events.
    const blockNativeGesture = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('button, a, input, select, textarea, summary')) return;
      if (event.cancelable) event.preventDefault();
    };
    const gestures = ['touchstart', 'touchmove', 'selectstart', 'contextmenu', 'dragstart'];
    for (const name of gestures) surface.addEventListener(name, blockNativeGesture, { passive: false, capture: true });
    return () => {
      for (const name of gestures) surface.removeEventListener(name, blockNativeGesture, true);
    };
  }, [ov.k]);
  const down = (ev: React.PointerEvent) => {
    unlockAudio();
    if (eng.current?.hero.dead || pointer.current || ov.k !== 'none' || (ev.target as HTMLElement).closest('button')) return;
    const bounds = root.current!.getBoundingClientRect();
    const x = ev.clientX, y = ev.clientY;
    pointer.current = { id: ev.pointerId, x, y, active: false };
    try { root.current!.setPointerCapture(ev.pointerId); } catch { /* iOS */ }
    eng.current?.pointerDown(ev.pointerId, 0, 0);
    const ui = stickUi.current!;
    ui.style.left = `${x - bounds.left}px`; ui.style.top = `${y - bounds.top}px`; ui.hidden = false;
    if (idleStick.current) idleStick.current.hidden = true;
    thumb.current!.style.transform = 'translate(-50%, -50%)';
  };
  const move = (ev: React.PointerEvent) => {
    const ptr = pointer.current;
    if (!ptr || ptr.id !== ev.pointerId) return;
    const dx = ev.clientX - ptr.x, dy = ev.clientY - ptr.y;
    const distance = Math.hypot(dx,dy);
    ptr.active = distance > (ptr.active ? 5 : 8);
    const power = ptr.active ? stickPower(distance) : 0;
    eng.current?.pointerMove(ev.pointerId, ptr.active ? dx : 0, ptr.active ? dy : 0);
    const k = 22 * power / (distance || 1);
    thumb.current!.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
  };
  const up = (ev: React.PointerEvent) => {
    if (pointer.current?.id !== ev.pointerId) return;
    pointer.current = null; eng.current?.pointerUp(ev.pointerId); stickUi.current!.hidden = true; if (idleStick.current) idleStick.current.hidden = ov.k !== 'none';
  };

  const phase = Math.round(motherThreshold(route) * 100);
  const worst = () => {
    const d = eng.current?.dmgBy ?? {}; const k = Object.keys(d).filter(id => d[id] > 0).sort((a, b) => d[b] - d[a])[0];
    return k ? `${ATTACK_NAMES[k] ?? k} — ${d[k]} урона` : 'Без попаданий!';
  };
  const restHeal = () => {
    const e = eng.current!;
    journal.log('rest',{choice:'recovery'});
    e.heal(.2);
    if (perkOptions(taken.current, seed).length) offer(6);
    else advance(6);
  };

  const restHealAmount = Math.min(hud.max - hud.hp, Math.round(hud.max * .20 * (1 + relicFraction(battleStats.relic, 'heal'))));
  const openedFloor = p.maxHorizon > startingMaxHorizon;
  const openedRoute = !nextWasOpen && nextRoute && routeUnlocked(p, nextRoute, horizon) ? nextRoute : null;
  const junctionLoot = floorLoot(horizon, route, battleStats.relic).junction;
  const hpPct = (hud.hp / hud.max) * 100;
  const riskText = hpPct <= 50 ? 'Мало HP · Лучше на привал' : '';
  const kind = node === 6 && junction.current === 'elite' ? 'elite' : NODE_KINDS[node - 1];

  return (
    <div ref={root} className="battle-screen relative flex h-full flex-col select-none" style={{ touchAction: ov.k === 'none' ? 'none' : 'pan-y' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      <div className="battle-hud flex h-[52px] shrink-0 items-center gap-2 px-2 py-1">
        <button aria-label="Пауза" disabled={hud.hp <= 0 || ov.k !== 'none'} onClick={() => setOv({ k: 'pause' })} className="battle-pause"><Pause size={19} aria-hidden="true" /></button>
        <div className="min-w-0 flex-1">
          <div className="relative h-4 overflow-hidden rounded bg-[#23282e]">
            <div className="battle-health-fill" data-regen={hud.potionRegen} aria-label={hud.potionRegen ? 'Регенерация здоровья активна' : undefined} style={{ width: `${hpPct}%` }} />
            <span className="absolute inset-0 text-center text-[11px] font-semibold leading-4 text-[#e8edf3]">{hud.hp} / {hud.max}{hud.shield > 0 && <strong className="ml-1 rounded bg-[#152839] px-1 text-[#bce6ff]" aria-label={`Щит: ${hud.shield}`}>◇{hud.shield}{!!hud.expiring && <span className="text-[#ffcf83]"> −{hud.expiring}</span>}</strong>}</span>
          </div>
          <div className="mt-1 flex justify-between gap-2 text-[11px] text-[#a0a5ab]">
            <span className="truncate">{training ? 'Тренировка' : `${node}/9 · ${roomName || NODE_LABEL[kind]}`}</span>
            <span className="truncate text-right">{route === 'standard' ? `Этаж ${horizon}` : `Этаж ${horizon} · ${routeName(route)}`}{laws.length ? ` · ${laws.map((l) => LAWS[l].name).join(', ')}` : ''}</span>
          </div>
        </div>
        <div role="img" aria-label={`${hero.name}, ранг ${build.rank}: ${hero.skill}`} data-active={hud.ability?.active ?? false}
          className="flex h-10 w-9 shrink-0 flex-col items-center justify-center rounded-md border bg-[#191e24] data-[active=true]:bg-[#363b41]" style={{ color: hero.color, borderColor: hud.ability?.active ? hero.color : '#363b41' }}>
          <span aria-hidden="true" className="text-lg leading-6">{hero.sigil}</span>
          {hud.ability && (hero.kind === 'ward' ? <span className="flex gap-0.5" aria-hidden="true">{[0,1,2].map(i => <span key={i} className="h-1 w-1.5 rounded bg-current" style={{opacity: i < Math.round(hud.ability!.charge * 3) ? 1 : .2}} />)}</span> :
            <span aria-hidden="true" className="h-0.5 w-5 overflow-hidden rounded bg-[#363b41]"><span className="block h-full bg-current" style={{ width: `${100 * hud.ability.charge}%` }} /></span>)}
        </div>
      </div>
      {training ? <div className="trail-map training"><Skull size={14}/> Босс · тренировка</div> :
        <div className="trail-map" role="img" aria-label={`Комната ${node} из 9. Элита — 3, развилка — 6, босс — 9`}>
          {NODE_KINDS.map((k,i)=><TrailStep key={i} index={i+1} current={node} kind={hasTrial && node >= 3 && i === 7 && node < 8 ? 'trial' : k}/>)}
        </div>}
      {/* Высота HUD не зависит от появления или гибели элиты и босса. */}
      <div className="relative mx-2 mb-0.5 h-2 shrink-0 overflow-hidden rounded bg-[#23282e]" style={{ visibility: hud.boss ? 'visible' : 'hidden' }}>
        {hud.boss && node === 9 && biome === 'archive' && <span aria-label={`Ярость ниже ${phase}%`} className="absolute z-10 top-0 h-2 w-0.5 bg-amber-200" style={{left:phase+'%'}} />}
        {hud.boss && <div className="h-full bg-[#a8573f]" style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} />}
      </div>
      <div ref={arena} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas ref={cv} className="battle-canvas absolute inset-0 block h-full w-full" />
      </div>
      {node === 1 && !training && !learnedMove && <div className="pointer-events-none absolute inset-x-0 top-[21%] bg-black/60 py-1 text-center text-xs text-white">Веди пальцем — беги · Отпусти — стреляй</div>}
      <div ref={idleStick} hidden={ov.k !== 'none'} className="battle-stick battle-stick-idle" aria-hidden="true"><i /></div>
      <div ref={stickUi} hidden aria-hidden="true" className="pointer-events-none absolute z-10">
        <div className="battle-stick" />
        <div ref={thumb} className="battle-thumb" />
      </div>

      {ov.k !== 'none' && (
        <div className={`absolute inset-0 z-20 flex items-center justify-center ${ov.k === 'perk' ? 'perk-overlay' : 'bg-black/80 p-2'}`} style={{ touchAction: 'pan-y' }}>
          <div className={`w-full max-h-full overflow-y-auto text-[#e8edf3] ${ov.k === 'perk' ? 'perk-panel' : ov.k === 'end' && ov.win && !training ? 'battle-result' : 'max-w-[360px] rounded-lg border border-[#363b41] bg-[#191e24] p-2.5'}`}>
            {ov.k === 'pause' && (<>
              {activeDeal && <p className="text-sm text-amber-200">{extended ? bargains[activeDeal].risk : bargains[activeDeal].legacyRisk}</p>}
                            <h2 className="font-display text-xl">Пауза</h2>
              {combinations.some(c=>c.pair.every(id=>taken.current.has(id))) && <More title="Активные связки">{combinations.map((combo,i)=>combo.pair.every(id=>taken.current.has(id)) && <div className="active-link" key={combo.id}><Rune index={51+i}/><span><b>{combo.name}</b> · {combo.effect}</span></div>)}</More>}
              {style.current && <p className="mt-2 text-xs text-amber-200"><b>{STYLE[style.current].name}</b> · {STYLE[style.current].desc}</p>}
              <details className="learned-perks"><summary className="py-2">Усиления ({taken.current.size})</summary>
                {PERKS.filter(o=>taken.current.has(o.id)).map(o=><p key={o.id}><b>{o.name}</b> · <Values text={o.desc}/>{trial.current===o.id && node===9 && ' · Резонанс: ' + resonanceText[o.role]}</p>)}
              </details>
              <div className="mt-2 rounded border border-[#363b41] p-2 text-xs text-[#c1c6cc]"><div className="game-info-row"><b style={{ color: hero.color }}>{hero.name} · ранг {build.rank}</b><GameTip label="Эффект героя">{heroEffect(build)}{battleStats.weapon==='needler' && ' Пила: урон навыков за каждое 3-е или 4-е попадание −20%.'}</GameTip></div></div>
              {confirmExit ? <>
                <p className="mt-3 text-sm text-amber-200">Выйти? Прогресс этажа и добыча сгорят.</p>
                <button className="btn-primary mt-2 w-full" onClick={() => setConfirmExit(false)}>Остаться</button>
                <button className="btn-sec mt-2 w-full" onClick={() => { journal.end('exit');p.run = null; saveProfile(p); onExit(p); }}>Завершить без наград</button>
              </> : <>
                <button className="btn-primary mt-2 w-full" onClick={() => setOv({ k: 'none' })}>Продолжить</button>
                <button className="btn-sec mt-2 w-full" onClick={() => training ? onExit(p) : setConfirmExit(true)}>{training ? 'Завершить тренировку' : 'Завершить поход'}</button>
              </>}
            </>)}
            {ov.k === 'trial' && <section className="keeper-deal">
              <Rune index={59}/><h2 className="font-display">Испытание резонанса</h2>
              <p>Щитоносец, 2 помощника и эхо атак. Победи — получишь выбранный бонус на боссе.</p>
              {PERKS.filter(o=>taken.current.has(o.id)).map(({id,role})=><button className="btn-primary mt-2 w-full" key={id} onClick={()=>{ journal.log('trial',{id});trial.current=id; showRoom(8); }}>{perkName(id)} · {resonanceText[role]}</button>)}
              <button className="btn-sec mt-2 w-full" onClick={()=>{journal.log('trial',{id:null});showRoom(8);}}>Обычная комната</button>
            </section>}
            {ov.k === 'bargain' && <section className="keeper-deal">
              <Rune index={{silence:57,peril:58,collapse:59}[ov.deal]}/>
              <p>Сделка смотрителя · {Math.ceil(hud.hp)}/{hud.max} HP</p>
              <h2 className="font-display">{bargains[ov.deal].name}</h2>
              <p className="terms"><Values text={bargains[ov.deal].risk}/></p>
              <p className="prize">За босса<br/><b>{bargains[ov.deal].reward}</b></p>
              <button className="btn-primary" onClick={()=>{journal.log('deal',{accept:true});accepted.current=ov.deal; advance(keeperOfferRoom);}}>Принять сделку</button>
              <button className="btn-sec" onClick={()=>{journal.log('deal',{accept:false});accepted.current=undefined; advance(keeperOfferRoom);}}>Отказаться</button>
            </section>}
            {ov.k === 'junction' && (<>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#a0a5ab]">Комната 6 из 9</div>
              <h2 className="font-display text-xl">Развилка</h2>
              <div className="mt-3 rounded-lg border border-[#49574a] bg-[#202820] p-3">
                <p className="text-sm text-[#d3dfcf]">Без боя · {restHealAmount > 0 ? `+${restHealAmount} HP и карта` : 'Выбор карты'}</p>
                <button className="btn-primary mt-2 w-full" onClick={() => { journal.log('junction',{choice:'rest'});junction.current = 'rest'; restHeal(); }}>Привал</button>
              </div>
              <div className="mt-2 rounded-lg border border-[#7f5147] bg-[#21262c] p-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#ffad98]">Элита · Высокий риск</p>
                <p className="mt-1 text-sm">Две волны · Избегай обвалов</p>
                <p className="mt-1 text-xs text-[#d5dae0]">Карта · {Math.floor(junctionLoot.coins)}{Number.isInteger(junctionLoot.coins) ? '' : `–${Math.ceil(junctionLoot.coins)}`} монет · Вещь {Math.round(junctionLoot.gearChance * 100)}%</p>
                {riskText && <p className="mt-2 text-xs text-[#ffad98]">{riskText}</p>}
                <button className="btn-sec mt-2 w-full" onClick={() => { journal.log('junction',{choice:'elite'});junction.current = 'elite'; showRoom(6); }}>Бой с элитой</button>
              </div>
            </>)}
            {ov.k === 'rest' && (<>
              <h2 className="font-display text-xl">Отдых</h2>
              <p className="mt-1 text-sm text-[#a0a5ab]">Без боя · Лечение и карта</p>
              <button className="btn-primary mt-2 w-full" onClick={restHeal}>Продолжить</button>

            </>)}
            {ov.k === 'perk' && <section aria-labelledby="perk-heading">
              <header className="perk-banner"><Sparkles size={18} aria-hidden="true" /><h2 id="perk-heading" className="font-display">{ov.opening ? 'Слава · первое умение' : chooseStyle ? 'Стиль боя' : 'Усиление'}</h2><Sparkles size={18} aria-hidden="true" /></header>
              <p className="perk-instruction">{chooseStyle ? 'Умение + стиль · До конца похода' : 'Выбери одно · До конца похода'}</p>
              <div className="perk-cards" style={{ gridTemplateColumns: `repeat(${ov.opts.length || 1}, minmax(0, 1fr))` }}>
                {ov.opts.map((o,i) => { const tactic = chooseStyle ? STYLE_ORDER[i] : undefined; const rarity = PERK_RARITY[o.rarity]; const combo=linksFor(taken.current,o.id)[0];
                  const partner = combinations.find(c=>c.pair.some(id=>id===o.id))?.pair.find(id=>id!==o.id); return (
                  <button key={o.id} className="perk-card" data-rarity={o.rarity} onClick={() => {
                    journal.log('pick',{id:o.id,tactic,combo});if (tactic) style.current = tactic;
                    if ((tactic || combo) && p.sound) sfx('link');
                    taken.current.add(o.id); eng.current!.addPerk(o.id); if (ov.opening) showRoom(1);
                    else {
                      if ((battleStats.training?.inspire ?? 0)) eng.current!.heal(.005*(battleStats.training?.inspire ?? 0));
                      setOv({ k: 'none' }); advance(nodeRef.current);
                    }
                  }}>
                    <small>{rarity.name} · {o.role === 'defense' ? 'Защита' : o.role === 'utility' ? 'Тактика' : 'Атака'}</small><b>{o.name}</b>
                    <Rune index={artIndex(o.id)}/>
                    <span className="perk-card-desc">{tactic && <span className="fight-style"><strong>{STYLE[tactic].name}</strong> · <Values text={STYLE[tactic].desc}/></span>}{o.id === 'eye' ? 'Крит +' + +(100*eyeBonus()).toFixed(1) + ' п. п. сейчас' : <Values text={o.desc}/>}{combo ? <span className="resonance"><b>{combo.name}</b>{combo.effect}</span> : partner && <small className="block">Связка: {perkName(partner)}</small>}{elementHint(o.id) && <small className="block text-amber-200">{elementHint(o.id)}</small>}</span>
                  </button>
                ); })}
              </div>
              {combinations.map((combo,i)=>combo.pair.every(id=>taken.current.has(id)) && <div className="active-link" key={combo.id}><Rune index={51+i}/><span><b>{combo.name}</b> · {combo.effect}</span></div>)}
              <div className="perk-footer">
                <button className="btn-sec" onClick={() => onExit(p)}>Сохранить и выйти</button>
                <button className="btn-sec" aria-expanded={showLearned} aria-controls="learned-perks" onClick={() => setShowLearned((v) => !v)}><BookOpen size={15} aria-hidden="true" />Усиления ({taken.current.size})</button>
              </div>
              {showLearned && <ul id="learned-perks" className="learned-perks">{taken.current.size
                ? PERKS.filter((perk) => taken.current.has(perk.id)).map((perk) => <li key={perk.id}><b>{perk.name}</b> · {perk.desc}</li>)
                : <li>В этом походе пока нет усилений.</li>}</ul>}
            </section>}
            {(ov.k === 'junction' || ov.k === 'rest') && <button className="btn-sec mt-2 w-full" onClick={() => onExit(p)}>На базу · сохранить забег</button>}
            {ov.k === 'end' && ov.win && !training && <section aria-labelledby="battle-result-title">
              <header className="battle-result-heading">
                <Trophy size={22} aria-hidden="true" />
                <div><h2 id="battle-result-title" className="font-display">Этаж {horizon} пройден</h2><p>{routeName(route)} · Время боя <strong className="tabular-nums">{floorTime(combatSeconds.current)}</strong></p></div>
              </header>
              {(openedFloor || openedRoute) && <p className="battle-result-unlock">{[openedFloor && `Открыт этаж ${p.maxHorizon}`, openedRoute && `Открыт режим «${routeName(openedRoute)}»`].filter(Boolean).join(' · ')}</p>}
              {total.beacon && <p className="battle-result-unlock">{total.beacon}</p>}
              {!!total.marksEarned && <div className="victory-marks">
                <span>Знаки экспедиции <strong>+{total.marksEarned}</strong></span>
                <span>{forgeMarks(p) >= S_REDEEM_COST ? 'Кузница · обмен S доступен' : <>Кузница · S {forgeMarks(p)}/{S_REDEEM_COST}</>}</span>
              </div>}
              {!!total.equipmentXp && <p className="text-xs text-center text-[#b6ddcd]">Снаряжение · +{total.equipmentXp} опыта</p>}
              {total.heroTicket && <p className="text-center text-sm text-[#ffe0a1]">Сундук героев · +1 бесплатное открытие в магазине</p>}
              {total.forgeHint && <p className="text-xs text-center text-[#ffdb9b]">{total.forgeHint}</p>}
              {total.bargainReward && <p className="battle-result-unlock">{total.bargainReward}</p>}
              {p.keeperChest?.length ? <KeeperChest items={p.keeperChest} choose={id=>{
                const item=claimKeeperItem(p,id);
                if (item) { saveProfile(p); setTotal(old=>({...old,items:[...old.items,item],bargainReward:'Смотритель · предмет добавлен в добычу'})); }
              }}/> : null}
              <BattleLoot r={total} heroName={hero.name} />
              <button className="btn-primary w-full" onClick={() => onExit(p)}>{p.keeperChest?.length?'Выбрать на базе':'На базу'}</button>
              <details className="battle-result-details">
                <summary>Подробнее о бое</summary>
                <p>Главная угроза: {worst()}</p>
              </details>
            </section>}
            {ov.k === 'end' && (training || !ov.win) && (<>
              <h2 className="font-display text-2xl" style={{ color: ov.win ? '#f2b544' : '#d9543f' }}>
                {training ? (ov.win ? `${BIOMES[biome].boss} повержен(а)` : 'Тренировка окончена') : ov.win ? 'Победа!' : 'Поражение'}
              </h2>
              {!training && <p className="mt-1 text-sm text-[#c1c6cc]">{`${node - 1} из 9 комнат · ${total.coins ? `Сохранено ${SALVAGE_PERCENT}%: +${total.coins} монет` : 'Без добычи'}`}</p>}
              {!ov.win && ov.src && LESSONS[ov.src] && <div className="mt-3 rounded-md border border-[#804b41] bg-[#21262c] px-3 py-2 text-sm">
                <b className="text-[#ffad98]">{ATTACK_NAMES[ov.src]}</b><p className="mt-1 text-[#d5dae0]">{LESSONS[ov.src]}{ov.src === 'motherFan' || ov.src === 'motherRoot' ? ` Ярость — ниже ${phase}% здоровья.` : ''}</p>
              </div>}
              <button className="btn-primary mt-2 w-full" onClick={() => onExit(p)}>На базу</button>
              {(training || (!ov.win && node === 9)) && <button className="btn-sec mt-2 w-full" onClick={() => { if (training) retryTraining(); else onTrain(horizon, route); }}>{training ? 'Повторить' : 'Тренировка с боссом'} · {routeName(route)}<small className="block">Без наград и усилений похода</small></button>}
              <details className="mt-3 border-t border-[#363b41] text-xs text-[#c1c6cc]">
                <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold"><span aria-hidden="true">＋</span> Подробнее о бое</summary>
                <p className="mt-1">Больше всего урона: {worst()}</p>
              </details>
            </>)}
          </div>
        </div>
      )}
    </div>
  );
}

const LootArt = ({ icon, base }: { icon?: string; base?: string }) => <img className="battle-loot-art" width={22} height={22} alt="" src={base ? `./assets/item/${base}.webp` : `./assets/ui/${icon}.png`} />;

function BattleLoot({ r, heroName }: { r: Reward; heroName: string }) {
  const shards = new Map<string, number>();
  const found = new Map<string, number>();
  for (const { id, amount, complete } of r.relicDrops ?? []) {
    const list = complete ? found : shards;
    list.set(id, (list.get(id) ?? 0) + (complete ? 1 : amount));
  }
  const loot: { key: string; label: string; value: number; art: React.ReactNode; note?: string; tier?: string; color?: string; rank?: number }[] = [
    { key: 'coins', label: 'Монеты', value: r.coins, art: <LootArt icon="coin" /> },
    { key: 'xp', label: 'Опыт игрока', value: r.xp, art: <Award size={20} color="#b6db93" /> },
    ...r.items.map((item) => ({ key: `item-${item.id}`, label: itemName(item), note: Q_NAMES[item.q], tier: Q_NAMES[item.q], color: Q_COLORS[item.q], rank: itemQualityRank(item), value: 1,
      art: <span className="battle-loot-frame" style={{ borderColor: Q_COLORS[item.q] }}><LootArt base={item.base} /></span> })),
    ...[...shards, ...found].flatMap(([id, value], i) => {
      const relic = RELIC_BY_ID.get(id);
      if (!relic) return [];
      const whole = i >= shards.size;
      return [{ key: `relic-${i}-${id}`, label: relic.name, value, tier: RELIC_RARITIES[relic.tier].name, color: RELIC_RARITIES[relic.tier].color, rank: [1,3,5,8][relic.tier],
        note: (whole ? 'Целая реликвия' : 'Осколки реликвии') + ' · ' + RELIC_RARITIES[relic.tier].name,
        art: <span className="battle-loot-frame" style={{ borderColor: RELIC_RARITIES[relic.tier].color }}><RelicIcon relic={relic} size={22} />{!whole && <i aria-hidden="true">◇</i>}</span> }];
    }),
    { key: 'hero-xp', label: 'Мастерство героя', note: heroName, value: r.heroXp ?? 0, art: <Trophy size={19} color="#e9c377" /> },
    { key: 'hero-ticket', label: 'Сундук героев', note: 'Бесплатное открытие в магазине', value: r.heroTicket ? 1 : 0, art: <img width="30" height="30" src="./assets/ui/shop-chest.webp" alt="" /> },
  ].filter(({ value }) => value > 0);
  const category = (key: string) => key.startsWith('item-') ? 0 : key.startsWith('relic-') ? 1 : 2;
  loot.sort((a, b) => category(a.key) - category(b.key) || (b.rank ?? -1) - (a.rank ?? -1));
  return <section className="battle-reward" aria-labelledby="battle-reward-title">
    <h3 id="battle-reward-title">Добыча</h3>
    {loot.length ? <ul className="battle-reward-grid">{loot.map(({ key, label, value, art, note, tier, color }) => <li key={key}>
      <Popover.Root>
        <Popover.Trigger className="battle-reward-tile" data-ranked={tier ? 'yes' : undefined} style={color ? { '--loot': color } as React.CSSProperties : undefined} type="button" aria-label={`${label}${note ? `, ${note}` : ''}: +${value}`}>
          {art}<b>+{value.toLocaleString('ru-RU')}</b>{tier && <small>{tier}</small>}
        </Popover.Trigger>
        <Popover.Portal><Popover.Content className="battle-reward-tip" aria-label={label} sideOffset={5} collisionPadding={10} onOpenAutoFocus={(event) => event.preventDefault()}>
          <strong>{label} · +{value.toLocaleString('ru-RU')}</strong>{note && <p>{note}</p>}
        </Popover.Content></Popover.Portal>
      </Popover.Root>
    </li>)}</ul> : <p>Нет добычи</p>}
  </section>;
}

function TrailStep({ index,current,kind }:{index:number;current:number;kind:string}) {
  const done=index<current;
  return <>{index>1 && <i className={index<=current?'lit':''}/>}
    <span data-step={done?'done':index===current?'current':'locked'}>
      {done?<Check size={13}/>:kind==='trial'?<Sparkles size={13} color="#ffce72"/>:kind==='boss'?<Skull size={14}/>:kind==='elite'?<Crown size={13}/>:kind==='rest'?<GitFork size={13}/>:index}
    </span></>;
}
