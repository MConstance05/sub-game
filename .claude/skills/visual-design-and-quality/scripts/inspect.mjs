// The part of look.mjs that uses the model viewer (src/dev): look.mjs --model <id>. Opens any version of the game with the viewer of this one, takes the
// pictures of a review and lays them on sheets: by themselves, before and after with what changed, and beside reference pictures.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, need, launch, quietPage, unpack } from './browser.mjs';

export const HELP = `
look.mjs --model <id> [options]   pictures of one model in the viewer, always framed to fit, whatever its size
look.mjs --model all              one picture of every model there is; with --before, everything that changed
look.mjs --models                 every model with its states, settings and views (--json for a program)

  --shots <set>       review   all views for its kind and its own parts (default)
                      shape    clay in slanting light, before any skin or paint: for judging form
                      parts, tech (clay, wireframe, normals, UV ...), quick (4 views), turn (12 round it),
                      states   one picture of everything it can be doing
                      or names and az:el pairs with commas between: face,tail,120:15
  --params <text>     anything the viewer knows, as in its address: "light=night&set=gear:1,doors:1&t=4&mode=clay"
                      (all of them: --params help)
  --before <version>  the same pictures of another version: a git ref (main, HEAD~1) or the folder of a worktree.
                      Same camera, light and moment. The sheet shows before, after and what changed
  --from <folder>     take the model from this worktree instead of this one. Nothing is written there
  --photo <list>      reference pictures from this computer, put on the sheet for comparison. name=file ties one to a view: left=C:/ref/side.jpg
                      With --before: photograph, original and improved side by side on compare.jpg
  --match <file>      a photograph to stand exactly like: JSON { "photo": file, "pairs": [{ "model": [x,y,z], "photo": [u,v] }, ...], "fov": 30 }
                      u and v from 0 to 1 from the top left corner. Gives photo, model, the outline of the model on the photo, both on top of each other,
                      and how far off each place is. With --before also the original, from the same place
  --pick <u,v;...>    names the part, the material and the place on the model at these places of the first view
  --frames <n> --step <s>   a strip of n pictures of every view. --film <s>: also film.mp4 of the first view, that many seconds
  --size <WxH>        default 1600x900.  --out <dir>  default <temp>/visual/<id>
Writes the single pictures, sheet*.jpg and stats.json. Look at the sheets, then at the single pictures of whatever matters.`;
const KIND = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.gif': 'image/gif' };
const dataOf = (f) => { const type = KIND[path.extname(f).toLowerCase()]; if (!type) throw new Error(`Not a picture: ${f}`); if (!fs.existsSync(f)) throw new Error(`No such picture: ${f}`); return `data:${type};base64,${fs.readFileSync(f).toString('base64')}`; };
// Stands in for the part of Vite that reloads a page when a file changes: these pages must not change halfway
const CLIENT = `const all = new Map(); export const createHotContext = () => ({ accept() {}, dispose() {}, prune() {}, data: {}, on() {}, send() {}, invalidate() {} });
  export function updateStyle(id, css) { let e = all.get(id); if (!e) { e = document.createElement('style'); all.set(id, e); document.head.append(e); } e.textContent = css; } export function removeStyle(id) { all.get(id)?.remove(); all.delete(id); } export const injectQuery = (u) => u;`;
const slash = (f) => f.replace(/\\/g, '/'), WORK = path.join(os.tmpdir(), 'visual-build');

