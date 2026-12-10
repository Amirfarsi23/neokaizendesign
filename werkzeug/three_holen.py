"""Holt three.js und die benutzten Addons auf den eigenen Server.

Solange die Seite sie vom CDN laedt, geht die IP jedes Besuchers an einen
Dritten, noch bevor er etwas angeklickt hat — dasselbe Problem wie bei
eingebundenen Google-Schriften. Die Schriften liegen hier schon lokal;
three.js soll es auch.

Die Addons importieren einander mit relativen Pfaden, darum werden die
Importe verfolgt, statt eine Liste zu raten.
"""
import pathlib
import re
import sys
import urllib.request

BASIS = "https://cdn.jsdelivr.net/npm/three@0.169.0/"
ZIEL = pathlib.Path(sys.argv[1])

START = [
    "build/three.module.js",
    "examples/jsm/controls/OrbitControls.js",
    "examples/jsm/loaders/GLTFLoader.js",
    "examples/jsm/loaders/DRACOLoader.js",
    "examples/jsm/loaders/EXRLoader.js",
    "examples/jsm/objects/Sky.js",
    "examples/jsm/webxr/VRButton.js",
    # Der Draco-Decoder wird zur Laufzeit nachgeladen, nicht importiert.
    "examples/jsm/libs/draco/gltf/draco_decoder.js",
    "examples/jsm/libs/draco/gltf/draco_decoder.wasm",
    "examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js",
]

IMPORT = re.compile(r"""from\s+['"](\.[^'"]+)['"]""")


def hole(pfad):
    """Laedt eine Datei und gibt ihren Inhalt zurueck; legt sie unter ZIEL ab."""
    aus = ZIEL / pfad
    if aus.exists():
        return aus.read_bytes()
    aus.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(BASIS + pfad, timeout=60) as a:
        roh = a.read()
    aus.write_bytes(roh)
    return roh


offen = list(START)
fertig = set()
while offen:
    pfad = offen.pop()
    if pfad in fertig:
        continue
    fertig.add(pfad)
    roh = hole(pfad)
    if not pfad.endswith(".js"):
        continue
    # Relative Importe aufloesen und mitnehmen.
    ordner = pathlib.PurePosixPath(pfad).parent
    for bezug in IMPORT.findall(roh.decode("utf-8", "replace")):
        ziel = (ordner / bezug).as_posix()
        # ".." zusammenfalten
        teile = []
        for t in ziel.split("/"):
            if t == "..":
                teile and teile.pop()
            elif t not in (".", ""):
                teile.append(t)
        offen.append("/".join(teile))

gesamt = sum((ZIEL / p).stat().st_size for p in fertig)
print(f"  {len(fertig)} Dateien, {gesamt/1048576:.1f} MB")
for p in sorted(fertig):
    print(f"      {(ZIEL / p).stat().st_size/1024:7.0f} KB  {p}")
