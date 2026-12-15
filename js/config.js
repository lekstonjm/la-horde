// =====================================================================
//  Réglages du jeu : tout l'équilibrage est ici.
// =====================================================================

export const T = 10;               // taille d'une tuile en pixels
export const VW = 384, VH = 216;   // taille de la vue (pixels logiques)

export const ARRIVAL_TIME = 30;    // secondes avant l'arrivée du slayer
export const UNLOCK_EVERY = 60;    // un nouveau démon toutes les X secondes

export const FISSURE_MAX = 3;      // charges pour ouvrir un portail
export const FISSURE_REGEN = 12;   // secondes pour regagner une charge
export const MAX_PORTALS = 4;
export const PORTAL = { hp: 180, life: 40, r: 7, spawnEvery: 0.35, xp: 15, minHeroDist: 70, minGap: 20 };

// Rituel : les humains convertis marchent seuls jusqu'au grand pentacle et s'y
// rassemblent. Quand 20 possédés y attendent, le boss s'éveille.
export const RITUAL = { souls: 20, r: 26, hp: 500 };
export const CONVERT_TIME = 1.2;   // durée de la transformation d'un humain

export const AGGRO = 75;           // un essaim en attente attaque le slayer à cette distance
export const DISENGAGE = 140;      // ... et revient à son poste au-delà

// Démons envoyés par les portails (ordre de déblocage)
export const DEMONS = ['rampant', 'traqueur', 'kamikaze', 'mastodonte', 'cracheur'];

export const TYPES = {
  rampant:    { name: 'Rampant',    hp: 20,  speed: 12, dmg: 5,  atkCd: 1.0, r: 3.5, regen: 1.0,  cap: 30, start: 14, batch: 7, xp: 1, mass: 1,   desc: 'Chair à canon. Arrive en masse.' },
  traqueur:   { name: 'Traqueur',   hp: 12,  speed: 34, dmg: 4,  atkCd: 0.6, r: 3,   regen: 0.6,  cap: 18, start: 6,  batch: 6, xp: 1, mass: 0.7, desc: 'Très rapide, fragile. Harcèle.' },
  kamikaze:   { name: 'Kamikaze',   hp: 16,  speed: 18, dmg: 0,  atkCd: 1.0, r: 4,   regen: 0.2,  cap: 6,  start: 2,  batch: 2, xp: 2, mass: 1.2, boom: { dmg: 40, r: 22 }, desc: 'Explose au contact. Alliés compris.' },
  mastodonte: { name: 'Mastodonte', hp: 260, speed: 8,  dmg: 16, atkCd: 1.6, r: 6,   regen: 0.08, cap: 4,  start: 1,  batch: 1, xp: 10, mass: 6,  desc: 'Blindé. Bloque le passage.' },
  cracheur:   { name: 'Cracheur',   hp: 16,  speed: 12, dmg: 7,  atkCd: 1.8, r: 3.5, regen: 0.3,  cap: 10, start: 3,  batch: 3, xp: 2, mass: 1,   range: 60, desc: 'Crache du plasma à distance.' },
  possede:    { name: 'Possédé',    hp: 26,  speed: 13, dmg: 5,  atkCd: 1.0, r: 3.5, xp: 1, mass: 1, desc: 'Humain converti. Porte une âme pour le rituel.' },
  boss:       { name: 'Boss',       hp: 2500, speed: 16, dmg: 22, atkCd: 1.2, r: 8,  xp: 120, mass: 20 },
};

export const BOSS_SKILLS = {
  charge:     { name: 'CHARGE', cd: 3, key: 'r' },
  invocation: { name: 'INVOCATION', cd: 18, key: 'e' },
};

// Le slayer : ses armes arrivent avec les niveaux.
// hp = son ENDURANCE : la horde ne peut pas le tuer, seulement l'épuiser.
export const HERO = { hp: 200, speed: 30, regen: 1, hpPerLevel: 20 };

// Épuisé, le slayer court se mettre à l'abri et lève un dôme de force
// le temps de récupérer. Dans l'exploration, il s'abrite à la dernière porte
// enfoncée ; dans l'arène, derrière le couvert le plus loin du boss.
export const DOME = {
  r: 16,             // rayon du dôme (repousse la horde)
  recover: 6,        // secondes pour remonter toute l'endurance
  recoverArena: 7,   // ... dans l'arène : le temps pour le boss de venir charger
  retreat: 5,        // durée max de la fuite (exploration)
  retreatArena: 2.2, // durée max de la fuite (arène)
  blast: 80,         // onde de choc quand il ressort
};

// Combat final : le boss doit frapper 3 fois le slayer DANS son dôme.
export const ARENA = {
  touches: 3,
  bossHp: 2800,
  healOnTouch: 500,  // le sang du slayer nourrit le boss
  bossArmor: 0.42,   // part des dégâts que le boss encaisse dans l'arène
  regen: 0,          // aucune récupération hors du dôme pendant le combat
  // l'arène est nerveuse : les deux protagonistes y vont bien plus vite
  bossSpeed: 58,
  heroSpeedMul: 1.7,
  stun: 1.4,         // la ruée-bélier du slayer étourdit le boss (secondes)
  mobSpeedMul: 1.6,  // ... et la horde aussi // le slayer court 1,7 fois plus vite que dans l'exploration
  charge: { speed: 340, time: 0.42 },
  maxCarried: 40,    // démons de la horde qui suivent le boss dans l'arène
  // patterns du slayer, par phase (1, 2, 3)
  patterns: [
    ['strafe', 'barrage', 'strafe', 'barrage'],
    ['strafe', 'dash', 'strafe', 'barrage'],
    ['strafe', 'nova', 'dash', 'strafe', 'barrage'],
  ],
  strafeTime: [3.2, 2.6, 2.1],
  barrage: { n: [3, 4, 6], r: 22, delay: [0.95, 0.8, 0.65], dmg: [110, 140, 170] },
  dash: { warn: [0, 0.6, 0.45], speed: 360, dmg: [0, 180, 220] },
  nova: { time: 2, every: 0.05, dmg: 7, speed: 200 },
};
export const xpNeed = (lvl) => 15 + lvl * 12;

export const WEAPONS = {
  shotgun: { name: 'Fusil à pompe', level: 1, cd: 0.75, pellets: 8, spread: 0.4, range: 75, dmg: 7, speed: 380 },
  grenade: { name: 'Grenades',      level: 2, cd: 6,    range: 100, aoe: 24, dmg: 45 },
  dash:    { name: 'Ruée',          level: 3, cd: 5 },
  minigun: { name: 'Sulfateuse',    level: 4, cd: 0.07, spread: 0.12, range: 110, dmg: 3.5, speed: 420 },
  rocket:  { name: 'Lance-roquettes', level: 6, cd: 3, range: 140, aoe: 28, dmg: 75 },
  plasma:  { name: 'Gros canon',    level: 8, cd: 20, range: 150, aoe: 60, dmg: 220 },
};
