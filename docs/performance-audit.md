# Performance audit of the whole game

30 December 2026, version `016cf6e` of `main`. An investigation and a plan: **nothing in the game was changed by it.** The owner approved it and commissioned stage 1 the same day; what that brought is in [section 15](#15-results-of-stage-1). It builds on the [technical assessment](technical-assessment.md) and the [first results of the performance tests](performance-first-results.md), and follows the [project direction](project-direction.md). Nothing in the roadmap starts until the owner commissions it.

## How to read the numbers

| Word | Meaning |
| --- | --- |
| **Measured** | Timed on the main computer: Ryzen 7 9800X3D, RTX 5070 Ti, 32 GB, 3440 × 1440, High, hidden Chrome without a frame limit |
| **Counted** | Exact: draw calls, triangles, bytes, points of a picture |
| **Calculated** | Worked out from measured or counted numbers. The sum is given |
| **Estimated** | A judgement. Not evidence |

- Numbers marked † come from earlier reports or the results behind them (29 and 30 December). All others are new.
- "Processor" is the page's main thread, which prepares every frame. "Card" is the graphics card.
- Savings are what leaving a thing out saved in a test. They can't simply be added up, and only shorten the frame if that side is the slower one.
- The same version varies by 6 to 12% between evenings†. Below 0.05 ms processor or 0.1 ms card, a difference means nothing here.
- Raw numbers: [`data/performance-audit-2026-12-30.json`](data/performance-audit-2026-12-30.json). To repeat them: `tools/assess/whatif.mjs`.

## 1. Executive summary

**The 60 FPS goal is met on the main computer in every supported battle that was measured.** The slowest supported scene, the largest fleet, averages 101 FPS. The weakest point is the fullest match: 145 on average, 68 in its slowest 1%, and one frame of 25 to 34 ms at the same moment in three of four runs.

**The game is held back by the processor, and the graphics setting hardly touches that.** This is the most important result:

| Scene | High | Medium | Low | High at 1920 × 1080 | Draw calls at every setting |
| --- | --- | --- | --- | --- | --- |
| A standard match | 405 | 474 | 550 | 558 | 224 |
| Carrier group | 163 | 162 | 188 | 170 | 1,017 |
| Largest fleet | 101 | 102 | 113 | 103 | about 1,984 |
| Fullest match | 145 | 146 | 163 | 155 | about 1,098 |

*Average FPS, measured, one run each.* From High to Low, the largest fleet gains 12%. A player with a slower processor can therefore turn everything down and still not get a smooth large battle.

**Drawing costs about 3 microseconds of processor time for each draw call,** in small and large scenes alike (calculated in section 2). Fewer draw calls is the main lever.

**Five findings that weren't known before:**

1. **Details too small to see cost 1.15 ms in the largest fleet.** 530 of its 1,984 draw calls are parts smaller than 4 pixels. Without them, 0.008% of the picture changes. (R1)
2. **A small mismatch in the helicopter's model makes three.js look up shader programs again and again:** 119 times a frame in the fleet. One repair in the loader would remove about half. (R2)
3. **Wakes and bow waves cost 1.8 ms in the fleet** and make up over 90% of the 4.6 MB sent to the card in each frame. They are laid out afresh by the processor for every ship, near or far. (R3)
4. **The deep sea floor is drawn under the opaque-looking sea** for 0.8 to 1.0 ms of card time in the carrier group and the fullest match. (R4)
5. **A standing battle creates much memory garbage,** with about nine clean-ups a second in the fullest match. (R5)

**Recommended order:** first the small, invisible repairs (R1, R2, R4 to R8), then distant versions of ships and aircraft (R9, R10), compressed textures (R11) and settings that also relieve the processor (R12). No change of engine is needed for any of it.

**Not known yet:** how the game runs on the i7-8700K with RTX 2080 Super and on the Surface Laptop 5. Section 11 has the test ready. Until then, every statement about them is an estimate.

## 2. Where a frame goes

### Processor

*Measured, ms in each frame. "Rest" is the difference: rules of the test scene, input, sound and browser.*

| Scene | All work | Drawing (`stage.render`) | Placing everything (`stage.update`) | of which wakes | Display | Snapshots | Rest |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Standard match | 1.02 | 0.70 | 0.20 | 0.00 | 0.10 | 0.02 | 0.00 |
| Missiles | 2.27 | 1.16 | 0.82 | 0.45 | 0.13 | 0.03 | 0.14 |
| Ships close by | 3.49 | 2.05 | 1.57 | 1.04 | 0.11 | 0.02 | none |
| Carrier group | 5.33 | 3.06 | 1.93 | 0.46 | 0.15 | 0.06 | 0.13 |
| Fullest match | 5.94 | 3.62 | 1.92 | 0.57 | 0.20 | 0.07 | 0.13 |
| All defences firing | 6.53 | 2.78 | 3.46 | 1.17 | 0.17 | 0.06 | 0.06 |
| Largest fleet | 8.92 | 5.55 | 3.05 | 1.81 | 0.14 | 0.02 | 0.16 |

In "ships close by" the parts add up to slightly more than the whole, by the uncertainty of the clock.

**Cost of a draw call (calculated):** drawing time divided by draw calls gives 3.1 µs in the standard match (0.70 ms, 224), 3.0 in the carrier group (3.06 ms, 1,017), 2.8 in the fleet (5.55 ms, 1,984). When small parts were left out, each call that went saved 2.2 µs. This report uses 2.2 to 3 µs.

Inside three.js, no single function dominates: setting up programs, uploading values, working out places and sorting. Working out places (`updateMatrixWorld`) takes 0.6 to 0.9 ms of its own time in the three large scenes, 0.21 to 0.26 ms of it in the drawing step.

### Graphics card

*Measured†, ms, each pass timed apart.*

| Pass | Standard match (under water) | Ships close by | Carrier group | Largest fleet |
| --- | --- | --- | --- | --- |
| The scene itself, with ships in the mirror of the sea | 1.40 | 4.49 | 5.01 | 6.3 |
| Light in the sea (caustics) | 0.69 | 0.58 | 0.41 | 0.39 |
| Shafts of light | 0.47 | – | – | – |
| Shadows in the water | 0.13 | – | – | – |
| Shade on the carrier's deck | – | – | 0.38 | 0.13 |

*Measured: what leaving a part out saved, processor / card ms.*

| Left out | Standard | Ships close by | Carrier | Fleet | Defences | Fullest |
| --- | --- | --- | --- | --- | --- | --- |
| Sea floor, all of it | 0.24 / 0.36 | 0.25 / 1.32 | 0.10 / 1.19 | 0.30 / 0.38 | 0.18 / 1.45 | 0.32 / 1.33 |
| Sea floor below 70 m | 0.10 / 0.22 | 0.08 / 0.63 | 0.04 / 0.77 | 0.05 / 0.30 | 0.05 / 0.84 | 0.07 / 0.98 |
| The sea's surface | 0.00 / 0.34 | 0.04 / 0.32 | 0.00 / 0.48 | 0.01 / 0.37 | 0.03 / 0.66 | 0.01 / 0.41 |
| Parts under 4 pixels | 0.03 / 0.05 | 0.07 / 0 | 0.16 / 0 | **1.15** / 0.33 | 0.29 / 0 | 0.58 / 0.07 |
| Parts under 8 pixels | 0.05 / 0.07 | 0.16 / 0 | 0.34 / 0 | **2.12** / 0.44 | 0.48 / 0 | 0.68 / 0.08 |
| Wakes and foam (drawing only) | 0 / 0 | 0.06 / 0.18 | 0.07 / 0.08 | 0.07 / 0.12 | 0.10 / 0.29 | 0 / 0 |
| Smoke, fire, late see-through things | 0 / 0 | 0 / 0 | 0.13 / 0 | 0.44 / 0 | 0.11 / 0.32 | 0.19 / 0.16 |

- **Smoothing of edges** (4 samples) costs 0.25 ms of card time in the standard match and 0.46 in the carrier group: 11% and 8%. Two runs each way agreed within 0.01 ms.
- **Sorting pays.** Without three.js's sorting, the fleet needs 1.7 ms more on both sides. Leave it on.
- **Ships, aircraft and weapons** together cost 4.4 ms processor and 2.0 ms card of the fleet's frame†.

### Memory and loading

| | |
| --- | --- |
| On the card after loading (estimated by the tool†) | about 1,440 MB: textures 992, shapes 294, render targets 128, depth 16 |
| With the detailed crew of pull request 130† | about 1,660 MB |
| Copies in ordinary memory† | 473 to 488 MB |
| First visit until the menu | 15.2 s (three runs, 15.1 to 15.3) |
| Later visits | 10.3 s (10.0 to 10.5) |
| Start of a match | 0.72 s the first time, 0.46 s after that |
| Files | 37 MB† |
| Shader programs | 204, all before the menu. None in play in any scene (counted) |

While loading, 52% of the page's own work is in three.js's drawing part, mainly programs, 12% is in the connection library's file, 9% in three.js's core, and about 9% goes on shapes of damage worked out in advance (`mountwreck.js`, `refine.js`, `tornplate.js`). Most of the wait is the driver translating programs.

### Rules and network

The rules are not a bottleneck: 0.09 ms for a usual step, 0.41 in the largest battle, of 33 ms available†. Eight times the largest battle takes 9.1 ms†. A guest receives 41 kbit/s as a rule and 158 in the largest match†.

## 3. Largest bottlenecks, ranked

| # | Bottleneck | Evidence | Side | Recommendations |
| --- | --- | --- | --- | --- |
| 1 | Number of draw calls, mostly many small parts of ships and aircraft | 5.55 of 8.92 ms in the fleet | Processor | R1, R9, R10, R13 |
| 2 | Graphics settings that don't reduce it | 12% from High to Low in the fleet | Processor | R12 |
| 3 | Wakes and bow waves worked out on the processor | 1.8 ms and over 4 MB a frame in the fleet | Processor | R3, R17 |
| 4 | Places of every small part worked out in each frame | 0.6 to 0.9 ms | Processor | R7 |
| 5 | Frames in which a snapshot arrives, and memory clean-ups | Fullest match: about 13 frames a second above 8.3 ms, at an average of 6.9 | Processor | R5, R6 |
| 6 | Sea floor under the surface | 0.8 to 1.0 ms | Card | R4 |
| 7 | Uncompressed textures | about 992 MB | Memory | R11 |
| 8 | Shader programs built before the menu | most of 15 s | Loading | R14 |
| 9 | Large see-through effects over the whole screen | 16 nuclear blasts: 162 FPS, 110 in the slowest 1%† | Card | R15, R18 |

**About number 5.** The link to snapshots is likely but not proven: they arrive 20 times a second, and the bump is there at every resolution and setting. The one long frame at second 15 to 15.1 of the fullest match appeared in three of four runs (33.9, 25.0 and 33.5 ms; the fourth had 20.2 at the most). It is probably something made at its first appearance. Finding out is the first task of R6. *(Found since: section 15.)*

## 4. Most expensive assets and systems

### What one more of each costs

*Counted†: draw calls and triangles for each one more in view.*

| Thing | Draw calls | Triangles | Processor (calculated at 2.2 to 3 µs) |
| --- | --- | --- | --- |
| Aircraft carrier | 124 | 1,310,000 | 0.27 to 0.37 ms |
| Burning destroyer | 95 | 462,000 | 0.21 to 0.29 ms |
| Destroyer | 88 | 458,000 | 0.19 to 0.26 ms |
| Fighter jet | 54 | 150,000 | 0.12 to 0.16 ms |
| Torpedo | 40 | 11,000 | 0.09 to 0.12 ms |
| Helicopter | 38 | 75,000 | 0.08 to 0.11 ms |
| Submarine | 21 | 133,000 | 0.05 to 0.06 ms |
| Cargo ship | 19 | 174,000 | 0.04 to 0.06 ms |
| Radar plane | 17 | 78,000 | 0.04 to 0.05 ms |
| Cruise missile | 9 | 5,600 | 0.02 to 0.03 ms |

A torpedo is the clearest case of poor construction: 11,000 triangles, but 40 draw calls, because each of the 9 rotor blades and 8 fin parts is drawn alone. Its 100 copies cost 3.5 ms of processor time†.

### What distance does to a model

*Counted†: triangles / draw calls.*

| Model | Close | Middle | Far | Verdict |
| --- | --- | --- | --- | --- |
| Carrier | 1,195k / 92 | 939k / 77 | 278k / 38 | The farthest is still a close-up model |
| Destroyer | 268k / 38 | 206k / 30 | 108k / 27 | The same |
| Fighter jet | 145k / 46 | 80k / 28 | none | Far too heavy at 3 km |
| Submarine | 120k / 20 | none | none | Always whole, at any distance |
| Cargo ship | 113k / 11 | 45k / 7 | none | Good |
| Helicopter | 72k / 33 | 71k | 64k / 27 | The levels save almost nothing |
| Radar plane | 77k / 16 | 52k / 14 | none | Fair |
| Launchers on the submarine | 151k to 239k with it | mostly none | none | Needs a level |
| Fish | up to 50k | 6k | 0.9k | A good example to follow |

### Textures

*Calculated: size on the card, uncompressed, with the smaller copies.*

| Asset | MB | Remark |
| --- | --- | --- |
| Fighter jet | 193 | One picture of 4096², five of 2048². Three are for bays and cockpit |
| Fish | 172 | 15 pictures for animals that are seldom close |
| Carrier | 149 | One of 4096², and the deck, 4096 × 3072, which also keeps a copy in ordinary memory (`carriermodel.js:24`) |
| Radar plane | 85 | One picture of 4096² for an aircraft that is always far off |
| Destroyer | 85 | Main picture |
| Whale | 43 | |
| Helicopter, flames, crew | 21 each | |
| Detailed crew (pull request 130) | 196† | Until it replaces today's crew |

No picture is compressed for the card. Five models use compressed geometry (carrier, destroyer, close-in gun, hangar, deck aircraft and gear); radar plane, helicopter, fish, whale, buoy, decoy, noisemaker and torpedo don't.

### What is sent to the card in each frame

*Counted, KB in each frame.*

| Scene | All | Wakes, arms and bow waves | Share |
| --- | --- | --- | --- |
| Standard match | 74 | 33 | 45% |
| Carrier group | 1,754 | 1,375 | 78% |
| Ships close by | 2,552 | 2,231 | 87% |
| Defences | 4,332 | 3,563 | 82% |
| Largest fleet | 4,651 | 4,244 | 91% |

An earlier suspicion turned out wrong: the large particle pool sends almost nothing in these scenes. Half of the little that the standard match sends is the points of the sonar picture (37 KB a frame).

## 5. Findings by area

### Rendering

- **No intermediate picture.** The scene goes straight to the screen. This saves time now, but prevents dynamic resolution, soft edges of smoke, bloom, and cheaper smoothing (R16).
- **Culling by view works; culling by size doesn't exist.** Small parts of ships go at fixed distances (260 m for fine, 900 m for small), regardless of screen size, zoom or resolution.
- **No batching between things.** Two destroyers of the same shape are drawn as 176 calls, not 88.
- **204 programs, none built in play:** good, and worth protecting.
- **See-through materials with two sides are drawn twice** by three.js, and marked as changed each time. In the fleet that is 24 extra calls and 0.27 ms (R2).

### Sea, under water and above it

- The surface itself is reasonable: 0.3 to 0.7 ms for up to 60% of the picture.
- Above water, sea floor blocks down to 70 m stay on whatever the depth of sight (`seabed.js:168`), and all ground blocks are drawn.
- Is the floor really hidden? **Partly.** Leaving out everything below 70 m changed 0.4% of the picture at the carrier, by at most 10 of 255. In the scenes with ships close by and the fleet, it changed 23 to 24%, by at most 19: a faint tint. So it has to fade out by depth of sight and not simply disappear.
- Rocks are drawn with 1,280 triangles at any distance.
- The light field in the sea is redrawn in nearly every frame under water at 60 to 80 FPS, and every 0.03 s above. Shadows in the water (2048²) are redrawn in every frame.
- Objects above and below the surface: jets higher than 60 m are hidden when the camera is deeper than 20 m (`jets.js`), and drifting ships beyond the murk. Submarines have no distance limit.

### Lighting

- One sun, one sky light, four moving point lights in a fixed set, so no material compiles anew. Sound design. More moving lights would cost every material in the scene.
- No general shadow map: only the shade on the nearest carrier (105 draw calls, 818,000 triangles, in every frame closer than 400 m) and shadows in the water. Shadows from the island on other ships, or of ships on each other, don't exist.
- Night: the light of ships comes from a volume worked out while loading. Cheap in play.

### Effects

- **Particles:** one pool of 40,000 on the card. Its corner program runs for all of them in every frame, alive or not. Cheap on this card (0 to 0.04 ms). It could matter on a laptop.
- Particles are **pooled**. Pieces of wreckage, missiles and whole ships are not: they are built when first seen and thrown away after, which costs memory and single long frames.
- Smoke and nuclear clouds are drawn at lower resolution that adapts to crowding (`coarse.js`). A good pattern.
- Most effects scale with quality through `few`, but not with distance in every place. Torpedoes give off 85 particles a second at any distance.

### Processor and rules

- Fixed step of 30 a second in a worker, snapshots at 20 a second, drawing in between. **This is right and needs no change.**
- Work in the rules grows faster than the number of things (10,000, 86,000, 210,000 and 688,000 counted units for one, a mixed battle, twice and four times that†): detection compares every submarine with every other, and lists are searched whole. Fine up to roughly eight times today's largest battle, so a spatial grid is work for later (R20).
- By file, for twice the mixed battle: `game.js` 24%, `terrain.js` 16% (sight lines over the ground), sending only changes (`slim.js`) 11%, jets 8%.
- Snapshot blending makes a new object for every thing in every frame, though new facts come only 20 times a second.
- `keepUp` in `main.js` lowers the quality once after 6 s below 25 FPS. It never reacts between 25 and 60, never goes back up, and what it lowers hardly helps when the processor is the limit.

### Multiplayer

- Traffic is small and spare. The weakness is **delay on lossy lines**: one ordered channel, so a lost packet holds up everything behind it; gaps of 360 to 521 ms at 1 to 3% loss†.
- The snapshot is made for each player from the whole list. With four players this is cheap.
- Host cost with more players: outgoing traffic of 507 kbit/s usual and 2.4 Mbit/s in the largest match† grows with players × things.

### Loading

- 204 programs are ready before the menu shows. This was chosen on purpose, so that the menu and matches never freeze.
- Shapes of damage, sea textures and terrain are worked out on the main thread at every visit. They could be prepared in the build, or in a worker.
- The map picture (1024², three heights for each point) is drawn on the main thread at each new map. It is part of the 0.46 to 0.72 s.
- All models are fetched for everybody, also those a match has switched off.

### Display and browser

- `hud.update` and the overlay cost 0.10 to 0.20 ms: small here, but likely several times that on a laptop with a sharp screen, because the overlay is a second full-screen picture that is cleared and drawn in each frame, partly with blurred text.
- **The menu draws the full sea at the full frame rate, without any limit.** On a laptop that means heat and battery for a still picture.
- Layout is measured only on resizing. Listeners are few. Nothing to repair there.

## 6. Recommendations: immediate, low risk

Every one keeps today's look at High. "Validation" always includes the usual `npm run perf -- quick --with main`, and pictures before and after under the visual skill.

### R1. Leave out parts that are smaller than a few pixels

| | |
| --- | --- |
| Files | `src/view/warship.js:202`, `carrier.js:234`, `traffic.js:128`, `jets.js` (`details`), `aircraft.js:31` |
| Now | Small parts go at fixed distances of 260, 320, 380 or 900 m. Beyond that, 530 parts under 4 pixels are still drawn in the largest fleet |
| Proposal | One shared test by size on screen (size, distance, lens, picture height) with a margin against flicker. Limit 2 to 4 pixels at High |
| Expected benefit | Measured by leaving them out: 1.15 ms processor in the fleet (13%), 0.58 in the fullest match (10%), 0.16 at the carrier |
| Visual risk | Very low: 0.000 to 0.008% of the picture changes at 4 pixels. Watch thin masts and wires in motion. Never use it on lamps, weapons in flight, periscopes, or whole vehicles |
| Complexity | Small to medium |
| Depends on | Nothing |
| Validation | `whatif.mjs --differ`, clip of a slow approach, draw calls in `fleet` and `most` |

### R2. Stop three.js from looking up programs again in every frame

| | |
| --- | --- |
| Files | Loader of the helicopter (`src/view/aircraft.js`, its model file), `jetview.js` (canopy glass "gold", "hudglass"), `carrier.js` (`ship-steel`), `ciws.js`, `deckops.js` (`worn-part`) |
| Now | 119 look-ups a frame in the fleet, 57 at the carrier. **Cause 1:** three shapes in `helicopter.glb` have corner colours of four numbers, the other sixteen have three. They share a material, so it swings between two programs. The files of the radar plane, the light torpedo, the buoy and the noisemaker are mixed in the same way; they weren't in view in the test. **Cause 2:** see-through materials with two sides are drawn back and front and marked as changed each time. **Cause 3:** a few materials are used both for single things and for many at once |
| Proposal | Cause 1: turn the colours into three numbers while loading, or give the few rotor shapes that need the fourth their own material. Cause 2: `forceSinglePass` where back and front look the same, else two fixed materials. Cause 3: one material for each way of drawing, made in `warm.js` |
| Expected benefit | Cause 2, measured: 0.27 ms in the fleet, 0.08 at the carrier. Causes 1 and 3 weren't measured apart. They are 71 of 119 look-ups, so their share is estimated to be about as large. Also up to 0.4 MB less garbage a frame in the fleet (all that `getParameters` makes there, measured) |
| Visual risk | None for causes 1 and 3. Low for 2: compare canopy and rotor from inside and outside |
| Complexity | Small |
| Depends on | Number of programs must be compared: two or three more may be needed |
| Validation | `whatif.mjs --again` must show almost none; add that count to `npm run perf` so that it can't return |

### R3. Lay out wakes by distance, and send only what changed

| | |
| --- | --- |
| Files | `src/view/wake.js` (`layBow`, `layArms`, `layTrack`, `slopes`), `waveHeight` in `water.js` |
| Now | For each ship, in each frame: the bow wave with three wave heights for every third row, parts of the arms, and the start of the track. The whole track every third frame. No regard for distance or for whether it is in view |
| Proposal | Ships near the camera as now; in the middle every second to fourth frame, by turns; far off or out of view ten times a second or less. Upload only the rows that changed |
| Expected benefit | The upper limit is measured: 1.81 ms in the fleet, 1.17 in the defences, 1.04 with ships close by. How much of it goes depends on distances: the ships in the test fleet stand fairly close. Uploads fall in the same measure |
| Visual risk | Low to medium: a wave that moves in steps shows. Blend in between and compare in motion |
| Complexity | Medium |
| Depends on | Nothing. R17 would replace it later |
| Validation | `whatif.mjs --split` and `--sends`; clip of ships at 300, 800 and 1,500 m |

### R4. Fade out the sea floor where the sea hides it

| | |
| --- | --- |
| Files | `src/view/seabed.js:162` to `170`, `ground.js` |
| Now | From above, all ground blocks and large rocks down to 70 m are drawn, though little or nothing of them can be seen |
| Proposal | From above: skip blocks whose highest point lies deeper than light comes back from, and let the ground's colour fade to that of the sea before that depth. Beyond a distance the surface mirrors only the sky, so the limit can be stricter there. Fewer triangles for rocks at a distance |
| Expected benefit | Measured by leaving out everything below 70 m: 0.77 ms card at the carrier, 0.98 in the fullest match, 0.84 in the defences, 0.63 with ships close by |
| Visual risk | Low, if it fades. Without fading, up to 24% of the picture changes slightly (at most 19 of 255) |
| Complexity | Small to medium |
| Depends on | Clear water, spectators and blasts under water light the floor, and must keep it |
| Validation | `whatif.mjs --differ`; flight from shallow to deep water by day and at night |

### R5. Create less garbage in every frame

| | |
| --- | --- |
| Files | `wake.js` (`layBow`, `slopes`), `seabed.js` (`show`), `net/interp.js`, `sonar.js`, `ui/deck.js`, `decoy.js`, `whales.js`, `main.js` (`playFrame`, `hear`) |
| Now | A standard match makes 238 KB a frame. A fifth of it comes from one line in `seabed.show` that makes new objects for every tile. In the fleet, `layBow` alone makes 1.3 MB a frame. The fullest match has about 9 clean-ups a second |
| Proposal | Reuse vectors and lists in these places. In `interp.js`, keep one object for each thing and overwrite it |
| Expected benefit | Fewer clean-ups, so steadier frames. The effect on the slowest 1% can't be told in advance |
| Visual risk | None |
| Complexity | Small for each place. Take care in `interp.js`: lists in snapshots are fresh copies on purpose |
| Depends on | R3 for the bow wave |
| Validation | `whatif.mjs --garbage`; clean-ups and slowest 1% of `most` over at least five runs |

### R6. Find and spread the long frames of the fullest match

| | |
| --- | --- |
| Files | `src/net/session.js` (`Filler`), `slim.js`, `main.js` (`onMessage`), `stage.js` (`place`), creation of models |
| Now | About 13 frames a second above 8.3 ms, at an average of 6.9. One long frame near second 15 in three of four runs |
| Proposal | Recorded, and the largest cause repaired, in stage 1 (section 15). Left: make the pieces of a wrecked ship over several frames or keep them ready (17 to 19 ms, 84 shapes and 252 buffers at once); landfalls of a new wave (`stage.surf()`, 8.5 ms) and fitting scars to a hull (about 4 ms) in portions |
| Expected benefit | Aims at the slowest 1%: 68 FPS today, the weakest number on the main computer. No forecast |
| Visual risk | None to very low |
| Complexity | Small to find out, medium to repair |
| Depends on | Nothing |
| Validation | Slowest 1% and 0.1%, longest frame, five runs of `most` |

### R7. Don't work out places of parts that never move

| | |
| --- | --- |
| Files | `warship.js`, `carrier.js`, `traffic.js`, `jetview.js`, `aircraft.js`, `boat.js`; calls of `updateMatrixWorld()` in `jets.js` and others |
| Now | Every part of every ship has its place worked out in each frame, for some things more than once |
| Proposal | Switch it off for fixed parts (`matrixAutoUpdate = false`) and join fixed parts. Ask for the place of single points only and not for the whole model |
| Expected benefit | Measured limit: 0.21 to 0.26 ms in the drawing step of the large scenes. `updateMatrixWorld` in all: 0.6 to 0.9 ms, of which an unknown part can go |
| Visual risk | None if done right. A part that is forgotten stands still in the air, which is easy to see |
| Complexity | Small to medium |
| Depends on | Best together with R9 |
| Validation | `whatif.mjs --profile`; all moving parts in the model viewer |

### R8. Small things, together one short job

| Change | Files | Reason | Risk |
| --- | --- | --- | --- |
| Limit the menu to 60 FPS, and to 30 when the window isn't in front | `main.js` (`idleFrame`) | 344 FPS† for a calm picture: heat, noise, battery | None at 60. Compare motion |
| Draw the compass and labels ahead of time and copy them, no `shadowBlur` in each frame | `ui/hud.js` | 0.05 to 0.14 ms here, estimated much more on laptops | Letters must stay equally sharp |
| Compare before writing `slot()`, telegraph and `cover.title` | `ui/hud.js` | Needless changes to the page | None |
| *Not done:* draw shadows in the water every second frame while the camera is slow | `sunshade.js`, `stage.js:1260` | Up to 0.13 ms card, 0.17 processor† under water | Low; look at swimming shadows |
| *Not done, goes with R11:* compress geometry of the eight remaining models | Build tools for models | Smaller download | None: compare pictures |
| *Not done, needs the owner's eye:* radar plane: picture of 2048² | `awacs.glb` | 64 MB less on the card (calculated: 85 to 21) | Low. It is always far off, except in the guide |

## 7. Medium-term improvements

### R9. Real distant versions of ships and aircraft

| | |
| --- | --- |
| Files | Model sources and build scripts; `warship.js`, `carriermodel.js`, `jetview.js`, `aircraft.js`, `boat.js`, `defence.js` |
| Now | See section 4: 278,000 triangles for a carrier on the horizon, 80,000 for a jet, no lower level for submarines and launchers |
| Proposal | One more level for each, about 5 to 10% of the triangles, all parts with the same material joined, 2 to 6 draw calls, moving parts only where they show. Change by size on screen with a short cross-fade |
| Expected benefit | Calculated for one destroyer far off: from 27 to 4 calls saves 23 calls, or 0.05 to 0.07 ms. For 12 distant jets, from 28 to 3 calls: 300 calls, 0.7 to 0.9 ms. Triangles matter on weak cards |
| Visual risk | Medium: silhouettes, lamps at night, damage and torn-off pieces must match |
| Complexity | Medium for each model; large in all |
| Depends on | R1 (size on screen) |
| Validation | Viewer sheets at the size of the change, clip of an approach, night, damaged ships |

### R10. Join the parts of weapons and small vehicles

| | |
| --- | --- |
| Files | `submarine.js` (`createTorpedo`), `drone.js`, `mine.js`, `missiles.js`, `nuketorp.js` |
| Now | Torpedo 40 calls, mine 24, SeaScan 20, nuclear torpedo 13, missile 9 |
| Proposal | One body for each material, turning rotors in the corner program, many of a kind in one call. With `BatchedMesh` or instances, 100 torpedoes would need 3 to 5 calls and not 4,000 |
| Expected benefit | 100 torpedoes cost 3.5 ms† today, nearly all of it calls. In the fullest match: 92 torpedo parts in the scene (counted), about 0.2 to 0.3 ms at most (calculated) |
| Visual risk | Very low |
| Complexity | Small for a torpedo, medium for the kinds with flames |
| Depends on | Programs in `warm.js` |
| Validation | Viewer before and after, `npm run perf -- model torpedo`, scenes `salvo` and `many-missiles` |

### R11. Compressed textures (KTX2)

| | |
| --- | --- |
| Files | All pictures in `src/assets`; loaders in `carriermodel.js`, `jetview.js`, `fish.js`, `aircraft.js`, `warship.js`; build scripts |
| Now | Everything uncompressed: 992 MB (estimated by the tool†), about 820 of it from files |
| Proposal | KTX2 with UASTC or BC7 for colour and normals, or ETC1S where quality allows. Keep originals. Begin with a trial of one model: the fish or the radar plane, not the jet |
| Expected benefit | Calculated: BC7 needs a quarter. Pictures from files would fall from about 820 to 205 MB. No upload stalls for making smaller copies. Also makes room for the detailed crew, whose exceptions already name this |
| Visual risk | Low to medium: fine gradients and normal maps can show blocks. Compare each at 1:1 |
| Complexity | Medium. Transcoding needs a WebAssembly file and worker, and adds time to loading. Download may grow or shrink; to be measured |
| Depends on | Three.js already has the loader. All pictures that are read back by code stay as they are, such as the carrier's deck |
| Validation | `npm run perf -- assets`, `startup`, viewer sheets at 1:1 |

### R12. Settings that also relieve the processor

| | |
| --- | --- |
| Files | `stage.js:154` (`setQuality`), and the quality tables in `sealight.js`, `mirror.js`, `sunshade.js`, `ground.js`, `drift.js`, `silt.js`, `coarse.js`, `sonar.js`, `survey.js`; `main.js` (`keepUp`, settings) |
| Now | Three levels, their numbers spread over about ten files. Geometry, small parts, wakes, crew and textures have no setting |
| Proposal | One table, see section 9 |
| Expected benefit | Medium and Low would help the large battles for the first time. The size follows from R1, R3, R9 and R10, for example 2.12 ms measured for parts under 8 pixels in the fleet |
| Visual risk | None at High. Lower levels are a free choice of the player |
| Complexity | Medium |
| Depends on | R1, R3, R9 give it something to set |
| Validation | Four scenes at every level, on all three computers |

### R13. Draw equal things in one go

| | |
| --- | --- |
| Files | `carrier.js`, `warship.js`, `traffic.js`, `jetview.js`, `deckops.js` |
| Now | Each ship has its own parts with its own materials, because damage, night light and torn pieces are values of the material |
| Proposal | Move these values into a small table on the card, one line for each ship, as the crew does already (`peoplefigure.js`). Then ships of a class share materials, and parts can be drawn together |
| Expected benefit | Estimated: the largest for the fleet after R9. Limit, calculated: nine destroyers at 88 calls are 792 calls, 1.7 to 2.4 ms |
| Visual risk | Low, but many details to compare |
| Complexity | Large |
| Depends on | R9, R7 |
| Validation | Damage scenes, night, sinking, viewer |

### R14. Shorter loading without freezing

| | |
| --- | --- |
| Files | `warm.js`, `peerjs` import in `net/session.js`, `mountwreck.js`, `refine.js`, `tornplate.js`, `water.js`, `ui/hud.js` (`drawChart`), `sim/terrain.js` |
| Now | All 204 programs before the menu. Connection library and damage shapes for everybody |
| Proposal | In this order: (a) load the connection library when somebody hosts or joins; (b) work out damage shapes, sea textures and terrain in a worker or in the build; (c) count which programs differ only slightly, and join them; (d) show the menu once **its own** programs are ready and build the rest behind it, but only if the menu stays free of hitches |
| Expected benefit | (a) about 12% and (b) about 9% of the page's own loading work, measured. That is less in seconds, because most of the wait is the driver. Up to 1.5 s† was seen for (a). (d) could save most, and can't be told before a trial |
| Visual risk | None |
| Complexity | (a) small, (b) medium, (c) and (d) medium to large |
| Depends on | **(d) touches a decision of the owner:** the menu shows only when it responds fully. It needs a yes first |
| Validation | `npm run perf -- startup`, hitches in the menu, programs in play stay at 0 |

### R15. A budget for effects

| | |
| --- | --- |
| Files | `effects.js`, `plumes.js`, `blaze.js`, `tracers.js`, `coarse.js`, `stage.js` (`few`), `breakup.js`, `shipdebris.js` |
| Now | Each effect decides by itself. `few` is a fixed number for each quality |
| Proposal | One place that knows how much is on screen and gives each effect a share by distance and size. Distant torpedoes and fires emit less. Debris from a pool. Only living particles are drawn |
| Expected benefit | Steadier largest fights. In the measured scenes particles cost little, so no gain is promised there on the main computer |
| Visual risk | Low to medium |
| Complexity | Medium |
| Depends on | Fairness rules in section 9: smoke hides things |
| Validation | `strike`, `burning`, `sink-many`, `defences` |

## 8. Major architectural opportunities

### R16. An intermediate picture, and with it dynamic resolution

| | |
| --- | --- |
| Files | `stage.js:1260` (`render`), `waterline.js`, `deepnuke.js` (`post`), `mirror.js` |
| Now | The scene is drawn straight to the screen with 4 samples |
| Proposal | Draw into a picture of adjustable size, then bring it to the screen, sharpened, with the display on top at full sharpness. Dynamic resolution changes the size in steps with a delay, only if **the card** is the limit |
| Expected benefit | For weak cards the strongest lever: 1920 × 1080 has 42% of the points, and card time in the standard match fell from 2.17 to 1.61 ms, in the carrier group from 5.70 to 4.17 (measured). Also opens the way to bloom, soft smoke and cheaper smoothing. In itself it costs a little; amount unknown |
| Visual risk | Medium: smoothing, brightness and colours must stay equal |
| Complexity | Large |
| Depends on | The assessment named it the first step for better graphics too. Best done once for both |
| Validation | Picture comparison at full size must be equal within a small limit |

### R17. Wakes and waves on the card

| | |
| --- | --- |
| Files | `wake.js`, `water.js` (`waveHeight`), `waves.js`, `lapping.js` |
| Now | The processor works out points and normals, then sends them |
| Proposal | A fixed net for all ships. The path of each ship lies in a small picture, and the corner program works out height and slope with the same formula as the sea |
| Expected benefit | Takes nearly all of the 1.81 ms and 4.2 MB a frame of the fleet away (measured limit). Costs the card a little |
| Visual risk | Medium: the look was approved step by step |
| Complexity | Large |
| Depends on | Do R3 first. If that is enough, this isn't needed |
| Validation | As R3, with pictures of every kind of ship at every speed |

### R18. Storms and thick smoke need a shared volume pass

One pass at reduced resolution for all smoke, clouds, rain and mist, blended with depth, instead of one for each effect. `coarse.js` is the beginning of it. It needs R16. Estimated complexity: large. Don't start before storms are commissioned.

### R19. Drawing in a worker

The page's main thread does input, display, sound and drawing. A canvas can be handed to a worker (`OffscreenCanvas`), so that the display and the network never delay a picture. It doesn't make drawing itself faster. In the fleet 5.55 of 8.92 ms would still be drawing. Complexity: very large, because `stage.js` and `main.js` share much state. **Not recommended now.** Think again if R1 to R13 aren't enough.

### R20. Rules for much larger battles

| | |
| --- | --- |
| Files | `src/sim/game.js` (`updateContacts`, `tick`, `snapshotFor`), `terrain.js` (`lineBlocked`), `net/slim.js` |
| Now | Whole lists are searched; every submarine is compared with every other |
| Proposal | A grid of squares for finding neighbours; a coarse map of highest points for sight lines; updates by importance and distance for each player |
| Expected benefit | None that can be felt today: 0.41 ms of 33 in the largest battle. Needed from roughly eight times that size |
| Visual risk | None. Risk for the rules: the same match must come out the same |
| Complexity | Medium to large |
| Depends on | A decision for larger matches |
| Validation | `npm run perf -- sim`, identical results with the same seed |

### R21. Multiplayer: a second channel for snapshots

| | |
| --- | --- |
| Files | `net/session.js`, `slim.js`, `interp.js`, `docs/multiplayer-messages.md` |
| Now | One reliable, ordered channel in JSON, each update built on the one before |
| Proposal | A second channel without repeats for positions, built on the last confirmed update. Orders and events stay on the reliable one. After that, a compact binary form |
| Expected benefit | Aims at the gaps of 360 to 521 ms at 1 to 3% loss†. Bandwidth isn't the reason |
| Visual risk | None. Others move more evenly |
| Complexity | Large |
| Depends on | Matches between different versions, message pieces |
| Validation | `hosted.mjs` with loss, `npm run perf -- net` |

### Not recommended

| Idea | Reason |
| --- | --- |
| Another engine, or WebGPU now | Decided. Also: the limits found here lie in the number of parts, not in WebGL. Judge WebGPU again after R9 and R13 |
| WebAssembly for the rules | They cost 0.09 to 0.41 ms |
| Occlusion culling with queries | The sea is flat and open, so little hides anything. The sea floor is the exception, and R4 solves it more simply |
| Fewer triangles everywhere | The main computer is limited by calls, not triangles. Reduce at a distance only |
| Switching off sorting | 1.7 ms slower |

## 9. Graphics settings

### Architecture

- **One table** (`src/view/quality.js`, new) with a row for each setting and a column for each level. All others read from it. Today's tables move there without changing a number.
- **Two groups:** what relieves the *card* and what relieves the *processor*, and the menu says so. Today's three levels are nearly all in the first group.
- **Custom** begins with the values of the level chosen before, and shows which ones differ.
- **High stays exactly as it is.** Ultra is for strong computers and adds, it never holds back what High has today.
- **Suggestion at first start:** a short timed scene while loading picks a level. The player can always change it.
- Automatic lowering (`keepUp`) finds out first which side is the limit. The card: lower the resolution. The processor: small parts, wakes, crowd. It aims at 60 and not at 25, reacts slowly, tells the player, and can go back up. It can be switched off.

### Proposed levels

*Starting values for tests, not final. Italic: exists today.*

| Setting | Relieves | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- | --- |
| Resolution | Card | *65%* | *100%* | *100%, sharp screens up to 200%* | the same |
| Dynamic resolution (R16) | Card | on, down to 50% | on, down to 70% | off | off |
| Smoothing of edges | Card | cheap filter | 2 samples | *4 samples* | 4 samples and filter |
| Smallest part drawn (R1) | **Processor** | 8 pixels | 6 | 3 | 1.5 |
| Models at a distance (R9) | **Both** | change early | a little earlier | today's look | later |
| Wakes (R3) | **Processor** | far ships 5 times a second | 10 | 20, near ones always | always |
| Crew: number, reach, movement | **Both** | fewer, far figures only | fewer near ones | full | full, finer for longer |
| Textures | Memory | half size | half for large ones | full | full |
| Light in the sea, shafts | Card | *small* | *medium* | *full* | finer |
| Shadows in the water, shade on deck | Both | small, every third frame | every second | *full* | finer |
| Ships in the mirror of the sea | Both | *off* | *up to 4, smaller* | *up to 4* | larger |
| Sea floor detail, stones, snow in the water | Card | *small* | *medium* | *full* | finer |
| Smoke and clouds, fineness | Card | *0.6 million points* | *1 million* | *2.6 million* | 4 million |
| Decorative particles, debris | Both | *35%* | *70%* | *100%* | 130% |
| Fish, birds, small life | Both | few | some | *full* | full |
| Frame limit | Both | 60 | 60 | screen | screen |

**Largest gain for the smallest loss:** first smallest part drawn, wakes, and models at a distance for the processor; resolution, smoothing and light in the sea for the card; textures for memory.

### Fairness

These are the same at every level, and a test should check it:

- Distance of sight, fog and murk, brightness at night
- Height and shape of waves, because they hide periscopes and ships
- Whether a ship, aircraft, weapon, periscope, mast, lamp, tracer or torpedo track is visible at all
- **How much smoke and spray hide.** Fewer particles must be larger or denser, so that the cover stays equal
- What sonar and radar show

Two things to check against this now: sonar and survey pictures have fewer points on lower levels (`stage.js:156`), and smoke of fires uses `few` (`blaze.js`). Whether either gives an advantage wasn't tested.

## 10. Risks for the future

| Plan | What it meets | Before it starts |
| --- | --- | --- |
| Detailed crew (pull request 130, read at `054a7d1`) | 40 people: 360 to 296 FPS on an empty scene, +0.60 ms card, +0.18 ms processor, +168 MB†. On the full deck 226 to 209†. Its own exceptions: 196 MB of pictures, 10 MB of files. It draws everybody together in seven materials: the right construction. It already has values for finest level, reach and pace (`DETAIL`) | R11 for memory; connect `DETAIL` to R12; remove today's crew when it is replaced |
| Storms | Rain, spray and thick clouds are card work over the whole picture. Higher waves also raise the cost of everything that asks for wave heights on the processor (wakes, spray, floating things) | R3 or R17, R16, R18 |
| Volumetric smoke | The same, and it would touch fairness | R16, R18 |
| Better light, more shadows | Every moving light costs in every material. A shadow map would draw ships once more: up to 2.8 µs × calls | R9 and R13 first; lights gathered by screen area |
| More maps | Made on the main thread. Memory is freed (soak test: no leak found†) | R14 (b) |
| More damage, flooding, rooms | More parts for each ship; damage prevents sharing. Rules of flooding are cheap if a room is one number | R13; keep the state small in snapshots |
| First-person interiors | A room needs its own pictures and shapes; both the outside and the room in memory. Hidden rooms must not be drawn | R11; one closed room at a time, doors as borders |
| Larger battles | Drawing first (twice the fleet: 62 FPS†), then detection and snapshots | R1, R9, R13, then R20 |
| More players | Host's outgoing traffic, loss on the line | R21, R20 |
| Ever more features on the main thread | Many small costs, none of which stands out | Budgets in `npm run perf`; add calls to look up programs, KB sent, and garbage |

**The pattern behind it:** new models get finer, but have no farther version, and each brings its own materials. If it goes on like this, the processor limit comes closer with every ship, whatever card a player has. A rule for new assets would help more than any single repair: *each has a distant version of at most 6 draw calls.*

## 11. Other computers

**Nothing was measured on them.** Only this can be calculated: *if* a processor needs twice the time of the 9800X3D for the same work, the largest fleet takes 17.8 ms (56 FPS), the fullest match 11.9 ms (84), the carrier group 10.7 ms (94), before the slowest frames. Whether twice is right for the i7-8700K is an assumption to be tested. The expectation is that this computer is limited by the processor in large battles, and that the Surface Laptop 5 is limited by its built-in graphics nearly everywhere and by memory, which the card's share is taken from.

### The test, ready to run

Nothing has to be installed. On the main computer, in the version to be tested (the tool comes with stage 1):

```
node tools/perf/portable.mjs
```

It makes the folder `.perf/speed-test` (143 MB) with the game, the tests and Node. Copy it to the other computer's own disk, plug the computer in, choose the highest power mode, close everything else, double-click `start.cmd` and leave it alone for about 45 minutes. Then bring the folder `results` back. It needs only Chrome or Edge, installs nothing and sends nothing. The same steps are in its `READ ME.txt`. It was tried on the main computer with a shortened list, not yet on another one.

**These results come before the final values of section 9.**

## 12. Roadmap

Each stage ends with a measurement on the main computer, and is worth having by itself.

| Stage | Contents | Why here | Size | Look |
| --- | --- | --- | --- | --- |
| **0. Know** | *Left:* test on the two other computers (section 11). Done: long frames of the fullest match, look-ups and garbage in `npm run perf` | Every later choice depends on it | Small | – |
| **1. Quick repairs** | R2, R1, R4, R8. **Done, live since 31 December** (section 15) | Best ratio of gain to risk, all measured | Small to medium | Unchanged |
| **2. Steady frames** (recommended next) | R6 second half, R3, R7 and the largest part of R5: **done, live since 1 January 2027** (sections 16 to 18). Left: the rare single frames of 17 to 25 ms, and the first second of a battle | The last frame over 16.67 ms, then the slowest 1% and laptops | Medium | Unchanged |
| **3. Memory** | R11: trial with one model, then all | Makes room for the crew and rooms | Medium | Compare each |
| **4. Distance** | R10, then R9: jet, helicopter, destroyer, carrier, submarine | The largest lasting gain for the processor | Large, one model at a time | Compare each |
| **5. Settings** | R12 with Low to Ultra and Custom | Now there is something to set | Medium | High unchanged |
| **6. Loading** | R14 (a), (b), then a decision on (d) | Independent, can go earlier | Medium | – |
| **7. Foundations** | R16, R15, R13 | Before storms, better light and larger battles | Large | Equal at first, then better |
| **Later, only if needed** | R17, R18, R20, R21 | With storms, larger matches, public matches | Large | – |

What stage 1 could bring, **as an upper limit**: in the fleet, R1 at 4 pixels (1.15 ms) and the measured part of R2 (0.27 ms) are 1.4 of 8.9 ms on the processor. They overlap, so less than that is to be expected, and no frame rate is promised.

### Goals to aim at (proposals, not limits)

The project direction says no permanent limits without representative measurements. These are for discussion after stage 0:

| | Main computer, High | i7-8700K, 2080 Super | Surface Laptop 5 |
| --- | --- | --- | --- |
| Usual match | 200 FPS or more | 100 | 60 at Low |
| Largest battle, average | 120 | 60 | 30 |
| Largest battle, slowest 1% | 80 | 45 | 25 |

## 13. What was not examined

- The two other computers, other browsers, and graphics cards from AMD or Intel.
- Power use, which was measured before for another version.
- The share of single causes in the look-ups of R2, and what the long frames of R6 contain.
- A complete list of every quality-dependent difference that could be unfair.
- The detailed crew was read, not measured again; its thread measures it itself.
- One timing run overlapped with another job on the computer. It was thrown away and repeated.

## 14. Repeating it

`tools/assess/whatif.mjs` was written for this audit. It uses the scenes and hidden browser of `npm run perf`, needs a real graphics card, and changes nothing in the game.

| Question | Command |
| --- | --- |
| What does leaving a part out save? | `node tools/assess/whatif.mjs --only carrier,fleet` |
| Would anybody see that it is gone? | `--differ` |
| How does the processor's time divide? | `--split`, and by function `--profile` |
| What is sent to the card in each frame? | `--sends` |
| Which materials look up their program again? | `--again` |
| What makes garbage? | `--garbage` |
| What does smoothing of edges cost? | `--plain` |

## 15. Results of stage 1

31 December 2026, branch `feature/performance-stage-1`, pull request 153. Before: `main` at `7e1897d`. After: `72cdbf3`, which is the same `main` plus stage 1. Ryzen 7 9800X3D, RTX 5070 Ti (driver 621.47), 32 GB, Windows 11, hidden Chrome 159 without a frame limit, 3440 × 1440, High. Both versions ran in turns in one session. The detailed crew (pull request 130) is in neither.

### The fullest match, six runs each

| Measured, middle of the runs | Before | After |
| --- | --- | --- |
| Average FPS | 146 | **183** |
| Slowest 1%, FPS | 68 | **113** |
| Frame, middle / slowest 1% begins at | 6.5 / 11.9 ms | 5.4 / 7.0 ms |
| Longest frame (all runs) | 32.2 ms (17.8 to 40.5) | 18.5 ms (17.4 to 25.4) |
| Frames over 16.67 ms in each run | 9, 12, 4, 4, 5, 8 | 1, 1, 1, 1, 1, 2 |
| Frames over 33.33 ms in each run | 1, 1, 1, 0, 0, 0 | none |
| Longest time below 60 FPS | 41 ms (up to 90) | 18.5 ms (up to 25) |
| Processor / card, average | 5.85 / 5.51 ms | 4.48 / 4.16 ms |
| Garbage | 319 MB/s | 207 MB/s |
| Script memory in use | 871 MB | 659 MB |
| Draw calls (counted) | 1,105 | 715 |
| Triangles (counted) | 9.3 million | 8.6 million |
| Program look-ups in a frame (counted) | 50 | 0 |
| New programs in play (counted) | 0 | 0 |
| Graphics memory (estimated) | 1,503 MB | 1,503 MB |

**The goal of 60 FPS is not proven yet:** one frame of 17 to 19 ms remains in every run, and one run had a frame of 25 ms. The slowest 0.1% is not given for this scene: a run is too short to say it reliably.

### Other views, three runs each

| Average FPS (slowest 1%) | Before | After | Draw calls |
| --- | --- | --- | --- |
| Usual match | 405 (239) | 439 (266) | 224 → 217 |
| Largest fleet | 101 (84) | 116 (98) | 1,983 → 1,439 |
| Carrier group from the air | 159 (122) | 174 (127) | 1,018 → 866 |
| Carrier, superstructure | 172 (121) | 184 (121) | 793 → 672 |
| Carrier, on deck | 216 (150) | 220 (156) | 456 → 440 |
| Seven ships close by | 227 (160) | 245 (188) | 734 → 611 |
| Towards a ship and away | 316 (220) | 431 (273) | 397 → 266 |
| The same ships at 2 km | 291 (209) | 413 (274) | 452 → 261 |
| Open sea | 321 (255) | 451 (304) | 211 → 155 |
| Flying a jet | 422 (231) | 446 (270) | 168 → 133 |
| Six burning destroyers | 196 (168) | 224 (178) | 830 → 663 |
| Seven ships sink | 192 (127) | 216 (147) | 658 → 535 |
| Just under the surface | 501 (329) | 502 (326) | 178 → 178 |
| Over the sea floor | 577 (360) | 583 (377) | 115 → 115 |

None of these views had a frame over 16.67 ms in the middle run, before or after. The largest fleet had single ones of 17 to 19 ms in later runs, with and without the last change. Loading is unchanged (eight runs: menu 15.1 and 15.0 s from an empty browser, first match 0.73 and 0.74 s). What stays behind after matches and guide pages is the same as in `main`.

### What each change brought

Each compared with the version just before it, three runs each. Differences below about 2% mean nothing.

| Change | Fullest match, FPS | Largest fleet, FPS | Carrier group, FPS | What it saves in the fullest match |
| --- | --- | --- | --- | --- |
| R2: programs looked up once | 145 → 154 | 103 → 112 | 162 → 173 | 0.49 ms processor |
| R1: small parts left out | 154 → 165 | 110 → 118 | 171 → 176 | 0.44 ms processor, 0.32 ms card |
| R4 and R8: sea floor, display | 166 → 170 | 116 → 118 | 173 → 177 | 0.12 ms processor, 0.91 ms card |
| Dented hulls (from R6) | 169 → 179 | 118 → 119 | 176 → 175 | 0.28 ms processor; a third of the garbage; slowest 1% from 72 to 103 FPS |

### The slow frames of the fullest match

| When | What | From | State |
| --- | --- | --- | --- |
| All through the match | A dented submarine worked out its whole skin and its rooms again with every message, 20 times a second, 6.4 MB each time | Game | **Repaired.** Frames over 8.33 ms: from about 390 a run to about 20 |
| Second 15 | The warning light for flooding blinks for the first time, and Chrome puts together a program of its own for drawing it. It took 22 ms, now 11 | Browser. The test makes it look worse: it starts with an empty browser every time and waits for the card. With a kept browser profile it came in the first of four runs only | Mostly gone. Can still happen once on a new computer |
| Second 9.6 | A missile wrecks a ship: 84 shapes and 252 buffers are made in one frame | Game | Below 16.67 ms with stage 2 (section 16) |
| Second 9.9 | A new wave works out where it meets land (8.5 ms); scars are fitted to a hull (4 ms) | Game | Below 16.67 ms here. Stage 2, for slower computers |

Building programs, sending textures and unpacking messages were not the cause. Memory clean-ups lengthen frames by less than 1 ms on average; single large ones of 3 to 14 ms were seen in the largest fleet, once with a frame of 16.9 ms.

### Does it look the same?

- One version with and without everything that is left out, at the very same moment: 189 moments, among them approaching and leaving a destroyer, zoomed in and out, jets, and a spectator 900 m up. At most 0.006% of the points differ visibly.
- Against `main`: the differences are as large as between two runs of `main` (smoke, spray and the places of the crew are random).
- Not checked: other graphics cards and browsers.

## 16. Results of stage 2, first part: long single frames

31 December 2026, pull request 156, compared with `main` at `d0851b6` (after the carrier work of pull request 150). Measured, four runs of each version in turns.

| Scene | Longest frame in each run on main, ms | With stage 2, ms | Slowest 0.1%, FPS |
| --- | --- | --- | --- |
| Fullest match | 18.0, 21.0, 19.0, 21.3 | 13.4, 13.0, 12.7, 13.4 | 66 → 88 |
| Missile strike | 54.4, 57.0, 54.7, 54.9 | 12.2, 12.9, 11.8, 12.2 | 51 → 94 |
| Blasts under water | 16.0, 16.2, 11.9, 13.8 | 8.3, 8.5, 8.6, 9.5 | 89 → 116 |
| Landings on two carriers | 10.3, 8.8, 6.9, 10.3 | 6.2, 7.0, 11.6, 6.9 | 134 → 150 |
| Large fleet | 10.6, 11.0, 11.9, 11.9 | 10.7, 11.2, 21.9, 10.9 | 87 → 66 |
| Carrier from the air | 11.2, 11.7, 12.1, 11.7 | 21.2, 21.3, 11.4, 11.1 | 86 → 66 |

Average speed, processor time and card time are the same in all six within the spread. The three single frames of 21 to 22 ms in the last two rows came at a different moment each time. Eight more runs of the carrier with each version had none above 14.6 ms, and `main` had shown such frames in earlier sessions. **Their cause is open.**

What it was:

| Where | Cause | Repair |
| --- | --- | --- |
| Missile strike | The skin of a damaged submarine worked out again for its wreck and every piece | Equal damage shares one skin |
| Fullest match, second 15.7 | The first open hatch of a dented submarine: the inside of its tube is cut into finer pieces, 13 ms | Once for each kind of tube, under the loading screen |
| Every hit on a submarine | Skin and rooms rebuilt in the same frame | The rooms follow one frame later |
| First wave at a coast | The shores of the map looked for in that frame, about 15 ms | Looked for when the map is loaded |

### Open after this

- The carrier work of pull request 150 keeps more aircraft on deck. Measured, three runs: deck view 212 → 171 FPS, processor time 3.8 → 4.8 ms a frame. Most of the extra draw calls were removed (813 → 568, before 530).
- For the polish pass: the insides of open weapon bays do not get their darker shading, because `jetview.js` (`sheltered`) looks for a material called `bay` and the model has `bay.001`. Switching it on changes the look.
- The landing test with two real computers, and the test on the two other computers (section 11).

## 17. Results of stage 2, second part: every frame

31 December 2026, pull request 157, compared with pull request 156 (`c51c3f5`) on which it builds. Measured, four runs of each version in turns.

| Scene | Average FPS | Processor, ms a frame | Slowest 1%, FPS | Slowest 0.1%, FPS |
| --- | --- | --- | --- | --- |
| Large fleet | 116 → 141 | 7.48 → 6.00 | 99 → 106 | 90 → 71 |
| Flight deck | 166 → 199 | 4.99 → 4.06 | 126 → 139 | 91 → 84 |
| Carrier from the air | 149 → 169 | 5.67 → 4.92 | 109 → 115 | 79 → 81 |
| Fullest match | 199 → 231 | 4.07 → 3.40 | 134 → 149 | 87 → 90 |
| Many ships sinking | 212 → 232 | 3.79 → 3.37 | 143 → 154 | 103 → 106 |
| Missile strike | 210 → 216 | 3.25 → 2.72 | 126 → 134 | 88 → 90 |

Frames over 16.67 ms, in 24 runs each: five before (16.9 to 18.9 ms), four after (17.3 to 19.4 ms). Each is a single frame at another moment. **Their cause is open.**

- R7: places are worked out only for parts that are shown and have moved (0.61 → 0.23 ms in the fleet).
- R3: wakes are laid out only where they can be seen, bow waves far off less often (1.9 → 0.6 ms in the fleet, one profile each).
- R5: about 1,230 → 890 KB of garbage a frame in the fullest match (one profile each). Snapshots and the look-ups of three.js make most of what is left.

Correction to section 16's leak check: about 3 shapes a round stay on the card in the carrier test and 4 in the guide, on `main` too. They are figures of the present crews that are not cleared away. Pull request 130 replaces these crews and should be checked for it.

## 18. The 0.1% lows measured again

1 January 2027. Main with pull request 156 (`74c32d7`) and pull request 157 in turns, twelve runs each. Both are live (main `67697cf`).

| Scene | Average FPS | Slowest 1%, FPS | Slowest 0.1%, FPS (median of the runs) |
| --- | --- | --- | --- |
| Large fleet, second scene | 116 → 142 | 93 → 115 | 84 → 112 |
| Flight deck, first scene | 170 → 201 | 134 → 151 | 121 → 132 |
| Carrier from the air, third scene | 151 → 171 | 108 → 118 | 79 → 80 |
| Large fleet, first scene | 115 → 143 | 91 → 97 | 80 → 82 |

The worse values of section 17 did not come back. When the fleet was the first scene, slower frames gathered just after the measuring began, in 6 of 12 runs with pull request 157 and in none without. Recorded from the first frame on (ten runs each), **every version has about 0.2 s of slower frames within the first second or so of a battle.** In the first 1.5 s, all ten runs together, 42 frames were over 16.67 ms before and 13 after. The likely cause is that the browser translates the code while it runs for the first time; this isn't proven.

For later comparisons: four runs are too few for the slowest 0.1%, take twelve, and play another scene first.

## 19. The remaining single slow frames: what the recordings show

**Corrected by section 20:** memory clean-ups are only part of it, and the plan at the end of this section was not followed.

1 January 2027. Evaluated from the 204 recorded scenes of sections 17 and 18 (main with pull request 156, and pull request 157 with one later trial of it, about 2,600 s of play). No new runs. Frames over 16.67 ms: 23.

| Kind | Frames over 16.67 ms | What is known |
| --- | --- | --- |
| A full memory clean-up | 14 | The script memory falls by 50 to 190 MB in or next to that frame. All 48 such moments were looked at: the frame usually takes 14 to 16 ms, at most 25. It comes about once a minute |
| The first second of a battle, and the moment just after it | 7 | Section 18 |
| Short groups of slower frames in the fleet, later on | 2 | Cause open. On both versions, at another moment each time |

Besides these, the carrier scene has one frame of about 14 ms at second 21.23 in many runs, always at the same place. It can be looked up.

What follows from it: a full clean-up takes longer the more memory is in use, and about 550 MB stay in use. Ways to try, in this order: see with the browser's own trace that the clean-up itself takes the time, find out what the 550 MB are, then let go of copies of shapes that the card already has. How much that brings is not known yet.

## 20. The remaining single slow frames: causes found

2 January 2027, 3440 × 1440, High, measured with the browser's own traces.

**A full memory clean-up** takes 3 to 6 ms in most runs, and up to 11 ms after several battles. It adds to a slow frame but is rarely all of it. About 80 MB of the memory in use are objects the clean-up has to look through. The other 500 MB are plain blocks of numbers, which it doesn't look through. Letting go of them would therefore not help much, so the plan in section 19 is dropped.

**Two parts of the HUD held up the picture.** The browser draws the HUD and the 3D picture in the same process, one after the other.

| Cause | Before | After the repair |
| --- | --- | --- |
| The hull bar first drops below full. Its filled part was cut off by the rounded frame, and for that the browser builds a drawing program of its own | One frame of 50 to 407 ms, 5 of 5 runs | Longest frame 11 to 17 ms, 5 of 5 runs |
| The flooding symbol begins to blink, and the browser gives it a layer of its own at that moment | One frame of about 14 ms with the carrier, 8 of 8 runs | Gone, 8 of 8 runs |

The browser keeps such programs between visits, but not reliably: with the same profile the hull bar took 140 and 126 ms on the first visit, 0.2 ms on the second, and 118 and 39 ms on the third.

**Groups of 13 to 17 ms frames about 11 seconds into the fleet scene are a fault of the measurement.** A newly started Chrome puts off jobs of its own (app icons, databases, its update service) and then does them all at once. In 7 traced runs the groups came in exactly the 4 runs in which those jobs fell into the scene. Every benchmark starts a new browser, so this can also worsen 0.1% lows in other scenes.

**The crews of pull request 130**, 8 runs each in the same order of scenes: flight deck 201 to 186 FPS on average, carrier from the air 172 to 166, fleet 142 to 136. Frames over 16.67 ms in all three together: 2 before, 1 after.

**At the start of a battle** the browser builds about 26 more drawing programs for the HUD, about 250 ms of work in all. That may be part of the slow first moment in section 18. It hasn't been tested.

**Both HUD repairs against main `d78656b`**, eight runs each in turns, slowest 0.1% as the median of the runs: nuclear strike 32 to 92 FPS, carrier from the air 81 to 101, flight deck 114 to 120, fleet 67 to 68. Frames over 16.67 ms in the nuclear strike, all runs together: 8 to 1. Averages are unchanged.
