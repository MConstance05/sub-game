// Opened with #bench at the end of the address. Plays the same two minute fight on any computer, with every kind of
// blast in it, as fast as the computer can draw it, and shows how long the processor and the graphics card take.
import { callJet, burst } from './sim/jet.js';
import { down } from './sim/air.js';
import { tearWing } from './sim/jetparts.js';
import { hitShip } from './sim/shipwreck.js';
import { Room } from './sim/room.js';
import { START } from './sim/rules.js';
import { Filler } from './net/slim.js';

export const PARTS = [[4, 'Quiet, under water'], [20, 'Torpedoes and decoys'], [31, 'Surface, missiles'], [40, 'Nuclear blast'], [50, 'Its smoke and wave'], [70, 'Deep nuclear blast'], [89, 'Its plume and wave'], [97, 'Orbital blast'], [112, 'Its smoke and wave'], [122, 'Submarine breaking up'], [135, 'Deep down, sonar']];
// Other fights to time. `strike`: sixteen nuclear missiles of both kinds from one submarine, three seconds apart, all coming down in front of it.
// `wreck`: the orbital ship searches, is hit by a nuclear missile and comes down
const WRECK = [[3, 'Getting ready'], [34, 'Scan'], [58.5, 'Fall'], [69, 'Crash'], [85, 'Its smoke and wave']];
const STRIKE = [[11, 'Getting ready'], [31, 'Launches'], [45, 'First blasts'], [60, 'More blasts'], [78, 'The last of them'], [100, 'Smoke and waves']];
// `salvo`: sixteen cruise missiles leave one submarine together and come down a kilometre in front of it
const SALVO = [[3, 'Quiet'], [5, 'All leave the water'], [8, 'On their way'], [14, 'Coming down']];
// `torpedoes`: eight nuclear torpedoes go off a second and a half apart, at every depth
const TORPEDOES = [[2, 'Quiet'], [8, 'First blasts'], [14, 'All of them'], [24, 'Spray falls'], [32, 'Waves']];
// `hyper`: a hypersonic missile leaves, and later another submarine's comes down a little in front
const FAST = [[2, 'Quiet'], [6, 'It climbs'], [12, 'It comes down'], [15, 'Another leaves'], [25, 'It comes down here']];
// `all`: everything the game has, at once: six submarines with their radar planes, helicopters and jets, three destroyers and four cargo ships, some of them
// burning, the orbital ship at work, sixteen nuclear missiles, eight nuclear torpedoes, cruise missiles and hypersonics
const ALL = [[4, 'Quiet'], [20, 'Aircraft, missiles, ships'], [31, 'Launches'], [45, 'First nuclear blasts'], [78, 'All of it'], [100, 'Smoke and waves']];
// `jets`: you fly a fighter jet with its burner lit, through the speed of sound and back, among six others, with guns and missiles, and it is hit again and again
const JETS = [[4, 'Quiet'], [10, 'Burner'], [18, 'Past the speed of sound'], [27, 'Turning, guns, damage'], [36, 'Badly damaged']];
// `carrier0`, `carrier1`, `carrier3`: past a place at sea with no aircraft carrier, with one and its usual group, and with one that has all its aircraft and escorts.
// `carrierdeck`: the same before the first of them has left. `carrierfight`: with all of them again, on fire and under attack. The camera goes round it by itself: far off, close by, along the deck and on it
const CARRIER = [[2, 'Getting ready'], [12, 'From a periscope'], [24, 'From the air'], [36, 'Along the deck'], [48, 'On the deck'], [60, 'The group from far off']];
const FLEETS = { carrier0: { count: 0 }, carrier1: { count: 1 }, carrier3: { count: 1, jets: 12, helis: 6, escorts: 3, rearm: 60 } }; FLEETS.carrierdeck = { ...FLEETS.carrier3, before: 4 }; FLEETS.carrierfight = { ...FLEETS.carrier3, skill: 'fierce' };
const BEFORE = 200; // seconds that pass before the clock starts, so that aircraft are up
const track = (t) => { // from, to, angle; in the ship's own directions
  if (t < 12) return [[310, 5, 40 - t * 12], [0, 18, 0], 40]; if (t < 24) { const a = (t - 12) * 0.35; return [[Math.sin(a) * 270, 110, Math.cos(a) * 270], [0, 15, 0], 50]; }
  if (t < 36) { const z = 230 - (t - 24) * 34; return [[-30, 50, z], [6, 18, z - 110], 55]; } if (t < 48) { const a = (t - 36) * 0.3 - 0.4; return [[2, 21.6, 96], [2 + Math.sin(a) * 40, 21, 96 - Math.cos(a) * 40], 55]; }
  return [[900, 120, -700], [0, 0, 0], 45];
};
// `strafe`: you fly a jet that rakes the deck of a carrier with its gun: a close-in gun, two parked jets, the second seen from behind your own jet, and a satellite dome beside two others
FLEETS.strafe = { ...FLEETS.carrier1, jets: 3, helis: 2, escorts: 0, before: 5, side: 'all' }; const PASS = 8, RAKED = [[[-38.5, 17, 11], -1.75], [[-10.4, 21, -96], -1.9], [[-11.5, 21, -127], -1.3], [[29.2, 27.6, 102.5], 2.2]]; // what each pass is aimed at, and the angle off the bow that it comes from
const SEEN = [[[-58, 24, 28], [-39, 16.5, 10], 36], [[-52, 34, -58], [-9, 20, -100], 45], null, [[50, 39, 134], [28.5, 28, 101], 36]]; // null: from behind your own jet
const FIGHTS = { ...Object.fromEntries(Object.keys(FLEETS).map((k) => [k, CARRIER])), strafe: RAKED.map((_, i) => [(i + 1) * PASS, `Pass ${i + 1}`]), all: ALL, jets: JETS, torpedoes: TORPEDOES, hyper: FAST, crashes: CRASHES, salvo: SALVO, strike: STRIKE, wreck: WRECK }, lasts = (show) => (FIGHTS[show] ?? PARTS).at(-1)[0];
// `crashes`: eighteen aircraft are lost in front of you in half a minute, in every way there is, some of them at once: [second, kind, metres to the side, ahead, height, speed, what hit it, wing gone]
const CRASHES = [[3, 'Quiet'], [12, 'One after another'], [20, 'Several at once'], [30, 'All kinds'], [45, 'Fires and wreckage']];
const LOST = [[3, 'jet', -60, 500, 260, 260, 'gun'], [5, 'jet', 90, 560, 150, 190, 'gun', 2], [7, 'heli', -30, 260, 50, 35, 'gun'], [9, 'jet', 40, 620, 240, 220, 'nuke'], [10.5, 'plane', -140, 900, 160, 140, 'gun'], ...Array.from({ length: 6 }, (_, i) => [14 + i * 0.5, i % 3 === 2 ? 'heli' : 'jet', i * 55 - 140, 420 + (i % 2) * 160, 120 + i * 20, i % 3 === 2 ? 40 : 200, i % 2 ? 'nuke' : 'gun', i === 3 ? 1 : 0]), ...Array.from({ length: 7 }, (_, i) => [22 + i * 0.9, ['jet', 'plane', 'heli'][i % 3], 150 - i * 50, 380 + (i % 3) * 200, 90 + i * 30, [230, 140, 35][i % 3], i % 2 ? 'gun' : 'nuke'])];
const yields = new MessageChannel(), waiting = []; // not slowed down in a tab that is out of sight, unlike a timer
yields.port1.onmessage = () => waiting.shift()?.();
export const breathe = () => new Promise((r) => { waiting.push(r); yields.port2.postMessage(0); });
const seeded = (q) => () => { q = (q * 16807) % 2147483647; return q / 2147483647; };

