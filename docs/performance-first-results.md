# Performance: the first results on a real graphics card

Measured with `npm run perf` on a Ryzen 7 9800X3D, GeForce RTX 5070 Ti (driver 621.47), 32 GB, Windows, Chrome 159, WebGL 2 over Direct3D 11. Loading, the parts of a picture, rules and connections on 2026-12-29 (version c9cc0c9); frames a second and the detailed crew member on 2026-12-30, when the test had been corrected (b1baf5b, the same game). The computer was quiet. Nothing was optimised for this; the suggestions at the end have not been commissioned.

How to read it: **measured** is a time on that computer, **counted** is the same everywhere, **estimated** is worked out. The same version ran 6 to 12% faster later that evening, so small differences between two evenings mean nothing.

## Frames a second (measured, high quality, 3 runs, 3440 x 1440)

| Scene | Average | Slowest 1% | Draw calls (counted) |
| --- | --- | --- | --- |
| Main menu | 344 | 275 | 218 |
| Standard match | 383 | 235 | 224 |
| Missiles overhead | 259 | 159 | 367 |
| Three destroyers and four cargo ships close by | 223 | 187 | 734 |
| Flight deck among the crew | 219 | 150 | 456 |
| 16 nuclear explosions | 162 | 110 | 419 |
| Aircraft carrier with its group | 159 | 126 | 1,016 |
| The fullest match of the lobby | 146 | 72 | 1,097 |
| Defences at work | 131 | 73 | 668 |
| The largest fleet of the lobby | 102 | 89 | 1,979 |

37 scenes were timed. All reach the provisional targets, none had a stutter, and the longest single picture took 21 ms. Four were left out to save time: sunrise, the depths at night, and two that go beyond what the game allows.

The first run on 2026-12-29 seemed to show stutters (22 frames a second for the slowest 1% in the menu). They came from the test, which handed pictures over faster than the card could draw them. It now waits for the card, which makes light scenes read lower than before (the menu 344 instead of 416) without any change to the game.

Smaller pictures (first run): a standard match reached 409 at 2560 x 1440 and 596 at 1920 x 1080 medium, but the carrier only 154 and 151. Scenes with many ships are held back by the processor, which has to hand over every draw call, so a lower resolution hardly helps them.

## The detailed crew member (pull request 130) beside today's crew

The same place at sea with nobody in it takes 2.63 ms for each picture. Which files and levels of detail were drawn was recorded for every scene.

| People | Today: ms, average, slowest 1% | Detailed: ms, average, slowest 1% | Triangles of the people, today and detailed |
| --- | --- | --- | --- |
| 1 | 2.72, 367, 262 | 2.86, 350, 272 | 15,188 and 53,199 |
| 8 | 2.74, 365, 269 | 3.03, 330, 255 | 121,504 and 425,592 |
| 40 | 2.78, 360, 263 | 3.38, 296, 230 | 607,520 and about 1.7 million |
| 80 | 2.77, 361, 281 | 3.48, 288, 228 | 1.0 and 2.2 million |

- On the full flight deck, 40 detailed people beside today's crew: 212 to 193 frames a second, the slowest 1% 155 to 149.
- With 40 people the graphics card needs 0.60 ms more than for today's crew, the processor 0.18 ms, of which their movements are 0.07 ms.
- Draw calls: 219 instead of 208 for 40 people, hardly more for 80. They are shared, as is the memory: 168 MB once for everybody (1,438 to 1,606 MB).
- Levels of detail work: the finest (177,812 triangles) only within 3 m, then 53,199, about 14,000 and 6,006. At 60 m, 40 people cost 0.07 ms more than today's.
- Loading: 15.8 instead of 15.3 s on a first visit, 8.7 instead of 8.5 s later. 6.9 MB of files instead of 0.7.
- Against the budget for people ("crowd"): draw calls for 40 people are above it (13, with 6 as the guide), and so are triangles, memory and files. On this computer that costs little and buys the approved looks, so it is a reasoned exception, not a reason to simplify. A weaker graphics card has not been measured.

