// Боевой движок: один 2D-холст, мир 12×16 клеток, фиксированный шаг 1/30 с.
import { dmgMulH, hpMul, biomeOf, Q_COLORS, type HeroStats, type DropVis, type Biome } from './model';

const SPR: Record<string, HTMLImageElement> = {};
export function loadSprites() {
  const add = (k: string, src: string) => { if (SPR[k]) return; const i = new Image(); i.src = src; SPR[k] = i; };
  for (const n of ['hero', 'salt', 'moth', 'watcher', 'root', 'binder', 'bull', 'mother']) add(n, `./assets/spr/${n}.png`);
  for (const n of ['coin', 'ore', 'scroll', 'page', 'horn', 'livepage', 'potion']) add('i_' + n, `./assets/ui/${n}.png`);
}
const ok = (i?: HTMLImageElement) => !!i && i.complete && i.naturalWidth > 0;
interface Pickup { x: number; y: number; vx: number; vy: number; kind: string; q?: number; age: number; got?: boolean }
const Q_LABEL = ['Простая вещь', 'Добротная вещь', 'Редкая вещь!', 'ЭПИЧЕСКАЯ ВЕЩЬ!', 'ЛЕГЕНДА!'];

export const COLS = 12, ROWS = 16, CELL = 30, W = COLS * CELL, H = ROWS * CELL;
const STEP = 1 / 30;

export type EType = 'salt' | 'moth' | 'watcher' | 'root' | 'binder' | 'bull' | 'mother';
export const ENAMES: Record<EType, string> = {
  salt: 'Солевик', moth: 'Мольписец', watcher: 'Смотритель', root: 'Корневик', binder: 'Переплётчик', bull: 'Шахтный Бык', mother: 'Мать Страниц',
};
export const ATTACK_NAMES: Record<string, string> = {
  salt: 'Кирка Солевика', moth: 'Чернильная капля', watcher: 'Бросок Смотрителя', root: 'Корень из-под пола',
  motherFan: 'Веер капель Матери', motherRoot: 'Корни Матери Страниц', bullCharge: 'Рывок Быка', bullStomp: 'Топот Быка', bullBack: 'Обратный рывок Быка', echo: 'Эхо элиты',
};
export const LESSONS: Record<string, string> = {
  salt: 'Солевик поднимает кирку на 0,6 с. Сделай шаг назад — и у тебя 0,9 с на выстрел.',
  moth: 'Мольписец фиксирует направление при раскрытии крыльев. Уходи вбок, а не назад, или прячься за колонну.',
  watcher: 'Щит Смотрителя спереди. Подведи его рывок в стену — спина откроется на 1,5 с.',
  root: 'Корневик бьёт туда, где ты стоял. Короткий шаг в сторону, не беги через весь зал.',
  binder: 'Переплётчик тянет нить к раненому союзнику 2 с. Прямое попадание в него прерывает лечение.',
  motherFan: 'Мать Страниц раскрывает листы-укрытия, затем пускает веер из пяти капель. Встань за лист.',
  motherRoot: 'Корни бьют по двум твоим последним позициям с шагом 0,7 с. Уводи их к краю и стреляй из центра.',
  bullCharge: 'Бык фиксирует линию за 1 с. Встань за опору — он застрянет на 1,8 с.',
  bullStomp: 'В кольце топота есть разрыв шириной 2 клетки — он отмечен лучом заранее.',
  bullBack: 'Ниже 50% Бык делает обратный рывок с фиолетовым сигналом. Не стой у него за спиной.',
  echo: 'Эхо повторяет атаку элиты через 1,3 с по штрихованному следу. Не возвращайся в него.',
};

export interface Rect { x: number; y: number; w: number; h: number; hp?: number; leaf?: boolean }
export interface RoomSpec {
  kind: 'fight' | 'elite' | 'boss'; node: number; horizon: number;
  waves: { type: EType; mod?: 'echo' | 'sealed' }[][]; pillars: Rect[];
}

interface Enemy {
  id: number; type: EType; x: number; y: number; r: number; hp: number; max: number;
  st: 'spawn' | 'pos' | 'sig' | 'atk' | 'rec' | 'stun'; t: number; cd: number;
  fx: number; fy: number; dash: number; mod?: 'echo' | 'sealed'; elite: boolean;
  shield: number; attacks: number; marks: number; dot: number; dotT: number;
  charges: number; back: boolean; ax: number; ay: number; hitHero: boolean; slow: number; link: number;
}
interface Arrow { x: number; y: number; vx: number; vy: number; dist: number; dmg: number; crit: boolean; pierce: number; hit: Set<number>; target: number; ranged: number }
interface Shot { x: number; y: number; vx: number; vy: number; dmg: number; src: string }
interface Hazard { kind: 'arc' | 'circle' | 'ring'; x: number; y: number; r: number; dir: number; half: number; t: number; dmg: number; src: string; echo?: boolean; R?: number; gap?: number; fired?: boolean }
interface Fx { x: number; y: number; t: number; text: string; color: string }

export const PERKS = [
  { id: 'split', name: 'Раздвоение', desc: 'Две параллельные стрелы летят точно в цель, по 65% урона каждая (130% при попадании обеими). Боковой разнос помогает задеть соседа.' },
  { id: 'pierce', name: 'Просвет', desc: 'Одно пробитие: второй враг получает 65% урона.' },
  { id: 'sole', name: 'Мягкая подошва', desc: 'Первая остановка после 2 клеток пути даёт щит 8 на 1 с (раз в 4 с).' },
  { id: 'ember', name: 'Уголь', desc: 'Попадание поджигает: 9 урона за 3 с. Повтор обновляет, не складывает.' },
  { id: 'string', name: 'Тугая тетива', desc: 'Период атаки −12%.' },
  { id: 'hide', name: 'Дублёная кожа', desc: '+24 к максимуму здоровья и сразу лечит на 24.' },
  { id: 'eye', name: 'Зоркий глаз', desc: '+10 п.п. шанса крита (общий предел 30%).' },
];

export interface Hud { hp: number; max: number; shield: number; flask: number; flaskCd: number; alive: number; boss?: { hp: number; max: number } }
export interface EngineCb { onClear: (kills: number) => void; onDeath: (src: string) => void; onHud: (h: Hud) => void }

const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

function segRect(x0: number, y0: number, dx: number, dy: number, r: Rect, pad: number): number {
  let t0 = 0, t1 = 1;
  const ax = [r.x - pad, r.x + r.w + pad], ay = [r.y - pad, r.y + r.h + pad];
  for (const [p, d, lo, hi] of [[x0, dx, ax[0], ax[1]], [y0, dy, ay[0], ay[1]]] as const) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return Infinity; continue; }
    let a = (lo - p) / d, b = (hi - p) / d; if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return Infinity;
  }
  return t0;
}
function segCircle(x0: number, y0: number, dx: number, dy: number, cx: number, cy: number, r: number): number {
  const fx = x0 - cx, fy = y0 - cy, a = dx * dx + dy * dy, b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0; const D = b * b - 4 * a * c; if (D < 0 || a === 0) return Infinity;
  const t = (-b - Math.sqrt(D)) / (2 * a); return t >= 0 && t <= 1 ? t : Infinity;
}

