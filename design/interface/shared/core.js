// What the three prototypes share: the state of a pretended match and lobby, the actions, scaling, and the frame around it. It knows nothing of the game's own
// code and the game knows nothing of it. Every direction draws all of this in its own way.
import { heights, N, R } from './terrain.js';
import { icons } from './icons.js';
export { icons };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)];
export const deg = (r) => (Math.round((r * 180) / Math.PI) % 360 + 360) % 360, pad = (n, l = 3) => String(Math.round(n)).padStart(l, '0');
export const clock = (s) => `${Math.floor(Math.max(0, s) / 60)}:${pad(Math.floor(Math.max(0, s) % 60), 2)}`;
export const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---- the sea floor ----------------------------------------------------------
export function heightAt(x, z) {
  const u = clamp(((x + R) / (2 * R)) * N - 0.5, 0, N - 1.001), v = clamp(((z + R) / (2 * R)) * N - 0.5, 0, N - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * N + i;
  return ((heights[k] * (1 - a) + heights[k + 1] * a) * (1 - b) + (heights[k + N] * (1 - a) + heights[k + N + 1] * a) * b) / 4;
}
export const grid = (x, z) => { const h = 2600, c = Math.floor((x + h) / 1000), r = Math.floor((z + h) / 1000); return `${String.fromCharCode(65 + clamp(r, 0, 5))}${clamp(c, 0, 5) + 1}`; }; // the same 1 km squares as the game's own map
export const bearing = (a, b) => Math.atan2(b.x - a.x, -(b.z - a.z)), range = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);

// ---- teams and lobby ---------------------------------------------------------
export const TEAMS = [
  { id: 0, name: 'Blue', long: 'Blue Team', color: '#4aa8ff', safe: '#4aa8ff', mark: '●' }, { id: 1, name: 'Red', long: 'Red Team', color: '#ff5b4d', safe: '#ff7a1a', mark: '■' },
  { id: 2, name: 'Gold', long: 'Gold Team', color: '#f3b73b', safe: '#ffe14d', mark: '▲' }, { id: 3, name: 'Violet', long: 'Violet Team', color: '#b98cff', safe: '#d9d9ff', mark: '◆' },
];
export const KINDS = [['hunter', 'Hunter', 'Comes after you with torpedoes'], ['ghost', 'Ghost', 'Hides on the sea floor and ambushes'], ['gunner', 'Gunner', 'Keeps its distance and fires missiles'], ['trapper', 'Trapper', 'Lays mines and leads you over them'], ['any', 'Surprise', 'Any of the four, you find out which']];
export const kindName = (k) => KINDS.find((q) => q[0] === k)?.[1] ?? k;
export const SKILLS = ['Recruit', 'Regular', 'Veteran', 'Elite'];
const BOTNAMES = ['Kestrel', 'Marlin', 'Viper', 'Osprey', 'Barracuda', 'Mako', 'Heron', 'Lamprey', 'Pike', 'Sturgeon', 'Skua', 'Narwhal'];
export const SLOTS = 4; // submarines in a team

