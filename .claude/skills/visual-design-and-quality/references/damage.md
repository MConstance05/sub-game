# Damage and destruction

## The bar
Where it was hit, by what, and how hard, can be read from the picture.

## Rules
- Damage sits where the rules say the hit was, sized by its strength. A near miss dents; a hit that does little must not open a four-metre hole.
- Holes have torn, bent, uneven edges rooted in the plating, scorching round them, and something behind them: frames, decks, pipes, cables, rooms. Never a black disc, never a hollow tube.
- Long triangles cannot bend. Refine the mesh near a mark (`refine.js`) so that hatches, lids and rooms deform with the hull, open or shut.
- Soot grows and darkens while a fire burns, and stays after it.
- A gun, launcher, radar or dome that is destroyed blows up and leaves its own burnt, torn wreck where it stood: `ruin` in `mountwreck.js`. It never vanishes or comes off whole.
- Broken parts come off as recognisable parts, fall, splash and sink. The stump that is left is modelled too.
- Working things stop working visibly: radar stands still, lamps out, engine dark.
- **Every cause of death has its own way of breaking up**: add it to `PLANS` in `breakup.js`, or the submarine sinks whole.
- Sinking is slow and heavy: the ends of a broken ship lift moderately while the whole already settles, they do not rear up; listing, water over the deck with foam, air escaping, the wreck landing with silt. Wing or hull does not stop dead at first touch of the bottom.
- Loose things slide when the deck tilts. People do not stand in fire or on holes.
- Everything stays attached: fires, soot, holes, lamps and foam follow the moving, listing, breaking hull, and each stays with its own half.
- Damaged versions show no floating leftovers: flag lines, wires, rails and decals go with what held them.

## Damage seen from inside (the owner's verdict of 2 January 2027)
He rejected a version that hid the wall with a shader, laid a ring of bent metal over the gap, painted soot on it and let invented things drift about: "several separate visual effects placed over one another", holes that "look artificially cut out" with an untouched interior right behind them.
- **Cut and bend what is there.** One shape for each hole (`tear.js`); hull, room, machines, water and repair all go through it. A torn edge needs thickness: plate, insulation and sheet each their own.
- **What stands behind the hole is hit too.** Look at the hole at its usual size with the furniture in front of it: if the racks are whole, the picture is wrong, however good the hole is.
- **Nothing invented.** What lies about or floats was in the room before. No outline, no black shape without a cause.
- A repair fits the hole it covers, and is made of things a crew has.
- **What photographs of real holes show** (USS *West Bridge* and SMS *Seydlitz* after torpedoes, USS *Cole* after a charge at the waterline; Wikimedia Commons and DVIDS): the edge runs straight along seams and beside ribs for a good part of the way and is ragged in between; few flaps, large and of unequal size; plate dished smoothly for metres round it; no even star of cracks; little soot under water.
- **Water under pressure** (Navy flooding trainers, "wet trainer" on Commons): fans of fine spray and mist that soften what is behind them, long thin streaks, hardly a solid white body. Standing water is dark and choppy, white only where a jet lands, in fine lace. *Still Wakes the Deep* moves the surface from where water enters and lets things in the room ride on it.
- **Emergency repairs** ("shoring" on Commons, tpub.com damage control manuals): thick pale timber crossed before the patch, driven tight with wedges, everything wet, water still squeezing out at the edges.
- **Damage thins out, it does not stop.** After the second version the owner still saw it "too concentrated around the exact hole": plates round it buckle, and flying pieces mark things well outside of it. And no two weapons tear alike (`WAYS` in `tear.js`).
- **A repair has to look as if it held.** What a timber presses against must be in sight, with its end showing past it; a beam that disappears behind a round tube looks as if it ran through. Below the plates nothing dark may stay that looks like the hole. `test/submarine-tear.test.js` looks for both.
- **Film the moment of the hit.** Still pictures taken afterwards hid that water came out of a whole wall for over half a second.

## Check separately
Whole, lightly hurt, badly hurt, broken, sinking, on the bottom, repaired. By day and night. After a hit on bow, middle, stern and superstructure. As a guest who joined later: marks travel in snapshots, and lists there must be fresh copies.

`look.mjs` shows made-up states with `--with`:
- destroyer and carrier: `hl` hull, `fs` fires `[x,y,z,size,most,soot]`, `pt` one digit for each part (9 whole, 0 wrecked), `bh` bullet holes, `tn` torn off (`src/sim/shipparts.js`)
- cargo ship: `ht` holes `[x,y,z,metres,kind]`, `fv` fire from 0 to 1
- submarine: `sc` holes, `dt` dents (`src/sim/hullmarks.js`)

`--fight carrierfight`, `--fight wreck` and `--fight main` show it as the rules make it.
