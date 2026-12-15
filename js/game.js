// =====================================================================
//  Logique du jeu : le slayer, la horde, les humains, le rituel, le boss.
// =====================================================================
import {
  T, ARRIVAL_TIME, UNLOCK_EVERY, DOME, ARENA, FISSURE_MAX, FISSURE_REGEN, MAX_PORTALS,
  PORTAL, RITUAL, CONVERT_TIME, AGGRO, DISENGAGE, DEMONS, TYPES, BOSS_SKILLS, HERO, xpNeed, WEAPONS,
} from './config.js';
import { G } from './state.js';
import { LEVELS, WALL, FURN, EXIT } from './levels.js';
import {
  prepareLevel, tileAt, doorAt, solidHero, solidMob, solidShot, collides, move, lineOfSight,
  bfs, heroPathField, flowStep,
} from './map.js';
import { sfx } from './audio.js';
import { spawnGore, updateGore } from './gore.js';

// Liens vers l'interface et le rendu (branchés par main.js)
export const hooks = {
  toast: () => {}, onLevelEnd: () => {}, onCardsChange: () => {},
  stampBlood: () => {}, stampCorpse: () => {}, onLevelLoaded: () => {},
};

let nextId = 1;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// =====================================================================
//  Création d'une partie
// =====================================================================
export function startLevel(index) {
  const def = LEVELS[index];
  G.levelIndex = index;
  const L = def.build();
  prepareLevel(L);
  G.L = L;
  const S = {
    t: 0, phase: 'arrival', arrivalT: ARRIVAL_TIME,
    mobs: [], humans: [], portals: [], bullets: [], parts: [], fx: [], texts: [], pickups: [], drops: [], gibs: [],
    swarms: new Map(), selected: new Set(),
    stock: {}, unlocked: 1, unlockT: UNLOCK_EVERY, fissures: FISSURE_MAX, fissureT: 0,
    pentacle: { x: L.pentacle.x, y: L.pentacle.y, r: RITUAL.r, souls: 0, hp: RITUAL.hp, maxHp: RITUAL.hp, destroyed: false, summoned: false, flash: 0, anim: 0 },
    boss: null, exitOpen: false, arena: false, touches: 0, exhausts: 0, warns: [],
    stats: { sent: 0, slain: 0, converted: 0, portalsBroken: 0, doorsBroken: 0 },
    over: null, paused: false, shake: 0,
    heroField: new Int16Array(L.w * L.h), heroFieldT: 0,
    pathField: new Float64Array(L.w * L.h), pathT: 0, pathGoal: null,
    hero: makeHero(L.start),
  };
  G.S = S;
  for (const k of DEMONS) S.stock[k] = TYPES[k].start;
  S.ritualSwarm = newSwarm('hold', S.pentacle.x, S.pentacle.y).id;
  for (const h of L.humans) {
    S.humans.push({ id: nextId++, x: h.x, y: h.y, r: 3, kind: h.kind, homeX: h.x, homeY: h.y, tx: h.x, ty: h.y, wanderT: Math.random() * 3, state: 'idle', convT: 0, face: 1, anim: Math.random() * 2, fleeT: 0 });
  }
  for (const m of L.medkits) S.pickups.push({ x: m.x, y: m.y, kind: 'medkit', heal: 50 });
  G.ui.portalType = 'rampant';
  G.ui.stick.x = G.ui.stick.y = 0;
  G.cam.x = S.hero.x - 120; G.cam.y = S.hero.y - 108;
  updateHeroField();
  hooks.onLevelLoaded();
  hooks.onCardsChange();
}

function makeHero(start) {
  return {
    x: start.x, y: start.y, r: 4.5, hp: HERO.hp, maxHp: HERO.hp, level: 1, xp: 0, speed: HERO.speed,
    dead: false, state: 'fight', refuge: null, retreatT: 0, pat: null, face: 1, anim: 0, flash: 0, invuln: 0, cds: {}, aim: 0, muzzle: 0,
    target: null, targetT: 0, breach: null, dash: null, moving: false, checkpoint: { x: start.x, y: start.y },
  };
}

const hasWeapon = (k) => G.S.hero.level >= WEAPONS[k].level;

// =====================================================================
//  Commandes du joueur
// =====================================================================
export function canPlacePortal(x, y) {
  const S = G.S, L = G.L;
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  if (tx <= 0 || ty <= 0 || tx >= L.w - 1 || ty >= L.h - 1) return 'Hors du niveau';
  if (collides(x, y, PORTAL.r - 1, solidHero)) return 'Il y a un obstacle';
  if (S.portals.length >= MAX_PORTALS) return `Maximum ${MAX_PORTALS} portails`;
  if (!S.hero.dead && dist({ x, y }, S.hero) < PORTAL.minHeroDist) return 'Trop près du slayer';
  if (!S.arena && !S.hero.dead && dist({ x, y }, S.hero) < 160 && lineOfSight(S.hero.x, S.hero.y, x, y)) return 'Le slayer voit cet endroit';
  if (dist({ x, y }, S.pentacle) < S.pentacle.r + 12) return 'Pas sur le grand pentacle';
  for (const p of S.portals) if (dist({ x, y }, p) < PORTAL.minGap) return "Trop près d'un autre portail";
  if (S.fissures < 1) return 'Plus de fissures (attends)';
  return null;
}

export function placePortal(x, y) {
  const S = G.S;
  const err = canPlacePortal(x, y);
  if (err) { hooks.toast(err, 'warn'); sfx('deny'); return null; }
  S.fissures -= 1;
  const sw = newSwarm('attack');
  const p = { id: nextId++, x, y, r: PORTAL.r, hp: PORTAL.hp, maxHp: PORTAL.hp, life: PORTAL.life, queue: [], spawnT: 0.6, anim: 0, flash: 0, swarm: sw.id };
  sw.portal = p.id;
  S.portals.push(p);
  for (let i = 0; i < 20; i++) part(x, y, '#ff4a3d', 40, 0.6);
  sfx('portal');
  return p;
}

export function loadPortal(p, type) {
  const S = G.S;
  const n = Math.min(TYPES[type].batch, Math.floor(S.stock[type]));
  if (n <= 0) { hooks.toast(`Plus de ${TYPES[type].name.toLowerCase()}s en réserve`, 'warn'); sfx('deny'); return; }
  S.stock[type] -= n;
  for (let i = 0; i < n; i++) p.queue.push(type);
  S.texts.push({ x: p.x, y: p.y - 12, s: '+' + n, life: 0.8, c: '#ff4a3d' });
  sfx('load');
}

export function portalAt(x, y) {
  let best = null, bd = 12;
  for (const p of G.S.portals) { const d = dist(p, { x, y }); if (d < bd) { bd = d; best = p; } }
  return best;
}
export function humanAt(x, y) {
  let best = null, bd = 9;
  for (const h of G.S.humans) { if (h.state === 'converting') continue; const d = Math.hypot(h.x - x, h.y - 3 - y); if (d < bd) { bd = d; best = h; } }
  return best;
}
export function mobAt(x, y) {
  let best = null, bd = 9;
  for (const m of G.S.mobs) {
    if (m.dead) continue;
    const d = Math.hypot(m.x - x, m.y - (m.type === 'boss' ? 9 : 3) - y) - (m.type === 'boss' ? 6 : 0);
    if (d < bd) { bd = d; best = m; }
  }
  return best;
}

export function convertHuman(h) {
  if (h.state === 'converting') return;
  h.state = 'converting'; h.convT = CONVERT_TIME;
  sfx('convert');
}

function newSwarm(order, x = 0, y = 0) {
  const sw = { id: nextId++, order, tx: x, ty: y, field: null, portal: null };
  G.S.swarms.set(sw.id, sw);
  if (order === 'hold') setSwarmTarget(sw, x, y);
  return sw;
}
function setSwarmTarget(sw, x, y) {
  const L = G.L;
  sw.tx = x; sw.ty = y;
  if (!sw.field) sw.field = new Int16Array(L.w * L.h);
  bfs(sw.field, [[Math.floor(x / T), Math.floor(y / T)]], solidMob);
}

export function selectSwarmOf(m, additive = false) {
  const S = G.S;
  if (!additive) S.selected.clear();
  for (const o of S.mobs) if (!o.dead && o.swarm === m.swarm) S.selected.add(o);
  sfx('select');
}
export function selectInRect(x0, y0, x1, y1, additive = false) {
  const S = G.S;
  if (!additive) S.selected.clear();
  const ax = Math.min(x0, x1), bx = Math.max(x0, x1), ay = Math.min(y0, y1), by = Math.max(y0, y1);
  for (const m of S.mobs) if (!m.dead && m.x >= ax && m.x <= bx && m.y >= ay && m.y <= by) S.selected.add(m);
  if (S.selected.size) sfx('select');
}
export function selectAll() {
  const S = G.S;
  S.selected.clear();
  for (const m of S.mobs) if (!m.dead && m.type !== 'boss') S.selected.add(m);
  if (S.selected.size) sfx('select');
}
export function deselect() { G.S.selected.clear(); }

