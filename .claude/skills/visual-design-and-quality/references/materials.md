# Materials and textures

## The bar
A surface should say what it is made of, how it was built and how it has been used, without shouting about any of it.

## For every surface decide
- **What it is**: painted steel, bare metal, rubber tiles, glass, plastic, cloth, skin, rock. Each has its own roughness and metalness. Painted steel is not metallic.
- **How it is built**: plates, seams, welds, rivets, tiles, panels, at their true size.
- **How it varies**: colour and roughness differ a little from plate to plate and place to place. One flat colour over a large area is the most common reason something here looked unfinished.
- **How it has been used**: rust below fittings and anchors, streaks that run *down* from drains, soot above funnels, salt near the water, tyre marks where aircraft land, wear where people walk. Put wear where its cause is.

- **How it catches light**: the shape and break-up of the highlight says more about a material than its colour. Turn the light (`--params "light=rake"`) and compare with a photograph.

Detail at three sizes: large areas that differ, middle marks with a cause, and a fine texture that breaks up the shine. If one is missing it looks like plastic, rubber, painted clay or even noise. Those looks are right only for things made of them. Edges are where materials show most: chipped or bright on metal, thick and soft on rubber and cloth.

## Rules
- The submarine is always a dark, realistic colour. Only player icons differ in colour.
- Military greys are not all one grey, and never pure white. Blank white parts have been sent back several times.
- Clear things (glass, visors, canopies) must be **noticeable from every side**, and still let one see through: a faint tint, reflections of the surroundings that are weak from ahead and strong at a shallow angle, a visible edge or thickness, smooth normals. Look from ahead, at 45 degrees and almost edge-on, in sun, overcast and lamplight. If one cannot be seen, first find out whether it is drawn at all: `--params "mode=faces"` shows it solid, and red where it faces inwards.
- Lamps: a housing and a coloured lens, dull by day, glowing at night, not a bright flat disc.
- Lettering and markings must be sharp close up: geometry or a distance-field texture, not a stretched bitmap. Blurry draught marks were sent back.
- Dark things stay dark under caustics, flashes and lamps. Light must not replace the material.
- Fine grain fades out with distance, or it shimmers.
- Procedural stains need a direction and a cause. Check how the mapping behaves on **every** kind of face: a pattern made for a round hull turned into long straight streaks on the upright fin.

## Look for
Stretching at curves, on side faces and on thin edges (a lift once showed smeared deck paint on its sides); seams; tiling seen from above; texel size that differs between neighbours; plastic shine; parts that seem to glow at dusk because they are unlit; dirt so strong that it hides the shape.

## Tools here
Vertex colours plus small shared textures, canvas-painted textures, and shader patterns in world or model metres are the usual means; new image files are rare and small (`.webp`). `hull.js` holds the submarine's coat, `shipdamage.js` that of ships, `groundshader.js` the sea floor. Reuse them, but do not inherit a poor result just because the code exists.
