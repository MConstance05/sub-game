# Animation and motion

## The bar
Mass shows in the timing. A submarine of 8,000 tons starts slowly, carries on, overshoots a little, and settles. Heavy things are never brisk.

## Rules
- Acceleration and braking for everything mechanical. Doors, elevators, turrets and wings ease in and out; nothing runs at one constant speed and stops dead.
- Pivots where the real hinge or shaft is. Parts stay within what the mechanism allows, and clear of what surrounds them.
- Linked parts move together: cable with winch, flap with ram, wheels with speed, prop with shaft.
- Living things have a wave through the body, a stiff front and a driving tail, glide between strokes, and lean into turns. Feet stay planted.
- Large swimmers: about two seconds for one beat of a 6 m animal, faster and wider only when it speeds up. The head hardly moves, the side fins are held out like wings, the body curves and leans together in a turn and follows late. Jaw and gills move just enough to be alive.
- Vary phase and timing between copies. No loop short enough to notice.
- **Cause before effect.** Impact, debris, sound and smoke start in the frame of visible contact, never before. Test hits on the drawn shapes, not on generous circles, or delay the effect until they meet.
- Things attached to a mover (lamps, fires, crew, foam, decals) follow its full pose, including list and pitch, and stay with their own half when it breaks.
- Nothing pops in or out: grow, fade, sink, or leave the picture.

## People who walk, work and fall
Learned aboard the new submarine (`src/dev/aboard/crew`). Most faults were contact faults, and they show from one metre, not from across the room.
- Set a posture by its contact points: soles, knees, hips, hands. Then bend the joints to reach them. A knee bends about the axis it has in the movement, never about a guess from where the foot is.
- A foot stands or steps, nothing between. Measure its speed over the deck: it must be zero while it stands, also when somebody starts, stops and turns on the spot.
- The hand lies as the forearm comes, and the fingers close round a thing only once the hand is there. Things change place only with a hand on them.
- **Say from where each hand point is measured** (the body, the place of work, the boat). Left out, it worked in every drawing and put both arms behind the back in the boat, where people had a place of work elsewhere. Try a movement with somebody who is far from their place.
- Weight: lean away from a load on one side, bend the knees for hard work, breathe harder afterwards.
- Before a hand takes hold of an edge, there must be room for the arm: an upright trunk, and at least 0.3 m between shoulder and edge. Kneeling needs half a metre behind.
- Somebody knocked over has both feet on the deck before they topple, and topples sideways or backwards over them. Limp legs lie at full length with the foot turned out.
- Whoever meets somebody on the floor waits beside them, and steps over in one go. A limit that is checked anew in every picture makes them stop half way, above the person: decide once and keep to it until they are past.
- Nobody takes hold of a rung behind them: turn first, and give a longer turn more time.
- Kept postures must not begin anew when the work goes on. Look at the back too, and enlarge feet and hands when you judge.
- Call nothing corrected before it has been seen in the running game. Drawings (`tools/boat/posture.mjs`) show a posture, not the surroundings.

## Smooth in a match
- The host sends positions 20 times a second. **Every value that moves must be blended in `src/net/interp.js`**, on the shared clock. Unblended values were the cause of jerky hatches. Straight lines between positions look choppy in fast turns: send the turning speed and draw a curve, as `breach.js` does.
- Never blend something that is a stage number or a kind (`f` once made the camera jump).
- Motion depends on seconds, not frames. Try 30 and 144 frames a second.
- Player and guest must see the same. Looks that each game makes up for itself must not matter for play.

## Check
`look.mjs ... --frames 12 --step 0.1` for a strip, with a still camera. Follow one point from frame to frame: do the steps grow and shrink smoothly? Look at the first and last frame of every transition, at interruptions half way, and at the motion as a guest sees it. For anything with weight, plot or print the turning speed; a sudden change shows there before the eye finds it.
