// The captain that plays the matches of the balance runs. Better than the computer's captains of the game (src/sim/captains.js): it uses every weapon it has,
// by the same doctrine whatever it carries, so that only the loadouts differ. It knows only what its own sonar, mast and aircraft tell it.
import { SUB, TORPEDO, NEEDLE, NUKETORP, needleTime, LOADS, MISSILE, HYPER, ICBM, DEEPNUKE, TOMAHAWK, ROCKETS, ANTI, WORLD, PING, MINE, clamp, wrapAngle, bearingTo, missileFlightTime, crushDepthOf } from '../../src/sim/constants.js';
import { planFlight, hitsLand, SINK } from '../../src/sim/flight.js';
import { planHyper, hyperTime } from '../../src/sim/hyper.js';
import { linked, seesAir } from '../../src/sim/air.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), MODE = { deep: [[1, 120, 230]], mid: [[1, 45, 90]], shallow: [[1, 14, 32]], mixed: [[0.5, 110, 210], [0.3, 45, 85], [0.2, 12, 20]] };

export class Skipper {
  constructor(g, id, kit, { habit, skill, random }) { Object.assign(this, { g, id, kit, habit, skill, r: random, next: 0, think: 0, fired: {}, nextShot: 25, course: null, goal: null, raid: null, seen: new Set(), mineAt: 40, air: 40 + random() * 40, pingAt: 20 + random() * 20, warn: null, jinked: null, jink: null, salvo: 0 }); }
  get s() { return this.g.subs.get(this.id); }
  note(k, n = 1) { this.fired[k] = (this.fired[k] ?? 0) + n; }
  act(m) { this.g.action(this.id, m); }
  // News that everybody hears: a ballistic missile has left somewhere
  hear(ev) { if (ev.e === 'icbm' && ev.own !== this.id && !this.slbm) this.slbm = { at: this.g.time, wait: this.r() < this.skill ? 1.2 + this.r() * 3 : 99, side: this.r() < 0.5 ? 1 : -1 }; }

  // ---- what it knows ----
  target() {
    const g = this.g, s = this.s; let best = null;
    for (const o of g.subs.values()) {
      if (o.id === this.id || !o.alive) continue; const c = g.contact(this.id, o.id);
      if (c.level === 2) { const d = flat(o, s); if (!best || best.fix < 2 || d < best.d) best = { id: o.id, fix: 2, x: o.x, y: o.y, z: o.z, v: o.v, h: o.hdg, d, at: g.time }; }
      else if (best?.fix === 2) continue;
      else if (c.level === 1 && c.heard) { const fix = c.solved >= 1 ? 1 : 0.5, d = flat(c.heard, s); if (!best || best.fix < fix || (best.fix === fix && d < best.d)) best = { id: o.id, fix, x: c.heard.x, y: null, z: c.heard.z, v: 6, h: o.hdg, d, at: g.time, guess: true }; }
      else if (c.sat && c.sat.until > g.time && !best) best = { id: o.id, fix: 0.3, x: c.sat.x, y: null, z: c.sat.z, v: 0, h: 0, d: flat(c.sat, s), at: g.time };
    }
    if (best?.fix === 2) this.last = best; else if (best && this.last?.id === best.id && g.time - this.last.at < 25) best.y = this.last.y;
    if (best) { this.mark = best; best.y ??= -70; }
    return best;
  }

  // ---- steering ----
  free(a) {
    const g = this.g, s = this.s; for (let f = 90; f <= 450; f += 60) { const x = s.x + Math.sin(a) * f, z = s.z - Math.cos(a) * f; if (Math.hypot(x, z) > WORLD.battleRadius - 60 && Math.hypot(x, z) > Math.hypot(s.x, s.z)) return false; const sx = Math.cos(a) * 35, sz = Math.sin(a) * 35; if (Math.max(g.terrain.heightAt(x + sx, z + sz), g.terrain.heightAt(x - sx, z - sz)) > s.y + f * 0.15 - 20) return false; } return true;
  }
  steer(a) { for (let k = 0; k < 20; k++) { const q = wrapAngle(a + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.32); if (this.free(q)) { this.course = q; return; } } this.course = wrapAngle(this.s.hdg + 2.6); this.up = this.g.time + 8; }
  depth(y) { const g = this.g, s = this.s; let floor = -1e9; for (const f of [0, 60, 130, 220]) floor = Math.max(floor, g.terrain.heightAt(s.x + Math.sin(s.hdg) * f, s.z - Math.cos(s.hdg) * f)); s.orderY = clamp(y, Math.min(-SUB.surfaceDepth, Math.max(floor + 26, 20 - crushDepthOf(s.hull))), -SUB.surfaceDepth); }

