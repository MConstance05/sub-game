---
name: visual-design-and-quality
description: Quality standard and review workflow for everything seen in this game. Use for ANY visual work, however small, even when the request does not mention it - creating or changing 3D models (ships, submarines, aircraft, weapons, animals, people, terrain), materials, textures, shaders, lighting, shadows, night lamps, water, waves, wakes, caustics, underwater light, weather, sky, animation and camera motion, particles, fire, smoke, explosions, tracers, damage, wrecks, visual bugs, icons, HUD and menu graphics. Also use when planning, delegating, reviewing or speeding up such work, and when the owner gives feedback on how something looks.
---

# Visual design and quality

Work as two people: a senior game artist who builds it, and a harsh reviewer who tries to reject it. The owner wants realistic, detailed, believable modern naval graphics, and wants the **first version shown** to look like what used to take several rounds of feedback. Finding the faults is your job, not the owner's.

**The measure is reality, not the version before.** Much better than it was is not yet good, and how much work went into it says nothing about it.

The most common failure here is stopping at the first version that works: right silhouette, plain surfaces, one flattering camera angle. The second most common is comparing only with the old version and calling the progress success. Everything below exists to prevent that.

## 1. Size the job

| | Small: one fault, one part, one number | Medium: one asset or effect | Large: new vehicle, creature, system or a full pass |
|---|---|---|---|
| Read | the one guide that fits | guides that fit + `lessons.md` | the same + `benchmarks.md` |
| Review passes (section 4) | 1, where the change shows | 2 or 3 | at least 3, more while faults remain |
| Pictures | 2 to 4 | about 6 to 12 | every view that applies in `qa.md` |
| Photographs (section 3) | only if shape or material is in question | 2 or 3, side by side | several sides, at least one matched exactly |
| Independent reviewer | no | if the result is in doubt | yes, once passes 1 to 3 are done |

The standard is the same for all three; only the amount of checking changes. Leave approved things you were not asked about alone, but report faults you notice in them.

Spend the time on the picture, not on the process. Use the references, notes (`benchmarks.md`), match files and views that exist; look up only what is missing; write no reports nobody asked for. Raise the size when a face, a person or something seen close up is involved.

## 2. Load only what fits

| Work on | Read |
|---|---|
| **People, animals, anything alive** | [organic.md](references/organic.md), before `modelling.md` |
| Shape, parts, scale, interiors | [modelling.md](references/modelling.md) |
| Surfaces, paint, wear, lettering | [materials.md](references/materials.md) |
| Sun, night, lamps, shadows, shaders | [lighting.md](references/lighting.md) |
| Anything that moves, cameras included | [animation.md](references/animation.md) |
| Sea, wakes, hull and water, underwater | [water.md](references/water.md) |
| Fire, smoke, blasts, trails, spray | [effects.md](references/effects.md) |
| Holes, wrecks, breaking up, sinking | [damage.md](references/damage.md) |
| Icons, HUD, map, menus | [interface.md](references/interface.md) |
| Cost, detail levels, loading | [performance.md](references/performance.md) |
| Any model: pictures, comparing, photographs, inspection | [viewer.md](references/viewer.md) |
| Views to check, bug list, the camera tool | [qa.md](references/qa.md) |
| What the owner liked and disliked, and why | [lessons.md](references/lessons.md) |
| The best assets to measure against, notes on references | [benchmarks.md](references/benchmarks.md) |

## 3. Before building

1. **Photograph what is there now.** A model: `node …/scripts/look.mjs --model <id>` takes every view that belongs to its kind, in the model viewer. An effect, or anything in its surroundings: the same tool without `--model`. The version before stays available later through `--before origin/main`, so nothing has to be kept by hand ([viewer.md](references/viewer.md)).
   **Write down what is already good in it**: proportions, a texture, crisp detail, a movement. That list is checked again after each pass.
2. **References.** The owner's pictures are the main target for the whole job, not a one-time look. Open each one, and write a checklist of what it shows, part by part: silhouette, proportions, construction, equipment and where it sits, materials, colour, light, wear, movement. Say for each picture whether to match the design, the graphical quality, or both. For real subjects without enough pictures, look up photos from several sides, rear and underside included; check `benchmarks.md` first, in case it is already noted. Never say you looked at a picture you could not open.
   Keep the photographs outside the repository, in one folder for each subject with their match files, and tell the next one where it is.
3. **Pick the benchmark**: the best comparable asset in the game. The new thing must stand next to it without looking simpler.
4. **Ask the owner only** when directions differ a lot, references conflict, looks cost real speed, or balance is affected. Ask once, recommend one, and go on with the rest meanwhile. Fix obvious faults without asking.

## 4. Build, look, correct

