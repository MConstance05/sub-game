// The way into the submarine from a real match, for developers: open the game with the word nextboat in its address and press Y in a match. Outside, everything is as it always was; inside, the
// same keys work only at the station they belong to, and the crew carries on with the rest. The rules, the host and the other players notice nothing of it: orders go the way they always go
import { createAboard, loadAboard } from './aboard.js';
import { STATIONS, createWatchbill, createHelmsman, stationOf } from './stations.js';
import { INK, bearingTo } from './displays.js';
import { LOADS, THROTTLES } from '../../sim/constants.js';
import { factsFrom, noBallistic, noMissile } from '../../sim/orders.js';
import './aboard.css';

const RUDDER = ['KeyA', 'KeyD'], WHY = { off: 'not in this match', gone: 'its doors are destroyed', empty: 'none left', wait: 'not ready', deep: 'too deep', near: 'too near', outside: 'outside the map', shallow: 'sea too shallow', below: 'target too deep', spot: 'no place' };
export async function start(game) {
  const { stage, play, interp, hud } = game, kit = await loadAboard(), bill = createWatchbill().board('me', 'You'), man = createHelmsman(), draw = stage.render.bind(stage); let ship = null, inside = false, round = null, last = performance.now(), mine = null, cost = 0;
  const box = Object.assign(document.createElement('div'), { id: 'aboard', hidden: true }); box.innerHTML = '<i></i><p></p><dl></dl>'; document.body.append(box); const [dot, line, list] = box.children, say = (t, how = '') => hud.note(t, 'ribbons', 2500, how), note = (t, c) => { const l = ship?.state.log; if (l) { l.push([interp.latest?.now ?? 0, t.toUpperCase(), c]); if (l.length > 40) l.shift(); } };
  const act = (a, x) => game.act(a, x), me = () => (interp.latest?.me?.alive ? interp.latest.me : null);

  // ---- what the table orders. The table shows a wish; here it becomes the same order a key would give, asked of the same rules
  const strikeWhy = (p) => { const m = me(); if (!m) return 'wait'; const f = factsFrom(m, game.round?.settings?.off ?? game.round?.off); return p.w === 'icbm' || p.w === 'deep' ? noBallistic(f, p.w === 'deep', p, game.terrain) : noMissile(f, false, { x: p.x, z: p.z, depth: 1 }); };
  function order(kind, data) {
    const s = ship.state; if (kind === 'pick') { if (data.k == null || play.contacts.has(data.k)) { play.lock = data.k ?? null; game.sound.click(); } } else if (kind === 'steer') { s.steering = !!data.on && s.route.length > 0; if (s.steering) { say('The helmsman steers the course', 'good'); note('Steering the plotted course'); } }
    else if (kind === 'strike') for (const p of s.strike) { const w = strikeWhy(p); p.why = w ? WHY[w] ?? w : null; }
    else if (kind === 'propose') { let sent = 0; for (const p of [...s.strike]) { const w = strikeWhy(p); p.why = w ? WHY[w] ?? w : null; if (w || !bill.once('me', p.w, `${Math.round(p.x)} ${Math.round(p.z)}`)) continue; if (p.w === 'missile') act('missile', { x: p.x, z: p.z, depth: 1, lock: undefined, seek: true }); else act('icbm', { x: p.x, z: p.z, ...(p.w === 'deep' && { deep: true }) }); s.strike.splice(s.strike.indexOf(p), 1); sent++; note(`${p.w === 'missile' ? 'Cruise missile' : p.w === 'deep' ? 'Deep missile' : 'Ballistic missile'} ordered`, INK.amber); if (p.w === 'missile') break; } s.sent = false; if (sent) say('Launch ordered', 'good'); else if (s.strike[0]?.why) { s.word = s.strike[0].why.toUpperCase(); game.sound.denied(); } }
  }

  // ---- what the screens and the table show: the captain's own picture of the match, nothing more
  const known = new Map();
  function feed(s) {
    const st = ship.state, m = s?.me; if (!m) return; st.now = Math.max(0, s.now); st.me = Object.assign(st.me ?? {}, m, { mast: m.y > -17 ? 1 : 0, cr: m.cr ?? 330, oy: m.oy }); st.tp = s.tp ?? []; st.ml = s.ml ?? []; st.picked = play.lock; st.lost = new Set(m.xp ?? []); st.loads = m.lk ? m.lk.map((k) => LOADS[k]?.toUpperCase()) : null;
    st.c = [...play.contacts.values()].filter((q) => !q.friend).map((q) => { if (q.l === 2) return q; const f = q.fix, b = q.b ?? 0, far = 1500; return { ...q, x: f?.x ?? q.x ?? m.x + Math.sin(b) * far, z: f?.z ?? q.z ?? m.z - Math.cos(b) * far, y: q.y ?? -60, err: f?.err ?? 700 }; });
    for (const q of st.c) { const w = known.get(q.k); if (w === undefined) note(`New contact ${ship.displays.name(q)}, bearing ${Math.round((bearingTo(m, q) * 180) / Math.PI + 360) % 360}`, INK.amber); else if (w !== q.l && q.l === 2) note(`${ship.displays.name(q)} fixed`, INK.red); known.set(q.k, q.l); }
  }
  // While nobody sits at the helm the helmsman follows the course from the table. He uses the rudder keys, as the player would, and lets go of them again
  function steer(dt) {
    const s = ship?.state, m = me(); if (mine) { play.keys.delete(mine); mine = null; } if (!s?.steering || !m) return;
    if (ship.station === 'helm' && inside || RUDDER.some((k) => play.keys.has(k))) { s.steering = false; say('You have the helm'); return; }
    const o = man.steer(m, s.route, dt); if (o.done) { s.steering = false; say('End of the course', 'good'); note('End of the plotted course'); return; } if (o.rud) play.keys.add(mine = RUDDER[o.rud > 0 ? 1 : 0]);
  }

  function enter(on) {
    if (on === inside) return; if (on && !me()) return; if (on && !ship) ship = createAboard(kit, { terrain: game.terrain, order }); inside = on; box.hidden = !on; document.body.classList.toggle('aboard', on); ship.keys.clear(); for (const k of [...play.keys]) if (k !== mine) play.keys.delete(k); if (on && hud.bigMap) hud.toggleMap();
    if (on && play.chase) play.chase = null; words();
  }
  function words() { const h = ship?.hints(), o = !h && ship?.near(), text = h ? h.name : o ? `<kbd>E</kbd> ${o.name}` : ''; if (line.dataset.t !== text) { line.dataset.t = text; line.innerHTML = text; list.innerHTML = h ? h.keys.map(([k, t]) => `<div><dt>${k.split(' ').map((q) => `<kbd>${q}</kbd>`).join('')}</dt><dd>${t}</dd></div>`).join('') : ''; } dot.hidden = !!h; }
  stage.render = () => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; if (game.round !== round) { round = game.round; known.clear(); if (ship) { Object.assign(ship.state, { route: [], strike: [], marks: [], log: [], names: {}, steering: false, trail: [] }); } if (inside && !round) enter(false); }
    if (ship && round) { steer(dt); feed(interp.latest); bill.step(dt); bill.heard('me'); } if (inside && !me()) enter(false); if (!inside) { draw(); return; }
    ship.step(dt); words(); const began = performance.now(); ship.render(stage.renderer); cost += (performance.now() - began - cost) * 0.05;
  };

  // ---- keys and mouse. These listeners come before those of the game and keep from it what is meant for the person on foot
  const stop = (e) => { e.stopImmediatePropagation(); e.preventDefault(); }, free = (e) => e.code === 'Escape' || e.code === 'KeyG' || /^(Control|Meta|Alt|F\d)/.test(e.code) || e.ctrlKey || e.metaKey || e.altKey;
  addEventListener('keydown', (e) => {
    if (!game.round || /INPUT|SELECT/.test(e.target.tagName) || !game.playing()) return; if (e.code === 'KeyY' && !free(e)) { stop(e); if (!e.repeat) enter(!inside); return; } if (!inside || free(e)) return;
    if (e.code === 'KeyE') { stop(e); if (!e.repeat) { ship.use(); for (const k of [...play.keys]) if (k !== mine) play.keys.delete(k); ship.keys.clear(); } return; } if (e.code === 'KeyL') { stop(e); if (!e.repeat) say({ white: 'White light', night: 'Night light', reserve: 'Emergency light' }[ship.lit()]); return; }
    const st = ship.station && STATIONS[ship.station], code = e.shiftKey && ['Space', 'KeyC', 'Digit2'].includes(e.code) ? { Space: 'ShiftSpace', KeyC: 'ShiftC', Digit2: 'ShiftDigit2' }[e.code] : e.code;
    if (st?.keys.has(code)) { if (/^(Digit[12]|ShiftDigit2)$/.test(code) && !play.lock) { stop(e); if (!e.repeat) { game.sound.denied(); say('Choose a target first, with T or X or at the table', 'bad'); } } return; } stop(e); if (!ship.post) ship.keys.add(e.code);
  }, true);
  addEventListener('keyup', (e) => { ship?.keys.delete(e.code); }, true); addEventListener('blur', () => ship?.keys.clear(), true);
  addEventListener('mousemove', (e) => { if (!inside || !document.pointerLockElement) return; e.stopImmediatePropagation(); if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) ship.look(e.movementX, e.movementY); }, true);
  addEventListener('mousedown', (e) => { if (!inside || !document.pointerLockElement) return; stop(e); if (e.button === 2) ship.closer(true); else if (e.button === 0) { if (ship.press()) game.sound.click(); else if (!ship.post && ship.near()) ship.use(); } }, true);
  addEventListener('mouseup', (e) => { if (inside && e.button === 2) ship.closer(false); }, true); addEventListener('wheel', (e) => { if (!inside) return; e.stopImmediatePropagation(); ship.wheel(e.deltaY * (e.deltaMode === 1 ? 33 : 1)); }, { capture: true, passive: true });
  window.aboard = { enter, order, get ship() { return ship; }, get inside() { return inside; }, bill, get cost() { return cost; }, stationOf, THROTTLES }; return window.aboard;
}
