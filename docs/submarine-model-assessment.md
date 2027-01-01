# Today's submarine: what it is and what can be kept

An assessment of the present model for a later submarine with rooms to walk through, 30 December 2026, against `main` at `016cf6e`. Nothing was changed. Related: [architecture](submarine-architecture.md), [damage design](submarine-damage-design.md), [roadmap](submarine-roadmap.md).

**Marks:** *Measured* comes from the model, the code or a small script that compared the shapes in `src/view/interior.js`. *Estimated* is my judgement. *Public figures* have their source at the end.

## 1. The answer in short

- **The outside is good and believable** in size: an attack submarine of 110 × 11.2 m. It carries far more than any real boat of that size, which is a deliberate choice of the game.
- **The inside is scenery.** It was made to be glimpsed through a hole, and does that well. It can't be walked through: weapons pass through walls, two rooms are drawn smaller than life, and there are no stairs, ladders or passages.
- **The present hull is about 1 to 2 m too thin** for the weapons it carries. Silos that hold the game's own SLBM, with people walking beside them, need about 12.8 m of width.
- **The places of things are written down five times** by hand. That, more than the shape, makes a new hull expensive today.
- **Worth keeping:** the look of the hull, the damage shader, hatches and launcher as separate moving parts, `ports.js`, the way of building the model with scripts. **To be made new:** the interior, and the hull's shape if it is to hold people.

## 2. Size and scale

![Four boats at the same scale](submarine-architecture/scale.jpg)

| | Today | Real, for comparison |
| --- | --- | --- |
| Length | 110 m of hull, 112.7 m with the propeller | Virginia 115 m (140 m with the longer missile section), Los Angeles 110 m, Ohio and Columbia 171 m |
| Width of the hull | 11.2 m | 10 m, 10 m, 13 m |
| Volume of the outer hull | 8,690 m³ | Virginia 7,900 t submerged, Columbia about 21,100 t |
| Pressure hull | 4.98 m radius, 0.62 m inside the skin | On many real boats it *is* the outer hull for most of the length |
| Sail | 12.8 m long, 7 m above the deck | Similar |
| SLBMs | 16, 10.2 m long and 1.73 m thick | Columbia: 16 tubes of 2.2 m. Trident missiles are longer, about 13.5 m |
| Crew | None aboard. Figures on other ships are about 1.8 m | 129 to 155 |

**Against people:** the approved crew member is about 1.8 m tall. The outside agrees with that: railings, hatches and the sail look right beside a person. The inside agrees only in the front half.

**Room inside.** Three decks of 2.1 m clear height would fit into today's hull: the upper floor 1.9 m above the axis is 8.6 m wide, and 5.7 m wide at head height. So the control room alone would work in the present hull. The missile room is what doesn't.

## 3. What is wrong inside

