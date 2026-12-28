# Fire, smoke, explosions and particles

## The bar
One event reads as one body of fire, smoke or water with structure inside it, not as a number of sprites.

## Rules
- **No visible individual circles.** Flames are irregular and joined up; smoke is one billowing plume whose parts merge. If you can count the particles, it is not done.
- **Fire stands on something.** It clings to decks, edges and rims, runs along them, and moves on when that place is gone (`footing.js`, `blaze.js`). It never floats. Flare up, then die down to a smaller fire.
- **One hit, one blast.** One sphere, not several rings. Many hits at once must still read separately.
- **Colour runs with time.** A hit: thick black smoke for the first moment, then light grey as it thins and goes. Fuel fires stay dark. White only for steam, launch clouds and water.
- **Expansion slows down.** Fast at first, then drag; then wind and buoyancy take over. Nothing in the air or under water collapses back like a film run in reverse unless it really implodes.
- **Things inherit speed** from what they came from, fall under gravity and land with a splash or a bounce.
- **It lights its surroundings**: `stage.near.blink` or `shine`, smoke lit from below, a path on the water.
- **It ends by fading**, breaking up or drifting off; no pops, no straight cut at the sea or at a wall. Soften where it meets surfaces.
- **Trails** are continuous ribbons that drift and widen, not strings of puffs. A booster low over the sea leaves a cloud on the water.
- **Flames fill their nozzle**: the far inner wall must not show through the fire.
- **Debris** has believable size and material: bent plate of a metre or less, not black slabs of six metres, which looked like a bug.
- **Timing**: effects begin at visible contact, not before.
- Vapour, shock rings and cones appear only where physics makes them: hard turns, near the speed of sound, moist air.
- Fine and dim beats large and bright. Few glittering bits, moving slowly. The owner's word for the opposite is "cartoonish".

## Seen from everywhere
From above, beside, below, inside, far away, through water, against bright sky and against dark sea, by day and by night, and with the camera moving round it, so that nothing turns out to be a flat card.

## Check
A strip from the frame before the event to its last trace (`--frames`). The first three frames and the last second fail most often. Then many at once, for speed and for sorting faults. Then the same effect a second time: it must not be identical.

## Technical
`effects.js` (pooled particles), `blaze.js` (all fires in one draw), `fireballs.js`, `plumes.js`, `seablast.js`, `nuclear.js`, `deepnuke.js`, `coarse.js` (fewer pixels when much is going on). Warm every new program. A blast close to the camera is the costly case; time that one.
