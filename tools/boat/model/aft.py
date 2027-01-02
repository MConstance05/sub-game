# The after end: reactor compartment with its shielded passage, auxiliary machinery on three decks, engine room. Measures come from next.js, machine shapes from machinery.py.
# Where things are and why: README.md, "The after end"
from machinery import *
from missiles import shelves
D1, D2, D3 = LEVELS
part = lambda m, d, id: (d.parts[id]['box'] if 'box' in d.parts[id] else d.parts[id]['tube'])

def signs(m, z, g, y, l):
    """Plates on a bulkhead: [x, height, text, width, colour, ink]"""
    for x, h, t, w, c, k in l:
        with on(m, z, g, x, h, y, .004): tag(m, t, w, .09, col=c, ink=k, size=min(.036, w / len(t) * 1.55))
def edge(m, d, x0, x1, y, z0, z1, toe=True):
    """The edge of a walkway beside a machine: a girder below, a low board above"""
    n = max(2, int((z1 - z0) / .8)); zz = np.linspace(z0, z1, n); X = lambda q: x0 + (x1 - x0) * (q - z0) / (z1 - z0); P = np.stack([X(zz), 0 * zz + y, zz], -1); m.sweep([[-.012, -.24], [.012, -.24], [.012, -.004], [-.012, -.004]], P, SEA); m.sweep([[-.05, -.25], [.05, -.25], [.05, -.235], [-.05, -.235]], P, SEA)
    if toe: m.sweep([[-.006, 0], [.006, 0], [.006, .07], [-.006, .07]], P, SEA); m.sweep([[-.007, .07], [.007, .07], [.007, .09], [-.007, .09]], P, K['yellow'])
def lip(m, a, b, y, z):
    """Closes the end of a walkway across the boat, where one would look in between floor and underside"""
    m.box(abs(b - a), .245, .014, SEA, r=.002, at=((a + b) / 2, y - .1265, z))
def under(m, d, y, x0, x1, z0, z1, step=.75, holes=()):
    """The underside of a walkway and its cross beams; x0, x1: functions of z"""
    sheet(m, d, y - .05, -1, 0xaebfae, 'paint', [(x0, x1)], holes, z0=z0, z1=z1, step=.3)
    for z in np.arange(z0 + .3, z1 - .1, step): a, b = x0(z), x1(z); m.box(b - a, .18, .012, SEA, r=.002, at=((a + b) / 2, y - .14, z), skip='Y'); m.box(b - a, .012, .08, SEA, r=.002, at=((a + b) / 2, y - .235, z))

