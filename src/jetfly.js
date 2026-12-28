// At the stick of your own fighter jet: what the keys do, what its weapons are aimed at, and what is drawn over the view. The nose
// follows the mouse. The host decides whether you have it (`me.fy`), so losing the link or joining again needs nothing special here.
import { JET, KNOT, clamp, wrapAngle, bearingTo } from './sim/constants.js';
import { KINDS, isBomb, dropAt, lead, offNose, enginePower } from './sim/jetaim.js';
import { eyeOf } from './sim/orbital.js';
import { PIECES, SYSTEMS } from './sim/jetparts.js';

const THROUGH = ['Digit3', 'Digit6', 'Digit0', 'KeyK', 'KeyR', 'KeyT', 'KeyX', 'KeyM', 'KeyZ', 'KeyO', 'KeyJ']; // these still go to your boat
const BUSY = ['Digit4', 'Digit5', 'Digit7', 'Digit8', 'Digit9', 'Tab', 'KeyH', 'KeyI', 'KeyP'], FONT = '"Barlow Condensed", "Arial Narrow", sans-serif', ICE = '#9fd8ff', RED = '#ff9384', WHITE = '#eef7f8', MINT = '#7fe3c4', AMBER = '#ffc452';
export const LOADS = [ // in the order of KINDS: name, what it carries, the weapon, and one of it
  ['Air to air', '4 radar missiles', 'Radar missiles', 'Radar missile'], ['Ship hunter', '2 anti-ship missiles', 'Anti-ship missiles', 'Anti-ship missile'], ['Heavy bombs', '2 guided bombs', 'Heavy bombs', 'Bomb'],
  ['Small bombs', '8 guided bombs', 'Small bombs', 'Small bomb'], ['Nuclear', '2 nuclear bombs', 'Nuclear bombs', 'Nuclear bomb'],
];
export const JETWHY = {
  link: ['Contact with your jet lost', 'Its pilot flies on alone', 'bad'], time: ['Your jet is out of fuel', 'It is leaving the area', ''], idle: ['Your jet\'s pilot has taken over', 'Nobody was flying it', ''],
};
const NAMES = { ail: 'aileron', flap: 'flap', stab: 'tailplane', rudder: 'rudder' };
const SYS = { gun: 'Gun', jam: 'Jammer', bay: 'Weapon bays', fuel: 'Fuel tank' };
export const partName = (p) => SYS[p] ?? (p.startsWith('eng') ? `${p.endsWith('L') ? 'Left' : 'Right'} engine` : `${p.endsWith('L') ? 'Left' : 'Right'} ${NAMES[p.slice(0, -1)]}`);
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export function createJetFlight({ act, refuse, sound, stage, hud, play, interp, helm, leaveOthers, trigger }) {
  let left = -1e4, pip = 0; const v = stage.view, on = () => !!play.fly?.jet;
  const mine = (s = interp.latest) => (s?.me?.alive && s.me.fy ? s.ac.find((q) => q.i === s.me.fy && q.ak === 2) ?? null : null);
  const own = () => interp.latest?.ac.find((q) => q.o && q.ak === 2 && !q.fa) ?? null;
  function enter(q) { leaveOthers(); const was = play.fly ?? { yaw: v.yaw, pitch: v.pitch, dist: v.dist }; play.fly = { yaw: was.yaw, pitch: was.pitch, dist: was.dist, jet: true }; play.keys.clear(); Object.assign(v, { yaw: q.h, pitch: clamp(q.p - 0.05, -0.5, 0.5), dist: 150 }); if (hud.bigMap) hud.toggleMap(); }
  function leave() { if (!on()) return; const q = interp.latest?.ac.find((o) => o.o && o.ak === 2 && o.fa); if (q) play.fell = q; const { yaw, pitch, dist } = play.fly; Object.assign(v, { yaw, pitch, dist }); play.fly = null; play.keys.clear(); }
  function back() { act('jetFly', { on: false }); left = performance.now(); leave(); sound.click(); }
  const ray = () => { const c = Math.cos(v.pitch); return [Math.sin(v.yaw) * c, Math.sin(v.pitch), -Math.cos(v.yaw) * c]; };
  // Snapshots name things shortly. This is what the sums in jetaim.js want
  const full = (q) => ({ x: q.x, y: q.y, z: q.z, hdg: q.h, pitch: q.p ?? 0, v: q.v ?? 0 }), far = (q, o) => Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z);
  const kindOf = (q) => JET.loads[KINDS[q.ld ?? 0]][0];
  // What a missile would go for: the one nearest to the nose, with what still stops it
  function prey(q, s, w) {
    const M = JET[w], J = full(q), up = w === 'radar' && s.ob && !s.ob.w ? eyeOf(s.ob) : null, list = w === 'ship'
      ? [...s.c.filter((c) => c.l === 2 && c.alive && !c.fr && c.y >= -M.awash).map((c) => ({ k: c.k, x: c.x, y: 4, z: c.z })), ...s.tr.filter((o) => o.k && o.n && !o.lo && o.y > -5).map((o) => ({ k: `f${o.i}`, x: o.x, y: 14, z: o.z }))]
      : s.ac.filter((o) => !o.o && !o.fa && !o.fr).map((o) => ({ ...o, k: `a${o.i}`, jet: o.ak === 2 }));
    const best = list.map((o) => ({ ...o, d: w === 'ship' ? Math.hypot(o.x - q.x, o.z - q.z) : far(q, o), off: w === 'ship' ? Math.abs(wrapAngle(bearingTo(q.x, q.z, o.x, o.z) - q.h)) : offNose(J, o) })).sort((a, b) => a.off - (a.k === play.lock ? 0.4 : 0) - b.off + (b.k === play.lock ? 0.4 : 0))[0];
    if (best) { const reach = Math.min(M.range, best.jet ? JET.stealth : Infinity); best.bad = best.off >= M.cone ? 'Turn towards it' : best.d >= reach ? `In reach at ${(reach / 1000).toFixed(1)} km` : best.d <= M.near ? 'Too close' : null; }
    if (up && (!best || best.bad)) { // the orbital ship, when you point up at it and there is no aircraft to hit instead
      const o = { ...up, k: 'ob', sky: true, d: far(q, up), off: offNose(J, up) }; if (o.off < JET.sky.cone && (!best || o.off < best.off)) { const left = s.ob.bl ? Math.ceil(s.ob.bl.to - s.now) : 0; o.off_ = left > 0 ? left : 0; o.bad = o.d < JET.sky.range ? null : Math.hypot(o.x - q.x, o.z - q.z) > 1500 ? 'Orbital ship · fly closer under it' : 'Orbital ship · climb'; return o; }
    }
    return best ?? null;
  }
  // Where on the sea or land you look, and where a bomb let go now would come down
  function ground() { const o = stage.camera.position, [x, y, z] = ray(); let t = 30; for (; t < 5200; t += 30) { const h = Math.max(0, stage.terrain.heightAt(o.x + x * t, o.z + z * t)); if (o.y + y * t < h) break; } return { x: o.x + x * t, z: o.z + z * t }; }
  function drop(q) { const p = ground(), at = dropAt(full(q), kindOf(q), p.x, p.z); return { ...at, y: Math.max(0, stage.terrain.heightAt(at.x, at.z)) }; }
  function main() {
    const s = interp.latest, q = mine(s); if (!q) return; const w = kindOf(q), name = LOADS[q.ld ?? 0]; if (!(q.mw > 0)) return refuse(`${name[2]} are used up`);
    if (isBomb(w)) { const at = drop(q); act('jetFire', { w: 'main', x: at.x, z: at.z }); return; }
    const o = prey(q, s, w); if (!o) return refuse(w === 'ship' ? 'No ship or surfaced submarine in sight' : 'No enemy aircraft in sight'); if (o.bad) return refuse(o.bad); act('jetFire', { w: 'main', lock: o.k });
  }
  function heat() { const s = interp.latest, q = mine(s); if (!q) return; if (!(q.hm > 0)) return refuse('Heat seekers are used up'); const o = prey(q, s, 'heat'); if (!o) return refuse('No enemy aircraft in sight'); if (o.bad) return refuse(o.bad); act('jetFire', { w: 'heat', lock: o.k }); }
  function flares() { const q = mine(); if (!q) return; if (!(q.fl > 0)) return refuse('Flares are used up'); act('jetFlare'); }
  function jam() { const q = mine(); if (!q || q.jm) return; if (q.jc > 0) return refuse(`Jammer ready in ${q.jc} s`); act('jetJam'); sound.click(); }
  const KEYS = { KeyU: back, KeyB: back, Digit1: () => {}, Digit2: main, KeyQ: heat, KeyF: flares, KeyE: jam };
  return {
    mine, own,
    take() { const me = helm(); if (!me) return; const q = own(); if (!q) return; if (!q.left) return refuse('Your jet is leaving the area'); if (!me.lk) return refuse(me.bw ? 'The radio buoy is still on its way up' : 'No contact. Come up to periscope depth, or press R for a radio buoy'); left = -1e4; act('jetFly', { on: true }); sound.click(); },
    key(code) {
      if (!on() || play.kill || hud.strike) return false; if (code === 'KeyE' && hud.bigMap) { hud.toggleMap(); return true; }
      if (code === 'KeyV') { back(); return false; }
      if (KEYS[code]) { KEYS[code](); return true; }
      if (THROUGH.includes(code)) return false;
      if (BUSY.includes(code)) refuse('U takes you back to your submarine first'); return true;
    },
    drop() {},
    stick() {
      if (!on()) return undefined; const k = play.keys, held = (a, b) => (k.has(a) || k.has(b) ? 1 : 0);
      return { f: held('KeyW', 'ArrowUp') * (held('ShiftLeft', 'ShiftRight') ? 1 : 0.6) - held('KeyS', 'ArrowDown'), s: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'), u: held('Space') - held('KeyC'), h: Math.round(v.yaw * 1000) / 1000, p: Math.round(v.pitch * 1000) / 1000, g: !hud.bigMap && !play.kill && (k.has('Digit1') || trigger()) ? 1 : 0 };
    },
    update(s) {
      const has = !!mine(); if (has && !on() && performance.now() - left > 1000) enter(mine()); else if (!has && on()) leave();
      const q = on() && !play.kill ? mine(s) : null; if (q) stage.fly = q; hud.jetRow(q, s?.me);
      const w = interp.latest?.me?.jw; if (w && s?.me?.alive && performance.now() > pip) { pip = performance.now() + clamp(w[1] * 0.9, 320, 1300); if (q) sound.incoming(); }
      return q;
    },
    draw(g, s, q) {
      if (!q) return; const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2, p = {}, w = kindOf(q), me = s.me, J = full(q);
      const line = (col, path, wide = 1.5) => { for (const [lw, c] of [[wide + 1.9, 'rgba(4,14,20,0.45)'], [wide, col]]) { g.lineWidth = lw; g.strokeStyle = c; g.beginPath(); path(); g.stroke(); } };
      const text = (t, x, y, col, size = 14, weight = 500) => { g.font = `${weight} ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(4,14,20,0.7)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
      // Where you want the nose, and the small ring where it is and the gun points
      line('rgba(255,255,255,0.9)', () => { for (const e of [-1, 1]) { g.moveTo(cx + e * 6, cy); g.lineTo(cx + e * 20, cy); g.moveTo(cx, cy + e * 6); g.lineTo(cx, cy + e * 13); } });
      const c = Math.cos(q.p); stage.project(q.x + Math.sin(q.h) * c * 700, q.y + Math.sin(q.p) * 700, q.z - Math.cos(q.h) * c * 700, p); if (p.on) line(MINT, () => { g.arc(p.x, p.y, 9, 0, 7); g.moveTo(p.x + 1.5, p.y); g.arc(p.x, p.y, 1.5, 0, 7); });
      const side = Math.min(210, W * 0.2), t = Math.max(0, q.left), big = (n, unit, x, e, col = WHITE) => { g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(4,14,20,0.6)'; g.textAlign = e < 0 ? 'right' : 'left'; for (const [str, font, y, tint] of [[n, `600 26px ${FONT}`, cy - 6, col], [unit, `500 14px ${FONT}`, cy + 14, '#b9ccd3']]) { g.font = font; g.strokeText(str, x, y); g.fillStyle = tint; g.fillText(str, x, y); } line('rgba(127,227,196,0.85)', () => { g.moveTo(x - e * 4, cy - 24); g.lineTo(x - e * 10, cy - 24); g.lineTo(x - e * 10, cy + 24); g.lineTo(x - e * 4, cy + 24); }); };
      big(Math.round(q.v / KNOT), `${q.v > JET.mach * 0.85 ? `knots · Mach ${(q.v / JET.mach).toFixed(2)}` : 'knots'}${q.bu > 0.5 ? ' · afterburner' : ''}`, cx - side, -1); big(Math.round(q.y), 'm up', cx + side, 1); const low = q.bu > 0.5, under = (str, y, e, col) => { g.font = `500 14px ${FONT}`; g.textAlign = e < 0 ? 'right' : 'left'; g.lineWidth = 3; g.strokeStyle = 'rgba(4,14,20,0.7)'; g.strokeText(str, cx + e * side, y); g.fillStyle = col; g.fillText(str, cx + e * side, y); };
      under(`${mmss(t)} of fuel`, cy + 38, -1, t < 30 ? RED : low ? AMBER : WHITE); if (low) under(`burning ${JET.thirst} times as fast`, cy + 55, -1, AMBER); let row = 38; const more = (str, col) => { under(str, cy + row, 1, col); row += 17; }; if (q.hp < 100) more(`${q.hp}% intact`, q.hp < 45 ? RED : WHITE); if (q.jm) more('Jamming radar', MINT); if (q.pw) for (const [i, e] of q.pw.entries()) if (e < 100) more(`${i ? 'Right' : 'Left'} engine ${e ? `${e}%` : q.re?.[i] ? `out · restarts in ${q.re[i]} s` : 'dead'}`, e ? AMBER : RED); if (q.pw?.every((e) => !e)) more('No engine power: glide', RED); for (const [i, k] of SYSTEMS.entries()) if ((q.sy ?? 0) & (1 << i)) more(k === 'fuel' ? 'Leaking fuel' : `${SYS[k]} out`, RED); const gone = PIECES.filter((_, i) => (q.lo ?? 0) & (1 << i)); if (gone.length > 2) more(`${gone.length} control surfaces gone`, RED); else for (const k of gone) more(`${partName(k)} gone`, RED); if (q.tu < 97) more(`Turns at ${q.tu}%`, q.tu < 60 ? RED : AMBER); const power = enginePower(q.y); if (power < 0.97) more(power < 0.12 ? 'Engines at their limit' : `Thin air · ${Math.round(power * 20) * 5}% engine power`, power < 0.5 ? RED : AMBER);
      const corners = (o, col, r = 16) => line(col, () => { for (const x of [-1, 1]) for (const y of [-1, 1]) { g.moveTo(o.x + x * r, o.y + y * (r - 7)); g.lineTo(o.x + x * r, o.y + y * r); g.lineTo(o.x + x * (r - 7), o.y + y * r); } });
      // Aircraft: what the missiles would go for, and up close the point to put the ring on for the gun
      const air = prey(q, s, 'heat'), pick = w === 'radar' && q.mw > 0 ? prey(q, s, 'radar') : null; let said = false;
      if (air || pick) {
        const near = !!air && !air.bad && q.hm > 0, o = near ? air : pick ?? (q.hm > 0 ? air : null); if (o) { stage.project(o.x, o.y, o.z, p); if (p.on) { const col = o.bad ? AMBER : ICE; corners(p, col); text(o.bad ?? (near ? 'Q · Heat seeker ready' : o.sky ? `2 · Radar missile at the orbital ship${o.off_ ? ` · its scan is off for ${o.off_} s` : ''}` : '2 · Radar missile ready'), p.x, p.y + 28, col); said = true; } }
        const real = air && s.ac.find((k) => `a${k.i}` === air.k); if (real && air.d < 950 && q.rd > 0) { const m = lead(J, full(real)); stage.project(m.x, m.y, m.z, p); if (p.on) line(offNose(J, m) < 0.02 ? RED : '#ffffff', () => { g.arc(p.x, p.y, 13, 0, 7); g.moveTo(p.x + 2, p.y); g.arc(p.x, p.y, 2, 0, 7); }); }
      }
      if (w === 'ship' && q.mw > 0) { const o = prey(q, s, 'ship'); if (o) { stage.project(o.x, o.y, o.z, p); if (p.on) { const col = o.bad ? AMBER : ICE; corners(p, col, 20); text(o.bad ?? '2 · Anti-ship missile ready', p.x, p.y + 34, col); } } }
      if (isBomb(w) && q.mw > 0 && !said && v.pitch < 0) { // a ring on the sea as wide as the blast, where it would come down
        const at = drop(q), r = w === 'nuke' ? 60 : JET[w].blast, pts = []; for (let i = 0; i <= 32; i++) { const a = (i / 32) * Math.PI * 2, o = {}; stage.project(at.x + Math.cos(a) * r, at.y + 1, at.z + Math.sin(a) * r, o); pts.push(o); }
        const col = at.ok ? AMBER : RED; stage.project(at.x, at.y + 1, at.z, p); if (p.on && pts.every((o) => o.on)) { line(col, () => { pts.forEach((o, i) => (i ? g.lineTo(o.x, o.y) : g.moveTo(o.x, o.y))); g.moveTo(p.x - 5, p.y); g.lineTo(p.x + 5, p.y); g.moveTo(p.x, p.y - 5); g.lineTo(p.x, p.y + 5); });
          let y = Math.max(p.y + 8, ...pts.map((o) => o.y)) + 16; if (Math.abs(y - cy) < 26) y = cy + 26; if (me?.jw && Math.abs(y - cy - 48) < 22) y = cy + 70; // clear of the ring, the cross and the missile warning
          text(at.ok ? `2 · ${LOADS[q.ld][3]} · ${Math.round(at.T)} s to fall` : 'Falls here, not where you look', p.x, Math.min(y, H - 150), col); }
      }
      if (me?.jw) { // missiles after you: where the nearest one is, and what helps against it
        const [b, d, radar, n] = me.jw, a = wrapAngle(b - v.yaw), R = 92, x = cx + Math.sin(a) * R, y = cy - Math.cos(a) * R, flash = Math.floor(performance.now() / 160) % 2 || d > 700; g.save(); g.translate(x, y); g.rotate(a);
        if (flash) line('#ff5a45', () => { g.moveTo(-11, 6); g.lineTo(0, -8); g.lineTo(11, 6); }, 3); g.restore();
        const does = radar ? (q.jm ? 'jamming it' : q.jc > 0 || (q.sy ?? 0) & 2 ? 'turn hard' : 'jammer ready') : q.fl > 0 ? 'flares ready' : 'turn hard'; text(`${n > 1 ? `${n} missiles` : radar ? 'Radar missile' : 'Missile'} ${d} m · ${does}`, cx, cy + 48, '#ff8a78', 17, 600);
      }
    },
  };
}
// One stick for both: whichever aircraft you have
export const eitherFlight = (heli, jet) => ({
  jet, mine: (s) => heli.mine(s) ?? jet.mine(s), toggle: () => heli.toggle(), key: (code) => heli.key(code) || jet.key(code), drop: () => heli.drop(), stick: () => heli.stick() ?? jet.stick(),
  update(s) { const a = heli.update(s), b = jet.update(s); return a ?? b; }, draw(g, s, q) { if (q?.ak === 2) jet.draw(g, s, q); else heli.draw(g, s, q); },
});
