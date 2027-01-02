# Sea, wakes and underwater

## Surface
- **The sea itself moves.** Waves, humps, hollows and blast waves are shapes of the surface, not things laid on it. Foam must follow the same height: `waveHeight` in `water.js`, with `lowWave` and its kin in `risingsea.js` for hollows that shaders make. Foam that stays at the old level shows as a flat sheet with a hard edge and a gap under it.
- **Where hull meets sea there is never a line.** Lapping, a wet band that dries, thin broken foam, even when lying still; less when still, more when moving (`lapping.js`, `lapshader.js`). Every sheet of foam is pulled a little nearer to the eye than the sea, so each one (lapping, bow wave, wake) has to thin out raggedly before the steel, or it ends on it in a straight pale line; look steeply down from the deck, where it shows most. To find the guilty layer, hide them one at a time and compare the colour of that strip.
- **All the water at a hull is one mass.** Every sheet with foam on it (sea, wake, bow wave, lapping, the wet paint) takes its pattern from the same place in the water, never from a place on the boat, or it stands still while the sea beside it runs past. A still doesn't show this: compare frames with the camera fixed to the boat, ahead, astern and lying still (`water_` and `webbed` in `lapshader.js`).
- **Wakes** open out with distance, in bands with ragged edges, break into threads and fade; propeller water in the middle, small waves in a V outside. Never a rectangle or a strip that ends. They stay where they were made when the ship turns or stops, and grow with speed.
- **Bow wave**: clear water rises at the stem, whitens over the lip, breaks away from the hull and tears.
- **Water running off** a hull goes down the real slope, in thin uneven trickles that mostly show by their gloss. No long white streaks, no visible card edges; sheets seen edge-on fade out.
- **Splashes** fall along the length of what hits, as each part hits; thrown water rains down rather than shrinking back.
- Ships and surfaced boats are mirrored (`mirror.js`); fires and lamps make broken paths of light.
- Fast things disturb the sea, slow things hardly. A boat lying still (menus too) has no bow wave.

## Under water
- One light system: `sealight.js` and `sealightshader.js` work out caustics, shafts and shadows from the real waves and sun. Every material under water calls `seaSun`. Never add a scrolling caustics texture beside it.
- Caustics are light on a surface: fine, branching, uneven in size and sharpness, soft with a few sharp spots, nearly white rather than cyan, strongest on top, gone with depth. Not a uniform swimming-pool net.
- Keep the **blue** water the owner chose over the earlier teal. Red goes first, then green, on the way down and on the way to the eye, but never counted twice. Sunlight **and** all-round light take on the colour of the water with distance; otherwise animals and hulls look pasted in.
- Shafts are wide, soft, uneven, slanted like the refracted sun, and blocked by hulls.
- How far one sees at each depth is **gameplay**: dim at 200 m, practically black at 300 m. Do not change it for looks.
- From below, the surface has Snell's window straight up and is a mirror outside it.
- Particles vary with depth and place; near the floor, silt is lifted by movement and blasts.
- Bubbles only rise. They are small, many and uneven, with clear water between them; big ones flatten and run ahead. Soft puffs look like cotton wool.

## Check
Camera above, low at the waterline, half under, and under. Calm and rough. Still, slow, fast, turning, stopping, rising, diving. Day, low sun, night. A great wave passing. Several ships crossing wakes. Look along the foam's **edges** first; that is where it fails.