// Une sélection répartie sur plusieurs essaims devient un seul essaim.
function swarmForSelection() {
  const S = G.S;
  const sel = [...S.selected].filter((m) => !m.dead);
  if (!sel.length) return null;
  const ids = new Set(sel.map((m) => m.swarm));
  if (ids.size === 1) {
    const id = [...ids][0];
    const total = S.mobs.filter((m) => !m.dead && m.swarm === id).length;
    const sw = S.swarms.get(id);
    if (sw && total === sel.length && !sw.portal) return sw;
  }
  const sw = newSwarm('attack');
  for (const m of sel) { m.swarm = sw.id; m.engaged = false; }
  return sw;
}

export function orderMove(x, y) {
  if (collides(x, y, 2, solidMob)) { sfx('deny'); return; }
  const sw = swarmForSelection();
  if (!sw) return;
  sw.order = 'hold';
  setSwarmTarget(sw, x, y);
  for (const m of G.S.mobs) if (m.swarm === sw.id) m.engaged = false;
  G.S.fx.push({ kind: 'flag', x, y, life: 0.6, t: 0.6 });
  sfx('order');
}
export function orderAttack() {
  const sw = swarmForSelection();
  if (!sw) return;
  sw.order = 'attack';
  sfx('order');
}
export function orderHold() {
  const sel = [...G.S.selected].filter((m) => !m.dead);
  if (!sel.length) return;
  let cx = 0, cy = 0;
  for (const m of sel) { cx += m.x; cy += m.y; }
  cx /= sel.length; cy /= sel.length;
  // le centre peut tomber dans un mur : on prend le membre le plus proche
  let best = sel[0];
  for (const m of sel) if (Math.hypot(m.x - cx, m.y - cy) < Math.hypot(best.x - cx, best.y - cy)) best = m;
  const sw = swarmForSelection();
  sw.order = 'hold';
  setSwarmTarget(sw, best.x, best.y);
  for (const m of G.S.mobs) if (m.swarm === sw.id) m.engaged = false;
  sfx('order');
}
export function splitSelection() {
  const S = G.S;
  const sel = [...S.selected].filter((m) => !m.dead && m.type !== 'boss');
  if (sel.length < 2) { hooks.toast('Sélectionne au moins 2 démons', 'warn'); return; }
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = -Infinity;
  for (const m of sel) { minx = Math.min(minx, m.x); maxx = Math.max(maxx, m.x); miny = Math.min(miny, m.y); maxy = Math.max(maxy, m.y); }
  const byX = maxx - minx >= maxy - miny;
  sel.sort((a, b) => (byX ? a.x - b.x : a.y - b.y));
  const cut = Math.ceil(sel.length / 2);
  const grpA = sel.slice(0, cut), grpB = sel.slice(cut);
  const old = S.swarms.get(sel[0].swarm);
  const order = old ? old.order : 'attack';
  for (const grp of [grpA, grpB]) {
    const c = grp[Math.floor(grp.length / 2)];
    const sw = newSwarm(order, c.x, c.y);
    for (const m of grp) { m.swarm = sw.id; m.engaged = false; }
  }
  S.selected = new Set(grpA);
  hooks.toast(`Essaim divisé : ${grpA.length} + ${grpB.length}`, '');
  sfx('order');
}

// =====================================================================
//  Boss contrôlé par le joueur
// =====================================================================
export function bossSkill(k) {
  const S = G.S, b = S.boss, h = S.hero;
  if (!b || b.dead) return;
  if ((b.cds[k] || 0) > 0 || b.stun > 0) { sfx('deny'); return; }
  if (k === 'charge') {
    // visée automatique sur le slayer s'il est à portée et en vue, sinon dans le sens du stick
    const st = G.ui.stick, sl = Math.hypot(st.x, st.y);
    let a;
    if (!h.dead && dist(b, h) < 150 && lineOfSight(b.x, b.y, h.x, h.y, solidMob)) a = Math.atan2(h.y - b.y, h.x - b.x);
    else if (sl > 0.2) a = Math.atan2(st.y, st.x);
    else a = b.face > 0 ? 0 : Math.PI;
    const C = ARENA.charge;
    b.dash = { vx: Math.cos(a) * C.speed, vy: Math.sin(a) * C.speed, t: C.time, hit: false };
    sfx('roar'); shake(3);
  } else if (k === 'invocation') {
    const sw = newSwarm('attack');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = b.x + Math.cos(a) * 14, y = b.y + Math.sin(a) * 14;
      if (!collides(x, y, 3.5, solidMob)) spawnMob('rampant', x, y, sw.id);
    }
    S.fx.push({ kind: 'ring', x: b.x, y: b.y, r: 4, max: 30, life: 0.5, t: 0.5, c: '#ff4a3d' });
    sfx('portal');
  }
  b.cds[k] = BOSS_SKILLS[k].cd;
}

// Le rituel est accompli : on bascule dans l'arène du combat final.
export function summonBoss() {
  const S = G.S, P = S.pentacle;
  P.summoned = true;
  const def = LEVELS[G.levelIndex];
  const A = def.arena();
  prepareLevel(A);
  G.L = A;
  const h = S.hero;
  // la horde suit le boss (les plus proches du pentacle d'abord)
  const carried = S.mobs.filter((m) => !m.dead && m.type !== 'possede').sort((a, b) => dist(a, P) - dist(b, P)).slice(0, ARENA.maxCarried);
  Object.assign(S, {
    arena: true, phase: 'action', exitOpen: false, touches: 0, arenaPhase: 1,
    portals: [], humans: [], pickups: [], bullets: [], parts: [], fx: [], texts: [], drops: [], gibs: [], warns: [],
    mobs: [], swarms: new Map(), selected: new Set(),
    heroField: new Int16Array(A.w * A.h), pathField: new Float64Array(A.w * A.h), pathT: 0, pathGoal: null,
    fissures: FISSURE_MAX,
    pentacle: { x: A.pentacle.x, y: A.pentacle.y, r: RITUAL.r, souls: P.souls, hp: 1, maxHp: 1, destroyed: false, summoned: true, flash: 0, anim: 0 },
  });
  Object.assign(h, { x: A.start.x, y: A.start.y, hp: h.maxHp, state: 'fight', dash: null, breach: null, target: null, invuln: 2, pat: null, checkpoint: { ...A.start } });
  // le réveil du boss fait déborder la horde : réserves pleines
  for (let i = 0; i < S.unlocked; i++) S.stock[DEMONS[i]] = TYPES[DEMONS[i]].cap;
  const sw = newSwarm('attack');
  for (const m of carried) {
    for (let k = 0; k < 30; k++) {
      const x = A.bossStart.x - 30 + Math.random() * 60, y = A.bossStart.y - 80 + Math.random() * 160;
      if (!collides(x, y, m.r, solidMob)) { m.x = x; m.y = y; break; }
    }
    m.swarm = sw.id; m.engaged = false; m.kx = m.ky = 0;
    S.mobs.push(m);
  }
  const b = spawnMob('boss', A.bossStart.x, A.bossStart.y, 0);
  b.hp = b.maxHp = ARENA.bossHp;
  b.speed = ARENA.bossSpeed;
  b.cds = { charge: 2, invocation: 4 };
  b.dash = null;
  S.boss = b;
  S.stats.sent--;
  G.ui.stick.x = G.ui.stick.y = 0;
  sfx('ritual'); setTimeout(() => sfx('roar'), 600);
  shake(10);
  for (let i = 0; i < 80; i++) part(b.x, b.y, i % 3 ? '#ff4a3d' : '#eadbc8', 120, 1);
  S.fx.push({ kind: 'ring', x: b.x, y: b.y, r: 4, max: 80, life: 0.8, t: 0.8, c: '#ff4a3d' });
  updateHeroField();
  hooks.onLevelLoaded();
  hooks.toast(`${A.boss.name} S'ÉVEILLE ! COMBAT FINAL dans ${A.name}.`, 'good');
  hooks.toast('Ouvre des portails pour l\'épuiser, puis CHARGE-le 3 fois sous son dôme.', 'good');
  hooks.onCardsChange();
}

// =====================================================================
//  Entités
// =====================================================================
function spawnMob(type, x, y, swarmId) {
  const tp = TYPES[type];
  const m = {
    id: nextId++, type, x, y, r: tp.r, hp: tp.hp, maxHp: tp.hp, swarm: swarmId, cd: 0.5, flash: 0, face: 1,
    anim: Math.random() * 2, kx: 0, ky: 0, fuse: -1, lunge: 0, engaged: false, los: false, losT: Math.random() * 0.3,
    flank: Math.random() * 6.28, ox: Math.random() * 2 - 1, oy: Math.random() * 2 - 1,
  };
  m.speed = tp.speed * (type === 'boss' ? 1 : 0.85 + Math.random() * 0.3);
  G.S.mobs.push(m);
  G.S.stats.sent++;
  return m;
}

function damageMob(m, d, kx = 0, ky = 0, fromHero = true) {
  if (m.dead) return;
  if (m.type === 'boss' && G.S.arena) d *= ARENA.bossArmor;
  m.hp -= d; m.flash = 0.08;
  const mass = TYPES[m.type].mass;
  m.kx += kx / mass; m.ky += ky / mass;
  const a = kx || ky ? Math.atan2(ky, kx) : null;
  const overkill = m.hp <= 0 ? Math.min(2, 1 + -m.hp / m.maxHp + d / 60) : 0;
  if (m.hp > 0 && Math.random() < 0.6) spawnGore(m.x, m.y - 3, a, 'hit', 1);
  sfx('hit');
  if (m.hp <= 0) killMob(m, fromHero, a, overkill);
}

