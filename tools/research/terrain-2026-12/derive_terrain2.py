from geo_common import *
import sys
F=json.load(open("features_part1.json"))
def prov(conf, source=None, note=None):
    p={"confidence":conf}
    if source: p["source"]=source
    if note: p["note"]=note
    return p
def add(geom_ll, **props): F.append({"type":"Feature","properties":props,"geometry":mapping(geom_ll)})
def poly_parts(g): return [g] if g.geom_type=="Polygon" else [p for p in getattr(g,"geoms",[]) if p.geom_type=="Polygon"]
OSM=["osm"]
# ------------------------------------------------------------- lieux
# (id, nom fr, nom ru, type, lon, lat, conf, note, aire?)
P=[
 ("prokhorovka","Prokhorovka","Прохоровка","town",36.73246,51.03455,"B","Gare et bourg ; objectif soviétique à défendre (D §7).","town"),
 ("petrovka","Petrovka","Петровка","village",36.64300,51.04999,"B",None,"village"),
 ("prelestnoe","Prelestnoe","Прелестное","village",36.60653,51.02718,"B",None,"village"),
 ("mikhailovka","Mikhailovka","Михайловка","village",36.59555,51.02276,"B",None,"village"),
 ("andreyevka","Andreyevka","Андреевка","village",36.58858,51.02236,"B",None,"village"),
 ("vasilyevka","Vasilyevka","Васильевка","village",36.57937,51.02257,"B",None,"village"),
 ("yudinka","Yudinka","Юдинка","village",36.55121,51.02292,"C","Appelée « Prokhorovka (Yudinka) » sur la carte jointe.","village"),
 ("krasny-oktiabr","Krasny Oktiabr","Красный Октябрь","village",36.53895,51.03014,"C","Village disparu ou renommé : position présumée du village actuel de Kostroma (Кострома), à 200 m de la position déduite de la carte jointe.","village"),
 ("kozlovka","Kozlovka","Козловка","village",36.5512,51.0184,"C","Village disparu : position déduite de la carte jointe (≈ 500 m au sud de Yudinka). Pas d'emprise bâtie.",None),
 ("iamki","Iamki","Ямки","village",36.68923,51.01034,"B",None,"village"),
 ("storozhevoye","Storozhevoye","Сторожевое","village",36.65706,50.98677,"B","Village actuel Сторожевое-Первое : au sud du bois de Storozhevoye (photo aérienne du 21/06/1943), à 3,5 km au sud de la cote 252.2 (Dupuy).","village"),
 ("vinogradovka","Vinogradovka","Виноградовка","village",36.65108,50.95547,"B",None,"village"),
 ("belenikhino","Belenikhino","Беленихино","village",36.62521,50.94016,"B","Gare.","village"),
 ("ivanovka","Ivanovka","Ивановка","village",36.63864,50.93904,"C","Présence en 1943 non vérifiée.","village"),
 ("kalinin","Kalinine","Калинин","village",36.58745,50.92354,"C","Présence en 1943 non vérifiée.","village"),
 ("ozerovski","Ozerovski","Озеровский","village",36.57173,50.92680,"C","Présence en 1943 non vérifiée.","village"),
 ("iasnaia-poliana","Iasnaïa Poliana","Ясная Поляна","village",36.59878,50.95026,"C","Présence en 1943 non vérifiée.","village"),
 ("pravorot","Pravorot","Правороть","village",36.73984,50.97888,"C","Présence en 1943 non vérifiée.","village"),
 ("grushki","Grushki","Грушки","village",36.74785,51.01199,"C","Présence en 1943 non vérifiée.","village"),
 ("lipovka","Lipovka","Липовка","village",36.74638,51.06059,"C","Présence en 1943 non vérifiée.","village"),
 ("vesioly","Vesioly","Весёлый","village",36.53967,51.06216,"C","Présence en 1943 non vérifiée.","village"),
 ("bugrovka","Bugrovka","Бугровка","village",36.64833,51.07128,"C","Présence en 1943 non vérifiée.","village"),
 ("beregovoye","Beregovoye","Береговое","village",36.66750,51.07000,"C","Présence en 1943 non vérifiée.","village"),
 ("srednyaya-olshanka","Srednyaya Olshanka","Средняя Ольшанка","village",36.69913,51.08714,"C","Présence en 1943 non vérifiée.","village"),
 ("grjaznoe","Griaznoe","Грязное","village",36.51364,50.99437,"C","Présence en 1943 non vérifiée.","village"),
 ("malye-maiachki","Malye Maiachki","Малые Маячки","village",36.50654,50.96935,"C","Présence en 1943 non vérifiée.","village"),
 ("luchki","Luchki","Лучки","village",36.50487,50.92623,"C","Présence en 1943 non vérifiée.","village"),
 ("leski","Leski","Лески","village",36.65066,50.91301,"C","Présence en 1943 non vérifiée.","village"),
 ("zhimolostnoe","Zhimolostnoe","Жимолостное","village",36.72763,50.94548,"C","Présence en 1943 non vérifiée.","village"),
 ("maloiablonovo","Maloiablonovo","Малояблоново","village",36.72138,50.92345,"C","Présence en 1943 non vérifiée.","village"),
 ("plota","Plota","Плота","village",36.75435,50.92263,"C","Présence en 1943 non vérifiée.","village"),
 ("sovkhoz-oktiabrski","Sovkhoz Oktiabrski","Совхоз «Октябрьский»","sovkhoz",36.66040,51.02201,"B","Point d'appui disputé (D §2, [A]). Aujourd'hui Политотдельский : identification d'après sa position sur les cartes de la bataille (entre la Psel et la voie ferrée, au nord-ouest de la cote 252.2).","sovkhoz"),
 ("sovkhoz-komsomolets","Sovkhoz Komsomolets","Совхоз «Комсомолец»","sovkhoz",36.61126,50.98491,"B","Atteint par la 31e Brigade blindée vers 10:30 (D §2, [A]). Aujourd'hui Комсомольский : identification d'après sa position sur les cartes de la bataille.","sovkhoz"),
 ("ferme-stalinsk","Ferme Stalinsk","Сталинское отделение","sovkhoz",36.66907,51.00328,"C","« F. Stalinsk » sur la carte jointe, entre Storozhevoye et Iamki : position présumée du hameau actuel Сторожевое-Второе ; nom russe supposé.","sovkhoz"),
]
SRC_LOC={"B":["osm","carte-utilisateur-1207","wikimedia-night-1107"]}
for pid,fr,ru,kind,lo,la,conf,note,_ in P:
    nt=("Position OSM actuelle (Overture 2026-11-18). "+(note or "")).strip() if conf=="B" else note
    add(Point(lo,la), id=f"lieu-{pid}", layer="place", kind=kind, name=fr, names={"ru":ru},
        prov=prov(conf, SRC_LOC.get(conf, OSM if "Kostroma" in (note or "") or "OSM" in (note or "") or "non vérifiée" in (note or "") else ["carte-utilisateur-1207"]), nt))
