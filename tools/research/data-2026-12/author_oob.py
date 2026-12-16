"""
Rédaction de l'ordre de bataille complet jusqu'au bataillon (oob.de.json, oob.su.json), du déploiement des QG
(deployment.geojson) et des réglages de scénario liés (options, usure, état de départ, renfort optionnel).
Script de rédaction exécuté une fois ; les JSON produits deviennent la source éditable.
Provenance : B = structure et désignations connues (annexe D, Wikipédia, Dupuy) ; A = inventaires d'archives cités par
Dupuy ou l'annexe ; C = estimation (note) ; design = paramètre de jeu.
"""
import json, os
ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "..")
SCN = os.path.join(ROOT, "data/scenarios/prokhorovka-1943")
PD = "prompt-partie-d"; WO = "wiki-kursk-oob"; DK = "dupuy-kursk"
def P(conf, src=None, note=None):
    p = {"confidence": conf}
    if src: p["source"] = src if isinstance(src, list) else [src]
    if note: p["note"] = note
    return p
DEFS = {"DE": [], "SU": []}; INV = {"DE": [], "SU": []}; PLACE = []
LEVEL = {"army": 0, "corps": 1, "tankCorps": 2, "mechCorps": 2, "rifleCorps": 1, "division": 2, "regiment": 3, "brigade": 3, "battalion": 4, "abteilung": 4, "detachment": 4, "company": 4}
SIZE = {"army": "XXXX", "corps": "XXX", "tankCorps": "XXX", "mechCorps": "XXX", "rifleCorps": "XXX", "division": "XX", "regiment": "III", "brigade": "X", "battalion": "II", "abteilung": "II", "detachment": "II", "company": "I"}
def U(id, name, short, des, branch, parent, prov, toe=None, level=None, size=None, motor=True, cmd=None, hq_of=None):
    side = "DE" if id.startswith("de.") else "SU"
    d = {"id": id, "name": name, "shortName": short, "side": side, "designation": des, "sizeSymbol": size or SIZE[des],
         "level": LEVEL[des] if level is None else level, "branch": branch, "motorized": motor, "originalParentId": parent, "isHQ": hq_of is not None}
    if hq_of: d["hqOf"] = hq_of
    if cmd: d["commander"] = {"name": cmd[0], "rank": cmd[1], "prov": cmd[2]}
    if toe: d["toeRef"] = toe
    d["prov"] = prov
    DEFS[side].append(d)
    return id
def HQ(formation, short, toe, lonlat, note, posture="defend", branch="hq", motor=True):
    """Élément de QG manœuvrable (traité comme un bataillon) et sa position."""
    hid = U(formation + ".qg", f"QG — {short}", f"QG {short}", "detachment", branch, formation, P("C", None, "Élément de QG modélisé comme un bataillon (principe 1 de la conception) : état-major, escorte, transmissions et unités d'appui directes."),
            toe=toe, level=4, size="II", motor=motor, hq_of=formation)
    place(hid, lonlat, note, posture)
    return hid
def place(unit, lonlat, note, posture=None):
    PLACE.append((unit, lonlat, note, posture))
def inv(unit, asOf, eq, prov, rep=None):
    side = "DE" if unit.startswith("de.") else "SU"
    r = {"unit": unit, "asOf": asOf, "equipment": eq}
    if rep: r["inRepair"] = rep
    r["prov"] = prov
    INV[side].append(r)

POS = "Position de départ estimée d'après les cartes de la bataille et les récits cités par Dupuy ; à affiner."
EVE11 = "1943-07-11T soir"
# =====================================================================================================  ALLEMANDS
U("de.2sspzk", "IIe Corps blindé SS (II. SS-Panzerkorps)", "II. SS-PzK", "corps", "panzer", None, P("B", [PD, WO]), cmd=("Paul Hausser", "SS-Obergruppenführer", P("B", [PD, WO])))
HQ("de.2sspzk", "II. SS-PzK", "de-corps-hq", (36.560, 50.955), "PC du corps non documenté : placé en arrière du dispositif, sur l'axe de ravitaillement [C].", "reserve")
U("de.2sspzk.werfer", "Régiment de lance-roquettes du corps (désignation à vérifier)", "Werfer-Rgt", "regiment", "rocketArtillery", "de.2sspzk",
  P("C", None, "Artillerie de corps hors division (décision Q8) : aucun chiffre trouvé dans les sources consultées. Un régiment de Nebelwerfer à deux groupes, modélisé en C."))
for i in ("I", "II"):
    U(f"de.2sspzk.werfer.{i.lower()}", f"{i}er groupe du régiment de lance-roquettes" if i == "I" else "IIe groupe du régiment de lance-roquettes", f"{i}./Werfer", "abteilung", "rocketArtillery", "de.2sspzk.werfer",
      P("C", None, "Voir le régiment."), toe="de-werfer-abt")
place("de.2sspzk.werfer.i", (36.598, 50.967), POS, "reserve"); place("de.2sspzk.werfer.ii", (36.590, 50.975), POS, "reserve")

def ss_division(did, num, name, short, cmd, rgts, pz, extra_place, hq_pos, div_note):
    """Division de grenadiers blindés SS type 1943. rgts : [(n, nom, [3 positions], position QG, spw)] ; pz : description du régiment de chars."""
    U(did, name, short, "division", "panzergrenadier", "de.2sspzk", P("B", [PD, WO], div_note), cmd=cmd)
    HQ(did, short, "de-ss-div-hq", hq_pos[0], hq_pos[1])
    B = P("B", [PD], "Unité organique de la division (D §3).")
    for n, rname, bpos, rhq, spw in rgts:
        rid = f"{did}.pzgr{n}"
        U(rid, f"{n}e Régiment de grenadiers blindés SS{(' « ' + rname + ' »') if rname else ''}", f"SS-PzGR {n}", "regiment", "panzergrenadier", did, B)
        HQ(rid, f"SS-PzGR {n}", "de-ss-rgt-hq", rhq[0], rhq[1])
        for k, roman in enumerate(["I", "II", "III"]):
            armored = spw and roman == "III"
            bid = U(f"{rid}.{roman.lower()}", f"{roman}e bataillon du {n}e Régiment de grenadiers blindés SS" if roman != "I" else f"Ier bataillon du {n}e Régiment de grenadiers blindés SS",
                    f"{roman}./SS-PzGR {n}", "battalion", "panzergrenadier" if armored else "motorRifle", rid,
                    P("B" if not armored else "B", [PD], "Bataillon sur semi-chenillés (SPW) [B]." if armored else "Trois bataillons par régiment (Dupuy) [B]."),
                    toe="de-ss-pzgr-bn-spw" if armored else "de-ss-pzgr-bn-mot")
            place(bid, bpos[k][0], bpos[k][1])
    # Régiment de chars
    prid = f"{did}.pzr{num}"
    U(prid, f"{num}er Régiment de chars SS" if num == 1 else f"{num}e Régiment de chars SS", f"SS-Pz.Rgt {num}", "regiment", "panzer", did, P("B", [PD], pz["note"]))
    HQ(prid, f"SS-Pz.Rgt {num}", "de-ss-pz-rgt-hq", pz["hq"][0], pz["hq"][1], "reserve")
    for uid, uname, ushort, toe, ppos, pprov, des, branch in pz["units"]:
        U(f"{prid}.{uid}", uname, ushort, des, branch, prid, pprov, toe=toe, level=4, size="I" if des == "company" else "II")
        place(f"{prid}.{uid}", ppos[0], ppos[1], "reserve")
    # Groupes divisionnaires
    for uid, uname, ushort, branch, toe in [
        (f"aa{num}", f"{num}e Groupe de reconnaissance blindé SS" if num != 1 else "1er Groupe de reconnaissance blindé SS", f"SS-Pz.AA {num}", "recon", "de-ss-aufkl-abt"),
        (f"stug{num}", f"{num}e Groupe de canons d'assaut SS" if num != 1 else "1er Groupe de canons d'assaut SS", f"SS-StuG.Abt {num}", "assaultGun", "de-ss-stug-abt"),
        (f"pzjg{num}", f"{num}e Groupe de chasseurs de chars SS" if num != 1 else "1er Groupe de chasseurs de chars SS", f"SS-Pz.Jg.Abt {num}", "antitank", "de-ss-pzjg-abt"),
        (f"flak{num}", f"{num}e Groupe de DCA SS" if num != 1 else "1er Groupe de DCA SS", f"SS-Flak-Abt {num}", "antiair", "de-ss-flak-abt"),
        (f"pi{num}", f"{num}e Bataillon de pionniers blindés SS" if num != 1 else "1er Bataillon de pionniers blindés SS", f"SS-Pz.Pi.Btl {num}", "engineer", "de-ss-pi-bn")]:
        U(f"{did}.{uid}", uname, ushort, "abteilung" if "Btl" not in ushort else "battalion", branch, did, B, toe=toe)
        place(f"{did}.{uid}", extra_place[uid][0], extra_place[uid][1], extra_place[uid][2] if len(extra_place[uid]) > 2 else None)
    arid = f"{did}.ar{num}"
    U(arid, f"{num}er Régiment d'artillerie blindée SS" if num == 1 else f"{num}e Régiment d'artillerie blindée SS", f"SS-Pz.AR {num}", "regiment", "artillery", did, B)
    HQ(arid, f"SS-Pz.AR {num}", "de-ss-art-rgt-hq", extra_place["ar"][0], extra_place["ar"][1], "reserve")
    for roman, toe, lbl in [("I", "de-ss-art-abt-sp", "automoteur"), ("II", "de-ss-art-abt-lefh", "léger"), ("III", "de-ss-art-abt-sfh", "lourd"), ("IV", "de-ss-werfer-abt", "lance-roquettes")]:
        aid = U(f"{arid}.{roman.lower()}", f"Groupe {lbl} ({roman}.) du {num}{'er' if num == 1 else 'e'} Régiment d'artillerie SS", f"{roman}./SS-Pz.AR {num}", "abteilung",
                "spArtillery" if roman == "I" else ("rocketArtillery" if roman == "IV" else "artillery"), arid,
                P("C", [PD], "Répartition de l'artillerie en quatre groupes estimée d'après l'inventaire (automoteurs, 10,5 cm, 15 cm, lance-roquettes)."), toe=toe)
        place(aid, extra_place["ar_" + roman.lower()][0], extra_place["ar_" + roman.lower()][1], "reserve")