// ---- loadout with a budget ----------------------------------------------------
// [id, name, icon, group, points each, room it takes, the most, unit]. Costs are examples for this study, nothing is balanced yet
export const STORE = [
  ['torpedo', 'Torpedo', 'torpedo', 'Tubes', 12, 'rack', 24], ['needle', 'Needle', 'needle', 'Tubes', 20, 'rack', 24], ['tomahawk', 'Tomahawk', 'tomahawk', 'Tubes', 28, 'rack', 24], ['nuketorp', 'Nuclear torpedo', 'nuketorp', 'Tubes', 110, 'rack', 2],
  ['missile', 'Cruise missile', 'missile', 'Missiles', 24, 'hatch', 12], ['hyper', 'Hypersonic missile', 'hyper', 'Missiles', 40, 'hatch', 12], ['icbm', 'SLBM', 'icbm', 'Missiles', 150, 'silo', 16], ['deep', 'Deep SLBM', 'deep', 'Missiles', 150, 'silo', 16],
  ['decoy', 'Decoy', 'decoy', 'Defence', 8, null, 12], ['anti', 'Anti-missile missile', 'anti', 'Defence', 12, null, 12], ['sam', 'Surface-to-air missile', 'sam', 'Defence', 10, null, 8], ['mine', 'Sonar mine', 'mine', 'Defence', 14, null, 8],
  ['scan', 'SeaScan drone', 'scan', 'Support', 40, null, 2], ['buoy', 'Radio buoy', 'buoy', 'Support', 8, null, 4], ['heli', 'Helicopter', 'heli', 'Support', 70, null, 1], ['jet', 'Fighter jet', 'jet', 'Support', 90, null, 1], ['plane', 'Radar plane', 'plane', 'Support', 50, null, 1],
].map(([id, name, icon, group, cost, room, most]) => ({ id, name, icon, group, cost, room, most }));
export const ROOMS = { rack: ['Torpedo racks', 24], hatch: ['Missile hatches', 12], silo: ['Silos', 16] };
export const PRESETS = { Hunter: { torpedo: 14, needle: 4, tomahawk: 2, nuketorp: 0, missile: 6, hyper: 0, icbm: 0, deep: 0, decoy: 8, anti: 6, sam: 4, mine: 4, scan: 1, buoy: 2, heli: 1, jet: 0, plane: 0 },
  Striker: { torpedo: 6, needle: 0, tomahawk: 4, nuketorp: 0, missile: 8, hyper: 4, icbm: 1, deep: 0, decoy: 5, anti: 5, sam: 2, mine: 0, scan: 0, buoy: 2, heli: 0, jet: 0, plane: 0 },
  Warden: { torpedo: 10, needle: 2, tomahawk: 0, nuketorp: 0, missile: 4, hyper: 0, icbm: 0, deep: 0, decoy: 10, anti: 12, sam: 8, mine: 6, scan: 1, buoy: 3, heli: 1, jet: 1, plane: 0 } };
export function budget(l = S.load, rules = S.rules) {
  const spent = STORE.reduce((n, w) => n + w.cost * Math.max(0, l[w.id] - (w.id === 'decoy' ? rules.minDecoys : 0)), 0), room = Object.fromEntries(Object.keys(ROOMS).map((k) => [k, STORE.filter((w) => w.room === k).reduce((n, w) => n + l[w.id], 0)])), faults = [];
  if (spent > rules.points) faults.push({ text: `${spent - rules.points} points over the budget`, what: 'points' });
  for (const [k, [name, most]] of Object.entries(ROOMS)) if (room[k] > most) faults.push({ text: `${name}: ${room[k] - most} too many`, what: k });
  for (const w of STORE) { const most = rules.limits[w.id]; if (most !== undefined && l[w.id] > most) faults.push({ text: most ? `${w.name}: the host allows ${most}` : `${w.name}: not allowed by the host`, what: w.id }); }
  if (l.decoy < rules.minDecoys) faults.push({ text: `At least ${rules.minDecoys} decoys`, what: 'decoy' });
  return { spent, left: rules.points - spent, room, faults };
}
export const mostOf = (w) => Math.min(w.most, S.rules.limits[w.id] ?? 99);

