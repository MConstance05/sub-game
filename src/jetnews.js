// What you see, hear and read when something happens to a fighter jet. True when the event was one of these
import { JET } from './sim/constants.js';
import { partName } from './jetfly.js';

const NAME = { radar: 'a radar missile', heat: 'a heat seeker', ship: 'an anti-ship missile', bomb: 'a bomb', sdb: 'a small bomb', nuke: 'a nuclear bomb' };
export function jetEvent(e, mine, { stage, sound, hud, refuse, who, meId, bearingText, why, latest }) {
  const note = (text, where = 'ribbons', time = 4000, kind = '') => hud.note(text, where, time, kind), alive = !!latest?.me?.alive;
  switch (e.e) {
    case 'jetMoved': sound.report(); note('Jet moving to the new spot', 'ribbons', 3000, 'good'); return true;
    case 'jetHeard': sound.alarm(0.4); note(`Jet overhead, bearing ${bearingText(e)}<small>Its bombs reach ${JET.bomb.deep} m down. Only a nuclear one goes deeper</small>`, 'ribbons', 5000, 'warn'); return true;
    case 'jetNo': refuse(e.w === 'bay' ? 'The weapon bays are damaged and will not open yet' : e.w === 'ship' ? 'No ship or surfaced submarine in reach ahead' : e.w === 'sky' ? 'The orbital ship is out of reach. Climb, and fly under it' : 'No enemy aircraft in reach ahead'); return true;
    case 'jetFired': {
      const p = sound.at(e.x, e.y, e.z, 2400); if (e.w === 'bomb' || e.w === 'sdb' || e.w === 'nuke') sound.thump(p); else sound.dart(p);
      if (e.w === 'nuke' && !mine) { sound.alarm(0.9); note(`${who(e.own)}'s jet dropped a nuclear bomb<small>Dive below ${JET.nuke.deep} m or get away</small>`, 'ribbons', 7000, 'bad'); } else if (e.to === meId) { sound.alarm(0.9); note(`A jet fired ${NAME[e.w]} at you<small>Dive</small>`, 'ribbons', 4500, 'bad'); } else if (mine && !stage.fly) note(`Your jet ${/bomb/.test(NAME[e.w]) ? 'dropped' : 'fired'} ${NAME[e.w]}`, 'feed', 5000);
      return true;
    }
    case 'jetHit': stage.jetHit(e); sound.airburst(sound.at(e.x, e.y, e.z, 1200), 0.3); return true;
    case 'jetClash': { stage.jetClash(e); const p = sound.at(e.x, e.y, e.z, e.f ? 3200 : 1900); sound.scrap(p); sound.airburst(p, e.f ? 1 : 0.6); if (e.f) sound.boom(p, 1); if (e.own.includes(meId)) { const d = stage.camera.position.distanceTo(e); if (d < 300) stage.shake = Math.max(stage.shake, 1.2); if (!e.f) note('Collision<small>Your aircraft touched another one</small>', 'ribbons', 3500, 'bad'); } return true; }
    case 'jetMach': stage.jetMach?.(e); if (!latest?.ac.some((q) => q.i === e.i)) { const d = stage.camera.position.distanceTo(e); if (d < 5000) stage.onBang(e, d, undefined, true); } return true; // with the jet in sight, the boom comes from jetboom.js
    case 'jetHurt': { const gone = e.p.filter((p) => !p.startsWith('hit')).map(partName); if (gone.length && stage.fly?.ak === 2) { sound.denied(); note(`${gone.map((s, i) => (i ? s.toLowerCase() : s)).join(' and ')} hit`, 'ribbons', 3000, 'bad'); } return true; }
    case 'jetFixed': if (stage.fly?.ak === 2) { sound.report(); note(`${e.p.map(partName).map((s, i) => (i ? s.toLowerCase() : s)).join(' and ')} working again`, 'ribbons', 2500, 'good'); } return true;
    case 'jetWinged': note(e.own === meId ? 'Your jet took a missile and still flies' : 'Hit. Their jet is damaged and still flies', 'ribbons', 3500, e.own === meId ? 'bad' : 'good'); return true;
    case 'jetMiss': if (stage.fly?.ak === 2) note('Missile missed', 'ribbons', 2500, 'bad'); return true;
    case 'jam': sound.report(); return true;
    case 'aaAim': sound.alarm(0.4); note('A destroyer is aiming at your helicopter<small>Fly lower, or get behind land</small>', 'ribbons', 4000, 'warn'); return true;
    case 'aaShot': sound.dart(sound.at(e.x, e.y, e.z, 2400)); if (e.to === meId) { sound.alarm(0.7); note('Missile fired at your helicopter', 'ribbons', 4500, 'bad'); } return true;
    default:
  }
  if (e.k !== 'jet') return false;
  switch (e.e) {
    case 'called': if (mine) { sound.report(); note('Jet on its way<small>U flies it yourself</small>', 'ribbons', 4000, 'good'); } else if (alive) { sound.contact(); note(`Radio signal: ${who(e.own)} called a fighter jet. ${e.s ? `They are on the surface, bearing ${bearingText(e)}` : 'Their buoy is marked'}`, 'feed', 8000, 'warn'); } return true;
    case 'flyOn': sound.report(); note('You have the jet<small>Keep your link: stay at periscope depth, or near your radio buoy</small>', 'ribbons', 4500, 'good'); return true;
    case 'flyOff': { const w = why[e.why]; if (!w) return true; if (w[2] === 'bad') sound.denied(); else sound.report(); note(`${w[0]}<small>${w[1]}</small>`, 'ribbons', 5000, w[2]); return true; }
    case 'onStation': if (stage.fly?.ak === 2) return true; sound.report(); note('Jet in position<small>U flies it yourself</small>', 'ribbons', 3500, 'good'); return true;
    case 'leaving': note('Your jet is out of fuel and leaves the area', 'ribbons', 4000); return true;
    case 'samFooled': note(mine ? `The jet's ${e.j ? 'jammer' : 'flares'} drew your missile away` : `${e.j ? 'Jammer' : 'Flares'} worked. Your jet dodged the missile`, 'ribbons', 3500, mine ? 'bad' : 'good'); return true;
    case 'airDown':
      if (e.why === 'crash') { if (mine) { sound.denied(); note(`Your jet was lost in a collision<small>The next one takes ${JET.again / 60} minutes</small>`, 'ribbons', 5000, 'bad'); } note(`${mine ? 'Your' : 'A'} jet was lost in a collision`, 'feed', 8000); return true; }
      if (mine) { sound.denied(); note(`Your jet was ${e.by === meId ? 'caught in your own blast' : 'shot down'}<small>The next one takes ${JET.again / 60} minutes</small>`, 'ribbons', 5000, 'bad'); } else if (e.by === meId) { sound.good(); note('Fighter jet shot down', 'ribbons', 5000, 'good'); }
      note(mine && e.by === meId ? 'Your jet was caught in your own blast' : e.by ? `${who(e.by)} shot down ${mine ? 'your' : 'a'} jet` : 'A jet was shot down', 'feed', 8000); return true;
    default: return false;
  }
}
