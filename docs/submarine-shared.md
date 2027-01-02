# The new submarine: what all workstreams share

2 January 2027. Agreements between the workstreams that build on `feature/new-submarine` at the same time. **Nothing of it reaches `main` or the public game before the owner has tried the finished boat and said yes.** What has to be built stands in [submarine-requirements.md](submarine-requirements.md); what was decided before in [submarine-damage-design.md](submarine-damage-design.md) and [new-submarine.md](new-submarine.md).

If an agreement here doesn't work, tell the submarine thread and change it here in the same pull request as the code. Don't build a second way beside it.

## 1. Who owns what

One owner for each file. Others send a small pull request or ask. Everybody works on a branch of their own **from and into `feature/new-submarine`**, and merges it into their own branch at least before every pull request.

| Workstream | Builds | Owns |
| --- | --- | --- |
| **Submarine** (leads, joins, reviews) | Shared parts, control, torpedo and missile rooms, light everywhere, aiming with E, hatches and ladders inside, diagrams, floors, trial page, speed of the whole | `src/dev/boats/`, `src/dev/aboard/` `aboard.js` `room.js` `rooms.js` `zones.js` `lamps.js` `door.js` `moves.js` `targets.js` `sway.js`, `src/dev/walk/mover.js`, `tools/boat/model/` except what is named below |
| **Hull, water, weapons** | Outside, every weapon opening, launch and deployment | `hull.py`, `skin.py`, `outer.js`, `coat.js`, `bowflow.js`, the boat of the rules (`src/boats/index.js`, `sim/ports.js`) |
| **Living quarters** | Section 4 in `torpedo.1`, `torpedo.2`, `lobby`, `mess`, `cabins`, `bunks`; mirrors everywhere | `living.py`, `quarters.py`, `life-living.js`, `pages/living.js`, `mirrors.js` |
| **After end** | Section 4 in `reactor`, `auxiliary.1` to `.3`, `engine` | `aft.py`, `machinery.py`, `life-aft.js`, its pages |
| **Crew** | Bodies, movement, behaviour | `crew.js`, `life.js`, the crew models in `src/view/crew*.js`, a new `src/dev/aboard/crew/` if it splits them |
| **Damage** | Damage, water, repairs, wrecks, blueprint | New `src/dev/damage/` (rules, water, looks, blueprint), `src/sim/hullmarks.js`, `losses.js` |
| **On the hull** | Ways out, walking outside | New `src/dev/aboard/topside.js`, and what belongs to it |
| **Command room** | Cameras, launch keys, stations, crews over the network | `stations.js`, `share.js`, `crewwork.js`, `crewline.js`, `keep.js`, `hosting.js`, `displays.js`, `tacmap.js`, `game.js` in `aboard/`; new `cameras.js`, `launchkeys.js`, `keybox.js`; `tools/boat/model/control.py` and `control.bin` until its pull request is in |

- **`src/sim/game.js`, `src/main.js`, `src/view/stage.js`, `src/net/`** belong to the public game. Only small hooks that do nothing without the new boat, each in its own line, and main's tests have to stay green.
- **Small hooks in a file of somebody else** (two or three lines that call your own file) you write yourself, in your pull request, and name them in it. Its owner merges or answers. Zones `trunk.*` in `zones.js` are added that way by the topside thread, drawn before the big ones are asked.
- **Rooms (`src/assets/aboard/*.bin`)** are committed only by the owner of the zone. Changes of the shared model files (`structure.py`, `kit.py`, `lived.py`, `build_room.py`) are made by the submarine thread, which then rebuilds every room once. So commit the Python source always, and the `.bin` when your zone is finished, not for every try.
- **The owner's PC**: one graphics job at a time, the coordinator hands out the turns. Without a turn: read and write code only.
- **Every visual job** uses `visual-design-and-quality` (class 1 for everything aboard) and meets its section 5. What costs anything uses `performance-budget-and-regression`.

## 2. Names of places

Metres from the middle of the boat: x to starboard, y up, **z to the stern** (the bow is at -65). Everything inside is kept in these, never in the world's. `toWorld` and `toBoat` in `sway.js` translate.

| | Names | From |
| --- | --- | --- |
| **Compartment**: one body of water | `torpedo`, `cruise`, `command`, `silos`, `reactor`, `auxiliary`, `engine`; `sea` outside | `next.js` `rooms` |
| **Zone**: one deck of it, what is drawn and who lives there | `torpedo.1` … `engine`, 19 | `zones.js` |
| **Part**: a piece of equipment | `reactor`, `cruise.3`, `switches.aux` … | `next.js` `parts`; what it needs, who mends it, its reserve: `register.js` |
| **Opening**: a way for people, water, sight | below | `src/dev/boats/openings.js`, worked out from the description |

