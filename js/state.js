// État partagé entre la logique, le rendu et l'interface.
export const G = {
  S: null,          // état de la partie en cours
  L: null,          // niveau chargé
  levelIndex: 0,
  debug: false,     // mode debug (combat final direct + outils)
  cam: { x: 0, y: 0, z: 2, follow: false },
  ui: {
    mode: 'portal',
    portalType: 'rampant', // démon placé par le prochain portail
    stick: { x: 0, y: 0 }, // stick du boss (-1..1)
    boxRect: null,
    hover: null,           // position du pointeur (monde), souris uniquement
  },
};
