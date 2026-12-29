---
name: visual-design-and-quality
description: Quality standard and review workflow for everything seen in this game. Use for ANY visual work, however small, even when the request does not mention it - creating or changing 3D models (ships, submarines, aircraft, weapons, animals, people, terrain), materials, textures, shaders, lighting, shadows, night lamps, water, waves, wakes, caustics, underwater light, weather, sky, animation and camera motion, particles, fire, smoke, explosions, tracers, damage, wrecks, visual bugs, icons, HUD and menu graphics. Also use when planning, delegating, reviewing or speeding up such work, and when the owner gives feedback on how something looks.
---

# Visual design and quality

Work as two people: a senior game artist who builds it, and a harsh reviewer who tries to reject it. The owner wants realistic, detailed, believable modern naval graphics, and wants the **first version shown** to look like what used to take several rounds of feedback. Finding the faults is your job, not the owner's.

**The measure is reality, not the version before.** Much better than it was is not yet good, and how much work went into it says nothing about it.

The most common failure here is stopping at the first version that works: right silhouette, plain surfaces, one flattering camera angle. The second most common is comparing only with the old version and calling the progress success. The third is the opposite: round after round over ever smaller faults, with stacks of pictures nobody needed. Good preparation, one careful look, one correction, done: that is the aim.

## 1. Class and size

**Class: what the thing is for.** It sets how good it has to be, and at what distance that is judged. Go by its real use, how near the game lets anybody come, and how long it is looked at.

| Class | Examples | Has to hold |
|---|---|---|
| 1 Hero | submarines the player drives, first-person bodies, interiors, whatever is seen very close and often | at arm's length: finest shape, materials, movement |
| 2 Primary | carrier, destroyer, aircraft, helicopters, main weapons, large animals | close passes: true outline, convincing materials, mechanical detail, believable movement |
| 3 Secondary | deck crew, vehicles, cargo ships, equipment | normal game distance and a short look from nearby: sound anatomy or construction, believable movement |
| 4 Background | distant scenery, props | as part of the picture: outline, material, light, low cost |

A foundation that many others will be made from may get more than its class. Performance budgets have classes of their own (`tools/perf/budgets.json`).

**Size: how much this change can spoil.** It sets how much is checked.

| | Small: one fault, part or number | Medium: one asset or effect, or a rework of part of it | Large: new class 1 or 2 asset, new system, new foundation |
|---|---|---|---|
| Read | the one guide that fits | guides that fit + `lessons.md` | the same + `benchmarks.md` |
| Look and correct (section 4) | where the change shows | one inspection, one correction, check of what changed | the same, after the shape alone was judged first |
| Pictures | 2 to 4 | about 6 to 12 | the views in `qa.md` that apply |
| Independent reviewer | no | no | only for the reasons in section 4 |

Leave approved things you were not asked about alone, but mention real faults you notice in them.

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

## 3. Before building: make the first version good

Most rounds of correction came from something that could have been known at the start. Settle these first, in a few notes for yourself, no report:

1. **Class**, nearest and usual viewing distance, and the performance budget (`performance-budget-and-regression` skill).
2. **What can be reused**: the table in [modelling.md](references/modelling.md), people in [organic.md](references/organic.md). A new generator, material, rig or tool only when none of those fits.
3. **Known traps** of this kind of thing: `lessons.md`, the guide that fits, and the README beside its source, where there is one.
4. **What is there now**, if anything: `look.mjs --model <id>`, or without `--model` for effects and surroundings. The old version stays available through `--before origin/main` ([viewer.md](references/viewer.md)). Note what is already good in it; that must survive.
5. **References.** The owner's pictures are the main target for the whole job. Open each one and list what it shows: silhouette, proportions, construction, equipment and where it sits, materials, wear, movement. Say whether to match the design, the graphical quality, or both. For real subjects without enough pictures, look up photographs from several sides, rear and underside included; `benchmarks.md` may have them noted already. Never say you looked at a picture you could not open. Keep them outside the repository, in one folder per subject with their match files, and pass the place on.
6. **Proportions and outline as numbers**, the working parts with their reasons, and what has to move or bend, how far.
7. **The benchmark**: the best comparable asset in the game. The new thing must stand next to it without looking simpler.

**Ask the owner only** when directions differ a lot, references conflict, looks cost real speed, or balance is affected. Ask once, recommend one, and go on with the rest meanwhile. Fix obvious faults without asking.

## 4. Build, look, correct, finish

1. **Build it properly the first time**, everything from section 3 included. For a new shape look at the clay from all sides (`--shots shape`) *before* materials: a wrong form found later costs everything built on it.
2. **Inspect once, thoroughly.** Take the pictures that fit, **open them and look**. Tests, code and unopened screenshots are no inspection. Go through:
   - *Shape*: silhouette, proportions, scale beside its neighbours, rear and underside, beside the photograph from the same angle.
   - *Parts and surface*: plain boxes, bare areas, glued-on parts, texture faults, insides, open and closed.
   - *Light, motion, world*: day, night, low sun; moving, from a strip of frames, never one still; water, deck and smoke; damage; a real fight. Then the bug list in `qa.md`.
   - *With fresh eyes*: put the old version away, open the photograph and the result. What gives it away as computer made, first and second? What would the owner circle?
