// What damage to a carrier means for its aircraft. (Stand-in: the real one comes with the damage rules and has the same functions.)
import { works } from './shipparts.js';
const level = (q) => Math.abs(q.roll) < 0.13 && Math.abs(q.pitch) < 0.06 && !q.lost;
export const canLaunch = (q, n) => level(q) && works(q, `cat${n + 1}`) > 0.45 && works(q, n < 2 ? 'deck1' : 'deck2') > 0.45;
export const canLand = (q) => level(q) && q.wires > 0 && works(q, 'wires') > 0.45 && works(q, 'deck3') > 0.45;
export const canLift = (q, n) => level(q) && works(q, `elev${n + 1}`) > 0.45;
export const canHover = (q) => Math.abs(q.roll) < 0.17 && !q.lost;
export const rearmPace = (q) => 0.35 + 0.65 * works(q, 'magazine');
