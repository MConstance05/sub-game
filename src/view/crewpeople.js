// Who somebody is, in a few numbers, turned into what the drawing needs. A trial (docs/character-diversity.md): only the model viewer uses it so far, the crews of the game are all the approved man.
// { face, mix: [second face, share], build: -0.6 slim to 1 heavy, tone, eyes, hair, height: metres } -> { form (crewshape.js, crewmotion.js), size, wear (what changes in the clothes) }
import { eyesOf } from './crewshape.js';

const TALL = 1.79, LEGS = 0.838, TRUNK = 0.436, HEAD = 0.15; // metres of the modelled man: all of him, thigh and shin, spine, and from the head's joint to the crown
// How much of each colour of the light the skin gives back beside the painted one. The darker, the more blue and green go first. Palms and lips stay lighter (crewman.js)
export const TONES = { light: [1, 1, 1], brown: [0.60, 0.53, 0.45], dark: [0.225, 0.180, 0.155] }, EYES = { grey: [1, 1, 1], brown: [0.95, 0.42, 0.22], dark: [0.42, 0.19, 0.12] }, HAIR = { brown: 0x5b4632, black: 0x1c1816, fair: 0xa58a5c };
export function personOf({ face = null, mix = null, build = 0, tone = 'light', eyes = tone === 'light' ? 'grey' : 'dark', hair = tone === 'light' ? 'brown' : 'black', height = TALL } = {}) {
  const far = (height - TALL) / 0.07, legs = 1 + 0.012 * far, arms = 1 + 0.012 * far, trunk = 1 - 0.004 * far, head = 1 - 0.017 * far, shoulders = 1 + 0.035 * build; // tall people have longer legs and arms, and hardly larger heads
  const now = TALL + LEGS * (legs - 1) + TRUNK * (trunk - 1) + HEAD * (head - 1), shape = { face, mix, build, eye: EYES[eyes] }, form = { ...shape, legs, arms, trunk, head, shoulders, eyes: eyesOf(shape) }; return { form, size: height / now, height, wear: { skin: TONES[tone], hair: HAIR[hair] } };
}
