"""Macht ein Foto zu einer kachelbaren Textur.
Erst den Rand wegschneiden, dann die Naht verblenden: das Bild wird um die
halbe Kante verschoben, wodurch die bisherigen Raender in die Mitte wandern,
und genau dort wird weich ueberblendet."""
import sys
from PIL import Image, ImageChops, ImageFilter
import pathlib

def rand_weg(b):
    """Schwarze oder durchsichtige Raender abschneiden."""
    if b.mode == 'RGBA':
        alpha = b.split()[3]
        kasten = alpha.getbbox()
        if kasten and (kasten[2]-kasten[0]) * (kasten[3]-kasten[1]) > 0.2 * b.width * b.height:
            b = b.crop(kasten)
    b = b.convert('RGB')
    # Schwarzer Rand: alles, was fast schwarz ist, zaehlt nicht zum Bild.
    grau = b.convert('L').point(lambda v: 255 if v > 18 else 0)
    kasten = grau.getbbox()
    if kasten and (kasten[2]-kasten[0]) * (kasten[3]-kasten[1]) > 0.2 * b.width * b.height:
        b = b.crop(kasten)
    return b

def verblenden(b, anteil=0.14):
    """Naht in der Mitte weich zusammenziehen."""
    w, h = b.size
    vw, vh = w//2, h//2
    versetzt = ImageChops.offset(b, vw, vh)
    # Maske: ueberall 255 ausser in einem weichen Band um die neue Naht.
    import PIL.Image as I
    maske = I.new('L', (w, h), 255)
    bw, bh = max(2, int(w*anteil)), max(2, int(h*anteil))
    px = maske.load()
    for x in range(vw-bw, vw+bw):
        for y in range(h): px[x % w, y] = 0
    for y in range(vh-bh, vh+bh):
        for x in range(w): px[x, y % h] = 0
    maske = maske.filter(ImageFilter.GaussianBlur(min(bw, bh)*0.55))
    # Das verschobene Bild spiegelverkehrt als Fuellung fuer die Naht.
    fuellung = versetzt.transpose(Image.FLIP_LEFT_RIGHT).transpose(Image.FLIP_TOP_BOTTOM)
    return Image.composite(versetzt, fuellung, maske)

def kante(b):
    """Wie stark springt das Bild an der Kachelgrenze? Kleiner ist besser."""
    w, h = b.size
    import statistics
    lx = [abs(sum(b.getpixel((0,y)))-sum(b.getpixel((w-1,y))))/3 for y in range(0,h,4)]
    ly = [abs(sum(b.getpixel((x,0)))-sum(b.getpixel((x,h-1))))/3 for x in range(0,w,4)]
    return round(statistics.mean(lx+ly), 1)

quelle, ziel, kante_px = sys.argv[1], sys.argv[2], int(sys.argv[3])
b = Image.open(quelle)
roh = b.size
b = rand_weg(b)
nach_schnitt = b.size
# Quadratisch aus der Mitte, damit der Massstab in beide Richtungen stimmt.
k = min(b.size)
b = b.crop(((b.width-k)//2, (b.height-k)//2, (b.width-k)//2+k, (b.height-k)//2+k))
b = b.resize((kante_px, kante_px), Image.LANCZOS)
vorher = kante(b)
b = verblenden(b)
nachher = kante(b)
b.save(ziel, quality=92)
print(f"  {pathlib.Path(ziel).name:<22} {roh[0]}x{roh[1]} -> Schnitt {nach_schnitt[0]}x{nach_schnitt[1]}"
      f" -> {kante_px}px   Kantensprung {vorher} -> {nachher}")
