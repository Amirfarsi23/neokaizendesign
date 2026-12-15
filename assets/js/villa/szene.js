/* Die Villa, wie sie im Prüfstand läuft — unverändert, nur in einem
 * Abschnitt der Seite statt in einer eigenen Datei.
 *
 * Alles, was hier anders ist als im Piloten, steht als Kommentar dabei.
 * Was funktioniert, wird nicht neu geschrieben.
 */
import * as THREE from 'three';
import { GLTFLoader }    from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader }   from 'three/addons/loaders/DRACOLoader.js';
import { EXRLoader }     from 'three/addons/loaders/EXRLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Sky }           from 'three/addons/objects/Sky.js';

const VERSION = new URL(import.meta.url).searchParams.get('v') || '';
const mitVersion = (p) => p + (VERSION ? '?v=' + VERSION : '');
const Mat = await import(mitVersion('/assets/js/villa/villa-materialien.js'));
const { XrSzene } = await import(mitVersion('/assets/js/villa/villa-xr.js'));
const { Bauteilfilter } = await import(mitVersion('/assets/js/villa/villa-software.js'));



// Der Export schreibt die Lichter nach glTF-Norm und rechnet Blenders Watt
// mit den ueblichen 683 lm/W in Lux und Candela um. three.js nimmt dieselben
// Zahlen aber als blosse Faktoren — die Sonne traf die Szene also 683-fach und
// 99 % des Bildes brannte aus. Geteilt steht sie wieder auf Blenders 2,25, und
// das Verhaeltnis aller 14 Lichter zueinander bleibt unangetastet.
const LUMEN_JE_WATT = 683;

// Messzeile und Hinweiszeile gibt es nur im Pruefstand. Auf der Seite
// fehlen sie — dann wird eben nichts hineingeschrieben.
const stand = document.getElementById('stand');
const schreib = (el, html) => { if (el) el.innerHTML = html; };
const befund = {}; window.befund = befund;

const buehne = document.getElementById('villa-hero');
const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
// Auf dem Telefon kostet jedes Bild viermal so viel wie auf dem Rechner,
// weil dort oft das doppelte Pixelverhaeltnis anliegt — 375 x 812 werden
// dann 750 x 1624, also 1,2 Megapixel auf einer Handy-GPU. 1,5 reicht
// voellig; das Auge sieht den Unterschied auf dieser Groesse nicht.
const klein = Math.min(innerWidth, innerHeight) < 640
           || matchMedia('(pointer: coarse)').matches;
