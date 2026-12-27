// The 3D view: owns the renderer and camera and draws whatever the latest game state contains.
import * as THREE from 'three';
import { coarseness } from './coarse.js';
import { createTowed, createBait, createTether } from './guards.js';
import { SUB, ROCKETS, HELI, WARSHIP, TOMAHAWK, MISSILE, clamp, wrapAngle, TIDE, tideAt } from '../sim/constants.js';
import { daytime } from './day.js';
import { daylight, shared, SUN, waveHeight, createSky, createOcean, createSnow, createShafts, greatAt, rolling, waves, crestOf, wayOf, landfalls, startTide, useTerrain, moveWaves, drawWaves, GREAT } from './water.js';
import { createSeabed } from './seabed.js';
import { hullPoint } from './hull.js';
import { PODS, podAt, muzzle } from '../sim/pods.js';
import { createSubmarine, createCanister, loadSubmarine, ARRAY_PORT } from './boat.js';
import { SILOS, BUOYHATCH } from '../sim/ports.js';
import { createTorpedo, createMissile, createCapsule, createIcbm, createStage, createDart, createSeaRocket, createBooster, createScrap } from './submarine.js';
import { createNeedle } from './needle.js';
import { createWaterline } from './waterline.js';
import { createSonar } from './sonar.js';
import { createDrone } from './drone.js';
import { createPlane, createHeli, createBuoy, createLightTorpedo, createHellfire } from './aircraft.js';
import { createShip, createWhale, createContainer } from './traffic.js';
import { loadAirModels } from './airmodels.js';
import { createWarship, loadWarship, warshipReady } from './warship.js';
const createCow = () => createWhale(1.05), createCalf = () => createWhale(0.55);
import { createArray } from './array.js';
import { createMine } from './mine.js';
import { createDecoy } from './decoy.js';
import { createSurvey } from './survey.js';
import { createEchoes } from './echoes.js';
import { createBreakup } from './breakup.js';
import { createEffects } from './effects.js';
import { createWarmUp } from './warm.js';
import { createDeepNukes, rideSea } from './deepnuke.js';
import { createOrbital } from './orbitalglue.js';
import { duskOrder } from './glow.js';
import { createWakes, pushAt, halfAt, STEM, DRAUGHT } from './wake.js';
import { createFlares } from './flares.js';

const ABOVE = { fog: [0.75, 0.82, 0.87], up: [0.4, 0.6, 0.8] };
const SHALLOW = { fog: [0.055, 0.33, 0.43], up: [0.2, 0.6, 0.7] };
const DEEP = { fog: [0.005, 0.023, 0.038], up: [0.008, 0.04, 0.066] };
const lerp3 = (out, a, b, t) => out.setRGB(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, THREE.LinearSRGBColorSpace);


