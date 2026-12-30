// Everything that goes wrong is noted here: with a short message for the player, once in the console however often it happens, and in a list the player can copy and
// pass on. Nothing is sent anywhere. main.js loads this before anything else. What fails before that is dealt with in index.html.
import { PROTOCOL } from './sim/constants.js';

const MOST = 30, LINES = 7, page = typeof document !== 'undefined'; // different faults kept, and lines of each one's stack
export const BUILD = (import.meta.env ?? {}).VITE_BUILD ?? 'development';
const plain = (v, n) => String(v ?? '').slice(0, n);

// quiet: for the list only, not worth telling the player
export class Faults {
  constructor({ now = () => performance.now(), log = (...a) => console.error(...a), tell = () => {} } = {}) { this.list = []; this.now = now; this.log = log; this.tell = tell; this.about = {}; this.starting = false; } // starting: main.js has got as far as looking after its own errors
  // Returns whether it is a new one. logged: the browser has written it in the console already
  report(where, err, { quiet = false, logged = false, about } = {}) {
    const name = plain(err?.name ?? 'Error', 60), message = plain(err?.message ?? (typeof err === 'string' ? err : 'unknown'), 400), t = Math.round(this.now() / 1000), key = `${where}|${name}|${message.replace(/\d+(\.\d+)?/g, '#')}`; // the same with another number in it is the same
    const had = this.list.find((f) => f.key === key); if (had) { had.n++; had.last = t; if (!quiet && had.quiet) { had.quiet = false; this.tell(had); } return false; }
    const f = { key, where, name, message, stack: plain(err?.stack, 4000).replace(`${name}: ${message}`, '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, LINES), n: 1, first: t, last: t, quiet, about };
    if (this.list.length >= MOST) this.list.splice(MOST / 2, 1); // the first ones tell most, the last ones are what is seen
    this.list.push(f); if (!logged) this.log(`[${where}]`, err, ...(about ? [about] : [])); if (!quiet) this.tell(f); return true;
  }
  get seen() { return this.list.some((f) => !f.quiet); } // is there anything the player has been told about?
  text() {
    const lines = [`Sub Game, build ${BUILD}, protocol ${PROTOCOL}`, ...Object.entries(this.about).map(([k, v]) => `${k}: ${typeof v === 'function' ? v() : v}`)]; if (!this.list.length) lines.push('No errors.');
    for (const f of this.list) lines.push('', `[${f.where}] ${f.name}: ${f.message}${f.n > 1 ? ` (${f.n} times)` : ''}, ${f.first} s${f.n > 1 ? ` to ${f.last} s` : ''} after the page opened`, ...(f.about ? [JSON.stringify(f.about)] : []), ...f.stack.map((l) => `    ${l}`)); return lines.join('\n');
  }
}
export const faults = new Faults();
// For something the game can do without: `.catch(missing('Fish'))`
export const missing = (what) => (err) => { faults.report('Missing file', Object.assign(new Error(`${what}: ${err?.message ?? err}`), { name: err?.name ?? 'Error', stack: err?.stack }), { quiet: true }); faults.incomplete = true; };

// ---- what the player reads ---------------------------------------------------
export const COPY = '<button type="button" class="quiet details-copy" data-details>Copy error details</button>';
export const STOPPED = 'The game stopped because of an error. Reload the page to go on.';
export const BROKEN = 'The match was stopped because of an error in the game, so nobody wins it. You can start another one.';
const FILES = 'Part of the game could not be downloaded. Check your internet connection, then reload the page.', GRAPHICS = 'This game needs WebGL 2, and your browser could not start it. Turn on hardware acceleration in your browser settings, or try Chrome, Edge or Firefox.';
const OTHER = 'The game could not start because of an error. Reload the page. If that does not help, try another browser.';
// Why did it not start? graphics(): does the browser have what the pictures need? It is only asked once something has failed
export function whyNot(err, graphics) { if (!graphics()) return ['Graphics', GRAPHICS]; return /\bfetch|importing a module|load failed|network|responded with/i.test(`${err?.name} ${err?.message}`) ? ['Download', FILES] : ['Start', OTHER]; }
export const hasWebGL = () => { try { const gl = document.createElement('canvas').getContext('webgl2'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; } };

if (page) {
  document.documentElement.dataset.running = '1'; // index.html leaves the rest to us
  Object.assign(faults.about, { Browser: navigator.userAgent, Window: () => `${innerWidth}x${innerHeight} at ${devicePixelRatio}` });
  // The browser writes the first of each kind in the console by itself, with its place. The same again is only counted
  addEventListener('error', (e) => { if (e.error || e.message) { if (!faults.report('Page', e.error ?? { message: `${e.message} (${e.filename}:${e.lineno})` }, { logged: true })) e.preventDefault(); if (!faults.starting) window.cannotStart?.(OTHER, COPY); } });
  addEventListener('unhandledrejection', (e) => { if (!faults.report('Promise', e.reason, { logged: true })) e.preventDefault(); });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest?.('[data-details]'); if (!b) return; const text = faults.text();
    try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { // not allowed here: then to be copied by hand
      if (b.nextElementSibling?.matches('textarea')) return; const box = Object.assign(document.createElement('textarea'), { value: text, readOnly: true, className: 'details', rows: 8 }); b.after(box); box.select(); }
  });
}
