// Who lives on the islands
export const HOMES = {};
export const homesOf = (map, layout, works = []) => (HOMES[map + layout] ?? []).filter((q) => !works.some((w) => Math.hypot(w.x - q.x, w.z - q.z) < w.reach));
