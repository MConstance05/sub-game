# Buildings on the islands

`node tools/isles/plan.mjs` looks for places where villages, lighthouses and masts can stand, lays lanes between the houses and writes it all into `src/sim/homes.js`. The game only reads that list, so every player has the same villages.

Run it after **every** change to the shape of the land (`isles.js`, `landform.js`, `layouts.js`, `maps.js`), then:

1. `node --test test/isles.test.js test/maps.test.js test/layouts.test.js test/carrier.test.js`. The checksum in `maps.test.js` changes with the land: put in the new one only if you meant to change it. `carrier.test.js` notices when a passage has become too narrow for a carrier and its escort.
2. Raise `PROTOCOL`, because host and guests must have the same ground.
3. Look at some of the islands from the water.

What decides what an island is like: `KINDS` and `kindsOf` in `src/sim/isles.js`. The largest of a map is high, the others take turns. On the small map low islands are not widened, because ships need the water.
