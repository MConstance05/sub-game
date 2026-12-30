# Codebase health

> **Since then:** faults F1, F2, F3, F4 and F6 are repaired, and F5 is told to the player. A report of 30 December 2026 before the first round; what was done is in the [cleanup roadmap](cleanup-roadmap.md#the-first-round-what-was-done).

An assessment of how the code of Sub Game is built, how safely it can be changed, and how ready it is for what is planned. Taken on 30 December 2026 at commit `016cf6e` (main after pull request 138).

What to do about it, in which order, is in the [cleanup roadmap](cleanup-roadmap.md). Numbers such as **R4** below point to its items.

**How this fits with the other documents.** [Project direction](project-direction.md) decides. The [technical assessment](technical-assessment.md) covers technology, hosting, Steam and measured speed. This document covers architecture, correctness and upkeep, and doesn't repeat the other two. Rendering speed is being investigated separately and is left out here.

**How sure each statement is.** *Measured* means counted by a script or shown by running the code. *Read* means found by reading the code. *Not tested* is said where it applies. Line numbers are those of the commit above and will drift, so the function name is given as well.

**Nothing was changed.** This is an assessment only. No production code, test or setting was touched, and no graphics benchmark was run.

## Contents

1. [Summary](#1-summary)
2. [Faults found on the way](#2-faults-found-on-the-way)
3. [What works well and should stay](#3-what-works-well-and-should-stay)
4. [Architecture](#4-architecture)
5. [Findings by topic](#5-findings-by-topic)
6. [Readiness for planned features](#6-readiness-for-planned-features)
7. [Fragile areas](#7-fragile-areas)
8. [Tests](#8-tests)
9. [Working with AI](#9-working-with-ai)
10. [How it was measured, and what wasn't covered](#10-how-it-was-measured-and-what-wasnt-covered)

## 1. Summary

**The foundations are sound. The cost is in a few very large files, and in the many places one feature has to touch.** Nothing here calls for a rewrite, another framework or a pause in features.

| Area | State | In one sentence |
| --- | --- | --- |
| Match rules apart from drawing | Good | `src/sim` imports nothing from the view or the interface, and runs in plain Node |
| Multiplayer authority | Good | The host decides, guests send orders, and undiscovered enemies are never sent |
| Tests of the rules | Good | 669 tests pass, many of them on the real room and message path |
| Dependencies | Good | Three libraries and one build tool, all used, no known security faults |
| Literal duplication | Good | 0.21% of lines |
| Tools for looking and measuring | Good | Model viewer, performance checks, two written workflows |
| Error handling | Weak | One unexpected error on the host ends the match for everybody, and errors on a player's page are reported nowhere |
| Tests of the page itself | Weak | No test imports `main.js`, `hud.js`, `stage.js` or `audio.js`, about 450 KB of code |
| Size of files and functions | Weak | `main.js`, `game.js` and `stage.js` hold 432 KB. One function has 381 branches |
| Keys, weapon names and limits | Weak | Written out again in up to 16 to 28 files for each weapon |
| Several submarine classes, four teams, several players in one boat | Not ready | One hull, two sides and "a player is a submarine" are assumed throughout |

**The five things that matter most**

1. **Two real faults** were found: unlimited hypersonic missiles can't be fired, and one malformed message can end a match. Both are small to fix (R1, R2).
2. **Nothing checks that the built game starts** before it is published to players. A small browser test would (R5).
3. **Rules for firing exist twice**, once on the host and once on the player's page. They can drift apart without a test noticing (R10).
4. **Several threads working at once collide in the same files.** The most changed files are also the largest. Moving subjects out of `main.js` one at a time helps more than any other cleanup (R11).
5. **Three planned features need one preparatory change each** before they begin: a hull description before submarine classes (R20), named teams before four teams (R21), and seats before several players share a boat (R22).

## 2. Faults found on the way

Real errors, not matters of taste. None was repaired, because this is an assessment only.

| | Fault | How sure | What a player notices | Item |
| --- | --- | --- | --- | --- |
| F1 | **Unlimited hypersonic missiles can't be fired.** The host sends "unlimited" as -1, and `boundless` (`main.js:395`) turns that back into infinity for eight weapons but leaves out `hy`, the hypersonics. | Measured: the host holds an infinite number, the page is left with -1. The refusal was read in `fireMissile` | In a custom match with hypersonics set to Unlimited, Shift with 2 says there are none | R1 |
| F2 | **One malformed message can end the match.** A name or a view order with the value `{"toString":1,"valueOf":1}` throws in `cleanName` (`room.js:19`) or in the `view` case (`room.js:123`). Nothing catches it, so the host's worker reports an error, and `session.js:67` then ends the match. | Measured: the real host worker, run in a Node thread, stops with "Cannot convert object to primitive value". A numeric name does no harm. The last step, ending the match, was read, not seen in a browser | "The match stopped because of an error". Only somebody who alters the game on purpose can cause it | R2 |
| F3 | **Any other error in the rules has the same effect.** There is no protection around a message or a step of the match. | Read | As F2, by accident instead of on purpose | R2 |
| F4 | **Every failure at the start is shown as "This game needs WebGL"** (`main.js`, last `catch`), including a file that didn't load or a fault of our own. | Read | Wrong advice, and no useful report | R3 |
| F5 | **Nothing handles the graphics card letting go of the page** (`webglcontextlost`). It happens after driver resets and on sleeping laptops. | Read: no such handler exists. The effect was not tested | Probably a frozen or black picture until the page is reloaded | R4 |
| F6 | **A name with `&` or `<` is shown garbled** to a spectator when the captain being watched is sunk. It is made safe twice (`main.js:821` and `1704`). | Read | `A&B` appears as `A&#38;B` | R3 |

F2 came out of 54,000 deliberately malformed messages. Those two places were the only ones that broke, which speaks well for the checking everywhere else.

## 3. What works well and should stay

These are the reasons this project can still move fast. A cleanup that harms one of them isn't worth it.

- **Rules without drawing.** All 51 files in `src/sim` run in Node. That makes real tests, the host's worker and a later server possible.
- **One path for all matches.** Playing alone, hosting and joining go through the same `Room`, `Game` and snapshots. No separate single-player code exists.
- **`Room` doesn't know how messages travel.** It accepts anything with `send`, `close`, `open` and `busy`. Steam connections or a server can plug in there.
- **Snapshots per player** (`snapshotFor`). Hiding is done by not sending, not by asking the page to look away.
- **`src/net`**: small, clean and well tested, with sending in pieces and only what changed.
- **Settings that check themselves.** `ui/remember.js` holds one line for each room setting, with its default, its check and its message. This is the pattern to copy for weapons and keys.
- **Maps as data.** `maps.js` and `layouts.js` describe sizes and land forms in tables.
- **Hatches in one place.** `sim/ports.js` is used by the rules and by the model, so missiles leave where the hatch is.
- **The guide test.** It fails if a new ship or weapon has no guide page.
- **Preparing all graphics programs before the menu** (`view/warm.js`).
- **Small event modules**: `jetnews.js`, `decknews.js`, `carriernews.js`, `fly.js`, `eyes.js`, `watch.js`. They show how `main.js` can be divided, without any new framework.
- **Comments that explain why.** Most of the difficult numbers and orders of events have their reason beside them.
- **Few dependencies, no framework, no build tricks.**

## 4. Architecture

```
 page of the host                                    page of a guest
 main.js ── orders ──► net/session.js                main.js ── orders ──► net/session.js
   ▲                        │                          ▲                        │ WebRTC
   │ snapshots              ▼                          │ snapshots              ▼
 net/interp.js ◄── net/host-worker.js ── sim/room.js ── sim/game.js ◄───────────┘
   │                                         (one worker, 30 steps a second)
   ▼
 view/stage.js  (models, sea, effects)      ui/hud.js  (instruments, map)      ui/audio.js
```

| Folder | Files | Lines | Size | Role |
| --- | --- | --- | --- | --- |
| `src/*.js` | 13 | 2,584 | 290 KB | Start, input, orders, news, flying, watching |
| `src/sim` | 51 | 7,955 | 712 KB | Rules, computer captains, map, room |
| `src/net` | 5 | 462 | 25 KB | Connections, sending, blending between snapshots |
| `src/view` | 128 | 15,964 | 1,913 KB | Everything drawn |
| `src/ui` | 18 | 2,191 | 243 KB | Instruments, menus, guide, sound |
| `src/dev` | 12 | about 800 | 119 KB | Model viewer, never in the public build |
| `test` | 59 | 5,272 | 526 KB | Tests in Node |
| `tools` | 29 | 1,553 | 234 KB | Measuring |

**Direction of dependencies** (*measured*). The rules point at nothing outside themselves, except `sim/room.js` using `net/slim.js`, which is harmless. The view reads the rules (70 files), which is right: it needs their constants. Two small imports point the wrong way, from the interface and the view up to the root: `ui/hud.js` to `jetfly.js` and `view/orbital.js` to `carriernews.js`.

**Ownership of state** (*read*)

| What | Owner | Note |
| --- | --- | --- |
| Everything in the match | `Game` on the host | Correct |
| Players, seats, score, rounds | `Room` on the host | Correct |
| What a player knows | `Game.contacts`, sent through `snapshotFor` | Correct |
| What a player looks at, has locked, plans | `play`, an object in `main.js` with about 30 fields | One bag for camera, orders, map and banners. It is reset by hand in three places (`main.js:389`, `458`, `852`), and each new field has to be added there |
| The present map | `WORLD` in `constants.js` | Shared by everything in the process, see 5.5 |
| Models and effects | `Stage` | Correct, but cleared by a list kept by hand |

## 5. Findings by topic

### 5.1 Large and complex files and functions

*Measured.* The three largest files are also those that change most. Between 23 and 30 December `stage.js` changed in 43 commits, `constants.js` in 42, `main.js` in 40, and `hud.js` and `game.js` in 27 each. That is where parallel work collides.

| File | Size | Lines | What is mixed in it |
| --- | --- | --- | --- |
| `main.js` | 193 KB | 1,781 | Menus, help texts, settings, input, orders for every weapon, 136 kinds of news, alerts, cameras, the frame loop, starting up |
| `sim/game.js` | 121 KB | 1,764 | Movement, every tube and hatch weapon, sonar, damage, winning, snapshots |
| `view/stage.js` | 118 KB | 1,275 | Scene, cameras, creating and removing every kind of object, effects |
| `view/deepnuke.js` | 84 KB | | One subject. Large, but it hurts nobody |
| `ui/hud.js` | 83 KB | | Instruments, alerts, map drawing, strike plan |
| `sim/constants.js` | 63 KB | about 545 | Balance numbers of everything, plus some helpers |

| Function | Branches | Size |
| --- | --- | --- |
| `playFrame`, `main.js:1588` | 381 | 143 lines, 21 KB |
| `happen`, `main.js:622` | 311 | 206 lines, 27 KB |
| `drawMap`, `hud.js:303` | 210 | |
| `hud.update`, `hud.js:140` | 174 | |
| `crewStep`, `deckcrew.js:32` | 167 | |
| `snapshotFor`, `game.js:1692` | 150 | 71 lines |
| `stage.update`, `stage.js:851` | 123 | |
| `moveSub`, `game.js:975` | 118 | |
| `moveTorpedo`, `game.js:1169` | 106 | |
| `decide`, `captains.js` | 103 | |

A function counted with everything nested in it. 314 of 10,616 functions have more than 20 branches, 77 more than 50. Large builders of models, such as `createSubSea` or `createCarrier`, look bad in such a list but are long rather than tangled. They can stay.

**Lines.** About 4,850 lines in `src` are longer than 200 characters, and the longest in `main.js` has 3,593. Two threads that touch the same line conflict even if they change different things, and a review can't show what changed. (R11, R15)

### 5.2 Separation of responsibilities

- **Rules and drawing**: clean, see section 4.
- **`main.js` has no inside.** It runs on import, touches the page at once and exports nothing. No test can reach a function in it. F1 sat there unnoticed for that reason.
- **Texts and logic are woven together.** Orders, refusals, hints and help are English sentences inside conditions. That is fine for one language. It becomes a cost with configurable keys, controllers or translation, because key names are written in the sentences (R12).

### 5.3 Duplicated code and logic

*Measured:* 11 copied passages, 0.21% of all lines. The two worth knowing are between `carrier.js` and `warship.js` (how a ship turns and hits land, about 880 tokens together). The rest is noise functions and small geometry.

The duplication that matters is **the same knowledge written twice**:

| Knowledge | Where | Risk |
| --- | --- | --- |
| May this weapon be fired now? | `fireMissile`, `fireTomahawk`, `fireRockets`, `planNo` and others in `main.js`, and again in `game.js` | The page refuses what the host allows, or the other way round. F1 is an example |
| Where will the target be? | `intercept` and a loop in `fireMissile` in `main.js`, and the rules in `sim` | Aiming aid and weapon disagree |
| Names of weapons | `ONE`, `KINDS`, `CAUSES`, `SORTS` in `main.js`, others in `rules.js`, `guide.js`, `watch.js`, `hud.js` | A new weapon shows as "undefined" somewhere |
| Full loads | `FULL` in `game.js:49`, `LOADOUT` in `rules.js` | Different numbers in normal and custom matches |
| Unlimited as -1 | `some` in `game.js:51` and again in `skypod.js:27`, undone by a list of keys in `main.js:395` | F1 |
| Which key does what | `KEYS`, `NEEDS`, `PLAN_KEYS`, `BUTTONS`, `EYEKEYS` in `main.js`, lists in `fly.js`, `jetfly.js`, `watch.js`, the `CONTROLS` texts, tips, alerts and `README.md` | Already happened: the table in `README.md` lacks N, 6, Z, I, P, G and Shift with K, all of which the game explains |

### 5.4 Dead, unused and obsolete

*Measured*, then checked by searching. There is very little.

| What | State |
| --- | --- |
| Files in `src` | None unused |
| Assets | All 27 are used. `src/assets` is 36 MB |
| Dependencies | All used |
| CSS class names | None found unused |
| Exports used by nothing at all | `JOBS` (`sim/airwing.js`), `headFor` (`sim/carrier.js`), `WIDTH` (`ui/depthmeter.js`), `BAYS` (`view/cargohull.js`, a different one is in use), `carrierReady` (`view/carrier.js`) |
| Exports used only by tests | `partAt` (`sim/aircrash.js`), `sunHeight` (`view/day.js`), and about 54 that their own file uses as well. These are fine |
| Exports that need not be exported | About 70. Untidy, harmless |
| `tools/assess` | 16 files, mostly replaced by `tools/perf`, as its own `README` says |
| Open pull requests 111 and 113 | Their work is already in `main`, by separate merges. They only look open |
| Branches on GitHub | 132, most of them merged |

(R8, R9)

### 5.5 Hardcoded values, global state and hidden dependencies

- **Balance numbers are well kept.** `constants.js` is used by 133 files. But `README.md` says it holds *every* balance number, which is no longer so. `carrierplan.js`, `ports.js`, `rules.js`, `flightdeck.js`, `orbital.js`, `rockets.js`, `rake.js`, `maps.js` and others have tables of their own. Having them beside their subject is good. The sentence is what needs correcting (R8).
- **The map is global.** `terrain.use()` writes the chosen map into the shared `WORLD` (`terrain.js:73`), and `room.js:15` makes one terrain for all rooms. *Measured:* room A on the large map had a radius of 4,000 m. After room B started on the small map in the same process, room A's radius read 1,000 m and its sea floor at one spot had moved from -287 m to -338 m. Today each host has a worker of its own, so **players can't run into this**. It affects tests, which must put `WORLD` back by hand (`game.test.js:337`), and servers (R19). `WORLD` appears 119 times in 19 files of `sim`, 28 times in the view and 22 in the interface.
- **Caches in the view.** About 60 files keep their loaded model or material at module level. With one page and one picture that is right.
- **`interp.js`** keeps the moment being drawn in module variables. That is safe with one interpolator, which is all there is.
- **Chance** is passed into `Game` as `random`, so a match can be repeated exactly. That is valuable and little used so far (R6).

### 5.6 Circular dependencies

*Measured.* One circle of 19 files in the rules: `aircrash`, `rake`, `doorgun`, `pilot`, `flightdeck`, `carriercaptain`, `rockets`, `skypod`, `orbital`, `carrierguns`, `escort`, `guards`, `warship`, `carrier`, `carrierdamage`, `shipwreck`, `traffic`, `air`, `jet`. Two small ones are in the view: `waves` with `water`, and `submarine`, `missiles`, `airboxes`, `boat`.

They work, because nothing in them is used while loading. The danger is a new constant at the top of one of these files that needs another one: the game then fails at the start, depending on the order of imports. It also means none of the 19 can be understood alone. (R17)

### 5.7 Naming and conventions

- Module names are clear, and most describe one subject.
- **Messages use one, two or three letters** (`ms`, `hy`, `ib`, `ud`, `rs`, `sm`, `dn`). That saves traffic and should stay. But the 75 fields a player gets about their own boat are explained nowhere (R14).
- The same weapon has several names: *deep*, `ud`, `deeps`, `DEEPNUKE`, "deep SLBM". *sam*, `sm`, `rk`, `podair`. A table would settle them (R13).
- There is no formatter, linter or type check. Style is held together by habit, and it does so surprisingly well, apart from the length of lines.

### 5.8 Error handling and recovery

Good: models that fail to load are reported and skipped, workers for sound and sea floor have a fallback, stored settings are checked, sending over a full connection is held back, and a player who drops out can return.

Missing: see F2 to F5. In addition, a page that throws in every frame keeps trying silently. three.js asks for the next frame before it calls the game, so the loop survives, but nobody learns of it (*read*). (R2, R3, R4)

### 5.9 Listeners and the life of resources

- All listeners on the window and the document are added once, when the page loads. Nothing piles up from match to match (*read*).
- Delayed actions remember their round (`round === then`) and do nothing in the next. That is a good habit, but each place has to remember it.
- Removed objects go through `Stage.discard` and `userData.dispose`. About 40 view files follow this.
- **`Stage.clear()` is a list kept by hand** (`stage.js:172`). An effect that is forgotten there stays into the next round. `update`, `warm.js` and the performance scenes have such lists too (R16).
- `tools/perf` has a check for leaks. Five shapes remaining after each fight are already known from the technical assessment and belong to the performance work.

### 5.10 Multiplayer authority

Sound. Guests send orders, the host checks range, depth, stock and ownership again. Of the wrong messages tried, only F2 got through.

- **Guests trust the host.** Colours and some texts from the host go into the page unescaped (`p.color` in `lobby.js`, `hud.js`). Among friends that is acceptable. It has to change before strangers meet through a public list (R19).
- **Protocol numbers** are raised by hand in `constants.js`. Nothing reminds you if a message changed (R14).

### 5.11 Weapons and vehicles

*Measured,* by files that name the weapon:

| Weapon | Files in `src` | Lines |
| --- | --- | --- |
| Hypersonic missile | 28 | 181 |
| Tomahawk | 18 | 101 |
| Nuclear torpedo | 16 | 65 |
| Needle | 15 | 52 |

Most of those places are real differences in behaviour and look, and belong where they are. Roughly half are the same facts again: name, plural, icon, key, stock, limit, whether it is allowed, how it is watched. Only the guide has a test for a missing entry (R7, R13).

Aircraft and ships are further along. The carrier's parts, stations and bays come from `carrierplan.js`, and `jetparts.js` and `WARSHIP.wound` are tables.

### 5.12 Maps and terrain

Three sizes and four layouts plus random ones are data. A new layout is a table entry. Weak points are the global `WORLD` (5.5) and that each map must also be known to the menu, the memory of settings and the performance scenes. No change is needed to add maps.

### 5.13 Input and keys

Keys are fixed. They are compared by position (`e.code`), so other keyboard layouts work, but labels show the English letter. Each mode (boat, helicopter, jet, torpedo, map, plan, spectator) decides for itself which keys it takes and which it lets through. Whether two modes want the same key is checked by nobody. A changeable layout or a controller isn't possible without a table of actions (R12).

### 5.14 Menus and interface

HTML text with handlers attached after each `show()`. For this number of screens that is adequate, and **no interface framework is needed**. What hurts is only that all of it sits in `main.js`. `ui/lobby.js`, `fleet.js`, `mappick.js`, `mix.js` and `launcher.js` already show how a menu lives in its own file. `hud.js` would profit from having the map apart from the instruments (R11).

### 5.15 Settings and saving

Very good for match settings (`remember.js`). Storage is the browser's `localStorage` through one small object in `main.js:48`, so a desktop version has a single place to connect to. There is no version number in what is stored. So far each change has been absorbed by a careful check on reading, such as `grown`. That works, and a version is worthwhile only when something is renamed or progress is stored (R23).

### 5.16 Development tools and debugging

Above the usual level: model viewer with comparisons, `window.game` in development builds, scripted scenes, counts for each pull request, `#bench` in the published game. What is missing is a way to **record a match and play it again** from a seed and the orders, which would turn "something strange happened" into a test (R6).

### 5.17 Building and publishing

- Every push to `main` runs tests, builds and publishes. Pull requests run tests and count costs.
- **Nobody opens the built page before players do** (R5). A mistake in an import, a missing file or an error at the start passes all tests, because no test loads the page.
- **`main` isn't protected** on GitHub. A direct push publishes (R9).
- Pull requests that only change documents run no checks, which is right.
- The declared oldest Node is 20.19, but the tests of the whole message path skip themselves below 22.15. On an older Node everything looks green with less tested (R9).
- The publishing step can be repeated, and going back is a matter of reverting the merge.

### 5.18 Documentation

Unusually good for a project of this size. These statements are out of date or missing:

| Where | What |
| --- | --- |
| `README.md`, keys | N, 6, Z, I, P, G and Shift with K are missing |
| `README.md`, folders | "`constants.js` holds every balance number". `src/dev`, the files directly in `src`, `test`, `tools` and `docs` aren't listed |
| `README.md`, Node | 20.19 is enough to play and build, not to run all tests |
| `technical-assessment.md` | Items 1 (messages in pieces) and 3 (automatic cost checks) are done, but still read as open. It says 618 tests in 55 files, now 669 in 59. Line references such as `main.js:1734` have moved |
| Nowhere | A map of the parts, the meaning of the message fields, and the steps for adding a weapon or a vehicle |

(R8)

## 6. Readiness for planned features

| Feature | Ready? | What helps | What stands in the way | Before it |
| --- | --- | --- | --- | --- |
| **New weapon** | Works, laborious | Clear examples, guide test | 15 to 28 files, forgotten places go unnoticed | R7. Then R13 before several more |
| **New ship or aircraft** | Mostly | Plans and wounds as tables, `sideOf` | The circle of 19 files, lists in `Stage` | R7. R17 is useful, not needed |
| **Several submarine classes** | No | `ports.js` is one source for hatches | One global `SUB` in 17 files. The hull is sampled at fixed points (-52 to 52 m), 12 hatches and 16 silos are fixed in the rules, the panel and the model | **R20**, and R10 |
| **Other maps** | Yes | Data in tables | Nothing serious | None |
| **Other game modes** | Partly | Room rules, rounds, spectators, free for all | Winning is one function (`checkOver`) that knows "last one afloat" and "time is up". Scores are counted in `room.js`, words in `main.js` | R21, then a small table of modes together with the first one |
| **Four teams** | No | `sameSide` and `sideOf` are used 82 times, so nearly all rules already ask in one place | Exactly two named sides, `players` and `bots`, in 6 files. Four players and four colours at most. Winning, scoring and choosing sides assume two | **R21** |
| **First-person interiors** | No | Positions on the boat are known, cameras are separate from rules | No walking on moving ships, no areas to load, no prediction. The technical assessment recommends one trial room. The trial can stand apart | The trial needs none. Afterwards R11, R18 |
| **Several players in one submarine** | No | Orders pass through two functions, `input` and `action` | A player's number *is* the submarine's number: in orders, snapshots, contacts, score, colours, spectators and returning after a dropout | **R22**, after R10 |
| **Dedicated servers** | Nearly | `Room` and `Game` run in Node and don't know the connection | Shared map (avoided by one worker for each match), errors end a match (F2), guests trust the host | **R2**, R19 |
| **Desktop and Steam** | Good | Static page, one place for storage, one for connections | Fixed keys, no controller, assumptions about the browser (full screen, Escape) | R3, R4, R12, R23 |
| **Modding, content from data** | Partly | Maps, loads, carrier plans are tables | Weapons and submarines are code. No check of foreign data | R13, R20 first. Data only, never foreign code. R24 |

"Before it" names what should be finished first. Everything else can be done along the way.

## 7. Fragile areas

Places where the next feature is most likely to break something, worst first.

1. **What a player is sent.** A new moving value must be added in `snapshotFor`, in `interp.js` and in `stage.js` or `watch.js`. If `interp.js` is forgotten it jerks. If a stage number is blended by mistake the camera jumps. Both have happened in this project. The contract of 22 lists, 75 own fields and 136 events exists only in the code.
2. **"Unlimited".** Every new stock needs an entry in the list in `boundless`. F1 is the proof.
3. **Orders in `main.js`.** Checks before firing are copied from the rules by hand, and no test can reach them.
4. **`playFrame` and `happen`.** Every feature adds a branch, and variables are shared across the whole file.
5. **Keys.** A new key has to be checked against seven modes by eye.
6. **Resetting between rounds.** `play` in three places, `Stage.clear()` as a list, module variables such as `turning`. Leftovers appear only in the second round, where nobody looks.
7. **The hull's measurements.** Fixed points for touching the ground, hatches and marks depend on one hull of 110 m.
8. **The circle in the rules.** An innocent import or a constant at the top of a file can break the start.
9. **The two-sided world.** `players` and `bots` stand for "people" and "computer", but also for "side A" and "side B".
10. **Merging.** With 30 or more pull requests in a few days, conflicts in lines of thousands of characters are resolved by hand. A lost change there is silent.

## 8. Tests

*Measured:* 669 tests in 59 files, all passing, 93 seconds here. Node's own test runner, no extra packages. **That suits the project and should stay.**

| Layer | Now | Missing |
| --- | --- | --- |
| Rules | Very good, including long random matches | Nothing pressing |
| Room and returning players | Very good | Errors that aren't foreseen |
| The whole message path | Good: real worker thread, only PeerJS replaced | Skipped on Node older than 22.15 |
| Blending (`interp.js`) | Good, 8 files | A rule that every list in a snapshot is handled |
| Malformed messages | Some cases | A standing test with random ones. The trial run took seconds |
| News | About 40 of 136 kinds never named in a test | That every kind sent has a handler. Today they all do |
| Orders and alerts of the page | None | Possible once they are in files of their own |
| Menus, keys | None | Consistency of keys, menus opened in a browser |
| The built page | None | That it starts, a match runs and ends, and nothing is reported in the console |
| Pictures | Judged by eye with the visual skill | Fits. Automatic comparison of pictures isn't recommended, because the sea moves and graphics cards differ |
| Speed | Counts in each pull request | Fits |
| Between two real computers | By hand | Can't be fully automated. A short written list would help |

**Structure.** `game.test.js` is 92 KB and collects everything. Helpers such as `duel`, `flat`, `run` and a seeded random are written again in 5 to 15 files. A shared `test/helpers.js` would make each new test shorter (R6).

## 9. Working with AI

Most of this code is written in parallel sessions that each begin without knowledge. What helps them also helps people.

**Already good:** short rules in `CLAUDE.md`, two skills with clear occasions, automatic hints for visual files, measured budgets, tests with sentences as names.

**What costs most today**

| Cost | Evidence | Improvement |
| --- | --- | --- |
| Reading | `main.js`, `game.js` and `stage.js` together are 432 KB, very roughly 130,000 tokens (estimated). A single line can be 3,593 characters | R11: files of 10 to 30 KB with one subject |
| Finding all places | 16 to 28 files for a weapon | R7 finds the gaps, R8 lists the steps |
| Guessing meanings | 75 short field names | R14 |
| Colliding | The five most changed files are the largest | R11, R15, and naming in the brief which large files a thread will touch |
| Not noticing a broken page | No test loads it | R5 |
| Copying from the nearest example | The nearest example is a line of 1,000 characters in `main.js` | A named model for each job: `jetnews.js` for news, `remember.js` for settings, `ports.js` for shared places |

**Working rules worth adopting** (they cost nothing):

- New subjects go into new files. `main.js`, `game.js` and `stage.js` get a line that calls them.
- A fault gets a test that failed before the repair. If the code can't be tested, move that function out first.
- Moving code and changing its behaviour are separate commits.
- One thread at a time for each of the three large files, named in the brief.
- Lists that must be complete get a test, not a reminder in a document.

Short instructions stay useful. `CLAUDE.md` shouldn't grow into a manual: one line that points to the architecture page is enough.

## 10. How it was measured, and what wasn't covered

- `npm ci`, `npm test` and `npm run build` on Node 22: no known security faults, 669 of 669 passed, build successful with a warning about the 2.47 MB main file.
- Sizes, branches, imports, circles and exports from a syntax tree (acorn). Branches count `if`, loops, `case`, `catch`, `?:`, `&&`, `||` and `??`, including nested functions. Copies found with jscpd from 60 tokens.
- Unused exports by name, then by searching for each of those listed.
- F1, F2 and the shared map by short scripts against the real modules, outside the repository. Malformed messages: 60 rounds, about 54,000 messages. They covered the kinds of message well, but nested plans and some flying orders only lightly.
- History from the 278 commits since 23 December 2026.

To repeat the sizes: `node tools/assess/code-size.mjs`. Sections 1, 5.1 and 8 are the ones worth measuring again after a round of cleanup.

**Not covered:** a real match between two home networks, any browser other than reading the code for it, the look of the game, rendering speed, sound by ear, and the code of open pull requests. Not every one of the 128 view files was read closely. Statements about them come from measurements, searches and samples.
