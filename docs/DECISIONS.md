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

### Catalogue de matériel et organigrammes théoriques
- `data/equipment/equipment.json` : 68 types (chars, canons d'assaut, chasseurs de chars, artillerie, antichars, antiaériens,
  groupes d'infanterie, mitrailleuses, mortiers, véhicules). Tranches de distance 0 / 500 / 1000 / 1500 / 2000 / 3000 m.
  - Blindage, inclinaison et pénétration issus de Wikipédia quand l'article les donne [B] (31 sources techniques dans
    `data/sources.json`, ex. Pz IV 80/30 mm, T-34 45 mm à 60°, KwK 40 106/96/85/74 mm).
  - Le reste (probabilités de coup au but, fiabilité, consommation, silhouette…) est en C avec une note. Les coefficients de jeu
    sont `design`.
- `data/toe/toe-1943.json` : 60 organigrammes théoriques de bataillon (allemands SS et Heer, soviétiques), **tous en C**. Ils ne
  servent qu'à compléter le matériel non couvert par un inventaire constaté, et à répartir un inventaire entre bataillons.

### Ordre de bataille (342 unités jusqu'au bataillon : 107 allemandes, 235 soviétiques)
- Les QG sont des éléments de niveau bataillon (`isHQ`, `hqOf`) : une formation est un agrégat de ses éléments (principe 1).
- **Inventaires constatés** par formation (6 allemands, 28 soviétiques), répartis entre les bataillons au prorata de leur
  organigramme (méthode du plus fort reste) :
  - LSSAH : inventaire complet de la Kursk Data Base au soir du 11/07 [A], avec le matériel en réparation (8 Pz III lang,
    31 Pz IV lang, 9 Tiger) ; Das Reich et Totenkopf : chars et canons d'assaut [A] ;
  - 29e Corps blindé : rapports d'archives cités par le Dupuy Institute [A] ;
  - 18e Corps blindé : tableaux de Zamulin repris dans l'annexe D [A], **à recouper** avec la page ArmchairGeneral archivée quand
    web.archive.org sera ouvert ;
  - répartitions entre brigades du 2e Corps blindé de la Garde, du 2e Corps blindé et du 5e Corps mécanisé de la Garde : C.
- `exhaustive` : un inventaire peut déclarer complètes certaines catégories (ex. chars) ; l'organigramme n'y ajoute alors rien.
  Sans cela, les types de chars de l'organigramme absents de l'inventaire faisaient passer la LSSAH de 56 à 58 chars.
- Désignations et rattachements connus en B ; numéros de régiments ou de bataillons cités de mémoire, et composition des
  formations sans source, en C avec une note (« à vérifier »).
