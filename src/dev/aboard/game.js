// The way into the submarine from a real match, for developers: open the game with the word nextboat in its address. Y goes inside and outside, and somebody at a station keeps it on the way.
//   ?nextboat              the captain, alone or with others who come aboard
//   ?nextboat&mate         one of the crew, in another window of the same browser
//   #nextboat-mate        the same on the private trial page, where only a plain name after # gets through
//   ?nextboat&crew         the captain, who gets a code for others on other computers;  ?nextboat&mate=CODE  one of those
// Who may do what stands in stations.js, what the crew does in crewwork.js, how the pages talk in share.js. This file joins them to the game: every key, click and order goes the way it always
// goes, through the same gate for everybody, and the match, its host and the other players notice nothing of it
import { createPortView } from '../port/view.js'; import { createPortTalk } from '../port/talk.js'; import { createPortNoises } from '../port/noises.js';
import { faults } from '../../faults.js';
import { createAboard, loadAboard } from './aboard.js';
import { KEYS } from './launchkeys.js';
import { DUTIES, STATIONS, WALKING, orderOf, createWatchbill, stationOf, succeed, ownKey } from './stations.js';
import { INK, bearingTo } from './displays.js';
import { THROTTLES } from '../../sim/constants.js';
import { Session } from '../../net/session.js';
import { createCaptain, createMate, refusal, windows } from './share.js';
import { freshConn } from './crewwork.js';
import { both, hostLine, joinLine } from './crewline.js';
import { carryOn, prepare } from './hosting.js';
import { squeeze, unsqueeze } from './keep.js';
import next from '../boats/next.js';
import { createBlueprint } from '../damage/blueprint.js'; import { createThrough } from '../damage/through.js'; import { createBroken } from '../damage/broken.js'; import { createNews } from '../damage/news.js';
import '../damage/blueprint.css';
import { outside } from './outside.js';
import { climberOf, packClimber } from './topside.js';
import './aboard.css';

const INNER = new Set(next.doors.filter((d) => d.kind === 'hatch').map((d) => `door.${d.id}`));
const LOCKED = new Set(['Digit1', 'Digit2', 'ShiftDigit2', 'Digit7']), OUTSIDE = new Set(['Digit4', 'Digit8', 'Digit9', 'KeyI', 'KeyJ', 'KeyU', 'ShiftU', 'KeyB']); // inside: keys that need a target first, and those whose picture or chart is only outside
const SLOTS = { torpedo: 'torpedo', missile: 'missile', hyper: 'hyper', decoy: 'decoy', scan: 'scan', mine: 'mine', anti: 'anti', rockets: 'pod', icbm: 'icbm', deep: 'icbm', ping: 'ping', array: 'array', quiet: 'quiet', blow: 'ballast', plunge: 'ballast', buoy: 'buoy', plane: 'air', heli: 'air', sam: 'sam', jet: 'air' };
const codeOf = (e) => (e.shiftKey && ['Space', 'KeyC', 'Digit2', 'KeyU'].includes(e.code) ? `Shift${e.code.replace('Key', '')}` : e.code), esc = (t) => String(t).replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);

// Was this page in command a moment ago, before it was loaded again? Then the boat has somebody else by now, and this page comes back to it
const wasAboard = () => { try { const q = JSON.parse(sessionStorage.getItem('subgame.aboard')); sessionStorage.removeItem('subgame.aboard'); return q && Date.now() - q.at < 300_000 ? q : null; } catch { return null; } };

