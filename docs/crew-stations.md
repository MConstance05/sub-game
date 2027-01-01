# Stations and crews of one to four in the new submarine

The owner's direction of 1 January 2027, a starting point to be tried in play: every station has its own work, the helm never fires, responsibilities adapt to how many are aboard, the crew fills what is empty, somebody alone keeps the whole game without running about, and playing from outside stays. Development builds only (`docs/new-submarine.md`).

## Try it

| Who | Address |
|---|---|
| Alone, or the captain of a crew in one browser | `/?nextboat` |
| One more of the crew, in another window of that browser (up to three) | `/?nextboat&mate` |
| Captain for others on other computers: shows a code | `/?nextboat&crew` |
| One of those | `/?nextboat&mate=CODE` |

**Y** inside and outside, and the station is kept. **, .** to the next station. **E** sits down or gets up. **G** hands over a station that somebody asks for. **Enter** lets the autopilot steer the plotted course, or launches what command has sent. All other keys are those of today's game.

## Who does what

| Station | Its work |
|---|---|
| Helm | Speed, rudder, depth, emergency surfacing and diving. Fires nothing |
| Tactical command (table) | Target, chart, course, strike map, orders to everybody, aircraft |
| Weapons | Target, torpedoes and their loads, missiles, hatches, decoys, anti-missiles, mines |
| Sonar | Contacts, active ping, towed array, SeaScan, radio buoy |
| Engineering | Silent running, ballast; shows damage and repairs |

| Aboard | Suggested |
|---|---|
| 1 | Everything, sitting or not, inside or outside |
| 2 | Helm with engineering; command with weapons and sonar |
| 3 | Helm with engineering; command with sonar; weapons |
| 4 | Helm with engineering; command; weapons; sonar |

Nobody is held to it: every seat can be taken, asked for and exchanged at any time. Work that nobody sits at goes to a stand-in by a fixed list, otherwise to the crew. The crew steers, evades and drops decoys by itself, and **fires only when told** (orders page of the table: hold fire, engage, free). It is good but not perfect, so that it is no shield.

Somebody silent for 3 seconds loses the work and not the seat: keys they held are let go, orders they had not carried out go to the crew. Back within 45 seconds they have both again.

## How it works

`stations.js` the rules. `crewwork.js` the crew. `share.js` the captain's side and a mate's. `crewline.js` the line between computers. `game.js` keys, pictures, what is written on the screen. Only the captain has a place in the match; their page passes the match on to the mates and holds every order of theirs against the rules. Host, match and other players notice nothing, and no public file was changed.

## Played so far

- `node tools/boat/aboard.mjs tools/boat/crewed.mjs <folder> --size 480x270`: two real windows, 20 steps from sitting down to a window that is closed.
- `node tools/boat/crewplay.mjs 20 5`: whole matches against two hunters, with stand-ins for people who do one thing at a time. Mean of 20 matches of 5 minutes each (1 January 2027):

| Crew | Sunk | Boats lost | Torpedoes | Busy | Turns from one station's work to another's, all persons |
|---|---|---|---|---|---|
| Alone, outside | 0.7 | 1.5 | 12 | 36% | 56 |
| Alone, inside, the crew steers and fires | 0.5 | 2.0 | 8 | 12% | 16 |
| Two | 0.6 | 1.5 | 11 | command 22%, helm 8% | 33 |
| Three | 1.1 | 1.4 | 12 | command 11%, helm 8%, weapons 4% | 14 |
| Four, with sonar | 1.2 | 1.3 | 14 | command 4%, helm 8%, weapons 4%, sonar 1% | 0 |
| Four, with engineering | 0.9 | 1.6 | 11 | command 11%, helm 8%, weapons 4%, engineering 0% | 14 |

The differences in boats sunk and lost are within chance. What can be read from it: nothing is left undone with any crew, two share the work unevenly (command has most of it), and **the fourth is better at sonar than at engineering**, because repairs run by themselves today. Engineering becomes a station of its own with damage, flooding and repair priorities (stage E). Stand-ins say nothing about whether it is fun; that needs people.

## Not done, and known limits

- The line between computers (`crewline.js`) was tried once, with two separate browsers on one computer over the real connecting service: code, joining and a large message work (1 January 2027). A whole match between two computers in two homes has not been played. A page that vanishes is noticed by its silence, after 3 seconds.
- If the captain's page closes, the boat is lost for the mates too. In stage F the host of the match should hold the crew and the rules.
- Mates at the seats for defence, echo log, radio and in the captain's chair are not seen by others.
- Two captains in one browser would mix up their crews.
- Power, and flooding and repair by compartment, have no rules in the game yet.