![Today's interior from above](submarine-architecture/today-inside.jpg)

| | Measured | Why it matters |
| --- | --- | --- |
| Torpedo tubes | Their inner ends lie 4.5 m inside the next room, **behind** the racks | Nobody could load a torpedo. A bulkhead with two tubes through it isn't watertight in a believable way |
| Torpedo tubes and anti-air tubes | Only just touch, both sides (corrected: a later check of the description found no real overlap, not the 0.45 m given here first) | No room for anything between them |
| Stored torpedoes | 0.58 m thick and 5 m long. The game's torpedo is 1.0 m and 9.2 m | The racks hold another weapon than the one that is fired |
| SeaScan tube | Crosses the bulkhead and ends in the crew space | As above. The bunks already leave a gap for it |
| Silos | 9.5 m high, the missile is 10.2 m. The feet stick 0.3 m out of the pressure hull | The missile doesn't fit into its silo |
| Between the silos | 0.8 m between the rows, 0.55 m along them. Walkways at the side 1.7 m | A person in working clothes needs about 0.75 m, so the middle is a squeeze and the sides are fine |
| Reactor | Drawn at 72% | Its shield would leave no way past |
| Engine room | Drawn at 62%: rails 0.65 m high, walkways 0.8 m | Reads as a model railway from inside |
| Doors | Round, 1.5 m, 0.4 m above the lower deck. In the cruise room the floor lies lower, so 2 m above it | People would step into the air. Cruise tubes start 0.9 m behind the door |
| Decks | Two, 3.45 m apart, only in two of six rooms | No stairs, ladders or hatches between them |
| Ribs | Every 1.5 m in the interior, about 3.3 m in the hull's shader | A dent shows ribs where none are |
| Masts, sail hatch | No way up from the control room | No bridge to climb to |

*How it was measured:* the tubes, silos, racks and the reactor were treated as solid cylinders at the coordinates in the code, and the smallest distance of every pair and to the pressure hull was worked out. The figures are rounded.

## 4. How it is built today

| Part | How | Judgement |
| --- | --- | --- |
| Outside | Blender, run by Python scripts, exported as one file with named moving parts: 75 of them, each hatch, plane, mast and the launcher | **Good.** 120,000 triangles, 20 to 21 draw calls. Lacks simpler versions for distance |
| Skin | A shader paints tiles, wear, wetness, holes and dents from the place on the hull | **Good, and unusual.** No large pictures needed. Tied to today's shape in a few numbers (sail, stern) |
| Holes and dents | Up to 6 holes and 8 dents, cut and pressed by the shader. The mesh gets finer near them | **Good.** The look the owner wants for pressed plates is nearly there |
| Interior | One mesh of simple shapes made in code when first needed, `interior.js` | **For glimpses only.** Colours, no pictures |
| Implosion, wreck | `breakup.js` with halves, `uCrush` in the shader | Good base |
| Hits | A line along the middle with a radius (`hullPoint`) | Fine for weapons at any hull |
| Sea floor | Five points along the hull (`touches`) | Fine. The points must come from the length |
| Openings | `src/sim/ports.js` | **The best piece to build on.** Rules, model and panel read it |

**The same place, written down five times:** `ports.js`, `interior.js`, the Blender scripts, `hullmarks.js` with `systemsAt`, and the drawing in `ui/deck.js`. A test compares hatches with the model. Nothing compares the interior or the rooms with anything. The [health report](codebase-health.md) found the hull's size (`SUB`) in 17 files.

## 5. How well it suits each plan

| Plan | Today's model |
| --- | --- |
| Rooms that flood | **Suitable as a stand-in.** Seven bulkheads exist. Numbers would be tuned to a layout that then changes |
| Destroyed hatches | **Suitable.** Hatches are separate parts at known places |
| Pressed and folded plates | **Suitable** after the ribs agree |
| First person | **Not suitable** except as a shape for a first control room |
| Several classes | **Not suitable** until places come from one description |
| Dry dock | **Partly.** Holes and dents can fade back by turning their depth down. New plates, patches and scaffolds have no hook on the model yet. The underside was never meant to be seen from close by |

## 6. Keep, adapt, renew

| Keep | Adapt | Improve | Build anew |
| --- | --- | --- | --- |
| The style and overall character of the boat | Skin shader: take sail, stern and rib spacing from the description | Simpler versions of the model for distance ([performance audit, pull request 141](https://github.com/MConstance05/sub-game/pull/141), R9) | The interior |
| Hatches, doors, launcher and masts as assemblies with their movements | Hatches and launcher moved to new places | Hull shape near the underside for the dock | Hull shape, if the wider boat is approved |
| The Blender scripts as the way to work | Scripts read places from the description instead of holding them | Torn parts for destroyed hatches | Doors, ladders, decks, posts |
| `ports.js` as an idea: one list, read by all | Its lists become part of the description | | Blueprint drawn from the description |
| Shader for holes and dents, wreck halves | Implosion begins at the weakest room | Patches that stay visible | |
| Rules for movement, sonar, weapons | Read the hull from `hullOf(s)` (R20) | | |

**Estimated:** about two thirds of the *work* in today's outside can be used again, mostly shader, hatches and launcher. Of the interior about a tenth: colours, a few shapes, the knowledge of what looks right through a hole.

## Sources

[Virginia class](https://en.wikipedia.org/wiki/Virginia-class_submarine), [Los Angeles class](https://en.wikipedia.org/wiki/Los_Angeles-class_submarine), [Ohio class](https://en.wikipedia.org/wiki/Ohio-class_submarine), [Columbia class](https://en.wikipedia.org/wiki/Columbia-class_submarine), widths for people from the [FAA human factors standard, chapter 10](https://hf.tc.faa.gov/hfds/download-hfds/hfds_pdfs/Ch10_Workplace_design.pdf), construction from [Marine Insight](https://www.marineinsight.com/naval-architecture/submarine-design-structure-of-a-submarine). The length of the Trident missile is from memory and only a comparison.
