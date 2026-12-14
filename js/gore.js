// =====================================================================
//  Gore : cônes de sang et morceaux qui volent, rebondissent et roulent.
//  Les gouttes et les morceaux ont une hauteur (z) : ils décrivent un arc,
//  touchent le sol, éclaboussent, puis finissent incrustés dans le décor.
// =====================================================================
import { T } from './config.js';
import { G } from './state.js';
import { solidMob } from './map.js';

export const goreHooks = { splat: () => {}, bakeGib: () => {} };

const GRAVITY = 260;
const MAX_DROPS = 900;
const MAX_GIBS = 260;

// Profils de massacre : quantité de sang, nombre de morceaux, matières.
// Matières : f = chair, v = viscères, o = os, a = acier, b = tissu bleu, w = blouse blanche
const PROFILES = {
  rampant:    { blood: 22, gibs: 5,  mats: 'ffvva', spread: 0.5 },
  traqueur:   { blood: 16, gibs: 4,  mats: 'ffvo',  spread: 0.5 },
  kamikaze:   { blood: 50, gibs: 12, mats: 'fvvva', spread: Math.PI },
  mastodonte: { blood: 40, gibs: 14, mats: 'ffvaaao', spread: 0.6 },
  cracheur:   { blood: 20, gibs: 5,  mats: 'ffvva', spread: 0.5 },
  possede:    { blood: 22, gibs: 6,  mats: 'ffvbo', spread: 0.5 },
  boss:       { blood: 120, gibs: 36, mats: 'ffvvvaaao', spread: Math.PI },
  human:      { blood: 18, gibs: 5,  mats: 'ffvbw', spread: 0.6 },
  hero:       { blood: 70, gibs: 16, mats: 'ffvaao', spread: Math.PI },
  hit:        { blood: 4,  gibs: 0,  mats: 'f', spread: 0.35 },
};

// Petits morceaux pixel art générés une fois (4 rotations chacun).
const MAT_COLORS = {
  f: ['#7d0f16', '#a3192a', '#5a0a10'],
  v: ['#c8505e', '#e07080', '#8a2030'],
  o: ['#eadbc8', '#c9bba8'],
  a: ['#5b6577', '#98a4b8', '#3a4458'],
  b: ['#3f5f96', '#8fb0dc'],
  w: ['#e4ebf5', '#b8c2d2'],
};
export const GIB_SPRITES = {};
export function buildGibSprites(mkCanvas) {
  for (const [mat, cols] of Object.entries(MAT_COLORS)) {
    GIB_SPRITES[mat] = [];
    for (let v = 0; v < 5; v++) {
      const w = 2 + ((Math.random() * 3) | 0), h = 2 + ((Math.random() * 2) | 0);
      const px = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const edge = (x === 0 || y === 0 || x === w - 1 || y === h - 1) && Math.random() < 0.35;
        if (!edge) px.push([x, y, cols[(Math.random() * cols.length) | 0]]);
      }
      if (mat === 'v' || mat === 'f') px.push([w - 1, h - 1, '#2a0508']); // un peu d'ombre
      const rots = [];
      for (let r = 0; r < 4; r++) {
        const rw = r % 2 ? h : w, rh = r % 2 ? w : h;
        const [c, x] = mkCanvas(rw, rh);
        for (const [a, b, col] of px) {
          const [rx, ry] = r === 0 ? [a, b] : r === 1 ? [h - 1 - b, a] : r === 2 ? [w - 1 - a, h - 1 - b] : [b, w - 1 - a];
          x.fillStyle = col; x.fillRect(rx, ry, 1, 1);
        }
        rots.push(c);
      }
      GIB_SPRITES[mat].push(rots);
    }
  }
}

