// One round of play. Pure simulation: no sockets and no clocks, so it can be tested directly.
// Clients only ever receive what their own sonar has earned (see snapshotFor).
import {
  WORLD, ORBITAL, SAM, SUB, DENT, THROTTLES, TORPEDO, KILL_CAM, MISSILE, HYPER, ANTI, DECOY, PING, ICBM, PLAN, COVER, PRINT, SCAN, MINE, SATELLITE, SIGHT, sightOf, DAMAGE_CONTROL, BLOW, PLUNGE, SYSTEM_REPAIR, SYSTEMS, systemsAt, crushDepthOf, nuclearDamage, tideDamage, DEEPNUKE, burstAt, deepDamage, DEEPWAVE, deepWaveAt, shipWaveDamage, surfacesAfter, surfaceShare, TIDE, tideAt, ROUND, sweepsOf, PRACTICE,
  noiseLevel, clamp, wrapAngle, bearingTo,
  QUIET, ROCKETS, SKYPOD, WIRE, TRAFFIC, NEEDLE, NUKETORP, nukeTorpDamage, ARRAY, LISTEN, LOADS, RACKS, fitRacks, SWAP, TOMAHAWK, heardFrom, hushed, hearingOf,
} from './constants.js';
import { boatOf, USUAL } from '../boats/index.js';
import { waveField, wayTo, merged, echoStep } from './waves.js';
import { startTraffic, moveTraffic, identify, shipAt, shipSeen, afloat, trafficHeard } from './traffic.js';
import { pilotInput, flownBy, spotted, mindBoat } from './pilot.js';
import { airKit, airAction, moveAir, blastAir, nukeAir, airSeen, fireSam, radarUp, over, withEnded, ends } from './air.js';
import { blastShips, moveShocks } from './surfaceblast.js';
import { hitShip, wreckShip, waveHit, toShip, build } from './shipwreck.js';
const deep = (q) => -0.75 * build(q).length; // by then no end of a sinking ship can still stand out of the sea
import { warHears, warArms } from './warship.js';
import { deckSeen } from './flightdeck.js';
import { toBait, baitsSeen } from './guards.js';
import { command, pickCaptain } from './captains.js';
import { farPlace, turnBetween } from './starts.js';
import { PODS, podAt, STERN, turned } from './pods.js';
import { planIntercept, curveAt, flown } from './intercept.js';
import { outAt, HOLD, openPort, waits, rises, portsOf, slides, LANE, laneAt, spotOf, CRUISE, SILOS, COUNTERS, TUBES, SPLAY, LIES, DECOYS, MINEPORTS } from './ports.js';
import { UNLIMITED, packed } from './stock.js';
import { planHyper, speedAt, cleanMix, fillHatches, useHatch, reloadHatches, roomIn, hatchState, harm } from './hyper.js';
import { factsOf, noTorpedo, noMissile, noBallistic, noStrike, noAnti, noDecoy, noMine, noScan } from './orders.js';
import { inTurn, isLost, lostOf, room } from './losses.js';
import { layOut, refill, siloFor, roomFor, lineUp, orderHatch, workSilos, bayOf, portState } from './silos.js';
import { startPlan, workPlan, endPlan, planOf } from './strikeplan.js';
import { startOrbital, moveOrbital, orbitalSeen, doorsSeen, climb, eyeOf, aimUp, dash } from './orbital.js';
import { breach, bowOut, settled } from './breach.js';
import { raisePod, workPod, moveRocket, podOf, podWaits } from './rockets.js';
import { hole, dentOf, nearBlast, dentsOf } from './hullmarks.js';
import { adrift, begin, foundPort, harmOf, portOf, sheltered, wrecksSeen } from './boatrules.js';
import { pickPod } from './podcaptain.js';
import { podKit, loadPod, podStateOf } from './skypod.js';
import { planFlight, planCruise, planHoming, planTurn, placeAt, planSwim, underAt, hitsLand } from './flight.js';

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
// While it bursts out of the sea: its angle more exactly, and how fast that changes
const leapOf = (s) => (s.leap ? { p: Math.round(s.pitch * 1e5) / 1e5, y: Math.round(s.y * 1e4) / 1e4, tip: Math.round(s.tip * 1e4) / 1e4 } : null);
const r3 = (v) => Math.round(v * 1000) / 1000;
const r4 = (v) => Math.round(v * 1e4) / 1e4; // the way a long ship points: a thousandth would move its ends by a hand's breadth
const LATE = new Set(['jetClash', 'jetHit', 'jetHurt', 'jetWinged', 'airDown', 'crash']);
const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));

// Where a weapon waits inside its torpedo tube
const inTube = (n) => { const [x, y, z] = TUBES[n], side = Math.sign(x); return [x - side * Math.sin(SPLAY) * LIES.tube, y, z + Math.cos(SPLAY) * LIES.tube]; };
// A loaded tube, on the side the target is on if there is one
const readyTube = (s, hdg) => { const side = wrapAngle(hdg - s.hdg) < 0 ? 0 : 1, free = s.tubes.flatMap((t, i) => (t === 0 ? [i] : [])); return free.find((i) => i % 2 === side) ?? free[0] ?? -1; };

// How many of each there are unless the host says otherwise. Without limits on them torpedoes, Needles and decoys never run out
const FULL = { icbm: ICBM.count, deep: DEEPNUKE.count, missile: MISSILE.count, hyper: HYPER.count, tomahawk: TOMAHAWK.count, torpedo: Infinity, needle: Infinity, nuketorp: NUKETORP.count, rockets: ROCKETS.salvos, podair: SKYPOD.podair.count, podshield: SKYPOD.podshield.count, podgun: SKYPOD.podgun.count, mine: MINE.count, decoy: Infinity, anti: ANTI.count, sam: SAM.count };
const kindOf = (t) => (t.nuke ? NUKETORP : t.fast ? NEEDLE : TORPEDO); // the numbers a torpedo in the water goes by

export class Game {
  constructor({ players, terrain, random = Math.random, practice = false, captains = null, ffa = false, traffic = false, war = false, targets = practice ? PRACTICE.targets : [], off = [], limited = false, loadout = null, limit = ROUND.limit, sweeps = true, orbital = false, cargo = TRAFFIC.ship.count, fleet = null }) {
    this.fleet = fleet; this.sides = new Map(); // carriers and what sails with them (rules.js), and on which side each ship is that isn't alone
    this.war = Number(war); // how many destroyers are on patrol
    this.targets = targets; // the boats that the computer commands
    this.limited = limited; // everyone takes a chosen number of torpedoes, Tomahawks and Needles, or has as many as they like
    this.limit = limit; this.sweeps = sweeps ? sweepsOf(limit) : []; // seconds until the time is up, and when everyone is shown before that
    this.loadout = loadout; // or the host has set how many of each weapon every submarine carries
    this.off = new Set(off); // weapons that nobody may use in this match
    this.cargo = cargo;
    this.ffa = ffa; // practice where the enemies fight each other as well
    this.botPods = new Map(); // what the launcher of each of the computer's boats holds, also when it comes back after it was sunk
    this.captains = captains; // which captain each practice enemy has; picked at random if not given
    this.terrain = terrain;
    this.random = random;
    this.practice = practice;
    this.number = crypto.getRandomValues(new Uint32Array(1))[0]; // of this match, only for looks: who works on the ships (view/crewcast.js). Not from `random`, on which the rules depend
    this.time = -ROUND.countdown; // negative while counting down
    this.nextId = 1;
    this.subs = new Map();
    this.torpedoes = [];
    this.missiles = [];
    this.tides = []; this.greats = []; this.shocks = []; this.eased = new Map();
    this.blasts = []; // the nuclear blasts whose clouds still stand, for anybody who comes back into the round
    this.rockets = []; this.antis = [];
    this.decoys = [];
    this.drones = [];
    this.mines = [];
    this.delayed = []; // sonar echoes still travelling
    this.events = []; // { to: Set | null, ev }
    this.contacts = new Map(); // viewer -> target -> contact
    this.contactTimer = 0;
    this.nextSweep = this.sweeps[0] ?? Infinity;
    this.over = null; this.traffic = []; this.sea = traffic; this.shells = []; this.buoys = []; this.aircraft = []; this.sams = []; this.chutes = []; this.fires = []; this.shields = []; this.baits = []; this.salvos = []; this.jetShots = []; this.bombs = []; this.slugs = [];
    foundPort(this); const turn = random() * Math.PI * 2;
    const allies = targets.length > 0 && !ffa; players.forEach((p, i) => this.spawn(p, turn + i * turnBetween(players.length, allies)));
    for (const t of targets) this.spawnTarget(t);
    if (traffic) startTraffic(this);
    this.orbital = null; if (orbital) startOrbital(this);
  }

  openWater(x, z) {
    if (this.terrain.heightAt(x, z) > -150) return false; // a small island can stand inside the ring
    for (let j = 0; j < 12; j++) {
      const q = (j * Math.PI) / 6;
      if (this.terrain.heightAt(x + Math.sin(q) * 180, z + Math.cos(q) * 180) > -150) return false;
    }
    return true;
  }

  // Where there is deep, open water furthest from all of these: for when luck finds no place, as can happen on the smallest map
  emptiest(all) {
    let best = { x: 0, z: 0, far: -1 };
    for (let r = 0; r <= WORLD.battleRadius - 200; r += 100) for (let a = 0; a < 6.28; a += Math.min(1, 100 / Math.max(r, 1))) {
      const x = Math.sin(a) * r, z = -Math.cos(a) * r, far = Math.min(1e9, ...all.filter((s) => s.alive).map((s) => Math.hypot(s.x - x, s.z - z)));
      if (far > best.far && this.openWater(x, z)) best = { x, z, far };
    }
    return best;
  }

  spawn(p, angle) {
    let x = 0, z = 0, found = false; const others = this.time < 1 ? [...this.subs.values()].filter((s) => s.alive && s.id !== p.id) : [];
    const foe = (s) => this.ffa || !this.targets.length || !!s.target, back = this.time < 1 || !WORLD.far ? null : farPlace(this, foe, true);
    if (back) ({ x, z } = back); // it comes back, away from every enemy
    // Slide around the ring until there is deep, open water
    for (let k = 0; k < 90 && !back; k++) {
      const a = angle + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.05;
      x = Math.sin(a) * WORLD.spawnRadius;
      z = -Math.cos(a) * WORLD.spawnRadius;
      if (this.openWater(x, z) && others.every((s) => Math.hypot(s.x - x, s.z - z) > Math.max(WORLD.spawnRadius * 0.7, foe(s) ? WORLD.far : 0))) { found = true; break; }
    }
    if (!found && !back) ({ x, z } = this.emptiest(others)); // where shallows or a large island take up that side
    this.stock(this.addSub(p.id, x, z, bearingTo(x, z, 0, 0), p.hyper, p.pod), p.racks);
  }

  // Limited torpedoes: what this boat has taken along
  stock(s, racks) {
    if (this.loadout) { s.racks = LOADS.map((k) => this.full(k)); s.stores = [...s.racks]; s.load = Math.max(0, LOADS.findIndex((_, i) => this.canLoad(s, i))); return; }
    if (!this.limited) return;
    s.taken = racks; s.racks = fitRacks(racks, [...this.off]); s.stores = [...s.racks]; s.load = Math.max(0, LOADS.findIndex((_, i) => this.canLoad(s, i)));
  }

  // The twelve hatches: `hyper` of them hold a hypersonic and the rest cruise missiles, unless the host has set how many everyone has. That stays so for the round
  arm(hyper) {
    const n = !this.allowed('hyper') ? 0 : this.loadout ? this.full('hyper') : cleanMix(hyper), c = !this.allowed('missile') ? 0 : this.loadout ? this.full('missile') : CRUISE.length - n;
    const hatches = fillHatches(c, n), has = (k, most) => (most === Infinity ? most : hatches.filter((q) => q.k === k).length), missiles = has('m', c), hypers = has('h', n);
    return { hatches, turn: {}, missiles, hypers, allMissiles: missiles, allHypers: hypers, restock: 0, hyperRestock: 0 };
  }

  // How many of this a submarine starts with
  full(k) { const n = this.loadout?.[k]; return n === undefined ? FULL[k] : n === UNLIMITED ? Infinity : n; }

  addSub(id, x, z, hdg, hyper, pod) {
    const y = -60;
    this.subs.set(id, {
      id, x, y, z, hdg, pitch: 0, roll: 0, v: 8, vy: 0,
      thr: 2, rudCmd: 0, rud: 0, dive: 0, orderY: y,
      hull: SUB.hull, flood: 0, alive: true, sys: Object.fromEntries(SYSTEMS.map((s) => [s, 0])),
      tubes: Array(TORPEDO.tubes).fill(0), load: Math.max(0, LOADS.findIndex((k) => this.allowed(k))), swap: null, tomahawks: TOMAHAWK.count, tomahawkRestock: 0, nukes: NUKETORP.count, nukeRestock: 0, salvos: this.full('rockets'), salvoRestock: 0, podCd: 0, pod: null, ...podKit(this, pod),
      ...this.arm(hyper), missileCd: 0, icbms: this.full('icbm'), deeps: this.full('deep'), bay: null, bays: [], silos: layOut(this.allowed('icbm') ? this.full('icbm') : 0, this.allowed('icbm') ? this.full('deep') : 0), antis: this.full('anti'), decoys: this.full('decoy'), antiCd: 0, auto: false, flare: 0, decoyCd: 0, decoyUp: DECOY.ready, decoyLoad: 0,
      pingCd: 0, sat: 0, dcCd: 0, dcT: 0, blowCd: 0, blowT: 0, plungeCd: 0, plunging: false,
      noise: 0.1, transient: 0, quietOn: false, quiet: 0, strain: 0, steer: null, arrayOn: false, array: 0, arrayCd: 0, racks: null, racksRestock: 0, cav: false, exposed: 0, sky: 0, // sky: seconds that the satellites go on showing where it fired a nuclear missile
      bumpCd: 0, lastHitBy: null, limit: SUB.crushDepth, scars: [], dents: [], razed: new Set(), boat: USUAL.id, prints: new Map(), scanCd: 0, mines: this.full('mine'), mineCd: 0, used: { missile: 0, anti: 0, mine: 0, sam: 0, rockets: 0, podair: 0, podshield: 0, podgun: 0 }, ...airKit(), sams: this.full('sam'), // used: so many have left, which says whose turn it is among the hatches
    });
    // Nobody still knows where a boat is that has only just arrived in place of one that was sunk
    this.contacts.set(id, new Map());
    for (const seen of this.contacts.values()) seen.delete(id);
    for (const o of this.subs.values()) o.prints.delete(id);
    this.delayed = this.delayed.filter((p) => p.viewer !== id && p.target !== id);
    return begin(this, this.subs.get(id));
  }

  // ---- practice ----------------------------------------------------------
  spawnTarget(t) {
    const all = [...this.subs.values()], people = all.filter((s) => !s.target), me = people[0];
    let x = 0, z = 0, found = false;
    const far = WORLD.far && farPlace(this, (s) => this.ffa || !s.target, false);
    if (far) { ({ x, z } = far); found = true; } else if (people.length !== 1) for (let k = 0; k < 300; k++) { // away from everyone
      const a = this.random() * Math.PI * 2, d = Math.sqrt(this.random()) * (WORLD.battleRadius - 300), clear = (list, far) => list.every((s) => !s.alive || Math.hypot(s.x - x, s.z - z) > far - k * 3);
      x = Math.sin(a) * d; z = Math.cos(a) * d; if (this.openWater(x, z) && clear(people, 1200 * WORLD.apart) && clear(all, (people.length ? 500 : 900) * WORLD.apart)) { found = true; break; }
    } else for (let k = 0; k < 200; k++) { // ahead of the player if possible, then anywhere around them
      const a = me.hdg + (this.random() - 0.5) * Math.min(6.28, 0.6 + k * 0.06);
      const d = t.distance * WORLD.apart * (0.85 + this.random() * 0.3);
      x = me.x + Math.sin(a) * d;
      z = me.z - Math.cos(a) * d;
      if (Math.hypot(x, z) < WORLD.battleRadius - 300 && this.openWater(x, z) && all.every((s) => !s.alive || Math.hypot(s.x - x, s.z - z) > 250)) { found = true; break; } // not on top of another one
    }
    if (!found) ({ x, z } = this.emptiest(all));
    const captain = t.captain ?? this.captains?.[this.targets.indexOf(t)] ?? pickCaptain(this); if (!this.botPods.has(t.id)) this.botPods.set(t.id, pickPod(this, captain));
    const s = this.addSub(t.id, x, z, this.random() * Math.PI * 2 - Math.PI, undefined, this.botPods.get(t.id)); this.stock(s, RACKS.bot);
    Object.assign(s, { target: t, captain, course: s.hdg });
    s.thr = PRACTICE.captains[s.captain].thr; s.v = THROTTLES[s.thr].f * SUB.vmax;
  }

  player() { return [...this.subs.values()].find((s) => !s.target); }
  // Unless it is every sub for itself, the computer's boats are one side and the players the other
  // A carrier, its aircraft and its escorts are a side too, or belong to one of those two
  sideOf(id) { const s = this.sides.get(id); if (s) return s; if (this.ffa || !this.targets.length) return id; const p = this.subs.get(id); return p ? (p.target ? 'bots' : 'players') : id; }
  sameSide(a, b) { return a === b || this.sideOf(a) === this.sideOf(b); }
  allowed(weapon) { return !this.off.has(weapon); }

  respawnSunk(dt) {
    for (const s of [...this.subs.values()]) {
      if (s.alive) continue;
      s.sunkFor = (s.sunkFor ?? 0) + dt;
      if (s.sunkFor < PRACTICE.respawn) continue;
      this.mines = this.mines.filter((m) => m.owner !== s.id);
      if (s.target) this.spawnTarget(s.target); else this.spawn(s, this.random() * Math.PI * 2);
      this.emit({ e: 'respawn', id: s.id });
    }
  }

  // What happens to aircraft says when (`due`): they are drawn a moment late, and it must be seen when they are drawn there
  emit(ev, to = null) { if (LATE.has(ev.e) || (ev.e === 'boom' && (ev.k === 'intercept' || ev.k === 'puff')) || (ev.e === 'flyOff' && ev.why === 'down')) ev.due ??= r3(this.time); if (ev.e === 'boom' && this.port) portOf(this).blast(this, ev); this.events.push({ to: to ? new Set(to) : null, ev }); }
  takeEvents() { const e = this.events; this.events = []; return e; }

  // ---- player input ------------------------------------------------------
  input(id, m) {
    const s = this.subs.get(id);
    if (!s || !s.alive) return;
    pilotInput(this, s, m);
    if (Number.isInteger(m.thr)) s.thr = clamp(m.thr, 0, THROTTLES.length - 1);
    if (Number.isFinite(m.rud)) s.rudCmd = clamp(m.rud, -1, 1);
    const drone = Number.isFinite(m.scan) && this.drones.find((d) => d.owner === id);
    if (drone) { drone.cmd = wrapAngle(m.scan); drone.manual = true; drone.goal = null; drone.route = [];
      if (Number.isInteger(m.dthr)) drone.thr = clamp(m.dthr, 1, THROTTLES.length - 1);
      drone.rudCmd = Number.isFinite(m.drud) ? clamp(m.drud, -1, 1) : 0; drone.dive = Number.isFinite(m.ddive) ? clamp(m.ddive, -1, 1) : 0;
    } else for (const d of this.drones) if (d.owner === id) d.manual = false; // nobody is steering it
    s.steer = Number.isInteger(m.fish) ? { i: m.fish, rud: clamp(Number(m.frud) || 0, -1, 1), dive: clamp(Number(m.fdive) || 0, -1, 1) } : null;
    if (typeof m.auto === 'boolean') s.auto = m.auto;
    if (typeof m.autoSam === 'boolean') s.autoSam = m.autoSam;
    if (Number.isFinite(m.dive)) s.dive = clamp(m.dive, -1, 1);
  }