renderer.setPixelRatio(Math.min(devicePixelRatio, klein ? 1.5 : 2));
renderer.setSize(buehne.clientWidth, buehne.clientHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.55;
// Schatten sind ein zweiter Durchgang ueber die ganze Szene, mit einer
// 2048er Karte. Auf dem Telefon ist das der Unterschied zwischen warm und
// heiss, und bei dieser Bildgroesse sieht man sie ohnehin kaum.
renderer.shadowMap.enabled = !klein;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
buehne.querySelector('canvas')?.remove();
renderer.domElement.className = 'hero-leinwand';
buehne.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const uhr = new THREE.Clock();

const t0 = performance.now();

// Der Entpacker und der Dateiname muessen stehen, bevor beides startet.
const draco = new DRACOLoader().setDecoderPath(
  '/assets/vendor/three/examples/jsm/libs/draco/gltf/');
// Der Export bringt zwei Fassungen mit: 8,0 MB und 2,8 MB. Sie haben
// dieselben 149 Netzknoten und dieselben Namen; verkleinert wurden nur
// Umgebungsgeometrie, Streudichte und Texturaufloesung. Auf dem Telefon
// zaehlt jedes Megabyte und jede Textur im Speicher.
const modell = klein ? 'villa_mobile.glb' : 'villa.glb';

// Zwei Anfragen zur selben Zeit statt nacheinander.
// Die Anzeige muss stehen, bevor der erste Fortschritt gemeldet wird.
const ladenFeld = buehne.querySelector('.hero-laden');
const balken    = ladenFeld?.querySelector('.hero-balken i');
function zeigeFortschritt() {
  if (!balken) return;
  const [a, aGanz] = bytes.exr, [b, bGanz] = bytes.glb;
  const teil = Math.min(1, (a + b) / Math.max(1, aGanz + bGanz));
  balken.style.width = (teil * 100).toFixed(1) + '%';
}

// Nur ein Rückfall: der Server meldet Content-Length, also kommt die
// echte Größe mit dem ersten Fortschritt. Die Zahlen sind die wahren.
const bytes = { exr: [0, 95592], glb: [0, klein ? 3380816 : 10228060] };
const melden = (teil) => (e) => {
  if (e && e.total) bytes[teil] = [e.loaded, e.total];
  else if (e) bytes[teil][0] = e.loaded;
  zeigeFortschritt();
};
let exrMs = 0, glbMs = 0;
const exrLaeuft = new EXRLoader()
  .loadAsync(mitVersion('/assets/villa/environment.exr'), melden('exr'))
  .then((w) => { exrMs = Math.round(performance.now() - t0); return w; });
const glbLaeuft = new GLTFLoader().setDRACOLoader(draco)
  .loadAsync(mitVersion('/assets/villa/' + modell), melden('glb'))
  .then((g) => { glbMs = Math.round(performance.now() - t0); return g; });
// Zwei kleine Dinge, die lange vor dem Haus da sind: die Kameradaten und
// das Massenmodell. Beide gehen jetzt mit auf die Reise.
const metaLaeuft = fetch(mitVersion('/assets/villa/villa_metadata.json')).then(r => r.json());
const massenLaeuft = new GLTFLoader()
  .loadAsync(mitVersion('/assets/villa/villa_massen.glb'))
  .then((v) => { befund.massenMs = Math.round(performance.now() - t0); return v; })
  .catch(() => null);

const umgebung = await exrLaeuft;
const pmrem = new THREE.PMREMGenerator(renderer);
const ibl = pmrem.fromEquirectangular(umgebung).texture;
scene.environment = ibl;
// Der EXR allein hob jede Schattenseite an: das fuenfte Perzentil lag bei 46
// statt bei 3 wie in der Cycles-Vorlage, nichts wurde je richtig dunkel, und
// die Farben verblassten. Gedaempft traegt die Sonne wieder die Richtung.
// Gemessen ueber den Bereich 1.0 bis 0.25: Saettigung .138 -> .325,
// Streuung 36.5 -> 44.6.
scene.environmentIntensity = 0.3;

// Der EXR ist als Lichtquelle gedacht, nicht als Bild: als Hintergrund ist
// er eine fast weisse Flaeche. Die Beleuchtung bleibt bei ihm, zu sehen
// gibt es aber einen echten Himmel, dessen Sonne dort steht, wo die
// Sonne der Szene steht — sonst kaeme das Licht aus der falschen Ecke.
const himmel = new Sky();
himmel.scale.setScalar(20000);
Object.assign(himmel.material.uniforms, {
  turbidity:       { value: 2.2 },
  rayleigh:        { value: 1.1 },
  mieCoefficient:  { value: 0.004 },
  mieDirectionalG: { value: 0.8 },
});
scene.add(himmel);
umgebung.dispose(); pmrem.dispose();
befund.exrMs = exrMs;

// ---------------------------------------------------------------------
// Die Wartezeit gehoert dem Entwurf, nicht einem Ladebalken.
//
// Gemessen sind von den Sekunden bis zum Haus fast alles Herunterladen:
// das Entpacken des ganzen Modells dauert 405 ms. Also muss frueher etwas
// ankommen, nicht schneller gerechnet werden. Das Massenmodell ist 103 KB
// und in einer halben Sekunde da - 85 Koerper, keine Texturen, dieselbe
// Villa als weisses Volumen, wie sie am Anfang jedes Entwurfs steht.
// Die Huellen stimmen auf den Millimeter mit dem fertigen Haus ueberein,
// darum springt beim Wechsel nichts.
const meta = await metaLaeuft;

// Der Himmel braucht seine Sonne, sonst rechnet sein Shader schwarz.
// Sie steht in den Metadaten, also kann sie hier schon stehen - lange
// bevor das Haus da ist. forward zeigt, wohin das Licht faellt; die
// Sonne steht entgegengesetzt.
const sonnenDaten = meta.lights.find((l) => l.name === 'NK_Sun');
if (sonnenDaten) {
  himmel.material.uniforms.sunPosition.value
    .fromArray(sonnenDaten.forward).negate().normalize();
}

const held = meta.cameras.find(c => c.name === 'NK_Hero_Camera');
const ziel = new THREE.Vector3().fromArray(meta.idleCamera.poses[0].target);

const kamera = new THREE.PerspectiveCamera(1, innerWidth/innerHeight, 0.5, 400);
kamera.position.fromArray(held.position);

// Blender gibt die Brennweite ueber die Sensorbreite an. Bei einem breiten
// Fenster bleibt das waagerechte Blickfeld also fest und die Hoehe folgt;
// bei einem hohen Fenster (Telefon) wuerde das den Blick zuschneiden, darum
// wird dort stattdessen die Hoehe gehalten.
function blickfeldSetzen() {
  const seite = buehne.clientWidth / buehne.clientHeight;
  const waagerecht = 2*Math.atan(held.sensorWidthMm/2/held.focalLengthMm);
  const senkrecht  = 2*Math.atan(held.sensorHeightMm/2/held.focalLengthMm);
  kamera.fov = seite >= 1
    ? 2*Math.atan(Math.tan(waagerecht/2)/seite) * 180/Math.PI
    : senkrecht * 180/Math.PI;
  kamera.aspect = seite;
  kamera.updateProjectionMatrix();
}
blickfeldSetzen();

// Der Ruhepfad: neun Posen ueber zwoelf Sekunden, rund zwei Meter Weg, Ziel
// fest. Die Posen laufen hin und wieder zurueck, der Kreis schliesst sich also
// ohne Sprung. Catmull-Rom glaettet die Stuetzpunkte zu einer ruhigen Fahrt.
const posen = meta.idleCamera.poses;
const dauer = posen[posen.length-1].timeSeconds;
const pfad = new THREE.CatmullRomCurve3(
  posen.slice(0, -1).map(p => new THREE.Vector3().fromArray(p.position)),
  true, 'catmullrom', 0.5);

let massen = null, massenLicht = null, massenStoff = null;
const massenModell = await massenLaeuft;
if (massenModell) {
  // Ein Modell aus Karton, nicht aus Beton: matt, warmweiss, ohne Glanz.
  const weiss = new THREE.MeshStandardMaterial(
    { color: 0xe9e5de, roughness: 0.92, metalness: 0 });
  massenStoff = weiss;
  massen = massenModell.scene;
  // trimesh schreibt nur Positionen. Ohne Normale rechnet jedes
  // Standardmaterial die Beleuchtung gegen null - das Modell waere
  // schwarz. Bei Kisten sind sie in Millisekunden gerechnet.
  massen.traverse((o) => {
    if (!o.isMesh) return;
    o.material = weiss;
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
  });
  scene.add(massen);

  // Ohne Sonne haette das Modell keine Kanten: die steht erst im grossen
  // Export. Hier eine aus denselben Metadaten, die spaeter wieder geht.
  const sd = meta.lights.find((l) => l.name === 'NK_Sun');
  massenLicht = new THREE.DirectionalLight(0xfff2e0, 2.2);
  if (sd) massenLicht.position.fromArray(sd.position);
  scene.add(massenLicht);

  // Eine eigene kleine Schleife: dieselbe Ruhefahrt, sonst nichts. Die
  // grosse kann noch nicht laufen, sie braucht Wasser und Brille.
  const tv = performance.now();
  renderer.setAnimationLoop(() => {
    const s = (performance.now() - tv) / 1000;
    kamera.position.copy(pfad.getPointAt((s % dauer) / dauer));
    kamera.lookAt(ziel);
    renderer.render(scene, kamera);
  });
  buehne.classList.add('villa-laeuft');
  // Das weisse Modell ist hell, der Schriftzug darunter auch. Gemessen
  // sinkt der Kontrast dort, wo eine helle Flaeche hinter den Text
  // faellt, auf 1.6:1. Ein weicher Schleier nur fuer diese Phase haelt
  // ihn lesbar, ohne das Modell dunkel zu faerben.
  buehne.classList.add('massenphase');
  if (ladenFeld) ladenFeld.firstChild.textContent = 'Volumen steht · Haus kommt ';
  befund.massenGezeigt = true;
}

const gltf = await glbLaeuft;

// Die Datei ist da - das Haus ist es noch lange nicht. Sichtbar zu machen,
// was die Grafikkarte noch nicht kennt, hiesse: 29 Texturen hochladen und
// 15 Shader uebersetzen, alles in einem Zug. Gemessen hat der Hauptstrang
// dabei 1,9 Sekunden stillgestanden, und in dieser Zeit reagiert kein Knopf
// auf der Seite - nicht die Villa, nicht das Menue, nichts. Es gibt nur
// einen Hauptstrang, und ein Klick ist Arbeit auf demselben.
//
// Darum kommt das Haus erst einmal unsichtbar dazu und wird haeppchenweise
// vorbereitet, mit einem Bild Pause zwischen den Haeppchen. Das Massenmodell
// laeuft so lange weiter, damit etwas zu sehen bleibt.
befund.modell = modell;
befund.glbMs = glbMs;
gltf.scene.visible = false;
scene.add(gltf.scene);

let netze = 0, dreiecke = 0;
gltf.scene.traverse(o => {
  if (o.isLight) o.intensity /= LUMEN_JE_WATT;
  if (o.isMesh) {
    o.castShadow = o.receiveShadow = !klein;
    netze++;
    const g = o.geometry;
    dreiecke += (g.index ? g.index.count/3 : g.attributes.position.count/3)
              * (o.isInstancedMesh ? o.count : 1);
  }
});

// Nur die Sonne wirft Schatten. Jedes der zwoelf Innenlichter ist ein
// Punktlicht und kostet sechs Schattenbilder — das waere die Bildrate nicht wert.
const sonne = gltf.scene.getObjectByName('NK_Sun');
if (sonne) {
  sonne.castShadow = !klein;
  sonne.shadow.mapSize.set(2048, 2048);
  Object.assign(sonne.shadow.camera,
    { left:-45, right:45, top:45, bottom:-45, near:1, far:160 });
  sonne.shadow.camera.updateProjectionMatrix();
  sonne.shadow.bias = -0.0008;
}



// Die Texturen des Exports sind ein Bake-Atlas des prozeduralen Blender-
// Materials. Hier kommen stattdessen die kachelbaren Saetze aus den
// eigenen Werkzeugen, ueber die Weltlage projiziert.
const stand_mat = Mat.anwenden(gltf.scene);
befund.ersetzt = stand_mat.ersetzt;
befund.nochBake = stand_mat.gelassen;

// Der Export gibt dem Becken Transmission, aber keine Bewegung — eine
// glatte Scheibe. Dieselbe Wellennormale wie im Gartenplaner, jedes Bild
// weitergerueckt, macht daraus Wasser.
const wasserSchritt = Mat.wasserBeleben(gltf.scene);

// Dasselbe fuer das Glas: jede durchscheinende Flaeche kostet einen
// zweiten Durchgang ueber die ganze Szene. Auf dem Telefon wird daraus
// gewoehnliches halbdurchsichtiges Glas — man sieht hindurch, aber die
// Szene wird nur einmal gezeichnet.
if (klein) {
  let glas = 0;
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [o.material].flat()) {
      if (!m || !(m.transmission > 0)) continue;
      m.transmission = 0;
      m.transparent = true;
      m.opacity = 0.34;
      m.depthWrite = false;
      m.needsUpdate = true;
      glas++;
    }
  });
  befund.glasVereinfacht = glas;
}

