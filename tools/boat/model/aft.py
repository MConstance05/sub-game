# The after end: reactor compartment with its shielded passage, auxiliary machinery on three decks, engine room. Measures come from next.js, machine shapes from machinery.py.
# Where things are and why: README.md, "The after end"
from machinery import *
D1, D2, D3 = LEVELS
part = lambda m, d, id: (d.parts[id]['box'] if 'box' in d.parts[id] else d.parts[id]['tube'])

def signs(m, z, g, y, l):
    """Plates on a bulkhead: [x, height, text, width, colour, ink]"""
    for x, h, t, w, c, k in l:
        with on(m, z, g, x, h, y, .004): tag(m, t, w, .09, col=c, ink=k, size=min(.036, w / len(t) * 1.55))
def edge(m, d, x0, x1, y, z0, z1, toe=True):
    """The edge of a walkway beside a machine: a girder below, a low board above"""
    n = max(2, int((z1 - z0) / .8)); zz = np.linspace(z0, z1, n); X = lambda q: x0 + (x1 - x0) * (q - z0) / (z1 - z0); P = np.stack([X(zz), 0 * zz + y, zz], -1); m.sweep([[-.012, -.24], [.012, -.24], [.012, 0], [-.012, 0]], P, SEA); m.sweep([[-.05, -.25], [.05, -.25], [.05, -.235], [-.05, -.235]], P, SEA)
    if toe: m.sweep([[-.006, 0], [.006, 0], [.006, .07], [-.006, .07]], P, SEA); m.sweep([[-.007, .07], [.007, .07], [.007, .09], [-.007, .09]], P, K['yellow'])
def under(m, d, y, x0, x1, z0, z1, step=.75):
    """The underside of a walkway and its cross beams; x0, x1: functions of z"""
    sheet(m, d, y - .05, -1, 0xaebfae, 'paint', [(x0, x1)], z0=z0, z1=z1, step=.3)
    for z in np.arange(z0 + .3, z1 - .1, step): a, b = x0(z), x1(z); m.box(b - a, .18, .012, SEA, r=.002, at=((a + b) / 2, y - .14, z), skip='Y'); m.box(b - a, .012, .08, SEA, r=.002, at=((a + b) / 2, y - .235, z))

