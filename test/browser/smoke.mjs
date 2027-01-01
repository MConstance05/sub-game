// Plays the built game once in a real browser, the way a player does, with keys and clicks only: load, menu, a match alone, steer, dive, a torpedo, a hypersonic missile, the map,
// back to the menu, a second match, a match that ends with an error, a window that changes its size while loading, and a start without files. Fails if a step doesn't work, a file is missing, or anything is written as an error.
//   npm run smoke                  builds the game first
//   npm run smoke -- --dist dist   a built game that is there already
//   --out <folder>                 where the pictures and summary.md go (.perf/smoke). CHROME=<path> for another browser
// It needs no graphics card and says nothing about speed. Not part of `npm test`: a browser and a few minutes are needed.
import fs from 'node:fs';
import path from 'node:path';
import { openBrowser, serve, sleep } from '../../tools/perf/lib/chrome.mjs';
import { buildOf, versionOf, HOME } from '../../tools/perf/lib/build.mjs';
import { Filler } from '../../src/net/slim.js';
import { START } from '../../src/sim/rules.js';

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : null; };
const out = path.resolve(arg('out') ?? path.join(HOME, 'smoke')), dist = arg('dist') ?? buildOf(versionOf(null), 'public'), SLOW = 240_000; /* a computer without a graphics card draws about one picture a second, and those of GitHub fewer still */ fs.mkdirSync(out, { recursive: true });
// Practice on calm sea without anybody who shoots, so that every run is the same, and with as many hypersonic missiles as you like
const SETTINGS = { name: 'Smoke', quality: 'low', volume: 0, solo: { watch: false, map: 'medium', layout: 'open', wins: 1, custom: { ...START, ends: false, bots: [], warships: 0, cargo: 0, full: true, loadout: { hyper: -1 } } } };
// Listens in on what goes to the worker that runs the match, and what comes back. The game itself is the public one, with nothing added
const LISTEN = `try { if (!localStorage.getItem('sub-game.settings')) localStorage.setItem('sub-game.settings', ${JSON.stringify(JSON.stringify(SETTINGS))}); } catch {}
  window.heard = []; window.said = []; window.hosts = []; window.Worker = class extends window.Worker { constructor(...a) { super(...a); window.hosts.push(this); this.addEventListener('message', ({ data: d }) => { if (d.to === 'local') window.heard.push(d.m); else if (d.fault) window.heard.push({ t: 'fault', ...d.fault }); }); } postMessage(m, ...r) { if (m.from === 'local') window.said.push(m.m); super.postMessage(m, ...r); } };`;

