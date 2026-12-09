import { useEffect, useRef, useState } from 'react';
import { Engine, H, W, ROWS, setRows, PERKS, ATTACK_NAMES, LESSONS, makeRoom, NODE_KINDS, loadSprites, type Hud, type RoomSpec } from './engine';
import { sfx, unlockAudio } from './sfx';
import { rollRoom, commitRoom, biomeOf, BIOMES, MAX_OPEN_HORIZON, lawsOf, LAWS, contractEvent, schoolPower, SCHOOLS, type Roll, heroStats, mergeReward, emptyReward, saveProfile, Q_COLORS, Q_NAMES, itemName, type Profile, type Reward, type RunSave } from './model';
import { skinOf, ENGRAVINGS } from './model';

type Overlay =
  | { k: 'none' } | { k: 'perk'; opts: typeof PERKS } | { k: 'rest' }
  | { k: 'end'; win: boolean; src?: string } | { k: 'pause' };

const NODE_LABEL: Record<string, string> = { fight: 'Бой', elite: 'Элита', rest: 'Отдых', boss: 'Босс' };

export default function Run({ profile, training, resume, onExit }: { profile: Profile; training: boolean; resume?: RunSave | null; onExit: (p: Profile) => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const eng = useRef<Engine | null>(null);
  const [node, setNode] = useState(training ? 9 : resume?.node ?? 1);
  const [hud, setHud] = useState<Hud>({ hp: 1, max: 1, shield: 0, flask: 1, flaskCd: 0, alive: 0 });
  const [ov, setOv] = useState<Overlay>({ k: 'none' });
  const [total, setTotal] = useState<Reward>(resume?.total ?? emptyReward());
  const totalRef = useRef(total); totalRef.current = total;
  const [roomGain, setRoomGain] = useState<Reward | null>(null);
  const [stickUi, setStickUi] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const nodeRef = useRef(node);
  const taken = useRef(new Set<string>(resume?.perks ?? []));
  const p = profile;
  const roll = useRef<Roll | null>(null);
  const biome = biomeOf(p.horizon); const B = BIOMES[biome]; const laws = lawsOf(p.horizon);
  // Поле занимает всю высоту под HUD: ширина 12 клеток, высота 16–22 клетки по пропорциям экрана.
  const [rows] = useState(() => {
    const w = Math.min(window.innerWidth, 480), h = window.innerHeight - 58;
    setRows(h / (w / 12)); return ROWS;
  });
  void rows;
  /** Снимок на границе комнаты: приёмы, здоровье и предопределённый дроп. */
  const snap = (n: number, cleared: boolean, t: Reward = totalRef.current) => {
    if (training) return; const e = eng.current!;
    p.run = { h: p.horizon, node: n, cleared, perks: [...taken.current], hp: e.hero.hp, max: e.hero.max, flask: e.flask, roll: cleared ? null : roll.current, total: t };
    saveProfile(p);
  };
  const startRoom = (spec: RoomSpec, saved?: Roll | null) => {
    const kills = spec.waves.reduce((n, w) => n + w.length, 0);
    roll.current = training ? null : saved ?? rollRoom(p, spec.kind, kills, spec.node, biome);
    snap(spec.node, false);
    eng.current!.setDrops(roll.current?.vis ?? []);
    eng.current!.startRoom(spec);
  };

  const nextOverlay = (n: number) => {
    if ([2, 3, 5].includes(n) && !training) {
      const pool = PERKS.filter((x) => !taken.current.has(x.id)).sort(() => Math.random() - 0.5).slice(0, 3);
      setOv({ k: 'perk', opts: pool });
    } else advance(n);
  };
  const advance = (n: number) => {
    const next = n + 1;
    if (next === 6) { setNode(6); nodeRef.current = 6; setOv({ k: 'rest' }); snap(6, false); return; }
    setNode(next); nodeRef.current = next; setOv({ k: 'none' }); setRoomGain(null);
    startRoom(makeRoom(next, p.horizon));
  };

  useEffect(() => {
    const st = heroStats(p);
    const e = new Engine(cv.current!, st, {
      onHud: setHud,
      onClear: (kills) => {
        const n = nodeRef.current;
        if (training) { setOv({ k: 'end', win: true }); return; }
        p.stats.kills = (p.stats.kills ?? 0) + kills;
        const kind = NODE_KINDS[n - 1] as 'fight' | 'elite' | 'boss';
        const r = commitRoom(p, roll.current!);
        const cn = contractEvent(p, { wallKills: e.wallKills }); if (cn) r.notes.push(cn);
        if (kind === 'boss') {
          p.stats.wins++; if (p.sound) sfx('win');
          const seenBefore = !!p.flags[B.seen]; p.flags[B.seen] = true;
          const cb = contractEvent(p, { boss: biome, seenBefore, flaskUsed: e.flaskUsed }); if (cb) r.notes.push(cb);
          if (p.horizon === p.maxHorizon && p.maxHorizon < MAX_OPEN_HORIZON) { p.maxHorizon++; p.horizon = p.maxHorizon; }
        }
        const nt = mergeReward(totalRef.current, r); totalRef.current = nt;
        if (kind === 'boss') p.run = null; else snap(n, true, nt); // награда и снимок — одной записью
        saveProfile(p);
        setTotal(nt); setRoomGain(r);
        if (kind === 'boss') setOv({ k: 'end', win: true }); else nextOverlay(n);
      },
      onDeath: (src) => {
        p.lastLesson = src; if (nodeRef.current === 9) p.flags[B.seen] = true; if (!training) p.run = null; saveProfile(p);
        setOv({ k: 'end', win: false, src });
      },
    }, p.shake);
    const book = p.books[p.school];
    e.school = p.school; e.schoolPow = book.rank > 0 ? schoolPower(p, p.school) : 0; e.branch = book.branch; e.sound = p.sound;
    e.markDmg = p.school === 'mark' ? e.schoolPow : 0;
    e.trail = p.trail; e.skin = skinOf(p.trail); { const en = ENGRAVINGS.find((x) => x.id === p.engraving); e.engr = en ? { c: en.c, rune: en.rune } : null; } loadSprites(); eng.current = e;
    if (resume && !training) {
      for (const id of resume.perks) e.addPerk(id);
      e.hero.max = resume.max; e.hero.hp = resume.hp; e.flask = resume.flask;
      if (resume.cleared) { setTimeout(() => nextOverlay(resume.node), 0); }
      else if (resume.node === 6) setOv({ k: 'rest' });
      else startRoom(makeRoom(resume.node, p.horizon), resume.roll);
    } else {
      e.flask = 1 + (p.takePotion && !training && p.potions > 0 ? 1 : 0);
      if (e.flask === 2) { p.potions--; saveProfile(p); }
      if (!training) p.stats.runs++;
      startRoom(makeRoom(training ? 9 : 1, p.horizon));
    }
    const vis = () => { if (document.hidden) setOv((o) => (o.k === 'none' ? { k: 'pause' } : o)); };
    document.addEventListener('visibilitychange', vis);
    return () => { e.destroy(); document.removeEventListener('visibilitychange', vis); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (eng.current) eng.current.paused = ov.k !== 'none'; }, [ov]);

  const root = useRef<HTMLDivElement>(null);
  const toWorld = (ev: React.PointerEvent) => {
    const r = root.current!.getBoundingClientRect(), c = cv.current!.getBoundingClientRect();
    return { x: ev.clientX - r.left, y: ev.clientY - r.top, s: W / c.width };
  };
  const down = (ev: React.PointerEvent) => {
    unlockAudio();
    if (ov.k !== 'none' || (ev.target as HTMLElement).closest('button')) return;
    try { root.current!.setPointerCapture(ev.pointerId); } catch { /* iOS */ }
    const w = toWorld(ev); eng.current?.pointerDown(ev.pointerId, w.x * w.s, w.y * w.s); setStickUi({ x: w.x, y: w.y, dx: 0, dy: 0 });
  };
  const move = (ev: React.PointerEvent) => {
    const w = toWorld(ev); eng.current?.pointerMove(ev.pointerId, w.x * w.s, w.y * w.s);
    setStickUi((s) => s && { ...s, dx: Math.max(-35, Math.min(35, w.x - s.x)), dy: Math.max(-35, Math.min(35, w.y - s.y)) });
  };
  const up = (ev: React.PointerEvent) => { eng.current?.pointerUp(ev.pointerId); setStickUi(null); };

  const worst = () => {
    const d = eng.current?.dmgBy ?? {}; const k = Object.keys(d).sort((a, b) => d[b] - d[a])[0];
    return k ? `${ATTACK_NAMES[k] ?? k} — ${d[k]} урона` : 'Без попаданий!';
  };
  const restHeal = () => { eng.current!.heal(0.3); setOv({ k: 'none' }); advance(6); };
  const restPerk = () => setOv({ k: 'perk', opts: PERKS.filter((x) => !taken.current.has(x.id)).sort(() => Math.random() - 0.5).slice(0, 3) });

  const hpPct = (hud.hp / hud.max) * 100;
  const kind = NODE_KINDS[node - 1];

  return (
    <div ref={root} className="relative flex h-full flex-col bg-[#121014] select-none" style={{ touchAction: 'none' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      <div className="flex items-center gap-2 px-2 py-1">
        <button aria-label="Пауза" onClick={() => setOv({ k: 'pause' })} className="h-11 w-11 shrink-0 rounded-md border border-[#3a3440] bg-[#27232b] text-[#ece6da]">II</button>
        <div className="flex-1">
          <div className="relative h-4 overflow-hidden rounded bg-[#27232b]">
            <div className="h-full bg-[#d9543f] transition-all" style={{ width: `${hpPct}%` }} />
            {hud.shield > 0 && <div className="absolute inset-y-0 right-0 bg-[#7fb3d9]/70" style={{ width: `${Math.min(100, (hud.shield / hud.max) * 100)}%` }} />}
            <span className="absolute inset-0 text-center text-[11px] font-semibold leading-4 text-[#ece6da]">{hud.hp} / {hud.max}</span>
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-[#a59d92]">
            <span>{training ? 'Тренировка' : `${node}/9 · ${NODE_LABEL[kind]}`}</span>
            <span>{B.name} · {p.horizon}{laws.length ? ` · ${laws.map((l) => LAWS[l].name).join(', ')}` : ''}</span>
          </div>
        </div>
      </div>
      <div className="flex gap-0.5 px-2 pb-0.5">
        {NODE_KINDS.map((k, i) => (
          <div key={i} className="h-1.5 flex-1 rounded" style={{ background: i + 1 < node ? '#f2b544' : i + 1 === node ? '#ece6da' : k === 'boss' ? '#a8573f' : '#3a3440' }} />
        ))}
      </div>
      {hud.boss && (
        <div className="mx-2 mb-1 h-2 overflow-hidden rounded bg-[#27232b]"><div className="h-full bg-[#a8573f]" style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} /></div>
      )}
      <div className="relative mx-auto w-full" style={{ maxWidth: `min(100%, calc((100dvh - 58px) * ${W / H}))` }}>
        <canvas ref={cv} className="block w-full" style={{ aspectRatio: `${W}/${H}` }} />
        <button aria-label="Зелье" onClick={() => eng.current?.useFlask()} disabled={hud.flask <= 0 || hud.flaskCd > 0}
          className={`absolute bottom-2 ${p.flaskLeft ? 'left-2' : 'right-2'} h-12 w-12 rounded-full border-2 border-[#6fbf73] bg-[#1d1a20]/85 text-sm font-semibold text-[#6fbf73] disabled:opacity-40`}>
          🧪{hud.flask}
        </button>
      </div>
      {node === 1 && !training && p.stats.runs <= 1 && <div className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-[11px] text-[#a59d92]">Тяни палец где угодно. Стой — стреляешь.</div>}
        {stickUi && (
          <div className="pointer-events-none absolute z-10 h-[70px] w-[70px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#ece6da]/30" style={{ left: stickUi.x, top: stickUi.y }}>
            <div className="absolute left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f2b544]/60" style={{ transform: `translate(calc(-50% + ${stickUi.dx}px), calc(-50% + ${stickUi.dy}px))` }} />
          </div>
        )}

      {ov.k !== 'none' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-[360px] rounded-lg border border-[#3a3440] bg-[#1d1a20] p-4 text-[#ece6da]">
            {ov.k === 'pause' && (<>
              <h2 className="font-display text-xl">Пауза</h2>
              <p className="mt-1 text-sm text-[#a59d92]">Время остановлено.</p>
              <button className="btn-primary mt-4 w-full" onClick={() => setOv({ k: 'none' })}>Продолжить</button>
              <button className="btn-sec mt-2 w-full" onClick={() => { if (!training) { p.run = null; saveProfile(p); } setOv({ k: 'end', win: false, src: '' }); }}>Выйти из забега</button>
            </>)}
            {ov.k === 'rest' && (<>
              <h2 className="font-display text-xl">Отдых</h2>
              <p className="mt-1 text-sm text-[#a59d92]">Выбери одно:</p>
              <button className="btn-primary mt-4 w-full" disabled={hud.hp >= hud.max} onClick={restHeal}>❤ +30% HP</button>
              <button className="btn-sec mt-2 w-full" onClick={restPerk}>✦ Ещё одно умение</button>
            </>)}
            {ov.k === 'perk' && (<>
              {roomGain && <GainLine r={roomGain} />}
              <h2 className="font-display mt-2 text-xl">Выбери умение</h2>
              <p className="text-xs text-[#a59d92]">До конца забега.</p>
              <div className="mt-3 space-y-2">
                {ov.opts.map((o) => (
                  <button key={o.id} className="w-full rounded-lg border border-[#3a3440] bg-[#27232b] p-3 text-left active:border-[#f2b544]"
                    onClick={() => { taken.current.add(o.id); eng.current!.addPerk(o.id); setOv({ k: 'none' }); advance(nodeRef.current); }}>
                    <div className="font-semibold text-[#f2b544]">{o.name}</div>
                    <div className="text-xs text-[#a59d92]">{o.desc}</div>
                  </button>
                ))}
              </div>
            </>)}
            {ov.k === 'end' && (<>
              <h2 className="font-display text-2xl" style={{ color: ov.win ? '#f2b544' : '#d9543f' }}>
                {training ? (ov.win ? `${BIOMES[biome].boss} повержен(а)` : 'Тренировка окончена') : ov.win ? 'Победа!' : 'Поражение'}
              </h2>
              {!training && <p className="mt-1 text-sm text-[#a59d92]">{ov.win ? `Открыт этаж ${p.maxHorizon}.` : `Комнат пройдено: ${node - 1} из 9. Добыча сохранена.`}</p>}
              {!ov.win && ov.src && LESSONS[ov.src] && (
                <div className="mt-3 rounded border border-[#d9543f]/50 bg-[#d9543f]/10 p-2 text-sm">
                  <b>{ATTACK_NAMES[ov.src]}:</b> {LESSONS[ov.src]}
                </div>
              )}
              <div className="mt-3 text-sm"><span className="text-[#a59d92]">Больше всего урона: </span>{worst()}</div>
              {!training && <div className="mt-3"><GainLine r={total} title="Добыча забега" /></div>}
              {!training && total.items.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">{total.items.map((it) => (
                  <span key={it.id} className="rounded border px-1.5 py-0.5 text-xs" style={{ borderColor: Q_COLORS[it.q], color: Q_COLORS[it.q] }}>{itemName(it)} · {Q_NAMES[it.q]}</span>
                ))}</div>
              )}
              {ov.win && !training && (
                <p className="mt-3 text-sm text-[#ece6da]">{B.matName}: {p[B.mat]} (выкройка — 2, клеймо — 3). {p.legendTarget && `${B.legend}: ${p[B.pity]}/12 побед без трофея; осталось не более ${12 - p[B.pity]}.`}</p>
              )}
              {!training && <p className="mt-1 text-xs text-[#a59d92]">Навык: {SCHOOLS[p.school].name}{p.books[p.school].rank ? `, ранг ${p.books[p.school].rank}` : ' (не изучена)'}</p>}
              {total.notes.map((n, i) => <p key={i} className="mt-1 text-xs text-[#f2b544]">✦ {n}</p>)}
              <button className="btn-primary mt-4 w-full" onClick={() => { saveProfile(p); onExit(p); }}>На базу</button>
            </>)}
          </div>
        </div>
      )}
    </div>
  );
}

function GainLine({ r, title = 'Комната зачищена' }: { r: Reward; title?: string }) {
  const parts = [
    r.coins && `${r.coins} мон.`, r.ore && `${r.ore} руды`, r.scrolls && `${r.scrolls} свит.`, r.pages && `${r.pages} стр.`,
    r.horns && `${r.horns} рог`, r.leaves && `${r.leaves} жив. стр.`, r.tongues && `${r.tongues} бронз. язык`, r.potions && `${r.potions} зелье`, r.xp && `${r.xp} опыта`, r.items.length && `${r.items.length} вещ.`,
  ].filter(Boolean);
  return <div className="text-xs text-[#a59d92]"><span className="text-[#ece6da]">{title}:</span> {parts.join(' · ') || '—'}</div>;
}
