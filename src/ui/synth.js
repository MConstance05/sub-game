// The recipes for every sound in the game. Nothing is recorded, so there are no files to download. Each one is
// built from what makes the real thing sound as it does: turbulent water, clouds of small bubbles, thick steel
// that rings for a moment on many unrelated notes, and plates that stick and slip under load. Notes never slide
// up or down, because that is what makes a sound effect come across as a cartoon.
export const RATE = 32000;
const TAU = Math.PI * 2;

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const ease = (a, b, k) => a * (b / a) ** k; // from a to b in even steps of pitch

class Take {
  constructor(seconds, seed) { this.d = new Float32Array(Math.ceil(seconds * RATE)); this.r = rng(seed * 7919 + 17); for (let i = 0; i < 8; i++) this.r(); }
  // Mix a layer in, with its loudest moment at `gain`
  mix(layer, at, gain) {
    let peak = 0; for (const v of layer) peak = Math.max(peak, Math.abs(v));
    if (!peak) return this;
    const from = Math.round(at * RATE), k = gain / peak;
    for (let i = 0; i < layer.length && from + i < this.d.length; i++) this.d[from + i] += layer[i] * k;
    return this;
  }
  // Noise through a filter that moves from one pitch to another: water, air and the body of a blast
  noise({ at = 0, dur = this.d.length / RATE - at, type = 'low', from = 500, to = from, q = 0.7, attack = 0.005, hold = 0, fade = dur / 4, gain = 1, rough = 0, slow = 0.05, steep = false, pulse = null }) { // rough: how much its strength wanders, slow: about every how many seconds. steep: falls off twice as fast above its pitch, which leaves no hiss
    const n = Math.min(Math.ceil(dur * RATE), this.d.length - Math.round(at * RATE)), out = new Float32Array(Math.max(0, n));
    const wander = Math.round(slow * RATE), settle = 0.0015 / slow; let s1 = 0, s2 = 0, z1 = 0, z2 = 0, g = 0, a1 = 0, a2 = 0, a3 = 0, gust = 0.5, lag = 0.5, goal = 0.5;
    const k = 1 / q;
    for (let i = 0; i < n; i++) {
      const t = i / RATE;
      if (!(i & 31)) { g = Math.tan(Math.PI * Math.min(0.45, ease(from, to, i / n) / RATE)); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; if (i % wander < 32) goal = this.r(); gust += (goal - gust) * settle; if (steep) lag += (gust - lag) * settle; else lag = gust; }
      const x = this.r() * 2 - 1, v3 = x - s2, b = a1 * s1 + a2 * v3, l = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * b - s1; s2 = 2 * l - s2;
      let v = type === 'low' ? l : type === 'band' ? b * k : x - k * b - l;
      if (steep) { const w3 = v - z2, wb = a1 * z1 + a2 * w3; v = z2 + a2 * z1 + a3 * w3; z1 = 2 * wb - z1; z2 = 2 * v - z2; }
      const e = t < attack ? (t / attack) ** 1.5 : t < attack + hold ? 1 : Math.exp(-(t - attack - hold) / fade);
      out[i] = v * e * (1 - rough + rough * 2 * lag) * (hold > 90 ? 1 : Math.min(1, (n - i) / (n * 0.15))) * (pulse ? pulse(t) : 1);
    }
    return this.mix(out, at, gain);
  }
  // A jump in pressure that dies away at once: the edge of a shock wave
  edge(at, gain) {
    const out = new Float32Array(Math.ceil(0.05 * RATE)); for (let i = 0; i < out.length; i++) { const t = i / RATE; out[i] = Math.min(1, t * 6000) * (Math.exp(-t / 0.0045) - 0.35 * Math.exp(-t / 0.014)) * (1 - i / out.length); }
    return this.mix(out, at, gain);
  }
  // Many small bubbles, each a tiny note that dies in a few thousandths of a second. In numbers they are water.
  bubbles({ at = 0, dur, n, low = 300, high = 2400, gain = 0.3, bias = 1 }) {
    const out = new Float32Array(Math.ceil((dur + 0.15) * RATE));
    for (let b = 0; b < n; b++) {
      const f = ease(low, high, this.r()), start = Math.floor(this.r() ** bias * dur * RATE), life = 5.5 / f + 0.004, amp = this.r() ** 2 * (low / f) ** 0.4 * (bias === 1 ? 1 : (1 - start / (dur * RATE)) ** 1.6 * Math.min(1, start / (dur * RATE * 0.06) + 0.1)), // thinning out as they go
         m = Math.min(out.length - start, Math.floor(life * 6 * RATE)), ph = this.r() * TAU;
      for (let i = 0; i < m; i++) { const t = i / RATE; out[start + i] += amp * Math.sin(TAU * f * t + ph) * Math.exp(-t / life) * Math.min(1, t * 900); }
    }
    return this.mix(out, at, gain);
  }
  // Steel answering whatever strikes or drags on it: `blow` is run through every one of its notes at once
  ring(blow, notes, at, gain) {
    const out = new Float32Array(blow.length);
    for (const [f, amp, tau] of notes) {
      const r = Math.exp(-1 / (tau * RATE)), a = 2 * r * Math.cos((TAU * f) / RATE), b = -r * r, k = amp * Math.sin((TAU * f) / RATE); let y1 = 0, y2 = 0;
      for (let i = 0; i < blow.length; i++) { const y = blow[i] * k + a * y1 + b * y2; y2 = y1; y1 = y; out[i] += y * Math.min(1, (blow.length - i) / (blow.length * 0.25)); }
    }
    return this.mix(out, at, gain);
  }
  // A hard knock on steel. `soft` is how long the two are in contact: longer is duller.
  knock({ at = 0, dur = 1.2, notes, soft = 0.0015, gain = 1 }) {
    const blow = new Float32Array(Math.ceil(dur * RATE)), n = Math.max(2, Math.floor(soft * RATE));
    for (let i = 0; i < n; i++) blow[i] = Math.sin((Math.PI * i) / n) * (0.6 + 0.8 * this.r());
    return this.ring(blow, notes, at, gain);
  }
  // Plates under load, sticking and slipping: a ragged run of tiny cracks that the hull rings to
  creak({ at = 0, dur, slow = 14, fast = 60, notes, gain = 0.6 }) {
    const blow = new Float32Array(Math.ceil((dur + 0.5) * RATE)); let t = 0.02, rate = slow + (fast - slow) * this.r();
    while (t < dur) {
      const k = t / dur, swell = Math.sin(Math.PI * k ** 0.7), amp = swell * (0.25 + this.r()), i0 = Math.floor(t * RATE), n = 6 + Math.floor(this.r() * 26);
      for (let i = 0; i < n; i++) blow[i0 + i] += amp * (this.r() * 2 - 1);
      rate = Math.max(slow, Math.min(fast, rate + (this.r() - 0.5) * (fast - slow) * 0.35));
      t += (0.65 + 0.7 * this.r()) / rate + (this.r() < 0.05 ? 0.06 + this.r() * 0.12 : 0);
    }
    return this.ring(blow, notes, at, gain);
  }
  // Steady notes, for machinery and sonar: [pitch, loudness]
  notes({ at = 0, dur, list, attack = 0.01, hold = 0, fade = 1, gain = 0.2, pulse = null }) {
    const out = new Float32Array(Math.ceil(dur * RATE));
    for (const [f, amp] of list) { const ph = this.r() * TAU; for (let i = 0; i < out.length; i++) out[i] += amp * Math.sin((TAU * f * i) / RATE + ph); }
    for (let i = 0; i < out.length; i++) { const t = i / RATE; out[i] *= (t < attack ? t / attack : t < attack + hold ? 1 : Math.exp(-(t - attack - hold) / fade)) * Math.min(1, (out.length - i) / 900) * (pulse ? pulse(t) : 1); }
    return this.mix(out, at, gain);
  }
  // Squash the loudest parts, as an overloaded hydrophone or eardrum does. This also gives deep blasts
  // some body on small speakers.
  drive(k) { for (let i = 0; i < this.d.length; i++) this.d[i] = Math.tanh(this.d[i] * k); return this; }
  done(peak = 0.9) {
    let top = 0, low = 0; const d = this.d;
    for (let i = 0; i < d.length; i++) { low += (d[i] - low) * 0.003; d[i] -= low; top = Math.max(top, Math.abs(d[i])); } // nothing below hearing
    for (let i = 0; i < d.length; i++) d[i] *= (peak / (top || 1)) * Math.min(1, (d.length - 1 - i) / 320);
    return d;
  }
  // Make it run round without a seam, by laying its last part over its first
  loop(lap = 0.4, bend = 0.5, peak = 0.9) { // bend: 1 for steady notes, which line up, 0.5 for noise, which does not
    const n = Math.floor(lap * RATE), len = this.d.length - n, out = this.d.slice(0, len); let top = 0;
    for (let i = 0; i < n; i++) { const k = i / n; out[i] = this.d[i] * k ** bend + this.d[len + i] * (1 - k) ** bend; }
    for (const v of out) top = Math.max(top, Math.abs(v));
    for (let i = 0; i < len; i++) out[i] *= peak / (top || 1);
    return out;
  }
}

