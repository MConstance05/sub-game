// The hatches people leave the submarine by: what stands open, what may be opened or shut now, and what the sea does with it. One list for the whole boat, kept by the captain's page.
// It only says how much is open and how deep that lies under the sea; where the water goes from there is counted by the damage rules. No page and no three.js in here (test/topside.test.js).
//
// Every way out has a lower hatch in the pressure hull and an upper one. Loading hatch, silos and all other weapon openings are not in this list: nobody goes through those.
import next from '../boats/next.js';
import { opening } from '../boats/openings.js';
const TOP = 6.87, GRATE = 7.9, COCKPIT = 12.28; // the casing's deck, the grating inside the sail, the floor of the bridge
export const LEVELS = { deck: TOP, grate: GRATE, bridge: COCKPIT };
// The ways out: names, places and rooms from the description (openings.js). at: [x, z] middle; r: clear radius; foot: the deck its ladder stands on; low, top: how high the two hatches lie;
// end: how high the ladder goes; into: the room below; own: the trunk between the hatches; lands: where one comes out
const way = (k, low, top, end, lands, name) => { const a = opening(next, `hatch.${k}.low`), t = next.trunks.find((q) => q.id === k); return { name, at: [...t.at], r: t.r - 0.05, area: a.area, foot: 2.9, low, top, end, into: a.a, own: a.b, lands }; };
export const TRUNKS = { fore: way('fore', 5.28, TOP, TOP, 'deck', 'forward escape trunk'), sail: way('sail', 5.45, GRATE + 0.05, COCKPIT, 'bridge', 'way up into the sail'), aft: { ...way('aft', 5.15, TOP, TOP, 'deck', 'after escape trunk'), door: 'reactor-auxiliary' } }; // door: it swings where the ladder comes down
export const SAILDOOR = { id: 'door.sail', name: 'door of the sail', at: [1.42, GRATE + 0.07, -13.3], wide: 0.66, tall: 1.66 };
const WHEEL = 0.3, TIME = 2.6, PASS = 0.9, clamp = (v, a, b) => Math.min(b, Math.max(a, v)); // the first part of the way turns the wheel, the rest swings the lid
/** How far the lid itself stands open, 0 to 1 */
export const swung = (v) => clamp((v - WHEEL) / (1 - WHEEL), 0, 1);
// Why not, in the words the player reads
export const WHY = { sea: 'The sea is over it', gone: 'It is destroyed', jammed: 'It is jammed', water: 'There is water on the other side', somebody: 'Somebody is in the way', pours: 'The water pours in too hard. Shut the lower hatch', door: 'The ladder is up. Shut the door beside it first' };

/** How far the ladder into the room is down, 0 to 1: it comes once the lid is out of its way, and is pushed up again for a door that swings there, unless somebody is on it */
export const ladderDown = (lid, door = 0, used = false) => Math.min(clamp((lid - 0.72) / 0.28, 0, 1), used ? 1 : 1 - clamp(door / 0.2, 0, 1));

