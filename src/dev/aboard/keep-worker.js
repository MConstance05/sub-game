// The game's own worker for a match (src/net/host-worker.js), which besides writes the match down every two seconds when asked to, and can go on with one that was written down elsewhere
import './sailnext.js'; // first: everything else works out its sizes from the boat
import '../../net/host-worker.js';
import '../damage/rules.js'; // damage, water and repairs of this boat (src/sim/boatrules.js)
import { Room } from '../../sim/room.js';
import { keepRoom, reviveRoom } from './keep.js';
const usual = self.onmessage, { add } = Room.prototype; let room = null, kept = null, wanted = false;
Room.prototype.add = function first(...a) { room = this; if (kept) { const text = kept; kept = null; try { reviveRoom(this, text); } catch (e) { postMessage({ unkept: e.message }); throw e; } } return add.apply(this, a); };
const tell = () => { if (wanted && room) postMessage({ kept: keepRoom(room) }); };
self.onmessage = (e) => { const d = e.data; if ('keep' in d) { if (wanted !== d.keep) { wanted = d.keep; tell(); } } else if (d.revive) kept = d.revive; else usual(e); };
setInterval(tell, 2000);
