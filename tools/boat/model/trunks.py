# The ways out of the boat: the two escape trunks, the trunk up into the sail, and the foot of the sail with its door, its masts and the ladder to the bridge. Each trunk is a small chamber between two
# hatches, wide enough for the lower lid to stand up in. What moves is a piece of its own (src/dev/aboard/deck.js turns it): hatch.<trunk>.low and .top, the wheels on them, the ladder that comes down
# into the room, the door of the sail and the flap in the floor of the bridge. `way_out` draws the same hatch as it is seen from the room below.
#   Lids are drawn in halves: each room has the side it sees, so that it gets its own light and no two faces lie in one place.
import numpy as np
from kit import unit, rounded
from parts import Room, K, light, lantern, wheel, gauge, valve, phone, flange
from fin import RUNG, ladder
import fin, lids

WAYS = dict(fore=dict(z=-42.5, low=5.30, top=6.87, r=.92, neck=.61, room='ESCAPE TRUNK', word='FWD ESCAPE TRUNK'), aft=dict(z=29.2, low=5.17, top=6.87, r=.92, neck=.61, room='ESCAPE TRUNK', word='AFT ESCAPE TRUNK'), sail=dict(z=-18.9, low=5.47, top=7.95, r=.80, neck=.48, room='SAIL TRUNK', word='SAIL TRUNK')) # z of the middle; heights of the two hatches; radius of the chamber and of the upper way through
CLEAR = dict(fore=.52, aft=.52, sail=.44); WALL, DARK, STEEL, LID, SEAT = 0xb9c0b4, 0x3b4246, K['steel'], 0xc3c8bd, 0x2a2d2f
HINGE = .07 # how far behind the edge of a lid its hinge lies
# The lower lids fold down and right back under the ceiling: FOLD where to (0 aft, -pi/2 to port: aft of the after trunk stand the launch tubes), DEEP how far under the collar the axis hangs, so that the open lid clears pipes and frames
FOLD, DEEP, DOWN = dict(fore=0, aft=-np.pi / 2, sail=0), dict(fore=.16, aft=.16, sail=.25), -3.11; LID_BOLTS = np.arange(10) * np.pi / 5 + np.pi / 10

def cut_round(m, x, z, r, y):
    """Takes away what was drawn so far inside an upright tube above y: lagging, frames and hangers where a trunk comes through the ceiling. What crosses its edge is first divided finely and then ends exactly there"""
    n = 0
    for i in range(len(m.P)):
        P, N, U, C, L, F = m.P[i], m.N[i], m.U[i], m.C[i], m.L[i], m.F[i] - n; n += len(P); far = lambda Q: np.hypot(Q[..., 0] - x, Q[..., 2] - z); near = lambda F: (far(P[F]).min(1) < r + np.ptp(P[F], axis=1).max(1)) & (P[F][..., 1].max(1) > y)
        for _ in range(12):
            e = np.stack([np.linalg.norm(P[F[:, a]] - P[F[:, (a + 1) % 3]], axis=1) for a in range(3)], 1); t = np.flatnonzero(near(F) & (e.max(1) > .04))
            if not len(t): break
            k = e[t].argmax(1); a, b, c = F[t, k], F[t, (k + 1) % 3], F[t, (k + 2) % 3]; h = len(P) + np.arange(len(t)); mix = lambda A: np.concatenate([A, (A[a] + A[b]) / 2]); P, N, U, C, L = mix(P), mix(N), mix(U), mix(C), np.append(L, L[a]); N[h] = unit(N[h]); F = np.concatenate([np.delete(F, t, 0), np.stack([a, h, c], 1), np.stack([h, b, c], 1)])
        inside = lambda Q: (far(Q) < r) & (Q[:, 1] > y); I = inside(P)[F] if len(P) else np.zeros((0, 3), bool); k = I.sum(1); cut = np.flatnonzero((k == 1) | (k == 2))
        if len(cut):
            odd = np.where(k[cut, None] == 1, I[cut], ~I[cut]).argmax(1); a, b, c = F[cut, odd], F[cut, (odd + 1) % 3], F[cut, (odd + 2) % 3]; one = k[cut] == 1 # a: the corner that is alone on its side
            def meet(a, b): # where the line from a to b passes the edge
                lo, hi, w = np.zeros(len(a)), np.ones(len(a)), inside(P[a])
                for _ in range(22): t = (lo + hi) / 2; same = inside(P[a] + (P[b] - P[a]) * t[:, None]) == w; lo, hi = np.where(same, t, lo), np.where(same, hi, t)
                return t[:, None]
            tb, tc = meet(a, b), meet(a, c); h = len(P); mix = lambda A: np.concatenate([A, A[a] + (A[b] - A[a]) * tb, A[a] + (A[c] - A[a]) * tc]); p, q = h + np.arange(len(a)), h + len(a) + np.arange(len(a)); P, N, U, C, L = mix(P), mix(N), mix(U), mix(C), np.concatenate([L, L[a], L[a]]); N[h:] = unit(N[h:])
            new = np.concatenate([np.stack([a, p, q], 1)[~one], np.stack([p, b, c], 1)[one], np.stack([p, c, q], 1)[one]])
        else: new = np.zeros((0, 3), int)
        F = np.concatenate([F[k == 0], new]).astype(int)
        m.P[i], m.N[i], m.U[i], m.C[i], m.L[i], m.F[i] = P, N, U, C, L, F
    n = 0
    for i, P in enumerate(m.P): m.F[i] = m.F[i] + n; n += len(P)
    m.n = n
