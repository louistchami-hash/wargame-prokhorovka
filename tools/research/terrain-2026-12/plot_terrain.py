import json, math, sys, numpy as np, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LightSource
m=np.load("mosaic.npy"); meta=json.load(open("mosaic.json")); Z=meta["Z"]
def lon_of(px): return (meta["x0"]+px/256)/2**Z*360-180
def lat_of(py):
    n=math.pi-2*math.pi*(meta["y0"]+py/256)/2**Z; return math.degrees(math.atan(math.sinh(n)))
H,Wd=m.shape; ext=[lon_of(0),lon_of(Wd),lat_of(H),lat_of(0)]
W,S,E,N=[float(v) for v in sys.argv[1:5]]
fig,ax=plt.subplots(figsize=(16,16*(N-S)/((E-W)*0.629)))
ax.imshow(LightSource(315,45).hillshade(m,vert_exag=6,dx=12,dy=12),cmap="gray",extent=ext,alpha=0.5,aspect=1/0.629)
fc=json.load(open(sys.argv[6] if len(sys.argv)>6 else "terrain.geojson"))
col={"wood":"#7fb069","village":"#999","town":"#777","sovkhoz":"#c08040","floodplain":"#a8d0f0","wetland":"#5090e0","balka":"#b04040"}
for f in fc["features"]:
    p=f["properties"]; g=f["geometry"]
    if p["layer"]=="area":
        polys=[g["coordinates"]] if g["type"]=="Polygon" else g["coordinates"]
        for pg in polys:
            a=np.array(pg[0]); ax.fill(a[:,0],a[:,1],color=col.get(p["type"],"y"),alpha=0.55 if p["type"]!="balka" else 0.45,lw=0.6 if p["type"]=="balka" else 0,ec="#701010")
for f in fc["features"]:
    p=f["properties"]; g=f["geometry"]
    if p["layer"]=="line":
        a=np.array(g["coordinates"])
        st={"river":("#1060d0",2.5,"-"),"stream":("#3080e0",0.8,"-"),"road_main":("#d07000",2,"-"),"road_dirt":("#c0a060",1,"-"),"rail_embankment":("k",2.2,"-"),"railway":("k",1.2,"--"),"at_ditch":("#a000c0",3,"-")}[p["type"]]
        ax.plot(a[:,0],a[:,1],color=st[0],lw=st[1],ls=st[2])
    elif p["layer"]=="crossing":
        x,y=g["coordinates"]; ax.plot(x,y,{"bridge":"ks","ford":"c^","pontoon":"bD","levelCrossing":"kx"}[p["type"]],ms=6)
    elif p["layer"]=="place":
        x,y=g["coordinates"]
        if p["kind"]=="height": ax.plot(x,y,"k^",ms=8); ax.text(x+0.002,y,p["name"],fontsize=9,weight="bold",clip_on=True)
        else: ax.plot(x,y,"o",color="#333",ms=3); ax.text(x+0.002,y+0.001,p["name"],fontsize=8,clip_on=True)
ax.set_xlim(W,E); ax.set_ylim(S,N); ax.tick_params(labelsize=6)
plt.savefig(sys.argv[5],dpi=80,bbox_inches="tight")
