// The two locks for a nuclear launch as they are seen: covers that open, keys that are taken from their clip, put in and turned, and the small display beside each. Nothing is decided here
// (launchkeys.js does that, on the captain's page); everybody aboard sees the same, from `state.keys`. The pieces and their places come with the room (launch_key in tools/boat/model/control.py)
import * as THREE from 'three';
import { KEYS, TURN } from './launchkeys.js';
import { INK } from './displays.js';

const W = 408, H = 256, clamp = (v) => Math.min(1, Math.max(0, v)), ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); }, part = (v, a, b) => ease((v - a) / (b - a)), V = (a) => new THREE.Vector3(...a), FONT = '"Barlow Condensed", system-ui, sans-serif';
// The way of a key, 0 in its clip to 1 turned: lifted and stood up, held over the lock, put in, turned
export const wayOfKey = (v) => ({ lift: part(v, 0, 0.3), over: part(v, 0.18, 0.46), in: part(v, 0.46, 0.66), turn: part(v, 0.7, 1) });
const WATCHED = { a: [-0.4, -0.4, 0.5, 0], b: [0.5, 0, 0.7, -0.35] }, IN = 0.66, HALF = Math.PI / 2, ANGLE = 0.95, BOW = 0.0145, OWN = { a: [0.42, -0.05, 0.93, 8, 0], b: [0.55, 0.1, 1.3, 15, 0] }; // OWN: the player's own body before each key: metres from the lock towards oneself, to the right, and down to the feet, how far it bows and turns. BOW: how far the middle of what one holds is from the middle of the key