# ---------------------------------------------------------------- engine room
def turbine(m, d, s):
    """One main turbine, its axis along the boat at x 2.12, y 0.3: steam chest, high and low pressure part, the trunk down to the condenser, bearings, coupling"""
    x, y = s * 2.12, .3; COL = 0x8b9a8d
    with m.part('turbine.' + ('star' if s > 0 else 'port')):
        with lie(m, (x, y, 0)): # its own y is z of the boat
            m.turned([[.26, 41.18], [.30, 41.2], [.30, 41.62], [.26, 41.64]], CAST, 'paint', 32); m.turned([[.0, 41.1], [.2, 41.1], [.2, 41.2]], CAST, 'paint', 24)
            m.turned([[.34, 41.72], [.50, 41.74], [.54, 41.80], [.54, 42.02], [.50, 42.05], [.50, 42.16], [.56, 42.19], [.56, 42.5], [.52, 42.54], [.52, 42.66], [.60, 42.70], [.60, 42.86], [.40, 42.90]], COL, 'paint', 44, sharp=30)
            m.turned([[.40, 42.98], [.66, 43.0], [.70, 43.05], [.70, 43.22], [.78, 43.34], [.85, 43.5], [.85, 43.58], [.88, 43.6], [.88, 43.68], [.85, 43.7], [.85, 44.5], [.88, 44.52], [.88, 44.6], [.85, 44.62], [.85, 44.8], [.72, 45.06], [.66, 45.1], [.40, 45.14]], COL, 'paint', 52, sharp=30)
            m.turned([[.26, 45.2], [.30, 45.22], [.30, 45.5], [.26, 45.52]], CAST, 'paint', 32); m.turned([[.11, 41.6], [.11, 45.9]], BARE, 'polished', 20)
            for q, r, g in ((41.73, .36, -1), (42.89, .42, 1), (42.99, .42, -1), (45.13, .42, 1)): m.turned([[.11, q], [r, q]][::-g], CAST, 'paint', 36); bolts(m, .24, 10, q, .013, .02 * g) # where the shaft comes out of the casing
            for q, R, n in ((42.86, .565, 22), (43.0, .63, 26), (45.1, .63, 26), (41.74, .46, 18)): bolts(m, R, n, q, .015, .022 if q in (42.86, 45.1) else -.022)
            for q in (43.64, 44.56): bolts(m, .868, 44, q - .03, .011, -.016)
        for e in (-1, 1): # the joint between upper and lower half, with its studs
            for a, b, r in ((41.74, 42.88, .55), (43.0, 45.1, .80)):
                m.box(.20, .13, b - a, COL, r=.01, at=(x + e * r, y, (a + b) / 2)); m.box(.202, .006, b - a + .002, 0x3a403d, r=.001, at=(x + e * r, y, (a + b) / 2)); k = int((b - a) / .105)
                for z in np.linspace(a + .06, b - .06, k): m.rod(.023, .05, IRON, n=6, at=(x + e * (r + .045), y + .065, z)); m.rod(.014, .078, BARE, n=8, at=(x + e * (r + .045), y + .065, z)); m.rod(.023, .04, IRON, n=6, at=(x + e * (r + .045), y - .105, z))
        for z, h in ((41.41, .5), (45.36, .5)): # bearings on their pedestals
            m.box(.74, .74, .36, CAST, r=.02, at=(x, y - .42, z)); m.box(.76, .07, .38, CAST, r=.008, at=(x, y, z)); [m.rod(.022, .05, IRON, n=6, at=(x + e * .33, y + .035, z + q)) for e in (-1, 1) for q in (-.11, .11)]; m.rod(.05, .06, CAST, 'paint', 14, at=(x, y + .29, z))
            with m.push((x, y + .35, z)): m.rod(.022, .05, K['brass'], n=10); m.turned([[.018, .05], [.018, .11]], 0x8aa0a0, 'gloss', 12); m.rod(.022, .02, K['brass'], n=10, at=(0, .11, 0)) # oil sight glass
            for e in (-1, 1): m.pipe([[x + e * .30, y + .10, z], [x + e * .46, y + .10, z], [x + e * .46, y - .62 - .05 * e, z], [x + e * .46, y - .62 - .05 * e, z + .2]], .018, K['yellow'] if e > 0 else SEA, 'paint', 9, bend=.05)
        for e in (-1, 1): m.pipe([[x + e * .46, y - .62 - .05 * e, 41.45], [x + e * .46, y - .62 - .05 * e, 45.9], [x + e * .3, y - .5, 46.15]], .024, K['yellow'] if e > 0 else SEA, 'paint', 10, bend=.06)
        # steam chest above the high pressure part: a casting with four valves that open one after another, moved by a bar
        m.box(.62, .30, .86, COL, r=.05, at=(x, y + .70, 42.28)); m.box(.70, .05, .94, COL, r=.01, at=(x, y + .86, 42.28)); row(m, [x - .31, y + .885, 41.87], [x - .31, y + .885, 42.69], 9, .014, .022); row(m, [x + .31, y + .885, 41.87], [x + .31, y + .885, 42.69], 9, .014, .022); m.box(.44, .22, .7, COL, r=.03, at=(x, y + .52, 42.28))
        for k in range(4):
            z = 41.98 + k * .20; m.turned([[.075, 0], [.075, .09], [.05, .10], [.05, .17], [.03, .18], [.03, .19], [0, .19]], COL, 'paint', 16, at=(x, y + .885, z)); m.rod(.013, .34, BARE, 'polished', 8, at=(x, y + 1.05, z)); m.turned([[.055, 0], [.055, .012], [.042, .014], [.042, .15], [.055, .152], [.055, .165]], GUARD, 'steel', 12, at=(x, y + 1.09, z)) # springs
        m.box(.09, .06, .84, IRON, r=.008, at=(x, y + 1.36, 42.28)); 
        for e in (-1, 1): m.rod(.02, .46, BARE, 'steel', 10, at=(x, y + .89, 42.28 + e * .40)); m.rod(.05, .09, IRON, 'paint', 12, at=(x, y + .87, 42.28 + e * .40))
        with lie(m, (x - s * .05, y + 1.36, 41.55)): m.rod(.085, .22, BRONZE, 'paint', 18); m.rod(.03, .36, BARE, 'polished', 10)
        # crossover from the high to the low pressure part, lagged; drains; lifting eyes; thermometers; the plate of the maker
        lagged(m, [[x - s * .0, y + .50, 42.78], [x, y + .92, 42.98], [x, y + 1.0, 43.35], [x, y + .78, 43.75]], .15, every=.3)
        m.pipe([[x, y + .87, 43.9], [x, y + .87, 45.02], [x, y + .68, 45.16], [x, y + .30, 45.3]], .013, BARE, 'steel', 7, bend=.05); [m.box(.05, .03, .03, BARE, 'steel', r=.003, at=(x, y + .862, q)) for q in (44.0, 44.4, 44.8)]
        for z in (43.9, 44.9): m.pipe([[x - .06, y + .80, z], [x - .06, y + .93, z], [x + .06, y + .93, z], [x + .06, y + .80, z]], .016, BARE, 'steel', 8, bend=.05)
        for z, e in ((43.3, -s), (44.1, -s), (44.75, -s)):
            a = np.radians(52)
            with m.push((x + e * np.cos(a) * .84, y + np.sin(a) * .84, z), ('z', -e * (np.pi / 2 - a))): m.rod(.018, .07, K['brass'], n=8); m.box(.05, .12, .03, 0x2a2e31, 'plastic', r=.006, at=(0, .12, 0))
            q = np.array([x + e * np.cos(a) * 1.0, y + np.sin(a) * 1.0, z]); m.pipe([q, q + [e * .04, .06, .0], [x + e * .12, y + .94, z + .1], [x + e * .03, y + .87, z + .12]], .006, K['cable'], 'rubber', 5, bend=.04)
        with m.push((x - s * .89, y + .30, 44.05), ('y', -s * np.pi / 2), ('x', -.35)): m.box(.34, .20, .004, K['brass'], 'steel', r=.001); m.word('MAIN TURBINE  ' + ('STARBOARD' if s > 0 else 'PORT'), .022, at=(0, .06, .003), ink=0x15181a); m.word('12 200 KW   SER 0' + ('2' if s > 0 else '1'), .016, at=(0, .015, .003), ink=0x15181a); m.word('KEEP HANDS CLEAR OF COUPLING', .014, at=(0, -.05, .003), ink=0x15181a)
        # down to the condenser
        m.box(1.24, 1.05, 1.5, COL, r=.03, at=(x - s * .04, -.92, 44.1)); m.box(1.36, .07, 1.62, COL, r=.008, at=(x - s * .04, -.62, 44.1)); [m.box(.02, .8, .10, COL, r=.003, at=(x - s * .04 - s * .65, -1.05, 43.55 + k * .275)) for k in range(5)]
        for e in (-.6, .6): row(m, [x - s * .04 + e * 1.08, -.585, 43.4], [x - s * .04 + e * 1.08, -.585, 44.8], 13, .015, .024)
        for z in (41.5, 42.5, 45.5): m.box(1.3, .24, .22, IRON, r=.01, at=(x, -.86, z)) # the raft that carries all of it
        for e in (-1, 1): m.box(.16, .30, 4.5, IRON, r=.01, at=(x + e * .58, -.86, 43.5)) if e == s else m.box(.14, .2, 4.5, IRON, r=.01, at=(x + e * .66, -.86, 43.5))
        mounts(m, [(x + e * .58, z) for e in (-1, 1) for z in (41.5, 42.5, 45.5)], -1.10)
        # coupling behind its guard, and the first pinion
        with lie(m, (x, y, 45.55)):
            m.turned([[.11, .0], [.24, .01], [.25, .03], [.25, .07], [.13, .08], [.13, .24], [.25, .25], [.25, .29], [.24, .31], [.11, .32]], BARE, 'polished', 30); bolts(m, .2, 12, .29, .014, .02)
            m.turned([[.34, .0], [.36, .0], [.36, .36], [.34, .36]], GUARD, 'grille', 30, arc=(np.pi * .5, np.pi * 2.5))
        m.box(.62, .7, .04, IRON, r=.005, at=(x, y - .25, 45.90))

