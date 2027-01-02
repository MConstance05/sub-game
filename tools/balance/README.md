# Comparing loadouts

Computer matches between submarines that carry different loadouts, to put prices on weapons for the planned 1,000 point budget. A design: the game doesn't use any of it, and nothing here is in the public build. No graphics, about 5 to 10 rounds a second on four processors.

| File | What it does |
| --- | --- |
| `prices.js` | The proposed prices, limits, least equipment and example loadouts |
| `skipper.js` | The captain that plays. Uses every weapon, knows only what its own sensors tell it |
| `arena.js`, `pool.js` | One round with a loadout for each boat; many rounds on all processors |
| `probe.js` | One weapon at a time against one target |
| `marginal.js` | What a little more of one thing adds to the chance of winning |
| `field.js`, `worth.py` | Random loadouts against each other, and what each thing was worth in them |
| `versus.js` | The examples, each against each |
| `search.js` | Looks for a loadout that beats all the examples |
| `pairs.js`, `nukes.js` | Single questions; salvos of SLBMs |

Limits: the captain is no person. It uses SLBMs, nuclear torpedoes, the radar plane, surface-to-air missiles and the defensive launcher loads poorly, and doesn't use the SeaScan or nuclear bombs at all. Prices of those rest on judgement. Jets and helicopters are flown by the computer.

Change a weapon in `src/sim/constants.js`, and `node tools/balance/versus.js 120` tells whether the prices still hold.
