import math, os, urllib.request, numpy as np
from PIL import Image
Z=13
W,S,E,N = 36.46, 50.89, 36.82, 51.12
def tx(lon): return (lon+180)/360*2**Z
def ty(lat): 
    r=math.radians(lat); return (1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*2**Z
x0,x1=int(tx(W)),int(tx(E)); y0,y1=int(ty(N)),int(ty(S))
print(x0,x1,y0,y1,(x1-x0+1)*(y1-y0+1),"tiles")
import ssl
ctx=ssl.create_default_context(cafile="/root/.ccr/ca-bundle.crt")
proxy=urllib.request.ProxyHandler({"https":os.environ["HTTPS_PROXY"]})
op=urllib.request.build_opener(proxy, urllib.request.HTTPSHandler(context=ctx))
mosaic=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),dtype=np.float32)
for x in range(x0,x1+1):
  for y in range(y0,y1+1):
    fn=f"tiles/{Z}_{x}_{y}.png"
    if not os.path.exists(fn):
        open(fn,"wb").write(op.open(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png").read())
    a=np.asarray(Image.open(fn).convert("RGB")).astype(np.float32)
    e=a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768
    mosaic[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=e
np.save("mosaic.npy",mosaic); 
json_meta=dict(Z=Z,x0=x0,y0=y0)
import json; json.dump(json_meta,open("mosaic.json","w"))
print(mosaic.min(),mosaic.max())
