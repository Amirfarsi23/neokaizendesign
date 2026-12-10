/* Die Villa als Kopf der Startseite.
 *
 * Eine Szene, zwei Arten sie zu benutzen:
 *
 *   Die drei Tueren fuehren zu den Dienstseiten. Zeigt der Zeiger auf
 *   eine, faehrt die Kamera an die Stelle der Villa, die zu diesem Dienst
 *   gehoert — die anderen beiden treten zurueck.
 *
 *   Die vier Beratungsschritte stehen klein in der Ecke. Sie sind keine
 *   Aufschrift auf dem Bild, sondern vier Zustaende, die das Haus schon
 *   kann: der Ort vor dem Bau, die Bauteile, die Varianten, das fertige
 *   Haus. Wer sie durchgeht, sieht den Ablauf, statt ihn zu lesen.
 *
 * Das Modell wiegt 8 MB und die Shader brauchen ihre Zeit. Solange laeuft
 * nichts: zu sehen ist ein Standbild, und erst wenn die Szene wirklich
 * zeichnet, wird darunter aufgeblendet. Faellt WebGL aus, bleibt das
 * Standbild stehen und die Seite funktioniert weiter.
 */
import * as THREE from 'three';
import { GLTFLoader }    from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader }   from 'three/addons/loaders/DRACOLoader.js';
import { EXRLoader }     from 'three/addons/loaders/EXRLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky }           from 'three/addons/objects/Sky.js';
// Nicht statisch: ein fester Import kann keine Versionsnummer tragen,
// und dann liefert der Browser die Fassung von damals, solange der Pfad
// derselbe bleibt. Geladen wird gleich beim Start von villaHero().
let Mat;

const ORT = '/assets/villa';
const LUMEN_JE_WATT = 683;        // siehe villa-materialien.js
const glatt = (t) => t * t * (3 - 2 * t);
const spann = (t) => Math.max(0, Math.min(1, t));

/* Wohin die Kamera fuer welche Tuer faehrt. Alles in Metern, aus dem
 * Modell gemessen: die Terrasse liegt auf y 0, die Glasfront bei z -2,
 * die Plattform endet bei x 20.5. */
const TUEREN = {
  software: { auge: [-9.5, 14.0, 24.0], ziel: [9.0, 2.0,  -1.0] },  // von oben, wie ein Plan
  xr:       { auge: [17.5,  1.7,  9.5], ziel: [10.4, 1.55, 1.1] },  // Augenhoehe auf der Terrasse
  visualization: { auge: [-15.5, 11.6, 31.0], ziel: [8.0, 2.5, -0.2] },  // die Heldenansicht
};

/* Die vier Schritte. Jeder ist ein Zustand, kein Text auf einem Bild. */
const SCHRITTE = [
  { id: 'verstehen',  kamera: { auge: [-26, 19, 38], ziel: [6, 1, 2] },
    huelle: true,  licht: 1,    schnee: 0 },
  { id: 'analysieren', kamera: { auge: [-12, 13, 25], ziel: [9, 2, 0] },
    gruppe: 'slab', licht: 1,   schnee: 0 },
  { id: 'loesungen',  kamera: { auge: [2, 4.5, 17], ziel: [10, 2.2, 0] },
    variante: true, licht: 1,   schnee: 0 },
  { id: 'umsetzen',   kamera: { auge: [-15.5, 9, 26], ziel: [9, 2, 0] },
    licht: 0.18,    schnee: 0 },
];

