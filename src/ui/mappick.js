// Choosing the map: the same three buttons on the start page, in a custom match and in the lobby
import { MAPS, cleanMap } from '../sim/maps.js';

export const mapPick = (now) => `<fieldset class="pick mappick" aria-label="Map">${Object.entries(MAPS).map(([k, m]) => `<label title="${m.note}"><input type="radio" name="map" value="${k}" ${k === now ? 'checked' : ''}><span>${m.name}</span></label>`).join('')}</fieldset>`;
// The host picks, everyone else reads what was picked
export const mapRow = (now, mine) => `<div class="command"><span>Map</span>${mine ? mapPick(now) : `<b>${MAPS[cleanMap(now)].name}</b>`}</div>`;
export function onMap(then) { for (const r of document.querySelectorAll('.mappick input')) r.onchange = () => then(cleanMap(r.value)); }
// "8, 10 or 15": how long a standard round lasts, from the smallest map to the largest
export const lengths = () => { const n = Object.values(MAPS).map((m) => m.world.minutes); return `${n.slice(0, -1).join(', ')} or ${n.at(-1)}`; };
