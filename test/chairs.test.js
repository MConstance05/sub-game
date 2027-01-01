import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHAIRS, chairAt, takeOut } from '../src/dev/aboard/crew/chairs.js';
import { LIFE } from '../src/dev/aboard/life.js';
import { unpack } from '../src/dev/aboard/read.js';

test('every loose chair is found in the finished room, whole and alone, and nothing of it stays behind', async () => {
  const real = globalThis.fetch; globalThis.fetch = async (u) => new Response(fs.readFileSync(u));
  try { for (const room of new Set(CHAIRS.map((c) => c.zone))) {
    const d = await unpack(`src/assets/aboard/${room}.bin`), p = d.a.position.array, c = d.a.color.array, index = d.a.index.array.slice(), sizes = [];
    for (const q of CHAIRS.filter((o) => o.zone === room)) { const l = takeOut(q, p, c, index); sizes.push(l.length / 3); assert.ok(l.length / 3 > 700, `${room} ${q.id}: ${l.length / 3} triangles`); assert.equal(takeOut(q, p, c, index).filter((v, i, a) => i % 3 === 0 && a[i + 1] !== v).length, 0); }
    assert.ok(Math.max(...sizes) < Math.min(...sizes) * 1.35, `${room}: ${sizes}`);
  } } finally { globalThis.fetch = real; }
});
test('whoever sits in the cabins or the captain\'s room sits on one of them', () => {
  for (const p of LIFE.filter((o) => o.seat && (o.zone === 'cabins' || (o.zone === 'lobby' && o.does === 'read')))) assert.ok(chairAt(p.stand[0], p.y, p.stand[1]), p.id);
});
