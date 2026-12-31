// Watching a match: a camera that flies anywhere, over and under the water, or goes along with anything there is. For spectators, and for players who
// are out for the rest of the round if the host allows it. It only looks. All that is ever asked of the host is to be shown what one player sees (eyes.js).
import { WORLD, KNOT, ORBITAL, CARRIER, WARSHIP, TRAFFIC, clamp, wrapAngle } from './sim/constants.js';
import { waveHeight } from './view/water.js';
import { partName } from './carriernews.js';

const NAVY = '#c3ccd2', CALM = '#a9b8bd';
export const PACE = { least: 6, usual: 60, most: 900, fast: 4 }; // metres a second, and how much faster with Shift
export const WATCHKEYS = [
  ['W A S D', 'Fly, where you look'], ['Space C', 'Up, down'], ['⇧', 'Faster while you hold it'], ['Wheel', 'Set how fast you fly, or how far you are from what you follow'], ['Right button', 'Zoom in'],
  ['← →', 'Follow the submarines, ships and aircraft, one after another'], ['Tab', 'See what one player sees, with what they have found and no more. ← → go on to the next player, Tab or E back to where you were'], ['V', 'Follow a weapon: the newest first, then the next older one'], ['F', 'Follow what is in the middle of the screen, or let it go. A click does the same'],
  ['M', 'Map. Click on something to follow it, or anywhere else to go there'], ['L', 'Clear water, or the real light under water'], ['N', 'Names and marks on or off'], ['H', 'Hide everything but the picture, also in a player’s view. H again brings it back'], ['O', 'Show or hide the keys'], ['Ctrl', 'Hold it for a mouse pointer, to click on a name at the top or on the map'], ['G', 'Full screen'], ['Esc', 'Menu'],
];
const LEGEND = [['W A S D', 'Fly'], ['Space C', 'Up, down'], ['⇧', 'Faster'], ['← →', 'Follow subs, ships, aircraft'], ['V', 'Follow weapons'], ['Tab', 'Through a player’s eyes'], ['F', 'Follow what you look at'], ['M', 'Map'], ['L', 'Clear water or real light'], ['N', 'Names'], ['H', 'Hide all'], ['O', 'Hide this']];

// Half the size of a ship as the crosshair finds it: across, up from the sea to the top of its deckhouse, along
const bulk = ({ length, beam, wide = beam }, high) => [wide / 2, high / 2, length / 2], BULK = { carrier: bulk(CARRIER, 45), warship: bulk(WARSHIP, 30), cargo: bulk(TRAFFIC.ship, 28) };
// Everything there is to see in a snapshot, as one list. `main`: the arrow keys stop at it. `arm`: V does. far: how near the camera goes to it at first.
// A ship that is going down is still there (`lost`), for whoever follows it or points at it, but the arrow keys pass it by
export function things(s, players) {
  const list = [], hue = (id) => players.find((p) => p.id === id)?.color ?? NAVY, by = (id) => players.find((p) => p.id === id)?.name ?? (String(id).startsWith('carrier') ? 'Aircraft carrier' : id ? 'Destroyer' : '');
  const add = (kind, q, name, far, o) => list.push({ key: kind + (q.i ?? q.k), kind, name, far, x: q.x, y: q.y, z: q.z, h: q.h ?? 0, v: q.v, of: q.ow === undefined ? '' : by(q.ow), color: hue(q.ow), up: 0, i: Number(q.i) || 0, ...o });
  if (!s) return list;
  for (const p of players) { const c = s.c.find((q) => q.k === p.id && q.l === 2); if (c?.alive) add('sub', c, p.name, 160, { color: p.color, hull: c.hull, main: true, up: 14 }); }
  for (const q of s.tr ?? []) if (q.k) { if (q.lo || q.hl > 0) add('ship', q, q.cl ? 'Aircraft carrier' : q.w ? 'Destroyer' : 'Cargo ship', q.cl ? 430 : 260, { color: q.w ? NAVY : CALM, hull: q.lo ? 0 : q.hl, main: !q.lo, lost: !!q.lo, up: q.cl ? 70 : 42, size: BULK[q.cl ? 'carrier' : q.w ? 'warship' : 'cargo'], q }); } else add('whale', q, q.c ? 'Whales' : 'Whale', 60, { color: CALM });
  for (const q of s.ac ?? []) if (q.dk === undefined) add('air', q, q.ak === 2 ? 'Jet' : q.ak ? 'Helicopter' : 'Radar plane', q.ak === 0 ? 110 : 46, { main: !q.fa, up: q.ak ? 6 : 12, q });
  if (s.ob && !s.ob.w) add('orbit', { i: 0, x: s.ob.x, y: ORBITAL.high, z: s.ob.z, h: s.ob.h }, 'Orbital ship', 620, { main: true, up: 40 });
  const arm = (kind, l, name, far, o) => { for (const q of l ?? []) if (!q.done) add(kind, q, typeof name === 'function' ? name(q) : name, typeof far === 'function' ? far(q) : far, { arm: true, ...o, q }); };
  arm('ml', s.ml, (m) => (m.b ? 'SLBM' : m.hy ? 'Hypersonic missile' : m.k ? 'Tomahawk' : 'Cruise missile'), (m) => (m.b ? 120 : 45));
  arm('tp', s.tp, (t) => (t.nd ? 'Needle' : t.nk ? 'Nuclear torpedo' : 'Torpedo'), 32);
  arm('jb', s.jb, (b) => (b.w === 2 ? 'Nuclear bomb' : 'Bomb'), 36); arm('jm', s.jm, 'Jet missile', 34); arm('hf', s.hf, 'Hellfire', 30); arm('sa', s.sa, 'Anti-air missile', 34); arm('an', s.an, 'Anti-missile missile', 34);
  arm('rk', s.rk, (q) => (q.w ? 'Torpedo rocket' : 'Canister'), 34); arm('sd', s.sd, 'SeaScan', 26);
  for (const q of s.dc ?? []) add('dc', q, 'Decoy', 24); for (const q of s.mn ?? []) if (q.l !== 1) add('mn', q, 'Mine', 22); for (const q of s.by ?? []) add('by', q, 'Radio buoy', 24);
  return list;
}

