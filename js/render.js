// =====================================================================
//  Rendu : niveau, entités, effets, minicarte.
// =====================================================================
import { T, VW, VH, PORTAL, TYPES, RITUAL, DOME } from './config.js';
import { GIB_SPRITES } from './gore.js';
import { G } from './state.js';
import { PAL, SPRITES, spriteSize } from './sprites.js';
import { WALL, DOOR, FURN, EXIT, DECO } from './levels.js';

export const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VW; canvas.height = VH;
ctx.imageSmoothingEnabled = false;

export const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; };

// ---------- Sprites rasterisés ----------
export const SPR = {};
export function buildSprites() {
  for (const [key, frames] of Object.entries(SPRITES)) {
    const { w, h } = spriteSize(frames);
    SPR[key] = { w, h, right: [], left: [], flash: [], dark: [] };
    for (const f of frames) {
      const [c, x] = mkCanvas(w, h), [fl, fx] = mkCanvas(w, h), [dk, dx] = mkCanvas(w, h);
      f.forEach((line, y) => {
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '.' || ch === ' ') continue;
          x.fillStyle = PAL[ch]; x.fillRect(i, y, 1, 1);
          fx.fillStyle = ch === 'k' ? '#ffffff' : '#ffe8e0'; fx.fillRect(i, y, 1, 1);
          dx.fillStyle = ch === 'k' ? '#0a0304' : '#2a070b'; dx.fillRect(i, y, 1, 1);
        }
      });
      const [m, mx] = mkCanvas(w, h);
      mx.translate(w, 0); mx.scale(-1, 1); mx.drawImage(c, 0, 0);
      SPR[key].right.push(c); SPR[key].left.push(m); SPR[key].flash.push(fl); SPR[key].dark.push(dk);
    }
  }
}
const spriteFor = (m) => (m.type === 'boss' ? G.L.boss.sprite : m.type);
const humanSprite = { patient: 'patient', staff: 'staff', visitor: 'visitor', surgeon: 'surgeonHuman' };

// ---------- Police 3x5 ----------
const FONT = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111',
  '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001001001001',
  '8': '111101111101111', '9': '111101111001111', '+': '000010111010000', '-': '000000111000000',
  '/': '001001010100100', ' ': '000000000000000', '!': '010010010000010', "'": '010010000000000',
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
  F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
  K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
  P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
  U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
  Z: '111001010100111', 'É': '010111100110111', 'Ô': '010101111101010',
};
export function drawText(c, str, x, y, color) {
  c.fillStyle = color;
  str = str.toUpperCase();
  for (let i = 0; i < str.length; i++) {
    const g = FONT[str[i]];
    if (!g) continue;
    for (let k = 0; k < 15; k++) if (g[k] === '1') c.fillRect(x + i * 4 + (k % 3), y + ((k / 3) | 0), 1, 1);
  }
}

// ---------- Calques du niveau ----------
let levelC = null, lctx = null, decalC = null, dctx = null, miniC = null;
const [vignC, vctx] = mkCanvas(VW, VH);
{
  const g = vctx.createRadialGradient(VW / 2, VH / 2, 80, VW / 2, VH / 2, 240);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.7)');
  vctx.fillStyle = g; vctx.fillRect(0, 0, VW, VH);
}
// halos pré-rendus
function glow(r, color) {
  const [c, x] = mkCanvas(r * 2, r * 2);
  const g = x.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
  return c;
}
const GLOW_RED = glow(40, 'rgba(200,22,30,0.55)');
const GLOW_SMALL = glow(16, 'rgba(255,74,61,0.5)');
const GLOW_HERO = glow(28, 'rgba(255,179,71,0.25)');
const GLOW_MUZZLE = glow(20, 'rgba(255,200,120,0.8)');

let rng = 1;
const rand = () => { rng = (rng * 16807) % 2147483647; return (rng - 1) / 2147483646; };

