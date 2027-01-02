// What every piece of the new submarine is for the game: one record for each part, mast, fin and tank of its description (next.js). The interior, the outside, the blueprint, the
// damage and later kinds of submarine are to read this one list. Volumes and places are not repeated: they come from the description itself.
//
//   id, name, kind, room, deck   where it belongs; `room` null: outside the pressure hull, where the sea is
//   at, bounds, volume           metres from the middle of the boat, cubic metres of the box round it
//   outside                      its place on the hull and the opening there (null: nothing of it is seen from outside), named like in the rules: 'c3', 'n0'
//   inside                       'model': drawn in the finished interior; 'block': still a plain shape; null: nobody can see it from within
//   states, damage               what it can be doing, and how it can be hurt: 'worn' works worse, 'broken' not at all, 'destroyed' for the rest of the match
//   repair                       'sea': the crew can mend it as long as it is not destroyed; 'port': only in a naval port; 'reserve': something else takes over (`backup`)
//   needs                        ids of what it can't work without; a name in brackets is a choice: one of them is enough
//   control                      the posts it is worked from; moves: what an animation has to move
import { boundsOf } from '../../boats/shape.js';
import { DECK } from './proposed.js';

const HATCH = ['shut', 'opening', 'open', 'closing'], TUBE = ['loaded', 'flooding', 'ready', 'firing', 'empty', 'loading'], RUNS = ['off', 'starting', 'running', 'limited'], MASTS = ['down', 'rising', 'up', 'lowering'], POWER = '(switches|switches.aux)';
const rule = (test, o) => ({ test, ...o });
// The first rule that fits an id counts
const RULES = [
  rule(/^tube\.\d/, { outside: 'shutter', states: TUBE, needs: ['hydraulics', 'blow', 'computers', POWER], control: ['torpedoes'], moves: ['bow shutter', 'breech door', 'rammer'], repair: 'sea' }),
  rule(/^tubes\.panel$/, { states: ['on', 'off'], needs: ['computers', POWER], control: ['torpedoes'], moves: ['switches'], repair: 'sea', backup: ['desk.torpedoes'] }), rule(/^gear\.torpedo/, { states: ['stocked', 'used'] }),
  rule(/^torpedo\./, { states: ['stowed', 'moving', 'gone'], needs: ['hydraulics'], control: ['torpedoes'], moves: ['cradle', 'along the rack'], repair: 'port', note: 'can burn or go off' }),
  rule(/^cruise\./, { outside: 'hatch', states: [...HATCH, 'firing', 'empty'], needs: ['hydraulics', 'computers', POWER], control: ['missiles', 'table'], moves: ['hatch', 'missile rises'], repair: 'port' }),
  rule(/^silo\./, { outside: 'large hatch', states: [...HATCH, 'firing', 'empty'], needs: ['hydraulics', 'computers', POWER], control: ['missiles', 'table'], moves: ['hatch', 'missile rises'], repair: 'port' }),
  rule(/^sam\./, { outside: 'hatch', states: [...HATCH, 'firing', 'empty'], needs: ['hydraulics', '(scope.1|radar)', POWER], control: ['defence'], moves: ['hatch'], repair: 'port' }),
  rule(/^anti\./, { outside: 'hatch', states: [...HATCH, 'firing', 'empty'], needs: ['radar', POWER], control: ['defence'], moves: ['hatch'], repair: 'port' }),
  rule(/^launcher$/, { outside: 'double doors', states: ['stowed', 'rising', 'raised', 'aiming', 'firing', 'lowering', 'reloading'], needs: ['hydraulics', '(scope.1|radar)', POWER], control: ['defence', 'missiles'], moves: ['doors', 'lift', 'turn', 'tilt'], repair: 'sea' }),
  rule(/^seascan$/, { outside: 'door', states: ['ready', 'launching', 'out', 'returning', 'charging'], needs: ['hydraulics', POWER], control: ['drones'], moves: ['door', 'cradle'], repair: 'sea' }),
  rule(/^decoy\./, { outside: 'small cap', states: ['ready', 'firing', 'empty'], needs: [POWER], control: ['drones'], moves: ['cap'], repair: 'port' }), rule(/^mine\./, { outside: 'shutter', states: TUBE, needs: ['hydraulics', POWER], control: ['drones'], moves: ['shutter'], repair: 'sea' }), rule(/^mines\./, { states: ['stowed', 'moving', 'gone'], control: ['drones'], moves: ['along the rack'], repair: 'port', note: 'can go off' }),
  rule(/^buoy$/, { outside: 'cap in the sail', states: ['ready', 'out', 'empty'], needs: [POWER], control: ['radio'], moves: ['cap'], repair: 'port' }), rule(/^uav\./, { outside: 'cap in the sail', states: ['kept free'], control: ['drones'], moves: ['cap'], repair: null }),
  rule(/^sonar$/, { outside: 'smooth bow', states: ['listening', 'pinging', 'off'], needs: ['computers', 'chillers', POWER], control: ['sonar'], repair: 'port', backup: ['array.port', 'array.star'] }), rule(/^array\.(port|star)/, { outside: 'panel', states: ['listening', 'off'], needs: ['computers', 'chillers', POWER], control: ['flank'], repair: 'port' }),
  rule(/^(winch|array\.tube)/, { outside: 'tube at the stern plane', states: ['wound in', 'running out', 'out', 'winding in', 'cut'], needs: ['hydraulics', 'computers'], control: ['flank'], moves: ['drum'], repair: 'sea' }),
  rule(/^(desk|screen)\.(\w+)/, { states: ['on', 'dimmed', 'failed'], needs: ['computers', POWER], control: 'own', moves: ['pictures', 'chair'], repair: 'sea', backup: 'any other desk' }), rule(/^racks\./, { states: ['on', 'off'], needs: ['chillers', POWER], repair: 'sea' }), rule(/^seat|^captain$/, { states: ['free', 'taken'], moves: ['turns', 'slides'] }),
  rule(/^helm$/, { states: ['manned', 'automatic', 'failed'], needs: ['computers', POWER], control: ['helm', 'depth'], moves: ['stick', 'throttle', 'pictures'], repair: 'sea', backup: ['switches'] }), rule(/^plot\.star/, { states: ['ready', 'blowing', 'venting'], needs: ['blow'], control: ['depth'], moves: ['valves'], repair: 'sea' }), rule(/^plot\.port/, { states: ['on', 'off'], needs: [POWER], control: ['chart'], repair: 'sea' }), rule(/^table$/, { states: ['on', 'dimmed', 'failed'], needs: ['computers', POWER], control: ['table'], moves: ['pictures'], repair: 'sea', backup: ['desk.chart'] }),
  rule(/^computers$/, { states: RUNS, needs: ['chillers', POWER], control: ['damage'], repair: 'sea' }), rule(/^cabinets/, { states: RUNS, needs: ['chillers', POWER], control: ['missiles'], repair: 'sea' }),
  rule(/^reactor$/, { states: ['running', 'scrammed', 'starting', 'cooling'], needs: ['(coolant.port|coolant.star)'], control: ['engine'], repair: 'port', backup: ['battery', 'diesel'] }), rule(/^shield/, { states: ['whole'], repair: 'port' }), rule(/^steam\./, { states: RUNS, needs: ['reactor'], control: ['engine'], repair: 'sea' }), rule(/^turbine\./, { states: RUNS, needs: ['(steam.port|steam.star)'], control: ['engine'], moves: ['turns'], repair: 'sea' }), rule(/^condenser\./, { states: RUNS, needs: ['(feed.port|feed.star)'], control: ['engine'], repair: 'sea' }), rule(/^generator\./, { states: RUNS, needs: ['(steam.port|steam.star)'], control: ['engine'], repair: 'sea', backup: ['battery', 'diesel'] }),
  rule(/^gear$/, { states: RUNS, needs: ['(turbine.port|turbine.star)'], repair: 'sea', backup: ['motor'], moves: ['turns'] }), rule(/^shaft$/, { states: RUNS, needs: ['(gear|motor)'], moves: ['turns'], repair: 'port' }), rule(/^motor$/, { states: RUNS, needs: ['(battery|diesel)'], control: ['engine'], repair: 'sea' }), rule(/^battery$/, { states: ['charging', 'full', 'in use', 'flat'], repair: 'sea', note: 'gas when wet' }), rule(/^diesel$/, { states: RUNS, needs: ['snorkel'], control: ['engine'], repair: 'sea' }), rule(/^switches/, { states: ['on', 'isolated', 'off'], needs: ['(generator.port|generator.star|battery|diesel)'], control: ['engine', 'damage'], moves: ['breakers'], repair: 'sea' }),
  rule(/^rams\.bow/, { states: ['folded', 'out'], needs: ['hydraulics'], control: ['helm', 'depth'], moves: ['bow plane'], repair: 'sea' }), rule(/^rams\./, { states: RUNS, needs: ['hydraulics'], control: ['helm', 'depth', 'engine'], moves: ['fins'], repair: 'sea' }), rule(/^hydraulics$/, { states: RUNS, needs: [POWER], control: ['damage'], repair: 'sea' }), rule(/^(pumps|chillers|air|fans)$/, { states: RUNS, needs: [POWER], control: ['damage'], moves: ['turns'], repair: 'sea' }), rule(/^blow$/, { states: ['full', 'low', 'empty'], needs: [], control: ['helm', 'depth'], repair: 'sea' }),
  rule(/^(scope|radar|radio)/, { outside: 'mast', states: MASTS, needs: ['hydraulics', 'computers'], control: ['table', 'radio', 'defence'], moves: ['mast', 'doors in the top of the sail', 'camera head'], repair: 'port' }), rule(/^snorkel$/, { outside: 'mast', states: MASTS, needs: ['hydraulics'], control: ['engine', 'depth'], moves: ['mast', 'flap'], repair: 'port' }),
  rule(/^(rudder|planes|bow)$/, { outside: 'fin', states: ['centred', 'turned', 'jammed'], needs: ['hydraulics'], control: ['helm', 'depth'], moves: ['turns', 'folds'], repair: 'port' }), rule(/^tank\./, { outside: 'vents and flood openings', states: ['full', 'blowing', 'empty', 'venting'], needs: ['blow'], control: ['helm', 'depth'], moves: ['vents'], repair: 'port' }), rule(/^trunk\./, { outside: 'hatch', states: HATCH, moves: ['hatch', 'wheel'], repair: 'sea' }), rule(/^drive$/, { outside: 'propulsor', states: RUNS, needs: ['shaft'], moves: ['turns'], repair: 'port' }),
  // The after end
  rule(/^coolant\./, { states: RUNS, needs: [POWER], control: ['engine'], moves: ['turns'], repair: 'sea' }), rule(/^pressurizer$/, { states: ['whole', 'leaking'], repair: 'port' }), rule(/^(distiller|coldwater)$/, { states: RUNS, needs: [POWER], control: ['engine'], repair: 'sea' }), rule(/^(feed\.|compressors$)/, { states: RUNS, needs: [POWER], control: ['engine'], moves: ['turns'], repair: 'sea' }), rule(/^(exhaust$|flasks\.)/, { states: ['whole', 'leaking'], repair: 'sea' }), rule(/^lube$/, { states: RUNS, needs: [POWER], control: ['engine'], repair: 'sea' }), rule(/^escape\./, { states: ['stocked', 'used'], moves: ['doors'] }),
  rule(/^(lockers|repair)/, { states: ['stocked', 'used'], moves: ['doors'], note: 'repair teams fetch their gear here' }), rule(/./, { states: ['whole'] }),
];
const MODELLED = /^(desk|screen|racks|plot|helm|table|captain|seat)/, HOLDS = { battery: ['power'], reactor: ['power'] }; void HOLDS;
export const LETTER = { c: 'cruise', s: 'sam', n: 'silo', a: 'anti', t: 'tube', d: 'decoy' };

