// Which cameras the submarine has on its outside, and which of them each display shows. Nothing here draws (cameras.js does), so that the rules for the crew can use it too
// at: in the boat's metres, on the outside of its skin. yaw: to starboard from ahead, pitch: up. fov: top to bottom, degrees. near: what a hit there puts out, metres
export const CAMERAS = [
  { id: 'fore', name: 'FORWARD', at: [0, 11.9, -22.35], yaw: 0, pitch: -0.13, fov: 54 },
  { id: 'aft', name: 'AFT', at: [0, 12.1, -8.75], yaw: Math.PI, pitch: -0.12, fov: 56 },
  { id: 'stern', name: 'STERN', at: [0, 8.9, 58.6], yaw: 0, pitch: -0.06, fov: 50 },
  { id: 'keel', name: 'KEEL', at: [0, -6.75, -44], yaw: 0, pitch: -0.3, fov: 62 },
  { id: 'mast', name: 'PERISCOPE', at: [0, 20, -17.2], yaw: 0, pitch: 0, fov: 30, mast: 'mast.scope.0' },
];
export const VIEWS = [...CAMERAS.map((c) => c.id), 'page'], FEEDS = { 'pilot.0': 'fore', 'pilot.1': 'aft', 'wall.0': 'stern' }; // what each display shows before anybody has chosen; page: what it showed without cameras
/** The displays as somebody wants them, and nothing else: from another player it may be anything */
export const views = (q) => ({ ...Object.fromEntries(Object.entries(FEEDS).map(([id, first]) => [id, VIEWS.includes(q?.[id]) ? q[id] : first])), turn: Number.isFinite(q?.turn) ? Math.atan2(Math.sin(q.turn), Math.cos(q.turn)) : null }); // turn: where the periscope looks, from ahead to starboard; null: at the chosen target
export const nextView = (v, by = 1) => VIEWS[(VIEWS.indexOf(v) + by + VIEWS.length) % VIEWS.length];
export const nameOfView = (v) => CAMERAS.find((c) => c.id === v)?.name.toLowerCase() ?? 'ship\'s display';
