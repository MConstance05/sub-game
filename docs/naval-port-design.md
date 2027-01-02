# Naval port: rearming afloat and a working dry dock

A design of 30 December 2026, approved with changes on 2 January 2027 and being built in `src/dev/port` for the new submarine (not in the public game). Related: [damage design](submarine-damage-design.md), [architecture](submarine-architecture.md), [roadmap and decisions](submarine-roadmap.md).

**Marks:** **Confirmed**: decided by the owner. **Recommended**: my proposal. **First number**: a starting value to be changed in play. **To be tried**: needs a prototype.

## 0. Where it stands, 2 January 2027

**What the owner decided** (this goes before everything below that says otherwise):

- **A boat in the port can't be attacked:** not aimed at, not hurt, from the moment it is moored until it is towed out. Nothing stops an enemy from waiting outside.
- **The port defends itself** with SAMs against missiles and aircraft, ABMs (anti-ballistic missiles) against SLBMs, and CIWS. They can be destroyed, and very little gets through. What is destroyed stays so for the round.
- **Rounds last 25 minutes** on maps with a port. A repair team that was lost is not replaced.

- **The port is part of an island** (2 January, after the first picture): ground rises behind it, with buildings that belong there and roads between them. **Variants of the dock**: some under a large metal roof on square posts, some open. **Up to three ports** on large maps. A full detail pass over all of it.