  action(id, m) {
    const s = this.subs.get(id);
    if (!s || !s.alive || this.time < 0 || this.over) return;
    if (m.a === 'port' || s.berth) { const r = portOf(this), no = m.a === 'port' ? (r ? r.order(this, s, m) : 'there is no port on this map') : r?.holds(s, m.a) ? 'the port has the boat' : null; if (no) this.emit({ e: 'refused', a: m.a, why: no }, [id]); if (no || m.a === 'port') return; }
    if (airAction(this, s, m)) return;
    if (m.a === 'torpedo') this.fireTorpedo(s, m);
    else if (m.a === 'missile') this.fireMissile(s, m);
    else if (m.a === 'hyper') this.fireMissile(s, m, true);
    else if (m.a === 'rockets') raisePod(this, s, m);
    else if (m.a === 'icbm') this.fireIcbm(s, m);
    else if (m.a === 'hatch') orderHatch(s, m);
    else if (m.a === 'plan') startPlan(this, s, m);
    else if (m.a === 'anti') this.fireAnti(s);
    else if (m.a === 'decoy') this.dropDecoy(s);
    else if (m.a === 'ping') this.ping(s);
    else if (m.a === 'scan' || m.a === 'scanGo') {
      const d = this.drones.find((q) => q.owner === id);
      if (d) this.sendDrone(d, m); else if (m.a === 'scan') this.launchDrone(s, m);
    }
    else if (m.a === 'lure') { const d = this.drones.find((q) => q.owner === id); if (d && d.age >= SCAN.launch) this.toggleLure(d); }
    else if (m.a === 'mine') this.dropMine(s);
    else if (m.a === 'load') this.changeLoad(s);
    else if (m.a === 'quiet') s.quietOn = !s.quietOn;
    else if (m.a === 'array') this.workArray(s);
    else if (m.a === 'guide') this.guide(s, m);
    else if (m.a === 'blow') this.blow(s);
    else if (m.a === 'plunge') this.plunge(s);
    else if (s.dmg && (m.a === 'dc' || m.a === 'way' || m.a === 'lids')) { const no = harmOf(s).order(this, s, m); if (no) this.emit({ e: 'refused', a: m.a, id: m.id, why: no }, [id]); }
  }

  fireTorpedo(s, m) {
    if (LOADS[s.load] === 'tomahawk') { this.fireTomahawk(s, m); return; }
    if (!Number.isFinite(m.hdg) || noTorpedo(factsOf(this, s))) return;
    const tube = readyTube(s, m.hdg);
    const side = tube % 2 ? 1 : -1, fast = LOADS[s.load] === 'needle', nuke = LOADS[s.load] === 'nuketorp', at = inTube(tube), out = outAt(s, at), way = s.hdg + side * SPLAY;
    this.torpedoes.push({
      id: this.nextId++, owner: s.id,
      ...out, at, hold: HOLD.tube, turned: side * SPLAY, hdg: way, pitch: s.pitch, v: Math.max(14, s.v + 14), age: 0, run: 0, clear: wrapAngle(m.hdg - s.hdg) * side < 0 ? 1.2 : 0.4, // straight out of the tube until it is past the bow, if it has to cross it
     
      cmd: wrapAngle(m.hdg), depthY: Number.isFinite(m.depth) ? clamp(-m.depth, -430, -4) : Math.min(-4, s.y),
      lock: typeof m.lock === 'string' && m.lock !== s.id ? m.lock : null, mine: fast ? null : this.mines.find((q) => `m${q.id}` === m.lock && q.known.get(s.id) >= 2) ?? this.buoys.find((q) => `b${q.id}` === m.lock) ?? null, ship: fast ? null : this.shipNamed(s, m.lock), spot: (this.random() - 0.5) * 80, to: [m.x, m.y, m.z].every(Number.isFinite) ? { x: m.x, y: clamp(m.y, -430, -4), z: m.z } : null, slope: null, target: null, decoy: null, pod: 0, fooledBy: new Set(), lost: 0, held: 0, wire: !fast && Math.abs(s.v) <= WIRE.speed, fast, lit: false, nuke,
    });
    openPort(s, 't' + tube, HOLD.tube); s.transient = 0.35; this.spend(s, tube);
    this.emit({ e: 'launch', x: r1(s.x), z: r1(s.z), own: s.id, ...(nuke && { nk: 1 }) }, this.hearing(s, nuke ? NUKETORP.heard : 1800, true));
  }

  left(s, load) { return s.racks ? s.racks[load] : { tomahawk: s.tomahawks, nuketorp: s.nukes }[LOADS[load]] ?? Infinity; } // how many of this kind are aboard
  canLoad(s, load) { return this.allowed(LOADS[load]) && this.left(s, load) > 0; }

  // No more tubes load than there are weapons for: the others stay empty (-1). The one that has longest to go is given up first
  fitTubes(s) {
    for (let i = 0; s.razed.size && i < s.tubes.length; i++) if (isLost(s, 't', i)) s.tubes[i] = -1;
    let more = this.left(s, s.load) - s.tubes.filter((t) => t >= 0).length;
    for (; more < 0; more++) { let n = 0; s.tubes.forEach((t, i) => { if (t >= s.tubes[n]) n = i; }); s.tubes[n] = -1; }
    for (let i = 0; i < s.tubes.length && more > 0; i++) if (s.tubes[i] < 0 && !isLost(s, 't', i)) { s.tubes[i] = TORPEDO.reload; more--; }
  }

  // One has left this tube. After the last of its kind the tubes go on to the next kind there is
  spend(s, tube) {
    const k = s.load; s.tubes[tube] = TORPEDO.reload;
    if (s.racks) s.racks[k]--; else if (LOADS[k] === 'tomahawk') s.tomahawks--; else if (LOADS[k] === 'nuketorp') s.nukes--;
    if (this.left(s, k) > 0) return;
    if (this.practice && !s.racks) { if (LOADS[k] === 'nuketorp') s.nukeRestock = NUKETORP.restock; else s.tomahawkRestock = TOMAHAWK.restock; }
    const next = LOADS.findIndex((_, i) => this.canLoad(s, i));
    if (next < 0) { if (this.practice && s.racks) s.racksRestock = RACKS.restock; this.emit({ e: 'load', k: -1, was: k }, [s.id]); return; }
    s.load = next; s.swap = null; s.tubes = s.tubes.map(() => TORPEDO.reload); this.emit({ e: 'load', k: next, was: k }, [s.id]);
  }

  // Empties the tubes and loads the next kind, which takes as long as any reload
  changeLoad(s) {
    if (s.quietOn || s.quiet > 0) return; // too noisy for silent running
    let next = s.load;
    do next = (next + 1) % LOADS.length; while (next !== s.load && !this.canLoad(s, next));
    const was = s.swap && this.time - s.swap.at < SWAP.undo ? s.swap : { load: s.load, tubes: [...s.tubes] }; // pressed again quickly it goes on to the next kind
    if (next === s.load) return;
    s.load = next;
    if (next === was.load) { s.tubes = was.tubes; s.swap = null; } // back where it began: nothing was unloaded yet
    else { s.swap = { ...was, at: this.time }; s.tubes = s.tubes.map(() => TORPEDO.reload); }
    this.emit({ e: 'load', k: s.load }, [s.id]);
  }

  fireTomahawk(s, m) {
    if (noTorpedo(factsOf(this, s), m)) return;
    const K = TOMAHAWK, tube = readyTube(s, bearingTo(s.x, s.z, m.x, m.z));
    const dx = m.x - s.x, dz = m.z - s.z, d = Math.hypot(dx, dz), k = Math.min(1, K.maxRange / d);
    s.swap = null; s.transient = 0.35; this.spend(s, tube);
    const side = tube % 2 ? 1 : -1, at = inTube(tube); openPort(s, 't' + tube, HOLD.tube);
    this.missiles.push({
      id: this.nextId++, owner: s.id, capsule: true, phase: 0, stage: 0, t: 0, v: TOMAHAWK.eject + Math.max(0, s.v), hdg: s.hdg + side * SPLAY, pitch: s.pitch, ...outAt(s, at), at, hold: HOLD.tube, turned: side * SPLAY,
      tx: s.x + dx * k, tz: s.z + dz * k, ty: clamp(-(Number.isFinite(m.depth) ? m.depth : 40), -K.dives, -2), lock: this.whoIs(s, m.lock), ship: this.shipNamed(s, m.lock),
    });
    this.emit({ e: 'launch', x: r1(s.x), z: r1(s.z), own: s.id }, this.hearing(s, 1800, true));
  }

  // The capsule shoots out ahead, swings round towards the target in a wide curve and arcs upwards. Close to the
  // surface it falls open, and the booster lights and drives the missile out of the sea.
  liftCapsule(m, dt) {
    if (slides(m, this.subs.get(m.owner), dt, 14)) { m.t -= dt; return; }
    const K = TOMAHAWK, way = wrapAngle(bearingTo(m.x, m.z, m.tx, m.tz) - m.hdg), lit = m.stage === 5;
    m.v = approach(m.v, lit ? K.fastest : K.climb, (lit ? K.kick : 5) * dt);
    if (m.t > K.ahead) {
      const ease = Math.min(1, (m.t - K.ahead) / 1.2), rise = Math.abs(way) < 0.35 || lit ? K.steep : clamp((-16 - m.y) * 0.04, -0.3, 0.3); // it does not come up until it points the right way
      m.hdg = wrapAngle(m.hdg + clamp(way * 2, -K.veer, K.veer) * ease * dt); m.pitch = approach(m.pitch, rise, K.curve * ease * dt);
      if (!lit && m.y > -K.light && m.pitch > 0.4) m.stage = 5;
    }
    m.x += Math.sin(m.hdg) * Math.cos(m.pitch) * m.v * dt; m.z -= Math.cos(m.hdg) * Math.cos(m.pitch) * m.v * dt; m.y = Math.min(m.y + Math.sin(m.pitch) * m.v * dt, lit ? 1 : -1.5);
    if (this.terrain.heightAt(m.x, m.z) > m.y - 1) { m.dead = true; this.emit({ e: 'capsuleLost' }, [m.owner]); return; }
    if (m.y < 0) return;
    Object.assign(m, { phase: 1, stage: 2, t: 0, y: 1, sx: m.x, sz: m.z, hdg: bearingTo(m.x, m.z, m.tx, m.tz), flight: planCruise(m.x, m.z, m.tx, m.tz, -m.ty, this.terrain, { v: Math.cos(m.pitch) * m.v, rise: Math.tan(m.pitch) }) });
    this.emit({ e: 'breach', x: r1(m.x), z: r1(m.z) });
    for (const o of this.subs.values()) this.emit({ e: 'surfaced', x: r1(m.x), z: r1(m.z), ...(o.id === m.owner ? { own: o.id } : {}) }, [o.id]); // enemies are not told whose it is
  }

  fireMissile(s, m, hyper = false) { // hyper: a hypersonic, which flies to its spot whatever happens
    const sky = hyper && m.ship === true; if (sky) { if (!this.orbital || this.orbital.wreck) return; const e = eyeOf(this.orbital); m = { x: e.x, z: e.z, depth: 0 }; } // at the orbital ship
    if (noMissile(factsOf(this, s), hyper, sky ? { ship: true } : m)) return;
    let dx = m.x - s.x, dz = m.z - s.z;
    const d = Math.hypot(dx, dz);
    const k = hyper ? 1 : Math.min(1, MISSILE.maxRange / d);
    dx *= k; dz *= k;
    const hatch = useHatch(s, hyper ? 'h' : 'm'); s.used.missile++; // each one leaves by its own hatch
    if (hyper) s.hypers--; else s.missiles--;
    if (this.practice && (hyper ? s.hypers : s.missiles) === 0) { if (hyper) s.hyperRestock = HYPER.restock; else s.restock = MISSILE.restock; }
    s.missileCd = MISSILE.cooldown; s.sent = (s.sent ?? 0) + 1;
    s.transient = 0.6;
    s.exposed = Math.max(s.exposed, 10);
    const at = [CRUISE[hatch][0], CRUISE[hatch][1] - LIES.cruise, CRUISE[hatch][2]], { x, y, z } = outAt(s, at); openPort(s, 'c' + hatch, HOLD.cruise);
    const ty = clamp(-m.depth, -(hyper ? HYPER.deepest : MISSILE.full), -2);
    this.missiles.push({
      id: this.nextId++, owner: s.id, phase: 0, x, y, z, at, hold: HOLD.cruise, sx: x, sz: z,
      tx: s.x + dx, tz: s.z + dz, ty, t: 0, lock: this.whoIs(s, m.lock), seek: !hyper && (m.seek === true || typeof m.lock !== 'string'), ...(hyper && { hyper }), ...(sky && { sky }),
      flight: hyper ? planHyper(Math.hypot(s.x + dx - x, s.z + dz - z), -ty) : planFlight(x, z, s.x + dx, s.z + dz, -ty), stage: 0, hdg: Math.atan2(dx, -dz), pitch: Math.PI / 2,
    });
    if (sky) { const o = this.missiles.at(-1); o.flight = aimUp(this, o); }
    this.emit({ e: 'missile', x: r1(x), z: r1(z), own: s.id, ...(hyper && { hy: 1 }) });
  }

  // ---- ballistic missiles ----------------------------------------------------
  // The order starts the count, and the bay opens for the last seconds of it. A second order, or diving, calls it off and keeps the missile.
  // `late`: a strike plan gets several ready at once, and this is how many are ahead. Each leaves a few seconds behind the one before. The others are in s.bays
  // A silo opened by hand saves some of the time, before the order or after it (lineUp)
  fireIcbm(s, m, late = null) {
    if (late === null && s.bay && !s.bay.gone) { if (m.off) { this.shutBay(s); if (s.plan) endPlan(this, s, 'off'); } return; }
    const ship = m.ship === true && !m.deep; if (ship) { if (!this.orbital || this.orbital.wreck) return; m = { x: this.orbital.x, z: this.orbital.z, ship, i: m.i }; } // at the orbital ship
    const ready = [s.bay, ...s.bays].filter((b) => b && !b.gone && !b.deep === !m.deep).length; // these are spoken for
    if (m.off || (!late && (s.bay || s.bays.length)) || noBallistic(factsOf(this, s), !!m.deep, m, this.terrain, ready)) return;
    const n = siloFor(s, !!m.deep); if (n < 0) return;
    const b = { n, base: 0, t: 0, planned: late !== null, i: m.i ?? null, ...(m.deep && { deep: true, burst: Number.isFinite(m.burst) ? m.burst : null }), ...(ship && { ship }), gone: false, x: m.x, z: m.z, end: 1e9, told: new Set() };
    if (!late) { s.bay = b; this.emit({ e: 'count' }, [s.id]); } else { b.told = s.bay?.told ?? b.told; s.bays.push(b); }
    lineUp(s, true);
    return true;
  }
  canStrike(s, x, z, deep) { return !noStrike(s, x, z, deep, this.terrain); }
  setTo(b) { return b.deep ? [Math.round(this.burstDepth(b.x, b.z, b.burst))] : []; } // how deep the one in this bay will go off, for its captain
  shutBay(s, b = s.bay) { b.gone = true; b.kept = true; b.end = b.open ? b.t : -ICBM.shut; this.emit({ e: 'bayOff' }, [s.id]); }

  workBay(s, dt, b = s.bay) {
    b.t += dt; b.base += dt;
    if (!b.gone) {
      if (-s.y > ICBM.abort || (b.ship && this.orbital.wreck)) { this.shutBay(s, b); return; }
      if (b.ship) { b.x = this.orbital.x; b.z = this.orbital.z; }
      if (!b.open && b.t >= ICBM.prepare - ICBM.doors) { b.open = true; this.emit({ e: 'bay' }, [s.id]); if (![s.bay, ...s.bays].some((o) => o && o !== b && o.open)) doorsSeen(this, s); }
      // Satellites see the open door, and tell every enemy who has a mast up
      if (b.open) for (const o of this.subs.values()) if (!b.told.has(o.id) && this.mastUp(o) && !this.sameSide(o.id, s.id)) { b.told.add(o.id); this.emit({ e: 'doors', own: s.id, t: Math.ceil(ICBM.prepare - b.t) }, [o.id]); }
      if (b.t >= ICBM.prepare) {
        b.gone = true; b.end = b.t + ICBM.stay; Object.assign(s.silos[b.n], { full: false, open: false });
        const { x, y, z } = outAt(s, [SILOS[b.n][0], LIES.silo, SILOS[b.n][2]]); // the missile is as long as the boat is high
        if (b.planned && s.plan) { s.plan[b.deep ? 'd' : 'k']++; if (b.i !== null) s.plan.sent.push(b.i); }
        if (b.deep) { s.deeps--; if (this.practice && s.deeps === 0) s.deepRestock = ICBM.restock; } else { s.icbms--; if (this.practice && s.icbms === 0) s.icbmRestock = ICBM.restock; }
        s.transient = 0.8;
        s.sky = ICBM.exposed;
        this.missiles.push({
          id: this.nextId++, owner: s.id, big: true, ...(b.deep && { deep: true, burst: b.burst }), phase: 0, x, y, z, at: [SILOS[b.n][0], LIES.silo, SILOS[b.n][2]], sx: x, sz: z, tx: b.x, tz: b.z, ty: b.ship ? ORBITAL.high : 0, ...(b.ship && { sky: true }), t: 0, lock: null,
          flight: b.ship ? { big: true, T: ORBITAL.climb, burnout: ORBITAL.climb } : planFlight(x, z, b.x, b.z, 0, true), stage: 0, hdg: bearingTo(x, z, b.x, b.z), pitch: Math.PI / 2,
        });
        // Those in touch with the satellites are told whose it is, but never which kind. Everyone else only hears it
        const told = this.inTouch(s.id), at = { e: 'icbm', x: r1(x), y: r1(s.y), z: r1(z) };
        this.emit({ ...at, own: s.id }, told); this.emit(at, [...this.subs.keys()].filter((id) => !told.includes(id)));
      }
    }
    if (b.t > b.end + ICBM.shut) { if (b === s.bay) s.bay = null; else s.bays = s.bays.filter((o) => o !== b); refill(s); }
  }
  // The wave lifts, rolls and carries along whoever is near the surface as it goes by
  ride(s, w, dt) {
    const o = this.wayOf(w, s), r = o.r, X = o.x, Z = o.z, k = this.sway(s, w, o) * (this.eased.get(s.id) ?? 1);
    if (k < 0.01) return;
    const away = Math.atan2(X, -Z) - s.hdg, x = s.x + X * k * TIDE.push * dt, z = s.z + Z * k * TIDE.push * dt;
    if (!this.touches(x, s.y, z, s.hdg, s.pitch, s) && Math.hypot(x, z) < WORLD.hardRadius) { s.x = x; s.z = z; }
    if (!w.thrown && r <= TIDE.near * Math.min(1, w.size ?? 1) && TIDE.from + TIDE.speed * w.age >= r && !w.hit.has(s.id)) { // the crest breaks over it once
      w.hit.add(s.id);
      const damage = s.id !== w.by && this.sameSide(s.id, w.by) ? 0 : tideDamage(r, -s.y) * Math.min(1, w.size ?? 1) * (w.much ?? 1);
      if (damage >= 1) this.strike(s, damage, w.by, 'tide', 0);
    }
    s.roll += Math.sin(away) * k * TIDE.roll * dt * 2.4; s.pitch += Math.cos(away) * k * 0.3 * dt;
  }