// angle : direction de la projection (sens du coup reçu). power : multiplicateur.
export function spawnGore(x, y, angle, kind, power = 1) {
  const S = G.S;
  const P = PROFILES[kind] || PROFILES.rampant;
  if (angle === null || angle === undefined || Number.isNaN(angle)) angle = Math.random() * Math.PI * 2;
  const nb = Math.round(P.blood * power);
  for (let i = 0; i < nb && S.drops.length < MAX_DROPS; i++) {
    const a = angle + (Math.random() - 0.5) * 2 * P.spread * (0.4 + Math.random() * 0.6);
    const v = (50 + Math.random() * 140) * (0.7 + power * 0.3);
    S.drops.push({
      x, y, z: 3 + Math.random() * 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 20 + Math.random() * 60,
      big: Math.random() < 0.3, c: Math.random() < 0.5 ? '#c8161e' : Math.random() < 0.5 ? '#7d0f16' : '#ff4a3d',
    });
  }
  // la flaque sous le corps
  goreHooks.splat(x, y, angle, 3 + P.gibs * 0.5, true);
  const ng = Math.round(P.gibs * Math.min(1.5, power));
  for (let i = 0; i < ng; i++) {
    if (S.gibs.length >= MAX_GIBS) bakeOldest();
    const mat = P.mats[(Math.random() * P.mats.length) | 0];
    const a = angle + (Math.random() - 0.5) * 2 * P.spread;
    const v = 40 + Math.random() * 90;
    S.gibs.push({
      x, y, z: 4 + Math.random() * 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 40 + Math.random() * 70,
      mat, spr: (Math.random() * 5) | 0, rot: (Math.random() * 4) | 0, spin: (Math.random() - 0.5) * 30, rotT: 0,
      rest: 0, trail: 0, bleed: mat === 'f' || mat === 'v' ? 1 : 0,
    });
  }
}

function bakeOldest() {
  const S = G.S;
  const g = S.gibs.shift();
  if (g) goreHooks.bakeGib(g);
}

export function updateGore(dt) {
  const S = G.S;
  // gouttes de sang
  for (const d of S.drops) {
    d.vz -= GRAVITY * dt;
    d.z += d.vz * dt;
    const nx = d.x + d.vx * dt, ny = d.y + d.vy * dt;
    if (solidMob(Math.floor(nx / T), Math.floor(ny / T))) { // éclabousse le mur
      goreHooks.splat(d.x, d.y, Math.atan2(d.vy, d.vx), 1, false);
      d.dead = true; continue;
    }
    d.x = nx; d.y = ny;
    if (d.z <= 0) {
      goreHooks.splat(d.x, d.y, Math.atan2(d.vy, d.vx), d.big ? 2.5 : 1.2, false);
      d.dead = true;
    }
  }
  S.drops = S.drops.filter((d) => !d.dead);

  // morceaux qui rebondissent et roulent
  for (const g of S.gibs) {
    if (g.rest > 0) { g.rest += dt; if (g.rest > 8) { goreHooks.bakeGib(g); g.dead = true; } continue; }
    g.vz -= GRAVITY * dt;
    g.z += g.vz * dt;
    if (g.z <= 0) {
      g.z = 0;
      if (g.vz < -25) { g.vz = -g.vz * 0.35; g.vx *= 0.75; g.vy *= 0.75; goreHooks.splat(g.x, g.y, Math.atan2(g.vy, g.vx), 1.5, false); }
      else g.vz = 0;
    }
    const onGround = g.z <= 0.01;
    if (onGround) { const f = Math.exp(-2.6 * dt); g.vx *= f; g.vy *= f; }
    let nx = g.x + g.vx * dt, ny = g.y + g.vy * dt;
    if (solidMob(Math.floor(nx / T), Math.floor(g.y / T))) { g.vx = -g.vx * 0.5; nx = g.x; }
    if (solidMob(Math.floor(g.x / T), Math.floor(ny / T))) { g.vy = -g.vy * 0.5; ny = g.y; }
    const moved = Math.hypot(nx - g.x, ny - g.y);
    g.x = nx; g.y = ny;
    // il roule : rotation proportionnelle à la vitesse, traînée de sang
    g.rotT += moved * 0.35;
    while (g.rotT > 1) { g.rotT -= 1; g.rot = (g.rot + (g.spin > 0 ? 1 : 3)) % 4; }
    if (onGround && g.bleed) {
      g.trail += moved;
      if (g.trail > 2.5) { g.trail = 0; goreHooks.splat(g.x, g.y, Math.atan2(g.vy, g.vx), 0.6, false); }
    }
    if (onGround && Math.hypot(g.vx, g.vy) < 3) { g.vx = g.vy = 0; g.rest = 0.001; }
  }
  S.gibs = S.gibs.filter((g) => !g.dead);
}
