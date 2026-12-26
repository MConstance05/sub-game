// What the host can choose for a match of their own: enemy submarines and how each fights, warships, and which weapons are allowed.
import { LOADS, RACKS } from './constants.js';

export const MOST = { bots: 6, warships: 3, cargo: 4 };
export const KINDS = [ // how a computer captain fights (PRACTICE.captains); `any` is a surprise
  ['hunter', 'Hunter', 'Comes after you with torpedoes'], ['ghost', 'Ghost', 'Hides on the sea floor and ambushes'],
  ['gunner', 'Gunner', 'Keeps its distance and fires missiles'], ['trapper', 'Trapper', 'Lays mines and leads you over them'], ['any', 'Surprise', 'Any of the four, you find out which'],
];
export const WEAPONS = [
  ['icbm', 'Nuclear missiles'], ['torpedo', 'Torpedoes'], ['needle', 'Needles'], ['tomahawk', 'Tomahawks'], ['missile', 'Missiles'], ['rockets', 'Canister launcher'], ['mine', 'Mines'],
  ['anti', 'Anti-missile missiles'], ['decoy', 'Decoys'], ['scan', 'SeaScan drone'], ['plane', 'Radar plane'], ['heli', 'Helicopter'], ['sam', 'Surface-to-air missiles'],
];
export const BOTS = [['Kestrel', '#ffd75e', 1100], ['Marlin', '#ff6b86', 1500], ['Viper', '#5fe0c0', 2000], ['Osprey', '#a9b4ff', 1300], ['Barracuda', '#d6a06a', 1750], ['Mako', '#c3ccd2', 2200]];
export const START = { bots: ['hunter', 'ghost', 'gunner'], sides: 'team', ends: true, warships: 1, cargo: 2, limited: false, orbital: false, day: false, off: [] };

// Whatever arrives, this gives back rules that make sense
export function cleanRules(r) {
  if (!r || typeof r !== 'object') return null;
  const whole = (v, most, or) => (Number.isInteger(v) ? Math.min(most, Math.max(0, v)) : or), known = (list, v) => list.some(([k]) => k === v);
  return {
    bots: (Array.isArray(r.bots) ? r.bots : []).filter((k) => known(KINDS, k)).slice(0, MOST.bots), sides: r.sides === 'ffa' ? 'ffa' : 'team', ends: r.ends !== false,
    warships: whole(r.warships, MOST.warships, 1), cargo: whole(r.cargo, MOST.cargo, 2), limited: r.limited === true, orbital: r.orbital === true, day: r.day === true, off: [...new Set((Array.isArray(r.off) ? r.off : []).filter((k) => known(WEAPONS, k)))],
  };
}
export const botsOf = (r) => r.bots.map((k, i) => ({ id: `enemy-${i + 1}`, name: BOTS[i][0], color: BOTS[i][1], distance: BOTS[i][2], ...(k !== 'any' && { captain: k }) }));
export const tubesUsed = (r) => LOADS.some((k) => !r?.off?.includes(k)); // is anything allowed that leaves a torpedo tube?
// The same in words, for the lobby
export function describe(r) {
  const list = KINDS.map(([k, name]) => [r.bots.filter((q) => q === k).length, name]).filter(([n]) => n).map(([n, name]) => (n > 1 ? `${n} × ${name}` : name)), some = (n, one, more) => (n ? `${n} ${n > 1 ? more : one}` : `No ${more}`);
  return [
    r.bots.length ? `${some(r.bots.length, 'enemy submarine', 'enemy submarines')} (${list.join(', ')})` : 'No enemy submarines',
    ...(r.bots.length ? [r.sides === 'ffa' ? 'Every sub for itself' : 'Players against the enemy submarines'] : []), r.ends ? 'Last one alive wins the round' : 'Sunk subs come back and weapons refill',
    some(r.warships, 'destroyer', 'destroyers'), some(r.cargo, 'cargo ship', 'cargo ships'), r.off.includes('icbm') ? 'No nuclear missiles' : 'Nuclear missiles allowed',
    ...(r.orbital ? ['Orbital ship: it scans the sea and strikes what it finds'] : r.day ? ['Day and night go by, with a sunset and a sunrise'] : []),
    ...(tubesUsed(r) ? [r.limited ? `Limited torpedoes: up to ${RACKS.most} each` : 'Unlimited torpedoes'] : []),
    ...(r.off.some((k) => k !== 'icbm') ? [`Switched off: ${WEAPONS.filter(([k]) => k !== 'icbm' && r.off.includes(k)).map(([, n]) => n.toLowerCase().replace('seascan', 'SeaScan')).join(', ')}`] : []),
  ];
}
