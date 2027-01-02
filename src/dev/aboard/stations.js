// Who works where in one submarine, and who may order what. The owner's direction of 1 January 2027: a station has its own work, the helm never fires, and what nobody has taken goes to somebody
// else or to the crew, so that one to four people always have the whole boat between them. Nothing here draws or sends anything: the same rules can stand on the host of a match later.
//   duty    the work of one station: helm, command, weapons, sonar, engineering
//   charge  who answers for a duty now: those who sit there, or else the first who stands in for it, or else nobody, and then the crew does it (handson.js)
export const STATIONS = {
  helm: { name: 'Helm', posts: ['helm', 'depth'], help: [['W S', 'speed'], ['A D', 'rudder'], ['Space C', 'rise, dive'], ['⇧ Space', 'emergency surface']] },
  command: { name: 'Tactical command', posts: ['table', 'captain'], help: [['T X', 'choose a target']] },
  weapons: { name: 'Weapons', posts: ['torpedoes', 'missiles', 'defence', 'drones'], help: [['T X', 'target'], ['1', 'torpedo'], ['Tab', 'load'], ['2', 'missile'], ['3', 'decoy'], ['6', 'anti-missile']] },
  sonar: { name: 'Sonar', posts: ['sonar', 'flank', 'tracks', 'log', 'chart', 'radio'], help: [['T X', 'contact'], ['F', 'active ping'], ['H', 'towed array'], ['R', 'radio buoy'], ['4', 'SeaScan']] },
  engineering: { name: 'Engineering', posts: ['damage', 'engine'], help: [['Q', 'silent running'], ['⇧ Space', 'blow the tanks'], ['⇧ C', 'flood the tanks']] },
};
export const DUTIES = Object.keys(STATIONS);
const HOLDS = Object.fromEntries(DUTIES.flatMap((id) => STATIONS[id].posts.map((p) => [p, id])));
export const stationOf = (post) => HOLDS[post] ?? null;

// Whose work each order is. Two duties: either may
const OWN = {
  speed: ['helm'], rudder: ['helm'], depth: ['helm'], ballast: ['helm', 'engineering'], quiet: ['engineering'],
  pick: ['command', 'weapons', 'sonar'], route: ['command'], mark: ['command'], strike: ['command'], crew: ['command'], air: ['command'],
  torpedo: ['weapons'], load: ['weapons'], guide: ['weapons'], missile: ['weapons'], hyper: ['weapons'], icbm: ['weapons'], pod: ['weapons'], hatch: ['weapons'], sam: ['weapons'], anti: ['weapons'], decoy: ['weapons'], mine: ['weapons'],
  ping: ['sonar'], array: ['sonar'], scan: ['sonar'], buoy: ['sonar', 'command'],
};
export const ORDERS = Object.keys(OWN), ownersOf = (order) => OWN[order] ?? [];
// Who stands in for a duty that nobody sits at, the first one that is there. 'con': the captain who sits nowhere, on foot or outside. Weapons never go to the helm, not even then
const STANDIN = {
  helm: ['con'], command: ['con', 'weapons', 'sonar', 'engineering', 'helm'], weapons: ['command', 'con', 'sonar', 'engineering'],
  sonar: ['command', 'con', 'weapons', 'engineering', 'helm'], engineering: ['helm', 'command', 'con', 'weapons', 'sonar'],
};

