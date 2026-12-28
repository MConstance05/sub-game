// Which kind of ship something is: its size, and how it stands up to damage
import { TRAFFIC, WARSHIP, CARRIER } from './constants.js';
export const build = (q) => (q.cls === 'carrier' ? CARRIER : q.war ? WARSHIP : TRAFFIC.ship);
