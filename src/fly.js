// At the stick of your own helicopter: what the keys do, where its weapons are aimed, and what is drawn over the view. The host
// decides whether you have it (`me.fy`), so losing the link, running out of time or joining again needs nothing special here.
import { createDoor } from './doorfly.js';
import { HELI, PILOT, KNOT, clamp, wrapAngle, bearingTo } from './sim/constants.js';

const THROUGH = ['Digit3', 'Digit6', 'Digit0', 'KeyK', 'KeyR', 'KeyT', 'KeyX', 'KeyM', 'KeyZ', 'KeyO', 'KeyJ', 'ShiftSpace', 'ShiftC']; // these still go to your boat
const BUSY = ['Digit4', 'Digit5', 'Digit7', 'Digit8', 'Digit9', 'Tab', 'KeyH', 'KeyQ', 'KeyI', 'KeyP'], FONT = '"Barlow Condensed", "Arial Narrow", sans-serif', ICE = '#9fd8ff', RED = '#ff9384', WHITE = '#eef7f8';
export const WHY = {
  link: ['Contact with your helicopter lost', 'Its crew flies on by itself', 'bad'], time: ['Your helicopter has to go home', 'Its time in the air is up', ''],
  idle: ['Your helicopter\'s crew has taken over', 'Nobody was flying it', ''],
};

