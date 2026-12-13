# HORDE — pour une fois, c'est vous les monstres

Un hack'n slash inversé, jouable en PWA (mobile et bureau, hors ligne).
Le héros, piloté par l'IA, découpe des hordes entières. Vous, vous **êtes** la horde :
vous ouvrez des portails, vous les remplissez de bestioles et vous essayez de l'abattre
avant qu'il ne devienne une légende.

## Lancer le jeu

```bash
npm start          # sert le dossier sur http://localhost:8080
# ou : python3 -m http.server 8080
```

Ouvrir l'adresse dans un navigateur. Sur mobile, « Ajouter à l'écran d'accueil » installe le jeu
(plein écran, paysage, hors ligne grâce au service worker). Il n'y a aucune dépendance ni étape de build.

## Comment on joue

- **Choisir une bestiole** (cartes en bas, ou touches 1 à 5).
- **Toucher l'arène** : ouvre un portail chargé d'un paquet de cette bestiole (coûte une **fissure** ◆).
- **Toucher un portail** : y ajoute un paquet de la bestiole sélectionnée. On peut mélanger les types.
- Les **jauges** de bestioles se remplissent avec le temps ; les fissures se rechargent (1 toutes les 10 s, 3 max).
- Un portail crache son contenu puis **s'effondre au bout de 35 s**, plein ou vide.
- Le héros gagne de l'XP en tuant vos bestioles et surtout en **brisant vos portails** (+ compétences).
- **Chaque mort du héros** débloque une nouvelle bestiole (et une autre toutes les 75 s).
- **Victoire** : tuer le héros 5 fois. **Défaite** : il atteint le niveau 12.

| Bestiole  | Rôle |
|-----------|------|
| Marcheur  | Lent, pas cher, arrive en masse. La chair à canon. |
| Coureur   | Très rapide, fragile. Harcèle et oblige le héros à se retourner. |
| Bombeur   | Explose au contact du héros… et blesse aussi vos bestioles. |
| Tank      | Énorme, encaisse, bloque physiquement le héros. |
| Cracheur  | Reste à distance et crache de l'acide. |

Pouvoirs du héros, appris au fil des niveaux : Boule de feu (vise les portails), Tourbillon,
Chaîne d'éclairs, Nova sacrée, Charge. Il boit aussi une potion quand il est en danger,
et sort de sa cage avec une onde de résurrection qui repousse la horde.

## Choix de design : phases séparées ou temps réel ?

Choix retenu : **un hybride**. Une vraie préparation au début et à chaque résurrection,
puis du temps réel où l'on continue à agir.

1. **Préparation** (25 s au début, 12 s après chaque mort) : le héros tourne en rond dans sa cage,
   portes fermées. Les portails posés pendant ce temps se chargent mais ne crachent rien et
   ne vieillissent pas. On planifie l'embuscade, et on peut ouvrir les portes plus tôt.
2. **Action** : les portes s'ouvrent, la horde déferle. On peut **toujours** poser et recharger
   des portails pendant le combat : la gestion des ressources reste au cœur du jeu en temps réel.
3. Le héros meurt : récompense, nouvelle bestiole, et il ressuscite dans sa cage. Retour en 1.

Pourquoi ce choix :
- Des phases strictement séparées (tower defense classique) rendent la phase d'action passive :
  on regarde le massacre sans rien faire. C'est l'inverse de « énervé ».
- Le tout temps réel sans pause devient vite illisible : on n'a jamais le temps de penser à un
  combo (tank devant, bombeurs derrière, cracheurs sur les flancs).
- L'hybride donne un rythme tension / respiration, et la cage-prison est un élément
  de mise en scène fort : on voit le héros enfermé, on prépare son piège, les grilles s'ouvrent.

## Structure

```
index.html            interface (HUD, cartes, écrans)
style.css             DA rouge et noir
js/game.js            moteur : carte, IA du héros, horde, portails, rendu, interface
js/sprites.js         sprites pixel art (texte → pixels), palette
js/audio.js           effets sonores synthétisés (WebAudio, aucun fichier)
sw.js                 service worker (hors ligne)
manifest.webmanifest  manifeste PWA
tools/make-icons.mjs  génère les icônes PNG depuis les sprites (npm run icons)
```

Tout l'équilibrage est regroupé en haut de `js/game.js` (`TYPES`, `PORTAL`, `SKILLS`,
`WIN_KILLS`, `LOSE_LEVEL`…). Pour tester l'équilibrage, la console du navigateur expose
`__horde.sim(secondes)`, qui fait avancer la simulation instantanément.

Après une modification, incrémenter `VERSION` dans `sw.js` pour que les joueurs
qui ont installé le jeu reçoivent la mise à jour.

## Pistes pour la suite

- Plusieurs arènes (cimetière, crypte, village en flammes) et plusieurs héros (paladin, nécromancien repenti…).
- Arbre de mutations entre les parties (bestioles plus résistantes, portails plus solides…).
- Modificateurs de portail : « portail lent mais blindé », « portail-piège qui explose quand le héros le brise ».
- Boss du joueur (une abomination à débloquer) et boss du héros (forme ultime au niveau 10).
- Musique, vraie police pixel, effets de lumière.
