# The new submarine: stages, decisions, progress

The owner chose layout 2 (130 x 12.8 m, three decks, seven compartments) and commissioned the new submarine on 31 December 2026. It is built on the branch `feature/new-submarine`. **Today's submarine stays in the public game until the owner says otherwise**: everything here is loaded only in development builds, and only with the word `nextboat` in the address. The earlier grey prototype (`npm run walk`, `src/dev/walk`) is kept for comparison.

**What comes next:** [submarine-requirements.md](submarine-requirements.md), everything the owner asked for on 2 January 2027 with its state, and [submarine-shared.md](submarine-shared.md), what all workstreams share and which files belong to whom. Read both before working on it. Small leftovers for the last polish pass: [submarine-polish-backlog.md](submarine-polish-backlog.md).

## Try it

`npm run dev`, then open `/?nextboat`, start a match and press **Y**.

| Where | Keys |
|---|---|
| Anywhere aboard | Mouse to look, W A S D to walk, E for doors, ladders and seats, right mouse button for a closer look, L for white, night and emergency light, Y for outside and back |
| Helm | The game's own keys: W S speed, A D rudder, Space and C depth |
| Map table | Point and click: choose a contact, plot a course the helmsman follows, set marks and strikes, wheel zooms |
| Torpedoes, missiles, defence, sonar | T and X choose a target, then the game's own key of that weapon |
| A crew of two to four | `docs/crew-stations.md`: who does what, keys, and how to come aboard from another window or computer |

## One description

`src/dev/boats/next.js` is the only place that says what is where: hull, rooms, decks, doors, ladders, tanks, masts and 297 pieces of equipment with their box, room and the system of the game they belong to. The finished hull and room, the grey rooms, walking, stations and the tests all read it. `test/new-submarine.test.js` guards it: every weapon and system of today's rules has a place, nothing overlaps, every station is reached by people of 1.66, 1.79 and 1.92 m.

## Stages

| Stage | What | State |
|---|---|---|
| A | Physical foundation: description, places of all systems, walkability | Done |
| B | Finished exterior with 60 moving doors and hatches; finished control room, light, crew at their stations | Approved for continued development on 1 January 2027; one more independent review before it is final |
| C | Helm, table, weapons and sonar stations in a real match; inside and outside; first shared control | Stations for crews of one to four, orders and an AI crew done (`docs/crew-stations.md`), to be tried by people |
| D | The other rooms finished: torpedo room, missile rooms, mess, cabins, machinery, reactor, engines | All rooms finished in a first version; seen together and corrected |
| E | Damage, flooding, pressure, repair teams | Ordered on 2 January 2027. One compartment (forward missile room) is playable: Shift + ` hits it in a match alone, ` opens the blueprint. Every compartment floods and shows its real rooms through a large hole. Seen in pictures: broken machines, casualties, pressure damage, lost boats that go on by themselves, real rooms in broken halves, the sea through open hatches; Matt has not judged them yet. The owner rejected that look on 2 January 2027. The forward missile room is the reworked example: one torn shape for hull, insulation, cabinets and wiring (`damage/tear.js`, `rend.js`), and a repair whose parts are carried in, lifted, pushed home and braced by the team (`patch.js`, `carry.js`). It has been shown to the owner; **no other room gets it before the owner's answer**. Next after that: the other rooms, boats breaking apart, the port. Pictures: `WRECKS=holes,torn,lost,pressed,crushed,dive node tools/boat/aboard.mjs tools/boat/wrecks.mjs <folder> --size 1600x900 --warm` |
| F | Several players over the network, crews in the lobby | Crews of one to four work (`docs/crew-stations.md`), also handing over command; to be tried by people |
| Release | Replaces today's submarine | Only after the owner's approval. Needs hit shapes, map icons and port panel, guide, balance, budgets |

### What each stage still needs

