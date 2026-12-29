// Opens the built game in a hidden Chrome on the real graphics card, runs one of the scripts of this folder in it, and prints what it returns.
//   npm run build && node tools/assess/drive.mjs <script.js> [--w 3440 --h 1440] [--uncapped] [--url https://...] [--trace] [--json out.json] [--any key value ...]
// The mouse is never taken (pointer lock is stubbed before the page loads), nothing gets the focus, and the browser and its profile are gone afterwards.
// Chrome elsewhere: CHROME=<path>. The first lines say which graphics card draws: "SwiftShader" or "Basic Render" means software, and then no number here is worth anything.
import { spawn, execSync } from 'node:child_process'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const args = process.argv.slice(2), o = { w: 3440, h: 1440, dist: 'dist', hash: 'benchx' }; let script = null;
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) { const k = args[i].slice(2); o[k] = args[i + 1] !== undefined && !args[i + 1].startsWith('--') ? args[++i] : true; } else script ??= args[i];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.webp': 'image/webp' }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const served = []; const server = http.createServer((q, r) => { let p = path.join(o.dist, decodeURIComponent(q.url.split(/[?#]/)[0])); if (p.endsWith(path.sep)) p += 'index.html'; fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(p)] ?? 'application/octet-stream' }); r.end(d); if (d) served.push([path.basename(p), d.length]); }); });
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const card = () => { try { return execSync('nvidia-smi --query-gpu=utilization.gpu,memory.used,clocks.gr,power.draw --format=csv,noheader,nounits').toString().trim().split(', ').map(Number); } catch { return null; } };
const quiet = card(), profile = fs.mkdtempSync(path.join(os.tmpdir(), 'subassess-'));
const exe = process.env.CHROME ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => fs.existsSync(p));
const chrome = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--mute-audio', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--ignore-gpu-blocklist', '--enable-gpu', '--enable-precise-memory-info', '--js-flags=--expose-gc', `--window-size=${o.w},${o.h}`, ...(o.uncapped ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])], { stdio: ['ignore', 'ignore', 'pipe'] });
const browser = await new Promise((r) => { let s = ''; chrome.stderr.on('data', (d) => { s += d; const m = s.match(/ws:\/\/\S+/); if (m) r(m[0]); }); });
const ws = new WebSocket(browser); await new Promise((r) => (ws.onopen = r)); let id = 0, sid; const calls = new Map(), errors = [], traced = [];
const send = (method, params = {}, s = sid) => new Promise((ok, no) => { const n = ++id; calls.set(n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params, ...(s && { sessionId: s }) })); });
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data); if (m.id) { const c = calls.get(m.id); calls.delete(m.id); m.error ? c[1](new Error(m.error.message)) : c[0](m.result); return; }
  if (m.method === 'Tracing.dataCollected') traced.push(...m.params.value); if (m.method === 'Tracing.tracingComplete') traced.done = true;
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled') { const t = m.params.args.map((a) => a.value ?? a.description).join(' '); if (t.startsWith('LOG PIC ')) { const [, , k, d] = t.split(' '); fs.writeFileSync(path.join(o.shots, k + '.jpg'), Buffer.from(d.split(',')[1], 'base64')); } else if (t.startsWith('LOG ')) console.log(t.slice(4)); else if (['error', 'warning'].includes(m.params.type)) errors.push(t.slice(0, 300)); }
};
const { targetId } = await send('Target.createTarget', { url: 'about:blank' }, null); sid = (await send('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: +o.w, height: +o.h, deviceScaleFactor: 1, mobile: false });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `Element.prototype.requestPointerLock = () => Promise.resolve(); document.exitPointerLock = () => {}; Element.prototype.requestFullscreen = () => Promise.resolve(); window.log = (...a) => console.log('LOG ' + a.join(' ')); window.opts = ${JSON.stringify(o)}; window.__longTasks = []; window.__steps = []; { let was = ''; const look = setInterval(() => { const s = document.getElementById('load-text')?.textContent ?? ''; if (s !== was) { was = s; __steps.push([Math.round(performance.now()), s.slice(0, 60)]); } if (window.bench) clearInterval(look); }, 15); } new PerformanceObserver((l) => { for (const e of l.getEntries()) __longTasks.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true });` });
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
let code = 0;
try {
  const address = `${o.url ?? `http://127.0.0.1:${server.address().port}/`}#${o.hash}`, open = async () => { const t = Date.now(); await send('Page.navigate', { url: address }); while (!(await ev('!!window.bench').catch(() => false))) { if (Date.now() - t > 120000) throw new Error('did not load'); await sleep(30); } return Date.now() - t; };
  if (o.prof) { await send('Profiler.enable'); await send('Profiler.setSamplingInterval', { interval: 500 }); await send('Profiler.start'); }
  const first = await open(); let second = null; if (o.reload) { await send('Page.navigate', { url: 'about:blank' }); second = await open(); }
  console.log(`card before: ${quiet ?? '?'} (% busy, MB, MHz, W); ready after ${first} ms${second === null ? '' : `, again after ${second} ms`}; ${await ev("(()=>{const g=game.stage.renderer.getContext();return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)+' '+g.drawingBufferWidth+'x'+g.drawingBufferHeight+', programs '+game.stage.renderer.info.programs.length+', '+navigator.userAgent.match(/Chrome\\S+/)})()")}`);
  if (o.prof) { // where the processor's time went while it loaded: by function, with everything it calls
    const { profile: p } = await send('Profiler.stop'), by = new Map(p.nodes.map((n) => [n.id, n])), own = new Map(), up = new Map(), self = {}, all = {}; for (const n of p.nodes) for (const c of n.children ?? []) up.set(c, n.id);
    p.samples.forEach((q, i) => own.set(q, (own.get(q) ?? 0) + p.timeDeltas[i] / 1000)); const name = (n) => `${n.callFrame.functionName || '(unnamed)'}@${n.callFrame.url.split('/').pop().slice(0, 12)}:${n.callFrame.lineNumber}:${n.callFrame.columnNumber}`;
    for (const [q, ms] of own) { const n = by.get(q); self[name(n)] = (self[name(n)] ?? 0) + ms; const seen = new Set(); for (let k = q; k !== undefined; k = up.get(k)) { const w = name(by.get(k)); if (!seen.has(w)) { seen.add(w); all[w] = (all[w] ?? 0) + ms; } } }
    const top = (t, n) => Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${Math.round(v)} ${k}`).join('\n  '); console.log(`own time, ms:\n  ${top(self, 22)}\nwith what it calls, ms:\n  ${top(all, 60)}`);
  }
  const heap = await send('Runtime.getHeapUsage'); console.log('heap:', Object.entries(heap).map(([k, v]) => `${k} ${Math.round(v / 1048576)} MB`).join(', '));
  if (o.trace) await send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordAsMuchAsPossible', includedCategories: ['v8', 'disabled-by-default-v8.gc', 'devtools.timeline'] } }, null);
  let peak = 0; const watch = setInterval(() => { const c = card(); if (c) peak = Math.max(peak, c[1]); }, 4000);
  const out = script ? await ev(`(async () => { ${fs.readFileSync(script, 'utf8')} })()`) : null; clearInterval(watch); if (out?.text) console.log(out.text);
  if (o.trace) {
    await send('Tracing.end', {}, null); while (!traced.done) await sleep(200); const gc = traced.filter((e) => /^V8\.GC(Scavenger|FinalizeMC|IncrementalMarking$|_MC|_SCAVENGER$)|^(MinorGC|MajorGC)$/.test(e.name) && e.dur);
    const by = {}; for (const e of gc) { const q = (by[e.name] ??= [0, 0, 0]); q[0]++; q[1] += e.dur / 1000; q[2] = Math.max(q[2], e.dur / 1000); } console.log('garbage collection (times, total ms, longest ms):', JSON.stringify(Object.fromEntries(Object.entries(by).filter(([k]) => /M..orGC/.test(k)).map(([k, q]) => [k, q.map((v) => +v.toFixed(1))]))));
  }
  console.log(`card memory: ${quiet?.[1] ?? '?'} MB before, up to ${Math.max(peak, card()?.[1] ?? 0)} MB; ${served.length} files, ${Math.round(served.reduce((n, q) => n + q[1], 0) / 1024)} KB served`);
  if (o.json) fs.writeFileSync(o.json, JSON.stringify(out));
} catch (e) { console.log('FAILED', e.message); code = 1; }
if (errors.length) console.log(`console: ${errors.length}\n` + [...new Set(errors)].slice(0, 8).join('\n'));
try { await send('Browser.close', {}, null); } catch { /* gone already */ } server.close(); await sleep(1200); chrome.kill(); try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold it */ } process.exit(code);
