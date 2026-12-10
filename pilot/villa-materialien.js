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
function dreiflachMachen(material, skala, normalStaerke) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSkala = { value: skala };
    shader.uniforms.uNormStaerke = { value: normalStaerke };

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
        ${GLSL_HILFE}`)
      .replace('#include <map_fragment>', `
        vec3 dreiGew = dreiGewicht(normalize(vWeltNormale));
        #ifdef USE_MAP
          diffuseColor *= dreiLesen(map, vWeltOrt, dreiGew, uSkala);
        #endif`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        #ifdef USE_ROUGHNESSMAP
          roughnessFactor *= dreiLesen(roughnessMap, vWeltOrt, dreiGew, uSkala).g;
        #endif`)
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
const T = '/pilot/texturen';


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
