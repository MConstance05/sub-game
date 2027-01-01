# 3D modelling

## The bar
A model is finished when its **parts** convince up close, not when its outline is recognisable. Judge at three distances: outline from afar, construction at normal distance, fittings close up.

## Reuse first
Look here before making anything. If one nearly fits, extend it, so that everything using it gains; do not copy it.

| Need | Take |
|---|---|
| Rails, stairs, ladders, windows, letters | `shipkit.js`; fins, tiles, merging: `fittings.js` |
| Lamps and what they light | `shiplight.js`, `lamps.js`, `nearlight.js` |
| Ship in the sea: bow wave, foam, wake, reflection | `wake.js`, `mirror.js`; a submarine lying still: `lapping.js` |
| Shadows on decks | `sunshade.js`, `contact.js` |
| Holes, torn plates, dents, wrecks, sinking | `shipdamage.js`, `tornplate.js`, `shipholes.js`, `mountwreck.js`, `halves.js` |
| Fire, smoke, trails, blasts | `blaze.js`, `plumes.js`, `fireballs.js`, `seablast.js` |
| Close-in gun, launchers, missiles, stores | `ciws.js`, `airboxes.js`, `missiles.js`, `jetstores.js` |
| People | `tools/people`, see [organic.md](organic.md) |
| Many of one thing | instancing, as in `fish.js` and `crewman.js` |

All in `src/view`; the first lines of each file say what it does.

## Build in this order
1. **Big shape** from the reference: length, beam, height, where masses sit. Real dimensions in metres; the numbers the rules use (`src/sim/constants.js`, `ports.js`, `carrierplan.js`) win over your eye. The bow points at -z.
2. **Curvature.** Hulls taper and flare; bodies are not tubes. Corners have a radius. Flat faces are for things that are flat in reality.
3. **Joins.** Where two volumes meet there is a fillet, frame, flange, bracket or seam. Overhangs have supports under them.
4. **Working parts** with a reason: hinge, pivot, rail, ram, cable, bolts. Ask "how is it held on, and how does it move?"
5. **Small detail** at the scale of a person: handles, rungs, rails, hatches, lamps, pipes, lettering. This is what tells the eye the size.
6. **Insides** of everything that opens: bays, silos, hangars, cockpits, tubes, hatches. The owner sees an empty white room at once.

## Faults that have come back again and again here
- **Boxes, capsules and cylinders standing in for equipment**: deck guns, launchers, radar dishes, vehicles, life rafts, anchors, boats. If a part could be described as "a box with a tube", it is not done.
- **The stern, the rear and the underside** treated as leftovers. Do the worst angle second, not last.
- **Parts that do not join**: engine nozzles like cubes with gaps, fins that look detached, lids lying level on a sloping deck, a ladder across a door.
- **Smooth, inflated animals and people.** They follow other rules than machines: [organic.md](organic.md).
- **People as pegs.** Use the crew figure (`crewman.js`) or a properly shaped body; if you can't make a good one, use a base whose licence allows publishing it (CC0). The owner accepts an import over a poor own model.
- **Identical copies in a row.** Vary angle, spacing, wear, load, wing fold.
- **Decimated far versions with stray corners.** The far shape must stay inside the near one (there is a test for parked aircraft).
- **Paint and lines laid on a surface** break up and flicker from a few hundred metres, sooner through a periscope. Let them into the surface (`mark` in `tools/boat/model/hull.py`) or draw them in the shader. Check with a slow camera from 300 m with a narrow lens, not from nearby.
- **Lids without hinges** hang in the air once they open. Open every one and look from both sides.

## Restraint
Detail follows the reference. Large plates may stay clean: give them seams, slight unevenness and drains, not clutter. Do not add things nobody can explain.

## Moving and damaged states
Check every moving part closed, at several places on the way and open, from below and behind as well, for clipping and for what shows behind it. A weapon must fit its own port, and leave through it. Keep names and pivots of existing parts; code and damage rely on them.

## Technical
- Models are made with code or with Blender scripts, exported to `src/assets` (`.glb`, meshopt-packed for the large ones). Say in the pull request how the file was made; without the source nobody can repeat it.
- `jet.glb` and `deckair.glb` were corrected directly in the file (normals of a belly step; ten stray triangles). A new export from an old source brings those faults back.
- Only own work or licences that allow redistribution. No real ship names; own hull numbers.
- Details in detail levels: see `performance.md`.
- Anything new needs an entry in `src/ui/guide.js` and `src/view/showcase.js`; that also makes it photographable with `look.mjs`.