// The notes a piece of steel rings on. They have no harmony, and the higher they are the sooner they die.
function steel(seed, count, low, high, longest) {
  const r = rng(seed); for (let i = 0; i < 9; i++) r();
  return Array.from({ length: count }, (_, i) => { const f = ease(low, high, (i + r()) / count); return [f, (0.4 + 0.6 * r()) * (low / f) ** 0.35, longest * (low / f) ** 0.75 * (0.6 + 0.6 * r())]; });
}
const HULL = steel(3, 46, 58, 1500, 0.34), FRAME = steel(8, 26, 95, 900, 0.16), LATCH = steel(5, 22, 260, 3400, 0.07), LOOSE = steel(6, 18, 700, 5200, 0.05), PIPE = steel(12, 16, 320, 2600, 0.16);

function blast(t, k, dull) { // an explosion under water: the shock, the gas bubble opening, then the sea closing on it
  t.noise({ dur: 0.05, type: 'high', from: 1800, attack: 0.0004, fade: 0.008, gain: 0.9 * (1 - dull) });
  t.noise({ dur: 2.6, from: 1500 - 1150 * dull, to: 90, attack: 0.002 + 0.03 * dull, hold: 0.05, fade: 0.34 * k, gain: 1.5, q: 0.8 });
  t.noise({ dur: 3.4, from: 120, to: 48, attack: 0.012, hold: 0.12, fade: 0.55 * k, gain: 1.8, q: 1.2 });
  t.noise({ at: 0.55 * k, dur: 2, from: 210, to: 60, attack: 0.09, fade: 0.3, gain: 0.62, q: 0.9 }); // the bubble collapses
  t.drive(1.5);
  t.noise({ at: 0.12, dur: 4.8 * k, from: 420 - 220 * dull, to: 70, attack: 0.3, fade: 1.3, gain: 0.34, rough: 0.7 }); // and the rumble rolls away
  return t;
}
function water(t, at, dur, gain) { t.noise({ at, dur, from: 1400, to: 320, attack: dur * 0.12, fade: dur * 0.32, gain, rough: 0.8 }).bubbles({ at: at + dur * 0.1, dur: dur * 0.85, n: Math.round(260 * dur), low: 260, high: 1900, gain: gain * 0.8, bias: 1.5 }); }
function clatter(t, at, dur, n, gain) { for (let i = 0; i < n; i++) t.knock({ at: at + t.r() ** 1.6 * dur, dur: 0.35, notes: i % 3 ? LOOSE : LATCH, soft: 0.0004 + t.r() * 0.0008, gain: gain * (0.3 + 0.7 * t.r()) }); }
// A sonar pulse: a clean note, then the sea throwing it back from everywhere at once
function pulse(t, f, { at = 0, len = 0.16, gain = 0.9, tail = 0.35, fade = 1.0 }) {
  t.notes({ at, dur: len + 0.5, list: [[f, 1], [f * 1.004, 0.25]], attack: 0.006, hold: len, fade: 0.07, gain });
  t.noise({ at: at + 0.03, dur: fade * 3.6, type: 'band', from: f, q: 60, attack: len + 0.08, fade, gain: tail, rough: 0.5 });
}
const screw = (rate, depth, blades = 7) => { const each = Array.from({ length: blades }, (_, i) => 0.7 + 0.3 * Math.sin(i * 2.4 + 1)); return (t) => { const p = t * rate, k = p % 1; return 1 - depth + depth * each[Math.floor(p) % blades] * Math.exp(-k * 3.2) * Math.min(1, k * 12); }; };

