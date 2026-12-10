/* Die dritte Tuer: VR und Mixed Reality, in derselben Villa.
 *
 * Ablauf, ohne Schnitt und ohne zweite Szene:
 *   1 Anflug   — die Kamera sinkt aus der Vogelschau auf Augenhoehe 1,70 m
 *                vor der Glasfront und geht dabei ein Stueck vor.
 *   2 Brille   — eine Maske legt sich ueber das Bild wie der Blick durch ein
 *                Headset. Zwei Regler bleiben bedienbar: Tag/Nacht und die
 *                Fassade.
 *   3 Tablet   — die Maske weicht einem Tablet in einer Hand. Durch seinen
 *                Ausschnitt stehen Hinweise an den Bauteilen, draussen nicht.
 *
 * Die Hoehe 1,70 ist der Boden der Terrasse plus Augenhoehe; die Terrasse
 * liegt auf y = 0, die Glasfront bei z = -2.
 */
import * as THREE from 'three';

const AUGENHOEHE  = 1.70;
const START_Z     = 5.6;    // wo der Betrachter auftaucht
const ENDE_Z      = 2.9;    // wohin er vorgeht
const STAND_X     = 10.0;   // mittig vor der Glasfront (x 6.4 bis 13.9)
const BLICK       = new THREE.Vector3(10.0, 1.55, -4.2);
const ANFLUG_S    = 2.8;
const VORGEHEN_S  = 9.0;

const glatt = (t) => t * t * (3 - 2 * t);
const spann = (t) => Math.max(0, Math.min(1, t));

export class XrSzene {
  constructor({ scene, kamera, renderer, himmel, steuerung, wurzel }) {
    Object.assign(this, { scene, kamera, renderer, himmel, steuerung });
    this.wurzel = wurzel || document.body;

    // Die zwoelf Innenlichter liegen schon in der Szene. Nachts tragen sie
    // das Bild, tagsueber waeren sie nur Aufhellung — darum merken wir uns
    // ihre volle Staerke und fahren sie mit dem Regler.
    this.innen = [];
    scene.traverse(o => { if (o.isPointLight) { o.userData.voll = o.intensity; this.innen.push(o); } });
    this.sonne = scene.getObjectByName('NK_Sun');
    this.sonneVoll = this.sonne ? this.sonne.intensity : 2.25;
    this.umgebungVoll = scene.environmentIntensity ?? 1;

    this.tag = 1;      // 1 = Tag, 0 = Nacht
    this.fassade = 0;  // 0 = Eiche, 1 = Anthrazit
    this.laufzeit = 0;
    this.phase = 'aus';
    this.#oberflaeche();
  }

  /* ---------- Bedienoberflaeche ---------- */

