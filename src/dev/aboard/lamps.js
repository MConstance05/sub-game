// The light of a room for what moves in it, the people above all. The room itself carries its light with it (tools/boat/model/light.py); they get the same light as a soft glow from all sides, taken
// from the room's own picture of itself, and the lamps over the middle of it as two weak lights from above, so that faces and shoulders are shaped by them
import * as THREE from 'three';
const TONE = { white: { up: 0xf4f7ff, down: 0x6f7680, sky: 0.85, lamp: 1.9, env: 2.0 }, night: { up: 0xff4a30, down: 0x101820, sky: 0.5, lamp: 0.5, env: 4.5 }, reserve: { up: 0xffd9a0, down: 0x201a14, sky: 0.10, lamp: 0.35, env: 1.2 } };
export function lampsFor(scene) {
  const sky = new THREE.HemisphereLight(0xffffff, 0x555555, 1), a = new THREE.DirectionalLight(0xffffff, 1), b = new THREE.DirectionalLight(0xffffff, 1); a.position.set(1.2, 5, 1.8); b.position.set(-1.2, 5, -1.8); scene.add(sky, a, b); let was = '', target = null;
  return { take(name, room, renderer) { if (name === was) return; was = name; const t = TONE[name]; sky.color.set(t.up); sky.groundColor.set(t.down); sky.intensity = t.sky; for (const l of [a, b]) { l.color.set(t.up); l.intensity = t.lamp; } const p = new THREE.PMREMGenerator(renderer); target?.dispose(); target = p.fromCubemap(room.target.texture); p.dispose(); scene.environment = target.texture; scene.environmentIntensity = t.env; } };
}
