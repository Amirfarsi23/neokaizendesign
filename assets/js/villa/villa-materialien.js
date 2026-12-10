/* Echte Materialien fuer die Villa.
 *
 * Der Export bringt seine Texturen als Bake-Atlas mit: die UV-Schicht
 * WebBakeUV legt jede Insel einzeln in die Flaeche, damit das prozedurale
 * Blender-Material eingebrannt werden kann. Eine kachelbare Textur laesst
 * sich darauf nicht legen — sie wuerde dem Atlas folgen statt der Wand.
 *
 * Darum wird hier gar keine UV benutzt. Die Textur wird dreimal aus der
 * Weltlage gelesen, einmal je Achse, und nach der Flaechennormale gemischt.
 * Das braucht keine UV, kachelt ueber beliebig grosse Flaechen und haelt
 * den Massstab ueber das ganze Haus gleich: 0.5 heisst, die Textur
 * wiederholt sich alle zwei Meter, egal auf welchem Bauteil.
 */
import * as THREE from 'three';

const lader = new THREE.TextureLoader();
const zwischenlager = new Map();

function textur(pfad, farbe = false) {
  if (zwischenlager.has(pfad)) return zwischenlager.get(pfad);
  const t = lader.load(pfad);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (farbe) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  zwischenlager.set(pfad, t);
  return t;
}

const GLSL_HILFE = `
  varying vec3 vWeltOrt;
  varying vec3 vWeltNormale;

  // Gewicht je Achse. Die vierte Potenz laesst die zugewandte Seite klar
  // gewinnen, statt ueber die Kanten zu verschmieren.
  vec3 dreiGewicht(vec3 n) {
    vec3 g = pow(abs(n), vec3(4.0));
    return g / (g.x + g.y + g.z);
  }

  vec4 dreiLesen(sampler2D karte, vec3 ort, vec3 gew, float skala) {
    return texture2D(karte, ort.zy * skala) * gew.x
         + texture2D(karte, ort.xz * skala) * gew.y
         + texture2D(karte, ort.xy * skala) * gew.z;
  }

  // Normalen brauchen je Achse ihr eigenes Tangentensystem, sonst zeigen
  // die Unebenheiten in die falsche Richtung. Fuer achsparallele Flaechen —
  // und das sind Waende, Decks und Terrassen — ist es genau bestimmbar.
  vec3 dreiNormale(sampler2D karte, vec3 ort, vec3 n, vec3 gew, float skala, float staerke) {
    vec3 nx = texture2D(karte, ort.zy * skala).xyz * 2.0 - 1.0;
    vec3 ny = texture2D(karte, ort.xz * skala).xyz * 2.0 - 1.0;
    vec3 nz = texture2D(karte, ort.xy * skala).xyz * 2.0 - 1.0;
    nx.xy *= staerke; ny.xy *= staerke; nz.xy *= staerke;
    vec3 s = sign(n);
    vec3 ax = vec3(0.0, nx.y, nx.x * s.x);
    vec3 ay = vec3(ny.x, 0.0, ny.y * s.y);
    vec3 az = vec3(nz.x * s.z, nz.y, 0.0);
    return normalize(n + ax * gew.x + ay * gew.y + az * gew.z);
  }
`;

/* Haengt die Weltlage an einen Standard-Shader und ersetzt das Lesen der
 * Farb-, Rauheits- und Normalenkarte durch die drei Projektionen. */
// Jeder uebersetzte Shader kommt hierher, zusammen mit dem Namen seines
// Materials — nur so laesst sich der Schnee auf einzelne Flaechen begrenzen.
const shaderListe = [];

/* Welche Flaechen ueberhaupt Schnee annehmen. Das Haus nicht: Dach und
 * Terrasse werden geraeumt, und eine zugeschneite Terrasse laedt niemanden
 * ein. Nur die Landschaft ringsum. */
export const SCHNEEFLAECHEN = new Set(['Terrain_Alpine']);

/* Der Hang gleich hinter der Terrasse. Die gebaute Plattform endet bei
 * x 20.5, das Glasgelaender steht auf dieser Kante — die Wiese dahinter
 * ist die Flaeche, die im flachen Abendlicht weiss ausbrennt. Dort liegt
 * dauerhaft ein duenner Schnee, der dieselbe Flaeche traegt, statt sie
 * dem Licht zu ueberlassen. Rund statt rechteckig, mit weichem Rand:
 * Schnee hat keine geraden Kanten. */
