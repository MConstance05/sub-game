#!/usr/bin/env node
// Photographs the real game from fixed places, so that work can be looked at and two versions can be compared.
// Needs nothing but the repository (npm ci) and a Playwright with a Chromium or Chrome. Works on Windows, macOS and Linux.
//   node .claude/skills/visual-design-and-quality/scripts/look.mjs --help
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HELP = `
look.mjs <subject> [options]      one entry of the guide (src/view/showcase.js), in the game's own sea and sky
look.mjs --fight <name> [options] a scripted battle of src/bench.js (carrierfight, all, strike, wreck, hyper, jets, ...; "main" is the usual one)
look.mjs --list                   the subjects and their views

  --view <n>          which view of the subject, from 0 (default 0)
  --plain             the bare model on grey, without sea, effects or fog: for shape, gaps and undersides
  --angles <list>     names from: ${'front rear left right top under bow34 stern34 port34 low high'}
                      or az:el in degrees (az 0 = ahead of the bow, 90 = starboard side). Default: bow34 stern34 left top
  --at <x,y,z,m;...>  close-ups: look at these places on the model, in its own metres (x starboard, y up, z aft),
                      each with the m metres round it (default 6). Several places cost little more than one
  --zoom <k>          0.3 is close, 1 is all of it, 2 is far
  --time <list>       day sunset dusk night sunrise, or seconds of the day cycle. Default day
  --with <json>       merged into the subject's snapshot, for states: '{"hl":40}', '{"y":-120}', '{"v":0}'
  --settle <s>        seconds the scene runs before the first picture (default 4)
  --frames <n>        a strip of n pictures, --step <s> apart (default 0.1): for anything that moves
  --times <list>      with --fight: the seconds to photograph
  --quality <q>       low, medium or high (default high)
  --size <WxH>        default 1600x900
  --ref <git ref>     photograph that version of the game instead of the working files, for the "before"
  --out <dir>         default <temp>/visual/<subject>
  --vs <dir>          pair every picture with the one of the same name in this folder, before on the left
  --script <file>     your own steps: export default async ({ page, shoot, step }) => {}, instead of the angles
Every run writes the single pictures, sheet.jpg and stats.json. Look at the sheet first, then at the single pictures.`;

const args = process.argv.slice(2), opt = {}, rest = [], FLAGS = new Set(['plain', 'list', 'help']);
for (let i = 0; i < args.length; i++) { if (!args[i].startsWith('--')) { rest.push(args[i]); continue; } const k = args[i].slice(2); opt[k] = FLAGS.has(k) ? true : args[++i]; }
const fail = (m) => { console.error(m); process.exit(1); };
if (opt.help || (!rest.length && !opt.list && !opt.fight)) { console.log(HELP); process.exit(0); }

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..'), need = createRequire(path.join(ROOT, 'package.json'));
const num = (v, d) => { const n = v === undefined ? d : Number(v); if (!Number.isFinite(n)) fail(`Not a number: ${v}`); return n; };
const [W, H] = (opt.size ?? '1600x900').split('x').map(Number), name = (opt.fight ? `fight-${opt.fight}` : rest[0] ?? 'list').replace(/[^\w-]/g, '_');
const OUT = path.resolve(opt.out ?? path.join(os.tmpdir(), 'visual', name)), WORK = path.join(os.tmpdir(), 'visual-build');
if (!(W > 0 && H > 0)) fail('--size wants something like 1600x900');

const ANGLES = { front: [0, 4], rear: [180, 4], right: [90, 4], left: [-90, 4], top: [90, 83], under: [60, -50], bow34: [42, 14], stern34: [142, 16], port34: [-42, 14], low: [65, 1], high: [50, 48] };
const angles = (opt.angles ?? 'bow34,stern34,left,top').split(',').map((a) => { if (ANGLES[a]) return [a, ...ANGLES[a]]; const [az, el] = a.split(':').map(Number); if (!Number.isFinite(az) || !Number.isFinite(el)) fail(`Unknown angle ${a}`); return [`az${az}el${el}`, az, el]; });
const TIMES = { day: null, sunset: 50, dusk: 95, night: 220, sunrise: 610 };
const times = (opt.time ?? 'day').split(',').map((t) => { if (t in TIMES) return [t, TIMES[t]]; return [`t${t}`, num(t)]; });
let extra = null; if (opt.with) try { extra = JSON.parse(opt.with); } catch { fail(`--with is not JSON: ${opt.with}`); }
const places = opt.at?.split(';').map((q) => { const p = q.split(',').map(Number); if (p.length < 3 || p.some((v) => !Number.isFinite(v))) fail(`--at wants x,y,z or x,y,z,metres: ${q}`); return p; }) ?? [null];