# ------------------------------------------------------------------ LSSAH
ss_division("de.lssah", 1, "1re Division de grenadiers blindés SS « Leibstandarte SS Adolf Hitler »", "LSSAH",
  ("Theodor Wisch", "SS-Brigadeführer", P("B", PD)),
  [(1, None, [((36.668, 51.003), "Au sud de la voie ferrée vers la ferme Stalinsk ; chasse l'infanterie soviétique de Storozhevoye vers 06:50 (D §3.2) [C]."),
              ((36.652, 50.996), "Lisière nord du bois de Storozhevoye [C]."), ((36.660, 50.988), "Vers Storozhevoye [C].")], ((36.650, 51.000), "Au sud de la voie ferrée (D §3.2) [C]."), False),
   (2, None, [((36.668, 51.015), "Un bataillon tient la cote 252.2 (Dupuy, « Who all was facing the XVIII Tank Corps ») [B pour la cote, C pour la position exacte]."),
              ((36.652, 51.020), "Autour du sovkhoz Oktiabrski [C]."), ((36.640, 51.006), "IIIe bataillon sur SPW, avec le Panzergruppe (D §3.2) [C].")], ((36.645, 51.010), "Entre Oktiabrski et la cote 241.6 [C]."), True)],
  {"hq": ((36.640, 51.004), "Derrière la cote 252.2 [C]."),
   "note": "Un seul bataillon de chars présent (II. Abteilung), le I. étant en Allemagne ; compagnie lourde de Tiger (D §3.2).",
   "units": [("ii", "IIe bataillon du 1er Régiment de chars SS (II./SS-Pz.Rgt 1)", "II./SS-Pz.Rgt 1", "de-ss-pz-abt", ((36.655, 51.008), "Face au 29e Corps blindé (Dupuy) [C]."),
              P("B", [PD, "dupuy-lssah-pzrgt-org"], "Organisation débattue : trois ou quatre compagnies moyennes, ou un bataillon de remplacement en plus (Dupuy). Modélisé avec quatre compagnies (D §3.2) [C]."), "battalion", "panzer"),
             ("13", "13e compagnie (lourde) du 1er Régiment de chars SS — Tiger", "13.(s)/SS-Pz.Rgt 1", "de-ss-tiger-kp", ((36.632, 51.001), "Les Tiger de la LSSAH sont sur la cote 241.6 (Dupuy) [B pour la cote, C pour la position]."),
              P("B", [PD, "dupuy-xviii-opponents"]), "company", "heavyTank")]},
  {"aa1": ((36.612, 51.010), "Flanc gauche de la division, entre la Psel et Oktiabrski ; percé par le 18e Corps blindé (Dupuy) [C]."),
   "stug1": ((36.664, 50.994), "En réserve au sud du sovkhoz Stalinsk (Wheatley, cité par Dupuy) [B pour le secteur, C pour la position].", "reserve"),
   "pzjg1": ((36.611, 50.986), "PC au sovkhoz Komsomolets d'après la carte de situation allemande (Dupuy) ; compagnies réparties auprès de l'infanterie [C]."),
   "flak1": ((36.604, 50.980), "Près de Komsomolets [C]."), "pi1": ((36.624, 50.995), "En arrière, près de la voie ferrée [C].", "reserve"),
   "ar": ((36.615, 50.960), "Le PC du régiment d'artillerie est à Teterevino, au sud, hors de la carte (Dupuy) : placé au bord sud du dispositif [C]."),
   "ar_i": ((36.612, 50.975), "Positions de batterie estimées au sud-ouest de Komsomolets [C]."), "ar_ii": ((36.598, 50.982), "Estimé [C]."),
   "ar_iii": ((36.595, 50.970), "Estimé [C]."), "ar_iv": ((36.605, 50.968), "Estimé [C].")},
  ((36.62979, 50.99971), "PC de la LSSAH sur la cote 241.6 (D §2, [A]) ; position de la cote estimée [C]."),
  "Au centre du dispositif, entre la Psel et la voie ferrée (D §3).")
inv("de.lssah", EVE11, {"pz1": 2, "pz2": 4, "pz3_short": 1, "pz3_long": 4, "pz3_obs": 8, "pz3_cmd": 7, "pz4_long": 47, "pz4_ammo": 1, "tiger1": 4, "stug3": 10,
    "marder3": 10, "marder2": 1, "hummel": 5, "wespe": 12, "grille": 12, "hmg_de": 136, "pak38": 35, "pak40": 16, "pak36": 10, "mortar81_de": 67, "leig18": 15,
    "lefh18": 15, "sfh18": 12, "k18_105": 4, "nbw41": 6, "nbw42": 6, "flak20": 26, "flak20_sp": 35, "flak37_sp": 10, "flak88": 10,
    "ac_light": 27, "ac_heavy": 5, "spw_light": 79, "spw_medium": 61},
    P("A", [PD, "dupuy-lssah-1107"], "Kursk Data Base (inventaire du soir du 11/07, hors armes légères). Regroupements : « 50mm AT » = Pak 38, « 75mm AT » = Pak 40, « 37mm AT » sur semi-chenillés = Pak 36 ; "
      "2 cm automoteurs simples (24) et quadruples (11) réunis ; automitrailleuses légères = Sd.Kfz. 221, 222, 223, 247, 261 ; lourdes = 231, 232 ; semi-chenillés légers et moyens additionnés par type. "
      "Les 8 porte-mortiers et 4 porte-canons d'infanterie sont comptés comme semi-chenillés seulement."),
    rep={"pz3_long": 8, "pz4_long": 31, "tiger1": 9})
