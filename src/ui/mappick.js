// Choosing the map: the same three buttons on the start page, in a custom match and in the lobby
import { MAPS, cleanMap } from '../sim/maps.js';
import { LAYOUTS, RANDOM, cleanLayout } from '../sim/layouts.js';

export const mapPick = (now) => `<fieldset class="pick mappick" aria-label="Map">${Object.entries(MAPS).map(([k, m]) => `<label title="${m.note}"><input type="radio" name="map" value="${k}" ${k === now ? 'checked' : ''}><span>${m.name}</span></label>`).join('')}</fieldset>`;
// The host picks, everyone else reads what was picked
export const mapRow = (now, mine) => `<div class="command"><span>Map</span>${mine ? mapPick(now) : `<b>${MAPS[cleanMap(now)].name}</b>`}</div>`;
export function onMap(then) { for (const r of document.querySelectorAll('.mappick input')) r.onchange = () => then(cleanMap(r.value)); }
// And what its floor looks like
const FLOORS = [[RANDOM, 'Random', 'Another one each round'], ...Object.entries(LAYOUTS).map(([k, l]) => [k, l.name, l.note])];
export const floorPick = (now) => `<select class="floorpick" aria-label="Sea floor">${FLOORS.map(([k, n, what]) => `<option value="${k}" title="${what}" ${k === now ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
export const floorRow = (now, mine) => `<div class="command"><span>Sea floor</span>${mine ? floorPick(now) : `<b>${FLOORS.find(([k]) => k === cleanLayout(now))[1]}</b>`}</div>`;
export function onFloor(then) { for (const s of document.querySelectorAll('.floorpick')) s.onchange = () => then(cleanLayout(s.value)); }
// "8, 10 or 15": how long a standard round lasts, from the smallest map to the largest
export const lengths = () => { const n = Object.values(MAPS).map((m) => m.world.minutes); return `${n.slice(0, -1).join(', ')} or ${n.at(-1)}`; };
