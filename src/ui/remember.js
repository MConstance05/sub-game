// What this player last hosted: a standard match or one of their own, and everything chosen for it. It stays in their browser.
// What was stored may be from an older version of the game, or damaged, so nothing of it is trusted.
import { RACKS, cleanRacks } from '../sim/constants.js';
import { cleanMix } from '../sim/hyper.js';
import { cleanPod } from '../sim/skypod.js';
import { START, cleanRules } from '../sim/rules.js';
import { USUAL, cleanMap } from '../sim/maps.js';
import { RANDOM, cleanLayout } from '../sim/layouts.js';

const WINS = 2; // rounds to win, unless the host picks something else
// Settings of the room that stand by themselves: the default, what makes something stored sensible, and the message that tells the room.
// One line here is all it takes for another one to be remembered, sent to a new room and put back by the button
const PLAIN = {
  limited: [false, (v) => v === true, (on) => ({ t: 'limit', on })],
  war: [true, (v) => v !== false, (on) => ({ t: 'war', on })],
  carrier: [false, (v) => v === true, (on) => ({ t: 'carrier', on })],
  bombs: [true, (v) => v !== false, (on) => ({ t: 'bombs', on })], // nuclear bombs for the jets
  roam: [true, (v) => v !== false, (on) => ({ t: 'roam', on })], // the free camera for players who are out for the rest of the round
  map: [USUAL, cleanMap, (map) => ({ t: 'map', map })],
  layout: [RANDOM, cleanLayout, (layout) => ({ t: 'layout', layout })],
};
const plain = (f) => Object.fromEntries(Object.entries(PLAIN).map(([k, how]) => [k, f(k, how)]));
// A choice of torpedoes stored before there were nuclear ones gets those that every boat now takes along, instead of some of what it had most of
function grown(r) {
  if (!Array.isArray(r) || r.length >= RACKS.usual.length) return r; const all = cleanRacks(r); all[3] = RACKS.usual[3];
  while (all.reduce((a, n) => a + n, 0) > RACKS.most) all[all.indexOf(Math.max(...all))]--; return all;
}
const usual = () => ({ kind: 'standard', wins: WINS, ...plain((k, [or]) => or), racks: [...RACKS.usual], hyper: cleanMix(), pod: cleanPod(), custom: cleanRules(START) });

const ROUNDS = [1, 2, 3], rulesOf = (r, or) => cleanRules({ ...or, ...(r && typeof r === 'object' && !Array.isArray(r) && r) });
// Ready-made matches to play alone: [name, what it is, its rules]. Practice is the first
const PRACTICE = { ...START, bots: ['any', 'any', 'any'], ends: false };
export const SETUPS = [
  ['Practice', 'Weapons refill and sunk subs come back. Three enemies hunt you.', PRACTICE],
  ['Free for all', 'The same, but the enemies fight each other as well.', { ...PRACTICE, sides: 'ffa' }],
  ['Battle', 'Weapons run out. Sink all three enemies before they sink you.', START],
].map(([name, what, r]) => [name, what, cleanRules(r)]);
export const WATCHED = [1, 2]; // those that differ when nobody plays: endless, or until one is left
export const setupOf = (r) => SETUPS.findIndex(([, , q]) => JSON.stringify(q) === JSON.stringify(r)); // -1: something of their own
// The match this player plays alone is kept apart from the one they host. Before it was, practice had a few switches of its own on the menu
function soloOf(s, room) {
  const o = s?.solo && typeof s.solo === 'object' ? s.solo : { ...room, custom: { ...PRACTICE, ...(s?.ffa === true && { sides: 'ffa' }), ...(!room.war && { warships: 0 }), ...(!room.bombs && { off: ['jetnuke'] }) } };
  return { watch: o.watch === true, map: cleanMap(o.map), layout: cleanLayout(o.layout), wins: ROUNDS.includes(o.wins) ? o.wins : 1, custom: rulesOf(o.custom, PRACTICE) };
}

// The match settings among everything that is stored. `kind` is missing until this player hosts for the first time
export function remembered(s) {
  const kind = ['standard', 'custom'].includes(s?.kind) ? s.kind : undefined, room = plain((k, [, clean]) => clean(s?.[k]));
  return { kind, wins: kind && ROUNDS.includes(s.wins) ? s.wins : WINS, ...room, racks: cleanRacks(grown(s?.racks)), hyper: cleanMix(s?.hyper), pod: cleanPod(s?.pod), custom: rulesOf(s?.custom, START), solo: soloOf(s, room) };
}
export function hosting(s) { s.kind ??= 'standard'; } // a room is opened
export const forget = (s) => Object.assign(s, usual());
export const isUsual = (s) => Object.entries(usual()).every(([k, v]) => JSON.stringify(s[k]) === JSON.stringify(v));
// What this player takes along, as messages to the room
export const packing = (s) => [{ t: 'racks', racks: s.racks }, { t: 'hatches', hyper: s.hyper }, { t: 'launcher', pod: s.pod }];
// The same as messages to the room, from the standard match it starts with. What it already has changes nothing there
export const orders = (s) => [{ t: 'rules', rules: null }, ...Object.entries(PLAIN).map(([k, [, , tell]]) => tell(s[k])), { t: 'wins', n: s.wins }, ...(s.kind === 'custom' ? [{ t: 'rules', rules: s.custom }] : [])];
