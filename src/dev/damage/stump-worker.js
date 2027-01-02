// Makes the torn ends of a broken boat away from the picture: each takes 15 to 30 ms (stump.js)
import { stump } from './stump.js';
onmessage = ({ data: { key, z, s } }) => { const r = stump(z, s); postMessage({ key, r }, Object.values(r).map((v) => v.buffer)); };
