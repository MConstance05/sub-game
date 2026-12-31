// The way into the submarine from a real match, for developers: open the game with the word nextboat in its address and press Y in a match. Outside, everything is as it always was; inside, the
// With &mate in the address too, the page has no match of its own: it comes aboard the submarine of another window of the same browser (share.js). PROVISIONAL, for trying shared control out.
// same keys work only at the station they belong to, and the crew carries on with the rest. The rules, the host and the other players notice nothing of it: orders go the way they always go
import { createAboard, loadAboard } from './aboard.js';
import { STATIONS, STEADY, orderOf, createWatchbill, createHelmsman, stationOf } from './stations.js';
import { INK, bearingTo } from './displays.js';
import { THROTTLES } from '../../sim/constants.js';
import { LISTS, createCaptain, createMate, windows } from './share.js';
import { factsFrom, noBallistic, noMissile } from '../../sim/orders.js';
import './aboard.css';

const RUDDER = ['KeyA', 'KeyD'], WHY = { off: 'not in this match', gone: 'its doors are destroyed', empty: 'none left', wait: 'not ready', deep: 'too deep', near: 'too near', outside: 'outside the map', shallow: 'sea too shallow', below: 'target too deep', spot: 'no place' };
export async function start(game) {
  const { stage, play, interp, hud } = game, kit = await loadAboard(), bill = createWatchbill().board('me', 'You'), man = createHelmsman(), joins = /\bmate\b/.test(location.href), draw = stage.render.bind(stage); let ship = null, inside = false, round = null, last = performance.now(), mine = null, cost = 0;
  const box = Object.assign(document.createElement('div'), { id: 'aboard', hidden: true }); box.innerHTML = '<i></i><p></p><dl></dl><ul></ul><b></b>'; document.body.append(box); const [dot, line, list, roll, words_] = box.children; let hush = 0; const say = (t, how = '') => { if (!joins) return hud.note(t, 'ribbons', 2500, how); words_.textContent = t; hush = performance.now() + 2500; }, note = (t, c) => { const l = ship?.state.log; if (l) { l.push([interp.latest?.now ?? 0, t.toUpperCase(), c]); if (l.length > 40) l.shift(); } };
  const act = (a, x) => game.act(a, x), me = () => (interp.latest?.me?.alive ? interp.latest.me : null);

  // ---- what the table orders. The table shows a wish; here it becomes the same order a key would give, asked of the same rules
  const strikeWhy = (p) => { const m = me(); if (!m) return 'wait'; const f = factsFrom(m, game.round?.settings?.off ?? game.round?.off); return p.w === 'icbm' || p.w === 'deep' ? noBallistic(f, p.w === 'deep', p, game.terrain) : noMissile(f, false, { x: p.x, z: p.z, depth: 1 }); };
  function order(kind, data) {
    const s = ship.state; if (joins) { mate.send('order', { kind, data: kind === 'pick' || kind === 'steer' ? data : null, lists: { route: s.route, strike: s.strike, marks: s.marks } }); return; }
    const busy = captain.mates.size && ship.station !== 'table' && { route: 1, strike: 1 }[kind] && bill.taken('me', kind); if (busy) { say(`${busy.name} has the table`, 'bad'); return; }
    if (kind === 'pick') { if (data.k == null || play.contacts.has(data.k)) { play.lock = data.k ?? null; game.sound.click(); } } else if (kind === 'steer') { s.steering = !!data.on && s.route.length > 0; if (s.steering) { say('The helmsman steers the course', 'good'); note('Steering the plotted course'); } }
    else if (kind === 'strike') for (const p of s.strike) { const w = strikeWhy(p); p.why = w ? WHY[w] ?? w : null; }
    else if (kind === 'propose') { let sent = 0; for (const p of [...s.strike]) { const w = strikeWhy(p); p.why = w ? WHY[w] ?? w : null; if (w || !bill.once('me', p.w, `${Math.round(p.x)} ${Math.round(p.z)}`)) continue; if (p.w === 'missile') act('missile', { x: p.x, z: p.z, depth: 1, lock: undefined, seek: true }); else act('icbm', { x: p.x, z: p.z, ...(p.w === 'deep' && { deep: true }) }); s.strike.splice(s.strike.indexOf(p), 1); sent++; note(`${p.w === 'missile' ? 'Cruise missile' : p.w === 'deep' ? 'Deep missile' : 'Ballistic missile'} ordered`, INK.amber); if (p.w === 'missile') break; } s.sent = false; if (sent) say('Launch ordered', 'good'); else if (s.strike[0]?.why) { s.word = s.strike[0].why.toUpperCase(); game.sound.denied(); } }
  }

  // ---- the others aboard. Their orders go the same way as the captain's own
  const doing = new Map(); // keys that somebody else holds down
  const put = (l) => { for (const k of LISTS) if (Array.isArray(l?.[k])) ship.state[k] = l[k].slice(0, 12).map((q) => ({ ...q })); };
  const captain = joins ? null : createCaptain(windows(), bill, {
    boat: () => ({ map: game.terrain.map, layout: game.terrain.layout }), say, picture() { const { me: m, now, tp, ml, c, picked, route, strike, marks, steering, log, names, word } = ship?.state ?? {}; return { state: m && { me: m, now, tp, ml, c, picked, route, strike, marks, steering, log, names, word, lost: [...ship.state.lost] }, host: { at: ship?.who.at, yaw: ship?.who.yaw, v: ship?.who.speed ?? 0, inside, post: ship?.post?.id ?? null } }; },
    press: (code) => { if (/^(Digit[12]|ShiftDigit2)$/.test(code) && !play.lock) return; game.press(code); }, hold(code, on) { if (on) { play.keys.add(code); doing.set(code, true); } else if (doing.delete(code)) play.keys.delete(code); }, order(kind, data, lists) { if (!ship) return; put(lists); order(kind, data ?? {}); },
    seat(post) { if (ship && inside && ship.post?.id !== post) { if (!ship.post && ship.near()?.post?.id === post) ship.use(); else if (!ship.post) bill.stand('me'); } }, // a seat the captain had asked for
  });
  const mate = joins ? createMate(windows(), {
    boat(q) { if (ship) return; game.terrain.use(q.map, q.layout); document.body.classList.add('mate'); ship = createAboard(kit, { terrain: game.terrain, order }); ship.state.lost = new Set(); inside = true; box.hidden = false; document.body.classList.add('aboard'); say('You are aboard. Click to look round'); },
    feed(q) { if (!ship) return; for (const x of q.bill.people) if (!bill.people.some((p) => p.id === x.id)) bill.board(x.id, x.name); seats = q.bill.people; crewmates = [{ id: 'me', ...q.host, at: q.host.inside && !q.host.post ? q.host.at : null }, ...q.people.filter((p) => p.id !== mate.id).map((p) => ({ ...p, at: seats.find((x) => x.id === p.id)?.seat ? null : p.at }))]; if (q.state) { const { me: m, lost, ...rest } = q.state; ship.state.me = Object.assign(ship.state.me ?? {}, m); Object.assign(ship.state, rest); ship.state.lost = new Set(lost); } },
    seat(post, how) { if (how === 'ok') { if (ship.post?.id !== post) { const o = ship.near(); if (o?.post?.id === post) ship.use(); else mate.send('stand'); } } else if (how === 'asked') say('Somebody sits there. They have been asked to hand over'); }, word: (t) => say(t, 'bad'),
  }) : null; let seats = [], crewmates = [];
  const others = () => (joins ? crewmates : [...captain.mates.values()].map((m) => ({ ...m, at: bill.seatOf(m.id) ? null : m.at })));
  // E at a seat: the watch bill says whether it is free. A mate asks the captain's boat, and sits down when it answers
  function use() {
    const o = ship.near(), was = ship.post; if (was) { ship.use(); if (joins) mate.send('stand'); else bill.stand('me'); return; } if (o?.kind !== 'post') { ship.use(); return; } if (!stationOf(o.post.id)) { ship.use(); return; }
    if (joins) { mate.send('sit', { post: o.post.id }); return; } const how = bill.take('me', o.post.id); if (how === 'ok') ship.use(); else say(`${bill.people.find((p) => p.id === bill.holder(o.post.id))?.name ?? 'Somebody'} sits there, and has been asked`); if (how === 'asked') captain.word(bill.holder(o.post.id), 'The captain asks for your station. Press G to hand it over');
  }
  function muster() { const l = joins ? seats : bill.state().people, t = l.length < 2 ? '' : l.map((p) => { const st = p.seat && STATIONS[stationOf(p.seat)], who = p.id === (joins ? mate.id : 'me') ? 'You' : p.id === 'me' ? 'Captain' : p.name; return `<li><b>${who}</b> ${st ? st.name : p.id === 'me' ? 'commands' : 'on foot'}</li>`; }).join(''); if (roll.dataset.t !== t) { roll.dataset.t = t; roll.innerHTML = t; } }

  // ---- what the screens and the table show: the captain's own picture of the match, nothing more
  const known = new Map();
  function feed(s) {
    const st = ship.state, m = s?.me; if (!m) return; st.now = Math.max(0, s.now); st.me = Object.assign(st.me ?? {}, m); st.tp = s.tp ?? []; st.ml = s.ml ?? []; st.picked = play.lock; st.lost = new Set(m.xp ?? []); st.loads = null;
    st.c = [...play.contacts.values()].filter((q) => !q.friend).map((q) => { if (q.l === 2) return q; const f = q.fix, b = q.b ?? 0, far = 1500; return { ...q, x: f?.x ?? q.x ?? m.x + Math.sin(b) * far, z: f?.z ?? q.z ?? m.z - Math.cos(b) * far, y: q.y ?? -60, err: f?.err ?? 700, vague: !f && q.x === undefined }; });
    for (const q of st.c) { const w = known.get(q.k); if (w === undefined) note(`New contact ${ship.displays.name(q)}, bearing ${Math.round((bearingTo(m, q) * 180) / Math.PI + 360) % 360}`, INK.amber); else if (w !== q.l && q.l === 2) note(`${ship.displays.name(q)} fixed`, INK.red); known.set(q.k, q.l); }
  }
  // While nobody sits at the helm the helmsman follows the course from the table. He uses the rudder keys, as the player would, and lets go of them again
  function steer(dt) {
    const s = ship?.state, m = me(); if (mine) { play.keys.delete(mine); mine = null; } if (!s?.steering || !m) return;
    if (ship.station === 'helm' && inside || RUDDER.some((k) => play.keys.has(k))) { s.steering = false; say('You have the helm'); return; }
    const o = man.steer(m, s.route, dt); if (o.done) { s.steering = false; say('End of the course', 'good'); note('End of the plotted course'); return; } if (o.rud) play.keys.add(mine = RUDDER[o.rud > 0 ? 1 : 0]);
  }

  // The rooms are made, and drawn once behind the game's own picture, as soon as the boat is there: so nothing has to be built at the moment somebody goes inside
  function board() { if (ship) return; ship = createAboard(kit, { terrain: game.terrain, order }); feed(interp.latest); for (const z of [-13.6, -26, -9, -13.6]) for (let i = 0; i < 4; i++) { ship.who.at[2] = z; ship.step(0.02); ship.render(stage.renderer); } if (!inside) { rehearse = 4; box.hidden = false; box.style.opacity = 0.01; document.body.classList.add('aboard'); words(); } }
  let rehearse = 0; // what is written over the picture is shown for the first few pictures of a match, all but invisible: the browser takes 20 ms for it the first time
  const rehearsed = () => { rehearse = 0; box.style.opacity = ''; if (!inside) { box.hidden = true; document.body.classList.remove('aboard'); } };
  function enter(on) {
    if (on === inside || joins) return; if (on && !me()) return; if (on) board(); if (rehearse) rehearsed(); inside = on; box.classList.toggle('out', !on); box.hidden = false; if (!on && ship.post) { ship.use(); } bill.stand('me'); document.body.classList.toggle('aboard', on); ship.keys.clear(); for (const k of [...play.keys]) if (k !== mine) play.keys.delete(k); if (on && hud.bigMap) hud.toggleMap();
    if (on && play.chase) play.chase = null; words();
  }
  function words() { const h = ship?.hints(), o = !h && ship?.near(), text = h ? h.name : o ? `<kbd>E</kbd> ${o.name}` : ''; if (line.dataset.t !== text) { line.dataset.t = text; line.innerHTML = text; list.innerHTML = h ? h.keys.map(([k, t]) => `<div><dt>${k.split(' ').map((q) => `<kbd>${q}</kbd>`).join('')}</dt><dd>${t}</dd></div>`).join('') : ''; } dot.hidden = !!h; }
  stage.render = () => {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (joins) { mate.step(dt, ship?.who); if (!ship) { draw(); return; } others().forEach((p, i) => ship.watch.other(i, p.at && p)); ship.step(dt); words(); muster(); if (now > hush) words_.textContent = mate.lost ? 'No word from the captain' : ''; ship.render(stage.renderer); return; } if (game.round !== round) { round = game.round; known.clear(); if (ship) { Object.assign(ship.state, { route: [], strike: [], marks: [], log: [], names: {}, steering: false, trail: [] }); } if (inside && !round) enter(false); }
    if (ship && round) { steer(dt); feed(interp.latest); bill.step(dt); bill.heard('me'); } if (round) { if (me()) board(); captain.step(dt); if (ship) { const o = others(); for (let i = 0; i < 3; i++) ship.watch.other(i, o[i]?.at ? o[i] : null); } } muster(); if (inside && !me()) enter(false); if (rehearse && --rehearse === 0) rehearsed(); if (!inside) { draw(); return; }
    ship.step(dt); words(); const began = performance.now(); ship.render(stage.renderer); cost += (performance.now() - began - cost) * 0.05;
  };

  // ---- keys and mouse. These listeners come before those of the game and keep from it what is meant for the person on foot
  const down = new Set(), stop = (e) => { e.stopImmediatePropagation(); e.preventDefault(); }, free = (e) => e.code === 'Escape' || e.code === 'KeyG' || /^(Control|Meta|Alt|F\d)/.test(e.code) || e.ctrlKey || e.metaKey || e.altKey;
  addEventListener('keydown', (e) => {
    if (joins ? !ship : !game.round || /INPUT|SELECT/.test(e.target.tagName) || !game.playing()) return; if (e.code === 'KeyG' && (joins || captain.mates.size) && ship?.post) { stop(e); if (!e.repeat) { const post = ship.post.id; if (joins) { mate.send('give'); ship.use(); } else if (bill.give('me')) { ship.use(); captain.word(bill.holder(post), 'The station is yours'); } } return; }
    const wants = orderOf(e.shiftKey && ['Space', 'KeyC', 'Digit2'].includes(e.code) ? `Shift${e.code.replace('Key', '')}` : e.code), rival = !joins && captain.mates.size && wants && (!inside || ship.post) && !free(e) ? bill.taken('me', wants) : null; if (rival) { stop(e); if (!e.repeat) { say(`${rival.name} has that station`, 'bad'); game.sound.denied(); } return; } if (e.code === 'KeyY' && !free(e)) { stop(e); if (!e.repeat) enter(!inside); return; } if (!inside || free(e)) return;
    if (e.code === 'KeyE') { stop(e); if (!e.repeat) { use(); for (const k of [...play.keys]) if (k !== mine && !doing.has(k)) play.keys.delete(k); ship.keys.clear(); } return; } if (e.code === 'KeyL') { stop(e); if (!e.repeat) say({ white: 'White light', night: 'Night light', reserve: 'Emergency light' }[ship.lit()]); return; }
    const st = ship.station && STATIONS[ship.station], code = e.shiftKey && ['Space', 'KeyC', 'Digit2'].includes(e.code) ? { Space: 'ShiftSpace', KeyC: 'ShiftC', Digit2: 'ShiftDigit2' }[e.code] : e.code;
    if (joins && st?.keys.has(code)) { stop(e); if (!e.repeat) { mate.send('key', { code, down: true }); if (STEADY.has(code)) down.add(code); } return; }
    if (st?.keys.has(code)) { if (/^(Digit[12]|ShiftDigit2)$/.test(code) && !play.lock) { stop(e); if (!e.repeat) { game.sound.denied(); say('Choose a target first, with T or X or at the table', 'bad'); } } return; } stop(e); if (!ship.post) ship.keys.add(e.code);
  }, true);
  addEventListener('keyup', (e) => { ship?.keys.delete(e.code); if (down.delete(e.code)) mate.send('key', { code: e.code, down: false }); if (doing.has(e.code)) e.stopImmediatePropagation(); }, true); addEventListener('blur', () => ship?.keys.clear(), true);
  addEventListener('mousemove', (e) => { if (!inside || !document.pointerLockElement) return; e.stopImmediatePropagation(); if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) ship.look(e.movementX, e.movementY); }, true);
  if (joins) addEventListener('click', () => { if (ship && !document.pointerLockElement) stage.renderer.domElement.requestPointerLock()?.catch?.(() => {}); });
  addEventListener('mousedown', (e) => { if (!inside || !document.pointerLockElement) return; stop(e); if (e.button === 2) ship.closer(true); else if (e.button === 0) { if (ship.press()) game.sound.click(); else if (!ship.post && ship.near()) use(); } }, true);
  addEventListener('mouseup', (e) => { if (inside && e.button === 2) ship.closer(false); }, true); addEventListener('wheel', (e) => { if (!inside) return; e.stopImmediatePropagation(); ship.wheel(e.deltaY * (e.deltaMode === 1 ? 33 : 1)); }, { capture: true, passive: true });
  window.aboard = { enter, order, get ship() { return ship; }, get inside() { return inside; }, bill, get cost() { return cost; }, stationOf, THROTTLES }; window.aboard.mate = mate; window.aboard.captain = captain; return window.aboard;
}
