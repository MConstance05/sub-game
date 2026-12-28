// Plays the sounds made in synth.js: where they come from, how far off they are, and how they mix. The sea
// outside and the hull around you pass through `world`, which goes dull for a moment after a hit. The control
// room does not.
import { RATE } from './synth.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const pick = (n) => Math.floor(Math.random() * n);
const HERE = { near: 1, pan: 0 };

export class Sound {
  constructor(volume) {
    this.volume = volume;
    this.made = new Map();
    this.beds = {};
    this.ear = { x: 0, y: 0, z: 0, yaw: 0, under: false };
    this.nextTick = this.nextCreak = this.nextSeek = 0;
    const w = new Worker(new URL('./synth-worker.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => {
      const b = new AudioBuffer({ length: data.sides[0].length, numberOfChannels: data.sides.length, sampleRate: RATE });
      data.sides.forEach((s, i) => b.copyToChannel(s, i));
      this.made.set(data.name, b);
      if (data.name === 'room') this.fitRoom();
    };
    w.onerror = (e) => console.warn('No sound', e.message);
  }

  // Browsers only allow sound after a click or key press
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext()), gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const limit = new DynamicsCompressorNode(c, { threshold: -11, knee: 10, ratio: 6, attack: 0.002, release: 0.22 });
    limit.connect(c.destination);
    this.master = gain(this.volume, limit);
    this.console = gain(1, this.master);
    this.ears = new BiquadFilterNode(c, { type: 'lowpass', frequency: 18000, Q: 0.5 }); this.ears.connect(this.master);
    this.world = gain(1, this.ears);
    this.low = gain(1, this.world); // the constant sounds, which step back behind a blast
    this.room = new ConvolverNode(c, { disableNormalization: false }); this.room.connect(gain(0.9, this.world));
    this.fitRoom();
  }
  // The browser only takes an echo that runs at its own rate
  fitRoom() {
    const from = this.made.get('room');
    if (!from || !this.ctx) return;
    const rate = this.ctx.sampleRate, k = RATE / rate, b = new AudioBuffer({ length: Math.floor(from.length / k) - 1, numberOfChannels: 2, sampleRate: rate });
    for (let side = 0; side < 2; side++) { const a = from.getChannelData(side), o = b.getChannelData(side); for (let i = 0; i < o.length; i++) { const x = i * k, j = Math.floor(x); o[i] = a[j] + (a[j + 1] - a[j]) * (x - j); } }
    this.room.buffer = b;
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }

  // ---- where things are ----
  listen(p, yaw, under) { Object.assign(this.ear, { x: p.x, y: p.y, z: p.z, yaw, under }); }
  // How near a place is, from 0 at `range` to 1 right here, and how far to one side
  at(x, y, z, range = 1500) {
    const e = this.ear, dx = x - e.x, dz = z - e.z, flat = Math.hypot(dx, dz), d = Math.hypot(flat, y - e.y);
    return { near: clamp(1 - d / range, 0, 1), pan: flat < 1 ? 0 : Math.sin(Math.atan2(dx, -dz) - e.yaw) * Math.min(1, d / 40) * 0.8 };
  }

  // ---- playing ----
  // wet: how much of it the open sea throws back. dull: a ceiling on its pitch, for things far off or behind steel.
  play(name, { gain = 1, pan = 0, rate = 1, delay = 0, wet = 0.15, dull = 0, inside = false } = {}) {
    const c = this.ctx, buffer = this.made.get(name);
    if (!buffer || !c || c.state !== 'running' || gain < 0.004) return;
    const s = new AudioBufferSourceNode(c, { buffer, playbackRate: rate }), g = new GainNode(c, { gain }), p = new StereoPannerNode(c, { pan: clamp(pan, -1, 1) });
    let tail = s;
    if (dull) { const f = new BiquadFilterNode(c, { type: 'lowpass', frequency: dull, Q: 0.4 }); s.connect(f); tail = f; }
    tail.connect(g).connect(p).connect(inside ? this.console : this.world);
    if (wet && !inside) { const w = new GainNode(c, { gain: wet }); p.connect(w).connect(this.room); }
    s.start(c.currentTime + delay);
  }
  // A sound that runs all the time. `gain` 0 leaves it silent, and it only starts once it is first needed.
  bed(name, { gain, rate = 1, pan = 0, pitch = 18000, ease = 0.3 }) {
    const c = this.ctx, t = c.currentTime;
    let b = this.beds[name];
    if (!b) {
      const buffer = this.made.get(name);
      if (gain < 0.002 || !buffer) return;
      const s = new AudioBufferSourceNode(c, { buffer, loop: true, playbackRate: rate }), f = new BiquadFilterNode(c, { type: 'lowpass', frequency: pitch, Q: 0.4 }), g = new GainNode(c, { gain: 0 }), p = new StereoPannerNode(c, { pan });
      s.connect(f).connect(g).connect(p).connect(this.low); s.start(t, Math.random() * buffer.duration);
      b = this.beds[name] = { s, f, g, p };
    }
    b.g.gain.setTargetAtTime(gain, t, ease); b.s.playbackRate.setTargetAtTime(rate, t, ease); b.f.frequency.setTargetAtTime(pitch, t, ease); b.p.pan.setTargetAtTime(clamp(pan, -1, 1), t, 0.12);
  }
  // A blast close by dulls your hearing, and the hum of the boat drops out behind it
  stun(k) {
    if (!this.ctx || k < 0.05) return;
    const t = this.ctx.currentTime, f = this.ears.frequency, g = this.low.gain;
    f.cancelScheduledValues(t); f.setValueAtTime(18000, t); f.setValueAtTime(18000, t + 0.12); f.exponentialRampToValueAtTime(18000 * (520 / 18000) ** k, t + 0.5); f.setTargetAtTime(18000, t + 0.9 + k, 1.1);
    g.cancelScheduledValues(t); g.setTargetAtTime(1 - 0.75 * k, t, 0.02); g.setTargetAtTime(1, t + 0.8 + k, 0.9);
  }

  // ---- what you hear all the time ----
  // me: your boat. ship: the nearest detected submarine. fish: the nearest torpedo that is not yours.
  // chaser: how far off the nearest one homing on you is.
  ambience({ on, speed = 0, cav = false, flood = 0, depth = 0, jet = null, ship = null, fish = null, chaser = null, drone = false, ride = false, quiet = 0, lure = null, whale = null, freighter = null, rotor = null, plane = null, fighter = null, cannon = null, gunner = null, warship = null }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const under = this.ear.under, now = this.ctx.currentTime, deep = clamp(depth / 320, 0, 1);
    this.bed('sea', { gain: under ? 0.34 + 0.16 * deep : 0.05, pitch: under ? 900 - 450 * deep : 380, rate: 1 - 0.18 * deep });
    this.bed('wind', { gain: under ? 0 : 0.09, ease: 0.12 });
    this.bed('waves', { gain: under ? 0 : on ? 0.28 : 0.18, ease: 0.12 });
    this.bed('machinery', { gain: on ? (0.09 + 0.07 * speed) * (1 - 0.8 * quiet) : 0, rate: 0.96 + 0.1 * speed });
    // Its beat tells you your speed, and a boat that is found gives itself away in the same way
    const wet = under ? 1 : 0.22; // from above the water the screw is only a thud through the hull
    this.bed('propeller', { gain: on ? (1 - 0.55 * quiet) * wet * (0.05 * Math.min(1, speed * 6) + speed ** 1.5 * 0.42) : 0, rate: 0.55 + speed * 0.75, pitch: under ? 18000 : 260 });
    if (!on || !cav) this.cavSince = null; else this.cavSince ??= now;
    this.bed('cavitation', { gain: this.cavSince === null || !under ? 0 : now - this.cavSince < 2.5 ? 0.5 : 0.27, rate: 0.8 + speed * 0.35, ease: 0.6 }); // noticeable as it starts, then it settles
    this.bed('flooding', { gain: on && flood > 0 ? 0.1 + 0.09 * Math.min(3, flood) : 0, pitch: 3800, ease: 0.5 });
    this.bed('jet', { gain: jet ? jet.near ** 2 * (under ? 0.14 : 0.75) : 0, pan: jet?.pan ?? 0, rate: 0.8 + (jet?.near ?? 0) * 0.4, pitch: under ? 500 : 9000, ease: 0.08 });
    this.other('ship', 'propeller', ship && { ...ship, gain: ship.near ** 2 * (0.1 + 0.6 * ship.speed), rate: 0.6 + ship.speed * 0.8, pitch: 260 + 900 * ship.near });
    this.other('lure', 'propeller', lure && { ...lure, gain: lure.near ** 2 * 0.4, rate: 0.95, pitch: 300 + 800 * lure.near });
    this.bed('whale', whale ? { gain: (0.05 + 0.75 * whale.near ** 1.4) * (under ? 1 : 0.3), pan: whale.pan, pitch: 420 + 2400 * whale.near, ease: 1.2 } : { gain: 0, ease: 1.2 });
    this.bed('freighter', freighter ? { gain: freighter.near ** 1.6 * 0.6 * (under ? 1 : 0.4), pan: freighter.pan, pitch: 180 + 900 * freighter.near, ease: 0.5 } : { gain: 0, ease: 0.5 });
    this.bed('warship', warship ? { gain: warship.near ** 1.6 * 0.6 * (under ? 1 : 0.4) * Math.min(1, 0.4 + warship.of.v / 14), pan: warship.pan, pitch: 260 + 1600 * warship.near, ease: 0.5 } : { gain: 0, ease: 0.5 });
    // Aircraft: blades that beat the air, and jets high up. Under water only the lowest part of either gets through
    this.bed('rotor', rotor ? { gain: rotor.near ** 1.8 * (under ? 0.45 : 0.8), pan: rotor.pan, pitch: under ? 160 + 260 * rotor.near : 500 + 5000 * rotor.near ** 2, ease: 0.25 } : { gain: 0, ease: 0.4 });
    this.bed('airliner', plane ? { gain: plane.near ** 1.5 * (under ? 0.05 : 0.5), pan: plane.pan, pitch: under ? 200 : 350 + 2600 * plane.near ** 2, ease: 0.4 } : { gain: 0, ease: 0.6 });
    this.bed('fighter', fighter ? { gain: (fighter.own ? 0.3 : fighter.near ** 1.8 * 0.95) * (0.7 + 0.45 * fighter.burn) * (under ? 0.12 : 1), pan: fighter.own ? 0 : fighter.pan, pitch: under ? 260 : (fighter.own ? 1500 : 500 + 6500 * fighter.near ** 2) * (1 + 0.8 * fighter.burn), rate: 0.9 + 0.2 * fighter.burn, ease: fighter.own ? 0.3 : 0.12 } : { gain: 0, ease: 0.5 });
    this.bed('cannon6', cannon ? { gain: (cannon.own ? 0.62 : 0.9 * cannon.near ** 1.6) * (under ? 0.15 : 1), pan: cannon.own ? 0 : cannon.pan, pitch: under ? 300 : cannon.own ? 5200 : 700 + 8000 * cannon.near, ease: 0.02 } : { gain: 0, ease: 0.05 });
    this.bed('minigun', gunner ? { gain: (gunner.own ? 0.6 : 0.75 * gunner.near ** 1.6) * (under ? 0.12 : 1), pan: gunner.own ? 0 : gunner.pan, pitch: under ? 300 : gunner.own ? 7000 : 700 + 8000 * gunner.near, ease: 0.02 } : { gain: 0, ease: 0.04 });
    this.other('fish', 'runner', fish && { ...fish, gain: fish.near ** 2 * 0.75, rate: fish.of?.nk ? 0.55 : 1, pitch: 350 + 3600 * fish.near ** 2 });
    this.bed('thruster', { gain: drone ? 0.13 : 0, pitch: 2400, ease: 0.7 });
    if (ride) this.other('ride', 'runner', { near: 1, pan: 0, gain: 0.3, rate: ride === 'slow' ? 0.55 : 1, pitch: 2600 }); else this.other('ride', 'runner', null);
    if (drone && now > this.nextTick) { this.nextTick = now + 0.62; this.play('scanTick', { gain: 0.045, wet: 0.5 }); }
    // The nearer a torpedo gets, the faster its sonar looks for you
    if (chaser && now > this.nextSeek) { this.nextSeek = now + clamp(chaser.distance / 620, 0.13, 1.5); this.play('seeker', { gain: 0.12 + 0.4 * chaser.near ** 2, pan: chaser.pan, wet: 0.3 }); }
    // Steel under pressure: now and then from 120 m, and more often the deeper you go
    if (!on || depth < 120) this.nextCreak = Math.max(this.nextCreak, now + 4);
    else if (now > this.nextCreak) { const k = clamp((depth - 120) / 210, 0, 1); this.nextCreak = now + (26 - 20 * k) * (0.5 + Math.random()); this.creak(0.1 + 0.4 * k * k); }
  }
  // The same recording can run for two things at once, so each has a bed under its own name
  other(key, name, o) {
    if (!this.beds[key] && o && this.made.has(name)) this.made.set(key, this.made.get(name));
    this.bed(key, o ? { gain: o.gain, pan: o.pan, rate: o.rate, pitch: o.pitch, ease: 0.15 } : { gain: 0, ease: 0.25, pan: 0 });
  }

  // ---- weapons ----
  torpedo(heavy) { this.play('torpedo', { gain: heavy ? 1 : 0.8, wet: 0.12, rate: heavy ? 0.74 : 1 }); } // heavy: a nuclear one, lower and slower
  launch(p, heavy) { this.play('launchFar', { rate: heavy ? 0.7 : 1, gain: 0.3 + 0.4 * p.near, pan: p.pan, dull: 700, wet: 0.5 }); this.alarm(0.4); }
  reload() { this.play('reload', { gain: 0.2, wet: 0.05 }); }
  // Close by you hear the crack and the water. Far off only the rumble gets through, a moment later.
  boom(p, size = 1) {
    const n = p.near, name = n > 0.72 ? 'blastNear' : n > 0.35 ? 'blastMid' : 'blastFar', air = !this.ear.under;
    this.play(name, { gain: size * (0.16 + 0.84 * n ** 1.5), pan: p.pan * 0.7, rate: 0.92 + Math.random() * 0.14, delay: (1 - n) * 0.9, wet: 0.3 + 0.4 * (1 - n), dull: air ? 500 : 0 });
    if (n > 0.8) this.stun((n - 0.8) * 2.5 * size);
  }
  hit() { this.play('struck', { gain: 1, wet: 0.1 }); this.stun(1); this.creak(0.35, 2.6); }
  crunch(k = 1) { this.play('crunch', { gain: 0.35 + 0.55 * k, wet: 0.08, rate: 0.9 + Math.random() * 0.2 }); }
  eject(p) { this.play('eject', { gain: 0.12 + 0.75 * p.near ** 1.5, pan: p.pan, wet: 0.2 }); }
  rocket(p) { this.play('rocket', { gain: 0.1 + 0.8 * p.near ** 1.5, pan: p.pan, dull: this.ear.under ? 420 : 0, wet: this.ear.under ? 0.4 : 0.05 }); }
  bay() { this.play('bay', { gain: 0.6, wet: 0.12 }); }
  // Everyone hears a ballistic missile leave, however far away: the sea carries it
  icbm(p) { const n = p.near; this.play('icbm', { gain: 0.4 + 0.6 * n ** 1.5, pan: p.pan * 0.7, dull: this.ear.under ? 300 + 900 * n : n > 0.5 ? 0 : 1500, wet: this.ear.under ? 0.45 : 0.1 }); }
  // A nuclear blast. Under water its shock arrives first and hardest. In air it comes rolling in later.
  nuclear(p, distance, size = 1) { // size: a nuclear torpedo's is smaller, so it is over sooner
    const n = p.near, under = this.ear.under;
    this.play('nuclear', { rate: 1 + 0.35 * (1 - size), gain: (0.45 + 0.55 * n) * (0.6 + 0.4 * size), pan: p.pan * 0.4, delay: Math.min(under ? 2.5 : 5, distance / (under ? 1500 : 340)), dull: under ? 380 + 2600 * n ** 3 : n > 0.6 ? 0 : 900 + 3000 * n, wet: under ? 0.5 : 0.25 });
    if (n > 0.6) setTimeout(() => this.stun(Math.min(1, (n - 0.6) * 3)), Math.min(5000, (distance / (under ? 1500 : 340)) * 1000));
  }
  // `near`: how close the nearest sheet of light is, 0 to 1
  sheets(near, pan) { if (this.ctx) this.bed('sheet', { gain: 0.42 * near ** 1.6, pan, pitch: this.ear.under ? 420 : 9000, ease: 0.12 }); }
  sheetOn(p) { this.play('sheetOn', { gain: 0.12 + 0.6 * p.near, pan: p.pan, delay: (1 - p.near) * 1.5, dull: this.ear.under ? 300 : 0, wet: 0.5 }); }
  orbitLock(you) { this.play('orbitLock', { gain: you ? 0.6 : 0.34, inside: true }); }
  orbitFall(p) { this.play('orbitFall', { gain: 0.1 + 0.8 * p.near, pan: p.pan * 0.5, dull: this.ear.under ? 500 : 500 + 9000 * p.near ** 2, wet: 0.3 }); }
  orbitBlast(p, wait) {
    const n = p.near, under = this.ear.under; this.play('orbitBlast', { gain: 0.6 + 0.4 * n, pan: p.pan * 0.4, delay: wait, dull: under ? 420 + 2600 * n ** 3 : n > 0.6 ? 0 : 900 + 3500 * n, wet: under ? 0.5 : 0.3 });
    if (n > 0.45) setTimeout(() => this.stun(Math.min(1, (n - 0.45) * 2.5)), wait * 1000);
  }
  tide(k) { this.play('tide', { gain: 0.25 + 0.7 * k, dull: this.ear.under ? 700 : 0, wet: 0.15 }); }
  thump(p) { this.play('thump', { gain: 0.1 + 0.7 * p.near ** 1.5, pan: p.pan, dull: this.ear.under ? 500 : 0, wet: this.ear.under ? 0.4 : 0.1 }); }
  salvo(p) { this.play('salvo', { gain: 0.08 + 0.6 * p.near ** 1.5, pan: p.pan, dull: this.ear.under ? 500 : 0, wet: this.ear.under ? 0.4 : 0.1 }); }
  flares(p) { this.play('flares', { gain: 0.08 + 0.55 * p.near ** 1.4, pan: p.pan, dull: this.ear.under ? 400 : 0, wet: 0.12 }); }
  dart(p) { this.play('dart', { gain: 0.1 + 0.7 * p.near ** 1.5, pan: p.pan, wet: 0.15 }); }
  sonic(p, distance) { this.play('sonic', { gain: 0.15 + 0.85 * p.near ** 1.2, pan: p.pan, delay: Math.min(6, distance / 343), dull: this.ear.under ? 260 : 1200 + 9000 * p.near, wet: this.ear.under ? 0.45 : 0.16 }); }
  jetBoom(p, distance) { // close by it leaves your ears dull for a moment
    const late = Math.min(14, distance / 343), { under } = this.ear; this.play('jetBoom', { gain: 0.22 + 0.93 * p.near ** 1.1, pan: p.pan * 0.6, delay: late, dull: under ? 260 : 1600 + 15000 * p.near, wet: under ? 0.45 : 0.22 });
    if (!under && p.near > 0.8) setTimeout(() => this.stun((p.near - 0.8) * 2.2), late * 1000);
  }
  airburst(p, k = 1) { this.play('airburst', { gain: k * (0.12 + 0.7 * p.near), pan: p.pan, delay: (1 - p.near) * 0.7, dull: this.ear.under ? 420 : 0, wet: this.ear.under ? 0.5 : 0.1 }); }
  incoming() { this.play('incoming', { gain: 0.34, inside: true }); }
  // One canister leaves its tube, heard as it does: a small thump
  canister(p) { this.play(`canister${pick(3)}`, { gain: 0.1 + 0.5 * p.near, pan: p.pan, rate: 0.88 + Math.random() * 0.26, wet: 0.1 }); }
  drone() { this.play('seascan', { gain: 0.65, wet: 0.12 }); }
  mine() { this.play('mine', { gain: 0.5 }); }
  scrap(p) { this.play('scrap', { gain: 0.15 + 0.6 * p.near, pan: p.pan }); }

  // ---- the hull and the sea ----
  creak(gain = 0.3, delay = 0) { this.play(Math.random() < 0.3 ? `pop${pick(2)}` : `creak${pick(4)}`, { gain, delay, pan: Math.random() - 0.5, rate: 0.82 + Math.random() * 0.3, wet: 0.35 }); }
  breakup(p, delay = 0.8) { this.play('breakup', { gain: 0.15 + 0.7 * p.near, pan: p.pan, delay, wet: 0.5, dull: 500 + 3500 * p.near }); }
  implode(p) { this.play('implode', { gain: 0.2 + 0.8 * p.near, pan: p.pan, wet: 0.4, dull: p.near > 0.7 ? 0 : 300 + 1500 * p.near }); if (p.near > 0.7) setTimeout(() => this.stun(1), 800); }
  blow() { this.play('blow', { gain: 0.6, wet: 0.1 }); }
  plunge(far) { this.play('plunge', far ? { gain: 0.15, dull: 700, wet: 0.5 } : { gain: 0.6, wet: 0.1 }); }
  blowFar() { this.play('blow', { gain: 0.16, dull: 700, wet: 0.5 }); }
  splash(p, k = 1) { this.play('splash', { gain: 0.75 * p.near * k, pan: p.pan, dull: this.ear.under ? 600 : 0 }); }
  breach(p) { this.play('surface', { gain: 0.6 * p.near, pan: p.pan, dull: this.ear.under ? 700 : 0 }); }
  cross(up) { this.play(up ? 'surface' : 'submerge', { gain: 0.32, wet: 0.05 }); }

  // ---- sonar ----
  ping() { this.play('ping', { gain: 0.42, wet: 0.4 }); }
  warPing(p) { this.play('warPing', { gain: 0.14 + 0.5 * p.near, pan: p.pan, dull: 1500 + 7000 * p.near, wet: 0.5 }); }
  cannon(p) { this.play('cannon', { gain: 0.1 + 0.8 * p.near ** 1.4, pan: p.pan, delay: (1 - p.near) * 1.2, dull: this.ear.under ? 380 : 900 + 9000 * p.near, wet: this.ear.under ? 0.4 : 0.15 }); }
  gatling(p) { this.play('gatling', { gain: 0.05 + 0.6 * p.near ** 1.5, pan: p.pan, dull: this.ear.under ? 320 : 700 + 9000 * p.near, wet: 0.12 }); }
  pinged(p = HERE) { this.play('pinged', { gain: 0.5, pan: p.pan, wet: 0.4 }); }
  // An echo comes back later and fainter the further away the boat is
  // A whale: slow heavy clicks through the water, and its breath at the surface
  whalePulse(p) { this.play('whalePulse', { gain: 0.12 + 0.6 * p.near ** 1.3, pan: p.pan, dull: 900 + 7000 * p.near, wet: 0.55 }); }
  spout(p) { this.play('spout', { gain: 0.4 * p.near ** 1.5 * (this.ear.under ? 0.3 : 1), pan: p.pan, dull: this.ear.under ? 700 : 0, wet: 0.1 }); }
  echoBack(p = HERE) { this.play('answer', { gain: 0.14 + 0.2 * p.near, pan: p.pan, wet: 0.5 }); }
  minePing(own, p = HERE) { this.play('minePing', { gain: own ? 0.16 : 0.42, pan: p.pan, wet: 0.45, dull: own ? 3000 : 0 }); }
  sweep() { this.play('sweep', { gain: 0.4, wet: 0.6 }); }

  // ---- the control room ----
  alarm(gain = 0.5) { this.play('alarm', { gain: gain * 0.7, inside: true }); }
  contact() { this.play('contact', { gain: 0.16, inside: true }); }
  good() { this.play('confirm', { gain: 0.2, inside: true }); }
  click() { this.play('lever', { gain: 0.22, rate: 0.95 + Math.random() * 0.1, inside: true }); }
  denied() { this.play('denied', { gain: 0.24, inside: true }); }
  report() { this.play('report', { gain: 0.14, inside: true }); }
  repaired() { this.play('repaired', { gain: 0.4, wet: 0.1 }); }
}
