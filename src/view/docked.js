// The sea where the dock of the next submarine is: it is cut out over the basin of the dock, which has a level of its own, and the waves die down in front of it. One place for the picture and for everybody who asks how
// high the water stands. Only the next submarine has a port, so the public game's shaders are built without a word of this
export const DOCKS = !!(import.meta.env && (import.meta.env.DEV || import.meta.env.VITE_DEBUG) && /\bnextboat\b/.test(globalThis.location?.href));
// at: [x, z, and the way out of the dock as (x, z)]; size: [half its length, half its width, height of the water in it, 1 when there is a dock]; calm: [from, to, half the width] of the harbour along that way
export const dock = { on: false, at: [0, 0, 0, -1], size: [0, 0, 0, 0], calm: [0, 0, 0] }, CALMS = 70, STILL = 0.07, WALL = 8; // metres over which the waves die down; what is left of them in the harbour; how far into the quays anything that lies on the water of the dock goes on lying at its height, so that it ends inside them
export const dockUniforms = () => (DOCKS ? { uDock: { value: dock.at }, uDockIs: { value: dock.size }, uCalm: { value: dock.calm }, uSeaDock: { value: 0 } } : {});
/** The dock of this match, or null. at, size and calm are the same lists all the time, because the shaders hold them */
export function setDock(q) { dock.on = !!q; dock.size[3] = q ? 1 : 0; if (q) { dock.at.splice(0, 4, q.x, q.z, q.fx, q.fz); dock.size.splice(0, 3, q.half, q.wide, 0); dock.calm.splice(0, 3, ...q.calm); } }
export const setLevel = (y, dry = false) => { dock.size[2] = y; dock.size[3] = !dock.on ? 0 : dry ? 2 : 1; }; // dry: nothing that lies on the sea, such as foam, is left on the floor (the shaders put it far below)
/** 1 in the open sea, less where the harbour keeps the waves out */
export function calmAt(x, z) {
  const a = x - dock.at[0], b = z - dock.at[1], u = a * dock.at[2] + b * dock.at[3], v = b * dock.at[2] - a * dock.at[3], d = Math.hypot(Math.max(dock.calm[0] - u, u - dock.calm[1], 0), Math.max(Math.abs(v) - dock.calm[2], 0)), t = Math.min(1, d / CALMS);
  return STILL + (1 - STILL) * t * t * (3 - 2 * t);
}
export function inDock(x, z) { if (!dock.on) return false; const a = x - dock.at[0], b = z - dock.at[1]; return Math.abs(a * dock.at[2] + b * dock.at[3]) < dock.size[0] && Math.abs(b * dock.at[2] - a * dock.at[3]) < dock.size[1]; }
let yards = [];
/** Every port of this ground, with the yard around its dock: [{ x, z, fx, fz, yard: [back, front, half the width] }] */
export const setYards = (list) => { yards = list; };
/** Does a port stand on this spot? No stone lies there and no tree grows */
export const built = (x, z) => yards.some((q) => { const a = x - q.x, b = z - q.z, u = a * q.fx + b * q.fz; return u > q.yard[0] && u < q.yard[1] && Math.abs(b * q.fx - a * q.fz) < q.yard[2]; });
export const DOCK_GLSL = !DOCKS ? '' : /* glsl */ `
  #ifndef DOCK_PARTS
  #define DOCK_PARTS
  uniform vec4 uDock, uDockIs; uniform vec3 uCalm;
  vec2 dockAt(vec2 p) { vec2 a = p - uDock.xy; return vec2(dot(a, uDock.zw), a.y * uDock.z - a.x * uDock.w); }
  bool inDock(vec2 p) { if (uDockIs.w < 0.5) return false; vec2 q = abs(dockAt(p)); return q.x < uDockIs.x && q.y < uDockIs.y; }
  float seaInDock() { return uDockIs.w > 1.5 ? -60.0 : uDockIs.z; }
  bool inWalls(vec2 p) { if (uDockIs.w < 0.5) return false; vec2 q = abs(dockAt(p)); return q.x < uDockIs.x + 2.0 && q.y < uDockIs.y + 2.0; }
  bool byDock(vec2 p) { if (uDockIs.w < 0.5) return false; vec2 q = abs(dockAt(p)); return q.x < uDockIs.x + ${WALL.toFixed(1)} && q.y < uDockIs.y + ${WALL.toFixed(1)}; }
  float calmAt(vec2 p) { if (uDockIs.w < 0.5) return 1.0; vec2 q = dockAt(p); float d = length(vec2(max(max(uCalm.x - q.x, q.x - uCalm.y), 0.0), max(abs(q.y) - uCalm.z, 0.0))); return mix(${STILL}, 1.0, smoothstep(0.0, ${CALMS.toFixed(1)}, d)); }
  #endif
`;
