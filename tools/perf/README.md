# Performance checks

The first results on a real graphics card, and what costs the most: [docs/performance-first-results.md](../../docs/performance-first-results.md).

What the game costs, what a change does to it, and whether that is all right. One command:

```
npm ci
npm run perf                      explains itself
npm run perf -- plan              which checks the present changes need
npm run perf -- quick             what most changes need
npm run perf -- quick --with main the same, compared with the published version
npm run perf -- report --open     the last result as a page
```

Each check prints what needs attention and writes `.perf/report.html` (a page for people), `.perf/report.md` (short) and `.perf/results/*.json` (every number). `.perf` is not kept in git and not in the game.

## Which one

| Question | Command | Graphics card | Time |
| --- | --- | --- | --- |
| Did my change make anything heavier? | `quick --with main` | no | 6 min |
| Is this model all right? | `model destroyer` | better | 1 to 2 min |
| How heavy are all models? | `models` | no | 3 min |
| How fast is a scene? | `render --only carrier,typical` | yes | 25 s each |
| Did it get slower? | `compare --work effect` | yes | 1 min each |
| Which part of the picture costs the time? | `render --only carrier --passes` | yes | 1 min |
| Are the rules of the game slower? | `sim --with main`, `sim --full`, `sim --profile` | no | 2, 5, 1 min |
| Are the messages larger? | `net --with main` | no | 1 min |
| How does it play on a poor line? | `net --line` | yes | 3 min |
| How long does loading take? | `startup` (`--salted`: nothing known to the graphics driver) | yes | 4 min |
| What do people cost, today's and the new ones? | `render --only crew-40,crewman-40` | yes | 25 s each |
| Several checks with nobody watching | `node tools/perf/sequence.mjs tools/perf/plans/crew.json 90` | yes | the minutes at the end |
| Does anything stay behind? | `leak`, `leak --only match` | no | 8 min, 1 min |
| Does it hold for an hour? | `soak --minutes 60` | yes | as long |
| Everything | `full` | yes | 45 min |
| Two results, branches or computers side by side | `report a.json b.json`, `compare <branch>` | | |
| What does each frame cost while I play? | `live` (F9; "Record" saves every frame) | yes | |

**On another Windows computer, without installing anything:** `node tools/perf/portable.mjs` makes the folder `.perf/speed-test` with the finished game, the checks and Node. Copy it there, double-click `start.cmd`, wait about 45 minutes, and bring back its folder `results`. What it runs: `plans/other-computer.json`. `READ ME.txt` in it says the same for whoever does it.

Options: `--size 2560x1440`, `--quality medium`, `--repeat 5`, `--stress`, `--open`. For a model or a rule of the game, `DEBUG=1` shows where a tool failed.

**Times need a real graphics card and a computer that does nothing else.** The tool looks first and says if it is busy. Without a card (as on GitHub, and in cloud sessions) the picture is worked out by the processor; then only counts are compared, and frame rates are left out.

## Reading a result

Every number says how it was found: **measured** (a time), **counted** (the same on every computer), or **estimated** (memory of the graphics card, added up from every order the game gives, each thing once however many share it; what the driver adds, and the picture on the screen itself, are not in it).

| Level | Means |
| --- | --- |
| ✖ Critical | A technical limit is broken, or it is a quarter worse than before and that is certain. Stops the check on GitHub if the rule says `enforce`; times never do |
| ▲ Warning | A tenth worse, or beyond a budget. Look into it, or give the reason |
| ● Note | A twentieth worse, or new |
| ✔ Better | |

A change also has to be larger than a smallest amount (`least`), so that 4 draw calls more on 4 are no alarm, and for times larger than twice the spread of the runs. Certain means that every run of one is worse than every run of the other, with three runs or more. Each number is compared with

- **main**: is this change to blame?
- **the approved state** (`baseline/`): many small steps that nobody notices one by one. What main has already is not blamed on you,
- **the last run** on this computer.

Times are only compared on the same processor, card, resolution and quality. Otherwise the report says why not.

How frame numbers are worked out: `lib/stats.mjs`. In short: frames a second is frames divided by time; "slowest 1%" is the mean time of the slowest hundredth, as a rate; a stutter is a frame over 25 ms that took more than twice the median of the 30 before it.

The page is never more than two pictures ahead of the card, as in a browser that shows them. Before 2026-12-30 it was not held back, so the driver stopped it for up to 40 ms now and then where the card is the limit: the slowest 1% and the stutters in results from before that day are too bad and are not in the approved state. Averages were right.

The same version can be 6 to 12% faster or slower at another time of the day on the owner's computer. `compare` measures both versions in turns, which is why it is the one to trust for a small difference. `quick --counts` changes approved counts; a run for times only adds what is missing.

## Budgets, allowances, and the approved state

- `budgets.json`: rules by name (the first that fits counts), classes of models, frame rates to reach. A new model file needs its class under `which`. The classes and frame rates are provisional.
- `exceptions.json`: what may cost more, why, up to which number and until when. After that day it is a warning again.
- `baseline/`: `counts.json`, and one file of times for each computer. Changed only by `npm run perf -- baseline --reason "..."` from a result without failures or uncommitted changes. It keeps who was approved before and why. An edit by hand is noticed.

## On GitHub

`.github/workflows/performance.yml` builds the pull request and the version it goes into, on the same machine, and compares counts only. The summary is on the page of the check, the full report is attached to it. It can read the code and nothing else. Frame rates are measured on the owner's computer by whoever does the work; there is no runner on it, on purpose: this repository is public.

## Adding to it

- **A scene**: a line in `scenarios.mjs`. The top of the file says what can be in it. A battle of its own: `lib/matches.mjs`. Ships and weapons in any number: `put`. Look at it once with `render --only <id> --counts --pictures <folder>`.
- **Something new in the simulation**: `COUNTS` and `MAKE` in `lib/sim.mjs`.
- **A number**: any check may return `metrics: { 'group/name': metric(value, unit, 'counted') }`. Give it a rule in `budgets.json`.
- **A new way of drawing** (another renderer): `page/probe.js` counts what goes through WebGL 2. Everything else asks three.js or the clock. A WebGPU renderer needs a second probe with the same `__perf`.
- **First person, interiors, more people**: scenes of the group `people` stand by themselves already; `src/dev/perf.js` makes the crowd. A scene stops with a message when fewer people were drawn than it asked for, and its result names the files and levels of detail that were really used, so that a comparison can't measure the wrong figure unnoticed. `startup --address crewman` measures loading with the word in the address that developers use.
- **A plan** (`plans/*.json`): checks one after the other, each with the minutes it may take. What hangs is stopped, the rest goes on.

## How it stays honest

- The same random numbers, the same moment, the same camera each time. Counts must be the same twice; if they are not, that is a fault of the scene.
- Timings are not switched on in ways that slow the frame: the graphics card is asked for its time without waiting. `--passes` and `--profile` do slow it, and are never compared.
- Two pictures in a row are counted and halved, because the light in the water is drawn in two halves that take turns (half a million triangles each).
- The work of a simulation step is counted by V8 (how often each piece of code ran), so a slowdown of a few percent shows even on a busy computer.
- A timed scene never gets more than two pictures ahead of the graphics card, as in a browser window. `spread` in the result counts the frames for each millisecond: two heaps far apart are either a fault of the test or a real hitch. `PERF_PACE=free` switches the waiting off, to compare.
- Old tools in `tools/assess` are still there for questions of the technical assessment. Use these ones for anything that is compared.

What it cannot say: how the game runs on computers nobody measured, how fast the internet of a player is, and how long the first start takes with an empty store of the graphics driver (`--salted` comes close).