// The game of `from`, with the viewer of this folder. Another version may not have the viewer, or an older one, so its own is never used
export async function open(browser, from, problems, size, address = "") {
  let vite; try { vite = await import(pathToFileURL(need.resolve('vite')).href); } catch { throw new Error('Run npm ci in the repository first'); }
  const own = slash(path.join(ROOT, 'src/dev')), src = slash(path.join(from, 'src')), other = path.resolve(from) !== path.resolve(ROOT);
  const graft = { name: 'viewer', enforce: 'pre',
    async resolveId(id, by) { if (!other || !by || !slash(by).startsWith(`${own}/`) || !id.startsWith('../')) return null; const f = `${src}/${id.slice(3)}`; return fs.existsSync(f) ? f : `\0none:${id}`; }, // what this version does not have yet is empty
    load(id) { return id.startsWith('\0none:') ? 'export default null;' : null; },
    transform(code, id) { const f = slash(id.split('?')[0]); if (f === `${src}/view/showcase.js`) return { code: `${code}\n;globalThis.__shown = SHOWN;`, map: null }; if (!other || f !== `${src}/main.js`) return null;
      const at = `/@fs/${own.replace(/^\//, '')}/inspect.js`; if (code.includes("import('./dev/inspect.js')")) return { code: code.replace("import('./dev/inspect.js')", `import('${at}')`), map: null }; return { code: `${code}\n;if (location.hash.startsWith('#inspect')) import('${at}').then((m) => m.start(window.game));`, map: null }; } };
  const server = await vite.createServer({ root: from, configFile: false, logLevel: 'error', plugins: [graft], cacheDir: path.join(WORK, `vite-${crypto.createHash('sha1').update(path.resolve(from)).digest('hex').slice(0, 10)}`), resolve: { dedupe: ['three'] }, optimizeDeps: { noDiscovery: true, include: ['three', 'peerjs'] }, worker: { format: 'es' }, server: { host: '127.0.0.1', port: 0, hmr: false, watch: null, fs: { strict: false } } }); await server.listen();
  const page = await quietPage(browser, problems, { viewport: size }); await page.route('**/@vite/client*', (r) => r.fulfill({ contentType: 'text/javascript', body: CLIENT })); await page.goto(`${server.resolvedUrls.local[0]}${address && `?${address}`}#inspect?ui=0`); await page.waitForFunction(() => window.inspect, null, { timeout: 300000, polling: 200 });
  return { page, close: async () => { await page.close().catch(() => {}); await server.close(); } };
}

const earlier = (v) => (fs.existsSync(path.join(v, 'index.html')) ? path.resolve(v) : unpack(v, WORK)); // a worktree, or a version from git

