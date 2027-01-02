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
export const TRUNKS = { fore: way('fore', 5.28, TOP, TOP, 'deck', 'forward escape trunk'), sail: way('sail', 5.45, GRATE + 0.05, COCKPIT, 'bridge', 'way up into the sail'), aft: { ...way('aft', 5.15, TOP, TOP, 'deck', 'after escape trunk'), door: 'reactor-auxiliary', port: true } }; // door: it swings where the ladder comes down
export const SAILDOOR = { id: 'door.sail', name: 'door of the sail', at: [1.42, GRATE + 0.07, -13.3], wide: 0.66, tall: 1.66 };
const WHEEL = 0.3, TIME = 2.6, PASS = 0.9, clamp = (v, a, b) => Math.min(b, Math.max(a, v)); // the first part of the way turns the wheel, the rest swings the lid
/** How far the lid itself stands open, 0 to 1 */
export const swung = (v) => clamp((v - WHEEL) / (1 - WHEEL), 0, 1);
// Why not, in the words the player reads
export const WHY = { sea: 'The sea is over it', gone: 'It is destroyed', jammed: 'It is jammed', water: 'There is water on the other side', somebody: 'Somebody is in the way', pours: 'The water pours in too hard. Shut the lower hatch', door: 'The ladder is up. Shut the door beside it first', soon: null, wash: 'The bow throws water over it. Slow down first' };

// The lower lid swings down into the room, about a hinge beside the hatch, and comes to rest under the ceiling there: astern, or to port at the after trunk, where the launch tubes stand astern (tools/boat/model/trunks.py). On the way it passes about 1.1 m above the deck.
// Where nobody may stand meanwhile: [x0, x1, z0, z1], in the boat's metres, on the deck the ladder stands on
const ARM = 0.2, EDGE = 0.1, STAND = 0.24, WAITS = { calm: 3, hurry: 1.2 }; // the hinge lies so far behind the edge of the hatch; room round the lid; half a person; how long it waits for somebody who doesn't step aside, seconds
export const swingOf = (k) => { const t = TRUNKS[k], r = t.r + 0.05, [x, z] = t.at; const far = 3 * r + ARM + 0.25, w = r + EDGE; return t.port ? [x - far, x + w, z - w, z + w] : [x - w, x + w, z - w, z + far]; };
export const inSwing = (k, [x, y, z], more = STAND) => { const b = swingOf(k); return Math.abs(y - TRUNKS[k].foot) < 1.2 && x > b[0] - more && x < b[1] + more && z > b[2] - more && z < b[3] + more; };
/** The nearest place beside the swing that somebody standing in it can walk to straight, or null. stops(x, y, z): whether one can't stand there */
export function asideOf(k, at, stops) {
  const [x, y, z] = at; for (let r = 0.1; r < 3.4; r += 0.1) { const n = Math.ceil(r * 24); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, q = [x + Math.sin(a) * r, y, z + Math.cos(a) * r]; if (inSwing(k, q, STAND + 0.04) || stops(...q)) continue; let free = true; for (let d = 0.08; d < r && free; d += 0.08) free = !stops(x + Math.sin(a) * d, y, z + Math.cos(a) * d); if (free) return q; } } return null;
}

/** How far the ladder into the room can be down, 0 to 1: it comes once the lid is out of its way */
export const ladderRoom = (lid) => clamp((lid - 0.72) / 0.28, 0, 1);
const SLAM = 0.5, ONCE = 0.6, RAISES = 1.6, ASKED = 2.5; // what a press began can't be turned round for so many seconds; a ladder moves by so much of its way in a second; how long a page shows what it asked for before the captain's page has answered

