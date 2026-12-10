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

/* Nur die Gruppen, die sich auch lesen lassen. Waende und Dach waren mit
 * 13 und 5 Netzen ueber das ganze Haus verstreut — da blieb nichts stehen,
 * woran das Auge sich halten konnte. Diese drei sind zusammenhaengend und
 * gross genug: 13 Decken, 18 Oeffnungen, 36 Einrichtungsteile. */
const GRUPPEN = [
  { id: null,        label: 'Alles' },
  { id: 'slab',      label: 'Decken',      ifc: 'IfcSlab' },
  { id: 'window',    label: 'Öffnungen',   ifc: 'IfcWindow · IfcDoor', auch: ['door'] },
  { id: 'furniture', label: 'Einrichtung', ifc: 'IfcFurnishingElement' },
];

/* Die Notizen aus dem urspruenglichen Piloten, mit seinen eigenen
 * Beispieltexten. Sie zeigen, was das Werkzeug auf der Baustelle kann —
 * aufgenommen oder gespeichert wird hier nichts, und das steht auch da. */
const SYMBOLE = {
  camera: '<rect x="2" y="4" width="12" height="9" rx="2"/><circle cx="8" cy="8.5" r="2.5"/><path d="m5 4 1-2h4l1 2"/>',
  mic:    '<rect x="6" y="1" width="4" height="9" rx="2"/><path d="M3 7a5 5 0 0 0 10 0M8 12v3M5 15h6"/>',
  text:   '<path d="M3 2h10v12H3zM5 5h6M5 8h6M5 11h4"/>',
  file:   '<path d="M3 2h6l4 4v8H3zM9 2v4h4"/>',
};
const NOTIZEN = [
  { id: 'photo', symbol: 'camera', name: 'Foto',       text: 'Beispiel: Fensteranschluss fotografieren.' },
  { id: 'voice', symbol: 'mic',    name: 'Sprachnotiz', text: 'Beispiel: Montagehinweis als Sprachnotiz.' },
  { id: 'text',  symbol: 'text',   name: 'Textnotiz',  text: 'Beispiel: Anschlussfuge vor Abnahme prüfen.' },
  { id: 'file',  symbol: 'file',   name: 'Datei',      text: 'Beispiel: Technisches Datenblatt verknüpfen.' },
];

/* Materialvarianten — das zweite Werkzeug aus dem urspruenglichen Piloten.
 * Getauscht wird die Textur selbst, nicht nur ein Farbton: der dreifach
 * projizierte Shader liest sie ueber `map`, also genuegt es, dort ein
 * anderes Bild einzuhaengen. Der Massstab bleibt, wie er ist. */
