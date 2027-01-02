# Packing model files

Makes a model file small to fetch. The game gets the same model from it: same triangles, same pictures (copied byte for byte), and after loading every number is of the same kind as before, so nothing in `src/view` needs to know. What loads it only needs `new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)`.

Numbers with a fraction are rounded: places to a quarter of a millimetre or finer, directions to 0.01 degrees, places in a picture to an eighth of a point of the largest picture. Whole numbers stay exactly as they were.

The steps are at the top of `pack.mjs`. `carrier`, `deckair`, `jetgear`, `ciws`, `destroyer` and `hangar` were packed by an older tool that the game has to undo (`unpack` in `src/view/carriermodel.js`); people have their own (`tools/people/pack.mjs`). Use this one for anything new.

## Steps
```
npm install --prefix <somewhere outside the repository> meshoptimizer@1.3.0
export MESHOPT=<somewhere>/node_modules/meshoptimizer

node tools/models/pack.mjs new.glb src/assets/new.glb     # a file just exported, as the last step. A name that ends in .pack is also zipped
node tools/models/pack.mjs originals <folder>             # the twelve files of 2 January 2027 as they were before packing
node tools/models/pack.mjs all                            # those twelve again, from their originals
node tools/models/same.mjs                                # are they still the same models?
```
`originals.json` names the commit that holds the originals, and the fingerprint of each. They are not kept a second time. Change a model from its source or its original, not from a packed file. When one of the twelve is replaced by a new model, take it out of `originals.json`.

## Traps
- Something you can see through keeps its order of triangles; everything else is put in a new order. Code must not go by the number of a corner.
- Bones and movements are not handled: the tool stops. So do files that are packed already.
- Look at the result: `look.mjs --model <id> --before origin/main` (visual skill).
