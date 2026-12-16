"""
Géométries d'affichage du fond de carte (jalon 3.5, qualité) : à partir du terrain cuit, on nettoie et on lisse ce qui
n'est QUE dessiné (la grille de coût du moteur garde les géométries d'origine).
- Zones : union par type, fermeture puis ouverture morphologiques (bouchent les entailles, suppriment les pointes et
  les isthmes), suppression des micro-polygones, simplification, lissage de Chaikin.
- Lignes : simplification puis lissage de Chaikin (extrémités conservées).
Sortie : tools/basemap/build/basemap-geo.json (ignoré par git, régénérable).
Usage : python3 tools/basemap/clean.py
"""
import json, os
from shapely.geometry import Polygon, MultiPolygon, LineString, mapping
from shapely.ops import unary_union

ROOT = os.path.join(os.path.dirname(__file__), "..", "..")
TERRAIN = os.path.join(ROOT, "data/scenarios/prokhorovka-1943/baked/terrain.json")
OUT = os.path.join(os.path.dirname(__file__), "build", "basemap-geo.json")

# (fermeture m, ouverture m, aire minimale m², simplification m) par type de zone : paramètres d'affichage.
AREA = {
    "wood": (15, 9, 2500, 4),
    "village": (20, 15, 3000, 5),
    "town": (20, 15, 3000, 5),
    "sovkhoz": (15, 12, 2000, 4),
    "balka": (20, 15, 4000, 6),
    "floodplain": (40, 30, 8000, 8),
    "wetland": (30, 20, 4000, 6),
}
LINE_SIMPLIFY = {"river": 4, "stream": 4, "road_main": 3, "road_dirt": 4, "railway": 3, "rail_embankment": 3, "at_ditch": 2}

def chaikin_ring(pts, n=2):
    for _ in range(n):
        out = []
        for i in range(len(pts)):
            a, b = pts[i], pts[(i + 1) % len(pts)]
            out += [(0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]), (0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1])]
        pts = out
    return pts

def chaikin_line(pts, n=2):
    for _ in range(n):
        out = [pts[0]]
        for i in range(len(pts) - 1):
            a, b = pts[i], pts[i + 1]
            out += [(0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]), (0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1])]
        out.append(pts[-1])
        pts = out
    return pts

def ring(coords):
    return [{"x": round(x, 1), "y": round(y, 1)} for x, y in coords]

def main():
    t = json.load(open(TERRAIN))
    areas, lines = {}, {}
    for f in t["features"]:
        if f["kind"] == "area":
            g = Polygon([(p["x"], p["y"]) for p in f["geometry"][0]], [[(p["x"], p["y"]) for p in h] for h in f["geometry"][1:]])
            areas.setdefault(f["type"], []).append(g.buffer(0))
        elif f["kind"] == "line":
            lines.setdefault(f["type"], []).append(f)
    out = {"areas": {}, "lines": {}, "crossings": [f for f in t["features"] if f["kind"] == "crossing"], "bounds": t["bounds"]}
    for typ, polys in areas.items():
        close, open_, min_area, simp = AREA.get(typ, (10, 10, 1000, 4))
        u = unary_union(polys)
        u = u.buffer(close, join_style="round").buffer(-close, join_style="round")   # fermeture
        u = u.buffer(-open_, join_style="round").buffer(open_, join_style="round")  # ouverture : pointes et isthmes
        parts = list(u.geoms) if isinstance(u, MultiPolygon) else [u]
        res = []
        for p in parts:
            if p.is_empty or p.area < min_area:
                continue
            p = p.simplify(simp, preserve_topology=True)
            ext = chaikin_ring(list(p.exterior.coords)[:-1])
            holes = [chaikin_ring(list(h.coords)[:-1]) for h in p.interiors if Polygon(h).area >= min_area]
            res.append([ring(ext)] + [ring(h) for h in holes])
        out["areas"][typ] = res
        print(f"{typ}: {len(polys)} polygones → {len(res)} après nettoyage")
    for typ, feats in lines.items():
        res = []
        for f in feats:
            ls = LineString([(p["x"], p["y"]) for p in f["geometry"]]).simplify(LINE_SIMPLIFY.get(typ, 3))
            res.append({"id": f["id"], "pts": ring(chaikin_line(list(ls.coords))), "width_m": f.get("width_m")})
        out["lines"][typ] = res
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, "w"))
    print("écrit", OUT, os.path.getsize(OUT) // 1024, "Ko")

if __name__ == "__main__":
    main()