# ------------------------------------------------------------------ Das Reich
ss_division("de.dasreich", 2, "2e Division de grenadiers blindés SS « Das Reich »", "Das Reich", None,
  [(3, "Deutschland", [((36.650, 50.982), "Prêt à suivre l'aile droite de l'attaque de la LSSAH (rapport du matin, Dupuy) [C]."),
                       ((36.660, 50.974), "Estimé [C]."), ((36.645, 50.968), "IIIe bataillon sur SPW, estimé [C].")], ((36.640, 50.978), "Au sud-ouest de Storozhevoye [C]."), True),
   (4, "Der Führer", [((36.650, 50.958), "Face à Vinogradovka [C]."), ((36.642, 50.946), "Estimé [C]."), ((36.632, 50.938), "Estimé [C].")], ((36.632, 50.955), "Estimé [C]."), False)],
  {"hq": ((36.612, 50.966), "En réserve [C]."),
   "note": "Un bataillon de chars allemands, une compagnie de Tiger et une unité de T-34 capturés (D §3.3).",
   "units": [("ii", "Bataillon de chars allemands du 2e Régiment de chars SS", "II./SS-Pz.Rgt 2", "de-ss-pz-abt", ((36.620, 50.970), "En réserve derrière le régiment « Deutschland » [C]."), P("B", PD), "battalion", "panzer"),
             ("8", "Compagnie lourde (Tiger) du 2e Régiment de chars SS", "8.(s)/SS-Pz.Rgt 2", "de-ss-tiger-kp", ((36.616, 50.962), "Estimé [C]."), P("B", PD, "Un seul Tiger opérationnel le 11 au soir (D §3.3)."), "company", "heavyTank"),
             ("t34", "Unité de T-34 capturés du 2e Régiment de chars SS", "T-34/SS-Pz.Rgt 2", "de-ss-t34-abt", ((36.608, 50.970), "Estimé [C]."), P("B", PD, "Autorisée dès mai 1943 (D §3.3)."), "battalion", "tank")]},
  {"aa2": ((36.625, 50.930), "Flanc sud, au contact de la 167e Division d'infanterie [C]."), "stug2": ((36.632, 50.972), "Estimé [C]."),
   "pzjg2": ((36.628, 50.958), "Estimé [C]."), "flak2": ((36.605, 50.958), "Estimé [C]."), "pi2": ((36.618, 50.950), "Estimé [C].", "reserve"),
   "ar": ((36.600, 50.950), "Estimé [C]."), "ar_i": ((36.610, 50.952), "Estimé [C]."), "ar_ii": ((36.598, 50.960), "Estimé [C]."), "ar_iii": ((36.592, 50.948), "Estimé [C]."), "ar_iv": ((36.603, 50.942), "Estimé [C].")},
  ((36.615, 50.957), "Au sud de la voie ferrée, derrière le front Storozhevoye–Vinogradovka (cartes de la bataille) [C]."),
  "À droite (au sud) de la LSSAH ; avance peu le 12 (D §3.3).")
inv("de.dasreich", EVE11, {"pz3_short": 1, "pz3_long": 34, "pz4_long": 17, "tiger1": 1, "t34_captured": 8},
    P("C", [PD, "dupuy-dasreich-0607"], "Total de 61 chars (rapports de la 4e Armée blindée, D §3.1) réparti au prorata de l'inventaire du 5/07 à 19:40 (Pz III kurz 1, Pz III lang 52, Pz IV lang 27, Pz VI 11, T-34 16), "
      "en gardant 8 T-34 et 1 Tiger opérationnel (décision I6)."))
inv("de.dasreich", EVE11, {"stug3": 27}, P("A", [PD, "dupuy-stug-prokhorovka"], "27 StuG III opérationnels le 11 au soir (Dupuy)."))
inv("de.dasreich", EVE11, {"pz3_cmd": 7}, P("C", [PD], "Chars de commandement : 95 (total Wikipédia) − 61 chars − 27 StuG = 7 (D §3.1, décision I6)."))
inv("de.dasreich", "1943-07-04", {"marder2": 2, "marder3": 8, "pz3_obs": 9},
    P("C", ["dupuy-dasreich-0607"], "Inventaire du 4/07 (Kursk Data Base) faute de chiffre au 11/07 : Marder II 2, Marder III 8 (canon de 76,2 mm), Pz III d'observation 9."))
# ------------------------------------------------------------------ Totenkopf
ss_division("de.totenkopf", 3, "3e Division de grenadiers blindés SS « Totenkopf »", "Totenkopf", ("Hermann Priess", "SS-Brigadeführer", P("B", PD)),
  [(5, "Thule", [((36.575, 51.046), "Au nord de la Psel, dans la tête de pont (Dupuy, d'après Wheatley) [C]."),
                 ((36.558, 51.052), "Casernes à l'ouest de Kliuchi, prises à 07:15 heure de Berlin (Dupuy) [C pour la position]."), ((36.588, 51.038), "Estimé [C].")], ((36.565, 51.040), "Tête de pont nord [C]."), True),
   (6, "Theodor Eicke", [((36.566, 51.020), "Au sud de la Psel, vers Bogoroditskoye et Vasilyevka (Dupuy, d'après Wheatley) [C]."),
                         ((36.556, 51.010), "Estimé [C]."), ((36.574, 51.004), "Estimé [C].")], ((36.560, 51.014), "Au sud de la Psel [C]."), False)],
  {"hq": ((36.570, 51.040), "Au nord de la Psel avec les deux bataillons de chars (Dupuy) [C]."),
   "note": "Deux bataillons (I. et II.), chacun de deux compagnies moyennes et une légère, et une compagnie de Tiger (D §3.4).",
   "units": [("i", "Ier bataillon du 3e Régiment de chars SS", "I./SS-Pz.Rgt 3", "de-ss-pz-abt", ((36.580, 51.044), "Au nord de la Psel (Dupuy) [C]."), P("B", PD), "battalion", "panzer"),
             ("ii", "IIe bataillon du 3e Régiment de chars SS", "II./SS-Pz.Rgt 3", "de-ss-pz-abt", ((36.588, 51.050), "Au nord de la Psel (Dupuy) [C]."), P("B", PD), "battalion", "panzer"),
             ("9", "Compagnie lourde (Tiger) du 3e Régiment de chars SS", "s.Kp/SS-Pz.Rgt 3", "de-ss-tiger-kp", ((36.5735, 51.0404), "Près de la cote 226.6, d'où ils tirent sur le 18e Corps blindé (Dupuy) [B pour le secteur]."), P("B", [PD, "dupuy-tank-losses-1213"]), "company", "heavyTank")]},
  {"aa3": ((36.535, 51.004), "Flanc ouest au sud de la Psel ; à 1,5 km au sud de Kliuchi le 10 (Dupuy) [C]."), "stug3": ((36.552, 51.040), "Probablement au nord de la Psel (Dupuy) [C]."),
   "pzjg3": ((36.550, 51.020), "Estimé [C]."), "flak3": ((36.542, 51.025), "Estimé, près des ponts [C]."), "pi3": ((36.545, 51.030), "Près des ponts flottants, posés à l'ouest de Bogoroditskoye le 11 (Dupuy) [C]."),
   "ar": ((36.528, 51.012), "Estimé [C]."), "ar_i": ((36.535, 51.020), "Estimé [C]."), "ar_ii": ((36.522, 51.018), "Estimé [C]."), "ar_iii": ((36.520, 51.006), "Estimé [C]."), "ar_iv": ((36.530, 51.000), "Estimé [C].")},
  ((36.548, 51.008), "Au sud de la Psel, derrière la tête de pont (cartes de la bataille) [C]."),
  "À gauche, tête de pont au nord de la Psel (D §3.4).")
inv("de.totenkopf", EVE11, {"pz3_long": 54, "pz3_obs": 5, "pz3_cmd": 7, "pz4_short": 4, "pz4_long": 26, "tiger1": 10, "tiger1_cmd": 1, "stug3": 21, "marder2": 11},
    P("A", [PD, "dupuy-totenkopf-losses"], "Kursk Data Base, soir du 11/07. Tiger : 9 ou 10 selon les rapports, 11 dans le rapport du 12 (option de scénario)."))
# ------------------------------------------------------------------ 167e Division d'infanterie
U("de.167id", "167e Division d'infanterie (éléments)", "167. ID", "division", "infantry", "de.2sspzk",
  P("C", [PD, WO], "Éléments à droite de Das Reich, dont elle reprend une partie du secteur le 12/07 (D §3). Rattachée au XLVIIIe Corps blindé au 5/07 (Wikipédia) : rattachement au IIe Corps blindé SS gardé en C (décision du 16/12)."),
  motor=False)