// ---- state --------------------------------------------------------------------
export const S = {
  screen: 'menu', set: { scale: 1, wide: false, safe: false, back: 'under', situation: 'hunting', future: true, contrast: false, still: false }, name: 'Captain', code: 'BNWF', picked: null, tab: null, now: 0,
  teams: [
    { bots: [['Kestrel', 'hunter', 1]], people: [['You', true, true], ['Thornback', true]], carrier: 1, jets: 6, helis: 3, destroyers: 2 },
    { bots: [['Viper', 'ghost', 2], ['Marlin', 'gunner', 1]], people: [['Halyard', true]], carrier: 1, jets: 4, helis: 2, destroyers: 1 },
    { bots: [], people: [['Bosun', false], ['Marrow', true]], carrier: 0, jets: 0, helis: 0, destroyers: 2 },
    { bots: [['Osprey', 'trapper', 1], ['Barracuda', 'any', 1], ['Mako', 'hunter', 2]], people: [], carrier: 0, jets: 0, helis: 0, destroyers: 0 },
  ],
  count: 4, watchers: ['Fathom'], me: 0,
  rules: { map: '5 × 5 km', floor: 'Random', wins: 2, minutes: 15, points: 1000, minDecoys: 4, sweeps: true, day: true, orbital: false, port: true, limits: { nuketorp: 0, icbm: 1, deep: 1, jet: 1 } },
  load: { ...PRESETS.Hunter }, preset: 'Hunter', pod: 'podgun',
  own: { x: -90, z: 640, h: -0.36, v: 9, depth: 58, want: 58, th: 2, rud: 0, hull: 86, noise: 0.22, heard: 0.8, hearing: 82, quiet: false, array: false, floor: 210, crush: 330 },
  tubes: [1, 1, 0.55, 0.2], weapon: 'torpedo', count_: { torpedo: 14, needle: 4, tomahawk: 2, missile: 6, hyper: 2, icbm: 1, deep: 1, decoy: 8, anti: 6, sam: 4, mine: 4, scan: 1, buoy: 2, rockets: 2, heli: 1, jet: 1, plane: 1 }, decoys: [1, 1],
  systems: { bow: 'ok', torp: 'ok', com: 'ok', miss: 'ok', reac: 'ok', eng: 'ok', stern: 'ok' }, water: { bow: 0, torp: 0, com: 0, miss: 0, reac: 0, eng: 0, stern: 0 },
  plan: { on: true, together: true, kind: 'missile', state: 'edit', t: 0, targets: [{ id: 1, kind: 'missile', at: 'S1' }, { id: 2, kind: 'missile', at: 'S1' }, { id: 3, kind: 'hyper', at: 'D4' }, { id: 4, kind: 'icbm', x: 700, z: -760 }] },
  target: 'S1', feed: [], layers: { depth: true, relief: true, contacts: true, lost: true, sensors: true, routes: true, air: true, strike: true, ports: true, missions: true, grid: true }, bind: {}, ctx: 'sub', toast: null,
};
// What this boat and its team know. `err`: how far off the place may be, in metres. `age`: seconds since it was last found. Nobody's true position is in here
export const contacts = [
  { id: 'S1', side: 'hostile', kind: 'sub', name: 'Submarine', x: -200, z: -1000, h: 1.9, v: 7, depth: 140, err: 70, age: 4, src: 'Active sonar', conf: 0.9, team: 1, d: 150 },
  { id: 'D4', side: 'hostile', kind: 'destroyer', name: 'Destroyer', x: 1750, z: 330, h: -1.2, v: 14, depth: 0, err: 25, age: 2, src: 'Radar plane', conf: 1, team: 2 },
  { id: 'S2', side: 'hostile', kind: 'sub', name: 'Submarine', x: 640, z: -520, h: 0.4, v: 0, depth: null, err: 380, age: 154, src: 'Last known', conf: 0.35, team: null, lost: true },
  { id: 'B7', side: 'unknown', kind: 'bearing', name: 'Noise', b: 1.28, w: 0.1, r: 1900, age: 1, src: 'Passive sonar', conf: 0.4 },
  { id: 'B8', side: 'unknown', kind: 'bearing', name: 'Noise', b: -2.35, w: 0.17, r: 1500, age: 6, src: 'Towed array', conf: 0.25 },
  { id: 'M2', side: 'neutral', kind: 'cargo', name: 'Cargo ship', x: -1700, z: -1430, h: 1.3, v: 12, depth: 0, err: 0, age: 0, src: 'Known traffic', conf: 1 },
  { id: 'F1', side: 'friend', kind: 'sub', name: 'Thornback', x: -1350, z: 300, h: 0.5, v: 8, depth: 90, err: 0, age: 0, src: 'Data link', conf: 1, team: 0 },
  { id: 'F2', side: 'friend', kind: 'sub', name: 'Kestrel', x: 420, z: 1380, h: 0.1, v: 9, depth: 120, err: 0, age: 0, src: 'Data link', conf: 1, team: 0 },
  { id: 'CV', side: 'friend', kind: 'carrier', name: 'Carrier', x: -1720, z: 1330, h: 0.75, v: 15, depth: 0, err: 0, age: 0, src: 'Data link', conf: 1, team: 0 },
  { id: 'DD', side: 'friend', kind: 'destroyer', name: 'Destroyer', x: -1330, z: 1030, h: 0.7, v: 16, depth: 0, err: 0, age: 0, src: 'Data link', conf: 1, team: 0 },
  { id: 'H1', side: 'friend', kind: 'heli', name: 'Helicopter', x: -260, z: -330, h: 5.9, v: 40, depth: -45, err: 0, age: 0, src: 'Data link', conf: 1, team: 0, air: true, dip: 420 },
  { id: 'J1', side: 'friend', kind: 'jet', name: 'Fighter jet', x: 900, z: 830, h: 0.9, v: 230, depth: -600, err: 0, age: 0, src: 'Data link', conf: 1, team: 0, air: true, orbit: [950, 700, 420] },
  { id: 'A3', side: 'hostile', kind: 'jet', name: 'Aircraft', x: 1640, z: -1480, h: 3.8, v: 210, depth: -800, err: 60, age: 3, src: 'Radar plane', conf: 0.8, team: 2, air: true },
];
export const get = (id) => contacts.find((c) => c.id === id);
export const mines = [{ x: -480, z: 210 }, { x: 260, z: 250 }], port = { name: 'Naval port', x: -820, z: 130, note: 'Repairs and rearming. Neutral' };
export const missions = [{ id: 'I1', kind: 'in', name: 'Insertion', x: 560, z: 690 }, { id: 'O1', kind: 'obj', name: 'Radar station', x: 1130, z: 420 }, { id: 'E1', kind: 'out', name: 'Extraction', x: 1640, z: 830 }], teamRoute = [[560, 690], [760, 560], [930, 470], [1130, 420], [1370, 560], [1500, 720], [1640, 830]];
export const route = [[-90, 640], [-330, 330], [-420, -60], [-240, -420]], shots = [{ id: 'T1', kind: 'torpedo', side: 'friend', path: [[-150, 470], [-330, 20], [-300, -560], [-200, -1000]], p: 0.35, sp: 52 }];
const KIND = { missile: { name: 'Cruise', long: 'Cruise missile', sp: 200, prep: 2, icon: 'missile', r: 85 }, hyper: { name: 'Hypersonic', long: 'Hypersonic missile', sp: 900, prep: 2, icon: 'hyper', r: 32 }, icbm: { name: 'SLBM', long: 'SLBM', fly: 20, prep: 40, icon: 'icbm', r: 400 }, deep: { name: 'Deep SLBM', long: 'Deep SLBM', fly: 24, prep: 40, icon: 'deep', r: 310 } };
export const strikeKind = (k) => KIND[k];
export const spot = (t) => { if (t.at) { const c = get(t.at); return { x: c.x, z: c.z, name: c.id }; } return { x: t.x, z: t.z, name: grid(t.x, t.z) }; };
export const flight = (t) => KIND[t.kind].fly ?? range(S.own, spot(t)) / KIND[t.kind].sp + 4;
// When each weapon leaves and lands. Together: everything lands with the slowest, or as near to it as its launch order allows
export function schedule(p = S.plan) {
  const list = p.targets.map((t) => ({ ...t, fly: flight(t), prep: KIND[t.kind].prep })), gap = { missile: 0, hyper: 0, icbm: 0, deep: 0 }; list.forEach((t) => { const c = t.kind === 'missile' || t.kind === 'hyper' ? 'missile' : 'icbm'; t.off = t.prep + gap[c]; gap[c] += c === 'missile' ? 2 : 3; });
  const land = Math.max(0, ...list.map((t) => t.off + t.fly)); for (const t of list) { t.go = p.together ? land - t.fly : t.off; t.hit = t.go + t.fly; } return { list, land };
}
export const strikeOk = () => (S.own.depth > 36 ? { ok: false, text: 'Rise to 30 m to launch' } : { ok: true, text: 'Ready to launch' });
// The height of the land and the depth of the water along a line, for the side view of a missile's path
export const profile = (a, b, n = 60) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return heightAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t); });

