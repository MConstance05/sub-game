// The floors that the next match may be on, worked out in the background while a menu or the lobby is open
import { LAYOUTS } from './sim/layouts.js';
import { cleanMap } from './sim/maps.js';

export function createFloors(terrain) {
  const asked = new Set(); let worker = null;
  return {
    // `layout`: the one that was picked, or 'random', which can be any of them
    ready(name, layout) {
      const map = cleanMap(name), layouts = (Object.hasOwn(LAYOUTS, layout) ? [layout] : Object.keys(LAYOUTS).filter((k) => !LAYOUTS[k].asked)).filter((k) => !asked.has(map + k) && !terrain.has(map, k));
      if (!layouts.length) return;
      try {
        if (!worker) { worker = new Worker(new URL('./floor-worker.js', import.meta.url), { type: 'module' }); worker.onmessage = ({ data: m }) => terrain.keep(m.map, m.layout, m.floor); worker.onerror = () => {}; }
        for (const k of layouts) asked.add(map + k); worker.postMessage({ map, layouts });
      } catch { /* the match works its own floor out as it starts */ }
    },
  };
}