function killMob(m, fromHero, angle = null, power = 1) {
  const S = G.S;
  m.dead = true;
  S.selected.delete(m);
  S.stats.slain++;
  if (fromHero) gainXp(TYPES[m.type].xp);
  if (m.type !== 'kamikaze' && power < 1.6) hooks.stampCorpse(m);
  spawnGore(m.x, m.y - (m.type === 'boss' ? 8 : 3), angle, m.type, power || 1);
  sfx('kill');
  if (m.type === 'kamikaze') explode(m.x, m.y, TYPES.kamikaze.boom, false);
  if (m.type === 'boss') bossDied(m);
}

function bossDied(b) {
  const S = G.S;
  S.boss = null;
  shake(12); sfx('heroDie');
  spawnGore(b.x, b.y - 8, null, 'boss', 1.5);
  hooks.toast(`${G.L.boss.name} EST TERRASSÉ PAR LE SLAYER.`, 'bad');
  hooks.onCardsChange();
  endLevel(false);
}

function shatterPentacle() {
  const S = G.S, P = S.pentacle;
  if (P.destroyed) return;
  P.destroyed = true;
  S.exitOpen = true;
  S.pathT = 0;
  for (let i = 0; i < 60; i++) part(P.x, P.y, i % 2 ? '#ff4a3d' : '#050203', 100, 0.9);
  S.fx.push({ kind: 'ring', x: P.x, y: P.y, r: 4, max: 60, life: 0.6, t: 0.6, c: '#eadbc8' });
  sfx('break'); shake(8);
  hooks.toast('La sortie des urgences est ouverte !', 'bad');
}

// Explosion : blesse tout le monde, humains et démons compris.
function explode(x, y, boom, fromHero) {
  const S = G.S, h = S.hero;
  sfx('boom'); shake(fromHero ? 3 : 5);
  S.fx.push({ kind: 'boom', x, y, r: 2, max: boom.r ?? boom.aoe, life: 0.35, t: 0.35 });
  for (let i = 0; i < 30; i++) part(x, y, i % 3 ? '#ff4a3d' : '#ffb347', 90, 0.5);
  hooks.stampBlood(x, y, 12, true);
  const R = boom.r ?? boom.aoe;
  if (!fromHero && !h.dead && !h.dash && dist(h, { x, y }) < R + h.r) damageHero(boom.dmg, false);
  for (const m of S.mobs) {
    if (m.dead) continue;
    const d = dist(m, { x, y });
    if (m.type === 'boss' && (!fromHero || !lineOfSight(x, y, m.x, m.y))) continue;
    if (d < R + m.r) damageMob(m, fromHero ? boom.dmg : boom.dmg * 0.6, (m.x - x) / (d || 1) * 120, (m.y - y) / (d || 1) * 120, fromHero);
  }
  for (const hu of S.humans) if (!hu.dead && dist(hu, { x, y }) < R + 3) killHuman(hu, Math.atan2(hu.y - y, hu.x - x));
  if (fromHero) {
    for (const p of [...S.portals]) if (dist(p, { x, y }) < R + p.r) damagePortal(p, boom.dmg);
    damagePentacleAt(x, y, R, boom.dmg);
  }
}

function killHuman(hu, angle = null) {
  hu.dead = true;
  spawnGore(hu.x, hu.y - 3, angle, 'human', 1.3);
}

function damagePortal(p, d) {
  const S = G.S;
  p.hp -= d; p.flash = 0.1;
  if (p.hp <= 0 && S.portals.includes(p)) destroyPortal(p, true);
}
function destroyPortal(p, byHero) {
  const S = G.S;
  const i = S.portals.indexOf(p);
  if (i < 0) return;
  S.portals.splice(i, 1);
  const sw = S.swarms.get(p.swarm);
  if (sw) sw.portal = null;
  if (byHero) {
    S.stats.portalsBroken++;
    gainXp(PORTAL.xp);
    hooks.toast('Le slayer a détruit un portail !', 'bad');
    sfx('break'); shake(4);
  } else sfx('collapse');
  for (let k = 0; k < 40; k++) part(p.x, p.y, k % 3 ? '#c8161e' : '#050203', 70, 0.8);
  S.fx.push({ kind: 'ring', x: p.x, y: p.y, r: 2, max: 20, life: 0.4, t: 0.4, c: '#ff4a3d' });
}

function damagePentacleAt(x, y, r, d) {
  const P = G.S.pentacle;
  if (P.destroyed || P.summoned) return;
  if (Math.hypot(P.x - x, P.y - y) > P.r + r) return;
  P.hp -= d; P.flash = 0.1;
  if (P.hp <= 0) { hooks.toast('Le slayer a brisé le grand pentacle !', 'bad'); shatterPentacle(); }
}

function damageDoor(door, d) {
  const S = G.S;
  if (door.open) return;
  door.hp -= d;
  door.flash = 0.08;
  sfx('doorHit');
  if (door.hp <= 0) {
    door.open = true;
    S.stats.doorsBroken++;
    S.pathT = 0;
    S.hero.checkpoint = { x: S.hero.x, y: S.hero.y };
    for (const [tx, ty] of door.tiles) for (let i = 0; i < 8; i++) part(tx * T + 5, ty * T + 5, i % 2 ? '#98a4b8' : '#4f5a70', 70, 0.7);
    sfx('doorBreak'); shake(6);
    hooks.toast(`Le slayer a enfoncé la porte${door.name ? ' « ' + door.name + ' »' : ''}`, 'bad');
    updateHeroField();
  }
}

// =====================================================================
//  Le slayer
// =====================================================================
// La horde ne tue pas le slayer : elle vide son endurance.
// Seul le boss, en le frappant dans son dôme, peut l'abattre.
function damageHero(d, fromBoss = false) {
  const S = G.S, h = S.hero;
  if (h.dead || S.phase !== 'action' || S.over) return;
  if (h.state === 'dome') { if (fromBoss && S.arena && h.invuln <= 0) touchSlayer(); return; }
  if (h.state !== 'fight' || h.invuln > 0) return;
  h.hp -= d; h.flash = 0.1;
  hooks.stampBlood(h.x, h.y, 2);
  sfx('heroHurt');
  if (h.hp <= 0) exhaust();
}

function exhaust() {
  const S = G.S, h = S.hero;
  h.hp = 0;
  Object.assign(h, { state: 'retreat', dash: null, breach: null, target: null });
  S.exhausts++;
  S.warns = S.warns.filter((w) => w.kind !== 'line');
  h.retreatT = S.arena ? DOME.retreatArena : DOME.retreat;
  h.refuge = S.arena ? arenaRefuge() : { ...h.checkpoint };
  heroPathField(S.pathField, [[Math.floor(h.refuge.x / T), Math.floor(h.refuge.y / T)]]);
  S.pathGoal = { kind: 'refuge', ...h.refuge };
  sfx('heroHurt'); shake(5);
  S.texts.push({ x: h.x, y: h.y - 18, s: 'ÉPUISÉ', life: 1.2, c: '#ffb347' });
  if (S.arena) hooks.toast('Le slayer est épuisé ! Il va lever son dôme : FONCE avec le boss !', 'good');
  else {
    hooks.toast('Le slayer est épuisé : il fuit vers la dernière porte et se met sous son dôme.', 'good');
    unlockNext('son épuisement');
    S.fissures = Math.min(FISSURE_MAX, S.fissures + 1);
  }
}

// abri le plus éloigné du boss, de préférence hors de sa vue
function arenaRefuge() {
  const S = G.S, h = S.hero, b = S.boss || h;
  let best = null, bs = -Infinity;
  for (const r of G.L.refuges) {
    const sc = dist(r, b) - dist(r, h) * 0.6 + (lineOfSight(r.x, r.y, b.x, b.y) ? 0 : 60);
    if (sc > bs) { bs = sc; best = r; }
  }
  return { ...best };
}

function raiseDome() {
  const S = G.S, h = S.hero;
  h.state = 'dome';
  S.fx.push({ kind: 'ring', x: h.x, y: h.y - 3, r: 2, max: DOME.r + 4, life: 0.4, t: 0.4, c: '#8fb0dc' });
  sfx('portal');
}

function dropDome() {
  const S = G.S, h = S.hero;
  h.state = 'fight'; h.hp = h.maxHp; h.invuln = 1.5;
  blast(DOME.blast, 50 + h.level * 8);
  if (!S.arena) hooks.toast('Le slayer a récupéré : il repart !', 'bad');
  S.pathT = 0;
  updateHeroField();
}

// onde de choc : repousse tout ce qui l'entoure
function blast(R, dmg) {
  const S = G.S, h = S.hero;
  for (const m of S.mobs) {
    if (m.dead) continue;
    const d = dist(m, h);
    if (d < R) damageMob(m, m.type === 'boss' ? dmg * 0.3 : dmg, (m.x - h.x) / (d || 1) * 220, (m.y - h.y) / (d || 1) * 220);
  }
  S.fx.push({ kind: 'ring', x: h.x, y: h.y, r: 4, max: R, life: 0.5, t: 0.5, c: '#8fb0dc' });
  sfx('boom'); shake(6);
}