export function createHatches() {
  const list = new Map(), add = (id, o) => list.set(id, { id, v: 0, want: 0, stuck: null, head: 0, since: 9, asked: 0, due: false, slam: false, waited: 0, ...o });
  for (const [k, t] of Object.entries(TRUNKS)) { add(`hatch.${k}.low`, { trunk: k, part: 'low', name: 'lower hatch', y: t.low, at: t.at, area: t.area }); add(`hatch.${k}.top`, { trunk: k, part: 'top', name: 'upper hatch', y: t.top, at: t.at, area: t.area }); }
  add(SAILDOOR.id, { trunk: null, part: 'door', name: SAILDOOR.name, y: SAILDOOR.at[1], at: [SAILDOOR.at[0], SAILDOOR.at[2]], area: 0, light: true }); // the sail floods anyway: this door keeps nothing out
  const users = new Map(), ladders = Object.fromEntries(Object.keys(TRUNKS).map((k) => [k, { v: 0, door: false, bars: false }])), watch = Object.fromEntries(Object.keys(TRUNKS).map((k) => [k, { calm: 9, late: 0, idle: 0 }])), wayOf = (id) => (typeof id === 'string' && id.startsWith('way.') && Object.hasOwn(TRUNKS, id.slice(4)) ? id.slice(4) : null);
  const water = {}, FULL = 1.7, FILLS = 2.4, DRAINS = 0.12; // metres of water a trunk holds, and how fast it rises and runs off, metres a second
  const pouring = (k) => { const t = list.get(`hatch.${k}.top`); return swung(t.v) > 0 && t.head > 0.05; };
  const me = {
    /** For the crew and for the player's own feet: where the lower lid of a way swings, whether it is about to or does, and whether it waits for somebody */
    swing(k) { const h = list.get(`hatch.${k}.low`); return { box: swingOf(k), moves: !h.stuck && h.want !== h.v, waits: h.waited > 0 }; },
    list, water, pouring, ladders, get: (id) => list.get(id), has: (id) => list.has(id) || !!wayOf(id),
    // Whoever uses a way holds it, from the press that puts them on its ladder until they stand on a deck again. While anybody does, neither its hatches nor its ladder move towards shut, whoever asks
    // past: they are on their way down and the upper hatch is over their head: that one may shut behind them, so that a dive needn't wait until they stand below
    hold(k, who, past = false) { if (Object.hasOwn(TRUNKS, k)) users.set(who, { k, past }); }, release(who) { users.delete(who); }, held: (k, part = 'low') => [...users.values()].some((u) => u.k === k && !(part === 'top' && u.past)), open: (id) => swung(list.get(id)?.v ?? 0), passable: (id) => (list.get(id)?.v ?? 0) > PASS,
    // Water standing in each trunk, metres over its lower hatch, and what is broken: both are told by the damage rules
    tell({ water: w, stuck } = {}) { if (w) for (const k of Object.keys(TRUNKS)) water[k] = Number.isFinite(w[k]) ? Math.max(0, w[k]) : 0; if (stuck) for (const h of list.values()) { const s = stuck[h.id]; h.stuck = s === 'gone' || s === 'jammed' ? s : null; if (h.stuck === 'gone') h.v = h.want = 1; } },
    // Why this hatch cannot be moved now, or null. busy(id): somebody is in it
    refuses(id, open, busy = () => false) {
      const h = list.get(id); if (!h) return 'gone'; if (h.stuck) return h.stuck; if (open) { if (h.part === 'top' && h.head > 0.05) return 'sea'; if (h.part === 'low' && ((water[h.trunk] ?? 0) > 0.3 || pouring(h.trunk))) return 'water'; return null; }
      if (busy(id) || (h.trunk && me.held(h.trunk, h.part))) return 'somebody'; return h.part === 'top' && h.head > 0.6 ? 'pours' : null;
    },
    // id: one hatch, or 'way.fore', 'way.sail', 'way.aft': both of a way with one press. What of it can't be moved just now stays as it is, and only if nothing moves is there a reason why not
    order(id, open, busy) {
      const k = wayOf(id); if (k) { const l = [list.get(`hatch.${k}.low`), list.get(`hatch.${k}.top`)], first = l.filter((h) => h.want !== (open ? 1 : 0)).map((h) => me.order(h.id, open, busy)); return first.length && first.every(Boolean) ? first[0] : null; }
      const no = me.refuses(id, open, busy); if (no) return no; const h = list.get(id), want = open ? 1 : 0; if (h.want === want) return null; if (h.since < ONCE) return 'soon'; h.want = want; h.since = 0; h.due = h.slam = false; return null;
    },
    /** The same on a page that only asks: it shows at once what it asked for, until the captain's page has answered */
    ask(id, open, busy) { const no = me.order(id, open, busy); if (!no) for (const h of wayOf(id) ? [list.get(`hatch.${wayOf(id)}.low`), list.get(`hatch.${wayOf(id)}.top`)] : [list.get(id)]) if (h.want === (open ? 1 : 0)) h.asked = ASKED; return no; },
    // The ladder under a trunk and a door that swings in the same place take turns. The one that has the place keeps it until it is done: the ladder while somebody uses or wants it, the door until it is shut again.
    // door(k): how far that door stands open; near(k): somebody is close by who may want the ladder. So it doesn't go up and down with everybody who passes
    stepLadders(dt, { door = () => 0, near = () => true } = {}) {
      for (const [k, l] of Object.entries(ladders)) { const low = list.get(`hatch.${k}.low`), on = me.held(k), want = on || near(k); l.bars = on || (!!low.want && want && !l.door); if (on) l.door = false; else if (door(k) > 0) l.door = true; else if (want) l.door = false; const to = l.door ? 0 : 1, most = ladderRoom(swung(low.v)); l.v = Math.min(most, clamp(l.v + Math.sign(to - l.v) * RAISES * dt, Math.min(l.v, to), Math.max(l.v, to))); }
    },
    /** over(y, x, z): metres of sea over a place of the boat now, below 0 if it is dry */
    // under(trunk): somebody stands where its lower lid swings. hurried: an emergency, it waits less
    step(dt, over = () => -9, busy = () => false, under = () => false, hurried = false) {
      for (const h of list.values()) { h.since = Math.min(9, h.since + dt); h.asked = Math.max(0, h.asked - dt); h.head = Math.max(0, over(h.y + (h.part === 'top' && !h.light ? 0.06 : 0), ...h.at)); if (h.stuck) continue; if (h.v === 0) h.due = h.slam = false; if (h.due && h.head > 0.6) { h.want = 0; h.slam = true; } /* the crew wanted it shut and somebody was in the way: now the sea slams it */ else if (h.want < h.v && (busy(h.id) || (h.trunk && me.held(h.trunk, h.part)))) { h.want = 1; continue; } if (h.want < h.v && h.part === 'top' && h.head > 0.6 && h.v > 0.9 && !h.due) { h.want = 1; continue; } /* a lid that has already left its rest is pressed down by the sea, not held up */ if (h.part === 'low' && h.want !== h.v && (h.want ? h.v >= WHEEL : h.v > WHEEL) && under(h.trunk) && h.waited < (hurried ? WAITS.hurry : WAITS.calm)) { h.waited += dt; continue; } if (h.want === h.v || !(h.part === 'low' && under(h.trunk))) h.waited = 0; /* the wheel turns, the lid waits until nobody stands in its way; then it goes, also if somebody will not move */ h.v = clamp(h.v + (Math.sign(h.want - h.v) * dt) / (h.slam && h.want < h.v ? SLAM : TIME), Math.min(h.v, h.want), Math.max(h.v, h.want)); }
      // A trunk under an open hatch is full within a second. With the lower hatch open it runs on into the boat, otherwise it is drained once the sea is off it
      for (const k of Object.keys(TRUNKS)) { const w = water[k] ?? 0, wet = pouring(k); if (w || wet) water[k] = swung(list.get(`hatch.${k}.low`).v) > 0 ? 0 : clamp(w + (wet ? FILLS : -DRAINS) * dt, 0, FULL); }
    },
    // The crew shuts an upper hatch that people leave open once the boat is to dive or the sea comes near, and the lower one with it, unless somebody is near it and the sea is not. They need some seconds to get there, so a hatch left open in a fast dive does let
    // water in. A lower hatch alone, with the upper one shut over it, keeps nothing out and hinders nobody: it is shut only when nobody has been near for a while.
    // The seconds count for each way by itself, from when it became urgent there. keep(trunk): somebody is still out there and could come back by it. about(trunk): somebody is near. Returns the ids they have begun to shut
    // hurry: an emergency, nobody is waited for
    crew(dt, { diving = false, near = false, hurry = false, keep = () => false, about = () => false, busy } = {}) {
      const out = [], shut = (h) => { if (!h.want || h.stuck) return; const no = me.order(h.id, false, busy); if (!no) out.push(h.id); else if (no === 'somebody' && diving && h.part === 'top') h.due = true; };
      for (const k of Object.keys(TRUNKS)) {
        const top = list.get(`hatch.${k}.top`), low = list.get(`hatch.${k}.low`), w = watch[k], open = top.want > 0 || top.v > 0, now = open && (diving || near); if (!diving) top.due = top.slam = false; /* the dive is called off: a wave over the open hatch is only a wave again */ w.calm = now ? 0 : w.calm + dt; w.late = now ? w.late + dt : !open || w.calm > 3 ? 0 : w.late;
        w.idle = low.want && !open && !about(k) ? w.idle + dt : 0; if (w.idle > CREW.tidy) shut(low); if (!now || (!hurry && (w.late < (diving ? CREW.quick : CREW.react) || (keep(k) && w.late < CREW.wait)))) continue; shut(top); if (hurry || near || pouring(k) || !about(k)) shut(low); /* somebody stands there who wants it open: one press would open it, and the dive turn it back at once. Under an upper hatch that is going home before the boat goes down it lets nothing in */ if (hurry && !top.want) top.slam = true; // she goes now: the lid falls home in half a second, before the sea is there
      } return out;
    },
    /** A new boat: everything shut, whole and dry */
    renew() { for (const h of list.values()) Object.assign(h, { v: 0, want: 0, stuck: null, head: 0, since: 9, asked: 0 }); for (const k of Object.keys(water)) delete water[k]; for (const w of Object.values(watch)) Object.assign(w, { calm: 9, late: 0, idle: 0 }); for (const l of Object.values(ladders)) Object.assign(l, { v: 0, door: false, bars: false }); },
    /** What lets the sea in now, in the form all water from outside has (docs/submarine-shared.md): it fills the lock between the hatches first, and goes on below through the lower one if isOpen says so */
    inlets: () => [...list.values()].filter((h) => h.part === 'top' && swung(h.v) > 0).map((h) => ({ id: h.id, room: TRUNKS[h.trunk].own, at: [...h.at], y: h.y, area: h.area * swung(h.v), head: h.head })),
    isOpen: (id) => swung(list.get(id)?.v ?? 0) > 0.02,
    /** Nothing lets the sea in: every upper hatch is home. A lower one behind it may stand open */ get shut() { return [...list.values()].every((h) => h.part !== 'top' || h.v === 0); },
    state: () => Object.fromEntries([...list.values()].filter((h) => h.v > 0 || h.want).map((h) => [h.id, [Math.round(h.v * 1000) / 1000, h.want]])),
    // The list as the captain's page sent it. Checked, because it comes from another page
    read(s) { if (!s || typeof s !== 'object') return; for (const h of list.values()) { const q = s[h.id]; if (h.asked > 0) { if ((Array.isArray(q) ? (q[1] ? 1 : 0) : 0) === h.want) h.asked = 0; else continue; } if (q === undefined) { h.want = 0; h.v = h.v < 0.08 ? 0 : h.v; } else if (Array.isArray(q) && q.length === 2 && q.every(Number.isFinite)) { const v = clamp(q[0], 0, 1), w = q[1] ? 1 : 0; if (Math.abs(v - h.v) > 0.12 && !(w === h.want && v !== w && (h.v - v) * (w || -1) > 0)) h.v = v; /* what it tells is a little old: a lid that is on its way is not put back for that */ h.want = w; } } },
  };
  return me;
}
export const CREW = { react: 4, quick: 0.4, wait: 9, tidy: 25 }; // seconds after which the crew begins to shut hatches when the sea comes near, and when the boat is to dive; for how long they keep one open for somebody on deck, and after how long they shut a lower one nobody uses
