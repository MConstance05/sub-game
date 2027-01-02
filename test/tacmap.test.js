// The tactical table after a launch: while the door closes again the list of silos at work is empty, and the table must not offer to call anything off
import test from 'node:test'; import assert from 'node:assert/strict'; import { registerHooks } from 'node:module';
registerHooks({ load: (url, context, next) => (/\.(css|webp|woff2)(\?|$)/.test(url) ? { format: 'module', source: 'export default "";', shortCircuit: true } : next(url, context)) }); // the table's lettering comes in as a style sheet
const said = (me, keys = null) => { const words = [], any = new Proxy(() => any, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'fillText' ? (t) => words.push(String(t)) : any), set: () => true }); return { words, any, me, keys }; };
async function strike(me, keys) {
  const s = said(me, keys), was = globalThis.document; globalThis.document = { createElement: () => ({ getContext: () => s.any }) };
  try { const { createTacmap } = await import('../src/dev/aboard/tacmap.js'), t = createTacmap({ me: { x: 0, z: 0, h: 0, d: 20, v: 0, ...me }, c: [], tp: [], msl: [], lost: new Set(), keys: s.keys }, { name: () => '' }); t.view.mode = 'strike'; t.update(0); return s.words.join('|'); } finally { globalThis.document = was; }
}
test('the table offers to call an SLBM off only while one is being prepared', async () => {
  assert.match(await strike({ ip: [12.3, 0, 0, 0] }), /SLBM LEAVES IN 13 s\|CALL OFF/); assert.match(await strike({ iq: [[4.2, 0, 0, 1]] }), /SLBM LEAVES IN 5 s\|CALL OFF/);
  assert.doesNotMatch(await strike({ iq: [] }), /LEAVES|CALL OFF/); assert.doesNotMatch(await strike({}), /LEAVES|CALL OFF/);
});
