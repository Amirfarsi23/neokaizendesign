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

# Das Massenmodell traegt dieselben Namen, aber seine Knoten stehen als
# Matrix da, und seine Kisten sitzen auf eigener Hoehe (y 0,395 statt
# 0,035), weil jede Kiste um ihre Mitte gebaut ist. x und z sind dagegen
# dieselben Weltkoordinaten - geprueft, die Huellen stimmen auf den
# Millimeter. Also wandern nur x und z mit, y bleibt, wie es ist.
#
# Die Stuehle brauchen hier nichts: ihre Kisten sind um die eigene Achse
# symmetrisch (-0,22 bis +0,22 in x und z), eine Drehung um 180 Grad
# aendert an ihnen kein Pixel. Nur das Sofa steht wirklich falsch.
# Im Massenmodell liegt jede Kiste in ihrer eigenen Mitte, und die
# Polsterkiste sass 7,5 cm neben der Basiskiste. Dieselbe Zahl fuer beide
# zu schreiben wuerde diesen Versatz einebnen, darum steht hier fuer jeden
# Knoten sein eigenes Ziel - ihr alter Wert plus dieselben 0,18 m und
# 2,0 m, die auch das grosse Modell bekommen hat. Absolut, also auch hier
# beliebig oft ausfuehrbar.
MASSEN_XZ = {
    'Sofa_B_Base':     (15.93,  5.0),    # war 15.75
    'Sofa_B_Cushions': (15.855, 5.0),    # war 15.675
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
        n = k[name]
        if 'matrix' in n:
            # Das Massenmodell legt seine Knoten als Matrix ab. Spaltenweise:
            # die Drehung um die Hochachse steht auf 0 und 10, die Verschiebung
            # bleibt auf 12, 13, 14 unberuehrt. 180 Grad heisst -1 und -1.
            m = n['matrix']
            soll = -1.0 if q == [0.0, 1.0, 0.0, 0.0] else 1.0
            if round(m[0], 6) != soll:
                m[0], m[10] = soll, soll
                geaendert += 1
                print(f"    {name:<18} Matrix um {180 if soll < 0 else 0} Grad")
            continue
        alt = k[name].get('rotation', [0, 0, 0, 1])
        if [round(x, 6) for x in alt] != q:
            k[name]['rotation'] = list(q); geaendert += 1
            print(f"    {name:<18} Drehung gesetzt")
    for name, t in LAGE.items():
        n = k[name]
        if 'matrix' in n:
            # Spaltenweise abgelegt: die Verschiebung steht auf 12, 13, 14.
            m = n['matrix']
            zx, zz = MASSEN_XZ[name]
            if round(m[12], 5) != zx or round(m[14], 5) != zz:
                vorher = [round(m[12], 3), round(m[13], 3), round(m[14], 3)]
                m[12], m[14] = zx, zz
                geaendert += 1
                print(f"    {name:<18} Matrix x/z {vorher} -> "
                      f"[{zx}, {round(m[13], 3)}, {zz}]")
            continue
        alt = n.get('translation', [0, 0, 0])
        if [round(x, 5) for x in alt] != t:
            n['translation'] = list(t); geaendert += 1
            print(f"    {name:<18} Lage {alt} -> {t}")
    if geaendert:
        schreiben(p, ver, g, bin_)
        print(f"    {geaendert} Knoten gesetzt")
    else:
        print("    stand schon richtig")
