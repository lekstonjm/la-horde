// =====================================================================
//  Niveaux. Chaque niveau est construit pièce par pièce avec quelques
//  outils (carve = creuser une zone, wall = monter un mur, door = porte
//  blindée que le slayer doit casser, furn = mobilier...).
//  Coordonnées en tuiles (1 tuile = 10 px).
// =====================================================================

export const FLOOR = 0, WALL = 1, DOOR = 2, FURN = 3, EXIT = 4;

// Mobilier (bloquant) et décor (non bloquant)
export const DECO = {
  NONE: 0, BED: 1, TABLE: 2, DESK: 3, CABINET: 4, OPTABLE: 5, DRAWER: 6, COUNTER: 7, STRETCHER: 8,
  SCANNER: 9, AMBULANCE: 10, GLASS: 11,
  CHAIR: 20, TILE_WHITE: 21, GRATE: 22, CABLE: 23, HAZARD: 24,
};

function makeBuilder(w, h) {
  const grid = new Uint8Array(w * h).fill(WALL);
  const deco = new Uint8Array(w * h);
  const L = { w, h, grid, deco, doors: [], humans: [], medkits: [], lights: [], labels: [], exit: [] };
  const set = (x, y, v, d = DECO.NONE) => { if (x >= 0 && y >= 0 && x < w && y < h) { grid[y * w + x] = v; deco[y * w + x] = d; } };
  const B = {
    L,
    carve(x0, y0, x1, y1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, FLOOR); },
    wall(x0, y0, x1, y1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, WALL); },
    furn(x0, y0, x1, y1, kind) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, FURN, kind); },
    decor(x0, y0, x1, y1, kind) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (grid[y * w + x] === FLOOR) deco[y * w + x] = kind; } },
    // Porte blindée : le slayer doit la détruire. Les démons, eux, passent par les conduits.
    door(x0, y0, x1, y1, hp = 300, name = '') {
      const tiles = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { set(x, y, DOOR); tiles.push([x, y]); }
      L.doors.push({ id: L.doors.length, tiles, hp, maxHp: hp, name, open: false, vertical: x0 === x1 && y1 > y0 });
    },
    exit(x0, y0, x1, y1) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { set(x, y, EXIT); L.exit.push([x, y]); } },
    human(x, y, kind = 'patient') { L.humans.push({ x: x * 10 + 5, y: y * 10 + 5, kind }); },
    medkit(x, y) { L.medkits.push({ x: x * 10 + 5, y: y * 10 + 5 }); },
    light(x, y) { L.lights.push({ x: x * 10 + 5, y: y * 10 + 5 }); },
    label(x, y, text) { L.labels.push({ x: x * 10, y: y * 10, text }); },
  };
  return B;
}

