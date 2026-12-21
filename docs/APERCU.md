# Aperçu jouable en ligne

**Lien** : https://claude.ai/artifact/HTvnwykyUBPGYG7BtfsZUc (artifact privé sur claude.ai, slug `8554b50b-5589-4682-812a-537e673ba451`).

Il s'ouvre dans n'importe quel navigateur, ordinateur ou téléphone, sans rien installer. Il est privé : seul le propriétaire
du compte le voit, et il peut le partager depuis la page de l'artifact. Il est republié à la fin de chaque jalon, et au cours
d'un jalon quand une étape mérite d'être vue. L'historique des versions reste consultable sur claude.ai.

## Publication (pour Claude)

1. `npm run basemap` puis `npm run build:preview` → `dist-preview/` (chemins relatifs, mode « preview »).
2. Vérifier sous une politique de sécurité stricte (pas d'`eval`, pas de `fetch` vers `data:`).
3. Publier **tous** les fichiers de `dist-preview/` avec l'outil de publication d'artifact (`publish_files`, `mode: "replace"`,
   `slug` ci-dessus, `base_version` = version en ligne).

Contraintes de l'hébergement, et choix qui en découlent :
- **On ne publie que notre propre code et nos données.** Pixi et Preact sont chargés depuis `cdn.jsdelivr.net` (versions
  installées, celles des tests ; Preact par une carte d'import) et la police depuis Google Fonts, deux hôtes autorisés dans les
  artifacts. Zod n'est pas utilisé dans le navigateur :
  les données sont validées avant publication par `npm run validate` et les tests.
- Pas d'`eval` : Pixi est chargé avec son module `unsafe-eval`, qui le rend compatible avec cette politique.
- Pas de fichier binaire (`.bin` refusé). Le fond de carte est en tuiles WebP (`basemap/`), produites par `npm run basemap`
  (à lancer avant `npm run build:preview` : les tuiles ne sont pas versionnées).
- Pas de ressource intégrée en `data:` (`assetsInlineLimit: 0`), car `fetch` vers `data:` est interdit.

Si une page reste vide ou affiche « la bibliothèque graphique (Pixi) n'a pas pu être chargée », c'est que `cdn.jsdelivr.net`
est inaccessible depuis le navigateur (pare-feu, extension de blocage).

## Versions publiées
- Jalon 1 : carte et rendu.
- Début du jalon 2 : style « Bergen ».
- Fin du jalon 2 (version `1797417294-ccc7`) : ordre de bataille complet, zoom sémantique, sélection, panneau d'unité.
- Fin du jalon 3 (version `1797429608-32a4`) : zones d'opération, ouverture au survol, verrouillage d'échelon, ordres à la
  souris, fronts et densité, liens au QG, bac à sable.
- Représentation révisée (version `1797441095-cc20`) : vue calme, territoire à 3 états, zones organiques, ordres « défendre
  une zone » et « attaquer », état sur le pion, flèches corrigées.
- Jalon 3.5 « qualité » (version `1797448326-ff64`) : fond de carte pré-rendu, caméra stable, marche en colonne continue,
  chemins visibles, heure d'arrivée, outil « ligne de front » (L), Espace = tour suivant.
- Jalon 4 (version `1797850098-24fa`) : tour simultané (worker, 6 sous-pas, délais, ordres conditionnels), relecture,
  journal, sauvegarde et chargement ; tuiles à 1 m/px ; teinte de territoire selon le contact.
- Reprise du mouvement (version `1797852107-5a8f`) : mouvement en formation (itinéraire commun, dispositifs, cohésion,
  arrêt au contact), initiative réglable, chemins sans escalier.