| Opening | Example | Shuts against water |
| --- | --- | --- |
| `door.<door>` | `door.cruise-command.upper` | Yes |
| `way.<door>` in a light wall | `way.control-lobby` | No |
| `deck.<ladder>.<n>` through a deck | `deck.silos.0` (deck 1 to 2) | No |
| `hatch.<trunk>.low`, `.top` out of the boat | `hatch.fore.low` in the pressure hull, `hatch.fore.top` in the casing; also `aft`, `sail`, and `loading` for loads only. Between the two lies the lock `trunk.fore`, a small body of water of its own | Yes |
| `door.sail`, `bridge` | In the sail, above the water: door to the deck, grating of the bridge. Not watertight, no water to count | No |
| `port.<place>` mouth of a weapon | `port.c3`: place `c3` of the rules, part `cruise.3`, moving leaf `cruise.3` of the hull | Yes |
| `breach.<n>` | made by damage, section 3 | By a patch |

`openings(boat)` gives each one's two zones, compartments, middle, lowest edge, area. **Water between compartments passes only through `door` openings, and comes in from the sea through a `hatch`, a `breach` or a torn `port`**, `passages(boat, open)`. All decks of a compartment share one water level, because the openings of the ladders and the light walls don't hold it back.

People leave only by `hatch` openings, never by a `port`.

## 3. State of the boat, and how it travels

**The host decides, everybody else shows.** Chance, water, repairs, doors and hatches are worked out once, in the rules of the host. A page never decides them, not even for the boat of its own captain. The captain's page passes the same snapshot on to the crew (`share.js`), so mates need nothing of their own. Numbers that move are blended in `src/net/interp.js`; lists are fresh copies.

The rules keep `s.dmg` (form in the design, section 14.3). In the snapshot all of it is one field, so that nothing is sent for a boat that is whole, and nothing at all in the public game.

| `me.dm` of one's own boat | |
| --- | --- |
| `w: { command: 0.18 }` | Share of each compartment under water, 0 to 1, only those that are wet. `levelOf(room, share)` gives the height |
| `f: { command: 120 }` | Water coming in now, litres a second, before the pumps |
| `h: [[n, room, z, a, area, left, kind, wall, by]]` | Breaches: number, compartment, distance along the hull, angle as in `sc`, square metres, share still open, `s` seep, `l` leak, `b` breach, the bulkhead where it is one (else 0), and what tore it (`WAYS` in `damage/tear.js`: `h` heavy, `n` needle, `m` mine, `s` small warhead, `c` collision or ground, `f` far blast). `n` is counted for the whole boat and never used twice. Closing one takes 12 s and 34 s more for each square metre |
| `p: { 'pumps': 2 }` | Parts that aren't whole: 1 damaged, 2 disabled, 3 destroyed, 4 being mended and not working meanwhile, 5 being mended and still working |
| `r: { 'motor': 1 }` | Reserves: 1 starting, 2 running, 3 used up |
| `d: { 'door.…': 2 }` | Openings that aren't as usual. **Shut: 0, open: 1, jammed open: 2, jammed shut: 3, torn: 4, opening: 5, shutting: 6.** Usual for doors: shut. Hatches: shut |
| `t: [[n, x, y, z, job, todo, stage, locker]]` | Repair teams: where they are, number of the job, seconds left, 0 ready, 1 fetching gear, 2 on the way, 3 at work, 4 going back, and the locker their gear comes from |
| `j: [[n, kind, target, x, y, z]]` | Jobs: `plug`, `shore`, `mend`, `free` (a door), `pump`, `carry`; the place to work at |
| `tr`, `li`, `wt`, `bt`, `pw` | Trim and list by water (radians), tonnes too many, battery 0 to 1, power 0 to 1 |
| `st` | The boat as a whole: 0 sailing, 1 command room being lost, 2 lost and drifting, 3 broken up, 4 imploded, 5 at rest |

| `dv` of every boat in sight | Only what can be seen: destroyed outer parts, holes that bubble and those that are patched, dents by pressure (compartment, strength), list and trim, `st`. Never water levels, teams or repairs |
| --- | --- |

Rules for it:

