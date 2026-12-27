// What this player last hosted: a standard match or one of their own, and everything chosen for it. It stays in their browser.
// What was stored may be from an older version of the game, or damaged, so nothing of it is trusted.
import { RACKS, cleanRacks } from '../sim/constants.js';
import { START, cleanRules } from '../sim/rules.js';
import { USUAL, cleanMap } from '../sim/maps.js';
import { RANDOM, cleanLayout } from '../sim/layouts.js';

export const WINS = { standard: 2, custom: 1 }; // rounds to win, unless the host picks something else
// Settings of the room that stand by themselves: the default, what makes something stored sensible, and the message that tells the room.
// One line here is all it takes for another one to be remembered, sent to a new room and put back by the button
const PLAIN = {
  limited: [false, (v) => v === true, (on) => ({ t: 'limit', on })],
  war: [true, (v) => v !== false, (on) => ({ t: 'war', on })],
  bombs: [true, (v) => v !== false, (on) => ({ t: 'bombs', on })], // nuclear bombs for the jets
  map: [USUAL, cleanMap, (map) => ({ t: 'map', map })],
  layout: [RANDOM, cleanLayout, (layout) => ({ t: 'layout', layout })],
};
const plain = (f) => Object.fromEntries(Object.entries(PLAIN).map(([k, how]) => [k, f(k, how)]));
// A choice of torpedoes stored before there were nuclear ones gets those that every boat now takes along, instead of some of what it had most of
function grown(r) {
  if (!Array.isArray(r) || r.length >= RACKS.usual.length) return r; const all = cleanRacks(r); all[3] = RACKS.usual[3];
  while (all.reduce((a, n) => a + n, 0) > RACKS.most) all[all.indexOf(Math.max(...all))]--; return all;
}
const usual = () => ({ kind: 'standard', wins: WINS.standard, ...plain((k, [or]) => or), racks: [...RACKS.usual], custom: cleanRules(START) });

// The match settings among everything that is stored. `kind` is missing until this player hosts for the first time
export function remembered(s) {
  const kind = ['standard', 'custom'].includes(s?.kind) ? s.kind : undefined, custom = s?.custom && typeof s.custom === 'object' && !Array.isArray(s.custom) ? s.custom : {};
  return { kind, wins: [1, 2, 3].includes(s?.wins) ? s.wins : WINS[kind ?? 'custom'], ...plain((k, [, clean]) => clean(s?.[k])), racks: cleanRacks(grown(s?.racks)), custom: cleanRules({ ...START, ...custom }) };
}
// A room is opened, from the screen for a match of your own or not: which kind of match is it?
export function hosting(s, own) {
  if (!s.kind && !own) s.wins = WINS.standard; // the number stored so far was only for matches of their own
  s.kind = own || s.kind === 'custom' ? 'custom' : 'standard';
}
export const forget = (s) => Object.assign(s, usual());
export const isUsual = (s) => Object.entries(usual()).every(([k, v]) => JSON.stringify(s[k]) === JSON.stringify(v));
// The same as messages to the room, from the standard match it starts with. What it already has changes nothing there
export const orders = (s) => [{ t: 'rules', rules: null }, ...Object.entries(PLAIN).map(([k, [, , tell]]) => tell(s[k])), { t: 'wins', n: s.wins }, ...(s.kind === 'custom' ? [{ t: 'rules', rules: s.custom }] : [])];
