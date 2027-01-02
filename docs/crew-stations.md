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

## Cameras on the outside

Two displays over the helm and the one on the after wall show what five cameras on the hull see: **forward** and **aft** from the sail, **stern** from the top of the rudder along the whole boat, **keel** ahead and down, **periscope** while the mast is up. It is the game's own sea drawn once more from there, with its light, weather, dark water and damage; nothing is marked in it, and sonar pictures aren't in it. Look at a display and press E (on foot) or click (from a seat) for the next camera; after the last comes what the display showed before. At the periscope's picture the mouse wheel turns it, otherwise it points at the chosen target. Everybody aboard sees the same choice. A hit beside a camera or a boat without power leaves no picture.

Cost: `src/dev/aboard/cameras.js` draws at most one small picture (up to 640 x 360) for each picture of the game, 15 times a second for a display that is large in view, 7 times for a small one, never for one that is out of view, seen from behind, or while nobody can see into the control room. Two displays with the same camera share one. Cameras and where they sit: `camlist.js`.

## The two launch keys

An invention of this game. Every order for SLBM missiles (strike page of the table, or 8 and 9 outside) starts the 40 seconds a silo needs, as before. Meanwhile **command** turns the key beside the table and **weapons** the one at the missile desk.

| | |
|---|---|
| **Enter**, or E or a click on the key | Puts it in and turns it, 1.1 s. At the table and at the missile desk the eye goes down to it. From another station, or too far away, an officer does it on your word |
| The other key | Whoever has that station; while one's own key is held the view goes to their hand. If that is nobody, or the same person, one's own display says TURNED, the own hand lets go, and an officer turns it 1.1 s after the first is round (1.8 s at the command key), and the view goes over to the officer meanwhile (at once if little time is left). For the command key the officer at the table walks to it. So alone it is one press for the whole strike |
| Only one turned | It waits 6 s, then springs back and can be turned again |
| Both turned | Released, for every missile of that order |
| Not both by 8.6 s before the launch | Called off before the silo opens; the missiles stay aboard, cruise missiles of the plan go on |
| **Backspace**, or CALL OFF at the table | Calls it off at any time until the launch |
| Nobody inside | The crew does it all by itself, and nothing changes for play from outside |

Rules: `launchkeys.js` (`test/launchkeys.test.js`), on the page of whoever is captain. Drawing: `keybox.js`; the pieces come with the room (`launch_key` in `tools/boat/model/control.py`). The hand of the officer: `watch.turnKey(id, { at, face, turn })` of the crew, if it is there.

## When the captain goes

| What happens | What the boat does |
|---|---|
| The captain leaves their station | The work goes to whoever stands in, or to the AI crew. The captain stays in command |
| The captain's page goes, and the match runs on another computer | The next in command takes the boat's seat in that match. Everybody keeps their station, orders and plotted course. What nobody has is done by the AI crew |
| The captain's page goes, and the match ran in it | The next in command also carries the match itself on, from a copy that is at most two seconds old. Other boats lose the line for about 11 seconds and find the new host under the same code |

Next in command is whoever came aboard first. A page that is closed, left by the menu or loaded again says goodbye, and command passes in about 3 seconds at most; one that falls silent is given 4 seconds between windows and 12 between computers. An old captain who comes back is one of the crew. In between, a boat in a match elsewhere keeps its course at slow speed; a match whose host has gone stands still.

The copy holds everything in the match, hidden enemies too. It goes only to the next in command of the host's own boat, never to other boats.

## How it works

`stations.js` the rules. `crewwork.js` the crew. `share.js` the captain's side and a mate's. `crewline.js` the line between computers. `keep.js` a match as a text and back, `keep-worker.js` the worker that writes it, `hosting.js` what happens to the line to the match when command passes. `game.js` keys, pictures, what is written on the screen. Only the captain has a place in the match; their page passes the match on to the mates and holds every order of theirs against the rules. Host, match and other players notice nothing, and no public file was changed.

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

- `node tools/boat/aboard.mjs tools/boat/heir.mjs <folder> --size 320x180`: the captain's window is closed in the middle of a match, and the match goes on in the other (1 January 2027). The same with a captain who loads the page again: they come back as one of the crew.
- Over the real connecting service, with three separate browsers on one computer and without pictures: host closed or left, next in command plays on after less than a second, the other boat is back in its seat after 11.

## Not done, and known limits

- The line between computers (`crewline.js`) was tried once, with two separate browsers on one computer over the real connecting service: code, joining and a large message work (1 January 2027). A whole match between two computers in two homes has not been played. A page that vanishes is noticed by its silence, after 3 seconds.
- If the host of the match is another boat that has no crew, the match still ends for everybody when that page goes. A crew of theirs could carry it on; a server would be the full answer.
- A match is handed on only while it is played, not in the lobby.
- A computer that goes dark or loses its net is noticed only after about 12 seconds, and the service may keep its code for up to a minute. Other boats look for the host for 40 seconds, so they can be lost in that case. The crew of the boat itself is not affected by this.
- Mates at the seats for defence, echo log, radio and in the captain's chair are not seen by others.
- Power, and flooding and repair by compartment, have no rules in the game yet.

## A test build for friends: the options

Looked up on 1 January 2027. The public game stays as it is with each of them. The source of the new submarine is in the public repository already, so this is about who can play it, not about keeping the files secret.

| Way | Who gets in | Cost | For | Against |
|---|---|---|---|---|
| **Protected tunnel from the owner's computer** ([Cloudflare](https://blog.cloudflare.com/protected-quick-tunnels/)) | Only listed email addresses, with a code sent to them | Free, no account | Nothing is uploaded; gone when it is stopped; always the newest state | The computer has to be on, and the address changes each time |
| **Separate site with a login** (Cloudflare [Pages](https://developers.cloudflare.com/pages/platform/limits) and [Access](https://www.cloudflare.com/en-gb/sase/products/access/)) | Only listed people | Free up to 50 people | Always there, one address | The owner has to open an account and set it up once |
| itch.io, restricted page with a [password](https://www.itch.io/docs/creators/access-control) | Whoever has the password | Free | Known to players, easy to send round | The game runs inside a frame of theirs: mouse, full screen and crew links have to be tried first |
| Second GitHub Pages site | Anybody with the address | Free | Nearly no work | Public. A [login](https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/changing-the-visibility-of-your-github-pages-site) needs GitHub Enterprise |
| A folder or program to download | Whoever has it | Free | Nothing online | Everybody installs something, and again for every new version |

Recommended: the protected tunnel for the first evenings, the separate site once friends test regularly. Vercel's free protection asks every friend for an account with access, so it is left out.

**Chosen by the owner on 1 January 2027: the protected tunnel from their computer.** `friends.cmd` (`tools/boat/friends.mjs`) does it:

1. Once: `winget install Cloudflare.cloudflared` (2026.9.3 or later; older ones can't ask for the address, and are refused).
2. Start `friends.cmd` and type the email addresses of everybody who may play. It builds the test version and prints the link.
3. Friends open the link, enter their address and the code from the email, then captain a crew, join one with its code, or play alone. Closing the window ends it for everybody, and the next link is another one.

It opens nothing without a list and takes no stars in addresses. The list stays on that computer, outside the repository. `node tools/boat/friends.mjs --local` shows the same without a tunnel. Only the pages go through the tunnel: the match itself runs between the players' computers, as in the public game. Not tried yet: the real tunnel, and computers in different homes.