1. `me.dm` and `dv` are missing while there is nothing to say. Everybody reads them through one file, `src/dev/damage/read.js`: `wet(me, zone)`, `waterOver(me, at)`, `levelOf(room, share, up)`, `stateOf(me, part)`, `isOpen(me, opening)`, `works(me, part)`, `lampsOf(me, zone)`, `holesOf`, `teamsOf`, `jobsOf`, `boatState`; for other boats `outsideOf(c)`. No other file looks into the letters.
2. **Doors and hatches are the boat's, not one page's.** Today every page opens its own doors. From now on E sends `{ t: 'act', a: 'way', id, open }` through the captain; the host refuses what can't be (held by water, jammed, somebody in it, below the surface) with a reason in words. Until the damage rules answer, `mover.js` opens by itself as before, and the captain's page keeps the hatches.
3. **Water from outside** is one list for hatches, breaches and torn ports alike, made on the host in each step: `inlets = [{ id, room, at: [x, z], y, area, head }]`, `area` in square metres times how far open, `head` metres of sea over its lowest edge as the boat lies now (0: dry), flow `0.6 * area * sqrt(2 * 9.81 * head)`. Through an open top hatch it fills the lock first, and the compartment only if the lower one is open too. For the ways out the page with command sends `{ a: 'lids', open: { 'hatch.fore.top': 0.5 } }` whenever a hatch moves; the host works out the rest itself (`SHAFTS` in `damage/rules.js`) and tells in `dm.i` how many litres a second come down each: `{ fore: 5200 }`.
4. `fit` (speed, turn, climb, ping, power …) and `canUse(s, place)` are the only things the rest of the rules reads.
5. **Destroyed stays destroyed.** Hull never rises at sea. Computer boats run through the same code with the same numbers.
6. Others may order only what the design allows: `{ a: 'dc', first, want, give, diesel }` (what to mend first, the priority, a room to give up, the diesel). What can't be done is answered by the event `refused { a, id, why }`, with the reason in words.
7. More letters of `me.dm`: `s` strength of each compartment that has lost some (0 to 100), `g` rooms given up, `q` the priority unless it is `balanced`.

Events, for sound, shaking and reactions: `holed { to, n, room, at, kind }`, `part { to, id, state }`, `door { to, id, state }`, `flooded { to, room }`, `team { to, n, lost }`, `boat { to, st, why }`. `at` in the boat's metres.

Until this exists everybody builds against `src/dev/damage/try.js`: the same field filled by hand, with scenes `leak`, `breach`, `two rooms`, `dark`, `command lost`. The damage thread delivers `read.js` and `try.js` **first**, before any rule.

## 4. The boat moves, and people in it

`createSway()` in `src/dev/aboard/sway.js` is stepped once for each picture from the blended snapshot. **Crew, player, loose things, hanging lamps, water and people on the hull read the same object**, `aboard.sway`.

| | For |
| --- | --- |
| `pitch`, `roll`, `h` | The picture. The eye of the player turns by a third of it, as now |
| `down` | Which way a hanging thing points, gravity and acceleration together. Lean against `smooth`, not against the angle |
| `push`, `smooth` | What throws people about, quick and held |
| `spin` | Radians a second |
| `jolts`, `shake(at)` | Knocks. `jolt(at, force, dir)` is called by whoever hears of one: a hit, the sea floor, a near blast |

Trim and list by water are part of `p` and `r` of the snapshot already; don't add `tr` and `li` again.

| At | Crew and player |
| --- | --- |
| lean under 4°, push under 0.6 m/s² | Weight shifts, nothing else |
| up to 12°, up to 2 | Lean, wider stance, steps are shorter; standing crew put a hand on what is near |
| more | Brace: hold on, or sit down. Walking is slow, ladders wait |
| `shake` over 0.25 | Stagger or catch oneself; over 0.6 whoever holds nothing goes down on a knee. Work stops |

Each at their own moment and strength, by distance and by what they hold.

**On the hull** the same: the place is kept in the boat's metres, the height is that of the deck there, and waves come from `waterline.js`. Whoever stands lower than the sea is swept off. Out there what counts is the boat **as it is drawn**, swell included: `stage.js` keeps it in `userData.drawn = { x, y, z, h, p, r }` of the boat's model (hook of the topside thread).

An ordinary dive waits until nobody is outside and the upper hatches are shut, 12 s at most, and says so; an emergency dive gives people outside 5 s (`divegate.js`).

