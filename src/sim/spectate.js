// Spectators: people in a room who command nothing. They see everything there is, so what they are sent must never reach anybody who still plays.
export const MAX_WATCHERS = 4; // each costs the host a connection, not much more: the picture is worked out once for all of them

// What can be seen or heard somewhere on the map, but is only told to the submarines it concerns. Spectators are everywhere, so they get it too
export const SHOWN = new Set(['launch', 'icbm', 'sam', 'anti', 'rocket', 'podShot', 'breach', 'asroc', 'abm', 'warTube', 'warDrop', 'warPing', 'baits', 'dipPing', 'ping', 'whalePulse', 'blow', 'plunge', 'lit', 'catapult', 'deckDown', 'aaShot', 'jetFired', 'heliDrop', 'hawkUp', 'mineEnd', 'scanEnd', 'buoyEnd', 'hit', 'abmHit', 'antiHit']);
export const forWatchers = (ev) => SHOWN.has(ev.e) && !(ev.e === 'icbm' && !ev.own); // the launch of an SLBM is told twice: whose it is, and that there was one

// With nobody in a submarine, is there anything that would fight? Null is the standard match, which then has the practice enemies
export function worthWatching(rules) {
  if (!rules) return true; const subs = rules.bots.length, ships = rules.warships + rules.fleet.count;
  return subs > 1 || (subs === 1 && ships > 0);
}
