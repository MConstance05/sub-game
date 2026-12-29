// Containers that leave a listing ship: never left hanging in the air, and never pulled out from under others
import test from 'node:test';
import assert from 'node:assert/strict';
import { pastUniforms, remember, broken, slid, blown, ownOf, EDGE, REACH } from '../src/view/cargoslide.js';
import { stow } from '../src/view/cargohull.js';

const { crates } = stow(), hits = () => ({ uRoll: { value: 0 }, uTrim: { value: 0 }, ...pastUniforms() });
const lean = (h, roll, from, to, each = () => {}) => { for (let t = from; t < to; t += 1 / 30) { h.uRoll.value = roll(t); remember(h, t); each(t); } };

test('a ship that lies still keeps no container in the air', () => {
  const h = hits(); lean(h, (t) => Math.min(0.3, t * 0.02), 0, 45); let left = 0, stay = 0;
  for (const { at: [x, y, z] } of crates) { const w = slid(h, x, y, z, 0.5, {}); if (!w) left++; else { assert.ok(w.over <= 0 && w.x === 0, `${x} ${y} ${z}`); stay++; } } assert.ok(left > 50, `${left}`); assert.ok(stay > 5, `${stay}`);
});
test('the ones on top go first', () => {
  const h = hits(), when = new Map(); lean(h, (t) => t * 0.01, 0, 60, (t) => { for (const c of crates) if (!when.has(c)) { const w = slid(h, ...c.at, 0.5, {}); if (!w || w.x) when.set(c, t); } });
  for (const c of crates) for (const d of crates) if (c.at[0] === d.at[0] && c.at[2] === d.at[2] && c.at[1] > d.at[1]) assert.ok((when.get(c) ?? 99) <= (when.get(d) ?? 99));
});
test('it goes over the low side, on either side', () => {
  for (const s of [1, -1]) { const h = hits(); let out = 0; lean(h, (t) => s * t * 0.02, 0, 25, () => { const w = slid(h, 0, 20, -30, 0.5, {}); if (w?.over > 0) { out++; assert.ok(w.x * s > EDGE * 0.9 && w.y <= 0); } }); assert.ok(out > 10); }
});
test('one that has long gone is not seen falling by someone who comes later', () => {
  const h = hits(); h.uRoll.value = 0.6; remember(h, 100); assert.equal(slid(h, 0, 20, -30, 0.5, {}), null);
});
test('where she breaks in two nothing vanishes: every container stays, then moves without a jump, and ends in the sea', () => {
  for (const br of [-48, -40, -20, 2, 20, 34]) {
    const h = hits(), u = { hits: { uHits: { value: [] }, uKinds: { value: [] }, uCount: { value: 0 } }, cutAt: br }, near = crates.filter((c) => Math.abs(c.at[2] - br) < REACH), was = new Map(); assert.ok(near.length > 9);
    let fo = 0; for (let t = 100; t < 130; t += 1 / 30) {
      remember(h, t); if (t >= 101) { broken(h, { br, fo }, t); h.uBroke.value.w = fo * 7; h.uTilt.value.set(fo * 0.42, fo * -0.5); fo = Math.min(1, fo + (0.035 / 30) * (1 + 3 * fo)); }
      for (const c of near) {
        const own = ownOf(...c.at), w = slid(h, ...c.at, own, {}), old = was.get(c); assert.ok(!blown(u, ...c.at, own));
        if (t < 103) assert.ok(w && !w.x && !w.y && !w.z, `${br}: ${c.at} moved at ${t}`);
        if (w && old) assert.ok(Math.hypot(w.x - old.x, w.y - old.y, w.z - old.z) < 1.2, `${br}: ${c.at} jumped at ${t}`);
        if (!w && old) assert.ok(old.fall > 40, `${br}: ${c.at} gone at ${t}`); // only deep under water
        was.set(c, w);
      }
    }
    for (const c of near) assert.equal(was.get(c), null, `${br}: ${c.at} is still there`);
  }
});
test('someone who comes after the break sees the gap empty', () => {
  const h = hits(); remember(h, 100); broken(h, { br: 2, fo: 0.75 }, 100); for (const { at } of crates) if (Math.abs(at[2] - 2) < REACH) { const w = slid(h, ...at, ownOf(...at), {}); assert.equal(w, null); }
});