def condenser(m, d, s):
    x, y = s * 1.95, -2.4; COL = 0x869a8a
    with m.part('condenser.' + ('star' if s > 0 else 'port')):
        with lie(m, (x, y, 0)):
            m.turned([[0, 41.02], [.3, 41.04], [.62, 41.12], [.84, 41.28], [.90, 41.42], [.90, 41.72]], COL, 'paint', 48, sharp=50); joint(m, .90, 41.77, COL, over=1.05, t=.05, n=44, s=48); m.turned([[.90, 41.82], [.90, 42.6], [.935, 42.61], [.935, 42.66], [.90, 42.67], [.90, 44.7], [.935, 44.71], [.935, 44.76], [.90, 44.77], [.90, 45.66]], COL, 'paint', 48); joint(m, .90, 45.71, COL, over=1.05, t=.05, n=44, s=48); m.turned([[.90, 45.76], [.90, 46.0], [.82, 46.16], [.6, 46.3], [.3, 46.37], [0, 46.38]], COL, 'paint', 48, sharp=50)
        for a in (-.45, .45): # covers for cleaning the tubes
            with lie(m, (x + a, y + .28, 41.06 + abs(a) * .1)): m.turned([[0, -.03], [.15, -.03], [.16, -.02], [.16, .1]], CAST, 'paint', 24); bolts(m, .135, 10, -.03, .012, -.02); m.pipe([[-.05, -.03, 0], [-.05, -.08, 0], [.05, -.08, 0], [.05, -.03, 0]], .008, BARE, 'steel', 6, bend=.02)
        for z in (42.35, 43.7, 45.1): m.plate([(-.95, -1.02), (.95, -1.02), (.95, -.5), (.84, -.42)] + [(.90 * np.cos(t), .90 * np.sin(t)) for t in np.radians(np.linspace(-25, -155, 15))] + [(-.84, -.42), (-.95, -.5)], .05, IRON, at=(x, y, z))
        # sea water in and out through the hull, each with a large valve
        for k, (yy, zz) in enumerate(((-2.95, 41.55), (-2.0, 42.1))):
            X = float(d.half(yy, zz, .12)); m.pipe([[x + s * .8, yy, zz], [s * (X + .1), yy, zz]], .19, 0x6f8f7c, 'paint', 22)
            with m.push((s * 3.35, yy, zz), ('y', np.pi / 2)): stopvalve(m, .17, 0x6f8f7c, motor=k == 0) if k == 0 else joint(m, .19)
        with m.push((x - s * .905, y + .2, 43.2), ('y', -s * np.pi / 2)): m.box(.5, .12, .004, K['white'], 'plastic', r=.001); m.word('CONDENSER ' + ('STBD' if s > 0 else 'PORT'), .05, at=(0, 0, .003), ink=0x15181a)
        # gauge glass that shows how high the water stands
        with m.push((x - s * .93, y - .1, 42.1)): m.rod(.016, .6, 0x9fb7b7, 'gloss', 10, at=(0, 0, 0)); [m.box(.07, .05, .05, K['brass'], 'steel', r=.006, at=(s * .02, q, 0)) for q in (0, .6)]
        m.pipe([[x - s * .2, y - .9, 44.3], [x - s * .2, y - 1.15, 44.3], [x - s * .2, y - 1.15, 41.3], [s * 3.15, y - .75, 40.6], [s * 3.15, D3 - .4, 40.1], [s * 3.15, D3 + .345, 40.1]], .07, SEA, 'paint', 14, bend=.14)

def generator(m, d, s):
    (a, b, r) = part(m, d, 'generator.' + ('star' if s > 0 else 'port')); x, y = a[0], a[1]
    with m.part('generator.' + ('star' if s > 0 else 'port')):
        with lie(m, (x, y, 0)):
            m.turned([[0, 47.32], [.2, 47.33], [.36, 47.4], [.42, 47.5], [.42, 47.72], [.48, 47.8], [.48, 48.1], [.3, 48.2]], 0x8b9a8d, 'paint', 36, sharp=40); m.turned([[.12, 48.2], [.12, 48.42]], BARE, 'polished', 18); m.turned([[.3, 48.42], [.5, 48.44], [.53, 48.5], [.53, 49.66], [.5, 49.72], [.3, 49.76], [0, 49.77]], 0x7d8b92, 'paint', 40, sharp=30); [m.turned([[.535, q], [.55, q + .005], [.55, q + .025], [.535, q + .03]], 0x7d8b92, 'paint', 40) for q in (48.6, 49.0, 49.4)]; bolts(m, .47, 20, 48.44, .012, -.018)
        m.box(.72, .2, 1.0, 0x7d8b92, r=.02, at=(x, y + .50, 49.08)); m.box(.7, .5, .3, 0x7d8b92, r=.02, at=(x - s * .55, y, 49.2))
        m.box(1.0, .16, 2.4, IRON, r=.01, at=(x, y - .58, 48.55)); mounts(m, [(x + e * .4, z) for e in (-1, 1) for z in (47.6, 48.5, 49.5)], y - .76)
        for k in range(3): m.pipe([[x - s * .8, y - .1 + k * .12, 49.2], [x - s * .95, y - .1 + k * .12, 49.2], [x - s * .95, y + .8, 49.9 - k * .1]], .032, K['cable'], 'rubber', 9, bend=.1)

