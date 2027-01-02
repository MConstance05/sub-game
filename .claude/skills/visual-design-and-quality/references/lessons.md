# Lessons from the owner's feedback

One line for each lesson that would apply again. Newest facts win. How to add: SKILL.md, section 7. Numbers are pull requests.

## What the owner likes: do more of this
- Realistic models with visible construction: the missiles after 20, the jet after 51, the rebuilt SLBMs (70).
- Animals with real anatomy, skin and behaviour: the humpbacks (52).
- The crew member (130), approved as the foundation for other people. What worked: an open source body instead of an own one, recorded movement, average measures of real heads, the cause of the "broken" elbows searched on the bare skeleton, and changes kept small around what was already praised.
- Joined-up flames and billowing smoke (68), one clean blast under water (77 to 80).
- Blue water, and light that comes from the real waves and sun (86).
- Working equipment with a reason, lamps and wear on a ship that had been bare: the cargo ship (104). Mechanical detail is where this work is strongest.
- Restraint: vapour, foam, streaks and lamps only where and when they occur in reality.
- Naval ports that belong to their island: turf and beach running into the yard, roads, buildings with a purpose, each dock a little different (2 January 2027, "they are great").
- Being shown two to four different designs when the direction is open, with a recommendation.

## What came back, and the check it became

### Too many rounds
- The crew member (130) was liked in the end, but took far too many review rounds, reviewers and picture sheets. **Prepare well, inspect once, correct once, stop (SKILL.md, sections 3, 4 and 6).** What would have saved most: bending every joint and closing the eyes before painting; looking at the bones laid over the body; opening the far versions early; comparing with real photographs from the first day.

### Finished too early
- A new asset was shown while its parts were still blocks: carrier platforms, vehicles, dishes and masts (55, then 61, 64, 69, 79, 96), deck guns, anchors and boats of the destroyer (33, then 91). **Go part by part before showing it.**
- Great white "like a blow-up toy", swordfish "horrible" (92); the remade shark still "somewhat cartoonish" from the front, with a tail of "two blades" (98); rebuilt once more after that. Each round had been judged from its best side. **Judge each item of a set by itself, face to face and from behind, and hold back the weak ones.**
- The least flattering angle was not looked at: the carrier's rectangular stern, nozzles seen from the front and above. **Find the worst angle yourself.**
- Interiors that can be seen were plain white: weapon bays, hangar, cockpit, silos. **Look into every opening.**
- Keep comparing with *all* references, and improve what looks wrong unasked, *before* it goes in.

### Better than before, but not yet real
From the great white after 109. Its tail and outline were praised; these remained, and nobody had named them because every sheet compared it with the old one:
- Head and snout too round, the lower jaw like a separate rounded piece, forms that meet without transition. **Clay, from the front and above, before any skin.**
- An unintended smile; eyes like beads; teeth all the same triangle. **Say what the face expresses; look at each feature at full size beside a photograph.**
- Noise taken off the skin until it was too smooth. **Removing a fault must not leave a gap.**
- The mouth was improved by hiding the teeth. **A closed mouth, goggles or a helmet do not repair a face.** The deck crew has the same trouble beneath its helmets.
- The side profile matched the photograph and was taken as proof for the whole head. **It proves one side only.**

- One standard for everything in the picture (modern port, 2 January 2027: the main hall was detailed, the cars and side buildings were "flat, blank cubes"). Secondary things lower the whole scene. Go through the place by foot, and for each thing ask: has it a joint to the ground, edges, openings with depth, something behind the glass, a way for water to run off, a trace of use? It holds for all ports, bases and towns. The parts for it are made: `src/dev/port/facade.js`, `street.js`, `cars.js`.
- Before building, name what real photographs of the kind show and what the present model lacks, and take the "before" pictures from the same places.

### Looks pasted on
- Aircraft and equipment seemed placed on the deck until they had contact shadows (69).
- Foam, splashes and run-off showed the edges of flat textures, or sat above a dip in the sea with a hard edge and a gap (76, 82, 85, 88).
- A hard line between sea and hull. There must be lapping and foam, also when lying still (88).
- Caustics looked like a bright texture on the hull, later like an even pool pattern (86).
- Fire floated as a blob. It must cling and creep along edges (73, 78).

### Too much, too even, too bright
- Long pale streaks on the fin; then none at all was too few on the hull. Few, faint, only where water really runs (90, 94).
- Several golden rings for one torpedo (77). One event, one shape.
- Bubbles like cotton wool, growing downwards (77, 80). Big round cartoon bubbles on the deep blast. Fine, many, uneven, rising.
- Glitter that whizzes about. Fewer and slower.
- Deck lights as flat bright discs. Real lens, housing, glow at night (96).
- White-out of a ship by a close explosion (71).
- Decoys with lit rings and bands looked like science fiction. Plain metal, at the size that fits their tube.
- A spike on the missile's nose: real, but odd to look at, and not wanted (70). Realistic is not enough when it reads as a mistake.

### Motion without weight
- The breach looked like few keyframes, stiff on the way down. Computed from buoyancy, blended with turning speed (82).
- Ships bobbed too fast on a great wave. Large ships roll in about 12 seconds.
- A falling wing stopped dead when its tip touched the bottom. Splashes should run along the edge as each part hits.
- Hatches jerked because positions were not blended (`interp.js`).
- **Effects started before contact**: crashing jets threw debris and smoke, and exploded, before they touched (100). Start at visible contact.
- Two parts of one event must meet in time: the plume reaches the surface as the water domes, not after.
- A missile that switched to straight down at the water. No sudden changes of direction.
- A row of containers vanished in the frame in which the cargo ship broke in two (after 104). **Swapping a whole model for a broken one must not change anything you can see: compare the last frame before with the first after, from all sides, also hurt, burning and at night.** Lamps, crew, soot and foam count too.

### Wrong thing left over
- A destroyed CIWS turned black and popped off whole, and three domes that stand apart broke off as one piece (116). What is destroyed goes up in an explosion, sheds metal bits, and leaves a wreck of itself in place (`mountwreck.js`). **What stands apart breaks apart**: check which triangles share a piece and which rule it hangs on.
- Black box in a hit (oversized debris, 22); black spikes under parked jets (stray corners in the far model, 89); a sharp triangle of rock (one grid point, 36); a menu submarine with a bow wave while standing still (88).
- The far wall of a nozzle seen through its flame (22).
- A rising bubble that stopped at an invisible wall (81). Let things dissolve.
- Things that came out beside their port, or did not fit it.
- Bow wave and wake too small to notice, or a wake that did not widen (82, 85). Correct must also be **visible** at game distance.

### Sharpness
- Blurry lettering on the destroyer (91).
- Blocky squares at the edge of smoke (24, 42).

## How the feedback works
- It is often dictated and comes one thing at a time. Read for meaning; say how you read an unclear phrase.
- "Pretty good" with a "but" is a request for one more pass on that point only. Keep the rest exactly as it is.
- "Slightly", "a little" and "5%" are meant literally.
- Prefers before and after pictures, and clips for motion.
- Never "cartoonish".