## 5. Crew: what they can be doing, and where they can hold on

**States.** One of `stand`, `sit`, `walk`, `climb`, `crouch`, `kneel`, `lie`, `brace`, `fall`, `down`. They change only along these lines, each with its movement, and **nobody is moved over the floor except in `walk`, `climb` and `fall`**:

`sit`–`stand`, `lie`–`sit`, `crouch`–`stand`, `kneel`–`stand`, `brace`–`stand`, `climb`–`stand`, `walk`–`stand`, any–`fall`–`down`–`kneel`.

An interruption asks for a new goal; the way there leads back through `stand`. Whoever sits stands up, whatever has happened.

**Points.** Where hands, feet and seats meet the boat is data beside the rooms, not numbers in the animation:

```js
// src/dev/aboard/points/<zone>.json, written by the owner of the zone, read by the crew thread
{ id: 'mess.seat.12', kind: 'seat',               // seat, berth, grip, handle, wheel, switch, keys, valve, rung, rail, tool, work
  at: [x, y, z], face: [x, y, z],                 // middle of what is touched; the way its surface looks
  along: [x, y, z],                               // for what a hand closes round: its direction
  stand: [x, floor, z, yaw],                      // where the feet are to use it, or to get up from it
  size: 0.03, part: 'mess.3' }                    // thickness under the fingers; the part it belongs to
```

- `grip` and `rail` are what people hold when the boat leans: **at least one within reach (0.8 m) along every way**, every 2 m in corridors, both sides of each door, each ladder.
- The crew thread publishes the exact form as `tools/boat/points.mjs` (checks files: inside the zone, feet on the floor, reachable) **before** rooms write many. Until then rooms only collect.
- Every seat, berth and workplace in `life-*.js` gets its points. New rooms don't add poses to `life.js`; they add places.

**Crew and repairs.** The rules move the repair teams (`t`, `j` above) from place to place and count the time; they don't know bodies. The crew thread gives each team its people, walks them along the same way at the same time, lets them fetch gear from `lockers.*` and `repair.aft` and do the movement of the job. Where nobody looks, nothing is drawn or posed. Who is in a compartment when it is lost goes with it (`flooded`, `team`): still and face down or out of sight, never graphic.

**Ways.** Everybody who walks aboard, player and mates too, is in one list, `aboard.people`: `{ id, at, yaw, v, r, zone }`. Passing, waiting at doors and standing aside are worked out from it by the crew thread.

## 6. E: one thing, the one that is looked at

`src/dev/aboard/targets.js`. Whatever can be touched is a record `{ id, kind, at, r, name, use, reach, off }`. `aimed()` chooses the one under the middle of the view; the word on the screen names exactly that, and E does exactly that. Nobody listens for a key of their own, and no second prompt is drawn.

`aboard.touch(name, () => [records])` adds a source of them (doors, ladders, seats, hatches, keys, cameras, repairs), asked only for the zone one is in and the next ones. Names say what will happen, in few words: "open the door to the galley", "climb down to deck 3", "turn launch key". What can't be done now has `off` with the reason, which is shown.

## 7. Light

`white`, `night`, `reserve`, and damage on top: `aboard.lightOf(zone)` gives `{ mode, power }`, power 0 to 1 by `me.dm.pw` and water. In every mode every way, ladder and door can be found without searching: low lamps and strips with a source of their own are part of the room models (`strip`, `exit` in `kit.py`), and stay on when power is 0. Nothing is brightened by a general light without a source.

## 8. Cost

- What nobody sees isn't drawn, posed or worked out. A distant boat never has an inside; a torn one shows a simple inside made for that.
- No graphics program is built in play: warm it in `aboard.js` at the start, or in `src/view/warm.js`.
- One extra picture at a time (mirror, external camera), small, at most 15 times a second for a screen, never for one that is not in view.
- The occupied control room stays at about 2 million triangles.
- Commits that add a cost say how much, measured by `npm run perf -- plan`.

**Shared shaders** (`hull.js`, `lapshader.js` and others that draw much of a picture): inside a condition read pictures with `textureGrad`, the slopes worked out before it, never with `texture2D`, `dFdx` or `fwidth`. Under Direct3D a card otherwise works out both sides of the condition for every point.

## 9. Order