const steuerung = new OrbitControls(kamera, renderer.domElement);
steuerung.target.copy(ziel);
steuerung.enableDamping = true;
steuerung.dampingFactor = 0.06;
steuerung.minDistance = 16;
steuerung.maxDistance = 85;
steuerung.maxPolarAngle = Math.PI/2 - 0.06;   // nicht unter den Boden
steuerung.minPolarAngle = 0.35;               // und nicht senkrecht von oben

// Hinter dem Haus ist nichts gebaut: dort stehen Rueckseiten ohne Material
// und die Waende haben keine Innenseite. Der Schwenk bleibt deshalb auf der
// Schauseite. Die Heldenkamera steht auf -37.0 Grad; 130 Grad um sie
// herum sind -102.0 bis 28.0.
const SCHAU = -36.9872 * Math.PI / 180;
const SPANNE = 130 * Math.PI / 180;
steuerung.minAzimuthAngle = SCHAU - SPANNE / 2;
steuerung.maxAzimuthAngle = SCHAU + SPANNE / 2;
steuerung.update();

const RUHETEXT = '<b>Prüfstand.</b> Ziehen dreht die Kamera, Rad zoomt. ' +
  'Unten die drei Türen.';
const XRTEXT = '<b>VR · AR · MR.</b> Augenhöhe 1,70 m — ' +
  'die Regler bleiben bedienbar.';
