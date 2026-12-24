// Works the sounds out away from the game, so that nothing waits for them
import { RECIPES } from './synth.js';

for (const [name, make] of Object.entries(RECIPES)) {
  const made = make(), sides = Array.isArray(made) ? made : [made];
  postMessage({ name, sides }, sides.map((s) => s.buffer));
}
close();
