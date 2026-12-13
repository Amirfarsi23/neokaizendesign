"""Baut das Massenmodell aus villa.glb - jedes Netz wird zu seiner Kiste.

Vorher war das eine eigene Datei aus einem anderen Werkzeug, und genau
deshalb lief sie auseinander: eine Korrektur am Haus erreichte sie nicht,
und das Sofa stand dort noch zwei Meter vom Pool entfernt, als es im Haus
laengst richtig sass. Abgeleitet statt danebengelegt kann das nicht mehr
passieren - was hier herauskommt, ist per Bauart dasselbe Haus.

Die Huelle jedes Netzes steht im Accessor als min/max, also muss nichts
entpackt werden: Draco bleibt zu, und der Lauf dauert Millisekunden.
Ohne Texturen, ohne Lichter, ohne Landschaft - nur die Koerper.
"""
import json, struct, sys, base64

# Die Landschaft bleibt draussen: ein Gelaende von zwoelf Kilometern waere
# als Kiste ein Klotz ueber dem ganzen Bild, und Baeume und Felsen tragen
# zum Volumen des Hauses nichts bei.
AUSSEN = ('terrain', 'mountain', 'meadow', 'tl_', 'nk_soil', 'nk_topiary',
          'blades', 'rock',
          # Plinth_Walls ist in Wahrheit ein Ring einzelner Stuetzmauern.
          # Als eine Kiste wird daraus ein Block von 24 x 13,8 x 23 m -
          # das 35-fache des naechstgroessten Koerpers, und er verschluckt
          # das halbe Bild. Die Terrasse und ihre Abdeckung zeichnen diese
          # Ebene ohnehin, nur eben flach und richtig.
          'plinth_walls')

def lesen(p):
    with open(p, 'rb') as f:
        _, ver, _ = struct.unpack('<4sII', f.read(12))
        jl, _ = struct.unpack('<II', f.read(8))
        js = f.read(jl); f.read((4 - jl % 4) % 4)
        return ver, json.loads(js)

quelle, ziel = sys.argv[1], sys.argv[2]
ver, g = lesen(quelle)

# Eine Kiste, zwoelf Dreiecke, als Einheitswuerfel von -0.5 bis +0.5.
E = [(-.5,-.5,-.5),(.5,-.5,-.5),(.5,.5,-.5),(-.5,.5,-.5),
     (-.5,-.5, .5),(.5,-.5, .5),(.5,.5, .5),(-.5,.5, .5)]
F = [0,1,2, 0,2,3, 5,4,7, 5,7,6, 4,0,3, 4,3,7,
     1,5,6, 1,6,2, 3,2,6, 3,6,7, 4,5,1, 4,1,0]
pos = b''.join(struct.pack('<3f', *e) for e in E)
idx = b''.join(struct.pack('<H', i) for i in F)
roh = pos + idx
while len(roh) % 4: roh += b'\0'

huelle = {}
for i, m in enumerate(g['meshes']):
    lo = [1e30]*3; hi = [-1e30]*3
    for pr in m['primitives']:
        a = g['accessors'][pr['attributes']['POSITION']]
        if 'min' not in a: continue
        lo = [min(x, y) for x, y in zip(lo, a['min'])]
        hi = [max(x, y) for x, y in zip(hi, a['max'])]
    if lo[0] < 1e29: huelle[i] = (lo, hi)

neu_knoten = []; behalten = 0
for n in g['nodes']:
    name = n.get('name') or ''
    k = {'name': name}
    for s in ('translation', 'rotation', 'scale', 'matrix'):
        if s in n: k[s] = n[s]
    if 'mesh' in n and n['mesh'] in huelle and not any(a in name.lower() for a in AUSSEN):
        lo, hi = huelle[n['mesh']]
        mitte = [(l+h)/2 for l, h in zip(lo, hi)]
        groesse = [max(h-l, 1e-4) for l, h in zip(lo, hi)]
        # Die Kiste sitzt da, wo das Netz sass - also wird der Einheitswuerfel
        # auf dessen Mass gezogen und in dessen Mitte geschoben.
        k['children'] = []
        k['_box'] = (mitte, groesse)
        behalten += 1
    if 'children' in n: k.setdefault('children', []); k['children'] += list(n['children'])
    neu_knoten.append(k)

# Jede Kiste bekommt einen eigenen Kindknoten, damit die Mitte des Netzes
# nicht mit der Lage des Elternknotens verrechnet werden muss.
knoten = []
for k in neu_knoten:
    box = k.pop('_box', None)
    if box:
        mitte, groesse = box
        knoten.append({'name': k['name'] + '_box', 'mesh': 0,
                       'translation': mitte, 'scale': groesse})
        k.setdefault('children', []).append(len(neu_knoten) + len(knoten) - 1)
    if not k.get('children'): k.pop('children', None)
alle = neu_knoten + knoten

aus = {
  'asset': {'version': '2.0', 'generator': 'neoKaizen massen_bauen.py'},
  'scene': g.get('scene', 0),
  'scenes': g['scenes'],
  'nodes': alle,
  'meshes': [{'name': 'Kiste', 'primitives': [
      {'attributes': {'POSITION': 0}, 'indices': 1, 'material': 0}]}],
  'materials': [{'name': 'Massen', 'pbrMetallicRoughness': {
      'baseColorFactor': [0.913, 0.898, 0.871, 1.0],
      'metallicFactor': 0.0, 'roughnessFactor': 0.92}}],
  'accessors': [
    {'bufferView': 0, 'componentType': 5126, 'count': 8, 'type': 'VEC3',
     'min': [-.5,-.5,-.5], 'max': [.5,.5,.5]},
    {'bufferView': 1, 'componentType': 5123, 'count': 36, 'type': 'SCALAR'}],
  'bufferViews': [
    {'buffer': 0, 'byteOffset': 0, 'byteLength': len(pos), 'target': 34962},
    {'buffer': 0, 'byteOffset': len(pos), 'byteLength': len(idx), 'target': 34963}],
  'buffers': [{'byteLength': len(roh)}],
}
js = json.dumps(aus, separators=(',', ':')).encode()
js += b' ' * ((4 - len(js) % 4) % 4)
with open(ziel, 'wb') as f:
    f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(roh)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(roh), 0x004E4942)); f.write(roh)
import os
print(f"  {behalten} Koerper aus {len(g['meshes'])} Netzen  ->  "
      f"{os.path.getsize(ziel)/1024:.0f} KB")