def overhead(m, d, s, runs, z0, z1, seed=0, valves=(.36, .74)):
    """Larger pipes along the hull in front of its frames: [angle above the horizontal, radius, lagged]; they turn into the insulation at both ends. Each lies on brackets at the frames"""
    for k, (a, r, hot) in enumerate(runs):
        zz = [z0 + .5, *[z for z in d.frames if z0 + .9 < z < z1 - .9], z1 - .5]; at = lambda z, o: [s * np.cos(a) * (float(d.R(z)) - o), np.sin(a) * (float(d.R(z)) - o), z]; o = .30 + r + .035
        P = [at(z0, .09), at(z0 + .22, o), *[at(z, o) for z in zz], at(z1 - .22, o), at(z1, .09)]; c = SEA if k % 2 else LAG
        if hot: lagged(m, P, r, LAG, every=.6, flanges=valves, sides=16)
        else:
            m.pipe(P, r, c, 'paint', 14, bend=r * 2.5)
            for z in zz[1:-1:2]:
                with lie(m, at(z + .4, o)): joint(m, r, 0, c, n=6, s=16)
            with m.push(at(zz[len(zz) // 2] + .75, o), ('z', s * -.35 if s > 0 else .35)): stopvalve(m, r, CAST, wheelr=.10)
        for z in zz[1:-1]:
            with m.push(at(z, .275), ('z', (a if s > 0 else np.pi - a) + np.pi / 2)): m.box(.10, .03 if hot else .045, .07, IRON, r=.003, at=(0, .012, 0)); m.box(.012, .05 + r, .05, IRON, r=.002, at=(r + .008, .02 + r / 2, 0)); m.box(.012, .05 + r, .05, IRON, r=.002, at=(-r - .008, .02 + r / 2, 0))
# ---------------------------------------------------------------- engine room
def turbine(m, d, s):
    """One main turbine, its axis along the boat at x 2.12, y 0.3: steam chest, high and low pressure part, the trunk down to the condenser, bearings, coupling"""
    x, y = s * 2.12, .3; COL = 0x8b9a8d
    with m.part('turbine.' + ('star' if s > 0 else 'port')):
        with lie(m, (x, y, 0)): # its own y is z of the boat
            m.turned([[.11, 41.18], [.26, 41.18], [.30, 41.2], [.30, 41.62], [.26, 41.64], [.11, 41.64]], CAST, 'paint', 32); m.turned([[.0, 41.1], [.2, 41.1], [.2, 41.2]], CAST, 'paint', 24)
            m.turned([[.34, 41.72], [.50, 41.74], [.54, 41.80], [.54, 42.02], [.50, 42.05], [.50, 42.16], [.56, 42.19], [.56, 42.5], [.52, 42.54], [.52, 42.66], [.60, 42.70], [.60, 42.86], [.40, 42.90]], COL, 'paint', 44, sharp=30)
            m.turned([[.40, 42.98], [.66, 43.0], [.70, 43.05], [.70, 43.22], [.78, 43.34], [.85, 43.5], [.85, 43.58], [.88, 43.6], [.88, 43.68], [.85, 43.7], [.85, 44.5], [.88, 44.52], [.88, 44.6], [.85, 44.62], [.85, 44.8], [.72, 45.06], [.66, 45.1], [.40, 45.14]], COL, 'paint', 52, sharp=30)
            m.turned([[.11, 45.2], [.26, 45.2], [.30, 45.22], [.30, 45.5], [.26, 45.52], [.11, 45.52]], CAST, 'paint', 32); m.turned([[.11, 41.6], [.11, 45.9]], BARE, 'polished', 20)
            for q, r, g in ((41.73, .36, -1), (42.89, .42, 1), (42.99, .42, -1), (45.13, .42, 1)): m.turned([[.11, q], [r, q]][::-g], CAST, 'paint', 36); bolts(m, .24, 10, q, .013, .02 * g) # where the shaft comes out of the casing
            for q, R, n in ((42.86, .565, 22), (43.0, .63, 26), (45.1, .63, 26), (41.74, .46, 18)): bolts(m, R, n, q, .015, .022 if q in (42.86, 45.1) else -.022)
            for q in (43.64, 44.56): bolts(m, .868, 44, q - .03, .011, -.016)
        with lie(m, (x, y, 0)):
            for a0, a1, n in ((-np.pi * .955, -np.pi * .045, 7), (np.pi * .045, np.pi * .955, 7)): pads(m, .85, 43.72, 44.49, n, a0, a1)
        for e in (-1, 1): # the joint between upper and lower half, with its studs
            for a, b, r in ((41.74, 42.88, .55), (43.0, 45.1, .80)):
                m.box(.20, .13, b - a, COL, r=.01, at=(x + e * r, y, (a + b) / 2)); m.box(.202, .006, b - a + .002, 0x3a403d, r=.001, at=(x + e * r, y, (a + b) / 2)); k = int((b - a) / .105)
                for z in np.linspace(a + .06, b - .06, k): m.rod(.023, .05, IRON, n=6, at=(x + e * (r + .045), y + .065, z)); m.rod(.014, .078, BARE, n=8, at=(x + e * (r + .045), y + .065, z)); m.rod(.023, .04, IRON, n=6, at=(x + e * (r + .045), y - .105, z))
        for z, h in ((41.41, .5), (45.36, .5)): # bearings on their pedestals
            m.box(.74, .74, .36, CAST, r=.02, at=(x, y - .42, z)); m.box(.76, .07, .38, CAST, r=.008, at=(x, y, z)); [m.rod(.022, .05, IRON, n=6, at=(x + e * .33, y + .035, z + q)) for e in (-1, 1) for q in (-.11, .11)]; m.rod(.05, .06, CAST, 'paint', 14, at=(x, y + .29, z))
            with m.push((x, y + .35, z)): m.rod(.022, .05, K['brass'], n=10); m.turned([[.018, .05], [.018, .11]], 0x8aa0a0, 'gloss', 12); m.rod(.022, .02, K['brass'], n=10, at=(0, .11, 0)) # oil sight glass
            for e in (-1, 1): m.pipe([[x + e * .30, y + .10, z], [x + e * .46, y + .10, z], [x + e * .46, y - .45, z], [x + e * .76, y - .62 - .05 * e, z], [x + e * .76, y - .62 - .05 * e, z + .12]], .018, K['yellow'] if e > 0 else SEA, 'paint', 9, bend=.05)
        for e in (-1, 1): m.pipe([[x + e * .76, y - .62 - .05 * e, 41.40], [x + e * .76, y - .62 - .05 * e, 45.8], [x + e * .4, y - .5, 46.15], [x + e * .3, -.05, 46.2]], .024, K['yellow'] if e > 0 else SEA, 'paint', 10, bend=.06)
        # steam chest above the high pressure part: a casting with four valves that open one after another, moved by a bar
        m.box(.62, .30, .86, COL, r=.05, at=(x, y + .70, 42.28)); m.box(.70, .05, .94, COL, r=.01, at=(x, y + .86, 42.28)); row(m, [x - .31, y + .885, 41.87], [x - .31, y + .885, 42.69], 9, .014, .022); row(m, [x + .31, y + .885, 41.87], [x + .31, y + .885, 42.69], 9, .014, .022); m.box(.44, .22, .7, COL, r=.03, at=(x, y + .52, 42.28))
        for k in range(4):
            z = 41.98 + k * .20; m.turned([[.075, 0], [.075, .09], [.05, .10], [.05, .17], [.03, .18], [.03, .19], [0, .19]], COL, 'paint', 16, at=(x, y + .885, z)); m.rod(.013, .34, BARE, 'polished', 8, at=(x, y + 1.05, z)); m.turned([[.055, 0], [.055, .012], [.042, .014], [.042, .15], [.055, .152], [.055, .165], [.012, .165]], GUARD, 'steel', 12, at=(x, y + 1.09, z)) # springs
        m.box(.09, .06, .84, IRON, r=.008, at=(x, y + 1.36, 42.28)); 
        for e in (-1, 1): m.rod(.02, .46, BARE, 'steel', 10, at=(x, y + .89, 42.28 + e * .40)); m.rod(.05, .09, IRON, 'paint', 12, at=(x, y + .87, 42.28 + e * .40))
        with lie(m, (x - s * .05, y + 1.36, 41.55)): m.rod(.085, .22, BRONZE, 'paint', 18); m.rod(.03, .33, BARE, 'polished', 10, at=(0, .03, 0))
        # crossover from the high to the low pressure part, lagged; drains; lifting eyes; thermometers; the plate of the maker
        lagged(m, [[x - s * .0, y + .50, 42.78], [x, y + .92, 42.98], [x, y + 1.0, 43.35], [x, y + .78, 43.75]], .15, every=.3)
        m.pipe([[x, y + .87, 43.9], [x, y + .87, 45.02], [x, y + .68, 45.16], [x, y + .30, 45.3]], .013, BARE, 'steel', 7, bend=.05); [m.box(.05, .03, .03, BARE, 'steel', r=.003, at=(x, y + .862, q)) for q in (44.0, 44.4, 44.8)]
        for z in (43.9, 44.9): m.pipe([[x - .06, y + .80, z], [x - .06, y + .93, z], [x + .06, y + .93, z], [x + .06, y + .80, z]], .016, BARE, 'steel', 8, bend=.05)
        for z, e in ((43.3, -s), (44.1, -s), (44.75, -s)):
            a = np.radians(52)
            with m.push((x + e * np.cos(a) * .84, y + np.sin(a) * .84, z), ('z', -e * (np.pi / 2 - a))): m.rod(.018, .07, K['brass'], n=8); m.box(.05, .12, .03, 0x2a2e31, 'plastic', r=.006, at=(0, .12, 0))
            q = np.array([x + e * np.cos(a) * 1.0, y + np.sin(a) * 1.0, z]); m.pipe([q, q + [e * .04, .06, .0], [x + e * .12, y + .94, z + .1], [x + e * .03, y + .84, z + .12]], .006, K['cable'], 'rubber', 5, bend=.04)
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
            m.turned([[.34, .0], [.36, .0], [.36, .36], [.34, .36], [.34, .0]], GUARD, 'grille', 30, arc=(np.pi * .5, np.pi * 2.5))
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
        for k in range(3): m.pipe([[x - s * .8, y - .1 + k * .12, 49.2], [x - s * .95, y - .1 + k * .12, 49.2], [x - s * .95, y + .62, 49.4 - k * .1], [x + s * .10, y + .80, 49.4 - k * .1], [x + s * .78, y + .80, 49.4 - k * .1], [s * 4.05, y + .92, 49.4 - k * .1]], .032, K['cable'], 'rubber', 9, bend=.1)
        m.box(.14, .26, .46, IRON, r=.012, at=(s * 3.90, y + .89, 49.3)); [m.pipe([[s * 3.80, y + .895, 49.4 - k * .1], [s * 3.845, y + .905, 49.4 - k * .1]], .042, K['steel'], 'steel', 12) for k in range(3)]

def gearbox(m, d):
    """Both turbines turn one shaft: a welded case with rounded covers over the wheels, looked at from both sides and from the bridge behind it"""
    COL = 0x87958a; z0, z1 = 46.95, 49.35
    with m.part('gear'):
        with lie(m, (0, 0, 0)): # the wheels inside, for the cutaway and for a case that is torn open
            for a, b in ((47.35, 48.05), (48.2, 48.9)): m.turned([[.24, a + .05], [.9, a + .08], [1.05, a], [1.22, a], [1.22, b], [1.05, b], [.9, b - .08], [.24, b - .05]], BARE, 'steel', 40); m.turned([[1.224, a + .01], [1.224, b - .01]], IRON, 'grille', 40)
            m.turned([[.24, 47.1], [.24, 49.3]], BARE, 'polished', 20)
        for x, y, r in ((1.20, .32, .20), (-1.20, .32, .20)):
            with lie(m, (x, y, 0)): m.turned([[.1, 47.1], [.1, 47.3], [r, 47.32], [r, 48.95], [.1, 48.97], [.1, 49.2]], BARE, 'steel', 20)
        m.box(3.56, 1.55, z1 - z0, COL, r=.03, at=(0, -.90, (z0 + z1) / 2)); m.box(3.68, .10, z1 - z0 + .06, COL, r=.01, at=(0, -.10, (z0 + z1) / 2))
        arc = lambda cx, cy, r, a, b, n: [(cx + r * np.cos(t), cy + r * np.sin(t)) for t in np.radians(np.linspace(a, b, n))]
        o = [(1.74, -.06), (1.74, .28)] + arc(1.20, .32, .54, 0, 62, 8) + arc(0, .12, 1.36, 42, 138, 20) + arc(-1.20, .32, .54, 118, 180, 8) + [(-1.74, .28), (-1.74, -.06)]; m.plate(o, z1 - z0 - .5, COL, at=(0, 0, z0 + .25), sharp=28)
        big = [(x * 1.035, y * 1.03 if y > 0 else y) for x, y in o]
        for zf, g in ((z0, -1), (z1, 1)): # the lower half is an oil tank: stiffened sheet, a cover to climb in by, a glass for the level, a drain
            with m.push((0, -.90, zf), ('y', 0 if g > 0 else np.pi)):
                for x in (-1.48, -1.04, .42, .98, 1.48): m.box(.014, 1.36, .07, COL, r=.003, at=(x, -.05, .035), skip='z'); m.box(.06, 1.36, .010, COL, r=.003, at=(x, -.05, .070), skip='z')
                m.box(3.40, .014, .07, COL, r=.003, at=(0, .46, .035), skip='z'); m.box(3.50, .06, .03, COL, r=.005, at=(0, -.735, .015), skip='z'); m.box(3.5, .012, .004, K['yellow'], 'paint', r=.001, at=(0, .56, .003), skip='z')
                with m.push((-.34, -.10, 0), ('x', np.pi / 2)): m.turned([[.34, 0], [.34, .028], [.33, .034], [.0, .036]], CAST, 'paint', 40); [m.rod(.015, .024, K['steel'], n=6, at=(.295 * np.cos(a), .034, .295 * np.sin(a))) for a in np.arange(16) * np.pi / 8]; m.turned([[.265, .0355], [.265, .042], [.245, .042], [.245, .036]], CAST, 'paint', 36)
                m.pipe([[-.44, -.10, .036], [-.44, -.10, .085], [-.24, -.10, .085], [-.24, -.10, .036]], .010, K['steel'], 'steel', 8, bend=.02)
                m.box(.10, .62, .03, CAST, r=.006, at=(.70, -.05, .016)); m.box(.032, .52, .012, 0x8a6a1e, 'gloss', r=.004, at=(.70, -.05, .034)); [m.box(.05, .004, .004, K['red'], 'plastic', r=.001, at=(.70, q, .041)) for q in (-.16, .13)]; [m.rod(.008, .012, K['steel'], n=6, at=(.70 + a * .034, -.05 + b * .285, .031)) for a in (-1, 1) for b in (-1, 1)]
                m.push((.70, .33, .003)); m.box(.24, .06, .002, K['paper'], 'plastic', r=.0006); m.word('OIL LEVEL', .03, at=(0, 0, .0022), ink=0x15181a); m.pop()
                m.push((-.34, .345, .002)); m.box(.50, .075, .003, K['brass'], 'steel', r=.001); m.word('GEAR OIL  3.2 CUBIC METRES', .024, at=(0, 0, .0026), ink=0x15181a); m.pop()
                m.pipe([[1.22, -.52, .0], [1.22, -.52, .16], [1.22, -.90, .16]], .032, COL, 'paint', 12, bend=.07)
                with m.push((1.22, -.52, .045), ('x', np.pi / 2)): m.turned([[.058, -.045], [.058, -.018], [.032, -.014]], COL, 'paint', 16)
                with m.push((1.22, -.52, .22), ('x', np.pi / 2)): m.turned([[.030, -.05], [.030, -.02], [.012, -.018], [.012, .03]], COL, 'paint', 12); wheel(m, .065, K['yellow'], 4)
                m.push((-1.26, .15, .0)); gauge(m, .075, turn=.45, name='C'); m.pop(); m.push((-1.26, -.06, .0)); gauge(m, .075, turn=.6, name='BAR'); m.pop(); m.pipe([[-1.26, -.14, .03], [-1.26, -.52, .03], [-1.26, -.56, .0]], .007, K['brass'], 'steel', 7, bend=.02)
        for z in (z0 + .22, 48.1, z1 - .28): m.plate(big, .06, COL, at=(0, 0, z), sharp=28) # its stiffening frames
        for f, g in ((z0 + .25, -1), (z1 - .25, 1)): # covers of the bearings on both ends
            for x, y, r in ((0, .0, .46), (1.20, .32, .26), (-1.20, .32, .26), (.62, .85, .17), (-.62, .85, .17)):
                with lie(m, (x, y, f)): m.turned([[r, -.12], [r, .12]], COL, 'paint', 32); q = .14 * g; m.turned([[0, q], [r * .9, q], [r, q - g * .02]][::(1 if g < 0 else -1)], CAST, 'paint', 32); bolts(m, r * .82, 12 if r > .2 else 8, q, .016 if r > .2 else .012, .024 * g); m.turned([[r * .3, q + g * .001], [r * .3, q + g * .05], [0, q + g * .05]][::(1 if g > 0 else -1)], CAST, 'paint', 20)
        for s in (-1, 1): # inspection covers one can open, and the oil pipes to every bearing
            for z in (47.62, 48.62):
                a = np.radians(66)
                with m.push((s * np.cos(a) * 1.37, .12 + np.sin(a) * 1.37, z), ('z', -s * (np.pi / 2 - a))): m.box(.50, .05, .56, CAST, r=.01, at=(0, .01, 0)); [m.rod(.014, .02, K['steel'], n=6, at=(u, .034, v)) for u in (-.21, 0, .21) for v in (-.24, .24)]; [m.rod(.014, .02, K['steel'], n=6, at=(u, .034, v)) for u in (-.21, .21) for v in (-.08, .08)]; m.pipe([[-.1, .03, 0], [-.1, .09, 0], [.1, .09, 0], [.1, .03, 0]], .011, BARE, 'steel', 8, bend=.03)
            m.pipe([[s * 1.66, -.5, 46.9], [s * 1.66, .66, 46.9], [s * 1.2, .92, 46.9], [0, .92, 46.9]], .035, K['yellow'], 'paint', 12, bend=.09); m.pipe([[s * .62, .92, 46.9], [s * .62, .92, 47.09]], .018, K['yellow'], 'paint', 9); [m.pipe([[x * s, .92, 46.9], [x * s, .92, 47.13], [x * s, y, 47.13]], .018, K['yellow'], 'paint', 9, bend=.04) for x, y in ((1.2, .55), (.28, .34))]; [m.turned([[.03, 0], [.03, .05], [.02, .06]], K['brass'], 'steel', 10, at=(x * s, y, 47.13)) for x, y in ((1.2, .57), (.28, .36))]
            m.box(.44, .7, .46, COL, r=.03, at=(s * 1.52, .15, 46.70)); m.box(1.30, .84, .36, COL, r=.03, at=(s * 2.02, .28, 46.26)); m.box(1.36, .05, .42, COL, r=.008, at=(s * 2.02, .30, 46.26)); row(m, [s * 1.45, .325, 46.08], [s * 2.6, .325, 46.08], 8, .015, .022); row(m, [s * 1.45, .325, 46.44], [s * 2.6, .325, 46.44], 8, .015, .022)
            with lie(m, (s * 2.12, .3, 46.44)): m.turned([[.24, 0], [.24, .05], [.2, .06], [0, .06]], CAST, 'paint', 28); bolts(m, .2, 10, .055, .013, .02)
            with m.push((s * 1.765, .30, 48.1 + .55), ('y', s * np.pi / 2)): m.box(.4, .15, .004, K['brass'], 'steel', r=.001); m.word('REDUCTION GEAR', .034, at=(0, .025, .003), ink=0x15181a); m.word('SPEED 7 : 1   OIL ISO 68', .02, at=(0, -.035, .003), ink=0x15181a)
            row(m, [s * 1.79, -.05, z0 + .1], [s * 1.79, -.05, z1 - .1], 16, .02, .035)
            for k in range(4): # thermometers of the bearings
                with m.push((s * (1.76), .16, 47.3 + k * .17), ('y', s * np.pi / 2)): gauge(m, .05, turn=.4 + .05 * k, name='C')
        m.turned([[.09, 0], [.09, .03], [.05, .035], [.05, .10], [.10, .12], [.11, .18], [.08, .21], [0, .215]], IRON, 'paint', 18, at=(0, 1.535, 48.45)); m.box(.24, .03, .24, COL, r=.006, at=(0, 1.525, 48.45)) # breather
        with m.push((.0, 1.50, 47.55)): m.box(.34, .10, .34, CAST, r=.012); m.rod(.05, .20, CAST, 'paint', 14, at=(0, .04, 0)); [m.pipe([[np.cos(t) * .05, .2, np.sin(t) * .05], [np.cos(t) * .16, .2, np.sin(t) * .16]], .012, BARE, 'steel', 8) for t in np.arange(4) * np.pi / 2]; t = np.linspace(0, 2 * np.pi, 21); m.pipe(np.stack([np.cos(t) * .165, 0 * t + .2, np.sin(t) * .165], -1), .013, BARE, 'polished', 8, closed=True, step=1)
    mounts(m, [(x, z) for x in (-1.5, 1.5) for z in (47.2, 48.15, 49.1)], -1.84, .15)

def shafting(m, d):
    """The shaft with its couplings, the thrust bearing, the emergency motor round it, and the gland where it leaves the boat. What turns is one moving piece"""
    with m.part('shaft'), m.mover('shaft', (0, 0, 52), (0, 0, 1)):
        with lie(m, (0, 0, 0)):
            m.turned([[0, 49.5], [.20, 49.5], [.20, 50.15], [.22, 50.2], [.28, 50.21], [.288, 50.23], [.288, 50.30], [.288, 50.38], [.28, 50.40], [.22, 50.41], [.20, 50.46], [.20, 53.9]], BARE, 'polished', 40); bolts(m, .25, 12, 50.40, .018, .03, IRON); bolts(m, .25, 12, 50.21, .018, -.03, IRON)
        for a in range(2): # two stripes of paint let one see that it turns
            with m.push((0, 0, 52.35), ('z', a * np.pi)): m.box(.07, .003, .5, K['yellow'] if a else 0xd8d8d0, 'plastic', r=.001, at=(0, .2005, 0))
        with lie(m, (0, 0, 0)): bolts(m, .215, 8, 52.05, .012, .05, K['brass'])
    with m.part('shaft.bearings'): # a name of its own, or they would turn with the shaft
        for z in (49.75, 52.95): m.box(.95, .62, .36, CAST, r=.03, at=(0, -.34, z)); [m.box(.95 - .0, .05, .36, CAST, r=.006, at=(0, -.02, z))]
        with lie(m, (0, 0, 52.78)): m.turned([[.22, 0], [.33, .01], [.34, .03], [.34, .32], [.33, .34], [.22, .35]], CAST, 'paint', 36); bolts(m, .285, 10, .0, .014, -.02)
        with lie(m, (0, 0, 53.45)): m.turned([[.21, 0], [.30, 0], [.30, .08], [.44, .09], [.46, .11], [.46, .2], [.60, .21], [.62, .24], [.62, .46]], BRONZE, 'paint', 40); bolts(m, .38, 12, .09, .018, -.05); bolts(m, .54, 16, .21, .018, -.03)
        for a in (40, 140, 220, 320): t = np.radians(a); m.pipe([[np.cos(t) * .40, np.sin(t) * .40, 53.5], [np.cos(t) * .75, np.sin(t) * .75, 53.3], [np.cos(t) * .95, np.sin(t) * .95, 53.3], [np.cos(t) * .95, np.sin(t) * .95, 53.95]], .022, SEA, 'paint', 9, bend=.08)
    with m.part('motor'): # the ring motor that turns the shaft when there is no steam
        with lie(m, (0, 0, 51.06)):
            m.turned([[.205, 0], [.60, .01], [.68, .05], [.70, .09], [.70, .13], [.64, .15], [.64, .60], [.70, .62], [.70, .66], [.68, .70], [.60, .74], [.205, .75]], 0x6d7f8c, 'paint', 48, sharp=30); bolts(m, .655, 20, .03, .013, -.02); bolts(m, .52, 12, .012, .011, -.018)
            for a in np.arange(40) * 2 * np.pi / 40:
                with m.push((0, .375, 0), ('y', a)): m.box(.05, .42, .014, 0x6d7f8c, r=.001, at=(.66, 0, 0), skip='xyY')
        m.box(.36, .26, .3, 0x6d7f8c, r=.012, at=(-.62, .46, 51.42)); m.box(1.5, .16, .8, IRON, r=.01, at=(0, -.72, 51.43)); mounts(m, [(x, 51.43) for x in (-.6, .6)], -.90)
        with m.push((0, .702, 51.43), UP, ('z', np.pi)): m.box(.5, .1, .004, K['white'], 'plastic', r=.001); m.word('EMERGENCY PROPULSION', .034, at=(0, 0, .003), ink=0x15181a)
        for k in range(3): m.pipe([[-.80, .42 + k * .05, 51.35 + k * .07], [-1.3, .42 + k * .05, 51.35 + k * .07], [-1.5, .9, 51.3 + k * .07], [-1.55, 2.45, 51.25 + k * .07], [-2.1, 2.72 - k * .03, 50.6 + k * .09], [-2.5 - k * .03, 2.8 - k * .03, 49.6 + k * .09], [-2.95, 3.0 - k * .03, 49.5 + k * .09]], .024, K['cable'], 'rubber', 8, bend=.16)

def rams(m, d):
    """What moves rudders and stern planes: pairs of hydraulic cylinders along the boat, the crossheads, and their valve blocks on the hull"""
    for s in (-1, 1): # the manifolds between the hoses and the valves
        m.box(.14, .46, 1.05, BRONZE, r=.015, at=(s * 2.03, 1.13, 52.0)); m.box(.9, .05, .9, IRON, r=.005, at=(s * 2.45, .88, 52.0)); [m.pipe([[s * 2.1, 1.3, 51.7 + k * .2], [s * 2.3, 1.42, 51.7 + k * .2], [s * 2.55, 1.75, 51.8 + k * .15]], .014, BARE, 'steel', 7, bend=.05) for k in range(4)]
    for s, id, name in ((-1, 'rams.port', 'RUDDER'), (1, 'rams.star', 'STERN PLANES')):
        x = s * 1.08
        with m.part(id):
            for y in (-.34, .24):
                with lie(m, (x, y, 51.95)): m.turned([[0, 0], [.10, 0], [.17, .01], [.19, .03], [.19, .10], [.15, .11], [.15, .86], [.19, .87], [.19, .96], [.17, .98], [.09, .985], [.09, 1.02]], 0x7f9a86, 'paint', 32); m.turned([[.065, 1.0], [.065, 1.5]], BARE, 'polished', 22); m.turned([[.065, 1.44], [.11, 1.44], [.12, 1.45], [.12, 1.6], [.11, 1.62], [0, 1.62]], CAST, 'paint', 24); bolts(m, .165, 8, .10, .014, .03); bolts(m, .165, 8, .87, .014, -.03)
                for z in (52.06, 52.86): m.rod(.03, .07, K['steel'], n=6, at=(x, y + .17, z)); hose(m, [x, y + .25, z], [s * 1.95, 1.15 + y * .4, z - .45], .22, .024, (0, 1, 0), (-s, -.4, 0))
                with m.push((x - s * .19, y, 52.42), ('y', -s * np.pi / 2)): tag(m, name, .30, .06)
            m.box(.14, .86, .16, CAST, r=.02, at=(x, -.05, 53.5)); m.box(.46, .9, .06, IRON, r=.01, at=(x, -.05, 52.0)); m.box(.5, .12, 1.3, IRON, r=.01, at=(x, -.60, 52.5))
            with at_hull(m, d, 52.15, .62 if s > 0 else np.pi - .62, .36): m.box(1.0, .9, .02, SEA, r=.004, at=(0, 0, -.01)); [m.box(.05, .05, .2, IRON, r=.004, at=(q, h, -.115)) for q in (-.4, .4) for h in (-.35, .35)]; block(m, .80, .40, 11 if s > 0 else 12)
            with m.push((s * 1.0, 1.35, 53.78), ('y', np.pi)): m.box(1.1, .95, .02, SEA, r=.004, at=(0, 0, -.01)); [m.box(.05, .05, .14, IRON, r=.004, at=(q, h, -.08)) for q in (-.45, .45) for h in (-.4, .4)]; block(m, .9, .44, 13 if s > 0 else 14)

def winch(m, d):
    with m.part('winch'):
        x, y, z = 1.22, 2.80, 51.0; R = .40
        with lie(m, (x - .42, y, z), 'x'):
            m.turned([[.12, 0], [R + .03, 0], [R + .05, .015], [R + .03, .03], [.27, .032]], CAST, 'paint', 44); m.turned([[.27, .80], [R + .03, .802], [R + .05, .817], [R + .03, .832], [.12, .832]], CAST, 'paint', 44)
            for k in range(20): m.turned([[R - .05, .035 + k * .0382], [R - .032, .045 + k * .0382], [R - .032, .062 + k * .0382], [R - .05, .0725 + k * .0382]], 0x17191a, 'rubber', 40)
            m.turned([[0, -.24], [.12, -.24], [.14, -.22], [.14, -.05], [.2, -.04], [.2, 0]], BRONZE, 'paint', 24); m.turned([[.09, .83], [.09, .965], [0, .965]], BARE, 'steel', 18)
        for e in (-.52, .50): m.plate([(-.44, -.44), (.44, -.44), (.44, -.30), (.14, .16), (-.14, .16), (-.44, -.30)], .03, IRON, 'paint', 'zy', at=(x + e, y, z)); m.box(.05, 1.1, .08, IRON, r=.004, at=(x + e + .015, y + .62, z)) if e < 0 else None
        m.box(1.1, .05, .1, IRON, r=.005, at=(x, y - .42, z - .38)); m.box(1.1, .05, .1, IRON, r=.005, at=(x, y - .42, z + .38)); m.pipe([[x - .53, y + .05, z - .47], [x + .53, y + .05, z - .47]], .016, BARE, 'polished', 10); [m.box(.05, .10, .16, IRON, r=.006, at=(x + e, y + .05, z - .43)) for e in (-.53, .53)]; m.box(.1, .12, .08, BRONZE, r=.01, at=(x + .1, y + .05, z - .47))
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
            with m.push((-.30, .30, .0)): pocket(m, (0x24405e, 0x7a1f1a, 0x24405e), name='WATCH LOG')
            with m.push((.16, .43, .0)): drinks(m, ('bottle', 0xe8e4d8))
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
        lagged(m, [[s * 1.95, -.9, 47.62], [s * 2.3, -.45, 47.62], [s * 2.8, -.2, 47.5], [s * 3.35, .1, 47.1], [X(46, .3, .62), .25, 46.0], [X(44.6, .25, .6), .05, 44.6], [s * 3.9, -.5, 43.3], [s * 3.0, -1.35, 43.2], [s * 2.5, -1.85, 43.2]], .09, every=.5, sides=16)
        for k, (y, r, c, su) in enumerate(((2.78, .05, SEA, 'paint'), (2.95, .032, K['yellow'], 'paint'), (3.08, .026, BARE, 'steel'), (2.62, .024, SEA, 'paint'))): zz = np.linspace(38.98, 50.3 - k * .12, 9); P = np.stack([[X(z, y, .46 + .03 * (k % 2)) for z in zz], 0 * zz + y, zz], -1); e = P[-1] + [s * .15, 0, .12]; m.pipe(np.concatenate([P, [e, e + [s * .55, .02, .03]]]), r, c, su, 12 if r > .03 else 8, step=.9)
        for z in (41.3, 44.4, 47.5):
            with aim(m, [X(z, 2.78, .46), 2.78, z], [-s * .22, 0, 1]): joint(m, .05, 0, SEA, s=16)
        zz = np.linspace(38.98, 50.25, 7); 
        for k in range(7): yy = 3.34 + k * .035; P = np.stack([[X(z, yy, .42 + .01 * (k % 3)) for z in zz], 0 * zz + yy, zz], -1); m.pipe(np.concatenate([P, [P[-1] + [s * .03, .01, .10], P[-1] + [s * .16, .05, .18], P[-1] + [s * .45, .15, .24]]]), .012, [0x3a3e41, SEA, 0x2c2f32, 0x6b2f27, SEA, 0x35506a, 0x4a5053][k], 'rubber', 6, step=1.7)
        hoist(m, s * 2.12, 3.75, 41.1, 47.2, 44.1 if s > 0 else 45.6, .5); [m.box(.06, float(d.roof(x, z, .2)) - 3.8, .06, SEA, r=.004, at=(x, (float(d.roof(x, z, .2)) + 3.8) / 2, z)) for z in d.frames if 41.1 < z < 47.2 and float(d.roof(x, z, .2)) > 3.87]
        with m.push((s * 1.0, 4.05, 45.0)): m.box(.36, .26, 11.2, 0xb9c6b6, r=.02); [m.box(.41, .31, .025, 0xb9c6b6, r=.003, at=(0, 0, q)) for q in np.arange(-5, 5.2, 1.25)]; [m.box(.26, .03, .30, BARE, r=.004, at=(0, -.147, q)) for q in np.arange(-4.3, 5, 1.8)]
        for x_, y_, r_, n_, v_, a_, b_ in ((.30, 4.05, .06, 'CHILL WATER', (43.4,), 42.4, 50.5), (1.42, 3.45, .045, 'SEA WATER', (45.6,), 42.2, 50.2), (1.56, 3.45, .03, 'HYDRAULIC', (), 42.5, 50.0), (1.30, 3.45, .022, 'HP AIR', (46.4,), 42.7, 50.4), (.46, 4.05, .03, 'LP AIR', (), 42.7, 50.3)): # up into the crown at both ends
            pipes(m, d, [(s * x_, y_, r_, n_, v_)], z0=a_, z1=b_, rise=[float(d.R(z)) * np.cos(np.arcsin(x_ / float(d.R(z)))) - .09 - y_ for z in (a_, b_)])
        with lie(m, (s * 1.75, 4.05, 42.6)): m.turned([[0, 0], [.1, .02], [.17, .08], [.19, .16], [.19, 1.5], [.17, 1.58], [.1, 1.64], [0, 1.66]], BOXES, 'paint', 26, sharp=50); m.turned([[.192, .5], [.192, .62]], K['blue'], 'paint', 26); [m.turned([[.193, e], [.2, e + .002], [.2, e + .03], [.193, e + .032]], BARE, 'steel', 26) for e in (.3, 1.3)]
    with m.push((0, 3.35, 41.62), ('y', np.pi / 2)): stopvalve(m, .11, LAG)
    tray(m, d, 0, 3.55, .42, 11, z0=42.3, hang=False); tray(m, d, -.58, 3.35, .2, 6, z0=39.1, hang=False); [m.box(.5, .02, .03, BARE, 'steel', r=.002, at=(0, 3.51, z)) for z in np.arange(42.5, 53, 1.0)]; [m.rod(.006, .9, BARE, n=5, at=(e * .22, 3.55, z)) for z in np.arange(43.1, 50, 1.5) for e in (-1, 1)]
    with lie(m, (-1.28, 2.95, 47.3)): m.turned([[0, 0], [.2, .02], [.33, .08], [.38, .16], [.38, 2.0], [.33, 2.08], [.2, 2.14], [0, 2.16]], SEA, 'paint', 34, sharp=50); m.turned([[.382, .9], [.382, 1.02]], K['yellow'], 'paint', 34) # gravity oil for the bearings when the pumps stop
    [m.box(.06, .9, .08, SEA, r=.004, at=(-1.28 + e * .32, 3.6, z)) for e in (-1, 1) for z in (47.7, 49.0)]; m.pipe([[-1.28, 2.6, 48.3], [-1.28, 2.3, 48.3], [-1.28, 2.1, 48.5], [-.9, 1.05, 48.5]], .03, K['yellow'], 'paint', 12, bend=.1)
    with m.push((-.905, 2.95, 48.1), ('y', np.pi / 2)): m.word('EMERGENCY LUBE OIL', .06, ink=0x15181a)

GRID = {'mid': [[-.55, 42.35, .55, 43.25], [-.55, 44.55, .55, 45.35]], 'side': [[s * 3.95 - .5, a, s * 3.95 + .5, a + 1.15] for s in (-1, 1) for a in (42.35, 45.15)], 'low': [[-.5, 41.35, .5, 42.45], [-.5, 43.5, .5, 44.6], [-.5, 45.3, .5, 46.2]]} # open grating in the floors: x, z, x, z
def decking(m, d, d3):
    """Gratings with the bilge below the lowest walkway, nonslip coat where people turn and climb, rails beside everything that turns or is hot"""
    for k, y in (('mid', D2), ('side', D2), ('low', D3)):
        for a, b, c, e in GRID[k]: grating(m, a, c, b, e, y, 'x' if k == 'mid' else 'z')
    sheet(m, d, -5.02, 1, 0x10191a, 'polished', [(lambda q: -float(d.half(-5.02, q, .125)), lambda q: float(d.half(-5.02, q, .125)))], z0=40.0, z1=46.8, step=.5) # a hand of oily water in the keel
    for x, y, r, c in ((-.62, -4.55, .055, SEA), (-.40, -4.62, .03, K['yellow']), (.22, -4.60, .045, SEA), (.50, -4.50, .07, 0x7d8b92)):
        m.pipe([[x, y, 39.1], [x, y, 46.9]], r, c, 'paint', 14); [m.box(.05, .5 + (y + 4.6), .05, IRON, r=.003, at=(x, y - r - .25 - (y + 4.6) / 2, z)) for z in (40.4, 42.6, 44.8, 46.5)]
        for z in (41.6, 44.0, 46.3):
            with lie(m, (x, y, z + x * .6)): joint(m, r, 0, c, n=8, s=16)
    for z in (42.0, 45.6):
        with m.push((-.02, -5.05, z)): m.box(.24, .22, .34, 0x6d7672, 'grille', r=.008, at=(0, .11, 0)); m.pipe([[0, .2, 0], [0, .45, 0], [.24, .45, 0]], .04, SEA, 'paint', 14, bend=.08)
    lights(m, d3, [(0, 43.0, -.42)], w=.14, l=.7, red=False)
    nonslip(m, 0, 39.55, 1.15, .78, D2, True); nonslip(m, -.02, 50.42, 2.6, .62, D2); nonslip(m, -.92, 40.0, .62, .8, D3, True)
    slots(m, D2, [-1.15, 0, 1.15], [40.9, 42.1]); slots(m, D2, [-1.15, 0, 1.15], [43.3, 44.5]); slots(m, D3, [-.86, 0, .86], [42.0, 43.1, 44.2], [(0, 0), (1, 0), (0, 1), (1, 1)])
    for s in (-1, 1):
        rail(m, [(s * 1.11, 41.25), (s * 1.11, 46.35)], D2); rail(m, [(s * 3.14, 41.2), (s * 3.14, 46.5)], D2); rail(m, [(s * 1.90, 46.95), (s * 1.90, 49.75)], D2); rail(m, [(s * .82, 41.1), (s * .82, 46.4)], D3, .95)
        for a, b in ((40.95, 46.4), (46.8, 50.6)): # along the hull's side, from frame to frame
            zz = [a, *[z for z in d.frames if a + .5 < z < b - .5], b]; bar(m, [[s * (float(d.half(D2 + .98, z, .285)) - .075), D2 + .98, z] for z in zz], (-s, 0, 0), .075, every=9, col=BARE)
def engine(boat):
    m = Works(); m.boat = boat; d = Hull(boat, 1, 39, 54, y=-5.3); d2, d3 = Hull(boat, 2, 39, 54), Hull(boat, 3, 39, 54); m.air = [[-4.4, D2, 39.2], [4.4, 4.2, 53.2]]; m.eye = [0, 2.0, 43.2]
    low = Hull(boat, 1, 39, 54, y=-1.9); lining(m, low, 0xa6b6a3); m.cell = .2; shellplate(m, d, np.radians(200), np.radians(340), off=.125); m.cell = .14; ribs(m, d, SEA, bolts=False)
    dressed(m, d, [z + .75 for z in d.frames if 39 < z < 51], (.34, .58, .84), 2); dressed(m, d, [z + .75 for z in d.frames if 40 < z < 51], (-.18, -.45), 5); crown(m, d, [z + .75 for z in d.frames if z < 52], 1)
    sides(m, d, [z + .75 for z in d.frames if z < 53], -.42, 1.25, 3)
    z, g = bulkhead(m, d, 0, doors=['auxiliary-engine'], col=0xaabca9, label='AUXILIARY MACHINERY', marks=False, stiff=[-4.5, -3.3, -2.0, -1.2, 1.2, 4.3]); bulkhead(m, d, 1, col=0xaabca9, stiff=[-2.4, -1.75, 1.75, 2.4])
    wall(m, z, g, D2, [(-4.2, 2.3, 0, .6, .3), (-3.6, 2.2, 1, .8, 1.0), (-3.0, 2.5, 2, .5, .6), (-2.3, 2.6, 3, .6, .6), (-1.6, 2.75, 0, .5, .2), (-.6, 3.0, 2, .5, .2), (.1, 3.3, 0, .6, .2), (.75, 2.9, 1, .7, .1), (1.5, 2.6, 0, .8, .4), (2.4, 2.7, 4, .7, .4), (3.1, 2.6, 0, .6, .5), (3.95, 2.0, 1, .8, 1.5)], 1); plan(m, 'engine', (-1.80, D2 + 1.55, z + g * .1125), 0)
    for u, v in ((-3.1, -.92), (.70, 3.1)): bar(m, [[u, D2 + 1.02, z + g * .19], [v, D2 + 1.02, z + g * .19]], (0, 0, g), .0775)
    wall(m, 53.9, -1, D2, [(-1.3, 2.7, 0, .3, .4), (-.55, 2.9, 2, .2, .5), (.0, 2.1, 0, .6, .2), (-2.05, 1.9, 1, .3, .6), (2.1, 1.7, 1, .4, .6)], 2); wall(m, z, g, D3, [(.75, 1.5, 0, .5, .5), (-.75, 1.5, 2, .4, .6), (1.6, 1.5, 1, .5, 1.0), (-3.95, 1.3, 0, .5, .5), (4.05, 1.3, 1, .5, .6)], 3); m.cell = .14
    signs(m, z, g, D2, [(-.95, 1.75, 'WATERTIGHT DOOR', .34, K['yellow'], 0x111111), (.83, 1.9, 'USE EAR DEFENDERS', .33, 0x2456a0, 0xffffff)])
    half = lambda y, o: (lambda q: float(d.half(y, q, o)))
    neg = lambda f: (lambda q: -f(q)); num = lambda v: (lambda q: v); o2, o3 = half(D2, .09), half(D3, .09)
    fl = dict(col=DECKS, surf='plate'); deck(m, d2, **fl, z1=40.9); deck(m, d2, **fl, wide=[(-1.15, 1.15)], holes=[], edge=False, z0=40.9, z1=46.6) if not d2.down else sheet(m, d2, D2, 1, DECKS, 'plate', [(-1.15, 1.15)], GRID['mid'], z0=40.9, z1=46.6)
    for a, b, x, last in ((40.9, 46.7, 3.1, False), (46.7, 49.9, 1.85, False), (50.95, 51.85, 1.75, True)):
        sheet(m, d2, D2, 1, DECKS, 'plate', [(neg(o2), -x), (x, o2)], GRID['side'], z0=a, z1=b)
        for s in (-1, 1): edge(m, d, s * x, s * x, D2, a, b); under(m, d, D2, *((num(x), half(D2, .3)) if s > 0 else (neg(half(D2, .3)), num(-x))), a, b, holes=GRID['side'])
    sheet(m, d2, D2, 1, DECKS, 'plate', z0=49.9, z1=50.95); under(m, d, D2, neg(half(D2, .3)), half(D2, .3), 49.9, 50.95); under(m, d, D2, num(-1.15), num(1.15), 40.9, 46.6, holes=GRID['mid']); under(m, d, D2, num(-1.35), half(D2, .3), 39.1, 40.9); under(m, d, D2, neg(half(D2, .3)), num(-2.45), 39.1, 40.9); [edge(m, d, s * 1.15, s * 1.15, D2, 40.9, 46.6) for s in (-1, 1)]
    deck(m, d3, **fl, z1=40.9); sheet(m, d3, D3, 1, DECKS, 'plate', [(-.86, .86)], GRID['low'], z0=40.9, z1=46.6); [edge(m, d, s * .86, s * .86, D3, 40.9, 46.6) for s in (-1, 1)]; under(m, d, D3, num(-.86), num(.86), 40.9, 46.6, holes=GRID['low'])
    for s in (-1, 1): zz = np.arange(40.9, 51.8, .3); X = d.half(D2, zz, .16); m.sweep([[-.04, 0], [.04, 0], [.04, .08], [-.04, .08]], np.stack([s * X, 0 * zz + D2, zz], -1), K['graphite'])
    rail(m, [(-1.72, 50.98), (1.72, 50.98)], D2); [rail(m, [(s * 1.78, 50.98), (s * 1.78, 51.8), (s * 2.9, 51.8)], D2) for s in (-1, 1)]; rail(m, [(-.8, 46.55), (.8, 46.55)], D3)
    ladder(m, d2); ladder(m, d3)
    lip(m, -1.85, 1.85, D2, 49.9); lip(m, -1.75, 1.75, D2, 50.95); lip(m, -1.15, 1.15, D2, 46.6); lip(m, -.86, .86, D3, 46.6)
    for s in (-1, 1): lip(m, s * 1.85, s * 3.1, D2, 46.7); lip(m, s * 1.15, s * 3.1, D2, 40.9); lip(m, s * 1.75, s * 2.9, D2, 51.85); lip(m, s * .86, s * 3.4, D3, 40.9)
    for s in (-1, 1): turbine(m, d, s); condenser(m, d, s); generator(m, d, s)
    gearbox(m, d); shafting(m, d); rams(m, d); winch(m, d); control(m, d); oil(m, d); feed(m, d); pipework(m, d, d2, d3)
    # light: two rows high up, lamps under the walkways for the lower deck, some in the stern
    lights(m, d2, [(.0, 40.0, 2.5), (0, 43.0, 2.9), (0, 45.6, 2.9), (0, 48.3, 2.9), (-.35, 50.4, 2.15)], w=.26)
    redlamps(m, [(s * 3.42, q) for s in (-1, 1) for q in (41.4, 43.4, 45.2)], D2 + 2.2, 2.2)
    lights(m, d2, [(s * 3.55, q, 2.25) for s in (-1, 1) for q in (42.4,)] + [(s * 3.05, 45.9, 2.2) for s in (-1, 1)] + [(s * 2.75, 48.7, 2.08) for s in (-1, 1)], w=.17, l=.9); lights(m, d2, [(-.3, 52.7, 2.2)], w=.2, l=.9)
    lights(m, d3, [(0, q, 2.19) for q in (41.9, 44.0, 46.0)] + [(s * 1.0, 39.95, 2.19) for s in (-1, 1)] + [(s * 2.9, 40.45, 2.19) for s in (-1, 1)], w=.2); [lights(m, d3, [(s * 2.9, 48.5, 2.0)], w=.16, red=False) for s in (-1, 1)]
    lanterns(m, d, [(1.0, D2 + 1.95 - d.y + .25, 39.2, 0), (-1.0, D2 + 1.95 - d.y + .25, 39.2, 0), (1.3, D3 + 1.7 - d.y, 39.2, 0)])
    with loose(m, 'extinguisher', 'sinks'), on(m, z, g, -1.27, .12, D2, .1): extinguisher(m) # clear of the door, which opens to this side
    with on(m, z, g, -2.66, 1.55, D2, .03): gauges(m, 3, 2, [('BAR', 'MAIN STEAM'), ('BAR', 'FEED WATER'), ('M', 'CONDENSER'), ('BAR', 'LUBE OIL'), ('C', 'SEA WATER'), ('BAR', 'AIR')])
    air(m, .4, 2.62, 42.2); air(m, -.5, 2.62, 50.0); [headset_at(m, z, g, x) for x in (.72,)]
    for s in (-1, 1): loom(m, d, .215, s, 14, 2 + s, 39, 50.2); loom(m, d, .735, s, 12, 5 + s, 39, 51.6); loom(m, d, 1.02, s, 16, 8 + s, 39, 51.6)
    panels(m, D2, [-1.15, 0, 1.15], [40.9, 42.1, 43.3, 44.5, 45.7, 46.6]); panels(m, D2, [-.35, .7, 1.25], [39.05, 39.75, 40.9]); [panels(m, D2, sorted((s * 3.1, s * 3.55, s * 4.0)), [40.9, 42.3, 43.7, 45.1, 46.5]) for s in (-1, 1)]; panels(m, D2, [-3.1, -1.9, -.6, .6, 1.9, 3.1], [49.9, 50.95]); panels(m, D3, [-.86, 0, .86], [40.9, 42.0, 43.1, 44.2, 45.3, 46.55])
    decking(m, d, d3); pins(m, d, [z + .75 for z in d.frames if 39 < z < 52], .08, 1.25)
    with at_hull(m, d, 49.4, np.pi - .44): lantern(m)
    for s in (-1, 1): overhead(m, d, s, [(.47, .085, True), (.395, .042, False)], 40.2, 45.9, 60 + s)
    rnd = np.random.default_rng(77)
    for s in (-1, 1): # the boards beside the walkways are knocked by boots and tools
        for x, n, zs_ in ((1.15, 1, (41.6, 43, 44.6, 46)), (3.1, -1, (42, 44, 46))):
            for z_ in zs_:
                with turned_to(m, s * (x - n * .0065), D2 + .08, z_, -s * n * np.pi / 2): chips(m, .9, .02, 9, rnd, 0x77807a, .010)
    with on(m, z, g, .98, 1.62, D2, .004): notice(m, .21, .30, 'STEAM LEAK', ['1  SHUT THE THROTTLES', '2  SHUT BOTH BULKHEAD STOPS', '3  SOUND THE ALARM', '4  LEAVE BY THE FORWARD DOOR', '5  AIR MASKS ON', '', 'REPORT TO CONTROL'], bar=0xa8281f)
    for k, x_ in enumerate((-1.07, -.87)):
        with on(m, z, g, x_, 1.27, D2, .0): muffs(m, [0x6f9a83, 0x2e3a5a][k])
    with on(m, z, g, -.97, 1.38, D2, .004): tag(m, 'EAR DEFENDERS', .22, .035, col=0x2456a0, ink=0xffffff)
    with loose(m, 'bag', 'sinks'), m.push((-.62, D2, 46.38), ('y', .5)): toolbag(m)
    with loose(m, 'rag', 'soaks'), m.push((-.28, D2, 46.42), ('y', .2)): rag(m, 0x8d3a2c)
    with loose(m, 'bucket', 'floats'), m.push((3.66, D2, 49.75), ('y', .6)): bucket(m)
    # the repair at the gearbox: what was taken off lies in its tray, the insulation of the flange beside it
    with m.push((.34, D2, 46.40), ('y', -.15)): tray_of(m)
    for x_, z_, a_ in ((.73, 46.30, 1.45), (.34, 46.02, .12)):
        with loose(m, 'insulation', 'soaks'), m.push((x_, D2 + .004, z_), ('y', a_)): jacket(m)
    dangertag(m, -1.52, D2 + 1.02, 50.985); dangertag(m, 1.1, D2 + 1.02, 50.985, 0xc9a227, 'CAUTION')
    # left lying about: a rag over the rail, a clipboard on the lube tank's pump, a torch
    with loose(m, 'rag', 'soaks'), m.push((.55, D2 + 1.02, 50.98), ('y', .1)): m.soft(.22, .03, .07, 0xa0452c, 'cloth', 3, 6); m.soft(.20, .26, .025, 0xa0452c, 'cloth', 4, 6, at=(0, -.13, .025))
    return m
def headset_at(m, z, g, x):
    with on(m, z, g, x, 1.62, D2, .03): headset(m)

# ---------------------------------------------------------------- reactor: the protected way through, and what stands on both sides and below it
WINDOWS = [(21.3, 4.15), (25.2, 4.15)]; WALL = 0x9da497
def passage(m, d, d1):
    """Between the two shields: panels of lead and polyethylene with bolts, windows a hand thick, rails, and the pipes that have to come through"""
    za, zb = 18.6, 27.9; holes = [[z - .22, z + .22, y - .21, y + .21] for z, y in WINDOWS]
    for s in (-1, 1):
        with m.part('shield.' + ('star' if s > 0 else 'port')):
            holed(m, s * .68, -s, za, zb, D1, 5.05, holes, WALL); holed(m, s * .98, s, za, zb, 2.3, 5.05, holes, 0x8b9a8d); m.box(.296, .02, zb - za, WALL, r=0, at=(s * .83, 5.05, (za + zb) / 2)); [m.box(.05, .09, zb - za, IRON, r=.004, at=(s * q, 5.09, (za + zb) / 2)) for q in (.70, .96)]
            for a in np.arange(za + .6, zb, 1.17): m.box(.06, 2.6, .12, 0x8b9a8d, r=.004, at=(s * 1.01, 3.68, a), skip='yY') # ribs on the far side
            for k, a in enumerate(np.linspace(za + .02, zb - .02, 9)[:-1]): # panels in three rows; those with a window leave it open
                w = (zb - za - .04) / 8; c = a + w / 2; hit = [q for q in WINDOWS if abs(q[0] - c) < w / 2 + .2]
                def put(h0, h1, col, c=c, w=w, deep=.03):
                    with m.push((s * .68, D1 + (h0 + h1) / 2, c), ('y', -s * np.pi / 2)): leadpanel(m, w - .012, h1 - h0 - .012, col, deep)
                put(.10, .88, SEA)
                if not hit: put(.88, 1.86, WALL)
                put(1.86, 2.15, WALL)
            for z, y in WINDOWS: # the window: a frame of steel with large bolts, the opening through the shield, yellowish glass on both faces
                for sx, n in ((.68, -1), (.98, 1)):
                    with m.push((s * sx, y, z), ('y', s * n * np.pi / 2)):
                        for q in (-1, 1): m.box(.60, .07, .05, 0x7f8a84, r=.008, at=(0, q * .245, .025)); m.box(.08, .42, .05, 0x7f8a84, r=.008, at=(q * .26, 0, .025))
                        [hexhead_z(m, .014, .016, (x, q * .245, .05)) for x in np.linspace(-.25, .25, 5) for q in (-1, 1)]; [hexhead_z(m, .014, .016, (q * .26, v, .05)) for q in (-1, 1) for v in (-.08, .08)]; m.glass(.44, .42, at=(0, 0, -.02), tint=0xcdbd62)
                for q in (-1, 1): m.box(.29, .012, .44, IRON, r=0, at=(s * .83, y + q * .214, z)); m.box(.29, .42, .012, IRON, r=0, at=(s * .83, y, z + q * .224))
            m.box(.024, .12, zb - za, K['graphite'], r=.004, at=(s * .668, D1 + .05, (za + zb) / 2))
        # above the shield the wall goes on, thinner, up to the hull
        zc = (za + zb) / 2; holed(m, s * .72, -s, d.z0, d.z1, 5.05, 5.82, [], 0xa6b6a3); holed(m, s * .76, s, d.z0, d.z1, 5.05, 5.82, [], 0xa6b6a3); [m.box(.05, .7, .05, SEA, r=.003, at=(s * .692, 5.42, z), skip='yY') for z in d.frames]
        z_ = 18.95 if s > 0 else 19.85; m.pipe([[s * .69, D1 + .96, z_], [s * .60, D1 + .96, z_], [s * .60, D1 + .96, 27.55], [s * .69, D1 + .96, 27.55]], .017, BARE, 'steel', 12, bend=.05); [m.pipe([[s * .69, D1 + .96, z], [s * .60, D1 + .96, z]], .010, BARE, 'steel', 7) for z in np.arange(20.1, 27.4, 1.17)]
    for s in (-1, 1): held(m, 'rail', [s * .60, D1 + .96, 19.0 if s > 0 else 19.9], [s * .60, D1 + .96, 27.5], (-s, 0, 0), .017)
    with m.part('shield.floor'): m.box(1.96, .30, zb - za, 0x8b9a8d, r=.006, at=(0, 2.45, (za + zb) / 2)); [row(m, [s * .93, 2.3, za + .1], [s * .93, 2.3, zb - .1], 40, .016, -.02) for s in (-1, 1)]
    for s in (-1, 1): m.box(.3, .3, zb - za, 0x8b9a8d, r=0, at=(s * .83, 2.75, (za + zb) / 2), skip='zZ')
    m.cell = .12; sheet(m, d1, D1, 1, DECKS, 'plate', [(-.68, .68)], z0=d.z0, z1=d.z1); m.box(.74, .012, 8.9, 0x24282a, 'rubber', r=.004, at=(0, D1 + .006, 23.25)); [m.box(.74, .004, .05, K['yellow'], 'plastic', r=0, at=(0, D1 + .0135, z)) for z in (18.9, 27.6)]; m.cell = .14
def hexhead_z(m, r, h, at):
    with lie(m, at): hexhead(m, r, h, K['steel'], (0, 0, 0))
def atwall(m, s, z, h, out=.032): return m.push((s * (.68 - out), D1 + h, z), ('y', -s * np.pi / 2)) # a place on the panels, looking across the way

def fittings(m, d, d1, z, g):
    """What the crew uses on the way through"""
    for s, q in ((1, 19.75), (-1, 27.0)):
        with atwall(m, s, q, 1.50, .065): monitor(m, 'reactor.0' if s > 0 else 'reactor.1', .46, .32, .03, handles=False, buttons=False)
        with atwall(m, s, q, 1.27): m.box(.46, .06, .035, K['graphite'], r=.006, at=(0, 0, .017)); [knob_at(m, x) for x in (-.16, -.08)]; [m.dot(c, .007, at=(x, 0, .0355)) for x, c in ((.06, 0x59e08a), (.10, 0x59e08a), (.14, 0xffb340))]
    for s, q, h in ((-1, 19.1, 1.52), (1, 22.35, 1.60), (-1, 23.6, 1.60), (1, 27.5, 1.52)):
        with atwall(m, s, q, h, .034): trefoil(m, .062)
    youarehere(m, 'reactor', (-.68 + .047, D1 + 1.55, 20.42), np.pi / 2)
    with atwall(m, -1, 19.75, 1.42): # dosemeters in their rack, a list, the detector for hands and clothes
        m.box(.44, .30, .02, 0x59636a, r=.005, at=(0, 0, .01)); m.word('DOSEMETERS', .022, at=(0, .125, .021), ink=0xe8e4d8)
        for r in range(3):
            m.box(.40, .012, .035, BARE, 'steel', at=(0, .05 - r * .085, .035))
            for k in range(9):
                if (k * 5 + r * 3) % 7 == 2: continue
                def badge(): m.box(.024, .05, .012, [0x1d2b45, 0x1d2b45, 0x7a1f1a][(k + r) % 3], 'plastic', at=(-.168 + k * .042, .082 - r * .085, .036)); m.box(.018, .012, .001, K['paper'], 'plastic', r=0, at=(-.168 + k * .042, .092 - r * .085, .0428))
                if (k + r) % 3 < 2: badge(); continue
                with loose(m, 'dosemeter', 'sinks'): badge()
    with atwall(m, -1, 19.34, 1.62): boardhung(m)
    with atwall(m, -1, 25.80, 1.16): pocket(m, (0x7a1f1a, 0x24405e, 0xb98a2c), name='DOSE RECORDS')
    with loose(m, 'meter', 'sinks'), atwall(m, 1, 21.84, 1.35): m.box(.16, .24, .09, 0xc9a227, r=.012, at=(0, 0, .045)); m.pipe([[-.03, .12, .05], [-.03, .16, .05], [.03, .16, .05], [.03, .12, .05]], .009, K['dark'], 'rubber', 7, bend=.02); m.push((0, .03, .092)); gauge(m, .045, turn=.1, name='CPS'); m.pop(); m.pipe([[.05, -.12, .06], [.05, -.25, .05], [.0, -.36, .05], [-.08, -.25, .05], [-.09, -.08, .05]], .007, K['cable'], 'rubber', 6, bend=.05); m.box(.03, .16, .03, K['graphite'], 'plastic', at=(-.095, .0, .04))
    with atwall(m, 1, 20.5, 1.36): phone(m)
    with loose(m, 'extinguisher', 'sinks'), atwall(m, 1, 19.08, .30, .09): extinguisher(m)
    # hand wheels on long spindles that go through the shield: the main steam stop valves, shut from here if the engine room has to be left
    for s in (-1, 1):
        with atwall(m, s, 26.45, 1.32): leadpanel(m, .36, .36, 0x7f8a84, .03, .15); m.push((0, 0, .03), *TURN['z']); m.turned([[.06, 0], [.06, .03], [.03, .04], [.018, .05], [.018, .06]], BRONZE, 'paint', 18); m.pop(); m.push((0, 0, .095), *TURN['z']); wheel(m, .135, K['red'], 5); m.pop(); tag(m, 'MAIN STEAM ' + ('STBD' if s > 0 else 'PORT'), .30, .045, at=(0, -.245, .002)); tag(m, 'SHUT  >', .1, .03, at=(0, .155, .034), col=K['white'])
    # a sample cabinet, a shielded door down into the compartment (locked while the reactor runs)
    with m.part('shield.star'):
        with atwall(m, 1, 23.35, .98):
            m.box(.74, 1.52, .035, 0x7f8a84, r=.01, at=(0, 0, .0175)); m.box(.62, 1.40, .03, K['yellow'], r=.012, at=(0, 0, .045)); m.box(.56, 1.34, .012, WALL, r=.01, at=(0, 0, .062)); [(m.box(.05, .16, .035, BARE, 'steel', r=.006, at=(-.335, q, .055)), lie_rod(m, (-.335, q - .08, .075), .014, .16)) for q in (-.45, .45)]
            for a in range(6): # the bars that hold it
                with m.push((0, -.22, .07), ('z', a * np.pi / 3)): m.box(.20, .022, .012, BARE, 'steel', at=(.16, 0, .0)); m.box(.05, .05, .03, BARE, 'steel', at=(.255, 0, .0))
            with m.push((0, -.22, .10), *TURN['z']): wheel(m, .12, 0xc8c8bc, 6)
            m.box(.05, .07, .03, K['brass'], 'steel', r=.006, at=(.25, -.48, .08)); m.pipe([[.235, -.445, .08], [.235, -.42, .08], [.265, -.42, .08], [.265, -.445, .08]], .005, K['steel'], 'steel', 6, bend=.01); m.push((0, .46, .0685)); trefoil(m, .075); m.pop(); m.word('REACTOR COMPARTMENT', .030, at=(0, .25, .0685), ink=0x7a1450); m.word('NO ENTRY WITH REACTOR AT POWER', .019, at=(0, .205, .0685), ink=0x15181a)
    with atwall(m, -1, 22.6, 1.30): m.box(.52, .62, .09, SEA, r=.012, at=(0, 0, .045)); m.box(.48, .58, .012, 0xc3c8bd, r=.006, at=(0, 0, .092)); [m.push((-.14 + (k % 3) * .14, .14 - (k // 3) * .17, .098)) and (cock(m, .010, BARE, [K['red'], K['green'], K['blue']][k % 3]), m.pop()) for k in range(6)]; [m.pipe([[-.14 + k * .14, .215, .092], [-.14 + k * .14, .195, .108], [-.14 + k * .14, -.10, .108], [-.14 + k * .14, -.12, .092]], .006, BARE, 'steel', 6) for k in range(3)]; m.word('COOLANT SAMPLES', .022, at=(0, .26, .099), ink=0x15181a); m.box(.44, .03, .05, BARE, 'steel', r=.005, at=(0, -.23, .11))
    with atwall(m, -1, 24.25, 1.45): m.box(.42, .30, .008, K['white'], 'plastic', r=.003, at=(0, 0, .006)); m.word('PASS WITHOUT STOPPING', .026, at=(0, .09, .0105), ink=0x7a1450); m.word('WHEN THE RED LAMP IS LIT', .020, at=(0, .05, .0105), ink=0x15181a); [m.word(t, .015, at=(0, -.0 - k * .03, .0105), ink=0x15181a) for k, t in enumerate(('1  WEAR A DOSEMETER', '2  SHUT BOTH DOORS BEHIND YOU', '3  NOTHING IS KEPT HERE', '4  REPORT EVERY LEAK'))]
    rnd = np.random.default_rng(81)
    for s in (-1, 1): # the lower panels are knocked by everything that is carried through here
        for q in np.arange(19.2, 27.8, 1.16):
            with atwall(m, s, q, .49, .0305): chips(m, .9, .74, 7, rnd, 0x7c8680, .014, edge=False)
    with atwall(m, 1, 24.35, 1.66): item(m, np.random.default_rng(4), 2, .15, .1)
    # above the heads: pipes, trays, and the lamps between them
    pipes(m, d, [(.42, 5.12, .045, 'CHILL WATER', (20.6,)), (.54, 5.10, .03, 'HP AIR', ()), (.30, 5.14, .035, 'FIRE MAIN', (24.9,)), (.55, 5.30, .05, 'FRESH WATER', ()), (.40, 5.32, .028, 'HYDRAULIC', ()), (-.10, 5.33, .05, 'SEA WATER', ()), (.10, 5.36, .03, 'LP AIR', ())]); tray(m, d, -.44, 5.10, .34, 9, hang=False); tray(m, d, -.40, 5.36, .40, 11, hang=False)
    for q in np.arange(19.2, 27.9, 1.2): m.box(1.40, .05, .05, SEA, r=.003, at=(0, 5.02, q)); [m.box(.014, .62, .014, K['trim'], 'steel', at=(x, 5.34, q)) for x in (-.62, -.22)]
    glow(m, d1, [(0, q, 2.10) for q in (19.2, 20.9, 22.6, 24.3, 26.0, 27.4)], .8, .14, 1.15); redlamps(m, [(0, q) for q in (18.9, 20.05, 21.75, 23.45, 25.15, 26.7, 27.75)], d1.y + 2.12, 1.6); air(m, -.20, 4.98, 23.4)
    with m.push((.0, 5.0, 23.2)): m.rod(.05, .03, K['graphite'], 'paint', 16, at=(0, -.03, 0)); m.turned([[0, -.11], [.03, -.10], [.042, -.08], [.042, -.03]], 0x7a1712, 'gloss', 16)
def glow(m, d, at, l, w, power):
    """Lamps weaker than the usual ones, for narrow places"""
    for x, z, h in at:
        with m.push((x, d.y + h, z)): light(m, l, w, power=power)
def plan(m, zone, at, facing):
    """The plan of the boat with the place where one stands, on brackets: behind it is the plating between two stiffeners"""
    youarehere(m, zone, at, facing)
    with m.push(at, ('y', facing)): [m.hold((x, y, 0), (0, 0, -1), .25, r=.008) for x in (-.28, .28) for y in (-.17, .17)]
def knob_at(m, x):
    with m.push((x, 0, .036), *TURN['z']): knob(m, .016)
def lie_rod(m, at, r, l): m.rod(r, l, BARE, 'steel', 12, at=at)

def vessel(m, d):
    """The reactor: a tank of water and lead round it, the lid with its studs, and the drives of the control rods under the passage"""
    with m.part('reactor'):
        m.turned([[0, -4.7], [1.6, -4.7], [1.76, -4.62], [1.8, -4.5], [1.8, .1], [1.78, .16], [1.3, .17]], 0x95a296, 'paint', 64, sharp=30, at=(0, 0, 22.4)); [m.turned([[1.8, y - .05], [1.87, y - .045], [1.87, y + .045], [1.8, y + .05]], 0x95a296, 'paint', 64, at=(0, 0, 22.4)) for y in (-3.4, -2.2, -1.0, .05)]
        # the vessel itself and the core in it, seen in the cutaway
        m.turned([[0, -4.1], [.5, -4.0], [.95, -3.6], [1.1, -3.1], [1.1, .15]], 0x9aa39c, 'steel', 40, sharp=60, at=(0, 0, 22.4)); m.turned([[1.0, .15], [1.0, -3.1], [.85, -3.5], [.4, -3.85], [0, -3.9]], 0x4d5654, 'steel', 40, sharp=60, at=(0, 0, 22.4)); m.turned([[0, -3.3], [.8, -3.3], [.8, -1.3], [0, -1.3]], 0x35506a, 'grille', 32, at=(0, 0, 22.4)); [m.rod(.03, 2.2, BARE, n=6, at=(a * .24, -1.3, 22.4 + b * .24)) for a in (-2, -1, 0, 1, 2) for b in (-1, 0, 1)]
        with m.push((0, 0, 22.4)):
            bolts(m, 1.68, 40, .165, .02, .03); m.turned([[1.16, .1], [1.16, .42], [1.14, .44], [1.0, .45]], 0x9aa39c, 'steel', 56); m.turned([[1.18, .46], [1.18, .74], [1.14, .76], [.92, .765]], 0x9aa39c, 'steel', 56)
            for a in np.arange(32) * np.pi / 16: p = (np.cos(a) * 1.07, .765, np.sin(a) * 1.07); m.rod(.042, .07, K['steel'], n=6, at=p); m.rod(.026, .17, BARE, n=8, at=p)
            m.turned([[.95, .74], [.93, .86], [.80, 1.02], [.55, 1.12], [.0, 1.16]], 0x8f9a94, 'paint', 48, sharp=60)
            for x, z in [(.24 * (i + (j % 2) / 2), .208 * j) for i in range(-3, 4) for j in range(-3, 4)]: # rod drives: a flanged foot, the housing, coils, the head with its plug
                if np.hypot(x, z) > .72: continue
                y = 1.16 - .28 * (np.hypot(x, z) / .8) ** 2; m.turned([[.05, y - .05], [.05, y + .10], [.075, y + .105], [.075, y + .14], [.045, y + .145], [.045, 1.50], [.065, 1.505], [.065, 1.86], [.04, 1.87], [.04, 1.98], [0, 1.985]], BARE, 'steel', 12, at=(x, 0, z)); m.pipe([[x, 1.97, z], [x, 2.06, z], [x * 1.6 + .3 * np.sign(x + .01), 2.10, z], [1.25 * np.sign(x + .01), 2.02, z * 1.4]], .012, K['cable'], 'rubber', 6, bend=.05)
            for s in (-1, 1): m.box(.14, .05, 1.9, K['trim'], 'steel', at=(s * 1.28, 1.98, 0)); [m.box(.04, 1.5, .04, IRON, at=(s * 1.28, 1.23, q)) for q in (-.9, .9)]
            m.turned([[1.02, 1.28], [1.04, 1.28], [1.04, 1.42], [1.02, 1.42]], 0xc8961a, 'paint', 44)
def steamer(m, d, s):
    """A steam generator: tubes below, drum above, lagging held by sheets with bands; hot water in and out at the foot, steam out at the top"""
    x, z = s * 2.7, 25.9
    with m.part('steam.' + ('star' if s > 0 else 'port')):
        with m.push((x, 0, z)):
            m.turned([[0, -4.0], [.4, -3.98], [.72, -3.8], [.80, -3.55], [.80, -3.3]], CAST, 'paint', 44, sharp=60); joint(m, .80, -3.2, CAST, over=1.12, t=.09, n=30, s=44); m.turned([[.84, -3.1], [.84, -1.0], [1.05, -.45], [1.05, 1.15], [1.0, 1.45], [.84, 1.66], [.55, 1.82], [.22, 1.88]], LAG, 'lagging', 48, sharp=70)
            for y, r in ((-2.9, .84), (-2.2, .84), (-1.5, .84), (-.3, 1.05), (.2, 1.05), (.7, 1.05), (1.15, 1.05)): m.turned([[r + .003, y - .02], [r + .008, y - .015], [r + .008, y + .015], [r + .003, y + .02]], BARE, 'steel', 48); m.box(.03, .05, .06, BARE, 'steel', at=(-s * (r + .015), y, .1))
            m.turned([[1.055, .42], [1.12, .43], [1.12, .47], [1.055, .48]], IRON, 'paint', 48); [m.box(.35, .30, .16, IRON, at=(np.cos(a) * 1.2, .28, np.sin(a) * 1.2)) for a in (0, np.pi / 2, np.pi, -np.pi / 2)]
            with m.push((-s * 1.06, -.1, -.1), ('y', -s * np.pi / 2)): m.rod(.02, 1.1, 0x9fb7b7, 'gloss', 10, at=(0, 0, .05)); [m.box(.09, .07, .09, K['brass'], 'steel', r=.006, at=(0, q, .05)) for q in (0, 1.1)]; tag(m, 'STEAM GENERATOR ' + ('STBD' if s > 0 else 'PORT'), .62, .09, at=(.5, .9, .02))
    lagged(m, [[x, 1.85, z], [x, 3.55, z], [s * 2.9, 3.85, z + .1], [s * 3.6, 3.75, z + .6], [s * 4.0, 3.15, z + 1.2], [s * 4.0, 3.15, 27.95]], .17, every=.5, flanges=(.16,), sides=24)
    with m.push((s * 3.95, 3.15, 27.45)): stopvalve(m, .155, LAG)
    spindle = [[s * .98, D1 + 1.32, 26.45], [s * 2.6, D1 + 1.32, 26.45], [s * 3.7, 4.05, 27.45]]; m.pipe(spindle, .018, BARE, 'steel', 8); [m.soft(.07, .07, .07, BRONZE, 'paint', 2, 4, at=p) for p in spindle[:2]]; [m.pipe([[s * q, D1 + 1.32, 26.45], [s * q, 5.3, 26.45]], .0125, SEA, 'paint', 6) for q in (1.7, 2.5)]
    # feed water in, and the water of the reactor round and round: hot to the foot of the boiler, by the pump back
    lagged(m, [[s * 3.5, .9, 27.95], [s * 3.5, .9, 27.2], [s * 3.2, .9, 26.5]], .07, every=.4, sides=14)
    lagged(m, [[s * 1.75, -1.6, 22.9], [s * 2.3, -1.6, 23.6], [s * 2.5, -2.4, 24.6], [s * 2.5, -3.6, 25.2]], .24, 0xb6bbb2, every=.45, sides=24, flanges=(.5,)); lagged(m, [[s * 3.1, -3.7, 25.3], [s * 3.55, -3.75, 24.7], [s * 3.55, -3.3, 23.7]], .24, 0xb6bbb2, every=.45, sides=24); lagged(m, [[s * 3.1, -2.8, 23.2], [s * 2.3, -2.4, 22.8], [s * 1.75, -2.4, 22.5]], .24, 0xb6bbb2, every=.45, sides=24)
def coolant(m, d, s):
    x, z = s * 3.55, 23.2
    with m.part('coolant.' + ('star' if s > 0 else 'port')), m.push((x, 0, z)):
        m.turned([[0, -3.5], [.22, -3.48], [.42, -3.3], [.5, -3.05], [.5, -2.8], [.42, -2.55], [.36, -2.5]], CAST, 'paint', 36, sharp=60); joint(m, .36, -2.42, CAST, over=1.25, t=.06, n=16, s=32); m.turned([[.34, -2.36], [.34, -2.0], [.40, -1.98], [.40, -1.9], [.36, -1.88], [.36, -1.2], [.41, -1.18], [.41, -1.1], [.34, -1.0], [.0, -.9]], 0x6d7f8c, 'paint', 32); [m.turned([[.365, y], [.40, y + .005], [.40, y + .02], [.365, y + .025]], 0x6d7f8c, 'paint', 32) for y in np.arange(-1.8, -1.25, .09)]; [m.turned([[.39, -.0], [.41, .02], [.39, .04]], BARE, 'steel', 32, at=(0, y, 0)) for y in (-2.2, -2.1)]
        m.box(.3, .34, .22, 0x6d7f8c, r=.012, at=(-s * .42, -1.55, 0)); [m.pipe([[-s * .42, -1.72, q], [-s * .42, -2.3, q], [s * .6, -2.6, q + .5]], .025, K['cable'], 'rubber', 8, bend=.12) for q in (-.06, 0, .06)]; [m.pipe([[np.cos(a) * .55, -3.9, np.sin(a) * .55], [np.cos(a) * .42, -2.9, np.sin(a) * .42]], .06, IRON, 'paint', 10) for a in np.arange(3) * 2 * np.pi / 3 + .5]
def pressure(m, d):
    with m.part('pressurizer'), m.push((-3.5, 0, 20.0)):
        m.turned([[0, -2.4], [.3, -2.37], [.52, -2.2], [.6, -1.95], [.6, 1.35], [.52, 1.62], [.3, 1.84], [0, 1.9]], LAG, 'lagging', 40, sharp=70); [m.turned([[.603, y - .02], [.608, y - .015], [.608, y + .015], [.603, y + .02]], BARE, 'steel', 40) for y in (-1.8, -1.1, -.4, .3, 1.0)]
        for a in np.arange(12) * np.pi / 6: m.rod(.022, .22, K['brass'], n=8, at=(np.cos(a) * .36, -2.52, np.sin(a) * .36)); m.pipe([[np.cos(a) * .36, -2.52, np.sin(a) * .36], [np.cos(a) * .36, -2.68, np.sin(a) * .36], [.3, -2.95, .5]], .008, K['cable'], 'rubber', 5, bend=.05)
        m.turned([[.61, -.95], [.74, -.94], [.74, -.9], [.61, -.89]], IRON, 'paint', 36)
    m.pipe([[-3.5, 1.88, 20.0], [-3.5, 2.3, 20.0], [-3.1, 2.45, 20.0], [-2.3, 2.45, 20.4]], .05, BARE, 'steel', 14, bend=.12); lagged(m, [[-3.5, -2.35, 20.0], [-3.5, -3.1, 20.0], [-3.0, -3.1, 21.2], [-2.5, -2.2, 23.0], [-2.3, -2.2, 23.5]], .09, 0xb6bbb2, every=.4, sides=16)
    with m.push((-2.3, 2.45, 20.4)): stopvalve(m, .05, BARE)

def compartment(m, d, d2):
    """Ways of plate on both sides at the height of deck 2, a landing below the shielded door with its ladder, coolers, and the bilge"""
    out = lambda o: (lambda q: float(d2.half(.35, q, o)))
    for a, b, x in ((18.62, 20.7, 2.0), (20.7, 24.6, 4.3), (24.6, 27.9, 4.1)):
        for s in (-1, 1):
            if s < 0 and a < 19: sheet(m, d2, D2, 1, DECKS, 'plate', [(-5.5, -4.25)], z0=a, z1=b); sheet(m, d2, D2, 1, DECKS, 'plate', [(-4.25, -x)], z0=a, z1=19.25); continue
            sheet(m, d2, D2, 1, DECKS, 'plate', [(x, out(.12))] if s > 0 else [(lambda q: -out(.12)(q), -x)], z0=a, z1=b)
            edge(m, d, s * x, s * x, D2, a, b, toe=False); rail(m, [(s * (x + .06), a + .05), (s * (x + .06), b - .05)], D2)
    sheet(m, d2, D2, 1, DECKS, 'plate', [(-2.0, 2.0)], z0=18.62, z1=19.5); under(m, d, D2, (lambda q: -2.0), (lambda q: 2.0), 18.62, 19.5); rail(m, [(-1.95, 19.45), (1.95, 19.45)], D2)
    # the landing behind the shielded door and the ladder from it
    m.box(1.1, .05, 1.1, DECKS, 'plate', r=.004, at=(1.56, D1 - .03, 23.35)); [m.box(1.1, .12, .03, SEA, at=(1.56, D1 - .11, 23.35 + q)) for q in (-.53, .53)]; rail(m, [(1.05, 22.84), (2.06, 22.84), (2.06, 23.1)], D1); rail(m, [(2.06, 23.6), (2.06, 23.86), (1.05, 23.86)], D1)
    a = np.array([2.10, D1, 23.35]); b = np.array([4.25, D2, 23.35]); [m.pipe([a + [0, .0, q], b + [0, .0, q]], .025, SEA, 'paint', 10) for q in (-.24, .24)]; [m.box(.16, .02, .46, DECKS, 'plate', r=0, at=tuple(a + (b - a) * t)) for t in np.linspace(.08, .94, 9)]; [m.pipe([a + [0, .9, q], b + [0, .9, q]], .016, SEA, 'paint', 8) for q in (-.26, .26)]
    for s in (-1, 1): # fan coolers high on the sides
        with at_hull(m, d, 21.5, np.radians(37) if s > 0 else np.pi - np.radians(37), .80): m.box(1.3, .8, .55, 0x8f9c90, r=.015); m.box(1.1, .6, .01, K['dark'], 'grille', r=0, at=(0, 0, .281)); [m.box(1.16, .02, .03, 0x8f9c90, at=(0, q, .285)) for q in np.linspace(-.28, .28, 8)]; [m.pipe([[q, -.4, 0], [q, -.8, 0], [q, -1.3, -.35]], .035, SEA, 'paint', 10, bend=.12) for q in (-.4, -.25)]
        pipes(m, d, [(s * 4.45, 2.75, .05, 'SEA WATER', (20.5,)), (s * 4.35, 2.58, .035, 'FRESH WATER', (24.0,)), (s * 4.55, 2.95, .03, 'HP AIR', ())], hang=False); [m.box(.5, .03, .05, SEA, at=(s * 4.55, 2.51, z)) for z in d.frames]
        lagged(m, [[s * 1.55, 1.2, 18.48], [s * 1.55, 1.2, 19.1], [s * 1.75, 2.1, 19.6], [s * 1.75, 2.15, 21.4], [s * 2.2, 1.0, 21.9], [s * 1.9, .0, 22.2], [s * 1.5, -.7, 22.3]], .055, every=.5, sides=12)
    lights(m, d2, [(s * 1.5, q, 1.86) for s in (-1, 1) for q in (19.8, 24.3)], w=.26); lights(m, d, [(s * 2.9, q, 4.55 - d.y) for s in (-1, 1) for q in (20.9, 24.9)], w=.28); lights(m, d, [(s * 3.4, q, -.1 - d.y) for s in (-1, 1) for q in (21.5, 26.9)], w=.22, red=False)

def reactor(boat):
    m = Works(); m.boat = boat; d = Hull(boat, 1, 18.5, 28, y=-5.6); d1, d2 = Hull(boat, 1, 18.5, 28), Hull(boat, 2, 18.5, 28); m.air = [[-.68, D1, 18.6], [.68, 5.05, 27.9]]; m.eye = [0, D1 + 1.5, 23.2]
    low = Hull(boat, 1, 18.5, 28, y=-2.4); m.cell = .18; lining(m, low, 0xa6b6a3); shellplate(m, d, np.radians(203), np.radians(337)); m.cell = .14; ribs(m, d, SEA, bolts=False); sides(m, d, [z + .75 for z in d.frames if z < 27], -.4, 1.15, 6, n=(4, 9)); dressed(m, d, [z + .75 for z in d.frames if z < 27], (.2, .62, -.12), 8)
    z, g = bulkhead(m, d, 0, doors=['silos-reactor'], col=0xaabca9, label='MISSILE ROOM', marks=False, stiff=[-4.6, -3.6, -2.6, -1.5, 1.5, 2.6, 3.6, 4.6]); z2, g2 = bulkhead(m, d, 1, doors=['reactor-auxiliary'], col=0xaabca9, label='AUXILIARY MACHINERY', marks=False, stiff=[-4.9, -3.0, -1.5, 1.5, 3.0, 4.9]); m.cell = .14
    wall(m, z, g, D2, [(2.1, 2.9, 0, .8, .5), (3.1, 2.7, 1, .9, 1.5), (-2.1, 2.9, 3, .8, .5), (-3.2, 2.9, 0, .8, .9), (4.1, 1.7, 2, 1.0, .7)], 11); wall(m, z2, g2, D2, [(2.2, 2.9, 0, .8, .5), (-2.2, 2.9, 1, .9, 1.5), (1.9, 1.3, 3, .7, .6), (-1.9, 1.3, 0, .7, .6)], 12)
    passage(m, d, d1); fittings(m, d, d1, z, g); vessel(m, d); pressure(m, d); compartment(m, d, d2)
    for s in (-1, 1): steamer(m, d, s); coolant(m, d, s)
    lanterns(m, d1, [(.52, 1.98, 18.72, 0), (-.52, 1.98, 27.78, np.pi)])
    return m

# ---------------------------------------------------------------- auxiliary machinery: three decks between reactor and engine room
def room_of(boat, no, doors0=(), doors1=(), col=0xa6b6a3, pads=(), holes=()):
    m = Works(); m.boat = boat; d = Hull(boat, no, 28, 39); lining(m, d, col); ribs(m, d, SEA, bolts=False); deck(m, d, col=DECKS, surf='plate', mats=pads, holes=holes); ladder(m, d)
    ends = [bulkhead(m, d, k, doors=dd, col=0xaabca9, label=l, marks=False, stiff=st) for k, dd, l, st in ((0, doors0, 'REACTOR', [-4.4, -3.2, -2.2, -1.2, 1.2, 2.2, 3.2, 4.4]), (1, doors1, 'ENGINE ROOM', [-4.2, -3.0, -1.9, 1.15, 3.6, 4.5]))]; m.cell = .14
    if d.top is not None: roof(m, d, col=0xaebfae)
    return m, d, ends
def turned_to(m, x, y, z, a): return m.push((x, y, z), ('y', a)) # a = 0 looks aft, pi/2 to starboard, -pi/2 to port

def antitube(m, d, i, x, z):
    """A launch tube for anti-missiles: from a foot on the deck up through the hull, with its collar, gas outlet, cable and the box that tests it"""
    s = np.sign(x)
    with m.part(f'anti.{i}'), m.push((x, 0, z)):
        m.turned([[.52, 2.9], [.52, 2.93], [.44, 2.95], [.40, 3.02], [.40, 3.33]], CAST, 'paint', 36); bolts(m, .48, 14, 2.93, .016, .025); joint(m, .40, 3.36, 0x8b9a8d, over=1.08, t=.05, n=16, s=36)
        m.turned([[.40, 3.408], [.37, 3.409], [.37, 4.2], [.40, 4.21], [.40, 4.29], [.37, 4.30], [.37, 5.0], [.46, 5.04], [.46, 5.12], [.40, 5.16], [.40, 6.2]], 0x8b9a8d, 'paint', 36); m.turned([[.370, 3.62], [.375, 3.621], [.375, 3.699], [.370, 3.70]], K['yellow'], 'paint', 36); m.turned([[.41, 4.235], [.415, 4.24], [.415, 4.26], [.41, 4.265]], BARE, 'steel', 36)
        bolts(m, .43, 14, 5.04, .014, -.02)
        with m.push((-s * .375, 4.02, 0), ('y', -s * np.pi / 2)): m.box(.34, .11, .006, K['yellow'], 'plastic', r=.002, at=(0, 0, .0)); m.word(f'ANTI-MISSILE {i + 1}', .036, at=(0, .016, .004), ink=0x111111); m.word('EXPLOSIVE', .018, at=(0, -.03, .004), ink=0x7a1712)
        with m.push((-s * .41, 3.72, -.12), ('y', -s * np.pi / 2)): cabinet(m, .20, .28, .10, BOXES, None, vents=False); [m.dot(c, .007, at=(-.05 + k * .05, .07, .118)) for k, c in enumerate((0x59e08a, 0x59e08a, 0xffb340))]; m.pipe([[.05, -.14, .05], [.05, -.30, .05], [.05, -.48, -.02], [.05, -.74, -.05]], .014, K['cable'], 'rubber', 6, bend=.06)
        with m.push((0, 4.55, .40)): m.pipe([[.0, 0, -.05], [0, 0, .07], [0, .25, .07], [0, .7, .02]], .05, SEA, 'paint', 14, bend=.08)
def launchwell(m, d):
    """The well in which the canister launcher rides up on its lift: a tight box of plate with its door, rams on the corners and the panel"""
    x0, x1, y0, y1, z0, z1 = -1.7, 1.7, 3.3, 5.75, 34.2, 37.9; zc = (z0 + z1) / 2; COL = 0x8b9a8d
    with m.part('launcher'):
        m.box(3.4, y1 - y0, z1 - z0, COL, r=.02, at=(0, (y0 + y1) / 2, zc), skip='Y'); m.box(3.3, .40, z1 - z0 - .1, IRON, r=.01, at=(0, 3.1, zc), skip='yY'); m.box(3.5, .10, z1 - z0 + .1, COL, r=.01, at=(0, 3.34, zc)); m.box(3.5, .10, z1 - z0 + .1, COL, r=.01, at=(0, 4.62, zc))
        for s in (-1, 1):
            row(m, [s * 1.73, 3.39, z0 + .1], [s * 1.73, 3.39, z1 - .1], 22, .014, .02); [m.box(.09, 1.18, .02, COL, r=.003, at=(s * 1.74, 3.98, z), skip='yY') for z in np.arange(z0 + .25, z1, .62)]; [m.box(.09, 1.2, .02, COL, r=.003, at=(s * 1.74, 5.2, z), skip='yY') for z in np.arange(z0 + .25, z1, .62)]
            for z in (z0 - .10, z1 + .10): m.turned([[0, 2.95], [.09, 2.96], [.09, 3.05], [.075, 3.06], [.075, 4.5], [.09, 4.51], [.09, 4.6], [.05, 4.62], [.045, 4.63], [.045, 5.7]], SEA, 'paint', 20, at=(s * 1.55, 0, z)); hose(m, [s * 1.47, 3.12, z], [s * 1.2, 2.93, z], .12, .018, (-s, .3, 0), (0, 1, 0)); m.box(.24, .05, .24, IRON, r=.004, at=(s * 1.55, 2.93, z))
            with turned_to(m, s * 1.7885, 4.98, zc + .1, s * np.pi / 2): m.box(.9, .15, .005, K['yellow'], 'plastic', r=.002); m.word('CANISTER LAUNCHER', .062, at=(0, .015, .004), ink=0x111111); m.word('KEEP CLEAR OF THE LIFT', .024, at=(0, -.045, .004), ink=0x111111)
        # its front, what one sees on coming in: the access door, a small window, the panel with its display
        with turned_to(m, 0, D1, z0, np.pi):
            with m.push((.0, 1.52, .115)): monitor(m, 'launcher.0', .56, .38, .03, handles=False)
            m.box(.62, .46, .08, 0x59636a, r=.006, at=(0, 1.52, .04)); m.box(.62, .20, .05, K['graphite'], r=.008, at=(0, 1.18, .025)); [at_z(m, (-.22 + k * .11, 1.20, .05), lambda: (toggle(m, guard=k in (0, 3), up=k != 1))) for k in range(5)]; [m.dot([0x59e08a, 0xffb340, 0x59e08a, 0xff5a45, 0x59e08a][k], .007, at=(-.22 + k * .11, 1.255, .0505)) for k in range(5)]; m.word('LIFT   DOORS   TEST   FIRE   LAMP', .015, at=(0, 1.115, .0505), ink=0xe8e4d8)
            with m.push((-.98, 1.02, .0)):
                m.box(.80, 1.12, .03, 0x7f8a84, r=.012, at=(0, 0, .015)); m.box(.68, 1.0, .03, COL, r=.02, at=(0, 0, .04)); [hexhead_z(m, .016, .02, (a * .37, q, .03)) for a in (-1, 1) for q in np.linspace(-.5, .5, 7)]; [hexhead_z(m, .016, .02, (q, a * .53, .03)) for a in (-1, 1) for q in np.linspace(-.24, .24, 4)]; [m.pipe([[a, .22, .055], [a, .22, .11], [a, -.02, .11], [a, -.02, .055]], .012, BARE, 'steel', 7, bend=.03) for a in (-.26, .26)]; m.word('ACCESS', .05, at=(0, .36, .0555), ink=0x15181a); m.word('LIFT LOCKED BEFORE OPENING', .018, at=(0, .31, .0555), ink=0x7a1712)
            with m.push((.98, 1.30, .0)): gauges(m, 2, 2, [('BAR', 'LIFT PORT'), ('BAR', 'LIFT STBD'), ('BAR', 'RETURN'), ('C', 'OIL')], .06)
            with m.push((.98, .72, .02)): block(m, .62, .26, 21)
def flasks(m, d, s):
    """Air at 250 bar to blow the ballast tanks: five flasks a side in their cradle, each with its valve, one header"""
    x, y, z, w, h, l = part(m, d, 'flasks.' + ('star' if s > 0 else 'port')); r = .185; za = z - l / 2 + .28
    with m.part('flasks.' + ('star' if s > 0 else 'port')):
        for j, n in ((0, 2), (1, 2)):
            for k in range(n):
                X, Yy = x + (k - (n - 1) / 2) * .40, D1 + .26 + j * .42
                with lie(m, (X, Yy, za)): m.turned([[0, 0], [.03, .005], [.035, .06], [.07, .09], [.14, .15], [r - .01, .22], [r, .30], [r, 2.72], [r - .01, 2.80], [.14, 2.87], [.05, 2.93], [0, 2.94]], [0x7d8b92, 0x87958a][j], 'paint', 30, sharp=60); m.turned([[r + .001, 2.3], [r + .002, 2.31], [r + .002, 2.43], [r + .001, 2.44]], K['blue'], 'paint', 30)
                m.box(.06, .07, .08, K['brass'], 'steel', r=.008, at=(X, Yy, za - .04)); m.push((X, Yy, za - .09), *TURN['z']); m.push((0, 0, 0), ('x', np.pi)); wheel(m, .045, K['blue'], 4); m.pop(); m.pop(); m.pipe([[X, Yy, za - .05], [X + .09 + j * .026, Yy, za - .05], [X + .09 + j * .026, D1 + .90 - j * .024, za - .05 - j * .012], [x + .28, D1 + .93 - j * .024, za - .05 - j * .012]], .010, BARE, 'steel', 7, bend=.03)
                with m.push((X, Yy, za + 1.0), ('y', -s * np.pi / 2)) if k == (0 if s > 0 else 1) else m.push((X, Yy, za + 1.0)): m.word('AIR 250 BAR', .05, at=(0, .0, r + .002), ink=0xe8e4d8) if k == (0 if s > 0 else 1) else None
        for q in (za + .45, za + 1.45, za + 2.45):
            [m.box(.05, h - .02, .06, IRON, r=.004, at=(x + a * .39, D1 + h / 2, q)) for a in (-1, 1)]; [m.box(.82, .05, .05, IRON, r=.004, at=(x, D1 + e, q)) for e in (.045, .47, .90)]
            for j in range(2):
                for a in (-.2, .2): m.box(.16, .012, .044, K['dark'], 'rubber', at=(x + a, D1 + .072 + j * .42, q))
        m.pipe([[x + .28, D1 + .93, za - .05], [x + .28, D1 + .94, za + 3.1], [s * 3.62, D1 + 1.2, za + 3.1], [s * 3.55, D1 + 1.5, za + 3.1], [s * 3.9, D1 + 1.8, za + 3.1]], .022, BARE, 'steel', 9, bend=.06)
        with turned_to(m, x - s * .405, D1 + .90, za + 1.0, -s * np.pi / 2): m.box(.95, .09, .004, K['yellow'], 'plastic', r=.001); m.word('HIGH-PRESSURE AIR', .048, at=(0, 0, .003), ink=0x111111)
def at_z(m, p, f):
    with m.push(p, *TURN['z']): f()

def comforts(m, d, y, mats, a0, a1):
    """What the three auxiliary decks have alike: nonslip coat [x, z, w, l, yellow lines], the pins of the insulation"""
    for x, z, w, l, e in mats: nonslip(m, x, z, w, l, y, e)
    pins(m, d, [z + .75 for z in d.frames if z < 38], a0, a1)
def aux1(boat):
    """Deck 1: where one comes out of the passage. Escape trunk, launch tubes, the well of the launcher, both main steam pipes along the sides"""
    m, d, ((z0, g0), (z1, g1)) = room_of(boat, 1, ['reactor-auxiliary'], ()); m.air = [[-2.9, D1, 28.1], [2.9, 5.5, 38.9]]; m.eye = [0, D1 + 1.5, 30.6]
    way_out(m, 'aft') # the escape trunk (trunks.py)
    with m.part('escape.aft'), turned_to(m, 1.9, D1, 28.2, 0): # suits in their bags behind glass doors, drawers below
        m.box(1.59, 1.49, .03, 0x9a3b1f, r=.005, at=(0, .745, .017)); [m.box(.03, 1.5, .48, 0x9a3b1f, r=.004, at=(q, .75, .24)) for q in (-.785, -.26, .26, .785)]; [m.box(1.57, .03, .474, 0x9a3b1f, r=.004, at=(0, q, .24)) for q in (.018, .45, .96, 1.481)]
        for k in range(3):
            for j in (0, 1):
                for a in (0, 1):
                    with loose(m, 'suit', 'floats'): m.soft(.22, .36, .17, [0xd8641c, 0xc9561a][(k + a + j) % 2], 'cloth', 4, 6, at=(-.525 + k * .525 + (a - .5) * .235, .66 + j * .52, .27))
                m.box(.3, .05, .003, K['white'], 'plastic', r=.001, at=(-.525 + k * .525, .97 + j * .515 - .0, .4825)); m.word(['SUIT 1-4', 'SUIT 5-8', 'SUIT 9-12', 'SUIT 13-16', 'HOODS', 'LIGHTS'][j * 3 + k], .026, at=(-.525 + k * .525, .97 + j * .515, .4845), ink=0x15181a)
            m.box(.50, .40, .02, 0x9a3b1f, r=.006, at=(-.525 + k * .525, .235, .485)); m.pipe([[-.6 + k * .525, .3, .495], [-.6 + k * .525, .3, .525], [-.45 + k * .525, .3, .525], [-.45 + k * .525, .3, .495]], .008, BARE, 'steel', 6, bend=.015)
        m.word('ESCAPE', .07, at=(0, 1.23, .4815), ink=0xffffff)
    for i, (x, z) in enumerate((a, b) for b in (31.3, 32.3, 33.3) for a in (-.8, .8)): antitube(m, d, i, x, z)
    launchwell(m, d); [flasks(m, d, s) for s in (-1, 1)]
    for s in (-1, 1): # on the long sides of the well: starters of its pumps, oil pipes, their filter
        for q, k in ((34.95, 0), (35.75, 1), (36.5, 3), (37.25, 0)):
            with turned_to(m, s * 1.70, D1 + 1.02, q, s * np.pi / 2): item(m, np.random.default_rng(int(q * 7) + s), k, .5, .5)
    for s in (-1, 1): # main steam from the boilers to the turbines, fenced in by a rail
        lagged(m, [[s * 4.0, 3.15, 27.95], [s * 4.0, 3.15, 39.02]], .17, every=.5, flanges=(.30, .72), sides=24); [m.box(.5, .07, .07, IRON, r=.004, at=(s * 4.0, 2.935, z)) for z in d.frames]; rail(m, [(s * 3.62, 29.1 if s > 0 else 28.3), (s * 3.62, 38.7)], D1, h=.62); m.box(.02, .22, 10.3, K['yellow'], r=.002, at=(s * 3.60, D1 + .13, 33.8)); 
        for z in (30.4, 34.9): 
            with turned_to(m, s * 3.585, D1 + .13, z, -s * np.pi / 2): m.word('MAIN STEAM   HOT', .09, ink=0x15181a)
        piped(m, d, [(s * 2.35, 4.98, .045, 'CHILL WATER', (30.2,)), (s * 2.5, 4.86, .03, 'HYDRAULIC', ()), (s * 2.18, 5.08, .035, 'FIRE MAIN' if s > 0 else 'FRESH WATER', (35.4,)), (s * 2.02, 5.16, .025, 'HP AIR', ()), (s * 1.86, 5.12, .03, 'LP AIR', ())]); tray(m, d, s * 1.55, 5.18, .30, 9, z1=34.17); m.box(.38, .13, .05, SEA, r=.004, at=(s * 1.55, 5.19, 34.135)); tray(m, d, s * 2.80, 4.62, .22, 7, hang=False); [m.box(.03, .5, .04, SEA, at=(s * 2.86, 4.80, z)) for z in d.frames]
    with m.part('exhaust'): lagged(m, [[3.38, 2.84, 28.62], [3.38, 3.65, 28.62], [2.75, 4.72, 28.62], [1.5, 5.45, 28.62]], .18, every=.45, flanges=(.25,), sides=22)
    with m.push((2.95, 4.38, 28.62), ('z', .53)): m.push((0, 0, 0), ('x', np.pi / 2)); stopvalve(m, .10, CAST); m.pop() 
    dressed(m, d, [z + .75 for z in d.frames if z < 38], (.74, .92), 31); sides(m, d, [z + .75 for z in d.frames if z < 38], .52, 1.2, 9, n=(4, 8)); crown(m, d, [z + .75 for z in d.frames if 29.5 < z < 38], 12, (1.2, 1.4), (4, 8))
    wall(m, z0, g0, D1, [(-2.75, 1.35, 3, .5, .6), (1.05, 1.75, 2, .4, .2)], 41); wall(m, z1, g1, D1, [(-2.6, 1.3, 0, .6, .6), (-1.8, 1.5, 1, .8, 1.0), (-.9, 1.5, 0, .7, .6), (-.2, 1.6, 2, .6, .8), (.5, 1.5, 0, .7, .6), (1.4, 1.45, 4, .7, .8), (2.1, 1.4, 1, .6, 1.0), (2.8, 1.2, 3, .5, .6)], 42)
    for s in (-1, 1): loom(m, d, .615, s, 12, 21 + s); loom(m, d, 1.06, s, 10, 24 + s, 29.1, 39)
    panels(m, D1, [-1.3, 0, 1.3], [28.1, 28.75]); panels(m, D1, [1.45, 2.3, 3.1], [30.6, 31.7, 32.8, 33.9]); panels(m, D1, [-3.1, -2.3, -1.45], [30.6, 31.7, 32.8, 33.9]); panels(m, D1, [1.9, 2.7, 3.5], [34.2, 35.4, 36.6, 37.8, 38.8]); panels(m, D1, [-3.5, -2.7, -1.9], [34.2, 35.4, 36.6, 37.8, 38.8])
    over(m, (0, D1 + 2.06, 30.1), (0, D1 + 2.06, 34.0)); over(m, (1.05, D1 + 2.06, 29.55), (3.0, D1 + 2.06, 29.55)); over(m, (-2.3, D1 + 2.06, 29.95), (-1.05, D1 + 2.06, 29.95))
    bar(m, [[-2.5, D1 + 1.0, z0 + g0 * .19], [-1.34, D1 + 1.0, z0 + g0 * .19]], (0, 0, 1), .0775); bar(m, [[-2.2, D1 + .84, z1 + g1 * .19], [2.3, D1 + .84, z1 + g1 * .19]], (0, 0, -1), .0775)
    for s in (-1, 1): bar(m, [[s * 2.555, D1 + 1.30, 30.8], [s * 2.555, D1 + 1.30, 33.8]], (-s, 0, 0), .06)
    comforts(m, d, D1, [(0, 28.42, 1.1, .56, True), (-1.35, 30.02, .8, .34, False), (1.9, 29.0, 1.5, .5, False)], .56, 1.25)
    for s in (-1, 1):
        overhead(m, d, s, [(.80, .062, True), (.69, .034, False)], 29.3 if s > 0 else 28.5, 38.7, 20 + s)
        for z in (34.33, 35.33, 36.13, 36.87, 37.77): grab(m, (s * 1.765, D1 + 1.22, z), (s, 0, 0), .5)
        for z in (31.3, 32.3, 33.3): grab(m, (s * 1.245, D1 + 1.20, z), (s, 0, 0), .45, out=.07)
    plan(m, 'auxiliary.1', (-1.80, D1 + 1.55, z0 + g0 * .1125), 0)
    rnd = np.random.default_rng(78)
    for s in (-1, 1): # the steam board, and the foot of the launcher's well
        for z_ in (29.6, 32.2, 36.4, 38.0):
            with turned_to(m, s * 3.5895, D1 + .225, z_, -s * np.pi / 2): chips(m, 1.2, .03, 10, rnd, 0x6f7873, .012)
        with turned_to(m, s * 1.7505, 3.34, 36.05, s * np.pi / 2): chips(m, 3.5, .09, 26, rnd, 0x9a9d98, .016)
    with turned_to(m, 0, 3.34, 34.1495, np.pi): chips(m, 3.3, .09, 24, rnd, 0x9a9d98, .016)
    dangertag(m, -1.02, D1 + 1.28, 34.155, 0xb3261e)
    with on(m, z1, g1, .95, 1.55, D1, .004): notice(m, .21, .30, 'ESCAPE', ['1  SUIT ON, HOOD OPEN', '2  TWO AT A TIME IN THE TRUNK', '3  SHUT THE LOWER HATCH', '4  FLOOD, THEN BREATHE OUT', '5  UPPER HATCH OPENS BY ITSELF'], bar=0xd8641c)
    with loose(m, 'bucket', 'floats'), m.push((-2.35, D1, 38.62), ('y', .2)): bucket(m)
    with loose(m, 'spray', 'floats'), m.push((-2.02, D1, 38.68)): spray(m)
    with loose(m, 'bag', 'sinks'), m.push((1.80, D1, 33.90), ('y', 1.5)): toolbag(m)
    with on(m, z1, g1, -.40, 1.02, D1, .0): pocket(m, (0x24405e, 0xb98a2c, 0x7a1f1a), name='LAUNCHER LOG')
    signs(m, z0, g0, D1, [(-.83, 1.42, 'WATERTIGHT DOOR', .30, K['yellow'], 0x111111)])
    with on(m, z0, g0, -1.15, .95, D1, .034): trefoil(m, .062)
    with loose(m, 'extinguisher', 'sinks'), on(m, z0, g0, .80, .12, D1, .1): extinguisher(m)
    with on(m, z0, g0, .80, 1.35, D1, .01): phone(m)
    lights(m, d, [(0, 30.95, 2.3), (0, 33.85, 2.35)] + [(s * 2.0, q, 2.16) for s in (-1, 1) for q in (31.0, 33.0)] + [(s * 2.25, q, 2.0) for s in (-1, 1) for q in (35.2, 37.2)] + [(0, 38.45, 2.1)], w=.2, l=.9); lanterns(m, d, [(.62, 2.02, 28.2, 0), (2.5, 1.75, 38.85, np.pi), (-2.5, 1.75, 38.85, np.pi)]); air(m, -.35, D1 + 2.15, 30.9)
    return m

def board(m, d): # the switchboards of the boat: five sections towards the way, rectifiers behind them
    x, y, z, w, h, l = part(m, d, 'switches.aux'); x0, x1, a = x - w / 2, x + w / 2, z - l / 2
    with m.part('switches.aux'):
        m.box(w - .95, h - .04, l - .04, 0x9aa39c, r=.01, at=(x0 + .95 + (w - .95) / 2, D2 + h / 2 - .02, z)); [m.box(w - 1.2, .05, .05, IRON, at=(x0 + .95 + (w - .95) / 2, D2 + h - .018, q)) for q in (z - 1.5, z, z + 1.5)]
        for q, a in ((z + l / 2 - .02, 0), (z - l / 2 + .02, np.pi)): # the ends: doors with louvres, a plate
            with turned_to(m, x0 + 1.72, D2, q, a): [(m.box(.70, 1.72, .014, 0x9aa39c, r=.006, at=(e, .98, .006)), [m.box(.44, .009, .006, K['dark'], 'plastic', at=(e, b + j * .026, .015)) for b in (.28, 1.40) for j in range(9)], m.box(.02, .10, .02, K['steel'], 'steel', r=.004, at=(e + .30, .98, .02)), screws(m, [(e + a1 * .33, b) for a1 in (-1, 1) for b in (.16, 1.80)], .007, z=.013)) for e in (-.37, .37)]; tag(m, 'RECTIFIERS   450 VOLTS', .46, .07, at=(-.37, 1.06, .016))
        with turned_to(m, x0 + .95, D2, z, -np.pi / 2):
            n = 5; p = l / n
            for k in range(n):
                with m.push((-l / 2 + (k + .5) * p, 0, 0)): unit_board(m, p - .008, h, .93, ['BATTERY', 'DIESEL', 'SHORE', 'ESSENTIAL BUS', 'VITAL LOADS'][k], 50 + k, kind=int(k in (3, 4)))
            board_rail(m, -l / 2 + .15, l / 2 - .15, 1.02, .94); m.box(l, .006, .7, 0x1d2022, 'rubber', r=.002, at=(0, .004, 1.30))
            with m.push((0, 1.99, .6)): m.box(l, .10, .02, K['yellow'], r=.003, at=(0, 0, .0)); [m.word('DANGER   450 VOLTS', .05, at=(q, 0, .0115), ink=0x111111) for q in (-1.4, 1.4)]
def chillers(m, d):
    """Two plants for cold water, which the electronics need more than the crew: compressor on top, condenser over evaporator, in the middle of the deck with a way on both sides"""
    x, y, z, w, h, l = part(m, d, 'coldwater'); za = z - l / 2
    with m.part('coldwater'):
        for k in range(2):
            q = za + .05 + k * 2.72; m.box(w, .09, 2.58, IRON, r=.006, at=(x, D2 + .045, q + 1.29))
            for yy, r, c in ((.40, .27, 0x7f9a86), (.90, .20, 0x8b9a8d)):
                X = x - .18; lie_shell(m, (X, D2 + yy, q + (.12 if r > .25 else .20)), r, 2.34 if r > .25 else 2.18, c)
                for e in (.45, 1.9): m.box(.5, .08, .07, IRON, at=(X, D2 + yy - r + .01, q + .12 + e))
            [m.box(.07, .95, .08, IRON, r=.004, at=(x - .18 + a * .26, D2 + .5, q + .12 + e)) for a in (-1, 1) for e in (.45, 1.9)]
            with lie(m, (x - .18, D2 + 1.28, q + .45)): motor_(m, .19, .62, BOXES, 22); m.turned([[.12, .62], [.12, .70], [.20, .72], [.21, .76], [.21, 1.06], [.18, 1.12], [.10, 1.14], [0, 1.14]], CAST, 'paint', 28, sharp=50); bolts(m, .185, 10, .72, .010, -.012)
            lagged(m, [[x - .18, D2 + 1.14, q + 1.35], [x + .10, D2 + 1.14, q + 1.35], [x + .16, D2 + .7, q + 1.35], [x - .02, D2 + .5, q + 1.35]], .07, every=.25, sides=14); m.pipe([[x - .18, D2 + 1.28, q + 1.58], [x - .18, D2 + 1.28, q + 1.78], [x - .18, D2 + 1.06, q + 1.9]], .05, K['brass'], 'steel', 12, bend=.06)
            for e, r in ((.30, .055), (.55, .055)): m.pipe([[x - .18, D2 + .9, q + .12 + e + 1.6], [x - .55, D2 + .9, q + .12 + e + 1.6], [x - .55, D2 + 2.48, q + .12 + e + 1.6]], r, SEA, 'paint', 14, bend=.1)
            with m.push((x - .55, D2 + 1.25, q + 2.02)): m.push((0, 0, 0), ('x', np.pi / 2)); stopvalve(m, .045, SEA); m.pop()
            with turned_to(m, x + .36, D2 + .09, q + 1.9, np.pi / 2): # its panel, towards the switchboards
                m.box(.72, 1.36, .24, 0x59636a, r=.008, at=(0, .68, .12)); m.push((0, 1.06, .258)); (monitor(m, 'chiller.0', .50, .34, .03, handles=False, buttons=False) if k == 0 else gauges(m, 3, 2, [('BAR', 'SUCTION'), ('BAR', 'HEAD'), ('BAR', 'OIL'), ('C', 'IN'), ('C', 'OUT'), ('AMPS', 'MOTOR')], .055)); m.pop(); [m.box(.32, .44, .012, 0x59636a, r=.004, at=(e, .36, .245)) for e in (-.17, .17)]; [m.box(.2, .008, .005, K['dark'], 'plastic', at=(e, .26 + j * .024, .2525)) for e in (-.17, .17) for j in range(6)]; [m.dot(c, .009, at=(-.1 + .1 * j, .76, .2415)) for j, c in enumerate((0x59e08a, 0x59e08a, 0xffb340))]; m.word(f'CHILLED WATER {k + 1}', .036, at=(0, 1.31, .2415), ink=0xe8e4d8)
            with turned_to(m, x - .18 - .275, D2 + .42, q + .9, -np.pi / 2): m.box(.34, .13, .004, K['brass'], 'steel', r=.001); m.word('REFRIGERANT R-134A', .020, at=(0, .02, .003), ink=0x15181a); m.word('CHARGE 140 KG', .015, at=(0, -.025, .003), ink=0x15181a)
            [m.pipe([[x + .1, D2 + 1.35, q + 1.75 + e], [x - .05, D2 + 1.5, q + 1.5 + e], [x - .2, D2 + 1.5, q + .9]], .012, K['cable'], 'rubber', 6, bend=.05) for e in (0, .05)]
def lie_shell(m, p, r, l, c):
    """A lying pressure vessel with bolted covers"""
    with lie(m, p): m.turned([[0, 0], [r * .7, .02], [r, .09], [r, .13]], c, 'paint', 30, sharp=60); joint(m, r, .16, c, over=1.12, t=.03, n=14, s=30); m.turned([[r, .19], [r, l - .19]], c, 'paint', 30); joint(m, r, l - .16, c, over=1.12, t=.03, n=14, s=30); m.turned([[r, l - .13], [r, l - .09], [r * .7, l - .02], [0, l]], c, 'paint', 30, sharp=60)
def freshwater(m, d): # two stills side by side, their pumps, the panel
    x, y, z, w, h, l = part(m, d, 'distiller'); x0, x1 = x - w / 2, x + w / 2
    with m.part('distiller'):
        m.box(w, .10, l, IRON, r=.008, at=(x, D2 + .05, z))
        for q in (-.55, .55):
            with lie(m, (x0 + .1, D2 + .78, z + q), 'x'): m.turned([[0, 0], [.25, .03], [.36, .12], [.38, .2]], 0x9aa8a2, 'paint', 36); joint(m, .38, .24, 0x9aa8a2, over=1.1, t=.04, n=18, s=36); m.turned([[.38, .28], [.38, 1.50]], 0x9aa8a2, 'paint', 36); joint(m, .38, 1.54, 0x9aa8a2, over=1.1, t=.04, n=18, s=36); m.turned([[.38, 1.58], [.36, 1.70], [.25, 1.79], [0, 1.82]], 0x9aa8a2, 'paint', 36); [m.turned([[.383, e], [.388, e + .005], [.388, e + .035], [.383, e + .04]], BARE, 'steel', 36) for e in (.6, 1.2)]
            [m.box(.10, .40, .6, IRON, at=(x0 + .1 + e, D2 + .28, z + q)) for e in (.5, 1.3)]; lagged(m, [[x0 + .9, D2 + 1.15, z + q], [x0 + .9, D2 + 1.52, z + q], [x0 + 1.4, D2 + 1.56, z + q * .3]], .08, every=.3, sides=16)
        with lie(m, (x0 + 1.15, D2 + 1.56, z), 'x'): m.turned([[0, 0], [.12, .02], [.14, .07], [.14, .72], [.12, .77], [0, .79]], SEA, 'paint', 24)
        for q in (-.72, -.18): 
            with m.push((x1 - .28, D2 + .10, z + q), ('y', np.pi / 2)): pump(m, .13, .32, name='BRINE' if q < -.4 else 'DISTILLATE')
        with turned_to(m, x1 - .22, D2 + .10, z + .58, np.pi / 2): m.box(.76, 1.5, .2, 0x59636a, r=.008, at=(0, .75, .1)); m.push((0, 1.16, .216)); monitor(m, 'distiller.0', .48, .34, .03, handles=False, buttons=False); m.pop(); m.push((0, .78, .2)); gauges(m, 4, 1, [('C', 'SHELL'), ('BAR', 'STEAM'), ('BAR', 'FEED'), ('PPM', 'SALT')], .05); m.pop(); [m.box(.34, .3, .01, 0x59636a, r=.004, at=(q, .35, .205)) for q in (-.18, .18)]; m.word('FRESH WATER PLANT', .036, at=(0, 1.42, .2015), ink=0xe8e4d8)
        for k in range(4): m.pipe([[x1 - .72 - k * .08, D2 + 1.62, z + .02], [x1 - .72 - k * .08, D2 + 1.9, z + .02], [x1 - .72 - k * .08, D2 + 2.2, z - .1], [x1 - .72 - k * .08, 2.86, z - .1]], .028 - .004 * (k % 2), [SEA, BARE][k % 2], 'paint', 10, bend=.06)
def workshop(m, d):
    """A lathe, a drill, a bench with its vice, and tools on their board at the hull"""
    x, y, z, w, h, l = part(m, d, 'workshop'); x1 = x + w / 2; zb = z - l / 2; G = 0x6f8a80
    with m.part('workshop'):
        # lathe along the way: bed, headstock, chuck with a piece in it, saddle with its wheels, tailstock, tray for the chips
        zz = zb + .95
        with turned_to(m, x1 - .36, D2, zz, np.pi / 2): # x to the right as one works at it
            [m.box(.42, .62, .48, G, r=.015, at=(q, .31, 0)) for q in (-.62, .62)]; m.box(1.75, .05, .62, G, r=.01, at=(0, .64, .0)); m.box(1.45, .14, .24, CAST, r=.008, at=(.14, .76, 0)); [m.box(1.45, .03, .04, BARE, 'polished', r=.004, at=(.14, .84, q)) for q in (-.09, .09)]
            m.box(.44, .46, .40, G, r=.025, at=(-.64, .93, 0)); m.box(.30, .2, .01, 0x1d2022, 'plastic', r=.003, at=(-.64, .98, .205)); [at_z(m, (-.74 + k * .10, .99 - .05 * (k % 2), .21), lambda: knob(m, .018)) for k in range(3)]; m.word('LATHE  2', .03, at=(-.64, 1.12, .2015), ink=0xe8e4d8)
            with lie(m, (-.42, 1.0, 0), 'x'): m.turned([[.05, 0], [.12, .0], [.125, .01], [.125, .08], [.11, .09], [0, .09]], BARE, 'polished', 30); [m.push((np.cos(a) * .065, .09, np.sin(a) * .065), ('y', -a)) and (m.box(.05, .05, .03, K['steel'], 'steel', at=(0, .02, 0)), m.pop()) for a in np.arange(3) * 2 * np.pi / 3]; m.turned([[.03, .09], [.03, .30], [.022, .30], [.022, .52], [0, .52]], K['brass'], 'steel', 20)
            m.box(.22, .10, .42, CAST, r=.01, at=(.06, .90, .02)); m.box(.10, .09, .10, CAST, r=.006, at=(.04, .99, .03)); m.box(.16, .16, .05, G, r=.01, at=(.06, .78, .22)); [at_z(m, (q, .78, .25), lambda: wheel(m, .065, K['steel'], 3)) for q in (.02,)]
            m.box(.18, .28, .18, G, r=.02, at=(.62, .96, 0)); lie_x(m, (.44, 1.0, 0), .02, .1); at_x(m, (.72, 1.0, 0), lambda: wheel(m, .07, K['steel'], 3)); m.pipe([[-.5, 1.16, -.1], [-.5, 1.42, -.1], [-.25, 1.44, .0], [-.15, 1.30, .05]], .012, K['dark'], 'rubber', 7, bend=.08); m.turned([[.05, 0], [.03, .07], [0, .08]], K['graphite'], 'paint', 14, at=(-.14, 1.24, .05))
            for k in range(14): m.push((-.2 + .05 * k, .668, .1 + .1 * np.sin(k * 2.4)), ('y', k)); m.box(.03, .003, .004, K['steel'], 'steel'); m.pop()
        # the drill, the bench
        with turned_to(m, x1 - .36, D2, zb + 2.35, np.pi / 2):
            m.box(1.0, .06, .68, 0x6b4a2c, 'wood', r=.008, at=(0, .88, .0)); m.box(.96, .80, .62, 0x59636a, r=.008, at=(0, .44, -.01)); m.box(.90, .05, .54, K['dark'], at=(0, .024, -.03)); [(m.box(.44, .15, .014, 0x66727a, r=.005, at=(q, .74 - j * .17, .306)), m.pipe([[q - .08, .76 - j * .17, .31], [q - .08, .76 - j * .17, .335], [q + .08, .76 - j * .17, .335], [q + .08, .76 - j * .17, .31]], .006, BARE, 'steel', 5, bend=.012)) for q in (-.235, .235) for j in range(4)]
            with m.push((-.30, .91, .22)): m.box(.16, .05, .2, 0x35506a, r=.01, at=(0, .025, 0)); m.box(.13, .10, .09, 0x35506a, r=.012, at=(0, .10, -.05)); m.box(.13, .10, .05, 0x35506a, r=.012, at=(0, .10, .07)); [m.box(.14, .03, .012, K['steel'], 'steel', at=(0, .135, q)) for q in (-.004, .042)]; m.push((0, .09, .10), *TURN['z']); m.rod(.012, .08, BARE, n=10); m.pop(); m.pipe([[-.09, .09, .17], [.09, .09, .17]], .007, BARE, 'steel', 7)
            with m.push((.28, .91, -.05)): m.box(.26, .03, .34, CAST, r=.006, at=(0, .015, .03)); m.rod(.032, .60, BARE, 'polished', 16, at=(0, .03, -.1)); m.box(.15, .2, .34, G, r=.02, at=(0, .50, .0)); m.rod(.028, .10, BARE, 'polished', 14, at=(0, .31, .10)); m.turned([[.004, .18], [.006, .19], [.006, .26], [.02, .28], [.02, .31]], K['steel'], 'steel', 10, at=(0, 0, .10)); m.box(.20, .02, .20, CAST, at=(0, .15, .07)); at_x(m, (.08, .50, .08), lambda: [m.pipe([[0, .0, 0], [np.cos(a) * .13, .03, np.sin(a) * .13]], .006, BARE, 'steel', 5) for a in np.arange(3) * 2.1])
            with loose(m, 'clipboard', 'floats'), m.push((.02, .912, .15), ('y', .3)): clipboard(m)
        # tools on a board, drawers for small parts behind the machines
        with turned_to(m, x - w / 2 + .12, D2, z, np.pi / 2):
            m.box(l - .05, .95, .03, 0x59636a, r=.005, at=(0, 1.02, .015)); m.box(l - .05, .5, .3, 0x66727a, r=.006, at=(0, .28, .15)); rnd = np.random.default_rng(7)
            [m.box(.20, .09, .012, [0x35506a, 0x66727a][(i + j) % 2], r=.003, at=(-1.28 + i * .215, .11 + j * .115, .306)) for i in range(13) for j in range(4)]
            for k in range(22):
                q = -1.3 + k * .122; L = rnd.uniform(.16, .30); t = k % 4
                with loose(m, 'tool', 'sinks'), m.push((q, 1.34 if k % 2 else .98, .035)):
                    if t == 0: m.box(.018, L, .008, BARE, 'steel', at=(0, -L / 2, .01)); [m.box(.04, .035, .01, BARE, 'steel', r=.002, at=(0, p, .01)) for p in (0, -L)]
                    elif t == 1: m.rod(.012, .11, [K['red'], K['yellow']][k % 2], 'plastic', 10, at=(0, -.11, .014)); m.rod(.005, L - .1, BARE, n=6, at=(0, -L, .014))
                    elif t == 2: m.rod(.012, L, 0x6b4a2c, 'wood', 8, at=(0, -L, .014)); m.box(.10, .035, .035, K['steel'], 'steel', r=.005, at=(0, .0, .014))
                    else: m.box(.012, L, .012, K['red'], 'plastic', at=(-.012, -L / 2, .01)); m.box(.012, L, .012, K['red'], 'plastic', at=(.014, -L / 2, .01)); m.box(.045, .05, .014, K['steel'], 'steel', r=.004, at=(0, .02, .01))
def at_x(m, p, f):
    with lie(m, p, 'x'): f()
def lie_x(m, p, r, l):
    with lie(m, p, 'x'): m.rod(r, l, BARE, 'polished', 14)

def minestore(m, d, s):
    """Sonar mines on rollers, two layers, that are rolled aft to the breech of their tube; the tube goes out through the side of the boat"""
    sd = 'star' if s > 0 else 'port'; x, y, z, w, h, l = part(m, d, 'mines.' + sd); za = z - l / 2
    with m.part('mines.' + sd):
        for q in (x - w * .36, x + w * .36):
            [m.box(.06, h, .06, SEA, r=.004, at=(q, D2 + h / 2, e)) for e in (za + .04, z, za + l - .04)]; [m.box(.07, .05, l, SEA, r=.004, at=(q, D2 + e, z)) for e in (.07, .60)]
            for e in (.11, .64): [lie_z(m, (q, D2 + e, v), .022, .05) for v in np.arange(za + .12, za + l - .1, .14)]
        for j in range(2):
            for k in range(4):
                yy, zz = D2 + .345 + j * .53, za + .30 + k * .555
                with lie(m, (x - .58, yy, zz), 'x'):
                    f = (lambda q: [[r, v] for r, v in q]) if s > 0 else (lambda q: [[r, 1.16 - v] for r, v in q][::-1]); m.turned(f([[0, .0], [.19, .0], [.205, .015], [.205, .10]]), 0x33393d, 'paint', 28); m.turned(f([[.205, .10], [.21, .11], [.21, .84], [.205, .85]]), 0x4e5d52, 'paint', 30); m.turned(f([[.212, .30], [.212, .34]]), K['yellow'], 'paint', 30); m.turned(f([[.205, .85], [.20, .87], [.20, 1.02], [.17, 1.10], [.09, 1.15], [0, 1.16]]), 0x22272a, 'rubber', 28, sharp=60)
                with turned_to(m, x - s * .585, yy, zz, -s * np.pi / 2): m.pipe([[-.07, .05, .0], [-.07, .05, .035], [.07, .05, .035], [.07, .05, .0]], .008, BARE, 'steel', 6, bend=.015); m.word(f'M{(j * 4 + k + 1 + (8 if s > 0 else 0)):02d}', .05, at=(0, -.05, .0015), ink=0xe8e4d8); m.word('SONAR MINE', .018, at=(0, -.10, .0015), ink=0xe8e4d8)
                m.box(.05, .012, .40, BARE, 'steel', r=.002, at=(x + .2, yy + .217, zz))
    with m.part('mine.' + sd): # the breech: a round door on its hinge, the ring that locks it, valves and the gauge of the tube
        X = s * 3.75; Y = 1.02; Z = 37.6
        with lie(m, (X, Y, Z), 'x'):
            g = lambda q: q if s > 0 else [[r, -v] for r, v in q][::-1]; m.turned(g([[.0, -.10], [.12, -.095], [.24, -.07], [.30, -.03], [.33, .0], [.36, .0], [.38, .02], [.38, .10], [.36, .12]]), BARE, 'polished', 40, sharp=50); m.turned(g([[.36, .05], [.46, .05], [.47, .07], [.47, .15], [.40, .16]]), BRONZE, 'paint', 40); m.turned(g([[.36, .16], [.36, .5], [.42, .52], [.42, .6], [.36, .62], [.36, 1.9]]), 0x8b9a8d, 'paint', 36)
        for a in np.arange(8) * np.pi / 4 + .39: m.box(.11, .10, .07, BRONZE, r=.01, at=(X + s * .07, Y + np.sin(a) * .42, Z + np.cos(a) * .42))
        with m.push((X - s * .14, Y, Z), ('z', s * np.pi / 2)): wheel(m, .17, K['red'], 5); m.rod(.02, .06, BARE, n=10, at=(0, -.06, 0))
        m.box(.10, .24, .08, CAST, r=.01, at=(X, Y, Z + .50)); m.box(.09, .05, .46, CAST, r=.01, at=(X - s * .06, Y, Z + .28))
        with turned_to(m, X + s * .12, Y + .72, Z, -s * np.pi / 2): m.box(.5, .24, .05, 0x59636a, r=.006, at=(0, 0, .025)); [m.push((q, .02, .052)) and (gauge(m, .05, turn=t, name=n), m.pop()) for q, t, n in ((-.16, .1, 'BAR'), (-.02, .5, 'M'))]; [m.dot(c, .008, at=(.12 + .05 * k, .04, .051)) for k, c in enumerate((0x59e08a, 0xffb340))]; m.word('MINE TUBE ' + ('STBD' if s > 0 else 'PORT'), .026, at=(0, -.085, .051), ink=0xe8e4d8); m.pipe([[-.16, -.12, .02], [-.16, -.30, .02]], .007, K['brass'], 'steel', 5); m.pipe([[-.02, -.12, .02], [-.02, -.30, .02]], .007, K['brass'], 'steel', 5)
        m.pipe([[s * 4.25, D2 + .02, Z - .55], [s * 4.25, Y, Z - .55], [s * 4.25, Y, Z - .35]], .035, SEA, 'paint', 12, bend=.07)
        with m.push((s * 4.25, D2 + .42, Z - .55), ('y', -s * np.pi / 2)): cock(m, .035, SEA)
def lie_z(m, p, r, l):
    with lie(m, (p[0] - l / 2, p[1], p[2]), 'x'): m.rod(r, l, BARE, 'steel', 8)
def dclocker(m, d): # everything against fire and water for the after end, painted red
    x, y, z, w, h, l = part(m, d, 'repair.aft')
    with m.part('repair.aft'), turned_to(m, x, D2, z + l / 2, np.pi):
        m.box(w - .01, h - .01, .03, 0x9a1f18, r=.005, at=(0, h / 2, .017)); n = 4; p = w / n; [m.box(.025, h, l - .03, 0x9a1f18, r=.004, at=(-w / 2 + .0125 + k * (w - .025) / n, h / 2, (l - .03) / 2)) for k in range(n + 1)]; [m.box(w - .03, .025, l - .038, 0x9a1f18, r=.004, at=(0, q, (l - .03) / 2)) for q in (.06, .62, 1.24, h - .017)]
        for k in range(n):
            q = -w / 2 + (k + .5) * p
            if k == 0: [m.soft(.20, .24, .2, 0xd8b21c, 'plastic', 3, 6, at=(q + e, .76 + .0, .28)) for e in (-.12, .12)]; [m.turned([[.09, 0], [.10, .01], [.10, .5], [.08, .55], [0, .56]], K['yellow'], 'paint', 16, at=(q + e, .08, .26)) for e in (-.12, .12)]; [m.soft(.17, .16, .2, K['graphite'], 'rubber', 3, 6, at=(q + e, 1.33, .28)) for e in (-.12, .12)]
            elif k == 1: # coiled hose on its reel, nozzles
                with m.push((q, .93, .22), *TURN['z']): [m.turned([[.07 + r * .042, -.03], [.09 + r * .042, -.05], [.11 + r * .042, -.03], [.11 + r * .042, .05], [.09 + r * .042, .07], [.07 + r * .042, .05]], 0xb8442c, 'cloth', 24) for r in range(4)]; m.rod(.07, .16, BARE, 'steel', 16, at=(0, -.04, 0))
                [m.turned([[.03, 0], [.04, .02], [.04, .1], [.02, .26], [.03, .34], [0, .35]], K['brass'], 'steel', 14, at=(q + e, .08, .26)) for e in (-.14, 0, .14)]; m.box(.38, .24, .24, K['graphite'], r=.01, at=(q, 1.372, .2))
            elif k == 2: [m.box(.07, .55 - .05 * j, .07, 0x8a6a42, 'wood', r=.004, at=(q - .17 + j * .085, .08 + .27 - .025 * j, .25)) for j in range(5)]; [m.box(.40, .07, .22, 0x8a6a42, 'wood', r=.004, at=(q, .667 + j * .071, .25)) for j in range(4)]; [m.push((q - .12 + j * .12, 1.2525, .26)) and (m.turned([[0, 0], [.05, 0], [.012, .19], [0, .19]], 0x8a6a42, 'wood', 12), m.pop()) for j in range(3)]
            else: [extinguisher_at(m, q + e, .075, .25) for e in (-.11, .11)]; [m.turned([[.11, 0], [.12, .01], [.12, .04], [.06, .12], [0, .13]], [K['white'], K['red'], K['white']][j], 'gloss', 18, at=(q + (j - 1) * .0, .632 + j * .11, .25)) for j in range(3)]; m.soft(.34, .16, .22, 0x5b6b4c, 'cloth', 3, 6, at=(q, 1.33, .25))
            m.box(p - .05, .06, .004, K['white'], 'plastic', r=.001, at=(q, h - .055, l - .028)); m.word(['AIR MASKS', 'HOSES', 'SHORING', 'FIRE'][k], .03, at=(q, h - .055, l - .0255), ink=0x7a1712)
        m.pipe([[-w / 2 + .05, .36, l - .03], [w / 2 - .05, .36, l - .03]], .008, BARE, 'steel', 6); m.pipe([[-w / 2 + .05, .80, l - .03], [w / 2 - .05, .80, l - .03]], .008, BARE, 'steel', 6)
def extinguisher_at(m, x, y, z):
    with m.push((x, y, z)): extinguisher(m)

def aux2(boat):
    """Deck 2: switchboards, fresh water, workshop, mines; the door to the engine room"""
    m, d, ((z0, g0), (z1, g1)) = room_of(boat, 2, (), ['auxiliary-engine']); m.air = [[-3.1, D2, 28.1], [2.1, 2.84, 38.9]]; m.eye = [0, D2 + 1.5, 34]
    board(m, d); chillers(m, d); freshwater(m, d); workshop(m, d); dclocker(m, d); [minestore(m, d, s) for s in (-1, 1)]
    with m.part('exhaust'): lagged(m, [[4.45, .30, 28.62], [4.45, 1.9, 28.62], [3.38, 2.5, 28.62], [3.38, 2.88, 28.62]], .18, every=.45, flanges=(.3,), sides=22)
    for s in (-1, 1): hull_boxes(m, d, [z + .75 for z in d.frames if (z > 33.4 or s > 0) and z < 36.5], s, 1.75, seed=60 + s, names=('MINE HEATER', 'FAN 7', 'LIGHTING', 'BILGE ALARM', 'SPARE'))
    sides(m, d, [z + .75 for z in d.frames if z < 38], .1, .5, 14)
    for s in (-1, 1): piped(m, d, [(s * 1.72, 2.60, .045, 'CHILL WATER', (34.2,)), (s * 1.86, 2.62, .03, 'HYDRAULIC', ()), (s * 1.97, 2.60, .025, 'HP AIR', ()), (s * 2.9, 2.62, .05, 'SEA WATER' if s > 0 else 'FRESH WATER', (35.7,))], z0=30.1 if s < 0 else None, rise=(.26, 0) if s < 0 else (0, 0))
    tray(m, d, .18, 2.56, .36, 11); tray(m, d, -.55, 2.60, .26, 8, z0=30.2); duct(m, d, 1.18, 2.66, .40, .22, outlets=(31, 33.4, 36)); tray(m, d, 3.5, 2.60, .5, 12, z0=29.2); m.box(.58, .16, .14, SEA, r=.006, at=(3.5, 2.61, 29.16))
    wall(m, z0, g0, D2, [(-1.7, 1.5, 0, .6, .6), (.5, 1.6, 2, .5, .7), (1.15, 1.5, 3, .5, .6), (1.75, 1.6, 0, .6, .6), (3.0, 1.3, 1, .5, .8)], 61); wall(m, z1, g1, D2, [(-1.3, 1.55, 0, .5, .6), (-2.3, 1.5, 1, .5, .9), (-3.3, 1.5, 3, .5, .6), (-2.75, 1.0, 0, .5, .4), (.80, 1.75, 2, .4, .8), (3.9, 1.5, 0, .5, .6)], 62)
    loom(m, d, .205, -1, 12, 41, 34, 39); loom(m, d, .205, 1, 12, 42, 34, 39)
    comforts(m, d, D2, [(-1.35, 30.05, .8, .5, False), (0, 38.45, 1.1, .8, True), (-1.1, 37.38, .8, .36, False), (2.3, 38.0, 1.7, .5, False)], .09, .44)
    for a, b in ((31.35, 33.75), (34.05, 36.45)): rail(m, [(-.38, a), (-.38, b)], D2); rail(m, [(-1.84, a), (-1.84, b)], D2)
    over(m, (.72, D2 + 2.05, 28.5), (.72, D2 + 2.05, 38.4)); over(m, (-2.95, D2 + 2.05, 31.0), (-2.95, D2 + 2.05, 34.3)); over(m, (-4.0, D2 + 2.05, 37.75), (-.2, D2 + 2.05, 37.75)); over(m, (1.4, D2 + 2.05, 37.75), (3.0, D2 + 2.05, 37.75)); over(m, (-1.3, D2 + 2.05, 28.75), (.1, D2 + 2.05, 28.75)); over(m, (1.9, D2 + 2.05, 34.2), (4.6, D2 + 2.05, 34.2))
    glow(m, d, [(-2.1, 28.6, 2.12), (-4.3, 38.3, 2.05), (4.6, 34.55, 2.05)], .6, .16, .6); redlamps(m, [(1.75, 30.9), (1.3, 33.2), (-2.6, 32.6), (-2.1, 38.3)], D2 + 2.13)
    held(m, 'rail', [2.05, D2 + 1.02, 29.4], [2.05, D2 + 1.02, 33.3], (-1, 0, 0), .014)
    for s in (-1, 1): bar(m, [[s * 3.225, D2 + 1.0, 34.75], [s * 3.225, D2 + 1.0, 36.75]], (-s, 0, 0), .06)
    panels(m, D2, [-.25, .5, 1.25], [28.1, 29.3, 30.5, 31.7, 32.9, 34.1, 35.3, 36.5, 37.6, 38.9]); panels(m, D2, [-3.2, -2.2], [31.1, 32.3, 33.5, 34.7, 35.9, 37.1]); panels(m, D2, [1.6, 2.4, 3.2], [33.8, 35, 36.2, 37.4])
    rnd = np.random.default_rng(79)
    with turned_to(m, -.445, D2 + .05, 33.9, np.pi / 2): chips(m, 5.2, .09, 34, rnd, 0x8f9894, .016)
    with loose(m, 'rag', 'soaks'), m.push((-.62, D2 + .0005, 36.9), ('y', .3)): rag(m, 0x3c5a7a)
    with loose(m, 'stool', 'sinks'), m.push((-3.35, D2, 34.15), ('y', .3)): stool(m)
    with m.push((-3.35, D2 + .6245, 34.15), ('y', .5)): worksuit(m)
    with on(m, z1, g1, -1.02, 1.05, D2, .0): muffs(m)
    with on(m, z1, g1, 1.06, 1.35, D2, .004): notice(m, .20, .28, 'FLOODING', ['1  SHUT THIS DOOR', '2  STOP THE PUMP THAT LEAKS', '3  SHUT HULL VALVES', '4  SHORE THE BULKHEAD', '5  REPORT THE DEPTH'], bar=0x2456a0)
    plan(m, 'auxiliary.2', (-.55, D2 + 1.55, z0 + g0 * .1125), 0)
    signs(m, z1, g1, D2, [(-.84, 1.95, 'USE EAR DEFENDERS', .30, 0x2456a0, 0xffffff)])
    with loose(m, 'extinguisher', 'sinks'), on(m, z1, g1, .82, .12, D2, .1): extinguisher(m)
    with loose(m, 'extinguisher', 'sinks'), on(m, z0, g0, .10, .12, D2, .1): extinguisher(m)
    with on(m, z1, g1, -.80, 1.38, D2, .01): phone(m)
    lights(m, d, [(.55, 29.2), (.75, 31.6), (.75, 34.0), (.75, 36.4), (.05, 38.2), (-2.6, 31.2), (-2.6, 33.3), (-2.7, 35.8), (2.7, 35.8), (-2.9, 37.6), (2.9, 37.6)], w=.2, l=.9); lights(m, d, [(3.3, 29.0), (4.5, 33.9), (-4.5, 29.4)], w=.14, l=.7); lanterns(m, d, [(1.9, 1.95, 28.2, 0), (-.62, 2.05, 38.85, np.pi)]); air(m, -.2, 2.60, 32.8)
    with loose(m, 'mug', 'sinks'), m.push((-3.55, D2 + .915, 33.2), ('y', .4)): mug(m)
    return m

def diesel(m, d):
    """The emergency diesel with its generator: eight cylinders upright, a pane of glass over each pair of valves, bent steel fuel pipes, painted red; behind it the panel in pale paint"""
    x, y, z, w, h, l = part(m, d, 'diesel'); X = x + .15; za = z - l / 2; L = 4.35; zc = za + .35 + L / 2; Y = D3
    with m.part('diesel'):
        m.box(1.9, .14, l - .1, IRON, r=.01, at=(X, Y + .17, z)); mounts(m, [(X + a * .8, q) for a in (-1, 1) for q in np.linspace(za + .4, za + l - .4, 6)], Y, .10)
        m.box(1.30, .62, L, RED, r=.03, at=(X, Y + .55, zc)); m.box(1.40, .07, L + .04, RED, r=.01, at=(X, Y + .86, zc)); m.box(.98, .50, L - .06, RED, r=.02, at=(X, Y + 1.13, zc)); m.box(1.08, .06, L, RED, r=.01, at=(X, Y + 1.39, zc))
        for k in range(8):
            q = zc - L / 2 + (k + .5) * L / 8
            for s in (-1, 1): # doors of the crankcase with their clamps
                with turned_to(m, X + s * .65, Y + .55, q, s * np.pi / 2): m.box(.40, .40, .03, RED, r=.012, at=(0, 0, .015)); [hexhead_z(m, .014, .018, (a * .17, b * .17, .03)) for a in (-1, 0, 1) for b in (-1, 1)]; at_z(m, (0, 0, .03), lambda: m.turned([[.07, 0], [.07, .018], [.05, .025], [0, .025]], 0x5f6a68, 'paint', 16))
            # the head: its casting, the window, valve springs behind it, studs, the injector with its pipe
            m.box(.86, .20, .515, RED, r=.022, at=(X, Y + 1.52, q)); m.box(.60, .09, .47, RED, r=.03, at=(X + .05, Y + 1.655, q)); m.pipe([[X - .05, Y + 1.69, q], [X - .05, Y + 1.74, q], [X + .15, Y + 1.74, q], [X + .15, Y + 1.69, q]], .009, BARE, 'steel', 6, bend=.02); [m.rod(.022, .05, K['steel'], n=6, at=(X + a * .36, Y + 1.62, q + b * .17)) for a in (-1, 1) for b in (-1, 1)]
            with turned_to(m, X - .43, Y + 1.52, q, -np.pi / 2): m.box(.34, .15, .022, BARE, 'steel', r=.012, at=(0, 0, .011)); m.box(.27, .09, .004, 0x1a1512, 'gloss', r=.001, at=(0, 0, .023)); [m.turned([[.022, 0], [.022, .07]], 0xb9a46a, 'polished', 10, at=(e, -.035, .012)) for e in (-.06, .06)]; [hexhead_z(m, .008, .01, (a * .15, b * .058, .022)) for a in (-1, 1) for b in (-1, 1)]
            with m.push((X - .58, Y + .92, q)): m.box(.13, .16, .15, 0x5f6a68, r=.012, at=(0, .06, 0)); m.turned([[.04, .14], [.04, .22], [.022, .23], [.022, .28], [0, .285]], BARE, 'steel', 12)
            m.pipe([[X - .58, Y + 1.19, q], [X - .58, Y + 1.30, q], [X - .66, Y + 1.38, q + .05], [X - .62, Y + 1.66, q + .05], [X - .40, Y + 1.72, q], [X - .28, Y + 1.69, q]], .011, BARE, 'steel', 8, bend=.05)
            with turned_to(m, X - .49, Y + 1.15, q + .0, -np.pi / 2): m.box(.30, .30, .022, RED, r=.03, at=(.10, .06, .011)); [hexhead_z(m, .011, .014, (.10 + a * .115, .06 + b * .115, .022)) for a in (-1, 1) for b in (-1, 1)]; m.rod(.010, .09, K['brass'], n=8, at=(-.10, .12, .02)); m.pipe([[-.10, .21, .02], [-.10, .25, .04], [-.02, .27, .05], [.08, .262, .05]], .005, K['cable'], 'rubber', 5, bend=.03)
            lagged(m, [[X + .42, Y + 1.50, q], [X + .60, Y + 1.50, q], [X + .68, Y + 1.58, q]], .065, every=9, sides=14)
        m.pipe([[X - .58, Y + .86, zc - L / 2 + .1], [X - .58, Y + .86, zc + L / 2 - .1]], .022, K['brass'], 'steel', 10); m.pipe([[X - .48, Y + .98, zc - L / 2 + .1], [X - .70, Y + .98, zc - L / 2 + .1], [X - .70, Y + .98, zc + L / 2 - .1], [X - .48, Y + .98, zc + L / 2 - .1]], .012, BARE, 'steel', 8, bend=.04); m.box(.05, .035, L - .1, 0x2f3437, r=.004, at=(X - .535, Y + 1.425, zc)); m.pipe([[X - .30, Y + .98, za + .22], [X - .55, Y + .98, za + .24], [X - .55, Y + .98, za + .40], [X - .55, Y + .98, zc + L / 2 - .05]], .038, RED, 'paint', 14); [m.pipe([[X - .55, Y + .98, zc - L / 2 + (k + .2) * L / 8], [X - .50, Y + 1.06, zc - L / 2 + (k + .2) * L / 8]], .018, RED, 'paint', 8) for k in range(8)]
        lagged(m, [[X + .74, Y + 1.60, zc + L / 2 - .1], [X + .74, Y + 1.60, za + .3]], .13, every=.5, sides=20); blind(m, (X + .74, Y + 1.60, zc + L / 2 - .11), .145); blind(m, (X - .55, Y + .98, zc + L / 2 - .06), .05)
        # the blower and the drives at the fore end, oil filters, the turning flange and the generator aft
        with lie(m, (X, Y + 1.0, za + .03)): m.turned([[0, 0], [.34, .01], [.42, .05], [.44, .12], [.44, .22], [.36, .32]], RED, 'paint', 36, sharp=50); bolts(m, .40, 16, .05, .012, -.015)
        with lie(m, (X + .72, Y + 1.15, za + .02)): m.turned([[0, 0], [.18, .01], [.20, .05], [.20, .18], [.16, .22], [.16, .34]], CAST, 'paint', 26)
        m.box(1.0, .5, .3, RED, r=.03, at=(X, Y + .55, za + .2)); [m.turned([[0, 0], [.07, .01], [.08, .04], [.08, .36], [.09, .37], [.09, .41], [0, .42]], BOXES, 'paint', 18, at=(X - .86, Y + .238, za + .35 + k * .2)) for k in range(3)]; m.pipe([[X - .86, Y + .665, za + .34], [X - .86, Y + .665, za + .90], [X - .60, Y + .665, za + .90]], .02, SEA, 'paint', 10, bend=.05); m.box(.34, .14, .14, CAST, r=.01, at=(X + .44, Y + 1.15, za + .12))
        # what an engine is hung with: cooling water leaving every head through a rubber sleeve, wires that tell each cylinder's heat, the shaft that sets all fuel pumps, numbers, the board with its dials, oil cooler, and the drum that quiets the air it draws
        WATER = 0x7f938b; Q = [zc - L / 2 + (k + .5) * L / 8 for k in range(8)]
        m.pipe([[X - .24, Y + 1.865, Q[0] - .12], [X - .24, Y + 1.865, Q[-1] + .14], [X - .24, Y + 1.80, Q[-1] + .42], [X - .60, Y + 1.2, Q[-1] + .42], [X - .76, Y + .62, Q[-1] + .42], [X - .76, Y + .26, Q[-1] + .42]], .046, WATER, 'paint', 14, bend=.10); blind(m, (X - .24, Y + 1.865, Q[0] - .15), .06)
        m.pipe([[X - .445, Y + 1.455, Q[0] - .2], [X - .445, Y + 1.455, Q[-1] + .2]], .012, 0x8d9596, 'paint', 7); m.pipe([[X - .69, Y + 1.155, Q[0] - .16], [X - .69, Y + 1.155, Q[-1] + .2]], .013, 0xa4aaa9, 'steel', 9)
        for k, q in enumerate(Q):
            m.pipe([[X - .24, Y + 1.69, q + .13], [X - .24, Y + 1.85, q + .13]], .026, WATER, 'paint', 10); m.turned([[.030, 1.735], [.033, 1.745], [.033, 1.79], [.030, 1.80]], 0x1a1c1d, 'rubber', 12, at=(X - .24, Y, q + .13)); [m.turned([[.0335, e], [.036, e + .003], [.036, e + .009], [.0335, e + .012]], BARE, 'steel', 12, at=(X - .24, Y, q + .13)) for e in (1.742, 1.782)]
            m.pipe([[X - .445, Y + 1.455, q - .2], [X - .475, Y + 1.47, q - .2], [X - .475, Y + 1.56, q - .2], [X - .42, Y + 1.58, q - .2]], .005, 0x2a2d2f, 'rubber', 5, bend=.02); m.rod(.012, .03, K['brass'], n=6, at=(X - .445, Y + 1.455, q - .2))
            with turned_to(m, X - .6905, Y + 1.155, q, -np.pi / 2): m.box(.03, .05, .03, 0x59625f, r=.004); m.box(.014, .15, .012, BARE, 'steel', r=.003, at=(.0, -.07, .022)); m.rod(.012, .02, K['steel'], n=6, at=(0, -.15, .018))
            with turned_to(m, X - .5125, Y + 1.335, q + .17, -np.pi / 2): m.box(.062, .05, .003, K['brass'], 'steel', r=.001); m.word(str(k + 1), .036, at=(0, 0, .0022), ink=0x15181a)
            with turned_to(m, X - .68, Y + .55, q, -np.pi / 2): at_z(m, (0, 0, .024), lambda: (m.turned([[.095, -.022], [.095, -.012], [.088, -.008], [.07, -.008]], 0x3c4446, 'paint', 18), bolts(m, .083, 6, -.009, .006, .006)))
        [m.box(.05, .09, .03, IRON, r=.003, at=(X - .665, Y + 1.125, q)) for q in (Q[0] - .12, (Q[3] + Q[4]) / 2, Q[-1] + .15)]
        with lie(m, (X - .84, Y + .385, zc - .45)): m.turned([[0, 0], [.07, .005], [.095, .03], [.105, .05], [.105, .09], [.088, .09], [.088, 1.76], [.105, 1.76], [.105, 1.80], [.095, 1.82], [.07, 1.845], [0, 1.85]], WATER, 'paint', 24, sharp=40); bolts(m, .097, 10, .09, .007, .009); bolts(m, .097, 10, 1.76, .007, -.009)
        for e in (.3, 1.5): m.box(.20, .15, .05, IRON, r=.004, at=(X - .84, Y + .245, zc - .45 + e))
        with turned_to(m, X - .93, Y + .385, zc + .45, -np.pi / 2): m.box(.16, .05, .004, K['brass'], 'steel', r=.001, at=(0, 0, .002)); m.word('LUBE OIL COOLER', .013, at=(0, 0, .0045), ink=0x15181a)
        for a_ in (.20, 1.62): m.pipe([[X - .84, Y + .46, zc - .45 + a_], [X - .84, Y + .60, zc - .45 + a_], [X - .66, Y + .70, zc - .45 + a_]], .03, WATER, 'paint', 10, bend=.05)
        with turned_to(m, X - .74, Y + 1.30, za + .20, -np.pi / 2): gauges(m, 2, 3, [('BAR', 'LUBE OIL'), ('C', 'OIL OUT'), ('BAR', 'WATER'), ('C', 'WATER OUT'), ('BAR', 'FUEL'), ('RPM', 'BLOWER')], .052)
        [m.box(.03, .50, .03, IRON, r=.003, at=(X - .725, Y + 1.02, za + .20 + e)) for e in (-.10, .10)]; m.box(.24, .03, .24, IRON, r=.003, at=(X - .62, Y + .785, za + .20))
        with lie(m, (X - .05, Y + 1.63, za - .20)): m.turned([[0, 0], [.20, .0], [.20, .012], [.255, .014], [.265, .03], [.265, .40], [.255, .42], [0, .42]], 0x59625f, 'paint', 32, sharp=40); m.turned([[.20, -.001], [0, -.001]], K['dark'], 'grille', 28); [m.turned([[.266, e], [.272, e + .003], [.272, e + .022], [.266, e + .025]], BARE, 'steel', 32) for e in (.08, .32)]
        m.pipe([[X - .05, Y + 1.50, za + .06], [X - .05, Y + 1.22, za + .06]], .13, RED, 'paint', 20); [m.box(.03, .5, .03, IRON, r=.003, at=(X - .05 + e * .24, Y + 1.33, za + .16)) for e in (-1, 1)]
        with turned_to(m, X - .5025, Y + .735, za + .2, -np.pi / 2): m.box(.24, .085, .004, K['brass'], 'steel', r=.001); m.word('DIESEL ENGINE  8 CYL', .017, at=(0, .018, .0025), ink=0x15181a); m.word('2 800 HP   900 RPM   NO 4471', .012, at=(0, -.014, .0025), ink=0x15181a)
        [(m.push((X - .6515, Y + .62, Q[j] + L / 16), ('y', -np.pi / 2)), tag(m, 'HOT', .09, .035), m.pop()) for j in (1, 5)]
        zg = zc + L / 2
        with lie(m, (X, Y + .88, zg)): m.turned([[.16, .02], [.50, .02], [.50, .16], [.16, .16]], RED, 'paint', 40); m.turned([[.16, .16], [.16, .28]], BARE, 'polished', 20); m.turned([[.30, .28], [.60, .30], [.66, .36], [.66, .44], [.60, .46], [.60, 1.44], [.66, 1.46], [.66, 1.54], [.58, 1.62], [.30, 1.66], [.28, 1.9], [0, 1.92]], 0x6d7f8c, 'paint', 48, sharp=35); bolts(m, .63, 20, .36, .013, -.02); [m.turned([[.602, v], [.625, v + .005], [.625, v + .03], [.602, v + .035]], 0x6d7f8c, 'paint', 48) for v in (.7, .95, 1.2)]
        [m.box(.16, .36, 1.1, 0x6d7f8c, r=.01, at=(X + a * .48, Y + .42, zg + .95)) for a in (-1, 1)]; m.box(.6, .24, .7, 0x6d7f8c, r=.015, at=(X, Y + 1.58, zg + .9)); [m.pipe([[X + .3, Y + 1.5 + q * .05, zg + .7 + q * .2], [X + .7, Y + 1.5 + q * .05, zg + .7 + q * .2], [X + .9, Y + 2.1, zg + .7 + q * .2], [X + .9, .32, zg + .7 + q * .2]], .03, K['cable'], 'rubber', 9, bend=.1) for q in range(3)]
        with turned_to(m, X - .605, Y + .95, zg + .95, -np.pi / 2): m.box(.34, .16, .004, K['brass'], 'steel', r=.001); m.word('EMERGENCY GENERATOR', .020, at=(0, .035, .003), ink=0x15181a); m.word('2 000 KW   450 V   60 HZ', .015, at=(0, -.01, .003), ink=0x15181a)
        # the panel: pale, a large display with black handles, dials, the handles for start and stop
        with turned_to(m, 1.66, Y, zg + .25, -np.pi / 2):
            W = .92; m.box(W, 1.50, .28, 0x8d958d, r=.012, at=(0, .87, .14)); [m.box(.5, .009, .006, K['dark'], 'plastic', at=(0, .4 + j * .028, -.002)) for j in range(9)]; [m.pipe([[q, 1.6, .14], [q, 1.9, .14], [q, 2.2, .10], [q, 2.53, .10]], .018, K['cable'], 'rubber', 8, bend=.05) for q in (-.3, -.24, -.18, -.12)]; m.box(.06, .5, .06, IRON, r=.004, at=(.36, 1.85, .10)); m.box(W - .06, .12, .24, K['dark'], at=(0, .06, .13))
            with m.push((0, 1.31, .300)): monitor(m, 'diesel.panel', .74, .46, .03)
            for k in range(5):
                with m.push((-.34 + k * .17, .955, .285)): gauge(m, .058, turn=[.1, .08, .55, .5, .1][k], name=['RPM', 'BAR', 'C', 'BAR', 'V'][k]); m.word(['SPEED', 'OIL', 'WATER', 'AIR', 'VOLTS'][k], .014, at=(0, -.077, -.003), ink=0x15181a)
            for k, (t, c) in enumerate((('START', 0x2c6b3c), ('STOP', 0x8c1f19), ('LOCAL', 0x2a2e31), ('GOVERNOR', 0x2a2e31))):
                with m.push((-.30 + k * .20, .74, .282)): m.box(.09, .05, .006, 0xd8d8d0, 'plastic', r=.001, at=(0, .065, .0)); m.word(t, .014, at=(0, .065, .004), ink=0x15181a); at_z(m, (0, 0, 0), lambda: m.turned([[.035, 0], [.035, .01], [.016, .014], [.016, .03], [0, .03]], BARE, 'steel', 16)); m.push((0, 0, .032), ('z', [.5, -.5, .5, 0][k])); m.box(.022, .10, .022, c, 'plastic', r=.006); m.pop()
            [m.box(.40, .42, .012, 0x8d958d, r=.005, at=(q, .40, .284)) for q in (-.22, .22)]; [m.box(.24, .008, .005, K['dark'], 'plastic', at=(q, .30 + j * .025, .291)) for q in (-.22, .22) for j in range(7)]; m.pipe([[-W / 2 + .04, .655, .28], [-W / 2 + .04, .655, .34], [W / 2 - .04, .655, .34], [W / 2 - .04, .655, .28]], .012, K['dark'], 'rubber', 7, bend=.025)
def motorset(m, d):
    """Port side: the set that turns battery current into ship's current, and behind it the pumps that keep the boat level and dry"""
    x, y, z, w, h, l = part(m, d, 'motor'); za = z - l / 2; X = x + .1; Y = D3
    with m.part('motor'):
        m.box(1.7, .16, 3.9, IRON, r=.01, at=(X, Y + .18, za + 2.0)); mounts(m, [(X + a * .7, za + q) for a in (-1, 1) for q in (.35, 2.0, 3.6)], Y, .10); COL = 0x6d7f8c
        with lie(m, (X, Y + .92, za + .12)):
            for a, b in ((.0, 1.75), (2.12, 3.75)): m.turned([[0, a], [.22, a + .01], [.26, a + .04], [.26, a + .16], [.52, a + .20], [.62, a + .26], [.64, a + .34], [.60, a + .36], [.60, b - .36], [.64, b - .34], [.62, b - .26], [.52, b - .2], [.26, b - .16], [.26, b - .04], [.18, b], [0, b]], COL, 'paint', 44, sharp=35); bolts(m, .60, 18, a + .25, .013, -.02); bolts(m, .60, 18, b - .25, .013, .02); [m.turned([[.602, v], [.63, v + .004], [.63, v + .022], [.602, v + .026]], COL, 'paint', 44) for v in np.linspace(a + .46, b - .5, 6)]
            m.turned([[.10, 1.74], [.24, 1.75], [.24, 1.82], [.12, 1.83], [.12, 2.02], [.24, 2.03], [.24, 2.10], [.10, 2.13]], BARE, 'polished', 26); m.turned([[.30, 1.72], [.32, 1.72], [.32, 2.14], [.30, 2.14], [.30, 1.72]], GUARD, 'grille', 28, arc=(np.pi * .5, np.pi * 2.5))
        for q in (.95, 3.05): [m.box(.14, .5, .8, COL, r=.01, at=(X + a * .50, Y + .46, za + q)) for a in (-1, 1)]; m.box(.5, .22, .6, COL, r=.015, at=(X, Y + 1.50, za + q)); [m.pipe([[X - .25, Y + 1.5, za + q - .15 + k * .15], [X - .6, Y + 1.5, za + q - .15 + k * .15], [X - .9, Y + 2.1, za + q - .15 + k * .15], [X - .9, .32, za + q - .15 + k * .15]], .03, K['cable'], 'rubber', 9, bend=.12) for k in range(3)]
        with turned_to(m, X + .61, Y + 1.0, za + 1.0, np.pi / 2): m.box(.36, .15, .004, K['brass'], 'steel', r=.001); m.word('MOTOR GENERATOR', .024, at=(0, .025, .003), ink=0x15181a); m.word('250 V DC   450 V 60 HZ', .016, at=(0, -.03, .003), ink=0x15181a)
        # three pumps with their valves on one manifold
        m.box(1.9, .10, 2.9, IRON, r=.008, at=(x + .25, Y + .05, za + 5.72))
        for k, n in enumerate(('TRIM', 'DRAIN 1', 'DRAIN 2')):
            q = za + 4.75 + k * .95
            with m.push((x + .55, Y + .10, q)): pump(m, .22, .56, name=n)
            m.pipe([[x + .27, Y + .37, q], [x - .35, Y + .37, q]], .092, SEA, 'paint', 18); m.pipe([[x + .83, Y + .37, q], [x + 1.02, Y + .37, q], [x + 1.02, Y + .37, q + .3], [x + 1.02, Y + 1.0, q + .3], [x - .35, Y + 1.0, q + .3]], .07, SEA, 'paint', 16, bend=.1)
            with m.push((x - .10, Y + .37, q), ('y', np.pi / 2)): stopvalve(m, .075, SEA)
        for yy in (.37, 1.0): m.pipe([[x - .42, Y + yy, za + 4.4], [x - .42, Y + yy, za + 7.1]], .12, SEA, 'paint', 20); aim_joint(m, (x - .42, Y + yy, za + 7.06), .12); blind(m, (x - .42, Y + yy, za + 7.08), .155); [aim_joint(m, (x - .42, Y + yy, q), .12) for q in (za + 5.3, za + 6.3)]
        [m.pipe([[x - .42, Y + yy, za + 4.42], [x - 1.0, Y + yy, za + 4.42], [-float(d.half(Y + yy, 34, .1)), Y + yy, za + 4.42]], .12, SEA, 'paint', 20) for yy in (.37, 1.0)]
def blind(m, p, r):
    with lie(m, p): m.turned([[r, 0], [r, .03], [r * .8, .04], [0, .042]], SEA, 'paint', 20)
def aim_joint(m, p, r):
    with lie(m, p): joint(m, r, 0, SEA)
def aircomp(m, d):
    """Three compressors for the high-pressure air: two cylinders in a V, each with its cooling ribs, pipes from stage to stage"""
    x, y, z, w, h, l = part(m, d, 'compressors'); Y = D3
    with m.part('compressors'):
        m.box(w, .08, l, IRON, r=.006, at=(x, Y + .04, z))
        for k in range(3):
            q = z - l / 2 + (k + .5) * l / 3
            with m.push((x, Y + .08, q)):
                m.box(.46, .40, .48, 0x8b9a8d, r=.05, at=(0, .24, .08)); m.box(.56, .06, .6, 0x8b9a8d, r=.01, at=(0, .05, .05))
                with lie(m, (0, .26, .32)): m.turned([[.17, 0], [.17, .02], [.14, .03], [0, .03]], CAST, 'paint', 24); bolts(m, .15, 8, .02, .010, .012)
                for a in (-1, 1):
                    with m.push((a * .10, .40, .08), ('z', -a * .55)):
                        m.turned([[.10, 0], [.10, .08]], CAST, 'paint', 20); [m.turned([[.105, .09 + j * .032], [.15, .093 + j * .032], [.15, .099 + j * .032], [.105, .102 + j * .032]], CAST, 'paint', 22) for j in range(7)]; m.turned([[.10, .08], [.105, .08], [.105, .32]], CAST, 'paint', 18); m.turned([[.105, .32], [.15, .32], [.15, .38], [.10, .41], [0, .42]], 0x8b9a8d, 'paint', 22); bolts(m, .125, 6, .38, .010, .015)
                m.pipe([[-.33, .74, .08], [-.33, .92, .08], [.33, .92, .08], [.33, .74, .08]], .022, BARE, 'steel', 10, bend=.08); m.pipe([[.36, .62, .10], [.42, .62, .2], [.42, .1, .3], [.2, .05, .42]], .014, BARE, 'steel', 8, bend=.06)
                with lie(m, (0, .28, -.495)): motor_(m, .17, .34, BOXES, 20)
                with m.push((.0, 1.02, .16), ('y', np.pi / 2)): gauges(m, 2, 1, [('BAR', 'STAGE 2'), ('BAR', 'STAGE 4')], .05); m.box(.04, .4, .03, IRON, at=(0, -.22, .0))
WELLS = [[-.20, 31.78, .40, 32.82], [-.20, 34.18, .40, 35.22]]
def aux3(boat):
    """Deck 3: what runs when the reactor does not"""
    m, d, ((z0, g0), (z1, g1)) = room_of(boat, 3, holes=WELLS); m.air = [[-.6, D3, 28.1], [1.35, .29, 38.9]]; m.eye = [.4, D3 + 1.5, 33.6]
    diesel(m, d); motorset(m, d); aircomp(m, d)
    with m.part('exhaust'): lagged(m, [[3.72, D3 + 1.60, 29.72], [3.72, D3 + 1.60, 29.2], [4.1, D3 + 1.66, 28.62], [4.45, D3 + 1.9, 28.62], [4.45, .32, 28.62]], .14, every=.4, flanges=(.9,), sides=20)
    sides(m, d, [z + .75 for z in d.frames if z < 38], -.38, .05, 15)
    for s in (-1, 1): hull_boxes(m, d, [z + .75 for z in d.frames if z < 37.5], s, 1.55, seed=70 + s, names=('FUEL PUMP', 'HEATER', 'BILGE', 'FAN 9', 'STARTER', 'LIGHTING'))
    piped(m, d, [(1.05, .05, .04, 'FUEL', (32.6,)), (1.18, .06, .03, 'LUBE OIL', ()), (.90, .06, .03, 'HP AIR', ()), (-.28, .05, .05, 'SEA WATER', (36.0,)), (-.43, .05, .035, 'FIRE MAIN', ()), (-1.9, .04, .05, 'TRIM', (34.4,)), (1.9, .05, .05, 'SEA WATER', (35.8,))]); tray(m, d, .25, .01, .34, 10); tray(m, d, -2.9, .02, .4, 11); duct(m, d, 2.55, .07, .46, .22, outlets=(30.5, 33.5, 36.5))
    wall(m, z0, g0, D3, [(-3.4, 1.3, 0, .6, .5), (-2.5, 1.5, 1, .6, .9), (-1.7, 1.5, 2, .5, .7), (-.9, 1.55, 0, .5, .6), (-.1, 1.6, 4, .5, .7), (.55, 1.5, 0, .5, .6), (1.5, 1.5, 1, .5, .9), (2.4, 1.5, 3, .5, .6), (3.2, 1.4, 0, .6, .5)], 71); wall(m, z1, g1, D3, [(-4.5, 1.3, 1, .5, .8), (-1.6, 1.5, 3, .5, .6), (.55, 1.5, 0, .6, .6), (1.3, 1.6, 1, .5, .9), (2.2, 1.5, 0, .6, .5), (3.2, 1.3, 4, .5, .6)], 72)
    with m.part('spares.aft'), m.push((-3.05, D3, 38.32), ('y', np.pi)): shelves(m, 2.3, 1.72, .50, 'case', 9)
    # fuel for a day, high on the after wall, with its glass; a tool cart chained to the side; ear defenders
    with lie(m, (2.0, D3 + 1.62, 38.0), 'x'): m.turned([[0, 0], [.2, .03], [.30, .12], [.30, 1.50], [.2, 1.59], [0, 1.62]], 0x7a6a3a, 'paint', 32, sharp=50); [m.turned([[.303, e], [.31, e + .005], [.31, e + .05], [.303, e + .055]], IRON, 'paint', 32) for e in (.3, 1.25)]
    for e in (2.33, 3.28):
        m.box(.06, .05, .54, IRON, r=.004, at=(e, D3 + 1.30, 38.0)); m.box(.05, .10, .30, IRON, r=.004, at=(e, D3 + 1.35, 38.0)); m.box(.12, .012, .62, IRON, r=.002, at=(e, D3 + .006, 38.0))
        for q in (-.24, .24): m.box(.05, 1.30, .006, IRON, r=0, at=(e, D3 + .65, 38.0 + q)); m.box(.006, 1.30, .05, IRON, r=0, at=(e - .022, D3 + .65, 38.0 + q * .9))
        for u, v in ((.10, 1.22), (1.22, .10)): m.pipe([[e, D3 + u, 37.77], [e, D3 + v, 38.23]], .014, IRON, 'paint', 8)
    for q in (.16, 1.16): m.box(.95, .04, .04, IRON, r=.003, at=(2.805, D3 + q, 38.24))
    m.box(1.25, .05, .62, 0x59625f, r=.008, at=(2.805, D3 + .045, 38.0)); m.pipe([[2.2, D3 + 1.35, 37.9], [2.2, D3 + .9, 37.9], [2.2, D3 + .35, 37.4], [2.2, D3 + .22, 37.2], [2.2, D3 + .22, 36.7]], .025, K['brass'], 'steel', 9, bend=.08)
    with m.push((2.8, D3 + 1.62, 37.695), ('y', np.pi)): m.word('FUEL OIL  DAY TANK', .07, ink=0xe8e4d8)
    for s in (-1, 1): loom(m, d, -.235, s, 12, 51 + s)
    comforts(m, d, D3, [(-1.1, 37.42, .8, .36, False), (.7, 28.55, 1.3, .7, False), (-3.05, 37.95, 2.0, .5, False)], -.36, .03)
    for k, (a, b, c, e) in enumerate(WELLS): grating(m, a, c, b, e, D3, 'z'); sump(m, a, c, b, e, D3, .6, k)
    over(m, (.45, D3 + 2.05, 29.6), (.45, D3 + 2.05, 38.5)); over(m, (-4.4, D3 + 2.05, 28.85), (3.6, D3 + 2.05, 28.85)); over(m, (-4.3, D3 + 2.05, 37.8), (-1.6, D3 + 2.05, 37.8)); over(m, (1.35, D3 + 2.05, 34.3), (1.35, D3 + 2.05, 38.5))
    for a, b in ((29.8, 33.5), (34.6, 36.8)): over(m, (-4.5, D3 + 2.0, a), (-4.5, D3 + 2.0, b))
    glow(m, d, [(-4.35, q, 2.10) for q in (29.3, 31.6, 33.3, 35.6)] + [(-3.9, 38.3, 2.10)], .6, .14, .55); redlamps(m, [(-4.35, 28.55), (-4.35, 30.5), (-4.35, 32.5), (-4.35, 34.8), (-4.35, 36.5), (-4.3, 38.0)], D3 + 2.12)
    rail(m, [(1.27, 29.7), (1.27, 33.35)], D3); rail(m, [(1.27, 35.1), (1.27, 36.8)], D3); rail(m, [(-1.56, 33.75), (-1.56, 36.8)], D3); rail(m, [(-.52, 30.2), (-.52, 31.25)], D3); rail(m, [(-.52, 32.35), (-.52, 33.4)], D3)
    panels(m, D3, [-.25, .45, 1.15], [28.1, 29.3, 30.5, 31.7, 32.9, 34.1, 35.3, 36.5, 37.7, 38.9]); panels(m, D3, [1.5, 2.4, 3.3], [37.0, 37.9, 38.9])
    rnd = np.random.default_rng(80); q = part(m, d, 'diesel'); X = q[0] + .15; za = q[2] - q[5] / 2; L = 4.35; zc = za + .35 + L / 2
    with m.part('diesel'): # thirty years of spanners and boots: paint gone along the ledge, on the doors, on the bed plate
        with turned_to(m, X - .7005, D3 + .86, zc, -np.pi / 2): chips(m, L, .065, 40, rnd, 0x54504b, .013)
        with m.push((X - .635, D3 + .8955, zc), ('y', np.pi / 2), ('x', -np.pi / 2)): chips(m, L - .1, .12, 34, rnd, 0x5d5a55, .014, edge=False)
        with turned_to(m, X - .9505, D3 + .17, q[2], -np.pi / 2): chips(m, q[5] - .3, .13, 50, rnd, 0x6b706d, .015)
        for k in range(8):
            with turned_to(m, X - .6805, D3 + .55, zc - L / 2 + (k + .5) * L / 8, -np.pi / 2): chips(m, .38, .38, 5, rnd, 0x54504b, .010, edge=k % 2 == 0)
    with loose(m, 'rag', 'soaks'), m.push((X - .78, D3 + .2405, za + 1.6), ('y', 1.2)): rag(m, 0x8d3a2c)
    with loose(m, 'stool', 'sinks'), m.push((1.05, D3, 35.55), ('y', .2)): stool(m, .5)
    with m.push((1.05, D3 + .5045, 35.55), ('y', .9)): book(m)
    with loose(m, 'bag', 'sinks'), m.push((1.35, D3, 37.3), ('y', .9)): toolbag(m)
    with m.push((1.02, D3, 38.25), ('y', .12)): tray_of(m)
    with loose(m, 'insulation', 'soaks'), m.push((1.44, D3 + .004, 38.35), ('y', .3)): jacket(m, .10, .30)
    with on(m, z1, g1, -.42, .84, D3, .0): pocket(m, (0x7a1f1a, 0x24405e, 0xb98a2c), name='DIESEL LOG')
    with loose(m, 'oilcan', 'floats'), m.push((1.72, D3, 37.5)): m.turned([[0, 0], [.07, 0], [.072, .01], [.072, .16], [.03, .2], [.016, .21], [.006, .33], [0, .33]], 0x8a2a20, 'gloss', 16) # oil can
    for k, x_ in enumerate((-.03, .17)):
        with on(m, z1, g1, x_, 1.08, D3, .0): muffs(m, [0x6f9a83, 0x6f9a83][k])
    plan(m, 'auxiliary.3', (-.28, D3 + 1.55, z1 + g1 * .1125), np.pi)
    with on(m, z0, g0, .62, 1.02, D3, .004): notice(m, .21, .28, 'DIESEL START', ['1  SNORKEL MAST UP AND DRAINED', '2  OPEN HULL EXHAUST', '3  PRIME OIL UNTIL 2 BAR', '4  AIR ON, PRESS START', '5  WARM UP FOR 3 MINUTES'])
    dangertag(m, 2.2, D3 + 1.12, 37.865)
    with loose(m, 'extinguisher', 'sinks'), on(m, z1, g1, .0, .12, D3, .1): extinguisher(m)
    with loose(m, 'extinguisher', 'sinks'), on(m, z0, g0, .25, .12, D3, .1): extinguisher(m)
    with on(m, z0, g0, .95, 1.5, D3, .01): phone(m)
    with on(m, z0, g0, 1.15, 1.62, D3, .03): headset(m)
    lights(m, d, [(.35, 29.3, 2.085), (.35, 31.6, 2.085), (.35, 33.9, 2.085), (.35, 36.2, 2.085), (.62, 38.2, 2.085), (-2.3, 30.6, 2.085), (-2.3, 33.2, 2.085), (-2.4, 36.2, 2.085), (1.75, 30.8, 2.16), (1.75, 33.2, 2.16)], w=.2, l=.9); lanterns(m, d, [(.6, 2.0, 28.2, 0), (-.62, 1.95, 38.85, np.pi)]); air(m, .62, .06, 34.9)
    return m
# the ways people take, where the floor is worn: [height, points x, z]
WAYS = {'engine': [(D2, [(0, 39), (.2, 40.2), (0, 41.5), (0, 46.5)]), (D2, [(-1.5, 40.3), (-3.5, 41), (-3.6, 46), (-2.8, 48.5), (-1.6, 50.4), (1.6, 50.4), (2.8, 48.5), (3.6, 46), (3.5, 41), (1.6, 40.5)]), (D3, [(-1.1, 40), (0, 41), (0, 46.5)])], 'reactor': [(D1, [(0, 18.5), (0, 28)])],
    'auxiliary.1': [(D1, [(0, 28), (0, 28.5), (1.3, 29), (2.3, 30.5), (2.4, 38.3), (-2.4, 38.3), (-2.3, 30.5), (-1.3, 29), (0, 28.5)])], 'auxiliary.2': [(D2, [(-.6, 29.3), (.4, 29.6), (.4, 38), (0, 39)]), (D2, [(.4, 38), (-1.1, 37.5), (-2.5, 36.5), (-2.6, 31)])], 'auxiliary.3': [(D3, [(.4, 28.3), (.45, 37.5), (-.6, 38.2), (-2.6, 37.6)])]}
POINTS = __import__('os').path.join(__import__('os').path.dirname(__file__), '../../../src/dev/aboard/points')
def finished(name, f):
    def build(boat):
        m = f(boat); write_holds(m, name, POINTS); left = [q for q in run_on(m) if q[1] > .012]; write_loose(m, name); tone(m, 0, WAYS[name], len(name)); print(name, 'ends that lead nowhere:', left) if left else None; return m
    return build
RAW = {'engine': engine, 'reactor': reactor, 'auxiliary.1': aux1, 'auxiliary.2': aux2, 'auxiliary.3': aux3}; ROOMS = {k: finished(k, f) for k, f in RAW.items()}
from trunks import way_out
