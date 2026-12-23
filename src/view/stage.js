// The 3D view: owns the renderer and camera and draws whatever the latest game state contains.
import * as THREE from 'three';
import { SUB, clamp } from '../sim/constants.js';
import { shared, SUN, waveHeight, createSky, createOcean, createSnow, createShafts } from './water.js';
import { createSeabed } from './seabed.js';
import { PODS, podAt } from '../sim/pods.js';
import { createSubmarine, createTorpedo, createMissile, createDecoy } from './submarine.js';
import { createEffects } from './effects.js';

const ABOVE = { fog: [0.74, 0.83, 0.9], up: [0.4, 0.6, 0.8] };
const SHALLOW = { fog: [0.055, 0.33, 0.43], up: [0.2, 0.6, 0.7] };
const DEEP = { fog: [0.005, 0.023, 0.038], up: [0.008, 0.04, 0.066] };
const lerp3 = (out, a, b, t) => out.setRGB(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, THREE.LinearSRGBColorSpace);

export class Stage {
  constructor(canvas, terrain) {
    this.terrain = terrain;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x88aacc, 0.0002);
    this.camera = new THREE.PerspectiveCamera(58, 1, 1, 12000);
    this.camera.rotation.order = 'YXZ';

    this.sun = new THREE.DirectionalLight(0xfff0d8, 3);
    this.sun.position.copy(SUN);
    this.sky = new THREE.HemisphereLight(0xbfd8ee, 0x3a4238, 1);
    this.scene.add(this.sun, this.sky);
    const skyDome = createSky();
    this.scene.environment = this.makeEnvironment();
    this.ocean = createOcean();
    this.shafts = createShafts();
    this.snow = createSnow();
    this.scene.add(skyDome, this.ocean, this.shafts, this.snow, createSeabed(terrain));
    this.effects = createEffects(this.scene);