export class Engine {
  private ctx: CanvasRenderingContext2D; private hatch: CanvasPattern | null = null; private hatchV: CanvasPattern | null = null;
  private raf = 0; private last = 0; private acc = 0; private running = false; paused = false;
  private spec!: RoomSpec; private pillars: Rect[] = [];
  private enemies: Enemy[] = []; private arrows: Arrow[] = []; private shots: Shot[] = []; private hazards: Hazard[] = []; private fx: Fx[] = [];
  private waveIdx = 0; private kills = 0; private nextId = 1; private cleared = false; private clearT = 0;
  hero = { x: 6, y: 13, vx: 0, vy: 0, hp: 120, max: 120, inv: 0, still: 0, cd: 0, shield: 0, shieldT: 0, run: 0, soleCd: 0, pierceCd: 0, critCd: 0, flaskCd: 0, aim: -Math.PI / 2, target: -1, dead: false };
  flask = 1; perks = new Set<string>(); dmgBy: Record<string, number> = {};
  private stick = { on: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 };
  private shakeT = 0; private hudT = 0;
  biome: Biome = 'salt'; private drops: Pickup[] = []; private dropQueue: DropVis[] = []; private delayed: { t: number; fn: () => void }[] = [];
  setDrops(v: DropVis[]) { this.dropQueue = [...v]; }

