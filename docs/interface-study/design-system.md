# Design system: Waterline

For direction C. Working example: `design/interface/c`. Colours and sizes are variables at the top of `c.css`.

## Rules

1. **One line.** What is above water is above the line, what is below is below it. It is 2 px thick, and it is the only ornament.
2. **The sea stays visible.** Panels touch the edges of the screen or have no background at all. No floating cards, no blur, no glow, corners at most 2 px.
3. **Three steps of importance.** Large number, normal text, dim text. If everything is large, nothing is.
4. **Shape before colour.** Every meaning can be read without colour.
5. **Say only what the player knows.** An uncertain contact looks uncertain. Nothing on a screen may give away what sonar hasn't found.
6. **The middle belongs to the view.** Only the aiming mark, the target and a torpedo warning may be there.
7. **A key is always printed beside what it does,** from the player's own settings.

## Colours

| Name | Value | On blue panels | Used for |
| --- | --- | --- | --- |
| Deep | `#06131a` | | Background |
| Hull | `#0a1f28`, `#0f2a35` | | Panels |
| Bone | `#f1ebdd` | 14 : 1 | Text, lines. As a filled area: chosen |
| Haze | `#a9b8b8` | 8 : 1 | Second line of text |
| Mint | `#7fe3c4` | 11 : 1 | Yours, ready, the one main action |
| Amber | `#ffb84d` | 10 : 1 | Planned, not certain, wait |
| Red | `#ff624a` | 6 : 1 | Enemy, danger, destroyed. Never for decoration |
| Ice | `#9fd8ff` | 11 : 1 | The layer in the water, depth lines |

**For colour blindness** (a setting): mint becomes blue `#6cb8ff`, amber becomes yellow `#ffe14d`, red becomes orange `#ff8a1f`.

**Teams** have a colour and a mark: Blue ●, Red ■, Gold ▲, Violet ◆. On the map a hostile contact is red while two teams play, and has its team's colour and mark with three or four, and only once sonar has identified it.

## Marks on the map

| | Shape |
| --- | --- |
| Friend | Filled: oval for a submarine, bar for a ship, triangle for an aircraft |
| Enemy | Diamond. Filled when its place is known well, empty when it is an estimate |
| Lost | Dashed diamond in a circle that grows with time, with the age |
| Only heard | A wedge in its direction, without a distance |
| Neutral | Circle |
| Your plan | Dashed amber line, circle for the reach of the blast |

## Letters

Barlow Condensed for names, numbers and buttons, Barlow for sentences. Both are free to use and already in the game. No all-capital labels and no spread letters, except the room code.

| | Size at 1080 lines |
| --- | --- |
| Name of a screen | 46 px |
| Main number (depth, speed) | 29 to 54 px |
| Heading | 23 px |
| Button | 20 px |
| Text | 16 to 17 px |
| Smallest allowed | 14 px, at 1366 × 768 no less than 12 px |

## Sizes and windows

- One basic size follows the height of the window, but more slowly: a laptop keeps readable letters, a large screen gains space. The player's setting (85 to 130%) multiplies it, up to the largest size that still fits.
- Safe edge: 32 px at 1080 lines.
- On screens wider than 2 : 1 the instruments move in toward the middle. A setting puts them at the edges.
- Smallest supported window: 1280 × 720.

## Places in every vehicle

| Place | Contents |
| --- | --- |
| Top left | Teams, who is afloat, time |
| Top middle | Direction, marks of contacts, warning below it |
| Top right | News, at most four lines, seven seconds each |
| Left | Depth or height |
| Bottom left | The vehicle: outline with rooms, one solid hull bar, speed |
| Bottom middle | Weapons in named groups: attack, missiles, defence, sensors |
| Bottom right | Sonar over the small map |

A weapon box shows key, symbol and number. Bone means chosen, faded means not now (too deep, still loading), struck out in red means destroyed.

## Light

In daylight, soft dark edges at top and bottom and a dark outline on letters keep text readable. At night the map is dimmed to about 60%. Warnings keep their strength.

## Movement

Changing the screen moves the waterline, in half a second. Everything else is still. With "Less movement" or the same setting of the computer, nothing glides.

## Places kept for later systems

| System | Place |
| --- | --- |
| Four teams, bots, carriers and destroyers for each team | Room and "Teams and bots", working in the prototype |
| Points for a loadout, limits of the host, decoys that must be taken | Loadout: points left, what is wrong in words, the faulty line in red, "Use" stays off |
| Submarine classes | Loadout, above the weapons: outline, room for weapons, speed, noise |
| Damage and repairs | Rooms in the small outline, the large board on O |
| Naval port, landing parties, routes | Marks and filters of the map |
| Destroyer | The same places as the submarine, as a prototype |
| Command table inside the submarine | The map draws into any picture, so it can be put on the table. Filters and list belong to its edge |
