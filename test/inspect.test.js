// The model viewer for development: its settings, views and camera, and that the public game has none of it
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { read, write, defaults, PARAMS } from '../src/dev/params.js';
import { SETS, TECH, shotsFor, findShot } from '../src/dev/presets.js';
import { fitClear, fitPoints, matchCamera, seenAt, towards } from '../src/dev/lens.js';

test('the address says the same as the settings, both ways', () => {
  const now = { ...defaults(), model: 'jet', az: 120.5, el: -8, set: { gear: 1, load: 2 }, cam: [1, 2, 3, 4, 5, 6, 7], light: 'night', mode: 'uv', t: 3.25, ui: false }, { out, wrong } = read(write(now));
  assert.deepEqual(wrong, []); assert.deepEqual({ ...defaults(), ...out }, now);
});
test('a wrong setting is reported and not used', () => {
  const { out, wrong } = read('model=sub&zoom=near&light=disco&speling=1'); assert.deepEqual(out, { model: 'sub' }); assert.equal(wrong.length, 3); assert.ok(Object.values(PARAMS).every((p) => p.about));
});
test('every kind has its views, with names of their own', () => {
  for (const kind of Object.keys(SETS)) { const l = shotsFor({ kind }), names = l.map((s) => s.name); assert.equal(new Set(names).size, names.length, kind); for (const s of l) { assert.ok(findShot({ kind }, s.name), s.name); if (s.with) assert.deepEqual(read(write({ ...defaults(), ...s.with })).wrong, []); } }
  assert.ok(shotsFor({ kind: 'ship' }, 'left,30:10').length === 2); assert.throws(() => shotsFor({ kind: 'ship' }, 'nowhere')); assert.ok(TECH.length > 8);
  for (const kind of Object.keys(SETS)) for (const s of shotsFor({ kind }, 'shape')) { assert.equal(s.with.mode, 'form'); assert.deepEqual(read(write({ ...defaults(), ...s.with })).wrong, []); } assert.ok(shotsFor({ kind: 'character' }, 'shape').some((s) => s.name === 'face'));
  const has = (kind, ...n) => n.forEach((q) => assert.ok(SETS[kind].some((s) => s.name.includes(q)), kind + ' ' + q)); has('character', 'face', 'hand', 'clothing', 'bent'); has('marine', 'face', 'fin', 'tail', 'bottom', 'swimming'); has('ship', 'bow', 'stern', 'superstructure', 'deck', 'waterline', 'below');
});
test('a model fills the picture whatever its size, and stays inside', () => {
  for (const size of [0.1, 1, 330]) for (const [az, el] of [[0, 0], [42, 14], [90, 88], [-120, -30]]) {
    const pts = [[-0.1, 0, -1], [0.1, 0, -1], [0, 0.3, 0.2], [0.2, -0.1, 1], [-0.2, -0.1, 1]].map((p) => p.map((v) => v * size)), dir = towards(az, el), f = fitPoints(pts, [0, 0, 0], dir, 30, 16 / 9), eye = f.to.map((v, i) => v + dir[i] * f.d), at = pts.map((p) => seenAt(p, { eye, to: f.to, fov: 30, wide: 16 / 9 }));
    const u = at.map((p) => p[0]), v = at.map((p) => p[1]); assert.ok(Math.min(...u, ...v) > 0 && Math.max(...u, ...v) < 1); assert.ok(Math.max(Math.max(...u) - Math.min(...u), Math.max(...v) - Math.min(...v)) > 0.85);
  }
});
test('something long seen from its end stays in front of the camera', () => {
  const pts = [[0, 0, -50], [6, 6, 0], [-6, -6, 0], [8, 0, 50], [-8, 0, 50]], f = fitClear(pts, [0, 0, 0], towards(0, 0), 30, 16 / 9); assert.ok(f.d > 75 && f.fov < 30); assert.equal(fitClear(pts, [0, 0, 0], towards(90, 0), 30, 16 / 9).fov, 30);
});
test('the camera of a photograph is found again', () => {
  const cam = { eye: [60, 18, -120], to: [2, 6, -10], roll: 3, fov: 41 }, model = [[0, 0, -70], [8, 5, -30], [-8, 5, -30], [0, 30, 0], [9, 2, 40], [-9, 8, 60], [3, 12, 20]], pairs = model.map((p) => ({ model: p, photo: seenAt(p, { ...cam, wide: 1.6 }).slice(0, 2) })), c = matchCamera(pairs, 1.6);
  assert.ok(c.error < 1e-3); assert.ok(Math.abs(c.fov - 41) < 0.5); assert.ok(Math.hypot(...c.eye.map((v, i) => v - cam.eye[i])) < 1.5);
});
test('the game asks for what only developers have in two places, and never in the public build', () => { // the viewer and the next submarine in main.js, and the description of that one where the rules get theirs
  const files = fs.readdirSync('src', { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.js') && !f.startsWith('dev/')), asks = files.filter((f) => /['"`][^'"`]*\/dev\//.test(fs.readFileSync('src/' + f, 'utf8'))); assert.deepEqual(asks.sort(), ['boats/index.js', 'main.js']);
  const line = fs.readFileSync('src/main.js', 'utf8').split('\n').filter((l) => l.includes('/dev/')); assert.ok(line.every((l) => l.trim().startsWith('//') || /^\s*if \(\(import\.meta\.env\.DEV \|\| import\.meta\.env\.VITE_DEBUG\) && /.test(l)));
  const asked = fs.readFileSync('src/boats/index.js', 'utf8').split('\n').filter((l) => /import.*\/dev\//.test(l)); assert.equal(asked.length, 1); assert.match(asked[0], /^if \(import\.meta\.env && \(import\.meta\.env\.DEV \|\| import\.meta\.env\.VITE_DEBUG\) && /);
});
