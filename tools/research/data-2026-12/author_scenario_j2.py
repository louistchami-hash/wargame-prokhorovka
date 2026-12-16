"""Réglages de scénario du jalon 2 : options (Q10, Q7), usure (Q9), état de départ, renfort optionnel."""
import json, os
ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "..")
p = os.path.join(ROOT, "data/scenarios/prokhorovka-1943/scenario.json")
s = json.load(open(p))
PD = "prompt-partie-d"
def P(conf, src=None, note=None):
    r = {"confidence": conf}
    if src: r["source"] = src if isinstance(src, list) else [src]
    if note: r["note"] = note
    return r
s["options"] = [
  {"id": "inventaire-allemand", "label": "Blindés allemands au matin du 12/07", "default": "detaille", "choices": [
    {"id": "detaille", "label": "Inventaires détaillés de la Kursk Data Base (211 chars)", "prov": P("A", [PD, "dupuy-lssah-1107", "dupuy-totenkopf-losses"]), "patches": []},
    {"id": "registres-232", "label": "Registres du corps : 232 chars opérationnels", "prov": P("C", [PD], "Variante des registres du corps (D §3.1, [B]) ; les 21 chars supplémentaires sont répartis au prorata des divisions (LSSAH +6 Pz IV, Das Reich +6 Pz III, Totenkopf +9 Pz III) [C]."),
     "patches": [{"op": "setInventory", "unit": "de.lssah", "equipment": "pz4_long", "value": 53},
                 {"op": "setInventory", "unit": "de.dasreich", "equipment": "pz3_long", "value": 40},
                 {"op": "setInventory", "unit": "de.totenkopf", "equipment": "pz3_long", "value": 63}]}]},
  {"id": "totenkopf-tiger", "label": "Tiger opérationnels de Totenkopf", "default": "10", "choices": [
    {"id": "10", "label": "10 Tiger (Kursk Data Base, 11/07 au soir)", "prov": P("A", [PD, "dupuy-totenkopf-losses"]), "patches": []},
    {"id": "11", "label": "11 Tiger (rapport du 12/07)", "prov": P("A", [PD, "dupuy-totenkopf-losses"], "Le rapport du 12 compte un Tiger de plus."),
     "patches": [{"op": "setInventory", "unit": "de.totenkopf", "equipment": "tiger1", "value": 11}]}]},
  {"id": "2tk-blindes", "label": "Blindés du 2e Corps blindé", "default": "59", "choices": [
    {"id": "59", "label": "59 blindés opérationnels le 12 (rapport d'armée)", "prov": P("A", [PD]), "patches": []},
    {"id": "81", "label": "81 chars le 11 à 17:00 (35 T-34, 46 T-70)", "prov": P("A", [PD], "Décision I5 : répartition entre brigades [C]."),
     "patches": [{"op": "setInventory", "unit": "su.2tk.99", "equipment": "t34", "value": 11}, {"op": "setInventory", "unit": "su.2tk.99", "equipment": "t70", "value": 21},
                 {"op": "setInventory", "unit": "su.2tk.26", "equipment": "t34", "value": 10}, {"op": "setInventory", "unit": "su.2tk.26", "equipment": "t70", "value": 21}]}]},
  {"id": "18tk-renforts", "label": "Blindés « en route » du 18e Corps blindé", "default": "absents", "choices": [
    {"id": "absents", "label": "Absents (par défaut)", "prov": P("design", None, "Décision Q7 : option désactivée par défaut."), "patches": [{"op": "removeUnit", "unit": "su.18tk.renforts"}]},
    {"id": "midi", "label": "Arrivent vers 12:00 (26 T-34, 5 T-70, 2 Churchill)", "prov": P("C", [PD, "zamulin-2011"], "Heure d'arrivée inconnue : 12:00 retenu (décision Q7)."), "patches": []}]},
]
s["sides"]["SU"]["reinforcements"] = [{"unit": "su.18tk.renforts", "arrive": {"type": "atTime", "minute": 420}, "entry": {"x": 10500, "y": 4300},
  "enabledBy": {"option": "18tk-renforts", "choice": "midi"}, "prov": P("C", [PD], "Arrivée vers 12:00 heure de Moscou par la route de Prokhorovka, bord est de la carte [C].")}]
s["sides"]["DE"]["attritionDefault"] = {"value": 0.2, "confidence": "design", "note": "Une semaine de combats depuis le 5/07 (D §3.5) : effectifs théoriques réduits de 20 % (paramètre à calibrer)."}
s["sides"]["DE"]["attritionByDivision"] = {"de.167id": {"value": 0.25, "confidence": "design", "note": "Division d'infanterie engagée depuis le 5/07."}}
s["sides"]["SU"]["attritionDefault"] = {"value": 0.1, "confidence": "design", "note": "Valeur par défaut du camp (décision Q9)."}
s["sides"]["SU"]["attritionByDivision"] = {
  "su.18tk": {"value": 0.05, "confidence": "design", "note": "Corps frais, arrivé le 11 après une longue marche."},
  "su.29tk": {"value": 0.05, "confidence": "design", "note": "Corps frais."},
  "su.5gvmk": {"value": 0.05, "confidence": "design", "note": "Corps frais, en réserve."},
  "su.2tk": {"value": 0.35, "confidence": "design", "note": "Très usé (D §4.1)."},
  "su.2gvtk": {"value": 0.25, "confidence": "design", "note": "Engagé depuis le 7/07."},
  "su.9gvvdd": {"value": 0.15, "confidence": "design", "note": "Engagée le 11 devant Prokhorovka."},
  "su.95gvsd": {"value": 0.05, "confidence": "design", "note": "Fraîche."},
  "su.42gvsd": {"value": 0.05, "confidence": "design", "note": "Fraîche."},
  "su.52gvsd": {"value": 0.6, "confidence": "design", "note": "Très affaiblie (D §4.2)."},
  "su.183sd": {"value": 0.35, "confidence": "design", "note": "Engagée depuis plusieurs jours (69e Armée)."},
}
cond = lambda m, f, e, c, note: {"morale": m, "fatigue": f, "experience": e, "cohesion": c, "prov": {"confidence": "design", "note": note}}
s["sides"]["DE"]["conditionDefault"] = cond(75, 40, 80, 75, "Divisions SS aguerries, une semaine de combats.")
s["sides"]["DE"]["conditionByDivision"] = {"de.167id": cond(65, 35, 65, 65, "Division d'infanterie de la Heer.")}
s["sides"]["SU"]["conditionDefault"] = cond(70, 25, 50, 70, "Valeur par défaut.")
s["sides"]["SU"]["conditionByDivision"] = {
  "su.18tk": cond(75, 35, 45, 70, "Frais mais après une marche de plusieurs centaines de kilomètres."), "su.29tk": cond(75, 35, 45, 70, "Idem."),
  "su.5gvmk": cond(75, 30, 50, 75, "En réserve."), "su.2tk": cond(55, 50, 55, 55, "Très usé."), "su.2gvtk": cond(65, 40, 60, 65, "Engagé depuis le 7/07."),
  "su.9gvvdd": cond(72, 30, 60, 70, "Unité de la Garde."), "su.52gvsd": cond(45, 55, 55, 45, "Très affaiblie."), "su.183sd": cond(55, 45, 50, 55, "Usée.")}
json.dump(s, open(p, "w"), ensure_ascii=False, indent=2)
print("ok")
