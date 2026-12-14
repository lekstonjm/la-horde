// Point d'entrée : branche la logique, le rendu et l'interface, puis lance la boucle.
import { G } from './state.js';
import { update, hooks, startLevel, placePortal, loadPortal, orderMove, orderAttack, selectAll, convertHuman, skipArrival, summonBoss } from './game.js';
import { buildSprites, render, stampBlood, stampCorpse, splat, bakeGib, followCam, mkCanvas } from './render.js';
import { goreHooks, buildGibSprites } from './gore.js';
import { buildCards, refreshHUD, toast, showOver, showTitle, onLevelLoaded, panKeys, resize } from './ui.js';

Object.assign(hooks, {
  toast, stampBlood, stampCorpse, onLevelLoaded,
  onCardsChange: buildCards,
  onLevelEnd: showOver,
});

Object.assign(goreHooks, { splat, bakeGib });

buildSprites();
buildGibSprites(mkCanvas);
showTitle();
resize();

const STEP = 1 / 60;
let acc = 0, last = performance.now(), hudT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  while (acc >= STEP) { update(STEP); acc -= STEP; }
  panKeys(dt);
  followCam(dt);
  hudT -= dt;
  if (hudT <= 0 && G.S) { hudT = 0.1; refreshHUD(); }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});

// Accès de débogage et de test automatisé
window.__horde = {
  G, startLevel, placePortal, loadPortal, orderMove, orderAttack, selectAll, convertHuman, skipArrival, summonBoss,
  sim(seconds) { for (let i = 0; i < seconds * 60; i++) update(STEP); },
};
