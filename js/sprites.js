// Sprites pixel art. Chaque sprite = liste de frames, chaque frame = lignes.
// Ils regardent vers la droite ; le moteur les retourne au besoin.
// Les lignes courtes sont complétées par du transparent ('.').

export const PAL = {
  k: '#050203', // contour
  d: '#1c0507', // ombre profonde
  m: '#3d0a0f', // chair démoniaque
  r: '#7d0f16', // rouge sombre
  R: '#c8161e', // rouge sang
  p: '#ff4a3d', // rouge incandescent (yeux, cœurs, plasma)
  w: '#eadbc8', // os, lames
  s: '#8e7f74', // ombre d'os
  g: '#4f5a70', // acier sombre
  G: '#98a4b8', // acier clair
  y: '#ffb347', // visière du slayer
  b: '#3f5f96', // blouse / tenue bleue
  B: '#8fb0dc', // blouse claire
  n: '#d9b49a', // peau humaine
  N: '#8f6f5f', // peau grise / cheveux
  W: '#e4ebf5', // blouse blanche
};

// Seconde frame d'un humanoïde : jambes rapprochées.
const step = (f, legs) => f.slice(0, f.length - legs.length).concat(legs);

const rampant = [
  '...kkkk',
  '..kmmmmkk',
  '.kmpmpmmgk',
  '.kgggmmmk',
  'kkrrrrrrk',
  'krkrrrrkrk',
  'kk.kk.kk.k',
];
const traqueur = [
  '....kkk',
  '...kmmpk',
  '..kkmmmgk',
  '.kgRRkkk',
  'kRRRRRRk',
  '.kgRRk',
  '.kRkkRk',
  'kRk..kRk',
  'kk....kk',
];
const kamikaze = [
  '...kkkk',
  '..kmmmmk',
  '..kmpmpk',
  '.kgkkkkgk',
  'kRRRRRRRRk',
  'kRgppppgRk',
  'kRpwwwwpRk',
  'kRgppppgRk',
  '.kRRRRRRk',
  '..kRkkRk',
  '..kk..kk',
];
const mastodonte = [
  '....kkkkkk',
  '...kgggggGk',
  '...kgpggpgk',
  '...kmmmmmmk',
  '.kkkkkkkkkkkk',
  'kGgggrrrrgggGk',
  'kgggkrRRrkgggk',
  'kgggrrRRrrgggk',
  'kggkrrrrrrkggk',
  'kmmkrrrrrrkmmk',
  '.kk.kgggggk.kk',
  '....kgk.kgk',
  '....kgk.kgk',
  '...kkkk.kkkk',
];
const cracheur = [
  '..kkkkk',
  '.kmmmmmkkkk',
  '.kmpmmkgggGk',
  '.kmmmmkkkpk',
  '..kmmmk..k',
  '..krrrk',
  '.krrrrrk',
  '.krgrrrk',
  '..krkrk',
  '..kk.kk',
];
const possede = [
  '..kkkk',
  '.kNNNNk',
  '.kpNpNk',
  '.kNNNNk',
  '..kkkkkkk',
  '.kbbbbNNk',
  '.kbrbbkkk',
  '.kbbrbk',
  '.kbbbbk',
  '..kNkNk',
  '..kk.kk',
];
const patient = [
  '..kkkk',
  '.kNNNNk',
  '.knknnk',
  '.knnnnk',
  '..kkkk',
  '.kBBBBk',
  'knBBBBnk',
  'knBBBBnk',
  '.kBBBBk',
  '..knkn',
  '..kkkk',
];
const staff = [
  '..kkkk',
  '.kNNNNk',
  '.knknnk',
  '.knnnnk',
  '..kkkk',
  '.kWWWWk',
  'knWbbWnk',
  'knWWWWnk',
  '.kWWWWk',
  '..kbkb',
  '..kkkk',
];
const visitor = [
  '..kkkk',
  '.kNNNNk',
  '.knknnk',
  '.knnnnk',
  '..kkkk',
  '.kggggk',
  'knggggnk',
  'knggggnk',
  '.kggggk',
  '..kgkg',
  '..kkkk',
];
const surgeonHuman = [
  '..kkkk',
  '.kbbbbk',
  '.knknnk',
  '.kBBBBk',
  '..kkkk',
  '.kbbbbk',
  'knbbbbnk',
  'knbbbbnk',
  '.kbbbbk',
  '..kbkb',
  '..kkkk',
];
const hero = [
  '...kkkk',
  '..kGGGGk',
  '..kGyyyk',
  '..kGGGGk',
  '.kkkkkkkk',
  'kgkGGGGkkkkkk',
  'kgkGgGGggggggk',
  'kgkGGGGkkkkkk',
  'kgkGGGGk',
  '.kkGgGGk',
  '..kGkkGk',
  '..kk..kk',
];
// Le boss : un démon-taureau en blouse d'acier, cornes d'os recourbées.
// 4 frames de marche (la queue est dessinée à part, animée par le moteur).
const surgeonTop = [
  '..kk..............kk',
  '.kwk..............kwk',
  '.kwsk............kswk',
  '..kwsk..kkkkkk..kswk',
  '...kwwwkGGGGGGkwwwk',
  '....kkkkGpGGpGkkkk',
  '.......kgGGGGgk',
  '.......kkRwwRkk',
  '.....kkkkkkkkkkkk',
  '....kGgkrrrrrrkgGk',
  '...kGgkrrRRRRrrkgGk',
  '...kGkkrRppppRrkkGk',
  '...kGk.krRppRrk.kGk',
  '...kwk.krrRRrrk.kwk',
  '...kwk.krrrrrrk.kwk',
  '..kwwk.kggggggk.kwwk',
  '..kw.k.kgkkkkgk.k.wk',
  '..k..k.kgk..kgk.k..k',
];
const surgeon = surgeonTop.concat(['.......kgk..kgk', '......kgk....kgk', '.....kkkk....kkkk']);
const surgeonPass = surgeonTop.concat(['.......kgk..kgk', '.......kgk..kgk', '......kkkk..kkkk']);
const surgeonLiftR = surgeonTop.concat(['.......kgk..kgk', '.......kgk.kkkk', '......kkkk']);
const surgeonLiftL = surgeonTop.concat(['.......kgk..kgk', '......kkkk.kgk', '............kkkk']);