// What a key asks for. The keys are those of today's game, so that nothing has to be learned again
const ASKS = {
  KeyW: 'speed', KeyS: 'speed', KeyA: 'rudder', KeyD: 'rudder', ArrowLeft: 'rudder', ArrowRight: 'rudder', Space: 'depth', KeyC: 'depth', ArrowUp: 'depth', ArrowDown: 'depth', ShiftSpace: 'ballast', ShiftC: 'ballast', KeyQ: 'quiet',
  KeyT: 'pick', KeyX: 'pick', Digit1: 'torpedo', Tab: 'load', Digit2: 'missile', ShiftDigit2: 'hyper', Digit3: 'decoy', Digit4: 'scan', KeyN: 'scan', Digit5: 'mine', Digit6: 'anti', KeyZ: 'anti', KeyK: 'sam', Digit7: 'pod', Digit8: 'icbm', Digit9: 'icbm', KeyI: 'strike',
  KeyF: 'ping', KeyH: 'array', KeyR: 'buoy', Digit0: 'air', KeyJ: 'air', KeyU: 'air', ShiftU: 'air', KeyB: 'air',
};
export const orderOf = (code) => ASKS[code] ?? null;
export const WALKING = new Set(['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']); // keys that move somebody who is on foot
// From outside everything is played with the keys of the public game. Some of them mean something else for a while: in the strike plan and the choice of a jet's load, and for whoever steers a
// torpedo by its wire or the small drone, where it is not the helm that is asked. Then the key goes to the game and nobody else has a say in it. key: as the keyboard names it, code: with Shift
export const ownKey = (key, code, { strike = null, flying = false } = {}) => (strike === 'plan' && ['Enter', 'NumpadEnter', 'KeyY'].includes(key)) || (strike === 'jet' && /^Digit[1-5]$/.test(code)) || (!!flying && (WALKING.has(key) || key === 'Space' || key === 'KeyC'));
// What a message to the match asks for (Game.action), so that the last gate is the same for keys, clicks on the chart, the strike plan and whatever fires by itself
const ACTS = {
  torpedo: 'torpedo', load: 'load', guide: 'guide', missile: 'missile', hyper: 'hyper', icbm: 'icbm', plan: 'icbm', rockets: 'pod', hatch: 'hatch', anti: 'anti', decoy: 'decoy', mine: 'mine', sam: 'sam',
  ping: 'ping', array: 'array', scan: 'scan', scanGo: 'scan', lure: 'scan', buoy: 'buoy', quiet: 'quiet', blow: 'ballast', plunge: 'ballast', dc: 'ballast', /* repairs */ port: 'speed', /* the naval port: whoever has the helm asks for the dock */
};
export const orderOfAct = (a) => ACTS[a] ?? (/^(awacs|heli|fly|jet)/.test(a ?? '') ? 'air' : null);

// Who should take what when nobody has said anything, by how many are aboard. Every seat stays free to change
export const SPLITS = { 1: [['helm', 'command', 'weapons', 'sonar', 'engineering']], 2: [['helm', 'engineering'], ['command', 'weapons', 'sonar']], 3: [['helm', 'engineering'], ['command', 'sonar'], ['weapons']], 4: [['helm', 'engineering'], ['command'], ['weapons'], ['sonar']] };
const FIRST = { helm: 'helm', command: 'table', weapons: 'torpedoes', sonar: 'sonar', engineering: 'damage' };

// The bill when somebody else takes command: everybody keeps their seat, and has to be heard from before they have its work again. Until then others or the crew do it
export function succeed(bill, id) { const { people } = bill.state(), b = createWatchbill().board(id, 'Captain'), rest = people.filter((p) => p.id !== id && !p.captain); for (const p of rest) b.board(p.id, p.name); for (const p of people) if (p.seat && (p.id === id || !p.captain)) b.take(p.id, p.seat); for (const p of rest) b.lose(p.id); return b; }