export function createFlight({ act, refuse, sound, stage, hud, play, interp, helm, leaveOthers, trigger }) {
  let left = -1e4; const v = stage.view, mineOn = () => !!play.fly && !play.fly.jet; // a jet you fly has its own (jetfly.js)
  const mine = (s = interp.latest) => (s?.me?.alive && s.me.fy ? s.ac.find((q) => q.i === s.me.fy && q.ak === 1) ?? null : null);
  const door = createDoor({ sound, stage, hud, play, interp, trigger, mine }); // Q: at one of its door guns
  function enter(q) { leaveOthers(); play.fly = { yaw: v.yaw, pitch: v.pitch, dist: v.dist }; play.keys.clear(); Object.assign(v, { yaw: q.h, pitch: -0.22, dist: 130 }); if (hud.bigMap) hud.toggleMap(); }
  function leave() { if (!mineOn()) return; const q = interp.latest?.ac.find((o) => o.o && o.ak === 1 && o.fa); if (q) play.fell = q; const { yaw, pitch, dist } = play.fly; Object.assign(v, { yaw, pitch, dist }); play.fly = null; play.keys.clear(); }
  function back() { act('fly', { on: false }); left = performance.now(); leave(); sound.click(); }
  // The way the view points
  const ray = () => { const c = Math.cos(v.pitch); return [Math.sin(v.yaw) * c, Math.sin(v.pitch), -Math.cos(v.yaw) * c]; };
  function off(x, y, z) { const o = stage.camera.position, [a, b, c] = ray(), d = Math.hypot(x - o.x, y - o.y, z - o.z) || 1; return Math.acos(clamp(((x - o.x) * a + (y - o.y) * b + (z - o.z) * c) / d, -1, 1)); }
  const far = (q, o) => Math.hypot(o.x - q.x, o.z - q.z);
  // What a Hellfire would go for: the locked target, or whatever on the surface is nearest to the crosshair
  function surface(q, s) {
    const F = HELI.hellfire, list = [...s.c.filter((c) => c.l === 2 && c.alive && !c.fr && c.y >= -F.awash).map((c) => ({ k: c.k, x: c.x, y: 3, z: c.z })), ...s.tr.filter((o) => o.k && o.n && !o.lo && o.y > -5).map((o) => ({ k: `f${o.i}`, x: o.x, y: 10, z: o.z }))];
    const near = list.map((o) => ({ ...o, d: far(q, o), a: off(o.x, o.y, o.z) - (o.k === play.lock ? 0.25 : 0) })).filter((o) => o.a < 0.16 && o.d < F.range * 1.6).sort((a, b) => a.a - b.a)[0] ?? null;
    if (near) near.bad = near.d > F.range ? 'Too far for a Hellfire' : near.d < F.near ? 'Too close for a Hellfire' : Math.abs(wrapAngle(bearingTo(q.x, q.z, near.x, near.z) - q.h)) > PILOT.aim ? 'Turn towards it first' : null;
    return near;
  }
  // Where a torpedo would be sent: at a boat near the crosshair whose place is known, or else at the spot on the sea
  function spot(q, s) {
    const b = s.c.filter((c) => c.l === 2 && c.alive && !c.fr).map((c) => ({ x: c.x, z: c.z, lock: c.k, d: far(q, c), a: off(c.x, 0, c.z) - (c.k === play.lock ? 0.25 : 0) })).filter((c) => c.a < 0.14 && c.d <= PILOT.drop.far).sort((x, y) => x.a - y.a)[0]; if (b) return b;
    const o = stage.camera.position, [x, y, z] = ray(), T = o.y / Math.max(0.02, -y), p = { x: o.x + x * T, z: o.z + z * T }; p.d = far(q, p); p.bad = p.d > PILOT.drop.far ? `Too far. Torpedoes reach ${PILOT.drop.far} m from here` : stage.terrain.heightAt(p.x, p.z) > -8 ? 'That is land' : null; return p;
  }
  function drop() {
    const s = interp.latest, q = mine(s); if (!q) return; if (q.tl <= 0) return refuse('No torpedoes left on the helicopter'); if (s.me.fd || q.cb > 0) return refuse('Raise the sonar first with F'); if (s.me.fc > 0) return;
    if (q.y > PILOT.drop.high) return refuse(`Go below ${PILOT.drop.high} m to drop a torpedo`); if (stage.terrain.heightAt(q.x, q.z) > -HELI.shallow) return refuse('The water here is too shallow for a torpedo'); const p = spot(q, s); if (p.bad) return refuse(p.bad);
    act('flyDrop', { x: p.x, z: p.z, lock: p.lock });
  }
  function dart() {
    const s = interp.latest, q = mine(s); if (!q) return; if (q.hl <= 0) return refuse('No Hellfires left'); if (s.me.dc > 0) return refuse(`Hellfire ready in ${s.me.dc} s`);
    const o = surface(q, s); if (!o) return refuse('Point at something on the surface that you have identified'); if (o.bad) return refuse(o.bad); act('flyDart', { lock: o.k });
  }
  function dip() {
    const s = interp.latest, q = mine(s); if (!q) return;
    if (!s.me.fd) { if (Math.abs(q.v) > PILOT.dip.speed) return refuse('Hover first to lower the sonar'); if (q.y > PILOT.dip.high) return refuse(s.tr.some((o) => !o.lo && far(q, o) < 110) ? 'Fly clear of the ship first' : `Go below ${PILOT.dip.high} m to lower the sonar`); if (stage.terrain.heightAt(q.x, q.z) > -HELI.shallow) return refuse('The water here is too shallow for the sonar'); }
    act('flyDip'); sound.click();
  }
  const KEYS = { KeyQ: () => door.toggle(), KeyB: back, KeyE: back, Digit1: drop, Digit2: dart, KeyF: dip };
  return {
    mine,
    // B: take it or leave it
    toggle() {
      if (play.fly) return back(); const me = helm(); if (!me) return; const q = interp.latest.ac.find((o) => o.o && o.ak === 1);
      if (q && (q.fa || !q.left)) return refuse(q.fa ? 'Your helicopter is lost' : 'Your helicopter is on its way home');
      if (!q) return refuse(me.hcd > 0 ? `The next helicopter is ready in ${Math.floor(me.hcd / 60)}:${String(me.hcd % 60).padStart(2, '0')}` : 'Call your helicopter with J first');
      if (!me.lk) return refuse(me.bw ? 'The radio buoy is still on its way up' : 'No contact. Come up to periscope depth, or press R for a radio buoy');
      left = -1e4; act('fly', { on: true }); sound.click();
    },
    // True when the key was for the helicopter
    key(code) {
      if (!mineOn() || play.kill || hud.strike) return false; if (code === 'KeyE' && hud.bigMap) { hud.toggleMap(); return true; }
      if (code === 'KeyV') { back(); return false; } // on to what it has just dropped
      if (KEYS[code]) { KEYS[code](); return true; }
      if (THROUGH.includes(code)) return false;
      if (BUSY.includes(code)) refuse(`B takes you back to your submarine first`); return true;
    },
    drop() { if (!door.at()) drop(); }, // a click. At a gun the button is its trigger
    stick() {
      if (!mineOn()) return undefined; const k = play.keys, on = (a, b) => (k.has(a) || k.has(b) ? 1 : 0); if (door.at()) { const o = door.stick(k, on); if (o) return o; }
      return { f: on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), s: on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), u: on('Space') - on('KeyC'), h: Math.round(v.yaw * 100) / 100 };
    },
    // Each frame: goes in and out as the host says, and gives back the helicopter to look from
    update(s) {
      const has = !!mine(); if (has && !mineOn() && performance.now() - left > 1000) enter(mine()); else if (!has && mineOn()) leave();
      const q = mineOn() && !play.kill ? mine(s) : null; stage.fly = q; door.look(q, s); hud.flyer(q, s?.me, door.at() && q); return q;
    },
    draw(g, s, q) {
      if (!q) return; const W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2, p = {}, o = q.hl > 0 ? surface(q, s) : null, at = q.tl > 0 ? spot(q, s) : null;
      const line = (path) => { for (const [w, c] of [[3.4, 'rgba(4,14,20,0.45)'], [1.5, null]]) { g.lineWidth = w; if (c) g.strokeStyle = c; path(!c); g.stroke(); } };
      const text = (t, x, y, col) => { g.font = `500 14px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(4,14,20,0.7)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
      if (!door.at()) line((top) => { if (top) g.strokeStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); for (const e of [-1, 1]) { g.moveTo(cx + e * 6, cy); g.lineTo(cx + e * 22, cy); g.moveTo(cx, cy + e * 6); g.lineTo(cx, cy + e * 14); } });
      // Speed on the left, height on the right, and the time it has left above
      const t = Math.max(0, q.left), late = t < 20, big = (v, unit, x, side) => { g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = 'rgba(4,14,20,0.6)'; g.textAlign = side < 0 ? 'right' : 'left'; for (const [str, font, y, col] of [[v, `600 26px ${FONT}`, cy - 6, WHITE], [unit, `500 14px ${FONT}`, cy + 14, '#b9ccd3']]) { g.font = font; g.strokeText(str, x, y); g.fillStyle = col; g.fillText(str, x, y); } line((top) => { if (top) g.strokeStyle = 'rgba(127,227,196,0.85)'; g.beginPath(); g.moveTo(x - side * 4, cy - 24); g.lineTo(x - side * 10, cy - 24); g.lineTo(x - side * 10, cy + 24); g.lineTo(x - side * 4, cy + 24); }); };
      big(Math.round(Math.abs(q.v) / KNOT), 'knots', cx - 130, -1); big(Math.round(q.y), 'm up', cx + 130, 1); text(`${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} of fuel`, cx - (door.at() ? 156 : 0), cy + (door.at() ? 38 : -34), late ? RED : '#b9ccd3');
      if (door.at()) { door.draw(g, s, q, cx, cy, line, text); return; }
      if (o) { stage.project(o.x, o.y, o.z, p); if (p.on) { const c = o.bad ? RED : ICE; line((top) => { if (top) g.strokeStyle = c; g.beginPath(); for (const x of [-1, 1]) for (const y of [-1, 1]) { g.moveTo(p.x + x * 20, p.y + y * 12); g.lineTo(p.x + x * 20, p.y + y * 18); g.lineTo(p.x + x * 14, p.y + y * 18); } }); text(o.bad ?? 'Hellfire ready', p.x, p.y + 32, c); } }
      else if (at && !at.bad && !q.cb) text(at.lock ? 'Torpedo at the submarine' : `Torpedo ${Math.round(at.d / 10) * 10} m`, cx, cy + 34, WHITE);
    },
  };
}
