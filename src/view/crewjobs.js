// The crews of all ships: flight deck, hangar, destroyer, cargo ship. Those who place and lead them (deckcrew.js, deckops.js, hangar.js, shipcrew.js) say who stands where and does what.
// Here everybody becomes somebody (crewcast.js, crewpeople.js), puts on what the work asks for (crewwear.js), moves (crewmotion.js), holds what it needs (crewheld.js) and is drawn (crewman.js)
import * as THREE from 'three';
import { createCrewmen, crewmanRig, crewmanWarm, outfitOf, loadCrewman, loadCrewmanClose, crewCard, DETAIL, freeLines, madeLines } from './crewman.js';
import { createBody, mannerOf } from './crewmotion.js';
import { CREWS, OUTFITS, jobOf, restOf } from './crewwear.js';
import { personOf, STYLES } from './crewpeople.js';
import { personAt } from './crewcast.js';
import { loadShapes } from './crewshape.js';
import { createHeld, loadHeld, PART, PROP, REST } from './crewheld.js';
import { lampDark } from './lamps.js';

// Movements that have another name in the file of the people, where `kneel` and `stop` are something else
const NAMES = { kneel: 'crank', stop: 'halt' }, GOES = new Set(['walk', 'run', 'bag']), LOW = new Set(['fix', 'crank', 'ready', 'squat', 'launch', 'sit']), HOLDS = new Set(['crank', 'paint', 'sweep', 'wheel', 'sit', 'reach']); // the last of these touch something that belongs to the ship, so they lean with it
export const moveOf = (act, rig) => { const n = NAMES[act] ?? act; return rig.clips[n] ? n : 'idle'; };
const NEAR = 160, up = new THREE.Vector3(), q = new THREE.Quaternion(), place = new THREE.Matrix4(), ONE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(); // metres within which things in the hand are drawn

export const crews = { match: 0 }; // the number of the match (`who` in the snapshots): it decides who works where
let ready = false, coming = null;
// Fetches all there is of them. renderer: packs their pictures on its card (squeeze.js), a quarter of the memory
export const loadPeople = (renderer = null) => (coming ??= (async () => {
  if (renderer) crewCard(renderer); await Promise.all([loadCrewman(!DETAIL.finest), loadShapes(), loadHeld(DETAIL.pack ? renderer : null)]); if (!DETAIL.finest) await loadCrewmanClose(); ready = true;
})().catch((e) => { coming = null; throw e; }));
export const outfit = (o) => ({ job: o.job }); // the work, by which they dress (crewwear.js)
// One of each kind for the warm-up: nothing to see, but the graphics card gets to know them
export function peopleWarm() { if (!ready) return []; const held = createHeld(1), g = crewmanWarm(Object.keys(CREWS).flatMap(seen)); held.count = 1; held.setMatrixAt(0, new THREE.Matrix4()); return [...g, held]; }
// What may be seen together on one ship, with everybody's hair: those with something on their head, and those without. They are drawn as two groups, so that nobody under a helmet pays for the hair of the few who show it. The few on a destroyer or a cargo ship are one group: a second would double their draw calls, and hair costs them next to nothing
const isBare = (name) => !OUTFITS[name].wear.some((w) => ['helmet', 'hardhat', 'cap', 'combat'].includes(w));
const seen = (crew) => { const beards = crew === 'cargo' ? ['beard'] : ['moustache'], some = [...Object.keys(STYLES).flatMap((style) => beards.map((beard) => ({ face: 'first', style, beard }))), ...['bun', 'braid'].map((style) => ({ face: 'oval', style }))].map(personOf); return (crew === 'carrier' ? [false, true] : [null]).map((bare) => CREWS[crew].filter((n) => bare === null || isBare(n) === bare).flatMap((n) => some.flatMap((p) => [p.wear(n), p.wear(n, 0, true)]))).filter((l) => l.length); };

// How the hands and the head of the figure that the things in hand were made for lie in ours
const S = Math.SQRT1_2, V = (a) => new THREE.Vector3(...a), basis = (d, n) => { const x = d.clone().normalize(), y = n.clone().addScaledVector(x, -n.dot(x)).normalize(); return new THREE.Matrix4().makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)); };
let fits = null; function fitting(rig) {
  if (fits) return fits; const rest = (n) => V(rig.rest.slice(rig.B[n] * 3, rig.B[n] * 3 + 3)), old = (n) => V(REST[n]); fits = [];
  for (const [s, g] of [['r', 1], ['l', -1]]) { const d = rest(`middle_01_${s}`).sub(rest(`hand_${s}`)), across = rest(`index_01_${s}`).sub(rest(`pinky_01_${s}`)), palm = new THREE.Vector3().crossVectors(d, across), bent = rest(`middle_03_${s}`).sub(rest(`middle_01_${s}`)); if (palm.dot(bent) < 0) palm.negate();
    const turn = basis(d, palm).multiply(basis(V([g * S, -S, 0]), V([-g * S, -S, 0])).transpose()); fits.push([`hand_${s}`, rig.B[`hand_${s}`], turn.multiply(new THREE.Matrix4().makeTranslation(old(`hand_${s}`).negate()))]); }
  const eyes = rest('eye_l').add(rest('eye_r')).multiplyScalar(0.5).sub(rest('head')); fits.push(['head', rig.B.head, new THREE.Matrix4().makeTranslation(eyes.sub(V([0, 1.665, -0.085])))]); return fits;
}
const bones = {}, hold = (body) => { for (const [n, b, fit] of fitting(body.rig)) (bones[n] ??= new THREE.Matrix4()).compose(at.set(body.P[b * 3], body.P[b * 3 + 1], body.P[b * 3 + 2]), q.set(body.D[b * 4], body.D[b * 4 + 1], body.D[b * 4 + 2], body.D[b * 4 + 3]), ONE.set(1, 1, 1)).multiply(fit); return bones; };

