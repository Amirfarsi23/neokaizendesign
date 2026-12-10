import json, struct, sys
VERSATZ_Z = 2.0   # Meter Richtung Pool (+Z); der Pool liegt bei z 7.2 bis 10.6
for p in sys.argv[1:]:
    with open(p,'rb') as f:
        _,ver,_ = struct.unpack('<4sII', f.read(12))
        jl,_ = struct.unpack('<II', f.read(8)); js = f.read(jl); f.read((4-jl%4)%4)
        bl,_ = struct.unpack('<II', f.read(8)); bin_ = f.read(bl)
    g = json.loads(js); kn = {n.get('name'): n for n in g['nodes']}
    for name in ('Sofa_B_Base','Sofa_B_Cushions'):
        t = kn[name].setdefault('translation',[0,0,0])
        alt = t[2]; t[2] = round(t[2] + VERSATZ_Z, 4)
        print(f"  {name:<18} z {alt:+.2f} -> {t[2]:+.2f}")
    js2 = json.dumps(g, separators=(',',':')).encode(); js2 += b' '*((4-len(js2)%4)%4)
    with open(p,'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', ver, 12+8+len(js2)+8+len(bin_)))
        f.write(struct.pack('<II', len(js2), 0x4E4F534A)); f.write(js2)
        f.write(struct.pack('<II', len(bin_), 0x004E4942)); f.write(bin_)
