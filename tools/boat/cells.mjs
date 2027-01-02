// The places where people walk, 30 cm apart, for each zone: node tools/boat/cells.mjs <file.json>. Used by the low lamps (tools/boat/model/lowlamps.py)
import fs from 'node:fs'; import next from '../../src/dev/boats/next.js'; import { bodyOf, reach } from '../../src/dev/boats/fit.js'; import { zoneAt } from '../../src/dev/aboard/zones.js';
const solids = JSON.parse(fs.readFileSync(new URL('../../src/dev/aboard/solids.json', import.meta.url))), out = {}, r1 = (v) => Math.round(v * 100) / 100;
for (const [x, y, z] of reach({ ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: `solid.${i}`, box }))] }, bodyOf(1.79, 0.22)).cells) if (Math.round(x * 10) % 3 === 0 && Math.round(z * 10) % 3 === 0) (out[zoneAt(x, y + 0.5, z)?.id] ??= []).push([r1(x), y, r1(z)]);
fs.writeFileSync(process.argv[2], JSON.stringify(out)); console.log(Object.entries(out).map(([k, l]) => `${k} ${l.length}`).join(', '));
