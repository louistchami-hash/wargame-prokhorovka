# Journal des décisions

Décisions prises en cours de route. Les décisions de départ sont dans `PROMPT_COMPLET.md` (partie B)
et `CONCEPTION_V1.md` ; on ne les recopie pas ici. Format : date, jalon, décision, raison.

## Mise en place

- **2026-12-14 · Dépôt.** La session ne pouvait pas créer de dépôt (droits de l'application GitHub).
  Le dépôt privé `louistchami-hash/wargame-prokhorovka` a été créé à la main par l'utilisateur, puis relié.
- **2026-12-14 · Réseau.** Hôtes ajoutés à l'environnement : Wikipédia, Wikimedia, dupuyinstitute.org,
  armchairgeneral.com, overpass-api.de, tuiles OSM et OpenTopoMap, ueaeprints.uea.ac.uk, Berkeley,
  Indiana, warfarehistorynetwork.com, tankmuseum.org, migflug.com, puis armchairgeneral.com (sans www, cible de la
  redirection). Test du 2026-12-14 : Wikipédia, Dupuy, tuiles OSM et OpenTopoMap, PDF de l'UEA, Berkeley, Warfare History
  Network et Tank Museum répondent. **Problèmes côté sites** (pas le réseau) : les pages Zamulin d'ArmchairGeneral
  répondent 404 (adresse déplacée), Indiana `node/3219` répond 404, migflug.com renvoie 403 aux robots, Overpass coupe
  la connexion. À traiter au jalon 1 (autre adresse, archive, ou autre instance Overpass).
- **2026-12-14 · Branche.** Travail directement sur `main` (projet solo, dépôt neuf, commits et push demandés
  à chaque étape).
- **2026-12-14 · Arborescence.** La racine `prokhorovka/` de CONCEPTION_V1 §1.2 est la racine du dépôt.

## Jalon 0 — Socle

- **Versions.** TypeScript **6.0.x** et non 7.0 : typescript-eslint n'accepte pas encore TS ≥ 6.1. Zod **4** : son export
  `z.toJSONSchema` remplace `zod-to-json-schema`. Vite 8, Vitest 5, Pixi 8.23, Playwright 1.63 (version du Chromium installé).
- **Preact pas encore installé** : aucun panneau au jalon 0. Il arrivera au jalon 2 avec le panneau d'unité.
- **Provenance plus stricte que prévu.** `C` exige une `note` (comme prévu) ; `A` et `B` exigent en plus au moins une
  `source`. Les clés inconnues sont refusées partout (`strictObject`), pour attraper les fautes de frappe dans les JSON.
- **Source « compilation ».** Les chiffres repris de la partie D citent `prompt-partie-d` (l'annexe elle-même) et, quand
  elle l'indique, la source primaire. Ils seront recoupés quand les sites seront consultés. Le champ `status` de chaque source
  dit si elle a été consultée (`unconsulted`, `consulted`, `inaccessible`, `offline` pour les livres).
- **Fuseaux horaires (Q3).** Le scénario déclare des décalages fixes (MSK = UTC+3, BER = UTC+2, UTC) au lieu d'utiliser la base
  horaire du navigateur : c'est identique partout. `clock.sideZone` donne le fuseau des rapports de chaque camp ;
  `displayZone: "playerSide"` affiche par défaut l'heure du camp joué. Début : `1943-07-12T02:00:00Z` = 05:00 MSK, 17 tours.
- **Météo indexée par tour** (et non par heure), une entrée par tour, contrôlée par le validateur. Valeurs horaires en `C` :
  seul le motif « nuages bas le matin, orages l'après-midi » est sourcé [B]. Hypothèse provisoire : orages de 13:00 à 17:59 MSK.
  À recaler sur les sources au plus tard au jalon 5 (aviation).
- **Objectifs** : `place` renvoie à l'identifiant d'un lieu nommé du terrain ; la position n'est plus dupliquée (écart avec
  CONCEPTION §3.6). Liste vide tant que le terrain (jalon 1) et les conditions de victoire (jalon 8) n'existent pas ;
  `victory` est facultatif d'ici là.
- **Niveaux** : `frontage_km` est facultatif pour l'armée et le corps (agrégats jamais manœuvrés). Valeurs `design` proposées,
  à équilibrer : rayon de commandement armée 40 km, corps 20, division 10, régiment 5, bataillon 2 ; délai d'ordres de base
  120, 90, 60, 30 et 10 min ; largeurs de C §6.1, plus des variantes par arme au bataillon (fusiliers 0,4/1,2/3 km,
  chars 0,3/0,8/2 km) et des modificateurs de posture (attaque ×0,7 … réserve ×0,5).
- **Distances d'engagement** (`design`) : 1 000 m par défaut, 1 500 m blindés, antichars et canons d'assaut, 2 000 m chars lourds,
  800 m fusiliers.
- **Calibration** : 20 graines, 80 % des parties dans les plages (`design`, CONCEPTION §6 point 2). « Très peu de pertes
  définitives allemandes » est traduit par un seuil de test de 10 (`design`, à discuter).
- **Usure (Q9)** : champs `attritionDefault` (par camp) et `attritionByDivision` prévus dans le scénario ; valeurs au jalon 2.
- **Renforts optionnels (Q7)** : un renfort peut porter `enabledBy: { option, choice }` (blindés « en route » du 18e Corps).
- **Couleurs provisoires** des camps : Allemands gris `#9a9da1`, Soviétiques rouge brique `#b0473a` ; à valider au jalon 1
  face aux miniatures.
- **Origine de la carte provisoire** (51,00 N, 36,62 E) ; elle sera fixée au jalon 1 avec l'emprise réelle.
- **Simplification `dpow`** : exposant entier exact ; exposant réel via exp(y·log x), précision réduite pour des résultats
  énormes (sans effet sur le jeu).
- **Empreinte d'état** : hachage 64 bits non cryptographique (deux FNV-1a mélangés). Suffisant pour détecter une
  désynchronisation, pas pour la sécurité. Les `Map` et `Set` sont refusés dans l'état (ordre non garanti).
- **Sauvegarde** : la grille d'influence est sérialisée en base64 avec ses dimensions ; les ordres sont stockés en
  `{ order, runtime }`.
- **Validation** : un fichier JSON sans règle connue est une erreur. Le terrain et les plans d'IA, dont les schémas viendront aux
  jalons 1 et 7, produisent pour l'instant un avertissement.
