// Several people in one submarine. The captain's page is the only one with a place in the match. What it is sent goes on to the others as it is, and what they order comes back to it, is held
// against the station rules and then goes to the match as the boat's own order. So every one of the crew has the whole game on their own page (the boat from outside, its chart, its instruments),
// while the match, its host and the other players notice nothing of it. Nothing here draws (test/aboard-share.test.js plays it with a real match).
//   mate -> captain:  hello { id, run }, at { at, yaw, v, out }, in {..}, act {..}, sit { post }, stand, give, order { kind, data, no }, bye { leave }
//   captain -> mates: m { m } (a message of the match), plan { bill, plan, people, ack, heir, next }, word { text, how }, taken, keep { k } (for the next in command), gone
//   next in command -> captain: standby { code }.   Every message of a captain says which boat it is and how often command has changed (term): the higher one counts
// `line` carries the messages: { send(m), take(f), close() }. windows() joins the windows of one browser, and crewline.js joins computers.
import { Slimmer, Filler } from '../../net/slim.js';
import { faultOf } from '../../net/check.js';
import { createDiveGate } from './divegate.js';
import { PLAN, THROTTLES, wrapAngle } from '../../sim/constants.js';
import { factsFrom, noBallistic, noMissile } from '../../sim/orders.js';
import { MOST, STATIONS, orderOfAct, ownersOf, stationOf } from './stations.js';
import { views } from './camlist.js';
import { KEYS, createKeys, nuclear } from './launchkeys.js';
import { DEPTHS, UP, FIRE, createCrew, freshConn } from './crewwork.js';

export const WHY = { off: 'not in this match', gone: 'its doors are destroyed', empty: 'none left', wait: 'not ready', deep: 'too deep', near: 'too near', outside: 'outside the map', shallow: 'sea too shallow', below: 'target too deep', spot: 'no place' };
export function windows(name = 'subgame.boat') { const c = new BroadcastChannel(name); return { send: (m) => c.postMessage(m), take: (f) => { c.onmessage = (e) => f(e.data); }, close: () => c.close() }; }
const LISTS = ['route', 'marks', 'strike'], STRIKES = ['missile', 'icbm', 'deep'], num = Number.isFinite, freshPlan = () => ({ route: [], marks: [], strike: [], lock: null, conn: freshConn(), tasks: [], names: {}, views: views(null), keys: null });
const clean = (l, most = 12) => (Array.isArray(l) ? l.filter((q) => num(q?.x) && num(q?.z)).slice(0, most).map(({ x, z, t, w, k, why }) => ({ x, z, ...(typeof t === 'string' && { t: t.slice(0, 6) }), ...(STRIKES.includes(w) && { w }), ...(k !== undefined && { k }), ...(typeof why === 'string' && { why: why.slice(0, 40) }) })) : []);
const three = (a) => String(Math.round(((a * 180) / Math.PI + 360) % 360) % 360).padStart(3, '0');
// Why somebody may not, in words: whose work it is and who does it now
export function refusal(bill, why, order) {
  if (why === 'no station') return 'Sit down at a station first'; if (why === 'not aboard') return 'You are not aboard'; if (why === 'other pilot') return 'The other pilot has that';
  const duty = ownersOf(order)[0]; if (!duty) return 'Not from this station'; const c = bill.charge(duty), names = c.ids.map((id) => bill.people.find((p) => p.id === id)?.name).filter(Boolean); return `${STATIONS[duty].name} does that${names.length ? `: ${names.join(', ')}` : ', and the crew has it now'}`;
}

