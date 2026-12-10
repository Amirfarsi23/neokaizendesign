/* Holt Einrichtung aus dem Gartenplaner in die Villa-Szene.
 *
 * Die Modelle liegen dort als {"format":"glb-base64","glb":"..."} — ein
 * vollstaendiges GLB, nur in Base64 verpackt. Sie werden direkt von ihrem
 * Platz unter /tools/ gelesen, nicht noch einmal ins Repo kopiert.
 *
 * Mehrere der Modelle tragen ihren Massstab tief in der Knotenkette, teils
 * um Faktor tausend. Darum wird nach dem Laden gemessen und auf ein
 * angegebenes Mass gebracht, statt den Dateien zu vertrauen.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ORT = '/tools/gartenplaner/models';
const lader = new GLTFLoader();
const geholt = new Map();

export async function laden(name) {
  if (geholt.has(name)) return geholt.get(name).clone(true);

  const d = await (await fetch(`${ORT}/${name}.glb.json`)).json();
  if (d.format !== 'glb-base64') throw new Error(`${name}: ${d.format}`);
  const roh = Uint8Array.from(atob(d.glb), c => c.charCodeAt(0));
  const gltf = await lader.parseAsync(roh.buffer, ORT + '/');

  const o = gltf.scene;
  o.name = name;
  geholt.set(name, o);
  return o.clone(true);
}

/* Misst ein Objekt so, wie es three.js tatsaechlich aufbaut — mit allen
 * Skalierungen der Kette. Das ist die einzige verlaessliche Zahl. */
export function messen(o) {
  o.updateWorldMatrix(true, true);
  const k = new THREE.Box3().setFromObject(o);
  const m = new THREE.Vector3(); k.getSize(m);
  return { breite:+m.x.toFixed(2), hoehe:+m.y.toFixed(2), tiefe:+m.z.toFixed(2),
           boden:+k.min.y.toFixed(2), kasten:k };
}

/* Stellt ein Objekt an einen Ort: auf eine gewuenschte Breite gebracht,
 * um die Hochachse gedreht, und so gehoben, dass es auf dem Boden steht
 * statt darin zu stecken. */
export function stellen(o, { x, y = 0, z, breiteM = null, gier = 0 }) {
  const vor = messen(o);
  if (breiteM) {
    const f = breiteM / Math.max(vor.breite, vor.tiefe);
    o.scale.multiplyScalar(f);
  }
  o.rotation.y = gier * Math.PI / 180;
  o.position.set(0, 0, 0);
  const nach = messen(o);
  o.position.set(x, y - nach.boden, z);
  o.traverse(k => { if (k.isMesh) { k.castShadow = true; k.receiveShadow = true; } });
  return messen(o);
}
