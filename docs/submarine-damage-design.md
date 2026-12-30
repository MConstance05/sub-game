# Submarine damage, flooding and systems blueprint: design

A design for the owner to review, 30 December 2026, written against `main` at `016cf6e`. **Nothing in it has been built, and nothing in it is commissioned.** It says what the game does today, what is proposed, which other ways were weighed, and in what order it could be built.

How to read the marks:

- **Confirmed**: the owner asked for it or decided it earlier.
- **Proposed**: my addition or my number. It can be changed or left out.
- **Measured**: found by reading or running the present rules, or a scratch model of the new ones. No speed was measured, as agreed.

## Contents

1. [Summary](#1-summary)
2. [What is confirmed and what is proposed](#2-what-is-confirmed-and-what-is-proposed)
3. [What the game does today](#3-what-the-game-does-today)
4. [The options, and the one recommended](#4-the-options-and-the-one-recommended)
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
15. [Later: classes, crews, first person](#15-later-classes-crews-first-person)
16. [Testing and debugging](#16-testing-and-debugging)
17. [Roadmap](#17-roadmap)
18. [Decisions that are open](#18-decisions-that-are-open)
19. [Risks](#19-risks)

## 1. Summary

**Today damage is mostly one number.** A torpedo hit takes 37 of 100 hull and breaks one or two of four systems, but damage control clears everything after 4 seconds. Where the boat was hit matters little, and a missile hatch that has visibly been blown away still fires.

**The proposal:** divide the boat into six watertight rooms and about 70 components that sit where the model already has them. A hit damages what is near it. Holes let water into one room, faster the deeper the boat is. Water makes the boat heavy and tips it. Two repair teams work by themselves, and the player may point them at something. The hull number stays, so a boat still sinks after two to three good hits.

| Question | Recommendation |
| --- | --- |
| How to simulate | Rooms and components with simple formulas for water, not a fluid simulation (option B, section 4) |
| How long one hit is felt | About a minute at 60 m, against 4 seconds today |
| Destroyed parts | Gone for the round. Vital systems always keep an emergency reserve, so nobody is left helpless |
| Damage control | Automatic. One click changes the priority. Nothing has to be clicked to survive |
| Blueprint | A small side view in the ship panel, always there, and a large one on key **L** (layout A, section 12) |
| Model | Today's model is enough. One set of "torn hatch" parts has to be made |
| Who decides | The host, as for everything else |

**First playable step:** components and hatches that can be destroyed (phase 1 and 2 of the roadmap). It delivers the clearest wish, that a destroyed tube can't be fired, before any water is simulated.

![The recommended blueprint, opened during play](submarine-damage/layout-a-open.jpg)

*Concept picture over a real picture of the game. The drawing isn't in the game.*

## 2. What is confirmed and what is proposed

### Confirmed by the owner

| | |
| --- | --- |
| C1 | Rooms inside the boat for torpedoes, sonar, control, crew, missiles, machinery, reactor and propulsion, electrics, ballast and the stern |
| C2 | Consequences depend on place, severity, weapon, blast distance and earlier damage |
| C3 | Single components can be damaged, disabled, repaired or permanently destroyed |
| C4 | A tube or silo that is destroyed and shows a hole can't be fired |
| C5 | What is seen and what works always agree |
| C6 | Flooding by room, hatches between rooms, pumps, repair crews, changes of buoyancy and trim, emergency surfacing, loss of power, failures that spread |
| C7 | Believable without an expensive fluid simulation |
| C8 | Below the safe depth the boat worsens in steps: creaks, plating pressed against the ribs, dents, leaks, failures, partial collapse, implosion |
| C9 | An interactive side view with rooms, water, hull, breaches, systems, every missile and torpedo, hatches, launcher, ballast, power, repairs and priorities |
| C10 | Works for one player who also steers and fights. Automatic damage control, optional orders, realism settings, no long helplessness, no micromanagement |
| C11 | Room for several players in one boat, more submarine classes and first person later. Not built now |
| C12 | This is design only. Building starts when the owner says so |

Decided earlier and still valid: two to three hits sink a boat. Damaged boats can't go as deep: 330 m above 85% hull, falling to 150 m. Parts of a ship lose effectiveness as they take damage, can be repaired, but not once fully destroyed. Repairs start by themselves, and wait during silent running. The game is authentic but easy to pick up.

### Proposed by me

All numbers in this document, and these ideas: the emergency reserves (6.4), the rule that one hit can't destroy a vital system (6.3), automatic trim tanks (8.4), four repair priorities (10.3), one room folding before the whole boat does (11), the key **L**, computer captains with damage control (14.7), and a damage option in the match settings (13.4).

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

## 4. The options, and the one recommended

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

**Recommended: B.** It meets every confirmed wish, and the game already runs the same pattern for ships. A fails C6 and C8. C buys accuracy that a captain outside the boat can't see. B can be made finer later, one room at a time, if first person ever needs it.

### 4.2 How destroyed parts are drawn

| | Verdict |
| --- | --- |
| More holes and dents in the shader's list | No. Every pixel of the hull goes through the whole list, so it costs all the time and for every boat |
| A painted damage texture for each boat | Good later. Unlimited marks at a steady cost, but new tools and texture memory. Take it if six holes prove too few |
| **Torn parts at the hatches, together with today's six holes** | **Recommended.** A destroyed hatch gets a torn rim, an open dark tube and a bent or missing lid. It stays for the round, whatever happens to the list of holes |

### 4.3 The blueprint

Three layouts were drawn and compared (12.1). Technique: **SVG**, like the port panel. The parts are few, clickable and sharp at any size. A canvas would need its own hit testing, and drawing it in 3D would cost graphics time and a second camera.

## 5. Rooms

![Rooms on the present model](submarine-damage/rooms.jpg)

The model has bulkheads at z = −43.5, −36.9, −23.5, −6, 17.6, 28.2 and 45 m (`ROOMS` in `interior.js`; minus is towards the bow). They give six watertight rooms and two ends that are open to the sea, as on real boats. The volumes are worked out from the hull's shape, less 45% for machinery (**proposed**).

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

## 6. Components and local damage

### 6.1 The list

71 components (**proposed**):

- **Hatches and tubes, 48 one by one:** 4 torpedo tubes, 12 cruise, 8 anti-air, 16 silos, 6 anti-missile, 2 mine ports. Each has a tube and a lid. A bent lid is the repairable state ("jammed"), a torn tube the final one.
- **Launchers and gear:** deck launcher (lift, turntable), decoy launcher, SeaScan tube, towed sonar. The radio buoy's hatch can be added the same way.
- **Sensors:** bow sonar, flank sonar left and right, sonar room, periscope, satellite mast.
- **Movement:** turbines, propeller, rudders, stern planes, sail planes.
- **Boat:** reactor, two generators, switchboard, batteries, control, trim pumps, compressed air.

**On radar:** the boat has no radar of its own in the game today. The radar plane is linked through the radio buoy, and the mast brings the satellite and aircraft link. So "radar" becomes the satellite mast here. If the boat ever gets a radar mast, it is one more line in the list.

### 6.2 States

```mermaid
stateDiagram-v2
  [*] --> Working
  Working --> Damaged: hit, pressure or shock
  Damaged --> Disabled: health under 40
  Working --> Disabled: under water or no power
  Disabled --> Damaged: repaired above 40
  Disabled --> Working: water or power fault gone
  Damaged --> Working: repaired
  Disabled --> Destroyed: health 0
  Damaged --> Destroyed: health 0
  Destroyed --> [*]: gone for the round
```

| State | Health | Works | Can be repaired |
| --- | --- | --- | --- |
| Working | 100 | Fully | – |
| Damaged | 40 to 99 | Between about 60% and 100% | Yes |
| Disabled | 1 to 39, or under water, or without power | No, or only its emergency reserve | Yes |
| Destroyed | 0 | Never again this round, except the reserve in 6.4 | No |

"Being repaired" isn't a state of its own. It is shown on top of Damaged or Disabled. For a hatch there is no half strength: it works above 40 and is jammed below. This follows the owner's rule for ships: weaker with damage, repairable, final once destroyed.

### 6.3 What a hit does

1. The place on the hull is found, as today (`hullPoint`).
2. Hull falls by the weapon's damage, as today. The struck room also loses **local strength** (section 11).
3. Hatches inside the visible hole are destroyed. This is a matter of shape, not chance (section 7).
4. Other components within the weapon's **reach** lose health: `force × (1 − distance ÷ reach) × 0.45 behind a bulkhead × 0.7 to 1.3 by chance`.
5. A hole is made in the room, sized by the weapon and the force.

Earlier damage counts by itself: health that was lost is missing at the next hit, and a boat with little local strength holes more easily.

| Weapon | Hull, as today | Reach | Force | Hole | Character |
| --- | --- | --- | --- | --- | --- |
| Torpedo | 37 | 8.5 m | 230 | 0.35 m² | One room, badly |
| Needle | 42 | 5 m | 300 | 0.25 m² | Small and deep: likely to destroy one thing |
| Cruise missile, hypersonic | 62, 58 | 10 m from above | 200 | 0.35 m² within 40 m, as today | Deck, hatches, launcher, masts |
| Mine | 37 | 16 m, weaker | 110 | 0.15 m² | Many things a little |
| Canister | 21 | 5 m | 120 | 0.1 m² within 14 m | Hatches and masts |
| Aircraft guns, close-in gun | small, as today | 2 m | 25 | None | Scratches masts, lids and launcher near the surface |
| Destroyer gun | 6 | 3 m | 90 | 0.05 m², sometimes | Masts, sail, launcher |
| Nuclear, from afar | as today | Whole boat | 30, everywhere | Leaks only | Shock: power drops for up to 8 s |
| Nuclear, close | 125 and more | – | – | – | Lost, as today |
| Collision, grounding | up to 35, as today | 6 m at the place struck | 120 | 0.1 m² if hard | Bow sonar when ramming, planes and rudder when touching the floor |

**Two limits against bad luck (proposed):** one hit can't destroy a vital system that was in good order, it leaves at least 10 health. And one torpedo destroys at most six hatches.

**Measured with a scratch model** of these rules (4,000 random boats, torpedo hits spread evenly along the hull, not part of the repository):

| | After 1 hit | After 2 hits |
| --- | --- | --- |
| Components damaged | 4.0 | 7.5 |
| Disabled | 1.3 | 2.6 |
| Destroyed | 1.4, of which 1.0 are hatches | 2.9, of which 2.0 are hatches |
| Boats that have lost a vital system for good | 0% | 4.5% |

Two of three torpedo hits destroy no hatch, 14% destroy one, 9% two. Of 71 components about 64 still work fully after one hit. That is noticeable and not crippling. Only the last row includes the two limits above, so the other figures are slightly high.

### 6.4 Nobody is left helpless

Each vital system has a reserve that real boats have as well (**proposed**):

| Lost | What remains |
| --- | --- |
| Turbines or propeller | Emergency motor on battery, 8 kn |
| Rudders | Emergency steering, 40% of the turn (today's value for a broken rudder) |
| Stern planes | Sail planes and trim tanks, 50% of the climb |
| Control | The engine room takes over: every order 1 s late for 20 s, then normal |
| Bow sonar | Flank and towed sonar. No ping |
| Generators and batteries | Emergency lights, helm and pumps at half strength |
| Compressed air | One weak blow from hand bottles, half the lift |
| All tubes of one kind | The other weapons. A boat that can't attack at all can still hide, use decoys and win by surviving |

### 6.5 Weapons and their hatches

- A destroyed tube keeps its missile out of the count: stock falls by what was in it. In practice, refills skip destroyed tubes.
- Weapons that take "the next hatch" (cruise, anti-air, anti-missile, mines) skip a jammed or destroyed one. The order otherwise stays.
- A jammed silo refuses with a reason: "Silo hatch is jammed, being repaired". A destroyed one: "This silo is destroyed".
- A silo that is hit while its missile is in preparation stops the launch. **Nothing explodes inside the boat** (proposed): a lucky hit that ends a round isn't fun.
- A tube under water inside still fires. Missile tubes are closed vessels. Only torpedo tubes can't be **reloaded** while their room is more than half full.

## 7. Looks and function always agree

C4 and C5 are kept by construction, not by care:

1. **One function decides.** `portsUnder(mark)` in the rules works out which hatches a hole covers, with the same shape the shader uses. Those hatches are destroyed. The view is told, it never decides.
2. **It also works the other way.** A hatch destroyed by blast, without a hole over it, gets the torn part at its place. So a dead tube always looks dead.
3. **The torn part stays.** It hangs on the component and not on the list of six holes, so it can't be healed by a seventh hole.
4. **When all six holes are taken,** a new one enlarges the nearest instead of removing the oldest.
5. **Holes may reach the deck.** `offSail` keeps protecting the sail, and no longer the hatches.
6. **Repaired means visible as well.** A closed hole stays a scar with a plate over it and no more bubbles. A jammed hatch stands crooked and closes when repaired.
7. **A test proves it:** thousands of random hits, and every hatch that the picture's formula uncovers must be destroyed in the rules, and the reverse.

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

**Proposed numbers:** two teams need 8 s together to reach a hole and 15 s to close a torpedo's hole. All pumps together move 1.5 m³ a second.

### 8.2 What that gives

**Measured in the scratch model:** highest water in the struck room, and seconds until the boat is dry.

| Depth | One hit, torpedo room | One hit, engine room | Torpedo and missile room at once | Nobody repairs or pumps |
| --- | --- | --- | --- | --- |
| 20 m | 12%, 40 s | 9%, 40 s | 17% and 9%, 125 s | Full |
| 60 m | 29%, 72 s | 22%, 72 s | 41% and 16%, 219 s | Full |
| 120 m | 45%, 102 s | 35%, 102 s | 65% and 23%, over 4 min | Full |
| 200 m | 62%, 133 s | 47%, 133 s | **100%** and 28%, over 4 min | Full |
| 300 m | 78%, 164 s | 60%, 164 s | **100%** and 31%, over 4 min | Full |

One hit is always survivable. Two at depth cost a room. Climbing from 120 m at 2.5 m/s right after the hit gives 40% instead of 45%, so it helps but isn't a cure.

"Dry" times grow long with two rooms. That is wanted: the boat fights on, heavy and loud. If it drags in play, pump strength is the number to change.

### 8.3 Hatches between rooms

- Doors shut by themselves 2 s after a breach (**proposed**). Real boats run with them shut in action.
- An open door lets water through to the level of the neighbour. The player may open or shut a room by hand, for one reason: opening a dry neighbour spreads the weight and saves parts that are about to go under.
- A room that is full presses on its bulkheads. Deeper than 200 m the neighbour gets a slow leak, less than the pumps can move. Two full rooms side by side at that depth overcome them. That is progressive flooding, with warning.
- A room above 80% water is given up: teams leave, the door stays shut, the hole can't be closed until the boat is shallower than 60 m and the pumps have won.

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

**Trim is felt but doesn't annoy (proposed):** the boat really stands at that angle, for everyone who sees it. The camera and the aim stay level. Climbing against the trim is slower, with it faster. SLBMs refuse beyond 10°. Nothing else is taken away.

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

**One simple balance (proposed).** Each generator gives 50%. Batteries carry everything for 90 s, then only the reserve. When power is short the boat switches things off by itself, in this order: launcher lift, active sonar, faster reloading, half of the pumps. Helm and the emergency motor are always last. The player sees one number and may do nothing about it.

| Cause | Effect | Warning and way out |
| --- | --- | --- |
| Water reaches the batteries (25% in the control room) | Batteries off | 10 s warning. Pump out, then they return |
| Water reaches the generators (45% in the engine room) | Generators off, then batteries | The same |
| Torpedo near the reactor | Reactor shuts down for 20 s, batteries carry on | Restarts by itself. Never a nuclear accident |
| Close nuclear blast | Short circuit, 3 to 8 s without weapons and sonar | Returns by itself |
| Compressed air gone | Blowing is weak | Depth is more dangerous |
| Rudder or planes jammed | The boat pulls to one side for up to 6 s | Emergency steering takes over |
| Switchboard gone | Power for weapons halved | Repair, or for the round if destroyed |

**Limits on spreading:** each step needs at least 10 s, has its own warning, and can be stopped. No failure starts a third one within 20 s. Fire on board isn't in the request. It would fit as one more thing in a room later (section 17, ideas).

## 10. Repair and damage control

### 10.1 Two teams that know what to do

There are two teams, as on the game's destroyers. Without any order they take the most urgent job: `danger to the boat × chance to win ÷ time needed`. A hole in a room that can be saved always comes first.

| Work | Time with one team |
| --- | --- |
| Close a torpedo's hole | 30 s, both teams together 15 s |
| Damaged component to full | 8 to 15 s |
| Disabled component to working | 15 to 25 s |
| Walk to another room | 4 s for each room. Not through a flooded one |
| Destroyed component | Not possible |

A hit in the room where a team works stops it for 5 s. Teams can't be killed (**proposed**): losing people for good would only make a hurt boat more hurt.

### 10.2 What it replaces

Today's damage control (4 s for everything, then 60 s of waiting) goes. Work goes on all the time instead, one thing after another. There is no recharge any more, so a second hit is worse because the teams have more to do, not because a clock is running.

**Silent running:** today repairs wait completely. Proposed: teams go on closing holes at half speed, and pumps and all other work wait. So silence has a price in water, not certain death.

### 10.3 Priorities, one click

| Choice | First |
| --- | --- |
| **Balanced** (default) | Holes that can be won, then power, movement, sensors, weapons |
| Flooding | All holes and pumps |
| Weapons | One hole, then tubes, hatches, launcher, sonar |
| Engines | One hole, then turbines, steering, power |

A room or component that is clicked goes to the front of the list. The order lasts until it is done, then the teams think for themselves again. **Shift+L** steps through the four choices without a cursor.

### 10.4 A hit, second by second, at 60 m

| | |
| --- | --- |
| 0 s | Impact in the forward missile room. Two cruise hatches gone, one jammed. The room shows red, water rises |
| 2 s | Doors shut. "Hull breach, forward missiles" |
| 8 s | Both teams at the hole. The bow drops one or two degrees |
| 23 s | Hole closed. Water stops at about 15% |
| 23 to 75 s | One team at the jammed hatch, one at the SeaScan tube. Pumps empty the room |
| about 75 s | Dry. What stays: 63% hull, a lower depth limit, two hatches lost for the round |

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
- **Shrinking isn't undone.** Plating from step 2 springs back when climbing. Buckles from step 3 stay, and local strength can't be repaired.
- Emergency diving on purpose near the limit stays possible, and now has a visible price.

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

### 12.1 Three layouts

All three are drawn over the same real picture of the game at 1920×1080, in the style of the port panel: thin blue-green lines, one font, little text.

**A. Small side view always, large one on a key. Recommended.**

| Closed: only the small view, bottom left | Open, with the cursor free |
| --- | --- |
| ![Closed](submarine-damage/layout-a-closed.jpg) | ![Open](submarine-damage/layout-a-cursor.jpg) |

**B. Standing beside the port panel.**

![Layout B](submarine-damage/layout-b.jpg)

**C. A damage control board, like the large map.**

![Layout C](submarine-damage/layout-c.jpg)

| | A | B | C |
| --- | --- | --- | --- |
| Seen without a key | Rooms, water, holes, hull | Everything, small | Hull only, unless it also has A's small view |
| Water looks like water | Yes | No. The bow points up, so water stands sideways | Yes |
| Lines up with the port panel | No: bow left here, bow up there. The same colours and hatch signs tie them together | Exactly, same scale | No |
| Hides the game | The strip above the weapons, own boat partly | The right side, where contacts pass | The whole middle |
| Clicking a single part | Comfortable | Too small | Comfortable |
| Room for later | Good | None | Best, for an engineer's post in a crew |

**Recommendation: A.** It adds nothing to the screen while the boat is well, because the small view replaces the four system icons, the boat icon and part of the hull row. C's list is a good base for an engineer's station later, and can use the same drawing.

### 12.2 What it shows

| Asked for | How |
| --- | --- |
| Rooms and water | Water rises in the drawing and tilts with the trim. Percent only for rooms with water |
| Hull | Number and bar under the small view. A room with little local strength gets an amber outline, then red |
| Breaches | A torn star at the true place. A ring closes round it during repair |
| System states | See below |
| Every missile and torpedo | Each tube is drawn. Left and right of a pair stand side by side |
| Hatches | White raised lid when open, as in the port panel |
| Launcher | Drawn stowed, raised and turned |
| Ballast | Tanks under the hull fill and empty |
| Power | One number, only when below 100% |
| Repairs | "1 Hull, forward missiles 9 s". Ring at the place |
| Priorities | Four words, one lit |

![States](submarine-damage/states.jpg)

**Colour has one meaning each:** blue-green works, amber can be won back, red is lost or in danger. Every state also has its own shape (stroke, cross, broken outline), so it doesn't depend on seeing colours. The port panel already shows a **fired** hatch in red. With this change red would mean two things, so fired hatches there become a dim outline, or the panel's red stays and only the cross means destroyed (decision 7).

### 12.3 Behaviour

- **L** opens and closes it. L is free outside the Strike Plan, where it takes the locked target; there the plan keeps it. Holding **Ctrl** frees the cursor, as everywhere.
- Without the cursor it only informs. With it: click a room for "repair first" and its doors, click a component to put it first, click a silo to order its hatch as in the port panel, click a priority.
- It opens by itself never. On a breach the struck room pulses three times in the small view and one line appears at the top. Opening by itself would cover the enemy at the worst moment.
- Components that work are quiet. Names of dry, healthy rooms are dim. Names of components appear only under the cursor.
- Updates: water, rings and weight four times a second and glide between. States at once.
- The map and the Strike Plan close it. Spectators see it for the boat they follow.
- The repair slot in the weapon row becomes its button and shows how many jobs are left.

### 12.4 Other screens

Drawn at 3440×1440 and at 1366×768:

| 3440×1440 | 1366×768 |
| --- | --- |
| ![Ultrawide](submarine-damage/layout-a-ultrawide.jpg) | ![Small](submarine-damage/layout-a-small.jpg) |

Checked over a bright, glittering sea as well: the drawing reads well because the hull is filled dark, and the names and numbers below it need the same faint dark ground, which they have in the pictures. On small screens the drawing shrinks to 730 pixels, about the least at which one silo can still be clicked. Below that, only rooms should be clickable.

## 13. Play, balance and realism settings

### 13.1 What changes for the captain

- **Where you are hit matters.** A hit in the bow costs torpedoes, amidships missiles, aft speed and stealth.
- **Three honest choices after a hit:** climb (less water, but nearer to missiles and eyes), run (carries the weight, but loud), or stay quiet (repairs slower, water rises).
- **Aiming becomes a skill.** A captain who wants to stop missiles aims behind the sail. Not to be shown as a target menu.
- **An enemy's wounds can be read:** bubbles, a bow pointing down, a missing hatch, a rattling propeller.

### 13.2 Guards against frustration

| Risk | Limit |
| --- | --- |
| Can't move | Never below 8 kn. Never without steering |
| Can't see | Hearing never below 45% (today's value for a broken sonar) |
| Can't do anything | No single hit takes the helm away for more than 6 s. A blackout ends after 8 s at most, unless both generators and the batteries are gone |
| Slow death without hope | A boat heavier than all lift, below its limit, is lost within about 60 s and says so early |
| Bad luck | The two limits in 6.3 |
| Too much to do | One sentence for each hit. Nothing has to be clicked |

### 13.3 How many hits

Hull damage of all weapons stays the same, so torpedoes still sink a boat with the third hit (100, 63, 26, 0). The second hit is more dangerous than today, mostly at depth. The aim: rounds last as long as now, and the loser more often knows why. It has to be played: numbers for flow, pumps, teams, reach and force stand together in one place (14.2).

### 13.4 Realism, a match option

| | Simple | **Standard, default** | Realistic |
| --- | --- | --- | --- |
| Destroyed hatches and parts | Yes | Yes | Yes |
| Rooms and water | One pool, 20 s | As described | Water 1.5 times as fast |
| Weight and trim | No | Yes | Trim tanks 100 t, stronger trim |
| Power and spreading | No | Yes, with limits | Longer blackouts, no limit of 20 s between failures |
| Repairs | Automatic, twice as fast | Automatic with priorities | One team at a time in a room, repairs only to 75% |
| Doors | Shut by themselves | Shut by themselves | The player shuts them (automatic can be switched on) |
| Crush steps | 1, 2, 5 | All | All, faster |

It is one choice in the match creator, the same for everybody in a match, because it changes fairness. In a player's own settings there is only what is personal: whether repairs ask for orders, and how large the blueprint is.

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
| `src/sim/boatplan.js` | The description of the hull: rooms, components with places, doors, tanks. **Data only.** Hatches come from `ports.js` |
| `src/sim/boatdamage.js` | The rules: `struck`, `step`, `fit`, `canUse`, `order`. Plain functions given the game, as is the custom in `src/sim` |
| `src/sim/boatwater.js` | Water, doors, pumps, weight, trim |
| `src/sim/constants.js`, one block `DAMAGE` | All numbers of this document |
| `src/view/boatwreck.js` | Torn parts |
| `src/ui/blueprint.js` | Both sizes of the drawing |

The [codebase health report](https://github.com/MConstance05/sub-game/pull/139) proposes a description for each hull (its R20) and one answer to "may I fire?" (R10). `boatplan.js` **is** the damage part of R20, and `canUse` is one of the reasons R10 returns. They should be agreed together, and neither built twice.

### 14.3 State

```js
// Fixed for a hull (boatplan.js)
{ rooms: [{ id: 'fwd', from: -36.9, to: -23.5, volume: 574 }, …],
  parts: [{ id: 'cruise3', room: 1, at: [-0.98, 3.5, -33.7], port: ['c', 2], kind: 'hatch' },
          { id: 'gen1', room: 5, at: [-2, -1, 32], kind: 'vital', wet: 0.45 }, …],
  doors: [{ between: [0, 1] }, …] }

// Of one boat in a match (host only)
s.dmg = {
  health: Uint8Array(71),          // 0 destroyed … 100
  water: [0, 235, 0, 122, 0, 0],   // tonnes in each room
  strength: [100, 44, 100, 81, 100, 100],
  holes: [{ room, z, y, a, area, left }],
  doors: 0b11110, teams: [{ at, job, left }, …],
  want: 'balanced', first: null,   // orders
  battery: 1, air: 1,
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
- Snapshot lists are fresh copies. `tr` and `wt` are blended in `src/net/interp.js`. `PROTOCOL` goes up once in each phase that changes messages.
- Returning players and spectators get the full state from the ordinary snapshot. No new path.
- Orders are checked on the host: right boat, alive, known room or part, at most 10 a second.

### 14.5 Speed

Expected cost, **estimated and not measured**:

- **Rules:** six rooms, at most six holes and two teams for each boat and step, components only at a hit. Small beside sonar and torpedoes. No budget at risk.
- **View:** torn parts are one shared shape and one material, drawn together, only for hurt boats. Pressing needs six numbers more in the hull shader, for each boat in view. No longer list of holes.
- **Graphics programs:** the material of the torn parts is built in `src/view/warm.js`. The number of programs must not rise in play.
- **Memory and loading:** the torn parts are small. A budget is set when they are made.
- **HUD:** changes only what changed, as `deck.js` does.

Each phase runs `npm run perf -- plan` and the checks it names. Frame rates are judged only on a computer with a graphics card.

### 14.6 Sound

Creaks, groans, crunches and flooding exist. New: a sharp crack for step 4, a rattling propeller, pumps (which others can hear), the reactor stopping, a bang for a door. Sounds from below the limit come from the weakest room.

### 14.7 Computer captains

They use the same rules, otherwise they would be easier or harder for hidden reasons.

- **Repairs:** they get teams, at 70% of a player's speed (**proposed**). Today they have none. Ghosts repair in silence.
- **Decisions, all from `s.fit`:** too heavy to hold depth means faster or up. Water that can't be won means blow the tanks. Under 40% hull with a flooded room means break off for 30 to 60 s. No working tube of one kind means another weapon. All attack tubes lost means keep away and use decoys.
- **Depth:** the present margin of 25 m above the limit stays.
- They don't know an enemy's inner state. They may see bubbles and a tilted boat, as a player does.

### 14.8 What must not break

Strike Plans with a destroyed hatch (the plan takes the next one or says so), automatic anti-missiles and decoys, the deck launcher while firing, the kill camera, wreck halves with torn parts, custom loadouts and unlimited stocks, spectating through a player's eyes, and joining halfway.

## 15. Later: classes, crews, first person

**None of this is built now.** The design only avoids closing the way.

- **Submarine classes:** a class is another `boatplan.js` entry with its rooms, parts, doors and hatches. The rules never name a room by number, the blueprint draws from the plan and an outline taken from the model. A small boat could have three rooms and one team, an old one two hulls.
- **Several players in one boat:** orders already travel as messages with a sender. Each kind of order belongs to a post: helm, weapons, sonar, engineer. Today one player holds all four. The engineer's screen is layout C. This needs the change from "a player is a boat" to "a player has a seat" (R22 in the health roadmap) first.
- **First person:** the rooms, doors and water levels are the ones a person would walk through. A room can draw its water as one flat surface at the known level, with a script for splashes, which needs nothing new from the rules. Not covered: walkable floors, collision and interiors at close range. The present interior is made to be seen through a hole.
- **Dedicated servers:** the rules run without a screen, as now.

## 16. Testing and debugging

**Automatic, without a browser** (`npm test`):

1. Every hatch that a hole uncovers in the picture is destroyed in the rules, and the reverse. Thousands of random hits.
2. A destroyed tube can't be used: each weapon, by key, click, Strike Plan and automatic firing.
3. No boat is ever helpless: random damage of any amount, and speed, steering and hearing stay above the limits in 13.2.
4. Water is conserved: in through holes, out through pumps. No level under 0 or above 100%.
5. The tables in 6.3, 8.2 and 8.4 as tests with a margin, so that a changed number is noticed.
6. Hits to sink: many simulated duels between computer captains before and after. Length of rounds, hits needed and causes of loss are compared.
7. Messages: an undamaged boat sends nothing new. A returning player sees the same state. Others never receive private fields.
8. The same random seed gives the same damage.

**By eye,** by the visual skill: in the model viewer a setting for each part's state, each room's water and pressing, and a crush step. Every torn part whole, jammed and destroyed, by day and night. The blueprint at three screen sizes, over bright and dark sea, with the longest texts.

**Tools for development only:** a page address that starts a match with a chosen damage, a line of text with the inner state of the followed boat, and a slow motion crush. They must stay out of the public build, like the viewer.

**By playing:** a session with two people after phases 2, 4 and 6. One question matters most: "Did you know why you lost?"

## 17. Roadmap

Sizes compare with each other: S is one small pull request, M a few, L several with a look at the result in between. No phase needs the next one to be worth playing.

| Phase | Contents | Size | Needs | Done when |
| --- | --- | --- | --- | --- |
| **0. Ground** | Decisions 1 to 5. Move present damage out of `game.js` into `boatdamage.js`. `fit` and `canUse` with today's behaviour. `boatplan.js` with rooms and parts | M | Pull requests 111 and 113 merged or put aside, as they touch the same code. Agree with R10 and R20 | A match plays exactly as before |
| **1. Components** | Local hits, states, destroyed hatches in the rules, weapons skip or refuse, port panel shows jammed and destroyed, repairs one after another. Flooding stays as today until phase 3 | L | 0 | Test 1 and 2 pass. A dead tube can't fire |
| **2. Torn parts** | The set of torn hatches, doors, stumps, fins, launcher. Holes may reach the deck | M | 1. Visual skill | Looks and function agree in pictures. **First version worth playing: publish 1 and 2 together** |
| **3. Water** | Rooms, holes, doors, pumps, two teams, priorities. Small side view. Computer captains repair | L | 1 | Table 8.2 holds. A session with two people |
| **4. Blueprint** | The large side view, clicks, orders, spectators | M | 3 | Checked at three sizes |
| **5. Weight and power** | Trim, weight, blowing, batteries, spreading, captains react | L | 3 | Table 8.4 holds. Never helpless |
| **6. Pressure** | Five steps, pressing, one room folding, sound, implosion from its place | L | 3 and 5 | Judged by eye in motion |
| **7. Tuning** | Simulated duels, played matches, then Simple and Realistic | M | 1 to 6 | The owner is content |
| *Ideas, not planned* | Fire on board, painted damage texture, engineer's post, water seen in first person, classes | | | Only when commissioned |

```mermaid
flowchart LR
  D[Decisions 1 to 5] --> P0[0 Ground]
  P0 --> P1[1 Components]
  P1 --> P2[2 Torn parts]
  P1 --> P3[3 Water]
  P3 --> P4[4 Blueprint]
  P3 --> P5[5 Weight and power]
  P5 --> P6[6 Pressure]
  P2 --> P7[7 Tuning]
  P4 --> P7
  P6 --> P7
```

**Other work it depends on:**

- [Codebase health, 139](https://github.com/MConstance05/sub-game/pull/139): R10 and R20 overlap with phase 0. R1 (unlimited hypersonic missiles) should be repaired first, because phase 1 changes the same function. Its suggestion to divide `game.js` keeps damage where it is. This design moves it, so its R18 needs one line changed.
- The performance investigation, which is still running: if it changes the hull shader or how boats are drawn at a distance, phases 2 and 6 come after it.
- Phase 4 changes `hud.js`. If `main.js` and `hud.js` are to be divided (R11), do that before phase 4.
- Pull request 130 (crew people) touches `main.js`, `game.js`, `stage.js` and `warm.js`: merge it before phase 0.

## 18. Decisions that are open

Without an answer the recommended default is used when building is commissioned.

| | Question | Recommended default | Otherwise |
| --- | --- | --- | --- |
| **1** | How long should one hit be felt? | About a minute at 60 m, with the boat able to fight throughout | 20 to 30 s: faster teams and pumps. 4 s as today would make rooms pointless |
| **2** | May vital systems be destroyed for the round? | Yes, but never by one hit, and with an emergency reserve | Vital systems only ever disabled |
| **3** | Which blueprint? | A: small view always, large one on L | B or C |
| **4** | Do computer boats repair too? | Yes, at 70% of a player's speed | No, as today. They would then sink far more often |
| **5** | Which first? | Phases 0 to 2: destroyed hatches and torn parts, then published | Water first |
| 6 | What do enemies learn about your damage? | What can be seen and heard, and hull as today | Also which room floods, after a ping |
| 7 | What does red mean on the port panel? | Lost. Fired hatches become a dim outline | Fired stays red, destroyed gets a cross |
| 8 | Repairs during silent running | Holes at half speed, all else waits | Nothing, as today |
| 9 | Can a hit set off a missile in its silo? | No | Rarely, in Realistic only |
| 10 | Realism settings | One choice for the match. Standard first, the others in phase 7 | Only Standard |
| 11 | Trim and the camera | The boat tilts, camera and aim stay level | The view tilts too, perhaps in first person |

## 19. Risks

| Risk | Answer |
| --- | --- |
| It becomes a second job beside the fight | Everything runs by itself. Phase 3 is played before the large blueprint is built |
| Hurt boats become too weak, and the first hit decides | Test 3 and the simulated duels. Force, reach, flow and pumps are single numbers |
| Rounds get longer because boats survive wounded | Weight, noise and a lower limit work against it. Measured in test 6 |
| A picture and a rule disagree after all | One function, and a test that compares both |
| Damage spreads through the whole code again | Others read only `fit` and `canUse` |
| Three efforts change the same files | The order in section 17 |
| Pressed plating flickers or shows wrong ribs | One spacing for shader and interior before phase 6. Judged in motion |
| The numbers here are wrong | They probably are in places. They come from a scratch model with evenly spread hits, not from matches |