export function renderLevel() {
  const L = G.L, C = L.colors;
  const W = L.w * T, H = L.h * T;
  [levelC, lctx] = mkCanvas(W, H);
  [decalC, dctx] = mkCanvas(W, H);
  rng = 4242;
  const g = lctx;
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  const at = (x, y) => (x < 0 || y < 0 || x >= L.w || y >= L.h ? WALL : L.grid[y * L.w + x]);

  for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) {
    const v = at(tx, ty), px = tx * T, py = ty * T, d = L.deco[ty * L.w + tx];
    if (v === WALL) continue;
    // sol
    if (d === DECO.TILE_WHITE) { g.fillStyle = (tx + ty) % 2 ? '#1b2747' : '#172240'; }
    else g.fillStyle = (tx + ty) % 2 ? C.floorA : C.floorB;
    g.fillRect(px, py, T, T);
    g.fillStyle = C.grout; g.fillRect(px, py + T - 1, T, 1); g.fillRect(px + T - 1, py, 1, T);
    for (let i = 0; i < 3; i++) { g.fillStyle = rand() < 0.5 ? C.speck : C.grout; g.fillRect(px + ((rand() * T) | 0), py + ((rand() * T) | 0), 1, 1); }
    if (d === DECO.GRATE) { g.fillStyle = '#060a16'; for (let i = 1; i < T; i += 2) g.fillRect(px + 1, py + i, T - 2, 1); }
    if (d === DECO.HAZARD) { for (let i = 0; i < T; i++) { g.fillStyle = ((i + tx * 2) >> 1) % 2 ? '#7d0f16' : '#050203'; g.fillRect(px + i, py, 1, 2); g.fillRect(px + i, py + T - 2, 1, 2); } }
    if (d === DECO.CHAIR) { g.fillStyle = C.furn; g.fillRect(px + 2, py + 3, 6, 4); g.fillStyle = C.furnTop; g.fillRect(px + 2, py + 2, 6, 1); }
    if (rand() < 0.03) { g.fillStyle = '#2a070a'; for (let i = 0; i < 5; i++) g.fillRect(px + 2 + rand() * 6, py + 2 + rand() * 6, 1 + (rand() * 2 | 0), 1); }
    if (v === FURN) drawFurniture(g, tx, ty, d, C, at);
  }
  // murs avec effet de hauteur
  for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) {
    if (at(tx, ty) !== WALL) continue;
    const px = tx * T, py = ty * T;
    const openBelow = at(tx, ty + 1) !== WALL;
    const openAny = openBelow || at(tx, ty - 1) !== WALL || at(tx - 1, ty) !== WALL || at(tx + 1, ty) !== WALL;
    if (!openAny) { g.fillStyle = C.bg; g.fillRect(px, py, T, T); if (rand() < 0.04) { g.fillStyle = '#0a1020'; g.fillRect(px + 3, py + 3, 3, 1); } continue; }
    g.fillStyle = C.wall; g.fillRect(px, py, T, T);
    g.fillStyle = C.wallTop; g.fillRect(px, py, T, 3);
    if (at(tx, ty - 1) !== WALL) { g.fillStyle = C.wallEdge; g.fillRect(px, py, T, 1); }
    if (openBelow) {
      g.fillStyle = C.wallDark; g.fillRect(px, py + T - 3, T, 3);
      g.fillStyle = '#7d0f16'; if ((tx % 6) === 0) g.fillRect(px + 2, py + T - 2, 6, 1); // bande rouge « hard tech »
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(px, py + T, T, 3);
    }
    g.fillStyle = C.wallDark; g.fillRect(px + 4, py + 4, 1, 3);
    if (rand() < 0.15) { g.fillStyle = C.steel; g.fillRect(px + 1 + (rand() * 6 | 0), py + 4, 2, 1); }
  }
  // inscriptions au sol
  for (const lb of L.labels) {
    drawText(g, lb.text, lb.x + 1, lb.y + 1, '#050814');
    drawText(g, lb.text, lb.x, lb.y, '#2c3d6e');
  }
  // minicarte
  [miniC] = mkCanvas(L.w, L.h);
  const mctx = miniC.getContext('2d');
  for (let ty = 0; ty < L.h; ty++) for (let tx = 0; tx < L.w; tx++) {
    const v = at(tx, ty);
    mctx.fillStyle = v === WALL ? '#03050c' : v === FURN ? '#1e2846' : v === EXIT ? '#c8161e' : '#121c38';
    mctx.fillRect(tx, ty, 1, 1);
  }
}

function drawFurniture(g, tx, ty, d, C, at) {
  const px = tx * T, py = ty * T;
  const same = (x, y) => at(x, y) === FURN && G.L.deco[y * G.L.w + x] === d;
  const top = !same(tx, ty - 1), bottom = !same(tx, ty + 1), left = !same(tx - 1, ty), right = !same(tx + 1, ty);
  const box = (fill, topFill) => {
    g.fillStyle = '#04060d'; g.fillRect(px, py, T, T);
    g.fillStyle = fill; g.fillRect(px + (left ? 1 : 0), py + (top ? 1 : 0), T - (left ? 1 : 0) - (right ? 1 : 0), T - (top ? 1 : 0) - (bottom ? 2 : 0));
    if (top && topFill) { g.fillStyle = topFill; g.fillRect(px + (left ? 1 : 0), py + 1, T - (left ? 1 : 0) - (right ? 1 : 0), 2); }
  };
  switch (d) {
    case DECO.BED:
      box(C.sheet, '#c3d0ea');
      if (top) { g.fillStyle = '#e4ebf5'; g.fillRect(px + 2, py + 3, 6, 3); }
      if (Math.random() < 0.3) { g.fillStyle = '#7d0f16'; g.fillRect(px + 3 + (Math.random() * 4 | 0), py + 5, 2, 2); }
      break;
    case DECO.TABLE: case DECO.DESK: case DECO.COUNTER:
      box(C.furn, C.furnTop);
      if (d === DECO.DESK && top) { g.fillStyle = '#ff4a3d'; g.fillRect(px + 4, py + 4, 2, 1); }
      break;
    case DECO.CABINET: case DECO.DRAWER:
      box(C.steel, '#7b879c');
      g.fillStyle = '#2a3346'; g.fillRect(px + 2, py + 4, 6, 1);
      if (d === DECO.DRAWER) { g.fillStyle = '#98a4b8'; g.fillRect(px + 4, py + 6, 2, 1); }
      break;
    case DECO.OPTABLE:
      box('#5b6577', '#98a4b8');
      g.fillStyle = '#7d0f16'; if (Math.random() < 0.6) g.fillRect(px + 2 + (Math.random() * 5 | 0), py + 3 + (Math.random() * 4 | 0), 3, 2);
      break;
    case DECO.STRETCHER:
      box('#8696bb', '#c3d0ea');
      break;
    case DECO.SCANNER:
      box('#2a3346', '#4f5a70');
      g.fillStyle = '#0b1328'; g.fillRect(px + 3, py + 3, 4, 4);
      break;
    case DECO.AMBULANCE:
      box('#c3d0ea', '#e4ebf5');
      if (!top && !bottom) { g.fillStyle = '#c8161e'; g.fillRect(px, py + 4, T, 2); }
      break;
    case DECO.GLASS:
      g.fillStyle = '#0d1a33'; g.fillRect(px, py, T, T);
      g.fillStyle = '#3a5a8a'; g.fillRect(px + 3, py, 4, T);
      g.fillStyle = '#8fb0dc'; g.fillRect(px + 4, py + 1, 1, 3);
      break;
    default:
      box(C.furn, C.furnTop);
  }
}

