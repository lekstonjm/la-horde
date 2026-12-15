// =====================================================================
//  Interface : HUD, cartes de démons, stick du boss, entrées.
// =====================================================================
import { VW, VH, T, DEMONS, TYPES, FISSURE_MAX, MAX_PORTALS, RITUAL, WEAPONS, xpNeed, ARENA } from './config.js';
import { G } from './state.js';
import { LEVELS } from './levels.js';
import {
  startLevel, placePortal, loadPortal, portalAt, humanAt, convertHuman, bossSkill, skipArrival, canPlacePortal,
  debugArena, debugExhaust, debugStock, debugBossHeal,
} from './game.js';
import { canvas, SPR, mkCanvas, centerOn, clampCam, miniRect, renderLevel, setZoom, toWorld as camToWorld } from './render.js';
import { initAudio, toggleMute } from './audio.js';

const $ = (id) => document.getElementById(id);

// ---------- Cartes de démons ----------
const iconCache = {};
function iconURL(key) {
  if (iconCache[key]) return iconCache[key];
  const s = SPR[key], sc = 3;
  const [c, x] = mkCanvas(s.w * sc, s.h * sc);
  x.drawImage(s.right[0], 0, 0, s.w * sc, s.h * sc);
  return (iconCache[key] = c.toDataURL());
}

export function buildCards() {
  const S = G.S, el = $('cards');
  el.innerHTML = '';
  DEMONS.forEach((k, i) => {
    const b = document.createElement('button');
    b.className = 'card';
    b.dataset.type = k;
    if (i < S.unlocked) {
      const tp = TYPES[k];
      b.innerHTML = `<img src="${iconURL(k)}" alt=""><span class="nm">${tp.name}</span><span class="cnt"></span><span class="gauge"><i></i></span><span class="key">${i + 1}</span>`;
      b.title = `${tp.name} — ${tp.desc} (par paquets de ${tp.batch})`;
      b.addEventListener('click', () => { initAudio(); selectType(k); });
    } else {
      b.classList.add('locked');
      b.innerHTML = '<span class="q">?</span><span class="nm">verrouillé</span>';
      b.disabled = true;
    }
    el.appendChild(b);
  });
  $('boss-cmds').classList.toggle('hidden', !S.boss);
  refreshHUD();
}

function selectType(k) {
  const S = G.S;
  if (!S || DEMONS.indexOf(k) >= S.unlocked) return;
  G.ui.portalType = k;
  refreshHUD();
}

// ---------- HUD ----------
export function refreshHUD() {
  const S = G.S;
  if (!S) return;
  const h = S.hero;
  $('lvl-name').textContent = G.L.name;
  $('hero-lvl').textContent = `SLAYER NIV ${h.level}`;
  $('hero-hp').style.width = `${Math.max(0, h.dead ? 0 : h.hp / h.maxHp) * 100}%`;
  $('hero-xp').style.width = `${(h.xp / xpNeed(h.level)) * 100}%`;
  $('hero-weapons').textContent = Object.values(WEAPONS).filter((w) => h.level >= w.level).map((w) => w.name).join(' · ');
  if (S.arena) {
    $('lives-label').textContent = 'COUPS';
    $('lives').textContent = '◆'.repeat(S.touches) + '◇'.repeat(Math.max(0, ARENA.touches - S.touches));
  } else {
    $('lives-label').textContent = 'ÉPUISÉ';
    $('lives').textContent = S.exhausts + '×';
  }
  const P = S.pentacle;
  $('ritual').textContent = P.destroyed ? 'BRISÉ' : S.arena ? `PHASE ${S.arenaPhase}` : `${P.souls}/${RITUAL.souls}${P.enRoute ? ` (+${P.enRoute})` : ''}`;
  let f = '';
  for (let i = 0; i < FISSURE_MAX; i++) f += i < S.fissures ? '◆' : '◇';
  $('fissures').textContent = f;
  $('portal-count').textContent = `${S.portals.length}/${MAX_PORTALS}`;
  $('clock').textContent = S.unlocked < DEMONS.length ? `démon suivant ${Math.max(0, Math.ceil(S.unlockT))}s` : 'horde complète';
  for (const b of $('cards').children) {
    const k = b.dataset.type;
    b.classList.toggle('sel', k === G.ui.portalType);
    if (b.classList.contains('locked')) continue;
    const tp = TYPES[k];
    b.querySelector('.cnt').textContent = `${Math.floor(S.stock[k])}/${tp.cap}`;
    b.querySelector('.gauge i').style.width = `${(S.stock[k] / tp.cap) * 100}%`;
    b.classList.toggle('empty', S.stock[k] < 1);
  }
  const arena = !!(S.arena && S.boss);
  $('boss-cmds').classList.toggle('hidden', !arena);
  $('stick').classList.toggle('hidden', !arena);
  $('btn-charge').classList.toggle('hidden', !arena);
  $('debug-panel').classList.toggle('hidden', !G.debug);
  if (arena) {
    const cd = Math.max(0, S.boss.cds.charge || 0, S.boss.stun || 0);
    $('btn-charge').classList.toggle('cd', cd > 0);
    $('btn-charge').classList.toggle('ready', cd <= 0 && S.hero.state === 'dome');
    $('btn-charge').querySelector('small').textContent = cd > 0 ? `${cd.toFixed(1)}s` : 'R / ESPACE';
    $('boss-hp').style.width = `${(S.boss.hp / S.boss.maxHp) * 100}%`;
  }
  // bandeau d'arrivée
  $('banner').classList.toggle('hidden', S.phase !== 'arrival');
  if (S.phase === 'arrival') $('banner-text').textContent = `LE SLAYER ARRIVE DANS ${Math.ceil(S.arrivalT)}s`;
  $('hint').textContent = hintText();
}

