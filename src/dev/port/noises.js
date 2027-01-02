// What the port sounds like: gate, pumps, water let in, cranes at work, welding, the keel coming down on its blocks. All but the welding arc are recordings that the game has already; each comes from where it happens
import { P, STATE } from './numbers.js';
import { toWorld } from './site.js';

const D = P.dock, OVER = D.half + 4;
/** An arc that is welding: a buzz at twice the mains, torn by crackles. Made when the first one is struck */
function arc(ctx) {
  const rate = 24000, n = rate * 2, b = ctx.createBuffer(1, n, rate), o = b.getChannelData(0); let low = 0, snap = 0;
  for (let i = 0; i < n; i++) { const t = i / rate, raw = Math.random() * 2 - 1; low += (raw - low) * 0.35; if (Math.random() < 0.004) snap = 0.5 + Math.random() * 0.5; snap *= 0.985; o[i] = (raw - low) * (0.16 * Math.abs(Math.sin(t * Math.PI * 100)) ** 3 + 0.55 * snap) + 0.05 * Math.sin(t * Math.PI * 200); }
  return b;
}
/** sound: of the game. at(): where the port lies, or null */
export function createPortNoises(sound, at) {
  let was = null, hook = 0, drop = null;
  const near = (u, v, y, range) => { const w = toWorld(at(), u, v); return sound.at(w.x, y, w.z, range); };
  return {
    /** po, pd: as in the snapshot. arcs: [how many burn, u, v, y of the nearest]. moves: how fast a crane works, 0 to 1. inside: whoever listens is in the boat, and hears it through the hull */
    step(dt, po, pd, { arcs = null, moves = 0, inside = false } = {}) {
      if (!sound.ctx || sound.ctx.state !== 'running') return; const here = at() && po, st = here ? STATE[po.s] : null, hull = inside ? 0.35 : 1, top = inside ? 650 : 9000;
      const run = (key, name, on, [u, v, y, range], gain, rate, pitch) => { if (!on && !sound.beds[key]) return; const p = on ? near(u, v, y, range) : null; sound.other(key, name, p && p.near > 0 ? { gain: gain * p.near ** 1.8 * hull * on, pan: p.pan, rate, pitch: Math.min(top, pitch * (0.2 + 0.8 * p.near)) } : null); };
      run('portPumps', 'machinery', st === 'draining' ? 1 : 0, [-D.half, 0, 2, 420], 0.9, 1.35, 3200); run('portWater', 'flooding', st === 'filling' || st === 'draining' ? (st === 'filling' ? 1 : 0.35) : 0, [D.half - 6, 0, D.floor + 3, 380], 0.8, 0.8, 5200);
      run('portCrane', 'thruster', here ? moves : 0, [0, D.wide + 6, 14, 320], 0.55, 0.62, 2600);
      if (arcs?.[0] && !sound.made.has('arc')) sound.made.set('arc', arc(sound.ctx)); run('portArc', 'arc', arcs?.[0] ? Math.min(1.3, 0.8 + 0.2 * arcs[0]) : 0, arcs?.[0] ? [...arcs.slice(1), 150] : [0, 0, 0, 1], 0.5, 1, 9000);
      if (st !== was) { const before = was; was = st; if (before && st) { const g = near(OVER, 0, 0, 500), b = near(0, 0, -6, 400), say = (name, p, gain, more) => { if (p.near > 0) sound.play(name, { gain: gain * p.near ** 1.5 * hull, pan: p.pan, dull: inside ? 600 : 0, wet: 0.2, ...more }); };
        if (st === 'closing' || st === 'opening') { say('bay', g, 0.8, { rate: 0.72 }); say('scrap', g, 0.5, { rate: 0.6, delay: P[st === 'closing' ? 'gate' : 'opens'] - 0.6 }); } if (st === 'inspect') { say('crunch', b, 0.35, { rate: 0.7 }); say('creak1', b, 0.5, { delay: 0.9, rate: 0.8 }); } if (st === 'afloat') say('creak2', b, 0.3, { rate: 0.9 }); } }
      const c = pd?.c?.[0]; hook -= dt; if (c && drop !== null && c[1] < drop - 0.3 && hook < 0) { hook = 1; const p = near(0, 0, 2, 260); if (p.near > 0) sound.play('reload', { gain: 0.5 * p.near ** 1.5 * (inside ? 0.8 : 1), pan: p.pan, rate: 0.75, dull: inside ? 900 : 0 }); } drop = c ? c[1] : null; // a missile has come to rest in its tube
    },
  };
}
