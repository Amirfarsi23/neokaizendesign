# Liest den JSON-Chunk eines GLB, ohne die Binaerdaten anzufassen.
import json, struct, sys, pathlib

def kopf(p):
    with open(p, 'rb') as f:
        magie, ver, gesamt = struct.unpack('<4sII', f.read(12))
        assert magie == b'glTF', magie
        laenge, art = struct.unpack('<II', f.read(8))
        assert art == 0x4E4F534A, hex(art)
        return ver, gesamt, json.loads(f.read(laenge))

for p in sys.argv[1:]:
    ver, gesamt, g = kopf(p)
    name = pathlib.Path(p).name
    print(f"\n{'='*64}\n{name}   glTF {ver}   {gesamt/1048576:.1f} MB")

    print(f"  Erweiterungen benoetigt : {', '.join(g.get('extensionsRequired', [])) or '—'}")
    print(f"  Erweiterungen benutzt   : {', '.join(g.get('extensionsUsed', []))}")

    # UVs: liegt TEXCOORD_0 wirklich an jedem Primitiv?
    prim = mit_uv = draco = 0
    for m in g.get('meshes', []):
        for pr in m.get('primitives', []):
            prim += 1
            at = pr.get('attributes', {})
            if 'KHR_draco_mesh_compression' in pr.get('extensions', {}):
                draco += 1
                at = pr['extensions']['KHR_draco_mesh_compression'].get('attributes', at)
            if 'TEXCOORD_0' in at:
                mit_uv += 1
    print(f"  Primitive               : {prim}   davon mit UV: {mit_uv}   Draco: {draco}")

    print(f"  Meshes {len(g.get('meshes',[])):>4}   Knoten {len(g.get('nodes',[])):>4}   "
          f"Materialien {len(g.get('materials',[])):>3}   Bilder {len(g.get('images',[])):>3}   "
          f"Kameras {len(g.get('cameras',[])):>2}")

    li = g.get('extensions', {}).get('KHR_lights_punctual', {}).get('lights', [])
    print(f"  Lichter                 : {len(li)}")
    for l in li:
        print(f"      {l.get('name','?'):<26} {l.get('type','?'):<11} Intensitaet {l.get('intensity', 1)}")

    # Wohin gehen die Bytes?
    bild_bytes = 0
    bv = g.get('bufferViews', [])
    for im in g.get('images', []):
        if 'bufferView' in im:
            bild_bytes += bv[im['bufferView']].get('byteLength', 0)
    print(f"  Bilder im Puffer        : {bild_bytes/1048576:.1f} MB  "
          f"({bild_bytes/gesamt*100:.0f} % der Datei)")
    print(f"  Geometrie + Rest        : {(gesamt-bild_bytes)/1048576:.1f} MB")

    gi = sum(1 for n in g.get('nodes', []) if 'EXT_mesh_gpu_instancing' in n.get('extensions', {}))
    print(f"  Knoten mit GPU-Instanzen: {gi}")