// The version to photograph, built outside the repository
function build() {
  let from = ROOT; fs.mkdirSync(WORK, { recursive: true });
  const git = (...a) => { const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }); if (r.status) fail(r.stderr || `git ${a[0]} failed`); return r.stdout.trim(); };
  if (opt.ref) {
    const sha = git('rev-parse', '--short=12', '--verify', `${opt.ref}^{commit}`); from = path.join(WORK, `src-${sha}`);
    if (!fs.existsSync(path.join(from, 'index.html'))) {
      fs.mkdirSync(from, { recursive: true }); const tar = path.join(WORK, `${sha}.tar`); git('archive', '--format=tar', '-o', tar, sha);
      if (spawnSync('tar', ['-xf', path.basename(tar), '-C', path.basename(from)], { cwd: WORK, stdio: 'inherit' }).status) fail('Could not unpack that version'); fs.rmSync(tar);
    }
    const mods = path.join(from, 'node_modules'); if (!fs.existsSync(mods)) fs.symlinkSync(path.join(ROOT, 'node_modules'), mods, 'junction');
  }
  return from;
}
async function bundle(from) {
  const dist = path.join(WORK, `dist-${process.pid}`); process.env.VITE_DEBUG = '1';
  let vite; try { vite = await import(pathToFileURL(need.resolve('vite')).href); } catch { fail('Run npm ci in the repository first'); }
  // The list of subjects is not public in the game: hand it out in this build only
  const expose = { name: 'visual-expose', enforce: 'pre', transform: (code, id) => (/\/view\/showcase\.js$/.test(id.split('?')[0]) ? { code: `${code}\n;globalThis.__shown = SHOWN;`, map: null } : null) };
  await vite.build({ root: from, logLevel: 'error', plugins: [expose], build: { outDir: dist, emptyOutDir: true } });
  return dist;
}
const KIND = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.wasm': 'application/wasm' };
const serve = (dist) => new Promise((ok) => {
  const s = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html'; const f = path.join(dist, p); if (!f.startsWith(dist) || !fs.existsSync(f)) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': KIND[path.extname(f)] ?? 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  s.listen(0, '127.0.0.1', () => ok(s));
});
async function chromium() {
  const homes = [need, createRequire(import.meta.url)], g = spawnSync('npm', ['root', '-g'], { encoding: 'utf8', shell: process.platform === 'win32' }).stdout?.trim();
  if (process.env.PLAYWRIGHT_DIR) homes.unshift(createRequire(path.join(process.env.PLAYWRIGHT_DIR, 'x.js'))); if (g) homes.push(createRequire(path.join(g, 'x.js')));
  for (const r of homes) for (const m of ['playwright', 'playwright-core']) { try { const p = await import(pathToFileURL(r.resolve(m)).href); return p.chromium ?? p.default.chromium; } catch { /* the next place */ } }
  return fail('No Playwright found. Install it outside the repository (npm i -g playwright-core) or set PLAYWRIGHT_DIR to the node_modules that has it. Do not add it to package.json.');
}
async function launch(cr) {
  const soft = process.platform === 'linux' && !fs.existsSync('/dev/dri'), base = { headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', ...(soft ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])] }, errors = [];
  for (const o of [{}, { executablePath: '/opt/pw-browsers/chromium' }, { channel: 'chrome' }, { channel: 'msedge' }]) { if (o.executablePath && !fs.existsSync(o.executablePath)) continue; try { return await cr.launch({ ...base, ...o }); } catch (e) { errors.push(e.message.split('\n')[0]); } }
  return fail(`No browser could be started:\n${errors.join('\n')}`);
}

const from = build(), dist = await bundle(from), server = await serve(dist), browser = await launch(await chromium());
const close = async () => { await browser.close().catch(() => {}); server.close(); fs.rmSync(dist, { recursive: true, force: true }); };
const problems = [];
try {
  const page = await browser.newPage({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text().slice(0, 600)); }); page.on('pageerror', (e) => problems.push(`${e.message}`.slice(0, 600)));
  // Never take the mouse of whoever sits at this computer
  await page.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.resolve(); document.exitPointerLock = () => {}; });
  await page.goto(`http://127.0.0.1:${server.address().port}/#benchx`); const began = Date.now();
  await page.waitForFunction(() => window.game?.shows && window.bench && document.querySelector('.menu, main'), null, { timeout: 600000, polling: 500 });
  console.log(`Loaded in ${Math.round((Date.now() - began) / 1000)} s`);

  if (opt.list) { for (const [k, v] of await page.evaluate(() => Object.entries(globalThis.__shown).map(([k, v]) => [k, v.map(([n]) => n || '-')]))) console.log(`${k.padEnd(12)}${v.map((n, i) => `${i}: ${n}`).join('   ')}`); await close(); process.exit(0); }

  fs.mkdirSync(OUT, { recursive: true }); for (const f of fs.readdirSync(OUT)) if (/\.(jpg|png)$/.test(f) || f === 'stats.json') fs.rmSync(path.join(OUT, f));
  await page.setViewportSize({ width: W, height: H });
  const gpu = await page.evaluate(([w, h, q]) => {
    game.pauseLoop(); document.body.classList.remove('guiding'); Object.defineProperty(window, 'devicePixelRatio', { value: 1 }); game.stage.setQuality(q);
    const s = game.stage, gl = s.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
    window.V = { clock: null, last: null }; const update = s.update; s.update = function (dt, state, at) { this.clock = V.clock; return update.call(this, dt, state, at); };
    // toDataURL in the same task as the drawing, so that nothing has to be kept on the card. Counts are for all that is drawn for the one picture
    window.V.shoot = () => { const r = s.renderer, i = r.info; i.autoReset = false; i.reset(); s.render(); V.last = { calls: i.render.calls, triangles: i.render.triangles, programs: i.programs.length, textures: i.memory.textures, geometries: i.memory.geometries }; i.autoReset = true; return r.domElement.toDataURL('image/jpeg', 0.93); };
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  }, [W, H, opt.quality ?? 'high']);

  const shots = [], stats = { subject: name, ref: opt.ref ?? 'working files', size: [W, H], quality: opt.quality ?? 'high', gpu, pictures: {} };
  const shoot = async (label) => { const url = await page.evaluate(() => V.shoot()), file = `${label}.jpg`; fs.writeFileSync(path.join(OUT, file), Buffer.from(url.split(',')[1], 'base64')); stats.pictures[file] = await page.evaluate(() => V.last); shots.push(file); };

  if (opt.fight) {
    await page.evaluate(([show, night]) => { V.b = bench.takeOver(game, { show: show === 'main' ? null : show, night }); }, [opt.fight, times[0][0] === 'night']);
    // Runs without drawing up to each moment, then draws. A few frames are drawn first, for what is built up over frames
    for (const t of (opt.times ?? '5,15,30').split(',').map(Number).sort((a, b) => a - b)) for (let n = 0; n < num(opt.frames, 1); n++) {
      const to = t + n * num(opt.step, 0.1);
      for (let more = true; more;) more = await page.evaluate((to) => { const s = game.stage, draw = s.render, until = performance.timeOrigin && Date.now() + 4000; s.render = () => {}; try { while (V.b.time < to && Date.now() < until) V.b.next(); } finally { s.render = draw; } return V.b.time < to; }, to);
      await shoot(`t${String(to.toFixed(2)).padStart(6, '0')}`);
    }
  } else {
    const [subject] = rest, view = num(opt.view, 0);
    const step = (s, dt = 1 / 30) => page.evaluate(([s, dt]) => { for (let left = s; left > 1e-6; left -= dt) game.shows.frame(Math.min(dt, left)); }, [s, dt]);
    const aim = ([, az, el]) => page.evaluate(([az, el, zoom]) => { const s = game.shows, on = s.shown, R = Math.PI / 180; s.reset(); s.zoom(zoom); let a = az * R - on.az; s.drag(-a / 0.0062, (el * R - on.el) / 0.0055); for (let i = 0; i < 45; i++) s.frame(1 / 45); }, [az, el, num(opt.zoom, 1)]);
    const open = (clock, at = places[0]) => page.evaluate(([k, i, plain, extra, at, reach, clock]) => {
      const list = globalThis.__shown[k]; if (!list) return `Unknown subject ${k}. Try --list`; const x = list[i]?.[1]; if (!x) return `${k} has views 0 to ${list.length - 1}`;
      const what = { ...x }; if (at) Object.assign(what, { off: at, near: true, half: [reach, reach, reach], model: undefined }); if (what.model === undefined) delete what.model;
      if (extra) { const f = x.state; what.state = (...a) => { const s = f(...a), main = [s.me, s.tr, s.tp, s.ml, s.an, s.sa, s.ac, s.jm, s.jb, s.hf, s.rk, s.sd, s.mn].flat().find(Boolean); if (main) Object.assign(main, extra); return s; }; }
      V.clock = clock; game.shows.fitTo({ x: 0, y: 0, width: innerWidth, height: innerHeight }); game.shows.open(what, plain); return null;
    }, [subject, view, !!opt.plain, extra, at?.slice(0, 3) ?? null, at?.[3] ?? 6, clock]);
    if (opt.script) { const wrong = await open(times[0][1]); if (wrong) throw new Error(wrong); await (await import(pathToFileURL(path.resolve(opt.script)).href)).default({ page, shoot, step }); } else for (const [when, clock] of times) for (const [spot, at] of places.entries()) {
      const wrong = await open(clock, at); if (wrong) throw new Error(wrong); if (!opt.plain) await step(num(opt.settle, 4));
      for (const a of angles) {
        await aim(a); const label = [places.length > 1 ? `place${spot + 1}` : '', a[0], times.length > 1 || when !== 'day' ? when : ''].filter(Boolean).join('-'), n = num(opt.frames, 1);
        if (n === 1) await shoot(label); else for (let i = 0; i < n; i++) { await shoot(`${label}-${String(i).padStart(3, '0')}`); await step(num(opt.step, 0.1)); }
      }
    }
  }

  // All of it on one picture, or in pairs with the ones from before
  const old = opt.vs ? path.resolve(opt.vs) : null, data = (dir, f) => (fs.existsSync(path.join(dir, f)) ? `data:image/jpeg;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}` : null);
  const cells = shots.flatMap((f) => (old ? [[`before  ${f}`, data(old, f)], [`after  ${f}`, data(OUT, f)]] : [[f, data(OUT, f)]]));
  const sheet = await browser.newPage(), url = await sheet.evaluate(async ([cells, cols, ratio]) => {
    const w = cols > 2 ? 640 : 960, h = Math.round(w * ratio), c = Object.assign(document.createElement('canvas'), { width: cols * w, height: Math.ceil(cells.length / cols) * h }), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.font = '15px sans-serif';
    for (const [i, [name, src]] of cells.entries()) { const x = (i % cols) * w, y = Math.floor(i / cols) * h; if (src) { const m = new Image(); m.src = src; await m.decode(); g.drawImage(m, x, y, w - 2, h - 2); } g.fillStyle = '#000a'; g.fillRect(x, y, g.measureText(name).width + 12, 22); g.fillStyle = '#fff'; g.fillText(src ? name : `${name} (missing)`, x + 6, y + 16); }
    return c.toDataURL('image/jpeg', 0.9);
  }, [cells, !old && cells.length > 6 ? 3 : 2, H / W]);
  fs.writeFileSync(path.join(OUT, 'sheet.jpg'), Buffer.from(url.split(',')[1], 'base64'));
  stats.problems = [...new Set(problems)]; fs.writeFileSync(path.join(OUT, 'stats.json'), JSON.stringify(stats, null, 1));
  const p = Object.values(stats.pictures), top = (k) => Math.max(...p.map((q) => q[k]));
  console.log(`${shots.length} pictures in ${OUT}\nLook at sheet.jpg first.  ${gpu}\nMost in one picture: ${top('calls')} draws, ${top('triangles')} triangles. Shader programs ${p[0].programs} at the first picture, ${p.at(-1).programs} at the last.`);
  if (stats.problems.length) console.log(`Errors on the page:\n${stats.problems.join('\n')}`);
} catch (e) { console.error(e.message); if (problems.length) console.error([...new Set(problems)].join('\n')); process.exitCode = 1; } finally { await close(); }
