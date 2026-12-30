import test from 'node:test';
import assert from 'node:assert/strict';
import { Faults, whyNot } from '../src/faults.js';

const make = () => { const said = [], told = [], c = { t: 0 }, f = new Faults({ now: () => c.t, log: (...a) => said.push(a), tell: (x) => told.push(x) }); return { f, said, told, c }; };
test('the same error a thousand times is one line in the console, one note for the player and one entry with a count', () => {
  const { f, said, told, c } = make(); for (let i = 0; i < 1000; i++) { c.t = i * 1000; f.report('Picture', new TypeError(`x is ${i * 1.5}`)); }
  assert.equal(said.length, 1); assert.equal(told.length, 1); assert.equal(f.list.length, 1); assert.equal(f.list[0].n, 1000); assert.match(f.text(), /\[Picture\] TypeError: x is 0 \(1000 times\), 0 s to 999 s/);
  f.report('Match', new TypeError('x is 1')); assert.equal(f.list.length, 2, 'from another place it is another one');
});
test('many different errors do not grow the list without end, and the first and last ones stay', () => { const { f } = make(); for (let i = 0; i < 200; i++) f.report('x', new Error(`e${'abcdefghij'[i % 10]}${'abcdefghijklmnopqrst'[Math.floor(i / 10)]}`)); assert.ok(f.list.length <= 30); assert.equal(f.list[0].message, 'eaa'); assert.equal(f.list.at(-1).message, 'ejt'); });
test('what the player need not know is kept quiet, but is in the details', () => { const { f, told } = make(); f.report('Message from a player: act', new Error('bad'), { quiet: true, about: { map: 'normal' } }); assert.equal(told.length, 0); assert.equal(f.seen, false); assert.match(f.text(), /bad/); assert.match(f.text(), /"map":"normal"/); f.report('Message from a player: act', new Error('bad')); assert.equal(told.length, 1); assert.equal(f.seen, true); });
test('the details name the build, the protocol and the place in the code, and anything can be reported', () => { const { f } = make(); f.about.Browser = 'Test'; for (const e of [null, undefined, 'text', 5, {}, new RangeError('r')]) f.report('Start', e); const t = f.text(); assert.match(t, /build \w+, protocol \d+/); assert.match(t, /Browser: Test/); assert.match(t, /RangeError: r/); assert.match(t, /faults\.test\.js/); assert.match(make().f.text(), /No errors/); });
test('why the game did not start', () => {
  for (const [e, gl, where] of [[new Error('Error creating WebGL context.'), false, 'Graphics'], [new TypeError('Failed to fetch'), true, 'Download'], [new Error('fetch for "https://x/sub.glb" responded with 404: '), true, 'Download'], [new TypeError('Load failed'), true, 'Download'], [new TypeError("Cannot read properties of undefined (reading 'loaded')"), true, 'Start'], [undefined, true, 'Start']]) { const [w, text] = whyNot(e, () => gl); assert.equal(w, where); assert.ok(text.length > 40); }
});