const hinweis = document.getElementById('hinweis');
schreib(hinweis, RUHETEXT);
let ruhe = true;

steuerung.addEventListener('start', () => {
  if (!ruhe) return;
  ruhe = false;
  schreib(hinweis, '<b>Prüfstand.</b> Kamera von Hand. ' +
    '<button id="zurueck">Ruhepfad fortsetzen</button>');
  document.getElementById('zurueck').onclick = () => {
    ruhe = true; schreib(hinweis, RUHETEXT);
  };
});

addEventListener('resize', () => {
  renderer.setSize(buehne.clientWidth, buehne.clientHeight);
  blickfeldSetzen();
});

// Alles vorbereiten, bevor das Haus zu sehen ist - aber in Haeppchen, und
// zwischen zwei Haeppchen gehoert der Strang wieder dem Browser. Gemessen
// kostet jede 2048er Textur rund 50 ms und jeder Shader ein Vielfaches
// davon; am Stueck ergibt das die Sekunden, in denen die Seite stand.
const tc = performance.now();

// Nicht ein Bild Pause je Haeppchen - das haengt die Villa an die Bildrate,
// und bei 141 Haeppchen in einem gedrosselten Fenster dauert es ewig.
// Stattdessen eine Frist: so lange am Stueck arbeiten, wie ein Bild dauern
// darf, dann den Strang abgeben. Auf einem schnellen Rechner sind das
// viele Haeppchen je Pause, auf einem langsamen wenige - und in beiden
// Faellen steht die Seite nie laenger als diese Frist.
const FRIST = 8;                      // Millisekunden am Stueck
let zuletztAbgegeben = performance.now();
const vielleichtAtmen = async () => {
  if (performance.now() - zuletztAbgegeben < FRIST) return;
  // setTimeout statt requestAnimationFrame: es feuert auch dann, wenn der
  // Browser die Bilder drosselt, etwa in einem Fenster im Hintergrund.
  await new Promise((w) => setTimeout(w, 0));
  zuletztAbgegeben = performance.now();
};

