// Today's submarine for the grey model: its description, and roughly what stands on its outside, which only its art knows (measured from the model in the viewer)
import inside from '../../boats/multipurpose-inside.js';
export default { ...inside, name: "Today's submarine",
  casing: { from: -33, to: 28, y: 5.95, wide: 2.2, ends: 7 }, drive: { z: 53.2, radius: 2.4, duct: [51.6, 54.6] },
  fins: [{ id: 'rudder', up: true, at: 0.45, shape: [[43, 2.6], [45.5, 6.6], [49, 6.6], [49.6, 1.6]] }, { id: 'planes', up: false, at: 0.45, shape: [[43, 2.6], [45.8, 7.6], [49.4, 7.6], [49.6, 1.6]] }],
  floors: inside.floors.map((f) => ({ thick: 0.06, ...f })),
};
