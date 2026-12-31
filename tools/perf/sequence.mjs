// Several checks one after the other without anybody watching: node tools/perf/sequence.mjs tools/perf/plans/crews-elsewhere.json [minutes for everything]
// Each has a time it may take. What takes longer is stopped with the browsers it started, and the next one begins. Nothing here starts after the minutes are over.
// A step with "tool" runs that file instead of the checks, e.g. "tools/assess/whatif.mjs".
//   plan: [{ name, minutes, args: [what you would write after npm run perf --] }]     In the args, $NAME stands for the environment variable of that name
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), [file, all = '60'] = process.argv.slice(2), plan = JSON.parse(fs.readFileSync(file, 'utf8')), out = path.resolve('.perf/sequence'), end = Date.now() + Number(all) * 60_000; fs.mkdirSync(out, { recursive: true });
const args = (l) => l.map((a) => a.replace(/^\$(\w+)$/, (_, n) => { if (!process.env[n]) throw new Error(`Set ${n} first`); return process.env[n]; })); for (const p of plan) args(p.args); // a missing one is noticed before anything runs
const stop = (child) => (process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']) : (() => { try { process.kill(-child.pid, 'SIGTERM'); } catch { /* already gone */ } })());
let now = null; for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { if (now) stop(now); process.exit(1); });
const rows = []; for (const p of plan) {
  const left = Math.min(p.minutes * 60_000, end - Date.now()), t = Date.now(); if (left < 60_000) { rows.push([p.name, 'left out: no time']); continue; }
  const log = fs.openSync(path.join(out, `${p.name}.log`), 'w'), json = path.join(out, `${p.name}.json`); fs.rmSync(json, { force: true }); console.log(`${new Date().toLocaleTimeString()} ${p.name} (at most ${Math.ceil(left / 60_000)} minutes)`);
  const code = await new Promise((ok) => { const c = now = spawn(process.execPath, [p.tool ? path.resolve(here, '../..', p.tool) : path.join(here, 'cli.mjs'), ...args(p.args), '--json', json], { stdio: ['ignore', log, log], detached: process.platform !== 'win32' }), timer = setTimeout(() => { late = true; stop(c); }, left); let late = false; c.on('exit', (n) => { clearTimeout(timer); ok(late ? 'stopped: too long' : n); }); }); now = null; fs.closeSync(log);
  rows.push([p.name, typeof code === 'string' ? code : fs.existsSync(json) ? (code === 2 ? 'done, but some of it failed' : 'done') : `failed (${code})`, `${((Date.now() - t) / 60_000).toFixed(1)} minutes`]); console.log(`  ${rows.at(-1).slice(1).join(', ')}`);
}
console.log(`\nTIMED RUNS ARE OVER\n${rows.map((r) => r.join('  ')).join('\n')}\nNumbers and logs: ${out}`);
