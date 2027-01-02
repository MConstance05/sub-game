# Building the finished rooms and hull of the new submarine

`bash tools/boat/model/build.sh <room> [<room> ...] [--rays 48]` builds finished rooms (48 rays for a look, 256, the default, for the real one; 40 to 80 s a room). `python3 tools/boat/model/hull.py <folder>/boat.json src/assets/aboard/hull.bin` builds the hull (50 s, most of it for finding out which triangles nobody can see: `seen.py`). Both start from `src/dev/boats/next.js`: change measures there, never here. Python needs `pip install numpy scipy pillow fonttools brotli embreex`.

After building a room run `node tools/boat/clear.mjs --write`: it finds where the model reaches into the way of people further than the plain blocks of `next.js`, writes small blocks that stop them there (`src/dev/aboard/solids.json`), and says whether every post, ladder and room can still be reached. If it says something is lost, move the thing in the model; do not delete the block.

| File | What |
|---|---|
| `kit.py` | Meshes: boxes with rounded edges, pipes, swept profiles, plates, turned parts, lettering |
| `parts.py` | Things that stand and hang in rooms: seats, displays, switches, gauges, valves, lamps, cabinets, phones, mugs |
| `structure.py` | `flank` (cables, pipes and valve groups along the hull's side) and what every room has in common, for any deck between any two bulkheads: lagging, frames, floor, deck above with beams, bulkheads with doors, ladders, pipes, cable trays, ducts, lights |
| `leaf.py` | The leaf of a watertight door: `bulkhead` draws it into both rooms (front into the one towards the bow, back into the other), so that it gets their paint and light; `src/dev/aboard/door.js` only moves it |
| `machinery.py` | Pumps, motors, valves, steam pipes, switchboards and everything that fills the walls of machinery rooms |
| `control.py`, `torpedo.py`, `aft.py`, ... | The rooms themselves, one or several in a file. `ROOMS = {'torpedo.3': function}` says which |
| `living.py`, `quarters.py`, `lived.py`, `life.py` | The living quarters; berths, tables and washrooms; what makes a room look used (wear, papers, sockets, pipe brackets, belongings; any room can use it); where the crew can be there |
| `light.py` | Light of each lamp group for every point, in four layers: white, night, emergency, screens |
| `words.py`, `surfaces.py` | The sheet of lettering of a room; the shared surfaces (paint, metal, rubber, floor, cloth, polished), rebuilt with `--surfaces` |
| `trunks.py`, `lids.py`, `fin.py` | The ways out, the lids that close them (`drop_*`: the lower ones, which fold down into the room), the inside of the sail |
| `skin.py`, `hull.py` | The hull as one smooth skin, with openings cut into it and their doors as parts of their own |
| `pack.py`, `build_room.py` | Packs into one file: 16 bit places, 8 bit normals and light |
| `views.mjs` | From where each room is looked at |

## A new room, step by step

1. **Its zone.** `src/dev/aboard/zones.js` lists the zones of the boat: a deck of a compartment, or a part behind a light wall. Use the name from there. As soon as `src/assets/aboard/<zone>.bin` exists the game draws it instead of the grey room, loads it when somebody comes near, and draws it only when it is seen through open doors and ladder openings. Nothing has to be registered.
2. **A function** `def room(boat)` in a file of your own, named in `ROOMS`, and the file in `FILES` of `build_room.py`. Start with `m = Room(); m.boat = boat; d = Deck(boat, deck, z0, z1)`, then `lining`, `ribs`, `deck`, `roof` (not on deck 1, where the hull is the roof), `bulkhead(m, d, 0 or 1, doors=[...])`, `ladder`, `pipes`, `tray`, `duct`, `lights`. Then its own things, each at its place from `d.box('name')`.
3. **`m.air` and `m.eye`**: the box of free air that reflections are mirrored in, and the point they are seen from (in the open, not inside a thing).
4. **Every piece of the description** is drawn inside `with m.part('its id'):`. Damage will find, tint, bend or remove just those triangles. What moves (a door, a wheel, a tray) goes into `with m.mover('name', pivot, axis):`; the page turns it with `room.move('name', angle, along, [x, y, z], gone)` (`src/dev/aboard/moves.js`). Its lettering goes with it. At rest all of them together cost one draw; give `loose=True` to pieces that leave their place and uncover others (torpedoes), or those stay as dark as they were behind them.
   `m.glass(w, h, at, tint)` is clear thick glass, `m.screen(id, w, h, at)` a display (its picture: `src/dev/aboard/pages/*.js`).
5. **Displays**: `monitor(m, 'name', w, h)` in the model, and a page with the same name in a file of `src/dev/aboard/pages/`.
   A display whose name begins with `mirror.` is a mirror (`mirror_` in `quarters.py`): `src/dev/aboard/mirrors.js` draws the room into it, one plane of glass at a time and only while it is in view. Every room may have them.
6. **Measures**: people are 1.66 to 1.92 m. Nothing hangs lower than 1.97 m over a way. Large things people bump into must be parts in `next.js`, because that is what walking knows; `node --test test/new-submarine.test.js` says whether everybody still gets everywhere.
   Keep the shaft of a ladder, the swing of a door and the space under a hatch free: `node tools/boat/ways.mjs` says what stands in them.
   **Everything has two ends**: a tray that stops before a ladder gets `tray_end`, a cable goes into a box or down to the floor, a pump stands on feet. **What is seen from behind has a behind**: `behind` (backs of berths and lockers), `cover` (under the missile hatches). `rows` fills a bare ceiling with pipes and cables, and goes round what hangs there.
7. **Look**: `node tools/boat/model/look.mjs <folder> --room <zone> [views] [--light night,reserve]` with lines in `views.mjs`, then aboard with everything round it: `node tools/boat/inside.mjs <folder> name=x,y,z,yaw,pitch --open all`.
8. **Faults**: `python3 tools/boat/model/faults.py <folder>/boat.json <zone>` (10 to 20 s a room, no light needed) finds what flickers, gaps, backs of surfaces that are seen, pieces that float, pipes that stop in the air, normals that point inwards and stretched pictures, each with its place and the line of code that drew it. Put `--json <file>` before and after a repair to compare. Repair what comes from `kit.py`, `parts.py`, `structure.py` there, once. Not every line is a fault: judge by the place.

About 550,000 triangles are right for a large room such as the torpedo room. Pieces smaller than 7.5 cm are left out from more than 9 m away by themselves, and only stretches of 3 m that are in view are drawn.

Traps met so far: A point of one sheet on the middle of its neighbour's edge flashes as single bright pixels; `build_room.py` closes these seams by itself. Thin paint relief breaks far lamps up into glitter; rough surfaces therefore mirror only the light around them. Two walls or plates drawn in one place flicker: join them, a hair of distance between them only hides it nearby. `turned` wants its profile from below to above, or the part is inside out. Lettering needs half a millimetre of distance to what it is on. Large plain plates show the light only at their points: `m.cell` sets how finely they are cut. A pipe must not cross the opening of a ladder (`z1` and `rise` of `pipes`).

In the living quarters whatever can be held, sat on or worked at leaves a mark with `pt()` where it is drawn (`handrail`, `overrail`, `grip`, berths, benches, chairs). `python3 tools/boat/model/life.py <folder>/boat.json` adds the places to stand and writes `src/dev/aboard/points/<zone>.json` and `life-living.js`; run it after every change there, then `node tools/boat/points.mjs <zone> --ways`. `nightlights` hangs small lamps where `dark.mjs` says it is too dark.

`loosened.py`, `loose.py`: what can come loose. Mark a thing where it is drawn (`@looses('mug', 'sinks', .0015)` or `with loose(m, 'tin', 'sinks'):`), build the room, then `python3 tools/boat/model/loose.py <boat.json>` works out its box, tries it on the finished room as the page does, and writes `src/dev/aboard/loose-living.js`. Left out by itself: what carries lettering (drawn apart, it would stay behind), what is longer than 0.66 m, and what something else lies on.

## The after end

`aft.py` holds the rooms `reactor`, `auxiliary.1` to `.3` and `engine`; `machinery.py` the shapes they share. Each room runs through `finished`: `run_on` carries short pipe ends on to the next surface and prints the ends that lead nowhere (bag handles and pieces nobody can see may stay), `tone` takes the evenness out of the paint and wears the floor along `WAYS`. Floors: `grating` needs the same numbers in the `holes` of the floor and of what closes it from below, and a `sump` or a lit bilge under it, or it looks into black. Rails: `rail` (on posts), `bar` (on a wall or machine), `over` (overhead, hangs itself), `grab` (short grip); each remembers its points and `write_holds` writes them. After new pipes along a walkway run `test/life-aft.test.js`: `clear.mjs` can say that nothing is lost although one of two ways round is shut.

- **Hull grows thinner** aft of frame 31: start with `Hull(boat, deck, z0, z1)` instead of `Deck`. `y=` gives a room that is open over several decks its own floor.
- **`Works` instead of `Room`**: thin pipes get fewer sides, small blocks no rounded edges. A third fewer triangles, nothing to be seen of it.
- **Machines**: `pump`, `motor_`, `stopvalve`, `lagged` (pipes in their insulation), `joint` (flanges with bolts), `block` (hydraulic valves), `unit_board` (a section of a switchboard), `mounts`, `hoist`.
- **Walls are never bare**: `dressed` (the bays between the frames), `wall` (a bulkhead) and `sides` (pipes and cables round the hull) hang things that each have a pipe or cable, and that pipe ends in the wall, not in the air.
- **Colours**: nearly everything is the same pale green, pipes and cables too. Bare are polished rods, bronze valve blocks, black hoses and grey castings; red is only the diesel and what fights fire.
- **Lamps**: a narrow passage needs weaker ones (`glow`), or its walls turn white.
- **Steam** goes one way through all rooms: boiler, along both sides of deck 1, stop valve, turbine, condenser, feed pumps. The exhaust of the diesel likewise: engine, up through decks 2 and 1, valve in the hull. Whoever moves one of them moves it in the next room too.

Left for later: nobody can go down into the reactor compartment (it is seen through four windows and in the cutaway); the throttles at the engine control are pieces that can move but don't yet.

What blow or water can carry off is drawn inside `with loose(m, 'bag', 'sinks'):` (`machinery.py`). `loose_list.py` writes the lines for `src/dev/aboard/loose.js` from it in half a minute, without light, and names every box that holds something else too: a bolt head behind it, or a smaller thing inside it. Run it again after moving anything loose. Hooks start inside the wall (z < 0) and lean at their tip, or `run_on` takes a thin upright end for a hanger and carries it up to the ceiling.

## Pictures of the control room and the hull

`node tools/boat/model/look.mjs <folder> [views] [--light white,night,reserve] [--crew] [--run seconds]`, `--strip 8 --step 0.35` for movement, `--act sonar:listen` to keep somebody at one thing. In a real match: `node tools/boat/aboard.mjs <script.mjs> <folder>`. The hull in the sea: `look.mjs sub --address nextboat` of the visual skill, in the viewer `--model newsub`.

Known, left for later: nothing lies on the glass of the map table, because every part of it is used; the deck of the hull is flat between two edges, as on some European and Russian boats, not round as on American ones.

## The outside in the sea

- `src/dev/aboard/coat.js`: the rubber coat, given to `hullMaterial` as its `coat`. Seams fade out when a pixel grows larger than they are; a height that jumps from tile to tile has to run to nothing at the seam, or the edges glitter.
- `src/dev/aboard/bowflow.js`: the wave before the bow, the sheet over the nose and the foam along the hull, one net that follows the shape of the hull. It is given to `takeSea`. Without it the sea is drawn as for today's boat.
- It floats at 4.7 m (`FLOATS`), today's boat at 2.4 m: `sail()` in `outer.js` tells the rules (`SUB.surfaceDepth`, `lieAt` in `src/sim/breach.js`). A match goes up to 30 m/s, so look at that speed too.
- Patterns in the water go by the metres the boat has gone, which are thousands. Never divide those by something that differs from place to place: it draws the foam out into stripes. In shaders `pow` of a negative number is nothing at all, not its square.
- `masts()` and `bridge()` in `hull.py`: heads, sleeves and what the watch sets up on the sail. A new mast is a part of the kind `mast`; how far it goes up is in `UP` in `outer.js`, and its lid opens first. At periscope depth (20 m) the heads stand 1 to 1.5 m out of a calm sea; at the surface they stay lower.
- Judge the water from the bridge and from low over the sea, at 0, 4, 8, 11, 16 and 30 m/s, with the deck dry, just under, and the sail alone out of the water.
- A part goes on until the next `b.part(...)`. Whoever adds a part that moves ends it with `b.part('skin')`: once the whole hull had ended up in the shutters of the bow planes, where the bow wave did not find it (`test/hullfile.test.js` looks for that now).
- `seen.py` sorts each part: first what can be seen from outside while the doors are shut (about 210,000 of 314,000 triangles), and of the skin first what can stand out of the sea and be mirrored in it. `outer.js` draws no more than that until a door opens, the boat is hit, or somebody looks out from inside.
- `audit.py` searches the finished outside for faces that lie within 6 mm of each other, faces turned the wrong way and parts that touch nothing (`python3 audit.py <boat.json>`, 12 seconds). Run it after every change to `hull.py`. `hull.py` itself prints how far every open lid and shutter stands from the bore of its tube, and says TOO NEAR or TOUCHES. Shafts inside their collars and the foot of the sail always show up; paint, skin and lids must not.
- Anything painted on the hull goes through `mark(outline, ink)`, which lets it into the skin. Laid on top, even 2 mm up, it breaks up into flickering pieces when seen from 200 m through a periscope.
- A lid turns on the edge of its own outline (`hinged`), outwards whatever the sign of the axis, and gets arms and brackets by itself. `trunk` is what one sees down a crew hatch.
- Grains in `coat.js` end through `still(px, grains per metre)` before they get as small as a point of the screen.
- Left for later: wear on the mast tubes, water running off the heads, flags.
