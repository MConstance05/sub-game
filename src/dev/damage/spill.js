// Water that passes from one place to the next inside the boat: over the sill of an open door from the higher side to the lower, and down the ladders while it pours in on a deck above. Works out only where, how
// thick and how fast, from what the message tells (read.js); the rules move the water itself (rules.js, `flow`). Drawn by createFalls, which flood.js owns
import * as THREE from 'three';
import next from '../boats/next.js';
import { openings } from '../boats/openings.js';
import { TRUNKS } from '../aboard/hatches.js';
import { NOISE } from './soaked.js';
import { holesOf, isOpen, levelOf } from './read.js';
import { roomOfZone, vessel } from './rooms.js';

const G = 9.81, FEW = 4, DOORS = openings(next).filter((o) => o.kind === 'door').map((o) => { const d = next.doors.find((q) => q.id === o.of); return { id: o.id, rooms: o.rooms, sill: [d.at[0], d.at[1] + d.sill, d.at[2]], wide: d.wide, high: d.top - d.sill, floor: d.at[1] }; });
const WELLS = openings(next).filter((o) => o.kind === 'deck').map((o) => ({ id: o.id, room: o.rooms[0], at: o.at }));
// Metres of water over a place, seen from one room, below 0 if the surface lies under it
const over = (room, share, up, [x, y, z]) => { const v = vessel(room); return share > 0 ? levelOf(room, share, up) * up[1] + v.mid * up[2] - (x * up[0] + y * up[1] + z * up[2]) : -99; };
// Every fall there is now: { id, room: where it lands, from: where the water comes from, at: the lip, dir: 1 towards the stern, -1 towards the bow, wide, thick, fast, drop: metres to what it lands on, wet: it lands in water }
export function fallsOf(me, up = [0, 1, 0], share = (r) => me?.dm?.w?.[r] ?? 0) {
  const out = []; if (!me?.dm) return out;
  for (const d of DOORS) {
    const [a, b] = d.rooms, sa = share(a), sb = share(b); if (!(sa > 0 || sb > 0) || !isOpen(me, d.id)) continue; const ha = over(a, sa, up, d.sill), hb = over(b, sb, up, d.sill), high = Math.max(ha, hb), low = Math.min(ha, hb); if (high < 0.02 || high - Math.max(low, 0) < 0.03 || low > d.high) continue;
    const on = ha > hb, room = on ? b : a, thick = Math.min(high, d.high) * (low > 0 ? 1 : 0.72); out.push({ id: d.id, room, from: on ? a : b, at: d.sill, dir: d.sill[2] > vessel(on ? a : b).mid ? 1 : -1, wide: d.wide - 0.06, thick, fast: Math.sqrt(2 * G * Math.min(3, high - Math.max(low, 0))) * 0.6 + 0.25, drop: Math.max(0.02, Math.min(d.sill[1] - d.floor, -low)), wet: low > d.floor - d.sill[1] });
  }
  // from the deck, through a way out whose hatches both stand open
  const shafts = Object.entries(me.dm.i ?? {}).filter(([k]) => TRUNKS[k]).map(([k, litres]) => { const t = TRUNKS[k], room = roomOfZone(t.into), at = [t.at[0], t.low, t.at[1] - 0.44], rises = over(room, share(room), up, at); out.push({ id: `hatch.${k}.low`, room, from: room, at, dir: 1, wild: 1, wide: 0.9, thick: Math.min(0.4, 0.05 + litres / 12000), fast: 0.9, drop: Math.max(0.1, Math.min(t.low - t.foot, -rises)), wet: -rises < t.low - t.foot }); return { room, at: [t.at[0], t.low, t.at[1]] }; });
  const pours = holesOf(me).filter((h) => !h.wall && h.left > 0.03 && (me.dm.f?.[h.room] ?? 0) > 0).concat(shafts);
  for (const w of WELLS) { const into = pours.filter((h) => h.room === w.room && h.at[1] > w.at[1] + 0.2); if (!into.length) continue; const rises = over(w.room, share(w.room), up, w.at); if (rises > -0.06) continue; const litres = me.dm.f[w.room], below = next.floors.filter((f) => f.y < w.at[1] - 0.5 && w.at[2] >= f.from && w.at[2] <= f.to).reduce((m, f) => Math.max(m, f.y), -5), drop = Math.min(-rises, w.at[1] - below), dir = Math.sign(w.at[2] - into[0].at[2]) || 1; out.push({ id: w.id, room: w.room, from: w.room, at: [w.at[0], w.at[1], w.at[2] - dir * 0.44], dir, wide: 0.84, thick: Math.min(0.12, 0.012 + litres / 45000), fast: 0.5, drop, wet: -rises <= w.at[1] - below }); }
  return out;
}
// Seconds until the underside of a fall has come down
export const lastOf = (f) => Math.sqrt((2 * f.drop) / G);

