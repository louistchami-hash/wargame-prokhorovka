from geo_common import *
import sys
F=json.load(open("features_part2.json"))
def prov(conf, source=None, note=None):
    p={"confidence":conf}
    if source: p["source"]=source
    if note: p["note"]=note
    return p
def add(geom_ll, **props): F.append({"type":"Feature","properties":props,"geometry":mapping(geom_ll)})
OSM=["osm"]
byid={f["properties"]["id"]:f for f in F}
# emprises schématiques pour les villages sans zone résidentielle OSM
for pid in ["petrovka","yudinka","vesioly","beregovoye","srednyaya-olshanka","grjaznoe"]:
    pl=byid[f"lieu-{pid}"]; c=to_m(shape(pl["geometry"]))
    add(to_ll(c.buffer(220,quad_segs=3)), id=f"bati-{pid}-1", layer="area", type="village", name=pl["properties"]["name"],
        prov=prov("C",None,"Emprise schématique (rayon 220 m) : pas de zone résidentielle OSM ; à redessiner d'après une carte d'époque."))
# ------------------------------------------------------------- franchissements de la Psel
psel=to_m(shape(byid["psel"]["geometry"]))
T=L("transportation_segment")
cand=[]
for f in T:
    p=f["properties"]
    if p["subtype"]!="road" or p["class"] in ("footway","path","steps","pedestrian"): continue
    g=to_m(shape(f["geometry"]))
    x=g.intersection(psel)
    for pt in ([x] if x.geom_type=="Point" else list(getattr(x,"geoms",[]))):
        if pt.geom_type=="Point": cand.append((pt,p["class"]))
# dédoublonnage (300 m), priorité aux routes classées
rank={"primary":0,"secondary":1,"tertiary":2,"unclassified":3,"residential":4,"service":5,"track":6,"living_street":4}
cand.sort(key=lambda c:rank.get(c[1],9))
bridges=[]
for pt,cls in cand:
    if all(pt.distance(b[0])>400 for b in bridges): bridges.append((pt,cls))
places=[(f["properties"]["id"][5:],f["properties"]["name"],to_m(shape(f["geometry"]))) for f in F if f["properties"]["layer"]=="place" and f["properties"]["kind"]!="height"]
def nearest_place(pt): return min(places,key=lambda p:p[2].distance(pt))
k=0
for pt,cls in sorted(bridges,key=lambda b:b[0].x):
    pid,nm,pp=nearest_place(pt)
    k+=1
    add(to_ll(pt), id=f"pont-psel-{k}", layer="crossing", type="bridge", lineId="psel", name=f"Pont ({nm})", capacity_perSubstep=36, maxBridgeClass_t=24,
        prov=prov("C",OSM,f"Franchissement routier actuel ({cls}) près de {nm} ; pont de 1943 supposé au même endroit. Capacité et classe : valeurs de design."))
    print("pont",k,nm,round(pt.distance(pp)),"m du lieu",cls,file=sys.stderr)
# franchissement de Mikhailovka (D §3.4 : Totenkopf franchit la Psel à Mikhailovka vers 11:15 heure de Berlin)
mk=to_m(shape(byid["lieu-mikhailovka"]["geometry"]))
pm=psel.interpolate(psel.project(mk))
if all(pm.distance(b[0])>300 for b in bridges):
    add(to_ll(pm), id="gue-mikhailovka", layer="crossing", type="ford", lineId="psel", name="Gué de Mikhailovka", capacity_perSubstep=18,
        prov=prov("C",["prompt-partie-d"],"Totenkopf franchit la Psel à Mikhailovka le 12 vers 11:15 heure de Berlin (D §3.4) ; nature du passage (gué ou pont) inconnue, modélisé en gué."))
    print("gué de Mikhailovka ajouté à",round(pm.distance(mk)),"m du village",file=sys.stderr)
# ponts flottants de Totenkopf (tête de pont)
for i,(lo,la,nm) in enumerate([(36.53895,51.03014,"Krasny Oktiabr"),(36.5512,51.0184,"Kozlovka")]):
    c=to_m(Point(lo,la)); pp=psel.interpolate(psel.project(c))
    add(to_ll(pp), id=f"pont-flottant-totenkopf-{i+1}", layer="crossing", type="pontoon", lineId="psel", name=f"Pont flottant ({nm})", owner="DE", capacity_perSubstep=24, maxBridgeClass_t=24,
        prov=prov("C",["prompt-partie-d","wiki-prokhorovka"],f"Totenkopf tient une tête de pont au nord de la Psel avec des ponts flottants (D §3.4). Emplacement supposé au plus près de {nm} ; classe 24 t : le Tiger (57 t) ne passe pas, à vérifier."))
# gués supposés entre les villages
for i,(lo,la,nm) in enumerate([(36.6225,51.0405,"entre Prelestnoe et Petrovka"),(36.5650,51.0265,"entre Yudinka et Vasilyevka")]):
    c=to_m(Point(lo,la)); pp=psel.interpolate(psel.project(c))
    add(to_ll(pp), id=f"gue-psel-{i+1}", layer="crossing", type="ford", lineId="psel", name="Gué", capacity_perSubstep=12,
        prov=prov("C",None,f"Gué supposé ({nm}) : la Psel est étroite (D §2). Emplacement non documenté, à vérifier sur une carte d'époque."))
# ------------------------------------------------------------- passages à niveau
rails=[(f["properties"]["id"],to_m(shape(f["geometry"]))) for f in F if f["properties"].get("type") in ("rail_embankment","railway")]
roads=[to_m(shape(f["geometry"])) for f in F if f["properties"].get("type") in ("road_main","road_dirt")]
k=0; seen=[]
for rid,rl in rails:
    for rd in roads:
        x=rd.intersection(rl)
        for pt in ([x] if x.geom_type=="Point" else [g for g in getattr(x,"geoms",[]) if g.geom_type=="Point"]):
            if any(pt.distance(s)<300 for s in seen): continue
            seen.append(pt); k+=1
            add(to_ll(pt), id=f"passage-niveau-{k}", layer="crossing", type="levelCrossing", lineId=rid, name="Passage à niveau", capacity_perSubstep=30,
                prov=prov("C",OSM,"Croisement route / voie ferrée actuel ; existence en 1943 supposée. Capacité : valeur de design."))
print("passages à niveau",k,file=sys.stderr)
# arrondi des coordonnées à 1e-6° (≈ 0,1 m)
def rnd(o):
    if isinstance(o,float): return round(o,6)
    if isinstance(o,list): return [rnd(x) for x in o]
    if isinstance(o,tuple): return [rnd(x) for x in o]
    if isinstance(o,dict): return {k:rnd(v) for k,v in o.items()}
    return o
for f in F: f["geometry"]=rnd(f["geometry"])
order={"area":0,"line":1,"crossing":2,"place":3}
F.sort(key=lambda f:(order[f["properties"]["layer"]],f["properties"]["id"]))
fc={"type":"FeatureCollection","name":"prokhorovka-1943-terrain",
    "description":"Terrain du scénario, en WGS84 (lon, lat). Édité à la main (QGIS, geojson.io) puis cuit par `npm run bake`. Couches : area, line, crossing, place.",
    "features":F}
json.dump(fc,open("terrain.geojson","w"),ensure_ascii=False,indent=1)
import collections
print(collections.Counter((f["properties"]["layer"],f["properties"].get("type") or f["properties"].get("kind")) for f in F),file=sys.stderr)
