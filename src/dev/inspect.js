// The model viewer for development: every model of the game, drawn by the game's own code. Open the game with #inspect at the end of the address
// (npm run inspect). It is only in builds made for development: main.js never asks for it in the public one, so nothing of it is there.
//
// By hand there is a panel. A program uses window.inspect, which is what look.mjs in the visual-design-and-quality skill does:
//   await inspect.ready; inspect.apply({ model: 'destroyer', view: 'stern' }); inspect.capture({ width: 1600, height: 900 })
import './inspect.css';
import { createRig } from './rig.js';
import { createPanel } from './panel.js';
import { drawOver } from './overlay.js';
import { read, write, defaults, PARAMS } from './params.js';
import { shotsFor } from './presets.js';
import { matchCamera } from './lens.js';
import { loadCrewman, loadCrewmanClose, crewCard } from '../view/crewman.js';
import { loadShapes } from '../view/crewshape.js';
import * as ground from '../view/ground.js';

let tell; export const ready = new Promise((ok) => { tell = ok; });
export async function start(game) {
  game.pauseLoop(); document.body.classList.add('inspecting'); document.body.classList.remove('guiding'); const { stage } = game, first = read(location.hash); if (first.wrong.length) console.warn(first.wrong.join('. '));
  await ground.bakeGround?.(stage.renderer); // the sea floor is painted while the game loads, which is skipped here
  if (!/[?&]unpacked\b/.test(location.search)) crewCard(stage.renderer);
  await Promise.all([loadCrewman().then(loadCrewmanClose), loadShapes()]).catch((e) => console.warn('No crew member', e)); // the game itself does not fetch them yet
  const rig = createRig(game), canvas = Object.assign(document.createElement('canvas'), { className: 'insp insp-over' }), side = Object.assign(document.createElement('div'), { className: 'insp insp-ref' }); document.body.append(canvas); let panel = null, dirty = true, auto = false;
  const now = { image: null, how: 'beside', alpha: 0.5, size: 1, x: 0, y: 0, turn: 0, flip: false }, url = () => `${location.origin}${location.pathname}#${write(rig.p)}`; let timer = 0;
  const reference = { now, async open(from) { const b = typeof from === 'string' ? await (await fetch(from)).blob() : from; now.image = await createImageBitmap(b); now.url = URL.createObjectURL(b); reference.set({}); return [now.image.width, now.image.height]; }, set(o) { Object.assign(now, o); if (now.image && now.how === 'beside' && rig.p.ui) { side.replaceChildren(Object.assign(new Image(), { src: now.url, alt: 'Reference picture' })); document.body.append(side); } else side.remove(); dirty = true; panel?.refresh(); } };
  const paint = (g, W, H, scale = rig.p.scale) => drawOver(g, W, H, { marks: rig.marks, scale, name: rig.entry.name, reference: now });
  function picture(width = innerWidth, height = innerHeight) { // the drawing is twice as fine as the picture where the quality allows, and made smaller here. In one go, so that nothing has to be kept on the card
    rig.draw(); const c = Object.assign(document.createElement('canvas'), { width, height }), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(stage.renderer.domElement, 0, 0, width, height); paint(g, width, height); return c;
  }
  function screen() { const W = innerWidth * devicePixelRatio, H = innerHeight * devicePixelRatio; if (canvas.width !== Math.round(W) || canvas.height !== Math.round(H)) { canvas.width = W; canvas.height = H; } const g = canvas.getContext('2d'); g.clearRect(0, 0, W, H); paint(g, canvas.width, canvas.height); }
  const save = () => { clearTimeout(timer); timer = setTimeout(() => history.replaceState(null, '', `#${write(rig.p)}`), 200); };
  const set = (next, fresh = false) => { const w = rig.apply(next, fresh); if ('ui' in next) { panel?.show(rig.p.ui); reference.set({}); } dirty = true; if (!auto) save(); panel?.refresh(); return w; };

  // ---- on the screen
  const gaps = [], work = []; let last = performance.now(), shown = 0;
  function loop(at) {
    if (auto) return; const gap = Math.min(250, at - last); last = at; const p = rig.p; let moving = false; if (p.play) { rig.step(Math.min(0.1, (gap / 1000) * p.speed)); if (p.loop && rig.t > p.loop) rig.apply({ t: 0 }, true); moving = true; } if (p.turn) { rig.spin(rig.spun + (p.turn * gap) / 1000); moving = true; }
    if (moving || dirty) { if (p.scene !== 'plain' && !p.play) rig.apply({}); work.push(rig.draw()); screen(); gaps.push(gap); if (gaps.length > 120) { gaps.shift(); work.shift(); } dirty = false; if (at - shown > 250 || !moving) { shown = at; const s = [...gaps].sort((a, b) => a - b), mid = s[s.length >> 1]; panel?.measured(rig.stats(), moving && s.length > 20 ? { fps: Math.round(1000 / mid), mid: mid.toFixed(1), worst: s.at(-1).toFixed(1), work: (work.reduce((a, b) => a + b, 0) / work.length).toFixed(1) } : null); panel?.refresh(); } } else gaps.length = work.length = 0;
  }
  // ---- for programs
  const api = {
    ready, rig, params: PARAMS, list: () => rig.list.map((e) => ({ id: e.id, name: e.name, cat: e.cat, kind: e.kind, states: e.states.map(([n]) => n), set: e.opts.map(({ k, name, min, max, names, flag }) => ({ k, name, ...(names ? { names } : flag ? { flag } : { min, max }) })), lods: e.lods?.length ?? 1, views: shotsFor(e).map((s) => s.name) })),
    // Exactly these settings and nothing left over from before, at the moment t, counted from a fresh start. Returns what it did not understand
    apply(o, { keep = false } = {}) { auto = true; const q = typeof o === 'string' ? read(o) : { out: o, wrong: [] }; return [...q.wrong, ...set({ ...(keep ? {} : defaults()), ui: false, ...q.out }, !keep)]; },
    capture({ width = innerWidth, height = innerHeight, type = 'image/png', quality = 0.94 } = {}) { const c = picture(width, height); return { url: c.toDataURL(type, quality), stats: rig.stats(), box: rig.box, lens: rig.lens, t: rig.t, address: write(rig.p) }; },
    step(dt) { rig.step(dt); }, pick: rig.pick, joints: rig.joints, stats: rig.stats, shots: (set) => shotsFor(rig.entry, set), reference: (from, o = {}) => (from ? reference.open(from).then((s) => { reference.set(o); return s; }) : reference.set({ image: null })), match: matchCamera, live() { auto = false; dirty = true; }, get address() { return url(); },
  };
  window.inspect = api; set({ ...first.out }); panel = createPanel({ rig, set, reference, over: { canvas, picture: () => picture(innerWidth * 2, innerHeight * 2).toDataURL('image/png') }, address: (put) => (put ? save() : url()) }); panel.show(rig.p.ui);
  addEventListener('resize', () => { dirty = true; }); addEventListener('hashchange', () => { const q = read(location.hash); rig.spin(0); set({ ...defaults(), ...q.out }); panel.build(); }); addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) reference.open(f).then(() => panel.build()); });
  stage.renderer.setAnimationLoop(loop); tell(api); return api;
}