// Le boss a frappé le slayer dans son dôme
function touchSlayer() {
  const S = G.S, h = S.hero, b = S.boss;
  S.touches++;
  shake(14); sfx('heroDie');
  spawnGore(h.x, h.y - 4, b ? Math.atan2(h.y - b.y, h.x - b.x) : null, 'hero', S.touches >= ARENA.touches ? 1.5 : 0.6);
  S.fx.push({ kind: 'boom', x: h.x, y: h.y, r: 2, max: 40, life: 0.5, t: 0.5 });
  if (S.touches >= ARENA.touches) { heroDie(); return; }
  if (b) {
    b.hp = Math.min(b.maxHp, b.hp + ARENA.healOnTouch);
    S.texts.push({ x: b.x, y: b.y - 22, s: '+' + ARENA.healOnTouch, life: 1, c: '#ff4a3d' });
  }
  // il revient pour une nouvelle phase, plus enragé
  S.arenaPhase = S.touches + 1;
  for (let i = 0; i < 30; i++) part(h.x, h.y - 4, '#8fb0dc', 80, 0.6);
  const A = G.L;
  let spot = A.start;
  if (b) for (const r of [A.start, ...A.refuges]) if (dist(r, b) > dist(spot, b)) spot = r;
  Object.assign(h, { x: spot.x, y: spot.y, state: 'fight', hp: h.maxHp, invuln: 2, dash: null, pat: null });
  for (let i = 0; i < 30; i++) part(h.x, h.y - 4, '#8fb0dc', 80, 0.6);
  blast(60, 40);
  S.warns = [];
  hooks.toast(`TOUCHÉ ${S.touches}/${ARENA.touches} ! PHASE ${S.arenaPhase} : le slayer enrage.`, 'good');
  updateHeroField();
}

function gainXp(n) {
  const S = G.S, h = S.hero;
  if (S.over || S.arena) return; // dans l'arène, il ne progresse plus : ce sont ses phases qui montent
  h.xp += n;
  while (h.xp >= xpNeed(h.level)) {
    h.xp -= xpNeed(h.level);
    h.level++;
    h.maxHp += HERO.hpPerLevel;
    if (!S.arena && h.state === 'fight') h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.15);
    sfx('level');
    S.fx.push({ kind: 'ring', x: h.x, y: h.y, r: 2, max: 30, life: 0.5, t: 0.5, c: '#ffb347' });
    const newW = Object.values(WEAPONS).find((w) => w.level === h.level);
    hooks.toast(`Le slayer passe niveau ${h.level}${newW ? ' — nouvelle arme : ' + newW.name + ' !' : ''}`, 'bad');
  }
}

function heroDie() {
  const S = G.S, h = S.hero;
  h.dead = true;
  sfx('heroDie'); shake(16);
  spawnGore(h.x, h.y - 4, null, 'hero', 2);
  hooks.toast('LE SLAYER EST MORT !', 'good');
  endLevel(true);
}

function heroGoal() {
  const S = G.S, h = S.hero, L = G.L;
  if (h.hp < h.maxHp * 0.45) {
    let best = null, bd = 160;
    for (const p of S.pickups) { const d = dist(p, h); if (d < bd && lineOfSight(h.x, h.y, p.x, p.y, solidHero)) { bd = d; best = p; } }
    if (best) return { kind: 'medkit', x: best.x, y: best.y, tiles: [[Math.floor(best.x / T), Math.floor(best.y / T)]] };
  }
  if (S.arena && S.boss && !S.boss.dead) return { kind: 'boss', x: S.boss.x, y: S.boss.y, tiles: [[Math.floor(S.boss.x / T), Math.floor(S.boss.y / T)]] };
  if (!S.pentacle.destroyed) return { kind: 'pentacle', x: S.pentacle.x, y: S.pentacle.y, tiles: [[Math.floor(S.pentacle.x / T), Math.floor(S.pentacle.y / T)]] };
  return { kind: 'exit', x: L.exit[0][0] * T, y: L.exit[0][1] * T, tiles: L.exit };
}

const heroPathBlocked = (tx, ty) => { const v = tileAt(tx, ty); return v === WALL || v === FURN || (v === EXIT && !G.S.exitOpen); };

function updateHero(dt) {
  const S = G.S, h = S.hero;
  if (h.dead) return;
  h.flash -= dt; h.invuln -= dt; h.muzzle -= dt;
  if (S.phase !== 'action') { h.anim = 0; return; }
  for (const k in WEAPONS) if (hasWeapon(k)) h.cds[k] = (h.cds[k] ?? 0) - dt;

  // épuisé : il court s'abriter, puis récupère sous son dôme
  if (h.state === 'retreat') {
    h.retreatT -= dt;
    const r = h.refuge;
    let mx = r.x - h.x, my = r.y - h.y;
    const st = flowStep(S.pathField, h.x, h.y, heroPathBlocked);
    if (st && Math.hypot(mx, my) > 12) { mx = st.x - h.x; my = st.y - h.y; }
    const ml = Math.hypot(mx, my);
    if (Math.hypot(r.x - h.x, r.y - h.y) < 5 || h.retreatT <= 0) { raiseDome(); h.moving = false; return; }
    if (ml > 0.1) {
      const rs = h.speed * 1.6 * (S.arena ? ARENA.heroSpeedMul : 1);
      move(h, mx / ml * rs * dt, my / ml * rs * dt, solidHero);
      h.face = mx >= 0 ? 1 : -1; h.anim += dt * 12; h.moving = true;
    }
    if (Math.random() < 0.3) part(h.x, h.y - 2, '#98a4b8', 15, 0.3);
    return;
  }
  if (h.state === 'dome') {
    h.moving = false;
    h.hp = Math.min(h.maxHp, h.hp + h.maxHp / (S.arena ? DOME.recoverArena : DOME.recover) * dt);
    if (h.hp >= h.maxHp) dropDome();
    return;
  }
  h.hp = Math.min(h.maxHp, h.hp + (S.arena ? ARENA.regen : HERO.regen) * dt);
  if (S.arena) { updateHeroArena(dt); return; }

  // trousses de soin
  for (let i = S.pickups.length - 1; i >= 0; i--) {
    const p = S.pickups[i];
    if (dist(p, h) < 9 && h.hp < h.maxHp) {
      h.hp = Math.min(h.maxHp, h.hp + p.heal);
      S.texts.push({ x: h.x, y: h.y - 14, s: '+' + p.heal, life: 1, c: '#8fb0dc' });
      S.pickups.splice(i, 1);
      sfx('potion');
      S.pathT = 0;
    }
  }

  // la sortie !
  if (S.exitOpen) {
    if (G.L.exit.some(([tx, ty]) => Math.abs(h.x - (tx * T + 5)) < 9 && Math.abs(h.y - (ty * T + 5)) < 9)) { endLevel(false); return; }
  }

  // ruée en cours
  if (h.dash) {
    h.dash.t -= dt;
    move(h, h.dash.vx * dt, h.dash.vy * dt, solidHero);
    part(h.x, h.y, '#98a4b8', 10, 0.25);
    if (h.dash.t <= 0) h.dash = null;
    return;
  }

  // chemin
  S.pathT -= dt;
  if (S.pathT <= 0) {
    S.pathGoal = heroGoal();
    heroPathField(S.pathField, S.pathGoal.tiles);
    S.pathT = S.pathGoal.kind === 'boss' ? 0.5 : 1.5;
  }
  const goal = S.pathGoal;

  // cible
  h.targetT -= dt;
  if (h.targetT <= 0) { h.targetT = 0.12; h.target = pickTarget(); }
  const tgt = h.target;

  // déplacement
  let mx = 0, my = 0;
  const close = [];
  for (const m of S.mobs) if (!m.dead && Math.abs(m.x - h.x) < 22 && Math.abs(m.y - h.y) < 22 && dist(m, h) < 18) close.push(m);
  h.breach = null;
  if (close.length >= 5 && hasWeapon('dash') && h.cds.dash <= 0) {
    // encerclé : ruée vers la zone la moins dense
    let best = null, bc = Infinity;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2, x = h.x + Math.cos(a) * 40, y = h.y + Math.sin(a) * 40;
      if (!lineOfSight(h.x, h.y, x, y, solidHero)) continue;
      let c = 0; for (const m of S.mobs) if (!m.dead && Math.hypot(m.x - x, m.y - y) < 25) c++;
      if (c < bc) { bc = c; best = a; }
    }
    if (best !== null) { h.dash = { vx: Math.cos(best) * 200, vy: Math.sin(best) * 200, t: 0.2 }; h.cds.dash = WEAPONS.dash.cd; sfx('whirl'); return; }
  }
  if (close.length >= 3) {
    let cx = 0, cy = 0; for (const m of close) { cx += m.x; cy += m.y; }
    mx = h.x - cx / close.length; my = h.y - cy / close.length;
  } else if (goal) {
    const dg = Math.hypot(goal.x - h.x, goal.y - h.y);
    const holdRange = goal.kind === 'pentacle' ? 50 : goal.kind === 'boss' ? 45 : 0;
    if (holdRange && dg < holdRange && lineOfSight(h.x, h.y, goal.x, goal.y)) {
      if (goal.kind === 'boss' && dg < 30) { mx = h.x - goal.x; my = h.y - goal.y; }
    } else {
      const st = flowStep(S.pathField, h.x, h.y, heroPathBlocked);
      if (st) {
        const d = doorAt(st.tx, st.ty);
        if (d && !d.open) h.breach = d;
        else { mx = st.x - h.x; my = st.y - h.y; }
      } else if (dg > 4) { mx = goal.x - h.x; my = goal.y - h.y; }
    }
  }
  const ml = Math.hypot(mx, my);
  h.moving = ml > 0.1;
  if (h.moving) {
    const sp = h.speed * (tgt ? 0.75 : 1) * (close.length > 3 ? 0.7 : 1);
    move(h, mx / ml * sp * dt, my / ml * sp * dt, solidHero);
    if (!tgt) h.face = mx >= 0 ? 1 : -1;
    h.anim += dt * 8;
  }

  // tir
  const shootAt = tgt || (h.breach ? doorTarget(h.breach) : null);
  if (shootAt) fireWeapons(shootAt, close.length);
}

