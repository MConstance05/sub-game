# Speed

The main target is 3440x1440 on High with a fast card, at up to 144 frames a second; others have less. High must look its best. Save elsewhere: distance, Medium and Low, and what nobody sees.

## Means already here
- **Detail levels** by distance: fine fittings within about 260 to 380 m, details within 900 m, a plain shape beyond. The change must not be visible: check just before and after it. Open **every** level by itself (`--params "lod=N"`), moving and at its own distance: outline, proportions and equipment stay, eyes stay round, no torn patches or stray corners. Thin parts (rails, straps, brows) grow a little wider with distance, or fade out, instead of breaking into specks.
- **One draw for many**: instancing, merged geometry, one shader with parameters. Torn plates, fires and particles are single draws.
- **Repeated parts stored once** in the `.glb` and laid out at load. Pack it with `tools/models`.
- `coarse.js` draws big soft things in fewer pixels when much is going on. `stage.quality` is low, medium or high; `sealight.js` has sizes per level in `LEVELS`.
- Expensive work after a hit is spread over frames; ray tests against a hull go through a grid.
- Reuse vectors and arrays in per-frame code. Remove what you made: geometry, textures, listeners.

A person of the detailed crew has four levels (3, 10, 35 m), and all people share one drawing per material and level.

## For scale
A weapon 6,000 to 10,000 triangles in 2 to 6 draws. A whale 15,000 near, 3,000 far. The destroyer about 190,000 with detail levels, the carrier about 0.8 ms at 3200x1800. A jet in view about 0.3 ms. All light under water about 1 ms on High. The model files together are about 30 MB; say how much yours adds to the download.

## Measure
With the `performance-budget-and-regression` skill: `npm run perf -- model <id>` for a model and what each further copy costs, `npm run perf -- compare --work effect` (or `light`, `water`, `ship`, `model`) for a scene before and after. Its budgets warn, they do not decide about looks. By hand:
- `#bench` at the end of the address runs the standard fight; `#benchx` gives `window.bench` and `window.game`: `bench.run(game, { fight: 'all' })`, or `strike`, `salvo`, `torpedoes`, `jets`, `wreck`, `carrierfight`.
- Before and after, same scene, taken in turns, several runs, on a real graphics card and a quiet computer. Report average and slowest 1%. Say so if the computer was busy. Pictures from a software renderer (the cloud) say nothing about speed.
- Shader programs after loading and after play: `look.mjs` prints both, and they must be equal. State the new total. A cold start matters too: the first use of an effect must not freeze.
- Test the worst case: close to the camera, several at once, inside the biggest fight.

If looks and speed collide on High in a way players would feel, ask the owner, with a picture and the number for each choice.