def hinge(m, r, y, up): # two arms and the spring that carries most of the weight
    for s in (-.16, .16): m.box(.05, .035, .24, STEEL, 'steel', r=.006, at=(s, y + up * .045, r - .04)); m.rod(.026, .05, STEEL, 'steel', 12, at=(s, y - .02, r + HINGE))
def way_out(m, k, floor=2.9):
    """The hatch in the ceiling of a room, from below: instead of what was drawn there before. Call it after lining, frames and pipes"""
    w = WAYS[k]; r, y, z = CLEAR[k], w['low'], w['z']; out = r + .15; body = w['r'] + .03; cut_round(m, 0, z, body, y - .02) # the trunk itself: as wide as it is inside, so that nothing of the room is left standing in it
    side = 1 if k == 'aft' else -1 # where the small lamp hangs: not where the lid folds to
    with m.part(f'trunk.{k}'), m.push((0, 0, z)):
        m.turned([[r + .064, y - .02], [out, y - .02], [out + .004, y - .018]], 0xb9a23a, 'paint', 64); m.turned([[out + .004, y - .018], [out + .010, y - .012], [body - .035, y - .012], [body - .010, y - .006], [body, y + .018]], WALL, 'paint', 64); m.turned([[r, y + .012], [r, y - .02]], STEEL, 'steel', 64)
        for a in LID_BOLTS: m.rod(.010, .012, STEEL, 'steel', 6, at=(np.cos(a) * (r + .132), y - .026, np.sin(a) * (r + .132)))
        [m.pipe([[s * .17, y - .01, -r - .122], [s * .17, y - .17, -r - .122], [s * .07, y - .17, -r - .122]], .012, K['yellow'], 'steel', 7, bend=.03) for s in (-1, 1)]
        with m.mover(f'collar.{k}', (0, y, 0), (0, 1, 0)): # what stands outside the collar reaches higher than the floor of the trunk: deck.js hides it from whoever looks down from in there
            m.turned([[body, y + .018], [body, y + .72]], WALL, 'paint', 64); m.turned([[body, y + .040], [body + .007, y + .046], [body + .007, y + .054], [body, y + .060]], WALL, 'paint', 64) # its wall, with the weld that holds the floor
            with m.push((0, y + .125, body + .003)): m.box(.46, .07, .004, K['white'], 'plastic', r=.001); m.word(w['room'], .045, at=(0, 0, .003), ink=0x15181a)
            with m.push((0, y + .195, body + .003)): m.box(.30, .038, .004, K['white'], 'plastic', r=.001); m.word('SHUT BEFORE DIVING', .019, at=(0, 0, .003), ink=0x8a1f18)
            with m.push((side * (out + .070), y - .037, 0)): m.box(.085, .05, .22, STEEL, 'paint', r=.008); m.push((0, -.0265, 0), ('x', np.pi / 2)); m.lamp('low', .05, .17, .8); m.pop() # a small lamp on the collar, red at night and from its own battery in an emergency: the way out is found from below
            with m.push((0, 0, 0), ('y', FOLD[k])): lids.drop_hinge(m, r, y - .02, DEEP[k] - .02)
        with m.push((0, 0, 0), ('y', FOLD[k])):
            deep = DEEP[k] - .02; lids.drop_seat(m, r, y - .02); turned = dict(turn=DOWN, lid=DOWN, up=[0, -1, 0]) # its upper side is lit as it looks when it has folded back
            with m.mover(f'hatch.{k}.low', (0, y - DEEP[k], r + lids.AXIS), (1, 0, 0), **turned): lids.drop_under(m, r, y - .02, deep); lids.drop_top(m, r, y - .02)
            with m.mover(f'dogs.{k}.low', (0, y, 0), (0, 1, 0), with_=f'hatch.{k}.low', **turned, most=.5, hub=f'hatch.{k}.low'): lids.drop_dogs(m, r, y - .02)
            with m.mover(f'wheel.{k}.low', (0, y, 0), (0, 1, 0), with_=f'hatch.{k}.low'): lids.drop_wheel(m, r, y - .02)
        with m.mover(f'ladder.{k}', (0, 0, 0), (0, 1, 0), hidden=True): ladder(m, floor + .01, y + .18, -r + .07, feet=True, rail=K['yellow'])

