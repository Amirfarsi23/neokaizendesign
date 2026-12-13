"""Setzt das Terrain-Netz aus der grossen Fassung in die Telefonfassung.

Beim Vereinfachen fuer das Telefon ist der Aushub unter dem Haus
verschwunden: der Hang laeuft dort wieder durch, bis 1.9 m ueber dem
fertigen Fussboden. Die grosse Fassung hat ihn richtig, also kommt ihr
Netz herueber - mitsamt Draco-Paket, Accessoren und Material-Zuordnung
ueber den Namen, nicht ueber den Index."""
import json, struct, sys, os

def lesen(p):
    f=open(p,'rb'); _,ver,_=struct.unpack('<4sII',f.read(12))
    jl,_=struct.unpack('<II',f.read(8)); g=json.loads(f.read(jl)); f.read((4-jl%4)%4)
    bl,_=struct.unpack('<II',f.read(8)); return ver, g, bytearray(f.read(bl))

verD, D, binD = lesen(sys.argv[1])      # gross, mit Aushub
verM, M, binM = lesen(sys.argv[2])      # Telefon, ohne

def finde(g, name):
    for i,m in enumerate(g['meshes']):
        if m.get('name')==name: return i
    raise SystemExit(f'kein Netz {name}')
iD, iM = finde(D,'Terrain'), finde(M,'Terrain')
print(f"  Terrain: gross {len(D['meshes'][iD]['primitives'])} Primitive, "
      f"Telefon {len(M['meshes'][iM]['primitives'])}")

matName = {i:m.get('name') for i,m in enumerate(D['materials'])}
nachM   = {m.get('name'):i for i,m in enumerate(M['materials'])}

def kopiereBufferView(bi):
    v = D['bufferViews'][bi]
    o = v.get('byteOffset',0); d = binD[o:o+v['byteLength']]
    while len(binM)%4: binM.append(0)
    w = {'buffer':0, 'byteOffset':len(binM), 'byteLength':len(d)}
    if 'byteStride' in v: w['byteStride']=v['byteStride']
    if 'target' in v: w['target']=v['target']
    binM.extend(d)
    M['bufferViews'].append(w)
    return len(M['bufferViews'])-1

def kopiereAccessor(ai):
    a = dict(D['accessors'][ai])
    if 'bufferView' in a: a['bufferView'] = kopiereBufferView(a['bufferView'])
    M['accessors'].append(a)
    return len(M['accessors'])-1

neu = []
for pr in D['meshes'][iD]['primitives']:
    p = {}
    p['attributes'] = {k: kopiereAccessor(v) for k,v in pr['attributes'].items()}
    if 'indices' in pr: p['indices'] = kopiereAccessor(pr['indices'])
    if 'mode' in pr: p['mode'] = pr['mode']
    if 'material' in pr:
        n = matName[pr['material']]
        if n not in nachM: raise SystemExit(f'Material {n} fehlt in der Telefonfassung')
        p['material'] = nachM[n]
        print(f"  Material ueber den Namen: '{n}' -> Index {nachM[n]}")
    ex = pr.get('extensions',{})
    if 'KHR_draco_mesh_compression' in ex:
        dr = dict(ex['KHR_draco_mesh_compression'])
        dr['bufferView'] = kopiereBufferView(dr['bufferView'])
        p['extensions'] = {'KHR_draco_mesh_compression': dr}
    neu.append(p)

M['meshes'][iM]['primitives'] = neu
for l in ('extensionsUsed','extensionsRequired'):
    M.setdefault(l,[])
    if 'KHR_draco_mesh_compression' not in M[l]: M[l].append('KHR_draco_mesh_compression')
M['buffers'] = [{'byteLength': len(binM)}]

js=json.dumps(M,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4)
while len(binM)%4: binM.append(0)
with open(sys.argv[3],'wb') as f:
    f.write(struct.pack('<4sII',b'glTF',verM,12+8+len(js)+8+len(binM)))
    f.write(struct.pack('<II',len(js),0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II',len(binM),0x004E4942)); f.write(binM)
print(f"  {os.path.basename(sys.argv[2])} {os.path.getsize(sys.argv[2])/1048576:.2f} MB"
      f" -> {os.path.basename(sys.argv[3])} {os.path.getsize(sys.argv[3])/1048576:.2f} MB")