// The captain's side. does: {
//   raw(m)                send to the match        off()     what the match leaves out      terrain
//   match()               { id, round } for somebody who comes aboard during a match, or null
//   at()                  where the captain stands: { at, yaw, v, out }     active() is the captain inside, so that the crew works by itself
//   say(text, how)        to the captain           fire(code) let the captain's page do a key of a mate that only a page can work out (none so far)
// }
//   kept()                what the next in command needs to go on without this page (hosting.js), or null      heir(on) is there somebody?
//   usurped()             somebody else has taken command meanwhile, because this page was not heard from
// from: { boat, term, plan } when command was taken over
export function createCaptain(out, bill, does, from = {}) {
  const boat = from.boat ?? Math.random().toString(36).slice(2, 10), term = from.term ?? 1, line = { ...out, send: (m) => out.send({ ...m, boat, term }) }; let heir = null, keepAt = -9, askAt = -99, asked = -9, real = 0, resumed = !!from.plan;
  const mates = new Map(), inputs = new Map(), crew = createCrew(); let plan = from.plan ? { ...freshPlan(), ...from.plan } : freshPlan(), latest = null, thr = null, sentKey = '', sentAt = -1e9, manual = -1e9, told = '', toldAt = -1e9, clock = 0, last = null, serial = 1, had = null;
  const CAPTAIN = bill.people[0].id, name = (id) => bill.people.find((p) => p.id === id)?.name ?? 'Somebody', word = (to, text, how = '') => (to === CAPTAIN ? does.say(text, how) : line.send({ t: 'word', to, text, how }));
  const tell = (ids, text, how) => { for (const id of ids.length ? ids : [CAPTAIN]) word(id, text, how); }, both = (duty, text, how) => tell([...new Set([...bill.charge(duty).ids, ...bill.charge('command').ids])], text, how);
  const act = (a, data) => does.raw({ t: 'act', ...data, a }), dirty = () => { told = ''; }, keys = createKeys(); keys.resume(plan.keys);
  const onDeck = () => [does.at(), ...mates.values()].filter((p) => p.top).length, dive = createDiveGate((text, how) => tell([CAPTAIN, ...mates.keys()], text, how)), lie = () => ({ depth: -(latest?.me?.y ?? -99), out: onDeck(), shut: does.sealed?.() ?? true }); // how things stand for a dive

  // ---- orders of command: done by whoever has that station, or at once by the crew
  function task(kind, duty, text, done) { plan.tasks = plan.tasks.filter((q) => q.kind !== kind); const to = bill.charge(duty); if (to.by !== 'seat') return false; const t = { id: serial++, kind, duty, text, at: clock, done }; plan.tasks.push(t); for (const id of to.ids) word(id, `Command: ${text}`, 'good'); return true; }
  const drop = (...kinds) => { plan.tasks = plan.tasks.filter((t) => !kinds.includes(t.kind)); };
  function command(id, d) {
    const c = plan.conn, me = latest?.me, own = (duty) => bill.charge(duty).ids.includes(id) && bill.charge(duty).by === 'seat'; if (!me?.alive) return;
    if (Number.isInteger(d.thr) && d.thr >= 0 && d.thr < THROTTLES.length) { const v = d.thr; if (!task('thr', 'helm', `speed ${THROTTLES[v].name}`, { thr: v }) ) { c.thr = v; manual = -1e9; } }
    if (num(d.depth)) { const v = d.depth <= UP ? UP : Math.min(400, Math.max(DEPTHS[0], d.depth)); if (!task('depth', 'helm', v === UP ? 'surface' : `depth ${Math.round(v)} m`, { depth: v })) { c.depth = v; manual = -1e9; } }
    if (num(d.course)) { const v = wrapAngle(d.course); c.steering = false; if (!task('course', 'helm', `course ${three(v)}`, { course: v })) { c.course = v; manual = -1e9; } }
    if (d.fire in FIRE) { if (d.fire === 'target' && !plan.lock) { word(id, 'Choose a target first', 'bad'); return; } drop('fire'); c.fire = d.fire; if (d.fire !== 'hold') task('fire', 'weapons', d.fire === 'free' ? 'weapons free' : `engage ${plan.names[plan.lock] ?? 'the target'}`, {}); else if (!own('weapons')) for (const q of bill.charge('weapons').ids) if (q !== id) word(q, 'Command: hold fire', 'bad'); }
    if (typeof d.guard === 'boolean') c.guard = d.guard;
    if (d.ping && !task('ping', 'sonar', 'one active ping', { ping: 1 })) { if (me.pcd > 0) word(id, 'Ping is recharging', 'bad'); else act('ping'); }
    if (typeof d.quiet === 'boolean' && d.quiet !== !!me.qo && !task('quiet', 'engineering', d.quiet ? 'rig for silent running' : 'end silent running', { quiet: d.quiet })) { act('quiet'); if (d.quiet && (c.thr ?? me.thr) > 2) c.thr = 2; }
  }
  // Has what was ordered been done?
  function settle(me) {
    const met = { thr: (v) => me.thr === v, depth: (v) => Math.abs(-me.y - v) < 6, course: (v) => Math.abs(wrapAngle(me.h - v)) < 0.07, ping: () => me.pcd > 0, quiet: (v) => !!me.qo === v, fire: () => false, strike: () => !plan.strike.length, steer: () => plan.conn.steering };
    plan.tasks = plan.tasks.filter((t) => { if (met[t.kind]?.(t.done[t.kind])) { tell(bill.charge('command').ids, `${STATIONS[t.duty].name}: ${t.text}, done`, 'good'); return false; } if (clock - t.at > 90 && t.kind !== 'strike' && t.kind !== 'fire') return false; if (t.kind === 'fire' && plan.conn.fire === 'hold') return false; return true; });
  }
  // A station has changed hands: open orders go to the crew if it takes over, and a player who takes over starts from what is, not from what the crew had been told
  function handOver() {
    const by = {}; for (const d of ['helm', 'weapons', 'sonar', 'engineering']) by[d] = bill.charge(d).by === 'seat' ? bill.charge(d).ids.join() : ''; if (had) {
      if (by.helm && !had.helm) Object.assign(plan.conn, { thr: null, depth: null, course: null, steering: false }); if (had.helm && by.helm !== had.helm) { manual = -1e9; for (const [id, m] of inputs) if (bill.may(id, 'rudder')) Object.assign(m, { rud: 0, dive: 0 }); }
      for (const t of [...plan.tasks]) if (had[t.duty] && !by[t.duty]) { drop(t.kind); if (['thr', 'depth', 'course'].includes(t.kind)) plan.conn[t.kind] = t.done[t.kind]; else if (t.kind === 'ping') act('ping'); else if (t.kind === 'quiet' && !!latest?.me?.qo !== t.done.quiet) act('quiet'); }
      if (by.helm !== had.helm || by.weapons !== had.weapons) dirty();
    } had = by;
  }

  const strikeWhy = (p) => { const m = latest?.me; if (!m) return 'wait'; const f = factsFrom(m, does.off()); return p.w === 'missile' ? noMissile(f, false, { x: p.x, z: p.z, depth: 1 }) : noBallistic(f, p.w === 'deep', p, does.terrain); };
  const judge = () => { for (const p of plan.strike) { const w = strikeWhy(p); if (w) p.why = WHY[w] ?? w; else delete p.why; } };
  function launch(id) {
    let sent = 0; judge(); const big = plan.strike.filter((p) => !p.why && p.w !== 'missile').slice(0, PLAN.nukes);
    if (big.length) { // everything with a silo goes as one strike, for which two keys are turned (launchkeys.js); cruise missiles on the plan go with it
      if (!bill.once(id, 'icbm', 'strike')) return; const go = plan.strike.filter((p) => big.includes(p) || (!p.why && p.w === 'missile')), shots = go.map((p, i) => ({ k: { missile: 'm', icbm: 'n', deep: 'd' }[p.w], x: p.x, z: p.z, i, ...(p.w === 'missile' && { depth: 1, ...(typeof p.k === 'string' && { lock: p.k }) }) }));
      act('plan', { shots }); authorise({ a: 'plan', shots }); plan.strike = plan.strike.filter((p) => !go.includes(p)); sent = go.length;
    } else for (const p of [...plan.strike]) { if (p.why) continue; if (!bill.once(id, p.w, `${Math.round(p.x)} ${Math.round(p.z)}`)) continue; act('missile', { x: p.x, z: p.z, depth: 1, seek: true }); plan.strike.splice(plan.strike.indexOf(p), 1); sent++; break; } // one missile at a time: the hatches need a moment
    if (sent) both('weapons', `Launch ordered${plan.strike.length ? `, ${plan.strike.length} to go` : ''}`, 'good'); else word(id, plan.strike[0]?.why ? `Cannot launch: ${plan.strike[0].why}` : 'No targets set', 'bad'); if (!plan.strike.length) drop('strike');
  }

  // ---- the two launch keys. hands: who of those inside has the station of each
  const inside = (id) => (id === CAPTAIN ? !does.at().out : mates.has(id) && !mates.get(id).out), hands = () => ({ a: bill.charge(KEYS.a.duty).ids.filter(inside), b: bill.charge(KEYS.b.duty).ids.filter(inside) });
  const silos = () => [latest?.me?.ip, ...(latest?.me?.iq ?? [])].filter(Boolean);
  function authorise(m) { if (!nuclear(m) || silos().length || keys.on) return; const l = m.a === 'plan' ? m.shots.filter((q) => q.k === 'n' || q.k === 'd') : [m], h = hands(); keys.ask(l.length, l.map((q) => q.i).filter(Number.isInteger)); tell([...new Set([...h.a, ...h.b])].filter((id) => h.a.length + h.b.length), 'Missile preparing. Turn your launch key', 'good'); dirty(); }
  const callOff = () => act(latest?.me?.sp ? 'plan' : 'icbm', { off: true });
  function turnKeys(dt) {
    if (!keys.on) { plan.keys = null; return; } const l = silos(), h = hands(), was = JSON.stringify(plan.keys), all = [...new Set([...h.a, ...h.b])], to = (t, how) => { if (all.length) tell(all, t, how); };
    for (const e of keys.step(dt, { left: l.length ? Math.min(...l.map((q) => q[0])) : null, n: l.length, hands: h })) {
      if (e.e === 'back') to(`${KEYS[e.k].name} sprang back. Both have to be turned within a few seconds`, 'bad'); else if (e.e === 'go') to('Both keys turned. Launch released', 'good');
      else if (e.e === 'late') { to('No release. The launch is called off and the missiles stay aboard', 'bad'); if (latest?.me?.sp && e.ids.length) act('plan', { aim: e.ids.map((i) => ({ i, off: true })) }); else callOff(); }
    }
    plan.keys = keys.state(); if (JSON.stringify(plan.keys) !== was) dirty();
  }
  // What somebody does to the boat's common plan. kind: pick, route, marks, strike, steer, propose, launch, crew
  const NEED = { pick: 'pick', route: 'route', marks: 'mark', strike: 'strike', steer: 'route', propose: 'strike', launch: 'missile', crew: 'crew' };
  function order(id, kind, data = {}) {
    if (kind === 'view') { plan.views = views(data?.views); dirty(); return; } /* the displays are for everybody */
    if (kind === 'key') { if (keys.on && !keys.released && !keys.turn(id, hands(), data?.k === 'a' || data?.k === 'b' ? data.k : null, !!data?.far)) { const d = KEYS[data?.k]; if (d && !hands()[data.k].includes(id)) word(id, refusal(bill, 'other station', d.duty === 'command' ? 'strike' : 'icbm'), 'bad'); } turnKeys(0); dirty(); return; }
    if (kind === 'calloff') { if (!silos().length) return; if (bill.may(id, 'strike') && bill.may(id, 'icbm')) { word(id, refusal(bill, 'other station', 'icbm'), 'bad'); return; } keys.clear(); callOff(); both('weapons', 'Launch called off', 'bad'); dirty(); return; }
    if (!NEED[kind] || !data) return; const may = kind === 'steer' && data.on ? bill.may(id, 'route') && bill.may(id, 'rudder') : bill.may(id, NEED[kind]); if (may) { word(id, refusal(bill, may, NEED[kind]), 'bad'); return; } dirty();
    if (kind === 'pick') plan.lock = typeof data.k === 'string' ? data.k.slice(0, 20) : null; else if (LISTS.includes(kind)) { plan[kind] = clean(data.list, kind === 'strike' ? 5 : 12); if (kind === 'route' && !plan.route.length) { plan.conn.steering = false; drop('steer'); } if (kind === 'strike') { drop('strike'); judge(); } }
    else if (kind === 'steer') { const at = bill.charge('helm'); if (!data.on) { plan.conn.steering = false; drop('steer'); } else if (!plan.route.length) word(id, 'Set a point first', 'bad'); else if (at.by === 'seat' && !at.ids.includes(id)) task('steer', 'helm', 'steer the plotted course, Enter lets the autopilot do it', {}); else { plan.conn.steering = true; plan.conn.course = null; manual = -1e9; drop('steer'); both('helm', 'Steering the plotted course', 'good'); } }
    else if (kind === 'propose') { if (!plan.strike.length) word(id, 'Set a target first', 'bad'); else if (bill.charge('weapons').by === 'seat' && !bill.charge('weapons').ids.includes(id)) { task('strike', 'weapons', `${plan.strike.length} missile target${plan.strike.length > 1 ? 's' : ''}, Enter launches`, {}); word(id, 'Sent to weapons', 'good'); } else launch(id); }
    else if (kind === 'launch') launch(id); else command(id, data);
  }

  // ---- steering: one message for the whole boat, made from those who have each part of it
  function input(id, m) {
    const was = inputs.get(id), lead = bill.lead('speed') === id; inputs.set(id, m); if (lead && Number.isInteger(m.thr) && (!was || m.thr !== was.thr) && m.thr !== thr) { thr = m.thr; if (was) plan.conn.thr = null; } // only a change counts: a page that is merely looking on follows the boat
    if (bill.lead('rudder') === id && m.rud) { if (plan.conn.steering) both('helm', 'Manual steering', ''); Object.assign(plan.conn, { course: null, steering: false }); manual = clock; } if (bill.lead('depth') === id && m.dive) { plan.conn.depth = null; manual = clock; }
    pulse(0);
  }
  const busyCrew = () => bill.size > 1 || does.active() || onDeck() > 0, ordered = () => { const c = plan.conn; return c.steering || c.thr !== null || c.depth !== null || c.course !== null || c.fire !== 'hold'; };
  function pulse(dt) {
    turnKeys(dt); if (inputs.get(bill.lead('depth'))?.dive > 0) dive.off(); { const d = plan.conn.depth, oy = -(latest?.me?.y ?? 0); dive.step(dt, { ...lie(), want: inputs.get(bill.lead('depth'))?.dive < 0 || (bill.charge('helm').by !== 'seat' && d !== null && d > oy + 1.2) }); } const s = latest, c = plan.conn, helmSeat = bill.charge('helm').by === 'seat', works = busyCrew(); const alone = bill.size === 1 && !works && !ordered(); if (!s?.me || (alone && !sentKey)) return; let stick = null; // alone again: one last message lets go of what others held, then the page steers by itself
    if (dt > 0 && s.me.alive && (works || ordered())) {
      const o = crew.step(s, { conn: c, route: plan.route, target: plan.lock, off: does.off(), terrain: helmSeat || !works ? null : does.terrain, rigging: dive.wait, does: { helm: !helmSeat || c.steering, weapons: bill.charge('weapons').by !== 'seat' }, guard: { helm: works && c.guard && !helmSeat && clock - manual > 8, weapons: works && c.guard } }, dt);
      stick = o.stick; if (crew.evading && stick?.dive < 0) dive.rush(lie()); for (const [a, data] of o.acts) if (bill.once('crew', orderOfAct(a), a === 'torpedo' ? '' : a)) act(a, data); for (const [text, how] of o.said) both(/orpedo away|ecoy|fire/.test(text) ? 'weapons' : 'helm', text, how); last = stick; settle(s.me); if (o.acts.length || o.said.length) dirty();
    } else if (dt > 0) last = null;
    stick ??= last; const who = (k) => inputs.get(bill.lead(k)), pilot = who('rudder'), diver = who('depth'), guns = who('anti'), sky = who('sam'), eye = who('scan');
    if (stick?.thr !== undefined && stick.thr !== null) thr = stick.thr; const any = (k, what) => [...inputs].find(([id, m]) => m[what] !== undefined && !bill.may(id, k))?.[1], fly = any('air', 'fly'), fish = any('guide', 'fish');
    const m = { t: 'in', ...(thr !== null && { thr }), rud: pilot?.rud || stick?.rud || 0, dive: diver?.dive || stick?.dive || 0, auto: guns?.auto ?? true, autoSam: sky?.autoSam ?? c.fire === 'free', ...(eye?.scan !== undefined && { scan: eye.scan, drud: eye.drud, ddive: eye.ddive, dthr: eye.dthr }), ...(fly && { fly: fly.fly }), ...(fish && { fish: fish.fish, frud: fish.frud, fdive: fish.fdive }) };
    if (m.dive < 0 && dive.wait) m.dive = 0; // an emergency dive is an order of its own and does not wait
    const key = JSON.stringify(m), since = performance.now() - sentAt; if (key === sentKey && since < (m.fly || m.scan !== undefined ? 45 : 450)) return; sentKey = alone ? '' : key; sentAt = performance.now(); does.raw(m);
  }

  // The last gate for everything that changes the boat, whoever it comes from and however it was asked for. Quietly: the page says it first
  function gate(id, m) { if (m.a === 'way') { const no = typeof m.id === 'string' && does.way ? does.way(m.id.slice(0, 40), !!m.open, id) : null; if (no) word(id, no, 'bad'); dirty(); return; } const o = orderOfAct(m.a), no = o ? bill.may(id, o) : 'other station'; if (no) { word(id, refusal(bill, no, o), 'bad'); return; } if (bill.size > 1 && m.a !== 'dc' /* two different wishes for the repairs, and the same one twice does no harm */ && !bill.once(id, o, `${m.a} ${m.n ?? ''}`)) return; if (bill.size > 1 && (o === 'torpedo' || o === 'missile' || o === 'hyper')) drop('fire'); const go = () => { does.raw(m); authorise(m); }; if (m.a === 'plunge' && !latest?.me?.dvt) dive.rush(lie(), go, true); else go(); }

  // ---- the others
  const send = (m, f) => line.send({ t: 'm', to: m.id, m: f });
  function welcome(m) { const now = does.match(); m.slim = new Slimmer(); m.in = false; if (!now) return; send(m, { t: 'joined', id: now.id }); if (now.round) { send(m, now.round); m.in = true; } dirty(); }
  const lost = (m) => { inputs.delete(m.id); };
  out.take((q) => { if (q?.boat && q.boat !== boat) return; if (q?.t === 'plan' && q.term > term) { does.usurped?.(); return; } if (q && typeof q === 'object' && !faultOf(q)) { hear(q); handOver(); } });
  function hear(q) {
    if (typeof q.id !== 'string') return; if (q.t === 'ask') { dirty(); inform(); return; } let m = mates.get(q.id);
    if (q.t === 'hello') {
      if (m && m.run !== q.run && clock - m.seen < 2) { line.send({ t: 'taken', to: q.id, run: q.run }); return; } // a second window that was copied from the first
      if (!m) { if (mates.size >= MOST - 1) { word(q.id, 'The boat is full', 'bad'); return; } let n = 2; while (bill.people.some((o) => o.name === `Crew ${n}`)) n++; m = { id: q.id, name: bill.people.find((p) => p.id === q.id)?.name ?? `Crew ${n}`, at: null, yaw: 0, v: 0, no: 0 }; mates.set(q.id, m); bill.board(q.id, m.name); does.say(`${m.name} has come aboard`, 'good'); }
      else if (bill.people.find((p) => p.id === q.id)?.lost) does.say(`${m.name} is back`, 'good'); m.run = q.run; m.seen = clock; bill.heard(q.id); welcome(m); return;
    }
    if (!m || (q.run && q.run !== m.run)) return; const away = bill.people.find((p) => p.id === q.id)?.lost; m.seen = clock; if (q.t === 'bye') { lost(m); if (q.leave) { bill.leave(m.id); mates.delete(m.id); } else bill.lose(m.id); does.say(`${m.name} has left the boat${q.leave ? '' : '. Their seat is kept for a moment'}`, ''); dirty(); return; }
    bill.heard(q.id); if (away) { dirty(); does.say(`${m.name} is back`, 'good'); }
    if (q.t === 'at') { if (Array.isArray(q.at) && q.at.length === 3 && q.at.every(num) && num(q.yaw)) Object.assign(m, { at: q.at, yaw: q.yaw, v: num(q.v) ? q.v : 0, called: typeof q.called === 'string' ? q.called.slice(0, 16) : null, out: !!q.out, top: !!q.top, hold: ['fore', 'sail', 'aft'].includes(q.hold) ? q.hold : null, c: Number.isInteger(q.c) ? q.c : undefined }); }
    else if (q.t === 'standby') { if (/^[A-Z]{5}$/.test(q.code)) { m.next = q.code; dirty(); } } else if (q.t === 'in' && q.m?.t === 'in') input(q.id, q.m); else if (q.t === 'act' && q.m?.t === 'act') gate(q.id, q.m); else if (q.t === 'order') { m.no = num(q.no) ? q.no : m.no; order(q.id, q.kind, q.data); dirty(); }
    else if (q.t === 'sit') me.sit(q.id, q.post); else if (q.t === 'stand') { bill.stand(q.id); dirty(); } else if (q.t === 'give') me.give(q.id);
  }
  // Who takes over if this page goes: whoever it was so far, or else the first who is there. They alone get what is needed for it
  function choose() { const ok = (id) => mates.has(id) && !bill.people.find((p) => p.id === id)?.lost; if (heir && !ok(heir)) askAt = real; if (!ok(heir)) { const was = heir; heir = [...mates.keys()].find(ok) ?? null; if (heir !== was) { keepAt = -9; dirty(); does.heir?.(heir !== null); } } if (heir && real - keepAt > 2) { const k = does.kept?.(); if (k) { keepAt = real; line.send({ t: 'keep', to: heir, k }); } } else if (!heir && real - askAt < 30 && real - asked > 2) { asked = real; line.send({ t: 'ask', id: CAPTAIN }); } } // nobody heard from any more: perhaps it is this page that was away, and somebody else has command now
  function inform() {
    if (does.ways) plan.ways = does.ways(); plan.rig = dive.rig || undefined; // about to dive, for those outside
    const b = JSON.stringify([bill.state(), plan]); const people = [{ id: CAPTAIN, ...does.at() }, ...[...mates.values()].map(({ id, at, yaw, v, called, out, top, hold, c }) => ({ id, at, yaw, v, out, ...(called && { called }), ...(top && { top }), ...(hold && { hold, c }) }))], fresh = b !== told || clock - toldAt > 1;
    line.send({ t: 'plan', people, ...(fresh && { heir, next: mates.get(heir)?.next ?? null, coded: !!line.coded, bill: bill.state(), plan, ack: Object.fromEntries([...mates.values()].map((m) => [m.id, m.no])) }) }); if (fresh) { told = b; toldAt = clock; }
  }
  const me = {
    mates, boat, term, get heir() { return heir; }, get next() { return mates.get(heir)?.next ?? null; }, gone() { line.send({ t: 'gone' }); }, plan: () => plan, onDeck, crew, dive, gate: (m) => gate(CAPTAIN, m), order: (kind, data) => { order(CAPTAIN, kind, data); handOver(); }, get evading() { return crew.evading; },
    // The captain's own page wants to steer. As long as nobody else is concerned it goes out as it always did
    input(m) { if (bill.size === 1 && !busyCrew() && !ordered() && !onDeck()) { inputs.set(CAPTAIN, m); thr = m.thr; last = null; sentKey = ''; does.raw(m.dive < 0 && dive.step(0, { ...lie(), want: true }) ? { ...m, dive: 0 } : m); } else input(CAPTAIN, m); },
    sit(id, post) { const how = bill.take(id, post), who = bill.holder(post), what = STATIONS[stationOf(post)]?.name; if (how === 'asked') { word(id, `${name(who)} sits there and has been asked`); word(who, `${name(id)} asks for your station, ${what}. G hands it over`, 'good'); } handOver(); dirty(); return how; },
    stand(id) { bill.stand(id); handOver(); dirty(); },
    give(id) { const post = bill.seatOf(id), to = post && bill.wish(post), ok = bill.give(id); if (ok) { word(to, `${STATIONS[stationOf(post)].name} is yours`, 'good'); handOver(); dirty(); } return ok; },
    // A message of the match, before the captain's own page takes it
    match(m) {
      if (m.t === 'round') { if (!resumed) { plan = freshPlan(); keys.clear(); } resumed = false; crew.reset(); inputs.clear(); thr = null; last = null; dirty(); } if (m.t === 'matchEnd') latest = null;
      if (m.t === 's') { const at = latest?.now ?? m.now; latest = m; clock += Math.min(0.5, Math.max(0, m.now - at)) || 0; for (const q of mates.values()) if (q.in && !line.busy?.(q.id)) send(q, q.slim.pack({ ...m, ...(m.me && { me: { ...m.me } }) })); return Math.min(0.2, Math.max(0, m.now - at)); }
      if (['round', 'ev', 'roundEnd', 'matchEnd'].includes(m.t)) for (const q of mates.values()) { if (m.t === 'round') { q.slim = new Slimmer(); q.in = true; } if (q.in) send(q, m); } return 0;
    },
    pulse, // after the page has taken a snapshot: dt as match() gave it
    step(dt) { real += dt; clock += latest ? 0 : dt; bill.step(dt); bill.heard(CAPTAIN); for (const m of [...mates.values()]) { const p = bill.people.find((q) => q.id === m.id); if (!p) { mates.delete(m.id); lost(m); does.say(`${m.name} has not come back. The crew keeps the station`, ''); } else if (p.lost && inputs.has(m.id)) { lost(m); does.say(`No word from ${m.name}. The crew takes over`, 'bad'); dirty(); } } handOver(); choose(); if (mates.size) inform(); },
    close() { line.close(); },
  };
  return me;
}