def gearbox(m, d):
    """Both turbines turn one shaft: a welded case with rounded covers over the wheels, looked at from both sides and from the bridge behind it"""
    COL = 0x87958a; z0, z1 = 46.95, 49.35
    with m.part('gear'):
        m.box(3.56, 1.55, z1 - z0, COL, r=.03, at=(0, -.90, (z0 + z1) / 2)); m.box(3.68, .10, z1 - z0 + .06, COL, r=.01, at=(0, -.10, (z0 + z1) / 2))
        arc = lambda cx, cy, r, a, b, n: [(cx + r * np.cos(t), cy + r * np.sin(t)) for t in np.radians(np.linspace(a, b, n))]
        o = [(1.74, -.06), (1.74, .28)] + arc(1.20, .32, .54, 0, 62, 8) + arc(0, .12, 1.36, 42, 138, 20) + arc(-1.20, .32, .54, 118, 180, 8) + [(-1.74, .28), (-1.74, -.06)]; m.plate(o, z1 - z0 - .5, COL, at=(0, 0, z0 + .25), sharp=28)
        big = [(x * 1.035, y * 1.03 if y > 0 else y) for x, y in o]
        for z in (z0 + .22, 48.1, z1 - .28): m.plate(big, .06, COL, at=(0, 0, z), sharp=28) # its stiffening frames
        for f, g in ((z0 + .25, -1), (z1 - .25, 1)): # covers of the bearings on both ends
            for x, y, r in ((0, .0, .46), (1.20, .32, .26), (-1.20, .32, .26), (.62, .85, .17), (-.62, .85, .17)):
                with lie(m, (x, y, f)): m.turned([[r, -.14], [r, .14]], COL, 'paint', 32); q = .14 * g; m.turned([[0, q], [r * .9, q], [r, q - g * .02]][::(1 if g < 0 else -1)], CAST, 'paint', 32); bolts(m, r * .82, 12 if r > .2 else 8, q, .016 if r > .2 else .012, .024 * g); m.turned([[r * .3, q + g * .001], [r * .3, q + g * .05], [0, q + g * .05]][::(1 if g > 0 else -1)], CAST, 'paint', 20)
        for s in (-1, 1): # inspection covers one can open, and the oil pipes to every bearing
            for z in (47.62, 48.62):
                a = np.radians(66)
                with m.push((s * np.cos(a) * 1.37, .12 + np.sin(a) * 1.37, z), ('z', -s * (np.pi / 2 - a))): m.box(.50, .05, .56, CAST, r=.01, at=(0, .01, 0)); [m.rod(.014, .02, K['steel'], n=6, at=(u, .034, v)) for u in (-.21, 0, .21) for v in (-.24, .24)]; [m.rod(.014, .02, K['steel'], n=6, at=(u, .034, v)) for u in (-.21, .21) for v in (-.08, .08)]; m.pipe([[-.1, .03, 0], [-.1, .09, 0], [.1, .09, 0], [.1, .03, 0]], .011, BARE, 'steel', 8, bend=.03)
            m.pipe([[s * 1.66, -.5, 46.9], [s * 1.66, .66, 46.9], [s * 1.2, .92, 46.9], [s * .2, .92, 46.9]], .035, K['yellow'], 'paint', 12, bend=.09); [m.pipe([[x * s, .92, 46.9], [x * s, y, 46.9], [x * s, y, 47.12]], .018, K['yellow'], 'paint', 9, bend=.04) for x, y in ((1.2, .66), (.62, 1.06), (.28, .5))]
            m.box(.44, .7, .46, COL, r=.03, at=(s * 1.52, .15, 46.70)); m.box(1.30, .84, .36, COL, r=.03, at=(s * 2.02, .28, 46.26)); m.box(1.36, .05, .42, COL, r=.008, at=(s * 2.02, .30, 46.26)); row(m, [s * 1.45, .325, 46.08], [s * 2.6, .325, 46.08], 8, .015, .022); row(m, [s * 1.45, .325, 46.44], [s * 2.6, .325, 46.44], 8, .015, .022)
            with lie(m, (s * 2.12, .3, 46.44)): m.turned([[.24, 0], [.24, .05], [.2, .06], [0, .06]], CAST, 'paint', 28); bolts(m, .2, 10, .055, .013, .02)
            with m.push((s * 1.765, .30, 48.1 + .55), ('y', s * np.pi / 2)): m.box(.4, .15, .004, K['brass'], 'steel', r=.001); m.word('REDUCTION GEAR', .034, at=(0, .025, .003), ink=0x15181a); m.word('SPEED 7 : 1   OIL ISO 68', .02, at=(0, -.035, .003), ink=0x15181a)
            row(m, [s * 1.79, -.05, z0 + .1], [s * 1.79, -.05, z1 - .1], 16, .02, .035)
            for k in range(4): # thermometers of the bearings
                with m.push((s * (1.76), .16, 47.3 + k * .17), ('y', s * np.pi / 2)): gauge(m, .05, turn=.4 + .05 * k, name='C')
        m.turned([[.09, 0], [.09, .03], [.05, .035], [.05, .10], [.10, .12], [.11, .18], [.08, .21], [0, .215]], IRON, 'paint', 18, at=(0, 1.535, 48.45)); m.box(.24, .03, .24, COL, r=.006, at=(0, 1.525, 48.45)) # breather
        with m.push((.0, 1.50, 47.55)): m.box(.34, .10, .34, CAST, r=.012); m.rod(.05, .20, CAST, 'paint', 14, at=(0, .04, 0)); [m.pipe([[np.cos(t) * .05, .2, np.sin(t) * .05], [np.cos(t) * .16, .2, np.sin(t) * .16]], .012, BARE, 'steel', 8) for t in np.arange(4) * np.pi / 2]
    mounts(m, [(x, z) for x in (-1.5, 1.5) for z in (47.2, 48.15, 49.1)], -1.84, .15)

def shafting(m, d):
    """The shaft with its couplings, the thrust bearing, the emergency motor round it, and the gland where it leaves the boat. What turns is one moving piece"""
    with m.part('shaft'), m.mover('shaft', (0, 0, 52), (0, 0, 1)):
        with lie(m, (0, 0, 0)):
            m.turned([[.20, 49.5], [.20, 50.15], [.22, 50.2], [.40, 50.21], [.41, 50.23], [.41, 50.30], [.41, 50.38], [.40, 50.40], [.22, 50.41], [.20, 50.46], [.20, 53.9]], BARE, 'polished', 40); bolts(m, .32, 12, 50.40, .026, .04, IRON); bolts(m, .32, 12, 50.21, .026, -.04, IRON)
        for a in range(2): # two stripes of paint let one see that it turns
            with m.push((0, 0, 52.35), ('z', a * np.pi)): m.box(.07, .003, .5, K['yellow'] if a else 0xd8d8d0, 'plastic', r=.001, at=(0, .2005, 0))
        with lie(m, (0, 0, 0)): bolts(m, .215, 8, 52.05, .012, .05, K['brass'])
    with m.part('shaft'):
        for z in (49.75, 52.95): m.box(.95, .62, .36, CAST, r=.03, at=(0, -.34, z)); [m.box(.95 - .0, .05, .36, CAST, r=.006, at=(0, -.02, z))]
        with lie(m, (0, 0, 52.78)): m.turned([[.22, 0], [.33, .01], [.34, .03], [.34, .32], [.33, .34], [.22, .35]], CAST, 'paint', 36); bolts(m, .285, 10, .0, .014, -.02)
        with lie(m, (0, 0, 53.45)): m.turned([[.21, 0], [.30, 0], [.30, .08], [.44, .09], [.46, .11], [.46, .2], [.60, .21], [.62, .24], [.62, .46]], BRONZE, 'paint', 40); bolts(m, .38, 12, .09, .018, -.05); bolts(m, .54, 16, .21, .018, -.03)
        for a in (40, 140, 220, 320): t = np.radians(a); m.pipe([[np.cos(t) * .40, np.sin(t) * .40, 53.5], [np.cos(t) * .75, np.sin(t) * .75, 53.3], [np.cos(t) * 1.1, np.sin(t) * 1.1, 53.3]], .022, SEA, 'paint', 9, bend=.08)
    with m.part('motor'): # the ring motor that turns the shaft when there is no steam
        with lie(m, (0, 0, 51.06)):
            m.turned([[.28, 0], [.60, .01], [.68, .05], [.70, .09], [.70, .13], [.64, .15], [.64, .60], [.70, .62], [.70, .66], [.68, .70], [.60, .74], [.28, .75]], 0x6d7f8c, 'paint', 48, sharp=30); bolts(m, .655, 20, .03, .013, -.02); bolts(m, .52, 12, .012, .011, -.018)
            for a in np.arange(40) * 2 * np.pi / 40:
                with m.push((0, .375, 0), ('y', a)): m.box(.05, .42, .014, 0x6d7f8c, r=.001, at=(.66, 0, 0), skip='xyY')
        m.box(.36, .26, .3, 0x6d7f8c, r=.012, at=(-.62, .46, 51.42)); m.box(1.5, .16, .8, IRON, r=.01, at=(0, -.72, 51.43)); mounts(m, [(x, 51.43) for x in (-.6, .6)], -.90)
        with m.push((0, .702, 51.43), UP, ('z', np.pi)): m.box(.5, .1, .004, K['white'], 'plastic', r=.001); m.word('EMERGENCY PROPULSION', .034, at=(0, 0, .003), ink=0x15181a)
        for k in range(3): m.pipe([[-.80, .42 + k * .05, 51.35 + k * .07], [-1.3, .42 + k * .05, 51.35 + k * .07], [-1.5, .9, 51.3 + k * .07], [-1.55, 1.8, 51.0 + k * .07], [-2.2, 2.7, 49.6]], .024, K['cable'], 'rubber', 8, bend=.16)

