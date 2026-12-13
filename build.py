
#!/usr/bin/env python3
"""
NeoKaizen Design — static site builder.

    python build.py            build once
    python build.py --watch    rebuild automatically while you edit

Edit content in  data/*.json ,  layout in  templates/ ,  styling in assets/css.
Never edit index.html by hand — it is generated and will be overwritten.
"""

import json, re, sys, time, shutil
NEUZEILE = chr(10)
from datetime import date
from pathlib import Path
from jinja2 import Environment, FileSystemLoader, select_autoescape

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

ROOT      = Path(__file__).parent
DATA      = ROOT / "data"
TEMPLATES = ROOT / "templates"
ASSETS    = ROOT / "assets"
IMG       = ROOT / "assets" / "img" / "projects"
IMG_ALT   = ROOT / "images" / "Projects"
VIDEOS    = ROOT / "data" / "videos"
OUT       = ROOT / "index.html"
OUT_XR    = ROOT / "projekte" / "index.html"
SITEMAP   = ROOT / "sitemap.xml"

IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif"}
# Formate, die ein Browser NICHT anzeigen kann — werden gemeldet
BAD_EXT   = {".tif", ".tiff", ".bmp", ".heic", ".heif", ".psd", ".raw",
             ".cr2", ".nef", ".arw", ".dng", ".svg"}


def load(name):
    with open(DATA / name, encoding="utf-8") as f:
        return json.load(f)


YOUTUBE_ID_RE = re.compile(r"(?:youtu\.be/|youtube(?:-nocookie)?\.com/(?:watch\?v=|embed/|shorts/))([\w-]{11})")


def youtube_id(value):
    """Accepts a bare video ID or any common YouTube URL and returns the 11-char ID."""
    if not value:
        return ""
    m = YOUTUBE_ID_RE.search(value)
    if m:
        return m.group(1)
    return value if re.fullmatch(r"[\w-]{11}", value) else ""


TXT_KEY_RE = re.compile(r"^(Title|Type|Client|Year|Location|Tags|YouTube)\s*:\s*(.*)$", re.IGNORECASE)


def parse_info_txt(path):
    """
    Reads a simple text file:
        Title of the thing            (or  Title: Title of the thing)

        Free-text description, one or more paragraphs.

    Optional header lines (any order, before the description) let you
    also set:  Type:  Client:  Year:  Location:  Tags: (comma-separated)
    YouTube: (link or ID)
    Anything left out just stays empty — same as before.
    """
    lines = path.read_text(encoding="utf-8").splitlines()
    i = 0
    while i < len(lines) and not lines[i].strip():
        i += 1

    meta = {}
    # a first line that isn't itself a "Key: value" line is a bare title
    if i < len(lines) and lines[i].strip() and not TXT_KEY_RE.match(lines[i]):
        meta["title"] = lines[i].strip()
        i += 1
        while i < len(lines) and not lines[i].strip():
            i += 1

    while i < len(lines):
        m = TXT_KEY_RE.match(lines[i])
        if not m:
            break
        meta[m.group(1).lower()] = m.group(2).strip()
        i += 1

    while i < len(lines) and not lines[i].strip():
        i += 1

    body = "\n".join(lines[i:]).strip()
    paragraphs = [" ".join(p.split()) for p in re.split(r"\n\s*\n", body) if p.strip()]
    if paragraphs:
        meta["summary_paragraphs"] = paragraphs
        meta["summary"] = " ".join(paragraphs)
    if "tags" in meta:
        meta["tags"] = [t.strip() for t in meta["tags"].split(",") if t.strip()]
    return {k: v for k, v in meta.items() if v}


