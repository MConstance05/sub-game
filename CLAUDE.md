# Sub Game

Browser submarine game: three.js and Vite, no framework. `README.md` explains the game, the folders and the commands (`npm ci`, `npm test`, `npm run lint`, `npm run build`, `npm run smoke`). Every push to `main` publishes the game, so work on a branch and open a pull request.

**What the owner has decided about the future of the game is in `docs/project-direction.md`** (technology, Steam, multiplayer, budgets, trials). Follow it, and don't start roadmap items that have not been commissioned.

The state of the technology, measured limits, and the recommended path are in `docs/technical-assessment.md`. Read it before a large technical change. Tools to measure again: `tools/perf/README.md`.

What is fragile in the code, and which cleanup belongs before which feature: `docs/codebase-health.md` and `docs/cleanup-roadmap.md`. Look there before starting a new submarine class, teams, shared boats, servers or a division of `main.js`. Its items aren't commissioned by themselves either.

**Where things are, who owns what and which files a common job touches: `docs/architecture.md`.** Read it before searching the code.

## Visual work

**For anything that changes what the player sees, use the `visual-design-and-quality` skill first**, whether or not the request mentions it: models, materials, light, water, effects, animation, damage, terrain, icons, HUD, visual bugs, and planning or reviewing any of these. The result has to be looked at in rendered pictures and corrected before it is shown to the owner; a first version that merely works is not finished.

**High quality with little repetition** (the owner's rule for all assets): give the asset its class (hero, primary, secondary, background), prepare so that the first version is good, reuse what exists, inspect once, correct once, check only what changed, and stop when it meets its class. Fix blocking faults and worthwhile improvements, note polish for later. Report with one sheet, one picture in the game, one clip and a few sentences. Sections 1, 3, 4 and 6 of the skill say how.

- Models are inspected in the model viewer (`src/dev`): `node .claude/skills/visual-design-and-quality/scripts/look.mjs --model <id>` for pictures, sheets, before and after and reference photographs; `npm run inspect` to look by hand. Manual: `references/viewer.md` in the skill. It must stay out of the public build (`test/inspect.test.js`).
- Its camera tool is `node .claude/skills/visual-design-and-quality/scripts/look.mjs --help`. Use it instead of writing another one.
- People are built by `tools/people` (Blender and Node, `README.md` there: steps, viewing, traps) into `src/assets/people` (`CREDITS.md`: sources and licences). The detailed crew member is the approved foundation for people in supporting roles: every new person starts from it. It stays in the developers' viewer and behind `?crewman` and `?newcrew` (all ships) until the owner commissions its use in the game.
- Making the crew into different people (faces, builds, women, identity in multiplayer) is described in `docs/character-diversity.md`. The full set (ten faces, women, ages, builds, fixed identities) is made and its look is approved (30 December 2026); it lives behind `?newcrew` and in the viewer. Characters are closed: no further modelling, clothes or faces unless the owner commissions it, and not in the public game before the owner releases it. Small faults left for later are listed in that document. Standard for faces: "Faces that differ" in `references/organic.md` of the skill.
- When you hand visual work to another agent or session, name the skill in the brief, pass on the reference paths, and ask for its section 5. Fresh agents know nothing of it otherwise.
- The `visual-reviewer` agent is for foundations, hero assets, high risk and unsolved faults, not for every job.
- When the owner comments on a look, follow the skill's section 7, so that the lesson is kept.

## Speed

**For anything that can cost frame rate, memory, loading time or bandwidth, use the `performance-budget-and-regression` skill** (models, crew, effects, light, maps, gameplay, networking, optimisation). `npm run perf -- plan` names the checks a change needs, `npm run perf -- quick --with main` is what the check on GitHub looks at. Budgets show a cost and ask for a reason; they never forbid better looks. Never report frame rates from a session without a graphics card, and never change `tools/perf/baseline` by hand. Manual: `tools/perf/README.md`.

## Rules that are easy to break

- This repository is public: no reference pictures from the owner, no personal details, no keys, and only models and sounds that may be redistributed.
- New materials are built and drawn once in `src/view/warm.js`; the number of shader programs must not rise in play.
- Errors aren't swallowed: `faults.report` or `missing('what')` (`src/faults.js`). Whatever comes from another player is checked before it is used.
- Values that move in a match are blended in `src/net/interp.js`. Lists in snapshots are fresh copies.
- Browser tests must block pointer lock before the page loads, or they take the mouse of whoever uses the computer.
