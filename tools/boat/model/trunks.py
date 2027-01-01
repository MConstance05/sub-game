# The ways out of the boat: the two escape trunks, the trunk up into the sail, and the foot of the sail with its door, its masts and the ladder to the bridge. Each trunk is a small chamber between two
# hatches, wide enough for the lower lid to stand up in. What moves is a piece of its own (src/dev/aboard/deck.js turns it): hatch.<trunk>.low and .top, the wheels on them, the ladder that comes down
# into the room, the door of the sail and the flap in the floor of the bridge. `way_out` draws the same hatch as it is seen from the room below.
#   Lids are drawn in halves: each room has the side it sees, so that it gets its own light and no two faces lie in one place.
import numpy as np
from kit import unit, rounded
from parts import Room, K, light, lantern, wheel, gauge, valve, phone, flange

WAYS = dict(fore=dict(z=-42.5, low=5.30, top=6.87, r=.92, neck=.61, room='ESCAPE TRUNK', word='FWD ESCAPE TRUNK'), aft=dict(z=29.2, low=5.17, top=6.87, r=.92, neck=.61, room='ESCAPE TRUNK', word='AFT ESCAPE TRUNK'), sail=dict(z=-18.9, low=5.47, top=7.95, r=.80, neck=.48, room='SAIL TRUNK', word='SAIL TRUNK')) # z of the middle; heights of the two hatches; radius of the chamber and of the upper way through
CLEAR = dict(fore=.52, aft=.52, sail=.44); WALL, DARK, STEEL, LID, SEAT = 0xb9c0b4, 0x3b4246, K['steel'], 0xc3c8bd, 0x2a2d2f; RUNG = .29
HINGE = .07 # how far behind the edge of a lid its hinge lies

def cut_round(m, x, z, r, y):
    """Takes away what was drawn so far inside an upright tube above y: lagging and frames where a hatch goes through. Its ragged edge belongs behind a ring"""
    n = 0
    for i, (P, F) in enumerate(zip(m.P, m.F)): c = P[F - n].mean(1); keep = (np.hypot(c[:, 0] - x, c[:, 2] - z) > r) | (c[:, 1] < y); m.F[i] = F[keep]; n += len(P)
def dogs(m, r, y, n, up): # the claws that hold a lid on its seat, and the rods that move them
    for a in np.arange(n) * 2 * np.pi / n + .26:
        with m.push((0, y, 0), ('y', a)): m.box(.11, .03, .05, STEEL, 'steel', r=.005, at=(r - .03, up * .022, 0)); m.pipe([[.10, up * .05, 0], [r - .08, up * .03, 0]], .009, STEEL, 'steel', 6, step=1)
def lid(m, r, y, up, col=LID): # one half of a lid: up 1 is its upper side, -1 its lower one
    p = [[0, .075], [r * .35, .07], [r * .72, .05], [r - .03, .022], [r, .016], [r, 0]]; prof = [[a, y + up * b] for a, b in p]; m.turned(prof[::-1] if up > 0 else prof, col, 'paint', 44, sharp=50)
    m.turned([[r - .055, y + up * .0185], [r - .05, y + up * .030], [r - .03, y + up * .030], [r - .025, y + up * .0185]][::-1 if up > 0 else 1], SEAT, 'rubber', 44) if up < 0 else None
def hinge(m, r, y, up): # two arms and the spring that carries most of the weight
    for s in (-.16, .16): m.box(.05, .035, .24, STEEL, 'steel', r=.006, at=(s, y + up * .045, r - .04)); m.rod(.026, .05, STEEL, 'steel', 12, at=(s, y - .02, r + HINGE))
def ladder(m, y0, y1, z, feet=False, half=.17): # two stringers and round rungs with a rough skin
    for s in (-half, half): m.box(.028, y1 - y0, .05, K['yellow'], 'paint', r=.005, at=(s, (y0 + y1) / 2, z))
    for y in np.arange(y0 + .16, y1 - .03, RUNG): m.pipe([[-half, y, z], [half, y, z]], .0125, STEEL, 'steel', 8, step=1, caps=False); m.pipe([[-half + .03, y, z], [half - .03, y, z]], .0145, K['dark'], 'tread', 8, step=1)
    if feet: [m.box(.05, .03, .09, K['dark'], 'rubber', r=.006, at=(s, y0 + .006, z)) for s in (-half, half)]