def prepare_projects(meta):
    """
    Projects come from folders. Two locations are scanned:
        images/Projects/<name>/          (your existing folders)
        assets/img/projects/<name>/
    data/projects.json only supplies titles and text, keyed by folder name.
    A folder with no entry still shows up, using sensible defaults.
    """
    by_slug = {m["slug"]: m for m in meta} if isinstance(meta, list) else meta

    folders = []
    if IMG_ALT.exists():
        def key(x):
            return (0, int(x.name)) if x.name.isdigit() else (1, x.name.lower())
        for d in sorted(IMG_ALT.iterdir(), key=key):
            if d.is_dir():
                folders.append((d, f"images/Projects/{d.name}/"))

    projects = []
    for folder, web in folders:
        files = [f for f in folder.iterdir() if f.is_file()]
        imgs  = sorted(f.name for f in files if f.suffix.lower() in IMAGE_EXT)
        # .webp/.avif siblings that convert.py / optimize-jpgs.py write next to
        # a .jpg are the same photo, not a second one — drop them from the
        # count whenever a same-stem .jpg/.jpeg/.png is also present.
        stems_with_original = {Path(n).stem for n in imgs if Path(n).suffix.lower() not in {".webp", ".avif"}}
        imgs = [n for n in imgs
                if Path(n).suffix.lower() not in {".webp", ".avif"} or Path(n).stem not in stems_with_original]
        bad   = sorted(f.name for f in files if f.suffix.lower() in BAD_EXT)
        other = sorted(f.name for f in files
                       if f.suffix.lower() not in IMAGE_EXT
                       and f.suffix.lower() not in BAD_EXT)
        subs  = sorted(d.name for d in folder.iterdir() if d.is_dir())

        if not imgs:
            reason = "keine Bilder"
            if bad:   reason = f"Format wird im Browser nicht angezeigt: {', '.join(bad[:3])}"
            elif subs:  reason = f"Bilder liegen in Unterordnern: {', '.join(subs[:3])}"
            elif other: reason = f"unbekannte Dateien: {', '.join(other[:3])}"
            print(f"  ! Ordner {folder.name:<4} übersprungen — {reason}")
            continue

        note = ""
        if bad:   note += f"  ({len(bad)} Datei(en) im falschen Format ignoriert)"
        if subs:  note += f"  (Unterordner ignoriert: {', '.join(subs[:2])})"
        print(f"  · Ordner {folder.name:<4} {len(imgs)} Bild(er){note}")

        m = dict(by_slug.get(folder.name, {}))
        info = folder / "info.txt"
        if info.exists():
            m.update(parse_info_txt(info))
        cover = m.get("cover") if m.get("cover") in imgs else imgs[0]

        listed = m.get("images")
        if listed:
            gallery = [i for i in listed if i["file"] in imgs]
        else:
            gallery = [{"file": n, "caption": ""} for n in imgs]

        projects.append({
            "slug":    folder.name,
            "title":   m.get("title",   folder.name),
            "client":  m.get("client",  ""),
            "year":    m.get("year",    ""),
            "type":    m.get("type",    ""),
            "location": m.get("location", ""),
            "summary_paragraphs": m.get("summary_paragraphs", []),
            "tags":    m.get("tags",    []),
            "dir":     web,
            "cover":   cover,
            "images":  gallery,
            "youtube_id": youtube_id(m.get("youtube", "")),
        })

    print(f"  → {len(projects)} Projekt(e) übernommen\n")
    return projects


def prepare_videos():
    """
    XR video showcase, independent of the projects above.
    Drop a text file into  data/videos/  — same format as a project's info.txt,
    but the important line is  YouTube: <link or ID> . No file, no section.
    """
    if not VIDEOS.exists():
        return []

    def key(x):
        stem = x.stem
        return (0, int(stem)) if stem.isdigit() else (1, stem.lower())

    videos = []
    for f in sorted(VIDEOS.glob("*.txt"), key=key):
        meta = parse_info_txt(f)
        yt = youtube_id(meta.get("youtube", ""))
        if not yt:
            print(f"  ! Video {f.name:<12} übersprungen — keine gültige YouTube-Angabe")
            continue
        videos.append({
            "slug":  f.stem,
            "title": meta.get("title", ""),
            "summary_paragraphs": meta.get("summary_paragraphs", []),
            "youtube_id": yt,
        })
        print(f"  · Video  {f.name:<12} {meta.get('title') or '(ohne Titel)'}")

    print(f"  → {len(videos)} Video(s) übernommen\n")
    return videos


def room_title(title):
    """
    A folder without an info.txt is called "1". On a card next to the number
    that is merely terse; floating a metre in front of someone's face it looks
    like a bug. Until the info.txt is filled in, say "Projekt 01".
    """
    return f"Projekt {int(title):02d}" if str(title).isdigit() else title


