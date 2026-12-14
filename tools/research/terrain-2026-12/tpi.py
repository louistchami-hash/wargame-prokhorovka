import json, math, numpy as np, matplotlib, sys
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy.ndimage import gaussian_filter
m=np.load("mosaic.npy"); meta=json.load(open("mosaic.json")); Z=meta["Z"]
def lon_of(px): return (meta["x0"]+px/256)/2**Z*360-180
def lat_of(py):
    n=math.pi-2*math.pi*(meta["y0"]+py/256)/2**Z; return math.degrees(math.atan(math.sinh(n)))
H,Wd=m.shape; ext=[lon_of(0),lon_of(Wd),lat_of(H),lat_of(0)]
sm=gaussian_filter(m,1.0)
tpi=sm-gaussian_filter(m,25)  # ~300 m
W,S,E,N=[float(v) for v in sys.argv[1:5]]
fig,ax=plt.subplots(figsize=(16,16*(N-S)/((E-W)*0.629)))
ax.imshow(np.clip(tpi,-15,15),cmap="RdBu",extent=ext,aspect=1/0.629,vmin=-15,vmax=15)
def L(fn): return json.load(open(f"ov/{fn}.geojson"))["features"]
for f in L("base_water"):
    g=f["geometry"]
    if g["type"]=="LineString": a=np.array(g["coordinates"]); ax.plot(a[:,0],a[:,1],color="b",lw=1)
for f in L("transportation_segment"):
    if f["properties"]["subtype"]=="rail":
        a=np.array(f["geometry"]["coordinates"]); ax.plot(a[:,0],a[:,1],color="k",lw=2)
for f in L("divisions_division"):
    g=f["geometry"]; p=f["properties"]
    if g["type"]=="Point" and p["subtype"]=="locality":
        ax.plot(*g["coordinates"],"ko",ms=3); ax.text(g["coordinates"][0]+0.002,g["coordinates"][1]+0.001,p["names"]["primary"],fontsize=8,clip_on=True)
ax.set_xlim(W,E); ax.set_ylim(S,N)
ax.set_xticks(np.arange(round(W,2),E,0.01)); ax.set_yticks(np.arange(round(S,2),N,0.005)); ax.grid(lw=0.3,color="#888")
ax.tick_params(labelsize=6)
plt.savefig(sys.argv[5],dpi=80,bbox_inches="tight")
