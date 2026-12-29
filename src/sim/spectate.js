// Spectators: people in a room who command nothing. They see everything there is, so what they are sent must never reach anybody who still plays.
export const MAX_WATCHERS = 4; // each costs the host a connection, not much more: the picture is worked out once for all of them

// What can be seen or heard somewhere on the map, but is only told to the submarines it concerns. Spectators are everywhere, so they get it too
export const SHOWN = new Set(['launch', 'icbm', 'sam', 'anti', 'rocket', 'podShot', 'breach', 'asroc', 'abm', 'warTube', 'warDrop', 'warPing', 'baits', 'dipPing', 'ping', 'whalePulse', 'blow', 'plunge', 'lit', 'catapult', 'deckDown', 'aaShot', 'jetFired', 'heliDrop', 'hawkUp', 'mineEnd', 'scanEnd', 'buoyEnd', 'hit', 'abmHit', 'antiHit']);
export const forWatchers = (ev) => SHOWN.has(ev.e) && !(ev.e === 'icbm' && !ev.own); // the launch of an SLBM is told twice: whose it is, and that there was one

// Seeing through a player's eyes: a spectator is then sent exactly what that player is, and nothing more. Where the player looks only their own computer
// knows, so it tells the host for as long as somebody looks through it. This is what may be in there, whatever was sent
export const LINGER = 5; // seconds with the wreck, once the player has been sunk
export function cleanLook(m) {
  const n = (v, a, b, or = 0) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : or), turn = (l) => [n(l[0], -7, 7), n(l[1], -1.6, 1.6), n(l[2], 0.01, 100, 1)];
  return { y: n(m.y, -7, 7), p: n(m.p, -1.6, 1.6), d: n(m.d, 5, 2000, 135), s: Math.sign(n(m.s, -1, 1)), ...(m.z && { z: 1 }), ...(m.a && { a: 1 }), ...(m.r && { r: 1 }), ...(m.m && { m: 1 }), ...(m.g && { g: 1 }), u: n(m.u, 0, 3) | 0,
    ...(typeof m.l === 'string' && { l: m.l.slice(0, 24) }), ...(Array.isArray(m.w) && Number.isInteger(m.w[0]) && { w: [m.w[0], m.w[1] ? 1 : 0, ...turn(m.w.slice(2))] }), ...(Array.isArray(m.k) && { k: turn(m.k) }) };
}

// With nobody in a submarine, is there anything that would fight? Null is the standard match, which then has the practice enemies
export function worthWatching(rules) {
  if (!rules) return true; const subs = rules.bots.length, ships = rules.warships + rules.fleet.count;
  return subs > 1 || (subs === 1 && ships > 0);
}
