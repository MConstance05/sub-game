# Measuring the game

**For anything that is compared, use [`npm run perf`](../perf/README.md).** It covers these questions with budgets, baselines and reports. The tools here are kept because the technical assessment was made with them, and for the odd question they answer alone.

Small development tools behind [the technical assessment](../../docs/technical-assessment.md). None of them is part of the published game, and none changes it.

They use the real graphics card through a hidden Chrome window. Each run prints which card and backend were used: if it says SwiftShader or "Basic Render", the numbers are worthless. Close other games first, and run one timed tool at a time.

```
npm ci
npm run build
```

| Question | Command | Time |
| --- | --- | --- |
| How long does loading take, and where does the time go? | `node tools/assess/drive.mjs tools/assess/loading.js` (add `--reload` at the end for a second visit) | 30 s |
| How fast are the menu and calm scenes? | `node tools/assess/drive.mjs tools/assess/scenes.js` | 1 min |
| How does a scripted fight run, processor and card apart? | `node tools/assess/drive.mjs tools/assess/fight.js --fight usual` (or `all`, `carrierfight`, `strike`, `jets`; add `--map large`, `--night`) | 1 to 3 min |
| The same at its real pace | add `--mode live --uncapped` | 2 min |
| What does each extra ship, aircraft or weapon cost to draw? | `node tools/assess/drive.mjs tools/assess/draw-scale.js` (`--only subs,jets`, `--shots <folder>` for pictures) | 1 to 3 min |
| What does it cost the rules? | `node tools/assess/sim-scale.mjs` (`--only subs`) | 1 min |
| How large are the network messages in the fullest match? | `node tools/assess/snapshot-size.mjs` (`--salvo` for the worst case) | 1 min |
| How does a real hosted match with guests behave? | see the top of `hosted.mjs` | 2 min |
| Is anything left behind after many fights? | `node tools/assess/drive.mjs tools/assess/soak.js --rounds 5 --fight carrierfight` | 4 min |
| Do large messages reach everybody, over real connections? | `node tools/assess/padded.mjs . <folder>`, then `node tools/assess/large.mjs <folder>` (`--only-full --build 150 --full 60` for the fullest custom match) | 1 to 4 min |
| What would leaving a part of the picture out save? What is sent to the card, which programs are looked up again, where does the time go? | `node tools/assess/whatif.mjs` (its options are at the top of the file) | 1 to 3 min |
| What do the longest frames contain? | `node tools/assess/slow.mjs --only most` | 2 min |
| Do two versions look the same? | `node tools/assess/same.mjs origin/main` | 4 min |
| What does sending in pieces cost? | `node tools/assess/pieces-cost.mjs` | 5 s |
| What do the model files hold? | `node tools/assess/assets.mjs` | 1 s |
| What would leaving something out save, would it show, and what costs the processor its time? | `node tools/assess/whatif.mjs` (the ways to ask are at the top of the file) | 1 to 2 min |
| How large and how tangled is the code? | `node tools/assess/code-size.mjs` | 2 s |

`drive.mjs` takes the script first and its options after it: `--w 1920 --h 1080` for another resolution, `--trace` and `--prof` for a processor profile, `--json <file>` for the raw numbers. Set `CHROME` if Chrome is not in its usual place.

Without any tools, the published game measures itself: open it with `#bench` at the end of the address.
