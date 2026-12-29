---
name: performance-budget-and-regression
description: Measures what a change costs and whether the game got slower. Use for any change that can cost speed, memory, loading time or bandwidth, even when the request does not mention it - new or changed models, crew, effects, lights, water, maps, gameplay, AI, weapons, networking, menus, libraries, build settings - and for every question about frame rate, stutter, loading, memory leaks, budgets, baselines or optimisation. Also use when planning such work, before opening a pull request for it, and when the Performance check on a pull request reports something. Goes together with visual-design-and-quality, which judges the look.
---

# Performance budget and regression

A budget shows what something costs and asks for a reason. It never forbids a better look or a new feature, and nobody lowers approved quality to satisfy a number. If looks and speed collide in a way players would feel, the owner decides, with a picture and the number for each choice.

Everything is one command, `npm run perf`. It lists the checks. Manual: `tools/perf/README.md`. Do not write another measuring tool: add a scene to `tools/perf/scenarios.mjs`.

## 1. Know what to run

`npm run perf -- plan` looks at what you changed and names the checks. Run those, not all of them. Text, documentation and fixes that cannot cost anything need none.

| Work | Before you begin | When it works |
| --- | --- | --- |
| Model, crew, animal | Choose its class in `budgets.json` (`which`), look at the numbers of the nearest existing one | `model <id>`: triangles, draws, pictures, levels of detail, **each further copy**. `assets` for the file |
| Effect | Which other effects run at the same time? | `quick`, then `compare --work effect` on a graphics card. No new graphics programs in play |
| Light, water | | `compare --work light` or `water`, by day and night, above and below |
| Gameplay, AI, weapons | | `sim --with main` (work of a step, growth with numbers), `net --with main` |
| Messages | Agree on the change with whoever owns the protocol | `net --with main`, `net --line` |
| Map | | `quick`, `compare --work map`, `startup` for the time a map takes |
| Anything made and thrown away in play | | `leak --only match` (or `weapons`, `carrier`, `blasts`, `maps`, `guide`) |
| Optimisation | Measure first. Know whether the processor or the card is the limit (`render --passes`) | `compare` on the scene it is for **and** `quick` for the rest, and the pictures of the visual skill: it must look the same |

## 2. Measure honestly

- **Counts** (draw calls, triangles, memory, programs, bytes, work of a step) are the same on every computer: measure them anywhere, once. **Times** need a real graphics card, a quiet computer, and turns: `compare` does that. Without a card the tool says so and leaves times out. Never report a frame rate from a cloud session.
- One timed run at a time on the owner's computer. Ask the other threads that use it first. Never take the mouse: use these tools, which block pointer lock.
- Say for each number whether it was measured, counted, estimated or not tested. Memory of the card is an estimate from what the game asks for.
- A difference smaller than the runs differ among themselves is no difference. If the report says "not certain", repeat it with `--repeat 7`.

## 3. Read the result

- **Critical**: a technical limit is broken, or a count got at least a quarter worse. The check on GitHub fails. Fix it, or allow it (below).
- **Critical (advice)** and **Warning**: look into it. Either make it cheaper without losing looks, or say in the pull request why it is worth it.
- **Note**: worth knowing.

Draw calls limit this game first, then see-through layers and resolution. Find the cause before changing anything: the report names the scene and the kind of number, `--profile` names the file, `render --passes` names the part of the picture.

## 4. When it is worth its cost

1. **For one feature, for a time**: an entry in `tools/perf/exceptions.json` with `metric`, `upTo`, `reason`, `benefit`, `feature`, `cost`, `review`, `until`. It holds up to that number and that day only.
2. **For good, because the owner approved the feature**: commit, measure again, `npm run perf -- baseline --reason "..."`, commit the file. Never do this to make a warning go away, never by hand, and never for a change that the owner has not agreed to.
3. A budget that is wrong for everything: change it in `budgets.json` in a pull request of its own words.

## 5. What to hand over

In the pull request, in a few lines: which checks ran, on what computer, before and after for what matters, and the reason for every warning that stays. For the owner: one sentence in plain words, such as "The new harbour costs about 3 frames a second in the busiest scene, 118 instead of 121."

When you hand such work to another agent or thread, name this skill in the brief and ask for this section.
