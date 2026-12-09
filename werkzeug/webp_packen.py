"""Packt ein GLB neu: dieselbe Geometrie, dieselben Materialien, aber die
Texturen als WebP statt PNG. Die Bilder werden neu kodiert, sonst wird nichts
veraendert. three.js liest das ueber EXT_texture_webp."""
import json, struct, sys, io
from PIL import Image

quelle, ziel = sys.argv[1], sys.argv[2]

with open(quelle, 'rb') as f:
    _, ver, _ = struct.unpack('<4sII', f.read(12))
    jl, _ = struct.unpack('<II', f.read(8))
    g = json.loads(f.read(jl)); f.read((4 - jl % 4) % 4)
    bl, _ = struct.unpack('<II', f.read(8))
    bin_ = bytearray(f.read(bl))

bv = g['bufferViews']
# Welche Bilder traegt eine Grundfarbe? Die duerfen verlustbehafteter sein als
# Normalen, bei denen jedes Bit eine Richtung ist.
farb = set()
for m in g.get('materials', []):
    t = m.get('pbrMetallicRoughness', {}).get('baseColorTexture')
    if t: farb.add(g['textures'][t['index']]['source'])

neu_bin = bytearray(); neu_bv = []; roh = 0

# Alles, was kein Bild ist, kommt unveraendert mit.
bild_bv = {im['bufferView'] for im in g['images'] if 'bufferView' in im}
abbild = {}
for i, v in enumerate(bv):
    if i in bild_bv: continue
    o = v.get('byteOffset', 0)
    d = bin_[o:o + v['byteLength']]
    while len(neu_bin) % 4: neu_bin.append(0)
    w = dict(v); w['byteOffset'] = len(neu_bin); neu_bin += d
    abbild[i] = len(neu_bv); neu_bv.append(w)

# Jedes Bild neu kodieren.
for i, im in enumerate(g['images']):
    v = bv[im['bufferView']]
    o = v.get('byteOffset', 0); n = v['byteLength']; roh += n
    bild = Image.open(io.BytesIO(bytes(bin_[o:o + n])))
    aus = io.BytesIO()
    bild.save(aus, 'WEBP', quality=90 if i in farb else 94, method=6)
    d = aus.getvalue()
    while len(neu_bin) % 4: neu_bin.append(0)
    neu_bv.append({'buffer': 0, 'byteOffset': len(neu_bin), 'byteLength': len(d)})
    im['bufferView'] = len(neu_bv) - 1
    im['mimeType'] = 'image/webp'
    neu_bin += d

# Verweise auf die verschobenen bufferViews richtigstellen.
def um(obj):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k == 'bufferView' and isinstance(v, int) and v in abbild: obj[k] = abbild[v]
            else: um(v)
    elif isinstance(obj, list):
        for v in obj: um(v)
for schluessel in ('accessors', 'meshes', 'skins', 'animations'):
    um(g.get(schluessel, []))

# Jede Textur zeigt jetzt ueber die Erweiterung auf ihr WebP-Bild.
for t in g.get('textures', []):
    if 'source' in t:
        t.setdefault('extensions', {})['EXT_texture_webp'] = {'source': t.pop('source')}
for liste in ('extensionsUsed', 'extensionsRequired'):
    g.setdefault(liste, [])
    if 'EXT_texture_webp' not in g[liste]: g[liste].append('EXT_texture_webp')

g['bufferViews'] = neu_bv
g['buffers'] = [{'byteLength': len(neu_bin)}]

js = json.dumps(g, separators=(',', ':')).encode()
js += b' ' * ((4 - len(js) % 4) % 4)
while len(neu_bin) % 4: neu_bin.append(0)
with open(ziel, 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', ver, 12 + 8 + len(js) + 8 + len(neu_bin)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(neu_bin), 0x004E4942)); f.write(neu_bin)

import os
a, b = os.path.getsize(quelle), os.path.getsize(ziel)
print(f"  {os.path.basename(ziel):<22} {a/1048576:6.1f} MB -> {b/1048576:5.1f} MB   "
      f"{100-b/a*100:.0f} % kleiner   (Bilder {roh/1048576:.1f} MB)")
