import os, json
import pyarrow.fs as pafs, pyarrow.dataset as ds, pyarrow.compute as pc
from shapely import wkb
fs = pafs.S3FileSystem(anonymous=True, region="us-west-2", proxy_options=os.environ["HTTPS_PROXY"])
d = ds.dataset("overturemaps-us-west-2/release/2026-11-18.0/theme=places/type=place/", filesystem=fs, format="parquet")
W,S,E,N = 36.50, 50.93, 36.80, 51.10
f = (pc.field("bbox","xmin") <= E) & (pc.field("bbox","xmax") >= W) & (pc.field("bbox","ymin") <= N) & (pc.field("bbox","ymax") >= S)
t = d.to_table(filter=f, columns=["names","basic_category","geometry"])
rows=[]
for r in t.to_pylist():
    g=wkb.loads(r["geometry"]); n=(r["names"] or {}).get("primary"); c=r["basic_category"]
    rows.append((n,c,round(g.y,5),round(g.x,5)))
json.dump(rows,open("ov/places.json","w"),ensure_ascii=False)
import re
for r in rows:
    if r[0] and re.search(r"Звон|поле|Поле|музей|Музей|мемориал|Мемориал|памятник|Памятник|высот|Высот|252|Танков|танк|Колокол|храм|Храм|совхоз|Совхоз", r[0]): print(r)
print(len(rows))