export function stampBlood(x, y, n = 1, big = false) {
  if (!dctx) return;
  for (let i = 0; i < n; i++) {
    dctx.fillStyle = Math.random() < 0.6 ? 'rgba(90,8,14,0.85)' : 'rgba(150,14,22,0.8)';
    const s = big ? 1 + (Math.random() * 2 | 0) : 1;
    dctx.fillRect((x + (Math.random() - 0.5) * (big ? 10 : 3)) | 0, (y + (Math.random() - 0.5) * (big ? 8 : 3)) | 0, s, s);
  }
}
export function stampCorpse(m) {
  if (!dctx) return;
  const s = SPR[spriteFor(m)];
  dctx.globalAlpha = 0.55;
  dctx.drawImage(s.dark[0], (m.x - s.w / 2) | 0, (m.y - s.h + 4) | 0);
  dctx.globalAlpha = 1;
}

// Gore : traînée de sang directionnelle incrustée dans le décor
export function splat(x, y, angle, size, pool) {
  if (!dctx) return;
  if (pool) {
    for (let i = 0; i < size * 6; i++) {
      const r = Math.random() * size, a = Math.random() * 6.29;
      dctx.fillStyle = Math.random() < 0.6 ? 'rgba(90,8,14,0.9)' : 'rgba(130,12,20,0.85)';
      dctx.fillRect((x + Math.cos(a) * r * 1.3) | 0, (y + 2 + Math.sin(a) * r * 0.7) | 0, 2, 1);
    }
    return;
  }
  const len = Math.max(1, Math.round(size * (1 + Math.random() * 2)));
  const ca = Math.cos(angle), sa = Math.sin(angle);
  for (let i = 0; i < len; i++) {
    dctx.fillStyle = i === 0 ? 'rgba(150,14,22,0.9)' : Math.random() < 0.5 ? 'rgba(110,10,18,0.8)' : 'rgba(80,6,12,0.75)';
    const w = i === 0 && size > 1.5 ? 2 : 1;
    dctx.fillRect((x + ca * i) | 0, (y + sa * i) | 0, w, w);
  }
  if (size > 2 && Math.random() < 0.5) { // petites gouttes satellites
    dctx.fillStyle = 'rgba(120,10,18,0.8)';
    dctx.fillRect((x + ca * (len + 2) + (Math.random() - 0.5) * 3) | 0, (y + sa * (len + 2) + (Math.random() - 0.5) * 3) | 0, 1, 1);
  }
}
export function bakeGib(g) {
  if (!dctx) return;
  const img = GIB_SPRITES[g.mat][g.spr][g.rot];
  dctx.globalAlpha = 0.9;
  dctx.drawImage(img, Math.round(g.x - img.width / 2), Math.round(g.y - img.height / 2));
  dctx.globalAlpha = 1;
}

// ---------- Caméra ----------
export const ZOOMS = [1, 2, 3];
const vw = () => VW / G.cam.z, vh = () => VH / G.cam.z;
export function clampCam() {
  const L = G.L;
  const m = 20 / G.cam.z;
  G.cam.x = Math.max(-m, Math.min(L.w * T - vw() + m, G.cam.x));
  G.cam.y = Math.max(-m, Math.min(L.h * T - vh() + m, G.cam.y));
}
export function centerOn(x, y) { G.cam.x = x - vw() / 2; G.cam.y = y - vh() / 2; clampCam(); }
// zoom en gardant le point écran (sx, sy) fixe
export function setZoom(z, sx = VW / 2, sy = VH / 2) {
  z = Math.max(1, Math.min(3, z));
  const wx = G.cam.x + sx / G.cam.z, wy = G.cam.y + sy / G.cam.z;
  G.cam.z = z;
  G.cam.x = wx - sx / z; G.cam.y = wy - sy / z;
  clampCam();
}
export function toWorld(sx, sy) { return { x: G.cam.x + sx / G.cam.z, y: G.cam.y + sy / G.cam.z }; }
// caméra qui suit le slayer en douceur
export function followCam(dt) {
  const S = G.S;
  if (!G.cam.follow || !S || !S.hero) return;
  // dans l'arène on suit le boss, en gardant un œil sur le slayer
  const b = S.arena && S.boss;
  let fx = S.hero.x, fy = S.hero.y;
  if (b) {
    // décalé vers le slayer, mais le boss reste toujours bien dans le cadre
    const ox = Math.max(-vw() * 0.25, Math.min(vw() * 0.25, (S.hero.x - b.x) * 0.3));
    const oy = Math.max(-vh() * 0.22, Math.min(vh() * 0.22, (S.hero.y - b.y) * 0.3));
    fx = b.x + ox; fy = b.y + oy;
  }
  const tx = fx - vw() / 2, ty = fy - vh() / 2;
  const k = 1 - Math.exp(-5 * dt);
  G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k;
  clampCam();
}

// Minicarte : coin haut droit de la vue
export const MINI = { x: VW - 0, y: 0, scale: 1 };
export function miniRect() {
  const L = G.L;
  return { x: VW - L.w - 4, y: 4, w: L.w, h: L.h };
}