const FLECK = { x: 33, z: 4, r: 21, weich: 13 };

// Der gewuenschte Wert wird gemerkt, nicht nur einmal gesetzt: Shader
// werden erst beim ersten Zeichnen uebersetzt, und compileAsync legt
// weitere an. Wer spaeter dazukommt, holt ihn sich hier ab.
let fleckWunsch = 0;

function fleckAnwenden(shader, material) {
  if (!shader.uniforms.uFleckStaerke) return false;
  const nimmt = SCHNEEFLAECHEN.has((material.name || '').replace(/ Web$/, ''));
  shader.uniforms.uFleckStaerke.value = nimmt ? fleckWunsch : 0;
  return nimmt;
}

export function fleckStaerke(wieviel) {
  fleckWunsch = wieviel;
  let n = 0;
  for (const { shader, material } of shaderListe) if (fleckAnwenden(shader, material)) n++;
  return n;
}

/* Innerhalb dieser Flaechen liegt der Schnee dort, wo sie nach oben zeigen.
 * Die Weltnormale steht im Shader schon fuer die drei Projektionen bereit,
 * also kostet das nichts extra. */
export function schnee(wieviel) {
  let gesetzt = 0;
  for (const { shader, material } of shaderListe) {
    if (!shader.uniforms.uSchnee) continue;
    const nimmt = SCHNEEFLAECHEN.has((material.name || '').replace(/ Web$/, ''));
    shader.uniforms.uSchnee.value = nimmt ? wieviel : 0;
    if (nimmt) gesetzt++;
  }
  return gesetzt;
}

function dreiflachMachen(material, skala, normalStaerke) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSkala = { value: skala };
    shader.uniforms.uNormStaerke = { value: normalStaerke };
    shader.uniforms.uSchnee = { value: 0 };
    // Der dauerhafte Fleck: Mitte in xz, Halbmesser, Weichheit des Randes,
    // Staerke. Er liegt immer, unabhaengig vom Jahreszeit-Regler.
    shader.uniforms.uFleck = { value: new THREE.Vector4(FLECK.x, FLECK.z, FLECK.r, FLECK.weich) };
    shader.uniforms.uFleckStaerke = { value: 0 };
    shaderListe.push({ shader, material });
    fleckAnwenden(shader, material);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWeltOrt;
        varying vec3 vWeltNormale;`)
      .replace('#include <project_vertex>', `
        vWeltOrt = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWeltNormale = normalize(mat3(modelMatrix) * objectNormal);
        #include <project_vertex>`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uSkala;
        uniform float uNormStaerke;
        uniform float uSchnee;
        uniform vec4  uFleck;
        uniform float uFleckStaerke;

        // Wie viel Schnee liegt hier? Der Jahreszeit-Regler gilt ueberall,
        // der Fleck nur in seinem Umkreis — und es gilt der groessere Wert,
        // damit der Fleck im Winter nicht als Insel stehenbleibt.
        float schneeHier(vec3 ort) {
          float d = distance(ort.xz, uFleck.xy);
          float fleck = uFleckStaerke
            * (1.0 - smoothstep(uFleck.z - uFleck.w, uFleck.z + uFleck.w, d));
          return max(uSchnee, fleck);
        }
        ${GLSL_HILFE}`)
      .replace('#include <map_fragment>', `
        vec3 dreiGew = dreiGewicht(normalize(vWeltNormale));
        #ifdef USE_MAP
          diffuseColor *= dreiLesen(map, vWeltOrt, dreiGew, uSkala);
        #endif
        float schneeMenge = schneeHier(vWeltOrt);
        if (schneeMenge > 0.001) {
          vec3 wn = normalize(vWeltNormale);
          // Nur nach oben gerichtete Flaechen, und steile Haenge halten
          // weniger als flache — darum der weiche Uebergang statt einer Kante.
          float liegt = smoothstep(0.32, 0.78, wn.y);
          // Etwas Unruhe aus der Textur selbst, damit die Decke nicht
          // wie Farbe aussieht.
          float koernung = 0.86 + 0.14 * fract(sin(dot(vWeltOrt.xz, vec2(12.99, 78.23))) * 43758.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.97) * koernung,
                                 schneeMenge * liegt);
        }`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
          roughnessFactor *= dreiLesen(roughnessMap, vWeltOrt, dreiGew, uSkala).g;
        #endif
        float schneeR = schneeHier(vWeltOrt);
        if (schneeR > 0.001) {
          float liegt = smoothstep(0.32, 0.78, normalize(vWeltNormale).y);
          roughnessFactor = mix(roughnessFactor, 0.92, schneeR * liegt);
        }`)
      .replace('#include <normal_fragment_maps>', `
        #ifdef USE_NORMALMAP
          normal = dreiNormale(normalMap, vWeltOrt, normalize(vWeltNormale),
                               dreiGew, uSkala, uNormStaerke);
        #endif`);
  };
  // Zwei Materialien mit gleichem Schluessel teilen sich ein uebersetztes
  // Programm. Der Massstab steckt im Code, also muss er in den Schluessel.
  material.customProgramCacheKey = () => `dreiflach${skala}`;
  material.needsUpdate = true;
  return material;
}

