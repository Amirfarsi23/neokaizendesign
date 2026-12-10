"""Packt ein GLB mit WebP neu und behandelt jedes Bild nach seiner Rolle.

Eine Farbkarte ist eine Fotografie: hoehere Qualitaet hilft ihr, und die
Unterabtastung der Farbe faellt nicht auf. Eine Normalenkarte ist das
Gegenteil - ihre Rot- und Gruenkanaele sind Richtungen, und WebP halbiert
beim verlustbehafteten Kodieren immer die Farbaufloesung. Darum half dort
keine Qualitaetsstufe: split_face blieb bei 23.7 dB von q92 bis q99.

Also: Farbe sucht ihre Qualitaet, Daten bekommen es verlustfrei. Wo das
in voller Groesse zu teuer wird, lieber halbe Aufloesung und richtige
Richtungen als volle Aufloesung und falsche."""
import json, struct, sys, io, math, os
from PIL import Image
import numpy as np

quelle, ziel = sys.argv[1], sys.argv[2]
with open(quelle,'rb') as f:
    _,ver,_ = struct.unpack('<4sII', f.read(12))
    jl,_ = struct.unpack('<II', f.read(8))
    g = json.loads(f.read(jl)); f.read((4-jl%4)%4)
    bl,_ = struct.unpack('<II', f.read(8)); bin_ = bytearray(f.read(bl))
bv = g['bufferViews']

rolle = {}
def setz(t, name):
    if t: rolle.setdefault(g['textures'][t['index']]['source'], name)
for m in g.get('materials', []):
    p = m.get('pbrMetallicRoughness', {})
    setz(p.get('baseColorTexture'),'Farbe'); setz(m.get('emissiveTexture'),'Farbe')
    setz(p.get('metallicRoughnessTexture'),'Daten')
    setz(m.get('normalTexture'),'Daten'); setz(m.get('occlusionTexture'),'Daten')

def psnr(a,b):
    m=((a-b)**2).mean(); return 99.0 if m==0 else 10*math.log10(255*255/m)
def pack(img, **kw):
    a=io.BytesIO(); img.save(a,'WEBP',method=6,**kw); return a.getvalue()

GRENZE = 60*1024          # bis hierher lohnt volle Aufloesung verlustfrei

def kodieren(bild, art):
    ref = np.asarray(bild.convert('RGB'), dtype=np.float64)
    if art == 'Farbe':
        for q in (82,88,92,95,97):
            d = pack(bild, quality=q)
            p = psnr(ref, np.asarray(Image.open(io.BytesIO(d)).convert('RGB'),dtype=np.float64))
            if p >= 41.0: return d, f'q{q}', p, bild.size
        # Steigt die Qualitaet und der Wert nicht mit, liegt es nicht an der
        # Stufe: dann frisst die Farbunterabtastung das Muster, und nur
        # verlustfrei hilft. Das Poolmosaik blieb so bei 34 dB von q90 bis q97.
        voll = pack(bild, lossless=True)
        return voll, 'frei', 99.0, bild.size
    # Daten: erst sehen, ob verlustbehaftet ueberhaupt taugt.
    d = pack(bild, quality=90)
    p = psnr(ref, np.asarray(Image.open(io.BytesIO(d)).convert('RGB'),dtype=np.float64))
    if p >= 45.0: return d, 'q90', p, bild.size
    voll = pack(bild, lossless=True)
    if len(voll) <= GRENZE: return voll, 'frei', 99.0, bild.size
    w,h = bild.size
    halb = bild.resize((w//2,h//2), Image.LANCZOS)
    dh = pack(halb, lossless=True)
    return (dh,'frei halb',99.0,halb.size) if len(dh) < len(voll) else (voll,'frei',99.0,bild.size)

neu_bin=bytearray(); neu_bv=[]; abbild={}
bild_bv={im['bufferView'] for im in g['images'] if 'bufferView' in im}
for i,v in enumerate(bv):
    if i in bild_bv: continue
    o=v.get('byteOffset',0); d=bin_[o:o+v['byteLength']]
    while len(neu_bin)%4: neu_bin.append(0)
    w=dict(v); w['byteOffset']=len(neu_bin); neu_bin+=d
    abbild[i]=len(neu_bv); neu_bv.append(w)

print(f"  {'Bild':<34} {'Rolle':<6} {'Weg':>10} {'PSNR':>6} {'Masse':>11} {'KB':>7}")
for i,im in enumerate(g['images']):
    v=bv[im['bufferView']]; o=v.get('byteOffset',0)
    bild=Image.open(io.BytesIO(bytes(bin_[o:o+v['byteLength']])))
    art=rolle.get(i,'Daten')
    d,weg,p,masse=kodieren(bild,art)
    print(f"  {im.get('name','?')[:32]:<34} {art:<6} {weg:>10} {p:6.1f} {f'{masse[0]}x{masse[1]}':>11} {len(d)/1024:7.0f}")
    while len(neu_bin)%4: neu_bin.append(0)
    neu_bv.append({'buffer':0,'byteOffset':len(neu_bin),'byteLength':len(d)})
    im['bufferView']=len(neu_bv)-1; im['mimeType']='image/webp'; neu_bin+=d

def um(o):
    if isinstance(o,dict):
        for k,v in o.items():
            if k=='bufferView' and isinstance(v,int) and v in abbild: o[k]=abbild[v]
            else: um(v)
    elif isinstance(o,list):
        for v in o: um(v)
for s in ('accessors','meshes','skins','animations'): um(g.get(s,[]))
for t in g.get('textures',[]):
    if 'source' in t: t.setdefault('extensions',{})['EXT_texture_webp']={'source':t.pop('source')}
for l in ('extensionsUsed','extensionsRequired'):
    g.setdefault(l,[])
    if 'EXT_texture_webp' not in g[l]: g[l].append('EXT_texture_webp')
g['bufferViews']=neu_bv; g['buffers']=[{'byteLength':len(neu_bin)}]
js=json.dumps(g,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4)
while len(neu_bin)%4: neu_bin.append(0)
with open(ziel,'wb') as f:
    f.write(struct.pack('<4sII',b'glTF',ver,12+8+len(js)+8+len(neu_bin)))
    f.write(struct.pack('<II',len(js),0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II',len(neu_bin),0x004E4942)); f.write(neu_bin)
print(f"\n  {os.path.basename(ziel)}: {os.path.getsize(ziel)/1048576:.1f} MB")