def picture(web_path, caption=""):
    """
    One image for the JavaScript side: the original, plus the .webp sibling
    where convert.py has written one. Paths stay relative to the site root;
    each page prefixes its own way back.
    """
    webp = (ROOT / web_path).with_suffix(".webp")
    return {
        "src":     web_path,
        "webp":    str(Path(web_path).with_suffix(".webp")).replace("\\", "/") if webp.exists() else "",
        "caption": caption,
    }


def gallery_payload(projects):
    """
    Everything the 3D room needs, as plain data. It lives one folder deep
    (projekte/index.html), so every path is given relative to the site root
    and the page prefixes it with "../" itself.
    A .webp sibling is offered where convert.py has written one — the room
    loads a lot of pictures at once, so the smaller file matters more here
    than anywhere else on the site.
    """
    return {
        "base": "../",
        "hint": "Scrollen dreht den Raum · Projekt anklicken",
        "projects": [
            {
                "slug":   p["slug"],
                "index":  i,
                "title":  room_title(p["title"]),
                "type":   p["type"],
                "client": p["client"],
                "year":   p["year"],
                "location": p["location"],
                "tags":   p["tags"],
                "text":   p["summary_paragraphs"],
                "cover":  picture(p["dir"] + p["cover"], room_title(p["title"])),
                "images": [picture(p["dir"] + im["file"], im["caption"]) for im in p["images"]],
            }
            for i, p in enumerate(projects, start=1)
        ],
    }


def preview_payload(projects):
    """
    The miniature of the room on the home page: nothing but the covers.
    It turns slowly and cannot be touched, so it needs no titles, no
    captions and no second-level images.
    """
    return {
        "base": "",
        "covers": [picture(p["dir"] + p["cover"], p["title"]) for p in projects],
    }


def write_page(env, template, out_rel, **ctx):
    """Render one template to <out_rel>/index.html (or index.html at the root)."""
    html = env.get_template(template).render(**ctx)
    out = ROOT / out_rel if out_rel else OUT
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(html, encoding="utf-8")
    return out


def write_sitemap(pages, base):
    """
    Only the pages that are actually meant to be found. A page carrying
    noindex — the legal pages, as long as their facts are missing — must
    not be announced here, or the sitemap and the page contradict
    each other.
    """
    listed = [p for p in pages if not p.get("noindex")]
    body = "\n".join(
        f"  <url>\n    <loc>{base}{p['path']}</loc>\n"
        f"    <changefreq>monthly</changefreq>\n"
        f"    <priority>{p.get('priority', '0.7')}</priority>\n  </url>"
        for p in listed
    )
    SITEMAP.write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{body}\n</urlset>\n",
        encoding="utf-8",
    )
    return listed


