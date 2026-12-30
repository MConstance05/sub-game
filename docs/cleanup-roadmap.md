# Cleanup roadmap

What to improve in the code of Sub Game, in small steps, and what to leave alone. The evidence behind it is in [codebase health](codebase-health.md), measured on 30 December 2026 at commit `016cf6e`. F1 to F6 are the faults listed there.

**The first round is done** (30 December 2026, the pull request "First reliability round"): see [what was done](#the-first-round-what-was-done). **Everything else here is not commissioned.** As agreed in the [project direction](project-direction.md), the owner chooses. Each item is a pull request or a short series of them, can be stopped after any step, and leaves the game playing the same unless it says otherwise.

## The plan at a glance

| | Item | Priority | Size | When |
| --- | --- | --- | --- | --- |
| **A. Repair** | | | | |
| R1 | Unlimited hypersonic missiles can be fired | High | Very small | **Done** |
| R2 | One error doesn't end the match | High | Small | **Done** |
| R3 | Errors on the page are caught and named correctly | Medium | Small | **Done** |
| R4 | Recover from a lost graphics card | Medium | Small | **Message done**, recovery before Steam |
| **B. Safety net** | | | | |
| R5 | Open the built game in a browser before publishing | High | Small | **Done, reporting only** |
| R6 | Shared test helpers, malformed messages, repeatable matches | Medium | Small | **Helpers, nonsense and repeatable matches done** |
| R7 | Tests that find forgotten places | High | Small | **Done** |
| R8 | Bring the documents up to date, add a map of the code | Medium | Small | **Done** |
| R9 | Housekeeping on GitHub and unused exports | Medium | Very small | **Exports and Node done, GitHub settings open** |
| **C. Structure** | | | | |
| R10 | One answer to "may I fire?" | High | Medium | Before submarine classes and shared boats |
| R11 | Divide `main.js` and `hud.js` by subject | High | Medium, in steps | After pull request 130, then along the way |
| R12 | One table of keys and actions | Medium | Medium | Before controllers and Steam |
| R13 | One table of facts about weapons | Medium | Small to medium | Before several new weapons |
| R14 | Write down and test what messages contain | Medium | Small | Before teams and shared boats |
| R15 | A linter now, a formatter at a quiet moment | Medium | Small, then small but disruptive | **Linter done**, formatter at a quiet moment |
| R16 | Effects register themselves in `Stage` | Low | Small | With the next new effect |
| R17 | Loosen the circle in the rules | Low | Small to medium | When next working on carriers |
| R18 | Divide `game.js` and `stage.js` by subject | Medium | Medium, in steps | After R11 has proved itself |
| **D. Only with the feature** | | | | |
| R19 | Matches that don't share a map, guests that don't trust the host | Low | Small to medium | With dedicated servers |
| R20 | A description for each submarine hull | High for classes | Medium | First step of submarine classes |
| R21 | Named teams instead of players against bots | High for teams | Medium | First step of four teams or new modes |
| R22 | A seat is not a submarine | High for shared boats | Medium to large | First step of several players in one boat |
| R23 | A version in stored settings | Low | Very small | Before anything stored is renamed |
| R24 | Checked data files for content | Low | Medium | With modding |

## The first round: what was done

| | Done | Still open |
| --- | --- | --- |
| R1 | `sim/stock.js` turns stocks into messages and back in one place. Tests for all 16 stocks: unlimited, three, one, none, switched off, as counted, fired and shown | |
| R2 | `net/check.js` turns malformed messages away. An order that fails is dropped, written down, and the match checked. Five faults and the guest is disconnected. An error in a step ends the match with a reason, and the room stays | A guest can come back and send five more |
| R3 | `faults.js`: plain words, once each, a list to copy with build and protocol. Reasons for a failed start. One picture that fails no longer freezes the game. Names are made safe once | |
| R4 | The player is told when the graphics don't come back within six seconds | Trying it on a real driver crash, and coming back into the seat |
| R5 | `npm run smoke`, and a check on pull requests that only reports | Making it a condition for publishing, after about ten reliable runs |
| R6 | `test/helpers.js`, seeded nonsense, the same match twice, ten matches in one room | Moving old tests to the helpers, dividing `game.test.js` |
| R7 | `test/complete.test.js` | Single fields of a snapshot (R14) |
| R8 | [Map of the code](architecture.md), README, note in the technical assessment | |
| R9 | Unused exports removed, Node versions corrected, time limits in the workflows | Protecting `main`, closing pull requests 111 and 113, old branches, retiring parts of `tools/assess`: settings and deletions are the owner's |
| R15 | `npm run lint` with oxlint, for real mistakes only | About 80 unused names (`npx oxlint` lists them): remove them when working on those files. The formatter |

**A neighbour of this plan:** the design for submarine damage (pull request 140) wants a description of rooms and parts of a hull, and moves the damage rules out of `game.js`. If it is commissioned, build its hull description together with R20, let its "can this still be used?" be part of R10, and leave damage out of R18.

## Which cleanup comes before which feature

| Planned feature | Finish first | Useful, but can run alongside | Not needed |
| --- | --- | --- | --- |
| One more weapon | R7 | R10, R13 | Everything else |
| Several more weapons | R7, R13 | R10, R11 | R15, R17 to R24 |
| Ship, aircraft | R7 | R16, R17 | R10, R20 to R22 |
| **Submarine classes** | **R10, R20** | R7, R13 | R21, R22 |
| Maps | None | | All |
| Game modes | R21 if they have sides, otherwise none | R11, R14 | R20, R22 |
| **Four teams** | **R14, R21** | R11 | R20, R22 |
| First-person trial room | None, it can stand apart | R5 | All |
| First person in the real game | R11, R18 | R12, R22 | R13, R17 |
| **Several players in one boat** | **R10, R14, R22** | R11, R12 | R17 |
| **Dedicated servers** | **R2, R19** | R6, R14 | R12, R20 |
| Desktop trial | None | R3, R5 | All |
| Steam release | R3, R4, R12, R23 | R6 | R17, R19 |
| Modding | R13, R20, R24 | R14 | R17 |

**Order when several are wanted.** Teams (R21) before shared boats (R22), because both change who belongs to whom, and teams are smaller. The hull (R20) is independent of both. Don't do two of the three at once: all of them change `game.js`, `room.js` and the snapshot.

**What can safely wait:** R12 to R19, R23 and R24 cost nothing by waiting, unless their feature is about to begin. R16 to R18 become only slightly more expensive with time. R11 is different: it gets more expensive with every feature.

## Working around open branches

Pull request 130 (crew people) changes `main.js`, `game.js`, `stage.js`, `warm.js` and `deckcrew.js`. The performance investigation may lead to work in `stage.js` and `view`. Therefore:

- R1 changes one line, and R2 a few in `room.js`, `session.js` and `host-worker.js`. They can go in at any time.
- R5 to R9 add files or change documents, and don't collide.
- R10 and R11 begin after 130 is merged or put aside.
- The formatter (second part of R15) needs a moment without any open pull request.

---

## A. Repair

### R1. Unlimited hypersonic missiles can be fired

- **Evidence:** F1. The host's stock is infinite, the page is left with -1 and refuses.
- **Files:** `main.js:395` (`boundless`), `game.js:1692` (`snapshotFor`, sends `hy`), `rules.js` (`LOADOUT`). Also read by `planNo`, `hud.js`, `ui/deck.js`.
- **Do:** add `hy` to the list. Better in the same step: move `boundless` beside `some`, in a small file under `src/sim`, so that both directions stand together, and use it in `skypod.js` as well.
- **Reason and benefit:** a promised setting works again, and the list can be tested.
- **Depends on:** nothing.
- **Risk:** very low. Check that instruments and the strike plan show the infinity sign.
- **Priority:** high.
- **Test:** make a match with every stock unlimited, send it through `snapshotFor` and `boundless`, and demand that no field stays at -1. It must fail before the repair.

### R2. One error doesn't end the match

- **Evidence:** F2 and F3. A single message stopped the real host worker.
- **Files:** `sim/room.js` (`cleanName`, `handle`, `add`, the timer in `startMatch`), `net/host-worker.js`, `net/session.js:67`.
- **Do:** (1) accept a name only if it is text or a number, and `by` only if it is a number. (2) Catch errors around the handling of **one message**: report it, drop that message, and close the connection of a guest who keeps causing them. (3) For an error in a **step of the match**, report it with the time and round. Don't simply go on: a half-finished step can leave the match in a wrong state. Going on for one or two steps and then ending with a clear message is enough.
- **Reason and benefit:** nobody can end a match for others, and an unexpected error leaves a trace.
- **Depends on:** nothing.
- **Risk:** low. The danger is hiding errors, so tests must still fail on them: let `Room` pass errors to a function that tests set to throw.
- **Priority:** high. Condition for servers.
- **Test:** the two messages from F2 through `session.test.js`, with the match going on afterwards. One forced error in a step. Later the random messages of R6.

### R3. Errors on the page are caught and named correctly

- **Evidence:** F4, F6, and no `error` or `unhandledrejection` handler in `src`.
- **Files:** `main.js` (last `catch`, frame loop, lines 821 and 1704), a new `src/faults.js`.
- **Do:** test for WebGL 2 first and only then blame it. Say "a file could not be loaded, reload the page" for loading errors. Catch errors in the page once each, with version, place and count, in the console and in a short text that can be copied from the menu. Make names safe only once. **Nothing is sent anywhere**: no service, no cost, no privacy question.
- **Reason and benefit:** useful reports from friends instead of "it was black".
- **Depends on:** nothing.
- **Risk:** low. The same error in every frame must be reported once, not 100 times a second.
- **Priority:** medium. Before the desktop trial is shown to anybody.
- **Test:** unit test of the counting. In the browser test (R5): block one model file and read the text. A captain named `A&B`.

### R4. Recover from a lost graphics card

- **Evidence:** F5. No handler for `webglcontextlost`.
- **Files:** `view/stage.js`, `view/warm.js`, `main.js`.
- **Do:** first find out what happens now, with the browser's `WEBGL_lose_context`. The simple answer is enough: say what happened, keep the match running, offer to reload, and return to the seat, which the game can already do. The host is the exception, because reloading ends the match for all. Try restoring the picture there, and only if that turns out to be simple.
- **Reason and benefit:** no black screen without a word.
- **Depends on:** R3 for the message.
- **Risk:** low for the message, medium for restoring, since many textures and buffers are made by hand.
- **Priority:** medium. Before Steam.
- **Test:** lose the picture on purpose in the browser test, as guest and as host.

## B. Safety net

### R5. Open the built game in a browser before publishing

- **Evidence:** no test imports `main.js`, `hud.js`, `stage.js` or `audio.js`. `pages.yml` publishes after Node tests and a build only.
- **Files:** new `test/browser/start.mjs` or a scene in `tools/perf`, `.github/workflows/pages.yml` and `performance.yml`. `tools/perf` already starts Chrome on GitHub: use its driver, don't write another.
- **Do:** serve `dist`, open it, wait for the menu, start a match alone, dive, fire a torpedo, open the map, end the match, start a second one. Fail on any error in the console or a missing file. In pull requests, and before publishing.
- **Reason and benefit:** the largest gap in the tests closes with one file. A broken start never reaches players.
- **Depends on:** nothing. Becomes more useful with R3.
- **Risk:** low. Without a graphics card the start is slow, so allow plenty of time and use the lowest quality. An unreliable test in front of publishing is a nuisance: run it on pull requests for a week first, then make it a condition. Block pointer lock before loading.
- **Priority:** high.
- **Test:** break an import and a file name on purpose, and see it fail.

### R6. Shared test helpers, malformed messages, repeatable matches

- **Evidence:** `duel`, `flat`, `run` and seeded chance are written again in 5 to 15 test files. `game.test.js` has 92 KB. Random messages found F2 in seconds. `Game` already takes `random` from outside.
- **Files:** new `test/helpers.js`, `test/fuzz.test.js`, `test/replay.test.js`, later `game.test.js`.
- **Do:** (1) helpers in one file, used by new tests. Old ones change over when touched. (2) A fixed number of random messages from a fixed seed, including nested plans and flying orders, in a few seconds. (3) Play the same seed and orders twice and compare the final states. If that holds, a match can be recorded as seed plus orders. (4) Divide `game.test.js` by subject, along with work on those subjects.
- **Reason and benefit:** shorter tests, protection for R2, and strange events that can be repeated.
- **Depends on:** R2 for (2).
- **Risk:** very low. For (3), any use of the real clock or `Math.random` in the rules will show. Room codes and seats may stay random.
- **Priority:** medium.
- **Test:** they are tests. Plant one error for each to see it caught.

### R7. Tests that find forgotten places

- **Evidence:** a weapon is named in 15 to 28 files, and only the guide has a check. F1 is a forgotten place. The key table of the `README` lacks seven keys.
- **Files:** new `test/complete.test.js`. Reads `rules.js`, `game.js`, `interp.js`, `guide.js`, `icons.js`, and `main.js` as text for now.
- **Do:** demand that every weapon in `LOADOUT` has a name, icon, guide page and a way back from "unlimited". Every kind of news sent in `sim` has a `case` on the page. Every list in a snapshot is either blended or named as deliberately not blended. Every key in `KEYS` appears in the help and the `README`.
- **Reason and benefit:** the most frequent mistake in this project becomes a red test instead of a report from the owner.
- **Depends on:** nothing. Reading `main.js` as text is crude, and gets better with R11 to R13.
- **Risk:** very low. Checks by text can cry wolf when code is rewritten, so keep them few and explain them in the failure.
- **Priority:** high.
- **Test:** take out one entry of each kind and see it fail.

### R8. Bring the documents up to date, add a map of the code

- **Evidence:** section 5.18 of the health document.
- **Files:** `README.md`, `docs/technical-assessment.md`, new `docs/architecture.md`, one line in `CLAUDE.md`.
- **Do:** complete the key table and the folder table. Correct the sentence about `constants.js`. Put a dated note of what is done at the top of the technical assessment, instead of rewriting it: it is a report of its day. In the new page, two screens at most: the picture from section 4 of the health document, who owns which state, and the steps for adding a weapon, a vehicle, a setting, a value that moves and a piece of news, each with one good example in the code.
- **Reason and benefit:** a new session finds its way without reading 400 KB.
- **Depends on:** nothing. The lists shrink after R13.
- **Risk:** documents age. Name functions, not lines, and let R7 watch the key table.
- **Priority:** medium.
- **Test:** give a fresh session the page and a small job, and see what it still has to search for.

### R9. Housekeeping on GitHub and unused exports

- **Evidence:** `main` is unprotected. 111 and 113 are open although their work is in. 132 branches. Five exports used by nothing. Tests skip silently below Node 22.15.
- **Files:** settings on GitHub, `package.json` (`engines`), `test/session.test.js`, `README.md`, `sim/airwing.js`, `sim/carrier.js`, `ui/depthmeter.js`, `view/cargohull.js`, `view/carrier.js`, `tools/assess`.
- **Do:** protect `main` so that it only accepts pull requests with passing tests. Close 111 and 113 after a last look at 111, whose branch has one merge commit that isn't in `main`. Delete merged branches and let GitHub do so in future. Say Node 22.15 or make the skipped tests visible. Remove the five exports. Retire the parts of `tools/assess` that `tools/perf` replaces, and keep `code-size.mjs` and the network tools, which have no replacement.
- **Reason and benefit:** a slip can't publish by accident, and lists show only what is alive.
- **Depends on:** for protection: pull requests that change only documents skip the checks, and a required check that never runs blocks them. Make the check report success for those, or don't require it there.
- **Risk:** low. Protection changes how the publishing thread merges, so tell it first. Deleting branches is the owner's decision.
- **Priority:** medium.
- **Test:** one pull request of documents and one of code, both mergeable. Build and tests after removing the exports.

## C. Structure

### R10. One answer to "may I fire?"

- **Evidence:** 5.3. `fireMissile` in `main.js:984` and in `game.js:338` check stock, reloading, depth, range and distance separately. The same goes for Tomahawks, canisters, both SLBMs and the plan.
- **Files:** new `src/sim/orders.js`, `game.js`, `strikeplan.js`, `rockets.js`, `main.js` (`fireTorpedo`, `fireTomahawk`, `fireMissile`, `fireRockets`, `fireSam`, `fireAnti`, `planNo`, `planFar`).
- **Do:** one plain function for each weapon: from stock, waiting time, depth and target to `null` or a reason such as `'deep'`, `'empty'`, `'near'`. The host refuses on any reason. The page turns the reason into its sentence. The page may keep questions of its own, such as "land is in the way, press again". Begin with cruise and hypersonic missiles, then one weapon in each pull request.
- **Reason and benefit:** page and host can't disagree, and the refusals can be tested. Submarine classes then change limits in one place.
- **Depends on:** R1, and pull request 130 out of the way.
- **Risk:** medium. The page knows rounded values and is a tenth of a second behind, so the two may differ at the very edge. The host keeps the last word. The danger is changing a rule by accident while moving it.
- **Priority:** high.
- **Test:** before moving anything, a table of cases for each weapon, played against the host as it is now. The same table afterwards for both sides.

### R11. Divide `main.js` and `hud.js` by subject

- **Evidence:** 193 KB, 381 branches in one function, 40 commits in a week, no test can import it.
- **Files:** `main.js`, `hud.js`, new files in `src` and `src/ui`.
- **Do:** follow what `jetnews.js`, `fly.js` and `eyes.js` do: a `create...` function that is given what it needs. One subject in each pull request, moved unchanged, smallest risk first:
  1. Help texts and tips to `ui/help.js`
  2. Match settings and loadout screens (`creator`, `loadoutHtml`) to `ui/creator.js`, other menus to `ui/menus.js`
  3. News by family: orbital ship, missiles, sonar, damage, players. `happen` becomes a short list that passes them on
  4. Orders for weapons to `src/fire.js`, together with R10 (whose rules live in `sim/orders.js`)
  5. Alerts of `playFrame` to `alerts.js`
  6. In `hud.js`, the map (`drawMap`, strike plan) apart from the instruments
  7. `play` gets one function that makes a fresh one, used in all three places
- **Reason and benefit:** fewer conflicts, files that fit into one reading, functions that can be tested. The aim is `main.js` below 60 KB, not a number of files.
- **Depends on:** R5 first, as it is the only check that menus still open. Pull request 130 out of the way. Steps 1 and 2 are independent of everything else.
- **Risk:** medium. Module variables (`round`, `session`, `settings`, `meId`) are shared by all these functions and must be handed over as an object or as functions, not copied. Other branches that change the moved lines must be merged first.
- **Priority:** high.
- **Test:** R5 after each step, the existing tests, and first unit tests for what has moved: one for each family of news, and the choice of alerts. `perf -- quick` should show no difference.

### R12. One table of keys and actions

- **Evidence:** 5.13. Keys stand in `KEYS`, `NEEDS`, `PLAN_KEYS`, `BUTTONS`, `EYEKEYS`, three more files and many sentences.
- **Files:** new `src/keys.js`, `main.js`, `fly.js`, `jetfly.js`, `doorfly.js`, `watch.js`, `eyes.js`, `ui/hud.js`, help texts.
- **Do:** a list of actions (`ping: { key: 'KeyF', in: ['boat'], says: 'Active sonar ping' }`) and a function that gives the label of an action's key for sentences and buttons. Handlers stay where they are and are found by action. Leave the held keys for steering until last.
- **Reason and benefit:** clashes between modes can be found by a test, help can't go stale, and changeable keys, controllers and Steam Input get a place to connect.
- **Depends on:** easier after R11 step 1. The choice of settings for players is a feature of its own.
- **Risk:** medium. Escape, Tab, Ctrl and Shift have special handling in browsers and full screen: leave that as it is.
- **Priority:** medium. High before controllers.
- **Test:** no action twice in one mode, every action has a text, the table of the `README` agrees. By hand: each mode once.

### R13. One table of facts about weapons

- **Evidence:** 5.11 and 5.3.
- **Files:** new `src/sim/arms.js`, `rules.js` (`LOADOUT`), `game.js` (`FULL`), `main.js` (`ONE`, `KINDS`, `CAUSES`), `strikeplan.js`, `watch.js`, `ui/hud.js`, `ui/icons.js`, `ui/guide.js`.
- **Do:** one line for each weapon with **facts only**: key in messages, name, plural, the words for "sunk by", icon, normal stock, largest stock, option that switches it off. Flight, homing, damage and look stay ordinary code. **No general weapon class, no behaviour in the table.**
- **Reason and benefit:** a new weapon needs one line of facts and its real behaviour. Roughly half of today's places go.
- **Depends on:** R7 makes it safer. Shares files with R10, so do them one after the other.
- **Risk:** low to medium. Words that look alike may differ on purpose ("SLBM", "deep SLBM"). Stored match settings use today's keys, so those must stay.
- **Priority:** medium. Before several more weapons.
- **Test:** `rules.test.js` and `remember.test.js` unchanged. A comparison of all texts before and after.

### R14. Write down and test what messages contain

- **Evidence:** 22 lists, 75 own fields, 136 kinds of news, explained nowhere. `PROTOCOL` is raised from memory.
- **Files:** `docs/multiplayer-messages.md` or a comment table beside `snapshotFor`, `game.js`, `interp.js`, `constants.js` (`PROTOCOL`), new `test/contract.test.js`.
- **Do:** a list of fields with meaning and unit. A test that plays a full match with everything switched on, collects the names of all fields, and compares them with the list. If one is missing, it says: describe it, decide whether it is blended, and raise `PROTOCOL`.
- **Reason and benefit:** the most fragile spot (section 7, number 1) gets a guard, and others can read snapshots.
- **Depends on:** nothing.
- **Risk:** very low. A field that appears rarely may be missed. The random long matches in the tests help.
- **Priority:** medium. High before R21 and R22, which both change messages.
- **Test:** add a field without describing it, and see it fail.

### R15. A linter now, a formatter at a quiet moment

- **Evidence:** neither exists. About 4,850 lines over 200 characters.
- **Files:** new `eslint.config.js`, `package.json`, `performance.yml`. Later all source files, and `.git-blame-ignore-revs`.
- **Do:** **first** a linter with rules for errors only: unknown names, unused variables and imports, repeated keys, unreachable code. No rules of taste. `tools/assess/*.js` and `tools/perf/page/*.js` are pieces of functions and must be left out. **Later**, on a day without open pull requests, a formatter over everything in one commit of its own, with lines up to about 140 characters. Tables in `constants.js`, `ports.js` and the plans are easier to read as they are: exclude them.
- **Reason and benefit:** a misspelt name in `main.js` is found without starting the game. After formatting, conflicts concern single statements.
- **Depends on:** the formatter needs R5, and all branches merged. The linter needs nothing.
- **Risk:** linter: none for the game, one more development tool. Formatter: low for behaviour, high for every branch still open. Shader texts inside code mustn't change, and a formatter leaves template strings alone.
- **Priority:** medium. If the quiet day never comes, R11 brings most of the benefit: format each file as it is divided.
- **Test:** the built file before and after formatting should be the same apart from names, which can be compared directly.

A full move to TypeScript isn't recommended. `// @ts-check` with a few comments can be tried in `net` and in new files such as `orders.js`.

### R16. Effects register themselves in `Stage`

- **Evidence:** 5.9. `Stage.clear()` lists about 15 effects by hand, some with `?.`, some as separate functions.
- **Files:** `view/stage.js`, the effects it holds.
- **Do:** a list `this.effectsHeld`, to which an effect with `update`, `clear` and `dispose` is added when it is made. `clear` goes through it. Only where that fits. Order matters in a few places, and those stay by hand.
- **Reason and benefit:** a new effect can't stay behind in the next round.
- **Depends on:** the performance investigation, which may work in the same file.
- **Risk:** low to medium, because of the order.
- **Priority:** low. With the next new effect.
- **Test:** `perf -- leak`, and pictures of a second round after a carrier fight.

### R17. Loosen the circle in the rules

- **Evidence:** 5.6, 19 files.
- **Files:** the 19, most of all `air.js`, `jet.js`, `warship.js`, `carrier.js`, `traffic.js`, `shipwreck.js`.
- **Do:** look at the few imports that close the circle. Move small shared questions ("where is this part?", "is it still working?", hull shapes, steering of large ships, which `carrier.js` and `warship.js` have twice) to files that import nothing from the circle. Stop when the rest is a handful of files that truly belong together. **No system of events or registration for this.**
- **Reason and benefit:** no surprises with the order of loading, and parts that can be read alone.
- **Depends on:** no parallel work on carriers.
- **Risk:** medium for little visible gain, which is why it ranks low.
- **Priority:** low.
- **Test:** `carrier*`, `air*`, `jet*` tests. The linter can forbid new circles once the old one is small.

### R18. Divide `game.js` and `stage.js` by subject

- **Evidence:** 121 and 118 KB, among the most changed.
- **Files:** `sim/game.js`, `view/stage.js`.
- **Do:** as is already the custom in `sim`: functions that are given the game (`fireSam(g, s, m)`). From `game.js` in this order: snapshots (`snapshotFor`) to `sim/snapshot.js`, torpedoes, missiles and SLBMs, sonar and contacts. Movement and damage stay. From `stage.js`: cameras, then creating and updating objects by kind.
- **Reason and benefit:** as R11. A snapshot file is the natural home of R14.
- **Depends on:** R14 for the snapshot, R11 as experience. `stage.js` waits for the performance work.
- **Risk:** medium. The order within a step decides results, so move functions and never their calls.
- **Priority:** medium.
- **Test:** the repeatable match of R6: same seed, same end, before and after. That is as strong a proof as there can be.

## D. Only with the feature

These are preparations for features that aren't commissioned. Doing them earlier would be building ahead, which the project direction rules out.

### R19. Matches that don't share a map, guests that don't trust the host

- **Evidence:** 5.5, measured: one room changed the map of another in the same process. 5.10: colours and texts of the host go into the page unchecked.
- **Files:** `room.js:15`, `terrain.js:73`, `constants.js` (`WORLD`). `lobby.js`, `hud.js`, `main.js`.
- **Do:** **run each match in a worker of its own on the server.** Then nothing is shared, as with every host today, and an error harms one match only. That avoids changing 119 places in 19 files. Give `WORLD` to each `Game` only if measurement shows that workers cost too much memory. Before strangers play each other: check colours and escape everything that arrives. A server also needs limits on messages for each guest.
- **Reason and benefit:** servers without a risky conversion. This is a cheaper way than item 4 of the technical assessment.
- **Depends on:** R2.
- **Risk:** low with workers, medium when converting `WORLD`.
- **Priority:** low until servers are commissioned.
- **Test:** two workers, two maps, the same seeds as alone, same results. The memory of one match, which hasn't been measured.

### R20. A description for each submarine hull

- **Evidence:** 6. `SUB` stands in 17 files, about 36 uses in the rules concern the hull itself. Fixed sampling points, 12 hatches and 16 silos.
- **Files:** `constants.js` (`SUB`), `ports.js`, `game.js` (`moveSub`, `touches`, `floorCover`, `systemsAt`, `useHatch`), `hullmarks.js`, `silos.js`, `doorgun.js`, `traffic.js`, `captains.js`, `breach.js`, `ui/deck.js`, `ui/depthmeter.js`, `ui/mix.js`, `view/submarine.js`, `view/boat.js`, `rules.js`, `room.js`.
- **Do:** (1) with **one** class, unchanged in play: `HULLS = { usual: { length, radius, speed, depths, ports, systems } }`, each boat has `s.kind`, and code asks `hullOf(s)`. Points along the hull are worked out from its length. Rules that belong to the world and not to the boat, such as periscope depth, stay global if the owner wants them equal for all. (2) The kind in the snapshot and the lobby. (3) Then the second class.
- **Reason and benefit:** a second class becomes data, a model and balance, instead of a search through 17 files.
- **Depends on:** R10. The planned design for damage and flooding uses the same description: agree on it together.
- **Risk:** medium. Hatches must match between rules and model. Computer captains assume one hull too.
- **Priority:** high as soon as classes are commissioned, otherwise wait.
- **Test:** after (1) the repeatable match must end exactly as before. A test hull of half the size in the rules, without a model, shows every place that was forgotten.

### R21. Named teams instead of players against bots

- **Evidence:** 6. `sameSide` is used in 18 files, but `'players'` and `'bots'` are written out in 6, and `checkOver`, `roundEnd` and scoring know two sides.
- **Files:** `game.js` (`sideOf`, `checkOver`), `room.js` (scores, `roundMessage`, `freeColor`), `rules.js`, `ui/fleet.js`, `ui/lobby.js`, `main.js` (`allied`, `resultHtml`, `roundEnd`), `constants.js` (`MAX_PLAYERS`, `PLAYER_COLORS`), `spectate.js`, `starts.js`.
- **Do:** every seat, bot and ship gets a `team`. `sideOf` reads it. Free for all means a team each. The round ends when one team is left. Scores are held by team. `'players'` and `'bots'` remain only as a way to read old settings. Whether somebody is a computer (`captain`) becomes separate from which side they are on. First with today's matches only, then with four teams. The page is told who is allied, instead of working it out.
- **Reason and benefit:** four teams, people on different sides, and computers as allies all come from one idea.
- **Depends on:** R14, since messages change.
- **Risk:** medium. What allies share (contacts, reports) is a decision for the owner. More than four people is a separate question of traffic and speed, answered by measuring.
- **Priority:** high as soon as teams or modes with sides are commissioned.
- **Test:** all present tests of rounds and scores unchanged. A table of who is allied with whom for each kind of match. Four teams of bots until one is left.

### R22. A seat is not a submarine

- **Evidence:** 6. `subs`, `contacts`, `input(id)`, `action(id)`, `snapshotFor(id)`, scores, colours, watching and returning all use the player's number as the boat's.
- **Files:** `room.js`, `game.js`, `spectate.js`, `pilot.js`, `main.js` (`meId`, `selfId`), `eyes.js`, `interp.js`.
- **Do:** `Room` keeps for each seat a boat and a post (`{ boat, post }`), and passes orders to the boat only if the post may give them. A first small step without any change in play: one function `boatOf(playerId)`, used everywhere, that returns the same number as today. Then two people in one boat, with a table of which post may do what. Looking through somebody's eyes (`eyes.js`) already separates "who I am" from "whose view I see", and is the pattern to follow.
- **Reason and benefit:** shared boats without touching sonar, weapons or damage.
- **Depends on:** R10, R14, and R21 if teams are wanted as well.
- **Risk:** medium to high. Returning after a dropout, a post without anybody, and two people steering at once need decisions first. The delay for the second person at the helm is the same as for any guest today.
- **Priority:** high as soon as it is commissioned, otherwise wait.
- **Test:** after the first step everything as before. Then through `session.test.js`: two guests in one boat, one drops out and returns, orders outside a post are refused, both get the same picture.

### R23. A version in stored settings

- **Evidence:** 5.15.
- **Files:** `main.js:48` (`store`), `ui/remember.js`.
- **Do:** store a number with it, read missing as 0. Convert only when something is renamed. For a desktop version, `store` gets a second way of saving behind the same two functions.
- **Reason and benefit:** names can change without players losing settings.
- **Depends on:** nothing.
- **Risk:** very low.
- **Priority:** low.
- **Test:** settings as stored today, kept as an example in `remember.test.js`, still read correctly.

### R24. Checked data files for content

- **Evidence:** maps, loads and carrier plans are tables already. Nothing checks tables from outside.
- **Files:** `maps.js`, `layouts.js`, `HULLS` from R20, `arms.js` from R13.
- **Do:** when modding is commissioned, begin with map layouts, which are pure data and complete today. The host sends the layout to its guests. Check every number and size on arrival, as `cleanRules` does. **Data only, never code from others.**
- **Reason and benefit:** a small, safe first kind of mod. The table for the owner's own content is the same.
- **Depends on:** R13 and R20 for anything beyond maps.
- **Risk:** medium: size of messages, faulty data, and long-term promises about formats.
- **Priority:** low.
- **Test:** malformed files, as in R6. A sent layout gives the same sea floor on both sides.

---

## What not to do

- **No rewrite**, and no interface framework, entity system, state library or event bus. None solves a problem that was found.
- **No general weapon or vehicle class.** The differences between a Needle and a nuclear torpedo are the game.
- **No full move to TypeScript.** It would touch every file while many branches are open.
- **Don't divide the large model builders** in `view` only because they are long. They are read once and seldom changed.
- **Don't lengthen the short names in messages.** Describe them (R14).
- **Don't aim for a percentage of tested lines.** The gaps in section 8 of the health document matter, the number doesn't.
- **Don't mix cleanup with features** in one pull request, or reformat files on the way.
- **Don't build D ahead of its feature.**

## Suggested order

1. **Done:** the first round, above.
2. **Next, as soon as pull request 130 is merged:** steps 1 and 2 of R11 (help texts and match settings out of `main.js`), then R10 with step 4. The browser test now guards the menus while that happens.
3. **After about ten reliable runs of the browser test:** make it a condition for publishing (R5), and protect `main` (R9).
4. **Along with normal work:** the rest of R11, R13 and R14. One step for each feature that passes that way. R14 before teams or shared boats.
5. **On a day without open pull requests:** the formatter (R15).
6. **When a feature is chosen:** its line in the table above. R4 before the desktop trial is shown to anybody.

## Keeping this up to date

When an item is done, write the date and the pull request beside it in the first table. After R11 and R18, measure sizes again and correct sections 1, 5.1 and 8 of the health document. If something here turns out to be wrong, change it here: these are recommendations, not rules.