def way_out(m, k, floor=2.9):
    """The hatch in the ceiling of a room, from below: instead of what was drawn there before. Call it after lining, frames and pipes"""
    w = WAYS[k]; r, y, z = CLEAR[k], w['low'], w['z']; out = r + .15; cut_round(m, 0, z, r + .08, y - .02)
    with m.part(f'trunk.{k}'), m.push((0, 0, z)):
        m.turned([[r, y - .02], [out, y - .02], [out + .012, y - .008], [out + .012, y + .72]], 0xb9a23a, 'paint', 48); m.turned([[r, y + .012], [r, y - .02]], STEEL, 'steel', 48)
        for a in np.arange(16) * np.pi / 8 + .2: m.rod(.011, .016, STEEL, 'steel', 6, at=(np.cos(a) * (r + .085), y - .036, np.sin(a) * (r + .085)))
        [m.pipe([[s * .17, y - .01, -r - .04], [s * .17, y - .17, -r - .03], [s * .07, y - .17, -r - .03]], .012, K['yellow'], 'steel', 7, bend=.03) for s in (-1, 1)]
        with m.push((0, y + .10, out + .016)): m.box(.46, .07, .004, K['white'], 'plastic', r=.001); m.word(w['room'], .045, at=(0, 0, .003), ink=0x15181a)
        with m.push((out - .05, y - .026, 0), ('x', np.pi / 2)): m.box(.09, .16, .006, K['white'], 'plastic', r=.001); m.word('SHUT', .018, at=(0, .05, .004), ink=0x1e5a33); m.word('BEFORE', .014, at=(0, .0, .004), ink=0x15181a); m.word('DIVING', .014, at=(0, -.04, .004), ink=0x15181a)
        with m.push((-(out + .055), y + .03, 0)): m.box(.085, .05, .22, STEEL, 'paint', r=.008); m.push((0, -.0265, 0), ('x', np.pi / 2)); m.lamp('low', .05, .17, .8); m.pop() # a small lamp on the collar, red at night and from its own battery in an emergency: the way out is found from below
        with m.mover(f'hatch.{k}.low', (0, y, r + HINGE), (1, 0, 0), turn=1.62): lid(m, r - .006, y + .004, -1); dogs(m, r, y - .03, 8, -1); hinge(m, r, y - .01, -1)
        with m.mover(f'wheel.{k}.low', (0, y, 0), (0, 1, 0), with_=f'hatch.{k}.low'), m.push((0, y - .135, 0)): wheel(m, .17, K['red'], 5); m.rod(.022, .07, STEEL, 'steel', 12)
        with m.mover(f'ladder.{k}', (0, 0, 0), (0, 1, 0), hidden=True): ladder(m, floor + .01, y + .18, -r + .07, feet=True)

