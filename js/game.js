import { PAL, SPRITES, spriteSize } from './sprites.js';
import { initAudio, sfx, toggleMute } from './audio.js';

// =====================================================================
//  Réglages (tout l'équilibrage est ici)
// =====================================================================
const W = 320, H = 180, T = 10, GW = 32, GH = 18;
const CAGE = { x0: 13, y0: 6, x1: 18, y1: 11 }; // en tuiles, murs compris
const HERO_SPAWN = { x: 160, y: 90 };

const WIN_KILLS = 5;     // le joueur gagne s'il tue le héros 5 fois
const LOSE_LEVEL = 12;   // le joueur perd si le héros atteint ce niveau
const PREP_FIRST = 25;   // secondes de préparation au début
const PREP_NEXT = 12;    // secondes de préparation après chaque mort du héros
const UNLOCK_EVERY = 75; // une nouvelle bestiole toutes les X secondes d'action

const MAX_PORTALS = 4;
const FISSURE_MAX = 3;      // charges pour ouvrir un portail
const FISSURE_REGEN = 10;   // secondes pour regagner une charge
const PORTAL = { hp: 150, life: 35, r: 6, spawnEvery: 0.35, xp: 10, minHeroDist: 45, minGap: 18 };

const TYPES = {
  walker:  { name: 'Marcheur', hp: 22,  speed: 12, dmg: 4,  atkCd: 1.0, r: 3.5, regen: 1.6,  cap: 40, start: 20, batch: 8, xp: 1, mass: 1, desc: 'Lent, pas cher, en masse.' },
  runner:  { name: 'Coureur',  hp: 9,   speed: 30, dmg: 3,  atkCd: 0.6, r: 3,   regen: 0.8,  cap: 24, start: 8,  batch: 6, xp: 1, mass: 0.7, desc: 'Rapide et fragile.' },
  bomber:  { name: 'Bombeur',  hp: 14,  speed: 15, dmg: 0,  atkCd: 1.0, r: 4,   regen: 0.25, cap: 8,  start: 3,  batch: 2, xp: 2, mass: 1.2, boom: { dmg: 28, r: 20 }, desc: 'Explose au contact. Copains compris.' },
  tank:    { name: 'Tank',     hp: 180, speed: 7,  dmg: 12, atkCd: 1.6, r: 6,   regen: 0.08, cap: 4,  start: 1,  batch: 1, xp: 8, mass: 6, desc: 'Un mur de chair qui encaisse.' },
  spitter: { name: 'Cracheur', hp: 14,  speed: 11, dmg: 5,  atkCd: 1.8, r: 3.5, regen: 0.35, cap: 12, start: 4,  batch: 3, xp: 2, mass: 1, range: 55, desc: 'Crache de l\'acide à distance.' },
};
const ORDER = ['walker', 'runner', 'bomber', 'tank', 'spitter'];

const SKILLS = {
  fireball: { name: 'Boule de feu', cd: 3.2 },
  whirl:    { name: 'Tourbillon', cd: 5 },
  chain:    { name: 'Chaîne d\'éclairs', cd: 3.5 },
  nova:     { name: 'Nova sacrée', cd: 10 },
  dash:     { name: 'Charge', cd: 6 },
};
const SKILL_LEVELS = [2, 3, 4, 6, 8, 10];
const xpNeed = (lvl) => 15 + lvl * 15;

// =====================================================================
//  Canvas & rendu de base
// =====================================================================
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W; canvas.height = H;
ctx.imageSmoothingEnabled = false;

const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return [c, x]; };

// Rasterise les sprites (normal, miroir, blanc pour le flash d'impact).
const SPR = {};
function buildSprites() {
  for (const [key, frames] of Object.entries(SPRITES)) {
    const { w, h } = spriteSize(frames);
    SPR[key] = { w, h, right: [], left: [], flash: [], dark: [] };
    for (const f of frames) {
      const [c, x] = mkCanvas(w, h);
      const [fl, fx] = mkCanvas(w, h);
      const [dk, dx] = mkCanvas(w, h);
      f.forEach((line, y) => {
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '.') continue;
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

// Mini police 3x5 pour les chiffres dans l'arène.
const FONT = {
  '0': '111101101101111', '1': '010110010010111', '2': '111001111100111', '3': '111001111001111',
  '4': '101101111001001', '5': '111100111001111', '6': '111100111101111', '7': '111001001001001',
  '8': '111101111101111', '9': '111101111001111', '+': '000010111010000', 'x': '000101010101000',
  '-': '000000111000000',
};
function drawText(str, x, y, color) {
  ctx.fillStyle = color;
  for (let c = 0; c < str.length; c++) {
    const g = FONT[str[c]];
    if (!g) continue;
    for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(x + c * 4 + (i % 3), y + ((i / 3) | 0), 1, 1);
  }
}

// =====================================================================
//  Carte
// =====================================================================
const FLOOR = 0, WALL = 1, DOOR = 2;
const map = new Uint8Array(GW * GH);
let doorsClosed = true;
const doorTiles = [];

function buildMap() {
  map.fill(FLOOR);
  for (let x = 0; x < GW; x++) { map[x] = WALL; map[(GH - 1) * GW + x] = WALL; }
  for (let y = 0; y < GH; y++) { map[y * GW] = WALL; map[y * GW + GW - 1] = WALL; }
  // La cage du héros
  for (let x = CAGE.x0; x <= CAGE.x1; x++) { map[CAGE.y0 * GW + x] = WALL; map[CAGE.y1 * GW + x] = WALL; }
  for (let y = CAGE.y0; y <= CAGE.y1; y++) { map[y * GW + CAGE.x0] = WALL; map[y * GW + CAGE.x1] = WALL; }
  const doors = [[15, CAGE.y0], [16, CAGE.y0], [15, CAGE.y1], [16, CAGE.y1], [CAGE.x0, 8], [CAGE.x0, 9], [CAGE.x1, 8], [CAGE.x1, 9]];
  doorTiles.length = 0;
  for (const [x, y] of doors) { map[y * GW + x] = DOOR; doorTiles.push([x, y]); }
  // Piliers et tombes (symétriques)
  const blocks = [
    [5, 4], [6, 4], [5, 5], [26, 4], [25, 4], [26, 5], [5, 13], [6, 13], [5, 12], [26, 13], [25, 13], [26, 12],
    [10, 2], [11, 2], [20, 15], [21, 15], [9, 9], [22, 8], [15, 2], [16, 15],
  ];
  for (const [x, y] of blocks) map[y * GW + x] = WALL;
}

const inCage = (tx, ty) => tx >= CAGE.x0 && tx <= CAGE.x1 && ty >= CAGE.y0 && ty <= CAGE.y1;
function solid(tx, ty) {
  if (tx < 0 || ty < 0 || tx >= GW || ty >= GH) return true;
  const v = map[ty * GW + tx];
  return v === WALL || (v === DOOR && doorsClosed);
}
function collides(x, y, r) {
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
function move(e, dx, dy) {
  // Sous-pas pour ne pas traverser les murs à grande vitesse.
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 3));
  dx /= steps; dy /= steps;
  for (let i = 0; i < steps; i++) {
    e.x += dx; if (collides(e.x, e.y, e.r)) e.x -= dx;
    e.y += dy; if (collides(e.x, e.y, e.r)) e.y -= dy;
  }
}

// Champs de flux (BFS sur la grille) pour que la horde contourne les murs.
const INF = 30000;
const heroField = new Int16Array(GW * GH);
const heroGoalField = new Int16Array(GW * GH);
const bfsQ = new Int32Array(GW * GH);
function bfs(field, sources) {
  field.fill(INF);
  let h = 0, t = 0;
  for (const [sx, sy] of sources) { const i = sy * GW + sx; if (field[i] !== 0) { field[i] = 0; bfsQ[t++] = i; } }
  while (h < t) {
    const i = bfsQ[h++];
    const x = i % GW, y = (i / GW) | 0, d = field[i] + 1;
    const nb = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]];
    for (const [nx, ny] of nb) {
      if (solid(nx, ny)) continue;
      const j = ny * GW + nx;
      if (field[j] > d) { field[j] = d; bfsQ[t++] = j; }
    }
  }
}
function flowStep(field, x, y) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  let best = field[ty * GW + tx] ?? INF, bx = tx, by = ty;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = tx + dx, ny = ty + dy;
    if (solid(nx, ny)) continue;
    if (dx && dy && (solid(tx + dx, ty) || solid(tx, ty + dy))) continue;
    const v = field[ny * GW + nx];
    if (v < best) { best = v; bx = nx; by = ny; }
  }
  if (bx === tx && by === ty) return null;
  return { x: bx * T + T / 2, y: by * T + T / 2 };
}
function lineOfSight(x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 4);
  for (let i = 1; i < n; i++) {
    if (solid(Math.floor((x0 + (x1 - x0) * i / n) / T), Math.floor((y0 + (y1 - y0) * i / n) / T))) return false;
  }
  return true;
}
function updateHeroField() {
  if (doorsClosed || S.hero.dead) bfs(heroField, doorTiles); // la horde s'agglutine aux portes
  else bfs(heroField, [[Math.floor(S.hero.x / T), Math.floor(S.hero.y / T)]]);
}