// =====================================================================
//  Le slayer dans l'arène : des patterns que le joueur doit lire et esquiver
// =====================================================================
function nextPattern() {
  const S = G.S, h = S.hero, ph = Math.min(3, S.arenaPhase) - 1;
  const list = ARENA.patterns[ph];
  const i = h.pat ? (h.pat.i + 1) % list.length : 0;
  const kind = list[i];
  h.pat = { kind, i, t: 0, stage: 0, dir: Math.random() < 0.5 ? 1 : -1, emit: 0 };
  if (kind === 'strafe') h.pat.t = ARENA.strafeTime[ph];
  else if (kind === 'barrage') {
    const B = ARENA.barrage, b = S.boss;
    h.pat.t = B.delay[ph] + 0.5;
    if (b) {
      const lead = 0.5;
      for (let k = 0; k < B.n[ph]; k++) {
        const a = Math.random() * 6.28, r = k === 0 ? 0 : 12 + Math.random() * 26;
        const x = b.x + (b.vx || 0) * lead + Math.cos(a) * r, y = b.y + (b.vy || 0) * lead + Math.sin(a) * r;
        S.warns.push({ kind: 'circle', x, y, r: B.r, t: B.delay[ph] + k * 0.08, life: B.delay[ph] + k * 0.08, dmg: B.dmg[ph] });
      }
      hooks.toast('Le slayer marque une zone : écarte le boss !', '');
    }
    sfx('grenade');
  } else if (kind === 'dash') {
    const b = S.boss;
    const a = b ? Math.atan2(b.y - h.y, b.x - h.x) : 0;
    h.pat.a = a; h.pat.t = ARENA.dash.warn[ph] + 0.7;
    S.warns.push({ kind: 'line', x: h.x, y: h.y, a, len: 150, w: 10, t: ARENA.dash.warn[ph], life: ARENA.dash.warn[ph] });
    sfx('whirl');
  } else if (kind === 'nova') {
    h.pat.t = ARENA.nova.time + 0.6;
    h.pat.spin = Math.random() * 6.28;
    S.fx.push({ kind: 'ring', x: h.x, y: h.y - 3, r: 30, max: 4, life: 0.6, t: 0.6, c: '#ffb347' });
  }
}

function updateHeroArena(dt) {
  const S = G.S, h = S.hero, b = S.boss;
  if (!b || b.dead) return;
  const ph = Math.min(3, S.arenaPhase) - 1;
  const rage = 1 + ph * 0.12;
  if (h.dash) {
    h.dash.t -= dt;
    move(h, h.dash.vx * dt, h.dash.vy * dt, solidHero);
    part(h.x, h.y, '#ffb347', 20, 0.3);
    // ruée-bélier : tout ce qu'il traverse prend cher
    for (const m of S.mobs) {
      if (m.dead || h.dash.hits.has(m) || dist(m, h) > m.r + h.r + 3) continue;
      h.dash.hits.add(m);
      damageMob(m, m.type === 'boss' ? ARENA.dash.dmg[ph] : 80, h.dash.vx * 0.5, h.dash.vy * 0.5);
      if (m.type === 'boss') {
        // le boss encaisse le coup de bélier : étourdi, il ne peut ni bouger ni charger
        shake(8); sfx('doorBreak');
        m.stun = ARENA.stun; m.dash = null;
        m.kx = h.dash.vx * 0.4; m.ky = h.dash.vy * 0.4; // projeté en arrière
        S.texts.push({ x: m.x, y: m.y - 26, s: 'ETOURDI', life: 1, c: '#ffb347' });
        S.fx.push({ kind: 'ring', x: m.x, y: m.y - 8, r: 3, max: 18, life: 0.3, t: 0.3, c: '#ffb347' });
      }
    }
    if (h.dash.t <= 0) h.dash = null;
    return;
  }
  if (!h.pat) nextPattern();
  const P = h.pat;
  P.t -= dt;

  h.targetT -= dt;
  if (h.targetT <= 0) { h.targetT = 0.12; h.target = pickTarget(); }
  const close = [];
  for (const m of S.mobs) if (!m.dead && m.type !== 'boss' && Math.abs(m.x - h.x) < 22 && Math.abs(m.y - h.y) < 22 && dist(m, h) < 18) close.push(m);

  let mx = 0, my = 0, sp = h.speed * rage * ARENA.heroSpeedMul;
  const db = dist(h, b);
  if (P.kind === 'strafe') {
    // tourne autour du boss à bonne distance, en fuyant la foule
    const ax = (h.x - b.x) / (db || 1), ay = (h.y - b.y) / (db || 1);
    const want = 75 + ph * 5;
    mx = -ay * P.dir + ax * (db < want ? 1.4 : -0.6);
    my = ax * P.dir + ay * (db < want ? 1.4 : -0.6);
    if (close.length >= 3) { let cx = 0, cy = 0; for (const m of close) { cx += m.x; cy += m.y; } mx += (h.x - cx / close.length) * 0.3; my += (h.y - cy / close.length) * 0.3; }
    // bloqué contre un mur : change de sens
    P.stuck = (P.stuck || 0);
    const ox = h.x, oy = h.y;
    const ml = Math.hypot(mx, my) || 1;
    move(h, mx / ml * sp * dt, my / ml * sp * dt, solidHero);
    if (Math.hypot(h.x - ox, h.y - oy) < sp * dt * 0.3) { P.stuck += dt; if (P.stuck > 0.4) { P.dir = -P.dir; P.stuck = 0; } } else P.stuck = 0;
    h.moving = true; h.anim += dt * 8;
  } else if (P.kind === 'dash') {
    h.aim = P.a; h.face = Math.cos(P.a) >= 0 ? 1 : -1; h.moving = false;
    if (P.stage === 0 && P.t <= 0.7) {
      P.stage = 1;
      h.dash = { vx: Math.cos(P.a) * ARENA.dash.speed, vy: Math.sin(P.a) * ARENA.dash.speed, t: 150 / ARENA.dash.speed, hits: new Set() };
      sfx('whirl'); shake(3);
      return;
    }
  } else if (P.kind === 'nova') {
    h.moving = false;
    if (P.t < ARENA.nova.time) {
      P.emit -= dt;
      while (P.emit <= 0) {
        P.emit += ARENA.nova.every;
        P.spin += 0.37;
        for (const off of [0, Math.PI]) {
          const a = P.spin + off;
          S.bullets.push({ kind: 'bullet', x: h.x + Math.cos(a) * 6, y: h.y - 4 + Math.sin(a) * 6, vx: Math.cos(a) * ARENA.nova.speed, vy: Math.sin(a) * ARENA.nova.speed, dmg: ARENA.nova.dmg, life: 1.4 });
        }
        sfx('minigun');
      }
      h.aim = P.spin; h.muzzle = 0.05;
    }
  } else h.moving = false;
  if (P.t <= 0) nextPattern();
  if (P.kind === 'strafe' || P.kind === 'barrage') {
    const tgt = h.target;
    if (tgt) fireWeapons(tgt, close.length);
    else h.face = b.x >= h.x ? 1 : -1;
  }
}

function updateWarns(dt) {
  const S = G.S;
  for (const w of S.warns) {
    w.t -= dt;
    if (w.t <= 0 && w.kind === 'circle') explode(w.x, w.y, { r: w.r, dmg: w.dmg }, true);
  }
  S.warns = S.warns.filter((w) => w.t > 0);
}

function doorTarget(d) {
  let bx = 0, by = 0;
  for (const [x, y] of d.tiles) { bx += x * T + 5; by += y * T + 5; }
  return { kind: 'door', ref: d, x: bx / d.tiles.length, y: by / d.tiles.length };
}

