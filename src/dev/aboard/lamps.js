// The light of a room for what moves in it, the people above all. The room itself carries its light with it (tools/boat/model/light.py); they get the same light as a soft glow from all sides, taken
// from the room's own picture of itself, and the lamps over the middle of it as two weak lights from above, so that faces and shoulders are shaped by them. In the control room the displays shine on whoever is near them: a weak light in front of every second
// console, one at the helm, one over the table
import * as THREE from 'three';
const GLOW = [...[-19.85, -16.45, -13.9].flatMap((z) => [[-2.28, 4.3, z, 0x86e8b4], [2.28, 4.3, z, 0xa6d2ff]]), [0, 4.05, -22.45, 0x9fd8ff], [0, 3.95, -17.2, 0x62c4f2]], POWER = { white: 0.55, night: 1.5, reserve: 0.9 }; // x, y, z, colour
const TONE = { white: { up: 0xf4f7ff, down: 0x6f7680, sky: 0.85, lamp: 1.9, env: 2.0 }, night: { up: 0xff4a30, down: 0x101820, sky: 0.75, lamp: 0.45, env: 3.0, side: 0x9fd8c4 }, reserve: { up: 0xff5a40, down: 0x240806, sky: 1.1, lamp: 1.1, env: 2.2, side: 0xff8c74 } };
export function lampsFor(scene) {
  const sky = new THREE.HemisphereLight(0xffffff, 0x555555, 1), a = new THREE.DirectionalLight(0xffffff, 1), b = new THREE.DirectionalLight(0xffffff, 1); const glow = GLOW.map(([x, y, z, c]) => { const l = new THREE.PointLight(c, 1, 2.6, 2); l.position.set(x, y, z); return l; }); scene.add(sky, a, b, ...glow); const kept = new Map();
  // With the lamps down, faces are lit by the screens on both sides. Each room has a picture of its own, kept until its light changes
  let soft = null; // kept: given up after each use, its programs were built again at the next change of light, 0.14 s
  return { take(name, room, renderer) {
    let k = kept.get(room); if (k?.name !== name) { const target = (soft ??= new THREE.PMREMGenerator(renderer)).fromCubemap(room.target.texture); k?.target.dispose(); k = { name, target }; kept.set(room, k); } if (scene.environment === k.target.texture) return; scene.environment = k.target.texture;
    const t = TONE[name]; for (const l of glow) l.intensity = POWER[name]; scene.environmentIntensity = t.env; sky.color.set(t.up); sky.groundColor.set(t.down); sky.intensity = t.sky; for (const [l, g] of [[a, 1], [b, -1]]) { l.color.set(t.side ?? t.up); l.intensity = t.lamp; l.position.set(...(t.side ? [g * 5, 0.9, -g * 0.9] : [g * 1.2, 5, g * 1.8])); }
  }, forget(room) { kept.get(room)?.target.dispose(); kept.delete(room); } };
}
