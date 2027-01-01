# How the people are made

From open source bodies and recorded movement to the files in `src/assets/people`. Every step is a script, so anything can be changed and built again. Sources and licences: `src/assets/people/CREDITS.md`.

**Needed:** Blender 5.3 (`BLENDER=<path>`, otherwise `../../../../tools/blender`), Node, and a folder for downloads and working files outside this repository (`PEOPLE_STORE=<path>`, otherwise `../../../../people`), with the sources of CREDITS.md under `downloads/`. No Python besides the one in Blender. Open downloaded .blend files without their scripts (`common.py` does).

## Steps
`bash run.sh <step>` runs one in Blender and saves `work/<step>.blend`, which can be opened and edited by hand.

| Step | Makes | Needs |
|---|---|---|
| `body` (with `skeleton`, `face`) | the bare man, his face, skeleton and weights | downloads |
| `register`, `skin` (with `hairline`, `lids`) | skin layout and pictures, painted stubble, weights of lids and lips | body |
| `hair` (with `hairline`), `eyes` | hair, brows, lashes, eyes | body, skin |
| `uniform shirt`, `uniform jersey`, `uniform trousers` | clothes grown from the body and draped | body |
| `gear`, `headgear` | vest, belt, radio, boots, gloves, tool; helmet, headset, goggles | uniform |
| `uniform overall`, `uniform slacks`, `uniform white`, `uniform silver` | overalls, straight trousers, the officer's shirt, firefighting trousers | body |
| `workwear` | what the other jobs wear: hard hat, cap, combat helmet, body armour, orange life jacket, reflective bands, chains, pouches, sunglasses, letters, rolled sleeves, the bosun's belt | uniform, gear |
| `paint cloth`, `paint gear`, `paint work 2048` | one picture for each group; all clothes of the other jobs share the third | uniform, gear, headgear, workwear |
| `bash all.sh` | export (with `refine`: shape of head, face, neck, laid over everything at once; `mouth`: teeth, gums, tongue), pictures, movements (`moves.mjs`), GLB with four levels (`pack.mjs`) | all of them |

After a change run that step, those that need it, and `all.sh`: vest changed: `gear`, `paint gear`, `all.sh`. Movement changed: `node moves.mjs && node pack.mjs`, five seconds. `skin` changed: also `hair`, then `all.sh`. `headgear` changed: also `paint gear`, or only the lens changes. Shape of the face: `FACES` and `UNEVEN` in `refine.py`, then `all.sh`; `run.sh t_measure` compares the head with the averages of real heads. `bash run.sh t_pv <name> "gear:vest,belt" x,y,z,radius,az,el` takes a quick clay picture without the game. `vestlines.py` holds the seams of the vest, which `gear` shapes and `paint` stitches.

## Looking at them
- Model: `look.mjs --model crewman` (viewer.md of the visual skill). `state=<movement>`, `set=set_:<n>` clothing, `set=helmet:0` or any other piece off, `set=test:<n>,much:0.8` bends one joint, `lod=0..3`, `at=x,y,z,radius`. Always ask for the finest level for close-ups.
- In the game: `node crews.mjs` (below).

## In the game's code
- `src/view/crewmotion.js`: bodies: `createBody` plays, blends and poses; breathing, blinking, gaze and a leaning deck are added on top; feet that stand stay where they are. `createActor` walks one through a plan. No three.js, so it is tested in Node (`test/crewman.test.js`).
- `src/view/crewman.js`: draws everybody with one drawing for each material and level. `DRESSED` lists who wears what; a new role is a line there. Clothing pieces and the three dye colours cost no new material.
- `src/view/crewrig.js`: reads skeleton, attachment points (`at_*`) and movements from the GLB.

- `src/view/crewbook.js`: the shared picture that holds everybody's joints. A ship reserves room for its crew (`places().room`) when it is made and gives it back when it is gone. There is no limit on the number of people besides the largest picture the graphics card takes (thousands).
- `src/view/crewjobs.js`: what ships use: `createPeople`, `outfit`, `loadPeople`, `peopleWarm`. It turns the places and tasks of a crew into people who are drawn.
- `DETAIL` in `crewman.js` is where a lower graphics setting would act: finest level, how far each level reaches, how often distant people move.