export const SILENT = 3, AWAY = 45, MOST = 4; // seconds: after the first their work goes to others while the seat is kept for them, after the second they have left
const TWICE = 1.2; // the same shot from a second person within this time is taken as the same wish
export function createWatchbill() {
  const aboard = new Map(), seats = new Map(), asks = new Map(), last = new Map(); let now = 0;
  const here = (id) => !!aboard.get(id) && !aboard.get(id).lost, there = () => [...aboard.values()].filter((p) => !p.lost);
  const at = (duty) => STATIONS[duty].posts.map((p) => seats.get(p)).filter((id) => id && here(id)), con = () => there().filter((p) => p.captain && !me.seatOf(p.id)).map((p) => p.id);
  const me = {
    get people() { return [...aboard.values()]; }, get size() { return there().length; }, holder: (post) => seats.get(post) ?? null, seatOf: (id) => [...seats].find(([, q]) => q === id)?.[0] ?? null, wish: (post) => asks.get(post) ?? null,
    // The first who comes aboard is the captain
    board(id, name = id) { const p = aboard.get(id); if (p) { p.name = name; me.heard(id); } else aboard.set(id, { id, name, seen: now, lost: false, captain: !aboard.size }); return me; },
    heard(id) { const p = aboard.get(id); if (p) { p.seen = now; p.lost = false; } },
    lose(id) { const p = aboard.get(id); if (p) { p.lost = true; p.seen = Math.min(p.seen, now - SILENT); } }, // the line to them is gone: no need to wait for the silence
    leave(id) { aboard.delete(id); for (const [p, q] of asks) if (q === id) asks.delete(p); me.stand(id); },
    // Sits down if the seat is free. If not, the one who sits there is asked, and says yes with give(). A seat kept for somebody whose line is broken is free for who needs it
    take(id, post) {
      if (!here(id) || !HOLDS[post]) return 'no'; const who = seats.get(post); if (who === id) return 'ok';
      if (who && here(who)) { asks.set(post, id); return 'asked'; } me.stand(id); seats.set(post, id); for (const [p, q] of asks) if (q === id) asks.delete(p); return 'ok';
    },
    stand(id) { for (const [p, q] of [...seats]) if (q === id) { seats.delete(p); const next = asks.get(p); asks.delete(p); if (next && here(next)) me.take(next, p); } },
    // Hands the seat to whoever asked for it. If they sat somewhere themselves, the two change places
    give(id) { const post = me.seatOf(id), to = post && asks.get(post); if (!to || !here(to)) return false; const other = me.seatOf(to); asks.delete(post); seats.delete(post); if (other) seats.delete(other); seats.set(post, to); if (other) seats.set(other, id); return true; },
    refuse(id) { const post = me.seatOf(id), to = post && asks.get(post); if (to) asks.delete(post); return to ?? null; },
    // Who answers for a duty: { ids, by: 'seat' | 'standin' | 'crew' }
    charge(duty) { const sit = at(duty); if (sit.length) return { ids: sit, by: 'seat' }; for (const d of STANDIN[duty]) { const l = d === 'con' ? con() : at(d); if (l.length) return { ids: l, by: 'standin' }; } return { ids: [], by: 'crew' }; },
    dutiesOf: (id) => (me.size === 1 && here(id) ? [...DUTIES] : DUTIES.filter((d) => me.charge(d).ids.includes(id))),
    // May this person give this order now? null, or why not. Somebody alone may always do everything. Two at the helm share it: port has speed and rudder, starboard the depth
    may(id, order) {
      if (!here(id)) return 'not aboard'; if (me.size === 1) return null; if (!OWN[order]) return 'other station'; const mine = me.dutiesOf(id); if (!mine.length) return 'no station'; const as = OWN[order].filter((d) => mine.includes(d)); if (!as.length) return 'other station';
      if (as.length === 1 && as[0] === 'helm') { const seat = me.seatOf(id), [a, b] = STATIONS.helm.posts.map((p) => seats.get(p)); if (HOLDS[seat] === 'helm' && here(a) && here(b) && (order === 'depth' || order === 'ballast') !== (seat === 'depth')) return 'other pilot'; } return null;
    },
    // The one whose word counts for something that only one can set, such as the speed or the automatic weapons. null: the crew
    lead: (order) => there().find((p) => me.seatOf(p.id) && !me.may(p.id, order))?.id ?? there().find((p) => !me.may(p.id, order))?.id ?? null,
    // An order that must not happen twice (a shot, a switch): the same from somebody else a moment later is taken as the same wish
    once(id, order, what = '') { const k = `${order} ${what}`, was = last.get(k); if (was && was.id !== id && now - was.t < TWICE) return false; last.set(k, { id, t: now }); return true; },
    // The seat this person should take: the first part of the boat's work, as SPLITS has it for so many, that nobody sits at
    suggest(id) { if (me.size < 2) return null; for (const [d] of SPLITS[Math.min(MOST, me.size)]) if (!at(d).some((q) => q !== id)) return FIRST[d]; return null; },
    // The next seat in order, dir 1 or -1: one seat for each station, those that others hold included (they are asked)
    next(id, dir) { const l = DUTIES.map((d) => FIRST[d]), seat = me.seatOf(id), go = !seat && dir > 0 && ![...asks.values()].includes(id) && me.suggest(id); if (go) return go; const from = [...asks].find(([, q]) => q === id)?.[0] ?? seat, k = from ? DUTIES.indexOf(HOLDS[from]) : dir > 0 ? -1 : 0; return l[(k + dir + l.length) % l.length]; },
    step(dt) { now += dt; for (const p of [...aboard.values()]) { if (now - p.seen > SILENT) p.lost = true; if (now - p.seen > AWAY && !p.captain) me.leave(p.id); } },
    state: () => ({ people: me.people.map(({ id, name, lost, captain }) => ({ id, name, seat: me.seatOf(id), ...(lost && { lost: 1 }), ...(captain && { captain: 1 }) })), asks: [...asks] }),
    // The bill as the captain's boat has sent it, in the window of a mate
    read(s) { const gone = new Set(aboard.keys()); seats.clear(); asks.clear(); for (const { id, name, seat, lost, captain } of s.people) { gone.delete(id); aboard.set(id, { id, name, seen: now, lost: !!lost, captain: !!captain }); if (HOLDS[seat]) seats.set(seat, id); } for (const id of gone) aboard.delete(id); for (const [p, q] of s.asks) asks.set(p, q); },
  };
  return me;
}
