# Proposition : représentation avant le jalon 4 (2026-12-16)

Planche avant / après : `planche-avant-apres.webp`. État sur le pion : `pion-etat.webp`. Ces images sont des maquettes
dessinées sur la vraie carte, avec les vraies positions ; ce n'est pas encore du code du jeu.

## 1. Zones de responsabilité (remplacent fronts et lignes)
- **Ordre DÉFENDRE = une empreinte** (largeur × profondeur), à tout niveau de la hiérarchie (Command Ops 2).
  - Le QG place son 1er échelon (2/3 des éléments de combat) dans le tiers avant, le 2e échelon au milieu, la réserve à
    l'arrière (part réglable), puis les soutiens et le QG.
  - Les sous-zones sont réparties au prorata de la valeur de combat.
  - Large et peu profond : peu de profondeur, risque de percée. Étroit et profond : solide, mais des trous sur les côtés.
- **Densité sur une surface** : valeur de combat / km² de l'empreinte, et largeur face à l'ennemi. C'est la base du combat au
  jalon 5.
- La zone fait partie de l'ordre : on la voit en donnant ou en consultant l'ordre (sélection), ou avec le calque « Zones ».
- **Gestes** :
  - **clic droit glissé en boucle** : zone à défendre, tracée librement puis lissée ;
  - **clic droit glissé en trait** : flèche d'attaque (axe), 1er échelon devant et 2e échelon derrière ;
  - **glisser le pion** : mouvement (inchangé) ;
  - **R** ou bouton du panneau : mise en réserve.
  - **Poignées** sur l'empreinte : 2 latérales (élargir), 1 avant et 1 arrière (approfondir) ; glisser l'intérieur pour la
    déplacer.

## 2. Territoire : 3 états, sans ligne (cartes de l'ISW)
- Grille de 100 m, influence des deux camps (le calcul définitif viendra au jalon 5). Trois états :
  - teinte pleine et douce : contrôlé ;
  - hachures aux deux couleurs : disputé ;
  - rien : terrain neutre.
- Aucune ligne tracée : le front se lit là où les teintes se touchent.
- Rendu en texture lissée : bords doux, presque aucun coût d'affichage.

## 3. Zones organiques des formations
- Un champ d'influence par formation, somme de noyaux gaussiens autour de ses éléments pondérés par leur valeur de combat.
- **Partage de l'espace dans chaque camp** : chaque point appartient à la formation la plus influente, au-dessus d'un seuil.
  - Le contour vient de la ligne de niveau 0 de « influence propre − meilleure voisine » (marching squares, puis Chaikin).
  - Deux voisines ont donc exactement la même frontière : aucune superposition.
  - Le contour fin est tracé à l'intérieur de la zone (clip), pour ne pas déborder sur la voisine.
- Remplissage très léger qui s'estompe vers les bords, couleurs désaturées. Les enveloppes convexes disparaissent.

## 4. Vue calme
| Quand | Ce qui s'affiche |
|---|---|
| **Par défaut** | pions + teinte de territoire. Rien d'autre |
| **Survol** | zone de la formation, son lien au QG, info-bulle courte (nom, force, ordre en cours) |
| **Sélection** | ses ordres (empreinte avec échelons, flèches), son chemin, ses poignées ; panneau d'unité |
| **Calques** (boutons) | Zones · Liens QG · Densité |

- **État sur le pion** :
  - 5 points de force en bas du cadre, chacun valant 20 % de la valeur de combat de départ ;
  - petites pastilles au coin : retranché ≡, désorganisé !, hors ravitaillement ⊘, réserve R, en mouvement ➜.
- Rouge vif et orange seulement pour les alertes : lien rompu, hors ravitaillement, désorganisé.

## Effets sur le code
- **Retiré** :
  - bandes de front, ordre « ligne à tenir », poignées de bout de front ;
  - liens au QG permanents, enveloppes convexes.
- **Conservé** : chemins, mouvement, bac à sable, décomposition par le QG (adaptée à l'empreinte), liens au QG (affichés au
  survol ou par calque).
- **Moteur** : la `front` d'une unité devient une empreinte, un polygone avec un cap, une largeur et une profondeur.
  L'ordre `hold` devient `defend` avec une zone.
- Je mettrai à jour C §6, §7 et §12 dans `DECISIONS.md`.

## Ajustements validés le 2026-12-16 (maquettes v2 : `planche-maquettes-v2.webp`)
1. Pastilles : 2 au plus sur le pion, alertes d'abord (⊘, puis !, puis ≡, puis R), les autres dans l'info-bulle ; pas de
   pastille « en mouvement ».
2. Hachures « disputé » : fines (0,8 px) et peu contrastées.
3. Gestes : boucle au clic droit = zone, trait = flèche ; touches de secours Z (zone) et A (attaque).
4. Terrain : zones et territoire calculés en distance **géodésique** sur la grille, la Psel et les ravins faisant barrière.
   Une zone s'arrête à la rivière, sauf ordre explicite : l'empreinte d'un ordre ne garde que la partie accessible depuis
   le QG sans franchir de barrière.
5. Échelons : proportions `design` réglables par camp. Valeurs par défaut proposées :
   - Soviétiques : 70 % en 1er échelon, 20 % en 2e, 10 % en réserve ;
   - Allemands : 60 % en 1er échelon, 15 % en 2e, 25 % en réserve mobile.