def chamber(boat, k):
    """A trunk from the lower hatch to the upper one"""
    w = WAYS[k]; r, n, y0, y1, z, c = w['r'], w['neck'], w['low'], w['top'], w['z'], CLEAR[k]; roof = y1 - .25 if k != 'sail' else y1 - .30; m = Room(cell=.09, seed=11); m.boat = boat; m.air = [[-r, y0 + .05, z - r], [r, roof, z + r]]; m.eye = [0, (y0 + roof) / 2, z]; H = roof - y0
    with m.part(f'trunk.{k}'), m.push((0, 0, z)):
        # floor round the lower hatch, wall, roof and neck, all seen from inside
        m.turned([[r - .07, y0 + .03], [c + .07, y0 + .03], [c + .06, y0 + .055], [c, y0 + .055], [c, y0 + .004]], 0x59625f, 'paint', 64); m.turned([[r - .05, roof], [r, roof - .05], [r, y0 + .42]], WALL, 'paint', 64); m.turned([[r, y0 + .42], [r, y0 + .10], [r - .012, y0 + .062], [r - .036, y0 + .038], [r - .07, y0 + .03]], 0x87948a, 'paint', 64) # darker below the first hoop, and hollow at the foot: floor and wall have the same corners, or a black ring runs between them
        m.turned([[n, y1 - .02], [n, roof - .02], [n + .012, roof], [r - .05, roof]], WALL, 'paint', 56); m.turned([[n + .05, y1 - .012], [n, y1 - .02]], STEEL, 'steel', 56)
        for y in (y0 + .42, y0 + .92, *([y0 + 1.42] if k == 'sail' else [])): m.turned([[r, y + .035], [r - .045, y + .03], [r - .045, y - .03], [r, y - .035]], 0xa9b1a5, 'paint', 64); [m.turned([[r, y + q + .008], [r - .006, y + q + .004], [r - .006, y + q - .004], [r, y + q - .008]], 0xa9b1a5, 'paint', 64) for q in (-.043, .043)] # stiffening hoops and their welds
        for a in np.arange(5) * .9 + .6: m.rod(.022, .012, DARK, 'grille', 14, at=(np.cos(a) * (r - .14), y0 + .031, np.sin(a) * (r - .14))) # drains
        m.turned([[c + .10, y0 + .0305], [c + .10, y0 + .032], [r - .09, y0 + .032], [r - .09, y0 + .0305]][::-1], DARK, 'tread', 56, arc=(np.pi * 1.15, np.pi * 1.85)) # a rough strip to stand on, before the ladder
        m.turned([[n + .018, roof + .001], [n + .018, roof - .014], [n + .112, roof - .014], [n + .116, roof + .001]], 0xa9b1a5, 'paint', 64); [m.rod(.011, .014, STEEL, 'steel', 6, at=(np.cos(a) * (n + .066), roof - .027, np.sin(a) * (n + .066))) for a in np.arange(24) * np.pi / 12 + .13]
        ladder(m, y0 + .10, y1 - .06, -n + .09); [m.box(.02, .03, r - n + .05, STEEL, 'steel', r=.004, at=(s * .17, y, -(r + n - .1) / 2)) for s in (-1, 1) for y in (y0 + .35, roof - .22)]
        for s in (-1, 1): m.pipe([[s * .30, roof - .55, -r + .01], [s * .30, roof - .55, -r + .09], [s * .30, roof - .12, -r + .09], [s * .30, roof - .12, -r + .01]], .014, K['yellow'], 'steel', 8, bend=.04)
        # Flooding, draining and blowing it: three pipes with their valves to starboard, a gauge, the phone, and the lamps
        def at(a, y, out=.0): return m.push(((r - out) * np.sin(a), y, -(r - out) * np.cos(a)), ('y', -a)) # a: round from the bow over starboard; its +z looks into the chamber
        def on_wall(pts, rr, col, surf='rubber', out=.02): m.pipe([[(r - out) * np.sin(a), y, -(r - out) * np.cos(a)] for a, y in pts], rr, col, surf, 7, bend=.03) # a cable along the wall: (angle, height)
        for a in (2.72, -2.80): m.sweep([[.007, 0], [0, .005], [-.007, 0]], [[(r - .0005) * np.sin(a + .004 * np.sin(y * 31)), y, -(r - .0005) * np.cos(a + .004 * np.sin(y * 31))] for y in np.linspace(y0 + .47, roof - .06, 22)], WALL, closed=False, up=(-np.sin(a), 0, np.cos(a))) # the welds that close its plates
        for j, (a, name, col) in enumerate(((1.15, 'FLOOD', 0x2f5c45), (1.50, 'DRAIN', 0x7c8486), (1.85, 'BLOW', 0x2f4d68))):
            with at(a, y0 + .68): m.pipe([[0, -.62, .07], [0, H - .675, .07]], .020, col, 'paint', 12, caps=False); m.turned([[.021, H - .71], [.045, H - .705], [.045, H - .679]], STEEL, 'steel', 14, at=(0, 0, .07)); [m.box(.06, .02, .08, STEEL, 'steel', r=.003, at=(0, q, .035)) for q in (-.45, .12)]; m.push((0, -.12, .07), ('x', -np.pi / 2)); valve(m, .020, col, K['red'] if j else 0x2f5c45); m.pop()
            with at(a + .125, y0 + .68, .008): m.box(.10, .036, .003, K['white'], 'plastic', r=.001); [m.rod(.003, .002, STEEL, 'steel', 6, at=(q, 0, .0015)) for q in (-.044, .044)]; m.word(name, .020, at=(0, 0, .0022), ink=0x15181a)
        with at(2.36, y0 + .67, .012): m.box(.17, .17, .03, 0x6d7672, 'paint', r=.01, at=(0, 0, .0)); m.push((0, 0, .018)); gauge(m, .060, turn=.15, name='BAR'); m.pop()
        with at(-1.25, y0 + .67, .012): m.box(.20, .30, .03, 0x6d7672, 'paint', r=.01); m.push((0, 0, .018)); phone(m, cord=False); m.pop()
        with at(-1.75, y0 + .67, .012): m.box(.30, .22, .005, K['white'], 'plastic', r=.001); m.word(w['word'], .020, at=(0, .075, .004), ink=0x8a1f18); [m.word(t, .0135, at=(0, .035 - i * .028, .004), ink=0x15181a) for i, t in enumerate(('1 SHUT LOWER HATCH', '2 LEVEL WITH THE SEA', '3 OPEN UPPER HATCH', '4 SHUT IT BEHIND YOU'))]
        for a in (.72, -.78, *((2.9,) if k == 'sail' else ())):
            with at(a, roof - .20, .05), m.push((0, 0, 0), ('x', -np.pi / 2)): light(m, .34, .11, power=1.1)
        # Cables: between the lamps behind the ladder, and from a box on the wall to what needs current. They end at the side of a thing, never in its face
        edge = .068 / r; arc = lambda a, b, y: [(q, y) for q in np.linspace(a, b, 9)]; on_wall(arc(-.78 + edge, .72 - edge, roof - .08), .008, K['cable']); [m.push(((r - .012) * np.sin(a), roof - .08, -(r - .012) * np.cos(a)), ('y', -a)) and (m.box(.018, .03, .024, STEEL, 'steel', r=.003), m.pop()) for a in (-.45, 0., .42)]
        with at(2.66, roof - .17, .03): m.box(.13, .15, .06, 0x6d7672, 'paint', r=.008); m.box(.115, .135, .006, 0x7c8681, 'paint', r=.002, at=(0, 0, .032)); [m.rod(.005, .004, STEEL, 'steel', 6, at=(a, b, .035)) for a in (-.046, .046) for b in (-.056, .056)]; [m.rod(.012, .022, K['brass'], 'steel', 8, at=(q, -.097, 0)) for q in (-.035, .035)]; m.box(.06, .016, .001, K['white'], 'plastic', r=.0004, at=(0, .02, .0358)); m.word('24 V', .010, at=(0, .02, .0365), ink=0x15181a)
        for q, a, y in ((-.035, 2.36, y0 + .765), (.035, 3.02, y0 + .735)): b = 2.66 + q / r; on_wall([(b, roof - .25), (b, y + .09), (a, y + .09), (a, y)], .006, K['cable'], out=.056) # over the hoop
        on_wall(arc(.72 + edge, 2.66 - .07 / r, roof - .08), .008, K['cable'])
        deep = .13 if k != 'sail' else .085 # bag with the escape suits, strapped to the wall
        with at(-2.34, y0 + .67, deep / 2 + .012): m.soft(.30, .36, deep, 0xb5501c, 'cloth', 4, 9); [m.box(.028, .375, deep + .006, K['dark'], 'cloth', r=.006, at=(q, 0, 0)) for q in (-.085, .085)]; [m.box(.036, .03, .006, STEEL, 'steel', r=.002, at=(q, .03, deep / 2 + .005)) for q in (-.085, .085)]; m.box(.11, .045, .002, K['white'], 'plastic', r=.0006, at=(0, .09, deep / 2 + .002)); m.word('ESCAPE SUITS', .012, at=(0, .09, deep / 2 + .0035), ink=0x8a1f18)
        with at(3.02, y0 + .64, .06): lantern(m)
        # Lower hatch from above, standing up towards the stern when it is open
        with m.mover(f'hatch.{k}.low', (0, y0, c + HINGE), (1, 0, 0), turn=1.62): lid(m, c - .006, y0 + .008, 1); hinge(m, c, y0 + .012, 1); m.pipe([[-.13, y0 + .05, -c + .16], [-.13, y0 + .12, -c + .16], [.13, y0 + .12, -c + .16], [.13, y0 + .05, -c + .16]], .011, K['yellow'], 'steel', 8, bend=.03)
        with m.mover(f'wheel.{k}.low', (0, y0, 0), (0, 1, 0), with_=f'hatch.{k}.low'), m.push((0, y0 + .125, 0)): wheel(m, .15, K['red'], 5)
        # Upper hatch from below
        back = n + HINGE if k == 'sail' else .692; yh = y1 - .030 if k != 'sail' else y1 - .012
        with m.mover(f'hatch.{k}.top', (0, y1, back), (1, 0, 0), turn=1.75): lid(m, n - .004, yh, -1); dogs(m, n + .01, yh - .03, 8, -1)
        with m.mover(f'wheel.{k}.top', (0, y1, 0), (0, 1, 0), with_=f'hatch.{k}.top'), m.push((0, yh - .135, 0)): wheel(m, .16, K['red'], 5); m.rod(.022, .07, STEEL, 'steel', 12)
    return m

