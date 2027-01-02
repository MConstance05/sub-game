# The pressure lid of a hatch that people go through, after a photograph of an open deck hatch (Commons, file 613399 of the US Navy): a domed steel lid with a polished face, a rubber ring let into it, and
# under it a ring of bronze claws that a hand wheel turns into a groove of the neck. The hull draws all of it, as it is seen on deck (hull.py); a trunk draws the side seen from below (trunks.py). Both call
# `under`, so the two are the same lid. Heights are measured from the top of the hole; r is the clear radius of the neck.
import numpy as np
SEAT = .17 # how deep under the deck the lid lies on its seat
GROOVE = (.20, .245) # where the claws go into the neck
DARK, FACE, STEEL, BRONZE, GREEN = 0x39424a, 0xb9c0c2, 0x8b9497, 0x7d5c38, 0x4f7265

def under(m, r, y=0.0, wheel=True, seed=3):
    """The side that is seen from below"""
    d = np.random.default_rng(seed); Y = lambda q: y - q; n = 12 if r > .55 else 10; R = r - .035; at = lambda a, q, h: [np.cos(a) * q, Y(h), np.sin(a) * q]
    m.turned([[r - .008, Y(SEAT)], [r + .012, Y(SEAT)]], FACE, 'polished', 64); m.turned([[r + .012, Y(SEAT + .003)], [r + .030, Y(SEAT + .003)]], 0x191b1c, 'rubber', 64); m.turned([[r + .030, Y(SEAT)], [r + .045, Y(SEAT)]], FACE, 'polished', 64)
    m.turned([[R, Y(SEAT + .078)], [R + .004, Y(SEAT + .070)], [R + .004, Y(SEAT + .012)], [r - .008, Y(SEAT)]], STEEL, 'steel', 64) # the ring that carries the claws
    for k in range(n): # claws: bronze, with green where the sea stays on them, each a wedge with a worn upper edge
        a = k * 2 * np.pi / n + .1; h = np.pi / n - .035; old = d.random(); col = GREEN if old > .78 else 0x66604a if old > .55 else BRONZE
        m.turned([[R + .002, Y(SEAT + .074)], [r - .012, Y(SEAT + .070)], [r - .008, Y(SEAT + .052)], [r - .010, Y(SEAT + .026)], [R + .002, Y(SEAT + .018)]], col, 'steel', 8, arc=(a - h, a + h))
        for e in (-1, 1): # the ends of a claw
            b = a + e * h; c, s = np.cos(b), np.sin(b); P = np.array([[c * q, Y(SEAT + v), s * q] for q, v in ((R, .018), (r - .010, .026), (r - .008, .052), (r - .012, .070), (R, .074))]); F = np.array([[0, 1, 2], [0, 2, 3], [0, 3, 4]]); m.add(P, np.tile([-s * e, 0., c * e], (5, 1)), P[:, :2], F if e < 0 else F[:, ::-1], col, 'steel')
        q = at(a, R - .020, SEAT + .078); m.rod(.014, .020, STEEL, 'steel', 12, at=(q[0], q[1] - .020, q[2])); m.rod(.008, .008, STEEL, 'steel', 6, at=(q[0], q[1] - .028, q[2])) # the roller it runs on, and its bolt
    m.turned([[R - .045, Y(SEAT + .040)], [R - .045, Y(SEAT + .074)], [R - .041, Y(SEAT + .078)], [R, Y(SEAT + .078)]], 0x6f787b, 'steel', 64); m.turned([[0, Y(SEAT + .034)], [R * .55, Y(SEAT + .036)], [R - .055, Y(SEAT + .030)], [R - .045, Y(SEAT + .040)]], DARK, 'paint', 56)
    for k in range(6): # webs, and the rods from the gearbox to the ring
        a = k * np.pi / 3 + .30
        with m.push((0, Y(SEAT + .034), 0), ('y', -a)): m.box(R - .15, .030, .012, DARK, 'paint', r=.002, at=((R - .15) / 2 + .09, -.012, 0))
        a += np.pi / 6; m.pipe([at(a, .07, SEAT + .070), at(a, R - .070, SEAT + .070)], .009, STEEL, 'polished', 8, step=1)
        with m.push(at(a, R - .062, SEAT + .070), ('y', -a)): m.box(.030, .022, .030, STEEL, 'steel', r=.003); m.rod(.007, .034, FACE, 'steel', 8, at=(0, -.018, 0))
    m.turned([[0, Y(SEAT + .100)], [.050, Y(SEAT + .100)], [.056, Y(SEAT + .095)], [.060, Y(SEAT + .066)], [.085, Y(SEAT + .060)], [.088, Y(SEAT + .034)]], 0x59636a, 'paint', 28); [m.rod(.007, .008, STEEL, 'steel', 6, at=(np.cos(a) * .074, Y(SEAT + .070), np.sin(a) * .074)) for a in np.arange(6) * np.pi / 3]
    for s in (-1, 1): m.pipe([[s * .09, Y(SEAT + .034), -R * .62], [s * .09, Y(SEAT + .095), -R * .62], [0, Y(SEAT + .095), -R * .62]], .010, 0xb9a23a, 'paint', 8, bend=.02) # a grip to pull it shut by
    if wheel: turn(m, y)
WHEEL = SEAT + .125 # how deep the hand wheel hangs
def turn(m, y=0.0, r=.15):
    th = np.linspace(0, 2 * np.pi, 33); m.pipe([[np.cos(t) * r, y - WHEEL, np.sin(t) * r] for t in th[:-1]], .011, 0x9c2f1c, 'paint', 10, closed=True, step=1); m.turned([[0, y - WHEEL - .014], [.024, y - WHEEL - .014], [.028, y - WHEEL + .008], [.014, y - WHEEL + .012], [.014, y - SEAT - .098]], 0x7b2a1c, 'paint', 16); m.rod(.008, .010, STEEL, 'steel', 6, at=(0, y - WHEEL - .024, 0))
    for a in np.arange(3) * 2 * np.pi / 3 + .4: m.pipe([[np.cos(a) * .02, y - WHEEL, np.sin(a) * .02], [np.cos(a) * r, y - WHEEL, np.sin(a) * r]], .008, 0x9c2f1c, 'paint', 7, step=1, caps=False)
def dome(m, r, y=0.0, top=.055, flat=.35):
    """Its back, under the plate that is flush with the deck, and its edge with the polished face"""
    Y = lambda q: y - q; o = r + .045; m.turned([[o, Y(SEAT)], [o, Y(SEAT - .018)], [o - .004, Y(SEAT - .022)]], FACE, 'polished', 64); m.turned([[o - .004, Y(SEAT - .022)], [o - .012, Y(SEAT - .040)], [o - .05, Y(top + .040)], [r * .78, Y(top + .016)], [r * .55, Y(top + .004)], [r * flat, Y(top)]], DARK, 'paint', 56, sharp=45)
def neck(m, r, y, down, steel=STEEL):
    """The way through below the seat, with the groove the claws go into, seen from inside. down: where it ends"""
    Y = lambda q: y - q; a, b = GROOVE
    p = [[r, Y(down)], [r, Y(b + .004)], [r + .018, Y(b)], [r + .018, Y(a)], [r, Y(a - .004)], [r, Y(SEAT + .008)], [r + .006, Y(SEAT)]]; m.turned(p[::-1], steel, 'steel', 64)
