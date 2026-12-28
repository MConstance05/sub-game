// What you see, hear and read of an aircraft carrier's defences and of what happens on board. True when the event was one of these
import { CARRIER } from './sim/constants.js';

const PART = { gun: 'deck gun', cells: 'forward missile cells', cells2: 'after missile cells', radar: 'radar', radar1: 'mast radar', radar2: 'mast radar', radar3: 'mast radar', lights: 'landing lights', tubes1: 'port torpedo tubes', tubes2: 'starboard torpedo tubes' }; export const partName = (k) => PART[k] ?? ({ ciws: 'close-in gun', dome: 'satellite dome', dir: 'guidance radar', mortars: 'anti-torpedo rocket launcher' }[k.replace(/\d/, '')] ?? 'missile launcher');
const STATE = { hurt: ['The aircraft carrier is damaged', 'warn'], crippled: ['The aircraft carrier is crippled', 'good'] };
export function carrierEvent(e, mine, { stage, sound, hud, who }) {
  const note = (text, where = 'feed', time = 6000, kind = '') => hud.note(text, where, time, kind), at = (far) => sound.at(e.x, e.y ?? 5, e.z, far);
  switch (e.e) {
    case 'cvnShot': stage.carrierEvent(e); sound.salvo(at(2800)); return true; // these five are drawn in view/carrierfx.js
    case 'raked': { // a jet's or helicopter's guns have finished something off (sim/rake.js)
      const ship = e.cl ? 'aircraft carrier' : 'destroyer', craft = e.k === 'jet' || e.k === 'heli'; if (craft && !e.cl) stage.carrierEvent({ ...e, e: 'deckLoss' }); if (!e.cl || !craft) sound.airburst(at(1600), 0.6); if (mine) { sound.good(); note(craft ? `${e.k === 'jet' ? 'Jet' : 'Helicopter'} on the ${ship} destroyed` : `The ${ship}’s ${partName(e.k)} ${/s$/.test(partName(e.k)) ? 'are' : 'is'} out of action`, 'ribbons', 4000, 'good'); } return true;
    }
    case 'cvnState': note(...[STATE[e.s]?.[0], 'feed', 7000, STATE[e.s]?.[1]]); return true;
    case 'deckLoss': stage.carrierEvent(e); sound.airburst(at(2000), 0.8); return true;
    case 'overside': stage.carrierEvent(e); sound.splash(at(1200)); return true;
    case 'shipFuse': stage.carrierEvent(e); sound.rocket(at(2600)); return true; // fire out of the hatches, seconds before it goes off
    case 'shipBang':
      stage.carrierEvent(e); sound.boom(at(6000), 1.6); sound.breakup(at(3200), 0.6); stage.shake = Math.max(stage.shake, sound.at(e.x, 0, e.z, 1200).near); note('The magazine of the aircraft carrier has blown up', 'feed', 9000); return true;
    case 'orbitStopped': note('The aircraft carrier shot down the orbital missile', 'ribbons', 6000, 'good'); return true;
    case 'skyMiss': if (e.o) note('The aircraft carrier missed the orbital missile', 'feed', 5000, 'warn'); else note('The aircraft carrier missed the SLBM', 'feed', 5000, 'warn'); return true;
    case 'abmHit': if (!e.cl) return false; if (mine) sound.denied(); else sound.good(); note(`The aircraft carrier shot down ${mine ? 'your' : `${who(e.own)}’s`} SLBM`, mine ? 'ribbons' : 'feed', 7000, mine ? 'bad' : ''); return true;
    case 'guarded': if (!e.cl) return false; note(e.how === 'jam' ? 'The aircraft carrier jammed your missile' : 'The aircraft carrier shot down your missile', 'ribbons', 5000, 'bad'); return true;
    default: return false;
  }
}
// Walls of the orbital ship's light flicker where a carrier jams it. How bright one is just now, 1 being all of it
export function jamFlicker(jz, [x1, z1, x2, z2], time, seed) {
  if (!jz) return 1; const dx = x2 - x1, dz = z2 - z1, near = jz.some(([x, z]) => { const k = Math.min(1, Math.max(0, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - x1 - dx * k, z - z1 - dz * k) < CARRIER.jam.reach; }); if (!near) return 1;
  const n = Math.floor(time * 11) + seed * 17, a = Math.sin(n * 91.7) * 47453.5, b = Math.sin(n * 0.31 + seed) * 0.5 + 0.5; return 0.2 + 0.65 * (a - Math.floor(a)) * (0.5 + 0.5 * b);
}