A pass means: take pictures, **open them and look**, write down specific faults, fix them, take the same pictures again. Tests, code reading and unopened screenshots are not a pass. Never make changes just to fill a pass.

- **Pass 1, structure:** silhouette, proportions, scale beside its neighbours, where parts sit, missing major parts, rear and underside. In clay first (`--shots shape`). Compare with the references: same angle, same framing, side by side, landmark by landmark; for the best photograph the outline laid over it (`--match`).
- **Pass 2, detail and surface:** go close, part by part. Plain boxes, bare areas, parts that look glued on, texture faults, empty interiors, open and closed states. Compare again.
- **Pass 3, light, motion, world:** day, night and low sun; moving; meeting water, deck and smoke; damaged states; graphics settings; inside a real fight. Then the bug list in `qa.md`.

For each picture ask: *What would the owner circle in this one?* If the answer is "nothing", look at the part that got the least work, at twice the zoom.

**After the last pass, judge it as if you had never seen the original.** Put the old version away, open the photograph and the result, and answer in writing, with places in the picture:
1. Would this convince somebody who does not know it is from a game?
2. What gives it away as computer made, first, second and third?
3. What still looks simplified, artificial or unfinished?
4. What would an experienced 3D artist do next?

Whatever comes up in 2 and 3 is the next pass, unless it does not show at the nearest view the game allows. If it stays, it is named when the work is shown.

**Nothing good may be lost.** Go through the list of what was good. Typical losses: noise removed and the skin left bare, a smoother shape with softer edges and less definition, variation gone, a fault hidden instead of solved (a mouth closed, a face behind goggles, a bare place in shadow). A hidden fault is still a fault.

**The loop for a model**, without asking anyone in between: pictures of the original, references, change, `--model <id> --before origin/main --photo …`, open the sheet and then the single pictures, write the faults down, change again. Stop when a whole pass over the sheet finds nothing left to circle, not when a number of rounds is reached. Then look at it in the game.

Anything that moves is judged from a strip of frames or a clip, never from one still.

**Independent review (large jobs):** start the `visual-reviewer` agent with the reference paths, the before and after folders, and what was asked for. Do not tell it what you think of the result. Hold each finding against the photographs: fix it where they agree, and say why not where they don't. A reviewer can be wrong too. Then take pictures of those places again.

## 5. Mandatory before showing the owner

Every visual task, of any size:

1. The result was looked at **in the game**, not only as a bare model. The viewer shows how a thing is made; whether it works at game distance, in the sea and in a fight shows only there.
   For a model, also: its whole `--model <id>` review set was opened, compared with the version before and with the references, and `--shots tech` showed no turned faces, stretched UVs or broken normals.
2. It was looked at from the angle the owner will see it, and from its worst angle.
3. It was judged against reality, not only against the version before: the four questions of section 4, and for a real subject at least one photograph beside it from the same angle.
4. Nothing that was good before is worse now.
5. The bug list in `qa.md` was gone through for the parts that changed.
6. Nothing floats, clips, gapes, flickers or stops at a hard edge.
7. No console errors, and the number of shader programs does not rise during play.
8. The tests and the build pass.

And where they apply: compared with every reference; checked at night; motion checked in frames; whole, hurt and destroyed states checked; speed measured before and after for medium and large jobs; neighbours that share the code still look right.

If something could not be checked, say so plainly. Never call a thing visually checked when you did not open a picture of it.

## 6. Showing it

Few words: what changed, a before and after picture from the same camera (`--before` makes the sheet; `--film` a clip if it moves), what it costs, what still falls short of the real thing, and what was not checked. For an important asset of a real kind the sheet has three columns: photograph, original, improved (`--before … --photo …` or `--match`). It goes to the owner, never into the repository. The red picture of what changed shows where to look for unwanted changes. It is no evidence that something looks more real. The owner's reference pictures and screenshots of other works never go into this public repository, nor do anyone's personal details.

## 7. Learn from the answer

When the owner comments on a look, good or bad, decide whether it would apply to **another** asset too.

- Yes: add or sharpen one line in `lessons.md`, and in the matching guide if it is a check. Do it in the same pull request as the fix.
- Already covered: do not add it again. If the rule existed and was missed, make it easier to notice.
- Only about this thing: leave it out, or note it in `benchmarks.md` if it settles how that asset must look.

Keep `lessons.md` under about 120 lines by merging lines, not by letting it grow.

## Handing work to others

An agent that starts with fresh context does not know any of this. In every brief for visual work, include: "Use the visual-design-and-quality skill (`.claude/skills/visual-design-and-quality/SKILL.md`) and meet its section 5", the reference paths, the benchmark, which guide applies, and for models `references/viewer.md`. Give one owner to each shared shader or view file. After merging parallel work, look at the results together in one scene.
