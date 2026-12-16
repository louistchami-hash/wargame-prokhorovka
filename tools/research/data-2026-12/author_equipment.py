"""
Rédaction du catalogue de matériel (data/equipment/equipment.json) et des sources techniques (data/sources.json).
Script de rédaction exécuté une fois : le JSON produit est ensuite la source éditable.
Règles : B = valeur lue sur la page Wikipédia citée (consultée le 2026-12-16) ; C = valeur extrapolée ou non trouvée
dans les sources consultées (note obligatoire) ; design = coefficient de jeu.
"""
import json, os
ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "..")
W = lambda slug: f"wiki-{slug}"
SRC = {}
def wsrc(slug, title):
    SRC[W(slug)] = {"id": W(slug), "kind": "web", "title": f"{title} — Wikipedia", "url": "https://en.wikipedia.org/wiki/" + title.replace(" ", "_"),
                    "publisher": "Wikipedia", "status": "consulted", "consulted": "2026-12-16"}
    return W(slug)
for slug, t in [("pz1","Panzer I"),("pz2","Panzer II"),("pz3","Panzer III"),("pz4","Panzer IV"),("tiger1","Tiger I"),("stug3","Sturmgeschütz III"),
                ("marder2","Marder II"),("marder3","Marder III"),("wespe","Wespe"),("hummel","Hummel (vehicle)"),("grille","Grille (artillery)"),
                ("t34","T-34"),("t70","T-70"),("churchill","Churchill tank"),("su122","SU-122"),("su76","SU-76"),
                ("kwk40","7.5 cm KwK 40"),("kwk36","8.8 cm KwK 36"),("kwk39","5 cm KwK 39"),("pak40","7.5 cm Pak 40"),("pak38","5 cm Pak 38"),
                ("pak36","3.7 cm Pak 36"),("flak88","8.8 cm Flak 18/36/37/41"),("f34","76 mm tank gun M1940 F-34"),("6pdr","Ordnance QF 6-pounder"),
                ("lefh18","10.5 cm leFH 18"),("sfh18","15 cm sFH 18"),("m30","122 mm howitzer M1938 (M-30)"),("82bm37","82-BM-37"),
                ("ptrd","PTRD-41"),("mg34","MG 34")]:
    wsrc(slug, t)

def P(conf, src=None, note=None):
    p = {"confidence": conf}
    if src: p["source"] = src if isinstance(src, list) else [src]
    if note: p["note"] = note
    return p
def v(value, conf, src=None, note=None): return {"value": value, **P(conf, src, note)}
D = lambda value, note=None: v(value, "design", None, note)

def bands_from(p100, p500, p1000, p1500, p2000):
    """Tranches [0-500, 500-1000, 1000-1500, 1500-2000, 2000-3000] : moyennes des bornes, la dernière à 90 % de la valeur à 2000 m."""
    return [round((p100 + p500) / 2), round((p500 + p1000) / 2), round((p1000 + p1500) / 2), round((p1500 + p2000) / 2), round(p2000 * 0.9)]

NOTE_BANDS = "Pénétration Pzgr. 39 sur plaque à 30°, ramenée aux tranches de distance (moyenne des bornes)."
GUN = {
  # canon : (pénétration par tranche, provenance, cadence pratique, probabilités de coup au but)
  "kwk40": (bands_from(106, 96, 85, 74, 64), P("B", W("kwk40"), NOTE_BANDS + " Valeur à 2000 m extrapolée (64 mm) [C]."), 5),
  "kwk36": (bands_from(132, 110, 99, 91, 83), P("B", W("kwk36"), NOTE_BANDS), 4),
  "kwk39": (bands_from(67, 57, 44, 34, 25), P("B", W("kwk39"), NOTE_BANDS + " Valeur à 2000 m extrapolée [C]."), 6),
  "kwk37": (bands_from(41, 39, 35, 33, 30), P("B", W("kwk40"), "7,5 cm KwK 37 L/24, obus perforant (tableau de la page KwK 40) ; valeur à 2000 m extrapolée [C]."), 6),
  "pak40": (bands_from(108, 96, 80, 64, 53), P("B", W("pak40"), NOTE_BANDS + " Valeur à 2000 m extrapolée [C]."), 6),
  "pak38": (bands_from(67, 57, 44, 34, 25), P("B", [W("pak38"), W("kwk39")], "Même munition et même longueur de tube que le 5 cm KwK 39 L/60 (page Pak 38) : valeurs de ce dernier."), 8),
  "pak36": ([30, 24, 18, 12, 6], P("C", W("pak36"), "Obus perforant ordinaire du 3,7 cm : valeurs estimées (la page ne donne que le Pzgr. 40, 64/31/22/20 mm)."), 8),
  "flak88": (bands_from(132, 110, 99, 91, 83), P("B", [W("flak88"), W("kwk36")], "Balistique du 8,8 cm KwK 36, dérivé du Flak 18 : valeurs de ce dernier."), 8),
  "kwk2cm": ([20, 14, 9, 5, 0], P("C", None, "Canon de 2 cm (Pz II, automitrailleuses, Flak 38) : ordre de grandeur, non sourcé."), 20),
  "f34": ([72, 65, 57, 49, 40], P("B", W("f34"), "BR-350A : 69 mm à 500 m et 61 mm à 1000 m (page F-34) ; autres tranches extrapolées [C]."), 4),
  "zis3": ([72, 65, 57, 49, 40], P("C", W("f34"), "76,2 mm ZiS-3 : même munition et vitesse initiale proche du F-34 ; valeurs du F-34."), 6),
  "45mm": ([46, 38, 30, 23, 16], P("C", None, "Canon de 45 mm (char T-70, canon antichar) : ordre de grandeur, non sourcé dans les pages consultées."), 7),
  "57mm": ([105, 92, 79, 66, 54], P("C", None, "57 mm ZiS-2 : ordre de grandeur, non sourcé dans les pages consultées."), 7),
  "6pdr": ([88, 78, 66, 55, 45], P("C", W("6pdr"), "6-pounder : 81 mm à 500 yd sur plaque à 30° (page Wikipédia) ; autres tranches extrapolées."), 6),
  "m30he": ([30, 30, 26, 22, 18], P("C", W("m30"), "Obusier de 122 mm tirant de l'explosif en tir direct : effet antichar par souffle, estimé."), 2),
  "ptrd": ([20, 8, 0, 0, 0], P("C", W("ptrd"), "Fusil antichar de 14,5 mm : ordre de grandeur."), 6),
}
HIT = {"tank": [0.8, 0.6, 0.4, 0.25, 0.12], "td": [0.85, 0.65, 0.45, 0.3, 0.15], "light": [0.75, 0.5, 0.3, 0.15, 0.05], "inf": [0.6, 0.3, 0.1, 0.0, 0.0]}
def aa(gun, hit="tank"):
    pen, prov, rof = GUN[gun]
    return {"penetration_mm": {"value": pen, **prov}, "hit": D(HIT[hit], "Probabilité relative de coup au but par tranche (paramètre de jeu)."), "rof_perMin": D(rof, "Cadence pratique de tir ajusté.")}