// ---- actions --------------------------------------------------------------------
const listeners = new Set(); export const onTick = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const say = (text, tone = '') => { S.feed.unshift({ text, tone, t: S.now }); S.feed.length = Math.min(S.feed.length, 5); S.toast = { text, tone, t: performance.now() }; };
export const act = {
  go(s) { S.last = S.screen; S.screen = s; if (s === 'map') S.plan.on = true; location.hash !== `#${s}` && history.replaceState(null, '', `#${s}`); draw(); },
  back() { act.go(S.screen === 'menu' ? 'menu' : ['map', 'pause'].includes(S.screen) ? 'hud' : ['teams', 'loadout'].includes(S.screen) ? 'lobby' : S.screen === 'settings' && S.last === 'pause' ? 'pause' : 'menu'); },
  tab(t) { S.tab = t; draw(); }, pick(i) { S.picked = S.picked === i ? null : i; draw(); }, teamcount(n) { S.count = +n; draw(); },
  join(i) { i = +i; const from = S.teams[S.me], to = S.teams[i]; if (i === S.me || used(to) >= SLOTS) return; from.people = from.people.filter((p) => !p[2]); to.people.unshift(['You', true, true]); S.me = i; draw(); },
  addbot(i, k = 'hunter') { const t = S.teams[+i]; if (used(t) >= SLOTS) return; const taken = S.teams.flatMap((q) => q.bots.map((b) => b[0])); t.bots.push([BOTNAMES.find((n) => !taken.includes(n)), k, 1]); draw(); },
  delbot(i, n) { S.teams[+i].bots.splice(+n, 1); draw(); }, nobots(i) { S.teams[+i].bots = []; draw(); },
  botkind(i, n, d = 1) { const b = S.teams[+i].bots[+n], at = KINDS.findIndex((k) => k[0] === b[1]); b[1] = KINDS[(at + +d + KINDS.length) % KINDS.length][0]; draw(); },
  botskill(i, n, to) { const b = S.teams[+i].bots[+n]; b[2] = to === undefined ? (b[2] + 1) % SKILLS.length : +to; draw(); },
  fleet(i, what, d) { if (what === "carrier" && +d === 0) d = -1; const t = S.teams[+i], most = { carrier: 1, destroyers: 3, jets: 12, helis: 6 }[what]; t[what] = clamp(t[what] + +d, 0, most); if (what === 'carrier') { if (t.carrier) { t.jets ||= 4; t.helis ||= 2; } else t.jets = t.helis = 0; } draw(); },
  rule(k, v) { S.rules[k] = v === 'toggle' ? !S.rules[k] : v; draw(); }, step(k, d, lo, hi) { S.rules[k] = clamp(S.rules[k] + +d, +lo, +hi); draw(); },
  limit(k, d) { const w = STORE.find((q) => q.id === k), n = clamp((S.rules.limits[k] ?? w.most) + +d, 0, w.most); if (n === w.most) delete S.rules.limits[k]; else S.rules.limits[k] = n; draw(); },
  ready() { const p = S.teams[S.me].people.find((q) => q[2]); p[1] = !p[1]; draw(); },
  preset(k) { S.preset = k; S.load = { ...PRESETS[k] }; draw(); }, load(k, d) { const w = STORE.find((q) => q.id === k); S.load[k] = clamp(S.load[k] + +d, 0, w.most); S.preset = 'Custom'; draw(); }, pod(k) { S.pod = k; draw(); },
  throttle(d) { S.own.th = clamp(S.own.th + +d, 0, 5); }, setth(n) { S.own.th = +n; }, depth(d) { S.own.want = clamp(S.own.want + +d, 2, 330); },
  weapon(k) { S.weapon = k; draw(); }, group(k) { S.group = S.group === k ? null : k; draw(); }, target(id) { S.target = id; S.sel = null; draw(); }, cycle(d = 1) { const l = contacts.filter((c) => c.side === 'hostile'); S.target = l[(l.findIndex((c) => c.id === S.target) + +d + l.length) % l.length].id; draw(); },
  fire() { const w = S.weapon, tube = ['torpedo', 'needle', 'tomahawk', 'nuketorp'].includes(w); if (tube) { const i = S.tubes.findIndex((t) => t >= 1); if (i < 0) return say('No tube is loaded', 'warn'); S.tubes[i] = 0; } if (!(S.count_[w] > 0)) return say('None left', 'warn'); S.count_[w]--; say(`${STORE.find((q) => q.id === w)?.name ?? 'Weapon'} away`, 'good'); if (tube) { const c = get(S.target), o = S.own; if (c.x !== undefined) shots.push({ id: `T${shots.length + 1}`, kind: 'torpedo', side: 'friend', path: [[o.x, o.z], [(o.x + c.x) / 2 + 60, (o.z + c.z) / 2], [c.x, c.z]], p: 0, sp: 52 }); } draw(); },
  use(k) { if (k === 'ping') { S.pinged = S.now; return say('Active sonar. Everyone in range hears it', 'warn'); } if (k === 'quiet') { S.own.quiet = !S.own.quiet; S.own.th = Math.min(S.own.th, 2); say(S.own.quiet ? 'Silent running' : 'Normal running'); return draw(); } if (k === 'array') { S.own.array = !S.own.array; say(S.own.array ? 'Towed array out' : 'Towed array in'); return draw(); } if (k === 'decoy') { const i = S.decoys.findIndex((d) => d >= 1); if (i < 0) return say('Decoys reload', 'warn'); S.decoys[i] = 0; S.count_.decoy--; say('Decoy away', 'good'); return draw(); } if (S.count_[k] > 0) { S.count_[k]--; say(`${STORE.find((q) => q.id === k)?.name ?? k}: used`, 'good'); } draw(); },
  layer(k) { S.layers[k] = !S.layers[k]; draw(); }, planuse(k) { S.plan.kind = k; draw(); }, together() { if (S.plan.state === 'edit') S.plan.together = !S.plan.together; draw(); }, unplan(id) { if (S.plan.state === 'edit') S.plan.targets = S.plan.targets.filter((t) => t.id !== +id); draw(); }, clear() { if (S.plan.state === 'edit') S.plan.targets = []; draw(); },
  aim(x, z, at) { const p = S.plan; if (p.state !== 'edit') return; const have = p.targets.filter((t) => t.kind === p.kind).length; if (have >= S.count_[p.kind]) { say(`No more ${KIND[p.kind].name} missiles on board`, 'warn'); return draw(); } const id = Math.max(0, ...p.targets.map((t) => t.id)) + 1; p.targets.push(at ? { id, kind: p.kind, at } : { id, kind: p.kind, x: +x, z: +z }); draw(); },
  strike() { const p = S.plan; if (p.state !== 'edit') { p.state = 'edit'; p.t = 0; say('Strike called off', 'warn'); return draw(); } if (!p.targets.length) return; const k = strikeOk(); if (!k.ok) { say(k.text, 'warn'); S.own.want = 28; return draw(); } p.state = 'run'; p.t = 0; say('Strike started', 'warn'); draw(); },
  set(k, v) { S.set[k] = v === 'toggle' ? !S.set[k] : ['true', 'false'].includes(v) ? v === 'true' : isNaN(+v) ? v : +v; apply(); draw(); }, ctx(k) { S.ctx = k; S.catching = null; draw(); }, catch(k) { S.catching = S.catching === k ? null : k; draw(); }, situation(k) { S.set.situation = k; apply(); draw(); }, copy() { S.copied = performance.now(); say('Invitation copied', 'good'); draw(); },
};
export const used = (t) => t.people.length + t.bots.length;
export const teams = () => TEAMS.slice(0, S.count).map((t, i) => ({ ...t, col: S.set.safe ? t.safe : t.color, ...S.teams[i], used: used(S.teams[i]) }));
export const faultsOf = () => { const f = [], t = teams(); if (t.filter((q) => q.used).length < 2) f.push('At least two teams need a submarine'); const w = t.flatMap((q) => q.people).filter((p) => !p[1]).map((p) => p[0]); if (w.length) f.push(`Waiting for ${w.join(' and ')}`); return f; };

