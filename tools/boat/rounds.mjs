// A film through all finished rooms, as somebody walking there sees them: node tools/boat/rounds.mjs <file.mp4> [--size 1280x720] [--fps 24] [--only name,name] [--stills] (one picture from the middle of each shot, into the folder instead) [--shots file.json]
import { createServer } from 'vite'; import { spawn, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { launch, quietPage } from '../../.claude/skills/visual-design-and-quality/scripts/browser.mjs';
const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d), out = args[0], [w, h] = opt('--size', '1280x720').split('x').map(Number), fps = +opt('--fps', 24), stills = args.includes('--stills'), only = opt('--only', '').split(',').filter(Boolean), A = 2.9, B = 0.35, C = -2.2;
// name, seconds, points [x, floor, z, yaw (0 to the bow, 3.14 to the stern), pitch]; tube: seconds left of the reload of tube 1 when the shot begins; light; open: doors
const SHOTS = [
  { name: 'control', s: 9, way: [[0.95, A, -13.3, -0.05, -0.06], [0.95, A, -17.6, -0.55, -0.16]] },
  { name: 'control-night', s: 5, light: 'night', way: [[0.95, A, -14.3, -0.5, -0.2], [0.95, A, -15.4, -0.85, -0.24]] },
  { name: 'torpedo', s: 8, way: [[0.25, C, -40.2, 0, -0.08], [0.2, C, -46.4, 0, -0.1]] },
  { name: 'loading', s: 21, tube: 20, way: [[0.5, C, -46.4, -0.45, -0.1], [0.55, C, -46.9, -0.62, -0.1]] },
  { name: 'cruise-2', s: 8, way: [[2.3, B, -37.2, 3.1, -0.08], [2.3, B, -31.6, 3.3, -0.1]] },
  { name: 'cruise-3', s: 7, way: [[2.6, C, -25, -0.1, -0.1], [1.95, C, -26.6, 0, -0.12], [2.05, C, -28.8, 0.05, -0.12]] },
  { name: 'lobby', s: 6, zone: 'lobby', way: [[0, A, -12.3, 3.14, -0.08], [0, A, -9, 3.14, -0.05]] },
  { name: 'radio', s: 4, zone: 'lobby', way: [[-0.9, A, -10.95, -0.9, -0.08], [-1.05, A, -11.2, -1.5, -0.12]] },
  { name: 'captain', s: 5, zone: 'lobby', way: [[1.3, A, -10.8, 0.35, -0.1], [1.35, A, -11.2, 0.95, -0.16]] },
  { name: 'mess', s: 8, zone: 'mess', way: [[0, B, -13.2, 0, -0.03], [-0.1, B, -19.5, 0, -0.05]] },
  { name: 'serving', s: 4, zone: 'mess', way: [[-0.5, B, -22.4, 1.9, -0.12], [-0.5, B, -20.4, 1.35, -0.12]] },
  { name: 'galley', s: 5, zone: 'mess', way: [[2.35, B, -19.7, 0.55, -0.12], [2.3, B, -22, 1, -0.14]] },
  { name: 'wardroom', s: 5, zone: 'cabins', way: [[-1.1, B, -11.55, -1.35, -0.12], [-1.5, B, -11.65, -0.95, -0.14]] },
  { name: 'sick-bay', s: 5, zone: 'cabins', way: [[1.05, B, -14, 1.25, -0.1], [1.7, B, -13.9, 1.75, -0.12]] },
  { name: 'cabin', s: 4, zone: 'cabins', way: [[0.98, B, -10, 1.6, -0.08], [2.1, B, -10, 1.6, -0.12]] },
  { name: 'bunks', s: 7, zone: 'bunks', way: [[0, C, -12.6, 0, -0.02], [0, C, -20.5, 0, -0.04]] },
  { name: 'toilets', s: 4, zone: 'bunks', way: [[-0.95, C, -11.9, -1.9, -0.12], [-1, C, -11.9, -2.8, -0.14]] },
  { name: 'forward-bunks', s: 6, zone: 'torpedo.2', way: [[0, B, -39.6, 0, -0.04], [0, B, -45, -0.5, -0.1]] },
  { name: 'office', s: 4, zone: 'torpedo.1', way: [[-1.1, A, -46.75, -0.75, -0.12], [-1.15, A, -47.2, -1.1, -0.14]] },
  { name: 'stores', s: 4, zone: 'torpedo.1', way: [[1.75, A, -44.5, 0, -0.06], [1.75, A, -46.6, 0.1, -0.1]] },
  { name: 'silos-1', s: 9, way: [[0, A, -6.9, 3.14, -0.06], [0, A, 1.6, 3.14, -0.06]] },
  { name: 'silos-2', s: 7, way: [[3.9, B, -6.7, 3.1, -0.1], [3.9, B, -1.5, 3.2, -0.12]] },
  { name: 'silos-3', s: 7, way: [[-3.6, C, -6.6, 3.2, -0.1], [-3.55, C, -1.6, 3.35, -0.14]] },
  { name: 'reactor', s: 7, way: [[0.1, A, 19, 3.14, -0.06], [0, A, 25.8, 3.14, -0.08]] },
  { name: 'auxiliary-1', s: 5, way: [[2.25, A, 30.2, 3.1, -0.1], [2.25, A, 33.6, 3.2, -0.12]] },
  { name: 'switchboards', s: 6, way: [[0.15, B, 28.9, 3.1, -0.08], [0.1, B, 34.5, 3.1, -0.1]] },
  { name: 'diesel', s: 6, way: [[0.45, C, 29.2, 2.9, -0.1], [0.45, C, 33.2, 2.5, -0.14]] },
  { name: 'engine', s: 8, way: [[0.25, B, 39.6, 3.14, -0.1], [0.15, B, 44.6, 3.14, -0.14]] },
  { name: 'engine-control', s: 5, way: [[0.3, B, 41.1, 0.7, -0.1], [0.45, B, 40.6, 1, -0.14]] },
  { name: 'reserve', s: 6, light: 'reserve', way: [[0, A, 15.8, 0, -0.06], [0, A, 11.6, 0, -0.06]] },
];
// --shots file.json: other views instead of these, [{ name, s, way, light, open, zone }]
const given = opt('--shots', null), shots = (given ? JSON.parse(fs.readFileSync(given)) : SHOTS).filter((q) => !only.length || only.includes(q.name)), problems = [], tmp = stills ? out : `${out}.parts`; fs.mkdirSync(tmp, { recursive: true }); let bad = false, next = 0; const done = [];
const server = await createServer({ server: { port: 5900 + Math.floor(Math.random() * 90), hmr: false, watch: null, host: '127.0.0.1' }, logLevel: 'error', optimizeDeps: { entries: ['src/dev/aboard/tour.html'] } }); await server.listen(); const url = `http://127.0.0.1:${server.httpServer.address().port}/src/dev/aboard/tour.html`;
await Promise.all([...Array(+opt('--parts', 3)).keys()].map(async () => {
  const browser = await launch(); try {
    const page = await quietPage(browser, problems, { viewport: { width: w, height: h } }); await page.goto(url, { timeout: 120000 }); await page.waitForFunction('window.ready', null, { timeout: 120000 });
    for (let n; (n = next++) < shots.length; ) {
      const q = shots[n], ok = await page.evaluate(async (q) => {
        const { me } = window.tour, { who } = me, ends = q.way.length - 1, ease = (k) => k * k * (3 - 2 * k); if (me.light !== (q.light ?? 'white')) me.lit(q.light ?? 'white');
        window.film = { pose(t) { const k = ease(Math.min(1, Math.max(0, t / q.s))) * ends, i = Math.min(ends - 1, Math.floor(k)), f = k - i, a = q.way[i], b = q.way[i + 1], v = a.map((x, j) => x + (b[j] - x) * f); who.at = v.slice(0, 3); who.yaw = v[3]; who.pitch = v[4]; who.post = null; }, step(dt, t) { if (q.tube && window.tubeLeft > 0) { window.tubeLeft = Math.max(0, window.tubeLeft - dt); me.state.me.tubes[0] = window.tubeLeft; } this.pose(t); me.step(dt); const s = Math.hypot(q.way[ends][0] - q.way[0][0], q.way[ends][2] - q.way[0][2]) / q.s; me.cam.position.y += Math.sin(t * 7.2 * Math.min(1, s)) * 0.011 * Math.min(1, s); } };
        me.state.me.tubes = [0, 0, 0, 0]; window.tubeLeft = 0; window.film.pose(0); me.step(2); for (const [, d] of who.doors) { const on = (q.open ?? []).includes(d.d.id) || d.d.kind === 'opening'; d.want = d.open = on ? 1 : 0; } const draw = () => { window.tour.draw(); return new Promise((r) => setTimeout(r, 30)); }; me.step(1 / 30); await draw(); for (let i = 0; i < 400 && me.rooms.busy; i++) await draw(); window.tubeLeft = q.tube ?? 0; for (let i = 0; i < 60; i++) { window.film.pose(0); me.step(1 / 30); } return !q.zone || !!me.rooms.room(q.zone);
      }, q); if (!ok) { console.log(q.name, 'not finished yet, left out'); continue; }
      const all = Math.round(q.s * fps), ff = stills ? null : spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', `${fps}`, '-c:v', 'mjpeg', '-i', '-', '-vf', `fade=in:0:${Math.round(fps / 4)},fade=out:${all - Math.round(fps / 4)}:${Math.round(fps / 4)}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', path.join(tmp, `${n}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
      for (let f = 0; f < all; f++) { const shoot = !stills || f === all >> 1, u = await page.evaluate(([dt, t, shoot]) => { window.film.step(dt, t); if (!shoot) return null; window.tour.draw(); return document.getElementById('view').toDataURL('image/jpeg', 0.93); }, [1 / fps, f / fps, shoot]); if (!u) continue; const pic = Buffer.from(u.split(',')[1], 'base64'); if (stills) { fs.writeFileSync(path.join(out, `${q.name}.jpg`), pic); break; } if (!ff.stdin.write(pic)) await new Promise((r) => ff.stdin.once('drain', r)); }
      if (ff) { ff.stdin.end(); await new Promise((r) => ff.on('close', r)); } done[n] = true; console.log(q.name);
    }
  } catch (e) { bad = true; console.log(e.message.slice(0, 400)); } finally { await browser.close(); }
})); await server.close();
if (!stills && !bad) { fs.writeFileSync(path.join(tmp, 'list'), shots.map((_, n) => n).filter((n) => done[n]).map((n) => `file ${n}.mp4`).join('\n')); spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-i', path.join(tmp, 'list'), '-c', 'copy', '-movflags', '+faststart', out], { stdio: 'inherit' }); fs.rmSync(tmp, { recursive: true }); }
for (const p of new Set(problems)) console.log(p); process.exit(bad || problems.length ? 1 : 0);