  step(dt) {
    const g = this.g, s = this.s; if (!s.alive || g.time < 0) return; s.auto = true; s.autoSam = true;
    if ((this.next -= dt) > 0) return; const el = 0.2; this.next = 0.2;
    const t = this.target(), fish = this.threat(); this.air -= el; this.mineAt -= el; this.pingAt -= el; this.stuck = Math.abs(s.v) < 1.2 && s.thr > 1 ? (this.stuck ?? 0) + el : 0; if (this.stuck > 4) this.back = g.time + 9;
    if ((this.think -= el) <= 0) { this.think = 1.6; this.plan(t); }
    let thr = this.pace ?? 3, y = -this.cruise(), rud = null;
    if (this.raid) { const shield = this.s.podLoad > 1 && s.podLeft[s.podLoad] > 0; if (shield) { this.deck = g.time + 14; if (!s.pod && -s.y < 4.4) this.raise(); } y = this.raid.surface || shield ? -1 : -23; thr = 2; } // whoever has a shield on deck launches from under it
    const up = !fish && !this.raid && this.guard(); if (up) { y = -1; thr = 3; }
    // Dangers, the worst last
    const m = this.sky(up); if (m) { y = m.y; thr = m.thr ?? thr; if (m.turn) this.steer(m.turn); }
    if (fish) { const f = this.evade(fish); thr = 5; if (f) { rud = f.side; y = f.y; } if (this.raid && !this.raid.armed) this.raid = null; else if (this.raid) y = -23; }
    if (g.time < (this.back ?? 0)) { g.input(this.id, { thr: 0, rud: 0, dive: 0 }); s.orderY = Math.min(-30, s.y + 12); } else {
      if (this.course === null || !this.free(this.course)) this.steer(this.course ?? s.hdg); this.depth(g.time < (this.up ?? 0) ? Math.max(y, s.y + 20) : y);
      g.input(this.id, { thr, rud: rud ?? clamp(wrapAngle(this.course - s.hdg) * 2, -1, 1), dive: 0 });
    }
    if (g.time > 20) this.fight(t, fish);
  }
  // Depth it likes to keep: changes now and then, as players do
  cruise() { const g = this.g; if (!this.keep || g.time > this.keep.until) { let q = this.r(); const row = MODE[this.habit].find(([p]) => (q -= p) <= 0) ?? MODE[this.habit][0]; this.keep = { until: g.time + 50 + this.r() * 50, d: row[1] + this.r() * (row[2] - row[1]) }; } return this.keep.d; }

  plan(t) {
    const g = this.g, s = this.s, k = this.kit; this.pace = 3; const far = k.missile + k.hyper > 5 && k.torpedo + k.needle < 6, want = far ? 1500 : 650;
    if (t) { const a = bearingTo(s.x, s.z, t.x, t.z); this.goal = null; if (t.d > want * 1.25) this.steer(a + (this.side ??= this.r() < 0.5 ? 0.35 : -0.35)); else { this.steer(a + (t.d < want * 0.6 ? 2.3 : 1.5) * Math.sign(this.side ?? 1)); this.pace = 2; } return; }
    const old = this.mark && g.time - this.mark.at < 90 ? this.mark : null;
    if (!this.goal || flat(this.goal, s) < 280) { const a = this.r() * 6.283, q = Math.sqrt(this.r()) * WORLD.battleRadius * 0.6; this.goal = old && this.r() < 0.7 ? { x: old.x + (this.r() - 0.5) * 500, z: old.z + (this.r() - 0.5) * 500 } : { x: Math.sin(a) * q, z: Math.cos(a) * q }; if (old) this.mark = null; }
    this.steer(bearingTo(s.x, s.z, this.goal.x, this.goal.z)); this.side = null;
  }