// Erst die Bilder auf die Karte, eines nach dem anderen.
const texturen = new Set();
gltf.scene.traverse((o) => {
  if (!o.isMesh) return;
  for (const m of [].concat(o.material)) {
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap',
                     'aoMap', 'emissiveMap', 'alphaMap']) {
      if (m && m[k]) texturen.add(m[k]);
    }
  }
});
let fertig = 0;
for (const t of texturen) { renderer.initTexture(t); fertig++;
  befund.vorbereitet = fertig; await vielleichtAtmen(); }
befund.texturen = texturen.size;

// Dann die Shader. Ein Shader gehoert zum Material, nicht zum Netz: alle
// Netze mit demselben Material teilen sich ein Programm. 157 Netze einzeln
// zu uebersetzen war also fast nur Leerlauf und dauerte 6,5 Sekunden - je
// Material ein Stellvertreter genuegt. compileAsync nimmt auch ein
// einzelnes Objekt; die Szene daneben liefert ihm Licht und Umgebung.
const jeMaterial = new Map();
gltf.scene.traverse((o) => {
  if (!o.isMesh) return;
  const schluessel = [].concat(o.material).map((m) => m.uuid).join('+');
  if (!jeMaterial.has(schluessel)) jeMaterial.set(schluessel, o);
});
const netzeZuBauen = [...jeMaterial.values()];
befund.teuerste = [];
for (const o of netzeZuBauen) {
  const ta = performance.now();
  await renderer.compileAsync(o, kamera, scene);
  const kosten = Math.round(performance.now() - ta);
  if (kosten > 40) befund.teuerste.push({ netz: o.name,
    material: [].concat(o.material).map((m) => m.name || m.type).join('+'),
    ms: kosten });
  fertig++; befund.vorbereitet = fertig;
  await vielleichtAtmen();
}
befund.programme = netzeZuBauen.length;
befund.shaderMs = Math.round(performance.now() - tc);
befund.haeppchen = texturen.size + netzeZuBauen.length;

// Jetzt kennt die Karte alles: das Haus darf erscheinen, und das
// Massenmodell hat seine Arbeit getan.
gltf.scene.visible = true;
renderer.setAnimationLoop(null);
if (massen) {
  scene.remove(massen);
  massen.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  massenStoff.dispose();
  massen = null;
}
if (massenLicht) { scene.remove(massenLicht); massenLicht = null; }
buehne.classList.remove('massenphase');
buehne.classList.add('villa-laeuft');
buehne.querySelector('.hero-laden')?.remove();

// Die dritte Tuer. Sie fuehrt die Kamera selbst, darum muss der Ruhepfad
// zurueckstehen, solange sie laeuft.
const xr = new XrSzene({ scene, kamera, renderer, himmel, steuerung, wurzel: buehne });

// Software & Tools war bisher nur eine Beschriftung. Die Zuordnung jedes
// Netzes zu seiner Bauteilgruppe liegt im Export bereit — daraus wird der
// Bauteilfilter, ohne etwas zu erfinden.
const filter = new Bauteilfilter({
  wurzel: buehne, scene, zuordnung: meta.objectMapping });
befund.bauteile = filter.bestand();

// Dieselben Fassadenmaterialien, die auch der Regler in der Brille kennt.
const fassadeNetze = ['Timber_Wall_Right','Timber_Wall_Left','Timber_Fins','Roof_Soffit'];

// Welche Materialien traegt die Fassade? Nur die Zuordnung weiss das.
const fassade = new Set();
for (const netz of fassadeNetze) {
  const o = scene.getObjectByName(netz);
  if (o && o.material) fassade.add(o.material);
}
xr.fassadenMaterialien([...fassade]);
befund.fassadenMaterialien = filter.fassade([...fassade]);

// Schnee geht an alle dreifach projizierten Shader zugleich; nur die nach
// oben gerichteten Flaechen nehmen ihn an.
xr.schneeSetzen = (v) => Mat.schnee(v);

// Der Hang hinter der Terrasse brannte im flachen Licht weiss aus. Dort
// liegt von Anfang an ein duenner Schnee — nicht viel, aber genug, dass
// die Flaeche etwas traegt.
befund.schneefleck = Mat.fleckStaerke(0.62);

