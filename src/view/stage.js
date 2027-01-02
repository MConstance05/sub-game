// The 3D view: owns the renderer and camera and draws whatever the latest game state contains.
import { inDock } from './docked.js';
import * as THREE from 'three';
import { onlyShown } from './places.js';
import { coarseness } from './coarse.js';
import { createTowed, createBait, createTether } from './guards.js';
import { ORBITAL, SUB, ROCKETS, HELI, WARSHIP, TOMAHAWK, MISSILE, NUKETORP, clamp, wrapAngle, TIDE, tideAt } from '../sim/constants.js';
import { daytime } from './day.js';
import { createTracers, GUNS } from './tracers.js';
import { strafed } from './strafed.js';
import { daylight, shared, SUN, waveHeight, createSky, createOcean, greatAt, rolling, waves, crestOf, wayOf, landfalls, startTide, useTerrain, moveWaves, drawWaves, GREAT, filterNoise } from './water.js';
import { createSeabed } from './seabed.js';
import { createSnow, createDrift } from './drift.js';
import { hullPoint } from './hull.js';
import { PODS, podAt, muzzle } from '../sim/pods.js';
import { createSubmarine, createCanister, loadSubmarine, ARRAY_PORT } from './boat.js';
import { SILOS, BUOYHATCH, DECOYS, SIZES, LANE, MINEDIP } from '../sim/ports.js';
import { createTorpedo, createScrap, createScrapHeap } from './submarine.js';
import { STAGE_AT, createIcbm, createStage, cutFree } from './ballistic.js';
import { createPlumes } from './plumes.js';
import { createFireballs } from './fireballs.js';
import { flyHyper, createShocks, hyperView } from './hyper.js';
import { flyMissile, flyRocket, flyDart, flyRound, startRounds, flyHellfire, flyVolleys, dropVolleys, lights } from './missileflight.js';
import { createNeedle } from './needle.js';
import { createNukeTorp } from './nuketorp.js';
import { createWaterline } from './waterline.js';
import { createClosing } from './closing.js';
import { createSubSea } from './subsea.js';
import { drawSeaLight, bendSun } from './sealight.js';
import { createSonar } from './sonar.js';
import { createDrone } from './drone.js';
import { flyCamera } from './flycam.js';
import { drawDoorGun } from './doorgun.js';
import { createPlane, createHeli, createBuoy, createLightTorpedo } from './aircraft.js';
import { createShip, createContainer } from './traffic.js';
import { settled, SINKS } from './halves.js';
import { createWhale, loadWhales, wetWhale, blow, crash, follow } from './whales.js';
import { createFish, loadFish } from './fish.js';
import { loadAirModels } from './airmodels.js';
import { loadJets, drawJet, drawJetShot, drawJetBomb, jetHit, jetMach, jetClash } from './jets.js';
import { createCarrier, loadCarrier } from './carrier.js';
import { deckStart, drawDecks, onShip } from './deckops.js';
import { watchSkies } from './gunwatch.js';
import { loadCarrierFiles } from './carriermodel.js';
import { loadPeople, crews } from './crewjobs.js';
import { shipCrew } from './shipcrew.js';
import { PARTS as CARRIERPARTS, DECK, onDeck } from '../sim/carrierplan.js';
import { createWarship, loadWarship, warshipReady } from './warship.js';
import { burstMount } from './mountwreck.js';
import { createShipDebris } from './shipdebris.js';
import { createCarrierFx } from './carrierfx.js';
const SPOTS = WARSHIP.parts;
import { createArray } from './array.js';
import { createMine } from './mine.js';
import { createDecoy } from './decoy.js';
import { createSurvey } from './survey.js';
import { createEchoes } from './echoes.js';
import { createBreakup } from './breakup.js';
import { createEffects } from './effects.js';
import { createWarmUp } from './warm.js';
import { readyToPack } from './squeeze.js';
import { createDeepNukes, rideSea } from './deepnuke.js';
import { createOrbital } from './orbitalglue.js';
import { duskOrder } from './glow.js';
import { lampNight } from './lamps.js';
import { createWakes, pushAt, sizeOf, DESTROYER, CARGO } from './wake.js';
import { wantMirror, drawMirror, clearMirror } from './mirror.js';
import { createFlares } from './flares.js';
import { shine, blink, settleNear, clearNear } from './nearlight.js';
import { createBlaze, loadBlaze } from './blaze.js';
import { createHeat } from './heat.js';
import { meets } from './shipholes.js';
import { footing, step, stand } from './footing.js';
import { settleCarried } from './shiplight.js';
import { settleShade, shadeBelow } from './sunshade.js';
import { missing } from '../faults.js';
import { look, trim } from './small.js';

const ABOVE = { fog: [0.75, 0.82, 0.87], up: [0.4, 0.6, 0.8] };
const SHALLOW = { fog: [0.03, 0.29, 0.44], up: [0.17, 0.57, 0.72] };
const DEEP = { fog: [0.003, 0.019, 0.04], up: [0.006, 0.035, 0.07] };
const lerp3 = (out, a, b, t) => out.setRGB(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, THREE.LinearSRGBColorSpace);


const SALVO = WARSHIP.salvo;
const STILL = { h: 0, x: 0, y: 0, z: 0 };
const TRIMMED = /^[qA]/; // ships and aircraft, whose smallest parts are left out when they cannot be seen (small.js)
// A tail that has just come out of a hull with lanes: the air and water that threw it out burst from the mouth with it. Comes back: how far behind the middle bubbles may appear yet, or they would come out of the steel beside the mouth
const mouth = (fx, u, dt, t, dx, dy, dz, tail) => { const was = u.since ?? 0; u.since = was + dt; if (!LANE) return 99; if (was < CLEAR && u.since >= CLEAR && u.since < CLEAR + 0.5) fx.burst('bubble', 90, t.x - dx * tail, t.y - dy * tail, t.z - dz * tail, 3.5, 0.3, 1.7, { up: 2.2, alpha: 0.75, spread: 0.55 }); return u.since < CLEAR ? 0 : tail + (u.since - CLEAR) * 12; };
const CLEAR = 1.05; // seconds after the order until the tail of a torpedo is out of its tube (HOLD.tube and slides in src/sim/ports.js)
export class Stage {
  constructor(canvas, terrain) {
    this.terrain = terrain; useTerrain(terrain);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.debug.checkShaderErrors = !!(import.meta.env.DEV || (import.meta.env.VITE_DEBUG && !import.meta.env.VITE_TRIAL)); // asking makes the game wait for the graphics card
    readyToPack(this.renderer);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setTransparentSort(duskOrder);
    this.scene = onlyShown(new THREE.Scene());
    this.scene.fog = new THREE.FogExp2(0x88aacc, 0.0002);
    this.camera = new THREE.PerspectiveCamera(58, 1, 1, 12000);
    this.camera.rotation.order = 'YXZ';

  }

  // Builds the world. `step` is called before each part with how far along it is, from 0 to 1.
  async build(step) {
    loadBlaze().catch(missing('Fire')); const skins = (import.meta.env.DEV || import.meta.env.VITE_DEBUG) && /[?&]unpacked\b/.test(location.search) ? null : this.renderer, { terrain } = this, boat = loadSubmarine(), model = Promise.all([loadWarship(this.renderer).catch(missing('Destroyer model')), loadCarrierFiles().catch(missing('Carrier')), loadPeople(skins).catch(missing('Crew')), Promise.all([loadAirModels(this.renderer).catch(missing('Aircraft models')), loadJets(this.renderer).catch(missing('Jet model'))]).then(() => loadCarrier(this.renderer)).catch(missing('Carrier model'))]), fish = loadFish(skins).catch(missing('Fish models')), whales = loadWhales(skins).catch(missing('Whale model')); // fetched while the rest is made
    boat.catch(() => {}); // waited for below
    await step(0, 'Filling the ocean');
    this.sun = new THREE.DirectionalLight(0xfff0d8, 3);
    this.sun.position.copy(SUN);
    this.sky = new THREE.HemisphereLight(0xbfd8ee, 0x3a4238, 1);
    this.scene.add(this.sun, this.sky);
    const skyDome = createSky();
    this.scene.environment = this.makeEnvironment();
    this.ocean = createOcean();
    this.snow = createSnow(); this.silt = createDrift(this.scene, terrain);
    this.scene.add(skyDome, this.ocean, this.snow);
    await step(0.25, 'Raising the islands');
    const seabed = (this.seabed = createSeabed(terrain));
    this.scene.add(seabed);
    await step(0.6, 'Building the submarines');
    await boat; await whales; await fish; this.fish = createFish(this);
    this.sonar = createSonar(this.scene, terrain, seabed.userData.rocks);
    this.survey = createSurvey(this.scene, terrain, seabed.userData.rocks);
    this.echoes = createEchoes(this.scene, terrain, this.sonar);
    await step(0.85, 'Mixing the bubbles');
    this.effects = createEffects(this.scene, terrain); this.deepNuke = createDeepNukes(this.scene, this.effects, terrain); this.torches = createFlares(this.scene, this.effects); this.orbital = createOrbital(this); this.tracers = createTracers(this.scene, this.effects); this.tracers.meet(strafed(this));
    this.breakup = createBreakup(this); this.wakes = createWakes(this.scene);
    this.shocks = createShocks(this.scene); this.plumes = createPlumes(this.scene); this.heat = createHeat(this.scene); this.fireballs = createFireballs(this.scene, this.effects, this.plumes, this.heat); this.fireballs.floor = (x, y, z) => { const v = (this.tmp13 ??= new THREE.Vector3()); return (this.carriers ?? []).some(({ o }) => { o.worldToLocal(v.set(x, y, z)); return v.y > DECK - 2 && v.y < 50 && onDeck(v.x, v.z); }) ? DECK : 0; }; this.blaze = await createBlaze(this.scene); this.blaze.onEmber = (x, y, z, vx, vy, vz) => this.effects.emit('fire', x, y, z, vx, vy, vz, 0.07 + Math.random() * 0.09, 0.7 + Math.random() * 1.1, 0.2, 1);

    this.waterline = createWaterline(this.renderer); this.closing = createClosing(this.effects); this.subsea = createSubSea(this);

    this.near = { shine, blink }; // light on whatever is round it, for those who only have the stage (nearlight.js)
    this.view = { yaw: 0, pitch: -0.16, dist: 135, zoom: 0, side: 0 }; // side: 1 keeps the camera above the water, -1 below, 0 follows the boat
    this.focus = new THREE.Vector3();
    this.shake = 0;
    this.objects = new Map();
    this.blasts = new Set(); this.adrift = []; this.wrecks = []; this.debris = []; this.scraps = []; this.flotsam = []; this.streams = []; this.decks = []; this.rounds = new Map(); this.volleys = []; this.bursts = []; this.gone = new Set(); this.kill = this.chase = null; // chase: the torpedo or missile the camera is following
    this.rocket = new THREE.PointLight(0xffa860, 0, 420, 1.2); this.scene.add(this.rocket);
    this.time = 0;
    this.openSky = 1; // the sky: 1 open, 0 overcast. Nothing in the game changes it yet; the light under water follows it
    this.scale = 1;
    this.setQuality('high');
    this.warm = createWarmUp(this);
    await model;
    return this;
  }

  makeEnvironment() {
    // Reflections come from the same sky the player sees
    const s = new THREE.Scene();
    shared.uUnder.value = 0; daytime(null);
    shared.uFog.value.setRGB(...ABOVE.fog, THREE.LinearSRGBColorSpace);
    s.add(createSky());
    const pm = new THREE.PMREMGenerator(this.renderer);
    const tex = pm.fromScene(s, 0.02, 0.1, 10).texture;
    pm.dispose();
    return tex;
  }

