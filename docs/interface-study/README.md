# Interface study

Menus, instruments, maps and controls of the whole game: what is wrong today, three directions as clickable prototypes, and what to build first. Made on 30 December 2026 at commit `6ac43b0`. **A proposal. The game, its interface and its keys are unchanged, and nothing here is commissioned.**

| Read | For |
| --- | --- |
| [Audit](audit.md) | Every screen of today's game, what is wrong and how much it matters |
| [Controls](controls.md) | Every key today and proposed, by vehicle and place |
| [Design system](design-system.md) | Colours, letters, sizes, parts and rules of the preferred direction |
| [`design/interface`](../../design/interface) | The prototypes |

**To try the prototypes:** `npx vite design/interface`, then open the address it shows. They share no code with the game and are not part of the public build.

## Three directions

| | A, Naval command system | B, Cinematic | C, Waterline |
| --- | --- | --- | --- |
| Idea | You sit at a console | You watch a war film that you steer | One line runs through every screen: above it is air, below it is water |
| Layout | Fixed tiles that fill the screen, instruments in a desk below a window | Pictures from edge to edge, few words | Flat panels against the edges, the sea stays visible |
| Letters | B612, made for cockpits | Archivo, wide and heavy | Barlow Condensed, as today |
| Moving about | Numbered keys along the bottom edge | One vertical list, one thing at a time | Actions hang from the waterline, one short row on top |
| What comes first | Numbers and tables | The picture and one weapon | The sea, then what you need in this second |
| Map | Paper chart by day, dark by night, track table | Landscape seen at an angle | Today's map with depth lines, filters and a timeline |
| Strong | Most information, best for planning, the most distinct | The most beautiful first impression | Balance: calm in play, complete on the map, closest to what players know |
| Weak | A quarter of the view is desk. New players see a wall of numbers | Too little shown for experienced players. The angled map is harder to aim on | Less striking than B on first sight, less information at once than A |

## The preferred direction: C

1. It solves the largest faults of today without making anyone learn the game again. Places and keys are kept.
2. The waterline belongs to this game and to no other. Carriers float on it above each team, submarines lie below it, the loading screen fills like a tank, and at the end of a round every boat's line sinks at the moment it was lost.
3. Every vehicle has the same places: direction on top, height or depth on the left, the vehicle bottom left, its weapons in the middle, the map on the right. A new vehicle needs a list, not a new interface.
4. It has room for teams, points, ports, damage and landing parties without another redesign.

**Worth borrowing:** A's list of contacts and firing plan, which are already in C's map. B's angled map as a view to look at, not to aim on, and later as the picture on the command table inside the submarine. B's still pictures for loading and results.

## Order of development

Each step is a pull request or a few, and the game stays playable after each. R numbers are items of the [cleanup roadmap](../cleanup-roadmap.md).

| | Step | Why here | Needs first |
| --- | --- | --- | --- |
| 1 | Small faults of today: instruments showing through the pause menu, right click to stop choosing a place, dark halo behind the depth meter in daylight, no text under 14 px | Better for everyone at once, whichever direction is chosen | Other work on `hud.js` finished |
| 2 | One table of keys and actions, then a settings page to change them. Settings in the main menu too | All later screens print their keys from it | R12 |
| 3 | Colours, sizes and parts of the design system, with text size and colour-blind choice | Every later screen is made of them | |
| 4 | Main menu, room, loadout, pause, loading, error and results | Largest gain for the least risk, no change to the rules | 3 |
| 5 | Instruments of the submarine. Old and new side by side behind a setting until the owner is satisfied | The most used screen, so the most careful one | 3, R11 |
| 6 | Map and strike plan with filters, list, timeline and side view | Same rules, only shown better | 5 |
| 7 | Helicopter, jet, SeaScan and watching in the same places | Short once 5 exists | 5 |
| 8 | With each feature: teams (R14, R21), points for loadouts, submarine classes (R20), damage board, port, destroyer, first person and command table (R22) | The places are already there | The feature itself |

**Speed.** Instruments are drawn ten times a second, not with every frame, except direction, reticle and markers. Depth lines and relief are drawn once per map and kept as a picture. No blur behind panels. In this study's cloud session, without a graphics card, the prototypes needed 7 to 25 ms of work per second at 2560 × 1440. That only shows the order of size: the real cost has to be measured in the game, on a real computer, with `npm run perf`.

## Decisions for the owner

1. **Direction:** A, B, C, or C with named parts of the others. Recommended: C.
2. **Keys:** approve the [proposed table](controls.md)? The changes players will notice: flares move from F to 3 and the jammer from E to 4 in the jet, automatic anti-missiles from Z to Shift 6, "aim at the target" on the map from L to T.
3. **Step 1 now?** The small faults can be repaired without waiting for the redesign.
4. **Hatch panel:** the large hatch plan on the right goes into the damage board (O), and a small side view stays bottom left. This follows the approved damage design. Is it all right that the hatch plan is no longer always visible?
5. **Points for a loadout:** all costs in the prototypes are examples. Balancing them is a separate task.

## What was checked, and what wasn't

- All three were looked at in pictures at 1366 × 768, 1920 × 1080 and 3440 × 1440, C also with the largest text, by day, dusk, night and under water, whole, attacked and damaged. Every button and the main keys were pressed by a script without an error.
- Colour blindness was simulated for the map and the teams. Contrast of all text colours on the panels is at least 5 to 1.
- **Not checked:** play with real people, a real graphics card, a real phone, and screen readers. Controllers were left out.