  constructor(private canvas: HTMLCanvasElement, private stats: HeroStats, private cb: EngineCb, public shake = true) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    this.ctx = canvas.getContext('2d')!; this.ctx.scale(dpr, dpr);
    this.hatch = this.mkHatch('rgba(217,84,63,0.55)'); this.hatchV = this.mkHatch('rgba(178,122,217,0.6)');
    this.hero.max = stats.maxHp; this.hero.hp = stats.maxHp;
    document.addEventListener('visibilitychange', this.onVis);
  }
  private mkHatch(color: string) {
    const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d')!;
    g.strokeStyle = color; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 8); g.lineTo(8, 0); g.moveTo(-2, 2); g.lineTo(2, -2); g.moveTo(6, 10); g.lineTo(10, 6); g.stroke();
    return this.ctx.createPattern(c, 'repeat');
  }
  private onVis = () => { if (document.hidden) this.paused = true; };
  destroy() { this.running = false; cancelAnimationFrame(this.raf); document.removeEventListener('visibilitychange', this.onVis); }

  // ——— Ввод: плавающий стик ———
  pointerDown(id: number, x: number, y: number) { if (this.stick.on) return; this.stick = { on: true, id, ox: x, oy: y, dx: 0, dy: 0 }; }
  pointerMove(id: number, x: number, y: number) { if (this.stick.on && id === this.stick.id) { this.stick.dx = x - this.stick.ox; this.stick.dy = y - this.stick.oy; } }
  pointerUp(id: number) { if (id === this.stick.id) this.stick = { on: false, id: -1, ox: 0, oy: 0, dx: 0, dy: 0 }; }

  addPerk(id: string) {
    this.perks.add(id);
    if (id === 'hide') { this.hero.max += 24; this.hero.hp = Math.min(this.hero.max, this.hero.hp + 24); }
  }
  heal(frac: number) { this.hero.hp = Math.min(this.hero.max, this.hero.hp + Math.round(this.hero.max * frac)); this.emitHud(); }
  useFlask(): boolean {
    const h = this.hero; if (this.flask <= 0 || h.hp >= h.max || h.flaskCd > 0 || h.dead) return false;
    this.flask--; h.flaskCd = 4; this.heal(0.25); this.addFx(h.x, h.y - 0.6, `+${Math.round(h.max * 0.25)}`, '#6fbf73'); return true;
  }

  startRoom(spec: RoomSpec) {
    this.spec = spec; this.pillars = spec.pillars.map((p) => ({ ...p }));
    this.enemies = []; this.arrows = []; this.shots = []; this.hazards = []; this.fx = [];
    this.waveIdx = 0; this.kills = 0; this.cleared = false; this.clearT = 0;
    this.biome = biomeOf(spec.horizon); this.drops = []; this.delayed = [];
    Object.assign(this.hero, { x: 6, y: 14.2, vx: 0, vy: 0, inv: 0, still: 0, cd: 0, shield: 0, run: 0, target: -1 });
    this.spawnWave();
    if (!this.running) { this.running = true; this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); }
  }

  private spawnWave() {
    const wave = this.spec.waves[this.waveIdx]; if (!wave) return;
    const h = this.spec.horizon;
    for (const w of wave) {
      let x = 6, y = 4;
      for (let k = 0; k < 40; k++) {
        x = 1 + Math.random() * 10; y = w.type === 'bull' || w.type === 'mother' ? 3 : 1 + Math.random() * 8;
        if (dist(x, y, this.hero.x, this.hero.y) >= 3 && !this.inPillar(x, y, 0.6)) break;
      }
      const base = { salt: 60, moth: 45, watcher: 90, root: 75, binder: 60, bull: 960, mother: 880 }[w.type];
      const elite = !!w.mod; const max = Math.round(base * hpMul(h) * (elite ? 2.5 : 1));
      this.enemies.push({
        id: this.nextId++, type: w.type, x, y, r: w.type === 'bull' ? 0.7 : w.type === 'mother' ? 0.85 : elite ? 0.45 : 0.36, hp: max, max,
        st: 'spawn', t: 1, cd: 1 + Math.random(), fx: 0, fy: 1, dash: 0, mod: w.mod, elite, shield: 0, attacks: 0,
        marks: 0, dot: 0, dotT: 0, charges: 0, back: false, ax: 0, ay: 0, hitHero: false, slow: 0, link: 0,
      });
    }
    this.waveIdx++;
  }

  private loop = (ts: number) => {
    if (!this.running) return;
    const dt = Math.min((ts - this.last) / 1000, 0.25); this.last = ts;
    if (!this.paused) {
      this.acc += dt; let n = 0;
      while (this.acc >= STEP && n < 3) { this.update(STEP); this.acc -= STEP; n++; }
      if (n === 3) this.acc = 0; // длинная задержка — мир замедляется, снаряды не телепортируются
    }
    this.render();
    this.hudT -= dt; if (this.hudT <= 0) { this.hudT = 0.1; this.emitHud(); }
    this.raf = requestAnimationFrame(this.loop);
  };

  private emitHud() {
    const b = this.enemies.find((e) => e.type === 'bull' || e.type === 'mother' || e.elite);
    this.cb.onHud({
      hp: Math.max(0, Math.ceil(this.hero.hp)), max: this.hero.max, shield: this.hero.shield, flask: this.flask,
      flaskCd: this.hero.flaskCd, alive: this.enemies.length, boss: b ? { hp: Math.max(0, b.hp), max: b.max } : undefined,
    });
  }

  private inPillar(x: number, y: number, pad: number) {
    return this.pillars.some((p) => x > p.x - pad && x < p.x + p.w + pad && y > p.y - pad && y < p.y + p.h + pad);
  }
  private moveCircle(o: { x: number; y: number }, dx: number, dy: number, r: number): boolean {
    let bumped = false;
    const tryAxis = (nx: number, ny: number) => {
      if (nx < r || nx > COLS - r || ny < r || ny > ROWS - r || this.inPillar(nx, ny, r)) { bumped = true; return false; }
      o.x = nx; o.y = ny; return true;
    };
    tryAxis(o.x + dx, o.y); tryAxis(o.x, o.y + dy);
    return bumped;
  }
  private los(ax: number, ay: number, bx: number, by: number) {
    return !this.pillars.some((p) => segRect(ax, ay, bx - ax, by - ay, p, 0) <= 1);
  }

  private update(dt: number) {
    const h = this.hero; if (h.dead) return;
    h.inv = Math.max(0, h.inv - dt); h.cd = Math.max(0, h.cd - dt); h.flaskCd = Math.max(0, h.flaskCd - dt);
    h.soleCd -= dt; h.pierceCd -= dt; h.critCd -= dt; this.shakeT = Math.max(0, this.shakeT - dt);
    if (h.shieldT > 0) { h.shieldT -= dt; if (h.shieldT <= 0) h.shield = 0; }

    // Движение: мёртвая зона 6, полный ход 35, разгон 0,09 с, отпускание — мгновенная остановка
    const s = this.stick; const mag = Math.hypot(s.dx, s.dy);
    const speed = 3.6 * this.stats.moveMul;
    if (s.on && mag > 6) {
      const k = Math.min(1, (mag - 6) / 29), tx = (s.dx / mag) * k * speed, ty = (s.dy / mag) * k * speed;
      const a = (speed / 0.09) * dt;
      h.vx += Math.max(-a, Math.min(a, tx - h.vx)); h.vy += Math.max(-a, Math.min(a, ty - h.vy));
      const ox = h.x, oy = h.y; this.moveCircle(h, h.vx * dt, h.vy * dt, 0.25);
      h.run += dist(ox, oy, h.x, h.y); h.still = 0; h.aim = Math.atan2(ty, tx);
    } else {
      if (h.still === 0 && h.run >= 2 && this.perks.has('sole') && h.soleCd <= 0) { this.giveShield(8, 1); h.soleCd = 4; }
      if (h.still === 0 && h.run >= 2 && this.stats.pierceMove && h.pierceCd <= 0) h.pierceCd = -99;
      h.vx = h.vy = 0; h.still += dt; if (h.still > 0.2) h.run = 0;
    }

    // Стрельба через 0,12 с покоя
    const alive = this.enemies.filter((e) => e.st !== 'spawn');
    if (h.still >= 0.12 && h.cd <= 0 && alive.length) {
      const t = this.pickTarget(alive);
      if (t) { this.fire(t); h.cd = this.stats.period * (this.perks.has('string') ? 0.88 : 1); }
    }

    this.updateArrows(dt);
    this.updateEnemies(dt);
    this.updateShots(dt);
    this.updateHazards(dt);
    this.fx = this.fx.filter((f) => (f.t -= dt) > 0).slice(-24);
    this.delayed = this.delayed.filter((d) => { d.t -= dt; if (d.t <= 0 && !this.cleared) { d.fn(); return false; } return d.t > 0; });
    this.updateDrops(dt);

    if (!this.cleared) {
      if (this.enemies.length <= 1 && this.waveIdx < this.spec.waves.length && this.enemies.every((e) => e.st !== 'spawn')) this.spawnWave();
      if (!this.enemies.length && this.waveIdx >= this.spec.waves.length) {
        this.cleared = true; this.shots = []; this.hazards = []; this.clearT = 1.6;
      }
    } else if (this.clearT > 0) {
      this.clearT -= dt; if (this.clearT <= 0 || (this.drops.length === 0 && this.clearT < 1)) { this.clearT = 0; this.emitHud(); this.cb.onClear(this.kills); }
    }
  }

  private pickTarget(list: Enemy[]): Enemy | null {
    const h = this.hero, range = this.stats.range;
    const vis = list.filter((e) => dist(h.x, h.y, e.x, e.y) <= range && this.los(h.x, h.y, e.x, e.y));
    if (!vis.length) return null;
    let best = vis[0], bd = dist(h.x, h.y, best.x, best.y);
    for (const e of vis) { const d = dist(h.x, h.y, e.x, e.y); if (d < bd) { best = e; bd = d; } }
    const cur = vis.find((e) => e.id === h.target);
    if (cur && dist(h.x, h.y, cur.x, cur.y) - bd < 1) best = cur;
    h.target = best.id; return best;
  }

  private fire(t: Enemy) {
    const h = this.hero, st = this.stats;
    const crit = Math.random() < Math.min(0.3, st.crit + (this.perks.has('eye') ? 0.1 : 0));
    const base = st.dmg * dmgCrit(crit);
    const ang = Math.atan2(t.y - h.y, t.x - h.x); h.aim = ang;
    const pierce = (this.perks.has('pierce') ? 1 : 0) + (h.pierceCd === -99 ? 1 : 0);
    if (h.pierceCd === -99) h.pierceCd = 4;
    const mk = (a: number, mul: number): Arrow => ({
      x: h.x, y: h.y, vx: Math.cos(a) * st.arrowSpeed, vy: Math.sin(a) * st.arrowSpeed, dist: 0,
      dmg: base * mul, crit, pierce, hit: new Set(), target: t.id, ranged: 0,
    });
    if (this.perks.has('split')) {
      const px = -Math.sin(ang) * 0.2, py = Math.cos(ang) * 0.2;
      const a1 = mk(ang, 0.65), a2 = mk(ang, 0.65); a1.x += px; a1.y += py; a2.x -= px; a2.y -= py; a2.ranged = 1;
      this.arrows.push(a1, a2);
    }
    else this.arrows.push(mk(ang, 1));
  }

  private updateArrows(dt: number) {
    const range = this.stats.range;
    this.arrows = this.arrows.filter((a) => {
      const dx = a.vx * dt, dy = a.vy * dt;
      let tw = Infinity;
      for (const p of this.pillars) tw = Math.min(tw, segRect(a.x, a.y, dx, dy, p, 0.07));
      const nx = a.x + dx, ny = a.y + dy;
      if (nx < 0 || nx > COLS || ny < 0 || ny > ROWS) tw = Math.min(tw, 1);
      let te = Infinity, hitE: Enemy | null = null;
      for (const e of this.enemies) {
        if (e.st === 'spawn' || a.hit.has(e.id)) continue;
        const t = segCircle(a.x, a.y, dx, dy, e.x, e.y, e.r + 0.07); if (t < te) { te = t; hitE = e; }
      }
      if (tw <= te && tw <= 1) { this.miss(a); return false; } // при совпадении стена важнее
      if (hitE && te <= 1) {
        a.x += dx * te; a.y += dy * te; a.hit.add(hitE.id);
        this.hitEnemy(hitE, a);
        if (a.pierce > 0) { a.pierce--; a.dmg *= 0.65; return true; }
        return false;
      }
      a.x = nx; a.y = ny; a.dist += Math.hypot(dx, dy);
      if (a.dist > range + 0.5) { this.miss(a); return false; }
      return true;
    });
  }
  private miss(a: Arrow) {
    if (a.hit.size === 0 && this.spec && this.branch === 'hunt') { const e = this.enemies.find((x) => x.id === a.target); if (e) e.marks = 0; }
  }

  branch: 'hunt' | 'trail' | null = null; markDmg = 0;

  private hitEnemy(e: Enemy, a: Arrow) {
    let dmg = a.dmg;
    if (e.type === 'watcher' && e.st !== 'stun') {
      const dot = (a.vx * e.fx + a.vy * e.fy) / Math.hypot(a.vx, a.vy);
      if (dot < -0.2) dmg *= 0.4;
    }
    if (this.markDmg > 0 && a.ranged === 0) {
      e.marks++; const need = this.branch === 'hunt' ? 3 : 4;
      if (e.marks % need === 0) { dmg += this.markDmg; this.addFx(e.x + 0.3, e.y - 0.9, 'метка', '#f2b544'); }
    }
    if (this.perks.has('ember')) { e.dot = 9; e.dotT = 3; }
    if (e.type === 'binder' && e.st === 'sig') { e.st = 'rec'; e.t = 0.6; e.cd = 6; e.link = 0; this.addFx(e.x, e.y - 1, 'нить порвана', '#f2b544'); }
    if (a.crit && this.stats.saltCharge && this.hero.critCd <= 0) { this.giveShield(6, 2); this.hero.critCd = 4; }
    this.damageEnemy(e, dmg, a.crit);
  }

  private damageEnemy(e: Enemy, dmg: number, crit = false) {
    if (e.shield > 0) { const ab = Math.min(e.shield, dmg); e.shield -= ab; dmg -= ab; }
    e.hp -= dmg; this.addFx(e.x, e.y - 0.6, `${Math.round(dmg)}`, crit ? '#f2b544' : '#ece6da');
    if (e.hp <= 0) {
      this.kills++;
      if (this.branch === 'trail' && e.marks > 0) {
        const n = this.enemies.filter((o) => o !== e && o.st !== 'spawn').sort((p, q) => dist(p.x, p.y, e.x, e.y) - dist(q.x, q.y, e.x, e.y))[0];
        if (n && dist(n.x, n.y, e.x, e.y) <= 3) n.marks = e.marks;
      }
      this.enemies = this.enemies.filter((o) => o !== e);
      this.spawnDrops(e);
      if (this.stats.leafHeal) { this.hero.hp = Math.min(this.hero.max, this.hero.hp + 3); }
    }
  }

  private spawnDrops(e: Enemy) {
    const d = this.dropQueue.shift(); if (!d) return;
    const big = e.type === 'bull' || e.type === 'mother';
    const burst = (kind: string, q?: number) => {
      const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * (big ? 5 : 3);
      this.drops.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, kind, q, age: 0 });
    };
    for (let i = 0; i < Math.min(d.coins, big ? 12 : 4); i++) burst('coin');
    for (let i = 0; i < Math.min(d.ore, 6); i++) burst('ore');
    for (let i = 0; i < Math.min(big ? 8 : 3, Math.ceil(d.xp / 4)); i++) burst('xp');
    if (d.item !== undefined) burst('item', d.item);
    if (d.extra) burst(d.extra === 'mat' ? (this.biome === 'salt' ? 'horn' : 'livepage') : d.extra);
    this.addFx(e.x - 0.3, e.y - 0.2, `+${d.coins}`, '#f2b544');
    this.addFx(e.x + 0.4, e.y + 0.2, `+${d.xp} оп.`, '#7fe0c0');
    if (d.item !== undefined) this.addFx(e.x, e.y - 1.2, Q_LABEL[d.item], Q_COLORS[d.item]);
  }

  private updateDrops(dt: number) {
    const h = this.hero;
    for (const p of this.drops) {
      p.age += dt;
      const dx = h.x - p.x, dy = h.y - p.y, dd = Math.hypot(dx, dy) || 0.01;
      if ((this.cleared && p.age > 0.35) || (dd < 1.4 && p.age > 0.6)) {
        const sp = 7 + p.age * 4, st = Math.min(dd, sp * dt);
        p.x += (dx / dd) * st; p.y += (dy / dd) * st; if (dd < 0.3) p.got = true;
      } else {
        p.x = Math.max(0.3, Math.min(COLS - 0.3, p.x + p.vx * dt)); p.y = Math.max(0.3, Math.min(ROWS - 0.3, p.y + p.vy * dt));
        p.vx *= 0.88; p.vy *= 0.88;
      }
    }
    this.drops = this.drops.filter((p) => !p.got);
  }

  private giveShield(v: number, t: number) { const h = this.hero; if (v >= h.shield) { h.shield = v; h.shieldT = t; } }

  private hurt(raw: number, src: string) {
    const h = this.hero; if (h.inv > 0 || h.dead || this.cleared) return;
    let d = raw * dmgMulH(this.spec.horizon);
    d = Math.round(d * Math.max(0.55, 100 / (100 + this.stats.armor)));
    if (h.shield > 0) { const ab = Math.min(h.shield, d); h.shield -= ab; d -= ab; }
    h.hp -= d; h.inv = 0.75; this.dmgBy[src] = (this.dmgBy[src] ?? 0) + d;
    this.addFx(h.x, h.y - 0.7, `-${d}`, '#d9543f'); if (this.shake) this.shakeT = 0.15;
    if (h.hp <= 0) { h.hp = 0; h.dead = true; this.emitHud(); setTimeout(() => this.cb.onDeath(src), 600); }
  }

  private rangedActive() {
    return this.enemies.filter((e) => e.type === 'moth' && e.st === 'sig').length + this.shots.length;
  }

  private updateEnemies(dt: number) {
    const h = this.hero;
    for (const e of [...this.enemies]) {
      if (e.dotT > 0) { e.dotT -= dt; this.damageEnemyQuiet(e, (e.dot / 3) * dt); if (!this.enemies.includes(e)) continue; }
      e.t -= dt; e.cd -= dt;
      const dx = h.x - e.x, dy = h.y - e.y, d = Math.hypot(dx, dy) || 1;
      const em = this.spec.horizon && e.elite ? 1.2 : 1;
      switch (e.st) {
        case 'spawn': if (e.t <= 0) { e.st = 'pos'; } break;
        case 'stun': if (e.t <= 0) { e.st = 'rec'; e.t = 0.4; } break;
        case 'rec': if (e.t <= 0) e.st = 'pos'; break;
        case 'pos': this.position(e, dx / d, dy / d, d, dt); break;
        case 'sig':
          if (e.t <= 0) this.release(e, em);
          break;
        case 'atk': this.attackStep(e, dt, em); break;
      }
    }
  }
  private damageEnemyQuiet(e: Enemy, v: number) { e.hp -= v; if (e.hp <= 0) this.damageEnemy(e, 0); }

  private position(e: Enemy, nx: number, ny: number, d: number, dt: number) {
    const sig = (t: number) => { e.st = 'sig'; e.t = t; e.attacks++; };
    switch (e.type) {
      case 'salt':
        if (d > 1.1) this.moveCircle(e, nx * 2.3 * dt, ny * 2.3 * dt, e.r);
        if (d < 1.4 && e.cd <= 0) {
          e.fx = nx; e.fy = ny; sig(0.6);
          this.hazards.push({ kind: 'arc', x: e.x, y: e.y, r: 1.5, dir: Math.atan2(ny, nx), half: 1.05, t: 0.6, dmg: 18, src: 'salt' });
        }
        break;
      case 'moth': {
        const want = d < 4.5 ? -1 : d > 5.5 ? 1 : 0;
        const sx = -ny * 0.6, sy = nx * 0.6;
        this.moveCircle(e, (nx * want + sx * (e.id % 2 ? 1 : -1)) * 1.6 * dt, (ny * want + sy * (e.id % 2 ? 1 : -1)) * 1.6 * dt, e.r);
        if (e.cd <= 0 && this.rangedActive() < 2) { e.fx = nx; e.fy = ny; sig(0.65); }
        break;
      }
      case 'watcher':
        if (d > 3.5) this.moveCircle(e, nx * 1.5 * dt, ny * 1.5 * dt, e.r);
        e.fx = nx; e.fy = ny;
        if (d < 4.5 && e.cd <= 0) sig(0.85);
        break;
      case 'root':
        this.moveCircle(e, Math.cos(e.id + performance.now() / 900) * 0.5 * dt, Math.sin(e.id + performance.now() / 1100) * 0.5 * dt, e.r);
        if (e.cd <= 0) {
          e.attacks++; e.cd = 4;
          this.hazards.push({ kind: 'circle', x: this.hero.x, y: this.hero.y, r: 0.8, dir: 0, half: 0, t: 1, dmg: 20, src: 'root' });
          this.afterAttack(e, { kind: 'circle', x: this.hero.x, y: this.hero.y, r: 0.8, dir: 0, half: 0, t: 1, dmg: 20, src: 'root' });
        }
        break;
      case 'binder': {
        const want = d < 3.5 ? -1 : d > 5 ? 1 : 0;
        this.moveCircle(e, nx * want * 1.4 * dt, ny * want * 1.4 * dt, e.r);
        if (e.cd <= 0) {
          const ally = this.enemies.filter((o) => o !== e && o.st !== 'spawn' && o.type !== 'binder' && o.hp < o.max)
            .sort((a, b) => dist(a.x, a.y, e.x, e.y) - dist(b.x, b.y, e.x, e.y))[0];
          if (ally) { e.link = ally.id; sig(2); } else e.cd = 1;
        }
        break;
      }
      case 'mother':
        this.moveCircle(e, Math.sin(performance.now() / 1400 + e.id) * 0.8 * dt, 0, e.r);
        if (e.cd > 0) break;
        if (e.charges % 2 === 0) { this.placeLeaves(e.hp < e.max * 0.4); e.fx = nx; e.fy = ny; e.dash = -1; sig(0.9); }
        else {
          e.charges++; e.cd = 2.4; e.attacks++;
          const mk = () => this.hazards.push({ kind: 'circle', x: this.hero.x, y: this.hero.y, r: 0.8, dir: 0, half: 0, t: 1, dmg: 20, src: 'motherRoot' });
          mk(); this.delayed.push({ t: 0.7, fn: mk });
        }
        break;
      case 'bull':
        if (d > 2.5) this.moveCircle(e, nx * 1.2 * dt, ny * 1.2 * dt, e.r);
        if (e.cd <= 0) {
          if (e.charges >= 2) {
            e.charges = 0; e.ax = Math.random() * Math.PI * 2; e.dash = -1; sig(1);
          } else if (e.back) {
            e.back = false; e.fx = -e.fx; e.fy = -e.fy; e.dash = -2; sig(0.9);
          } else { e.fx = nx; e.fy = ny; e.dash = 0; sig(1); }
        }
        break;
    }
  }

  private afterAttack(e: Enemy, hz: Hazard | null) {
    if (e.mod === 'echo' && hz) this.hazards.push({ ...hz, t: hz.t + 1.3, dmg: hz.dmg / 2, src: 'echo', echo: true });
    if (e.mod === 'sealed' && e.attacks % 3 === 0) { e.shield = 30; this.addFx(e.x, e.y - 1, 'печать', '#7fb3d9'); }
  }

  private placeLeaves(swap: boolean) {
    this.pillars = this.pillars.filter((p) => !p.leaf);
    const pos = swap ? [{ x: 3.9, y: 8.6 }, { x: 6.5, y: 8.6 }] : [{ x: 1.8, y: 8.6 }, { x: 8.6, y: 8.6 }];
    for (const q of pos) {
      const r: Rect = { x: q.x, y: q.y, w: 1.6, h: 0.5, leaf: true };
      if (!(this.hero.x > r.x - 0.3 && this.hero.x < r.x + r.w + 0.3 && this.hero.y > r.y - 0.3 && this.hero.y < r.y + r.h + 0.3)) this.pillars.push(r);
    }
  }

  private release(e: Enemy, em: number) {
    switch (e.type) {
      case 'binder': {
        const a = this.enemies.find((o) => o.id === e.link);
        if (a) { a.hp = Math.min(a.max, a.hp + 18); this.addFx(a.x, a.y - 0.8, '+18', '#6fbf73'); }
        e.link = 0; e.st = 'rec'; e.t = 0.5; e.cd = 6; break;
      }
      case 'mother': {
        const base = Math.atan2(e.fy, e.fx);
        for (const o of [-0.5, -0.25, 0, 0.25, 0.5]) this.shots.push({ x: e.x, y: e.y, vx: Math.cos(base + o) * 4, vy: Math.sin(base + o) * 4, dmg: 16 * em, src: 'motherFan' });
        e.charges++; e.st = 'rec'; e.t = e.hp < e.max * 0.4 ? 2 : 0.8; e.cd = 1.2; this.afterAttack(e, null); break;
      }
      case 'salt': {
        e.st = 'rec'; e.t = 0.9; e.cd = 1.4;
        const hz = this.hazards.find((z) => z.src === 'salt' && Math.abs(z.x - e.x) < 0.01 && !z.echo);
        this.afterAttack(e, hz ? { ...hz, t: 0, dmg: 18 * em } : null);
        break;
      }
      case 'moth':
        this.shots.push({ x: e.x, y: e.y, vx: e.fx * 4, vy: e.fy * 4, dmg: 16 * em, src: 'moth' });
        e.st = 'rec'; e.t = 0.5; e.cd = 2.2 + Math.random(); this.afterAttack(e, null); break;
      case 'watcher': case 'bull':
        e.st = 'atk'; e.hitHero = false;
        if (e.type === 'bull' && e.dash === -1) {
          this.hazards.push({ kind: 'ring', x: e.x, y: e.y, r: 0.45, dir: 0, half: 0, t: 0, dmg: 22, src: 'bullStomp', R: 0.5, gap: e.ax });
          e.st = 'rec'; e.t = 1.2; e.cd = 1.5;
        } else e.dash = e.type === 'bull' ? (e.dash === -2 ? 3 : 6) : 3;
        this.afterAttack(e, null);
        break;
    }
  }

  private attackStep(e: Enemy, dt: number, em: number) {
    const sp = e.type === 'bull' ? 11 : 9, step = Math.min(e.dash, sp * dt);
    const bumped = this.moveCircle(e, e.fx * step, e.fy * step, e.r);
    e.dash -= step;
    if (!e.hitHero && dist(e.x, e.y, this.hero.x, this.hero.y) < e.r + 0.3) {
      e.hitHero = true; const back = e.type === 'bull' && e.dash < 3 && e.charges === -5;
      this.hurt((e.type === 'bull' ? 30 : 24) * em, e.type === 'bull' ? (back ? 'bullBack' : 'bullCharge') : 'watcher');
    }
    if (bumped) {
      if (e.type === 'watcher') { e.st = 'stun'; e.t = 1.5; e.cd = 2.5; this.addFx(e.x, e.y - 0.8, 'спина!', '#f2b544'); return; }
      const hitP = this.pillars.find((p) => e.x + e.fx * (e.r + 0.2) > p.x - 0.1 && e.x + e.fx * (e.r + 0.2) < p.x + p.w + 0.1 && e.y + e.fy * (e.r + 0.2) > p.y - 0.1 && e.y + e.fy * (e.r + 0.2) < p.y + p.h + 0.1);
      if (hitP) { this.pillars = this.pillars.filter((p) => p !== hitP); e.st = 'stun'; e.t = 1.8; this.addFx(e.x, e.y - 1, 'застрял!', '#f2b544'); }
      else { e.st = 'rec'; e.t = 0.9; }
      this.endCharge(e); return;
    }
    if (e.dash <= 0.001) {
      if (e.type === 'watcher') { e.st = 'rec'; e.t = 0.7; e.cd = 2.5; }
      else { e.st = 'rec'; e.t = 0.9; this.endCharge(e); }
    }
  }
  private endCharge(e: Enemy) {
    e.cd = 0.6; e.charges++;
    if (e.hp < e.max / 2 && !e.back && Math.random() < 0.6) e.back = true;
  }

  private updateShots(dt: number) {
    const h = this.hero;
    this.shots = this.shots.filter((s) => {
      const dx = s.vx * dt, dy = s.vy * dt;
      for (const p of this.pillars) if (segRect(s.x, s.y, dx, dy, p, 0.1) <= 1) return false;
      if (segCircle(s.x, s.y, dx, dy, h.x, h.y, 0.25 + 0.12) <= 1) { this.hurt(s.dmg, s.src); return false; }
      s.x += dx; s.y += dy;
      return s.x > -1 && s.x < COLS + 1 && s.y > -1 && s.y < ROWS + 1;
    });
  }

  private updateHazards(dt: number) {
    const h = this.hero, em = 1;
    this.hazards = this.hazards.filter((z) => {
      if (z.kind === 'ring') {
        z.R! += 4.5 * dt; const dd = dist(h.x, h.y, z.x, z.y);
        if (Math.abs(dd - z.R!) < z.r + 0.25) {
          const ang = Math.atan2(h.y - z.y, h.x - z.x) - z.gap!;
          const along = Math.cos(ang) * dd, perp = Math.abs(Math.sin(ang) * dd);
          if (!(along > 0 && perp < 1)) this.hurt(z.dmg * em, z.src);
        }
        return z.R! < 15;
      }
      z.t -= dt; if (z.t > 0) return true;
      const dd = dist(h.x, h.y, z.x, z.y);
      if (z.kind === 'circle' && dd < z.r + 0.25) this.hurt(z.dmg, z.src);
      if (z.kind === 'arc' && dd < z.r + 0.25) {
        let a = Math.atan2(h.y - z.y, h.x - z.x) - z.dir; a = Math.atan2(Math.sin(a), Math.cos(a));
        if (Math.abs(a) < z.half) this.hurt(z.dmg, z.src);
      }
      return false;
    });
  }

  private addFx(x: number, y: number, text: string, color: string) { this.fx.push({ x, y, t: 0.8, text, color }); }

  // ——— Отрисовка ———
  private render() {
    const g = this.ctx, C = CELL;
    g.save(); g.imageSmoothingEnabled = false;
    if (this.shakeT > 0) g.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
    g.fillStyle = '#1a1619'; g.fillRect(-4, -4, W + 8, H + 8);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      g.fillStyle = this.biome === 'salt' ? ((x + y) % 2 ? '#1f1a1e' : '#211c20') : ((x + y) % 2 ? '#161d18' : '#19211b'); g.fillRect(x * C, y * C, C, C);
    }
    g.strokeStyle = '#3a3440'; g.lineWidth = 2; g.strokeRect(1, 1, W - 2, H - 2);
    // соляные кристаллы на полу
    g.fillStyle = 'rgba(217,226,230,0.05)';
    for (let i = 0; i < 18; i++) g.fillRect(((i * 97) % 12) * C + 8, ((i * 53) % 16) * C + 10, 4, 4);
    for (const p of this.pillars) {
      const arch = this.biome === 'archive';
      g.fillStyle = p.leaf ? '#d8cfa8' : arch ? '#3b2f24' : '#4a3f38'; g.fillRect(p.x * C, p.y * C, p.w * C, p.h * C);
      g.fillStyle = p.leaf ? '#6f8f4e' : arch ? '#5d7a43' : '#6b5b4e'; g.fillRect(p.x * C, p.y * C, p.w * C, p.leaf ? 3 : 5);
      if (arch && !p.leaf) { g.fillStyle = '#7a4a2a'; for (let i = 4; i < p.w * C - 4; i += 6) g.fillRect(p.x * C + i, p.y * C + 8, 3, Math.max(4, p.h * C - 12)); }
      g.strokeStyle = '#2a2320'; g.strokeRect(p.x * C + 0.5, p.y * C + 0.5, p.w * C - 1, p.h * C - 1);
    }
    // опасности: форма и направление штриховкой
    for (const z of this.hazards) {
      g.fillStyle = (z.echo ? this.hatchV : this.hatch) ?? '#d9543f55';
      g.strokeStyle = z.echo ? '#b27ad9' : '#d9543f'; g.lineWidth = 1.5;
      g.beginPath();
      if (z.kind === 'circle') g.arc(z.x * C, z.y * C, z.r * C, 0, Math.PI * 2);
      else if (z.kind === 'arc') { g.moveTo(z.x * C, z.y * C); g.arc(z.x * C, z.y * C, z.r * C, z.dir - z.half, z.dir + z.half); g.closePath(); }
      else if (z.kind === 'ring') {
        g.lineWidth = z.r * C * 2; g.strokeStyle = 'rgba(217,84,63,0.55)';
        const gapA = 1 / Math.max(z.R!, 1);
        g.arc(z.x * C, z.y * C, z.R! * C, z.gap! + gapA, z.gap! + Math.PI * 2 - gapA); g.stroke(); g.lineWidth = 1.5; continue;
      }
      g.fill(); g.stroke();
      if (z.t > 0) {
        g.fillStyle = 'rgba(217,84,63,0.25)'; g.beginPath();
        g.arc(z.x * C, z.y * C, z.r * C * (1 - Math.max(0, z.t) / 1.3), 0, Math.PI * 2); g.fill();
      }
    }
    // враги
    for (const e of this.enemies) this.drawEnemy(e);
    for (const p of this.drops) {
      const X = p.x * C, Y = p.y * C + Math.sin(p.age * 7) * 1.5;
      if (p.kind === 'xp') {
        g.fillStyle = 'rgba(127,224,192,0.25)'; g.beginPath(); g.arc(X, Y, 6, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#7fe0c0'; g.beginPath(); g.arc(X, Y, 2.5, 0, Math.PI * 2); g.fill();
      } else if (p.kind === 'item') {
        const col = Q_COLORS[p.q ?? 0];
        const grd = g.createLinearGradient(X, Y - 40, X, Y); grd.addColorStop(0, col + '00'); grd.addColorStop(1, col + 'aa');
        g.fillStyle = grd; g.fillRect(X - 4, Y - 40, 8, 40);
        g.fillStyle = col; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath();
        g.moveTo(X, Y - 8); g.lineTo(X + 7, Y); g.lineTo(X, Y + 8); g.lineTo(X - 7, Y); g.closePath(); g.fill(); g.stroke();
      } else {
        const img = SPR['i_' + p.kind];
        if (ok(img)) g.drawImage(img, X - 7, Y - 7, 14, 14);
        else { g.fillStyle = p.kind === 'coin' ? '#f2b544' : '#a59d92'; g.beginPath(); g.arc(X, Y, 4, 0, Math.PI * 2); g.fill(); }
      }
    }
    // герой
    const h = this.hero;
    if (!(h.inv > 0 && Math.floor(h.inv * 20) % 2)) {
      const lg = g.createRadialGradient(h.x * C, h.y * C, 2, h.x * C, h.y * C, 70);
      lg.addColorStop(0, 'rgba(242,181,68,0.18)'); lg.addColorStop(1, 'rgba(242,181,68,0)');
      g.fillStyle = lg; g.fillRect(h.x * C - 70, h.y * C - 70, 140, 140);
      if (ok(SPR.hero)) {
        g.save(); g.translate(h.x * C, h.y * C); g.rotate(h.aim + Math.PI / 2); g.drawImage(SPR.hero, -17, -17, 34, 34); g.restore();
      } else {
        g.fillStyle = '#f2b544'; g.beginPath(); g.arc(h.x * C, h.y * C, 0.3 * C, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#ece6da'; g.lineWidth = 2; g.beginPath(); g.arc(h.x * C, h.y * C, 0.42 * C, h.aim - 0.8, h.aim + 0.8); g.stroke();
      }
      if (h.shield > 0) { g.strokeStyle = '#7fb3d9'; g.lineWidth = 2; g.beginPath(); g.arc(h.x * C, h.y * C, 0.55 * C, 0, Math.PI * 2); g.stroke(); }
    }
    for (const a of this.arrows) {
      const ang = Math.atan2(a.vy, a.vx);
      g.strokeStyle = a.crit ? '#f2b544' : '#ece6da'; g.lineWidth = 2; g.beginPath();
      g.moveTo(a.x * C, a.y * C); g.lineTo(a.x * C - Math.cos(ang) * 10, a.y * C - Math.sin(ang) * 10); g.stroke();
    }
    for (const s of this.shots) {
      g.fillStyle = '#2b1d3a'; g.strokeStyle = '#b27ad9'; g.lineWidth = 2;
      g.beginPath(); g.arc(s.x * C, s.y * C, 5, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    g.font = '600 12px Rubik, sans-serif'; g.textAlign = 'center';
    for (const f of this.fx) { g.globalAlpha = Math.min(1, f.t * 2); g.fillStyle = f.color; g.fillText(f.text, f.x * C, (f.y - (0.8 - f.t)) * C); }
    g.globalAlpha = 1;
    g.restore();
  }

  private drawEnemy(e: Enemy) {
    const g = this.ctx, C = CELL, x = e.x * C, y = e.y * C, r = e.r * C;
    if (e.st === 'spawn') {
      g.strokeStyle = '#d9543f'; g.setLineDash([4, 4]); g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, r + 4 + e.t * 6, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); return;
    }
    // линии рывков и прицела
    if (e.st === 'sig' && (e.type === 'watcher' || (e.type === 'bull' && e.dash !== -1))) {
      const len = e.type === 'bull' ? (e.dash === -2 ? 3 : 6) : 3;
      g.save(); g.translate(x, y); g.rotate(Math.atan2(e.fy, e.fx));
      g.fillStyle = (e.dash === -2 ? this.hatchV : this.hatch) ?? '#d9543f55';
      g.fillRect(0, -r, len * C, r * 2); g.strokeStyle = e.dash === -2 ? '#b27ad9' : '#d9543f'; g.strokeRect(0, -r, len * C, r * 2);
      g.restore();
    }
    if (e.st === 'sig' && e.type === 'bull' && e.dash === -1) {
      g.strokeStyle = '#6fbf73'; g.lineWidth = 2; g.setLineDash([6, 4]); g.beginPath();
      g.moveTo(x, y); g.lineTo(x + Math.cos(e.ax) * 14 * C, y + Math.sin(e.ax) * 14 * C); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#d9543f'; g.font = '700 12px Rubik'; g.textAlign = 'center'; g.fillText('ТОПОТ', x, y - r - 8);
    }
    if (e.st === 'sig' && e.type === 'moth') {
      g.strokeStyle = 'rgba(178,122,217,0.8)'; g.setLineDash([3, 4]); g.lineWidth = 2; g.beginPath();
      g.moveTo(x, y); g.lineTo(x + e.fx * 9 * C, y + e.fy * 9 * C); g.stroke(); g.setLineDash([]);
    }
    if (e.st === 'sig' && e.type === 'binder' && e.link) {
      const a = this.enemies.find((o) => o.id === e.link);
      if (a) { g.strokeStyle = '#f2d27a'; g.lineWidth = 2; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(x, y); g.lineTo(a.x * C, a.y * C); g.stroke(); g.setLineDash([]); }
    }
    if (e.st === 'sig' && e.type === 'mother') {
      g.strokeStyle = 'rgba(178,122,217,0.7)'; g.setLineDash([3, 4]); g.lineWidth = 2; const b0 = Math.atan2(e.fy, e.fx);
      for (const o of [-0.5, -0.25, 0, 0.25, 0.5]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(b0 + o) * 8 * C, y + Math.sin(b0 + o) * 8 * C); g.stroke(); }
      g.setLineDash([]);
    }
    const spr = SPR[e.type];
    const col = { salt: '#d9e2e6', moth: '#8a6fb0', watcher: '#7a8a96', root: '#6b8a4e', binder: '#c9a46a', bull: '#a8573f', mother: '#d8cfa8' }[e.type];
    g.fillStyle = col;
    if (ok(spr)) {
      const sc = (e.type === 'moth' && e.st === 'sig' ? 1.3 : 1) * (e.st === 'sig' ? 1.08 : 1);
      const sz = r * 2.9 * sc;
      if (e.st === 'sig') { g.fillStyle = 'rgba(217,84,63,0.25)'; g.beginPath(); g.arc(x, y, r + 5, 0, Math.PI * 2); g.fill(); }
      g.drawImage(spr, x - sz / 2, y - sz / 2, sz, sz);
      if (e.type === 'watcher' && e.st !== 'stun') {
        g.strokeStyle = '#d9e2e6'; g.lineWidth = 3; g.beginPath(); const a = Math.atan2(e.fy, e.fx); g.arc(x, y, r + 4, a - 0.9, a + 0.9); g.stroke();
      }
    } else if (e.type === 'moth') {
      const open = e.st === 'sig' ? 1.6 : 1;
      g.beginPath(); g.ellipse(x - r * 0.7 * open, y, r * 0.8 * open, r * 0.5, -0.4, 0, Math.PI * 2);
      g.ellipse(x + r * 0.7 * open, y, r * 0.8 * open, r * 0.5, 0.4, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#2b1d3a'; g.beginPath(); g.arc(x, y, r * 0.45, 0, Math.PI * 2); g.fill();
    } else if (e.type === 'root') {
      g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.fill();
    } else if (e.type === 'salt') {
      g.fillRect(x - r, y - r, r * 2, r * 2);
      if (e.st === 'sig') { g.fillStyle = '#d9543f'; g.fillRect(x - 2, y - r - 10, 4, 8); }
    } else {
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      if (e.type === 'bull') { g.fillStyle = '#ece6da'; g.beginPath(); g.moveTo(x - r, y - r * 0.5); g.lineTo(x - r * 1.4, y - r * 1.2); g.lineTo(x - r * 0.6, y - r * 0.8); g.moveTo(x + r, y - r * 0.5); g.lineTo(x + r * 1.4, y - r * 1.2); g.lineTo(x + r * 0.6, y - r * 0.8); g.fill(); }
      if (e.type === 'watcher' && e.st !== 'stun') {
        g.strokeStyle = '#d9e2e6'; g.lineWidth = 4; g.beginPath(); const a = Math.atan2(e.fy, e.fx);
        g.arc(x, y, r + 3, a - 0.9, a + 0.9); g.stroke();
      }
    }
    if (e.st === 'stun') { g.fillStyle = '#f2b544'; g.font = '700 11px Rubik'; g.textAlign = 'center'; g.fillText('★', x, y - r - 4); }
    if (e.elite) { g.strokeStyle = e.mod === 'echo' ? '#b27ad9' : '#7fb3d9'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r + 6, 0, Math.PI * 2); g.stroke(); }
    if (e.shield > 0) { g.strokeStyle = '#7fb3d9'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r + 9, 0, Math.PI * 2); g.stroke(); }
    if (e.type !== 'bull' && e.type !== 'mother') {
      g.fillStyle = '#121014'; g.fillRect(x - 14, y - r - 7, 28, 4);
      g.fillStyle = '#d9543f'; g.fillRect(x - 14, y - r - 7, 28 * Math.max(0, e.hp / e.max), 4);
    }
    if (e.marks > 0 && this.markDmg > 0) {
      const need = this.branch === 'hunt' ? 3 : 4;
      for (let i = 0; i < need; i++) { g.fillStyle = i < e.marks % need ? '#f2b544' : '#3a3440'; g.fillRect(x - 10 + i * 6, y + r + 4, 4, 4); }
    }
  }

  getStick() { return this.stick; }
}