function hintText() {
  const S = G.S;
  if (S.arena && S.hero.state === 'dome') return `LE SLAYER EST SOUS SON DÔME : frappe-le avec le boss (CHARGE !) avant qu'il ne récupère. Coup ${S.touches + 1}/${ARENA.touches}.`;
  if (S.arena && S.hero.state === 'retreat') return 'Le slayer est épuisé et court s\'abriter : suis-le avec le boss !';
  if (S.arena) return 'COMBAT FINAL : stick = déplacer le boss (abrite-toi derrière les murs, esquive les zones rouges) · portails pour épuiser le slayer · CHARGE dans son dôme.';
  return `Touche le sol : portail de ${TYPES[G.ui.portalType].name.toLowerCase()}s · touche un portail pour le remplir · touche un humain pour le convertir (il rejoint le grand pentacle).`;
}

let toastBox = null;
export function toast(msg, kind = '') {
  toastBox = toastBox || $('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = msg;
  toastBox.appendChild(el);
  while (toastBox.children.length > 4) toastBox.firstChild.remove();
  setTimeout(() => el.remove(), 3000);
}

// ---------- Entrées ----------
const ptr = { down: false, id: null, sx: 0, sy: 0, lx: 0, ly: 0, button: 0, type: 'mouse', drag: null, mini: false };

function toView(e) {
  const r = canvas.getBoundingClientRect();
  if (rotated) return { x: (e.clientY - r.top) / r.height * VW, y: (r.right - e.clientX) / r.width * VH };
  return { x: (e.clientX - r.left) / r.width * VW, y: (e.clientY - r.top) / r.height * VH };
}
const toWorld = (v) => camToWorld(v.x, v.y);
// pointeurs actifs (pour le pincement à deux doigts)
const touches = new Map();
let pinch = null;
function stopFollow() { if (G.cam.follow) { G.cam.follow = false; refreshCamButtons(); } }
export function refreshCamButtons() {
  $('cmd-center').classList.toggle('on', !!G.cam.follow);
  $('cmd-zoom').querySelector('small').textContent = 'ZOOM ×' + G.cam.z;
}
function zoomStep(dir, sx, sy) { setZoom(G.cam.z + dir, sx, sy); refreshCamButtons(); }
function inMini(v) { const r = miniRect(); return v.x >= r.x && v.x < r.x + r.w && v.y >= r.y && v.y < r.y + r.h; }
function miniJump(v) { const r = miniRect(); G.cam.follow = false; centerOn((v.x - r.x) * T, (v.y - r.y) * T); }

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  initAudio();
  if (!G.S || G.S.over || G.S.paused) return;
  canvas.setPointerCapture(e.pointerId);
  const v = toView(e);
  touches.set(e.pointerId, v);
  if (touches.size === 2) { // deux doigts : pincement / déplacement, on annule le geste en cours
    const [a, b] = [...touches.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    ptr.down = false;
    return;
  }
  if (touches.size > 2) return;
  Object.assign(ptr, { down: true, id: e.pointerId, sx: v.x, sy: v.y, lx: v.x, ly: v.y, button: e.button, type: e.pointerType, drag: null, mini: inMini(v) });
  if (ptr.mini) miniJump(v);
});
canvas.addEventListener('pointermove', (e) => {
  if (!G.S) return;
  const v = toView(e);
  if (touches.has(e.pointerId)) touches.set(e.pointerId, v);
  if (pinch && touches.size >= 2) {
    const [a, b] = [...touches.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    stopFollow();
    G.cam.x -= (mx - pinch.mx) / G.cam.z; G.cam.y -= (my - pinch.my) / G.cam.z; clampCam();
    pinch.mx = mx; pinch.my = my;
    if (d > pinch.d * 1.4 && G.cam.z < 3) { zoomStep(1, mx, my); pinch.d = d; }
    else if (d < pinch.d / 1.4 && G.cam.z > 1) { zoomStep(-1, mx, my); pinch.d = d; }
    return;
  }
  if (e.pointerType === 'mouse') {
    G.ui.hover = toWorld(v);
    G.ui.placeOk = !canPlacePortal(G.ui.hover.x, G.ui.hover.y);
  }
  if (!ptr.down || e.pointerId !== ptr.id) return;
  if (ptr.mini) { miniJump(v); return; }
  if (!ptr.drag && Math.hypot(v.x - ptr.sx, v.y - ptr.sy) > 5) ptr.drag = 'pan';
  if (ptr.drag === 'pan') {
    stopFollow();
    G.cam.x -= (v.x - ptr.lx) / G.cam.z; G.cam.y -= (v.y - ptr.ly) / G.cam.z; clampCam();
  }
  ptr.lx = v.x; ptr.ly = v.y;
});
canvas.addEventListener('pointerleave', () => { G.ui.hover = null; });
const endPointer = (e) => {
  touches.delete(e.pointerId);
  if (touches.size < 2) pinch = null;
  if (!ptr.down || e.pointerId !== ptr.id) return;
  ptr.down = false;
  if (!G.S || ptr.mini) return;
  if (!ptr.drag && !(ptr.type === 'mouse' && ptr.button !== 0)) tap(toWorld(toView(e)));
  refreshHUD();
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => { touches.delete(e.pointerId); pinch = null; ptr.down = false; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (!G.S) return;
  const v = toView(e);
  zoomStep(e.deltaY < 0 ? 1 : -1, v.x, v.y);
}, { passive: false });

// Un toucher : convertir un humain, remplir un portail, ou en ouvrir un.
function tap(w) {
  const hu = humanAt(w.x, w.y);
  if (hu) { convertHuman(hu); return; }
  const p = portalAt(w.x, w.y);
  if (p) { loadPortal(p, G.ui.portalType); return; }
  const np = placePortal(w.x, w.y);
  if (np) loadPortal(np, G.ui.portalType);
}

// ---------- Stick du boss (main droite) ----------
const stickEl = $('stick'), knob = $('stick-knob');
let stickId = null;
function stickUpdate(e) {
  const r = stickEl.getBoundingClientRect();
  let dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
  if (rotated) [dx, dy] = [dy, -dx]; // le jeu est pivoté de 90°
  const R = r.width / 2;
  let x = dx / R, y = dy / R;
  const l = Math.hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  G.ui.stick.x = x; G.ui.stick.y = y;
  const kr = stickEl.offsetWidth / 2;
  knob.style.transform = `translate(${x * kr * 0.6}px, ${y * kr * 0.6}px)`;
  if (l > 0.2 && !G.cam.follow) { G.cam.follow = true; refreshCamButtons(); }
}
function stickRelease() {
  stickId = null; G.ui.stick.x = G.ui.stick.y = 0; knob.style.transform = '';
}
stickEl.addEventListener('pointerdown', (e) => {
  e.preventDefault(); initAudio();
  stickId = e.pointerId; stickEl.setPointerCapture(e.pointerId); stickUpdate(e);
});
stickEl.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) stickUpdate(e); });
stickEl.addEventListener('pointerup', (e) => { if (e.pointerId === stickId) stickRelease(); });
stickEl.addEventListener('pointercancel', (e) => { if (e.pointerId === stickId) stickRelease(); });
$('btn-charge').addEventListener('pointerdown', (e) => { e.preventDefault(); initAudio(); if (G.S && !G.S.paused) { bossSkill('charge'); refreshHUD(); } });

