# The new submarine: requirements of 2 January 2027

What the owner asked for after walking through the boat, in the order of their message, so that nothing is lost. Who builds it and how the parts meet: [submarine-shared.md](submarine-shared.md). Earlier decisions stay valid: [damage design](submarine-damage-design.md), [roadmap](submarine-roadmap.md), [new submarine](new-submarine.md), [port](naval-port-design.md).

**The public submarine is replaced only after the owner has personally tried and approved the finished version. The menu and the HUD redesign stay untouched.**

State: **–** planned, **◐** partly, **●** built, **✓** built and tested. Each thread keeps its own rows true, in the pull request that changes them.

## 1. Damage, flooding, pressure

First a complete playable demonstration of one compartment hit, flooded, isolated and stabilised. Then the whole boat. No further design document first.

| | Requirement | State |
| --- | --- | --- |
| 1.1 | Damage where the boat was really hit; compartments and systems damaged, disabled, destroyed | ◐ rules for the whole boat; holes and water seen in every compartment |
| 1.2 | Outside and inside damage agree; through a breach the inside is seen from outside and the sea from inside | ◐ seen in the forward missile room only: the hole is one and the same on both sides, and the real room is seen through it |
| 1.3 | Torn and bent metal, bare ribs, broken pipes, cables, machines | ◐ metal, frames, pipes and cables at the hole seen; burnt, torn and buckled machines with cables, smoke and sparks seen |
| 1.4 | Stays for the match. One good hit may destroy a vital system; weaker reserves start after a delay | ◐ rules |
| 1.5 | Destroyed silos, tubes, launchers stay destroyed, whatever ammunition is left | ◐ in the rules |
| 1.6 | Water comes in through breaches by place, size and depth; small leak, large leak, catastrophe look and behave differently | ◐ rules tested; three sizes played in a match; water seen in every compartment |
| 1.7 | Spreads through open doors and hatches, held by watertight doors; rises visibly: spray, flow, bubbles, floating things | ◐ rules tested; rising water, jet, spray, floating things, pumping out, and water through an open door and down a ladder seen; hatches left open to the deck let the sea in: tested, not seen |
| 1.8 | Changes buoyancy, weight, trim, list, depth control; bow and stern differ | ◐ rules tested; weight, trim and list shown in the blueprint |
| 1.9 | Damaged ballast, pumps, control surfaces matter; electrics and lamps answer to water and damage | ◐ rules; an emergency dive is slower with damaged planes; lamps flicker and fall back to lanterns; screens of destroyed desks go dark: written, not seen |
| 1.10 | Players feel a flooded compartment | ◐ water, lamps and sound where you stand, slower walking; floating where it is deep: written, not seen |
| 1.11 | Repair crews fetch gear, walk there, work believably; blocked ways, water, shut doors, casualties count | ◐ two teams of two fetch their gear, walk to the place and work there, in the time the rules give them (`test/crew-moves.test.js`, real hits); blocked by water and shut doors; casualties only as numbers |
| 1.12 | Priorities by the player, otherwise automatic; about a minute for a typical hit | ◐ rules |
| 1.13 | Computer boats: the same damage, speeds, limits, reserves | ◐ rules the same and tested; computer captains come up, blow tanks and set priorities with a player's orders only |
| 1.14 | **Hull never restored at sea.** Temporary repair stops water and mends equipment; dents and lost strength stay | ◐ rules |
| 1.15 | Port afloat for weapons and SLBMs; dry dock with lock, draining, welding crews (plan kept) | – |
| 1.16 | Command room lost with its crew ends the boat even with hull left | ◐ rules tested; seconds left and the reason are told |
| 1.17 | Eliminated, sinking, breaking apart, imploding are four different things | ◐ a lost boat stays whole and goes on by itself (fills, leans, sinks, rests, is crushed); broken by weapons and crushed by the sea are told apart. Rules tested; a lost boat, a broken one and an implosion seen |
| 1.18 | Pressure below safe depth: plates pressed between ribs, growing dents, local collapse; full implosion at zero hull | ◐ rules tested; plating pressed in between the ribs, buckles that stay, an implosion: seen in daylight; one length folding: written, not seen by itself. At the real depth it is too dark to see much |
| 1.19 | Broken boats show their real inside: decks, machines, pipes, silos, furniture. No hollow shells, no flat caps | ◐ the real rooms are drawn in both halves and in lost boats, from up to 130 m: seen. Through a large hole the real rooms are seen in every compartment |
| 1.20 | Casualties not graphic, debris, things escaping through breaches; wrecks go on by damage, water and surroundings | ◐ lost boats answer to water, ground, torpedoes and boats that run into them, rules tested; things float out through the holes: seen; people at a destroyed machine slump over it or lie on the deck, eyes shut, no blood: seen |
| 1.21 | Blueprint A (small, always) and C (large) of the new boat: water, breaches, systems, repairs, destroyed things, teams, ballast, reserves | ✓ both built and used in a match; a second player's orders for all eight watertight doors tried with two players (by E and from the blueprint, both at once, somebody in the doorway) |