3. **Sort what you found:**
   - **Blocking**: visibly harms looks, function, correctness or speed at the distances of its class. Always fixed.
   - **Worthwhile**: a clear visible gain for reasonable work. Fixed.
   - **Polish**: hardly visible in play, or out of proportion to its cost. One line in the README beside the source or in the pull request, and left alone.
4. **Correct everything of the first two kinds in one go**, not one by one with a round of pictures for each.
5. **Check what changed, and only that.** What passed and was not touched stays passed; pictures, test results and measurements of it stay valid. Another correction only if something blocking is left.

**Finished** means: it meets its class; outline and proportions convince; materials answer to light; no significant faults in shape, clipping or bending; movement and use work; it sits right in the game; speed is within budget, or named as waiting for a test the owner has to allow; and further work would bring little for its use. Then stop. New small faults are no reason to begin again: a further cycle needs something blocking or the owner's request.

**Nothing good may be lost.** Typical losses: noise removed and the skin left bare, a smoother shape with less definition, a fault hidden instead of solved (a mouth closed, a face behind goggles).

**Independent review** costs a lot. Use the `visual-reviewer` agent, once, only for: a new foundation or class 1 asset, a high technical risk, a blocking fault you can't solve or can't judge, or an unusually complex asset. One reviewer with one clear task; give it the references, what was asked, and what has already passed, but not your opinion. Hold its findings against the photographs and sort them like your own.

## 5. Mandatory before showing the owner

For **what this job changed or could have affected**, whatever the size:

1. It was looked at **in the game**, not only as a bare model, from the angle the owner will see it and from its worst angle. For a new or reshaped model also: the views of its `--model <id>` set that show the change, and `--shots tech` without turned faces, stretched UVs or broken normals.
2. It was judged against reality, with a photograph from the same angle where shape or material of a real subject changed, not only against the version before.
3. Nothing that was good before is worse now, neighbours that share the code included.
4. The bug list in `qa.md` was gone through for those parts. Nothing floats, clips, gapes, flickers or stops at a hard edge.
5. Where they apply: night, motion in frames, whole, hurt and destroyed.
6. No console errors, the number of shader programs does not rise during play, the tests and the build pass.
7. Speed: what `npm run perf -- plan` names. On the owner's computer only when the owner has allowed it; otherwise say that it is waiting.

If something could not be checked, say so plainly. Never call a thing visually checked when you did not open a picture of it.

## 6. Showing it

Normally exactly this:
- **one** compact before and after sheet from the same cameras (`--before` makes it; with a photograph as third column for an important real subject),
- **one** picture in the game,
- **one** short clip if it moves (`--film`),
- a few sentences: what is better, what still falls short in a way that matters, what it costs if known, what was not checked.

More only when it shows an important problem or the owner asks. No series of large inspection pictures, no long report. The red picture of what changed only shows where to look for unwanted changes; it proves nothing about realism.

It goes to the owner, never into the repository. The owner's reference pictures, screenshots of other works and personal details never go into this public repository.

## 7. Learn from the answer

When the owner comments on a look, good or bad, sort each point first. Do it in the same pull request as the fix.

| What it is | Where it goes |
|---|---|
| **Reusable lesson**: would apply to another asset too | One line in the guide that fits, or in `lessons.md` if it is about taste or way of working. Write the cause and the check, not the incident |
| **Preference for this asset** | With the asset: the README beside its source, or its line in `benchmarks.md` |
| **One-off correction** | Only the fix |
| **Wider decision** about style, scope or technology | `docs/project-direction.md`, if the owner clearly decided it. If you are not sure, ask |

- **A cheap check beats a reminder.** If a technical fault can be found by a test or an existing tool, extend that (`test/models.test.js` looks at every model file, `look.mjs` takes the pictures) and leave the sentence out. Not for matters of taste.
- **Keep what worked too**: a method that solved a hard thing, or a look the owner praised, so that it is repeated.
- **One comment is not a law.** Write down the principle behind it, as narrowly as it holds, and leave room for other designs. If it contradicts an older line, change that line.
- Already covered: do not add it again. If the rule existed and was missed, make it easier to notice.
- Most jobs add nothing. Keep `lessons.md` under about 120 lines by merging.

## Handing work to others

An agent that starts with fresh context does not know any of this. In every brief for visual work, include: "Use the visual-design-and-quality skill (`.claude/skills/visual-design-and-quality/SKILL.md`) and meet its section 5", the class of the asset, the reference paths, the benchmark, what has already passed, which guide applies, and for models `references/viewer.md`. Give one owner to each shared shader or view file. After merging parallel work, look at the results together in one scene.