// clavier
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (!G.S || G.S.over) return;
  const k = e.key.toLowerCase();
  keys.add(k);
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= 5) selectType(DEMONS[n - 1]);
  if (k === 'c') toggleFollow();
  if (k === ' ' || k === 'r') { e.preventDefault(); if (G.S.arena) bossSkill('charge'); else if (k === ' ') toggleFollow(); }
  if (k === '+' || k === '=') zoomStep(1);
  if (k === '-') zoomStep(-1);
  if (k === 'p') togglePause();
  if (k === 'enter') skipArrival();
  refreshHUD();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
const KL = ['arrowleft', 'a', 'q'], KR = ['arrowright', 'd'], KU = ['arrowup', 'w', 'z'], KD = ['arrowdown', 's'];
const held = (list) => list.some((k) => keys.has(k));
export function panKeys(dt) {
  if (!G.S) return;
  // dans l'arène, le clavier pilote le boss
  if (G.S.arena && G.S.boss) {
    if (stickId !== null) return;
    const x = (held(KR) ? 1 : 0) - (held(KL) ? 1 : 0), y = (held(KD) ? 1 : 0) - (held(KU) ? 1 : 0);
    const l = Math.hypot(x, y) || 1;
    G.ui.stick.x = x / l; G.ui.stick.y = y / l;
    if ((x || y) && !G.cam.follow) { G.cam.follow = true; refreshCamButtons(); }
    return;
  }
  const sp = 220 * dt / G.cam.z;
  if (['arrowleft', 'a', 'q', 'arrowright', 'd', 'arrowup', 'w', 'z', 'arrowdown', 's'].some((k) => keys.has(k))) stopFollow();
  if (keys.has('arrowleft') || keys.has('a') || keys.has('q')) G.cam.x -= sp;
  if (keys.has('arrowright') || keys.has('d')) G.cam.x += sp;
  if (keys.has('arrowup') || keys.has('w') || keys.has('z')) G.cam.y -= sp;
  if (keys.has('arrowdown') || keys.has('s')) G.cam.y += sp;
  clampCam();
}

