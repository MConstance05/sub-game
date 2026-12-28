// What you see, hear and read of an aircraft carrier's defences and of what happens on board. True when the event was one of these
import { CARRIER } from './sim/constants.js';

const STATE = { hurt: ['The aircraft carrier is damaged', 'warn'], crippled: ['The aircraft carrier is crippled', 'good'] }, r = (k) => (Math.random() - 0.5) * k;
// Smoke and a flash where one of its missiles leaves its box
function leaves(stage, e) {
  const fx = stage.effects, up = e.w.startsWith('essm'), s = Math.sin(e.h), c = -Math.cos(e.h); fx.flash(e.x, e.y + 5, e.z, up ? 1500 : 800, 0.25, 0xffd9a8);
  stage.fireballs.ball(e.x, e.y + 1, e.z, { size: up ? 6 : 4, life: 5, heat: 0.08, dark: 0.12, torn: 1.4, thick: 0.6, rise: 1, quick: 2.4 });
  for (let i = 0; i < 22; i++) { const v = 4 + Math.random() * 14; fx.emit('mist', e.x + r(1.5), e.y + r(1), e.z + r(1.5), -s * v * (up ? 0.3 : 1) + r(7), up ? r(3) : -1, -c * v * (up ? 0.3 : 1) + r(7), 0.8 + Math.random() * 1.3, 2 + Math.random() * 2.5, 2.2, 0.38); }
}
export function carrierEvent(e, mine, { stage, sound, hud, who }) {
  const note = (text, where = 'feed', time = 6000, kind = '') => hud.note(text, where, time, kind), at = (far) => sound.at(e.x, e.y ?? 5, e.z, far);
  switch (e.e) {
    case 'cvnShot': { const o = stage.objects.get(`q${e.i}`); o?.userData.aim?.(e.w, o.position.clone().set(e.x + Math.sin(e.h) * 200, e.y + 40, e.z - Math.cos(e.h) * 200)); } leaves(stage, e); // the box turns to where the missile goes
      sound.salvo(at(2800)); return true;
    case 'cvnState': note(...[STATE[e.s]?.[0], 'feed', 7000, STATE[e.s]?.[1]]); return true;
    case 'deckLoss': stage.fireballs.ball(e.x, e.y + 1, e.z, { size: 6, life: 8, heat: 0.6, dark: 1.7, rise: 2.6, torn: 1.2 }); stage.scatter(e, 8, 1, { x: 0, y: 1, z: 0 }, 16); sound.airburst(at(2000), 0.8); return true;
    case 'overside': stage.effects.splash(e.x, e.z, 0.5); sound.splash(at(1200)); return true;
    case 'shipFuse': for (let i = 0; i < 40; i++) stage.effects.emit('fire', e.x + r(9), e.y, e.z + r(16), r(5), 9 + Math.random() * 14, r(5), 0.5 + Math.random() * 0.9, 0.7 + Math.random() * 0.8, 0.8, 0.9); sound.rocket(at(2600)); return true; // fire out of the hatches, seconds before it goes off
    case 'shipBang':
      stage.effects.flash(e.x, e.y + 8, e.z, 140000, 0.6); stage.fireballs.ball(e.x, e.y + 6, e.z, { size: 44, life: 15, heat: 0.8, dark: 1.8, rise: 5, torn: 1.2 }); stage.fireballs.ball(e.x + r(16), e.y + 28, e.z + r(12), { size: 36, life: 18, heat: 0.7, dark: 1.9, rise: 9, quick: 2, torn: 1.3 }); stage.fireballs.ball(e.x + r(12), e.y + 50, e.z + r(12), { size: 28, life: 20, heat: 0.6, dark: 1.9, rise: 11, quick: 1.8, torn: 1.2 });
      stage.scatter(e, 46, 2.2, { x: 0, y: 1, z: 0 }, 55); sound.boom(at(6000), 1.6); sound.breakup(at(3200), 0.6); stage.shake = Math.max(stage.shake, sound.at(e.x, 0, e.z, 1200).near); note('The magazine of the aircraft carrier has blown up', 'feed', 9000); return true;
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
