# Future submarines: architecture, classes and first person

A feasibility study for the owner, 30 December 2026. **Nothing here is built or approved.** The brief asked for the long-term shape of the submarines before damage, interiors or ports are built on top of them.

**Marks:** **Confirmed**: decided by the owner. **Recommended**: my choice among ways. **Finding**: measured, or read in the code or a source. **Estimated**: my judgement. **To be tried**: only a prototype can answer it.

Related: [today's model](submarine-model-assessment.md), [damage design](submarine-damage-design.md), [naval port](naval-port-design.md), [roadmap and decisions](submarine-roadmap.md).

## Contents

1. [Summary](#1-summary)
2. [Realism: five kinds of truth](#2-realism-five-kinds-of-truth)
3. [A concept hull with room for people](#3-a-concept-hull-with-room-for-people)
4. [One description for each submarine](#4-one-description-for-each-submarine)
5. [How to build the models](#5-how-to-build-the-models)
6. [Submarine classes](#6-submarine-classes)
7. [First person](#7-first-person)
8. [Several players in one boat](#8-several-players-in-one-boat)
9. [Speed, memory and traffic](#9-speed-memory-and-traffic)
10. [Unknown until tried](#10-unknown-until-tried)

## 1. Summary

| Question | Answer |
| --- | --- |
| Is it feasible in the browser with three.js? | **Yes**, for the control room and for a boat of about seven rooms. No engine change and no new library is needed. The amount of modelling is the real cost, not the technology |
| What should lead? | **One description file for each class.** Rules, model, interior, blueprint, computer captains, port and messages all read places and names from it |
| How to build | **Blender by script for what is seen, code for what is measured, a kit of repeated parts for interiors.** As today, but fed by the description |
| Today's boat | Stays as the fictional **multipurpose submarine** with every weapon. Its hull is redesigned to about 130 × 12.8 m so that missiles and people both fit. Today's model stays in the game until the new one is approved |
| Interiors | **Hybrid:** the same places inside and outside, but a room is drawn on its own, only for whoever is in it |
| Why that is cheap | A submarine has no windows. Whoever is inside doesn't see the ocean, so the room *replaces* the picture of the sea instead of adding to it |
| Biggest risks | Amount of interior art. Picture memory, until textures are compressed. A layout that changes after damage was built on it |

## 2. Realism: five kinds of truth

The direction is **confirmed**: as realistic as the game allows, with automation instead of simplification. Each system says which kind it is, so nobody "corrects" a deliberate choice.

| Kind | Examples |
| --- | --- |
| **Real physics** | Water through a hole grows with depth. Water weight tips the boat. Pressure crushes the weakest place first. A flooded room can't be crushed |
| **Believable, simplified** | One water level for each room, no waves inside. Pumps as one strength. One number for power. Doors that shut by themselves |
| **Balance** | Repairs in about a minute instead of hours. A dock that drains in 45 s instead of about 4 hours. Safe depth, hull numbers, detection |
| **Fictional equipment** | Raising launchers, missile defence, canisters, sonar mines, SeaScan, Deep SLBM, 16 silos beside 12 cruise tubes in one boat |
| **Cinema** | Sparks and light underwater, visible folding before the implosion, slow wrecks, sound |

**Where realism and the game pull apart.** Nothing changes without the owner's word:

| Conflict | Recommendation |
| --- | --- |
| An attack-size boat carries 16 SLBMs *and* everything else | Keep it, as the fictional multipurpose class. Make the hull big enough to believe it (section 3) |
| American boats have only two or three large watertight sections (Los Angeles: two). The game wants many rooms | Seven rooms. Russian boats show it can be so: the Kursk had nine |
| Real reserve buoyancy barely carries one flooded section | Keep the game's more generous lift. Say so in the numbers |
| Missiles launched from tubes whose room is under water | Keep. A missile tube is a closed vessel, the boat's own room doesn't matter |
| The emergency motor of a real boat gives a few knots (Los Angeles: 325 hp) | About 6 kn in the game, enough to matter |
| Real control rooms are moving off the top deck, because screens replaced periscope tubes | Top deck here. It is under the sail, has the best height, and the way up to the bridge is short |
| Welding a breached pressure hull takes months | Cinema and balance, see the [port design](naval-port-design.md) |

## 3. A concept hull with room for people

**This is a drawing to test proportions, not a model.** All pictures below come from one small list of numbers, which is also a first test of section 4: move a wall in the list and every drawing follows.

![Side view](submarine-architecture/concept-side.jpg)

![Decks](submarine-architecture/concept-decks.jpg)

![Cuts](submarine-architecture/sections.jpg)

### 3.1 Why 130 × 12.8 m

| | Today, 110 × 11.2 m | **Concept, 130 × 12.8 m** | Real missile boat, 171 × 13 m |
| --- | --- | --- | --- |
| Longest silo inside the pressure hull | 10.2 m, the missile itself is 10.2 m | **11.95 m** | Enough |
| Between the silo rows | 0.8 m | **1.5 m** | Enough |
| Decks for people | Three, tight | **Three, 2.05 m clear plus 0.5 m for beams and pipes** | Four |
| Torpedo tubes with room to load behind them | No | **Yes, tubes lie in the bow outside the pressure hull** | Yes |
| Seen from the side | 100% | **about 135%: easier to hit and to detect** | about 180% |
| All weapons of today | Overlapping | **Fit without overlap in the drawing** | Fit easily |

**Recommended: the middle.** It is the smallest hull in which every weapon the owner wants fits beside people. The real missile boat would feel slow and huge on a 2 km map. **To be tried:** whether it still handles and looks right on the small map. Turning, speed and detection don't have to change with length, they are numbers of the class.

### 3.2 The rooms

| Room | Length | Water it can hold* | Contents, by deck |
| --- | --- | --- | --- |
| *Bow, open to the sea* | 11 m | – | Sonar sphere, torpedo tubes, forward tanks |
| 1 Torpedo room | 16 m | 930 m³ | Officers and stores · berths · 12 torpedoes, loading aisle |
| 2 Forward missiles | 14 m | 850 m³ | 12 cruise and 8 anti-air tubes through all decks · weapon controls · SeaScan, trim pumps |
| 3 Command | 17 m | 1,030 m³ | Control room · mess, galley, cabins · berths, batteries below |
| 4 Missile room | 25.5 m | 1,540 m³ | 16 silos, walkway between them on every deck |
| 5 Reactor | 9.5 m | 570 m³ | Closed off. A shielded passage crosses on the top deck |
| 6 Auxiliary machinery | 11 m | 640 m³ | Launcher lift, anti-missile tubes · workshop, emergency diesel · emergency motor, air, pumps |
| 7 Engine room | 16 m | 560 m³ | Switchboards · turbines, gears · condensers |
| *Stern, open to the sea* | 10 m | – | Aft tanks, shaft, rudders, planes |

<small>*55% of the space, the rest is machinery. Same assumption as in the damage design.</small>

**Seven instead of six,** because today's reactor room also holds the launcher and the anti-missile tubes above the reactor. Separating them gives the emergency machinery a place of its own, away from what it replaces. **The number isn't fixed:** the rules read a list.

### 3.3 Measures for people

| | Recommended | Basis |
| --- | --- | --- |
| Person | 1.8 m tall, 0.6 m wide, eyes at 1.68 m | Approved crew member |
| Clear height | 2.05 m, never under 1.95 m on the way through | Standards ask 2.1 to 2.3 m on land. Submarines are lower |
| Main way | 0.9 m wide, 1.5 m between the silos | Standard: at least 0.76 m |
| Watertight door | 0.9 × 1.75 m, sill 0.15 m that is stepped over by itself | Real ones are smaller. A first-person view needs the room |
| Stairs, ladders | 0.9 m wide at 60 to 68°. Upright only in escape trunks and the sail | Standard: ladders 60 to 90° |
| Escape hatch | 0.76 m, one forward and one aft, each with a trunk | Two ends, so one is always reachable |
| Frames | Every 1.5 m. **The same in the shader, the interior and the damage rules** | Today 3.3 and 1.5 m |

### 3.4 The control room

![Control room](submarine-architecture/control-room.jpg)

Posts along two walls, helm in front, captain in the middle with a view of every screen. Five posts are enough for a full crew of players. The others are filled by computer crew, or show a repeating picture.

## 4. One description for each submarine

### 4.1 What goes in

**Confirmed:** one authoritative source. **Recommended:** a plain data file for each class, `src/boats/multipurpose.js`, without any three.js in it. It *is* the hull description of R20 in the [cleanup roadmap](cleanup-roadmap.md), made in the same step and not beside it.

```mermaid
flowchart TB
  D["<b>Description of a class</b><br/>sizes, frames, rooms, decks, doors,<br/>places of parts, posts"]
  D --> R["Rules<br/>movement, hits, water, weight,<br/>damage, weapons"]
  D --> B["Blender scripts<br/>outside, interior kit"]
  D --> U["Blueprint and port panel"]
  D --> W["Ways for people<br/>floors, doors, ladders"]
  D --> P["Port<br/>blocks, silo places, scaffolds"]
  D --> C["Computer captains"]
  D --> T["Tests<br/>nothing overlaps, model agrees"]
  B --> M["Model files"]
  R --> S["State of one boat<br/>health, water, doors"]
  S --> U
  S --> V["Picture: holes, hatches, water"]
  M --> V
```

```js
// src/boats/multipurpose.js, a sketch. Metres; x starboard, y up, z aft, from the middle, as in ports.js
export default {
  id: 'multipurpose', protocol: 1,
  hull: { length: 130, radius: 6.4, pressure: 5.9, frames: 1.5, shape: [...] },
  move: { vmax: 33, turn: 0.105, depth: 330 },
  zones: [ { id: 'cmd', name: 'Command', from: -24, to: -7, holds: 1030, crewed: true, vital: 'command' }, … ],
  decks: [ { id: 'd1', y: 2.9 }, … ],
  doors: [ { id: 'door.fwd-cmd.d2', between: ['fwd', 'cmd'], deck: 'd2', at: [0, -24], kind: 'watertight' }, … ],
  parts: [
    { id: 'silo.07', kind: 'silo', zone: 'mis', at: [-1.9, 6.9, 4.7], takes: 'slbm' },
    { id: 'gen.1', kind: 'generator', zone: 'eng', at: [-2.4, 0.4, 42], guard: 0.8, wetAt: 0.45, needs: [] },
    { id: 'motor.aux', kind: 'reserve', zone: 'aux', at: [-2.8, -2.2, 33], replaces: 'drive', delay: 8 }, … ],
  posts: [ { id: 'helm', zone: 'cmd', at: [-0.85, -21.2], orders: ['steer', 'depth', 'speed'] }, … ],
};
```

### 4.2 Rules for it

| | Recommended |
| --- | --- |
| **Names** | Readable and lasting: `silo.07`, `door.fwd-cmd.d2`. The same name in the rules, in Blender, in the blueprint and in tests. Never a place in a list |
| **On the wire** | The position in the list as a small number, valid for one `PROTOCOL`. Lists are only added to at the end, a test watches it |
| **Relationships** | Few: a part has a zone, may *need* another (power, air), may *replace* another (reserve), may *guard* (0 to 1). No general graph |
| **State apart** | The file never changes in a match. A boat's state is health, water and doors, on the host |
| **Who writes it** | By hand, like `ports.js`. Blender reads it as JSON through a small export. Not the other way round: rules must run without Blender, and changes must be readable in a review |
| **Bends** | A hull isn't a box. The file holds the outline as a few points. One function gives the radius anywhere, for shader, rules and scripts |

**Tests that keep it true:** no two solids overlap (the script behind section 3 of the [assessment](submarine-model-assessment.md) already found five faults in today's boat). Every room can be reached on foot. Every hatch in the model stands where the file says. Every weapon fits its tube.

### 4.3 What it is not

No editor, no plug-in system, no format for mods, no classes inside classes. A second boat is a second file that may copy the first. If modding is commissioned one day, R24 turns the file into checked data.

### 4.4 With the cleanup roadmap

| | Relationship |
| --- | --- |
| **R10** One answer to "may I fire?" | First. It gains the reasons `destroyed`, `jammed`, `no power`, `room given up`. It can be built now, before any of this |
| **R20** Hull description | The same work as section 4. Step 1 with today's boat and play unchanged, then rooms and parts are added to the same file |
| **R22** A seat is not a submarine | Later, for several players. `posts` in the file are the list of seats |
| R18 Divide `game.js` | Movement and damage may stay there until damage is built. The damage module then takes damage with it |

## 5. How to build the models

| | For | Against | Verdict |
| --- | --- | --- | --- |
| **All in Blender, by hand** | Best looks, full control | Nobody can repeat it, numbers get lost, one person and one program | No |
| **All in code, in the browser** | Tiny download, always agrees with the file | Looks like today's interior. Costs starting time | Only for grey test hulls and distant fill-ins |
| **Kit of parts** (panels, pipes, consoles, bunks, valves placed by a list) | Small files, few materials, a second class for a fraction of the work | Looks repetitive without care | **Yes, for interiors** |
| **Blender run by scripts, reading the description** | Good looks, repeatable, places always right. The crew and today's boat are made this way | Scripts must be written well | **Yes, for the outside and for the kit's parts** |

**Recommended, together:**

1. **Hull:** outline, frames and openings by script from the file. Then a skin as today, by shader.
2. **Hatches, launcher, masts, fins:** assemblies made once and placed by name. Today's can be taken over.
3. **Interior:** about 40 to 60 repeated parts, one shared set of pictures, placed by lists for each room. Only the control room gets things of its own.
4. **Grey boat:** drawn by code from the file, used for the first trials and for collision. It comes long before anything beautiful.
5. **Distance:** three versions of the outside, as the performance audit recommends (R9).

**Layers of the hull.** Outer hull, frames and pressure hull are three things in the rules, but **not** three complete meshes. Outside is one skin. The pressure hull is visible only inside a hole or a room, and there it is the wall of the interior.

## 6. Submarine classes

**None is commissioned.** The file makes them possible, and this table checks that it holds enough.

| | Multipurpose (today) | Attack | Stealth | Ballistic missile | Guided missile | Small specialist |
| --- | --- | --- | --- | --- | --- | --- |
| Size | 130 × 12.8 m | 110 × 10.5 m | 95 × 10 m | 165 × 13 m | 165 × 13 m | 60 × 7 m |
| Rooms, decks | 7, 3 | 5, 3 | 5, 3 | 7, 4 | 7, 4 | 3, 1 to 2 |
| Main weapons | All of today | 6 to 8 tubes, 12 cruise | 4 tubes, few missiles | 16 to 24 SLBM | 40 or more cruise, hypersonic | 2 tubes, mines, SeaScan |
| Speed, turning | As today | Fast, nimble | Slow, average | Slow, wide turns | Slow | Average, tightest |
| Noise | As today | Average | Lowest | Low when slow | Average | Low, short hearing |
| Depth | 330 m | Deeper | Average | Less | Less | Least |
| Hull and repair | 2 to 3 hits, 2 teams | 2 hits, 2 teams | 2 hits, 2 teams | 3 to 4 hits, 3 teams | 3 to 4 hits, 3 teams | 1 to 2 hits, 1 team |
| Crew of players | 5 | 4 | 4 | 5 | 5 | 2 |
| Port | Fits | Fits | Fits | Needs the full dock of 196 m | The same | Fits |

- **Today's submarine should stay a class of its own** and remain the default, because every present option depends on it. **Recommended.**
- **Never better at everything:** a class trades. Otherwise the multipurpose boat makes all others pointless. That is the hardest part, and is balance, not technology.
- **First new class, when wanted: attack.** It has the fewest special parts and shares the most rooms.
- **A class costs** a file, an outside, balance, blueprint names and computer captains that know its strengths. With the kit, roughly half the work of the first (**estimated**).

## 7. First person

### 7.1 Three ways

| | A. One continuous boat | B. Separate places | **C. Hybrid, recommended** |
| --- | --- | --- | --- |
| Idea | The interior is part of the ship model in the ocean | An own scene, loosely like the boat | An own scene for the room, but **the same numbers**: a door, a hole and a water level are at the same place in both |
| Looks | Best through holes and open hatches | Free to be beautiful | Beautiful inside. A simple fill-in through holes, as today |
| Agreement of inside and outside | Perfect | Drifts apart | By the shared file and tests |
| Speed | Ocean, light and all materials must handle indoors | Best | **As good as B**: outdoors isn't drawn |
| Water in the boat | Has to be cut out of the ocean everywhere | Simple | Simple |
| Shaking pictures from large coordinates | A risk to watch, 4 km from the middle of the map | None | **None:** the room has its own origin |
| Work | Largest | Medium, then double upkeep | Medium |
| Later changes | Each change of the sea touches the rooms | Nothing learns from anything | Rules and blueprint already know the room |

Games with ships one can walk through use the same idea: the inside stands still in its own space, and only its result is placed in the moving ship. It is the main advice in the developers' discussion listed below, because walking on something that moves is hard otherwise.

### 7.2 How it would work

| Question | Answer |
| --- | --- |
| **Walking in a moving boat** | A person's place is *boat, room, x, y, z in the boat*. Boat movement never enters it, so there is nothing to shake or slide. **Feasible, low risk** |
| **Turning, speeding up, diving** | A light sway of the view and of hanging things, a few degrees, can be switched off. The floor stays the floor |
| **Trim** | The room tilts with the boat: the water level and hanging things show the real horizon. Up to 10° one walks normally, slower uphill. Beyond that one holds on. A lost boat may reach 25° and then nobody walks |
| **Walls** | Floors as flat areas with edges, a person as an upright cylinder, doors as openings that shut. About 200 areas a boat, no physics library |
| **Stairs, hatches** | Climbed by walking into them. Doors by one key, with a short movement. A door against water higher than the sill refuses |
| **Posts** | Sit down: hands and eyes go to the screen, the usual keys work. The same orders as today. Screens show real pictures from the game's own instruments |
| **Seeing outside** | Through the periscope and the camera screens: **today's outside picture, full screen**. Not a small second picture on a wall |
| **Bridge on the sail, open hatches** | The one place where both worlds meet. Later: the outside picture with a small piece of real sail |
| **Water** | One flat level in the room from the rules, tilted by the trim, with spray at the hole. Under it a blue veil and slow movement |
| **Damage from inside** | The hole at its true place, bent ribs, sparks, dark lamps, smoke. The patch after repair |
| **Lost rooms** | The door is shut and its wheel doesn't turn. Water shows behind the small window |
| **Light** | Baked light in two or three states: normal, red emergency, dark with lamps. A few real lights only for sparks and torches |
| **Computer crew** | The approved people. They sit at posts and walk along the same areas from door to door. First only sitting ones |
| **Third person** | Stays the main way to play and is untouched. One key goes inside and back. The rules never ask where the camera is |

### 7.3 A first trial

The project direction already lists it as intended: *one control room on a moving vessel*. **Recommended contents:** a page of its own, grey control room with two neighbours, one ladder, two doors, one screen with the real map, water that rises, and a recorded path of the boat with turns and trim. It answers whether it feels right, and whether 130 × 12.8 m is enough, **before** the hull is made. It needs none of the cleanup items.

## 8. Several players in one boat

| Post | Gives orders for | Alone today |
| --- | --- | --- |
| Captain | Map, Strike Plan, permission to launch, watching | The one player has all five |
| Helm | Speed, course, depth, blowing the tanks | |
| Sonar | Listening, ping, contacts | |
| Weapons | Tubes, missiles, defence, decoys | |
| Engineer | Damage board, power, pumps, doors | |

- **A post without a player** is looked after by automation, as in the solo game, so two or three people already work.
- **Needs** R10, R14 and R22 first. The host stays the only one who decides.
- **Delay:** walking is worked out on the player's own computer at once, and only checked by the host. Steering has the same delay as for any guest today.
- **Private information** stays private for each boat, but the whole crew shares it.
- **Eliminated:** all of the crew watch together. If only a room with one player floods, that person reappears at another post after some seconds (**recommended**, decided when crews are built).

## 9. Speed, memory and traffic

No frame rates were measured for this study, as agreed. Facts are from the [performance audit](https://github.com/MConstance05/sub-game/pull/141) (pull request 141, not merged), the rest is **estimated**.

**The most important fact:** the processor limits this game, through the number of parts drawn (2.2 to 3 millionths of a second each), not the graphics card. A submarine costs 21 parts and 133,000 triangles today, at any distance.

| | Cost | Why it is acceptable, or what must come first |
| --- | --- | --- |
| New outside | 25 to 30 parts near, 6 to 8 far, 1 very far | With distant versions (R9 of the performance audit) **cheaper than today** in large battles |
| Room, for whoever is in it | Goal: at most 80 parts and 250,000 triangles for what is seen, including neighbours through open doors | Replaces an ocean view of about 220 parts in a usual match |
| Rooms of other boats | Nothing | Not loaded, not drawn |
| Seen through a hole from outside | Today's fill-in, one part | Made from the file, so that it agrees |
| Picture memory of interiors | 4 shared sets of 3 pictures at 2048: **about 67 MB compressed, 256 MB uncompressed** | The game is near its budget of 1,600 MB. **Compressed textures (R11 of the performance audit) must come first** |
| Baked light | 10 to 20 MB a boat, for two states | Only while inside |
| Download | 10 to 20 MB for the first interior, 3 to 6 MB a further class | Fetched when somebody goes inside or in the lobby, never at the start |
| Loading | 1 to 3 s in the background | The door opens when it's ready. New shader programs are built in `warm.js` with the others |
| Crew inside | 5 to 10 detailed people near | One room, so fewer than on a carrier's deck |
| Rules: water, damage | A few hundred sums a step for each hurt boat | Nothing for healthy boats |
| Traffic: damage | About 2 kbit/s while something changes | Healthy boats send nothing new |
| Traffic: a walking crew member | 3 to 5 kbit/s to the others in the same boat | Nobody else gets it |
| Six or more hurt boats | Rules under 0.1 ms a step | To be measured with `npm run perf -- sim` |

**What is drawn inside:** the room one stands in, plus rooms seen through open doors, at most two deep. Doors shut by habit, so it is mostly one room. That is a simple list from the file, with no costly visibility tests.

**Weak computers:** fewer small things, plainer light, no sway, smaller pictures. **Never** other rules: water, doors, damage and times are the same for everybody. Someone who can't afford interiors loses nothing in third person.

## 10. Unknown until tried

| Question | How to find out | Before |
| --- | --- | --- |
| Do 130 × 12.8 m feel right from inside, and on the 2 km map? | Grey hull in the first trial and in a private match | The outside is modelled |
| Is walking comfortable at 10° trim and in a turn? | First trial | Interiors are modelled |
| Can one kit look good in seven rooms? | One finished control room | Other rooms |
| What do interiors cost on the three test computers? | Timed on a graphics card, with the owner's word | Interiors are released |
| Does the inside agree well enough with a hole seen from outside? | One hole, both views side by side | Damage inside |
| Do two people in one boat have enough to do? | Paper test with today's keys divided among two | R22 begins |

## Sources

Sizes: [Virginia](https://en.wikipedia.org/wiki/Virginia-class_submarine), [Los Angeles](https://en.wikipedia.org/wiki/Los_Angeles-class_submarine) (two watertight compartments, 325 hp motor, diesel, batteries), [Ohio](https://en.wikipedia.org/wiki/Ohio-class_submarine) (four-deck sections, 325 hp motor), [Columbia](https://en.wikipedia.org/wiki/Columbia-class_submarine), [Kursk](https://en.wikipedia.org/wiki/Kursk_submarine_disaster) (nine compartments). Measures for people: [FAA human factors standard, chapter 10](https://hf.tc.faa.gov/hfds/download-hfds/hfds_pdfs/Ch10_Workplace_design.pdf). Frames and bulkheads: [Marine Insight](https://www.marineinsight.com/naval-architecture/submarine-design-structure-of-a-submarine). Walking in moving ships: [Unreal forum](https://forums.unrealengine.com/t/walking-inside-a-space-ship-while-it-is-moving-at-high-speeds/42183). Rooms joined by openings that carry water: [Barotrauma's editor manual](https://regalis11.github.io/BaroModDoc/Editors/SubmarineEditor.html).

The drawings are my own. No real plan was copied.
