# The proposed 130 m submarine: grey model and walk

Development only. Nothing here is in the public game, and today's submarine is unchanged. The size and the layout are proposals until the owner approves them.

**Verdict.** 130 × 12.8 m works, on condition that the layout below is kept. Everything the submarine has today fits inside with room to walk, and first person works well enough to go on. Three changes to the first sketch were needed, and three things should be settled before anybody models it properly (last section).

## Looking at it

| What | How |
| --- | --- |
| Walk through it | double click `walk.cmd`, or `npm run walk`, then click. [Instructions and all keys](submarine-walkthrough.md) |
| The two layouts | N in the walk, or `Boat` in the viewer. What they are for: [layout review](submarine-layout-review.md) |
| Grey model, cutaways, measurements | `npm run inspect`, model `blockout`. Settings: proposed, today's, the closer layout, or two side by side; outer hull and pressure hull shown, see-through or hidden; decks one by one; cuts from the side, above, bow and stern; one room or one system; people, measurements, reachable floor, clashes, names |
| The same from a program | `node .claude/skills/visual-design-and-quality/scripts/look.mjs --model blockout --shots right --params "ortho=1&set=x:0"` |
| Clips and pictures of the walk | `node tools/boat/film.mjs <folder> [walk closer moving station trials] [--stills]` |
| Speed on a real graphics card | `node tools/boat/bench.mjs --layout 2` (3440 × 1440; it stops if the picture is drawn in another size) |
| Checks | `node --test test/submarine-prototype.test.js` |

## The parts

- `src/dev/boats/proposed.js` describes the boat in the same form as the game's own `src/boats/multipurpose.js`: 200 parts, 3 decks, 7 rooms, 9 doors, 7 ladders, 14 places to work. Model, walk and tests all read it. Move a desk there and it moves everywhere.
- `src/dev/boats/closer.js` is the second layout: the same boat, other furniture. `dressing.js` adds pipes, ducts, cables and cabinets by rule, only where nobody can bump into them.
- `src/dev/boats/fit.js` checks it: what overlaps, what sticks out, where somebody of a given height can stand and get to. No graphics.
- `src/dev/boats/shapes.js` draws it. `people.bin` has 15 grey people of 1.66, 1.79 and 1.92 m, baked from the crew of pull request 130.
- `src/dev/walk`: `mover.js` is the person (no graphics, tested in Node), `motion.js` the boat, `inside.js` the rooms, `outside.js` the sea, `screens.js` the consoles.

## Does it fit

Checked by program on every part, and by eye in pictures.

| | Today, 110 × 11.2 m | Proposed, 130 × 12.8 m |
| --- | --- | --- |
| Volume inside the pressure hull | 6,170 m³ | 10,890 m³ |
| Parts that overlap | none | none |
| Parts that stick out of the pressure hull | desks, by 0.29 m | only weapons, sensors and the shaft, as they should |
| Parts that go through a bulkhead or a deck | torpedo tubes, SeaScan tube, periscopes, buoy | only the sonar arrays, outside the pressure hull. Missile tubes pass through the decks, as in real boats |
| Floor that can be reached from the control room | 76 m², one deck, no ladder | about 950 m², every room and deck |

People of all three heights get to all 14 places to work, over all 7 ladders. The narrowest way is 0.8 m, beside bunks and machines; on the upper deck it is 0.9 m or more. Doors are 0.95 m wide with their top 2.02 m above the deck and a sill of 0.12 m, so nobody has to duck, and it still feels tight. In the control room there is 2.65 m of height in the middle and 2.17 m over the seats. The shortest person sees across the command table and the helm standing, and the desk screens are at eye height sitting.

Changed on the way, because people or machines did not fit:

1. The control desks moved inwards and stand 1.32 m clear of the command table.
2. The upper deck stops in front of the engine room and has no side ways in the missile room: the round hull leaves too little height there. The way aft goes along the middle, between the silos.
3. Cabins became narrower, the bulkhead between command and silos moved 0.6 m forward, the radio buoy went into the sail, the decoys into the casing.

**The seven rooms are right.** Separate auxiliary machinery gives pumps, batteries and air a place that can be lost on its own. A watertight door closes every way between two rooms.

## Does first person work

Tried with a boat that moves as fast, turns as hard and dives as the one in the game (17 m/s, 6 degrees a second), 25 degrees bow down, a near blast, the surface and 7.8 km from the middle of the map.

- **Walking while the boat moves** is steady. The person's place is kept in the boat's own metres, so the boat's movement never enters it: the test gets the same position to the last digit in the middle and at the edge of the largest map. Nobody ended up inside a wall in 9 minutes of random walking while the boat turned, dived and shook.
- **The camera** stays upright as a body would while the deck leans. K fixes it to the deck. Which one is nicer to play is a matter of taste for the owner, and so is the height of the view.
- **Rooms drawn separately from the sea** is still the right way. The sea is drawn first and the rooms over it, with only the place and attitude of the boat in common. A hole in the hull shows the sea, the top of the sail works, and going outside throws all rooms away.
- **Screens and the command table** show live contents. The table is the game's own map, drawn by the game's own code, and a click on it steers the boat.
- **Doors** hide what is behind them, which is what keeps it cheap.
- **Water** in one room stays level while the boat leans, slows walking and closes over the head. It is a level that one sets by hand, not flooding.

**Limits.** No arms, body, footsteps or sounds. People at their desks do not move. One person only, no network: others aboard need their place sent in the boat's metres, which the test shows is enough. The hole shows open sea and not the machinery and tanks between the two hulls. Light does not come in from outside. Outside, the boat passes through islands, because only movement was tried. Not measured on a real graphics card, and nobody has yet walked it with a mouse on a real screen.

## What it costs

Counted in the cloud, so no frame rates.

