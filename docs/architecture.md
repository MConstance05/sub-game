# Map of the code

Where things are and which lines not to cross, for whoever starts working here. It names files and functions, not line numbers. Why things are as they are, and what is fragile: [codebase health](codebase-health.md). What players do: the [README](../README.md).

## The parts

```
 page of a player                              page of the host only
 src/main.js ── orders ──► src/net/session.js ──► src/net/host-worker.js ──► src/sim/room.js ──► src/sim/game.js
   ▲      ▲                      │ (WebRTC for guests)                       seats, rounds,      the match, 30 steps
   │      └── news, snapshots ◄──┘ ◄──────────── 20 times a second ───────── scores, settings    a second
 src/net/interp.js blends snapshots
   └──► src/view/stage.js (sea, models, effects)   src/ui/hud.js (instruments, map)   src/ui/audio.js
```

| Folder | What is in it | Start reading at |
| --- | --- | --- |
| `src` | Start, keys, orders, news and what the camera follows | `main.js`: `KEYS`, `onMessage`, `onEvent`, `gameFrame`. Flying: `fly.js`, `jetfly.js`, `doorfly.js`. Watching: `watch.js`, `eyes.js`. Errors: `faults.js` |
| `src/sim` | All rules. Plain JavaScript that also runs in Node | `game.js`: `tick`, `action`, `input`, `snapshotFor`. Numbers for balance: `constants.js`, and tables beside what they describe |
| `src/boats` | What a submarine is: size, rooms, hatches. Data without code, read by rules, picture and tools | `multipurpose.js`, `shape.js` |
| `src/net` | Connections and messages | `session.js`, `host-worker.js`. Checks of what arrives: `check.js`. Large messages: `pieces.js`. Only what changed: `slim.js` |
| `src/view` | Everything drawn in 3D | `stage.js` holds all of it. Shaders are built before play in `warm.js` |
| `src/ui` | Instruments, menus, guide, sound, stored settings | `hud.js`, `lobby.js`, `guide.js`, `remember.js` |
| `src/dev` | Model viewer and panel for developers. Never in the public build | `inspect.js` |
| `test`, `test/browser` | Tests in Node, and the built game in a browser | `test/helpers.js` |
| `tools/perf`, `tools/assess` | Measuring speed and cost | `tools/perf/README.md` |
| `tools/models` | Packing model files small, and the originals of the twelve older ones | `tools/models/README.md` |

## Who owns what

| What | Owner |
| --- | --- |
| Everything in the match: positions, stocks, hits, what each captain knows | `Game`, on the host only |
| Players, seats, settings, rounds, scores | `Room`, on the host only |
| What this player looks at, has locked, or has open | `play` in `main.js` |
| This player's own settings, stored in the browser | `settings` in `main.js`, through `ui/remember.js` |
| The present map | `WORLD` and `terrain`, one for the whole process. So one worker plays one match |
| Models, effects | `Stage`. `clear()` empties it between matches |

## Lines not to cross

1. **The host decides.** A page asks (`act(...)`) and draws what comes back. A check on the page is a courtesy to the player; the same check in `game.js` is the rule.
2. **`src/sim` imports nothing from the page.** No `document`, no `Math.random` (use `this.random`) and no clock: the same chance and orders give the same match (`test/matches.test.js`).
3. **Nothing from another computer is trusted.** `check.js` turns away what isn't a plain small message. What the values mean is still checked where they are used: `Number.isFinite`, a known name, a possible index. Text goes through `esc()` once, where it enters HTML.
4. **Two kinds of error.** A bad message is dropped and written down, and the match goes on. An error of the rules ends the match with a reason, because nobody knows what state it is in (`Room.broke`). Don't catch and ignore: use `faults.report` or `missing('what')` on the page.
5. **A snapshot is made afresh for each player**, holds only what that player may know, and never holds Infinity: stocks go through `packed` and back through `unpackStock` (`sim/stock.js`).
6. **A changed message needs a higher `PROTOCOL`** in `constants.js`. An extra field that older pages can ignore doesn't.
7. **The place of a hidden part is only right after it was asked for.** The scene works out places for what is shown and has moved (`src/view/places.js`). Whoever reads `matrixWorld` of a part that may be hidden calls `updateMatrixWorld()` on its model first, or `updateWorldMatrix(true, false)` on the part when that one is enough.

## Where to look for common jobs

