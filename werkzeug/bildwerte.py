"""Mittelwert, Streuung und Verteilung der Helligkeit. Die Streuung ist das,
was 'Kontrast' in einer Zahl fasst: ein flaues Bild hat eine schmale."""
import sys, statistics
from PIL import Image
for f in sys.argv[1:]:
    b = Image.open(f).convert('RGB')
    # Den unteren Rand abschneiden, dort sitzt die Statuszeile.
    b = b.crop((0, 0, b.width, int(b.height*0.86))).resize((320, 180))
    px = list(b.getdata())
    l = [.2126*r+.7152*g+.0722*bl for r, g, bl in px]
    l.sort()
    n = len(l)
    # Saettigung: wie bunt ist das Bild im Mittel?
    satt = statistics.mean((max(p)-min(p))/max(1, max(p)) for p in px)
    print(f"  {f.split('/')[-1][:44]:<46} Mittel {statistics.mean(l):5.1f}  "
          f"Streuung {statistics.pstdev(l):5.1f}  "
          f"p5 {l[n//20]:5.1f}  p95 {l[-n//20]:5.1f}  Saettigung {satt:.3f}")