HQ("de.167id", "167. ID", "de-inf-div-hq", (36.600, 50.918), "À droite (au sud) de Das Reich (D §3) [C].", motor=False)
for n, rpos, bpos in [(315, (36.640, 50.925), [(36.650, 50.930), (36.645, 50.918)]), (331, (36.625, 50.912), [(36.640, 50.908), (36.628, 50.904)]), (339, (36.605, 50.925), [(36.612, 50.932), (36.598, 50.932)])]:
    rid = U(f"de.167id.gr{n}", f"{n}e Régiment de grenadiers", f"GR {n}", "regiment", "infantry", "de.167id", P("C", None, "Numéro du régiment de mémoire, à vérifier ; deux bataillons présents modélisés."), motor=False)
    HQ(rid, f"GR {n}", "de-inf-rgt-hq", rpos, POS, motor=False)
    for k, roman in enumerate(["I", "II"]):
        bid = U(f"{rid}.{roman.lower()}", f"{roman}e bataillon du {n}e Régiment de grenadiers" if roman != "I" else f"Ier bataillon du {n}e Régiment de grenadiers", f"{roman}./GR {n}", "battalion", "infantry", rid,
                P("C", None, "Voir le régiment."), toe="de-inf-bn", motor=False)
        place(bid, bpos[k], POS)
for uid, nm, sh, br, toe, pos in [("ar238i", "Groupe léger du régiment d'artillerie divisionnaire", "I./AR 238", "artillery", "de-inf-art-abt-lefh", (36.590, 50.915)),
                                   ("ar238iv", "Groupe lourd du régiment d'artillerie divisionnaire", "IV./AR 238", "artillery", "de-inf-art-abt-sfh", (36.585, 50.908)),
                                   ("pzjg238", "Groupe antichar divisionnaire", "Pz.Jg.Abt 238", "antitank", "de-inf-pzjg-abt", (36.615, 50.918)),
                                   ("pi238", "Bataillon de pionniers divisionnaire", "Pi.Btl 238", "engineer", "de-inf-pi-bn", (36.608, 50.912)),
                                   ("fus167", "Bataillon de fusiliers divisionnaire", "Füs.Btl 167", "recon", "de-inf-fus-bn", (36.660, 50.920))]:
    U(f"de.167id.{uid}", nm, sh, "abteilung" if "Abt" in sh or "AR" in sh else "battalion", br, "de.167id", P("C", None, "Numérotation des unités divisionnaires de mémoire, à vérifier."), toe=toe, motor=False)
    place(f"de.167id.{uid}", pos, POS, "reserve" if "AR" in sh else None)

# =====================================================================================================  SOVIÉTIQUES
ZA = "zamulin-2011"
U("su.5gta", "5e Armée blindée de la Garde", "5 gv. TA", "army", "tank", None, P("B", [PD, WO]), cmd=("Pavel Rotmistrov", "lieutenant-général", P("B", PD)))
HQ("su.5gta", "5 gv. TA", "su-army-hq", (36.748, 51.046), "PC de l'armée à Skorovka (hors carte) ; pion placé au poste d'observation près de Prokhorovka [C].", "reserve")

def tank_brigade(bid, num, name, parent, hq_pos, bns, prov, guard=False):
    """Brigade blindée 1943 : QG et éléments de brigade, bataillons de chars, bataillon de fusiliers motorisés."""
    short = f"{num} gv. tbr" if guard else f"{num} tbr"
    U(bid, name, short, "brigade", "tank", parent, prov)
    HQ(bid, short, "su-tbr-hq", hq_pos[0], hq_pos[1], "reserve")
    for k, (bt, pos, note) in enumerate(bns):
        if bt == "mspb":
            U(f"{bid}.mspb", f"Bataillon de fusiliers motorisés de la {num}e Brigade blindée{' de la Garde' if guard else ''}", f"MSPB/{short}", "battalion", "motorRifle", bid, P("C", None, "Organigramme 1943 : un bataillon de fusiliers motorisés par brigade."), toe="su-mspb")
            place(f"{bid}.mspb", pos, note, "reserve")
        else:
            n = k + 1
            U(f"{bid}.tb{n}", f"{n}er bataillon de chars de la {num}e Brigade blindée{' de la Garde' if guard else ''}" if n == 1 else f"{n}e bataillon de chars de la {num}e Brigade blindée{' de la Garde' if guard else ''}",
              f"{n}/{short}", "battalion", "tank", bid, P("C", None, "Bataillon de T-34 ou de T-70 : les T-70 sont groupés dans un bataillon (témoignage sur la 31e Brigade, D §4.1)."),
              toe="su-tank-bn-t34" if bt == "t34" else "su-tank-bn-t70")
            place(f"{bid}.tb{n}", pos, note, "reserve")

def mot_brigade(bid, num, name, parent, hq_pos, bpos, prov, guard=False, extra=True):
    short = f"{num} gv. msbr" if guard else f"{num} msbr"
    U(bid, name, short, "brigade", "motorRifle", parent, prov)
    HQ(bid, short, "su-msbr-hq", hq_pos[0], hq_pos[1], "reserve")
    for k in range(3):
        n = k + 1
        U(f"{bid}.msb{n}", f"{n}er bataillon de fusiliers motorisés de la {num}e Brigade" if n == 1 else f"{n}e bataillon de fusiliers motorisés de la {num}e Brigade",
          f"{n}/{short}", "battalion", "motorRifle", bid, P("C", None, "Organigramme 1943 : trois bataillons de fusiliers motorisés."), toe="su-motrifle-bn")
        place(f"{bid}.msb{n}", bpos[k], POS, "reserve")
    if extra:
        for uid, nm, br, toe, dx in [("art", "Groupe d'artillerie", "artillery", "su-msbr-art-bn", (0.006, -0.004)), ("at", "Bataillon antichar", "antitank", "su-msbr-at-bn", (-0.006, -0.002)),
                                     ("mor", "Bataillon de mortiers", "artillery", "su-msbr-mortar-bn", (0.0, -0.006))]:
            U(f"{bid}.{uid}", f"{nm} de la {num}e Brigade de fusiliers motorisés", f"{uid.upper()}/{short}", "battalion", br, bid, P("C", None, "Éléments organiques de brigade (organigramme 1943)."), toe=toe)
            place(f"{bid}.{uid}", (hq_pos[0][0] + dx[0], hq_pos[0][1] + dx[1]), POS, "reserve")

def corps_unit(uid, name, short, des, branch, parent, toe, pos, note, prov, posture="reserve", size=None):
    U(uid, name, short, des, branch, parent, prov, toe=toe, level=4, size=size or ("III" if des == "regiment" else "II"))
    place(uid, pos, note, posture)

# ------------------------------------------------------------------ 18e Corps blindé
U("su.18tk", "18e Corps blindé", "18 tk", "tankCorps", "tank", "su.5gta", P("B", [PD, WO]), cmd=("B. S. Bakharov", "major-général", P("B", PD)))
HQ("su.18tk", "18 tk", "su-tk-hq", ((36.643, 51.052)), "QG sur la lisière nord de Petrovka (rapport de combat n° 37, cité par Dupuy) [A pour le lieu].", "reserve")
B18 = P("B", [PD, "dupuy-181-170-positions"], "Plan d'attaque en trois échelons (récit du 18e Corps, cité par Dupuy).")
tank_brigade("su.18tk.181", 181, "181e Brigade blindée", "su.18tk", ((36.628, 51.036), "Premier échelon, à droite, le long de la Psel vers Vasilyevka et Andreyevka (D §4.1) [C pour la position]."),
             [("t34", (36.622, 51.032), "Premier échelon [C]."), ("t70", (36.632, 51.040), "Les T-70 attaquent derrière les T-34 [C]."), ("mspb", (36.636, 51.034), "Estimé [C].")], B18)
tank_brigade("su.18tk.170", 170, "170e Brigade blindée", "su.18tk", ((36.660, 51.036), "Premier échelon, à gauche, vers Oktiabrski (D §4.1) [C pour la position]."),
             [("t34", (36.655, 51.031), "Premier échelon [C]."), ("t70", (36.664, 51.040), "Estimé [C]."), ("mspb", (36.668, 51.034), "Estimé [C].")], B18)