/* Baut ein Material aus einem Textursatz. */
export function material({ farbe, normale, rauheit, skala = 0.5,
                           normalStaerke = 1.0, grundfarbe = 0xffffff,
                           rau = 1.0, metall = 0.0, ...rest }) {
  const m = new THREE.MeshStandardMaterial({
    color: grundfarbe, roughness: rau, metalness: metall, ...rest });
  if (farbe)   m.map         = textur(farbe, true);
  if (normale) m.normalMap   = textur(normale);
  if (rauheit) m.roughnessMap = textur(rauheit);
  return dreiflachMachen(m, skala, normalStaerke);
}

const G = '/tools/gartenplaner/tex';
const E = '/tools/eicha-kuchl/assets/textures';

// Die drei eigenen Vorlagen. Sie kamen als Fotos: mit Rand, mit Naht und
// nicht quadratisch. werkzeug/nahtlos.py schneidet den Rand weg und zieht
// die Naht zusammen; der Kantensprung sank dabei von 38 auf 15 (Stein),
// von 12 auf 0,6 (Beton) und von 10 auf 2,4 (Holz).
const T = '/assets/villa/texturen';


/* Welches Material des Exports bekommt welchen Satz.
 * Der Massstab ist in 1/Meter: 0.5 = Wiederholung alle 2 m. */
export const ZUORDNUNG = {
  // 'Split-face alpine stone' traegt zwei verschiedene Bauteile — den
  // Hauskoerper und die Stuetzmauer — die verschieden aussehen sollen.
  // Darum steht es nicht hier, sondern unten in NACH_MESH.

  'NK | Mineral plaster': {
    farbe: `${G}/white_stucco_diff_1k.jpg`,
    normale: `${G}/white_stucco_nor_gl_1k.jpg`,
    rauheit: `${G}/white_stucco_rough_1k.jpg`, skala: .35, normalStaerke: .6 },

  'Interior_Wall': {
    farbe: `${G}/white_stucco_diff_1k.jpg`, skala: .35, grundfarbe: 0xf6f5f3 },

  // Terrasse und Plattenbelag.
  'Honed limestone paving': {
    farbe: `${G}/concrete_floor_01_diff_1k.jpg`,
    normale: `${G}/concrete_floor_01_nor_gl_1k.jpg`,
    rauheit: `${G}/concrete_floor_01_rough_1k.jpg`, skala: .5, normalStaerke: .7 },

  'NK | Natural limestone': {
    farbe: `${G}/concrete_pavement_03_diff_1k.jpg`,
    normale: `${G}/concrete_pavement_03_nor_gl_1k.jpg`,
    rauheit: `${G}/concrete_pavement_03_rough_1k.jpg`, skala: .4,
    normalStaerke: .8, grundfarbe: 0xcfcac2 },

  // Holz: Fassadenlattung und Moebel.
  'Wood_Cladding': {
    farbe: `${T}/holz.jpg`, skala: .45, rau: .6, grundfarbe: 0xffffff },

  // Was nach der Aufteilung oben uebrig bleibt — Moebel, Bettgestell —
  // bekommt dieselbe Eiche, aber feiner, damit die Maserung zur
  // Moebelgroesse passt und nicht zur Wand.
  'NK | Timber grain': {
    farbe: `${T}/holz.jpg`, skala: 1.1, rau: .48, grundfarbe: 0xf2e6d2 },

  // Wiese und Waldboden.
  'Terrain_Alpine': {
    farbe: `${G}/lawn_diff_1k.jpg`,
    normale: `${G}/lawn_nor_gl_1k.jpg`,
    rauheit: `${G}/lawn_rough_1k.jpg`, skala: .22, normalStaerke: .5 },

  'Bark': { farbe: `${G}/bark_brown_02_diff_1k.jpg`, skala: 2.5, rau: .95 },

  // Beckenmosaik.
  'Glazed petrol pool mosaic': {
    farbe: `${E}/stone/tiles.jpg`,
    normale: `${E}/stone/tiles.nrm.jpg`, skala: 3.0,
    normalStaerke: .8, rau: .22, grundfarbe: 0x2d6f72 },
};