def ap(*vals): return D(list(vals), "Efficacité contre le personnel et les cibles molles par tranche (indice de jeu, 1 = un groupe d'infanterie à 250 m).")
def armor(front, side, src, conf="B", note=None, fslope=None, sslope=None):
    a = {"front_mm": v(front, conf, src, note), "side_mm": v(side, conf, src, note)}
    if fslope is not None: a["frontSlope_deg"] = v(fslope, conf, src)
    if sslope is not None: a["sideSlope_deg"] = v(sslope, conf, src)
    return a
def mob(cls, road, off, src=None, conf="B", note=None):
    return {"class": cls, "road_kmh": v(road, conf, src, note), "offroad_kmh": v(off, "C" if conf == "B" and src is None else conf, src, note) if False else v(off, conf, src, note)}
def mobx(cls, road, off, src_road, off_note):
    """Vitesse sur route sourcée, tout-terrain estimée."""
    return {"class": cls, "road_kmh": v(road, "B", src_road), "offroad_kmh": v(off, "C", src_road, off_note)}
MOBC = lambda cls, road, off, note: {"class": cls, "road_kmh": v(road, "C", None, note), "offroad_kmh": v(off, "C", None, note)}
FOOT = {"class": "foot", "road_kmh": D(5, "Marche à pied."), "offroad_kmh": D(4, "Marche à pied en terrain libre.")}
TOWED = lambda note="Pièce tractée : vitesse du tracteur ou de l'attelage." : {"class": "towed", "road_kmh": D(25, note), "offroad_kmh": D(10, note)}
REL = lambda x: D(x, "Probabilité de panne par heure de marche (paramètre de jeu).")
SIL = lambda x: D(x, "Silhouette relative (1 = char moyen) : visibilité et probabilité d'être touché.")

T = []
def eq(id, name, short, nation, cat, tc, crew, group, prov, **kw):
    e = {"id": id, "name": name, "shortName": short, "nation": nation, "category": cat, "targetClass": tc, "crew": crew, "group": group}
    e.update(kw)
    e["prov"] = prov
    T.append(e)
PROV_TYPE = lambda note=None, conf="B", src=None: P(conf, src, note)

# ---------------------------------------------------------------- Allemands : blindés
eq("pz1", "Panzerkampfwagen I (commandement)", "Pz I", "DE", "commandTank", "lightArmor", 2, "Chars légers", P("B", W("pz1")),
   armor=armor(13, 13, W("pz1")), antiPersonnel=ap(0.5, 0.3, 0.1, 0, 0), mobility=mob("tracked_light", 37, 25, W("pz1")), reliability=REL(0.02), silhouette=SIL(0.6))
eq("pz2", "Panzerkampfwagen II", "Pz II", "DE", "tank", "lightArmor", 3, "Chars légers", P("B", W("pz2")),
   armor=armor(30, 15, W("pz2"), "C", "Blindage frontal 30 mm et latéral 15 mm (versions tardives) : valeurs courantes, l'infobox étant tronquée."),
   antiArmor=aa("kwk2cm", "light"), antiPersonnel=ap(0.8, 0.5, 0.2, 0, 0), mobility=mobx("tracked_light", 39.5, 20, W("pz2"), "Tout-terrain estimé."), reliability=REL(0.015), silhouette=SIL(0.7))
eq("pz3_short", "Panzerkampfwagen III (canon court)", "Pz III kurz", "DE", "tank", "mediumArmor", 5, "Chars moyens", P("C", W("pz3"), "Assimilé au Pz III Ausf. N (7,5 cm KwK 37 L/24)."),
   armor=armor(50, 30, W("pz3"), "B", "Ausf. J et suivants : 50 mm de face ; flancs 30 mm [C]."), antiArmor=aa("kwk37"), antiPersonnel=ap(1.2, 1.0, 0.6, 0.3, 0.1),
   mobility=mob("tracked_medium", 40, 20, W("pz3")), reliability=REL(0.015), silhouette=SIL(1.0))
eq("pz3_long", "Panzerkampfwagen III (5 cm KwK 39 L/60)", "Pz III lang", "DE", "tank", "mediumArmor", 5, "Chars moyens", P("B", W("pz3")),
   armor=armor(50, 30, W("pz3"), "B", "Ausf. J et suivants : 50 mm de face ; flancs 30 mm [C]."), antiArmor=aa("kwk39"), antiPersonnel=ap(1.0, 0.8, 0.5, 0.2, 0.1),
   mobility=mob("tracked_medium", 40, 20, W("pz3")), reliability=REL(0.015), silhouette=SIL(1.0))
eq("pz3_cmd", "Panzerbefehlswagen III (char de commandement)", "Pz III Bef", "DE", "commandTank", "mediumArmor", 5, "Chars de commandement",
   P("C", W("pz3"), "Char de commandement : la plupart armés (D §3.2) ; assimilé au Pz III à canon court."),
   armor=armor(50, 30, W("pz3"), "B", "Ausf. J et suivants : 50 mm de face ; flancs 30 mm [C]."), antiArmor=aa("kwk37"), antiPersonnel=ap(0.8, 0.6, 0.4, 0.2, 0.05),
   mobility=mob("tracked_medium", 40, 20, W("pz3")), reliability=REL(0.015), silhouette=SIL(1.0))
