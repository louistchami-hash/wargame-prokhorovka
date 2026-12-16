# État d'avancement des jalons

Critères d'acceptation : `PROMPT_COMPLET.md` partie B.3. Légende : ⬜ à faire · 🟨 en cours · 🟦 terminé, en attente de validation · ✅ validé par l'utilisateur.

| # | Jalon | État |
|---|---|---|
| 0 | Socle | ✅ validé (2026-12-14) |
| 1 | Carte et rendu | ✅ validé (2026-12-16) |
| 2 | Données et hiérarchie | 🟨 en cours |
| 3 | Mouvement et front élastique | ⬜ |
| 4 | Tour simultané | ⬜ |
| 5 | Combat et territoire | ⬜ |
| 6 | Ravitaillement et commandement | ⬜ |
| 7 | Brouillard et IA | ⬜ |
| 8 | Scénario complet | ⬜ |

---

## Jalon 2 — Données et hiérarchie (🟨 en cours)

- [x] Style « Bergen » (couleurs vives, pions, légende en deux parties) — captures dans `docs/captures/jalon-2/`
- [x] Aperçu en ligne sur claude.ai (`docs/APERCU.md`)
- [ ] Catalogue de matériel
- [ ] Ordre de bataille complet jusqu'au bataillon, avec provenance
- [ ] Options de scénario
- [ ] Valeur de combat calculée
- [ ] Zoom sémantique animé, ouverture d'une seule formation, sélection (clic, Maj, lasso, double-clic)
- [ ] Panneau d'unité détaillé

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
