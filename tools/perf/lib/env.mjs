// What was measured, on what, and whether two measurements may be compared at all.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { card } from './chrome.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const git = (root, ...a) => { const r = spawnSync('git', a, { cwd: root, encoding: 'utf8' }); return r.status === 0 ? r.stdout.trim() : null; };
// A copy for another computer (portable.mjs) has no git with it, but a note of what it was made from
export const noted = (root) => { try { return JSON.parse(fs.readFileSync(path.join(root, 'ready/version.json'), 'utf8')); } catch { return null; } };
export function version(root) { const note = noted(root); if (note) return note; const commit = git(root, 'rev-parse', '--short=12', 'HEAD'), state = git(root, 'status', '--porcelain', '--', 'src', 'index.html', 'package-lock.json', 'vite.config.js'); return { commit: commit ?? 'unknown', branch: git(root, 'rev-parse', '--abbrev-ref', 'HEAD'), subject: git(root, 'log', '-1', '--format=%s'), changed: state !== '' }; } // git cannot say: then it counts as changed

// hardware: a real graphics card. software: drawn by the processor, times mean nothing. virtual: a card shared with other computers, times mean little
export function classOf(renderer) {
  if (!renderer) return 'none'; if (/swiftshader|llvmpipe|softpipe|basic render|software|warp/i.test(renderer)) return 'software';
  return /virgl|vmware|parallels|virtualbox|svga3d|grid|citrix/i.test(renderer) ? 'virtual' : 'hardware';
}
export function machine() { const c = os.cpus(); return { os: `${os.type()} ${os.release()}`, platform: process.platform, cpu: c[0]?.model.trim() ?? 'unknown', cores: c.length, memoryGB: Math.round(os.totalmem() / 2 ** 30), node: process.version, card: card() }; }
// Everything else that uses the computer spoils a measurement of time: asked before each one
export async function quiet() {
  const load = () => os.cpus().map((c) => c.times).reduce((q, t) => { q.idle += t.idle; q.all += t.idle + t.user + t.sys + t.nice + t.irq; return q; }, { idle: 0, all: 0 }), a = load(); await new Promise((r) => setTimeout(r, 1500)); const b = load(), busy = 100 * (1 - (b.idle - a.idle) / Math.max(1, b.all - a.all)), g = card();
  return { cpuBusy: Math.round(busy), cardBusy: g?.busy ?? null, cardMB: g?.usedMB ?? null, ok: busy < 20 && (g?.busy ?? 0) < 15 };
}
// The page's side of it
export const askPage = `(() => { const g = game.stage.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return { renderer: e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER), api: g.getParameter(g.VERSION), browser: navigator.userAgent.match(/(Chrome|Firefox|Version)\\/[\\d.]+/)?.[0] ?? navigator.userAgent, screen: [innerWidth, innerHeight], dpr: devicePixelRatio, drawn: [g.drawingBufferWidth, g.drawingBufferHeight], quality: game.stage.quality, timer: !!g.getExtension('EXT_disjoint_timer_query_webgl2') }; })()`;

// The computer and the settings, in a word for a file name. Two results with the same word can be compared
const slug = (s) => s.toLowerCase().replace(/\(.*?\)|nvidia|geforce|amd|intel|angle|google|direct3d.*|vs_.*|\bcpu\b|@.*|\d+-core processor|processor/g, ' ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function placeOf(env) { const g = env.machine.card?.name ?? env.page?.renderer?.match(/ANGLE \([^,]+, ([^,(]+)/)?.[1] ?? env.page?.renderer ?? 'none', p = env.page; return [slug(env.machine.cpu), slug(g), p ? p.drawn.join('x') : '', p?.quality ?? ''].filter(Boolean).join('_'); }
// Why these two must not be compared by their times. An empty list: they may
export function apart(a, b) {
  const l = [], differ = (name, x, y) => { if (x !== undefined && y !== undefined && String(x) !== String(y)) l.push(`${name}: ${x} and ${y}`); };
  differ('processor', a.machine?.cpu, b.machine?.cpu); differ('graphics card', a.page?.renderer, b.page?.renderer); differ('kind of drawing', a.class, b.class); differ('resolution', a.page?.drawn?.join('x'), b.page?.drawn?.join('x')); differ('quality', a.page?.quality, b.page?.quality); differ('operating system', a.machine?.platform, b.machine?.platform); return l;
}
// Smaller things that may explain a difference
export function notes(a, b) { const l = [], add = (name, x, y) => { if (x && y && x !== y) l.push(`${name} ${x} and ${y}`); }; add('browser', a.page?.browser, b.page?.browser); add('driver', a.machine?.card?.driver, b.machine?.card?.driver); add('Node', a.machine?.node, b.machine?.node); return l; } // the approved counts have no browser: they hold on every computer
export const digest = (o) => crypto.createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 16);
export const read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