def build():
    env = Environment(
        loader=FileSystemLoader(TEMPLATES),
        autoescape=select_autoescape(["html"]),
        trim_blocks=True,
        lstrip_blocks=True,
    )
    # convert.py / optimize-jpgs.py write a .webp next to every .jpg; templates
    # use this to offer it via <picture>, falling back to the .jpg untouched
    # for any image that has no webp sibling yet.
    env.globals["has_webp"] = lambda web_path: (ROOT / web_path).with_suffix(".webp").exists()
    env.globals["room_title"] = room_title
    # Demo-Karten zeigen ein Bild nur, wenn es wirklich eines gibt —
    # ein kaputtes Bildsymbol ist schlechter als gar keines.
    env.globals["exists"] = lambda web_path: (ROOT / web_path).exists()

    site     = load("site.json")
    services = load("services.json")
    legal    = load("legal.json")
    projects = prepare_projects(load("projects.json"))
    videos   = prepare_videos()
    scroll   = load("scroll.json")

    # Sechs Stylesheets waren sechs blockierende Anfragen, und bei 170 ms
    # Umlaufzeit kostet jede davon spuerbar Zeit. Die Quellen bleiben
    # getrennt, damit sie bearbeitbar bleiben; der Browser bekommt eine
    # Datei. Die Reihenfolge ist die aus base.html und muss es bleiben:
    # spaetere Regeln ueberschreiben fruehere.
    TEILE = ['fonts', 'style', 'scroll', 'pieces', 'shell', 'villa']
    GEBAUT = ASSETS / 'css' / 'gebaut.css'
    stuecke = []
    for name in TEILE:
        datei = ASSETS / 'css' / (name + '.css')
        stuecke.append('/* --- ' + datei.name + ' --- */')
        stuecke.append(datei.read_text(encoding='utf-8'))
    GEBAUT.write_text(NEUZEILE.join(stuecke) + NEUZEILE, encoding='utf-8')

    # GitHub Pages serves assets with max-age=600, so without a changing query
    # a visitor keeps the old CSS and JS for ten minutes after a deploy — long
    # enough to look like the change never happened.
    stamp = int(max(
        (f.stat().st_mtime
         for f in (list(ASSETS.rglob("*.css")) + list(ASSETS.rglob("*.js"))
                   + list(ASSETS.rglob("*.glb")) + list(ASSETS.rglob("*.exr")))
         if f != GEBAUT),
        default=0,
    ))

    # Jede Rechtsseite hat ihren eigenen Schalter. Das Impressum kann
    # fertig sein, waehrend die Datenschutzerklaerung noch Angaben
    # braucht. `ready` bleibt als gemeinsamer Rueckfallwert gueltig.
    _recht = site.get("legal", {})
    _beide = bool(_recht.get("ready"))
    impressum_ready   = bool(_recht.get("impressum_ready", _beide))
    datenschutz_ready = bool(_recht.get("datenschutz_ready", _beide))
    legal_ready = impressum_ready and datenschutz_ready
    common = dict(asset_v=stamp, site=site, services=services,
                  projects=projects, videos=videos, year=date.today().year)

    pages = [
        dict(path="",            out="",                    template="index.html",
             priority="1.0", nav="",
             title=site["title"], description=site["description"],
             h1="neoKaizen Design — Software, XR und Visualisierung für Planung und Bau"),

        dict(path="software/",   out="software/index.html",  template="software.html",
             priority="0.9", nav="software/",
             title="Individuelle Software, Revit-Plugins & Automation | neoKaizen Design",
             description="Individuelle digitale Werkzeuge und BIM-Anwendungen zur Unterstützung "
                         "effizienterer Planungs- und Bauprozesse.",
             h1="Software, Revit-Plugins und Automation"),

        dict(path="xr/",         out="xr/index.html",        template="xr.html",
             priority="0.9", nav="xr/", story=True,
             title="Virtual, Augmented & Mixed Reality für Planung und Bau | neoKaizen Design",
             description="Individuelle immersive Anwendungen für Planung, Präsentation und "
                         "technische Arbeitsprozesse.",
             h1="Virtual, Augmented und Mixed Reality"),

        dict(path="beratung/",   out="beratung/index.html",  template="beratung.html",
             priority="0.9", nav="beratung/",
             title="Beratung & Prozessoptimierung für Planung und Bau | neoKaizen Design",
             description="Gemeinsam identifizieren wir zeitaufwendige Aufgaben in Ihren "
                         "Arbeitsprozessen und entwickeln passende technische Lösungsansätze.",
             h1="Beratung und Prozessoptimierung"),

        dict(path="visualisierung/", out="visualisierung/index.html",
             template="visualisierung.html",
             priority="0.9", nav="visualisierung/",
             title="Architekturvisualisierung & 3D-Animation | neoKaizen Design",
             description="3D-Modellierung, fotorealistische Bilder und Animation: Räume, Licht "
                         "und Materialien sichtbar machen, bevor gebaut wird.",
             h1="Architektur und Visualisierung"),

        # Der Projektraum wird weiter unten aus seiner eigenen Vorlage
        # gebaut, steht aber hier, damit er in der sitemap auftaucht.
        dict(path="projekte/",   out=None,                   template=None,
             priority="0.7", nav="visualisierung/",
             title="Projekte im Raum | neoKaizen Design",
             description="Ausgewählte Arbeiten als begehbarer Raum — am Rechner, am Handy und in VR."),

        dict(path="ueber-uns/",  out="ueber-uns/index.html",  template="ueber-uns.html",
             priority="0.6", nav="ueber-uns/",
             title="Über uns | neoKaizen Design",
             description="Ingenieurwissen aus dem Bauwesen, verbunden mit Softwareentwicklung, "
                         "immersiven Technologien und Visualisierung.",
             h1="Über neoKaizen Design"),

        dict(path="kontakt/",    out="kontakt/index.html",    template="kontakt.html",
             priority="0.8", nav="kontakt/",
             title="Kontakt & Projektanfrage | neoKaizen Design",
             description="Schreiben Sie uns, woran Sie arbeiten und wo es hakt – wir melden "
                         "uns per E-Mail zurück.",
             h1="Kontakt und Projektanfrage"),

        dict(path="impressum/",  out="impressum/index.html", template="legal.html", legal=True,
             nav=None, noindex=not impressum_ready, bereit=impressum_ready,
             title="Impressum | neoKaizen Design",
             description="Impressum und Anbieterkennzeichnung.",
             heading=legal["impressum"]["heading"], blocks=legal["impressum"]["blocks"]),

        dict(path="datenschutz/", out="datenschutz/index.html", template="legal.html", legal=True,
             nav=None, noindex=not datenschutz_ready, bereit=datenschutz_ready,
             title="Datenschutzerklärung | neoKaizen Design",
             description="Informationen zur Verarbeitung personenbezogener Daten auf dieser Website.",
             heading=legal["datenschutz"]["heading"], blocks=legal["datenschutz"]["blocks"]),
    ]

    built = 0
    for page in pages:
        if not page["template"]:
            continue
        # Eine Rechtsseite mit [ ]-Lücken darf nicht ins Netz. Solange
        # legal.ready false ist, entsteht sie gar nicht erst — und die
        # Fusszeile verlinkt sie auch nicht (siehe partials/footer.html).
        if page.get("legal") and not page.get("bereit", legal_ready):
            print(f"  · {page['path']:<14} uebersprungen — Angaben fehlen")
            continue
        write_page(env, page["template"], page["out"],
                   page=page, story=page.get("story", False),
                   scroll=scroll, preview=None, **common)
        built += 1
        print(f"  · {page['path'] or '/':<14} {page['out'] or 'index.html'}")

    # --- Projektraum: unveraendert, eigene Vorlage, eigener Pfad ---
    gallery = gallery_payload(projects)
    room = env.get_template("projekte.html").render(
        asset_v=stamp, site=site, projects=projects, gallery=gallery,
        year=date.today().year,
    )
    OUT_XR.parent.mkdir(exist_ok=True)
    OUT_XR.write_text(room, encoding="utf-8")

    listed = write_sitemap(pages, site["url"])
    shots = sum(len(p["images"]) for p in gallery["projects"])

    print(f"\nbuilt {built} Seite(n) + projekte/index.html")
    print(f"  Projektraum  —  {len(gallery['projects'])} Tafeln, {shots} Bilder")
    print(f"  sitemap.xml  —  {len(listed)} Adresse(n)")
    print(f"  Inhalte      —  {len(scroll['frames'])} Frames, {len(projects)} Projekte, "
          f"{len(videos)} Video(s), {len(services)} Leistungen")

    missing = [p["id"] for p in site.get("portals", []) if not p.get("motion")]
    if missing:
        print(f"\n  i  Noch ohne Bewegtbild (Standbild wird gezeigt): {', '.join(missing)}")
    if not legal_ready:
        fehlt = [n for n, ok in (("Impressum", impressum_ready),
                                 ("Datenschutz", datenschutz_ready)) if not ok]
        print("\n  !  " + " und ".join(fehlt) + " nicht veroeffentlicht.")
        print("     Wird nicht erzeugt, nicht verlinkt und fehlt in der")
        print("     sitemap, solange Angaben offen sind. Zum Freigeben:")
        print("     data/legal.json fuellen, dann in data/site.json den")
        print("     passenden Schalter auf true setzen.")


def watched_files():
    return (list(DATA.glob("*.json")) + list(TEMPLATES.rglob("*"))
            + list(IMG_ALT.rglob("*")) + list(VIDEOS.glob("*.txt")))


def watch():
    stamps = {}
    print("watching for changes … Ctrl-C to stop")
    while True:
        changed = False
        seen = set()
        for f in watched_files():
            if f.is_file():
                seen.add(f)
                m = f.stat().st_mtime
                if stamps.get(f) != m:
                    stamps[f] = m
                    changed = True
        for f in list(stamps):
            if f not in seen:
                del stamps[f]
                changed = True
        if changed:
            try:
                build()
            except Exception as e:
                print("  ✗ build failed:", e)
        time.sleep(1)


if __name__ == "__main__":
    build()
    if "--watch" in sys.argv:
        watch()