// ---------------------------------------------------------------------
//  NIVEAU 1 : L'HÔPITAL
//  Le slayer entre par le hall (à gauche) et doit sortir par les urgences
//  (à droite). Le grand pentacle est gravé dans la morgue.
// ---------------------------------------------------------------------
function hospital() {
  const B = makeBuilder(96, 56);
  const L = B.L;
  Object.assign(L, {
    id: 'hospital', name: "L'HÔPITAL",
    boss: { name: 'LE CHIRURGIEN', sprite: 'surgeon' },
    colors: {
      bg: '#050814', floorA: '#0b1328', floorB: '#0d162e', grout: '#060a18', speck: '#16223f',
      wall: '#141d38', wallTop: '#26355f', wallEdge: '#3b4c80', wallDark: '#070b17',
      furn: '#3a4668', furnTop: '#56648c', sheet: '#8696bb', steel: '#5b6577', light: 'rgba(200,22,30,',
    },
  });

  // --- Hall d'accueil (départ du slayer) -----------------------------
  B.carve(2, 20, 21, 36);
  B.furn(1, 26, 1, 30, DECO.GLASS);                 // portes vitrées de l'entrée
  B.furn(8, 23, 15, 24, DECO.DESK);                  // comptoir d'accueil
  for (let x = 5; x <= 18; x += 2) for (const y of [30, 31, 33, 34]) B.decor(x, y, x, y, DECO.CHAIR);
  B.label(3, 21, 'HALL');
  B.human(11, 22, 'staff'); B.human(6, 27, 'visitor'); B.human(16, 32, 'patient'); B.human(19, 26, 'visitor');
  B.medkit(20, 35);
  B.light(2, 20); B.light(21, 20);
  L.start = { x: 4 * 10 + 5, y: 28 * 10 + 5 };

  // --- Couloir des chambres (nord-ouest) -----------------------------
  B.carve(10, 16, 12, 19);
  B.door(10, 17, 12, 17, 500, 'Chambres');
  B.carve(3, 13, 44, 15);
  B.label(4, 14, 'CHAMBRES');
  for (let k = 0; k < 5; k++) {
    const x0 = 3 + k * 9;
    B.carve(x0, 2, x0 + 6, 10);
    B.carve(x0 + 3, 11, x0 + 4, 12);
    B.furn(x0 + 1, 3, x0 + 2, 5, DECO.BED);
    B.furn(x0 + 4, 3, x0 + 5, 5, DECO.BED);
    B.furn(x0 + 6, 9, x0 + 6, 10, DECO.CABINET);
    B.human(x0 + 2, 7, 'patient');
    if (k % 2 === 0) B.human(x0 + 5, 8, 'patient');
  }
  B.medkit(33, 9);
  B.light(20, 13); B.light(38, 13);

  // --- Salles d'examen (nord-est) -----------------------------------
  B.carve(45, 13, 46, 15);
  B.door(46, 13, 46, 15, 500, 'Examens');
  B.carve(47, 2, 66, 16);
  for (const x of [52, 57, 62]) B.wall(x, 2, x, 6);
  for (const x of [52, 61]) B.wall(x, 12, x, 16);
  for (const x of [49, 54, 59, 64]) B.furn(x, 3, x + 1, 4, DECO.TABLE);
  for (const x of [48, 53, 63]) B.furn(x, 14, x + 1, 15, DECO.TABLE);
  B.furn(66, 7, 66, 11, DECO.CABINET);
  B.decor(47, 7, 65, 11, DECO.TILE_WHITE);
  B.label(48, 9, 'EXAMENS');
  B.human(50, 6, 'staff'); B.human(60, 13, 'patient'); B.human(65, 6, 'staff');
  B.light(47, 8); B.light(65, 8);

  // --- Cantine (centre) ------------------------------------------------
  B.carve(56, 17, 58, 20);
  B.door(56, 18, 58, 18, 500, 'Cantine');
  B.carve(30, 21, 62, 36);
  B.furn(31, 22, 46, 22, DECO.COUNTER);
  for (let tx = 33; tx <= 58; tx += 5) for (let ty = 25; ty <= 34; ty += 4) B.furn(tx, ty, tx + 2, ty, DECO.TABLE);
  B.label(31, 35, 'CANTINE');
  B.human(35, 24, 'staff'); B.human(40, 27, 'visitor'); B.human(48, 31, 'patient');
  B.human(53, 23, 'visitor'); B.human(44, 35, 'patient'); B.human(60, 31, 'staff');
  B.medkit(31, 35);
  B.light(30, 21); B.light(62, 36);

  // --- Pharmacie (accessible par la cantine seulement) ---------------
  B.carve(24, 24, 28, 32);
  B.carve(29, 27, 29, 29);
  B.furn(24, 24, 24, 32, DECO.CABINET);
  B.furn(26, 24, 28, 24, DECO.CABINET);
  B.label(25, 31, 'PHARMA');
  B.human(26, 28, 'staff');
  B.medkit(27, 30);

  // --- Bloc opératoire (est) -----------------------------------------
  B.carve(63, 27, 65, 29);
  B.door(64, 27, 64, 29, 600, 'Bloc');
  B.carve(66, 19, 84, 36);
  B.wall(70, 19, 70, 36);                   // mur du couloir de stérilisation
  B.carve(70, 22, 70, 23); B.carve(70, 32, 70, 33);
  B.wall(71, 27, 84, 28);                   // séparation des deux salles
  B.decor(71, 19, 84, 26, DECO.TILE_WHITE);
  B.decor(71, 29, 84, 36, DECO.TILE_WHITE);
  B.furn(76, 22, 78, 23, DECO.OPTABLE);
  B.furn(76, 32, 78, 33, DECO.OPTABLE);
  B.furn(84, 20, 84, 25, DECO.CABINET);
  B.label(67, 20, 'BLOC');
  B.human(73, 21, 'surgeon'); B.human(81, 24, 'staff'); B.human(74, 34, 'surgeon');
  B.light(66, 19); B.light(84, 36);

  // --- Morgue (sud-est) : le grand pentacle --------------------------
  B.carve(77, 37, 79, 39);
  B.door(77, 38, 79, 38, 700, 'Morgue');
  B.carve(52, 40, 84, 52);
  B.furn(53, 40, 72, 40, DECO.DRAWER);
  B.furn(52, 41, 52, 43, DECO.DRAWER);
  B.furn(52, 49, 52, 52, DECO.DRAWER);
  B.furn(56, 50, 58, 51, DECO.STRETCHER);
  B.furn(74, 50, 76, 51, DECO.STRETCHER);
  B.decor(60, 43, 72, 51, DECO.GRATE);
  B.label(53, 51, 'MORGUE');
  L.pentacle = { x: 66 * 10 + 5, y: 47 * 10 };
  B.light(53, 42); B.light(83, 42);

  // --- Urgences (est) : la sortie --------------------------------------
  B.carve(85, 44, 86, 46);
  B.door(86, 44, 86, 46, 500, 'Urgences');
  B.carve(87, 18, 94, 52);
  B.furn(88, 30, 92, 34, DECO.AMBULANCE);
  B.furn(88, 40, 88, 41, DECO.STRETCHER); B.furn(92, 48, 92, 49, DECO.STRETCHER);
  B.decor(93, 20, 94, 26, DECO.HAZARD);
  B.exit(95, 21, 95, 25);
  B.label(88, 19, 'URGENCES');
  B.human(90, 45, 'staff'); B.human(92, 38, 'patient');
  B.medkit(93, 51);
  B.light(87, 18); B.light(94, 52);

  // --- Radiologie (sud-ouest) : le raccourci des démons ----------------
  // Deux portes très épaisses : le slayer préfère le grand tour,
  // mais les démons y circulent librement.
  B.carve(10, 37, 12, 39);
  B.door(10, 38, 12, 38, 2500, 'Radiologie');
  B.carve(3, 40, 48, 52);
  for (const x of [12, 22, 32, 42]) { B.wall(x, 40, x, 43); B.wall(x, 49, x, 52); }
  B.wall(3, 44, 48, 44); B.wall(3, 48, 48, 48);
  B.carve(3, 45, 48, 47);
  for (const x of [7, 17, 27, 37, 45]) { B.carve(x, 44, x + 1, 44); B.carve(x, 48, x + 1, 48); }
  B.furn(5, 41, 7, 42, DECO.SCANNER); B.furn(25, 41, 27, 42, DECO.SCANNER); B.furn(15, 50, 17, 51, DECO.SCANNER);
  B.label(4, 46, 'RADIOLOGIE');
  B.human(9, 41, 'staff'); B.human(19, 42, 'patient'); B.human(29, 50, 'patient');
  B.human(38, 41, 'staff'); B.human(46, 51, 'patient'); B.human(8, 51, 'patient');
  B.carve(49, 45, 51, 47);
  B.door(50, 45, 50, 47, 2500, 'Radio-Morgue');
  B.medkit(40, 51);
  B.light(3, 45); B.light(48, 47);

  return L;
}