# cotes
H=[("cote-252-2",252.2,36.67139,51.01777,"B",["osm","wiki-prokhorovka","prompt-partie-d"],"Hauteur dominante devant Prokhorovka, tenue par la LSSAH en fin de journée (D §2, [A]). Position : clocher-mémorial (Звонница) du musée de Prokhorovka, érigé sur la cote, qui coïncide avec le sommet du relief SRTM."),
   ("cote-241-6",241.6,36.62979,50.99971,"C",["carte-utilisateur-1207","wikimedia-night-1107","aws-terrain-tiles"],"Poste de commandement de la LSSAH (D §2, [A]). Position : sommet SRTM le plus proche de l'emplacement schématique des cartes (entre Komsomolets et Oktiabrski, au nord-ouest de la voie ferrée)."),
   ("cote-226-6",226.6,36.57349,51.04042,"C",["carte-utilisateur-1207","wikimedia-night-1107","aws-terrain-tiles"],"Au nord de la Psel, prise par Totenkopf le 12 (D §2, [A]). Position : sommet SRTM le plus proche de l'emplacement schématique des cartes.")]
for hid,z,lo,la,conf,src,note in H:
    add(Point(lo,la), id=hid, layer="place", kind="height", name=f"Cote {z}", names={"ru":f"Высота {str(z).replace('.',',')}","de":f"Höhe {z}"}, elevation_m=z,
        prov=prov(conf,src,note))
# ------------------------------------------------------------- emprises bâties
LU=[f for f in L("base_land_use") if f["properties"]["subtype"]=="residential"]
res=[to_m(shape(f["geometry"])) for f in LU]
anchors=[(pid,to_m(Point(lo,la)),area) for pid,fr,ru,kind,lo,la,conf,note,area in P if area]
groups={pid:[] for pid,_,_ in anchors}
for r in res:
    c=r.representative_point()
    best=min(anchors,key=lambda a:a[1].distance(c))
    if best[1].distance(c) < (2500 if best[0]=="prokhorovka" else 1300): groups[best[0]].append(r)