eq("pz3_obs", "Panzerbeobachtungswagen III (observation d'artillerie)", "Pz III Beob", "DE", "observationTank", "mediumArmor", 5, "Chars d'observation",
   P("C", W("pz3"), "Char d'observation d'artillerie : armement réduit (mitrailleuse) ; améliore l'observation des tirs."),
   armor=armor(50, 30, W("pz3"), "B", "Ausf. J et suivants : 50 mm de face ; flancs 30 mm [C]."), antiPersonnel=ap(0.5, 0.3, 0.1, 0, 0),
   mobility=mob("tracked_medium", 40, 20, W("pz3")), reliability=REL(0.015), silhouette=SIL(1.0), detectionRange_m=D(4000, "Optiques d'observation d'artillerie."))
eq("pz4_short", "Panzerkampfwagen IV (7,5 cm KwK 37 L/24)", "Pz IV kurz", "DE", "tank", "mediumArmor", 5, "Chars moyens", P("B", W("pz4")),
   armor=armor(80, 30, W("pz4"), "C", "Valeurs de la version tardive (80/30 mm) ; les versions à canon court avaient souvent moins."), antiArmor=aa("kwk37"), antiPersonnel=ap(1.3, 1.1, 0.7, 0.3, 0.1),
   mobility=mob("tracked_medium", 38, 16, W("pz4")), reliability=REL(0.015), silhouette=SIL(1.05))
eq("pz4_long", "Panzerkampfwagen IV (7,5 cm KwK 40 L/43-48)", "Pz IV lang", "DE", "tank", "mediumArmor", 5, "Chars moyens", P("B", W("pz4")),
   armor=armor(80, 30, W("pz4"), "B", "Caisse 80 mm de face, tourelle 50 mm ; flancs 30 mm."), antiArmor=aa("kwk40"), antiPersonnel=ap(1.2, 1.0, 0.7, 0.3, 0.1),
   mobility=mob("tracked_medium", 38, 16, W("pz4")), reliability=REL(0.015), silhouette=SIL(1.05))
eq("pz4_ammo", "Panzerkampfwagen IV (ravitailleur de munitions)", "Pz IV Mun", "DE", "commandTank", "mediumArmor", 3, "Chars de commandement",
   P("C", W("pz4"), "Version de ravitaillement en munitions : désarmée."), armor=armor(80, 30, W("pz4")), mobility=mob("tracked_medium", 38, 16, W("pz4")), reliability=REL(0.015), silhouette=SIL(1.05))
eq("tiger1", "Panzerkampfwagen VI Tiger I", "Tiger", "DE", "tank", "heavyArmor", 5, "Chars lourds", P("B", W("tiger1")),
   armor=armor(100, 80, W("tiger1"), "C", "Valeurs courantes (100 mm de face, 80 mm de flanc) ; l'infobox consultée est tronquée."),
   antiArmor=aa("kwk36"), antiPersonnel=ap(1.4, 1.2, 0.9, 0.5, 0.2), mobility=mobx("tracked_heavy", 45.4, 20, W("tiger1"), "Tout-terrain : borne basse de l'infobox (« 20 – »)."),
   reliability=REL(0.03), silhouette=SIL(1.25), detectionRange_m=D(3000, "Optiques de qualité."))
eq("tiger1_cmd", "Panzerbefehlswagen VI Tiger (commandement)", "Tiger Bef", "DE", "commandTank", "heavyArmor", 5, "Chars de commandement",
   P("C", W("tiger1"), "Version de commandement, armement conservé."), armor=armor(100, 80, W("tiger1"), "C", "Valeurs courantes."),
   antiArmor=aa("kwk36"), antiPersonnel=ap(1.2, 1.0, 0.7, 0.4, 0.1), mobility=mobx("tracked_heavy", 45.4, 20, W("tiger1"), "Tout-terrain estimé."), reliability=REL(0.03), silhouette=SIL(1.25))
eq("t34_captured", "T-34 capturé (Das Reich)", "T-34 (r)", "DE", "tank", "mediumArmor", 4, "Chars moyens", P("B", [W("t34"), "prompt-partie-d"], "T-34 capturés utilisés par Das Reich (D §3.3)."),
   armor=armor(45, 40, W("t34"), "B", None, 60, 41), antiArmor=aa("f34"), antiPersonnel=ap(1.1, 0.9, 0.6, 0.3, 0.1), mobility=mobx("tracked_medium", 53, 25, W("t34"), "Tout-terrain estimé."), reliability=REL(0.02), silhouette=SIL(1.0))
eq("stug3", "Sturmgeschütz III (7,5 cm StuK 40 L/48)", "StuG III", "DE", "assaultGun", "mediumArmor", 4, "Canons d'assaut", P("B", W("stug3")),
   armor=armor(80, 30, W("stug3"), "B", "Blindage 16–80 mm (infobox) ; flancs 30 mm [C]."), antiArmor=aa("kwk40", "td"), antiPersonnel=ap(1.1, 0.9, 0.6, 0.3, 0.1),
   mobility=mobx("tracked_medium", 40, 20, W("stug3"), "Tout-terrain estimé."), reliability=REL(0.012), silhouette=SIL(0.85))
eq("marder2", "Marder II (chasseur de chars)", "Marder II", "DE", "tankDestroyer", "lightArmor", 4, "Chasseurs de chars", P("B", W("marder2")),
   armor=armor(35, 14.5, W("marder2")), antiArmor=aa("pak40", "td"), antiPersonnel=ap(0.6, 0.5, 0.3, 0.1, 0.05),
   mobility=mobx("tracked_light", 40, 20, W("marder2"), "Tout-terrain estimé."), reliability=REL(0.015), silhouette=SIL(0.9))