const SALVO = WARSHIP.salvo;
const STILL = { h: 0, x: 0, y: 0, z: 0 };
export class Stage {
  constructor(canvas, terrain) {
    this.terrain = terrain; useTerrain(terrain);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.debug.checkShaderErrors = !!(import.meta.env.DEV || import.meta.env.VITE_DEBUG); // asking makes the game wait for the graphics card
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setTransparentSort(duskOrder);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x88aacc, 0.0002);
    this.camera = new THREE.PerspectiveCamera(58, 1, 1, 12000);
    this.camera.rotation.order = 'YXZ';

  }

  // Builds the world. `step` is called before each part with how far along it is, from 0 to 1.
  async build(step) {
    const { terrain } = this, boat = loadSubmarine(), model = Promise.all([loadWarship().catch((e) => console.warn('No destroyer model', e)), loadAirModels().catch((e) => console.warn('No aircraft models', e))]); // fetched while the rest is made
    boat.catch(() => {}); // waited for below
    await step(0, 'Filling the ocean');
    this.sun = new THREE.DirectionalLight(0xfff0d8, 3);
    this.sun.position.copy(SUN);
    this.sky = new THREE.HemisphereLight(0xbfd8ee, 0x3a4238, 1);
    this.scene.add(this.sun, this.sky);
    const skyDome = createSky();
    this.scene.environment = this.makeEnvironment();
    this.ocean = createOcean();
    this.shafts = createShafts();
    this.snow = createSnow();
    this.scene.add(skyDome, this.ocean, this.shafts, this.snow);
    await step(0.25, 'Raising the islands');
    const seabed = (this.seabed = createSeabed(terrain));
    this.scene.add(seabed);
    await step(0.6, 'Building the submarines');
    await boat;
    this.sonar = createSonar(this.scene, terrain, seabed.userData.rocks);
    this.survey = createSurvey(this.scene, terrain, seabed.userData.rocks);
    this.echoes = createEchoes(this.scene, terrain, this.sonar);
    await step(0.85, 'Mixing the bubbles');
    this.effects = createEffects(this.scene, terrain); this.deepNuke = createDeepNukes(this.scene, this.effects, terrain); this.torches = createFlares(this.scene, this.effects); this.orbital = createOrbital(this);
    this.breakup = createBreakup(this); this.wakes = createWakes(this.scene);

    this.waterline = createWaterline(this.renderer);

    this.view = { yaw: 0, pitch: -0.16, dist: 135, zoom: 0, side: 0 }; // side: 1 keeps the camera above the water, -1 below, 0 follows the boat
    this.focus = new THREE.Vector3();
    this.shake = 0;
    this.objects = new Map();
    this.blasts = new Set(); this.adrift = []; this.wrecks = []; this.debris = []; this.scraps = []; this.flotsam = []; this.shells = []; this.streams = []; this.volleys = []; this.bursts = []; this.gone = new Set(); this.kill = this.chase = null; // chase: the torpedo or missile the camera is following
    this.rocket = new THREE.PointLight(0xffa860, 0, 420, 1.2); this.scene.add(this.rocket);
    this.time = 0;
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
    this.quality = coarseness.quality = q; this.coarse = coarseness;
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

  discard(o) { this.scene.remove(o); o.userData.dispose?.(); if (o.isPoints) o.geometry.dispose(); }
  clear() {
    this.blasts = new Set(); this.deepNuke?.clear(); this.orbital?.clear(); this.torches?.clear(); this.wakes?.clear();
    for (const o of this.objects.values()) this.discard(o);
    this.objects.clear();
    for (const w of this.wrecks) if (w.o) { this.scene.remove(w.o); w.o.userData.dispose(); }
    this.wrecks = []; this.breakup.clear(); this.doomed = null;
    for (const b of this.debris) this.scene.remove(b.o);
    for (const b of this.scraps) this.scene.remove(b.o);
    for (const b of this.flotsam) this.scene.remove(b.o);
    this.flotsam = []; this.shells = []; this.streams = []; this.volleys = []; this.bursts = [];
    for (const a of this.adrift) this.discard(a.o);
    this.adrift = []; this.debris = []; this.scraps = []; this.gone.clear(); this.scan = this.kill = this.chase = this.chaseFrom = this.scanFrom = this.killFrom = this.chaseEnd = null; this.shake = this.rocketOn = this.nextChirp = 0;
    this.effects.clear(); this.clearDots(); this.waterline.clear(); this.side = 0;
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
    o.userData.scars(e.sc); const bays = [e.bay, ...(e.bays ?? []), ...(e.hs ?? [])].filter(Boolean); o.userData.ports(e.pt, bays, dt); o.userData.pod(e.pd, dt);
    for (const bay of bays) if (!bay[2] && bay[1] < 1 && e.y < -4) { // air trapped under the door streams out as it lifts
      const [x, , z] = SILOS[bay[0]], p = (this.tmp7 ??= new THREE.Vector3());
      for (let i = dt * 130 * (1.1 - bay[1]); Math.random() < i; i--) { p.set(x + (Math.random() - 0.5) * 2.2, 6 + bay[1] * 0.6, z + (Math.random() - 0.5) * 2.2).applyMatrix4(o.matrixWorld); this.effects.emit('bubble', p.x, p.y, p.z, (Math.random() - 0.5) * 2, 1 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.25 + Math.random() * 0.5, 3.5, 0.5, 0.75); }
    }
    this.leak(o, e, dt);
    const depth = -e.y;
    const great = this.greatLift(e.x, e.y, e.z); o.position.y += great.y; o.position.x += great.x; o.position.z += great.z;
    if (depth < 14) { // ride the swell near the surface
      const k = clamp(1 - Math.abs(depth) / 14, 0, 1), s = Math.sin(e.h) * 35, c = -Math.cos(e.h) * 35;
      const bow = waveHeight(e.x + s, e.z + c, this.time), stern = waveHeight(e.x - s, e.z - c, this.time);
      o.position.y += ((bow + stern) / 2 - great.h) * 0.55 * k;
      o.rotation.x += ((bow - stern) / 70) * 0.5 * k;
      o.rotation.z += Math.sin(this.time * 0.7 + e.x * 0.01) * 0.018 * k;
    }
    o.userData.animate(dt, { speed: e.v, rudder: e.rud ?? 0, climb: clamp((e.vy ?? 0) / 8, -1, 1), depth });
    this.subWake(o, e, dt); this.surfacing(o, e, dt); this.tow(key, o, e, seen, dt);
    return o;
  }

  // The great wave from a deep blast lifts what is near the surface with it, and less the deeper it is. h: how high the sea itself stands there
  greatLift(x, y, z) {
    if (!rolling()) return STILL; const g = greatAt(x, z, this.time), k = clamp(1 + y / 90, 0, 1);
    return { h: g.h, x: g.x * g.push * 0.5 * k, y: g.h * k, z: g.z * g.push * 0.5 * k };
  }

  // A cargo ship with its bow wave and wake, or a whale
  drawTraffic(q, seen, dt) {
    const p = this.camera.position, far = Math.hypot(q.x - p.x, q.z - p.z), fx = this.effects, sin = Math.sin(q.h), cos = Math.cos(q.h), j = (k) => (Math.random() - 0.5) * k;
    if (!q.k) { if (far > (q.pl ? 2600 : p.y < 0 ? 800 : 1500)) return;
      const o = this.place('q' + q.i, createWhale, q, seen), u = o.userData, wash = q.y > -3 && q.y < 0 ? waveHeight(q.x, q.z, this.time) * 0.4 : 0; o.position.y += wash;
      if (q.y > -1) { o.rotation.z = Math.min(1.6, (u.roll = (u.roll ?? 0) + dt * 0.8)); for (let n = 160 * dt; Math.random() < n; n--) fx.emit('spray', q.x + j(5), Math.max(0.2, q.y - 3 + j(3)), q.z + j(5), j(3), 1 + j(3), j(3), 0.5 + Math.random() * 0.8, 1.3, 1, 0.5); if (!u.up) { u.up = true; fx.splash(q.x, q.z, 0.2); } } else { u.up = false; u.roll = 0; }
      for (let n = 0; n < (q.c ?? 0); n++) { // the rest of its pod keeps close, each a little behind and to one side
        const calf = n === 2, s = n % 2 ? -1 : 1, t = this.time * 0.13 + n * 2 + q.i, a = 9 + n * 5 + Math.sin(t) * 3, b = calf ? 4 : s * (9 + Math.cos(t * 0.8) * 2.5), y = Math.min(-1.4, (q.y > -1 ? -4 : q.y) + (calf ? 1.8 : Math.sin(t * 1.3) * 2.5 - 1)), x = q.x - sin * a + cos * b, z = q.z + cos * a + sin * b;
        this.place('q' + q.i + '.' + n, calf ? createCalf : createCow, { x, y: Math.max(y, this.terrain.heightAt(x, z) + 3), z, h: q.h + Math.sin(t) * 0.07, p: (q.y > -1 ? 0 : q.p) + Math.cos(t * 1.3) * 0.05 }, seen);
      }
      return;
    }
    if (p.y < 0 && far > 900) return; // lost in the murk
    const war = q.w && warshipReady(), o = this.place('q' + q.i, war ? createWarship : createShip, q, seen), sway = clamp(1 + q.y / 12, 0, 1), L = war ? 0.78 : 1, B = war ? 0.68 : 1;
    if (war) o.userData.animate(dt, q, far); else o.userData.animate(dt, clamp(q.v / 5, 0, 1)); o.userData.damage(q); o.userData.long = L; o.userData.wide = B; o.userData.war = !!q.w;
    { const s = rideSea(o.userData.sea ??= {}, q.x, q.z, q.h, dt, this.time); o.position.x += s.dx * sway; o.position.y += s.y * sway; o.position.z += s.dz * sway; o.rotation.x += s.p * sway; o.rotation.z -= s.r * sway; } // it rides the sea with all its weight
    if (far > 2800) return;
    if (q.ht || q.lo) this.shipSuffers(o, q, dt);
    if (far > 1800 || q.y < -8) return;
    if (war) { this.warWater(o, q, dt, far); return; }
    if (q.v < 0.8) return;
    for (let n = 110 * dt; Math.random() < n; n--) {
      const s = Math.random() < 0.5 ? 1 : -1, d = Math.random(), z = (-100 + d * 195) * L, x = s * (3 + 11.5 * Math.min(1, d * 4)) * B; // along the hull from the stem
      if (p.y > -30) fx.emit('foam', q.x - sin * z + cos * x, 0.3, q.z + cos * z + sin * x, cos * s * 2.2, 0, sin * s * 2.2, 1.5 + Math.random() * 2.5, 5 + Math.random() * 6, 1.6, d < 0.12 ? 0.4 : 0.14);
      const a = 96 * L + Math.random() * 6, w = j(16 * B); // churned up astern
      if (p.y > -30) fx.emit('foam', q.x - sin * a + cos * w, 0.3, q.z + cos * a + sin * w, j(1), 0, j(1), 3 + Math.random() * 3, 10 + Math.random() * 12, 1.3, 0.24);
      if (p.y < 2 && Math.random() < 0.7) fx.emit('bubble', q.x - sin * (91 * L + j(3)) + cos * j(6), -6 + j(6), q.z + cos * (91 * L + j(3)) + sin * j(6), j(1.5) - sin * 2, 0.7, j(1.5) + cos * 2, 0.15 + Math.random() * 0.5, 4 + Math.random() * 4, 0.5, 0.5);
    }
  }
  // Fire and smoke from the wrecked cargo, water boiling round the hull as it fills, and air pouring out on its way down
  shipSuffers(o, q, dt) {
    const fx = this.effects, r = (k) => (Math.random() - 0.5) * k, v = (this.tmp10 ??= new THREE.Vector3()), L = o.userData.long, B = o.userData.wide, spots = (q.ht ?? []).filter((h) => h[4] > 0).slice(-3); o.updateMatrixWorld();
    if (q.fv > 0 && this.camera.position.y > -12) for (const h of spots.length ? spots : [[0, 14, -30 * L, 6], [4 * B, 14, 20 * L, 6]]) {
      v.set(h[0] + r(h[3] * 1.6), Math.max(10, h[1]) + 1, h[2] + r(h[3] * 2.4)).applyMatrix4(o.matrixWorld); if (v.y < 0.5) continue;
      const size = (h[4] === 2 ? 0.5 : 1) * (0.5 + 0.7 * q.fv);
      for (let n = dt * 26; Math.random() < n; n--) fx.emit('fire', v.x + r(3), v.y, v.z + r(3), r(2) + 1.5, 5 + Math.random() * 7, r(2), (1.8 + Math.random() * 3.4) * size, 0.6 + Math.random() * 0.8, 1.2, 0.95);
      for (let n = dt * 9; Math.random() < n; n--) fx.emit('soot', v.x + r(3), v.y + 5, v.z + r(3), 3.5 + r(2), 9 + Math.random() * 6, 1.5 + r(2), (4 + Math.random() * 4) * size, 9 + Math.random() * 6, 3.2, 0.62);
    }
    const deep = q.y < -14, busy = q.lo ? (deep ? 1 : 0.7) : 0.15; if (q.y < -200 && q.v < 0.1 && this.floorAt?.(q.x, q.z) > q.y - 14) return;
    for (let n = dt * 90 * busy; Math.random() < n; n--) { v.set(r(24 * B), deep ? r(14) : -3 - Math.random() * 6, r(175 * L)).applyMatrix4(o.matrixWorld); fx.emit('bubble', v.x, Math.min(-0.5, v.y), v.z, r(2), 3 + Math.random() * 5, r(2), 0.5 + Math.random() * 1.6, 4 + Math.random() * 4, 0.7, 0.7); }
    if (q.lo && q.y < -4 && q.y > -70) for (let n = dt * 60; Math.random() < n; n--) { v.set(r(34 * B), 0, r(185 * L)).applyMatrix4(o.matrixWorld); fx.emit('foam', v.x, 0.3, v.z, r(3), 0, r(3), 3 + Math.random() * 6, 5 + Math.random() * 5, 1.5, 0.4); }
    if (q.lo && q.y > -30 && Math.random() < dt * 1.4) { v.set(r(20 * B), 8, r(170 * L)).applyMatrix4(o.matrixWorld); if (v.y < 3) fx.splash(v.x, v.z, 0.1 + Math.random() * 0.12); } // hatches blowing out
  }
  // Something has hit a ship: bits of it fly, and containers go into the sea, where they float for a while
  shipHit(e) {
    const o = this.objects.get('q' + e.i), out = (this.tmp11 ??= new THREE.Vector3()).set(0, 1, 0);
    const small = e.k === 'rocket' || e.k === 'gun'; this.scatter(e, small ? 4 : 11, small ? 1 : 2.2, out, small ? 14 : 30);
    if (o && !o.userData.war && e.k !== 'torpedo') this.overboard(e.x, e.z, e.k === 'rocket' ? 1 : 7, 26);
  }
  // The destroyer in the sea: its wake, the spray off its bow, and what happens when a great wave has thrown it up and it comes down again
  warWater(o, q, dt, far) {
    const fx = this.effects, key = 'q' + q.i, u = o.userData, sin = Math.sin(q.h), cos = Math.cos(q.h), j = (a) => (Math.random() - 0.5) * a, slope = Math.sin(o.rotation.x), p = o.position;
    const place = (s, L) => [p.x + sin * (STEM - s) + cos * L, p.z - cos * (STEM - s) + sin * L]; // s metres behind the stem, L to starboard
    const deep = (s) => { const [x, z] = place(s, 0); return waveHeight(x, z, this.time) - (p.y + slope * (STEM - s)) + DRAUGHT; }; // how far the keel is under water there
    const bow = deep(4), was = u.water ??= { bow, parts: [8, 34, 72, 110, 138].map((s) => ({ s, deep: deep(s), low: 9 })), slams: [], wet: 0 }, sunk = q.lo || q.br, dive = dt > 0 ? (bow - was.bow) / dt : 0; was.bow = bow;
    this.wakes.follow(key, p, q.h, sunk ? 0 : q.v, clamp(bow / DRAUGHT, 0, 2), dt, this.time);
    if (dt <= 0 || sunk) return;
    // Spray off the stem and the lip of the bow wave, more when the bow digs into a sea
    const push = pushAt(q.v), H = this.wakes.height(key), near = clamp(1.4 - far / 1300, 0.15, 1), dig = clamp(dive / 3, 0, 1.5) * (bow > 5 ? 1 : 0), side = () => (Math.random() < 0.5 ? 1 : -1);
    if (H > 0.4 && this.camera.position.y > -2) {
      for (let n = (70 + 1300 * push * push) * (1 + 1.5 * dig) * near * dt; Math.random() < n; n--) {
        const a = side(), s = 1.5 + Math.random() ** 1.5 * 24, tall = H * Math.exp(-Math.max(0, s - 7) / (12 + 2.2 * H)) * Math.min(1, s / 5), [x, z] = place(s, a * (halfAt(s) + 0.5 + s * 0.06 + tall * (0.5 + Math.random() * 0.9))), w = 2 + 5.5 * push * Math.random(), y = waveHeight(x, z, this.time), fall = 0.45 + 0.3 * Math.random();
        fx.emit('spray', x + j(1), y + tall * (0.45 + 0.45 * Math.random()), z + j(1), cos * a * w + sin * q.v * fall, 0.4 + Math.random() ** 2 * (1.5 + 4.5 * push + 7 * dig), sin * a * w - cos * q.v * fall, 0.15 + Math.random() ** 2 * (0.7 + 1.1 * push), 0.6 + Math.random() * 0.8, 1.6, 0.35 + 0.4 * Math.random());
      }
      for (let n = 26 * (push * push + dig) * near * dt; Math.random() < n; n--) { const a = side(), s = 2 + Math.random() * 16, [x, z] = place(s, a * (halfAt(s) + 1.5)); fx.emit('mist', x, waveHeight(x, z, this.time) + H * 0.5, z, cos * a * 4 + sin * q.v * 0.5, 2 + 3 * push + 5 * dig, sin * a * 4 - cos * q.v * 0.5, 1.6 + Math.random() * 2, 1 + Math.random(), 1.8, 0.16 + 0.12 * dig); }
      for (let n = 90 * push * near * dt; Math.random() < n; n--) { const [x, z] = place(151 + Math.random() * 9, j(13)); fx.emit('spray', x, waveHeight(x, z, this.time) + 0.2, z, j(3), 1 + Math.random() * 3 * push, j(3), 0.4 + Math.random() * 0.8, 0.8 + Math.random() * 0.7, 1.4, 0.3); } // boiling up over the screws
    }
    if (this.camera.position.y < 2) for (let n = (20 + 60 * push) * dt; Math.random() < n; n--) { const [x, z] = place(142 + j(3), j(6)); fx.emit('bubble', x, -6 + j(4), z, j(1.5) - sin * 2, 0.7, j(1.5) + cos * 2, 0.15 + Math.random() * 0.5, 4 + Math.random() * 4, 0.5, 0.5); }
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
        const a = side(), off = (Math.random() + Math.random() + Math.random() - 1.5) * 38, s = m.s + off; if (s < 0 || s > 156) continue;
        const [x, z] = place(s, a * (halfAt(s) + 0.5 + Math.random() * 3)), e = 1 - Math.min(1, Math.abs(off) / 48), f = Math.random(), out = (7 + 21 * f) * r, up = (3 + 24 * (1 - f * 0.7) * Math.random() ** 1.3) * r * (0.3 + 0.7 * e);
        fx.emit('spray', x + j(3), waveHeight(x, z, this.time), z + j(3), cos * a * out + sin * q.v * 0.6 + j(4), up, sin * a * out - cos * q.v * 0.6 + j(4), (0.5 + Math.random() ** 2 * 3.4) * (0.55 + 0.45 * r), 1.3 + Math.random() * 1.6 * r + r, 1.7, 0.3 + Math.random() * 0.4);
      }
      for (let n = (330 * k * near * dt * (0.3 + 1.4 * left * left)) / T; Math.random() < n; n--) { // the heavy white mass of it, close to the hull
        const a = side(), off = (Math.random() + Math.random() - 1) * 34, s = m.s + off; if (s < 0 || s > 156) continue; const [x, z] = place(s, a * (halfAt(s) + 1 + Math.random() * 4)), f = Math.random();
        fx.emit('mist', x, waveHeight(x, z, this.time) + 1, z, cos * a * (6 + 16 * f) * r + sin * q.v * 0.6, (3 + Math.random() * 17 * (1 - 0.6 * f)) * r, sin * a * (6 + 16 * f) * r - cos * q.v * 0.6, (2.2 + Math.random() * 4.2) * (0.5 + 0.5 * r), 1.3 + Math.random() * 2, 1.7, 0.55);
      }
      return m.t < T;
    });
    // Water running off the bottom and the sides while it hangs in the air
    if (was.wet > 0) {
      const outside = was.parts.filter((b) => b.deep < 1.2); if (!outside.length) was.wet = Math.max(0, was.wet - dt);
      else for (let n = 260 * near * dt * outside.length; Math.random() < n; n--) { const b = outside[Math.floor(Math.random() * outside.length)], s = clamp(b.s + j(36), 1, 150), a = side(), [x, z] = place(s, a * halfAt(s) * (0.3 + 0.7 * Math.random())), keel = p.y + slope * (STEM - s) - DRAUGHT; fx.emit('sheet', x, keel + Math.random() * 6, z, sin * q.v * 0.7 + j(1), -1 - Math.random() * 3, -cos * q.v * 0.7 + j(1), 0.8 + Math.random() * 2.2, 0.8 + Math.random() * 0.8, 0.6, 0.4); }
    }
  }
  // ---- the destroyer's weapons ----
  // Its torpedo rocket: a hatch opens, fire comes up out of the deck and smoke rolls over it
  warRocket(e) {
    const o = this.objects.get('q' + e.i), fx = this.effects, r = (k) => (Math.random() - 0.5) * k; o?.userData.launch?.(e.n);
    fx.ignite(e.x, 11, e.z); for (let i = 0; i < 60; i++) fx.emit('smoke', e.x + r(4), 9 + Math.random() * 5, e.z + r(4), r(14), 3 + Math.random() * 12, r(14), 2.5 + Math.random() * 3, 5 + Math.random() * 4, 2.4, 0.5);
  }
  warTube(e) { const o = this.objects.get('q' + e.i); if (!o?.userData.tubes) return; o.userData.tubes(e.sd); const p = o.localToWorld(new THREE.Vector3(e.sd * 10, 8.6, 29)); for (let i = 0; i < 16; i++) this.effects.emit('smoke', p.x, p.y, p.z, Math.cos(o.rotation.y) * e.sd * 6 * Math.random(), 1 + Math.random(), -Math.sin(o.rotation.y) * e.sd * 6 * Math.random(), 0.7, 1.6, 2, 0.4); }
  warGun(e) {
    const fx = this.effects, d = Math.hypot(e.tx - e.x, e.tz - e.z) || 1, dx = (e.tx - e.x) / d, dz = (e.tz - e.z) / d, r = (k) => (Math.random() - 0.5) * k; this.objects.get('q' + e.i)?.userData.fire?.();
    fx.muzzle(e.x, e.y, e.z, dx, dz); for (let i = 0; i < 26; i++) fx.emit('smoke', e.x, e.y, e.z, dx * 26 * Math.random() + r(4), r(3) + 1, dz * 26 * Math.random() + r(4), 1.4 + Math.random() * 1.6, 2 + Math.random() * 2.5, 2.2, 0.4);
    this.shells.push({ x: e.x, y: e.y, z: e.z, X: e.tx, Z: e.tz, T: e.t, t: 0 });
  }
  warShell(e) { if (e.h) this.effects.explosion(e.x, 4, e.z, 'pop'); else if (e.y !== undefined) this.effects.explosion(e.x, e.y + 2, e.z, 'puff'); else this.effects.splash(e.x, e.z, 0.24); }
  // One of its close-in guns: a stream of tracer that follows the missile
  warGuard(e) { this.streams.push({ i: e.i, n: e.n, m: e.m, at: new THREE.Vector3(e.x, e.y, e.z), was: null, t: 0, made: 0 }); }
  // Ten rockets against a torpedo: the launcher swings round, they leave one after the other and come down spread out
  warSalvo(e) { this.volleys.push({ ...e, t: 0, gone: 0, shots: Array.from({ length: 10 }, (_, k) => ({ t0: SALVO.ready - 0.25 + k * 0.075, dx: (Math.random() - 0.5) * 44, dz: (Math.random() - 0.5) * 44 })) }); }
  drawVolleys(dt) {
    const fx = this.effects, r = (k) => (Math.random() - 0.5) * k, v = (this.tmp13 ??= new THREE.Vector3());
    this.volleys = this.volleys.filter((s) => {
      s.t += dt; const o = this.objects.get('q' + s.i); let left = 0;
      const tube = o?.userData.rockets?.(s.n, Math.atan2(s.x - o.position.x, -(s.z - o.position.z)) + o.rotation.y, 0.62, Math.min(1, dt * 7));
      for (const [k, m] of s.shots.entries()) {
        const f = (s.t - m.t0) / (s.T - SALVO.ready + 0.25); if (m.done) continue; left++; if (f < 0) continue;
        if (!m.from) { m.from = (tube ? tube(k, v) : v.set(s.x, 12, s.z)).clone(); m.x = m.from.x; m.y = m.from.y; m.z = m.from.z; const d = Math.hypot(s.x - m.x, s.z - m.z) || 1; m.dx0 = (s.x - m.x) / d; m.dz0 = (s.z - m.z) / d; for (let i = 0; i < 9; i++) fx.emit('smoke', m.x, m.y, m.z, -m.dx0 * (6 + Math.random() * 12) + r(4), r(3), -m.dz0 * (6 + Math.random() * 12) + r(4), 0.8 + Math.random(), 1.8 + Math.random() * 1.6, 2.2, 0.42); fx.emit('fire', m.x, m.y, m.z, 0, 0, 0, 2.2, 0.12, 1, 1); }
        if (f >= 1) { m.done = true; fx.splash(s.x + m.dx, s.z + m.dz, 0.2); fx.burst('bubble', 40, s.x + m.dx, Math.max(-14, s.y), s.z + m.dz, 14, 1, 3, { up: 6, alpha: 0.7, spread: 4 }); continue; }
        const d = Math.hypot(s.x - m.from.x, s.z - m.from.z), x = m.from.x + (s.x + m.dx - m.from.x) * f, z = m.from.z + (s.z + m.dz - m.from.z) * f, y = m.from.y * (1 - f) + d * 0.62 * f * (1 - f), n = Math.min(12, Math.ceil(Math.hypot(x - m.x, y - m.y, z - m.z) / 1.6));
        for (let i = 1; i <= n; i++) { const q = i / n; fx.emit('smoke', m.x + (x - m.x) * q, m.y + (y - m.y) * q, m.z + (z - m.z) * q, r(0.8), r(0.8), r(0.8), f < 0.45 ? 0.6 : 0.3, f < 0.45 ? 1.8 : 0.9, 1.9, f < 0.45 ? 0.36 : 0.12); }
        Object.assign(m, { x, y, z }); fx.emit('glow', x, y, z, 0, 0, 0, f < 0.45 ? 1.5 : 0.7, 0.06, 0, 1);
      }
      return left > 0;
    });
  }
  // The decoy it tows, and the noisemakers it has thrown into the sea
  drawBait(b, dt, seen) {
    const fx = this.effects, r = (k) => (Math.random() - 0.5) * k; if (b.tw) {
      const o = this.place('n' + b.i, createTowed, b, seen), ship = this.objects.get('q' + b.q); if (ship) { ship.updateMatrixWorld(); o.userData.haul((this.tmp14 ??= new THREE.Vector3()).set(0, 4.6, 77.6).applyMatrix4(ship.matrixWorld)); }
      for (let n = dt * 16; Math.random() < n; n--) fx.emit('bubble', b.x - Math.sin(b.h) * 2 + r(0.5), b.y + r(0.5), b.z + Math.cos(b.h) * 2 + r(0.5), r(0.6), 0.5, r(0.6), 0.06 + Math.random() * 0.16, 1.6, 0.4, 0.55); return;
    }
    const o = this.place('n' + b.i, createBait, b, seen); if (b.fl) { o.userData.can.rotation.set(this.time * 7 + b.i, 0, 0); return; }
    o.userData.can.rotation.set(Math.sin(this.time * 1.7 + b.i) * 0.12, this.time * 0.5, Math.sin(this.time * 1.3 + b.i) * 0.12); // it hisses, and the bubbles climb
    for (let n = dt * 85; Math.random() < n; n--) fx.emit('bubble', b.x + r(0.6), b.y - 0.4 + r(0.4), b.z + r(0.6), r(3.2), 1.5 + Math.random() * 2, r(3.2), 0.12 + Math.random() * 0.4, 2.5 + Math.random() * 2, 0.7, 0.7);
    if (this.camera.position.y > -20) for (let n = dt * 9; Math.random() < n; n--) fx.emit('foam', b.x + r(7), 0.3, b.z + r(7), r(1), 0, r(1), 1 + Math.random() * 1.6, 3.5, 1.4, 0.32);
  }
  drawFire(dt, flying) {
    this.drawVolleys(dt); this.step = dt; this.drawBursts();
    const fx = this.effects, r = (k) => (Math.random() - 0.5) * k;
    this.shells = this.shells.filter((s) => { s.t += dt; const k = s.t / s.T; if (k >= 1) return false; fx.emit('glow', s.x + (s.X - s.x) * k, s.y * (1 - k) + 4.9 * s.t * (s.T - s.t), s.z + (s.Z - s.z) * k, 0, 0, 0, 1.6, 0.09, 0, 1); return true; });
    this.streams = this.streams.filter((s) => {
      s.t += dt; const m = flying?.find((o) => o.i === s.m); if (m) { (s.was ??= new THREE.Vector3(m.x, m.y, m.z)).copy(s.at); s.at.set(m.x, m.y, m.z); } else if (s.t > 0.4) return false;
      const from = this.objects.get('q' + s.i)?.userData.guard?.(s.at, s.n); if (!from) return false; if (s.t < 0.25) return true; // swinging round
      const d = from.distanceTo(s.at), T = d / 900, lead = s.was && m && dt > 0 ? T / dt : 0, w = d * 0.02, to = (this.tmp12 ??= new THREE.Vector3()).copy(s.at); if (lead) to.addScaledVector(s.was.sub(s.at), -Math.min(lead, 200));
      for (const n = (s.t - 0.25) * 130; s.made < n; s.made++) {
        fx.emit('tracer', from.x, from.y, from.z, (to.x - from.x + r(w)) / T, (to.y - from.y + r(w)) / T, (to.z - from.z + r(w)) / T, 0.8, T * 1.15, 0, 1);
        if (s.made % 5 === 0) { fx.emit('fire', from.x, from.y, from.z, r(3), r(3), r(3), 1.3, 0.08, 1, 1); fx.emit('smoke', from.x, from.y, from.z, r(3), 1, r(3), 0.8, 1.6, 2, 0.25); }
      }
      return s.t < 1.2;
    });
  }
  overboard(x, z, count, spread) {
    for (let i = 0; i < count; i++) { const o = createContainer(), a = Math.random() * 6.28, d = 20 + Math.random() * spread; this.scene.add(o); this.flotsam.push({ o, x: x + Math.sin(a) * d, z: z + Math.cos(a) * d, y: 12 + Math.random() * 10, vy: 6 * Math.random(), a: Math.random() * 6.28, b: Math.random() * 6, t: 0, life: 70 + Math.random() * 60, low: 0.4 + Math.random() * 0.9 }); }
    while (this.flotsam.length > 36) this.scene.remove(this.flotsam.shift().o);
  }
  float(dt) {
    this.flotsam = this.flotsam.filter((b) => {
      b.t += dt;
      if (b.y > 0 && !b.wet) { b.vy -= 9.8 * dt; b.y += b.vy * dt; b.o.rotation.set(b.b + b.t * 2, b.a, b.t * 1.4); if (b.y <= 0) { b.wet = true; this.effects.splash(b.x, b.z, 0.1); } }
      else { b.wet = true; const gone = Math.max(0, b.t - b.life); b.y = waveHeight(b.x, b.z, this.time) * 0.8 - b.low - gone * 0.4; b.x += 0.3 * dt; b.o.rotation.set(Math.sin(this.time * 0.7 + b.a) * 0.12, b.a + b.t * 0.01, Math.sin(this.time * 0.9 + b.b) * 0.14 + 0.1); if (gone > 60) { this.scene.remove(b.o); return false; } }
      b.o.position.set(b.x, b.y, b.z); return true;
    });
  }
  // The sonar pulse of a whale: a ring through the water
  whalePulse(e) { this.effects.ping(e.x, e.y, e.z, 'whale', 520); }
  // A whale breathing out: a tall soft plume that drifts off
  spout(x, z) { for (let i = 0; i < 70; i++) { const h = Math.random(); this.effects.emit('mist', x + (Math.random() - 0.5) * 0.8, 0.8 + h * 2.5, z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.6 + 0.8, 3 + h * 7, (Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 0.9, 1.6 + Math.random() * 1.8, 1.1, 0.22); } }

  // The towed array, out of the tube on the outer edge of the starboard tail fin. Cut loose, it sinks away
  tow(key, o, e, seen, dt) {
    if (!(e.ar > 0)) return;
    const k = 'w' + key; let line = this.objects.get(k);
    if (!line) { line = createArray(); this.objects.set(k, line); this.scene.add(line); }
    seen.add(k); line.userData.out = e.ar; o.updateMatrixWorld();
    const from = (this.tmp8 ??= new THREE.Vector3()).set(...ARRAY_PORT).applyMatrix4(o.matrixWorld), back = (this.tmp9 ??= new THREE.Vector3()).set(0, 0, 1).transformDirection(o.matrixWorld);
    line.userData.follow(from, back, e.ar, e.v ?? 0, dt, this.floorAt ??= (x, z) => this.terrain.heightAt(x, z));
  }

  // Breaking the surface. The bow throws up water as it bursts through, water pours off whatever is in the
  // air, and the hull slams down in a sheet of spray. Everything scales with how fast the boat moves, so a
  // slow rise only drains quietly off the deck.
  surfacing(o, e, dt) {
    const u = o.userData, fx = this.effects, j = (k) => (Math.random() - 0.5) * k, vy = e.vy ?? 0;
    const cp = Math.cos(e.p), sp = Math.sin(e.p), sin = Math.sin(e.h), cos = Math.cos(e.h);
    const at = (s, side, up) => [e.x + sin * cp * s + cos * side, e.y + sp * s + up, e.z - cos * cp * s + sin * side]; // s metres forward of the middle
    const was = u.sea ??= { bow: 0, wet: 0 }, bow = e.y + sp * 50 + 4, speed = dt > 0 ? (bow - was.bow) / dt : 0;
    if (was.seen && was.bow < 0 && bow >= 0 && speed > 5) { // the bow bursts through
      const k = Math.min(1.4, speed / 14), [x, , z] = at(48, 0, 0);
      for (let i = 0; i < 420 * k; i++) { const a = Math.random() * 6.283, q = Math.random(); fx.emit('spray', x + Math.cos(a) * 6 * q, 0, z + Math.sin(a) * 6 * q, Math.cos(a) * (3 + 11 * q) * k + sin * e.v * 0.6, (6 + Math.random() * 22 * (1 - q * 0.6)) * k, Math.sin(a) * (3 + 11 * q) * k - cos * e.v * 0.6, 0.7 + Math.random() * 2.4, 1.8 + Math.random() * 2.6, 1.3, 0.35 + Math.random() * 0.35); }
      fx.foamPatch(x, z, 15 * k, 50); this.onSplash?.(e, 0.45 * k);
    }
    if (was.seen && bow < was.bow && speed < -5 && was.high > 9 && bow < 5) { // and slams back down
      const k = Math.min(1.5, (was.high - 4) / 14); was.high = 0;
      for (let i = 0; i < 900 * k; i++) {
        const side = Math.random() < 0.5 ? -1 : 1, s = -12 + Math.random() * 64, [x, , z] = at(s, side * 5, 0), out = (5 + Math.random() * 17) * k, up = (3 + Math.random() * 15) * k * (0.5 + 0.5 * Math.max(0, s) / 52);
        fx.emit('spray', x + j(3), 0, z + j(3), cos * side * out + sin * e.v * 0.5, up, sin * side * out - cos * e.v * 0.5, 0.8 + Math.random() * 3, 1.8 + Math.random() * 2.8, 1.5, 0.3 + Math.random() * 0.35);
      }
      for (let i = 0; i < 46 * k; i++) { const side = i % 2 ? 1 : -1, [x, , z] = at(Math.random() * 52, side * 9, 0); fx.emit('mist', x, 2, z, cos * side * 6, 3 + Math.random() * 6, sin * side * 6, 4 + Math.random() * 4, 2.5 + Math.random() * 2, 1.7, 0.3); }
      for (const s of [6, 24, 42]) { const [x, , z] = at(s, 0, 0); fx.foamPatch(x, z, 17, 34); }
      this.onSplash?.(e, 0.9 * k); this.shakeFrom(e, 1.1 * k);
    }
    was.high = bow > 0 ? Math.max(was.high ?? 0, bow) : 0;
    const top = e.y + Math.abs(sp) * 50 + 5; // the highest part of the hull
    if (top > 0.5 && (vy > 0.6 || speed > 2)) was.wet = Math.max(was.wet, clamp(Math.max(vy, speed) / 9, 0.18, 1)); else was.wet = Math.max(0, was.wet - dt / 5);
    if (was.wet > 0.02 && top > 0.5) {
      for (let n = dt * 760 * was.wet; Math.random() < n; n--) { // sheets of water running off the deck and sides
        const s = -48 + Math.random() * 98, side = Math.random() < 0.5 ? -1 : 1, a = 0.5 + Math.random() * 1.2, w = hullPoint(-s, a * side, 0.1, (this.tmp18 ??= new THREE.Vector3())), [x, y, z] = at(s, w.x, w.y);
        if (y > 0.6) fx.emit('sheet', x, y, z, cos * side * (1.5 + Math.random() * 2) + sin * e.v * 1.2, vy * 0.6 + Math.random(), sin * side * (1.5 + Math.random() * 2) - cos * e.v * 1.2, 2.4 + Math.random() * 3, 0.8 + Math.random() * 0.7, 0.6, 0.3 + 0.45 * was.wet);
      }
      const cut = Math.abs(sp) > 0.03 ? clamp(-e.y / sp, -52, 50) : null; // where the sloping hull meets the sea
      if (cut !== null) for (let n = dt * 260 * was.wet; Math.random() < n; n--) { const side = Math.random() < 0.5 ? -1 : 1, [x, , z] = at(cut + j(9), side * 6, 0); fx.emit(Math.random() < 0.5 ? 'foam' : 'spray', x, 0.3, z, cos * side * (3 + Math.random() * 5), 2 + Math.random() * 7 * was.wet, sin * side * (3 + Math.random() * 5), 1.4 + Math.random() * 2.6, 1.6 + Math.random() * 3, 1.6, 0.4); }
    }
    was.bow = bow; was.seen = true;
  }

  // Air, oil and smoke coming out of the holes
  leak(o, e, dt) {
    if (!e.sc?.length) return;
    o.updateMatrixWorld();
    const p = (this.tmp3 ??= new THREE.Vector3()), j = (k) => (Math.random() - 0.5) * k;
    for (const [z, a, r] of e.sc) {
      for (let n = dt * (e.hull < 40 ? 15 : 8); Math.random() < n; n--) {
        hullPoint(z + j(r), a, -0.6, p).applyMatrix4(o.matrixWorld);
        if (p.y < -0.5) this.effects.emit('bubble', p.x + j(1.5), p.y, p.z + j(1.5), j(4), 1, j(4), 0.4 + Math.random() * 1.1, 3 + Math.random() * 2, 0.7, 0.65);
        else if (Math.random() < 0.6) this.effects.emit('smoke', p.x, p.y + 0.5, p.z, j(2), 2, j(2), 1.6, 5, 3, 0.4);
      }
    }
  }

  // Bits of plating blown off, drifting down
  scrapsFrom(o, [z, a, r]) {
    o.updateMatrixWorld();
    const p = hullPoint(z, a, 1).applyMatrix4(o.matrixWorld), out = hullPoint(z, a, 12).applyMatrix4(o.matrixWorld).sub(p).normalize();
    this.scatter(p, 9, 2 + r * 0.3, out, 16);
  }
  scatter(p, count, size, out, speed) {
    const j = (k) => (Math.random() - 0.5) * k;
    for (let i = 0; i < count; i++) {
      const o = createScrap(); this.scene.add(o);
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
      b.o.position.set(b.x, b.y, b.z); b.o.rotation.set(b.a * (1 + b.t * 0.5), b.b * (1 + b.t * 0.35), b.a);
      b.o.visible = b.o.position.distanceTo(this.camera.position) > 8 + b.o.scale.x * 2; // never a sheet of black across the lens
      if (b.burn && b.t < b.burn) { // a burning piece leaves fire and black smoke behind it until the sea puts it out
        if (water) { b.burn = 0; this.effects.burst('spray', 26, b.x, 0.4, b.z, 3, 0.8, 1.4, { up: 9, growth: 1, alpha: 0.6 }); this.effects.foamPatch(b.x, b.z, 2.5, 5); }
        else for (let n = dt * 110; Math.random() < n; n--) { const k = Math.random() * dt, hot = Math.random() < 0.45; this.effects.emit(hot ? 'fire' : 'soot', b.x - b.vx * k, b.y - b.vy * k, b.z - b.vz * k, b.vx * (hot ? 0.7 : 0.1), b.vy * (hot ? 0.7 : 0.1), b.vz * (hot ? 0.7 : 0.1) + Math.random() - 0.5, (hot ? 0.5 : 0.6) + Math.random() * 0.9, hot ? 0.12 + Math.random() * 0.2 : 1.2 + Math.random() * 1.6, 1.9, hot ? 0.8 : 0.36); }
      }
      if (Math.random() < dt * 3 && water) this.effects.emit('bubble', b.x, b.y, b.z, 0, 0, 0, 0.4, 2.5, 0.5, 0.5);
      if (b.t < 22 && b.y > this.terrain.heightAt(b.x, b.z)) return true;
      this.scene.remove(b.o);
      return false;
    });
  }

  // The sea crushes the hull: it buckles, folds in within a third of a second, rebounds as a shock
  // and a cloud of bubbles, and what is left falls away in two pieces.
  implode(key, e) {
    this.gone.add(key);
    this.wrecks.push({ o: null, e: { h: 0, p: 0, r: 0, v: 0, ...e }, t: 0, crush: true });
  }
  crushStep(w, dt) {
    const e = w.e, fx = this.effects, before = w.t;
    const BUCKLE = 0.55, FOLD = 0.32, at = (t) => before < t && w.t + dt >= t;
    w.t += dt;
    if (!w.o) { w.o = createSubmarine(); w.o.userData.scars(e.sc); this.scene.add(w.o); }
    const k = Math.min(1, Math.max(0, (w.t - BUCKLE) / FOLD));
    w.o.position.set(e.x + (k ? 0 : (Math.random() - 0.5) * 0.35), e.y + (k ? 0 : (Math.random() - 0.5) * 0.35), e.z);
    w.o.rotation.set(e.p, -e.h, -e.r);
    w.o.userData.crush(0.1 * Math.min(1, w.t / BUCKLE) + 0.9 * k ** 2.2);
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
      stern.userData.scars(e.sc);
      for (const [o, from, to] of [[w.o, -99, -5], [stern, -5, 99]]) { o.userData.crush(1); o.userData.slice(from, to); }
      this.scene.add(stern);
      this.wrecks.push({ o: stern, e: { ...e, sink: 9, spin: 0.16, drift: -9 }, t: 0.01 });
      Object.assign(e, { sink: 11, spin: -0.2, drift: 7 });
      w.t = 0.01; w.crush = false;
    }
  }
  shakeFrom(p, amount) { this.shake = Math.max(this.shake, amount * Math.max(0, 1 - this.camera.position.distanceTo(p) / 1400)); }

  subWake(o, e, dt) {
    const fx = this.effects, f = Math.abs(e.v) / SUB.vmax, sin = Math.sin(e.h), cos = Math.cos(e.h);
    const back = (d, side, up) => [e.x - sin * d + cos * side, e.y + up - Math.sin(e.p) * d, e.z + cos * d + sin * side];
    const every = (rate, fn) => { o.userData.trail += rate * dt; while (o.userData.trail >= 1) { o.userData.trail -= 1; fn(); } };
    if (e.dvt > 0 && e.vy !== 0) for (let n = dt * (e.y < -120 ? 160 : 420); Math.random() < n; n--) { // air driven out of the vents along the back as the tanks fill
      const d = [-36, -22, 20, 33][Math.floor(Math.random() * 4)] + Math.random() * 2, side = Math.random() < 0.5 ? 1 : -1, [x, y, z] = back(d, side * 2.6, d > 18 && d < 30 ? 5.6 : 5), r = () => Math.random() - 0.5;
      if (y > 0) { fx.emit('spray', x, y, z, cos * side * (1 + Math.random() * 3) + r() * 2, 6 + Math.random() * 13, sin * side * (1 + Math.random() * 3) + r() * 2, 0.4 + Math.random() * 1.1, 0.9 + Math.random() * 1.1, 2.2, 0.4); if (Math.random() < 0.12) fx.emit('mist', x, y + 1, z, cos * side * 2, 6 + Math.random() * 8, sin * side * 2, 1 + Math.random() * 1.4, 1.2 + Math.random(), 2, 0.3); }
      else fx.emit('bubble', x, y, z, cos * side * (2 + Math.random() * 3) + r() * 2, 4 + Math.random() * 7, sin * side * (2 + Math.random() * 3) + r() * 2, 0.4 + Math.random() * 1.3, 2 + Math.random() * 3, 0.8, 0.7);
    }
    if (e.y > -8 && f > 0.12) {
      every(120 * f, () => {
        const side = Math.random() < 0.5 ? 1 : -1, d = -50 + Math.random() * 105;
        const [x, , z] = back(d, side * (5 + Math.max(0, d + 50) * 0.07), 0);
        fx.emit('foam', x, 0.3, z, cos * side * 3, 0, sin * side * 3, 1.5 + Math.random() * 2.5, 4 + Math.random() * 5, 2.2, 0.3 * f + 0.08);
        if (d < -38) fx.emit('spray', x, 0.4, z, cos * side * 5, 4 * f + Math.random() * 3, sin * side * 5, 1 + Math.random(), 1, 0.5, 0.5);
      });
    } else {
      const rate = (e.cav ? 130 : 26 * f * f) + (e.bt > 0 ? 260 : 0) + (e.fl > 0 ? 70 : 0);
      every(rate, () => {
        const blow = e.bt > 0 && Math.random() < 0.65, leak = !blow && e.fl > 0 && Math.random() < 0.6;
        const [x, y, z] = blow ? back(-40 + Math.random() * 80, (Math.random() - 0.5) * 11, -3) : leak ? back(8 + Math.random() * 10, 5, 1) : back(54, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
        fx.emit('bubble', x, y, z, (Math.random() - 0.5) * 3 - sin * 2, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 3 + cos * 2, (blow ? 1.6 : 0.6) * (0.5 + Math.random()), 2 + Math.random() * 3, 0.5, 0.6);
      });
    }
  }

  // f: 0 rising under water, 1 clear of the sea, 2 booster burning, 3 cruising, 4 warhead sinking, and for a Tomahawk
  // 5 booster burning under water, 6 second stage burning
  drawMissile(m, dt, seen) {
    const shell = m.k && m.f === 0; // a Tomahawk still in its capsule
    const o = this.place((shell ? 'k' : 'm') + m.i, shell ? createCapsule : m.b ? () => createIcbm(m.dp ? 'deep' : 'regular') : createMissile, m, seen), u = o.userData, fx = this.effects;
    const first = u.stage === undefined, cp = Math.cos(m.p), dx = Math.sin(m.h) * cp, dy = Math.sin(m.p), dz = -Math.cos(m.h) * cp;
    if (first) { u.stage = m.f; u.last = { x: m.x, y: m.y, z: m.z }; 
      if (m.k && m.f === 5) { fx.burst('bubble', 150, m.x - dx * 5, m.y - dy * 5, m.z - dz * 5, 12, 1.5, 3, { up: 6, alpha: 0.8, spread: 2 }); fx.burst('cloud', 16, m.x - dx * 6, m.y - dy * 6, m.z - dz * 6, 9, 3, 2, { growth: 1.7, up: 4, alpha: 0.4, spread: 2 }); this.onIgnite?.(m); }
      if (m.k && m.f === 5) for (const [part, up, out] of [['cap', 5, 7], ['tube', -2, -1.5]]) { // the capsule falls open: the cap is knocked aside, the empty tube drops away behind
        this.debris.push({ o: this.scene.add(createCapsule(part)).children.at(-1), x: m.x, y: m.y, z: m.z, vx: Math.cos(m.h) * out + dx * 9, vy: up + dy * 6, vz: Math.sin(m.h) * out + dz * 9, h: m.h, p: m.p, t: 0, cold: true, wet: true });
      }
      if (m.f === 0 && m.b) fx.silo(m.x, m.y + 5.5, m.z); else if (m.f === 0 && !m.k) fx.eject(m.x, m.y, m.z); }
    if (m.f !== u.stage) {
      if (m.f === 2) { fx.ignite(m.x, m.y, m.z, m.b); if (u.stage !== 5) this.onIgnite?.(m); }
      if (m.f === 6) { fx.burst('smoke', 12, m.x - dx * 8, m.y - dy * 8, m.z - dz * 8, 7, 2.5, 1.8, { growth: 1.8, alpha: 0.4, spread: 1.5 }); this.onIgnite?.(m); }
      if ((m.f === 3 || m.f === 6) && u.stage === 2) this.debris.push({ big: m.b, o: this.scene.add(m.b ? createStage(m.dp ? 'deep' : 'regular') : createBooster()).children.at(-1), x: m.x - dx * 5, y: m.y - dy * 5, z: m.z - dz * 5, vx: dx * (m.k ? 48 : 95), vy: m.b ? dy * 110 : m.k ? dy * 48 : 12, vz: dz * (m.k ? 48 : 95), h: m.h, p: m.p, t: 0 });
      u.stage = m.f;
    }
    u.animate?.(dt, m.f);
    if (!m.b && !m.k) { u.size ??= m.f === 0 ? 0.8 : 1.25; if (m.f > 0 || u.size > 0.8 || m.y > u.last.y) u.size = Math.min(1.25, u.size + dt * 0.4); o.scale.setScalar(u.size); } // it fits its tube, and grows a little over life size on the way up
    // Lay the trail along the path flown since the last frame, however long that frame was
    const q = u.last, len = Math.min(120, Math.hypot(m.x - q.x, m.y - q.y, m.z - q.z)), j = (k) => (Math.random() - 0.5) * k;
    const gap = m.f === 0 && m.k ? 0.7 : m.f === 0 && m.b ? 0.24 : m.f === 0 || m.f === 4 ? 0.16 : m.f === 5 ? 0.09 : m.f === 6 ? 1.3 : m.f === 2 ? (m.b ? 1.1 : 0.8) : m.f === 3 ? (m.b ? 0.8 : 5) : 1e9;
    u.trail += len / gap;
    const n = Math.min(260, Math.floor(u.trail));
    u.trail -= Math.floor(u.trail);
    for (let i = 0; i < n; i++) {
      const k = (i + Math.random()) / n, back = m.f === 2 ? (m.b ? 24 : 15) : m.b && m.f === 0 ? 9 : 6;
      const x = q.x + (m.x - q.x) * k - dx * back, y = q.y + (m.y - q.y) * k - dy * back, z = q.z + (m.z - q.z) * k - dz * back;
      if (m.b && m.f === 2) { // a thick column of smoke that hangs in the sky
        if (y > 0) fx.emit('smoke', x, y, z, j(8) - dx * 14, j(8) - dy * 14, j(8) - dz * 14, 3.4 + Math.random() * 4.4, 15 + Math.random() * 10, 3.6, 0.62);
      } else if (m.b && m.f === 3) { // glowing hot on the way down
        if (dy < -0.2) { fx.emit('mist', x, y, z, j(1.5), j(1.5), j(1.5), 2 + Math.random() * 1.2, 4 + Math.random() * 3, 2.4, 0.5); const v = (len / Math.max(dt, 0.001)) * (0.75 + Math.random() * 0.2); fx.emit('fire', m.x - dx * 2.5 + j(1.8), m.y - dy * 2.5 + j(1.8), m.z - dz * 2.5 + j(1.8), dx * v, dy * v, dz * v, 1.7 + Math.random(), 0.16 + Math.random() * 0.2, 0.7, 0.85); }
      } else if (m.f === 2) {
        if (y > 0) fx.emit('smoke', x, y, z, j(5) - dx * 12, j(5) - dy * 12, j(5) - dz * 12, 2.2 + Math.random() * 1.6, 11 + Math.random() * 9, 3.6, 0.6);
      } else if (m.f === 6) { // thinner, whiter smoke than the booster's
        fx.emit('mist', x, y, z, j(2.5) - dx * 9, j(2.5) - dy * 9, j(2.5) - dz * 9, 1.1 + Math.random() * 0.8, 6 + Math.random() * 4, 2.4, 0.42);
      } else if (m.f === 5) { // a roaring column of gas and steam under water
        if (y < 0) fx.emit(Math.random() < 0.16 ? 'cloud' : 'bubble', x - dx * 5 + j(2.6), y - dy * 5 + j(2.6), z - dz * 5 + j(2.6), j(5) - dx * 9, 2 + j(5) - dy * 9, j(5) - dz * 9, 0.7 + Math.random() * 1.8, 3.2, 1.8, 0.6);
      } else if (m.f === 3) fx.emit('smoke', x, y, z, j(1), j(1), j(1), 1.1, 2.4, 2.2, 0.13); // the jet engine leaves only haze
      else fx.emit('bubble', x + j(m.b ? 3 : 4), y + j(m.b ? 3 : 5), z + j(m.b ? 3 : 4), j(5), 2, j(5), 0.7 + Math.random() * 1.3, 2.5, 0.6, 0.7);
    }
    if (m.f === 4 && m.y > -26) for (let i = len * 5; Math.random() < i; i--) { // the sheath of air it drags in with it
      const k = Math.random();
      fx.emit(i % 6 < 1 ? 'cloud' : 'bubble', q.x + (m.x - q.x) * k - dx * 5 + j(3), Math.min(-0.5, q.y + (m.y - q.y) * k - dy * 5 + j(3)), q.z + (m.z - q.z) * k - dz * 5 + j(3), dx * 9 + j(7), dy * 9 + 3 + j(5), dz * 9 + j(7), i % 6 < 1 ? 3 : 0.6 + Math.random() * 1.6, 3, 1.2, i % 6 < 1 ? 0.2 : 0.7);
    }
    if (m.f === 1) for (let i = dt * 160; Math.random() < i; i--) fx.emit('spray', m.x + j(1.5), m.y - 4 + j(8), m.z + j(1.5), j(3), 2, j(3), 0.7, 1.4, 0.8, 0.5); // water streaming off
    Object.assign(q, { x: m.x, y: m.y, z: m.z });
    if (m.f === 2 || m.f === 5 || m.f === 6) { this.rocket.position.set(m.x - dx * 8, m.y - dy * 8, m.z - dz * 8); this.rocketOn = m.b ? 0.45 : 1; }
  }

  // nd: 1 before its rocket lights, 2 running in its bubble
  drawNeedle(t, dt, seen) {
    const o = this.place('t' + t.i, createNeedle, t, seen), u = o.userData, fx = this.effects, lit = t.nd === 2, cp = Math.cos(t.p), dx = Math.sin(t.h) * cp, dy = Math.sin(t.p), dz = -Math.cos(t.h) * cp;
    u.animate(dt, lit);
    const q = (u.last ??= { x: t.x, y: t.y, z: t.z }), len = Math.min(60, Math.hypot(t.x - q.x, t.y - q.y, t.z - q.z)), j = (k) => (Math.random() - 0.5) * k;
    u.trail += len * (lit ? 5 : 1.2); const n = Math.min(160, Math.floor(u.trail)); u.trail -= Math.floor(u.trail);
    for (let i = 0; i < n; i++) { // a white column of gas that hangs in the water and slowly rises
      const k = (i + Math.random()) / n, back = lit ? 1.5 : 5, x = q.x + (t.x - q.x) * k - dx * back, y = q.y + (t.y - q.y) * k - dy * back, z = q.z + (t.z - q.z) * k - dz * back, w = lit ? 1.5 : 0.5;
      if (y > -0.5) continue;
      if (lit && i % 9 === 0) fx.emit('cloud', x + j(0.8), y + j(0.8), z + j(0.8), j(2) + dx * 6, j(2) + dy * 6, j(2) + dz * 6, 1.4, 2.6, 1.5, 0.3);
      else fx.emit('bubble', x + j(w), y + j(w), z + j(w), j(3) + dx * (lit ? 14 : 0), j(3) + dy * (lit ? 14 : 0), j(3) + dz * (lit ? 14 : 0), 0.4 + Math.random() * 0.9, 1.6 + Math.random() * 1.6, 0.8, 0.65);
    }
    Object.assign(q, { x: t.x, y: t.y, z: t.z });
    if (lit && !this.rocketOn) { this.rocket.position.set(t.x - dx * 8, t.y - dy * 8, t.z - dz * 8); this.rocketOn = 0.35; }
  }

  // One canister leaves the launcher: flash and smoke at the open end of its tube, and nowhere else
  canisterShot(e) {
    const o = this.objects.get(e.own) ?? null, fx = this.effects, p = (this.tmp16 ??= new THREE.Vector3()), d = (this.tmp17 ??= new THREE.Vector3());
    if (!o?.userData.tubeAt?.(e.g ?? 0, p, d)) { p.set(e.x, e.y, e.z); d.set(Math.sin(e.h) * Math.cos(ROCKETS.tilted), Math.sin(ROCKETS.tilted), -Math.cos(e.h) * Math.cos(ROCKETS.tilted)); }
    fx.puff(p, d); if (this.camera.position.distanceTo(p) < 160) this.shake = Math.max(this.shake, 0.12);
  }
  // A canister in the air or sinking, or the destroyer's torpedo on its rocket (w). rf: 0 burning, 1 coasting, 2 sinking
  drawRocket(m, dt, seen) {
    const o = this.place('r' + m.i, m.w ? createSeaRocket : createCanister, m, seen), u = o.userData, big = m.w ? 2 : 1, fx = this.effects, cp = Math.cos(m.p), dx = Math.sin(m.h) * cp, dy = Math.sin(m.p), dz = -Math.cos(m.h) * cp, j = (k) => (Math.random() - 0.5) * k;
    if (!u.last) { u.last = { x: m.x, y: m.y, z: m.z }; if (m.rf === 0) { fx.burst('smoke', 12, m.x - dx * 6, m.y - dy * 6, m.z - dz * 6, 10, 2, 2, { growth: 1.8, alpha: 0.4, spread: 1.2 }); } }
    if (m.w) { u.animate(dt, m.rf); o.scale.setScalar(2.1); } else { u.size = Math.min(2.4, (u.size ?? 1) + dt * 1.1); o.scale.setScalar(u.size); }
    const q = u.last, len = Math.min(120, Math.hypot(m.x - q.x, m.y - q.y, m.z - q.z));
    u.trail += len / (m.rf === 0 ? 0.7 : m.rf === 1 ? 6 : 0.14);
    const n = Math.min(160, Math.floor(u.trail)); u.trail -= Math.floor(u.trail);
    for (let i = 0; i < n; i++) {
      const k = (i + Math.random()) / n, back = (m.rf === 0 ? 10 : 3) * big, x = q.x + (m.x - q.x) * k - dx * back, y = q.y + (m.y - q.y) * k - dy * back, z = q.z + (m.z - q.z) * k - dz * back;
      if (m.rf === 0) { if (y > 0) fx.emit('smoke', x, y, z, j(2.4) - dx * 10, j(2.4) - dy * 10, j(2.4) - dz * 10, (1.1 + Math.random() * 0.8) * big, 4.5 + Math.random() * 3, 2.1, 0.5); }
      else if (m.rf === 1 && !m.w) break; // it has no motor, so it leaves nothing behind
      else if (m.rf === 1) fx.emit('mist', x, y, z, j(0.6), j(0.6), j(0.6), 0.8, 1.4, 1.3, 0.14); // spent: only a wisp
      else if (y < -0.5) fx.emit(i % 14 ? 'bubble' : 'cloud', x + j(1), y + j(1), z + j(1), j(2), 2 + j(2), j(2), i % 14 ? 0.35 + Math.random() * 0.8 : 1.4, 2.4 + Math.random() * 1.6, 0.7, i % 14 ? 0.65 : 0.25);
    }
    Object.assign(q, { x: m.x, y: m.y, z: m.z });
  }

  // An anti-missile missile. w: still under water
  drawDart(m, dt, seen, size) {
    const o = this.place('a' + m.i, createDart, m, seen), u = o.userData, fx = this.effects, cp = Math.cos(m.p), dx = Math.sin(m.h) * cp, dy = Math.sin(m.p), dz = -Math.cos(m.h) * cp;
    if (!u.last) { u.last = { x: m.x, y: m.y, z: m.z }; if (m.w) { fx.burst('cloud', 14, m.x, m.y, m.z, 7, 3, 2, { growth: 1.7, up: 8, alpha: 0.35, spread: 1 }); fx.burst('bubble', 90, m.x, m.y, m.z, 9, 1, 3, { up: 12, alpha: 0.8, spread: 1.5 }); } }
    u.animate(!m.w, dt, size);
    const q = u.last, len = Math.min(140, Math.hypot(m.x - q.x, m.y - q.y, m.z - q.z)), j = (k) => (Math.random() - 0.5) * k;
    u.trail += len / (m.w ? 0.35 : 0.45);
    const n = Math.min(200, Math.floor(u.trail)); u.trail -= Math.floor(u.trail);
    for (let i = 0; i < n; i++) {
      const k = (i + Math.random()) / n, back = m.w ? 3 : 7, x = q.x + (m.x - q.x) * k - dx * back, y = q.y + (m.y - q.y) * k - dy * back, z = q.z + (m.z - q.z) * k - dz * back;
      if (m.w) fx.emit('bubble', x + j(1.2), y + j(1.5), z + j(1.2), j(2.5), 2, j(2.5), 0.35 + Math.random() * 0.6, 2.2, 0.6, 0.7);
      else if (y > 0) fx.emit('mist', x + j(0.5), y + j(0.5), z + j(0.5), j(0.9), j(0.9), j(0.9), 0.6 + Math.random() * 0.7, 3 + Math.random() * 3, 1.6, 0.5); // a thin white line in the sky
    }
    Object.assign(q, { x: m.x, y: m.y, z: m.z });
    if (!m.w && !this.rocketOn) { this.rocket.position.set(m.x - dx * 4, m.y - dy * 4, m.z - dz * 4); this.rocketOn = 0.4; }
  }

  // A radar plane or a helicopter. The rotor wash whitens the sea under a low one, and one that is hit trails fire
  drawAircraft(q, dt, seen) {
    const o = this.place('A' + q.i, q.ak ? createHeli : createPlane, q, seen), fx = this.effects, j = (k) => (Math.random() - 0.5) * k; o.visible = this.camera.position.y > -20 || q.y < 60;
    o.userData.animate(dt, q.cb ?? 0, q.y, !!q.fa, q.tl, q.hl, this.camera.position.distanceTo(o.position), q.rp ?? 1);
    if (q.fa) { for (let n = dt * 70; Math.random() < n; n--) { const s = q.ak ? 0.6 : 1.3; fx.emit('soot', q.x + j(3), q.y + j(2), q.z + j(3), j(3), 2, j(3), (2 + Math.random() * 2) * s, 5 + Math.random() * 3, 2.4, 0.8); if (Math.random() < 0.6) fx.emit('fire', q.x + j(3), q.y + 1, q.z + j(3), Math.sin(q.h) * q.v * 0.8 + j(3), j(3) - 4, -Math.cos(q.h) * q.v * 0.8 + j(3), (1.4 + Math.random() * 2) * s, 0.5, 1.3, 0.95); } return; }
    if (q.hu) for (let n = dt * (q.hu === 2 ? 34 : 12); Math.random() < n; n--) fx.emit(q.hu === 2 ? 'soot' : 'smoke', q.x + j(1), q.y + 1.6, q.z + j(1), j(2), 1.5, j(2), 0.8 + Math.random(), 2.5 + Math.random() * 2, 2.2, 0.5); // shot up
    if (!q.ak) { if (this.camera.position.y > 0) for (let n = dt * 30; Math.random() < n; n--) for (const e of o.userData.trails ?? []) { const w = (this.tmp17 ??= new THREE.Vector3()).copy(e).applyMatrix4(o.matrixWorld); fx.emit('mist', w.x, w.y, w.z, j(1), j(1), j(1), 0.7, 5, 1.2, 0.08); } return; }
    if (q.y < 34 && !(q.rp < 1) && this.terrain.heightAt(q.x, q.z) < -1 && this.camera.position.distanceTo(o.position) < 1200) for (let n = dt * 150; Math.random() < n; n--) { // a ring of spray blown outwards
      const a = Math.random() * 6.28, r = 7 + Math.random() * 9, s = Math.sin(a), c = Math.cos(a), v = 9 + Math.random() * 10;
      if (Math.random() < 0.55) fx.emit('foam', q.x + s * r, 0.3, q.z + c * r, s * v, 0, c * v, 1.2 + Math.random() * 2, 1.4 + Math.random(), 1.4, 0.3); else fx.emit('mist', q.x + s * r, 0.8, q.z + c * r, s * v, 1 + Math.random() * 2.5, c * v, 1.2 + Math.random() * 2.2, 1.3 + Math.random(), 1.8, 0.16);
    }
    if (q.cb > 0.9 && this.camera.position.y > -90) { if (Math.random() < dt * 12) fx.emit('bubble', q.x + j(1), -HELI.dip + j(2), q.z + j(1), 0, 1, 0, 0.3, 3, 0.6, 0.5); }
  }
  // A torpedo on its way down from a helicopter
  drawChute(c, dt, seen) { const o = this.place('p' + c.i, createLightTorpedo, c, seen), u = o.userData; u.open = c.op ? Math.min(1, (u.open ?? 0) + dt * 1.8) : 0; u.animate(dt, u.open); o.scale.setScalar(1.5); }
  drawHellfire(m, dt, seen) {
    const o = this.place('h' + m.i, createHellfire, m, seen), u = o.userData, fx = this.effects, c = Math.cos(m.p), d = [Math.sin(m.h) * c, Math.sin(m.p), -Math.cos(m.h) * c], q = (u.last ??= { x: m.x, y: m.y, z: m.z }), j = (k) => (Math.random() - 0.5) * k; o.scale.setScalar(1.6);
    u.trail += Math.min(120, Math.hypot(m.x - q.x, m.y - q.y, m.z - q.z)) / 1.1; const n = Math.floor(u.trail); u.trail -= n;
    for (let i = 0; i < n; i++) { const k = (i + Math.random()) / n, at = (a, e) => q[a] + (m[a] - q[a]) * k - e * 2; fx.emit('mist', at('x', d[0]) + j(0.4), at('y', d[1]) + j(0.4), at('z', d[2]) + j(0.4), j(0.8), j(0.8), j(0.8), 0.6 + Math.random() * 0.6, 2.5 + Math.random() * 2, 1.8, 0.5); }
    fx.emit('glow', m.x - d[0] * 1.8, m.y - d[1] * 1.8, m.z - d[2] * 1.8, 0, 0, 0, 1.5 + Math.random(), 0.05, 0, 0.9); fx.emit('fire', m.x - d[0] * 2, m.y - d[1] * 2, m.z - d[2] * 2, 0, 0, 0, 0.7, 0.09, 1, 0.9); Object.assign(q, { x: m.x, y: m.y, z: m.z });
  }
  drawBuoy(q, dt, seen) {
    const o = this.place('B' + q.i, createBuoy, q, seen); o.userData.animate(this.time, !!q.up, q.y > -1);
    if (q.y > -1) { o.position.y = waveHeight(q.x, q.z, this.time) * 0.9; o.rotation.set(Math.sin(this.time * 1.1 + q.i) * 0.16, 0, Math.sin(this.time * 0.9 + q.i * 2) * 0.18); } else if (Math.random() < dt * 40) this.effects.emit('bubble', q.x, q.y - 1.5, q.z, 0, 1, 0, 0.3 + Math.random() * 0.4, 3, 0.6, 0.6);
  }
  // The cable from the hatch behind your boat's sail to the buoy
  drawTether(q, me, dt, seen) {
    if (!me?.alive) return; const o = this.place('T' + q.i, createTether, { x: me.x, y: me.y, z: me.z }, seen), c = Math.cos(me.p ?? 0), b = (this.tmp15 ??= {}); Object.assign(b, { x: q.x, y: q.y > -1 ? waveHeight(q.x, q.z, this.time) * 0.9 - 1.2 : q.y - 1, z: q.z });
    o.userData.haul({ x: me.x - Math.sin(me.h) * c * BUOYHATCH[2], y: me.y + 5.8 - Math.sin(me.p ?? 0) * BUOYHATCH[2], z: me.z + Math.cos(me.h) * c * BUOYHATCH[2] }, b);
  }
  // One helicopter's door gun on another: bursts of tracer
  doorGun(e) { this.bursts.push({ i: e.i, j: e.j, t: 0, made: 0 }); }
  drawBursts() {
    const fx = this.effects, r = (k) => (Math.random() - 0.5) * k;
    this.bursts = this.bursts.filter((s) => {
      const a = this.objects.get('A' + s.i), b = this.objects.get('A' + s.j); if (!a?.userData.shoot || !b) return false;
      const from = a.userData.shoot(b.position, (this.tmp16 ??= new THREE.Vector3())), d = from.distanceTo(b.position), T = d / 420, w = 2 + d * 0.035;
      for (const n = s.t * 60; s.made < n; s.made++) {
        fx.emit('tracer', from.x, from.y, from.z, (b.position.x - from.x + r(w)) / T, (b.position.y - from.y + r(w)) / T, (b.position.z - from.z + r(w)) / T, 0.8, T * 1.5, 0, 1); fx.emit('fire', from.x, from.y, from.z, r(2), r(2), r(2), 0.7, 0.06, 1, 1);
        if (s.made % 4 === 0) fx.emit('smoke', from.x, from.y, from.z, r(2), 1, r(2), 0.4, 1.2, 2, 0.22); if (Math.random() < 0.1) fx.emit('glow', b.position.x + r(3), b.position.y + r(2), b.position.z + r(3), 0, 0, 0, 1.1, 0.07, 0, 1);
      }
      s.t += this.step ?? 0.016; return s.t < 1.1;
    });
  }
  // The aircraft goes on while its flares leave it one after another
  flares(e) { const key = 'A' + e.i; this.torches.start(e, () => { const o = this.objects.get(key); return o && { x: o.position.x, y: o.position.y, z: o.position.z, h: -o.rotation.y, v: e.v }; }); }
  crash(e) {
    const v = (this.tmp11 ??= new THREE.Vector3()).set(0, 1, 0), big = e.k === 'plane';
    this.scatter({ x: e.x, y: Math.max(1, e.y), z: e.z }, big ? 16 : 9, big ? 2.6 : 1.4, v, 24); this.effects.explosion(e.x, e.y + 2, e.z, 'deck'); if (e.w) { this.effects.splash(e.x, e.z, big ? 0.9 : 0.5); this.effects.foamPatch(e.x, e.z, 26, 60); }
  }

  // A missile shot down in the air: what is left of it falls burning into the sea
  shotDown(e) {
    this.scatter(e, 13, 1.5, { x: Math.sin(e.h) * 1.6, y: 0.2, z: -Math.cos(e.h) * 1.6 }, 34);
    for (const b of this.scraps.slice(-13)) b.burn = Math.random() < 0.7 ? 5 + Math.random() * 9 : 0;
  }

  // Spent boosters tumble into the sea
  fall(dt) {
    this.debris = this.debris.filter((b) => {
      b.t += dt; b.vy = b.wet ? b.vy + (-4 - b.vy) * Math.min(1, dt * 1.2) : b.vy - 9.8 * dt; // under water it slows and sinks
      const drag = Math.exp(-dt * (b.wet ? 1.1 : 0.35)); b.vx *= drag; b.vz *= drag;
      b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      b.o.position.set(b.x, b.y, b.z);
      if (b.wet) b.y = Math.min(b.y, -1.5);
      b.o.position.y = b.y; b.o.rotation.set(b.p + b.t * (b.wet ? 0.7 : 3.1), -b.h + b.t * (b.wet ? 0.3 : 0.7), 0);
      b.o.scale.setScalar(b.big ? 1.15 : 1.25);
      if (!b.cold && b.t < 2.2 && Math.random() < dt * 40) this.effects.emit('smoke', b.x, b.y, b.z, 0, 0, 0, 0.8, 3, 2, 0.35);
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
    for (let k = 0; k < PODS; k++) {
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
    o.position.y += Math.sin(sway) * 0.03; o.rotation.x = Math.sin(sway * 0.8) * 0.025 + Math.max(0, 1 - m.age / 2.5) * 0.9; o.rotation.z = Math.cos(sway * 0.63) * 0.025;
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
    u.animate(dt, clamp((d.age - 2) / 0.7, 0, 1));
    const sin = Math.sin(d.h), cos = Math.cos(d.h), out = d.f < 1, turn = Math.max(-1, Math.min(1, wrapAngle(d.h - (u.was ?? d.h)) / Math.max(dt, 0.001))); u.was = d.h;
    u.bank = (u.bank ?? 0) + (turn * 0.5 - (u.bank ?? 0)) * Math.min(1, dt * 3); o.rotation.z = -u.bank;
    u.haze.visible = !out || d.age > 1.4;
    for (let n = dt * (out ? (d.age > 0.4 ? 190 : 60) : 16); Math.random() < n; n--) { // air shaken out of the tube, then a thin wake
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
      if (state.me && !state.me.wd) this.drawSub('me', state.me, seen, dt);
      for (const c of state.c) if (c.l === 2 && c.alive && !c.ship) this.drawSub('s' + c.k, c, seen, dt);
      for (const q of state.tr ?? []) this.drawTraffic(q, seen, dt);
      this.wakes.update(this.time, this.camera.position);
      for (const t of state.tp) {
        if (t.nd) { this.drawNeedle(t, dt, seen); continue; }
        const o = this.place('t' + t.i, t.lt ? createLightTorpedo : createTorpedo, t, seen); if (t.lt) o.scale.setScalar(1.5);
        o.userData.animate(dt);
        o.userData.trail += dt * 85;
        while (o.userData.trail >= 1) {
          o.userData.trail -= 1;
          const b = 4 + Math.random() * 3;
          fx.emit('bubble', t.x - Math.sin(t.h) * b, t.y + (Math.random() - 0.5), t.z + Math.cos(t.h) * b, (Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2, 0.35 + Math.random() * 0.7, 2 + Math.random() * 2, 0.8, 0.6);
        }
      }
      for (const m of state.ml) {
        this.drawMissile(m, dt, seen);
      }
      for (const m of state.an ?? []) this.drawDart(m, dt, seen);
      for (const m of state.sa ?? []) this.drawDart(m, dt, seen, m.big ? 3.2 : 1.9);
      for (const q of state.ac ?? []) this.drawAircraft(q, dt, seen);
      for (const c of state.ch ?? []) this.drawChute(c, dt, seen);
      for (const m of state.hf ?? []) this.drawHellfire(m, dt, seen);
      for (const q of state.by ?? []) { this.drawBuoy(q, dt, seen); if (q.o) this.drawTether(q, state.me, dt, seen); }
      for (const m of state.rk ?? []) this.drawRocket(m, dt, seen);
      for (const d of state.sd ?? []) this.drawDrone(d, dt, seen);
      for (const m of state.mn ?? []) if (m.l !== 1) this.drawMine(m, dt, seen);
      for (const b of state.bt ?? []) this.drawBait(b, dt, seen);
      for (const d of state.dc) {
        this.drawPods(d, seen);
      }
    }
    for (const [k, o] of this.objects) if (!seen.has(k)) { this.objects.delete(k); if (o.userData.out > 0.15) this.adrift.push({ o, left: 14 }); else this.discard(o); }
    this.adrift = this.adrift.filter((a) => { if ((a.left -= dt) <= 0) this.discard(a.o); else a.o.userData.follow(null, null, a.o.userData.out, 0, dt, this.floorAt); return a.left > 0; });

    this.drift(dt); this.float(dt); this.drawFire(dt, state && [...state.ml, ...(state.hf ?? [])]);
    this.breakup.update(dt);
    for (const w of [...this.wrecks]) if (w.crush) this.crushStep(w, dt);
    this.wrecks = this.wrecks.filter((w) => {
      if (w.crush) return true;
      w.t += dt;
      const e = w.e;
      e.p += e.spin * dt * Math.exp(-w.t * 0.12); e.r += e.spin * dt;
      const along = e.drift * Math.exp(-w.t * 0.5);
      const floor = this.terrain.heightAt(e.x, e.z) + 5;
      if (e.y > floor) { e.y -= e.sink * dt; e.x += Math.sin(e.h) * along * dt; e.z -= Math.cos(e.h) * along * dt; }
      w.o.position.set(e.x, e.y, e.z);
      w.o.rotation.set(e.p, -e.h, -e.r);
      if (w.t < 25) for (let n = dt * 90; Math.random() < n; n--) fx.emit('bubble', e.x + Math.random() * 30 - 15, e.y + 4, e.z + Math.random() * 30 - 15, 0, 4, 0, 1 + Math.random() * 2.5, 4, 0.5, 0.7);
      if (w.t < 60) return true;
      this.scene.remove(w.o); w.o.userData.dispose();
      return false;
    });

    this.fall(dt);
    this.rocket.intensity = this.rocketOn ? 1500 * this.rocketOn * (0.8 + Math.random() * 0.4) : 0;
    this.rocketOn = 0;
    if (this.kill) this.killCamera(dt, this.kill);
    else if (this.scan) this.droneCamera(dt, this.scan, state.me);
    else if (this.chase?.mine) { this.chaseFrom = null; this.mineCamera(this.chase); } else if (this.chase) this.chaseCamera(dt, this.chase);
    else if (camTarget) { this.chaseFrom = null; this.moveCamera(dt, this.lifted(camTarget, state?.me)); }
    this.eyeAt = camTarget;
    const ride = this.kill ? !this.kill.over && this.kill.last : this.chase && !this.chase.over && !this.chase.mine && this.chase;
    if (ride && ride.y < 0 && !ride.dp && this.time > (this.nextChirp ?? 0)) { // the torpedo's own seeker lights its way
      this.nextChirp = this.time + 1.5; this.sonar.scan(ride.x, ride.y, ride.z, 420, 0.8, false);
    }
    this.sonar.update(dt, Math.abs(state?.me?.v ?? 0) / SUB.vmax);
    this.echoes.update(this.objects, state?.pr);
    const mine = state?.sd?.find((d) => d.o), lit = mine ?? state?.sd?.[0], L = shared.uLamp.value;
    this.survey.update(mine);
    if (lit) { const a = lit.p - 0.42; L.set(lit.x + Math.sin(lit.h) * 5, lit.y, lit.z - Math.cos(lit.h) * 5, Math.min(1, lit.age * 0.6)); shared.uLampDir.value.set(Math.sin(lit.h) * Math.cos(a), Math.sin(a), -Math.cos(lit.h) * Math.cos(a)); } else L.w = 0;
    this.under = this.camera.position.y < waveHeight(this.camera.position.x, this.camera.position.z, this.time);
    this.waterline.update(dt, this.camera, this.time, (up) => this.crossed(up));
    this.light(); this.deepNuke.update(dt, this.camera, this.under, this.onDeep); this.catchUp(state?.nb, state?.now);
    this.orbital.update(dt, state?.ob, state?.now ?? 0, this.time, this.camera, this.under, { low: 0.3, medium: 0.65, high: 1 }[this.quality] ?? 0.65, fx.blaze(), this.night);
    this.torches.update(dt, this.camera, this.under, (x, z) => waveHeight(x, z, this.time));
    fx.update(dt, this.renderer.domElement.height, this.camera.fov, this.under, { low: 22, medium: 32, high: 44 }[this.quality] ?? 32, this.camera.position);
    this.surf(dt);
  }

  // Where the view is centred, once the great wave has had its way with the boat or ship there
  lifted(t, me) {
    const s = me?.wd && this.objects.get('q' + me.wd.i)?.userData.sea?.o; if (!s && !rolling()) return t;
    const g = s ? { x: s.dx, y: s.y, z: s.dz } : this.greatLift(t.x, t.y, t.z); return (this.tmp16 ??= new THREE.Vector3()).set(t.x + g.x, t.y + g.y, t.z + g.z);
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
    const back = t.over ? 60 : t.nd ? 30 : 15, side = t.nd ? 7 : 3.6, want = off.set(-sin * cp * back + cos * side, (t.nd ? 7 : 3.8) - dy * back + (t.over ? 9 : 0), cos * cp * back + sin * side);
    if (this.chaseFrom?.id !== t.i) { this.chaseFrom = { id: t.i }; this.chaseAt = want.clone(); }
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
    this.airYaw = wrapAngle(this.airYaw + wrapAngle(m.h - this.airYaw) * (1 - Math.exp(-dt * 2.5)));
    const yaw = this.airYaw + l.yaw, cp = Math.cos(l.pitch), d = l.dist * 31 * m.wide;
    cam.position.set(m.x - Math.sin(yaw) * cp * d, m.y - Math.sin(l.pitch) * d, m.z + Math.cos(yaw) * cp * d);
    cam.position.y = Math.max(cam.position.y, this.terrain.heightAt(cam.position.x, cam.position.z) + 5, waveHeight(cam.position.x, cam.position.z, this.time) + 2.5);
    if (Math.abs(cam.fov - 58) > 0.05) { cam.fov = 58; cam.updateProjectionMatrix(); }
    cam.lookAt(m.x, m.y + 1.5, m.z); this.focusReady = false;
  }

  chaseCamera(dt, m) {
    if (m.look && m.y > 0) { this.chaseFrom = null; this.airCamera(dt, m); return; } this.focusAir = false;
    if (m.f === undefined || (m.k && (m.f === 0 || m.f === 5))) { this.rideCamera(dt, m); return; } // with a Tomahawk until it surfaces
    const cam = this.camera, sin = Math.sin(m.h), cos = Math.cos(m.h);
    if (this.chaseFrom?.id !== m.i || this.chaseFrom.x === undefined) {
      this.chaseFrom = { id: m.i, x: m.x - sin * 48 + cos * 34, y: 9, z: m.z + cos * 48 + sin * 34 };
      this.chaseAt = new THREE.Vector3(this.chaseFrom.x - m.x, 9 - Math.max(0, m.y), this.chaseFrom.z - m.z);
    }
    const c = this.chaseFrom, off = this.chaseAt, want = (this.tmp2 ??= new THREE.Vector3());
    if (m.dp && m.f === 4) { this.deepCamera(dt, m, sin, cos); return; }
    const wet = m.f === 4, ty = wet ? m.y : Math.max(0, m.y);
    if (m.f < 3) { want.set(c.x - m.x, c.y - ty, c.z - m.z).clampLength(0, m.b ? 190 : 130); off.lerp(want, 1 - Math.exp(-dt * 20)); } else if (m.f === 3 || m.f === 6) { const cp = Math.cos(m.p); const far = m.wide ?? (m.over ? (m.b ? 40 : 3) : m.b ? 1.5 : 1); want.set((-sin * cp * 30 + cos * 9) * far, m.over && m.b ? 95 : 7 * far - Math.sin(m.p) * 24, (cos * cp * 30 + sin * 9) * far); off.lerp(want, 1 - Math.exp(-dt * (m.quick || (m.b && m.over) ? 4 : 1.7))); this.chaseEnd = null; } else {
      // into the water after it, then off to one side to see it curve down and go off
      this.chaseEnd ??= { x: m.x - sin * 34 + cos * 62, z: m.z + cos * 34 + sin * 62 };
      want.set(this.chaseEnd.x - m.x, Math.min(-9, m.y * 0.6) - ty, this.chaseEnd.z - m.z); off.lerp(want, 1 - Math.exp(-dt * 4));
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
    if (e.k === 'deep') this.deepNuke.start(e.x, e.y, e.z); else this.effects.explosion(e.x, e.y, e.z, 'nuclear');
  }
  // Somebody who comes back into a round finds the clouds and columns of the blasts that they missed. list: see blastsSeen in game.js
  catchUp(list, now) {
    for (const b of list ?? []) {
      if (this.blasts.has(b.i)) continue; this.blasts.add(b.i); const age = Math.max(0, now - b.at);
      if (b.d) { if (age < 60) this.deepNuke.start(b.x, b.y, b.z, age); } else { this.effects.cloudAt(b.x, b.y, b.z, age); if (b.y < 1 && TIDE.from + TIDE.speed * age < TIDE.reach) startTide(b.x, b.z, 1, age); }
    }
  }

  // The deep missile: beside it as it sinks, then back far enough to see the whole blast, up with what rises out of it, and above the
  // sea in time for it to break out
  deepCamera(dt, m, sin, cos) {
    const cam = this.camera, n = m.over ? this.deepNuke.of(m) : null, T = this.terrain, bed = T.heightAt(m.x, m.z); this.focusReady = false;
    if (Math.abs(cam.fov - 60) > 0.05) { cam.fov = 60; cam.updateProjectionMatrix(); }
    const c = (this.chaseEnd?.deep ? this.chaseEnd : null) ?? (this.chaseEnd = { deep: true, near: 1, up: this.clearSide(m, 25, Math.atan2(cos, sin), 1050, 50), ...this.clearSide(m, bed + 70, Math.atan2(cos, sin)) });
    if (n && n.t > n.surfacing - 1) { // a cut, not a move
      const x = m.x + c.up.x * c.up.far, z = m.z + c.up.z * c.up.far; cam.position.set(x, Math.max(T.heightAt(x, z) + 12, waveHeight(x, z, this.time) + 26), z); cam.lookAt(m.x, 25 + 215 * clamp((n.t - n.surfacing) / 5, 0, 1), m.z); return;
    }
    const sunk = clamp((-20 - m.y) / Math.max(40, -20 - bed), 0, 1), far = 70 + (Math.max(320, c.far) - 70) * clamp((sunk - 0.25) / 0.65, 0, 1) ** 1.4, x = m.x + c.x * far, z = m.z + c.z * far, climb = n ? clamp((n.t - n.fallen) / Math.max(1, n.surfacing - n.fallen - 1), 0, 1) : 0;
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
    const M = shared.uMarks.value; if (aim) M[0].set(aim.x, aim.z, aim.r ?? MISSILE.blast, aim.bad ? 2 : 1); else M[0].w = 0;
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
    this.night = clamp((0.62 - dim) / 0.35, 0, 1);
    shared.uLight.value = light;
    // How far you can see: about 600 m near the surface, easing down to a small pool of light in the dark
    shared.uSee.value = (k0 || this.chase ? 230 : this.scan?.f >= 1 ? 150 : 110) + 500 * light;
    const a = under ? SHALLOW : ABOVE, b = under ? DEEP : ABOVE;
    lerp3(shared.uFog.value, a.fog, b.fog, k);
    lerp3(shared.uUp.value, a.up, b.up, k);
    if (!day.fixed) { // the sea is lit by the same sky
      if (under) for (const u of [shared.uFog.value, shared.uUp.value]) { u.r *= 0.12 + 0.88 * day.air[0]; u.g *= 0.12 + 0.88 * day.air[1]; u.b *= 0.12 + 0.88 * day.air[2]; }
      else { shared.uFog.value.setRGB(...day.hor, THREE.LinearSRGBColorSpace); shared.uUp.value.setRGB(...day.mid, THREE.LinearSRGBColorSpace); }
    }
    shared.uAir.value.set(...(under ? [1, 1, 1] : day.air)); this.sun.position.copy(SUN);
    // three.js mixes fog in after colour conversion, so hand it the matching linear colour
    this.scene.fog.color.copy(shared.uFog.value).convertSRGBToLinear();
    const density = under ? 0.0029 + 0.0007 * k : 0.00024;
    this.scene.fog.density = shared.uFogDensity.value = density;
    this.sun.intensity = under ? 3.9 * light : day.power;
    if (under) this.sun.color.set(0xb4e6e4); else this.sun.color.setRGB(...day.sun, THREE.LinearSRGBColorSpace);
    this.sky.intensity = under ? (1.95 - 0.1 * light) * (0.35 + 0.65 * dim) : day.amb;
    this.sky.color.set(under ? 0x6cc3d4 : 0xbfd8ee);
    this.sky.groundColor.set(under ? 0x1a4450 : 0x3a4238);
    if (!under && !day.fixed) { const c = this.sky.color; c.r *= day.air[0]; c.g *= day.air[1]; c.b *= day.air[2]; this.sky.groundColor.multiplyScalar(dim); }
    this.scene.environmentIntensity = under ? 0.03 + 0.25 * light : 0.4 * (0.2 + 0.8 * dim);
    this.renderer.toneMappingExposure = 1.05;
    this.ocean.position.set(c.x, 0, c.z);
    this.shafts.userData.update(c);
    this.snow.visible = under;
    this.seabed.userData.show(under);
    this.sonar.show(under); this.survey.show(under); this.echoes.show(under);
  }

  // The moment a wave goes over the camera, or past the boat it follows
  surf(dt) {
    const c = this.camera.position; moveWaves(this.time);
    for (const w of waves()) {
      const age = this.time - w.t0; if (age <= 0 || this.time > w.end) continue; const R = crestOf(w, this.time), o = wayOf(w, c.x, c.z), gap = o.r - R, left = o.k, was = w.gap; w.gap = gap;
      // It bursts against the rocks: water thrown up all along the shore as the crest gets there
      if (!this.under) for (const [, x, z, k, ox, oz] of landfalls(w, R)) {
        const H = k * (w.size ? tideAt(R, age, w.size) : GREAT.high * Math.exp(-Math.max(0, R - 230) / 1000)); if (H < 2.5 || Math.hypot(x - c.x, z - c.z) > 2400) continue; const up = Math.sqrt(19.6 * Math.min(H, 45)) * 1.15, j = (s) => (Math.random() - 0.5) * s;
        for (let i = 0; i < 18; i++) { const tall = Math.random() ** 1.5; this.effects.emit('mist', x + j(38) - ox * 6, H * (0.2 + Math.random() * 0.5), z + j(38) - oz * 6, ox * 4 + j(9), up * (0.4 + 1.15 * tall), oz * 4 + j(9), (3.5 + H * 0.3 * Math.random()) * (1.3 - 0.6 * tall), 2 + Math.random() * 2.4, 1.6, 0.62); };
        for (let i = 0; i < 20; i++) this.effects.emit('spray', x + j(36) - ox * 4, H * 0.4, z + j(36) - oz * 4, j(9) - ox * 3, up * (0.6 + Math.random() * 0.8), j(9) - oz * 3, 0.7 + Math.random() ** 2 * 2.6, 2 + Math.random() * 2, 1.2, 0.6);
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
  render() { const t = performance.now(), long = this.hurry ? 25 : 4; do this.warm.step(); while (this.warm.busy && performance.now() - t < long); drawWaves(this.renderer, this.time, this.quality === 'low' ? 0.6 : 1); this.ocean.userData.choose(); this.waterline.render(this.scene, this.camera, this.time, (under) => this.light(under)); this.deepNuke.post(this.renderer, this.camera, this.under, this.chase?.dp ? 0.25 : 1); }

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
