// The name a player typed stands on the breast of their figure, for everybody else aboard
import { test } from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { FIRSTTAPE, TAPES, tapeOf } from '../src/view/crewtapes.js'; import { SURNAMES } from '../src/view/crewcast.js'; import { boat } from './aboard-boat.js';
test('what fits on a tape: capitals, the last word of a long name, never nothing, and no signs that cannot be stitched', () => {
  assert.equal(tapeOf('matt'), 'MATT'); assert.equal(tapeOf('  red  fox '), 'RED FOX'); assert.equal(tapeOf('Captain Nemo Long'), 'LONG'); assert.equal(tapeOf('Wolfeschlegelstein'), 'WOLFESCHLEG'); assert.equal(tapeOf("O'Brien 7"), "O'BRIEN 7"); assert.equal(tapeOf('Zoë 🦈'), 'ZOË');
  for (const q of ['', '   ', '🦈🦈', '<>', null, undefined, 7, {}]) assert.equal(tapeOf(q), null); assert.ok(SURNAMES.length < FIRSTTAPE, 'the players have places of their own');
});
test('the typed name of each player reaches the others, and only as a short text', () => {
  const x = boat(3), seen = []; x.line().take((m) => { if (m.t === 'plan') seen.push(m.people); }); const at = { at: [0, 2.9, -13], yaw: 0, v: 0, out: false };
  x.a.m.send('at', { ...at, called: 'Red Fox' }); x.b.m.send('at', { ...at, called: { no: 1 } }); x.captain.step(0.2); let l = seen.at(-1); assert.equal(l.find((p) => p.id === x.a.m.id).called, 'Red Fox'); assert.ok(!('called' in l.find((p) => p.id === x.b.m.id)));
  x.b.m.send('at', { ...at, called: 'x'.repeat(500) }); x.captain.step(0.2); assert.ok(!('called' in seen.at(-1).find((p) => p.id === x.b.m.id))); x.b.m.send('at', { ...at, called: 'x'.repeat(40) }); x.captain.step(0.2); l = seen.at(-1); assert.equal(l.find((p) => p.id === x.b.m.id).called.length, 16); assert.ok(l.length <= TAPES); x.end();
});