- **B**: a finished lobby behind the control room; reflection of people in the glass is not drawn.
- **C**: the periscope picture on its screen; more for engineering to do (needs stage E); a gamepad.
- **D**: for every room the same way of working as for the control room (`tools/boat/model/README.md`), only what is seen through open doors and ladder openings is drawn (`src/dev/aboard/zones.js`, `rooms.js`).
- **E**: the parts know their system already; add how each is hurt, flooded, isolated and mended.
- **F**: the captain's page carries the crew (`share.js`), also between computers (the line works, a whole match that way has not been played). When that page goes, the next in command takes over, with the whole match if it ran there.

## Pictures, film and drawings

| What | Command |
|---|---|
| The room, any view, light or posture | `node tools/boat/model/look.mjs <folder> [views] --crew --light night` |
| The hull in the sea | `look.mjs sub --address nextboat` of the visual skill |
| Speed of the control room, going inside and out (graphics card) | `node tools/boat/speed.mjs`; the hull at sea: `npm run perf -- render --scene open-sea --address nextboat`, today's with `--address none` |
| A walk through the control room (78 s) | `node tools/boat/tour.mjs <file.mp4>` |
| Every weapon leaving the boat, at normal speed and slowly, out of a real recorded match; the boat in the sea from 14 places (`--list`) | `node tools/boat/deploy.mjs <folder> [names] [--stills 4] [--size 1920x1080]` (films need ffmpeg and a graphics card) |
| The outside as somebody sees it who walks on deck, in the sail or on the bridge, with hatches open; also a place inside with a lower hatch shut, half open or open | `EYE="name=x,z,yaw,pitch …" OPEN=fore,sail node tools/boat/aboard.mjs tools/boat/eye.mjs <folder>` (its head says the rest) |
| Does a weapon pass through anything on its way out (`--track`: where it is, moment by moment); each launch from two more places | `node tools/boat/deploy.mjs <folder> --check`, `--angles` |
| Does a lower hatch touch anything in its room | `node tools/boat/swing.mjs` |
| A film through all finished rooms (rooms not there yet are left out) | `node tools/boat/rounds.mjs <file.mp4>`, `--stills` for one picture of each shot |
| A finished room while it is made | `node tools/boat/model/look.mjs <folder> --room torpedo.3` |
| Any place aboard, with what it costs; a tube being loaded | `node tools/boat/inside.mjs <folder> name=x,y,z,yaw,pitch --open all --tube 0:12` |
| The boat cut open | `node tools/boat/cutaway.mjs <folder>` |
| Decks and the place of every system | `node tools/boat/plans.mjs <folder>` |
| A folder for a private trial page | `node tools/boat/site.mjs <folder>` |

## Measured so far

**2 January 2027, commit `6ae1ede`** (everything joined: flooding, walking crew, deck, cameras). Same computer and setting. Frames a second:

| Scene | Everything on | Without the crew | Without the displays |
|---|---|---|---|
| Control room, towards the helm | 360 to 384 | 701 | 562 |
| Control room, looking aft | 184 to 193 | 493 | 322 |
| Forward missile room | 442 to 563 | 862 | 774 |
| Mess | 340 to 384 | 845 | 538 |
| Engine room | 449 to 541 | 874 | 780 |