eq("marder3", "Marder III (chasseur de chars)", "Marder III", "DE", "tankDestroyer", "lightArmor", 4, "Chasseurs de chars", P("B", W("marder3")),
   armor=armor(50, 15, W("marder3"), "C", "Blindage 10–50 mm (infobox) : 50 mm de face, 15 mm de flanc estimés."), antiArmor=aa("pak40", "td"), antiPersonnel=ap(0.6, 0.5, 0.3, 0.1, 0.05),
   mobility=mobx("tracked_light", 35, 18, W("marder3"), "Vitesse sur route : borne basse de l'infobox ; tout-terrain estimé."), reliability=REL(0.015), silhouette=SIL(0.85))
# ---------------------------------------------------------------- Allemands : artillerie automotrice et tractée
eq("wespe", "Wespe (obusier automoteur de 10,5 cm)", "Wespe", "DE", "spArtillery", "lightArmor", 5, "Artillerie automotrice", P("B", W("wespe")),
   armor=armor(30, 15, W("wespe"), "C", "Blindage 5–30 mm (infobox) : répartition estimée."), antiPersonnel=ap(0.3, 0.2, 0.1, 0, 0),
   indirect={"caliber_mm": 105, "maxRange_m": v(10675, "B", W("lefh18"), "Portée du le.FH 18 dont il dérive (le.FH 18/2 : proche)."), "hePower": D(1.0, "Puissance explosive relative (105 mm = 1)."), "rof_perMin": v(6, "B", W("lefh18"), "6 à 8 coups/min.")},
   mobility=mobx("tracked_light", 40, 20, W("wespe"), "Tout-terrain estimé."), reliability=REL(0.015), silhouette=SIL(0.8))
eq("hummel", "Hummel (obusier automoteur de 15 cm)", "Hummel", "DE", "spArtillery", "lightArmor", 6, "Artillerie automotrice", P("B", W("hummel")),
   armor=armor(30, 20, W("hummel"), "C", "Blindage 10–30 mm (infobox) : répartition estimée."), antiPersonnel=ap(0.3, 0.2, 0.1, 0, 0),
   indirect={"caliber_mm": 150, "maxRange_m": v(13250, "B", W("sfh18"), "Portée du s.FH 18."), "hePower": D(2.4, "Puissance explosive relative (105 mm = 1)."), "rof_perMin": v(4, "B", W("sfh18"))},
   mobility=mobx("tracked_medium", 42, 20, W("hummel"), "Tout-terrain estimé."), reliability=REL(0.02), silhouette=SIL(1.1))
eq("grille", "Grille (canon d'infanterie automoteur de 15 cm)", "Grille", "DE", "spArtillery", "lightArmor", 5, "Artillerie automotrice", P("B", W("grille")),
   armor=armor(25, 15, None, "C", "Blindage léger, non relevé."), antiPersonnel=ap(0.5, 0.3, 0.1, 0, 0),
   indirect={"caliber_mm": 150, "maxRange_m": v(4700, "C", None, "Portée du 15 cm sIG 33, non relevée."), "hePower": D(2.6, "Puissance explosive relative (105 mm = 1)."), "rof_perMin": D(3)},
   mobility=mobx("tracked_light", 35, 18, W("grille"), "Tout-terrain estimé."), reliability=REL(0.015), silhouette=SIL(0.8))
eq("lefh18", "Obusier léger de 10,5 cm le.FH 18", "le.FH 18", "DE", "towedArtillery", "gun", 6, "Artillerie tractée", P("B", W("lefh18")),
   indirect={"caliber_mm": 105, "maxRange_m": v(10675, "B", W("lefh18")), "hePower": D(1.0), "rof_perMin": v(6, "B", W("lefh18"), "6 à 8 coups/min.")}, mobility=TOWED(), reliability=REL(0.005), silhouette=SIL(0.5))
eq("sfh18", "Obusier lourd de 15 cm s.FH 18", "s.FH 18", "DE", "towedArtillery", "gun", 7, "Artillerie tractée", P("B", W("sfh18")),
   indirect={"caliber_mm": 150, "maxRange_m": v(13250, "B", W("sfh18")), "hePower": D(2.4), "rof_perMin": v(4, "B", W("sfh18"))}, mobility=TOWED(), reliability=REL(0.005), silhouette=SIL(0.6))
eq("k18_105", "Canon lourd de 10,5 cm s.K 18", "s.K 18", "DE", "towedArtillery", "gun", 7, "Artillerie tractée", P("C", None, "Caractéristiques non relevées dans les pages consultées."),
   indirect={"caliber_mm": 105, "maxRange_m": v(19000, "C", None, "Portée courante, non relevée."), "hePower": D(1.0), "rof_perMin": D(6)}, mobility=TOWED(), reliability=REL(0.005), silhouette=SIL(0.6))
eq("nbw41", "Lance-roquettes de 15 cm Nebelwerfer 41", "NbW 41", "DE", "rocketArtillery", "gun", 5, "Lance-roquettes", P("C", None, "Caractéristiques non relevées (page Nebelwerfer sans infobox lisible)."),
   indirect={"caliber_mm": 150, "maxRange_m": v(6900, "C", None, "Portée courante, non relevée."), "hePower": D(3.0, "Salve de six roquettes."), "rof_perMin": D(0.6, "Une salve toutes les 90 s environ.")}, mobility=TOWED(), reliability=REL(0.005), silhouette=SIL(0.4))
eq("nbw42", "Lance-roquettes de 21 cm Nebelwerfer 42", "NbW 42", "DE", "rocketArtillery", "gun", 5, "Lance-roquettes", P("C", None, "Caractéristiques non relevées."),
   indirect={"caliber_mm": 210, "maxRange_m": v(7800, "C", None, "Portée courante, non relevée."), "hePower": D(4.0, "Salve de cinq roquettes."), "rof_perMin": D(0.5)}, mobility=TOWED(), reliability=REL(0.005), silhouette=SIL(0.4))
eq("leig18", "Canon d'infanterie léger de 7,5 cm le.IG 18", "le.IG 18", "DE", "towedArtillery", "gun", 5, "Canons d'infanterie", P("C", None, "Caractéristiques non relevées."),
   antiPersonnel=ap(1.5, 1.2, 0.8, 0.4, 0.1), indirect={"caliber_mm": 75, "maxRange_m": v(3550, "C", None, "Portée courante, non relevée."), "hePower": D(0.5), "rof_perMin": D(8)}, mobility=TOWED(), reliability=REL(0.005), silhouette=SIL(0.35))