export async function inspect(opt) {
  if (opt.model === 'help' || opt.model === true) { console.log(HELP); return; } const began = Date.now(), params = await import(pathToFileURL(path.join(ROOT, 'src/dev/params.js')).href);
  if (opt.params === 'help') { for (const [k, p] of Object.entries(params.PARAMS)) console.log(`${k.padEnd(10)}${p.about}${p.of ? `: ${p.of.join(' ')}` : ''}`); return; }
  const [width, height] = (opt.size ?? '1600x900').split('x').map(Number), problems = []; if (!(width > 0 && height > 0)) throw new Error('--size wants something like 1600x900'); const given = params.read(opt.params ?? ''); if (given.wrong.length) throw new Error(given.wrong.join('\n'));
  fs.mkdirSync(WORK, { recursive: true }); const browser = await launch(), doors = []; const door = async (from) => { const d = await open(browser, from, problems, { width, height }, opt.address); doors.push(d); return d; };
  try {
    const now = await door(opt.from ? path.resolve(opt.from) : ROOT); const list = await now.page.evaluate(() => inspect.list());
    if (opt.models) { if (opt.json) console.log(JSON.stringify(list, null, 1)); else for (const e of list) console.log(`${e.id.padEnd(22)}${e.name} (${e.kind})${e.states.length > 1 ? `\n${' '.repeat(24)}states: ${e.states.join(', ')}` : ''}${e.set.length ? `\n${' '.repeat(24)}set: ${e.set.map((c) => `${c.k}${c.names ? ` 0-${c.names.length - 1} (${c.names.join(', ')})` : c.flag ? ' 0-1' : ` ${c.min} to ${c.max}`}`).join('; ')}` : ''}\n${' '.repeat(24)}views: ${e.views.join(', ')}`); return; }
    const every = opt.model === 'all', what = every ? { id: 'all' } : list.find((e) => e.id === opt.model); if (!what) throw new Error(`No model called ${opt.model}. There are: ${list.map((e) => e.id).join(' ')}`);
    const OUT = path.resolve(opt.out ?? path.join(os.tmpdir(), 'visual', what.id)); fs.mkdirSync(OUT, { recursive: true }); for (const f of fs.readdirSync(OUT)) if (/\.(jpg|png|mp4|webm)$/.test(f) || f === 'stats.json') fs.rmSync(path.join(OUT, f));
    const save = (name, url) => fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64')), base = { ...given.out, model: every ? 'sub' : what.id, ui: false }, said = new Set();
    const shotId = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const take = async (d, o, again = null, dt = 0) => { const r = await d.page.evaluate(([o, more, dt, width, height]) => { let w = []; if (dt) inspect.step(dt); else w = inspect.apply({ ...o, ...more }); return { ...inspect.capture({ width, height, type: 'image/jpeg' }), w }; }, [o, again, dt, width, height]); for (const w of r.w) if (!said.has(w)) { said.add(w); console.log(`Note: ${w}`); } return r; };
    await now.page.evaluate((o) => inspect.apply(o), base); const stats = { model: what.id, size: [width, height], params: opt.params ?? '', pictures: {} };
    if (opt.pick) { const p = opt.pick.split(';').map((q) => q.split(',').map(Number)); const first = (await now.page.evaluate((s) => inspect.shots(s), opt.shots ?? 'quick'))[0]; await now.page.evaluate((o) => inspect.apply(o), { ...base, ...(opt.shots ? (first.at || first.spot || first.joint ? { view: first.name } : { az: first.az, el: first.el }) : {}), ...first.with, set: { ...base.set, ...first.with?.set } }); for (const [x, y] of p) console.log(`${x},${y}: ${JSON.stringify(await now.page.evaluate(([x, y]) => inspect.pick(x, y), [x, y]))}`); return; }
    if (opt.match) return await match(now, opt.before ? await door(earlier(opt.before)) : null, opt, base, OUT, save, height, browser);

    const shots = every ? list.filter((e) => !opt.shots || opt.shots === 'review' || opt.shots.split(',').includes(e.cat)).map((e) => ({ name: e.id, az: 42, el: 14, with: { model: e.id } })) : opt.shots === 'states' ? what.states.map((q, i) => ({ name: q || `state ${i}`, az: 42, el: 14, with: { state: q || String(i) } })) : await now.page.evaluate((s) => inspect.shots(s), opt.shots ?? 'review'), rows = [], n = Number(opt.frames ?? 1), dt = Number(opt.step ?? 0.1), then = opt.before ? await door(earlier(opt.before)) : null;
    const photos = (opt.photo ?? '').split(',').filter(Boolean).map((q) => { const i = q.indexOf('='); return i > 0 ? { view: shotId(q.slice(0, i)), file: q.slice(i + 1) } : { view: null, file: q }; }); for (const q of photos) q.url = dataOf(q.file);
    for (const s of shots) {
      const o = { ...base, ...(s.az !== undefined && !s.at && !s.spot && !s.joint ? { az: s.az, el: s.el } : { view: s.name }), ...s.with, set: { ...base.set, ...s.with?.set } }, id = shotId(s.name);
      for (let i = 0; i < n; i++) {
        const name = `${id}${n > 1 ? `-${String(i).padStart(3, '0')}` : ''}.jpg`, r = await take(now, o, null, i ? dt : 0), row = { name, after: r.url }; save(name, r.url); stats.pictures[name] = { at: r.t, lens: r.lens, triangles: r.stats.picture?.triangles, calls: r.stats.picture?.calls, address: r.address }; stats.model_ ??= r.stats;
        if (then) { const l = r.lens, b = await take(then, o, l && !o.ortho ? { cam: [...l.eye, ...l.to, l.roll], fov: l.fov, box: [...r.box.c, ...r.box.h] } : { box: [...r.box.c, ...r.box.h] }, i ? dt : 0); row.before = b.url; save(`before-${name}`, b.url); stats.before ??= b.stats; } row.photo = photos.find((q) => q.view === id)?.url; rows.push(row);
      }
    }
    if (opt.film) { const o = { ...base, ...(shots[0].at || shots[0].spot || shots[0].joint ? { view: shots[0].name } : { az: shots[0].az, el: shots[0].el }), ...shots[0].with, t: base.t ?? 0.5 }, f = await now.page.evaluate(film, [o, Number(opt.film), 30, Math.min(width, 1280), Math.round((Math.min(width, 1280) * height) / width)]); save(`film.${f.ext}`, f.url); stats.film = `film.${f.ext}`; }

    // The sheets: at most twelve pictures on each, large enough to see what is wrong. Each says of every picture what it is
    const sheet = await browser.newPage(), loose = photos.filter((q) => !rows.some((r) => r.photo === q.url)), cells = [], cols = then ? 3 : rows.some((r) => r.photo) ? 2 : rows.length > 4 ? 3 : 2;
    for (const r of rows) if (then) { cells.push([`before  ${r.name}`, r.before], [`after  ${r.name}`, r.after], [`changed  ${r.name}`, r.after, r.before]); } else if (cols === 2 && rows.some((q) => q.photo)) cells.push([`photograph  ${r.name}`, r.photo ?? null], [r.name, r.after]); else cells.push([r.name, r.after]);
    for (const q of loose) cells.unshift([`reference  ${path.basename(q.file)}`, q.url]); const each = cols * 4, names = []; let changed = {};
    for (let i = 0; i < cells.length; i += each) { const r = await sheet.evaluate(lay, [cells.slice(i, i + each), cols, height / width]), f = cells.length > each ? `sheet-${1 + i / each}.jpg` : 'sheet.jpg'; save(f, r.url); names.push(f); Object.assign(changed, r.changed); }
    const tied = rows.filter((r) => r.photo); if (then && tied.length) { // reality first, so that the new one is held against it and not only against the old one
      const r = await sheet.evaluate(lay, [tied.flatMap((r) => [[`photograph  ${r.name}`, r.photo], [`original  ${r.name}`, r.before], [`improved  ${r.name}`, r.after]]), 3, height / width]); save('compare.jpg', r.url); names.unshift('compare.jpg'); }
    if (then) stats.changed = changed; stats.problems = problems; const { model_, before, ...more } = stats; fs.writeFileSync(path.join(OUT, 'stats.json'), JSON.stringify({ ...more, after: model_, ...(before ? { before } : {}) }, null, 1));
    if (every) { console.log(`${rows.length} models in ${OUT} in ${Math.round((Date.now() - began) / 1000)} s. Look at ${names.join(', ')}.`); if (then) console.log(`Changed, in percent of the picture: ${Object.entries(changed).filter(([, v]) => v > 0).map(([k, v]) => `${k.replace('.jpg', '')} ${v}`).join(', ') || 'nothing'}`); if (problems.length) { console.log(`Errors on the page:\n${problems.join('\n')}`); process.exitCode = 1; } return; }
    const line = (s) => `${s.triangles.toLocaleString('en')} triangles, ${s.vertices.toLocaleString('en')} vertices, ${s.meshes} meshes, ${s.materials} materials, ${s.textures.length} textures of ${(s.memory / 1048576).toFixed(1)} MB, ${s.bones} bones, ${s.size?.join(' x ')} m`;
    console.log(`${rows.length} pictures in ${OUT} in ${Math.round((Date.now() - began) / 1000)} s. Look at ${names.join(', ')} first.${stats.film ? ` ${stats.film} moves.` : ''}\n${before ? `Before: ${line(before)}\nAfter:  ` : ''}${line(model_)}`); if (then) console.log(`Changed, in percent of the picture: ${Object.entries(changed).map(([k, v]) => `${k.replace('.jpg', '')} ${v}`).join(', ')}`); if (problems.length) { console.log(`Errors on the page:\n${problems.join('\n')}`); process.exitCode = 1; }
  } catch (e) { console.error(e.message); if (problems.length) console.error(problems.join('\n')); process.exitCode = 1; } finally { for (const d of doors) await d.close(); await browser.close().catch(() => {}); }
}