  setQuality(q) {
    this.quality = coarseness.quality = q; this.coarse = coarseness; filterNoise(q);
    this.survey.detail = { low: 0.4, medium: 0.7, high: 1 }[q] ?? 1;
    this.sonar.detail = { low: 0.6, medium: 0.8, high: 1 }[q] ?? 1;
    this.scale = { low: 0.65, medium: 1, high: 2 }[q] ?? 1;
    this.resize();
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(this.quality === 'low' ? this.scale : Math.min(window.devicePixelRatio, this.scale));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // The terrain is another map now: everything made from it is made again
  newMap() { useTerrain(this.terrain); this.seabed.userData.remake(); this.silt.clear(); this.clear(); }
  discard(o) { this.scene.remove(o); o.userData.dispose?.(); if (o.isPoints) o.geometry.dispose(); }
  clear() {
    this.blasts = new Set(); clearNear(); clearMirror(); this.deepNuke?.clear(); this.orbital?.clear(); this.torches?.clear(); this.tracers?.clear(); this.wakes?.clear();
    for (const o of this.objects.values()) this.discard(o);
    this.objects.clear(); dropVolleys(this); this.plumes?.clear(); this.shocks?.clear(); this.fireballs?.clear(); this.blaze?.clear(); this.heat?.clear(); this.carrierFx?.clear();
    for (const w of this.wrecks) if (w.o) { this.scene.remove(w.o); w.o.userData.dispose(); }
    this.wrecks = []; this.breakup.clear(); this.torn?.clear(); this.doomed = null;
    for (const b of this.debris) this.scene.remove(b.o);
    for (const b of this.flotsam) this.scene.remove(b.o);
    this.flotsam = []; this.streams = []; this.decks = []; this.rounds = new Map(); this.volleys = []; this.bursts = [];
    for (const a of this.adrift) this.discard(a.o);
    this.adrift = []; this.debris = []; this.scraps = []; this.gone.clear(); this.scan = this.fly = this.kill = this.chase = this.chaseFrom = this.scanFrom = this.killFrom = this.chaseEnd = this.plain = null; this.shake = this.rocketOn = this.nextChirp = 0;
    this.fish?.clear(); this.effects.clear(); this.clearDots(); this.waterline.clear(); this.closing.clear(); this.subsea.clear(); this.side = 0;
    this.focusReady = false;
  }

  // Your own ping: a wave that lights the sea floor, submarines and torpedoes
  ping(x, y, z, hulls) { this.sonar.scan(x, y, z, undefined, undefined, undefined, hulls); this.echoes.ping(x, y, z); }
  // A ping from one of your mines, and the submarines it found
  minePing(e) { this.effects.ping(e.x, e.y, e.z, true, 650); this.sonar.scan(e.x, e.y, e.z, 650, 0.8); for (const q of e.el) this.echoes.answer(q.k, q, e); }
  clearDots() { this.sonar.clear(); this.echoes.clear(); this.survey.clear(); }

  // Place an object, creating it the first time it is seen
  place(key, make, e, seen) {
    let o = this.objects.get(key);
    if (!o) { o = make(); o.userData.trail = 0; this.objects.set(key, o); this.scene.add(o); }
    o.position.set(e.x, e.y, e.z);
    o.rotation.set(e.p ?? 0, -(e.h ?? 0), -(e.r ?? 0));
    seen.add(key);
    return o;
  }

  drawSub(key, e, seen, dt) {
    if (this.gone.has(key)) return null; // it imploded, and the wreck is drawn instead
    const o = this.place(key, createSubmarine, e, seen);
    if (o.userData.hits !== undefined && e.sc?.length > o.userData.hits) this.scrapsFrom(o, e.sc.at(-1));
    o.userData.hits = e.sc?.length ?? 0;
    o.userData.hurt(e.sc, e.dt, e.xp); o.userData.pressed?.(e.dv ?? e.dm); const bays = [e.bay, ...(e.bays ?? []), ...(e.hs ?? [])].filter(Boolean); o.userData.ports(e.pt, bays, dt); o.userData.pod(e.pd, dt, e.pd ? this.camera.position.distanceTo(o.position) : 0);
    for (const bay of bays) if (!bay[2] && bay[1] < 1 && e.y < -4) { // air trapped under the door streams out as it lifts, and only threads of it before that
      const [x, , z] = SILOS[bay[0]], p = (this.tmp7 ??= new THREE.Vector3());
      for (let i = dt * (LANE ? 12 + 240 * bay[1] * (1 - bay[1]) : 130 * (1.1 - bay[1])); Math.random() < i; i--) { p.set(x + (Math.random() - 0.5) * 2.2, SILOS[bay[0]][1] + 0.05 + bay[1] * 0.6, z + (Math.random() - 0.5) * 2.2).applyMatrix4(o.matrixWorld); this.effects.emit('bubble', p.x, p.y, p.z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.25 + Math.random() * 0.5, 3.5, 0.5, 0.75); }
    }
    this.leak(o, e, dt);
    const depth = -e.y;
    const great = this.greatLift(e.x, e.y, e.z); o.position.y += great.y; o.position.x += great.x; o.position.z += great.z;
    if (depth < 14 && !inDock(e.x, e.z)) { // ride the swell near the surface; a dock has none, and may be dry
      const k = clamp(1 - Math.abs(depth) / 14, 0, 1), s = Math.sin(e.h) * 35, c = -Math.cos(e.h) * 35;
      const bow = waveHeight(e.x + s, e.z + c, this.time), stern = waveHeight(e.x - s, e.z - c, this.time);
      o.position.y += ((bow + stern) / 2 - great.h) * 0.55 * k;
      o.rotation.x += ((bow - stern) / 70) * 0.5 * k;
      o.rotation.z += Math.sin(this.time * 0.7 + e.x * 0.01) * 0.018 * k;
    }
    this.subsea.sway(key, o, e, dt);
    o.userData.animate(dt, { speed: e.v, rudder: e.rud ?? 0, climb: clamp((e.vy ?? 0) / 8, -1, 1), depth });
    if (depth < 12 && this.camera.position.y > 0) wantMirror(o, 55, 5, 13 - Math.max(0, depth));
    this.subWake(o, e, dt); this.silt.boat(key, o, e.v, dt); this.subsea.follow(key, o, e, dt); this.closing.follow(key, o, e, dt, this.time, this.camera.position, (k) => this.onSplash?.(e, 0.35 * k)); this.tow(key, o, e, seen, dt);
    return o;
  }

  // The great wave from a deep blast lifts what is near the surface with it, and less the deeper it is. h: how high the sea itself stands there
  greatLift(x, y, z) {
    if (!rolling()) return STILL; const g = greatAt(x, z, this.time), k = clamp(1 + y / 90, 0, 1);
    return { h: g.h, x: g.x * g.push * 0.5 * k, y: g.h * k, z: g.z * g.push * 0.5 * k };
  }

  // A whale and the rest of its pod
  drawWhales(q, seen, dt) {
    const swim = (key, size, seed, e) => {
      const o = this.place(key, () => createWhale(size, seed), e, seen), u = o.userData, c = this.camera.position, away = Math.hypot(e.x - c.x, e.y - c.y, e.z - c.z);
      o.position.y += e.lp === undefined ? waveHeight(e.x, e.z, this.time) * 0.55 * clamp(1 + e.y / 12, 0, 1) : 0; const great = this.greatLift(e.x, e.y, e.z); o.position.x += great.x; o.position.y += great.y; o.position.z += great.z;
      u.animate?.(dt, e, away); if (e.lp !== undefined) u.roll = (seed % 2 ? 1 : -1) * 2.1 * clamp(e.lp / 2.2, 0, 1) ** 1.3; else u.roll = (u.roll ?? 0) * Math.exp(-dt * 0.9); // it turns over in the air, and rights itself under water
      o.rotation.z = -(u.bank ?? 0) - u.roll; if (away < 500) wetWhale(this.effects, o, e, dt, this.time); return o;
    };
    const o = swim('q' + q.i, 1.22, q.i, q), pod = (o.userData.pod ??= []);
    for (let n = 0; n < Math.min(3, q.c ?? 0); n++) { const { m, blew } = follow(pod, q, n, dt, this.time, this.terrain.heightAt), w = swim(`q${q.i}.${n}`, n === 2 ? 0.52 : 1.02 + 0.07 * n, q.i + 17 * (n + 1), m); if (blew && w.userData.blowhole) blow(this.effects, w.userData.blowhole(new THREE.Vector3()), n === 2 ? 0.55 : 0.9); }
  }

  // A cargo ship with its bow wave and wake, or a whale
  drawTraffic(q, seen, dt) {
    const p = this.camera.position, far = Math.hypot(q.x - p.x, q.z - p.z), fx = this.effects, sin = Math.sin(q.h), cos = Math.cos(q.h), j = (k) => (Math.random() - 0.5) * k;
    if (!q.k) { if (far < (q.pl ? 2600 : p.y < 0 ? 800 : 1500)) this.drawWhales(q, seen, dt); return; }
    if (p.y < 0 && far > 900 + 700 * shared.uClear.value) return; // lost in the murk
    const big = !!q.cl, war = !big && q.w && warshipReady(), o = this.place('q' + q.i, big ? createCarrier : war ? createWarship : createShip, q, seen), sway = clamp(1 + q.y / 12, 0, 1), L = big ? 1.75 : war ? 0.78 : 1, B = big ? 1.75 : war ? 0.68 : 1;
    if (war || big) { o.userData.animate(dt, q, far, p); if (q.tn || q.bh || q.ht || q.pt) { o.updateMatrixWorld(); o.userData.wreck(q, (id, body, mid) => this.shipDebris().tear(o, id, body, mid, q), (W, at, turn, base) => burstMount(this, o, W, at, turn, base, q)); } else o.userData.wreck(q); } else o.userData.animate(dt, clamp(q.v / 5, 0, 1), q, Math.hypot(far, p.y - q.y)); o.userData.damage(q); o.position.y -= settled(q, big ? SINKS.carrier : q.w ? SINKS.destroyer : SINKS.cargo); o.userData.now = q; o.userData.long = L; o.userData.wide = B; o.userData.war = !!q.w;
    { const s = rideSea(o.userData.sea ??= {}, q.x, q.z, q.h, dt, this.time), k = big ? sway * 0.35 : sway; o.position.x += s.dx * k; o.position.y += s.y * k; o.position.z += s.dz * k; o.rotation.x += s.p * k; o.rotation.z -= s.r * k; } // it rides the sea with all its weight
    if (p.y > 0 && q.y > (big ? -60 : -30)) { const hull = big ? o.userData.hull : war ? DESTROYER : CARGO; wantMirror(o, hull.long / 2, hull.half(hull.long / 2), (big ? 66 : war ? 44 : 34) + q.y); }
    if (far > (big ? 4500 : 2800)) return;
    if (!big) shipCrew(this, o, q, dt, far, war ? 'navy' : 'cargo'); if (q.ht || q.lo || q.fs || q.pt) this.shipSuffers(o, q, dt);
    if (far > (big ? 3600 : 1800) || q.y < (big ? -26 : -12) * (q.lo ? 6 : 1)) return; // a ship that goes down has an end up long after her middle is under
    if (!war && !big) o.userData.hull = CARGO; this.warWater(o, q, dt, far); if (war || big || q.v < 0.8) return;
    for (let n = 110 * dt; Math.random() < n; n--) {
      if (p.y < 2 && Math.random() < 0.7) fx.emit('bubble', q.x - sin * (91 * L + j(3)) + cos * j(6), -6 + j(6), q.z + cos * (91 * L + j(3)) + sin * j(6), j(1.5) - sin * 2, 0.7, j(1.5) + cos * 2, 0.15 + Math.random() * 0.5, 4 + Math.random() * 4, 0.5, 0.5);
    }
  }
  // Fire and smoke from the wrecked cargo, water boiling round the hull as it fills, and air pouring out on its way down
  shipSuffers(o, q, dt) {
    const fx = this.effects, r = (k) => (Math.random() - 0.5) * k, v = (this.tmp10 ??= new THREE.Vector3()), L = o.userData.long, B = o.userData.wide, spots = (q.ht ?? []).filter((h) => h[4] > 0).slice(-3); o.updateMatrixWorld();
    if (o.userData.wideAt) { if (this.camera.position.y > -12) this.shipBurns(o, q, dt); } else if (q.fv > 0 && this.camera.position.y > -12) (spots.length ? spots : [[0, 14, -30 * L, 6], [4 * B, 14, 20 * L, 6]]).forEach((h, i) => {
      const k = Math.min(1, (h[4] === 2 ? 0.4 : 0.8) * (0.4 + 0.75 * q.fv)), R = h[3] * 0.8; this.fireOn(o, `q${q.i}-${h[0]},${h[2]}`, q, k, R, new THREE.Vector3(h[0], Math.min(h[2] > 46 && h[2] < 74 ? 33 : 10.5, Math.max(8, h[1])), h[2]));
    });
    o.userData.drops?.((x, z, k) => { fx.burst('spray', 130, x, 0.4, z, 4 + 4 * k, 0.32, 1.5, { up: 8 + 15 * k, growth: 1.1, alpha: 0.75, spread: 2.5 }); fx.burst('mist', 16, x, 1.5, z, 3, 2.4, 1.5, { growth: 1.8, up: 5 + 8 * k, alpha: 0.4, spread: 2.5 }); fx.foamPatch(x, z, 3 + 3 * k, 14); });
    const deep = q.y < -14, busy = q.lo ? (deep ? 1 : 0.7) : 0.15; if (q.y < -200 && q.v < 0.1 && this.floorAt?.(q.x, q.z) > q.y - 14) return;
    for (let n = dt * 90 * busy; Math.random() < n; n--) { v.set(r(24 * B), deep ? r(14) : -3 - Math.random() * 6, r(175 * L)).applyMatrix4(o.matrixWorld); fx.emit('bubble', v.x, Math.min(-0.5, v.y), v.z, r(2), 3 + Math.random() * 5, r(2), 0.5 + Math.random() * 1.6, 4 + Math.random() * 4, 0.7, 0.7); }
    if (q.lo && q.y < -4 && q.y > -40 - 70 * L) { // the sea boils where she goes through it, the more the bigger she is and the faster she goes
      const u = o.userData, vy = dt > 0 && u.was !== undefined ? (u.was - q.y) / dt : 0, fast = clamp((vy - 0.6) / 4, 0, 1); u.sinks = (u.sinks ?? 0) + (fast - (u.sinks ?? 0)) * Math.min(1, dt * 2);
      for (let n = dt * 230 * L * L; Math.random() < n; n--) {
        v.set(r(34 * B), Math.random() * 14 * L, r(185 * L)); v.applyMatrix4((u.partAt?.(v.z) ?? o).matrixWorld); if (v.y > 5) continue;
        if (v.y < -5) { // what is already under goes on giving up its air: white water heaves up over it, less and less the deeper it is
          if (Math.random() > 0.07 * u.sinks * Math.exp((v.y + 5) / (22 * L))) continue;
          const wide = 5 + 5 * L * Math.random(); fx.foamPatch(v.x, v.z, wide, 12); fx.burst('mist', 4, v.x, 0.6, v.z, 3, 2 * L, 2.4, { growth: 1.9, up: 3 + 3 * L, alpha: 0.3, spread: wide * 0.5 }); fx.burst('spray', 18, v.x, 0.3, v.z, 4, 0.34, 1.3, { up: 5 + 5 * L, growth: 1.1, alpha: 0.7, spread: wide * 0.5 }); continue;
        }
        fx.emit('foam', v.x, 0.3, v.z, r(3), 0, r(3), 3 + Math.random() * 6 * L, 5 + Math.random() * 5, 1.5, 0.4);
        if (Math.random() < 0.10 * u.sinks) { fx.foamPatch(v.x, v.z, 7 + 6 * L * Math.random(), 16); fx.burst('mist', 7, v.x, 1, v.z, 4, 2.4 * L, 2, { growth: 1.8, up: 6 + 5 * L, alpha: 0.35, spread: 4 }); fx.burst('spray', 26, v.x, 0.4, v.z, 5, 0.32, 1.6, { up: 8 + 6 * L, growth: 1.1, alpha: 0.7, spread: 4 }); }
      }
    } o.userData.was = q.y;
    if (q.lo && q.y > -30 && Math.random() < dt * 1.4) { v.set(r(20 * B), 8, r(170 * L)).applyMatrix4(o.matrixWorld); if (v.y < 3) fx.splash(v.x, v.z, 0.1 + Math.random() * 0.12); } // hatches blowing out
  }
  // A fire on something that moves (blaze.js). at: its middle, in the ship's own directions. Its flames stand on what is there (footing.js)
  fireOn(o, key, q, k, wide, at, tall = 1) {
    const far = Math.hypot(o.position.x - this.camera.position.x, o.position.z - this.camera.position.z), speed = q.lo ? 0 : q.v ?? 0, v = (this.tmp12 ??= new THREE.Vector3()), f = footing(o, key, at, wide, q, this.time), p = new THREE.Vector3();
    const put = (h, s) => { if (!stand(o, h, v, s.n) || v.y < waveHeight(v.x, v.z, this.time) + 0.15) return false; s.x = v.x; s.y = v.y; s.z = v.z; return true; };
    this.blaze.burn(key, { k, wide, far, tall, over: (f.ring ?? 0) * 0.55, struck: f.struck ?? 0, v: [Math.sin(q.h) * speed, -Math.cos(q.h) * speed], dark: 0.55 + 0.45 * Math.min(1, k * 1.5),
      foot: (s, heart) => { const h = step(o, f, wide, heart); s.n = new THREE.Vector3(); if (!h || !put(h, s) || s.n.y < -0.35) return false; s.core = f.core; s.at = (l) => { if (!put(h, l)) l.t = 99; }; return true; },
      spot: (s) => { const h = step(o, f, wide); if (!h || !stand(o, h, v)) return false; p.copy(v); if (stand(o, f.seat, v)) p.lerp(v, Math.random() * 0.6); if (h.rim) p.lerp(v.copy(at).applyMatrix4((o.userData.partAt?.(at.z) ?? o).matrixWorld), Math.random() * 0.7); if (p.y < 0.4) return false; s.x = p.x; s.y = p.y; s.z = p.z; return true; } });
  }
  // Fires on the destroyer, each as big as the host says, and thin smoke and sparks from parts that are hurt but not burning
  shipBurns(o, q, dt) {
    const fx = this.effects, r = (k) => (Math.random() - 0.5) * k, v = (this.tmp10 ??= new THREE.Vector3()), wide = o.userData.wideAt; if (!wide) return;
    const out = (x, y, z, sure = false) => { // the open air nearest to a place inside: through the side when it is close to one, or up through the roof
      const past = o.userData.past?.(x, y, z); if (past) return v.set(...past); const w = wide(z, y, Math.sign(x) || 1); if (w > 1 && Math.abs(x) > w * 0.45 && (sure ? Math.abs(x) > w * 0.6 : Math.random() < 0.6)) return v.set(Math.sign(x) * (w + 0.3), y + r(1.5), z); const roof = o.userData.skin && meets(o.userData.skin, [x, y, z], [0, 1, 0], 16, q.tn ?? 0); return v.set(x, roof ? roof.p.y + 0.1 : y, z);
    };
    for (const [x, y, z, k] of q.fs ?? []) if (k) this.fireOn(o, `q${q.i}-${x},${y},${z}`, q, k, (1.1 + 2.7 * k) * (q.cl ? 1.7 : 1), new THREE.Vector3(x, y, z));
    if (q.pt && !q.lo) for (let i = 0; i < q.pt.length; i++) {
      const all = q.cl ? CARRIERPARTS : SPOTS, h = +q.pt[i]; if (h > 5 || all[i][2] < 5) continue; const [, x, y, z, a, , c] = all[i], bad = h ? (6 - h) / 6 : 0.25; // a wreck has a fire of its own, whose smoke would hide it with this on top
      for (let n = dt * 5 * bad; Math.random() < n; n--) { out(x + r(a), y, z + r(c)).applyMatrix4(o.matrixWorld); if (v.y > 0.5) fx.emit('smoke', v.x, v.y + 0.5, v.z, 2.6 + r(1), 1.8 + Math.random() * 1.6, 1.1 + r(1), 0.6 + Math.random() * 1.1, 3 + Math.random() * 3, 2.2, 0.10 + 0.22 * bad); }
      if (h && Math.random() < dt * 0.35 * bad) { out(x + r(a), y, z + r(c)).applyMatrix4(o.matrixWorld); for (let n = 0; n < 9; n++) fx.emit('fire', v.x, v.y, v.z, r(5), 1 + Math.random() * 4, r(5), 0.1 + Math.random() * 0.12, 0.35 + Math.random() * 0.4, 0.4, 1); } // a cable shorting
    }
  }
  // Something has hit a ship: bits of it fly, and containers go into the sea, where they float for a while
  shipHit(e) {
    const o = this.objects.get('q' + e.i), out = (this.tmp11 ??= new THREE.Vector3()).set(0, 1, 0);
    const small = e.k === 'rocket' || e.k === 'gun' || e.k === 'shock'; this.scatter(e, small ? 5 : 15, small ? 0.8 : 1.4, out, small ? 14 : 30);
    if (o && !o.userData.war && e.k !== 'torpedo') this.overboard(e.x, e.z, e.k === 'rocket' || e.k === 'shock' ? 1 : 7, 26);
  }
  // A ship in the sea: its wake, the spray off its bow, and what happens when a great wave has thrown it up and it comes down again
  warWater(o, q, dt, far) {
    const fx = this.effects, key = 'q' + q.i, u = o.userData, hull = u.hull ?? DESTROYER, { stem: STEM, draught: DRAUGHT, half: halfAt } = hull, S = sizeOf(hull), few = u.hull ? { low: 0.35, medium: 0.7, high: 1 }[this.quality] ?? 0.7 : 1, sin = Math.sin(q.h), cos = Math.cos(q.h), j = (a) => (Math.random() - 0.5) * a, slope = Math.sin(o.rotation.x), p = o.position;
    const place = (s, L) => [p.x + sin * (STEM - s) + cos * L, p.z - cos * (STEM - s) + sin * L]; // s metres behind the stem, L to starboard
    const deep = (s) => { const [x, z] = place(s, 0); if (u.cutAt != null) { const Z = s - STEM, h = u.partAt(Z), c = Math.cos(h.rotation.x), n = Math.sin(h.rotation.x); return waveHeight(x, z, this.time) - (p.y + h.position.y - DRAUGHT * c - Z * n - slope * (h.position.z - DRAUGHT * n + Z * c)); } return waveHeight(x, z, this.time) - (p.y + slope * (STEM - s)) + DRAUGHT; }; // how far the keel is under water there
    const bow = deep(4 * S), was = u.water ??= { bow, parts: [8, 34, 72, 110, 138].map((a) => ({ s: a * S, deep: deep(a * S), low: 9 })), slams: [], wet: 0 }, sunk = q.lo || q.br, dive = dt > 0 ? (bow - was.bow) / dt : 0; was.bow = bow; const dying = (was.dying = sunk ? Math.min(1, (was.dying ?? (was.seen ? 0 : 1)) + dt / 4) : 0); was.seen = true; // what the water does changes over some seconds, not in the frame in which she is lost
    const ends = [bow, deep(hull.long / 2), deep(hull.long)], tall = DRAUGHT * 2.5, wet = (s) => { const f = clamp(s / hull.long, 0, 1) * 2, d = u.cutAt != null ? deep(s) : f < 1 ? ends[0] + (ends[1] - ends[0]) * f : ends[1] + (ends[2] - ends[1]) * (f - 1); return Math.max(clamp((d / DRAUGHT - 0.15) * 3, 0, 1) * clamp((tall * 1.35 - d) / (tall * 0.25), 0, 1) * (q.lo ? 1 + dying * (0.85 + 0.5 * Math.exp(-(((d - tall) / (tall * 0.12)) ** 2))) : 1), d > tall ? 2.1 * clamp((u.sinks ?? 0) * 1.6, 0, 1) * clamp((tall * 2.7 - d) / (tall * 1.4), 0, 1) : 0); }; // no foam where the hull hangs clear of the water, or where it lies deep. Over what has just gone under at speed the air it gives up keeps the sea white for a while
    this.wakes.follow(key, p, q.h, q.v * (1 - 0.3 * dying), clamp(bow / DRAUGHT, 0, 2), dt, this.time, hull, wet);
    if (dt > 0 && q.lo) { was.gone ??= Array(9).fill(false); was.gone.forEach((g, i) => { const s = hull.long * (i + 0.5) / 9; if (!g && deep(s) > tall * 1.1) { was.gone[i] = true; if (was.above?.[i]) this.wakes.churn(key, s, Math.min(1, 0.45 + 0.3 * S), true); } }); was.above = was.gone.map((g) => !g); } // where a piece of her has just slid under, a white patch stays and fades
    if (dt <= 0 || dying >= 1) return;
    // Spray off the stem and the lip of the bow wave, more when the bow digs into a sea
    const push = pushAt(q.v), H = this.wakes.height(key), near = clamp(1.4 - far / (1300 * S), 0.15, 1) * few * (1 - dying), dig = clamp(dive / 3, 0, 1.5) * (bow > 5 ? 1 : 0), side = () => (Math.random() < 0.5 ? 1 : -1);
    if (H > 0.4 && this.camera.position.y > -2) {
      for (let n = (70 + 1300 * push * push) * (S > 1 ? 2.2 : 1.3) * (1 + 1.5 * dig) * near * dt; Math.random() < n; n--) {
        const a = side(), s = (1.5 + Math.random() ** 1.5 * 24) * S, tall = H * Math.exp(-Math.max(0, s - 7 * S) / ((12 + 2.2 * H) * S)) * Math.min(1, s / (5 * S)), [x, z] = place(s, a * (halfAt(s) + 0.5 + s * 0.06 + tall * (0.5 + Math.random() * 0.9))), w = 2 + 5.5 * push * Math.random(), y = waveHeight(x, z, this.time), fall = 0.45 + 0.3 * Math.random();
        fx.emit('spray', x + j(1), y + tall * (0.45 + 0.45 * Math.random()), z + j(1), cos * a * w + sin * q.v * fall, (0.4 + Math.random() ** 2 * (1.5 + 4.5 * push + 7 * dig)) * S ** 0.35, sin * a * w - cos * q.v * fall, (0.12 + Math.random() ** 3 * (0.5 + 0.7 * push + 0.8 * dig)) * S ** 0.25, 0.6 + Math.random() * 0.8, 1.2, 0.3 + 0.35 * Math.random()); // fine: large ones show as round dots against a dark hull
      }
      for (let n = 26 * (push * push + dig) * near * dt; Math.random() < n; n--) { const a = side(), s = (2 + Math.random() * 16) * S, [x, z] = place(s, a * (halfAt(s) + 1.5)); fx.emit('mist', x, waveHeight(x, z, this.time) + H * 0.5, z, cos * a * 4 + sin * q.v * 0.5, (2 + 3 * push + 5 * dig) * S ** 0.35, sin * a * 4 - cos * q.v * 0.5, (1.6 + Math.random() * 2) * S, 1 + Math.random(), 1.8, (0.16 + 0.12 * dig) / S); }
      for (let n = 90 * S * push * near * dt; Math.random() < n; n--) { const [x, z] = place((151 + Math.random() * 9) * S, j(13 * S)); fx.emit('spray', x, waveHeight(x, z, this.time) + 0.2, z, j(3), 1 + Math.random() * 3 * push, j(3), 0.4 + Math.random() * 0.8, 0.8 + Math.random() * 0.7, 1.4, 0.3); } // boiling up over the screws
    }
    if (this.camera.position.y < 2) for (let n = (20 + 60 * push) * dt; Math.random() < n; n--) { const [x, z] = place((142 + j(3)) * S, j(6 * S * S)); fx.emit('bubble', x, -6 * (S > 1 ? 1.35 : 1) + j(4), z, j(1.5) - sin * 2, 0.7, j(1.5) + cos * 2, 0.15 + Math.random() * 0.5, 4 + Math.random() * 4, 0.5, 0.5); }
    if (this.camera.position.y > -2) this.slaps(q, place, hull, u, near, dt);
    // Each part of the hull by itself: how far it has been out of the water, and how hard it goes back in
    let hard = 0;
    for (const b of was.parts) {
      const now = deep(b.s), speed = (now - b.deep) / dt; b.deep = now;
      if (now < 1.2) { b.out = true; b.low = Math.min(b.low, now); b.fast = 0; was.wet = 1; }
      if (!b.out) continue;
      b.fast = Math.max(b.fast * (1 - dt), clamp(speed, 0, 30));
      if (now > 2.4) { const k = clamp((b.fast / 11) * (0.55 + 0.45 * clamp((1.2 - b.low) / 7, 0, 1)) + 0.02 * Math.max(0, -b.low), 0, 1.5); b.out = false; b.low = 9; if (k > 0.12) { was.slams.push({ s: b.s, k, t: 0 }); this.wakes.churn(key, b.s, k); hard = Math.max(hard, k); } }
    }
    if (hard) { this.onSplash?.(p, Math.min(1, 0.35 + 0.65 * hard)); this.shakeFrom(p, 1.7 * hard); }
    // The sea is driven out from under it: two sheets thrown up along the hull, higher and heavier the harder it lands
    was.slams = was.slams.filter((m) => {
      const T = 0.35 + 0.3 * m.k, k = m.k, r = Math.sqrt(k), left = 1 - m.t / T; m.t += dt;
      for (let n = (2300 * k * near * dt * (0.25 + 1.5 * left * left)) / T; Math.random() < n; n--) {
        const a = side(), off = (Math.random() + Math.random() + Math.random() - 1.5) * 38 * S, s = m.s + off; if (s < 0 || s > 156 * S) continue;
        const [x, z] = place(s, a * (halfAt(s) + 0.5 + Math.random() * 3)), e = 1 - Math.min(1, Math.abs(off) / (48 * S)), f = Math.random(), out = (7 + 21 * f) * r, up = (3 + 24 * (1 - f * 0.7) * Math.random() ** 1.3) * r * (0.3 + 0.7 * e);
        fx.emit('spray', x + j(3), waveHeight(x, z, this.time), z + j(3), cos * a * out + sin * q.v * 0.6 + j(4), up, sin * a * out - cos * q.v * 0.6 + j(4), (0.5 + Math.random() ** 2 * 3.4) * (0.55 + 0.45 * r), 1.3 + Math.random() * 1.6 * r + r, 1.7, 0.3 + Math.random() * 0.4);
      }
      for (let n = (330 * k * near * dt * (0.3 + 1.4 * left * left)) / T; Math.random() < n; n--) { // the heavy white mass of it, close to the hull
        const a = side(), off = (Math.random() + Math.random() - 1) * 34 * S, s = m.s + off; if (s < 0 || s > 156 * S) continue; const [x, z] = place(s, a * (halfAt(s) + 1 + Math.random() * 4)), f = Math.random();
        fx.emit('mist', x, waveHeight(x, z, this.time) + 1, z, cos * a * (6 + 16 * f) * r + sin * q.v * 0.6, (3 + Math.random() * 17 * (1 - 0.6 * f)) * r, sin * a * (6 + 16 * f) * r - cos * q.v * 0.6, (2.2 + Math.random() * 4.2) * (0.5 + 0.5 * r), 1.3 + Math.random() * 2, 1.7, 0.55);
      }
      return m.t < T;
    });
    // Water running off the bottom and the sides while it hangs in the air
    if (was.wet > 0) {
      const outside = was.parts.filter((b) => b.deep < 1.2); if (!outside.length) was.wet = Math.max(0, was.wet - dt);
      else for (let n = 260 * near * dt * outside.length; Math.random() < n; n--) { const b = outside[Math.floor(Math.random() * outside.length)], s = clamp(b.s + j(36 * S), 1, 150 * S), a = side(), [x, z] = place(s, a * halfAt(s) * (0.3 + 0.7 * Math.random())), keel = p.y + slope * (STEM - s) - DRAUGHT; fx.emit('sheet', x, keel + Math.random() * 6, z, sin * q.v * 0.7 + j(1), -1 - Math.random() * 3, -cos * q.v * 0.7 + j(1), 0.8 + Math.random() * 2.2, 0.8 + Math.random() * 0.8, 0.6, 0.4); }
    }
  }
  // Now and then a sea runs up against the side of a hull and breaks there. More of them, and higher, when it is rough or the ship drives into it
  slaps(q, place, hull, u, near, dt) {
    const fx = this.effects, S = sizeOf(hull), list = (u.slaps ??= []), side = Math.random() < 0.5 ? 1 : -1, s = (0.03 + Math.random() * 0.94) * hull.long, L = side * (hull.half(s) + 0.6), sin = Math.sin(q.h), cos = Math.cos(q.h), j = (a) => (Math.random() - 0.5) * a;
    const sea = (l, ago) => { const [x, z] = place(s + q.v * ago, l); return waveHeight(x, z, this.time - ago); }, now = sea(L, 0), rise = (now - sea(L, 0.25)) / 0.25, lean = (sea(L + side * 5, 0) - now) / 5; // how fast the water climbs the side there, and whether it runs at it
    const hard = clamp((rise - 0.45) / 2.2, 0, 1.6) * clamp(0.6 + lean * 9, 0, 1.5); if (list.length < 5 && Math.random() < hard * dt * 7 * Math.sqrt(S)) list.push({ s, side, k: (0.35 + 0.65 * Math.random()) * Math.min(1.3, 0.4 + hard), t: 0 });
    u.slaps = list.filter((m) => {
      const T = 0.3, { k } = m; m.t += dt;
      for (let n = (240 * k * near * dt) / T; Math.random() < n; n--) { // a fan thrown up along the plates that falls back outwards
        const off = (Math.random() + Math.random() - 1) * (4 + 7 * k) * Math.sqrt(S), a = clamp(m.s + off, 0, hull.long), [x, z] = place(a, m.side * (hull.half(a) + 0.4 + Math.random() * 0.9)), e = 1 - Math.abs(off) / ((4 + 7 * k) * Math.sqrt(S) + 0.1), out = m.side * (0.8 + Math.random() * 3.2 * k);
        fx.emit('spray', x, waveHeight(x, z, this.time) + 0.2, z, cos * out + sin * q.v * 0.5 + j(1), (2.5 + 8.5 * Math.random() * e) * Math.sqrt(k) * S ** 0.25, sin * out - cos * q.v * 0.5 + j(1), 0.2 + Math.random() ** 2 * 1.2 * k, 0.9 + Math.random() * 0.9, 1.5, 0.3 + 0.35 * Math.random());
      }
      for (let n = (22 * k * near * dt) / T; Math.random() < n; n--) { const a = clamp(m.s + j(10 * Math.sqrt(S)), 0, hull.long), [x, z] = place(a, m.side * (hull.half(a) + 1)); fx.emit('mist', x, waveHeight(x, z, this.time) + 0.8, z, cos * m.side * 1.5 + sin * q.v * 0.4, (2 + 4 * Math.random()) * Math.sqrt(k), sin * m.side * 1.5 - cos * q.v * 0.4, 1 + Math.random() * 1.6, 1.1 + Math.random() * 0.9, 1.7, 0.24); }
      return m.t < T;
    });
  }
  // ---- the destroyer's weapons ----
  // Its torpedo rocket: a hatch opens, fire comes up out of the deck and smoke rolls over it
  warRocket(e) {
    const o = this.objects.get('q' + e.i), fx = this.effects, r = (k) => (Math.random() - 0.5) * k; o?.userData.launch?.(e.n);
    lights(this, e.x, 12, e.z, [0, 1, 0], 0.45); this.fireballs.ball(e.x, 10, e.z, { size: 9, tall: 1.1, life: 6, heat: 0.1, dark: 0.1, torn: 1.45, thick: 0.6, rise: 1, quick: 2.4 }); // smoke piles up over the hatch
    for (let i = 0; i < 46; i++) { const a = Math.random() * 6.283, v = 4 + Math.random() * 15; fx.emit('mist', e.x + r(2), 9.5 + Math.random() * 2, e.z + r(2), Math.cos(a) * v, Math.random() * 3, Math.sin(a) * v, 1.3 + Math.random() * 2, 2.5 + Math.random() * 3.5, 2.4, 0.4); }
  }
  warTube(e) { const o = this.objects.get('q' + e.i); if (!o?.userData.tubes) return; o.userData.tubes(e.sd); const p = o.localToWorld(new THREE.Vector3(e.sd * 10, 8.6, 29)); for (let i = 0; i < 16; i++) this.effects.emit('smoke', p.x, p.y, p.z, Math.cos(o.rotation.y) * e.sd * 6 * Math.random(), 1 + Math.random(), -Math.sin(o.rotation.y) * e.sd * 6 * Math.random(), 0.7, 1.6, 2, 0.4); }
  warGun(e) {
    const d = Math.hypot(e.tx - e.x, e.tz - e.z) || 1, up = Math.atan2(4.9 * e.t - e.y / e.t, d / e.t), gun = this.objects.get('q' + e.i)?.userData, at = gun?.muzzle?.(new THREE.Vector3(), up) ?? e; // from the barrel itself, wherever the waves have put it
    gun?.fire?.(); this.tracers.blast(at, (e.tx - e.x) / d, Math.sin(up), (e.tz - e.z) / d); this.tracers.shell(at, { x: e.tx, z: e.tz }, e.t);
  }
  warShell(e) {
    let y = e.y ?? 0; if (e.h) { y = 8; for (const [k, o] of this.objects) if ((k === 'me' || k[0] === 's') && Math.hypot(o.position.x - e.x, o.position.z - e.z) < 90) y = Math.max(0.3, o.position.y + 4); } // on the deck of a ship, or on the back of a submarine
    this.tracers.lands(e.x, y, e.z, e.h ? 'hit' : e.y !== undefined ? 'land' : 'sea');
  }
  // One of its close-in guns: a stream of tracer that follows the missile
  warGuard(e) { this.streams.push({ i: e.i, n: e.n, m: e.m, st: e.st, at: new THREE.Vector3(e.x, e.y, e.z), v: null, t: 0, hold: {} }); }
  // Ten rockets against a torpedo: the launcher swings round, they leave one after the other and come down spread out
  warSalvo(e) { this.volleys.push({ ...e, t: 0, gone: 0, shots: Array.from({ length: 10 }, (_, k) => ({ t0: SALVO.ready - 0.25 + k * 0.075, dx: (Math.random() - 0.5) * 44, dz: (Math.random() - 0.5) * 44 })) }); }
  // The decoy it tows, and the noisemakers it has thrown into the sea
  drawBait(b, dt, seen) {
    const fx = this.effects, r = (k) => (Math.random() - 0.5) * k; if (b.tw) {
      const o = this.place('n' + b.i, createTowed, b, seen), ship = this.objects.get('q' + b.q); if (ship) { ship.updateWorldMatrix(true, false); o.userData.haul((this.tmp14 ??= new THREE.Vector3()).set(0, 4.72, 79.5).applyMatrix4(ship.matrixWorld)); }
      for (let n = dt * 16; Math.random() < n; n--) fx.emit('bubble', b.x - Math.sin(b.h) * 2 + r(0.5), b.y + r(0.5), b.z + Math.cos(b.h) * 2 + r(0.5), r(0.6), 0.5, r(0.6), 0.06 + Math.random() * 0.16, 1.6, 0.4, 0.55); return;
    }
    const o = this.place('n' + b.i, createBait, b, seen); o.userData.fill(dt, b.fl); if (b.fl) { o.userData.can.rotation.set(this.time * 7 + b.i, 0, 0); return; }
    o.userData.can.rotation.set(Math.sin(this.time * 1.7 + b.i) * 0.12, this.time * 0.5, Math.sin(this.time * 1.3 + b.i) * 0.12); // it hisses, and the bubbles climb
    for (let n = dt * 85; Math.random() < n; n--) fx.emit('bubble', b.x + r(0.6), b.y - 0.4 + r(0.4), b.z + r(0.6), r(3.2), 1.5 + Math.random() * 2, r(3.2), 0.12 + Math.random() * 0.4, 2.5 + Math.random() * 2, 0.7, 0.7);
    if (this.camera.position.y > -20) for (let n = dt * 9; Math.random() < n; n--) fx.emit('foam', b.x + r(7), 0.3, b.z + r(7), r(1), 0, r(1), 1 + Math.random() * 1.6, 3.5, 1.4, 0.32);
  }
  // The gun in a submarine's deck fires a burst: along its barrels, wherever they point by then
  deckGun(e) { this.decks.push({ own: e.own, m: e.m, at: new THREE.Vector3(e.x, e.y, e.z), t: 0, hold: {} }); }
  drawFire(dt, flying) {
    this.decks = this.decks.filter((s) => {
      const u = this.objects.get(s.own)?.userData, pod = u?.turret?.(), p = (this.tmp19 ??= new THREE.Vector3()), d = (this.tmp20 ??= new THREE.Vector3()), m = flying?.find((o) => o.i === s.m);
      if (s.cell !== undefined) { // the motor of a missile lights in its cell: a long blast out of the back, and a shorter one after it out of the front
        const k = 1 - s.t / 0.3; s.t += dt; if (k <= 0 || !pod?.tail || !pod.mouth(s.cell, p, d)) return false; if (k > 0.55) this.tracers.tongue(p, d.x, d.y, d.z, 3.6, 0.13, k); pod.tail(s.cell, p); this.tracers.tongue(p, -d.x, -d.y, -d.z, 10, 0.3, Math.sqrt(k)); return true;
      }
      if (!pod?.body?.userData.fire || !pod.mouth(0, p, d)) return false; if (m) s.at.set(m.x, m.y, m.z);
      s.t += dt; pod.body.userData.fire(); this.tracers.fire('ciws', p, d.multiplyScalar(Math.max(60, p.distanceTo(s.at))).add(p), { dt, hold: s.hold }); return s.t < 0.95;
    });
    flyVolleys(this, dt); this.step = dt; this.drawBursts();
    this.streams = this.streams.filter((s) => {
      s.t += dt; const m = flying?.find((o) => o.i === s.m); if (m) { if (dt > 0 && s.seen) { const v = (this.tmp18 ??= new THREE.Vector3()).set(m.x, m.y, m.z).sub(s.at).divideScalar(dt).clampLength(0, 500); if (s.v) s.v.lerp(v, Math.min(1, dt * 9)); else s.v = v.clone(); } s.seen = true; s.at.set(m.x, m.y, m.z); } else if (s.t > 0.4 && !s.st) return false;
      const own = this.objects.get('q' + s.i)?.userData, from = own?.guard ? own.guard(s.at, s.n) : own?.aim?.(`ciws${s.n + 1}`, s.at); if (!from) return false; if (s.t < 0.25) return true; own.firing?.(s.n); // swinging round. A carrier has three
      const to = (this.tmp12 ??= new THREE.Vector3()).copy(s.at); if (s.v) for (let k = 0; k < 2; k++) to.copy(s.at).addScaledVector(s.v, from.distanceTo(to) / GUNS.ciws.speed); // ahead of the missile, where it will be
      this.tracers.fire('ciws', from, to, { dt, hold: s.hold });
      return s.t < 1.2;
    });
  }
  // Containers adrift: thrown there by a blast, or (`below`) come loose under water, from where they float up one by one
  overboard(x, z, count, spread, below = false) {
    for (let i = 0; i < count; i++) { const o = createContainer(), a = Math.random() * 6.28, d = 20 + Math.random() * spread; this.scene.add(o); this.flotsam.push({ o, x: x + Math.sin(a) * d, z: z + Math.cos(a) * d, y: below ? -26 - Math.random() * 34 : 12 + Math.random() * 10, vy: 6 * Math.random(), up: below, a: Math.random() * 6.28, b: Math.random() * 6, t: 0, life: 70 + Math.random() * 60, low: 0.4 + Math.random() * 0.9 }); }
    while (this.flotsam.length > 36) this.scene.remove(this.flotsam.shift().o);
  }
  float(dt) {
    this.flotsam = this.flotsam.filter((b) => {
      b.t += dt;
      if (b.up) { b.y += (2.4 + b.vy * 0.4) * dt; b.o.rotation.set(Math.sin(b.t * 0.5 + b.b) * 0.7, b.a + b.t * 0.1, Math.sin(b.t * 0.4 + b.a) * 0.6); if (b.y > -5 && !b.boil) { b.boil = true; this.effects.foamPatch(b.x, b.z, 5, 8); } if (b.y >= waveHeight(b.x, b.z, this.time) * 0.8 - b.low) { b.up = false; b.soft = b.t; b.a += b.t * 0.09; b.was = [b.o.rotation.x, b.o.rotation.z]; this.effects.foamPatch(b.x, b.z, 4, 6); } }
      else if (b.y > 0 && !b.wet) { b.vy -= 9.8 * dt; b.y += b.vy * dt; b.o.rotation.set(b.b + b.t * 2, b.a, b.t * 1.4); if (b.y <= 0) { b.wet = true; this.effects.splash(b.x, b.z, 0.1); const half = (v) => v - Math.PI * Math.round(v / Math.PI); b.soft = b.t; b.was = [half(b.o.rotation.x), half(b.o.rotation.z)]; } }
      else { b.wet = true; const gone = Math.max(0, b.t - b.life); b.y = waveHeight(b.x, b.z, this.time) * 0.8 - b.low - gone * 0.4; b.x += 0.3 * dt; b.o.rotation.set(Math.sin(this.time * 0.7 + b.a) * 0.12, b.a + b.t * 0.01, Math.sin(this.time * 0.9 + b.b) * 0.14 + 0.1); if (b.was) { const k = Math.exp(-(b.t - b.soft) * 1.2); b.o.rotation.x += (b.was[0] - b.o.rotation.x) * k; b.o.rotation.z += (b.was[1] - b.o.rotation.z) * k; if (k < 0.01) b.was = null; } if (gone > 60) { this.scene.remove(b.o); return false; } }
      if (b.up || b.wet) { // none lies in another, or in the side of a ship
        for (const c of this.flotsam) if (c !== b && Math.abs(c.y - b.y) < 4) { const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz) || 1; if (d < 12) { b.x += (dx / d) * dt * 1.5; b.z += (dz / d) * dt * 1.5; } }
        for (const o of this.objects.values()) { const q = o.userData.now; if (!q || q.y < -25) continue; const dx = b.x - q.x, dz = b.z - q.z, sn = Math.sin(q.h), cs = Math.cos(q.h), across = dx * cs + dz * sn, along = dx * sn - dz * cs, side = across < 0 ? -1 : 1; if (Math.abs(along) < 104 * (o.userData.long ?? 1) && Math.abs(across) < 22 * (o.userData.wide ?? 1)) { b.x += side * cs * dt * 5; b.z += side * sn * dt * 5; } }
      }
      b.o.position.set(b.x, b.y, b.z); return true;
    });
  }
  // The sonar pulse of a whale: a ring through the water
  whalePulse(e) { this.effects.ping(e.x, e.y, e.z, 'whale', 520); }
  // A whale breathes out, and falls back into the sea after a jump
  spout(e) { const o = this.objects.get('q' + e.i); blow(this.effects, o?.userData.blowhole ? o.userData.blowhole(new THREE.Vector3()) : { x: e.x, y: 0.6, z: e.z }); }
  slap(e) { crash(this.effects, e.x, e.z, e.h ?? 0); }

