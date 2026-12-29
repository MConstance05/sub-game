# Performance: the first results on a real graphics card

Measured on 2026-12-29 with `npm run perf`, version c9cc0c9 (the published game of that evening). Ryzen 7 9800X3D, GeForce RTX 5070 Ti (driver 621.47), 32 GB, Windows, Chrome 159, WebGL 2 over Direct3D 11. The computer was quiet. Nothing was optimised for this; the suggestions at the end have not been commissioned.

How to read it: **measured** is a time on that computer, **counted** is the same everywhere, **estimated** is worked out. The same version ran 6 to 12% faster later that evening, so small differences between two evenings mean nothing.

## Frames a second (measured, average, high quality, 3 runs, 3440 x 1440)

| Scene | Frames a second | Draw calls (counted) |
| --- | --- | --- |
| Main menu | 416 | 218 |
| Standard match | 342 | 224 |
| Missiles overhead | 216 | 367 |
| Three destroyers and four cargo ships close by | 211 | 734 |
| Flight deck among the crew | 211 | 456 |
| 16 nuclear explosions | 146 | 419 |
| Aircraft carrier with its group | 141 | 1,016 |
| The fullest match of the lobby | 123 | 1,097 |
| Defences at work | 122 | 668 |
| The largest fleet of the lobby | 86 | 1,979 |
| Twice that fleet (more than the game allows) | 53 | 3,285 |

All 40 scenes that the game allows reach the provisional targets for the average (100 in usual scenes, 60 in heavy ones).

Smaller pictures: a standard match reaches 409 at 2560 x 1440 and 596 at 1920 x 1080 medium, but the carrier only 154 and 151. Scenes with many ships are held back by the processor, which has to hand over every draw call, so a lower resolution hardly helps them.

**Not known yet: the slowest 1%.** The test handed pictures over faster than the card could draw them, until the driver held it up. That made light scenes look as if they stuttered (22 frames a second for the slowest 1% in the menu). The test is corrected, but has not run on the graphics card since. Because the fault only makes them look worse, the values of the heavy scenes are lower limits: at least 97 with the carrier, 72 with the largest fleet, 58 in the fullest match.

## What costs the most

- **Ships, aircraft and weapons:** without them, the largest fleet takes 4.4 ms less of the processor and 2.0 ms less of the graphics card for each picture (11.6 ms altogether).
- **Draw calls of each further one (counted):** aircraft carrier 124, destroyer 88, fighter jet 54, torpedo 40, helicopter 38, submarine 21, cargo ship 19, radar plane 17, cruise missile 9, whale 1.
- **Crew is cheap:** 80 people instead of 1 take 0.17 ms more for each picture and one draw call.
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

Yes, for everything that was tried: more draw calls, triangles, textures and memory, a graphics program that appears in play, a doubled file, a slower simulation, larger messages, shapes left behind (all without a graphics card), and 4 ms more for each frame (critical) and a slower start (warning, because two runs are not certain) on this computer. The unchanged game raised one false warning, in the slowest frames of the menu, from the fault described above.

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

The slowest 1% with the corrected test (about 35 minutes for all scenes), a long session of 30 minutes or more, a computer that is weaker than this one, other browsers and graphics cards of other makers, and two real homes with the internet between them.