function centerOnHero() {
  const S = G.S, h = S.hero;
  centerOn(h.x, h.y);
}
// ◎ : caméra qui suit le slayer (un déplacement manuel la libère)
function toggleFollow() {
  G.cam.follow = !G.cam.follow;
  if (G.cam.follow) centerOnHero();
  refreshCamButtons();
}

// ---------- Boutons ----------
const on = (id, fn) => $(id).addEventListener('click', () => { initAudio(); if (G.S) { fn(); refreshHUD(); } });
on('cmd-center', toggleFollow);
on('cmd-zoom', () => { setZoom(G.cam.z >= 3 ? 1 : G.cam.z + 1); refreshCamButtons(); });
on('dbg-exhaust', debugExhaust);
on('dbg-stock', debugStock);
on('dbg-heal', debugBossHeal);
on('btn-release', skipArrival);

export function togglePause(force) {
  const S = G.S;
  if (!S || S.over) return;
  S.paused = force !== undefined ? force : !S.paused;
  $('screen-pause').classList.toggle('hidden', !S.paused);
}
$('btn-pause').addEventListener('click', () => togglePause());
$('btn-resume').addEventListener('click', () => togglePause(false));
$('btn-quit').addEventListener('click', () => { togglePause(false); G.S = null; showTitle(); });
$('btn-mute').addEventListener('click', (e) => { e.currentTarget.textContent = toggleMute() ? 'SON : NON' : 'SON : OUI'; });
document.addEventListener('visibilitychange', () => { if (document.hidden) togglePause(true); });

// ---------- Écrans ----------
export function showTitle() {
  $('screen-over').classList.add('hidden');
  $('screen-title').classList.remove('hidden');
  const list = $('level-list');
  list.innerHTML = '';
  LEVELS.forEach((lv, i) => {
    const b = document.createElement('button');
    b.className = 'level' + (lv.ready ? '' : ' soon');
    b.disabled = !lv.ready;
    b.innerHTML = `<b>${i + 1}. ${lv.name}</b><small>${lv.desc}</small>`;
    b.addEventListener('click', () => launch(i));
    list.appendChild(b);
  });
}

let debugLevel = 5;
$('btn-debug-level').addEventListener('click', (e) => {
  debugLevel = debugLevel >= 9 ? 1 : debugLevel + 1;
  e.currentTarget.textContent = `SLAYER NIV ${debugLevel}`;
});
$('btn-debug-arena').addEventListener('click', () => {
  initAudio(); lockLandscape();
  G.debug = true;
  $('screen-title').classList.add('hidden');
  $('screen-over').classList.add('hidden');
  debugArena(0, debugLevel);
  resize();
});