const dmgCrit = (c: boolean) => (c ? 1.5 : 1);

// ——— Генерация маршрута ———
const TEMPLATES: Rect[][] = [
  [{ x: 5, y: 7, w: 2, h: 2 }],
  [{ x: 3, y: 6, w: 1.5, h: 1.5 }, { x: 7.5, y: 9, w: 1.5, h: 1.5 }],
  [{ x: 2, y: 8, w: 2, h: 1 }, { x: 8, y: 8, w: 2, h: 1 }, { x: 5.25, y: 5, w: 1.5, h: 1.5 }],
  [{ x: 4, y: 6, w: 1, h: 3 }, { x: 7, y: 9, w: 1, h: 3 }],
];
const BULL_PILLARS: Rect[] = [{ x: 2.5, y: 6, w: 1.2, h: 1.2 }, { x: 8.3, y: 6, w: 1.2, h: 1.2 }, { x: 2.5, y: 10.5, w: 1.2, h: 1.2 }, { x: 8.3, y: 10.5, w: 1.2, h: 1.2 }];
const mirror = (rs: Rect[]) => (Math.random() < 0.5 ? rs : rs.map((r) => ({ ...r, x: COLS - r.x - r.w })));

export const NODE_KINDS = ['fight', 'fight', 'elite', 'fight', 'fight', 'rest', 'fight', 'fight', 'boss'] as const;

