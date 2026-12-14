# Wargame Prokhorovka

Wargame opératif à mouvement libre (sans hexagones), dans le navigateur.
Scénario de la V1 : **Prokhorovka, 12 juillet 1943**, de 05:00 à 22:00 (heure de Moscou), tours d'une heure en simultané (WEGO).

Le cahier des charges et la conception sont dans [`docs/`](docs/) :
[`PROMPT_COMPLET.md`](docs/PROMPT_COMPLET.md), [`CONCEPTION_V1.md`](docs/CONCEPTION_V1.md),
l'avancement dans [`JALONS.md`](docs/JALONS.md) et le journal des décisions dans [`DECISIONS.md`](docs/DECISIONS.md).

## Lancer le jeu

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
npm run dev        # ouvre le jeu sur http://localhost:5173
npm test           # tests du moteur et des schémas
npm run validate   # validation des données (schémas Zod)
npm run test:smoke # test de fumée du rendu (Playwright ; ailleurs : npx playwright install chromium)
```

## Organisation

| Dossier | Contenu |
|---|---|
| `data/` | Données pures en JSON : matériel, scénarios, terrain, sources |
| `src/schema/` | Schémas Zod et types inférés |
| `src/sim/` | Moteur pur et déterministe (Web Worker) |
| `src/render/` | Rendu PixiJS |
| `src/ui/` | Interface et interactions |
| `tools/` | Scripts Node : altitude, cuisson du terrain, validation, calibration |
| `schemas/` | JSON Schema générés depuis Zod (autocomplétion dans l'éditeur) |
| `tests/` | Tests Vitest (`*.test.ts`) et Playwright (`e2e/*.spec.ts`) |