- The same matches from outside 487; reactor 589, berths 335, torpedo room 532. Camera pictures 489 with both on, 536 off. Hurt: 341 at the hit, 278 close to the hole, 514 beside the jet, 366 on the flooded deck.
- **Open sea after the repairs of pull request 185 (`d3ce14a`): 427 against 466 with the boat of today, 0.19 ms more a picture instead of 0.37.** Left: the hull 0.09, see-through things (mostly the foam at the bow) 0.07. The mirror picture is no longer behind.
- After pull request 183: a torn end 220 to 243, an implosion 251 to 276 frames a second (`d3ce14a`), one picture of 17.5 ms in nine runs, none longer. 286 programs from start to end. The first weapon door costs no slow picture. An aircraft that appears costs one of about 20 ms; not compared with the boat of today.
- Before them: open sea (`8205998`, three repeats): 391 against 457 with the boat of today, 0.37 ms more a picture. By parts: the coat of the hull about 0.15 ms (two thirds of it goes with the number of points, estimated), the foam at the bow 0.08 (19,776 triangles against 1,584), the hull drawn again in the mirror picture 0.06. Ruled out: sea, sea floor, shadow map.
- Hurt boat 224 to 844, lost boats 153 to 358 frames a second (`8205998`). Pull requests 182 and 183 cost nothing that stands out from the spread between matches. 287 programs from start to end in every scene. The first look at a torn end had one picture of 19 to 44 ms; repaired since.
- Up to five pictures of a run took 17 to 36 ms, each time a room arrived. Since `afcbd7d` rooms go to the card in pieces and the chart on the table is drawn in strips: in eleven scenes 14 such pictures instead of 93, and every average rose, for example the control room towards the helm 475, looking aft 311, forward missile room 763, mess 521, engine room 738, walking aft 657. Hurt: 443 at the hit, 301 close to the hole, 741 on the flooded deck. On deck before the sail 346.
- Going inside for the first time: 27 to 43 ms, once 96 ms with 72 ms of the page's own work (cause not known), no shader program built (`a846107`; it was 104 to 125 with one program too many).
- The computer changed its session and got a driver at 06:27 Sydney; single freezes of 0.2 to 1.4 s since then are not counted here.

**2 January 2027, commit `108e6d8`** (every room finished, people aboard; before flooding, the walking crew, the deck and the cameras were joined). The same computer, 3440 × 1440, High, nothing else running:

| Scene | New submarine | Today's submarine |
|---|---|---|
| Rooms, usual match, average of each room | 278 to 662 fps | does not exist |
| Rooms, large battle outside | 269 to 470 | does not exist |
| Slowest room: control room facing aft | 278, in the battle 269; 1% low 51 and 46, slowest picture 31 ms | does not exist |
| Mess and galley | 292, in the battle 280 | does not exist |
| The same matches seen from outside | 439, in the battle 371 | not measured |
| Open sea | 385 | 454 |
| Just under the surface | 458 | 509 |
| A usual battle | 242 | 251 |
| The fullest match | 239 | 227 |
| The largest fleet | 140 | 137 |