/* Manche Bauteile teilen sich ein Material, sollen aber verschieden
 * aussehen. Hier zaehlt der Name des Netzes und schlaegt die Zuordnung
 * nach Material. */
export const NACH_MESH = {
  // Der Hauskoerper: Sichtbeton, glatt und hell.
  'Stone_Volume':      'beton',
  'Stone_Volume_Cap':  'beton',
  'Chimney':           'beton',
  'Chimney_Cap':       'beton',
  'Ground_Stone_Front':'beton',
  'Ground_Left_Wall':  'beton',
  // Die Stuetzmauer unter der Terrasse: Natursteinmauerwerk.
  'Plinth_Walls':      'naturstein',

  // 'NK | Timber grain' traegt im Export fast alles Hoelzerne zugleich:
  // Fassadenlattung, Dachuntersicht, Innenboeden, Tuer, Deck, Whirlpool
  // und Moebel. Darum wirkt alles gleich. Hier wird es in vier Flaechen
  // getrennt, die im Bau auch verschiedene Hoelzer waeren.
  'Timber_Wall_Right': 'fassadenholz',
  'Timber_Wall_Left':  'fassadenholz',
  'Timber_Fins':       'fassadenholz',
  'Roof_Soffit':       'fassadenholz',
  'Entrance_Door':     'fassadenholz',
  'Entrance_Grooves':  'fassadenholz',

  'Deck':              'deckholz',
  'HotTub_Shell':      'deckholz',
  'HotTub_Step':       'deckholz',

  'Int_Floor_G':       'innenholz',
  'Int_Floor_U':       'innenholz',

  // Die Sofagestelle: anthrazit statt Holz, damit sie sich vom Deck
  // absetzen, auf dem sie stehen. Die hellen Polster bleiben.
  'Sofa_A_Base':       'anthrazit',
  'Sofa_B_Base':       'anthrazit',
  'Sofa_Arm':          'anthrazit',
  'Coffee_Table':      'anthrazit',
};

export const SAETZE = {
  beton: {
    farbe: `${T}/beton.jpg`, skala: .14, rau: .88, grundfarbe: 0xffffff },
  naturstein: {
    farbe: `${T}/naturstein.jpg`, skala: .95, rau: .93, grundfarbe: 0xffffff },

  // Vier verschiedene Hoelzer statt einem.
  fassadenholz: {
    farbe: `${T}/holz.jpg`, skala: .45, rau: .6, grundfarbe: 0xffffff },
  deckholz: {
    farbe: `${G}/wood_floor_deck_diff_1k.jpg`,
    normale: `${G}/wood_floor_deck_nor_gl_1k.jpg`,
    rauheit: `${G}/wood_floor_deck_rough_1k.jpg`,
    skala: .55, normalStaerke: .7, grundfarbe: 0xb08b63 },
  innenholz: {
    farbe: `${E}/wood/hinoki-planks.jpg`, skala: .5, rau: .45,
    grundfarbe: 0xf0e2cc },

  anthrazit: {
    farbe: `${G}/grey_cartago_03_diff_1k.jpg`,
    rauheit: `${G}/grey_cartago_03_rough_1k.jpg`,
    normale: `${G}/grey_cartago_03_nor_gl_1k.jpg`,
    skala: 1.6, normalStaerke: .4, rau: .62, grundfarbe: 0x6d6f73 },
};