// ---- a pretended match, ten steps a second -------------------------------------------
function step(dt) {
  S.now += dt; const o = S.own, top = [-5, 0, 9, 17, 25, 33][o.th] * (o.quiet ? 0.5 : 1); o.v += (top - o.v) * Math.min(1, dt * 0.35); o.depth += clamp(o.want - o.depth, -5.5 * dt, 5.5 * dt); o.x += Math.sin(o.h) * o.v * 0.51 * dt * 0.5; o.z -= Math.cos(o.h) * o.v * 0.51 * dt * 0.5; if (Math.hypot(o.x + 90, o.z - 640) > 420) o.h += 0.12 * dt;
  o.noise = clamp((Math.abs(o.v) / 33) ** 1.3 * (o.quiet ? 0.4 : 1) + 0.04, 0, 1); o.heard = 0.3 + o.noise * 2.9; o.hearing = Math.round(100 - o.noise * 78); o.floor = Math.max(20, -heightAt(o.x, o.z));
  S.tubes = S.tubes.map((t) => Math.min(1, t + dt / 22)); S.decoys = S.decoys.map((t) => Math.min(1, t + dt / 14));
  for (const c of contacts) { if (c.x === undefined) { c.b += Math.sin(S.now / 9 + c.w * 40) * 0.0009; continue; } if (c.orbit) { const a = S.now * 0.16; c.x = c.orbit[0] + Math.cos(a) * c.orbit[2]; c.z = c.orbit[1] + Math.sin(a) * c.orbit[2]; c.h = a + Math.PI; } else if (!c.lost && !c.air) { c.x += Math.sin(c.h) * c.v * 0.2 * dt; c.z -= Math.cos(c.h) * c.v * 0.2 * dt; } if (c.lost) { c.age += dt; c.err = Math.min(620, c.err + dt * 1.6); } else if (c.err) c.age = (c.age + dt) % 6; }
  for (const s of shots) s.p = s.p >= 1 ? 1.01 : s.p + (dt * s.sp) / 1500; const gone = shots.findIndex((s) => s.p > 1); if (gone >= 0) { const s = shots.splice(gone, 1)[0]; if (s.side === 'friend') { say('Torpedo hit S1', 'good'); if (!shots.some((q) => q.side === 'friend')) shots.push({ ...s, p: 0 }); } }
  const p = S.plan; if (p.state === 'run') { const was = p.t; p.t += dt; const { list, land } = schedule(); for (const t of list) { if (was < t.go && p.t >= t.go) say(`${KIND[t.kind].long} away, ${spot(t).name}`, 'warn'); if (was < t.hit && p.t >= t.hit) say(`Impact at ${spot(t).name}`, 'good'); } if (p.t > land + 4) { p.state = 'edit'; p.t = 0; draw(); } }
}
function apply() {
  const q = S.set, d = document.documentElement, k = q.situation; d.dataset.safe = q.safe ? 1 : 0; d.dataset.contrast = q.contrast ? 1 : 0; d.dataset.back = q.back; d.dataset.situation = k; d.dataset.future = q.future ? 1 : 0;
  // text follows the height of the window, but less than in proportion: a laptop keeps readable letters, a large screen gains room
  const h = Math.min(innerHeight, innerWidth * 0.62); d.style.fontSize = `${Math.min(16 * clamp((h / 1080) ** 0.75, 0.84, 1.5) * q.scale, Math.max(12, innerHeight / 49), Math.max(12, innerWidth / 86)).toFixed(2)}px`; d.dataset.wide = q.wide ? 1 : 0; // never larger than what still fits
  const hit = k === 'damaged', o = S.own; o.hull = hit ? 41 : 86; o.crush = hit ? 232 : 330; Object.assign(S.systems, { bow: 'ok', torp: hit ? 'hurt' : 'ok', com: 'ok', miss: hit ? 'lost' : 'ok', reac: 'ok', eng: 'ok', stern: hit ? 'hurt' : 'ok' }); Object.assign(S.water, { torp: hit ? 0.38 : 0, miss: hit ? 0.62 : 0, stern: hit ? 0.12 : 0 });
  const top = q.back !== 'under'; if (S.wasTop !== top) { S.wasTop = top; o.depth = o.want = top ? 3 : 58; }
  const danger = shots.find((s) => s.side === 'hostile'); if ((k === 'attack' || hit) && !danger) shots.push({ id: 'X1', kind: 'torpedo', side: 'hostile', path: [[-200, -1000], [-60, -420], [-10, 180], [-90, 640]], p: 0.45, sp: 9 }); else if (!(k === 'attack' || hit) && danger) shots.splice(shots.indexOf(danger), 1);
}
export const threat = () => shots.find((s) => s.side === 'hostile');
export const along = (path, p) => { const seg = path.slice(1).map((b, i) => Math.hypot(b[0] - path[i][0], b[1] - path[i][1])), all = seg.reduce((a, b) => a + b, 0); let d = clamp(p, 0, 1) * all; for (let i = 0; i < seg.length; i++) { if (d <= seg[i] || i === seg.length - 1) { const t = seg[i] ? d / seg[i] : 0, a = path[i], b = path[i + 1]; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, h: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }; } d -= seg[i]; } };

