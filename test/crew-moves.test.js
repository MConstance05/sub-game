// The crew aboard, run without drawing through an ordinary stretch, an emergency and back (tools/boat/crewaudit.mjs). What must never happen again: travelling while seated, jumps, two people in
// one place, somebody left standing with nowhere to go
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const tool = fileURLToPath(new URL('../tools/boat/crewaudit.mjs', import.meta.url)), run = async (name, ...args) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crew-')), file = path.join(dir, `${name}.json`);
  try { await promisify(execFile)(process.execPath, [tool, '--json', file, ...args], { maxBuffer: 1 << 24 }); return JSON.parse(fs.readFileSync(file)); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
};
const share = (o) => (o ? o.bad / o.n : 0), each = (r, k, most, why) => { for (const [id, s] of Object.entries(r.sorts)) assert.ok(share(s[k]) <= most, `${id}: ${why} (${k} ${s[k]?.max.toFixed(2)}, ${(share(s[k]) * 100).toFixed(1)}%, ${s[k]?.at})`); };
const sound = (r) => { each(r, 'seatGo', 0, 'travels while seated'); each(r, 'jump', 0, 'jumps from one place to another'); each(r, 'meets', 0, 'stands inside somebody else'); };

// The owner: forty to fifty-five of the crew up and about, the others resting or at work out of sight
const few = (r) => assert.ok(r.about.least >= 40 && r.about.most <= 55, `${r.about.least} to ${r.about.most} are about`);
test('on an ordinary day people come on duty and go to rest in turns, and about fifty are up', async () => { const r = await run('day', '--unseen', '--seconds', '300'); few(r); assert.ok(r.about.changes >= 4, `${r.about.changes} changes`); assert.deepEqual(r.lost, []); });
test('an emergency sends everybody who is up to their place on foot, and home again', async () => {
  const r = await run('alarm', '--seconds', '110', '--alarm', '7.3', '--over', '50'); few(r); sound(r); assert.deepEqual([r.own.climbs, r.own.eye, r.own.drawn], [true, true, false], 'whoever plays sees their own body on a ladder'); assert.ok(r.own.others > 40); each(r, 'behind', 0.01, 'an arm reaches behind the back');
  each(r, 'hinge', 0.01, 'an elbow bends sideways'); for (const p of r.away) assert.ok(!p.none && p.stuck < 8, `${p.id} is stuck (${p.phase})`);
});
test('a boat that leans and is hit moves nobody over the floor in their seat, or into anybody', async () => { const r = await run('sea', '--seconds', '45', '--roll', '18', '--jolt', '7'); sound(r); assert.ok(r.held.n > 1000 && r.held.holds / r.held.n > 0.6, `${r.held.holds} of ${r.held.n} who stand hold on to something`); });
test('a hole brings the repair team with its gear to the place, and sends away whoever has no work there', async () => {
  const r = await run('breach', '--seconds', '70', '--scene', 'breach'); few(r); sound(r); each(r, 'behind', 0.01, 'an arm reaches behind the back'); assert.deepEqual(r.lost, []);
  for (const who of ['repair.0.lead', 'repair.0.mate']) assert.ok(r.worked.includes(`${who} works`), `${who} never got to the hole`); assert.ok(r.fled.length >= 2, 'nobody left the compartment that took on water');
});

test('a real hit in a match: both teams fetch their gear, walk to the hole and work at it, and nobody goes through a door that holds water back', async () => {
  const r = await run('match', '--seconds', '70', '--scene', 'match'); few(r); sound(r); each(r, 'behind', 0.01, 'an arm reaches behind the back'); assert.deepEqual(r.lost, []);
  for (const id of ['repair.0.lead', 'repair.0.mate']) for (const what of ['fetches', 'works']) assert.ok(r.worked.includes(`${id} ${what}`), `${id} never ${what}`); assert.ok(r.worked.includes('repair.1.lead fetches'));
});