# ---- the foot of the sail
FLOOR, CEIL, Z0, Z1, DOOR = 7.9, 12.24, -20.15, -12.75, -13.3
def half(boat, y, z): # half the width of the sail outside, as hull.py and deckshape.js have it
    s = boat['sail']; k = np.clip((y - 6.9) / (s['top'] - 6.9), 0, 1); bow = s['from'] + .55 * k ** 1.5 - 1.55 * np.clip(1 - (y - 6.7) / 2.1, 0, 1) ** 2.4; end = s['to'] - .75 * k ** 1.3; q = np.clip((z - bow) / (end - bow), 0, 1); f = np.where(q < .3, np.sqrt(np.maximum(0, 1 - np.abs(1 - q / .3) ** 2.3)), 1 - .93 * np.clip((q - .3) / .7, 0, 1) ** 3.4); return s['wide'] * (1 - .1 * k) * f
def sail(boat):
    m = Room(cell=.13, seed=12); m.boat = boat; m.air = [[-1.2, FLOOR + .02, Z0 + .05], [1.2, CEIL - .05, Z1 - .05]]; m.eye = [.8, 9.6, -16.4]; skin = .085; W, IN = 0xa7aea6, 0x8d958f
    def wall(s): # the inner side of its plates, with the opening of the door to starboard
        zs, ys = np.arange(Z0, Z1 + .001, .10), np.concatenate([[FLOOR - .31], np.linspace(FLOOR - .02, CEIL + .02, 40)]); zs = np.where(np.abs(np.abs(zs - DOOR) - .35) < .01, DOOR + np.sign(zs - DOOR) * .40, zs); Z, Y = np.meshgrid(zs, ys); X = (half(boat, Y, Z) - skin) * s; P = np.stack([X, Y, Z], -1); N = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))); N *= np.sign(-s * N[..., :1]); i = np.arange(Z.size).reshape(Z.shape); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); c = P.reshape(-1, 3)[q].mean(1)
        if s > 0: q = q[~((np.abs(c[:, 2] - DOOR) < .38) & (c[:, 1] > FLOOR - .02) & (c[:, 1] < FLOOR + 1.775))]
        f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); V = P.reshape(-1, 3); n = np.cross(V[f[0, 1]] - V[f[0, 0]], V[f[0, 2]] - V[f[0, 0]]); m.add(P, N, np.stack([Z, Y], -1), f if n @ N.reshape(-1, 3)[f[0, 0]] > 0 else f[:, ::-1], W, 'paint')
    with m.part('sail'):
        for s in (-1, 1):
            wall(s)
            for z in np.arange(Z0 + .55, Z1, .72): # frames, and stringers between them
                if s > 0 and abs(z - DOOR) < .55: continue
                y = np.linspace(FLOOR, CEIL, 14); path = np.stack([(half(boat, y, z) - skin) * s, y, np.full(14, z)], -1); m.sweep([[-.006, 0], [.006, 0], [.006, .07], [-.006, .07]], path, W, up=(-s, 0, 0)); m.sweep([[-.035, .07], [.035, .07], [.035, .080], [-.035, .080]], path, W, up=(-s, 0, 0))
            for y in (9.9, 11.0): z = np.linspace(Z0, Z1, 20); m.sweep([[-.005, 0], [.005, 0], [.005, .05], [-.005, .05]], np.stack([(half(boat, y, z) - skin) * s, np.full(20, y), z], -1), W, up=(-s, 0, 0))
        for z, g in ((Z0, 1), (Z1, -1)): b = float(half(boat, 8.2, z)) + .05; m.grid((-b * g, FLOOR - .31, z), (2 * b * g, 0, 0), (0, CEIL - FLOOR + .33, 0), W, 'paint') # down to the plate under the grating
        # Standing floor: a grating of flat bars over the dark of the casing, a plate round the hatch
        hatch = lambda p: np.hypot(p[0], p[2] + 18.9) < .55; m.grid((-1.5, FLOOR - .30, Z1), (3, 0, 0), (0, 0, Z0 - Z1), 0x23282a, 'paint', hole=hatch)
        for z in np.arange(Z0 + .03, Z1, .045):
            b = float(half(boat, FLOOR, z)) - skin - .01; gap = np.sqrt(max(0, .60 ** 2 - (z + 18.9) ** 2)); [m.box(x1 - x0, .03, .006, 0x565f62, 'steel', r=0, at=((x0 + x1) / 2, FLOOR - .016, z), skip='y') for x0, x1 in (((-b, -gap), (gap, b)) if gap else ((-b, b),))]
        for x in np.arange(-1.3, 1.31, .2): [m.box(.006, .028, z1 - z0, 0x565f62, 'steel', r=0, at=(x, FLOOR - .018, (z0 + z1) / 2), skip='y') for z0, z1 in (((Z0, -19.5), (-18.3, Z1)) if abs(x) < .6 else ((Z0, Z1),))]
        m.grid((-1.45, CEIL, Z0), (2.9, 0, 0), (0, 0, Z1 - Z0), W, 'paint', hole=lambda p: abs(p[0]) < .36 and abs(p[2] + 18.9) < .36); [m.box(.07, .12, Z1 - Z0, W, r=.006, at=(x, CEIL - .06, (Z0 + Z1) / 2), skip='Y') for x in (-.62, .62)]; [m.box(1.3, .10, .05, W, r=.006, at=(0, CEIL - .05, z), skip='Y') for z in (-19.35, -18.45)]
        [m.box(*q, STEEL, 'steel', r=.003, at=p) for q, p in (((.72, .10, .02), (0, CEIL - .03, -19.26)), ((.72, .10, .02), (0, CEIL - .03, -18.54)), ((.02, .10, .72), (.36, CEIL - .03, -18.9)), ((.02, .10, .72), (-.36, CEIL - .03, -18.9)))]
        # Masts in their wells, with bearings, and a rail before them
        for q in boat['masts']:
            r = q['r'] + .045; z = q['at'][1]; m.turned([[r, FLOOR - .28], [r, CEIL + .01]], 0x757e80, 'paint', 30, at=(0, 0, z)); [m.turned([[r, y - .07], [r + .035, y - .065], [r + .035, y + .065], [r, y + .07]], 0x5f686a, 'paint', 30, at=(0, 0, z)) for y in (FLOOR + .10, 9.55, 11.2)]; [m.rod(.010, .014, STEEL, 'steel', 6, at=((r + .02) * np.cos(a), y + .065, z + (r + .02) * np.sin(a))) for y in (FLOOR + .10, 9.55, 11.2) for a in np.arange(8) * np.pi / 4]
            with m.push((r + .004, 9.9, z), ('y', np.pi / 2)): m.box(.15, .06, .004, K['white'], 'plastic', r=.001); m.word(dict(radar='RADAR', radio='RADIO', snorkel='AIR MAST').get(q['id'], 'PERISCOPE ' + q['id'][-1].translate({48: '1', 49: '2'})), .026, at=(0, 0, .003), ink=0x15181a)
        m.pipe([[.47, FLOOR, -18.02], [.47, FLOOR + 1.0, -18.02], [.47, FLOOR + 1.0, -12.95], [.47, FLOOR, -12.95]], .019, K['yellow'], 'steel', 10, bend=.06); [m.pipe([[.47, FLOOR, z], [.47, FLOOR + .99, z]], .015, K['yellow'], 'steel', 8) for z in (-16.45, -15.35, -14.2)]; m.pipe([[.47, FLOOR + .52, -18.0], [.47, FLOOR + .52, -12.97]], .012, K['yellow'], 'steel', 8)
        # Pipes and cables up along port, where nobody walks
        for j, (x, rr, c) in enumerate(((-.62, .045, 0x757e80), (-.74, .028, 0x2f5c45), (-.84, .022, 0x2f4d68))): m.pipe([[x, FLOOR - .28, -18.0 + j * .03], [x, 11.6 - j * .2, -18.0 + j * .03], [x, 11.6 - j * .2, Z1 + .01]], rr, c, 'paint', 12, bend=.15); [m.box(.03, .03, .14, STEEL, 'steel', r=.003, at=(x - rr - .01, y, -18.0 + j * .03)) for y in (8.6, 9.7, 10.8)]
        for j in range(5): m.pipe([[.84 - j * .026, CEIL - .14, Z0 - .01], [.84 - j * .026, CEIL - .14, Z1 + .01]], .011, K['cable'], 'rubber', 6) # from wall to wall
        # Ladder to the bridge, on brackets from the forward wall
        m.push((0, 0, -18.9)); ladder(m, FLOOR + .16, CEIL + .0, -.42); [m.box(.02, .03, Z0 * -1 - 18.9 - .42, STEEL, 'steel', r=.004, at=(s * .17, y, (Z0 + 18.9 - .42) / 2)) for s in (-1, 1) for y in (8.5, 9.7, 10.9, 12.0)]
        m.turned([[CLEAR['sail'] + .04 + .05, FLOOR - .29], [.66, FLOOR - .29], [.66, FLOOR + .004], [.53, FLOOR + .006], [.52, FLOOR + .05], [.48, FLOOR + .05], [.48, FLOOR + .02]], 0xb9a23a, 'paint', 48); m.pop()
        with m.push((1.04, 9.35, Z0 + .01)): m.box(.30, .12, .005, K['white'], 'plastic', r=.001); m.word('TO THE BRIDGE', .030, at=(0, .02, .004), ink=0x15181a); m.word('MASTS MOVE WITHOUT WARNING', .013, at=(0, -.03, .004), ink=0x8a1f18)
        for x, y, z in (*((1, 10.45, q) for q in (-19.25, -17.8, -16.35, -14.9, -13.3)), *((-1, 10.6, q) for q in (-18.7, -16.45, -14.3, -13.15))): # watertight lamps, before the frames so that those hide nothing: along the passage, one of them over the door, and along port between the masts
            with m.push((x * (float(half(boat, y, z)) - skin - .17), y, z), ('y', -x * np.pi / 2), ('x', -.97), ('y', np.pi / 2)): light(m, .62, .16, power=1.25)
        with m.push((.58, 11.55, Z0 + .17), ('x', -.97), ('y', np.pi / 2)): light(m, .62, .16, power=1.25) # beside the ladder
        for x, y, z in ((1, 8.35, -18.6), (1, 8.35, -16.2), (1, 8.45, -14.5), (-1, 8.35, -17.5)): # low red lamps, so that the way from the hatch to the door is found at night
            with m.push((x * (float(half(boat, y, z)) - skin - .10), y, z), ('y', -x * np.pi / 2)): m.box(.26, .09, .04, STEEL, 'paint', r=.008); [m.hold((q, 0, -.02), (0, 0, -1), .3) for q in (-.09, .09)]; m.lamp('red', .20, .045, 1.3, at=(0, 0, .0215))
        for x, y, z in ((1, 10.6, -15.3), (-1, 9.6, -18.9)): # battery lamps: by the door, and opposite the ladder
            with m.push((x * (float(half(boat, y, z)) - skin - .15), y, z), ('y', -x * np.pi / 2), ('x', .35)): lantern(m)
        with m.push((float(half(boat, 9.3, -15.6)) - skin - .01, 9.3, -15.6), ('y', -np.pi / 2)): phone(m, cord=True)
        # The door: its frame through the thickness of the skin, and the leaf from inside. The outer side belongs to the hull
        x0 = float(half(boat, FLOOR + .9, DOOR)) - skin; o = rounded(.72, 1.70, .16, 8); seal = rounded(.65, 1.63, .13, 8); big = rounded(.90, 1.88, .22, 8); cy = 8.82; xf = float(half(boat, big[:, 1] + cy, big[:, 0] + DOOR).min()) - skin - .02 # the wall leans and bends: the face of the frame stands before its nearest point, so that no corner of the opening shows beside it
        def strip(a, b, ca, cb, face, col, kind): # between two outlines with the same number of points; face: -1 inboard, 0 towards the middle of the opening, 1 away from it
            a, b = np.concatenate([a, a[:1]]), np.concatenate([b, b[:1]]); k = len(a); run = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(a, axis=0).T))]); wide = max(abs(cb - ca), np.hypot(*(a - b).T).max()); P = np.concatenate([np.stack([np.full(k, c), q[:, 1] + cy, q[:, 0] + DOOR], -1) for q, c in ((a, ca), (b, cb))]); i = np.arange(k - 1); F = np.concatenate([np.stack([i, i + 1, i + 1 + k], -1), np.stack([i, i + 1 + k, i + k], -1)])
            t = np.gradient(a, axis=0); out = np.stack([t[:, 1], -t[:, 0]], -1); out *= np.sign((out * a).sum(1, keepdims=True)); out = np.concatenate([out, out]); N = np.tile([-1., 0, 0], (2 * k, 1)) if face < 0 else unit(np.stack([np.zeros(2 * k), out[:, 1], out[:, 0]], -1)) * (1 if face else -1)
            c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); F = np.where(((c * N[F].mean(1)).sum(1) < 0)[:, None], F[:, ::-1], F); m.add(P, N, np.stack([np.concatenate([run, run]), np.repeat([0., wide], k)], -1), F, col, kind)
        strip(big, big, xf, xf + .16, 1, 0xa9b1a5, 'paint'); strip(big, o, xf, xf, -1, 0xa9b1a5, 'paint'); strip(o, o, xf, x0 + skin + .02, 0, STEEL, 'steel'); strip(o, seal, x0 + skin - .008, x0 + skin - .008, -1, SEAT, 'rubber') # the seat the leaf closes on
    with m.mover('door.sail', (1.4291, cy, -13.86), (0, 1, 0), turn=1.9):
        lx = x0 + skin - .03; m.plate(np.stack([rounded(.70, 1.68, .15, 5)[:, 0] + DOOR, rounded(.70, 1.68, .15, 5)[:, 1] + cy], -1), .02, IN, 'paint', 'zy', at=(lx, 0, 0)); [m.box(.035, .05, .60, IN, r=.004, at=(lx - .016, y, DOOR)) for y in (8.3, 8.82, 9.34)]; [m.box(.035, 1.5, .05, IN, r=.004, at=(lx - .014, cy, DOOR + s * .2)) for s in (-1, 1)]
        with m.push((lx - .075, 8.95, DOOR), ('z', np.pi / 2)): wheel(m, .12, K['red'], 4); m.rod(.018, .06, STEEL, 'steel', 12, at=(0, -.06, 0))
        with m.push((lx - .036, 9.10, DOOR), ('y', -np.pi / 2)): m.word('SHUT BEFORE DIVING', .026, at=(0, .09, .002), ink=0x8a1f18)
    with m.mover('hatch.sail.top', (0, 7.95, -18.9 + .48 + HINGE), (1, 0, 0), turn=1.75), m.push((0, 0, -18.9)): lid(m, .476, 7.955, 1); hinge(m, .48, 7.96, 1); m.pipe([[-.12, 8.0, -.30], [-.12, 8.07, -.30], [.12, 8.07, -.30], [.12, 8.0, -.30]], .011, K['yellow'], 'steel', 8, bend=.03); m.rod(.022, .10, STEEL, 'steel', 12, at=(0, 8.02, 0)); m.push((0, 8.07, 0)); wheel(m, .15, K['red'], 5); m.pop()
    with m.mover('flap', (0, CEIL + .02, -18.9 - .34), (1, 0, 0), turn=-1.45): m.box(.66, .03, .66, 0x5f686a, 'tread', r=.004, at=(0, CEIL + .022, -18.9)); [m.box(.60, .04, .03, 0x5f686a, 'paint', r=.003, at=(0, CEIL - .005, -18.9 + q)) for q in (-.2, .2)] # in the floor of the bridge; it hangs down before the ladder's upper end while somebody goes through
    return m

ROOMS = {'trunk.fore': lambda b: chamber(b, 'fore'), 'trunk.aft': lambda b: chamber(b, 'aft'), 'trunk.sail': lambda b: chamber(b, 'sail'), 'sail': sail}