  // The towed array, out of the tube on the outer edge of the starboard tail fin. Cut loose, it sinks away
  tow(key, o, e, seen, dt) {
    if (!(e.ar > 0)) return;
    const k = 'w' + key; let line = this.objects.get(k);
    if (!line) { line = createArray(); this.objects.set(k, line); this.scene.add(line); }
    seen.add(k); line.userData.out = e.ar; o.updateMatrixWorld();
    const from = (this.tmp8 ??= new THREE.Vector3()).set(...ARRAY_PORT).applyMatrix4(o.matrixWorld), back = (this.tmp9 ??= new THREE.Vector3()).set(0, 0, 1).transformDirection(o.matrixWorld);
    line.userData.follow(from, back, e.ar, e.v ?? 0, dt, this.floorAt ??= (x, z) => this.terrain.heightAt(x, z));
  }

  // Air, oil and smoke coming out of the holes
  leak(o, e, dt) {
    if (!e.sc?.length) return;
    o.updateMatrixWorld();
    const p = (this.tmp3 ??= new THREE.Vector3()), j = (k) => (Math.random() - 0.5) * k;
    for (const [z, a, r] of e.sc) {
      for (let n = dt * (e.hull < 40 ? 45 : 26); Math.random() < n; n--) {
        hullPoint(z + j(r), a, -0.6, p).applyMatrix4(o.matrixWorld);
        if (p.y < -0.5) this.effects.emit('bubble', p.x + j(1.5), p.y, p.z + j(1.5), j(2.5), 2 + Math.random() * 2, j(2.5), 0.06 + Math.random() ** 3 * 0.45, 3 + Math.random() * 2, 0.4, 0.85);
        else if (Math.random() < 0.75) this.effects.emit('smoke', p.x + j(1.2), p.y + 0.4, p.z + j(1.2), j(1.4), 1.2 + Math.random() * 1.6, j(1.4), 0.5 + Math.random() * 0.8, 3 + Math.random() * 3, 3.5, 0.07 + Math.random() * 0.1); // many thin wisps that run together, not a few round puffs
      }
    }
  }

