// Проекция влияет только на отрисовку и направление экранного ввода.
const A = .94, B = .35, C = -.38, D = .76;
const determinant = A * D - B * C;

export function screenToBattle(dx: number, dy: number) {
  return { x: (D * dx - C * dy) / determinant, y: (-B * dx + A * dy) / determinant };
}

export function battleView(width: number, height: number) {
  const spanX = A * width - C * height, spanY = B * width + D * height;
  const s = Math.min((width - 24) / spanX, (height - 92) / spanY);
  const tx = (width - spanX * s) / 2 - C * height * s;
  const ty = (height - spanY * s) / 2 - 5;
  return {
    ground(g: CanvasRenderingContext2D) { g.transform(s * A, s * B, s * C, s * D, tx, ty); },
    x(x: number, y: number) { return tx + s * (A * x + C * y); },
    y(x: number, y: number) { return ty + s * (B * x + D * y); },
    // Вызов внутри ground: экранные размеры вокруг заданной точки мира.
    upright(g: CanvasRenderingContext2D, x: number, y: number) {
      g.translate(x, y);
      g.transform(D / (s * determinant), -B / (s * determinant), -C / (s * determinant), A / (s * determinant), 0, 0);
    },
  };
}
export type BattleView = ReturnType<typeof battleView>;

export type BattleBox = { x: number; y: number; w: number; h: number; leaf?: boolean };

export function drawBattleBlock(g: CanvasRenderingContext2D, view: BattleView, p: BattleBox, cell: number, palette: readonly string[], height: number) {
  const x = p.x * cell, y = p.y * cell, right = x + p.w * cell, bottom = y + p.h * cell;
  const a = [view.x(x, y), view.y(x, y)], b = [view.x(right, y), view.y(right, y)];
  const c = [view.x(right, bottom), view.y(right, bottom)], d = [view.x(x, bottom), view.y(x, bottom)];
  const lift = ([sx, sy]: number[]) => [sx, sy - height];
  const face = (color: string, ...points: number[][]) => {
    g.beginPath(); g.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
    g.closePath(); g.fillStyle = color; g.fill(); g.stroke();
  };
  g.save();
  view.upright(g, 0, 0);
  g.translate(-view.x(0, 0), -view.y(0, 0));
  g.strokeStyle = '#101016'; g.lineWidth = 1;
  const al = lift(a), bl = lift(b), cl = lift(c), dl = lift(d);
  face(palette[0], bl, b, c, cl);
  face(palette[1], dl, d, c, cl);
  face(palette[2], al, bl, cl, dl);
  g.strokeStyle = palette[3];
  g.beginPath(); g.moveTo(dl[0] + 1, dl[1]); g.lineTo(cl[0] - 1, cl[1]); g.stroke();
  g.restore();
}

export function drawBattleSprite(g: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, size: number, flip: boolean) {
  const ratio = image.naturalWidth / image.naturalHeight;
  const h = size / Math.max(1, ratio * .8), w = h * ratio;
  g.save(); g.translate(x, y); if (flip) g.scale(-1, 1);
  g.drawImage(image, -w / 2, -h + 2, w, h);
  g.restore();
}