export function makeRoom(node: number, horizon: number): RoomSpec {
  const kind = NODE_KINDS[node - 1]; const biome = biomeOf(horizon);
  if (kind === 'boss') return biome === 'salt'
    ? { kind: 'boss', node, horizon, waves: [[{ type: 'bull' }]], pillars: BULL_PILLARS.map((p) => ({ ...p })) }
    : { kind: 'boss', node, horizon, waves: [[{ type: 'mother' }]], pillars: [{ x: 0.8, y: 12.5, w: 1.2, h: 1.2 }, { x: 10, y: 12.5, w: 1.2, h: 1.2 }] };
  if (kind === 'elite') {
    const mods: ('echo' | 'sealed')[] = Math.random() < 0.5 ? ['echo', 'sealed'] : ['sealed', 'echo'];
    const pair: EType[] = biome === 'salt' ? ['salt', 'watcher'] : ['root', 'moth'];
    return { kind: 'elite', node, horizon, waves: [[{ type: pair[0], mod: mods[0] }], [{ type: pair[1], mod: mods[1] }]], pillars: mirror(TEMPLATES[1]) };
  }
  const pools: EType[][] = biome === 'salt'
    ? [['salt'], ['salt', 'moth'], [], ['salt', 'moth', 'watcher'], ['moth', 'root', 'salt'], [], ['watcher', 'root', 'moth'], ['salt', 'moth', 'watcher', 'root']]
    : [['moth', 'root'], ['root', 'binder', 'moth'], [], ['moth', 'watcher', 'binder'], ['root', 'moth', 'binder'], [], ['watcher', 'root', 'binder', 'moth'], ['salt', 'moth', 'root', 'binder']];
  const pool = pools[node - 1];
  const all: EType[] = Array.from({ length: 5 }, (_, i) => pool[i % pool.length]);
  all.sort(() => Math.random() - 0.5);
  const tpl = node === 1 && horizon === 1 ? [] : node === 2 ? TEMPLATES[0] : TEMPLATES[(node + horizon) % 4];
  return { kind: 'fight', node, horizon, waves: [all.slice(0, 3).map((type) => ({ type })), all.slice(3).map((type) => ({ type }))], pillars: mirror(tpl) };
}