// How far along the line of sight (from `eye`, in the direction yaw and pitch) a ship begins, `room` radians round it included, or null if it is beside it.
// A ship is 150 to 330 m long, so nearness to its middle says nothing about whether somebody looks at it
export function hitsShip(q, eye, yaw, pitch, room = 0) {
  const dx = eye.x - q.x, dy = eye.y - q.y, dz = eye.z - q.z, s = Math.sin(q.h), c = Math.cos(q.h), cp = Math.cos(pitch), wx = Math.sin(yaw) * cp, wz = -Math.cos(yaw) * cp, [w, h, l] = q.size, more = Math.min(room * Math.hypot(dx, dy, dz), 60);
  let near = 0, far = Infinity; for (const [o, d, k] of [[dx * c + dz * s, wx * c + wz * s, w + more], [dy - h, Math.sin(pitch), h + more], [dz * c - dx * s, wz * c - wx * s, l + more]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(o) > k) return null; continue; } const a = (-k - o) / d, b = (k - o) / d; near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : null;
}
// What a spectator reads about an event, or null. who: the name of somebody, in their colour
const HITS = { torpedo: 'a torpedo', missile: 'a missile', icbm: 'an SLBM', deep: 'a deep SLBM', nuketorp: 'a nuclear torpedo', hellfire: 'a Hellfire', rocket: 'a canister', podgun: 'a close-in gun', gun: 'a naval gun', tide: 'a tidal wave', orbital: 'the orbital ship', mine: 'a mine', jetmissile: 'an anti-ship missile', bomb: 'a bomb', sdb: 'a small bomb', cannon: 'a jet’s gun', jetnuke: 'a nuclear bomb', doorgun: 'a helicopter’s door gun', shock: 'the shockwave of a nuclear blast' };
const CRAFT = { jet: 'jet', heli: 'helicopter', plane: 'radar plane' }, ship = (e) => (e.cl ? 'the aircraft carrier' : e.w ? 'a destroyer' : 'a cargo ship');
export function news(e, who) {
  switch (e.e) {
    case 'sunk': return [e.by && e.by !== e.id ? `${who(e.by)} sank ${who(e.id)}` : `${who(e.id)} was lost to ${HITS[e.k] ?? { flooding: 'flooding', collision: 'a collision', grounding: 'running aground', 'crush depth': 'diving too deep' }[e.k] ?? 'the sea'}`, 10000];
    case 'respawn': return [`${who(e.id)} is back`, 5000];
    case 'hit': return e.d >= 5 ? [`${who(e.to)} hit by ${HITS[e.k] ?? 'an explosion'}, ${Math.min(100, e.d)}% damage`, 6000] : null;
    case 'launch': return e.nk ? [`${who(e.own)} fired a nuclear torpedo`, 8000, 'warn'] : [`${who(e.own)} fired a torpedo`, 5000, '', `t${e.own}`];
    case 'lit': return [`${who(e.own)} fired a Needle`, 5000, '', `n${e.own}`];
    case 'missile': return [`${who(e.own)} launched a ${e.hy ? 'hypersonic' : 'cruise'} missile`, 6000, '', `m${e.own}`];
    case 'icbm': return [`${who(e.own)} launched an SLBM`, 10000, 'warn'];
    case 'rocket': return e.n ? null : [`${who(e.own)} launched canisters`, 6000];
    case 'antiHit': return [`${who(e.own)} shot down a missile`, 6000];
    case 'abmHit': return [`${e.cl ? 'The aircraft carrier' : 'A destroyer'} shot down ${who(e.own)}’s SLBM`, 9000];
    case 'called': return [`${who(e.own)} called a ${CRAFT[e.k] ?? 'radar plane'}`, 6000];
    case 'jetFired': return e.w === 'nuke' ? [`${who(e.own)}’s jet dropped a nuclear bomb`, 9000, 'warn'] : null;
    case 'airDown': { const what = CRAFT[e.k] ?? 'radar plane'; return [e.why === 'fuel' ? `A ${what} ran out of fuel` : e.why === 'crash' ? `${who(e.own)} lost a ${what} in a collision` : e.by ? `${who(e.by)} shot down a ${what}` : `A ${what} was shot down`, 7000]; }
    case 'shipLost': return [e.own ? `${who(e.own)} sank ${ship(e)}` : `${ship(e)[0].toUpperCase() + ship(e).slice(1)} is sinking`, 9000];
    case 'raked': { const craft = CRAFT[e.k]; return [`${who(e.own)} destroyed ${craft ? `a ${craft} on` : `the ${partName(e.k)} of`} ${ship({ ...e, w: 1 })}`, 6000]; }
    case 'orbitHit': return [e.own ? `${who(e.own)} brought down the orbital ship` : 'The orbital ship has been hit and is coming down', 9000, 'warn'];
    case 'orbitBlind': return [`${who(e.own)} hit the orbital ship`, 6000];
    case 'orbitStopped': return ['The aircraft carrier shot down the orbital missile', 7000];
    default: return null;
  }
}

