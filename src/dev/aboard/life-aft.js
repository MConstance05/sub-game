// Who works in the after end, where and at what: the watch of the machinery rooms and those who keep it running. crew.js makes the people. Places were chosen so that the way past
// them stays free and nobody walks through a machine (test/life-aft.test.js).
// at: [x, floor, z]. yaw: 0 looks to the bow, a quarter turn to starboard, a half to the stern. round: a way on one deck, [x, z, yaw, what they do there, seconds], over and over
const STAR = Math.PI / 2, PORT = -Math.PI / 2, AFT = Math.PI, A = 2.9, B = 0.35, C = -2.2;
export const LIFE = [
  { zone: 'engine', job: 'throttles', at: [0.98, B, 39.72], yaw: STAR, does: 'panel' },
  { zone: 'engine', job: 'turbine round', y: B, does: 'round', round: [[0.1, 41.6, STAR, 'look', 6], [0.1, 45.9, PORT, 'hips', 7], [0.1, 43.6, PORT, 'look', 8], [0.1, 40.3, AFT, 'ease', 5]] },
  { zone: 'engine', job: 'bearings', y: B, does: 'round', round: [[3.5, 42.4, PORT, 'look', 7], [3.4, 45.6, PORT, 'look', 6], [3.4, 46.9, AFT, 'ease', 3], [2.6, 48.6, PORT, 'hips', 7], [3.4, 46.9, 0, 'ease', 3]] },
  { zone: 'auxiliary.2', job: 'electrician', at: [1.55, B, 31.4], yaw: STAR, does: 'panel', holds: 'clipboard' },
  { zone: 'auxiliary.2', job: 'water plant', at: [-1.75, B, 30.25], yaw: PORT, does: 'panel' },
  { zone: 'auxiliary.3', job: 'diesel', at: [0.95, C, 34.25], yaw: STAR, does: 'panel' },
  { zone: 'auxiliary.3', job: 'compressor', at: [-0.2, C, 31.8], yaw: PORT, does: 'mend', height: 0.6 },
  { zone: 'auxiliary.1', job: 'lift and trunk', y: A, does: 'round', round: [[2.3, 31.2, PORT, 'look', 7], [2.3, 35.8, PORT, 'hips', 8]] },
  { zone: 'reactor', job: 'passage', y: A, does: 'round', round: [[0.05, 20.0, STAR, 'look', 7], [0.05, 22.6, PORT, 'look', 9], [0.05, 26.6, STAR, 'look', 6]] },
];
