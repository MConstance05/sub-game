// The few people on the deck of the destroyer, only for looks: at the anchor gear, at a boat, with a paint roller, on lookout, by the helicopter pad and on the way from one end to the other.
// While the ship fights they get under cover, and whoever is near a hole or a fire is gone. How they look: peoplefigure.js, how they move: crewmoves.js
import { createPeople, outfit } from './peoplefigure.js';
import { wrapAngle, clamp } from '../sim/constants.js';
import { FORM } from './cargohull.js';
import { Vector3 } from 'three';

const at = new Vector3(), NAVY = 0x18202f, PI = Math.PI, SEEN = 700;
const STEEL = [[-76, 11.3], [-72, 10.72], [-70, 10.46], [-68, 10.21], [-66, 9.96], [-64, 9.72], [-60, 9.28], [-56, 8.89], [-52, 8.53], [-48, 8.22], [-44, 7.95], [-40, 7.72], [-36, 7.53], [-32, 7.38], [-28, 7.28], [-24, 7.22], [-20, 7.2], [80, 7.2]]; // the deck rises towards the bow
export const steelAt = (z) => { for (let i = 1; i < STEEL.length; i++) if (z <= STEEL[i][0]) { const [a, b] = [STEEL[i - 1], STEEL[i]]; return a[1] + ((b[1] - a[1]) * clamp((z - a[0]) / (b[0] - a[0]), 0, 1)); } return 7.2; };
const deckhand = { shirt: NAVY, legs: NAVY, collar: true, on: 'cap', hat: NAVY, gloves: null }, atRopes = { ...deckhand, on: 'hard', vest: 0xc8400f, kind: 'kapok', gloves: 0x6e5a38 };
// who: what they wear, the places they go round (x, z, heading, movement, seconds), and the way to cover while the ship fights. A place without a movement is only passed
export const FOLK = [
  { wear: { job: 'anchor', ...atRopes, hat: 0xe9e9e4 }, round: [[2.75, -61.45, 0, 'wheel', 16], [2.75, -61.4, 0, 'hips', 9], [2.75, -61.45, 0, 'wheel', 12], [3.0, -61.3, -0.7, 'talk', 9]], cover: [[4.7, -60.6], [5.0, -57], [5.6, -55.0], [5.6, -53.7], [6.3, -52.9], [7.0, -47.5], [8.4, -36], [8.6, -30.4]] },
  { wear: { job: 'anchor chief', ...atRopes, hat: 0x1d4c9c }, round: [[2.65, -65.9, -PI / 2, 'hips', 10], [2.65, -65.6, -PI / 2, 'fix', 17], [2.65, -65.9, -PI / 2, 'point', 7], [2.9, -65.7, PI, 'talk', 8]], cover: [[2.95, -64], [4.0, -62.6], [4.9, -60.4], [5.0, -57], [5.6, -55.0], [5.6, -53.7], [6.3, -52.9], [7.0, -47.5], [8.4, -36], [8.6, -31.8]] },
  { wear: { job: 'boat', ...deckhand, on: 'hard', hat: 0x1d4c9c, gloves: 0x6e5a38 }, round: [[7.2, 14.75, 0, 'reach', 14], [7.2, 14.8, 0, 'fix', 16], [6.7, 15.2, 0.5, 'hips', 9]], cover: [[6.6, 15.6]] },
  { wear: { ...deckhand, job: 'painter' }, round: [[-6.84, 1.2, PI / 2, 'paint', 26], [-6.84, 2.3, PI / 2, 'paint', 24], [-7.4, 1.8, PI / 2, 'hips', 7]], cover: [[-6.5, 1.6]] },
  { wear: { job: 'lookout', ...deckhand, vest: 0x20304c, on: 'helmet', hat: 0x39404a }, round: [[8.02, -23.2, PI / 2, 'binos', 34], [8.0, -23.1, PI / 2 + 0.4, 'idle', 8]], stays: true },
  { wear: { job: 'lookout', ...deckhand, vest: 0x20304c, on: 'helmet', hat: 0x39404a }, round: [[-8.0, -23.1, -PI / 2 - 0.3, 'idle', 9], [-8.02, -23.2, -PI / 2, 'binos', 38]], stays: true },
  { wear: { job: 'landing signals', shirt: 0xe0ac12, legs: NAVY, vest: 0xd9a514, hat: 0xe0ac12 }, round: [[-5.2, 57.3, PI, 'ease', 21], [-5.2, 57.3, PI, 'hips', 13], [-5.0, 57.2, PI / 2, 'talk', 11]], pad: true, cover: [[-7.1, 57]] },
  { wear: { job: 'deck handler', shirt: 0x1d4c9c, legs: NAVY, vest: 0x24477f, hat: 0x2a5aa8, gloves: 0x6e5a38 }, holds: 'chocks', round: [[5.4, 57.3, PI, 'idle', 15], [5.4, 57.3, PI, 'squat', 14], [3.4, 57.4, -PI / 2, 'idle', 9]], cover: [[7.1, 57]] },
  { wear: { ...deckhand, job: 'messenger' }, holds: 'toolbag', carries: true, round: [[-6.7, 16.2, 0, 'squat', 13], [-6.4, 25], [-6.4, 34.2], [-7.6, 35.5], [-8.85, 37], [-8.85, 48.6, -PI / 2, 'ease', 11], [-8.85, 37], [-7.6, 35.5], [-6.4, 34.2], [-6.4, 25]], cover: [[-6.5, 25]] },
  { wear: { ...deckhand, job: 'sweeper' }, round: [[3.2, 71, -1.2, 'sweep', 15], [1.6, 71.6, -1.4, 'sweep', 14], [0, 71.4, -1.7, 'sweep', 15], [1.6, 70.4, 1.4, 'idle', 6], [3, 70.4, 0.6, 'hips', 8]], sweeps: true, cover: [[4.5, 57.2]] },
];
// On the container ship, in overalls: at the windlass, talking at the bow, at the paint, sweeping the stern, on the way along the house, and a mate on lookout beside the bridge. `up`: how high somebody stands who is not on the main deck
const overall = { shirt: 0xc8480f, legs: 0xb8420e, on: 'hard', hat: 0xe9e9e4, gloves: 0x6e5a38 };
export const CARGOFOLK = [
  { wear: { ...overall, job: 'seaman' }, round: [[-2.45, -83.2, 0, 'wheel', 15], [-2.45, -83.1, 0, 'hips', 9], [-1.6, -83.0, 0.8, 'talk', 8]], cover: [[-1.6, -83.0]] },
  { wear: { job: 'bosun', ...overall, hat: 0x1d4c9c }, round: [[0.6, -86.8, -PI / 2, 'point', 7], [0.6, -86.8, -PI / 2, 'talk', 11], [0.8, -88.6, 0.3, 'fix', 14], [0.6, -86.8, PI, 'idle', 8]], cover: [[0.4, -83.2]] },
  { wear: { ...overall, job: 'ship painter' }, round: [[-13.12, 52.6, PI / 2, 'paint', 26], [-13.12, 53.8, PI / 2, 'paint', 24], [-13.2, 53.2, -PI / 2, 'hips', 7]], cover: [[-13.1, 56.8]] },
  { wear: { job: 'fitter', ...overall, hat: 0xd9b01c }, holds: 'toolbag', carries: true, round: [[13.1, 50.2, 0, 'ease', 12], [13.1, 60.6, PI, 'hips', 9]], cover: [[13.1, 57.2]] },
  { wear: { job: 'ordinary seaman', ...overall, hat: 0xd9b01c }, round: [[-1.9, 90.9, 1.2, 'sweep', 15], [0, 91.0, 1.4, 'sweep', 14], [1.8, 90.8, 1.7, 'sweep', 15], [0.4, 90.7, PI, 'idle', 7]], cover: [[0, 90.6]] },
  { wear: { job: 'mate', shirt: 0xd6d6d0, legs: NAVY, on: 'cap', hat: 0xd6d6d0, gloves: null }, round: [[11.1, 60.7, PI / 2, 'binos', 30], [11.0, 60.6, PI / 2 + 0.5, 'idle', 9]], stays: true, up: 30.41 },
];
const PLANS = { navy: { folk: FOLK, deck: steelAt }, cargo: { folk: CARGOFOLK, deck: FORM.deck } };
export function newFolk(random = Math.random, folk = FOLK) {
  return folk.map((f, n) => { const k = Math.floor(random() * f.round.length), [x, z, h = 0] = f.round[k]; return { ...f, n, wear: outfit(f.wear, n + 3), at: k, left: random() * 12, x, z, h, v: 0, y: 0, act: 'idle', size: 0.95 + random() * 0.09, hid: 0, look: [0, 0] }; });
}
// fight: the ship is firing or aimed at. heli: null, or how near a helicopter is that comes in or stands on the pad
export function folkStep(T, { fight = false, heli = null, pad = false }, dt) {
  T.calm = fight ? 0 : Math.min(99, (T.calm ?? 99) + dt); const cover = T.calm < 25;
  for (const p of T.list) {
    const hide = !p.stays && (cover || (p.sweeps && (pad || heli !== null))); let to, act = null, face = null, last = true;
    if (hide) { p.hid = Math.max(p.hid, 1); to = p.cover[Math.min(p.hid - 1, p.cover.length - 1)]; last = p.hid >= p.cover.length; } else if (p.hid > 1) { to = p.cover[p.hid - 2]; last = false; } else { p.hid = 0; to = p.round[p.at]; last = to.length > 2; }
    const dx = to[0] - p.x, dz = to[1] - p.z, d = Math.hypot(dx, dz), pace = (hide ? 3.6 : 1.35) * (p.pace ?? 1); let v = 0;
    if (d > 0.06 && !(p.busy && d < 0.12)) { v = last ? Math.min(pace, 0.25 + d * 1.8) : pace; const k = Math.min(1, (v * dt) / d); p.x += dx * k; p.z += dz * k; face = d > 0.3 ? Math.atan2(dx, -dz) : to[2] ?? null; p.busy = false; }
    else if (hide) { if (!last) p.hid++; else act = 'squat'; } else if (p.hid) p.hid--; else if (!last) p.at = (p.at + 1) % p.round.length;
    else { p.busy = true; act = to[3]; face = to[2]; p.left -= dt; if (p.pad && heli !== null) { act = heli < 25 ? 'stop' : 'come'; face = PI; } else if (p.left <= 0) { p.at = (p.at + 1) % p.round.length; p.left = p.round[p.at][4] ?? 0; } }
    p.v += (v - p.v) * Math.min(1, dt * 6); if (face !== null) p.h = wrapAngle(p.h + clamp(wrapAngle(face - p.h), -4.5 * dt, 4.5 * dt)); if (p.v < 0.15 && face !== null && Math.abs(wrapAngle(face - p.h)) > 0.5) act = 'idle';
    p.act = p.v > 2.5 ? 'run' : p.v > 0.3 ? (p.carries && !hide ? 'bag' : 'walk') : act ?? 'idle'; p.y = p.up ?? (p.stays ? 16.31 : (T.deck ?? steelAt)(p.z));
  }
}
// Once a frame for each destroyer or container ship that is drawn. o: the ship, q: what the host says of it
export function shipCrew(stage, o, q, dt, far, plan = 'navy') {
  const u = o.userData, dying = q.lo || q.br !== undefined, away = far > SEEN || (dying && (!u.crew || q.y < -12)) || (!dying && Math.abs(q.r ?? 0) > 0.14) || stage.camera.position.y < 0; if (away) { if (u.crew) u.crew.g.visible = false; return; }
  if (!u.crew) { const list = newFolk(Math.random, PLANS[plan].folk), g = createPeople(list.length, { ship: q.i, kind: plan }); if (!g) return; o.add(g); u.crew = { list, g, deck: PLANS[plan].deck }; const was = u.dispose; u.dispose = () => { g.userData.dispose(); was?.(); }; for (const n of ['launch', 'fire', 'firing', 'rockets', 'tubes']) { const f = u[n]; if (f) u[n] = (...a) => { u.crew.hot = 8; return f(...a); }; } } // whatever it fires sends them to cover
  const T = u.crew; T.g.visible = true; let heli = null; for (const a of stage.aloft ?? []) if (a.ak !== 2 && a.y < 90) { const d = Math.hypot(a.x - q.x, a.z - q.z); if (d < 260) heli = Math.min(heli ?? 999, d); }
  const mark = (q.ht?.length ?? 0) + ',' + (q.bh?.length ?? 0) + ',' + (q.fs?.length ?? 0); if (mark !== T.mark) { T.mark = mark; for (const p of T.list) p.off ||= [...(q.ht ?? []).map((h) => [h[0], h[2], h[3] + 5]), ...(q.fs ?? []).map((f) => [f[0], f[2], 5])].some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < r); }
  folkStep(T, { fight: !!q.gy || (plan === 'cargo' && !!q.ht?.length) || (T.hot = Math.max(0, (T.hot ?? 0) - dt)) > 0, heli: q.hd ? null : heli, pad: !!q.hd }, Math.min(dt, 0.1)); if (dying && (T.quit = (T.quit ?? 0) + (Math.abs(q.r ?? 0) > 0.06 || q.y < -4 ? dt : 0)) > 1) T.list.forEach((p, i) => { p.off ||= T.quit > 1 + i * 1.3; }); // one after another they leave her
  const was = u.cutAt == null ? null : T.list.map((p) => { const h = u.partAt(p.z), { x, z } = p; h.updateMatrix(); at.set(x, p.y, z).applyMatrix4(h.matrix); p.x = at.x; p.y = at.y; p.z = at.z; return [x, z]; });
  T.g.userData.show(T.list, dt, stage.camera); was?.forEach(([x, z], i) => { T.list[i].x = x; T.list[i].z = z; });
}