## The crews of the game
Since 31 December 2026 these people are the only ones in this branch: nothing of the crews before them is fetched any more, and `crewjobs.js` draws whoever `deckcrew.js`, `deckops.js`, `hangar.js` and `shipcrew.js` place. They are loaded under the loading screen and drawn once before the warm-up, so nothing is built in play. `?unpacked` in the address of a developers' build leaves their pictures as they are in the files.

- **What they hold** (binoculars, crank, roller, broom, chocks, bag, line, light wands): `src/view/crewheld.js` with `held.bin`, `held-color.webp` and `held-folds.webp` (105 KB). `node held.mjs` makes them out of the files of the crews before, which only git still has. A new thing in hand better comes from Blender: a shape and a place for each step of the movement.

- `node crews.mjs --out <dir> --fleet usual|most|double [--crews unpacked]` looks at whole fleets; `--acts ease,paint --frames 6 --side 1.1` films single movements; `--check 1` lets fleets come and go four times and reports people asked for and drawn, shader programs, shapes and memory. Nothing is timed.
- Times: `npm run perf -- render --only carrier-deck,carrier,fleet --with <a version from git>`; the same with `startup`. Always with `--size 3440x1440` on the owner's computer.
- The movements of the crews before (`firstmoves.js`, simple poses on a small skeleton) are carried over to this skeleton at the end of `moves.mjs`. A new movement there comes along by its name in that list; a test fails if one is missing.
- A new ship calls `createPeople(count)` and `dispose()`, nothing else.

**Checked on 2026-12-30:** usual (7 crews, 74 to 88 people), largest (16, 170 to 184) and double fleet (32, 340 to 368): everybody drawn, 209 programs from start to end, JavaScript memory back to 53 to 55 MB after each round.

Times on the owner's computer (Ryzen 7 9800X3D, RTX 5070 Ti, 3440 x 1440, high), four runs each in turns, frames a second and the slowest 1%:

| Scene | Today's crews | New crews | Per picture |
|---|---|---|---|
| On the flight deck, eye level | 219 (154) | 203 (158) | +0.35 ms |
| Carrier and its group from the air | 161 (116) | 156 (110) | +0.18 ms |
| Largest fleet of the lobby | 99 (83) | 98 (82) | +0.12 ms |
| Twice that fleet | 60 (47) | 59 (47) | +0.34 ms |

With all 26 outfits at once (same day, a later run, four runs each in turns, one browser at a time): flight deck 220 and 201, carrier from the air 162 and 156, largest fleet 100 and 97, twice that 61 and 60; 209 programs, none built in play, no stutters. The clothes of the other jobs cost 48 MB on the card (one shared set of pictures) and about 16 draw calls on the flight deck. First visit until the menu 15.4 s with today's crews and 16.2 s with these (one run each), later visits 8.9 and 9.3 s.

The two fleet scenes are seen from afar, where the people are small. No stutters in either. First visit until the menu 15.5 to 16.0 s, later visits 9.5 to 9.6 s. A weaker graphics card has not been measured.

After the refinement of the clothes (same day, two runs each in turns, **at 1920 x 1080**): flight deck 226 and 209, carrier from the air 167 and 161, largest fleet 100 and 100, twice that 62 and 61. First visit 15.3 and 16.0 s, later visits 8.7 and 9.0 s (three starts each).

**Memory on the graphics card** after loading, whole game: 1,438 MB with today's crews, 1,660 MB with these (+222; before the savings +241), 1,688 MB with all faces and builds. **Since 31 December the pictures are packed on the card while the game loads (`src/view/squeeze.js`): 1,517 MB (+79).** Newest times and memory: `docs/character-diversity.md`. Where it went before packing, once for any number of people: skin 48 MB, cloth 48, equipment 48, clothes of the other jobs 48 (each two pictures of 2048 and one of 1024), hair and eyes 4, shapes and triangle lists 26.
- Saved so far: equal triangle lists are made once and kept in 16 bits where that is enough; the skin's third picture stays at 1024 (no visible difference at a hand's breadth); large pictures are fetched at once instead of the small ones first when both would be needed.
- Looked at and left alone: the colour and relief of cloth and equipment at 1024 (they lose clearly more than the skin does, by the numbers about 37 dB against 42; not judged by eye).
- `squeeze.js` can pack other pictures of the game as well. It costs loading time (about a second more on the first visit) and no download. KTX2 files would save the loading time and cost download.