// =====================================================================
//  Calques pré-rendus : sol, décalques de sang, vignette
// =====================================================================
const [groundC, gctx] = mkCanvas(W, H);
const [decalC, dctx] = mkCanvas(W, H);
const [vignC, vctx] = mkCanvas(W, H);
let rng = 1;
const rand = () => { rng = (rng * 16807) % 2147483647; return (rng - 1) / 2147483646; };

function renderGround() {
  rng = 1337;
  gctx.fillStyle = '#0c0405'; gctx.fillRect(0, 0, W, H);
  for (let ty = 0; ty < GH; ty++) for (let tx = 0; tx < GW; tx++) {
    const px = tx * T, py = ty * T;
    if (map[ty * GW + tx] === WALL) continue;
    // dalles irrégulières
    gctx.fillStyle = (tx + ty) % 2 ? '#110607' : '#0e0506';
    gctx.fillRect(px, py, T, T);
    gctx.fillStyle = '#070203';
    gctx.fillRect(px, py + T - 1, T, 1); gctx.fillRect(px + T - 1, py, 1, T);
    for (let i = 0; i < 4; i++) {
      gctx.fillStyle = rand() < 0.5 ? '#1a0709' : '#060203';
      gctx.fillRect(px + ((rand() * T) | 0), py + ((rand() * T) | 0), 1, 1);
    }
    if (rand() < 0.08) { // fissures
      gctx.fillStyle = '#050102';
      let cx = px + 2 + rand() * 6, cy = py + 2 + rand() * 6;
      for (let i = 0; i < 5; i++) { gctx.fillRect(cx | 0, cy | 0, 1, 1); cx += rand() * 2 - 0.5; cy += rand() * 2 - 1; }
    }
    if (rand() < 0.04) { // vieilles taches de sang
      gctx.fillStyle = '#2a070a';
      for (let i = 0; i < 6; i++) gctx.fillRect(px + 2 + rand() * 6, py + 2 + rand() * 6, 1 + (rand() * 2 | 0), 1);
    }
  }
  // murs
  for (let ty = 0; ty < GH; ty++) for (let tx = 0; tx < GW; tx++) {
    if (map[ty * GW + tx] !== WALL) continue;
    const px = tx * T, py = ty * T;
    const cage = inCage(tx, ty);
    gctx.fillStyle = '#000'; gctx.fillRect(px, py, T, T);
    gctx.fillStyle = cage ? '#3a1418' : '#2a0f12'; gctx.fillRect(px, py, T, T - 2);
    gctx.fillStyle = cage ? '#6a2228' : '#4a171c'; gctx.fillRect(px, py, T, 2);
    gctx.fillStyle = '#0a0304'; gctx.fillRect(px + 4, py + 2, 1, 3); gctx.fillRect(px, py + 5, T, 1); gctx.fillRect(px + 7, py + 6, 1, 2);
    if (!solidWallBelow(tx, ty)) { gctx.fillStyle = 'rgba(0,0,0,0.5)'; gctx.fillRect(px, py + T, T, 2); }
  }
  // vignette
  const g = vctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 200);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)');
  vctx.fillStyle = g; vctx.fillRect(0, 0, W, H);
}
const solidWallBelow = (tx, ty) => ty + 1 >= GH || map[(ty + 1) * GW + tx] === WALL;

function stampBlood(x, y, n = 1, big = false) {
  for (let i = 0; i < n; i++) {
    dctx.fillStyle = Math.random() < 0.6 ? 'rgba(90,8,14,0.85)' : 'rgba(140,14,22,0.8)';
    const s = big ? 1 + (Math.random() * 2 | 0) : 1;
    dctx.fillRect((x + (Math.random() - 0.5) * (big ? 10 : 3)) | 0, (y + (Math.random() - 0.5) * (big ? 8 : 3)) | 0, s, s);
  }
}
function stampCorpse(z) {
  const s = SPR[z.type];
  dctx.globalAlpha = 0.55;
  dctx.drawImage(s.dark[0], (z.x - s.w / 2) | 0, (z.y - s.h / 2 + 2) | 0);
  dctx.globalAlpha = 1;
}

// =====================================================================
//  État du jeu
// =====================================================================
let S = null;
let nextId = 1;

function makeHero() {
  return {
    x: HERO_SPAWN.x, y: HERO_SPAWN.y, r: 4, hp: 100, maxHp: 100, level: 1, xp: 0, dmg: 6, speed: 28,
    atkCd: 0.55, atkT: 0, regen: 1, skills: {}, cds: {}, face: 1, anim: 0, flash: 0,
    mode: 'idle', target: null, retarget: 0, dash: null, pace: 0, slashT: 0, slashA: 0,
    fleeT: 0, potionT: 15, dead: false, moving: false,
  };
}

function newGame() {
  buildMap();
  doorsClosed = true;
  dctx.clearRect(0, 0, W, H);
  S = {
    t: 0, phase: 'prep', prepT: PREP_FIRST, unlockT: UNLOCK_EVERY, unlocked: 1,
    stock: {}, fissures: FISSURE_MAX, fissureT: 0, selected: 'walker',
    zombies: [], portals: [], projs: [], parts: [], fx: [], texts: [],
    kills: 0, sent: 0, slain: 0, portalsBroken: 0, shake: 0, over: null, paused: false,
    fieldT: 0, hero: makeHero(),
  };
  for (const k of ORDER) S.stock[k] = TYPES[k].start;
  updateHeroField();
  buildCards();
  refreshPrepUI();
}

// =====================================================================
//  Portails
// =====================================================================
function canPlacePortal(x, y) {
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  if (tx <= 0 || ty <= 0 || tx >= GW - 1 || ty >= GH - 1) return 'Hors de l\'arène';
  if (inCage(tx, ty)) return 'Pas dans la cage du héros';
  if (collides(x, y, PORTAL.r - 1)) return 'Il y a un mur';
  if (S.portals.length >= MAX_PORTALS) return `Maximum ${MAX_PORTALS} portails`;
  if (Math.hypot(x - S.hero.x, y - S.hero.y) < PORTAL.minHeroDist) return 'Trop près du héros';
  for (const p of S.portals) if (Math.hypot(x - p.x, y - p.y) < PORTAL.minGap) return 'Trop près d\'un autre portail';
  if (S.fissures < 1) return 'Plus de fissures (attends)';
  return null;
}

