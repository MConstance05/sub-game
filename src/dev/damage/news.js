// What the host tells of the damage while it happens, turned into words, sounds and knocks for whoever is aboard, and air that escapes from holes outside. aboard/game.js passes every message of the match through here
import { register } from '../boats/register.js';
import next from '../boats/next.js';
import { ROOM } from './blueprint.js';
import { holesOf, shareOf } from './read.js';
import { VITAL } from './numbers.js';

const NAME = new Map(register(next).map((p) => [p.id, p.name])), LOUD = { s: 0.35, l: 0.7, b: 1 };
/** say(words, good, bad), sound, ship(): what createAboard made, or null; stage; inside(): whether the page is in the boat */
export function createNews({ say, sound, ship, stage, inside }) {
  let air = 0; const soon = []; // what is lost at the same blow is told in one line
  const flush = () => { const l = soon.splice(0); if (!l.length) return; const gone = l.filter((e) => e.state === 3), off = l.filter((e) => e.state === 2), words = (q) => `${q.slice(0, 2).map((e) => NAME.get(e.id)).join(', ')}${q.length > 2 ? ` and ${q.length - 2} more` : ''}`; if (gone.length) say(`Destroyed: ${words(gone)}`, 'bad'); if (off.length) say(`Out of action: ${words(off)}`, 'bad'); };
  return {
    heard(ev) {
      switch (ev?.e) {
        case 'breach': ship()?.sway.jolt(ev.at, LOUD[ev.kind] ?? 0.7); say(ev.kind === 's' ? `Water leaking in, ${ROOM[ev.room].toLowerCase()}` : `Hull breach, ${ROOM[ev.room].toLowerCase()}`, 'bad'); sound.alarm(); sound.creak(0.4, 1.2); break;
        case 'part': if (ev.state >= 2 && VITAL.test(ev.id)) { if (!soon.length) setTimeout(flush, 350); soon.push(ev); } else if (ev.state === 0 && VITAL.test(ev.id)) { say(`${NAME.get(ev.id)} works again`, 'good'); sound.repaired(); } break;
        case 'sealed': say(`Hole sealed, ${ROOM[ev.room]?.toLowerCase() ?? ''}`, 'good'); sound.repaired(); break;
        case 'flooded': say(`${ROOM[ev.room]} flooded`, 'bad'); sound.creak(0.5, 0.3); break;
        case 'team': if (ev.lost) say('Repair team lost', 'bad'); break;
        case 'folded': ship()?.sway.jolt([0, 0, 0], 1); say(`${ROOM[ev.room]} crushed by the pressure`, 'bad'); sound.crunch(1); break;
        case 'boat': if (ev.st === 1) { say('The command room is flooding. Surface, or it is lost', 'bad'); sound.alarm(); } break;
        case 'door': if (inside()) sound.click(); break;
        default:
      }
    },
    // The roar of water near the ear, and bubbles over the holes outside
    step(dt, me) {
      const holes = holesOf(me).filter((h) => h.left > 0.01); if (!holes.length) { if (air) { air = 0; if (sound.ctx) sound.other('breach', 'flooding', null); } return; } air += dt; const at = ship()?.who.at ?? [0, 0, 0];
      if (inside() && sound.ctx) { let loud = 0; for (const h of holes) loud = Math.max(loud, (Math.min(1, 0.25 + h.area * h.left * 1.8) * 6) / (6 + Math.hypot(h.at[0] - at[0], h.at[1] - at[1] - 1.5, h.at[2] - at[2]))); sound.other('breach', 'flooding', { near: 1, pan: 0, gain: loud * 0.8, rate: 1, pitch: 9000 }); } else if (sound.ctx) sound.other('breach', 'flooding', null);
      const o = inside() ? null : stage.objects.get('me'); if (!o || me.y > -2) return; const p = o.position.clone(); for (const h of holes) { const left = 1 - shareOf(me, h.room); if (left < 0.04) continue; for (let n = Math.random() + Math.min(2.5, dt * 60 * (0.5 + h.area * 2)) * left; n > 1; n--) { const r = () => Math.random() - 0.5, k = Math.sqrt(h.area); p.set(h.at[0] * 1.07 + r() * k, h.at[1] * 1.07 + r() * k, h.z + r() * k); o.localToWorld(p); stage.effects.emit('bubble', p.x, p.y, p.z, r() * 1.2, 1.2 + Math.random() * 1.6, r() * 1.2, 0.05 + Math.random() ** 3 * 0.4, 2 + Math.random() * 3, 0.12, 0.5); } }
    },
  };
}