function pickTarget() {
  const S = G.S, h = S.hero;
  const range = hasWeapon('minigun') ? WEAPONS.minigun.range : WEAPONS.shotgun.range + 10;
  let best = null, bd = Infinity;
  if (S.arena) {
    // dans l'arène : il se dégage d'abord de la horde collée à lui, sinon il vise le boss
    for (const m of S.mobs) {
      if (m.dead || m.type === 'boss') continue;
      const d = dist(m, h);
      if (d < 26 && d < bd && lineOfSight(h.x, h.y, m.x, m.y)) { bd = d; best = { kind: 'mob', ref: m, x: m.x, y: m.y - 3 }; }
    }
    if (best) return best;
  }
  if (S.boss && !S.boss.dead && dist(S.boss, h) < range + 30 && lineOfSight(h.x, h.y, S.boss.x, S.boss.y)) return { kind: 'mob', ref: S.boss, x: S.boss.x, y: S.boss.y - 8 };
  // les portails sont prioritaires s'il n'est pas débordé
  let nearCount = 0;
  for (const m of S.mobs) if (!m.dead && dist(m, h) < 30) nearCount++;
  if (nearCount < 4) {
    for (const p of S.portals) {
      const d = dist(p, h);
      if (d < range + 20 && d < bd && lineOfSight(h.x, h.y, p.x, p.y)) { bd = d; best = { kind: 'portal', ref: p, x: p.x, y: p.y }; }
    }
    if (best) return best;
  }
  for (const m of S.mobs) {
    if (m.dead) continue;
    const d = dist(m, h);
    if (d < range && d < bd && lineOfSight(h.x, h.y, m.x, m.y)) { bd = d; best = { kind: 'mob', ref: m, x: m.x, y: m.y - 3 }; }
  }
  if (best) return best;
  const P = S.pentacle;
  if (!P.destroyed && !P.summoned && dist(P, h) < 90 && lineOfSight(h.x, h.y, P.x, P.y)) return { kind: 'pentacle', ref: P, x: P.x, y: P.y };
  return null;
}

function fireWeapons(t, crowd) {
  const S = G.S, h = S.hero;
  if (t.kind === 'mob') { if (t.ref.dead) return; t.x = t.ref.x; t.y = t.ref.y - (t.ref.type === 'boss' ? 8 : 3); }
  const d = Math.hypot(t.x - h.x, t.y - h.y);
  const a = Math.atan2(t.y - h.y, t.x - h.x);
  h.aim = a; h.face = Math.cos(a) >= 0 ? 1 : -1;
  const big = t.kind !== 'mob' || t.ref.type === 'mastodonte' || t.ref.type === 'boss';
  let cluster = 0;
  if (t.kind === 'mob') for (const m of S.mobs) if (!m.dead && Math.hypot(m.x - t.x, m.y - t.y) < 24) cluster++;
  const muzzleX = h.x + Math.cos(a) * 7, muzzleY = h.y - 5 + Math.sin(a) * 7;

  if (hasWeapon('plasma') && h.cds.plasma <= 0 && d < WEAPONS.plasma.range && (crowd + cluster >= 12 || t.ref?.type === 'boss')) {
    h.cds.plasma = WEAPONS.plasma.cd;
    S.bullets.push({ kind: 'plasma', x: muzzleX, y: muzzleY, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: 2.5 });
    sfx('plasma'); h.muzzle = 0.1;
  }
  if (hasWeapon('rocket') && h.cds.rocket <= 0 && d < WEAPONS.rocket.range && d > 25 && t.kind !== 'door' && (big || cluster >= 5)) {
    h.cds.rocket = WEAPONS.rocket.cd;
    S.bullets.push({ kind: 'rocket', x: muzzleX, y: muzzleY, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: 1.5 });
    sfx('rocket'); h.muzzle = 0.08;
  }
  if (hasWeapon('grenade') && h.cds.grenade <= 0 && d < WEAPONS.grenade.range && d > 30 && (cluster >= 4 || t.kind === 'portal' || t.kind === 'pentacle')) {
    h.cds.grenade = WEAPONS.grenade.cd;
    const fl = d / 110;
    S.bullets.push({ kind: 'grenade', x: h.x, y: h.y - 4, sx: h.x, sy: h.y - 4, tx: t.x, ty: t.y, t: 0, dur: fl, life: fl + 0.1 });
    sfx('grenade');
  }
  if (hasWeapon('minigun') && h.cds.minigun <= 0 && d < WEAPONS.minigun.range) {
    const w = WEAPONS.minigun;
    h.cds.minigun = w.cd;
    const aa = a + (Math.random() - 0.5) * w.spread;
    S.bullets.push({ kind: 'bullet', x: muzzleX, y: muzzleY, vx: Math.cos(aa) * w.speed, vy: Math.sin(aa) * w.speed, dmg: w.dmg, life: w.range / w.speed });
    sfx('minigun'); h.muzzle = 0.05;
    if (Math.random() < 0.3) part(h.x, h.y - 4, '#ffb347', 30, 0.2);
  }
  if (h.cds.shotgun <= 0 && d < WEAPONS.shotgun.range) {
    const w = WEAPONS.shotgun;
    h.cds.shotgun = w.cd;
    for (let i = 0; i < w.pellets; i++) {
      const aa = a + (Math.random() - 0.5) * w.spread;
      const sp = w.speed * (0.85 + Math.random() * 0.3);
      S.bullets.push({ kind: 'bullet', x: muzzleX, y: muzzleY, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, dmg: w.dmg, life: w.range / sp });
    }
    sfx('shotgun'); h.muzzle = 0.1; shake(1);
    for (let i = 0; i < 4; i++) part(muzzleX, muzzleY, '#ffb347', 50, 0.15);
  }
}

// =====================================================================
//  Boucle de mise à jour
// =====================================================================
export function update(dt) {
  const S = G.S;
  if (!S || S.over || S.paused) return;
  S.t += dt;

  for (let i = 0; i < S.unlocked; i++) {
    const k = DEMONS[i], tp = TYPES[k];
    S.stock[k] = Math.min(tp.cap, S.stock[k] + tp.regen * dt);
  }
  if (S.fissures < FISSURE_MAX) {
    S.fissureT += dt;
    if (S.fissureT >= FISSURE_REGEN) { S.fissureT = 0; S.fissures++; }
  } else S.fissureT = 0;

  if (S.phase === 'arrival') {
    S.arrivalT -= dt;
    if (S.arrivalT <= 0) startAction();
  } else {
    S.unlockT -= dt;
    if (S.unlockT <= 0) { S.unlockT = UNLOCK_EVERY; unlockNext('le temps'); }
  }

  S.heroFieldT -= dt;
  if (S.heroFieldT <= 0) { S.heroFieldT = 0.25; updateHeroField(); }

  // portails : en attente pendant l'arrivée, puis ils vomissent leur horde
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
      if (collides(x, y, TYPES[type].r, solidMob)) { x = p.x; y = p.y; }
      spawnMob(type, x, y, p.swarm);
      for (let i = 0; i < 5; i++) part(x, y, '#ff4a3d', 30, 0.3);
    }
    if (p.life <= 0) destroyPortal(p, false);
  }

  // pentacle et rituel : les possédés se rassemblent sur le grand pentacle
  const P = S.pentacle;
  P.anim += dt; P.flash -= dt;
  if (!P.destroyed && !P.summoned) {
    let n = 0, total = 0;
    for (const m of S.mobs) {
      if (m.dead || m.type !== 'possede') continue;
      total++;
      if (dist(m, P) < P.r + 8) n++;
    }
    if (n > P.souls) { sfx('soul'); if (n % 5 === 0 && n < RITUAL.souls) hooks.toast(`Rituel : ${n}/${RITUAL.souls} possédés sur le pentacle`, 'good'); }
    P.souls = n; P.enRoute = total - n;
    if (n >= RITUAL.souls) {
      // les âmes sont consumées : le boss s'éveille
      for (const m of S.mobs) {
        if (m.dead || m.type !== 'possede' || dist(m, P) >= P.r + 8) continue;
        m.dead = true;
        S.fx.push({ kind: 'soul', x: m.x, y: m.y - 4, tx: P.x, ty: P.y, life: 0.6, t: 0.6 });
      }
      summonBoss();
      return;
    }
  }

  updateHumans(dt);
  updateHero(dt);
  updateMobs(dt);
  updateBullets(dt);
  updateWarns(dt);
  updateGore(dt);
  if (S.boss) for (const k in S.boss.cds) S.boss.cds[k] -= dt;

  for (const q of S.parts) {
    q.life -= dt;
    q.x += q.vx * dt; q.y += q.vy * dt;
    q.vx *= Math.exp(-5 * dt); q.vy *= Math.exp(-5 * dt);
    if (q.life <= 0 && q.blood) hooks.stampBlood(q.x, q.y, 1);
  }
  S.parts = S.parts.filter((q) => q.life > 0);
  for (const f of S.fx) f.t -= dt;
  S.fx = S.fx.filter((f) => f.t > 0);
  for (const t of S.texts) { t.life -= dt; t.y -= 12 * dt; }
  S.texts = S.texts.filter((t) => t.life > 0);
  S.humans = S.humans.filter((h) => !h.dead);
  S.shake = Math.max(0, S.shake - dt * 25);

  // ménage des essaims vides
  if (Math.floor(S.t * 2) !== Math.floor((S.t - dt) * 2)) {
    const alive = new Set(S.mobs.map((m) => m.swarm));
    for (const [id, sw] of S.swarms) if (!alive.has(id) && !sw.portal && id !== S.ritualSwarm) S.swarms.delete(id);
  }
}

