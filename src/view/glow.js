// The evening that comes with the orbital ship is laid over the finished picture and dims it, sea, boats and smoke alike
// (orbitalscan.js). Things that burn or shine must not be dimmed. Their materials are marked here, and at dusk they are drawn
// after it, in the same order as always among themselves. By day nothing changes.
import { shared } from './water.js';

export const glows = (material) => { material.glows = true; return material; };
export const evening = () => shared.uDusk.value.g < 0.99;

const AFTER = 8.1; // later than the dusk (8), and before the walls of light
const place = (o) => (o.material.glows ? AFTER + o.renderOrder * 1e-3 : o.renderOrder);
const usual = (o) => o.renderOrder;
export const duskOrder = (a, b) => (evening() ? compare(a, b, place) : compare(a, b, usual));
const compare = (a, b, at) => a.groupOrder - b.groupOrder || at(a) - at(b) || b.z - a.z || a.id - b.id; // like three.js's own
