import os, sys, json, time
import pyarrow.fs as pafs, pyarrow.dataset as ds, pyarrow.compute as pc
from shapely import wkb
from shapely.geometry import mapping
fs = pafs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ["HTTPS_PROXY"])
REL="overturemaps-us-west-2/release/2026-11-18.0/"
W,S,E,N = 36.40, 50.86, 36.90, 51.14
def extract(theme, typ):
    t=time.time()
    d = ds.dataset(REL+f"theme={theme}/type={typ}/", filesystem=fs, format="parquet")
    f = (pc.field("bbox","xmin") <= E) & (pc.field("bbox","xmax") >= W) & (pc.field("bbox","ymin") <= N) & (pc.field("bbox","ymax") >= S)
    cols=[c for c in d.schema.names if c not in ("sources",)]
    tbl = d.to_table(filter=f, columns=cols)
    feats=[]
    for row in tbl.to_pylist():
        g = wkb.loads(row.pop("geometry"))
        row.pop("bbox",None)
        feats.append({"type":"Feature","geometry":mapping(g),"properties":json.loads(json.dumps(row, default=str))})
    json.dump({"type":"FeatureCollection","features":feats}, open(f"ov/{theme}_{typ}.geojson","w"), ensure_ascii=False)
    print(theme, typ, len(feats), f"{time.time()-t:.0f}s", flush=True)
for th,ty in [("base","water"),("transportation","segment"),("divisions","division"),("divisions","division_area"),("base","land"),("base","land_use"),("base","infrastructure"),("base","land_cover")]:
    try: extract(th,ty)
    except Exception as e: print("ERR",th,ty,e, flush=True)
