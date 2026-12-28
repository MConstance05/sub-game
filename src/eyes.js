// Through a player's eyes, for spectators: the ordinary view of a captain, drawn from exactly what the host sends that player, with nothing to steer. A player's
// own computer tells where they look (`tellLook`), which weapon they ride along with and so on, only while somebody looks through their eyes. The computer's
// submarines look nowhere, so there the view stays behind the boat and the mouse turns it.
import { clamp, wrapAngle } from './sim/constants.js';

const r3 = (v) => Math.round(v * 1000) / 1000, turned = (l) => [r3(l.yaw), r3(l.pitch), r3(l.dist)];
// Where a player looks, as it is sent
export function lookOf(v, play, { zoom, map, auto, autoSam }) {
  return { y: r3(v.yaw), p: r3(v.pitch), d: Math.round(v.dist), s: Math.sign(v.side), u: (auto ? 1 : 0) + (autoSam ? 2 : 0), ...(zoom && { z: 1 }), ...(v.aim && { a: 1 }), ...(play.scan && { r: 1 }), ...(map && { m: 1 }), ...(play.fly?.door && { g: 1 }), ...(play.lock && { l: play.lock }),
    ...(play.chase && { w: [play.chase.id, play.chase.mine ? 1 : 0, ...(play.chase.look ? turned(play.chase.look) : [0, 0, 1])] }), ...(play.kill && { k: turned(play.kill.look) }) };
}
export function createTeller(send) {
  let last = '', at = 0;
  return (look, now) => { const s = JSON.stringify(look), t = now - at; if (t < 45 || (s === last && t < 1000)) return; last = s; at = now; send({ t: 'look', ...look }); };
}

export function createEyes({ stage, hud, play, rideDrone, rideWith, own }) {
  let id = null, look = null, last = null, cut = true, was = null, mode = ''; const v = stage.view;
  const box = document.createElement('div'); box.className = 'eyesbar'; box.hidden = true; hud.root.append(box);
  // Towards where they look, evenly between two messages. Anything that is far off is a new view, not a movement
  const ease = (o, to, k) => { const d = wrapAngle(to[0] - o.yaw), e = to[1] - o.pitch, all = cut || Math.abs(d) > 1.2 || Math.abs(e) > 1 ? 1 : k; o.yaw = wrapAngle(o.yaw + d * all); o.pitch += e * all; o.dist += (to[2] - o.dist) * all; };
  return {
    get id() { return id; }, get look() { return look; }, get zoom() { return !!look?.z; }, get auto() { return look ? !!(look.u & 1) : true; }, get autoSam() { return look ? !!(look.u & 2) : true; },
    open(to) { id = to; look = to && last?.id === to ? last : null; cut = true; was = null; mode = ''; box.hidden = !id; hud.looksOn = !!id; box.dataset.html = ''; },
    told(m) { last = m; if (m.id === id) look = m; }, // the first one may come before the snapshot that opens these eyes
    // Before each picture. s: what they are sent, dt: seconds
    follow(s, dt, pilot) {
      const me = s?.me; if (!me) return; const k = 1 - Math.exp(-dt * 16);
      if (!look) { if (was !== null && me.alive) v.yaw = wrapAngle(v.yaw + clamp(wrapAngle(me.h - was), -0.2, 0.2)); was = me.h; return; } // it turns along with the boat
      if (!me.alive) return;
      if (!!look.r !== !!play.scan && (!look.r || s.sd.some((d) => d.o))) rideDrone(!!look.r);
      const now = `${play.scan ? 1 : 0}${pilot?.i ?? ''}`; if (now !== mode) { mode = now; cut = true; }
      if (play.fly && !play.fly.jet) play.fly.door = look.g ? (play.fly.door ?? { h: 0 }) : null; // at the helicopter's door gun
      ease(v, [look.y, look.p, look.d], k); v.side = look.s; cut = false;
      if (play.kill && !look.k) { play.skipped = play.kill.id; play.kill = null; } else if (play.kill && play.skipped === play.kill.id) play.skipped = 0;
      if (play.kill?.look && look.k) Object.assign(play.kill.look, { yaw: look.k[0], pitch: look.k[1], dist: look.k[2] });
      if (!look.w) { if (play.chase && !play.chase.last.fa) play.chase = null; } else {
        const [i, mine, ...at] = look.w; if (play.chase?.id !== i || !!play.chase.mine !== !!mine) { const q = own().find((o) => o.i === i && !!o.l === !!mine); if (q) { rideWith(q); if (play.chase.look) Object.assign(play.chase.look, { yaw: at[0], pitch: at[1], dist: at[2] }); } } else if (play.chase.look) ease(play.chase.look, at, k);
      }
      play.lock = look.l && play.contacts.has(look.l) ? look.l : null;
    },
    // Whose view it is, and how to get out of it
    words(name, color, alive, bot) {
      const html = `<b style="color:${color}">${name}</b><span>${!alive ? 'Sunk' : look?.m ? 'Looking at the map' : bot ? 'You see what it sees. The mouse looks round' : 'You see what they see'}</span><i><span><kbd>Tab</kbd>Free camera</span><span><kbd>←</kbd><kbd>→</kbd>Next player</span><span><kbd>H</kbd>Hide all</span></i>`;
      if (box.dataset.html !== html) { box.dataset.html = html; box.innerHTML = html; }
    },
  };
}