export function createKeybox(room, watch) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H * 2 }), g = canvas.getContext('2d', { alpha: false }), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.flipY = false; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.anisotropy = 8;
  const ids = ['a', 'b'], box = {}; room.show((id) => (id === 'keys.a' ? [0, 0, 1, 0.5] : id === 'keys.b' ? [0, 0.5, 1, 0.5] : null), texture);
  for (const k of ids) { const o = room.movers.get(`key.${k}`); if (!o) return null; box[k] = { rest: V(o.pivot), lock: V(o.lock), right: V(o.right), up: V(o.up), near: V(o.near), bow: new THREE.Vector3(), v: 0, open: 0, said: '', hand: null, held: 0 }; const b = box[k]; b.mid = b.lock.clone().addScaledVector(b.right, -0.044).addScaledVector(b.near, 0.014); }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), P = new THREE.Vector3(), N = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1); let t = 0, last = 0, had = null, sounds = [], called = false;

  function pose(k) {
    const b = box[k]; room.move(`keycover.${k}`, -1.9 * ease(b.open)); b.bow.copy(b.near).multiplyScalar(BOW); if (b.v <= 0) { b.bow.add(b.rest); room.pose(`key.${k}`, null); return; } const w = wayOfKey(b.v);
    P.copy(b.rest).addScaledVector(b.up, 0.045 * w.lift * (1 - w.over)); const over = M_(b.lock, b.up, 0.058 - 0.036 * w.in); P.lerp(over, w.over); Q.setFromAxisAngle(b.right, -HALF * w.lift); T.setFromAxisAngle(b.up, -ANGLE * w.turn); Q.premultiply(T); b.bow.applyQuaternion(Q).add(P);
    room.pose(`key.${k}`, M.compose(P, Q, ONE).multiply(N.makeTranslation(-b.rest.x, -b.rest.y, -b.rest.z)));
  }
  const M_ = (p, d, by) => p.clone().addScaledVector(d, by);
  function draw(k, q, name) {
    const y = k === 'b' ? H : 0, mine = q?.[k], o = q?.[k === 'a' ? 'b' : 'a'], n = q ? Math.max(0, Math.ceil(q.left)) : 0, held = q?.wait ? Math.ceil(q.wait) : 0;
    const [word, c] = !q ? ['LOCKED', INK.dim] : q.go ? ['RELEASED', INK.green] : mine.s === 2 ? [held ? `HELD  ${held}` : 'TURNED', INK.amber] : mine.s === 1 ? ['TURNING', INK.amber] : ['TURN KEY', INK.amber], said = [word, n, o?.s, mine?.s, q?.n, name].join('|'); if (said === box[k].said) return; box[k].said = said;
    const text = (s, x, yy, size, col = INK.text, a = 'left', w = 600) => { g.font = `${w} ${size}px ${FONT}`; g.fillStyle = col; g.textAlign = a; g.fillText(s, x, y + yy); }; g.fillStyle = INK.back; g.fillRect(0, y, W, H); g.textBaseline = 'alphabetic';
    text(q ? `${q.n} MISSILE${q.n === 1 ? '' : 'S'}` : 'STRATEGIC', 16, 42, 34, q ? INK.text : INK.dim); text(q ? `${n} s` : 'SAFE', W - 16, 42, 34, q ? INK.cyan : INK.green, 'right');
    g.fillStyle = c; g.globalAlpha = q ? (q.go ? 0.9 : 0.2) : 0.08; g.fillRect(12, y + 58, W - 24, 92); g.globalAlpha = 1; g.strokeStyle = c; g.lineWidth = 3; g.strokeRect(13.5, y + 59.5, W - 27, 89); text(word, W / 2, 124, 66, q?.go ? INK.back : c, 'center', 700);
    for (const [i, [d, v]] of [['COMMAND', q?.a], ['WEAPONS', q?.b]].entries()) { const x = 20 + i * (W / 2 - 4), on = v?.s === 2; g.fillStyle = on ? INK.green : v?.s === 1 ? INK.amber : '#122a31'; g.strokeStyle = on ? INK.green : INK.dim; g.lineWidth = 3; g.beginPath(); g.arc(x + 16, y + 200, 15, 0, Math.PI * 2); g.fill(); g.stroke(); text(d, x + 42, 211, 31, on ? INK.text : INK.dim); }
    texture.needsUpdate = true;
  }
  const beside = (b) => [b.lock.x + b.near.x * 0.44 - b.right.x * 0.24, b.lock.z + b.near.z * 0.44 - b.right.z * 0.24]; // where somebody stands at the command key
  // Where the bow of the key is now, and which way across it thumb and forefinger press: the officer's hand goes with the key. It starts turned back a little, so that no wrist has to do the whole turn. Before the key is lifted the hand waits a little in front of it, clear of the open cover
  const hold = (b, id = b.hand, pose = b === box.b ? [46, 0.6] : [28, 0.35]) => { const w = wayOfKey(b.v), a = ANGLE * 0.9 * w.turn - 0.25, waits = 1 - part(b.v, 0, 0.22); watch.turnKey(id, { at: b.bow.clone().addScaledVector(b.up, 0.045 * waits).addScaledVector(b.near, 0.075 * waits).addScaledVector(b.right, -0.02 * waits).toArray(), up: b.up.toArray(), flat: b.right.clone().multiplyScalar(Math.cos(a)).addScaledVector(b.near, Math.sin(a)).toArray(), lean: pose[0], twist: pose[1], stand: b === box.a ? beside(b) : null }); };
  // The player's own arm, while the eye is at the key of their station: the hand is on the key until it is round, and then lets go
  function arm(k, q) {
    const b = box[k]; if (!b || !q) { watch.mine?.(null); return; } const [near, side, y, lean, twist] = OWN[k], f = new THREE.Vector3(b.near.x, 0, b.near.z).normalize();
    watch.mine?.({ at: [b.lock.x + f.x * near + b.right.x * side, b.lock.y - y, b.lock.z + f.z * near + b.right.z * side], yaw: Math.atan2(-f.x, f.z) }); b.held = q[k].s === 2 && b.v >= 1 - 1e-3 ? b.held + last : 0; if (!q.go && b.held < 0.3) hold(b, 'me', [lean, twist]); else watch.turnKey?.('me', null);
  }
  // The officer's hand: the crew's own movement where there is one, and until then somebody who can reach it from their seat puts a hand there
  function give(b) {
    if (watch.turnKey) { hold(b); return; } const p = watch.list.find((q) => q.id === b.hand); if (!p || p.gone || watch.away.has(p.id)) return;
    const x = b.lock.x - p.x, z = b.lock.z - p.z, c = Math.cos(p.h), s = Math.sin(p.h); if (Math.hypot(x, z) > 0.95) return; p.lay.take({ r: { x: x * c + z * s - 0.02, y: b.lock.y - p.y + 0.075, z: -x * s + z * c + 0.07, tip: -8, turn: 0, roll: 0, curl: 0.5 }, l: { x: -0.15, y: 0.70, z: -0.20, tip: 14, turn: 6, roll: 0, curl: 0.16 }, lean: 15, look: [0.3, 0.45] }); p.left = 2.4;
  }
  const me = {
    lock: (k) => box[k].lock, up: (k) => box[k].up,
    texture, box, get sounds() { const l = sounds; sounds = []; return l; }, // what was heard since the last time: [what, where]
    /** How the picture of somebody at this lock is: { at, look } */
    eye: (k) => { const b = box[k]; return { at: b.mid.clone().addScaledVector(b.up, 0.34).addScaledVector(b.near, 0.17), look: b.mid }; },
    /** The same for the officer at the other key, seen from where the player stands or sits */
    over: (k) => { const b = box[k], s = WATCHED[k]; return { at: b.lock.clone().addScaledVector(b.near, s[0]).add(P.set(s[1], s[2], s[3])), look: b.lock.clone().add(P.set(0, 0.06, 0)) }; }, far: (k, at) => Math.hypot(box[k].lock.x - at[0], box[k].lock.z - at[2]),
    /** own: the key at the station of whoever plays here, null on foot or elsewhere. looks: their eye is at it now. mates: { a, b } who stands there for another player */
    step(dt, q, own = null, looks = false, mates = {}) { last = dt;
      { const call = !!q && !q.go && q.help?.includes('a') && (own === 'b' || q.b.s > 0) && q.a.s < 2; if (call !== called) { called = call; const b = box.a; watch.callTo?.(KEYS.a.officer, call ? { x: beside(b)[0], z: beside(b)[1], h: Math.atan2(-b.near.x, b.near.z) } : null); } } // nobody of the crew stands at the command key: one of them goes there, with the lock before the right shoulder
      t += dt; const on = !!q; if (on !== !!had) sounds.push([on ? 'open' : 'shut', null]);
      for (const k of ids) {
        const b = box[k], s = q?.[k].s ?? 0, was = had?.[k].s ?? 0, v0 = b.v, want = s ? 1 : on && (b.v > 0.5 || was === 2) ? IN : 0, go = dt / TURN; b.v = want > b.v ? Math.min(want, b.v + go) : Math.max(want, b.v - go * 1.4); b.open = clamp(b.open + (on || b.v > 0 ? dt : -dt) / 0.45);
        if (v0 < 0.6 && b.v >= 0.6) sounds.push(['in', k]); if (v0 < 0.9 && b.v >= 0.9) sounds.push(['turn', k]); if (v0 > 0.9 && b.v <= 0.9) sounds.push(['back', k]);
        const reach = (s === 1 && (q[k].by === 'crew' || q[k].far || (mates[k] && own !== k))) || (s === 0 && q?.[k === 'a' ? 'b' : 'a'].s === 2) ? 1 : 0; // the officer's hand is on its way as soon as the other key is round
        if (reach && !b.hand) { b.hand = (q[k].by !== 'crew' && !q[k].far && mates[k]) || KEYS[k].officer; give(b); } else if (!reach && b.hand && (b.v >= 1 - 1e-3 || !s)) { watch.turnKey?.(b.hand, null); b.hand = null; }
        pose(k); if (b.hand && watch.turnKey) hold(b); draw(k, q);
      }
      arm(own, looks ? q : null); if (q?.go && !had?.go && had) sounds.push(['go', null]); had = q ? { a: { ...q.a }, b: { ...q.b }, go: q.go } : null;
    },
    dispose() { texture.dispose(); },
  };
  me.step(0, null); return me;
}