function placePortal(x, y) {
  const err = canPlacePortal(x, y);
  if (err) { toast(err, 'warn'); sfx('deny'); return null; }
  S.fissures -= 1;
  const p = { id: nextId++, x, y, r: PORTAL.r, hp: PORTAL.hp, maxHp: PORTAL.hp, life: PORTAL.life, queue: [], spawnT: 0.6, anim: 0, flash: 0 };
  S.portals.push(p);
  for (let i = 0; i < 20; i++) part(x, y, '#ff4a3d', 40, 0.6);
  sfx('portal');
  return p;
}

function loadPortal(p, type) {
  const n = Math.min(TYPES[type].batch, Math.floor(S.stock[type]));
  if (n <= 0) { toast(`Plus de ${TYPES[type].name.toLowerCase()}s en réserve`, 'warn'); sfx('deny'); return; }
  S.stock[type] -= n;
  for (let i = 0; i < n; i++) p.queue.push(type);
  S.texts.push({ x: p.x, y: p.y - 10, s: '+' + n, life: 0.8, c: '#ff4a3d' });
  sfx('load');
}

function destroyPortal(p, byHero) {
  const i = S.portals.indexOf(p);
  if (i < 0) return;
  S.portals.splice(i, 1);
  if (byHero) {
    S.portalsBroken++;
    gainXp(PORTAL.xp);
    S.texts.push({ x: p.x, y: p.y - 8, s: '+' + PORTAL.xp, life: 1.2, c: '#eadbc8' });
    toast('Le héros a brisé un portail !', 'bad');
    sfx('break');
    shake(4);
  } else sfx('collapse');
  for (let k = 0; k < 40; k++) part(p.x, p.y, k % 3 ? '#c8161e' : '#050203', 70, 0.8);
  S.fx.push({ kind: 'ring', x: p.x, y: p.y, r: 2, max: 18, life: 0.4, t: 0.4, c: '#ff4a3d' });
}

function damagePortal(p, d) {
  p.hp -= d; p.flash = 0.1;
  if (p.hp <= 0) destroyPortal(p, true);
}

// =====================================================================
//  Bestioles
// =====================================================================
function spawnZombie(type, x, y) {
  const tp = TYPES[type];
  const z = { id: nextId++, type, x, y, r: tp.r, hp: tp.hp, maxHp: tp.hp, cd: 0.5, flash: 0, face: 1, anim: Math.random() * 2, kx: 0, ky: 0, fuse: -1, wander: Math.random() * 6.28, lunge: 0, flank: Math.random() * 6.28, ox: (Math.random() - 0.5) * 6, oy: (Math.random() - 0.5) * 6, los: false, losT: 0 };
  // petite variation de vitesse pour éviter la file indienne parfaite
  z.speed = tp.speed * (0.85 + Math.random() * 0.3);
  S.zombies.push(z);
  S.sent++;
  return z;
}

function damageZombie(z, d, kx = 0, ky = 0, fromHero = true) {
  if (z.hp <= 0) return;
  z.hp -= d; z.flash = 0.08;
  z.kx += kx / TYPES[z.type].mass; z.ky += ky / TYPES[z.type].mass;
  for (let i = 0; i < 3; i++) part(z.x, z.y, '#c8161e', 30, 0.35, true);
  sfx('hit');
  if (z.hp <= 0) killZombie(z, fromHero);
}

function killZombie(z, fromHero) {
  z.dead = true;
  S.slain++;
  if (fromHero) gainXp(TYPES[z.type].xp);
  stampCorpse(z);
  stampBlood(z.x, z.y, 8, true);
  for (let i = 0; i < 8; i++) part(z.x, z.y, i % 2 ? '#7d0f16' : '#c8161e', 50, 0.5, true);
  sfx('kill');
  if (z.type === 'bomber') explode(z.x, z.y, TYPES.bomber.boom);
}

function explode(x, y, boom) {
  sfx('boom'); shake(5);
  S.fx.push({ kind: 'boom', x, y, r: 2, max: boom.r, life: 0.35, t: 0.35 });
  for (let i = 0; i < 30; i++) part(x, y, i % 3 ? '#ff4a3d' : '#eadbc8', 90, 0.5);
  stampBlood(x, y, 25, true);
  const h = S.hero;
  if (!h.dead && !h.dash && Math.hypot(h.x - x, h.y - y) < boom.r + h.r) damageHero(boom.dmg);
  for (const z of S.zombies) {
    if (z.dead) continue;
    const d = Math.hypot(z.x - x, z.y - y);
    if (d < boom.r + z.r) damageZombie(z, boom.dmg * 0.6, (z.x - x) / (d || 1) * 80, (z.y - y) / (d || 1) * 80, false);
  }
}

// =====================================================================
//  Héros (piloté par l'IA)
// =====================================================================
function damageHero(d) {
  const h = S.hero;
  if (h.dead || S.phase !== 'action' || h.invuln > 0) return;
  h.hp -= d; h.flash = 0.1;
  stampBlood(h.x, h.y, 2);
  sfx('heroHurt');
  if (h.hp <= 0) heroDie();
}

function gainXp(n) {
  const h = S.hero;
  if (S.over) return;
  h.xp += n;
  while (h.xp >= xpNeed(h.level)) {
    h.xp -= xpNeed(h.level);
    h.level++;
    h.maxHp += 12; h.dmg += 1.2; h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.1); h.regen += 0.15;
    sfx('level');
    S.fx.push({ kind: 'ring', x: h.x, y: h.y, r: 2, max: 30, life: 0.5, t: 0.5, c: '#eadbc8' });
    let msg = `Le héros passe niveau ${h.level}`;
    if (SKILL_LEVELS.includes(h.level) || h.level > 10) msg += ' — ' + learnSkill();
    toast(msg, 'bad');
    if (h.level >= LOSE_LEVEL) { endGame(false); return; }
  }
}

function learnSkill() {
  const h = S.hero;
  const owned = Object.keys(h.skills);
  let k;
  if (!owned.length) k = 'fireball'; // le héros apprend d'abord à viser les portails
  else {
    const fresh = Object.keys(SKILLS).filter((s) => !h.skills[s]);
    k = fresh.length ? fresh[(Math.random() * fresh.length) | 0] : owned[(Math.random() * owned.length) | 0];
  }
  h.skills[k] = (h.skills[k] || 0) + 1;
  h.cds[k] = 1;
  return h.skills[k] > 1 ? `${SKILLS[k].name} ${h.skills[k]}` : `apprend ${SKILLS[k].name} !`;
}

function heroDie() {
  const h = S.hero;
  h.dead = true;
  S.kills++;
  sfx('heroDie'); shake(10);
  for (let i = 0; i < 70; i++) part(h.x, h.y, i % 4 ? '#c8161e' : '#eadbc8', 110, 1.0, true);
  stampBlood(h.x, h.y, 60, true);
  if (S.kills >= WIN_KILLS) { endGame(true); return; }
  toast(`LE HÉROS EST TOMBÉ ! (${S.kills}/${WIN_KILLS})`, 'good');
  unlockNext('sa mort');
  S.fissures = Math.min(FISSURE_MAX, S.fissures + 1);
  // il ressuscite dans sa cage, plus fort de son expérience
  S.respawnT = 1.2;
}

