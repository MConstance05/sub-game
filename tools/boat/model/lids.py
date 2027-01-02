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
    Y = lambda q: y - q; o = r + .045; m.turned([[o, Y(SEAT)], [o, Y(SEAT - .018)], [o - .004, Y(SEAT - .022)]], FACE, 'polished', 64); m.turned([[o - .004, Y(SEAT - .022)], [o - .012, Y(SEAT - .040)], [o - .05, Y(top + .040)], [r * .78, Y(top + .016)], [r * .55, Y(top + .004)], [r * flat, Y(top)], [0, Y(top)]], DARK, 'paint', 56, sharp=45)
def neck(m, r, y, down, steel=STEEL):
    """The way through below the seat, with the groove the claws go into, seen from inside. down: where it ends"""
    Y = lambda q: y - q; a, b = GROOVE
    p = [[r, Y(down)], [r, Y(b + .004)], [r + .018, Y(b)], [r + .018, Y(a)], [r, Y(a - .004)], [r, Y(SEAT + .008)], [r + .006, Y(SEAT)]]; m.turned(p[::-1], steel, 'steel', 64)

# The lower hatch of a trunk. It opens down into the room and folds right back under the ceiling, so its hinge hangs outside the collar and below it. Like every pressure lid it lies against its seat from the
# side it opens to: a ring with claws turns behind lugs on the collar and draws it up against the rubber. Local +z is the side it folds to, y the underside of the collar, r the clear radius.
RIM, AXIS = .05, .20 # how far the lid reaches over the hole, and how far outside the hole its axis lies
PAINT, YELLOW, BOLT, RING = 0xc3c8bd, 0xb9a23a, 0x8b9497, 0xa4aaa8; LUGS = np.arange(10) * np.pi / 5; RODS = np.pi / 2 + np.pi / 5 + np.arange(5) * 2 * np.pi / 5; LOOSE = np.pi / 10 # lugs, rods, and how far the ring turns before the claws are free
def drop_seat(m, r, y):
    """What stays on the collar: the polished seat and the lugs"""
    m.turned([[r, y], [r + .064, y]], FACE, 'polished', 72); m.turned([[r + .0635, y + .0005], [r + .0675, y - .004], [r + .0735, y - .004], [r + .0775, y + .0005]], STEEL, 'steel', 72)
    for a in LUGS:
        with m.push((0, 0, 0), ('y', np.pi / 2 - a)): # +z goes outwards
            m.box(.060, .052, .022, STEEL, 'steel', r=.003, at=(0, y - .026, r + .106)); m.box(.056, .014, .046, STEEL, 'steel', r=.003, at=(0, y - .053, r + .090)); [m.rod(.006, .005, FACE, 'steel', 6, at=(q, y - .063, r + .106)) for q in (-.016, .016)]
def drop_hinge(m, r, y, deep):
    """The bracket that carries the axis. deep: how far under the collar the axis lies"""
    for s in (-1, 1):
        for q in (-.033, .033): m.box(.012, deep + .075, .076, YELLOW, 'paint', r=.004, at=(s * .10 + q, y + (.045 - deep - .030) / 2, r + AXIS + .003))
        m.box(.078, .05, .020, YELLOW, 'paint', r=.004, at=(s * .10, y + .045, r + .172)); [(m.push((s * .10 + q, y + .045, r + .180), ('x', np.pi / 2)), m.rod(.007, .009, BOLT, 'steel', 6), m.pop()) for q in (-.022, .022)]
    with m.push((0, y - deep, r + AXIS), ('z', np.pi / 2)): m.rod(.013, .33, FACE, 'polished', 16, at=(0, -.165, 0)); [m.rod(.021, .012, STEEL, 'steel', 6, at=(0, e * .158 - .006, 0)) for e in (-1, 1)]
    t = np.linspace(0, 1, 90); m.pipe(np.stack([-.045 + .09 * t, y - deep + .024 * np.cos(t * 14 * np.pi), r + AXIS + .024 * np.sin(t * 14 * np.pi)], -1), .0045, 0x3a4044, 'steel', 6, step=1) # the spring that carries most of its weight
def drop_under(m, r, y, deep):
    """The lid itself as it is seen from the room while it is shut"""
    Y = lambda h: y - .003 - h; R = r + RIM - .012
    m.turned([[r * .30, Y(.103)], [r * .55, Y(.094)], [r * .80, Y(.074)], [r - .055, Y(.056)], [r - .035, Y(.046)], [r - .015, Y(.042)], [R - .006, Y(.042)], [R, Y(.036)], [R, Y(0)]], PAINT, 'paint', 72, sharp=40); m.turned([[0, Y(.105)], [r * .30, Y(.103)]], PAINT, 'paint', 72)
    for a in np.arange(20) * np.pi / 10 + .157: m.rod(.007, .007, BOLT, 'steel', 6, at=(np.cos(a) * (r - .018), Y(.045), np.sin(a) * (r - .018)))
    for s in (-1, 1): # the arms: from a pad on the lid out under the collar to the axis
        a, b, c = np.array([r - .15, Y(.100)]), np.array([r + .055, Y(.085)]), np.array([r + AXIS, y - deep])
        for p, q in ((a, b), (b, c)):
            d = q - p; l = np.hypot(*d)
            with m.push((s * .10, (p[1] + q[1]) / 2, (p[0] + q[0]) / 2), ('x', -np.arctan2(d[1], d[0]))): m.box(.042, .034, l + .012, YELLOW, 'paint', r=.006)
        m.box(.064, .05, .11, YELLOW, 'paint', r=.006, at=(s * .10, Y(.071), r - .10)); [m.rod(.008, .008, BOLT, 'steel', 6, at=(s * .10 + e * .0, Y(.121), r - .10 + e * .035)) for e in (-1, 1)]
        with m.push((s * .10, y - deep, r + AXIS), ('z', np.pi / 2)): m.rod(.027, .050, YELLOW, 'paint', 18, at=(0, -.025, 0))
    m.pipe([[-.11, Y(.068), -r + .10], [-.11, Y(.135), -r + .10], [.11, Y(.135), -r + .10], [.11, Y(.068), -r + .10]], .011, YELLOW, 'paint', 8, bend=.025) # a grip
