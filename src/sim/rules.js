// What the host can choose for a match of their own: enemy submarines and how each fights, warships, and which weapons are allowed.
import { LOADS, RACKS, ROUND } from './constants.js';
import { WING } from './carrierplan.js';
import { UNLIMITED } from './stock.js';

export { UNLIMITED };

export const MOST = { bots: 6, warships: 3, cargo: 4 };
// Aircraft carriers. side: whom it fights, 'all', or on the side of the enemy submarines ('bots') or the 'players'. rearm: seconds until a jet that has landed can go up again. nukes: may its jets carry nuclear bombs
export const FLEET = { most: { count: 2, jets: WING.most.jets, helis: WING.most.helis, escorts: 3 }, sides: ['all', 'bots', 'players'], rearm: [60, 120, 240], skills: ['calm', 'usual', 'fierce'], usual: { count: 0, jets: WING.jets, helis: WING.helis, escorts: 1, side: 'all', rearm: 120, skill: 'usual', nukes: false } };
export function cleanFleet(f) {
  const M = FLEET.most, U = FLEET.usual, n = (k) => (Number.isInteger(f?.[k]) ? Math.min(M[k], Math.max(0, f[k])) : U[k]), one = (list, k) => (list.includes(f?.[k]) ? f[k] : U[k]);
  return { count: n('count'), jets: n('jets'), helis: n('helis'), escorts: n('escorts'), side: one(FLEET.sides, 'side'), rearm: one(FLEET.rearm, 'rearm'), skill: one(FLEET.skills, 'skill'), nukes: f?.nukes === true };
}
export const KINDS = [ // how a computer captain fights (PRACTICE.captains); `any` is a surprise
  ['hunter', 'Hunter', 'Comes after you with torpedoes'], ['ghost', 'Ghost', 'Hides on the sea floor and ambushes'],
  ['gunner', 'Gunner', 'Keeps its distance and fires missiles'], ['trapper', 'Trapper', 'Lays mines and leads you over them'], ['any', 'Surprise', 'Any of the four, you find out which'],
];
export const WATCHKINDS = { hunter: 'Hunts with torpedoes', trapper: 'Lays mines and lures others over them' }; // for whoever watches them fight each other
export const WEAPONS = [
  ['icbm', 'SLBMs'], ['torpedo', 'Torpedoes'], ['needle', 'Needles'], ['nuketorp', 'Nuclear torpedoes'], ['tomahawk', 'Tomahawks'], ['missile', 'Cruise missiles'], ['hyper', 'Hypersonic missiles'], ['rockets', 'Canister launcher'], ['podair', 'Launcher: anti-air missiles'], ['podshield', 'Launcher: missile defence'], ['podgun', 'Launcher: close-in gun'], ['mine', 'Mines'],
  ['anti', 'Anti-missile missiles'], ['decoy', 'Decoys'], ['scan', 'SeaScan drone'], ['plane', 'Radar plane'], ['heli', 'Helicopter'], ['jet', 'Fighter jet'], ['jetnuke', 'Nuclear bombs for jets'], ['sam', 'Surface-to-air missiles'],
];
// The full custom loadout: how many of each a submarine carries, chosen by the host for everyone. UNLIMITED never runs out.
// [name, which of WEAPONS it belongs to, what it is called, the most there can be (as many as there are hatches, if it has its own), what a submarine normally has]
export const SILOCOUNT = 16;
export const LOADOUT = [
  ['icbm', 'icbm', 'SLBMs', SILOCOUNT, 1], ['deep', 'icbm', 'Deep SLBMs', SILOCOUNT, 1], ['missile', 'missile', 'Cruise missiles', 12, 8], ['hyper', 'hyper', 'Hypersonic missiles', 12, 4],
  ['torpedo', 'torpedo', 'Torpedoes', 24, UNLIMITED], ['tomahawk', 'tomahawk', 'Tomahawks', 24, 4], ['needle', 'needle', 'Needles', 24, UNLIMITED], ['nuketorp', 'nuketorp', 'Nuclear torpedoes', 12, 2],
  ['rockets', 'rockets', 'Canister launcher loads', 6, 2], ['podair', 'podair', 'Launcher anti-air missiles', 48, 12], ['podshield', 'podshield', 'Launcher missile defence missiles', 63, 21], ['podgun', 'podgun', 'Launcher close-in gun bursts', 72, 24], ['mine', 'mine', 'Mines', 12, 4], ['decoy', 'decoy', 'Decoys', 20, UNLIMITED], ['anti', 'anti', 'Anti-missile missiles', 6, 6], ['sam', 'sam', 'Surface-to-air missiles', 8, 8],
];
export function cleanLoadout(l) {
  if (l && typeof l === 'object' && l.missile !== undefined && l.hyper === undefined) l = { ...l, ...(l.missile === 12 ? { missile: 8 } : { hyper: 0 }) }; // chosen before there were hypersonics: the usual twelve become the usual mix
  const out = Object.fromEntries(LOADOUT.map(([k, , , most, usual]) => { const n = l?.[k]; return [k, n === UNLIMITED ? n : Number.isInteger(n) ? Math.min(most, Math.max(0, n)) : usual]; }));
  if (out.icbm > 0 && out.deep > 0) out.deep = Math.min(out.deep, SILOCOUNT - out.icbm); // the two kinds share the silos
  if (out.missile > 0 && out.hyper > 0) out.hyper = Math.min(out.hyper, 12 - out.missile); // and these two the cruise hatches
  if (out.missile === UNLIMITED && out.hyper === 12) out.hyper = 11; else if (out.hyper === UNLIMITED && out.missile === 12) out.missile = 11; // one hatch at least for a kind that never runs out
  return out;
}
// Weapons that nobody's submarine carries any of, on top of those that are switched off
export const emptyOf = (l) => (l ? [...new Set(LOADOUT.map(([, w]) => w))].filter((w) => LOADOUT.every(([k, of]) => of !== w || l[k] === 0)) : []);
export const BOTS = [['Kestrel', '#ffd75e', 1100], ['Marlin', '#ff6b86', 1500], ['Viper', '#5fe0c0', 2000], ['Osprey', '#a9b4ff', 1300], ['Barracuda', '#d6a06a', 1750], ['Mako', '#c3ccd2', 2200]];
export const START = { bots: ['hunter', 'ghost', 'gunner'], sides: 'team', ends: true, minutes: ROUND.limit / 60, sweeps: true, warships: 1, cargo: 2, limited: false, orbital: false, day: false, off: [], full: false, loadout: cleanLoadout(), fleet: cleanFleet() };