// ---------- Rendu principal ----------
function drawSprite(key, x, y, face, anim, flash) {
  const s = SPR[key];
  const fi = Math.floor(anim) % s.right.length;
  const img = flash ? s.flash[fi] : face < 0 ? s.left[fi] : s.right[fi];
  ctx.drawImage(img, Math.round(x - s.w / 2), Math.round(y - s.h + 2));
}
// Le boss : queue qui fouette, marche en 4 temps, souffle au repos, images fantômes en charge.
function drawBoss(e, key, t) {
  const s = SPR[key], f = e.face;
  const moving = e.moving || !!e.dash;
  const fi = e.dash ? 0 : moving ? Math.floor(e.anim) % 4 : 0;
  // rebond : il s'enfonce à chaque appui, respire au repos
  const bob = e.dash ? 1 : moving ? (fi % 2 ? -1 : 0) : (Math.sin(t * 2.5) > 0.7 ? -1 : 0);
  const lean = e.dash ? f * 2 : e.stun > 0 ? Math.round(Math.sin(t * 14)) : 0; // vacille quand il est étourdi
  const x = Math.round(e.x - s.w / 2 + lean), y = Math.round(e.y - s.h + 2 + bob);
  if (e.dash) { // traînée de la charge
    for (let k = 3; k >= 1; k--) {
      ctx.globalAlpha = 0.12 * (4 - k);
      ctx.drawImage(s.flash[fi], Math.round(x - e.dash.vx * 0.018 * k), Math.round(y - e.dash.vy * 0.018 * k));
    }
    ctx.globalAlpha = 1;
  }
  drawTail(e, t, moving, bob);
  const img = e.flash > 0 ? s.flash[fi] : f < 0 ? s.left[fi] : s.right[fi];
  ctx.drawImage(img, x, y);
  // étourdi : étoiles qui tournent au-dessus des cornes
  if (e.stun > 0) {
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + i * 2.09;
      const sx = Math.round(e.x + Math.cos(a) * 9), sy = Math.round(y - 2 + Math.sin(a) * 2.5);
      ctx.fillStyle = '#ffb347'; ctx.fillRect(sx - 1, sy, 3, 1); ctx.fillRect(sx, sy - 1, 1, 3);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(sx, sy, 1, 1);
    }
  }
  // les yeux brûlent pendant la charge
  if (e.dash) { ctx.fillStyle = '#ffffff'; ctx.fillRect(x + (f > 0 ? 9 : 11), y + 5, 1, 1); ctx.fillRect(x + (f > 0 ? 12 : 8), y + 5, 1, 1); }
}
function drawTail(e, t, moving, bob) {
  const f = e.face;
  // la queue part du bas du dos, s'en va vers l'arrière puis remonte en crochet, et fouette l'air
  let px = e.x - f * 5, py = e.y - 6 + bob;
  const amp = e.dash ? 0.15 : moving ? 0.8 : 0.4, speed = moving ? 11 : 3.5;
  let a = f > 0 ? Math.PI - 0.7 : 0.7;
  const pts = [];
  for (let i = 0; i < 10; i++) {
    a += f * 0.1 + Math.sin(t * speed - i * 0.6) * amp * 0.3;
    px += Math.cos(a) * 1.4; py += Math.sin(a) * 1.4;
    pts.push([Math.round(px), Math.round(py), i]);
  }
  ctx.fillStyle = '#050203';
  for (const [x, y, i] of pts) { const w = i < 3 ? 3 : 2; ctx.fillRect(x - 1, y - 1, w + 1, w + 1); }
  for (const [x, y, i] of pts) { const w = i < 3 ? 3 : 2; ctx.fillStyle = i < 5 ? '#7d0f16' : '#c8161e'; ctx.fillRect(x - 1, y - 1, w, w - 1); }
  // pointe en fer de lance
  const tx = Math.round(px + Math.cos(a) * 3), ty = Math.round(py + Math.sin(a) * 3);
  ctx.fillStyle = '#050203'; ctx.fillRect(tx - 2, ty - 2, 5, 5);
  ctx.fillStyle = '#ff4a3d'; ctx.fillRect(tx - 1, ty - 1, 3, 3);
  ctx.fillStyle = '#eadbc8'; ctx.fillRect(tx, ty - 1, 1, 1);
}

function bar(x, y, w, k, c) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#000'; ctx.fillRect(x - 1, y - 1, w + 2, 3);
  ctx.fillStyle = '#3d0a0f'; ctx.fillRect(x, y, w, 1);
  ctx.fillStyle = c; ctx.fillRect(x, y, Math.max(0, Math.round(w * k)), 1);
}
const inView = (x, y, m = 30) => x > G.cam.x - m && x < G.cam.x + vw() + m && y > G.cam.y - m && y < G.cam.y + vh() + m;

function pentagram(cx, cy, r, rot, color, width = 1) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.75, 0, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i <= 5; i++) {
    const a = rot + (i * 2 * (Math.PI * 2)) / 5 - Math.PI / 2;
    const x = cx + Math.cos(a) * r * 0.92, y = cy + Math.sin(a) * r * 0.92 * 0.75;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.lineWidth = 1;
}

