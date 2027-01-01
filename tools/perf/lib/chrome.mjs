// A hidden Chrome for measuring: starts it, opens pages in it, runs scripts there and reads its own counters. Used by everything in tools/perf and by
// tools/assess/drive.mjs. It never takes the mouse (pointer lock is stubbed before a page loads), never gets the focus, and cleans up after itself.
// Another Chrome than the usual one: CHROME=<path>
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff': 'font/woff', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.map': 'application/json' };
const PLACES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', // the same engine, and on every Windows computer
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/opt/pw-browsers/chromium_headless_shell', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

export function findChrome() {
  const exe = process.env.CHROME ?? PLACES.find((p) => fs.existsSync(p));
  if (!exe) throw new Error('No Chrome found. Install Google Chrome, or set CHROME to the path of one.');
  return exe;
}
const hasCard = () => { try { return fs.readdirSync('/dev/dri').some((f) => f.startsWith('render')); } catch { return false; } };
// No graphics card at all: the browser has to draw on the processor, and says so
export const noCard = () => process.platform === 'linux' && !hasCard();

// Hands out a built game the way GitHub Pages does: files may be kept for ten minutes. `gzip: true` also packs text the way Pages does
export async function serve(dir, { cache = 600 } = {}) {
  const root = path.resolve(dir), served = [];
  if (!fs.existsSync(path.join(root, 'index.html'))) throw new Error(`No built game in ${root}. Run npm run build first.`);
  const server = http.createServer((q, r) => {
    let file = path.join(root, decodeURIComponent(q.url.split(/[?#]/)[0]));
    if (file.endsWith(path.sep)) file += 'index.html';
    if (!file.startsWith(root)) { r.writeHead(403).end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { r.writeHead(404).end(); return; }
      r.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'cache-control': `max-age=${cache}`, 'content-length': data.length });
      r.end(data); served.push({ file: path.relative(root, file), bytes: data.length });
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}/`, served, close: () => { server.closeAllConnections?.(); server.close(); } };
}

// What the graphics card is doing, from the driver's own tool. Nothing for cards of other makers
export function card() {
  try {
    const out = execFileSync('nvidia-smi', ['--query-gpu=name,driver_version,utilization.gpu,memory.used,memory.total,clocks.gr,power.draw', '--format=csv,noheader,nounits'], { stdio: ['ignore', 'pipe', 'ignore'] });
    const [name, driver, ...n] = out.toString().trim().split('\n')[0].split(', '), [busy, usedMB, totalMB, mhz, watts] = n.map(Number);
    return { name, driver, busy, usedMB, totalMB, mhz, watts };
  } catch { return null; }
}

// uncapped: as many frames as the computer can draw, instead of the rate of a screen. profile: a folder to keep between two starts, for a second visit
// PERF_JS in the environment: more switches for V8, such as --log-deopt --no-logfile-per-isolate --logfile=C:/x/v8.log, which tells when and why fast code was thrown away
export async function openBrowser({ w = 1920, h = 1080, uncapped = false, profile = null, flags = [] } = {}) {
  const own = !profile, home = profile ?? fs.mkdtempSync(path.join(os.tmpdir(), 'subperf-')), soft = noCard();
  const angle = soft ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ozone-platform=headless'] : process.platform === 'win32' ? ['--use-angle=d3d11'] : [];
  const started = Date.now(), child = spawn(findChrome(), [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--no-first-run', '--mute-audio', '--ignore-gpu-blocklist', '--enable-gpu',
    '--enable-precise-memory-info', `--js-flags=--expose-gc${process.env.PERF_JS ? ` ${process.env.PERF_JS}` : ''}`, `--window-size=${w},${h}`, '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', ...angle, ...(process.getuid?.() === 0 || process.env.PERF_JS ? ['--no-sandbox'] : []),
    ...(uncapped ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []), ...flags, ...(process.env.PERF_FLAGS?.split(' ') ?? []),
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((ok, no) => {
    let said = ''; const late = setTimeout(() => no(new Error(`Chrome did not start:\n${said.slice(-800)}`)), 30_000);
    child.stderr.on('data', (d) => { said += d; const m = said.match(/ws:\/\/\S+/); if (m) { clearTimeout(late); ok(m[0]); } });
    child.on('exit', (c) => { clearTimeout(late); no(new Error(`Chrome ended by itself (${c}):\n${said.slice(-800)}`)); });
  }).catch((e) => { child.kill(); throw e; });
  const ws = new WebSocket(address); await new Promise((r, no) => { ws.onopen = r; ws.onerror = () => no(new Error('Chrome does not answer')); });
  let id = 0; const calls = new Map(), hears = new Map(); let open = true;
  const send = (method, params = {}, session) => new Promise((ok, no) => {
    if (!open) { no(new Error('The browser is closed')); return; }
    const n = ++id; calls.set(n, [ok, no, session]); ws.send(JSON.stringify({ id: n, method, params, ...(session && { sessionId: session }) }));
  });
  ws.onclose = () => { open = false; for (const [, no] of calls.values()) no(new Error('The browser is gone')); calls.clear(); };
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const c = calls.get(m.id); calls.delete(m.id); if (m.error) c?.[1](new Error(m.error.message)); else c?.[0](m.result); return; }
    if (m.method === 'Inspector.targetCrashed') for (const [n, c] of calls) if (c[2] === m.sessionId) { calls.delete(n); c[1](new Error('The page crashed, most likely because the computer ran out of memory')); } // it would never answer
    for (const f of hears.get(m.sessionId ?? '') ?? []) f(m.method, m.params);
  };
  const hear = (session, f) => { const k = session ?? ''; if (!hears.has(k)) hears.set(k, []); hears.get(k).push(f); };
  const stop = async () => {
    try { await Promise.race([send('Browser.close'), sleep(3000)]); } catch { /* gone already */ }
    for (let i = 0; i < 30 && child.exitCode === null; i++) await sleep(100);
    child.kill(); process.off('SIGINT', cut); process.off('SIGTERM', cut);
    if (own) for (let i = 0; i < 5; i++) { try { fs.rmSync(home, { recursive: true, force: true }); break; } catch { await sleep(400); } }
  };
  const cut = () => { child.kill(); process.exit(130); }; process.once('SIGINT', cut); process.once('SIGTERM', cut);

  // `init`: scripts that run in the page before anything of its own. log(...) in the page prints here
  async function page({ width = w, height = h, dpr = 1, init = [], opts = {}, say = console.log } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId: S } = await send('Target.attachToTarget', { targetId, flatten: true });
    const problems = [], workers = [], tell = (method, params) => send(method, params, S), note = (s) => { if (!problems.includes(s)) problems.push(s); };
    hear(S, (method, p) => {
      if (method === 'Runtime.exceptionThrown') note((p.exceptionDetails.exception?.description ?? p.exceptionDetails.text).slice(0, 600));
      if (method === 'Target.attachedToTarget') workers.push({ session: p.sessionId, url: p.targetInfo.url, type: p.targetInfo.type });
      if (method !== 'Runtime.consoleAPICalled') return;
      const text = p.args.map((a) => a.value ?? a.description).join(' ');
      if (text.startsWith('LOG ')) say(text.slice(4)); else if (p.type === 'error') note(text.slice(0, 600));
    });
    await tell('Inspector.enable'); await tell('Page.enable'); await tell('Runtime.enable'); await tell('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
    await tell('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });
    const quiet = `Element.prototype.requestPointerLock = () => Promise.resolve(); document.exitPointerLock = () => {}; Element.prototype.requestFullscreen = () => Promise.resolve();
      window.log = (...a) => console.log('LOG ' + a.join(' ')); window.opts = ${JSON.stringify(opts)};`;
    for (const source of [quiet, ...init]) await tell('Page.addScriptToEvaluateOnNewDocument', { source });
    const ev = async (expression) => {
      const r = await tell('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value;
    };
    return {
      ev, send: tell, problems, workers, session: S, hear: (f) => hear(S, f), worker: (s, method, params) => send(method, params, s),
      run: (body, o) => ev(`(async () => { ${o ? `Object.assign(window.opts, ${JSON.stringify(o)});` : ''} ${body} })()`), // a script file as the body of a function, as in tools/assess
      async go(url, ready, { timeout = 180_000, every = 30 } = {}) { const t = Date.now(); await tell('Page.navigate', { url }); if (ready) await this.until(ready, { timeout, every }); return Date.now() - t; },
      async until(test, { timeout = 60_000, every = 50 } = {}) {
        const t = Date.now(); while (!(await ev(`!!(${test})`).catch(() => false))) { if (Date.now() - t > timeout) throw new Error(`Waited ${timeout / 1000} s in vain for: ${test}${problems.length ? `\n${problems.join('\n')}` : ''}`); await sleep(every); }
        return Date.now() - t;
      },
      close: () => send('Target.closeTarget', { targetId }).catch(() => {}),
    };
  }
  return { page, send, hear, close: stop, software: soft, started, version: (await send('Browser.getVersion')).product, home };
}
