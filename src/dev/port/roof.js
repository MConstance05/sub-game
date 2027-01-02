// The great roofs over the dock. Three kinds of port: 0 open to the sky, 1 with a round roof over the stern of the boat while the cranes on the quays work in the open, 2 under one roof from the gate to the
// head, where two travelling cranes do the lifting. The rules are the same for all three. Posts stand between the rails of the quay, so that the road outside of them stays free
import { kit } from '../../view/shipkit.js';
import { P } from './numbers.js';
import { DARK, GALV, GREY, RAILING, WHITE, YELLOW, tools } from './house.js';

const T = P.dock.top, SIDES = [-1, 1];
export const POST = 25.6, TRACK = T + 25.3, ROOFS = [null, { z: [37, 103], clear: 19, rise: 6.5, bays: 5 }, { z: [-95, 103], clear: 29.5, rise: 6, bays: 14 }];
/** What is fixed to the posts of a hall: the track of its travelling cranes with a walk beside it, numbers, boxes for power, hoses, pipes, lamps. rails: whether cranes travel there */
export function track(k, lamp, { z0, z1, bays, clear, rails = true, hex = 0x5b7682 }) {
  const { main, small, fine } = k, step = (z1 - z0) / bays; if (rails) for (const s of SIDES) { // the track of the travelling cranes, on brackets, with a walk beside it
    const x = s * (POST - 1.25); main.span(hex, x - 0.3, x + 0.3, TRACK - 1.3, TRACK - 0.1, z0 - 1, z1 + 1); main.span(GALV, x - 0.05, x + 0.05, TRACK - 0.1, TRACK, z0 - 1, z1 + 1); for (let i = 0; i <= bays; i++) { const z = z0 + i * step; main.span(hex, x, s * (POST - 0.4), TRACK - 2.0, TRACK - 1.3, z - 0.3, z + 0.3); main.bar(hex, [x, TRACK - 1.9, z], [s * (POST - 0.4), TRACK - 4.2, z], 0.13, 4); }
    small.span(GREY, s * (POST + 0.5), s * (POST + 1.5), TRACK - 0.16, TRACK - 0.1, z0, z1); small.rail(RAILING, [[s * (POST + 1.45), TRACK - 0.1, z0], [s * (POST + 1.45), TRACK - 0.1, z1]], 1.05, 2.4); for (const z of [z0 + 0.4, z1 - 0.4]) main.span(YELLOW, x - 0.35, x + 0.35, TRACK, TRACK + 0.9, z - 0.25, z + 0.25); small.ladder(GALV, [s * (POST + 1.0), T + 0.3, z1 - step + 0.9], [s * (POST + 1.0), TRACK + 0.8, z1 - step + 0.9], [1, 0, 0], 0.45, [0, 0, 1]);
  }
  // On the posts: numbers of the bays, boxes for power, hoses on reels, pipes along under the track; fans in the roof
  for (const s of SIDES) { for (let i = 0; i <= bays; i++) { const z = z0 + i * step, x = s * (POST - 0.46); fine.words(WHITE, String(i + 1), 0.7, (a, b) => [x - s * 0.02, T + 3.2 + b, z - s * (a - 0.3) * -1], 0.18); if (i % 2) { small.span(0xa9a390, x - s * 0.3, x, T + 1.1, T + 2.1, z - 0.35, z + 0.35); fine.span(DARK, x - s * 0.31, x - s * 0.3, T + 1.5, T + 1.62, z + 0.18, z + 0.24); small.bar(GALV, [x - s * 0.1, T + 2.1, z], [x - s * 0.1, T + clear * 0.6, z], 0.035, 4); } else { small.turned(0x8c2f22, [x - s * 0.1, T + 1.6, z], [[0, 0], [0.42, 0], [0.42, 0.06], [0.2, 0.07], [0.2, 0.2], [0.42, 0.21], [0.42, 0.27], [0, 0.27]], 16, [-s, 0, 0]); } }
    for (const [y, r, hex] of [[clear * 0.6, 0.11, GALV], [clear * 0.6 - 0.35, 0.07, 0x9c2b1d]]) main.pipe(hex, [[s * (POST + 0.62), T + y, z0], [s * (POST + 0.62), T + y, z1]], r, 6); for (let i = 0; i < bays; i++) if (i % 2 === 0) lamp([s * (POST - 0.7), T + 8, z0 + i * step], [-s, -1.1, 0], { reach: 30, k: 1.3, tight: 1.6, hex: 0xfff0d8, size: -1.2 }); }
}
/** kind: of the port. The shapes for near and far as build.js gives them, or null where there is no roof */
export function buildRoof(kind) {
  const o = ROOFS[kind]; if (!o) return null; const k = { stone: kit(), main: kit(), small: kit(), fine: kit(), lamps: [], pools: [] }, { canopy, lamp } = tools(k), { main, small, fine } = k, [z0, z1] = o.z, full = kind === 2;
  canopy(-POST, POST, z0, z1, o.clear, o.rise, { bays: o.bays, bow: !full, lights: full ? 2 : 3, curtain: full ? 5.5 : 2.6, hex: full ? 0x7f8c90 : 0x84908c, beam: full ? 0x6f8c99 : 0x7d8886 });
  const step = (z1 - z0) / o.bays; track(k, lamp, { z0, z1, bays: o.bays, clear: o.clear, rails: full });
  for (let i = 1; i < o.bays; i += 2) main.turned(GALV, [0, T + o.clear + 1.3 + o.rise, z0 + i * step], [[1.0, 0], [1.0, 0.7], [1.35, 0.75], [1.35, 1.2], [0.5, 1.5], [0, 1.5]], 14); return k;
}
