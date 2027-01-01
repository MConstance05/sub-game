# Points to hold, sit on and work at

One file for each finished zone, `<zone>.json`, written by the owner of the room. What each field means: the head of `../crew/points.js`. Check it with `node tools/boat/points.mjs <zone>`, and `--ways` to see where there is nothing to hold on to.

- Write them from the numbers the model itself is built from, in the same script, so that they move with it. Never by eye.
- Rungs and grips of ladders and wheels of watertight doors follow from the description. Don't write them.
- A workplace is a `place` with its points: `{ "id": "mess.galley.0", "does": "cook", "use": ["mess.ladle.0", "mess.rail.2"] }`. What it looks like to work there is the crew's business.
- Keys, panels and tools that a seated person uses carry `of`, the seat.
- Without a file people keep what they did before, and lean with a flat hand on what is near.

```json
{ "points": [
  { "id": "mess.seat.0", "kind": "seat", "at": [-4.4, 0.82, -22.18], "face": [0, 0, 1], "stand": [-3.3, 0.35, -22.18, 3.14], "size": 0.4 },
  { "id": "mess.rail.0", "kind": "rail", "at": [-1.2, 1.3, -20.0], "face": [1, 0, 0], "along": [0, 0, 1], "size": 0.032, "long": 3.2 }
], "places": [ { "id": "mess.table.0", "does": "eat", "use": ["mess.seat.0"] } ] }
```
