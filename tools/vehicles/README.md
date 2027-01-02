# The vehicles on the carrier's deck

Tow tractor with towbar, crash crane, fire truck, forklift, power cart, and the trailer with bombs or missiles. Python with Blender inside (`pip install bpy pillow`, 5.1 or later) makes them from numbers; the game puts the pieces together in `src/view/deckcars.js`.

| File | What is in it |
|---|---|
| `shapes.py` | helpers: boxes, turned parts, bent tubes, lettering, cut-outs. Coordinates are those of the game: front is -z, right is +x, up is y, in metres |
| `models.py` | the vehicles, their wheels, and where those sit (`WHEELS`) |
| `paint.py` | the worn paint: every material is a line in `LOOK` |
| `build.py` | one layout for all, baked into one picture of colour (2048) and one of roughness (1024) |
| `preview.py` | a quick picture of one vehicle |

```
python3 build.py /tmp/out --size 2048 --samples 24      # about 4 minutes; --size 1024 --samples 4 for a try, --no-bake for the shape alone
MESHOPT=<folder of meshoptimizer> node ../models/pack.mjs /tmp/out/vehicles.glb ../../src/assets/deckcars.glb
# colour.png -> src/assets/deckcars.webp (quality 84), rough.png -> deckcars-rough.webp (quality 80)
```

Look at them with `look.mjs --model tug` (`--params "set=v:2,turn:0.6"` lets it drive), `crane`, `firetruck`, `forklift`, `powercart`, `bombcart`, `missilecart`.

- **Two steps of detail.** What a piece draws inside `fine()` goes into `<name>_fine`. Beyond 130 m the game leaves those triangles out; both steps share their numbers on the card. A new small thing belongs in `fine()`.
- **Footprints are fixed.** The routes of the tugs, their hook (`TUG` in `src/sim/deckway.js`) and the seat of the driver (`SEAT` in `deckops.js`) belong to the rules. Keep length, width, hook and seat.
- **Shape and picture belong together.** `--no-bake` lays everything out anew, so after any change to a shape bake again.
- **Small islands.** What would be thinner than about five points on the picture takes its colour from a plate of its material (`swatches`), otherwise the neighbour shines through.
- **Colours.** After photographs of the real ones (US Navy, public domain) and the drawings in the Navy's aviation manuals. Today's real tractors are white; ours are yellow, as they were for decades and as the owner knows them. Crane and fire truck are white. One word in `models.py` changes that.

Left for later: tie-down chains on the parked ones, a driver in the crane, raised forks, a number of its own for every tractor, real holes in the rail of the fire truck.