**Accepted costs:** beyond the guide for people in draw calls, triangles, memory and size. Each has an allowance of its own in `tools/perf/exceptions.json`, just above what was counted, with the allowance before, the reason and an end on 2027-06-30. When the crews go live, `npm run perf -- quick` compares them with today's for the first time: expect `carrier-deck/draws.mean` (about +100) to ask for a decision. Memory after loading stays inside its budget of 1,600 MB.

**Still to do before they replace anybody:** the owner's word; the credit for the recorded movement (CC BY, see CREDITS.md) where players can read it.

**Small things for later:** single lashes and brow hairs from a hand's breadth away; the vest is a little thick at the shoulder; hands on the valve wheel of the destroyer sit below its rim (the same with today's crew); knees slightly bent in some standing jobs; a dark nick of a few millimetres beside the zip at the bottom of the vest; hanging tensioners may touch the thigh when a plane captain kneels.

## Different people
Plan and results: `docs/character-diversity.md`. One mesh for everybody. `shapes.py` says for each point how far it goes for a face, a build or an age; `x_shape.py` works that out for every piece (several Blenders at once, called by `export.py`, kept as long as a piece stays the same); `pack.mjs` writes it to `crewshapes.bin` (8 bytes a point); `src/view/crewshape.js` reads it on the graphics card. Height, shoulders, arms and head are lengths of bones (`formedRig` in `crewmotion.js`), so they need no shape.

- `src/view/crewcast.js`: who is who. `personAt(match, ship, kind, place)` gives the same person to every player; shares of women, skin, hair and beards are tables there. No three.js, tested in Node.
- `src/view/crewpeople.js`: turns such a description into form, size, colours and hair (`personOf`). Haircuts and what of them shows under a hat: `STYLES`.
- `mannerOf` in `crewmotion.js`: bearing, stride, swing of the arms, timing, gaze, lids and mouth of one person.
- **Another face:** an entry in `FACES` of `shapes.py` (targets of MakeHuman and how much of each, place and tilt of the eyes, single corrections in `push`) and in `FACES` of `crewcast.js`. First `run.sh t_sizes <name>` (nothing may be out of range), then `run.sh t_faces <name>` in clay from three sides, then `all.sh`. The standard: "Faces that differ" in `references/organic.md` of the visual skill.
- **Another haircut, beard or bun:** `hairdo.py` (run by `hair`), a line in `STYLES` or `BEARDS`. Shaved, clipped and thinning heads need no piece; the shader shortens and thins the usual cut.
- **Another build:** an entry in `BUILDS`; `run.sh t_build` shows it dressed. Weight runs from -0.6 (slim) to 1 (heavy).
- **Look:** `look.mjs --model people --params "set=row:0,bare:1"`: `row` 0 the six men, 1 the four women, 3 and 4 skins, 5 and 6 ages, 7 and 8 builds, 10 heights, 11 and 12 hair, 13 beards, 16 and 17 mixed faces, 18 to 21 heavy and older, 22 a crew, 23, 24 and 25 whoever is dealt for carrier, destroyer and container ship; `from` and `number` pick (at most 9 at a time), `face`, `build`, `height`, `style` hold one thing for everybody, `each:1` gives each another outfit; `grey`, `set_`, `test`, `jaw`, `blink`, `state=busy`; `light=lamp` a deck lamp at night.
- What sits on the head stays where it is: the shapes leave the skull alone, and only the chin strap moves with the chin.
- Around the eyes everything moves as one piece, or lids no longer close on the ball.
- Hard pieces move whole (`HARD`); a belt gives way like the cloth under it.
- Each list of triangles starts at point 0 (`worn_` in `crewman.js`). Without it Direct3D counts points from the first one in use, and gloves and boots of everybody without a vest were torn.
- The skull of a face may only change under the helmet by what the helmet has room for; hair for each cut is grown on the first head and follows the shapes.
- Tool pouches hang on the hips, not on the thigh, or they float in a deep squat.
- Trouser hems get their folds taken out below 18 cm: folds of a few millimetres there look torn in the light levels.
- Movements lie in the file as compact blocks of our own (`extras.moves`), not as glTF animations: 1.4 MB less, read in `crewrig.js`.
- Small versions of the pictures for far levels are made while loading. There are no `-far` files any more.
- Hands before the eyes (binoculars) are placed from the eyes of that person, not from the clip: arms and heads differ (`raised` in `crewmotion.js`).
- Smooth the way of the points over our own skin, not over MakeHuman's: his coarse mesh left creases in the cheeks.