  // ---- getting out of the way ----
  threat() {
    const g = this.g, s = this.s; let best = null, near = 1e9;
    for (const t of g.torpedoes) { if (t.owner === this.id && !t.nuke) continue; const d = Math.hypot(t.x - s.x, t.y - s.y, t.z - s.z); if ((t.target === this.id || (t.nuke && !(t.hold > 0) && d < (t.owner === this.id ? (t.run > 250 ? 420 : 0) : 700))) && d < near) { best = t; near = d; } }
    return best && { t: best, d: near };
  }
  evade({ t, d }) {
    const g = this.g, s = this.s, late = (this.slow ??= new Map()); if (!late.has(t.id)) { const q = this.r(); late.set(t.id, { at: g.time + 0.5 + this.r() * 1.5, try: q < this.skill, jink: 2.7 + this.r() * 1.9, side: null }); } const q = late.get(t.id); if (g.time < q.at || !q.try) return null;
    if (!t.fast && t.owner !== this.id && d < 430 && s.decoys > 0 && s.decoyCd <= 0 && s.decoyUp > 0 && g.time - (this.threw ?? -9) > 3 && !(t.decoy)) { const had = s.decoys; this.act({ a: 'decoy' }); if (s.decoys < had) { this.note('decoy'); this.threw = g.time; } }
    if (t.nuke) { if (this.think > 1) this.steer(bearingTo(t.x, t.z, s.x, s.z)); return null; }
    const left = d / Math.max(20, t.v - s.v * Math.cos(t.hdg - s.hdg)), floor = g.terrain.heightAt(s.x, s.z);
    if (left < (t.fast ? 6 : q.jink)) { q.side ??= { side: (Math.sin(t.hdg - s.hdg) > 0 ? 1 : -1), y: s.y - floor > 90 && s.y > -240 ? s.y - 60 : s.y + 60 }; return q.side; }
    if (!q.ran) { q.ran = true; this.steer(t.hdg + (this.r() < 0.5 ? 0.7 : -0.7)); } return null;
  }
  // The other loads of the launcher only work on the surface: up it goes when aircraft or missiles are after it, and it isn't deep
  guard() {
    const g = this.g, s = this.s, k = s.podLoad; if (!k || !(s.podLeft[k] > 0)) return false;
    const air = k !== 2 && g.aircraft.some((q) => !q.dead && q.state !== 'fall' && q.owner !== this.id && flat(q, s) < 1700 && seesAir(g, s, q)), shot = k !== 1 && g.missiles.some((q) => !q.dead && !q.big && q.phase === 1 && !q.hyper && g.threat(s, q) !== null);
    if ((air || shot) && s.y > -60) this.deck = g.time + 14; if (!(g.time < (this.deck ?? 0))) { if (s.pod?.kind && s.pod.stage === 'up') this.act({ a: 'rockets' }); return false; }
    if (!s.pod && -s.y < 4.4) this.raise(); return true;
  }
  raise() { this.act({ a: 'rockets' }); if (this.s.pod) this.note(['', 'podair', 'podshield', 'podgun'][this.s.podLoad]); }
  sky(up) {
    const g = this.g, s = this.s; let out = null;
    for (const m of g.missiles) {
      if (m.owner === this.id || m.dead || m.big || g.threat(s, m) === null) continue; const w = (this.warned ??= new Map()); if (!w.has(m.id)) w.set(m.id, g.time + (this.r() < this.skill ? 0.7 + this.r() * 1.6 : 99)); if (g.time < w.get(m.id)) continue;
      // With interceptors left and no time to get deep, it stays up where they work; otherwise down it goes
      const stand = up || s.antis > 0 && !m.hyper && s.y > -50 && !(this.raid?.armed);
      out = m.hyper ? { y: -130, turn: s.hdg + 1.5, thr: 5 } : stand ? { y: up ? -1 : Math.max(s.y, -50), thr: 5 } : { y: -95, thr: 5 };
    }
    const b = this.slbm; if (b) { if (g.time - b.at > 27) this.slbm = null; else if (g.time - b.at > b.wait) { b.deep ??= s.y < -95 ? this.r() < 0.65 : this.r() < 0.25; if (!b.ran) { b.ran = true; this.steer(s.hdg + b.side * 0.5); } out = { y: b.deep ? -16 : -172, thr: 5 }; if (this.raid && !this.raid.armed) this.raid = null; } }
    return out;
  }

