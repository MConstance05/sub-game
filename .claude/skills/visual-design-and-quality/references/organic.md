# People, animals and other living things

A machine is right when its parts are right. A living thing is right when its **form** is: everybody has seen faces and bodies all their life and feels a fault before they can name it. Detail, skin and equipment do not repair a wrong form; they hide it from its author.

## Order of work
Each step is judged in clay before the next begins (`--shots shape`: no skin, light from the side, dark behind). A fault found here costs minutes, under the skin it costs hours.

1. **Measure.** Published proportions, and photographs from the side, the front, above and below. Write the places of the landmarks as shares of the length or height, and compare the same numbers on the model.
2. **Skeleton and joints.** Joints where the bones have them; for a face: skull, eye sockets, cheekbones, jaw and its hinge.
3. **Big volumes**: ribcage, pelvis, muscle and fat, as they lie on the skeleton. Cut through in thought at five or more places: a real cross-section is an egg, a wedge, flat below or keeled, and changes along the way. It is hardly ever a circle.
4. **Transitions**: how one form runs into the next. Neck into shoulder, jaw into throat, fin into flank. They overlap and share a surface; a crease lies only where skin folds.
5. **Face**, by itself, at full size.
6. **Small forms**: lids, lips, nostrils, gills, knuckles, folds.
7. **Movement**: bend every joint to its limit before any skin is painted (see "Joints and poses").
8. **Skin, eyes, teeth, hair**. Then clothing and equipment, last.

Do not assemble a body from spheres, capsules and cylinders, nor lathe it round an axis. Start from one continuous, sculpted or measured surface. If you can't reach a good form, begin with a base mesh whose licence allows publishing it (CC0), and change that.

## How the form gives itself away
- **Inflated**: every curve is equally round and convex. Real forms alternate: taut over bone, full over muscle, flat or slightly hollow between them. Look for the flat and hollow places in the photograph and check that the model has them.
- **Stuck on**: a jaw, ear, fin or hand with a groove all round it, like a separate ball. Follow the photograph: from which places does it grow, and where does its outline disappear into the body?
- **Too blunt or too pointed ends**: snout, nose, chin, fingers. Lay the outline over a photograph (`--match`).
- **Too even**: left and right are mirror images, teeth, gills or fingers are copies at equal steps. Vary size, lean and spacing a little, with neighbours resembling each other.
- **Simplified**: places where a photograph shows three forms and the model one.
- **Swollen where forms meet**: blending two nearly equal forms adds about a quarter of their width. Measure the width along the length and look for jumps in slope.

**A side outline that fits proves only the side.** The same body can be a ball from the front. Compare the outline from ahead and from above too, and follow the light across the clay: if it fades equally softly everywhere over the head, the head is a balloon, however well its profile fits. Where there is no photograph from that side, the form there is "judged from knowledge", never "correct".

## The face
Look from straight ahead at eye level, from slightly above and slightly below, three quarters and side, near and at game distance.

- **Expression.** Say in one word what it seems to feel. If that is not what was meant, it is a fault: an animal at rest is neither glad nor sad. Rising mouth corners smile, and so does a rising colour border; check in clay which of the two it is.
- **Eyes** sit *in* something: a socket, lids or a rim, with a shadow above. A dark dot or perfect disc on a smooth surface is a bead. They need the right size and place, a wet glint that follows the light, and visible structure close up. Both look at **one point**, at the right distance; the upper lid cuts the iris, the white is shaded by the lids and never shows all round. Keep them round in the lighter detail levels too.
- **Mouth**: jaw muscle, lips or lip fold, gum, and depth behind. Check it closed, ajar and open, and its line from several heights. Its corners taper into a fold, and inside it is dark and matt. **Closing the mouth, or covering a face with goggles, a helmet or shadow, is not a repair.** The form beneath has to be right when it shows.
- **Teeth** stand in gums, in rows that follow the jaw, uneven, not pure white, in the shapes of the kind (upper and lower differ). Root them where the *finished* surface lies, or they float.