export function createWatch({ stage, hud, sound, play, settings, save, getRound, see }) {
  const pos = { x: 0, y: 40, z: 0 }, vel = { x: 0, y: 0, z: 0 }, off = { x: 0, y: 0, z: 0 }, at = { x: 0, y: 0, z: 0 }, held = (...c) => c.some((k) => play.keys.has(k));
  let on = false, kept = null, key = null, dist = 170, pace = PACE.usual, list = [], last = null, fresh = true, back = null, marks = true, bare = false, legend = 0, flown = false, aim = null, told = -1e9, room = 170;
  const v = stage.view, clear = () => settings.clearWater !== false, find = (k) => list.find((q) => q.key === k), said = new Map();
  const box = document.createElement('div'); box.className = 'watchbar'; box.innerHTML = `<div class="followed"></div><div class="legend panel">${LEGEND.map(([k, t]) => `<div><span>${k.split(' ').map((q) => `<kbd>${q}</kbd>`).join('')}</span><span>${t}</span></div>`).join('')}</div>`; hud.root.append(box);
  const line = box.firstChild, keys = box.lastChild;

  function start(first = null) { if (on) return; kept = null; on = true; key = null; fresh = true; back = null; bare = false; legend = settings.watchKeys === false ? 0 : Infinity; flown = false; play.chase = play.kill = null; Object.assign(vel, { x: 0, y: 0, z: 0 }); if (hud.bigMap) hud.toggleMap(); play.first = first; dress(); }
  // Out of the way while you look through a player's eyes, and back to where the camera was
  function hold() { if (!on) return; const { yaw, pitch, dist: far } = v; stop(true); kept = { yaw, pitch, dist: far }; dress(); }
  function resume() { if (!kept) return; Object.assign(v, kept); kept = null; on = true; fresh = false; back = null; if (hud.bigMap) hud.toggleMap(); play.chase = play.kill = null; dress(); }
  // Whose eyes to go to: those of the one you follow, or whose weapon or aircraft it is, or else of whoever is nearest
  function whose() {
    const subs = list.filter((q) => q.kind === 'sub'), id = (q) => q?.key.slice(3), q = key && find(key), by = q && (q.kind === 'sub' ? id(q) : q.q?.ow); if (by && subs.some((o) => id(o) === by)) return by;
    const far = (o) => Math.hypot(o.x - pos.x, o.y - pos.y, o.z - pos.z); return id(subs.sort((a, b) => far(a) - far(b))[0]) ?? null;
  }
  function stop(hold) { kept = null; if (!on) return; on = false; if (hold !== true) { key = null; list = []; } stage.roam = null; stage.clearTo = 0; stage.focusReady = false; v.pitch = clamp(v.pitch, -1.35, 0.9); dress(); }
  const dress = () => { document.body.classList.toggle('spectating', on); hud.root.classList.toggle('watching', on); hud.root.classList.toggle('bare', (on || !!kept) && bare); };
  // Nothing but the picture, or everything again. It stays that way in and out of a player's eyes
  function hide() { bare = !bare; sound.click(); if (bare && hud.bigMap) hud.toggleMap(); dress(); }
  function show() { if (bare) { bare = false; dress(); } }
  const place = (q, k = 0) => Object.assign(at, { x: q.x, y: q.y + (q.kind === 'ship' ? 14 : 0) + k, z: q.z });

  function follow(q, cut) {
    if (!q) return; const was = { ...pos }; back = null; key = q.key; dist = q.far; last = q; aim = null; flown = true;
    v.yaw = wrapAngle(q.h + (q.arm || q.kind === 'air' ? 0.32 : 0.6)); v.pitch = q.y < -8 ? -0.16 : q.kind === 'air' || q.y > 60 ? -0.12 : -0.2;
    place(q); const p = seat(); Object.assign(off, { x: was.x - p.x, y: was.y - p.y, z: was.z - p.z }); if (cut || Math.hypot(off.x, off.y, off.z) > 700) Object.assign(off, { x: 0, y: 0, z: 0 }); // glides over to what is near, and is at once beside what is far away
  }
  function let_go(quiet) { if (!key) return; key = null; Object.assign(vel, { x: 0, y: 0, z: 0 }); if (!quiet) sound.click(); }
  // Where the camera goes to look at `at` from `dist` metres away. dt: it comes nearer or backs off smoothly
  function seat(dt = 0) {
    const cp = Math.cos(v.pitch), x = Math.sin(v.yaw) * cp, y = Math.sin(v.pitch), z = -Math.cos(v.yaw) * cp; let d = dist;
    if (at.y < -9 && at.y - y * d > -4) { const under = (at.y + 4) / y; if (under > last.far * 0.28) d = under; } // under water together with it, not at the waterline where nothing can be seen of it
    room = dt ? room + (d - room) * (1 - Math.exp(-dt * 6)) : d; d = room;
    for (let k = 0; k < 14 && at.y - y * d < stage.terrain.heightAt(at.x - x * d, at.z - z * d) + 3; k++) d *= 0.87; // nearer, rather than through a hill
    return { x: at.x - x * d, y: at.y - y * d, z: at.z - z * d };
  }
  const ceiling = () => (last?.kind === 'orbit' || list.some((q) => q.kind === 'orbit') ? ORBITAL.high + 700 : 2600);

  // The place of the camera, called by the stage in the middle of its own work
  function camera(dt) {
    const cam = stage.camera, T = stage.terrain, fov = 58 - 40 * v.zoom, q = key && find(key);
    if (q) {
      if (last && (q.arm || q.kind === 'air')) v.yaw = wrapAngle(v.yaw + clamp(wrapAngle(q.h - last.h), -0.3, 0.3)); // it turns along with what flies or runs
      last = q; place(q); const p = seat(dt), ease = Math.exp(-dt * 5); off.x *= ease; off.y *= ease; off.z *= ease; Object.assign(pos, { x: p.x + off.x, y: p.y + off.y, z: p.z + off.z });
    } else {
      const cp = Math.cos(v.pitch), sin = Math.sin(v.yaw), cos = Math.cos(v.yaw), f = (held('KeyW', 'ArrowUp') ? 1 : 0) - (held('KeyS', 'ArrowDown') ? 1 : 0), r = (held('KeyD') ? 1 : 0) - (held('KeyA') ? 1 : 0), u = (held('Space') ? 1 : 0) - (held('KeyC') ? 1 : 0);
      const x = sin * cp * f + cos * r, y = Math.sin(v.pitch) * f + u, z = -cos * cp * f + sin * r, n = Math.hypot(x, y, z), go = n ? (pace * (held('ShiftLeft', 'ShiftRight') ? PACE.fast : 1)) / Math.max(1, n) : 0, ease = 1 - Math.exp(-dt * (n ? 5 : 6));
      if (n) { back = null; flown = true; }
      vel.x += (x * go - vel.x) * ease; vel.y += (y * go - vel.y) * ease; vel.z += (z * go - vel.z) * ease;
      if (back) { const k = back.v * dt * Math.min(1, back.left); pos.x += back.x * k; pos.y += back.y * k; pos.z += back.z * k; if ((back.left -= dt) <= 0) back = null; } // away from a great blast
      pos.x += vel.x * dt; pos.y += vel.y * dt; pos.z += vel.z * dt;
    }
    const R = WORLD.hardRadius * 1.3, r = Math.hypot(pos.x, pos.z); if (r > R) { pos.x *= R / r; pos.z *= R / r; }
    pos.y = clamp(pos.y, T.heightAt(pos.x, pos.z) + 2.5, ceiling());
    if (Math.abs(fov - cam.fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 12); cam.updateProjectionMatrix(); }
    cam.position.set(pos.x, pos.y, pos.z); cam.rotation.set(v.pitch, -v.yaw, 0); stage.focusReady = stage.focusAir = false; stage.chaseFrom = null;
    if ((stage.shake = Math.max(0, stage.shake - dt * 1.3)) > 0) { const k = clamp(stage.shake, 0, 1.5) ** 2 * 0.012; cam.rotation.x += (Math.random() - 0.5) * k; cam.rotation.y += (Math.random() - 0.5) * k; }
  }

  // Before the stage draws: what there is, and what became of whatever was followed
  function look(s) {
    list = things(s, getRound().players); stage.roam = camera; stage.clearTo = clear() ? 1 : 0;
    if (fresh && s) { fresh = false; const q = find('sub' + play.first) ?? list.find((o) => o.kind === 'sub') ?? list[0]; if (q) { follow(q, true); flown = false; } }
    if (key && !find(key)) { // sunk, or it has gone off: stay where it was, or back away from a blast that would swallow the camera
      const big = last.q?.b ? 1500 : last.q?.nk || last.name === 'Nuclear bomb' ? 800 : 0; if (big) { const c = { x: pos.x - last.x, y: Math.max(20, pos.y - last.y), z: pos.z - last.z }, n = Math.hypot(c.x, c.y, c.z) || 1, deep = last.y < -5; back = { x: c.x / n, y: deep ? 0.12 : 0.28, z: c.z / n, left: 3.2, v: big / 2.7 }; } let_go(true);
    }
    aim = key ? null : inSight();
  }
  // What the middle of the screen is on: the thing itself, or the mark over it. Something small beside a ship or in front of it comes first if it is really meant
  function inSight() {
    const p = {}, W = innerWidth / 2, H = innerHeight / 2, room = (12 / H) * Math.tan((stage.camera.fov * Math.PI) / 360); let best = null, low = 46, ship = null, first = Infinity;
    for (const q of list) {
      let d = Infinity; for (const up of [q.kind === 'ship' ? 12 : 0, q.lost ? 0 : q.up - 8]) { stage.project(q.x, q.y + up, q.z, p); if (p.on) d = Math.min(d, Math.hypot(p.x - W, p.y - H)); } d += q.main ? 0 : 8; if (d < low) { low = d; best = q; }
      if (q.size) { const t = hitsShip(q, stage.camera.position, v.yaw, v.pitch, room); if (t !== null && t < first) { first = t; ship = q; } }
    }
    return ship && (low > 24 || best.kind === 'ship') ? ship : best;
  }
  function step(by) {
    const l = list.filter((q) => q.main || q.key === key), n = l.length; if (!l.some((q) => q.main)) return; const k = l.findIndex((q) => q.key === (key ?? last?.key)); let i = k < 0 ? 0 : key ? (k + by + n) % n : k; if (!l[i].main) i = (i + by + n) % n; sound.click(); follow(l[i]);
  }
  function weapon() {
    const l = list.filter((q) => q.arm).sort((a, b) => b.i - a.i), k = l.findIndex((q) => q.key === key);
    if (!l.length) { say('Nothing is in the water or in the air right now'); return; } sound.click(); follow(l[(k + 1) % l.length]);
  }
  const say = (text) => { hud.r.ribbons.querySelector('.said')?.remove(); hud.note(text, 'ribbons', 2200, 'said'); };
  const DO = {
    ArrowLeft: () => step(-1), ArrowRight: () => step(1), KeyV: weapon, KeyF: () => pick(), KeyE: () => let_go(), KeyM: () => { show(); hud.toggleMap(pos); sound.click(); },
    KeyL: () => { settings.clearWater = !clear(); save(); sound.click(); say(clear() ? 'Clear water' : 'Real light: dark from 200 m down. <kbd>L</kbd> for clear water'); },
    Tab: () => { const id = whose(); if (id) { sound.click(); see(id); } else say('Nobody is left to look through'); },
    KeyN: () => { marks = !marks; sound.click(); }, KeyH: hide, KeyO: () => { legend = legend ? 0 : Infinity; settings.watchKeys = !!legend; save(); sound.click(); },
    // These take you off what you follow, and on from there
    KeyW: () => let_go(true), KeyS: () => let_go(true), KeyA: () => let_go(true), KeyD: () => let_go(true), ArrowUp: () => let_go(true), ArrowDown: () => let_go(true), Space: () => let_go(true), KeyC: () => let_go(true),
  };
  function pick() { if (key) let_go(); else if (aim) { sound.click(); follow(aim); } }
  function clickMap(e) {
    if (e.button !== 0) return; const { x, z } = hud.mapAt; let best = null, near = hud.metres(18);
    for (const q of list) { if (q.lost) continue; const d = Math.hypot(q.x - x, q.z - z) + (q.main ? 0 : hud.metres(5)); if (d < near) { near = d; best = q; } }
    sound.click(); if (best) follow(best); else { let_go(true); last = null; const wet = pos.y < 0, y = wet ? clamp(pos.y, stage.terrain.heightAt(x, z) + 25, -12) : Math.max(60, pos.y, stage.terrain.heightAt(x, z) + 40); Object.assign(pos, { x, y, z }); Object.assign(vel, { x: 0, y: 0, z: 0 }); v.pitch = clamp(v.pitch, -0.5, 0.1); flown = true; }
    hud.toggleMap();
  }
  function wheel(turn) {
    if (key) dist = clamp(dist * Math.exp(turn * 0.0011), last.far * 0.3, Math.max(900, last.far * 4)); else { pace = clamp(pace * Math.exp(-turn * 0.0014), PACE.least, PACE.most); told = performance.now(); }
  }
  const turn = (dx, dy) => { v.yaw = wrapAngle(v.yaw + dx); v.pitch = clamp(v.pitch - dy, -1.5, 1.45); };

  // The words at the bottom: what you follow, and how it is doing
  function words(t) {
    const q = key && find(key), depth = q && (q.y < -3 - (q.lost ? 20 : 0) ? `${Math.round(-q.y)} m deep` : q.y > 20 || q.kind === 'air' ? `${q.y > 95 ? Math.round(q.y / 10) * 10 : Math.round(q.y)} m up` : 'on the surface');
    const html = q ? `<b style="color:${q.color}">${esc(q.name)}</b><span>${[q.of && !q.main ? esc(q.of) : q.kind === 'air' ? esc(q.of) : '', q.v === undefined ? '' : `${Math.round(Math.abs(q.v) / KNOT)} knots`, q.kind === 'orbit' ? '' : depth, q.hull === undefined ? '' : q.lost ? 'sinking' : `hull ${Math.round(q.hull)}%`].filter(Boolean).join(' · ')}</span>` : t - told < 1600 ? `<span>${Math.round(pace)} metres a second</span>` : aim && marks ? `<span><kbd>F</kbd> Follow ${esc(aim.name)}</span>` : '';
    if (line.dataset.html !== html) { line.dataset.html = html; line.innerHTML = html; }
    const shown = !!legend; if (keys.hidden === shown) keys.hidden = !shown;
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

  // An event, as a line of news. The same kind from the same boat only once in a while
  function tell(e, who) {
    const n = news(e, who); if (!n) return; const [text, ms, cls = '', often] = n, now = performance.now(); if (often) { if (now - (said.get(often) ?? -1e9) < 12000) return; said.set(often, now); }
    hud.note(text, 'feed', ms, cls);
  }
  const press = (code) => { DO[code]?.(); };
  return {
    start, stop, hold, resume, hide, show, look, words, press, pick, clickMap, wheel, turn, tell, step, pos,
    follow: (id) => { const q = find('sub' + id); if (q) { sound.click(); follow(q); } },
    get on() { return on; }, get list() { return list; }, get marks() { return marks && !bare; }, get bare() { return bare; }, get key() { return key; }, get aim() { return aim; }, get keys() { return !!legend; }, get flown() { return flown; },
  };
}
