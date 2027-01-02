# The living quarters, every measure from src/dev/boats/living.js. Six zones: torpedo.1 (office, laundry, linen, stores), torpedo.2 (forward berths, study, exercise), lobby (radio,
# captain), mess (mess, galley, scullery), cabins (officers' mess, sick bay, cabins, washroom), bunks (deck 3). Seen on photographs (docs/new-submarine.md): blue curtains, wood laminate in
# steel strips, beige lockers, black benches, stainless steel galley
from quarters import *
from structure import flank, mat, panel
from board import youarehere
from trunks import way_out

def start(boat, no, z0, z1, air, eye, seed, wall0=.075, wall1=.075): m = Room(seed=seed); m.boat = boat; d = Deck(boat, no, z0, z1, wall0, wall1); m.air = [[air[0], d.y, d.z0], [air[1], d.y + 2.3, d.z1]]; m.eye = [eye[0], d.y + 1.45, eye[1]]; return m, d
def tiles(m, d, x0, x1, z0, z1, col, surf='floor', up=.003): sheet(m, d, d.y + up, 1, col, surf, [(x0, x1)], (), z0, z1)
def berth(m, d, id, to, **k):
    with m.part(id), face(m, d, id, to): bunks(m, m.w, m.l, head=-1 if int(m.rnd.integers(2)) else 1, **k)
def things_at_foot(m, x, y, z, turn): # shoes before a berth
    with m.push((x, y, z), ('y', turn)): shoes(m)
def stall_sign(m, x, y, z, to, text):
    with m.push((x, y, z), ('y', TURN[to])): plaque(m, text, .020)

def washroom(m, d, s, wet):
    """One of the two blocks beside the main way on deck 3: a middle with basins, two cells at each end. s: -1 port, 1 starboard; wet: showers instead of toilets"""
    X = lambda x: s * x; side_ = 'port' if s < 0 else 'star'; tiles(m, d, *sorted((X(.79), X(2.21))), -14.0, -9.72, 0x66757a if wet else 0x7a6552, 'grit' if wet else 'epoxy'); [drain(m, X(1.5), d.y, z) for z in (-12.72, -10.98)]
    i, o = (PALEW, 'paint'), (WOOD, 'wood'); walls(m, d, f'wash{s}', sides=dict(a=(i, o) if s < 0 else (o, i), b=(o, i) if s < 0 else (i, o), c=(o, i), d=(i, o)), a=i, b=i)
    with m.part(f'wc.{side_}.basins'), face(m, d, f'wc.{side_}.basins', 'x' if s > 0 else 'X'): basins(m, m.w, m.h, m.l, 2)
    with m.push((X(2.2045), d.y, -11.88), ('y', TURN['x' if s > 0 else 'X'])): washlight(m, .7, 1.94, .06, .5); [(m.push((q, 1.05, 0)), m.box(.10, .22, .09, K['white'], 'plastic', r=.014, at=(0, 0, .045)), m.word(t, .016, at=(0, .03, .0905), ink=INK_), m.pop()) for q, t in ((-.52, 'SOAP'), (.52, 'TOWELS'))]
    lamps(m, d, [(X(1.35), -11.88)], .8, .22, .45); leaf(m, X(.80), d.y, -11.485, .70, -np.pi / 2, '', (WOOD, 'wood'))
    for k, (z, o) in enumerate(((-13.44, 1), (-10.28, -1))):
        for j, x in enumerate((1.14, 1.86)):
            lamps(m, d, [(X(x), z + o * .1)], .36, .16, .6, red=False)
            with m.push((X(x), d.y, z), ('y', 0 if o > 0 else np.pi)): # front to the middle
                if wet: shower(m, .622, 2, 1.0, shut=(k, j) == (0, 1), side_=1 if j else -1, name=f'curtain.shower.{k * 2 + j}')
                else:
                    with m.part(f'wc.port.{k * 2 + j}'), m.push((0, 0, -.20)): toilet(m, lid=False)
                    [m.box(.008, 1.1, 1.0, INOX, 'steel', r=.002, at=(q * .306, .55, 0)) for q in (-1, 1)]
                    with m.push((.302, .72, .05), ('y', -np.pi / 2)): roll(m)
                    with m.push((-.302, .85, .10), ('y', np.pi / 2)): pull(m, 0, 0, 0, .35); pt(m, 'grip', (0, 0, .038), (0, 0, 1), (1, 0, 0), size=.013, long=.3)
                    with m.push((0, 1.36, -.50)): plaque(m, 'OPEN SEA VALVE. FLUSH. SHUT BOTH', .014, .26, 0xb9b4a0, INK_)
            # its door stands open into the cell, or is shut
            zd = z + o * .49; w = .58; hx = X(x) - .29
            if not wet: 
                with m.part(f'leaf.stall.{k * 2 + j}'): leaf(m, hx, d.y + .12, zd, w, (1 if o > 0 else -1) * 1.53, '', (CREAM, 'paint'), 1.7, louvre=False) # named, because one pushes past it
            with m.push((X(x), d.y + (2.10 if wet else 1.90), z + o * .512), ('y', 0 if o > 0 else np.pi)): plaque(m, f'{"SHOWER" if wet else "TOILET"} {k * 2 + j + 1}', .024)
    with m.push((X(2.2045), d.y + 1.62, -12.66), ('y', TURN['x' if s > 0 else 'X'])): hooks(m, .36, 3); towel(m, .09, -.005, .034, .24, .60, 0x8fa0a8); towel(m, -.15, -.005, .034, .22, .5)
    [m.box(1.41, .11, .03, CREAM, 'paint', r=.006, at=(X(1.5), d.y + (2.10 if wet else 1.90), z)) for z in (-13.44 + .49, -10.28 - .49)] # the beam over the doors, which carries their numbers
    with m.push((X(2.0), d.y, -11.88)): bin_(m, .26, .48)
    sign(m, d, X(.752), 1.72, -12.62, 'x' if s > 0 else 'X', 'SHOWERS' if wet else 'TOILETS', h=.04)

def bicycle(m, l=1.05):
    """An exercise bicycle, looking to -z, bolted to the deck"""
    G = 0x2c3236
    for z in (-.42, .42): m.box(.46, .05, .07, G, r=.01, at=(0, .025, z)); [m.rod(.012, .012, K['steel'], n=6, at=(q, .05, z)) for q in (-.19, .19)]
    m.pipe([[0, .05, -.42], [0, .28, -.20], [0, .28, .12], [0, .05, .42]], .030, G, 'paint', 12, bend=.08)
    with m.push((0, .36, -.27), ('z', np.pi / 2)): m.turned([[0, -.04], [.20, -.04], [.225, -.03], [.225, .03], [.20, .04], [0, .04]], 0x4b5358, 'steel', 36); m.turned([[.235, -.05], [.245, -.045], [.245, .045], [.235, .05]], G, 'plastic', 36)
    m.pipe([[0, .30, .02], [0, .56, .14], [0, .80, .20]], .020, K['trim'], 'steel', 12); m.soft(.24, .07, .27, 0x15171a, 'vinyl', 2.6, 7, at=(0, .84, .21)); m.pipe([[0, .28, -.18], [0, .70, -.30], [0, 1.07, -.355]], .026, G, 'paint', 12)
    m.pipe([[-.22, .96, -.10], [-.22, .99, -.34], [.22, .99, -.34], [.22, .96, -.10]], .014, 0x15171a, 'rubber', 10, bend=.06)
    with m.push((0, 1.08, -.36), ('x', -.5)): m.box(.20, .14, .03, 0x17191b, 'plastic', r=.01); m.screen('gym', .15, .08, at=(0, .01, .0155))
    with m.push((0, .30, -.02), ('z', np.pi / 2)): m.turned([[0, -.045], [.085, -.045], [.085, .045], [0, .045]], G, 'plastic', 24)
    for s in (-1, 1): m.pipe([[s * .05, .30, -.02], [s * .07, .30, -.02], [s * .075, .30 + s * .15, -.02 - s * .07]], .009, K['steel'], 'steel', 8); m.box(.09, .022, .10, 0x15171a, 'rubber', r=.005, at=(s * .125, .30 + s * .15, -.02 - s * .07))

def room_bunks(boat):
    m, d = start(boat, 3, -24, -7.6, (-2.2, 2.2), (0, -15), 21); lining(m, d); ribs(m, d, bolts=False); deck(m, d, 0x66747d, 'sheet', mats=[(0, -23.25, 1.3, .9), (0, -8.35, 1.3, .9)], plates=[(0, -19.0, .7, .9), (0, -12.9, .7, .9)]); roof(m, d, girders=(-2.3, 2.3)); bulkhead(m, d, 0, label=None); bulkhead(m, d, 1); ladder(m, d)
    lamps(m, d, [(s * 4.72, z) for s in (-1, 1) for z in (-22.6, -19.4, -16.2, -13.0, -9.8)], .8, .14, .8, 2.06); [flank(m, d, s, [(1.78, 5), (1.58, (.022, K['steel'])), (1.46, (.03, 0xb9bba9))], z0=-23.3, z1=-8.4, clusters=[z + .75 for z in d.frames if -22.5 < z < -9.5][1::3], at=1.05, seed=37) for s in (-1, 1)] # the ways along the hull, behind the berths
    for s, n in ((-1, 'port'), (1, 'star')):
        inward, outward = ('X', 'x') if s < 0 else ('x', 'X')
        for i in range(4): berth(m, d, f'bunk.d3.command.in.{n}.{i}', inward); berth(m, d, f'bunk.d3.command.mid.{n}.{i}', outward)
        for i in (0, 1, 2, 4, 5, 6): berth(m, d, f'bunk.d3.command.{n}.{i}', inward, backs=True)
        with m.part(f'clothes.{n}'), face(m, d, f'clothes.{n}', inward): lockers(m, m.w, m.h, m.l, 6, 3)
        washroom(m, d, s, s > 0)
        for z in (-22.6, -21.0, -19.8, -18.95, -16.9, -16.1, -12.0): things_at_foot(m, s * (2.98 if z > -20 else 2.38), d.y, z + m.rnd.uniform(-.5, .5), m.rnd.uniform(-.3, .3) + s * 1.5) if m.rnd.random() < .8 else None
        # steel corner posts and a handrail at the end of the rows
        for z in (-23.03, -14.77): m.pipe([[s * .80, d.y, z], [s * .80, d.top, z]], .019, K['trim'], 'steel', 10)
        duct(m, d, s * 2.62, d.top - .15, .30, .20, outlets=(-20.0, -17.0, -12.5)); (tray(m, d, s * 1.55, d.top - .17, .24, 6, z1=-9.85 if s < 0 else None), s < 0 and tray_end(m, d, -1.55, d.top - .17, .24, -9.85))
    y = d.top - .30; pipes(m, d, [(-.52, y + .06, .030, 'FRESH WATER', ()), (-.40, y + .06, .020, 'HP AIR', ()), (.52, y + .06, .034, 'FIRE MAIN', (-20.3, -14.4)), (.40, y + .06, .020, 'HYDRAULIC', ())], hang=True)
    lights(m, d, [(0, z) for z in (-22.9, -20.1, -17.3, -14.4, -12.0, -9.2)]); lights(m, d, [(s * 2.2, z, 2.15) for s in (-1, 1) for z in (-23.5, -14.4)], l=.7); lights(m, d, [(s * 2.68, z, 2.13) for s in (-1, 1) for z in (-21.5, -18.6, -15.9, -12.6, -9.9)], l=.9, w=.18)
    for z in (-18.7, -10.8): air(m, 0, d.top - .28, z)
    overhead(m, d, [('manifold', s * 1.18, z) for s in (-1, 1) for z in (-21.6, -17.9, -14.6)] + [('detector', -.2, z) for z in (-21.3, -15.7, -11.4)] + [('speaker', .16, -19.3), ('speaker', -.12, -13.3)] + [('junction', s * 1.9, z, ((s * 1.0, 0), (-s * .7, 0), (0, .55))) for s in (-1, 1) for z in (-20.4, -16.4, -11.3)] + [('sprinkler', s * .25, z) for s in (-1, 1) for z in (-22.1, -18.2, -15.2)])
    rows(m, d, [(.98, 'conduit'), (-1.98, 'cables'), (1.98, 'lines'), (-3.20, 'lines'), (3.20, 'cables')], seed=6)
    for z in (-21.18, -16.68, -13.68): harness(m, d, -2.15, 2.15, z, 4)
    with m.push((-.752, d.y + 1.45, -13.3), ('y', np.pi / 2)): papers(m, 2, ('WATER HOURS', 'CLEANING'))
    with m.part('plan.bunks'): youarehere(m, 'bunks', (.752, d.y + 1.55, -13.4), -np.pi / 2)
    with m.push((.752, d.y + 1.42, -10.6), ('y', -np.pi / 2)): papers(m, 2, ('WASH DAYS', 'QUIET PLEASE'))
    for s in (-1, 1):
        with m.push((s * .752, d.y + 1.15, -11.38), ('y', -s * np.pi / 2)): switch(m, .9)
    z, g = d.z0, 1; lanterns(m, d, [(-.9, 1.9, z + .16, 0), (.9, 1.9, z + .16, 0), (-.9, 1.9, d.z1 - .16, np.pi), (.9, 1.95, d.z1 - .16, np.pi)])
    with on(m, z, g, 0, 1.45, d.y, .11): notice(m, .9, .8, 'BERTHING', 6)
    with on(m, z, g, -.62, .12, d.y, .18): fireext(m)
    with on(m, z, g, .62, 1.0, d.y, .11): hose(m)
    with m.part('gym.bike2'), face(m, d, 'gym.bike2', 'Z'): bicycle(m)
    with m.part('lockers.bunks'), face(m, d, 'lockers.bunks', 'z'): lockers(m, m.w, m.h, m.l, 3, 2, 0x8c2a22, names=False); [m.word(t, .032, at=(-m.w / 2 + (k + .5) * m.w / 3, 1.28, m.l / 2 - .008), ink=0xf0ece0) for k, t in enumerate(('BREATHING GEAR', 'FIRE HOSES', 'SUITS'))]
    with m.push((-.7, d.y + 1.35, d.z1 - .12), ('y', np.pi)): hooks(m, .5, 4, .0); [(m.push((q, .01, .02)), mask(m), m.pop()) for q in (-.13, .13)]
    with on(m, d.z1, -1, .35, 1.3, d.y, .11): phone(m)
    over(m, d, *[((s * .62, -9.5), (s * .62, -8.35)) for s in (-1, 1)]); [handrail(m, [s * 3.862, d.y + 1.0, a], [s * 3.862, d.y + 1.0, b], (s, 0, 0), .050) for s in (-1, 1) for a, b in ((-23.1, -17.2), (-14.9, -8.9))] # behind the berths
    [along(m, d, s * .752, (-13.9, -12.28), (-10.9, -9.85)) for s in (-1, 1)]
    nightlights(m, d, [(0, -21.1), (0, -18.5)] + [(s * 2.68, z) for s in (-1, 1) for z in (-22.3, -20.1, -17.2)]); seams_(m, d, -.78, .78, (-21.9, -20.1, -17.6, -15.6, -11.9, -10.0), 0x3f4b54); band(m, d, -.765, .765, -23.0, -8.9, 0x35495c)
    aged(m, d, 7); return m

def fireext(m): extinguisher(m); pt(m, 'store', (0, .50, .02), (0, 0, 1), holds=['extinguisher'])
def nightlights(m, d, at, h=2.09):
    """Small lamps under the deck above, red at night and on their battery in emergency light, where the large ones leave it dark. at: [x, z]"""
    for x, z in at:
        with m.push((x, d.y + h, z), ('x', np.pi / 2)): m.box(.21, .12, .034, K['trim'], 'steel', r=.006, at=(0, 0, -.019)); m.box(.19, .10, .010, K['dark'], 'plastic', r=.004, at=(0, 0, .002)); m.lamp('red', .105, .075, 12., at=(-.030, 0, .0076)); m.lamp('low', .050, .075, .9, at=(.056, 0, .0076)); [m.rod(.0045, .003, K['steel'], 'steel', n=6, at=(q, .0, -.002)) for q in (-.098, .098)]; m.hold((0, 0, -.034), (0, 0, -1), .9, .010)
def seams_(m, d, x0, x1, zs, col):
    """Vinyl comes in lengths: the joints welded with a cord of a darker colour, and a band of it along both walls"""
    for z in zs: m.grid((x0, d.y + .0012, z + .003), (x1 - x0, 0, 0), (0, 0, -.006), col, 'sheet')
def band(m, d, x0, x1, z0, z1, col, w=.05): m.grid((x0, d.y + .0014, z1), (w, 0, 0), (0, 0, z0 - z1), col, 'sheet'); m.grid((x1 - w, d.y + .0014, z1), (w, 0, 0), (0, 0, z0 - z1), col, 'sheet')
def drain(m, x, y, z, r=.065):
    """A drain in the floor: a steel ring and a grid in it"""
    m.turned([[r - .012, .0042], [r - .010, .0062], [r, .0062], [r + .004, .0032]], K['steel'], 'steel', 24, at=(x, y, z)); m.box(2 * r - .03, .0006, 2 * r - .03, 0x0c0e0f, 'rubber', r=.0002, at=(x, y + .0042, z)); [m.box(2 * np.sqrt(max(0, (r - .011) ** 2 - q * q)), .0016, .006, K['steel'], 'steel', r=.0005, at=(x, y + .0056, z + q)) for q in np.arange(-.045, .046, .015)]
def ladderrail(m, d, pts):
    rail(m, pts, d.y)
    for (a, b), (c, e) in zip(pts[:-1], pts[1:]): L = float(np.hypot(c - a, e - b)); pt(m, 'rail', ((a + c) / 2, d.y + 1.017, (b + e) / 2), (0, 1, 0), ((c - a) / L, 0, (e - b) / L), size=.034, long=round(L - .1, 3))
def along(m, d, x, *runs, h=.98):
    """Handrails on a wall along the boat whose surface is at x and looks to the middle way, from z to z"""
    for a, b in runs: handrail(m, [x, d.y + h, a], [x, d.y + h, b], (-np.sign(x), 0, 0))
def over(m, d, *runs, h=2.045):
    for a, b in runs: overrail(m, [a[0], d.y + h, a[1]], [b[0], d.y + h, b[1]])