## 2. Crew

| | Requirement | State |
| --- | --- | --- |
| 2.1 | Full audit: skeleton, limits, blending, reach, targets, transitions | ✓ measured by `crewaudit.mjs` and by tests, looked at in pictures |
| 2.2 | Shoulders, elbows, wrists, hands natural; hands really touch keys, controls, handles, tools | ◐ |
| 2.3 | Feet stay planted; people stand up before they walk; no sliding while seated | ● |
| 2.4 | Interrupted in every activity, above all by damage, and tested so | ● |
| 2.5 | Nobody walks through anybody; passing and waiting in narrow ways | ● |
| 2.6 | Doors, ladders, and changes between standing, sitting, walking, crouching, working | ◐ |
| 2.7 | Hair edges, skin, cloth close up where still needed | ◐ beards and moustaches end in fine points over a full shade, without new files or memory; the hairline at the temples is still a little jagged from a hand's breadth |
| 2.8 | Balance as the boat moves: lean, step, brace, hold on; seated people in their seats; not everybody by the same angle | ● in every room: who finds nothing to hold takes a step to it and goes back to work afterwards |
| 2.9 | Hits cause reactions, interruption, emergency work | ◐ |
| 2.10 | More variety on and off duty; real roles; different in battle, damage, flooding | ◐ |
The crew walks by `src/dev/aboard/crew/` (limbs, figure, ways, mind, brace). `node tools/boat/crewaudit.mjs` measures it without drawing: joints, hands, feet, jumps, meetings, with `--alarm`, `--roll` and `--jolt`, and with `--walls` arms that go through tables and walls; `test/crew-moves.test.js` keeps what must never come back. Built so far is measured only, not yet looked at in pictures or played. Still open: elbows pressed to the trunk at door wheels, points for holding on only in the missile and torpedo rooms, duties in battle. Repair teams (`crew/teams.js`) go on foot where the rules have them, with gear from the locker, and compartments that take on water empty themselves.

## 3. Outside and weapons

| | Requirement | State |
| --- | --- | --- |
| 3.1 | New references; looked at close, in play, over and under water, and standing on it | ● five further photographs; seen in the viewer, in play from 12 places over and under water and from the deck; independent review, 8 faults corrected |
| 3.2 | Shape, tiles, seams, access, sail, bridge, masts, hatches with hinges, seals and insides, fins, propulsor, drains | ● plates, screws, vents, sockets, numbers, steps; lids with frames, seals, goosenecks in brackets, wheels and dogs; fairings at the fins; shutters at the bow planes; blades, ring and cone of the propulsor; glass and a step on the bridge. Left: wear on the mast tubes |
| 3.3 | Wetness, weathering, runoff, bow wave, spray, foam, wake. Modern and maintained | ● water streams from the slots after coming up, wet rubber shines evenly, foam lies on the hull as far as the stern. Left: water off the mast heads, flags |
| 3.4 | Every weapon and device leaves from its own opening and fits it; inside and outside agree | ✓ `test/newboat-rules.test.js`; every kind watched in a recorded match (`tools/boat/deploy.mjs`) |
| 3.5 | Doors open first, real mechanics, no clipping, no change of size | ✓ one constant size for each weapon (`sizes` in `next.js`), checked against its tube; doors open first; a missile passing close to its open lid was looked at, not measured |
| 3.6 | Effects at the right place, water disturbed, damaged gear behaves so, other players see the same | ◐ no bubbles inside a tube any more; destroyed doors hang bent and burnt. Others get the same messages; not watched on a second computer. What shows through a hole belongs to part 1 |
| 3.7 | Insides of the torpedo tube doors are missing: correct, and check every other hatch | ✓ lined tubes, sleeves and ledges; all other hatches looked into, insides made for the ones for people, sail door, bridge and mast doors |
| 3.8 | Film of each launch, slow and at normal speed | ◐ the tool films all 18, slow and at normal speed; the films are made on a computer with a graphics card |

