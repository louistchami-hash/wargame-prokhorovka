"""
Dérivation initiale de terrain.geojson (jalon 1) à partir de :
- Overture Maps 2026-11-18 (données OSM) : Psel, voies ferrées, routes, localités, bois, zones humides ;
- relief AWS Terrain Tiles (terrarium z13, SRTM) : balki, plaine inondable, cotes ;
- carte jointe (docs/references) géoréférencée : fossé antichar.
Script de recherche, exécuté une fois. Le fichier produit est ensuite la source éditable.
"""
from geo_common import *
from skimage import measure
import sys
F=[]  # features GeoJSON
def prov(conf, source=None, note=None):
    p={"confidence":conf}
    if source: p["source"]=source
    if note: p["note"]=note
    return p
def add(geom_ll, **props):
    F.append({"type":"Feature","properties":props,"geometry":mapping(geom_ll)})
def rnd(geom, nd=6):
    return shape(json.loads(json.dumps(mapping(geom), default=float), parse_float=lambda s: round(float(s), nd)))
def poly_parts(g):
    return [g] if g.geom_type=="Polygon" else [p for p in getattr(g,"geoms",[]) if p.geom_type=="Polygon"]
OSM=["osm"]
# ---------------------------------------------------------------- Psel
W=L("base_water")
psel=to_m(linemerge(unary_union([shape(f["geometry"]) for f in W if (f["properties"].get("names") or {}).get("primary")=="Псёл"])).intersection(EXT))
psel=psel.simplify(8)
add(to_ll(psel), id="psel", layer="line", type="river", name="Psel", names={"ru":"Псёл","de":"Psjol"}, width_m=15,
    prov=prov("B",["osm","prompt-partie-d"],"Tracé OSM actuel (Overture 2026-11-18). Rivière étroite bordée de rives et de zones humides (D §2). Méandres de 1943 non vérifiés."))
# ---------------------------------------------------------------- plaine inondable (relief)
H,Wd=DEM.shape
ys,xs=np.mgrid[0:H,0:Wd]
lon_g=(META["x0"]+xs/256)/2**Z*360-180
n=math.pi-2*math.pi*(META["y0"]+ys/256)/2**Z; lat_g=np.degrees(np.arctan(np.sinh(n)))
xm=(lon_g-LON0)*KX; ym=(lat_g-LAT0)*KY
from shapely import distance as sdist, points as spoints
# distance au lit et altitude du lit (minimum local le long de la rivière)
pts=[psel.interpolate(d) for d in np.arange(0,psel.length,50)]
rz=elev_m([p.x for p in pts],[p.y for p in pts])
from scipy.ndimage import minimum_filter1d
rz=minimum_filter1d(rz,7)
from scipy.spatial import cKDTree
tree=cKDTree(np.c_[[p.x for p in pts],[p.y for p in pts]])
dd,ii=tree.query(np.c_[xm.ravel(),ym.ravel()])
dd=dd.reshape(H,Wd); bed=rz[ii].reshape(H,Wd)
flood=((DEMS-bed)<2.5)&(dd<700)
flood=gaussian_filter(flood.astype(float),1.5)
fp=[]
for c in measure.find_contours(flood,0.5):
    if len(c)<8: continue
    yy,xx=c[:,0],c[:,1]
    lo=(META["x0"]+xx/256)/2**Z*360-180; nn=math.pi-2*math.pi*(META["y0"]+yy/256)/2**Z; la=np.degrees(np.arctan(np.sinh(nn)))
    pg=Polygon(np.c_[(lo-LON0)*KX,(la-LAT0)*KY]).buffer(0)
    if pg.area>40000: fp.append(pg)
fpu=unary_union(fp).intersection(to_m(EXT)).simplify(20)
k=0
for pg in poly_parts(fpu):
    if pg.area<40000: continue
    k+=1
    add(to_ll(pg), id=f"psel-plaine-{k}", layer="area", type="floodplain", name="Plaine de la Psel",
        prov=prov("C",None,"Fond de vallée dérivé du relief SRTM : à moins de 2,5 m au-dessus du lit et à moins de 700 m de la rivière. Prairies humides supposées (D §2 : rives et zones humides)."))
# zones humides OSM
for i,f in enumerate([f for f in L("base_land") if f["properties"]["subtype"]=="wetland"]):
    g=to_m(shape(f["geometry"]).intersection(EXT))
    if g.is_empty or g.area<5000: continue
    for pg in poly_parts(g.simplify(10)):
        add(to_ll(pg), id=f"marais-{i+1}", layer="area", type="wetland", name="Marais",
            prov=prov("C",OSM,"Zone humide OSM actuelle ; extension en 1943 non vérifiée."))
