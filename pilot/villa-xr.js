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

// Der Blick geht ueber den Garten zum Haus, nicht in den Innenraum: dort
// gibt es weder Moebel noch Materialien, und ein leerer Raum ist nichts,
// was man jemandem zeigt. Der Standpunkt liegt auf der Terrasse beim
// Becken, das Haus mit Essplatz und Deck im Bild.
const START = new THREE.Vector3(19.4, 1.70, 11.6);
const ENDE  = new THREE.Vector3(16.6, 1.70,  8.9);
const BLICK = new THREE.Vector3(10.4, 1.55,  1.1);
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
          <!-- Keine Maske mehr: eine Maske hat eine Kante, und genau die
               war als Linie zu sehen. Ein Verlauf laeuft stattdessen von
               aussen nach innen aus und hoert nirgends auf. -->
          <radialGradient id="xr-verlauf" cx="50%" cy="50%" r="72%">
            <stop offset="0%"  stop-color="#04060a" stop-opacity="0"/>
            <stop offset="42%" stop-color="#04060a" stop-opacity="0"/>
            <stop offset="58%" stop-color="#04060a" stop-opacity=".16"/>
            <stop offset="72%" stop-color="#04060a" stop-opacity=".52"/>
            <stop offset="85%" stop-color="#04060a" stop-opacity=".85"/>
            <stop offset="100%" stop-color="#04060a" stop-opacity="1"/>
          </radialGradient>
        </defs>
        <rect width="100" height="100" fill="url(#xr-verlauf)"/>
      </svg>

      <svg class="xr-tablet" viewBox="0 0 1000 640" aria-hidden="true">
        <defs>
        </defs>
        <rect x="224" y="82" width="552" height="420" rx="26" fill="none"
              stroke="#1b1f24" stroke-width="22"/>
        <rect x="224" y="82" width="552" height="420" rx="26" fill="none"
              stroke="#454c54" stroke-width="2.5"/>
        <circle cx="500" cy="96" r="3.4" fill="#2b3138"/>
        <rect class="xr-schirm" x="238" y="96" width="524" height="392"
              rx="12" fill="none" stroke="none"/>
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
        <label><span>Jahreszeit</span>
          <input type="range" min="0" max="100" value="0" data-was="schnee">
          <em class="xr-wert">Sommer</em></label>
        <label class="xr-nur-tablet"><span>Esstisch</span>
          <input type="range" min="0" max="100" value="0" data-was="tisch">
          <em class="xr-wert">Wie gebaut</em></label>
        <button class="xr-weiter" type="button">Mit dem Tablet ansehen</button>
      </div>`;
    this.wurzel.appendChild(h);
    this.schicht = h;
    this.hinweise = h.querySelector('.xr-hinweise');
    this.schirm = h.querySelector('.xr-schirm');
    this.tisch = 0;

    for (const r of h.querySelectorAll('input[type=range]')) {
      r.addEventListener('input', () => {
        const v = r.value / 100, wert = r.parentElement.querySelector('.xr-wert');
        if (r.dataset.was === 'tag') {
          this.tag = v;
          wert.textContent = v > .72 ? 'Tag' : v > .35 ? 'Dämmerung' : 'Nacht';
          this.#lichtSetzen();
        } else if (r.dataset.was === 'fassade') {
          this.fassade = v;
          wert.textContent = v < .5 ? 'Eiche' : 'Anthrazit';
          this.#fassadeSetzen();
        } else if (r.dataset.was === 'schnee') {
          this.winter = v;
          wert.textContent = v < .12 ? 'Sommer' : v < .62 ? 'Erster Schnee' : 'Winter';
          this.schneeSetzen?.(v);
        } else {
          // Dieser Regler wirkt nur hinter dem Schirm des Tablets.
          this.tisch = v;
          wert.textContent = v < .5 ? 'Wie gebaut' : 'Gartenplaner';
          this.#tischSetzen();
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

  /* ---------- Was nur im Tablet gilt ----------
   *
   * Das Tablet soll eine andere Fassung derselben Villa zeigen, nicht das
   * Projekt umbauen. Darum wird die Szene zweimal gezeichnet: einmal ganz,
   * wie sie gebaut ist, und danach ein zweites Mal, auf das Rechteck des
   * Schirms beschnitten, mit den Austauschteilen an Stelle der echten.
   * Der Blickwinkel bleibt dabei derselbe — geschnitten wird nur, wohin
   * die Bildpunkte fallen duerfen, nicht wie projiziert wird.
   */

  tischModelle(wieGebaut, alternativ) {
    this.tischAlt = wieGebaut;      // Liste von Objekten der Villa
    this.tischNeu = alternativ;     // das Modell aus dem Gartenplaner
    if (alternativ) { alternativ.visible = false; this.scene.add(alternativ); }
    this.#tischSetzen();
  }

  #tischSetzen() {
    // Sichtbar wird erst im zweiten Durchgang umgeschaltet; hier steht nur,
    // welche Fassung dort gelten soll.
    this.tischNeuZeigen = this.tisch >= .5;
    const wert = this.schicht.querySelector('[data-was=tisch]')
      ?.parentElement.querySelector('.xr-wert');
    if (wert) wert.textContent = this.tischNeuZeigen ? 'Gartenplaner' : 'Wie gebaut';
  }

  /* Das Rechteck des Schirms in Bildpunkten des Zeichenbereichs, von unten
   * gerechnet — so will es WebGL. */
  #schirmRechteck() {
    const a = this.schirm.getBoundingClientRect();
    const b = this.renderer.domElement.getBoundingClientRect();
    const v = this.renderer.getPixelRatio();
    return {
      x: Math.round((a.left - b.left) * v),
      y: Math.round((b.bottom - a.bottom) * v),
      w: Math.round(a.width * v),
      h: Math.round(a.height * v),
    };
  }

  /* Nach dem gewoehnlichen Bild aufrufen. Zeichnet den Ausschnitt neu. */
  tabletDurchgang() {
    if (this.phase !== 'tablet' || !this.tischNeu) return false;
    const r = this.#schirmRechteck();
    if (r.w < 4 || r.h < 4) return false;

    const anAus = (liste, sicht) => liste.forEach(o => { o.visible = sicht; });
    anAus(this.tischAlt, !this.tischNeuZeigen);
    this.tischNeu.visible = this.tischNeuZeigen;

    this.renderer.setScissorTest(true);
    this.renderer.setScissor(r.x, r.y, r.w, r.h);
    // render() loescht innerhalb der Schere, also ersetzt der zweite
    // Durchgang den Ausschnitt vollstaendig.
    this.renderer.render(this.scene, this.kamera);
    this.renderer.setScissorTest(false);

    // Fuer das naechste gewoehnliche Bild wieder herstellen.
    anAus(this.tischAlt, true);
    this.tischNeu.visible = false;
    return true;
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
        this.vonOrt, START, t);
      const z = this.hilfsZiel ||= new THREE.Vector3();
      z.lerpVectors(this.vonZiel, BLICK, t);
      this.kamera.lookAt(z);
      if (this.steuerung) this.steuerung.target.copy(z);
      if (t >= 1) { this.phase = 'brille'; this.laufzeit = 0; }
      return true;
    }

    // In Brille und Tablet geht der Betrachter langsam weiter nach vorn.
    const t = glatt(spann(this.laufzeit / VORGEHEN_S));
    this.kamera.position.lerpVectors(START, ENDE, t);
    this.kamera.lookAt(BLICK);
    if (this.steuerung) this.steuerung.target.copy(BLICK);
    this.#hinweiseZeichnen();
    return true;
  }
}
