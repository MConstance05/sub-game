// The detailed crew member in the model viewer: what they wear, how they move, how their joints bend, and where things can be hung on them
import * as crewman from '../view/crewman.js';
import { createBody, createActor } from '../view/crewmotion.js';
import { OUTFITS, CREWS } from '../view/crewwear.js';
import { workpiece } from './workpiece.js';
import { personOf, TONES } from '../view/crewpeople.js';
import { shapeNames } from '../view/crewshape.js';
import * as THREE from 'three';

const flag = (k, name, d = 0) => ({ k, name, flag: true, d }), range = (k, name, min, max, d, step) => ({ k, name, min, max, step: step ?? (max - min) / 100, d }), pick = (k, name, names, d = 0) => ({ k, name, names, d });
const COLOURS = { green: [0x2b5f3c, 0x2a5238, 0x1f6a38], yellow: [0xd9a91c, 0xc79a1a, 0xe0ac12], red: [0x9c2622, 0x8c1e1a, 0xb02622], purple: [0x573a86, 0x54307f, 0x5b3a8e], blue: [0x2a529a, 0x24477f, 0x2a5aa8], brown: [0x6a4a2c, 0x6a4a2c, 0x6b4526], white: [0xd4d5cf, 0xcfd0c9, 0xe8e9e4] };
const SETS = Object.keys(OUTFITS), TOUR = [['idle', 2.2], ['walk', 4], ['look', null], ['turn_right', null], ['walk', 3], ['kneel', null], ['work', 6.4], ['rise', null], ['thumbs_up', null], ['turn_right', null], ['turn_right', null]];
// Bends one joint after another as far as it goes, so that the skin and the clothes over it can be judged. Degrees about the axes of the figure, on top of the movement
const TESTS = { 'as it moves': [], 'arms raised to the side': [['clavicle_r', 'z', 26], ['clavicle_l', 'z', -26], ['upperarm_r', 'z', 76], ['upperarm_l', 'z', -76]], 'arms raised in front': [['clavicle_r', 'z', 22], ['clavicle_l', 'z', -22], ['upperarm_r', 'x', 118], ['upperarm_l', 'x', 118]], 'elbows bent': [['lowerarm_r', 'hinge', 118], ['lowerarm_l', 'hinge', 118]], 'head turned': [['neck_01', 'y', -25], ['head', 'y', -45]], 'head down': [['neck_01', 'x', -20], ['head', 'x', -25]], 'thigh raised': [['thigh_r', 'x', 85], ['calf_r', 'x', -95]], 'back bent': [['spine_01', 'x', -22], ['spine_02', 'x', -22], ['spine_03', 'x', -18]], 'as it was modelled': 'rest', 'back turned': [['spine_01', 'y', -15], ['spine_02', 'y', -15], ['spine_03', 'y', -15]] };
export const TEST_NAMES = Object.keys(TESTS);