export function createHatches() {
  const list = new Map(), add = (id, o) => list.set(id, { id, v: 0, want: 0, stuck: null, head: 0, ...o });
  for (const [k, t] of Object.entries(TRUNKS)) { add(`hatch.${k}.low`, { trunk: k, part: 'low', name: 'lower hatch', y: t.low, at: t.at, area: t.area }); add(`hatch.${k}.top`, { trunk: k, part: 'top', name: 'upper hatch', y: t.top, at: t.at, area: t.area }); }
  add(SAILDOOR.id, { trunk: null, part: 'door', name: SAILDOOR.name, y: SAILDOOR.at[1], at: [SAILDOOR.at[0], SAILDOOR.at[2]], area: 0, light: true }); // the sail floods anyway: this door keeps nothing out
  let calm = 0, late = 0; const water = {}, FULL = 1.7, FILLS = 2.4, DRAINS = 0.12; // metres of water a trunk holds, and how fast it rises and runs off, metres a second
  const pouring = (k) => { const t = list.get(`hatch.${k}.top`); return swung(t.v) > 0 && t.head > 0.05; };
  const me = {
    list, water, pouring, get: (id) => list.get(id), open: (id) => swung(list.get(id)?.v ?? 0), passable: (id) => (list.get(id)?.v ?? 0) > PASS,
    // Water standing in each trunk, metres over its lower hatch, and what is broken: both are told by the damage rules
    tell({ water: w, stuck } = {}) { if (w) for (const k of Object.keys(TRUNKS)) water[k] = Number.isFinite(w[k]) ? Math.max(0, w[k]) : 0; if (stuck) for (const h of list.values()) { const s = stuck[h.id]; h.stuck = s === 'gone' || s === 'jammed' ? s : null; if (h.stuck === 'gone') h.v = h.want = 1; } },
    // Why this hatch cannot be moved now, or null. busy(id): somebody is in it
    refuses(id, open, busy = () => false) {
      const h = list.get(id); if (!h) return 'gone'; if (h.stuck) return h.stuck; if (open) { if (h.part === 'top' && h.head > 0.05) return 'sea'; if (h.part === 'low' && ((water[h.trunk] ?? 0) > 0.3 || pouring(h.trunk))) return 'water'; return null; }
      if (busy(id)) return 'somebody'; return h.part === 'top' && h.head > 0.6 ? 'pours' : null;
    },
    order(id, open, busy) { const no = me.refuses(id, open, busy); if (!no) list.get(id).want = open ? 1 : 0; return no; },
    /** over(y, x, z): metres of sea over a place of the boat now, below 0 if it is dry */
    step(dt, over = () => -9, busy = () => false) {
      for (const h of list.values()) { h.head = Math.max(0, over(h.y + (h.part === 'top' && !h.light ? 0.06 : 0), ...h.at)); if (h.stuck) continue; if (h.want < h.v && busy(h.id)) { h.want = 1; continue; } if (h.want < h.v && h.part === 'top' && h.head > 0.6) { h.want = 1; continue; } h.v = clamp(h.v + (Math.sign(h.want - h.v) * dt) / TIME, Math.min(h.v, h.want), Math.max(h.v, h.want)); }
      // A trunk under an open hatch is full within a second. With the lower hatch open it runs on into the boat, otherwise it is drained once the sea is off it
      for (const k of Object.keys(TRUNKS)) { const w = water[k] ?? 0, wet = pouring(k); if (w || wet) water[k] = swung(list.get(`hatch.${k}.low`).v) > 0 ? 0 : clamp(w + (wet ? FILLS : -DRAINS) * dt, 0, FULL); }
    },
    // The crew shuts what people leave open once the boat is to dive or the sea comes near. They need some seconds to get there, so a hatch left open in an emergency dive does let water in.
    // keep(trunk): somebody is still out there and could come back by it. Returns the ids they have begun to shut
    crew(dt, { diving = false, near = false, keep = () => false, busy } = {}) {
      calm = diving || near ? 0 : calm + dt; late = diving || near ? late + dt : calm > 3 ? 0 : late; if (late < CREW.react) return []; const out = [];
      for (const k of Object.keys(TRUNKS)) { if (keep(k) && late < CREW.wait) continue; for (const p of ['top', 'low']) { const h = list.get(`hatch.${k}.${p}`); if (h.want && !h.stuck && !me.order(h.id, false, busy)) out.push(h.id); } } return out;
    },
    /** A new boat: everything shut, whole and dry */
    renew() { for (const h of list.values()) Object.assign(h, { v: 0, want: 0, stuck: null, head: 0 }); for (const k of Object.keys(water)) delete water[k]; calm = late = 0; },
    /** What lets the sea in now, in the form all water from outside has (docs/submarine-shared.md): it fills the lock between the hatches first, and goes on below through the lower one if isOpen says so */
    inlets: () => [...list.values()].filter((h) => h.part === 'top' && swung(h.v) > 0).map((h) => ({ id: h.id, room: TRUNKS[h.trunk].own, at: [...h.at], y: h.y, area: h.area * swung(h.v), head: h.head })),
    isOpen: (id) => swung(list.get(id)?.v ?? 0) > 0.02,
    get shut() { return [...list.values()].every((h) => h.light || h.v === 0); },
    state: () => Object.fromEntries([...list.values()].filter((h) => h.v > 0 || h.want).map((h) => [h.id, [Math.round(h.v * 1000) / 1000, h.want]])),
    // The list as the captain's page sent it. Checked, because it comes from another page
    read(s) { if (!s || typeof s !== 'object') return; for (const h of list.values()) { const q = s[h.id]; if (q === undefined) { h.want = 0; h.v = h.v < 0.08 ? 0 : h.v; } else if (Array.isArray(q) && q.length === 2 && q.every(Number.isFinite)) { const v = clamp(q[0], 0, 1); if (Math.abs(v - h.v) > 0.12) h.v = v; h.want = q[1] ? 1 : 0; } } },
  };
  return me;
}
export const CREW = { react: 4, wait: 16 }; // seconds after which the crew begins to shut hatches, and for how long they keep one open for somebody on deck