def drop_dogs(m, r, y):
    """The ring with its claws and the rods to the gearbox: they turn together"""
    Y = lambda h: y - .003 - h; R = r + RIM
    m.turned([[R - .012, Y(.047)], [R, Y(.045)], [R, Y(.004)], [R - .011, Y(.003)]], STEEL, 'steel', 72); m.turned([[R - .034, Y(.044)], [R - .032, Y(.047)], [R - .012, Y(.047)]], STEEL, 'steel', 72)
    for a in LUGS:
        with m.push((0, 0, 0), ('y', np.pi / 2 - a)): m.box(.066, .024, .040, STEEL, 'steel', r=.004, at=(0, Y(.026), R + .018))
    for a in RODS:
        with m.push((0, 0, 0), ('y', np.pi / 2 - a)):
            m.pipe([[0, Y(.130), .05], [0, Y(.118), r * .5], [0, Y(.064), R - .024]], .010, FACE, 'polished', 10, step=1); m.box(.036, .024, .034, STEEL, 'steel', r=.004, at=(0, Y(.059), R - .024)); m.rod(.007, .030, FACE, 'steel', 8, at=(0, Y(.066), R - .024)); m.turned([[.010, -.014], [.016, -.014], [.016, .014], [.010, .014]], BRONZE, 'steel', 12, at=(0, Y(.118), r * .5))
    m.turned([[0, Y(.148)], [.056, Y(.148)], [.062, Y(.142)], [.066, Y(.120)], [.080, Y(.116)], [.083, Y(.100)]], 0x59636a, 'paint', 32); [m.rod(.007, .008, STEEL, 'steel', 6, at=(np.cos(a) * .046, Y(.151), np.sin(a) * .046)) for a in np.arange(6) * np.pi / 3]
def drop_wheel(m, r, y):
    Y = lambda h: y - .003 - h; W = .15; th = np.linspace(0, 2 * np.pi, 33)[:-1]; m.pipe([[np.cos(t) * W, Y(.185), np.sin(t) * W] for t in th], .0125, 0xa32418, 'paint', 10, closed=True, step=1)
    m.turned([[0, Y(.202)], [.026, Y(.202)], [.030, Y(.178)], [.015, Y(.172)], [.015, Y(.146)]], 0xa32418, 'paint', 18); m.rod(.009, .010, STEEL, 'steel', 6, at=(0, Y(.206), 0)); [m.pipe([[np.cos(a) * .02, Y(.185), np.sin(a) * .02], [np.cos(a) * W, Y(.185), np.sin(a) * W]], .009, 0xa32418, 'paint', 8, step=1, caps=False) for a in np.arange(5) * 2 * np.pi / 5]
def drop_top(m, r, y, lift=0.0):
    """Its other side: seen from the trunk while it is shut, and from the room once it has folded back. Hollow, so that nothing hangs down then"""
    Y = lambda h: y - .003 - h + lift; R = r + RIM - .012
    m.turned([[R, Y(0)], [r + .032, Y(0)]], RING, 'paint', 72); m.turned([[r + .032, Y(.001)], [r + .029, Y(-.003)], [r + .019, Y(-.003)], [r + .016, Y(.001)]], 0x565c5f, 'rubber', 72); m.turned([[r + .016, Y(0)], [r - .012, Y(0)]], RING, 'paint', 72) # bare steel would show the dark floor: machined, but dull
    m.turned([[r - .012, Y(0)], [r - .018, Y(.010)], [r - .045, Y(.024)], [r * .7, Y(.042)], [r * .4, Y(.052)], [0, Y(.054)]], PAINT, 'paint', 72, sharp=40)
    th = np.linspace(0, 2 * np.pi, 27)[:-1]; m.pipe([[np.cos(t) * .11, Y(.018), np.sin(t) * .11] for t in th], .010, 0xa32418, 'paint', 8, closed=True, step=1); m.turned([[.030, Y(.055)], [.026, Y(.012)], [.020, Y(.008)], [0, Y(.008)]], STEEL, 'steel', 18); [m.pipe([[np.cos(a) * .02, Y(.018), np.sin(a) * .02], [np.cos(a) * .11, Y(.018), np.sin(a) * .11]], .007, 0xa32418, 'paint', 7, step=1, caps=False) for a in np.arange(3) * 2 * np.pi / 3 + .5]
    m.pipe([[-.09, Y(.040), -r * .62], [-.09, Y(.008), -r * .62], [.09, Y(.008), -r * .62], [.09, Y(.040), -r * .62]], .009, YELLOW, 'paint', 8, bend=.018)