// Was durch das Tablet sichtbar wird und sonst nicht: Hinweise an Bauteilen,
// an echten Punkten des Modells aufgehaengt.
// Die Hinweise haengen an echten Punkten des Modells. Der Anteil sagt,
// wie hoch im Bauteil: 0 unten, 1 oben. Auf Augenhoehe gelesen liegen sie
// sonst ueber dem Rand des Ausschnitts.
const punkt = (netz, anteil = .5, seite = .5) => {
  const o = scene.getObjectByName(netz); if (!o) return null;
  const k = new THREE.Box3().setFromObject(o);
  return new THREE.Vector3(
    k.min.x + (k.max.x - k.min.x) * seite,
    k.min.y + (k.max.y - k.min.y) * anteil,
    k.min.z + (k.max.z - k.min.z) * .5);
};
// Die Anteile sind gemessen, nicht geraten: bei Seite .30 liegt die
// Glasfront auf x -0.54, bei .50 auf +0.06, also 3.0 je Einheit. Der
// Ausschnitt des Tablets reicht bis ±0.26 in der Breite und ±0.31 in der
// Hoehe — die drei Punkte liegen verteilt darin.
// Der Esstisch des Gartenplaners, massgleich an den Platz des gebauten
// gesetzt. Er wird nur hinter dem Schirm des Tablets gezeigt — die Villa
// selbst bleibt, wie sie ist.
try {
  const gTisch = await Garten.laden('overlap_table');
  const villaTisch = scene.getObjectByName('Dining_Table');
  const k = new THREE.Box3().setFromObject(villaTisch);
  const m = new THREE.Vector3(); k.getCenter(m);
  Garten.stellen(gTisch, { x: m.x, y: k.min.y, z: m.z, breiteM: 2.0, gier: 0 });
  gTisch.name = 'Gartenplaner_Tisch';
  xr.tischModelle([villaTisch], gTisch);
  befund.tischGeladen = true;
} catch (e) {
  // Ohne den Tisch bleibt alles andere bedienbar; nur der dritte Regler
  // bewirkt dann nichts.
  console.warn('Gartenplaner-Tisch nicht geladen:', e.message);
  befund.tischGeladen = false;
}

xr.hinweisePunkte([
  { ort: punkt('GF_Main_Glass', .70, .44), text: '3-fach verglast · Uw 0,7' },
  { ort: punkt('GF_Main_Glass', .54, .57), text: 'Schiebeelement, 3,4 m' },
  { ort: punkt('Int_Wall_G',    .18, .60), text: 'Kalkputz, diffusionsoffen' },
].filter(p => p.ort));

const tueren = buehne.querySelector('.hero-tueren');
const tuerKnopf = (t) => tueren.querySelector(`[data-tuer="${t}"]`);

const WEGE = {
  software: ['/software/',       'Mehr über Software & Tools'],
  xr:       ['/xr/',             'Mehr über VR, AR und MR'],
  viz:      ['/visualisierung/', 'Mehr über Visualisierung'],
};
const weiter = buehne.querySelector('.hero-weiter');

// `gewaehlt` ist falsch, wenn diese Funktion beim Start nur die Beschriftung
// setzt. Dann darf sie die Szene nicht anfassen: `bauteile` und `huelleMat`
// stehen weiter unten und sind zu diesem Zeitpunkt noch nicht da - ein
// Zugriff darauf wirft, und der Fehler nimmt das ganze Modul mit.
function tuerWaehlen(welche, gewaehlt = true) {
  const xrAn = welche === 'xr', swAn = welche === 'software';

  // Ein Beratungsschritt laesst alles ausser seinem Thema als Geisterhuelle
  // stehen - 14 % deckend, ohne Tiefe. Wer danach eine Tuer oeffnete, stand
  // in einem Haus aus Umrissen und sah durch die Waende; in der Brille sah
  // das aus wie ein Drahtgitter. Eine Tuer zeigt wieder das ganze Haus.
  // Nicht zuruecksetzen() aufrufen: das setzt auch `ruhe`, und darueber
  // entscheidet diese Funktion hier gleich selbst.
  if (gewaehlt) {
    hervorheben(null);
    tageszeit(1);
    fahrt = null;
    // Die Schrittknoepfe gehoeren schritte.js - es macht sie selbst zu.
    buehne.dispatchEvent(new CustomEvent('villa-schritte-schliessen'));
  }
  if (xrAn && xr.phase === 'aus') { ruhe = false; xr.starten(); }
  if (!xrAn && xr.phase !== 'aus') { xr.beenden(); ruhe = true; }
  if (swAn && !filter.aktiv) filter.starten();
  if (!swAn && filter.aktiv) filter.beenden();
  for (const t of Object.keys(WEGE))
    tuerKnopf(t)?.setAttribute('aria-pressed', String(t === welche));
  tueren.classList.toggle('hoch', xrAn);
  schreib(hinweis, xrAn ? XRTEXT : RUHETEXT);

  const [ziel, text] = WEGE[welche];
  weiter.href = ziel;
  weiter.querySelector('span').textContent = text;
  // Nach dem Umschalten steht ein anderes Reglerfeld da.
  leistenStapeln(xrAn ? 'xr' : swAn ? 'software' : null);
}
tueren.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tuer]');
  if (b && !b.disabled) tuerWaehlen(b.dataset.tuer);
});
/* Die Leisten stapeln sich: Reglerfeld unten, darueber die Tueren, darueber
 * der Weg. Wie hoch das Reglerfeld ist, entscheidet sich erst zur Laufzeit —
 * mit vier Reglern ist es fast doppelt so hoch wie mit zweien. Also messen
 * statt schaetzen, und bei jeder Aenderung neu. */