/* Ersetzt im geladenen Modell jedes zugeordnete Material.
 * Gibt zurueck, was ersetzt wurde und was nicht — damit sichtbar bleibt,
 * welche Materialien noch die eingebrannte Textur tragen. */
export function anwenden(wurzel) {
  const fertig = new Map();
  const ersetzt = new Set(), gelassen = new Set();

  wurzel.traverse((o) => {
    if (!o.isMesh) return;
    const liste = Array.isArray(o.material) ? o.material : [o.material];
    const nachMesh = NACH_MESH[o.name];
    const neu = liste.map((alt) => {
      if (!alt) return alt;
      const roh = (alt.name || '').replace(/ Web$/, '');
      // Ein Treffer nach Netzname geht vor; so bekommen Hauskoerper und
      // Stuetzmauer aus demselben Material zwei verschiedene Oberflaechen.
      const name = nachMesh || roh;
      const satz = nachMesh ? SAETZE[nachMesh] : ZUORDNUNG[roh];
      if (!satz) { gelassen.add(nachMesh ? `${roh} (${o.name})` : roh); return alt; }
      if (!fertig.has(name)) {
        const m = material(satz);
        m.name = alt.name;
        // Durchsicht und Deckkraft gehoeren zum Bauteil, nicht zur Textur.
        m.transparent = alt.transparent;
        m.opacity = alt.opacity;
        m.side = alt.side;
        fertig.set(name, m);
      }
      ersetzt.add(name);
      return fertig.get(name);
    });
    o.material = Array.isArray(o.material) ? neu : neu[0];
  });

  return { ersetzt: [...ersetzt].sort(), gelassen: [...gelassen].sort() };
}

/* ---------------------------------------------------------------------
 * Wasser.
 *
 * Der Export gibt dem Becken Transmission und IOR, aber keine Bewegung —
 * eine glatte Scheibe, die wie Glas aussieht. Der Gartenplaner loest das
 * mit einer gekachelten Wellennormale, die jedes Bild weiterrueckt; sein
 * Rezept steht hier nachgebaut: vierzehn Sinuswellen auf ein Hoehenfeld
 * addiert, daraus ueber den Mittelwert der Nachbarn die Normale.
 * ------------------------------------------------------------------- */

function wellenNormale(n = 256) {
  // Fester Zufall, damit das Muster zwischen Ladevorgaengen gleich bleibt.
  let z = 5; const zufall = () => (z = (z * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const wellen = Array.from({ length: 14 }, () => ({
    kx: Math.round((zufall() - .5) * 12), ky: Math.round((zufall() - .5) * 12),
    ph: zufall() * 6.283, a: .3 + zufall() }));

  const hoehe = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let s = 0;
    for (const w of wellen) s += w.a * Math.sin((w.kx * x + w.ky * y) / n * 6.283 + w.ph);
    hoehe[y * n + x] = s;
  }

  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), bild = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // Zentrale Differenz, ringsum umlaufend — so bleibt die Kachel nahtlos.
    const dx = hoehe[y*n + (x+1)%n] - hoehe[y*n + (x-1+n)%n];
    const dy = hoehe[((y+1)%n)*n + x] - hoehe[((y-1+n)%n)*n + x];
    const l = Math.hypot(-dx*.35, -dy*.35, 1), i = (y*n + x)*4;
    bild.data[i]   = (-dx*.35/l * .5 + .5) * 255;
    bild.data[i+1] = (-dy*.35/l * .5 + .5) * 255;
    bild.data[i+2] = ( 1   /l * .5 + .5) * 255;
    bild.data[i+3] = 255;
  }
  g.putImageData(bild, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* Auf kleinen Geraeten ohne Durchsicht.
 *
 * three.js zeichnet fuer jedes durchscheinende Material die ganze Szene
 * ein zweites Mal in einen eigenen Puffer. Das ist auf dem Rechner die
 * Haelfte der Bildzeit und auf einem Telefon zu viel. Dort bekommt das
 * Wasser stattdessen eine dichte Farbe mit kraeftiger Spiegelung — man
 * sieht nicht mehr auf den Beckenboden, aber es sieht nach Wasser aus
 * und kostet einen Durchgang statt zwei.
 */
const SCHWACH = Math.min(innerWidth, innerHeight) < 640
             || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);