// Works the fight out beforehand: a list of [time, message] as the host would send them
// `watch`: as a spectator is sent it, instead of the player
function script(game, show, map, watch) {
  const fleet = FLEETS[show], all = show === 'all', jets = show === 'jets', strike = show === 'strike' || all, wreck = show === 'wreck', until = lasts(show), list = [], filler = new Filler(), conn = { open: true, send(m) { m = structuredClone(m); if (m.who !== undefined) m.who = 0; /* the same people every time */ const full = m.t === 's' ? filler.fill(m) : m; if (now >= 0 || !fleet || !['s', 'ev'].includes(m.t)) list.push([Math.max(now, 0), full]); }, close() {} }, room = new Room('BNCH', () => {}); let now = -1;
  room.add(watch ? { open: true, send() {}, close() {} } : conn, 'Bench'); const p = room.players[0]; if (watch) { room.add(conn, 'Spectator'); room.handle(room.players[1], { t: 'watch', on: true }); }
  if (map) room.handle(p, { t: 'map', map }); room.handle(p, { t: 'rules', rules: { ...START, ends: false, orbital: (all || !strike) && show !== 'hyper' && show !== 'crashes' && !jets, ...((all || jets) && { bots: Array(6).fill('gunner'), warships: 3, cargo: 4 }), ...((strike || wreck) && { full: true, loadout: { icbm: 8, deep: 8, ...(all && { missile: 8, hyper: 4, anti: 6, sam: 8 }) } }), ...(fleet && { orbital: false, sides: 'team', fleet: { ...START.fleet, side: 'players', ...fleet } }) } }); room.handle(p, { t: 'start' });
  clearInterval(room.timer);
  const g = room.game, me = g.subs.get(p.id), others = [...g.subs.values()].filter((s) => s !== me), act = (o) => g.action(p.id, o), sink = others[1] ?? others[0];
  g.time = 0; Object.assign(me, { x: 0, z: 900, y: -60, orderY: -60, hdg: 0, v: 5, thr: 2 });
  const missile = (x, z, depth) => act({ a: 'missile', x, z, depth });
  const spots = []; for (let r = 700; r < 1700 && spots.length < 16; r += 60) for (const a of [-0.5, -0.2, 0.1, 0.4]) { const x = Math.sin(a + r) * r * 0.6, z = 900 - r; if (spots.length < 16 && g.terrain.heightAt(x, z) < -210) spots.push({ k: spots.length % 2 ? 'd' : 'n', x, z }); }
  const plan = show === 'torpedoes' ? Array.from({ length: 8 }, (_, i) => [2 + i * 1.5, () => g.torpedoBlast({ x: (i % 4) * 230 - 345, y: [-30, -90, -150, -60][i % 4], z: 350 - Math.floor(i / 4) * 330, owner: 'none', nuke: true })]) : jets ? [[0, () => { me.y = me.orderY = -8; me.mast = true; }]] : show === 'crashes' ? [[0, () => { me.y = me.orderY = -8; me.mast = true; g.traffic.length = 0; }], ...LOST.map(([t, kind, side, ahead, y, v, why, torn], i) => [t, () => { const q = { id: g.nextId++, kind, owner: 'none', x: side, y, z: 900 - ahead, hdg: 0.5 + i * 1.7, pitch: -0.05, roll: 0, v, t: 0, hp: 100, left: 99, flares: 0 }; if (torn) tearWing(q, torn - 1); g.aircraft.push(q); down(g, q, null, why); }])] : show === 'hyper' ? [[0, () => { me.y = me.orderY = -10; g.traffic.length = 0; for (const o of others) o.missiles = o.hypers = 0; }], [1, () => act({ a: 'hyper', x: 0, z: -2400, depth: 12 })],
    [14, () => { const o = others[0]; Object.assign(o, { x: 900, z: -2300, y: -10, orderY: -10, v: 0, hypers: 1, missileCd: 0 }); g.fireMissile(o, { x: 20, z: 560, depth: 12 }, true); }]] : show === 'salvo' ? [[0, () => { me.y = me.orderY = -10; }], [2, () => { for (let i = 0; i < 16; i++) { Object.assign(me, { missiles: 1, missileCd: 0 }); missile((i % 4) * 130 - 195, -100 - Math.floor(i / 4) * 110, 5); } }]] : wreck ? [[0, () => { me.y = me.orderY = -10; g.orbital.next = 2; }], [20, () => { act({ a: 'icbm', ship: true }); me.bay.t = 39; }]] : strike ? [[0, () => { me.y = me.orderY = -10; }], [1, () => { act({ a: 'plan', shots: spots }); for (const b of [me.bay, ...me.bays]) b.t += 30; }]] : [[4, () => act({ a: 'ping' })], [7, () => act({ a: 'torpedo', hdg: 0.05, depth: 60 })], [8, () => act({ a: 'torpedo', hdg: -0.05, depth: 60 })], [9, () => act({ a: 'torpedo', hdg: 0.1, depth: 60, lock: others[0]?.id })],
    [13, () => act({ a: 'decoy' })], [16, () => act({ a: 'mine' })], [17, () => act({ a: 'scan' })], [20, () => { me.y = me.orderY = -6; }],
    [22, () => missile(150, -200, 10)], [24.2, () => missile(-150, -200, 40)], [26.4, () => missile(0, -100, 10)], [28.6, () => missile(150, -250, 10)], [30, () => act({ a: 'rockets', x: 300, z: 0 })],
    [31, () => g.nuclear({ x: 150, z: -350, owner: 'none', y: 0 }, -200)], [40, () => { me.y = me.orderY = -10; act({ a: 'icbm', x: -900, z: -900 }); }], [50, () => g.deepBlast({ x: 200, z: -300, to: -200, owner: 'none' })],
    [89, () => { g.orbital.pass = null; g.orbital.next = 1e9; g.orbital.shot = { at: g.time - 16, x: 0, z: -300, y: 0, sx: 0, sz: -300 }; }],
    [112, () => Object.assign(sink, { x: 120, z: 500, y: -30, orderY: -30 })], [113, () => g.strike(sink, 400, p.id, 'torpedo', 2, { x: 120, y: -30, z: 500 })], [122, () => { me.y = me.orderY = -120; }], [126, () => act({ a: 'ping' })]];
  if (jets) {
    g.hurt = () => {}; const own = () => g.aircraft.find((q) => q.owner === p.id && q.kind === 'jet');
    plan.push([1, () => { for (const s of [me, ...others]) { s.mast = true; s.y = s.orderY = -8; s.jetCd = 0; callJet(g, s, { x: 0, z: 0, load: 'air' }); } g.aircraft.filter((q) => q.kind === 'jet').forEach((q, i) => Object.assign(q, { x: i * 130 - 390, y: 260 + (i % 3) * 60, z: q.owner === p.id ? 2600 : 1500 - i * 260, hdg: 0, state: 'on' })); act({ a: 'jetFly', on: true }); for (const s of others) s.sams = 0; g.traffic.length = 0; }]);
    for (let t = 1.1; t < 36; t += 1 / 30) plan.push([t, () => { const q = own(); if (!q) return; q.left = 200; if (now < 18) { q.hp = 100; q.hurt = undefined; } else { q.hp = Math.max(q.hp ?? 100, 60); if (q.hurt) q.hurt.engine[0] = Math.max(q.hurt.engine[0], 0.5); }
      for (const o of g.aircraft) if (o !== q) o.left = 200; if (now < 18) for (const m of g.jetShots) if (m.target === q) m.dead = true; q.rounds = 300; q.pilot = { f: 1, s: 0, u: 0, h: now < 17 ? 0.25 * Math.sin(now) : Math.PI + 0.25 * Math.sin(now), p: 0.12 * Math.sin(now * 0.7), g: now > 18 && now % 3 < 2, at: g.time, cut: 0 }; }]);
    for (const t of [19, 22, 25, 28, 31]) plan.push([t, () => { const q = own(); if (q) burst(g, q, 'none', 'jet'); }]); for (const t of [12, 20, 26]) plan.push([t, () => act({ a: 'jetFlare' })]);
    plan.sort((a, b) => a[0] - b[0]);
  }
  const c = g.traffic.find((q) => q.cls === 'carrier');
  if (fleet) {
    g.hurt = () => {}; plan.length = 0; me.y = me.orderY = -8;
    if (show === 'strafe') {
      let j = null; const steer = (t) => () => {
        const i = Math.min(RAKED.length - 1, Math.floor(t / PASS)), [[x, y, z], a] = RAKED[i], s = Math.sin(c.hdg), k = Math.cos(c.hdg), X = c.x + x * k - z * s, Z = c.z + x * s + z * k, h = c.hdg + a; me.mast = true; me.jetCd = 0; g.sams = []; g.jetShots = [];
        if (!j || j.dead) { callJet(g, me, { x: c.x, z: c.z, load: 'sdb' }); j = g.aircraft.find((q) => q.owner === p.id && q.kind === 'jet'); if (!j) return; } if (j.pass !== i) Object.assign(j, { pass: i, x: X + Math.sin(h) * 1080, z: Z - Math.cos(h) * 1080, y: 290, hdg: h + Math.PI, pitch: -0.2, roll: 0, v: 170, state: 'on' });
        const d = Math.hypot(X - j.x, Z - j.z), near = d < 270 || j.off === i; if (near) j.off = i; Object.assign(j, { left: 200, hp: 100, hurt: undefined, rounds: 480 }); act({ a: 'jetFly', on: true });
        j.pilot = { f: -0.5, s: 0, u: 0, h: near ? j.hdg : Math.atan2(X + Math.sin(c.hdg) * c.v * 0.9 - j.x, -(Z - Math.cos(c.hdg) * c.v * 0.9 - j.z)) + 0.004 * Math.sin(t * 5), p: near ? 0.25 : Math.atan2(y - j.y, d) + 0.003 * Math.cos(t * 7), g: !near && d < 760, at: g.time, cut: 0 };
      }; for (let t = 0; t < RAKED.length * PASS; t += 1 / 30) plan.push([t, steer(t)]);
    }
    if (show === 'carrierfight') {
      const hit = (x, y, z, k = 'missile') => { const a = Math.sin(c.hdg), b = Math.cos(c.hdg); hitShip(g, c, { x: c.x + x * b - z * a, y, z: c.z + x * a + z * b, k }, k, 'none'); };
      [[0, 19, 40], [24, 26, 90], [20, 5, -20], [6, 19, -90], [-20, 6, 60], [28, 19, 120]].forEach((a, i) => plan.push([1 + i * 1.5, () => hit(...a)]));
      for (let t = 3; t < 58; t += 3) plan.push([t, () => others.forEach((o, i) => { Object.assign(o, { x: c.x + 900 * Math.sin(i * 2 + 1), z: c.z + 900 * Math.cos(i * 2 + 1), y: -10, orderY: -10, missiles: 4, missileCd: 0, hull: 100 }); g.fireMissile(o, { x: c.x + i * 20, z: c.z + 30 * i, depth: 0 }); })]);
      plan.sort((a, b) => a[0] - b[0]);
    }
  }
  if (all) {
    g.hurt = () => {}; // nobody goes down, so that all of it stays there to be drawn
    const each = (f) => () => [me, ...others].forEach(f), ships = g.traffic.filter((q) => q.kind === 'ship');
    others.forEach((o, i) => Object.assign(o, { x: Math.sin(i * 1.05) * 420, z: 500 - Math.cos(i * 1.05) * 420, y: -10, orderY: -10 })); ships.forEach((q, i) => Object.assign(q, { x: (i % 4) * 260 - 390, z: 330 - Math.floor(i / 4) * 330 }));
    plan.push([2, each((s) => { s.mast = true; g.action(s.id, { a: 'awacs' }); })], [3, each((s, i) => g.action(s.id, { a: 'jet', x: i * 90 - 250, z: 300, load: 'air' }))], [4, each((s, i) => g.action(s.id, { a: 'heli', x: i * 110 - 300, z: 420 }))], [5, () => { for (const q of g.aircraft) { q.x *= 0.25; q.z *= 0.25; } }],
      [6, () => { for (const q of ships) hitShip(g, q, { x: q.x, y: 4, z: q.z, k: 'missile' }, 'missile', 'none'); }], ...[8, 12, 16, 34, 40, 50].map((t) => [t, each((s, i) => g.fireMissile(s, { x: i * 80 - 240, z: 250 - (i % 3) * 200, depth: 5 }, i % 3 === 0))]), ...[36, 37.5, 39, 40.5, 52, 53.5, 55, 56.5].map((t, i) => [t, () => g.torpedoBlast({ x: (i % 4) * 230 - 345, y: [-30, -90, -150, -60][i % 4], z: 350 - Math.floor(i / 4) * 330, owner: 'none', nuke: true })]));
    plan.sort((a, b) => a[0] - b[0]);
  }
  for (let i = fleet ? -30 * (fleet.before ?? BEFORE) : 0; i < 30 * until; i++) {
    now = i / 30;
    while (plan.length && plan[0][0] <= now) plan.shift()[1]();
    if (wreck) for (const m of g.missiles) if (m.sky) m.fate = -1; // it gets through
    if (fleet && c) { Object.assign(me, { x: c.x + 280 * Math.cos(c.hdg), z: c.z + 280 * Math.sin(c.hdg), y: me.orderY }); if (show === 'carrierfight') c.hull = Math.max(c.hull, 45); } else if (show) Object.assign(me, { x: 0, z: 900, y: me.orderY, hdg: 0 });
    g.over = null; me.hull = 100; me.flood = 0; if (now < 111) for (const o of others) o.hull = Math.max(o.hull, 60);
    room.step(1 / 30); if (i % 3 !== 1) room.sendSnapshots();
  }
  clearInterval(room.timer); room.game = null;
  return list;
}

