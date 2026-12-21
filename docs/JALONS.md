# État d'avancement des jalons

Critères d'acceptation : `PROMPT_COMPLET.md` partie B.3. Légende : ⬜ à faire · 🟨 en cours · 🟦 terminé, en attente de validation · ✅ validé par l'utilisateur.

| # | Jalon | État |
|---|---|---|
| 0 | Socle | ✅ validé (2026-12-14) |
| 1 | Carte et rendu | ✅ validé (2026-12-16) |
| 2 | Données et hiérarchie | ✅ validé (2026-12-16) |
| 3 | Mouvement et front élastique | ✅ validé avec le 3.5 (2026-12-21) |
| 3.5 | Qualité (carte, caméra, mouvements, textes) | ✅ validé (2026-12-21) |
| 4 | Tour simultané | 🟦 terminé, en attente de validation |
| 5 | Combat et territoire | ⬜ |
| 6 | Ravitaillement et commandement | ⬜ |
| 7 | Brouillard et IA | ⬜ |
| 8 | Scénario complet | ⬜ |

---

## Jalon 4 — Tour simultané (🟦 terminé ; reprise du mouvement en formation avant le jalon 5, en attente de validation)

**Reprise (2026-12-21)** : mouvement en formation (itinéraire commun, dispositifs, cohésion, espacement, arrêt au contact)
et initiative réglable (aucune / limitée / large). Tests `tests/sim/formation.test.ts` (attaque de la LSSAH, marche du 29e
Corps blindé, défense de zone du 18e : jamais à moins de 500 m de l'ennemi, pas d'empilement à l'arrêt, chemins sans
escalier, dispositif, initiative). Vidéos dans l'aperçu compilé : `docs/captures/formation/`.


| Critère (B.3) | État | Vérification |
|---|---|---|
| Worker | ✔ | `src/client/turnWorker.ts` résout les tours et rejoue les sauvegardes ; la page n'a qu'une copie de l'état. Vérifié dans l'aperçu compilé sous la politique de sécurité de l'artifact (`worker-src 'self'`) ; repli dans la page si le worker est refusé |
| WEGO complet, 6 sous-pas | ✔ | phase d'ordres → « Exécuter le tour (Espace) » → résolution de l'heure en 6 × 10 min (commandement, mouvement minute par minute, contact) → relecture et journal ; 17 tours, fin à 22:00. `tests/sim/turn.test.ts` |
| Délais d'ordres | ✔ | base du niveau (`orderDelayBase_min`, design) × lien au QG × chef × désorganisation, arrondie au sous-pas : bataillon près de son QG 10 min, division entière 60 à 120 min (test) ; affiché dans « Ordres du tour » |
| Ordres conditionnels | ✔ | départ : à une heure, quand un autre ordre est exécuté, quand l'ennemi est à moins de 1 ou 2 km ; abandon : ennemi à moins de 500 m ou pertes au-delà d'un seuil → halte ou repli vers la position de départ (tests) |
| Relecture animée (lecture, pause, vitesse) | ✔ | trajectoires minute par minute ; lecture, pause, curseur, vitesses ×½ à ×4 ; une heure dure 12 s à ×1 ; Espace termine la relecture |
| Journal | ✔ | ordres reçus, en attente, exécutés, abandonnés, remplacés ; contacts établis ou rompus (division contre division) ; un clic centre la carte et place la relecture à l'heure de l'événement |
| Test de déterminisme | ✔ | même graine et mêmes ordres → mêmes empreintes à chaque tour (unitaire) ; empreinte identique entre le serveur de développement et l'aperçu compilé pour les mêmes ordres |
| Sauvegarde et chargement | ✔ | « Partie » : sauvegarde dans le navigateur, export (fichier ou texte), import ; le chargement rejoue la partie depuis 05:00 et compare les empreintes de chaque tour (« Intégrité vérifiée ») ; test de fumée |

