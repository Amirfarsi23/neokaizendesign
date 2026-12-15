/* Die vier Beratungsschritte.
 *
 * Jeder ist ein Zustand desselben Hauses: der Ort vor dem Bau, die
 * Bauteile, die Varianten, das fertige Haus. Die Szene stellt dafür
 * window.__villa bereit; fehlt sie, klappen die Texte trotzdem auf und zu.
 */

const SCHRITTE = [
  // Ort vor dem Bau: weit weg, das Haus als Hülle.
  { auge: [-26, 19, 38], ziel: [6, 1, 2],     gruppe: 'nichts', licht: 1 },
  // Bauteile: der Filter auf die Decken.
  { auge: [-12, 13, 25], ziel: [9, 2, 0],     gruppe: 'slab',   licht: 1 },
  // Varianten: nah an die Fassade.
  { auge: [2, 4.5, 17],  ziel: [10, 2.2, 0],  gruppe: null,     licht: 1 },
  // Fertig: Abend, die Innenlichter tragen.
  { auge: [-15.5, 9, 26], ziel: [9, 2, 0],    gruppe: null,     licht: 0.18 },
];

const knoepfe = [...document.querySelectorAll('[data-schritt]')];

function zuklappen() {
  for (const b of knoepfe) b.setAttribute('aria-expanded', 'false');
}

for (const b of knoepfe) {
  b.addEventListener('click', () => {
    const offen = b.getAttribute('aria-expanded') === 'true';
    zuklappen();
    if (offen) { window.__villa?.zuruecksetzen?.(); return; }
    b.setAttribute('aria-expanded', 'true');
    window.__villa?.schritt?.(+b.dataset.schritt, SCHRITTE[+b.dataset.schritt]);
  });
}

// Wer eine der drei Türen öffnet, bekommt das ganze Haus zurück — dann darf
// hier kein Schritt mehr als offen dastehen.
document.getElementById('villa-hero')
  ?.addEventListener('villa-schritte-schliessen', zuklappen);

// Am Zeiger genügt Darüberfahren; am Finger bleibt es beim Antippen.
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const feld = document.querySelector('.hero-schritte');
  for (const b of knoepfe) {
    b.addEventListener('pointerenter', () => {
      zuklappen();
      b.setAttribute('aria-expanded', 'true');
      window.__villa?.schritt?.(+b.dataset.schritt, SCHRITTE[+b.dataset.schritt]);
    });
  }
  feld?.addEventListener('pointerleave', () => {
    zuklappen();
    window.__villa?.zuruecksetzen?.();
  });
}
