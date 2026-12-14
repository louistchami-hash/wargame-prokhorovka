# PROMPT COMPLET — Wargame opératif à mouvement libre
### Scénario test : Prokhorovka, 12 juillet 1943

> Ce document contient **tout** ce dont tu as besoin : ta mission, la mise en place (Git, dossiers), les décisions déjà validées, le cahier des charges, les données historiques et les sources.
> Pièces jointes : `CONCEPTION_V1.md` (dossier de conception validé), les **miniatures YouTube** de référence et la **carte de la bataille**.

---

# PARTIE A — Mission et méthode

## A.1 Contexte
Tu es le développeur principal de ce jeu. **Une session précédente a déjà produit le dossier de conception** (`CONCEPTION_V1.md`, joint). **Je l'ai validé en entier.** Ne le refais pas : il fait foi pour l'architecture, les schémas de données, les principes du modèle et les jalons. Ce prompt-ci y ajoute mes réponses à ses questions (partie B), le cahier des charges complet (partie C), les données (partie D) et les sources (partie E).

En cas de contradiction :
1. la **partie B** (mes décisions) l'emporte ;
2. puis `CONCEPTION_V1.md` ;
3. puis le cahier des charges (partie C).

## A.2 Ce que tu fais en premier (dans cet ordre)
1. **Lis tout** : ce document, `CONCEPTION_V1.md` et les images jointes.
2. **Crée le dépôt GitHub** :
   - dépôt **privé** nommé `wargame-prokhorovka` sur mon compte (il est relié à Claude) ;
   - si tu n'arrives pas à le créer, **arrête-toi et dis-moi exactement ce que je dois faire**. Ne travaille pas sans dépôt : ton environnement est temporaire et tout serait perdu.
3. **Organise le dépôt** :
   ```
   wargame-prokhorovka/
   ├─ CLAUDE.md                     ← résumé des règles du projet (voir A.3)
   ├─ README.md                     ← présentation courte, comment lancer le jeu
   ├─ docs/
   │  ├─ PROMPT_COMPLET.md          ← ce document, tel quel
   │  ├─ CONCEPTION_V1.md           ← le dossier validé
   │  ├─ DECISIONS.md               ← journal des décisions prises en cours de route (à tenir à jour)
   │  ├─ JALONS.md                  ← état d'avancement de chaque jalon (à tenir à jour)
   │  └─ references/                ← miniatures et carte de la bataille
   └─ (le reste selon l'arborescence de CONCEPTION_V1.md §1.2)
   ```
4. **Premier commit** (« Mise en place du projet ») et push.
5. Enchaîne sur le **jalon 0**.

## A.3 Contenu du `CLAUDE.md` (à créer, court, environ 30 lignes)
Il doit rappeler à toute future session :
- où sont les documents de référence (`docs/`), et l'ordre de priorité de A.1 ;
- les règles absolues (partie C §15) : pas d'hexagones ni de grille visible, pas de boutons Détacher / Rattacher / Élargir / Resserrer comme interaction principale, pas de chiffres historiques inventés, pas d'événements scriptés et forcés, pas de logique de jeu dans le rendu ou l'interface ;
- les règles d'architecture : `sim/` pur et déterministe, sans DOM, `Date.now` ni `Math.random` ; `dmath.ts` pour les maths ; l'IA ne reçoit qu'un `SideView` ;
- la provenance obligatoire (`confidence`: A, B, C ou `design`) sur toute donnée ;
- la méthode : un jalon à la fois, arrêt et validation à chaque fin de jalon, `docs/JALONS.md` et `docs/DECISIONS.md` tenus à jour, commit et push à chaque étape importante ;
- les commandes du projet (`npm run dev`, `npm test`, `npm run validate`…) dès qu'elles existent.

## A.4 Règle de travail : ARRÊT À CHAQUE JALON
- Tu réalises **un seul jalon à la fois**.
- À la fin de chaque jalon, tu :
  1. vérifies les critères d'acceptation (partie B.3) et lances les tests ;
  2. mets à jour `docs/JALONS.md` (ce qui marche, ce qui reste, les écarts) et `docs/DECISIONS.md` ;
  3. fais un commit (« Jalon N terminé ») et un push ;
  4. m'envoies un **compte rendu court** : ce qui marche, **comment je le vois** (commande ou lien), ce que tu as simplifié, ce qui reste, et tes questions éventuelles ;
  5. **tu t'arrêtes et tu attends mon OK** avant le jalon suivant.
- Pendant un jalon, fais des commits intermédiaires réguliers. Ne garde jamais beaucoup de travail non poussé.
- Si un choix important et ambigu se présente en cours de jalon, pose-moi la question au lieu de deviner.

## A.5 Principe de simplicité
Le périmètre est ambitieux. **Pour chaque système, fais d'abord la version la plus simple qui marche**, pour avoir vite quelque chose de jouable. On affinera ensuite. **Signale tout ce que tu simplifies** dans le compte rendu et dans `docs/DECISIONS.md`.

## A.6 Réseau
J'ai autorisé l'accès réseau. Si un site dont tu as besoin (partie E) est bloqué, **dis-moi lequel** : je l'autoriserai. Ne contourne pas un blocage et ne devine pas à la place.

---

# PARTIE B — Décisions validées