function startAction() {
  const S = G.S;
  S.phase = 'action';
  sfx('door'); shake(4);
  hooks.toast('LE SLAYER EST ENTRÉ DANS LE HALL !', 'bad');
  S.pathT = 0;
}
// ---------- Mode debug ----------
// Lance directement le combat final, avec toute la horde débloquée.
export function debugArena(index = 0, level = 5) {
  startLevel(index);
  const S = G.S, h = S.hero;
  h.level = level;
  h.maxHp = h.hp = HERO.hp + (level - 1) * HERO.hpPerLevel;
  S.unlocked = DEMONS.length;
  for (const k of DEMONS) S.stock[k] = TYPES[k].cap;
  S.phase = 'action';
  summonBoss();
}
export function debugExhaust() { const h = G.S?.hero; if (h && !h.dead && h.state === 'fight') { h.hp = 0; exhaust(); } }
export function debugStock() { const S = G.S; if (!S) return; S.unlocked = DEMONS.length; for (const k of DEMONS) S.stock[k] = TYPES[k].cap; S.fissures = FISSURE_MAX; hooks.onCardsChange(); }
export function debugBossHeal() { const b = G.S?.boss; if (b) b.hp = b.maxHp; }

export function skipArrival() { if (G.S && G.S.phase === 'arrival') startAction(); }

export function updateHeroField() {
  const S = G.S, h = S.hero;
  const p = h;
  bfs(S.heroField, [[Math.floor(p.x / T), Math.floor(p.y / T)]], solidMob);
}

function updateHumans(dt) {
  const S = G.S, h = S.hero;
  for (const hu of S.humans) {
    hu.anim += dt * 4;
    if (hu.state === 'converting') {
      hu.convT -= dt;
      if (Math.random() < 0.3) part(hu.x, hu.y - 4, '#ff4a3d', 20, 0.4);
      if (hu.convT <= 0) {
        hu.dead = true;
        S.stats.converted++;
        // il marche seul jusqu'au grand pentacle
        spawnMob('possede', hu.x, hu.y, S.ritualSwarm);
        S.stats.sent--;
        hooks.stampBlood(hu.x, hu.y, 6, true);
        sfx('kill');
      }
      continue;
    }
    // menace : le slayer ou un démon trop proche
    hu.fleeT -= dt;
    if (hu.fleeT <= 0) {
      hu.fleeT = 0.3;
      const threats = [];
      if (!h.dead && S.phase === 'action' && dist(h, hu) < 45) threats.push(h);
      for (const m of S.mobs) if (!m.dead && Math.abs(m.x - hu.x) < 35 && Math.abs(m.y - hu.y) < 35) threats.push(m);
      if (threats.length) {
        let cx = 0, cy = 0; for (const t of threats) { cx += t.x; cy += t.y; }
        cx /= threats.length; cy /= threats.length;
        const dx = hu.x - cx, dy = hu.y - cy, l = Math.hypot(dx, dy) || 1;
        hu.tx = hu.x + dx / l * 30; hu.ty = hu.y + dy / l * 30;
        hu.state = 'flee';
      } else {
        hu.state = 'idle';
        hu.wanderT -= 0.3;
        if (hu.wanderT <= 0) {
          hu.wanderT = 2 + Math.random() * 4;
          hu.tx = hu.homeX + (Math.random() - 0.5) * 40; hu.ty = hu.homeY + (Math.random() - 0.5) * 30;
        }
      }
    }
    const dx = hu.tx - hu.x, dy = hu.ty - hu.y, l = Math.hypot(dx, dy);
    if (l > 2) {
      const sp = hu.state === 'flee' ? 22 : 6;
      move(hu, dx / l * sp * dt, dy / l * sp * dt, solidHero);
      hu.face = dx >= 0 ? 1 : -1;
      hu.moving = true;
    } else hu.moving = false;
  }
}

// Grille spatiale pour les collisions de la horde
let buckets = [];
function bucketIndex(x, y) {
  const L = G.L;
  return Math.min(L.h - 1, Math.max(0, Math.floor(y / T))) * L.w + Math.min(L.w - 1, Math.max(0, Math.floor(x / T)));
}

function updateMobs(dt) {
  const S = G.S, L = G.L, h = S.hero;
  if (buckets.length !== L.w * L.h) buckets = Array.from({ length: L.w * L.h }, () => []);
  for (const b of buckets) b.length = 0;
  const heroAlive = !h.dead && S.phase === 'action';
  const swarmSize = new Map();
  for (const m of S.mobs) if (!m.dead) swarmSize.set(m.swarm, (swarmSize.get(m.swarm) || 0) + 1);

  for (const m of S.mobs) {
    if (m.dead) continue;
    const tp = TYPES[m.type];
    const sw = S.swarms.get(m.swarm);
    m.cd -= dt; m.flash -= dt; m.lunge -= dt;
    const dx = h.x - m.x, dy = h.y - m.y, d = Math.hypot(dx, dy);
    m.losT -= dt;
    if (heroAlive && d < 110 && m.losT <= 0) { m.losT = 0.2 + Math.random() * 0.15; m.los = lineOfSight(m.x, m.y, h.x, h.y, solidMob) && lineOfSight(m.x, m.y, h.x, h.y); }
    if (d >= 110) m.los = false;

    // ordres : attaque, ou attente en embuscade
    let chase = false;
    if (m.type === 'possede') m.engaged = false;
    else if (heroAlive) {
      if (!sw || sw.order === 'attack') chase = true;
      else {
        if (m.engaged && d > DISENGAGE) m.engaged = false;
        if (!m.engaged && d < AGGRO && m.los) {
          for (const o of S.mobs) if (o.swarm === m.swarm && !o.dead) o.engaged = true; // tout l'essaim se réveille
        }
        chase = m.engaged;
      }
    } else m.engaged = false;

    // le boss : l'avatar du joueur, sans aucune autonomie
    if (m.type === 'boss') {
      if (m.stun > 0) {
        m.stun -= dt; m.moving = false;
        m.kx *= Math.exp(-6 * dt); m.ky *= Math.exp(-6 * dt);
        move(m, m.kx * dt, m.ky * dt, solidMob);
      } else if (m.dash) {
        m.dash.t -= dt;
        move(m, m.dash.vx * dt, m.dash.vy * dt, solidMob);
        part(m.x, m.y, '#ff4a3d', 20, 0.3);
        if (!m.dash.hit && heroAlive && d < m.r + h.r + 4 + (h.state === 'dome' ? DOME.r - h.r : 0)) {
          m.dash.hit = true;
          if (h.state === 'dome') { if (h.invuln <= 0) touchSlayer(); }
          else { move(h, m.dash.vx * 0.12, m.dash.vy * 0.12, solidHero); h.flash = 0.1; }
          m.dash.t = Math.min(m.dash.t, 0.05);
          shake(6); sfx('boom');
        }
        if (m.dash.t <= 0) m.dash = null;
      } else {
        const st = G.ui.stick, sl = Math.hypot(st.x, st.y);
        let vx = 0, vy = 0;
        if (sl > 0.15) { const k = Math.min(1, sl) / sl; vx = st.x * k * m.speed; vy = st.y * k * m.speed; }
        if (Math.abs(vx) > 0.5) m.face = vx > 0 ? 1 : -1;
        m.moving = !!(vx || vy);
        if (m.moving) { m.anim += dt * 9 * Math.min(1, sl); if (Math.random() < 0.25) part(m.x - m.face * 3, m.y, '#4f5a70', 12, 0.3); }
        m.kx *= Math.exp(-8 * dt); m.ky *= Math.exp(-8 * dt);
        move(m, (vx + m.kx) * dt, (vy + m.ky) * dt, solidMob);
      }
      buckets[bucketIndex(m.x, m.y)].push(m);
      continue;
    }

    let tx = null, ty = null;
    if (chase) {
      if (d < 14 || (d < 110 && m.los)) {
        const k = Math.min(1, d / 30) * 10;
        tx = h.x + Math.cos(m.flank) * k; ty = h.y + Math.sin(m.flank) * k;
      } else {
        const st = flowStep(S.heroField, m.x, m.y, solidMob);
        if (st) { tx = st.x + m.ox * 3; ty = st.y + m.oy * 3; }
      }
      if (m.type === 'cracheur' && d < tp.range && m.los) {
        tx = null;
        if (m.cd <= 0) {
          m.cd = tp.atkCd;
          S.bullets.push({ kind: 'spit', x: m.x, y: m.y - 4, vx: dx / d * 80, vy: dy / d * 80, dmg: tp.dmg, life: 1.2 });
          sfx('spit');
        }
      }
      if (m.type === 'kamikaze') {
        if (m.fuse < 0 && d < h.r + m.r + 6) m.fuse = 0.35;
        if (m.fuse >= 0) { m.fuse -= dt; tx = h.x; ty = h.y; if (m.fuse <= 0) { killMob(m, false); continue; } }
      }
      if (tp.dmg > 0 && m.type !== 'cracheur' && d < h.r + m.r + (m.type === 'boss' ? 5 : 1.5) && m.cd <= 0) {
        m.cd = tp.atkCd; m.lunge = 0.15;
        damageHero(tp.dmg, m.type === 'boss');
        if (m.type === 'boss') { S.fx.push({ kind: 'ring', x: m.x, y: m.y, r: 4, max: 22, life: 0.25, t: 0.25, c: '#eadbc8' }); shake(3); sfx('boom'); }
      }
    } else if (sw && sw.order === 'hold' && sw.field) {
      const n = swarmSize.get(m.swarm) || 1;
      const spread = 3 + Math.sqrt(n) * 4;
      const gx = sw.tx + m.ox * spread, gy = sw.ty + m.oy * spread;
      if (Math.hypot(gx - m.x, gy - m.y) > 3) {
        if (Math.hypot(sw.tx - m.x, sw.ty - m.y) < spread + 12) { tx = gx; ty = gy; }
        else { const st = flowStep(sw.field, m.x, m.y, solidMob); if (st) { tx = st.x + m.ox * 2; ty = st.y + m.oy * 2; } else { tx = gx; ty = gy; } }
      }
    }
    let vx = 0, vy = 0;
    if (tx !== null) {
      const ax = tx - m.x, ay = ty - m.y, al = Math.hypot(ax, ay) || 1;
      const sp = (m.fuse >= 0 ? m.speed * 1.8 : m.speed * (chase ? 1 : 1.15)) * (S.arena ? ARENA.mobSpeedMul : 1);
      if (al > 0.5) { vx = ax / al * sp; vy = ay / al * sp; }
    }
    if (Math.abs(vx) > 0.5) m.face = vx > 0 ? 1 : -1;
    else if (chase) m.face = dx > 0 ? 1 : -1;
    if (vx || vy) m.anim += dt * (2 + m.speed / 8);
    m.kx *= Math.exp(-8 * dt); m.ky *= Math.exp(-8 * dt);
    const ox = m.x, oy = m.y;
    move(m, (vx + m.kx) * dt, (vy + m.ky) * dt, solidMob);
    m.vx = (m.x - ox) / dt; m.vy = (m.y - oy) / dt;
    buckets[bucketIndex(m.x, m.y)].push(m);
  }

  // séparation : la horde se bouscule
  for (const a of S.mobs) {
    if (a.dead) continue;
    const cx = Math.floor(a.x / T), cy = Math.floor(a.y / T);
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const nx = cx + ox, ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
      for (const b of buckets[ny * L.w + nx]) {
        if (b.id <= a.id || b.dead) continue;
        const ddx = b.x - a.x, ddy = b.y - a.y, dd = Math.hypot(ddx, ddy) || 0.01;
        const ov = a.r + b.r - dd;
        if (ov <= 0) continue;
        const ma = TYPES[a.type].mass, mb = TYPES[b.type].mass;
        const ux = ddx / dd, uy = ddy / dd;
        move(a, -ux * ov * mb / (ma + mb) * 0.6, -uy * ov * mb / (ma + mb) * 0.6, solidMob);
        move(b, ux * ov * ma / (ma + mb) * 0.6, uy * ov * ma / (ma + mb) * 0.6, solidMob);
      }
    }
  }
  // le dôme de force repousse la horde (mais pas le boss)
  if (!h.dead && h.state === 'dome') {
    for (const m of S.mobs) {
      if (m.dead || m.type === 'boss') continue;
      const ddx = m.x - h.x, ddy = m.y - h.y, dd = Math.hypot(ddx, ddy) || 0.01;
      if (dd < DOME.r + m.r) move(m, ddx / dd * (DOME.r + m.r - dd), ddy / dd * (DOME.r + m.r - dd), solidMob);
    }
  }
  // le slayer fend la foule, mais un mastodonte le bloque
  else if (!h.dead && !h.dash) {
    for (const m of S.mobs) {
      if (m.dead || Math.abs(m.x - h.x) > 16 || Math.abs(m.y - h.y) > 16) continue;
      const ddx = m.x - h.x, ddy = m.y - h.y, dd = Math.hypot(ddx, ddy) || 0.01;
      const ov = h.r + m.r - dd;
      if (ov <= 0) continue;
      const mm = TYPES[m.type].mass, mh = 3;
      move(m, ddx / dd * ov * mh / (mh + mm), ddy / dd * ov * mh / (mh + mm), solidMob);
      move(h, -ddx / dd * ov * mm / (mh + mm), -ddy / dd * ov * mm / (mh + mm), solidHero);
    }
  }
  S.mobs = S.mobs.filter((m) => !m.dead);
}