// Puts the game in the hands of the script. Returns next(), which draws one more frame, and the clock. `told`: the messages of a fight worked out elsewhere (tools/perf/lib/matches.mjs)
export function takeOver(game, { fps = 60, show = null, map = null, night = false, watch = false, told = null } = {}) {
  const chance = Math.random, real = performance.now.bind(performance); let clock = 1000, i = 0;
  const view = { yaw: 0, pitch: -0.05, dist: 135 }; Math.random = seeded(7); const list = told ?? script(game, show, map, watch); Math.random = seeded(11);
  game.pauseLoop(); game.playAs({ send() {}, close() {}, alone: true, started: true, isHost: true });
  performance.now = () => clock; const { stage } = game, seenAt = () => SEEN[Math.min(SEEN.length - 1, Math.max(0, Math.floor((clock / 1000 - 1) / PASS)))], { update, moveCamera } = stage; let ship = null;
  if (FLEETS[show] && !watch) {
    stage.update = function (dt, s, t) { ship = s?.tr?.find((q) => q.cl) ?? null; if (night) stage.clock = 220; if (show === 'strafe') { const j = stage.fly; if (j && !seenAt()) view.yaw = j.h; else stage.fly = null; } update.call(stage, dt, s, t); };
    stage.moveCamera = (_, t) => { const [f, to, fov] = (show === 'strafe' && seenAt()) || track(clock / 1000 - 1), h = ship?.h ?? 0, x = ship?.x ?? t.x - 280, z = ship?.z ?? t.z, at = ([a, b, c]) => [x + a * Math.cos(h) - c * Math.sin(h), b, z + a * Math.sin(h) + c * Math.cos(h)], cam = stage.camera; cam.position.set(...at(f)); cam.up.set(0, 1, 0); cam.lookAt(...at(to)); if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); } };
  }
  return {
    real, view, get time() { return clock / 1000 - 1; },
    next(before = () => {}, ms = 1000 / fps) {
      clock += ms; const t = clock / 1000 - 1; let said = '';
      while (i < list.length && list[i][0] <= t) { const m = list[i++][1]; if (m.t === 'ev') said += ` ${m.ev.e}${typeof m.ev.k === 'string' ? `:${m.ev.k}` : ''}`; if (m.t !== 'roundEnd' && m.t !== 'matchEnd') game.onMessage(m); }
      if (!watch) Object.assign(game.stage.view, view, { side: t > 20 && t < 122 ? 1 : 0 }); game.play.scan = null; before(); game.frame(clock); return said;
    },
    stop() { if (FLEETS[show] && !watch) Object.assign(stage, { update, moveCamera }); performance.now = real; Math.random = chance; },
  };
}

