# Visual QA: camera tool, views and bug list

For a single model use the model viewer first: `look.mjs --model <id>`, see [viewer.md](viewer.md). It is sharper, faster, frames by itself and compares versions and photographs. The rest of this page is for the game around it: sea, light, effects, battles.

## The camera tool
`scripts/look.mjs` builds the game, opens it in a hidden browser and photographs it from fixed places. Nothing in the repository changes. It blocks pointer lock, so it is safe on a computer somebody is using.

```
S=.claude/skills/visual-design-and-quality/scripts/look.mjs
node $S --list                                              # subjects and their views
node $S destroyer                                           # in the sea, four angles
node $S destroyer --plain --angles bow34,stern34,under,top,front,rear   # shape, gaps, underside
node $S destroyer --at "0,8,-55,10;0,25,-15,12" --time day,night        # close-ups of parts
node $S destroyer --ref origin/main --out /tmp/before       # the version before
node $S destroyer --vs /tmp/before                          # pairs, before beside after
node $S jet --view 1 --frames 12 --step 0.1 --angles stern34            # motion
node $S cargo --with '{"ht":[[4,12,-20,6,1]],"fv":1}' --settle 8        # damaged
node $S sub --with '{"y":-120}'                             # deeper
node $S --fight carrierfight --times 14,30,50               # a real battle
```

- It writes to the temp folder (or `--out`): single pictures, `sheet.jpg`, `stats.json`. **Open `sheet.jpg`, then the single pictures that matter at full size.** Small sheets hide exactly the faults the owner finds.
- Loading takes 10 to 20 seconds with a graphics card and 2 to 3 minutes without, plus some seconds for each picture. Put angles, times and places into one run instead of starting it again and again; every angle is taken for every place and time, so choose few.
- The camera stays above water for ships and aircraft, so photograph a propeller or keel with `--plain`. A close-up from a bad side can end up inside a neighbouring part: take another angle.
- `--ref` before and after must use the same angles, places and size.
- Anything the options can't do (menus, HUD, a certain moment of a match): `--script file.mjs` gets `page`, `shoot` and `step`; `window.game` and `window.bench` are there.
- New things become photographable once they are in `src/view/showcase.js`, which the guide needs anyway.
- If no browser can be started, say so in the result. Do not claim to have looked.
- Do not write another capture script. If this one lacks something, extend it.

## Views: choose those that apply
Only for what is new or changed. Views of parts that already passed and were not touched need no repeating.
| Kind | At least |
|---|---|
| Living thing | `--shots shape` first; then face from straight ahead, above, below and the side; joints bent; skin in slanting light; moving |
| Model | bow34, stern34, side, top, underside (`--plain`), close-ups of each changed part, normal game distance, far, night |
| Material | close, normal, far; low sun; wet or under water if it goes there |
| Light | day, sunset, night, dusk; over deck, sea and under water; with a blast near |
| Water | above, low, half under, under; still, slow, fast, turning |
| Effect | strip from before to the end; near and far; day and night; above and below water; several at once |
| Motion | strip or clip of start, middle, end, and an interruption |
| Damage | whole, light, heavy, destroyed; day and night |
| Shared code | the same view of every other thing that uses it |

Also once on Low for anything with quality levels, and once in a real battle.

## Bug list
Go through it with the pictures open. Name what you saw, not "fine".

**Real or not**: too round or inflated; a part that looks attached; an expression nobody meant; eyes like beads; copies at equal steps; surfaces like plastic, rubber or clay; edges without definition; detail the old version had and this one has not.
**Shape**: floating or detached parts; clipping, also at the ends of movement; gaps, holes, missing faces, faces inside out; z-fighting; stray corners (long spikes, often only in the far version); wrong size beside a person; bare or blocky parts; empty interiors.
**Surface**: stretched, smeared, blurry or repeating textures; seams; one flat colour; white or untextured parts; wrong material; plastic shine; normals that make light or dark lines.
**Light**: no contact shadow; light through walls; too bright, too black; parts that glow or go dark at dusk; reflections that do not match; a lamp without a source.
**Transparency**: wrong order in front of or behind sea, glass and smoke; hard edge at a surface; card edges; inner walls showing through flames; square blocks.
**Motion**: jitter, steps, snapping; wrong pivot; effect before contact; pops; effects left behind or carried along wrongly; visible loop; camera jumps.
**States**: leftovers after damage; lamps, crew or fires on parts that are gone; low, medium and high look alike in design; detail levels jump.
**Match**: guest sees something else; somebody who joins late misses lasting things; freeze at first use; shader programs rise in play; console errors.
**Neighbours**: the usual afternoon, and other things that share the code, look as before.

## The independent reviewer
`.claude/agents/visual-reviewer.md`. Give it: what was asked in the owner's words, photographs and other reference paths, before and after folders, strips or clips, the subject's name in `look.mjs` and its id in the viewer, and which guides apply. Not your own opinion. It returns a ranked list. Fix or answer each point, then photograph those places again. Once, and only for the reasons in section 4 of SKILL.md. Afterwards check the corrected places yourself.