## B.1 Dossier de conception
**J'accepte TOUTES les propositions de `CONCEPTION_V1.md`**, notamment :
- §1 : architecture et choix techniques (TypeScript strict + Vite, PixiJS v8, Preact + signals pour les panneaux, Zod, moteur dans un Web Worker, Vitest et Playwright, outils Node dans `tools/`), arborescence, flux de données, règles de séparation, déterminisme (xoshiro128**, `dmath.ts`, empreinte d'état), extensibilité d'échelle ;
- §2 : les 7 principes du modèle (seuls les éléments manœuvrables existent physiquement, désignation historique séparée du niveau moteur, tout est du matériel, compagnies en données seulement, priorité des ordres directs, épaves récupérables, provenance partout) ;
- §3 : tous les schémas de données ;
- §4 : l'esquisse des systèmes ;
- §5 : les jalons révisés de 0 à 8, y compris le bac à sable au jalon 3 et la sauvegarde au jalon 4 ;
- §6 : les points 1 à 8, dont la calibration statistique sur N graines, aucun coefficient propre au scénario, et un plan historique allemand (`ai-plan.de.json`) ;
- §7.2 : toutes les propositions I1 à I12.

## B.2 Réponses aux questions Q1 à Q14
- **Q1 Images** : les miniatures et la carte sont jointes. Range-les dans `docs/references/`.
- **Q2 Sources de carte** : (a) **et** (c). Hôtes réseau autorisés. OSM et OpenTopoMap pour la géométrie stable (Psel, voie ferrée, relief, emplacement des villages anciens). Ma carte de 1943 et les cartes d'époque de la partie E pour le reste (balki, fossé antichar, ponts et gués, positions des unités). Attention : OSM, c'est la carte d'aujourd'hui.
- **Q3 Fuseau** : stockage en **UTC**. Partie de **05:00 à 22:00 heure de Moscou** ; les derniers tours de crépuscule et de nuit sont voulus. Affichage par défaut à l'heure du camp joué, réglable. Rappel : les rapports allemands sont à l'heure de Berlin, les soviétiques à l'heure de Moscou (Berlin = Moscou − 1 h en juillet 1943).
- **Q4 Dépôt** : voir A.2. Dépôt privé `wargame-prokhorovka`, créé par toi.
- **Q5** : oui, ajoute le niveau de confiance **`"design"`** pour les paramètres de jeu.
- **Q6 Aviation** : **OUI dès la V1**, sous forme de module abstrait : sorties par heure et par camp, limitées par la météo (nuages bas le matin, orages l'après-midi), missions d'attaque au sol et d'interdiction, **risque de tir fratricide** (documenté le 12/07, voir partie D §5). Chiffres tirés des sources de la partie E, sinon en C.
- **Q7 Forces qui entrent ou sortent** :
  - Trufanov, le 53e Régiment de chars de la Garde et la 26e Brigade blindée de la Garde sont **absents dès le départ** (partis au sud) ;
  - le 5e Corps mécanisé de la Garde est **en réserve** : l'IA ne l'engage que sur déclencheur (percée allemande menaçant Prokhorovka) ;
  - les blindés « en route » du 18e Corps blindé sont une **option** de renfort vers 12:00, marquée C, **désactivée par défaut**.
- **Q8 Artillerie hors division** : oui. Cherche d'abord dans les sources (partie E), sinon modélise en C, clairement signalé.
- **Q9 Usure** : un paramètre d'usure **par division**, avec une valeur par défaut **par camp** (`design`).
- **Q10 Options** : tes choix par défaut sont validés (inventaires détaillés [A] avec l'option « 232 » ; 2e Corps blindé à 59 par défaut et 81 en option ; Totenkopf à 10 Tiger et 11 en option).
- **Q11** : oui, un ordre direct à un bataillon remplace sa part de l'ordre de sa division.
- **Q12 Langue** : interface en **français**. Sur les pions, des **abréviations d'origine courtes** (LSSAH, SS-PzGR 2, 181 tbr), comme sur les miniatures. Le nom complet en français dans le panneau d'unité. Lieux en translittération française (Prokhorovka, Oktiabrski), le russe dans l'info-bulle.
- **Q13** : ordinateur, **souris et clavier uniquement** en V1.
- **Q14** : oui, symbole **XXX** pour les corps blindés soviétiques, traités au niveau division pour le zoom.

## B.3 Jalons et critères d'acceptation (version validée)
| # | Jalon | C'est fini quand… |
|---|---|---|
| **0** | **Socle** | `npm run dev` ouvre une page Pixi vide. `npm test` passe : PRNG, maths déterministes, géométrie. Les schémas Zod valident un JSON exemple. `npm run validate` vérifie toutes les données. Dépôt, `CLAUDE.md`, `docs/` en place et poussés |
| **1** | **Carte et rendu** | Altitude téléchargée et cuite (ombrage léger). Toutes les couches de terrain (partie D §2) en GeoJSON : Psel et zones humides, ponts et gués, voie ferrée en remblai, route Belgorod–Prokhorovka, 3 balki, fossé antichar, villages et sovkhozes, cotes nommées. Style des miniatures (partie C §12). Pan et zoom à 60 i/s. Pions OTAN des corps et divisions (placement provisoire marqué C). Encart de légende |
| **2** | **Données et hiérarchie** | Catalogue de matériel. Ordre de bataille complet des deux camps jusqu'au bataillon, validé, avec provenance. Options de scénario. Valeur de combat calculée. Zoom sémantique animé, ouverture d'une seule formation, sélection (clic, Maj, lasso, double-clic). Panneau d'unité détaillé |
| **3** | **Mouvement et front élastique** | Glisser = ordre de mouvement avec chemin prévisualisé. Tracer une ligne, avec répartition automatique et réserve. Poignées d'étirement. Bande de densité. Enveloppes, liens au QG et leur dégradation. Bac à sable avec un bouton « avancer de 10 min » |
| **4** | **Tour simultané** | Worker, WEGO complet, 6 sous-pas, délais d'ordres, ordres conditionnels, relecture animée (lecture, pause, vitesse), journal. Test de déterminisme (même graine, même empreinte). Sauvegarde et chargement |
| **5** | **Combat et territoire** | Contact, combat par catégorie, pertes par matériel (endommagé ou détruit), épaves, reculs, artillerie, **aviation**. Carte d'influence et ligne de front automatique. Info-bulle du rapport de force estimé |
| **6** | **Ravitaillement et commandement** | Chemins de ravitaillement visibles, encerclement, rayon de commandement avec ses malus, réorganisation d'organigramme avec son coût |
| **7** | **Brouillard et IA** | Détection, ligne de vue, dernière position connue. IA soviétique (plan de départ, puis adaptation). IA allemande (plan historique pour la calibration, et pour l'option de camp) |
| **8** | **Scénario complet** | Conditions de victoire, test de calibration au vert en statistique sur N graines, réparation en cours de partie, performance, finition |

**Rappel : arrêt et validation à la fin de CHAQUE jalon (A.4).**

---

# PARTIE C — Cahier des charges

## 1. Vision

Un wargame opératif dans l'esprit de *Gary Grigsby's War in the East 2*, avec trois ruptures :

1. **Pas d'hexagones ni de grille.** Les unités évoluent dans un **espace continu**, avec des positions en mètres.
2. **Des unités élastiques.** Une formation peut **étirer ou resserrer son front**. Elle peut aussi **se disperser en sous-unités qui restent visiblement le même groupe**.
3. **Des interactions naturelles.** On trace, on glisse, on étire directement sur la carte. **Pas de boutons « Détacher / Rattacher / Élargir / Resserrer »** comme mode d'interaction principal.

Le joueur pense en chef d'état-major : où concentrer, où étirer, où prélever un bataillon pour colmater, comment encercler.

## 2. Périmètre de la V1

- **Une bataille** : Prokhorovka, 12 juillet 1943. Environ 20 × 20 km, 17 tours.
- **Solo contre IA.** Le joueur prend les Allemands par défaut, le choix du camp est en option.
- **Le multijoueur n'est pas dans la V1**, mais l'architecture doit le permettre sans refonte (§11).
- L'architecture doit permettre **plus tard** des batailles plus grandes, voire un théâtre entier, en changeant les paramètres d'échelle (durée du tour, niveau d'unité de base, taille de carte), **sans réécrire le moteur**.

## 3. Échelle, temps et déroulement d'un tour

- **1 tour = 1 heure.** La durée est paramétrable.
- **Tour simultané (WEGO)** :
  1. **Phase d'ordres** : chaque camp donne ses ordres. L'IA donne les siens sans voir ceux du joueur.
  2. **Phase de résolution** : le moteur simule l'heure en **sous-pas de 10 minutes** (6 sous-pas, nombre paramétrable). À chaque sous-pas : mouvement, détection, contact, combat, ravitaillement, mise à jour du contrôle du territoire.
  3. **Phase de compte rendu** : le joueur voit ce qui s'est passé, avec une **relecture animée** de l'heure écoulée (indispensable pour comprendre une résolution simultanée), un journal d'événements et les pertes.
- **Délai d'ordres** : un ordre n'est pas exécuté instantanément. Son délai dépend de la distance au QG, de la qualité du commandement, du niveau hiérarchique et de l'état de désorganisation. Par exemple, un bataillon proche de son QG exécute au sous-pas suivant, une division réorientée entière met 1 à 2 heures. Ces valeurs sont paramétrables.
- **Jour et nuit** : visibilité, vitesse et efficacité réduites la nuit. La météo du scénario évolue heure par heure (partie D §1).

## 4. La carte

- Coordonnées **métriques continues**. Origine et projection locale à définir (par exemple un repère local en mètres centré sur la zone).
- Le terrain est représenté **en vecteur** (polygones, polylignes, points), avec un **raster d'altitude** pour les hauteurs et la ligne de vue.

| Couche | Type | Effets |
|---|---|---|
| Altitude | Raster (pas de 25 à 50 m) | Ligne de vue, avantage défensif des hauteurs, cotes nommées |
| Rivières | Polylignes avec largeur | Infranchissables sauf aux points de passage, malus de franchissement |
| Ponts, gués | Points | Points de franchissement, capacité limitée par sous-pas |
| Routes, voie ferrée | Polylignes | Bonus de vitesse sur route. Le remblai ferroviaire est un obstacle partiel pour les blindés |
| Ravins (balki) | Polygones | Obstacles aux blindés, couverture pour l'infanterie, couloirs d'infiltration |
| Fossé antichar | Polyligne | Obstacle aux blindés sauf génie ou franchissement lent |
| Villages, sovkhozes | Polygones | Couvert défensif, ralentissement, objectifs |
| Champs, steppe, bosquets | Polygones | Couvert léger, visibilité |

- Pour la V1, la carte est **dessinée à la main** en données (GeoJSON ou format maison), calée sur la carte jointe et sur une carte topographique publique (OpenStreetMap / OpenTopoMap). Les éléments à placer sont listés dans la partie D §2.
- Sers-toi de cette description de terrain dans **tous** les systèmes (mouvement, combat, vue, ravitaillement). Ne code pas un effet de terrain en dur ailleurs.

## 5. Hiérarchie et zoom sémantique (cœur du jeu)

### 5.1 Niveaux
`Armée/Corps → Division (ou Corps blindé soviétique) → Régiment (ou Brigade) → Bataillon`
- **Le bataillon est la plus petite unité manœuvrable.**
- En dessous (compagnies, sections, véhicules), tout existe **en données** et compte dans les calculs : pertes par véhicule, matériel précis. Mais **on ne le déplace pas**.
- Note d'échelle soviétique : un « Corps blindé » soviétique a la taille d'une division allemande, et une « Brigade blindée » celle d'un régiment ou d'un gros bataillon. Le modèle doit gérer ces équivalences sans cas particuliers.

### 5.2 Zoom sémantique
- **Dézoom maximal** : chaque Corps apparaît comme une seule entité (pion, enveloppe et front tenu).
- **En zoomant**, les formations s'ouvrent progressivement en divisions, puis en régiments et brigades, puis en bataillons. Les seuils de zoom sont paramétrables et les transitions animées (éclatement et regroupement fluides).
- On peut aussi **ouvrir une seule formation** sans changer le zoom global (double-clic, ou maintenir une touche).
- **Le niveau de commandement suit ce qui est affiché.** Donner un ordre à un pion de division, c'est donner un ordre à la division : son QG répartit entre ses sous-unités selon une logique par défaut. Donner un ordre à un bataillon, c'est le commander directement.
- **Sélection** : clic, Maj+clic, lasso, et double-clic pour sélectionner toute la formation. On peut commander **une, plusieurs ou toutes** les sous-unités d'un groupe.

### 5.3 Détachement naturel (sans bouton)
- Quand le zoom montre des sous-unités, il suffit de **glisser un régiment ou un bataillon ailleurs**. Il **reste dans sa formation** :
  - même couleur et même liseré ;
  - un **lien visuel discret** vers le QG (fil fin, ou halo commun) ;
  - au dézoom, la formation est dessinée comme **un seul groupe** dont l'**enveloppe** (contour souple, par exemple un convex hull lissé) englobe tous ses éléments, même dispersés. Un élément très éloigné est relié à l'enveloppe par un trait.
- **Rayon de commandement** : plus un élément s'éloigne de son QG, plus le lien se dégrade (couleur, puis pointillés, puis clignotement), avec des malus progressifs : délai d'ordres, cohésion, ravitaillement, puis perte de soutien d'artillerie divisionnaire.
- Ramener l'élément près de son groupe suffit à **le réintégrer visuellement**. Il n'y a rien à « rattacher ».

### 5.4 Changement d'organigramme (le seul « détacher / attacher » explicite)
Réservé aux vrais changements de structure : créer un **Kampfgruppe**, passer un bataillon sous les ordres d'une autre division, ou subordonner une brigade soviétique à un autre corps.
- Interaction : **glisser l'unité sur le pion ou le QG de la formation cible**, puis confirmer d'un clic (petite carte contextuelle, pas de menu profond).
- Créer un groupe ad hoc : sélectionner plusieurs unités, puis « Former un groupe » dans le menu contextuel, choisir un QG chef et un nom.
- Coût réaliste : délai de réorganisation (quelques sous-pas) et malus de cohésion temporaire.

## 6. Front élastique (sans bouton)

### 6.1 Principe
- Chaque unité tient un **segment de front**, c'est-à-dire une **largeur réelle en km**, affiché comme une **bande** le long de sa position, orientée vers l'ennemi.
- **Densité = valeur de combat / largeur tenue.** La densité se lit visuellement : épaisseur ou opacité de la bande, et une couleur qui passe de « solide » à « mince ».
- **Front étiré** : couvre plus de terrain mais devient fragile (percée plus probable, infiltration à travers les trous).
- **Front concentré** : puissance locale élevée, mais flancs exposés.

Largeurs de départ (**valeurs de design à équilibrer**, pas des chiffres historiques) :

| Niveau | Min | Optimale | Max |
|---|---|---|---|
| Bataillon | 0,3 km | 1 km | 2,5 km |
| Régiment / Brigade | 1 km | 3 km | 6 km |
| Division / Corps blindé soviétique | 3 km | 8 km | 15 km |

Ces valeurs varient selon le type (l'infanterie tient plus large que les blindés en défense) et la posture.

### 6.2 Interactions
- **Tracer la ligne à tenir** (clic droit glissé, ou outil « ligne ») : l'unité ou le groupe sélectionné se déploie le long du tracé.
- Pour un **groupe**, la ligne tracée est **répartie automatiquement** entre les sous-unités, au prorata de leur force et en gardant une réserve paramétrable (par exemple 1 bataillon sur 3). L'ordre est ensuite ajustable.
- **Étirer ou compresser directement** : glisser les **poignées d'extrémité** de la bande de front d'une unité.
- **Indicateurs automatiques** : trous dans la ligne (zones non couvertes entre deux unités amies), flancs ouverts, et zones de densité trop faible face à une concentration ennemie connue.

## 7. Ordres (interactions directes)

| Geste | Ordre |
|---|---|
| Glisser une unité ou un groupe | Mouvement vers ce point (chemin calculé, choix route / tout-terrain) |
| Tracer une flèche | Attaque ou axe de progression. Flèche épaisse et colorée, dans le style des cartes de référence |
| Tracer une ligne | Position à tenir (§6) |
| Menu contextuel léger | Posture : défense, défense ferme, retardement, repli, réserve, contre-attaque locale autorisée ou non |
| Unité d'artillerie → zone | Mission de tir (préparation, appui à une attaque, contre-batterie) |

- Ordres **conditionnels simples** : « attaquer à 08:30 », « se replier si les pertes dépassent X % ».
- Les ordres planifiés s'affichent sur la carte pendant la phase d'ordres (flèches, lignes, horaires).

## 8. Unités : modèle de données

Les unités seront **ultra détaillées** et le modèle sera enrichi plus tard. Pour la V1, prévois au minimum :

```ts
// Indicatif : propose ta version
interface Unit {
  id: string; name: string; shortName: string;        // vrais noms historiques
  side: "DE" | "SU";
  echelon: "army" | "corps" | "division" | "regiment" | "brigade" | "battalion";
  unitType: "panzer" | "panzergrenadier" | "tank" | "motorRifle" | "rifle" | "airborne"
          | "artillery" | "antitank" | "assaultGun" | "recon" | "engineer" | "hq" | "heavyTank" | "spArtillery";
  parentId: string | null; childrenIds: string[];
  commander?: { name: string; rank: string; skill?: number };  // skill = valeur de design
  personnel: { authorized?: number; present: number };
  equipment: Record<EquipmentId, { operational: number; damaged: number; inRepair: number; destroyed: number }>;
  morale: number; fatigue: number; experience: number; cohesion: number;   // 0..100
  supply: { ammo: number; fuel: number };                                 // 0..100
  frontage: { current_km: number; min_km: number; max_km: number };
  position: { x: number; y: number; facing_deg: number };
  posture: Posture; orders: Order[];
  source?: string; confidence: "A" | "B" | "C"; note?: string;
}
```

- **Catalogue de matériel** séparé (`equipment.json`). Pour chaque type (Pz IV lang, Tiger, T-34, T-70, Churchill, StuG III, Marder, SU-122, Pak 40, obusier 105…) : classe de blindage (avant, flanc), puissance antichar par tranche de distance, puissance contre l'infanterie, vitesse route et tout-terrain, fiabilité, consommation. Valeurs **plausibles et documentées**, ajustables.
- La valeur de combat d'une unité est **calculée à partir de son matériel et de ses hommes**, pas d'un chiffre saisi à la main.
- Les pertes touchent le **matériel précis** : endommagé (réparable si le camp tient le terrain), en réparation (retour possible après un délai), détruit.

## 9. Systèmes de simulation (V1 simplifiée mais extensible)

### 9.1 Mouvement
- Recherche de chemin sur graphe ou champ de coût dérivé du terrain (routes, ravins, rivières, ponts).
- Vitesses par type et par terrain dans les données. Valeurs de départ indicatives par heure : blindés 15 km sur route et 6 à 8 km en tout-terrain ; infanterie 4 km et 3 km. Toutes divisées par 2 ou 3 au contact ou de nuit.
- Encombrement : capacité limitée des ponts et des routes.

### 9.2 Détection et brouillard de guerre
- Chaque camp ne voit que ce qu'il détecte : portée selon le type, ligne de vue sur l'altitude, couvert, nuit et météo.
- Les unités ennemies non vues apparaissent en « dernière position connue » (pion estompé). Le brouillard est activable ou désactivable pour le débogage.

### 9.3 Contact et combat
- Il y a **contact** quand deux fronts ennemis sont à moins d'une distance d'engagement (paramétrable, par exemple 1 à 2 km pour les blindés).
- À chaque sous-pas, pour chaque zone de contact :
  - **Valeur effective** = Σ(matériel opérationnel × efficacité contre le type de cible adverse × modificateur de distance) × moral × cohésion × (1 − fatigue) × niveau de munitions × expérience.
  - **Densité locale** = valeur effective / largeur de front engagée.
  - **Modificateurs du défenseur** : terrain (hauteur, village, ravin), posture (retranché), position de flanc ou de revers pour l'attaquant.
  - **Rapport de force local** → une table de résultats **continue** (pas de dés à colonnes) donne : pertes en % de chaque camp, réparties sur le matériel par type et vulnérabilité ; recul ; désorganisation ; rupture éventuelle.
- Il faut au minimum distinguer **blindés / antichars / infanterie / artillerie**, et **endommagé / détruit**.
- **Artillerie** : tir indirect sur les zones, efficacité selon la cible (infanterie à découvert, retranchée ou blindée) et l'observation.
- Le hasard passe par un **générateur pseudo-aléatoire à graine** (indispensable pour les relectures et le multijoueur).
- **Calibrage** : voir les pertes historiques et l'objectif de calibration (partie D §6).

### 9.4 Contrôle du territoire et ligne de front
- **Carte d'influence** calculée à partir des unités (force × proximité, bloquée par les obstacles).
- La **ligne de front se dessine automatiquement** à la frontière d'influence.

### 9.5 Ravitaillement
- Sources : bords de carte amis, routes d'arrivée, dépôts.
- Chaque unité trace un **chemin de ravitaillement** à travers le territoire contrôlé, avec un coût plus faible sur route.
- **Encerclé = plus de chemin**, quel que soit l'angle. Munitions et carburant baissent, puis moral et cohésion.

### 9.6 Commandement
Rayon de commandement des QG, délai d'ordres (§3) et qualité des commandants.

## 10. IA adverse (V1)
- Architecture en couches : **niveau opératif** (objectifs, axes et réserves par corps), **niveau tactique** (répartition des sous-unités, colmatage des trous, contre-attaques locales).
- Pour le scénario, l'IA soviétique reçoit un **plan historique de départ** (partie D §4 et §5 : échelons, axes, attaque à 08:30). Elle **s'adapte ensuite** à la situation au lieu de suivre un script.
- L'IA allemande (si le joueur prend les Soviétiques) : tenir le couloir, défendre 252.2 et la tête de pont, contre-attaquer les percées.
- L'IA respecte le brouillard de guerre : **elle ne triche pas**.

## 11. Architecture technique
- **Jeu web**, dans le navigateur. Proposition : **TypeScript + Vite**, rendu 2D accéléré (**PixiJS** ou équivalent WebGL) pour des centaines d'unités, un zoom fluide et des animations de relecture. Si tu proposes autre chose, justifie.
- **Séparation stricte** :
  - `sim/` : moteur de simulation **pur et déterministe** (pas d'accès au DOM ni au temps réel, graine aléatoire), qui tourne dans un **Web Worker**.
  - `render/` : rendu de la carte et des unités.
  - `ui/` : interface et interactions.
  - `data/` : scénarios, unités, matériel et terrain en **JSON**, validés par schéma.
- **Même état + mêmes ordres + même graine = même résultat.** C'est la base du multijoueur futur (on n'échange que les ordres) et des relectures.
- **Sauvegarde et chargement** d'une partie (état sérialisable).
- **Tests unitaires** sur le moteur (combat, ravitaillement, encerclement, contrôle du territoire, déterminisme) et un **test de calibration** : il rejoue le plan historique et vérifie que les pertes tombent dans les ordres de grandeur de la partie D §6.
- Cible de performance : 60 images par seconde en pan et zoom avec environ 300 unités affichées, et une résolution d'un tour en moins de 2 secondes.

## 12. Style visuel (voir les miniatures jointes)
Je veux le style des **miniatures YouTube jointes**, des cartes de chaînes d'histoire militaire (série « La Bataille de France ») :
- **Fond topographique moderne, clair et coloré** : relief ombré léger, champs et steppe dans des tons clairs, bosquets et forêts en vert, rivières et zones humides en bleu, villages en gris, routes beiges ou blanches, voie ferrée en trait noir hachuré. Les noms de lieux sont lisibles et en petit. **Pas** de carte d'époque jaunie, **pas** de thème sombre.
- **Pions OTAN rectangulaires à fond plein, coloré par camp** : par exemple **Allemands en gris**, **Soviétiques en rouge ou rouge brique**. On y trouve le symbole de type (X pour l'infanterie, ellipse pour le blindé, ellipse + X pour le mécanisé, point pour l'artillerie, etc.), l'**indicateur de taille** au-dessus (II, III, X, XX, XXX) et la **désignation** en petit à côté (par exemple « LSSAH », « 181 tbr »).
- **Grosses flèches d'attaque** colorées, épaisses et bien visibles.
- **Encart de légende** des symboles dans un coin de la carte, comme sur les miniatures.
- **Interface sobre** autour de la carte : panneau d'unité, horloge du tour et journal. Elle ne doit pas voler la vedette à la carte.
- La bande de front (§6), les enveloppes de groupe (§5.3) et les liens au QG doivent être **lisibles sans surcharger**.

## 13. Interface (V1)
- Carte plein écran.
- **Panneau d'unité** (rétractable) : hiérarchie cliquable (Corps › Division › Régiment › Bataillon), matériel par type (opérationnel / endommagé / détruit), hommes, moral, fatigue, cohésion, ravitaillement, front tenu, posture et commandant.
- **Barre de tour** : heure, météo, bouton « Fin de la phase d'ordres ».
- **Journal d'événements** et **relecture** de l'heure écoulée (lecture, pause, vitesse).
- Info-bulles au survol : densité du front, rapport de force estimé au contact.

## 14. Jalons
Voir la **partie B.3** (version validée, qui remplace celle-ci).

## 15. À ne pas faire
- Pas d'hexagones ni de grille de jeu, même cachée, pour le mouvement ou le combat. Une grille interne pour accélérer les calculs (influence, pathfinding) est autorisée si elle est invisible et fine.
- Pas de boutons « Détacher / Rattacher / Élargir / Resserrer » comme interaction principale (§5.3, §5.4, §6).
- Pas de chiffres historiques inventés ou « arrondis » sans le signaler.
- Pas d'événements historiques scriptés et forcés : la chronologie de la partie D sert à l'IA et à la calibration, pas à un scénario sur rails.
- Pas de logique de jeu dans le rendu ou l'interface.

---

# PARTIE D — Données historiques du scénario

> Niveaux de confiance : **[A]** archives publiées, **[B]** synthèse cohérente, **[C]** estimation à remplacer, **design** paramètre de jeu. Quand les sources divergent, les deux valeurs sont données : expose le choix en option de scénario. **N'invente jamais un chiffre présenté comme historique.**

## 1. Cadre du scénario

| Paramètre | Valeur | Conf. |
|---|---|---|
| Date | 12 juillet 1943 | A |
| Début / fin | **05:00 → 22:00 heure de Moscou** (17 tours d'1 h), validé (Q3). Option : prolonger au 13 juillet | design |
| Zone | Environ 20 × 20 km à l'ouest et au sud-ouest de Prokhorovka. Le combat s'est déroulé sur un arc d'environ 20 km à l'ouest et au sud de la ville | B |
| Couloir principal | Entre la Psel (au nord) et la voie ferrée Belenikhino–Prokhorovka (au sud), large d'environ 5 à 6 km : c'est là que les 18e et 29e Corps blindés ont attaqué | B |
| Météo | Nuages bas le matin, orages l'après-midi. Ils ont gêné l'aviation des deux camps | B |
| Lever / coucher du soleil | **Calculé par le moteur** (algorithme NOAA) : environ 04:32 / 20:45 heure de Moscou (décision I11). Stockage en UTC. Les rapports allemands sont en heure de Berlin, les soviétiques en heure de Moscou (+1 h) | A |

## 2. Terrain à modéliser

Utilise la carte de référence jointe et une carte topographique publique (OpenStreetMap / OpenTopoMap) pour caler les positions réelles. Les éléments clés :

| Élément | Rôle en jeu | Conf. |
|---|---|---|
| **Rivière Psel** | Limite nord du couloir. Étroite (« ressemble à un ruisseau ») mais bordée de rives et de zones humides. Franchissable aux ponts, gués et ponts du génie. Totenkopf tient une tête de pont au nord | B |
| **Voie ferrée Belenikhino–Prokhorovka** | Remblai : obstacle partiel pour les blindés, il coupe le champ de bataille en deux | B |
| **Route Belgorod–Prokhorovka** | Axe de ravitaillement allemand principal | B |
| **Cote 252.2** | Hauteur dominante devant Prokhorovka, tenue par la LSSAH en fin de journée | A |
| **Cote 241.6** | Poste de commandement de la LSSAH | A |
| **Cote 226.6** | Au nord de la Psel. Prise par Totenkopf le 12 | A |
| **Sovkhoz Oktiabrski** | Point d'appui disputé. La LSSAH s'en est repliée d'environ 1 km vers le sud sous la pression | A |
| **Sovkhoz Komsomolets** | Atteint par des chars soviétiques (31e Brigade blindée vers 10:30) | A |
| **Villages le long de la Psel** : Vasilyevka, Andreyevka, Mikhailovka, Bogoroditskoye, Petrovka, Krasny Oktiabr | Le 12 au soir, les chars soviétiques se replient sur Andreyevka. Le 18e Corps blindé tient l'est de Vasilyevka | A |
| **Storozhevoye, Iamki, Vinogradovka, Belenikhino** | Secteur sud (LSSAH sud, Das Reich, 2e Corps blindé, 2e Corps blindé de la Garde, 183e Div. de fusiliers) | B |
| **Trois ravins profonds (balki)** | Ils traversent le couloir de la Psel jusqu'à la voie ferrée et ont forcé les brigades du 18e Corps blindé à se tasser sur leur flanc gauche, vers Oktiabrski. **Mécanique importante** : obstacle aux blindés et couloirs d'infiltration | A |
| **Fossé antichar** près de la cote 252.2 | Franchi par la LSSAH le 11. Son rôle le 12 (des chars soviétiques qui s'y seraient piégés) **n'est pas documenté par les archives**. Le modéliser comme simple obstacle, sans scripter cet épisode | B |

## 3. Camp allemand — IIe Corps blindé SS (II. SS-Panzerkorps)

Commandant : **SS-Obergruppenführer Paul Hausser**.
Dispositif : **Totenkopf à gauche** (tête de pont de la Psel), **LSSAH au centre** (entre la Psel et la voie ferrée), **Das Reich à droite** (au sud-ouest de Prokhorovka). Éléments de la 167e Division d'infanterie à droite de Das Reich.

### 3.1 Totaux de blindés au soir du 11 juillet

Les sources divergent. Expose ce choix comme option de scénario.

| Division | Wikipédia (chars + canons d'assaut) | Rapports de la 4e Armée blindée (chars seuls, opérationnels) | Conf. |
|---|---|---|---|
| LSSAH | 77 | 56 | B |
| Das Reich | 95 | 61, dont 8 T-34 capturés | B |
| Totenkopf | 122 | 94 | B |
| **Total** | **294**, dont **15 Tiger** (Totenkopf 10, LSSAH 4, Das Reich 1) | **211** | B |
| Variante | Les registres du Corps donnent **232 chars opérationnels** au matin du 12 | | B |

### 3.2 Leibstandarte SS Adolf Hitler (LSSAH) — inventaire détaillé, soir du 11/07 [A]
Source : Kursk Data Base (Dupuy Institute).

| Matériel | Nombre |
|---|---|
| Pz IV lang (75 mm L/43-48) | 47 |
| Pz III lang | 4 |
| Pz III kurz | 1 |
| Pz III commandement (la plupart armés) | 7 |
| Pz III observation d'artillerie | 8 |
| Pz II | 4 |
| Pz I | 2 |
| Pz VI Tiger | 4 |
| StuG III | 10 |
| Marder III | 10 |
| Marder II (76,2 mm) | 1 |
| Hummel (150 mm automoteur) | 5 |
| Wespe (105 mm automoteur) | 12 |
| Grille (150 mm automoteur) | 12 |
| Canons antichars, Pak 37 mm compris, et Flak 88 | 71 |
| Artillerie et lance-roquettes ≥ 105 mm | 72 |

**En réparation au soir du 11/07 [A]** (Wheatley) : à court terme, 8 Pz III, 31 Pz IV et 7 Tiger ; à long terme, 2 Tiger. → **Mécanique de remise en ligne** : des véhicules peuvent revenir des ateliers pendant la partie (optionnel).

**Organisation (régiments)** [B] :
- **SS-Panzer-Regiment 1** : **un seul bataillon de chars présent**, le II. Abteilung. Le I. Abteilung était en Allemagne pour passer sur Panther. S'y ajoute la **13. (schwere) Kompanie** avec ses Tiger. Le nombre de compagnies du II. Abteilung est **débattu** (3 ou 4 compagnies moyennes). La 6e compagnie (von Ribbentrop) n'avait que **7 Pz IV** le matin du 12 [A]. → Modélise 4 compagnies et répartis les 47 Pz IV de façon plausible, en le marquant [C].
- **SS-Panzergrenadier-Regiment 1** : au sud de la voie ferrée. Il chasse l'infanterie soviétique de Storozhevoye vers 06:50 [A].
- **SS-Panzergrenadier-Regiment 2**, dont un bataillon sur semi-chenillés (SPW). Il forme le « Panzergruppe » avec les chars du II./SS-Pz.Rgt 1 [B].
- Autres : SS-Panzer-Aufklärungs-Abteilung 1, SS-Sturmgeschütz-Abteilung 1, SS-Panzerjäger-Abteilung 1, SS-Panzer-Artillerie-Regiment 1, bataillons du génie (Pionier) et de Flak [B/C].
- Commandant de division : **SS-Brigadeführer Theodor Wisch** [B].

### 3.3 Das Reich [B/C]
- Totaux : voir §3.1. **1 seul Tiger opérationnel** le 11 au soir [B]. **27 StuG III** opérationnels [A].
- **Répartition par type au 11/07 non trouvée.** Pour la V1, répartis les chars **au prorata de l'inventaire du 5/07** (rapport de 19:40) : Pz III kurz 1, Pz III lang 52, Pz IV lang 27, Pz VI 11, T-34 capturés 16 [A]. Ramène ensuite au total retenu (61 chars) en gardant **8 T-34** et **1 Tiger opérationnel** [C].
- Organisation : **SS-Panzer-Regiment 2** (un bataillon de chars allemands, une compagnie de Tiger, une unité de **T-34 capturés** autorisée dès mai 1943) ; **SS-Panzergrenadier-Regiment 3 « Deutschland »** ; **SS-Panzergrenadier-Regiment 4 « Der Führer »** ; Aufklärungs-, Sturmgeschütz- et Panzerjäger-Abteilung 2 ; SS-Panzer-Artillerie-Regiment 2 [B].
- Le 12 : la division passe une partie de son secteur à la 167e Division d'infanterie et **avance peu**. Le régiment « Deutschland » est prévu pour percer au sud-ouest de Prokhorovka [B].

### 3.4 Totenkopf — inventaire détaillé, soir du 11/07 [A]
Source : Kursk Data Base.

| Matériel | 11/07 au soir | 13/07 (pour équilibrage) |
|---|---|---|
| Pz III lang | 54 | 32 |
| Pz III observation | 5 | 5 |
| Pz III commandement | 7 | 5 |
| Pz IV kurz | 4 | 3 |
| Pz IV lang | 26 | 14 |
| Pz VI Tiger | 10 (+1 de plus dans le rapport du 12) | 0 |
| Tiger de commandement | 1 | 1 |
| StuG III | 21 | 20 |
| Marder II | 11 | 2 |

Ces chiffres montrent une baisse de 57 blindés disponibles (chars, StuG et Marder) entre le 11 et le 13. La plupart sont des **endommagés réparables**, pas des pertes définitives.

**Organisation** [B] :
- **SS-Panzer-Regiment 3** : **deux bataillons** (I. et II. Abteilung, chacun de 2 compagnies moyennes et 1 légère) et **une compagnie de Tiger** (environ 11 Tiger).
- **SS-Panzergrenadier-Regiment 5 « Thule »** et **SS-Panzergrenadier-Regiment 6 « Theodor Eicke »**.
- SS-Sturmgeschütz-Abteilung 3 (21 StuG), Panzerjäger-Abteilung (Marder), Aufklärungs-Abteilung, SS-Panzer-Artillerie-Regiment 3 [B/C].
- Commandant : **SS-Brigadeführer Hermann Priess** [B].
- Situation : tête de pont au nord de la Psel, ponts flottants. Attaque d'infanterie soviétique d'un bataillon sur l'ouest de la tête de pont à **03:15**, sans chars. Vers **11:15 (heure de Berlin)**, la division détourne une partie de ses blindés vers le sud pour franchir la Psel à Mikhailovka et prendre les Soviétiques à revers. Prise de la **cote 226.6** [A/B].

### 3.5 Effectifs humains allemands
Pas de chiffre fiable trouvé pour le 12/07. Utilise les **organigrammes théoriques** d'une SS-Panzergrenadier-Division de 1943, réduits d'un **taux d'usure à paramétrer** (une semaine de combats depuis le 5/07). Marque [C].

## 4. Camp soviétique

### 4.1 5e Armée blindée de la Garde (5-я гв. ТА)
Commandant : **lieutenant-général Pavel Rotmistrov**. Rattachée au Front de Voronej le 11/07. Les 2e Corps blindé et 2e Corps blindé de la Garde lui sont rattachés le 11/07.

**Totaux** : selon les sources, environ **616 chars et canons automoteurs engagés**, ou **860 opérationnels sous son commandement**, dont **514 engagés contre la LSSAH et Das Reich**. Rapport de l'armée : **808 (+32) blindés opérationnels le 12, dont 642 (+30) ont combattu** [A]. Environ deux tiers de T-34, le reste surtout des T-70, plus environ 31 à 35 Churchill [B].

#### 18e Corps blindé (18 тк) — major-général B. S. Bakharov
Situation à 17:00 le 11/07 [A] (Zamulin) :

| Unité | T-34 opér. | T-34 en route | T-34 en réparation | T-70 opér. | T-70 en route | Churchill opér. | Churchill en route |
|---|---|---|---|---|---|---|---|
| 110e Brigade blindée | 22 | – | 2 | 21 | – | – | – |
| 170e Brigade blindée | 22 | – | – | 17 | – | – | – |
| 181e Brigade blindée | 24 | – | – | 20 | – | – | – |
| 36e Régiment de chars lourds de la Garde (Churchill) | – | – | – | – | – | 18 | 2 |
| **Total du corps** | **68** | **26** | **5** | **58** | **5** | **18** | **2** |

- Variante signalée par une source secondaire : « 164 chars disponibles (64 T-34, 58 T-70, 18 Churchill) ». **Erreur de somme : cela fait 140** (décision I1). On garde le tableau du 11/07 à 17:00 par défaut. **149 ont combattu** [A].
- **32e Brigade de fusiliers motorisés** : appuie le premier échelon [A].
- Plan d'attaque [A] :
  - **1er échelon** : 181e Brigade (à droite, le long de la Psel vers Vasilyevka et Andreyevka) et 170e Brigade (à gauche, vers Oktiabrski), avec la 32e Brigade de fusiliers motorisés.
  - **2e échelon** : 36e Régiment de chars lourds de la Garde, derrière la 170e, en couverture du flanc droit.
  - **3e échelon** : 110e Brigade, détachement de reconnaissance et QG du corps.
- Déroulement [A] : la 170e Brigade a perdu **60 % de son matériel à 12:00**. À 14:00, la 181e tient Oktiabrski et combat sur la ligne Andreyevka – cote 241.6, et la 110e est à 500 m à l'est de Mikhailovka. Vers **18:00**, la 170e et la 181e percent entre Totenkopf et la LSSAH, puis se replient sur Andreyevka. À 14:00, le corps repousse une contre-attaque d'environ 50 chars depuis Bogoroditskoye, avec des « Tiger » signalés depuis la cote 226.6.

#### 29e Corps blindé (29 тк) — major-général I. F. Kirichenko
Situation à 16:00 le 11/07 [A] (rapport de combat n° 73) :

| Unité | T-34 | T-34 en réparation | T-70 | T-70 en réparation | Autres |
|---|---|---|---|---|---|
| 25e Brigade blindée | 31 | 1 | 36 | 3 | 1 KV, 1 SU-122, 1 SU-76 (attribution exacte incertaine) |
| 31e Brigade blindée | 29 | 3 | 38 | 1 | – |
| 32e Brigade blindée | 60 | 4 | – | – | – |
| 1446e Régiment d'artillerie automotrice | – | – | – | – | 11 SU-122, 8 SU-76 |
| **Total déclaré du corps** | **123** | | **81** | | **11 SU-122, 8 SU-76** |

- Le total déclaré ne correspond pas exactement à la somme des brigades : 7 T-70 appartiennent au 38e Bataillon blindé et 3 T-34 au 363e Bataillon de transmissions [A].
- **53e Brigade de fusiliers motorisés** [A].
- Le 12 : **les trois brigades attaquent en ligne**, avec environ 170 T-34 et T-70. La 25e Brigade (environ 55 chars) attaque au sud de la voie ferrée avec la 169e Brigade du 2e Corps blindé. La 32e Brigade attaque avec 3 batteries du 1446e Régiment d'artillerie automotrice. La 31e Brigade atteint le sovkhoz Komsomolets vers 10:30 [A/B].
- Témoignage utile pour l'organisation : le bataillon de T-70 de la 31e Brigade avait **39 T-70 au lieu de 31** le matin, et **15 le soir**. Les T-70 attaquaient en 3e ligne, derrière les T-34 [B].
- Pour l'équilibrage : le 29e Corps n'a plus que **33 T-34, 39 T-70, 3 SU-122 et 5 SU-76** le 14/07 [A].

#### 5e Corps mécanisé de la Garde (5 гв. мк) — major-général B. M. Skvortsov
- À 17:00 le 11/07 [A] : **120 T-34 opérationnels** (+43 en route, 1 en réparation), **56 T-70** (+4 en route, 1 en réparation).
- Brigades : 10e, 11e et 12e Brigades mécanisées de la Garde, 24e Brigade blindée de la Garde, 1447e Régiment d'artillerie automotrice [B].
- **En réserve le 12.** Une partie du corps (2 brigades mécanisées) et le détachement Trufanov sont envoyés au sud contre le IIIe Corps blindé [B].

#### 2e Corps blindé de la Garde « Tatsinskaïa » (2 гв. тк) — colonel A. S. Burdeiny
- **139 chars prêts au combat : 84 T-34, 52 T-70, 3 Churchill** [A/B].
- Brigades : 4e, 25e et 26e Brigades blindées de la Garde, 4e Brigade de fusiliers motorisés de la Garde [B]. La 26e Brigade (environ 40 chars) est détournée vers le sud [B].
- Mission : frapper la base du saillant allemand, c'est-à-dire le flanc de Das Reich (secteur Belenikhino – Vinogradovka). Pertes le 12 : 550 hommes au total, dont 145 tués ou disparus [A].

#### 2e Corps blindé (2 тк) — major-général A. F. Popov
- À 17:00 le 11/07 [A] : 35 T-34 (+7 en réparation), 46 T-70 (+2 en réparation), quelques Churchill. Rapport de l'armée : **59 blindés opérationnels le 12, 52 ont combattu** [A].
- Brigades : 26e, 99e et 169e Brigades blindées, 58e Brigade de fusiliers motorisés [B].
- La **169e Brigade** défend vers Storozhevoye avec **18 chars, dont 14 T-34** [A]. Le reste du corps, très usé, est surtout en appui.

#### Unités d'armée
- **53e Régiment de chars de la Garde** : 39 T-34 (+3 en route), 1 T-70 [A]. Envoyé au sud avec le détachement Trufanov [B].
- **1er Régiment de motocyclistes de la Garde** [A].

### 4.2 Infanterie soviétique [B, position précise à caler sur la carte]
| Formation | Rôle le 12/07 |
|---|---|
| **9e Division aéroportée de la Garde** (33e Corps de fusiliers de la Garde, 5e Armée de la Garde) | Défend devant Prokhorovka avec le 2e Corps blindé et le 301e Régiment antichar. Doit nettoyer la cote 252.2 derrière les chars |
| **42e Division de fusiliers de la Garde** (2 régiments) | Consolide les gains des 32e, 170e et 181e Brigades |
| **95e Division de fusiliers de la Garde** | Face à la tête de pont de Totenkopf, au nord de la Psel |
| **52e Division de fusiliers de la Garde** (6e Armée de la Garde, très affaiblie) | Au nord de la Psel |
| **183e Division de fusiliers** (69e Armée) | Secteur sud (Storozhevoye et Vinogradovka) |
| Autres possibles hors carte | 97e Division de fusiliers de la Garde, 10e et 31e Corps blindés (1re Armée blindée, vers l'ouest) |

- **Rattachement de corps à vérifier** : les sources hésitent entre le 32e et le 33e Corps de fusiliers de la Garde pour la 42e Division. 5e Armée de la Garde : **lieutenant-général A. S. Jadov**.
- Effectifs : pas de chiffre fiable trouvé. Utilise les **TOE soviétiques de 1943** réduits selon l'usure, et marque [C].

## 5. Chronologie du 12 juillet (événements de référence)
Ces événements servent à l'IA (plan soviétique) et aux tests d'équilibrage, **pas à des scripts forcés**.

| Heure | Événement | Conf. |
|---|---|---|
| 03:15 | Attaque d'infanterie soviétique (un bataillon) sur l'ouest de la tête de pont de Totenkopf | A |
| 05:45 | La LSSAH entend de très nombreux moteurs de chars | A |
| ~06:50 | Le SS-PzGR 1 chasse l'infanterie soviétique de Storozhevoye | A |
| ~08:00 | Préparation d'artillerie soviétique | A |
| 08:30 | Ordre « Stal ! Stal ! Stal ! » : attaque blindée des 18e et 29e Corps | A |
| ~10:30 | La 31e Brigade blindée atteint le sovkhoz Komsomolets | A |
| 11:15 (heure de Berlin) | Totenkopf détourne une partie de ses blindés vers le sud de la Psel | A |
| ~12:00 | La 170e Brigade a perdu 60 % de son matériel | A |
| après-midi | Des chars soviétiques atteignent Komsomolets et attaquent le SS-Panzer-Artillerie-Regiment 1. Orages | A |
| ~13:00 | Des avions d'assaut soviétiques attaquent par erreur les 32e et 170e Brigades blindées (tir fratricide, rapport de combat du 29e Corps blindé) | A |
| ~14:00 | Le 18e Corps repousse une contre-attaque d'environ 50 chars venue de Bogoroditskoye | A |
| ~18:00 | La 170e et la 181e Brigades percent entre Totenkopf et la LSSAH, puis se replient sur Andreyevka | A |
| fin de journée | La LSSAH tient la cote 252.2, avec un recul d'environ 1 km au sud d'Oktiabrski. Totenkopf tient la cote 226.6. Le 18e Corps tient l'est de Vasilyevka | A |

## 6. Pertes historiques (pour calibrer le moteur de combat)
| | Hommes | Blindés | Conf. |
|---|---|---|---|
| Allemands (IIe Corps blindé SS), 12/07 | 842 tués, blessés et disparus | 60 à 80 chars et canons d'assaut endommagés ou détruits. **Très peu de pertes définitives** (au moins 1 Tiger de la LSSAH détruit le 12 ou le 13, selon Wheatley) | A/B |
| Soviétiques (5e Armée blindée de la Garde), 12/07 | 3 563, dont 1 505 tués et disparus | 340 à 359 chars et automoteurs endommagés ou détruits, dont environ 207 irrécupérables (Zamulin / Tank Museum). Glantz et House : au moins 400 | A |
| Détail du 18e Corps, 12/07 | 471, dont 271 tués et disparus | 149 engagés | A |

**Objectif de calibration** : avec des ordres proches de l'historique, une partie doit produire un rapport de pertes blindées de l'ordre de **4 à 6 pour 1** en faveur des Allemands, une **forte proportion d'endommagés réparables** côté allemand, et **pas de percée décisive** d'aucun côté.

## 7. Conditions de victoire (proposition de design, à valider)
- Objectifs à points : cote 252.2, sovkhoz Oktiabrski, sovkhoz Komsomolets, cote 226.6, Andreyevka, Storozhevoye et la périphérie de Prokhorovka (gros bonus allemand).
- Points pour les pertes adverses, pondérés par type (un Tiger vaut plus qu'un T-70), avec un malus pour les unités encerclées.
- Niveaux : victoire décisive, marginale, nul (le résultat historique est proche d'un **nul tactique** : les Allemands tiennent le terrain mais n'atteignent pas Prokhorovka).

(Les sources sont détaillées en **partie E**.)


---

# PARTIE E — Sources à exploiter

**Consignes :**
- Pour chaque donnée reprise, ajoute la source dans `sources.json` et indique le niveau de confiance (A = archives citées, B = synthèse, C = estimation, `design` = paramètre de jeu).
- Quand deux sources se contredisent, **garde les deux** et expose une option de scénario.
- Si un site est inaccessible, **dis-le-moi** au lieu de deviner.
- Les sites secondaires peuvent se tromper. Recoupe les chiffres importants.

## E.1 Ordre de bataille, effectifs, chronologie
- Wikipédia, Battle of Prokhorovka (vue d'ensemble, positions, pertes) : https://en.wikipedia.org/wiki/Battle_of_Prokhorovka
- Wikipédia, Battle of Kursk order of battle (structure complète des deux camps) : https://en.wikipedia.org/wiki/Battle_of_Kursk_order_of_battle
- Zamulin via ArmchairGeneral, blindés de la 5e Armée blindée de la Garde au 11/07 (**à relire entièrement** pour I1 à I5) : http://www.armchairgeneral.com/rkkaww2/battles/Kursk/Zamulin_3_ZKB/Zamulin_3_05.htm
- Zamulin via ArmchairGeneral, pertes de la 5e Armée blindée de la Garde le 12/07 : http://www.armchairgeneral.com/rkkaww2/battles/Kursk/Zamulin_3_ZKB/Zamulin_3_08.htm
- Dossier Zamulin sur ArmchairGeneral (explore les autres pages) : http://www.armchairgeneral.com/rkkaww2/battles/Kursk/
- Dupuy Institute, catégorie Kursk (Kursk Data Base, inventaires LSSAH, Das Reich et Totenkopf, StuG, 18e et 29e Corps blindés, rapports horaires) : https://dupuyinstitute.org/category/kursk/
  - LSSAH, inventaire du 11/07 : https://dupuyinstitute.org/2019/07/26/but-it-really-wasnt-just-a-tank-battle/
  - Totenkopf : https://dupuyinstitute.org/2019/07/24/what-about-totenkopfs-losses/
  - Das Reich, inventaires de début juillet : https://dupuyinstitute.org/2018/09/05/das-reich-tank-losses-on-6-july/
  - StuG au 11/07 : https://dupuyinstitute.org/2019/08/21/so-what-were-the-assault-guns-doing-at-prokhorovka/
  - Organisation du régiment de chars de la LSSAH : https://dupuyinstitute.org/2021/03/04/summation-of-argument-of-lssah-pzrgt-organization-in-july-1943/
  - Positions des 181e et 170e Brigades : https://dupuyinstitute.org/2019/08/30/where-were-the-181st-and-170th-tank-brigades-on-12-july/
  - Adversaires du 18e Corps blindé : https://dupuyinstitute.org/2019/08/14/who-all-was-facing-the-xviii-tank-corps/
  - 29e Corps blindé, rapports de combat : https://dupuyinstitute.org/2019/09/17/losses-of-the-32nd-and-31st-tank-brigades-at-prokhorovka/
  - Pertes du 12/13 juillet : https://dupuyinstitute.org/2019/07/23/tank-losses-on-12-13-july-1943/
  - Rapports du matin de la LSSAH (horaires, fuseaux) : https://dupuyinstitute.org/2021/01/26/morning-reports-lssah-12-july-1932/
- Ben Wheatley (UEA), pertes blindées du IIe Corps blindé SS (PDF) : https://ueaeprints.uea.ac.uk/id/eprint/81739/1/Published_Version.pdf
- Ben Wheatley (UEA), « Slain Tiger » (PDF) : https://ueaeprints.uea.ac.uk/98147/1/Wheatley_2024_JSMS.pdf
- Warfare History Network, Ribbentrop at Prokhorovka (dispositif de la LSSAH, échelons soviétiques) : https://warfarehistorynetwork.com/article/ribbentrop-at-prokhorovka/
- The Tank Museum, Prokhorovka and the Myth of the Largest Tank Battle : https://tankmuseum.org/?p=12801

## E.2 Cartes et terrain
- Dupuy Institute, carte de Storozhevoye préparée pour un wargame (réf. carte 1:50 000 M 37-38A) : https://dupuyinstitute.org/2021/03/18/storozhevoye-map-for-the-game-prokhorovka/
- Dupuy Institute, carte et photo aérienne d'Oktiabrski : https://dupuyinstitute.org/2021/03/25/oktyabrskii-map-for-the-game-prokhorovka/
- Wikimedia, carte des positions dans la nuit du 11/07 : https://en.wikipedia.org/wiki/File:Prokhorovka,_Battle_of_Kursk,_night_11_July.png
- Berkeley, cartes topographiques militaires allemandes de l'URSS (1943-44, d'après des cartes soviétiques) : https://digicoll.lib.berkeley.edu/record/260121
- Indiana University, cartes topographiques militaires soviétiques (index téléchargeable) : https://libraries.indiana.edu/node/3219
- Relief : tuiles AWS Terrain Tiles (accès déjà validé)
- Géométrie stable : OpenStreetMap (Overpass) et OpenTopoMap

## E.3 Aviation
- Dupuy Institute, catégorie Front de l'Est (pertes et sorties de la 2e Armée aérienne et du VIII. Fliegerkorps, 5-18/07) : https://dupuyinstitute.org/category/world-war-ii/eastern-front/
- Dupuy Institute, rapports horaires du 12/07 (dont l'attaque d'avions d'assaut soviétiques sur les 32e et 170e Brigades blindées à 13:00 → tir fratricide) : https://dupuyinstitute.org/category/world-war-ii/page/10/
- Synthèse sur l'aviation à Koursk (ordres de grandeur, PTAB, Ju 87G, Hs 129) : https://migflug.com/afterburner/kursk-air-battle-1943-il-2-ptab-ju-87g-hs-129/

## E.4 Artillerie
- Préparation soviétique de 30 minutes, attaque à 08:30 : rapports cités par le Dupuy Institute (E.1, E.3).
- Cherche dans les sources ci-dessus l'artillerie de corps et d'armée (Nebelwerfer, régiments d'artillerie de la 5e Armée blindée de la Garde et de la 5e Armée de la Garde).

## E.5 Ouvrages de référence (non en ligne, à citer dans `sources.json`)
- V. Zamulin, *Demolishing the Myth: The Tank Battle at Prokhorovka* (2011)
- C. A. Lawrence, *Kursk: The Battle of Prokhorovka* (2015)
- D. Glantz et J. House, *The Battle of Kursk* (1999)
- R. Töppel, « The Battle of Prokhorovka: Facts Against Fables », *Journal of Slavic Military Studies* (2021)
- C. Bergström, *Kursk: The Air Battle July 1943* (2007)
- G. Nipe, *Blood, Steel, and Myth* (2011)

---
*Fin du prompt. Commence par A.2.*
