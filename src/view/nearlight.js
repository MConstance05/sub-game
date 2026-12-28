// Light that something small throws on what is round it: a fire, a muzzle flash, a lamp over the sea. three.js's own lights cannot do this, since
// every one of them costs time on everything that is drawn, and one more makes all the materials compile again. Here anyone may ask for as many as
// they like. The few that matter most to the camera are handed to the shaders, which add them to ships, aircraft and land (throughWater in
// seabed.js) and to the sea as a broken path of light on the waves (water.js).
//
//   shine(x, y, z, colour, reach, strength)            in this frame only: call it again in every frame for as long as it burns
//   blink(x, y, z, colour, reach, strength, seconds)   once: it fades out by itself
//
// colour: as 0xff8030. reach: metres, beyond which it lights nothing. strength: 1 is a good lamp, 3 a large fire, 10 an explosion.
// Give a last argument of true to light the sea alone, for something that three.js already lights the ships with.
// By day none of it shows, and the picture is the same as without it. It comes with the night, and with the dusk of the orbital ship
import * as THREE from 'three';
import { shared } from './water.js';
import { lampNight, lampDark } from './lamps.js';
import { NEAR_MOST } from './nearshader.js';

const asked = [], fading = [], colours = new Map(), spare = [];
const colour = (hex) => { let c = colours.get(hex); if (!c) colours.set(hex, (c = new THREE.Color(hex))); return c; };
export const dark = () => Math.max(lampNight.value, Math.min(1, (1 - shared.uDusk.value.g) * 1.6)); // 0 by day to 1 when lamps show best

export function shine(x, y, z, hex, reach, strength, sea = false) {
  if (!(strength > 0) || !(reach > 0) || dark() < 0.02) return;
  const l = spare.pop() ?? {}; l.x = x; l.y = y; l.z = z; l.c = colour(hex); l.reach = reach; l.k = strength; l.sea = sea; asked.push(l);
}
export function blink(x, y, z, hex, reach, strength, seconds, sea = false) { if (dark() >= 0.02) fading.push({ x, y, z, hex, reach, strength, seconds, sea, t: 0 }); if (fading.length > 40) fading.shift(); }
export function clearNear() { fading.length = asked.length = 0; shared.uNear.value = 0; }

// Once a frame, when everything has asked and the camera stands where it will
export function settleNear(dt, camera) {
  lampDark.value = dark();
  for (let i = fading.length - 1; i >= 0; i--) { const f = fading[i], left = 1 - f.t / f.seconds; if (left <= 0) { fading.splice(i, 1); continue; } shine(f.x, f.y, f.z, f.hex, f.reach, f.strength * left * left, f.sea); f.t += dt; }
  const p = camera.position; for (const l of asked) l.worth = (l.k * l.reach * l.reach) / (l.reach * l.reach + (l.x - p.x) ** 2 + (l.y - p.y) ** 2 + (l.z - p.z) ** 2);
  asked.sort((a, b) => b.worth - a.worth); const n = Math.min(NEAR_MOST, asked.length), cut = asked[NEAR_MOST]?.worth ?? 0;
  const night = dark(), lift = night / Math.max(0.25, shared.uDusk.value.g); // the dusk is laid over the finished picture, so what shines in it has to be brighter by as much
  for (let i = 0; i < n; i++) {
    const l = asked[i], k = l.k * lift * (cut ? Math.min(1, (l.worth / cut - 1) * 2) : 1); // the last of them come and go softly
    shared.uNearAt.value[i].set(l.x, l.y, l.z, l.reach); shared.uNearCol.value[i].set(l.c.r * k, l.c.g * k, l.c.b * k, l.sea ? 0 : 1);
  }
  shared.uNear.value = n; spare.push(...asked); asked.length = 0;
}