P_, W_, T_, S_ = (PALEW, 'paint'), (WOOD, 'wood'), (TEAK, 'wood'), (INOX, 'steel')
PASS = 0x7f8378 # floor of the ways

def captain(m, d):
    tiles(m, d, .71, 3.9, -12.85, -10.24, 0x3c4a5c, 'cloth')
    with m.part('cot'), face(m, d, 'cot', 'x'):
        w, h, l = m.w, m.h, m.l; m.box(w, .46, l - .02, TEAK, 'wood', r=.006, at=(0, .23, -.01)); m.box(w - .04, .05, .02, KICK, 'rubber', r=.003, at=(0, .03, l / 2 - .012))
        for k in range(3): m.box(w / 3 - .03, .30, .014, TEAK, 'wood', r=.004, at=(-w / 2 + (k + .5) * w / 3, .27, l / 2 - .006)); latch(m, -w / 2 + (k + .5) * w / 3, .36, l / 2 + .001)
        for s in (-1, 1): m.box(.03, .95 if s > 0 else .70, l, TEAK, 'wood', r=.005, at=(s * (w / 2 - .016), .47 if s > 0 else .35, 0)); m.box(.034, .012, l, K['trim'], 'steel', r=.003, at=(s * (w / 2 - .016), .95 if s > 0 else .705, 0))
        m.box(w, .05, .03, K['trim'], 'steel', r=.005, at=(0, .485, l / 2 - .015)); m.soft(w - .08, .13, l - .05, SHEET, 'cloth', 9, 7, at=(0, .525, -.01)); blanket(m, w - .08, l - .045, .592, 0x24344e, .010); pillow(m, w / 2 - .26, .585, 0, .05)
    with m.part('captain.shelf'), face(m, d, 'captain.shelf', 'x'):
        w, h, l = m.w, m.h, m.l; m.box(w, .30, l, TEAK, 'wood', r=.005, at=(0, .80, 0)); m.box(w, .012, l + .02, K['trim'], 'steel', r=.003, at=(0, .955, .0)); m.pipe([[-w / 2, 1.03, l / 2 - .02], [w / 2, 1.03, l / 2 - .02]], .006, K['brass'], 'steel', 7); [m.box(w / 4 - .02, .26, .010, TEAK, 'wood', r=.003, at=(-w / 2 + (k + .5) * w / 4, .80, l / 2 + .003)) or latch(m, -w / 2 + (k + .5) * w / 4 + .12, .80, l / 2 + .008) for k in range(4)]
        for k in range(15): 
            with m.push((-w / 2 + .09 + k * .047, .961, 0), ('z', 0), ('x', np.pi / 2 * 0)): m.box(.036, .16 + .02 * (k % 3), .12, [0x1f3350, 0x5a1f22, 0x234a36, 0x6b5a3a, 0x202326][int(m.rnd.integers(5))], 'plastic', r=.003, at=(0, .08 + .01 * (k % 3), 0))
        with m.push((.35, .961, 0), ('y', .2)): m.turned([[.05, 0], [.05, .02], [.01, .03], [.01, .05]], K['brass'], 'polished', 16); m.plate([(-.16, .05), (.16, .05), (.13, .085), (.01, .10), (.0, .135), (-.045, .135), (-.05, .10), (-.14, .088)], .03, 0x14171a, 'gloss', at=(0, 0, -.015)) # a small model of the boat
        with m.push((.72, .96, 0), ('x', -.12)): frame(m, .13, .17, 'port')
    with m.part('writing'), face(m, d, 'writing', 'X'):
        w, h, l = m.w, m.h, m.l; m.box(w, .03, l, TEAK, 'wood', r=.005, at=(0, h - .015, 0)); m.box(w + .004, .022, .008, K['brass'], 'steel', r=.002, at=(0, h - .015, l / 2)); 
        with m.push((w / 2 - .20, 0, -.005)): drawers(m, .38, h - .03, l - .02, 4, .05, TEAK, 'wood')
        m.box(.025, h - .03, l - .03, TEAK, 'wood', r=.004, at=(-w / 2 + .014, (h - .03) / 2, 0))
        with m.push((-.12, h, -.02), ('y', .08)): laptop(m, 'captain.desk')
        with m.push((.38, h, -.13)): desklamp(m)
        with m.push((.36, h, .08), ('y', -.3)): book(m, .17, .24, .03, 0x14161a)
        with m.push((-.42, h, .06)): mug(m, 0x1f3350)
        strewn(m, h, ((.160, .09, .04), (.152, .105, -.05))); m.push((.36, h + .034, .08), ('y', .25)); folder(m, 0x5a1f22); m.pop()
        with m.push((0, h + .58, -l / 2)): m.box(w, .30, .22, TEAK, 'wood', r=.005, at=(0, .15, .11)); [(m.box(w / 2 - .02, .27, .012, TEAK, 'wood', r=.003, at=(s * w / 4, .15, .222)), latch(m, s * .07, .15, .228)) for s in (-1, 1)]
        with m.push((.0, h + .38, -l / 2 + .012)): m.box(.36, .17, .05, K['bezel'], 'plastic', r=.006, at=(0, 0, .02)); m.screen('captain.repeater', .32, .135, at=(0, 0, .0455))
        with m.push((.42, h + .36, -l / 2)): phone(m, cord=False)
    with m.push((1.62, d.y, -12.28), ('y', np.pi / 2 - .35)): chair(m, 0x4a2a20)
    with m.part('wardrobe'), face(m, d, 'wardrobe', 'X'): w, h, l = m.w, m.h, m.l; m.box(w, h, l - .02, TEAK, 'wood', r=.005, at=(0, h / 2, -.01)); m.box(w - .03, h - .12, .016, TEAK, 'wood', r=.004, at=(0, h / 2 + .03, l / 2 - .006)); [m.box(.02, h, .02, K['trim'], 'steel', r=.003, at=(s * (w / 2 - .01), h / 2, l / 2 - .008)) for s in (-1, 1)]; pull(m, .21, 1.05, l / 2 + .002, .16, True)
    with m.part('captain.basin'), face(m, d, 'captain.basin', 'z'): basins(m, m.w, m.h, m.l, 1)
    with m.push((2.06, d.y, -10.29), ('y', np.pi)): washlight(m, .3, 1.82, .03, .6)
    leaf(m, .725, d.y, -10.32, .68, 0., '', T_, louvre=True)
    with m.push((2.42, d.y + 1.30, -12.865)): frame(m, .50, .34, 'chart')
    with m.push((1.55, d.y + 1.58, -12.865)): frame(m, .62, .40, 'boat')
    with m.push((1.55, d.y + 1.98, -12.865)): clock(m, .085)
    with athull(m, d, 1, -11.95, 1.42, .335): gallery(m, 3, 1, .19, .14)
    with athull(m, d, 1, -11.15, 1.36, .335): soundphone(m, 'CAPTAIN', .5)
    with athull(m, d, 1, -12.55, 1.30, .335): socket(m, .7)
    with m.push((.69, d.y + 1.5, -10.95), ('y', np.pi / 2)): switch(m, .6)
    with m.push((1.35, d.y + 1.5, -10.29), ('y', np.pi)): hooks(m, .4, 3); coverall(m, NAVY, .95)
def radio(m, d):
    import control
    for n in ('desk.radio',):
        with m.part(n), m.push((-2.05, d.y, -11.95), ('y', np.pi / 2)): control.desk(m, 'radio', 'Radio and satellite', 3)
    with m.part('seat.radio'), m.push((-1.60, d.y, -11.95), ('y', np.pi / 2)): seat(m)
    # racks with the sets, on the wall towards the lobby and beside the desk
    with m.part('racks.sets'), m.push((-1.95, d.y, -10.62), ('y', np.pi)):
        for k in (1, 2):
            with m.push((-.66 + k * .58, 0, 0)):
                h = (1.85, 1.75, 1.45)[2 - k]; m.box(.54, h, .46, K['cheek'], r=.008, at=(0, h / 2, 0)); m.box(.50, .07, .02, KICK, at=(0, .04, .23)); y = .12
                while y < h - .18:
                    u = (.13, .18, .09)[int(m.rnd.integers(3))]; m.box(.48, u - .008, .016, [0x3a4247, 0x4a5358, 0x2b3034][int(m.rnd.integers(3))] if (e := int(m.rnd.integers(4))) != 2 else 0x191c1e, r=.003, at=(0, y + u / 2, .232)); [m.pipe([[s * .215, y + .02, .24], [s * .215, y + .02, .27], [s * .215, y + u - .03, .27], [s * .215, y + u - .03, .24]], .004, K['steel'], 'steel', 5, bend=.01) for s in (-1, 1)]
                    if e == 0: [m.dot([0x59e08a, 0x59e08a, 0xffb340][int(m.rnd.integers(3))], .0035, at=(-.15 + q * .022, y + u / 2, .2405)) for q in range(9)]
                    elif e == 1: m.box(.20, u * .5, .003, 0x0b1216, 'gloss', r=.001, at=(-.06, y + u / 2, .2405)); m.word(['14.250 MHz', 'SAT LINK 2', 'VLF  LOCK', 'CHAN 07'][int(m.rnd.integers(4))], .022, at=(-.06, y + u / 2, .2425), ink=0x7fe0b0)
                    elif e == 2: [(m.push((-.14 + q * .07, y + u / 2, .240), ('x', np.pi / 2)), knob(m, .014, turn=q * 1.3), m.pop()) for q in range(4)]
                    else: [m.box(.34, .005, .004, K['dark'], 'plastic', r=.001, at=(0, y + .03 + q * .014, .241)) for q in range(int((u - .05) / .014))]
                    y += u
    with m.part('racks.radio'), face(m, d, 'racks.radio', 'X'): m.box(m.w, m.h, m.l, K['cheek'], r=.008, at=(0, m.h / 2, 0))
    with m.push((-1.55, d.y + 1.55, -12.865)): cabinet(m, .62, .5, .16, K['pale'], 'CRYPTO SAFE', vents=False); m.push((.0, -.02, .18), ('x', np.pi / 2)); knob(m, .035, K['steel']); m.pop()
    with m.push((-1.0, d.y + 1.5, -12.865)): m.push((0, .1, .0)); clock(m, .08); m.pop(); m.word('ZULU', .03, at=(0, -.03, .002), ink=INK_)
    leaf(m, -.725, d.y, -10.32, .68, np.pi, '', W_); sign(m, d, -.655, 1.62, -11.35, 'X', 'RADIO ROOM', h=.045); sign(m, d, -.655, 1.50, -11.35, 'X', 'RESTRICTED: RADIO WATCH ONLY', h=.022, col=0x8a1f18)
    with m.push((-.655, d.y + 1.18, -11.13), ('y', np.pi / 2)): m.box(.09, .14, .03, K['graphite'], 'plastic', r=.006, at=(0, 0, .015)); [m.box(.018, .016, .006, K['grey'], 'plastic', r=.002, at=(-.024 + i * .024, .02 - j * .022, .032)) for i in range(3) for j in range(4)]; m.dot(0xff5a45, .004, at=(.03, .055, .0305))
WC1, WC2 = (-.78, .84), (-.44, .44) # how far the pipes behind the two single toilets run to both sides
def watchroom(m, d):
    """The small toilet of the watch and what stands in the lobby"""
    walls(m, d, 'watch', P_, P_, sides=dict(a=(W_, P_), b=(P_, W_))); tiles(m, d, 1.5, 3.6, -10.15, -8.49, 0x7a6552, 'epoxy'); drain(m, 1.95, d.y, -9.0)
    with m.part('wc.lobby'), face(m, d, 'wc.lobby', 'x'): chase(m, *WC1, -.43); toilet(m, back=.43, span=WC1); handrail(m, [WC1[1], .84, -.02], [WC1[1], .84, .36], (-1, 0, 0), .048, .0125); m.pts[-1]['kind'] = 'grip'
    with m.part('wc.lobby.basin'), face(m, d, 'wc.lobby.basin', 'Z'): basins(m, m.w, m.h, m.l, 1, deep=.12)
    with m.push((1.86, d.y, -10.15)): washlight(m, .3, 1.88, .03, .5)
    with m.push((2.45, d.y + .75, -8.50), ('y', np.pi)): roll(m)
    leaf(m, 1.51, d.y, -8.94, .66, 0., '', W_); sign(m, d, 1.445, 1.62, -9.86, 'x', 'TOILET', h=.03)
    with m.part('lockers.lobby'), face(m, d, 'lockers.lobby', 'z'): lockers(m, m.w, m.h, m.l, 3, 1, 0x8c2a22, names=False); [m.word(t, .034, at=(-m.w / 2 + (k + .5) * m.w / 3, 1.05, m.l / 2 - .008), ink=0xf0ece0) for k, t in enumerate(('BREATHING GEAR', 'PLUGS, SHORES', 'FOAM'))]
    with m.part('computers'), face(m, d, 'computers', 'X'):
        w, h, l = m.w, m.h, m.l; n = 4; m.box(w, h, l - .03, K['cheek'], r=.006, at=(0, h / 2, -.015)); m.box(w, .08, .02, KICK, r=.003, at=(0, .04, l / 2 - .02))
        for k in range(n):
            with m.push((-w / 2 + (k + .5) * w / n, h / 2 + .03, l / 2 - .02)):
                W = w / n; m.box(W - .02, h - .1, .03, K['graphite'], r=.006); m.box(W - .10, h - .34, .004, 0x15191c, 'grille', r=.001, at=(0, -.05, .016)); pull(m, W / 2 - .05, -.05, .016, .2, True); m.word(['SONAR A', 'SONAR B', 'WEAPONS A', 'WEAPONS B'][k], .032, at=(0, h / 2 - .12, .0162), ink=0xd8dcd8); [m.dot([0x59e08a, 0x59e08a, 0x59e08a, 0xffb340][int(m.rnd.integers(4))], .004, at=(-W * .3 + i * .03, h / 2 - .17, .0165)) for i in range(5)]
def room_lobby(boat):
    m, d = start(boat, 1, -12.9, -7.6, (-2.6, 2.6), (0, -10.7), 22, .0); m.air = [[-2.9, d.y, -12.85], [2.9, d.y + 2.5, d.z1]]; m.eye = [0, d.y + 1.5, -10.6]
    lining(m, d); ribs(m, d, bolts=False); deck(m, d, PASS, 'sheet', mats=[(0, -8.02, 1.1, .6)], plates=[(0, -8.85, .6, .7)]); crosswall(m, d, -12.9, ['control-lobby'], W_, W_, 1, 3.6, 'fw'); crosswall(m, d, -10.2, ['rooms-lobby'], P_, P_, 0, 3.6, 'aw'); bulkhead(m, d, 1, doors=['command-silos.upper']); ladder(m, d)
    walls(m, d, 'lobby', P_, W_, sides=dict(s=(W_, T_), p=(P_, W_))); captain(m, d); radio(m, d); watchroom(m, d); ladderrail(m, d, [(-.85, -9.62), (-1.74, -9.62), (-1.74, -8.58), (-.85, -8.58)])
    y = d.y + 2.34; pipes(m, d, [(-.56, y, .034, 'CHILL WATER', (-8.3,)), (-.46, y, .020, 'HP AIR', ()), (.56, y, .034, 'FIRE MAIN', (-9.3,)), (.46, y, .02, 'HYDRAULIC', ())]); tray(m, d, 0, d.y + 2.42, .36, 9)
    lamps(m, d, [(0, -12.2), (0, -8.9)], 1.0, .26, 1.15, 2.14); lamps(m, d, [(1.65, -11.6), (-1.5, -11.5)], .9, .26, 1.3, 2.06); lamps(m, d, [(1.95, -9.3)], .5, .18, 1.5, 2.06)
    lanterns(m, d, [(-.85, 1.8, -7.84, np.pi), (.86, 1.8, -10.15, 0)])
    sign(m, d, .655, 1.62, -11.35, 'x', 'COMMANDING OFFICER', h=.034); 
    with m.part('plan.lobby'): youarehere(m, 'lobby', (.66, d.y + 1.55, -12.1), -np.pi / 2)
    with m.push((-.655, d.y + 1.35, -12.3), ('y', np.pi / 2)): notice(m, .6, .62, 'WATCH BILL', 4)
    with m.push((1.1, d.y + .05, -10.02)): fireext(m)
    with on(m, d.z1, -1, .78, 1.35, d.y, .11): phone(m)
    with on(m, d.z1, -1, -1.35, 1.6, d.y, .11): mask(m)
    air(m, .0, d.y + 2.3, -11.1); overhead(m, d, [('detector', .25, -9.6), ('speaker', -.3, -11.6), ('speaker', .0, -8.2)])
    with m.push((1.43, d.y + 1.42, -8.70), ('y', -np.pi / 2)): breakers(m, .34, .44, 'LOBBY', .55)
    [along(m, d, x, (-12.72, -11.32)) for x in (-.66, .66)]; over(m, d, ((.62, -10.0), (.62, -8.0)))
    nightlights(m, d, [(-1.75, -11.1), (.45, -7.95)]); band(m, d, -.63, .63, -12.85, -10.9, 0x3d3a33); seams_(m, d, -.63, .63, (-11.9, -9.9), 0x54574c)
    aged(m, d, 7); return m