Devices: torpedoes, cruise missiles, hypersonics, SLBMs, defensive missiles, mines, countermeasures, SeaScan, radio buoys, all others.

## 4. Inside

| | Requirement | State |
| --- | --- | --- |
| 4.1 | Another pass over every compartment, from references and at a player's eye | ● every compartment gone over and built again in its final light; an independent reviewer looked at all of them together: 4 blocking faults (a sleeper's hands through the blanket, a torn towel, signs in mid-air, foot lamps on loose things) and the worthwhile ones but three are corrected. Torpedoes and the emergency diesel rebuilt after photographs since |
| 4.2 | The hatch in the missile room that leads into black: a real place behind it, or plainly an equipment hatch | ✓ it is the ladder opening to the deck below, black while that room was still being fetched; now veiled in the light of the room, and the rooms ahead are fetched earlier |
| 4.3 | E does what is looked at; clear prompts with several things near | ✓ `targets.js`: name, ring, and "or look at …" for what stands beside it; played in the browser |
| 4.4 | Every hatch and ladder: real destination, safe on and off | ✓ all 7 ladders looked at from above and below; rooms still being fetched are veiled, which was the black hole |
| 4.5 | Yellow ladder grips: clipping really gone | ✓ all 11 pairs looked at close by |
| 4.6 | Toilets with plumbing | ● all toilets, basins, showers, laundry (`toilet`, `basins`, `shower`, `washery`) |
| 4.7 | Mirrors reflect | ✓ every mirror of the living quarters (`mirrors.js`, `test/aboard-mirrors.test.js`); the player's own figure is not in them yet: it has to be drawn on layer `ONLY` |
| 4.8 | Floors by compartment: sheet, nonslip, rubber, access panels, grating, instead of small tiles | ● every room: sheet, epoxy, nonslip coat, studded rubber, quarry tiles, checker plate, gratings; no small tiles are left in the walked ways of weapon rooms, control room and living quarters |
| 4.9 | Diagrams of the boat with YOU ARE HERE, right for each place | ● one in every area: living quarters, control room, torpedo and missile rooms, after end |
| 4.10 | Flicker, gaps, floating, clipping, unfinished surfaces | ● every room searched again in its final state with doors open and shut (`tools/boat/search.mjs`, 2,756 views): one gap in a corner of the lowest torpedo deck, closed. Left: specks of a few pixels at a distance |
| 4.11 | Film at 0:23.5 of the machinery walk: camera through a yellow fitting? | ✓ yes: a battery lantern hung 1.7 m high over the walkway beside the gearbox; it is on the hull's side now, and three cables over the stern walkway lie above 2.2 m |
| 4.12 | Night and emergency light: nothing black, mood kept; strips, signs, lamps on equipment, soft reflection. Every room, corridor, ladder, door in all three | ◐ every room seen in all three lights. Share of places too dark to read by (`dark.mjs`), at night: torpedo rooms 7 to 9 %, living quarters 4 to 12, missile rooms 13 to 29, reactor passage 16, machinery 3 to 6; in emergency light 0 to 4 %. The control room is kept dark on purpose, lit by its displays |

## 5. Going outside

| | Requirement | State |
| --- | --- | --- |
| 5.1 | At the surface through every real personnel hatch; never through silos or weapon openings | ✓ both escape trunks and the sail; weapon openings are marked as none (`test/topside.test.js`), tried in the running game |
| 5.2 | Whole way modelled: open, climb out, walk on the hull, sail and bridge, back in | ● all three ways, deck, sail, bridge; tried in the running game |
| 5.3 | Moves with the boat, doesn't slide through it; waves, closing hatches, a dive that begins | ● tried in the running game, alone; two players on deck not tried |
| 5.4 | Joined with flooding: an open hatch lets water in | ● both hatches of a trunk open under water: the torpedo room filled to a quarter in about 15 s in the built page; the falling water seen and made heavier on 2 January (`WRECKS=dive` with `tools/boat/wrecks.mjs`) |