1. Names, `openings.js`, `targets.js`, `sway.js` (done with this page).
2. The rules sail the new boat: its openings, compartments and length (hull thread).
3. `read.js`, `try.js`, then **one compartment hit, flooding, shut off, sealed and pumped out, playable**: the first milestone. It is the forward missile compartment `cruise`, because its rooms are finished and its loss can be survived.
4. All compartments, ballast and power, reserves; crew reactions and repair movement meet it here.
5. Wrecks, pressure, command room lost. Walking outside joins with hatches and water.
6. Measured together on the PC, reviewed independently, filmed, tried by the owner.

## 10. Second phase, after the owner's walk (2 January 2027)

What is asked: [submarine-requirements.md](submarine-requirements.md), section 9. Everything above stays valid. New or changed agreements:

| Workstream | Builds now | New files it owns |
| --- | --- | --- |
| **On the hull** | Hatches and ladders that work every time (**first**), time until a dive | as before: `hatches.js`, `topside.js`, `deck.js`, `outside.js` |
| **Damage** | The torn hull and the room behind it, water, loose things; **one compartment first, then wait for the owner** | `damage/tear.js`, `aboard/loose.js` |
| **Crew** | Movement, injured, repairing, number and routine of the crew, climbing | `crew/` |
| **Hull, water, weapons** | Inside of the sail, hatches as objects, deck, masts, every launch | as before |
| **Performance** | Weaker computers: what is drawn and moved less there | `aboard/scale.js` |
| **Submarine** | Joining, reviews, trial page, memory, room models | as before |

### Hatches and ladders

1. **One press, one action.** E counts when it goes down, never while it is held. It is given to the one target under the middle of the view and is used up by it. What a press began can't be turned round by the same press, nor by another one within 0.6 s.
2. **One owner.** The list in `hatches.js` on the captain's page decides; every other page asks and shows. No page moves a lid by itself, and a blended value from the net never becomes an order.
3. **Whoever uses a way holds it.** `hatches.hold(trunk, who)` from the moment somebody presses E for its ladder until both feet stand on the deck, the casing or the bridge; `hatches.release(trunk, who)`, and by itself when that person leaves the match. While anybody holds it, neither hatch nor ladder moves towards shut: not by a press, not by the crew, not by a door beside it. The captain's page knows the holders of all pages. One exception: while the boat goes down or the sea is near an open hatch, a hold lapses if that person hasn't moved for 8 s, so that a page that has stopped can't keep her open.
4. A way is asked for as a whole: `open`, `shut`, `moving`. Going out opens what is needed in the right order, one press for the way, not one for each lid (`way.fore`, `way.sail`, `way.aft`; where the sea is over the upper hatch only the lower one opens). A lower hatch under a shut upper one may stand open at any depth; the crew shuts it when nobody has been near for 25 s. A ladder and a door that swings in the same place take turns: the crew doesn't use the door while somebody is at the open way (`bars`), and after a door the ladder comes down again only when somebody is near.
5. **Before a dive**: all people outside are told at once, all free hatches shut together, each held one when its last user is through. With nobody outside and all shut, the dive begins in the same step. The aim is 5 to 8 s. An emergency dive warns whoever is outside and gives them 5 s, or none if it is ordered twice before the water comes.
6. Climbing: `topside.js` and `mover.js` tell where the climber is, `{ way, y, dir, phase: 'on' | 'climb' | 'off', t }`; the crew thread makes the body of it, for the player's own hands and for others. Rungs are points of `aboard/points/`. Nobody else poses a climber. The player on this page: `ship.deck.top.climber`. The others: `climber` on each person of `others()` in `game.js` (null while they don't climb), sent as one small number with their position.
7. The hull thread builds the lids as objects (hinge, seal, wheel, dogs, inside). Names, hinge and axis of the movers `hatch.fore`, `hatch.aft`, `hatch.sail`, `door.sail` stay; changes of them are agreed with the hull walk first.

### One shape for each hole

`tearOf(hole)` in `damage/tear.js` works out everything about a hole from its record alone (number, place, size, kind), so all pages and both sides of the hull agree: the outline on the hull, in the boat's metres; the tongues, each with its root, length and bend; which frames are cut and where; the crushed space behind it; and what it reaches inside, `{ part, near }`, by distance from the blow.

Everybody who draws something of it takes it from there and adds no edge, soot or hole of their own: the skin outside (`skin.py`/`coat.js`), the plate's thickness and torn metal (`wound.js`), the room (`soaked.js`), the machines (`ruin.js`), the water (`flood.js`), the patch. **What the rooms lose is cut by the same outline, and nothing black, floating or outlined stands for damage that isn't modelled.** A hole that an older version of the record describes still works.