// ---------------------------------------------------------------------
//  ARÈNE DE L'HÔPITAL : le bloc infernal, où se joue le combat final.
//  Quelques murs pour se protéger, le grand pentacle au centre.
// ---------------------------------------------------------------------
function hospitalArena() {
  const B = makeBuilder(48, 30);
  const L = B.L;
  Object.assign(L, {
    id: 'hospital-arena', name: 'LE BLOC INFERNAL', arena: true,
    boss: { name: 'LE CHIRURGIEN', sprite: 'surgeon' },
    colors: {
      bg: '#0a0307', floorA: '#140812', floorB: '#170a15', grout: '#08030a', speck: '#2a1020',
      wall: '#1d1030', wallTop: '#33204f', wallEdge: '#55307a', wallDark: '#0a0512',
      furn: '#3a4668', furnTop: '#56648c', sheet: '#8696bb', steel: '#5b6577', light: 'rgba(200,22,30,',
    },
  });
  B.carve(1, 1, 46, 28);
  // couverts : piliers et murets
  for (const [x, y] of [[9, 6], [36, 6], [9, 21], [36, 21]]) B.wall(x, y, x + 2, y + 2);
  B.wall(20, 4, 27, 4); B.wall(20, 25, 27, 25);
  B.wall(5, 13, 5, 16); B.wall(42, 13, 42, 16);
  B.furn(15, 12, 16, 13, DECO.OPTABLE); B.furn(31, 16, 32, 17, DECO.OPTABLE);
  B.decor(17, 9, 30, 20, DECO.GRATE);
  B.decor(1, 1, 46, 2, DECO.HAZARD);
  B.label(2, 27, 'BLOC INFERNAL');
  for (const [x, y] of [[1, 1], [46, 1], [1, 28], [46, 28], [23, 4], [23, 25]]) B.light(x, y);
  L.pentacle = { x: 24 * 10, y: 14 * 10 + 5 };
  L.start = { x: 4 * 10 + 5, y: 14 * 10 + 5 };
  L.bossStart = { x: 40 * 10, y: 14 * 10 + 5 };
  // abris du slayer : derrière les couverts
  L.refuges = [[12, 4], [35, 4], [12, 25], [35, 25], [3, 14], [44, 14], [24, 2], [24, 27]].map(([x, y]) => ({ x: x * 10 + 5, y: y * 10 + 5 }));
  return L;
}

export const LEVELS = [
  { id: 'hospital', name: "L'Hôpital", build: hospital, arena: hospitalArena, ready: true, desc: 'Chambres, bloc opératoire, morgue. Bleu nuit.' },
  { id: 'city', name: 'La Ville', build: null, ready: false, desc: 'Bientôt.' },
  { id: 'base', name: 'La Base militaire', build: null, ready: false, desc: 'Bientôt.' },
];