tank_brigade("su.18tk.110", 110, "110e Brigade blindée", "su.18tk", ((36.668, 51.048), "Troisième échelon avec le détachement de reconnaissance et le QG du corps (D §4.1) [C pour la position]."),
             [("t34", (36.662, 51.052), "Estimé [C]."), ("t70", (36.674, 51.052), "Estimé [C]."), ("mspb", (36.672, 51.045), "Estimé [C].")], B18)
mot_brigade("su.18tk.32msbr", 32, "32e Brigade de fusiliers motorisés", "su.18tk", ((36.645, 51.038), "Deuxième échelon derrière le premier (plan du corps cité par Dupuy) [C pour la position]."),
            [(36.640, 51.034), (36.648, 51.032), (36.652, 51.040)], B18)
corps_unit("su.18tk.36gvttp", "36e Régiment de chars lourds de la Garde (Churchill)", "36 gv. ttp", "regiment", "heavyTank", "su.18tk", "su-tank-rgt-heavy", (36.664, 51.044),
           "Deuxième échelon, derrière la 170e Brigade, en couverture du flanc droit (D §4.1) [C pour la position].", B18)
corps_unit("su.18tk.292minp", "292e Régiment de mortiers", "292 minp", "regiment", "artillery", "su.18tk", "su-mortar-rgt", (36.654, 51.048), POS, B18)
corps_unit("su.18tk.100iptap", "100e Régiment d'artillerie antichar (76 mm)", "100 iptap", "regiment", "antitank", "su.18tk", "su-iptap", (36.650, 51.045), POS,
           P("B", ["dupuy-181-170-positions"], "« Groupe de chars : 100e Régiment antichar et 36e Régiment de chars de la Garde » (plan cité par Dupuy)."))
corps_unit("su.18tk.iptap57", "Régiment d'artillerie antichar de 57 mm (numéro inconnu)", "iptap 57", "regiment", "antitank", "su.18tk", "su-iptap-57", (36.657, 51.043), POS,
           P("C", ["dupuy-181-170-positions"], "« Un régiment antichar de 57 mm » au deuxième échelon (plan cité par Dupuy) : numéro et dotation inconnus."))
corps_unit("su.18tk.1694zenap", "1694e Régiment d'artillerie antiaérienne", "1694 zenap", "regiment", "antiair", "su.18tk", "su-aa-rgt", (36.6675, 51.068),
           "Positions de tir principales à Beregovoye (rapport de combat n° 38, cité par Dupuy) [B].", P("B", ["dupuy-181-170-positions"]))
corps_unit("su.18tk.recon", "Détachement de reconnaissance du 18e Corps blindé", "razv/18 tk", "detachment", "recon", "su.18tk", "su-recon-det", (36.676, 51.047), "Troisième échelon (D §4.1) [C].", B18)
corps_unit("su.18tk.sapper", "Bataillon de sapeurs du 18e Corps blindé", "sap/18 tk", "battalion", "engineer", "su.18tk", "su-sapper-bn", (36.648, 51.054), POS, P("C", None, "Élément organique de corps blindé (organigramme 1943)."))
corps_unit("su.5gta.80gvminp", "80e Régiment de mortiers de la Garde (lance-roquettes BM-13)", "80 gv. minp", "regiment", "rocketArtillery", "su.5gta", "su-gv-minp", (36.672, 51.055),
           "Appuie le 18e Corps blindé le 12 (rapports de la 5e Armée blindée de la Garde, cités par Dupuy) [B].", P("B", ["dupuy-181-170-positions"], "Unité d'armée attachée au 18e Corps blindé le 12."))
inv("su.18tk.110", "1943-07-11T17:00 MSK", {"t34": 22, "t70": 21}, P("A", [PD, ZA], "Tableau de Zamulin (D §4.1), à recouper avec ArmchairGeneral quand l'hôte sera ouvert."), rep={"t34": 2})
inv("su.18tk.170", "1943-07-11T17:00 MSK", {"t34": 22, "t70": 17}, P("A", [PD, ZA], "Idem."))
inv("su.18tk.181", "1943-07-11T17:00 MSK", {"t34": 24, "t70": 20}, P("A", [PD, ZA], "Idem."))
inv("su.18tk.36gvttp", "1943-07-11T17:00 MSK", {"churchill": 18}, P("A", [PD, ZA], "Idem ; 2 Churchill « en route » (option de renfort)."))
inv("su.18tk.qg", "1943-07-11T17:00 MSK", {}, P("C", [PD, ZA], "Trois T-34 en réparation non attribués aux brigades : rattachés au QG du corps (décision I2)."), rep={"t34": 3})
U("su.18tk.renforts", "Blindés « en route » du 18e Corps blindé (renfort optionnel)", "renf./18 tk", "detachment", "tank", "su.18tk",
  P("A", [PD, ZA], "26 T-34, 5 T-70 et 2 Churchill « en route » le 11 à 17:00 (Zamulin, D §4.1) ; heure d'arrivée inconnue : option désactivée par défaut, arrivée vers 12:00 [C] (décision Q7)."),
  toe="su-tank-bn-t34", level=4, size="II")
inv("su.18tk.renforts", "1943-07-11T17:00 MSK", {"t34": 26, "t70": 5, "churchill": 2}, P("A", [PD, ZA], "« En route » le 11/07 à 17:00."))

# ------------------------------------------------------------------ 29e Corps blindé
U("su.29tk", "29e Corps blindé", "29 tk", "tankCorps", "tank", "su.5gta", P("B", [PD, WO]), cmd=("I. F. Kirichenko", "major-général", P("B", PD)))
HQ("su.29tk", "29 tk", "su-tk-hq", (36.716, 51.026), "Au sud-ouest de Prokhorovka [C].", "reserve")
D29 = "dupuy-29tc-losses"
B29 = P("B", [PD, D29], "Rapports de combat du 29e Corps blindé (cités par Dupuy) : 32e Brigade au premier échelon, 31e au second, 25e au sud de la voie ferrée. L'annexe D les donne attaquant en ligne : les deux lectures restent ouvertes (plan d'IA, jalon 7).")
tank_brigade("su.29tk.32", 32, "32e Brigade blindée", "su.29tk", ((36.690, 51.026), "Premier échelon, au nord de la voie ferrée (Dupuy) [C pour la position]."),
             [("t34", (36.684, 51.024), "Estimé [C]."), ("t34", (36.690, 51.030), "Deux bataillons de T-34 (60 T-34, pas de T-70) [C]."), ("mspb", (36.696, 51.028), "Estimé [C].")], B29)
tank_brigade("su.29tk.31", 31, "31e Brigade blindée", "su.29tk", ((36.704, 51.032), "Second échelon (Dupuy) [C pour la position]."),
             [("t34", (36.700, 51.034), "Estimé [C]."), ("t70", (36.708, 51.036), "Bataillon de T-70 : 39 au lieu de 31 le matin selon un témoignage (D §4.1) [B]."), ("mspb", (36.710, 51.030), "Estimé [C].")], B29)
tank_brigade("su.29tk.25", 25, "25e Brigade blindée", "su.29tk", ((36.702, 51.012), "Au sud de la voie ferrée, avec la 169e Brigade du 2e Corps blindé (D §4.1) [C pour la position]."),
             [("t34", (36.696, 51.010), "Estimé [C]."), ("t70", (36.704, 51.006), "Estimé [C]."), ("mspb", (36.708, 51.014), "Estimé [C].")], B29)
mot_brigade("su.29tk.53msbr", 53, "53e Brigade de fusiliers motorisés", "su.29tk", ((36.696, 51.020), "Appuie les brigades du premier échelon (Dupuy) [C pour la position]."),
            [(36.690, 51.018), (36.698, 51.016), (36.700, 51.024)], B29)
corps_unit("su.29tk.1446sap", "1446e Régiment d'artillerie automotrice", "1446 sap", "regiment", "spArtillery", "su.29tk", "su-sap-mixed", (36.700, 51.022),
           "Trois batteries attaquent avec la 32e Brigade (D §4.1) [C pour la position].", B29)
