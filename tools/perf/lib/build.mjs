// Versions of the game: takes one out of git and builds it, away from the working copy. Everything lies in .perf/, which git leaves alone.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { digest, git, ROOT } from './env.mjs';

export const HOME = path.join(ROOT, '.perf');
const must = (r, what) => { if (r.status !== 0) throw new Error(`${what} failed:\n${(r.stderr || r.stdout || r.error?.message || '').slice(-1500)}`); return r; };

// 'main' is the published one. Also any branch, commit, or a folder that holds the game
export function versionOf(ref = null) {
  if (!ref || ref === '.') return { root: ROOT, name: git(ROOT, 'rev-parse', '--abbrev-ref', 'HEAD') ?? 'here', commit: git(ROOT, 'rev-parse', '--short=12', 'HEAD'), here: true };
  if (/[\\/]/.test(ref) && fs.existsSync(path.join(ref, 'src/main.js'))) return { root: path.resolve(ref), name: path.basename(ref), commit: git(ref, 'rev-parse', '--short=12', 'HEAD') ?? 'folder' };
  if (ref === 'main') { spawnSync('git', ['fetch', '-q', 'origin', 'main'], { cwd: ROOT, timeout: 30_000 }); ref = git(ROOT, 'rev-parse', '--verify', '-q', 'origin/main') ? 'origin/main' : 'main'; }
  const commit = git(ROOT, 'rev-parse', '--short=12', '--verify', `${ref}^{commit}`); if (!commit) throw new Error(`No version called ${ref}. Give a branch, a commit or a folder`);
  const root = path.join(HOME, 'versions', commit); if (!fs.existsSync(path.join(root, 'index.html'))) {
    const part = `${root}-${process.pid}`, tar = `${part}.tar`; fs.mkdirSync(part, { recursive: true }); must(spawnSync('git', ['archive', '--format=tar', '-o', tar, commit], { cwd: ROOT, encoding: 'utf8' }), 'Taking it out of git');
    must(spawnSync('tar', ['-xf', path.basename(tar), '-C', path.basename(part)], { cwd: path.dirname(part), encoding: 'utf8' }), 'Unpacking it'); fs.rmSync(tar);
    // Its own libraries, if they are not the ones that are here already (those are found by themselves, further up)
    const lock = (d) => { try { return fs.readFileSync(path.join(d, 'package-lock.json'), 'utf8').replace(/\r/g, ''); } catch { return ''; } }; if (lock(part) !== lock(ROOT)) must(spawnSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: part, encoding: 'utf8', shell: process.platform === 'win32' }), 'Installing its libraries');
    try { fs.renameSync(part, root); } catch (e) { if (!fs.existsSync(path.join(root, 'index.html'))) throw e; fs.rmSync(part, { recursive: true, force: true }); } // somebody else was quicker
  } return { root, name: ref.replace(/^origin\//, ''), commit };
}

// kind: 'public' as players get it, 'dev' with the viewer and the panel for developers, 'read' with names and a map back to the source, for the profiler, 'net' with a broker on this computer
const KINDS = { public: {}, dev: { env: { VITE_DEBUG: '1' } }, named: { env: { VITE_DEBUG: '1' }, more: ['--minify', 'false'] }, read: { more: ['--minify', 'false', '--sourcemap'] }, net: { env: { VITE_PEER_HOST: 'localhost', VITE_PEER_PORT: '9077', VITE_PEER_SECURE: 'false' } } };
// What a version is made of, so that nothing is built twice and a build that is in use is never overwritten
function stateOf(version) {
  if (!version.here && version.commit && version.root.startsWith(HOME)) return version.commit; const l = [], walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else { const s = fs.statSync(p); l.push(`${p} ${s.size} ${s.mtimeMs}`); } } };
  for (const d of ['src', 'public']) if (fs.existsSync(path.join(version.root, d))) walk(path.join(version.root, d)); for (const f of ['index.html', 'vite.config.js', 'package-lock.json']) if (fs.existsSync(path.join(version.root, f))) l.push(`${f} ${fs.statSync(path.join(version.root, f)).mtimeMs}`); return `${version.here ? 'here' : version.name}-${digest(l)}`;
}
export function buildOf(version, kind = 'public') {
  const ready = path.join(version.root, 'ready', kind); if (fs.existsSync(ready)) return ready; // in a copy for another computer the game is built already (portable.mjs)
  const out = path.join(HOME, 'builds', `${stateOf(version)}-${kind}`), done = path.join(out, '.built'); if (fs.existsSync(done)) { fs.utimesSync(done, new Date(), new Date()); return out; } const { env = {}, more = [] } = KINDS[kind];
  const own = path.join(version.root, 'node_modules/vite/bin/vite.js'), vite = fs.existsSync(own) ? own : path.join(ROOT, 'node_modules/vite/bin/vite.js'); if (!fs.existsSync(vite)) throw new Error('Nothing is installed yet. Run npm ci first');
  const clean = { ...process.env }; for (const k of Object.keys(clean)) if (k.startsWith('VITE_')) delete clean[k]; let r = null;
  for (let i = 0; i < 60; i++) { r = spawnSync(process.execPath, [vite, 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'warn', ...more], { cwd: version.root, env: { ...clean, ...env }, encoding: 'utf8' }); if (r.status === 0 || !/another Vite build/i.test(r.stderr + r.stdout)) break; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000); } // somebody else is building at this moment
  must(r, 'Building the game'); fs.writeFileSync(done, ''); tidy(); return out;
}
// Old builds go after a week, and versions that nobody has built from for a month
function tidy() { const old = (d, days, f) => { try { for (const n of fs.readdirSync(path.join(HOME, d))) { const p = path.join(HOME, d, n), t = fs.statSync(f && fs.existsSync(path.join(p, f)) ? path.join(p, f) : p).mtimeMs; if (Date.now() - t > days * 864e5) fs.rmSync(p, { recursive: true, force: true }); } } catch { /* nothing there yet */ } }; old('builds', 7, '.built'); old('versions', 30); }