eq("sig33", "Canon d'infanterie lourd de 15 cm s.IG 33", "s.IG 33", "DE", "towedArtillery", "gun", 7, "Canons d'infanterie", P("C", None, "Caractéristiques non relevées."),
   indirect={"caliber_mm": 150, "maxRange_m": v(4700, "C", None, "Portée courante, non relevée."), "hePower": D(2.6), "rof_perMin": D(3)}, mobility=TOWED(), reliability=REL(0.005), silhouette=SIL(0.5))
# ---------------------------------------------------------------- Allemands : antichars, DCA
eq("pak36", "Canon antichar de 3,7 cm Pak 36", "Pak 36", "DE", "towedAT", "gun", 5, "Canons antichars", P("B", W("pak36")),
   antiArmor=aa("pak36", "td"), antiPersonnel=ap(0.4, 0.3, 0.1, 0, 0), mobility=TOWED(), reliability=REL(0.003), silhouette=SIL(0.25))
eq("pak38", "Canon antichar de 5 cm Pak 38", "Pak 38", "DE", "towedAT", "gun", 5, "Canons antichars", P("B", W("pak38")),
   antiArmor=aa("pak38", "td"), antiPersonnel=ap(0.4, 0.3, 0.15, 0.05, 0), mobility=TOWED(), reliability=REL(0.003), silhouette=SIL(0.3))
eq("pak40", "Canon antichar de 7,5 cm Pak 40", "Pak 40", "DE", "towedAT", "gun", 6, "Canons antichars", P("B", W("pak40"), "Les « 75 mm AT » de l'inventaire de la LSSAH sont assimilés au Pak 40 [C]."),
   antiArmor=aa("pak40", "td"), antiPersonnel=ap(0.5, 0.4, 0.2, 0.05, 0), mobility=TOWED(), reliability=REL(0.003), silhouette=SIL(0.35))
eq("flak88", "Canon antiaérien de 8,8 cm Flak 18/36", "Flak 88", "DE", "aaGun", "gun", 10, "Défense antiaérienne", P("B", W("flak88")),
   antiArmor=aa("flak88", "td"), antiPersonnel=ap(0.8, 0.7, 0.5, 0.3, 0.2), mobility=TOWED(), reliability=REL(0.004), silhouette=SIL(0.8))
eq("flak20", "Canon antiaérien de 2 cm Flak 38 (tracté)", "Flak 2 cm", "DE", "aaGun", "gun", 4, "Défense antiaérienne", P("C", None, "Caractéristiques non relevées."),
   antiArmor=aa("kwk2cm", "light"), antiPersonnel=ap(1.5, 1.0, 0.4, 0.1, 0), mobility=TOWED(), reliability=REL(0.004), silhouette=SIL(0.25))
eq("flak20_sp", "Canon antiaérien de 2 cm automoteur (simple ou quadruple)", "Flak 2 cm Sf", "DE", "aaGun", "softVehicle", 5, "Défense antiaérienne",
   P("C", None, "Regroupe les 2 cm automoteurs simples et quadruples de l'inventaire (24 + 11 à la LSSAH)."),
   antiArmor=aa("kwk2cm", "light"), antiPersonnel=ap(2.0, 1.4, 0.6, 0.1, 0), mobility=MOBC("halftrack", 50, 25, "Semi-chenillé porteur : estimé."), reliability=REL(0.01), silhouette=SIL(0.6))
eq("flak37_sp", "Canon antiaérien de 3,7 cm automoteur", "Flak 3,7 cm Sf", "DE", "aaGun", "softVehicle", 6, "Défense antiaérienne", P("C", None, "Caractéristiques non relevées."),
   antiArmor=aa("pak36", "light"), antiPersonnel=ap(1.8, 1.4, 0.8, 0.3, 0.1), mobility=MOBC("halftrack", 50, 25, "Semi-chenillé porteur : estimé."), reliability=REL(0.01), silhouette=SIL(0.7))
# ---------------------------------------------------------------- Allemands : véhicules
for id_, name, short, cat, tc, crew, grp, road, off, extra in [
    ("ac_light", "Automitrailleuse légère (Sd.Kfz. 221, 222, 223, 247, 261)", "AM légère", "armoredCar", "lightArmor", 3, "Automitrailleuses", 80, 30, {"antiArmor": aa("kwk2cm", "light"), "antiPersonnel": ap(1.0, 0.6, 0.2, 0, 0)}),
    ("ac_heavy", "Automitrailleuse lourde à huit roues (Sd.Kfz. 231, 232, 263)", "AM lourde", "armoredCar", "lightArmor", 4, "Automitrailleuses", 85, 35, {"antiArmor": aa("kwk2cm", "light"), "antiPersonnel": ap(1.0, 0.6, 0.2, 0, 0)}),
    ("spw_light", "Semi-chenillé léger (Sd.Kfz. 250 et variantes)", "Sd.Kfz. 250", "halftrack", "lightArmor", 2, "Semi-chenillés", 60, 25, {"antiPersonnel": ap(0.6, 0.4, 0.1, 0, 0)}),
    ("spw_medium", "Semi-chenillé moyen (Sd.Kfz. 251 et variantes)", "Sd.Kfz. 251", "halftrack", "lightArmor", 2, "Semi-chenillés", 52, 25, {"antiPersonnel": ap(0.6, 0.4, 0.1, 0, 0)}),
    ("truck_de", "Camion (Opel Blitz et équivalents)", "Camion", "truck", "softVehicle", 1, "Véhicules", 80, 15, {}),
    ("moto_de", "Motocyclette (avec ou sans side-car)", "Moto", "truck", "softVehicle", 2, "Véhicules", 70, 20, {}),
]:
    kw = dict(extra)
    if cat in ("armoredCar", "halftrack"): kw["armor"] = armor(14.5, 8, None, "C", "Blindage léger courant, non relevé.")
    eq(id_, name, short, "DE", cat, tc, crew, grp, P("C", None, "Véhicule : caractéristiques courantes, non relevées."),
       mobility=MOBC("halftrack" if cat == "halftrack" else "wheeled", road, off, "Vitesses courantes, non relevées."), reliability=REL(0.01), silhouette=SIL(0.6 if cat != "truck" else 0.7), **kw)