def rams(m, d):
    """What moves rudders and stern planes: pairs of hydraulic cylinders along the boat, the crossheads, and their valve blocks on the hull"""
    for s in (-1, 1): # the manifolds between the hoses and the valves
        m.box(.14, .46, 1.05, BRONZE, r=.015, at=(s * 2.03, 1.13, 52.0)); m.box(.9, .05, .9, IRON, r=.005, at=(s * 2.45, .88, 52.0)); [m.pipe([[s * 2.1, 1.3, 51.7 + k * .2], [s * 2.3, 1.42, 51.7 + k * .2], [s * 2.55, 1.75, 51.8 + k * .15]], .014, BARE, 'steel', 7, bend=.05) for k in range(4)]
    for s, id, name in ((-1, 'rams.port', 'RUDDER'), (1, 'rams.star', 'STERN PLANES')):
        x = s * 1.08
        with m.part(id):
            for y in (-.34, .24):
                with lie(m, (x, y, 51.95)): m.turned([[0, 0], [.10, 0], [.17, .01], [.19, .03], [.19, .10], [.15, .11], [.15, .86], [.19, .87], [.19, .96], [.17, .98], [.09, .985], [.09, 1.02]], 0x7f9a86, 'paint', 32); m.turned([[.065, 1.0], [.065, 1.5]], BARE, 'polished', 22); m.turned([[.11, 1.44], [.12, 1.45], [.12, 1.6], [.11, 1.62], [0, 1.62]], CAST, 'paint', 24); bolts(m, .165, 8, .10, .014, .03); bolts(m, .165, 8, .87, .014, -.03)
                for z in (52.06, 52.86): m.rod(.03, .07, K['steel'], n=6, at=(x, y + .17, z)); hose(m, [x, y + .25, z], [s * 1.95, 1.15 + y * .4, z - .45], .22, .024, (0, 1, 0), (-s, -.4, 0))
                with m.push((x - s * .19, y, 52.42), ('y', -s * np.pi / 2)): tag(m, name, .30, .06)
            m.box(.14, .86, .16, CAST, r=.02, at=(x, -.05, 53.5)); m.box(.46, .9, .06, IRON, r=.01, at=(x, -.05, 52.0)); m.box(.5, .12, 1.3, IRON, r=.01, at=(x, -.60, 52.5))
            with at_hull(m, d, 52.15, .62 if s > 0 else np.pi - .62, .36): m.box(1.0, .9, .02, SEA, r=.004, at=(0, 0, -.01)); [m.box(.05, .05, .2, IRON, r=.004, at=(q, h, -.1)) for q in (-.4, .4) for h in (-.35, .35)]; block(m, .80, .40, 11 if s > 0 else 12)
            with m.push((s * 1.0, 1.35, 53.78), ('y', np.pi)): m.box(1.1, .95, .02, SEA, r=.004, at=(0, 0, -.01)); [m.box(.05, .05, .14, IRON, r=.004, at=(q, h, -.08)) for q in (-.45, .45) for h in (-.4, .4)]; block(m, .9, .44, 13 if s > 0 else 14)

def winch(m, d):
    with m.part('winch'):
        x, y, z = 1.22, 2.80, 51.0; R = .40
        with lie(m, (x - .42, y, z), 'x'):
            m.turned([[.12, 0], [R + .03, 0], [R + .05, .015], [R + .03, .03], [.27, .032]], CAST, 'paint', 44); m.turned([[.27, .80], [R + .03, .802], [R + .05, .817], [R + .03, .832], [.12, .832]], CAST, 'paint', 44)
            for k in range(20): m.turned([[R - .05, .035 + k * .0382], [R - .032, .045 + k * .0382], [R - .032, .062 + k * .0382], [R - .05, .0725 + k * .0382]], 0x17191a, 'rubber', 40)
            m.turned([[0, -.24], [.12, -.24], [.14, -.22], [.14, -.05], [.2, -.04], [.2, 0]], BRONZE, 'paint', 24); m.turned([[.09, .83], [.09, .95], [0, .95]], BARE, 'steel', 18)
        for e in (-.52, .50): m.plate([(-.44, -.44), (.44, -.44), (.44, -.30), (.14, .16), (-.14, .16), (-.44, -.30)], .03, IRON, 'paint', 'zy', at=(x + e, y, z)); m.box(.05, 1.1, .08, IRON, r=.004, at=(x + e + .015, y + .62, z)) if e < 0 else None
        m.box(1.1, .05, .1, IRON, r=.005, at=(x, y - .42, z - .38)); m.box(1.1, .05, .1, IRON, r=.005, at=(x, y - .42, z + .38)); m.pipe([[x - .5, y + .05, z - .47], [x + .5, y + .05, z - .47]], .016, BARE, 'polished', 10); m.box(.1, .12, .08, BRONZE, r=.01, at=(x + .1, y + .05, z - .47))
        with m.push((x, y - .42, z - .435), ('y', np.pi)): tag(m, 'TOWED SONAR', .34, .05)
    with m.part('array.tube'): m.pipe([[1.35, 3.05, 51.4], [1.4, 3.1, 51.8], [1.75, 2.9, 52.6], [2.2, 2.55, 53.9]], .10, CAST, 'paint', 18, bend=.3)
    m.pipe([[1.3, 3.14, 51.15], [1.35, 3.05, 51.45]], .022, 0x17191a, 'rubber', 8)