function respawnHero() {
  const h = S.hero;
  Object.assign(h, { x: HERO_SPAWN.x, y: HERO_SPAWN.y, hp: h.maxHp, dead: false, dash: null, mode: 'idle', fleeT: 0, potionT: 15 });
  for (const k in h.cds) h.cds[k] = 1;
  doorsClosed = true;
  // les bestioles prises dans la cage sont écrasées par la résurrection
  for (const z of S.zombies) if (inCage(Math.floor(z.x / T), Math.floor(z.y / T))) z.dead = true;
  S.phase = 'prep'; S.prepT = PREP_NEXT;
  S.fx.push({ kind: 'ring', x: h.x, y: h.y, r: 2, max: 25, life: 0.6, t: 0.6, c: '#eadbc8' });
  updateHeroField();
  refreshPrepUI();
}

function openDoors() {
  if (S.phase !== 'prep') return;
  S.phase = 'action';
  doorsClosed = false;
  sfx('door'); shake(3);
  for (const [x, y] of doorTiles) for (let i = 0; i < 6; i++) part(x * T + 5, y * T + 5, '#3d0a0f', 40, 0.5);
  updateHeroField();
  refreshPrepUI();
  // Onde de résurrection : il sort de sa cage en repoussant la horde
  const h = S.hero;
  if (S.kills > 0) {
    h.invuln = 2;
    for (const z of zombiesNear(h.x, h.y, 55)) {
      const d = Math.hypot(z.x - h.x, z.y - h.y) || 1;
      damageZombie(z, 30 + h.level * 4, (z.x - h.x) / d * 160, (z.y - h.y) / d * 160);
    }
    S.fx.push({ kind: 'ring', x: h.x, y: h.y, r: 4, max: 55, life: 0.5, t: 0.5, c: '#eadbc8' });
    sfx('boom'); shake(6);
  }
}

function zombiesNear(x, y, r) {
  const out = [];
  for (const z of S.zombies) if (!z.dead && Math.hypot(z.x - x, z.y - y) < r + z.r) out.push(z);
  return out;
}
function nearestZombie(x, y, max = Infinity, exclude = null) {
  let best = null, bd = max;
  for (const z of S.zombies) {
    if (z.dead || (exclude && exclude.has(z))) continue;
    const d = Math.hypot(z.x - x, z.y - y);
    if (d < bd) { bd = d; best = z; }
  }
  return best;
}
function nearestPortal(x, y, max = Infinity) {
  let best = null, bd = max;
  for (const p of S.portals) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
  return best;
}

function updateHero(dt) {
  const h = S.hero;
  if (h.dead) return;
  h.flash -= dt; h.slashT -= dt; h.invuln = (h.invuln || 0) - dt;
  h.hp = Math.min(h.maxHp, h.hp + h.regen * dt);

  if (S.phase === 'prep') {
    // il fait les cent pas dans sa cage
    h.pace += dt;
    const tx = HERO_SPAWN.x + Math.sin(h.pace * 0.8) * 10, ty = HERO_SPAWN.y + Math.sin(h.pace * 1.3) * 4;
    const dx = tx - h.x, dy = ty - h.y;
    h.face = dx >= 0 ? 1 : -1; h.moving = Math.abs(dx) > 0.3;
    move(h, dx * dt * 2, dy * dt * 2);
    h.anim += dt * 4;
    return;
  }

  // Potion de soin quand ça va mal
  h.potionT -= dt;
  if (h.hp < h.maxHp * 0.35 && h.potionT <= 0) {
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.3); h.potionT = 30;
    S.texts.push({ x: h.x, y: h.y - 10, s: '+' + Math.round(h.maxHp * 0.3), life: 1, c: '#eadbc8' });
    sfx('potion');
  }

  // Charge en cours
  if (h.dash) {
    const d = h.dash;
    d.t -= dt;
    move(h, d.vx * dt, d.vy * dt);
    for (const z of zombiesNear(h.x, h.y, 9)) if (!d.hit.has(z)) { d.hit.add(z); damageZombie(z, h.dmg * 2 * skillMult('dash'), -d.vy * 0.4, d.vx * 0.4); }
    for (const p of S.portals) if (Math.hypot(p.x - h.x, p.y - h.y) < p.r + 6 && !d.hit.has(p)) { d.hit.add(p); damagePortal(p, h.dmg * 2 * skillMult('dash')); }
    part(h.x, h.y, '#eadbc8', 10, 0.25);
    if (d.t <= 0) h.dash = null;
    return;
  }

  // Choix de la cible
  h.retarget -= dt; h.fleeT -= dt;
  const near = zombiesNear(h.x, h.y, 30);
  if (h.retarget <= 0) {
    h.retarget = 0.4;
    if (h.hp < h.maxHp * 0.3 && near.length >= 4 && h.fleeT < -2) { h.mode = 'flee'; h.fleeT = 1.5; }
    else if (h.mode !== 'flee' || h.fleeT <= 0) {
      const p = nearestPortal(h.x, h.y);
      // s'il est submergé, il nettoie d'abord autour de lui
      if (p && near.length < 8) { h.mode = 'portal'; h.target = p; }
      else { const z = nearestZombie(h.x, h.y); if (z) { h.mode = 'hunt'; h.target = z; } else { h.mode = 'idle'; h.target = null; } }
      if (h.target) bfs(heroGoalField, [[Math.floor(h.target.x / T), Math.floor(h.target.y / T)]]);
    }
  }
  if (h.target && (h.target.dead || (h.mode === 'portal' && !S.portals.includes(h.target)))) { h.target = null; h.retarget = 0; }

  // Déplacement
  let mx = 0, my = 0;
  if (h.mode === 'flee' && near.length) {
    let cx = 0, cy = 0; for (const z of near) { cx += z.x; cy += z.y; }
    cx /= near.length; cy /= near.length;
    mx = h.x - cx; my = h.y - cy;
  } else if (h.target) {
    const t = h.target;
    const d = Math.hypot(t.x - h.x, t.y - h.y);
    const reach = 10 + (t.r || 0);
    if (d > reach) {
      const step = d < 16 ? null : flowStep(heroGoalField, h.x, h.y);
      const goal = step || t;
      mx = goal.x - h.x; my = goal.y - h.y;
    }
  } else if (h.mode === 'idle') {
    mx = W / 2 - h.x; my = H / 2 - h.y;
    if (Math.hypot(mx, my) < 20) { mx = 0; my = 0; }
  }
  const ml = Math.hypot(mx, my);
  h.moving = ml > 0.1;
  if (h.moving) {
    const slow = near.length > 5 ? 0.7 : 1; // la horde le ralentit
    move(h, mx / ml * h.speed * slow * dt, my / ml * h.speed * slow * dt);
    h.face = mx >= 0 ? 1 : -1;
    h.anim += dt * 8;
  }

  // Attaque de base : grand coup d'épée en arc
  h.atkT -= dt;
  if (h.atkT <= 0) {
    const z = nearestZombie(h.x, h.y, 14);
    const p = nearestPortal(h.x, h.y, 13 + PORTAL.r);
    const tgt = p && (!z || h.mode === 'portal') ? p : z;
    if (tgt) {
      h.atkT = h.atkCd;
      const a = Math.atan2(tgt.y - h.y, tgt.x - h.x);
      h.slashA = a; h.slashT = 0.15; h.face = Math.cos(a) >= 0 ? 1 : -1;
      sfx('slash');
      for (const o of zombiesNear(h.x, h.y, 14)) {
        let da = Math.atan2(o.y - h.y, o.x - h.x) - a;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) < 1.2) damageZombie(o, h.dmg, Math.cos(a) * 40, Math.sin(a) * 40);
      }
      if (p) damagePortal(p, h.dmg);
    }
  }

  // Compétences
  for (const k of Object.keys(h.skills)) {
    h.cds[k] -= dt;
    if (h.cds[k] > 0) continue;
    if (castSkill(k)) h.cds[k] = SKILLS[k].cd * Math.pow(0.9, h.skills[k] - 1);
  }
}