corps_unit("su.29tk.271minp", "271e Régiment de mortiers", "271 minp", "regiment", "artillery", "su.29tk", "su-mortar-rgt", (36.712, 51.030), "Subordonné à la 53e Brigade le 12 (Dupuy) [C pour la position].", B29)
corps_unit("su.29tk.108iptap", "108e Régiment d'artillerie antichar", "108 iptap", "regiment", "antitank", "su.29tk", "su-iptap", (36.722, 51.030), "Réserve du commandant de corps, sans pertes le 12 (Dupuy) [B].", B29)
corps_unit("su.29tk.75moto", "75e Bataillon de motocyclistes", "75 omtsb", "battalion", "motorcycle", "su.29tk", "su-moto-bn", (36.720, 51.022), POS, B29)
corps_unit("su.29tk.38ob", "38e Bataillon blindé", "38 obb", "battalion", "recon", "su.29tk", "su-armored-bn", (36.718, 51.018), POS, B29)
corps_unit("su.29tk.363sig", "363e Bataillon de transmissions", "363 obs", "battalion", "signals", "su.29tk", "su-signals-bn", (36.714, 51.032), POS, B29)
corps_unit("su.29tk.193sap", "193e Bataillon de sapeurs", "193 osb", "battalion", "engineer", "su.29tk", "su-sapper-bn", (36.724, 51.024), POS, B29)
A29 = lambda note: P("A", [PD, D29], note)
inv("su.29tk.25", "1943-07-11T16:00 MSK", {"t34": 31, "t70": 36, "kv1": 1, "su122": 1, "su76": 1}, A29("Rapport de combat n° 73 (16:00, 11/07). KV, SU-122 et SU-76 listés à la 25e Brigade (attribution exacte incertaine, décision I4)."), rep={"t34": 1, "t70": 3})
inv("su.29tk.31", "1943-07-11T16:00 MSK", {"t34": 29, "t70": 38}, A29("Rapport de combat n° 73. Témoignage : 39 T-70 le matin (D §4.1)."), rep={"t34": 3, "t70": 1})
inv("su.29tk.32", "1943-07-11T16:00 MSK", {"t34": 60}, A29("Rapport de combat n° 73."), rep={"t34": 4})
inv("su.29tk.1446sap", "1943-07-11T16:00 MSK", {"su122": 11, "su76": 8}, A29("Rapport de combat n° 73."))
inv("su.29tk.38ob", "1943-07-11T08:00 MSK", {"t70": 7, "ba10": 12, "ba64": 10, "truck_su": 12}, A29("Rapport opérationnel n° 90 (08:00, 11/07)."))
inv("su.29tk.363sig", "1943-07-11T08:00 MSK", {"t34": 3, "ba64": 10, "truck_su": 74}, A29("Rapport opérationnel n° 90."))
inv("su.29tk.53msbr", "1943-07-11T08:00 MSK", {"truck_su": 293, "ba64": 17, "zis3": 12, "at45": 12, "mortar82": 30, "mortar120": 6}, A29("Rapport opérationnel n° 90 ; « 76mm guns » assimilés au ZiS-3."))
inv("su.29tk.271minp", "1943-07-11T08:00 MSK", {"mortar120": 36, "truck_su": 69}, A29("Rapport opérationnel n° 90."))
inv("su.29tk.108iptap", "1943-07-11T08:00 MSK", {"zis3": 12, "at45": 8, "truck_su": 37}, A29("Rapport opérationnel n° 90."))
inv("su.29tk.75moto", "1943-07-11T08:00 MSK", {"ba64": 10, "moto_su": 72, "mortar82": 4, "truck_su": 13}, A29("Rapport opérationnel n° 90."))
inv("su.29tk.193sap", "1943-07-11T08:00 MSK", {"truck_su": 31}, A29("Rapport opérationnel n° 90."))
for b, eqx in [("25", {"at45": 4, "aa37_su": 3, "mortar82": 6, "truck_su": 103}), ("31", {"at45": 4, "aa37_su": 2, "mortar82": 6, "truck_su": 103}), ("32", {"at45": 4, "aa25_su": 2, "mortar82": 6, "truck_su": 102})]:
    inv(f"su.29tk.{b}", "1943-07-11T08:00 MSK", eqx, A29("Rapport opérationnel n° 90 (canons, mortiers et véhicules de brigade)."))

# ------------------------------------------------------------------ 2e Corps blindé
U("su.2tk", "2e Corps blindé", "2 tk", "tankCorps", "tank", "su.5gta", P("B", [PD, WO], "Rattaché à la 5e Armée blindée de la Garde le 11/07 ; très usé, surtout en appui (D §4.1)."), cmd=("A. F. Popov", "major-général", P("B", PD)))
HQ("su.2tk", "2 tk", "su-tk-hq", (36.705, 50.996), "Vers Storozhevoye et Iamki [C].", "reserve")
B2 = P("B", [PD])
tank_brigade("su.2tk.169", 169, "169e Brigade blindée", "su.2tk", ((36.684, 51.000), "Défend vers Storozhevoye (D §4.1) [C pour la position]."),
             [("t34", (36.680, 50.998), "Estimé [C]."), ("t70", (36.688, 50.994), "Estimé [C]."), ("mspb", (36.678, 51.004), "Estimé [C].")], B2)
tank_brigade("su.2tk.99", 99, "99e Brigade blindée", "su.2tk", ((36.585, 51.058), "Engagée contre Totenkopf au nord de la Psel le 12 (Dupuy) [C pour la position]."),
             [("t34", (36.580, 51.055), "Estimé [C]."), ("t70", (36.590, 51.062), "Estimé [C]."), ("mspb", (36.592, 51.054), "Estimé [C].")], P("B", [PD, "dupuy-totenkopf-losses"]))
tank_brigade("su.2tk.26", 26, "26e Brigade blindée", "su.2tk", ((36.706, 50.988), "Estimé [C]."),
             [("t34", (36.702, 50.986), "Estimé [C]."), ("t70", (36.710, 50.984), "Estimé [C]."), ("mspb", (36.712, 50.990), "Estimé [C].")], B2)
mot_brigade("su.2tk.58msbr", 58, "58e Brigade de fusiliers motorisés", "su.2tk", ((36.694, 50.994), "Estimé [C]."), [(36.690, 50.990), (36.696, 50.986), (36.698, 50.998)], B2, extra=False)
inv("su.2tk.169", "1943-07-12", {"t34": 14, "t70": 4}, P("A", [PD], "18 chars dont 14 T-34 (D §4.1) ; les 4 autres comptés comme T-70 [C]."))
inv("su.2tk.99", "1943-07-12", {"t34": 6, "t70": 15}, P("C", [PD], "Total du corps : 59 opérationnels le 12 (rapport d'armée, D §4.1, option « 59 » par défaut), répartis au prorata du 11/07 (35 T-34, 46 T-70) après la 169e Brigade."))
inv("su.2tk.26", "1943-07-12", {"t34": 5, "t70": 15}, P("C", [PD], "Idem."))

# ------------------------------------------------------------------ 2e Corps blindé de la Garde
U("su.2gvtk", "2e Corps blindé de la Garde « Tatsinskaïa »", "2 gv. tk", "tankCorps", "tank", "su.5gta", P("B", [PD, WO], "Rattaché à la 5e Armée blindée de la Garde le 11/07 ; sa 26e Brigade blindée de la Garde est absente (décision Q7)."),
  cmd=("A. S. Burdeiny", "colonel", P("B", PD)))
HQ("su.2gvtk", "2 gv. tk", "su-tk-hq", (36.705, 50.940), "Secteur Belenikhino–Vinogradovka, flanc de Das Reich (D §4.1) [C].", "reserve")
tank_brigade("su.2gvtk.4", 4, "4e Brigade blindée de la Garde", "su.2gvtk", ((36.690, 50.950), "Estimé [C]."),
             [("t34", (36.684, 50.952), "Estimé [C]."), ("t70", (36.692, 50.956), "Estimé [C]."), ("mspb", (36.696, 50.948), "Estimé [C].")], P("B", PD), guard=True)