// Whatever arrives, this gives back rules that make sense
export function cleanRules(r) {
  if (!r || typeof r !== 'object') return null;
  const whole = (v, most, or) => (Number.isInteger(v) ? Math.min(most, Math.max(0, v)) : or), known = (list, v) => list.some(([k]) => k === v);
  return {
    bots: (Array.isArray(r.bots) ? r.bots : []).filter((k) => known(KINDS, k)).slice(0, MOST.bots), sides: r.sides === 'ffa' ? 'ffa' : 'team', ends: r.ends !== false, minutes: r.minutes === UNLIMITED ? UNLIMITED : Number.isInteger(r.minutes) ? Math.min(ROUND.most, Math.max(ROUND.least, r.minutes)) : ROUND.limit / 60, sweeps: r.sweeps !== false,
    warships: whole(r.warships, MOST.warships, 1), cargo: whole(r.cargo, MOST.cargo, 2), limited: r.limited === true, orbital: r.orbital === true, day: r.day === true, off: [...new Set((Array.isArray(r.off) ? r.off : []).filter((k) => known(WEAPONS, k)))],
    full: r.full === true, loadout: cleanLoadout(r.loadout), fleet: cleanFleet(r.fleet),
  };
}
export const botsOf = (r) => r.bots.map((k, i) => ({ id: `enemy-${i + 1}`, name: BOTS[i][0], color: BOTS[i][1], distance: BOTS[i][2], ...(k !== 'any' && { captain: k }) }));
export const tubesUsed = (r) => LOADS.some((k) => !r?.off?.includes(k)); // is anything allowed that leaves a torpedo tube?
export const limitOf = (r) => (!r ? ROUND.limit : r.minutes === UNLIMITED ? Infinity : r.minutes * 60); // seconds a round can last
// What a standard match switches off: nothing, unless the host wants no nuclear bombs on the jets
export const standardOff = (bombs) => (bombs ? [] : ['jetnuke']);
const low = (name) => name.toLowerCase().replace('slbm', 'SLBM').replace('seascan', 'SeaScan');
// The same in words, for the lobby
export function describe(r) {
  const list = KINDS.map(([k, name]) => [r.bots.filter((q) => q === k).length, name]).filter(([n]) => n).map(([n, name]) => (n > 1 ? `${n} × ${name}` : name)), some = (n, one, more) => (n ? `${n} ${n > 1 ? more : one}` : `No ${more}`);
  return [
    r.bots.length ? `${some(r.bots.length, 'enemy submarine', 'enemy submarines')} (${list.join(', ')})` : 'No enemy submarines',
    ...(r.bots.length ? [r.sides === 'ffa' ? 'Every sub for itself' : 'Players against the enemy submarines'] : []), r.ends ? 'Last one alive wins the round' : 'Sunk subs come back and weapons refill', ...(r.ends ? [r.minutes === UNLIMITED ? 'Rounds without a time limit' : `Rounds of up to ${r.minutes} minutes, ${r.sweeps ? 'with surveillance sweeps towards the end' : 'without surveillance sweeps'}`] : []),
    some(r.warships, 'destroyer', 'destroyers'), some(r.cargo, 'cargo ship', 'cargo ships'), ...(r.fleet.count ? [`${some(r.fleet.count, 'aircraft carrier', 'aircraft carriers')} with ${some(r.fleet.jets, 'jet', 'jets')}, ${some(r.fleet.helis, 'helicopter', 'helicopters')} and ${some(r.fleet.escorts, 'escort', 'escorts')}`.replaceAll(' No ', ' no ')] : []), r.off.includes('icbm') || (r.full && emptyOf(r.loadout).includes('icbm')) ? 'No SLBMs' : 'SLBMs allowed',
    ...(r.orbital ? ['Orbital ship: it scans the sea and strikes what it finds'] : r.day ? ['Day and night go by, with a sunset and a sunrise'] : []),
    ...(r.full ? [`Every sub carries: ${LOADOUT.filter(([, w]) => !r.off.includes(w)).map(([k, , name]) => `${low(name)} ${r.loadout[k] === UNLIMITED ? '∞' : r.loadout[k]}`).join(', ')}`] : tubesUsed(r) ? [r.limited ? `Limited torpedoes: up to ${RACKS.most} each` : 'Unlimited torpedoes'] : []),
    ...(r.off.some((k) => k !== 'icbm') ? [`Switched off: ${WEAPONS.filter(([k]) => k !== 'icbm' && r.off.includes(k)).map(([, n]) => low(n)).join(', ')}`] : []),
  ];
}
