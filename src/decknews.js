// What you hear and read of the flight deck of an aircraft carrier. True when the event was one of these
export function deckEvent(e, { sound, hud }) {
  const at = (range) => sound.at(e.x, e.y ?? 20, e.z, range), under = sound.ear.under;
  switch (e.e) {
    case 'catapult': { // steam lets go, and at the end of its run the piston hits the water brake
      const p = at(1900), g = p.near ** 1.4, o = { pan: p.pan, wet: under ? 0.45 : 0.14, dull: under ? 350 : 900 + 8000 * p.near }; if (p.near <= 0.02) return true;
      sound.play('eject', { ...o, gain: 0.05 + 0.65 * g, rate: 0.72 }); sound.play('thump', { ...o, gain: 0.05 + 0.55 * g, rate: 0.8, delay: 2.15 + (1 - p.near) }); return true;
    }
    case 'deckDown': { // tyres, the hook on steel, and the wire that pays out
      const p = at(1500), g = p.near ** 1.4, o = { pan: p.pan, wet: under ? 0.45 : 0.12, dull: under ? 350 : 1200 + 9000 * p.near }; if (p.near <= 0.02) return true;
      sound.play('thump', { ...o, gain: 0.04 + 0.5 * g, rate: 1.35 }); sound.play('scrap', { ...o, gain: 0.03 + 0.4 * g, rate: 1.25, delay: 0.08 }); return true;
    }
    case 'airDown': if (e.why !== 'fuel') return false; hud.note(`A carrier's ${e.k === 'heli' ? 'helicopter' : 'jet'} ran out of fuel and went into the sea`, 'feed', 7000); return true;
    default: return false;
  }
}
