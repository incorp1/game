export interface Point { x: number; y: number }
interface Block extends Point { w: number; h: number }

/** Ближайшая допустимая точка, в том числе на стыке нескольких опор. */
export function nearestOpenPoint(goal: Point, blocks: Block[], pad: number, width: number, height: number): Point {
  const clamp = (v: number, size: number) => Math.max(pad, Math.min(size - pad, v));
  const blocked = (x: number, y: number) => blocks.some((b) =>
    x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad);
  const point = { x: clamp(goal.x, width), y: clamp(goal.y, height) };
  if (!blocked(point.x, point.y)) return point;
  const xs = [point.x, pad, width - pad], ys = [point.y, pad, height - pad];
  for (const b of blocks) {
    xs.push(clamp(b.x - pad, width), clamp(b.x + b.w + pad, width));
    ys.push(clamp(b.y - pad, height), clamp(b.y + b.h + pad, height));
  }
  let best = point, distance = Infinity;
  for (const x of xs) for (const y of ys) {
    const d = (x - goal.x) ** 2 + (y - goal.y) ** 2;
    if (d < distance && !blocked(x, y)) { best = { x, y }; distance = d; }
  }
  return best;
}

/** Короткий граф видимости для прямоугольных опор: вершины чуть за пределами радиуса тела. */
export function nextWaypoint(from: Point, goal: Point, blocks: Block[], radius: number, width: number, height: number,
  intersects: (a: Point, b: Point, block: Block, pad: number) => boolean): Point {
  const margin = radius + 0.045;
  const target = nearestOpenPoint(goal, blocks, margin, width, height);
  const cost = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
  const clear = (a: Point, b: Point) => !blocks.some((r) => intersects(a, b, r, radius));
  if (clear(from, target)) return target;
  const candidates = [from, target];
  for (const b of blocks) {
    const left = b.x - margin, right = b.x + b.w + margin, top = b.y - margin, bottom = b.y + b.h + margin;
    for (const point of [{ x: left, y: top }, { x: right, y: top }, { x: left, y: bottom }, { x: right, y: bottom },
      { x: left, y: target.y }, { x: right, y: target.y }, { x: target.x, y: top }, { x: target.x, y: bottom }]) {
      if (point.x < margin || point.x > width - margin || point.y < margin || point.y > height - margin) continue;
      if (clear(point, point)) candidates.push(point);
    }
  }
  const lengths = candidates.map((_, i) => i ? Infinity : 0);
  const via = candidates.map(() => 0);
  const visited = new Set<number>();
  let fallback = 0;
  for (let i = 0; i < candidates.length; i++) {
    let u = -1;
    for (let j = 0; j < candidates.length; j++) if (!visited.has(j) && lengths[j] < (u < 0 ? Infinity : lengths[u])) u = j;
    if (u < 0) break;
    if (u === 1) return candidates[via[u]];
    visited.add(u);
    if (cost(candidates[u], target) + lengths[u] * 0.12 < cost(candidates[fallback], target) + lengths[fallback] * 0.12) fallback = u;
    for (let v = 1; v < candidates.length; v++) {
      if (visited.has(v)) continue;
      const length = lengths[u] + cost(candidates[u], candidates[v]);
      if (length < lengths[v] && clear(candidates[u], candidates[v])) { lengths[v] = length; via[v] = u === 0 ? v : via[u]; }
    }
  }
  return candidates[via[fallback]];
}