# ---------------------------------------------------------------- Allemands : infanterie
eq("inf_squad_de", "Groupe de combat d'infanterie (Gruppe, 10 hommes, 1 mitrailleuse)", "Groupe", "DE", "infantrySquad", "infantry", 10, "Infanterie",
   P("C", W("mg34"), "Groupe type 1943 : dix hommes et une mitrailleuse légère MG 34/42."), antiPersonnel=ap(1.0, 0.6, 0.2, 0.05, 0),
   antiArmor={"penetration_mm": v([100, 0, 0, 0, 0], "C", None, "Armes antichars rapprochées (grenades, charges) : seulement au contact."), "hit": D([0.15, 0, 0, 0, 0]), "rof_perMin": D(1)},
   mobility=FOOT, reliability=REL(0.0), silhouette=SIL(0.3))
eq("hmg_de", "Groupe de mitrailleuse lourde (s.MG 34/42 sur affût)", "s.MG", "DE", "mgTeam", "infantry", 6, "Infanterie", P("B", W("mg34"), "Portée pratique 3500 m sur affût (page MG 34) ; effectif de six hommes [C]."),
   antiPersonnel=ap(1.6, 1.2, 0.7, 0.3, 0.05), mobility=FOOT, reliability=REL(0.0), silhouette=SIL(0.25))
eq("mortar81_de", "Mortier de 8 cm GrW 34", "GrW 34", "DE", "mortar", "infantry", 6, "Mortiers", P("C", None, "Caractéristiques non relevées (page absente)."),
   indirect={"caliber_mm": 81, "maxRange_m": v(2400, "C", None, "Portée courante, non relevée."), "hePower": D(0.35), "rof_perMin": D(12)}, mobility=FOOT, reliability=REL(0.0), silhouette=SIL(0.2))
eq("engineer_squad_de", "Groupe de pionniers (génie)", "Pionniers", "DE", "infantrySquad", "infantry", 10, "Infanterie", P("C", None, "Groupe de génie : effectif type de dix hommes."),
   antiPersonnel=ap(1.0, 0.5, 0.2, 0, 0), antiArmor={"penetration_mm": v([140, 0, 0, 0, 0], "C", None, "Charges et lance-flammes : seulement au contact."), "hit": D([0.2, 0, 0, 0, 0]), "rof_perMin": D(1)},
   mobility=FOOT, reliability=REL(0.0), silhouette=SIL(0.3))

# ---------------------------------------------------------------- Soviétiques : blindés
eq("t34", "T-34 modèle 1942/1943 (76,2 mm F-34)", "T-34", "SU", "tank", "mediumArmor", 4, "Chars moyens", P("B", W("t34")),
   armor=armor(45, 40, W("t34"), "B", "Caisse 45 mm à 60° de face, 40 mm à 41° de flanc.", 60, 41), antiArmor=aa("f34"), antiPersonnel=ap(1.1, 0.9, 0.6, 0.3, 0.1),
   mobility=mobx("tracked_medium", 53, 25, W("t34"), "Tout-terrain estimé."), reliability=REL(0.02), silhouette=SIL(1.0), detectionRange_m=D(1800, "Vision limitée (tourelle à deux hommes, peu d'épiscopes)."))
eq("t70", "T-70 (char léger, 45 mm)", "T-70", "SU", "tank", "lightArmor", 2, "Chars légers", P("B", W("t70")),
   armor=armor(45, 15, W("t70"), "C", "Blindage 10–50 mm (infobox) : 45 mm de face, 15 mm de flanc estimés."), antiArmor=aa("45mm", "light"), antiPersonnel=ap(0.8, 0.6, 0.3, 0.1, 0),
   mobility=mobx("tracked_light", 45, 24, W("t70"), "Tout-terrain estimé."), reliability=REL(0.012), silhouette=SIL(0.7), detectionRange_m=D(1500, "Un seul homme en tourelle."))
eq("churchill", "Churchill Mk III/IV (6-pounder, prêt-bail)", "Churchill", "SU", "tank", "heavyArmor", 5, "Chars lourds", P("B", W("churchill"), "Versions reçues par l'URSS : Mk III et IV à canon de 6 livres [C]."),
   armor=armor(102, 76, W("churchill"), "B", "Mk III–IV : 102 mm de face, 76 mm de flanc."), antiArmor=aa("6pdr"), antiPersonnel=ap(0.8, 0.6, 0.4, 0.2, 0.05),
   mobility={"class": "tracked_heavy", "road_kmh": v(25, "B", W("churchill"), "13,5 à 16,4 mph."), "offroad_kmh": v(13, "C", W("churchill"), "Tout-terrain estimé.")}, reliability=REL(0.025), silhouette=SIL(1.2))
eq("kv1", "KV-1 (char lourd)", "KV-1", "SU", "tank", "heavyArmor", 5, "Chars lourds", P("C", None, "Un exemplaire à la 25e Brigade blindée (D §4.1) ; caractéristiques non relevées (infobox illisible)."),
   armor=armor(75, 75, None, "C", "Valeurs courantes, non relevées."), antiArmor=aa("f34"), antiPersonnel=ap(1.1, 0.9, 0.6, 0.3, 0.1),
   mobility=MOBC("tracked_heavy", 35, 15, "Vitesses courantes, non relevées."), reliability=REL(0.03), silhouette=SIL(1.2))
eq("su122", "SU-122 (obusier automoteur de 122 mm)", "SU-122", "SU", "spArtillery", "mediumArmor", 5, "Artillerie automotrice", P("B", W("su122")),
   armor=armor(45, 40, W("su122"), "B", "45 mm (infobox) ; flancs du T-34 [C].", 50, 20), antiArmor=aa("m30he"), antiPersonnel=ap(1.4, 1.2, 0.8, 0.4, 0.2),
   indirect={"caliber_mm": 122, "maxRange_m": v(11800, "B", W("m30"), "Portée de l'obusier M-30 dont dérive le M-30S."), "hePower": D(1.6), "rof_perMin": v(2, "C", None, "Cadence réduite en casemate.")},
   mobility=mobx("tracked_medium", 55, 25, W("su122"), "Tout-terrain estimé."), reliability=REL(0.02), silhouette=SIL(1.0))