// The camera of a photograph, and the model seen through it
async function match(now, then, opt, base, OUT, save, height, browser) {
  const q = JSON.parse(fs.readFileSync(opt.match, 'utf8')), file = path.resolve(path.dirname(path.resolve(opt.match)), q.photo), url = dataOf(file); if (!(q.pairs?.length >= 4)) throw new Error('--match wants at least four pairs, better six or more'); const sheet = await browser.newPage(), [w, h] = await sheet.evaluate(async (u) => { const m = new Image(); m.src = u; await m.decode(); return [m.naturalWidth, m.naturalHeight]; }, url), W = Math.round((height * w) / h);
  // The page takes its new shape a moment after it is told to, hence `fitted`
  const c = await now.page.evaluate(([pairs, wide, o]) => inspect.match(pairs, wide, o), [q.pairs, w / h, { fov: q.fov ?? null }]); const fitted = async (d) => { await d.page.setViewportSize({ width: W, height }); await d.page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))); }; await fitted(now); const o = { ...base, cam: [...c.eye, ...c.to, c.roll], fov: c.fov };
  const seen = (d, more = {}) => d.page.evaluate(([o, width, height]) => { inspect.apply(o); return inspect.capture({ width, height, type: 'image/jpeg' }); }, [{ ...o, ...more }, W, height]), shape = { mode: 'silhouette', scene: 'plain' };
  if (then) await fitted(then); const old = then && (await seen(then)).url, oldShape = then && (await seen(then, shape)).url, newShape = (await seen(now, shape)).url, r = await seen(now);
  const both = await now.page.evaluate(async ([u, width, height, alpha]) => { await inspect.reference(u, { how: 'over', alpha, size: 1 }); return inspect.capture({ width, height, type: 'image/jpeg' }).url; }, [url, W, height, Number(opt.alpha ?? 0.5)]);
  const outline = await sheet.evaluate(outlined, [url, W, height, [...(old ? [[oldShape, [70, 170, 255]]] : []), [newShape, [255, 120, 20]]]]); save('model.jpg', r.url); save('both.jpg', both); save('outline.jpg', outline); if (old) save('original.jpg', old);
  const s = await sheet.evaluate(lay, [[['photograph', url], ...(old ? [['original', old], ['improved', r.url], ['outlines: original blue, improved orange', outline]] : [['model', r.url], ['outline of the model', outline]]), ['one on the other', both]], old ? 3 : 2, height / W]); save('sheet.jpg', s.url); fs.writeFileSync(path.join(OUT, 'stats.json'), JSON.stringify({ camera: c, address: r.address }, null, 1));
  console.log(`Pictures in ${OUT}. Look at sheet.jpg.\nLens ${c.fov.toFixed(1)} degrees, tilted ${c.roll.toFixed(1)}. The places are off by ${(c.error * 100).toFixed(2)} % of the height of the picture on average${c.error > 0.03 ? ': more than 3, so check the pairs, or the model has other proportions there' : ''}\n${q.pairs.map((p, i) => `  ${p.name ?? p.model.join(',')}: ${(c.miss[i] * 100).toFixed(2)} %`).join('\n')}\nTo use this camera for other pictures: --params "${r.address.replace(/^inspect\?/, '')}"`);
}