let welcheLeiste = null;
function leistenStapeln(welche = welcheLeiste) {
  welcheLeiste = welche;
  const feld = welche === 'xr' ? document.querySelector('.xr-regler')
             : welche === 'software' ? document.querySelector('.sw-regler') : null;
  if (!feld) { document.body.style.removeProperty('--leiste-unten'); return 0; }
  // offsetHeight gilt auch, solange das Feld noch durchsichtig einblendet —
  // nach der Deckkraft zu fragen war zu frueh und ergab jedes Mal nichts.
  const unten = parseFloat(getComputedStyle(feld).bottom) || 0;
  const px = Math.round(unten + feld.offsetHeight + 14);   // 14 px Luft
  document.body.style.setProperty('--leiste-unten', px + 'px');
  return px;
}
// Kommt ein Regler dazu oder faellt weg, aendert sich die Hoehe.
for (const e of document.querySelectorAll('.xr-regler, .sw-regler'))
  new ResizeObserver(() => leistenStapeln()).observe(e);
addEventListener('resize', () => leistenStapeln());

// Einmal zum Start, damit der Weg nicht leer beschriftet dasteht - aber
// ohne an der Szene zu ruehren, die es hier noch gar nicht fertig gibt.
tuerWaehlen('viz', false);

const AUFWAERMEN = 1.5;  // Sekunden, die nicht in die Messung zaehlen
let seit = 0, bilder = 0, fenster = 0, zeit = 0;

/* Zeichnen nur, solange es jemand sieht.
 *
 * Bis hierher lief die Schleife immer weiter — auch wenn die Villa aus
 * dem Bild gescrollt war und auch, wenn der Tab im Hintergrund lag. Jedes
 * Bild kostet die Szene zweimal, weil Wasser und Glas einen eigenen
 * Durchgang brauchen; ununterbrochen hielt das die Grafikeinheit eines
 * Telefons dauerhaft auf Anschlag, und das bremst das ganze Geraet, nicht
 * nur den Browser.
 */
let sichtbar = true, imBild = true;
function laufen() {
  const soll = sichtbar && imBild;
  if (soll && !laeuft) { uhr.getDelta(); renderer.setAnimationLoop(bild); laeuft = true; }
  else if (!soll && laeuft) { renderer.setAnimationLoop(null); laeuft = false; }
}
let laeuft = false;

document.addEventListener('visibilitychange', () => {
  sichtbar = document.visibilityState === 'visible'; laufen();
});
new IntersectionObserver((e) => {
  imBild = e.some(x => x.isIntersecting); laufen();
}, { threshold: 0 }).observe(buehne);

// Auf dem Telefon reichen dreissig Bilder je Sekunde. Das halbiert die
// Arbeit, und bei dieser ruhigen Kamerafahrt sieht man es nicht.
const MINDESTABSTAND = klein ? 1000 / 31 : 0;
let zuletzt = 0;