    this.view = { yaw: 0, pitch: -0.16, dist: 135, zoom: 0 };
    this.focus = new THREE.Vector3();
    this.shake = 0;
    this.objects = new Map();
    this.wrecks = [];
    this.time = 0;
    this.scale = 1;
    this.setQuality('high');
  }

  makeEnvironment() {
    // Reflections come from the same sky the player sees
    const s = new THREE.Scene();
    shared.uUnder.value = 0;
    shared.uFog.value.setRGB(...ABOVE.fog, THREE.LinearSRGBColorSpace);
    s.add(createSky());
    const pm = new THREE.PMREMGenerator(this.renderer);
    const tex = pm.fromScene(s, 0.02, 0.1, 10).texture;
    pm.dispose();
    return tex;
  }

  setQuality(q) {
    this.quality = q;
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

  clear() {
    for (const o of this.objects.values()) this.scene.remove(o);
    this.objects.clear();
    for (const w of this.wrecks) this.scene.remove(w.o);
    this.wrecks = [];
    this.effects.clear();
    this.focusReady = false;
  }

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
    const o = this.place(key, createSubmarine, e, seen);
    const depth = -e.y;
    if (depth < 14) { // ride the swell near the surface
      const k = 1 - depth / 14, s = Math.sin(e.h) * 35, c = -Math.cos(e.h) * 35;
      const bow = waveHeight(e.x + s, e.z + c, this.time), stern = waveHeight(e.x - s, e.z - c, this.time);
      o.position.y += ((bow + stern) / 2) * 0.55 * k;
      o.rotation.x += ((bow - stern) / 70) * 0.5 * k;
      o.rotation.z += Math.sin(this.time * 0.7 + e.x * 0.01) * 0.018 * k;
    }
    o.userData.animate(dt, { speed: e.v, rudder: e.rud ?? 0, climb: clamp((e.vy ?? 0) / 8, -1, 1), depth });
    this.subWake(o, e, dt);
    return o;
  }

  subWake(o, e, dt) {
    const fx = this.effects, f = Math.abs(e.v) / SUB.vmax, sin = Math.sin(e.h), cos = Math.cos(e.h);
    const back = (d, side, up) => [e.x - sin * d + cos * side, e.y + up - Math.sin(e.p) * d, e.z + cos * d + sin * side];
    const every = (rate, fn) => { o.userData.trail += rate * dt; while (o.userData.trail >= 1) { o.userData.trail -= 1; fn(); } };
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

  drawPods(d, seen) {
    const o = this.place('d' + d.i, createDecoy, d, seen), u = o.userData, fx = this.effects;
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); // the points carry world positions
    if (u.age === undefined) {
      u.age = Math.max(0, d.age - 5); // someone who arrives late still sees the recent trails
      u.last = Array.from({ length: PODS }, (_, k) => podAt(d, k, u.age, this.terrain));
      if (d.age < 1) fx.pods(d.x, d.y, d.z);
    }
    const steps = Math.min(100, Math.ceil(Math.max(0, d.age - u.age) / 0.05)), p = {};
    const { position, aGlow } = o.geometry.attributes;
    for (let k = 0; k < PODS; k++) {
      const q = u.last[k];
      for (let n = 1; n <= steps; n++) {
        podAt(d, k, u.age + ((d.age - u.age) * n) / steps, this.terrain, p);
        const gap = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z), puffs = Math.floor(gap / 0.4);
        for (let m = 1; m <= puffs; m++) {
          const f = m / puffs, j = () => (Math.random() - 0.5) * 0.35;
          fx.emit('trail', q.x + (p.x - q.x) * f + j(), q.y + (p.y - q.y) * f + j(), q.z + (p.z - q.z) * f + j(), j(), j(), j(), 0.7 + Math.random() * 0.5, 8 + Math.random() * 4, 1.5, 0.27);
        }
        if (puffs) Object.assign(q, p);
      }
      podAt(d, k, d.age, this.terrain, p);
      position.setXYZ(k, p.x, p.y, p.z);
      aGlow.setX(k, Math.min(1, d.age * 4) * d.f * (0.8 + 0.2 * Math.sin(this.time * (17 + k) + k * 2)));
    }
    position.needsUpdate = aGlow.needsUpdate = true;
    u.age = Math.max(u.age, d.age);
  }

  wreck(e) { this.wrecks.push({ o: null, e: { h: Math.random() * 6, p: 0, r: 0, v: 0, ...e }, t: 0 }); }

  update(dt, state, camTarget) {
    this.time += dt;
    shared.uTime.value = this.time;
    const seen = new Set(), fx = this.effects;
    if (state) {
      if (state.me) this.drawSub('me', state.me, seen, dt);
      for (const c of state.c) if (c.l === 2 && c.alive) this.drawSub('s' + c.k, c, seen, dt);
      for (const t of state.tp) {
        const o = this.place('t' + t.i, createTorpedo, t, seen);
        o.userData.trail += dt * 85;
        while (o.userData.trail >= 1) {
          o.userData.trail -= 1;
          const b = 4 + Math.random() * 3;
          fx.emit('bubble', t.x - Math.sin(t.h) * b, t.y + (Math.random() - 0.5), t.z + Math.cos(t.h) * b, (Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2, 0.35 + Math.random() * 0.7, 2 + Math.random() * 2, 0.8, 0.6);
        }
      }
      for (const m of state.ml) {
        const o = this.place('m' + m.i, createMissile, m, seen);
        o.userData.flame.visible = m.f === 1;
        o.userData.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
        o.userData.trail += dt * (m.f === 1 ? 110 : 60);
        while (o.userData.trail >= 1) {
          o.userData.trail -= 1;
          const cp = Math.cos(m.p), b = 5 + Math.random() * 6, x = m.x - Math.sin(m.h) * cp * b, y = m.y - Math.sin(m.p) * b, z = m.z + Math.cos(m.h) * cp * b;
          if (m.f === 1) { fx.emit('smoke', x, y, z, Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1, 3, 5, 3, 0.55); if (Math.random() < 0.4) fx.emit('fire', x, y, z, 0, 0, 0, 2.2, 0.25, 0.5); } else fx.emit('bubble', x, y, z, Math.random() * 6 - 3, 2, Math.random() * 6 - 3, 1.4, 2.5, 0.6, 0.7);
        }
      }
      for (const d of state.dc) {
        this.drawPods(d, seen);
      }
    }
    for (const [k, o] of this.objects) if (!seen.has(k)) { this.scene.remove(o); if (o.isPoints) o.geometry.dispose(); this.objects.delete(k); }

    this.wrecks = this.wrecks.filter((w) => {
      w.o ??= this.scene.add(createSubmarine()).children.at(-1);
      w.t += dt;
      const e = w.e;
      e.p = Math.max(-0.75, e.p - dt * 0.09); e.r += dt * 0.07;
      const floor = this.terrain.heightAt(e.x, e.z) + 5;
      if (e.y > floor) { e.y -= Math.min(13, 3 + w.t * 2) * dt; e.x += Math.sin(e.h) * 4 * dt; e.z -= Math.cos(e.h) * 4 * dt; }
      w.o.position.set(e.x, e.y, e.z);
      w.o.rotation.set(e.p, -e.h, -e.r);
      if (w.t < 25) for (let n = dt * 90; Math.random() < n; n--) fx.emit('bubble', e.x + Math.random() * 30 - 15, e.y + 4, e.z + Math.random() * 30 - 15, 0, 4, 0, 1 + Math.random() * 2.5, 4, 0.5, 0.7);
      if (w.t < 60) return true;
      this.scene.remove(w.o);
      return false;
    });

    if (camTarget) this.moveCamera(dt, camTarget);
    this.light();
    fx.update(dt, this.renderer.domElement.height, this.camera.fov);
  }

  moveCamera(dt, t) {
    if (!this.focusReady || this.focus.distanceTo(t) > 400) { this.focus.set(t.x, t.y, t.z); this.focusReady = true; }
    this.focus.lerp(t, 1 - Math.exp(-dt * 14));
    const v = this.view, cam = this.camera;
    const fov = 58 - 38 * v.zoom;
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
    // While the boat is submerged the camera stays under with it
    if (this.focus.y < -10) cam.position.y = Math.min(cam.position.y, -4.5);
    // Do not sit half in and half out of the water
    const w = waveHeight(cam.position.x, cam.position.z, this.time);
    if (Math.abs(cam.position.y - w) < 2.2) cam.position.y = w + (cam.position.y >= w ? 2.2 : -2.2);
    cam.rotation.set(v.pitch, -v.yaw, 0);
    this.shake = Math.max(0, this.shake - dt * 1.3);
    if (this.shake > 0) {
      const s = this.shake ** 2 * 0.03;
      cam.rotation.x += (Math.random() - 0.5) * s; cam.rotation.y += (Math.random() - 0.5) * s; cam.rotation.z = (Math.random() - 0.5) * s * 1.5;
    }
  }

  light() {
    const c = this.camera.position, under = c.y < waveHeight(c.x, c.z, this.time);
    shared.uUnder.value = under ? 1 : 0;
    // Daylight fades with depth: about half at 70 m, a seventh at 200 m, almost none at 330 m
    const light = under ? Math.exp(Math.min(0, c.y) / 102) : 1, k = 1 - light;
    shared.uLight.value = light;
    const a = under ? SHALLOW : ABOVE, b = under ? DEEP : ABOVE;
    lerp3(shared.uFog.value, a.fog, b.fog, k);
    lerp3(shared.uUp.value, a.up, b.up, k);
    // three.js mixes fog in after colour conversion, so hand it the matching linear colour
    this.scene.fog.color.copy(shared.uFog.value).convertSRGBToLinear();
    const density = under ? 0.0029 + 0.0007 * k : 0.00017;
    this.scene.fog.density = shared.uFogDensity.value = density;
    this.sun.intensity = under ? 3.9 * light : 3.1;
    this.sun.color.set(under ? 0xb4e6e4 : 0xfff0d8);
    this.sky.intensity = under ? 0.85 + 1.0 * light : 1.0;
    this.sky.color.set(under ? 0x6cc3d4 : 0xbfd8ee);
    this.sky.groundColor.set(under ? 0x1a4450 : 0x3a4238);
    this.scene.environmentIntensity = under ? 0.03 + 0.25 * light : 0.4;
    this.renderer.toneMappingExposure = 1.05;
    this.under = under;
    this.ocean.position.set(c.x, 0, c.z);
    this.shafts.userData.update(c);
    this.snow.visible = under;
  }

  render() { this.renderer.render(this.scene, this.camera); }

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