function bender(rig) {
  const hinge = (b) => { const at = (n) => rig.rest.slice(rig.B[n] * 3, rig.B[n] * 3 + 3), s = b.slice(-2), [p, q, r] = [at(`upperarm${s}`), at(`lowerarm${s}`), at(`hand${s}`)], u = [0, 1, 2].map((c) => q[c] - p[c]), v = [0, 1, 2].map((c) => r[c] - q[c]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n); return n.map((k) => k / l); }; // the line about which the elbow turns: square to upper arm and forearm as they were modelled
  const turn = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, bend = (test, k) => (q, hips) => { if (TESTS[TEST_NAMES[test]] === 'rest') { for (let i = 0; i < q.length; i++) q[i] = i % 4 === 3 ? 1 : 0; for (let c = 0; c < 3; c++) hips[c] = rig.rest[rig.B.pelvis * 3 + c]; return; } for (const [b, ax, deg] of TESTS[TEST_NAMES[test]]) { const i = rig.B[b] * 4, a = (deg * k * Math.PI) / 360, s = Math.sin(a), [x, y, z] = (turn[ax] ?? hinge(b)).map((v) => v * s), w = Math.cos(a), [A, B, C, D] = [q[i], q[i + 1], q[i + 2], q[i + 3]]; q[i] = w * A + x * D + y * C - z * B; q[i + 1] = w * B - x * C + y * D + z * A; q[i + 2] = w * C + x * B - y * A + z * D; q[i + 3] = w * D - x * A - y * B - z * C; } };
  return bend;
}
function make(ctx) {
  const g = crewman.createCrewmen(24); if (!g) return null; const rig = crewman.crewmanRig(), cart = workpiece(), low = ['kneel', 'work', 'rise']; g.add(cart); let who = null, key = '', state = '', at = 0;
  const wearing = (o) => { const base = OUTFITS[SETS[o.set_ ?? 0]], w = new Set(base.wear), give = (k, on, off = []) => { if (o[k] === undefined) return; if (o[k]) { w.add(on); for (const n of off) w.delete(n); } else w.delete(on); };
    give('vest', 'vest'); give('radio', 'radio'); give('belt', 'belt'); give('jersey', 'jersey', ['shirt', 'arms']); if (o.jersey === 0) { w.add('shirt'); w.add('arms'); w.delete('jersey'); } if (o.helmet !== undefined) { give('helmet', 'helmet', ['hair']); if (o.helmet) w.add('hair_low'); else { w.delete('goggles_up'); w.delete('goggles_down'); w.delete('radio'); w.add('hair'); w.add('hair_low'); } } if (o.gloves !== undefined) { give('gloves', 'gloves', ['hands']); if (!o.gloves) w.add('hands'); } if (o.goggles !== undefined) { w.delete('goggles_up'); w.delete('goggles_down'); if (o.goggles === 1) w.add('goggles_up'); if (o.goggles === 2) w.add('goggles_down'); } if ((o.tool ?? low.includes(ctx.state))) w.add('tool'); if (o.nohair) { w.delete('hair'); w.delete('hair_low'); }
    const c = COLOURS[Object.keys(COLOURS)[o.colour]]; return crewman.dressed({ ...base, wear: [...w], ...(c ? { jersey: c[0], vest: c[1], helmet: c[2] } : {}) }); };
  const bend = bender(rig);
  const eye = { position: null, fov: 50 };
  return { o: g, reach: [0.45, 0.95, 0.4], middle: [0, 0.92, 0], tick(dt, t, opt, far) {
    const s = ctx.state || 'idle'; cart.visible = low.includes(s) && !opt.test; const k = JSON.stringify(opt); if (!who || state !== s) { if (who) g.userData.leave(who); state = s; at = 0; key = ''; who = s === 'round' ? createActor(rig, { x: 0, y: 0, z: 0, h: 0, size: 1 }, TOUR) : { x: 0, y: 0, z: 0, h: 0, size: 1, body: createBody(rig, { name: s }) }; }
    if (key !== k) { key = k; who.wear = wearing(opt); } const b = who.body; b.gaze = opt.look !== undefined || opt.nod !== undefined ? [opt.look ?? 0, opt.nod ?? 0] : null; b.blink = opt.blink ?? null; b.near = opt.near ?? 2.5; b.jaw = opt.jaw ?? 0; b.fist = opt.fist ? { l: opt.fist, r: opt.fist } : null; b.lean = opt.lean || opt.pitch ? [opt.lean ?? 0, opt.pitch ?? 0] : null; b.edit = opt.test ? bend(opt.test, opt.much ?? 1) : null; b.breath = opt.breath ?? 1; g.userData.level = ctx.lod ?? (ctx.dist === null ? 0 : null);
    if (s === 'round') who.step(dt); else { b.speed(opt.pace ?? 1); b.step(dt); at += dt; if (!b.clip) b.play('idle'); if (b.done && at > b.length + 0.6) { b.play('idle', { over: 0 }); b.play(s, { over: 0 }); at = 0; } if (opt.root && b.travel) { who.x += b.travel[0]; who.z += b.travel[1]; } }
    eye.position = g.position.clone(); eye.position.y += 1; eye.position.z -= far; g.userData.show([who], dt, eye);
  },
  joints: () => { if (!who) return []; const { P, D } = who.body, c = Math.cos(who.h), s = Math.sin(who.h), put = (x, y, z) => [who.x + x * c - z * s, y, who.z + x * s + z * c], list = rig.bones.map((j, i) => ({ name: j.name, p: put(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), from: j.parent }));
    for (const h of crewman.hangers()) { const i = h.bone, v = h.at.map((q, n) => q - rig.rest[i * 3 + n]), [a, b, e, w] = [D[i * 4], D[i * 4 + 1], D[i * 4 + 2], D[i * 4 + 3]], tx = 2 * (b * v[2] - e * v[1]), ty = 2 * (e * v[0] - a * v[2]), tz = 2 * (a * v[1] - b * v[0]); list.push({ name: `on ${h.name}`, p: put(P[i * 3] + v[0] + w * tx + b * tz - e * ty, P[i * 3 + 1] + v[1] + w * ty + e * tx - a * tz, P[i * 3 + 2] + v[2] + w * tz + a * ty - b * tx), from: i }); } return list; } };
}
export function crewEntry() {
  if (!crewman.crewmanReady()) return null; const clips = Object.keys(crewman.crewmanRig().clips);
  return { id: 'crewman', name: 'Flight deck crew member (new)', cat: 'people', kind: 'human', make, states: ['idle', ...clips.filter((c) => c !== 'idle'), 'round'].map((c) => [c]), lods: [1.5, 6, 20, 60],
    opts: [pick('set_', 'Dressed as', SETS), pick('colour', 'Colour of the work', Object.keys(COLOURS), undefined), flag('helmet', 'Helmet and headset', 1), pick('goggles', 'Goggles', ['none', 'on the helmet', 'before the eyes'], 1), flag('vest', 'Float vest', 1), flag('radio', 'Radio', 1), flag('belt', 'Belt', 1), flag('gloves', 'Gloves', 1), flag('tool', 'Spanner'), flag('jersey', 'Jersey (off: shirt)', 1), flag('nohair', 'Without hair'),
      range('look', 'Looks to the side', -1.3, 1.3, 0), range('nod', 'Looks down', -0.6, 0.6, 0), range('blink', 'Eyes closed', 0, 1, 0), range('jaw', 'Mouth open', 0, 4, 0), range('fist', 'Hands closed', 0, 1, 0), range('breath', 'Breathing', 0, 3, 1), range('pace', 'Speed of the movement', 0, 2, 1), pick('test', 'Joint bent', TEST_NAMES), range('much', 'How far bent', 0, 1, 1), range('lean', 'Deck leans to the right', -0.2, 0.2, 0), range('pitch', 'Deck leans forward', -0.2, 0.2, 0)] };
}
// Everybody who works on one ship, side by side in what their work asks for: to compare them with each other and with photographs
export function crewsEntry() {
  if (!crewman.crewmanReady()) return null; const clips = Object.keys(crewman.crewmanRig().clips), names = Object.keys(CREWS);
  const make = (ctx) => {
    const g = crewman.createCrewmen(30); if (!g) return null; const rig = crewman.crewmanRig(), eye = { position: null, fov: 50 }; let list = [], key = '';
    return { o: g, reach: [4.2, 0.95, 1.2], middle: [0, 0.92, 0], tick(dt, t, opt, far) {
      const s = ctx.state || 'idle', k = `${s} ${JSON.stringify(opt)}`; if (k !== key) { key = k; for (const p of list) g.userData.leave(p); let l = CREWS[names[opt.ship ?? 0]]; if (opt.from !== undefined) l = l.slice(opt.from, opt.from + (opt.number ?? 7)); const wide = opt.wide ?? 0.95; list = l.map((n, i) => ({ x: (i - (l.length - 1) / 2) * wide, y: 0, z: 0, h: opt.turn ?? 0, size: 1, wear: crewman.outfitOf(n), body: createBody(rig, { seed: (i * 0.618) % 1, name: s }) })); }
      g.userData.level = ctx.lod ?? (ctx.dist === null ? 0 : null); for (const p of list) { p.body.edit = opt.test ? bender(rig)(opt.test, opt.much ?? 1) : null; p.body.step(dt); } eye.position = g.position.clone(); eye.position.y += 1; eye.position.z -= far; g.userData.show(list, dt, eye);
    } };
  };
  return { id: 'crews', name: 'All crew jobs, side by side (new)', cat: 'people', kind: 'human', make, states: ['idle', ...clips.filter((c) => c !== 'idle')].map((c) => [c]), lods: [1.5, 6, 20, 60], opts: [pick('ship', 'Ship', names), range('from', 'From number', 0, 13, 0, 1), range('number', 'How many', 1, 14, 7, 1), range('wide', 'Metres between them', 0.6, 2, 0.95), range('turn', 'Turned', -3.15, 3.15, 0), pick('test', 'Joint bent', TEST_NAMES), range('much', 'How far bent', 0, 1, 1)] };
}

