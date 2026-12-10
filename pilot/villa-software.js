/* Die erste Tuer: Software & Tools.
 *
 * Der Export bringt eine Zuordnung jedes Netzes zu einer Bauteilgruppe mit
 * — wall, roof, slab, window, door, furniture, water, vegetation. Daraus
 * laesst sich der Bauteilfilter bauen, ohne irgendetwas zu erfinden: eine
 * Gruppe bleibt stehen, der Rest tritt als Huelle zurueck.
 *
 * Statt fuer jedes zurueckgetretene Netz ein eigenes Material zu klonen,
 * teilen sich alle ein einziges durchscheinendes. Das Original liegt
 * solange in userData und kommt unveraendert zurueck.
 */
import * as THREE from 'three';

const GRUPPEN = [
  { id: null,        label: 'Alles' },
  { id: 'wall',      label: 'Wände' },
  { id: 'roof',      label: 'Dach' },
  { id: 'slab',      label: 'Decken' },
  { id: 'window',    label: 'Öffnungen', auch: ['door'] },
  { id: 'furniture', label: 'Einrichtung' },
];

export class Bauteilfilter {
  constructor({ scene, zuordnung, wurzel }) {
    this.scene = scene;
    this.wurzel = wurzel || document.body;

    // Die Namen aus dem glTF kommen mit Unterstrichen an, in den Metadaten
    // stehen sie mit Leerzeichen. Beide Schreibweisen zeigen auf dieselbe
    // Gruppe, sonst faellt die halbe Einrichtung durch das Raster.
    this.gruppeVon = new Map();
    for (const [name, gruppe] of Object.entries(zuordnung || {})) {
      this.gruppeVon.set(name, gruppe);
      this.gruppeVon.set(name.replace(/[ .]/g, '_'), gruppe);
    }

    this.huelle = new THREE.MeshStandardMaterial({
      color: 0x8d949c, roughness: .9, metalness: 0,
      transparent: true, opacity: .14, depthWrite: false,
    });

    this.netze = [];
    scene.traverse(o => {
      if (!o.isMesh || !o.material) return;
      const g = this.gruppeVon.get(o.name);
      if (!g) return;                       // Gelaende, Baeume, Berge
      o.userData.gruppe = g;
      this.netze.push(o);
    });

    this.#oberflaeche();
    this.aktiv = false;
  }

  #oberflaeche() {
    const d = document.createElement('div');
    d.className = 'sw-regler';
    d.innerHTML = `<label><span>Bauteilgruppe</span>
      <input type="range" min="0" max="${GRUPPEN.length - 1}" step="1" value="0">
      <em class="sw-wert">Alles</em></label>`;
    this.wurzel.appendChild(d);
    this.schicht = d;
    this.regler = d.querySelector('input');
    this.wert = d.querySelector('.sw-wert');
    this.regler.addEventListener('input', () => this.#setzen(+this.regler.value));
  }

  #setzen(i) {
    const g = GRUPPEN[Math.max(0, Math.min(GRUPPEN.length - 1, i))];
    this.wert.textContent = g.label;
    const behalten = g.id === null ? null : new Set([g.id, ...(g.auch || [])]);

    let hervor = 0;
    for (const o of this.netze) {
      const bleibt = !behalten || behalten.has(o.userData.gruppe);
      if (bleibt) {
        if (o.userData.echt) { o.material = o.userData.echt; o.userData.echt = null; }
        hervor++;
      } else if (!o.userData.echt) {
        o.userData.echt = o.material;
        o.material = this.huelle;
      }
    }
    return hervor;
  }

  starten() { this.aktiv = true; this.schicht.classList.add('an'); this.#setzen(+this.regler.value); }

  beenden() {
    this.aktiv = false;
    this.schicht.classList.remove('an');
    this.regler.value = 0;
    this.#setzen(0);          // alles zurueck, nichts bleibt durchscheinend
  }

  /* Wie viele Netze haengen ueberhaupt an einer Gruppe? Zum Nachpruefen. */
  bestand() {
    const z = {};
    for (const o of this.netze) z[o.userData.gruppe] = (z[o.userData.gruppe] || 0) + 1;
    return z;
  }
}