export function launch(i) {
  initAudio();
  lockLandscape();
  G.debug = false;
  $('screen-title').classList.add('hidden');
  $('screen-over').classList.add('hidden');
  startLevel(i);
  resize();
}

export function onLevelLoaded() {
  renderLevel();
  G.cam.follow = false;
  const S = G.S;
  if (S.arena && S.boss) { if (G.cam.z > 2) G.cam.z = 2; G.cam.follow = true; centerOn(S.boss.x, S.boss.y); }
  else centerOn(S.hero.x + 40 * (3 - G.cam.z) + 20, S.hero.y);
  refreshCamButtons();
}

export function showOver(playerWon) {
  const S = G.S;
  const m = Math.floor(S.t / 60), s = Math.floor(S.t % 60);
  $('over-title').textContent = playerWon ? 'LE SLAYER EST TOMBÉ' : S.arena ? 'LE BOSS EST TERRASSÉ' : 'LE SLAYER S\'EST ÉCHAPPÉ';
  $('over-title').className = playerWon ? 'win' : 'lose';
  $('over-sub').textContent = playerWon
    ? `Frappé ${ARENA.touches} fois dans son dôme. ${LEVELS[G.levelIndex].name} appartient désormais aux démons.`
    : S.arena ? 'Le slayer a abattu ton boss dans l\'arène.' : 'Il a brisé le grand pentacle avant le rituel et franchi la sortie.';
  $('over-stats').innerHTML = `
    Durée : ${m}m${String(s).padStart(2, '0')}s<br>
    Niveau du slayer : ${S.hero.level}<br>
    Démons envoyés : ${S.stats.sent} · massacrés : ${S.stats.slain}<br>
    Humains convertis : ${S.stats.converted} · âmes sacrifiées : ${S.pentacle.souls}<br>
    Portes enfoncées : ${S.stats.doorsBroken} · portails détruits : ${S.stats.portalsBroken}<br>
    Slayer épuisé : ${S.exhausts} fois${S.arena ? ` · coups dans le dôme : ${S.touches}/${ARENA.touches}` : ""}`;
  const next = LEVELS[G.levelIndex + 1];
  $('btn-next').classList.toggle('hidden', !playerWon || !next);
  if (next) { $('btn-next').disabled = !next.ready; $('btn-next').textContent = next.ready ? `NIVEAU SUIVANT : ${next.name}` : `${next.name} : BIENTÔT`; }
  $('screen-over').classList.remove('hidden');
}
$('btn-again').addEventListener('click', () => { if (G.debug) $('btn-debug-arena').click(); else launch(G.levelIndex); });
$('btn-next').addEventListener('click', () => launch(G.levelIndex + 1));
$('btn-menu').addEventListener('click', () => { G.S = null; showTitle(); });
$('btn-help').addEventListener('click', () => $('screen-help').classList.remove('hidden'));
$('btn-help2').addEventListener('click', () => { togglePause(true); $('screen-help').classList.remove('hidden'); });
$('btn-help-close').addEventListener('click', () => $('screen-help').classList.add('hidden'));

// ---------- Mise à l'échelle ----------
// Paysage forcé : en portrait sur un écran tactile, le jeu est pivoté de 90°.
let rotated = false;
const coarse = window.matchMedia('(pointer: coarse)');
function applyOrientation() {
  const w = window.innerWidth, h = window.innerHeight;
  rotated = coarse.matches && h > w;
  document.body.classList.toggle('rotated', rotated);
  document.documentElement.style.setProperty('--rot-w', `${h}px`);
  document.documentElement.style.setProperty('--rot-h', `${w}px`);
}
// Sur Android, plein écran + verrouillage paysage au lancement d'une partie
function lockLandscape() {
  if (!coarse.matches) return;
  const el = document.documentElement;
  const lock = () => screen.orientation?.lock?.('landscape').catch(() => {});
  if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(lock, () => {});
  else lock();
}

export function resize() {
  applyOrientation();
  const stage = $('stage');
  const aw = stage.clientWidth, ah = stage.clientHeight;
  let sc = Math.min(aw / VW, ah / VH);
  if (sc >= 2) sc = Math.floor(sc * 2) / 2;
  canvas.style.width = `${Math.floor(VW * sc)}px`;
  canvas.style.height = `${Math.floor(VH * sc)}px`;
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

// Installation PWA
let installEvt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; $('btn-install').classList.remove('hidden'); });
$('btn-install').addEventListener('click', async () => { if (!installEvt) return; installEvt.prompt(); await installEvt.userChoice; installEvt = null; $('btn-install').classList.add('hidden'); });