tank_brigade("su.2gvtk.25", 25, "25e Brigade blindée de la Garde", "su.2gvtk", ((36.694, 50.934), "Estimé [C]."),
             [("t34", (36.688, 50.932), "Estimé [C]."), ("t70", (36.698, 50.928), "Estimé [C]."), ("mspb", (36.700, 50.936), "Estimé [C].")], P("B", PD), guard=True)
mot_brigade("su.2gvtk.4msbr", 4, "4e Brigade de fusiliers motorisés de la Garde", "su.2gvtk", ((36.684, 50.944), "Estimé [C]."), [(36.678, 50.946), (36.680, 50.938), (36.688, 50.940)], P("B", PD), guard=True, extra=False)
CG = "139 chars (84 T-34, 52 T-70, 3 Churchill) pour tout le corps (D §4.1) ; la 26e Brigade (environ 40 chars, absente) est estimée à 24 T-34 et 16 T-70 ; le reste est réparti à parts égales, Churchill à la 4e Brigade."
inv("su.2gvtk.4", "1943-07-12", {"t34": 30, "t70": 18, "churchill": 3}, P("C", [PD], CG))
inv("su.2gvtk.25", "1943-07-12", {"t34": 30, "t70": 18}, P("C", [PD], CG))

# ------------------------------------------------------------------ 5e Corps mécanisé de la Garde (réserve)
U("su.5gvmk", "5e Corps mécanisé de la Garde", "5 gv. mk", "mechCorps", "mechanized", "su.5gta",
  P("B", [PD, WO], "En réserve le 12 : engagé par l'IA seulement sur déclencheur (décision Q7). Les 11e et 12e Brigades mécanisées de la Garde sont envoyées au sud avec le détachement Trufanov (D §4.1, Wikipédia) : absentes."),
  cmd=("B. M. Skvortsov", "major-général", P("B", PD)))
HQ("su.5gvmk", "5 gv. mk", "su-tk-hq", (36.730, 51.078), "En réserve au nord-est (D §4.1) [C].", "reserve")
U("su.5gvmk.10", "10e Brigade mécanisée de la Garde", "10 gv. mbr", "brigade", "mechanized", "su.5gvmk", P("B", [PD, "wiki-prokhorovka"], "Attaque Totenkopf le 13 avec la 24e Brigade blindée de la Garde (Wikipédia)."))
HQ("su.5gvmk.10", "10 gv. mbr", "su-msbr-hq", (36.720, 51.072), POS, "reserve")
for k, pos in enumerate([(36.714, 51.068), (36.722, 51.064), (36.726, 51.070)]):
    U(f"su.5gvmk.10.msb{k+1}", f"{k+1}{'er' if k == 0 else 'e'} bataillon de fusiliers motorisés de la 10e Brigade mécanisée de la Garde", f"{k+1}/10 gv. mbr", "battalion", "motorRifle", "su.5gvmk.10", P("C", None, "Organigramme 1943."), toe="su-motrifle-bn")
    place(f"su.5gvmk.10.msb{k+1}", pos, POS, "reserve")
corps_unit("su.5gvmk.10.tp", "Régiment de chars de la 10e Brigade mécanisée de la Garde", "tp/10 gv. mbr", "regiment", "tank", "su.5gvmk.10", "su-tank-rgt-mech", (36.716, 51.076), POS, P("C", None, "Organigramme 1943 : un régiment de chars par brigade mécanisée."))
corps_unit("su.5gvmk.10.art", "Groupe d'artillerie de la 10e Brigade mécanisée de la Garde", "art/10 gv. mbr", "battalion", "artillery", "su.5gvmk.10", "su-msbr-art-bn", (36.728, 51.074), POS, P("C", None, "Organigramme 1943."))
tank_brigade("su.5gvmk.24", 24, "24e Brigade blindée de la Garde", "su.5gvmk", ((36.740, 51.085), POS),
             [("t34", (36.736, 51.088), "Estimé [C]."), ("t70", (36.744, 51.090), "Estimé [C]."), ("mspb", (36.746, 51.082), "Estimé [C].")], P("B", [PD, "wiki-prokhorovka"]), guard=True)
corps_unit("su.5gvmk.1447sap", "1447e Régiment d'artillerie automotrice", "1447 sap", "regiment", "spArtillery", "su.5gvmk", "su-sap-mixed", (36.734, 51.082), POS, P("B", PD))
CM = "120 T-34 et 56 T-70 opérationnels pour tout le corps le 11 à 17:00 (D §4.1, [A]) : part des unités présentes estimée au prorata des organigrammes (absentes : 11e et 12e Brigades mécanisées, environ 53 T-34 et 24 T-70)."
inv("su.5gvmk.24", "1943-07-11T17:00 MSK", {"t34": 40, "t70": 20}, P("C", [PD, ZA], CM))
inv("su.5gvmk.10", "1943-07-11T17:00 MSK", {"t34": 27, "t70": 12}, P("C", [PD, ZA], CM))
inv("su.5gvmk.1447sap", "1943-07-11T17:00 MSK", {"su122": 8, "su76": 6}, P("C", [PD], "Dotation du régiment non trouvée : estimée."))

# ------------------------------------------------------------------ Unités d'armée de la 5e Armée blindée de la Garde
corps_unit("su.5gta.1529sap", "1529e Régiment d'artillerie automotrice lourde (SU-152)", "1529 tsap", "regiment", "spArtillery", "su.5gta", "su-sap-heavy", (36.735, 51.035),
           "« Le 1529e Régiment d'artillerie automotrice est à Prokhorovka » (rapport du 29e Corps du 13/07, cité par Dupuy) [B].", P("B", ["dupuy-29tc-losses"], "Présence attestée ; dotation estimée (C)."))
corps_unit("su.5gta.76gvminp", "76e Régiment de mortiers de la Garde (lance-roquettes BM-13)", "76 gv. minp", "regiment", "rocketArtillery", "su.5gta", "su-gv-minp", (36.745, 51.052), POS,
           P("C", None, "Artillerie d'armée (décision Q8) : régiment de lance-roquettes de la 5e Armée blindée de la Garde, numéro et dotation à vérifier."))

# ------------------------------------------------------------------ Divisions de fusiliers
def rifle_division(did, name, short, parent, hq, rgts, art, note, prov, nreg=3, branch="rifle", rgt_names=None):
    U(did, name, short, "division", branch, parent, prov, motor=False)
    HQ(did, short, "su-div-hq", hq[0], hq[1], motor=False)
    for k, (n, rpos, bpos) in enumerate(rgts[:nreg]):
        rname = (rgt_names or "{n}e Régiment de fusiliers de la Garde").format(n=n)
        rshort = f"{n} gv. sp" if branch == "rifle" and "gv" in short else (f"{n} gv. vdp" if branch == "airborne" else f"{n} sp")
        rid = U(f"{did}.r{n}", rname, rshort, "regiment", branch, did, P("C", None, "Numéro de régiment de mémoire, à vérifier."), motor=False)
        HQ(rid, rshort, "su-rifle-rgt-hq", rpos, POS, motor=False)
        for b in range(3):
            U(f"{rid}.b{b+1}", f"{b+1}{'er' if b == 0 else 'e'} bataillon du {rname[0].lower() + rname[1:]}", f"{b+1}/{n}", "battalion", branch, rid, P("C", None, "Organigramme 1943 : trois bataillons de fusiliers par régiment."), toe="su-rifle-bn", motor=False)
            place(f"{rid}.b{b+1}", bpos[b], POS)
    for uid, nm, br, toe, pos in [("art1", "1er groupe d'artillerie divisionnaire (76 mm)", "artillery", "su-art-bn-76", art[0]), ("art2", "2e groupe d'artillerie divisionnaire (76 mm)", "artillery", "su-art-bn-76", art[1]),
                                  ("art3", "3e groupe d'artillerie divisionnaire (122 mm)", "artillery", "su-art-bn-122", art[2]), ("at", "Bataillon antichar divisionnaire", "antitank", "su-at-bn-div", art[3]),
                                  ("sap", "Bataillon de sapeurs divisionnaire", "engineer", "su-sapper-bn-div", art[4])]:
        U(f"{did}.{uid}", f"{nm} — {short}", f"{uid}/{short}", "battalion", br, did, P("C", None, "Organigramme de division de fusiliers 1943."), toe=toe, motor=False)
        place(f"{did}.{uid}", pos, POS, "reserve")

