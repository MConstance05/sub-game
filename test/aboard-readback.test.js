// What is read back from a canvas must not lie on the graphics card: the page would stand still until the card has caught up (up to 74 ms, the first time inside)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';

const dir = new URL('../src/dev/aboard/', import.meta.url);
test('every canvas aboard that is read back is kept where the page can read it at once', () => {
  let read = 0;
  for (const f of fs.readdirSync(dir, { recursive: true }).filter((n) => n.endsWith('.js'))) {
    const s = fs.readFileSync(new URL(f.replaceAll('\\', '/'), dir), 'utf8');
    for (const name of new Set([...s.matchAll(/\b(\w+)\.getImageData\(/g)].map((m) => m[1]))) {
      const made = [...s.matchAll(new RegExp(`\\b${name} = [^;]*?getContext\\('2d'([^)]*)\\)`, 'g'))]; read++;
      assert.ok(made.length, `${f}: where does ${name} come from?`); for (const m of made) assert.match(m[1], /willReadFrequently: true/, `${f}: ${name} is read back`);
    }
  }
  assert.ok(read >= 4, 'the search finds nothing any more');
});
