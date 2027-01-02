// The towed array: a long cable from the stern with a thicker string of microphones on its end. It follows
// wherever the boat has been, link by link, and hangs a little lower the slower the boat goes.
import * as THREE from 'three';
import { ARRAY } from '../sim/constants.js';

const LINKS = 48, SIDES = 7, LINK = ARRAY.length / LINKS, EAR = ARRAY.length * 0.38;
let material;

export function createArray() {
  const place = new Float32Array((LINKS + 1) * SIDES * 3), facing = new Float32Array(place.length), index = [];
  for (let i = 0; i < LINKS; i++) for (let k = 0; k < SIDES; k++) { const a = i * SIDES + k, b = i * SIDES + ((k + 1) % SIDES); index.push(a, a + SIDES, b, b, a + SIDES, b + SIDES); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(place, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('normal', new THREE.BufferAttribute(facing, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setIndex(index);
  material ??= new THREE.MeshStandardMaterial({ color: 0x15181a, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide });
  const o = new THREE.Mesh(geo, material);
  o.frustumCulled = false; // its points move, not the object
  const at = Array.from({ length: LINKS + 1 }, () => new THREE.Vector3());
  const way = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), last = new THREE.Vector3(), BEND = Math.cos(0.16);
  let begun = false, paid = 0;

  // `from` is where it leaves the stern and `back` points aft; without them it has been cut and sinks. `out` runs from 0 to 1
  o.userData.follow = (from, back, out, speed, dt, floorAt) => {
    // Its length arrives in steps of a hundredth, 2.4 m; passed on as they are they would throw the free end about
    const was = paid; paid = begun ? paid + Math.max(-0.13 * dt, Math.min(0.13 * dt, out - paid)) : out; out = Math.max(paid, 0.001);
    if (!begun) { begun = true; at.forEach((p, i) => p.copy(from).addScaledVector(back, i * LINK * out)); }
    if (from) at[0].copy(from); else at[0].y -= 3.5 * dt;
    const sink = from ? 2.4 / (1 + Math.max(0, speed) * 0.55) : 3.5, link = LINK * out;
    for (let i = 1; i <= LINKS; i++) {
      const p = at[i], before = at[i - 1];
      p.y -= sink * dt * (0.4 + i / LINKS);
      way.subVectors(p, before);
      const d = way.length();
      // Pulled along; and the sea holds it stretched, also as it is paid out faster than the boat runs (then a link can come out past the next one), or it would pile up and hang straight down behind the tube
      if (d > link && !(paid > was && from)) p.copy(before).addScaledVector(way, link / d); else if (from) { way.multiplyScalar(0.3 * Math.min(1, Math.max(0, way.dot(back)) / link) / Math.max(d, link)).add(back).addScaledVector(UP, -Math.min(1.4, sink * 0.5 / Math.max(speed, 0.3)) * (0.4 + i / LINKS)).normalize(); p.copy(before).addScaledVector(way, link); }
      const near = i * link < 16; // the first metres run past the propeller, which is to one side of the tube, so they bend least
      if (from && (near || i < 9)) { // it leaves the tube straight aft and bends from there, so it never lies across the fins or the propeller
        way.subVectors(p, from); const along = way.dot(back), wide = way.addScaledVector(back, -along).length(), least = Math.max(wide * (near ? 2.1 : 0.35), 0);
        if (along < least) p.copy(from).addScaledVector(back, least).add(way);
        way.subVectors(p, before); const l = way.length(); if (l > link) p.copy(before).addScaledVector(way, link / l);
      }
      if (from) { // a cable has no corners: each link may turn only so far from the one before it
        way.subVectors(p, before).normalize(); if (i === 1) last.copy(back); const c = way.dot(last);
        if (c < BEND) { way.addScaledVector(last, -c); if (way.lengthSq() < 1e-8) way.copy(UP).negate(); way.normalize().multiplyScalar(Math.sqrt(1 - BEND * BEND)).addScaledVector(last, BEND); p.copy(before).addScaledVector(way, link); } last.copy(way);
      }
      if (i % 3 === 0 || link < 2) p.y = Math.max(p.y, floorAt(p.x, p.z) + 1);
    }
    for (let i = 0; i <= LINKS; i++) {
      way.subVectors(at[Math.max(0, i - 1)], at[Math.min(LINKS, i + 1)]);
      if (way.lengthSq() < 1e-6) way.set(0, 0, 1);
      side.crossVectors(way.normalize(), UP).normalize(); up.crossVectors(side, way);
      const thick = i === LINKS ? 0.02 : 0.07 + 0.07 * THREE.MathUtils.smoothstep(EAR - (LINKS - i) * link, 0, 3); // its end with the microphones comes out first, the thinner cable after it
      for (let k = 0; k < SIDES; k++) {
        const a = (k / SIDES) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), n = (i * SIDES + k) * 3;
        facing[n] = side.x * c + up.x * s; facing[n + 1] = side.y * c + up.y * s; facing[n + 2] = side.z * c + up.z * s;
        place[n] = at[i].x + facing[n] * thick; place[n + 1] = at[i].y + facing[n + 1] * thick; place[n + 2] = at[i].z + facing[n + 2] * thick;
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
  };
  o.userData.dispose = () => geo.dispose();
  return o;
}