const VARIANTEN = [
  { label: 'Eiche, sägerau',  bild: '/assets/villa/texturen/holz.jpg',
    farbe: 0xffffff, rau: .60 },
  { label: 'Nussbaum geölt',  bild: '/tools/eicha-kuchl/assets/textures/wood/walnut-veneer.jpg',
    farbe: 0xb98f63, rau: .42 },
  { label: 'Faserzement',     bild: '/tools/gartenplaner/tex/grey_cartago_03_diff_1k.jpg',
    farbe: 0x8d9095, rau: .72 },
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
      <input type="range" min="0" max="${GRUPPEN.length - 1}" step="1" value="0"
             data-werkzeug="filter">
      <em class="sw-wert" data-fuer="filter">Alles</em></label>
      <label><span>Material Fassade</span>
      <input type="range" min="0" max="${VARIANTEN.length - 1}" step="1" value="0"
             data-werkzeug="material">
      <em class="sw-wert" data-fuer="material">${VARIANTEN[0].label}</em></label>
      <div class="sw-notizen">
        <span>Notizen</span>
        <div class="sw-knoepfe">${NOTIZEN.map(n => `
          <button type="button" data-notiz="${n.id}" aria-pressed="false"
                  title="${n.name}" aria-label="${n.name}">
            <svg viewBox="0 0 16 16" width="15" height="15" fill="none"
                 stroke="currentColor" stroke-width="1.3" stroke-linecap="round"
                 stroke-linejoin="round" aria-hidden="true">${SYMBOLE[n.symbol]}</svg>
          </button>`).join('')}</div>
        <em class="sw-notiztext">Beispielnotiz, ohne Aufnahme oder Speicherung.</em>
      </div>`;
    this.wurzel.appendChild(d);
    this.schicht = d;
    this.regler = d.querySelector('[data-werkzeug=filter]');
    this.wert = d.querySelector('[data-fuer=filter]');
    this.matRegler = d.querySelector('[data-werkzeug=material]');
    this.matWert = d.querySelector('[data-fuer=material]');
    this.regler.addEventListener('input', () => this.#setzen(+this.regler.value));
    this.matRegler.addEventListener('input', () => this.variante(+this.matRegler.value));

    this.notizText = d.querySelector('.sw-notiztext');
    d.querySelector('.sw-knoepfe').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-notiz]');
      if (!b) return;
      const n = NOTIZEN.find(x => x.id === b.dataset.notiz);
      for (const k of d.querySelectorAll('[data-notiz]'))
        k.setAttribute('aria-pressed', String(k === b));
      // Es wird nichts aufgenommen. Gezeigt wird, was dort stuende.
      this.notizText.textContent = n.text;
    });
  }

  #setzen(i) {
    const g = GRUPPEN[Math.max(0, Math.min(GRUPPEN.length - 1, i))];
    // Neben der Gruppe steht ihre IFC-Klasse: das ist es, was in einer
    // IFC-Datei an dieser Stelle steht, und der Pfeil sagt, wohin das geht.
    this.wert.innerHTML = g.ifc
      ? `${g.label} <i aria-hidden="true">→</i> <b>${g.ifc}</b>`
      : g.label;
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

  /* Die Fassadenmaterialien, von aussen gesetzt: nur die Zuordnung weiss,
   * welche das sind. */
  fassade(liste) {
    this.fassadenMat = liste;
    for (const m of liste) m.userData.urBild = m.map;
    return liste.length;
  }

  variante(i) {
    const v = VARIANTEN[Math.max(0, Math.min(VARIANTEN.length - 1, i))];
    this.matWert.textContent = v.label;
    if (!this.fassadenMat) return 0;
    for (const m of this.fassadenMat) {
      if (i === 0 && m.userData.urBild) { m.map = m.userData.urBild; }
      else {
        const t = (this.bilder ||= new Map());
        if (!t.has(v.bild)) {
          const neu = new THREE.TextureLoader().load(v.bild);
          neu.wrapS = neu.wrapT = THREE.RepeatWrapping;
          neu.colorSpace = THREE.SRGBColorSpace;
          neu.anisotropy = 8;
          t.set(v.bild, neu);
        }
        m.map = t.get(v.bild);
      }
      m.color.setHex(v.farbe);
      m.roughness = v.rau;
      m.needsUpdate = true;
    }
    return this.fassadenMat.length;
  }

  starten() {
    this.aktiv = true; this.schicht.classList.add('an');
    this.#setzen(+this.regler.value);
    this.variante(+this.matRegler.value);
  }

  beenden() {
    this.aktiv = false;
    this.schicht.classList.remove('an');
    this.regler.value = 0;
    this.#setzen(0);          // alles zurueck, nichts bleibt durchscheinend
    this.matRegler.value = 0;
    this.variante(0);         // und die Fassade so, wie sie gebaut ist
  }

  /* Wie viele Netze haengen ueberhaupt an einer Gruppe? Zum Nachpruefen. */
  bestand() {
    const z = {};
    for (const o of this.netze) z[o.userData.gruppe] = (z[o.userData.gruppe] || 0) + 1;
    return z;
  }
}
