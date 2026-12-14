// Grille du niveau : collisions, ligne de vue et cheminement.
import { T } from './config.js';
import { G } from './state.js';
import { WALL, DOOR, FURN, EXIT } from './levels.js';

export const INF = 30000;

export function prepareLevel(L) {
  L.doorAt = new Array(L.w * L.h).fill(null);
  for (const d of L.doors) for (const [x, y] of d.tiles) L.doorAt[y * L.w + x] = d;
}

export function tileAt(tx, ty) {
  const L = G.L;
  if (tx < 0 || ty < 0 || tx >= L.w || ty >= L.h) return WALL;
  return L.grid[ty * L.w + tx];
}
export const doorAt = (tx, ty) => G.L.doorAt[ty * G.L.w + tx];

// Le slayer est bloqué par les portes blindées fermées et la sortie scellée.
export function solidHero(tx, ty) {
  const v = tileAt(tx, ty);
  if (v === WALL || v === FURN) return true;
  if (v === DOOR) return !doorAt(tx, ty).open;
  if (v === EXIT) return !G.S.exitOpen;
  return false;
}
// Les démons passent par les conduits : seules les vraies parois les arrêtent.
export function solidMob(tx, ty) {
  const v = tileAt(tx, ty);
  return v === WALL || v === FURN || v === EXIT;
}
// Les balles passent au-dessus du mobilier bas.
export function solidShot(tx, ty) {
  const v = tileAt(tx, ty);
  if (v === WALL) return true;
  if (v === DOOR) return !doorAt(tx, ty).open;
  if (v === EXIT) return !G.S.exitOpen;
  return false;
}

export function collides(x, y, r, solid) {
  const x0 = Math.floor((x - r) / T), x1 = Math.floor((x + r) / T);
  const y0 = Math.floor((y - r) / T), y1 = Math.floor((y + r) / T);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!solid(tx, ty)) continue;
    const cx = Math.max(tx * T, Math.min(x, tx * T + T));
    const cy = Math.max(ty * T, Math.min(y, ty * T + T));
    if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return true;
  }
  return false;
}

export function move(e, dx, dy, solid) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 3));
  dx /= steps; dy /= steps;
  for (let i = 0; i < steps; i++) {
    e.x += dx; if (collides(e.x, e.y, e.r, solid)) e.x -= dx;
    e.y += dy; if (collides(e.x, e.y, e.r, solid)) e.y -= dy;
  }
}

export function lineOfSight(x0, y0, x1, y1, solid = solidShot) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 4);
  for (let i = 1; i < n; i++) {
    if (solid(Math.floor((x0 + (x1 - x0) * i / n) / T), Math.floor((y0 + (y1 - y0) * i / n) / T))) return false;
  }
  return true;
}

// Parcours en largeur depuis une ou plusieurs tuiles sources.
let queue = null;
export function bfs(field, sources, solid) {
  const { w, h } = G.L;
  if (!queue || queue.length < w * h) queue = new Int32Array(w * h);
  field.fill(INF);
  let qh = 0, qt = 0;
  for (const [sx, sy] of sources) {
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
    const i = sy * w + sx;
    if (field[i] !== 0) { field[i] = 0; queue[qt++] = i; }
  }
  while (qh < qt) {
    const i = queue[qh++];
    const x = i % w, y = (i / w) | 0, d = field[i] + 1;
    if (x + 1 < w && !solid(x + 1, y) && field[i + 1] > d) { field[i + 1] = d; queue[qt++] = i + 1; }
    if (x > 0 && !solid(x - 1, y) && field[i - 1] > d) { field[i - 1] = d; queue[qt++] = i - 1; }
    if (y + 1 < h && !solid(x, y + 1) && field[i + w] > d) { field[i + w] = d; queue[qt++] = i + w; }
    if (y > 0 && !solid(x, y - 1) && field[i - w] > d) { field[i - w] = d; queue[qt++] = i - w; }
  }
}

// Dijkstra pour le slayer : une porte fermée coûte d'autant plus cher qu'elle est solide.
export function heroPathField(field, goals) {
  const { w, h } = G.L;
  field.fill(1e9);
  const heap = [];
  const push = (c, i) => {
    heap.push([c, i]);
    let k = heap.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top;
  };
  for (const [gx, gy] of goals) { const i = gy * w + gx; field[i] = 0; push(0, i); }
  while (heap.length) {
    const [c, i] = pop();
    if (c > field[i]) continue;
    const x = i % w, y = (i / w) | 0;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const v = tileAt(nx, ny);
      if (v === WALL || v === FURN) continue;
      if (v === EXIT && !G.S.exitOpen && !goals.some(([a, b]) => a === nx && b === ny)) continue;
      let cost = 1;
      if (v === DOOR) { const d = doorAt(nx, ny); if (!d.open) cost += Math.ceil(d.hp / 10); }
      const j = ny * w + nx;
      if (c + cost < field[j]) { field[j] = c + cost; push(c + cost, j); }
    }
  }
}

// Prochaine tuile à viser en descendant un champ de distances.
export function flowStep(field, x, y, blocked) {
  const { w } = G.L;
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  let best = field[ty * w + tx] ?? INF, bx = tx, by = ty;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = tx + dx, ny = ty + dy;
    if (blocked(nx, ny)) continue;
    if (dx && dy && (blocked(tx + dx, ty) || blocked(tx, ty + dy))) continue;
    const v = field[ny * w + nx];
    if (v < best) { best = v; bx = nx; by = ny; }
  }
  if (bx === tx && by === ty) return null;
  return { x: bx * T + T / 2, y: by * T + T / 2, tx: bx, ty: by };
}