- Going inside for the first time 56 ms, later about 4 ms. Graphics card at most 4.8 GB in all programs together. No shader program built in play.
- **Repaired after it, to be timed again:** one picture of about half a second when the displays of a large room were first sent to the card (now one by one, in pieces); a light picture of every room stayed in memory (seen gone in the browser: 73 textures after the first and the second round); the coat of the hull works out its grain only where it can be seen (the open sea is 15 % slower than with today's boat).
- **Not measured yet:** night and emergency light, other qualities, several players, an hour of play, camera displays, the walking crew, the deck.
- Graphics memory, counted on 2 January at 81f6327, High, walking through all 19 rooms: outside 1,635 MB, control room 1,660, mess 1,843, most in the cabins with 14 rooms 1,915 (before: 1,713, 1,751, 2,052 and 2,137). About 1,100 MB of it are pictures, most of them the game's. With the packed paints and model files of pull requests 193 and 194: control room 1,417, mess 1,628, cabins 1,699. With the sea animals of 202 as well: 1,288, 1,463 and 1,535, below the goal of 1,600 MB.
- **Long stops (2 January, `tools/boat/stops.mjs --record`, a browser that had never drawn the boat):** start of a match 7.7 s in one piece before, now 0.8 to 1.3 s as the longest, with the boat there after 5 to 9 s; first look towards a mirror 296 ms before, about 20 now; a boat that breaks or implodes 30 and 58 before, at most 20 now in most runs; change of light 138 before, none seen now. Left: about 25 ms the first time inside and the first time outside again. Programs are asked for ahead (`ready()` in `aboard.js`), but the graphics driver builds the last part only for a real drawing, so whatever is to be ready has to be drawn once, and into the same kind of picture.
- Files, counted on 2 January: the submarine 42.1 MB, none of it in the public build; the public game 47.4 of 48 MB allowed; together 89.5 MB. First load of a visitor of the public game: 48.6 MB in 55 files. On the card, from the files as they are: 451 MB the submarine, 1,076 MB the game, 1,527 MB together (packed while playing, and never all rooms at once). The owner decided on 2 January that the unpublished submarine is counted by itself and the sum stays in every report: `npm run perf -- assets` gives `unpublished/*` and `together/*`. It has to fit before the release.

31 December 2026, commit `a1e448b`, 3440 × 1440 really drawn, High, GeForce RTX 5070 Ti, Ryzen 7 9800X3D, nothing else running. Middle or mean of the runs:

| Scene | Today's submarine | New submarine |
|---|---|---|
| Open sea | 452 fps | 462 fps |
| Just under the surface | 502 | 503 |
| A typical battle | 429 | 418 |
| Control room, 13 people, match running | does not exist | 439 to 601, 1% low 174 to 203, slowest picture 12 ms |

- **Repaired and measured again (`de8787b`):** the warm-up behind the loading screen stopped halfway with the new submarine (18 programs ready instead of 206), because the canisters used materials that only today's boat made. The first battle had one picture of 311 ms and the open sea one of 151 ms. Now 201 programs are ready, none is built in play, and the slowest picture at sea is 6.6 ms.
- **Draw calls at sea, repaired:** as soon as one door opened, every door was drawn by itself. Now only the open ones are: 180 in the battle and 136 in the open sea, against 241 and 173 before and 210 and 156 with today's submarine.
- **Going inside the first time:** 116 ms before the first repair, 21 ms after it. The rest is what is written over the picture, shown for the first time (`--rehearse words` makes it go away). It is now shown almost invisibly at the start of a match; not measured again on the graphics card.
- Open sea ran at 433 to 437 fps in that second round, 456 to 467 in the first. Today's submarine was not measured beside it, so nothing can be concluded from that yet.

- Third pass of the outside: triangles nobody can see while the doors are shut are left out (about 210,000 of 314,000 are drawn), the mirror picture of the sea needs about 131,000, and the net of the bow wave is four times coarser from 78 m on. Counted, NOT timed yet.
- Hull: 318,856 triangles, 9 meshes, 2 materials (208,640 in the first version; the masts, the bridge and the hinges of the hatches brought most of it, the membranes under the missile hatches the last 28,000).
- Inside, with 13 people: 22 to 32 draws, 1.4 to 1.9 million triangles. Most of it is people at the closest detail; the first proposal was 1.2 million.
- Files: 3.6 MB (room 1.7, surfaces 1.5, hull 0.4), none of them in the public build.
- `perf sim` and `perf net` against main: within budget.

## Rooms and what moves in them

Every deck of a compartment is a zone with a model of its own (`src/assets/aboard/<zone>.bin`), fetched when somebody is next to it and thrown away when it has been out of sight for long. Pieces keep their name from `next.js`, so that damage can find them later; pieces that move are `movers` (`tools/boat/model/README.md`). `src/dev/aboard/moves.js` shows what the match says: a tube that reloads is opened, the next torpedo moves from its rack into it, the door is shut when the reload ends. The game has no end of torpedoes, so a rack is full again after its third.

## Living quarters

Layout in `src/dev/boats/living.js` (light walls with doorways, everything one can bump into), models in `tools/boat/model/living.py` with its fittings in `quarters.py`, displays in `src/dev/aboard/pages/living.js`. A test checks that people of 1.66, 1.79 and 1.92 m can go into every room, and that there are 129 berths: 84 on deck 3, 36 forward on deck 2 (6 of them for guests), 9 for officers; the captain has a cabin.

| Zone | Rooms | Triangles |
| --- | --- | --- |
| `torpedo.1` | Ship's office, laundry, linen, provisions, spare parts, escape suits, lower ends of the loading hatch and the escape lock | 540,000 |
| `torpedo.2` | Forward berths, study tables, exercise, cases of a special team, electronics of the bow sonar | 401,000 |
| `lobby` | Radio room, captain's cabin, toilet of the watch, computers | 215,000 |
| `mess` | Mess for 48, drinks, serving line, galley, scullery, cold store and freezer | 527,000 |
| `cabins` | Officers' mess, sick bay, three cabins for three officers, their washroom | 446,000 |
| `bunks` | Berths, lockers, four toilets, four showers | 725,000 (the guide was 550,000; the berths are the cost) |

Quality pass of 1 January 2027: light walls that touch are joined into one (two drawn in one place were what flickered in the washrooms), fittings and wear come from `tools/boat/model/lived.py`, and every berth draws its own blanket, curtain, towel, coat, shoes and small things. Where people can sit, sleep and work is written to `src/dev/aboard/life-living.js` by `tools/boat/model/life.py`; run that again after a change of the rooms, because the open berths are drawn by lot.

Left for later: doors inside the quarters stand open and do not move; the kettle reflects one picture of the room, so it looks a little brown; the dumbbells and bicycle are not used by anybody.

## Life aboard

`src/dev/aboard/crew.js` makes and moves the people, `life.js` says what they do. An entry is `{ zone, at: [x, floor, z], yaw, does, seat, high, table }`; `does` is one of the keys of `ACTS`: eat (with a tray and a fork), sit, talk, read, work, type (`keys`: how far away the keyboard lies), count (with a clipboard), cook, serve, wash, panel, mend, sweep, train, stand, watch, sleep (on the back or a side, under a blanket laid over that very body), or `round` with a way. Places: `life-aft.js` (by hand), `life-living.js` (written by `life.py`), `MINE` in `life.js`.

**In an emergency** (water in any room, or `me.emergency(true)` for trying it out) those off duty get up and leave by the nearest ladder or door, each at their own moment; the damage parties in `DUTY` come in by it and stand ready; `POSTS` are further places for those who were asleep and whoever else is free; whoever nobody calls stops eating or working and holds on (`WAITS`); the watch stays. At a ladder whoever has waited longest goes first. When it is over everybody goes back. Ways are searched on a grid, one person in one picture. Where nobody looks it is done at once. `test/life.test.js` checks that every place is free and has a way out.

**How they move** is in `src/dev/aboard/crew/`: `mind.js` (goals, ways, passing, doors, ladders, sitting down and getting up), `ways.js` (the grid and the search), `figure.js` (one body: feet that stay, hands that hold, seats, ladders, balance), `limbs.js` (arms and legs within what joints can do), `brace.js` (the boat leans or is hit), `teams.js` (repair teams), `chairs.js`. Measure it without drawing: `node tools/boat/crewaudit.mjs [--alarm s] [--battle s] [--jolt s] [--roll deg] [--scene breach|match] [--walls]` (`--walls`: arms that go through tables and walls of the finished rooms); film it: `node tools/boat/crewfilm.mjs <folder>`. A hand over a table gets `on`, the height of the top above the deck: the fingers open until they lie on it, and only then the wrist rises. Repair teams: to a hole the first carries the plate and the second the bag; the plate is held to the hole, pressed on and bolted as the hole closes (`step` in `teams.js`). Whoever meets a team in a narrow way steps aside (`giveWay` in `mind.js`), and the door behind a team is shut by the rules of the boat, not by hand.

- Loose chairs (`CHAIRS`) are taken out of the room's shape when it is made. They go back with whoever gets up, stay there, and are drawn in again. A chair that is moved in the room has to be moved in `chairs.js` too; `test/chairs.test.js` finds out.
- Whoever goes down on a knee after a hit steps back from a table, reaches for its edge, and keeps what is in the hand. The knee is kept on the deck.
- Between decks (`userData.indoors` of the drawing in `src/view/crewman.js`) only those in the picture are posed and drawn, or those near a mirror that is on; from a few metres on 60 to 90 times a second, or 40 if they stay where they are, and until then they keep the very place they had. Only the lines of those who were posed are sent to the card.
- People nobody can see go on twenty times a second and are not posed. The search for ways looks at 600 places of the grid in one picture. Water and doors are asked about five times a second.

## Looking for faults

1. `python3 tools/boat/model/faults.py <folder>/boat.json [rooms] [--only ...]` calculates with the shapes alone.
2. `node tools/boat/search.mjs <folder> [--only zone,zone] [--open 0|1]` walks through the rooms in the game, looks up, down and through every doorway from both sides, standing and crouching, and compares each picture with a second one that should be equal: what differs flickers. It lists the places and takes pictures. `--view` looks at one of them closely.
3. `node tools/boat/ways.mjs` lists what stands in the shaft of a ladder, in the swing of a watertight door or under the way into the sail. `test/new-submarine.test.js` runs it on the finished rooms, so a pipe or a bin in the wrong place fails the tests. A door that cannot open fully has a `swing` in the description.
4. By eye, in motion: `node tools/boat/rounds.mjs`.

After a change of the berths run `life.py` again: which curtains stand open, and so who can sleep where, is drawn by lot and moves with every new random number in `quarters.py`.

**What the second independent review found (1 January 2027)**, all corrected at the source: trays and pipes across two ladders (`tray_end` in `structure.py` now ends a tray in a box), doors that opened through a bin, a fire extinguisher and a hand rail, ribs of the doors that had no light and shade, cables that ended in the air (they now run down the plate to the floor), the way into the sail full of pipes, pumps without feet, hands beside their keyboards, bare ceilings (`rows` in `lived.py`) and bare passages behind the berths (`behind` in `quarters.py`), signs behind pipes, a sink with no bowl, and bare discs under the missile hatches (`cover` in `hull.py`).

## Known faults, left on purpose

- The churned track behind the stern is still the game's own.
- Rolled sleeves: skin shows through the cloth of the upper arm in some postures (with the crew models).
- Cloth and skin look smoother than in photographs.
- The edge of the hair is hard and toothed at arm's length (with the crew models).
- Mirrors show the room and the crew in it, but not the player: the own figure has to be drawn on layer `ONLY` of `mirrors.js`.
- Sitting at the helm, the player sees no hands of their own.

## References

Photographs of the US Navy on dvidshub.net, by number. They are not kept here. Everything else is invented: no real class is copied, and what cannot be known (sonar pages, weapon panels) is made from the game's own rules.

- Control room, desks, screens, crew clothing: 8808070, 8808069, 8808064, 191940, 153754, 8867821, 9555716
- Weapon training panels: 1536672
- Hull, deck, coating, sea at the bow: 8808067, 8808068, 8808066, 591897, 4762324, 4765323, 8179529
- Torpedo room: 6277633, 8867829, 9655072, 9655075, 9655076, 6676091, 8894143
- Engine rooms, diesel, machinery: 4079890, 9409003, 9409004, 9409006, 9555743; the after machinery room of the French museum boat Le Redoutable (its press pictures)
- Missile rooms, hatches, emergency lockers, pipes: 6515179, 6515181, 6515183, 6515184, 8712468, 8712469
- Living quarters: 3840279, 8871100, 8871096, 8890944, 4762308, 8854811, 8867827, 9555693, 9555694, 9555695, 212770, 1710512, 6426771, 363038
- Shape out of the water, stern, waterline: 9210407, 8728656, 9417704, 6392703, 8625282

## Decided on the way, easy to change

- Seats of the helm moved 0.34 m closer to the sticks than in the grey layout: arms of 1.66 m people did not reach.
- Desks of the control room stand 9 cm further out: 0.9 m free on both sides of the table.
- One target for the whole boat, chosen by command, weapons or sonar. Everything else belongs to the station somebody sits at.
- A captain who is alone has everything everywhere. With others aboard, what nobody has taken goes to somebody by a fixed list, and the crew mans the rest.
- The same shot ordered by two people within 1.2 seconds is fired once.
- A person who goes silent for 3 seconds leaves their station to the crew; keys they held are let go.
- After end: a walkway leads outside both turbines and round behind the gearbox, so the engine room has two ways. The switchboard of the engine control became smaller for it, and the engine post moved a quarter of a metre.
- After end, added: pressurizer and coolant pumps, fresh water plant, chilled water plants, air flasks and compressors, feed pumps, lubricating oil, exhaust of the diesel, damage control and escape lockers, spare parts. Each is a piece of its own for the damage model.
- After end, quality pass (2027-01-01): every pipe, cable and rod leads to something, which the build checks (`run_on` in `machinery.py` prints ends that lead nowhere); wall frames where pipes go through, cable bundles along the hull, floor panels, notices, a few tools, chipped paint only where boots and tools reach. Closed backs, no surfaces in one plane, nothing loose. Nine people with their work: `src/dev/aboard/life-aft.js`.
- After end, realism pass (2027-01-02): open gratings over the bilge with lit water, pipes and strum boxes under them, checker plates, nonslip coat, hand rails and grips within reach of most of the floor (written to `src/dev/aboard/points` by the build), lagged turbines, larger pipes along the hull, a plan of the boat in every area, red lamps of their own where the strips leave a place dark. Ladder rungs and door wheels (shared parts) still show surfaces less than a millimetre apart.
- Contacts known only by bearing show no range on the screens.

## Open, for the owner

1. Answered: the look of hull and control room is approved for continued development.
2. Shared control: the split is as directed on 1 January 2027, with every seat free to change. Not to be settled before people have tried it.
3. The budget for interiors: up to about 2 million triangles in the occupied control room, provisionally approved on 1 January 2027; to be tried in battles and on weaker computers.

## Not in the public game

`test/inspect.test.js` and the build check that nothing of `src/dev` and `src/assets/aboard` is published. Small hooks in public files do nothing without the word in the address: `src/view/boat.js`, `src/main.js`, `takeLines` in `src/view/hull.js`, `takeWet` in `src/view/wetshader.js`, `layOut` in `src/view/wetness.js`, `takeSea` in `src/view/subsea.js`.

## Going out on deck

At the surface somebody on foot leaves the boat by the forward escape trunk, the after escape trunk, or the trunk into the sail, and from there to the bridge or by the door of the sail onto the deck. Nobody goes through the loading hatch or any weapon opening: `openings.js` marks it, and `hatches.js` lists only the three ways.

| File | What |
|---|---|
| `src/dev/aboard/hatches.js` | The hatches: what may be opened or shut now and why not, how long it takes, what the crew shuts before a dive, where the sea comes in (`inlets`). Kept by the captain's page |
| `src/dev/aboard/divegate.js` | What stands between the order to dive and the dive |
| `src/dev/aboard/topside.js` | The person: ladders, deck, grating in the sail, bridge, sea. Their place is kept in the boat's metres, so a turning or pitching boat can't slide away under them. No page, no three.js |
| `src/dev/aboard/deckshape.js` | The shape of the deck and of the sail, the same sums as `section`, `at` and `sail` in `hull.py`. Whoever changes those changes this too |
| `src/dev/aboard/deck.js` | Camera and picture. Inside and outside are drawn one over the other only while somebody can look through an open hatch |
| `src/dev/aboard/outside.js` | Joins it to the match: orders, the crew before a dive, other people |
| `tools/boat/model/trunks.py`, `lids.py`, `fin.py` | The trunks and `way_out`, the hatch as the room below sees it; the pressure lids, upper and lower; the inside of the sail |

Rules: the sea over a hatch keeps it shut, and a stream too strong keeps one open that stands fully open and that nobody had begun to shut. Water over the deck drags by its depth and the square of its speed; from about 6 m/s the bow throws water over the fore deck. Space or C holds on, which carries several times as much but allows no walking. Who is swept off swims, and can climb back by the steps in either side (z -25.45 and 25.85) while the boat makes less than 4 m/s; after 75 seconds or 260 m they are lost, and the player goes on as another of the crew. 

**Who moves a hatch.** One press is one action and can't be turned round for 0.6 s. Whoever is on a ladder holds that way: nothing of it shuts, whoever asks, except the upper hatch once they are below it on the way down. A lower hatch under a shut upper one may stand open at any depth; the crew shuts it after 25 s with nobody near. The after ladder and the reactor door swing in the same place, so they take turns.

**The lower lid swings down into the room** (Matt, 2 January 2027), about a hinge beside the hatch, and rests under the ceiling there (astern, or to port at the after trunk, where launch tubes stand astern); angle and axis come from the model (`turn` of the mover). On its way it passes 0.8 to 1.1 m above the deck; `node tools/boat/swing.mjs` turns the built lids through their swing and says what they touch. While the wheel turns, a player in the way is led a few steps back (`asideOf`), and the lid waits for anybody else, 3 s at most and 1.2 s before a dive. The ladder comes when the lid is past it. `hatches.swing(way)` says where and whether: `{ box: [x0, x1, z0, z1], moves, waits }`.

**Before a dive** (`divegate.js`) everybody is told, all free hatches shut together, and the one nearest to somebody outside stays open for them for up to 9 s. The boat goes down as soon as the last upper hatch is shut and nobody is outside, and after 12 s in any case. With everything shut she dives in the same step. From the order until the hatches are shut it takes 3 s with nobody outside and less than 8 s when somebody by the hatch climbs down at once (tests, all three ways). Flooding the tanks (Shift C at the helm) goes at once if nobody is outside. Otherwise it warns them and gives them 5 s to reach a hatch, or goes sooner if they are in and the upper hatches are shut; pressing it a second time means at once, steering up calls it off. When she goes, a hatch that is still open falls home in half a second, before the sea is there; only somebody in the opening keeps it up until the sea has washed them out.

**A dive ordered while somebody opens the way out** shuts the upper hatch only. The lower one goes on opening and stays for whoever is near; the crew shuts it with the upper one in an emergency, when the sea is near, when water pours in, or when nobody is near.

**Going under with somebody on a ladder.** Once the sea stands 0.6 m over the upper hatch nobody holds it open: who is in the opening is washed out and swims, and above who is further down the sea slams the lid, and they climb down as usual. A lid that has begun to shut is not held up by the sea and not opened again. Who only hangs there for 8 s in a dive holds the lower hatch no longer either.

An open trunk fills when the sea reaches its upper hatch; its lower hatch then stays shut until the trunk is drained. The ladder of the after trunk slides up while the reactor door beside it is open. A new boat starts with every hatch shut. Under a shut lid the eyes stay below its hand wheel, and at the front of the bridge one stands on the step there, 0.34 m higher, and looks over the windscreen.

State on 1 January 2027. **Tried in the running game:** all three ways out and back, sail and bridge, walking at speed and in turns, swept off, steps, lost at sea, an ordered dive with somebody on deck, a fast dive with the hatches open; no shader program is built on the way. **Covered by tests only:** the view under a shut lid, the water level in a trunk and its warning. **Not tried:** two players on deck, speed at 3440 x 1440. **Not finished:** water through both open hatches of a trunk has to flood the room below (`hatches.inlets()` gives it; see the damage rules for who reads it); no climbing down the steps by choice; no crossing to another boat.

Tests: `test/topside.test.js`.
