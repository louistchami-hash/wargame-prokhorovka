# État d'avancement des jalons

Critères d'acceptation : `PROMPT_COMPLET.md` partie B.3. Légende : ⬜ à faire · 🟨 en cours · 🟦 terminé, en attente de validation · ✅ validé par l'utilisateur.

| # | Jalon | État |
|---|---|---|
| 0 | Socle | 🟦 terminé, en attente de validation |
| 1 | Carte et rendu | ⬜ |
| 2 | Données et hiérarchie | ⬜ |
| 3 | Mouvement et front élastique | ⬜ |
| 4 | Tour simultané | ⬜ |
| 5 | Combat et territoire | ⬜ |
| 6 | Ravitaillement et commandement | ⬜ |
| 7 | Brouillard et IA | ⬜ |
| 8 | Scénario complet | ⬜ |

---

## Jalon 0 — Socle (🟦 2026-12-14)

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