const skillMult = (k) => 1 + 0.4 * ((S.hero.skills[k] || 1) - 1);

function castSkill(k) {
  const h = S.hero;
  const m = skillMult(k);
  switch (k) {
    case 'fireball': {
      const tgt = nearestPortal(h.x, h.y, 120) || nearestZombie(h.x, h.y, 80);
      if (!tgt) return false;
      const a = Math.atan2(tgt.y - h.y, tgt.x - h.x);
      S.projs.push({ kind: 'fire', x: h.x, y: h.y, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, dmg: h.dmg * 2.5 * m, r: 14, life: 1.5 });
      sfx('fire');
      return true;
    }
    case 'whirl': {
      const rad = 22 + 2 * h.skills[k];
      const zs = zombiesNear(h.x, h.y, rad);
      if (zs.length < 3) return false;
      for (const z of zs) { const d = Math.hypot(z.x - h.x, z.y - h.y) || 1; damageZombie(z, h.dmg * 2 * m, (z.x - h.x) / d * 70, (z.y - h.y) / d * 70); }
      S.fx.push({ kind: 'whirl', x: h.x, y: h.y, r: rad, life: 0.3, t: 0.3 });
      sfx('whirl');
      return true;
    }
    case 'chain': {
      let cur = nearestZombie(h.x, h.y, 70);
      if (!cur) return false;
      const hit = new Set();
      let px = h.x, py = h.y;
      for (let i = 0; i < 3 + h.skills[k] && cur; i++) {
        hit.add(cur);
        S.fx.push({ kind: 'bolt', x: px, y: py, x2: cur.x, y2: cur.y, life: 0.18, t: 0.18 });
        px = cur.x; py = cur.y;
        damageZombie(cur, h.dmg * 1.8 * m);
        cur = nearestZombie(px, py, 35, hit);
      }
      sfx('zap');
      return true;
    }
    case 'nova': {
      const zs = zombiesNear(h.x, h.y, 45);
      if (zs.length < 6 && h.hp > h.maxHp * 0.5) return false;
      if (!zs.length) return false;
      for (const z of zs) { const d = Math.hypot(z.x - h.x, z.y - h.y) || 1; damageZombie(z, h.dmg * 3 * m, (z.x - h.x) / d * 130, (z.y - h.y) / d * 130); }
      for (const p of S.portals) if (Math.hypot(p.x - h.x, p.y - h.y) < 45) damagePortal(p, h.dmg * 2 * m);
      S.fx.push({ kind: 'ring', x: h.x, y: h.y, r: 4, max: 45, life: 0.45, t: 0.45, c: '#eadbc8' });
      sfx('boom'); shake(4);
      return true;
    }
    case 'dash': {
      if (h.mode !== 'portal' || !h.target) return false;
      const d = Math.hypot(h.target.x - h.x, h.target.y - h.y);
      if (d < 25 || d > 90) return false;
      const a = Math.atan2(h.target.y - h.y, h.target.x - h.x);
      h.dash = { vx: Math.cos(a) * 220, vy: Math.sin(a) * 220, t: Math.min(0.3, d / 220), hit: new Set() };
      h.face = Math.cos(a) >= 0 ? 1 : -1;
      sfx('whirl');
      return true;
    }
  }
  return false;
}

// =====================================================================
//  Boucle de mise à jour
// =====================================================================
function update(dt) {
  if (!S || S.over || S.paused) return;
  S.t += dt;

  // Ressources : les jauges de bestioles se remplissent avec le temps
  for (let i = 0; i < S.unlocked; i++) {
    const k = ORDER[i], tp = TYPES[k];
    S.stock[k] = Math.min(tp.cap, S.stock[k] + tp.regen * dt);
  }
  if (S.fissures < FISSURE_MAX) {
    S.fissureT += dt;
    if (S.fissureT >= FISSURE_REGEN) { S.fissureT = 0; S.fissures++; }
  } else S.fissureT = 0;

  if (S.hero.dead && S.respawnT > 0) {
    S.respawnT -= dt;
    if (S.respawnT <= 0) respawnHero();
  }
  if (S.phase === 'prep') {
    S.prepT -= dt;
    if (S.prepT <= 0) openDoors();
  } else {
    S.unlockT -= dt;
    if (S.unlockT <= 0) { S.unlockT = UNLOCK_EVERY; unlockNext('le temps'); }
  }

  // Champ de flux recalculé régulièrement
  S.fieldT -= dt;
  if (S.fieldT <= 0) { S.fieldT = 0.2; updateHeroField(); }

  // Portails : en préparation ils se chargent, en action ils crachent puis s'effondrent
  for (const p of [...S.portals]) {
    p.anim += dt; p.flash -= dt;
    if (S.phase !== 'action') continue;
    p.life -= dt;
    p.spawnT -= dt;
    if (p.queue.length && p.spawnT <= 0) {
      p.spawnT = PORTAL.spawnEvery;
      const type = p.queue.shift();
      const a = Math.random() * 6.28;
      let x = p.x + Math.cos(a) * 3, y = p.y + Math.sin(a) * 3;
      if (collides(x, y, TYPES[type].r)) { x = p.x; y = p.y; }
      spawnZombie(type, x, y);
      for (let i = 0; i < 5; i++) part(x, y, '#ff4a3d', 30, 0.3);
    }
    if (p.life <= 0) destroyPortal(p, false);
  }

  updateHero(dt);
  updateZombies(dt);
  updateProjectiles(dt);

  // Particules & effets
  for (const q of S.parts) {
    q.life -= dt;
    q.x += q.vx * dt; q.y += q.vy * dt;
    q.vx *= Math.exp(-5 * dt); q.vy *= Math.exp(-5 * dt);
    if (q.life <= 0 && q.blood) stampBlood(q.x, q.y, 1);
  }
  S.parts = S.parts.filter((q) => q.life > 0);
  for (const f of S.fx) f.t -= dt;
  S.fx = S.fx.filter((f) => f.t > 0);
  for (const t of S.texts) { t.life -= dt; t.y -= 12 * dt; }
  S.texts = S.texts.filter((t) => t.life > 0);
  S.shake = Math.max(0, S.shake - dt * 25);
}