function hitMobAt(x, y, extra = 1) {
  const L = G.L;
  const cx = Math.floor(x / T), cy = Math.floor(y / T);
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    const nx = cx + ox, ny = cy + oy;
    if (nx < 0 || ny < 0 || nx >= L.w || ny >= L.h) continue;
    for (const m of buckets[ny * L.w + nx]) {
      if (m.dead) continue;
      const my = m.type === 'boss' ? m.y - 8 : m.y - 3;
      if (Math.hypot(m.x - x, my - y) < m.r + extra) return m;
    }
  }
  return null;
}

function updateBullets(dt) {
  const S = G.S, h = S.hero, P = S.pentacle;
  for (const b of S.bullets) {
    b.life -= dt;
    if (b.kind === 'grenade') {
      b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      b.x = b.sx + (b.tx - b.sx) * k; b.y = b.sy + (b.ty - b.sy) * k - Math.sin(k * Math.PI) * 20;
      if (k >= 1) { b.life = 0; explode(b.tx, b.ty, WEAPONS.grenade, true); }
      continue;
    }
    const steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 3));
    for (let s = 0; s < steps && b.life > 0; s++) {
      b.x += b.vx * dt / steps; b.y += b.vy * dt / steps;
      const tx = Math.floor(b.x / T), ty = Math.floor(b.y / T);
      if (b.kind === 'spit') {
        if (!h.dead && Math.hypot(h.x - b.x, h.y - 4 - b.y) < h.r + 2) { damageHero(b.dmg, false); b.life = 0; hooks.stampBlood(b.x, b.y, 3); }
        else if (solidShot(tx, ty)) { b.life = 0; hooks.stampBlood(b.x, b.y, 2); }
        continue;
      }
      if (solidShot(tx, ty)) {
        const d = doorAt(tx, ty);
        if (d && !d.open) damageDoor(d, b.kind === 'bullet' ? b.dmg : b.kind === 'rocket' ? WEAPONS.rocket.dmg : 60);
        const bx = b.x - b.vx * dt / steps, by = b.y - b.vy * dt / steps;
        if (b.kind === 'rocket') explode(bx, by, WEAPONS.rocket, true);
        if (b.kind === 'plasma') explode(bx, by, WEAPONS.plasma, true);
        for (let i = 0; i < 2; i++) part(bx, by, '#98a4b8', 30, 0.2);
        b.life = 0; break;
      }
      let hit = hitMobAt(b.x, b.y, b.kind === 'bullet' ? 1 : 3);
      if (!hit) for (const p of S.portals) if (Math.hypot(p.x - b.x, p.y - b.y) < p.r) { hit = p; break; }
      if (!hit && !P.destroyed && !P.summoned && Math.hypot(P.x - b.x, P.y - b.y) < 10) hit = P;
      if (!hit) continue;
      if (b.kind === 'bullet') {
        if (hit === P) damagePentacleAt(b.x, b.y, 1, b.dmg);
        else if (hit.queue) damagePortal(hit, b.dmg);
        else damageMob(hit, b.dmg, b.vx * 0.06, b.vy * 0.06);
        b.life = 0;
      } else if (b.kind === 'rocket') { explode(b.x, b.y, WEAPONS.rocket, true); b.life = 0; }
      else if (b.kind === 'plasma' && (hit === P || hit.queue || hit.type === 'boss')) { explode(b.x, b.y, WEAPONS.plasma, true); b.life = 0; }
    }
    if (b.kind === 'plasma' && b.life > 0) {
      // le plasma grille tout ce qu'il frôle
      for (const m of S.mobs) if (!m.dead && Math.abs(m.x - b.x) < 14 && Math.hypot(m.x - b.x, m.y - b.y) < 12) damageMob(m, 400 * dt, 0, 0);
      if (b.life <= dt) explode(b.x, b.y, WEAPONS.plasma, true);
    }
    if (b.kind === 'rocket') part(b.x, b.y, Math.random() < 0.5 ? '#4f5a70' : '#ffb347', 10, 0.4);
  }
  S.bullets = S.bullets.filter((b) => b.life > 0);
}

function part(x, y, c, spd, life, blood = false) {
  const S = G.S;
  if (S.parts.length > 1200) return;
  const a = Math.random() * 6.28, v = spd * (0.3 + Math.random() * 0.7);
  S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, c, life: life * (0.5 + Math.random() * 0.5), blood });
}
export function shake(n) { G.S.shake = Math.max(G.S.shake, n); }

function unlockNext(reason) {
  const S = G.S;
  if (S.unlocked >= DEMONS.length) return;
  const k = DEMONS[S.unlocked++];
  S.stock[k] = TYPES[k].start;
  S.unlockT = UNLOCK_EVERY;
  sfx('unlock');
  hooks.toast(`Nouveau démon (grâce à ${reason}) : ${TYPES[k].name} !`, 'good');
  hooks.onCardsChange();
}

function endLevel(playerWon) {
  const S = G.S;
  S.over = playerWon ? 'win' : 'lose';
  setTimeout(() => hooks.onLevelEnd(playerWon), 1400);
}
