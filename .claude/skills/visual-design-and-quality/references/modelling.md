# 3D modelling

## The bar
A model is finished when its **parts** convince up close, not when its outline is recognisable. Judge at three distances: outline from afar, construction at normal distance, fittings close up.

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
- **Smooth, inflated animals.** See "Animals" below.
- **People as pegs.** Use the crew figure (`peoplefigure.js`) or a properly shaped body; if you can't make a good one, use a base whose licence allows publishing it (CC0). The owner accepts an import over a poor own model.
- **Identical copies in a row.** Vary angle, spacing, wear, load, wing fold.
- **Decimated far versions with stray corners.** The far shape must stay inside the near one (there is a test for parked aircraft).

## Animals
- **Measure, then sculpt.** Take published proportions and profile photographs, and write down where eye, mouth, gills, fins and tail lie as shares of the length. A wrong place cannot be repaired with skin.
- Work in this order, in plain clay: side outline, front, underside, tail. Only then skin. A quick preview without textures (20 seconds) allows many rounds.
- **The face decides.** Look from straight ahead at eye level, slightly above and slightly below. Corners of the mouth that rise, or a colour border that rises outwards, read as a smile; an outlined eye or a perfect disc reads as a button. The mouth is a shallow line whose corners fall slightly, closed near the corners.
- Teeth: broad and close above, slimmer below, set in a visible gum, uneven in size and lean, duller than the skin. Few of them show in a relaxed mouth.
- Eye: a dark, wet ball level with the skin, a soft dark surround, one small glint. No ring, no grey sheen from the front.
- Tail and fins: broad at the root, one continuous curve through the fork, thickness that runs out to the tip. Nothing thinner than the grid it is sculpted on, or its edge turns into a saw.
- Skin: calm large areas, a border in long waves that is crisp in some places and soft in others, few marks. Even blotches and fine frills look like a decal.
- Speckles, torn lips and jagged colour edges are usually **overlapping or stretched texture patches**, not the shape: count the overlapped texels before remodelling.

## Restraint
Detail follows the reference. Large plates may stay clean: give them seams, slight unevenness and drains, not clutter. Do not add things nobody can explain.

## Moving and damaged states
Check every moving part closed, half way and open, for clipping and for what shows behind it. A weapon must fit its own port, and leave through it. Keep names and pivots of existing parts; code and damage rely on them.

## Technical
- Models are made with code or with Blender scripts, exported to `src/assets` (`.glb`, meshopt-packed for the large ones). Say in the pull request how the file was made; without the source nobody can repeat it.
- `jet.glb` and `deckair.glb` were corrected directly in the file (normals of a belly step; ten stray triangles). A new export from an old source brings those faults back.
- Only own work or licences that allow redistribution. No real ship names; own hull numbers.
- Details in detail levels: see `performance.md`.
- Anything new needs an entry in `src/ui/guide.js` and `src/view/showcase.js`; that also makes it photographable with `look.mjs`.