  #oberflaeche() {
    const h = document.createElement('div');
    h.className = 'xr-schicht';
    h.innerHTML = `
      <svg class="xr-brille" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <mask id="xr-maske">
            <rect width="100" height="100" fill="white"/>
            <rect x="7" y="9" width="86" height="82" rx="26" ry="30" fill="black"/>
          </mask>
          <filter id="xr-weich"><feGaussianBlur stdDeviation="1.4"/></filter>
        </defs>
        <rect width="100" height="100" fill="#05070a" mask="url(#xr-maske)" filter="url(#xr-weich)"/>
      </svg>

      <svg class="xr-tablet" viewBox="0 0 1000 640" aria-hidden="true">
        <defs>
          <mask id="xr-tabmaske">
            <rect width="1000" height="640" fill="white"/>
            <rect x="238" y="96" width="524" height="392" rx="12" fill="black"/>
          </mask>
        </defs>
        <rect width="1000" height="640" fill="#05070acc" mask="url(#xr-tabmaske)"/>
        <rect x="224" y="82" width="552" height="420" rx="26" fill="none"
              stroke="#1b1f24" stroke-width="22"/>
        <rect x="224" y="82" width="552" height="420" rx="26" fill="none"
              stroke="#454c54" stroke-width="2.5"/>
        <circle cx="500" cy="96" r="3.4" fill="#2b3138"/>
        <!-- Eine Hand, die das Tablet an der unteren Ecke haelt. Nur eine
             Silhouette: sie soll den Massstab geben, nicht auffallen. -->
        <path class="xr-hand" d="M232 470
          c-14 4 -26 14 -34 27 -7 11 -11 24 -12 37 l0 106 150 0 0 -74
          c0 -16 -5 -31 -15 -43 l-18 -22 44 10 c9 2 17 -4 18 -13 1 -9 -5 -17 -14 -19
          l-62 -14 -25 -6 c-10 -2 -21 -2 -32 11z" fill="#20242a"/>
        <path d="M232 470 c-14 4 -26 14 -34 27" fill="none" stroke="#3a4048" stroke-width="2"/>
      </svg>

      <div class="xr-hinweise" aria-hidden="true"></div>

      <div class="xr-regler">
        <label><span>Tageszeit</span>
          <input type="range" min="0" max="100" value="100" data-was="tag">
          <em class="xr-wert">Tag</em></label>
        <label><span>Fassade</span>
          <input type="range" min="0" max="100" value="0" data-was="fassade">
          <em class="xr-wert">Eiche</em></label>
        <button class="xr-weiter" type="button">Mit dem Tablet ansehen</button>
      </div>`;
    this.wurzel.appendChild(h);
    this.schicht = h;
    this.hinweise = h.querySelector('.xr-hinweise');

