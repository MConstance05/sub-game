# Submarine damage, flooding and systems blueprint: design

The final design after the owner's review of 30 December 2026. **Building was ordered by the owner on 2 January 2027**, for the new submarine with its seven compartments: [requirements](submarine-requirements.md), [names, state and messages](submarine-shared.md). Where this design speaks of six rooms and of today's model, the description of the new boat (`src/dev/boats/next.js`) takes their place; its rules and first numbers stay.

How to read the marks:

- **Confirmed**: decided by the owner. Section 2 lists everything.
- **Recommended**: my choice. Not approved by itself.
- **First number**: a starting value, to be changed in play.
- **Measured**: found by reading or running the present rules, or a scratch model of the new ones. No speed was measured, as agreed.

Belongs with: [architecture](submarine-architecture.md), [today's model](submarine-model-assessment.md), [naval port](naval-port-design.md), [roadmap and decisions](submarine-roadmap.md).

## Contents

1. [Summary](#1-summary)
2. [What is confirmed](#2-what-is-confirmed)
3. [What the game does today](#3-what-the-game-does-today)
4. [The options, and the one chosen](#4-the-options-and-the-one-chosen)
5. [Rooms](#5-rooms)
6. [Components and local damage](#6-components-and-local-damage)
7. [Looks and function always agree](#7-looks-and-function-always-agree)
8. [Flooding, weight and trim](#8-flooding-weight-and-trim)
9. [Power and failures that spread](#9-power-and-failures-that-spread)
10. [Repair and damage control](#10-repair-and-damage-control)
11. [Crush depth and implosion](#11-crush-depth-and-implosion)
12. [The blueprint](#12-the-blueprint)
13. [Play, balance and realism settings](#13-play-balance-and-realism-settings)
14. [Technical design](#14-technical-design)
15. [What can be built before the new layout](#15-what-can-be-built-before-the-new-layout)
16. [Testing and debugging](#16-testing-and-debugging)
17. [Losing the boat](#17-losing-the-boat)
18. [Risks](#18-risks)

## 1. Summary

**Today damage is mostly one number.** A torpedo hit takes 37 of 100 hull and breaks one or two of four systems, but damage control clears everything after 4 seconds. Where the boat was hit matters little, and a missile hatch that has visibly been blown away still fires.

**The design:** the boat has watertight rooms and components at the places where the model has them. A hit damages what is near it. Holes let water into a room, faster the deeper the boat is. Water makes the boat heavy and tips it. Repair teams work by themselves, and the player may point them at something. What the sea or an enemy took from the hull never comes back at sea.

| Question | Decision |
| --- | --- |
| Simulation | Rooms and components with simple formulas for water. No fluid simulation |
| A typical hit | About a minute until the boat is stable again. Automatic |
| Hull | Never restored at sea, only at a naval port |
| One good hit | May destroy a vital system for the match. Emergency reserves are separate equipment that can be lost as well |
| Command room | Lost with its crew to flooding that can't be stopped: the player is out, even at 60% hull |
| Blueprint | A small side view always on the screen, and a large damage board. Key open |
| Computer boats | Exactly the same rules and repair speeds |
| Layout | Six rooms and 71 parts stand for today's model only. The new layout decides |

![The damage board](submarine-damage/board.jpg)

*Concept picture over a real picture of the game. The drawing isn't in the game.*

## 2. What is confirmed

| | |
| --- | --- |
| C1 | As realistic and convincing as practical. Deliberate game choices and fictional equipment stay. Conflicts are named and the owner decides. Complicated systems are made easy by automation, not left out |
| C2 | Playable by one person, with several stations possible later |
| C3 | **About a minute** as the first target for recovering from a typical repairable hit. Single times depend on severity, complexity, access, flooding, power, teams, further damage and supporting systems |
| C4 | Automatic damage control with optional priorities. New damage makes work, and may interrupt or undo repairs. No general waiting time |
| C5 | **Hull and structure can't be restored at sea under any circumstances.** 45% stays at most 45% until a port. Lower safe depth and weakness stay too |
| C6 | Marks stay: impacts, dents, buckled plates, patches, burns, torn parts, lost equipment, places of holes |
| C7 | Single components can be damaged, disabled, under repair, destroyed, or in emergency operation. **Vital systems may be destroyed by one good hit.** No rule that demands several. Destroyed stays destroyed for the match |
| C8 | Reserves are separate, reduced, delayed, with a place and a state of their own. They may be lost. They never bring back destroyed weapons. Recovery isn't guaranteed |
| C9 | **Catastrophic loss of the command room and its crew eliminates the player,** whatever the hull says. A survivable hit there stays recoverable. The reason must be understandable. The wreck goes on moving, tilting, sinking and may implode |
| C10 | Flooding by rooms, with doors, pumps, holes too big to close, rooms that must be given up. The number of rooms is open |
| C11 | The boat answers physically: weight, trim, ballast, depth control, emergency surfacing, uncontrolled descent |
| C12 | Pressure damage in growing steps, from creaking to folding of single parts at very low strength, and implosion at zero that respects earlier damage. An outer dent isn't automatically a hole |
| C13 | Model, simulation and actions always agree. A destroyed place is unavailable by key, map, Strike Plan, automatic defence, computer captains, rearming and messages |
| C14 | Blueprint: layout A small and permanent, layout C as the large board, drawn from each boat's real layout. Key left open |
| C15 | Computer submarines have identical physics, repairs and limits. Difficulty comes from thinking |
| C16 | Six rooms and 71 parts are provisional. Most building waits for the new layout |

Decided earlier and still valid: two to three hits sink a boat. The safe depth is 330 m above 85% hull, falling to 150 m. Repairs start by themselves. The game is authentic but easy to pick up.

**All numbers in this document are first numbers.** They were set by me and approved only as a starting point.

## 3. What the game does today

### 3.1 Rules

| Subject | Today | Where |
| --- | --- | --- |
| Hull | One number, 100. At 0 the boat is lost | `hurt` in `src/sim/game.js` |
| Hit | Takes hull, adds flooding, breaks one system (55%) or two (45%) of engine, sonar, tubes and rudder. The choice depends on bow, middle or stern | `strike`, `systemsAt` |
| Broken system | Weaker for 35 s: engine half speed, rudder 40% turn, tubes reload at 45%, sonar no ping and shorter hearing | `SYSTEM_REPAIR`, `moveSub` |
| Flooding | One number from 0 to 3 for the whole boat. Costs 0.42 hull a second per step and pulls the boat down | `FLOOD_TIME`, `moveSub` |
| Repair | Starts by itself: 4 s, then **everything** is mended at once. Ready again after 60 s | `DAMAGE_CONTROL` |
| Depth | The limit falls with the hull. Beyond it 0.6 to 2 hull a second are lost | `crushDepthOf` |
| Looks | Up to 6 holes and 8 dents, drawn by the hull's shader. Holes show ribs, decks and machinery inside | `hullmarks.js`, `view/hull.js`, `view/interior.js` |
| Implosion | The whole hull folds in a third of a second, then lies in two halves | `view/stage.js`, `view/breakup.js` |
| Computer boats | No damage control. Never surface when hurt | `captains.js` |

### 3.2 Measured with the present rules

- One torpedo leaves the boat at 63%. Tubes broken and flooding last **4 seconds**, then all is well.
- A second hit 19 s later, while damage control recharges: tubes out for 35 s, flooding for 32 s, which costs 6.7 hull.
- The hatches: of 20,000 random holes 9.4% uncover at least one hatch, most often anti-air (5.0%), decoys (3.5%) and mines (2.2%). Up to five at once. **Every one of them still works.**
- Holes are pushed sideways off the deck (`offSail`), so an average hole never reaches a cruise hatch, a silo, a torpedo tube or an anti-missile hatch. It was done so that no hole cuts through the sail. It also means that today no silo can look destroyed.
- A seventh hole removes the oldest. Were a hatch tied only to its hole, it would come back whole.

### 3.3 What is already there to build on

- `src/sim/shipwreck.js`: ships with six holds, watertight walls, leaks, pumps, list and trim. The same kind of rules, already in play.
- `src/sim/shipparts.js`: parts with their own health, a curve for how well a hurt part works, repair teams that take the worst first, and one digit a part in the messages.
- `src/sim/ports.js`: one source for the place of every hatch, used by the rules, the model and the port panel.
- `src/view/interior.js`: ribs, decks, seven bulkheads with round doors, tubes, silos, reactor and engines, at fixed places.
- The model names every hatch, rudder, plane, mast, the launcher and the rotor as separate moving parts.
- The hull shader already leaves the frames standing proud in a dent. That is the look wanted for "skin pressed against ribs".

## 4. The options, and the one chosen

### 4.1 The simulation

| | A. Extend today's four systems | **B. Rooms and components** | C. Detailed physical simulation |
| --- | --- | --- | --- |
| Idea | More systems, longer repairs, still one flooding number | Six rooms with a water level, about 70 components with a place and health | Pipes, air pressure, water surfaces and circuits, perhaps particles for water |
| Place of a hit | Bow, middle or stern | The components near it | Exact |
| Tubes one by one | Yes, as a list | Yes | Yes |
| Trim, progressive flooding | No | Yes | Yes |
| Understandable | Very | Yes, water and a drawing explain themselves | Hard. Causes are hidden |
| Cost to compute | None | A few hundred sums a step, far below what one torpedo costs (estimate) | Real, for every boat on the host |
| Traffic | Same | About 2 kbit/s while damaged (estimate) | High, or guests see something else |
| Work | Small | Medium to large, in phases | Very large |
| Fits later | Would be thrown away | Classes, crews and first person use the same description | Same, but at a price nobody asked for |

**Chosen: B** (the owner approved the direction). It meets every confirmed wish, and the game already runs the same pattern for ships. A fails C6 and C8. C buys accuracy that a captain outside the boat can't see. B can be made finer later, one room at a time, if first person ever needs it.

### 4.2 How destroyed parts are drawn

| | Verdict |
| --- | --- |
| More holes and dents in the shader's list | No. Every pixel of the hull goes through the whole list, so it costs all the time and for every boat |
| A painted damage texture for each boat | Good later. Unlimited marks at a steady cost, but new tools and texture memory. Take it if six holes prove too few |
| **Torn parts at the hatches, together with today's six holes** | **Recommended.** A destroyed hatch gets a torn rim, an open dark tube and a bent or missing lid. It stays for the match, whatever happens to the list of holes |

### 4.3 The blueprint

Three layouts were drawn. The owner chose **A for the small permanent view and C for the large board** (section 12). Technique: **SVG**, like the port panel. The parts are few, clickable and sharp at any size.

## 5. Rooms

**Provisional (confirmed).** These six rooms describe today's model. The [concept hull](submarine-architecture.md#3-a-concept-hull-with-room-for-people) has seven, other classes will have three to seven. **The rules read a list of rooms and never a number.**

![Rooms on the present model](submarine-damage/rooms.jpg)

The model has bulkheads at z = −43.5, −36.9, −23.5, −6, 17.6, 28.2 and 45 m (`ROOMS` in `interior.js`; minus is towards the bow). They give six watertight rooms and two ends that are open to the sea, as on real boats. The volumes are worked out from the hull's shape, less 45% for machinery (**recommended**).

| Room | From, to (m) | Water it can hold | What is inside |
| --- | --- | --- | --- |
| *Bow, open to the sea* | to −43.5 | – | Bow sonar, forward ballast tanks |
| 1 Torpedo room | −43.5, −36.9 | 279 m³ | Four tubes and their reloads, compressed air for blowing the tanks |
| 2 Forward missiles | −36.9, −23.5 | 574 m³ | 12 cruise tubes, 8 anti-air tubes, SeaScan tube |
| 3 Control | −23.5, −6 | 750 m³ | Top deck: control and sonar room. Middle: crew. Bottom: batteries, trim pumps. Above: periscope, satellite mast, sail planes, radio buoy |
| 4 Missile room | −6, 17.6 | 1016 m³ | 16 silos, flank sonar on both sides, middle ballast tanks |
| 5 Reactor | 17.6, 28.2 | 418 m³ | Reactor, 6 anti-missile tubes, deck launcher and its canisters |
| 6 Engine room | 28.2, 45 | 364 m³ | Two generators, switchboard, turbines, decoy launcher, 2 mine ports, aft ballast tanks |
| *Stern, open to the sea* | from 45 | – | Rudders, stern planes, shaft, propeller, towed sonar |

Every area in the request has a place. Crew, electrics and ballast are not rooms of their own because the model has no bulkhead there. They are decks and components inside a room. That is also useful: **water fills a room from the bottom**, so in the control room the batteries go first, the crew space next, the control room last.

**Wider or narrower division.** Fewer, larger rooms would make every hit feel the same. More, smaller rooms would have walls that the visible interior doesn't show, and would break C5.

![Where a hit lands](submarine-damage/breaches.jpg)

**Outer hull and pressure hull are not the same (confirmed).** Only a hole in the pressure hull floods a room. A dent outside costs strength at that place, perhaps a hatch and some silence. A torn tank costs lift at its end of the boat. A hit on a bulkhead opens both rooms.

## 6. Components and local damage

### 6.1 The list

71 components for today's model (**provisional**):

- **Hatches and tubes, 48 one by one:** 4 torpedo tubes, 12 cruise, 8 anti-air, 16 silos, 6 anti-missile, 2 mine ports. Each has a tube and a lid. A bent lid is the repairable state ("jammed"), a torn tube the final one.
- **Launchers and gear:** deck launcher (lift, turntable), decoy launcher, SeaScan tube, towed sonar. The radio buoy's hatch can be added the same way.
- **Sensors:** bow sonar, flank sonar left and right, sonar room, periscope, satellite mast.
- **Movement:** turbines, propeller, rudders, stern planes, sail planes.
- **Boat:** reactor, two generators, switchboard, batteries, control, trim pumps, compressed air.

**Asked for as well, and how they fit:**

| | In the list as |
| --- | --- |
| Torpedo loading gear | One part. Without it tubes fire what is in them and can't be reloaded |
| Missile hatch and silo | Two values of one place: the tube and its lid |
| Navigation equipment | One part in the control room. Without it the own position on the map drifts slowly and Strike Plans need a satellite report first |
| Communications | Satellite mast, radio room, buoy. Each alone is enough for a link, slower |
| Electrical distribution | Switchboard, and one cable run through each bulkhead at the most |
| Ballast | Tanks forward, middle and aft, blow valves, air bottles, trim pumps |
| Doors | Each door: open, shut, jammed open, jammed shut, torn. A bent frame leaks |
| Crew spaces | No part. They matter through people (section 17) |

**On radar:** the boat has no radar of its own in the game today. The radar plane is linked through the radio buoy, and the mast brings the satellite and aircraft link. So "radar" becomes the satellite mast here. If the boat ever gets a radar mast, it is one more line in the list.

### 6.2 States

```mermaid
stateDiagram-v2
  [*] --> Operational
  Operational --> Damaged: hit, pressure or shock
  Damaged --> Disabled: health under 40
  Operational --> Disabled: under water or no power
  Damaged --> Repairing: team arrives
  Disabled --> Repairing: team arrives
  Repairing --> Operational: done
  Repairing --> Damaged: interrupted, keeps half the progress
  Damaged --> Destroyed: health 0
  Disabled --> Destroyed: health 0
  Destroyed --> [*]: for the match
```

| State | Works | Repair at sea |
| --- | --- | --- |
| **Operational** | Fully | – |
| **Damaged** | About 60% to 100%, more slowly or less precisely | Yes |
| **Disabled** | Not at all. Also without power, or under water | Yes. Without other damage it returns with the power, or 10 s after the water is gone |
| **Repairing** | As before the repair, and visible as work with a time | – |
| **Destroyed** | Never again this match | No. Not at the port either |
| **Emergency operation** | The *function*, not the part: a reserve does the work, reduced | The main part may be repaired meanwhile, unless destroyed |

**Weapon places** have two things to say, and the board shows both:

| The place | What is in it |
| --- | --- |
| Intact · damaged (opens slowly) · **jammed shut** · **jammed open** · mechanism disabled (no power, no pressure) · under repair · destroyed | Loaded · empty after launch · being loaded · launching |

- **Jammed shut:** can't fire. Repairable.
- **Jammed open:** can't fire. The boat is louder and slower to turn, and a missile inside is spoiled by the sea. Repairable, but the missile is lost. If it can't be shut the tube is a possible leak: deeper than 200 m it lets water in slowly.
- **Temporary or for good is always visible at a glance:** amber with one stroke, or red with a cross.

### 6.3 What a hit does

1. The place on the hull is found, as today (`hullPoint`).
2. Hull falls by the weapon's damage, as today. The struck room also loses **local strength** (section 11).
3. Hatches inside the visible hole are destroyed. This is a matter of shape, not chance (section 7).
4. Other components within the weapon's **reach** lose health: `force × (1 − distance ÷ reach) × 0.45 behind a bulkhead × protection × 0.7 to 1.3 by chance`.
5. A hole is made in the room, sized by the weapon and the force.

Earlier damage counts by itself: health that was lost is missing at the next hit, and a boat with little local strength holes more easily.

| Weapon | Hull, as today | Reach | Force | Hole | Character |
| --- | --- | --- | --- | --- | --- |
| Torpedo | 37 | 8.5 m | 230 | 0.35 m² on average (17.2) | One room, badly |
| Needle | 42 | 5 m | 300 | 0.25 m² | Small and deep: likely to destroy one thing |
| Cruise missile, hypersonic | 62, 58 | 10 m from above | 200 | 0.35 m² within 40 m, as today | Deck, hatches, launcher, masts |
| Mine | 37 | 16 m, weaker | 110 | 0.15 m² | Many things a little |
| Canister | 21 | 5 m | 120 | 0.1 m² within 14 m | Hatches and masts |
| Aircraft guns, close-in gun | small, as today | 2 m | 25 | None | Scratches masts, lids and launcher near the surface |
| Destroyer gun | 6 | 3 m | 90 | 0.05 m², sometimes | Masts, sail, launcher |
| Nuclear, from afar | as today | Whole boat | 30, everywhere | Leaks only | Shock: power drops for up to 8 s |
| Nuclear, close | 125 and more | – | – | – | Lost, as today |
| Collision, grounding | up to 35, as today | 6 m at the place struck | 120 | 0.1 m² if hard | Bow sonar when ramming, planes and rudder when touching the floor |

**No artificial limit for vital systems (confirmed).** Whether a part survives depends on place, force, distance, walls and its own **protection** (`guard`): how well it sits on its mounts and behind machinery. Protection is a number of the part, the same for everybody, and it replaces my earlier rule that one hit can't destroy a vital system.

**Measured with a scratch model** of these rules (4,000 random boats, torpedo hits spread evenly along the hull, not part of the repository):

| | After 1 hit | After 2 hits |
| --- | --- | --- |
| Components damaged | 4.0 | 7.5 |
| Disabled | 1.3 | 2.6 |
| Destroyed | 1.4, of which 1.0 are hatches | 2.9, of which 2.0 are hatches |
| Boats that have lost a vital system for good, no protection | 25% | 44% |
| The same with protection 0.8 (**recommended**) | 15% | 29% |
| With 0.65 | 7% | 16% |

Two of three torpedo hits destroy no hatch, 14% destroy one, 9% two, 1% ten or more. Of 71 components about 64 still work fully after one hit.

**Recommended:** protection 0.8, so about one torpedo hit in seven costs something vital for good. That is a loss one remembers, and not the normal case.

### 6.4 Emergency reserves

Confirmed: real equipment, with a place, a delay and a state. They give a chance, no promise. First numbers:

| Function | Reserve and place | Starts | Gives | Limits |
| --- | --- | --- | --- | --- |
| Power | **Batteries**, under the command room | At once | Helm, pumps, sonar listening, one weapon at a time | 90 s with everything, 4 min with only the helm and pumps |
| Power, longer | **Diesel**, auxiliary machinery (today: reactor room) | By order, 15 s | 40% | Only at the surface or periscope depth. Loud, visible |
| Movement | **Emergency motor**, auxiliary machinery | By itself after 8 s | 6 kn | Runs on the batteries: 5 min. Needs the shaft and propeller. A lost propeller leaves the boat drifting |
| Steering | **Hand steering**, stern | By itself after 6 s | 40% of the turn | Needs one repair team as long as it is used |
| Depth | **Sail planes and trim tanks** | At once | 50% of the climb | Planes need speed above 4 kn |
| Pumps | **Emergency pump**, in the middle | By itself after 5 s | One third | Batteries or diesel |
| Blowing the tanks | **Second set of air bottles**, aft | By order | One more blow, half the lift | Once |
| Seeing | **Flank and towed sonar** | At once | Listening only, 45% to 60% | No ping. Slow with the array out |
| Position, link | **Compass and buoy** | At once | Course and depth. Map without own fixes | Buoys are counted |
| Control | **Second helm**, engine room | By itself after 10 s | Speed, course, depth. No weapons | Only when the control room is *out of order*, not when its crew is lost (section 17) |

- Each is one component in the list, with `replaces` in the description. The same hits, water and power rules apply.
- **By itself or by order:** whatever keeps the boat alive starts by itself. Whatever makes noise, needs surfacing or is used up is the player's word.
- **Weapons have no reserve (confirmed).** The other weapons are the reserve.
- **All reserves gone** is possible: a boat that can't steer, rise or stop the water. Then the game says so early: "No power, no reserve. The boat can't be held." The player may leave the boat (section 17).

### 6.5 Weapons and their hatches

- A destroyed tube keeps its missile out of the count: stock falls by what was in it. Refills in practice, and rearming at a port, skip destroyed tubes.
- Weapons that take "the next hatch" (cruise, anti-air, anti-missile, mines) skip a jammed or destroyed one. The order otherwise stays.
- A jammed silo refuses with a reason: "Silo hatch is jammed, being repaired". A destroyed one: "This silo is destroyed".
- A silo that is hit while its missile is in preparation stops the launch. **Nothing explodes inside the boat** (recommended): a real danger, left out on purpose, because a lucky hit that ends a match isn't fun.
- A tube under water inside still fires. Missile tubes are closed vessels. Only torpedo tubes can't be **reloaded** while their room is more than half full.

## 7. Looks and function always agree

C6 and C13 are kept by construction, not by care:

1. **One function decides.** `portsUnder(mark)` in the rules works out which hatches a hole covers, with the same shape the shader uses. Those hatches are destroyed. The view is told, it never decides.
2. **It also works the other way.** A hatch destroyed by blast, without a hole over it, gets the torn part at its place. So a dead tube always looks dead.
3. **The torn part stays.** It hangs on the component and not on the list of six holes, so it can't be healed by a seventh hole.
4. **When all six holes are taken,** a new one enlarges the nearest instead of removing the oldest.
5. **Holes may reach the deck.** `offSail` keeps protecting the sail, and no longer the hatches.
6. **Repaired means visible as well.** A closed hole stays a scar with a plate over it and no more bubbles. A jammed hatch stands crooked and closes when repaired.
7. **A test proves it:** thousands of random hits, and every hatch that the picture's formula uncovers must be destroyed in the rules, and the reverse.

**At sea nothing outside becomes new again (confirmed).** What a repair changes, and what it doesn't:

| | After repair at sea | After the dry dock |
| --- | --- | --- |
| Hole | A patch with an edge and bolts. No bubbles | Smooth, painted |
| Dent, buckle | Stays | Gone |
| Burnt paint | Stays | Gone |
| Jammed hatch | Closes, scratches stay | Like new |
| Destroyed hatch or part | Stays destroyed, edge a little tidied | Closed with a plate, still not a hatch |

Six holes and eight dents are what the shader keeps today. With damage that stays for a whole match this will be too few. **Recommended:** when the new outside is made, marks go into one small damage picture for each boat near the camera (about 1 MB), and the shader's list serves only the newest ones.

| Destroyed | What is seen |
| --- | --- |
| Cruise, silo, anti-air, anti-missile hatch | Lid gone or bent, torn rim, dark burnt tube. One set of parts in four sizes |
| Torpedo tube | Outer door torn off, plating bent outwards |
| Deck launcher | Stays crooked at the height and angle it had, one rail broken. Lies in its well if stowed |
| Periscope, satellite mast | Broken stump |
| Rudder, stern plane, sail plane | Part of the fin missing, jammed at an angle |
| Propeller | Blades missing, wobble, rattling noise others can hear |
| Bow sonar | Dent in the dome, rubber skin torn away |
| Towed sonar | Cable end trailing |
| Machinery inside | Sparks and smoke behind an open hole. Otherwise only the blueprint and the sound tell |

## 8. Flooding, weight and trim

### 8.1 Water coming in

The real formula for water through a hole costs almost nothing: `flow = 0.6 × area × √(2 × 9.81 × depth)`. It gives the most useful tactical rule by itself: **deep water comes in faster, so climbing helps.**

```mermaid
flowchart LR
  Hit --> Hole[Hole in one room]
  Depth --> Hole
  Hole --> Water[Water level in that room]
  Water --> Parts[Parts below the water fail]
  Water --> Weight[Boat heavier]
  Water --> Trim[Bow or stern down]
  Water --> Next[Seeps through a weak bulkhead or an open door]
  Teams[Repair teams] -- close --> Hole
  Pumps -- empty --> Water
  Power --> Pumps
  Weight --> Sink[Sinks unless speed, trim tanks or blowing hold it]
  Trim --> Sink
```

**First numbers:** two teams need 8 s together to reach a hole and 15 s to close a torpedo's hole. All pumps together move 1.5 m³ a second.

### 8.2 What that gives

**Measured in the scratch model:** highest water in the struck room, and seconds until the boat is dry.

| Depth | One hit, torpedo room | One hit, engine room | Torpedo and missile room at once | Nobody repairs or pumps |
| --- | --- | --- | --- | --- |
| 20 m | 12%, 40 s | 9%, 40 s | 17% and 9%, 125 s | Full |
| 60 m | 29%, 72 s | 22%, 72 s | 41% and 16%, 219 s | Full |
| 120 m | 45%, 102 s | 35%, 102 s | 65% and 23%, over 4 min | Full |
| 200 m | 62%, 133 s | 47%, 133 s | **100%** and 28%, over 4 min | Full |
| 300 m | 78%, 164 s | 60%, 164 s | **100%** and 31%, over 4 min | Full |

These are holes of ordinary size (0.35 m²). One such hit is always survivable. Two at depth cost a room. Bigger ones: 8.3 and 17.2. Climbing from 120 m at 2.5 m/s right after the hit gives 40% instead of 45%, so it helps but isn't a cure.

"Dry" times grow long with two rooms. That is wanted: the boat fights on, heavy and loud. If it drags in play, pump strength is the number to change.

### 8.3 Hatches between rooms

- Doors shut by themselves 2 s after a breach (**recommended**). Real boats run with them shut in action.
- An open door lets water through to the level of the neighbour. The player may open or shut a room by hand, for one reason: opening a dry neighbour spreads the weight and saves parts that are about to go under.
- A room that is full presses on its bulkheads. Deeper than 200 m the neighbour gets a slow leak, less than the pumps can move. Two full rooms side by side at that depth overcome them. That is progressive flooding, with warning.
- **Holes have a size, and size decides (confirmed):**

| Hole in the pressure hull | At sea |
| --- | --- |
| Seep, under 0.05 m² | Pumps manage alone |
| Up to 0.5 m² (a torpedo makes 0.35 on average) | Teams can close it: about 8 s to get there and 3 s for each 0.07 m² with both teams |
| Over 0.5 m² | **Can't be closed at sea.** Only a smaller depth helps, or giving up the room |

- **Giving up a room:** doors shut for good, teams get out in time if they have 5 s, what is inside is lost for the match. It happens by itself when the water can't be won and the neighbours are in danger, or by order. The board shows it hatched and shut.
- **A jammed or torn door** can't be shut. Then the next bulkhead is the border, and two rooms are lost instead of one.

### 8.4 Weight and trim

- 1 m³ is about 1 t. Trim tanks take up **200 t** by themselves.
- Beyond that the planes must carry the rest: **35 t for each knot**, at most 700 t. A heavy boat has to stay fast, and fast is loud. This is the main tactical price of flooding.
- What isn't carried sinks the boat, 1 m/s for every 200 t, at most 3.5 m/s.
- Blowing the tanks gives 900 t of lift.
- Trim: `angle = 12° × tanh(moment ÷ 24,000 t·m)`. A boat that is lost may reach 25°.

| Flooded completely | Weight | Trim | Holds its depth |
| --- | --- | --- | --- |
| Torpedo room | 279 t | Bow down 5° | From 3 kn |
| Forward missiles | 574 t | Bow down 7° | From 11 kn |
| Both | 853 t | Bow down 10° | From 19 kn |
| Missile room | 1016 t | Stern down 3° | Not by speed alone: sinks 0.6 m/s at full speed. Blowing holds it |
| Missile room and both forward | 1869 t | Bow down 9° | Lost, slowly. Time to fire, call it, or reach a shallow floor |

**Trim is felt but doesn't annoy (recommended):** the boat really stands at that angle, for everyone who sees it. The camera follows with a third of the angle, at most 4°, slowly, and can be set to level. The aim stays level: the crew corrects for the trim. Climbing against the trim is slower, with it faster. SLBMs refuse beyond 10°, and tubes reload at half speed beyond 8°. Below 5 kn a tilted boat turns 30% worse.

**Who holds the depth?** Three layers, so that physics can be real and steering stays simple:

1. **The body:** weight, lift and trim act always, for every boat.
2. **The automatic crew:** trim tanks, planes and speed advice keep the ordered depth as long as they can. The player only orders a depth, as today. As parts fail, this layer gets weaker by itself: planes gone means slower, pumps gone means no more balance, power gone means none at all.
3. **The player** sees what is needed: "Holds depth from 14 kn". Below that the boat sinks, visibly and with a number.

| State | Felt as |
| --- | --- |
| Depth holding gone | The boat drifts up or down 0.3 to 1 m/s, corrected by hand |
| Diving planes gone | Changes depth only through tanks, slowly |
| Tanks torn or no air | Can't blow. Climbs only with speed |
| Can't dive | A boat with torn tanks full of air, or a hatch that doesn't shut: it stays up |
| Uncontrolled descent | Nose down, faster and faster, creaks, a countdown to the safe depth |

**Hull no longer drains from flooding.** Today flooding takes 0.42 hull a second. That would punish twice. Instead a heavy boat sinks past its limit and the pressure does the damage.

### 8.5 Emergencies

| Order | Key | New meaning |
| --- | --- | --- |
| Blow the tanks | Shift+Space, as today | Lift of 900 t. Needs compressed air. Half as strong below 250 m |
| Dive | Shift+C, as today | Takes 900 t in. Refused while the boat is too heavy to stop again |
| Shut everything | Click in the blueprint | All doors shut, no team changes rooms |
| Level the boat | Click in the blueprint | Pumps water between trim tanks: halves the angle in 15 s, slows the pumping meanwhile |

At the surface, holes above the waterline take no water. Surfacing a badly hurt boat is a real way out, and shows it to everyone.

## 9. Power and failures that spread

**One simple balance (recommended).** Each generator gives 50%. Batteries carry everything for 90 s, or the helm and pumps for 4 minutes. After that only the diesel helps, at the surface (6.4). When power is short the boat switches things off by itself, in this order: launcher lift, active sonar, faster reloading, half of the pumps. Helm and the emergency motor are always last. The player sees one number and may do nothing about it.

| Cause | Effect | Warning and way out |
| --- | --- | --- |
| Water reaches the batteries (25% in the control room) | Batteries off | 10 s warning. Pump out, then they return |
| Water reaches the generators (45% in the engine room) | Generators off, then batteries | The same |
| Torpedo near the reactor | Reactor shuts down for 20 s, batteries carry on | Restarts by itself. Never a nuclear accident |
| Close nuclear blast | Short circuit, 3 to 8 s without weapons and sonar | Returns by itself |
| Compressed air gone | Blowing is weak | Depth is more dangerous |
| Rudder or planes jammed | The boat pulls to one side for up to 6 s | Emergency steering takes over |
| Switchboard gone | Power for weapons halved | Repair, or for the match if destroyed |

**Limits on spreading:** each step needs at least 10 s, has its own warning, and can be stopped. No failure starts a third one within 20 s. Fire on board isn't in the request. It would fit as one more thing in a room later.

## 10. Repair and damage control

### 10.1 Three different things

| | Where | Hull number | Looks |
| --- | --- | --- | --- |
| **Damage control:** seal, pump, shut off, keep steady | At sea | **Never changes** | Patch |
| **Repair of equipment:** hatches, pumps, generators, planes | At sea | Never changes | Works again, scratches stay |
| **Restoring structure:** plates, frames, strength, depth | Only in the [dry dock](naval-port-design.md) | Back to 100% | New |

**On maps without a port lost hull is lost for the match (confirmed).**

### 10.2 Teams that know what to do

Two teams in the multipurpose boat, one with its home forward and one aft. Other classes have one to three. Without an order they take the most urgent job: `danger to the boat × chance to win ÷ time needed`.

**How long a job takes:**

`time = basic time × severity ÷ (teams × access × power)`

| Factor | Values |
| --- | --- |
| Severity | 0.5 for a scratch to 1.5 for a part that is nearly destroyed |
| Teams | 1, or 1.8 with two at one job |
| Access | 1 dry · 0.6 up to the knees (water under 30%) · 0.3 up to the chest (30% to 60%) · 0 above that, or behind a shut door |
| Power | 1 normally · 0.7 on batteries · 0.5 without |

| Work | Basic time, one team |
| --- | --- |
| Close a torpedo's hole | 30 s, so about 15 s with both |
| Hatch, mast, pump, valve | 10 s |
| Planes, steering, launcher, loading gear | 18 s |
| Generator, switchboard, turbines, sonar | 25 s |
| Free a jammed door | 8 s |
| Walk to another room | 4 s for each room. Not through a flooded one |

The minute of C3 is the **whole**: reach the hole, close it, pump, and the most important part works again. It isn't a rule in the code but the sum of these, and test 6 watches it.

**New damage (confirmed):**

- A hit in the room where a team works throws it back: 5 s pause, and half of the progress is lost.
- A patch within 6 m of a new hit opens again at half its size.
- New work goes into the same list at once. There is no waiting time after which help is allowed.

**Teams can be lost.** They leave a room before it is given up. If a room fills in less than 8 s, or folds, the team inside is gone for the match. My earlier rule that teams can't die is withdrawn, because it contradicts C9 and C10.

**Silent running:** teams go on closing holes at half speed, pumps and all other work wait. So silence has a price in water, not certain death.

### 10.3 Priorities, one click

| Choice | First |
| --- | --- |
| **Balanced** (default) | Holes that can be won, then power, movement, sensors, weapons |
| Flooding | All holes, doors and pumps |
| Propulsion | Turbines, shaft, steering |
| Power | Generators, switchboard, batteries |
| Weapons | Tubes, hatches, launcher, loading |
| Sensors | Sonar, masts, links |
| Depth | Planes, tanks, air, trim pumps |

A hole that would cost the boat within 30 s always comes before the choice, unless the player clicks another job on purpose. A clicked room or part goes to the front until it is done, then the teams think for themselves again.

### 10.4 A hit, second by second, at 60 m

| | |
| --- | --- |
| 0 s | Impact in the forward missile room. Two cruise hatches gone, one jammed. The room shows red, water rises |
| 2 s | Doors shut. "Hull breach, forward missiles" |
| 8 s | Both teams at the hole. The bow drops one or two degrees |
| 23 s | Hole closed. Water stops at about 15% |
| 23 to 75 s | One team at the jammed hatch, one at the SeaScan tube. Pumps empty the room |
| about 75 s | Dry. What stays for the match: 63% hull, a lower depth limit, a visible patch, two hatches lost |

The player never had to do anything, and could still fire, steer and dive the whole time.

## 11. Crush depth and implosion

![Five steps](submarine-damage/crush-steps.jpg)

Each room has a **local strength** of 100. Hits lower it by one and a half times their hull damage, in the struck room only. Hits alone never bring it below 10. The weakest room and the hull together set the limit: today's formula, applied to the lower of the two and never less than 150 m. After one torpedo that is about 226 m, against 273 m today, so a hit costs a little more depth. The red mark on the depth meter works as it does now.

| Step | Depth against the limit | Heard and seen | Rules |
| --- | --- | --- | --- |
| 1 Creaking | 60 to 85% | Single creaks (today from 120 m, louder with depth) | None |
| 2 Pressing in | 85 to 100% | Groans. Plating sinks between the ribs so that the frames show, up to about 5 cm, most in the weakest room | None. A free warning |
| 3 Buckling | Over 100% | Bangs. Dents of 10 to 40 cm between frames, small jets of water, lamps flicker | Hull loss as today (0.6 to 2 a second). Every 4 s a small leak or 15 to 30 damage to a component in the weakest room. Controls 15% slower |
| 4 One room folds | Local strength of the weakest room at 0 | A loud crack. That length of hull folds in, up to a third of its width | Room lost and flooded in 3 s, 25 hull lost once. The boat lives if it climbs |
| 5 Implosion | Hull at 0, or a second room folds | Today's implosion, starting at the folded room | Lost |

- Local strength falls by 2 to 6 a second beyond the limit, so a healthy boat has at least 15 s between step 3 and step 4. A room that is already weak still gets at least 10 s, as warning.
- **A room full of water can't be crushed,** because the pressure is the same inside. Then the bulkheads next to it carry the load (8.3).
- **What the sea has broken stays broken (confirmed).** Buckles and lost strength return only in the dock.
- **Already damaged places go first.** A dent counts as less strength at its place, so plates fold there and not somewhere by chance. The implosion begins at the weakest room and runs from there.
- **Outside and inside:** step 2 is the outer hull only. Step 3 reaches the frames, small leaks come from pipes and seals. Only step 4 breaks the pressure hull.
- **Very low hull:** under 20% single lengths may fold already from 80% of the remaining safe depth. The limit is no longer sharp.
- **Shrinking isn't undone.** Plating from step 2 springs back when climbing. Buckles from step 3 stay, and local strength can't be repaired at sea.
- Emergency diving on purpose near the limit stays possible, and now has a visible price.

| Plausible | Cinema, on purpose |
| --- | --- |
| Creaking, paint cracking, small elastic pressing · buckling between frames · leaks at seals first · one room failing before the others · no crushing of a flooded room | Dents of 40 cm that a boat survives · seconds between folding and implosion, in reality a fraction of one · flashes of light · plates that stay hanging |

### Does the model allow it?

| Step | With the present model | Change to a model |
| --- | --- | --- |
| 2 | Yes. The shader has frame spacing and a fold (`uCrush`). It needs a strength for each room instead of one for the boat. Shading alone carries 5 cm, no points have to move | None |
| 3 | Yes. Dents exist, up to 8. The mesh is already refined near a mark, and only then | None |
| 4 | Yes. `uCrush` gets a place and a width. The room behind is already modelled, and has to follow the skin inwards | None. The interior needs the same bending, or it pokes through |
| 5 | Exists | None. The starting place becomes variable |
| Torn hatches, stumps, broken fins | No | **New:** one set of torn parts (section 7), primary class by the visual skill |

The frames in the shader (about every 3.3 m) and in the interior (every 1.5 m) don't agree today. They must before step 2 is built, or ribs would show where there are none.

## 12. The blueprint

**Confirmed: A and C together.** A small side view that is always there, and a large board for damage control.

### 12.1 The small view

![Four states](submarine-damage/small-view.jpg)

- **Quiet when all is well:** outline and rooms in thin lines, no words. It replaces the four system icons, the boat icon and part of the hull row, so it adds nothing to the screen.
- **After a hit:** the room, its water and the hole at their true places. The struck room pulses three times. One line at the top says it in words.
- **Shows:** hull, rooms, water, holes and patches, rooms given up, tilt. A small amber mark each for power, drive, steering and sonar only while something is wrong. A ring where a team works.
- **Doesn't show:** single tubes, times, lists. That is what the board is for.

### 12.2 The board

![The board at 1920×1080](submarine-damage/board.jpg)

| Asked for | Where |
| --- | --- |
| Rooms, walls, doors, water, trim | Drawing. Water stands level while the boat tilts |
| Leaks, patches, rooms lost for good | Star, bolted square, hatching with "Shut for good" |
| Parts and their states | Drawing. Blue-green works, amber stroke disabled, red cross destroyed |
| Reserves | Marked **E**: dashed while waiting, filled while running, crossed when lost. With time left in the list |
| Single tubes and silos, loaded, empty, destroyed, jammed | Drawing, and large for the chosen room |
| Hatches opening, launcher rising | Drawing, live, as in the port panel |
| Repairs with times | "Work, in order", and a ring at the place |
| Ballast, power, hull, safe depth, trim, weight | "Boat". "Holds depth from 14 kn" says it in one number |
| Access for the teams | A figure at a door that can't be passed. Shown for the chosen room |

**Clicking (recommended):**

| Click | Does |
| --- | --- |
| A room | Chooses it: water, holes, doors, parts large at the bottom left |
| A part | Chooses it, says what is wrong. A second click: repair first |
| A door | Open or shut. A room with people inside asks once |
| "Repair this room first" | Puts all its work at the front |
| A silo | Opens or shuts its hatch, as in the port panel |
| A reserve that waits | Starts it |
| One of seven words | Priority |

- **Everything works without it.** The board is for wanting more, never for surviving.
- **It isn't a pause.** The boat keeps its course, and warnings stay visible above it.
- **It never opens by itself.**
- **Key: open.** L was considered, but may belong to the boat's lights. It is decided in the general key redesign.
- The map and the Strike Plan close it. Spectators see it for the boat they follow.
- Updates four times a second, states at once. Only what changed is drawn again.

### 12.3 Drawn from the boat

The board reads the [description of the class](submarine-architecture.md#4-one-description-for-each-submarine): outline from the hull's points, rooms from `zones`, a sign for each kind of part at its place. A new class needs no new drawing, only signs for parts that didn't exist. A test draws every class and checks that no two signs overlap.

![States](submarine-damage/states.jpg)

**Colour has one meaning each,** and every state has its own shape too, so it doesn't depend on seeing colours. The port panel shows a **fired** hatch in red today. Recommended: red only for lost, and fired hatches become a dim outline there.

### 12.4 Other screens

| 3440×1440 | 1366×768 |
| --- | --- |
| ![Ultrawide](submarine-damage/board-ultrawide.jpg) | ![Small](submarine-damage/board-small.jpg) |

On a small window the board covers the small view, which it repeats, and part of the ship panel. Speed and depth stay visible.

## 13. Play, balance and realism settings

### 13.1 What changes for the captain

- **Where you are hit matters.** A hit in the bow costs torpedoes, amidships missiles, aft speed and stealth.
- **Three honest choices after a hit:** climb (less water, but nearer to missiles and eyes), run (carries the weight, but loud), or stay quiet (repairs slower, water rises).
- **Aiming becomes a skill.** A captain who wants to stop missiles aims behind the sail. Not to be shown as a target menu.
- **An enemy's wounds can be read:** bubbles, a bow pointing down, a missing hatch, a rattling propeller.

### 13.2 Against frustration, without false safety

The owner decided that a boat may end up helpless. So the guards are about **knowing and deciding**, not about being saved.

| Risk | Answer |
| --- | --- |
| "Nothing happened that I could see" | Every loss is said in one sentence with its cause |
| "One lucky hit" | Odds are known and tuned: about 1 in 7 torpedo hits destroys something vital, about 1 in 60 ends the command room of a sound boat (section 17) |
| "I sit in a dead boat" | When nothing can save the boat, the game says so within 10 s, and the player may leave it |
| "Too much to do" | One sentence for each hit. Nothing has to be clicked |
| "It takes forever" | Work that brings nothing any more is dropped by the teams |

### 13.3 How many hits

Hull damage of all weapons stays the same, so torpedoes still sink a boat with the third hit (100, 63, 26, 0). The second hit is more dangerous than today, mostly at depth. The aim: rounds last as long as now, and the loser more often knows why. It has to be played: numbers for flow, pumps, teams, reach and force stand together in one place (14.2).

### 13.4 Realism, a match option

| | Simple | **Standard, default** | Realistic |
| --- | --- | --- | --- |
| Destroyed hatches and parts | Yes | Yes | Yes |
| Rooms and water | One pool, 20 s | As described | Water 1.5 times as fast |
| Weight and trim | No | Yes | Trim tanks 100 t, stronger trim |
| Power and spreading | No | Yes, with limits | Longer blackouts, no limit of 20 s between failures |
| Repairs | Automatic, twice as fast | Automatic with priorities | Times half as long again |
| Command room lost | Only at hull 0 | As described | As described |
| Doors | Shut by themselves | Shut by themselves | The player shuts them (automatic can be switched on) |
| Crush steps | 1, 2, 5 | All | All, faster |

It is one choice in the match creator, the same for everybody in a match, computer boats included, because it changes fairness. In a player's own settings there is only what is personal: whether repairs ask for orders, and how large the blueprint is.

**To begin with only Standard is built.** The other two are tables of numbers, and cheap once Standard feels right.

## 14. Technical design

### 14.1 Where it connects

| Present place | What happens |
| --- | --- |
| `strike`, `hurt` in `src/sim/game.js` | `strike` hands the hit to the new module. `hurt` keeps hull and sinking |
| `systemsAt`, `s.sys`, `SYSTEM_REPAIR`, `DAMAGE_CONTROL`, `s.flood` | Replaced. `s.sys` is kept as a worked-out answer until every reader is moved |
| `moveSub` | Asks for `fit.speed`, `fit.turn`, `fit.climb`, weight and trim instead of testing `s.sys` |
| `crushDepthOf` | Takes the weakest room as well |
| `useHatch` (`hyper.js`), `siloFor`, `orderHatch`, `refill` (`silos.js`), `readyTube`, `fireTomahawk`, `fireSam`, `fireAnti`, mines, `rockets.js`, `skypod.js` | Ask `canUse(s, port)` |
| `hullmarks.js` | Gains `portsUnder`. `offSail` protects the sail only |
| `captains.js` | Reads `fit` (14.7) |
| `snapshotFor`, `room.js`, `interp.js` | New fields (14.4) |
| `view/hull.js`, `boat.js`, `interior.js`, `stage.js`, `breakup.js` | Torn parts, pressing for each room, place of the implosion |
| `ui/hud.js`, `deck.js` | Small view, blueprint, destroyed hatches |

### 14.2 New files

| File | Holds |
| --- | --- |
| `src/boats/<class>.js` | The description of a class: rooms, components with places, doors, tanks, reserves. **Data only.** See the [architecture](submarine-architecture.md#4-one-description-for-each-submarine). `ports.js` becomes part of it |
| `src/sim/boatdamage.js` | The rules: `struck`, `step`, `fit`, `canUse`, `order`. Plain functions given the game, as is the custom in `src/sim` |
| `src/sim/boatwater.js` | Water, doors, pumps, weight, trim |
| `src/sim/constants.js`, one block `DAMAGE` | All numbers of this document |
| `src/view/boatwreck.js` | Torn parts |
| `src/ui/blueprint.js` | Both sizes of the drawing |

The [cleanup roadmap](cleanup-roadmap.md) has a description for each hull (R20) and one answer to "may I fire?" (R10). The description here **is** R20, and `canUse` is one of the reasons R10 returns. Neither is built twice.

### 14.3 State

```js
// Fixed for a class (src/boats)
{ zones: [{ id: 'fwd', from: -36.9, to: -23.5, volume: 574 }, …],
  parts: [{ id: 'cruise.03', zone: 'fwd', at: [-0.98, 3.5, -33.7], port: ['c', 2], kind: 'hatch' },
          { id: 'gen.1', zone: 'eng', guard: 0.8, at: [-2, -1, 32], kind: 'vital', wet: 0.45 }, …],
  doors: [{ between: [0, 1] }, …] }

// Of one boat in a match (host only)
s.dmg = {
  health: Uint8Array(parts),       // 0 destroyed … 100. Length from the class
  water: [0, 235, 0, 122, 0, 0],   // tonnes in each room
  strength: [100, 44, 100, 81, 100, 100],
  holes: [{ room, z, y, a, area, left }],
  doors: [2, 1, 1, 3, 1],          // open, shut, jammed open, jammed shut, torn
  gone: 0b000010,                  // rooms given up
  teams: [{ at, job, left, alive }, …],
  want: 'balanced', first: null,   // orders
  battery: 1, air: 2,              // reserves with a store
}

// Worked out each step, read by everybody else
s.fit = { speed: 0.8, turn: 1, climb: 0.9, hear: 1, ping: true, power: 70, heavy: 157, trim: -3, limit: 219 }
```

The rest of the game reads **only** `s.fit` and `canUse`. That keeps damage out of the weapons and the movement, and later classes and realism settings change nothing outside these files.

### 14.4 Messages

The host decides everything: hits, chance, water and repairs. Guests send orders and draw what they are told. Nothing is predicted: a tenth of a second doesn't matter here.

| Field | To whom | When | Size (counted on examples) |
| --- | --- | --- | --- |
| `cp` one digit a component, as `pt` for ships | Own boat | On change | 80 bytes |
| `rw`, `tm`, `wt`, `tr`: water, teams, weight, trim | Own boat | 4 times a second, only while something changes | 67 bytes, about 2 kbit/s |
| `br`, `dr`, `pw`, `rs`: holes, doors, power, strength | Own boat | On change | 87 bytes |
| `dp` destroyed outer parts as bits, `tr`, `pr` pressing | Whoever can see the boat | On change | 40 bytes |
| Order `{ a: 'dc', first, want, door }` | To the host | On a click | – |

- Today's traffic is 28 to 36 kbit/s for a guest, and the warning line is 60 bytes more in a snapshot. An undamaged boat must send **nothing** new. While damaged the line may be crossed for moments, with this as the reason.
- Private things stay private: others learn what can be seen, never water levels or repairs. `hull` for enemies stays as it is.
- Snapshot lists are fresh copies. `tr` and `wt` are blended in `src/net/interp.js`. `PROTOCOL` goes up once in each stage that changes messages.
- Returning players and spectators get the full state from the ordinary snapshot. No new path.
- Orders are checked on the host: right boat, alive, known room or part, at most 10 a second.

### 14.5 Speed

Expected cost, **estimated and not measured**:

- **Rules:** six rooms, at most six holes and two teams for each boat and step, components only at a hit. Small beside sonar and torpedoes. No budget at risk.
- **View:** torn parts are one shared shape and one material, drawn together, only for hurt boats. Pressing needs six numbers more in the hull shader, for each boat in view. No longer list of holes.
- **Graphics programs:** the material of the torn parts is built in `src/view/warm.js`. The number of programs must not rise in play.
- **Memory and loading:** the torn parts are small. A budget is set when they are made.
- **HUD:** changes only what changed, as `deck.js` does.

Each stage runs `npm run perf -- plan` and the checks it names. Frame rates are judged only on a computer with a graphics card.

### 14.6 Sound

Creaks, groans, crunches and flooding exist. New: a sharp crack for step 4, a rattling propeller, pumps (which others can hear), the reactor stopping, a bang for a door. Sounds from below the limit come from the weakest room.

### 14.7 Computer captains

**Confirmed: the same rules in everything.** The rules don't know who commands a boat. There is one code path, and a test that gives a computer boat and a player's boat the same hits and compares every number afterwards.

- **Today they have no damage control at all.** They gain it, and sink less often, so matches against them change. The match creator's difficulty has to be tuned again.
- **They read their own `s.fit`** and nothing of an enemy's inside. They may see bubbles, a tilted boat, a missing hatch, as a player does.

| They notice | They consider |
| --- | --- |
| Too heavy for the ordered depth | Faster, or up |
| Water that can't be won | Give up the room, blow the tanks, surface |
| No power | Reserve, silence, periscope depth for the diesel |
| No tube of one kind | Another weapon. None at all: hide, decoys, port |
| Command room filling | Surface at once, whoever is watching |
| Hull under 45% and a port within reach | Go there ([port design](naval-port-design.md)) |

**Difficulty** sets how soon they notice (1 to 6 s), how well they weigh, and whether they change priorities. Never how fast a team works.

### 14.8 What must not break

Strike Plans with a destroyed hatch (the plan takes the next one or says so), automatic anti-missiles and decoys, the deck launcher while firing, the kill camera, wreck halves with torn parts, custom loadouts and unlimited stocks, spectating through a player's eyes, and joining halfway.

## 15. What can be built before the new layout

**Confirmed:** most of the overhaul waits. This table keeps apart what depends on places in the hull.

| | Independent of the layout | Waits for the layout |
| --- | --- | --- |
| Description | Its format, names, `hullOf`, tests | The numbers in it |
| Components | States, `canUse`, orders, refusals, messages (R10) | Places, protection, who is near whom |
| Water | Formulas, solver for any list of rooms, doors, pumps | Volumes, number of rooms, tuning |
| Weight, trim | Formulas, three layers of depth control | Lever arms, tank sizes, tuning |
| Repairs | Teams, list of work, times, priorities | Ways between rooms |
| Reserves, power | Rules, delays, order of switching off | Places |
| Command room lost, wreck | States, messages, sentences, spectating | Odds, which depend on the size of the room |
| Pressure | Steps, strength for each room, sound | Shader with new ribs, folding, depth of dents |
| Torn parts | – | All models. Hatches may move or change |
| Blueprint | Drawing from a description, signs, clicks | Final look for the new outline |
| Port | Rules, times, trial of the dock's water | Blocks, size, repair scenes |

**Worth doing early:** R10, and the description filled with *today's* boat. Both change nothing in play and are needed whatever comes.

**Not worth doing early,** although possible: water and weight tuned on today's six rooms, and torn hatches made for today's hull. Both would be done twice.

**How much must be fixed before damage is built?** Not the finished submarine: only the **list of rooms, doors and hatch places**, tested in a grey hull one can walk through. Not needed: surface, finished interiors, first person in the game, crews. In the [roadmap](submarine-roadmap.md) that is approval 2.

## 16. Testing and debugging

**Automatic, without a browser** (`npm test`):

1. Every hatch that a hole uncovers in the picture is destroyed in the rules, and the reverse. Thousands of random hits.
2. A destroyed tube can't be used: each weapon, by key, click, Strike Plan and automatic firing.
3. Reserves: random damage of any amount. Each function is the main part, else its reserve with its delay, else gone. Never a destroyed weapon back.
4. Water is conserved: in through holes, out through pumps. No level under 0 or above 100%.
5. The tables in 6.3, 8.2 and 8.4 as tests with a margin, so that a changed number is noticed.
6. Hits to sink: many simulated duels between computer captains before and after. Length of rounds, hits needed and causes of loss are compared.
7. Messages: an undamaged boat sends nothing new. A returning player sees the same state. Others never receive private fields.
8. The same random seed gives the same damage.
9. **Hull never rises at sea:** thousands of random matches, and the number only falls. The same for the strength of each room.
10. **Player and computer boat, same hits, same result** after 120 s, number for number.
11. Odds stay in their range: vital loss by one hit 10 to 20%, command room lost by one hit under 3%.
12. Every class file: rooms cover the hull without gaps, every part lies in its room, each door joins two neighbours, nothing overlaps.

**By eye,** by the visual skill: in the model viewer a setting for each part's state, each room's water and pressing, and a crush step. Every torn part whole, jammed and destroyed, by day and night. The blueprint at three screen sizes, over bright and dark sea, with the longest texts.

**Tools for development only:** a page address that starts a match with a chosen damage, a line of text with the inner state of the followed boat, and a slow motion crush. They must stay out of the public build, like the viewer.

**By playing:** a session with two people after each stage of the roadmap. One question matters most: "Did you know why you lost?"

## 17. Losing the boat

### 17.1 Five ways to be lost

| Way | When | What the player reads |
| --- | --- | --- |
| **Combat** | Hull at 0 by weapons | "Sunk by a torpedo from Viper" |
| **Command room lost** | It is flooded beyond saving, with its crew | "Command room lost. The hole was too big to close" |
| **Flooding** | Too heavy to hold, passes the safe depth | "Lost to flooding: three rooms full" |
| **Pressure** | A length folds after another | "Crushed at 241 m. The hull was only good for 219" |
| **Implosion** | Hull or strength at 0 below the safe depth | As pressure, with the implosion |

The credit goes to whoever caused the damage last, as today.

### 17.2 The command room

**Confirmed.** Six steps, and only the last one ends the match for the boat:

| Step | First numbers | What happens |
| --- | --- | --- |
| 1 Minor | Part damaged, no hole | A screen dark, a system 10% worse |
| 2 Leak | Hole under 0.05 m² | Pumps alone |
| 3 Systems out | Shock or water at the batteries | Second helm after 10 s. Returns when repaired |
| 4 Serious | Hole up to 0.5 m² | Teams close it. At 60 m it reaches about 20% |
| 5 **Can't be closed** | Hole over 0.5 m² | Countdown on the screen: "Command room flooding, lost in 38 s. **Surface!**" |
| 6 Lost | Water at 75% in step 5, or the room folds | Crew gone. Player out |

**There is still a way out of step 5: up.** Less depth means less water, and at the surface a high hole stops taking any. **Measured with a scratch model,** 750 m³ room, climbing at 3 m/s from the second second on:

| Hole | From 20 m | From 60 m | From 120 m | From 200 m |
| --- | --- | --- | --- | --- |
| 0.5 m² (can be closed) | Held, 10% | Held, 21% | Held, 31% | Held, 42% |
| 0.7 m², stays deep | Lost after 82 s | 44 s | 30 s | 23 s |
| 0.7 m², climbs | **Saved, 6%** | **Saved, 25%** | **Just saved, 70%** | Lost, 25 s |
| 1.0 m², climbs | **Saved, 9%** | **Saved, 38%** | Lost, 24 s | Lost, 16 s |

So a deep boat risks more, which is right, and the player nearly always has 15 seconds and one clear thing to do. A saved boat lies at the surface with a hole that can't be closed: alive, seen by all, and unable to dive deep.

**How often?** That depends on how much holes vary in size. With a fixed 0.35 m² for every torpedo it would never happen, so the size needs a spread around that value, wider where the hull is already weak. About 16% of hits land on this room. **Recommended target: 10% of those hits open more than 0.5 m² on a sound room, 25% on a weakened one,** which means about 1 in 60 of all torpedo hits on a sound boat and 1 in 25 on a weakened one. Rare enough to be a story, common enough to respect. **Decision 6.**

**What does not count:** reserves, second helm and teams don't undo step 6 (confirmed).

### 17.3 Other rooms with people

| Room | Lost for the match | Now, without crew simulation | Later, with people |
| --- | --- | --- | --- |
| Torpedo room | Tubes and reloads, forward team if caught | Yes | A player there moves to another post |
| Forward missiles | Cruise, anti-air, SeaScan | Yes | The same |
| Missile room | All silos | Yes | The same |
| Reactor | Main power for good | Yes. Batteries, diesel | Nobody works inside |
| Auxiliary | Emergency motor, diesel, launcher | Yes | The same |
| Engine room | Drive and generators, aft team if caught | Yes. Emergency motor | Engineer lost |

People are counted only as teams for now. Not now: wounded, names, single sailors, replacing one job by another. **Recommended:** no other room eliminates the player, because the boat can still be commanded.

### 17.4 The boat afterwards

Being out isn't the end of the hull (confirmed). It goes on under the same rules for water, weight and pressure, without anybody:

1. **0 to 15 s:** speed falls, rudder stays as it was, lamps flicker, weapons are dead. No reserve starts.
2. **Then:** it drifts, tips, sinks or lies at the surface, by its water and tanks.
3. **It ends** on the sea floor, or by implosion below its remaining limit, or after 3 minutes as a silent wreck that no longer changes.

- **For the player:** the camera stays with the boat for a while, then spectating as today. The round counts at once.
- **For others:** the boat is announced as lost, as today. Its noise fades. Homing weapons ignore it after 5 s, so it isn't a decoy. It still blocks torpedoes and can be rammed.
- **In the dock or harbour:** see the [port design](naval-port-design.md).
- **Messages:** the host goes on with place, tilt and water twice a second until the wreck rests, then stops. Later arrivals get it as a resting wreck.
- **"Leave the boat":** when nothing can save it, the player may give up and watch. Same result.

## 18. Risks

| Risk | Answer |
| --- | --- |
| It becomes a second job beside the fight | Everything runs by itself. Water is played before the large board is built |
| Hurt boats become too weak, and the first hit decides | Test 3 and the simulated duels. Force, reach, flow and pumps are single numbers |
| Rounds get longer because boats survive wounded | Weight, noise and a lower limit work against it. Measured in test 6 |
| A picture and a rule disagree after all | One function, and a test that compares both |
| Damage spreads through the whole code again | Others read only `fit` and `canUse` |
| Three efforts change the same files | The order in the roadmap |
| Pressed plating flickers or shows wrong ribs | One spacing for shader and interior before pressure is built. Judged in motion |
| Being lost at 60% hull feels unfair | Countdown, one clear action, one sentence, known odds (17.2) |
| Damage is tuned on a layout that changes | Section 15, and approval 2 in the roadmap |
| The numbers here are wrong | They probably are in places. They come from a scratch model with evenly spread hits, not from matches |
