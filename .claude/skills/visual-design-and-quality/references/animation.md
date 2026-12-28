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

## Smooth in a match
- The host sends positions 20 times a second. **Every value that moves must be blended in `src/net/interp.js`**, on the shared clock. Unblended values were the cause of jerky hatches. Straight lines between positions look choppy in fast turns: send the turning speed and draw a curve, as `breach.js` does.
- Never blend something that is a stage number or a kind (`f` once made the camera jump).
- Motion depends on seconds, not frames. Try 30 and 144 frames a second.
- Player and guest must see the same. Looks that each game makes up for itself must not matter for play.

## Check
`look.mjs ... --frames 12 --step 0.1` for a strip, with a still camera. Follow one point from frame to frame: do the steps grow and shrink smoothly? Look at the first and last frame of every transition, at interruptions half way, and at the motion as a guest sees it. For anything with weight, plot or print the turning speed; a sudden change shows there before the eye finds it.
