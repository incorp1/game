import type { Biome } from './model';

const TAU = Math.PI * 2;

/** Направление зафиксированного удара. Длина ограничена препятствиями. */
export function guide(g: CanvasRenderingContext2D, x:number, y:number, angle:number, start:number, end:number, progress:number, color:string) {
  if (end < start+9) return;
  const t = Math.max(0,Math.min(1,progress));
  g.save(); g.translate(x,y); g.rotate(angle);
  g.globalAlpha = .55 + .45*t; g.strokeStyle = color;
  g.fillStyle = color+'36'; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(start,-3); g.lineTo(end,0); g.lineTo(start,3); g.fill();
  g.beginPath(); g.moveTo(start,0); g.lineTo(end,0); g.stroke();
  g.strokeStyle = t > .8 ? '#fff4c6' : color; g.lineWidth = 2.4;
  g.lineJoin = 'round';
  const head = start+7+(end-start-7)*t;
  for(let p=head;p>start+5 && p>head-22;p-=11){
    g.beginPath(); g.moveTo(p-5,-4); g.lineTo(p,0); g.lineTo(p-5,4); g.stroke();
  }
  g.restore();
}

// Генерируется один раз при смене этажа, без текстур и случайных чисел боя.
export function paintCourt(g: CanvasRenderingContext2D, w: number, h: number, biome: Biome, floor: number) {
  const style = (floor - 1) % 4;
  const accent = { salt: '#83cfeb', archive: '#85d7ae', bronze: '#ffaf70' }[biome];
  const unit = w / [7, 6, 8, 6][style];
  const colors = ['#343940', '#383e45', '#30363d', '#3c4148'];
  g.save();
  g.fillStyle = '#1f252c'; g.fillRect(0, 0, w, h);
  if (style === 2) { g.translate(w / 2, h / 2); g.rotate(Math.PI / 4); }
  for (let row = -16; row < 16; row++) {
    for (let col = -16; col < 16; col++) {
      const x = (col + (style === 1 && row % 2 ? .5 : 0)) * unit;
      const y = row * unit;
      const seed = Math.abs((col * 53 + row * 71 + floor * 37) * (row + 17));
      g.fillStyle = colors[seed % 13 % 4];
      g.fillRect(x, y, unit - 1.2, unit - 1.2);
      g.fillStyle = '#ffffff12'; g.fillRect(x+1, y, unit-3, 1.4);
      if (style === 3) {
        g.strokeStyle = '#131a214d'; g.strokeRect(x+4, y+4, unit-9, unit-9);
        g.fillStyle = '#ffffff24'; g.fillRect(x+6, y+6, 2, 2);
      }
      if (seed % 5 === 0) {
        g.strokeStyle = '#131a2166'; g.beginPath(); g.moveTo(x,y);
        g.lineTo(x+9,y+6); g.lineTo(x+7,y+11); g.lineTo(x+14,y+17); g.stroke();
      }
    }
  }
  g.restore(); g.save();
  const shade = g.createRadialGradient(w/2,h/2,w*.22,w/2,h/2,h*.61);
  shade.addColorStop(0, accent+'09'); shade.addColorStop(1, '#070b13ae');
  g.fillStyle = shade; g.fillRect(0,0,w,h);
  g.translate(w/2,h/2); g.strokeStyle = accent; g.globalAlpha = .14;
  const radius = w * (.24 + style * .035);
  for (const r of [radius, radius+6]) { g.beginPath(); g.arc(0,0,r,0,TAU); g.stroke(); }
  for (let i=0;i<32;i++) {
    g.rotate(TAU/32); g.beginPath(); g.moveTo(0,radius); g.lineTo(0,radius + (i%4 ? 3 : 10)); g.stroke();
  }
  g.globalAlpha = .7; g.fillStyle = accent;
  for (const side of [-1,1]) for (let i=-2;i<=2;i++) {
    g.save(); g.translate(side*(w/2-6),i*h*.19); g.rotate(Math.PI/4);
    g.fillRect(-2,-2,4,4); g.strokeRect(-4,-4,8,8); g.restore();
  }
  g.restore();
}

export function arrival(g: CanvasRenderingContext2D, x: number, y: number, r: number, progress: number) {
  g.save(); g.translate(x,y);
  g.fillStyle = '#ff404d39'; g.strokeStyle = '#ff5564'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(0,0,r,0,TAU); g.fill(); g.stroke();
  g.strokeStyle = '#ffb3a1'; g.lineWidth = 2.5;
  g.beginPath(); g.arc(0,0,r,-TAU/4,TAU*(progress-.25)); g.stroke();
  g.strokeStyle = '#ff6976'; g.lineWidth = 1.5;
  g.beginPath(); g.arc(0,0,r*(1-.85*progress),0,TAU); g.stroke();
  g.fillStyle = '#fff0ce'; g.fillRect(-1.5,-7,3,8); g.fillRect(-1.5,3,3,3);
  g.restore();
}
