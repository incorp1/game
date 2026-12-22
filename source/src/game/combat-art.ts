import type { BattleView } from './battle-view';
import { DEMON_MELEE_HALF, DEMON_MELEE_RADIUS, meleeArea, type MeleeWeapon, type WeaponId } from './weapons';

// Номер ячейки атласа и размер в логических пикселях Canvas.
export const PROJECTILES: Record<WeaponId, readonly [number, number]> = {
  boomerang: [-1, 26], bow: [0, 32], crossbow: [1, 34], needler: [2, 18], staff: [3, 21],
  spear: [4, 38], scythe: [5, 29], demon: [6, 29], sword: [7, 30],
  's-0-0': [8, 24], 's-1-0': [9, 25], 's-2-0': [10, 33], 'ss-weapon': [11, 35],
};

export const BUFF_COLORS = ['#f7c976', '#c9adff', '#82e1c3', '#f3ad83', '#b4d0ef'] as const;
export function drawBuffs(g: CanvasRenderingContext2D, timers: readonly number[], x: number, y: number, arenaWidth: number, view: BattleView, badge: (i: number) => CanvasImageSource | undefined) {
  const screenX = view.x(x), screenY = view.y(y);
  let count = 0;
  for (const remaining of timers) if (remaining > 0) count++;
  if (!count) return;
  g.save();
  // Без размытия, мерцания и частиц: только тонкий след под ногами и небольшие значки.
  let slot = 0;
  for (let i = 0; i < timers.length; i++) {
    const time = timers[i];
    if (time <= 0) continue;
    const halfWidth = count * 10;
    const left = Math.max(halfWidth, Math.min(arenaWidth - halfWidth, screenX)) - screenX + (slot - (count - 1) / 2) * 20;
    const top = Math.max(11, screenY - 73) - screenY;
    const color = BUFF_COLORS[i];
    g.strokeStyle = color; g.lineWidth = 1.4; g.globalAlpha = .68;
    g.beginPath(); g.ellipse(x, y, 15, 7, 0, slot / count * Math.PI * 2, (slot + .88) / count * Math.PI * 2); g.stroke();
    g.save(); view.upright(g, x, y);
    g.globalAlpha = 1; g.fillStyle = '#201825';
    g.beginPath(); g.arc(left, top, 9, 0, Math.PI * 2); g.fill();
    const art = badge(i);
    if (art) {
      g.save(); g.clip(); g.drawImage(art, left - 8, top - 8, 16, 16); g.restore();
    } else {
      g.fillStyle = color; g.beginPath();
      g.moveTo(left + 1, top - 6); g.lineTo(left - 4, top + 1); g.lineTo(left - 1, top + 1);
      g.lineTo(left - 2, top + 6); g.lineTo(left + 4, top - 1); g.lineTo(left + 1, top - 1); g.closePath(); g.fill();
    }
    g.strokeStyle = color; g.beginPath();
    g.arc(left, top, 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, time)); g.stroke();
    g.restore();
    slot++;
  }
  g.restore();
}

export type MeleeFx = { x: number; y: number; angle: number; life: number; kind: MeleeWeapon; heavy: boolean; crit: boolean; secondary: boolean };
export const MELEE_DURATION = .20;
export function drawMelee(g: CanvasRenderingContext2D, fx: MeleeFx, cell: number) {
  const p = 1 - fx.life / MELEE_DURATION;
  const intensity = fx.secondary ? .5 : 1;
  if (fx.kind === 'demon') {
    const radius = DEMON_MELEE_RADIUS * cell;
    g.save(); g.translate(fx.x * cell, fx.y * cell); g.rotate(fx.angle);
    g.globalAlpha = (1 - p) * (fx.secondary ? .06 : .26);
    g.fillStyle = '#3ee3d0'; g.beginPath(); g.moveTo(0, 0);
    g.arc(0, 0, radius, -DEMON_MELEE_HALF, DEMON_MELEE_HALF);
    g.closePath(); g.fill();
    g.globalAlpha = (1 - p) * .8 * intensity;
    g.strokeStyle = '#43dccc'; g.lineWidth = fx.secondary ? 3 : 7;
    g.beginPath(); g.arc(0, 0, radius - 4, -DEMON_MELEE_HALF, DEMON_MELEE_HALF); g.stroke();
    g.strokeStyle = fx.crit ? '#fff2bf' : '#cefff4'; g.lineWidth = 2;
    g.beginPath(); g.arc(0, 0, radius - 1, -DEMON_MELEE_HALF, DEMON_MELEE_HALF); g.stroke();
    g.restore(); return;
  }
  const punch = fx.kind === 's-0-0';
  const hue = punch ? '#ff9e7c' : '#ebcb8d';
  const { reach: cells, half: span } = meleeArea(fx.kind, fx.heavy);
  const reach = cell * cells * (.78 + p * .22);
  const from = -span, to = Math.min(span, from + span * (1 + p * 2.6));
  g.save(); g.translate(fx.x * cell, fx.y * cell); g.rotate(fx.angle);
  g.globalAlpha = (1 - p) * .84 * intensity; g.strokeStyle = hue;
  if (punch) {
    g.lineWidth = 2; g.beginPath(); g.ellipse(reach * .78, 0, 5 + p * 13, 9 + p * 14, 0, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(reach * .21, 0); g.lineTo(reach, 0); g.stroke();
  } else {
    g.beginPath(); g.arc(0, 0, reach, from, to);
    g.arc(0, 0, reach * .73, to - .05, from + .05, true); g.closePath();
    g.fillStyle = hue; g.fill();
    g.beginPath(); g.arc(0, 0, reach, from, to); g.lineWidth = fx.heavy ? 3 : 1.7;
    g.strokeStyle = fx.crit ? '#fff0c0' : '#f7e4d2'; g.stroke();
  }
  g.restore();
}