def control(m, d):
    """Engine control: a desk with the two throttle wheels and displays towards the way, the main switchboard behind it"""
    x, y, zc, w, h, l = part(m, d, 'switches'); z0, z1 = zc - l / 2, zc + l / 2; x0, x1 = x - w / 2, x + w / 2
    with m.part('switches'):
        for k in range(3):
            with m.push((x0 + .58 + k * .575, D2, z0 + .62)): unit_board(m, .565, 1.94, l - .64, ['MAIN BUS PORT', 'BUS TIE', 'MAIN BUS STBD'][k], 30 + k)
        board_rail(m, x0 + .34, x1 - .04, D2 + 1.0, z1); m.box(w - .3, 1.95, .60, 0xa9b1a8, r=.01, at=(x + .15, D2 + .975, z0 + .31))
        with m.push((x0, D2, (z0 + z1) / 2), ('y', -np.pi / 2)): # seen from the way: x to the right, z towards the person
            W = l; m.box(W, .74, .30, K['cheek'], r=.01, at=(0, .37, -.16)); m.box(W - .02, .07, .01, K['dark'], at=(0, .04, -.008)); m.plate([(-.3, .74), (.0, .74), (.0, .80), (-.16, .96), (-.22, 1.94), (-.3, 1.94)], W, K['graphite'], plane='zy', at=(-W / 2, 0, 0)); m.cell = .1
            with m.push((-.0, 1.50, -.176), ('x', -.06)): 
                with m.push((-.29, .17, .0)): monitor(m, 'engine.0', .54, .38, .03, handles=False, buttons=False)
                with m.push((.29, .17, .0)): monitor(m, 'engine.1', .54, .38, .03, handles=False, buttons=False)
            for q in range(6):
                with m.push((-.48 + q * .19, 1.345 - .09, -.178), ('x', -.06)): gauge(m, .068, turn=[.62, .6, .35, .7, .5, .45][q], name=['BAR', 'BAR', 'RPM', 'C', 'BAR', 'KW'][q]); m.word(['STEAM PORT', 'STEAM STBD', 'SHAFT', 'OIL', 'VACUUM', 'LOAD'][q], .016, at=(0, -.088, .002), ink=0xe8e4d8)
            with m.push((0, .88, -.08), ('x', np.arctan2(.16, .16))):
                for s in (-1, 1): # the throttles
                    with m.mover('throttle.' + ('star' if s > 0 else 'port'), (s * .27, .075, .0), (0, 1, 0)):
                        with m.push((s * .27, .075, .0)): wheel(m, .15, 0x1d2022, 5); m.turned([[.05, .012], [.05, .03], [0, .032]], K['brass'], 'steel', 18); m.rod(.012, .05, K['brass'], n=10, at=(.13, .01, 0))
                    with m.push((s * .27, 0, 0)): m.rod(.022, .075, BARE, 'polished', 14)
                    with m.push((s * .27, .003, .088 + .012), UP): m.word('AHEAD  ' + ('STBD' if s > 0 else 'PORT'), .016, ink=0xe8e4d8)
                for j in range(3):
                    with m.push((-.045 + j * .045, .003, -.05)): push(m, [0x6a2018, 0x3a3f42, 0x3a3f42][j], .03, [0xff5a45, 0x59e08a, 0xffb340][j])
                    with m.push((-.045 + j * .045, .002, .01)): toggle(m, guard=j == 0, up=j != 1)
                with m.push((0, .003, .06), UP): m.word('TRIP   OIL   TURN', .010, ink=0xd8dcd8)
            m.cell = .14
            with m.push((-.05 + W / 2 - .05, .58, .0)): phone(m, cord=False)
            m.pipe([[-W / 2 + .06, .70, 0], [-W / 2 + .06, .70, .06], [W / 2 - .24, .70, .06], [W / 2 - .24, .70, 0]], .014, K['dark'], 'rubber', 9, bend=.03)
            m.box(.3, .4, .012, 0x33393d, r=.004, at=(-.2, .34, -.004)); [m.box(.24, .008, .005, K['dark'], 'plastic', r=.001, at=(-.2, .24 + j * .022, .004)) for j in range(8)]

def oil(m, d):
    x, y, z, w, h, l = part(m, d, 'lube'); x0 = x - w / 2
    with m.part('lube'):
        with m.push((x0 + .42, D2, z)): m.turned([[0, .12], [.3, .13], [.38, .2], [.38, 1.42], [.3, 1.52], [0, 1.56]], SEA, 'paint', 36, sharp=50); m.turned([[.382, .9], [.382, 1.0]], K['yellow'], 'paint', 36); [m.box(.06, .2, .06, IRON, r=.004, at=(a * .26, .08, b * .26)) for a in (-1, 1) for b in (-1, 1)]; m.rod(.06, .12, SEA, 'paint', 14, at=(0, 1.54, 0)); m.word('LUBE OIL', .07, at=(0, 1.12, .386), ink=0x15181a); m.rod(.014, .9, 0xa88a3a, 'gloss', 10, at=(.27, .35, .29)); [m.box(.05, .05, .07, K['brass'], 'steel', r=.005, at=(.27, q, .29)) for q in (.33, 1.27)]
        with m.push((x0 + 1.12, D2, z + .24)): pump(m, .15, .38, name='OIL 1')
        with m.push((x0 + 1.12, D2, z - .27)): pump(m, .15, .38, name='OIL 2')
        with lie(m, (x0 + 1.05, D2 + 1.45, z - .5)): m.turned([[0, 0], [.10, .01], [.15, .05], [.15, .12]], SEA, 'paint', 24); joint(m, .15, .14, SEA, n=12); m.turned([[.15, .17], [.15, .86]], SEA, 'paint', 24); joint(m, .15, .88, SEA, n=12); m.turned([[.15, .9], [.14, .97], [0, 1.0]], SEA, 'paint', 24)
        for q in (-.3, .3): m.box(.05, .5, .05, IRON, r=.004, at=(x0 + 1.05, D2 + 1.1, z + q)); m.pipe([[x0 + 1.27, D2 + .25, z + q * .85], [x0 + 1.34, D2 + .25, z + q * .85], [x0 + 1.34, D2 + 1.3, z + q * .85], [x0 + 1.15, D2 + 1.4, z + q * .85]], .035, K['yellow'], 'paint', 12, bend=.08)

def feed(m, d):
    for s in (-1, 1):
        x, y, z, w, h, l = part(m, d, 'feed.' + ('star' if s > 0 else 'port'))
        with m.part('feed.' + ('star' if s > 0 else 'port')):
            m.box(w, .10, l - .1, IRON, r=.008, at=(x, D3 + .05, z)); m.pipe([[x - .3, D3 + .345, 40.1], [x + .3, D3 + .345, 40.1]], .072, SEA, 'paint', 14)
            for q in (-.3, .3):
                with m.push((x + q, D3 + .10, z + .08), ('y', np.pi / 2)): pump(m, .17, .46, name='FEED ' + ('1' if q < 0 else '2'))
                lagged(m, [[x + q, D3 + .36, z - .22], [x + q, D3 + .36, z - .42], [x + q, D3 + 1.5, z - .42], [x + q, D3 + 2.06, z - .42], [s * float(d.half(-.2, z, .1)), D3 + 2.06, z - .38]], .055, every=.4, sides=14)