    for (const r of h.querySelectorAll('input[type=range]')) {
      r.addEventListener('input', () => {
        const v = r.value / 100, wert = r.parentElement.querySelector('.xr-wert');
        if (r.dataset.was === 'tag') {
          this.tag = v;
          wert.textContent = v > .72 ? 'Tag' : v > .35 ? 'Dämmerung' : 'Nacht';
          this.#lichtSetzen();
        } else {
          this.fassade = v;
          wert.textContent = v < .5 ? 'Eiche' : 'Anthrazit';
          this.#fassadeSetzen();
        }
      });
    }
    h.querySelector('.xr-weiter').addEventListener('click', () => this.tabletZeigen());
  }

  /* ---------- Die beiden Regler ---------- */

  #lichtSetzen() {
    const t = glatt(this.tag);
    // Die Sonne faellt fast auf null und sinkt zugleich zum Horizont, sonst
    // steht nachts eine helle Scheibe am dunklen Himmel.
    if (this.sonne) this.sonne.intensity = this.sonneVoll * (0.02 + 0.98 * t);
    this.scene.environmentIntensity = this.umgebungVoll * (0.06 + 0.94 * t);
    // Innen andersherum: je dunkler draussen, desto mehr tragen sie.
    for (const l of this.innen) l.intensity = l.userData.voll * (1.25 - 0.95 * t);

    if (this.himmel) {
      const u = this.himmel.material.uniforms;
      u.turbidity.value   = 2.2 + 8 * (1 - t);
      u.rayleigh.value    = 1.1 * (0.12 + 0.88 * t);
      u.mieCoefficient.value = 0.004 + 0.02 * (1 - t);
      // Sonnenstand absenken, damit die Farbe des Himmels mitgeht.
      const r = this.sonnenRichtung ||= u.sunPosition.value.clone();
      u.sunPosition.value.copy(r).setY(r.y * (t * 1.25 - 0.22)).normalize();
    }
    this.renderer.toneMappingExposure = 0.55 * (0.62 + 0.38 * t);
  }

  #fassadeSetzen() {
    if (!this.fassadenMat) return;
    const t = glatt(this.fassade);
    for (const m of this.fassadenMat) {
      // Zwischen Eiche und Anthrazit wird die Grundfarbe gemischt und die
      // Rauheit mit ihr; eine zweite Textur waere ein zweiter Shader.
      m.color.copy(m.userData.eiche).lerp(m.userData.anthrazit, t);
      m.roughness = 0.6 + 0.16 * t;
    }
  }

  /* Welche Materialien gehoeren zur Fassade? Von aussen gesetzt, weil nur
   * die Materialzuordnung das weiss. */
  fassadenMaterialien(liste) {
    this.fassadenMat = liste;
    for (const m of liste) {
      m.userData.eiche = m.color.clone();
      m.userData.anthrazit = new THREE.Color(0x3b3f45);
    }
  }

  /* ---------- Hinweise, die nur durch das Tablet zu sehen sind ---------- */

  hinweisePunkte(punkte) { this.punkte = punkte; }

  #hinweiseZeichnen() {
    if (!this.punkte || this.phase !== 'tablet') { this.hinweise.innerHTML = ''; return; }
    if (this.hinweise.childElementCount !== this.punkte.length) {
      this.hinweise.innerHTML = this.punkte
        .map(p => `<b class="xr-hinweis"><i></i>${p.text}</b>`).join('');
    }
    const b = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector3();
    this.punkte.forEach((p, i) => {
      v.copy(p.ort).project(this.kamera);
      const el = this.hinweise.children[i];
      // Der Ausschnitt des Tablets im Markup ist 524 von 1000 breit und
      // 392 von 640 hoch, also 0.52 und 0.61 der Flaeche — in
      // Projektionskoordinaten die Haelfte davon, minus ein Rand,
      // damit kein Hinweis halb unter der Fassung klebt.
      const drin = v.z < 1 && Math.abs(v.x) < .25 && Math.abs(v.y) < .29;
      el.style.opacity = drin ? '1' : '0';
      el.style.transform =
        `translate(${(v.x * .5 + .5) * b.width}px, ${(-v.y * .5 + .5) * b.height}px)`;
    });
  }

  /* ---------- Ablauf ---------- */

  starten() {
    this.phase = 'anflug';
    this.laufzeit = 0;
    this.vonOrt = this.kamera.position.clone();
    this.vonZiel = this.steuerung ? this.steuerung.target.clone() : BLICK.clone();
    this.schicht.classList.add('an');
    this.schicht.classList.remove('tablet');
    return this;
  }

  tabletZeigen() {
    if (this.phase === 'aus') return;
    this.phase = 'tablet';
    this.schicht.classList.add('tablet');
  }

  beenden() {
    this.phase = 'aus';
    this.schicht.classList.remove('an', 'tablet');
    this.hinweise.innerHTML = '';
    // Alles zurueck auf Tag, sonst bleibt die Szene dunkel zurueck.
    this.tag = 1; this.#lichtSetzen();
    for (const r of this.schicht.querySelectorAll('input[type=range]'))
      if (r.dataset.was === 'tag') r.value = 100;
  }

  /* Jeden Bildschritt aufrufen. Gibt true zurueck, solange die Kamera
   * gefuehrt wird — dann soll der Ruhepfad sie nicht anfassen. */
  schritt(dt) {
    if (this.phase === 'aus') return false;
    this.laufzeit += dt;

    if (this.phase === 'anflug') {
      const t = glatt(spann(this.laufzeit / ANFLUG_S));
      this.kamera.position.lerpVectors(
        this.vonOrt, new THREE.Vector3(STAND_X, AUGENHOEHE, START_Z), t);
      const z = this.hilfsZiel ||= new THREE.Vector3();
      z.lerpVectors(this.vonZiel, BLICK, t);
      this.kamera.lookAt(z);
      if (this.steuerung) this.steuerung.target.copy(z);
      if (t >= 1) { this.phase = 'brille'; this.laufzeit = 0; }
      return true;
    }

    // In Brille und Tablet geht der Betrachter langsam weiter nach vorn.
    const t = glatt(spann(this.laufzeit / VORGEHEN_S));
    this.kamera.position.set(STAND_X, AUGENHOEHE, START_Z + (ENDE_Z - START_Z) * t);
    this.kamera.lookAt(BLICK);
    if (this.steuerung) this.steuerung.target.copy(BLICK);
    this.#hinweiseZeichnen();
    return true;
  }
}
