# LA HORDE — vous êtes l'invasion

Un hack'n slash inversé, jouable en PWA (mobile et bureau, hors ligne).
La ville est envahie par les démons. Un **slayer** surarmé est envoyé pour nettoyer.
Vous, vous êtes l'invasion : ouvrez des portails, convertissez les humains,
manœuvrez vos essaims et invoquez le boss du niveau pour l'arrêter.

Jouer : **https://lekstonjm.github.io/la-horde/**

## Lancer en local

```bash
npm start          # http://localhost:8080
# ou : python3 -m http.server 8080
```

Aucune dépendance, aucune étape de build. Chaque push sur `main` republie le jeu
(GitHub Actions → GitHub Pages).

## Le principe

- Chaque niveau est un **labyrinthe**. Le slayer entre d'un côté et doit sortir de l'autre,
  en **enfonçant les portes blindées** qui séparent les zones.
- La sortie est scellée par le **grand pentacle** gravé quelque part dans le niveau :
  le slayer doit le **briser** avant que vous n'ayez accompli le rituel.
- Il gagne de l'expérience en tuant vos démons et en détruisant vos portails, et débloque
  ses armes avec les niveaux : fusil à pompe, grenades, ruée, sulfateuse, lance-roquettes, gros canon.
- **La horde ne peut pas le tuer** : elle vide son **endurance**. Épuisé, il court s'abriter à la
  dernière porte enfoncée et lève un **dôme de force** (qui repousse la horde) le temps de récupérer,
  puis ressort avec une onde de choc. Chaque épuisement vous débloque un démon et une fissure.
  Votre rôle : le **ralentir** le temps d'accomplir le rituel.
- **Rituel** : les humains convertis marchent seuls jusqu'au grand pentacle et s'y rassemblent.
  Quand **20 possédés** y attendent, le boss s'éveille. Le slayer les abat s'il passe par là.
- **Combat final** : l'invocation ouvre l'**arène** (quelques murs pour se couvrir). Le boss est
  **l'avatar du joueur**, sans aucune autonomie : on le déplace au **stick**, on l'abrite derrière les
  murs et on esquive les zones rouges. Ses seules armes : les **portails** (la horde épuise le slayer)
  et la **CHARGE** contre le **dôme** — le dôme repousse la horde mais pas le boss.
  Le slayer joue des **patterns** : tir en tournant autour du boss, zones rouges qui explosent,
  ruée-bélier annoncée par une ligne (si elle touche le boss, il est **étourdi** et projeté), salve en spirale. L'arène est nerveuse : slayer, boss et horde
  y vont bien plus vite que pendant l'exploration. **3 charges dans le dôme** et il meurt ;
  à chaque coup, il revient pour une nouvelle phase, plus enragé.
- **Victoire** : 3 coups dans le dôme. **Défaite** : il franchit la sortie, ou il abat votre boss dans l'arène.

### Vos armes

| | |
|---|---|
| **Portails** | Mini-pentacles qui vomissent des démons, qui foncent seuls sur le slayer (pas d'ordres à donner). Choisir un démon en bas, toucher le sol (1 fissure ◆), toucher le portail pour le remplir. Ils s'effondrent au bout de 40 s. Interdit trop près du slayer ou dans son champ de vision. |
| **Humains** | Patients, soignants et visiteurs neutres. Toucher un humain le convertit en **possédé**, qui part vers le grand pentacle. |
| **Rituel** | Les possédés rejoignent seuls le grand pentacle ; à 20, le **boss** s'éveille et l'arène s'ouvre. |
| **Boss** | Dans l'arène : stick (main droite) pour le déplacer, bouton CHARGE (main gauche), visée automatique sur le slayer. |
| **Conduits** | Les démons passent par les conduits : **les portes blindées ne les arrêtent pas**. |

Démons : Rampant (masse), Traqueur (rapide), Kamikaze (explose, alliés compris),
Mastodonte (blindé, bloque le passage), Cracheur (à distance).

Gore : chaque démon abattu projette un cône de sang et de viscères dans le sens du tir ; les morceaux
rebondissent, roulent en laissant une traînée puis restent incrustés au sol (`js/gore.js`).

### Contrôles

- **Tactile** : toucher = portail / conversion · glisser (un ou deux doigts) = caméra · pincer = zoom ×1/×2/×3 ·
  toucher la minicarte pour s'y rendre · ◎ = la caméra suit (le slayer, ou le boss dans l'arène) ·
  arène : stick à droite, CHARGE à gauche.
- **Clavier / souris** : 1-5 choisir le démon · clic = portail / conversion · glisser = caméra · molette ou +/- zoom ·
  C suivre · arène : ZQSD/WASD/flèches = boss, R ou Espace = charge · P pause.

### Mode debug

Sur l'écran titre, **🛠 DEBUG : COMBAT FINAL** lance directement l'arène (toute la horde débloquée,
réserves pleines). Le bouton à côté règle le niveau du slayer (1 à 9). En jeu, un panneau permet
d'**épuiser** le slayer tout de suite (pour tester le dôme et la charge), de remplir les réserves
et de soigner le boss. REJOUER relance l'arène.

## Niveaux

1. **L'Hôpital** (bleu nuit) : hall d'accueil → chambres → salles d'examen → cantine → bloc opératoire
   → morgue (grand pentacle) → urgences (sortie). Pharmacie cachée et radiologie : un raccourci
   aux portes très épaisses, que le slayer évite mais où les démons circulent librement.
   Boss : **le Chirurgien**, démon-taureau à cornes d'os et queue en fer de lance.
2. **La Ville** : à venir.
3. **La Base militaire** : à venir.

## Structure du code

```
index.html            interface (HUD, commandes, écrans)
style.css             DA rouge / noir / bleu nuit
js/main.js            point d'entrée et boucle de jeu
js/config.js          TOUT l'équilibrage (démons, armes, portails, rituel…)
js/levels.js          construction des niveaux pièce par pièce
js/game.js            logique : slayer (IA), essaims, humains, rituel, boss, projectiles
js/map.js             grille, collisions, ligne de vue, cheminement (BFS / Dijkstra)
js/render.js          rendu pixel art, éclairages, minicarte
js/ui.js              HUD, entrées tactiles / souris / clavier
js/sprites.js         sprites pixel art (texte → pixels) et palette
js/audio.js           effets sonores synthétisés (WebAudio)
sw.js                 service worker (hors ligne) : incrémenter VERSION à chaque publication
tools/make-icons.mjs  génère les icônes PNG (npm run icons)
```

### Ajouter un niveau

Dans `js/levels.js`, écrire une fonction qui construit le niveau avec les outils du constructeur
(`carve` pour creuser une pièce, `wall`, `door` pour une porte blindée avec ses points de vie,
`furn` pour le mobilier, `human`, `medkit`, `light`, `label`, `exit`), définir `start`, `pentacle`,
`boss` et la palette `colors`, puis la référencer dans `LEVELS`.

### Tester l'équilibrage

La logique ne dépend pas du navigateur : on peut simuler des parties sous Node
(`import { startLevel, update } from './js/game.js'`). Dans le navigateur, la console expose
`__horde.sim(secondes)`.
