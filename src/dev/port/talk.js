// What the port says to the boat, and the one key for it: Shift with P asks for the dock, and once there it casts off again. aboard/game.js passes every key and every message of the match through here
import { bearingTo } from '../../sim/constants.js';
import { P, STATE } from './numbers.js';
import { nearest, sitesOf, toWorld } from './site.js';

const WORDS = {
  lining: ['Port: the tugs have you. All orders to the helm wait', 'good'], entering: ['Port: taking you into the dock, stern first', 'good'], afloat: ['Port: moored. Loading begins', 'good'], closing: ['Port: the gate is closing'], draining: ['Port: pumping the dock dry'],
  inspect: ['Port: on the blocks. The hull is being looked over'], repair: ['Port: work on the hull begins', 'good'], filling: ['Port: letting the water back in'], opening: ['Port: the gate is opening'], leaving: ['Port: cast off. Towing you out', 'good'], open: ['Port: the boat is yours again', 'good'],
};
const GOT = { m: 'Cruise missile', h: 'Hypersonic missile', n: 'SLBM', d: 'Deep SLBM' }, MAY = { lining: 1, entering: 1, afloat: 1, closing: 1, draining: 1, inspect: 1, repair: 1 };
/** game; me(): the boat or null; say(words, good or bad); may(): null, or why this player can't; order(message): to the match */
export function createPortTalk({ game, me, say, may, order }) {
  let near = false, lost = 0; const pd = () => game.interp.latest?.pd, at = () => { const b = game.round && me(); return b ? (pd() ? sitesOf(game.terrain)[pd().i] : nearest(game.terrain, b.x, b.z)) : null; }, state = () => STATE[game.interp.latest?.po?.[pd()?.i]?.s] ?? null, mine = () => !!pd();
  const where = (q, b) => { const w = toWorld(q, P.wait, 0), d = Math.hypot(w.x - b.x, w.z - b.z), a = Math.round((bearingTo(b.x, b.z, w.x, w.z) * 180) / Math.PI); return [d, `${d < 950 ? `${Math.round(d / 50) * 50} m` : `${(d / 1000).toFixed(1)} km`} away, bearing ${String((a + 360) % 360).padStart(3, '0')}`]; };
  return {
    /** True when the key was for the port */
    key(e) {
      if (e.code !== 'KeyP' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || !game.round || !sitesOf(game.terrain).length) return false; if (e.repeat) return true; const b = me(); if (!b) return true; const no = may(); if (no) { say(no, 'bad'); return true; }
      if (mine()) { if (MAY[state()]) order({ a: 'port', do: 'leave' }); else say('Port: you are on your way out already'); return true; }
      const [d, words] = where(at(), b); if (d > P.ask) { say(`The nearest port is ${words}. Ask again within ${P.ask} m of its gate`); return true; } order({ a: 'port', do: 'ask', repair: b.hull < 100 || b.sc?.length > 0 }); return true;
    },
    heard(ev) {
      if (ev?.e === 'port') { if (ev.st && WORDS[ev.st]) say(...WORDS[ev.st]); else if (GOT[ev.got]) say(`${GOT[ev.got]} loaded`, 'good'); else if (ev.warn === 'torpedo') say('Port: torpedo near the port. It can’t harm you in here', 'bad'); } else if (ev?.e === 'portLost' && mine() && ev.p === pd().i) { if (++lost === 1) say('Port: one of the port’s defences is destroyed', 'bad'); }
    },
    step() { const q = at(), b = me(); if (!q || !b || mine()) { near = mine(); return; } const [d, words] = where(q, b), was = near; near = d < (was ? 1100 : 900); if (near && !was) say(`Port ahead: ${words}. Shift P asks for the dock`); },
  };
}
