// Камера смотрит вдоль оси комнаты: объём даёт высота объектов, а не поворот пола.
const WALL = 12;
const TOP = 23, BOTTOM = 11;
const groundRatio = (height: number) => (height - TOP - BOTTOM) / height;

export function screenToBattle(dx: number, dy: number, height = 480) {
  return { x: dx, y: dy * ((360 - WALL * 2) / 360) / groundRatio(height) };
}

export function battleView(width: number, height: number) {
  const scale = (width - WALL * 2) / width;
  const sy = groundRatio(height);
  const tx = WALL;
  const ty = TOP;
  return {
    ground(g: CanvasRenderingContext2D) { g.transform(scale, 0, 0, sy, tx, ty); },
    x(x: number) { return tx + scale * x; },
    y(y: number) { return ty + sy * y; },
    // Координата на полу для нижнего края вертикального спрайта без сжатия камеры.
    feetY(center: number, halfHeight: number) { return center + halfHeight / sy; },
    upright(g: CanvasRenderingContext2D, x: number, y: number) {
      g.translate(x, y);
      g.scale(1 / scale, 1 / sy);
    },
  };
}
export type BattleView = ReturnType<typeof battleView>;

export type BattleBox = { x: number; y: number; w: number; h: number; leaf?: boolean };
type Stone = readonly [shadow: string, front: string, top: string, edge: string];
export const BATTLE_STONE: Record<string, Stone> = {
  salt: ['#29263c', '#4f4764', '#80758f', '#a499b4'],
  archive: ['#242f30', '#405654', '#687c70', '#90a08b'],
  bronze: ['#38292d', '#654742', '#936e5e', '#b99279'],
};
const LEAF: Stone = ['#2a3330', '#435448', '#6a8060', '#9aa880'];

export function drawBattleBlock(g: CanvasRenderingContext2D, view: BattleView, box: BattleBox, cell: number, stone: Stone) {
  const x = box.x * cell, y = box.y * cell;
  const w = view.x(x + box.w * cell) - view.x(x), d = view.y(y + box.h * cell) - view.y(y);
  const h = box.leaf ? 11 : Math.min(25, 12 + 5 * Math.min(box.w, box.h));
  const [shadow, front, top, edge] = box.leaf ? LEAF : stone;
  const bevel = Math.min(4, w / 5, d / 5);
  g.save();
  view.upright(g, x, y);
  // Тень остаётся у основания, границы препятствия совпадают с мировой геометрией.
  g.fillStyle = '#17122436'; g.fillRect(2, 0, w + 3, d + 4);
  g.fillStyle = shadow;
  g.beginPath(); g.moveTo(0, -h + bevel); g.lineTo(w, -h + bevel);
  g.lineTo(w, d - bevel); g.lineTo(w - bevel, d); g.lineTo(bevel, d); g.lineTo(0, d - bevel); g.fill();
  g.fillStyle = front; g.fillRect(bevel, d - h, w - 2 * bevel, h - 2);
  g.fillStyle = top;
  g.beginPath(); g.moveTo(bevel, -h); g.lineTo(w - bevel, -h); g.lineTo(w, -h + bevel);
  g.lineTo(w, d - h - bevel); g.lineTo(w - bevel, d - h); g.lineTo(bevel, d - h);
  g.lineTo(0, d - h - bevel); g.lineTo(0, -h + bevel); g.closePath(); g.fill();
  g.strokeStyle = edge; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(2, -h + bevel); g.lineTo(bevel + 1, -h + 1); g.lineTo(w - bevel - 1, -h + 1); g.stroke();
  g.globalAlpha = .3; g.strokeStyle = shadow;
  g.beginPath(); g.moveTo(bevel, d - h - 3); g.lineTo(w - bevel, d - h - 3); g.stroke();
  for (let joint = 32; joint < w - 10; joint += 33) {
    g.beginPath(); g.moveTo(joint, d - h + 1); g.lineTo(joint, d - 2); g.stroke();
  }
  g.restore();
}

export function drawBattleShadow(g: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  g.fillStyle = '#1a132b42';
  g.beginPath(); g.ellipse(x + radius * .18, y + 2, radius * 1.13, radius * .73, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1a132b46';
  g.beginPath(); g.ellipse(x, y + 1, radius * .77, radius * .48, 0, 0, Math.PI * 2); g.fill();
}

export function drawBattleSprite(g: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, size: number, flip: boolean) {
  const ratio = image.naturalWidth / image.naturalHeight;
  const h = size / Math.max(1, ratio * .8), w = h * ratio;
  g.save(); g.translate(x, y); if (flip) g.scale(-1, 1);
  g.drawImage(image, -w / 2, -h + 2, w, h);
  g.restore();
}
