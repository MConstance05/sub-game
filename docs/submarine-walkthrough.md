# Walking through the grey submarine

For the owner, on the PC with the graphics card. Development only: nothing of this is in the public game.

## Starting

1. In the project folder, get the branch `feature/submarine-prototype` (or ask Claude to do that on the PC).
2. Double click **`walk.cmd`**. The first time it fetches what it needs, which takes a minute. Your browser opens by itself.
3. Click on the page. The mouse now looks around. **Escape** gives it back, a click on the picture takes it again. **G** is full screen.

**On another computer, without the project:** `node tools/boat/page.mjs` makes the whole walk into one web page that loads nothing else (`.perf/walk-page/index.html`). It is published as a private page of the owner and shared from there.

Close the black window to stop. If the page says "SwiftShader" at the top right, the browser is not using the graphics card: turn on hardware acceleration in its settings.

## Keys

| Moving about | |
| --- | --- |
| W A S D, mouse | walk and look. Shift: hurry |
| Arrow keys, or drag with the button held | look, where the browser does not give the mouse away |
| E | open and close doors, climb ladders, sit down and get up, use the helm and the command table. On a ladder, look up or down to choose the way |
| O | all watertight doors open, or all shut |
| H | your height: 1.66, 1.79 or 1.92 m |
| K | camera fixed to the deck, or leaning as a body does |

| Comparing | |
| --- | --- |
| N | the other layout, at the same place, at once |
| M | pipes, ducts and cabinets on or off |
| V | the boat from outside, and back. Mouse turns, wheel comes nearer |
| T | top of the sail, when the boat is on the surface (6) |

| What the boat does | |
| --- | --- |
| 1 2 3 | stop, steady speed, full speed |
| 4 5 6 | full speed with a hard turn, dive to 180 m, to the surface |
| 7 8 | bow down 25 degrees, a blast nearby |

| Trouble | |
| --- | --- |
| ] and [ | more or less water in the room you are in (hold) |
| B | a hole in the hull beside the control room, seen from inside and outside |
| L | lights: white, red for the night, emergency |

| The rest | |
| --- | --- |
| **R** | **reset: dry, whole, doors shut, boat still, back in the control room** |
| F | frames a second, time of each frame, the size really drawn, and the graphics card |
| X | resolution 100, 75 or 50 %, for a slower computer |
| P | what is being drawn |
| C | the list of keys |

**Sitting at the helm:** A D rudder, W S speed, Q Z rise or sink. **At the command table:** the mouse moves the pointer, a click sets a course that the boat follows, the wheel zooms. E leaves both.

## A round of ten minutes

1. Control room, layout 1, M off and on: how much do pipes alone change it?
2. N for layout 2, same place. Sit at a desk, at the helm, stand at the table. H for all three heights.
3. E at the after door, walk between the silos to the reactor and the auxiliary room. Back, down the ladder to the mess, and once more to the bunks and showers.
4. 3, then 4, then 7 while walking. K for the other camera.
5. L twice, then hold ] in the bunk room until the water is at your chest.
6. R. B, look up to starboard. V to see it from outside.

## What to tell me

- Layout 1, layout 2, or what to take from each. Is anything too tight or too empty?
- Is the way between the seats and the table wide enough (1.3 m in layout 1, 0.8 m in layout 2), and is the height of your eyes right?
- Does the leaning camera feel good, or make you queasy?
- Walking speed: 1.35 m/s, 2.7 hurrying.
- Does it stay smooth? Anything red in the bars at the top right (slower than 30 frames a second).

Not there yet, on purpose: hands and body, footsteps and sounds, people who move, looks, water that runs from room to room.