All compartments have it since 2 January 2027, after the owner approved the missile room and the mess. The wall of the room, the plate behind it and the patch follow the hull where it narrows (`slopeAt`).

A boat that breaks: `damage/stump.js` makes each torn end from the place of the break alone, strips of both hulls, ribs, decks, pipes and cables; `outer.js` adds it when a boat is sliced, and the hull's material stops in a straight line where the strips begin (`uStump`). The rooms behind it are drawn by `damage/broken.js`.

### Loose things

- **What floats or lies about was there before.** `aboard/loose.js` holds one list for each zone: `{ id, zone, box, kind }`. The box picks the triangles of something that stands in the room already (as `chairs.js` does), and the room draws it by itself from the moment it comes loose. Nothing appears that wasn't there; barrels, balls and planks go.
- `kind` says how heavy it is and what water does with it: `floats`, `sinks`, `soaks` (floats, and goes down after a while). Paper, cloth, bottles, tins, tools and torn insulation are kinds.
- Movement reads `aboard.sway`, the level of the water and the flow through openings. It is for looks only: each page works out its own, nothing is sent, nobody is hurt by it.
- **How to list one** (built 2 January 2027): a line in `LOOSE` of `aboard/loose.js`, `{ id: 'mess.cup.1', zone: 'mess', box: [x0, y0, z0, x1, y1, z1], kind }`, in the boat's metres. The box holds the whole thing; shapes that only reach into it stay where they are; `test/submarine-loose.test.js` checks each line against the room's model. That is all a room has to do: the room takes the thing out of its own list, draws all of them in one go while they stand where they belong, and `damage/drift.js` moves them once a blow within reach or the water frees them. A thing costs one draw call only while it is loose. Good candidates are smaller than about 0.6 m and are separate shapes in the model.
- A room that lacks things that could come loose gets them from the submarine thread: name them with the place.

### Who is hurt, who repairs

- The host tells what was hit; `crew/fallen.js` works out who was hurt, the same on every page. Somebody hurt is never one of a repair team in the same moment.
- They must be told apart at a glance. Hurt: on the deck or slumped in a seat, limbs by their own weight, no tool, somebody beside them as soon as there is time. Repairing: kneeling, crouching or standing **towards the work**, a tool in the hand that fits it, the bag open beside them, hands on the place.
- Nobody lies within 1.2 m of a place where somebody works, nor across a way.
- **No body is ever turned as a whole** to lie, kneel or lean: every posture comes from the joints, with their limits, and changes along the lines of section 5.

### Number of people

40 to 55 are up and to be seen in the whole boat, the others are in their berths or behind doors. The repair teams and the stations of the game are never cut. No corridor has anybody who just stands there.

**Who wakes.** Sleepers and people off duty get up when their own compartment is in danger: a hole that is still open, water, a machine torn apart less than 90 s ago, or water next door with the door between open (`threats()` in `crew/teams.js`). They go to an emergency place that is safe or to a dry compartment, and back about 25 s after it is over. Sleepers elsewhere sleep on. Of those behind drawn curtains, who are not drawn, some come out while nobody looks into that room and fewer than 54 are up. So the way from the berths to the doors stays passable in a torn room.

**Weight and effort.** Whoever lays hands on a thing says for every picture what it costs, and it fades when nobody does: `f.load = { side: -1 left or 1 right, kg }` (the trunk leans to the other side, full at 22 kg) and `f.effort` 0 to 1 (hips up to 6 cm lower, feet apart, heavier breath). Neither changes how fast anybody walks.

### Weaker computers

`aboard/scale.js` gives one object, worked out from the chosen graphics quality: how far people move in every picture, how many loose things and drops, how often screens and cameras are drawn, size of reflections. **High stays as it is, or better.** Everybody who adds something that can be had in less reads it from there; nobody asks for the quality by themselves.

### Order

Hatches go to the trial page first and alone. Then the walk and climbing of the crew, then the one damaged compartment. Port and dry dock are being built since 2 January 2027 (`docs/naval-port-design.md`, section 0).

### The port

Names that others meet: in the snapshot `po` (the port) and `pd` (what is done to your boat there, or `null`), on a boat on the host `berth` (it is in the port's hands) and `sea` (height of the water around it), the order `{ a: 'port', do: 'ask' | 'repair' | 'stop' | 'leave' }`, the key Shift+P. Whoever asks whether a place is under water asks `docked.js`, never height 0.
