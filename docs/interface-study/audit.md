# Audit of today's interface

Looked at and measured in the running game (built from `6ac43b0`) at 1920 × 1080, 1366 × 768, 1100 × 640 and 3440 × 1440. Screens marked *from code* could not be photographed with a second player or a broken connection and were read in `src/main.js`, `src/watch.js` and `src/ui`.

**High** costs matches or keeps new players away. **Medium** costs time or attention. **Low** is polish.

## The six that matter most

1. **Choosing a match is one long column.** "Play alone" is 2,466 px tall in a 510 px wide column on a 1920 × 1080 screen. Three quarters of the screen are empty, and enemies, rules, loadout and 20 weapon boxes share one scroll.
2. **The pause menu is a manual.** It scrolls for 8,695 px at 1366 × 768. "Leave" is at the very end, and the instruments shine through its text.
3. **Seventeen weapon boxes and five aircraft boxes look the same.** Attack, defence, sensors and manoeuvres are one row. What can't be used now is as large as what can.
4. **Messages have three places.** The middle, the right side and the line above the weapons, and the middle can stack two or three on top of each other, just where a torpedo is seen.
5. **On a wide screen the instruments stay small and move to the far corners.** At 3440 × 1440 depth and map are about 3,000 px apart.
6. **Nothing can be adjusted.** No other keys, no text size, no choice for colour blindness. Settings exist only inside a match.

## Screen by screen

### Before the match

| Screen | Finding | |
| --- | --- | --- |
| Main menu | Clear and quick, but there are no settings, no loadout and no way to watch. "Watch" is hidden inside "Play alone" | Medium |
| | The guide is a small underlined link, though new players need it most | Medium |
| Loading the game | A submarine that fills up, the share done and what is happening. Good | Keep |
| Joining a room | One line and a moving bar, with a way to cancel, but no word on how long it may take. *From code* | Low |
| Hosting a room | 1,479 px tall in the same narrow column, on an empty dark background. Start is under the fold without the fixed bar | High |
| | A chosen button is dark green in one row and white in the next | Medium |
| | The room code is good: large, with a copy button | Keep |
| Room as a guest | Rules are a long text that can't be compared. *From code* | Medium |
| Teams | None exist. Bots are counted by type and play against everyone or against the players. Carriers, jets, helicopters and escorts can be set, but once for all sides | Needed for the planned teams |
| Bots | Types have good names, but how strong they are can't be chosen, only for a carrier's captain | Medium |
| Loadout | Mixed in with the rules of the match. "Limited" and "unlimited" change the meaning of other boxes further down | High |
| Launcher | Four large boxes with explanations. Clear, but it takes a third of the screen | Low |

### In the submarine

| Part | Finding | |
| --- | --- | --- |
| Depth meter | The best instrument of the game. Over bright water, on the surface, its numbers fade | Medium |
| Ship panel | Speed, depth, noise, hull and four small system symbols in one box. Depth is shown twice | Medium |
| | The four system symbols have names only as a tooltip in English code words, and the cursor is hidden in play | High |
| Weapon row | Names never appear, only symbols. Text is 11 to 12 px | High |
| | Two manoeuvres (surface and dive in an emergency) sit among the weapons | Low |
| | The repair box has no key | Medium |
| Hatch plan | Always takes the right side of the screen, though it matters only before a launch | Medium |
| Sonar | The green waterfall is small, and nothing links a bright line to a contact | Medium |
| Small map | Useful. At 1366 × 768 it reaches near the aiming mark | Medium |
| Small window | At 1100 × 640 the target's name collides with the depth meter, and the weapon row runs under the map | Medium |
| Torpedo warning | Clear, but it doesn't say which key helps | Medium |

### Maps and plans

| Part | Finding | |
| --- | --- | --- |
| Large map | Opens over the middle of the view, and leaves the rest unused | Medium |
| | No depth lines, so shallow water and valleys to hide in are guesswork | High |
| | Nothing can be hidden, so contacts, ranges and weapons lie on top of each other in a large battle | Medium |
| | An old contact doesn't show how far it may have gone since | High |
| Strike plan | No order, no times and no paths. Whether missiles arrive together can't be seen before the launch | High |
| | Its buttons cover the upper edge of the map | Low |
| | Only the key that began choosing a place can end it | Medium |

### Aircraft, watching, end

| Screen | Finding | |
| --- | --- | --- |
| Helicopter and jet | Their own weapon rows with other keys. Flares are F in the jet and automatic in the helicopter, and F is sonar everywhere else. *Keys from code* | High |
| | Messages stack in the middle and cover the aircraft you fly. In one picture four boxes at once: helm, satellite, crew has taken over, jet in position | High |
| | The hatch plan and the depth of the submarine stay in place while the view belongs to the aircraft | Medium |
| Coming back | E returns to the submarine from everywhere, except in the jet, where it is the jammer | High |
| Watching | Rich, with a good list of keys on the screen. Keys differ from play: H hides, F follows. *From code* | Medium |
| Round over | A table with name, rounds and sunk. Nothing about how the round went. *From code* | Medium |
| Error and lost connection | Honest text with a copy button, but only one way on: reload. *From code* | Medium |
| Guide | The best screen of the game: list on the left, picture, text on the right | Keep |

## Two kinds of players

- **New players** meet dozens of keys at once in the pause menu, symbols without names, and a loadout with 20 numbers before their first dive. What helps: names under groups, one line of advice at a time, a ready-made loadout, the key for the answer beside each warning.
- **Experienced players** can't see the arrival times of a strike, the age of a contact or the shape of the sea floor, and can't set their keys. What helps: the timeline, circles that grow around old contacts, depth lines, filters, a list of contacts.

## What must not be lost

The depth meter "Fine line", the fine corners around a target, the diamond as the only sign of an enemy, holding Ctrl for the cursor, the short names of weapons, the guide, the quick start from the menu.