const steps = [], browser = await openBrowser({ w: 800, h: 450 }), site = await serve(dist); let failed = null;
async function open(more = []) {
  const p = await browser.page({ init: [LISTEN, ...more] }), missing = [], asked = new Map(); await p.send('Network.enable');
  p.hear((method, q) => { if (method === 'Network.requestWillBeSent') asked.set(q.requestId, q.request.url); if (method === 'Network.responseReceived' && q.response.status >= 400) missing.push(`${q.response.status} ${q.response.url}`); if (method === 'Network.loadingFailed' && !q.canceled) missing.push(`${q.errorText} ${asked.get(q.requestId)}`); });
  const fill = new Filler(); let snap = null; const got = [];
  // Everything that has arrived since the last time. Snapshots only hold what changed, and are filled up again as in the game
  const take = async () => { for (const m of await p.ev('window.heard.splice(0)')) { if (m.t === 'round') snap = null; if (m.t === 's') snap = fill.fill(m); else got.push(m); } return snap; };
  const mouse = async (x, y) => { for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await p.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 }); };
  const code = { Space: ' ', ControlLeft: 'Control', Escape: 'Escape', Enter: 'Enter' }, press = async (type, key, mod = 0) => p.send('Input.dispatchKeyEvent', { type, code: key, key: code[key] ?? key.replace(/^Key|^Digit/, '').toLowerCase(), modifiers: mod, windowsVirtualKeyCode: { ControlLeft: 17, Escape: 27, Enter: 13, Space: 32 }[key] ?? key.at(-1).charCodeAt(0) });
  return { ...p, until: (test, o) => p.until(test, { timeout: SLOW, ...o }), forget() { snap = null; got.length = 0; }, missing, got, take, get problems() { return p.problems; },
    click: async (sel) => { await p.until(`document.querySelector(${JSON.stringify(sel)})?.checkVisibility()`, { timeout: SLOW }); const [x, y] = await p.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; })()`); await mouse(x, y); }, mouse,
    down: (key, mod) => press('keyDown', key, mod), up: (key, mod) => press('keyUp', key, mod), async key(k, mod) { await press('keyDown', k, mod); await press('keyUp', k, mod); },
    async when(test, what, timeout = SLOW) { const t = Date.now(); for (;;) { const s = await take(); if (s?.me && test(s, s.me)) return s; if (Date.now() - t > timeout) throw new Error(`Waited in vain for ${what}. Last: ${JSON.stringify(s?.me)?.slice(0, 500)}`); await sleep(100); } },
    async news(test, what, timeout = SLOW) { const t = Date.now(); for (;;) { await take(); const m = got.find(test); if (m) return m; if (Date.now() - t > timeout) throw new Error(`Waited in vain for ${what}`); await sleep(100); } },
    async picture(name) { const { data } = await p.send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); fs.writeFileSync(path.join(out, `${name}.jpg`), Buffer.from(data, 'base64')); } };
}
async function step(name, f) { const t = Date.now(); try { await f(); steps.push([name, true, Date.now() - t]); console.log(`  ok   ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`); } catch (e) { steps.push([name, false, Date.now() - t, e.message]); console.log(`  FAIL ${name}: ${e.message}`); throw e; } }
const is = (yes, what) => { if (!yes) throw new Error(what); }, clean = (p) => { is(!p.problems.length, `written as an error:\n${p.problems.join('\n')}`); is(!p.missing.length, `not found:\n${p.missing.join('\n')}`); };
const text = (p) => p.ev('document.getElementById("screen").innerText'), playing = (s, me) => me.alive && s.now > 0;

let p;
try {
  p = await open(); const loaded = '(document.querySelector("#load.done") && document.querySelector("#alone")) || document.querySelector("#load.failed")';
  await step('The game loads and shows its menu', async () => { await p.go(`${site.url}${arg('address') ? `?${arg('address')}` : ''}`, loaded, { timeout: 480_000 }); is(!(await p.ev('!!document.querySelector("#load.failed")')), `it says: ${await p.ev('document.getElementById("load").innerText')}`); is(/Host a match/.test(await text(p)), 'the menu has no button to host'); clean(p); await p.picture('1-menu'); });
  const start = async () => { await p.ev('window.heard.splice(0), 0'); p.forget(); await p.click('#alone'); await p.click('#solo'); await p.when(playing, 'the match to begin'); await p.until('!document.getElementById("hud").hidden && document.getElementById("screen").hidden'); };
  await step('A match alone starts', start);
  await step('The submarine speeds up and turns', async () => {
    const a = await p.when(playing, 'a submarine'); await p.down('Space'); await p.key('KeyW'); await p.when((s, me) => me.v > a.me.v + 1 || me.v > 5, 'more speed'); await p.down('KeyD'); await p.when((s, me) => Math.abs(Math.atan2(Math.sin(me.h - a.me.h), Math.cos(me.h - a.me.h))) > 0.1, 'another heading'); await p.up('KeyD'); });
  await step('A torpedo leaves its tube', async () => { p.got.length = 0; await p.key('Digit1'); await p.news((m) => m.t === 'ev' && m.ev.e === 'launch', 'the launch'); await p.when((s) => s.tp?.some((q) => q.o), 'the torpedo in the water'); await p.picture('2-torpedo'); });
  await step('The map opens and closes', async () => { const large = 'document.querySelector("canvas.map").classList.contains("large")'; await p.key('KeyM'); await p.until(large); await sleep(500); await p.picture('3-map'); await p.key('KeyM'); await p.until(`!${large}`); });
  await step('Unlimited hypersonic missiles show as such, and one leaves', async () => {
    is((await p.when(playing, 'a submarine')).me.hy === -1, 'the match does not have them'); await p.until('document.querySelector("[data-w=hyper] em").textContent.includes("∞")'); await p.when((s, me) => me.y > -26, 'the depth to launch from'); await p.up('Space'); const { me } = await p.when((s, me) => me.mcd <= 0, 'the hatches to be ready'); await p.key('Digit2', 8); await p.until('document.querySelector("canvas.map").classList.contains("large")');
    const b = await p.ev('(() => { const r = document.querySelector("canvas.map").getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()'); await p.down('ControlLeft'); await p.mouse(b[0] + b[2] * (me.x > 0 ? 0.15 : 0.85), b[1] + b[3] * (me.z > 0 ? 0.15 : 0.85)); await p.until('window.said.some((m) => m.t === "act" && m.a === "hyper")', { timeout: SLOW }); await p.up('ControlLeft');
    await p.when((s, me) => me.hy === -1 && s.ml?.some((m) => m.hy || m.f !== undefined), 'the missile'); if (await p.ev('document.querySelector("canvas.map").classList.contains("large")')) await p.key('KeyM'); });
  await step('The submarine dives', async () => { const a = await p.when(playing, 'a submarine'); await p.down('KeyC'); await p.when((s, me) => me.y < a.me.y - 12, '12 m more depth'); await p.up('KeyC'); await p.picture('4-deep'); });
  await step('The match ends, and the menu is back', async () => { await p.key('Escape'); await p.click('#leave'); await p.until('document.querySelector("#alone")'); is(await p.ev('document.getElementById("hud").hidden'), 'the instruments are still there'); clean(p); await sleep(400); is((await p.ev('window.heard.splice(0), 0')) === 0); await sleep(500); is((await p.ev('window.heard.length')) === 0, 'the match still runs'); });
  await step('A second match starts and can be played', async () => { await start(); await p.key('Digit1'); await p.news((m) => m.t === 'ev' && m.ev.e === 'launch', 'the launch'); await p.picture('5-second'); clean(p); });

  // From here on errors are what is looked for
  await step('An error during play is told once, and can be copied', async () => {
    await p.ev('for (let i = 0; i < 50; i++) setTimeout(() => { throw new Error("made by the smoke test " + i); }); 0'); await p.until('/Something went wrong/.test(document.getElementById("hud").innerText)', { timeout: SLOW }); is((await p.ev('document.getElementById("hud").innerText.split("Something went wrong").length')) === 2, 'more than one note');
    is(p.problems.length === 1, `${p.problems.length} lines in the console`); await p.picture('6-error'); await p.when(playing, 'the match to go on'); await p.key('Escape'); await p.ev('navigator.clipboard.writeText = async (t) => { window.copied = t; }; 0'); await p.click('[data-details]'); await p.until('/made by the smoke test 0 \\(50 times\\)/.test(window.copied) && /build \\w+, protocol/.test(window.copied)'); });
  await step('A host that fails brings everybody back to the menu with a reason', async () => { await p.ev('window.hosts.at(-1).dispatchEvent(new ErrorEvent("error", { message: "made by the smoke test", cancelable: true })); 0'); await p.until('/stopped because of an error/.test(document.querySelector(".error")?.textContent)'); await p.picture('7-stopped'); });
  await p.close();
  const failing = async (name, init, url, words) => { const q = await open([init]); if (url) { await q.send('Network.setBlockedURLs', { urls: url }); await q.send('Network.setCacheDisabled', { cacheDisabled: true }); } await q.go(site.url, 'document.querySelector("#load.failed")', { timeout: SLOW }); const says = await q.ev('document.getElementById("load").innerText'); is(words.test(says), `it says: ${says}`); is(await q.ev('!!document.querySelector("#load button")'), 'no button to reload'); await q.picture(name); await q.close(); };
  await step('Without WebGL it says what to do', () => failing('8-no-webgl', 'const was = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/.test(k) ? null : was.call(this, k, ...a); };', null, /WebGL/));
  // The size changes as soon as the game listens for it, long before the ship is there, and then once more for real
  await step('The window may change its size while the game loads', async () => {
    const q = await open(["const was = window.addEventListener; window.addEventListener = function (k, ...a) { was.call(this, k, ...a); if (k === 'resize') setTimeout(() => { window.early = !document.querySelector('#load.done'); dispatchEvent(new Event('resize')); }); };"]);
    await q.go(site.url, 'window.early !== undefined', { timeout: SLOW }); is(await q.ev('window.early'), 'the game had loaded already'); await q.send('Emulation.setDeviceMetricsOverride', { width: 640, height: 480, deviceScaleFactor: 1, mobile: false });
    await q.until(loaded, { timeout: 480_000 }); is(!(await q.ev('!!document.querySelector("#load.failed")')), `it says: ${await q.ev('document.getElementById("load").innerText')}`);
    const k = await q.ev('(() => { const c = document.getElementById("view"); return c.width / c.height; })()'); is(Math.abs(k - 640 / 480) < 0.02, `the picture has the proportions ${k.toFixed(3)}`); clean(q); await q.close();
  });
  await step('Without its script it says so', () => failing('9-no-script', '', ['*index-*.js'], /could not be downloaded/));
} catch (e) { failed = e; await p?.picture('failed').catch(() => {}); }
const lines = ['### Browser test of the built game', '', failed ? '**It failed.** The pictures are in the artifact.' : 'All steps passed.', '', '| Step | Result | Seconds |', '| --- | --- | ---: |', ...steps.map(([n, ok, ms, why]) => `| ${n} | ${ok ? 'passed' : `**failed**: ${why.replace(/\|/g, '/').replace(/\n/g, '<br>').slice(0, 700)}`} | ${(ms / 1000).toFixed(1)} |`), ''];
if (p?.problems.length && failed) lines.push('Written as an error:', '```', ...p.problems, '```', ''); fs.writeFileSync(path.join(out, 'summary.md'), lines.join('\n'));
site.close(); await browser.close(); console.log(failed ? `Failed. Pictures: ${out}` : `All ${steps.length} steps passed. Pictures: ${out}`); process.exit(failed ? 1 : 0);