def pipework(m, d, d2, d3):
    for s in (-1, 1): # main steam: in from the reactor high on both sides, through two stop valves, down into the steam chest
        x = s * 2.12; lagged(m, [[s * 4.0, 3.15, 39.1], [s * 3.95, 3.15, 39.9], [s * 3.3, 3.25, 40.6], [s * 2.5, 3.25, 40.9], [x, 3.0, 41.5], [x, 2.35, 42.0], [x + s * .16, 1.16, 42.15]], .17, every=.5, flanges=(.1, .62), sides=24)
        with m.push((s * 2.9, 3.25, 40.75), ('y', -s * 1.2)): stopvalve(m, .155, LAG, motor=True)
        lagged(m, [[x - s * .0, 2.9, 41.62], [s * .5, 3.35, 41.62], [0, 3.35, 41.62]], .12, every=.5, sides=18)
        # exhaust steam back from the generators, feed water forward, along the hull above the walkway
        X = lambda z, y, o: float(d.half(y, z, o)) * s
        lagged(m, [[s * 2.8, -.2, 47.5], [s * 3.35, .1, 47.1], [X(46, .3, .62), .25, 46.0], [X(44, .25, .6), .05, 44.0], [X(42.4, 0, .6), -.05, 42.4]], .09, every=.5, sides=16)
        for k, (y, r, c, su) in enumerate(((2.78, .05, SEA, 'paint'), (2.95, .032, K['yellow'], 'paint'), (3.08, .026, BARE, 'steel'), (2.62, .024, SEA, 'paint'))): zz = np.linspace(39.1, 50.5, 9); m.pipe(np.stack([[X(z, y, .46 + .03 * (k % 2)) for z in zz], 0 * zz + y, zz], -1), r, c, su, 12 if r > .03 else 8, step=.9)
        for z in (41.3, 44.4, 47.5):
            with aim(m, [X(z, 2.78, .46), 2.78, z], [-s * .22, 0, 1]): joint(m, .05, 0, SEA, s=16)
        zz = np.linspace(39.1, 52.6, 8); 
        for k in range(7): yy = 3.34 + k * .035; m.pipe(np.stack([[X(z, yy, .42 + .01 * (k % 3)) for z in zz], 0 * zz + yy, zz], -1), .012, [0x3a3e41, SEA, 0x2c2f32, 0x6b2f27, SEA, 0x35506a, 0x4a5053][k], 'rubber', 6, step=1.7)
        hoist(m, s * 2.12, 3.75, 41.1, 47.2, 44.1 if s > 0 else 45.6, .5); [m.box(.06, float(d.roof(x, z, .2)) - 3.8, .06, SEA, r=.004, at=(x, (float(d.roof(x, z, .2)) + 3.8) / 2, z)) for z in d.frames if 41.1 < z < 47.2]
        with m.push((s * 1.0, 4.05, 45.0)): m.box(.36, .26, 11.2, 0xb9c6b6, r=.02); [m.box(.41, .31, .025, 0xb9c6b6, r=.003, at=(0, 0, q)) for q in np.arange(-5, 5.2, 1.25)]; [m.box(.26, .03, .30, BARE, r=.004, at=(0, -.14, q)) for q in np.arange(-4.3, 5, 1.8)]
        pipes(m, d, [(s * .30, 4.05, .06, 'CHILL WATER', (43.4,)), (s * 1.42, 3.45, .045, 'SEA WATER', (45.6,)), (s * 1.56, 3.45, .03, 'HYDRAULIC', ()), (s * 1.30, 3.45, .022, 'HP AIR', (46.4,)), (s * .46, 4.05, .03, 'LP AIR', ())], z0=42.4, z1=50.5)
        with lie(m, (s * 1.75, 4.05, 42.6)): m.turned([[0, 0], [.1, .02], [.17, .08], [.19, .16], [.19, 1.5], [.17, 1.58], [.1, 1.64], [0, 1.66]], BOXES, 'paint', 26, sharp=50); m.turned([[.192, .5], [.192, .62]], K['blue'], 'paint', 26); [m.turned([[.193, e], [.2, e + .002], [.2, e + .03], [.193, e + .032]], BARE, 'steel', 26) for e in (.3, 1.3)]
    with m.push((0, 3.35, 41.62), ('y', np.pi / 2)): stopvalve(m, .11, LAG)
    tray(m, d, 0, 3.55, .42, 11, z0=42.3, hang=False); tray(m, d, -.58, 3.35, .2, 6, z0=39.1, hang=False); [m.box(.5, .02, .03, BARE, 'steel', r=.002, at=(0, 3.51, z)) for z in np.arange(42.5, 53, 1.0)]; [m.rod(.006, .9, BARE, n=5, at=(e * .22, 3.55, z)) for z in np.arange(43.1, 50, 1.5) for e in (-1, 1)]
    with lie(m, (-1.28, 2.95, 47.3)): m.turned([[0, 0], [.2, .02], [.33, .08], [.38, .16], [.38, 2.0], [.33, 2.08], [.2, 2.14], [0, 2.16]], SEA, 'paint', 34, sharp=50); m.turned([[.382, .9], [.382, 1.02]], K['yellow'], 'paint', 34) # gravity oil for the bearings when the pumps stop
    [m.box(.06, .9, .08, SEA, r=.004, at=(-1.28 + e * .32, 3.6, z)) for e in (-1, 1) for z in (47.7, 49.0)]; m.pipe([[-1.28, 2.6, 48.3], [-1.28, 2.3, 48.3], [-1.28, 2.1, 48.5], [-.9, 1.2, 48.5]], .03, K['yellow'], 'paint', 12, bend=.1)
    with m.push((-.905, 2.95, 48.1), ('y', np.pi / 2)): m.word('EMERGENCY LUBE OIL', .06, ink=0x15181a)