export const SPRITES = {
  rampant: [rampant, step(rampant, ['.krkrrkrk', '.kk.kkk.k'])],
  traqueur: [traqueur, step(traqueur, ['.kRRRRk', '..kRRk', '..kRkk', '..kRk', '..kkk'])],
  kamikaze: [kamikaze, step(kamikaze, ['...kRRk', '...kkkk'])],
  mastodonte: [mastodonte, step(mastodonte, ['.....kgkgk', '.....kgkgk', '....kkkkkk'])],
  cracheur: [cracheur, step(cracheur, ['...krk', '...kkk'])],
  possede: [possede, step(possede, ['...kNk', '...kkk'])],
  patient: [patient, step(patient, ['...knk', '...kkk'])],
  staff: [staff, step(staff, ['...kbk', '...kkk'])],
  visitor: [visitor, step(visitor, ['...kgk', '...kkk'])],
  surgeonHuman: [surgeonHuman, step(surgeonHuman, ['...kbk', '...kkk'])],
  hero: [hero, step(hero, ['...kGGk', '...kkkk'])],
  surgeon: [surgeonPass, surgeonLiftR, surgeon, surgeonLiftL],
};

export function spriteSize(frames) {
  let w = 0;
  for (const f of frames) for (const l of f) w = Math.max(w, l.length);
  return { w, h: Math.max(...frames.map((f) => f.length)) };
}
