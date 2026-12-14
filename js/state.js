// État partagé entre la logique, le rendu et l'interface.
export const G = {
  S: null,          // état de la partie en cours
  L: null,          // niveau chargé
  levelIndex: 0,
  cam: { x: 0, y: 0, z: 2, follow: false },
  ui: {
    mode: 'orders',        // 'orders' (commander) ou 'portal' (ouvrir des portails)
    portalType: 'rampant',
    box: false,            // sur écran tactile : glisser = sélection au cadre
    boxRect: null,         // cadre de sélection en cours (coordonnées monde)
    hover: null,           // position du pointeur (monde), souris uniquement
  },
};