export async function villaHero(wurzel) {
  const v = new URL(import.meta.url).searchParams.get('v') || '';
  Mat = await import('./villa-materialien.js' + (v ? '?v=' + v : ''));

  const leinwand = wurzel.querySelector('canvas');
  const standbild = wurzel.querySelector('.hero-standbild');
  if (!leinwand) return null;

  // Auf dem Telefon das kleinere Modell und weniger Bildpunkte — dort
  // liegt oft das doppelte Pixelverhaeltnis an, und 1,2 Megapixel auf
  // einer Handy-GPU sind der Unterschied zwischen fluessig und zaeh.
  const klein = Math.min(innerWidth, innerHeight) < 640
             || matchMedia('(pointer: coarse)').matches;

  // Eigene Leinwand statt der aus dem Markup, und setSize mit
  // Stilanpassung — genauso wie im Piloten, der nachweislich läuft.
  // Je weniger hier anders ist, desto weniger kann anders schiefgehen.
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: !klein,
                                         powerPreference: 'high-performance' });
  } catch (e) {
    return null;                 // kein WebGL: das Standbild bleibt stehen
  }
  renderer.domElement.className = 'hero-leinwand';
  leinwand.replaceWith(renderer.domElement);
  renderer.setPixelRatio(Math.min(devicePixelRatio, klein ? 1.5 : 2));
  renderer.setSize(wurzel.clientWidth, wurzel.clientHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.55;
  renderer.shadowMap.enabled = !klein;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  wurzel.dataset.stand = 'renderer';
  const scene = new THREE.Scene();
  const uhr = new THREE.Clock();

  const umgebung = await new EXRLoader().loadAsync(`${ORT}/environment.exr`);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const ibl = pmrem.fromEquirectangular(umgebung).texture;
  scene.environment = ibl;
  scene.environmentIntensity = 0.3;
  umgebung.dispose(); pmrem.dispose();

  wurzel.dataset.stand = 'exr';
  const himmel = new Sky();
  himmel.scale.setScalar(20000);
  Object.assign(himmel.material.uniforms, {
    turbidity: { value: 2.2 }, rayleigh: { value: 1.1 },
    mieCoefficient: { value: 0.004 }, mieDirectionalG: { value: 0.8 },
  });
  scene.add(himmel);

  const draco = new DRACOLoader()
    .setDecoderPath('/assets/vendor/three/examples/jsm/libs/draco/gltf/');
  const gltf = await new GLTFLoader().setDRACOLoader(draco)
    .loadAsync(`${ORT}/${klein ? 'villa_mobile.glb' : 'villa.glb'}`);
  scene.add(gltf.scene);

  wurzel.dataset.stand = 'glb';
  gltf.scene.traverse(o => {
    if (o.isLight) o.intensity /= LUMEN_JE_WATT;
    if (o.isMesh) { o.castShadow = !klein; o.receiveShadow = !klein; }
  });
  const sonne = gltf.scene.getObjectByName('NK_Sun');
  if (sonne && !klein) {
    sonne.castShadow = true;
    sonne.shadow.mapSize.set(2048, 2048);
    Object.assign(sonne.shadow.camera,
      { left:-45, right:45, top:45, bottom:-45, near:1, far:160 });
    sonne.shadow.camera.updateProjectionMatrix();
    sonne.shadow.bias = -0.0008;
  }
  const meta = await (await fetch(`${ORT}/villa_metadata.json`)).json();
  const sonneDaten = meta.lights.find(l => l.name === 'NK_Sun');
  if (sonneDaten) himmel.material.uniforms.sunPosition.value
    .fromArray(sonneDaten.forward).negate().normalize();

  wurzel.dataset.stand = 'meta';
  Mat.anwenden(gltf.scene);
  const wasser = Mat.wasserBeleben(gltf.scene);
  Mat.fleckStaerke(0.62);

  // Innenlichter und Sonne merken, damit "Umsetzen" sie abends anwerfen kann.
  const innen = [];
  scene.traverse(o => { if (o.isPointLight) { o.userData.voll = o.intensity; innen.push(o); } });
  const sonneVoll = sonne ? sonne.intensity : 2.25;

  const held = meta.cameras.find(c => c.name === 'NK_Hero_Camera');
  const kamera = new THREE.PerspectiveCamera(1, 1, 0.5, 400);
  function blickfeld() {
    const seite = wurzel.clientWidth / wurzel.clientHeight;
    const waag = 2*Math.atan(held.sensorWidthMm/2/held.focalLengthMm);
    const senk = 2*Math.atan(held.sensorHeightMm/2/held.focalLengthMm);
    kamera.fov = seite >= 1 ? 2*Math.atan(Math.tan(waag/2)/seite)*180/Math.PI
                            : senk*180/Math.PI;
    kamera.aspect = seite; kamera.updateProjectionMatrix();
  }
  kamera.position.fromArray(TUEREN.visualization.auge);
  blickfeld();

  const steuerung = new OrbitControls(kamera, renderer.domElement);
  steuerung.target.fromArray(TUEREN.visualization.ziel);
  steuerung.enableDamping = true; steuerung.dampingFactor = 0.06;
  steuerung.minDistance = 16; steuerung.maxDistance = 85;
  steuerung.maxPolarAngle = Math.PI/2 - 0.06;
  steuerung.minPolarAngle = 0.35;
  steuerung.enablePan = false;
  // Hinter dem Haus ist nichts gebaut; der Schwenk bleibt auf der Schauseite.
  const SCHAU = Math.atan2(TUEREN.visualization.auge[0] - TUEREN.visualization.ziel[0],
                           TUEREN.visualization.auge[2] - TUEREN.visualization.ziel[2]);
  steuerung.minAzimuthAngle = SCHAU - 65 * Math.PI/180;
  steuerung.maxAzimuthAngle = SCHAU + 65 * Math.PI/180;
  steuerung.update();

  // Der Ruhepfad aus dem Export: neun Posen, zwoelf Sekunden, zwei Meter.
  const posen = meta.idleCamera.poses;
  const dauer = posen[posen.length-1].timeSeconds;
  const pfad = new THREE.CatmullRomCurve3(
    posen.slice(0,-1).map(p => new THREE.Vector3().fromArray(p.position)),
    true, 'catmullrom', 0.5);
  const ruheZiel = new THREE.Vector3().fromArray(posen[0].target);

  // ---- Zustaende ----
  const huelle = new THREE.MeshStandardMaterial({
    color: 0x8d949c, roughness: .9, transparent: true, opacity: .14, depthWrite: false });
  const gruppeVon = new Map();
  for (const [n, g] of Object.entries(meta.objectMapping || {})) {
    gruppeVon.set(n, g); gruppeVon.set(n.replace(/[ .]/g, '_'), g);
  }
  const bauteile = [];
  gltf.scene.traverse(o => {
    if (o.isMesh && gruppeVon.has(o.name)) { o.userData.gruppe = gruppeVon.get(o.name); bauteile.push(o); }
  });

  function hervorheben(behalten) {
    for (const o of bauteile) {
      const bleibt = !behalten || behalten.has(o.userData.gruppe);
      if (bleibt) { if (o.userData.echt) { o.material = o.userData.echt; o.userData.echt = null; } }
      else if (!o.userData.echt) { o.userData.echt = o.material; o.material = huelle; }
    }
  }
  function tageszeit(t) {
    if (sonne) sonne.intensity = sonneVoll * (0.02 + 0.98 * t);
    scene.environmentIntensity = 0.3 * (0.06 + 0.94 * t);
    for (const l of innen) l.intensity = l.userData.voll * (1.25 - 0.95 * t);
    renderer.toneMappingExposure = 0.55 * (0.62 + 0.38 * t);
    const u = himmel.material.uniforms;
    u.turbidity.value = 2.2 + 8*(1-t);
    u.rayleigh.value = 1.1*(0.12 + 0.88*t);
  }

  // ---- Kamerafuehrung ----
  let fahrt = null, ruhe = true, seit = 0;
  const hilf = { auge: new THREE.Vector3(), ziel: new THREE.Vector3() };

  // Die Fahrt richtet sich nach der Uhr, nicht nach der Zahl der Bilder.
  // Aus Bildschritten gerechnet daeuerte eine Zwei-Sekunden-Fahrt auf einem
  // Geraet mit zehn Bildern je Sekunde doppelt so lange und auf einem
  // gedrosselten Tab ein Vielfaches davon.
  function fahreZu(auge, ziel, sekunden = 1.8) {
    fahrt = { vonAuge: kamera.position.clone(), vonZiel: steuerung.target.clone(),
              nachAuge: new THREE.Vector3().fromArray(auge),
              nachZiel: new THREE.Vector3().fromArray(ziel),
              start: performance.now(), dauer: sekunden * 1000 };
    ruhe = false;
  }
  function zurueckInDieRuhe() { fahrt = null; ruhe = true; }

  const api = {
    tuer(welche) {
      const t = TUEREN[welche]; if (!t) return;
      fahreZu(t.auge, t.ziel);
    },
    ruhe: zurueckInDieRuhe,
    schritt(i) {
      const s = SCHRITTE[i]; if (!s) return;
      fahreZu(s.kamera.auge, s.kamera.ziel, 2.0);
      hervorheben(s.huelle ? new Set() : s.gruppe ? new Set([s.gruppe]) : null);
      tageszeit(s.licht);
      Mat.schnee(s.schnee || 0);
    },
    zuruecksetzen() {
      hervorheben(null); tageszeit(1); Mat.schnee(0); zurueckInDieRuhe();
    },
    bereit: false,
    // Ein Griff zum Nachmessen: wo steht die Kamera gerade wirklich?
    stand: () => ({ auge: kamera.position.toArray().map(v => +v.toFixed(1)),
                    ziel: steuerung.target.toArray().map(v => +v.toFixed(1)),
                    abstand: +kamera.position.distanceTo(steuerung.target).toFixed(1),
                    ruhe, faehrt: fahrt ? +spann((performance.now()-fahrt.start)/fahrt.dauer).toFixed(2) : null,
                    nach: fahrt ? fahrt.nachAuge.toArray().map(v=>+v.toFixed(1)) : null }),
  };

  addEventListener('resize', () => {
    renderer.setSize(wurzel.clientWidth, wurzel.clientHeight);
    blickfeld();
  });

  // Erst uebersetzen, dann aufblenden: sonst ruckelt das erste Bild sichtbar.
  wurzel.dataset.stand = 'uebersetzen';
  await renderer.compileAsync(scene, kamera);
  wurzel.dataset.stand = 'uebersetzt';

  let bilder = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(uhr.getDelta(), 0.1);
    seit += dt;
    wasser(seit);

    if (fahrt) {
      const roh = spann((performance.now() - fahrt.start) / fahrt.dauer);
      const t = glatt(roh);
      kamera.position.lerpVectors(fahrt.vonAuge, fahrt.nachAuge, t);
      steuerung.target.lerpVectors(fahrt.vonZiel, fahrt.nachZiel, t);
      if (roh >= 1) fahrt = null;
    } else if (ruhe) {
      // Auch das Nachziehen in den Ruhepfad haengt sonst am Bildtakt.
      const zug = 1 - Math.exp(-dt * 3.5);
      kamera.position.lerp(pfad.getPointAt((seit % dauer) / dauer), zug);
      steuerung.target.lerp(ruheZiel, zug);
    }
    steuerung.update();
    renderer.render(scene, kamera);

    // Nach dem dritten gezeichneten Bild steht die Szene wirklich.
    if (++bilder === 3) {
      api.bereit = true;
      wurzel.classList.add('villa-laeuft');
      if (standbild) standbild.style.opacity = '0';
    }
  });

  // Anfassen heisst: die Kamera gehoert jetzt dem Besucher.
  steuerung.addEventListener('start', () => { fahrt = null; ruhe = false; });

  return api;
}