## A new person
Start from this one, not from a new body: who they are comes from `crewcast.js`; a line in `OUTFITS` (`src/view/crewwear.js`) with clothing and colours, and movements only where the role needs its own. Skeleton, weights, materials, detail levels, attachment points and tests stay shared.

## Who wears what
`src/view/crewwear.js` is the whole wardrobe: `OUTFITS` lists the pieces, colours and letters of each job, `CREWS` who is on which ship, `jobOf` which job somebody has whom a ship asks for. A job more is a line there and costs no picture, material or shader. `look.mjs --model crews --params "set=ship:0"` shows a crew in a row (0 carrier, 1 destroyer, 2 cargo; `from` and `number` pick some).

- Colours and letters of the flight deck follow the Navy's own table for flight decks and photographs of each job. Overalls, shirt, hard hat, cap and helmet for combat are shapes of their own, not colours of the jersey.
- The letters are one alphabet in the shared picture, set by the shader. New words need nothing painted.
- **Names:** `SURNAMES` in `crewcast.js`; `bash run.sh names` paints them into `names.webp` (with U.S. NAVY in the last place), `personAt` deals them so that nobody on a ship shares one, `dressed({ name })` takes the number. The tapes themselves are bare in the picture of the clothes; where they lie in it comes from `paint.py` (`tape.json`, then the GLB).
- A small crew is one group (`createPeople`), and eyes and glass are not drawn beyond 75 m: two groups of bare and covered heads had doubled the draw calls of a cargo ship.
- Small differences without a new shape: gloves have a colour of their own, `soil` puts grease (above 0) or paint (below 0) on overalls, `restOf` decides who wears goggles up: only those who work beside aircraft that stand still.
- **Other bodies:** clothes follow the shapes of `shapes.py`; pieces, colours, letters and jobs stay as they are. **Seen from one's own eyes:** sleeves, gloves and bare arms are pieces of their own, so an outfit without head and hat is a list with fewer names.

## A new piece of clothing or equipment
Build it in `gear.py` or `headgear.py` from the parts in `solid.py`, give it a paint of `PAINT_ORDER`, hang it on a bone or let it take the weights of the cloth under it, add it to `SETS` in `paint.py` and to the parts in `export.py`, then to `WEAR` and `DRESSED`.

