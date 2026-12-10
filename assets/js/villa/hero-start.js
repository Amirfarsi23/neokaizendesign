/* Verbindet die Bedienung der Startseite mit der Villa.
 *
 * Geladen wird erst, wenn der Kopf wirklich im Bild ist — acht Megabyte
 * gehören nicht in den ersten Augenblick eines Seitenaufrufs. Bis dahin
 * steht das Standbild, und wenn das Laden scheitert, bleibt es stehen.
 *
 * Zeiger und Finger werden verschieden behandelt. Ein Zeiger darf
 * schweben: darüberfahren zeigt, Wegfahren nimmt zurück. Ein Finger
 * kennt kein Schweben — dort schaltet die erste Berührung den Zustand
 * ein und die zweite folgt dem Link.
 */

const kopf = document.getElementById('villa-hero');
if (kopf) starte();

async function starte() {
  const tueren = [...kopf.querySelectorAll('[data-tuer]')];
  const schritte = [...kopf.querySelectorAll('[data-schritt]')];
  const zeiger = matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Die Schritte sind auch ohne Villa zu gebrauchen: auf- und zuklappen
  // kostet nichts und funktioniert, bevor irgendetwas geladen ist.
  for (const b of schritte) {
    b.addEventListener('click', (e) => {
      const offen = b.getAttribute('aria-expanded') === 'true';
      for (const a of schritte) a.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-expanded', String(!offen));
      if (!offen) szene?.schritt(+b.dataset.schritt);
      else szene?.zuruecksetzen();
      e.preventDefault();
    });
  }

  let szene = null;

  // Erst laden, wenn der Kopf zu sehen ist.
  await new Promise((fertig) => {
    const w = new IntersectionObserver((e) => {
      if (e.some(x => x.isIntersecting)) { w.disconnect(); fertig(); }
    }, { rootMargin: '200px' });
    w.observe(kopf);
  });

  try {
    // Die eigene Versionsnummer weitergeben. hero.js wird dynamisch
    // geladen und traegt sonst keine — der Browser liefert dann ewig
    // die Fassung von damals.
    const v = new URL(import.meta.url).searchParams.get('v') || '';
    const { villaHero } = await import('./hero.js' + (v ? '?v=' + v : ''));
    szene = await villaHero(kopf);
  } catch (e) {
    // Kein WebGL, kein Netz, kein Speicher: das Standbild trägt die Seite.
    console.warn('Villa nicht geladen:', e);
    kopf.dataset.fehler = e.message || String(e);
    kopf.classList.add('villa-ohne');
    return;
  }
  if (!szene) { kopf.classList.add('villa-ohne'); return; }
  window.__villa = szene;      // zum Nachmessen im Browser

  // ---- Die drei Türen ----
  let gewaehlt = null;
  for (const a of tueren) {
    const zeigen = () => {
      if (gewaehlt === a) return;
      gewaehlt = a;
      kopf.classList.add('tuer-aktiv');
      for (const b of tueren) b.classList.toggle('ist-aktiv', b === a);
      szene.tuer(a.dataset.tuer);
    };
    const zurueck = () => {
      gewaehlt = null;
      kopf.classList.remove('tuer-aktiv');
      for (const b of tueren) b.classList.remove('ist-aktiv');
      szene.ruhe();
    };

    if (zeiger) {
      a.addEventListener('pointerenter', zeigen);
      a.addEventListener('focus', zeigen);
      a.addEventListener('pointerleave', zurueck);
      a.addEventListener('blur', zurueck);
    } else {
      // Ohne Schweben: erst zeigen, dann erst gehen.
      a.addEventListener('click', (e) => {
        if (gewaehlt !== a) { e.preventDefault(); zeigen(); }
      });
    }
  }

  // ---- Die vier Schritte am Zeiger ----
  if (zeiger) {
    for (const b of schritte) {
      b.addEventListener('pointerenter', () => {
        for (const a of schritte) a.setAttribute('aria-expanded', String(a === b));
        szene.schritt(+b.dataset.schritt);
      });
    }
    kopf.querySelector('.hero-schritte')?.addEventListener('pointerleave', () => {
      for (const a of schritte) a.setAttribute('aria-expanded', 'false');
      szene.zuruecksetzen();
    });
  }
}