// Grille spatiale pour la séparation entre bestioles
const buckets = Array.from({ length: GW * GH }, () => []);
function updateZombies(dt) {
  const h = S.hero;
  for (const b of buckets) b.length = 0;
  for (const z of S.zombies) {
    if (z.dead) continue;
    const tp = TYPES[z.type];
    z.cd -= dt; z.flash -= dt; z.lunge -= dt;
    let tx = null, ty = null;
    const dx = h.x - z.x, dy = h.y - z.y, d = Math.hypot(dx, dy);
    const chase = !h.dead && S.phase === 'action';
    z.losT -= dt;
    if (chase && d < 90 && z.losT <= 0) { z.losT = 0.2 + Math.random() * 0.15; z.los = lineOfSight(z.x, z.y, h.x, h.y); }
    if (chase && (d < 14 || (d < 90 && z.los))) {
      // en vue : il fonce, en visant son propre angle d'attaque pour encercler
      const k = Math.min(1, d / 30) * 10;
      tx = h.x + Math.cos(z.flank) * k; ty = h.y + Math.sin(z.flank) * k;
    } else {
      const st = flowStep(heroField, z.x, z.y);
      if (st) { tx = st.x + z.ox; ty = st.y + z.oy; }
      else if (chase) { tx = h.x; ty = h.y; }
    }
    // comportements spéciaux
    if (chase && z.type === 'spitter' && d < tp.range) {
      tx = null;
      if (z.cd <= 0) {
        z.cd = tp.atkCd;
        S.projs.push({ kind: 'spit', x: z.x, y: z.y - 2, vx: dx / d * 70, vy: dy / d * 70, dmg: tp.dmg, r: 2, life: 1.2 });
        sfx('spit');
      }
    }
    if (chase && z.type === 'bomber') {
      if (z.fuse < 0 && d < h.r + z.r + 5) z.fuse = 0.35;
      if (z.fuse >= 0) { z.fuse -= dt; tx = h.x; ty = h.y; if (z.fuse <= 0) { z.dead = true; killZombie(z, false); continue; } }
    }
    if (chase && tp.dmg > 0 && z.type !== 'spitter' && d < h.r + z.r + 1.5 && z.cd <= 0) {
      z.cd = tp.atkCd; z.lunge = 0.15;
      damageHero(tp.dmg);
    }
    let vx = 0, vy = 0;
    if (tx !== null) {
      const ax = tx - z.x, ay = ty - z.y, al = Math.hypot(ax, ay) || 1;
      const sp = z.fuse >= 0 ? z.speed * 1.8 : z.speed;
      vx = ax / al * sp; vy = ay / al * sp;
    } else if (!chase) {
      z.wander += (Math.random() - 0.5) * dt * 4;
      vx = Math.cos(z.wander) * z.speed * 0.3; vy = Math.sin(z.wander) * z.speed * 0.3;
    }
    if (Math.abs(vx) > 0.5) z.face = vx > 0 ? 1 : -1;
    z.anim += dt * (2 + z.speed / 8);
    z.kx *= Math.exp(-8 * dt); z.ky *= Math.exp(-8 * dt);
    move(z, (vx + z.kx) * dt, (vy + z.ky) * dt);
    const bi = Math.min(GH - 1, Math.max(0, Math.floor(z.y / T))) * GW + Math.min(GW - 1, Math.max(0, Math.floor(z.x / T)));
    buckets[bi].push(z);
  }
  // séparation : la horde se bouscule et forme une masse
  for (const a of S.zombies) {
    if (a.dead) continue;
    const cx = Math.floor(a.x / T), cy = Math.floor(a.y / T);
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const nx = cx + ox, ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      for (const b of buckets[ny * GW + nx]) {
        if (b.id <= a.id || b.dead) continue;
        const ddx = b.x - a.x, ddy = b.y - a.y, dd = Math.hypot(ddx, ddy) || 0.01;
        const ov = a.r + b.r - dd;
        if (ov <= 0) continue;
        const ma = TYPES[a.type].mass, mb = TYPES[b.type].mass;
        const ux = ddx / dd, uy = ddy / dd;
        move(a, -ux * ov * mb / (ma + mb) * 0.6, -uy * ov * mb / (ma + mb) * 0.6);
        move(b, ux * ov * ma / (ma + mb) * 0.6, uy * ov * ma / (ma + mb) * 0.6);
      }
    }
  }
  // le héros fend la foule, mais un tank le bloque
  if (!h.dead && !h.dash) {
    for (const z of zombiesNear(h.x, h.y, h.r + 2)) {
      const ddx = z.x - h.x, ddy = z.y - h.y, dd = Math.hypot(ddx, ddy) || 0.01;
      const ov = h.r + z.r - dd;
      if (ov <= 0) continue;
      const mz = TYPES[z.type].mass, mh = 3;
      move(z, ddx / dd * ov * mh / (mh + mz), ddy / dd * ov * mh / (mh + mz));
      move(h, -ddx / dd * ov * mz / (mh + mz), -ddy / dd * ov * mz / (mh + mz));
    }
  }
  S.zombies = S.zombies.filter((z) => !z.dead);
}

function updateProjectiles(dt) {
  const h = S.hero;
  for (const p of S.projs) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    const wall = collides(p.x, p.y, 1);
    if (p.kind === 'fire') {
      part(p.x, p.y, Math.random() < 0.5 ? '#ff4a3d' : '#eadbc8', 10, 0.2);
      let hit = wall || p.life <= 0;
      if (!hit) for (const z of S.zombies) if (!z.dead && Math.hypot(z.x - p.x, z.y - p.y) < z.r + 3) { hit = true; break; }
      if (!hit) for (const q of S.portals) if (Math.hypot(q.x - p.x, q.y - p.y) < q.r + 3) { hit = true; break; }
      if (hit) {
        p.life = 0;
        S.fx.push({ kind: 'boom', x: p.x, y: p.y, r: 2, max: p.r, life: 0.25, t: 0.25 });
        for (const z of zombiesNear(p.x, p.y, p.r)) { const d = Math.hypot(z.x - p.x, z.y - p.y) || 1; damageZombie(z, p.dmg, (z.x - p.x) / d * 60, (z.y - p.y) / d * 60); }
        for (const q of [...S.portals]) if (Math.hypot(q.x - p.x, q.y - p.y) < p.r + q.r) damagePortal(q, p.dmg);
        sfx('boom'); shake(2);
      }
    } else if (p.kind === 'spit') {
      if (!h.dead && Math.hypot(h.x - p.x, h.y - p.y) < h.r + p.r) { damageHero(p.dmg); p.life = 0; stampBlood(p.x, p.y, 4); }
      else if (wall) { p.life = 0; stampBlood(p.x, p.y, 3); }
    }
  }
  S.projs = S.projs.filter((p) => p.life > 0);
}

function part(x, y, c, spd, life, blood = false) {
  if (S.parts.length > 900) return;
  const a = Math.random() * 6.28, v = spd * (0.3 + Math.random() * 0.7);
  S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, life: life * (0.5 + Math.random() * 0.5), blood });
}
function shake(n) { S.shake = Math.max(S.shake, n); }

function unlockNext(reason) {
  if (S.unlocked >= ORDER.length) return;
  const k = ORDER[S.unlocked++];
  S.stock[k] = TYPES[k].start;
  S.unlockT = UNLOCK_EVERY;
  sfx('unlock');
  toast(`Nouvelle bestiole (grâce à ${reason}) : ${TYPES[k].name} !`, 'good');
  buildCards();
}

function endGame(win) {
  S.over = win ? 'win' : 'lose';
  setTimeout(() => showOver(win), 1400);
}

// =====================================================================
//  Rendu
// =====================================================================
function drawSprite(key, x, y, face, anim, flash) {
  const s = SPR[key];
  const fi = Math.floor(anim) % s.right.length;
  const img = flash ? s.flash[fi] : face < 0 ? s.left[fi] : s.right[fi];
  ctx.drawImage(img, Math.round(x - s.w / 2), Math.round(y - s.h + 2));
}