  // The way a wave took to get to something, round the islands (waves.js)
  wayOf(w, s) { const o = wayTo(w.field, w.x, w.z, s.x, s.z); o.k *= w.much ?? 1; return o; } // much: less than 1 if the blast was deep down
  // How hard it rocks a boat there, 0 to 1.3
  sway(s, w, o = this.wayOf(w, s)) { return w.great ? deepWaveAt(o.r, w.age) * o.k * clamp(1 + s.y / DEEPWAVE.deep, 0, 1) : clamp((tideAt(o.r, w.age, w.size) * o.k) / TIDE.high, 0, 1.3) * clamp(1 + s.y / TIDE.deep, 0, 1); }
  // Where waves run into each other they do not simply add up, see merged(). Says for each boat how much of their sum is left
  meet() {
    this.eased.clear(); const all = [...this.tides, ...this.greats]; for (const w of all) if (w.field === undefined) w.field = waveField(this.terrain, w.x, w.z);
    { const wait = all.filter((w) => w.field && !w.field.done); for (const w of wait.slice(0, Math.ceil(wait.length / 3))) w.field.step(4000); if (!wait.length) for (const w of all) if (w.field && w.echo !== null && !w.back) { echoStep(this.terrain, w, all.filter((q) => q.echo).length, 4000); if (w.echo?.done) w.back = { great: w.great, size: w.size, much: w.much, x: w.x, z: w.z, field: w.echo, echo: null, back: null, thrown: true, get age() { return w.age; } }; break; } } // well before the wave gets anywhere
    for (const w of [...all]) if (w.back) all.push(w.back); // what the shores throw back rocks a boat as well
    if (all.length < 2) return;
    for (const s of this.subs.values()) { if (!s.alive) continue; let most = 0, sum = 0; for (const w of all) { const k = this.sway(s, w); sum += k; most = Math.max(most, k); } if (sum > most) this.eased.set(s.id, merged(most, sum) / sum); }
  }
  // The same for the great wave from a deep blast, which is slower and heavier
  rideGreat(s, w, dt) {
    const W = DEEPWAVE, o = this.wayOf(w, s), r = o.r, X = o.x, Z = o.z;
    if (!w.thrown && r <= W.near && W.from + W.speed * w.age >= r && !w.hit.has(s.id)) { // what comes back from a shore does no harm
      w.hit.add(s.id); const damage = s.id !== w.by && this.sameSide(s.id, w.by) ? 0 : tideDamage(r, -s.y);
      if (damage >= 1) this.strike(s, damage, w.by, 'tide', 0);
    }
    const k = deepWaveAt(r, w.age) * o.k * clamp(1 + s.y / W.deep, 0, 1) * (this.eased.get(s.id) ?? 1); if (k < 0.01) return;
    const away = Math.atan2(X, -Z) - s.hdg, x = s.x + X * k * W.push * dt, z = s.z + Z * k * W.push * dt;
    if (!this.touches(x, s.y, z, s.hdg, s.pitch, s) && Math.hypot(x, z) < WORLD.hardRadius) { s.x = x; s.z = z; }
    s.roll += Math.sin(away) * k * W.roll * dt * 2.4; s.pitch += Math.cos(away) * k * 0.14 * dt;
  }
  moveGreat(w, dt) {
    const W = DEEPWAVE, was = w.age; w.age += dt; if (w.age <= 0) return;
    if (was <= 0) nukeAir(this, { x: w.x, y: 0, z: w.z }, w.by, W.core * w.much); // the column goes up through them
    for (const s of this.subs.values()) if (s.alive) { this.rideGreat(s, w, dt); if (w.back) this.rideGreat(s, w.back, dt); }
    for (const q of this.traffic) {
      if (q.kind !== 'ship' || q.lost || q.down || w.hit.has(q)) continue;
      const r = this.wayOf(w, q).r; if (r > W.near || W.from + W.speed * w.age < r) continue;
      w.hit.add(q); const harm = shipWaveDamage(r) * w.much; if (harm >= 1) waveHit(this, q, harm, w.by);
    }
  }

  // Remembers a blast for as long as there is something of it to see, and gives it a number. d: 1 for the deep kind
  blastNo(m, d, s) { const b = { i: this.nextId++, d, ...(s && { s }), x: r1(m.x), y: r1(m.y), z: r1(m.z), at: r2(this.time) }; this.blasts = [...this.blasts.filter((q) => this.time - q.at < ICBM.cloud), b]; return b.i; }

  // How deep the second kind goes off there, when it was set to go off `set` metres down or, with nothing, at the sea floor
  burstDepth(x, z, set) { return burstAt(set, -this.terrain.heightAt(x, z)); }
  deepBlast(m) {
    m.dead = true; m.y = m.to;
    const at = { x: m.x, y: m.y, z: m.z }, felt = (o) => { const d = deepDamage(Math.hypot(o.x - m.x, o.y - m.y, o.z - m.z), -o.y, -m.y); return d > 0 && this.terrain.lineBlocked(m.x, m.y, m.z, o.x, o.y, o.z) ? d * DEEPNUKE.shade : d; };
    this.emit({ e: 'boom', k: 'deep', n: this.blastNo(m, 1), x: r1(m.x), y: r1(m.y), z: r1(m.z) });
    this.greats.push({ great: true, much: surfaceShare(m.y), x: m.x, z: m.z, age: -surfacesAfter(m.y, this.terrain.heightAt(m.x, m.z)), by: m.owner, hit: new Set() });
    for (const d of this.drones) if (felt(d) > 15) this.endDrone(d, 'wrecked');
    for (const q of this.mines) if (!q.dead && felt(q) > 15) { this.endMine(q); this.emit({ e: 'mineEnd', own: q.owner, x: r1(q.x), y: r1(q.y), z: r1(q.z) }, [q.owner, ...q.known.keys()]); }
    for (const q of this.traffic) if (q.kind === 'ship' && !q.down && Math.hypot(q.x - m.x, q.z - m.z) < DEEPNUKE.core && m.y > -DEEPNUKE.core) wreckShip(this, q, m.owner); // only a shallow one reaches them
    for (const t of this.torpedoes) if (felt(t) > 15) t.dead = true;
    for (const s of this.subs.values()) {
      if (!s.alive || (s.id !== m.owner && this.sameSide(s.id, m.owner))) continue;
      const damage = felt(s); if (damage >= 1) this.strike(s, damage, m.owner, 'deep', damage > 80 ? 2 : damage > 40 ? 1 : 0, at);
    }
  }

  // Whatever sets a torpedo off comes here. A nuclear one whose warhead is still asleep breaks up like any other
  burst(t, struck) { t.dead = true; if (t.nuke && t.run > NUKETORP.enableRun) this.torpedoBlast(t); else { this.boom(t, 'torpedo'); nearBlast(this, t, struck); } }
  // The nuclear one goes off: like the deep SLBM, but smaller, at any depth, and no shallow place is safe from it
  torpedoBlast(t) {
    const N = NUKETORP, ground = this.terrain.heightAt(t.x, t.z), y = Math.max(t.y, ground + 1), at = { x: t.x, y, z: t.z };
    const felt = (o) => { const d = nukeTorpDamage(Math.hypot(o.x - at.x, o.y - y, o.z - at.z)); return d > 0 && this.terrain.lineBlocked(at.x, y + 3, at.z, o.x, o.y, o.z) ? d * N.shade : d; };
    this.emit({ e: 'boom', k: 'deep', s: N.size, own: t.owner, n: this.blastNo(at, 1, N.size), x: r1(at.x), y: r1(y), z: r1(at.z) });
    const much = surfaceShare(y); this.tides.push({ x: at.x, z: at.z, size: N.wave, much, air: N.core * much, age: -surfacesAfter(y, ground, N.size), by: t.owner, hit: new Set() });
    for (const d of this.drones) if (felt(d) > 15) this.endDrone(d, 'wrecked');
    for (const q of this.mines) if (!q.dead && felt(q) > 15) { this.endMine(q); this.emit({ e: 'mineEnd', own: q.owner, x: r1(q.x), y: r1(q.y), z: r1(q.z) }, [q.owner, ...q.known.keys()]); }
    blastAir(this, at, N.core);
    for (const q of this.traffic) if (q.kind === 'ship' && !q.down) {
      const [least, , most] = (q.cls ? [-120, 0, 120] : [-55, 0, 55]).map((f) => felt({ x: q.x + Math.sin(q.hdg) * f, y: -5, z: q.z - Math.cos(q.hdg) * f })).sort((a, b) => a - b); // along the hull
      if (most >= 100) wreckShip(this, q, t.owner); else if (most >= 1) waveHit(this, q, (most + least) / 2, t.owner, 'nuketorp');
    }
    for (const d of this.decoys) if (Math.hypot(d.x - at.x, d.y - y, d.z - at.z) < N.core) { d.spent = true; d.life = Math.min(d.life, DECOY.fade); }
    for (const o of this.torpedoes) if (!o.dead && felt(o) > 15) o.dead = true;
    for (const s of this.subs.values()) {
      if (!s.alive || (s.id !== t.owner && this.sameSide(s.id, t.owner))) continue;
      const damage = felt(s); if (damage >= 1) this.strike(s, damage, t.owner, 'nuketorp', damage > 80 ? 2 : damage > 40 ? 1 : 0, at);
    }
  }

  // It goes off where it meets the sea or the land, and never sinks. Deep water is shelter.
  // `shelter`: how deep it reaches, if less than an SLBM does
  nuclear(m, ground, shelter = ICBM.safe, cause = 'icbm') {
    m.dead = true; m.y = Math.max(0, ground);
    const at = { x: m.x, y: m.y, z: m.z }, felt = (o) => nuclearDamage(Math.hypot(o.x - m.x, o.z - m.z), -o.y * (ICBM.safe / shelter));
    this.emit({ e: 'boom', k: 'nuclear', n: this.blastNo(m, 0), x: r1(m.x), y: r1(m.y), z: r1(m.z) });
    if (ground < 0) this.tides.push({ x: m.x, z: m.z, age: 0, by: m.owner, hit: new Set() });
    nukeAir(this, m, m.owner);
    for (const d of this.drones) if (felt(d) > 0) this.endDrone(d, 'wrecked');
    for (const q of this.mines) if (!q.dead && felt(q) > 0) { this.endMine(q); this.emit({ e: 'mineEnd', own: q.owner, x: r1(q.x), y: r1(q.y), z: r1(q.z) }, [q.owner, ...q.known.keys()]); }
    blastShips(this, m, m.owner);
    for (const t of this.torpedoes) if (felt(t) > 0) t.dead = true;
    for (const s of this.subs.values()) {
      if (!s.alive || (s.id !== m.owner && this.sameSide(s.id, m.owner))) continue;
      const damage = felt(s);
      if (damage > 0) this.strike(s, damage, m.owner, cause, damage > 80 ? 2 : damage > 40 ? 1 : 0, at);
    }
  }

  // ---- anti-missile missiles -----------------------------------------------
  // Seconds until a missile in the air goes off, if it is going to come down on this boat. Otherwise null.
  // A hypersonic counts from its launch: later there is no time left
  threat(s, m) {
    if (!s.alive || (m.phase === 0 && !m.hyper) || m.dead || m.big || m.sky || this.sameSide(m.owner, s.id)) return null;
    const left = m.phase === 0 ? m.flight.T + m.flight.sinkTime + 1 : m.phase === 1 ? m.flight.T - m.t + m.flight.sinkTime : m.flight.sinkTime - m.t;
    const off = (t) => Math.hypot(m.tx - s.x - Math.sin(s.hdg) * s.v * t, m.tz - s.z + Math.cos(s.hdg) * s.v * t);
    return left > 0 && Math.min(off(0), off(left)) < ANTI.threat ? left : null;
  }

  // Goes for the missile that will reach you first. With none coming your way, the nearest enemy one in range.
  // `auto` only ever fires at missiles that are locked onto you and will come down near you, one shot at a time.
  fireAnti(s, auto = false) {
    if (noAnti(factsOf(this, s))) return false;
    const n = inTurn(s, 'a', 'anti'), at = [COUNTERS[n][0], COUNTERS[n][1] - LIES.anti, COUNTERS[n][2]], { x, y, z } = outAt(s, at), wait = Math.max(0, -y / ANTI.rise) + HOLD.counter; // each has its own small hatch
    const list = [];
    for (const m of this.missiles) {
      if (m.phase !== 1 || m.dead || m.big || m.sky || this.sameSide(m.owner, s.id)) continue; // only the destroyer can stop a ballistic one
      const d = Math.hypot(m.x - s.x, m.y - s.y, m.z - s.z), left = this.threat(s, m), busy = this.antis.some((a) => a.owner === s.id && a.target === m);
      if (d > ANTI.range || (auto && (m.lock !== s.id || left === null || busy || m.tried?.has(s.id)))) continue;
      list.push({ m, score: (busy ? 1e6 : 0) + (left === null ? 1e4 + d : left) });
    }
    list.sort((a, b) => a.score - b.score);
    for (const { m } of list) {
      const path = planIntercept(m, x, z, wait, this.terrain);
      if (!path) continue;
      const left = m.flight.T - m.t, chance = m.hyper ? HYPER.caught : ANTI.least + (ANTI.chance - ANTI.least) * clamp((left - ANTI.late) / (ANTI.early - ANTI.late), 0, 1), hit = this.random() < chance;
      this.antis.push({ id: this.nextId++, owner: s.id, at, hold: HOLD.counter, target: m, hit, path, wait, x, y, z, hdg: bearingTo(x, z, path.x1, path.z1), pitch: Math.PI / 2, t: -wait });
      if (m.hyper) (m.tried ??= new Set()).add(s.id); // left to itself a boat tries once: more would only empty its tubes
      openPort(s, 'a' + n, HOLD.counter); s.antis--; s.used.anti++; s.antiCd = ANTI.cooldown;
      if (this.practice && s.antis === 0) s.antiRestock = ANTI.restock;
      s.transient = Math.max(s.transient, 0.4);
      s.flare = ANTI.exposed; // shown to the enemies near enough to notice, in updateContacts
      this.emit({ e: 'anti', x: r1(x), y: r1(y), z: r1(z), own: s.id }, this.hearing(s, ANTI.heard, true));
      return true;
    }
    if (!auto) this.emit({ e: 'antiNo', late: list.length > 0 }, [s.id]);
    return false;
  }

  moveAnti(a, dt) {
    const px = a.x, py = a.y, pz = a.z, was = a.t;
    a.t += dt;
    if (waits(a, this.subs.get(a.owner), dt)) return;
    if (a.t < 0) { const s = this.subs.get(a.owner); if (rises(a, s, dt, ANTI.rise, 6)) a.pitch = Math.PI / 2 + s.pitch; else a.y = Math.min(0, a.y); return; }
    if (was < 0) { a.off = { x: a.x - a.path.x0, y: Math.max(0, a.y), z: a.z - a.path.z0 }; this.emit({ e: 'breach', x: r1(a.x), z: r1(a.z), s: 1 }, this.hearing(this.subs.get(a.owner) ?? a, ANTI.heard, true)); }
    curveAt(a.path, Math.min(1, flown(a.t) / a.path.length), a);
    if (a.off) { const k = Math.max(0, 1 - a.t / Math.min(0.8, a.path.air * 0.7)); a.x += a.off.x * k; a.y += a.off.y * k; a.z += a.off.z * k; } // the boat has moved on since the path was worked out
    a.pitch = Math.atan2(a.y - py, Math.hypot(a.x - px, a.z - pz) || 0.001);
    if (a.t < a.path.air) return;
    a.dead = true;
    const m = a.target, gone = m.dead || m.phase !== 1;
    if (!gone && a.hit) {
      m.dead = true; m.ot = a.ot = this.time;
      this.emit({ e: 'boom', k: 'intercept', x: r1(m.x), y: r1(m.y), z: r1(m.z), h: r2(m.hdg), ...(m.hyper && { hy: 1 }) });
      this.emit({ e: 'antiHit', own: a.owner }, [...new Set([a.owner, m.owner])]);
      return;
    }
    this.emit({ e: 'boom', k: 'puff', x: r1(a.x), y: r1(a.y), z: r1(a.z) });
    if (!gone) this.emit({ e: 'antiMiss' }, [a.owner]);
  }

  // The submarine behind a name the captain uses: its own, or the made-up one of a contact not yet identified
  shipNamed(s, name) { return this.traffic.find((q) => `f${q.id}` === name && q.known.has(s.id) && afloat(q)) ?? null; }
  whoIs(s, name) {
    if (typeof name !== 'string') return null;
    const id = this.subs.has(name) ? name : [...this.contacts.get(s.id)].find(([, c]) => c.key === name)?.[0] ?? null, o = id && this.subs.get(id); return o && sheltered(this, o) ? null : id; // nobody can aim at a boat in the port
  }

  dropDecoy(s) {
    if (noDecoy(factsOf(this, s))) return;
    s.decoys--; if (this.practice && s.decoys === 0) s.decoyRestock = DECOY.restock;
    s.decoyLoad = DECOY.reload; s.decoyCd = --s.decoyUp > 0 ? DECOY.gap : DECOY.reload; // decoyCd: until the next can leave
    const lost = DECOYS.map((_, n) => n).filter((n) => isLost(s, 'd', n)); DECOYS.forEach((_, n) => { if (!lost.includes(n)) openPort(s, 'd' + n, 0.2); });
    const at = turned(...STERN, s.hdg, s.pitch, s.roll, {});
    this.decoys.push({
      id: this.nextId++, owner: s.id, life: DECOY.life,
      x: s.x + at.x, y: s.y + at.y, z: s.z + at.z, h: s.hdg, v: s.v, p: s.pitch, r: s.roll, w: s.yaw ?? 0, u: s.vy, q: s.gain ?? 0, age: 0, spent: false, ...(lost.length && { shut: lost }),
    });
  }

  // ---- the SeaScan drone ---------------------------------------------------
  launchDrone(s, m = {}) {
    if (noScan(factsOf(this, s)) || this.drones.some((d) => d.owner === s.id)) return;
    const way = s.hdg + SCAN.out; // it needs open water in front of the tube
    if ([65, 85, 110].some((f) => this.terrain.heightAt(s.x + Math.sin(way) * f, s.z - Math.cos(way) * f) > -12)) { this.emit({ e: 'scanNo' }, [s.id]); return; }
    const d = { id: this.nextId++, owner: s.id, age: 0, cmd: s.hdg, hdg: s.hdg, pitch: 0, x: 0, y: 0, z: 0, left: SCAN.life, manual: false, goal: null, route: [], lure: false, thr: SCAN.lure.throttle, rudCmd: 0, rud: 0, dive: 0, orderY: 0, vy: 0, circling: false, saw: new Map(), shown: new Map() };
    this.drones.push(d); this.sendDrone(d, m); openPort(s, 'p0', SCAN.launch - 1);
    this.moveDrone(d, 0);
    this.emit({ e: 'scan', own: s.id, sent: d.goal ? 1 : 0 }, [s.id]);
  }

