// The loading screen. It is part of the page itself, so it shows before the game has arrived.
const el = (id) => document.getElementById(id);
const box = el('load');
let shown = 0;

export const loading = {
  // `part` runs from 0 to 1 and never goes back
  set(part, text) {
    if (!box.isConnected) return;
    shown = Math.max(shown, Math.min(1, part));
    const pct = Math.round(shown * 100);
    el('load-bar').setAttribute('width', 2 + shown * 52); el('load-pct').textContent = `${pct}%`; box.setAttribute('aria-valuenow', pct);
    if (text) el('load-text').textContent = text;
  },
  // Say what comes next, and let the browser draw it before the work starts
  async step(part, text) {
    this.set(part, text);
    if (box.isConnected) await new Promise((next) => { const go = () => { clearTimeout(late); setTimeout(next); }, late = setTimeout(next, 120); requestAnimationFrame(go); }); // a hidden tab draws nothing, so do not wait for it
  },
  offerSkip(fn) { const b = el('load-skip'); if (b) { b.hidden = false; b.onclick = fn; } },
  done() { if (!box.isConnected || box.classList.contains('done')) return; this.set(1, 'Ready'); box.classList.add('done'); setTimeout(() => box.remove(), 700); },
};