# ---------------------------------------------------------------- ruisseaux
for i,f in enumerate([f for f in W if f["properties"]["subtype"] in ("stream","canal") and f["geometry"]["type"]=="LineString"]):
    g=to_m(shape(f["geometry"]).intersection(EXT))
    if g.is_empty or g.length<600 or g.geom_type!="LineString": continue
    nm=(f["properties"].get("names") or {}).get("primary")
    add(to_ll(g.simplify(10)), id=f"ruisseau-{i+1}", layer="line", type="stream", **({"names":{"ru":nm}} if nm else {}),
        prov=prov("C",OSM,"Ruisseau OSM actuel (souvent intermittent au fond des balki)."))
# ---------------------------------------------------------------- voies ferrées
T=L("transportation_segment")
segs=[to_m(g) for g in linemerge(unary_union([shape(f["geometry"]) for f in T if f["properties"]["subtype"]=="rail"])).intersection(EXT).geoms]
def seg(a,b,tol=40):
    a=to_m(Point(*a)); b=to_m(Point(*b))
    for s in segs:
        p0,p1=Point(s.coords[0]),Point(s.coords[-1])
        if p0.distance(a)<tol and p1.distance(b)<tol: return list(s.coords)
        if p1.distance(a)<tol and p0.distance(b)<tol: return list(s.coords)[::-1]
    raise SystemExit(f"segment introuvable {a} {b}")
main=(seg((36.7726,51.099),(36.7312,51.0359))+seg((36.7312,51.0359),(36.7142,51.0315))+seg((36.7142,51.0315),(36.7095,51.0303))
      +seg((36.7095,51.0303),(36.6237,50.9457))+seg((36.6234,50.9446),(36.6202,50.9324))+seg((36.6195,50.9296),(36.6204,50.901)))
mainl=LineString(main).simplify(5)
add(to_ll(mainl), id="voie-ferree-belgorod-koursk", layer="line", type="rail_embankment", name="Voie ferrée Belgorod–Prokhorovka–Koursk",
    names={"ru":"Железная дорога Белгород — Курск"},
    prov=prov("B",["osm","prompt-partie-d","wikimedia-night-1107"],"Tracé OSM actuel (voie principale, une seule voie retenue pour la double voie). Remblai : obstacle partiel pour les blindés entre Belenikhino et Prokhorovka (D §2) ; hauteur réelle non relevée, appliqué à toute la ligne [C]."))
sw=LineString(seg((36.483,50.9123),(36.6228,50.9431))).simplify(5)
add(to_ll(sw), id="voie-ferree-embranchement-sud-ouest", layer="line", type="railway", name="Voie ferrée (embranchement sud-ouest)",
    prov=prov("C",OSM,"Embranchement OSM actuel rejoignant la ligne principale à Belenikhino ; existence et tracé en 1943 à vérifier. Modélisé sans remblai."))
# ---------------------------------------------------------------- routes
roads=[(f["properties"]["class"],to_m(shape(f["geometry"]))) for f in T if f["properties"]["subtype"]=="road"]
prim=linemerge(unary_union([g for c,g in roads if c=="primary"])).intersection(to_m(EXT))
prim_main=max(prim.geoms if hasattr(prim,"geoms") else [prim], key=lambda g:g.length)
add(to_ll(prim_main.simplify(8)), id="route-belgorod-prokhorovka", layer="line", type="road_main", name="Route Belgorod–Prokhorovka",
    names={"ru":"Дорога Белгород — Прохоровка"},
    prov=prov("B",["osm","prompt-partie-d","carte-utilisateur-1207"],"Tracé de la route actuelle, parallèle à la voie ferrée côté nord-ouest comme sur la carte jointe. Axe de ravitaillement allemand principal (D §2). Revêtement de 1943 non vérifié."))
sec=linemerge(unary_union([g for c,g in roads if c in ("secondary","tertiary")]+[g for g in (prim.geoms if hasattr(prim,"geoms") else []) if g is not prim_main])).intersection(to_m(EXT))
k=0
for g in (sec.geoms if hasattr(sec,"geoms") else [sec]):
    if g.geom_type!="LineString" or g.length<800: continue
    if g.buffer(30).difference(prim_main.buffer(40)).area < g.buffer(30).area*0.3: continue
    k+=1
    add(to_ll(g.simplify(10)), id=f"chemin-{k}", layer="line", type="road_dirt", name="Chemin",
        prov=prov("C",OSM,"Route secondaire actuelle (OSM) ; considérée comme chemin de terre en 1943. Réseau de 1943 non vérifié."))