const at = (list, k) => { const q = [...list].sort((a, b) => a - b); return q[Math.min(q.length - 1, Math.floor(q.length * k))] ?? 0; };
const mean = (q) => q.reduce((a, b) => a + b, 0) / (q.length || 1);

export async function run(game, { width = innerWidth, height = innerHeight, quality, fight = null, map = null, until = lasts(fight), view = {}, night = false, watch = false } = {}) {
  const { stage } = game, gl = stage.renderer.getContext(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), show = Object.assign(document.createElement('pre'), { style: 'position:fixed;inset:0;margin:0;padding:24px;z-index:99;background:#071318;color:#cfe3e8;font:14px/1.5 monospace;overflow:auto' });
  document.body.append(show); show.textContent = 'Working out the fight…'; await breathe();
  if (quality) stage.setQuality(quality);
  const b = takeOver(game, { show: fight, map, night, watch }); Object.assign(b.view, view); stage.renderer.setSize(width, height, false); stage.camera.aspect = width / height; stage.camera.updateProjectionMatrix(); stage.resize = () => {};
  const frames = [], open = [];
  const collect = async () => {
    while (open.length) {
      const f = open[0]; if (!gl.getQueryParameter(f.q, gl.QUERY_RESULT_AVAILABLE)) { await breathe(); continue; }
      f.gpu = gl.getQueryParameter(f.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(f.q); f.q = null; open.shift();
    }
  };
  while (b.time < until) {
    const f = { t: b.time }, a = b.real();
    if (timer) { f.q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, f.q); }
    f.said = b.next();
    if (timer) { gl.endQuery(timer.TIME_ELAPSED_EXT); open.push(f); }
    f.cpu = b.real() - a; frames.push(f); await collect(); if (!timer) await breathe();
    f.all = b.real() - a; // until the graphics card has finished it, with any wait for the driver in between
    if (frames.length % 120 === 0) { show.textContent = `${Math.round((b.time / until) * 100)}%`; await breathe(); }
  }
  b.stop();
  let from = -1; const rows = (FIGHTS[fight] ?? PARTS).map(([to, name]) => { const q = frames.filter((f) => f.t >= from && f.t < to); from = to; return { name, cpu: mean(q.map((f) => f.cpu)), cpu99: at(q.map((f) => f.cpu), 0.99), gpu: mean(q.map((f) => f.gpu ?? 0)), gpu99: at(q.map((f) => f.gpu ?? 0), 0.99), worst: Math.max(...q.map((f) => f.all)) }; });
  const n = (v) => v.toFixed(2).padStart(8), head = `${'Milliseconds a frame'.padEnd(26)}     cpu cpu 99%     gpu gpu 99%   worst`;
  const table = [head, ...rows.map((r) => `${r.name.padEnd(26)}${n(r.cpu)}${n(r.cpu99)}${n(r.gpu)}${n(r.gpu99)}${n(r.worst)}`)].join('\n');
  const slow = [...frames].sort((x, y) => y.all - x.all).slice(0, 14).map((f) => `${f.t.toFixed(2)} s  whole ${f.all.toFixed(1)}  cpu ${f.cpu.toFixed(1)}  gpu ${(f.gpu ?? 0).toFixed(1)} ${f.said}`).join('\n');
  show.textContent = `${width} x ${height}, ${stage.quality}${timer ? '' : ', no graphics card timer in this browser'}\n\n${table}\n\nSlowest frames\n${slow}`;
  return (window.benched = { rows, frames, text: show.textContent });
}