export const RECIPES = {
  // ---- always running, blended by what the boat is doing ----
  sea: () => new Take(9, 1).noise({ from: 190, q: 0.6, attack: 0, hold: 99, gain: 0.8, rough: 0.6 }).noise({ type: 'band', from: 420, q: 0.5, attack: 0, hold: 99, gain: 0.14, rough: 0.9 }).loop(1.5),
  // Above the water. An even hiss, a quick flutter and separate little pops all sound like a radio between stations. So this
  // is low and smooth, swells over seconds, comes from both sides, and is one wave after another washing along the hull
  wind: () => [2, 102].map((seed) => new Take(17, seed).noise({ from: 170, q: 0.6, attack: 0, hold: 99, gain: 0.8, rough: 0.7, slow: 2.6, steep: true }).noise({ from: 380, q: 0.6, attack: 0, hold: 99, gain: 0.2, rough: 0.95, slow: 1.7, steep: true }).loop(3)),
  waves: () => [58, 158].map((seed) => {
    const t = new Take(25, seed);
    for (const [at, k, len] of [[0.3, 0.8, 5.6], [4.6, 1, 6.4], [9.8, 0.6, 5], [13.4, 0.95, 6.2], [18.4, 0.7, 5.4]]) { // the swell, and the water that runs off after it
      t.noise({ at: at + t.r() * 0.35, dur: len, from: 230, to: 130, attack: len * 0.36, fade: len * 0.2, gain: 0.8 * k, rough: 0.35, slow: 0.9, steep: true, q: 0.6 });
      t.noise({ at: at + len * 0.2 + t.r() * 0.5, dur: len * 0.8, from: 760, to: 300, attack: len * 0.26, fade: len * 0.18, gain: 0.3 * k, rough: 0.35, slow: 0.7, steep: true, q: 0.55 });
    }
    return t.loop(1);
  }),
  machinery: () => { // pumps, fans and turbines through the deck. All its notes fit the loop exactly.
    const t = new Take(4.5, 3); t.notes({ dur: 4.5, list: [[50, 1], [100, 0.55], [150, 0.22], [58.5, 0.5], [117, 0.25], [233.5, 0.07], [391, 0.03]], attack: 0, hold: 99, gain: 0.7 });
    return t.noise({ from: 260, q: 0.8, attack: 0, hold: 99, gain: 0.2, pulse: (s) => 0.85 + 0.15 * Math.sin(TAU * 4 * s) }).noise({ type: 'band', from: 900, q: 2, attack: 0, hold: 99, gain: 0.035 }).loop(0.5, 1);
  },
  propeller: () => new Take(7.4, 4).noise({ from: 150, q: 0.9, attack: 0, hold: 99, gain: 1, pulse: screw(5, 0.62) }).noise({ type: 'band', from: 420, q: 0.6, attack: 0, hold: 99, gain: 0.16, pulse: screw(5, 0.8) }).loop(0.4),
  cavitation: () => new Take(6.0, 5).noise({ from: 700, q: 0.6, attack: 0, hold: 99, gain: 0.5, pulse: screw(5, 0.8), rough: 0.3 }).bubbles({ dur: 5.9, n: 5200, low: 350, high: 3600, gain: 0.6 }).noise({ from: 130, attack: 0, hold: 99, gain: 0.5, pulse: screw(5, 0.7) }).loop(0.4),
  flooding: () => new Take(5, 6).noise({ type: 'band', from: 1500, q: 0.5, attack: 0, hold: 99, gain: 0.6, rough: 0.35 }).noise({ from: 330, attack: 0, hold: 99, gain: 0.5, rough: 0.6 }).bubbles({ dur: 4.9, n: 2600, low: 240, high: 2200, gain: 0.5 }).loop(0.6),
  jet: () => new Take(4, 7).noise({ from: 1100, q: 0.5, attack: 0, hold: 99, gain: 0.8, rough: 0.25 }).noise({ from: 160, attack: 0, hold: 99, gain: 0.7, rough: 0.4 }).loop(0.5),
  // A torpedo running: fast screws, a hard edge of broken water, and the thin whine of its motor
  runner: () => { const t = new Take(3.4, 8); t.noise({ type: 'band', from: 850, q: 0.6, attack: 0, hold: 99, gain: 0.8, pulse: screw(24, 0.6, 6) }).noise({ from: 230, attack: 0, hold: 99, gain: 0.5, pulse: screw(24, 0.5, 6) }); return t.notes({ dur: 3.4, list: [[612, 1], [1224, 0.4], [918, 0.3]], attack: 0, hold: 99, gain: 0.09 }).loop(0.4); },
  thruster: () => { const t = new Take(4.4, 9); t.notes({ dur: 4.4, list: [[165, 0.8], [330, 1], [495, 0.35], [667.5, 0.2]], attack: 0, hold: 99, gain: 0.3, pulse: (s) => 0.9 + 0.1 * Math.sin(TAU * 7.5 * s) }); return t.noise({ type: 'band', from: 520, q: 0.7, attack: 0, hold: 99, gain: 0.5, rough: 0.4 }).loop(0.4, 1); },

  // ---- weapons ----
  // Heard from inside the bow: the valve, compressed air ramming it out, the sea rushing in behind it, then
  // its screws going away
  torpedo: () => {
    const t = new Take(5.2, 21); t.knock({ dur: 0.5, notes: LATCH, soft: 0.001, gain: 0.32 });
    t.noise({ at: 0.05, dur: 1.4, from: 760, to: 110, attack: 0.006, hold: 0.09, fade: 0.17, gain: 1.25, q: 0.8 }).noise({ at: 0.05, dur: 1.2, from: 105, to: 60, attack: 0.012, hold: 0.1, fade: 0.2, gain: 1.4, q: 1.1 }).drive(1.3);
    t.knock({ at: 0.06, dur: 1.4, notes: HULL, soft: 0.006, gain: 0.42 });
    t.noise({ at: 0.12, dur: 2.2, type: 'band', from: 900, to: 380, q: 0.5, attack: 0.16, fade: 0.5, gain: 0.42, rough: 0.6 }).bubbles({ at: 0.3, dur: 1.9, n: 560, low: 240, high: 1500, gain: 0.3, bias: 1.7 });
    t.noise({ at: 0.5, dur: 4.6, type: 'band', from: 900, to: 330, q: 0.7, attack: 0.5, fade: 1.2, gain: 0.26, pulse: screw(24, 0.6, 6) });
    return t.knock({ at: 1.55, dur: 0.7, notes: FRAME, soft: 0.003, gain: 0.26 }).done();
  },
  launchFar: () => new Take(3.6, 22).noise({ dur: 1.6, from: 300, to: 90, attack: 0.02, hold: 0.05, fade: 0.3, gain: 1, q: 0.9 }).noise({ at: 0.35, dur: 3.2, type: 'band', from: 620, to: 520, q: 0.8, attack: 0.5, fade: 1.1, gain: 0.42, pulse: screw(24, 0.65, 6) }).done(),
  reload: () => new Take(1.7, 23).noise({ dur: 0.8, type: 'band', from: 480, q: 1.2, attack: 0.12, hold: 0.3, fade: 0.12, gain: 0.18 }).knock({ at: 0.72, notes: FRAME, dur: 0.6, soft: 0.004, gain: 0.8 }).knock({ at: 0.98, notes: LATCH, dur: 0.5, soft: 0.0012, gain: 0.45 }).done(),
  blastNear: () => { const t = blast(new Take(6, 31), 1.1, 0); water(t, 0.5, 4, 0.3); return t.done(1); },
  blastMid: () => { const t = blast(new Take(6, 32), 1.1, 0.55); return t.done(); },
  blastFar: () => blast(new Take(6.4, 33), 1.25, 1).done(),
  // A weapon going off against your own hull, from inside
  struck: () => {
    const t = blast(new Take(6.5, 34), 0.9, 0.1); t.knock({ at: 0.004, dur: 2.2, notes: HULL, soft: 0.0025, gain: 1.15 }).knock({ at: 0.03, dur: 1.4, notes: FRAME, soft: 0.002, gain: 0.7 }).drive(1.2);
    clatter(t, 0.12, 1.5, 26, 0.2); t.creak({ at: 0.75, dur: 2.2, slow: 10, fast: 44, notes: HULL, gain: 0.42 });
    t.noise({ at: 0.5, dur: 5, type: 'band', from: 1500, to: 900, q: 0.5, attack: 0.5, hold: 1, fade: 1.2, gain: 0.16, rough: 0.4 }); return t.done(1);
  },
  crunch: () => { const t = new Take(4, 35); t.knock({ dur: 1.6, notes: HULL, soft: 0.005, gain: 1 }).noise({ dur: 1.2, from: 420, to: 90, attack: 0.004, fade: 0.2, gain: 1 }).drive(1.3); t.creak({ at: 0.1, dur: 1.8, slow: 26, fast: 95, notes: FRAME, gain: 0.7 }).noise({ at: 0.1, dur: 2, type: 'band', from: 700, to: 420, q: 0.6, attack: 0.1, fade: 0.5, gain: 0.4, rough: 1 }); clatter(t, 0.2, 1, 9, 0.14); return t.done(); },
  eject: () => { const t = new Take(3.6, 41); t.knock({ dur: 0.6, notes: LATCH, gain: 0.3 }).noise({ at: 0.06, dur: 1.6, from: 900, to: 120, attack: 0.01, hold: 0.16, fade: 0.26, gain: 1.3 }).noise({ at: 0.06, dur: 1.4, from: 95, to: 60, attack: 0.02, hold: 0.15, fade: 0.25, gain: 1.2 }).drive(1.3).knock({ at: 0.07, dur: 1.4, notes: HULL, soft: 0.007, gain: 0.4 }); water(t, 0.35, 3, 0.4); return t.done(); },
  rocket: () => new Take(6.5, 42).noise({ dur: 0.12, type: 'high', from: 1500, attack: 0.001, fade: 0.03, gain: 0.8 }).noise({ dur: 6.4, from: 2600, to: 260, attack: 0.05, hold: 1.4, fade: 1.6, gain: 1, rough: 0.45, q: 0.5 }).noise({ dur: 6.4, from: 170, to: 80, attack: 0.05, hold: 1.8, fade: 1.6, gain: 1.1, rough: 0.6 }).drive(1.5).done(),
  // A bay door, eight metres of steel on hydraulics: locks drawn back, pumps taking up the load, water rushing in, and the stop
  bay: () => {
    const t = new Take(9.5, 48); for (let i = 0; i < 4; i++) t.knock({ at: 0.05 + i * 0.13, dur: 0.6, notes: i % 2 ? FRAME : LATCH, soft: 0.002, gain: 0.5 }); t.knock({ at: 0.62, dur: 1.4, notes: HULL, soft: 0.005, gain: 0.8 });
    t.notes({ at: 0.5, dur: 6.9, list: [[73, 1], [146, 0.6], [219, 0.25], [292.5, 0.16], [438, 0.05]], attack: 0.5, hold: 5.7, fade: 0.18, gain: 0.2, pulse: (s) => 0.9 + 0.1 * Math.sin(TAU * 11 * s) }).noise({ at: 0.5, dur: 7, type: 'band', from: 620, to: 540, q: 1.6, attack: 0.4, hold: 5.9, fade: 0.16, gain: 0.2 });
    t.noise({ at: 0.7, dur: 5.5, type: 'band', from: 1300, to: 420, q: 0.5, attack: 0.25, hold: 0.8, fade: 1.3, gain: 0.5, rough: 0.6 }).bubbles({ at: 0.7, dur: 5.5, n: 2200, low: 190, high: 1700, gain: 0.42, bias: 1.5 }).creak({ at: 1.6, dur: 4.4, slow: 5, fast: 22, notes: HULL, gain: 0.26 });
    return t.knock({ at: 7.35, dur: 2, notes: HULL, soft: 0.006, gain: 1 }).knock({ at: 7.42, dur: 1, notes: FRAME, soft: 0.003, gain: 0.45 }).noise({ at: 7.35, dur: 1, from: 210, to: 80, attack: 0.005, fade: 0.16, gain: 0.6 }).done();
  },
  // Thrown out by steam, a breath of quiet as it hangs above the sea, then a first stage that crackles and shakes the air
  icbm: () => {
    const t = new Take(17, 49); t.noise({ dur: 2.4, from: 1100, to: 90, attack: 0.008, hold: 0.25, fade: 0.42, gain: 1.3 }).noise({ dur: 2.6, from: 85, to: 48, attack: 0.02, hold: 0.4, fade: 0.45, gain: 1.5, q: 1.1 }).knock({ at: 0.02, dur: 1.8, notes: HULL, soft: 0.008, gain: 0.5 }); water(t, 0.5, 2.6, 0.45);
    t.noise({ at: 1.75, dur: 0.14, type: 'high', from: 1200, attack: 0.001, fade: 0.04, gain: 0.6 }).noise({ at: 1.75, dur: 15, from: 2100, to: 150, attack: 0.05, hold: 2.6, fade: 3.4, gain: 1, rough: 0.35, q: 0.5 }).noise({ at: 1.75, dur: 15, from: 105, to: 52, attack: 0.08, hold: 4, fade: 3.6, gain: 1.15, rough: 0.55, q: 0.9 });
    const end = 7.5; for (let i = 0; i < 260; i++) { const k = t.r() ** 1.3; t.noise({ at: 1.9 + k * end, dur: 0.05, from: 2400 - 1500 * k, attack: 0.0006, fade: 0.008 + t.r() * 0.01, gain: (0.12 + 0.5 * t.r() ** 3) * (1 - k * 0.8) }); } // the crackle of a very loud jet
    return t.drive(1.4).done(1);
  },
  // The crack of the shock front, a pressure wave you feel more than hear, its echo, and thunder that rolls on and on
  nuclear: () => {
    const t = new Take(24, 50); t.noise({ dur: 0.16, type: 'high', from: 900, attack: 0.0004, fade: 0.025, gain: 1.2 }).noise({ dur: 4, from: 2600, to: 70, attack: 0.001, hold: 0.12, fade: 0.5, gain: 1.9 }).noise({ dur: 7, from: 72, to: 40, attack: 0.015, hold: 0.7, fade: 1.5, gain: 1.3, q: 1.2 });
    t.noise({ at: 0.75, dur: 5, from: 620, to: 60, attack: 0.02, hold: 0.1, fade: 0.8, gain: 1.1 }).noise({ at: 0.75, dur: 6, from: 60, to: 42, attack: 0.05, hold: 0.5, fade: 1.4, gain: 0.85, q: 1.1 }).drive(1.7);
    t.noise({ at: 0.6, dur: 23, from: 330, to: 52, attack: 1, hold: 4, fade: 5.2, gain: 0.8, rough: 0.85, q: 0.6 }).noise({ at: 1, dur: 22, from: 70, to: 45, attack: 1.4, hold: 5, fade: 5.5, gain: 0.55, rough: 0.7 });
    for (const [at, g] of [[3.1, 0.5], [5.4, 0.4], [8.3, 0.3], [11.6, 0.2]]) t.noise({ at, dur: 4.5, from: 240, to: 55, attack: 0.35, fade: 1.1, gain: g, rough: 0.6 }); // thrown back by the islands
    return t.noise({ at: 2.2, dur: 18, type: 'band', from: 900, to: 380, q: 0.4, attack: 2.4, hold: 2, fade: 4.5, gain: 0.16, rough: 0.9 }).done(1); // wind drawn in behind it
  },
  // The sheets of light from the orbital ship: a heavy current standing in the air, with a crackle on it where they meet the sea
  sheet: () => {
    const t = new Take(5, 97); t.notes({ dur: 5, list: [[50, 1], [100, 0.8], [150, 0.35], [200, 0.45], [301, 0.2], [402, 0.12]], attack: 0, hold: 99, gain: 0.5, pulse: (s) => 0.88 + 0.12 * Math.sin(TAU * 3 * s) });
    t.noise({ from: 120, q: 0.9, attack: 0, hold: 99, gain: 0.45, rough: 0.3 }).noise({ type: 'band', from: 2300, q: 0.7, attack: 0, hold: 99, gain: 0.09, rough: 0.8 });
    for (let i = 0; i < 150; i++) t.noise({ at: t.r() * 4.9, dur: 0.03, type: 'high', from: 2600, attack: 0.0005, fade: 0.004, gain: 0.03 + 0.13 * t.r() ** 3 }); return t.loop(0.5, 1);
  },
  // The light comes on: a great switch thrown far overhead, felt in the chest
  sheetOn: () => new Take(3.2, 98).noise({ dur: 0.4, from: 900, to: 90, attack: 0.002, fade: 0.06, gain: 0.7 }).noise({ dur: 3, from: 66, to: 44, attack: 0.02, hold: 0.25, fade: 0.7, gain: 1 }).noise({ dur: 2.2, type: 'band', from: 1800, q: 0.7, attack: 0.03, fade: 0.4, gain: 0.16, rough: 0.7 }).done(),
  // It has found something: two hard low blasts, unlike any other warning on board
  orbitLock: () => { const t = new Take(3, 99), list = [[98, 1], [147, 0.7], [196, 0.8], [294, 0.4], [392, 0.3], [588, 0.14]]; for (const at of [0, 0.75]) t.notes({ at, dur: 0.55, list, attack: 0.02, hold: 0.4, fade: 0.05, gain: 0.8 }).noise({ at, dur: 0.6, from: 160, attack: 0.01, hold: 0.35, fade: 0.08, gain: 0.35 }); return t.drive(1.3).done(); },
  // The missile coming down: nothing much at first, then a tearing roar that ends where the blast begins
  orbitFall: () => { const t = new Take(13, 100), grow = (s) => (s / 13) ** 2.2; return t.noise({ dur: 13, from: 260, q: 0.6, attack: 0.01, hold: 89, gain: 1.2, rough: 0.5, pulse: grow }).noise({ dur: 13, type: 'band', from: 1300, q: 0.5, attack: 0.01, hold: 89, gain: 0.5, rough: 0.7, pulse: grow }).noise({ dur: 13, from: 75, attack: 0.01, hold: 89, gain: 1, rough: 0.4, pulse: grow }).done(1); },
  // Far beyond the nuclear one: the sky splits, the ground shock, a wall of pressure, and half a minute of thunder
  orbitBlast: () => {
    const t = new Take(32, 101); t.noise({ dur: 0.2, type: 'high', from: 700, attack: 0.0004, fade: 0.035, gain: 1.3 }).noise({ dur: 6, from: 2200, to: 50, attack: 0.001, hold: 0.25, fade: 0.9, gain: 2 }).noise({ dur: 10, from: 58, to: 34, attack: 0.02, hold: 1.4, fade: 2.4, gain: 1.8, q: 1.3 });
    for (const [at, g] of [[0.5, 1.2], [1.3, 0.9]]) t.noise({ at, dur: 7, from: 760, to: 46, attack: 0.015, hold: 0.2, fade: 1.2, gain: g });
    t.noise({ at: 0.8, dur: 31, from: 280, to: 44, attack: 1.2, hold: 7, fade: 7, gain: 0.95, rough: 0.9, q: 0.6 }).noise({ at: 1, dur: 30, from: 58, to: 38, attack: 1.4, hold: 8, fade: 7.5, gain: 0.8, rough: 0.7 });
    for (const [at, g] of [[3.4, 0.6], [6, 0.5], [9.4, 0.42], [13.5, 0.32], [18, 0.22]]) t.noise({ at, dur: 6, from: 200, to: 48, attack: 0.4, fade: 1.5, gain: g, rough: 0.6 });
    return t.noise({ at: 2.4, dur: 26, type: 'band', from: 700, to: 300, q: 0.4, attack: 2.6, hold: 4, fade: 6, gain: 0.2, rough: 0.9 }).drive(1.9).done(1);
  },
  // The wave: a low growl swelling, the crest breaking over everything, and white water draining away
  tide: () => { const t = new Take(9, 51); t.noise({ dur: 8.6, from: 130, to: 70, attack: 2.1, hold: 0.7, fade: 1.6, gain: 1.4, rough: 0.5 }).noise({ at: 0.4, dur: 8, from: 700, to: 1500, attack: 1.8, hold: 0.5, fade: 1.5, gain: 0.9, rough: 0.55 }); return t.bubbles({ at: 1.6, dur: 6.5, n: 3000, low: 240, high: 2400, gain: 0.5, bias: 1.4 }).knock({ at: 2.2, dur: 1.6, notes: HULL, soft: 0.01, gain: 0.3 }).done(); },
  // The anti-missile missile: a sharp charge of gas, then its motor cracking alight and tearing away
  dart: () => { const t = new Take(3.4, 46); t.knock({ dur: 0.5, notes: LATCH, soft: 0.0008, gain: 0.4 }).noise({ at: 0.03, dur: 0.8, from: 1300, to: 200, attack: 0.004, hold: 0.05, fade: 0.11, gain: 1.2 }).knock({ at: 0.04, dur: 0.9, notes: FRAME, soft: 0.004, gain: 0.35 }); t.bubbles({ at: 0.15, dur: 1.4, n: 520, low: 320, high: 2400, gain: 0.34, bias: 1.5 }); return t.noise({ at: 0.75, dur: 2.6, from: 3000, to: 420, attack: 0.02, hold: 0.25, fade: 0.55, gain: 0.8, rough: 0.4, q: 0.5 }).drive(1.3).done(); },
  // A canister thrown from its tube by a charge of gas: a hard, hollow cough and the ring of the steel, and no motor
  thump: () => { const t = new Take(1.5, 62); t.noise({ dur: 0.05, type: 'high', from: 900, attack: 0.0006, fade: 0.01, gain: 0.45 }).noise({ dur: 0.7, from: 900, to: 90, attack: 0.002, hold: 0.02, fade: 0.09, gain: 1.4 }).noise({ dur: 0.8, from: 120, to: 60, attack: 0.004, hold: 0.04, fade: 0.14, gain: 1.3 }).drive(1.4).knock({ at: 0.01, dur: 0.9, notes: FRAME, soft: 0.003, gain: 0.3 }); return t.noise({ at: 0.06, dur: 1.2, from: 1800, to: 500, attack: 0.04, fade: 0.25, gain: 0.16, rough: 0.5 }).done(); },
  // A rocket leaving its tube: the crack of the motor lighting, then a tearing rush that falls away
  salvo: () => { const t = new Take(3, 61); t.noise({ dur: 0.07, type: 'high', from: 1100, attack: 0.0006, fade: 0.012, gain: 0.7 }).noise({ dur: 2.8, from: 4200, to: 320, attack: 0.012, hold: 0.22, fade: 0.55, gain: 1, rough: 0.7, q: 0.5 }).noise({ dur: 2, from: 260, to: 90, attack: 0.008, hold: 0.18, fade: 0.4, gain: 0.9 }); return t.drive(1.5).done(); },
  // A blast in open air: a crack, a short heavy thump, and pieces hissing down
  // The bang of something faster than sound: two hard cracks right after each other, from its nose and its tail, then the rumble coming back from the sea
  sonic: () => { const t = new Take(4.8, 58); for (const [at, g] of [[0, 1], [0.085, 0.85]]) t.noise({ at, dur: 0.07, type: 'high', from: 1100, attack: 0.0003, fade: 0.010, gain: g }).noise({ at, dur: 0.6, from: 900, to: 160, attack: 0.0006, hold: 0.012, fade: 0.06, gain: 1.5 * g }).noise({ at, dur: 0.9, from: 110, attack: 0.002, hold: 0.03, fade: 0.14, gain: 1.7 * g }); t.drive(1.6); return t.noise({ at: 0.16, dur: 4.5, from: 260, to: 90, attack: 0.08, fade: 1.0, gain: 0.34, rough: 0.8 }).done(); },
  // The same from something as long as a jet. The pressure jumps up as the nose goes by, sinks, and jumps back with the tail a tenth of a second later:
  // ba-boom. Hard edges with a deep thump you feel under each, very little hiss, then the bang coming back off the sea and rolling away
  jetBoom: () => {
    const t = new Take(5.6, 61);
    for (const [at, g] of [[0, 1], [0.098, 0.92]]) {
      t.edge(at, 1.9 * g).noise({ at, dur: 0.05, type: 'high', from: 1500, attack: 0.0002, fade: 0.007, gain: 1.3 * g });
      t.noise({ at, dur: 0.4, from: 1500, to: 200, attack: 0.0004, hold: 0.005, fade: 0.026, gain: 2.5 * g }).noise({ at, dur: 0.9, from: 135, to: 80, q: 1.1, attack: 0.0015, hold: 0.014, fade: at ? 0.105 : 0.036, gain: 1.7 * g, steep: true });
    }
    t.drive(1.9);
    for (const [at, g, f] of [[0.42, 0.24, 520], [0.77, 0.17, 380], [1.3, 0.11, 280]]) t.noise({ at, dur: 1.1, from: f, to: 110, attack: 0.012, fade: 0.17, gain: g });
    return t.noise({ at: 0.2, dur: 5.3, from: 210, to: 75, attack: 0.12, fade: 1.15, gain: 0.27, rough: 0.85, slow: 0.12 }).done(0.97);
  },
  airburst: () => { const t = new Take(4.6, 47); t.noise({ dur: 0.09, type: 'high', from: 1400, attack: 0.0004, fade: 0.014, gain: 1 }).noise({ dur: 1.8, from: 1900, to: 130, attack: 0.001, hold: 0.03, fade: 0.2, gain: 1.4 }).noise({ dur: 1.8, from: 130, to: 60, attack: 0.006, hold: 0.06, fade: 0.32, gain: 1.4 }).drive(1.5); return t.noise({ at: 0.1, dur: 4.4, from: 480, to: 110, attack: 0.15, fade: 1.1, gain: 0.3, rough: 0.8 }).done(); },
  // A decoy's canister punched out of its tube: a small, short thump with the dull knock of the tube in it. No hiss
  ...Object.fromEntries([0, 1, 2].map((k) => [`canister${k}`, () => new Take(0.6, 43 + k * 5).noise({ dur: 0.3, from: 300 + k * 30, to: 80, attack: 0.003, fade: 0.045, gain: 1 }).notes({ dur: 0.26, list: [[74 + k * 7, 1], [121 + k * 9, 0.5]], attack: 0.003, fade: 0.055, gain: 0.8 }).knock({ dur: 0.25, notes: FRAME, soft: 0.004, gain: 0.3 }).done()])),
  // The SeaScan: a hydraulic door, the tube filling, a firm push of water, and it is away
  seascan: () => {
    const t = new Take(4.6, 44); t.noise({ dur: 0.75, type: 'band', from: 340, q: 3, attack: 0.08, hold: 0.45, fade: 0.06, gain: 0.3 }).notes({ dur: 0.72, list: [[118, 1], [236, 0.5], [354, 0.2]], attack: 0.08, hold: 0.5, fade: 0.05, gain: 0.1 });
    t.knock({ at: 0.7, dur: 0.9, notes: FRAME, soft: 0.004, gain: 0.62 }).knock({ at: 0.73, dur: 0.5, notes: LATCH, soft: 0.0015, gain: 0.2 });
    t.noise({ at: 0.72, dur: 2.4, type: 'band', from: 980, to: 420, q: 0.5, attack: 0.25, fade: 0.6, gain: 0.5, rough: 0.6 }).noise({ at: 0.85, dur: 1.6, from: 170, to: 80, attack: 0.14, fade: 0.35, gain: 0.7 });
    return t.bubbles({ at: 0.9, dur: 2.6, n: 900, low: 280, high: 1900, gain: 0.34, bias: 1.5 }).done();
  },
  mine: () => { const t = new Take(3, 45); t.knock({ dur: 0.6, notes: FRAME, soft: 0.003, gain: 0.7 }).noise({ at: 0.05, dur: 1, type: 'band', from: 760, to: 360, q: 0.6, attack: 0.03, fade: 0.2, gain: 0.5 }).bubbles({ at: 0.1, dur: 1.4, n: 300, low: 320, high: 1800, gain: 0.25, bias: 1.6 }); for (let i = 0; i < 6; i++) t.knock({ at: 1.65 + i * 0.12, dur: 0.25, notes: LATCH, soft: 0.0007, gain: 0.13 + t.r() * 0.06 }); return t.done(); },

  // ---- the hull and the sea ----
  ...Object.fromEntries([0, 1, 2, 3].map((k) => [`creak${k}`, () => { const t = new Take(3.6, 50 + k); t.creak({ dur: 1.6 + k * 0.4, slow: 7 + k * 3, fast: 26 + k * 11, notes: k % 2 ? FRAME : HULL, gain: 0.9 }); if (k > 1) t.knock({ at: 0.5 + k * 0.3, dur: 1, notes: HULL, soft: 0.005, gain: 0.5 }); return t.done(); }])),
  ...Object.fromEntries([0, 1].map((k) => [`pop${k}`, () => new Take(1.5, 56 + k).knock({ dur: 1.4, notes: k ? FRAME : HULL, soft: 0.003, gain: 0.9 }).noise({ dur: 0.3, from: 240, attack: 0.003, fade: 0.04, gain: 0.35 }).done()])),
  breakup: () => { const t = new Take(9, 60); for (const [at, g] of [[0, 0.8], [1.3, 0.6], [2.1, 1], [3.7, 0.7], [5.4, 0.5]]) t.knock({ at, dur: 1.8, notes: HULL, soft: 0.007, gain: g }).noise({ at, dur: 1.6, from: 260, to: 70, attack: 0.01, fade: 0.28, gain: g }); t.creak({ at: 0.4, dur: 3, slow: 6, fast: 30, notes: HULL, gain: 0.7 }).creak({ at: 3.6, dur: 3.8, slow: 9, fast: 42, notes: FRAME, gain: 0.55 }); return t.noise({ at: 0.6, dur: 8.2, from: 330, to: 110, attack: 1, fade: 2.4, gain: 0.4, rough: 0.8 }).bubbles({ at: 0.8, dur: 7.4, n: 2600, low: 160, high: 1000, gain: 0.35, bias: 1.3 }).done(); },
  implode: () => {
    const t = new Take(8, 61); for (const [at, g] of [[0, 0.4], [0.19, 0.3], [0.33, 0.5], [0.45, 0.4], [0.56, 0.6], [0.7, 0.7]]) t.knock({ at, dur: 0.9, notes: at > 0.4 ? HULL : FRAME, soft: 0.0015, gain: g });
    t.noise({ at: 0.86, dur: 0.06, type: 'high', from: 1500, attack: 0.0005, fade: 0.01, gain: 0.8 }).noise({ at: 0.86, dur: 2.6, from: 1300, to: 70, attack: 0.002, hold: 0.06, fade: 0.36, gain: 1.7 }).noise({ at: 0.86, dur: 3, from: 100, to: 45, attack: 0.01, hold: 0.2, fade: 0.6, gain: 1.9, q: 1.2 }).knock({ at: 0.87, dur: 2.4, notes: HULL, soft: 0.004, gain: 1 }).drive(1.4);
    return t.noise({ at: 1.2, dur: 6.6, from: 300, to: 60, attack: 0.4, fade: 1.8, gain: 0.45, rough: 0.8 }).creak({ at: 2, dur: 2.8, slow: 6, fast: 28, notes: HULL, gain: 0.35 }).bubbles({ at: 1.2, dur: 5.8, n: 1800, low: 170, high: 1100, gain: 0.3, bias: 1.4 }).done(1);
  },
  blow: () => { const t = new Take(9, 62); t.knock({ dur: 0.8, notes: PIPE, soft: 0.001, gain: 0.5 }).knock({ at: 0.16, dur: 0.8, notes: FRAME, soft: 0.003, gain: 0.5 }); return t.noise({ at: 0.18, dur: 8.6, type: 'band', from: 1700, to: 800, q: 0.4, attack: 0.12, hold: 3, fade: 2, gain: 0.85, rough: 0.2 }).noise({ at: 0.18, dur: 8.6, from: 240, to: 130, attack: 0.3, hold: 3, fade: 2, gain: 0.9, rough: 0.6 }).bubbles({ at: 0.6, dur: 7.6, n: 4200, low: 180, high: 1300, gain: 0.5, bias: 1.2 }).done(); },
  plunge: () => { const t = new Take(9, 162); for (const [at, g] of [[0, 0.5], [0.22, 0.4], [0.5, 0.45]]) t.knock({ at, dur: 0.7, notes: PIPE, soft: 0.002, gain: g }); return t.noise({ at: 0.15, dur: 3.4, type: 'band', from: 2300, to: 1500, q: 0.4, attack: 0.05, hold: 0.7, fade: 0.8, gain: 0.55, rough: 0.3 }).noise({ at: 0.3, dur: 8.2, from: 330, to: 110, attack: 0.5, hold: 3, fade: 1.8, gain: 1, rough: 0.7 }).bubbles({ at: 0.3, dur: 7, n: 3600, low: 120, high: 800, gain: 0.5, bias: 1.4 }).creak({ at: 4.2, dur: 3.8, slow: 4, fast: 16, notes: HULL, gain: 0.3 }).done(); }, // vents clank open, the air rushes out and the sea pours in
  splash: () => { const t = new Take(5, 63); t.noise({ dur: 1.6, from: 1500, to: 200, attack: 0.012, hold: 0.05, fade: 0.26, gain: 1.2 }).noise({ dur: 1.4, from: 100, to: 60, attack: 0.015, fade: 0.25, gain: 1 }).drive(1.2); return t.noise({ at: 0.2, dur: 4.6, type: 'band', from: 2600, to: 1300, q: 0.4, attack: 0.3, fade: 1.1, gain: 0.45, rough: 0.7 }).bubbles({ at: 0.3, dur: 3.6, n: 1500, low: 350, high: 2600, gain: 0.25, bias: 1.5 }).done(); },
  surface: () => new Take(2.6, 64).noise({ dur: 2.4, type: 'band', from: 900, to: 2300, q: 0.4, attack: 0.18, fade: 0.55, gain: 0.7, rough: 0.7 }).bubbles({ dur: 2, n: 500, low: 500, high: 2800, gain: 0.35, bias: 1.4 }).done(),
  submerge: () => new Take(2.6, 65).noise({ dur: 2.2, from: 2200, to: 260, attack: 0.03, fade: 0.4, gain: 0.8, rough: 0.5 }).bubbles({ at: 0.05, dur: 2, n: 800, low: 260, high: 1800, gain: 0.5, bias: 1.7 }).done(),
  scrap: () => { const t = new Take(3, 66); t.knock({ dur: 0.9, notes: FRAME, soft: 0.002, gain: 0.7 }).noise({ dur: 1.2, from: 520, to: 140, attack: 0.004, fade: 0.16, gain: 0.8 }); clatter(t, 0.03, 0.7, 7, 0.2); return t.bubbles({ at: 0.15, dur: 2.4, n: 500, low: 260, high: 1700, gain: 0.35, bias: 1.5 }).done(); },

  // ---- sonar ----
  ping: () => { const t = new Take(4.6, 71); pulse(t, 1085, { len: 0.2, fade: 1.05, tail: 0.3 }); return t.noise({ dur: 0.12, from: 180, attack: 0.004, fade: 0.03, gain: 0.3 }).done(); },
  pinged: () => { const t = new Take(4.6, 72); pulse(t, 1390, { len: 0.26, fade: 0.95, tail: 0.32 }); return t.knock({ dur: 0.9, notes: HULL, soft: 0.0008, gain: 0.3 }).done(); }, // it strikes the hull as it passes
  answer: () => { const t = new Take(2.4, 73); t.notes({ dur: 0.7, list: [[1085, 1], [1091, 0.5], [1078, 0.4]], attack: 0.05, hold: 0.08, fade: 0.13, gain: 0.8 }); return t.noise({ dur: 2.2, type: 'band', from: 1085, q: 45, attack: 0.08, fade: 0.5, gain: 0.4, rough: 0.6 }).done(); },
  minePing: () => { const t = new Take(3, 74); pulse(t, 2140, { len: 0.045, fade: 0.55, tail: 0.24 }); pulse(t, 2140, { at: 0.2, len: 0.045, fade: 0.6, tail: 0.24, gain: 0.8 }); return t.done(); },
  // A whale far off: long low moans, each on its own steady note, with silence between
  whale: () => {
    const t = new Take(21, 81), moan = (at, f, dur, gain) => t.notes({ at, dur, list: [[f, 1], [f * 1.503, 0.12], [f * 2, 0.42], [f * 3.01, 0.2], [f * 4.02, 0.07]], attack: 0.55, hold: dur * 0.45, fade: dur * 0.17, gain, pulse: (s) => 0.8 + 0.2 * Math.sin(s * 9 + f) });
    moan(0.2, 118, 3.4, 0.5); moan(4.1, 88, 3.8, 0.55); moan(8.6, 147, 2.4, 0.34); moan(11.3, 98, 4.2, 0.5);
    return t.loop(1.2);
  },
  // Sperm whale style sonar: a few heavy clicks, each a sharp knock with a short low ring behind it
  whalePulse: () => { const t = new Take(4.2, 83); for (let i = 0; i < 5; i++) { const at = 0.05 + i * 0.34, g = [0.75, 0.9, 1, 0.85, 0.6][i]; t.noise({ at, dur: 0.03, type: 'high', from: 1600, attack: 0.0004, fade: 0.006, gain: 0.9 * g }).noise({ at, dur: 0.5, type: 'band', from: 420, q: 3, attack: 0.001, fade: 0.06, gain: 1.3 * g }).noise({ at: at + 0.012, dur: 0.7, from: 170, attack: 0.002, fade: 0.09, gain: 1 * g }); } return t.done(); },
  spout: () => new Take(2.6, 84).noise({ dur: 0.7, type: 'band', from: 900, q: 0.5, attack: 0.03, hold: 0.1, fade: 0.16, gain: 1, rough: 0.5 }).noise({ at: 1.1, dur: 1.3, type: 'band', from: 420, q: 0.7, attack: 0.25, hold: 0.15, fade: 0.2, gain: 0.45, rough: 0.3 }).done(),
  // A helicopter: four blades slapping the air 17 times a second, over the rush of the disc and two turbines
  rotor: () => { const slap = (t) => { const k = (t * 17.25) % 1; return 0.12 + (k < 0.5 ? Math.exp(-k * 9) * (1 - Math.exp(-k * 60)) * 1.5 : 0) * (0.86 + 0.14 * Math.cos(TAU * t * 4.3125)); };
    return new Take(4.64, 85).noise({ from: 130, q: 1.1, attack: 0, hold: 99, gain: 1, pulse: slap }).noise({ type: 'band', from: 620, q: 0.6, attack: 0, hold: 99, gain: 0.34, pulse: slap }).noise({ from: 2600, q: 0.5, attack: 0, hold: 99, gain: 0.09, rough: 0.2 }).loop(0.4638); }, // the loop is a whole number of turns
  // Four jet engines a long way up: a broad rumble that wanders with the wind
  airliner: () => new Take(9, 86).noise({ from: 210, q: 0.8, attack: 0, hold: 99, gain: 1, rough: 0.5 }).noise({ type: 'band', from: 900, q: 0.4, attack: 0, hold: 99, gain: 0.3, rough: 0.6 }).loop(0.8),
  // A fighter jet: a tearing, crackling roar over a deep one
  fighter: () => new Take(8, 96).noise({ from: 160, q: 0.8, attack: 0, hold: 99, gain: 1, rough: 0.5 }).noise({ type: 'band', from: 640, q: 0.4, attack: 0, hold: 99, gain: 0.55, rough: 0.5, slow: 0.03 }).noise({ type: 'high', from: 2600, q: 0.6, attack: 0, hold: 99, gain: 0.16, rough: 0.9, slow: 0.012 }).drive(1.3).loop(0.6),
  // Its gun: a hundred rounds a second, so one tearing note. The loop is a whole number of shots
  minigun: () => { const shot = (s) => 0.2 + Math.exp(-((s * 52) % 1) * 5) * (0.88 + 0.12 * Math.sin(s * 25.13)); return new Take(2.5, 98).noise({ from: 3400, attack: 0, hold: 99, gain: 0.9, pulse: shot }).noise({ from: 420, attack: 0, hold: 99, gain: 1, pulse: shot }).noise({ type: 'band', from: 1150, q: 6, attack: 0, hold: 99, gain: 0.25 }).drive(1.5).loop(0.25); }, // a door gun: a buzz of shots over the whine of its motor
  cannon6: () => { const shot = (s) => 0.22 + Math.exp(-((s * 96) % 1) * 4); return new Take(2.5, 97).noise({ from: 2400, attack: 0, hold: 99, gain: 1, pulse: shot }).noise({ from: 260, attack: 0, hold: 99, gain: 1.2, pulse: shot }).drive(1.5).loop(0.25); },
  // Flares shot out one after the other: soft thumps, each with a hiss
  flares: () => { const t = new Take(2.6, 87); for (let i = 0; i < 12; i++) { const at = 0.02 + i * 0.09, g = 0.75 + 0.25 * t.r(); t.noise({ at, dur: 0.12, from: 520, to: 160, attack: 0.001, fade: 0.022, gain: g }).noise({ at: at + 0.01, dur: 0.9, type: 'high', from: 2400, attack: 0.008, fade: 0.2, gain: 0.13 * g }); } return t.done(); },
  // A merchant ship: one big slow screw thumping under a heavy diesel
  freighter: () => new Take(8, 82).noise({ from: 95, q: 1, attack: 0, hold: 99, gain: 1, pulse: screw(5, 0.72) }).noise({ from: 260, q: 0.6, attack: 0, hold: 99, gain: 0.3, rough: 0.3 }).loop(0.4),
  // The destroyer: two fast screws a little out of step, over the whine of gas turbines
  warship: () => new Take(8, 91).noise({ from: 150, q: 1, attack: 0, hold: 99, gain: 1, pulse: screw(12.5, 0.6, 5) }).noise({ type: 'band', from: 520, q: 0.7, attack: 0, hold: 99, gain: 0.4, pulse: screw(12.75, 0.5, 5) }).noise({ type: 'band', from: 1150, q: 9, attack: 0, hold: 99, gain: 0.2, rough: 0.15 }).loop(0.4),
  // Its sonar: two hard notes, one after the other, well above a submarine's
  warPing: () => { const t = new Take(4.6, 92); pulse(t, 1810, { len: 0.18, fade: 0.5, tail: 0.2 }); pulse(t, 2150, { at: 0.24, len: 0.2, fade: 0.9, tail: 0.32 }); return t.knock({ dur: 0.7, notes: HULL, soft: 0.0008, gain: 0.2 }).done(); },
  // A naval gun: one hard crack with a deep thump under it, rolling away over the sea
  cannon: () => { const t = new Take(3.4, 93); t.noise({ dur: 0.05, type: 'high', from: 900, attack: 0.0003, fade: 0.009, gain: 1 }).noise({ dur: 0.9, from: 1500, attack: 0.0008, hold: 0.015, fade: 0.09, gain: 1.4 }).noise({ dur: 1.2, from: 150, attack: 0.002, hold: 0.04, fade: 0.2, gain: 1.5 }).drive(1.7); return t.noise({ at: 0.12, dur: 3.2, from: 380, attack: 0.03, fade: 0.7, gain: 0.3, rough: 0.8 }).done(); },
  // A close-in gun: 75 rounds a second run together into a tearing growl
  gatling: () => { const t = new Take(2.3, 94), shot = (s) => 0.25 + Math.exp(-((s * 75) % 1) * 4.5) * (0.85 + 0.15 * Math.sin(s * 57)); return t.noise({ at: 0.25, dur: 1.35, from: 2100, attack: 0.012, hold: 1.18, fade: 0.05, gain: 1, pulse: shot }).noise({ at: 0.25, dur: 1.4, from: 240, attack: 0.015, hold: 1.18, fade: 0.07, gain: 1.1, pulse: shot }).drive(1.4).noise({ at: 1.5, dur: 0.8, from: 500, attack: 0.01, fade: 0.2, gain: 0.25 }).done(); },
  seeker: () => { const t = new Take(0.9, 75); pulse(t, 2780, { len: 0.03, fade: 0.16, tail: 0.3 }); return t.done(); }, // a torpedo's own sonar, looking for you
  sweep: () => { const t = new Take(6, 76); pulse(t, 465, { len: 0.9, fade: 1.4, tail: 0.5, gain: 0.8 }); return t.done(); },
  scanTick: () => new Take(0.3, 77).noise({ dur: 0.25, type: 'band', from: 3300, q: 6, attack: 0.001, fade: 0.018, gain: 1 }).done(),

  // ---- the control room ----
  // A bridge alarm through a small, tired speaker: three urgent bursts
  alarm: () => { const t = new Take(1.5, 81), list = [[438, 1], [876, 0.7], [1314, 0.55], [545, 0.8], [1090, 0.5], [2190, 0.12]]; for (let i = 0; i < 3; i++) t.notes({ at: i * 0.4, dur: 0.26, list, attack: 0.008, hold: 0.2, fade: 0.02, gain: 0.8, pulse: (s) => 0.7 + 0.3 * Math.sign(Math.sin(TAU * 27 * s)) }); return t.done(); },
  // A missile on its way: four short, hard pips, higher than the torpedo alarm so the two are never confused
  incoming: () => { const t = new Take(0.62, 88), list = [[1046, 1], [2092, 0.45], [3138, 0.2], [1318, 0.5]]; for (let i = 0; i < 4; i++) t.notes({ at: i * 0.105, dur: 0.062, list, attack: 0.003, hold: 0.048, fade: 0.006, gain: 0.8 }); return t.done(); },
  contact: () => { const t = new Take(1, 82); t.notes({ dur: 0.11, list: [[742, 1], [1484, 0.14]], attack: 0.004, hold: 0.07, fade: 0.012, gain: 0.8 }).notes({ at: 0.17, dur: 0.11, list: [[742, 1], [1484, 0.14]], attack: 0.004, hold: 0.07, fade: 0.012, gain: 0.6 }); return t.noise({ dur: 0.9, type: 'band', from: 742, q: 30, attack: 0.05, fade: 0.2, gain: 0.08 }).done(); },
  confirm: () => { const t = new Take(0.8, 83); t.knock({ dur: 0.3, notes: LATCH, soft: 0.0012, gain: 0.35 }); return t.notes({ at: 0.03, dur: 0.3, list: [[587, 1], [880.5, 0.35]], attack: 0.006, hold: 0.12, fade: 0.05, gain: 0.55 }).done(); },
  lever: () => new Take(0.35, 84).knock({ dur: 0.16, notes: LATCH, soft: 0.0016, gain: 0.8 }).knock({ at: 0.045, dur: 0.25, notes: FRAME, soft: 0.003, gain: 0.5 }).done(),
  denied: () => new Take(0.5, 85).knock({ dur: 0.3, notes: FRAME, soft: 0.004, gain: 0.9 }).notes({ at: 0.01, dur: 0.2, list: [[122, 1], [244, 0.7], [366, 0.5], [610, 0.3]], attack: 0.004, hold: 0.12, fade: 0.02, gain: 0.35 }).done(),
  report: () => { const t = new Take(1.7, 86); t.noise({ dur: 1.5, type: 'band', from: 1700, q: 0.7, attack: 0.02, hold: 1.2, fade: 0.08, gain: 0.12 }); for (let i = 0; i < 64; i++) t.notes({ at: 0.08 + i * 0.019, dur: 0.019, list: [[t.r() < 0.5 ? 1270 : 2125, 1]], attack: 0.001, hold: 0.015, fade: 0.002, gain: 0.3 }); return t.knock({ at: 1.38, dur: 0.3, notes: LATCH, gain: 0.3 }).done(); }, // a burst of data from the satellite
  repaired: () => { const t = new Take(2.2, 87); for (let i = 0; i < 7; i++) t.knock({ at: i * 0.075, dur: 0.2, notes: LATCH, soft: 0.0006, gain: 0.35 }); return t.noise({ at: 0.55, dur: 0.7, type: 'band', from: 1500, q: 0.7, attack: 0.02, fade: 0.14, gain: 0.3 }).knock({ at: 0.75, dur: 1.2, notes: PIPE, soft: 0.002, gain: 0.7 }).done(); },

  // ---- the space around them ----
  room: () => { const t = new Take(4, 91), r = new Take(4, 92); return [t, r].map((q) => q.noise({ dur: 4, from: 1500, to: 170, attack: 0.012, fade: 0.85, gain: 1 }).done(0.5)); }, // open water, in stereo
};
