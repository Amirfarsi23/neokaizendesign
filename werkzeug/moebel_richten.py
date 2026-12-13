"""Setzt die Esszimmerstuehle und das zweite Sofa an ihren Platz.

Zwei Fehler aus dem Export: die sechs Stuehle standen mit der Lehne zum
Tisch, und die beiden Sofas steckten ineinander. Beide liegen allein in
Knoten-Transformationen - Geometrie, Materialien und Texturen werden
nicht angefasst.

Absichtlich absolute Werte, keine Verschiebung. Die erste Fassung rechnete
"plus 180 Grad" und "plus 0,18 m", und als die GLB-Dateien am 13.12.2026
aus dem Export neu gepackt wurden, war die Korrektur still wieder weg -
eine relative Korrektur gilt nur fuer genau die Datei, auf die sie einmal
angewendet wurde. So gesetzt, darf das Werkzeug beliebig oft laufen und
gehoert hinter jeden Neuaufbau der Modelle.
"""
import json, struct, sys

# Gemessen und von Amir bestaetigt: Lehne nach aussen, Sitz zum Tisch.
DREHUNG = {
    'Dining_Chair_0': [0.0, 1.0, 0.0, 0.0],   # 180 Grad um die Hochachse
    'Dining_Chair_1': [0.0, 1.0, 0.0, 0.0],
    'Dining_Chair_2': [0.0, 1.0, 0.0, 0.0],
    'Dining_Chair_3': [0.0, 0.0, 0.0, 1.0],   # ungedreht
    'Dining_Chair_4': [0.0, 0.0, 0.0, 1.0],
    'Dining_Chair_5': [0.0, 0.0, 0.0, 1.0],
}
# 0,18 m von Sofa A weg und 2,0 m Richtung Pool, so dass es dem Tisch
# gegenuebersteht. Der Pool liegt bei z 7,2 bis 10,6.
LAGE = {
    'Sofa_B_Base':     [15.93, 0.035, 5.0],
    'Sofa_B_Cushions': [15.93, 0.035, 5.0],
}

def lesen(p):
    with open(p, 'rb') as f:
        _, ver, _ = struct.unpack('<4sII', f.read(12))
        jl, _ = struct.unpack('<II', f.read(8))
        js = f.read(jl); f.read((4 - jl % 4) % 4)
        bl, _ = struct.unpack('<II', f.read(8))
        return ver, json.loads(js), f.read(bl)

def schreiben(p, ver, g, bin_):
    js = json.dumps(g, separators=(',', ':')).encode()
    js += b' ' * ((4 - len(js) % 4) % 4)
    with open(p, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', ver, 12 + 8 + len(js) + 8 + len(bin_)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)

for p in sys.argv[1:]:
    ver, g, bin_ = lesen(p)
    k = {n.get('name'): n for n in g['nodes']}
    fehlend = [n for n in list(DREHUNG) + list(LAGE) if n not in k]
    if fehlend:
        raise SystemExit(f'{p}: Knoten fehlen: {fehlend}')
    geaendert = 0
    print(f"\n  {p.split('/')[-1]}")
    for name, q in DREHUNG.items():
        alt = k[name].get('rotation', [0, 0, 0, 1])
        if [round(x, 6) for x in alt] != q:
            k[name]['rotation'] = list(q); geaendert += 1
            print(f"    {name:<18} Drehung gesetzt")
    for name, t in LAGE.items():
        alt = k[name].get('translation', [0, 0, 0])
        if [round(x, 5) for x in alt] != t:
            k[name]['translation'] = list(t); geaendert += 1
            print(f"    {name:<18} Lage {alt} -> {t}")
    if geaendert:
        schreiben(p, ver, g, bin_)
        print(f"    {geaendert} Knoten gesetzt")
    else:
        print("    stand schon richtig")
