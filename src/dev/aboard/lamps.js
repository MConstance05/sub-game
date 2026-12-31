// The light of a room for what moves in it, the people above all. The room itself carries its light with it (tools/boat/model/light.py); they get the same light as a soft glow from all sides, taken
// from the room's own picture of itself, and the lamps over the middle of it as two weak lights from above, so that faces and shoulders are shaped by them
import * as THREE from 'three';
const TONE = { white: { up: 0xf4f7ff, down: 0x6f7680, sky: 0.85, lamp: 1.9, env: 2.0 }, night: { up: 0xff4a30, down: 0x101820, sky: 0.42, lamp: 0.62, env: 4.5, side: 0x9fd8c4 }, reserve: { up: 0xff5a40, down: 0x240806, sky: 0.45, lamp: 0.75, env: 1.6, side: 0xff8c74 } };
export function lampsFor(scene) {
  const sky = new THREE.HemisphereLight(0xffffff, 0x555555, 1), a = new THREE.DirectionalLight(0xffffff, 1), b = new THREE.DirectionalLight(0xffffff, 1); scene.add(sky, a, b); let was = '', target = null;
  // With the lamps down, faces are lit by the screens on both sides
  return { take(name, room, renderer) { if (name === was) return; was = name; const t = TONE[name]; sky.color.set(t.up); sky.groundColor.set(t.down); sky.intensity = t.sky; for (const [l, g] of [[a, 1], [b, -1]]) { l.color.set(t.side ?? t.up); l.intensity = t.lamp; l.position.set(...(t.side ? [g * 5, 0.9, -g * 0.9] : [g * 1.2, 5, g * 1.8])); } const p = new THREE.PMREMGenerator(renderer); target?.dispose(); target = p.fromCubemap(room.target.texture); p.dispose(); scene.environment = target.texture; scene.environmentIntensity = t.env; } };
}
