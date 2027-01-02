// What you hear, read and see when ice gives way. True when the event was one of these
const WORDS = { fast: ['Too fast to break the ice', 'Stop first, then rise until the sail presses against it'], blow: ['The ice is too thick for a slow rise', 'An emergency surface can break it, and will damage you'], thick: ['The ice is too thick to break', 'The map shows the nearest way up'] };
export function iceEvent(e, { stage, sound, hud, bearingText }) {
  const at = (range) => sound.at(e.x, 0, e.z, range), fx = stage.effects, near = (d) => Math.hypot(stage.camera.position.x - e.x, stage.camera.position.z - e.z) < d;
  switch (e.e) {
    case 'ice': {
      const p = at(e.k === 'groan' ? 1400 : 2200), o = { pan: p.pan, wet: 0.45, dull: sound.ear.under ? 500 + 3500 * p.near : 0 }, g = 0.06 + 0.7 * p.near;
      if (e.k === 'groan') { for (let i = 0; i < 9; i++) { const k = i / 8; sound.play(i % 3 === 2 ? `pop${i % 2}` : `creak${i % 4}`, { ...o, gain: g * (0.35 + 0.5 * k), rate: 0.62 + 0.3 * Math.random(), delay: i * 0.85 * (0.8 + 0.4 * Math.random()) }); } return true; }
      if (e.k === 'knock') { sound.play('thump', { ...o, gain: g, rate: 0.7 }); sound.play('creak1', { ...o, gain: g * 0.6, rate: 0.7, delay: 0.2 }); return true; }
      const hard = e.k === 'burst' || e.k === 'blast'; sound.play('crunch', { ...o, gain: g * (e.k === 'track' ? 0.5 : 0.9), rate: hard ? 0.62 : 0.74 }); sound.play('breakup', { ...o, gain: g * (e.k === 'track' ? 0.25 : hard ? 0.8 : 0.5), rate: 1.25, delay: 0.1 }); for (let i = 0; i < 4; i++) sound.play(`pop${i % 2}`, { ...o, gain: g * 0.5, rate: 0.6 + Math.random() * 0.5, delay: 0.15 + i * 0.4 * Math.random() });
      if (near(900)) { // snow thrown up off the ice, and air torn down with the pieces
        const k = hard ? 1.7 : e.k === 'track' ? 0.5 : 1; fx.burst('mist', Math.round(34 * k), e.x, 1.2, e.z, 9 * k, 4 * k, 2.6, { growth: 1.8, up: 5 * k, alpha: 0.32, spread: e.k === 'track' ? 14 : 9 }); fx.burst('bubble', Math.round(110 * k), e.x, -3, e.z, 8, 0.6, 3, { up: 2, alpha: 0.6, spread: 14 });
        if (near(160)) stage.shake = Math.max(stage.shake, hard ? 0.9 : e.k === 'track' ? 0.15 : 0.45);
      }
      const away = Math.hypot(e.x - (stage.eyeAt?.x ?? e.x), e.z - (stage.eyeAt?.z ?? e.z)); if (away > 250 && e.k !== 'track') hud.note(`Ice breaking, bearing ${bearingText(e)}`, 'feed', 6000, 'warn');
      return true;
    }
    case 'iceNo': sound.denied(); hud.note(`${WORDS[e.why]?.[0] ?? WORDS.thick[0]}<small>${WORDS[e.why]?.[1] ?? WORDS.thick[1]}</small>`, 'ribbons', 4500, 'warn'); return true;
    case 'iceLeads': sound.report(); hud.note('The ice has cracked open<small>New open water is marked on the map</small>', 'ribbons', 6000, ''); return true;
    default: return false;
  }
}