## Joints and poses
Limbs that look broken or hands that look stiff mostly come from here, not from the shape of the skin.
- **Find the cause before correcting.** Lay the skeleton over the bare body (`--params "joints=1"`), then look at shape, rest pose, movement and clothing one by one. Wider sleeves or a new pose only hide it.
- **Never bend twice.** A body modelled with slightly bent arms already has that bend in its rest pose. Recorded movement comes from people with another rest pose: carry over the turn about the real hinge, measured from *this* rest pose, not the copied angles. Otherwise elbows go backwards and fingers curl into hooks. The same goes for lids, jaws and fins that are modelled part way.
- Elbows and knees turn about one axis and never past straight.
- **Hands at rest**: fingers slightly curled, a little more towards the little finger, none hooked, the thumb beside them, left and right not alike. To hold something, close each joint until it touches; angles set by eye never fit.
- **Alive at rest**: breathing, blinks at uneven intervals, now and then a glance in which eyes lead, lids follow and the head comes last. Small, or it looks nervous. Look at lids half shut and shut, from the side too.
- **Turning and starting**: weight goes onto the standing foot first, then hips, chest and head follow one after another while the other foot steps. A body that spins in one piece slides.

## Skin and other surfaces
Three sizes at once, or it looks like plastic, rubber or clay:
- **Large**: areas of different colour, thin or thick skin, and where they meet. The edge of a marking is crisp in one place, broken in another; pale patches with sharp edges all round read as camouflage. Judge colour at playing distance, beside something familiar.
- **Middle**: folds, scars, spots, veins, creases at joints. Few, irregular, with a cause.
- **Fine**: pores, scales, denticles, hair. Seen as a break-up of the highlight more than as colour, and fading with distance.

Roughness varies as well: wet or oily places shine, others are dull. **Too noisy and too smooth are both faults.** When noise is removed, something finer and calmer must take its place. Check with `--shots skin` in slanting light, and look whether the texture is sharp enough for the nearest view the game allows.
Speckles, torn lips and jagged colour edges are often overlapping or stretched texture patches, not the shape: look at the layout before repainting or remodelling.

## Faces that differ, and are still faces
The owner's standard since 2026-12-30, when a third face was refused: chin and jaw far too thin and long, "not a natural human face". It had been made different by stretching one thing far.

- **Convincing first, different second.** Judge each face alone, in grey, bald, from the front, three quarters and the side: would it pass as a passport photograph? Only then put them side by side.
- **Many small differences, none extreme**: skull, length and width of the face, forehead and brow, size, spacing and depth of the eyes, lids, nose, cheekbones, fullness of the cheeks, width and angle of the jaw, chin, lips, ears, fat, age, a little unevenness. A lean face is lean in several places at once, not long in one.
- **Refuse**: stretched faces, pinched jaws, pointed chins, hollow cheeks, wide-drawn mouths, eyes too large, a mask-like stare.
- **Measure before looking**: `run.sh t_sizes` sets twelve sizes of each face beside those of living people (separate for men and women). Everything lies within two spreads of the mean; the refused chin lay 3.7 away. Within the range is necessary, not enough: look as well.
- **Work from photographs** of several real people with that kind of face, never one (no likeness).
- **Mixing**: only faces of the same sex, at most 45% of the second, only faces that passed alone. Look at the middle and the extremes: every pair at the most, each face at its heaviest and oldest. Limit what fails for that face (`full` in `crewcast.js`) instead of forbidding the pair.
- **Body and face belong together**: weight goes to cheeks, under the chin and to the neck too, by a different amount for each person, or a heavy body carries a thin man's head. Age thins the lips and lets lids, cheeks and jaw line sink; it is not only grey hair and wrinkles.
- **Women** have references, skull, proportions and body of their own, and are judged by themselves. Not a smaller man, nothing exaggerated, the same bearing at work.
- **A face at rest**: the jaw a touch open behind closed or nearly closed lips, upper lids on the iris, both eyes on one thing. Shut teeth and wide eyes make a mannequin.
- **Skin** shines by region: nose, forehead and lips a little, cheeks and neck less, never all over. Pores and freckles that sit in the same place on two people betray the copy: shift and thin them for each person.
- **Standing people do not lean back**: the middle of the body lies over the middle of the feet. Check from the side with a plumb line; recorded movement had everybody 5 cm behind.
- **A crowd**: neighbours never share face, hair and tone. Deal from a pack instead of rolling dice, or twins stand side by side.

