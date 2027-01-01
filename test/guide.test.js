// The guide has a page for everything in the game, and every page has something to show
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTRIES, GUIDE, CREDITS } from '../src/ui/guide.js';
import { SHOWN } from '../src/view/showcase.js';
import { JET } from '../src/sim/constants.js';
import { LOADOUT, WEAPONS } from '../src/sim/rules.js';

const all = [...ENTRIES.keys()];
// What the rules of the game call a thing, where its page is called something else
const PAGE = { icbm: 'slbm', missile: 'cruise', scan: 'drone', jetnuke: 'nukebomb', nuke: 'nukebomb' };

test('every page has a model, and every model a page', () => { assert.deepEqual(all.filter((id) => !SHOWN[id]?.length), []); assert.deepEqual(Object.keys(SHOWN).filter((id) => !ENTRIES.has(id)), []); });
test('a weapon that is carried has a page, and every weapon is carried by something', () => {
  const carried = GUIDE.ships.flatMap(([, list]) => list.flatMap(([, , e]) => e.carries ?? [])); assert.deepEqual(carried.filter((id) => !ENTRIES.has(id)), []);
  assert.deepEqual(GUIDE.weapons.flatMap(([, list]) => list.map(([id]) => id)).filter((id) => !carried.includes(id)), []);
});
test('no page has a hole in it', () => { for (const id of all) { const s = JSON.stringify(ENTRIES.get(id)); assert.ok(!/undefined|NaN|null|\[object/.test(s), `${id}: ${s}`); } });
test('no page has a dash or an old word for a missile in it', () => { for (const id of all) assert.ok(!/—|–|\bnukes?\b|\bICBM\b/i.test(JSON.stringify(ENTRIES.get(id)).replace(/"[a-z]+"/g, '')), id); });
test('everything the host can switch off, every load of a submarine and every load of a jet has a page', () => {
  const names = [...WEAPONS, ...LOADOUT].map(([id]) => id).concat(Object.values(JET.loads).map(([w]) => w)); assert.deepEqual(names.filter((id) => !ENTRIES.has(PAGE[id] ?? id)), []);
});
test('every page still has something to show as a plain model', () => { assert.deepEqual(all.filter((id) => SHOWN[id].every(([, x]) => x.alone === false)), []); });

test('whoever asks to be named is named where players can read it', () => {
  for (const word of ['100STYLE', 'Ian Mason', 'Sebastian Starke', 'Taku Komura', 'https://creativecommons.org/licenses/by/4.0/', 'adapted']) assert.ok(CREDITS.includes(word), word);
});