| | State |
| --- | --- |
| Up to three ports on 8 km maps, at least 2.2 km apart, each with a dock, queue and defences of its own. A boat asks at the nearest | Built, tested (`test/submarine-port.test.js`), seen |
| Their places: the bays that the islands were made with (`land.bays` in `src/sim/layouts.js`), three on every 8 km map. `site.js` levels the yard there through `setWorks` (`src/sim/terrain.js`), on a finished floor, so that one worked out in the background gives the same ground. The island's own turf and beach run into the yard; villages and lanes stay out of it | Built, all twelve tested, each seen |
| Queue, towing, gate, loading, repair step by step, leaving in a hurry, defences, computer captains, key Shift+P, messages | Built, tested |
| Three kinds of dock: open with quay cranes, a round roof over the stern, one roof from gate to head with travelling cranes. Same rules, same times | Built, seen |
| The yard: plate shop, steel yard, warehouse, substation, offices, quarters, water tower, place for helicopters, fuel, power house, missile bunkers, gate, fence, roads, signs, goods | Built, seen by day, by night and on Low |
| A modern base for new maps (`modern.js`, the owner's wish of 2 January): a hall with rounded roof and translucent walls over the whole dock, command building of glass, control tower, radar house, domes and mast, fitting-out hall, high store, harbour cranes, batteries, heat and power, cars under solar roofs, quarters. Same dock, roads, defences and rules. A layout asks for it with `port: 'modern'` in `LAYOUTS`; then all its ports are of this kind (kind 3). Only the kind that a map uses is kept in memory | First example built, then rebuilt for even quality at the owner's request (vehicles, façades with furnished rooms, streets, gate, hall, people; seen by day and by night). It is meant as the standard for the other modern ports, once the owner approves it. No map asks for it yet. Pictures on any map: `STYLE=modern` with `tools/boat/port.mjs`, or `?nextboat&port=modern` |
| Sounds of gate, pumps, water, cranes, welding | Built, seen to play; loudness not judged by ear |
| Graphics memory: about 20 MB for everything that stands in a port (shapes, light, boat's scaffolds), shapes shared by all three | Counted from the data, not measured on the card |
| Speed with boat and port together | Open, with the next full benchmark |
| Port on the sea chart, damage to cranes and gate | Planned, not begun |

**How a player uses it** (for the guide):

1. Play on an 8 km map. Come within about 1 km of a port and a message tells its distance and bearing. Until then Shift+P gives the way to the nearest one.
2. Come within 400 m of the place in front of its gate, no deeper than 20 m and no faster than 7 m/s, with no other boat close to the dock, and press **Shift+P**. Only whoever steers the boat can ask. If the dock is taken, the port says for about how long.
3. The tugs turn the boat and tow it in, stern first. That takes about 1 to 2 minutes. From the moment it is moored nobody can hurt it or aim at it, and it can't fire.
4. Afloat, everything that is limited is filled up again: 5 seconds for a cruise or hypersonic missile, 15 for an SLBM, 6 for a torpedo.
5. If the hull is hurt when the boat asks, the dock is emptied as well: gate 10 seconds, water out 45, inspection 8, work on the hull 30 to 120 by how bad it is, water in 35, gate 12. Loading goes on meanwhile at half the pace.
6. When all is done the boat is towed out by itself. **Shift+P** in the dock leaves earlier: what is mended stays mended, the dock fills in 20 seconds.
7. An enemy may wait outside. The port shoots down most of what comes at it, and can lose its defences for the rest of the round.

**In the code.** `numbers.js` all numbers. `site.js` where they lie, and the ground. `rules.js`, `work.js`, `defence.js`, `captain.js` the host's side (`g.ports`; `g.port` is the first and says that there are some). `build.js` dock and quays, `roof.js` the roofs, `town.js` and `bits.js` the yard, `modern.js` hall, quays and the houses by the dock of the modern base, `base.js` its other buildings, `grounds.js` its roads, parking, gate and green. Three files know nothing of the base and serve any town: `facade.js` (walls, windows with rooms, doors, gutters, roofs), `street.js` (kerbs, lines, signs, fences, furniture, hedges, trees), `cars.js` (vehicles). Small shapes of the modern yard lie in fields (`fields` in `coat.js`), so that only what is near and in view is drawn. Trees and hedges use the leaves of the islands (`garden` in `plants.js`). `house.js` the builders they share, `coat.js` concrete, asphalt, grass and steel, and how shapes are stored small (`slim`), `gear.js` cranes and defences, `yard.js` people and work, `view.js` all of it together, `talk.js` words and key, `noises.js` sounds. The port nearest to the camera is drawn whole, the others with what is large. Pictures: `tools/boat/port.mjs` (PORT, LAYOUT, NIGHT, QUALITY, SHOTS).

**In the messages.** To everybody `po`, a list with one entry for each port: state, level, gate, defences. To the boat in a dock `pd`: `i` which port, `c` what is being loaded (kind, share done, number of its hatch), `y` the places mended (along the hull, angle, size, share done), or `null`. The quays are 26 m wide, not 12. An SLBM goes down out of an upright tube that the crane holds over the open silo, as on real boats, so the crane only moves from hatch to hatch.

## 1. Summary

- **One port on the larger maps, with one dock for both jobs** (confirmed). Open and full of water it rearms a floating boat. Shut and drained it repairs the hull.
- **Technically feasible** with the present ocean. Water is not simulated: the sea is cut out over the dock, and the dock has a flat water surface of its own that moves up and down. This is the one part that should be tried early, on its own.
- **Time is the difficult part, not water.** Rounds on the largest map last 15 minutes. A trip there and back with a full repair takes about as long. Either the port lies where fighting happens, or rounds on port maps get longer. **Recommended: 25 minutes, and the port at the side of the fighting area, not behind it.**
- **Recommended:** neutral, open to all, first come first served, and not safe.

## 2. What is confirmed

| | |
| --- | --- |
| P1 | One port, one facility, two modes. No separate ports |
| P2 | Afloat: the dock isn't drained. Everything limited can be refilled, step by step and visibly: people, vehicles, cranes, containers, hatches opening, SLBMs lowered into silos |
| P3 | Only what the boat has, only into positions that still exist, never above its capacity or the host's rules |
| P4 | Dry dock: line up, secure, gate shuts, water out, settle on supports, repair, water in, float, equal level, gate opens, leave. Takes much longer than rearming |
| P5 | Repairs are shown at the real places of damage: inspection, welded plates, sparks, cranes, platforms, dents and paint restored, patches removed. The hull improves step by step with the number |
| P6 | A complete repair gives hull 100%, strength, plating, no dents or holes, and full depth. **Destroyed weapons and equipment are not replaced** |
| P7 | A boat can't leave a drained or shut dock at once |
| P8 | Going there costs travel, exposure and time away from the fight. Computer boats follow the same rules |

## 3. The place

![Port from above](naval-port/port.jpg)

![Afloat and drained](naval-port/dock.jpg)

| | First number | Reason |
| --- | --- | --- |
| Dock inside | 196 × 30 m, floor 13 m under the sea's level | Takes a 171 × 13 m boat with its planes. A real covered dock for missile submarines measures 213 × 30 × 20 m |
| Water over the blocks | 11 m | The concept boat needs 9 m, so 2 m remain |
| Blocks | 1.8 m high, set for the class before it enters | Come from the class description |
| Gate | Slides sideways into the quay | Easy to understand, and shows clearly whether the way is free |
| Harbour basin | 20 m deep: surfaced only | Everybody can see who comes and goes |
| Way in | 4 to 6 kn, last 200 m | Slow enough to be a decision |
| Outside | 60 m and deeper at the breakwater | An escape by diving is about 40 s away |

**The last 200 m are steered by the port,** as with a pilot: the player gives permission, tugs line the boat up. Hitting the dock wall at 6 kn isn't a skill anybody wants to practise. Steering by hand may stay possible.

## 4. Mode A: rearming afloat

```mermaid
stateDiagram-v2
  [*] --> Lining_up: asks for the dock
  Lining_up --> Rearming: lines made fast
  Rearming --> Rearming: next item
  Rearming --> Leaving: done, or leave now (5 s)
  Rearming --> Draining: repair ordered
  Leaving --> [*]
```

| Item | First number | Shown |
| --- | --- | --- |
| Torpedoes, if limited | 6 s each | Loading hatch forward, slide, small crane |
| Cruise, hypersonic | 5 s each | Canister from a truck, square hatch opens and shuts |
| SLBM, Deep SLBM | 15 s each | Gantry crane, missile upright, lowered into the open silo |
| Anti-air, anti-missile | 2 s each | Boxes of four |
| Decoys, buoys, mines, SeaScan | 1 to 4 s each | By hand and small crane |
| Canisters | 10 s a launcher | Launcher raised |

- **Two things at a time:** one crane for large missiles, one team for small goods. An empty multipurpose boat with 12 cruise and 2 SLBMs needs about **90 s**.
- **Order:** automatic by what is missing most, or chosen by the player with a click. Leaving keeps what is already aboard. A missile hanging on the crane goes back.
- **The model decides:** an item needs its place. `canUse` from the damage design answers here too, so a destroyed silo is skipped, and the blueprint shows why.
- **Jammed hatches** can be freed here in 10 s, as an ordinary repair.
- **Torpedoes are unlimited today,** so are some others in certain settings. Nothing changes for them. Rearming only matters for what the host limits.

## 5. Mode B: dry dock

| Step | First number | What happens in the rules | What is seen |
| --- | --- | --- | --- |
| Line up | 12 s | Movement belongs to the port | Tugs, lines, people |
| Gate shuts and locks | 10 s | Boat can't leave | Gate slides, warning lamps |
| Water out | 45 s | Water level falls. Flooded rooms are emptied too | Level sinks 13 m, water runs off the hull, wet walls |
| On the blocks | within it | Boat stops floating, stands level | A last movement, creaking |
| Inspect | 8 s | List of work is made from the damage | Torches, chalk marks at each place |
| Repair | 30 to 120 s | Hull rises to 100% bit by bit | Section 5.1 |
| Water in | 35 s | Boat floats when it reaches 9 m | Foam at the valves, blocks vanish |
| Gate opens, leave | 20 s | Free again once the levels are equal | |

**Together 160 to 250 s.** Repair time: `25 s + 1 s for each lost point of hull + 5 s for each hole`, between 30 and 120.

- **Partly repaired:** the player may end the repair at any time. What is done stays done. At 60% the boat leaves with 60% and the plates finished so far.
- **Rearming in the same visit:** yes. In the drained dock the same cranes also load weapons at half speed. A visit for both takes little longer than the repair, so nobody needs to queue twice.
- **Only structure:** disabled equipment is repaired, destroyed equipment isn't (confirmed). Emergency gear that was used up is refilled, destroyed emergency gear stays lost (**recommended**, following the same rule).
- **Lost people:** a repair team that was lost isn't replaced. **Open**, decision 11 in the roadmap.

### 5.1 Repairs where the damage is

The damage is already a list: holes, dents, pressed plates, patches, torn parts, burnt paint, each with a place. The dock works through that list. That is what makes the picture believable without scripted scenes.

| Damage | Sequence | Effect on the hull |
| --- | --- | --- |
| Patched hole | Patch cut off, edge ground, plate from the crane, welded along its edge, painted | The hole's mark shrinks to nothing under the plate, then primer, then colour |
| Dent, pressed plates | Frame and jacks set, or plate replaced if deep | The dent's depth goes to zero |
| Folded length of hull | Covered by a scaffold with sheets, light behind it | Exchanged unseen: a whole section can't bend back believably |
| Burnt paint | Spray lance from a platform | Soot fades from top to bottom |
| Destroyed hatch | Cover plate welded over it | **Closed and clean, visibly not a hatch any more.** It says at a glance that the weapon is gone |

**What it needs:** one plate, one jack frame, one scaffold section of 3 m, one lifting platform, one welding effect, six movements for people (walk, inspect, weld standing and kneeling, guide a load, wave). At most four places are worked on at once, so at most about 12 people and 4 welding lights. The approved crew people wear a yard outfit.

## 6. Leaving in a hurry

| State | Fastest way out |
| --- | --- |
| Rearming afloat | 5 s to cast off |
| Gate shut, still full | 12 s |
| Draining, or drained | **Emergency flooding:** all valves, 20 s, then gate 8 s. The boat leaves with half-finished work as it is |
| Folded section open | The same, and that section stays at its old strength |

Always shown before the gate shuts: "Leaving early takes up to 30 s".

## 7. Who may use it, and is it safe?

This decides how the map plays. The consequences:

| | A. Safe harbour | **B. Neutral and exposed, recommended** | C. Belongs to a side |
| --- | --- | --- | --- |
| Idea | No attack possible inside | Anyone may enter, anyone may attack | One team, or whoever holds it |
| Good | Fair, calm to look at | Simple. The port is a place of risk and ambush. Works with 2 to 4 single players, today's main mode | Best for team matches |
| Bad | Hide there to win on time. A loser never quite dies | Waiting outside for whoever leaves | Useless without teams. Needs R21 |
| Meaning | A break | A decision | A target |

**B, with these limits (recommended):**

- **No sneaking up on a boat in the dock:** the port's own sonar warns of torpedoes and boats within 1.5 km, for whoever is docked.
- **The gate, walls and breakwater stop torpedoes.** So a docked boat is hit from above, by missiles: the attacker must come up and be seen.
- **The port has a little defence of its own,** two close-in guns that shoot at missiles and at nothing else. It thins an attack but doesn't stop one.
- **Everybody learns that the dock is taken,** not by whom. The boat gives up its secret for the repair.
- **A visit has a limit:** when work is done the boat must leave within 20 s, or the port puts it out.
- **Nuclear weapons:** as everywhere. A host who doesn't want that switches them off.

**The dock is taken?** One boat at a time. The next one waits outside and is told how long. Whoever came first keeps the place for 60 s when leaving to fight. No second dock at the start: a queue is part of its value.

**Damage to the port:** cranes, gate and pump house can be put out of action by hits, 90 s each, then they are mended by themselves. Never destroyed for good: one early strike would otherwise take the port from everybody. A jammed gate can be opened by hand in 20 s, so nobody is locked in for long.

**A boat destroyed in the dock:** it doesn't explode the port. Drained: it burns and lies on the blocks. Then the dock floods, the wreck is taken away under cover of water, and the dock is closed for 60 s. If it was rearming afloat it sinks to the dock's floor and is taken away the same way. That is cinema, and is said to be.

## 8. Time and distance

A boat runs at most 33 kn, about 17 m/s, and quieter at three quarters of that, 13 m/s.

| Distance to the port | There and back, quiet | With full repair and harbour | Of a 15 minute round |
| --- | --- | --- | --- |
| 1.5 km | 4 min | about 8 min | half |
| 4 km | 10 min | about 14 min | nearly all |
| 6 km | 15 min | about 19 min | too long |

**Recommended:** a port only on maps of 8 km and more. Rounds of 25 minutes there. The port about halfway between the middle and the edge, so on an 8 km map the farthest corner is about 7 km away and most places are within 4. On maps without it lost hull stays lost, as decided.

**Is it worth going?** A boat at 45% goes from one or two more hits to a full three. That is a whole life, for about 8 to 12 minutes without fighting. In a match of 2 to 4 players this is strong but not free. Whether it makes matches drag is **to be tried** with the times above in rules only, before any port is modelled.

## 9. Computer captains

Same times, same dock, same queue (confirmed). They choose from their own condition:

| Condition | Usually |
| --- | --- |
| Hull above 60%, weapons left | Fight on |
| Hull under 45%, enemy lost or far, port within reach at their speed | Go there quietly |
| Out of attack weapons | Go and rearm |
| Cannot hold depth, or flooding not under control | First survive: rise, stabilise |
| Port taken, or an enemy near it | Wait at a distance, or lay an ambush |
| Torpedo or missile warning in the dock | Leave if it is still faster than the hit |

Better captains judge this better. They never repair faster.

## 10. Is a drained dock possible with this ocean?

**Finding, from the code.** The sea is one large sheet of points around the camera, moved by a wave function, drawn with its own shader (`src/view/water.js`). Whether the camera is under water is asked in one place, by comparing its height with `waveHeight` (`stage.js`, `waterline.js`). Fog, light shafts and colour under water follow from that. The rules have the sea at height 0. The height of the sea comes from one function that about 15 files call, so the exception belongs inside that function and not at each caller.

| Need | Recommended way | Other ways |
| --- | --- | --- |
| **No sea inside the dock** | The sea's shader leaves out points inside up to two boxes that can be turned. The quay's edge covers the seam | A mask drawn from above (one more picture each frame). A stencil (order of drawing gets fragile with a see-through sea). Known from other games and engines, the box is the cheapest |
| **Waves at the gate** | Waves fade to nothing in the basin, over 60 m | Real reflections of waves: no |
| **Dock water** | One flat surface with small ripples and the sea's colours, at its own height | |
| **Under or above water?** | One function `seaAt(x, z)` for picture and rules: the dock's height inside the box, otherwise as today | |
| **Fog under water when drained** | Follows from the same function: below 0 m, but in air | |
| **Shore light patterns, murk on the hull** | These use a place's depth below 0. They need the same height inside the box. Three shared pieces of shader do it (`water.js`, `sealightshader.js`, `lapping.js`), used by **about 15 files that must be looked at** | The riskiest part, see below |
| **Wet walls** | A dark band above the falling level that dries slowly. The hull already has wetness | |
| **Reflections** | None in the dock beyond the simple ones | |
| **Great waves** from Deep SLBMs | Stop at the breakwater in the basin. The dock keeps its level | |
| **Water pouring in or out** | Foam at four valves, spray, sound, a swirl on the surface | Simulated water: no |

**In the rules:** the dock is a box with a level that depends only on the state and its start time, so everybody works it out by themselves. The boat's height follows the level until it touches the blocks. Walls are boxes, blocks are given by the class. The gate is one more box. **Messages:** state, start time, who, and the list of finished work: under 100 bytes at a change, nothing in between.

**Speed (estimated):**

| Seen from | Cost |
| --- | --- |
| Beyond 2 km | One simple shape, 2 to 3 parts |
| 500 m to 2 km | 15 to 25 parts, no people |
| In the harbour | 80 to 120 parts and up to 12 people, vehicles joined together |
| Under water or behind an island | Nothing |
| Files | 8 to 12 MB, fetched only with a map that has a port |
| Welding light | At most 2 real lights, already counted in every material. Others only glow |

**To be tried first, alone:** a grey box in the sea with a level that falls and rises, seen from above, from the edge at water level, and from below, by day and night. If murk or light patterns can't be tamed there, the fallback is a **covered dock**: a hall over it. That is what the real docks for missile submarines often are, it hides the seam between sea and dock, and it would even be cheaper to draw.

## 11. Smallest useful version, and then

1. **Rules only:** a marked place, times, queue. Grey boxes. Is the trip worth it?
2. **Afloat rearming** with one crane and missiles lowered into silos.
3. **Dry dock** with gate and moving level, hull restored step by step with fading marks.
4. **People, welding, scaffolds, plates.**
5. Defence, damage to the port, a second type of port.

## Sources

Order of docking and blocks: [OSHA](https://www.osha.gov/ship-building-repair/dry-docking). Pumping times: [Firgelli's worked example](https://www.firgelliauto.com/blogs/mechanisms/stone-dry-dock), 77,000 m³ in about 4 hours. Size of the covered dock at Kings Bay: [GlobalSecurity](https://www.globalsecurity.org/wmd/facility/kings_bay_trf.htm). Loading missiles in port takes two to three days: [USNI Proceedings](https://www.usni.org/magazines/proceedings/2018-07/reload-missile-shooters-sea). A damaged bow replaced in dock, in about three years: [USS San Francisco](https://en.wikipedia.org/wiki/USS_San_Francisco_(SSN-711)). Cutting water out of an area: [three.js forum](https://discourse.threejs.org/t/parametric-boat-with-dynamic-water-masking/88150), [Crest manual](https://crest.readthedocs.io/en/stable/user/clipping.html).
