# Character diversity

How the detailed crew becomes many different people. **The owner approved this architecture on 30 December 2026, reviewed the trial, refused its third face and commissioned the full first set in one pass. That set is made, and the owner approved its look on the same day. On 31 December the owner approved preparing it for release, and on 1 January 2027 publishing it once the comparison below was acceptable.** These are the only crews; nothing of those before is fetched any more.

## The release: against main with both performance updates (1 January 2027)

Main 67697cf (#156 and #157) and this, twelve runs each in turns, owner's computer (Ryzen 7 9800X3D, RTX 5070 Ti), 3440 x 1440, high. Frames a second: average (slowest 1% / slowest 0.1%), the middle run of each:

| Scene | Main | With these crews |
|---|---|---|
| Standard match | 439 (266 / 221) | 440 (273 / 225) |
| Three destroyers and four cargo ships close by | 292 (224 / 190) | 272 (209 / 178) |
| Carrier and its group from the air | 170 (118 / 80) | 161 (93 / 75) |
| On the flight deck, eye level | 199 (133 / 82) | 185 (144 / 127) |
| Aircraft leave a full deck | 223 (173 / 128) | 213 (167 / 156) |
| Largest fleet of the lobby | 144 (119 / 106) | 138 (104 / 80) |

| | Main | With these crews |
|---|---|---|
| Recorded frames over 16.67 ms, all runs together | 5 | 5 |
| Longest of them | 22 ms | 21 ms |
| Graphics memory after loading (budget 1,600 MB) | 1,440 MB | 1,511 MB |
| Most in play, after other matches (guide 1,700 MB) | 1,562 MB | 1,639 MB |
| Script memory, largest fleet | 597 MB | 656 MB |
| First visit until the menu (middle of 5) | 15.2 s | 17.2 s |
| Later visits until the menu (middle of 5) | 8.1 s | 8.9 s |

- **Correction:** 1,583 MB was given before as the most in play. That held for a session of carrier scenes only, and still does (1,584). With a standard match before them it is 1,639. Main grows by the same 55 MB; the crews add 77 in both.
- **Cargo ships:** the doubled draw calls came from one crew drawn as two groups. What is left costs about 0.25 ms a frame with three destroyers and four cargo ships close by.
- **Slow patch:** about a fifth of a second of frames of 10 to 14 ms, some 62 seconds after the browser was started, in 11 of 12 runs (main: 1 of 12). It falls into whatever is on the screen then, here the carrier from the air, and is why the slowest 1% is worse there. It did not come in six runs with the browser's own records switched on, so **the cause is still not known.**
- **Thirty minutes of battle after battle:** 258 frames a second in the first quarter, 262 in the last, memory level, no program built in play. Rounds of matches, carriers, weapons, blasts, maps and the guide leave nothing of the crews behind.
- **Exceptions:** draw calls on the flight deck (43 more than main) and the first download (48.6 MB), in `tools/perf/exceptions.json`, just above what was counted, until 2027-06-30. No budget and no check was changed.
- **Not measured:** weaker graphics cards.

## Getting ready for release: against the main of 31 December

Measured again after the performance work in main (f614c7b), same computer and settings. The crews before are main itself. Five runs each in turns; frames a second, in brackets the slowest 1%:

| Scene | Main | With these crews | Draw calls, main and now |
|---|---|---|---|
| On the flight deck, eye level | 211 (173) | 197 (156) | 531 and 575 |
| Carrier and its group from the air | 171 (126) | 166 (126) | 879 and 917 |
| Largest fleet of the lobby | 111 (92) | 109 (76) | 1,528 and 1,583 |

| | Main | With these crews |
|---|---|---|
| Graphics memory after loading (budget 1,600 MB) | 1,440 MB | 1,511 MB |
| Most in play | 1,505 MB | 1,582 MB |
| First visit until the menu (middle of 3) | 15.4 s | 17.1 s |
| Later visits (middle of 3) | 9.9 s | 10.0 s |
| Shader programs, before and after play | 201 | 206 |
| Fetched before the menu | 37.0 MB | 48.5 MB |

**With the revised carrier deck** (main d0851b6, taken in on 31 December), again five runs each in turns. The new deck work itself costs main frames as well, so only the two columns are to be compared:

| Scene | Main | With these crews | Draw calls, main and now |
|---|---|---|---|
| On the flight deck, eye level | 173 (128) | 161 (121) | 569 and 612 |
| Carrier and its group from the air | 151 (95) | 143 (97) | 831 and 873 |
| Largest fleet of the lobby | 117 (93) | 112 (84) | 1,339 and 1,394 |

Graphics memory after loading 1,440 and 1,511 MB, most in play 1,506 and 1,583. Programs 203 and 208, none new in play. The slow patch came in 1 of these 5 runs (none of 5 in main). Loading and the long run were not measured again after this merge.

- **Repaired with the revised deck:** the shadow outlines of aircraft stopped the game together with these crews (now with a test); drivers of tugs and carts sat between the two seats, in main too, and now sit at the wheel.
- **Name tapes and chest pockets** of overalls tore when an arm went up: the game keeps four bones for a point, and neighbours lost different ones (`few` in `tools/people/export.py`).
- **Names** (1 January 2027): 127 surnames, dealt by the match and the ship, so they are the same for every player, stay for the match, and nobody on a ship shares one. They show on the blue overalls; flight deck crews and the cargo ship's crew wear none.
- **Draw calls of small crews:** the crew of a cargo ship was drawn as two groups, covered and bare heads, each with all its materials. As one group, and without eyes and goggle glass beyond 75 m, a cargo ship takes 16 draw calls instead of 23 (11 with the crews before), each further one in the sea 24.7 instead of 36 (19.3).
- **The first download is over the guide of 45 MB** (48.5; the hard limit is 60).
- **Fewer draw calls:** a crew throws its shadow from the lightest shape only, and people outside the picture are no longer drawn, only their shadows. Before that the flight deck had 98 calls more than main, now 44. The pictures look the same. Still, the check of draw calls stops: it compares with a state approved before main itself had grown.
- **What a visitor fetches:** all of it comes while the game loads, the finest level too (4.0 MB). An earlier note here and in the pull request said that part is only fetched within 3 metres; that was wrong. It is only drawn there.
- **Twenty minutes of battle after battle:** 241 frames a second in the first quarter, 253 in the last; memory level. Eight rounds each of matches, carriers, weapons, blasts, maps and the guide: nothing of the crews stays behind. One small shape a round stays when weapons are fired, in main as well.
- **The slow patch in the largest fleet is still there:** 4 of 20 runs, about 0.4 seconds at 12 to 16 ms a frame, always some 63 seconds after the browser was started, with the carrier scenes before it. Main has shorter ones in 3 of 20 runs. That is why the slowest 1% is worse in the largest fleet. The game asks for nothing more in that moment (same draw calls, no memory clean-up, no new programs), yet the processor and the graphics card both take longer. **The cause is not known.**
- **Repaired on the way:** unpainted black spots on the tool bag; open hands round the light wands.

## Result of the full set

Ten faces (six men, four women), any two of one sex mixed for more, slim to heavy with the face to match, six skin tones, three ages, ten ways to wear the hair (thinning and shaved among them), beards on merchant ships and moustaches in the Navy, 1.55 to 1.92 m, a posture and a walk of their own. One in five is a woman on naval ships, one in ten on cargo ships.

- **The third face** had too long and thin a chin because its shape was authored that way (a long head and a higher chin on top of each other, and cheeks pinched in), not because of the mixing. Chin 62 mm before, 51 now; face 139 before, 129 now. Five of its sizes lay outside the range of real heads, now none does. The standard that came out of it: "Faces that differ, and are still faces" in `references/organic.md` of the visual skill.
- **Who is who** follows from the number of the match (`who` in the snapshots, sent once), the ship and the place on it (`crewcast.js`). The rules of the game know nothing of it. A test takes the number the whole way from the rules through the line to the picture, for two players, a late one and a spectator. It is there because the number once never arrived: another list had the same short name.

Measured earlier on 31 December 2026 (main 7e1897d) on the owner's computer (RTX 5070 Ti, 3440 x 1440, high), five runs each in turns. Frames a second, in brackets the slowest 1% and the slowest 0.1%:

| Scene | Today's crews | New crews | Processor and graphics card, a frame |
|---|---|---|---|
| On the flight deck, eye level | 221 (173, 103) | 200 (160, 102) | +0.44 ms, +0.50 ms |
| Carrier and its group from the air | 161 (123, 99) | 155 (119, 99) | +0.21 ms, +0.19 ms |
| Largest fleet of the lobby | 101 (87, 79) | 98 (86, 80) | +0.33 ms, +0.36 ms |

No frame of these 30 runs took longer than 16.67 ms; the longest took 13.4 (today's crews) and 13.0 (new). Earlier figures in this file and in pull request 130 (229, 166, 102 and 63 frames a second) were taken at 1920 x 1080 by mistake.

| | Today's crews | New crews | New crews without packing |
|---|---|---|---|
| Graphics memory after loading (budget 1,600 MB) | 1,438 MB | 1,517 MB | 1,688 MB |
| Most in the largest fleet | 1,497 MB | 1,582 MB | not measured again |
| First visit until the menu (middle of 3) | 15.5 s | 17.5 s | 16.6 s |
| Later visits (middle of 3) | 8.3 s | 9.2 s | 9.1 to 11.3 s |
| Shader programs, before and after play | 204 | 209 | 209 |

- **Pictures packed on the card** (`src/view/squeeze.js`): the files stay the same, and while the game loads the graphics card turns them into BC7 and BC5, a quarter of the size. Day, night, face, hair, cloth, metal and women were compared side by side with the originals: no difference to be seen (PSNR 49 to 59 dB in portraits). Where a card can't read these formats, the pictures stay as they are and hold about 170 MB more. `?unpacked` in a developers' build switches it off, to compare.
- **Files:** 47.9 MB for everything in the repository (limit 48), 35.9 without the detailed crew. The crew itself: 4.1 MB for the finest level, 2.7 for the others, 2.6 for all shapes.
- **The slow patch in the largest fleet:** a third of a second at 14 to 21 ms a frame, some ten seconds into the scene. It came in 4 of 12 runs with the new crews in one series at 3440 x 1440 and in 2 of 2 runs with a log of the compiler, only when two other scenes had run before in the same browser; in none of 6 with today's crews. After main was taken in and people out of sight were given less work it came in none of 5, and in none of 5 with today's. **The cause is not known**, and five even runs are too few to call it repaired: at the earlier rate, five even runs in a row happen by chance about one time in eight. Ruled out: large memory clean-ups, shader programs, more draw calls, code the browser throws away and compiles again. In 17 runs with a trace it never came. It is not one of the slow frames of the performance audit: those belong to the fullest match, are single frames, and have known causes (a dented submarine that worked out its skin again with every message, an icon that blinks for the first time, a ship that is wrecked).
- **Checked on 31 December 2026:** all 26 roles looked at; 66, 162 and 324 people on 6, 15 and 30 ships come and go four times: everybody drawn, 209 programs from start to end, no growth; eight matches in a row leave nothing behind; a hosted match with a guest and a latecomer (all three got the same match number, which decides who is who); all steps of the browser test with the new crews; the graphics card taken away and given back (the crews come back; the whole game stays too dark afterwards, with today's crews as well: the surrounding light is not made again).
- **Not measured:** weaker computers. How to: `tools/people/README.md`, "Measuring on other computers".

**Before it goes live:** the owner's release. Done on 31 December 2026: the allowances for triangles are confirmed by the owner (444,000 and 199,000 for the whole shared files), the credit for the recorded movement stands in the guide of the game, and the things in hand have small files of their own. A weaker computer has not been measured.

**Small and known, left for later by the owner's decision** (most of all for first person inside submarines, where people are seen from close by for long): somewhat expressionless faces and eyes; mouths at rest that are alike; small places where equipment runs into clothes; hands sit a little below the rim of the destroyer's valve wheel; beards and short curls look slightly speckled from very close; freckles and pores are one picture shared by all; a tiny notch in one trouser hem at the heel.

## Result of the trial

Three faces, a slim and a heavy build, three skin tones, heights from 1.66 to 1.92 m, all on the one approved mesh, skeleton, wardrobe and set of materials. How to look and how to add one: `tools/people/README.md`, "Different people".

| | Expected | Measured (RTX 5070 Ti, 1920 x 1080, high) |
|---|---|---|
| Graphics memory, 2 more faces and 1 more build | 6 MB | 5 MB |
| Each further face / build | 0.7 / 5 MB | 0.9 / 3.3 MB |
| Download, the same shapes | 0.7 MB | 2.0 MB |
| 40 different people close by, against 40 equal ones | +0.15 to 0.25 ms | +0.04 ms graphics card, +0.02 ms processor (close to what one run differs from the next) |
| 40 people 60 m away | +0.02 ms | nothing measurable |
| Draw calls, materials, shader programs | +3 to 8 / 0 / at most 2 | 0 / 0 / 0 |

- **Works:** the faces are told apart in grey and bald, and under helmet and goggles. Clothes, belts, pouches, chin straps, goggles and headsets follow every face and build in all movements; lids close, the mouth opens, feet stay on the deck.
- **Expressions later:** smile, sadness, surprise and strain were laid on all three faces in clay (`t_looks.py`). The mesh carries them. The corners of the mouth and the lids would need shapes of their own.
- **One skin picture for everybody:** the three men share freckles, pores and stubble. It does not show at the distances of the game, but in a portrait.
- **The heavy build has the same face:** a fuller face belongs to the heavy build in the full set.
- **Sunset and night were judged in the open.** Under the lamps of a real deck it was one lamp in the viewer.
- **Not measured:** weaker computers.

**Projected for the whole first set** (projection, not measurement): nine more faces 8 MB, four builds 13 MB, ages 11, masks 5, hair 10, reserve 5: **about 52 MB**, inside the 60 MB the owner provisionally approved (90 MB needs a review). Download about 9 MB instead of the 5 MB estimated below, because shapes pack less well than assumed.

The rest of this page is the plan as it was approved, with its estimates of that time.

Numbers carry one of three marks:

- **Measured:** timed or counted in this game, on the owner's computer (RTX 5070 Ti, 3440 x 1440, high) where it is about time.
- **Estimate:** worked out from measured sizes. The sum is given, so that it can be checked.
- **Unknown:** needs a trial.

## In short

**Recommended: one body plan, many shapes laid over it.** All people keep the same mesh, skeleton, movements, clothes and materials. What makes somebody a person is a short list of numbers, worked out from a seed: which face, which build, skin, age, hair, bearing. The graphics card bends the shared mesh accordingly while drawing. The shapes themselves are made and approved in Blender beforehand, not invented while the game runs.

- **First set:** 10 faces (6 men, 4 women), 2 builds each way from today's body for men and women, 10 hairstyles, 3 ages, 6 skin tones, 5 hair colours.
- **Cost:** about 60 MB of graphics memory and 5 MB of download once, for any number of people. No new draw calls apart from hair, no new materials. (Estimates.)
- **Network:** nothing for each person. One number for the whole match.
- **First step:** a small trial of 3 faces and 2 builds in the model viewer, to prove the look and the fit of the clothes before the rest is paid for.

## What it should look like

1. Eight people standing together at eye level read as eight individuals, also in the same uniform and helmet.
2. The difference is in the bones of the face, the build and the bearing. Colour alone doesn't count.
3. Everybody is as good as the approved man, from the same distance.
4. Everybody is believable for the job: adults of about 19 to 55, fit enough for work on deck. No caricatures, no beauty contest.
5. The same person stays the same person: near and far, in every task, for every player.
6. No real person is copied, neither from photographs nor scans.

What the eye uses at each distance decides where the work goes:

| Distance | What tells people apart | What doesn't |
|---|---|---|
| Under 3 m | face, ears, skin, age, brows, hair, hands | |
| 3 to 10 m | shape of head and jaw, skin tone, hair, build, facial hair | pores, freckles |
| 10 to 35 m | height, shoulders, belly, stance, gait, skin tone | features of the face |
| Beyond 35 m | height, colour of the uniform, being out of step | everything else |

On a flight deck helmet, ear protection and goggles hide forehead, hair and ears. What remains is the **middle and lower face, the neck, the build and the way of moving**. That is why builds and movement are worth as much here as faces, and hairstyles less than one would think.

## What is there today

All **counted or measured**:

- One man. Everybody shares his shape; their size differs by up to 4%.
- Points at the four levels of detail: 268,195, 95,362, 35,701 and 14,239, together 413,497. Of the finest level 36,671 are skin (head, neck, hands, forearms).
- 34 pieces of clothing and equipment, switched on and off for each person by one number. Clothing colours are numbers too.
- Everybody's joints and colours lie in one shared picture: 240 places for each person, of which 199 are used. **41 places (164 numbers) are free**, which is more than a whole identity needs.
- People of one crew are drawn together: one draw call for each material and level, however many they are.
- Forty people cost about 1.4 ms in all.

This is a good starting position. The shader already reads a line of numbers for each person, so further numbers cost no new system.

## The ways to do it

| Way | For | Against | Speed and memory |
|---|---|---|---|
| **A separate model for each person** | full freedom | clothing, fit and faults multiplied by the number of people | about 8 MB of shape for each body and up to 21 MB for each large picture; draw calls multiply. Not for a crowd |
| **Several heads as separate meshes** on one body | simple, heads may differ freely | a seam at the neck; each head needs its own levels, lids, lips and helmet fit; one more draw call for each head, level and crew | 10 heads: up to 10 times the skin draw calls |
| **Shapes over one shared mesh** (morph targets, blendshapes) | one skin layout, one set of lids, lips and expressions; can be mixed; survives all levels | the mesh must suit all faces; mixing at will makes average or strange faces | 0.5 to 0.7 MB for each face; some reading for each point |
| **Sliders at random** (parameters for nose, jaw and so on) | endless combinations | most random faces look wrong; can't be approved one by one | as above |
| **Pictures and colours only** | cheap | clones with different paint; the owner has ruled it out as the main way | 5 to 21 MB for each picture |
| **Baked people** (finished combinations saved as files) | nothing to work out in play | download and memory grow with each person | as with separate models |
| **Putting people together while loading** | small download | builds meshes and pictures during loading, one copy for each person | seconds of loading, much memory |
| **Shape of the skeleton** (longer or shorter bones) | height and limbs almost for free | feet and hands must find their contacts again | a few microseconds for each person |

Three building blocks of three.js were looked at. `InstancedMesh` can give each copy its own [morph weights](https://threejs.org/docs/pages/InstancedMesh.html), but it knows nothing of our joint picture and would keep a second one for each crew. `BatchedMesh` saves draw calls between different meshes, but nothing in its documentation covers skinned people. Our own shader reads per-person numbers already. So: **our own, small addition to the existing shader**, the same technique without the detour.

### Recommended: a mix

| Part | How | Why this one |
|---|---|---|
| Faces | whole faces shaped and approved in Blender, stored as displacements of the shared mesh | every face has been looked at |
| More faces from these | a second face mixed in at up to 35%, and separately for three regions: nose, mouth and jaw, brow and eyes. Only between faces of the same sex; only pairs that passed a check sheet | many more people without strange ones |
| Uneven sides | a small amount for each face, part of the shape | a perfectly even face looks artificial |
| Height, legs, arms, shoulders, neck, hands | lengths of the bones | clothes and equipment follow by themselves |
| Weight and muscle | two body shapes for **all** pieces: skin, clothes and equipment | clothes keep their layers, because everything moves together |
| Women | a body shape of their own for skin and all clothes, with their own faces, on the same mesh and skeleton | see below |
| Skin | tone and undertone as numbers; age, freckles and stubble as masks | hands, neck, ears and face always match |
| Hair | separate pieces, as the clothes are | fits what is there |
| Movement | numbers for pace, stance and gaze over the shared movements | no new recordings |

It suits this game because the crew is a crowd in uniform: many people, few outfits, shared movements. That is exactly where shared meshes with numbers win. Separate heads would be the better choice for a story with a dozen speaking characters. If that ever comes, such a person can still get a head of their own on the same skeleton.

## Each part

### Faces

- The faces differ in: width and length of the skull below the helmet line, forehead, cheekbones, jaw, chin, nose (bridge, length, width, tip), eyes (size, spacing, tilt, lid), brows, lips, ears, fullness.
- **The helmet zone stays fixed.** Above the line of the helmet and under the ear cups all faces share one shape, apart from the size of the whole head (±3%, and headgear grows with it). Otherwise every helmet would need fitting to every face.
- Lids, lips, teeth and eyes follow each face. The eye is a hard ball: its centre and size are stored for each face and moved as a joint.
- Source: shapes of our own, starting with the face steps in `tools/people/refine.py`. The shapes of [MakeHuman and MPFB](https://static.makehumancommunity.org/about/license.html) can help as raw material; its project places them under CC0. Before the first use the current licence text gets checked and entered in `CREDITS.md`.

### Skin and age

- **Tone:** two numbers, depth and undertone, spread over the range found on real crews. Palms, lips and the rims of the eyes darken less than the rest, through a mask. Today's picture is of light skin with shading in it. It first has to be split into evenly lit colour and detail. **Whether one picture then carries the darkest tones well is unknown.** If not, a second base picture is added (21 MB, or 5 MB at half the size).
- **Three ages:** about 20, 35 and 50. A picture of wrinkles and pores for the older two, faded in by a number, together with a slightly fuller or leaner shape and grey in the hair.
- **Small things:** freckles, moles, reddened nose and ears, sunburn, from one shared mask that is shifted for each person.
- Everything applies to face, neck, ears, arms and hands at once, because all of them share one material.

### Hair and facial hair

First set, ten styles: shaved, buzz cut, short crop (today's), side parting, receding, tight curls; and for women short, low bun, braided bun, gathered at the nape.

- Each style has a version for wearing under headgear: only what shows below the rim. Today's crew has this already (`hair` and `hair_low`).
- Far away three simple shells replace all styles.
- Facial hair: clean, stubble, moustache. Beards for the cargo crew only.
- The US Navy [generally requires clean-shaven faces and allows moustaches](https://news.usni.org/2026/07/09/new-navy-policy-limits-medical-shaving-waivers-to-one-year), and [buns must sit so that headgear fits](https://www.mynavyhr.navy.mil/References/US-Navy-Uniforms/Uniform-Regulations/Chapter-2/2201-Personal-Appearance/). The exact rules get looked up when this is built.
- **The catch:** hair is the most expensive piece today, 51,019 triangles at the finest level with brows and lashes. All pieces that one crew uses are in one list, and pieces that somebody doesn't wear still pass through the graphics card. Ten full styles in that list would cost more than everything else in this proposal. So each hairstyle is a drawing of its own, at the two nearest levels only, and under 15,000 triangles.

### Bodies

| | Men | Women |
|---|---|---|
| Height in the game | 1.65 to 1.92 m | 1.55 to 1.80 m |
| Bones | shoulders ±6%, legs ±4%, arms ±4%, neck ±8%, hands ±6% | the same |
| Shapes | leaner to heavier, lighter to stronger | the same |

The ranges are a first guess. They get checked against the measurements of the [ANSUR II survey](https://www.openlab.psu.edu/ansur2/), a public set of 4,082 men and 1,986 women in the US Army.

How the rest keeps fitting:

- **Clothing.** Each point of the clothes takes the shape change of the skin beneath it, worked out once in Blender. Layers keep their distance, so a vest stays above the jersey. Corners of the range (heaviest, leanest, strongest, tallest, smallest) are checked with all 26 outfits.
- **Hard things** (radio, buckles, helmet, magazines) move and turn as a whole, never bend. The rule exists already (`stiff` in `workwear.py`).
- **Ground contact.** Feet are planted by the leg solver that exists already. Stride and walking speed follow the length of the legs, or feet slide.
- **Hands on things.** Free gestures need nothing. Hands on the ship (valve wheel, rail, tool on a surface) need the arm to reach a point: a small solver for two bones, as the legs have. Until it exists, those few jobs get people of medium height.
- **Things in the hand** follow the hand joint and need no change.
- **Seats and vehicles.** The seat height is a contact as well; the tractor driver gets medium height at first.

### Women

Three ways were compared: a separate woman model (doubles clothing, repairs and memory), today's body with other proportions only (looks like a man with a different head), and a woman's shape over the same mesh.

**The last is recommended.** The woman's body is modelled properly: pelvis, rib cage, shoulders, waist, bust, neck, jaw, hands. It is then transferred to the shared mesh, and the main garments (jersey, overall, trousers, vest) are draped on it afresh, with the same number of points. The result is saved as one more shape. The skeleton keeps its names, so all movements work. Women get their own lengths of bones, a slightly narrower stance and a little less shoulder swing.

**Risk:** if the draped garments differ too much for one mesh, single garments get a second mesh of their own. That costs about 1 MB for a garment, not a new system.

In work clothes the difference should be believable, not stressed. One in five of a crew is a starting figure for the owner to decide.

### Behaviour

Cheap, and very effective against clones. Today start times and tempo differ a little already. Added for each person:

- pace ±6%, with the stride that fits it
- stance: weight on one leg, feet wider or closer, shoulders forward or back, head carried higher or lower (small turns of joints, on top of every movement)
- which resting movement is preferred, how often weight shifts
- how often they blink and look around, and who looks towards a passing jet, a helicopter or a neighbour
- a short delay of 0 to 0.4 s before following a signal

Coordinated work (the launch signal, a rope team) can switch the delay off.

## Who is who: identity and multiplayer

**One rule: a person is worked out, not sent.**

```
person = hash(number of the match, id of the ship, place in the crew list)
```

- The **ship id** is the same for all players and already part of every snapshot.
- The **place in the crew list** is fixed for each ship.
- The **number of the match** is new: one random number, sent once with the first whole snapshot. Without it every match would have the same crews. It must be drawn for this purpose only, so that it tells nothing about hidden things in the match. A single number, under 20 bytes for each player who joins, then nothing.

From this follows what was asked for:

| Demand | How it is met |
|---|---|
| Same person for all players | same three numbers, same calculation, whole numbers only for the hash |
| Joining later | the number comes with the first snapshot |
| Same at every distance | the identity lies in the person's line of numbers, which all levels read |
| Same in every task | the task never enters the calculation, the outfit only decides what is worn over it |
| Ship out of sight and back | worked out again, with the same result |

**An honest limit.** Today each player's computer moves the crews by itself, with its own chance. All players would see the same people on a ship, but not at the same spot at the same moment. For background crews nobody notices. **Before players walk among them, the crew's movements have to come from the host or from a shared seed as well.** That is a separate piece of work.

**No twins side by side.** Pure chance puts the same face next to itself quite often: with 10 faces and 8 people, in 98 of 100 cases at least two share one. So faces are dealt like cards: each crew shuffles the faces with its seed and hands them out in turn, and the next round is mixed differently (second face, age, skin, hair). Those who work as a team have neighbouring numbers in the list, so they always differ.

A **version number** belongs to the table of faces. Adding a face changes who everybody is, which is fine between matches, and all players of a match have the same version of the game anyway.

## How many different people

First set: 10 faces.

- Faces alone, with the second one mixed in: men 6 × 5 pairs, women 4 × 3 pairs, together 42 mixtures, plus the 10 pure ones: **52 faces**, if all pairs pass.
- With 3 ages, 6 skin tones and 5 builds: **4,680 combinations** before hair and height.

On paper it is thousands. **What counts is how many a person tells apart at a glance: I expect 30 to 40 at conversation distance** (estimate; checked in phase 2 by looking at 40 at once). That is enough for one flight deck. In a large fleet of 180, repeats exist but stand on other ships.

More faces are the best investment later: each one adds a real person for about 0.6 MB.

## What it costs

### Memory and download, once for any number of people

| Item | Sum | Graphics memory | Download |
|---|---|---|---|
| 10 faces | about 60,000 points of the head at all levels × 12 bytes × 10 | 7 MB | 1.5 MB |
| 4 body shapes (heavier, stronger, woman, woman heavier) | 413,497 points × 12 bytes × 4 | 20 MB | 1.5 MB |
| Skin: two ages for the face, 1024 each | 2 × 5.3 MB | 11 MB | 0.4 MB |
| Skin: masks for tone, freckles, stubble, 1024 | 5.3 MB | 5 MB | 0.2 MB |
| 9 more hairstyles | about 20,000 points × 9 × 40 bytes, one shared picture | 10 MB | 1.2 MB |
| Reserve: second base picture for skin, 1024 | 5.3 MB | 5 MB | 0.2 MB |
| **Together** | | **about 60 MB** | **about 5 MB** |

All estimates; the true figure may lie between 45 and 90 MB. For comparison, the detailed crew itself takes about 200 MB. Compressed pictures (KTX2) would save more than diversity costs. They belong to the later optimisation phase.

### In each picture

Measured so far, for the crew without diversity, **compared with today's crews**:

| People | Close (3 to 10 m) | Middle, on a deck | Far, whole fleets |
|---|---|---|---|
| 40 | +0.60 ms graphics card, +0.18 ms processor | | +0.07 ms at 60 m |
| 74 to 88 (usual match, on the flight deck) | | +0.35 ms | +0.18 ms |
| 170 to 184 (largest fleet) | | | +0.12 ms |
| 340 to 368 (twice that) | | | +0.34 ms |

What diversity adds on top, **all estimates**, on the same computer:

| People | Close | Middle | Far | Draw calls | Triangles |
|---|---|---|---|---|---|
| 1 | under 0.02 ms | under 0.01 ms | nothing | +1 | about the same |
| 8 | 0.05 ms | 0.02 ms | under 0.01 ms | +2 to 4 | about the same |
| 40 | 0.15 to 0.25 ms | 0.08 ms | 0.02 ms | +3 to 8 | ±5% |
| 80 | 0.3 to 0.5 ms, rarely all close | 0.15 ms | 0.04 ms | +3 to 8 for each crew nearby | ±5% |
| about 180 | can't happen on one deck | 0.2 ms | 0.08 ms | +5 to 15 | ±3% |
| about 360 | can't happen on one deck | | 0.15 ms | +5 to 15 | ±3% |

Where this comes from: each point of the skin reads up to four further values (two faces, build, sex), a point of the clothes up to two. Forty people cost about 1.4 ms today, much of it in the points, and the reading adds 10 to 20% of that. **At the two far levels faces are left out**: only build and height remain.

| Further | |
|---|---|
| New materials | none; hair, skin and clothes stay |
| New shader programs | none planned: today's get longer. At most 2 |
| Loading | 0.2 to 0.4 s more on a first visit, mostly download (estimate) |
| Making a person | working out the numbers takes a few microseconds, once, when the ship appears. No meshes or pictures are built in play |

**Unknown:** everything on a weaker graphics card. Graphics cards built into processors read such data more slowly, and there the share may be higher. It has to be measured before the first set is fixed.

### Larger numbers later

- **More people:** the far level (12,687 triangles) becomes the limit first. A fifth level of 1,500 triangles would carry crowds beyond 500. Not needed now.
- **More detail:** a person for conversations in first person can load a finer head and larger pictures when needed, with the same skeleton and identity.
- **Lower settings:** the switches exist (`DETAIL`). Diversity adds two: leave out the second face, leave out age.

## Room for later

What the plans for later need from today's decisions:

| Later | What it needs from this system |
|---|---|
| Interiors in first person | finest level near; one identity everywhere |
| Walking on moving vessels | people live in the ship's own directions already |
| Several players in one submarine, stations | the crew's movements shared between players (see above) |
| Playable people | the same skeleton and movements; a chosen identity instead of a calculated one |
| Officers, enlisted, pilots, helicopter crews, special operations, boarding teams | new clothes, not new bodies |
| Physical controls | hands that reach a point; contact points on the objects |
| Expressions and speech | face shapes that can be added to any face |
| Better hand and foot placement | bone lengths for each person, known to the code |

**To decide early, because changing it later means rebuilding:**

1. **The mesh of the head is final before the first face is made.** Every face, expression and age hangs on the order of its points. It should get enough points around eyes and mouth for speech *now*. A check with six expressions belongs to phase 1.
2. **One skeleton with fixed names for everybody.** New joints may be added at the end, none removed.
3. **The identity is a number that the look is calculated from**, with fields for face, build, skin, hair and bearing. No code asks for "crew member 3".
4. **The body and the clothes take the same shapes.** A new garment is only finished when it has them.
5. **Contact points** (hand on wheel, foot on pedal) belong to the object, not to the movement.

**Needed today:** points 1 to 4. **Can wait:** expressions, reaching hands beyond the few jobs above, eyes that follow a player, single heroes with a head of their own, clothing with its own physics, shared movements of crews, compressed pictures, a fifth level.

## How a new person is made

1. **Reference:** measurements and several photographs for the type, never one person's likeness.
2. **Shape** in Blender: a script per face, like today's `FACES`, so that everything can be built again.
3. **Automatic checks:** lids close, lips meet, teeth stay inside, helmet, ear cups, goggles and straps sit, nothing flips; proportions within the range of real heads.
4. **Look once** on one sheet: front, side, three-quarter; bare, with cap, with helmet; smooth light and sun; beside the approved man.
5. **Correct once**, then into the table of faces.
6. **Check the mixtures** on one sheet with small pictures; bad pairs are struck off a list.

A new garment gets its shapes by the same script as the others and is checked at the corners of the range. After the first faces, I expect a further face to take a fraction of the work of the first. The first woman and her clothes are the largest single item.

## Risks

| Risk | How likely | What helps |
|---|---|---|
| Clothes cut into each other on heavy or lean bodies | high, in places | shape changes taken from the skin; corners checked with all outfits; narrower range where needed |
| Faces look like relatives of one man | medium | whole faces shaped by hand, large differences first, a check with 10 side by side in grey without colour |
| Women look like altered men | medium | own body and faces, judged by themselves before any clothing |
| Dark skin looks grey or flat | medium | evenly lit colour first, shine and lips checked by day, at sunset and under lamps |
| Hair costs too much | medium | limit of 15,000 triangles, a drawing of its own, three shells far away |
| Weaker graphics cards suffer | unknown | measure in phase 1, with the switches for lower settings |
| The work grows without end | medium | fixed first set, stop after each phase |

## Phases

Each phase ends with pictures, numbers and the owner's decision.

| Phase | What | Looks right when | Works when |
|---|---|---|---|
| **1. Trial** (viewer only) | head mesh made final; 3 clearly different men's faces, 2 builds, 3 skin tones, height by bone length; the numbers for each person; dressed in 4 outfits | 3 people beside each other in grey, without colour, are clearly 3 people; none below the approved man | clothes fit in all movements; cost of 40 people measured, also at lower settings; six expressions tried |
| **2. Men and behaviour** | 6 faces, mixtures, 3 ages, hair and facial hair, identity from seeds, dealing without twins, stance and pace | 40 on a flight deck by day and at night, no twins within 10 m, nobody in step | two browsers and a late joiner show the same people; same at all levels; memory comes back after a match |
| **3. Women** | body, 4 faces, hair, all outfits | judged alone first, then in the crew | all outfits and movements at the corners of the range |
| **4. Into the game** | the detailed crew replaces the old ones, with diversity | in play, at normal distances | full speed test, a weaker computer, long match, size of the download |

**The order is a choice.** The crew could also go live first, as clones, and become diverse afterwards. I recommend phases 1 and 2 before it goes live: the present crews are clones too, but in low detail, where it shows less. With faces this clear, equal ones would be the first thing players notice.

## Decisions for the owner

| Question | Recommendation |
|---|---|
| Is the mix (shared mesh, shapes, numbers) approved? | Yes |
| How large is the first set? | 10 faces, 10 hairstyles, 3 ages |
| What share of women? | About one in five on the naval ships, one in ten on the cargo ship |
| Go live before or after diversity? | After phase 2 |
| Up to how much graphics memory for diversity? | 90 MB, reviewed when a weaker computer has been measured |
| What next? | Phase 1 only, then decide again (decided since: phases 1 to 3 made, review before phase 4) |