// ---- drawing the screens -----------------------------------------------------------
let screens = {}, app, off = null, queued = false;
export function draw() { if (queued || !app) return; queued = true; queueMicrotask(() => { queued = false; const was = app.dataset.screen, f = document.activeElement?.dataset?.act, sc = screens[S.screen] ?? screens.menu, keep = $$('[data-keep]', app).map((e) => [e.dataset.keep, e.scrollTop]); off?.(); off = null; if (!was) apply(); app.dataset.screen = S.screen in screens ? S.screen : 'menu'; app.innerHTML = sc.html(); app.classList.toggle('enter', was !== app.dataset.screen); off = sc.mount?.(app) ?? null; sc.tick?.(app); for (const [k, y] of keep) { const e = $(`[data-keep="${k}"]`, app); if (e && was === app.dataset.screen) e.scrollTop = y; } if (f) $(`[data-act="${CSS.escape(f)}"]`, app)?.focus({ preventScroll: true }); parent !== window && parent.postMessage({ proto: 'at', screen: S.screen }, '*'); }); }
export function run(list, { keys } = {}) {
  screens = list; app = $('#app'); S.screen = location.hash.slice(1).split('?')[0] || 'menu'; new URLSearchParams(location.search).forEach((v, k) => { if (k in S.set) act.set(k, v); }); apply();
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; e.preventDefault(); for (const one of b.dataset.act.split(';')) { const [name, ...a] = one.split(':'); act[name]?.(...a); } });
  document.addEventListener('input', (e) => { const k = e.target.dataset?.in; if (k) act[k.split(':')[0]](...k.split(':').slice(1), e.target.value); });
  document.addEventListener('keydown', (e) => { if (e.target.matches?.('input[type=text],input:not([type])')) return; if (S.catching) { e.preventDefault(); if (e.code !== 'Escape') { S.bind[`${S.ctx}.${S.catching}`] = (e.shiftKey && !e.code.startsWith('Shift') ? 'Shift+' : '') + e.code; if (/^(Shift|Control|Alt)/.test(e.code)) return; } S.catching = null; return draw(); }
    if (keys?.(e)) { e.preventDefault(); return; } const play = ['hud', 'map', 'heli', 'jet', 'ship'].includes(S.screen);
    if (e.code === 'Escape') { act.go({ hud: 'pause', map: 'hud', pause: 'hud', heli: 'hud', jet: 'hud', ship: 'hud' }[S.screen] ?? (S.screen === 'menu' ? 'menu' : (act.back(), S.screen))); return; }
    if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code) && !play) { const f = $$('button:not(:disabled),input,select', app).filter((q) => q.offsetParent), at = document.activeElement, r = at && f.includes(at) ? at.getBoundingClientRect() : null; if (at?.type === 'range') return; e.preventDefault(); if (!r) return f[0]?.focus(); const dx = { ArrowLeft: -1, ArrowRight: 1 }[e.code] ?? 0, dy = { ArrowUp: -1, ArrowDown: 1 }[e.code] ?? 0; let best = null, far = 1e9; for (const q of f) { if (q === at) continue; const b = q.getBoundingClientRect(), x = b.x + b.width / 2 - r.x - r.width / 2, y = b.y + b.height / 2 - r.y - r.height / 2, on = x * dx + y * dy, side = Math.abs(x * dy) + Math.abs(y * dx); if (on > 4 && on + side * 2.2 < far) { far = on + side * 2.2; best = q; } } best?.focus(); return; }
    if (!play) return; const k = { KeyW: ['throttle', 1], KeyS: ['throttle', -1], Space: ['depth', -10], KeyC: ['depth', 10], KeyM: ['go', S.screen === 'map' ? 'hud' : 'map'], KeyI: ['go', S.screen === 'map' ? 'hud' : 'map'], KeyF: ['use', 'ping'], KeyQ: ['use', 'quiet'], KeyH: ['use', 'array'], KeyX: ['cycle', e.shiftKey ? -1 : 1], Digit3: ['use', 'decoy'], Digit1: S.screen === 'map' ? null : ['weapon', 'torpedo'] }[e.code]; if (k) { e.preventDefault(); act[k[0]](k[1]); } });
  addEventListener('resize', () => { apply(); draw(); });
  addEventListener('message', (e) => { const m = e.data; if (m?.proto === 'set') { act.set(m.k, String(m.v)); } if (m?.proto === 'go') act.go(m.screen); });
  addEventListener('hashchange', () => { const s = location.hash.slice(1); if (s && s !== S.screen) act.go(s); });
  let last = performance.now(); setInterval(() => { const t = performance.now(), dt = Math.min(0.5, (t - last) / 1000); last = t; if (document.hidden || S.set.still) return; step(dt); screens[S.screen]?.tick?.(app); for (const f of listeners) f(dt); }, 100); draw(); window.proto = { S, act };
}
