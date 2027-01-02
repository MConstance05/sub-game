// Where submarines begin, and where they come back after they were sunk, on the maps with room to keep enemies far apart (`far` in maps.js).
import { WORLD, clamp } from './constants.js';

const MOST = 1.6; // the nearest enemy begins at most this many times `far` away, so that nobody has to look for too long
const FAN = 0.75; // the angle between players on one side
const TRIES = 2500; // only used up where hardly any place is far enough from all: then it is worth looking longer before coming nearer

// Players on one side begin near each other where they would otherwise take up the whole map and leave no place far from all of them
export const turnBetween = (n, allies) => Math.min((Math.PI * 2) / n, allies && WORLD.far > WORLD.spawnRadius ? FAN : Infinity);

// Anywhere in deep, open water that is far from every enemy, so no telling where. Where the sea is too crowded for that, the computer's boats
// come nearer to each other first, and nearer to a player only when nothing else is left. Null: there is no such place
export function farPlace(g, isFoe, aPlayer) {
  const alive = [...g.subs.values()].filter((s) => s.alive), foes = alive.filter(isFoe), rest = alive.filter((s) => !foes.includes(s)), ships = g.traffic.filter((o) => o.kind === 'ship' && !o.sunk);
  for (let k = 0; k < TRIES; k++) {
    const a = g.random() * Math.PI * 2, r = Math.sqrt(g.random()) * (WORLD.battleRadius - 300), x = Math.sin(a) * r, z = -Math.cos(a) * r, off = (s) => Math.hypot(s.x - x, s.z - z);
    const strict = 1 - 0.6 * clamp((k - TRIES + 100) / 100, 0, 1), loose = 1 - 0.8 * clamp((k - 150) / 350, 0, 1);
    if (foes.some((s) => off(s) < WORLD.far * (aPlayer || !s.target ? strict : loose)) || rest.some((s) => off(s) < 700 * WORLD.apart * loose) || ships.some((s) => off(s) < 450)) continue;
    if (k < 150 && foes.length && Math.min(...foes.map(off)) > WORLD.far * MOST) continue;
    if (g.openWater(x, z)) return { x, z };
  }
  return null;
}