Ajustements demandés en début de jalon : tuiles à 1 m/px (plus de flou aux zooms rapprochés) ; teinte du territoire forte au
contact et presque transparente loin derrière. La comparaison avec la carte de Bergen attend le fichier (pas reçu).

**Tests** : 100 tests unitaires, 16 tests de rendu, validation des données, contrôle de types, ESLint.

**Simplifications** : voir `DECISIONS.md` (jalon 4).

---

## Jalon 3.5 — Qualité (✅ validé le 2026-12-21)

Demande du 2026-12-16 après le test du jalon 3 : « le principe me plaît, la qualité est très loin de ce que j'attends ».

| Demande | État | Vérification |
|---|---|---|
| A. Fond de carte de qualité (moteur de carte ou raster pré-rendu) | ✔ raster pré-rendu | `npm run basemap` : géométries nettoyées (shapely), rendu Canvas 2D dans Chromium, 166 tuiles WebP sur 3 niveaux (8, 4, 2 m/px). Avant/après aux mêmes vues : `docs/captures/jalon-3-5/avant-apres-*.webp` |
| B. Textes : halo, taille minimale, boutons lisibles, cases vides | ✔ | pions 11 à 13 px avec halo blanc, aide 12 px, boutons du panneau en contraste fort, barre du bac à sable sans cases vides |
| C. Caméra immobile sans action, zoom autour du curseur | ✔ | test de fumée « caméra » : le point sous le curseur ne bouge pas (molette avant et arrière), le changement d'échelon ne recadre plus |
| D1. Toutes les unités se déplacent, QG compris | ✔ | test « qualité des mouvements » : 342 unités ; test de fumée : ordre de mouvement d'un QG de corps |
| D2. Mouvement continu, orienté, en colonne sur route | ✔ | trajectoire minute par minute interpolée ; chevron de marche ; formation en colonne derrière le QG (attente de 400 m entre éléments). Vidéo : `docs/captures/jalon-3-5/mouvement-colonne-18tk.mp4` |
| D3. Flèches et chemins de mes unités visibles sans sélection | ✔ | tracé discret (40 %) jusqu'à la fin de l'ordre ; fort à la sélection |
| D4. Vitesse selon type et état ; heure d'arrivée au tracé | ✔ | vitesses par classe de mobilité, route ou hors route, terrain, fatigue, désorganisation, nuit (× 0,5), contact (× 0,5) ; « arrivée ≈ HH:MM (N min) » pendant le glisser |
| D5. Pas d'à-coups | ✔ | rendu à la demande, calculs lourds hors animation, coût p95 1,6 ms par image ; un arrêt visible reste possible quand un élément franchit un ruisseau sans pont (coût du terrain, voir `DECISIONS.md`) |
| E. Outil « ligne de front » (touche L) | ✔ | L + trait au clic droit : les unités choisies se répartissent le long du tracé, face à l'ennemi ; le tracé disparaît après l'ordre ; tests unitaire et de fumée |
| F. Espace = tour suivant (N gardé) | ✔ | test de fumée |

**Tests** : 92 tests unitaires, 15 tests de rendu, validation des données, contrôle de types et ESLint passent.

**Limites, dites franchement** : voir `DECISIONS.md` (jalon 3.5) — pas de MapLibre, zoom maximal 1,2 px/m, tuiles à
régénérer après toute édition du terrain.

---

## Jalon 3 — Mouvement et front élastique (🟦 terminé, testé par l'utilisateur le 2026-12-16)

