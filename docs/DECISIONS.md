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

**Validation du jalon 0 (2026-12-14)** : jalon validé. Valeurs `design` (rayons de commandement, délais d'ordres) et météo en C
validées. Seuil de 10 véhicules au plus pour les pertes allemandes définitives le 12/07 validé ; repère : au plus 16 blindés pour
tout le corps du 11 au 20/07 selon Wheatley (commentaires de la page Dupuy sur la carte de Storozhevoye).

## Jalon 1 — Carte et rendu

### Réseau et sources
- **Hôtes refusés par le service d'environnement.** L'ajout de `web.archive.org`, `api.openstreetmap.org`,
  `overpass.kumi.systems` et `overpass.private.coffee` a été refusé, de même que la création d'un environnement dédié.
  `overpass-api.de` est autorisé, mais il coupe la connexion. → **À faire par l'utilisateur** : ajouter `web.archive.org` dans les
  réglages de l'environnement (nécessaire au jalon 2 pour les pages Zamulin).
- **OSM lu via Overture Maps** (version 2026-11-18, miroir S3 officiel sur `*.amazonaws.com`, déjà autorisé) : c'est la
  distribution officielle des données OSM, sous la même licence. Scripts de recherche dans `tools/research/terrain-2026-12/`.
- Sources consultées : pages Dupuy (cartes de Storozhevoye et d'Oktiabrski, positions des 181e et 170e brigades, adversaires du
  18e Corps blindé), Wikipédia (bataille, ordre de bataille), carte Wikimedia de la nuit du 11/07, photos aériennes allemandes.

### Géographie
- **Emprise** : 22 × 22 km centrés sur 51,00 N, 36,64 E (projection Transverse Mercator WGS84, k0 = 1). Couvre Krasny Oktiabr
  à l'ouest, l'est de Prokhorovka, la Psel au nord et le sud de Belenikhino.
- **Altitude** : modèle de surface SRTM (bâti et arbres compris), environ 5 m au-dessus des cotes nominales (le sommet de 252.2
  sort à 258 m). Sans effet sur le relief relatif.
- **Identifications de lieux** (provenance dans chaque objet) :
  - Oktiabrski = Политотдельский, Komsomolets = Комсомольский [B] ;
  - Storozhevoye = Сторожевое-Первое [B]. Elle concorde avec la photo aérienne (« Prokhorovka à 7,5 km ») et avec Dupuy (« 3,5 km au
    sud de 252.2 ») ;
  - Krasny Oktiabr ≈ Kostroma, et Kozlovka d'après la carte jointe [C] ;
  - Bogoroditskoye à l'extrémité ouest de Vasilyevka, d'après le rapport du 18e Corps cité par Dupuy [C] ;
  - « Ferme Stalinsk » = Сторожевое-Второе [C].
- **Cotes** :
  - 252.2 sur le clocher-mémorial (Звонница), qui coïncide avec le sommet SRTM [B] ;
  - 241.6 et 226.6 sur le sommet SRTM le plus proche de leur position schématique sur les cartes [C].
- **La carte jointe est schématique** : le calage affine sur six villages laisse des résidus de 60 à 590 m. On n'en a tiré que
  la forme du fossé antichar, recalée sur la vraie cote 252.2 [C].
- **Trois balki** : leur existence est confirmée par le rapport du 18e Corps blindé (« trois ravins profonds, de la rive gauche
  de la Psel à la voie ferrée Belenikhino–Prokhorovka »). Leur tracé est dérivé du relief (fond de vallée, bords à +5 m) [C].
  Les autres ravins de la carte ne sont pas encore des objets de terrain : ils restent visibles dans le relief seulement
  (simplification).
- **Fossé antichar** : simple obstacle. Wikipédia (d'après Nipe) raconte des chars soviétiques tombés dans le fossé ; l'annexe le dit
  non documenté par les archives, et Wheatley y situe « la principale zone de destruction ». Aucun épisode n'est scripté.
- **Données actuelles écartées ou marquées C** :
  - plans d'eau (étangs et réservoirs d'après-guerre) écartés ;
  - bandes boisées de moins de 60 m (brise-vent du plan de 1948) écartées ; les autres bois sont en C, sauf le bois de
    Storozhevoye [B], visible sur la photo du 21/06/1943 ;
  - emprises bâties actuelles, plus grandes qu'en 1943 [C] ;
  - routes secondaires actuelles traitées en chemins de terre [C] ; pistes écartées.
- **Voie ferrée** : la ligne Belgorod–Prokhorovka–Koursk est traitée en remblai sur toute sa longueur [C pour la hauteur] ;
  l'embranchement sud-ouest est sans remblai et son existence en 1943 reste à vérifier.
- **Franchissements** : ponts aux traversées routières actuelles ; un gué à Mikhailovka, où Totenkopf franchit la Psel (D §3.4) ;
  deux ponts flottants de Totenkopf ; deux gués supposés ; quatre passages à niveau. **Aucune limite de poids** sans source :
  des Tiger de Totenkopf sont signalés sur la cote 226.6, au nord de la Psel. Les capacités sont à traiter au jalon 3.
- **Types de terrain** (`design`) : champs et steppe par défaut, village, bourg, sovkhoz, bois, ravin, fond de vallée, marais ;
  lignes rivière, ruisseau, route, chemin, voie ferrée, remblai et fossé antichar. Valeurs à équilibrer aux jalons 3 et 5.

### Ordre de bataille provisoire (complété au jalon 2)
- Formations jusqu'à la division. Rattachements tirés de l'ordre de bataille Wikipédia :
  - la **42e Division de fusiliers de la Garde est indépendante** dans la 5e Armée de la Garde, ce qui tranche I12 ;
  - la 52e Division de fusiliers de la Garde relève du 23e Corps de fusiliers de la Garde (6e Armée de la Garde) ;
  - la 183e Division de fusiliers relève du 48e Corps de fusiliers (69e Armée).
- **167e Division d'infanterie** placée sous le IIe Corps blindé SS [C] : Wikipédia la donne au XLVIIIe Corps blindé au 5/07.
  À vérifier au jalon 2.
- **Abréviations sur les pions (Q12)** : abréviations russes translittérées, dans le style de « 181 tbr » : `18 tk`, `5 gv. mk`,
  `9 gv. vdd`, `42 gv. sd`, `5 gv. TA`. Côté allemand : `LSSAH`, `Das Reich`, `Totenkopf`, `167. ID`, `II. SS-PzK`.
- **Positions des QG** : toutes en C, déduites des cartes de la bataille. Le PC de la LSSAH est sur la cote 241.6 (D §2, [A]).
  Le PC de la 5e Armée blindée de la Garde, à Skorovka, est hors carte : son pion est placé près de Prokhorovka. Une formation
  sans QG placé est affichée au barycentre de ses subordonnés (`src/sim/scenario/formationView.ts`, fonction pure).
- Absents dès le départ (Q7) : détachement Trufanov, 53e Régiment de chars de la Garde, 26e Brigade blindée de la Garde.
  Ils ne sont pas dans les données.

### Rendu
- **Deux étages de pions** au jalon 1 : formations racines (armées, IIe Corps blindé SS) sous 0,085 px/m, divisions et corps
  blindés au-dessus, avec un fondu. Les corps de fusiliers ne sont pas encore affichés. Le zoom sémantique complet (ouverture
  d'une formation, régiments, bataillons) arrive au jalon 2. Le seuil est paramétrable dans `src/render/palette.ts`.
- **Bordure en tirets** = position estimée (C) ; elle figure dans la légende.
- **Lignes à épaisseur écran constante** : redessinées quand l'échelle change d'un facteur 1,4, simplifiées à un demi-pixel.
  Hachures et tirets ont un espacement minimal en mètres.
- **Rendu à la demande** : rien n'est redessiné au repos. L'anticrénelage matériel se désactive avec `?aa=0`.
- **Couleurs** : Allemands gris `#9a9da1`, Soviétiques rouge brique `#b5473d`, symboles noirs. Fond clair et ombrage léger.
- **Police** : Roboto Condensed (Apache 2.0), embarquée via `@fontsource` : aucune dépendance réseau.
- **Interface en DOM simple** : légende, échelle, info-bulle, en-tête. Preact arrivera au jalon 2 avec le panneau d'unité.
- **Commandes provisoires** : glisser (bouton gauche ou milieu) déplace la carte, molette, flèches, `+` / `−`, Origine.
  Au jalon 3, glisser une unité donnera un ordre ; le déplacement de la carte restera sur le fond de carte et au bouton du milieu.
- **Performance** : impossible de mesurer 60 i/s sans carte graphique. Le test de rendu borne le coût processeur à 8 ms par image
  (mesuré : 3,7 ms au 95e centile).

**Validation du jalon 1 (2026-12-16)** : jalon validé. Gris pour les Allemands et rouge pour les Soviétiques validés.
167e Division d'infanterie : rattachement gardé en C, à vérifier au jalon 2.

## Jalon 2 — Données et hiérarchie

### Style (demande du 2026-12-16 ; référence « carte de Bergen », pas encore reçue : consignes écrites appliquées)
- Couleurs plus vives : bois plus verts, eau plus bleue, relief un peu plus marqué.
- Pions plus grands (46 × 30 px pour une division, 54 × 36 pour un corps ou une armée), cadre noir épais (2,6 px) et légère
  ombre portée. Taille au-dessus, nom en dessous, **formation mère à la verticale sur le côté droit**. La formation mère est la
  division pour un élément plus petit, sinon le parent direct (`motherFormation()`).
- Légende en deux parties : 11 types d'unités et tailles de XXXX à I, plus les couleurs des camps et la position provisoire.
  Le terrain est dans une section repliée.
- Nouveaux symboles :
  - parachutiste : X et voilure ⌣ ;
  - artillerie automotrice : point et chenille ;
  - canon d'assaut : chevron et chenille ;
  - génie ;
  - QG : hampe ;
  - antiaérien.
- Noms de lieux en gras avec halo blanc ; voie ferrée en trait noir hachuré sur fond blanc.

### Aperçu en ligne (demande de l'utilisateur : voir le jeu sans rien installer)
- **Choix** : artifact privé sur claude.ai, republié à chaque jalon (`docs/APERCU.md`). Il s'ouvre sur ordinateur et sur
  téléphone, sans compte GitHub ni hébergement.
- **Alternative écartée pour l'instant** : GitHub Pages, qui demande un dépôt public ou un abonnement payant pour un dépôt privé,
  et un réglage à faire par l'utilisateur.
- Conséquences techniques :
  - Pixi depuis jsDelivr et police depuis Google Fonts en mode « preview » ;
  - pas de Zod dans le navigateur ;
  - altitude en base64 (`elevation.json`, format de cuisson `bake-terrain/2`) ;
  - pas de ressource en `data:`.
- Ajouts pour le téléphone : légende repliée sur écran étroit, zoom au pincement. Le jeu reste conçu pour souris et clavier (Q13).