# ---------------------------------------------------------------- balki
TPI=gaussian_filter(DEM,1.0)-gaussian_filter(DEM,25)
def snap_line(waypoints_ll, step=40, search=90):
    pts=[to_m(Point(*w)) for w in waypoints_ll]
    line=LineString([(p.x,p.y) for p in pts])
    out=[]
    for d in np.arange(0,line.length+1,step):
        p=line.interpolate(d); q=line.interpolate(min(d+5,line.length)); r=line.interpolate(max(d-5,0))
        tx,ty=q.x-r.x,q.y-r.y; nrm=math.hypot(tx,ty) or 1; nx,ny=-ty/nrm,tx/nrm
        offs=np.linspace(-search,search,37)
        z=elev_m(p.x+offs*nx,p.y+offs*ny)
        o=offs[int(np.argmin(z))]
        out.append((p.x+o*nx,p.y+o*ny))
    ln=LineString(out).simplify(10)
    return ln.parallel_offset(0) if False else ln
def ravine_polygon(center, rise=5.0, wmin=45, wmax=200):
    L_=[]; R_=[]
    for d in np.arange(0,center.length+1,40):
        p=center.interpolate(d); q=center.interpolate(min(d+10,center.length)); r=center.interpolate(max(d-10,0))
        tx,ty=q.x-r.x,q.y-r.y; nrm=math.hypot(tx,ty) or 1; nx,ny=-ty/nrm,tx/nrm
        floor=float(elev_m(p.x,p.y)[0]); ws=[]
        for sgn in (1,-1):
            offs=np.arange(10,260,10)
            z=elev_m(p.x+sgn*offs*nx,p.y+sgn*offs*ny)
            idx=np.nonzero(z-floor>=rise)[0]
            ws.append(float(np.clip(offs[idx[0]] if len(idx) else wmax,wmin,wmax)))
        L_.append((p.x+ws[0]*nx,p.y+ws[0]*ny)); R_.append((p.x-ws[1]*nx,p.y-ws[1]*ny))
    # lissage des bords
    def smooth(a): a=np.array(a); k=np.ones(5)/5; return np.c_[np.convolve(np.pad(a[:,0],2,mode="edge"),k,"valid"),np.convolve(np.pad(a[:,1],2,mode="edge"),k,"valid")]
    ring=np.r_[smooth(L_),smooth(R_)[::-1]]
    pg=Polygon(ring).buffer(0)
    if pg.geom_type!='Polygon': pg=max(pg.geoms,key=lambda g:g.area)
    return pg.simplify(12)
BALKI=[
 ("balka-mikhailovka","Balka de Mikhailovka",[(36.6000,51.0218),(36.6075,51.0190),(36.6150,51.0165),(36.6230,51.0137),(36.6310,51.0118),(36.6400,51.0107),(36.6480,51.0098),(36.6540,51.0090)]),
 ("balka-andreyevka","Balka d'Andreyevka",[(36.5885,51.0195),(36.5920,51.0150),(36.5970,51.0100),(36.6005,51.0050),(36.6025,51.0000),(36.6045,50.9950),(36.6065,50.9900)]),
 ("balka-vasilyevka","Balka de Vasilyevka",[(36.5730,51.0170),(36.5725,51.0110),(36.5735,51.0050),(36.5755,50.9990),(36.5775,50.9930),(36.5795,50.9870)]),
]
for bid,name,wps in BALKI:
    c=snap_line(wps)
    pg=ravine_polygon(c)
    depth=float(np.percentile(elev_m(*pg.exterior.xy),80)-np.min(elev_m(*np.array(c.coords).T)))
    print(bid, "longueur", round(c.length), "m, surface", round(pg.area/1e4,1), "ha, profondeur ~", round(depth,1), "m", file=sys.stderr)
    add(to_ll(pg), id=bid, layer="area", type="balka", name=name, names={"fr":name},
        prov=prov("C",["prompt-partie-d","aws-terrain-tiles"],f"Existence et effet : trois ravins profonds traversant le couloir de la Psel vers la voie ferrée, qui ont tassé les brigades du 18e Corps blindé sur leur gauche (D §2, [A]). Tracé dérivé du relief SRTM (fond de vallée, bords à +5 m). Nom descriptif d'après le village voisin, pas un toponyme."))
json.dump(F,open("features_part1.json","w"),ensure_ascii=False)
print(len(F),"features", file=sys.stderr)
