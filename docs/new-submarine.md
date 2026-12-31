# The new submarine: stages, decisions, progress

The owner chose layout 2 (130 x 12.8 m, three decks, seven compartments) and commissioned the new submarine on 31 December 2026. It is built on the branch `feature/new-submarine`. **Today's submarine stays in the public game until the owner says otherwise**: everything here is loaded only in development builds, and only with the word `nextboat` in the address. The earlier grey prototype (`npm run walk`, `src/dev/walk`) is kept for comparison.

## Try it

`npm run dev`, then open `/?nextboat`, start a match and press **Y**.

| Where | Keys |
|---|---|
| Anywhere aboard | Mouse to look, W A S D to walk, E for doors, ladders and seats, right mouse button for a closer look, L for white, night and emergency light, Y for outside and back |
| Helm | The game's own keys: W S speed, A D rudder, Space and C depth |
| Map table | Point and click: choose a contact, plot a course the helmsman follows, set marks and strikes, wheel zooms |
| Torpedoes, missiles, defence, sonar | T and X choose a target, then the game's own key of that weapon |
| Two people | Open `/?nextboat&mate` in a second window of the same browser, side by side. G hands a station over |

## One description

`src/dev/boats/next.js` is the only place that says what is where: hull, rooms, decks, doors, ladders, tanks, masts and 297 pieces of equipment with their box, room and the system of the game they belong to. The finished hull and room, the grey rooms, walking, stations and the tests all read it. `test/new-submarine.test.js` guards it: every weapon and system of today's rules has a place, nothing overlaps, every station is reached by people of 1.66, 1.79 and 1.92 m.

## Stages

| Stage | What | State |
|---|---|---|
| A | Physical foundation: description, places of all systems, walkability | Done |
| B | Finished exterior with 60 moving doors and hatches; finished control room, light, crew at their stations | First version done, waits for the owner's review |
| C | Helm, table, weapons and sonar stations in a real match; inside and outside; first shared control | First version done, to be tried by the owner |
| D | The other rooms finished: torpedo room, missile rooms, mess, cabins, machinery, reactor, engines | Grey. Needs B approved |
| E | Damage, flooding, pressure, repair teams | Not begun. Needs D's rooms, the damage design (docs of its pull request) and the shared firing rules |
| F | Several players over the network, crews in the lobby | Not begun. Needs C tried and roles decided |
| Release | Replaces today's submarine | Only after the owner's approval. Needs hit shapes, map icons and port panel, guide, balance, budgets |

### What each stage still needs

- **B**: name tapes differ from person to person; a finished lobby behind the control room; reflection of people in the glass is not drawn.
- **C**: the periscope picture on its screen; engineering and damage stations (they show, but order nothing); a gamepad.
- **D**: for every room the same way of working as for the control room (`tools/boat/model/README.md`), at most three rooms drawn at once.
- **E**: the parts know their system already; add how each is hurt, flooded, isolated and mended.
- **F**: `share.js` keeps the only true boat with one player. A link between computers takes the place of the two windows; the host of the match must check the station rules (`stations.js`) as well.

## Decided on the way, easy to change

- Seats of the helm moved 0.34 m closer to the sticks than in the grey layout: arms of 1.66 m people did not reach.
- Desks of the control room stand 9 cm further out: 0.9 m free on both sides of the table.
- One target for the whole boat, chosen by anybody. Everything else belongs to the station somebody sits at.
- A captain who is alone has everything everywhere. With others aboard, what nobody has taken stays with the captain, and the crew mans the rest.
- The same shot ordered by two people within 1.2 seconds is fired once.
- A person who goes silent for 12 seconds leaves their station to the crew; keys they held are let go.
- Contacts known only by bearing show no range on the screens.

## Open, for the owner

1. Is the look of the hull and the control room right?
2. Shared control: does one station per person feel right, or should two people be able to split the boat freely? Not to be settled before it has been tried.
3. The budget for interiors: about 32 draw calls and 1.4 to 1.8 million triangles with 13 people in view, against a proposed 1.2 million. The crew is most of it.

## Not in the public game

`test/inspect.test.js` and the build check that nothing of `src/dev` and `src/assets/aboard` is published. Small hooks in public files do nothing without the word in the address: `src/view/boat.js`, `src/main.js`, `takeLines` in `src/view/hull.js`, `takeWet` in `src/view/wetshader.js`, `layOut` in `src/view/wetness.js`, `takeSea` in `src/view/subsea.js`.