export function render() {
  const S = G.S, L = G.L;
  if (!S || !levelC) return;
  const t = S.t;
  const shx = S.shake ? Math.round((Math.random() - 0.5) * S.shake) : 0;
  const shy = S.shake ? Math.round((Math.random() - 0.5) * S.shake) : 0;
  const z = G.cam.z;
  const cx = Math.round(G.cam.x * z), cy = Math.round(G.cam.y * z);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = L.colors.bg; ctx.fillRect(0, 0, VW, VH);
  ctx.setTransform(z, 0, 0, z, -cx + shx * z, -cy + shy * z);
  ctx.drawImage(levelC, 0, 0);
  ctx.drawImage(decalC, 0, 0);

  // portes blindées
  for (const d of L.doors) {
    for (const [tx, ty] of d.tiles) {
      const px = tx * T, py = ty * T;
      if (!inView(px, py)) continue;
      if (d.open) {
        ctx.fillStyle = '#0a0f1f'; ctx.fillRect(px, py, T, T);
        ctx.fillStyle = '#4f5a70'; ctx.fillRect(px + 1, py + 2, 2, 1); ctx.fillRect(px + 6, py + 7, 3, 1);
        continue;
      }
      const dmg = 1 - d.hp / d.maxHp;
      ctx.fillStyle = d.flash > 0 ? '#eadbc8' : '#2a3346'; ctx.fillRect(px, py, T, T);
      ctx.fillStyle = '#5b6577';
      if (d.vertical) { ctx.fillRect(px + 2, py, 6, T); ctx.fillStyle = '#2a3346'; ctx.fillRect(px + 2, py + 4, 6, 1); }
      else { ctx.fillRect(px, py + 2, T, 6); ctx.fillStyle = '#2a3346'; ctx.fillRect(px + 4, py + 2, 1, 6); }
      // bandes de danger
      ctx.fillStyle = '#c8161e';
      if (d.vertical) ctx.fillRect(px + 4, py + 1, 2, 2); else ctx.fillRect(px + 1, py + 4, 2, 2);
      if (d.maxHp > 1000) { ctx.fillStyle = '#98a4b8'; ctx.fillRect(px + 1, py + 1, 1, 1); ctx.fillRect(px + 8, py + 8, 1, 1); }
      if (dmg > 0.3) { ctx.fillStyle = '#050203'; ctx.fillRect(px + 3, py + 5, 2, 1); }
      if (dmg > 0.6) { ctx.fillStyle = '#050203'; ctx.fillRect(px + 6, py + 2, 1, 3); ctx.fillStyle = '#ffb347'; ctx.fillRect(px + 5, py + 6, 1, 1); }
    }
  }
  // sortie
  for (const [tx, ty] of L.exit) {
    const px = tx * T, py = ty * T;
    if (S.exitOpen) { ctx.fillStyle = '#0a0f1f'; ctx.fillRect(px, py, T, T); ctx.fillStyle = (Math.floor(t * 3) % 2) ? '#eadbc8' : '#4f5a70'; ctx.fillRect(px + 7, py, 2, T); }
    else { ctx.fillStyle = '#050203'; ctx.fillRect(px, py, T, T); ctx.fillStyle = `rgba(200,22,30,${0.5 + 0.3 * Math.sin(t * 4)})`; ctx.fillRect(px + 1, py, 8, T); ctx.fillStyle = '#050203'; for (let i = 0; i < T; i += 3) ctx.fillRect(px + 1, py + i, 8, 1); }
  }
  if (L.exit.length) { const [ex, ey] = L.exit[0]; drawText(ctx, 'SORTIE', ex * T - 22, ey * T - 8, S.exitOpen ? '#eadbc8' : '#7d0f16'); }

  // grand pentacle
  const P = S.pentacle;
  if (inView(P.x, P.y, 60)) {
    const k = P.souls / RITUAL.souls;
    if (!P.destroyed) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + 0.5 * Math.min(1, k) + 0.1 * Math.sin(t * 3);
      ctx.drawImage(GLOW_RED, P.x - 40, P.y - 40);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      pentagram(P.x, P.y, P.r + 6, P.anim * 0.1, P.flash > 0 ? '#eadbc8' : k > 0 ? '#ff4a3d' : '#7d0f16', 2);
      pentagram(P.x, P.y, P.r - 4, -P.anim * 0.2, '#c8161e', 1);
      // jauge d'âmes : bougies autour
      for (let i = 0; i < RITUAL.souls; i++) {
        const a = (i / RITUAL.souls) * Math.PI * 2 - Math.PI / 2;
        const x = Math.round(P.x + Math.cos(a) * (P.r + 11)), y = Math.round(P.y + Math.sin(a) * (P.r + 11) * 0.75);
        ctx.fillStyle = '#050203'; ctx.fillRect(x - 1, y - 1, 3, 4);
        ctx.fillStyle = i < P.souls ? (Math.random() < 0.8 ? '#ff4a3d' : '#ffb347') : '#2a3346';
        ctx.fillRect(x, y - (i < P.souls ? 2 : 0), 1, i < P.souls ? 3 : 1);
      }
      if (P.summoned) { ctx.strokeStyle = `rgba(255,74,61,${0.4 + 0.3 * Math.sin(t * 6)})`; ctx.beginPath(); ctx.arc(P.x, P.y, P.r + 14, 0, 6.29); ctx.stroke(); }
      else if (P.hp < P.maxHp) bar(P.x - 15, P.y + P.r + 6, 30, P.hp / P.maxHp, '#eadbc8');
    } else {
      pentagram(P.x, P.y, P.r + 6, 0, '#2a070a', 2);
    }
  }

  // trousses de soin
  for (const p of S.pickups) {
    if (!inView(p.x, p.y)) continue;
    ctx.fillStyle = '#050203'; ctx.fillRect(p.x - 4, p.y - 3, 8, 7);
    ctx.fillStyle = '#e4ebf5'; ctx.fillRect(p.x - 3, p.y - 2, 6, 5);
    ctx.fillStyle = '#c8161e'; ctx.fillRect(p.x - 1, p.y - 2, 2, 5); ctx.fillRect(p.x - 3, p.y, 6, 1);
  }

  // portails : mini pentacles
  for (const p of S.portals) {
    if (!inView(p.x, p.y)) continue;
    const dying = S.phase === 'action' && p.life < 6;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6 + 0.2 * Math.sin(p.anim * 5);
    ctx.drawImage(GLOW_SMALL, p.x - 16, p.y - 16);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#050203'; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r + 1, (p.r + 1) * 0.75, 0, 0, 6.29); ctx.fill();
    pentagram(p.x, p.y, p.r + 1, p.anim * 1.5, p.flash > 0 ? '#ffffff' : dying && Math.floor(p.anim * 8) % 2 ? '#eadbc8' : '#ff4a3d');
    const lifeK = Math.max(0, p.life / PORTAL.life);
    ctx.strokeStyle = '#7d0f16';
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 4, -Math.PI / 2, -Math.PI / 2 + lifeK * Math.PI * 2); ctx.stroke();
    if (p.hp < p.maxHp) bar(p.x - 6, p.y + 10, 12, p.hp / p.maxHp, '#eadbc8');
    const q = String(p.queue.length);
    drawText(ctx, q, Math.round(p.x - q.length * 2 + 1), Math.round(p.y - 16), p.queue.length ? '#eadbc8' : '#7d0f16');
  }

  // repères des essaims sélectionnés
  const selSwarms = new Set();
  for (const m of S.selected) selSwarms.add(m.swarm);
  for (const id of selSwarms) {
    const sw = S.swarms.get(id);
    if (!sw || sw.order !== 'hold') continue;
    ctx.fillStyle = '#eadbc8'; ctx.fillRect(Math.round(sw.tx), Math.round(sw.ty) - 7, 1, 7);
    ctx.fillStyle = '#ff4a3d'; ctx.fillRect(Math.round(sw.tx) + 1, Math.round(sw.ty) - 7, 4, 3);
  }

  // éclairages de secours
  ctx.globalCompositeOperation = 'lighter';
  for (const l of L.lights) {
    if (!inView(l.x, l.y, 40)) continue;
    const a = 0.25 + 0.25 * Math.sin(t * 2.5 + l.x * 0.05);
    ctx.globalAlpha = Math.max(0, a);
    ctx.drawImage(GLOW_RED, l.x - 40, l.y - 40);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  for (const l of L.lights) { if (!inView(l.x, l.y)) continue; ctx.fillStyle = '#ff4a3d'; ctx.fillRect(l.x - 1, l.y - 1, 2, 2); }

  // entités triées par profondeur
  const ents = [];
  for (const m of S.mobs) if (inView(m.x, m.y)) ents.push(m);
  for (const h of S.humans) if (inView(h.x, h.y)) ents.push(h);
  const H = S.hero;
  if (!H.dead && (S.phase === 'action' || S.phase === 'arrival')) ents.push(H);
  ents.sort((a, b) => a.y - b.y);
  for (const e of ents) {
    if (e === H) { drawHero(H); continue; }
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(Math.round(e.x - e.r), Math.round(e.y + 1), Math.round(e.r * 2), 2);
    if (e.kind) { // humain
      const conv = e.state === 'converting';
      drawSprite(humanSprite[e.kind], e.x + (conv ? (Math.random() - 0.5) * 2 : 0), e.y, e.face, e.moving ? e.anim : 0, conv && Math.floor(t * 12) % 2);
      if (e.state === 'flee' && Math.floor(t * 4) % 2) drawText(ctx, '!', Math.round(e.x) - 1, Math.round(e.y) - 18, '#8fb0dc');
      continue;
    }
    const sel = S.selected.has(e);
    if (sel) { ctx.fillStyle = '#eadbc8'; ctx.fillRect(Math.round(e.x - e.r - 1), Math.round(e.y + 2), 2, 1); ctx.fillRect(Math.round(e.x + e.r - 1), Math.round(e.y + 2), 2, 1); }
    const key = spriteFor(e);
    const lx = e.lunge > 0 ? e.face : 0;
    if (e.type === 'boss') {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(GLOW_SMALL, e.x - 16, e.y - 22); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
    if (e.type === 'boss') { drawBoss(e, key, t); continue; }
    drawSprite(key, e.x + lx, e.y, e.face, e.anim, e.flash > 0 || (e.fuse >= 0 && Math.floor(t * 20) % 2));
    if (e.type === 'possede') { ctx.fillStyle = Math.floor(t * 3) % 2 ? '#ff4a3d' : '#eadbc8'; ctx.fillRect(Math.round(e.x), Math.round(e.y - SPR.possede.h - 1), 1, 1); }
    if ((e.type === 'mastodonte' || e.type === 'boss') && e.hp < e.maxHp) bar(e.x - 8, e.y - SPR[key].h - 1, 16, e.hp / e.maxHp, '#c8161e');
  }

  // projectiles
  for (const b of S.bullets) {
    if (!inView(b.x, b.y)) continue;
    if (b.kind === 'bullet') {
      ctx.strokeStyle = '#ffe0a0';
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.012, b.y - b.vy * 0.012); ctx.stroke();
    } else if (b.kind === 'spit') {
      ctx.fillStyle = '#ff4a3d'; ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 3, 3);
      ctx.fillStyle = '#eadbc8'; ctx.fillRect(Math.round(b.x), Math.round(b.y), 1, 1);
    } else if (b.kind === 'grenade') {
      ctx.fillStyle = '#050203'; ctx.fillRect(Math.round(b.x) - 2, Math.round(b.y) - 2, 4, 4);
      ctx.fillStyle = Math.floor(t * 10) % 2 ? '#ffb347' : '#4f5a70'; ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 2, 2);
    } else if (b.kind === 'rocket') {
      ctx.fillStyle = '#98a4b8'; ctx.fillRect(Math.round(b.x) - 2, Math.round(b.y) - 1, 4, 3);
      ctx.fillStyle = '#ffb347'; ctx.fillRect(Math.round(b.x - b.vx * 0.02), Math.round(b.y - b.vy * 0.02), 2, 2);
    } else if (b.kind === 'plasma') {
      ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(GLOW_MUZZLE, b.x - 20, b.y - 20); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, 6.29); ctx.fill();
    }
  }

  // zones marquées par le slayer (patterns de l'arène)
  for (const w of S.warns) {
    const k = 1 - w.t / w.life;
    const blink = Math.floor(t * (6 + k * 14)) % 2;
    if (w.kind === 'circle') {
      ctx.globalAlpha = 0.15 + k * 0.3;
      ctx.fillStyle = '#c8161e';
      ctx.beginPath(); ctx.ellipse(w.x, w.y, w.r, w.r * 0.75, 0, 0, 6.29); ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = blink ? '#ff4a3d' : '#ffb347';
      ctx.beginPath(); ctx.ellipse(w.x, w.y, w.r * k, w.r * 0.75 * k, 0, 0, 6.29); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(w.x, w.y, w.r, w.r * 0.75, 0, 0, 6.29); ctx.stroke();
    } else if (w.kind === 'line') {
      ctx.save(); ctx.translate(w.x, w.y); ctx.rotate(w.a);
      ctx.globalAlpha = 0.2 + k * 0.35; ctx.fillStyle = '#c8161e'; ctx.fillRect(0, -w.w / 2, w.len, w.w);
      ctx.globalAlpha = 1; ctx.fillStyle = blink ? '#ff4a3d' : '#ffb347';
      ctx.fillRect(0, -w.w / 2, w.len * k, 1); ctx.fillRect(0, w.w / 2 - 1, w.len * k, 1);
      ctx.restore();
    }
  }

  // gore : gouttes en vol et morceaux (ombre au sol + objet en hauteur)
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  for (const g of S.gibs) if (g.z > 0.5 && inView(g.x, g.y, 5)) ctx.fillRect(Math.round(g.x) - 1, Math.round(g.y), 2, 1);
  for (const g of S.gibs) {
    if (!inView(g.x, g.y, 5)) continue;
    const img = GIB_SPRITES[g.mat][g.spr][g.rot];
    ctx.drawImage(img, Math.round(g.x - img.width / 2), Math.round(g.y - g.z - img.height / 2));
  }
  for (const d of S.drops) {
    if (!inView(d.x, d.y, 5)) continue;
    ctx.fillStyle = d.c;
    const s = d.big ? 2 : 1;
    ctx.fillRect(Math.round(d.x), Math.round(d.y - d.z), s, s);
    if (d.vz > 0 || d.z > 4) ctx.fillRect(Math.round(d.x - d.vx * 0.012), Math.round(d.y - d.z + d.vz * 0.012), 1, 1);
  }

  // particules
  for (const q of S.parts) { if (inView(q.x, q.y, 5)) { ctx.fillStyle = q.c; ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1); } }

  // effets
  for (const f of S.fx) {
    const k = 1 - f.t / f.life;
    if (f.kind === 'ring' || f.kind === 'boom') {
      const r = f.r + (f.max - f.r) * k;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = f.kind === 'boom' ? (k < 0.5 ? '#ffe0a0' : '#ff4a3d') : f.c;
      ctx.lineWidth = f.kind === 'boom' ? 3 : 1;
      ctx.beginPath(); ctx.arc(Math.round(f.x), Math.round(f.y), r, 0, 6.29); ctx.stroke();
      if (f.kind === 'boom' && k < 0.3) { ctx.fillStyle = '#ff4a3d'; ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.7, 0, 6.29); ctx.fill(); }
      ctx.globalAlpha = 1; ctx.lineWidth = 1;
    } else if (f.kind === 'flag') {
      ctx.strokeStyle = '#eadbc8'; ctx.globalAlpha = 1 - k;
      ctx.beginPath(); ctx.ellipse(f.x, f.y, 3 + k * 8, (3 + k * 8) * 0.7, 0, 0, 6.29); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (f.kind === 'soul') {
      const x = f.x + (f.tx - f.x) * k, y = f.y + (f.ty - f.y) * k - Math.sin(k * Math.PI) * 20;
      ctx.fillStyle = '#eadbc8'; ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
      ctx.fillStyle = '#ff4a3d'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
  }

  for (const tx of S.texts) drawText(ctx, tx.s, Math.round(tx.x - tx.s.length * 2), Math.round(tx.y), tx.c);

  // aperçu de placement de portail (souris)
  const hv = G.ui.hover;
  if (hv && G.ui.mode === 'portal') {
    const onPortal = S.portals.find((p) => Math.hypot(p.x - hv.x, p.y - hv.y) < 12);
    if (!onPortal) pentagram(Math.round(hv.x), Math.round(hv.y), PORTAL.r + 1, t, G.ui.placeOk ? 'rgba(255,74,61,0.8)' : 'rgba(120,120,140,0.5)');
  }
  // cadre de sélection
  const br = G.ui.boxRect;
  if (br) {
    ctx.strokeStyle = '#eadbc8'; ctx.setLineDash([2, 2]);
    ctx.strokeRect(Math.min(br.x0, br.x1) + 0.5, Math.min(br.y0, br.y1) + 0.5, Math.abs(br.x1 - br.x0), Math.abs(br.y1 - br.y0));
    ctx.setLineDash([]);
  }

  // couche d'écran
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(vignC, 0, 0);
  if (!H.dead && H.flash > 0) { ctx.fillStyle = 'rgba(200,22,30,0.06)'; ctx.fillRect(0, 0, VW, VH); }
  drawOffscreenArrow(H.dead ? null : H, '#ffb347');
  if (S.boss) drawOffscreenArrow(S.boss, '#ff4a3d');
  drawMinimap();
}