  // ---- weapons ----
  fight(t, fish) {
    const g = this.g, s = this.s, k = this.kit;
    if (this.raid) { this.press(t, fish); }
    this.support(t, fish);
    if (fish && !fish.t.fast && fish.d < 500 && !fish.t.nuke) { if (this.r() < 0.02 && t) this.torpedo(t); return; }
    // No fix yet but something to be heard: one ping, and shoot with what comes back
    if (this.pingAt <= 0 && s.pingCd <= 0) { const ready = this.nextShot <= g.time; if (!t || (t.fix < 1 && t.d < 1900 && ready)) { this.act({ a: 'ping' }); this.pingAt = t ? 15 + this.r() * 10 : 35 + this.r() * 25; } else if (t.fix === 1 && ready && t.d < 1500 && this.r() < 0.1) { this.act({ a: 'ping' }); this.pingAt = 15 + this.r() * 10; } }
    // A nuclear one needs no fix: a satellite picture, or that of a radar plane, is enough to send it after
    if (t && t.fix < 1 && !this.raid && !s.bay && g.time > 60 && t.d > 1000 && -s.y < 100 && (s.icbms > 0 || s.deeps > 0) && this.r() < 0.05) { const n = s.deeps > 0 && (s.icbms <= 0 || this.r() < 0.5) && g.terrain.heightAt(t.x, t.z) < -130 ? 'deep' : s.icbms > 0 ? 'icbm' : null; if (n) { this.raid = { what: n, until: g.time + 75, n: 0, armed: false, id: t.id, blind: true }; return; } }
    if (!t || t.fix < 1 || g.time < this.nextShot || this.raid) { if (!this.raid) this.idle(t); return; }
    const deep = -t.y, can = [], clear = !g.terrain.lineBlocked(s.x, s.y, s.z, t.x, t.y, t.z), cruiseable = t.fix === 2 && deep < 68;
    if (s.missiles > 0 && cruiseable && t.d > 480 && t.d < 3400 && -s.y < 130) can.push(['missile', 3 * (s.missiles >= 2 ? 1 : 0.5) * (deep < 55 ? 1 : 0.5)]);
    if (s.hypers > 0 && t.fix === 2 && deep < 85 && t.d > 2050 && -s.y < 130) can.push(['hyper', 3]);
    if (s.icbms > 0 && !s.bay && t.d > 900 && deep < 115 && -s.y < 110 && g.time > 45) can.push(['icbm', 1.2]);
    if (s.deeps > 0 && !s.bay && t.d > 1000 && deep > 50 && -s.y < 130 && g.terrain.heightAt(t.x, t.z) < -130 && g.time > 45) can.push(['deep', 2]);
    if (k.rockets && s.salvos > 0 && !s.podCd && t.fix === 2 && t.d > 230 && t.d < 1250 && deep < 95 && -s.y < 90) can.push(['rockets', 2]);
    for (let i = 0; i < LOADS.length; i++) { const n = LOADS[i]; if (!g.canLoad(s, i)) continue; const w = this.fits(n, t, deep, clear); if (w > 0) can.push([n, w * (i === s.load ? 1.6 : 0.6)]); }
    if (!can.length) { this.idle(t); return; }
    let q = this.r() * can.reduce((a, [, w]) => a + w, 0); const [what] = can.find(([, w]) => (q -= w) <= 0) ?? can[0];
    if (LOADS.includes(what)) { if (LOADS.indexOf(what) !== s.load) { this.swap(what); return; } this.torpedo(t); } else this.raid = { what, until: g.time + (what === 'icbm' || what === 'deep' ? 75 : 30), surface: what === 'rockets', n: 0, armed: false, id: t.id };
  }
  fits(n, t, deep, clear) {
    const s = this.s, range = { torpedo: 1500, needle: 900, nuketorp: 1400, tomahawk: 4000 }[n];
    if (n === 'tomahawk') return t.fix === 2 && deep < 58 && t.d > 700 && -s.y < TOMAHAWK.deepest - 5 ? 2.5 : 0;
    if (!clear || t.d > range) return 0; if (n === 'nuketorp') return t.d > 620 ? 1.5 : 0; if (n === 'needle') return t.fix === 2 && t.d > 180 ? (t.d < 550 ? 2.4 : 1.2) : 0; return t.d > 200 ? 2 : 0.5;
  }
  swap(n) { const s = this.s, to = LOADS.indexOf(n); if (s.swap || s.tubes.every((q) => q > 14)) return; for (let i = 0; i < 4 && s.load !== to; i++) this.act({ a: 'load' }); this.nextShot = this.g.time + 3; }
  // Nothing to shoot at: put into the tubes what it has most of
  idle() { const s = this.s, g = this.g; if (!(g.canLoad(s, s.load))) return; if (LOADS[s.load] === 'tomahawk' && this.r() < 0.01) { const n = LOADS.findIndex((_, i) => i !== 1 && g.canLoad(s, i)); if (n >= 0) this.swap(LOADS[n]); } }
  torpedo(t) {
    const g = this.g, s = this.s, n = LOADS[s.load], left = g.left(s, s.load); if (!g.canLoad(s, s.load) || !s.tubes.includes(0)) { return; } const N = { torpedo: TORPEDO, needle: NEEDLE, nuketorp: NUKETORP }[n];
    if (n === 'tomahawk') { this.act({ a: 'torpedo', x: t.x, z: t.z, depth: -t.y, lock: t.id }); }
    else {
      const fast = n === 'needle', lead = fast ? needleTime(t.d, wrapAngle(bearingTo(s.x, s.z, t.x, t.z) - s.hdg)) : t.d / N.speed, v = t.guess ? 0 : t.v, x = t.x + Math.sin(t.h) * v * lead, z = t.z - Math.cos(t.h) * v * lead, off = (this.r() * 2 - 1) * (fast ? 0.018 : 0.05) * (t.fix === 2 ? 1 : 2), h = bearingTo(s.x, s.z, x, z) + off, far = Math.hypot(x - s.x, z - s.z);
      this.act({ a: 'torpedo', hdg: h, depth: -t.y, lock: t.id, ...(fast && { x: s.x + Math.sin(h) * far, y: t.y, z: s.z - Math.cos(h) * far }) });
    }
    if (g.left(s, n === LOADS[s.load] ? s.load : LOADS.indexOf(n)) < left || left === Infinity) { this.note(n); this.salvo++; const pair = n === 'torpedo' || n === 'needle' || n === 'tomahawk'; this.nextShot = g.time + (pair && this.salvo % 2 ? 3.5 : n === 'nuketorp' ? 20 : 10 + this.r() * 6); }
  }
  press(t, fish) {
    const g = this.g, s = this.s, q = this.raid; if (q.armed && !(s.bay && !s.bay.gone)) { this.raid = null; this.nextShot = g.time + 4; return; } if (q.armed) return;
    if (g.time > q.until || (fish && fish.d < 600)) { this.raid = null; this.nextShot = g.time + 3; return; } if (-s.y > (q.surface ? 4.4 : 29)) return;
    if (q.what === 'rockets') { if (q.n) { if (!s.pod || s.pod.stage === 'down') { this.raid = null; this.nextShot = g.time + 6; } return; } if (!t || t.fix < 2 || t.d < ROCKETS.minRange + 20 || t.d > ROCKETS.maxRange) return; const n = s.salvos; this.act({ a: 'rockets', x: t.x, z: t.z, depth: clamp(-t.y, 8, 100), lock: t.id }); if (s.pod) { q.n = 1; this.note('rockets'); } return n; }
    if (!t || t.fix < (q.blind ? 0.3 : q.what === 'icbm' || q.what === 'deep' ? 1 : 2) || s.missileCd > 0) return; const deep = -t.y, run = (w) => ({ x: t.x + Math.sin(t.h) * (t.guess ? 0 : t.v) * w, z: t.z - Math.cos(t.h) * (t.guess ? 0 : t.v) * w });
    if (q.what === 'icbm' || q.what === 'deep') { const p = run(60 * this.r() * 0.7), D = q.what === 'deep'; if (flat(p, s) < 700) { q.until -= 1; return; } this.act({ a: 'icbm', x: p.x, z: p.z, ...(D && { deep: true, burst: clamp(deep + 20, 60, 260) }) }); if (s.bay && !s.bay.gone) { q.armed = true; this.note(q.what); } return; }
    const hy = q.what === 'hyper', W = hy ? HYPER : MISSILE, left = hy ? s.hypers : s.missiles; if (left <= 0 || q.n >= (hy ? 2 : 4) || deep > (hy ? 95 : 74)) { this.raid = null; this.nextShot = g.time + 8; return; }
    const w = 0.7 - s.y / 24 + (hy ? hyperTime(t.d, deep) + deep / HYPER.sink : missileFlightTime(t.d) + Math.min(deep, MISSILE.full) / SINK), p = run(w), a = this.r() * 6.283, e = Math.sqrt(this.r()) * (hy ? 30 : 45); p.x += Math.sin(a) * e; p.z += Math.cos(a) * e; const to = flat(p, s);
    if (to < W.minRange || hitsLand(g.terrain, hy ? planHyper(to, deep) : planFlight(s.x, s.z, p.x, p.z, deep), s.x, s.z, p.x, p.z)) { this.raid = null; this.nextShot = g.time + 6; return; }
    this.act({ a: hy ? 'hyper' : 'missile', x: p.x, z: p.z, depth: deep, lock: t.id }); if ((hy ? s.hypers : s.missiles) < left) { q.n++; this.note(q.what); }
  }
  // Mines, and help from above
  support(t, fish) {
    const g = this.g, s = this.s, k = this.kit;
    if (s.mines > 0 && this.mineAt <= 0) { const tail = t && t.d < 950 && Math.abs(wrapAngle(bearingTo(s.x, s.z, t.x, t.z) - s.hdg)) > 1.9; if (tail || this.r() < 0.006) { const n = s.mines; this.act({ a: 'mine' }); if (s.mines < n) { this.note('mine'); this.mineAt = 18; } } }
    if (this.air > 0 || !(k.plane || k.heli || k.jet)) return; this.air = 4; const at = t && t.fix >= 1 ? t : null, w = this.calls ??= { plane: k.plane, heli: k.heli, jet: k.jet };
    if (!w.plane && !w.heli && !w.jet) return; if (!linked(g, this.id)) { if (g.buoys.some((b) => b.owner === this.id)) return; if (-s.y < 140 && s.v < 13) this.act({ a: 'buoy' }); else if (!fish) this.pace = 2; return; }
    const spot = at ?? { x: 0, z: 0 }, e = () => (this.r() - 0.5) * 160;
    if (w.plane > 0 && s.awacs > 0) { this.act({ a: 'awacs' }); w.plane--; this.note('plane'); return; }
    if (w.heli > 0 && at && s.heliCd <= 0) { const n = g.aircraft.length; this.act({ a: 'heli', x: spot.x + e(), z: spot.z + e() }); if (g.aircraft.length > n) { s.heliCd = 300; w.heli--; this.note('heli'); } return; }
    if (w.jet > 0 && at && s.jetCd <= 0) { const n = g.aircraft.length; this.act({ a: 'jet', x: spot.x + e(), z: spot.z + e(), load: k.jetnuke && -at.y < 70 ? 'nuke' : 'bomb' }); if (g.aircraft.length > n) { w.jet--; this.note('jet'); } }
  }
}
