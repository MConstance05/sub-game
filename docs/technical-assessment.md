# Technical assessment: where the game stands and how far it can go

Done on 29 December 2026 against commit `cc3f229`. An investigation only: nothing in the game was changed. It covers the present technology, measured performance, the limits, graphics, multiplayer, hosting, a desktop and Steam release, other engines, and a recommended path.

> **Since then** (30 December 2026). This is a report of its day and isn't rewritten; for the code as it is now see the [map of the code](architecture.md) and [codebase health](codebase-health.md). Done since: large messages travel in pieces, a performance check on every pull request ([tools/perf](../tools/perf/README.md)), malformed messages can't end a match, errors are shown and can be copied, and a browser test of the built game.

**How to read the numbers.** Every claim that matters carries one of these words.

- **Measured:** timed or counted for this report, on the computer in [How it was measured](#how-it-was-measured).
- **Read:** taken from the code or from official documentation, which is linked.
- **Estimate:** worked out from measurements, but not tried.
- **Not tested:** nobody knows yet, and it says so.

All timings come from one fast gaming PC. **No weaker computer, no laptop, no Steam Deck and no real internet connection was available.** That is the largest gap in this report.

## 1. Summary

**The foundation is sound. Do not change engine. Keep one codebase, fix a short list of things, and package it for the desktop later.**

1. **The technology isn't what limits the game today.** At 3440 x 1440 on High, the normal scripted battle averages 218 frames a second, the destruction of a whole carrier group 114, and everything at once on the largest map 99 (measured).
2. **The rules of the game are extremely cheap.** The fullest match the lobby allows uses about 2.5% of one processor core. There is room for several times more ships before the rules become the problem.
3. **The first limit is drawing many separate objects.** The page's one main thread has to describe every object to the graphics card. The graphics card itself usually waits, except in the big nuclear effects.
4. **The most visible weakness is the first start: 15 to 18 seconds** on a fast PC, almost all of it spent building 204 graphics programs. A desktop version would not fix that by itself.
5. **The graphics are held back by one missing part, not by the browser.** The game paints straight to the screen. Without an intermediate picture with depth and full brightness range, there's no contact shading, bloom, smoother edges, or soft smoke across the whole scene. That part can be added to the present engine.
6. **Multiplayer works well for four friends, but isn't ready to be sold.** It relies on free public services without guarantees, it stutters when a connection loses packets, the match ends when the host leaves, and the host can cheat.
7. **One real fault was found.** In the largest custom matches a player who joins, returns or watches can be disconnected, because one message exceeds a limit of the connection library. **Fixed on 29 December 2026** (`src/net/pieces.js`): large messages now travel in pieces. See [how it works](multiplayer-messages.md).
8. **Steam is realistic with the present code,** packaged with Electron. The main technical question, whether the Steam overlay works reliably, should be answered by a small trial before any promise is made.
9. **The code grew very fast:** 719 commits in six days and about 3.2 MB of source. The rules are clean and well tested. The three largest files and very long lines are now the main cost of each new feature.

### The 18 questions, answered

| # | Question | Answer |
| --- | --- | --- |
| 1 | What is it built with? | Plain JavaScript, three.js for drawing through WebGL 2, PeerJS for connections, Vite for building. GitHub Pages hosts it. |
| 2 | How much is custom? | Nearly everything apart from the drawing library: rules, physics, computer captains, sea, light, effects, damage, sound, interface, and the network format. |
| 3 | Is the architecture fundamentally limiting? | No for the game as it is and for most of the plans. Yes for a detailed open city on foot, or matches with dozens of players on a player's own computer. |
| 4 | What prevents better graphics? | First the missing intermediate picture (section 11), then main-thread drawing cost, then artist and tuning time. WebGL comes after those. |
| 5 | What prevents higher performance? | Many separate draw calls on one thread. In nuclear scenes, large see-through effects on the graphics card. |
| 6 | How far can it be pushed? | A good-looking, focused sea battle well beyond today's. Not Unreal-level lighting and geometry over a large land area. |
| 7 | Practical limits? | About 30 detailed ships or aircraft in view, or 100 weapons in view, keep a 60 FPS budget on this PC. The rules can take roughly eight times a typical large battle. Details in section 10. |
| 8 | Does GitHub Pages limit more than delivery? | It doesn't limit frame rate or the match. It does limit caching, some browser features, monthly traffic and commercial use. |
| 9 | How much would a desktop version improve? | Loading files, offline play, saves and Steam features: a lot. Frame rate: little, because it is the same engine inside. |
| 10 | Web and Steam from one codebase? | Yes. That is the recommended path. |
| 11 | WebGPU? | Not now. Make one measured trial after the picture pipeline exists. All 94 custom shader materials would have to be ported. |
| 12 | WebAssembly or more threads? | No for the rules, they are too cheap to benefit. Only reconsider if a new system, such as flooding water, proves slow. |
| 13 | Another engine? | Not for this game as planned. Reconsider if the goal becomes a large first-person world or consoles. |
| 14 | Now or later? | Not now. Decide again after the desktop trial and one first-person room trial. Keeping the rules free of drawing code keeps that door open. |
| 15 | Is multiplayer suitable for a commercial Steam release? | Not yet. It needs dependable connection services at least, and Steam's or dedicated servers for strangers playing each other. |
| 16 | What should change before more complex features? | The message fault, own connection services, a performance budget check, one map per match object, and splitting the three largest files. |
| 17 | What can continue without rework? | Models, damage, effects, weapons, animals, sounds, maps up to today's size, computer captains, and the crew people within a budget. |
| 18 | Personal recommendation? | See [section 19](#19-recommended-long-term-architecture): keep three.js, spend one short round on the foundations, then go on with features, with a desktop trial early. |

## 2. Current technology

| Part | What is used | Own or external |
| --- | --- | --- |
| Language | JavaScript modules, about 29,800 lines. No TypeScript, no interface framework | Own |
| Drawing | three.js 0.188, the newest release, through its WebGL 2 renderer. On Windows, Chrome passes that on to Direct3D 11 | External |
| Shaders | 94 custom shader materials in 45 files, and changes to the standard materials in 16 files | Own |
| Rules, movement, collisions, damage | Hand-written in `src/sim`, at 30 steps a second. No physics library | Own |
| Computer captains and crews | Hand-written (`captains.js`, `warship.js`, `carriercaptain.js`) | Own |
| Animation | Code and shaders. No model holds an animation clip today. The new crew member (pull request 130) would bring the first | Own |
| Models | Part built in code at loading, part `.glb` files made with scripts | Own |
| Particles and volumes | Points and instanced sprites, plus smoke and vapour drawn in a smaller picture (`coarse.js`) | Own |
| Sound | Synthesised in code, no recordings needed at loading. Played with Web Audio | Own |
| Interface | HTML, and a 2D canvas over the picture (`src/ui/hud.js`) | Own |
| Connections | PeerJS 1.5.5 over WebRTC, its free broker, and a shared public relay | External |
| Match, snapshots, interpolation | `src/sim/room.js`, `src/net` | Own |
| Build | Vite 8 | External |
| Hosting | GitHub Pages. Every push to `main` runs the tests, builds, and publishes (`.github/workflows/pages.yml`) | External |
| Tests | 55 files, 618 tests with Node's own test runner. All pass in 26 seconds | Own |
| Development tools | `#bench` self test, model viewer (`src/dev`), camera tool, and now `tools/assess` | Own |
| Font | Barlow Condensed (`@fontsource`) | External |

There are only three packages in the published game and one for building it. That is unusually few. It keeps updates, licences and security simple: `npm ci` reported no known vulnerabilities.

**In plain words:** three.js is a drawing library, not a game engine. It draws what it's told to. Everything that makes this a game was written for this game. The benefit is full control and a perfect fit. The price is that comforts an engine brings, such as an editor, an animation system or a lighting pipeline, exist only when somebody writes them.

### Main files

| File | Role |
| --- | --- |
| `src/main.js` (198 KB) | Starts everything, menu and lobby, input, cameras, reactions to events, the frame loop |
| `src/sim/game.js` (124 KB) | One match: the rule step, weapons, hits, and what each player may know |
| `src/sim/room.js`, `src/net/host-worker.js` | Lobby, rounds and seats, run in a worker of the host |
| `src/net/session.js`, `slim.js`, `interp.js` | Connections, sending only changes, smooth movement in between |
| `src/view/stage.js` (121 KB) | The scene: creates, places and removes everything visible |
| `src/view/warm.js` | Builds all graphics programs behind the loading screen |
| `src/sim/constants.js` (65 KB) | Nearly all numbers of the game |

## 3. Architecture

```mermaid
flowchart LR
  subgraph Pages["GitHub Pages: files only"]
    F["HTML, JavaScript, 37 MB of models and pictures"]
  end
  subgraph Host["Computer of the host"]
    direction TB
    HW["Worker: room and rules, 30 steps a second"]
    HM["Main thread: input, menus, camera, drawing, HUD"]
    HS["Workers: sea floor, sound"]
    HG["Graphics card"]
    HW -- "20 snapshots a second" --> HM
    HM -- "commands" --> HW
    HM --> HG
    HS --> HM
  end
  subgraph Guest["Each guest, up to 3, and up to 4 spectators"]
    GM["Main thread: same page, no rules running"]
    GG["Graphics card"]
    GM --> GG
  end
  B["PeerJS broker (free, public): introduces players by room code"]
  T["Relay (shared, public): only if a direct line fails"]
  F --> HM
  F --> GM
  HM <-. "room code" .-> B
  B <-. "room code" .-> GM
  HM <== "WebRTC, only changes, only what each player may see" ==> GM
  HM <-. "fallback" .-> T
  T <-.-> GM
```

Playing alone uses the same path: a room in a worker with no guests. So single-player and multiplayer can't drift apart.

## 4. Strengths

- **The rules know nothing about drawing** (measured: no import from `src/view` or the browser in `src/sim`). They run in Node, in tests, and could run on a server. This is the most valuable part of the code, and it is what makes later choices possible.
- **One authority.** The host decides everything, and guests send only commands. A guest never receives an enemy it has not found (`snapshotFor` in `src/sim/game.js:1691`), so a guest can't reveal hidden submarines by reading its own memory.
- **Smart network format.** Only changes are sent: 28 to 36 kbit/s for each guest in a measured match. That is less than a voice call.
- **No surprise stalls from new graphics programs.** All 204 are built before the menu, and the number stayed at 204 through every fight.
- **No growing memory and no slowing down** when a large fight was repeated five times (section 8).
- **Good tests of the rules,** and unusually good visual tools.
- **Very few dependencies.**

## 5. Weaknesses

1. **Drawing cost on one thread** (sections 7 and 10).
2. **First start of 15 to 18 seconds** (section 8).
3. **No picture pipeline** (section 11).
4. **Multiplayer depends on services nobody has promised to keep running,** and on the host's computer (section 9).
5. **Three very large files and very long lines** (section 13).
6. **No automatic guard for speed or looks.** Publishing runs the rule tests only. A change that halves the frame rate or breaks a shader would go live.
7. **Unknown on ordinary computers.** The game holds about 2.2 GB on the graphics card after loading. That alone may be a problem on cards with 2 to 4 GB (not tested).

## 6. Measured performance

All at 3440 x 1440 on High, unless noted.

### At its real pace, without a limit on frames

| Fight | Average FPS | Slowest 1% | Average frame | 99% of frames under | Draw calls, average and most |
| --- | --- | --- | --- | --- | --- |
| Usual battle, medium map | 218 | 65 | 4.6 ms | 11.0 ms | 426, 865 |
| Carrier group destroyed, crew on deck | 114 | 49 | 8.8 ms | 13.3 ms | 763, 1,277 |
| Everything at once, large map | 99 | 35 | 10.1 ms | 16.0 ms | 1,014, 1,329 |

In every fight at most a handful of frames took longer than 33 ms. The worst single one always came as a fight started: 230 to 720 ms. Part of that is the test tool setting the scene, so whether a player sees such a hitch when a round starts still has to be checked.

### Processor and graphics card apart

Here each frame waits for the card, so the two can be separated. In play they overlap, so don't add them up.

| Scene | Processor ms, mean and 99% | Card ms, mean and 99% | Draw calls | Million triangles |
| --- | --- | --- | --- | --- |
| Menu | 1.1 / below 1.9 | 3.1 / below 4.2 | 223 | 3.3 |
| Surface, seen from above | 1.3 / below 1.9 | 3.3 / below 4.2 | 211 | 3.1 |
| Near the surface, from below | 1.1 / below 1.9 | 2.1 / below 4.2 | 183 | 2.9 |
| 120 m deep | 0.8 / below 1.9 | 2.4 / below 4.2 | 175 | 2.8 |
| Close to the sea floor | 0.6 / below 1.9 | 1.2 / below 4.2 | 112 | 0.6 |
| Usual battle, by part | 1.3 to 4.9 / 8.1 | 2.9 to 6.6 / 9.7 | 471 | 6.7 |
| Fighter jets | 1.6 to 4.6 / 12.2 | 2.2 to 3.8 / 11.6 | 291 | 2.2 |
| Nuclear strike | 2.2 to 9.9 / 15.3 | 3.6 to 7.9 / 11.7 | 393 | 5.6 |
| Carrier group destroyed | 6.7 to 8.4 / 17.4 | 5.9 to 8.1 / 12.7 | 775 | 7.2 |
| Everything, large map | 7.2 to 10.0 / 20.7 | 6.5 to 10.4 / 16.4 | 1,019 | 9.6 |

**The carrier group at 1920 x 1080 on Medium:** processor 6.0 to 7.8 ms, card 3.9 to 5.9 ms, up to 1.9 GB of card memory more than before. With 42% of the pixels the card needed about a third less time, but the processor nearly the same. So lowering the resolution or quality helps a weak graphics card, and hardly helps a weak processor.

Earlier measurements by other development threads fit these. A sustained 30-minute run on 28 December showed no slowing down. That was an older version, with 145 programs.

**What this means for other computers (estimate, not tested).** A graphics card with a quarter of this one's speed would need about 16 to 24 ms for the carrier fight at 1080p on Medium: around 40 to 60 FPS there, and well above 60 in calm scenes. A processor half as fast would take 15 to 20 ms in the largest fights, just below 60 FPS. Laptops with built-in graphics probably need Low. All of this must be measured before system requirements are published.

## 7. What limits the frame rate

**Processor first, in ordinary fights.** Adding objects one kind at a time (measured):

| Added to a scene at 3.2 ms card time and 1.6 ms processor time | Processor ms | Card ms | Draw calls |
| --- | --- | --- | --- |
| 32 submarines | 7.3 | 6.7 | 965 |
| 32 jets | 5.8 | 3.9 | 1,701 |
| 32 helicopters | 4.2 | 3.5 | 1,408 |
| 16 destroyers | 6.0 | 5.1 | 1,401 |
| 16 cargo ships | 4.2 | 4.9 | 525 |
| 4 carriers | 4.2 | 5.3 | 999 |
| 8 burning destroyers | 4.6 | 5.0 | 1,070 |
| 100 missiles in flight | 2.6 | 3.3 | 1,197 |
| 100 torpedoes (under water, a lighter scene) | 3.5 | 2.1 | 2,222 |

For aircraft and weapons, processor time grows at least five times faster than card time. Each is many small parts, each part its own instruction to the card. A 32-jet scene needs 1,700 instructions for objects that mostly look alike. Joining parts that never move apart, and drawing equal objects together, attacks this directly.

**Graphics card first, in nuclear scenes.** Large see-through columns of smoke and vapour are drawn over one another. `coarse.js` already limits this by drawing them in fewer pixels.

**Not a limit:** the rules, the network, the number of triangles (13 million at most was fine here), memory clean-up in calm play.

## 8. Memory and loading

| Loading | Measured |
| --- | --- |
| First visit, files on the same computer | 15.2 to 17.8 s |
| First visit, the live site | 17.7 s |
| Second visit | 5.5 to 5.7 s |
| Files | 34 files, 39.7 MB, about 24 MB as sent compressed |

On a first visit 11.9 of the 15 seconds go to the step "Getting your graphics card ready": building the 204 programs. The second visit is faster because Chrome keeps the built programs. Notes from 28 December give 5.4 seconds for a first start, when there were fewer than 150 programs. The two were not measured in exactly the same way, but the direction is clear: this grows with every new kind of surface.

Building models in code takes only 1 to 2 seconds in all. **Procedural construction is not a limit.** Loading PeerJS costs about 1.5 seconds because it tests the browser's connections straight away, even for a player who plays alone.

| Memory | Measured |
| --- | --- |
| Graphics card, after loading | about 2.2 GB more than before |
| Graphics card, most during fights | 2.5 to 2.8 GB more than before |
| JavaScript objects | 60 to 113 MB |
| Copies of shapes and pictures in ordinary memory | 473 to 488 MB |
| Shapes and textures | 1,016 and 123 |

The copies in ordinary memory are mostly not needed after upload. The textures are uncompressed on the card: about 460 MB, a good part of it fish skins of 2,048 pixels.

**Leaks.** The destruction of the carrier group was played five times in one page: memory settled at 568 to 569 MB, textures at 130 and programs at 204, and the last fight was as fast as the second. Only the number of shapes crept up, by five for each fight. So something small isn't released, worth a look but harmless.

**Files are packed inconsistently.** The carrier has 548,000 triangles in 6.1 MB because its shape is compressed. The fish have 157,000 in 6.5 MB because they are not. The jet (6.3 MB), radar plane, helicopter, whale, torpedo, decoys and buoy are not compressed either, or only partly. Everything is loaded before the menu, even ships that are switched off for the match.

**Recommended way to handle files:**

1. One packing step for every model: shape compression (meshopt, already used for the carrier) and textures that stay compressed on the card (KTX2). The second saves card memory, not only download.
2. Three groups: *needed for the menu*, *needed for this match*, *nice to have later*. The rest arrives in the background.
3. File names that change with their content, so they can be kept forever on a host that allows it.
4. A budget for each object: size, triangles, textures. The new crew member alone would add 7.2 MB of files and about 164 MB of card memory (its own measurement in pull request 130).
5. A high-definition pack only for the desktop version. A browser player should never have to download it.

## 9. Multiplayer

**How it works.** The host's page runs the match in a worker. The PeerJS broker introduces players by a four-letter code, then the traffic goes directly between them, or through a relay if that fails. Twenty times a second each guest gets what changed. The picture runs 110 ms behind and is blended between snapshots. There is no prediction: a guest's own submarine also reacts after the round trip plus that delay. For slow submarines that's hardly felt. For jets and people on foot it would be.

**Measured, one host and three guests in separate browsers on this PC:**

- 28 to 36 kbit/s to each guest, 95 kbit/s in all from the host.
- The rules took 0.6% of one core. Passing messages on took 2.3 ms of each second of the host's main thread.
- 20 snapshots a second. They leave after 33 or 67 ms in turn, because 30 steps don't divide into 20. A guest has 110 ms in hand, and none came later than that.
- Joining took 0.1 s. That excludes any real internet delay.

**Measured over a line made artificially bad** (one guest, every packet delayed or dropped by a relay on this PC):

| Line | Updates | Longest gap | Gaps over 110 ms, in 12 s |
| --- | --- | --- | --- |
| No delay | 20.0 a second | 82 ms | 0 |
| 40 ms each way | 20.0 | 94 ms | 0 |
| The same, 1% lost | 19.9 | **519 ms** | 3 |
| The same, 3% lost | 20.0 | 360 ms | 8 |
| 90 ms each way, 2% lost | 19.9 | **521 ms** | 7 |

**Delay alone is handled well. Lost packets are not.** Every message must arrive, in order, so one lost packet holds back all later ones until it has been sent again. The picture can guess ahead for only about 25 ms (`src/net/interp.js:85`), then everything stands still and jumps. On a wire this is rare. On weak Wi-Fi or a mobile line it would be visible. The cure is to send positions in a way that lets a late message be skipped. That needs a small change of the format, because each message now builds on the one before. These are short samples, so take them as a clear direction and not as exact rates.

**Largest legal match, calculated by the real rules:** a player gets 122 to 154 kbit/s, a spectator about 450. With unlimited missiles fired without pause: 550 and 900. A home upload of 5 Mbit/s carries this easily.

### The fault: one message can be too large

PeerJS refuses any single message of 16,300 bytes or more on this kind of channel and reports an error. `accept()` in `src/net/session.js:95` treats every error as "this player left". The first message to anyone who joins, returns or starts watching is the whole situation.

- In the largest standard match that message reached 12.9 KB: safe, but not by much.
- With unlimited missiles and heavy fire it was over the limit 11 to 13% of the time for spectators, up to 2% for players. The largest was 18.0 KB.
- **Confirmed in a real connection:** after one message of 16.4 KB the host had dropped the guest. The guest noticed only 8.3 seconds later, by silence, then came back. If the whole situation is still too large, the same thing happens again.

Each new kind of object makes the message larger, so ordinary matches will reach the limit in time. The fix is to cut large messages into pieces, and add a test that watches the size. It's small. **Done on 29 December 2026:** `src/net/pieces.js`, watched by `test/pieces.test.js` and `test/session.test.js`. Details and results: [large messages](multiplayer-messages.md).

### What it is suitable for

| Goal | Verdict |
| --- | --- |
| Four players | Yes, today. Stutters on lossy lines |
| 8 players | Rules and bandwidth: yes (estimate). Needs more colours, starting places, lobby space and message pieces |
| 16 or more | Only on a dedicated server, with updates that depend on distance |
| More computer opponents | Yes. The limit is drawing |
| Larger maps | Yes for the rules. The sea floor grid and sight distance need work |
| Many wreck pieces | Yes, as long as each computer makes its own small pieces, as now, and only large ones are shared |
| Several people in one submarine | Good fit, slow vehicle. One command stream per player and submarine has to become several |
| First person | Needs prediction for one's own body. New work, but well understood |
| Steam multiplayer | Yes, as a second kind of connection. `Room` accepts any object that can `send` and `close` |
| Matchmaking with strangers | Needs a server for the list of rooms, and trust in who runs the match |
| Browser and Steam together | Only over WebRTC or own servers. Steam's network doesn't document browser players ([Steam Datagram Relay](https://partner.steamgames.com/doc/features/multiplayer/steamdatagramrelay)) |

**Trust.** Guests can't see what they shouldn't. The host's own computer holds everything, so a dishonest host can see or change anything. Fine among friends, not for ranked games.

**The host leaves:** the match ends for everyone. **A guest loses the line:** noticed after 8 seconds, retried for 40, the seat is kept for 45.

### Can the rules run on a server?

Yes, with modest changes. They already run in Node. What is missing:

1. **One map per match object.** Today the map is one shared object, and choosing a map changes shared numbers (`src/sim/terrain.js:73`, `src/sim/room.js:15`). Two matches with different maps in one process would disturb each other.
2. A connection for servers (WebSocket or WebRTC), a room list, basic protection against abuse, and updates without stopping matches.

By the measured cost, one processor core could hold in the order of tens of matches at once (estimate, leaving a wide margin).

### Options

| Approach | Gives | Relative effort | Running cost |
| --- | --- | --- | --- |
| Today: friends host, free services | Works, no promises | None | None |
| **Own broker and paid relay** | Dependable connections | Small | A small server from about €5.50 a month ([Hetzner](https://www.hetzner.com/cloud/)), relay $0.05 for each GB sent ([Cloudflare](https://developers.cloudflare.com/realtime/turn/)) |
| Steam connections in the desktop version | Invites, relaying by Steam | Medium | Within the Steam fee |
| Dedicated servers | Fair host, no host leaving, strangers, cross-play | Large | Depends on players |

Recommended: the second now or before any wider release, the third with the desktop version, the fourth only if strangers playing together becomes a goal.

## 10. How many things can there be?

**The rules, one core, large map (measured). The budget is 33 ms for each step.**

| In the match | Mean ms for each step |
| --- | --- |
| Nothing special | 0.12 |
| 48 submarines | 1.12 |
| 24 destroyers | 0.48 |
| 24 cargo ships | 0.25 |
| 4 carriers with 12 jets, 6 helicopters and 3 escorts each | 0.62 |
| 400 torpedoes | 0.49 |
| 400 missiles | 0.34 |
| 400 mines | 0.18 |
| 48 jets | 0.53 |
| Mixed battle: 6 enemy submarines, 3 destroyers, 4 cargo ships, 6 jets, 60 weapons | 0.38 |
| The same, twice, four and eight times | 0.90, 2.7, 9.2 |
| Fullest match the lobby allows, 12 minutes, three times | 0.77 to 0.83, 99% below 2.5 |

Doubling a mixed battle roughly triples the work at the upper end, because many loops compare everything with everything. A simple grid of neighbours would cure it. **It isn't needed until battles are several times larger than today.** Above that, the network reaches its limit at about the same time: 2.2 Mbit/s for each player at eight times.

**Limits written into the game, and why they exist (read):**

| Limit | Value | Reason | Can it rise? |
| --- | --- | --- | --- |
| Players | 4 | Design, colours, starting places | To 8 with modest work |
| Spectators | 4 | Host's connections | Yes |
| Computer submarines | 6 | Balance | Technically to about 20 to 30 |
| Destroyers, cargo ships | 3, 4 | Balance and drawing | To about 8 each |
| Carriers | 2 | Balance and drawing | To 4 measured |
| Marks and dents on a hull | 6, 8 | Shader cost | With a damage texture instead |
| Lamps near the camera, mirrors | 14, 4 | Shader cost | A little |
| Effect points, sonar points | 40,000, 200,000 | Card and memory | Yes, on the card with WebGPU |
| Wrecks kept | 3 | Drawing | Yes, with simplified wrecks |
| One message | 16.3 KB | Connection library | Yes, by sending pieces |

**Practical budget to design for** (estimate from the tables, at 60 FPS with room for effects, on a PC like this): about 30 detailed ships and aircraft *in view*, 100 weapons in view, 2 carrier groups, 40 crew near the camera. For an average PC, plan for half. More than that needs the drawing work in section 20, which should at least double it.

Whales could not be multiplied by the tool and weren't tested in number.

## 11. Graphics

The renderer draws once, forwards, straight onto the page, and each material turns its own brightness into screen colour. Depth is only available inside the game's own smoke pass. Many modern effects need a second step that looks at the finished picture and its depth.

| What limits | What exactly |
| --- | --- |
| **Present implementation** | No intermediate picture, shadows from one ship at a time, no smoothing after drawing, fixed resolution |
| three.js | The WebGL renderer no longer gets new effects. Versions 187 and 188 removed several screen effects from it, and the replacements exist for WebGPU only ([migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)) |
| WebGL | No general computation on the card, no ray tracing, costly draw calls |
| JavaScript and browser | One thread prepares drawing. Limited control over memory |
| Hardware | Large see-through effects at high resolution |
| Method of making assets | High detail needs source art. No library of scanned materials, no animation library yet |
| Budget | Each effect must fit into about 16 ms with all others |

**The foundation: one picture pipeline.** Draw into a picture with full brightness range and depth, then finish it: exposure, colour, bloom, smoothing. Large task, because all custom materials that write screen colours directly have to be changed. It also makes later effects much cheaper to add. At 3440 x 1440 the extra pictures need about 100 to 200 MB of card memory (estimate).

| Idea | Feasible here? | Cost in work | Cost in speed | Needs first |
| --- | --- | --- | --- | --- |
| Volumetric smoke | Partly there already | Medium | High | Depth picture |
| Volumetric clouds | Yes, in a small picture blended over time | Medium | Medium to high | Pipeline |
| Volumetric light | Under water partly there. Above: yes | Medium | Medium | Depth |
| Indirect light | Only an approximation: sky, sea bounce, baked for ship interiors | Large for general use | Medium | Pipeline. True dynamic: unsuitable |
| Ambient occlusion | Yes. Largest gain for ships and decks for its price | Small after pipeline | Low to medium | Pipeline |
| Contact shadows | Yes | Small after pipeline | Low | Pipeline |
| Better reflections | Four flat mirrors exist. Screen reflections possible | Medium | Medium | Pipeline |
| Better sea | Wave spectrum is possible in WebGL. The rules must know the same large waves | Medium to large | Low to medium | Agreement between rules and view |
| Weather, rain, thunderstorm, lightning | Yes | Medium | Medium | Shared weather in the rules |
| Fog | Yes, simple today, layered later | Small | Low | None |
| More detail under water | Yes | Small to medium | Low to medium | Budgets |
| Better particles | Yes, up to the present order of size. Millions need WebGPU | Medium | Varies | Depth for soft edges |
| Fire that lights its surroundings | Partly there (14 lamps) | Small to medium | Medium | None |
| Destructible surroundings | Prepared breaks: yes. Free breaking of anything: no | Large | Medium | Shared pieces in the rules |
| Higher-resolution textures | Yes | Small | Memory | KTX2 |
| Animated characters | Yes, being built | Medium | Measured: 40 people cost about 1.4 ms | Budgets, levels of detail |
| Ship interiors | Yes, room by room, only what is visible | Large, mostly art | Medium | Loading by area |
| Large cities | As a skyline or port seen from the sea: yes. To walk through: poor fit | Large | High | Streaming, occlusion |
| Better edge smoothing | Yes, blending over time | Medium | Low | Pipeline, movement for each object |
| Resolution that adapts | Yes. Best value for weaker PCs | Small to medium | Gains speed | Better with pipeline |
| Cinematic setting | Yes, for pictures and replays | Small after pipeline | High, by choice | Pipeline |

## 12. Hosting

GitHub Pages only hands out files. Match, drawing and rules run on the players' computers.

| Limit | Consequence |
| --- | --- |
| Files may be kept for 10 minutes only (measured header) | Returning players ask again for every file |
| No custom headers | No shared memory between threads. Not needed today |
| 1 GB site, soft limit of 100 GB a month ([limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)) | About 4,200 first visits a month at 24 MB each |
| Not meant for running an online business (same page) | Must move before anything is sold through the site |
| Every push publishes | No trial version for testers |

| If the host changes, what gets better? | |
| --- | --- |
| Loading | Return visits a little. First visit hardly: most of it is program building |
| Multiplayer, reliability | Only if a broker, relay or server comes with it |
| Frame rate, rules | Nothing |
| Asset streaming | Larger files and lasting caching |

[Cloudflare Pages](https://developers.cloudflare.com/pages/platform/limits/) allows custom headers and trial versions for each branch, with 25 MB for each file on the free plan. It's a small move, and a good one before a public launch. Nothing forces it today.

## 13. Technical debt

| Area | Files | Lines | Size |
| --- | --- | --- | --- |
| Drawing (`view`) | 128 | 15,964 | 1.9 MB |
| Rules (`sim`) | 51 | 7,942 | 711 KB |
| Start, bench, flying (`src`) | 13 | 2,583 | 290 KB |
| Interface (`ui`) | 18 | 2,191 | 243 KB |
| Model viewer (`dev`) | 10 | 744 | 110 KB |
| Network (`net`) | 4 | 377 | 19 KB |
| Tests | 55 | | 478 KB |

- **Very long lines.** About 4,800 of 29,800 lines are longer than 200 characters. Two threads that touch the same line conflict, even when they change different things, and a review can hardly show what changed. With many threads at work this is the most expensive habit in the project.
- **Three files everybody touches:** `main.js`, `game.js`, `stage.js`. Within them are functions far too large to test: `happen` (27 KB, 310 branches) and `playFrame` (21 KB, 380 branches) in `main.js`.
- **Adding a kind of thing means many places.** A new weapon needs entries in the rules, the snapshot, interpolation, stage, warm-up, HUD, map, guide, spectator list and sound. Nothing tells you if one was forgotten.
- **A knot in the rules.** 19 modules around aircraft, carriers and warships import each other in circles. It works, but none can be understood or tested alone.
- **Shared changing state:** the map (section 9), and 94 changing variables at module level, mostly caches in the view.
- **Not in the code:** serious duplication of rules, unsafe dependencies, or drawing inside the rules. About 133 exports are used by no other source file, many only by tests. That is untidy but harmless.

This is ordinary for a project that grew this fast. It isn't a reason to start over.

## 14. WebGPU

WebGPU is the browsers' newer way to the graphics card. It allows general computation on the card and cheaper draw calls.

- **Support (read):** Chrome and Edge on Windows and Mac since version 113, Safari 26, Firefox on Windows since 141 and newer Macs. On Linux and some phones it's still partial ([status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status)). three.js falls back to WebGL 2 by itself, without the computing features.
- **The obstacle:** the WebGPU renderer doesn't accept custom shader materials or changes to standard ones. They have to be rewritten as node materials ([manual](https://threejs.org/manual/en/webgpurenderer)). Here that means 94 materials and changes in 16 files. These are the sea, underwater light, hull damage, fire, smoke and blasts: the whole look of the game.
- **Not gradual in one picture.** One renderer draws one picture. Both could live side by side in the code, but each frame uses one. So there would be two versions to maintain for a while.
- **Gain (not tested):** much larger particle systems, hiding of unseen objects on the card, and probably less processor time per object. How much less with this game's scenes is unknown.
- **Risk:** visible differences everywhere, and driver faults that differ by computer.

**Recommendation:** not now, but plan for it, because three.js puts its new work there. When the picture pipeline is built, choose a structure that could be ported. Then make **one trial**: the sea, one hull with damage and one plume, in a separate page, with 32 submarines and 100,000 particles. Go on only if it halves the processor time or allows effects that WebGL can't, with equal looks and shorter program building.

## 15. WebAssembly and threads

| Idea | Verdict |
| --- | --- |
| Rules in WebAssembly or Rust | No. They take 2.5% of a core. A rewrite would give up a clean, tested code for nothing visible |
| More threads for the rules | No, same reason |
| Shared memory | No need. Messages from the worker cost 2.3 ms a second. It would also need another host |
| Drawing in a worker | Possible, large change. Helps stutter, not the total. Try joining draw calls first |
| Building shapes and decoding in workers | Yes, when loading is reworked |
| Less garbage | Worth doing where profiles show it. Calm play showed no trouble |
| Neighbour grid | When battles grow beyond about four times today's |
| Computing on the card | With WebGPU only |
| Spreading updates over frames | Good for distant ships' effects and crew. Cheap |

WebAssembly would make sense for one new, heavy, closed task: water flowing through compartments in detail, or a physics library for loose objects in first person.

## 16. Desktop packaging

| | Electron | Tauri | Own native shell | Other engine |
| --- | --- | --- | --- | --- |
| Code reused | Nearly all | Nearly all | Rules at best | Little |
| Graphics | Same Chrome everywhere | Windows: Edge's engine. Linux: another browser engine, with known graphics trouble ([source](https://v2.tauri.app/develop/debug/linux-graphics/)) | Whatever is written | The engine's |
| Size added | Large, a whole browser (order of 100 MB or more) | Very small | Small | Medium |
| Steam overlay | Works with settings that force drawing into one process, per [community notes](https://github.com/JamesMoulang/electron-steam-notes) | Reported not to work on Windows ([source](https://www.construct.net/en/blogs/ashleys-blog-2/trying-show-steam-overlay-1861)) | Yes | Yes |
| Steam functions | Existing bindings, for example [steamworks-ffi-node](https://github.com/ArtyProf/steamworks-ffi-node) | Possible through Rust | Direct | Direct or plugins |
| Steam Deck | Likely, must be tried | Doubtful | Large effort | Good |
| Upkeep | A new major version every 8 weeks, three supported ([source](https://www.electronjs.org/docs/latest/tutorial/electron-timelines)) | Depends on each system's browser | Everything | Engine versions |
| Effort | Small to medium | Small to medium | Very large | Very large |

**Electron is the right choice for this game,** because it brings the same graphics everywhere, and because of the overlay. The size matters little on Steam.

**What the desktop version solves:** downloads, offline play, saves, full screen and mouse without browser rules, a guaranteed graphics setting, Steam functions, larger art, and no dependence on a website.

**What it does not solve:** draw-call cost, the missing picture pipeline, the building of graphics programs on first start (though they stay stored), host cheating, and WebGL's limits.

## 17. Steam

Feasible, with nothing found that rules it out. What Steam asks:

| Topic | State |
| --- | --- |
| Fee | $100 for each game, returned after $1,000 of adjusted revenue ([source](https://partner.steamgames.com/doc/gettingstarted/appfee)) |
| Timing | 21 days between paying and release, at least two weeks with a public "coming soon" page, review of 1 to 5 days ([source](https://partner.steamgames.com/doc/gettingstarted/onboarding)) |
| AI | Content made with AI that players see must be declared. Tools that only help development need not be ([source](https://partner.steamgames.com/doc/gettingstarted/contentsurvey)). **This game would have to declare it if its models, pictures or texts count as such.** |
| Overlay, invites, achievements | Through bindings. **The overlay is the main technical risk** |
| Cloud saves | Simple: Steam can copy a folder without code ([source](https://partner.steamgames.com/doc/features/cloud)). Settings are now kept in the browser's storage and need to go into a file |
| Steam Deck | "Verified" needs everything playable with a controller, readable text and 30 FPS at 800p ([source](https://partner.steamgames.com/doc/steamdeck/compat)). **The game has no controller support yet,** and uses most of the keyboard. That's the largest Deck task |
| Workshop and mods | Possible later. Map layouts and loadouts are the natural start |
| Offline | The rules already run locally. Only fonts, files and connections need checking |
| Licences | A list of all models, motion data and sounds with their terms is needed before selling. The new crew's motion data requires credit |

Beyond technology, a paid game needs a tutorial, key settings, controller support, languages, crash reports, and tests on many computers. Together these are probably more work than the packaging.

## 18. Comparison with other engines

Relative effort: S small, M medium, L large, XL a rebuild of most of the game.

| | Improve what exists (WebGL) | three.js with WebGPU | Desktop package of it | Godot 4 | Unity 6 | Unreal 5 |
| --- | --- | --- | --- | --- | --- | --- |
| **Effort** | S to L, in steps | L | S to M | XL | XL | XL |
| **Kept** | Everything | Everything but shaders | Everything | Design, numbers, source models. Rules must be translated or embedded | Same | Same |
| **Best graphics reachable** | Good to very good for this game | Very good | Same as inside | Very good on desktop | Excellent | Best |
| **Many objects** | Medium | Better | Same | Good | Very good | Very good |
| **Characters, first person** | Must be built | Must be built | Same | Built in | Built in, mature | Built in, strongest |
| **Web version** | Excellent | Good | Beside it | Limited: WebGL 2 with the simplest renderer ([source](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_web.html)) | Works, large, no real-time indirect light. WebGPU is experimental ([source](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/webgl/develop/graphics/web-gpu)) | No official one |
| **Play by a link** | Yes | Yes | Web beside it | Reduced | Reduced | No |
| **Steam, Deck** | Through the package | Through the package | Yes, with trial | Good | Very good | Good, heavier |
| **Consoles** | Hard | Hard | Hard | Through partners | Yes | Yes |
| **Multiplayer** | Exists | Exists | Exists, plus Steam | Rebuild | Rebuild | Rebuild on strong base |
| **AI-assisted work** | Excellent: all text, runs in a hidden browser, fast tests | Good, fewer examples | Same | Good: text files | Medium: editor-bound files | Weak: large, visual scripts, slow builds |
| **Automatic tests and pictures** | Excellent, exists | Good | Good | Possible | Possible | Heavy |
| **Licence cost** | None | None | None | None | Free to $200,000 of revenue, then from $2,310 a year for each seat ([source](https://unity.com/products/pricing-updates)) | Royalty above a revenue limit. The licence page could not be read for this report |
| **Main risk** | Reaching a ceiling later | Look changes, unknown gain | Overlay | Months without new features | Same, and dependence | Same, and losing the web |

**Why not move.** The things an engine does better, such as characters, lighting and large land areas, are not what this game is mostly about. What makes it special, such as its sea, damage, sonar and nuclear effects, would have to be built again in any engine. The present way of working also depends on code that can be written, run and photographed automatically.

**What would change this advice:**

- The core of the game becomes walking through large detailed places.
- Consoles become a firm goal.
- A trial room with ten animated people and good light can't hold 60 FPS on an average PC, even after the pipeline and draw-call work.
- An artist team joins that needs an editor.

**If a move ever comes,** it is cheaper after the rules are untangled, and more expensive with every custom shader. Since shaders are needed for the present game anyway, that's no reason to stop.

Of the rest, Babylon.js is the only close alternative on the web. It is more complete than three.js, but moving would cost nearly as much as WebGPU, with no gain large enough to justify it (judgement, not tested).

## 19. Recommended long-term architecture

```mermaid
flowchart TB
  subgraph Core["Core: plain JavaScript, no browser, fully tested"]
    R["Rules, one object per match with its own map"]
    K["One description for each kind of ship, aircraft and weapon"]
    P["Message format: pieces, version, size limits"]
  end
  subgraph Client["Client: one for web and desktop"]
    V["View: picture pipeline, budgets, levels of detail"]
    U["Interface and input: keyboard, mouse, controller"]
    A["Assets: packed, in groups, loaded when needed"]
  end
  subgraph Adapters["Thin adapters, only where platforms differ"]
    N["Connections: WebRTC, Steam, server"]
    S["Storage: browser, file"]
    X["Extras: achievements, invites, overlay"]
  end
  Core --> Client
  Client --> Adapters
  Adapters --> W["Website"]
  Adapters --> E["Electron on Steam"]
  Core --> D["Dedicated server, only if needed"]
```

**Decide now:** one codebase for web and desktop. Rules stay free of the browser. Each object gets a budget. Messages may have any size.

**Leave open safely:** WebGPU, dedicated servers, matchmaking, consoles, mods, TypeScript.

**Avoid:** a general entity system, a home-made engine layer, a second renderer "just in case", or adapters before a second platform exists. The Electron trial in section 20 shows which ones are needed.

## 20. Prioritised roadmap

"Alone" means it can be done in its own pull request without waiting for others.

### Step 1: foundations, before the next large feature

| Improvement | Benefit | Evidence | Work | Risk and possible regressions | Depends on | Alone |
| --- | --- | --- | --- | --- | --- | --- |
| **1. Send large messages in pieces,** with a size test | No lost players in large matches | Confirmed fault, section 9 | Small | Low. Protocol version must rise | None | Yes |
| **2. Own broker and relay** | Friends can rely on connecting | Free services without promises | Small to medium | Low. Small monthly cost | A decision | Yes |
| **3. Speed and size budget checks** in each pull request: files, programs, message size. A frame test on a real PC before large merges | Faults seen before players see them | None exists today | Small | Low | None | Yes |
| **4. One map per match object** | Servers, easier tests | `terrain.js:73` | Small to medium | Medium: many files read `WORLD` | None | Yes |
| **5. Shorter lines, one automatic formatting,** then split `main.js`, `stage.js`, `game.js` by subject | Fewer conflicts, better reviews | 4,800 long lines | Medium | High for open branches: do it when no other thread is open | A quiet moment | No |

### Step 2: speed and start

| Improvement | Benefit | Evidence | Work | Risk and possible regressions | Depends on | Alone |
| --- | --- | --- | --- | --- | --- | --- |
| **6. Measure on two weaker computers** | True requirements, right priorities | Nothing known today | Small | None | Access to the PCs | Yes |
| **7. Fewer and shared graphics programs** | Shorter first start | 11.9 of 15 s | Medium | Medium: looks may change | None | Yes |
| **8. Load PeerJS only when connecting** | About 1.5 s | Measured | Small | Low | None | Yes |
| **9. Pack all models alike, compressed textures, free the copies** | Less download and memory | 473 MB copies, uncompressed fish and jet | Small to medium | Low to medium: visible texture quality | None | Yes |
| **10. Join and share draws** for jets, helicopters, weapons, destroyers | Largest gain in full battles | Section 7 | Medium | Medium: moving and damaged parts | 3 | Yes, by kind |
| **11. Resolution that adapts** | Smoothness on weaker PCs | Fixed steps today (`main.js:1734`) | Small to medium | Low | None | Yes |
| **12. Positions that may be skipped when late** | Smooth play on lossy lines | Gaps of up to 0.5 s at 1% loss, section 9 | Medium | Medium: the format of changes. Needs tests with loss | 1 | Yes |
| **13. Electron trial** with overlay, Steam's test app, Steam Deck if possible | Answers the main Steam question early | Section 16 | Small to medium | None for the game | None | Yes |

### Step 3: the next level of graphics

| Improvement | Benefit | Evidence | Work | Risk and possible regressions | Depends on | Alone |
| --- | --- | --- | --- | --- | --- | --- |
| **14. Picture pipeline** | Opens most items in section 11 | None exists | Large | High: every material's colours. Needs before and after pictures of everything | 3, 5 | Yes |
| **15. Occlusion, contact shadows, soft smoke, smoothing, bloom** | Clearly better ships and decks | Section 11 | Small to medium each | Low, each can be switched off | 14 | Yes, each |
| **16. WebGPU trial** | A decision based on facts | Section 14 | Medium | None, separate page | 14 | Yes |

### Step 4: only when the goal calls for it

| Improvement | When | Work | Depends on |
| --- | --- | --- | --- |
| **17. One description for each kind of thing** | Before several new ship or weapon classes | Medium | 5 |
| **18. Prediction for one's own movement** | Before first person or shared jets online | Medium to large | None |
| **19. Loading by area, visible rooms only** | Before interiors | Medium to large | 9 |
| **20. Controller, key settings** | Before Steam | Medium | None |
| **21. Steam connections and invites** | With the Steam version | Medium | 1, 13 |
| **22. Dedicated servers, room list** | If strangers should play together | Large | 1, 4 |
| **23. Neighbour grid in the rules** | Battles above four times today's | Small to medium | None |

No times are given in weeks, on purpose. The speed of work here is unusual, and most of it goes into looking and adjusting.

## 21. What to change immediately

1. Send large messages in pieces (item 1). It is a real fault.
2. Decide about own connection services (item 2).
3. Add the automatic budget checks (item 3), before more models and effects arrive.
4. Give the new crew people a budget before they spread to every ship.

## 22. What should stay as it is

- three.js, WebGL and JavaScript for now.
- The rules, apart from the shared map. Their style of hand-written movement fits.
- Host authority, hiding of undiscovered enemies, sending only changes, and the blending in between.
- The worker for the match, and one path for single-player and multiplayer.
- Building programs before the menu.
- Models built in code where they exist and look good.
- The very short list of dependencies.
- Tests, the bench, the model viewer and the visual quality process.

## Future features by effort

| Feature | Group | Why |
| --- | --- | --- |
| New submarine classes | Targeted | Sizes and hatches of the one hull are assumed in many places |
| More damageable systems, tube and silo damage | Easy | The pattern exists |
| Flooding by compartment | Easy as a rule. Targeted if visible inside | Cheap numbers. Interiors are missing |
| Hull deformation | Targeted | Exists, limited to 8 dents |
| Structural destruction | Targeted | Prepared breaks exist. Free breaking: significant |
| Wreckage, better sinking | Easy | Exists. More wrecks need simpler models |
| Ammunition explosions | Easy | Rules and effects exist |
| Better fire and smoke | Targeted | Pipeline for soft edges and light |
| Volumetric weather | Significant | Pipeline and shared weather |
| Rain, storm, lightning | Targeted | Rougher sea must be the same in rules and view |
| Fog | Easy | |
| Underwater light, floodlights | Easy to targeted | Light system exists, number of lamps limited |
| Larger maps | Targeted | Sea floor detail, travel time |
| Volcano | Targeted | A land form plus effects |
| Port | Targeted | Many objects: shared drawing |
| City as backdrop | Targeted | Simplified, distant |
| City to enter | Potentially unsuitable | Streaming, streets, people: another kind of engine |
| Oil rigs | Easy to targeted | Like a ship that doesn't move |
| Larger fleets, several carriers | Targeted | Draw calls first. The rules are ready |
| More aircraft | Targeted | Same |
| More personnel, animated people | Targeted | Budgets and distance levels |
| Marine life | Easy | Exists. Watch texture memory |
| UAVs | Easy | Like the SeaScan drone and jets |
| Tactical maps | Easy | Interface only |
| Replenishment | Easy to targeted | New rules, few new techniques |
| Explorable interiors | Significant | Loading by area, light, walking |
| First person | Significant | Walking on moving ships, prediction, animation |
| Several stations in one submarine | Targeted to significant | Seats, shares of control, several players to a ship |
| Working physical controls | Significant | Needs interiors |
| Special operations, boarding | Significant, partly unsuitable | A second game: fighting on foot |
| Larger matches | Targeted to 8, significant above | Section 9 |
| Matchmaking | Significant | Server and accounts |
| Dedicated servers | Targeted for the rules, significant to run | Section 9 |
| Steam release | Targeted technically | Section 17 |

**The largest cost driver in the list is first person.** Interiors, stations, controls, special operations and boarding all rest on it. It deserves one small trial, a single control room with two players on a moving submarine, before anything is planned around it.

## 23. Decisions for the owner

1. **Is Steam a real goal, and roughly when?** Recommended: treat it as likely, and allow the Electron trial now.
2. **May the project cost a little each month** for own connection services? Recommended: yes, before inviting anyone beyond friends.
3. **How important is playing by a link in the browser** once a desktop version exists? Recommended: keep it. It is the strongest argument for the present technology.
4. **Who plays with whom?** Friends only keeps things simple. Strangers mean servers.
5. **How far should first person go?** Recommended: one trial room first.
6. **Which is the weakest computer that must run it well?** Recommended: name one, and test on it.
7. **May other work pause briefly** for the formatting and splitting of files (item 5)? Recommended: yes, at the next moment when few pull requests are open.

## Continuing the work in progress

Ships, damage, effects, weapons, captains, animals and sounds can go on without risk of rework. Hold back two things. New screen-wide effects should wait for the picture pipeline, because they'd be built twice. And new crew people should wait for a budget, since the measured cost is fine for 40 near the camera, but memory adds up with each new kind of person.

## How it was measured

- AMD Ryzen 7 9800X3D (8 cores), NVIDIA RTX 5070 Ti with 16 GB (driver 621.47), 32 GB memory, Windows 11.
- Chrome 159 without a visible window, drawing on the real card through ANGLE and Direct3D 11. Each run records the card. **No software rendering is included.** Card times read slightly higher this way than in a visible window.
- 3440 x 1440, quality High, the default. Other programs were quiet, and the timed runs came one after another.
- The rules were timed in Node 26 on one core.
- Card memory is read for the whole computer, before and during a run.

**To repeat it:** see [`tools/assess/README.md`](../tools/assess/README.md). The shortest way is to open the published game with `#bench` at the end of its address.

### Not covered

- Weaker computers, laptops, Mac, Linux, Steam Deck, and other browsers.
- Real internet connections, home routers that need the relay, and four different computers.
- An unbroken session of hours. Five full battles in a row were run instead.
- Electron, the Steam overlay, WebGPU, and other engines: researched, not tried.
- Whales in large numbers, and a carrier at close range with the new crew (not merged yet; its own thread's figures are quoted).