const GRIP = { l: 1, r: 1 }, shines = (p) => p.wands && lampDark.value > 0.05 && p.act !== 'walk'; // with light wands in the hands, once it is dark
// Room for `count` people, to hang on a ship; null if they could not be fetched. crew: whose they are, { ship: its number, kind: carrier, navy or cargo }
// drives(m, dt) on one of the list: it moves that body (m.body) itself, instead of `act`
// show(list, dt, camera): each of the list is { x, y, z, h, v, act, look, wear (from outfit), n, off }, in the ship's own directions; `act` names the movement
export function createPeople(count, crew = { ship: 0, kind: 'carrier' }) {
  if (!ready) return null; const rig = crewmanRig(), g = createCrewmen(count), draw = g.userData.show, done = g.userData.dispose, who = new Map(), list = [], held = createHeld(count), heads = [], bald = []; let bare = null; g.add(held); let turn = 0; const FITS = new Set(['wheel', 'sit', 'reach', 'paint']);
  const join = (p, i) => {
    const name = moveOf(p.act, rig), place = p.place ?? i, job = jobOf(p, i), told = personAt(crews.match, crew.ship, crew.kind, place, !!p.round?.some((s) => FITS.has(s[3])) || p.act === 'sit' || crew.kind === 'carrier' && place >= 100), who_ = personOf(told), manner = mannerOf(told.n, who_), seed = (told.n * 7.31) % 1;
    const m = { size: who_.size, form: who_.form, wear: who_.wear(job, (p.n ?? i) % 3, restOf(p)), body: createBody(rig, { seed, name, form: who_.form, manner }), manner, act: p.act, turn: 0, bare: crew.kind === 'carrier' && isBare(job), person: told }; p.pace = manner.pace; m.body.seek(seed * m.body.length); who.set(p, m); return m;
  };
  g.userData.show = (people, dt, camera) => {
    turn++; list.length = 0; g.updateWorldMatrix(true, false); up.set(0, 1, 0).applyQuaternion(g.getWorldQuaternion(q).invert());
    for (const [i, p] of people.entries()) {
      const m = who.get(p) ?? join(p, i), b = m.body, name = moveOf(p.act, rig); m.turn = turn; m.off = p.off; list.push(m); if (p.off) continue; m.x = p.x; m.y = p.y; m.z = p.z; m.h = p.h; if (p.drives) { p.drives(m, dt); m.x = p.x; m.y = p.y; m.z = p.z; m.h = p.h; continue; } // moved by somebody else, who keeps a figure for that body
      if (name !== b.clip) { const low = LOW.has(name) !== LOW.has(b.clip); b.play(name, { steps: !GOES.has(name), over: low ? 0.55 : 0.35, at: GOES.has(name) && GOES.has(b.clip) ? (b.time / b.length) % 1 * rig.clips[name].n / rig.clips[name].fps : GOES.has(name) ? 0 : ((m.n = (m.n ?? i) + 0.618) % 1) * 0.2 }); }
      b.speed(GOES.has(name) ? Math.min(1.7, Math.max(0.55, (p.v ?? 0) / (b.v * m.size))) : 0.90 + 0.2 * ((m.person.n * 13.7) % 1)); b.gaze = p.look && (p.look[0] || p.look[1]) ? [-p.look[0], p.look[1]] : null; b.near = b.gaze ? 40 : 2.5; b.fist = shines(p) ? GRIP : null; b.step(Math.min(dt, 0.1));
      if (HOLDS.has(name)) b.lean = null; else { const s = Math.sin(p.h), c = Math.cos(p.h); b.lean = [-Math.asin(up.x * c + up.z * s), -Math.asin(up.x * s - up.z * c)]; } // they stand upright on a deck that leans
    }
    if (who.size > people.length) for (const [p, m] of who) if (m.turn !== turn) who.delete(p); // who has left
    heads.length = bald.length = 0; for (const m of list) (m.bare ? bald : heads).push(m); draw(heads, dt, camera); if (bald.length && !bare) g.add(bare = createCrewmen(2)); bare?.userData.show(bald, dt, camera); let k = 0; at.copy(camera.position); g.worldToLocal(at); const ex = at.x, ey = at.y, ez = at.z;
    for (const [i, p] of people.entries()) {
      if (p.off) continue; const thing = PROP[p.act], wands = shines(p); if ((!thing && !wands) || Math.hypot(p.x - ex, p.y - ey, p.z - ez) > NEAR) continue; const m = list[i], b = m.body;
      held.userData.put(k++, place.compose(at.set(p.x, p.y, p.z), q.setFromAxisAngle(UP, -p.h), ONE.setScalar(m.size ?? 1)), p.act, (b.time / (rig.clips[b.clip].n / rig.clips[b.clip].fps)) % 1, (thing ? 2 ** PART[(p.act === 'bag' && p.holds) || thing] : 0) + (wands ? 2 ** PART.wands : 0), hold(b));
    } held.userData.done(k);
  };
  g.userData.dispose = () => { held.userData.dispose(); bare?.userData.dispose(); done(); who.clear(); }; g.userData.crew = () => [...who.values()]; g.userData.places = () => [madeLines(), freeLines()]; return g;
}
