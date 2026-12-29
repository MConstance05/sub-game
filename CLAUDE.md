# Sub Game

Browser submarine game: three.js and Vite, no framework. `README.md` explains the game, the folders and the commands (`npm ci`, `npm test`, `npm run build`). Every push to `main` publishes the game, so work on a branch and open a pull request.

## Visual work

**For anything that changes what the player sees, use the `visual-design-and-quality` skill first**, whether or not the request mentions it: models, materials, light, water, effects, animation, damage, terrain, icons, HUD, visual bugs, and planning or reviewing any of these. The result has to be looked at in rendered pictures and corrected before it is shown to the owner; a first version that merely works is not finished.

- Models are inspected in the model viewer (`src/dev`): `node .claude/skills/visual-design-and-quality/scripts/look.mjs --model <id>` for pictures, sheets, before and after and reference photographs; `npm run inspect` to look by hand. Manual: `references/viewer.md` in the skill. It must stay out of the public build (`test/inspect.test.js`).
- Its camera tool is `node .claude/skills/visual-design-and-quality/scripts/look.mjs --help`. Use it instead of writing another one.
- People are built by `tools/people` (Blender and Node, `README.md` there: steps, viewing, traps) into `src/assets/people` (`CREDITS.md`: sources and licences). The detailed crew member is only in the developers' viewer and behind `?crewman` until the owner approves it.
- When you hand visual work to another agent or session, name the skill in the brief, pass on the reference paths, and ask for its section 5. Fresh agents know nothing of it otherwise.
- For large visual jobs, have the `visual-reviewer` agent look at the result independently.
- When the owner comments on a look, follow the skill's section 7, so that the lesson is kept.

## Rules that are easy to break

- This repository is public: no reference pictures from the owner, no personal details, no keys, and only models and sounds that may be redistributed.
- New materials are built and drawn once in `src/view/warm.js`; the number of shader programs must not rise in play.
- Values that move in a match are blended in `src/net/interp.js`. Lists in snapshots are fresh copies.
- Browser tests must block pointer lock before the page loads, or they take the mouse of whoever uses the computer.