// ---- these run on a page
async function outlined([photo, W, H, shapes]) { // the edge of each shape, drawn as a line on the photograph. In a silhouette the model is dark on a light ground
  const load = async (src) => { const m = new Image(); m.src = src; await m.decode(); return m; }, one = (m) => { const c = new OffscreenCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m, 0, 0, W, H); return [c, g, g.getImageData(0, 0, W, H)]; }, [, g, out] = one(await load(photo)), R = 2;
  for (const [src, ink] of shapes) { const d = one(await load(src))[2].data, on = (x, y) => d[(y * W + x) * 4] < 120; for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++) if (on(x, y) && !(on(x - R, y) && on(x + R, y) && on(x, y - R) && on(x, y + R))) out.data.set(ink, (y * W + x) * 4); }
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); g.putImageData(out, 0, 0); c.getContext('2d').drawImage(g.canvas, 0, 0); return c.toDataURL('image/jpeg', 0.94);
}
async function lay([cells, cols, ratio]) {
  const w = cols > 2 ? 900 : 1100, h = Math.round(w * ratio), c = Object.assign(document.createElement('canvas'), { width: cols * w, height: Math.ceil(cells.length / cols) * h }), g = c.getContext('2d'), changed = {}, load = async (src) => { const m = new Image(); m.src = src; await m.decode(); return m; }; g.imageSmoothingQuality = 'high'; g.font = '18px sans-serif'; g.fillStyle = '#14191d'; g.fillRect(0, 0, c.width, c.height);
  const put = (g, m, x, y) => { const k = Math.min((w - 3) / m.naturalWidth, (h - 3) / m.naturalHeight), a = m.naturalWidth * k, b = m.naturalHeight * k; g.drawImage(m, x + (w - 3 - a) / 2, y + (h - 3 - b) / 2, a, b); };
  for (const [i, [name, src, was]] of cells.entries()) {
    const x = (i % cols) * w, y = Math.floor(i / cols) * h; if (src) { const m = await load(src); put(g, m, x, y); if (was) { // what is not the same: the picture in grey, and the change in red
      const o = await load(was), one = (m) => { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; put(g, m, 0, 0); return g.getImageData(0, 0, w, h); }, a = one(m), b = one(o); let n = 0; for (let q = 0; q < a.data.length; q += 4) { const d = Math.max(Math.abs(a.data[q] - b.data[q]), Math.abs(a.data[q + 1] - b.data[q + 1]), Math.abs(a.data[q + 2] - b.data[q + 2])); if (d > 12) n++; const s = (a.data[q] * 0.3 + a.data[q + 1] * 0.6 + a.data[q + 2] * 0.1) * 0.45 + 70, k = Math.min(1, Math.max(0, (d - 6) / 60)); a.data[q] = s + (255 - s) * k; a.data[q + 1] = s * (1 - k * 0.85); a.data[q + 2] = s * (1 - k * 0.85); } g.putImageData(a, x, y); changed[name.replace(/^changed +/, '')] = Math.round((n / (w * h)) * 10000) / 100; } }
    g.fillStyle = '#000a'; g.fillRect(x, y, g.measureText(name).width + 14, 26); g.fillStyle = '#fff'; g.fillText(src ? name : `${name} (none)`, x + 7, y + 19);
  }
  return { url: c.toDataURL('image/jpeg', 0.9), changed };
}
async function film([o, seconds, fps, width, height]) { // each picture is drawn for its exact moment, and then shown to the recorder at the right pace
  inspect.apply(o); const c = Object.assign(document.createElement('canvas'), { width, height }), g = c.getContext('2d'), frames = []; for (let i = 0; i < seconds * fps; i++) { if (i) inspect.step(1 / fps); const m = new Image(); m.src = inspect.capture({ width, height, type: 'image/jpeg' }).url; await m.decode(); frames.push(await createImageBitmap(m)); }
  const type = ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9'].find((t) => MediaRecorder.isTypeSupported(t)), s = c.captureStream(0), r = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: 14e6 }), parts = []; r.ondataavailable = (e) => parts.push(e.data); g.drawImage(frames[0], 0, 0); r.start(); const from = performance.now();
  for (const [i, f] of frames.entries()) { while (performance.now() - from < (i * 1000) / fps) await new Promise((k) => setTimeout(k, 2)); g.drawImage(f, 0, 0); s.getVideoTracks()[0].requestFrame(); } await new Promise((k) => setTimeout(k, 1000 / fps)); await new Promise((k) => { r.onstop = k; r.stop(); }); const b = new Blob(parts, { type }); return { ext: type.includes('mp4') ? 'mp4' : 'webm', url: await new Promise((k) => { const f = new FileReader(); f.onload = () => k(f.result); f.readAsDataURL(b); }) };
}