## Mistakes already made
- Dirt painted on dyed cloth: a stain that takes the dye away shows bare grey cloth through it, which looked like worn grey patches on dark elbows. Dirt darkens the dye, it never replaces it.
- A sharp corner at the bent elbow comes from weights that change within a finger's breadth: even them out along the arm (`ease`), then round the tip (`blunt`).
- Cloth under a vest comes through when the arms go up, because the two don't bend alike. Well inside the vest it is pressed in deep, near the edges only a little, and the collar not at all.
- Hard things (radio, tensioners, buckles) get one weight for the whole piece (`stiff`), or they bend like rubber.
- Crumpled silver: a bright metal with fine wrinkles looks like glass or ice. Dull metal, few large dents, wrinkles faint.
- Reflective bands: cut them out of the garment itself, so that they fold with it. Laid on as rings of their own they float or sink.
- `all.sh` used to go on after a failed export and packed the old one. It stops now; read its last lines.
- Never cut only the fine or only the coarse mesh of a garment: the paint step pairs them. Set the length in `uniform.py`, before draping.
- A tucked garment is pressed in along its normals, so only faces that look outwards may move, and a collar stays out of it.
- Reflective bands sink into the cloth in motion: they take the weights of the body only, and `ONTOP` in `crewman.js` judges them 16 mm nearer.
- Straight trousers lift off the boot with the heel unless the cloth on the instep goes with the foot (`shins`).
- Far levels: `remade` suits plain cloth, and breaks straps into zigzags (life jacket) and pockets into dark patches (white shirt, middle distance).
- A face with its inside out shows black: `--shots tech` finds it.
- A stiff thing (zip, belt, waistband, lead) takes the pull of arms and thighs through copied weights: take those bones out (`still`, `keep`).
- Weights in the armpit need a hand's width of transition, or the cloth tears open when the arm goes forward.
- Levels of detail: open every one with `lod=<n>` after a change. Only the farthest may be thinned without regard to the pictures (`remade` in `pack.mjs`): nearer it shows torn patches. A sewn-on patch sinks into cloth thinned too far, so the vest keeps a larger share.
- Weights of lids found by distance alone leave the eye open: `lids.py` finds the rim with rays and measures along the skin.
- A closed lid that looks like a pasted patch: the skin hidden above the open eye was bunched up (`lids.py` now spreads it evenly) and still took light as if it faced down (`lidShade` in `crewman.js`). Look at `set=blink:1` and `blink:.5` from 0, 40 and 90 degrees after every change there.
- Short sides need three layers that overlap: tufts that get smaller, single hairs, painted stubble. One alone ends in a hard edge. `hairline.fade` drives all three.
- Thigh pockets belong to the trousers: `paint cloth` after `gear`.
- A deep inner edge (`rim`) gets jagged where it meets the cloth below unless its directions and weights are evened out (`even=`).
- A strap laid along the smooth line of the chin sinks into it: keep it 3 mm off, and give it the weights of the skin.
- Fingers round a tool: close each joint until it touches (`closeOn` in `moves.mjs`); angles by eye never fit.
- A recorded swinging foot skims the deck. `tidy` lifts it; without that it reads as sliding.
- Brows and lashes thinner than a pixel break into specks. The shader thickens them with distance and lets them fade into the painted brow.
- Folds drawn as lines of equal height look like worms; use plain noise, and put real folds in the mesh.
- Kneeling: the ball of the foot rests on the deck with bent toes, the knee joint is 6 cm above it. The tests check it.
- Bend every joint and look from behind, too: the waistband gaped only there.
- The bench replaces `performance.now`; take the real clock before it starts, or every frame lasts 16.67 ms.
- Elbows that seem to bend backwards: the recorded people stood with straighter arms than the body was modelled with, and copying their angles pressed the elbow past its rest. `moves.mjs` keeps the bend about the hinge (`HANG`, `carry`). Look at bare arms with `joints=1` after every change.
- A clear lens that is invisible from the front: its faces were wound inwards and culled. Draw it opaque once to tell this from a faint material. It mirrors every bend of its mesh, so its normals come from a smooth sheet, not from its triangles.
- Shells made with `dome` need their normals outwards, or the rims turn out like a crown.
- Foam against the face: where the face falls away, reach deeper too early rather than too late; a little inside the skin cannot be seen.
- Several `crews.mjs` at once: build once, then `--built 1`, or they write into each other's folder.

## Measuring on other computers

For the i7-8700K with RTX 2080 Super and the Surface Laptop 5, before and after the new crews. It needs Node 22 or later, Git and Chrome. Plugged in, highest power mode, every other program closed, nobody at the mouse. About 45 minutes for each block.

```powershell
git clone --branch feature/crew-remodel https://github.com/MConstance05/sub-game.git
cd sub-game
npm ci
```

Then, for the desktop computer:

```powershell
$env:SIZE = '3440x1440'; $env:QUALITY = 'high'; $env:OLD = 'origin/main'
node tools/perf/sequence.mjs tools/perf/plans/crews-elsewhere.json 90
```

For the laptop the same with `1920x1080`, once with `high` and once with `low`, and once more after 15 minutes of play, because a thin laptop slows down when it is hot. **Copy the folder `.perf/sequence` away after each block**, the next one writes over it.

`OLD` is a version without the new crews: main until they are merged, afterwards the last commit before that. What to look at, that version against this one, always the middle of the runs: `fps.mean`, `fps.low1` and the frames above 16.67 ms in `fleet` and `most`; the longest first start in `start`; the graphics memory after loading (built-in graphics share it with everything else); and any warning about packed pictures in the log: a card that can't read them holds about 170 MB more. If a weak computer needs relief, `DETAIL` in `crewman.js` is there for it: `finest: 1` leaves out the closest level and the large pictures, `reach` and `pace` draw and move people with less effort further away.
