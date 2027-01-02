// Things in a room that can come loose: what stands or hangs there already, and nothing else. Each is a box round it, in the boat's metres. The room takes the triangles inside that box out of its own list when it is made
// (room.js) and draws them where they always were, all together, until the thing comes loose; then each by itself. How they move: damage/drift.js. No three.js here
//   kind: 'floats' (bottles, cushions, insulation, wood), 'sinks' (tins, tools, metal), 'soaks' (paper, cloth, bedding: it floats, fills with water and goes down)
// To add one: { id: 'mess.cup.1', zone: 'mess', box: [x0, y0, z0, x1, y1, z1], kind: 'sinks' }. The box has to hold the whole thing; what only reaches into it stays where it is (test/submarine-loose.test.js looks at that)
import { LOOSE_LIVING } from './loose-living.js';
const SHOWN = new Set(['mess', 'bunks']); // the living quarters' other rooms follow when the owner has approved the damage in the mess; the berths lie below it, and its water runs there
export const LOOSE = [
  ...LOOSE_LIVING.filter((o) => SHOWN.has(o.zone)), // written by tools/boat/model/loose.py
  // the reactor, the auxiliary rooms and the engine room
  { id: 'reactor.dosemeter.1', zone: 'reactor', box: [-0.62, 4.375, 19.82, -0.603, 4.429, 19.848], kind: 'sinks' },
  { id: 'reactor.dosemeter.2', zone: 'reactor', box: [-0.62, 4.375, 19.694, -0.603, 4.429, 19.722], kind: 'sinks' },
  { id: 'reactor.dosemeter.3', zone: 'reactor', box: [-0.62, 4.375, 19.568, -0.603, 4.429, 19.596], kind: 'sinks' },
  { id: 'reactor.dosemeter.4', zone: 'reactor', box: [-0.62, 4.29, 19.862, -0.603, 4.344, 19.89], kind: 'sinks' },
  { id: 'reactor.dosemeter.5', zone: 'reactor', box: [-0.62, 4.29, 19.61, -0.603, 4.344, 19.638], kind: 'sinks' },
  { id: 'reactor.dosemeter.6', zone: 'reactor', box: [-0.62, 4.205, 19.904, -0.603, 4.259, 19.932], kind: 'sinks' },
  { id: 'reactor.dosemeter.7', zone: 'reactor', box: [-0.62, 4.205, 19.778, -0.603, 4.259, 19.806], kind: 'sinks' },
  { id: 'reactor.dosemeter.8', zone: 'reactor', box: [-0.62, 4.205, 19.652, -0.603, 4.259, 19.68], kind: 'sinks' },
  { id: 'reactor.clipboard.1', zone: 'reactor', box: [-0.644, 4.093, 19.223, -0.623, 4.527, 19.457], kind: 'floats' },
  { id: 'reactor.folder.1', zone: 'reactor', box: [-0.644, 4.074, 25.699, -0.619, 4.384, 25.927], kind: 'soaks' },
  { id: 'reactor.folder.2', zone: 'reactor', box: [-0.618, 4.073, 25.68, -0.593, 4.386, 25.913], kind: 'soaks' },
  { id: 'reactor.folder.3', zone: 'reactor', box: [-0.592, 4.077, 25.652, -0.567, 4.381, 25.872], kind: 'soaks' },
  { id: 'reactor.meter.1', zone: 'reactor', box: [0.542, 3.913, 21.728, 0.65, 4.42, 21.922], kind: 'sinks' },
  { id: 'reactor.extinguisher.1', zone: 'reactor', box: [0.493, 3.198, 18.954, 0.668, 3.737, 19.159], kind: 'sinks' },
  { id: 'auxiliary.1.suit.1', zone: 'auxiliary.1', box: [1.145, 3.378, 28.383, 1.369, 3.742, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.2', zone: 'auxiliary.1', box: [1.38, 3.378, 28.383, 1.604, 3.742, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.3', zone: 'auxiliary.1', box: [1.145, 3.898, 28.383, 1.369, 4.262, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.4', zone: 'auxiliary.1', box: [1.38, 3.898, 28.383, 1.604, 4.262, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.5', zone: 'auxiliary.1', box: [1.67, 3.378, 28.383, 1.894, 3.742, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.6', zone: 'auxiliary.1', box: [1.905, 3.378, 28.383, 2.129, 3.742, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.7', zone: 'auxiliary.1', box: [1.67, 3.898, 28.383, 1.894, 4.262, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.8', zone: 'auxiliary.1', box: [1.905, 3.898, 28.383, 2.129, 4.262, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.9', zone: 'auxiliary.1', box: [2.196, 3.378, 28.383, 2.419, 3.742, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.10', zone: 'auxiliary.1', box: [2.431, 3.378, 28.383, 2.654, 3.742, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.11', zone: 'auxiliary.1', box: [2.196, 3.898, 28.383, 2.419, 4.262, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.suit.12', zone: 'auxiliary.1', box: [2.431, 3.898, 28.383, 2.654, 4.262, 28.557], kind: 'floats' },
  { id: 'auxiliary.1.bucket.1', zone: 'auxiliary.1', box: [-2.503, 2.898, 38.466, -2.197, 3.274, 38.774], kind: 'floats' },
  { id: 'auxiliary.1.spray.1', zone: 'auxiliary.1', box: [-2.06, 2.898, 38.64, -1.98, 3.124, 38.729], kind: 'floats' },
  { id: 'auxiliary.1.bag.1', zone: 'auxiliary.1', box: [1.684, 2.898, 33.678, 1.915, 3.245, 34.122], kind: 'sinks' },
  { id: 'auxiliary.1.folder.1', zone: 'auxiliary.1', box: [-0.501, 3.934, 38.896, -0.273, 4.244, 38.921], kind: 'soaks' },
  { id: 'auxiliary.1.folder.2', zone: 'auxiliary.1', box: [-0.52, 3.933, 38.87, -0.287, 4.246, 38.895], kind: 'soaks' },
  { id: 'auxiliary.1.folder.3', zone: 'auxiliary.1', box: [-0.548, 3.938, 38.844, -0.329, 4.241, 38.869], kind: 'soaks' },
  { id: 'auxiliary.1.extinguisher.1', zone: 'auxiliary.1', box: [0.674, 3.018, 28.097, 0.879, 3.557, 28.272], kind: 'sinks' },
  { id: 'auxiliary.2.clipboard.1', zone: 'auxiliary.2', box: [-3.598, 1.26, 33.171, -3.222, 1.281, 33.489], kind: 'floats' },
  { id: 'auxiliary.2.tool.1', zone: 'auxiliary.2', box: [-4.842, 1.063, 33.728, -4.828, 1.35, 33.772], kind: 'sinks' },
  { id: 'auxiliary.2.tool.2', zone: 'auxiliary.2', box: [-4.845, 1.402, 33.614, -4.817, 1.692, 33.642], kind: 'sinks' },
  { id: 'auxiliary.2.tool.3', zone: 'auxiliary.2', box: [-4.85, 1.059, 33.454, -4.811, 1.35, 33.558], kind: 'sinks' },
  { id: 'auxiliary.2.tool.4', zone: 'auxiliary.2', box: [-4.844, 1.496, 33.359, -4.826, 1.737, 33.409], kind: 'sinks' },
  { id: 'auxiliary.2.tool.5', zone: 'auxiliary.2', box: [-4.842, 1.108, 33.24, -4.828, 1.35, 33.284], kind: 'sinks' },
  { id: 'auxiliary.2.tool.6', zone: 'auxiliary.2', box: [-4.845, 1.406, 33.126, -4.817, 1.692, 33.154], kind: 'sinks' },
  { id: 'auxiliary.2.tool.7', zone: 'auxiliary.2', box: [-4.85, 1.167, 32.966, -4.811, 1.35, 33.07], kind: 'sinks' },
  { id: 'auxiliary.2.tool.8', zone: 'auxiliary.2', box: [-4.844, 1.413, 32.871, -4.826, 1.737, 32.921], kind: 'sinks' },
  { id: 'auxiliary.2.tool.9', zone: 'auxiliary.2', box: [-4.842, 1.039, 32.752, -4.828, 1.35, 32.796], kind: 'sinks' },
  { id: 'auxiliary.2.tool.10', zone: 'auxiliary.2', box: [-4.845, 1.462, 32.638, -4.817, 1.692, 32.666], kind: 'sinks' },
  { id: 'auxiliary.2.tool.11', zone: 'auxiliary.2', box: [-4.85, 1.126, 32.478, -4.811, 1.35, 32.582], kind: 'sinks' },
  { id: 'auxiliary.2.tool.12', zone: 'auxiliary.2', box: [-4.844, 1.489, 32.383, -4.826, 1.737, 32.433], kind: 'sinks' },
  { id: 'auxiliary.2.tool.13', zone: 'auxiliary.2', box: [-4.842, 1.115, 32.264, -4.828, 1.35, 32.308], kind: 'sinks' },
  { id: 'auxiliary.2.tool.14', zone: 'auxiliary.2', box: [-4.845, 1.466, 32.15, -4.817, 1.692, 32.178], kind: 'sinks' },
  { id: 'auxiliary.2.tool.15', zone: 'auxiliary.2', box: [-4.85, 1.097, 31.99, -4.811, 1.35, 32.094], kind: 'sinks' },
  { id: 'auxiliary.2.tool.16', zone: 'auxiliary.2', box: [-4.844, 1.451, 31.896, -4.826, 1.737, 31.945], kind: 'sinks' },
  { id: 'auxiliary.2.tool.17', zone: 'auxiliary.2', box: [-4.842, 1.011, 31.776, -4.828, 1.35, 31.82], kind: 'sinks' },
  { id: 'auxiliary.2.tool.18', zone: 'auxiliary.2', box: [-4.845, 1.417, 31.662, -4.817, 1.692, 31.69], kind: 'sinks' },
  { id: 'auxiliary.2.tool.19', zone: 'auxiliary.2', box: [-4.85, 1.081, 31.502, -4.811, 1.35, 31.606], kind: 'sinks' },
  { id: 'auxiliary.2.tool.20', zone: 'auxiliary.2', box: [-4.844, 1.39, 31.408, -4.826, 1.737, 31.457], kind: 'sinks' },
  { id: 'auxiliary.2.tool.21', zone: 'auxiliary.2', box: [-4.842, 1.12, 31.288, -4.828, 1.35, 31.332], kind: 'sinks' },
  { id: 'auxiliary.2.tool.22', zone: 'auxiliary.2', box: [-4.845, 1.506, 31.174, -4.817, 1.692, 31.202], kind: 'sinks' },
  { id: 'auxiliary.2.rag.1', zone: 'auxiliary.2', box: [-0.733, 0.348, 36.813, -0.507, 0.389, 36.987], kind: 'soaks' },
  { id: 'auxiliary.2.stool.1', zone: 'auxiliary.2', box: [-3.522, 0.348, 33.978, -3.178, 0.976, 34.322], kind: 'sinks' },
  { id: 'auxiliary.2.jacket.1', zone: 'auxiliary.2', box: [-3.498, 0.973, 34.012, -3.202, 1.052, 34.288], kind: 'soaks' },
  { id: 'auxiliary.2.muffs.1', zone: 'auxiliary.2', box: [-1.106, 1.235, 38.851, -0.934, 1.418, 38.925], kind: 'floats' },
  { id: 'auxiliary.2.extinguisher.1', zone: 'auxiliary.2', box: [0.741, 0.468, 38.728, 0.946, 1.007, 38.903], kind: 'sinks' },
  { id: 'auxiliary.2.extinguisher.2', zone: 'auxiliary.2', box: [-0.026, 0.468, 28.097, 0.179, 1.007, 28.272], kind: 'sinks' },
  { id: 'auxiliary.2.mug.1', zone: 'auxiliary.2', box: [-3.592, 1.266, 33.158, -3.482, 1.359, 33.242], kind: 'sinks' },
  { id: 'auxiliary.3.rag.1', zone: 'auxiliary.3', box: [2.08, -1.962, 30.887, 2.26, -1.921, 31.113], kind: 'soaks' },
  { id: 'auxiliary.3.stool.1', zone: 'auxiliary.3', box: [0.878, -2.202, 35.378, 1.222, -1.694, 35.722], kind: 'sinks' },
  { id: 'auxiliary.3.book.1', zone: 'auxiliary.3', box: [0.946, -1.697, 35.451, 1.154, -1.672, 35.649], kind: 'soaks' },
  { id: 'auxiliary.3.bag.1', zone: 'auxiliary.3', box: [1.145, -2.202, 37.076, 1.555, -1.855, 37.524], kind: 'sinks' },
  { id: 'auxiliary.3.tray.1', zone: 'auxiliary.3', box: [0.835, -2.202, 38.109, 1.205, -2.167, 38.391], kind: 'sinks' },
  { id: 'auxiliary.3.flange.1', zone: 'auxiliary.3', box: [0.661, -2.201, 38.214, 0.838, -2.164, 38.392], kind: 'sinks' },
  { id: 'auxiliary.3.brush.1', zone: 'auxiliary.3', box: [0.901, -2.201, 38.413, 1.081, -2.181, 38.467], kind: 'floats' },
  { id: 'auxiliary.3.insulation.1', zone: 'auxiliary.3', box: [1.255, -2.198, 38.154, 1.625, -2.063, 38.517], kind: 'soaks' },
  { id: 'auxiliary.3.folder.1', zone: 'auxiliary.3', box: [-0.521, -1.346, 38.896, -0.293, -1.036, 38.921], kind: 'soaks' },
  { id: 'auxiliary.3.folder.2', zone: 'auxiliary.3', box: [-0.54, -1.347, 38.87, -0.307, -1.034, 38.895], kind: 'soaks' },
  { id: 'auxiliary.3.folder.3', zone: 'auxiliary.3', box: [-0.569, -1.343, 38.844, -0.348, -1.039, 38.869], kind: 'soaks' },
  { id: 'auxiliary.3.oilcan.1', zone: 'auxiliary.3', box: [1.646, -2.202, 37.426, 1.794, -1.868, 37.574], kind: 'floats' },
  { id: 'auxiliary.3.muffs.1', zone: 'auxiliary.3', box: [-0.116, -1.285, 38.851, 0.056, -1.102, 38.925], kind: 'floats' },
  { id: 'auxiliary.3.muffs.2', zone: 'auxiliary.3', box: [0.084, -1.285, 38.851, 0.256, -1.102, 38.925], kind: 'floats' },
  { id: 'auxiliary.3.extinguisher.1', zone: 'auxiliary.3', box: [-0.079, -2.082, 38.728, 0.126, -1.543, 38.903], kind: 'sinks' },
  { id: 'auxiliary.3.extinguisher.2', zone: 'auxiliary.3', box: [0.124, -2.082, 28.097, 0.329, -1.543, 28.272], kind: 'sinks' },
  { id: 'engine.folder.1', zone: 'engine', box: [1.571, 0.664, 39.283, 1.596, 0.974, 39.511], kind: 'soaks' },
  { id: 'engine.folder.2', zone: 'engine', box: [1.545, 0.663, 39.297, 1.57, 0.976, 39.53], kind: 'soaks' },
  { id: 'engine.folder.3', zone: 'engine', box: [1.519, 0.667, 39.338, 1.544, 0.971, 39.558], kind: 'soaks' },
  { id: 'engine.bottle.1', zone: 'engine', box: [1.505, 0.778, 39.767, 1.581, 0.996, 39.843], kind: 'floats' },
  { id: 'engine.mug.1', zone: 'engine', box: [1.47, 0.781, 39.893, 1.585, 0.874, 39.977], kind: 'sinks' },
  { id: 'engine.extinguisher.1', zone: 'engine', box: [-1.396, 0.468, 39.097, -1.191, 1.007, 39.272], kind: 'sinks' },
  { id: 'engine.muffs.1', zone: 'engine', box: [-1.156, 1.456, 39.075, -0.984, 1.638, 39.149], kind: 'floats' },
  { id: 'engine.muffs.2', zone: 'engine', box: [-0.956, 1.456, 39.075, -0.784, 1.638, 39.149], kind: 'floats' },
  { id: 'engine.bag.1', zone: 'engine', box: [-0.85, 0.348, 46.195, -0.39, 0.695, 46.565], kind: 'sinks' },
  { id: 'engine.rag.1', zone: 'engine', box: [-0.393, 0.348, 46.337, -0.167, 0.389, 46.503], kind: 'soaks' },
  { id: 'engine.bucket.1', zone: 'engine', box: [3.506, 0.348, 49.597, 3.814, 0.724, 49.903], kind: 'floats' },
  { id: 'engine.tray.1', zone: 'engine', box: [0.152, 0.348, 46.254, 0.528, 0.383, 46.546], kind: 'sinks' },
  { id: 'engine.flange.1', zone: 'engine', box: [-0.023, 0.348, 46.29, 0.153, 0.386, 46.468], kind: 'sinks' },
  { id: 'engine.brush.1', zone: 'engine', box: [0.175, 0.349, 46.526, 0.349, 0.369, 46.624], kind: 'floats' },
  { id: 'engine.insulation.1', zone: 'engine', box: [0.537, 0.352, 46.106, 0.935, 0.512, 46.494], kind: 'soaks' },
  { id: 'engine.insulation.2', zone: 'engine', box: [0.146, 0.352, 45.815, 0.534, 0.512, 46.213], kind: 'soaks' },
  { id: 'engine.rag.2', zone: 'engine', box: [0.438, 1.108, 50.939, 0.662, 1.387, 51.026], kind: 'soaks' },
  // what is left on the tables of the mess: the racks with their bottles, cutlery, plates. Left out of the list above, and then they stood upright beside the jet
  { id: 'mess.set.1', zone: 'mess', box: [-1.682, 1.1095, -21.923, -1.426, 1.146, -21.667], kind: 'sinks' },
  { id: 'mess.set.2', zone: 'mess', box: [-1.764, 1.1095, -21.890, -1.704, 1.118, -21.704], kind: 'sinks' },
  { id: 'mess.set.3', zone: 'mess', box: [-4.659, 1.1095, -21.658, -4.301, 1.317, -21.474], kind: 'sinks' },
  { id: 'mess.set.4', zone: 'mess', box: [-2.710, 1.1095, -21.648, -2.350, 1.317, -21.462], kind: 'sinks' },
  { id: 'mess.set.5', zone: 'mess', box: [-2.474, 1.1095, -21.451, -2.410, 1.118, -21.262], kind: 'sinks' },
  { id: 'mess.set.6', zone: 'mess', box: [-2.012, 1.1095, -19.957, -1.896, 1.207, -19.873], kind: 'sinks' },
  { id: 'mess.set.7', zone: 'mess', box: [-4.597, 1.1095, -19.922, -4.189, 1.317, -19.512], kind: 'sinks' },
  { id: 'mess.set.8', zone: 'mess', box: [-2.706, 1.1095, -19.904, -2.354, 1.297, -19.737], kind: 'sinks' },
  { id: 'mess.set.9', zone: 'mess', box: [-4.500, 1.1095, -18.423, -4.199, 1.207, -18.122], kind: 'sinks' },
  { id: 'mess.set.10', zone: 'mess', box: [-4.578, 1.1095, -18.389, -4.555, 1.116, -18.202], kind: 'sinks' },
  { id: 'mess.set.11', zone: 'mess', box: [-4.551, 1.1095, -18.388, -4.523, 1.118, -18.232], kind: 'sinks' },
  { id: 'mess.set.12', zone: 'mess', box: [-1.722, 1.1095, -18.387, -1.647, 1.118, -18.197], kind: 'sinks' },
  { id: 'mess.set.13', zone: 'mess', box: [-2.432, 1.1095, -18.206, -1.904, 1.317, -17.727], kind: 'sinks' },
  { id: 'mess.set.14', zone: 'mess', box: [-4.131, 1.1095, -18.142, -3.773, 1.317, -17.727], kind: 'sinks' },
  { id: 'mess.set.15', zone: 'mess', box: [-1.678, 1.1095, -18.027, -1.377, 1.207, -17.727], kind: 'sinks' },
  { id: 'mess.set.16', zone: 'mess', box: [-3.760, 1.1095, -17.953, -3.681, 1.118, -17.763], kind: 'sinks' },
  { id: 'mess.set.17', zone: 'mess', box: [-1.358, 1.1095, -17.951, -1.292, 1.118, -17.762], kind: 'sinks' },
  { id: 'mess.set.18', zone: 'mess', box: [-1.888, 1.1095, -17.944, -1.814, 1.118, -17.758], kind: 'sinks' },
  { id: 'mess.set.19', zone: 'mess', box: [-4.602, 1.1095, -16.485, -4.191, 1.307, -15.977], kind: 'sinks' },
  { id: 'mess.set.20', zone: 'mess', box: [-2.715, 1.1095, -16.469, -2.199, 1.317, -16.199], kind: 'sinks' },
  { id: 'mess.set.21', zone: 'mess', box: [-4.030, 1.1095, -16.277, -3.914, 1.207, -16.193], kind: 'sinks' },
  { id: 'mess.set.22', zone: 'mess', box: [-5.077, 1.1095, -16.233, -4.821, 1.138, -15.977], kind: 'sinks' },
  { id: 'mess.set.23', zone: 'mess', box: [-2.175, 1.1095, -16.233, -1.919, 1.145, -15.977], kind: 'sinks' },
  { id: 'mess.set.24', zone: 'mess', box: [-4.193, 1.1095, -16.201, -4.160, 1.116, -16.014], kind: 'sinks' },
  { id: 'mess.set.25', zone: 'mess', box: [-1.863, 1.1095, -16.198, -1.842, 1.116, -16.012], kind: 'sinks' },
  { id: 'mess.set.26', zone: 'mess', box: [-4.804, 1.1095, -16.195, -4.734, 1.118, -16.008], kind: 'sinks' },
  { id: 'mess.set.27', zone: 'mess', box: [-1.896, 1.1095, -16.168, -1.868, 1.118, -16.012], kind: 'sinks' },
  { id: 'cruise.2.extinguisher', zone: 'cruise.2', box: [1.50, 0.40, -24.30, 1.74, 1.00, -24.0752], kind: 'sinks' },
  { id: 'cruise.2.note.1', zone: 'cruise.2', box: [2.19, 1.60, -37.8035, 2.40, 1.88, -37.79], kind: 'soaks' },
  { id: 'cruise.2.note.2', zone: 'cruise.2', box: [2.435, 1.64, -37.8035, 2.64, 1.915, -37.79], kind: 'soaks' },
];
export const looseIn = (zone) => LOOSE.filter((o) => o.zone === zone);
// Surfaces of room.js that swim: plastic, lagging, wood; those that fill with water: vinyl, cloth. All others go down
export const kindOf = (surface) => (surface === 2 || surface === 5 || surface === 10 ? 'floats' : surface === 9 || surface === 3 ? 'soaks' : 'sinks');
/** Takes the shapes that lie wholly inside the box out of the list of a room; what only reaches into it stays. In their place are left triangles without size. { list, mid, size, flat: the side it lies on }, or null if nothing is there.
 * It goes through all triangles of a room, so it is done beside the page (unpack.js) */
export function pick({ box }, position, index, near = null) { // near: where the triangles start that can matter, if somebody knows
  const inside = (v) => { for (let k = 0; k < 3; k++) { const q = position[v * 3 + k]; if (q < box[k] || q > box[k + 3]) return false; } return true; }, up = new Map(), bad = new Set(), mine = [], key = (v) => `${Math.round(position[v * 3] * 4000)},${Math.round(position[v * 3 + 1] * 4000)},${Math.round(position[v * 3 + 2] * 4000)}`, root = (k) => { while (up.get(k) !== k) k = up.get(k); return k; };
  for (let c = 0, e = near ? near.length : index.length / 3; c < e; c++) { const i = near ? near[c] : c * 3; if (index[i] === index[i + 1]) continue; const n = [0, 1, 2].filter((j) => inside(index[i + j])); if (!n.length) continue; const l = n.map((j) => { const k = key(index[i + j]); if (!up.has(k)) up.set(k, k); return k; }); for (let j = 1; j < l.length; j++) up.set(root(l[j]), root(l[0])); if (n.length === 3) mine.push([i, l[0]]); else bad.add(l[0]); }
  const no = new Set([...bad].map(root)), out = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const [i, k] of mine) { if (no.has(root(k))) continue; for (let j = 0; j < 3; j++) { const v = index[i + j]; out.push(v); for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], position[v * 3 + q]); hi[q] = Math.max(hi[q], position[v * 3 + q]); } } index[i + 1] = index[i + 2] = index[i]; }
  if (!out.length) return null; const size = hi.map((v, k) => v - lo[k]); return { list: new Uint32Array(out), mid: lo.map((v, k) => (v + hi[k]) / 2), size, flat: size.indexOf(Math.min(...size)) };
}
/** For each box the triangles with a corner in it, found in one walk through the room: a room has up to 700,000 triangles and more than a hundred things. Boxes lie in a net of half metres */
function nearOf(list, position, index) {
  const net = new Map(), cell = (x, y, z) => (Math.floor(x * 2) + 512) * 1048576 + (Math.floor(y * 2) + 512) * 1024 + Math.floor(z * 2) + 512, near = list.map(() => []);
  list.forEach(({ box: b }, n) => { for (let x = Math.floor(b[0] * 2); x <= Math.floor(b[3] * 2); x++) for (let y = Math.floor(b[1] * 2); y <= Math.floor(b[4] * 2); y++) for (let z = Math.floor(b[2] * 2); z <= Math.floor(b[5] * 2); z++) { const k = cell(x / 2, y / 2, z / 2); if (!net.has(k)) net.set(k, []); net.get(k).push(n); } });
  for (let i = 0; i < index.length; i += 3) for (let j = 0; j < 3; j++) { const v = index[i + j] * 3, x = position[v], y = position[v + 1], z = position[v + 2], here = net.get(cell(x, y, z)); if (here) for (const n of here) { const b = list[n].box, l = near[n]; if (x >= b[0] && x <= b[3] && y >= b[1] && y <= b[4] && z >= b[2] && z <= b[5] && l[l.length - 1] !== i) l.push(i); } }
  return near;
}
/** All loose things of a zone, taken out of its room as read.js hands it over */
export function takeLoose(zone, room) { const list = looseIn(zone), p = room.a.position.array, index = room.a.index.array, near = nearOf(list, p, index); return list.map((o, n) => ({ ...o, ...pick(o, p, index, near[n]) })).filter((o) => o.list); }