// The same fight at its real pace, drawn as in play: how many frames there are in a second, on average and for the slowest of them. The screen's
// own rate is the most it can be, unless the browser was started without that limit
export async function live(game, { quality, fight = null, map = null, until = lasts(fight), view = {}, night = false, watch = false } = {}) {
  if (quality) game.stage.setQuality(quality);
  const b = takeOver(game, { show: fight, map, night, watch }), frames = []; Object.assign(b.view, view); let last = 0;
  await new Promise((done) => {
    const step = () => { const now = b.real(), ms = last ? now - last : 16; last = now; const t = b.time, said = b.next(undefined, Math.min(100, ms)); frames.push({ t, ms, work: b.real() - now, said }); if (b.time < until) requestAnimationFrame(step); else done(); };
    requestAnimationFrame(step);
  });
  b.stop(); frames.shift(); // the start of the round
  const fps = (q) => { const ms = q.map((f) => f.ms), low = (k) => { const w = [...ms].sort((x, y) => y - x).slice(0, Math.max(1, Math.round(ms.length * k))); return 1000 / mean(w); }; return { fps: 1000 / mean(ms), low1: low(0.01), low01: low(0.001), worst: Math.max(...ms) }; };
  let from = -1; const rows = (FIGHTS[fight] ?? PARTS).map(([to, name]) => { const q = frames.filter((f) => f.t >= from && f.t < to); from = to; return { name, ...fps(q) }; }), whole = { name: 'All of it together', ...fps(frames) };
  const n = (v) => v.toFixed(0).padStart(9), text = [`${'Frames a second'.padEnd(28)}  average   1% low 0.1% low  worst ms`, ...[...rows, whole].map((r) => r.name.padEnd(28) + n(r.fps) + n(r.low1) + n(r.low01) + n(r.worst))].join('\n');
  const slow = [...frames].sort((x, y) => y.ms - x.ms).slice(0, 10).map((f) => `${f.t.toFixed(2)} s  ${f.ms.toFixed(1)} ms  ${f.said}`).join('\n');
  return (window.benched = { rows, whole, frames, text: `${text}\n\nSlowest frames\n${slow}` });
}
