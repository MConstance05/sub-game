// The game's own worker for a match (src/net/host-worker.js), which besides writes the match down every two seconds when asked to, and can go on with one that was written down elsewhere
import './sailnext.js'; // first: everything else works out its sizes from the boat
import '../../net/host-worker.js';
import { moorNow } from '../port/rules.js'; // the naval port and its dry dock
import '../damage/rules.js'; // damage, water and repairs of this boat (src/sim/boatrules.js)
import { Room } from '../../sim/room.js'; import { PRACTICE } from '../../sim/constants.js'; import { RULES } from '../damage/rules.js';
import { keepRoom, reviveRoom } from './keep.js';
const usual = self.onmessage, { add } = Room.prototype; let room = null, kept = null, wanted = false;
Room.prototype.add = function first(...a) { room = this; if (kept) { const text = kept; kept = null; try { reviveRoom(this, text); } catch (e) { postMessage({ unkept: e.message }); throw e; } } return add.apply(this, a); };
// A hit to try the damage with, asked for by the page of the host alone (Shift with the key of the damage board): the same way any torpedo hits
const tried = ({ z, a, damage = 37, cause = 'torpedo' }) => { const g = room?.game, s = g && [...g.subs.values()].find((q) => q.alive && q.dmg && !q.captain); if (!s) return; const c = Math.cos(s.hdg), n = Math.sin(s.hdg), x = Math.sin(a) * 6.4; g.strike(s, damage, s.id, cause, 1, { x: s.x + x * c - z * n, y: s.y + Math.cos(a) * 6.4, z: s.z + x * n + z * c }); };
// For pictures (tools/boat/wrecks.mjs): the same boat taken to a depth, given water, made whole again, or lost for a named cause
const staged = ({ depth, water, end, by = 400, speed, at, whole, stay, say, port }) => { if (stay) PRACTICE.respawn = stay; /* seconds to look at what is left */ const g = room?.game, s = g && [...g.subs.values()].find((q) => q.alive && q.dmg && !q.captain); if (!s) return; if (whole) { s.scars = []; s.dents = []; s.hull = whole; RULES.begin(g, s); } if (say) RULES.order(g, s, say); if (depth !== undefined) Object.assign(s, { y: -depth, orderY: -depth, vy: 0 }); if (speed !== undefined) s.v = speed; if (at) Object.assign(s, { x: at[0], z: at[1], hdg: at[2] }); if (water) { Object.assign(s.dmg.water, water); s.dmg.touched = true; } if (end) g.hurt(s, by, null, end, true); if (port && g.port) moorNow(g, s, port); };
let failed = ''; // a copy that fails is reported, once for each reason, and the match goes on: an error in here would end it for everybody
const tell = () => { if (!wanted || !room) return; try { postMessage({ kept: keepRoom(room) }); } catch (e) { if (e.message !== failed) { failed = e.message; postMessage({ fault: { kind: 'inside', what: 'copy of the match', message: e.message, stack: e.stack } }); } } };
self.onmessage = (e) => { const d = e.data; if ('keep' in d) { if (wanted !== d.keep) { wanted = d.keep; tell(); } } else if (d.revive) kept = d.revive; else if (d.hit) tried(d.hit); else if (d.stage) staged(d.stage); else usual(e); };
setInterval(tell, 2000);
