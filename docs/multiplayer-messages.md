# Large messages between players

How messages travel between the host and the others, what went wrong with large ones, and what is in place now. The code is in `src/net`: `pieces.js`, `session.js` and `host-worker.js`.

## What went wrong

The host's worker makes a snapshot 20 times a second and sends each player only what changed. Whoever joins, returns, starts to watch or changes the view gets a whole one first. PeerJS writes every message as text and **refuses to send one of 16,300 bytes or more** on this kind of channel. In the fullest custom matches a whole snapshot can be larger.

Three things then went wrong, one after another:

1. The message was never sent. Nothing was damaged and the connection was fine.
2. The host took *every* error that PeerJS reports for a player who has left. It dropped the player, but did not hang up.
3. The player noticed by the silence 8 seconds later, came back, and needed a whole snapshot again. Each spectator lost this way also kept a place for 45 seconds, so the room filled up with nobody.

## What is in place

- **Pieces.** A message of up to 15,000 bytes goes out as it always did. A larger one is cut into pieces `{ t: 'part', id, n, of, len, s }`. The 15,000 count the finished piece as it is sent, with its numbers and with the extra bytes that quotes and foreign letters take.
- **Putting together.** The receiver knows each message by its number, checks the order and the full length, ignores a piece that comes twice, and holds one message at a time, 64 pieces at most (960 KB). From a guest the host accepts 4 pieces.
- **A piece is missing or wrong.** Every snapshot builds on the one before, so the guest doesn't guess: they reconnect by themselves, which gives the seat back and a whole snapshot. After more than three times in a minute they're told, and it stops. The host ignores broken messages from a guest and hangs up at the fifth.
- **The rest never comes.** After 10 seconds the unfinished message is thrown away. It also goes with its connection.
- **Errors.** "This one message was not sent" no longer counts as leaving: it's reported in the console, and the next snapshot is a whole one. A connection that really failed is now closed at both ends at once.
- **Slow lines.** With more than 64,000 bytes waiting, a player gets no snapshots until fewer than 16,000 wait. Before, the end of that was noticed only when the next message happened to go out, up to 2 seconds later. With large messages the picture stood still for that long, again and again.
- **Versions.** The protocol is number 96. An older page is told to refresh and isn't let in.

What a player may see is decided before a message is cut, in `snapshotFor`. Pieces change nothing about that.

There is no checksum: the connection itself already checks every packet. There is no compression either, see below.

## Before and after

Real PeerJS connections between browsers on one computer. "First fix" is the version that was live for some hours on 29 December 2026.

| | Before | First fix | Now |
| --- | --- | --- | --- |
| Snapshots 17 KB larger: two players and a spectator, 4 s, about 240 snapshots | **0 arrive** | 240 | 240 |
| Three come in at once to watch | **0 of 3** | 3 | 3, after 0.25 s |
| A player loses the line and comes back | **gets no snapshots** | plays on | plays on |
| Snapshots 60 KB larger | **0 arrive** | **9 arrive** | 243 |
| Snapshots 200 KB larger | **0 arrive** | **9 arrive** | 238 |
| Fullest custom match, all fire without end, nothing added: spectators who get in within 3 s | **0 of 48,** 6 messages refused | not run | 165 of 165, none refused |

In that last test the four players were kept from sinking, so that the sea filled up within three minutes. 60 and 200 KB are far more than a match has today (18 KB was the most seen). They show that there is room.

## What it costs

| Message | Pieces | More bytes | Cutting, host | Joining, guest |
| --- | --- | --- | --- | --- |
| 2 KB, whole snapshot of a standard match | none | 0 | 0.002 ms | 0 |
| 15 KB | none | 0 | 0.03 ms | 0 |
| 18.5 KB | 2 | 24% | 0.05 ms | 0.04 ms |
| 62 KB | 6 | 24% | 0.18 ms | 0.13 ms |
| 207 KB | 18 | 24% | 0.6 ms | 0.4 ms |

The extra bytes come from quotes, which are written twice inside a piece. They apply only to the few messages that are cut. All pieces leave together, so there's no waiting for answers in between.

An ordinary match with three guests is the same as before within what varies from run to run: 74 to 96 kbit/s from the host before and 70 to 95 now, 19.9 snapshots a second, the longest gap 83 to 84 ms, 2.0 to 2.4 ms of the host page's time in each second, about 1% of a core for the rules.

## What is still limited

- One lost packet still holds up everything behind it, up to half a second at 1% loss. Pieces neither cure that nor make ordinary messages worse. A large message is spread over more packets either way.
- When the host leaves, the match ends. Connections still depend on free public services.
- All of this was tried on one computer, not between homes.
- A guest with bad intentions can still send much nonsense quickly. They are cut off, but may come back.

## Trying it again

- `npm test` runs `test/pieces.test.js` (cutting and joining) and `test/session.test.js` (host, worker, real matches and guests, with a stand-in for PeerJS that has the same limit).
- With real browsers: `tools/assess/padded.mjs` builds any version of the game, and `tools/assess/large.mjs` tries it. `tools/assess/pieces-cost.mjs` measures the cost.