def wardroom(m, d):
    tiles(m, d, -5.4, -.74, -15.2, -11.08, 0x948c78, 'sheet'); m.box(3.5, .008, 2.94, 0x1c2f4e, 'cloth', r=.003, at=(-2.9, d.y + .0052, -13.235)); [m.box(*q, 0x6a5a34, 'cloth', r=.0006, at=(x, d.y + .0098, z)) for q, x, z in (((3.34, .002, .03), -2.9, -14.62), ((3.34, .002, .03), -2.9, -11.85), ((.03, .002, 2.74), -4.56, -13.235), ((.03, .002, 2.74), -1.24, -13.235))] # a carpet with a border
    with m.part('wardroom'), face(m, d, 'wardroom', 'Z'):
        w, h, l = 2.5, .76, 1.0; m.box(w - .06, .03, l - .06, 0x17464e, 'wood', r=.01, at=(0, h - .02, 0)); [m.turned([[.16, 0], [.16, .014], [.05, .04], [.045, .06], [.045, .68], [.12, .71], [.12, .72]], K['trim'], 'steel', 20, at=(q, 0, 0)) for q in (-.75, .75)]
        u, v = np.meshgrid(np.linspace(-1, 1, 41), np.linspace(-1, 1, 23)); ov = lambda q: np.clip((abs(q) - .86) / .14, 0, 1); drop = np.maximum(ov(u), ov(v)); X = np.sign(u) * np.minimum(abs(u) / .86, 1) * w / 2 + np.sign(u) * ov(u) * .012; Z = np.sign(v) * np.minimum(abs(v) / .86, 1) * l / 2 + np.sign(v) * ov(v) * .012; fold = .012 * np.sin(u * 38) * ov(v) ; fold2 = .012 * np.sin(v * 24) * ov(u); sheetlike(m, np.stack([X + np.sign(u) * fold2, h - .17 * drop + .001, -(Z + np.sign(v) * fold)], -1), 0x16404e, 'cloth')
        for s in (-1, 1):
            for k in range(3):
                x = -.80 + k * .80
                with m.push((x, h + .002, s * .33), ('y', 0 if s > 0 else np.pi)): it(m, 'plate', 'sinks', lambda: (plate(m, .13, 0xb9bab4), m.turned([[.126, .0251], [.108, .0205]], 0x1f3f78, 'gloss', 24))); cutlery(m, .17, .0); cutlery(m, -.20, .0); m.push((.15, 0, -.16)); cup(m, 0xa7b6bb, .10); m.pop()
                with m.push((x, 0, s * (l / 2 + .20)), ('y', (0 if s > 0 else np.pi) + m.rnd.uniform(-.08, .08))): chair(m)
        with m.push((0, h + .002, 0)): m.turned([[0, 0], [.06, 0], [.075, .03], [.07, .07], [.085, .09], [.08, .09], [.062, .06], [0, .03]], 0xb9bab4, 'gloss', 20); [m.soft(.075, .07, .075, c, 'gloss', 2.1, 6, at=(.035 * np.cos(a), .075, .035 * np.sin(a))) for a, c in ((0, 0x8a1e16), (2.1, 0x7a8a2a), (4.2, 0xb0701c))]; m.push((.24, 0, .02)); saltpepper(m); m.pop()
    with m.part('wardroom.side'), face(m, d, 'wardroom.side', 'z'):
        w, h, l = m.w, m.h, m.l; n = 6; m.box(w, h - .03, l - .02, TEAK, 'wood', r=.005, at=(0, h / 2 - .015, -.01)); m.box(w + .01, .03, l, INOX, 'steel', r=.006, at=(0, h - .015, 0)); m.box(w, .07, .012, KICK, 'rubber', r=.003, at=(0, .035, l / 2 - .014))
        for k in range(n): x = -w / 2 + (k + .5) * w / n; m.box(w / n - .03, .52, .014, TEAK, 'wood', r=.004, at=(x, .36, l / 2 - .008)); latch(m, x + w / n * .32, .5, l / 2 - .001); m.box(w / n - .03, .20, .014, TEAK, 'wood', r=.004, at=(x, .77, l / 2 - .008)); pull(m, x, .79, l / 2, .12); m.box(.012, h - .06, .006, K['trim'], 'steel', r=.002, at=(-w / 2 + k * w / n + .006, h / 2, l / 2 - .008))
        with m.push((-1.05, h, -.02)): m.turned([[0, 0], [.10, 0], [.11, .03], [.11, .36], [.09, .40], [.03, .42], [.03, .45], [0, .45]], INOX, 'polished', 24); m.pipe([[0, .07, .11], [0, .07, .16], [0, .04, .17]], .010, K['dark'], 'plastic', 8, bend=.02); m.word('COFFEE', .024, at=(0, .25, .1115), ink=INK_)
        for k in range(8): m.push((-.78 + (k % 4) * .10, h, -.06 + .10 * (k // 4))); mug(m, 0xb0b2ac); m.pop()
        with m.push((.15, h, 0)): [m.push((0, q * .0085, 0)) and (plate(m, .13, 0xb4b6b0), m.pop()) for q in range(9)]
        with m.push((.85, h, 0)): m.box(.52, .30, .36, 0x1c1f21, 'plastic', r=.01, at=(0, .152, 0)); m.box(.36, .22, .004, 0x0a0c0d, 'gloss', r=.002, at=(-.06, .155, .181)); m.word('2:30', .03, at=(.19, .25, .1815), ink=0x7fe0b0)
    with m.part('wardroom.lockers'), face(m, d, 'wardroom.lockers', 'X'):
        w, h, l = m.w, m.h, m.l; n = 6; m.box(w, h, l - .02, TEAK, 'wood', r=.005, at=(0, h / 2, -.01)); m.box(w, .02, l + .02, K['trim'], 'steel', r=.004, at=(0, h + .008, 0))
        for k in range(n):
            x = -w / 2 + (k + .5) * w / n
            for y, hh in ((.33, .52), (.89, .52)): m.box(w / n - .03, hh, .014, TEAK, 'wood', r=.004, at=(x, y, l / 2 - .006)); latch(m, x + w / n * .34, y + .12, l / 2 + .001)
            m.box(.014, h, .008, K['trim'], 'steel', r=.002, at=(x - w / n / 2 + .007, h / 2, l / 2 - .007))
        for k in range(22): m.box(.034, .2, .14, [0x1f3350, 0x5a1f22, 0x234a36, 0x6b5a3a][int(m.rnd.integers(4))], 'plastic', r=.003, at=(-1.2 + k * .042, h + .12, -.02))
        with m.push((.6, h + .018, 0), ('y', .25)): m.turned([[.08, 0], [.08, .03], [.02, .05], [.02, .07]], TEAK, 'wood', 18); m.turned([[.0, .07], [.05, .09], [.065, .16], [.05, .26], [.02, .28], [0, .28]], K['brass'], 'polished', 20)
    clad(m, d, -1, -15.17, -11.1, 1.24, 2.02, TEAK)
    for z, k in ((-14.55, 'g'), (-13.35, 'c'), (-12.35, 'g'), (-11.5, 's')):
        with athull(m, d, -1, z, 1.64, .313): gallery(m, 3, 2, .23, .165) if k == 'g' else crest(m, .15, 0x5a1f22) if k == 'c' else socket(m, .4)
    with m.push((-4.45, d.y + 1.50, -11.08), ('y', np.pi)): soundphone(m, 'WARDROOM', .6)
    with m.push((-.745, d.y + 1.25, -11.98), ('y', -np.pi / 2)): switch(m, .9)
    overhead(m, d, [('manifold', -3.55, -12.35), ('manifold', -1.35, -14.3), ('speaker', -2.2, -12.0), ('detector', -3.55, -14.3), ('junction', -1.5, -12.25, ((.55, 0), (-.5, 0))), ('sprinkler', -2.6, -14.4), ('sprinkler', -4.1, -12.2)]); harness(m, d, -4.4, -.95, -13.18, 4)
    with m.push((-2.35, d.y + 1.42, -15.225)): telly(m, 'wardroom', 1.10, .64)
    with m.push((-3.75, d.y + 1.45, -15.225)): frame(m, .62, .44, 'boat')
    with m.push((-1.35, d.y + 1.5, -15.225)): notice(m, .5, .6, 'OFFICERS', 3)
    for x, k in ((-3.9, 'port'), (-3.35, 'chart'), (-2.8, 'port')):
        with m.push((x, d.y + 1.55, -11.08), ('y', np.pi)): frame(m, .34, .26, k)
    with m.push((-2.15, d.y + 1.72, -11.08), ('y', np.pi)): clock(m)
    with m.push((-.745, d.y + 1.45, -12.4), ('y', -np.pi / 2)): phone(m)
    with m.push((-.745, d.y + 1.5, -13.6), ('y', -np.pi / 2)): frame(m, .80, .42, 'boat')
    leaf(m, -.755, d.y, -11.16, .68, np.pi, '', T_); sign(m, d, -.688, 1.62, -12.25, 'X', 'WARDROOM', h=.04)
def sickbay(m, d):
    tiles(m, d, .75, 5.4, -15.2, -12.69, 0x80958c, 'sheet')
    with m.part('sick.bench'), face(m, d, 'sick.bench', 'Z'):
        w, h, l = m.w, m.h, m.l; topsink(m, w, l, h, [(-1.1, .03, .42, .34, .2)]); tap(m, -1.1, h, -l / 2 + .06, .24, .2)
        with m.push((-1.1, 0, 0)): steelbody(m, .86, h - .22, l, 2, col=0xa3aaa6); m.box(.86, .215, .012, 0xa3aaa6, 'steel', r=.003, at=(0, h - .115, l / 2 - .020)); [m.box(.012, .215, l - .04, 0xa3aaa6, 'steel', r=.003, at=(q * .424, h - .115, -.01)) for q in (-1, 1)]
        for k in range(3):
            with m.push((-.28 + k * .72, 0, 0)): drawers(m, .70, h - .012, l, 4, .10, 0xa3aaa6, 'paint')
        m.box(w, .55, .36, 0xa3aaa6, r=.006, at=(0, h + .80, -l / 2 + .12)); [(m.box(w / 6 - .02, .51, .012, 0xa3aaa6, r=.004, at=(-w / 2 + (k + .5) * w / 6, h + .80, -l / 2 + .306)), latch(m, -w / 2 + (k + .5) * w / 6 + .18, h + .62, -l / 2 + .312)) for k in range(6)]; m.word('CONTROLLED MEDICINES', .022, at=(w / 2 - w / 12, h + .95, -l / 2 + .3125), ink=0x9a1f18); m.word('DRESSINGS', .024, at=(-w / 12, h + .95, -l / 2 + .3125), ink=INK_); m.word('INSTRUMENTS', .024, at=(w / 12, h + .95, -l / 2 + .3125), ink=INK_)
        m.push((.2, h + .505, -l / 2 + .2)); m.box(1.2, .035, .09, K['trim'], 'steel', r=.006, at=(0, .01, 0)); m.push((0, -.009, 0), ('x', np.pi / 2)); m.lamp('white', 1.1, .06, .6); m.pop(); m.pop()
        with m.push((-.3, h + .0015, -.02)), loose(m, 'aidcase', 'floats'): m.box(.34, .12, .22, 0x9a221a, 'plastic', r=.012, at=(0, .06, 0)); m.box(.10, .03, .002, K['white'], 'plastic', r=.001, at=(0, .07, .111)); m.box(.03, .10, .002, K['white'], 'plastic', r=.001, at=(0, .07, .1112)); m.pipe([[-.07, .12, 0], [-.07, .15, 0], [.07, .15, 0], [.07, .12, 0]], .007, K['dark'], 'plastic', 6, bend=.02)
        for k, (q, t) in enumerate(((.06, 'SWABS'), (.18, 'TAPE'), (.30, 'GLOVES'))): m.turned([[0, 0], [.045, 0], [.045, .13], [.038, .14], [0, .145]], [0xb4bab8, 0xa9b6ba, 0x8fa6b0][k], 'gloss', 16, at=(q, h, -.1)); m.word(t, .016, at=(q, h + .07, -.0535), ink=INK_)
        with m.push((.72, h, -.02), ('y', .12)): m.box(.36, .25, .16, 0xb0b5b2, 'plastic', r=.014, at=(0, .125, 0)); m.screen('sick.monitor', .24, .16, at=(-.03, .135, .0812)); [m.box(.022, .018, .008, K['grey'], 'plastic', r=.003, at=(.135, .18 - q * .032, .082)) for q in range(4)]; m.pipe([[.1, .03, .08], [.2, .01, .12], [.3, .01, .05], [.42, .01, .13]], .004, K['cable'], 'rubber', 5, bend=.05)
        with m.push((1.25, h, 0)): m.box(.34, .004, .22, INOX, 'polished', r=.002, at=(0, .003, 0)); [m.box(.008, .004, .15, K['steel'], 'polished', r=.001, at=(-.11 + q * .035, .008, 0)) for q in range(6)]
        for q, z in ((.44, .10), (.51, .13), (.47, .18)): it(m, 'bandage', 'soaks', lambda: m.turned([[0, 0], [.027, 0], [.027, .048], [.008, .048], [.008, .044], [0, .044]], 0xb9b6a8, 'cloth', 14, at=(q, h, z)))
        with m.push((1.0, h, .12)): mug(m, 0xb0b2ac)
    m.grid((.76, d.y + .95, -15.222), (4.1, 0, 0), (0, 1.40, 0), PALEW, 'paint'); m.grid((.72, d.y, -15.190), (4.1, 0, 0), (0, .96, 0), PALEW, 'paint')
    with m.part('sick'), face(m, d, 'sick', 'z'):
        w, h, l = m.w, m.h, m.l; m.box(w - .1, .50, l - .12, 0xa3aaa6, r=.008, at=(0, .37, 0)); m.box(w - .2, .12, l - .2, KICK, 'rubber', r=.004, at=(0, .06, 0)); [m.box(w / 4 - .06, .40, .012, 0xa3aaa6, r=.004, at=(-w / 2 + .05 + (k + .5) * (w - .1) / 4, .38, l / 2 - .056)) or pull(m, -w / 2 + .05 + (k + .5) * (w - .1) / 4, .50, l / 2 - .05) for k in range(4)]
        m.box(w - .02, .05, l - .02, K['trim'], 'steel', r=.01, at=(0, .655, 0)); m.soft(w * .70, .11, l - .05, 0x274a5a, 'vinyl', 7, 8, at=(-w * .14, .73, 0)); 
        with m.push((w * .215, .69, 0), ('z', .42)): m.soft(w * .30, .11, l - .05, 0x274a5a, 'vinyl', 7, 8, at=(w * .14, .03, 0))
        m.box(w * .66, .003, .46, 0xb7bab6, 'cloth', r=.001, at=(-w * .14, .788, 0)); [m.pipe([[-.8 + 0 * s, .66, s * (l / 2 - .01)], [-.8, .90, s * (l / 2 - .01)], [-.1, .90, s * (l / 2 - .01)], [-.1, .66, s * (l / 2 - .01)]], .011, K['steel'], 'polished', 8, bend=.05) for s in (-1,)]
        m.box(w - .04, .05, l - .04, CREAM, r=.01, at=(0, 1.52, 0)); m.soft(w - .08, .09, l - .08, SHEET, 'cloth', 9, 6, at=(0, 1.59, 0)); blanket(m, w - .08, l - .09, 1.635, 0x5b6470, .012); pillow(m, w / 2 - .26, 1.625, 0, .1); m.pipe([[-w / 2 + .1, 1.55, l / 2 - .02], [-w / 2 + .1, 1.80, l / 2 - .02], [.1, 1.80, l / 2 - .02], [.1, 1.55, l / 2 - .02]], .010, K['steel'], 'steel', 8, bend=.04)
        for s in (-1, 1): m.box(.04, .9, .05, K['trim'], 'steel', r=.005, at=(s * (w / 2 - .03), 1.10, -l / 2 + .04)); m.pipe([[s * (w / 2 - .03), .95, -l / 2 + .06], [s * (w / 2 - .03), 1.5, l / 2 - .08]], .008, K['steel'], 'steel', 7)
        with m.push((.1, 1.44, .0)): m.turned([[.11, -.035], [.12, -.02], [.12, .0], [.05, .02], [0, .02]], K['white'], 'gloss', 24); m.push((0, -.030, 0), ('x', np.pi / 2)); m.lamp('white', .15, .15, 1.6); m.pop(); m.pipe([[0, .02, 0], [0, .05, -.15], [0, .06, -.34]], .012, K['trim'], 'steel', 8, bend=.03)
    with m.part('sick.desk'), face(m, d, 'sick.desk', 'z'):
        w, h, l = m.w, m.h, m.l; m.box(w, .03, l, INOX, 'steel', r=.005, at=(0, h - .015, 0)); m.push((w / 2 - .19, 0, 0)); drawers(m, .36, h - .03, l - .03, 4, .06, 0xa3aaa6, 'paint'); m.pop(); m.box(.02, h - .03, l - .03, 0xa3aaa6, r=.004, at=(-w / 2 + .012, (h - .03) / 2, 0))
        with m.push((-.12, h, -.04)): laptop(m, 'sick.desk')
        with m.push((.26, h, .05), ('y', -.2)), loose(m, 'clipboard', 'soaks'): m.merge(one(clipboard))
        m.box(w, .03, .2, 0xa3aaa6, r=.004, at=(0, h + .62, -l / 2 + .07)); [m.push((-.40 + k * .062, h + .635, -l / 2 + .09)) and (binder(m, [K['blue'], K['red'], K['white'], K['green']][k % 4]), m.pop()) for k in range(9)]
    with m.push((1.45, d.y, -13.62)): m.turned([[.19, 0], [.19, .02], [.03, .05], [.03, .44]], K['trim'], 'steel', 20); m.soft(.36, .09, .36, 0x15181b, 'vinyl', 2.3, 8, at=(0, .49, 0))
    with m.part('sick.gas'), face(m, d, 'sick.gas', 'x'):
        for k in range(3): m.turned([[0, 0], [.085, 0], [.10, .02], [.10, .80], [.07, .88], [.03, .90], [.03, .97], [0, .97]], 0x2b5a3a, 'gloss', 20, at=(-.25 + k * .25, 0, 0)); m.push((-.25 + k * .25, .5, .101)); m.word('OXYGEN', .03, ink=0xe8e4d8); m.pop()
        for y in (.3, .72): m.box(.82, .05, .012, K['trim'], 'steel', r=.003, at=(0, y, .106))
    with m.push((.755, d.y + 1.55, -13.15), ('y', np.pi / 2)): frame(m, .36, .5, 'text')
    clad(m, d, 1, -15.18, -12.72, .10, 2.02, 0xa3aaa6, 'paint', .82)
    with athull(m, d, 1, -14.42, 1.30, .313): socket(m, .7)
    with athull(m, d, 1, -13.35, 1.55, .313): m.box(.20, .15, .07, 0x8fa3a8, 'plastic', r=.01, at=(0, 0, .035)); m.push((0, .01, .071), ('x', np.pi / 2)); m.turned([[.055, 0], [.055, .01], [0, .012]], K['white'], 'plastic', 22); m.pop(); m.box(.004, .045, .001, 0x8a1f18, 'plastic', r=0, at=(.008, .03, .0845)); t = np.linspace(0, 1, 30); m.pipe(np.stack([.06 + .05 * t + .01 * np.cos(t * 50), -.08 - .26 * np.sin(t * 2.6), .035 + .01 * np.sin(t * 50)], -1), .004, LEAD, 'rubber', 5, step=.5); m.soft(.13, .10, .05, 0x2b3a58, 'cloth', 4, 6, at=(-.03, -.17, .05)) # for the blood pressure
    with m.push((3.2, d.y + 1.62, -12.6845), ('y', np.pi)): sheet_(m, .36, .50, 0xb4bab8, 'CASUALTY CARE')
    overhead(m, d, [('manifold', 2.2, -13.2), ('detector', 1.5, -14.6), ('junction', 2.3, -14.55, ((.6, 0), (-.5, 0)))]); harness(m, d, 1.1, 4.5, -13.68, 3)
    leaf(m, .765, d.y, -13.57, .68, 0., '', P_); sign(m, d, .688, 1.62, -14.62, 'x', 'SICK BAY', h=.04, col=0x8a1f18)
CAB = [-12.66, -11.07, -9.48, -7.88] # as CABINS in src/dev/boats/living.js
def cabin(m, d, i, z):
    """A cabin for three officers; z: its forward wall"""
    tiles(m, d, .75, 5.4, z + .02, z + 1.57, [0x46546a, 0x4a5a52, 0x5a4a46][i], 'cloth')
    with m.part(f'cabins.{i}.wardrobe'), face(m, d, f'cabins.{i}.wardrobe', 'Z'):
        w, h, l = m.w, m.h, m.l; m.box(w, h, l - .02, TEAK, 'wood', r=.005, at=(0, h / 2, -.01)); [(m.box(w / 3 - .016, h - .48, .014, TEAK, 'wood', r=.004, at=(-w / 2 + (k + .5) * w / 3, h / 2 + .20, l / 2 - .006)), m.box(w / 3 - .016, .34, .014, TEAK, 'wood', r=.004, at=(-w / 2 + (k + .5) * w / 3, .25, l / 2 - .006)), latch(m, -w / 2 + (k + .84) * w / 3, 1.15, l / 2 + .001), latch(m, -w / 2 + (k + .84) * w / 3, .33, l / 2 + .001), m.box(.09, .022, .002, K['paper'], 'plastic', r=.0005, at=(-w / 2 + (k + .5) * w / 3, 1.72, l / 2 + .002))) for k in range(3)]; [m.box(.014, h, .008, K['trim'], 'steel', r=.002, at=(-w / 2 + k * w / 3 + (.007 if k == 0 else -.007 if k == 3 else 0), h / 2, l / 2 - .004)) for k in range(4)]
    berth(m, d, f'bunk.officers.{i}', 'Z', pans=TEAK, cloth=[0x5a2a2c, 0x2c4a40, 0x284a7c][i], state=[['open', 'half', 'shut'], ['half', 'open', 'half'], ['shut', 'half', 'open']][i])
    with m.part(f'cabins.{i}.desk'), face(m, d, f'cabins.{i}.desk', 'Z'):
        w, h, l = m.w, m.h, m.l; m.box(w, .03, l, TEAK, 'wood', r=.005, at=(0, h - .015, 0)); m.box(w + .002, .02, .006, K['trim'], 'steel', r=.002, at=(0, h - .015, l / 2)); m.push((-w / 2 + .19, 0, 0)); drawers(m, .36, h - .03, l - .02, 4, .05, TEAK, 'wood'); m.pop(); m.box(.02, h - .03, l - .02, TEAK, 'wood', r=.004, at=(w / 2 - .012, (h - .03) / 2, 0))
        with m.push((.10, h, -.04), ('y', .1)): laptop(m, f'cabins.{i}')
        with m.push((-.38, h, -.12)): desklamp(m)
        with m.push((-.30, h, .10), ('y', .4)): book(m, .15, .21, .03, [0x5a1f22, 0x234a36, 0x1f3350][i]); m.push((.01, .03, 0), ('y', .2)); book(m, .14, .2, .022, 0x6b5a3a); m.pop()
        m.box(w, .025, .2, TEAK, 'wood', r=.004, at=(0, h + .55, -l / 2 + .1)); m.pipe([[-w / 2, h + .61, -l / 2 + .19], [w / 2, h + .61, -l / 2 + .19]], .005, K['trim'], 'steel', 6); [m.pipe([[q, h + .555, -l / 2 + .19], [q, h + .61, -l / 2 + .19]], .005, K['trim'], 'steel', 6) for q in (-w / 2 + .004, 0, w / 2 - .004)]; [m.box(.034, .17 + .02 * (k % 3), .13, [0x1f3350, 0x5a1f22, 0x234a36, 0x6b5a3a, 0x202326][int(m.rnd.integers(5))], 'plastic', r=.003, at=(-.5 + k * .041, h + .65 + .01 * (k % 3), -l / 2 + .09)) for k in range(14)]
        with m.push((.32, h + .565, -l / 2 + .1), ('y', -.2)): frame(m, .11, .15, 'port')
    with m.push((4.25, d.y, z + .66), ('y', .12)): chair(m, [0x4a2a20, 0x1f4a63, 0x2b3a30][i])
    with m.part(f'cabins.{i}.basin'), face(m, d, f'cabins.{i}.basin', 'x'): basins(m, m.w, m.h, m.l, 1, deep=.12); washlight(m, .3, 1.86, -m.l / 2 + .06, .5)
    wb = CAB[i + 1] - .0205
    with m.push((2.9, d.y + 1.62, wb), ('y', np.pi)): hooks(m, .8, 5); m.push((-.28, .0, 0)); coverall(m, NAVY, 1.0); m.pop(); m.push((.13, 0, 0)); coverall(m, [0x6a5a3c, NAVY, 0x202a22][i], .9); m.pop(); towel(m, .33, -.02, .05, .2, .6, 0x8fa0a8)
    with m.push((3.75, d.y + 1.5, wb), ('y', np.pi)): frame(m, .40, .30, ['chart', 'boat', 'port'][i])
    with m.push((4.0, d.y, z + 1.44), ('y', 2.9)): shoes(m)
    with athull(m, d, 1, z + .30, 1.24, .335): socket(m, .7)
    with m.push((.755, d.y + 1.52, z + .30 + .48), ('y', np.pi / 2)): switch(m, .55)
    with m.push((1.95, d.y + 1.62, wb), ('y', np.pi)): gallery(m, 2, 2, .15, .11) if i else crest(m, .12)
    with m.push((3.28, d.y + 1.66, wb), ('y', np.pi)): soundphone(m, f'CABIN {i + 1}', .5)
    overhead(m, d, [('manifold', 3.35, z + .9), ('detector', 2.9, z + 1.2)])
    with m.push((2.35, d.y, z + 1.44), ('y', .1)): shoes(m)
    leaf(m, .765, d.y, z + 1.53, .66, 0., '', T_); sign(m, d, .688, 1.62, z + .55, 'x', f'OFFICERS {i + 1}', h=.03)
    for x in (1.5, 3.9):
        with m.push((x, d.y + 2.13, z + 1.16), ('y', np.pi / 2)): light(m, .7, .2, power=1.35)
def officers_wash(m, d):
    tiles(m, d, -5.4, -2.42, -11.03, -7.85, 0x66757a, 'epoxy'); drain(m, -3.15, d.y, -9.6); walls(m, d, 'wash', P_, P_, sides=dict(a=(P_, W_)))
    with m.part('wc.officers.basins'), face(m, d, 'wc.officers.basins', 'X'): basins(m, m.w, m.h, m.l, 2)
    with m.push((-5.02, d.y, -10.48), ('y', np.pi / 2)): washlight(m, .7, 1.94, .06, .5)
    with m.part('wc.officers'), face(m, d, 'wc.officers', 'X'): chase(m, *WC2, -.42); toilet(m, back=.42, span=WC2); handrail(m, [WC2[1], .84, -.02], [WC2[1], .84, .36], (-1, 0, 0), .048, .0125); m.pts[-1]['kind'] = 'grip'
    with m.push((-4.1, d.y + .75, -9.02), ('y', np.pi)): roll(m)
    with m.part('wc.officers.shower'), m.push((-4.50, d.y, -8.415), ('y', np.pi / 2)): shower(m, 1.05, 2, .80, side_=-1)
    for z, t in ((-9.90, .0), (-8.97, .0)): leaf(m, -3.17, d.y + .12, z, .74, -np.pi / 2 if z > -9 else np.pi + .1, '', (CREAM, 'paint'), 1.7, louvre=False) if z < -9 else None
    with m.push((-3.6, d.y + 1.6, -7.8505), ('y', np.pi)): hooks(m, .5, 4); towel(m, -.17, -.005, .034, .28, .62, 0x8fa0a8); towel(m, .15, -.005, .034, .26, .58)
    with m.push((-4.0, d.y + 1.6, -11.0345)): hooks(m, .5, 4); towel(m, .1, -.005, .034, .3, .6, 0x5a2a2c)
    sign(m, d, -2.368, 1.62, -9.72, 'X', 'OFFICERS WASHROOM', h=.026); m.push((-3.0, d.y, -8.05)); bin_(m, .26, .45); m.pop()
    lamps(m, d, [(-3.1, -10.45), (-3.0, -8.7)], .6, .22, .95); lamps(m, d, [(-4.1, -9.45), (-4.2, -8.4)], .4, .16, 1.1, red=False)
def room_cabins(boat):
    m, d = start(boat, 2, -15.25, -7.6, (-4.6, 4.6), (0, -12.2), 23, .0); m.air = [[-4.8, d.y, -15.2], [4.8, d.y + 2.4, d.z1]]; m.eye = [0, d.y + 1.5, -11.6]
    lining(m, d); ribs(m, d, bolts=False); deck(m, d, PASS, 'sheet', mats=[(0, -8.02, 1.1, .6)], plates=[(0, -13.0, .7, .9)]); roof(m, d, girders=(-2.3, 2.3)); crosswall(m, d, -15.25, ['mess-cabins'], W_, W_, 1, 4.9, 'fw'); bulkhead(m, d, 1, doors=['command-silos']); ladder(m, d)
    walls(m, d, 'wardroom', T_, W_, sides=dict(a=(T_, W_), b=(T_, W_))); walls(m, d, 'cabins', P_, P_, sides=dict(a=(W_, P_), b=(P_, T_), c=(T_, T_), d=(T_, T_), e=(T_, P_)))
    wardroom(m, d); sickbay(m, d); officers_wash(m, d)
    for i, z in enumerate((-12.66, -11.07, -9.48)): cabin(m, d, i, z)
    ladderrail(m, d, [(-.85, -9.62), (-1.74, -9.62), (-1.74, -8.58), (-.85, -8.58)])
    y = d.top - .28; pipes(m, d, [(-.52, y + .05, .034, 'CHILL WATER', (-8.3,)), (-.42, y + .05, .020, 'HP AIR', ()), (.52, y + .05, .034, 'FIRE MAIN', (-12.3,)), (.42, y + .05, .02, 'FRESH WATER', ())]); duct(m, d, -3.1, d.top - .15, .34, .20, outlets=(-13.2, -10.4)); duct(m, d, 2.6, d.top - .15, .30, .20, outlets=(-13.9, -11.5, -9.9, -8.3))
    overhead(m, d, [('manifold', 0, -13.3), ('speaker', -.22, -10.9), ('detector', .2, -12.4), ('sprinkler', .2, -10.2)])
    with m.push((-.6945, d.y + 1.42, -12.35), ('y', np.pi / 2)): papers(m, 1)
    lamps(m, d, [(0, -14.4), (0, -11.9), (0, -9.0)], 1.0, .26, .8, 2.15); lamps(m, d, [(-2.2, -13.25), (-3.7, -13.25)], 1.12, .28, .9, 2.15); lamps(m, d, [(1.7, -13.9), (3.5, -14.05)], 1.0, .28, .65, 2.15)
    lanterns(m, d, [(1.32, 1.85, -7.84, np.pi), (-1.9, 1.9, -11.0, 0)])
    with on(m, d.z1, -1, -.80, .1, d.y, .2): fireext(m)
    with on(m, d.z1, -1, -1.9, 1.6, d.y, .11): mask(m)
    with m.part('plan.cabins'): youarehere(m, 'cabins', (-.69, d.y + 1.55, -14.1), np.pi / 2)
    with m.push((.69, d.y + .95, -12.95), ('y', -np.pi / 2)): hose(m)
    along(m, d, -.69, (-15.05, -12.12)); along(m, d, .70, (-15.05, -14.52), (-12.66, -12.02), (-11.02, -10.42), (-9.43, -8.84)); over(m, d, ((-1.05, -11.80), (-4.3, -11.80)), ((1.3, -14.0), (4.3, -14.0)))
    nightlights(m, d, [(3.9, -9.7), (-4.3, -13.5), (1.7, -11.3), (-4.3, -8.4), (1.7, -8.1)]); band(m, d, -.66, .66, -15.2, -11.9, 0x3d3a33); seams_(m, d, -.66, .66, (-13.7, -12.0, -10.1, -9.2), 0x54574c)
    air(m, 0, d.top - .28, -13.2); air(m, 0, d.top - .28, -10.3); aged(m, d, 7); return m

# ---- mess and galley
def packed(m, i):
    for t, f, x, z, a, *c in ((0, cereal, .70, .0, 1.5, 0xa8501c, 0x274a66), (0, milk, .70, .165, .1), (2, biscuits, -.66, .02, 1.2), (3, milk, -.70, -.02, .2, 0x2e5a34), (5, cereal, -.70, -.03, 1.62, 0x2e5a3e, 0xb98a14), (5, milk, -.70, .13, .1), (6, biscuits, .715, -.02, 1.62, 0x274a66), (7, milk, .71, .03, .5)): # food in its packaging at the ends of the tables, where nobody's plate is
        if t == i: m.push((x, .76, z), ('y', a)); f(m, *c); m.pop()
def drinks(m, w, h, l):
    """Coffee, juice, milk, bread and cereal along one counter"""
    topsink(m, w, l, h, [(w * .36, .03, .34, .30, .16)]); steelbody(m, w, h - .175, l, 6); [m.box(w - .012, .135, .014, INOX, 'steel', r=.004, at=(0, h - .112, l / 2 - .014)), *[m.box(.012, .135, l - .03, INOX, 'steel', r=.004, at=(s * (w / 2 - .012), h - .112, 0)) for s in (-1, 1)]]; tap(m, w * .36, h, -l / 2 + .06, .22, .16)
    for k, t in enumerate(('COFFEE', 'DECAF', 'HOT WATER')):
        with m.push((-w / 2 + .24 + k * .29, h, -.06)):
            m.turned([[0, 0], [.10, 0], [.115, .02], [.115, .04], [.105, .05], [.105, .40], [.11, .41], [.09, .44], [.03, .46], [.03, .485], [0, .49]], INOX, 'polished', 26); m.pipe([[0, .10, .10], [0, .10, .16], [0, .075, .17]], .011, K['dark'], 'plastic', 8, bend=.02); m.box(.012, .05, .012, K['dark'], 'plastic', r=.003, at=(0, .13, .155)); m.word(t, .020, at=(0, .30, .1065), ink=INK_); m.pipe([[.085, .08, .07], [.095, .08, .085], [.095, .36, .085], [.085, .36, .07]], .005, 0x8fa6b0, 'gloss', 6)
            m.box(.20, .02, .13, K['dark'], 'grille', r=.003, at=(0, .01, .19))
    with m.push((-w / 2 + 1.16, h, -.08)): # juice: two clear tanks on a steel body
        m.box(.46, .34, .34, INOX, 'steel', r=.012, at=(0, .17, 0)); m.box(.44, .05, .16, K['dark'], 'grille', r=.006, at=(0, .025, .18))
        for s, c, t in ((-1, 0xc8741c, 'ORANGE'), (1, 0x8a1f38, 'BERRY')): m.soft(.20, .24, .26, c, 'gloss', 5, 8, at=(s * .11, .47, 0)); m.box(.21, .03, .28, K['dark'], 'plastic', r=.006, at=(s * .11, .60, 0)); m.pipe([[s * .11, .25, .17], [s * .11, .25, .21], [s * .11, .20, .22]], .011, K['dark'], 'plastic', 7, bend=.02); m.word(t, .020, at=(s * .11, .30, .1715), ink=INK_)
    with m.push((-w / 2 + 1.72, h, -.08)): # milk
        m.box(.42, .62, .40, INOX, 'steel', r=.012, at=(0, .33, 0)); m.box(.36, .32, .012, INOX, 'steel', r=.004, at=(0, .44, .203)); m.word('MILK', .05, at=(0, .46, .2105), ink=0x274a86); pull(m, .0, .32, .208, .16); m.pipe([[0, .22, .20], [0, .22, .24], [0, .13, .24]], .009, K['white'], 'plastic', 7, bend=.02); m.box(.34, .02, .12, K['dark'], 'grille', r=.003, at=(0, .02, .24))
    with m.push((-w / 2 + 2.22, h, -.06)): # a toaster with four slots, bread beside it
        m.box(.36, .20, .24, INOX, 'steel', r=.03, at=(0, .11, 0)); [m.box(.13, .004, .024, 0x101112, 'plastic', r=.001, at=(q, .2105, z)) for q in (-.085, .085) for z in (-.045, .045)]; [m.box(.04, .014, .03, K['dark'], 'plastic', r=.004, at=(q, .15, .13)) for q in (-.085, .085)]
        it(m, 'bread', 'soaks', lambda: [m.soft(.11, .11, .10, 0xa8743a, 'rubber', 3, 6, at=(.30, .06, -.10 + k * .07)) for k in range(4)])
    for k in range(3): m.turned([[0, 0], [.055, 0], [.055, .22], [.058, .225], [.058, .25], [0, .252]], [0xb08a3a, 0x7a4a22, 0xa85a2a][k], 'gloss', 16, at=(w / 2 - .30 + k * .12, h, -.20)) if k < 2 else None
    m.box(w - .9, .02, .24, INOX, 'steel', r=.004, at=(-.3, h + .78, -l / 2 + .12)); m.pipe([[-w / 2 + .15, h + .86, -l / 2 + .23], [w / 2 - .75, h + .86, -l / 2 + .23]], .005, K['steel'], 'steel', 6); [m.pipe([[q, h + .785, -l / 2 + .23], [q, h + .86, -l / 2 + .23]], .004, K['steel'], 'steel', 5) for q in np.linspace(-w / 2 + .15, w / 2 - .75, 4)]
    for x, c in ((.800, (0xb98a14, 0x8a1a12)), (.868, (0x7a2c24, 0xc9c4b0))): m.push((x, h + .79, -l / 2 + .12), ('y', np.pi / 2)); cereal(m, *c); m.pop()
    for k in range(20):
        with m.push((-w / 2 + .24 + k * .112, h + .79, -l / 2 + .12 + .0), ('y', m.rnd.uniform(0, 6))): mug(m, int(m.rnd.choice([0xb0b2ac, 0xb0b2ac, 0x1f3350])))
def serving(m, w, h, l):
    """The counter with hot wells: the crew stands at +z with a tray on the rail, the cook behind it"""
    well = [(-w / 2 + .33 + k * .47, -.02, .40, .52, .05) for k in range(5)]; topsink(m, w, l, h, well, back=0); steelbody(m, w, h - .058, l - .30, 5); [m.box(*q, INOX, 'steel', r=.003, at=(x, h - .032, z)) for q, x, z in (((w - .01, .06, .012), 0, (l - .33) / 2 - .012), ((w - .01, .06, .012), 0, -(l - .33) / 2 + .0), ((.012, .06, l - .34), w / 2 - .012, -.01), ((.012, .06, l - .34), -w / 2 + .012, -.01))]
    FOODS = [[0x6e4020, 0x85532a, 0x94622f, 0x5c3218], [0xa89c7c, 0xb3a88a, 0xa39470], [0x3f5a26, 0x4d6a2c, 0x365020, 0x8a6a34], [0x6a2414, 0x7c301a, 0x541c10, 0x5a2a1a, 0x8a5a2a], [0xb0783a, 0xc08a48, 0x9a642e]]
    for k, q in enumerate(well):
        with m.push((q[0], h + .004, q[1])): gn(m, .36, .48, FOODS[k], lid=k == 4); k < 4 and m.pipe([[.05, .0, .05], [.10, .06, .16], [.14, .10, .30]], .005, K['steel'], 'steel', 6)
    [m.pipe([[-w / 2 + .03, h - .07, z], [w / 2 - .03, h - .07, z]], .014, K['steel'], 'steel', 9) for z in (l / 2 + .04, l / 2 + .12, l / 2 + .20)]; [m.box(.008, .05, .24, K['steel'], 'steel', r=.002, at=(s * (w / 2 - .028), h - .072, l / 2 + .10)) for s in (-1, 1)] # the tray rail
    for x in np.linspace(-w / 2 + .15, w / 2 - .15, 5): m.pipe([[x, h - .20, l / 2 - .16], [x, h - .10, l / 2 + .0], [x, h - .085, l / 2 + .21]], .010, K['steel'], 'steel', 7, bend=.03)
    for x in (-w / 2 + .05, -.55, .60, w / 2 - .82): m.box(.03, .50, .03, INOX, 'steel', r=.005, at=(x, h + .25, .02)) # the shelf with glass and heat lamps
    L = w - .80; c = -.39; m.box(L, .022, .42, INOX, 'steel', r=.005, at=(c, h + .505, .0)); m.box(L, .05, .30, INOX, 'steel', r=.008, at=(c, h + .46, -.02)); m.pipe([[c - L / 2, h + .30, .26], [c + L / 2, h + .30, .26]], .008, K['steel'], 'steel', 7); m.pipe([[c - L / 2, h + .50, .20], [c + L / 2, h + .50, .20]], .008, K['steel'], 'steel', 7); [m.pipe([[x, h + .49, .20], [x, h + .29, .26]], .006, K['steel'], 'steel', 6) for x in np.linspace(c - L / 2 + .02, c + L / 2 - .02, 5)]
    for k in range(4):
        with m.push((c - L / 2 + .33 + k * .66, h + .434, -.02), ('x', np.pi / 2)): m.lamp('white', .46, .07, .5)
    for k, (t, hue) in enumerate((('CHICKEN', 0x2b5a3a), ('RICE', 0xa8841c), ('GREENS', 0x2b5a3a), ('CHILI', 0x8a1f18))): # cards in clips say what it is and how often it is good for one
        with m.push((well[k][0] + .02, h + .525, .214), ('x', -.10), ('z', m.rnd.uniform(-.05, .05))): m.box(.15, .085, .0015, hue, 'plastic', r=.0003, at=(0, -.035, .002)); m.box(.125, .036, .0006, 0xbdbbb0, 'plastic', r=0, at=(0, -.046, .0034)); m.word(t, .020, at=(0, -.046, .0044), ink=0x15181a); m.box(.03, .018, .012, LEAD, 'steel', r=.002, at=(0, .006, .003))
    for k in range(7): # plates and bowls above
        with m.push((c - L / 2 + .2 + k * .38, h + .517, -.02)): [(m.push((0, j * .009, 0)), plate(m, .125, 0xb6b8b2), m.pop()) for j in range(3 if k % 2 else 4)]
    with m.push((w / 2 - .36, h, .0)): # trays and cutlery where the line begins
        for j in range(9): m.box(.46, .010, .36, [0x6a4a34, 0x35506a][j % 2 * 0], 'plastic', r=.004, at=(m.rnd.uniform(-.004, .004), .008 + j * .012, .08 + m.rnd.uniform(-.004, .004)))
        for k in range(4): m.turned([[0, 0], [.045, 0], [.05, .13], [.046, .13], [.042, .01], [0, .01]], INOX, 'steel', 14, at=(-.17 + k * .115, 0, -.24)); [m.pipe([[-.17 + k * .115 + q * .012, .03, -.24 + .01 * q], [-.17 + k * .115 + q * .018, .21, -.245 + .016 * q]], .0032, K['steel'], 'steel', 5) for q in (-1, 0, 1)]
def cookline(m, w, h, l):
    """Against the hull, seen from the cook: fryer, griddle, range with oven, kettle, sink, each bolted to its neighbour; the hood above"""
    x = -w / 2; G = 0x15171a
    def unit(ww): nonlocal x; c = x + ww / 2; x += ww; return c
    def panel(c, ww, n): # knobs on the front
        m.box(ww - .02, .12, .012, 0x2b3033, 'plastic', r=.003, at=(c, h - .10, l / 2 - .012)); [(m.push((c - ww / 2 + (k + .5) * ww / n, h - .10, l / 2 - .006), ('x', np.pi / 2)), knob(m, .024, turn=.5 * k), m.pop()) for k in range(n)]
    c = unit(.56); topsinkat(m, c, .56, l, h, [(c - .13, .02, .20, .44, .16), (c + .13, .02, .20, .44, .16)]); body(m, c, .56, h, l, 2); panel(c, .56, 2)
    for s in (-1, 1): m.box(.17, .10, .30, K['steel'], 'grille', r=.006, at=(c + s * .13, h + (.10 if s > 0 else -.03), .03)); m.pipe([[c + s * .13, h + (.13 if s > 0 else .0), .17], [c + s * .13, h + (.14 if s > 0 else .02), .38]], .009, K['dark'], 'plastic', 7); m.box(.19, .004, .42, 0x8a5a1a, 'gloss', r=.001, at=(c + s * .13, h - .06, .02))
    c = unit(.90); body(m, c, .90, h, l, 2); panel(c, .90, 3); m.box(.88, .035, l - .04, 0x34383a, 'steel', r=.005, at=(c, h - .01, -.01)); m.box(.90, .12, .012, INOX, 'steel', r=.003, at=(c, h + .05, -l / 2 + .03)); [m.box(.012, .09, l - .1, INOX, 'steel', r=.003, at=(c + s * .434, h + .035, -.02)) for s in (-1, 1)]; m.box(.83, .012, .04, G, 'plastic', r=.002, at=(c, h + .008, l / 2 - .06))
    for k in range(8): m.turned([[0, 0], [.052, 0], [.055, .008], [.045, .014], [0, .015]], [0x5a3018, 0x6a3a1c][k % 2], 'rubber', 14, at=(c - .30 + (k % 4) * .125, h + .008, -.14 + (k // 4) * .14)) 
    m.pipe([[c + .26, h + .012, -.05], [c + .28, h + .05, .12], [c + .29, h + .07, .26]], .007, K['dark'], 'plastic', 7); m.box(.09, .003, .11, K['steel'], 'polished', r=.001, at=(c + .255, h + .010, -.10))
    c = unit(.96); m.push((c, 0, 0)); oven(m, .96, h - .16, l, name='OVEN'); m.pop(); m.box(.96, .17, l - .03, INOX, 'steel', r=.005, at=(c, h - .09, -.01)); panel(c, .96, 6); m.box(.94, .012, l - .06, 0x23272a, 'steel', r=.004, at=(c, h + .0, -.01))
    for i in range(3):
        for j in range(2): a = np.linspace(0, 2 * np.pi, 22); [m.pipe(np.stack([c - .31 + i * .31 + q * np.cos(a), np.full(22, h + .016), -.16 + j * .32 + q * np.sin(a)], -1), .009, G, 'plastic', 5, step=.5) for q in (.05, .085, .12)]
    for px, pz, r, hh, lid in ((-.31, -.16, .15, .24, True), (0, -.16, .13, .15, True), (.31, .14, .14, .10, False)):
        with m.push((c + px, h + .026, pz)): pot(m, r, hh, lid); lid or m.turned([[r * .96, hh * .7], [0, hh * .7]][::1], 0x9a3a14, 'gloss', 20)
    m.pipe([[c - .46, h + .12, l / 2 - .05], [c + .46, h + .12, l / 2 - .05]], .008, K['steel'], 'polished', 7); [m.pipe([[c + s * .46, h, l / 2 - .05], [c + s * .46, h + .12, l / 2 - .05]], .008, K['steel'], 'polished', 7) for s in (-1, 1)] # a rail against pots that slide
    c = unit(.70); m.box(.70, .50, l - .1, INOX, 'steel', r=.01, at=(c, .25 + .05, -.03)); m.turned([[0, .40], [.20, .42], [.27, .50], [.29, .62], [.29, h + .02], [.305, h + .03], [.28, h + .035], [.275, .64], [0, .5]], INOX, 'steel', 32, at=(c, 0, .0)); m.turned([[.305, h + .035], [.29, h + .06], [.16, h + .12], [.03, h + .14], [.03, h + .17], [0, h + .17]], INOX, 'steel', 30, at=(c, 0, 0)); m.pipe([[c - .08, h + .13, .1], [c - .08, h + .18, .14], [c + .08, h + .18, .14], [c + .08, h + .13, .1]], .009, K['dark'], 'plastic', 7, bend=.02); m.pipe([[c, .52, .27], [c, .50, .36], [c, .44, .36]], .022, K['steel'], 'polished', 10, bend=.03); m.word('STEAM KETTLE 40 L', .018, at=(c, .30, l / 2 - .078), ink=INK_)
    c = unit(w / 2 - x); ww = w / 2 - (c - (w / 2 - c)); ww = 2 * (w / 2 - c); topsinkat(m, c, ww, l, h, [(c, .03, ww - .14, .44, .24)]); body(m, c, ww, h, l, 1); tap(m, c, h, -l / 2 + .07, .30, .22)
def topsinkat(m, c, w, l, h, bowls):
    with m.push((c, 0, 0)): topsink(m, w, l, h, [(b[0] - c, *b[1:]) for b in bowls])
def body(m, c, w, h, l, n):
    with m.push((c, 0, 0)): steelbody(m, w, h - .01, l, n)
def hood(m, x, y0, y1, z0, z1, wide):
    """Over the cook's line, against the hull: grease filters looking down to the cook, lamps between them"""
    L = z1 - z0; c = (z0 + z1) / 2
    with m.push((x, y0, c), ('y', -np.pi / 2)): # z towards the cook
        m.box(L, .10, .012, INOX, 'steel', r=.003, at=(0, .05, wide / 2)); n = round(L / .5)
        m.grid((-L / 2, .10, wide / 2), (L, 0, 0), (0, y1 - y0 - .10, -.10), INOX, 'steel'); [m.box(.012, y1 - y0, wide - .06, INOX, 'steel', r=.003, at=(s * L / 2, (y1 - y0) / 2, -.03)) for s in (-1, 1)]
        for k in range(n):
            q = -L / 2 + (k + .5) * L / n
            with m.push((q, .06, -.02), ('x', .30)): m.box(L / n - .02, .02, wide - .12, K['steel'], 'grille', r=.004); [m.box(L / n - .06, .012, .012, INOX, 'steel', r=.003, at=(0, -.012, -wide / 2 + .12 + j * .09)) for j in range(int((wide - .2) / .09))]
        for k in (-1, 0, 1):
            with m.push((k * L * .32, .012, wide / 2 - .09), ('x', np.pi / 2)): m.lamp('white', .5, .08, .5)
def fridge(m, w, h, l, n=3):
    m.box(w, h - .12, l - .04, INOX, 'steel', r=.008, at=(0, .12 + (h - .12) / 2, -.02)); m.box(w - .06, .12, l - .12, KICK, 'rubber', r=.003, at=(0, .06, -.02))
    for k in range(n): W = w / n; x = -w / 2 + (k + .5) * W; m.box(W - .014, h - .42, .03, INOX, 'steel', r=.008, at=(x, .14 + (h - .42) / 2, l / 2 - .03)); pull(m, x + W * .38, 1.05, l / 2 - .016, .28, True)
    m.box(w, .24, .02, 0x8f9598, 'steel', r=.005, at=(0, h - .13, l / 2 - .03)); m.box(w * .5, .12, .004, K['dark'], 'grille', r=.001, at=(0, h - .13, l / 2 - .019)); [(m.box(.09, .035, .003, 0x0b1216, 'gloss', r=.001, at=(q, h - .13, l / 2 - .0185)), m.word(t, .022, at=(q, h - .13, l / 2 - .0165), ink=0x7fe0b0)) for q, t in ((-w * .38, '+3 C'), (w * .38, '+4 C'))]
def galley(m, d):
    tiles(m, d, 1.40, 5.3, -23.94, -16.94, 0x7a4a3a, 'quarry'); [drain(m, 2.72, d.y, z) for z in (-22.3, -19.4)]; mat(m, 3.30, d.y, -21.2, .62, 1.9); walls(m, d, 'galley', W_, S_, sides=dict(a=(W_, S_), b=(S_, S_), c=(S_, S_)), head=2.0)
    with m.part('galley.serve'), face(m, d, 'galley.serve', 'x'): serving(m, m.w, m.h, m.l)
    with m.part('galley.ovens'), face(m, d, 'galley.ovens', 'Z'):
        w, h, l = m.w, m.h, m.l; W = w / 2
        for s in (-1, 1): m.push((s * W / 2, 0, 0)); [(m.push((0, .12 + k * (h - .12) / 2, 0)), oven(m, W - .01, (h - .14) / 2, l, name='CONVECTION'), m.pop()) for k in range(2)]; m.box(W - .05, .12, l - .1, KICK, 'rubber', r=.003, at=(0, .06, -.02)); m.pop()
    with m.part('galley.line'), face(m, d, 'galley.line', 'x'): cookline(m, m.w, m.h, m.l)
    hood(m, 4.70, d.y + 1.98, d.y + 2.42, -22.9, -19.75, .84)
    with m.part('galley.prep'), face(m, d, 'galley.prep', 'x'):
        w, h, l = m.w, m.h, m.l; topsink(m, w, l, h, [], back=0); [m.box(.04, h - .02, .04, INOX, 'steel', r=.005, at=(s * (w / 2 - .03), h / 2 - .01, q * (l / 2 - .03))) for s in (-1, 0, 1) for q in (-1, 1)]; m.box(w - .02, .018, l - .02, INOX, 'steel', r=.004, at=(0, .30, 0)); m.box(w - .02, .03, l - .03, INOX, 'steel', r=.004, at=(0, h - .035, 0))
        for k, (q, r, hh) in enumerate(((-.85, .17, .22), (-.42, .15, .28), (.02, .18, .16))): m.push((q, .31, 0)); pot(m, r, hh); m.pop()
        with m.push((.62, .31, 0)): [m.box(.50, .05, .36, INOX, 'steel', r=.008, at=(0, .03 + k * .055, 0)) for k in range(4)]
        with m.push((-.30, h + .002, .06), ('y', .1)): # a board with bread, a knife and vegetables
            m.box(.55, .022, .34, 0xa9a890, 'plastic', r=.005, at=(0, .011, 0)); it(m, 'loaf', 'soaks', lambda: ([m.soft(.10, .09, .14, 0x9a6430, 'rubber', 2.6, 7, at=(-.15 + k * .045, .069, 0)) for k in range(3)], m.soft(.24, .11, .14, 0x9a6430, 'rubber', 2.6, 8, at=(.06, .077, 0)))); m.box(.20, .002, .035, K['steel'], 'polished', r=.0008, at=(.06, .025, .145)); m.box(.11, .020, .024, 0x15171a, 'plastic', r=.005, at=(.215, .033, .145))
        with m.push((-.86, h + .0015, -.02)), loose(m, 'bowl', 'sinks'): m.turned([[0, 0], [.085, 0], [.175, .10], [.170, .101], [.08, .006], [0, .006]], INOX, 'steel', 26); [m.soft(.085, .075, .085, int(m.rnd.choice([0x9a2a16, 0x5b7a34, 0xb0701c])), 'gloss', 2.2, 6, at=(.07 * np.cos(a), .075 + .02 * (a > 3), .07 * np.sin(a))) for a in np.arange(5) * 1.256]
        with m.push((.50, h, -.02)): m.box(.24, .05, .30, 0x9aa0a2, r=.01, at=(0, .025, 0)); m.box(.14, .36, .12, 0x9aa0a2, r=.03, at=(0, .22, -.09)); m.box(.16, .12, .30, 0x9aa0a2, r=.03, at=(0, .42, .0)); m.turned([[0, .06], [.07, .06], [.11, .12], [.115, .24], [.12, .245], [.108, .24], [.10, .13], [0, .07]], INOX, 'polished', 24, at=(0, 0, .07)); m.rod(.018, .12, K['steel'], n=10, at=(0, .25, .07)) # a mixer
        with m.push((.90, h, .0)): [it(m, 'spice', 'floats', lambda: m.turned([[0, 0], [.035, 0], [.035, .12], [.02, .13], [0, .13]], int(c), 'gloss', 12, at=(-.06 + (k % 3) * .075, 0, -.06 + .09 * (k // 3)))) for k, c in enumerate((0x7a2a1a, 0x9a8a3a, 0x3a5a2a, 0x5a3a22, 0xa9a08a, 0x6a1a1a))]
    g = lambda z, h: athull(m, d, 1, z, h, .313)
    for z, h, k in ((-22.85, 1.32, 's'), (-21.55, 1.34, 's'), (-20.35, 1.30, 's'), (-19.15, 1.62, 'b'), (-18.78, 1.30, 'w')):
        with g(z, h): socket(m, .74) if k == 's' else breakers(m, .32, .44, 'GALLEY', .24) if k == 'b' else switch(m, .7)
    with g(-20.0, 1.33): m.box(.46, .035, .02, 0x3a2a20, 'wood', r=.003, at=(0, .06, .012)); [(m.box(.022 + .008 * (k % 3), .15 + .02 * (k % 4), .0022, 0xa3a9ab, 'polished', r=.0006, at=(-.19 + k * .063, -.045 - .01 * (k % 4), .024)), m.box(.022, .11, .018, LEAD, 'plastic', r=.005, at=(-.19 + k * .063, .095, .026))) for k in range(7)]
    with g(-22.2, 1.34): m.pipe([[-.38, .1, .0], [-.38, .1, .05], [.38, .1, .05], [.38, .1, .0]], .007, K['steel'], 'steel', 7, bend=.02); [(m.pipe([[-.30 + k * .15, .11, .05], [-.30 + k * .15, .07, .062], [-.30 + k * .15, -.14, .05]], .005, K['steel'], 'steel', 6), (m.turned([[0, -.05], [.03, -.04], [.045, 0]], 0xa3a9ab, 'steel', 12, at=(-.30 + k * .15, -.16, .05)) if k % 2 else m.box(.075, .09, .003, 0xa3a9ab, 'steel', r=.001, at=(-.30 + k * .15, -.18, .05)))) for k in range(5)]
    with on(m, d.z0, 1, 1.72, 1.45, d.y, .112): sheet_(m, .30, .42, 0xbdb672, 'CLEAN AS YOU GO')
    with m.part('galley.cold'), face(m, d, 'galley.cold', 'z'): fridge(m, m.w, m.h, m.l)
    with m.part('scullery'), face(m, d, 'scullery', 'Z'):
        w, h, l = m.w, m.h, m.l; topsinkat(m, -.45, w - .9, l, h, [(-w / 2 + .38, .03, .52, .44, .28), (-w / 2 + 1.0, .03, .52, .44, .28)]); m.push((-.45, 0, 0)); steelbody(m, w - .9, h - .30, l, 3); m.box(w - .91, .262, .012, INOX, 'steel', r=.003, at=(0, h - .172, l / 2 - .020)); [m.box(.012, .262, l - .04, INOX, 'steel', r=.003, at=(q * ((w - .9) / 2 - .011), h - .172, -.01)) for q in (-1, 1)]; m.pop(); [tap(m, q, h, -l / 2 + .07, .28, .2) for q in (-w / 2 + .38, -w / 2 + 1.0)]
        with m.push((w / 2 - .45, 0, 0)): m.box(.66, 1.44, l + .01, INOX, 'steel', r=.01, at=(0, .74, -.025)); m.box(.86, .03, l - .06, INOX, 'steel', r=.004, at=(0, h - .02, 0)); m.box(.5, .10, .4, KICK, 'rubber', r=.004, at=(0, .05, 0)); m.pipe([[.1, 1.46, -.1], [.1, 1.70, -.1], [.1, 1.70, -l / 2 - .06]], .03, 0xa3a9ab, 'steel', 12, bend=.08); m.box(.60, .46, .02, INOX, 'steel', r=.006, at=(0, 1.12, l / 2 - .016)); m.pipe([[-.28, 1.0, l / 2 - .01], [-.28, 1.0, l / 2 + .05], [.28, 1.0, l / 2 + .05], [.28, 1.0, l / 2 - .01]], .011, K['steel'], 'polished', 8, bend=.03); m.box(.5, .10, .006, 0x2b3033, 'plastic', r=.002, at=(0, .80, l / 2 - .018)); m.dot(0x59e08a, .006, at=(.18, .80, l / 2 - .0145)); m.dot(0xffb340, .006, at=(.14, .80, l / 2 - .0145)); m.word('DISH WASHER', .02, at=(-.08, .80, l / 2 - .0145), ink=0xd8dcd8)
        with m.push((.05, h, .0)): m.box(.5, .10, .5, 0x3f5a6a, 'plastic', r=.008, at=(0, .05, 0)); [(m.push((-.18 + k * .045, .15, 0), ('z', np.pi / 2 - .12)), plate(m, .115, 0xb6b8b2), m.pop()) for k in range(8)]
        m.box(1.6, .02, .30, INOX, 'steel', r=.004, at=(-.4, h + .62, -l / 2 + .12)); [m.pipe([[q, h + .60, -l / 2 + .24], [q, h + .44, -l / 2 - .02]], .007, K['steel'], 'steel', 6) for q in (-1.12, -.4, .32)]; [(m.push((-1.05 + k * .33, h + .632, -l / 2 + .14)), pot(m, .12, .11 + .03 * (k % 3), k % 2 == 0), m.pop()) for k in range(5)]
    with m.part('scullery.racks'), face(m, d, 'scullery.racks', 'x'):
        w, h, l = m.w, m.h, m.l; shelf(m, w, h, l, (.15, .60, 1.05, 1.50))
        for y_ in (.15, .60, 1.05, 1.50):
            for k in range(4):
                with m.push((-w / 2 + .18 + k * .345, y_ + .002, 0)): (m.rnd.random() < .5 and ([(m.push((0, j * .010, 0)), plate(m, .125, 0xb6b8b2), m.pop()) for j in range(7)] or True)) or [m.turned([[0, 0], [.035, 0], [.04, .09], [.037, .09], [.03, .01], [0, .01]], 0x7f9aa6, 'gloss', 12, at=(q * .085, j * .05, t * .085)) for q in (-1, 0, 1) for t in (-1, 1) for j in range(2)]
    leaf(m, 1.42, d.y, -18.63, .66, 0., '', S_, louvre=False); leaf(m, 1.42, d.y, -17.03, .66, 0., '', S_, louvre=False); sign(m, d, 1.338, 1.62, -18.10, 'x', 'SCULLERY', h=.03); sign(m, d, 1.338, 1.62, -19.48, 'x', 'GALLEY', h=.03)
    lamps(m, d, [(2.45, -22.2), (2.45, -20.4)], 1.1, .28, .85, 2.2); lamps(m, d, [(3.0, -17.35)], 1.0, .26, .9, 2.2)
    with m.push((2.2, d.y + 1.5, -18.495), ('y', np.pi)): notice(m, .5, .55, 'MENU', 3)
    with m.push((1.45, d.y + .06, -23.78)): fireext(m)
def cold(m, d):
    """Cold store and freezer: an insulated steel box with two heavy doors"""
    with m.part('cold'), face(m, d, 'cold', 'x'):
        w, h, l = m.w, m.h, m.l; m.box(w, h, l - .02, 0xa3a9a8, 'steel', r=.01, at=(0, h / 2, -.01)); m.box(w, .12, .012, KICK, 'rubber', r=.003, at=(0, .06, l / 2 - .012))
        for s, t, c in ((-1, 'FREEZER', '-18 C'), (1, 'COLD STORE', '+2 C')):
            with m.push((s * w / 4, 0, l / 2 - .01)):
                m.box(.68, 1.80, .012, K['dark'], 'rubber', r=.006, at=(0, 1.06, .0)); m.box(.64, 1.76, .07, INOX, 'steel', r=.014, at=(0, 1.06, .02)); [m.box(.14, .05, .02, K['steel'], 'polished', r=.005, at=(s * -.26, q, .062)) for q in (.5, 1.62)]; m.box(.05, .10, .03, K['steel'], 'polished', r=.008, at=(s * .26, 1.08, .066)); m.pipe([[s * .26, 1.10, .07], [s * .26, 1.10, .12], [s * .08, 1.10, .12]], .012, K['steel'], 'polished', 9, bend=.03); m.word(t, .055, at=(0, 1.62, .0562), ink=INK_)
                m.box(.11, .055, .02, K['dark'], 'plastic', r=.004, at=(0, 2.06, .006)); m.word(c, .028, at=(0, 2.06, .0168), ink=0x7fe0b0)
def room_mess(boat):
    m, d = start(boat, 2, -24, -15.25, (-4.9, 4.9), (-.4, -19.8), 24, .075, .0); m.air = [[-5.0, d.y, d.z0], [5.0, d.y + 2.4, -15.3]]; m.eye = [-.3, d.y + 1.5, -19.5]
    lining(m, d); ribs(m, d, bolts=False); deck(m, d, 0x8a8272, 'sheet', mats=[(0, -23.55, 1.3, .6), (.95, -21.2, .62, 3.4)], plates=[(0, -17.4, .7, .9)]); roof(m, d, girders=(-3.2, 1.38)); bulkhead(m, d, 0, doors=['cruise-command']); crosswall(m, d, -15.25, ['mess-cabins'], W_, W_, -1, 4.9, 'aw')
    for i in range(8):
        with m.part(f'mess.{i}'), face(m, d, f'mess.{i}', 'Z'): booth(m, m.w, m.l, OAK, used=[.35, .5, .15, .6, .3, .1, .5, .25][i]); packed(m, i)
    # wood along the hull beside the tables, a ledge on it, and above it pictures in the bays
    for a, b in ((-22.5, -15.3),):
        x = -5.24; m.grid((x, d.y, b), (0, 0, a - b), (0, 1.12, 0), WOOD, 'wood'); m.box(.12, .025, b - a, OAK, 'wood', r=.004, at=(x - .05, d.y + 1.13, (a + b) / 2)); [m.box(.008, 1.12, .036, K['trim'], 'steel', r=.002, at=(x + .004, d.y + .56, z)) for z in np.arange(a + .02, b, .875)]
    clad(m, d, -1, -22.5, -15.34, 1.17, 2.02, WOOD); galley_ = (-23.88, -18.55); clad(m, d, 1, *galley_, .10, 1.98, INOX, 'steel', .9); clad(m, d, 1, -18.4, -17.0, .10, 1.98, INOX, 'steel', .7)
    at = lambda z, h: athull(m, d, -1, z, h, .313)
    for z, k in ((-21.9, 'g'), (-21.05, 's'), (-20.2, 'b'), (-19.35, 'c'), (-18.5, 'p'), (-17.55, 'g2'), (-16.7, 's'), (-15.85, 'f')):
        with at(z, 1.62): gallery(m, 2, 2, .27, .19) if k == 'g' else gallery(m, 2, 2, .24, .17) if k == 'g2' else socket(m, .42) if k == 's' else breakers(m, .34, .42, 'MESS LIGHTS', .24) if k == 'b' else crest(m, .17) if k == 'c' else soundphone(m, 'MESS', .3) if k == 'p' else framed(m, .52, .36, 'sea')
    with m.part('mess.drinks'), face(m, d, 'mess.drinks', 'Z'): drinks(m, m.w, m.h, m.l)
    galley(m, d); cold(m, d)
    with on(m, d.z0, 1, -2.15, 1.99, d.y, .12), m.push((0, .0, .04), ('x', .12)): telly(m, 'mess', .82, .46)
    with m.push((-3.1, d.y + 1.55, -15.285), ('y', np.pi)): telly(m, 'mess2', 1.20, .68)
    with m.push((-4.45, d.y + 1.5, -15.285), ('y', np.pi)): notice(m, .9, .85, 'PLAN OF THE DAY', 6)
    with m.part('plan.mess'): youarehere(m, 'mess', (-1.35, d.y + 1.55, -15.2755), np.pi)
    with m.push((-2.3, d.y + 1.99, -15.2705), ('y', np.pi)): clock(m)
    overhead(m, d, [('manifold', x, z) for x in (-1.9, -4.0) for z in (-21.1, -18.1)] + [('manifold', -.75, -16.6), ('manifold', 3.3, -20.9), ('speaker', -2.45, -19.6), ('speaker', 2.9, -18.85), ('detector', -1.6, -22.9), ('detector', -2.5, -16.9), ('detector', 2.9, -17.9), ('junction', -2.0, -18.95, ((-.85, 0), (.9, 0), (0, .6))), ('junction', -4.0, -20.35, ((.7, 0), (0, -.6))), ('junction', 2.9, -21.4, ((.7, 0), (-.6, 0))), ('junction', -.78, -22.3, ((-.8, 0), (0, .7)))] + [('sprinkler', x, z) for x in (-1.3, -3.8) for z in (-22.3, -19.7, -16.3)])
    rows(m, d, [(-1.28, 'cables'), (-.98, 'lines'), (-2.62, 'conduit'), (-3.68, 'cables'), (.98, 'conduit')], seed=4)
    for z in (-22.68, -19.68, -16.68): harness(m, d, -4.4, -.85, z, 5); harness(m, d, 1.7, 4.3, z + .003, 3) if z < -18 else None
    with m.push((1.3545, d.y + 1.40, -18.47), ('y', -np.pi / 2)): papers(m, 1, ('GALLEY HOURS',))
    with on(m, d.z0, 1, -1.245, 1.12, d.y, .11): socket(m, 1.2, 1)
    y = d.top - .28; pipes(m, d, [(-.52, y + .05, .034, 'CHILL WATER', (-17.2,)), (-.42, y + .05, .020, 'HP AIR', ()), (.52, y + .05, .034, 'FIRE MAIN', (-16.3,)), (.42, y + .05, .02, 'FRESH WATER', ())]); tray(m, d, .0, d.top - .17, .36, 8); duct(m, d, -3.15, d.top - .16, .36, .22, outlets=(-21.8, -19.6, -17.4)); duct(m, d, 1.95, d.top - .15, .30, .20, outlets=(-21.3, -18.0))
    lamps(m, d, [(0, -22.7), (0, -20.3), (0, -17.9), (0, -15.9)], 1.0, .26, .7, 2.16); lamps(m, d, [(x, z) for x in (-2.05, -4.2) for z in (-21.55, -19.8, -18.05, -16.3)], .95, .26, .62, 2.16)
    lanterns(m, d, [(-1.32, 1.85, d.z0 + .16, 0), (.9, 1.85, -15.33, np.pi)])
    with on(m, d.z0, 1, .86, .12, d.y, .18): fireext(m)
    with on(m, d.z0, 1, .82, 1.35, d.y, .11): phone(m)
    with m.push((-1.11, d.y, -23.62)): bin_(m, .34, .72)
    over(m, d, *[((x, -23.3), (x, -15.75)) for x in (-.95, .95)], ((2.72, -23.2), (2.72, -19.2)), ((1.75, -17.36), (4.3, -17.36))); along(m, d, 1.349, (-18.55, -17.90))
    nightlights(m, d, [(-3.1, -22.4), (-3.1, -20.6), (-3.1, -18.9), (-3.1, -17.1), (.45, -23.8), (4.2, -17.3), (-.9, -20.9)]); seams_(m, d, -1.2, 1.3, (-22.9, -21.0, -19.0, -16.8), 0x5c5548)
    air(m, 0, d.top - .28, -19.1); aged(m, d, 7); return m

# ---- forward, deck 1: office, laundry, linen, stores
def office(m, d):
    tiles(m, d, -3.4, -.88, -49.17, -46.35, 0x55606a, 'cloth')
    with m.part('office'), face(m, d, 'office', 'X'):
        w, h, l = m.w, m.h, m.l; m.box(w, .03, l, OAK, 'wood', r=.005, at=(0, h - .015, 0)); m.box(w, .022, .006, K['trim'], 'steel', r=.002, at=(0, h - .015, l / 2)); [(m.push((q, 0, 0)), drawers(m, .40, h - .03, l - .04, 4, .05, 0x9aa09a, 'paint'), m.pop()) for q in (-w / 2 + .22, 0, w / 2 - .22)]
        for k, q in enumerate((.65, -.65)):
            with m.push((q, h, -.10), ('y', .05 - .1 * k)): m.box(.20, .012, .16, K['dark'], 'plastic', r=.004, at=(0, .007, -.06)); m.box(.04, .14, .03, K['dark'], 'plastic', r=.006, at=(0, .08, -.09)); m.push((0, .29, -.06), ('x', -.05)); monitor(m, f'office.{k}', .52, .32, .04, buttons=False, handles=False); m.pop(); m.push((0, .0, .29)); keyboard(m, ball=False); m.pop(); m.soft(.06, .034, .10, K['dark'], 'plastic', 2.6, 7, at=(.27, .017, .18))
        with m.push((.05, h, .05)): [m.box(.26, .05, .33, K['dark'], 'plastic', r=.004, at=(0, .035 + .07 * k, 0)) for k in range(2)]; paper(m, 0, .02); 
        with m.push((.98, h, .16)): mug(m)
        strewn(m, h, ((-.205, .08, .05), (-.215, .10, -.08))); strewn(m, h, ((.315, .07, -.06),)); m.push((1.175, h, -.02), ('y', .1)); folder(m, 0x274a66); m.pop()
        with m.push((-1.15, h, .0)): m.box(.30, .20, .34, 0xa9ada9, 'plastic', r=.02, at=(0, .10, 0)); m.box(.24, .01, .12, K['paper'], 'plastic', r=.002, at=(0, .205, .05)); m.dot(0x59e08a, .004, at=(.1, .17, .1705))
        m.box(w, .022, .20, 0x9aa09a, r=.004, at=(0, h + .58, -l / 2 + .10)); m.pipe([[-w / 2, h + .66, -l / 2 + .19], [w / 2, h + .66, -l / 2 + .19]], .005, K['steel'], 'steel', 6); [(m.push((-w / 2 + .10 + k * .056, h + .592, -l / 2 + .12)), binder(m, [K['blue'], K['red'], K['white'], K['green'], K['dark']][int(m.rnd.integers(5))]), m.pop()) for k in range(38) if k % 13 < 11]
    for k in range(2):
        with m.part(f'seat.office.{k}'), m.push((-1.80, d.y, (-48.42, -47.12)[k]), ('y', np.pi / 2 + .12 * k)): seat(m, 0x1b2024, arms=False)
    with m.part('office.files'), face(m, d, 'office.files', 'Z'):
        w, h, l = m.w, m.h, m.l; m.box(w, .60, l, 0x565f62, r=.012, at=(0, .30, 0)); m.box(w - .07, .52, .03, 0x626c6f, r=.008, at=(0, .30, l / 2)); m.push((.06, .36, l / 2 + .016), ('x', np.pi / 2)); m.turned([[.05, 0], [.05, .008], [.035, .012], [.032, .03], [0, .032]], K['steel'], 'polished', 24); m.pop(); m.pipe([[-.08, .36, l / 2 + .015], [-.08, .36, l / 2 + .06], [-.08, .26, l / 2 + .06]], .009, K['steel'], 'polished', 8, bend=.02); m.word('SAFE', .03, at=(0, .52, l / 2 + .0155), ink=0xd8dcd8); m.push((0, .61, 0)); drawers(m, w, h - .61, l, 2, .0, 0x9aa09a, 'paint'); m.pop()
    with m.push((-.885, d.y + 1.55, -48.55 + .25), ('y', -np.pi / 2)): notice(m, .55, .6, 'ROSTER', 4)
    with m.push((-1.75, d.y + 1.5, -49.165)): frame(m, .5, .34, 'chart')
    with m.push((-1.45, d.y + 1.60, -46.355), ('y', np.pi)): clock(m, .10)
    for z, h in ((-48.75, 1.0), (-47.0, 1.0)):
        with athull(m, d, -1, z, h, .335): socket(m, .7)
    with m.push((-2.35, d.y + 1.42, -49.165)): papers(m, 2, ('LEAVE LIST', 'PAY'))
    with m.push((-.885, d.y + 1.2, -47.06), ('y', -np.pi / 2)): switch(m, .9)
    leaf(m, -.925, d.y, -47.22, .64, -np.pi / 2, '', W_)
def washery(m, d):
    """The laundry: two machines below two dryers would be too high under the hull, so they stand side by side with a table on them"""
    tiles(m, d, -3.4, -.88, -46.29, -43.11, 0x66757a, 'grit'); drain(m, -1.35, d.y, -44.2)
    with m.part('laundry'), face(m, d, 'laundry', 'X'):
        w, h, l = m.w, m.h, m.l
        for k, (t, g) in enumerate((('WASHER', 0x59e08a), ('WASHER', 0xffb340), ('DRYER', 0x59e08a), ('DRYER', 0x59e08a))):
            with m.push((w / 2 - .36 - k * .70, 0, 0)): washer(m, .68, .86, l, t, g)
        m.box(w, .03, l, INOX, 'steel', r=.005, at=(0, .885, 0)); m.box(w, .06, .02, INOX, 'steel', r=.004, at=(0, .92, -l / 2 + .02)); m.box(.24, .86, l - .04, INOX, 'steel', r=.006, at=(-w / 2 + .14, .43, 0))
        for q, c, n in ((-.95, 0x24344e, 7), (-.60, 0xb8b4a4, 6), (-.22, 0x2b3442, 5)): [it(m, 'clothes', 'soaks', lambda: m.soft(.28, .035, .30, c, 'cloth', 5, 6, at=(q + m.rnd.uniform(-.006, .006), .92 + j * .030 + (.008 if j == n - 1 else 0), .02))) for j in range(n)]
        with m.push((.45, .9015, .02)), loose(m, 'basket', 'floats'): loft(m, [(0, 0, .22, .16, 0, 5), (0, 0, .25, .19, .24, 5)], 0xa9ada9, 'plastic', 24, cap=False); [m.soft(.17, .10, .15, int(c), 'cloth', 2.3, 7, at=(x, .22 + .02 * (i % 2), z)) for i, (x, z, c) in enumerate(((-.10, .03, 0x24344e), (.06, -.04, 0x24344e), (.10, .06, 0xb8b4a4), (-.02, .07, 0x6a5a3c)))]
        m.box(w - .3, .02, .22, INOX, 'steel', r=.004, at=(0, h - .22, -l / 2 + .11)); [it(m, 'detergent', 'floats', lambda: m.turned([[0, 0], [.05, 0], [.05, .15], [.02, .17], [.02, .2], [0, .2]], c, 'plastic', 14, at=(.3 + k * .13, h - .21, -l / 2 + .12))) for k, c in enumerate((0x27507a, 0x27507a, 0xb08a24, 0xa9ada9, 0xa9ada9, 0x2e5a34))]
    m.pipe([[-2.0, d.y + 1.84, -46.25], [-2.0, d.y + 1.84, -43.15]], .012, K['steel'], 'polished', 9)
    for k, z in enumerate((-45.9, -45.72, -45.5, -43.5, -43.33)):
        with m.push((-2.0, d.y + 1.83, z), ('y', .05 * k - .1)): coverall(m, [NAVY, NAVY, 0x202a22, NAVY, 0x6a5a3c][k], .95)
    with m.push((-.885, d.y + 1.5, -45.7), ('y', -np.pi / 2)): notice(m, .5, .55, 'WASH DAYS', 3)
    with m.push((-1.12, d.y, -43.38)): loft(m, [(0, 0, .15, .13, .0, 4), (0, 0, .20, .18, .55, 3)], 0x8a8a78, 'cloth', 22, cap=False); it(m, 'washing', 'soaks', lambda: m.soft(.36, .2, .32, 0x24344e, 'cloth', 2.5, 7, at=(0, .52, 0)))
    # water for the two washers from two pipes along the hull, a valve and a hose for each; warm air of the dryers away through a duct. All of it follows the curve of the hull
    hull = lambda y, off, z: [-float(np.sqrt((float(d.R(z)) - .335 - off) ** 2 - y * y)), y, z]; yy = lambda a, b, n=7: [d.y + q for q in np.linspace(a, b, n)]; z0, z1 = -46.25, -43.15
    for h, c, n in ((1.62, 0x8a3a30, 'HOT'), (1.70, 0x3a5a7a, 'COLD')):
        m.pipe([hull(d.y + h, .135, z0), hull(d.y + h, .135, z1)], .013, 0xb9bbb0, 'paint', 10, step=.3); [band_(m, hull(d.y + h, .135, z), .0133, c, ('x', np.pi / 2)) for z in (-45.95, -44.55, -43.5)]; [m.hold(np.array(hull(d.y + h, .135, z)), unit(np.array([hull(d.y + h, 0, z)[0], d.y + h, 0])), .34, .007) for z in (-45.6, -44.2)]
        for e in (z0, z1): m.push(hull(d.y + h, .135, e)); collar_(m, (0, 0, .012 if e == z0 else -.012), .014, ('x', np.pi / 2 if e == z0 else -np.pi / 2)); m.pop()
    for k in range(4):
        z = -44.7 - .35 + (1.5 - k) * .70
        if k < 2:
            for q, h, c in ((-.05, 1.62, 0x8a3a30), (.05, 1.70, 0x3a5a7a)):
                m.pipe([hull(d.y + h, .135, z + q), *[hull(y, .05, z + q) for y in yy(h - .05, 1.20, 5)]], .0085, 0xb9bbb0, 'paint', 8); p = hull(d.y + 1.20, .05, z + q); m.push(p, ('y', np.pi / 2)); m.box(.026, .05, .026, K['brass'], 'steel', r=.004, at=(0, -.01, 0)); m.pipe([[0, -.005, .012], [0, -.005, .034]], .004, K['steel'], 'steel', 6); m.box(.045, .010, .006, c, 'plastic', r=.002, at=(0, -.005, .036)); m.pop()
                m.pipe([[p[0], p[1] - .03, z + q], [p[0] + .03, p[1] - .15, z + q], [(p[0] - 2.84) / 2 - .06, d.y + .86, z + q * .9], [-2.84, d.y + .80, z + q * .8], [-2.79, d.y + .72, z + q * .8]], .012, 0x1b1d1f, 'rubber', 9, bend=.06)
        else: m.pipe([hull(y, .07, z) for y in yy(.80, 1.86, 9)], .05, 0xa3a9ab, 'steel', 16); e = hull(d.y + 1.86, .07, z); m.box(.15, .10, .15, 0xa3a9ab, 'steel', r=.01, at=(e[0], e[1] + .03, e[2])); m.turned([[.053, -.012], [.056, -.012], [.056, .012], [.053, .012]], K['trim'], 'steel', 16, at=hull(d.y + 1.3, .07, z))
    with athull(m, d, -1, -46.1, 1.15, .335): socket(m, .5)
    with m.push((-.885, d.y + 1.2, -44.21), ('y', -np.pi / 2)): switch(m, .9)
    leaf(m, -.925, d.y, -44.37, .64, -np.pi / 2, '', W_)
def linen(m, d):
    tiles(m, d, -3.4, -.88, -43.05, -41.03, 0x66747d, 'sheet')
    with m.part('linen'), face(m, d, 'linen', 'X'):
        w, h, l = m.w, m.h, m.l; L = (.12, .52, .92, 1.32); shelf(m, w, h, l, L, CREAM, 'paint')
        for j, y in enumerate(L):
            for k in range(5):
                c = [0xb8b4a4, 0x8fa0a8, 0x24344e, 0xb8b4a4][j]
                if (j, k) == (3, 4): continue
                [it(m, 'linen', 'soaks', lambda: m.soft(.34, .045, l - .14, c, 'cloth', 6, 6, at=(-w / 2 + .22 + k * .38 + m.rnd.uniform(-.008, .008), y + .024 + i * .038 + (.010 if i == top - 1 else 0), 0))) for top in (int(m.rnd.integers(4, 7)),) for i in range(top)]
    with m.push((-1.25, d.y + 1.5, -41.035), ('y', np.pi)): hooks(m, .5, 3); [m.pipe([[q, .0, .05], [q, -1.38, .05]], .012, 0xa07a44, 'wood', 7) for q in (-.17, .17)]; loft(m, [(-.17, .05, .16, .03, -1.5, 3), (-.17, .05, .14, .025, -1.38, 3)], 0x27507a, 'plastic', 16); m.soft(.24, .30, .09, 0xa9a695, 'cloth', 2.4, 7, at=(.17, -1.30, .06))
    with m.push((-1.75, d.y, -41.25)): loft(m, [(0, 0, .12, .12, 0, 2), (0, 0, .15, .15, .28, 2)], 0xb08a24, 'plastic', 22, cap=False)
    leaf(m, -.925, d.y, -41.72, .64, -np.pi / 2, '', W_)
def provisions(m, d):
    tiles(m, d, .88, 3.5, -49.17, -38.9, 0x6a706c, 'grit'); [panel(m, 1.55, d.y, -41.45 + k * .9, .9, .894) for k in range(3)] # steel where parts are dropped
    for i, kinds in enumerate((('sacks', 'food', 'cans', 'food'), ('bins', 'parts', 'bins', 'parts'), ('cans', 'food', 'cans', 'food', 'cans'), ('food', 'cans', 'food', 'cans', 'food'), ('bins', 'parts', 'bins', 'bins', 'parts'), ('parts', 'bins', 'bins', 'parts', 'bins'))):
        with m.part(f'stores.{i}'), face(m, d, f'stores.{i}', 'x' if i < 2 else 'X'):
            w, h, l = m.w, m.h, m.l; n = len(kinds); L = [.10 + k * (h - .10) / n for k in range(n)]; c = 0x8f979a; N = max(1, round(w / 1.27)); m.cell = .2
            for q in range(N):
                with m.push((-w / 2 + (q + .5) * w / N, 0, 0)):
                    shelf(m, w / N, h, l, L, c, 'paint')
                    for k, y in enumerate(L): m.push((0, y, 0)); stock(m, w / N - .06, l, (h - .10) / n, kinds[(k + q) % n]); m.pop()
            m.cell = .14
def room_fore1(boat):
    m, d = start(boat, 1, -50.5, -38, (-2.8, 2.8), (0, -44), 25); m.air = [[-3.0, d.y, d.z0], [3.0, d.y + 2.5, d.z1]]; m.eye = [0, d.y + 1.5, -44]
    lining(m, d); ribs(m, d, bolts=False); deck(m, d, 0x59646a, 'sheet', mats=[(0, -49.55, 1.3, .7), (0, -38.45, 1.3, .6)], plates=[(0, -47, .9, .9), (0, -43.9, .9, .9)]); bulkhead(m, d, 0); bulkhead(m, d, 1); ladder(m, d); ladderrail(m, d, [(-.15, -40.12), (-1.04, -40.12), (-1.04, -39.08), (-.15, -39.08)])
    walls(m, d, 'fore', P_, W_, sides=dict(p=(P_, W_), s=(W_, P_), pa=(P_, P_), pb=(P_, P_), pc=(P_, P_), pd=(P_, W_), sa=(P_, P_), sb=(P_, P_), sc=(P_, P_)))
    office(m, d); washery(m, d); linen(m, d); provisions(m, d)
    with m.part('lockers.fore'), face(m, d, 'lockers.fore', 'Z'): lockers(m, m.w, m.h, m.l, 10, 1, 0x8c2a22, names=False); [m.word(t, .032, at=(-m.w / 2 + (k + .5) * m.w / 10, 1.15, m.l / 2 - .008), ink=0xf0ece0) for k, t in enumerate(('AIR', 'AIR', 'AIR', 'HOSE', 'FOAM', 'FOAM', 'HOSE', 'AIR', 'SUITS', 'SUITS'))]
    with m.part('lockers.escape'), face(m, d, 'lockers.escape', 'X'): lockers(m, m.w, m.h, m.l, 5, 1, 0xb0701c, names=False); [m.word('ESCAPE SUITS', .028, at=(-m.w / 2 + (k + .5) * m.w / 5, 1.25, m.l / 2 - .008), ink=INK_) for k in range(5)]
    way_out(m, 'fore', d.y) # the escape trunk in the crown (trunks.py)
    for t, r in (('loading', .5),): # and the hatch for loads: a ring with its lid
        z = -47.; y = 5.28
        with m.push((0, y, z)): m.turned([[r, .45], [r, 0], [r + .08, 0], [r + .08, .45]], 0xa2aaa0, 'paint', 40); m.turned([[0, .14], [r * .5, .15], [r - .05, .19], [r - .02, .19], [r - .02, .22]][::1], 0xb4b8b0, 'paint', 36); m.push((0, .15, 0), ('x', np.pi)); wheel(m, .17, K['red'], 5); m.pop(); [m.rod(.016, .03, K['steel'], n=6, at=((r + .05) * np.cos(a), -.02, (r + .05) * np.sin(a))) for a in np.arange(12) * np.pi / 6]
        with m.push((.0, 5.27, z - r - .13), ('x', np.pi / 2)): m.word('LOADING HATCH', .05, ink=0x8a1f18)
    pipes(m, d, [(-.72, d.y + 2.2, .026, 'CHILL WATER', ()), (.72, d.y + 2.2, .034, 'FIRE MAIN', (-44.9,)), (.64, d.y + 2.2, .018, 'HP AIR', ())])
    lamps(m, d, [(0, -49.2), (0, -45.68), (0, -44.4), (0, -40.2), (0, -38.9)], 1.0, .26, 1.0, 2.22); lamps(m, d, [(-1.45, -47.75), (-1.45, -44.7), (-1.45, -42.05), (1.75, -47.9), (1.75, -45.4), (1.75, -42.8), (1.75, -40.0)], 1.0, .26, 1.1, 2.10); lamps(m, d, [(s * 2.25, -38.95) for s in (-1, 1)], .5, .14, .7, 1.95) # the corners before the bulkhead
    for z, t, s in ((-46.95, "SHIP'S OFFICE", -1), (-44.1, 'LAUNDRY', -1), (-42.62, 'LINEN', -1), (-45.45, 'PROVISIONS', 1), (-41.62, 'SPARE PARTS', 1)): sign(m, d, s * .815, 1.62, z, 'X' if s < 0 else 'x', t, h=.036)
    with m.push((.82, d.y + .95, -47.9), ('y', -np.pi / 2)): hose(m)
    with m.push((.78, d.y + .06, -43.5), ('y', -np.pi / 2)): fireext(m)
    with m.push((-.82, d.y + 1.4, -48.55), ('y', np.pi / 2)): phone(m)
    with m.push((.82, d.y + 1.45, -42.6), ('y', -np.pi / 2)): notice(m, .8, .7, 'ESCAPE DRILL', 5)
    with m.part('plan.torpedo.1'): youarehere(m, 'torpedo.1', (-.824, d.y + 1.55, -46.0), np.pi / 2)
    lanterns(m, d, [(-.5, 1.9, d.z1 - .16, np.pi), (.5, 1.75, d.z0 + .16, 0)])
    with m.push((-.82, d.y + 1.5, -43.45), ('y', np.pi / 2)): soundphone(m, 'FORWARD', .9)
    with m.push((.82, d.y + 1.62, -49.35), ('y', -np.pi / 2)): alarms(m, .7)
    with m.push((.82, d.y + 1.42, -40.44), ('y', -np.pi / 2)): breakers(m, .34, .44, 'STORES', .8)
    with m.push((.82, d.y + 1.45, -48.75), ('y', -np.pi / 2)): papers(m, 2, ('STOWAGE', 'LIFTING'))
    with m.push((-.82, d.y + 1.42, -45.05 - .15), ('y', np.pi / 2)): papers(m, 1)
    overhead(m, d, [('detector', .25, -48.3), ('speaker', -.25, -45.9), ('detector', .25, -41.4)])
    with on(m, d.z1, -1, -1.15, 1.6, d.y, .11): mask(m)
    along(m, d, -.824, (-47.05, -45.25), (-44.18, -43.72), (-41.56, -41.1)); along(m, d, .824, (-49.1, -48.22), (-47.45, -46.55), (-45.55, -43.75), (-43.25, -41.58), (-40.55, -39.0))
    nightlights(m, d, [(2.5, -49.7), (-2.5, -49.7), (0, -50.0), (1.75, -46.9), (1.75, -44.3), (-1.3, -46.8), (-1.5, -43.3), (-1.5, -41.4)]); band(m, d, -.80, .80, -49.1, -38.9, 0x35495c); seams_(m, d, -.80, .80, (-48.1, -46.1, -44.7, -42.2), 0x3a4348)
    aged(m, d, 7); return m

# ---- forward, deck 2: berths, study, exercise
def rower(m, w, l):
    """A rowing machine along z: flywheel towards the bow, a seat that slides on a steel rail"""
    G = 0x23282b; m.box(.07, .07, l - .55, K['trim'], 'steel', r=.01, at=(0, .30, .18)); m.pipe([[-.22, .025, l / 2 - .06], [.22, .025, l / 2 - .06]], .025, G, 'plastic', 9); m.pipe([[0, .03, l / 2 - .06], [0, .30, l / 2 - .16]], .022, G, 'paint', 9); m.pipe([[-.24, .03, -l / 2 + .25], [.24, .03, -l / 2 + .25]], .025, G, 'plastic', 9); m.pipe([[0, .03, -l / 2 + .25], [0, .30, -l / 2 + .50]], .026, G, 'paint', 9)
    with m.push((0, .42, -l / 2 + .32), ('z', np.pi / 2)): m.turned([[0, -.07], [.24, -.07], [.26, -.05], [.26, .05], [.24, .07], [0, .07]], G, 'plastic', 34); [m.turned([[.20, q * .072], [.06, q * .073]][::q], 0x6a7276, 'grille', 28) for q in (-1, 1)]
    m.box(.16, .05, .12, G, 'plastic', r=.006, at=(0, .345, .25)); m.soft(.28, .06, .24, 0x15171a, 'vinyl', 2.6, 7, at=(0, .385, .25)); [(m.push((s * .11, .36, -.42), ('x', -.5)), m.box(.11, .02, .30, 0x15171a, 'rubber', r=.006), m.pop()) for s in (-1, 1)]; m.pipe([[-.13, .33, -.42], [.13, .33, -.42]], .012, K['trim'], 'steel', 8); m.box(.10, .34, .05, G, 'paint', r=.01, at=(0, .46, -l / 2 + .48)); m.pipe([[-.20, .60, -l / 2 + .62], [.20, .60, -l / 2 + .62]], .016, 0x8a6a3a, 'wood', 9); m.pipe([[0, .60, -l / 2 + .62], [0, .50, -l / 2 + .5]], .004, K['cable'], 'rubber', 5)
    m.pipe([[0, .5, -l / 2 + .3], [0, .72, -l / 2 + .38]], .014, G, 'plastic', 8); m.push((0, .70, -l / 2 + .42), ('x', -.3)); m.box(.16, .12, .03, 0x17191b, 'plastic', r=.01); m.screen('row', .11, .07, at=(0, .01, .0155)); m.pop()
def weights(m, w, h, l):
    for s in (-1, 1): m.box(.04, 1.0, .04, 0x23282b, r=.005, at=(s * (w / 2 - .03), .5, -.10)); m.box(.05, .04, l - .04, 0x23282b, r=.006, at=(s * (w / 2 - .03), .02, 0))
    for j, y in enumerate((.28, .62, .98)):
        m.push((0, y, .0), ('x', .18)); m.box(w - .05, .03, .22, 0x2b3134, r=.005); m.pop(); k = (5, 6, 7)[j]; r = (.075, .062, .05)[j]
        for q in range(k):
            x = -w / 2 + .12 + q * (w - .24) / (k - 1)
            for z in (-.09, .09): m.push((x, y + r + .02 - z * .18, z), ('x', np.pi / 2)); m.turned([[0, -.028], [r * .9, -.028], [r, -.018], [r, .018], [r * .9, .028], [0, .028]], 0x17191b, 'rubber', 6); m.pop()
            m.pipe([[x, y + r + .036, -.08], [x, y + r + .004, .08]], .013, K['steel'], 'polished', 8)
def cases(m, w, h, l, k):
    """Hard cases of a special team, strapped to the deck in layers"""
    C = [0x2f3528, 0x23282a, 0x4a4632]; y = 0.
    for j, hh in enumerate((.42, .36, .36, .30)):
        xs = ((-w / 4, w / 2), (w / 4, w / 2)) if (j + k) % 2 else ((0, w),)
        for x, ww in xs:
            with m.push((x, y, 0)):
                c = C[int(m.rnd.integers(3))]; m.box(ww - .02, hh - .003, l - .06 * (j % 2) - .03, c, 'plastic', r=.03, at=(0, hh / 2, 0)); z = l / 2 - .03 * (j % 2) - .014; m.box(ww - .01, .020, l - .06 * (j % 2) - .02, 0x16191a, 'rubber', r=.005, at=(0, hh * .62, 0))
                for q in np.linspace(-ww / 2 + .16, ww / 2 - .16, max(2, int(ww / .35))): m.box(.05, .08, .018, K['dark'], 'plastic', r=.004, at=(q, hh * .60, z + .006))
                m.pipe([[-.07, hh * .33, z], [-.07, hh * .33, z + .028], [.07, hh * .33, z + .028], [.07, hh * .33, z]], .009, K['dark'], 'plastic', 7, bend=.02); m.word(['DIVING', 'RADIO', 'ROPES', 'TEAM 3', 'MEDICAL', 'OPTICS'][int(m.rnd.integers(6))], .035, at=(ww * .28, hh * .28, z + .0035), ink=0xb8b49a)
        y += hh
    for q in (-w * .28, w * .28): m.box(.045, y + .01, .003, 0x8a5a1a, 'cloth', r=.001, at=(q, y / 2, l / 2 + .008)); m.box(.045, .004, l, 0x8a5a1a, 'cloth', r=.001, at=(q, y + .006, 0)); m.box(.07, .06, .02, K['steel'], 'steel', r=.004, at=(q, y * .55, l / 2 + .014))
def room_fore2(boat):
    m, d = start(boat, 2, -52, -38, (-4.0, 4.0), (0, -45), 26); m.eye = [0, d.y + 1.5, -44.5]; m.air = [[-4.4, d.y, -51], [4.4, d.y + 2.4, d.z1]]
    lining(m, d); ribs(m, d, bolts=False); deck(m, d, 0x66746c, 'sheet', mats=[(0, -38.45, 1.5, .7)], plates=[(0, -47, .9, .9)]); roof(m, d, girders=(-2.8, 2.8)); bulkhead(m, d, 1, doors=['torpedo-cruise']); ladder(m, d); ladderrail(m, d, [(-.15, -40.12), (-1.04, -40.12), (-1.04, -39.08), (-.15, -39.08)])
    walls(m, d, 'inner', W_, W_)
    with m.part('racks.bow'), face(m, d, 'racks.bow', 'Z'):
        w, h, l = m.w, m.h, m.l; n = 10; m.box(w, h, l - .03, K['cheek'], r=.006, at=(0, h / 2, -.015)); m.box(w, .09, .02, KICK, r=.003, at=(0, .045, l / 2 - .02))
        for k in range(n):
            with m.push((-w / 2 + (k + .5) * w / n, h / 2 + .03, l / 2 - .02)):
                W = w / n; m.box(W - .02, h - .1, .03, K['graphite'], r=.006); pull(m, W / 2 - .06, 0, .016, .2, True); m.word(f'ARRAY {k + 1:02d}', .034, at=(0, h / 2 - .12, .0162), ink=0xd8dcd8)
                if k % 3 == 2: m.box(W - .16, .9, .004, 0x15191c, 'grille', r=.001, at=(0, -.2, .016)); m.box(W - .16, .30, .004, 0x0b1216, 'gloss', r=.001, at=(0, .52, .016)); [m.dot([0x59e08a, 0x59e08a, 0x59e08a, 0xffb340][int(m.rnd.integers(4))], .004, at=(-.18 + (i % 9) * .045, .44 + .05 * (i // 9), .0185)) for i in range(36)]
                else: m.box(W - .16, 1.3, .004, 0x15191c, 'grille', r=.001, at=(0, -.05, .016)); [m.dot([0x59e08a, 0xffb340][int(m.rnd.random() < .2)], .004, at=(-W * .3 + i * .03, h / 2 - .17, .0165)) for i in range(5)]
    for s in (-1, 1): # a plain panel beside them to the hull, so that nobody gets behind
        R = d.R(-51.04) - .08; a, b = sorted((s * 3.46, s * float(np.sqrt(R * R - (d.y + 1) ** 2)))); m.grid((a, d.y, -51.04), (b - a, 0, 0), (0, d.top - d.y, 0), PALEW, 'paint')
    m.box(7.04, .07, .03, K['trim'], 'steel', r=.004, at=(0, d.y + 1.965, -51.045)); m.grid((-3.5, d.y + 1.98, -51.04), (7.0, 0, 0), (0, d.top - d.y - 1.98, 0), PALEW, 'paint')
    for i in range(5): berth(m, d, f'bunk.d2.torpedo.port.{i}', 'X', backs=True); berth(m, d, f'bunk.d2.torpedo.star.{i}', 'x', backs=True)
    for i in range(2):
        berth(m, d, f'bunk.d2.guests.{i}', 'x')
        with m.part(f'study.{i}'), face(m, d, f'study.{i}', 'Z'): booth(m, m.w, m.l, OAK, 0x1f3a52, used=0., things=False)
        x, y, z = (d.parts[f'study.{i}']['box'][q] for q in range(3)); x0 = x; top = d.y + .76
        with m.push((x0 - .30, top, z + .10), ('y', np.pi * 0 + .05)): laptop(m, f'study.{i}')
        with m.push((x0 + .30, top, z - .12), ('y', 2.9)): book(m, .2, .27, .03, 0x5a1f22); m.push((.02, .03, .01), ('y', .2)); book(m, .17, .24, .025, 0x1f3350); m.pop()
        with m.push((x0 + .12, top, z + .2)): mug(m)
        if i: # a game of chess
            with m.push((x0 + .42, top + .002, z + .12)): m.box(.30, .012, .30, 0x6a4424, 'wood', r=.003, at=(0, .006, 0)); [m.box(.034, .0012, .034, 0xb09a70, 'wood', r=.0002, at=(-.119 + a * .034, .0125, -.119 + b * .034)) for a in range(8) for b in range(8) if (a + b) % 2]; [m.turned([[0, 0], [.011, 0], [.011, .004], [.006, .012], [.005, .026], [.008, .03], [.006, .040], [0, .043]], c, 'gloss', 9, at=(-.119 + a * .034, .0128, -.119 + b * .034)) for a, b, c in [(q, 1, 0x1c1512) for q in (0, 1, 2, 5, 6, 7)] + [(q, 0, 0x1c1512) for q in (0, 2, 3, 4, 7)] + [(3, 3, 0x1c1512), (4, 4, 0xb8a27a), (5, 5, 0xb8a27a)] + [(q, 6, 0xb8a27a) for q in (0, 1, 2, 3, 6, 7)] + [(q, 7, 0xb8a27a) for q in (0, 3, 4, 5, 7)]]
        with m.part(f'kit.{i}'), face(m, d, f'kit.{i}', 'x'): cases(m, m.w, m.h, m.l, i)
    with m.part('study.books'), face(m, d, 'study.books', 'X'):
        w, h, l = m.w, m.h, m.l; L = (.10, .44, .78, 1.12, 1.46); shelf(m, w, h, l, L, OAK, 'wood')
        for y in L:
            x = -w / 2 + .05
            while x < w / 2 - .10: t = m.rnd.uniform(.022, .05); hh = m.rnd.uniform(.18, .26); m.box(t - .002, hh, l - .08, int(m.rnd.choice([0x1f3350, 0x5a1f22, 0x234a36, 0x6b5a3a, 0x202326, 0xa9a08a, 0x8a4a1c])), 'plastic', r=.003, at=(x + t / 2, y + hh / 2, 0)); x += t if m.rnd.random() > .05 else .12
    with m.part('gym.bike'), face(m, d, 'gym.bike', 'Z'): bicycle(m)
    with m.part('gym.row'), face(m, d, 'gym.row', 'Z'): rower(m, m.w, m.l)
    with m.part('gym.rack'), face(m, d, 'gym.rack', 'x'): weights(m, m.w, m.h, m.l)
    tiles(m, d, -2.74, -1.05, -44.75, -40.95, 0x2a2f31, 'studs')
    with m.push((-2.742, d.y + 1.45, -42.2), ('y', np.pi / 2)): mirror_(m, 1.5, .9)
    with m.push((-2.742, d.y + 1.62, -47.6), ('y', np.pi / 2)): telly(m, 'study', .95, .54)
    with m.push((-2.742, d.y + 1.55, -45.85), ('y', np.pi / 2)): notice(m, .8, .7, 'QUALIFY', 6)
    for s, n in ((-1, 'port'), (1, 'star')):
        with m.part(f'rams.bow.{n}'): x, y, z, w, h, l = d.box(f'rams.bow.{n}'); m.box(w, h * .5, l, K['cheek'], r=.02, at=(x, y, z)); m.pipe([[x, y + h * .25 + .07, z - l / 2 + .06], [x, y + h * .25 + .07, z + l / 2 - .06]], .07, K['steel'], 'polished', 14); m.pipe([[x - s * (w / 2 + .05), y - h * .12, z - l * .34], [x - s * (w / 2 + .05), y - h * .12, z + l * .34]], .05, 0x6a7276, 'paint', 12); [m.box(.13, .13, .04, K['cheek'], r=.006, at=(x - s * (w / 2 + .03), y - h * .12, z + q * l * .34)) for q in (-1, 1)]; [m.pipe([[x - s * (w / 2 + .05), y - h * .12 + .04, z + q * l * .25], [x - s * (w / 2 + .05), y + .0, z + q * l * .25], [x - s * (w / 2 - .02), y + .0, z + q * l * .25]], .012, K['brass'], 'steel', 7, bend=.02) for q in (-1, 1)]
    y = d.top - .28; pipes(m, d, [(.30, y + .05, .030, 'FRESH WATER', ()), (.52, y + .05, .034, 'FIRE MAIN', (-45.1, -49.6)), (.42, y + .05, .02, 'HYDRAULIC', ())]); tray(m, d, -.85, d.top - .17, .36, 8, z1=-40.35); tray_end(m, d, -.85, d.top - .17, .36, -40.35); [duct(m, d, s * 3.15, d.top - .15, .30, .20, outlets=(-48.6, -45.0, -42.0)) for s in (-1, 1)]
    lamps(m, d, [(0, z) for z in (-50.2, -48.4, -45.6, -43.2, -40.9, -38.8)], 1.0, .26, 1.0, 2.16); lamps(m, d, [(-1.9, -47.6), (-1.9, -45.9), (-1.9, -42.6), (1.75 - .35, -44.0)], .95, .26, .85, 2.16); lamps(m, d, [(s * 3.2, z) for s in (-1, 1) for z in (-49.5, -46.6, -43.7, -41.2)], .9, .18, .9, 2.14); lamps(m, d, [(s * 4.75, z) for s in (-1, 1) for z in (-49.6, -46.4, -43.2, -40.0)], .8, .14, .8, 2.06); [flank(m, d, s, [(1.78, 5), (1.58, (.022, K['steel'])), (1.46, (.03, 0xb9bba9))], z0=-50.3, z1=-38.8, clusters=[z + .75 for z in d.frames if z < -40][1::3], at=1.05, seed=31) for s in (-1, 1)] # the ways along the hull, behind the furniture
    lanterns(m, d, [(-.86, 1.85, d.z1 - .16, np.pi), (2.7, 1.85, -51.0, 0)])
    with on(m, d.z1, -1, .80, .12, d.y, .18): fireext(m)
    with on(m, d.z1, -1, .82, 1.35, d.y, .11): phone(m)
    with on(m, d.z1, -1, -1.5, 1.6, d.y, .0): mask(m)
    with on(m, d.z1, -1, 1.5, 1.0, d.y, .0): hose(m)
    with m.part('plan.torpedo.2'): youarehere(m, 'torpedo.2', (2.15, d.y + 1.55, d.z1 - .1125), np.pi)
    overhead(m, d, [('manifold', s * 1.35, z) for s in (-1, 1) for z in (-49.3, -46.3, -43.4)] + [('speaker', .2, -47.0), ('speaker', -2.2, -43.6), ('detector', .2, -49.3), ('detector', .2, -42.1), ('junction', 1.7, -45.0, ((1.0, 0), (-1.0, 0), (0, .7))), ('junction', -1.8, -48.9, ((-.8, 0), (.7, 0))), ('sprinkler', .22, -46.3), ('sprinkler', .22, -43.9), ('sprinkler', 1.9, -47.9)])
    rows(m, d, [(-1.36, 'lines'), (1.02, 'cables'), (1.46, 'conduit'), (-2.46, 'cables'), (2.62, 'lines')], seed=5)
    for z in (-48.18, -45.18, -42.18): harness(m, d, -2.6, 2.6, z, 5)
    with m.push((-2.742, d.y + 1.28, -46.9), ('y', np.pi / 2)): socket(m, .95)
    with m.push((-2.742, d.y + 1.28, -48.35), ('y', np.pi / 2)): socket(m, .95)
    with on(m, d.z1, -1, -.86, 1.35, d.y, .112): switch(m, .9)
    for x, z in ((-3.5, -46.1), (3.5, -44.2), (3.5, -49.9), (-3.5, -41.6), (3.4, -47.3), (-3.45, -49.1)): things_at_foot(m, x * .96, d.y, z, np.sign(x) * 1.5)
    over(m, d, *[((x, -50.15), (x, -40.75)) for x in (-.72, .72)], ((-3.3, -50.45), (3.3, -50.45)), ((-4.2, -39.6), (-1.35, -39.6)), ((.55, -39.6), (4.2, -39.6))); [handrail(m, [s * 4.412, d.y + 1.0, -50.3], [s * 4.412, d.y + 1.0, -40.5], (s, 0, 0), .050) for s in (-1, 1)]
    nightlights(m, d, [(1.3, -47.4), (-.5, -42.4), (1.5, -50.6), (-1.5, -50.6), (1.5, -44.9), (0, -38.5)] + [(s * 3.15, z) for s in (-1, 1) for z in (-48.1, -45.2, -42.5)]); seams_(m, d, -1.0, 2.7, (-49.3, -45.9, -43.8, -41.2), 0x46524b)
    air(m, 0, d.top - .28, -44.4); aged(m, d, 7); return m
ROOMS = {'bunks': room_bunks, 'lobby': room_lobby, 'cabins': room_cabins, 'mess': room_mess, 'torpedo.1': room_fore1, 'torpedo.2': room_fore2}
