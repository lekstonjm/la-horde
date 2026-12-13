// Sprites pixel art en rouge et noir.
// Chaque sprite est une liste de frames ; chaque frame est une liste de lignes.
// Les sprites regardent vers la droite, le moteur les retourne au besoin.
// Les lignes plus courtes sont complétées par du transparent.

export const PAL = {
  k: '#050203', // contour
  d: '#1c0507', // ombre profonde
  m: '#3d0a0f', // chair morte
  r: '#7d0f16', // rouge sombre
  R: '#c8161e', // rouge sang
  p: '#ff4a3d', // rouge lumineux (yeux, acide, braises)
  w: '#eadbc8', // os / armure du héros
  s: '#8e7f74', // ombre d'os
};

export const SPRITES = {
  walker: [
    [
      '...kkkk',
      '..kmmmmk',
      '..kmpmpk',
      '..kmmmmk',
      '...kkkkkkk',
      '..krrrrmmmk',
      '..krRrrkkk',
      '..krrrrk',
      '..krkkrk',
      '..kk..kk',
    ],
    [
      '...kkkk',
      '..kmmmmk',
      '..kmpmpk',
      '..kmmmmk',
      '...kkkkkk',
      '..krrrrmmk',
      '..krRrrmmk',
      '..krrrrkk',
      '...krrk',
      '...kkkk',
    ],
  ],
  runner: [
    [
      '....kkkk',
      '...kmmmmk',
      '...kmmpmk',
      '..kkkmmk',
      '.kRRRkkkk',
      'kRRRRRRmk',
      '.kRRRkkk',
      '.kRkkRk',
      'kRk..kRk',
      'kk....kk',
    ],
    [
      '....kkkk',
      '...kmmmmk',
      '...kmmpmk',
      '..kkkmmk',
      '.kRRRkkk',
      '.kRRRRmk',
      '..kRRkk',
      '..kRRk',
      '..kRkk',
      '..kkk',
    ],
  ],
  bomber: [
    [
      '...kkkk',
      '..kmmmmk',
      '..kmpmpk',
      '.kkkkkkkk',
      'kRRRRRRRRk',
      'kRRppppRRk',
      'kRpwwwwpRk',
      'kRRppppRRk',
      '.kRRRRRRk',
      '..kRkkRk',
      '..kk..kk',
    ],
    [
      '...kkkk',
      '..kmmmmk',
      '..kmpmpk',
      '.kkkkkkkk',
      'kRRRRRRRRk',
      'kRRpppRRRk',
      'kRpwwwpRRk',
      'kRRpppRRRk',
      '.kRRRRRRk',
      '...kRRk',
      '...kkkk',
    ],
  ],
  tank: [
    [
      '....kkkkkk',
      '...kmmmmmmk',
      '...kmpmmpmk',
      '...kmmmmmmk',
      '.kkkkkkkkkkkk',
      'kdddrrrrrrdddk',
      'kdddrrrrrrdddk',
      'kdddrrRRrrdddk',
      'kddkrrrrrrkddk',
      'kmmkrrrrrrkmmk',
      '.kk.kdddddk.kk',
      '....kdk.kdk',
      '....kdk.kdk',
      '...kkkk.kkkk',
    ],
    [
      '....kkkkkk',
      '...kmmmmmmk',
      '...kmpmmpmk',
      '...kmmmmmmk',
      '.kkkkkkkkkkkk',
      'kdddrrrrrrdddk',
      'kdddrrrrrrdddk',
      'kdddrrRRrrdddk',
      'kddkrrrrrrkddk',
      'kmmkrrrrrrkmmk',
      '.kk.kdddddk.kk',
      '.....kdkdk',
      '.....kdkdk',
      '....kkkkkk',
    ],
  ],
  spitter: [
    [
      '..kkkkk',
      '.kmmmmmk',
      '.kmpmmmkk',
      '.kmmmRRRk',
      '.kmmmkkk',
      '..krrrk',
      '.krrrrrk',
      '.krrrrrk',
      '..krkrk',
      '..kk.kk',
    ],
    [
      '..kkkkk',
      '.kmmmmmk',
      '.kmpmmmkk',
      '.kmmmpppk',
      '.kmmmkkk',
      '..krrrk',
      '.krrrrrk',
      '.krrrrrk',
      '...krk',
      '...kkk',
    ],
  ],
  hero: [
    [
      '...kkkk',
      '..kwwwwk',
      '..kwkwkk',
      '..kwwwwk',
      '.kkkkkkk...k',
      'kRkwwwwk..kwk',
      'kRkwsswkkkwk',
      'kRkwwwwwwwk',
      'kRkwwwwk',
      '.kkwsswk',
      '..kwkkwk',
      '..kk..kk',
    ],
    [
      '...kkkk',
      '..kwwwwk',
      '..kwkwkk',
      '..kwwwwk',
      '.kkkkkkk...k',
      'kRkwwwwk..kwk',
      'kRkwsswkkkwk',
      'kRkwwwwwwwk',
      'kRkwwwwk',
      '.kkwsswk',
      '...kwwk',
      '...kkkk',
    ],
  ],
};

// Hauteur/largeur max d'un sprite (pour l'icône et le centrage).
export function spriteSize(frames) {
  let w = 0;
  for (const f of frames) for (const l of f) w = Math.max(w, l.length);
  return { w, h: frames[0].length };
}
