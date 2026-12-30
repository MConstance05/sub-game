// Finds what is easily forgotten when something is added: a weapon without a name, picture or count, news nobody listens to, an order nobody carries out, a key nobody is told about,
// a moving thing that jumps instead of gliding. Most of it reads the source, so that it speaks up before anybody has to play it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOADOUT, WEAPONS, KINDS, WATCHKINDS, START, MOST, cleanRules, emptyOf, describe } from '../src/sim/rules.js';
import { STOCK } from '../src/sim/stock.js';
import { icons } from '../src/ui/icons.js';
import { Interpolator } from '../src/net/interp.js';
import { MAPS, cleanMap, USUAL } from '../src/sim/maps.js';
import { LAYOUTS } from '../src/sim/layouts.js';
import { remembered, orders, packing } from '../src/ui/remember.js';
import { PRACTICE } from '../src/sim/constants.js';
import { duel, run, room } from './helpers.js';

const root = fileURLToPath(new URL('..', import.meta.url)), files = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${d}/${f.name}`) : f.name.endsWith('.js') ? [`${d}/${f.name}`] : []));
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8'), all = files('src'), sim = all.filter((f) => f.startsWith('src/sim/')).map(read).join('\n'), page = all.filter((f) => !/^src\/(sim|dev)\//.test(f)).map(read).join('\n');
const main = read('src/main.js'), host = read('src/sim/room.js') + read('src/net/host-worker.js'), words = (text, re) => [...new Set([...text.matchAll(re)].map((m) => m[1]))], without = (l, has) => l.filter((x) => !has.has(x));

test('everything a submarine carries has a name, a picture, a count that can be unlimited and a weapon to switch it off with', () => {
  const off = new Set(WEAPONS.map(([k]) => k)); assert.deepEqual(LOADOUT.map(([k]) => k).sort(), Object.keys(STOCK).sort(), 'src/sim/stock.js: the counts');
  for (const [k, of, name, most, usual] of LOADOUT) { assert.ok(name?.length > 2, `${k} has no name`); assert.ok(icons[k], `${k} has no picture in src/ui/icons.js`); assert.ok(off.has(of), `${of} is not in WEAPONS`); assert.ok(most > 0 && (usual === -1 || (usual >= 0 && usual <= most)), `${k}: numbers`); }
  for (const [k, name] of WEAPONS) { assert.ok(name?.length > 2, k); assert.ok(icons[k] || k === 'jetnuke', `${k} has no picture in src/ui/icons.js`); }
  for (const k of off) assert.ok(new RegExp(`(allowed|barred|off\\.has|off\\??\\.includes)\\(.{0,40}'${k}'|'${k}'`).test(sim.replace(/WEAPONS = \[[^;]*;/, '')), `nothing in the rules asks for ${k}`);
});
test('every weapon the host can switch off is really gone from the match, and named in the lobby', () => {
  for (const [k, name] of WEAPONS) { const { g } = duel({ off: [k] }); assert.equal(g.allowed(k), false); const said = describe(cleanRules({ ...START, off: [k] })).join('. '); if (k !== 'icbm') assert.ok(said.toLowerCase().includes(name.toLowerCase()), `${k}: ${said}`); }
  for (const [k, of] of LOADOUT) assert.ok(emptyOf({ ...Object.fromEntries(LOADOUT.map(([q]) => [q, 0])) }).includes(of), k);
});
test('all news of the match is heard by the page', () => { // in one of the `switch (e.e)`: main.js, jetnews.js, carriernews.js, decknews.js, watch.js
  const told = words(sim, /\be: '(\w+)'/g), heard = new Set([...words(page, /case '(\w+)'/g), ...words(page, /\be\.e === '(\w+)'/g)]); assert.ok(told.length > 100); assert.deepEqual(without(told, heard), []);
});
test('every order the page gives is one the match knows', () => { const given = words(page, /\bact\('(\w+)'/g), known = new Set(words(sim, /'(\w+)'/g)); assert.ok(given.length > 25); assert.deepEqual(without(given, known), []); });
test('the page and the host know each other\'s messages', () => {
  const heard = new Set(words(main.slice(main.indexOf('function onMessage'), main.indexOf('function useMap')), /case '(\w+)'/g)), sent = words(host, /\bt: '(\w+)'/g).filter((t) => t !== 'time'); assert.ok(sent.length > 9); assert.deepEqual(without(sent, heard), [], 'sent by the host, and not heard');
  const known = new Set([...words(host, /case '(\w+)'/g), 'join', 'time', 'part']), said = words(main + read('src/ui/remember.js') + read('src/eyes.js') + read('src/net/session.js'), /(?<!\bc\.)\b(?:send|deliver)\(\{ t: '(\w+)'/g).concat(orders(remembered({})).map((m) => m.t), packing(remembered({})).map((m) => m.t)); assert.ok(said.length > 9); assert.deepEqual(without(said, known), [], 'said by the page, and not known to the host');
});
test('what is chosen on the page is what the match is played with', () => {
  const custom = cleanRules({ ...START, bots: ['ghost', 'gunner'], sides: 'ffa', ends: false, warships: 0, cargo: MOST.cargo, off: ['mine', 'sam'], full: true, loadout: { ...START.loadout, hyper: -1, decoy: 0 } }); assert.deepEqual(cleanRules(JSON.parse(JSON.stringify(custom))), custom, 'nothing is lost on the way');
  const t = room(1), s = remembered({ kind: 'custom', custom, map: 'large' }); for (const m of [...orders(s), ...packing(s)]) t.say(0, JSON.parse(JSON.stringify(m))); const l = t.last('lobby'); assert.deepEqual(l.rules, custom); assert.equal(l.map, 'large');
  const g = t.start(), me = g.subs.get(t.ids[0]); assert.equal(me.hypers, Infinity); assert.equal(me.decoys, 0); assert.equal(g.allowed('mine'), false); assert.equal(g.allowed('sam'), false); assert.equal(g.subs.size, 3); assert.equal(g.ffa, true); t.end();
});
test('every kind of enemy, map and sea floor is known on both sides', () => {
  for (const [k, name, what] of KINDS) { assert.ok(name && what, k); assert.deepEqual(cleanRules({ ...START, bots: [k] }).bots, [k]); if (k !== 'any') assert.ok(PRACTICE.captains[k], `nobody knows how a ${k} fights`); } for (const k of Object.keys(PRACTICE.captains)) assert.ok(KINDS.some(([q]) => q === k), `${k} can't be chosen`); assert.deepEqual(Object.keys(WATCHKINDS).filter((k) => !KINDS.some(([q]) => q === k)), []);
  for (const k of Object.keys(MAPS)) assert.equal(cleanMap(k), k); assert.ok(MAPS[USUAL]); assert.ok(Object.keys(LAYOUTS).length > 2);
});
test('every key does something the help and the README tell about', () => {
  const table = main.slice(main.indexOf('\nconst KEYS = {'), main.indexOf('\n};', main.indexOf('\nconst KEYS = {'))), keys = words(table, /(?:^|[ ,{])((?:Key|Digit|Shift(?:Digit|Space|C\b)|Tab|Arrow)\w*):/gm); assert.ok(keys.length > 30, `${keys.length}`);
  const help = main.slice(main.indexOf('const CONTROLS'), main.indexOf('const controlsHtml')), readme = read('README.md').split('\n').filter((l) => l.startsWith('| ')).map((l) => l.split('|')[1]).join(' | '), inHelp = words(help, /\['([^']+)',/g).join(' | ');
  const name = (k) => k.replace(/^(Key|Digit)/, '').replace(/^Shift(Digit)?/, ''), arrow = (k) => /^Arrow/.test(k); for (const [where, text] of [['the help', inHelp], ['the README', readme]]) assert.deepEqual(keys.filter((k) => !(arrow(k) ? /←|arrow/.test(text) : new RegExp(`(^|[^A-Za-z0-9])${name(k)}([^A-Za-z0-9]|$)`).test(text))), [], `missing in ${where}`);
});

// Whatever has a place in a snapshot has to glide from one to the next (src/net/interp.js). Those that never move, or move by a rule of their own, are named here
const STILL = ['mn', 'bt', 'ch', 'hf', 'jm', 'jb', 'pr', 'nb'];
test('everything in a snapshot reaches the picture, and what moves is blended', () => {
  const { g } = duel({ traffic: true, war: true }); run(g, 1); const s = g.snapshotFor('a'), lists = Object.keys(s).filter((k) => Array.isArray(s[k])); assert.ok(lists.length > 15);
  const at = (now, x) => ({ ...s, now, ...Object.fromEntries(lists.map((k) => [k, [{ i: 1, k: 1, id: 1, x, y: 0, z: 0, h: 0, p: 0 }]])) }), i = new Interpolator(); i.push(at(1, 0), 1); i.push(at(1.1, 10), 1.1); const o = i.sample(1.18);
  assert.deepEqual(lists.filter((k) => !(k in o)), [], 'never arrives'); assert.deepEqual(lists.filter((k) => !STILL.includes(k) && !(o[k][0]?.x > 0 && o[k][0]?.x < 10)), [], 'would jump: blend it, or name it in STILL if it never moves');
});