export function wasserBeleben(wurzel) {
  const welle = wellenNormale();
  const becken = [];
  wurzel.traverse(o => {
    if (!o.isMesh || !o.material) return;
    const name = (o.material.name || '');
    if (!/water|Wasser/i.test(name)) return;

    const alt = o.material;
    const wanne = /HotTub/i.test(o.name);
    // Die Beckentiefe steht in den Metadaten; ohne sie faerbt sich nichts.
    const tief = wanne ? 0.82 : 1.4;

    // Der Export gibt dem Whirlpool eine eigene Wasserfarbe und laesst nur
    // gut ein Drittel Licht hindurch — darum sieht er aus wie Wasser. Das
    // Becken bekam dagegen fast weisses, voll durchlaessiges Material und
    // damit das Aussehen einer Glasscheibe. Es bekommt hier dieselbe
    // Behandlung: eine eigene Farbe und weniger Durchlass, damit man einen
    // Koerper Wasser sieht statt einer Scheibe darueber.
    const farbe = wanne ? alt.color.clone() : new THREE.Color(0.10, 0.42, 0.48);
    if (SCHWACH) farbe.multiplyScalar(0.62);   // dichtes Wasser statt Glas
    const durch = wanne ? (alt.transmission ?? .37) : 0.62;
    const m = new THREE.MeshPhysicalMaterial({
      color: farbe,
      normalMap: welle.clone(),
      // Deutlich staerker als zuvor: bei .32 fing die Oberflaeche kaum
      // Licht und blieb eine dunkle Scheibe.
      normalScale: new THREE.Vector2(.85, .85),
      roughness: 0.035,
      metalness: 0,
      transmission: SCHWACH ? 0 : durch,
      ior: alt.ior ?? 1.333,
      // Tiefe statt eines festen Werts: so viel Wasser steht wirklich
      // darin, und so weit faerbt es.
      thickness: tief,
      attenuationColor: new THREE.Color(0.26, 0.72, 0.74),
      attenuationDistance: tief * 1.6,
      envMapIntensity: 2.0,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      // Ohne Durchsicht traegt die Farbe allein, also dunkler und satter.
      opacity: 1,
      transparent: !SCHWACH,
      side: THREE.FrontSide,
    });
    m.name = alt.name;
    m.normalMap.wrapS = m.normalMap.wrapT = THREE.RepeatWrapping;
    // Das Becken ist 14 m lang und 3,4 m breit: die Kachel soll etwa
    // meterweise sitzen, sonst wird die Welle zum Teppichmuster.
    // Gleicher Massstab in beide Richtungen, sonst werden die Wellen
    // gezerrt: beim 14 x 3,4 m langen Becken war eine Welle viermal so
    // lang wie breit, und gezerrte Wellen sehen nach Stoff aus, nicht
    // nach Wasser. Eine Kachel je 2,2 m.
    const k = new THREE.Box3().setFromObject(o), g = new THREE.Vector3(); k.getSize(g);
    m.normalMap.repeat.set(Math.max(1.5, g.x / 2.2), Math.max(1.5, g.z / 2.2));
    m.normalMap.needsUpdate = true;

    // Eine zweite Wellenlage, gegenlaeufig und anders gross, ueber den
    // Klarlack. Eine Lage allein zieht sichtbar in eine Richtung.
    m.clearcoatNormalMap = welle.clone();
    m.clearcoatNormalMap.wrapS = m.clearcoatNormalMap.wrapT = THREE.RepeatWrapping;
    m.clearcoatNormalMap.repeat.set(m.normalMap.repeat.x * 1.7, m.normalMap.repeat.y * 1.7);
    m.clearcoatNormalScale = new THREE.Vector2(.4, .4);
    m.clearcoatNormalMap.needsUpdate = true;

    o.material = m;
    becken.push(m);
  });

  // Jedes Bild weiterruecken. Die Geschwindigkeiten sind teilerfremd
  // gewaehlt, damit sich das Muster nicht sichtbar wiederholt.
  return (t) => {
    for (const m of becken) {
      // Schraeg und langsam. Teilerfremde Geschwindigkeiten, damit sich
      // das Muster nicht sichtbar wiederholt.
      m.normalMap.offset.set(t * 0.017, t * 0.011);
      if (m.clearcoatNormalMap) m.clearcoatNormalMap.offset.set(-t * 0.009, t * 0.014);
    }
    return becken.length;
  };
}
