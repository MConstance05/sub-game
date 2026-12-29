# The model viewer

Every model of the game, drawn by the game's own code: the same meshes, materials, shaders, skeletons and animations. There are no copies, so what is right here is right in the game, and a new model in `src/view/showcase.js` appears here by itself. It is only in builds made for development, never in the published game.

## Pictures without a person
```
S=.claude/skills/visual-design-and-quality/scripts/look.mjs
node $S --models                                    # all ids with their states, settings and views
node $S --model shark                               # the whole review of its kind: sides, face, fins, tail, underside, swimming, in the sea
node $S --model shark --before origin/main          # the same against another version: before, after, and the change in red
node $S --model shark --shots shape                 # the form alone: clay, light from the side, dark behind
node $S --model shark --shots tech                  # clay, wireframe, normals, turned faces, UVs, material maps, silhouette
node $S --model jet --shots "cockpit,tail,120:15"   # chosen views; az:el for any angle
node $S --model person --shots states               # every movement, one picture each
node $S --model carrier --shots elev1 --params "set=elev:1&t=8"      # a moving part, at a moment
node $S --model destroyer --params "set=damage:2&scene=sea&light=night"
node $S --model shark --photo "left=C:/ref/side.jpg,C:/ref/face.jpg" # beside photographs from this computer
node $S --model shark --match shark.json            # stand exactly where the photographer stood, and lay one over the other
node $S --model shark --before origin/main --photo "face=C:/ref/face.jpg"   # compare.jpg: photograph, original, improved
node $S --model shark --match shark.json --before origin/main            # the same three from the photographer's place, with both outlines on the photograph
node $S --model heli --shots left --film 3          # a clip; --frames 8 --step 0.1 for a strip
node $S --model all --before origin/main            # did anything else change? for shared shaders and materials
node $S --model shark --from ../other-worktree      # a branch that has no viewer yet. Nothing is written there
```
`--model help` and `--params help` list everything. A run takes 10 to 30 seconds. `--before` with a version from before the viewer existed loads that whole game first: several minutes without a graphics card. Pictures go to `<temp>/visual/<id>` or `--out`: `sheet*.jpg` first, then the single pictures at full size, because a sheet hides small faults. `stats.json` has the counts, texture sizes and the address of every picture.

Light and background: `light=rake` comes from the side and shows bumps, flat spots and skin that is too smooth or too noisy; `light=studio` is even and flatters. `bg=c9d2d8` is light, `bg=182630` dark: a grey thing on the grey background hides its own outline, so look at one of each. For a person use `--size 1000x1250`, for a face or a hand a large size.

Framing follows the size of the model, so a round and an aircraft carrier fill the picture alike. Camera, light, moment and random numbers are the same on every run: a picture that did not change differs by 0 percent.

## The way of working
1. Original: `--model <id>`. Look, and note what is wrong already.
2. References: gather photographs from several sides, open them, list what they show. They stay outside the repository, with their match files, for whoever comes next. Free collections such as Wikimedia Commons do; look at them for form and surface, and take no textures from them unless the licence allows it.
3. For the best photograph, match the camera. Find 6 or more places that can be told apart on both, spread over the length, height and depth: `--model <id> --shots left --pick "0.31,0.42;0.6,0.5"` gives the model coordinates of places in the picture; the photograph's places are read off by eye, from 0 to 1 from its top left corner. The file: `{ "photo": "side.jpg", "pairs": [{ "name": "eye", "model": [0.4, 0.1, -2.6], "photo": [0.12, 0.40] }] }`. The tool gives how far each place is off: a place that stays off when the others fit is a wrong proportion, or a part that is bent or turned in the photograph. Then look at the outline on the photograph: it shows what numbers do not. For something that bends, take the places from its stiff part. Places read off by eye on a real photograph come out 1 to 2 percent off, so only what is clearly more means something.
4. Change the model.
5. `--before origin/main` with the same `--shots`. Open the sheets, then what matters at full size.
6. Compare with the original and the photographs, part by part. Write down faults, missing detail and technical faults (`--shots tech`).
7. Sort and correct in one go, then take only the pictures of what changed (SKILL.md, section 4). `--model all --before origin/main` if shared code changed, and the thing in the game (`qa.md`).
8. Show one before and after sheet.

## By hand
`npm run inspect`, or double-click `inspect.cmd` on Windows. Choose a model on the left; states, moving parts, damage, camera, light, inspection, reference picture and measurements are on the right, time below. Drag turns, right drag moves, wheel goes nearer, double-click names a part and its place. "Copy the address" gives exactly that view: what follows `#inspect?` also works as `--params`.

A script of your own can use `window.inspect`: `apply(settings)`, `capture({ width, height })`, `list()`, `stats()`, `pick(u, v)`, `step(dt)`, `reference(url, options)`.

## Adding to it
- A model in `SHOWN` (`showcase.js`) needs nothing. For settings, close-ups, attachment points and detail distances add a line to `NAMED` in `src/dev/catalogue.js`; for something the guide must not show, `made()` there. People and sea life stay out of the player's guide.
- Views of a kind: `src/dev/presets.js`. A new setting: `params.js`, used in `rig.js`.
- A model from a GLB with three.js bones, morph targets, clips or standard PBR maps is counted, measured and dressed like the rest. Settings that drive its clips or expressions go into its `tick` in `catalogue.js`.
- Models and settings that a version does not have are left out, so the viewer also opens older ones.
- Import game modules as `import * as` where an older version may lack them.

## What it does not tell
A thing in front of a part looks like a part cut off. Look at every fault from a second side (`--shots 90:0 --params "at=x,y,z,radius"`) before calling it one.

Frame times are of one model: judge speed in the game. The plain scene has no fog, sea or shadows of neighbours. Particles and smoke show only with `scene=sea`, and effects are judged with the camera tool of `qa.md`.