## Animals
- Fins, tails and wings: broad at the root, one continuous curve, the thickest place in the front third, thin but not paper at the rear edge. Nothing thinner than the grid it is sculpted on, or its edge turns into a saw.
- An animal in a photograph is bent. Match on the stiff front part, and do not take a bent tail for a wrong proportion.
- Swimming and flying: see `animation.md`.

## People
**Begin with the approved foundation, never with a new body.** The green-jersey crew member (`tools/people`, `crewman.js`) is the owner's standard for people in supporting roles. Taken over as they are: mesh and layout, 64 bones and weights, elbow, hand and lid solutions, recorded movements, blinking and gaze, skin and eye materials, attachment points, detail levels, tests. New for each person: face (`FACES` in `refine.py`), build, clothing and equipment (`DRESSED`, `WEAR`), colours, and movements of the role. A repair of something shared goes into the shared source, so that everybody gets it. First-person bodies are class 1 and will need finer hands and skin on the same base.

- An adult is 7 to 7.5 heads tall. The crotch is at about half the height, the wrists level with it, the knees at a little over a quarter. Shoulders of a man are about two heads wide *in height of the head*, those of a woman a little less. A hand covers the face from chin to hairline; a foot is as long as the forearm.
- Head: the eyes lie at **half its height**, not higher; one eye's width between them; the ear between brow and base of the nose, behind the middle of the head seen from the side. The skull is deep: too flat a back of the head is the most common fault.
- The neck leans forwards and is set into the shoulders by a slope of muscle; the arm hangs from the shoulder blade, slightly bent, with the palm to the thigh; the forearm is widest just below the elbow; the lower leg curves back.
- Standing is never symmetrical: weight on one leg, hips and shoulders tilted against each other.
- **Judge a new face or build bare first**, without helmet, goggles, vest and gloves (`--params "set=helmet:0,goggles:0,…"`), then dressed; `--size 1000x1250`, as a person does not fill a wide picture.
- Clothing hangs from shoulders, waist and elbows, folds where it is squeezed and pulls where it is stretched, and has thickness at its edges. It does not follow the skin like paint, and nothing of the body comes through in any pose.
- Equipment is carried by something: rigid things follow one bone and do not stretch with the cloth, straps follow the body closely and run to a real fixing, pads touch. Check it with head and arms at their limits, not only standing.
- Bending: shoulder raised, elbow, wrist, hip and knee at 90 degrees or more. Volume stays; no candy-wrapper twist, no pinched elbow. Fingers curl round what they hold.
- Several people differ in height, build, face, posture and timing, not only in colour. What is told apart only by skin and hair is one man in different paint. See "Faces that differ" above and `docs/character-diversity.md`.
- **Jobs in the same uniform** are told apart by what the work does to them: gloves, rolled sleeves, a tool belt, a radio, grease or paint, goggles up or down. Two such signs each are enough, and they cost no new picture.
- Joints are checked bent, and **from behind as well**: armpit, waistband, hem and cuffs open where nobody looks. Knees, toes and hands on the floor: measure their height, a picture hides 5 cm. Feet that stand must not glide when one movement flows into the next.
- How our people are built and changed: `tools/people/README.md`.
- Do not copy the likeness of a real person.

## Before the skin: questions for the clay
1. Would somebody name the kind, the sex and the rough age, or the exact species, from the clay alone?
2. Which outline differs most from the photograph, and by how much?
3. Where is it a balloon? Where does something look attached?
4. What does the face express?

## Before showing it: answer each with a place in a picture
Head and nose too round, from the front and from above as well? Jaw attached? Expression? Eyes like beads? Teeth or fingers all alike? Forms run into each other as in the photograph? Skin at all three sizes, neither noisy nor bare? Anything hidden instead of solved? "Looks good" is not an answer.