| Critère | État | Vérification |
|---|---|---|
| Retours du jalon 2 : zones d'opération, ouverture au survol, verrouillage d'échelon | ✔ à valider | tests de rendu (zones, survol avec délai et fermeture, verrouillage Régiment au dézoom) ; `tests/sim/envelope.test.ts` |
| Glisser = ordre de mouvement avec chemin prévisualisé | ✔ | grille de coût par classe de mobilité, A* lissé ; aperçu pendant le glisser ; test de rendu et `tests/sim/movement.test.ts` (franchissement de la Psel, route plus rapide) |
| Tracer une zone (révisé : plus de ligne), avec répartition automatique et réserve | ✔ | boucle au clic droit ; empreinte coupée par la Psel, échelons de la doctrine du camp, secteurs au prorata de la valeur de combat ; tests |
| Poignées d'étirement | ✔ | avant, arrière, gauche, droite de l'empreinte ; test de rendu |
| Densité (révisé : sur une surface) | ✔ | valeur de combat / km² ; calque « Densité » |
| Enveloppes, liens au QG et leur dégradation | ✔ | enveloppes (retours ci-dessus) ; liens : bon, dégradé, faible (pointillés), rompu (clignote) ; test de dégradation |
| Bac à sable avec « avancer de 10 min » | ✔ | barre du bac à sable, touche N ; test de déterminisme (mêmes ordres, même empreinte) |

**Ce qui existe**
- Moteur (pur, déterministe) :
  - `sim/systems/` : `costGrid.ts`, `pathfind.ts`, `mobility.ts`, `front.ts`, `command.ts`, `envelope.ts` ;
  - `sim/game/` : contexte, décomposition des ordres (`plan.ts`), bac à sable (`sandbox.ts`).
- Interface :
  - gestes d'ordres, aperçus, poignées ;
  - bandes de front, liens au QG, ordres planifiés ;
  - barre du bac à sable, sélecteur d'échelon ;
  - panneau d'unité : front tenu, densité, mouvement en cours, lien au QG.
- Tests : 87 tests unitaires et 14 tests de rendu, dont un garde-fou de performance.

**Simplifications et écarts** (voir `DECISIONS.md`, jalon 3) :
- pas d'encombrement des ponts et routes ;
- pas d'effet de la nuit ni du contact sur la vitesse ;
- pas de colonne de marche ;
- pas de menu de posture ;
- A* lissé au lieu de Theta*.

**Représentation révisée** (demande du 2026-12-16, voir `DECISIONS.md`) : zones de responsabilité au lieu des lignes,
territoire à trois états, zones organiques sans superposition, vue calme, état sur le pion, flèches d'attaque ; ordres
« défendre une zone » (boucle au clic droit), « attaquer » (trait), réserve (R).