// The trial of different people (docs/character-diversity.md): faces, builds, skin and height beside each other, or a group of people in one uniform
const ROWS = {
  'three faces': [{}, { face: 'broad' }, { face: 'long' }], 'faces with their skin': [{}, { face: 'broad', tone: 'dark' }, { face: 'long', tone: 'brown' }], 'three skins': [{ tone: 'light' }, { tone: 'brown' }, { tone: 'dark' }],
  'every face in every skin': ['light', 'brown', 'dark'].flatMap((tone) => [null, 'broad', 'long'].map((face) => ({ face, tone }))), 'builds': [{ build: -0.6 }, { build: 0 }, { build: 1 }], 'heights': [{ height: 1.66 }, { height: 1.79 }, { height: 1.92 }],
  'a crew': [{ face: 'long', build: -0.5, height: 1.86, tone: 'light', hair: 'fair' }, { face: 'broad', build: 0.9, height: 1.76, tone: 'dark' }, { build: 0, height: 1.79, tone: 'light' }, { face: 'long', build: 0.5, height: 1.72, tone: 'brown' }, { face: 'broad', build: -0.5, height: 1.69, tone: 'brown' }, { build: 0.8, height: 1.85, tone: 'dark' }, { face: 'broad', mix: ['long', 0.35], build: 0.2, height: 1.9, tone: 'light', eyes: 'brown', hair: 'black' }, { face: 'long', mix: ['broad', 0.35], build: -0.2, height: 1.74, tone: 'dark' }],
};
const PAIRS = ['talk', 'hips', 'talk', 'look', 'ease', 'talk', 'talk', 'ease'];
const BUSY = ['talk', 'hips', 'ease', 'fix', 'come', 'point', 'reach', 'squat'];
export function peopleEntry() {
  if (!crewman.crewmanReady() || !shapeNames('face').length) return null; const clips = Object.keys(crewman.crewmanRig().clips), rows = Object.keys(ROWS), names = Object.keys(OUTFITS), faces = ['as listed', 'approved', ...shapeNames('face')], tones = ['as listed', ...Object.keys(TONES)];
  const make = (ctx) => {
    const g = crewman.createCrewmen(16); if (!g) return null; const eye = { position: null, fov: 50 }; let list = [], key = '';
    return { o: g, reach: [4, 0.95, 1.2], middle: [0, 0.92, 0], tick(dt, t, opt, far) {
      const s = ctx.state || 'idle', k = `${s} ${JSON.stringify(opt)}`; if (k !== key) { key = k; for (const p of list) g.userData.leave(p); let l = ROWS[rows[opt.row ?? 0]]; if (opt.from !== undefined) l = l.slice(opt.from); if (opt.number) l = l.slice(0, opt.number); const wide = opt.wide ?? 0.95;
        list = l.map((q, i) => { const w = { ...q }; if (opt.face) w.face = opt.face === 1 ? null : faces[opt.face]; if (opt.tone) w.tone = tones[opt.tone]; if (opt.build !== undefined) w.build = opt.build; if (opt.height !== undefined) w.height = opt.height; const p = personOf(w), base = OUTFITS[names[(opt.set_ ?? 0) + (opt.each ? i : 0)]], seed = (i * 0.618 + 0.11) % 1;
          let wear = base.wear; if (opt.goggles !== undefined) { wear = wear.filter((n) => !n.startsWith('goggles')); if (opt.goggles) wear.push(opt.goggles === 1 ? 'goggles_up' : 'goggles_down'); } if (opt.bare) { wear = wear.filter((n) => !['helmet', 'hardhat', 'cap', 'combat', 'goggles_up', 'goggles_down', 'radio', 'shades'].includes(n)); if (!wear.includes('hair')) wear.push('hair'); }
          return { x: (i - (l.length - 1) / 2) * wide + (opt.pairs ? (i % 2 ? -0.1 : 0.1) * wide : 0), y: 0, z: 0, h: (opt.turn ?? 0) + (opt.pairs ? (i % 2 ? -1.15 : 1.15) : 0), size: p.size, form: p.form, wear: crewman.dressed({ ...base, wear, ...p.wear }), body: createBody(crewman.crewmanRig(), { seed, name: s === 'busy' ? (opt.pairs ? PAIRS : BUSY)[i % BUSY.length] : s, form: p.form }) }; }); }
      crewman.greyFaces(!!opt.grey); g.userData.level = ctx.lod ?? (ctx.dist === null ? 0 : null); for (const p of list) { p.body.edit = opt.test ? bender(crewman.crewmanRig())(opt.test, opt.much ?? 1) : null; p.body.blink = opt.blink ?? null; p.body.jaw = opt.jaw ?? 0; p.body.step(dt); } eye.position = g.position.clone(); eye.position.y += 1; eye.position.z -= far; g.userData.show(list, dt, eye);
    } };
  };
  return { id: 'people', name: 'Different people (trial)', cat: 'people', kind: 'human', make, states: ['idle', 'busy', ...clips.filter((c) => c !== 'idle')].map((c) => [c]), lods: [1.5, 6, 20, 60], opts: [pick('row', 'Shown', rows), flag('grey', 'Grey, without hair'), flag('bare', 'Nothing on the head'), pick('goggles', 'Goggles', ['none', 'on the helmet', 'before the eyes'], undefined), pick('set_', 'Dressed as', names), flag('each', 'Everybody in other clothes'), flag('pairs', 'Two and two, facing each other'), pick('face', 'Face', faces), pick('tone', 'Skin', tones), range('build', 'Build (slim to heavy)', -0.6, 1, undefined, 0.1), range('height', 'Height', 1.6, 1.98, undefined, 0.01), range('from', 'From number', 0, 8, 0, 1), range('number', 'How many', 1, 9, 9, 1), range('wide', 'Metres between them', 0.2, 2, 0.95), range('turn', 'Turned', -3.15, 3.15, 0), range('blink', 'Eyes closed', 0, 1, undefined), range('jaw', 'Mouth open', 0, 4, 0), pick('test', 'Joint bent', TEST_NAMES), range('much', 'How far bent', 0, 1, 1)] };
}