  moveDrone(d, dt) {
    const s = this.subs.get(d.owner);
    if (!s?.alive) { this.endDrone(d, 'lost'); return; }
    d.age += dt;
    if (d.age < SCAN.launch) { // sliding out of the bow, carried along by the submarine
      const T = SCAN.tube, k = Math.max(0, d.age - 0.7) / (SCAN.launch - 0.7), run = 24 * k * k;
      
      Object.assign(d, { ...outAt(s, [T.x + Math.sin(SCAN.out) * run, T.y - SCAN.down * run, T.z - Math.cos(SCAN.out) * run]), hdg: wrapAngle(s.hdg + SCAN.out), pitch: s.pitch, v: Math.max(0, s.v) + 23 * k });
      if (this.terrain.heightAt(d.x, d.z) > d.y - 1.5) d.y = Math.min(-1.5, this.terrain.heightAt(d.x, d.z) + 1.5);
      return;
    }
    // Going where its captain points or sent it, or else stopped and keeping watch
    const idle = !d.manual && !d.goal && !d.lure, top = idle ? 0 : SCAN.speed;
    d.left -= dt * (idle ? SCAN.watch : 1);
    if (!d.lure) d.v = approach(d.v, top, 14 * dt);
    if (d.goal && !d.manual) {
      const far = Math.hypot(d.goal.x - d.x, d.goal.z - d.z);
      if (far < d.goal.best - 5) Object.assign(d.goal, { best: far, tries: 0 }); else d.goal.tries += dt;
      if (far < (d.lure ? 75 : 40) || d.goal.tries > (d.lure ? 25 : 15)) { d.goal = d.route.shift() ?? null; d.circling = d.lure && !d.goal; } else d.cmd = bearingTo(d.x, d.z, d.goal.x, d.goal.z); // there, or it cannot get any nearer
    }
    // Steer that way, but round islands and back from the edge of the map
    const clear = (a) => { for (const f of [30, 70, 120]) { const x = d.x + Math.sin(a) * f, z = d.z - Math.cos(a) * f; if (Math.hypot(x, z) > WORLD.battleRadius + 100 || this.terrain.heightAt(x, z) > -14) return false; } return true; };
    if (d.lure && !d.goal && (d.manual || d.circling)) d.cmd = d.hdg;
    let want = d.cmd;
    const course = want;
    if (Math.hypot(d.x, d.z) > WORLD.battleRadius) want = bearingTo(d.x, d.z, 0, 0);
    else for (let k = 1; k < 16 && !clear(want); k++) want = course + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.4;
    if (d.lure) this.sailLure(d, want, want !== course, dt);
    else if (!idle) d.hdg = wrapAngle(d.hdg + clamp(wrapAngle(want - d.hdg) * 2.2, -SCAN.turn, SCAN.turn) * dt);
    const nx = d.x + Math.sin(d.hdg) * d.v * dt, nz = d.z - Math.cos(d.hdg) * d.v * dt, shore = this.terrain.heightAt(nx, nz);
    if (shore > -10 && shore > this.terrain.heightAt(d.x, d.z)) { // too shallow to go on: it stops short and swings round to the deepest water nearby
      let low = Infinity, out = d.hdg;
      for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6, h = this.terrain.heightAt(d.x + Math.sin(a) * 45, d.z - Math.cos(a) * 45); if (h < low) { low = h; out = a; } }
      d.v = 0; d.hdg = wrapAngle(d.hdg + clamp(wrapAngle(out - d.hdg), -SCAN.turn * dt, SCAN.turn * dt));
    } else { d.x = nx; d.z = nz; }
    // Hold its height above the highest ground just ahead
    let floor = -1e3;
    for (const f of [0, 12, 26, 42]) floor = Math.max(floor, this.terrain.heightAt(d.x + Math.sin(d.hdg) * f, d.z - Math.cos(d.hdg) * f) - f * 0.1);
    const level = Math.min(-3.5, floor + SCAN.height);
    if (d.lure) { // it sinks and rises like a submarine, and lifts over the ground ahead
      d.orderY = Math.max(clamp(d.orderY + (d.manual ? d.dive : 0) * 13 * dt, d.y - 60, d.y + 60), floor + 9); d.orderY = Math.min(d.orderY, -3.5);
      const cap = 2.6 + d.v * 0.3;
      d.vy = approach(d.vy, clamp((d.orderY - d.y) * 0.3, -cap, cap), 2.6 * dt);
    }
    const step = (d.lure ? d.vy : clamp((level - d.y) * 1.6, -SCAN.climb, SCAN.climb)) * dt;
    d.y = Math.max(d.y + step, Math.min(-1.5, this.terrain.heightAt(d.x, d.z) + 7));
    d.pitch += (clamp(Math.atan2(step / (dt || 1), Math.max(d.v, 15)), -0.6, 0.6) - d.pitch) * Math.min(1, dt * 3);
    for (const o of this.subs.values()) if (o.alive && d.age > SCAN.launch + 1.5 && this.hullPoint(o, d.x, d.y, d.z).d < boatOf(o).hull.radius + 1) { this.endDrone(d, 'wrecked'); return; }
    if (!d.lure) this.droneLooks(d);
    if (d.left <= 0) this.endDrone(d, 'flat');
  }

  // The fake noise goes on or off. With it on the drone sails like a submarine from where it is, and holds its course
  // and depth when nobody is steering.
  toggleLure(d) {
    d.lure = !d.lure;
    Object.assign(d, { thr: SCAN.lure.throttle, rudCmd: 0, rud: 0, dive: 0, vy: 0, orderY: d.y, circling: false });
    if (!d.goal) d.cmd = d.hdg;
  }
  sailLure(d, want, blocked, dt) {
    const L = SCAN.lure, thr = d.goal ? Math.max(d.thr, 2) : d.thr;
    d.v = approach(d.v, THROTTLES[thr].f * L.speed, (d.v > L.speed ? 14 : L.accel) * dt);
    if (d.manual) d.circling = false;
    const rud = blocked || !(d.manual || d.circling) ? clamp(wrapAngle(want - d.hdg) * 2.5, -1, 1) : d.manual ? d.rudCmd : 0.7; // sent somewhere, it circles once it is there
    d.rud = approach(d.rud, rud, 1.2 * dt);
    d.hdg = wrapAngle(d.hdg + d.rud * L.turn * clamp(d.v / (L.speed * 0.35), blocked ? 0.3 : -0.6, 1) * dt);
  }

  // Submarines show for as long as the drone has them in view, and mines for good
  droneLooks(d) {
    const sees = (o, range) => Math.hypot(o.x - d.x, o.z - d.z) < range && !this.terrain.lineBlocked(d.x, d.y, d.z, o.x, o.y, o.z);
    for (const o of this.subs.values()) {
      if (o.id === d.owner || !o.alive || !sees(o, SCAN.sight) || (!sees(o, SCAN.creeping) && this.floorCover(o) >= 0.5)) continue;
      this.reveal(d.owner, o.id, 0.6);
      this.contact(d.owner, o.id).drone = this.time;
      if (this.time - (d.saw.get(o.id) ?? -99) > 8) this.emit({ e: 'scanSaw', k: o.id }, [d.owner]);
      d.saw.set(o.id, this.time);
    }
    for (const m of this.mines) {
      if (m.dead || this.sameSide(m.owner, d.owner) || m.known.get(d.owner) >= 2 || !sees(m, SCAN.mines)) continue;
      m.known.set(d.owner, 2);
      this.emit({ e: 'scanMine' }, [d.owner]);
    }
  }

  // Send it to a place on the chart. It goes there by itself, then keeps watch. With `add`, that place comes after
  // the ones it already has, and it visits them in turn.
  sendDrone(d, m) {
    if (!d || ![m.x, m.z].every(Number.isFinite)) return;
    const k = Math.min(1, (WORLD.battleRadius - 20) / (Math.hypot(m.x, m.z) || 1));
    const place = { x: m.x * k, z: m.z * k, best: Infinity, tries: 0 };
    if (m.add && d.goal) { if (d.route.length < SCAN.stops - 1) d.route.push(place); return; }
    d.goal = place; d.route = []; d.manual = d.circling = false;
  }

  endDrone(d, why) {
    if (d.dead) return;
    d.dead = true;
    const s = this.subs.get(d.owner);
    if (s) s.scanCd = SCAN.reload;
    this.emit({ e: 'scanEnd', own: d.owner, why, x: r1(d.x), y: r1(d.y), z: r1(d.z) }, this.hearing(d, 1500, true).concat(d.owner));
  }

  // ---- sonar mines ---------------------------------------------------------
  dropMine(s) {
    if (noMine(factsOf(this, s))) return;
    s.mines--;
    s.mineCd = MINE.cooldown;
    const sin = Math.sin(s.hdg), cos = Math.cos(s.hdg), turn = 1 - (s.used.mine++ % 2), n = isLost(s, 'm', turn) ? 1 - turn : turn, at = MINEPORTS[n].map((v, i) => (i ? v : v * LIES.mine)); openPort(s, 'm' + n, HOLD.mine);
    this.mines.push({
      id: this.nextId++, owner: s.id, age: 0, wait: 0, hdg: s.hdg + (LANE && at[0] < 0 ? Math.PI : 0), /* its foot leads */ vx: sin * s.v + cos * Math.sign(at[0]) * 5, vz: -cos * s.v + sin * Math.sign(at[0]) * 5, known: new Map(), // viewer -> how many of its pings reached them
      ...outAt(s, at), at, hold: HOLD.mine,
    });
    this.emit({ e: 'mine' }, [s.id]);
  }

  moveMine(m, dt) {
    if (waits(m, this.subs.get(m.owner), dt)) return;
    m.age += dt; const boat = this.subs.get(m.owner);
    if (LANE && m.age < LANE.mine / 5 && boat?.alive) { Object.assign(m, outAt(boat, laneAt(m.at, m.age * 5)), { vx: Math.sin(boat.hdg) * boat.v + Math.cos(boat.hdg) * Math.sign(m.at[0]) * 5, vz: -Math.cos(boat.hdg) * boat.v + Math.sin(boat.hdg) * Math.sign(m.at[0]) * 5 }); return; } // in line with its tube until its tail is outside
    if (m.age < 6) { // it drifts to a stop just below where it was let go, then hangs there
      const slow = Math.exp(-(LANE ? m.age - LANE.mine / 5 : m.age) * 1.4);
      m.x += m.vx * slow * dt; m.z += m.vz * slow * dt;
      m.y = Math.min(-2.5, Math.max(m.y - 3.4 * slow * dt, this.terrain.heightAt(m.x, m.z) + 1.5));
    }
    if (m.age < MINE.arm) return;
    m.wait = Math.max(0, m.wait - dt);
    const near = [];
    for (const s of this.subs.values()) {
      if (!s.alive || this.sameSide(s.id, m.owner)) continue;
      const d = Math.hypot(s.x - m.x, s.y - m.y, s.z - m.z);
      if (d > MINE.far + boatOf(s).hull.half || this.terrain.lineBlocked(m.x, m.y, m.z, s.x, s.y, s.z)) continue;
      if (this.hullPoint(s, m.x, m.y, m.z).d < MINE.fuse) {
        this.endMine(m);
        this.boom(m, 'mine'); nearBlast(this, m, s);
        this.strike(s, MINE.damage + (this.random() * 2 - 1) * KILL_CAM.spread, m.owner, 'mine', 1, m);
        return;
      }
      if (d < MINE.near + (MINE.far - MINE.near) * Math.min(1, Math.abs(s.v) / SUB.vmax)) near.push(s);
    }
    if (m.wait > 0 || !near.length) return;
    m.wait = MINE.every;
    const owner = this.subs.get(m.owner);
    for (const s of near) {
      const n = (m.known.get(s.id) ?? 0) + 1;
      m.known.set(s.id, n);
      if (n === 1) { const a = this.random() * Math.PI * 2, q = Math.sqrt(this.random()) * MINE.error * 0.85; (m.rough ??= new Map()).set(s.id, { x: m.x + Math.sin(a) * q, z: m.z + Math.cos(a) * q }); }
      const at = n > 1 ? m : m.rough.get(s.id);
      this.emit({ e: 'minePinged', n, x: r1(at.x), y: r1(m.y), z: r1(at.z) }, [s.id]);
      if (owner?.alive) { this.reveal(owner.id, s.id, MINE.hold); owner.prints.set(s.id, 0); }
    }
    this.emit({ e: 'minePing', x: r1(m.x), y: r1(m.y), z: r1(m.z), el: near.map((s) => ({ k: s.id, x: r1(s.x), y: r1(s.y), z: r1(s.z), h: r3(s.hdg), p: r3(s.pitch), r: r3(s.roll) })) }, [m.owner]);
  }

  endMine(m) {
    m.dead = true;
    const s = this.subs.get(m.owner);
    if (this.practice && s) s.mines = Math.min(this.full('mine'), s.mines + 1); // practice hands you another
  }

  ping(s) {
    if (s.pingCd > 0 || s.sys.sonar > 0) return;
    s.pingCd = PING.cooldown;
    // Every hull in the way of the ping leaves a shadow on the ground behind it, also one that the ping does not find
    const shade = [...this.subs.values()].filter((o) => o !== s && o.alive && Math.hypot(o.x - s.x, o.y - s.y, o.z - s.z) < PING.range / 2 && !this.terrain.lineBlocked(s.x, s.y, s.z, o.x, o.y, o.z)).map((o) => [r1(o.x), r1(o.y), r1(o.z), r3(o.hdg), r3(o.pitch)]);
    this.emit({ e: 'ping', x: r1(s.x), y: r1(s.y), z: r1(s.z), own: s.id, ...(shade.length ? { sh: shade } : {}) }, [s.id]);
    this.pingDrones(s); warHears(this, s);
    for (const q of this.traffic) { // an echo with the wrong shape for a submarine
      const d = Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z);
      if (d < PING.range && !this.terrain.lineBlocked(s.x, s.y, s.z, q.x, Math.min(q.y, -4), q.z)) this.delayed.push({ at: this.time + (2 * d) / PING.soundSpeed, viewer: s.id, sort: q });
    }
    for (const o of this.subs.values()) {
      if (o === s || !o.alive) continue;
      const d = Math.hypot(o.x - s.x, o.y - s.y, o.z - s.z);
      const blocked = this.terrain.lineBlocked(s.x, s.y, s.z, o.x, o.y, o.z);
      const reach = PING.range * (this.acrossLayer(s, o) ? 0.75 : 1), found = reach * (1 - (1 - COVER.ping) * this.floorCover(o));
      // Everyone hears a ping from much further away than it can find them
      if (d < reach * 1.8 && !blocked) {
        this.delayed.push({ at: this.time + d / PING.soundSpeed, viewer: o.id, target: s.id, hold: 9, heard: true });
      }
      if (d < found && !blocked) {
        this.delayed.push({ at: this.time + (2 * d) / PING.soundSpeed, viewer: s.id, target: o.id, hold: 7 });
      }
    }
  }

  // Enemy drones that a ping from `s` finds
  pingDrones(s) {
    for (const d of this.drones) {
      if (this.sameSide(d.owner, s.id)) continue;
      const far = Math.hypot(d.x - s.x, d.y - s.y, d.z - s.z);
      if (far > PING.range * SCAN.pinged * (this.acrossLayer(s, d) ? 0.75 : 1) || this.terrain.lineBlocked(s.x, s.y, s.z, d.x, d.y, d.z)) continue;
      const from = this.time + (2 * far) / PING.soundSpeed;
      d.shown.set(s.id, { from, to: from + SCAN.shown });
    }
  }
  seesDrone(s, d) {
    const q = d.shown.get(s.id);
    return (q && this.time >= q.from && this.time < q.to) || (Math.hypot(d.x - s.x, d.z - s.z) < SCAN.seen && !this.terrain.lineBlocked(s.x, s.y, s.z, d.x, d.y, d.z));
  }

  // Damage control starts by itself as soon as something is broken, if it has recharged
  repair(s) {
    if (s.quiet > 0 || s.quietOn || s.dcCd > 0 || (s.flood === 0 && !SYSTEMS.some((k) => s.sys[k] > 0))) return;
    s.dcCd = DAMAGE_CONTROL.cooldown;
    s.dcT = DAMAGE_CONTROL.duration;
  }

  // Send a torpedo that is still on its wire to a place on the map. It keeps its depth, but clears the ground on the way
  guide(s, m) {
    const t = this.torpedoes.find((q) => q.id === m.i && q.owner === s.id && q.wire);
    if (!t || ![m.x, m.z].every(Number.isFinite)) return;
    let y = t.y;
    for (let k = 0; k <= 1; k += 0.05) y = Math.max(y, this.terrain.heightAt(t.x + (m.x - t.x) * k, t.z + (m.z - t.z) * k) + 25);
    this.takeOver(t); t.to = { x: m.x, y: Math.min(-4, y), z: m.z };
  }
  // The shooter's orders come before whatever the torpedo was after
  takeOver(t) {
    t.target = t.decoy = t.mine = t.ship = t.bait = t.search = t.course = t.slope = t.to = null; t.lost = t.rest = 0; t.held = WIRE.hold;
    t.cmd = t.hdg; t.depthY = t.y;
  }
  endOfWire(t) { t.wire = false; this.emit({ e: 'wireCut', end: 1 }, [t.owner]); }
  // What the boat does to the wires of the torpedoes it has out
  workWires(s, dt) {
    const mine = this.torpedoes.filter((t) => t.wire && t.owner === s.id && (t.run < WIRE.length || this.endOfWire(t)));
    if (!mine.length) { s.strain = 0; return; }
    const hard = Math.abs(s.v) > WIRE.speed || Math.abs(s.vy) > WIRE.climb || (Math.abs(s.rud) > WIRE.rudder && Math.abs(s.v) > WIRE.turning);
    s.strain = Math.max(0, s.strain + (hard ? dt : -dt) / WIRE.snap);
    if (s.alive && s.strain < 1) return;
    s.strain = 0;
    for (const t of mine) t.wire = false;
    if (s.alive) this.emit({ e: 'wireCut' }, [s.id]);
  }

  // Pay out the towed array or reel it in. Asking again while it is still coming in cuts it loose
  workArray(s) {
    if (s.arrayOn) s.arrayOn = false;
    else if (s.array > 0) this.cutArray(s);
    else if (s.arrayCd === 0) s.arrayOn = true;
  }
  cutArray(s) {
    if (s.array === 0) return;
    s.arrayOn = false; s.array = 0; s.arrayCd = ARRAY.spare;
    this.emit({ e: 'arrayCut' }, [s.id]);
  }

  blow(s) {
    if (s.blowCd > 0 || -s.y < 12) return;
    s.blowCd = BLOW.cooldown;
    s.blowT = BLOW.duration; s.plunging = false;
    s.quietOn = false; // nothing about it is quiet
    this.emit({ e: 'blow', x: r1(s.x), y: r1(s.y), z: r1(s.z), own: s.id }, this.hearing(s, 2200, true));
  }

  // How deep an emergency dive may take it from where it is, in metres
  plungeTo(s) {
    let floor = -Infinity; const { half } = boatOf(s).hull, run = Math.max(0, s.v) * PLUNGE.ahead, sin = Math.sin(s.hdg), cos = Math.cos(s.hdg);
    for (let d = -half; d <= half + run; d += 22) for (const side of [-12, 12]) floor = Math.max(floor, this.terrain.heightAt(s.x + sin * d + cos * side, s.z - cos * d + sin * side));
    return Math.max(SUB.surfaceDepth, Math.min(PLUNGE.depth, crushDepthOf(s.hull) - PLUNGE.spare, -floor - PLUNGE.clear));
  }
  // Floods the ballast tanks. Pressed again, or steered upwards, it pumps them out and levels off where it is
  plunge(s) {
    if (s.plunging) { this.endPlunge(s); return; }
    if (s.plungeCd > 0 || this.plungeTo(s) + s.y < PLUNGE.least) return;
    s.plunging = true; s.plungeCd = PLUNGE.cooldown; s.blowT = 0; s.quietOn = false;
    this.emit({ e: 'plunge', x: r1(s.x), y: r1(s.y), z: r1(s.z), own: s.id }, this.hearing(s, 1500, true));
  }
  endPlunge(s, y = s.y + s.vy * 1.4) { s.plunging = false; s.orderY = Math.min(-SUB.surfaceDepth, Math.max(y, -this.plungeTo(s))); }

  // ---- simulation --------------------------------------------------------
  tick(dt) {
    this.time += dt;
    if (this.time < 0) return;
    portOf(this)?.step(this, dt);
    for (const s of this.subs.values()) {
      if (s.target && s.alive) { if (!s.berth) command(this, s, dt); if (s.dmg) harmOf(s).captain(this, s, dt); else s.orderY = Math.max(s.orderY, 25 - crushDepthOf(s.hull)); portOf(this)?.captain(this, s, dt); } // no captain goes deeper than the hull can stand
      this.moveSub(s, dt);
    }
    adrift(this, dt);
    if (this.shocks.length) moveShocks(this, dt);
    if (this.tides.length || this.greats.length) this.meet();
    for (const w of this.tides) { const was = w.age; w.age += dt; if (w.age <= 0) continue; if (was <= 0 && w.air) nukeAir(this, { x: w.x, y: 0, z: w.z }, w.by, w.air); for (const s of this.subs.values()) if (s.alive) { this.ride(s, w, dt); if (w.back) this.ride(s, w.back, dt); } }
    if (this.tides.length) this.tides = this.tides.filter((w) => w.age * TIDE.speed < TIDE.reach * (w.size ?? 1));
    for (const w of this.greats) this.moveGreat(w, dt);
    if (this.greats.length) this.greats = this.greats.filter((w) => w.age * DEEPWAVE.speed < DEEPWAVE.reach);
    if (this.practice) this.respawnSunk(dt);
    this.ramming();
    if (this.traffic.length) moveTraffic(this, dt);
    warArms(this, dt);
    moveAir(this, dt);
    moveOrbital(this, dt);
    for (const s of this.subs.values()) this.workWires(s, dt);
    for (const t of this.torpedoes) this.moveTorpedo(t, dt);
    for (const m of this.missiles) this.moveMissile(m, dt);
    for (const q of this.rockets) moveRocket(this, q, dt);
    this.rockets = this.rockets.filter((q) => !q.dead);
    for (const a of this.antis) this.moveAnti(a, dt);
    over(this, 'antis', true);
    for (const d of this.drones) this.moveDrone(d, dt);
    this.drones = this.drones.filter((d) => !d.dead);
    for (const m of this.mines) if (!m.dead) this.moveMine(m, dt);
    this.mines = this.mines.filter((m) => !m.dead);
    for (const d of this.decoys) { d.life -= dt; d.age += dt; }
    for (const t of this.torpedoes) if ((t.kill = !t.dead && this.killShot(t)) && this.subs.has(t.owner)) this.reveal(t.owner, t.target, 0.5); // the camera needs something to look at
    this.torpedoes = this.torpedoes.filter((t) => !t.dead);
    for (const m of this.missiles) if ((m.kill = m.dead ? null : this.missileKill(m)) && this.subs.has(m.owner)) this.reveal(m.owner, m.kill, 0.5);
    over(this, 'missiles', true);
    this.decoys = this.decoys.filter((d) => d.life > 0);

    this.delayed = this.delayed.filter((p) => {
      if (p.at > this.time) return true;
      if (p.sort) { identify(this, p.viewer, p.sort); return false; }
      const target = this.subs.get(p.target);
      if (!target?.alive) return false;
      this.reveal(p.viewer, p.target, p.hold);
      if (p.heard) this.emit({ e: 'pinged', x: r1(target.x), y: r1(target.y), z: r1(target.z) }, [p.viewer]);
      else {
        this.subs.get(p.viewer)?.prints.set(p.target, 0);
        this.emit({ e: 'echo', k: p.target, x: r1(target.x), y: r1(target.y), z: r1(target.z), h: r3(target.hdg), p: r3(target.pitch), r: r3(target.roll) }, [p.viewer]);
      }
      return false;
    });
    if (!this.practice && this.time >= this.nextSweep) {
      this.nextSweep = this.sweeps.find((t) => t > this.time) ?? Infinity;
      for (const s of this.subs.values()) if (s.alive) s.exposed = Math.max(s.exposed, 6);
      this.emit({ e: 'sweep' });
    }
    this.wearPrints(dt);
    this.contactTimer -= dt;
    if (this.contactTimer <= 0) { this.contactTimer += 0.2; this.updateContacts(0.2); }
    this.checkOver();
  }

  // The points your ping left on a submarine fade faster the more either of you moves
  wearPrints(dt) {
    const haste = (s) => Math.min(1, Math.abs(s.v) / SUB.vmax);
    for (const s of this.subs.values()) for (const [id, worn] of s.prints) {
      const o = this.subs.get(id), now = worn + (dt / PRINT.linger) * (1 + PRINT.rush * (haste(s) + (o ? haste(o) : 0)));
      if (!s.alive || !o?.alive || now >= 1) s.prints.delete(id); else s.prints.set(id, now);
    }
  }

  checkOver() {
    if (this.over || this.practice) return;
    const alive = [...this.subs.values()].filter((s) => s.alive);
    if (this.targets.length && !this.ffa) { // two sides: it ends when one of them is gone
      const bots = alive.filter((s) => s.target).length, people = alive.length - bots;
      if (!bots || !people) this.over = { winner: people ? 'players' : bots ? 'bots' : null, reason: people || bots ? 'last' : 'draw' };
      else if (this.time >= this.limit) this.over = { winner: null, reason: 'time' };
      return;
    }
    if (alive.length === 0) this.over = { winner: null, reason: 'draw' };
    else if (alive.length === 1) this.over = { winner: alive[0].id, reason: 'last' };
    else if (this.time >= this.limit) {
      alive.sort((a, b) => b.hull - a.hull);
      const tie = Math.round(alive[0].hull) === Math.round(alive[1].hull);
      this.over = { winner: tie ? null : alive[0].id, reason: 'time' };
    }
  }

  moveSub(s, dt) {
    for (const k of ['missileCd', 'antiCd', 'flare', 'decoyCd', 'pingCd', 'scanCd', 'mineCd', 'dcCd', 'blowCd', 'blowT', 'plungeCd', 'exposed', 'sky', 'bumpCd', 'arrayCd', 'podCd']) s[k] = Math.max(0, s[k] - dt);
    s.transient = Math.max(0, s.transient - dt * 0.12);
    const ok = (k) => s.sys[k] <= 0;

    if (s.alive) {
      s.quiet = clamp(s.quiet + (s.quietOn ? dt : -dt) / QUIET.shift, 0, 1);
      s.array = clamp(s.array + (s.arrayOn ? dt : -dt) / ARRAY.time, 0, 1);
      const work = s.quiet > 0 || s.quietOn ? 0 : dt; // loading and repairs make noise, so they wait
      const rate = ok('tubes') ? 1 : 0.45;
      this.fitTubes(s); s.tubes = s.tubes.map((t) => (t > 0 ? Math.max(0, t - work * rate) : t));
      for (const k of SYSTEMS) s.sys[k] = Math.max(0, s.sys[k] - work);
      this.satellite(s, dt);
      if (s.bay || s.bays.length) lineUp(s);
      if (s.bay) this.workBay(s, dt);
      for (const b of [...s.bays]) this.workBay(s, dt, b);
      if (s.silos) workSilos(s, dt);
      if (s.plan) workPlan(this, s);
      loadPod(this, s, dt); if (s.pod) workPod(this, s, dt);
      if (s.ports) for (const [k, t] of s.ports) if (t <= dt) s.ports.delete(k); else s.ports.set(k, t - dt);
      if (s.salvoRestock > 0 && (s.salvoRestock -= dt) <= 0) s.salvos = room(s, 'r', this.full('rockets'));
      if (s.icbmRestock > 0 && (s.icbmRestock -= dt) <= 0) { s.icbms = roomFor(s, 'n', this.full('icbm')); refill(s); }
      if (s.deepRestock > 0 && (s.deepRestock -= dt) <= 0) { s.deeps = roomFor(s, 'd', this.full('deep')); refill(s); }
      if (s.restock > 0 && (s.restock -= dt) <= 0) { s.missiles = roomIn(s, 'm', s.allMissiles); reloadHatches(s, 'm'); }
      if (s.hyperRestock > 0 && (s.hyperRestock -= dt) <= 0) { s.hypers = roomIn(s, 'h', s.allHypers); reloadHatches(s, 'h'); }
      if (s.decoyLoad > 0 && (s.decoyLoad -= dt) <= 0) { s.decoyUp = DECOY.ready; s.decoyCd = 0; }
      if (s.decoyRestock > 0 && (s.decoyRestock -= dt) <= 0) s.decoys = room(s, 'd', this.full('decoy'));
      mindBoat(this, s);
      if (s.tomahawkRestock > 0 && (s.tomahawkRestock -= dt) <= 0) s.tomahawks = TOMAHAWK.count;
      if (s.nukeRestock > 0 && (s.nukeRestock -= dt) <= 0) s.nukes = NUKETORP.count;
      if (s.racksRestock > 0 && (s.racksRestock -= dt) <= 0) this.stock(s, s.taken);
      if (s.antiRestock > 0 && (s.antiRestock -= dt) <= 0) { s.antis = room(s, 'a', this.full('anti')); s.used.anti = 0; }
      if (s.autoSam && !s.target && s.sams > 0 && s.samCd <= 0 && -s.y <= SAM.depth && this.aircraft.length) fireSam(this, s, {}, true);
      if (!s.target && s.antis > 0 && s.antiCd === 0 && this.missiles.length) { // by itself if its captain wants that, and always while they fly, when the crew does it. Their own setting stays as it is
        const alone = !s.captain && !!flownBy(this, s.id); if ((alone || s.auto) && this.fireAnti(s, true) && alone) this.emit({ e: 'crewAnti', n: Number.isFinite(s.antis) ? s.antis : -1 }, [s.id]);
      }
      if (s.dmg) harmOf(s).step(this, s, dt); else if (!s.target) this.repair(s);
      if (s.dcT > 0) {
        s.dcT -= work;
        if (s.dcT <= 0) {
          s.dcT = 0; s.flood = 0;
          for (const k of SYSTEMS) s.sys[k] = 0;
          this.emit({ e: 'repaired' }, [s.id]);
        }
      }
      if (s.flood > 0 && !s.dmg) {
        this.hurt(s, s.flood * 0.42 * dt, null, 'flooding');
        s.flood = Math.max(0, s.flood - dt / 32);
      }
      // A hull that has just been damaged gives way slowly, and then no faster than a boat can still climb out of it
      const weak = s.dmg ? s.limit : crushDepthOf(s.hull); s.limit = weak > s.limit ? weak : Math.max(weak, s.limit - SUB.weak.give * dt);
      const over = -s.y - SUB.crushDepth, past = -s.y - s.limit;
      if (over > 0) this.hurt(s, (0.8 + over * 0.07) * dt, null, 'crush depth'); else if (past > 0) this.hurt(s, Math.min(2, 0.6 + past * 0.02) * dt, null, 'crush depth');
    }

    if (s.berth && s.alive && portOf(this)?.tow(this, s, dt)) return;
    const fit = s.alive && s.dmg ? s.fit : null, towing = s.array > 0 || s.arrayOn, most = s.quietOn ? QUIET.throttle : towing ? ARRAY.throttle : THROTTLES.length - 1;
    const target = s.alive ? THROTTLES[Math.min(s.thr, most)].f * SUB.vmax * (towing ? ARRAY.drag : 1) * (fit ? fit.speed : ok('engine') ? 1 : 0.5) * (1 - 0.18 * Math.abs(s.rud)) : 0;
    const before = s.v; s.v = approach(s.v, target, SUB.accel * (Math.abs(target) < Math.abs(s.v) ? 1.3 : 1) * dt); s.gain = (s.v - before) / dt;
    s.rud = approach(s.rud, s.alive ? s.rudCmd * (fit ? fit.turn : ok('rudder') ? 1 : 0.4) : 0, 0.8 * dt);
    const yawRate = s.rud * SUB.turnRate * clamp(s.v / (SUB.vmax * 0.35), -0.6, 1);

    let vyTarget;
    if (s.plunging) { const to = -this.plungeTo(s); if (!s.alive || s.dive > 0 || s.leap || s.y - to < 1.5) this.endPlunge(s, s.dive > 0 ? undefined : to); else s.orderY = to; }
    if (!s.alive) vyTarget = -9;
    else if (s.plunging) vyTarget = -Math.min(PLUNGE.rate, (s.y - s.orderY) * 0.32 + 0.4) * (fit ? Math.max(0.35, fit.climb) : 1);
    else if (s.blowT > 0) { vyTarget = fit ? fit.blow : 15; s.orderY = -SUB.surfaceDepth; } else {
      s.orderY = clamp(s.orderY + s.dive * 13 * dt, -420, -SUB.surfaceDepth);
      s.orderY = clamp(s.orderY, s.y - 60, s.y + 60);
      const cap = (2.6 + Math.abs(s.v) * 0.3) * (fit ? fit.climb : ok('rudder') ? 1 : 0.6);
      vyTarget = clamp((s.orderY - s.y) * 0.3, -cap, cap) - (fit ? fit.sink : s.flood * 0.7);
    }
    const rest = -SUB.surfaceDepth;
    // Coming up fast, as after an emergency blow, it bursts out of the sea and slams back down (breach.js)
    if (!s.leap && s.alive && s.blowT > 0 && s.vy > 5 && bowOut(s)) { s.leap = 1; s.tip = 0; s.orderY = rest; }
    if (s.leap && (s.y >= rest || s.vy <= 0)) s.blowT = 0; // the tanks are heard until it is up
    if (s.leap && (!s.alive || (s.leap < 0 && s.y < rest && (settled(s) || s.orderY < rest - 1)))) s.leap = 0;
    const from = s.y; if (s.leap) breach(s, dt); else s.vy = approach(s.vy, vyTarget, (s.blowT > 0 || s.plunging ? 4 : 2.6) * dt);
    const wantPitch = s.alive ? clamp(Math.atan2(s.vy, Math.max(Math.abs(s.v), 11)), -0.45, 0.45) : -0.5;
    if (!s.leap) s.pitch += (wantPitch + (fit?.trim ?? 0) - s.pitch) * Math.min(1, dt * 0.9);
    const wantRoll = s.alive ? s.rud * 0.13 * clamp(s.v / SUB.vmax, 0, 1) : 0.6;
    s.roll += (wantRoll + (fit?.list ?? 0) - s.roll) * Math.min(1, dt * 0.7);

    s.yaw = yawRate; const hdg = wrapAngle(s.hdg + yawRate * dt);
    let x = s.x + Math.sin(hdg) * s.v * dt;
    let z = s.z - Math.cos(hdg) * s.v * dt;
    let y = s.leap ? s.y : s.y + s.vy * dt; s.y = from;
    if (y > rest && !s.leap) { y = rest; s.vy = Math.min(0, s.vy); }
    if (s.leap > 0 && y < rest && s.vy < 0) { s.leap = -1; s.transient = Math.max(s.transient, 0.5); }
    const rad = Math.hypot(x, z);
    if (rad > WORLD.hardRadius) { x *= WORLD.hardRadius / rad; z *= WORLD.hardRadius / rad; }

    if (!this.touches(x, y, z, hdg, s.pitch, s)) Object.assign(s, { x, y, z, hdg });
    else this.ground(s, x, y, z, hdg);

    const n = noiseLevel(s.v, -s.y);
    s.cav = s.alive && n.cavitating;
    s.noise = s.alive ? Math.min(1.5, hushed(n.noise, s.quiet) + s.transient + (s.blowT > 0 ? 0.6 : s.plunging ? PLUNGE.noise : 0) + (s.flood > 0 ? 0.1 : 0)) : 0;
  }

  satellite(s, dt) {
    if (!this.mastUp(s)) { s.sat = 0; return; }
    s.sat += dt;
    if (s.sat < SATELLITE.time) return;
    s.sat = 0;
    let n = 0;
    for (const o of this.subs.values()) {
      if (o === s || !o.alive || (o.quietOn && o.quiet === 1 && -o.y > QUIET.unseen)) continue;
      const a = this.random() * Math.PI * 2, q = Math.sqrt(this.random()) * SATELLITE.error * 0.9;
      // A snapshot of where they were. It never says who they are or how deep.
      this.contact(s.id, o.id).sat = { x: o.x + Math.sin(a) * q, z: o.z + Math.cos(a) * q, until: this.time + SATELLITE.shown };
      n++;
    }
    this.emit({ e: 'satellite', n }, [s.id]);
  }
  // Everyone with a mast up, whoever is only watching, and `own`, whose missile it is
  inTouch(own) { return [...this.subs.values()].filter((s) => s.id === own || !s.alive || this.mastUp(s)).map((s) => s.id); }
  mastUp(s) { return s.alive && -s.y <= SUB.periscopeDepth; }

  touches(x, y, z, hdg, pitch, s) {
    const { hull, probes } = boatOf(s), sin = Math.sin(hdg), cos = Math.cos(hdg), rise = Math.sin(pitch);
    for (const f of probes.floor) {
      if (this.terrain.heightAt(x + sin * f, z - cos * f) > y + rise * f - hull.radius || (this.port && portOf(this).wall(this, x + sin * f, y, z - cos * f))) return true;
    }
    return false;
  }

  ground(s, x, y, z, hdg) {
    const hit = (damage) => {
      if (s.bumpCd > 0 || !s.alive) return;
      s.bumpCd = 2.5;
      if (damage > 0.5) { this.hurt(s, damage, null, 'grounding'); this.emit({ e: 'bump', d: r1(damage) }, [s.id]); }
    };
    // Settling onto the bottom, or sliding up a gentle slope
    for (const lift of [s.y, s.y + 0.4, s.y + 1]) {
      const ny = Math.min(lift, -SUB.surfaceDepth);
      if (!this.touches(x, ny, z, hdg, s.pitch, s)) {
        hit(Math.max(0, -s.vy - 4) * 0.8 + Math.max(0, Math.abs(s.v) - 12) * 0.15);
        Object.assign(s, { x, y: ny, z, hdg });
        s.vy = Math.max(0, s.vy);
        s.v *= 0.995;
        s.orderY = Math.max(s.orderY, ny - 2);
        return;
      }
    }
    // Ran into a cliff: stop dead, level out and rise a little if there is room
    hit(Math.max(0, Math.abs(s.v) - 5) * 0.6);
    s.v *= -0.2;
    s.vy = 0;
    s.pitch *= 0.8;
    const up = Math.min(s.y + 0.15, -SUB.surfaceDepth);
    if (!this.touches(s.x, up, s.z, s.hdg, s.pitch, s)) s.y = up;
  }

  ramming() {
    const subs = [...this.subs.values()].filter((s) => s.alive);
    for (let i = 0; i < subs.length; i++) {
      for (let j = i + 1; j < subs.length; j++) {
        const a = subs[i], b = subs[j], A = boatOf(a), B = boatOf(b), wide = A.hull.radius + B.hull.radius;
        if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > A.hull.half + B.hull.half) continue;
        let close = Infinity, px = 0, pz = 0;
        for (const f of A.probes.ram) {
          const x = a.x + Math.sin(a.hdg) * f, y = a.y + Math.sin(a.pitch) * f, z = a.z - Math.cos(a.hdg) * f;
          const q = this.hullPoint(b, x, y, z);
          if (q.d < close) { close = q.d; px = x - q.x; pz = z - q.z; }
        }
        if (close > wide) continue;
        const len = Math.hypot(px, pz) || 1;
        const push = (wide - close) / 2 + 0.1;
        for (const [s, k] of [[a, 1], [b, -1]]) {
          const x = s.x + (px / len) * push * k, z = s.z + (pz / len) * push * k;
          if (!this.touches(x, s.y, z, s.hdg, s.pitch, s)) { s.x = x; s.z = z; }
        }
        const speed = Math.hypot(
          Math.sin(a.hdg) * a.v - Math.sin(b.hdg) * b.v, a.vy - b.vy, Math.cos(a.hdg) * a.v - Math.cos(b.hdg) * b.v,
        );
        if (a.bumpCd > 0 || b.bumpCd > 0) continue;
        a.bumpCd = b.bumpCd = 2.5;
        const dmg = clamp(speed * 1.1, 2, 35);
        this.hurt(a, dmg, b.id, 'collision'); this.hurt(b, dmg, a.id, 'collision');
        a.v *= 0.3; b.v *= 0.3;
        this.emit({ e: 'bump', d: r1(dmg) }, [a.id, b.id]);
      }
    }
  }

  // Closest point on a sub's centreline
  hullPoint(s, x, y, z) {
    const cp = Math.cos(s.pitch);
    const dx = Math.sin(s.hdg) * cp, dy = Math.sin(s.pitch), dz = -Math.cos(s.hdg) * cp;
    const { half } = boatOf(s).hull, t = clamp((x - s.x) * dx + (y - s.y) * dy + (z - s.z) * dz, -half, half);
    const px = s.x + dx * t, py = s.y + dy * t, pz = s.z + dz * t;
    return { d: Math.hypot(x - px, y - py, z - pz), x: px, y: py, z: pz };
  }

  moveTorpedo(t, dt) {
    if (waits(t, this.subs.get(t.owner), dt)) { t.pitch = this.subs.get(t.owner)?.pitch ?? 0; return; }
    if (slides(t, this.subs.get(t.owner), dt, 14)) { t.age += dt; t.clear = Math.min(t.clear, 0.25); return; }
    const N = kindOf(t), dark = t.fast && !t.lit; // dark: its rocket has yet to light
    t.age += dt;
    t.v = dark ? Math.max(15, t.v - 6 * dt) : t.nuke && t.v > N.speed ? Math.max(N.speed, t.v - 7 * dt) : Math.min(N.speed, t.v + (t.fast ? N.thrust : 22) * dt);
    let wantHdg = t.cmd;
    let wantPitch = clamp((t.depthY - t.y) * 0.012, -0.5, 0.5);
    let turn = t.clear > 0 ? 0 : dark ? N.swing : N.turnRate * (t.age < 2.5 ? 1.4 : 1); // it swings round quickest while it is still slow
    t.clear -= dt;
    // Fired by hand it makes for the point under the cursor, up or down, and carries on along the same line
    if (t.to) {
      const d = Math.hypot(t.to.x - t.x, t.to.z - t.z), b = bearingTo(t.x, t.z, t.to.x, t.to.z);
      wantHdg = t.cmd = b; wantPitch = clamp(Math.atan2(t.to.y - t.y, d), -1, 1);
      if (d < 12 || (d < 250 && t.run > 60 && Math.abs(wrapAngle(b - t.hdg)) > 1.4)) { t.slope = t.pitch; t.cmd = t.hdg; t.to = null; }
    } else if (t.slope !== null) wantPitch = t.slope > 0 ? Math.min(t.slope, (-5 - t.y) * 0.03) : t.slope;
    if (t.search && !t.target && !t.decoy && !t.rest) { // back to where it lost its target, then round in circles
      if (Math.hypot(t.search.x - t.x, t.search.z - t.z) < 90) t.search.there = true;
      wantHdg = t.cmd = t.search.there ? t.hdg + 1 : bearingTo(t.x, t.z, t.search.x, t.search.z); t.depthY = t.search.y;
    }
    const owner = t.wire && this.subs.get(t.owner), steer = owner?.steer?.i === t.id && (owner.steer.rud || owner.steer.dive) ? owner.steer : null;
    t.held = Math.max(0, t.held - dt);
    if (steer) { this.takeOver(t); wantHdg = t.hdg + steer.rud; wantPitch = steer.dive ? steer.dive * WIRE.pitch : 0; }
    else if (owner && t.lock && !t.held && !t.target && !t.decoy && !t.to && !t.search && this.contact(owner.id, t.lock).level === 2 && !sheltered(this, this.subs.get(t.lock) ?? {})) { // the shooter has a fix on the target, and passes it on
      const q = this.subs.get(t.lock), lead = Math.min(20, Math.hypot(q.x - t.x, q.z - t.z) / t.v);
      wantHdg = t.cmd = bearingTo(t.x, t.z, q.x + Math.sin(q.hdg) * q.v * lead, q.z - Math.cos(q.hdg) * q.v * lead); t.depthY = q.y;
    }
    if (t.fast) { if (t.lit) this.lookAhead(t); } else if (t.run > N.enableRun && !t.mine && !t.ship && !t.bait && !t.held) {
      this.seek(t, dt);
      const target = t.decoy ? podAt(t.decoy, t.pod, t.decoy.age, this.terrain) : (t.target && this.subs.get(t.target));
      if (target) {
        const d = Math.hypot(target.x - t.x, target.y - t.y, target.z - t.z);
        if (t.decoy) { wantHdg = bearingTo(t.x, t.z, target.x, target.z); wantPitch = Math.atan2(target.y - t.y, Math.hypot(target.x - t.x, target.z - t.z)); }
        else {
          const now = [Math.sin(target.hdg) * target.v, target.vy, -Math.cos(target.hdg) * target.v], k = 1 - Math.exp(-dt / (N.lag * (1 + N.knuckle * Math.abs(target.rud) * clamp(target.v / (SUB.vmax * 0.6), 0, 1))));
          t.course = t.course?.id === t.target ? t.course : { id: t.target, v: now };
          t.course.v = t.course.v.map((q, i) => q + (now[i] - q) * k);
          if (this.hullPoint(target, t.x, t.y, t.z).d < N.blind) { wantHdg = t.hdg; wantPitch = t.pitch; } else {
            const [vx, vy, vz] = t.course.v, dx = target.x - t.x, dy = target.y - t.y, dz = target.z - t.z;
            const c = vx * vx + vy * vy + vz * vz - t.v * t.v, b = dx * vx + dy * vy + dz * vz, lead = c < -1 ? Math.min(9, (-b - Math.sqrt(Math.max(0, b * b - c * d * d))) / c) : b < 0 ? Math.min(9, (d * d) / (-b + Math.sqrt(Math.max(0, b * b - c * d * d)))) : 9; // when the two will meet. One that is faster only does so if it comes nearer
            wantHdg = bearingTo(t.x, t.z, target.x + vx * lead, target.z + vz * lead);
            wantPitch = Math.atan2(dy + vy * lead, Math.hypot(dx + vx * lead, dz + vz * lead));
          }
          // Past it: it has missed, and has to come round again
          if (d < 150 && Math.sin(t.hdg) * (target.x - t.x) - Math.cos(t.hdg) * (target.z - t.z) < 0) { this.shake(t); wantHdg = t.hdg; wantPitch = t.pitch; }
        }
        turn = t.clear > 0 ? 0 : N.homingTurnRate;
        t.cmd = t.hdg; t.depthY = target.y; t.to = t.slope = null; // keep going this way if the lock breaks
      }
    }
    const at = t.bait ? toBait(this, t) : t.ship && toShip(t); if (t.dead) return; if (at) { wantHdg = t.cmd = at.hdg; wantPitch = at.pitch; }
    if (t.mine?.dead) t.mine = null;
    if (t.mine) { // sent to clear a mine: run straight at it
      const m = t.mine, d = Math.hypot(m.x - t.x, m.z - t.z);
      if (d > 30 && Math.abs(wrapAngle(bearingTo(t.x, t.z, m.x, m.z) - t.hdg)) > 1.5) t.mine = null; // gone past
      else { wantHdg = t.cmd = bearingTo(t.x, t.z, m.x, m.z); wantPitch = Math.atan2(m.y - t.y, d); }
    }
    t.hdg = wrapAngle(t.hdg + clamp(wrapAngle(wantHdg - t.hdg), -turn * dt, turn * dt));
    t.pitch = clamp(t.pitch + clamp(wantPitch - t.pitch, -turn * dt, turn * dt), -1, 1);
    if (dark && ((t.age > 1.1 && Math.abs(wrapAngle(wantHdg - t.hdg)) < 0.03) || t.age > N.coast)) { // from here on it holds this line
      t.lit = true; t.cmd = wantHdg; t.slope = t.to ? wantPitch : 0; t.to = null; this.emit({ e: 'lit', i: t.id, x: r1(t.x), y: r1(t.y), z: r1(t.z), own: t.owner }, this.hearing(this.subs.get(t.owner) ?? t, N.heard, true)); }
    const cp = Math.cos(t.pitch), step = t.v * dt;
    t.x += Math.sin(t.hdg) * cp * step;
    t.y = Math.min(-2, t.y + Math.sin(t.pitch) * step);
    t.z -= Math.cos(t.hdg) * cp * step;
    t.run += step;

    for (const s of this.subs.values()) {
      if (!s.alive || this.sameSide(s.id, t.owner)) continue;
      if (this.hullPoint(s, t.x, t.y, t.z).d < boatOf(s).hull.radius + 3) {
        this.burst(t, s); if (t.nuke && t.run > N.enableRun) return;
        this.strike(s, (t.harm ?? (t.nuke ? N.dud : N.damage)) + (this.random() * 2 - 1) * KILL_CAM.spread, t.owner, 'torpedo', 1, t);
        return;
      }
    }
    if (t.nuke && t.run > N.enableRun && this.passing(t)) { this.burst(t); return; }
    const struck = this.traffic.length && shipAt(this, t); if (struck && struck.cid !== t.owner) { this.burst(t); if (!t.nuke) hitShip(this, struck, t, 'torpedo', t.owner); return; }
    for (const d of this.drones) if (d.owner !== t.owner && Math.hypot(d.x - t.x, d.y - t.y, d.z - t.z) < 9) { this.burst(t); return; }
    for (const m of this.buoys) if (!m.dead && m.owner !== t.owner && Math.hypot(m.x - t.x, m.y - t.y, m.z - t.z) < 9) { this.burst(t); return; }
    for (const m of this.mines) if (!m.dead && m.age > 1 && m.owner !== t.owner && Math.hypot(m.x - t.x, m.y - t.y, m.z - t.z) < 9) { this.burst(t); return; }
    if (t.decoy) {
      const p = podAt(t.decoy, t.pod, t.decoy.age, this.terrain);
      if (Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z) < 12) {
        // The blast puts out the whole cluster, so one decoy stops one torpedo
        t.dead = true; t.decoy.spent = true; t.decoy.life = Math.min(t.decoy.life, DECOY.fade);
        this.burst(t); return;
      }
    }
    if (this.terrain.heightAt(t.x, t.z) > t.y - 1 || (this.port && portOf(this).wall(this, t.x, t.y, t.z))) { this.burst(t); return; }
    if (t.nuke && t.age > Math.min(N.life, t.until ?? N.life)) { this.burst(t); return; } // the end of its run
    if (t.age > Math.min(N.life, t.until ?? N.life) || Math.hypot(t.x, t.z) > WORLD.half - 50) t.dead = true;
  }

  // A nuclear one goes off where it is nearest to a boat, or to a decoy that has fooled it, if that is near enough
  passing(t) {
    let near = NUKETORP.fuse, who = null;
    for (const s of this.subs.values()) if (s.alive && !this.sameSide(s.id, t.owner)) { const d = this.hullPoint(s, t.x, t.y, t.z).d; if (d < near) { near = d; who = s.id; } }
    if (t.decoy) { const p = podAt(t.decoy, t.pod, t.decoy.age, this.terrain), d = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z); if (d < near) { near = d; who = `d${t.decoy.id}`; } }
    const past = who !== null && t.close?.who === who && near > t.close.d; t.close = who === null ? null : { who, d: near }; return past;
  }

  // A Needle steers by nothing, but whoever it will hit, or only just miss, hears it coming. `kill` asks for a sure hit
  lookAhead(t, kill) {
    const cp = Math.cos(t.pitch), v = [Math.sin(t.hdg) * cp * t.v, Math.sin(t.pitch) * t.v, -Math.cos(t.hdg) * cp * t.v]; let best = null, soon = 9;
    for (const s of this.subs.values()) {
      if (!s.alive || this.sameSide(s.id, t.owner)) continue;
      const u = [v[0] - Math.sin(s.hdg) * s.v, v[1] - s.vy, v[2] + Math.cos(s.hdg) * s.v], d = [s.x - t.x, s.y - t.y, s.z - t.z], when = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / Math.max(1, u[0] ** 2 + u[1] ** 2 + u[2] ** 2);
      if (when > 0 && when < soon && this.hullPoint(s, t.x + u[0] * when, t.y + u[1] * when, t.z + u[2] * when).d < (kill ? boatOf(s).hull.radius : NEEDLE.warn)) { best = s.id; soon = when; }
    }
    if (kill) return best;
    if (best && best !== t.target) this.emit({ e: 'homing' }, [best]);
    t.target = best;
  }

  // True while a torpedo is close to a sub that even its weakest hit would sink
  killShot(t) {
    const N = kindOf(t); if (t.nuke) return false; // nobody wants to ride along with that one so close
    const s = !t.decoy && t.target && this.subs.get(t.target);
    return !!s && s.alive && (!t.fast || this.lookAhead(t, true) === s.id) && s.hull <= N.damage - KILL_CAM.spread && Math.hypot(s.x - t.x, s.y - t.y, s.z - t.z) < KILL_CAM.range;
  }

  // The sub that a missile in its final dive is about to sink, if the weakest hit it can expect is enough
  missileKill(m) {
    const left = m.phase === 1 ? m.flight.T - m.t : 0;
    if (m.big || !m.phase || left > KILL_CAM.dive) return null;
    for (const s of this.subs.values()) {
      if (!s.alive || s.id === m.owner) continue;
      let sink = m.phase === 1 ? 0 : m.t; // when it will have sunk to this sub's depth, or to its own set depth
      while (sink < m.flight.sinkTime && underAt(m, sink).y > s.y) sink += 0.05;
      const { x, y, z } = underAt(m, sink), t = left + sink - (m.phase === 1 ? 0 : m.t), ahead = s.v * t; // where it will be when the warhead goes off
      const d = Math.max(16, this.hullPoint(s, x - Math.sin(s.hdg) * ahead, y, z + Math.cos(s.hdg) * ahead).d);
      const k = harm(m, d, -s.y); if (k > 0 && s.hull <= k - KILL_CAM.spread) return s.id;
    }
    return null;
  }

  // The torpedo no longer knows where its target is. It runs on, then turns back towards where that was and searches.
  shake(t) {
    const N = kindOf(t);
    if (!t.target) return;
    const s = this.subs.get(t.target);
    if (s?.alive) this.emit({ e: 'shook' }, [t.target]);
    t.target = null; t.course = null; t.rest = N.recover; t.until ??= t.age + N.again;
    t.search = s ? { x: s.x, y: s.y, z: s.z } : null;
  }

  seek(t, dt) {
    const N = kindOf(t);
    if ((t.rest = Math.max(0, (t.rest ?? 0) - dt)) > 0) return;
    const sees = (o, range, cone) => {
      const d = Math.hypot(o.x - t.x, o.y - t.y, o.z - t.z);
      if (d > range) return Infinity;
      if (d > 30 && Math.abs(wrapAngle(bearingTo(t.x, t.z, o.x, o.z) - t.hdg)) > cone) return Infinity;
      return this.terrain.lineBlocked(t.x, t.y, t.z, o.x, o.y, o.z) ? Infinity : d;
    };
    if (t.decoy && (t.decoy.spent || t.decoy.life <= 0)) t.decoy = null;
    if (t.decoy) return;
    for (const d of this.decoys) {
      if (d.spent || d.owner === t.owner || t.fooledBy.has(d.id)) continue;
      const chased = t.target === d.owner, far = Math.hypot(d.x - t.x, d.y - t.y, d.z - t.z);
      if (sees(d, DECOY.range, 1.2) === Infinity) { // tell its owner once why it is no use
        if (chased && d.age > 1 && far < DECOY.range) { t.fooledBy.add(d.id); this.emit({ e: 'ignored', why: sees(d, DECOY.range, 4) === Infinity ? 'rock' : 'view' }, [d.owner]); }
        continue;
      }
      if (d.age < 1 && far > 80) continue; // the pods need a moment to spread
      t.fooledBy.add(d.id); // each decoy gets one chance against each torpedo
      const { chance, why } = this.decoyChance(t, d), roll = this.random();
      if (roll < chance) {
        t.decoy = d; t.target = null; t.course = t.search = null; t.pod = this.nearestPod(d, t);
        this.emit({ e: 'fooled' }, [d.owner]);
        return;
      }
      if (chased) this.emit({ e: 'ignored', why: roll >= DECOY.best || !why ? 'luck' : why }, [d.owner]);
    }
    const reach = (s) => N.seekerRange * clamp(0.55 + s.noise * 0.7, 0.5, 1.25) * (1 - (1 - QUIET.seek) * s.quiet);
    const chosen = t.lock && t.target !== t.lock && this.subs.get(t.lock);
    if (chosen?.alive && !this.lyingLow(chosen) && sees(chosen, reach(chosen), N.seekerCone) < Infinity) t.target = null; // drop another sub for the chosen one
    if (t.target) {
      const s = this.subs.get(t.target);
      if (s?.alive && sees(s, reach(s) * 1.25, N.seekerCone * 1.25) < Infinity) { t.lost = 0; return; }
      t.lost += dt;
      if (s?.alive && t.lost < 1) return;
      this.shake(t);
      return;
    }
    let best = Infinity;
    for (const s of this.subs.values()) {
      if (!s.alive || this.sameSide(s.id, t.owner) || sheltered(this, s)) continue;
      let d = sees(s, reach(s), N.seekerCone);
      if (d < Infinity && this.lyingLow(s)) { // one that is already homing keeps its lock, but a new one can't get it
        if (s.id === t.lock && !t.blind) { t.blind = true; this.emit({ e: 'blind' }, [t.owner]); }
        continue;
      }
      if (s.id === t.lock && d < Infinity) d = 0; // the shooter's chosen target comes first
      if (d < best) { best = d; t.target = s.id; t.lost = 0; }
    }
    if (t.target) this.emit({ e: 'homing' }, [t.target]);
  }

  // What the owner of a decoy did that makes it work less well: too much noise, or going straight on
  decoyFaults(d) {
    const s = this.subs.get(d.owner), D = DECOY;
    if (!s?.alive) return { loud: 0, straight: 0, cost: 0, why: null };
    const loud = clamp((s.noise - D.loud.from) / (D.loud.to - D.loud.from), 0, 1) * D.loud.cost;
    const straight = (1 - clamp(Math.max(Math.abs(s.rud), Math.abs(wrapAngle(s.hdg - d.h)) / D.straight.turn), 0, 1)) * D.straight.cost;
    return { loud, straight, cost: loud + straight, why: Math.max(loud, straight) > 0.04 ? (loud >= straight ? 'loud' : 'straight') : null };
  }

  // How likely a torpedo is to fall for a decoy, and what its owner did that counted most against it
  decoyChance(t, d) {
    const s = this.subs.get(d.owner), D = DECOY;
    if (!s?.alive) return { chance: D.best };
    const { loud, straight } = this.decoyFaults(d), away = Math.hypot(s.x - t.x, s.y - t.y, s.z - t.z);
    const costs = { late: clamp((away - D.late.from) / (D.late.to - D.late.from), 0, 1) * D.late.cost, loud, straight };
    const why = Object.keys(costs).reduce((a, b) => (costs[b] > costs[a] ? b : a));
    return { chance: Math.max(D.worst, D.best - costs.late - costs.loud - costs.straight), why: costs[why] > 0.04 ? why : null };
  }

  nearestPod(d, t) {
    let best = 0, near = Infinity;
    for (let k = 0; k < PODS; k++) if (!d.shut?.includes(k % DECOYS.length)) {
      const p = podAt(d, k, d.age, this.terrain), q = Math.hypot(p.x - t.x, p.y - t.y, p.z - t.z);
      if (q < near) { near = q; best = k; }
    }
    return best;
  }

  // A Tomahawk's own seeker finds boats on the surface, and close by those at periscope depth. Fired at a target,
  // it looks only for that one, down to the depth it can reach. Fired without, it takes the nearest.
  tomahawkSeeks(m) {
    const K = TOMAHAWK;
    if (m.y < 15 || (m.looked !== undefined && m.t - m.looked < 0.4)) return;
    if (this.antis.some((a) => a.target === m && a.hit && !a.dead)) return; // about to be shot down
    m.looked = m.t;
    if (m.ship) { // sent at a ship: it makes sure of that one
      const q = m.ship; if (!afloat(q) || Math.hypot(q.x - m.x, q.z - m.z) > K.seeSurfaced) return;
      m.flight = planHoming(m, { x: q.x, y: -4, z: q.z, vx: Math.sin(q.hdg) * q.v, vz: -Math.cos(q.hdg) * q.v }, this.terrain); m.tx = m.flight.end.x; m.tz = m.flight.end.z;
      if (!m.homing) { m.homing = true; this.emit({ e: 'seekerLock' }, [m.owner]); }
      return;
    }
    let best = null, range = Infinity;
    for (const s of this.subs.values()) {
      if (!s.alive || this.sameSide(s.id, m.owner) || (m.lock && m.lock !== s.id) || -s.y > K.dives + 3 || sheltered(this, s)) continue;
      const d = Math.hypot(s.x - m.x, s.z - m.z), see = m.lock || -s.y <= K.awash ? K.seeSurfaced : this.mastUp(s) ? K.seeMast : 0;
      if (d < see && d < range && !this.terrain.lineBlocked(m.x, m.y, m.z, s.x, 6, s.z)) { best = s; range = d; }
    }
    if (!best) return;
    m.flight = planHoming(m, { x: best.x, y: Math.max(best.y, -K.dives), z: best.z, vx: Math.sin(best.hdg) * best.v, vz: -Math.cos(best.hdg) * best.v }, this.terrain);
    m.tx = m.flight.end.x; m.tz = m.flight.end.z;
    if (!m.homing) { m.homing = true; m.lock = best.id; this.emit({ e: 'seekerLock' }, [m.owner]); }
  }

  // A cruise missile fired at a spot takes the nearest boat it sees around there on its way in, by the same rules as a Tomahawk fired without a target
  cruiseSeeks(m) {
    const K = TOMAHAWK, left = (m.flight.T - m.t) * m.flight.speed; if (left > MISSILE.seek || m.y < 12 || m.pitch > 0 || (m.looked !== undefined && m.t - m.looked < 0.3)) return;
    if (this.antis.some((a) => a.target === m && a.hit && !a.dead)) return; // about to be shot down
    m.looked = m.t; let best = null, range = Infinity;
    for (const s of this.subs.values()) {
      if (!s.alive || this.sameSide(s.id, m.owner) || (m.homing && m.lock !== s.id) || sheltered(this, s)) continue;
      const d = Math.hypot(s.x - m.x, s.z - m.z), see = -s.y <= K.awash ? K.seeSurfaced : this.mastUp(s) ? K.seeMast : 0;
      if (d < see && d < range && Math.abs(wrapAngle(bearingTo(m.x, m.z, s.x, s.z) - m.hdg)) < 1.2 && !this.terrain.lineBlocked(m.x, m.y, m.z, s.x, 6, s.z)) { best = s; range = d; }
    }
    if (!best) return;
    m.flight = planTurn(m, { x: best.x, y: best.y, z: best.z, vx: Math.sin(best.hdg) * best.v, vz: -Math.cos(best.hdg) * best.v }); m.tx = m.flight.end.x; m.tz = m.flight.end.z;
    if (!m.homing) { m.homing = true; m.lock = best.id; this.emit({ e: 'seekerLock', k: 'm' }, [m.owner]); }
  }

  // Once in the sea it goes for the boat it was after, or for any that is close by, as deep as it can go. Hugging the sea floor hides you, silent running helps
  tomahawkSwims(m) {
    const K = TOMAHAWK; if (m.ship || m.decoy || this.tomahawkFooled(m) || (m.looked !== undefined && m.flight.under && m.t - m.flight.under.t0 < 0.2)) return;
    let best = null, range = Infinity;
    for (const s of this.subs.values()) {
      if (!s.alive || this.sameSide(s.id, m.owner) || -s.y > K.dives + 3 || (m.homing && m.lock !== s.id) || this.lyingLow(s) || sheltered(this, s)) continue;
      const d = this.hullPoint(s, m.x, m.y, m.z).d; if (d < K.near * (m.homing ? 2 : 1 - 0.5 * s.quiet) && d < range && !this.terrain.lineBlocked(m.x, m.y, m.z, s.x, s.y, s.z)) { best = s; range = d; }
    }
    if (!best) return;
    const under = planSwim(m, { x: best.x, y: best.y, z: best.z, vx: Math.sin(best.hdg) * best.v, vy: best.vy, vz: -Math.cos(best.hdg) * best.v }), end = under.way.at(-1);
    m.looked = m.t; m.flight = { ...m.flight, under, sinkTime: under.t0 + (under.way.length - 1) * under.step }; m.tx = end.x; m.tz = end.z;
    if (!m.homing) { m.homing = true; m.lock = best.id; this.emit({ e: 'seekerLock' }, [m.owner]); }
  }

  // A decoy can draw it off, but only once it is in the sea. Each decoy gets one chance
  tomahawkFooled(m) {
    const K = TOMAHAWK;
    for (const d of this.decoys) {
      if (d.age < 1 || d.spent || this.sameSide(d.owner, m.owner) || m.fooledBy?.has(d.id) || (m.lock && m.lock !== d.owner)) continue;
      if (Math.hypot(d.x - m.x, d.y - m.y, d.z - m.z) > K.near * 2 || this.terrain.lineBlocked(m.x, m.y, m.z, d.x, d.y, d.z)) continue;
      (m.fooledBy ??= new Set()).add(d.id);
      const { cost, why } = this.decoyFaults(d);
      if (this.random() >= K.decoy - cost) { if (m.lock === d.owner) this.emit({ e: 'ignored', why: why ?? 'luck' }, [d.owner]); continue; }
      const under = planSwim(m, { x: d.x, y: d.y, z: d.z, vx: 0, vy: 0, vz: 0 }), end = under.way.at(-1);
      m.decoy = d.id; m.flight = { ...m.flight, under, sinkTime: under.t0 + (under.way.length - 1) * under.step }; m.tx = end.x; m.tz = end.z;
      this.emit({ e: 'fooled' }, [d.owner]);
      return true;
    }
    return false;
  }

  moveMissile(m, dt) {
    if (m.hold > 0) {
      if (waits(m, this.subs.get(m.owner), dt) || m.capsule) return;
    }
    m.t += dt;
    if (m.capsule && m.phase === 0) { this.liftCapsule(m, dt); return; }
    if (m.phase === 0) { // rising out of the tube in a gas bubble
      const s = this.subs.get(m.owner), way = bearingTo(m.x, m.z, m.tx, m.tz);
      if (rises(m, s, dt, 24, m.big ? 9.5 : 7)) { m.hdg = s.hdg; m.pitch = Math.PI / 2 + s.pitch; return; } // in line with its tube until it is clear of it
      const ease = Math.min(1, dt * 4); m.hdg = wrapAngle(m.hdg + wrapAngle(way - m.hdg) * ease); m.pitch += (Math.PI / 2 - m.pitch) * ease;
      if (m.y >= 1) { // its flight is worked out from wherever the boat has got to
        Object.assign(m, { sx: m.x, sz: m.z, hdg: way, pitch: Math.PI / 2, ...(m.sky ? m.hyper && { flight: aimUp(this, m) } : { flight: m.hyper ? planHyper(Math.hypot(m.tx - m.x, m.tz - m.z), -m.ty) : planFlight(m.x, m.z, m.tx, m.tz, m.big ? 0 : -m.ty, !!m.big) }) });
        m.phase = 1; m.stage = 1; m.t = 0; while (m.t < 0.9 && placeAt(m, m.t).y < m.y) m.t += 0.02; // fired on the surface, it is already in the air
        this.emit({ e: 'breach', x: r1(m.x), z: r1(m.z), ...(m.big ? { b: 1 } : {}) }); }
      return;
    }
    if (m.phase === 1) {
      if (m.sky) { if (m.hyper) dash(this, m, dt); else climb(this, m); return; }
      if (m.capsule && m.stage === 3) this.tomahawkSeeks(m); else if (m.seek && !m.big && !m.capsule && m.stage === 3) this.cruiseSeeks(m);
      const f = placeAt(m, m.t);
      const px = m.x, py = m.y, pz = m.z, land = m.flight.way ? this.terrain.heightAt(f.x, f.z) > Math.max(0, f.y) && { x: f.x, y: this.terrain.heightAt(f.x, f.z), z: f.z } : hitsLand(this.terrain, m.flight, m.sx, m.sz, m.tx, m.tz, Math.max(0, m.t - dt), m.t);
      if (land && m.big) { m.x = land.x; m.z = land.z; this.nuclear(m, land.y); return; }
      if (land) { Object.assign(m, land, { dead: true }); this.boom(m, 'land'); return; }
      let hit = f, ship = !m.big && this.traffic.length && (!m.capsule || m.stage === 3) && shipAt(this, f);
      if (m.hyper && this.traffic.length && Math.min(m.y, f.y) < 40) for (let i = 1, n = Math.ceil((m.flight.speed * dt) / 5), found = null; i <= n && !found; i++) { const p = placeAt(m, Math.min(m.flight.T, m.t - dt + (dt * i) / n)); found = shipAt(this, p); if (found) { hit = p; ship = found; } } // it would be through a ship from one step to the next
      if (ship) { Object.assign(m, hit, { dead: true }); this.boom(m, 'deck'); hitShip(this, ship, m, 'missile', m.owner); return; }
      Object.assign(m, f);
      m.pitch = Math.atan2(m.y - py, Math.hypot(m.x - px, m.z - pz) || 0.001);
      if (m.deep && m.t >= m.flight.T) { // into the sea, and straight down
        m.phase = 2; m.stage = 4; m.t = 0; m.y = 0; m.pitch = -Math.PI / 2; m.to = -this.burstDepth(m.x, m.z, m.burst); this.emit({ e: 'splash', x: r1(m.x), z: r1(m.z) }); return;
      }
      if (m.big && m.t >= m.flight.T) { this.nuclear(m, this.terrain.heightAt(m.x, m.z)); return; }
      if (m.t >= m.flight.T) { m.phase = 2; m.stage = 4; m.t = 0; m.y = 0; m.pitch = -Math.atan(m.flight.slope); this.emit({ e: 'splash', x: r1(m.x), z: r1(m.z), ...(m.hyper && { hy: 1 }) }); }
      return;
    }
    if (m.deep) { m.y -= DEEPNUKE.sink * dt; if (m.y <= m.to) this.deepBlast(m); return; }
    if (m.capsule) this.tomahawkSwims(m);
    Object.assign(m, underAt(m, m.t)); // it runs on down to its set depth, then goes off
    let near = Infinity;
    const friend = (s) => s.id !== m.owner && this.sameSide(s.id, m.owner); // practice enemies do not hurt each other
    for (const s of this.subs.values()) if (s.alive && !this.sameSide(s.id, m.owner)) near = Math.min(near, this.hullPoint(s, m.x, m.y, m.z).d);
    if (m.t < m.flight.sinkTime && near > 16 && this.terrain.heightAt(m.x, m.z) < m.y) return;
    m.dead = true;
    this.boom(m, 'missile'); const ship = this.traffic.length && shipAt(this, m); if (ship) hitShip(this, ship, m, 'missile', m.owner);
    for (const s of this.subs.values()) {
      if (!s.alive || friend(s)) continue;
      const d = this.hullPoint(s, m.x, m.y, m.z).d;
      const k = harm(m, d, -s.y); if (k > 0) this.strike(s, k, m.owner, 'missile', d < 40 ? 1 : 0, m);
    }
  }

  boom(p, kind, but) { // `but`: a torpedo it was meant for, which has its own chance
    for (const t of this.torpedoes) if (t.nuke && t !== p && t !== but && !t.dead && !(t.hold > 0) && Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) < NUKETORP.frail) { t.dead = true; this.emit({ e: 'guarded', k: 'nuketorp', how: 'blast' }, [t.owner]); }
    this.emit({ e: 'boom', k: kind, x: r1(p.x), y: r1(p.y), z: r1(p.z), ...(p.hyper && { hy: 1 }) });
    if (kind !== 'deck' && kind !== 'pop') blastAir(this, p, MINE.blast);
    for (const d of this.drones) if (Math.hypot(d.x - p.x, d.y - p.y, d.z - p.z) < SCAN.blast) this.endDrone(d, 'wrecked');
    for (const m of this.mines) {
      if (m.dead || Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z) > MINE.blast) continue;
      this.endMine(m);
      this.emit({ e: 'mineEnd', own: m.owner, x: r1(m.x), y: r1(m.y), z: r1(m.z) }, [m.owner, ...m.known.keys()]);
    }
  }

  // A weapon hit: hull damage, flooding and one or two broken systems
  strike(s, damage, by, cause, flood, at) {
    if (sheltered(this, s)) return;
    const broken = [];
    const z = !at ? null : flood && damage >= DENT.hole ? hole(this, s, at, cause) : dentOf(this, s, at, damage, cause); // flooding without a hole comes in through seams that have opened
    if (s.dmg) harmOf(s).struck(this, s, { damage, cause, flood, at, mark: at && flood && damage >= DENT.hole ? s.scars.at(-1) : null, fast: !!at?.fast, light: !!at?.harm });
    else if (flood) {
      s.flood = Math.min(3, s.flood + flood);
      const here = at ? systemsAt(z, boatOf(s).systems) : SYSTEMS, sound = here.filter((k) => s.sys[k] <= 0);
      const working = sound.length ? sound : [...here]; // hit there again, and the repairs start over
      const n = this.random() < 0.45 ? 2 : 1;
      for (let i = 0; i < n && working.length; i++) {
        const k = working.splice(Math.floor(this.random() * working.length), 1)[0];
        s.sys[k] = SYSTEM_REPAIR;
        broken.push(k);
      }
      if (s.dcT > 0) s.dcT = DAMAGE_CONTROL.duration; // repairs under way start over
    }
    if (by && by !== s.id) s.lastHitBy = by;
    this.emit({ e: 'hit', to: s.id, by, k: cause, d: Math.round(damage), broken, flood: !!flood }, by ? [s.id, by] : [s.id]);
    this.hurt(s, damage, by, cause);
  }

  hurt(s, damage, by, cause, lost = false) { // lost: the boat is over although its hull still holds
    if (!lost && sheltered(this, s)) return;
    if (!s.alive || this.over) return;
    s.hull -= damage;
    if (s.hull <= 0 || lost) {
      s.hull = Math.max(0, s.hull); s.alive = false; s.flood = 0;
      const killer = by && by !== s.id ? by : s.lastHitBy; // flooding counts for whoever caused it
      this.emit({ e: 'sunk', id: s.id, by: killer, k: cause, h: r3(s.hdg), p: r3(s.pitch), r: r3(s.roll), v: r1(s.v), sc: s.scars, ...dentsOf(s), ...lostOf(s), ...harmOf(s)?.lost(this, s, cause), crushed: cause === 'crush depth' || -s.y > s.limit ? 1 : 0, x: r1(s.x), y: r1(s.y), z: r1(s.z) });
    }
  }

  scuttle(id) {
    const s = this.subs.get(id);
    if (s?.alive) this.hurt(s, 1e3, null, 'abandoned');
  }

  // ---- sonar -------------------------------------------------------------
  acrossLayer(a, b) { return (-a.y < WORLD.layerDepth) !== (-b.y < WORLD.layerDepth); }

  hearing(s, range, self) {
    const ids = [];
    for (const o of this.subs.values()) {
      if (o === s ? self : !o.alive || Math.hypot(o.x - s.x, o.z - s.z) < range) ids.push(o.id);
    }
    return ids;
  }

  // How well a boat is hidden by the sea floor it creeps along: 0 not at all, 1 fully
  floorCover(s) {
    if (Math.abs(s.v) > SUB.vmax * COVER.speed || -s.y < SUB.periscopeDepth) return 0;
    let floor = -1e9;
    for (const f of boatOf(s).probes.floor) floor = Math.max(floor, this.terrain.heightAt(s.x + Math.sin(s.hdg) * f, s.z - Math.cos(s.hdg) * f) - Math.sin(s.pitch) * f);
    return clamp((COVER.floor + COVER.fade - (s.y - floor)) / COVER.fade, 0, 1);
  }

  // Lying against the sea floor with the engine stopped, a boat is one more rock to a torpedo's seeker
  lyingLow(s) { return s.alive && THROTTLES[s.thr].f === 0 && this.floorCover(s) >= 0.5; }

  // The kinds of cover a captain is told about: 1 rock between them and every enemy they know of, 2 the sea floor,
  // 4 lying low there, so that torpedoes pass by.
  // It goes only by where they themselves last heard those enemies, so it gives away nothing about the others.
  cover(s) {
    if (!s.alive || s.exposed > 0 || s.sky > 0 || -s.y < SUB.periscopeDepth) return 0;
    const known = [...this.contacts.get(s.id)].filter(([id, c]) => c.heard && this.time - c.heard.at < COVER.remember && this.subs.get(id)?.alive).map(([, c]) => c.heard);
    const rock = known.length && known.every((q) => Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) > COVER.close && this.terrain.lineBlocked(s.x, s.y, s.z, q.x, q.y, q.z));
    return (rock ? 1 : 0) + (this.floorCover(s) >= 0.5 ? 2 : 0) + (this.lyingLow(s) ? 4 : 0);
  }

  // How far a silent boat has come to rest, from 0 to 1
  atRest(s) { return s.quiet * (1 - Math.min(1, Math.abs(s.v) / (THROTTLES[QUIET.throttle].f * SUB.vmax))); }
  // How near a boat has to be before anyone is sure of it
  sureOf(s) { return COVER.near + (QUIET.near - COVER.near) * s.quiet + (QUIET.still - QUIET.near) * this.atRest(s); }

  // How far away `viewer` can hear `target` on passive sonar
  passiveRange(viewer, target) {
    let r = heardFrom(target.noise);
    const towed = viewer.array > 0.9;
    r *= hearingOf(viewer.v, viewer.quiet, viewer.array);
    if (viewer.sys.sonar > 0 && !towed) r *= 0.45;
    if (this.acrossLayer(viewer, target)) r *= 0.6;
    const behind = Math.abs(wrapAngle(bearingTo(viewer.x, viewer.z, target.x, target.z) - viewer.hdg));
    if (behind > 2.6 && !towed) r *= 0.45; // the baffles: deaf straight astern, unless the array hangs out there
    if (this.terrain.lineBlocked(viewer.x, viewer.y, viewer.z, target.x, target.y, target.z)) r *= 0.35;
    if (target.hull) r *= 1 - (1 - COVER.hear) * this.floorCover(target);
    if (target.quiet) r += (Math.min(r, QUIET.still) - r) * this.atRest(target);
    return r;
  }

  reveal(viewerId, targetId, seconds) {
    const c = this.contact(viewerId, targetId);
    c.until = Math.max(c.until, this.time + seconds);
    c.level = 2;
  }

  contact(viewerId, targetId) {
    const m = this.contacts.get(viewerId);
    // The key is random so an unidentified contact never gives away who it is
    if (!m.has(targetId)) m.set(targetId, { key: Math.floor(this.random() * 1e9).toString(36), level: 0, until: -1e9, next: -1e9, solved: 0 });
    return m.get(targetId);
  }

  // Take a bearing on a sound: `c` gets the direction, how far that may be out, how strong it is and where it was heard from
  listen(v, c, q, d, r) {
    if (c.level === 1 && this.time < c.next) return;
    c.loud = clamp(1 - d / r, 0, 1); c.wide = LISTEN.rough + (LISTEN.fine - LISTEN.rough) * Math.min(1, c.loud * 1.4);
    c.way = wrapAngle(bearingTo(v.x, v.z, q.x, q.z) + (this.random() - this.random()) * c.wide);
    Object.assign(c, { fromX: v.x, fromY: v.y, fromZ: v.z, next: this.time + LISTEN.every });
  }
  // The same for every sound, so that nothing in it tells a drone from a submarine. The point is always as far out.
  heardAs(c) {
    return { k: c.key, l: 1, x: r1(c.fromX + Math.sin(c.way) * LISTEN.reach), y: r1(c.fromY), z: r1(c.fromZ - Math.cos(c.way) * LISTEN.reach), b: r3(c.way), w: r3(c.wide), n: r1(c.loud), ox: r1(c.fromX), oz: r1(c.fromZ) };
  }

  updateContacts(dt = 0) {
    for (const v of this.subs.values()) {
      for (const s of this.subs.values()) {
        if (s === v) continue;
        const c = this.contact(v.id, s.id);
        if (s.alive && !v.target && !s.target && this.sameSide(v.id, s.id)) c.until = Math.max(c.until, this.time + 2.5); // players on one side tell each other where they are
        if (!s.alive) { c.level = c.solved = 0; continue; }
        if (v.target && sheltered(this, s)) { c.level = c.solved = 0; c.until = -1e9; c.heard = c.sat = null; continue; } // the computer's captains let it be. A player still sees it lie there, but can't aim at it
        const d = Math.hypot(s.x - v.x, s.y - v.y, s.z - v.z);
        const r = this.passiveRange(v, s);
        const sight = -s.y < SIGHT.awash ? sightOf(SIGHT.hull) : this.mastUp(s) ? sightOf(SIGHT.mast) : 0;
        const seenOnSurface = d < sight && !this.terrain.lineBlocked(v.x, 12, v.z, s.x, 12, s.z);
        const near = this.sureOf(s), always = d < Math.min(near, COVER.close) || (d < near && !this.terrain.lineBlocked(v.x, v.y, v.z, s.x, s.y, s.z));
        if (spotted(this, v, s)) c.until = Math.max(c.until, this.time + 2.5);
        if (always || s.exposed > 0 || (s.sky > 0 && this.mastUp(v)) || (s.flare > 0 && d < ANTI.heard) || seenOnSurface) c.until = Math.max(c.until, this.time + 2.5);
        if (c.until > this.time) { c.level = 2; c.solved = 1; c.heard = { x: s.x, y: s.y, z: s.z, at: this.time }; } else if (d < r) {
          this.workOut(v, c, s, d, r, dt);
        } else c.level = c.solved = 0;
      }
      this.hearLures(v);
      v.cover = this.cover(v);
    }
  }

  // What a captain run by the computer makes of a sound: a guess at the distance, which bearings from different places put right
  workOut(v, c, s, d, r, dt) {
    this.listen(v, c, s, d, r); c.level = 1;
    if (!c.solved) c.guess = 0.55 + this.random() * 0.9;
    c.solved = Math.min(1, (c.solved || 0.001) + (dt / LISTEN.solve) * Math.min(1, 0.25 + c.loud * 1.5));
    const far = d * ((c.guess ?? 1) + (1 - (c.guess ?? 1)) * c.solved);
    c.heard = { x: c.fromX + Math.sin(c.way) * far, y: v.y, z: c.fromZ - Math.cos(c.way) * far, at: this.time };
  }

  // A drone playing the sound of a submarine passes for an unknown contact, until you see what is making it
  hearLures(v) {
    v.lures ??= new Map();
    for (const id of v.lures.keys()) if (!this.drones.some((d) => d.id === id)) v.lures.delete(id);
    for (const d of this.drones) {
      if (this.sameSide(d.owner, v.id)) continue;
      const c = v.lures.get(d.id) ?? { key: Math.floor(this.random() * 1e9).toString(36), next: -1e9 }, far = Math.hypot(d.x - v.x, d.y - v.y, d.z - v.z);
      const r = this.passiveRange(v, { x: d.x, y: d.y, z: d.z, noise: noiseLevel((d.v / SCAN.lure.speed) * SUB.vmax, -d.y).noise + SCAN.lure.louder });
      c.on = v.alive && d.lure && !this.seesDrone(v, d) && far < r;
      if (c.on) {
        this.listen(v, c, d, far, r); c.level = 1; c.guess ??= 0.7 + this.random() * 0.6;
        const out = far * c.guess; Object.assign(c, { x: c.fromX + Math.sin(c.way) * out, y: v.y, z: c.fromZ - Math.cos(c.way) * out });
      } else c.level = 0;
      v.lures.set(d.id, c);
    }
  }

  // ---- what one player is allowed to know --------------------------------
  // After an error: is what the match goes by still in order? The name of the first thing that isn't, or null
  damaged() {
    const nums = (o, keys) => keys.every((k) => Number.isFinite(o[k])), stock = (n) => typeof n === 'number' && n >= 0; if (!Number.isFinite(this.time)) return 'time';
    for (const s of this.subs.values()) if (!nums(s, ['x', 'y', 'z', 'hdg', 'pitch', 'roll', 'v', 'hull', 'orderY', 'thr', 'rudCmd', 'dive', 'load']) || ![s.missiles, s.hypers, s.icbms, s.deeps, s.antis, s.sams, s.mines, s.decoys, s.salvos, ...s.podLeft, ...(s.racks ?? [])].every(stock) || !s.tubes.every(Number.isFinite)) return `submarine ${s.captain ?? ''}`;
    for (const k of ['torpedoes', 'missiles', 'rockets', 'antis', 'sams', 'mines', 'decoys', 'drones', 'buoys', 'aircraft', 'traffic']) if (this[k].some((o) => !nums(o, ['x', 'y', 'z']))) return k;
    return null;
  }

  snapshotFor(id) {
    const me = this.subs.get(id);
    const all = !me || !me.alive; // sunk players watch the rest of the round, and spectators (id null) all of it. room.js sees to it that nobody who still plays gets that
    const whose = (q) => ({ o: q.owner === id ? 1 : 0, ...(all && q.owner && { ow: q.owner }) }); // whose it is, only for those who see everything anyway
    const contacts = [];
    for (const s of this.subs.values()) {
      if (s.id === id) continue;
      const c = me && this.contacts.get(id).get(s.id);
      if (all || c?.level === 2) {
        contacts.push({
          k: s.id, l: 2, x: r2(s.x), y: r2(s.y), z: r2(s.z), h: r3(s.hdg), p: r3(s.pitch), r: r3(s.roll), ...(sheltered(this, s) && { sl: 1 }),
          v: r2(s.v), vy: r2(s.vy), ...leapOf(s), hull: Math.ceil(s.hull), alive: s.alive, ...(me && s.id !== id && this.sameSide(id, s.id) ? { fr: 1 } : {}), cav: s.cav, ...(s.array > 0 ? { ar: r2(s.array) } : {}), fl: s.flood > 0, ...harmOf(s)?.shown(s), sc: [...s.scars], ...dentsOf(s), ...lostOf(s), ...bayOf(s), ...podOf(s), ...portsOf(s), ...(c && this.time - c.drone < 1 ? { dr: 1 } : {}),
        });
      } else if (c?.level === 1 && !(c.sat?.radar && c.sat.until > this.time)) { // a radar fix says more than a bearing
        contacts.push(this.heardAs(c));
      } else if (s.alive && c?.sat?.until > this.time) {
        contacts.push({ k: c.key, l: 1, sat: 1, x: r1(c.sat.x), y: c.sat.radar ? -25 : -SATELLITE.depth, z: r1(c.sat.z), err: c.sat.err ?? SATELLITE.error, ...(c.sat.radar ? { rd: 1 } : {}) });
      }
    }
    if (!all) for (const c of me.lures?.values() ?? []) if (c.on) contacts.push(this.heardAs(c));
    if (!all) contacts.push(...trafficHeard(this, id));
    const up = !all && flownBy(this, id), under = (o, range) => !!up && o.y > -15 && Math.hypot(o.x - up.x, o.z - up.z) < range; // from the helicopter you fly
    const spot = (o) => spotOf(o, me);
    const near = (o, range) => all || o.owner === id || under(o, range) || Math.hypot(o.x - me.x, o.y - me.y, o.z - me.z) < range;
    const inbound = (m) => { const t = me ? this.threat(me, m) : null; return t === null ? {} : { in: r1(t) }; }; // seconds, for a missile coming down on you
    const torpRange = me?.sys.sonar > 0 ? 700 : 1500, air = airSeen(this, id, all);
    return {
      t: 's', now: r3(this.time), who: this.number,
      me: me && {
        x: r2(me.x), y: r2(me.y), z: r2(me.z), h: r3(me.hdg), p: r3(me.pitch), r: r3(me.roll), v: r2(me.v), vy: r2(me.vy), ...leapOf(me),
        thr: me.thr, rud: r2(me.rud), oy: r1(me.orderY), hull: Math.ceil(me.hull), cr: Math.round(me.dmg ? me.fit.limit : crushDepthOf(me.hull)), alive: me.alive, sc: [...me.scars], ...dentsOf(me), ...lostOf(me), ...bayOf(me), ...portState(me), ...podOf(me), ...podWaits(me), ...portsOf(me), rs: packed(me.salvos), pdc: r1(me.podCd), ...podStateOf(me), ib: packed(me.icbms), ud: packed(me.deeps), dn: packed(me.decoys), ...(me.bay && !me.bay.gone ? { ip: [r1(ICBM.prepare - me.bay.t), Math.round(me.bay.x), Math.round(me.bay.z), me.bay.deep ? 1 : 0, me.bay.ship ? 1 : 0, me.bay.n, me.bay.all, ...this.setTo(me.bay)] } : {}), ...(me.bays.some((b) => !b.gone) ? { iq: me.bays.filter((b) => !b.gone).map((b) => [r1(ICBM.prepare - b.t), Math.round(b.x), Math.round(b.z), b.deep ? 1 : 0, b.ship ? 1 : 0, b.n, b.all, ...this.setTo(b)]) } : {}), ...planOf(me), ...harmOf(me)?.seen(me), fl: r2(me.flood),
        sys: SYSTEMS.map((k) => r1(me.sys[k])), tubes: me.tubes.map(r1),
        an: packed(me.antis), acd: r1(me.antiCd), flr: r1(me.flare), ms: packed(me.missiles), hy: packed(me.hypers), ...hatchState(me), mcd: r1(me.missileCd), dcd: r1(me.decoyCd), dq: [me.decoyUp, r1(Math.max(0, me.decoyLoad))], pcd: r1(me.pingCd), sat: r1(me.sat), xcd: r1(me.scanCd), mn: packed(me.mines), ncd: r1(me.mineCd), mast: this.mastUp(me),
        rcd: r1(me.dcCd), rt: r1(me.dcT), bcd: r1(me.blowCd), bt: r1(me.blowT), dvt: me.plunging ? Math.round(this.plungeTo(me)) : 0, dvc: r1(me.plungeCd), ld: me.load, tk: me.tomahawks, nt: me.nukes, ...(me.racks && { rk: me.racks.map(packed) }), qo: me.quietOn ? 1 : 0, qp: r2(me.quiet), ws: r1(me.strain), ao: me.arrayOn ? 1 : 0, ar: r2(me.array), acr: r1(me.arrayCd), n: r2(me.noise), cav: me.cav, exp: r1(Math.max(me.exposed, me.sky)), cv: me.cover ?? 0, ...air.me,
      },
      nb: this.blasts.filter((q) => this.time - q.at < ICBM.cloud),
      ...(this.orbital && { ob: orbitalSeen(this, all || !!me && radarUp(this, id)) }), by: air.by, ac: air.ac, sa: air.sa, ch: air.ch, hf: air.hf, jm: air.jm, jb: air.jb,
      c: contacts, ...wrecksSeen(this, (q) => near(q, 1600)), ...portOf(this)?.seen(this, id), pr: [...(me?.prints ?? [])].map(([k, worn]) => [k, r3(worn)]),
      sd: this.drones.filter((d) => d.owner === id || all || this.seesDrone(me, d)).map((d) => ({
        i: d.id, ...whose(d), x: r2(d.x), y: r2(d.y), z: r2(d.z), h: r3(d.hdg), p: r3(d.pitch), f: d.age < SCAN.launch ? 0 : 1, age: r2(d.age),
        ...(d.owner === id ? { bat: Math.ceil(d.left), q: d.lure ? 1 : 0, ...(d.lure ? { thr: d.thr, v: r1(d.v), oy: r1(d.orderY) } : {}), idle: d.manual || d.goal || d.lure ? 0 : 1, ...(d.goal ? { to: [Math.round(d.goal.x), Math.round(d.goal.z)] } : {}), ...(d.route.length ? { way: d.route.map((p) => [Math.round(p.x), Math.round(p.z)]) } : {}) } : {}),
      })),
      tr: this.traffic.filter((q) => all || under(q, q.kind === 'ship' ? 2800 : 1200) || Math.hypot(q.x - me.x, q.z - me.z) < (q.kind === 'ship' ? (q.y < deep(q) ? 900 : 2800) : q.shown.get(id) > this.time ? 2600 : q.y > -6 ? 1500 : 800)).map((q) => ({ i: q.id, k: q.kind === 'ship' ? 1 : 0, x: r2(q.x), y: r2(q.y), z: r2(q.z), h: q.kind === 'ship' ? r4(q.hdg) : r3(q.hdg), p: r3(q.pitch), v: r1(q.v), ...(q.kind === 'ship' ? shipSeen(q) : { s: q.calls ? 1 : 0, c: q.pod, ...(q.leap !== null ? { lp: r2(q.leap) } : {}), ...(q.shown.get(id) > this.time ? { pl: 1 } : {}) }), ...(me && q.known.has(id) ? { n: 1 } : {}) })),
      ...(this.fleet?.count && { da: deckSeen(this, (q) => all || under(q, 2800) || Math.hypot(q.x - me.x, q.z - me.z) < (q.y < deep(q) ? 900 : 2800)) }), // what moves on the deck of a carrier in that list
      // Weapons still waiting in their tubes are left out of all of these
      mn: this.mines.flatMap((m) => {
        if (m.hold > 0) return [];
        // l: 2 its place is known, 1 only roughly, 0 merely in sight
        const own = m.owner === id, n = own ? 2 : all ? 0 : m.known.get(id) ?? 0, out = [];
        if (own || all || n > 1 || (near(m, MINE.seen) && !this.terrain.lineBlocked(me.x, me.y, me.z, m.x, m.y, m.z))) out.push({ i: m.id, ...whose(m), l: n > 1 ? 2 : 0, ...(LANE && m.age < 6 ? { x: r2(m.x), y: r2(m.y), z: r2(m.z), h: r3(m.hdg), age: r2(m.age) } : { x: r1(m.x), y: r1(m.y), z: r1(m.z), h: r2(m.hdg), age: r1(Math.min(m.age, 10)) }) });
        if (n === 1) { const q = m.rough.get(id); out.push({ i: `r${m.id}`, o: 0, l: 1, x: r1(q.x), y: r1(m.y), z: r1(q.z), err: MINE.error }); }
        return out;
      }),
      tp: this.torpedoes.filter((t) => (LANE ? !(t.hold > 0) || near(t, 150) : !(t.hold > 0)) && near(t, t.lit || t.nuke ? torpRange * 2 : torpRange)).map((t) => ({
        i: t.id, ...whose(t), ...spot(t), h: r3(t.hdg), p: r3(t.pitch),
        ...(t.wire && t.owner === id ? { wr: Math.max(1, Math.ceil((WIRE.length - t.run) / 20) * 20) } : {}), ...(t.fast ? { nd: t.lit ? 2 : 1 } : {}), ...(t.nuke ? { nk: t.run > NUKETORP.enableRun ? 2 : 1 } : {}), ...(t.harm ? { lt: 1 } : {}),
        hm: t.target && (t.target === id || (t.owner === id && !t.fast)) ? 1 : 0,
        ...(t.kill && t.owner === id ? { ks: t.target } : {}), // only the shooter is told
      })),
      ml: withEnded(this, 'missiles').filter((m) => (!(m.hold > 0) || (LANE && m.capsule && near(m, 150))) && ((m.phase > 0 && (!m.big || m.sky || all || this.mastUp(me))) || near(m, 900))).map((m) => ({
        i: m.id, ...ends(m), ...whose(m), f: m.stage, ...(m.big ? { b: 1 } : {}), ...(m.hyper ? { hy: 1, v: Math.round(m.phase === 1 ? speedAt(m.flight, m.t) : m.phase ? HYPER.sink : 24) } : {}), ...(m.sky ? { sk: 1 } : {}), ...(m.capsule ? { k: 1 } : {}), ...(m.capsule && m.owner === id && !m.lock && !m.ship ? { at: [Math.round(m.tx), Math.round(m.tz)] } : {}), ...spot(m), h: r3(m.hdg), p: r3(m.pitch),
        ...(m.kill && m.owner === id ? { ks: m.kill } : {}), ...(m.owner === id ? {} : inbound(m)), ...(m.big && m.owner !== id ? (m.phase === 2 ? {} : { left: r1(m.phase ? m.flight.T - m.t : m.flight.T + 1) }) : m.big ? { left: r1(m.deep ? (m.phase === 2 ? (m.y - m.to) / DEEPNUKE.sink : (m.phase ? m.flight.T - m.t : m.flight.T + 1) + this.burstDepth(m.tx, m.tz, m.burst) / DEEPNUKE.sink) : m.phase ? m.flight.T - m.t : m.flight.T + 1), ...(m.deep && { dp: 1 }), ...(m.owner === id && !m.sky ? { to: [Math.round(m.tx), Math.round(m.tz), ...(m.deep ? [Math.round(this.burstDepth(m.tx, m.tz, m.burst))] : [])] } : {}) } : {}), // only its owner knows where it will come down
      })),
      rk: this.rockets.filter((q) => q.f < 2 || near(q, 900)).map((q) => ({ i: q.id, ...whose(q), rf: q.f, ...(q.war ? { w: 1 } : {}), ...spot(q), h: r3(q.hdg), p: r3(q.pitch) })),
      // Seen by those near where it was fired from, and by whoever is about to lose a missile to it
      an: withEnded(this, 'antis').filter((a) => !(a.hold > 0)).filter((a) => near(a, ANTI.heard) || (a.target.owner === id && a.t > 0 && Math.hypot(a.x - a.target.x, a.y - a.target.y, a.z - a.target.z) < 600)).map((a) => ({
        i: a.id, ...ends(a), ...whose(a), w: a.t < 0 ? 1 : 0, ...spot(a), h: r3(a.hdg), p: r3(a.pitch),
      })),
      bt: baitsSeen(this, (b) => near(b, 1400)),
      dc: this.decoys.filter((d) => near(d, 1200)).map((d) => ({ i: d.id, ...whose(d), x: r2(d.x), y: r2(d.y), z: r2(d.z), h: r3(d.h), v: r2(d.v), p: r3(d.p), r: r3(d.r), w: r3(d.w), u: r2(d.u), q: r2(d.q), ...(d.shut && { x0: d.shut }), age: r3(d.age), f: r3(Math.min(1, d.life / DECOY.fade)) })),
    };
  }
}