export async function start(game) {
  const { stage, play, interp, hud, sound } = game, query = new URLSearchParams(location.search || (/nextboat-mate/.test(location.hash) ? '?mate' : '')), back = wasAboard(); if (back && !query.has('mate')) query.set('mate', back.next); let joins = query.has('mate'), self = 'me'; const draw = stage.render.bind(stage), rawSend = Session.prototype.send, rawReceive = Session.prototype.receive, kit = await loadAboard();
  let bill = joins ? createWatchbill() : createWatchbill().board('me', 'Captain'); const me = () => (interp.latest?.me?.alive ? interp.latest.me : null), off = () => game.round?.settings?.off ?? game.round?.off ?? [];
  let ship = null, made = null, soon = false, inside = false, round = null, last = performance.now(), cost = 0, plan = { route: [], marks: [], strike: [], lock: null, conn: freshConn(), tasks: [], names: {} }, people = [], lock = null, waiting = joins ? 'Looking for the captain' : '', left = false, rehearse = 0;
  const box = Object.assign(document.createElement('div'), { id: 'aboard', hidden: true }); box.innerHTML = '<i></i><p></p><dl></dl><ul></ul><ol></ol><b></b><s hidden></s>'; document.body.append(box); const print = createBlueprint(box, { order: (m) => orders(m), sound: () => sound.click() }), orders = (m) => { if (joins) mate.send('act', { m: { t: 'act', ...m } }); else if (m.a === 'way') rawSend.call(game.session, { t: 'act', ...m }); else captain?.gate({ t: 'act', ...m }); }, through = createThrough(stage), broken = createBroken(stage), news = createNews({ say: (t, how) => say(t, how), sound, stage, ship: () => ship, inside: () => inside }), showPrint = (on) => { print.toggle(on); release(); ship?.keys.clear(); }; const [dot, line, list, roll, todo, big, mark] = box.children;
  const port = createPortView(stage), noises = createPortNoises(sound, () => port.noise?.at ?? null), moves = stage.update.bind(stage); stage.update = (dt, s, ...more) => { port.update(dt, game.round ? interp.latest?.po : null, interp.latest?.pd); { const n = game.round ? port.noise : null, pd = interp.latest?.pd; noises.step(dt, n && interp.latest?.po?.[n.at.i], pd?.i === n?.at.i ? pd : null, { ...n, inside }); } talk.step(); moves(dt, s, ...more); }; // the naval port, where the map has one
  // The host is told how far the hatches to the deck stand open, so that the sea can come in by them (damage/rules.js). Again every two seconds while one is open, should the match have begun anew
  let lidsTold = '{}', lidsAge = 0; const lids = (dt) => { if (joins || !ways || !game.round || !me()) { lidsTold = '{}'; return; } const open = Object.fromEntries(Object.keys(ways.state()).filter((id) => id.startsWith('hatch.')).map((id) => [id, Math.round(ways.openness(id) * 10) / 10])), key = JSON.stringify(open); lidsAge += dt; if (key === lidsTold && (key === '{}' || lidsAge < 2)) return; lidsTold = key; lidsAge = 0; rawSend.call(game.session, { t: 'act', a: 'lids', open }); };
  let ways = null; // the hatches out of the boat, and whoever is on deck (outside.js)
  const say = (t, how = '') => { const s = ({ good: 'good', bad: 'bad' })[how] ?? ''; if (game.round) hud.note(esc(t), 'ribbons', 3000, s); if (how === 'bad' && game.round) sound.denied(); }, note = (t, c) => { const l = ship?.state.log; if (l) { l.push([interp.latest?.now ?? 0, t.toUpperCase(), c]); if (l.length > 40) l.shift(); } };

  // ---- the boat's common plan: on the captain's page it is made, on the others it is a copy
  const typed = () => game.settings?.name || null; // for the name tape of their figure on the others' pages
  const where = () => ({ at: ship ? [...ship.who.at] : [0, 2.9, -13.6], yaw: ship?.who.yaw ?? 0, v: ship?.who.speed ?? 0, ...(typed() && { called: typed() }), out: !inside, ...(ship?.deck?.top.outside && { top: true }), ...(ship?.deck?.top.way && { hold: ship.deck.top.way, c: packClimber(ship.deck.top.climber) }) });
  let captain = null, mate = null, line0 = null, spare = null; const my = () => (joins ? mate.id : self);
  if (joins) {
    const code = query.get('mate'); line0 = code ? joinLine(code, (t) => { waiting = t ?? 'Looking for the captain'; }) : windows(); mate = createMate(line0, {
      match(m) { if (left) return; if (game.session !== seat) game.playAs(seat); game.onMessage(m); if (m.t === 'ev') news.heard(m.ev); if (m.t === 'matchEnd') waiting = 'The match is over. Waiting for the captain'; else if (m.t === 'round') waiting = ''; },
      plan(q) { people = q.people; if (q.bill) bill.read(q.bill); if (q.plan && !q.old) plan = q.plan; }, word: say, standby() { spare = hostLine((c) => { if (c) { spare.code = c; mate.send('standby', { code: c }); } }); }, promote,
    });
    document.body.classList.add('mate');
  } else {
    let code = null; const l = query.has('crew') ? both(windows(), hostLine((c, why) => { code = c; waiting = c ? `Crew code ${c}` : why ? 'The crew line could not be opened' : ''; if (code) console.info(`Crew code ${code}`); })) : windows();
    captain = createCaptain(l, bill, does());
  }
  // ---- when a page with command goes. Whoever is next in command takes the boat's seat in the match, or the whole match if it ran in that page (share.js, hosting.js)
  function does() { return { raw: (m) => { if (game.session) rawSend.call(game.session, m); }, off, terrain: game.terrain, say, active: () => inside, at: where, match: () => ids && { id: ids, round: game.round && roundAs() }, kept, usurped: stepDown, way: (id, open) => { if (typeof id === 'string' && INNER.has(id)) { orders({ a: 'way', id, open: !!open }); return null; } return ways?.order(id, open) ?? null; }, /* the doors between the rooms belong to the match (damage), the ways out to this page */ ways: () => ways?.state() ?? {}, sealed: () => ways?.sealed() ?? true }; }
  function kept() {
    const s = game.session, r = game.round; if (!s || !r || r.watched || !ids) return null; const k = { code: s.isHost ? codeHere : s.code, token: s.token, name: r.players.find((p) => p.id === ids)?.name ?? 'Captain' }; if (!s.isHost) return { kind: 'seat', ...k };
    if (!s.asked) { s.asked = true; s.worker.postMessage({ keep: true }); } return s.copy ? { kind: 'match', ...k, alone: !!s.alone, match: s.copy } : null;
  }
  async function promote({ kept: k, boat, term }) {
    const id = mate.id, had = plan; try { if (k.match) k = { ...k, match: await unsqueeze(k.match) }; } catch { waiting = 'The match could not be carried on'; return; }
    self = id; joins = false; line0.close(); document.body.classList.remove('mate'); waiting = ''; bill = succeed(bill, id); captain = createCaptain(spare ? both(windows(), spare) : windows(), bill, does(), { boat, term, plan: had });
    game.playAs(carryOn(k, { message: game.onMessage, status(t) { if (t) say(t, 'bad'); }, failed(t) { waiting = t; game.playAs(null); setTimeout(() => go(), 4000); } })); say('The captain is gone. You have command', 'good');
  }
  // This page again, as the captain of a new boat or, with mate, as one of the crew. The trial page has its word behind the #
  const go = (mate = null) => { const q = new URLSearchParams(location.search); if (!q.has('nextboat')) { location.hash = mate === null ? 'nextboat' : 'nextboat-mate'; location.reload(); return; } q.delete('mate'); if (mate !== null) q.set('mate', mate); location.assign(`${location.pathname}?${q.toString().replace(/=(?=&|$)/g, '')}`); };
  // Somebody else has command now, so this page comes aboard again as one of the crew
  function stepDown() { if (stepping) return; stepping = true; go(captain.next ?? ''); }
  let stepping = false, sought = 0, codeHere = '', probe = null, lastNext = null;
  prepare({
    async kept(s, text) { s.copy = text ? await squeeze(text) : null; },
    leaves(s) { if (joins || s !== game.session || !game.round || !captain?.heir || !kept()) return false; captain.gone(); setTimeout(() => { if (!stepping) go(); }, 400); return true; },
    dropped(s) { if (joins || s !== game.session || !game.round || !lastNext) return 0; if (captain.heir) { captain.gone(); setTimeout(stepDown, 300); return 1e8; } if (lastNext.code && !probe) { probe = joinLine(lastNext.code, () => {}); probe.take((q) => { if (q?.t === 'plan' && q.boat === captain.boat && q.term > captain.term) go(lastNext.code); }); const t = setInterval(() => probe.send({ t: 'ask', id: 'before' }), 700); setTimeout(() => { clearInterval(t); probe.close(); probe = null; }, 12000); } return 5000; },
  });
  addEventListener('pagehide', () => { if (!joins && game.round && captain?.heir && kept()) { captain.gone(); try { sessionStorage.setItem('subgame.aboard', JSON.stringify({ at: Date.now(), next: captain.next ?? '' })); } catch { /* not allowed here */ } } });

  // What a mate's page takes for the line to a host: its orders go to the captain
  const seat = { isHost: true, alone: true, started: true, told: true, latency: 0, closed: false, close() { left = true; waiting = 'You have left the boat. Reload the page to come back'; mate.leave(); }, send(m) { if (m.t === 'in') mate.send('in', { m }); else if (m.t === 'act') mate.send('act', { m }); } };
  // The round as the host told it, for somebody who comes aboard later: startRound has added the computer's boats to the players
  let ids = null; const roundAs = () => { const { watched, ...r } = game.round; return watched ? null : { ...r, players: r.players.filter((p) => !r.targets.includes(p)) }; };
  { // every message of the match passes here on its way in and out
    Session.prototype.send = function send(m) { if (joins || this !== game.session || !game.round) return rawSend.call(this, m); if (m.t === 'in') captain.input(m); else if (m.t === 'act') captain.gate(m); else rawSend.call(this, m); return undefined; };
    Session.prototype.receive = function receive(m) { if (!this.crewed) { this.crewed = true; const { message } = this.on; this.on = { ...this.on, message: (q) => { if (q.t === 'joined') { ids = q.id; codeHere = q.code; } const dt = captain.match(q); message(q); if (q.t === 'ev') news.heard(q.ev); plan = captain.plan(); if (q.t === 's' && !game.eyes?.id && !game.round?.watched) captain.pulse(dt); } }; } return rawReceive.call(this, m); };
  }
  function order(kind, data = {}) { const l = ['route', 'marks', 'strike'].includes(kind); if (joins) { if (l) plan[kind] = data.list; else if (kind === 'pick') plan.lock = data.k; else if (kind === 'view') plan.views = data.views; mate.order(kind, data); } else { captain.order(kind, data); plan = captain.plan(); } if (kind === 'pick') { play.lock = lock = plan.lock; } copy(); }
  // The two launch keys: which of them is this person's, and the one Enter means. far: too far off to turn it oneself, so an officer does
  const KEYAT = { table: 'a', missiles: 'b' }, mineKey = (k) => bill.charge(KEYS[k].duty).ids.includes(my()), mayKey = (k) => (mineKey(k) || bill.size === 1 ? null : `${STATIONS[KEYS[k].duty].name} has it`);
  const myKey = () => { const q = plan.keys; if (!q || q.go || !inside) return null; const l = ['a', 'b'].filter((k) => (mineKey(k) || bill.size === 1) && q[k].s === 0), k = l.includes(KEYAT[ship?.post?.id]) ? KEYAT[ship.post.id] : l[0]; return k && !['a', 'b'].some((o) => o !== k && q[o].s && q[o].by === my()) ? { k, far: KEYAT[ship?.post?.id] !== k && (ship?.keybox?.far(k, ship.who.at) ?? 9) > 1.3 } : null; };
  const turnKey = () => { const q = myKey(); if (q) order('key', q); return !!q; }, silos = () => !!(me()?.ip || me()?.iq?.length), callable = () => silos() && !(bill.may(my(), 'strike') && bill.may(my(), 'icbm'));
  const HEARD = { open: [['lever', 0.16, 0.72]], shut: [['lever', 0.14, 0.62]], in: [['lever', 0.2, 1.9]], turn: [['lever', 0.34, 1.35], ['lever', 0.26, 0.8, 0.09]], back: [['lever', 0.3, 1.6], ['denied', 0.18, 1.1, 0.06]], go: [['confirm', 0.3, 0.84], ['confirm', 0.3, 1.12, 0.2]] }; let pip = 0;
  function hear(dt) { for (const [what, k] of ship.keybox?.sounds ?? []) { const d = k ? ship.keybox.far(k, ship.who.at) : 1.5; for (const [name, gain, rate, delay = 0] of HEARD[what]) sound.play(name, { gain: gain / (1 + 0.35 * d), rate, delay, inside: true }); } const q = plan.keys; if (q && !q.go && (pip -= dt) < 0) { pip = 3; sound.play('report', { gain: 0.03, rate: 1.5, inside: true }); } else if (!q) pip = 0; }
  const copy = () => { const s = ship?.state; if (!s) return; Object.assign(s, { route: plan.route, marks: plan.marks, strike: plan.strike, conn: plan.conn, tasks: plan.tasks, views: plan.views, keys: plan.keys, mayKey, steering: plan.conn.steering, staffed: staffed(), picked: play.lock }); if (joins) Object.assign(s.names, plan.names); else plan.names = s.names; };
  // One target for the whole boat. Whoever may choose it does so as always, and the others see it
  function share() {
    if (play.lock !== lock) { const gone = play.lock === null && lock !== null && !play.contacts.has(lock); if (!bill.may(my(), 'pick') && !(gone && joins)) order('pick', { k: play.lock }); else lock = play.lock = plan.lock !== null && play.contacts.has(plan.lock) ? plan.lock : null; }
    else if (plan.lock !== lock && (plan.lock === null || play.contacts.has(plan.lock))) lock = play.lock = plan.lock;
    const m = me(); if (m && (bill.lead('speed') !== my() || plan.conn.thr !== null || captain?.evading)) play.thr = m.thr; // whoever does not have the speed sees what it is
  }

  // ---- stations
  const nameOf = (id) => (id === my() ? 'You' : bill.people.find((p) => p.id === id)?.name ?? '?');
  const staffed = () => Object.fromEntries(DUTIES.map((d) => { const c = bill.charge(d); return [d, c.by === 'crew' ? 'CREW' : c.ids.map(nameOf).join(', ').toUpperCase()]; }));
  const sit = (post) => { if (joins) mate.send('sit', { post }); else { captain.sit(my(), post); settle(); } }, rise = () => { if (joins) mate.send('stand'); else { captain.stand(my()); settle(); } };
  // The watch bill says who sits where, and here the body follows: at once, also from one end of the room to the other, so that nobody has to run
  function settle() {
    if (!ship) return; const want = bill.seatOf(my()), have = ship.post?.id ?? null; if (want === have || (!want && have && !stationOf(have))) return; if (have) ship.use(); ship.keys.clear(); release();
    if (want) { const p = next.posts.find((q) => q.id === want); ship.who.climb = null; ship.who.at = [...p.at]; ship.who.yaw = p.facing; ship.use(undefined, { kind: 'post', post: p }); }
  }
  const release = () => { for (const k of [...play.keys]) play.keys.delete(k); };
  const mine = () => (ship?.post && stationOf(ship.post.id) ? [stationOf(ship.post.id)] : []), may = (o) => { const no = bill.may(my(), o); return no ? refusal(bill, no, o) : null; };
  const asked = () => { const s = bill.seatOf(my()), q = s && bill.wish(s); return q && q !== my() ? q : null; };
  function use() { const o = ship.near(); if (ship.post) { if (stationOf(ship.post.id)) rise(); else ship.use(); } else if (o?.kind === 'post' && stationOf(o.post.id)) sit(o.post.id); else if (o?.off) { say(`${o.name}: ${o.off}`, 'bad'); } else ship.use(); }

  // ---- what the screens and the table show: the captain's own picture of the match, nothing more
  const known = new Map();
  function feed(s, to = ship) {
    const st = to.state, m = s?.me; if (!m) return; st.now = Math.max(0, s.now); const own = (st.me ??= {}); for (const k in own) if (!(k in m)) delete own[k]; Object.assign(own, m); /* what is over is no longer sent: a missile that has gone must not go on leaving on the table */ st.tp = s.tp ?? []; st.ml = s.ml ?? []; st.sd = s.sd?.filter((d) => d.o) ?? []; st.lost = new Set(m.xp ?? []); copy();
    st.c = [...play.contacts.values()].filter((q) => !q.friend).map((q) => { if (q.l === 2) return q; const f = q.fix, b = q.b ?? 0, far = 1500; return { ...q, x: f?.x ?? q.x ?? m.x + Math.sin(b) * far, z: f?.z ?? q.z ?? m.z - Math.cos(b) * far, y: q.y ?? -60, err: f?.err ?? 700, vague: !f && q.x === undefined }; });
    for (const q of st.c) { const w = known.get(q.k); if (w === undefined) note(`New contact ${to.displays.name(q)}, bearing ${Math.round((bearingTo(m, q) * 180) / Math.PI + 360) % 360}`, INK.amber); else if (w !== q.l && q.l === 2) note(`${to.displays.name(q)} fixed`, INK.red); known.set(q.k, q.l); }
  }

  // The rooms are made, and drawn once behind the game's own picture, as soon as the boat is there: so nothing has to be built at the moment somebody goes inside
  function board() { if (ship) return;
    // Made over several pictures: first its programs, beside the page, then 16 drawings with the eye in four places, one in each picture. Called for every picture until the boat is there
    if (!made) { const b = (made = { ship: createAboard(kit, { terrain: game.terrain, order }), go: false, n: 0 }), go = () => { b.go = true; }; b.ship.ready(stage.renderer).then(go, (e) => { faults.report('The programs of the boat', e); go(); }); setTimeout(go, 20_000); return; }
    if (!made.go) return; if (made.n < 16) { const b = made.ship; if (!made.n) feed(interp.latest, b); b.who.at[2] = [-13.6, -26, -9, -13.6][made.n++ >> 2]; b.step(0.02); b.render(stage.renderer); return; }
    ship = made.ship; ship.ways.ask = orders; ways = outside(ship, { stage, me, say, captain: () => (joins ? null : captain), people: others, ask: (id, open) => mate.send('act', { m: { t: 'act', a: 'way', id, open } }), plan: () => plan, inside: () => inside }); feed(interp.latest); broken.warm(stage.renderer); if (!inside) { rehearse = 4; box.hidden = false; box.style.opacity = 0.01; document.body.classList.add('aboard'); words(); } if (soon) { soon = false; enter(true); } if (joins) { enter(true); say('You are aboard. Point and full stop take you from station to station', 'good'); } }
  const rehearsed = () => { rehearse = 0; box.style.opacity = ''; if (!inside) document.body.classList.remove('aboard'); };
  // Inside and outside. Whoever sits at a station stays there: from outside the boat is steered, or fought, with just the keys of that station
  function enter(on) {
    if (on === inside || (on && !me())) return; if (on) { board(); if (!ship) { soon = true; say('The way in is not ready yet. It opens by itself in a moment'); return; } if (inside) return; } if (rehearse) rehearsed(); inside = on; box.classList.toggle('out', !on); document.body.classList.toggle('aboard', on); ship.keys.clear(); release(); if (on && hud.bigMap) hud.toggleMap(); if (on) { play.chase = null; if (play.scan) game.press('KeyE'); } else ship.closer(false); words();
  }
  const html = (el, t) => { if (el.dataset.t !== t) { el.dataset.t = t; el.innerHTML = t; } };
  const keysHtml = (l) => l.map(([k, t]) => `<div><dt>${k.split(' ').map((q) => `<kbd>${q}</kbd>`).join('')}</dt><dd>${t}</dd></div>`).join('');
  // Beside the one thing that E means: what else is within reach, so that it is plain that looking at it is all it takes. And the mark on the thing itself
  function also(o) { const l = ship.beside(o).slice(0, 2); return l.length ? `<small class="also">${o ? 'or look at' : 'look at'} ${l.map((q) => ({ door: 'the door', ladder: q.name.includes('up') ? 'the ladder above you' : 'the hole in the deck', post: q.post?.name })[q.kind] ?? q.name).join(', ')}</small>` : ''; }
  function aim(o) { const q = o?.at && inside ? ship.onScreen(o.at) : null; mark.hidden = !q; if (q) { mark.style.left = `${q[0] * 100}%`; mark.style.top = `${q[1] * 100}%`; mark.classList.toggle('off', !!o.off); } }
  function words() {
    if (!game.round && !waiting) { box.hidden = true; return; } box.hidden = false; const crewed = bill.size > 1 || joins, sits = mine()[0], post = ship?.post, o = ship && !post && inside ? ship.near() : null;
    html(big, game.round && !(joins && mate.lost) ? '' : esc(joins && mate.lost && game.round ? 'No word from the captain' : waiting)); dot.hidden = !inside || !!post; box.classList.toggle('table', inside && post?.use === 'table');
    const k = ship && inside && !(o?.kind === 'key') ? myKey() : null, off = ship && inside && callable() ? `<small class="also"><kbd>⌫</kbd> call the launch off</small>` : '';
    box.classList.toggle('keys', !!(k || off)); html(line, !game.round || !inside ? '' : k ? `<kbd>Enter</kbd> ${k.far ? 'have the' : 'turn the'} ${KEYS[k.k].name.toLowerCase()}${k.far ? ' turned' : ''} <small>${Math.max(0, Math.ceil(plan.keys.left))} s to launch</small>${off}` : off && (post || !o) ? `SLBM in ${Math.max(0, Math.ceil(me().ip?.[0] ?? 0))} s${off}` : post ? (ship.screen() ? `<kbd>Click</kbd> ${ship.screenName(ship.screen())}` : post.name) : o ? `<span class="${o.off ? 'off' : ''}"><kbd>E</kbd> ${o.name}${o.off ? ` <small>${o.off}</small>` : ''}</span>${also(o)}` : also(null)); aim(o);
    const extra = post?.use === 'table' ? [['Mouse', 'point'], ['Click', 'touch'], ['Wheel', 'zoom']] : [], fights = sits === 'command' && (bill.size === 1 || bill.charge('weapons').ids.includes(my())) ? [['1', 'torpedo'], ['2', 'missile'], ['3', 'decoy']] : [];
    html(list, !game.round || !ship ? '' : post && inside ? keysHtml([...extra, ...(sits ? STATIONS[sits].help : []), ...fights, [', .', 'other station'], ['Y', 'outside'], ['E', 'get up']]) : inside ? keysHtml([[', .', 'go to a station'], ['`', 'damage control'], ['Y', 'outside']]) : '');
    // Who has what. Somebody alone outside needs none of it: that is the game as it always was
    const show = !!game.round && ship && (crewed || inside); html(roll, !show ? '' : DUTIES.map((d) => { const c = bill.charge(d), sitsHere = c.by === 'seat', alone = bill.size === 1 && !joins && sits !== d, who = c.by === 'crew' || alone ? 'Crew' : c.ids.map(nameOf).map(esc).join(', '); return `<li class="${c.ids.includes(my()) && !alone ? 'mine' : ''} ${sitsHere ? '' : 'thin'}"><b>${STATIONS[d].name}</b>${who}${d === 'weapons' && plan.conn.fire !== 'hold' ? '<em>free to fire</em>' : ''}</li>`; }).join('') + bill.people.filter((p) => p.lost).map((p) => `<li class="thin"><b>${esc(p.name)}</b>line broken</li>`).join(''));
    const q = asked(), tasks = plan.tasks.filter((t) => bill.charge(t.duty).ids.includes(my())), go = bill.suggest(my()), free = crewed && !bill.seatOf(my()) && go;
    html(todo, !show ? '' : [...(q ? [`<kbd>G</kbd> hand your station to ${esc(nameOf(q))}`] : []), ...tasks.map((t) => `Command: ${esc(t.text)}`), ...(free ? [`${STATIONS[stationOf(go)].name} needs somebody`] : [])].map((t) => `<li>${t}</li>`).join(''));
    const dim = crewed && !inside; document.body.classList.toggle('crewed', dim); if (dim) for (const [w, a] of Object.entries(SLOTS)) hud.slots[w]?.el.classList.toggle('others', !!bill.may(my(), a));
  }
  function others() {
    const l = joins ? people.filter((p) => p.id !== mate.id) : [...captain.mates.values()]; return l.filter((p) => !bill.people.find((q) => q.id === p.id)?.lost).map((p) => { const s = bill.seatOf(p.id); p = { ...p, seat: s, climber: climberOf(p) }; if (!s) return { ...p, at: p.out ? null : p.at }; const post = next.posts.find((q) => q.id === s); return ship.watch.list.some((q) => q.id === s) && s !== 'captain' ? { ...p, at: null } : post.pose === 'sit' ? { ...p, at: null } : { ...p, at: post.at, yaw: post.facing, v: 0 }; });
  }
  stage.render = () => {
    const now = performance.now(), real = Math.min(1, (now - last) / 1000), dt = Math.min(0.1, real); last = now; if (joins) mate.step(real, where()); // who is still there goes by the clock, also where pictures come slowly
    if (game.round !== round) { round = game.round; known.clear(); lock = null; if (ship) Object.assign(ship.state, { log: [], names: {}, trail: [], c: [] }); ways?.home(); if (!round && inside) { inside = false; document.body.classList.remove('aboard'); } }
    if (round && !round.watched) { if (me()) board(); if (!joins) { captain.step(real); if (captain.heir) lastNext = { code: captain.next }; } share(); if (ship) { feed(interp.latest); settle(); const o = others(); for (let i = 0; i < 3; i++) ship.watch.other(i, o[i]?.at ? o[i] : null); ship.watch.called(o.slice(0, 3).map((p, i) => [p.at || !p.seat ? `other${i}` : p.seat, p.called ?? null])); const i = o.findIndex((p) => p.seat === 'table' && p.at); ship.mates = { a: i >= 0 && i < 3 ? `other${i}` : null, b: o.some((p) => p.seat === 'missiles') ? 'missiles' : null }; } }
    print.small.classList.toggle('out', !inside); print.update(round && !round.watched ? me() : null, now); if (inside && !me()) { ways.home(); enter(false); } if (back && joins && mate.lost && !game.round && (sought += real) > 20) go(); if (inside && hud.bigMap && hud.strike) { enter(false); say('Outside, to point on the map. Y goes back in'); } /* a target known only by its bearing: the game asks for a place */ words(); if (rehearse && --rehearse === 0) rehearsed(); through.step(inside ? null : ship, me(), dt); broken.step(inside ? null : ship, interp.latest?.hk, dt); news.step(dt, me()); if (!inside) { ways?.idle(dt); lids(dt); draw(); return; }
    ship.step(dt); ways.step(dt); lids(dt); hear(dt); const began = performance.now(); if (!ship.deck.active) ship.watchOutside(dt, stage); ship.deck.render(draw, () => ship.render(stage.renderer), ship.cam); cost += (performance.now() - began - cost) * 0.05;
  };

  // ---- keys and mouse. These listeners come before those of the game and keep from it what is not for it: what moves somebody on foot, and what another station does
  const stop = (e) => { e.stopImmediatePropagation(); e.preventDefault(); }, free = (e) => e.code === 'Escape' || e.code === 'KeyG' || /^(Control|Meta|Alt|F\d)/.test(e.code) || e.ctrlKey || e.metaKey || e.altKey;
  const talk = createPortTalk({ game, me, say, may: () => may('speed'), order: (m) => orders(m) }), damage = news.heard; news.heard = (ev) => { damage(ev); talk.heard(ev); const s = port.heard(ev); if (s) { const p = s.from, w = sound.at(p.x, p.y, p.z, s.k === 'abm' ? 3500 : undefined); if (s.k === 'abm') sound.salvo(w); else if (s.k === 'sam') sound.dart(w); } };
  addEventListener('keydown', (e) => {
    if (!ship && made && e.code === 'KeyY' && !e.repeat && me() && game.playing() && !/INPUT|SELECT/.test(e.target.tagName)) { stop(e); enter(true); return; } // remembered until the way in is ready
    if (!game.round || !ship || !me() || /INPUT|SELECT/.test(e.target.tagName) || !game.playing()) return; const once = !e.repeat;
    if (e.code === 'KeyG' && asked()) { stop(e); if (once) { if (joins) mate.send('give'); else { captain.give(my()); settle(); } } return; } if (free(e)) return;
    if (e.code === 'Backquote') { stop(e); if (once && e.shiftKey && !joins && game.session?.alone) game.session.worker.postMessage({ hit: { z: -31, a: 1.25 } }); else if (once) showPrint(); return; } // the damage blueprint
    if (talk.key(e)) { stop(e); return; } // the naval port
    const code = codeOf(e), what = orderOf(code), flying = play.fly || play.scan || play.chase || hud.bigMap; // whoever flies, or rides along with something, uses the keys for that
    if (!inside && ownKey(e.code, code, { strike: hud.bigMap ? hud.strike : null, flying })) return;
    if (e.code === 'KeyY') { stop(e); if (once) enter(!inside); return; }
    if ((e.code === 'Comma' || e.code === 'Period') && (inside || bill.size > 1)) { stop(e); if (once && ship.deck.active) say('Climb down into the boat first', 'bad'); else if (once) sit(bill.next(my(), e.code === 'Period' ? 1 : -1)); return; }
    if (e.code === 'Backspace' && inside && callable()) { stop(e); if (once) order('calloff'); return; } if (e.code === 'Enter') { stop(e); if (once) { if (turnKey()) return; if (plan.strike.length && !bill.may(my(), 'missile') && plan.tasks.some((t) => t.kind === 'strike')) order('launch'); else if (plan.route.length && !bill.may(my(), 'rudder')) order('steer', { on: !plan.conn.steering }); } return; }
    if (!inside) { if (what && !play.fly) { const no = may(what); if (no) { stop(e); if (once) say(hud.bigMap && hud.strike === 'plan' ? `${no}. SEND TO WEAPONS on the chart table passes your plan on` : no, 'bad'); } } return; }
    if (e.code === 'KeyE') { stop(e); if (once) use(); return; } if (e.code === 'KeyL') { stop(e); if (once) say({ white: 'White light', night: 'Night light', reserve: 'Emergency light' }[ship.lit()]); return; }
    if (!ship.post && (WALKING.has(e.code) || e.code === 'Space' || e.code === 'KeyC')) { stop(e); ship.keys.add(e.code); return; } if (!what) { if (!/^Shift/.test(e.code)) stop(e); return; }
    const no = may(what); if (no) { stop(e); if (once) say(no, 'bad'); return; } if (e.repeat) { if (!WALKING.has(e.code)) e.preventDefault(); return; }
    if (LOCKED.has(code) && !play.lock) { stop(e); say('Choose a target first, with T or X or at the table', 'bad'); return; } if (OUTSIDE.has(code)) { enter(false); say('Outside. Y goes back in'); }
  }, true);
  addEventListener('keyup', (e) => { ship?.keys.delete(e.code); }, true); addEventListener('blur', () => ship?.keys.clear(), true);
  addEventListener('mousemove', (e) => { if (print.open && document.pointerLockElement) { e.stopImmediatePropagation(); print.point(e.movementX, e.movementY); return; } if (!inside || !document.pointerLockElement || !game.playing()) return; e.stopImmediatePropagation(); if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) ship.look(e.movementX, e.movementY); }, true);
  addEventListener('mousedown', (e) => {
    if (print.open && document.pointerLockElement) { stop(e); if (e.button === 0) print.click(); return; }
    if (!document.pointerLockElement || !game.playing()) return; if (!inside) { if (e.button === 0 && ship && me() && !hud.bigMap && !play.fly && !play.kill) { const no = may('torpedo'); if (no) { stop(e); say(no, 'bad'); } } return; }
    stop(e); if (e.button === 2) ship.closer(true); else if (e.button === 0) { if (ship.atKey && turnKey()) return; if (ship.press() || (ship.post && ship.camera())) sound.click(); else if (!ship.post && ship.near()) use(); }
  }, true);
  addEventListener('mouseup', (e) => { if (inside && e.button === 2) ship.closer(false); }, true); addEventListener('wheel', (e) => { if (!inside) return; e.stopImmediatePropagation(); ship.wheel(e.deltaY * (e.deltaMode === 1 ? 33 : 1)); }, { capture: true, passive: true });
  await port.warm();
  window.aboard = { enter, order, sit, rise, get bill() { return bill; }, get captain() { return captain; }, get mate() { return joins ? mate : null; }, stationOf, THROTTLES, get plan() { return plan; }, get ship() { return ship; }, get inside() { return inside; }, get cost() { return cost; } }; return window.aboard;
}
