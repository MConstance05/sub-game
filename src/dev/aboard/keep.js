// A running match as a text and back, so that it can go on in another page when the page that ran it is gone. Everything in a match is plain data (objects, lists, Map, Set, numbers), and
// things in it point to each other, so it is written as a list of things with their numbers. test/aboard-keep.test.js plays a match on from such a text and from itself, and both must stay the same
import { Game } from '../../sim/game.js'; import { echoStep, waveField } from '../../sim/waves.js';
const LIST = 0, MAP = 1, SET = 2, THING = 3, SKIP = { game: new Set(['terrain', 'random']), room: new Set(['game', 'timer', 'onEmpty', 'onFault']), player: new Set(['conn', 'dropTimer', 'look', 'eyes', 'shown']) };
const ODD = { NaN, inf: Infinity, '-inf': -Infinity, '-0': -0, none: undefined }, MOST = 200_000, GRACE = 45_000;

export function write(root) {
  const nodes = [], known = new Map();
  const ref = (v) => {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v; if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? v : { o: Number.isNaN(v) ? 'NaN' : v === Infinity ? 'inf' : v === -Infinity ? '-inf' : '-0' }; if (v === undefined) return { o: 'none' };
    if (typeof v !== 'object' || ArrayBuffer.isView(v)) throw new Error(`A match cannot be written down: it holds a ${typeof v}`); let i = known.get(v); if (i !== undefined) return { r: i };
    i = nodes.length; known.set(v, i); nodes.push(null); nodes[i] = Array.isArray(v) ? [LIST, ...v.map(ref)] : v instanceof Map ? [MAP, ...[...v].flatMap(([k, q]) => [ref(k), ref(q)])] : v instanceof Set ? [SET, ...[...v].map(ref)] : [THING, ...Object.entries(v).flatMap(([k, q]) => [k, ref(q)])]; return { r: i };
  };
  ref(root); return JSON.stringify(nodes);
}
export function read(text) {
  const nodes = JSON.parse(text); if (!Array.isArray(nodes) || !nodes.length || nodes.length > MOST) throw new Error('This is not a match'); const made = nodes.map(([kind]) => (kind === LIST ? [] : kind === MAP ? new Map() : kind === SET ? new Set() : {}));
  const val = (v) => { if (v === null || typeof v !== 'object') return v; if ('o' in v) return ODD[v.o]; if (!made[v.r]) throw new Error('This is not a whole match'); return made[v.r]; };
  nodes.forEach(([kind, ...l], i) => { const t = made[i]; if (kind === LIST) for (const v of l) t.push(val(v)); else if (kind === SET) for (const v of l) t.add(val(v)); else for (let k = 0; k < l.length; k += 2) { if (kind === MAP) t.set(val(l[k]), val(l[k + 1])); else if (l[k] !== '__proto__') t[l[k]] = val(l[k + 1]); } }); return made[0];
}
const without = (o, names) => Object.fromEntries(Object.entries(o).filter(([k]) => !names.has(k)));

// The wave of a nuclear blast carries big tables of how it runs round the islands. They follow from the sea floor and its place, so they are left out and worked out again. sea: how far that was
const TABLES = new Set(['field', 'echo', 'back']), bare = (w) => ({ ...without(w, TABLES), ...(w.echo === null ? { echo: null } : {}), sea: w.field === undefined ? 0 : w.echo ? 2 : 1 }), match = (g) => ({ ...without(g, SKIP.game), tides: g.tides.map(bare), greats: g.greats.map(bare) });
const refill = (terrain, w) => { const { sea } = w; delete w.sea; if (!sea) return; w.field = waveField(terrain, w.x, w.z); while (w.field && !w.field.done) w.field.step(); if (sea === 2) { echoStep(terrain, w, 0, 0); while (w.echo && !w.echo.done) w.echo.step(); } };
// The room with its match. null: none is running
export const keepRoom = (room) => (room?.phase !== 'playing' || !room.game ? null : write({ room: { ...without(room, SKIP.room), players: room.players.map((p) => without(p, SKIP.player)) }, game: match(room.game) }));
// Goes on in a new, empty room. Everybody has lost their line to the old one and comes back with the token they were given; who does not within 45 seconds has left, as always
export function reviveRoom(room, text) {
  const { room: was, game } = read(text); if (was?.phase !== 'playing' || !Array.isArray(was.players) || !(game?.subs instanceof Map)) throw new Error('This is not a running match');
  const layout = was.layout; Object.assign(room, was, { layout: was.ground }); room.startMatch(); // makes the sea floor of this round and the clock that moves the match. All else is put back as it was
  const { terrain, random } = room.game; Object.assign(room, was, { layout, game: Object.assign(Object.create(Game.prototype), game, { terrain, random }) });
  for (const w of [...room.game.tides, ...room.game.greats]) refill(terrain, w); for (const p of room.players) { p.conn = null; p.ready = false; p.dropTimer = setTimeout(() => room.remove(p), GRACE); } return room;
}
const B64 = 0x8000;
// For the way to another computer: a sixth of the size
export async function squeeze(text) { const b = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += B64) s += String.fromCharCode(...b.subarray(i, i + B64)); return btoa(s); }
export async function unsqueeze(s) { return new Response(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
