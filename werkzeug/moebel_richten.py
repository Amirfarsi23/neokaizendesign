"""Dreht die sechs Esszimmerstuehle um 180 Grad und rueckt die beiden Sofas
auseinander. Nur Knoten-Transformationen werden angefasst — Geometrie,
Materialien und Texturen bleiben Byte fuer Byte, wie sie waren."""
import json, struct, sys, math

DREHUNG = 180.0          # Grad um die Hochachse, fuer jeden Stuhl
ABSTAND = 0.18           # Meter, um die Sofa B von Sofa A wegrueckt

def lesen(p):
    with open(p,'rb') as f:
        _, ver, _ = struct.unpack('<4sII', f.read(12))
        jl,_ = struct.unpack('<II', f.read(8))
        js = f.read(jl); f.read((4-jl%4)%4)
        bl,_ = struct.unpack('<II', f.read(8))
        return ver, json.loads(js), f.read(bl)

def schreiben(p, ver, g, bin_):
    js = json.dumps(g, separators=(',',':')).encode()
    js += b' ' * ((4-len(js)%4)%4)
    with open(p,'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', ver, 12+8+len(js)+8+len(bin_)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)

def gier(q):
    return math.degrees(math.atan2(2*(q[3]*q[1]+q[0]*q[2]), 1-2*(q[1]**2+q[2]**2)))

def ausGier(d):
    h = math.radians(d)/2
    return [0.0, round(math.sin(h), 9), 0.0, round(math.cos(h), 9)]

for p in sys.argv[1:]:
    ver, g, bin_ = lesen(p)
    knoten = {n.get('name'): n for n in g['nodes']}
    print(f"\n{p.split('/')[-1]}")

    for i in range(6):
        n = knoten[f'Dining_Chair_{i}']
        q = n.get('rotation', [0,0,0,1])
        # Die Stuehle sind nur um die Hochachse gedreht; alles andere waere
        # ein anderes Modell als das, was ich vermessen habe.
        assert abs(q[0]) < 1e-6 and abs(q[2]) < 1e-6, (n.get('name'), q)
        alt = gier(q); neu = (alt + DREHUNG) % 360
        n['rotation'] = ausGier(neu)
        print(f"  Dining_Chair_{i}  Gier {alt:+7.1f} -> {neu:+6.1f}")

    for name in ('Sofa_B_Base', 'Sofa_B_Cushions'):
        n = knoten[name]
        t = n.setdefault('translation', [0,0,0])
        t[0] = round(t[0] + ABSTAND, 4)
        print(f"  {name:<18} x -> {t[0]:+.2f}")

    schreiben(p, ver, g, bin_)