def chamber(boat, k):
    """A trunk from the lower hatch to the upper one"""
    w = WAYS[k]; r, n, y0, y1, z, c = w['r'], w['neck'], w['low'], w['top'], w['z'], CLEAR[k]; roof = y1 - .25 if k != 'sail' else y1 - .30; m = Room(cell=.09, seed=11); m.boat = boat; m.air = [[-r, y0 + .05, z - r], [r, roof, z + r]]; m.eye = [0, (y0 + roof) / 2, z]; H = roof - y0
    with m.part(f'trunk.{k}'), m.push((0, 0, z)):
        # floor round the lower hatch, wall, roof and neck, all seen from inside
        m.turned([[r - .07, y0 + .03], [c + .07, y0 + .03], [c + .06, y0 + .055], [c, y0 + .055], [c, y0 + .010]], 0x59625f, 'paint', 64); m.turned([[r - .05, roof], [r, roof - .05], [r, y0 + .42]], WALL, 'paint', 64); m.turned([[r, y0 + .42], [r, y0 + .10], [r - .012, y0 + .062], [r - .036, y0 + .038], [r - .07, y0 + .03]], 0x87948a, 'paint', 64) # darker below the first hoop, and hollow at the foot: floor and wall have the same corners, or a black ring runs between them
        m.turned([[n, roof - .02], [n + .012, roof], [r - .05, roof]], WALL, 'paint', 56); over = y1 if k != 'sail' else y1 + lids.SEAT - .012; lids.neck(m, n, over, over - roof + .02) # the lid of a deck hatch lies deep, under the plate that is flush with the deck; the one in the sail on top of its neck
        for y in (y0 + .42, y0 + .92, *([y0 + 1.42] if k == 'sail' else [])): m.turned([[r, y + .035], [r - .045, y + .03], [r - .045, y - .03], [r, y - .035]], 0xa9b1a5, 'paint', 64); [m.turned([[r, y + q + .008], [r - .006, y + q + .004], [r - .006, y + q - .004], [r, y + q - .008]], 0xa9b1a5, 'paint', 64) for q in (-.043, .043)] # stiffening hoops and their welds
        for a in np.arange(5) * .9 + .6: m.rod(.022, .012, DARK, 'grille', 14, at=(np.cos(a) * (r - .14), y0 + .031, np.sin(a) * (r - .14))) # drains
        m.turned([[c + .10, y0 + .0305], [c + .10, y0 + .032], [r - .09, y0 + .032], [r - .09, y0 + .0305]][::-1], DARK, 'tread', 56, arc=(np.pi * 1.15, np.pi * 1.85)) # a rough strip to stand on, before the ladder
        m.turned([[n + .018, roof + .001], [n + .018, roof - .014], [n + .112, roof - .014], [n + .116, roof + .001]], 0xa9b1a5, 'paint', 64); [m.rod(.011, .014, STEEL, 'steel', 6, at=(np.cos(a) * (n + .066), roof - .027, np.sin(a) * (n + .066))) for a in np.arange(24) * np.pi / 12 + .13]
        ladder(m, y0 + .10, over - lids.SEAT - .11, -n + .09); [m.box(.02, .03, r - n + .05, STEEL, 'steel', r=.004, at=(s * .17, y, -(r + n - .1) / 2)) for s in (-1, 1) for y in (y0 + .35, roof - .22)]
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
        # Lower hatch from above while it is shut. Once it moves, the one in the room below is the one that is seen (deck.js hides this)
        with m.push((0, 0, 0), ('y', FOLD[k])), m.mover(f'hatch.{k}.low', (0, y0 - DEEP[k], c + lids.AXIS), (1, 0, 0), turn=DOWN): lids.drop_top(m, c, y0 - .02, .001)
        # Upper hatch from below
        back = n + HINGE if k == 'sail' else .692
        with m.mover(f'hatch.{k}.top', (0, y1, back), (1, 0, 0), turn=1.75): lids.under(m, n, over, wheel=False, seed=3 + int(k == 'aft'))
        with m.mover(f'wheel.{k}.top', (0, y1, 0), (0, 1, 0), with_=f'hatch.{k}.top'): lids.turn(m, over)
    return m

ROOMS = {'trunk.fore': lambda b: chamber(b, 'fore'), 'trunk.aft': lambda b: chamber(b, 'aft'), 'trunk.sail': lambda b: chamber(b, 'sail'), 'sail': fin.sail}