const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export function createFalls(group, { lit, clock }) {
  const skin = new THREE.PlaneGeometry(1, 1, 16, 14).translate(0.5, 0.5, 0), list = [];
  const make = () => { const u = { uT: clock, uLit: lit, uAt: { value: new THREE.Vector3() }, uDown: { value: new THREE.Vector3(0, -G, 0) }, uSize: { value: new THREE.Vector4() }, uGo: { value: new THREE.Vector2() }, uWild: { value: 0 } /* 1: churned white on its way down a shaft */, uLand: { value: new THREE.Vector2(1, 0) } /* seconds until it is down, and how long it runs on over a dry deck */ }, g = new THREE.Group();
    for (const k of [0, 1]) { const m = new THREE.Mesh(skin, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...u, uK: { value: k } },
      // k 0: the underside that leaves the sill, 1: the upper side, which lies thick over the sill and thins as it gathers speed
      vertexShader: `uniform vec3 uAt, uDown; uniform vec4 uSize; uniform vec2 uGo, uLand; uniform float uK, uT; varying vec2 vU; varying vec3 vP; ${NOISE} void main() { float s = (uv.y * 1.12 - 0.12) * (uLand.x + uLand.y), x = uv.x - 0.5, f = clamp(s, 0.0, uLand.x), on = max(s - uLand.x, 0.0), thin = uSize.y / (1.0 + 1.6 * f * 4.4 / max(uGo.y, 0.4)) / (1.0 + on * 14.0); vec3 p = uAt + vec3(x * uSize.x * (1.0 - 0.10 * min(s, uLand.x) / uLand.x + 2.2 * on), 0.012 * step(0.0001, on), uGo.x * uGo.y * s) + uDown * 0.5 * f * f; float w = noise3(vec3(x * 7.0, s * 9.0 - uT * 5.0, uK * 4.0)) - 0.5; p.y += uK * thin * (0.92 + 0.35 * w) + 0.02 * w; p.z += uGo.x * w * 0.10 * uv.y; vU = vec2(x * uSize.x, s * uGo.y); vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform vec3 uLit; uniform vec4 uSize; uniform float uK, uT, uWild; uniform vec2 uGo, uLand; varying vec2 vU; varying vec3 vP; ${NOISE} void main() { float run = vU.y - uT * uGo.y, bend = (noise3(vec3(vU.x * 3.0, run * 2.0, 1.0)) - 0.5) * 0.30, a = noise3(vec3((vU.x + bend) * 8.0, run * 3.2, uK * 7.0)), b = noise3(vec3((vU.x + bend) * 27.0, run * 11.0, 3.0 + uK)), down = smoothstep(0.0, uSize.z * uGo.y * 1.6, vU.y), torn = 1.0 - smoothstep(0.06, 0.30, uSize.y) /* a thin fall breaks into strands and drops, a thick one stays whole */, white = smoothstep(0.60 - 0.26 * down - 0.14 * torn, 0.98 - 0.22 * down, a * 0.62 + b * 0.46); float churn = noise3(vec3((vU.x + bend) * 5.0, run * 1.3, 9.0 + uK * 5.0)) * 0.6 + noise3(vec3((vU.x - bend) * 17.0, run * 4.0, 2.0 + uK * 3.0)) * 0.4; white = max(white, uWild * smoothstep(0.16, 0.50, churn)); vec3 v = normalize(cameraPosition - vP), n = normalize(cross(dFdx(vP), dFdy(vP))); float f = 0.04 + 0.6 * pow(1.0 - abs(dot(n, v)), 4.0); float edge = smoothstep(0.5, 0.44 - 0.16 * uWild, abs(vU.x) / uSize.x + (0.05 + 0.30 * uWild) * (mix(b, churn, uWild) - 0.5)); vec3 c = mix(uLit * vec3(0.16, 0.34, 0.34), uLit * mix(0.75 + 0.5 * b, 0.34 + 0.95 * churn, uWild), max(white, f)); gl_FragColor = vec4(c, edge * mix(0.52 + 0.25 * f, 0.92, white) * mix(1.0, smoothstep(0.30 + 0.22 * down, 0.62 + 0.16 * down, a * 0.7 + b * 0.42), torn) * uSize.w * (1.0 - smoothstep(uLand.x, uLand.x + max(uLand.y, 0.02), vU.y / uGo.y + 0.12 * uLand.y * (a - 0.5)))); ${OUT} }` })); m.frustumCulled = false; m.renderOrder = 5 + k; g.add(m); }
    g.visible = false; group.add(g); const o = { g, u }; list.push(o); return o; };
  return {
    list, make,
    // falls: from fallsOf, those in view only; the nearest few are drawn
    show(falls, up, eye) { const near = falls.length > FEW ? [...falls].sort((a, b) => dist(a, eye) - dist(b, eye)).slice(0, FEW) : falls; for (let i = 0; i < Math.max(near.length, list.length); i++) { const f = near[i], o = list[i] ?? make(); o.g.visible = !!f; if (!f) continue; o.u.uAt.value.set(...f.at); o.u.uDown.value.set(...up).multiplyScalar(-G); o.u.uGo.value.set(f.dir, f.fast); o.u.uWild.value = f.wild ?? 0; o.u.uLand.value.set(Math.max(0.1, lastOf(f)), f.wet ? 0.03 : 0.55); o.u.uSize.value.set(f.wide, f.thick, Math.max(0.12, lastOf(f)), Math.min(1, 0.35 + f.thick * 12)); } },
    clear() { for (const o of list) o.g.visible = false; },
    dispose() { for (const o of list) { group.remove(o.g); for (const m of o.g.children) m.material.dispose(); } list.length = 0; skin.dispose(); },
  };
}
const dist = (f, e) => Math.hypot(f.at[0] - e[0], f.at[1] - e[1], f.at[2] - e[2]);
