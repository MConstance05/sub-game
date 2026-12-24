// Every sound is synthesised, so there are no audio files to download.
export class Sound {
  constructor(volume) { this.volume = volume; }

  // Browsers only allow sound after a click or key press
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext());
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    const limit = c.createDynamicsCompressor();
    this.master.connect(limit).connect(c.destination);
    const len = c.sampleRate * 3;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.echo = c.createDelay(1); this.echo.delayTime.value = 0.34;
    const fb = c.createGain(); fb.gain.value = 0.42;
    const tone = c.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 1500;
    this.echo.connect(tone).connect(fb).connect(this.echo);
    tone.connect(this.master);

    // Constant beds: the sea, the reactor hum and the propeller
    this.sea = this.bed('lowpass', 260, 0);
    this.prop = this.bed('bandpass', 90, 0);
    // Cavitation: a low churn that throbs with the propeller blades
    this.churn = this.bed('lowpass', 150, 0);
    this.throb = c.createOscillator(); this.throb.frequency.value = 3;
    this.throbDepth = c.createGain(); this.throbDepth.gain.value = 0;
    this.throb.connect(this.throbDepth).connect(this.churn.g.gain); this.throb.start();
    this.jet = this.bed('bandpass', 700, 0); // a cruise missile passing overhead
    this.hum = c.createOscillator(); this.hum.type = 'triangle'; this.hum.frequency.value = 48;
    this.humGain = c.createGain(); this.humGain.gain.value = 0;
    this.hum.connect(this.humGain).connect(this.master); this.hum.start();
  }
  bed(type, freq, gain) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = freq; g.gain.value = gain;
    s.connect(f).connect(g).connect(this.master); s.start();
    return { f, g };
  }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }

  ambience({ speed, cav, under, on, jet = 0 }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.3);
    set(this.sea.g.gain, on ? (under ? 0.16 : 0.1) : 0.05);
    set(this.sea.f.frequency, under ? 190 : 900);
    set(this.humGain.gain, on ? 0.025 + speed * 0.04 : 0);
    set(this.hum.frequency, 42 + speed * 34);
    set(this.prop.g.gain, on ? speed * speed * 0.24 : 0);
    set(this.prop.f.frequency, 70 + speed * 130);
    this.jet.g.gain.setTargetAtTime(jet * (under ? 0.1 : 0.5), t, 0.08);
    this.jet.f.frequency.setTargetAtTime((under ? 220 : 620) + jet * 500, t, 0.08);
    // Noticeable as it starts, then it settles into the background
    if (!on || !cav) this.cavSince = null; else this.cavSince ??= t;
    const churn = this.cavSince === null ? 0 : t - this.cavSince < 2.5 ? 0.3 : 0.17;
    this.churn.g.gain.setTargetAtTime(churn, t, 0.8);
    this.throbDepth.gain.setTargetAtTime(churn * 0.55, t, 0.8);
    set(this.throb.frequency, 1.6 + speed * 2.2);
  }

  tone(freq, dur, { gain = 0.2, type = 'sine', to = freq, delay = 0, echo = false } = {}) {
    if (!this.ctx || gain < 0.0005) return; // too far away to hear
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); if (echo) g.connect(this.echo);
    o.start(t); o.stop(t + dur + 0.05);
  }
  hiss(dur, { gain = 0.4, from = 800, to = 100, type = 'lowpass', attack = 0.01, delay = 0, hold = 0 } = {}) { // hold: seconds before it starts to die away
    if (!this.ctx || gain < 0.0005) return; // too far away to hear
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = type;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); if (hold) g.gain.exponentialRampToValueAtTime(gain * 0.55, t + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
  }

  ping(own) { this.tone(own ? 1180 : 1420, 1.3, { gain: own ? 0.24 : 0.34, to: own ? 1130 : 1390, echo: true }); }
  echoBack() { this.tone(1150, 0.7, { gain: 0.09, to: 1130, echo: true }); }
  torpedo() {
    this.tone(105, 0.5, { gain: 0.6, to: 36 }); // the slug of water that pushes it out
    this.hiss(0.9, { gain: 0.5, from: 520, to: 90, attack: 0.05 }); // water rushing through the tube
    for (let i = 0; i < 6; i++) { // bubbles from the open tube
      const f = 210 + Math.random() * 260;
      this.tone(f, 0.09, { gain: 0.05, to: f * 1.6, delay: 0.3 + i * 0.09 + Math.random() * 0.06 });
    }
    this.tone(235, 2.6, { gain: 0.05, to: 330, type: 'triangle', delay: 0.4 }); // its motor, fading as it runs out
    this.tone(118, 2.4, { gain: 0.07, to: 160, delay: 0.4 });
  }
  drone() { // the bow door, a push of water, then a small electric motor winding up
    this.tone(74, 0.35, { gain: 0.35, to: 52 }); this.hiss(1.6, { gain: 0.22, from: 420, to: 140, attack: 0.25, delay: 0.5 });
    for (let i = 0; i < 8; i++) { const f = 320 + Math.random() * 380; this.tone(f, 0.08, { gain: 0.03, to: f * 1.6, delay: 0.7 + i * 0.12 + Math.random() * 0.06 }); }
    this.tone(210, 3, { gain: 0.045, to: 520, type: 'triangle', delay: 1 });
  }
  mine() { // a small hatch, a puff of air, then the ribs clicking open
    this.tone(96, 0.22, { gain: 0.3, to: 58 }); this.hiss(0.8, { gain: 0.16, from: 700, to: 200, attack: 0.05, delay: 0.1 });
    for (let i = 0; i < 6; i++) this.tone(900 + i * 40, 0.03, { gain: 0.03, type: 'triangle', delay: 1.7 + i * 0.09 });
  }
  minePing(own) { for (const d of [0, 0.22]) this.tone(own ? 1560 : 1700, 0.5, { gain: own ? 0.13 : 0.26, to: own ? 1520 : 1640, delay: d, echo: true }); }
  // near: 1 right here, 0 far away. Heard from under water, everything above it is dull and quiet
  eject(near) { // gas throwing the missile out of its tube
    const g = 0.15 + near * 0.6;
    this.tone(82, 0.7, { gain: g, to: 30 });
    this.hiss(1.6, { gain: g * 0.8, from: 420, to: 130, attack: 0.03 });
    for (let i = 0; i < 9; i++) { const f = 130 + Math.random() * 220; this.tone(f, 0.12, { gain: g * 0.1, to: f * 1.5, delay: 0.2 + i * 0.11 + Math.random() * 0.06 }); }
  }
  // The camera going through the surface: water closing over it, or draining off
  cross(up) { this.hiss(up ? 1.3 : 0.9, { gain: 0.12, from: up ? 500 : 2200, to: up ? 2600 : 260, attack: up ? 0.12 : 0.03 }); }
  breach(near, under) { this.hiss(1.9, { gain: near * (under ? 0.2 : 0.4), from: under ? 500 : 2600, to: under ? 150 : 500, attack: 0.06 }); }
  splash(near) { // a hull breaking the surface: a heavy slap of water, then it runs off
    if (near < 0.03) return;
    this.hiss(2.6, { gain: near * 0.6, from: 1900, to: 240, attack: 0.05 }); this.tone(58, 0.9, { gain: near * 0.5, to: 26 });
  }
  rocket(near, under) { // a crack as the booster lights, then a roar that falls away as it climbs
    const g = (0.1 + near * 0.75) * (under ? 0.5 : 1), k = under ? 0.25 : 1;
    this.hiss(0.25, { gain: g, from: 3800 * k, to: 500 * k });
    this.hiss(4.6, { gain: g, from: 1500 * k, to: 170 * k, attack: 0.12, hold: 2.2 });
    this.hiss(5.4, { gain: g * 0.9, from: 190, to: 50, attack: 0.08, hold: 2.6 });
    this.tone(58, 3.4, { gain: g * 0.45, to: 34, type: 'triangle' });
  }
  boom(near) { // near: 1 right here, 0 far away
    const g = 0.12 + near * 0.95;
    this.hiss(2.8, { gain: g, from: 260 + near * 1100, to: 38 });
    this.tone(72, 1.6, { gain: g * 0.9, to: 24 });
    if (near > 0.4) this.hiss(0.18, { gain: 0.6, from: 5000, to: 700 });
  }
  implode(near) { // plates cracking, a huge dull slam, then the rebound rolling away
    const g = 0.12 + near * 0.9;
    for (const [d, f] of [[0, 210], [0.17, 160], [0.31, 250], [0.42, 130], [0.5, 190]]) { this.tone(f, 0.16, { gain: g * 0.2, to: f * 0.4, type: 'triangle', delay: d }); this.hiss(0.07, { gain: g * 0.35, from: 2400, to: 500, delay: d }); }
    this.tone(74, 1.5, { gain: g, to: 17, delay: 0.85 });
    this.hiss(0.5, { gain: g, from: 1800, to: 60, delay: 0.85 });
    this.hiss(5, { gain: g * 0.9, from: 170, to: 34, attack: 0.25, delay: 1.0, hold: 2 });
    this.groan(1.6); this.groan(2.7);
  }
  hit() { this.boom(1); this.tone(310, 0.7, { gain: 0.16, to: 90, type: 'square' }); this.groan(0.6); }
  groan(delay = 0) { this.tone(128, 1.7, { gain: 0.13, to: 78, type: 'sawtooth', delay, echo: true }); }
  decoy() { // a ripple of soft thumps as the pods leave, then fizzing
    for (let i = 0; i < 7; i++) this.tone(150 + Math.random() * 60, 0.16, { gain: 0.16, to: 60, delay: i * 0.12 + Math.random() * 0.05 });
    this.hiss(2.6, { gain: 0.14, from: 1100, to: 420, type: 'bandpass', attack: 0.3 });
  }
  blow() { this.hiss(6, { gain: 0.6, from: 700, to: 2600, type: 'bandpass', attack: 0.3 }); }
  warn() { this.tone(880, 0.12, { gain: 0.16, type: 'square' }); this.tone(660, 0.12, { gain: 0.16, type: 'square', delay: 0.15 }); }
  click() { this.tone(520, 0.05, { gain: 0.06, type: 'triangle' }); }
  denied() { this.tone(190, 0.14, { gain: 0.1, type: 'square' }); }
  report() { [660, 880, 660, 990, 880].forEach((f, i) => this.tone(f, 0.07, { gain: 0.07, type: 'triangle', delay: i * 0.09 })); }
  contact() { this.tone(620, 0.09, { gain: 0.1 }); this.tone(930, 0.13, { gain: 0.1, delay: 0.09 }); }
  good() { this.tone(520, 0.12, { gain: 0.12 }); this.tone(780, 0.22, { gain: 0.12, delay: 0.1 }); }
}
