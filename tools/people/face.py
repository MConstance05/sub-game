# face.py: makes the general man a particular one: soft pushes at places of the head, in metres on the 1.79 m figure (left = +x).
# Several faces can be kept here; none is copied from a real person.
from common import *
EYE = np.array((.0348, -.1290, 1.6727))
# place, reach, push; 's' = both sides alike (x mirrored), 'o' = one side only
FACES = {
 'a': [
  ('s', (0, -.158, 1.653), .012, (0, .0022, 0)),        # a lower bridge of the nose
  ('s', (0, -.176, 1.636), .013, (0, .0030, .0008)),    # a shorter tip
  ('s', (.013, -.150, 1.630), .007, (.0011, 0, 0)),     # slightly wider wings
  ('s', (.062, -.098, 1.600), .024, (.0026, 0, 0)),     # a fuller jaw
  ('s', (.050, -.115, 1.630), .020, (.0010, -.0016, 0)),# cheeks less hollow
  ('s', (0, -.146, 1.566), .016, (0, -.0020, -.0010)),  # chin
  ('s', (0, -.158, 1.602), .010, (0, .0012, 0)),        # lips less forward
  ('s', (.0348, -.143, 1.6665), .0062, (0, 0, .0011)),  # lower lid up
  ('s', (.040, -.142, 1.6785), .0060, (0, 0, -.0007)),  # upper lid down on the outer half
  ('s', (.100, -.030, 1.655), .030, (-.0040, 0, 0)),    # ears closer to the head
  ('s', (0, -.157, 1.5885), .0070, (0, .0010, .0012)), ('s', (0, -.158, 1.6060), .0060, (0, .0008, -.0009)),  # thinner lips
  ('s', (.026, -.138, 1.566), .014, (.0014, -.0008, -.0006)),  # a squarer chin
  # no face is even
  ('o', (.004, -.172, 1.634), .018, (.0011, 0, 0)), ('o', (.030, -.150, 1.692), .016, (0, 0, .0012)), ('o', (-.034, -.143, 1.6785), .006, (0, 0, -.0005)),
  ('o', (.026, -.150, 1.596), .012, (0, 0, .0010)), ('o', (-.055, -.100, 1.590), .025, (-.0012, 0, .0004)), ('o', (.010, -.146, 1.570), .018, (.0009, 0, 0)), ('o', (.100, -.030, 1.66), .03, (.0010, 0, .0013)),
 ],
}
def shape(co, name='a'):
    d = np.zeros_like(co)
    for kind, p, r, v in FACES[name]:
        for s in ((1, -1) if kind == 's' and p[0] else (1,)):
            q = np.linalg.norm(co - np.array(p) * (s, 1, 1), axis=1) / r; d += np.exp(-q * q)[:, None] * (np.array(v) * (s, 1, 1))
    return co + d
LIP = lambda x: 1.5971 - .0014 * smooth(.010, .032, np.abs(x))  # height of the line between the lips
def jaw(co):  # how much each point follows the jaw
    x, y, z = np.abs(co[:, 0]), co[:, 1], co[:, 2]; far = smooth(.028, .060, x) + smooth(-.120, -.070, y); wide = .0003 + .022 * np.clip(far, 0, 1)
    w = 1 - smooth(-wide, wide * .6, z - LIP(x) + .010 * np.clip(far, 0, 1)); return w * (1 - smooth(-.075, -.030, y)) * smooth(1.530, 1.562, z + .25 * np.minimum(0, y + .150) * 0)