for pid,fr,ru,kind,lo,la,conf,note,area in P:
    if not area: continue
    g=groups.get(pid) or []
    if not g:
        print("pas d'emprise pour",pid,file=sys.stderr); continue
    u=unary_union([x.buffer(25) for x in g]).buffer(-25).simplify(15).intersection(to_m(EXT))
    typ={"town":"town","village":"village","sovkhoz":"sovkhoz"}[area]
    for i,pg in enumerate(sorted(poly_parts(u),key=lambda p:-p.area)):
        if pg.area<15000: continue
        add(to_ll(pg), id=f"bati-{pid}-{i+1}", layer="area", type=typ, name=fr,
            prov=prov("C",OSM,"Emprise bâtie actuelle (zones résidentielles OSM) ; l'emprise de 1943 était différente, probablement plus petite."))
# ------------------------------------------------------------- bois
k=0
for f in L("base_land"):
    if f["properties"]["subtype"]!="forest" or f["geometry"]["type"] not in ("Polygon","MultiPolygon"): continue
    g=to_m(shape(f["geometry"])).intersection(to_m(EXT))
    nm=(f["properties"].get("names") or {}).get("primary")
    for pg in poly_parts(g):
        if pg.area<40000 or pg.buffer(-30).is_empty: continue   # exclut les bandes brise-vent (largeur < 60 m)
        k+=1
        storo = nm=="урочище Сторожевое"
        add(to_ll(pg.simplify(12)), id=f"bois-{k}", layer="area", type="wood", name="Bois de Storozhevoye" if storo else "Bois",
            **({"names":{"ru":nm}} if nm else {}),
            prov=prov("B",["osm","dupuy-map-storozhevoye"],"Bois visible sur la photo aérienne allemande du 21/06/1943 ; contour OSM actuel.") if storo else
                 prov("C",OSM,"Boisement OSM actuel (largeur > 60 m, les bandes brise-vent de l'après-guerre sont exclues) ; présence en 1943 non vérifiée."))
# ------------------------------------------------------------- fossé antichar (carte jointe géoréférencée localement sur 252.2)
G=json.load(open("georef.json")); A=np.array(G["A"])
tri=np.array([585.4,298.8])
ditch_px=np.array([(510,316.5),(519,315.0),(528,314.0),(543,314.0),(549,317.0),(555,320.5),(561,324.5),(570,325.5),(576,326.5)])
d_m=(ditch_px-tri)@A[:2]           # m (x est, y nord) dans le repère équirectangulaire de georef.json
h=to_m(Point(36.67139,51.01777))
ditch=LineString([(h.x+dx,h.y+dy) for dx,dy in d_m])
rail=[to_m(shape(f["geometry"])) for f in F if f["properties"].get("id")=="voie-ferree-belgorod-koursk"][0]
print("fossé : longueur",round(ditch.length),"m ; extrémité est à",round(Point(ditch.coords[-1]).distance(rail)),"m de la voie ferrée ; distance au sommet",round(ditch.distance(h)),"m",file=sys.stderr)
# prolongement jusqu'au remblai (la carte le fait aboutir à la voie ferrée)
end=Point(ditch.coords[-1]); prv=Point(ditch.coords[-2])
dx,dy=end.x-prv.x,end.y-prv.y; n_=math.hypot(dx,dy)
far=LineString([end,(end.x+dx/n_*800,end.y+dy/n_*800)])
hit=far.intersection(rail)
if not hit.is_empty:
    hp=hit if hit.geom_type=="Point" else list(hit.geoms)[0]
    ditch=LineString(list(ditch.coords)+[(hp.x,hp.y)])
add(to_ll(ditch.simplify(5)), id="fosse-antichar-252", layer="line", type="at_ditch", name="Fossé antichar", width_m=6,
    prov=prov("C",["carte-utilisateur-1207","wiki-prokhorovka","dupuy-map-storozhevoye"],
              "Fossé de 4,5 m de profondeur au pied de la cote 252.2, franchi par la LSSAH le 11/07 (Wikipédia d'après Nipe). Tracé reporté depuis la carte jointe, calé sur la position réelle de la cote. Wheatley l'a relevé sur la photo aérienne GX-3734-SK-61 du 16/07/1943 (non consultée). Simple obstacle : aucun épisode scripté (D §2)."))
json.dump(F,open("features_part2.json","w"),ensure_ascii=False)
print(len(F),"features",file=sys.stderr)