// A mate's side. on: { match(m), plan({ bill, plan, people }), word(text, how), standby() opens a line of one's own for the others, promote({ kept, boat, term }) }
// The next in command takes over when the captain says goodbye, when the service that connects players says that the captain's page is not there, or after a silence: a short one between
// windows, a long one between computers, and never while this computer itself is without a connection
export function createMate(line, on, store = globalThis.sessionStorage) {
  const run = Math.random().toString(36).slice(2, 9); let me = null; try { me = store?.getItem('subgame.mate'); } catch { /* not allowed here */ } const named = (id) => { me = id; try { store?.setItem('subgame.mate', id); } catch { /* not allowed here */ } }; if (!me) named(`p${Math.random().toString(36).slice(2, 11)}`);
  const filler = new Filler(); let wait = 0, silent = 9, no = 0, seen = 0, gone = false, boat = null, term = 0, heir = null, next = null, kept = null, bye = false, done = false, ready = false;
  const sure = () => { if (silent <= SHUT) return false; const s = line.state?.(); return bye || (s ? s === 'gone' || (s === 'silent' && silent > LONG) : silent > SHUT + 1); };
  const send = (t, x) => line.send({ t, id: me, run, ...(boat && { boat }), ...x });
  line.take((q) => {
    if (!q || done || q.id || (q.to && q.to !== me) || (q.boat && boat && q.boat !== boat) || q.term < term) return; if (q.boat && !(q.t === 'taken')) { boat = q.boat; if (q.term > term) { term = q.term; kept = null; bye = false; } }
    if (q.t === 'keep') { kept = q.k; return; } if (q.t === 'gone') { bye = true; silent = 9; wait = 0; return; } if (q.t === 'taken') { if (q.run === run) { named(`p${Math.random().toString(36).slice(2, 11)}`); wait = 0; } return; }
    if (q.t === 'word') on.word(String(q.text ?? ''), q.how); else if (q.t === 'm') { silent = 0; on.match(q.m?.t === 's' ? filler.fill(q.m) : q.m); } else if (q.t === 'plan') { if (q.bill && !q.bill.people.some((p) => p.id === me)) { silent = 9; return; } silent = 0; bye = false; if (q.heir !== undefined) { heir = q.heir; next = q.next; if (heir === me && q.coded && !ready) { ready = true; on.standby?.(); } } if (q.ack) seen = q.ack[me] ?? 0; on.plan({ ...q, old: seen < no }); } // old: made before our last order arrived
  });
  globalThis.addEventListener?.('pagehide', () => { if (!done) send('bye'); });
  return {
    get id() { return me; }, send, order(kind, data) { send('order', { kind, data, no: ++no }); }, leave() { gone = true; send('bye', { leave: true }); }, // for good: this page does not ask to come aboard again
    step(dt, who) { if (gone || done) return; silent += dt; if (silent > 5 && line.state?.() === 'open') line.again();
      if (sure()) { if (heir === me && kept) { done = true; on.promote({ kept, boat, term: term + 1 }); return; } if (next && heir !== me) { line.turn?.(next); next = null; } } if (silent > 30 && heir !== me) { boat = null; term = 0; } if ((wait -= dt) > 0) return; wait = silent > SHUT ? 1 : 0.1; if (silent > SHUT) send('hello'); else if (who) send('at', who); }, get lost() { return silent > SHUT; }, get heir() { return heir === me; },
  };
}
const SHUT = 3, LONG = 12;