eq("su76", "SU-76 (canon automoteur de 76,2 mm)", "SU-76", "SU", "assaultGun", "lightArmor", 4, "Canons automoteurs", P("B", W("su76")),
   armor=armor(35, 15, W("su76"), "B", "Face 25–35 mm, flancs 10–15 mm (bornes hautes)."), antiArmor=aa("zis3", "td"), antiPersonnel=ap(1.0, 0.8, 0.5, 0.2, 0.05),
   indirect={"caliber_mm": 76, "maxRange_m": v(13290, "C", None, "Portée du ZiS-3, non relevée."), "hePower": D(0.6), "rof_perMin": D(8)},
   mobility=mobx("tracked_light", 45, 25, W("su76"), "Tout-terrain estimé."), reliability=REL(0.03), silhouette=SIL(0.75))
eq("su152", "SU-152 (obusier-canon automoteur de 152 mm)", "SU-152", "SU", "spArtillery", "heavyArmor", 5, "Artillerie automotrice",
   P("C", None, "1529e Régiment d'artillerie automotrice (à Prokhorovka le 13/07, rapport du 29e Corps cité par Dupuy) ; caractéristiques non relevées."),
   armor=armor(75, 60, None, "C", "Valeurs courantes, non relevées."), antiArmor=aa("m30he"), antiPersonnel=ap(1.6, 1.4, 1.0, 0.6, 0.3),
   indirect={"caliber_mm": 152, "maxRange_m": v(13000, "C", None, "Non relevée."), "hePower": D(2.6), "rof_perMin": D(1.5)}, mobility=MOBC("tracked_heavy", 43, 18, "Non relevées."), reliability=REL(0.03), silhouette=SIL(1.2))
# ---------------------------------------------------------------- Soviétiques : artillerie, antichars, DCA
eq("zis3", "Canon divisionnaire de 76,2 mm ZiS-3", "ZiS-3", "SU", "towedArtillery", "gun", 6, "Artillerie tractée", P("C", W("f34"), "Caractéristiques non relevées (page sans infobox) ; balistique proche du F-34."),
   antiArmor=aa("zis3", "td"), antiPersonnel=ap(1.0, 0.8, 0.5, 0.2, 0.05), indirect={"caliber_mm": 76, "maxRange_m": v(13290, "C", None, "Non relevée."), "hePower": D(0.6), "rof_perMin": D(10)},
   mobility=TOWED(), reliability=REL(0.003), silhouette=SIL(0.35))
eq("regt76", "Canon régimentaire de 76,2 mm", "76 rég.", "SU", "towedArtillery", "gun", 6, "Canons d'infanterie", P("C", None, "Modèles 1927 et 1943 regroupés ; non relevés."),
   antiArmor=aa("45mm", "td"), antiPersonnel=ap(1.4, 1.1, 0.7, 0.3, 0.05), indirect={"caliber_mm": 76, "maxRange_m": v(8500, "C", None, "Non relevée."), "hePower": D(0.5), "rof_perMin": D(8)},
   mobility=TOWED(), reliability=REL(0.003), silhouette=SIL(0.3))
eq("m30", "Obusier de 122 mm M-30", "M-30", "SU", "towedArtillery", "gun", 8, "Artillerie tractée", P("B", W("m30")),
   indirect={"caliber_mm": 122, "maxRange_m": v(11800, "B", W("m30")), "hePower": D(1.6), "rof_perMin": v(5, "B", W("m30"), "5 à 6 coups/min.")}, mobility=TOWED(), reliability=REL(0.004), silhouette=SIL(0.5))
eq("ml20", "Obusier-canon de 152 mm ML-20", "ML-20", "SU", "towedArtillery", "gun", 9, "Artillerie tractée", P("C", None, "Caractéristiques non relevées (page sans infobox lisible)."),
   indirect={"caliber_mm": 152, "maxRange_m": v(17000, "C", None, "Non relevée."), "hePower": D(2.6), "rof_perMin": D(3)}, mobility=TOWED(), reliability=REL(0.004), silhouette=SIL(0.6))
eq("bm13", "Lance-roquettes multiple BM-13 « Katioucha »", "BM-13", "SU", "rocketArtillery", "softVehicle", 5, "Lance-roquettes", P("C", None, "Caractéristiques non relevées."),
   indirect={"caliber_mm": 132, "maxRange_m": v(8400, "C", None, "Non relevée."), "hePower": D(6.0, "Salve de seize roquettes."), "rof_perMin": D(0.15, "Une salve, puis long rechargement.")},
   mobility=MOBC("wheeled", 60, 15, "Camion porteur : estimé."), reliability=REL(0.01), silhouette=SIL(0.7))
eq("at45", "Canon antichar de 45 mm (modèles 1937 et 1942)", "45 mm", "SU", "towedAT", "gun", 6, "Canons antichars", P("C", None, "Non relevé dans les pages consultées."),
   antiArmor=aa("45mm", "td"), antiPersonnel=ap(0.5, 0.4, 0.2, 0.05, 0), mobility=TOWED(), reliability=REL(0.003), silhouette=SIL(0.25))
eq("at57", "Canon antichar de 57 mm ZiS-2", "ZiS-2", "SU", "towedAT", "gun", 6, "Canons antichars", P("C", None, "Un régiment antichar de 57 mm appuie le 18e Corps blindé (plan cité par Dupuy) ; caractéristiques non relevées."),
   antiArmor=aa("57mm", "td"), antiPersonnel=ap(0.5, 0.4, 0.2, 0.05, 0), mobility=TOWED(), reliability=REL(0.003), silhouette=SIL(0.3))
