// Works out sea floors ahead of time, away from the page, so that a match can appear on any of them without a pause. See floors.js
import { buildTerrain } from './sim/terrain.js';

let terrain;
onmessage = ({ data: { map, layouts } }) => {
  terrain ??= buildTerrain(map);
  for (const layout of layouts) { terrain.use(map, layout); postMessage({ map, layout, floor: terrain.floor }); }
};
