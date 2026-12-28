// Behind a door gun of the helicopter you fly (Q). The helicopter keeps its heading, so that the mouse is free for the gun: W and S fly on along the
// nose, A and D turn, and the gun on the side you look out of is yours. The host fires it (sim/doorgun.js)
import { HELI, PILOT, clamp, wrapAngle, bearingTo } from './sim/constants.js';
import { aimDoor } from './sim/doorgun.js';

const M = HELI.manned, FONT = '"Barlow Condensed", "Arial Narrow", sans-serif', MINT = '#7fe3c4', AMBER = '#ffc452', RED = '#ff8a78', WHITE = '#eef7f8', TURN = 0.22;
export function createDoor({ sound, stage, hud, play, interp, trigger, mine }) {
  const v = stage.view, at = () => play.fly?.door ?? null; let hot = false, since = 0, struck = -9;
  // The side that has something to shoot at, or else the one you were looking towards
  function side(q, s) {
    const list = [...s.ac.filter((o) => !o.o && !o.fa && !o.fr), ...s.c.filter((c) => c.l === 2 && c.alive && !c.fr && c.y > -5), ...s.tr.filter((o) => o.k && !o.lo && o.y > -5)].map((o) => [Math.hypot(o.x - q.x, o.z - q.z), wrapAngle(bearingTo(q.x, q.z, o.x, o.z) - q.h)]).filter(([d]) => d < M.range * 1.3).sort((a, b) => a[0] - b[0])[0];
    const off = list?.[1] ?? wrapAngle(v.yaw - q.h), e = off < -0.02 ? -1 : 1; return list ? clamp(Math.abs(off), M.arc[0] + 0.1, M.arc[1] - 0.1) * e : (Math.PI / 2) * e;
  }
  const can = (q) => aimDoor(q, v.yaw, v.pitch), heat = (s, i) => s?.me?.gh?.[i] ?? 0;
  const pulls = (s, q, w) => w.ok && !hud.bigMap && !play.kill && trigger() && heat(s, w.side) >= 0;
  return {
    at,
    toggle() { const s = interp.latest, q = mine(s); if (!q) return; if (at()) { v.yaw = q.h; v.pitch = -0.22; play.fly.door = null; } else { v.yaw = wrapAngle(q.h + side(q, s)); v.pitch = clamp(-q.y / 300, -0.35, -0.08); play.fly.door = { h: q.h }; since = performance.now(); } sound.click(); },
    // The steering keys while you are at a gun. The heading is a little ahead of the nose as long as you turn, and stays where it is after that
    stick(keys, on) {
      const q = mine(), d = at(); if (!q) return undefined; const a = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'); if (a) d.h = wrapAngle(q.h + a * TURN); else if (d.turned) d.h = wrapAngle(q.h + d.turned * TURN * 0.4); d.turned = a; const w = can(q);
      return { f: on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), s: 0, u: on('Space') - on('KeyC'), h: Math.round(d.h * 100) / 100, d: [Math.round(v.yaw * 1000) / 1000, Math.round(v.pitch * 1000) / 1000, pulls(interp.latest, q, w) ? 1 : 0] };
    },
    // Each frame, for the picture: the gun follows the mouse at once
    look(q, s) { stage.door = q && at() ? { yaw: v.yaw, pitch: v.pitch, fire: pulls(s, q, can(q)) } : null; if (stage.door) { const h = heat(s, can(q).side) < 0; if (h && !hot) sound.denied(); hot = h; } },
    draw(g, s, q, cx, cy, line, text) {
      const w = can(q), h = heat(s, w.side), k = Math.abs(h), R = 25, now = performance.now(), p = {};
      if (q.gn?.[4] && q.gn[3]) struck = now;
      const col = !w.ok ? AMBER : h < 0 ? RED : 'rgba(255,255,255,0.92)';
      line((top) => { if (top) g.strokeStyle = col; g.beginPath(); g.arc(cx, cy, R, 0, 7); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(cx + x * R, cy + y * R); g.lineTo(cx + x * (R - 9), cy + y * (R - 9)); } g.moveTo(cx + 1.4, cy); g.arc(cx, cy, 1.4, 0, 7); });
      if (k > 0.02) { const a = Math.PI * 0.75; line((top) => { if (top) g.strokeStyle = h < 0 || k > 0.8 ? RED : k > 0.5 ? AMBER : MINT; g.beginPath(); g.arc(cx, cy, R + 7, a, a + Math.PI * 1.5 * k); }); } // how hot it is
      if (now - struck < 130) line((top) => { if (top) g.strokeStyle = WHITE; g.beginPath(); for (const x of [-1, 1]) for (const y of [-1, 1]) { g.moveTo(cx + x * 7, cy + y * 7); g.lineTo(cx + x * 12, cy + y * 12); } }); // rounds on metal
      // The point to aim at to hit an aircraft that moves
      for (const o of s.ac) { const d = Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z); if (o.o || o.fa || o.fr || d > M.range * 1.15) continue; const t = d / M.speed + 0.15, c = Math.cos(o.p ?? 0) * o.v * t; stage.project(o.x + Math.sin(o.h) * c, o.y + Math.sin(o.p ?? 0) * o.v * t, o.z - Math.cos(o.h) * c, p); if (p.on) line((top) => { if (top) g.strokeStyle = d > M.range ? 'rgba(185,204,211,0.8)' : AMBER; g.beginPath(); g.arc(p.x, p.y, 8, 0, 7); }); }
      // The helicopter from above, turned as you see it, with what the two guns can reach
      const x = cx + 236, y = cy, a = wrapAngle(q.h - v.yaw), [from, to] = M.arc; g.save(); g.translate(x, y); g.rotate(a);
      for (const e of [-1, 1]) { const mine = (e > 0 ? 1 : 0) === w.side; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 30, -Math.PI / 2 + e * from, -Math.PI / 2 + e * to, e < 0); g.closePath(); g.fillStyle = mine ? 'rgba(127,227,196,0.26)' : 'rgba(159,216,255,0.1)'; g.fill(); }
      line((top) => { if (top) g.strokeStyle = 'rgba(238,247,248,0.9)'; g.beginPath(); g.ellipse(0, -5, 4.5, 10, 0, 0, 7); g.moveTo(0, 5); g.lineTo(0, 20); g.moveTo(-4, 19); g.lineTo(4, 19); }); g.restore();
      line((top) => { if (top) g.strokeStyle = w.ok ? MINT : AMBER; g.beginPath(); g.moveTo(x, y - 33); g.lineTo(x, y - 41); });
      const say = h < 0 ? ['Too hot', RED] : !w.ok ? [Math.abs(Math.sin(wrapAngle(v.yaw - q.h))) < 0.65 ? 'A or D turns the helicopter' : 'The gun does not reach there', AMBER] : now - since < 9000 ? ['Hold the left button to fire · A and D turn · Q goes back', WHITE] : null; if (say) text(say[0], cx, cy + 54, say[1]);
    },
  };
}