## 6. Command room

| | Requirement | State |
| --- | --- | --- |
| 6.1 | Screens with live pictures from cameras on the boat (bow, stern, sail, others), real light, weather, water, damage; nothing seen through terrain | ● built, seen in pictures and in the played page, timed: 489 frames a second with two pictures live. Seen under water and at the surface; holes in the hull and their smoke show on the bow and the stern picture. Night in the pictures not looked at by itself |
| 6.2 | Choice of camera; cost held down when far, hidden or unused | ● built: E changes the camera; nothing is drawn when nobody looks; timed |
| 6.3 | Two-key launch of nuclear missiles, invented: real keys, movement, lamps, cancelling, sound, joined with the strike map | ◐ built; the officer's walk to the key comes from the crew work |
| 6.4 | Two people in a crew; alone an officer of the crew helps. Nothing that can be done today is lost, no tedious repeats | ◐ built; a whole launch tried alone with an officer and by two people in two windows; not yet tried by the owner or between two homes |

## 7. Speed

At 3440 x 1440, High, on the owner's PC: average, slowest 1% and 0.1%, worst frame, graphics memory, loading.

| Scene | State |
| --- | --- |
| Walking inside, about 80 crew | ✓ 303 (control room looking aft) to 792 frames a second; not timed separately in night and emergency light |
| Crew moving, emergency | ◐ with the repair teams at work 301 beside the hole; the whole crew running to their places not timed by itself |
| Camera screens | ✓ 536 off, 489 with both on, no slow single picture |
| Flooding and repair; several breaches | ◐ one breach: 443 at the hit, 301 beside the hole, 749 beside the jet, 741 on the flooded deck, no slow picture over 23 ms. Several breaches not timed |
| Battle and weapon launches | ◐ |
| Walking outside | ◐ 346 before the sail, slowest picture 10.5 ms; abaft the sail not timed |
| Destruction, implosion | ◐ one lost boat: a torn end close by 220 to 243 frames a second, the break 252 to 358, an implosion 251 to 276; slowest picture 17.5 ms |
| Several boats in a multiplayer battle | – |
| Going in and out, changing stations | ✓ the first time inside costs one picture of 27 to 43 ms, once 96; rooms arriving at most 29 ms |
| Crews of the public game: 1,639 MB of graphics memory, goal 1,600, without loss of looks | – |

No detailed insides of distant boats.

## 8. Way of working

Stages without asking at each. Shared requirements first. Milestones with before and after, films, play, independent review. Reports separate built, partly built, tested, planned. The first flooding demonstration is the next large milestone.

## 9. After the owner's first walk in the trial version (2 January 2027)

These go before everything new; port and dry dock wait. Agreements between the threads: [submarine-shared.md](submarine-shared.md), section 10.

