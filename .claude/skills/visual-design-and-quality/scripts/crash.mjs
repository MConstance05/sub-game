// Photographs and films aircraft that fall into the sea, each way and from any side (src/sim/fall.js, src/view/aircrash.js):
//   CRASHES=plan.json node .claude/skills/visual-design-and-quality/scripts/look.mjs jet --script .claude/skills/visual-design-and-quality/scripts/crash.mjs --out <dir>
// plan.json: a list of { name, kind: jet heli plane, manner: dive flat roll apart glide, v, y: speed and height at the start, wo: wing gone (1 left, 2 right), clock: 220 for night,
// cam: [metres to the side of the place, ahead, up, 1 to fly along with it, height looked at], to: metres ahead looked at, times: seconds from the crash (abs: from the start), film: [from, to] for 30 pictures a second,
// more: others at the same moment, [x, z, kind, speed, angle] }. Without CRASHES: the clip that was shown to the owner
import fs from 'node:fs';
import { begin, fall, FALL } from '../../../../src/sim/fall.js';
const CLIP = [
  { name: '1-dive', kind: 'jet', manner: 'dive', v: 300, y: 400, cam: [150, 40, 26, 0, 26], to: 20, film: [-1.3, 3.2] },
  { name: '2-wing', kind: 'jet', manner: 'roll', wo: 2, v: 170, y: 120, cam: [80, 70, 18, 0, 8], to: 30, film: [-1.2, 3.6] },
  { name: '3-apart', kind: 'jet', manner: 'apart', v: 220, y: 250, abs: 1, cam: [55, 20, 10, 1], film: [0.4, 2.6] },
  { name: '4-heli', kind: 'heli', manner: 'flat', v: 40, y: 70, cam: [34, 14, 12, 0, 4], film: [-1.4, 4] },
];
const plan = process.env.CRASHES ? JSON.parse(fs.readFileSync(process.env.CRASHES, 'utf8')) : CLIP;
function path(c) {
  const ev = [], g = { events: [], random: () => c.luck ?? 0.37, terrain: { heightAt: () => c.land ?? -90 }, emit: (e) => ev.push(e) }, AK = { plane: 0, heli: 1, jet: 2 };
  const q = { kind: c.kind, v: c.v, y: c.y, x: 0, z: 0, hdg: 0, pitch: c.p ?? 0, roll: 0, id: 77, ...(c.wo && { hurt: { torn: c.wo } }) }, out = [], snap = () => out.push({ x: q.x, y: q.y, z: q.z, h: q.hdg, p: q.pitch, r: q.roll, v: q.v });
  for (let i = 0; i < 20; i++) { out.push({ x: 0, y: c.y, z: (20 - i) * c.v / 30, h: 0, p: 0, r: 0, v: c.v, up: 1 }); }
  begin(g, q, 'gun'); q.fall = FALL[c.manner]; if (c.wo !== undefined || c.manner === 'roll') q.spin = c.kind === 'jet' ? 4 : c.kind === 'heli' ? 1.4 : 1.6; if (c.manner === 'flat') q.spin = c.kind === 'heli' ? 4.5 : 2.5; if (c.manner === 'apart') q.spin = 2;
  for (let i = 0; i < 1500 && !q.dead; i++) { fall(g, q, 1 / 30); snap(); } return { out, e: ev[0], ak: AK[c.kind], fa: q.fall, wo: c.wo };
}
export default async ({ page, shoot }) => {
  for (const c of plan) {
    const P = path(c); console.log(c.name, 'falls', (P.out.length / 30).toFixed(1), JSON.stringify(P.e)); const last = P.out.length - 1, e = P.e;
    await page.evaluate(([P, c, last]) => {
      const s = game.stage; V.clock = c.clock ?? null; s.show = null; s.clear(); let S = window.SPOT; if (!S) { let best = 1e9; for (let x = -1500; x <= 1500; x += 150) for (let z = -1500; z <= 1500; z += 150) { let m = -999; for (let a = 0; a < 6.3; a += 0.5) for (const r of [0, 250, 500, 800]) m = Math.max(m, s.terrain.heightAt(x + Math.sin(a) * r, z + Math.cos(a) * r)); if (m < best) { best = m; S = { x, z }; } } window.SPOT = S; }
      const ox = S.x - P.out[last].x, oz = S.z - P.out[last].z; window.K = { i: 0, t: 0, done: false };
      const cam = s.camera, [side, ahead, up, follow, look = 6] = c.cam; const H = P.e.h ?? 0; cam.fov = c.fov ?? 50; cam.updateProjectionMatrix();
      s.roam = () => { const q = K.q ?? { x: S.x, y: 0, z: S.z }; if (follow) { const a = follow; cam.position.set(q.x + side, Math.max(3, q.y + up), q.z - ahead); cam.lookAt(q.x, q.y, q.z); } else { cam.position.set(S.x + Math.cos(H) * side + Math.sin(H) * ahead, up, S.z + Math.sin(H) * side - Math.cos(H) * ahead); cam.lookAt(S.x + Math.sin(H) * (c.to ?? 0), look, S.z - Math.cos(H) * (c.to ?? 0)); } };
      window.STEP = (dt) => { const n = Math.min(last, Math.round(K.t * 30)); const r = P.out[n]; let ac = []; if (K.t * 30 <= last + 0.01) { const q = { i: 77, ak: P.ak, th: 0.75, bu: 0, pl: 0, tl: 2, hl: 2, rp: 1, x: r.x + ox, y: r.y, z: r.z + oz, h: r.h, p: r.p, r: r.r, v: r.v }; if (P.wo) q.wo = P.wo; if (!r.up) q.fa = P.fa; ac = [q]; K.q = q; } if (K.t * 30 > last && !K.done) { K.done = true; s.crash({ ...P.e, x: Math.round(P.e.x + ox), z: Math.round(P.e.z + oz), i: 77 }); for (const [a, b, k, v, d] of c.more ?? []) s.crash({ e: 'crash', k, x: S.x + a, y: 0, z: S.z + b, w: 1, i: 500 + a, v, h: a, d, hd: a, p: -d, r: 1, fa: 1 }); } s.update(dt, { c: [], tp: [], ml: [], dc: [], mn: [], ac, now: 1000 + K.t }, { x: S.x, y: 0, z: S.z }); K.t += dt; };
    }, [P, c, last]);
    const to = (t) => page.evaluate(([t, q]) => { const s = game.stage; while (K.t < t - 1e-6) STEP(Math.min(1 / 30, t - K.t)); }, [t]);
    const T0 = (last + 1) / 30; for (let n = 0; c.film && n <= (c.film[1] - c.film[0]) * 30; n++) { const t = c.film[0] + n / 30; await to(Math.max(0.03, c.abs ? t : T0 + t)); await shoot(`${c.name}-f${String(n).padStart(4, '0')}`); }
    for (const t of c.times ?? []) { await to(Math.max(0.03, c.abs ? t : T0 + t)); await shoot(`${c.name}-${t < 0 ? 'm' : ''}${Math.abs(t).toFixed(2).padStart(5, '0')}`); }
    console.log(c.name, await page.evaluate(() => JSON.stringify({ pieces: game.stage.airCrash?.pieces.length, bits: game.stage.airCrash?.bits, last: V.last })));
  }
};
