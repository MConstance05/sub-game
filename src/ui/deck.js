// The submarine from above, over the map: every missile hatch and what is in it. Blue-green is loaded, amber getting ready with a ring
// that closes at launch, red has gone. While the cursor is free the silos can be clicked. All places are in the drawing's own units
import { symbol } from './icons.js';
import { loadedIn } from '../sim/losses.js';
import { USUAL } from '../boats/index.js';
import { CRUISE, AIRDEFENCE, SILOS, COUNTERS } from '../sim/ports.js';

const W = 158, H = 530, C = 79;
const PORTS = [
  ...SILOS.map((_, i) => ({ k: 'n', i, x: C + (i % 2 ? 16 : -16), y: 221 + (i >> 1) * 23, r: 9.8 })),
  ...CRUISE.map((_, i) => ({ k: 'c', i, x: C + (i % 2 ? 9 : -9), y: 64 + (i >> 1) * 16, r: 5.4 })),
  ...AIRDEFENCE.map((_, i) => ({ k: 's', i, x: C + (i % 2 ? 28 : -28), y: 68 + (i >> 1) * 22, r: 4.4 })),
  ...COUNTERS.map((_, i) => ({ k: 'a', i, x: C + (i % 2 ? 6 : -6), y: 403 + (i >> 1) * 11, r: 3.6 })),
  ...Array.from({ length: 3 }, (_, i) => ({ k: 'r', i, x: C - 11 + i * 11, y: 443, r: 4.2 })),
];
const NAMES = { c: 'Cruise missile', s: 'Surface-to-air', a: 'Anti-missile', r: 'Canister load' };
const HULL = `<g transform="translate(4 0)"><path class="hull" d="M75 14C93 16 114 32 114 62V366C114 410 102 438 93 466L84 494H66L57 466C48 438 36 410 36 366V62C36 32 57 16 75 14Z"/><path class="hull" d="M59.3 473L34 484V494L64.7 490M90.7 473L116 484V494L85.3 490"/><path class="hull" d="M70 494H80V500H70Z"/><path class="hull" d="M75 160C82 160 84 172 84 180C84 192 79 203 75 206C71 203 66 192 66 180C66 172 68 160 75 160ZM66 176L46 180V186L66 184M84 176L104 180V186L84 184"/><path class="fine" d="M75 24V54M58 434.5H92V451.5H58Z"/></g>`;

export class Deck {
  constructor(root) {
    this.root = root; this.last = new Map(); this.hover = null;
    root.innerHTML = `<svg class="whole" viewBox="0 0 ${W} ${H}">${USUAL.above ?? HULL}<g class="x" data-hide="1"><rect x="130" y="0" width="28" height="28" fill="transparent"/><path d="M140 9L148 17M148 9L140 17"/></g>${PORTS.map((p) => `<g class="p" data-p="${p.k}${p.i}"></g>`).join('')}<text x="${C}" y="517" text-anchor="middle"><tspan></tspan><tspan dx="4"></tspan></text></svg><div class="shut" data-hide="1"><svg viewBox="8 1 14 27"><path class="hull" d="M15 4C18 6 19 9 19 12V20L17 25H13L11 20V12C11 9 12 6 15 4Z"/></svg><kbd>O</kbd>Show submarine</div>`;
    this.at = PORTS.map((p) => root.querySelector(`[data-p=${p.k}${p.i}]`)); this.words = [...root.querySelectorAll('tspan')];
    root.addEventListener('mouseover', (e) => { this.hover = e.target.closest('[data-p]')?.dataset.p ?? null; });
    root.addEventListener('mouseleave', () => { this.hover = null; });
  }

  // What is known of one port: loaded, prep, fired, lost (destroyed) or none
  state(p, me, bays, open) {
    if (me.xp?.includes(p.k === 'r' ? 'r0' : p.k + p.i)) return { st: 'lost' };
    if (p.k === 'n') {
      const c = me.si?.[p.i] ?? '.', b = bays.get(p.i), deep = c === 'd' || c === 'D';
      return { st: b ? 'prep' : c === '.' ? 'none' : c === 'n' || c === 'd' ? 'loaded' : 'fired', deep, open: open.has(p.i), ordered: !!(me.so & (1 << p.i)), left: b?.[0], done: b ? Math.max(0, Math.min(1, 1 - b[0] / b[6])) : 0 };
    }
    if (p.k === 'r') { this.loads = Math.max(this.loads ?? 0, me.rs); return { st: me.rs > p.i ? 'loaded' : p.i < this.loads ? 'fired' : 'none' }; }
    if (p.k === 'c' && me.ct) { const c = me.ct[p.i], kind = c.toLowerCase(), any = kind === 'h' ? me.hy : me.ms; return { st: c === '.' ? 'none' : c === kind && any > 0 ? 'loaded' : 'fired', fast: kind === 'h', open: me.pt?.includes(p.k + p.i) }; }
    // The hatches of a kind are used in turn: the next so many are loaded, those already used are not
    const [used, left, n] = { c: [me.hu?.[0], me.ms, CRUISE.length], s: [me.hu?.[1], me.sm, AIRDEFENCE.length], a: [me.hu?.[2], me.an, COUNTERS.length] }[p.k], lost = new Set(me.xp);
    return { st: loadedIn(p.k, used ?? 0, Math.min(left, n), lost).has(p.i) ? 'loaded' : p.i < used ? 'fired' : 'none', open: me.pt?.includes(p.k + p.i) };
  }