export function register(boat) {
  const inside = (z) => boat.rooms.find((r) => z >= r.from && z < r.to)?.id ?? null, all = [
    ...boat.parts.map((p) => ({ p, b: boundsOf(p) })), ...boat.masts.map((m) => ({ p: { ...m, kind: 'mast', for: undefined }, b: [m.at[0] - m.r, 7.6, m.at[1] - m.r, m.at[0] + m.r, boat.sail.top, m.at[1] + m.r], sea: true })),
    ...boat.fins.map((f) => { const zs = f.shape.map((s) => s[0]), o = Math.max(...f.shape.map((s) => s[1])), y = f.y ?? 0; return { p: { id: f.id, name: f.name, kind: 'fin' }, b: f.up ? [-f.at / 2, -o, Math.min(...zs), f.at / 2, o, Math.max(...zs)] : [-o, y - f.at / 2, Math.min(...zs), o, y + f.at / 2, Math.max(...zs)], sea: true }; }),
    ...boat.tanks.map((t) => ({ p: { id: `tank.${t.id}`, name: t.name, kind: 'tank' }, b: [-6, -6, t.from, 6, 6, t.to], sea: true })), ...boat.trunks.map((t) => ({ p: { id: `trunk.${t.id}`, name: t.name, kind: 'trunk' }, b: [t.at[0] - t.r, t.from, t.at[1] - t.r, t.at[0] + t.r, t.to, t.at[1] + t.r] })),
    { p: { id: 'drive', name: 'Propulsor', kind: 'drive' }, b: [-boat.drive.radius, -boat.drive.radius, boat.drive.duct[0], boat.drive.radius, boat.drive.radius, boat.drive.duct[1]], sea: true },
  ];
  return all.map(({ p, b, sea }) => {
    const r = RULES.find((q) => q.test.test(p.id)), at = [0, 1, 2].map((i) => (b[i] + b[i + 3]) / 2), room = sea || /^(uav|rams\.bow|buoy)/.test(p.id) ? null : inside(at[2]), own = /^(?:desk|screen)\.(\w+)/.exec(p.id)?.[1], desk = own === 'helm' ? 'helm' : own;
    return { id: p.id, name: p.name, kind: p.kind, room, deck: room ? [1, 2, 3].reduce((n, d) => (at[1] >= DECK[d - 1] - 0.4 && at[1] < (DECK[d - 2] ?? 99) - 0.4 ? d : n), 3) : null, at, bounds: b, volume: (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]),
      outside: r.outside ? { opening: r.outside, place: p.for ?? null } : null, inside: !room ? null : room === 'command' && at[1] > 2.4 && at[2] < boat.walls[0].z && MODELLED.test(p.id) ? 'model' : 'block',
      states: r.states, damage: r.states.length > 1 ? ['whole', 'worn', 'broken', 'destroyed'] : ['whole'], repair: r.repair ?? null, backup: r.backup ?? null, needs: r.needs ?? [], control: r.control === 'own' ? [desk] : r.control ?? [], moves: r.moves ?? [], note: r.note ?? null };
  });
}
// The names in `needs`: 'a' or '(a|b)'
export const choices = (need) => need.replace(/[()]/g, '').split('|');
// Whether something still works, when `state(id)` tells how each part is ('whole', 'worn', 'broken', 'destroyed'). Follows the chain of needs; a part that is its own condition counts as working
export function works(list, id, state, seen = new Set()) {
  const by = list.by ?? (list.by = new Map(list.map((r) => [r.id, r]))), r = by.get(id); if (!r) return false; if (['broken', 'destroyed'].includes(state(id))) return false; if (seen.has(id)) return true; seen.add(id);
  return r.needs.every((n) => choices(n).some((c) => works(list, c, state, new Set(seen))));
}
