// How many of a weapon a submarine has left. "Never runs out" is Infinity in the rules and on the page. A message can't hold that, so it travels as UNLIMITED.
// Both directions are here, and STOCK names the field of `me` (snapshotFor in game.js) that each kind of LOADOUT (rules.js) arrives in. A kind that is
// missing here would arrive as -1 and look like none left: test/stock.test.js checks every one of them.
export const UNLIMITED = -1;
export const STOCK = {
  icbm: 'ib', deep: 'ud', missile: 'ms', hyper: 'hy', mine: 'mn', decoy: 'dn', anti: 'an', sam: 'sm', rockets: 'rs',
  torpedo: ['rk', 0], tomahawk: ['rk', 1], needle: ['rk', 2], nuketorp: ['rk', 3], // in the order of LOADS
  podair: ['la', 1], podshield: ['la', 2], podgun: ['la', 3], // in the order of PODS
};

export const packed = (n) => (n === Infinity ? UNLIMITED : n);
const whole = (n) => (n === UNLIMITED ? Infinity : n), fields = [...new Set(Object.values(STOCK).map((at) => (Array.isArray(at) ? at[0] : at)))];
// Makes the counts of a snapshot's `me` whole again, once it has arrived
export function unpackStock(me) {
  for (const k of fields) if (Array.isArray(me[k])) me[k] = me[k].map(whole); else if (me[k] !== undefined) me[k] = whole(me[k]);
  return me;
}
// How many of one kind are left, by the name that LOADOUT gives it. Undefined where the snapshot says nothing about it
export const stockOf = (me, kind) => { const at = STOCK[kind]; return Array.isArray(at) ? me[at[0]]?.[at[1]] : me[at]; };
