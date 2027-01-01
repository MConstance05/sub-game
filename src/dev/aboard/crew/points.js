// Where hands, feet and seats meet the boat. Each finished zone has a file of them beside its model, src/dev/aboard/points/<zone>.json, written by whoever builds the room and read by the crew:
//   { "points": [ ... ], "places": [ ... ] }
// A point is one thing that is touched:
//   id       '<zone>.<what>.<number>', once in the whole boat
//   kind     one of KINDS below
//   at       [x, y, z] the middle of what is touched, on its surface (wheel: the hub; seat, berth: the middle of the cushion's top), metres of the boat
//   face     [x, y, z] the way its surface looks: a keyboard up, a switch out of its panel, a wheel along its shaft towards whoever turns it. seat: the way the sitter looks. berth: from the head to the feet
//   along    what a hand closes round: its direction. grip, handle, rail, rung, tool and valve need it
//   stand    [x, floor, z, yaw] the middle between the feet of whoever uses it, and where they look: 0 the bow, pi / 2 starboard. seat, berth: where they stand when they have got up
//   size     metres: thickness under the fingers (grip, handle, rail, rung, tool), radius (wheel, valve), width (keys, work, seat)
//   long     rail, rung, grip: how far it goes, half of it to either side of `at`
//   turns    wheel, valve, switch, handle: [from, to] radians about `face`, or about `along` for a handle that swings
//   part     the piece of equipment (next.js) it belongs to: when that is destroyed nobody works there
//   of       the id of the seat or workplace that uses it. Everything with the same `of` is used together
//   holds    store: what is fetched there, from GEAR
// A place is where somebody can be for a while: { id, does, use: [ids of points], from: [hour, hour] or nothing }. `does` is a word of DOES; the crew thread gives it its movement
export const KINDS = {
  seat: ['stand'], berth: ['stand'], grip: ['along', 'size'], rail: ['along', 'size', 'long'], rung: ['along', 'size', 'long'], handle: ['along', 'size'], wheel: ['size', 'stand'], valve: ['along', 'size', 'stand'],
  switch: ['stand'], keys: ['size'], work: ['size'], tool: ['along', 'size'], store: ['stand', 'holds'],
};
export const GEAR = ['plug', 'shore', 'patch', 'hose', 'pump', 'tools', 'extinguisher', 'mask', 'suit', 'lantern', 'stretcher', 'welder'];
export const DOES = ['eat', 'sit', 'talk', 'read', 'work', 'type', 'count', 'cook', 'serve', 'wash', 'panel', 'mend', 'sweep', 'train', 'stand', 'watch', 'sleep', 'shave', 'drink', 'radio', 'inspect', 'load', 'game', 'treat'];

const len = (v) => Math.hypot(...v), isV = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), unit = (v) => isV(v) && Math.abs(len(v) - 1) < 0.02;
/** What is wrong with the form of one file, in words. Empty: nothing. Whether the places are right is asked by tools/boat/points.mjs */
export function faultsOf(file, zone, known = new Set()) {
  const out = [], say = (p, t) => out.push(`${p?.id ?? '?'}: ${t}`), here = new Set(); if (!Array.isArray(file?.points)) return ['no list "points"'];
  for (const p of file.points) {
    if (typeof p.id !== 'string' || !p.id.startsWith(`${zone.id}.`)) say(p, `its name has to begin with ${zone.id}.`); if (here.has(p.id) || known.has(p.id)) say(p, 'the name is there twice'); here.add(p.id);
    const needs = KINDS[p.kind]; if (!needs) { say(p, `no kind "${p.kind}"`); continue; } if (!isV(p.at)) { say(p, '"at" is not three numbers'); continue; } if (!unit(p.face)) say(p, '"face" is not a direction of length 1');
    for (const k of needs) if (p[k] === undefined) say(p, `a ${p.kind} needs "${k}"`); if (p.along !== undefined) { if (!unit(p.along)) say(p, '"along" is not a direction of length 1'); else if (Math.abs(p.along.reduce((s, v, i) => s + v * p.face[i], 0)) > 0.2) say(p, '"along" must lie across "face"'); }
    if (p.stand !== undefined && !(Array.isArray(p.stand) && p.stand.length === 4 && p.stand.every(Number.isFinite))) say(p, '"stand" is [x, floor, z, yaw]'); if (p.size !== undefined && !(p.size > 0 && p.size < 2)) say(p, '"size" in metres'); if (/grip|rail|rung|handle|tool/.test(p.kind) && p.size > 0.07) say(p, 'too thick for a hand: "size" is the thickness under the fingers');
    for (const g of p.holds ?? []) if (!GEAR.includes(g)) say(p, `no gear "${g}"`); const [x0, x1, y0, y1, z0, z1] = zone.box; if (p.at[0] < x0 - 0.1 || p.at[0] > x1 + 0.1 || p.at[1] < y0 - 0.1 || p.at[1] > y1 + 0.1 || p.at[2] < z0 - 0.1 || p.at[2] > z1 + 0.1) say(p, `lies outside ${zone.id}`);
  }
  for (const p of file.points) if (p.of !== undefined && !here.has(p.of) && !(file.places ?? []).some((q) => q.id === p.of)) say(p, `"of" names ${p.of}, which is not in this file`);
  for (const q of file.places ?? []) { if (!DOES.includes(q.does)) say(q, `no work "${q.does}"`); for (const u of q.use ?? []) if (!here.has(u)) say(q, `uses ${u}, which is not in this file`); } return out;
}

// ---- what follows from the description alone, so that no room has to write it: rungs and grips of the ladders (ladder() in tools/boat/model/structure.py), wheels of the watertight doors (door.js)
export const RUNG = 0.28, FROM = 0.17; // metres between rungs; how far behind the middle of the opening the ladder stands
export const sideOf = (l) => -Math.sign(l.off[0]) || 1;
export function ofLadder(l) {
  const s = sideOf(l), [x, z] = l.at, out = []; for (let i = 0; i < l.joins.length - 1; i++) { const top = l.joins[i], low = l.joins[i + 1]; for (let y = low + RUNG; y < top - 0.02; y += RUNG) out.push({ id: `ladder.${l.id}.${i}.${Math.round((y - low) / RUNG)}`, kind: 'rung', at: [x + s * FROM, y, z], face: [-s, 0, 0], along: [0, 0, 1], size: 0.022, long: 0.4 });
    for (const q of [-1, 1]) out.push({ id: `ladder.${l.id}.${i}.grip${q > 0 ? 1 : 0}`, kind: 'grip', at: [x + s * FROM, top + 0.55, z + q * 0.26], face: [-s, 0, 0], along: [0, 1, 0], size: 0.032, long: 0.9 }); } return out;
}
export const ofDoor = (d) => (d.kind !== 'hatch' ? [] : [-1, 1].map((g) => ({ id: `door.${d.id}.${g < 0 ? 'fore' : 'aft'}`, kind: 'wheel', at: [d.at[0], d.at[1] + (d.top + d.sill) / 2, d.at[2] + 0.19 + g * 0.08], face: [0, 0, g], size: 0.16, turns: [0, 4.4], stand: [d.at[0], d.at[1], d.at[2] + 0.19 + g * 0.62, g < 0 ? Math.PI : 0], part: `door.${d.id}` })));