U("su.5gva", "5e Armée de la Garde", "5 gv. A", "army", "rifle", None, P("B", [PD, WO]), cmd=("A. S. Jadov", "lieutenant-général", P("B", PD)), motor=False)
U("su.33gvsk", "33e Corps de fusiliers de la Garde", "33 gv. sk", "rifleCorps", "rifle", "su.5gva", P("B", WO), cmd=("Iossif Popov", "major-général", P("B", WO)), motor=False)
rifle_division("su.9gvvdd", "9e Division aéroportée de la Garde", "9 gv. vdd", "su.33gvsk", ((36.695, 51.031), "Devant Prokhorovka, autour de la cote 252.2 (D §4.2) [C]."),
  [(26, (36.682, 51.032), [(36.676, 51.028), (36.684, 51.026), (36.688, 51.034)]), (28, (36.700, 51.036), [(36.694, 51.038), (36.704, 51.040), (36.708, 51.032)]),
   (23, (36.706, 51.018), [(36.700, 51.014), (36.710, 51.012), (36.714, 51.020)])],
  [(36.712, 51.040), (36.716, 51.036), (36.720, 51.042), (36.700, 51.028), (36.708, 51.044)],
  "", P("B", [PD, WO], "Combat en infanterie ; doit nettoyer la cote 252.2 derrière les chars (D §4.2)."), branch="airborne", rgt_names="{n}e Régiment aéroporté de la Garde")
rifle_division("su.95gvsd", "95e Division de fusiliers de la Garde", "95 gv. sd", "su.33gvsk", ((36.552, 51.066), "Au nord de la Psel, face à la tête de pont de Totenkopf (D §4.2) [C]."),
  [(284, (36.555, 51.072), [(36.548, 51.068), (36.560, 51.066), (36.556, 51.078)]), (287, (36.575, 51.068), [(36.570, 51.062), (36.580, 51.064), (36.578, 51.074)]),
   (290, (36.590, 51.075), [(36.586, 51.070), (36.596, 51.072), (36.592, 51.080)])],
  [(36.565, 51.082), (36.575, 51.084), (36.585, 51.086), (36.565, 51.075), (36.555, 51.084)], "", P("B", [PD, WO], "Fraîche (Dupuy)."))
U("su.42gvsd", "42e Division de fusiliers de la Garde", "42 gv. sd", "division", "rifle", "su.5gva",
  P("B", [PD, WO], "Indépendante au sein de la 5e Armée de la Garde (Wikipédia, décision I12) ; deux régiments engagés (D §4.2)."), motor=False)
rifle_division.__defaults__  # (lisibilité)
DEFS["SU"].pop()  # la 42e est recréée par rifle_division ci-dessous
rifle_division("su.42gvsd", "42e Division de fusiliers de la Garde", "42 gv. sd", "su.5gva", ((36.686, 51.056), "Derrière les 18e et 29e Corps blindés, dont elle doit consolider les gains (D §4.2) [C]."),
  [(127, (36.680, 51.058), [(36.674, 51.054), (36.684, 51.052), (36.678, 51.064)]), (132, (36.694, 51.062), [(36.690, 51.058), (36.700, 51.060), (36.696, 51.068)])],
  [(36.700, 51.066), (36.705, 51.070), (36.710, 51.066), (36.690, 51.068), (36.684, 51.070)], "",
  P("B", [PD, WO], "Indépendante au sein de la 5e Armée de la Garde (Wikipédia, décision I12) ; deux régiments engagés (D §4.2)."), nreg=2)
U("su.6gva", "6e Armée de la Garde", "6 gv. A", "army", "rifle", None, P("B", WO), cmd=("I. M. Tchistiakov", "lieutenant-général", P("B", WO)), motor=False)
U("su.23gvsk", "23e Corps de fusiliers de la Garde", "23 gv. sk", "rifleCorps", "rifle", "su.6gva", P("B", WO), motor=False)
rifle_division("su.52gvsd", "52e Division de fusiliers de la Garde", "52 gv. sd", "su.23gvsk", ((36.600, 51.061), "Au nord de la Psel, à l'est de la tête de pont (D §4.2) [C]."),
  [(151, (36.598, 51.056), [(36.594, 51.052), (36.604, 51.054), (36.600, 51.064)]), (153, (36.612, 51.062), [(36.608, 51.058), (36.618, 51.060), (36.614, 51.068)]),
   (155, (36.604, 51.072), [(36.598, 51.070), (36.610, 51.074), (36.606, 51.080)])],
  [(36.616, 51.076), (36.622, 51.072), (36.620, 51.080), (36.610, 51.066), (36.596, 51.076)], "", P("B", [PD, WO], "Très affaiblie (D §4.2) ; « vidée » selon Dupuy."))
U("su.69a", "69e Armée", "69 A", "army", "rifle", None, P("B", WO), cmd=("V. D. Kriouchenkine", "lieutenant-général", P("B", WO)), motor=False)
U("su.48sk", "48e Corps de fusiliers", "48 sk", "rifleCorps", "rifle", "su.69a", P("B", WO), cmd=("Z. Z. Rogozny", "major-général", P("B", WO)), motor=False)
rifle_division("su.183sd", "183e Division de fusiliers", "183 sd", "su.48sk", ((36.676, 50.966), "Secteur sud, Storozhevoye–Vinogradovka (D §4.2) [C]."),
  [(227, (36.672, 50.976), [(36.668, 50.980), (36.676, 50.982), (36.680, 50.974)]), (285, (36.666, 50.958), [(36.660, 50.962), (36.668, 50.952), (36.674, 50.958)]),
   (295, (36.664, 50.944), [(36.658, 50.948), (36.666, 50.938), (36.672, 50.944)])],
  [(36.688, 50.968), (36.692, 50.962), (36.690, 50.974), (36.682, 50.960), (36.684, 50.972)], "", P("B", [PD, WO]), rgt_names="{n}e Régiment de fusiliers")
# Commandants de division connus (Wikipédia)
for d in DEFS["SU"]:
    if d["id"] == "su.9gvvdd": d["commander"] = {"name": "A. M. Sazonov", "rank": "colonel", "prov": P("B", WO)}
    if d["id"] == "su.95gvsd": d["commander"] = {"name": "A. N. Liakhov", "rank": "colonel", "prov": P("B", WO)}
    if d["id"] == "su.183sd": d["commander"] = {"name": "A. S. Kostitsyne", "rank": "major-général", "prov": P("B", WO)}

# =====================================================================================================  ÉCRITURE
for side in ("DE", "SU"):
    ids = [d["id"] for d in DEFS[side]]
    assert len(ids) == len(set(ids)), [i for i in ids if ids.count(i) > 1]
    json.dump({"$schema": "../../../schemas/oob.schema.json", "side": side, "defs": DEFS[side], "inventories": INV[side], "personnel": [], "initial": []},
              open(os.path.join(SCN, f"oob.{side.lower()}.json"), "w"), ensure_ascii=False, indent=1)
feats = [{"type": "Feature", "properties": {"unit": u, "role": "hq", **({"posture": pst} if pst else {}),
          "prov": P("C", ["carte-utilisateur-1207", "wikimedia-night-1107"] + ([] if "Dupuy" not in note else ["dupuy-xviii-opponents"]), note)},
          "geometry": {"type": "Point", "coordinates": [round(lonlat[0], 5), round(lonlat[1], 5)]}} for u, lonlat, note, pst in PLACE]
json.dump({"type": "FeatureCollection", "name": "prokhorovka-1943-deploiement",
           "description": "Positions de départ au matin du 12/07/1943 (WGS84) : QG de formation et éléments placés à la main. Les autres bataillons sont disposés autour du QG de leur formation par le moteur (règle de design). Toutes en C.",
           "features": feats}, open(os.path.join(SCN, "deployment.geojson"), "w"), ensure_ascii=False, indent=1)
print({s: len(DEFS[s]) for s in DEFS}, "unités ;", {s: len(INV[s]) for s in INV}, "inventaires ;", len(PLACE), "positions")