**Reste pour plus tard** :
- tour simultané, délais d'ordres, ordres conditionnels (jalon 4) ;
- combat et contact (jalon 5) ;
- malus de commandement (jalon 6) ;
- style (plus tard, à la demande de l'utilisateur).

---

## Jalon 2 — Données et hiérarchie (✅ validé le 2026-12-16)

| Critère | État | Vérification |
|---|---|---|
| Style « Bergen » (demande du 16/12) | ✔ à valider | couleurs vives, pions à cadre épais et formation mère verticale, légende en deux parties ; captures dans `docs/captures/jalon-2/` |
| Aperçu en ligne | ✔ | artifact claude.ai republié à chaque jalon (`docs/APERCU.md`) |
| Catalogue de matériel | ✔ | 68 types, provenance par valeur (B d'après Wikipédia, sinon C ; coefficients `design`) |
| Ordre de bataille complet jusqu'au bataillon, validé, avec provenance | ✔ | 342 unités (107 DE, 235 SU), 34 inventaires constatés (23 en A), 60 organigrammes (C) ; `npm run validate` sans erreur ; `tests/data/oob.test.ts` (totaux de D §3.1 : LSSAH 56 chars, Das Reich 61, Totenkopf 94 ; 18e Corps 68 T-34, 58 T-70, 18 Churchill) |
| Options de scénario | ✔ | 4 options (inventaire allemand 211 / 232 chars, Tiger de la Totenkopf, blindés du 2e Corps blindé, renforts du 18e Corps) ; testées |
| Valeur de combat calculée | ✔ | 4 catégories × facteur d'état, coefficients provisoires (`design`) ; affichée dans le panneau |
| Zoom sémantique animé, ouverture d'une seule formation, sélection (clic, Maj, lasso, double-clic) | ✔ | 4 échelons ; tests de rendu : zoom, clic, Maj + clic, double-clic, lasso, Échap |
| Panneau d'unité détaillé | ✔ | rattachement, chef, effectifs, matériel par état, provenance, état, ravitaillement, posture, valeur de combat, subordonnés ; résumé de sélection multiple |

**Ce qui existe**
- Données : `equipment.json`, `toe-1943.json`, `oob.de.json` et `oob.su.json` (définitions, inventaires), `deployment.geojson`
  (272 positions, C), `scenario.json` (options, usure, état de départ, renfort optionnel).
- Moteur (pur) : application des options, état initial (répartition des inventaires, organigramme × usure, positions),
  vues de la hiérarchie et coupe d'affichage, valeur de combat.
- Interface : zoom sémantique animé, sélection, lasso, info-bulles d'unité, panneau d'unité (Preact).
- Tests : 74 tests unitaires, 8 tests de rendu (`npm run test:smoke`), dont un garde-fou de performance (coût processeur du
  rendu p95 ≈ 5 ms par image ici).
- Au départ (option par défaut) : 86 éléments allemands, 44 000 hommes, 211 chars ; 186 éléments soviétiques, 66 300 hommes,
  606 chars.

**Simplifications et écarts** : voir `DECISIONS.md` (jalon 2). En particulier :
- positions toutes provisoires (C) ;
- inventaires du 18e Corps blindé à recouper avec Zamulin (web.archive.org) ;
- répartitions entre brigades de trois corps en C ;
- 167e DI gardée en C.

**Reste pour plus tard** :
- recoupement avec les tableaux de Zamulin quand web.archive.org sera ouvert ;
- organigramme de la 167e DI (de.wikipedia.org) ;
- carte de Bergen à ranger dans `docs/references/` quand elle arrivera ;
- ordres, glisser d'un pion, front élastique (jalon 3).

---

## Jalon 1 — Carte et rendu (✅ validé le 2026-12-16)

| Critère | État | Vérification |
|---|---|---|
| Altitude téléchargée et cuite (ombrage léger) | ✔ | `npm run bake` : tuiles terrarium z13 → grille de 25 m, 880 × 880 (140–260 m) ; ombrage de Horn et teinte hypsométrique légère dans le navigateur |
| Toutes les couches de D §2 en GeoJSON | ✔ | `terrain.geojson` : Psel, plaine inondable et marais, 6 ponts, 3 gués, 2 ponts flottants, voie ferrée en remblai, route Belgorod–Prokhorovka, 3 balki, fossé antichar, villages, 3 sovkhozes, 3 cotes ; test `tests/data/terrain.test.ts` |
| Style des miniatures (C §12) | ✔ à valider | captures dans `docs/captures/jalon-1/` |
| Pan et zoom à 60 i/s | ⚠ non mesurable ici | Pas de carte graphique dans l'environnement (rendu WebGL logiciel SwiftShader) : 24 i/s avec anticrénelage, 37 i/s sans (`?aa=0`), contre 60 i/s pour une scène vide ; coût processeur du rendu 3,7 ms par image (p95), soit une large marge. À confirmer sur une vraie machine (touche `F`) |
| Pions OTAN des corps et divisions, placement provisoire marqué C | ✔ | 5 pions d'armée et de corps au dézoom, 14 pions de division ou de corps blindé au zoom (fondu entre les deux) ; bordure en tirets = position estimée |
| Encart de légende | ✔ | en haut à droite, repliable : armes, échelons, camps, terrain |

**Ce qui existe**
- Données : `terrain.geojson` (206 objets, 38 lieux, provenance sur chacun), `deployment.geojson` (16 QG, C), `oob.de.json` / `oob.su.json` (formations jusqu'à la division), `data/terrain/terrain-types.json` (effets du terrain, `design`).
- Outils : `npm run fetch-elevation`, `npm run bake` (projection Transverse Mercator déterministe, sortie au centimètre, empreinte des sources), validation croisée (types de terrain, emprise, ordre de bataille, déploiement, cuisson à jour).
- Rendu : caméra animée (zoom sous le curseur), relief ombré, zones, lignes à épaisseur écran constante (voie ferrée hachurée, fossé à dents, ravins en tirets), ponts, gués et ponts flottants, étiquettes avec priorités et évitement, pions OTAN, légende, échelle, nord, info-bulles (nom russe, provenance, subordination, commandant), rendu à la demande.
- Tests : 62 tests unitaires, 5 tests de rendu (`npm run test:smoke`), dont un garde-fou de performance.

**Simplifications et écarts** : voir `DECISIONS.md` (jalon 1).

**Reste pour plus tard** : zoom sémantique complet et sélection (jalon 2) ; heure et météo à l'écran (jalon 4) ; recalage du terrain sur une carte topographique d'époque (Berkeley, Indiana) si l'accès le permet.

---

## Jalon 0 — Socle (✅ validé le 2026-12-14)

| Critère | État | Vérification |
|---|---|---|
| `npm run dev` ouvre une page Pixi vide | ✔ | `npm run test:smoke` : canvas WebGL plein écran, aucune erreur console |
| `npm test` passe : PRNG, maths déterministes, géométrie | ✔ | 47 tests : `tests/sim/{rng,dmath,geom,hash}.test.ts`, `tests/schema/schema.test.ts` |
| Les schémas Zod valident un JSON exemple | ✔ | `tests/fixtures/example-{equipment,oob}.json`, ordres avec conditions imbriquées |
| `npm run validate` vérifie toutes les données | ✔ | schéma par fichier + sources référencées + fichiers attendus ; aussi exécuté dans `npm test` |
| Dépôt, `CLAUDE.md`, `docs/` en place et poussés | ✔ | `main` sur `louistchami-hash/wargame-prokhorovka` |

**Ce qui existe**
- `src/sim/core/rng.ts` : xoshiro128** (vérifié contre le code C de référence), flux dérivés par (graine, tour, sous-pas, système), état sérialisable.
- `src/sim/core/dmath.ts` : sin, cos, tan, atan, atan2, asin, acos, exp, log, pow, hypot, ldexp (algorithmes fdlibm), identiques au bit sur tous les moteurs ; précision ≤ 1 ulp environ, empreintes binaires figées par test.
- `src/sim/core/geom/` : vecteurs et caps (0 = nord), segments, polylignes (longueur, projection, tranche, Douglas-Peucker), polygones à trous, enveloppe convexe, index spatial à résultats triés.
- `src/sim/core/hash.ts` : empreinte d'état canonique 64 bits.
- `src/schema/` : schémas Zod de CONCEPTION §3 (provenance, sources, matériel, terrain, unités, niveaux, ordres, scénario, état sauvegardé, relecture) ; JSON Schema exportés dans `schemas/`.
- `data/scenarios/prokhorovka-1943/` : `sources.json` (40 sources de la partie E, toutes « non consultées » pour l'instant), `scenario.json` (horloge 05:00–22:00 MSK stockée en UTC, fuseaux, niveaux et largeurs de front, météo horaire [C], cibles de calibration de D §6).
- ESLint : interdit dans `sim/` le DOM, `Date`, `performance`, `Math.random` et les fonctions `Math` non déterministes, et tout import de `render/`, `ui/`, `client/`, Pixi ou Preact (règle testée).

**Simplifications** : voir `DECISIONS.md` (jalon 0).

**Reste pour plus tard** : Preact (au jalon 2, avec les panneaux) ; Web Worker (jalon 4) ; calcul du lever et du coucher du soleil (avec la météo, au jalon 4).