  // Bits of plating blown off, drifting down
  scrapsFrom(o, [z, a, r]) {
    o.updateMatrixWorld();
    const p = hullPoint(z, a, 1).applyMatrix4(o.matrixWorld), out = hullPoint(z, a, 12).applyMatrix4(o.matrixWorld).sub(p).normalize();
    this.scatter(p, 16, p.y > 0 ? 0.75 + r * 0.07 : 1.4 + r * 0.2, out, 16); // bits of plate a metre or so across, not whole pieces of the hull
  }
  // Pieces torn off a ship, falling and sinking
  shipDebris() { return (this.torn ??= createShipDebris(this.scene, this.effects, (x, z, s) => { this.effects.splash(x, z, s); this.onSplash?.(new THREE.Vector3(x, 0, z), Math.min(1, 0.2 + s)); })); }
  // What happens on board an aircraft carrier (carrierfx.js). True when it was one of those events
  // Something that goes off aboard a ship that is going down happens where that part of her is drawn, not where it would be on a whole one. Nothing when the sea has it already
  aboard(e) {
    if (e.k !== 'deck' && !['deckLoss', 'overside', 'shipFuse', 'shipBang'].includes(e.e)) return e;
    for (const o of this.objects.values()) {
      const q = o.userData.now; if (!q?.lo || !o.userData.partAt || (e.i !== undefined && e.i !== q.i)) continue;
      const at = new THREE.Vector3(e.x, e.y, e.z).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(q.x, q.y, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(q.p ?? 0, -q.h, -(q.r ?? 0), 'YXZ')), new THREE.Vector3(1, 1, 1)).invert());
      if (Math.abs(at.z) > 100 * o.userData.long || Math.abs(at.x) > 26 * o.userData.wide || Math.abs(at.y - 14) > 24) continue;
      o.updateMatrixWorld(); const p = at.clone().applyMatrix4(o.userData.partAt(at.z).matrixWorld); if (p.y > 0.5 && e.e !== 'overside') return { ...e, x: p.x, y: p.y, z: p.z, at };
      if (p.y > -12) this.effects.splash(p.x, p.z, 0.35); return null;
    }
    return e;
  }
  carrierEvent(e) { return (this.carrierFx ??= createCarrierFx(this)).on(e); }
  get few() { return { low: 0.35, medium: 0.7, high: 1 }[this.quality] ?? 0.7; } // how many particles a large effect may use
  scatter(p, count, size, out, speed) {
    const j = (k) => (Math.random() - 0.5) * k;
    for (let i = 0; i < count; i++) {
      const o = createScrap();
      o.scale.set(size * (0.3 + Math.random()), size * (0.3 + Math.random()), size * 0.7);
      this.scraps.push({ o, x: p.x + j(3), y: p.y + j(3), z: p.z + j(3), vx: (out?.x ?? 0) * speed * Math.random() + j(speed), vy: (out?.y ?? 0) * speed * Math.random() + j(speed), vz: (out?.z ?? 0) * speed * Math.random() + j(speed), a: j(6), b: j(6), t: 0 });
    }
  }
  drift(dt) {
    this.scraps = this.scraps.filter((b) => {
      b.t += dt;
      const water = b.y < 0, drag = Math.exp(-dt * (water ? 1.6 : 0.1));
      b.vx *= drag; b.vz *= drag; b.vy = water ? -2.6 + (b.vy + 2.6) * drag : b.vy - 9.8 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.vy < 0 && b.y > 8 && b.y < 26) for (const c of this.carriers ?? []) { // it comes down on a flight deck: it bounces, slides and lies there
        const p = (this.tmp13 ??= new THREE.Vector3()).set(b.x, b.y, b.z).applyMatrix4((this.tmpM ??= new THREE.Matrix4()).copy(c.o.matrixWorld).invert()); if (p.y > DECK + 0.15 || p.y < DECK - 2.5 || Math.abs(p.z) > 158 || Math.abs(p.x) > (c.o.userData.wideAt?.(p.z, DECK - 1, Math.sign(p.x) || 1) ?? 0)) continue;
        const vx = Math.sin(c.q.h) * c.q.v, vz = -Math.cos(c.q.h) * c.q.v, k = b.vy < -3 ? 0.55 : Math.exp(-dt * 5); b.vy = b.vy < -3 ? b.vy * -0.24 : 0; b.vx = vx + (b.vx - vx) * k; b.vz = vz + (b.vz - vz) * k; if (!b.vy) { b.lies = true; b.a = 0.12; } p.y = DECK + 0.16; p.applyMatrix4(c.o.matrixWorld); b.y = p.y;
      }
      b.o.position.set(b.x, b.y, b.z); if (!b.lies) b.o.rotation.set(b.a * (1 + b.t * 0.5), b.b * (1 + b.t * 0.35), b.a);
      b.o.visible = b.o.position.distanceTo(this.camera.position) > 8 + b.o.scale.x * 2; // never a sheet of black across the lens
      if (b.burn && b.t < b.burn) { // a burning piece leaves fire and black smoke behind it until the sea puts it out
        if (water) { b.burn = 0; this.effects.burst('spray', 26, b.x, 0.4, b.z, 3, 0.8, 1.4, { up: 9, growth: 1, alpha: 0.6 }); this.effects.foamPatch(b.x, b.z, 2.5, 5); }
        else { const v = Math.hypot(b.vx, b.vy, b.vz) || 1; this.plumes.lay(b, b.x, b.y, b.z, b.vx / v, b.vy / v, b.vz / v, 'wreck', Math.min(1, (b.burn - b.t) * 0.7, Math.max(0, b.t - 0.12) * 1.6)); b.next = (b.next ?? 0) - dt; if (b.next < 0) { b.next = 0.045; this.blaze.lick({ x: b.x, y: b.y, z: b.z, vx: b.vx * 0.75, vy: b.vy * 0.75, vz: b.vz * 0.75, dir: [-b.vx, -b.vy + 3, -b.vz], high: 1.4 + v * 0.07, wide: 0.9, life: 0.32 }); } }
      }
      if (Math.random() < dt * 9 && water) { const j = () => Math.random() - 0.5; this.effects.emit('bubble', b.x + j(), b.y + j(), b.z + j(), j(), 1.5 + Math.random() * 2, j(), 0.05 + Math.random() ** 3 * 0.16, 2.5, 0.3, 0.9); } // fine ones, which rise from it
      if (b.t < 22 && b.y > this.terrain.heightAt(b.x, b.z)) return true;
      return false;
    });
    (this.scrapHeap ??= createScrapHeap(this.scene)).fill(this.scraps);
  }

  // The sea crushes the hull: it buckles, folds in within a third of a second, rebounds as a shock
  // and a cloud of bubbles, and what is left falls away in two pieces.
  implode(key, e) {
    this.gone.add(key);
    this.wrecks.push({ o: null, e: { h: 0, p: 0, r: 0, v: 0, ...e }, t: 0, crush: true });
  }
  crushStep(w, dt) {
    const e = w.e, fx = this.effects, before = w.t;
    const at0 = e.fz ?? -4; if (!w.o && e.fz !== undefined) e.cut = Math.min(38, Math.max(-38, e.fz));
    const BUCKLE = 0.55, FOLD = 0.32, at = (t) => before < t && w.t + dt >= t;
    w.t += dt;
    if (!w.o) { w.o = createSubmarine(); w.o.userData.hurt(e.sc, e.dt, e.xp); this.scene.add(w.o); for (const s of [1, -1]) w.o.userData.askEnd?.(e.cut ?? -5, s); }
    const k = Math.min(1, Math.max(0, (w.t - BUCKLE) / FOLD));
    w.o.position.set(e.x + (k ? 0 : (Math.random() - 0.5) * 0.35), e.y + (k ? 0 : (Math.random() - 0.5) * 0.35), e.z);
    w.o.rotation.set(e.p, -e.h, -e.r);
    w.o.userData.fold?.(at0, 55); w.o.userData.crush(0.1 * Math.min(1, w.t / BUCKLE) + 0.9 * k ** 2.2);
    const dx = Math.sin(e.h) * Math.cos(e.p), dy = Math.sin(e.p), dz = -Math.cos(e.h) * Math.cos(e.p);
    const line = (n, fn) => { for (let i = 0; i < n; i++) { const s = (Math.random() - 0.5) * 96; fn(e.x + dx * s, e.y + dy * s, e.z + dz * s); } };
    const ball = () => { const a = Math.random() * 6.28, b = Math.acos(Math.random() * 2 - 1); return [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; };
    if (at(dt / 2)) line(150, (x, y, z) => { const [i, j, l] = ball(); fx.emit('bubble', x + i * 6, y + j * 6, z + l * 6, i * 5, j * 5, l * 5, 0.9, 1.4, 0.6, 0.8); }); // seams letting go
    if (at(BUCKLE)) line(420, (x, y, z) => { const [i, j, l] = ball(), d = 16 + Math.random() * 14; fx.emit('trail', x + i * d, y + j * d, z + l * d, -i * d * 2.1, -j * d * 2.1, -l * d * 2.1, 0.8, 0.5, 0.2, 0.8); }); // water rushing in
    if (at(BUCKLE + FOLD)) { // the last air is squeezed white hot, then everything springs back out
      fx.implosion(e.x, e.y, e.z, line, ball);
      this.shakeFrom(e, 3.2);
      this.scatter(e, 34, 3.4, null, 46);
      const stern = createSubmarine();
      stern.userData.hurt(e.sc, e.dt, e.xp);
      for (const [o, from, to] of [[w.o, -99, e.cut ?? -5], [stern, e.cut ?? -5, 99]]) { o.userData.fold?.(at0, 55); o.userData.crush(1); o.userData.slice(from, to); }
      this.scene.add(stern);
      this.wrecks.push({ o: stern, e: { ...e, sink: 9, spin: 0.16, drift: -9 }, t: 0.01 });
      Object.assign(e, { sink: 11, spin: -0.2, drift: 7 });
      w.t = 0.01; w.crush = false;
    }
  }
  shakeFrom(p, amount) { this.fish?.scare(p, amount); this.shake = Math.max(this.shake, amount * Math.max(0, 1 - this.camera.position.distanceTo(p) / 1400)); }

  subWake(o, e, dt) {
    const fx = this.effects, f = Math.abs(e.v) / SUB.vmax, sin = Math.sin(e.h), cos = Math.cos(e.h);
    const back = (d, side, up) => [e.x - sin * d + cos * side, e.y + up - Math.sin(e.p) * d, e.z + cos * d + sin * side];
    const every = (rate, fn) => { o.userData.trail += rate * dt; while (o.userData.trail >= 1) { o.userData.trail -= 1; fn(); } };
    if (e.dvt > 0 && e.vy !== 0) for (let n = dt * (e.y < -120 ? 160 : 420); Math.random() < n; n--) { // air driven out of the vents along the back as the tanks fill
      const d = [-36, -22, 20, 33][Math.floor(Math.random() * 4)] + Math.random() * 2, side = Math.random() < 0.5 ? 1 : -1, [x, y, z] = back(d, side * 2.6, d > 18 && d < 30 ? 5.6 : 5), r = () => Math.random() - 0.5;
      if (y > 0) { fx.emit('spray', x, y, z, cos * side * (1 + Math.random() * 3) + r() * 2, 6 + Math.random() * 13, sin * side * (1 + Math.random() * 3) + r() * 2, 0.4 + Math.random() * 1.1, 0.9 + Math.random() * 1.1, 2.2, 0.4); if (Math.random() < 0.12) fx.emit('mist', x, y + 1, z, cos * side * 2, 6 + Math.random() * 8, sin * side * 2, 1 + Math.random() * 1.4, 1.2 + Math.random(), 2, 0.3); }
      else fx.emit('bubble', x, y, z, cos * side * (2 + Math.random() * 3) + r() * 2, 4 + Math.random() * 7, sin * side * (2 + Math.random() * 3) + r() * 2, 0.4 + Math.random() * 1.3, 2 + Math.random() * 3, 0.8, 0.7);
    }
    if (e.y < -8 || f <= 0.12) { // at the surface it draws a wake (subsea.js)
      const rate = (e.cav ? 130 : 26 * f * f) + (e.bt > 0 ? 260 : 0) + (e.fl > 0 ? 70 : 0);
      every(rate, () => {
        const blow = e.bt > 0 && Math.random() < 0.65, leak = !blow && e.fl > 0 && Math.random() < 0.6;
        const [x, y, z] = blow ? back(-40 + Math.random() * 80, (Math.random() - 0.5) * 11, -3) : leak ? back(8 + Math.random() * 10, 5, 1) : back(54, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
        fx.emit('bubble', x, y, z, (Math.random() - 0.5) * 3 - sin * 2, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3 + cos * 2, (blow ? 1.6 : 0.6) * (0.5 + Math.random()), 2 + Math.random() * 3, 0.5, 0.6);
      });
    }
  }

  // A ballistic missile. f: 0 rising under water, 1 clear of the sea, 2 first stage burning, 3 the second stage and the front, which later comes down alone. The others are in missileflight.js
  drawMissile(m, dt, seen) {
    if (m.hy) { flyHyper(this, m, dt, seen); return; }
    if (!m.b) { flyMissile(this, m, dt, seen); return; }
    const o = this.place('m' + m.i, () => createIcbm(m.dp ? 'deep' : 'regular'), m, seen), u = o.userData, fx = this.effects;
    const first = u.stage === undefined, cp = Math.cos(m.p), dx = Math.sin(m.h) * cp, dy = Math.sin(m.p), dz = -Math.cos(m.h) * cp;
    if (first) { u.stage = m.f; u.last = { x: m.x, y: m.y, z: m.z }; if (m.f === 0) fx.silo(m.x, m.y + 5.5, m.z); }
    if (m.f !== u.stage) {
      if (m.f === 2) { fx.ignite(m.x, m.y, m.z, true); this.onIgnite?.(m); }
      u.stage = m.f;
    }
    const spent = u.animate?.(dt, m.f, dy), v = Math.min(120, u.last ? Math.hypot(m.x - u.last.x, m.y - u.last.y, m.z - u.last.z) / Math.max(dt, 0.001) : 0); if (dt > 0) u.v = u.v === undefined ? v : u.v + (Math.min(420, Math.hypot(m.x - u.last.x, m.y - u.last.y, m.z - u.last.z) / dt) - u.v) * Math.min(1, dt * 12);
    if (spent && !first && m.f === 3) { const b = STAGE_AT[spent], k = u.v - 8, cut = spent === 'first' ? 0.1 : -2.05; cutFree(fx, m.x - dx * cut, m.y - dy * cut, m.z - dz * cut, { x: dx, y: dy, z: dz }, u.v, spent === 'first'); this.debris.push({ big: spent === 'first', size: 1, o: this.scene.add(createStage(m.dp ? 'deep' : 'regular', spent)).children.at(-1), x: m.x - dx * b - dx * k * dt, y: m.y - dy * b - dy * k * dt, z: m.z - dz * b - dz * k * dt, vx: dx * k, vy: dy * k, vz: dz * k, h: m.h, p: m.p, t: 0, slow: true, pull: spent === 'first' ? 12 : 38, wash: spent === 'first' ? [dx, dy, dz] : null }); }
    // Lay the trail along the path flown since the last frame, however long that frame was
    const q = u.last, len = Math.min(120, Math.hypot(m.x - q.x, m.y - q.y, m.z - q.z)), j = (k) => (Math.random() - 0.5) * k;
    const gap = m.f === 0 ? 0.24 : m.f === 4 ? 0.16 : m.f === 2 ? 1.1 : m.f === 3 ? (u.burning ? 1.6 : 1.2) : 1e9;
    u.trail += len / gap;
    const n = Math.min(260, Math.floor(u.trail));
    u.trail -= Math.floor(u.trail);
    for (let i = 0; i < n; i++) {
      const k = (i + Math.random()) / n, back = m.f === 2 ? 24 : m.f === 0 ? 9 : u.burning ? 14 * u.thrust + 3 : 5;
      const x = q.x + (m.x - q.x) * k - dx * back, y = q.y + (m.y - q.y) * k - dy * back, z = q.z + (m.z - q.z) * k - dz * back;
      if (m.f === 2) { // a thick column of smoke that hangs in the sky
        if (y > 0) fx.emit('smoke', x, y, z, j(8) - dx * 14, j(8) - dy * 14, j(8) - dz * 14, 3.4 + Math.random() * 4.4, 15 + Math.random() * 10, 3.6, 0.62);
      } else if (m.f === 3) {
        if (u.burning) fx.emit('smoke', x, y, z, j(5) - dx * 10, j(5) - dy * 10, j(5) - dz * 10, 1.8 + Math.random() * 2.2, 7 + Math.random() * 5, 3, 0.4);
        else if (dy < -0.2) fx.emit('smoke', x, y, z, j(0.8), j(0.8), j(0.8), 0.7 + Math.random() * 0.5, 4 + Math.random() * 3, 2.6, 0.34); // a thin white line on the way down
      } else fx.emit('bubble', x + j(3), y + j(3), z + j(3), j(5), 2, j(5), 0.7 + Math.random() * 1.3, 2.5, 0.6, 0.7);
    }
    if (m.f === 1) for (let i = dt * 160; Math.random() < i; i--) fx.emit('spray', m.x + j(1.5), m.y - 4 + j(8), m.z + j(1.5), j(3), 2, j(3), 0.7, 1.4, 0.8, 0.5); // water streaming off
    Object.assign(q, { x: m.x, y: m.y, z: m.z });
    if (m.f === 2 || u.burning) { this.rocket.position.set(m.x - dx * 8, m.y - dy * 8, m.z - dz * 8); this.rocketOn = 0.45 * (u.thrust ?? 1); }
    if (u.lit) { // the second motor catches, and its first breath blows back over the stage it has just left
      fx.flash(m.x - dx * 4, m.y - dy * 4, m.z - dz * 4, 5000, 0.35, 0xffc890);
      for (let i = 0; i < 80; i++) { const w = u.v - 20 - Math.random() * 45; fx.emit('smoke', m.x - dx * 3, m.y - dy * 3, m.z - dz * 3, dx * w + j(26), dy * w + j(26), dz * w + j(26), 0.7 + Math.random() * 1.2, 1.6 + Math.random() * 1.6, 3.4, 0.4); }
    }
  }

  // nd: 1 before its rocket lights, 2 running in its bubble
  drawNeedle(t, dt, seen) {
    const o = this.place('t' + t.i, createNeedle, t, seen), u = o.userData, fx = this.effects, lit = t.nd === 2, cp = Math.cos(t.p), dx = Math.sin(t.h) * cp, dy = Math.sin(t.p), dz = -Math.cos(t.h) * cp;
    u.animate(dt, lit); if (SIZES) o.scale.setScalar(SIZES.needle);
    const q = (u.last ??= { x: t.x, y: t.y, z: t.z }), len = Math.min(60, Math.hypot(t.x - q.x, t.y - q.y, t.z - q.z)), j = (k) => (Math.random() - 0.5) * k;
    const free = mouth(fx, u, dt, t, dx, dy, dz, 3.1); if (!free) { Object.assign(q, { x: t.x, y: t.y, z: t.z }); return; } u.trail += len * (lit ? 5 : 1.2); const n = Math.min(160, Math.floor(u.trail)); u.trail -= Math.floor(u.trail);
    for (let i = 0; i < n; i++) { // a white column of gas that hangs in the water and slowly rises
      const k = (i + Math.random()) / n, back = lit ? 1.5 : Math.min(free, 5), x = q.x + (t.x - q.x) * k - dx * back, y = q.y + (t.y - q.y) * k - dy * back, z = q.z + (t.z - q.z) * k - dz * back, w = lit ? 1.5 : 0.5;
      if (y > -0.5) continue;
      if (lit && i % 9 === 0) fx.emit('cloud', x + j(0.8), y + j(0.8), z + j(0.8), j(2) + dx * 6, j(2) + dy * 6, j(2) + dz * 6, 1.4, 2.6, 1.5, 0.3);
      else fx.emit('bubble', x + j(w), y + j(w), z + j(w), j(3) + dx * (lit ? 14 : 0), j(3) + dy * (lit ? 14 : 0), j(3) + dz * (lit ? 14 : 0), 0.4 + Math.random() * 0.9, 1.6 + Math.random() * 1.6, 0.8, 0.65);
    }
    Object.assign(q, { x: t.x, y: t.y, z: t.z });
    if (lit && !this.rocketOn) { this.rocket.position.set(t.x - dx * 8, t.y - dy * 8, t.z - dz * 8); this.rocketOn = 0.35; }
  }

  // nk: 1 while its warhead is asleep, 2 awake. A slow, heavy thing: a pale rope of warm water hangs where it has been, with bubbles wound round it by its screw
  drawNukeTorp(t, dt, seen) {
    const o = this.place('t' + t.i, createNukeTorp, t, seen), u = o.userData, fx = this.effects, cp = Math.cos(t.p), sin = Math.sin(t.h), cos = Math.cos(t.h), dx = sin * cp, dy = Math.sin(t.p), dz = -cos * cp;
    u.animate(dt, t.nk === 2); if (SIZES) o.scale.setScalar(SIZES.nuketorp);
    const q = (u.last ??= { x: t.x, y: t.y, z: t.z, turn: 0, far: 0 }), len = Math.min(40, Math.hypot(t.x - q.x, t.y - q.y, t.z - q.z)), j = (k) => (Math.random() - 0.5) * k, ux = -sin * dy, uy = cp, uz = cos * dy; // u: up across its body, (cos, 0, sin): to its right
    const free = mouth(fx, u, dt, t, dx, dy, dz, 3.1); if (!free) { Object.assign(q, { x: t.x, y: t.y, z: t.z }); return; } // still in its tube: what it stirs up there stays there
    u.trail += len * 13; const n = Math.min(260, Math.floor(u.trail)); u.trail -= Math.floor(u.trail);
    for (let i = 0; i < n; i++) {
      const k = (i + Math.random()) / n, core = i % 3 === 0, a = q.turn + k * len * 1.5, arm = core ? Math.random() * 6.283 : (i & 1 ? 0 : Math.PI) + a + j(0.5), c = Math.cos(arm), s = Math.sin(arm), r = core ? 0.4 * Math.random() : 0.42, back = 5.6, x = q.x + (t.x - q.x) * k - dx * back, y = q.y + (t.y - q.y) * k - dy * back, z = q.z + (t.z - q.z) * k - dz * back; if (y > -0.6) continue;
      const ox = cos * c + ux * s, oy = uy * s, oz = sin * c + uz * s; // thrown off in two threads that wind round each other and slowly spread
      fx.emit('bubble', x + ox * r, y + oy * r, z + oz * r, ox * 0.5 - dx * 1.5 + j(0.5), oy * 0.5 + 0.12 + j(0.5), oz * 0.5 - dz * 1.5 + j(0.5), 0.1 + Math.random() ** 3 * 0.42, 2.5 + Math.random() * 4, 0.5, core ? 0.4 : 0.6);
    }
    q.turn += len * 1.5; q.far += len;
    for (; q.far > 0.45; q.far -= 0.45) if (t.y < -3) { const b = 5.4 + q.far; fx.emit('cloud', t.x - dx * b + j(0.4), t.y - dy * b + j(0.4), t.z - dz * b + j(0.4), j(0.5), 0.15, j(0.5), 0.7 + Math.random() * 0.5, 3 + Math.random() * 3, 0.7, 0.07); }
    for (let i = Math.min(40, dt * 420) + Math.random(); i >= 1; i--) { const a = Math.random() * 6.283, r = 0.5 * Math.random() ** 0.5, b = 4.9 + Math.random() * 0.9, w = 9 + Math.random() * 9, c = Math.cos(a) * r, s = Math.sin(a) * r; if (t.y < -1) fx.emit('bubble', t.x - dx * b + cos * c + ux * s, t.y - dy * b + uy * s, t.z - dz * b + sin * c + uz * s, dx * w + j(1.2), dy * w + j(1.2), dz * w + j(1.2), 0.09 + Math.random() * 0.2, 0.35 + Math.random() * 0.75, 0.9, 0.6); } // the white wash right behind its duct: lasts a moment, and joins it to the long trail
    if (u.age < 1.5) for (let i = dt * 260 * (LANE ? 1.2 : 1) * (1.5 - u.age); Math.random() < i; i--) { const b = Math.min(free, 5 * Math.random() ** 0.5 - (u.age > 0.3 ? 0 : 4)), a = Math.random() * 6.283, r = 0.55 + Math.random() * 0.35; fx.emit('bubble', t.x - dx * b + cos * Math.cos(a) * r, t.y - dy * b + Math.sin(a) * r, t.z - dz * b + sin * Math.cos(a) * r, dx * 5 + j(3), 1 + j(2), dz * 5 + j(3), 0.25 + Math.random() * 0.8, 1.8 + Math.random() * 2, 0.9, 0.65); } // the air and water that threw it out of its tube come off it
    if (u.shed) { u.shed = false; fx.burst('bubble', 70, t.x + dx * 5, t.y + dy * 5, t.z + dz * 5, 5, 0.3, 2, { up: 2, alpha: 0.7, spread: 0.8 }); } // the cap comes off its nose
    Object.assign(q, { x: t.x, y: t.y, z: t.z });
  }

  // One canister leaves the launcher: flash and smoke at the open end of its tube, and nowhere else
  canisterShot(e) {
    const o = this.objects.get(e.own) ?? null, fx = this.effects, p = (this.tmp16 ??= new THREE.Vector3()), d = (this.tmp17 ??= new THREE.Vector3());
    if (!o?.userData.tubeAt?.(e.g ?? 0, p, d)) { p.set(e.x, e.y, e.z); d.set(Math.sin(e.h) * Math.cos(ROCKETS.tilted), Math.sin(ROCKETS.tilted), -Math.cos(e.h) * Math.cos(ROCKETS.tilted)); }
    fx.puff(p, d); if (this.camera.position.distanceTo(p) < 160) this.shake = Math.max(this.shake, 0.12);
  }
  // A missile leaves the launcher in the deck by itself: one against aircraft (k 1) or one against missiles (k 2). The cells of both are open at the back
  deckShot(e) {
    const u = this.objects.get(e.own)?.userData, fx = this.effects, p = (this.tmp16 ??= new THREE.Vector3()), d = (this.tmp17 ??= new THREE.Vector3()), c = Math.cos(e.u);
    if (!u?.tubeAt?.(e.n, p, d)) { p.set(e.x, e.y, e.z); d.set(Math.sin(e.h) * c, Math.sin(e.u), -Math.cos(e.h) * c); }
    const pod = u?.turret?.(); if (e.k === 1 && e.i !== undefined && pod?.launch) { pod.launch(e.n); this.rounds.set(e.i, { own: e.own, n: e.n, t: 0, p: new THREE.Vector3(), d: new THREE.Vector3() }); }
    fx.backblast(p, pod?.tail?.(e.n, new THREE.Vector3()) ?? p.clone().addScaledVector(d, -3), d); if (e.k === 2 && pod?.tail) this.decks.push({ own: e.own, cell: e.n, t: 0 });
    if (this.camera.position.distanceTo(p) < 160) this.shake = Math.max(this.shake, 0.16);
  }
  // A radar plane or a helicopter. The rotor wash whitens the sea under a low one, and one that is hit trails fire
  drawAircraft(q, dt, seen) {
    const o = this.place('A' + q.i, q.ak ? createHeli : createPlane, q, seen), fx = this.effects, j = (k) => (Math.random() - 0.5) * k; o.visible = this.camera.position.y > -20 || q.y < 60; onShip(this, o, q);
    o.userData.animate(dt, q.cb ?? 0, q.y, !!q.fa, q.tl, q.hl, this.camera.position.distanceTo(o.position), q.rp ?? 1); if (q.ak && !q.fa) drawDoorGun(this, q, o, dt);
    if (q.fa) { for (let n = dt * 70; Math.random() < n; n--) { const s = q.ak ? 0.6 : 1.3; fx.emit('soot', q.x + j(3), q.y + j(2), q.z + j(3), j(3), 2, j(3), (2 + Math.random() * 2) * s, 5 + Math.random() * 3, 2.4, 0.8); if (Math.random() < 0.6) fx.emit('fire', q.x + j(3), q.y + 1, q.z + j(3), Math.sin(q.h) * q.v * 0.8 + j(3), j(3) - 4, -Math.cos(q.h) * q.v * 0.8 + j(3), (1.4 + Math.random() * 2) * s, 0.5, 1.3, 0.95); } return; }
    if (q.hu) for (let n = dt * (q.hu === 2 ? 34 : 12); Math.random() < n; n--) fx.emit(q.hu === 2 ? 'soot' : 'smoke', q.x + j(1), q.y + 1.6, q.z + j(1), j(2), 1.5, j(2), 0.8 + Math.random(), 2.5 + Math.random() * 2, 2.2, 0.5); // shot up
    if (!q.ak) { if (this.camera.position.y > 0) for (let n = dt * 30; Math.random() < n; n--) for (const e of o.userData.trails ?? []) { const w = (this.tmp17 ??= new THREE.Vector3()).copy(e).applyMatrix4(o.matrixWorld); fx.emit('mist', w.x, w.y, w.z, j(1), j(1), j(1), 0.7, 5, 1.2, 0.08); } return; }
    if (q.y < 34 && !(q.rp < 1) && q.dk === undefined && !o.userData.over && this.terrain.heightAt(q.x, q.z) < -1 && this.camera.position.distanceTo(o.position) < 1200) for (let n = dt * (110 + 420 * clamp(1 - q.y / 34, 0, 1)); Math.random() < n; n--) { // a ring of spray blown outwards
      const a = Math.random() * 6.28, r = 7 + Math.random() * 9, s = Math.sin(a), c = Math.cos(a), v = 9 + Math.random() * 10, low = clamp(1 - q.y / 34, 0, 1);
      if (Math.random() < 0.55) fx.emit('foam', q.x + s * r, 0.3, q.z + c * r, s * v, 0, c * v, 1.2 + Math.random() * 2, 1.4 + Math.random(), 1.4, 0.3 + 0.25 * low); else fx.emit('mist', q.x + s * r, 0.8, q.z + c * r, s * v, 1 + Math.random() * (2.5 + 3 * low), c * v, 1.2 + Math.random() * 2.2, 1.3 + Math.random(), 1.8, 0.16 + 0.16 * low);
    }
    if (q.cb > 0.9 && this.camera.position.y > -90) { if (Math.random() < dt * 12) fx.emit('bubble', q.x + j(1), -HELI.dip + j(2), q.z + j(1), 0, 1, 0, 0.3, 3, 0.6, 0.5); }
  }
  // A torpedo on its way down from a helicopter
  drawChute(c, dt, seen) { const o = this.place('p' + c.i, createLightTorpedo, c, seen), u = o.userData; u.open = c.op ? Math.min(1, (u.open ?? 0) + dt * 1.8) : 0; u.animate(dt, u.open); o.scale.setScalar(1.5); }
  drawBuoy(q, dt, seen) {
    const o = this.place('B' + q.i, createBuoy, q, seen); o.userData.animate(this.time, !!q.up, q.y > -1); if (SIZES) o.scale.setScalar(SIZES.buoy);
    if (q.y > -1) { o.position.y = waveHeight(q.x, q.z, this.time) * 0.9; o.rotation.set(Math.sin(this.time * 1.1 + q.i) * 0.16, 0, Math.sin(this.time * 0.9 + q.i * 2) * 0.18); } else if (Math.random() < dt * 40 && (!SIZES || q.y > (o.userData.born ??= q.y) + 2.6)) this.effects.emit('bubble', q.x, q.y - (SIZES ? 0.9 : 1.5), q.z, 0, 1, 0, 0.3 + Math.random() * 0.4, 3, 0.6, 0.6);
    // Dragged along, it lies over the way it is pulled and leaves a little wake
    const u = o.userData; u.drag = (u.drag ?? 0) + ((q.dg && q.y > -1 ? 1 : 0) - (u.drag ?? 0)) * Math.min(1, dt * 1.5); const vx = q.x - (u.wasX ?? q.x), vz = q.z - (u.wasZ ?? q.z), go = Math.hypot(vx, vz); u.wasX = q.x; u.wasZ = q.z;
    if (go > 1e-4) { const k = Math.min(1, dt * 2); u.dx = (u.dx ?? 0) + (vx / go - (u.dx ?? 0)) * k; u.dz = (u.dz ?? 0) + (vz / go - (u.dz ?? 0)) * k; }
    if (u.drag > 0.02) {
      o.rotation.x -= (u.dz ?? 0) * 0.34 * u.drag; o.rotation.z += (u.dx ?? 0) * 0.34 * u.drag; o.position.y -= 0.25 * u.drag;
      for (let n = dt * 26 * u.drag; Math.random() < n; n--) { const s = Math.random() < 0.5 ? -1 : 1, x = u.dx ?? 0, z = u.dz ?? 0; this.effects.emit('foam', q.x - x * 0.9 - z * s * 0.6, 0.25, q.z - z * 0.9 + x * s * 0.6, -z * s * 0.55, 0, x * s * 0.55, 0.45 + Math.random() * 0.5, 2.6 + Math.random() * 2.2, 0.7, 0.34); }
    }
  }
  // The cable from the hatch behind your boat's sail to the buoy
  drawTether(q, me, dt, seen) {
    if (!me?.alive) return; const o = this.place('T' + q.i, createTether, { x: me.x, y: me.y, z: me.z }, seen), c = Math.cos(me.p ?? 0), b = (this.tmp15 ??= {}); Object.assign(b, { x: q.x, y: q.y > -1 ? waveHeight(q.x, q.z, this.time) * 0.9 - 1.2 : q.y - 1, z: q.z });
    o.userData.haul({ x: me.x - Math.sin(me.h) * c * BUOYHATCH[2], y: me.y + BUOYHATCH[1] - 0.15 - Math.sin(me.p ?? 0) * BUOYHATCH[2], z: me.z + Math.cos(me.h) * c * BUOYHATCH[2] }, b, q.ta ? 1 : 0, dt);
  }
  // One helicopter's door gun on another: bursts of tracer
  doorGun(e) { this.bursts.push({ i: e.i, j: e.j, t: 0, hold: {} }); }
  drawBursts() {
    this.bursts = this.bursts.filter((s) => {
      const a = this.objects.get('A' + s.i), b = this.objects.get('A' + s.j); if (!a?.userData.shoot || !b) return false;
      this.tracers.fire('door', a.userData.shoot(b.position, (this.tmp16 ??= new THREE.Vector3())), b.position, { dt: this.step ?? 0.016, hold: s.hold });
      a.userData.busy = this.time + 0.1; s.t += this.step ?? 0.016; return s.t < 1.1;
    });
  }
  jetHit(e) { jetHit(this, e); }
  jetClash(e) { jetClash(this, e); }
  jetMach(e) { jetMach(this, e); }
  // The aircraft goes on while its flares leave it one after another
  flares(e) { const key = 'A' + e.i; this.torches.start(e, () => { const o = this.objects.get(key); return o && { x: o.position.x, y: o.position.y, z: o.position.z, h: -o.rotation.y, v: e.v }; }); }
  crash(e) {
    const v = (this.tmp11 ??= new THREE.Vector3()).set(0, 1, 0), big = e.k !== 'heli';
    this.scatter({ x: e.x, y: Math.max(1, e.y), z: e.z }, big ? 18 : 11, big ? 2 : 1.3, v, 24); this.effects.explosion(e.x, e.y + 2, e.z, 'deck'); if (e.w) { this.effects.splash(e.x, e.z, big ? 0.9 : 0.5); this.effects.foamPatch(e.x, e.z, 26, 60); }
  }

  // A missile shot down in the air: what is left of it falls burning into the sea
  shotDown(e) {
    this.scatter(e, 13, 1.5, { x: Math.sin(e.h) * 1.6, y: 0.2, z: -Math.cos(e.h) * 1.6 }, 34);
    for (const b of this.scraps.slice(-13)) b.burn = Math.random() < 0.5 ? 1.5 + Math.random() ** 2 * 9 : 0;
  }

  // Spent boosters tumble into the sea
  fall(dt) {
    this.debris = this.debris.filter((b) => {
      b.t += dt; b.vy = b.wet ? b.vy + (-4 - b.vy) * Math.min(1, dt * 1.2) : b.vy - (b.pull && b.t < 3 ? b.pull : 9.8) * dt; if (b.wash && b.t > 0.4 && b.t < 1.4) { b.vx -= b.wash[0] * 20 * dt; b.vy -= b.wash[1] * 20 * dt; b.vz -= b.wash[2] * 20 * dt; } // pull: keeps it behind the missile, which slows faster than a falling thing would. wash: the flame of the stage above pushes on it. Under water it slows and sinks
      const drag = Math.exp(-dt * (b.wet ? 1.1 : 0.35)); b.vx *= drag; b.vz *= drag;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.o.position.set(b.x, b.y, b.z);
      if (b.wet) b.y = Math.min(b.y, -1.5);
      b.o.position.y = b.y; const s = Math.max(0, b.t - 0.3), on = b.slow ? 0.55 * s ** 3 / (s * s + 1.5) : b.t; if (b.tumble) b.o.rotation.set(b.p + on * b.tumble[0], -b.h + on * b.tumble[1], -b.r + on * b.tumble[2], 'YXZ'); else b.o.rotation.set(b.p + on * (b.wet ? 0.7 : 3.1), -b.h + on * (b.wet ? 0.3 : 0.7), 0); // slow: it first slides clear of what it came off
      b.o.scale.setScalar(b.size ?? (b.big ? 1.15 : 1.25));
      if (b.slow) { // the last of the smoke pours out of its bell
        const cp = Math.cos(b.o.rotation.x), h = b.o.rotation.y, w = b.big ? 2.7 : 1.9, ax = -Math.sin(h) * cp, ay = Math.sin(b.o.rotation.x), az = -Math.cos(h) * cp, go = Math.max(0, 1 - b.t / 3.2);
        for (let n = go * dt * 260; Math.random() < n; n--) { const q = Math.random() * dt, r = () => (Math.random() - 0.5) * 5; this.effects.emit('smoke', b.x - ax * w - b.vx * q, b.y - ay * w - b.vy * q, b.z - az * w - b.vz * q, b.vx * 0.6 - ax * 6 + r(), b.vy * 0.6 - ay * 6 + r(), b.vz * 0.6 - az * 6 + r(), 0.7 + Math.random() * 0.9, 1.6 + Math.random() * 1.6, 3.2, 0.16 * go + 0.02); }
      } else if (b.burns) { if (b.t < b.burns) for (let n = dt * 50 * (1 - b.t / b.burns); Math.random() < n; n--) { const r = () => (Math.random() - 0.5) * 2.4; this.effects.emit(b.t < 2.5 && Math.random() < 0.6 ? 'fire' : 'soot', b.x + r(), b.y + r(), b.z + r(), b.vx * 0.6 + r(), b.vy * 0.6 + r(), b.vz * 0.6 + r(), 0.6 + Math.random(), 0.4 + Math.random() * 1.2, 1.6, 0.6); }
      } else if (!b.cold && b.t < 2.2 && Math.random() < dt * 40) this.effects.emit('smoke', b.x, b.y, b.z, 0, 0, 0, 0.8, 3, 2, 0.35);
      if (b.wet ? b.t < 14 && b.y > this.terrain.heightAt(b.x, b.z) : b.y > 0 && b.t < 30) return true;
      if (b.y <= 0 && !b.wet) { if (b.big) this.effects.splash(b.x, b.z); this.effects.burst('spray', 60, b.x, 0.5, b.z, 5, 1, 1.6, { up: 13, growth: 1, alpha: 0.6 }); this.effects.foamPatch(b.x, b.z, 4, 12); }
      this.scene.remove(b.o);
      return false;
    });
  }

  drawPods(d, seen) {
    const o = this.place('d' + d.i, createDecoy, d, seen), u = o.userData, fx = this.effects;
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); // the capsules carry world positions
    if (u.age === undefined) {
      u.age = Math.max(0, d.age - 5); // someone who arrives late still sees the recent trails
      u.last = Array.from({ length: PODS }, (_, k) => podAt(d, k, u.age, this.terrain));
    }
    const steps = Math.min(100, Math.ceil(Math.max(0, d.age - u.age) / 0.05)), p = {};
    const next = {}, out = (this.tmp8 ??= new THREE.Vector3()), dir = (this.tmp9 ??= new THREE.Vector3());
    for (let k = 0; k < PODS; k++) if (!d.x0?.includes(k % DECOYS.length)) { // nothing comes from a tube that is destroyed
      const q = u.last[k];
      for (let n = 1; n <= steps; n++) {
        podAt(d, k, u.age + ((d.age - u.age) * n) / steps, this.terrain, p);
        if (p.t < 0.05) { Object.assign(q, p); continue; } // still in its tube
        const gap = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), puffs = Math.floor(gap / 0.4);
        for (let m = 1; m <= puffs; m++) {
          const f = m / puffs, j = () => (Math.random() - 0.5) * 0.35;
          if (p.t < 1.4) fx.emit('bubble', q.x + (p.x - q.x) * f, q.y + (p.y - q.y) * f, q.z + (p.z - q.z) * f, j() * 3, j() * 3, j() * 3, 0.1 + Math.random() * 0.16, 1 + Math.random(), 0.8, 0.6 * (1.4 - p.t));
          fx.emit('trail', q.x + (p.x - q.x) * f + j(), q.y + (p.y - q.y) * f + j(), q.z + (p.z - q.z) * f + j(), j(), j(), j(), 0.7 + Math.random() * 0.5, 8 + Math.random() * 4, 1.5, 0.27);
        }
        if (puffs) Object.assign(q, p);
      }
      podAt(d, k, d.age, this.terrain, p);
      if (p.t >= 0.085 && !(u.out ??= new Set()).has(k)) { // its nose is at the mouth of the tube
        if (p.t < 1) { fx.podOut(p.x, p.y, p.z, muzzle(d, k, out), d.v * Math.sin(d.h), -d.v * Math.cos(d.h), !u.out.size); if (d.o) this.onPod?.(p); }
        u.out.add(k);
      }
      podAt(d, k, d.age + 0.05, this.terrain, next); muzzle(d, k, out); // it lies in line with its tube at first, then turns the way it goes
      dir.set(next.x - p.x, next.y - p.y, next.z - p.z).normalize().lerp(out, clamp(1 - p.t / 0.8, 0, 1));
      u.pose(k, p, dir, clamp(p.t * 6 + 0.1, 0, 1) * d.f * (0.8 + 0.2 * Math.sin(this.time * (17 + k) + k * 2)));
    }
    u.done();
    u.age = Math.max(u.age, d.age);
  }

  drawMine(m, dt, seen) {
    const p = this.camera.position, far = Math.hypot(m.x - p.x, m.y - p.y, m.z - p.z);
    if (far > 160 && m.age > 6) return; // a metre tall: nothing to see from here
    const o = this.place('n' + m.i, createMine, m, seen), open = clamp((m.age - 1.6) / 1.9, 0, 1), sway = this.time * 0.7 + m.i, fx = this.effects, j = (k) => (Math.random() - 0.5) * k;
    if (o.userData.open !== open) { o.userData.open = open; o.userData.pose(open); }
    o.position.y += Math.sin(sway) * 0.03; o.rotation.x = Math.sin(sway * 0.8) * 0.025 + Math.max(0, 1 - m.age / 2.5) * 0.9; o.rotation.z = Math.cos(sway * 0.63) * 0.025; if (LANE && m.age < 2) { const k = clamp((m.age - 0.45) / 1.4, 0, 1); o.position.y -= Math.sin(sway) * 0.03 * (1 - k); o.rotation.z = o.rotation.z * k + (Math.PI / 2 - MINEDIP) * (1 - k * k * (3 - 2 * k)); o.rotation.x *= k; } // it leaves lying along its tube, and then stands up
    const rate = m.age < 1 ? 1.6 : m.age < 4 ? 0.7 : 0.03; // air shaken off as it leaves and as the ribs unfold
    for (let n = rate * dt * 60; Math.random() < n; n--) fx.emit('bubble', m.x + j(0.7), m.y + j(0.9), m.z + j(0.7), j(0.3), 0.5, j(0.3), 0.012 + Math.random() * 0.035, 1.5 + Math.random() * 1.5, 0.4, 0.7);
  }

  // Beside one of your mines, turning with the mouse
  mineCamera(m) {
    const cam = this.camera, v = this.view, pitch = clamp(v.pitch, -1.1, 0.7), cp = Math.cos(pitch), back = m.over ? 26 : 1.5 + v.dist * 0.006;
    cam.position.set(m.x - Math.sin(v.yaw) * cp * back, m.y - Math.sin(pitch) * back, m.z + Math.cos(v.yaw) * cp * back);
    cam.position.y = Math.min(-0.8, Math.max(cam.position.y, this.terrain.heightAt(cam.position.x, cam.position.z) + 0.6));
    if (Math.abs(cam.fov - 50) > 0.05) { cam.fov = 50; cam.updateProjectionMatrix(); }
    cam.lookAt(m.x, m.y, m.z);
    this.focusReady = false;
  }

  drawDrone(d, dt, seen) {
    const o = this.place('q' + d.i, createDrone, d, seen), u = o.userData, fx = this.effects, j = (k) => (Math.random() - 0.5) * k;
    u.animate(dt, clamp((d.age - 2) / 0.7, 0, 1)); if (SIZES) o.scale.setScalar(SIZES.drone);
    const sin = Math.sin(d.h), cos = Math.cos(d.h), out = d.f < 1, turn = Math.max(-1, Math.min(1, wrapAngle(d.h - (u.was ?? d.h)) / Math.max(dt, 0.001))); u.was = d.h;
    u.bank = (u.bank ?? 0) + (turn * 0.5 - (u.bank ?? 0)) * Math.min(1, dt * 3); o.rotation.z = -u.bank;
    u.haze.visible = !out || d.age > 1.4;
    for (let n = LANE && d.age < 2 ? 0 : dt * (out ? (d.age > 0.4 ? 190 : 60) : 16); Math.random() < n; n--) { // air shaken out of the tube, then a thin wake
      const b = out ? 4 + Math.random() * 5 : 4.4;
      fx.emit('bubble', d.x - sin * b + j(out ? 2.4 : 0.6), d.y + j(out ? 2 : 0.6), d.z + cos * b + j(out ? 2.4 : 0.6), j(2.4), 0.6, j(2.4), out ? 0.12 + Math.random() * 0.4 : 0.1 + Math.random() * 0.16, out ? 2.2 + Math.random() * 2 : 1.2, 0.6, 0.6);
    }
  }

  // The SeaScan leaving its tube, seen from just off the bow, then the view from behind it
  droneCamera(dt, d, me) {
    const cam = this.camera, v = this.view, look = (this.tmp6 ??= new THREE.Vector3()), want = (this.tmp2 ??= new THREE.Vector3());
    if (this.scanFrom?.id !== d.i) this.scanFrom = { id: d.i, k: d.f >= 1 ? 1 : 0, at: new THREE.Vector3(), look: new THREE.Vector3() };
    const c = this.scanFrom;
    if (d.f < 1 && me) {
      const sin = Math.sin(me.h), cos = Math.cos(me.h), at = (right, up, ahead, q) => q.set(me.x + sin * ahead + cos * right, me.y + Math.sin(me.p) * ahead + up, me.z - cos * ahead + sin * right);
      at(11.5, -0.4, 66, c.at); at(4.6, -1.3, 46, look);
      const k = clamp((d.age - 1.7) / 1.1, 0, 1); look.lerp(want.set(d.x, d.y, d.z), k * k * 0.9); c.look.copy(look);
    } else {
      c.k = Math.min(1, c.k + dt / 1.3);
      const e = c.k * c.k * (3 - 2 * c.k), pitch = clamp(v.pitch, -1.2, 0.35), cp = Math.cos(pitch), fx = Math.sin(v.yaw) * cp, fy = Math.sin(pitch), fz = -Math.cos(v.yaw) * cp, back = 17 + v.dist * 0.05;
      want.set(d.x - fx * back, d.y - fy * back + 4.4, d.z - fz * back);
      want.y = Math.max(want.y, this.terrain.heightAt(want.x, want.z) + 3); want.y = Math.min(want.y, -2.5);
      look.set(want.x + fx * 60, want.y + fy * 60, want.z + fz * 60);
      if (e < 1) { cam.position.lerpVectors(c.at, want, e); look.lerpVectors(c.look, look, e); } else cam.position.copy(want);
      if (e >= 1) c.look.copy(look);
      if (Math.abs(cam.fov - 58) > 0.05) { cam.fov = 58; cam.updateProjectionMatrix(); }
      cam.lookAt(look);
      this.focusReady = false; return;
    }
    cam.position.copy(c.at); cam.position.y = Math.max(cam.position.y, this.terrain.heightAt(cam.position.x, cam.position.z) + 1);
    if (Math.abs(cam.fov - 46) > 0.05) { cam.fov = 46; cam.updateProjectionMatrix(); }
    cam.lookAt(c.look);
    this.focusReady = false;
  }

  // Sunk by a weapon, flooding or a collision: it comes apart to suit (see breakup.js)
  wreck(key, e) { this.gone.add(key); this.doomed = this.breakup.start(e); }

  update(dt, state, camTarget) {
    this.time += dt;
    shared.uTime.value = this.time;
    const seen = new Set(), fx = this.effects;
    if (state) {
      crews.match = state.who ?? 0; if (state.me) this.drawSub('me', state.me, seen, dt);
      for (const c of state.c) if (c.l === 2 && c.alive) this.drawSub('s' + c.k, c, seen, dt); for (const h of state.hk ?? []) this.drawSub('hk' + h.i, h, seen, dt); this.closing.done(); this.subsea.done(dt);
      this.aloft = state.ac; for (const q of state.tr ?? []) this.drawTraffic(q, seen, dt);
      this.wakes.update(this.time, this.camera.position);
      for (const t of state.tp) {
        if (t.nd) { this.drawNeedle(t, dt, seen); continue; }
        if (t.nk) { this.drawNukeTorp(t, dt, seen); continue; }
        const o = this.place('t' + t.i, t.lt ? createLightTorpedo : createTorpedo, t, seen); if (t.lt) o.scale.setScalar(1.5); else if (SIZES) o.scale.setScalar(SIZES.torpedo);
        o.userData.animate(dt);
        const u = o.userData, free = t.lt ? 99 : mouth(fx, u, dt, t, Math.sin(t.h), 0, -Math.cos(t.h), 3.3); if (!free) continue; u.trail += dt * 85;
        while (o.userData.trail >= 1) {
          o.userData.trail -= 1;
          const b = Math.min(free, 4 + Math.random() * 3);
          fx.emit('bubble', t.x - Math.sin(t.h) * b, t.y + (Math.random() - 0.5), t.z + Math.cos(t.h) * b, (Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2, 0.35 + Math.random() * 0.7, 2 + Math.random() * 2, 0.8, 0.6);
        }
      }
      for (const m of state.ml) {
        this.drawMissile(m, dt, seen);
      }
      for (const m of state.an ?? []) flyDart(this, m, dt, seen, 'anti');
      for (const m of state.sa ?? []) if (m.pa) flyRound(this, m, dt, seen); else flyDart(this, m, dt, seen, m.big ? 'shield' : m.rm ? 'slim' : 'sam', m.big ? 3.2 : m.rm ? 1.5 : 1.9);
      startRounds(this, state, dt, seen);
      deckStart(this, state); drawDecks(this, state, dt);
      for (const q of state.ac ?? []) if (q.ak === 2) drawJet(this, q, dt, seen); else this.drawAircraft(q, dt, seen);
      for (const m of state.jm ?? []) drawJetShot(this, m, dt, seen);
      for (const b of state.jb ?? []) drawJetBomb(this, b, dt, seen);
      for (const c of state.ch ?? []) this.drawChute(c, dt, seen);
      for (const m of state.hf ?? []) flyHellfire(this, m, dt, seen);
      for (const q of state.by ?? []) { this.drawBuoy(q, dt, seen); if (q.o) this.drawTether(q, state.me, dt, seen); }
      for (const m of state.rk ?? []) flyRocket(this, m, dt, seen);
      for (const d of state.sd ?? []) this.drawDrone(d, dt, seen);
      for (const m of state.mn ?? []) if (m.l !== 1) this.drawMine(m, dt, seen);
      for (const b of state.bt ?? []) this.drawBait(b, dt, seen);
      for (const d of state.dc) {
        this.drawPods(d, seen);
      }
    }
    this.shocks.update(this, dt);
    for (const [k, o] of this.objects) if (!seen.has(k)) { this.objects.delete(k); if (o.userData.follow && o.userData.out > 0.15) this.adrift.push({ o, left: 14 }); else this.discard(o); }
    this.adrift = this.adrift.filter((a) => { if ((a.left -= dt) <= 0) this.discard(a.o); else a.o.userData.follow(null, null, a.o.userData.out, 0, dt, this.floorAt); return a.left > 0; });

    this.drift(dt); this.float(dt); watchSkies(this, state, state ? [...state.ml, ...(state.hf ?? []), ...(state.jm ?? []), ...(state.jb ?? [])] : [], dt); this.drawFire(dt, state && [...state.ml, ...(state.hf ?? []), ...(state.ac ?? []).filter((q) => q.ak === 2), ...(state.jm ?? []), ...(state.jb ?? [])]);
    this.breakup.update(dt);
    for (const w of [...this.wrecks]) if (w.crush) this.crushStep(w, dt);
    this.wrecks = this.wrecks.filter((w) => {
      if (w.crush) return true;
      w.t += dt;
      const e = w.e;
      e.p += e.spin * dt * Math.exp(-w.t * 0.12); e.r += e.spin * dt;
      const along = e.drift * Math.exp(-w.t * 0.5);
      const floor = this.terrain.heightAt(e.x, e.z) + 5;
      if (e.y <= floor + 1 && !w.down) { w.down = true; for (const d of [-38, 0, 38]) this.silt.burst(e.x + Math.sin(e.h) * d, floor - 5, e.z - Math.cos(e.h) * d, 0.8); } // it comes down in a cloud of silt
      if (e.y > floor) { e.y -= e.sink * dt; e.x += Math.sin(e.h) * along * dt; e.z -= Math.cos(e.h) * along * dt; }
      w.o.position.set(e.x, e.y, e.z);
      w.o.rotation.set(e.p, -e.h, -e.r);
      if (w.t < 25) for (let n = dt * 90; Math.random() < n; n--) fx.emit('bubble', e.x + Math.random() * 30 - 15, e.y + 4, e.z + Math.random() * 30 - 15, 0, 4, 0, 1 + Math.random() * 2.5, 4, 0.5, 0.7);
      if (w.t < 60) return true;
      this.scene.remove(w.o); w.o.userData.dispose();
      return false;
    });

    this.fall(dt); this.torn?.move(dt, this.time); if (dt > 0 && this.camera.position.y > -12) this.carrierFx?.update(dt);
    this.fireballs.update(dt); this.plumes.update();
    this.rocket.intensity = this.rocketOn ? 1500 * this.rocketOn * (0.8 + Math.random() * 0.4) : 0;
    if (this.rocketOn) { const p = this.rocket.position; shine(p.x, p.y, p.z, 0xffa860, 60, 5 * this.rocketOn * (0.8 + Math.random() * 0.4), true); } this.rocketOn = 0;
    if (this.plain) this.camera.position.copy(this.plain); // where the view was before it was turned, which is what these views go on from
    { const near = this.door && this.fly && !this.show && !this.kill && !this.scan ? 0.3 : 1; if (this.camera.near !== near) { this.camera.near = near; this.camera.updateProjectionMatrix(); } } // the gun you stand behind is closer than anything else ever is
    if (this.show) this.show(dt); // the guide has a camera of its own
    else if (this.roam) this.roam(dt); // and so have those who watch (watch.js)
    else if (this.kill) this.killCamera(dt, this.kill);
    else if (this.scan) this.droneCamera(dt, this.scan, state.me);
    else if (this.fly) flyCamera(this, dt, this.fly);
    else if (this.chase?.mine) { this.chaseFrom = null; this.mineCamera(this.chase); } else if (this.chase) this.chaseCamera(dt, this.chase);
    else if (camTarget) { this.chaseFrom = null; this.moveCamera(dt, this.lifted(camTarget)); }
    const about = this.kill ? { ...(this.kill.prey ?? this.kill.last), over: true, look: this.kill.look } : !this.scan && !this.fly && !this.focusAir && this.chase && !this.chase.mine ? { x: this.chase.x, y: this.camera.position.y < 0 ? this.chase.y : Math.max(0, this.chase.y), z: this.chase.z, over: this.chase.over, look: this.chase.turn } : null;
    this.plain = about?.look ? (this.plain ?? new THREE.Vector3()).copy(this.camera.position) : null; if (about?.look) this.swing(about, about.look);
    this.eyeAt = this.roam ? null : camTarget; { const c = shared.uClear, to = this.roam ? this.clearTo ?? 0 : 0; c.value = this.roam ? c.value + (to - c.value) * (1 - Math.exp(-dt * 5)) : 0; if (Math.abs(to - c.value) < 0.002) c.value = to; }
    const ride = this.kill ? !this.kill.over && this.kill.last : this.chase && !this.chase.over && !this.chase.mine && this.chase;
    if (ride && ride.y < 0 && !ride.dp && this.time > (this.nextChirp ?? 0)) { // the torpedo's own seeker lights its way
      this.nextChirp = this.time + 1.5; this.sonar.scan(ride.x, ride.y, ride.z, 420, 0.8, false);
    }
    this.sonar.update(dt, Math.abs(state?.me?.v ?? 0) / SUB.vmax);
    this.echoes.update(this.objects, state?.pr);
    const mine = state?.sd?.find((d) => d.o), lit = mine ?? state?.sd?.[0], L = shared.uLamp.value;
    this.survey.update(mine);
    if (lit) { const a = lit.p - 0.42; L.set(lit.x + Math.sin(lit.h) * 5, lit.y, lit.z - Math.cos(lit.h) * 5, LANE ? clamp((lit.age - 1.55) / 0.5, 0, 1) : Math.min(1, lit.age * 0.6)); /* in a tube of its own it lights the tube, not the hull around it */ shared.uLampDir.value.set(Math.sin(lit.h) * Math.cos(a), Math.sin(a), -Math.cos(lit.h) * Math.cos(a)); } else L.w = 0;
    this.under = this.camera.position.y < waveHeight(this.camera.position.x, this.camera.position.z, this.time);
    this.waterline.update(dt, this.camera, this.time, (up) => this.crossed(up));
    this.fish.update(dt); this.light(); this.deepNuke.update(dt, this.camera, this.under, this.onDeep); this.catchUp(state?.nb, state?.now);
    this.orbital.update(dt, state?.ob, state?.now ?? 0, this.time, this.camera, this.under, { low: 0.3, medium: 0.65, high: 1 }[this.quality] ?? 0.65, fx.blaze(), this.night, state?.jm, state?.ml);
    this.torches.update(dt, this.camera, this.under, (x, z) => waveHeight(x, z, this.time));
    this.tracers.update(dt, this.camera);
    fx.update(dt, this.renderer.domElement.height, this.camera.fov, this.under, { low: 22, medium: 32, high: 44 }[this.quality] ?? 32, this.camera.position, { low: 0, medium: 0.6, high: 1 }[this.quality] ?? 0.6);
    this.silt.update(dt, this.under, this.quality); this.surf(dt); this.blaze.update(dt, this.camera, this.few); this.heat.update(dt, this.camera, this.under, this.few); settleNear(dt, this.camera); settleCarried(); settleShade(this.renderer, this.objects.values(), this.under, this.quality);
    look(this.camera, this.renderer.domElement.height); for (const [k, o] of this.objects) if (TRIMMED.test(k)) trim(o, this.camera.position, this.time);
  }

  // Somebody goes on to look through other eyes. The boat that was `was` for the host is 'me' here no longer, and that of `now` is (either may be null). The models stay as they are
  asOwn(was, now) {
    const swap = (from, to) => { const o = this.objects.get(from); if (o) { this.objects.delete(from); this.objects.set(to, o); } if (this.gone.delete(from)) this.gone.add(to); };
    if (was) swap('me', 's' + was); if (now) swap('s' + now, 'me');
    this.clearDots(); this.scan = this.fly = this.kill = this.chase = this.chaseFrom = this.scanFrom = this.killFrom = this.chaseEnd = this.plain = null; this.side = 0; this.focusReady = this.focusAir = false;
  }

  // Where the view is centred, once the great wave has had its way with the boat there
  lifted(t) {
    if (!rolling()) return t;
    const g = this.greatLift(t.x, t.y, t.z); return (this.tmp16 ??= new THREE.Vector3()).set(t.x + g.x, t.y + g.y, t.z + g.z);
  }

  // Behind the torpedo's tail, then holding back just before it strikes so the hit can be seen
  // Rides behind a torpedo or missile that is about to sink its target, then stands off to one side for
  // the hit and circles slowly while the submarine comes apart.
  killCamera(dt, k) {
    const cam = this.camera, t = k.last, to = k.prey ?? t, cp = Math.cos(t.p), air = t.y > 1 && !k.over;
    const dx = Math.sin(t.h) * cp, dy = Math.sin(t.p), dz = -Math.cos(t.h) * cp;
    const gap = Math.hypot(to.x - t.x, to.y - t.y, to.z - t.z);
    if (this.killFrom?.id !== k.id) this.killFrom = { id: k.id, held: false, look: new THREE.Vector3(t.x + dx * 60, t.y + dy * 60, t.z + dz * 60), pull: 0 };
    const c = this.killFrom, want = (this.tmp2 ??= new THREE.Vector3());
    if (!c.held && (k.over || (k.missile ? !air : k.prey && gap < 62))) {
      c.held = true;
      // Broadside to the target, on the side the weapon came from
      const h = k.preyH ?? t.h, side = Math.sin(t.h - h) > 0 ? -1 : 1, far = 88;
      const vx = Math.cos(h) * side * 0.93 - Math.sin(h) * 0.36, vz = Math.sin(h) * side * 0.93 + Math.cos(h) * 0.36;
      c.angle = Math.atan2(vz, vx); c.far = far;
      if (k.missile) { cam.position.set(to.x + vx * far, Math.min(to.y + 16, -5), to.z + vz * far); c.look.set(to.x, to.y + 10, to.z); }
    }
    if (!c.held) {
      const back = k.missile ? 23 : 17, up = k.missile ? 6 : 4.2, side = k.missile ? 7 : 4.5;
      cam.position.set(t.x - dx * back - Math.cos(t.h) * -side, t.y - dy * back + up, t.z - dz * back + Math.sin(t.h) * side);
      if (k.missile) cam.position.y = Math.max(cam.position.y, waveHeight(cam.position.x, cam.position.z, this.time) + 3.5);
    } else {
      const mid = (this.tmp4 ??= new THREE.Vector3()).set(to.x, to.y, to.z);
      if (k.over && this.doomed) this.breakup.middle(this.doomed, mid);
      if (k.over) { c.pull = Math.min(1, c.pull + dt * 0.3); c.angle += dt * 0.075; }
      const r = c.far + 14 * c.pull, ease = 1 - Math.exp(-dt * (k.over ? 1.3 : 2.4));
      cam.position.x += (mid.x + Math.cos(c.angle) * r - cam.position.x) * ease; cam.position.z += (mid.z + Math.sin(c.angle) * r - cam.position.z) * ease;
      cam.position.y += (Math.min(mid.y + 17, to.y + 30) - cam.position.y) * ease;
      want.copy(mid);
    }
    if (!air && t.y < 1) cam.position.y = Math.min(cam.position.y, -4.5);
    cam.position.y = Math.max(cam.position.y, this.terrain.heightAt(cam.position.x, cam.position.z) + 3);
    if (!c.held) want.set(k.prey ? to.x : t.x + dx * 60, k.prey ? to.y : t.y + dy * 60, k.prey ? to.z : t.z + dz * 60);
    c.look.lerp(want, 1 - Math.exp(-dt * (k.over ? 3 : 6)));
    if (Math.abs(cam.fov - 52) > 0.05) { cam.fov = 52; cam.updateProjectionMatrix(); }
    cam.lookAt(c.look);
    this.shake = Math.max(0, this.shake - dt * 1.3);
    if (this.shake > 0) { const q = this.shake ** 2 * 0.012; cam.rotation.x += (Math.random() - 0.5) * q; cam.rotation.y += (Math.random() - 0.5) * q; }
    this.focusReady = false;
  }

  // Rides behind a torpedo, swinging wide in its turns, and hangs back where it went off
  rideCamera(dt, t) {
    const cam = this.camera, sin = Math.sin(t.h), cos = Math.cos(t.h), cp = Math.cos(t.p), dy = Math.sin(t.p);
    const off = (this.tmp2 ??= new THREE.Vector3()), look = (this.tmp6 ??= new THREE.Vector3());
    if (t.nk && t.over && this.deepNuke.of(t)) { this.deepCamera(dt, t, sin, cos); return; } this.chaseEnd = null;
    const back = t.over ? 60 : t.nd ? 30 : t.nk ? 17 : 15, side = t.nd ? 7 : 3.6, want = off.set(-sin * cp * back + cos * side, (t.nd ? 7 : 3.8) - dy * back + (t.over ? 9 : 0), cos * cp * back + sin * side);
    if (this.chaseFrom?.id !== t.i || this.chaseFrom.x !== undefined) { this.chaseFrom = { id: t.i }; this.chaseAt = want.clone(); }
    this.chaseAt.lerp(want, 1 - Math.exp(-dt * (t.over ? 1.6 : 3.2)));
    cam.position.set(t.x, t.y, t.z).add(this.chaseAt);
    cam.position.y = Math.max(Math.min(cam.position.y, -2.5), this.terrain.heightAt(cam.position.x, cam.position.z) + 2.5);
    if (Math.abs(cam.fov - 58) > 0.05) { cam.fov = 58; cam.updateProjectionMatrix(); }
    const far = t.over ? 0 : 22;
    cam.lookAt(look.set(t.x + sin * cp * far, t.y + dy * far + 0.5, t.z - cos * cp * far));
    this.focusReady = false;
  }

  // Watch a missile: a fixed view of the launch, then flying along behind it, then the impact
  // Round one of your aircraft, turning with the mouse. It keeps its place beside the aircraft as that turns
  airCamera(dt, m) {
    const cam = this.camera, l = m.look; if (this.airOf !== m.i || !this.focusAir) { this.airOf = m.i; this.airYaw = m.h; this.focusAir = true; }
    if (!m.fa) this.airYaw = wrapAngle(this.airYaw + wrapAngle(m.h - this.airYaw) * (1 - Math.exp(-dt * 2.5)));
    const yaw = this.airYaw + l.yaw, cp = Math.cos(l.pitch), d = l.dist * 31 * m.wide * (m.fa ? 1 + clamp(1 - m.y / 160, 0, 1) * 0.9 : 1), was = m.fa && (this.tmp7 ??= new THREE.Vector3()).copy(cam.position);
    cam.position.set(m.x - Math.sin(yaw) * cp * d, m.y - Math.sin(l.pitch) * d, m.z + Math.cos(yaw) * cp * d);
    if (was && was.distanceTo(cam.position) < 900) cam.position.lerpVectors(was, cam.position, 1 - Math.exp(-dt * 3)); // it drops behind a falling one, and glides up to where it went in
    cam.position.y = Math.max(cam.position.y, this.terrain.heightAt(cam.position.x, cam.position.z) + 5, waveHeight(cam.position.x, cam.position.z, this.time) + 2.5);
    if (Math.abs(cam.fov - 58) > 0.05) { cam.fov = 58; cam.updateProjectionMatrix(); }
    cam.lookAt(m.x, m.y + 1.5, m.z); this.focusReady = false;
  }

  // The mouse turns the view round whatever is being followed, from the place that the view has chosen for itself, and the wheel sets how far off it is
  swing(o, l) {
    if (!l.yaw && !l.pitch && l.dist === 1) return;
    const cam = this.camera, p = cam.position, d = (this.tmp7 ??= new THREE.Vector3()), mid = (this.tmp8 ??= new THREE.Vector3()), T = this.terrain, sea = () => waveHeight(p.x, p.z, this.time), wet = p.y < sea();
    cam.getWorldDirection(d); const r = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z); mid.copy(p).addScaledVector(d, r); if (!o.over) mid.lerp(o, Math.min(1, (Math.abs(l.yaw) + Math.abs(l.pitch)) * 1.2)); // the more it is turned, the nearer the middle the weapon is
    const up = Math.asin(clamp(d.y, -1, 1)), pitch = clamp(up + l.pitch, Math.min(up, -1.45), Math.max(up, 1.2)), yaw = Math.atan2(d.x, -d.z) + l.yaw, cp = Math.cos(pitch); l.pitch = pitch - up;
    d.set(Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp); let far = Math.min(r * l.dist, Math.max(r, 1500));
    for (let k = 0; k < 10 && mid.y - d.y * far < T.heightAt(mid.x - d.x * far, mid.z - d.z * far) + 4; k++) far *= 0.87; // nearer, rather than through a hill
    p.copy(mid).addScaledVector(d, -far); p.y = wet ? Math.min(p.y, sea() - 2.5) : Math.max(p.y, sea() + 3); p.y = Math.max(p.y, T.heightAt(p.x, p.z) + 3); cam.lookAt(mid);
  }

  // Alongside a ballistic missile, out of its smoke, where its stages can be seen coming off
  beside(sin, cos) { return (this.besideAt ??= new THREE.Vector3()).set(cos * 31 - sin * 9, 3, sin * 31 + cos * 9); }

  chaseCamera(dt, m) {
    if (m.look && (m.y > 0 || m.fa)) { this.chaseFrom = null; this.airCamera(dt, m); return; } this.focusAir = false;
    if (m.f === undefined || (m.k && (m.f === 0 || m.f === 5))) { this.rideCamera(dt, m); return; } // with a Tomahawk until it surfaces
    const cam = this.camera, sin = Math.sin(m.h), cos = Math.cos(m.h);
    if (this.chaseFrom?.id !== m.i || this.chaseFrom.x === undefined) {
      this.chaseFrom = { id: m.i, x: m.x - sin * 48 + cos * 34, y: 9, z: m.z + cos * 48 + sin * 34 };
      this.chaseAt = new THREE.Vector3(this.chaseFrom.x - m.x, 9 - Math.max(0, m.y), this.chaseFrom.z - m.z);
    }
    const c = this.chaseFrom, off = this.chaseAt, want = (this.tmp2 ??= new THREE.Vector3());
    if (m.dp && m.f === 4) { this.deepCamera(dt, m, sin, cos); return; }
    const wet = m.f === 4, ty = wet ? m.y : Math.max(0, m.y); if (c.f !== m.f) { c.since = c.f === undefined ? 9 : 0; c.f = m.f; } c.since += dt;
    const soft = clamp(c.since / (wet ? 0.35 : 1.1), 0, 1) ** 2, by = (rate) => 1 - Math.exp(-dt * rate * soft); // each stage of the flight takes the view over gently
    if (m.sk && m.hy && m.y > ORBITAL.high - 1300) { const h = (c.held ??= { x: m.x + off.x, y: m.y + off.y, z: m.z + off.z }); off.set(h.x - m.x, h.y - m.y, h.z - m.z); } // at the orbital ship it goes on alone, and the camera sees it strike, or be stopped, from there
    else if (m.hy && m.f !== 4 && (m.f === 3 || m.y > 45)) { hyperView(m, off, dt); this.chaseEnd = null; } else if (m.f < 3) { want.set(c.x - m.x, c.y - ty, c.z - m.z).clampLength(0, m.b ? 190 : 130); if (m.b) { const near = THREE.MathUtils.smoothstep(m.y, 70, 410); if (near) { c.beside = true; want.lerp(this.beside(sin, cos), near); } } off.lerp(want, 1 - Math.exp(-dt * 20)); } else if (m.f === 3 || m.f === 6) { const cp = Math.cos(m.p); const far = m.wide ?? (m.over ? (m.b ? 40 : 3) : m.b ? 1.5 : 1); want.set((-sin * cp * 30 + cos * 9) * far, m.over && m.b ? 95 : 7 * far - Math.sin(m.p) * 24, (cos * cp * 30 + sin * 9) * far); if (m.b && !m.over && m.f === 3 && c.beside) want.lerp(this.beside(sin, cos), 1 - THREE.MathUtils.smoothstep(c.since, 6.4, 9)); off.lerp(want, by(m.quick || (m.b && m.over) ? 4 : 1.7)); this.chaseEnd = null; } else {
      // into the water after it, then off to one side to see it curve down and go off
      this.chaseEnd ??= { x: m.x - sin * 34 + cos * 62, z: m.z + cos * 34 + sin * 62 };
      want.set(this.chaseEnd.x - m.x, Math.min(-9, m.y * 0.6) - ty, this.chaseEnd.z - m.z); off.lerp(want, by(4));
    }
    cam.position.set(m.x + off.x, ty + off.y, m.z + off.z);
    cam.position.y = Math.max(cam.position.y, this.terrain.heightAt(cam.position.x, cam.position.z) + (m.wide ? 26 : 5), wet ? -1e3 : waveHeight(cam.position.x, cam.position.z, this.time) + 3.5);
    if (Math.abs(cam.fov - 58) > 0.05) { cam.fov = 58; cam.updateProjectionMatrix(); }
    this.climb = m.over && m.b ? Math.min(1, (this.climb ?? 0) + dt / 9) : 0; // the view follows the cloud up
    cam.lookAt(m.x, ty + (m.over ? (m.b ? 30 + 330 * this.climb : 18) : 1.5), m.z); // below the messages at the top of the screen
    this.focusReady = false;
  }

  // A blast has gone off. n: its number, by which catchUp knows that it has been drawn
  nuclear(e) {
    this.blasts.add(e.n);
    if (e.k === 'deep') this.deepNuke.start(e.x, e.y, e.z, 0, e.s); else { this.effects.explosion(e.x, e.y, e.z, 'nuclear'); this.shocks.front(e.x, e.z); }
  }
  // Somebody who comes back into a round finds the clouds and columns of the blasts that they missed. list: see blastsSeen in game.js
  catchUp(list, now) {
    for (const b of list ?? []) {
      if (this.blasts.has(b.i)) continue; this.blasts.add(b.i); const age = Math.max(0, now - b.at);
      if (b.d) { if (age < 60) this.deepNuke.start(b.x, b.y, b.z, age, b.s); } else { this.effects.cloudAt(b.x, b.y, b.z, age); if (b.y < 1 && TIDE.from + TIDE.speed * age < TIDE.reach) startTide(b.x, b.z, 1, age); }
    }
  }

  // The deep missile: beside it as it sinks, then back far enough to see the whole blast, up with what rises out of it, and above the
  // sea in time for it to break out
  deepCamera(dt, m, sin, cos) {
    const cam = this.camera, n = m.over ? this.deepNuke.of(m) : null, T = this.terrain, bed = T.heightAt(m.x, m.z); this.focusReady = false;
    if (Math.abs(cam.fov - 60) > 0.05) { cam.fov = 60; cam.updateProjectionMatrix(); }
    const big = m.nk ? NUKETORP.size : 1, k480 = 480 * big ** 0.7; // a nuclear torpedo's blast is smaller, and is seen from nearer
    const c = (this.chaseEnd?.deep ? this.chaseEnd : null) ?? (this.chaseEnd = { deep: true, near: 1, up: this.clearSide(m, 25, Math.atan2(cos, sin), 1050 * big ** 0.8, 50), ...this.clearSide(m, Math.max(bed + 70 * big, m.nk ? m.y - 40 : -1e9), Math.atan2(cos, sin), k480) });
    if (n && n.t > n.surfacing - 1 && n.spent < 0.5) { // a cut, not a move. What dissolves on the way up is watched from below
      const far = c.up.far * (0.25 + 0.75 * n.share), x = m.x + c.up.x * far, z = m.z + c.up.z * far; // nearer to a small burst
      cam.position.set(x, Math.max(T.heightAt(x, z) + 12, waveHeight(x, z, this.time) + 26), z); cam.lookAt(m.x, (25 + 215 * clamp((n.t - n.surfacing) / 5, 0, 1)) * big * n.share, m.z); return;
    }
    const sunk = m.nk ? 1 : clamp((-20 - m.y) / Math.max(40, -20 - bed), 0, 1), far = 70 + (Math.max(320 * big, c.far) - 70) * clamp((sunk - 0.25) / 0.65, 0, 1) ** 1.4, x = m.x + c.x * far, z = m.z + c.z * far, climb = n ? clamp((n.t - n.fallen) / Math.max(1, n.surfacing - n.fallen - 1), 0, 1) : 0;
    const y = clamp(m.y + 10 + 60 * (far / 480) + (-m.y * 0.45) * climb, T.heightAt(x, z) + 8, -9), want = (this.tmp2 ??= new THREE.Vector3()).set(x, y, z);
    if (c.near) { cam.position.copy(want); c.near = 0; } else cam.position.lerp(want, 1 - Math.exp(-dt * 4));
    cam.position.y = Math.max(cam.position.y, T.heightAt(cam.position.x, cam.position.z) + 6);
    cam.lookAt(m.x, m.y + 50 * (far / 480) + (-m.y - 60) * 0.75 * climb, m.z);
    if (this.shake > 0) { const q = this.shake ** 2 * 0.008; cam.rotation.x += (Math.random() - 0.5) * q; cam.rotation.y += (Math.random() - 0.5) * q; this.shake = Math.max(0, this.shake - dt * 1.3); }
  }
  // The direction, nearest to the one asked for, in which rock leaves a place in sight from `far` metres away, or from as far as it can be
  clearSide(m, y, a, far = 480, step = 30) {
    const T = this.terrain; let best = null;
    for (let i = 0; i < 16; i++) {
      const q = a + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8), x = Math.cos(q), z = Math.sin(q); let r = step * 2;
      while (r < far && ![0, 0.22, -0.22].some((w) => T.heightAt(m.x + (x - z * w) * r, m.z + (z + x * w) * r) > y - 20)) r += step; // a little to either side as well
      if (r >= far) return { x, z, far }; if (!best || r > best.far) best = { x, z, far: Math.max(step * 2, r - step) };
    }
    return best;
  }

  moveCamera(dt, t) {
    if (!this.focusReady || this.focus.distanceTo(t) > 400) { this.focus.set(t.x, t.y, t.z); this.focusReady = true; }
    this.focus.lerp(t, 1 - Math.exp(-dt * 14));
    const v = this.view, cam = this.camera;
    this.rise = (this.rise ?? 0) + ((v.aim ? 1 : 0) - (this.rise ?? 0)) * (1 - Math.exp(-dt * 7)); if (this.rise < 0.002) this.rise = 0; // aiming at the sea, the view goes up
    const fov = 58 - (v.aim ? 22 : 38 - 16 * this.rise) * v.zoom, asked = v.aim ? 1 : v.side;
    if (Math.abs(fov - cam.fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 12); cam.updateProjectionMatrix(); }
    const cp = Math.cos(v.pitch), fx = Math.sin(v.yaw) * cp, fy = Math.sin(v.pitch), fz = -Math.cos(v.yaw) * cp;
    const lift = 9 + v.dist * 0.13;
    const top = this.focus.y + lift;
    // Pull in rather than pass through the sea floor
    let d = v.dist;
    for (let k = 0; k < 14; k++) {
      if (top - fy * d > this.terrain.heightAt(this.focus.x - fx * d, this.focus.z - fz * d) + 5) break;
      d *= 0.87;
    }
    cam.position.set(this.focus.x - fx * d, top - fy * d, this.focus.z - fz * d);
    cam.position.y = Math.max(cam.position.y, this.terrain.heightAt(cam.position.x, cam.position.z) + 4);
    // The camera rests clear of the surface, on one side or the other, and glides through when it changes
    // side. While the boat is submerged the camera stays under with it.
    const w = waveHeight(cam.position.x, cam.position.z, this.time);
    let want = cam.position.y - w;
    if (asked > 0) want = Math.max(want, 2.8); else if (asked < 0) want = Math.min(want, -8); else if (this.focus.y < -10) want = Math.min(want, -4.5);
    const side = !this.side ? (want < 0 ? -1 : 1) : this.side > 0 ? (want < -0.4 ? -1 : 1) : want > 0.4 ? 1 : -1;
    want = side > 0 ? Math.max(want, 2.8) : Math.min(want, -2.8);
    if (this.side && (side !== this.side || asked !== this.asked)) { this.slipFrom = this.height; this.slipT = 0; this.slipFor = 1.4 + Math.min(0.8, Math.abs(this.height - want) * 0.025); }
    if (!this.side) this.slipT = 1;
    this.side = side; this.asked = asked;
    if (this.slipT < 1) { // moving evenly in the root of the height, so it slows as the waterline goes past
      this.slipT = Math.min(1, this.slipT + dt / this.slipFor);
      const root = (h) => Math.sign(h) * Math.sqrt(Math.abs(h)), k = this.slipT * this.slipT * (3 - 2 * this.slipT), u = root(this.slipFrom) * (1 - k) + root(want) * k;
      want = u * Math.abs(u);
    }
    this.height = want;
    cam.position.y = w + want + TOMAHAWK.aim * this.rise * this.rise * (3 - 2 * this.rise); if (this.rise) cam.position.y = Math.max(cam.position.y, this.terrain.heightAt(cam.position.x, cam.position.z) + 4);
    cam.rotation.set(v.pitch, -v.yaw, 0);
    this.shake = Math.max(0, this.shake - dt * 1.3);
    if (this.shake > 0) {
      const s = this.shake ** 2 * 0.03;
      cam.rotation.x += (Math.random() - 0.5) * s; cam.rotation.y += (Math.random() - 0.5) * s; cam.rotation.z = (Math.random() - 0.5) * s * 1.5;
    }
  }

  // Where the middle of the raised view meets the sea, as far from `me` as a Tomahawk can go
  seaPoint(me) {
    const v = this.view, o = this.camera.position, cp = Math.cos(v.pitch), dx = Math.sin(v.yaw) * cp, dy = Math.min(-0.012, Math.sin(v.pitch)), dz = -Math.cos(v.yaw) * cp, T = -o.y / dy; let land = false;
    let x = o.x + dx * T, z = o.z + dz * T; for (let t = 60; t < Math.min(T, 6000) && !land; t += 25) if (this.terrain.heightAt(o.x + dx * t, o.z + dz * t) > o.y + dy * t) { land = true; x = o.x + dx * t; z = o.z + dz * t; }
    const d = Math.hypot(x - me.x, z - me.z), k = Math.min(1, TOMAHAWK.maxRange / d); return { x: me.x + (x - me.x) * k, z: me.z + (z - me.z) * k, d: d * k, land };
  }
  // The rings on the water: the spot being aimed at, and those that Tomahawks are on their way to
  ringSea(aim, sent) {
    const M = shared.uMarks.value; if (aim) M[0].set(aim.x, aim.z, MISSILE.blast, aim.bad ? 2 : 1); else M[0].w = 0;
    for (let i = 1; i < M.length; i++) { const p = sent[i - 1]; if (p) M[i].set(p[0], p[1], MISSILE.blast, 1); else M[i].w = 0; }
  }

  light(under = this.camera.position.y < waveHeight(this.camera.position.x, this.camera.position.z, this.time)) {
    const c = this.camera.position;
    shared.uUnder.value = under ? 1 : 0;
    // The light follows the depth of the boat, or of whatever the kill cam follows, not of the camera
    const k0 = this.kill, eye = k0 ? (this.killFrom?.held && k0.over && this.doomed ? this.breakup.middle(this.doomed, (this.tmp5 ??= new THREE.Vector3())) : (this.killFrom?.held && k0.prey) || k0.last) : this.chase ?? (this.scan && this.scan.f >= 1 ? this.scan : null) ?? this.eyeAt;
    if (eye) shared.uEye.value.set(eye.x, eye.y, eye.z); else shared.uEye.value.copy(c);
    const day = daytime(this.clock ?? null), dim = day.fixed ? 1 : day.level; // clock: seconds into the round when the day goes by, otherwise null
    const light = under ? daylight(shared.uEye.value.y) * dim : 1, k = 1 - daylight(under ? shared.uEye.value.y : 0);
    this.sunny = day.fixed ? 1 : day.sunny; bendSun(); // how clearly the waves gather its light
    this.night = lampNight.value = clamp((0.62 - dim) / 0.35, 0, 1);
    shared.uLight.value = light;
    // How far you can see: about 600 m near the surface, easing down to a small pool of light in the dark
    const clear = 1 + 1.6 * shared.uClear.value; // for spectators
    shared.uSee.value = ((k0 || this.chase ? 230 : this.scan?.f >= 1 ? 150 : 110) + 500 * light) * clear;
    const a = under ? SHALLOW : ABOVE, b = under ? DEEP : ABOVE;
    lerp3(shared.uFog.value, a.fog, b.fog, k);
    lerp3(shared.uUp.value, a.up, b.up, k);
    if (!day.fixed) { // the sea is lit by the same sky
      if (under) for (const u of [shared.uFog.value, shared.uUp.value]) { const warm = 0.5 * (1 - k), of = (i) => 0.12 + 0.88 * (day.level + (day.air[i] - day.level) * warm); u.r *= of(0); u.g *= of(1); u.b *= of(2); } // the warm colours of the evening do not get far down
      else { shared.uFog.value.setRGB(...day.hor, THREE.LinearSRGBColorSpace); shared.uUp.value.setRGB(...day.mid, THREE.LinearSRGBColorSpace); }
    }
    shared.uAir.value.set(...(under ? [1, 1, 1] : day.air)); this.sun.position.copy(SUN);
    // three.js mixes fog in after colour conversion, so hand it the matching linear colour
    this.scene.fog.color.copy(shared.uFog.value).convertSRGBToLinear();
    const density = under ? (0.0029 + 0.0007 * k) / clear : 0.00024;
    this.scene.fog.density = shared.uFogDensity.value = density;
    this.sun.intensity = under ? 6.5 * light : day.power;
    this.sun.color.setRGB(...day.sun, THREE.LinearSRGBColorSpace);
    this.sky.intensity = under ? (1.95 - 0.1 * light) * (0.35 + 0.65 * dim) : day.amb;
    this.sky.color.set(under ? 0x6cc3d4 : 0xbfd8ee);
    this.sky.groundColor.set(under ? 0x235a6c : 0x3a4238);
    if (!under && !day.fixed) { const c = this.sky.color; c.r *= day.air[0]; c.g *= day.air[1]; c.b *= day.air[2]; this.sky.groundColor.multiplyScalar(dim); }
    this.scene.environmentIntensity = under ? 0.03 + 0.25 * light : 0.4 * (0.2 + 0.8 * dim);
    this.renderer.toneMappingExposure = 1.05;
    this.ocean.position.set(c.x, 0, c.z);
    this.snow.visible = under; this.snow.userData.quality(this.quality);
    this.seabed.userData.looks(this.camera.getWorldDirection(this.tmpLook ??= new THREE.Vector3())); this.seabed.userData.show(under, c, this.quality);
    this.sonar.show(under); this.survey.show(under); this.echoes.show(under);
  }

  // The moment a wave goes over the camera, or past the boat it follows
  surf(dt) {
    const c = this.camera.position; moveWaves(this.time);
    for (const w of waves()) {
      const age = this.time - w.t0; if (age <= 0 || this.time > w.end) continue; const R = crestOf(w, this.time), o = wayOf(w, c.x, c.z), gap = o.r - R, left = o.k, was = w.gap; w.gap = gap;
      // It bursts against the rocks: water thrown up all along the shore as the crest gets there
      if (!this.under) for (const [, x, z, k, ox, oz, steep] of landfalls(w, R)) {
        const H = k * (w.size ? tideAt(R, age, w.size) : GREAT.high * Math.exp(-Math.max(0, R - 230) / 1000)); if (H < 2.5 || Math.hypot(x - c.x, z - c.z) > 2400) continue; const up = Math.sqrt(19.6 * Math.min(H, 45)) * (0.65 + 0.95 * steep), j = (s) => (Math.random() - 0.5) * s, few = clamp(1.5 - Math.hypot(x - c.x, z - c.z) / 1200, 0.35, 1); // fewer far away
        for (let i = 0; i < (10 + 52 * steep) * few; i++) { const tall = Math.random() ** 1.5; this.effects.emit('mist', x + j(44) - ox * (6 + 10 * steep), H * (0.2 + Math.random() * 0.5), z + j(44) - oz * (6 + 10 * steep), ox * (4 - 9 * steep) + j(9), up * (0.4 + (1.15 + 0.35 * steep) * tall), oz * (4 - 9 * steep) + j(9), (4 + H * (0.36 + 0.3 * steep) * Math.random()) * (1.3 - 0.6 * tall), 2 + Math.random() * 2.4, 1.6 + 0.6 * steep, 0.62); };
        for (let i = 0; i < (6 + 34 * steep) * few; i++) this.effects.emit('spray', x + j(36) - ox * 4, H * 0.4, z + j(36) - oz * 4, j(9) - ox * 3, up * (0.6 + Math.random() * 0.8), j(9) - oz * 3, 0.7 + Math.random() ** 2 * 2.6, 2 + Math.random() * 2, 1.2, 0.6);
      }
      if (w.of) { // thrown back by a shore: it is felt, and spray blows off it, but it is no news
        const k = Math.exp(-((gap / 80) ** 2)) * clamp(1 + c.y / 60, 0, 1) * left * Math.exp(-R / 1100); this.shake = Math.max(this.shake, k * 0.5); if (!this.under) this.blow(w, R, age, dt, c); continue;
      }
      if (!w.size) { // the great wave is slower, and far wider
        const k = Math.exp(-R / 1000) * clamp(1 + c.y / 90, 0, 1) * left; if (was > 150 && gap <= 150) this.onTide?.(k); this.shake = Math.max(this.shake, 0.4 * k * Math.exp(-((gap / 120) ** 2))); continue;
      }
      if (was > 90 && gap <= 90) this.onTide?.(Math.exp(-R / (1100 * w.size)) * clamp(1 + c.y / 70, 0, 1) * left);
      const k = Math.exp(-((gap / 70) ** 2)) * clamp(1 + c.y / 60, 0, 1) * left; if (k > 0.05) this.shake = Math.max(this.shake, k * 0.7);
      // Spray torn off the crest, near enough to see
      if (this.under || gap > 1600 || gap < -1600) continue; const mid = Math.atan2(c.x - w.x, c.z - w.z), top = tideAt(R, age, w.size);
      if (top > 3) for (let i = dt * 1100; Math.random() < i; i--) {
        const a = mid + (Math.random() - 0.5) * Math.min(6.28, 1500 / R), sin = Math.sin(a), cos = Math.cos(a); let r = R - 12 + Math.random() * 14; const lag = wayOf(w, w.x + sin * r, w.z + cos * r).r - r; r -= lag; if (r < 0) continue;
        const q = wayOf(w, w.x + sin * r, w.z + cos * r), h = top * q.k; if (h < 3 || Math.abs(q.r - R) > 16) continue;
        this.effects.emit('mist', w.x + sin * r, h * (0.7 + Math.random() * 0.35), w.z + cos * r, q.x * 40, 3 + Math.random() * 9, q.z * 40, 3 + Math.random() ** 2 * 11, 1 + Math.random() * 1.8, 1.2, 0.3);
      }
    }
  }

  // Spray off the crest of a wave on its way back from the shores
  blow(w, R, age, dt, c) {
    const { starts } = w.field, top = w.size ? tideAt(R, age, w.size) : GREAT.high * Math.exp(-Math.max(0, R - 230) / 1000); if (top * 0.5 < 3 || starts[0][0] > R) return;
    for (let i = dt * 420; Math.random() < i; i--) {
      const [born, x, z, , ox, oz] = starts[Math.floor(Math.random() * starts.length)], s = R - born; if (s < 0 || s > 900) continue; const X = x + ox * s + (Math.random() - 0.5) * 40, Z = z + oz * s + (Math.random() - 0.5) * 40, q = wayOf(w, X, Z), h = top * q.k;
      if (h < 3 || Math.abs(q.r - R) > 22 || Math.hypot(X - c.x, Z - c.z) > 1600) continue; this.effects.emit('mist', X, h * (0.7 + Math.random() * 0.5), Z, q.x * 30, 3 + Math.random() * 8, q.z * 30, 2.5 + Math.random() ** 2 * 8, 1 + Math.random() * 1.6, 1.2, 0.3);
    }
  }

  // The lens has just gone through the surface
  crossed(up) {
    this.onCross?.(up);
    if (up) return;
    const c = this.camera.position, v = this.view, R = Math.random;
    for (let i = 0; i < 90; i++) { // air dragged down with it
      const d = 4 + R() * 9, a = v.yaw + (R() - 0.5) * 1.3;
      this.effects.emit('bubble', c.x + Math.sin(a) * d, c.y - 3 + R() * 3.5, c.z - Math.cos(a) * d, (R() - 0.5) * 1.5, 0.5 + R(), (R() - 0.5) * 1.5, 0.04 + R() * 0.12, 0.8 + R() * 1.3, 0.1, 0.55);
    }
  }
  render() { if (this.bare) { this.bare(); return; } this.wakes.lay(this.camera, this.renderer.domElement.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360)), this.time); drawWaves(this.renderer, this.time, this.quality === 'low' ? 0.6 : 1); this.ocean.userData.choose(); this.light(false); const c = this.camera.position, under = c.y < waveHeight(c.x, c.z, this.time) + 3; /* with the glass half under too */ if (this.under || (under && !shared.uShadeOn.value)) shadeBelow(this.renderer, shared.uBent.value, this.objects.values(), this.seabed, daylight(shared.uEye.value.y) * this.sunny * this.openSky); drawSeaLight(this.renderer, this.camera, this.quality, { clear: this.openSky, sun: this.sunny, under, hue: this.sun.color, floor: this.terrain.heightAt(shared.uEye.value.x, shared.uEye.value.z) }); drawMirror(this.renderer, this.scene, this.camera, this.time, this.quality); this.waterline.render(this.scene, this.camera, this.time, (under) => this.light(under)); this.deepNuke.post(this.renderer, this.camera, this.under, this.chase?.dp ? 0.25 : 1); }

  // World position to screen pixels; `behind` is true when it is out of view
  project(x, y, z, out = {}) {
    const p = (this.tmp ??= new THREE.Vector3()).set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
    const behind = p.z > -1;
    p.applyMatrix4(this.camera.projectionMatrix);
    const s = behind ? -1 : 1;
    out.x = (p.x * s * 0.5 + 0.5) * window.innerWidth;
    out.y = (-p.y * s * 0.5 + 0.5) * window.innerHeight;
    out.behind = behind;
    out.on = !behind && Math.abs(p.x) < 1 && Math.abs(p.y) < 1;
    return out;
  }
}