| Job | Files | What reminds you |
| --- | --- | --- |
| A weapon | `constants.js` (numbers), a file of its own in `sim` such as `hyper.js`, `game.js` (`action`, `tick`, `snapshotFor`), `rules.js` (`WEAPONS`, `LOADOUT`), `stock.js`, `ui/icons.js`, `ui/hud.js` (`SLOTS`), `ui/guide.js`, `view/showcase.js`, `main.js` (`KEYS`, `NEEDS`, `CONTROLS`), `README.md`. Against ships: `WARSHIP.wound` | `complete`, `stock`, `guide` tests |
| The size of the submarine, its rooms, hatches and what is inside | `src/boats/multipurpose.js`, `multipurpose-inside.js`. `sim/ports.js`, the rules, `view/hull.js` and `view/interior.js` read it | `boats` test |
| Whether something may be fired | `orders.js`: one question for each weapon, asked by the host, the page, plans and captains. Weapon places that are destroyed: `losses.js`, `s.razed` | `losses` test |
| News of something that happened | `this.emit({ e: 'name', … }, who may hear it)` in `sim`; a `case` in `onEvent`, `jetnews.js`, `carriernews.js` or `decknews.js`; for spectators `watch.js` | `complete` test |
| A value that moves | `snapshotFor`, then `net/interp.js`. A stage number must never be blended | `complete` test for whole lists, your eyes for single fields |
| A setting of the match | `cleanRules` or `Room.handle`, `ui/remember.js` (`PLAIN`), the menu in `main.js` (`creator`) or `ui/lobby.js`, `describe` | `remember`, `rules`, `complete` tests |
| A key | `KEYS` and `CONTROLS` in `main.js`, the table in the README | `complete` test |
| A model or material | The visual skill, `src/dev`, `view/warm.js` | `models`, `inspect` tests |
| A map or sea floor | `sim/maps.js`, `sim/layouts.js`, `sim/landform.js` | `maps`, `layouts` tests |
| The shape of the islands | `sim/isles.js`: `KINDS` says what an island is like (high, wooded, dunes, bare), the net is 5 m fine where there is land. Afterwards always `node tools/isles/plan.mjs`, which finds the places for buildings again (`tools/isles/README.md`) | `isles`, `maps` tests |
| How the islands look | Ground `view/seabed.js`, trees and stones `view/plants.js`, buildings and lanes `view/homes.js`, surf `view/water.js`, shadows `view/sunshade.js` | the pictures of the visual skill |
| Something large that changes the ground | `setWorks` in `sim/terrain.js`, `keepClear` in `view/plants.js`. Both before the first map | `isles` test |
| Work on the carrier's deck | `sim/flightdeck.js` (who may move when), `sim/decktugs.js` (tugs, and `YARD`: where they wait), `sim/deckway.js` (how wheels and tow bars follow a way), `sim/deckroom.js` (who needs which piece of deck). Drawn by `view/deckops.js` and `view/hangar.js`; carts that only look busy: `view/decktraffic.js` | `flightdeck`, `deckway` tests |
| How an aircraft falls and hits the sea | `sim/fall.js` (the way down, `crash` with speed and angle), `view/aircrash.js` (what it breaks into, fire, floating, sinking), `view/airwreck.js` (pieces cut out of the models), `view/crashwater.js` (spray, foam, waves). Pictures and film: `crash.mjs` of the visual skill | `fall` test |
| A computer captain | `sim/captains.js`, `PRACTICE.captains` | `game` tests |

## What to run

| When | What |
| --- | --- |
| While working | `node --test test/<file>.test.js`, `npm run lint` (real mistakes only; plain `npx oxlint` also lists unused names) |
| Before a pull request | `npm test`, `npm run build`, and what `npm run perf -- plan` names |
| Menus, start, messages, or `main.js` | also `npm run smoke`: it plays the built game in a browser, six minutes without a graphics card, and nearly twenty on GitHub. Pictures in `.perf/smoke` |
| Anything seen | the visual skill: look at pictures of it |

On GitHub each pull request that changes code runs lint, tests, the cost check and the browser test. The browser test only reports so far. A repaired fault gets a test that failed before. New tests take `duel`, `run`, `receiver` and `room` from `test/helpers.js`, and chance from `seeded`, never `Math.random`. `npm test` needs Node 22.15 for all of it: `session.test.js` skips itself on older ones.