function bild() {
  const jetzt = performance.now();
  if (jetzt - zuletzt < MINDESTABSTAND) return;
  zuletzt = jetzt;
  const dt = uhr.getDelta();
  seit += dt;

  wasserSchritt(seit);
  const xrFuehrt = xr.schritt(dt);
  if (fahrt && !xrFuehrt) {
    const t = (performance.now() - fahrt.start) / fahrt.dauer;
    const e = Math.max(0, Math.min(1, t)); const g = e * e * (3 - 2 * e);
    kamera.position.lerpVectors(fahrt.vonA, fahrt.nachA, g);
    steuerung.target.lerpVectors(fahrt.vonZ, fahrt.nachZ, g);
    if (t >= 1) fahrt = null;
  } else if (ruhe && !xrFuehrt) {
    kamera.position.copy(pfad.getPointAt((seit % dauer) / dauer));
    steuerung.target.lerp(ziel, 0.1);
  }
  if (!xrFuehrt) steuerung.update();

  // Die reine Zeichenzeit. Sie zaehlt mehr als die Bildrate: ein Fenster im
  // Hintergrund bekommt weniger Bilder, aber jedes einzelne kostet gleich viel.
  const tz = performance.now();
  renderer.render(scene, kamera);
  // Der Ausschnitt des Tablets zeigt dieselbe Villa mit anderen Teilen.
  xr.tabletDurchgang();
  zeit += performance.now() - tz;

  if (seit > AUFWAERMEN) {
    bilder++; fenster += dt;
    if (fenster >= 0.5) {           // gleitend ueber eine halbe Sekunde
      befund.bps = Math.round(bilder / fenster);
      befund.msJeBild = +(zeit / bilder).toFixed(1);
      befund.zeichenaufrufe = renderer.info.render.calls;
      bilder = 0; fenster = 0; zeit = 0;
      if (stand) stand.innerHTML =
        `EXR <b>${befund.exrMs} ms</b> · GLB <b>${befund.glbMs} ms</b> · ` +
        `Shader <b>${befund.shaderMs} ms</b>` +
        `<span>${netze} Netze · ${Math.round(dreiecke).toLocaleString('de')} Dreiecke · ` +
        `29 Texturen · 14 Lichter</span>` +
        `<span><b>${befund.bps} Bilder/s</b> · <b>${befund.msJeBild} ms</b> je Bild · `+
        `${befund.zeichenaufrufe} Zeichenaufrufe · ` +
        `${renderer.info.render.triangles.toLocaleString('de')} gezeichnet</span>`;
    }
  }
}

laufen();

/* Was die Beratungsschritte brauchen. Sie sitzen in einer eigenen Datei,
 * weil sie zur Seite gehören und nicht zur Szene — die Szene stellt nur
 * bereit, was sie zum Vorführen braucht. */
const huelleMat = new THREE.MeshStandardMaterial({
  color: 0x8d949c, roughness: .9, transparent: true, opacity: .14, depthWrite: false });
const gruppeVon = new Map();
for (const [n_, g_] of Object.entries(meta.objectMapping || {})) {
  gruppeVon.set(n_, g_); gruppeVon.set(n_.replace(/[ .]/g, '_'), g_);
}
const bauteile = [];
scene.traverse(o => {
  if (o.isMesh && gruppeVon.has(o.name)) { o.userData.gruppe = gruppeVon.get(o.name); bauteile.push(o); }
});
function hervorheben(behalten) {
  for (const o of bauteile) {
    const bleibt = !behalten || behalten.has(o.userData.gruppe);
    if (bleibt) { if (o.userData.echt) { o.material = o.userData.echt; o.userData.echt = null; } }
    else if (!o.userData.echt) { o.userData.echt = o.material; o.material = huelleMat; }
  }
  // Wie viele Teile stehen gerade als Huelle da? Null heisst: ganzes Haus.
  befund.geister = bauteile.filter((o) => o.userData.echt).length;
}
const innenL = []; scene.traverse(o => { if (o.isPointLight) { o.userData.voll = o.intensity; innenL.push(o); } });
const sonneL = scene.getObjectByName('NK_Sun');
const sonneVollL = sonneL ? sonneL.intensity : 2.25;
function tageszeit(t) {
  befund.licht = t;
  if (sonneL) sonneL.intensity = sonneVollL * (0.02 + 0.98 * t);
  scene.environmentIntensity = 0.3 * (0.06 + 0.94 * t);
  for (const l of innenL) l.intensity = l.userData.voll * (1.25 - 0.95 * t);
  renderer.toneMappingExposure = 0.55 * (0.62 + 0.38 * t);
  const u = himmel.material.uniforms;
  u.turbidity.value = 2.2 + 8 * (1 - t);
  u.rayleigh.value = 1.1 * (0.12 + 0.88 * t);
}

// Eine geführte Fahrt, nach der Uhr statt nach der Zahl der Bilder.
let fahrt = null;
function fahreZu(auge, ziel, sek = 2.0) {
  fahrt = { vonA: kamera.position.clone(), vonZ: steuerung.target.clone(),
            nachA: new THREE.Vector3().fromArray(auge),
            nachZ: new THREE.Vector3().fromArray(ziel),
            start: performance.now(), dauer: sek * 1000 };
  ruhe = false;
}

window.__villa = {
  schritt(i, s) {
    if (!s) return;
    fahreZu(s.auge, s.ziel);
    hervorheben(s.gruppe === 'nichts' ? new Set() : s.gruppe ? new Set([s.gruppe]) : null);
    tageszeit(s.licht);
  },
  zuruecksetzen() { hervorheben(null); tageszeit(1); fahrt = null; ruhe = true; },
};

Object.assign(window, { scene, kamera, renderer, steuerung, meta, THREE });