eq("ptrd", "Fusil antichar de 14,5 mm (PTRD/PTRS)", "PTR", "SU", "infantrySquad", "infantry", 2, "Infanterie", P("B", W("ptrd"), "Équipe de deux hommes (page PTRD-41)."),
   antiArmor=aa("ptrd", "inf"), antiPersonnel=ap(0.3, 0.1, 0, 0, 0), mobility=FOOT, reliability=REL(0.0), silhouette=SIL(0.15))
eq("aa37_su", "Canon antiaérien de 37 mm 61-K", "37 mm DCA", "SU", "aaGun", "gun", 7, "Défense antiaérienne", P("C", None, "Non relevé."),
   antiArmor=aa("pak36", "light"), antiPersonnel=ap(1.6, 1.2, 0.6, 0.2, 0.05), mobility=TOWED(), reliability=REL(0.004), silhouette=SIL(0.35))
eq("aa25_su", "Canon antiaérien de 25 mm 72-K", "25 mm DCA", "SU", "aaGun", "gun", 6, "Défense antiaérienne", P("C", None, "Non relevé."),
   antiArmor=aa("kwk2cm", "light"), antiPersonnel=ap(1.5, 1.0, 0.4, 0.1, 0), mobility=TOWED(), reliability=REL(0.004), silhouette=SIL(0.3))
# ---------------------------------------------------------------- Soviétiques : véhicules et infanterie
for id_, name, short, cat, tc, crew, grp, road, off, extra in [
    ("ba64", "Automitrailleuse légère BA-64", "BA-64", "armoredCar", "lightArmor", 2, "Automitrailleuses", 80, 30, {"antiPersonnel": ap(0.8, 0.5, 0.2, 0, 0)}),
    ("ba10", "Automitrailleuse BA-10 (45 mm)", "BA-10", "armoredCar", "lightArmor", 4, "Automitrailleuses", 55, 25, {"antiArmor": aa("45mm", "light"), "antiPersonnel": ap(0.8, 0.6, 0.3, 0.1, 0)}),
    ("truck_su", "Camion (GAZ-AA, ZiS-5, Studebaker)", "Camion", "truck", "softVehicle", 1, "Véhicules", 70, 15, {}),
    ("moto_su", "Motocyclette", "Moto", "truck", "softVehicle", 2, "Véhicules", 70, 20, {}),
]:
    kw = dict(extra)
    if cat == "armoredCar": kw["armor"] = armor(15, 9, None, "C", "Blindage léger courant, non relevé.")
    eq(id_, name, short, "SU", cat, tc, crew, grp, P("C", None, "Véhicule : caractéristiques courantes, non relevées."),
       mobility=MOBC("wheeled", road, off, "Vitesses courantes, non relevées."), reliability=REL(0.012), silhouette=SIL(0.6 if cat != "truck" else 0.7), **kw)
eq("inf_squad_su", "Groupe de fusiliers (otdelenie, 9 hommes, 1 fusil-mitrailleur DP)", "Groupe", "SU", "infantrySquad", "infantry", 9, "Infanterie",
   P("C", None, "Groupe type 1943 : neuf hommes, un fusil-mitrailleur, part de pistolets-mitrailleurs."), antiPersonnel=ap(1.0, 0.55, 0.15, 0.05, 0),
   antiArmor={"penetration_mm": v([100, 0, 0, 0, 0], "C", None, "Grenades et bouteilles incendiaires : seulement au contact."), "hit": D([0.12, 0, 0, 0, 0]), "rof_perMin": D(1)},
   mobility=FOOT, reliability=REL(0.0), silhouette=SIL(0.3))
eq("hmg_su", "Groupe de mitrailleuse lourde (Maxim, DShK)", "Mitr. lourde", "SU", "mgTeam", "infantry", 6, "Infanterie", P("C", None, "Effectif de six hommes ; caractéristiques non relevées."),
   antiPersonnel=ap(1.5, 1.1, 0.6, 0.2, 0.05), mobility=FOOT, reliability=REL(0.0), silhouette=SIL(0.25))
eq("mortar82", "Mortier de 82 mm BM-37", "82 mm", "SU", "mortar", "infantry", 5, "Mortiers", P("B", W("82bm37")),
   indirect={"caliber_mm": 82, "maxRange_m": v(3040, "B", W("82bm37")), "hePower": D(0.35), "rof_perMin": v(15, "B", W("82bm37"), "Cadence maximale 25 à 30 coups/min ; cadence pratique retenue [design].")}, mobility=FOOT, reliability=REL(0.0), silhouette=SIL(0.2))
eq("mortar120", "Mortier de 120 mm PM-38", "120 mm", "SU", "mortar", "gun", 6, "Mortiers", P("C", None, "Page absente ; caractéristiques non relevées."),
   indirect={"caliber_mm": 120, "maxRange_m": v(5700, "C", None, "Non relevée."), "hePower": D(1.2), "rof_perMin": D(8)}, mobility=TOWED(), reliability=REL(0.002), silhouette=SIL(0.25))
eq("engineer_squad_su", "Groupe de sapeurs", "Sapeurs", "SU", "infantrySquad", "infantry", 9, "Infanterie", P("C", None, "Effectif type de neuf hommes."),
   antiPersonnel=ap(0.9, 0.5, 0.15, 0, 0), antiArmor={"penetration_mm": v([140, 0, 0, 0, 0], "C", None, "Charges et mines : seulement au contact."), "hit": D([0.18, 0, 0, 0, 0]), "rof_perMin": D(1)},
   mobility=FOOT, reliability=REL(0.0), silhouette=SIL(0.3))

cat = {"$schema": "../../schemas/equipment.schema.json",
       "rangeBands": {"edges_m": [0, 500, 1000, 1500, 2000, 3000], "prov": P("design", None, "Tranches de distance du combat direct.")},
       "types": T}
json.dump(cat, open(os.path.join(ROOT, "data/equipment/equipment.json"), "w"), ensure_ascii=False, indent=1)
src = {"$schema": "../schemas/sources.schema.json", "sources": sorted(SRC.values(), key=lambda s: s["id"])}
json.dump(src, open(os.path.join(ROOT, "data/sources.json"), "w"), ensure_ascii=False, indent=2)
print(len(T), "matériels,", len(SRC), "sources techniques")