function render() {
  if (!S) return;
  const sx = S.shake ? Math.round((Math.random() - 0.5) * S.shake) : 0;
  const sy = S.shake ? Math.round((Math.random() - 0.5) * S.shake) : 0;
  ctx.setTransform(1, 0, 0, 1, sx, sy);
  ctx.drawImage(groundC, 0, 0);
  ctx.drawImage(decalC, 0, 0);

  // portes de la cage
  for (const [tx, ty] of doorTiles) {
    const px = tx * T, py = ty * T;
    if (doorsClosed) {
      ctx.fillStyle = '#050203'; ctx.fillRect(px, py, T, T);
      ctx.fillStyle = S.phase === 'prep' ? '#c8161e' : '#7d0f16';
      for (let i = 1; i < T; i += 3) ctx.fillRect(px + i, py + 1, 1, T - 2);
      ctx.fillRect(px, py + 2, T, 1); ctx.fillRect(px, py + T - 3, T, 1);
    } else {
      ctx.fillStyle = '#16080a'; ctx.fillRect(px, py, T, T);
      ctx.fillStyle = '#2b1013'; ctx.fillRect(px, py, T, 1); ctx.fillRect(px, py + T - 1, T, 1);
    }
  }

  // portails
  for (const p of S.portals) drawPortal(p);

  // aperçu de placement
  if (pointer.inside && pointer.type === 'mouse') {
    const onPortal = portalAt(pointer.x, pointer.y);
    if (!onPortal) {
      const ok = !canPlacePortal(pointer.x, pointer.y);
      ctx.strokeStyle = ok ? 'rgba(255,74,61,0.8)' : 'rgba(120,120,120,0.5)';
      ctx.beginPath(); ctx.ellipse(Math.round(pointer.x) + 0.5, Math.round(pointer.y) + 0.5, PORTAL.r, PORTAL.r * 0.7, 0, 0, 6.29); ctx.stroke();
    }
  }

  // entités triées par profondeur
  const ents = S.zombies.slice();
  if (!S.hero.dead) ents.push(S.hero);
  ents.sort((a, b) => a.y - b.y);
  for (const e of ents) {
    if (e === S.hero) drawHero(e);
    else {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(Math.round(e.x - e.r), Math.round(e.y + 1), Math.round(e.r * 2), 2);
      const lx = e.lunge > 0 ? e.face * 1 : 0;
      drawSprite(e.type, e.x + lx, e.y, e.face, e.anim, e.flash > 0 || (e.fuse >= 0 && Math.floor(S.t * 20) % 2));
      if (e.type === 'tank' && e.hp < e.maxHp) bar(e.x - 6, e.y - SPR.tank.h, 12, e.hp / e.maxHp, '#c8161e');
    }
  }

  // projectiles
  for (const p of S.projs) {
    if (p.kind === 'fire') {
      ctx.fillStyle = '#eadbc8'; ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3);
      ctx.fillStyle = '#ff4a3d'; ctx.fillRect(Math.round(p.x) - 2, Math.round(p.y), 1, 1); ctx.fillRect(Math.round(p.x) + 2, Math.round(p.y), 1, 1);
    } else {
      ctx.fillStyle = '#ff4a3d'; ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) - 1, 2, 2);
    }
  }

  // particules
  for (const q of S.parts) { ctx.fillStyle = q.c; ctx.fillRect(Math.round(q.x), Math.round(q.y), 1, 1); }

  // effets
  for (const f of S.fx) {
    const k = 1 - f.t / f.life;
    if (f.kind === 'ring' || f.kind === 'boom') {
      const r = f.r + (f.max - f.r) * k;
      ctx.strokeStyle = f.kind === 'boom' ? (k < 0.5 ? '#eadbc8' : '#ff4a3d') : f.c;
      ctx.globalAlpha = 1 - k;
      ctx.lineWidth = f.kind === 'boom' ? 3 : 1;
      ctx.beginPath(); ctx.arc(Math.round(f.x), Math.round(f.y), r, 0, 6.29); ctx.stroke();
      if (f.kind === 'boom' && k < 0.3) { ctx.fillStyle = '#ff4a3d'; ctx.beginPath(); ctx.arc(f.x, f.y, r * 0.7, 0, 6.29); ctx.fill(); }
      ctx.globalAlpha = 1; ctx.lineWidth = 1;
    } else if (f.kind === 'whirl') {
      ctx.strokeStyle = '#eadbc8'; ctx.globalAlpha = f.t / f.life;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.6 + i * 0.2), k * 12 + i * 2, k * 12 + i * 2 + 2.5); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (f.kind === 'bolt') {
      ctx.strokeStyle = Math.random() < 0.5 ? '#eadbc8' : '#ff4a3d';
      ctx.beginPath(); ctx.moveTo(f.x, f.y);
      for (let i = 1; i < 4; i++) {
        const t = i / 4;
        ctx.lineTo(f.x + (f.x2 - f.x) * t + (Math.random() - 0.5) * 6, f.y + (f.y2 - f.y) * t + (Math.random() - 0.5) * 6);
      }
      ctx.lineTo(f.x2, f.y2); ctx.stroke();
    }
  }

  // nombres flottants
  for (const t of S.texts) drawText(t.s, Math.round(t.x - t.s.length * 2), Math.round(t.y), t.c);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(vignC, 0, 0);
  if (S.hero.flash > 0) { ctx.fillStyle = 'rgba(200,22,30,0.08)'; ctx.fillRect(0, 0, W, H); }
}

function drawHero(h) {
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(Math.round(h.x - 4), Math.round(h.y + 1), 8, 2);
  // halo de lumière autour du héros
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(80,30,20,0.12)';
  ctx.beginPath(); ctx.arc(h.x, h.y - 3, 16, 0, 6.29); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  if (h.invuln > 0 && Math.floor(S.t * 15) % 2) return;
  drawSprite('hero', h.x, h.y, h.face, h.moving ? h.anim : 0, h.flash > 0);
  if (h.slashT > 0) {
    ctx.strokeStyle = '#eadbc8';
    ctx.beginPath(); ctx.arc(h.x, h.y - 3, 12, h.slashA - 1.1, h.slashA + 1.1); ctx.stroke();
    ctx.strokeStyle = '#ff4a3d';
    ctx.beginPath(); ctx.arc(h.x, h.y - 3, 10, h.slashA - 0.8, h.slashA + 0.8); ctx.stroke();
  }
  bar(h.x - 7, h.y - 15, 14, h.hp / h.maxHp, '#eadbc8');
}