- **Unités absentes** du scénario : détachement Trufanov (avec les 11e et 12e Brigades mécanisées de la Garde et le 1er Régiment
  de motocyclistes de la Garde), 53e Régiment de chars de la Garde, 26e Brigade blindée de la Garde (décision Q7), 97e Division de
  fusiliers de la Garde (hors de l'emprise de la carte), 10e et 31e Corps blindés.
- Artillerie hors des divisions (décision Q8) : un régiment de Nebelwerfer au IIe Corps blindé SS, un régiment de lance-roquettes à
  la 5e Armée blindée de la Garde. Aucun chiffre trouvé dans les sources consultées : C.
- **Recoupements avec le Dupuy Institute** (pages consultées, référencées dans `sources.json`) :
  - inventaire de la LSSAH le 11/07 au soir, et Tiger de la Totenkopf (10 ou 11 selon le rapport : option de scénario) ;
  - 27 StuG III opérationnels à Das Reich le 11 au soir ;
  - organisation du II./SS-Pz.Rgt 1 : débattue (trois ou quatre compagnies moyennes, ou un bataillon de remplacement en plus).
    Modélisée avec quatre compagnies, la 6e Compagnie à 7 chars [A] ;
  - 29e Corps blindé : rapports de combat. **Les 32e et 31e Brigades y sont en deux échelons** (32e devant, 31e derrière, 25e au
    sud de la voie ferrée), alors que l'annexe D les fait attaquer en ligne. Les deux lectures restent ouvertes : ce sera le plan
    de l'IA qui tranchera (jalon 7) ;
  - 18e Corps blindé : plan d'attaque en trois échelons ; « un régiment antichar de 57 mm » au deuxième échelon, sans numéro ni
    dotation (C) ; positions des 181e et 170e Brigades.
- **167e Division d'infanterie** (vérification demandée le 16/12) :
  - l'ordre de bataille de Koursk (Wikipédia) la place au XLVIIIe Corps blindé le 5/07 ;
  - l'infobox de l'article Wikipédia sur la bataille de Prokhorovka range « 167th Infantry Division (elements of) » sous le
    IIe Corps blindé SS le 12/07 ;
  - le rattachement au IIe Corps SS est donc cohérent (reprise d'une partie du secteur de Das Reich, D §3). **Gardée en C** comme
    demandé : la composition et l'effectif des éléments présents ne sont pas sourcés ;
  - le GR 315 est confirmé comme régiment de la division (bibliographie de l'article anglais). Les GR 331 et 339 sont cités de
    mémoire : l'article allemand qui donne l'organigramme est sur de.wikipedia.org, bloqué dans cet environnement.

### État initial et options de scénario
- Effectifs et matériel non couverts par un inventaire : organigramme × (1 − usure).
  - Usure par défaut (`design`) : Allemands 20 % (une semaine de combats), Soviétiques 10 % (décision Q9).
  - Usure par division (`design`) : 18e et 29e Corps blindés 5 % (frais), 2e Corps blindé 35 %, 52e Division de fusiliers de la
    Garde 60 % (D §4), etc.
- État de départ (moral, fatigue, expérience, cohésion) par camp et par division, `design`, avec une note par division.
- Postures par défaut : chars et unités mécanisées soviétiques en réserve, le reste en défense. Les ordres viendront au jalon 3.
- Positions : 272 positions placées à la main (`deployment.geojson`, toutes en C) ; les autres en couronne autour du QG parent
  (calcul déterministe).
- Options : inventaire allemand (détaillé, 211 chars, ou registres du corps, 232) ; Tiger de la Totenkopf (10 ou 11) ; blindés du
  2e Corps blindé (59 ou 81) ; renforts du 18e Corps blindé (absents, ou à midi : 26 T-34, 5 T-70, 2 Churchill).

### Valeur de combat
- Calculée, jamais saisie (C §8) : `src/sim/systems/combatValue.ts`. Quatre catégories (blindés, antichars, infanterie,
  artillerie), à partir du matériel opérationnel, multipliées par un facteur d'état (moral × cohésion × fatigue × munitions).
- Coefficients `design`, provisoires : la formule complète du combat (distance, cible, terrain) et la calibration viendront au
  jalon 5.

### Zoom sémantique, sélection et panneau d'unité
- Quatre échelons affichés selon l'échelle : armées et corps, divisions, régiments et brigades, bataillons
  (`ZOOM_TIERS`). L'échelon courant est écrit à côté de l'échelle graphique.
- Éclatement et regroupement animés (340 ms) : les subordonnés partent de la position de leur formation et y reviennent en
  s'effaçant. La position d'une formation est celle de son QG, sinon le barycentre de ses subordonnés.
- **Gestes** (souris et clavier, décision Q13) :
  - clic : sélectionner ; Maj + clic : ajouter ou retirer ; clic dans le vide : tout désélectionner ;
  - Maj + glisser : lasso à main levée ;
  - double-clic sur une formation : l'ouvrir (elle seule) et sélectionner ses subordonnés ; sur un élément : sélectionner sa
    formation ; dans le vide : refermer ;
  - Alt maintenu au-dessus d'une formation : l'ouvrir le temps du survol ;
  - Échap : tout désélectionner et refermer.
- Le glisser d'un pion et le tracé au clic droit sont réservés aux ordres (jalon 3) : à ce jalon, glisser déplace la carte.
- **Panneau d'unité** (Preact), en lecture seule :
  - rattachement cliquable, chef ;
  - effectifs, matériel par groupe et par état (opérationnel, endommagé, en réparation, détruit), avec la provenance des
    inventaires (note dépliable) et la part venant de l'organigramme ;
  - état, ravitaillement, posture, front (jalon 3), valeur de combat par catégorie ;
  - compagnies quand elles sont connues, et liste des subordonnés.
  - Une sélection multiple affiche un résumé (hommes, blindés, valeur de combat), sans compter deux fois une unité incluse
    dans une autre.
- L'interface garde son état dans des signaux Preact (`src/ui/state.ts`). La carte les reçoit par des méthodes
  (`setSelection`, `setOpened`) : le rendu ne dépend pas de Preact.
- Aperçu en ligne : Preact chargé depuis jsDelivr par une carte d'import, comme Pixi. Seul notre code est publié.

## Jalon 3 — Mouvement et front élastique

### Validation du jalon 2 et retours (2026-12-16), traités en début de jalon
- **Zones d'opération** :
  - chaque formation affichée a une bulle translucide de la couleur du camp, à contour marqué, qui englobe tous ses éléments.
    C'est l'enveloppe de C §5.3 : enveloppe convexe des positions et des fronts, élargie avec des coins arrondis
    (`sim/systems/envelope.ts`) ;
  - un élément à plus de 3 fois la distance médiane (et à plus de 3 km) n'agrandit pas la bulle : il y est relié par un trait
    (C §5.3, design) ;
  - la formation parente ouverte (division au niveau des régiments, régiment au niveau des bataillons) garde un contour en
    tirets, sans remplissage marqué.
- **Ouverture au survol** :
  - une formation s'ouvre après 550 ms au-dessus de son pion, ou tout de suite avec Alt ;
  - elle reste ouverte tant que le pointeur est dans sa zone, et se referme 400 ms après en être sorti ;
  - les ouvertures s'empilent (division, puis régiment dedans) ;
  - un clic dans la zone, hors des pions, sélectionne la formation ouverte ;
  - case « Ouvrir au survol » pour désactiver ; préférence gardée dans le navigateur.
- **Verrouillage d'échelon** :
  - sélecteur Auto / Corps / Division / Régiment / Bataillon ; le niveau verrouillé ne suit plus le zoom ;
  - l'échelle graphique indique « (verrouillé) » ; préférence gardée dans le navigateur.
- Style : inchangé à la demande de l'utilisateur.

### Mouvement (C §9.1, CONCEPTION §4)
- **Grille de coût** par classe de mobilité, au pas `gridCell_m` (50 m) : temps de traversée de chaque cellule.
  - Zones : multiplicateur du type de terrain, le plus pénalisant l'emporte.
  - Routes et chemins : vitesse sur route × coefficient du type de ligne.
  - Obstacles linéaires (Psel, ruisseaux, remblai, fossé antichar) : interdits ou ralentis selon `terrain-types.json`, sauf
    autour (90 m) des franchissements de la ligne.
  - Effet des franchissements (design, `CROSSING_EFFECT`) :
    - ponts et passages à niveau : passage normal ;
    - ponts flottants : + 2 min ;
    - gués : + 10 min, + 20 min pour les roues, + 5 min à pied.
  - Construite à la demande : environ 15 à 25 ms par classe.
- **Chemins** : A* à 8 voisins sans couper les coins, puis lissage par raccourcis en ligne droite qui ne coûtent pas plus cher.
  - Résultat : chemins à angle libre, sans escalier, de 2 à 25 ms d'un bout à l'autre de la carte.
  - Simplification : A* lissé plutôt que Theta* ; le résultat visible est équivalent.
- **Vitesses de marche** par classe (`scenario.json`, `scale.marchRate_kmh`, design) :

  | Classe | Route (km/h) | Tout-terrain (km/h) |
  |---|---|---|
  | Blindés moyens | 15 | 7 |
  | Blindés lourds | 12 | 6 |
  | Blindés légers | 16 | 8 |
  | Semi-chenillés | 15 | 7 |
  | Roues | 20 | 6 |
  | Artillerie hippomobile | 5 | 3,5 |
  | À pied | 4 | 3 |

  Ce sont les valeurs de C §9.1, étendues aux autres classes.
- Classe d'un élément (règle de design, `sim/systems/mobility.ts`) :
  - celle de ses blindés les plus nombreux ;
  - sinon semi-chenillés ou roues s'il est motorisé ;
  - sinon traction hippomobile s'il a des canons ;
  - sinon à pied.
- **Avance** par pas d'une minute, la vitesse suivant la cellule traversée. En marche : posture « marche », pas de front.
  À l'arrivée : front déployé (ligne reçue, sinon largeur optimale face au cap) et posture « défense ».
- **Simplifications signalées** (prévues aux jalons suivants) :
  - pas d'encombrement des ponts ni des routes ;
  - pas de ralentissement de nuit ni au contact ;
  - pas de colonne de marche : une formation se déplace en gardant les places relatives de ses éléments ;
  - pas de menu de posture.

### Front élastique (C §6)
- Seuls les éléments de combat tiennent un front : pas les QG, l'artillerie, l'antiaérien ni les transmissions, ni les
  éléments en réserve ou en marche.
- Largeurs : `scale.levels[*].frontage_km` (par arme) × modificateur de posture (design, jalon 0).
- Front de départ : face à l'élément ennemi le plus proche, sur la largeur optimale.
- **Densité** = valeur de combat effective (matériel × état) / largeur tenue. La bande est dessinée du côté de l'ennemi :
  épaisseur, opacité et couleur passent de « mince » (pâle) à « solide » (foncée) sur une échelle logarithmique, de 0,7 à
  60 par km (réglage d'affichage).
- **Ligne à tenir** (clic droit glissé, ordre `hold`), répartie par le QG (`sim/game/plan.ts`) :
  - **réserve** : un élément de combat sur trois par défaut, réglable (aucune, 1/4, 1/3, 1/2) ; ce sont les plus éloignés
    de la ligne. Ils se placent 1,5 km derrière le secteur de leur formation ;
  - éléments en ligne : rangés par sous-formation puis par position le long de la ligne ;
  - largeurs **au prorata de la valeur de combat**, bornées par [min, max] de chaque élément ;
  - ligne trop longue : trous répartis entre les éléments ; ligne trop courte : recouvrement ;
  - soutiens derrière leur secteur (design) : QG à 1,2 km, artillerie à 2,5 km, autres à 1,5 km ;
  - plusieurs unités sélectionnées se partagent la ligne au prorata de leur valeur de combat, dans l'ordre où elles sont
    le long du tracé ; chacune répartit ensuite sa part.
- **Poignées d'étirement** :
  - au bout du front d'un élément arrêté et sélectionné : l'autre bout reste fixe, la longueur est bornée à [min, max] ;
  - au bout de la ligne d'une formation sélectionnée : elle est redistribuée ;
  - les deux donnent un nouvel ordre `hold`.
- Un ordre plus récent remplace les tâches des éléments concernés ; un ordre direct à un élément le marque « ordre propre »
  (décision Q11).

### Enveloppes et liens au QG (C §5.3)
- Lien de chaque pion affiché vers le QG dont il dépend :
  - celui de sa formation ; pour un élément de QG, celui de la formation supérieure ;
  - à défaut, le premier QG ancêtre placé.
- Qualité du lien (design) : 1 jusqu'au rayon de commandement du QG (`commandRadius_km` de son échelon), puis décroissance
  linéaire jusqu'à 0 à deux rayons.
- Affichage :
  - bon : fil fin et discret ;
  - dégradé : orange ;
  - faible : pointillés rouges ;
  - rompu : pointillés rouges clignotants.
- Les malus (délai d'ordres, cohésion, ravitaillement, artillerie) viendront au jalon 6.

### Bac à sable
- Barre en haut de la carte :
  - heure (05:00, heure de Moscou) ;
  - « Avancer de 10 min » (touche N), qui exécute le mouvement du moteur ;
  - réserve des lignes, « Annuler les ordres » de la sélection, « Recommencer ».
- Le jalon 4 branchera le même moteur sur le tour simultané.
- Déterminisme testé : mêmes ordres, même empreinte d'état.

### Interaction
- Le glisser d'un pion donne un ordre (C §7) ; le glisser sur le fond de carte la déplace toujours.
- Le pion glissé entraîne toute la sélection s'il en fait partie.
- Le chemin s'affiche pendant le glisser, en rouge s'il n'existe pas.
- Liens et ordres sont dessinés en mètres : ils ne sont redessinés qu'au changement d'état, d'aperçu ou d'échelle (par
  paliers), pas pendant un déplacement de la carte. Coût processeur du rendu : environ 5 ms par image (p95) ici.

### Représentation révisée (demande et maquettes validées le 2026-12-16) — remplace C §6, §7 et §12 sur ces points
Références de l'utilisateur : Command Ops 2 (empreinte d'un ordre « défendre »), cartes de contrôle du terrain de l'ISW,
Unity of Command (interface épurée, état sur le pion). Proposition et maquettes : `docs/propositions/`.

**C §6 révisé — zones de responsabilité (plus de lignes)**
- Plus de bande de front ni de « ligne à tenir ». Un élément qui défend tient une **zone** : largeur face à l'ennemi,
  profondeur, surface. La **densité** est la valeur de combat effective par km² (base du combat au jalon 5).
- **Défendre une zone** (ordre `defend`, à tout niveau de la hiérarchie) :
  - l'empreinte tracée est **coupée par le terrain** : on ne garde que la partie accessible depuis l'unité sans franchir
    la Psel ni un ravin ; Maj au relâcher autorise le franchissement (« ordre explicite ») ;
  - le QG range ses éléments de combat en échelons dans la profondeur : premier échelon dans les 40 % avant, second au
    milieu, réserve à l'arrière ; dans chaque échelon, des secteurs au prorata de la valeur de combat ; soutiens et QG à
    l'arrière ;
  - **parts des échelons par camp** (`scenario.json`, `sides.*.doctrine`, design) :
    - Soviétiques : défense 70 / 20 / 10 %, attaque 65 / 30 / 5 % ;
    - Allemands : défense 60 / 15 / 25 % (réserve mobile), attaque 60 / 25 / 15 % ;
  - le compromis se voit dans la forme : large et peu profonde (couvre, se fait percer) ou étroite et profonde (solide,
    laisse des trous).
- **Zones affichées** : champ d'influence par unité (noyau gaussien de 650 m en distance géodésique : la Psel et les
  ravins arrêtent l'influence), partage de l'espace dans chaque camp (chaque point à l'unité la plus influente, au-dessus
  d'un seuil propre à l'échelon), contour par marching squares lissé (Chaikin). Deux voisines ont la même frontière :
  aucune superposition (testé). La Psel n'appartient à aucune zone.
- Simplification : les éléments n'ont une zone qu'après un ordre « défendre » ; au départ, seul leur cap est fixé.

**C §7 révisé — ordres**
- Clic droit glissé **en boucle** : défendre une zone ; **en trait** : attaquer le long d'un axe. Une boucle est
  reconnue quand les extrémités du tracé sont proches (moins de 60 px ou du quart de sa longueur). Touches de secours,
  maintenues pendant le tracé : **Z** (zone), **A** (attaque).
- Glisser un pion : mouvement (inchangé). **R** : mise en réserve (les éléments s'arrêtent, quittent leur zone).
- Plusieurs unités sélectionnées : la zone est partagée entre elles (chaque point à la plus proche) ; l'axe d'attaque est
  décalé pour chacune.
- **Attaque** : premier échelon jusqu'au bout de l'axe (posture attaque), second à 60 % (progression), réserve à 25 %,
  soutiens sur place ; les éléments suivent les sommets de l'axe.
- **Poignées** de l'empreinte (formation ou élément sélectionné) : avant et arrière (profondeur), gauche et droite
  (largeur) ; l'empreinte est étirée depuis le bord opposé et l'ordre redonné.

**C §12 révisé — vue calme**
- **Par défaut** : pions et territoire, rien d'autre.
- **Territoire à trois états** (calcul provisoire jusqu'à la carte d'influence du jalon 5 : influence des deux camps,
  noyaux de 1,5 km sur une grille de 200 m, arrêtée par la Psel et les ravins) :
  - teinte douce et désaturée du camp qui contrôle ;
  - hachures fines (0,8 px) et peu contrastées aux deux couleurs là où c'est disputé ;
  - rien en terrain neutre ; aucune ligne de front tracée.
- **Survol** : zone de l'unité (remplissage léger qui s'estompe vers les bords, contour fin tracé à l'intérieur), son
  lien au QG, info-bulle courte (rattachement, force, ordre en cours, état).
- **Sélection** : ses ordres (empreinte et échelons, flèches), son chemin (celui de l'élément, ou du QG d'une formation),
  ses poignées ; panneau d'unité.
- **Calques optionnels** (boutons, préférence gardée) : Zones (toutes les unités affichées), Liens QG, Densité.
- **État sur le pion** : 5 points de force en bas du cadre (1 point = 20 % de la valeur de combat de départ) ; 2 pastilles
  au plus, alertes d'abord : ⊘ hors ravitaillement, ! désorganisé, ≡ retranché, R en réserve ; les autres dans
  l'info-bulle. Pas de pastille « en mouvement ». Rouge réservé aux alertes.
- **Flèches d'attaque** (corrigées après la vue 3 des maquettes) :
  - grosse flèche pleine à la couleur du camp, contour sombre fin, légère ombre ;
  - corps courbe et lisse (spline de Catmull-Rom centripète) qui part de l'unité et suit l'axe, largeur légèrement
    décroissante, pointe alignée sur la tangente finale ;
  - contour calculé par décalage de la courbe de part et d'autre, demi-largeur bornée par le rayon de courbure local :
    jamais d'auto-intersection (test automatique sur 200 axes au hasard, en S et en épingle) ;
  - second échelon : flèche distincte, plus fine, en tirets, qui part derrière la première et suit le même axe, décalée
    sur le côté ;
  - étiquettes petites, à côté (jamais sur la flèche), seulement à la sélection.
- Retirés : bandes de front, liens au QG permanents, enveloppes convexes.
- Performance : noyaux d'influence mis en cache par position ; zones calculées seulement pour l'unité survolée (toutes
  avec le calque) ; préchauffage quand la carte est au repos. Coût du rendu ici : 5 à 7 ms par image (p95).

## Jalon 3.5 — Qualité (demande du 2026-12-16)

### Fond de carte : raster pré-rendu plutôt que MapLibre
- **Choix** : un fond **pré-rendu une fois** par un script (`npm run basemap`), affiché sous Pixi par tuiles WebP de 1024 px
  sur 3 niveaux (8, 4 et 2 m/px ; 166 tuiles, 4,6 Mo). Le niveau grossier est chargé au départ, les autres à la demande
  selon le zoom.
- **Pourquoi pas MapLibre GL JS** (proposé par l'utilisateur) : il fonctionnerait dans l'aperçu (CDN autorisé, workers en
  `blob:`), mais il impose une projection Web Mercator et sa propre caméra (réécriture de la caméra, du survol, des gestes),
  un second contexte WebGL, et des polices de glyphes à héberger (on ne publie pas de fichiers de polices tiers). Il ne
  sait pas faire les bords flous, l'ombrage fondu ni les textures que demande la direction artistique. Le pré-rendu donne
  la maîtrise complète du style, un rendu identique partout et un coût d'affichage quasi nul.
- **Chaîne** : `tools/basemap/clean.py` (shapely : fermeture puis ouverture morphologiques, suppression des miettes,
  simplification, lissage de Chaikin ; bois 113 → 103 polygones) → `tools/basemap/renderer.js` (Canvas 2D dans Chromium
  via Playwright : ombrage de Horn multiplié, teinte hypsométrique légère, papier, bois texturés à bord net et ombre
  douce, eau à contour et cœur clair, routes à liseré, voie ferrée à traverses, fossé antichar à dents, symboles de
  franchissement ; motifs ancrés dans le monde pour éviter les coutures entre tuiles) → `public/basemap/`.
- Les tuiles ne sont pas versionnées (`.gitignore`) : `npm run basemap` avant `npm run build:preview` (1 min 15 s).
- Les étiquettes, pions, zones et ordres restent dessinés par Pixi (nets à tout zoom, interactifs).
- **Limites** : au-delà de 0,5 px/m le fond est légèrement adouci (2 m/px agrandi) ; zoom maximal ramené à 1,2 px/m.
  L'ancien relief calculé dans le navigateur et les couches vectorielles de terrain sont supprimés ; le raster d'altitude
  n'est plus chargé par le client (il sert au pré-rendu).
- **Comparaison avec les miniatures** (faite sur les captures) : bois verts et texturés, Psel bleu vif avec contour,
  villages à ombre portée, routes à liseré, relief visible : rapprochés. Restent plus pâles que les miniatures : la teinte
  de territoire voile un peu le fond (choix de la vue calme) ; pas de champs cultivés dessinés (pas de donnée fiable).

### Caméra
- La caméra ne bouge plus jamais sans action : plus de recentrage forcé au zoom, au dézoom ni au changement d'échelon ; le
  centre est seulement borné à l'emprise de la carte. Zoom molette toujours autour du point sous le curseur.

### Mouvements
- Toutes les unités ont une classe de mobilité et reçoivent un chemin (QG compris ; repli à pied s'il n'y a pas de chemin
  pour la classe).
- Formation déplacée : **marche en colonne** derrière le QG, sur l'itinéraire du QG si chaque tronçon est praticable pour
  la classe ; départs échelonnés de 400 m de distance entre éléments (`COLUMN_GAP_M`, design).
- Trajectoires enregistrées minute par minute et rejouées à vitesse uniforme (1,8 s par tour de 10 min) : plus de saut ni
  de ligne droite à travers le terrain. Chevron orienté vers la marche.
- Vitesse : vitesse de marche de la classe (route / hors route, `scenario.json`) × coût du terrain traversé × fatigue ×
  organisation × **nuit 21:30–04:30 (× 0,5)** × **contact, ennemi à moins de 1 500 m (× 0,5)** — coefficients `design`.
- **Effet visible à connaître** : un ruisseau sans pont coûte 30 min aux véhicules à roues (grille de coût du jalon 3,
  design). Un QG de corps qui en franchit un s'arrête donc environ 30 min, puis repart : ce n'est pas un à-coup du rendu.

### Outil « ligne de front » (touche L)
- Outil de placement, pas un ordre durable : L maintenue + trait au clic droit. Les éléments de combat choisis se
  répartissent le long du tracé dans l'ordre de leur projection, espacés au prorata de leur valeur de combat, face à
  l'ennemi ; les soutiens se placent 800 m en arrière. Le tracé disparaît ; restent les chemins de chaque unité.

### Divers
- Espace = tour suivant (N gardé).
- Textes : halo blanc systématique, tailles minimales relevées, boutons du panneau d'unité lisibles, barre du bac à sable
  sans boutons inactifs vides ; `color-scheme: light` pour que le thème sombre de la visionneuse ne grise pas les boutons.

## Jalon 4 — Tour simultané

### Ajustements demandés à la validation du 3.5
- Fond de carte : niveau supplémentaire à **1 m/px** ; tuiles de 2048 px à partir du niveau 1 (176 fichiers, 15 Mo). Les
  tuiles fines sont chargées pour la vue et un quart de marge seulement (16 Mo de mémoire graphique chacune).
- Territoire : opacité selon la **profondeur** (distance au camp adverse ou à la zone disputée, calculée dans `sim/` par
  distance de chanfrein) : pleine au contact, puis décroissance gaussienne (1,8 km) jusqu'à 12 % (design, `palette.ts`).
- Carte de Bergen : fichier non reçu ; la comparaison de style est reportée.

### Cycle du tour (C §3, CONCEPTION §1.3)
- **Phase d'ordres** : les ordres donnés à la souris sont des brouillons du tour ; leur aperçu (chemins, délai) est calculé
  dans la page par les mêmes fonctions pures que le moteur. « Exécuter le tour » envoie l'état et les ordres au **worker**,
  qui fait autorité.
- **Résolution** : 6 sous-pas de 10 min (`clock.substeps`). À chaque sous-pas : commandement (entrée en vigueur,
  conditions, abandon) → mouvement minute par minute (code du jalon 3) → contact. Détection, combat et ravitaillement
  s'inséreront aux jalons 5 à 7.
- **Compte rendu** : relecture des trajectoires minute par minute, journal, empreinte de l'état.

### Délais d'ordres (design)
- Délai = `orderDelayBase_min` du niveau visé (armée 120, corps 90, division 60, régiment 30, bataillon 10) × (2 − qualité
  moyenne du lien au QG) × (1,25 − compétence du chef / 200) × (1 + désorganisation / 100), arrondi au sous-pas supérieur
  (au moins un sous-pas). **Compétence des chefs** : aucune donnée dans l'ordre de bataille, facteur neutre (50).
- Un ordre est **replanifié à son entrée en vigueur** (chemins et zones à partir des positions du moment).
- Un ordre plus récent l'emporte, pour les éléments qu'il concerne, sur un ordre plus ancien qui entrerait en vigueur
  après lui (décision Q11) ; un ordre entièrement couvert est « remplacé ».
- « Annuler les ordres » retire les ordres du tour ; sans ordre du tour, il donne un **ordre de halte**, qui a lui aussi
  son délai.

### Ordres conditionnels
- Départ : à une heure (sous-pas des 3 prochaines heures), à l'exécution d'un autre ordre, à l'approche de l'ennemi (1 ou
  2 km). Abandon : ennemi à moins de 500 m ou pertes au-delà de 20 / 40 %, puis halte ou repli vers les positions
  d'entrée en vigueur. Les pertes n'existent qu'à partir du jalon 5 : la condition est prête mais ne peut pas encore se
  déclencher en jeu.

### Contact et journal
- Contact : deux éléments ennemis à moins de la distance d'engagement par défaut (1 000 m, `engagementRange_m`),
  regroupés par division (une ligne de journal par paire de divisions). Les contacts du déploiement initial ne sont pas
  annoncés.

### Simplifications de ce jalon
- **Le joueur commande les deux camps** tant que l'IA n'existe pas (jalon 7) ; il voit donc tous les ordres et
  événements. Le moteur produit déjà une relecture par camp (événements filtrés par camp).
- **Pas de brouillard** avant le jalon 7 : la relecture montre tous les mouvements.
- Capacité des ponts et gués par sous-pas (files d'attente) : pas encore ; les colonnes de marche du jalon 3.5 étalent déjà
  les départs.
- La graine est gardée dans l'état et la sauvegarde, mais aucun système n'est encore aléatoire.

### Sauvegarde
- Contenu : format, version, scénario, graine, **ordres de chaque tour**, empreinte de chaque tour, ordres du tour en cours.
  Pas d'état complet : au chargement, le moteur **rejoue** la partie depuis 05:00 (moins d'une seconde par tour) et
  compare les empreintes ; une différence est signalée (partie rejouée avec le moteur actuel).
- Dans l'aperçu, le stockage local et le téléchargement peuvent être refusés par la visionneuse : l'export affiche aussi
  le texte à copier, et l'import accepte un texte collé.
- Le navigateur ne valide pas la sauvegarde avec Zod (Zod n'est pas publié) : contrôle de forme, puis rejeu et empreintes.

## Reprise du mouvement avant le jalon 5 (demande du 2026-12-21)

Constat de l'utilisateur (ordre d'attaque à la LSSAH) : chemins en escalier, bataillons qui partent chacun de leur côté et
se croisent, empilements, traversée des unités ennemies, flèche d'attaque non suivie.

### Chemins
- Lissage « à angle libre » : un raccourci en ligne droite est accepté s'il est franchissable et coûte au plus 6 % de plus
  que le chemin de la grille (au lieu de 0,1 %), avec une recherche plus longue. Les itinéraires de formation sont en plus
  arrondis (Chaikin) et rééchantillonnés tous les 100 m. Test : pas d'escalier (petits angles droits successifs).

### Mouvement en formation (`sim/game/formation.ts`)
- Un ordre à une formation : le QG calcule UN itinéraire commun et donne à chaque élément une place (u latéral, v
  longitudinal) dans un dispositif ; chacun suit l'itinéraire décalé de sa place, puis gagne sa place finale. Les
  tronçons infranchissables pour sa classe (Psel hors ponts, etc.) sont contournés par un chemin local.
- Dispositifs (design, `SPACING`) :
  - **marche** : colonne sur l'itinéraire du QG (500 m entre éléments ; deux colonnes à 260 m de part et d'autre au-delà de
    10 éléments), puis déploiement en bloc de 3 de front autour de la destination (450 m) ;
  - **attaque** : les subordonnés directs les plus forts en premier échelon, côte à côte (le plus fort au centre), en coin
    (ailes en retrait de 30 % de leur écart à l'axe) ; dans chacun, deux bataillons de front et les autres derrière ; second
    échelon à 1,3 km, réserve à 2,6 km, QG et soutiens à 3,4 km. Parts des échelons : doctrine du camp ;
  - **défense de zone** : approche en colonne jusqu'au bord de la zone, puis chacun gagne sa place (bandes du jalon 3) ;
    directement si la formation est déjà à moins de 1,5 km.
- **Cohésion** : un élément n'avance pas de plus de 150 m au-delà de sa place par rapport au plus lent du gros de la
  formation ; un retardataire à plus de 1,2 km derrière la médiane rattrape sans être attendu. Désactivable par ordre
  (case « Cohésion » dans « Ordres du tour »).
- **Jamais à travers l'ennemi** : aucun pas qui rapproche un élément à moins de 500 m d'un élément ennemi (design, règle
  dure quel que soit le niveau d'initiative). Le combat viendra au jalon 5.
- **Espacement** : places finales distinctes (au moins 200 m dans le plan d'une formation) ; à l'arrivée, voir initiative.
  Simplification : des éléments en marche peuvent encore croiser de près un élément ami arrêté.

### Initiative des unités
- Trois niveaux : **aucune** (exécution stricte : bloqué devant l'ennemi, il attend), **limitée** (s'arrêter et se déployer
  face à l'ennemi au contact ; à l'arrivée, se décaler s'il y a un ami à moins de 220 m ; se mettre à couvert — bois,
  village, ravin — à moins de 300 m s'il est à découvert), **large** (idem pour l'instant ; boucher un trou, contre-attaque
  locale et poursuite limitée dépendent du combat : jalon 5 ; rayon par camp `initiativeRadius_m` = 1,5 km).
- Par défaut (design, `sides.*.doctrine.initiative`) : **large** pour les Allemands, **limitée** pour les Soviétiques.
  Réglable pour tout le camp (« Ordres du tour ») et par formation (panneau d'unité) ; réglage immédiat, gardé dans la
  sauvegarde. La qualité du chef pourra le moduler plus tard (pas de donnée).
- Chaque décision est au journal avec sa raison ; « Annuler » redonne à l'élément son ordre (destination d'origine, ou sa
  place avant le décalage), sans reprendre cette décision ; cette annulation est un ordre, transmis avec son délai.

### Contournement d'obstacle
- Prévu par le QG pour chaque élément (chemin local autour des tronçons infranchissables), quel que soit le niveau
  d'initiative : ce n'est pas une décision d'initiative et il n'apparaît pas au journal.