def engine(boat):
    m = Works(); m.boat = boat; d = Hull(boat, 1, 39, 54, y=-5.3); d2, d3 = Hull(boat, 2, 39, 54), Hull(boat, 3, 39, 54); m.air = [[-4.4, D2, 39.2], [4.4, 4.2, 53.2]]; m.eye = [0, 2.0, 43.2]
    low = Hull(boat, 1, 39, 54, y=-1.9); lining(m, low, 0xa6b6a3); m.cell = .2; shellplate(m, d, np.radians(200), np.radians(340)); m.cell = .14; ribs(m, d, SEA, bolts=False)
    dressed(m, d, [z + .75 for z in d.frames if 39 < z < 51], (.30, .52, .78), 2); dressed(m, d, [z + .75 for z in d.frames if 40 < z < 51], (-.18, -.45), 5); crown(m, d, [z + .75 for z in d.frames if z < 52], 1)
    sides(m, d, [z + .75 for z in d.frames if z < 53], -.42, 1.25, 3)
    z, g = bulkhead(m, d, 0, doors=['auxiliary-engine'], col=0xaabca9, label='AUXILIARY MACHINERY', marks=False, stiff=[-4.5, -3.3, -2.0, -1.2, 1.2, 4.3]); bulkhead(m, d, 1, col=0xaabca9, stiff=[-2.4, -1.75, 1.75, 2.4])
    wall(m, z, g, D2, [(-4.2, 2.3, 0, .6, .3), (-3.6, 2.2, 1, .8, 1.0), (-3.0, 2.5, 2, .5, .6), (-2.3, 2.6, 3, .6, .6), (-1.6, 2.75, 0, .5, .2), (-.6, 3.0, 2, .5, .2), (.1, 3.3, 0, .6, .2), (.75, 2.9, 1, .7, .1), (1.5, 2.6, 0, .8, .4), (2.4, 2.7, 4, .7, .4), (3.1, 2.6, 0, .6, .5), (3.95, 2.0, 1, .8, 1.5), (-2.2, 1.35, 1, 1.0, 1.2)], 1)
    wall(m, 53.9, -1, D2, [(-1.3, 2.7, 0, .3, .4), (-.55, 2.9, 2, .2, .5), (.0, 2.1, 0, .6, .2), (-2.05, 1.9, 1, .3, .6), (2.1, 1.7, 1, .4, .6)], 2); wall(m, z, g, D3, [(.75, 1.5, 0, .5, .5), (-.75, 1.5, 2, .4, .6), (1.6, 1.5, 1, .5, 1.0), (-3.95, 1.3, 0, .5, .5), (4.05, 1.3, 1, .5, .6)], 3); m.cell = .14
    signs(m, z, g, D2, [(-.95, 1.75, 'WATERTIGHT DOOR', .34, K['yellow'], 0x111111), (.83, 1.9, 'USE EAR DEFENDERS', .33, 0x2456a0, 0xffffff)])
    half = lambda y, o: (lambda q: float(d.half(y, q, o)))
    neg = lambda f: (lambda q: -f(q)); num = lambda v: (lambda q: v); o2, o3 = half(D2, .09), half(D3, .09)
    fl = dict(col=DECKS, surf='tread'); deck(m, d2, **fl, z1=40.9); deck(m, d2, **fl, wide=[(-1.15, 1.15)], holes=[], edge=False, z0=40.9, z1=46.6) if not d2.down else sheet(m, d2, D2, 1, DECKS, 'tread', [(-1.15, 1.15)], z0=40.9, z1=46.6)
    for a, b, x, last in ((40.9, 46.7, 3.1, False), (46.7, 49.9, 1.85, False), (50.95, 51.85, 1.75, True)):
        sheet(m, d2, D2, 1, DECKS, 'tread', [(neg(o2), -x), (x, o2)], z0=a, z1=b)
        for s in (-1, 1): edge(m, d, s * x, s * x, D2, a, b); under(m, d, D2, *((num(x), half(D2, .3)) if s > 0 else (neg(half(D2, .3)), num(-x))), a, b)
    sheet(m, d2, D2, 1, DECKS, 'tread', z0=49.9, z1=50.95); under(m, d, D2, neg(half(D2, .3)), half(D2, .3), 49.9, 50.95); under(m, d, D2, num(-1.15), num(1.15), 40.9, 46.6); under(m, d, D2, num(-1.35), half(D2, .3), 39.1, 40.9); under(m, d, D2, neg(half(D2, .3)), num(-2.45), 39.1, 40.9); [edge(m, d, s * 1.15, s * 1.15, D2, 40.9, 46.6) for s in (-1, 1)]
    deck(m, d3, **fl, z1=40.9); sheet(m, d3, D3, 1, DECKS, 'tread', [(-.86, .86)], z0=40.9, z1=46.6); [edge(m, d, s * .86, s * .86, D3, 40.9, 46.6) for s in (-1, 1)]; under(m, d, D3, num(-.86), num(.86), 40.9, 46.6)
    for s in (-1, 1): zz = np.arange(40.9, 51.8, .3); X = d.half(D2, zz, .16); m.sweep([[-.04, 0], [.04, 0], [.04, .08], [-.04, .08]], np.stack([s * X, 0 * zz + D2, zz], -1), K['graphite'])
    rail(m, [(-1.72, 50.98), (1.72, 50.98)], D2); [rail(m, [(s * 1.78, 50.98), (s * 1.78, 51.8), (s * 2.9, 51.8)], D2) for s in (-1, 1)]; rail(m, [(-.8, 46.55), (.8, 46.55)], D3)
    ladder(m, d2); ladder(m, d3)
    for s in (-1, 1): turbine(m, d, s); condenser(m, d, s); generator(m, d, s)
    gearbox(m, d); shafting(m, d); rams(m, d); winch(m, d); control(m, d); oil(m, d); feed(m, d); pipework(m, d, d2, d3)
    # light: two rows high up, lamps under the walkways for the lower deck, some in the stern
    lights(m, d2, [(.0, 40.0, 2.5), (0, 43.0, 2.9), (0, 45.6, 2.9), (0, 48.3, 2.9), (-.35, 50.4, 2.15)], w=.26)
    lights(m, d2, [(s * 3.55, q, 2.25) for s in (-1, 1) for q in (42.4,)] + [(s * 3.05, 45.9, 2.2) for s in (-1, 1)] + [(s * 2.75, 48.7, 2.08) for s in (-1, 1)], w=.17, l=.9); lights(m, d2, [(-.3, 52.7, 2.2)], w=.2, l=.9)
    lights(m, d3, [(0, q, 2.19) for q in (41.9, 44.0, 46.0)] + [(s * 1.0, 39.95, 2.19) for s in (-1, 1)] + [(s * 2.9, 40.45, 2.19) for s in (-1, 1)], w=.2); [lights(m, d3, [(s * 2.9, 48.5, 2.0)], w=.16, red=False) for s in (-1, 1)]
    lanterns(m, d, [(1.0, D2 + 1.95 - d.y + .25, 39.2, 0), (-1.0, D2 + 1.95 - d.y + .25, 39.2, 0), (-2.5, D2 + 1.7 - d.y, 50.1, 2.2), (1.3, D3 + 1.7 - d.y, 39.2, 0)])
    for s in (-1, 1): hull_boxes(m, d2, [q + .75 for q in d.frames if 41.5 < q < 48.5], s, 1.35, seed=20 + s, names=('TURBINE DRAINS', 'VIBRATION', 'OIL PUMP 2', 'SPACE HEATER', 'FAN 4', 'LIGHTING'))
    with on(m, z, g, -.62, .12, D2, .1): extinguisher(m)
    with on(m, z, g, -1.62, 1.55, D2, .03): gauges(m, 3, 2, [('BAR', 'MAIN STEAM'), ('BAR', 'FEED WATER'), ('M', 'CONDENSER'), ('BAR', 'LUBE OIL'), ('C', 'SEA WATER'), ('BAR', 'AIR')])
    air(m, .4, 2.62, 42.2); air(m, -.5, 2.62, 50.0); [headset_at(m, z, g, x) for x in (.72,)]
    # left lying about: a rag over the rail, a clipboard on the lube tank's pump, a torch
    with m.push((.55, D2 + 1.02, 50.98), ('y', .1)): m.soft(.22, .03, .07, 0xa0452c, 'cloth', 3, 6); m.soft(.20, .26, .025, 0xa0452c, 'cloth', 4, 6, at=(0, -.13, .025))
    return m
def headset_at(m, z, g, x):
    with on(m, z, g, x, 1.62, D2, .03): headset(m)
ROOMS = {'engine': engine}