| | Counted in the prototype |
| --- | --- |
| Public game | not a byte: no file of the game mentions it, and the built game is the same size |
| Standing in the control room, doors shut | 12 draws, 147,000 triangles, most of them the crew |
| Same, every door open | 33 draws, 275,000 triangles |
| Rooms kept ready | the one you are in and its neighbours, 13 to 57 MB of shapes. Outside: 0 |
| Inside to outside and back, 8 times | the same number of shapes and shaders each time, nothing left behind |
| Making one room | up to 0.16 s in the cloud, all at once. Seen as a hitch, so the real one has to make rooms ahead of time or in small pieces |

Expected for finished rooms, **an estimate and not measured**: 60 to 120 draws and 0.6 to 1 million triangles for what can be seen, 150 to 300 MB of graphics memory with textures for three rooms. Players outside pay nothing, because other boats never have rooms. The crew needs lighter bodies for people farther away than a few metres.

## What the larger size does to play

The rules were run with the proposed description in place of today's (a copy, not in the game). They ran unchanged: every weapon, hatch and rule found its place. Only the three tests that state today's size fail.

| | Measured, today against proposed |
| --- | --- |
| Room above the sea floor, all 12 maps at 30, 80 and 150 m | at most 1.3 of 100 places less. Worst: small Trenches at 150 m, 75.7 against 74.4 |
| Full turn at full speed without touching | at most 0.9 of 100 places less. The turning circle itself does not depend on length |
| Homing torpedo at a dodging boat, 950 to 1,700 m, no decoys | 299 against 297 hits of 300. No difference |
| Needle torpedo aimed up to 80 m wrong, 700 m | **Corrected.** 49.3 against 57.6 % hits of 1,200 shots each: the longer boat is hit *more* often. An earlier version of this table had the two numbers the wrong way round. See below |

**The Needle, looked into.** The same 1,200 shots, with the same mistakes in aiming, were fired at both boats, and with only one thing changed at a time (rules only, a copy outside the game):

| Changed | Hits | Shots that hit now and missed before |
| --- | --- | --- |
| nothing, today's boat | 49.3 % | |
| only the hull of the target | 56.7 % | 88, and none the other way |
| only the places of the tubes | 49.8 % | 7, and 1 the other way |
| both, the proposed boat | 57.6 % | 99, and none the other way |

At 400 m it is 57.0 against 63.2 %, at 1,200 m 43.5 against 49.3 % (600 shots each). So it is repeatable, it comes from the hull, and it is as large as the hull is longer (130 / 110 = 1.18, and 57.6 / 49.3 = 1.17). Well aimed shots hit both boats every time up to 700 m. **One sum depends on the old size:** `needleTime` in `src/sim/constants.js` takes for granted that the tubes sit 45 m in front of the middle. With the new boat the needle arrives 0.1 s early, which is 1 to 2 m of a moving target and nothing one can see in the hits. It belongs in the description when the boat changes, not before. No weapon was changed, and none should be for this.

From the numbers, without a test: the boat is 18 % longer and has 35 % more side, so guns, rockets and near blasts find it a little more easily, and a mine reaches it from 10 m further. Damage is worked out from distance to the hull and does not know its size. Two boats begin at least 1,500 m apart on the usual map, far more than either length.

**Written for 110 m, to change with the boat and not before:** the outer camera stands 135 m off (about 160 m frames the new boat the same way); the sonar shadow (`HULL` in `view/sonar.js`) and the reflection on the sea (`stage.js`) have their own lengths; the missile panel (`ui/deck.js`) is a drawing of today's boat; the skin shader, the breaking up and the Blender scripts know today's shape. The naval port has to be planned for 130 m plus room to turn.

**Recommended:** keep speed, turning and hull health as they are, move the camera back, let the needle's aim read where the tubes are, and play a few matches before touching any balance. Nothing of this has been changed.

## The foundations under it

- **One answer to "may I fire?"** (#143). `src/sim/orders.js` answers for keys, map, Strike Plan, automatic fire, computer captains, rearming and the network, with a reason. A destroyed hatch, silo or tube stays destroyed for the match, for players and computer boats alike: `src/sim/losses.js`. 48 recorded fights with nothing destroyed come out number for number as before.
- **One description of today's submarine** (#144). `src/boats/multipurpose.js` says how big it is and where everything sits. The rules, the picture and the tools read it. Fights come out the same number for number, and pictures of the boat are the same to the pixel.
- **Still with numbers of their own:** the Blender scripts, the skin shader, the furniture of today's interior, and the drawing in the missile panel. They only matter when the new boat is modelled.

## Will it hold later

- **Damage and flooding:** pressure hull, outer hull, tanks, rooms, doors and every machine are separate things with a place, which is what the damage design needs. Holes are cut with a sphere in the shader, the same way for a wall seen from inside and from outside.
- **More kinds of submarine:** another description file. The checks, the model and the walk take any.
- **Several people in one boat:** possible as it is. Places are sent in the boat's metres.
- **Not ready:** water that runs from room to room, bent decks and frames, and people who carry things through doors were not tried.

## Before proper modelling

The owner is provisionally happy with 130 × 12.8 m, three decks and seven rooms (31 December 2026), and wants to walk through before anything is final. **No detailed modelling before that.**

1. The owner walks through both layouts ([how](submarine-walkthrough.md)) and answers the six questions of the [layout review](submarine-layout-review.md).
2. Meanwhile height of view, walking speed (1.35 m/s, 2.7 hurrying), leaning camera, and speed are judged on the real computer.
3. Then one finished room, the control room, as the measure for looks and cost, before the other six.

Known and left alone: chairs are plain blocks, the women's bodies of the crew are not in the grey people, 0.7 m² behind the switchboards in the engine room cannot be reached.