**Before it goes into the game:** its first appearance builds a graphics program during play, which can freeze the picture for a moment (it has to be drawn once in `src/view/warm.js`), and at most 40 of the new people can be shown on all ships together (`MOST` in `src/view/crewman.js`; 80 were measured in a copy with that raised). Outfits for other crews should share these pictures, because each further set adds memory.

## What costs the most

- **Ships, aircraft and weapons:** without them, the largest fleet takes 4.4 ms less of the processor and 2.0 ms less of the graphics card for each picture (11.6 ms altogether).
- **Draw calls of each further one (counted):** aircraft carrier 124, destroyer 88, fighter jet 54, torpedo 40, helicopter 38, submarine 21, cargo ship 19, radar plane 17, cruise missile 9, whale 1.
- **Today's crew is cheap:** 80 people instead of 1 take 0.05 ms more for each picture, 0.13 ms of the processor, and no further draw call.
- **Memory of the graphics card (estimated):** about 1,440 MB after loading, of which 992 MB are pictures. The largest files there: fighter jet 197 MB, fish 172, carrier 100, destroyer 90, radar plane 88, carrier deck picture 64.
- **Large models without a coarser level for the distance:** submarine (120,000 triangles), missile defence, canister launcher, ballistic missiles, nuclear torpedo.

## Loading (measured, files from the same computer, so without the internet)

| | First visit | Later visits |
| --- | --- | --- |
| Until the menu | 17.6 s | 10.5 s |
| of that "Getting your graphics card ready" | 13.9 s | 7.0 s |
| From the button to a match | 1.0 s | 1.0 s |

A first visit fetches 37 MB: about 6 s more at 50 Mbit/s (estimated).

## Rules of the game, connections, memory

- One step takes 0.09 ms in a usual match and 0.41 ms in about the largest one, of the 33 ms there are. Eight times the largest takes 9.1 ms.
- Messages (counted): a player gets 41 kbit/s in a usual match and 158 in the largest; the host sends 507 and 2,416 with four players and four spectators.
- On a poor line there were no late gaps up to 1% loss. At 3% loss, and at 90 ms delay with 2% loss, there were 6 each, the longest 0.32 and 0.43 s.
- After repeated matches nothing stays behind (cloud run). Going through the guide leaves 4 shapes each time (small, real).
- In 8 minutes of battles, script memory went up and down between 552 and 722 MB, and no graphics program was added. That is too short to rule out slow growth.

## Does it notice a slowdown?

Yes, for everything that was tried: more draw calls, triangles, textures and memory, a graphics program that appears in play, a doubled file, a slower simulation, larger messages, shapes left behind (all without a graphics card), and 4 ms more for each frame (critical) and a slower start (warning, because two runs are not certain) on this computer. The unchanged game raised one false warning, in the slowest frames of the menu, from the fault of the test described above.

## Suggestions, best first. None of them has been started

| | What | Benefit | Risk |
| --- | --- | --- | --- |
| 1 | Shorten "Getting your graphics card ready", for example with fewer or simpler graphics programs (204 today). Everything still has to be ready before the menu shows, as the owner decided | High: 14 of 18 s on a first visit | Medium: a program that is missed freezes the game when it first appears |
| 2 | Join the parts of a torpedo that never move by themselves (40 draw calls each) | Medium in salvos | Low |
| 3 | Fewer draw calls for destroyers and carriers | High in large fleets | Medium: damage needs separate parts |
| 4 | A coarser submarine for the distance | Small to medium | Low |
| 5 | Pictures that stay compressed on the graphics card, starting with the jet | High for computers with little graphics memory (992 MB of pictures) | Medium: looks have to be compared closely |
| 6 | Tidy up the 4 shapes the guide leaves behind | Small | Low |
| 7 | Smoother play at 2% loss and more | Medium for players on a poor line | High: changes the messages between players |

## Still open

A long session of 30 minutes or more, a computer that is weaker than this one, other browsers and graphics cards of other makers, and two real homes with the internet between them.
