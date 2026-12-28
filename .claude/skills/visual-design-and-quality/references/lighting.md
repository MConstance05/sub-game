# Lighting, shadows and shaders

## How light works here
- The usual match is one fixed bright afternoon, and that look must stay exactly as it is unless the owner asks. Day and night is a match option: colours by height of the sun are `KEYS` in `day.js`. With the orbital ship on, the match is at dusk.
- Unlit white things in the open air (foam, smoke, spray) multiply by `uAir`; fire never does.
- Whatever shines must be marked with `glows()` from `glow.js`, or dusk dims it.
- Local light from fires, flashes and lamps goes through `nearlight.js` (`stage.near.shine` and `blink`): it lights ships, land and sea alike. Ship lamps: `shiplight.js`. Ship shadows: `sunshade.js`, soft contact patches: `contact.js`. Reflections of ships in the sea: `mirror.js`. Light under water: `water.md`.

## The bar
- **Grounded.** Everything that stands on something has a contact shadow. The owner named this as what makes aircraft look placed on a deck instead of standing on it.
- **One sun.** Shading, shadows, glitter, caustics and shafts agree on its direction.
- **Night has contrast**: soft pools under lamps with dark areas between them, warm windows with some rooms dark, navigation lights that show only from their proper side and in their proper colours. Not an evenly lit ship.
- **Every light has a source you can see**, falls off with distance, and touches what is near it: the deck, the smoke, the water.
- Broken ships lose their lamps: they flicker, go dark by section, and stay out where they were hit.

## Avoid
Bloom instead of brightness; flashes that turn a whole ship flat white (light close to a blast needs a ceiling); light through solid walls; black interiors where a little bounced light belongs; textures that seem to glow; colours that jump at a threshold instead of fading.

## Check
Day, low sun, night, and with a fire or flash close by. For the usual afternoon, compare pictures with the version before: they should not differ where you did not mean them to.

## Shader rules (Windows compiles them slowly; see also performance.md)
- Every program must be compiled **and drawn once** while loading: `warm.js`. The number of programs must not rise in play.
- Write `exp(-pow(abs(x), 2.0))`, not `exp(-x * x)` with x from `distance()`. No `pow` of negative numbers. Constant loop lengths. Few inlined noise calls.
- Loops that step through smoke or fire read textures with `textureLod`, or square blocks appear at the edges.
- Use uniforms, not new constants, for things that differ between matches.
