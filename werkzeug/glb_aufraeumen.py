"""Wirft aus einem GLB alles heraus, worauf nichts mehr zeigt.

Nach dem Tausch liegt das alte Terrain-Paket noch in der Datei, ohne dass
ein Accessor es noch nennt. Hier wird der Binaerteil neu aufgebaut und nur
mitgenommen, was wirklich gebraucht wird."""
import json, struct, sys, os

def lesen(p):
    f=open(p,'rb'); _,ver,_=struct.unpack('<4sII',f.read(12))
    jl,_=struct.unpack('<II',f.read(8)); g=json.loads(f.read(jl)); f.read((4-jl%4)%4)
    bl,_=struct.unpack('<II',f.read(8)); return ver,g,bytearray(f.read(bl))

ver,g,b = lesen(sys.argv[1])
benutzt=set()
def nimm(o):
    if isinstance(o,dict):
        for k,v in o.items():
            if k=='bufferView' and isinstance(v,int): benutzt.add(v)
            else: nimm(v)
    elif isinstance(o,list):
        for v in o: nimm(v)
nimm(g.get('accessors',[])); nimm(g.get('images',[])); nimm(g.get('meshes',[]))
nimm(g.get('skins',[])); nimm(g.get('animations',[]))

alt=len(g['bufferViews'])
neuB=bytearray(); karte={}; neuV=[]
for i,v in enumerate(g['bufferViews']):
    if i not in benutzt: continue
    o=v.get('byteOffset',0); d=b[o:o+v['byteLength']]
    while len(neuB)%4: neuB.append(0)
    w=dict(v); w['byteOffset']=len(neuB); w['buffer']=0
    neuB.extend(d); karte[i]=len(neuV); neuV.append(w)
def um(o):
    if isinstance(o,dict):
        for k,v in list(o.items()):
            if k=='bufferView' and isinstance(v,int): o[k]=karte[v]
            else: um(v)
    elif isinstance(o,list):
        for v in o: um(v)
for s in ('accessors','images','meshes','skins','animations'): um(g.get(s,[]))
g['bufferViews']=neuV; g['buffers']=[{'byteLength':len(neuB)}]

js=json.dumps(g,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4)
while len(neuB)%4: neuB.append(0)
with open(sys.argv[2],'wb') as f:
    f.write(struct.pack('<4sII',b'glTF',ver,12+8+len(js)+8+len(neuB)))
    f.write(struct.pack('<II',len(js),0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II',len(neuB),0x004E4942)); f.write(neuB)
print(f"  bufferViews {alt} -> {len(neuV)}  ({alt-len(neuV)} verwaist)")
print(f"  {os.path.getsize(sys.argv[1])/1048576:.2f} MB -> {os.path.getsize(sys.argv[2])/1048576:.2f} MB")
