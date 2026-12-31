// Plays the game with the next submarine in a real browser, step by step, for pictures, clips and checks:  node tools/boat/aboard.mjs <script.mjs> [folder] [--size 1280x720]
// The script: export default async ({ page, shoot, run, key, aboard }) => {}.  run(seconds) lets the match go on in steps of a thirtieth, drawing only the last one unless it films
import { createServer } from 'vite'; import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { launch, quietPage } from '../../.claude/skills/visual-design-and-quality/scripts/browser.mjs';
const args = process.argv.slice(2), script = args[0], out = args[1] && !args[1].startsWith('--') ? args[1] : '/tmp/aboard', [w, h] = (args.includes('--size') ? args[args.indexOf('--size') + 1] : '1280x720').split('x').map(Number), problems = [];
fs.mkdirSync(out, { recursive: true }); const server = await createServer({ server: { port: 5900 + Math.floor(Math.random() * 90), hmr: false, watch: null, host: '127.0.0.1' }, logLevel: 'error' }); await server.listen(); const browser = await launch();
try {
  const page = await quietPage(browser, problems, { viewport: { width: w, height: h } }), began = Date.now(), since = () => `${((Date.now() - began) / 1000).toFixed(0)} s`; page.on('pageerror', (e) => console.log('page error', e.stack?.slice(0, 500))); page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); });
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/?nextboat`); await page.waitForFunction(() => window.aboard && document.querySelector('#solo, #alone, main.menu button'), null, { timeout: 240000, polling: 300 }); console.log('ready', since());
  // The clock is ours from here on: performance.now goes on by the steps we make, and the page's own timers for the host run by it too
  await page.evaluate(() => { game.stage.setQuality('medium'); Object.defineProperty(document, 'pointerLockElement', { get: () => document.querySelector('#view'), configurable: true }); });
  const run = (s, { film = null, fps = 30 } = {}) => page.evaluate(async ([s]) => { const until = performance.now() + s * 1000; await new Promise((ok) => { const go = () => (performance.now() > until ? ok() : requestAnimationFrame(go)); go(); }); }, [s, film, fps]);
  const shoot = async (name) => { const url = await page.evaluate(() => { game.pauseLoop(); game.frame(performance.now()); const u = game.stage.renderer.domElement.toDataURL('image/jpeg', 0.92); game.stage.renderer.setAnimationLoop((t) => game.frame(t)); return u; }); fs.writeFileSync(path.join(out, `${name}.jpg`), Buffer.from(url.split(',')[1], 'base64')); console.log('picture', name, since()); };
  const screen = (name) => page.screenshot({ path: path.join(out, `${name}.jpg`), type: 'jpeg', quality: 90 }), key = async (code, ms = 60) => { await page.keyboard.down(code); await page.waitForTimeout(ms); await page.keyboard.up(code); };
  await (await import(pathToFileURL(path.resolve(script)).href)).default({ page, shoot, screen, run, key, out, since });
} finally { for (const p of new Set(problems)) console.log('problem', String(p).slice(0, 300)); await browser.close(); await server.close(); }
process.exit(0);