  update(me, off = []) {
    const bays = new Map([me.ip, ...(me.iq ?? [])].filter(Boolean).map((b) => [b[5], b])), open = new Set([me.bay, ...(me.bays ?? []), ...(me.hs ?? [])].filter((b) => b && b[1] > 0.15).map((b) => b[0]));
    const gone = { c: off.includes('missile') && off.includes('hyper'), r: off.includes('rockets'), a: off.includes('anti'), s: off.includes('sam') }; let next = null, over = null;
    PORTS.forEach((p, i) => {
      const q = this.state(p, me, bays, open), id = p.k + p.i; if (gone[p.k]) q.st = 'none';
      if (q.st === 'prep' && !(next?.left <= q.left)) next = q; if (id === this.hover) over = { ...q, p };
      const key = `${q.st}${q.deep || q.fast ? 1 : 0}${q.open ? 1 : 0}${Math.round((q.done ?? 0) * 200)}`; if (this.last.get(id) === key) return; this.last.set(id, key);
      const e = this.at[i]; e.setAttribute('class', `p ${q.st}${q.open ? ' open' : ''}${p.k === 'n' ? ' silo' : ''}`); e.innerHTML = this.draw(p, q);
    });
    const q = over ?? next, name = !q ? 'All ready' : !over ? (q.deep ? 'Deep SLBM' : 'SLBM') : over.p.k === 'n' ? (q.st === 'none' ? 'Empty silo' : `${q.deep ? 'Deep SLBM' : 'SLBM'} silo ${(over.p.i >> 1) + 1}`) : `${q.fast ? 'Hypersonic' : NAMES[over.p.k]} ${over.p.i + 1}`;
    const say = !q ? '' : q.st === 'lost' ? 'destroyed' : q.st === 'prep' ? `${Math.max(0, Math.ceil(q.left))} s` : q.open || q.ordered ? (q.open === q.ordered || q.ordered === undefined ? 'open' : q.ordered ? 'opening' : 'closing') : q.st === 'none' ? (over.p.k === 'n' ? '' : 'none') : q.st;
    this.write(0, q || this.any() ? name : 'None left'); this.write(1, say, q?.st === 'prep' ? 'am' : q?.st === 'fired' || q?.st === 'lost' ? 'rd' : '');
  }
  clear() { this.loads = 0; } // a new round
  any() { return PORTS.some((p) => (this.last.get(p.k + p.i) ?? '').startsWith('loaded')); }
  write(i, text, cls = '') { const e = this.words[i], key = text + cls; if (this.last.get(e) === key) return; this.last.set(e, key); e.textContent = text; e.setAttribute('class', cls); }
  draw({ k, x, y, r }, { st, deep, open, done, fast }) {
    let s = k === 'c' ? `<rect class="b" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" rx="1"/>${fast ? `<path class="h" d="M${x - 2.1} ${y - 3}V${y + 3}M${x + 2.1} ${y - 3}V${y + 3}M${x - 2.1} ${y}H${x + 2.1}"/>` : ''}` : `<circle class="b" cx="${x}" cy="${y}" r="${r}"/>`;
    if (st === 'lost') { const c = r * 1.05; s += `<path class="cross" d="M${x - c} ${y - c}L${x + c} ${y + c}M${x + c} ${y - c}L${x - c} ${y + c}"/>`; }
    if (k !== 'n') return s;
    if (st !== 'none' && st !== 'lost') s += symbol(x, y, r, deep);
    if (st === 'prep') { const a = Math.min(0.9999, done) * 2 * Math.PI; s += `<path class="ring" d="M${x} ${y - r}A${r} ${r} 0 ${done > 0.5 ? 1 : 0} 1 ${x + r * Math.sin(a)} ${y - r * Math.cos(a)}"/>`; }
    if (open) { const at = x + (x < C ? -1 : 1) * (r + 3.4); s += `<path class="lid" d="M${at} ${y - r * 0.75}V${y + r * 0.75}"/>`; }
    return `<rect x="${x - 11.4}" y="${y - 11.4}" width="22.8" height="22.8" fill="transparent"/>${s}`;
  }
}
