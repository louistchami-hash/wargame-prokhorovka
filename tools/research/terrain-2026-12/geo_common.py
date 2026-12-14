import json, math, numpy as np
from shapely.geometry import shape, box, LineString, Point, Polygon, MultiPolygon, mapping
from shapely.ops import linemerge, unary_union, transform
from scipy.ndimage import gaussian_filter, map_coordinates
EXT_LL=(36.483,50.901,36.797,51.099)
EXT=box(*EXT_LL)
LAT0,LON0=51.0,36.64
KX=111320*math.cos(math.radians(LAT0)); KY=111200.0
def to_m(g): return transform(lambda x,y,z=None:((np.asarray(x)-LON0)*KX,(np.asarray(y)-LAT0)*KY), g)
def to_ll(g): return transform(lambda x,y,z=None:(np.asarray(x)/KX+LON0,np.asarray(y)/KY+LAT0), g)
def L(fn): return json.load(open(f"ov/{fn}.geojson"))["features"]
# --- MNT (terrarium z13) ---
DEM=np.load("mosaic.npy"); META=json.load(open("mosaic.json")); Z=META["Z"]
DEMS=gaussian_filter(DEM,1.0)
def px_of(lon,lat):
    x=((lon+180)/360*2**Z-META["x0"])*256
    r=np.radians(lat); y=((1-np.log(np.tan(r)+1/np.cos(r))/math.pi)/2*2**Z-META["y0"])*256
    return x,y
def elev(lon,lat,arr=None):
    x,y=px_of(np.asarray(lon,dtype=float),np.asarray(lat,dtype=float))
    return map_coordinates(DEMS if arr is None else arr,[np.atleast_1d(y),np.atleast_1d(x)],order=1,mode="nearest")
def elev_m(xm,ym,arr=None): return elev(np.asarray(xm)/KX+LON0,np.asarray(ym)/KY+LAT0,arr)
