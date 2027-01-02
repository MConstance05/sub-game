# Submarines: findings, order of work and open decisions

**Start here.** This page leads to four longer documents. 30 December 2026. **Since 2 January 2027 it is an order:** the owner chose layout 2, walked through the finished rooms and asked for stages 7 to 13 (damage, water, repairs, reserves, pressure, wrecks, blueprint), 16 and 17 to be built on `feature/new-submarine`. All requirements with their state: [submarine-requirements.md](submarine-requirements.md). What the workstreams share: [submarine-shared.md](submarine-shared.md). Ports (14, 15) stay planned as described. Nothing is published before the owner approves the finished boat.

| Document | Holds |
| --- | --- |
| [Damage and flooding](submarine-damage-design.md) | The design with all confirmed decisions: rooms, components, water, repairs, pressure, blueprint, losing the boat |
| [Architecture and first person](submarine-architecture.md) | Realism, concept hull, one description for each submarine, ways to build, classes, walking inside, crews, speed and traffic |
| [Today's model](submarine-model-assessment.md) | Sizes, overlaps, what stays, what is renewed |
| [Naval port and dry dock](naval-port-design.md) | Rearming afloat, repairs in the drained dock, time, access, ocean |

**Marks in all of them:** **Confirmed**: decided by the owner. **Recommended**: a proposal, open until approved. **Finding**: read, measured or looked up. **Estimated**: judgement. **To be tried**: needs a prototype.

## 1. The findings

1. **All of it is feasible in the browser with today's technology.** No new engine, no new library. The limit is the amount of modelling, mainly interiors.
2. **Today's hull can't hold what it claims to.** Torpedo tubes cut into missile tubes, silo feet stick out of the pressure hull, stored torpedoes are half the length of the fired ones. It looks right outside, but nobody can walk through it.
3. **A boat of about 130 × 12.8 m can hold everything** with three decks, seven rooms and passages for people. On paper, tested for overlaps by a script. A grey model must confirm it.
4. **One description for each class should lead:** places, names, rooms, doors, sizes. Rules, model, interior, blueprint, computer captains, port and messages read it.
5. **Interiors should be drawn separately in the same coordinates.** A submarine has no windows, so a room replaces the picture of the sea, and nobody else pays for it.
6. **Damage doesn't need a finished submarine.** It needs a frozen list of rooms, doors and hatch places. That can come from a grey model.
7. **A drained dock is possible** by cutting the sea out of a box and drawing the dock's water on its own. The colour and light shaders for under water are the risk, so try it early and alone.
8. **A port changes the length of matches.** A trip with a full repair takes 8 to 14 minutes, and rounds last at most 15 today.

![Concept hull](submarine-architecture/concept-side.jpg)

*Concept drawing. Not a model in the game.*

## 2. The order

```mermaid
flowchart TD
  A0[0 One answer to 'may I fire?' R10] --> A1[1 Description, with today's boat R20]
  A1 --> A2[2 Grey model of the new hull]
  A2 --> A3[3, 4 Rooms, and a control room to walk in]
  A3 --> G{{Approval 2: rooms, doors and hatches fixed}}
  G --> B1[5 New outside]
  G --> C1[7 Component damage]
  B1 --> B2[6 Weapons and hatches]
  B2 --> C2[8 Visible, lasting damage]
  C1 --> C2
  C1 --> C3[9 Water and repairs, 13a small view]
  C3 --> C5[10 Weight, trim, depth]
  C5 --> C6[11 Reserves and power, command room, wreck]
  C6 --> C8[12 Pressure and implosion]
  C2 --> C8
  C6 --> C9[13b Large board]
  D0[Trial: water in a dock] --> D1
  B2 --> D1[14 Port, rearming afloat]
  C2 --> D2[15 Dry dock]
  D1 --> D2
  G --> E1[16 Interiors, room by room]
  E1 --> E2[17 Several players in one boat]
```

Numbers 1 to 17 are those of the brief. **Changed on purpose:**

- **R10 comes before everything.** It is wanted anyway, helps each later stage and cures the fault of the destroyed hatches on the way.
- **Interior and first walk (3, 4) are one trial,** before the outside is made. Whether a room is wide enough is learned by walking, not from a drawing.
- **The small blueprint moves forward** to water and repairs. Without it nobody can judge flooding. The large board stays late.
- **Losing the command room** belongs to reserves (11), because the two define each other.
- **The dock's water is tried early,** far ahead of the port. If it fails, the port looks different (a covered dock).

## 3. The stages

**Effort** is relative: S one pull request, M a few, L a larger project with its own approvals, XL several such projects. **Estimated**, with today's way of working.

| | Stage | Needs | Smallest useful version | Effort |
| --- | --- | --- | --- | --- |
| 0 | R10, one answer to "may I fire?" | Crew pull request 130 decided | Every way to fire asks the same function. Covered hatches refuse | M |
| 1 | Description of a boat (R20) | 0 is helpful | Today's boat only. The game plays exactly as before | M |
| 2 | Grey model of the new hull | 1 | Boxes and tubes at true size in the model viewer, tests for overlaps and passages | M |
| 3, 4 | Rooms, and a control room to walk in | 2 | Control room and two neighbours, a deck that turns and tilts, one post that works. Developers only | M to L |
| 5 | New outside | Approval 2 | Finished hull, sail, tail, without weapons moving | L |
| 6 | Weapons and hatches in it | 5 | Every weapon that exists today, same rules | M to L |
| 7 | Component damage | Approval 2, 0 | States, protection, destroyed for the match, messages, computer captains | L |
| 8 | Visible, lasting damage | 6, 7 | Torn hatches, patches, stumps | M to L |
| 9, 13a | Water, repairs, small view | 7 | Rooms, holes, doors, teams with "Balanced" only | L |
| 10 | Weight, trim, depth | 9 | Weight and trim, automatic holding, blowing the tanks | L |
| 11 | Reserves, power, command room, wreck | 9, 10 | Batteries, emergency motor, hand steering. Elimination with reason, drifting wreck | L |
| 12 | Pressure and implosion | 5, 9 to 11 | Pressing and buckling in the weakest room, then folding | L |
| 13b | Large board | 11 | Drawing and priorities. Clicking on parts second | M to L |
| T | Trial: water in a dock | Nothing | A grey box in the sea whose level falls | S to M |
| 14 | Port, rearming afloat | 6, T | Rules with grey boxes first, then one crane | L |
| 15 | Dry dock | 8, 14 | Gate, level, blocks, hull back step by step, marks fading | L |
| 16 | Interiors | 3, 4, crew people, compressed textures | Control room finished, then torpedo room | XL |
| 17 | Several players in one boat | 16, R14, R22 | Helmsman and weapons officer in one boat | XL |
| 18 | Inflatable boat and friendly boarding | 17, walking on deck, the faults of the first walk | Two boats of one side at the surface, one inflatable, one person goes over and takes a free station | L to XL |

| | Work that might be done twice | Technical risk | Speed risk | Test |
| --- | --- | --- | --- | --- |
| 0 | None | Low. Many places touched | None | Each weapon by each way, refused with a reason |
| 1 | Low: numbers change, format stays | Low | None | Same random match before and after, number for number |
| 2 | Wanted: that is what it is for | Low | None | Overlaps, 0.8 m passages, 2.0 m headroom, every tube reaches its hatch |
| 3, 4 | The room is thrown away, movement is kept | **Medium:** floor under a tilting walker, nausea | Low. One room replaces the sea | Walk 10 minutes at full rudder. Return outside without a jump |
| 5 | Low after approval 2 | Low. Known craft | Medium: more points for each boat | Pictures by the visual skill, budgets |
| 6 | Low | Medium: launcher, silos and mines touch many rules | Low | Every weapon at every hatch |
| 7 | Balance numbers only | Medium: `game.js` in many places | Low | 4,000 random hits, player and computer boat equal |
| 8 | High if built on today's hull | Medium: many marks at once | Medium: shader lists | Picture and rule agree for every hatch |
| 9 | Tuning if rooms change | Medium: balance | Low | Water in equals water out plus rest. Minute held |
| 10 | Tuning | **High for feel:** steering must stay simple | Low | People who don't know the plan steer a hurt boat |
| 11 | Low | Medium: unfair losses | Low | "Did you know why you lost?" |
| 12 | High if built on today's hull | **High:** bending outside, frames and room together | Medium: heavy shader | In motion, each room, with earlier damage |
| 13b | Low: drawn from the description | Low | Low. Redrawn only on change | Three screens, all states, longest texts |
| T | None | **High, so it is a trial** | Unknown | Above, at water level, below, day and night |
| 14 | Low | Medium | Medium: many new parts | Leave at each moment. Queue. Speed with the port far and near |
| 15 | Medium | Medium | Medium: people, sparks | Each kind of damage repaired at its place |
| 16 | High for rooms made before approval 2 | Low | **Medium: picture memory** | Budgets for each room |
| 17 | Low if R22 is first | **High:** messages, joining, trust | Low | Real computers with bad connections |
| 18 | Medium: changing boats touches joining and the stations | **High:** who owns a person between two boats, and the boat they left | Medium: two boats with open hatches, and a small craft in the swell | Every step broken off in the middle: hit, dive, lost connection |

### The new damage, in which order (owner, 2 January 2027)

1. Missile room improved after the first example. 2. A second example in a very different compartment. 3. **The owner sees both.** 4. Only then the other compartments, each with damage of its own kind by weapon, strength and place. What is asked of it: [submarine-requirements.md](submarine-requirements.md), section 10.

### Stage 18: inflatable boat and friendly boarding

Wanted by the owner on 2 January 2027 **for later. Planned only, nothing of it is to be built yet.** Port and dry dock come before it, and the faults named after the first walk before those.

What a player does: bring the boat up, go out on deck, launch a rigid inflatable, drive it to the surfaced boat of a friend, make fast, climb aboard by the casing, go in through a hatch, join that crew. Back the same way.

Steps that are each useful alone:

1. **Going over when two boats lie side by side.** No craft yet. It answers the hard question: one person leaves the list of one boat and enters that of another in the middle of a match.
2. **The inflatable**: kept folded in a locker under the casing, which fits a real boat; two people bring it out in about half a minute. Driving, swell, wake, making fast. Small, slow, no weapon, seen and heard by radar and sonar like any small craft.
3. **Several people in it, and rescue** of somebody who swims, or whose boat was lost.

Questions to be answered before building, with my proposals:

| Question | Proposal |
| --- | --- |
| What becomes of the boat they left? | Others aboard carry on, and command passes on as it does today when a captain leaves. With nobody left, the computer crew holds it: it defends itself, dives if it is attacked, starts no attack. It stays the player's boat, and they can come back |
| Whose loss counts? | Whoever has gone over lives as long as the boat they are in. A boat that was left and is lost counts as a loss of the side |
| Which station do they get? | A free one by the same rules as for somebody who joins in the lobby; with four aboard nobody more comes in |
| Who decides about people on the way? | The host of the match. Today each boat's own page keeps its crew, which is the largest change |
| Do people aboard have to agree? | Only friends of the same side can board. A hatch can be kept shut |
| What if the boat dives with the inflatable alongside? | The same warning as for people on deck. Then the line is let go, and who swims is picked up or lost |
| What does it cost? | The inside of a second boat is never drawn while somebody is in the inflatable, only what an open hatch shows |

## 4. What can run beside each other

| Line | Can start | Doesn't collide with |
| --- | --- | --- |
| **Rules** (`src/sim`): 0, 1, 7, 9 to 11 | After 130 | Models |
| **Models** (Blender): 2, 5, 6, 16 | After 1 | Rules, until 6 |
| **Water in the dock,** trial | Any time | Everything, except other work on the ocean |
| **Equipment for rooms:** valves, screens, pipes, bunks | After the control room is approved | Everything |
| **Port models:** cranes, vehicles, workers | After the trial. The dock's size waits for approval 2 | Everything |

**Never at once:** 7 with a large change of `game.js`. 5, 8 and 12, because all three change the hull's shader. 14 with other work on `water.js`.

## 5. Where you approve

| | After | The question |
| --- | --- | --- |
| **1** | This document | May 0 and 1 start? And the grey model? |
| **2** | 3, 4 | **Is this the submarine?** Length, rooms, doors, hatches. From here places stay, and damage may begin |
| **3** | 5, 6 | Does the new outside replace today's boat? |
| **4** | 9 with the small view | Is damage fun, before trim, reserves and pressure come on top? |
| **5** | 11 | Odds of being lost, numbers |
| **6** | T, and the port's rules with grey boxes | Is a port worth it, and does the water convince? |
| **7** | 15 | Port and dock |
| **8** | First finished room | Standard for interiors, then the others |

**Public game:** stages 7 to 12 should be published together at approval 4 or 5, not singly. Half a damage system (water without pumps, say) is worse than none.

## 6. Speed, memory, traffic

Details and sources: [architecture, section 9](submarine-architecture.md#9-speed-memory-and-traffic). **All estimated: nothing was measured on a graphics card for this study.**

| Topic | Expected | Watch |
| --- | --- | --- |
| Rules | Small. A list of seven rooms and some 90 parts for each boat, worked out only when something is wrong | The largest battles are limited by the processor, so no work for sound boats |
| Boats seen from outside | Slightly more than today | Few parts, textures shared by classes |
| Interiors | Drawn only for whoever is inside. Files fetched on entering | **Picture memory.** Compressed textures should come first |
| Traffic | About 2 kbit/s for a hurt boat, nothing for a sound one | Warning line of 60 bytes |
| Port | Little when far, 80 to 120 parts near | People and sparks only when close |
| Fairness | Graphics settings never change rules or outcomes | A test with both settings |

The [performance audit](https://github.com/MConstance05/sub-game/pull/141) is a separate pull request. Its savings for large battles come first or beside stages 0 to 4. Neither waits for the other.

## 7. The destroyed hatch that still fires

**The fault stays documented and was not corrected.** A missile hatch can be visibly blown away and still fire. In a scratch count of 4,000 torpedo hits **about 9% uncovered a hatch** that went on working: anti-air 5%, decoys 3.5%, mines 2%.

| Way | Effort | Advantage | Disadvantage |
| --- | --- | --- | --- |
| **Small correction with R10 (recommended)** | Part of stage 0 | One place decides, and it stays useful in the new design | Waits for stage 0 |
| Small correction now, on its own | S. Which hatches lie under a hole, a refusal, a sign in the port panel, holes there stay | Fault gone in one pull request | Every weapon is touched twice |
| Wait for stage 7 | None | | Fault remains for months |

**It is worthwhile and low in risk.** It reads the hatches from `ports.js`, so it survives the new hull. It changes play a little: some hits cost a hatch for the match.

## 8. Decisions I need from you

**First, because they decide what starts. All four APPROVED as recommended by the owner on 31 December 2026. Stage 0 is live since 31 December (pull request 143), stage 1 follows (144). The prototypes of stages 2 to 4 are in 145, kept separate. The owner is provisionally happy with 130 × 12.8 m, three decks and seven rooms, and walks through before the layout is final. Until then no detailed modelling:**

| | Question | Recommended | Otherwise |
| --- | --- | --- | --- |
| **1** | Redesign the multipurpose boat to about 130 × 12.8 m, with every weapon kept? | **Yes.** Today's 110 m can't hold people and missiles | Stay smaller and give up weapons or walking everywhere |
| **2** | Is today's model kept in the game until the new one is approved? | **Yes** | |
| **3** | Start with stages 0 and 1, then the grey hull and the walkable control room? | **Yes, in this order** | Damage on today's hull now: about a third would be built twice (estimated) |
| **4** | The hatch fault: with stage 0, or at once? | **With stage 0** | At once, if stage 0 is far away |

**Before damage is built:**

| | Question | Recommended | Otherwise |
| --- | --- | --- | --- |
| **5** | How often may one torpedo hit destroy something vital for good? | **About 1 in 7** | 1 in 4 without protection, 1 in 15 with more |
| **6** | How often may a hit on the command room be beyond saving? | **1 in 10 on a sound room, 1 in 4 on a weakened one.** Of all hits that is about 1 in 60 and 1 in 25 | Rarer or more often |
| **7** | Seven watertight rooms? Real American boats have two or three | **Seven.** Otherwise one hit floods half the boat | Fewer, larger rooms for special classes |
| **8** | Does the picture tilt with the boat? | **A little:** a third of the angle, at most 4°, can be switched off. Aim stays level | Fully level, or fully tilted |
| **9** | In the port panel a fired hatch is red. In the new blueprint red means lost | **Red only for lost, everywhere** | |

**Before the port is built** (10 and 12 were decided on 2 January 2027: nobody can be attacked in the port, it defends itself with SAM, ABM and CIWS, rounds there last 25 minutes. Port and dry dock are being built, see section 0 of [the port design](naval-port-design.md)):

| | Question | Recommended | Otherwise |
| --- | --- | --- | --- |
| **10** | Who may use the port, and is it safe? | **Everybody, exposed,** with a warning and a small defence | Safe harbour, or belonging to a side |
| **11** | Are destroyed weapons or a lost repair team ever replaced there? | **No.** For weapons you have decided that a hull repair doesn't include it | A separate, long job, later |
| **12** | Rounds on maps with a port? | **25 minutes** | 15, with the port near the middle |

**After the walk, before the new boat is modelled in detail** (reasons and plans in `docs/submarine-layout-review.md` of pull request 145):

| | Question | Recommended |
| --- | --- | --- |
| **A** | Layout 1, layout 2, or a mix? | **Layout 2** |
| **B** | How wide is the way beside the command table? | **0.8 m**, if it is comfortable on foot |
| **C** | A hatch for loading torpedoes and stores? | **Yes.** It is the only hole in the hull that was forgotten |
| **D** | Which rooms can be entered? | Mess, bunks, radio room, captain's cabin. **Only doors** for the rest |
| **E** | A second helm place aft? | **Yes**, as the emergency reserve for a lost control room |
| **F** | Do the folding drone and the deck launcher share one bay? | **Yes** |

Two things later stages depend on, found by the same review: finished rooms are made in pieces of at most one frame spacing (1.5 m), or the hull can't fold with them (stage 12), and the deck between the last silo and the anti-missile hatches stays free for a divers' shelter.

**Later, no hurry:** the key for the large board, and the order of the classes. My proposal for the order: attack boat after the multipurpose boat, because it is smaller and uses most of the same parts.

## 9. What only a prototype can answer

1. Is the concept hull roomy enough when one walks through it? (2, 3, 4)
2. Is walking on a tilting deck pleasant? (3, 4)
3. Does steering a heavy, tilted boat stay simple? (10)
4. Does the sea look right round a drained dock, above and below? (T)
5. Is a trip to the port worth its time? (14, with grey boxes)
6. How much picture memory does one finished room need? (16, first room)
7. Can the folding hull and the room behind it bend together? (12)

## 10. Where the realism and the game disagree

Named, not changed:

| Kept as you wanted it | In reality |
| --- | --- |
| One boat with torpedoes, 12 cruise missiles, SLBMs, anti-air and a rocket pod | No boat carries all of it |
| Two or three torpedoes to sink it | One heavy torpedo is usually enough |
| Holes patched under water in a minute, water pumped out at 200 m | Not possible at that size |
| Safe depth 330 m, but fights near the surface | Boats avoid the surface |
| Hull repaired in a dock in two minutes | Months to years |
| Folding hull that one may survive | Collapse takes a fraction of a second |