function drawPortal(p) {
  const x = Math.round(p.x), y = Math.round(p.y);
  const lifeK = Math.max(0, p.life / PORTAL.life);
  const dying = S.phase === 'action' && p.life < 6;
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(200,22,30,${0.12 + 0.06 * Math.sin(p.anim * 4)})`;
  ctx.beginPath(); ctx.arc(x, y, 14, 0, 6.29); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(x, y, p.r + 1, (p.r + 1) * 0.7, 0, 0, 6.29); ctx.fill();
  // spirale
  for (let i = 0; i < 14; i++) {
    const a = p.anim * 3 + i * 0.9;
    const rr = (i / 14) * p.r;
    ctx.fillStyle = p.flash > 0 ? '#ffffff' : i % 3 ? '#c8161e' : '#ff4a3d';
    ctx.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr * 0.7), 1, 1);
  }
  ctx.strokeStyle = dying && Math.floor(p.anim * 8) % 2 ? '#eadbc8' : '#7d0f16';
  ctx.beginPath(); ctx.ellipse(x + 0.5, y + 0.5, p.r + 1, (p.r + 1) * 0.7, 0, 0, 6.29); ctx.stroke();
  // durée de vie (arc) et PV
  ctx.strokeStyle = '#ff4a3d';
  ctx.beginPath(); ctx.arc(x + 0.5, y + 0.5, p.r + 4, -Math.PI / 2, -Math.PI / 2 + lifeK * Math.PI * 2); ctx.stroke();
  if (p.hp < p.maxHp) bar(x - 6, y + 9, 12, p.hp / p.maxHp, '#eadbc8');
  // contenu
  if (p.queue.length) drawText(String(p.queue.length), x - String(p.queue.length).length * 2 + 1, y - 14, '#eadbc8');
  else drawText('0', x - 1, y - 14, '#7d0f16');
}

function bar(x, y, w, k, c) {
  x = Math.round(x); y = Math.round(y);
  ctx.fillStyle = '#000'; ctx.fillRect(x - 1, y - 1, w + 2, 3);
  ctx.fillStyle = '#3d0a0f'; ctx.fillRect(x, y, w, 1);
  ctx.fillStyle = c; ctx.fillRect(x, y, Math.max(0, Math.round(w * k)), 1);
}

// =====================================================================
//  Entrées
// =====================================================================
const pointer = { x: 0, y: 0, inside: false, type: 'mouse' };
function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
function portalAt(x, y) {
  let best = null, bd = 11;
  for (const p of S.portals) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
  return best;
}
canvas.addEventListener('pointermove', (e) => { Object.assign(pointer, toLogical(e), { inside: true, type: e.pointerType }); });
canvas.addEventListener('pointerleave', () => { pointer.inside = false; });
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  initAudio();
  if (!S || S.over || S.paused) return;
  const { x, y } = toLogical(e);
  Object.assign(pointer, { x, y, type: e.pointerType });
  const p = portalAt(x, y);
  if (p) loadPortal(p, S.selected);
  else {
    const np = placePortal(x, y);
    if (np) loadPortal(np, S.selected);
  }
});
window.addEventListener('keydown', (e) => {
  if (!S || S.over) return;
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= S.unlocked) selectType(ORDER[n - 1]);
  if (e.key === ' ') { e.preventDefault(); openDoors(); }
  if (e.key === 'p' || e.key === 'Escape') togglePause();
});

// =====================================================================
//  Interface (DOM)
// =====================================================================
const $ = (id) => document.getElementById(id);
const cardsEl = $('cards');
const iconCache = {};
function iconURL(key) {
  if (iconCache[key]) return iconCache[key];
  const s = SPR[key];
  const sc = 4;
  const [c, x] = mkCanvas(s.w * sc, s.h * sc);
  x.drawImage(s.right[0], 0, 0, s.w * sc, s.h * sc);
  return (iconCache[key] = c.toDataURL());
}

function buildCards() {
  cardsEl.innerHTML = '';
  ORDER.forEach((k, i) => {
    const b = document.createElement('button');
    b.className = 'card';
    b.dataset.type = k;
    if (i < S.unlocked) {
      const tp = TYPES[k];
      b.innerHTML = `<img src="${iconURL(k)}" alt=""><span class="nm">${tp.name}</span><span class="cnt"></span><span class="gauge"><i></i></span><span class="key">${i + 1}</span>`;
      b.title = `${tp.name} — ${tp.desc} (par ${tp.batch})`;
      b.addEventListener('click', () => { initAudio(); selectType(k); });
    } else {
      b.classList.add('locked');
      b.innerHTML = '<span class="q">?</span><span class="nm">verrouillé</span>';
      b.disabled = true;
    }
    cardsEl.appendChild(b);
  });
  refreshHUD();
}

function selectType(k) {
  if (ORDER.indexOf(k) >= S.unlocked) return;
  S.selected = k;
  refreshHUD();
}

function refreshHUD() {
  if (!S) return;
  const h = S.hero;
  $('hero-lvl').textContent = `HÉROS NIV ${h.level}`;
  $('hero-hp').style.width = `${Math.max(0, h.hp / h.maxHp) * 100}%`;
  $('hero-xp').style.width = `${(h.xp / xpNeed(h.level)) * 100}%`;
  $('hero-skills').textContent = Object.entries(h.skills).map(([k, l]) => SKILLS[k].name + (l > 1 ? ' ' + l : '')).join(' · ') || 'aucun pouvoir';
  $('kills').textContent = `☠ ${S.kills}/${WIN_KILLS}`;
  $('goal').textContent = `niv ${LOSE_LEVEL} = défaite`;
  let f = '';
  for (let i = 0; i < FISSURE_MAX; i++) f += i < S.fissures ? '◆' : '◇';
  $('fissures').textContent = f;
  $('fissures').title = 'Fissures : charges pour ouvrir un portail';
  $('portal-count').textContent = `${S.portals.length}/${MAX_PORTALS}`;
  const next = S.unlocked < ORDER.length ? `nouvelle bestiole ${Math.ceil(S.unlockT)}s` : 'horde complète';
  $('clock').textContent = next;
  for (const b of cardsEl.children) {
    const k = b.dataset.type;
    b.classList.toggle('sel', k === S.selected);
    if (b.classList.contains('locked')) continue;
    const tp = TYPES[k];
    b.querySelector('.cnt').textContent = `${Math.floor(S.stock[k])}/${tp.cap}`;
    b.querySelector('.gauge i').style.width = `${(S.stock[k] / tp.cap) * 100}%`;
    b.classList.toggle('empty', S.stock[k] < 1);
  }
  if (S.phase === 'prep') $('prep-text').textContent = `${S.kills ? 'LE HÉROS RESSUSCITE' : 'LE HÉROS EST ENFERMÉ'} — ${Math.ceil(S.prepT)}s`;
}

function refreshPrepUI() {
  $('prep').classList.toggle('hidden', S.phase !== 'prep');
  refreshHUD();
}

function toast(msg, kind = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  const box = $('toasts');
  box.appendChild(el);
  while (box.children.length > 4) box.firstChild.remove();
  setTimeout(() => el.remove(), 2600);
}

function togglePause(force) {
  if (!S || S.over) return;
  S.paused = force !== undefined ? force : !S.paused;
  $('screen-pause').classList.toggle('hidden', !S.paused);
}

function showOver(win) {
  const m = Math.floor(S.t / 60), s = Math.floor(S.t % 60);
  $('over-title').textContent = win ? 'LE HÉROS EST MORT POUR DE BON' : 'LE HÉROS EST DEVENU UNE LÉGENDE';
  $('over-title').className = win ? 'win' : 'lose';
  $('over-stats').innerHTML = `
    Durée : ${m}m${String(s).padStart(2, '0')}s<br>
    Morts du héros : ${S.kills}/${WIN_KILLS}<br>
    Niveau du héros : ${S.hero.level}<br>
    Bestioles envoyées : ${S.sent}<br>
    Bestioles massacrées : ${S.slain}<br>
    Portails brisés par le héros : ${S.portalsBroken}`;
  $('screen-over').classList.remove('hidden');
}

// Mise à l'échelle du canvas
function resize() {
  const stage = $('stage');
  const aw = stage.clientWidth, ah = stage.clientHeight;
  let sc = Math.min(aw / W, ah / H);
  if (sc >= 2) sc = Math.floor(sc); // échelle entière quand c'est possible : pixels nets
  canvas.style.width = `${Math.floor(W * sc)}px`;
  canvas.style.height = `${Math.floor(H * sc)}px`;
}
window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden) togglePause(true); });

$('btn-play').addEventListener('click', () => {
  initAudio();
  $('screen-title').classList.add('hidden');
  newGame();
  resize();
});
$('btn-again').addEventListener('click', () => { $('screen-over').classList.add('hidden'); newGame(); });
$('btn-release').addEventListener('click', () => { initAudio(); openDoors(); });
$('btn-pause').addEventListener('click', () => togglePause());
$('btn-resume').addEventListener('click', () => togglePause(false));
$('btn-quit').addEventListener('click', () => { togglePause(false); S = null; $('screen-title').classList.remove('hidden'); });
$('btn-mute').addEventListener('click', (e) => { e.currentTarget.textContent = toggleMute() ? 'SON : NON' : 'SON : OUI'; });

// Installation PWA
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('btn-install').classList.remove('hidden'); });
$('btn-install').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('btn-install').classList.add('hidden'); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});

// =====================================================================
//  Boucle principale (pas fixe)
// =====================================================================
const STEP = 1 / 60;
let acc = 0, lastT = performance.now(), hudT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  acc += dt;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  hudT -= dt;
  if (hudT <= 0 && S) { hudT = 0.1; refreshHUD(); }
  render();
  requestAnimationFrame(frame);
}

buildSprites();
buildMap();
renderGround();
resize();
requestAnimationFrame(frame);

// Accès de débogage / tests automatisés
window.__horde = {
  get state() { return S; },
  newGame, openDoors, placePortal, loadPortal, selectType, TYPES,
  sim(seconds) { for (let i = 0; i < seconds * 60; i++) update(STEP); },
};