function drawHero(h) {
  if (h.invuln > 0 && Math.floor(G.S.t * 15) % 2) return;
  ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(GLOW_HERO, h.x - 28, h.y - 32);
  if (h.muzzle > 0) ctx.drawImage(GLOW_MUZZLE, h.x + Math.cos(h.aim) * 9 - 20, h.y - 5 + Math.sin(h.aim) * 9 - 20);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(Math.round(h.x - 4), Math.round(h.y + 1), 8, 2);
  drawSprite('hero', h.x, h.y, h.face, h.moving ? h.anim : 0, h.flash > 0);
  if (h.muzzle > 0) {
    ctx.fillStyle = '#fff2c0';
    const mx = Math.round(h.x + Math.cos(h.aim) * 9), my = Math.round(h.y - 5 + Math.sin(h.aim) * 9);
    ctx.fillRect(mx - 1, my - 1, 3, 3);
  }
  bar(h.x - 8, h.y - 16, 16, h.hp / h.maxHp, h.state === 'fight' ? '#ffb347' : '#8fb0dc');
  const t = G.S.t;
  if (h.state === 'retreat' && Math.floor(t * 6) % 2) drawText(ctx, 'EPUISE', Math.round(h.x) - 11, Math.round(h.y) - 24, '#ffb347');
  if (h.state === 'dome') {
    // dôme de force : hexagones techno qui scintillent
    const R = DOME.r, cy = h.y - 4;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.18 + Math.sin(t * 8) * 0.05;
    ctx.fillStyle = '#3f5f96';
    ctx.beginPath(); ctx.ellipse(h.x, cy, R, R * 0.85, 0, 0, 6.29); ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = Math.floor(t * 10) % 2 ? '#8fb0dc' : '#e4ebf5';
    ctx.beginPath(); ctx.ellipse(h.x, cy, R, R * 0.85, 0, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#e4ebf5';
    for (let i = 0; i < 10; i++) {
      const a = t * 1.5 + i * 0.628;
      const yy = Math.sin(i * 1.7 + t * 2) * 0.8;
      ctx.fillRect(Math.round(h.x + Math.cos(a) * R * 0.95), Math.round(cy + Math.sin(a) * R * 0.85 * (0.4 + yy * 0.5)), 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    if (G.S.arena && Math.floor(t * 3) % 2) drawText(ctx, 'FRAPPE', Math.round(h.x) - 11, Math.round(cy - R - 8), '#ff4a3d');
  }
}

function drawOffscreenArrow(e, color) {
  if (!e) return;
  const sx = (e.x - G.cam.x) * G.cam.z, sy = (e.y - G.cam.y) * G.cam.z;
  if (sx >= 0 && sx <= VW && sy >= 0 && sy <= VH) return;
  const cx = VW / 2, cy = VH / 2;
  const a = Math.atan2(sy - cy, sx - cx);
  const k = Math.min((VW / 2 - 8) / Math.abs(Math.cos(a) || 1e-6), (VH / 2 - 8) / Math.abs(Math.sin(a) || 1e-6));
  const x = cx + Math.cos(a) * k, y = cy + Math.sin(a) * k;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + Math.cos(a) * 5, y + Math.sin(a) * 5);
  ctx.lineTo(x + Math.cos(a + 2.4) * 5, y + Math.sin(a + 2.4) * 5);
  ctx.lineTo(x + Math.cos(a - 2.4) * 5, y + Math.sin(a - 2.4) * 5);
  ctx.fill();
}

function drawMinimap() {
  const S = G.S, L = G.L;
  const r = miniRect();
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#000'; ctx.fillRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
  ctx.drawImage(miniC, r.x, r.y);
  ctx.globalAlpha = 1;
  const px = (x) => r.x + Math.floor(x / T), py = (y) => r.y + Math.floor(y / T);
  for (const d of L.doors) for (const [tx, ty] of d.tiles) { ctx.fillStyle = d.open ? '#121c38' : d.maxHp > 1000 ? '#98a4b8' : '#5b6577'; ctx.fillRect(r.x + tx, r.y + ty, 1, 1); }
  const P = S.pentacle;
  if (!P.destroyed) { ctx.fillStyle = Math.floor(S.t * 2) % 2 ? '#ff4a3d' : '#7d0f16'; ctx.fillRect(px(P.x) - 1, py(P.y) - 1, 3, 3); }
  ctx.fillStyle = '#8fb0dc'; for (const h of S.humans) ctx.fillRect(px(h.x), py(h.y), 1, 1);
  for (const m of S.mobs) { ctx.fillStyle = S.selected.has(m) ? '#eadbc8' : '#c8161e'; ctx.fillRect(px(m.x), py(m.y), 1, 1); }
  ctx.fillStyle = '#ff4a3d'; for (const p of S.portals) ctx.fillRect(px(p.x) - 1, py(p.y) - 1, 2, 2);
  const H = S.hero;
  if (!H.dead) { ctx.fillStyle = Math.floor(S.t * 4) % 2 ? '#ffffff' : '#ffb347'; ctx.fillRect(px(H.x) - 1, py(H.y) - 1, 3, 3); }
  ctx.strokeStyle = 'rgba(234,219,200,0.7)';
  ctx.strokeRect(r.x + G.cam.x / T + 0.5, r.y + G.cam.y / T + 0.5, vw() / T, vh() / T);
}