| | Requirement | State |
| --- | --- | --- |
| 9.1 | **First.** Escape hatches and ladders work every time: one press one action, nothing shuts while somebody goes in, out or climbs; every hatch, both directions, low frame rates, several players; the whole climb animated | ● all three ways, both directions, two players at once and with a depth ordered, played on the owner's computer on 2 January; the lower lids now fold down into the room, their look is being corrected |
| 9.2 | Dive within 5 to 8 s in the ordinary case, at once if all are inside and everything is shut; people return and hatches shut at the same time; emergency dive with a warning for those outside | ● goes at once if all are in; 5 s of warning in an emergency dive, hatch reached in time, too late, and second player on the ladder played; the crew at the helm no longer ends it |
| 9.3 | Damage reworked completely: thickness of the hull, torn and bent metal, structure, pipes, cables, insulation and machines behind it; holes of different shapes; inside and outside belong together; light and water right through the opening; convincing break-up with decks, rooms and machines; patches that fit; no outlines, floating parts or black objects. **One compartment damaged, flooded and repaired is shown to the owner first** | ◐ the missile room and the mess approved by the owner, now in every compartment; torn ends of a boat that breaks are new |
| 9.4 | Nothing floats that wasn't there before: no balls, no planks. Loose things come from the room and float, sink or soak | ● in every compartment |
| 9.5 | Better water: through holes and doors, down ladders, round equipment; jets, splashes, foam, surface | ● jets, splashes, water running down things and the surface, in every compartment |
| 9.6 | About 40 to 55 of the crew up and visible, others resting; routines and destinations, no standing about | ◐ 47 up at the start of a day, 54 at most when the living quarters are hit and the sleepers there get up: tested (`test/crew-moves.test.js`, `src/dev/aboard/crew/shifts.js`); waking and leaving seen on film |
| 9.7 | Movement reviewed in slow motion and at different frame rates: legs, walking, turning, stopping, ladders, hatches, kneeling, repairing, carrying, bracing, being hurt, lying, recovering, wading. Hurt and repairing people told apart at a glance. The same faults looked for on the other ships | ◐ walking, falling, lying, recovering, door wheels and repairing seen on film, walking and falling slowed. After two more films corrected and seen: arms while wading, kneeling after a knock, passing somebody hurt, turning to a ladder, climbing and getting off, room between people who run. Out through all three hatches and back in, as another player sees it: seen on film. Other ships measured, not changed: shoes slide at 0.5 to 0.7 m/s in the half second of starting and stopping and at about 1.1 m/s in turns on the spot; walking 0.03 to 0.18 m/s. They lack the footwork of `crew/figure.js` |
| 9.8 | Outside at eye level: inside of the sail and its ladder, bridge, hatches with hinges, seals and locks, deck, masts, openings; no gaps, overlaps or flicker | ◐ first part joined (inside of the sail, ladders, deck hatches, bridge, deck surface); masts, search for gaps and the independent review follow |
| 9.9 | Every weapon and device filmed in slow motion from several sides; nothing passes through anything, appears from nowhere or leaves an open hole | All 18 devices and the towed sonar looked through in pictures of their launches after the repairs (`tools/boat/deploy.mjs`); nothing found but the cable of the towed sonar, which curled (repaired, `test/towedarray.test.js`) |
| 9.10 | Weaker computers: find out why the laptop was slow (page, boat, memory, processor, crew, effects), the same build alone and in the page; eight scenes measured; High stays as good as it is | – |
| 9.11 | Sizes reported in every round: the unpublished submarine by itself **and** everything together, real first load, memory on the graphics card | ● `npm run perf -- assets` counts both; 2 January: submarine 43.4 MB, public game 35.5 MB, together 78.8 MB, first load 38.7 MB, at most 1,535 MB on the card |
| 9.12 | Later, planned only: inflatable boat and friendly boarding ([roadmap](submarine-roadmap.md), section 3) | planned |

## 10. After the first example of the new damage (2 January 2027, afternoon)

"Considerably better", but not approved for the whole boat. (Both rooms shown and approved for every compartment on 2 January 2027, 07:40 UTC, once the last faults were corrected.) **The improved missile room and a second example in a very different compartment are shown to the owner before the damage goes into any other room.**

| | Requirement | State |
| --- | --- | --- |
| 10.1 | The breach from outside looks destroyed by force: buckled plates round it, layers of the structure laid open, torn metal with its thickness, no cut-out edges | ● |
| 10.2 | Equipment, walls, cables and fittings around it are hurt as well, less and less with distance, not only at the hole | ● |
| 10.3 | Water under pressure: turbulent jets, mist, splashing off equipment, running down what is near | ● |
| 10.4 | Repairs that would hold: no timber through the missile tubes, and no opening left under the finished patch | ● |
| 10.5 | The crew carries, grips, sets and fixes the repair gear with weight and effort | ◐ done; parts lie within reach, heads stay out of bent metal and nobody stays stooped with empty hands. Left: a part may start a moment before the hand is on it |
| 10.6 | Different damage by strength of the hit, place and weapon; not the same hole again and again | ● |
| 10.7 | Crew movement is "much better"; go on with walking, ladders, arms and handling things | – |
| 10.8 | Who sleeps wakes up in an emergency that threatens their compartment | – |
| 10.9 | Towards 1,600 MB of graphics memory without lowering High | ● at most 1,535 MB since pull request 202 (packed sea animals) |
