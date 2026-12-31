# Building the finished rooms and hull of the new submarine

`bash tools/boat/model/build.sh [folder] [rays]` builds the control room (48 rays for a look, 256 for the real one, about 80 s). `python3 tools/boat/model/hull.py <folder>/boat.json src/assets/aboard/hull.bin` builds the hull (5 s). Both start from `src/dev/boats/next.js`: change measures there, never here.

| File | What |
|---|---|
| `kit.py` | Meshes: boxes with rounded edges, pipes, swept profiles, plates, lettering |
| `parts.py`, `control.py` | Switches, screens, handles; the control room itself |
| `light.py` | Light of each lamp group for every point, in four layers: white, night, emergency, screens |
| `words.py`, `surfaces.py` | The sheet of all lettering; the shared surfaces (paint, metal, rubber, floor, cloth) |
| `skin.py`, `hull.py` | The hull as one smooth skin, with openings cut into it and their doors as parts of their own |
| `pack.py`, `build_room.py` | Packs into one file: 16 bit places, 8 bit normals and light |

Pictures while working: `node tools/boat/model/look.mjs <folder> [views] [--light white,night,reserve] [--crew] [--run seconds]`, `--strip 8 --step 0.35` for movement, `--act sonar:listen` to keep somebody at one thing. In a real match: `node tools/boat/aboard.mjs <script.mjs> <folder>`. The hull in the sea: `look.mjs sub --address nextboat` of the visual skill, in the viewer `--model newsub`.

Known, left for later: nothing lies on the glass of the map table, because every part of it is used; the deck of the hull is flat between two edges, as on some European and Russian boats, not round as on American ones.
