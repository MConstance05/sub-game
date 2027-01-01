// A browser for the tools that take pictures. It never shows a window and never takes the mouse
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..'), need = createRequire(path.join(ROOT, 'package.json'));
async function chromium() {
  const homes = [need, createRequire(import.meta.url)]; if (process.env.PLAYWRIGHT_DIR) homes.unshift(createRequire(path.join(process.env.PLAYWRIGHT_DIR, 'x.js')));
  for (let d = ROOT; d !== path.dirname(d); d = path.dirname(d)) homes.push(createRequire(path.join(d, 'tools', 'browser', 'x.js'))); // kept beside the repository, for all its worktrees
  const all = (homes) => homes.flatMap((r) => ['playwright', 'playwright-core'].map((m) => { try { return r.resolve(m); } catch { return null; } })).filter(Boolean); let l = all(homes);
  if (!l.length) { const g = spawnSync('npm', ['root', '-g'], { encoding: 'utf8', shell: process.platform === 'win32' }).stdout?.trim(); if (g) l = all([createRequire(path.join(g, 'x.js'))]); }
  for (const f of l) try { const p = await import(pathToFileURL(f).href); return p.chromium ?? p.default.chromium; } catch { /* the next place */ }
  throw new Error('No Playwright found. Install it outside the repository (npm i -g playwright-core) or set PLAYWRIGHT_DIR to the node_modules that has it. Do not add it to package.json.');
}
export async function launch({ software = false } = {}) { // software: without the graphics card, when somebody else has it
  const cr = await chromium(), soft = software || (process.platform === 'linux' && !fs.existsSync('/dev/dri')), base = { headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', ...(soft ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])] }, errors = [];
  for (const o of [{}, { executablePath: '/opt/pw-browsers/chromium' }, { channel: 'chrome' }, { channel: 'msedge' }]) { if (o.executablePath && !fs.existsSync(o.executablePath)) continue; try { return await cr.launch({ ...base, ...o }); } catch (e) { errors.push(e.message.split('\n')[0]); } }
  throw new Error(`No browser could be started:\n${errors.join('\n')}`);
}
// A page that leaves the mouse of whoever sits at this computer alone. problems: a list that errors on the page are added to
export async function quietPage(browser, problems, o = {}) {
  const page = await browser.newPage({ deviceScaleFactor: 1, ...o }), note = (s) => { if (!problems.includes(s)) problems.push(s); }; page.on('console', (m) => { if (m.type() === 'error') note(m.text().slice(0, 600)); }); page.on('pageerror', (e) => note(`${e.message}`.slice(0, 600)));
  await page.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.resolve(); document.exitPointerLock = () => {}; }); return page;
}
// A version of the game from git, unpacked outside the repository
export function unpack(ref, work) {
  const git = (...a) => { const r = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }); if (r.status) throw new Error(r.stderr || `git ${a[0]} failed`); return r.stdout.trim(); }, sha = git('rev-parse', '--short=12', '--verify', `${ref}^{commit}`), from = path.join(work, `src-${sha}`);
  if (!fs.existsSync(path.join(from, 'index.html'))) { // under a name of its own until it is whole, because somebody else may be unpacking the same version
    fs.mkdirSync(work, { recursive: true }); const own = `${sha}-${process.pid}`, tar = path.join(work, `${own}.tar`), part = path.join(work, `part-${own}`); fs.mkdirSync(part, { recursive: true }); git('archive', '--format=tar', '-o', tar, sha);
    if (spawnSync('tar', ['-xf', path.basename(tar), '-C', path.basename(part)], { cwd: work, stdio: 'inherit' }).status) throw new Error('Could not unpack that version'); fs.rmSync(tar);
    try { fs.renameSync(part, from); } catch (e) { if (!fs.existsSync(path.join(from, 'index.html'))) throw e; fs.rmSync(part, { recursive: true, force: true }); }
  }
  const mods = path.join(from, 'node_modules'); if (!fs.existsSync(mods)) try { fs.symlinkSync(path.join(ROOT, 'node_modules'), mods, 'junction'); } catch (e) { if (!fs.existsSync(mods)) throw e; } return from;
}
