# The torpedo room, deck 3 from the wall with the breech doors at z -51.3 to the bulkhead at -38. Twelve torpedoes lie in two storeys on both sides of the way; each moves sideways on the
# cross beams to the line of its tube (x 2.1), then forward on the tray. Seen on photographs (docs/new-submarine.md): dark green stowage, polished breech doors, pale gear, rubber mats
from structure import *
import lived
from machinery import bolts, BARE

GREEN, RACK, POLISHED, NOSE = 0x2e4936, 0x3a4a3f, 0x9fa3a4, 0x15211b
BODY = .3225; AT = [-49.15, -46.95, -44.9, -42.85, -41.3] # where the cross beams stand

def back(m, prof, *a, **k): m.turned(prof[::-1], *a, **k)
def skin_(m, r, y0, y1, a0, a1, col, surf='paint', lift=.002):
    """A thin plate that lies on a body round y, from angle a0 to a1 (degrees, 90 is its upper side) and from y0 to y1"""
    n = max(2, int(abs(a1 - a0) / 3.5) + 1); a = np.radians(np.linspace(a0, a1, n)); c = np.stack([np.cos(a), 0 * a, -np.sin(a)], -1); R = r + lift; P = np.concatenate([c * R + [0, y0, 0], c * R + [0, y1, 0]]); i = np.arange(n - 1)
    m.add(P, np.concatenate([c, c]), np.stack([np.tile(a * r, 2), P[:, 1]], -1), np.concatenate([np.stack([i, i + 1, i + n + 1], -1), np.stack([i, i + n + 1, i + n], -1)]), col, surf)
def screws_(m, r, y, n, col=0x77807c, size=.0065):
    """Flush screws round a joint, each a small six-sided disc"""
    a = (np.arange(n) + .5) * 2 * np.pi / n; k = np.arange(6) * np.pi / 3; c = np.stack([np.cos(a), 0 * a, np.sin(a)], -1); t = np.stack([-np.sin(a), 0 * a, np.cos(a)], -1); P = (c[:, None] * (r + .0012) + t[:, None] * (np.cos(k) * size)[None, :, None] + np.array([0, 1., 0]) * (np.sin(k) * size)[None, :, None] + [0, y, 0]).reshape(-1, 3)
    m.add(P, np.repeat(c, 6, 0), P[:, :2], (np.arange(n)[:, None, None] * 6 + np.array([[0, j + 1, j] for j in range(1, 5)])).reshape(-1, 3), col, 'steel')
def torpedo(m, l=9.2, r=BODY, kind=0):
    """Lies along z round its middle, nose to -z. After photographs of real ones being loaded (National Archives 8894143 and 6277633, Naval Undersea Museum): deep green gloss in sections held by rings of flush
    screws, grey-green tail cone, a bright steel drum round the propulsor that holds the wire, strips of pale tape, few words"""
    h = l / 2; TAIL, TAPE, hull = 0x2c3b35, 0xb9b493, GREEN if kind == 0 else 0x2b4434; S = lambda *a, **k: skin_(m, r, *a, **k)
    with m.push((0, 0, 0), ('x', -np.pi / 2)): # its own y runs to the nose
        a = np.linspace(0, np.pi / 2, 9); nose = [[r * np.cos(t) ** .55, h - .34 + .34 * np.sin(t)] for t in a]; nose[-1][0] = 0
        m.turned([[r * .985, h - .47], [r, h - .46]] + [[r, h - .36]] + nose, NOSE if kind == 0 else 0x6a1d16, 'rubber', 36, sharp=20)
        back(m, [[r, h - .47], [r, h - .55]], 0xc98a1a, 'gloss', 36); back(m, [[r, h - .55], [r, .9]], hull, 'gloss', 36); back(m, [[r, .9], [r * .985, .895], [r * .985, .875], [r, .87]], K['steel'], 'steel', 36); back(m, [[r, .87], [r, -1.9]], hull, 'gloss', 36)
        for y in (3.1, 1.75, -.6, -1.9): # where one section ends: a narrow groove, screws on both sides of it
            back(m, [[r, y + .004], [r * 1.004, y + .0035], [r * 1.004, y - .0035], [r, y - .004]], 0x0e1713, 'rubber', 36); screws_(m, r, y + .035, 20); screws_(m, r, y - .035, 20) if y > -1.8 else None
        screws_(m, r, .935, 24); screws_(m, r, .835, 24)
        back(m, [[r * .992, -1.912], [r * .992, -h + 1.5]], hull, 'gloss', 36); back(m, [[r * 1.002, -h + 1.62], [r * 1.002, -h + 1.5]], 0xc98a1a if kind == 0 else 0x9c2019, 'gloss', 36)
        # the tail: a grey-green cone with its warning, four fins, then the drum of bright steel with its latches and the ring of the propulsor in it
        back(m, [[r, -h + 1.5], [r * .97, -h + 1.1], [r * .84, -h + .72], [r * .80, -h + .62], [r * .62, -h + .42]], TAIL, 'gloss', 36, sharp=50); m.turned([[r * .96, -h + .02], [r * .99, -h + .03], [r * .99, -h + .14], [r * 1.004, -h + .145], [r * 1.004, -h + .165], [r * .99, -h + .17], [r * .99, -h + .36], [r * .93, -h + .40], [r * .90, -h + .36], [r * .90, -h + .06], [r * .96, -h + .02]], 0x9fa5a3, 'steel', 36, sharp=25)
        m.turned([[0, -h + .03], [r * .32, -h + .04], [r * .45, -h + .2], [r * .62, -h + .42]], 0x2a2e30, 'steel', 20)
        for k in range(9):
            with m.push((0, -h + .2, 0), ('y', k * 2 * np.pi / 9), ('x', 0)): m.box(.012, .11, r * .52, K['brass'], 'steel', r=.003, at=(0, 0, r * .66))
        for k in range(4):
            with m.push((0, -h + .6, 0), ('y', k * np.pi / 2 + np.pi / 4)): m.plate([(.0, -.18), (.0, .36), (r * .2, .26), (r * .2, -.18)], .012, TAIL, 'gloss', plane='xy', at=(r * .8, 0, -.006)); m.box(.014, .09, .05, 0x8b918f, 'steel', r=.003, at=(r * .99 + .006, -.345, .09)); m.box(.01, .035, .03, K['red'] if k == 0 else 0x5d6462, r=.002, at=(r * .99 + .016, -.32, .09))
        # plates over what is set or joined by hand, strips of tape where somebody has checked a joint, marks for the slings
        for s in (0, 180): # both sides
            side = lambda u, v: (s + u, s + v) if s == 0 else (s - v, s - u)
            for y, w, t in ((2.35, .17, .10), (.35, .22, .13), (-1.35, .30, .15)):
                e = np.degrees(t / 2 / r); S(y - w / 2 - .004, y + w / 2 + .004, *side(-20 - e - .8, -20 + e + .8), 0x0e1713, 'rubber', lift=.0013); S(y - w / 2, y + w / 2, *side(-20 - e, -20 + e), [0x2e4a3a, 0x39463f][kind], lift=.0026)
                for u in (-1, 1):
                    for v in (-1, 1): a_ = np.radians(s + (1 if s == 0 else -1) * (-20 + v * (e - 2.2))); m.add([[np.cos(a_ + i * .012) * (r + .0038), y + u * (w / 2 - .014) + j * .0042, -np.sin(a_ + i * .012) * (r + .0038)] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [[np.cos(a_), 0, -np.sin(a_)]] * 4, [[0, 0], [1, 0], [1, 1], [0, 1]], [[0, 1, 2], [0, 2, 3]], BARE, 'steel')
            S(3.085, 3.115, *side(16, 47), TAPE, 'plastic', lift=.0024); S(-.615, -.585, *side(-44, -12), TAPE, 'plastic', lift=.0024); S(1.60, 1.90, *side(38, 42), TAPE, 'plastic', lift=.0024)
            S(-.02, .0, *side(-60, 60), 0xc98a1a, 'gloss', lift=.0014); S(-2.75, -2.73, *side(-60, 60), 0xc98a1a, 'gloss', lift=.0014)
            S(-h + .74, -h + 1.02, *side(3, 9), 0x9c2019, 'gloss', lift=-.016)
        # on top the plug for the cable that wakes it, under a cap on a chain
        with m.push((0, 1.22, -r), ('x', -np.pi / 2)): m.turned([[.055, -.004], [.055, .004], [.050, .006], [.034, .006], [.034, .014], [.030, .017], [0, .017]], 0x8b918f, 'steel', 18); bolts(m, .044, 6, .006, .004, .003)
    with m.push((0, r + .0022, -2.2), UP): m.word('WARSHOT' if kind == 0 else 'WARSHOT  N', .07, ink=0xe8e4d8); m.word('MOD 7   SER 0' + str(100 + int(m.rnd.integers(800))), .03, at=(0, -.09, 0), ink=0xe8e4d8)
    for s in (-1, 1):
        with m.push((s * (r + .0022), .02, -2.6), ('y', s * np.pi / 2)): m.word('WARSHOT', .065, ink=0xd9d5c6); m.word('FUEL SECTION   NO DRILLING', .018, at=(-s * 1.55, .045, 0), ink=0xd9d5c6); m.word('LIFT HERE', .024, at=(-s * 2.52, .03, 0), ink=0xd9a53a); m.word('CONTROL', .018, at=(-s * 2.2, -.03, 0), ink=0xd9d5c6); m.box(.16, .1, .0012, 0xd6d4ca, 'plastic', r=.0004, at=(s * .62, .06, 0)); m.word('INSPECTED', .02, at=(s * .62, .07, .001), ink=0x9a221a); m.word('DO NOT LOAD WITH COVER ON', .007, at=(s * .62, .035, .001), ink=0x15181a)
        with m.push((s * (r * .985 + .004), .03, h - 1.22), ('y', s * np.pi / 2)): m.word('NO STEP', .035, ink=0xd9d5c6)

def ring(r, a0, a1, n=18): a = np.radians(np.linspace(a0, a1, n)); return np.stack([np.cos(a) * r, np.sin(a) * r, 0 * a], -1)
def hoop(m, r, a0, a1, w, t, col, surf): p = ring(r, a0, a1, max(6, int(abs(a1 - a0) / 9))); m.sweep([[-w / 2, 0], [w / 2, 0], [w / 2, t], [-w / 2, t]], p, col, surf, radial=np.zeros_like(p)) # a flat band round the z axis, t inwards

def saddle(m, strap=True):
    """What a torpedo rests in, round the torpedo's axis: a padded half ring on a foot, a steel strap with its clamp over the top"""
    hoop(m, BODY + .045, 200, 340, .13, .03, RACK, 'paint'); hoop(m, BODY + .014, 202, 338, .11, .012, K['dark'], 'rubber'); m.plate([(-.30, -.50), (.30, -.50), (.335, -.16), (.25, -.27), (0, -.372), (-.25, -.27), (-.335, -.16)], .05, RACK, at=(0, 0, -.025))
    for s in (-1, 1): m.box(.05, .07, .15, RACK, r=.006, at=(s * .365, -.115, 0)); m.rod(.016, .05, K['steel'], n=6, at=(s * .365, -.085, .04)); m.rod(.016, .05, K['steel'], n=6, at=(s * .365, -.085, -.04))
    if strap:
        hoop(m, BODY + .010, -14, 194, .055, .007, K['steel'], 'steel')
        for s in (-1, 1): m.box(.03, .12, .075, K['trim'], 'steel', r=.004, at=(s * .352, -.02, 0)); m.pipe([[s * .372, .03, 0], [s * .395, -.03, 0], [s * .385, -.1, 0]], .008, K['red'] if s > 0 else K['steel'], 'steel', 6)
        m.box(.10, .03, .07, K['trim'], 'steel', r=.005, at=(0, BODY + .018, 0))

def beam(m, a, b, w, h, col=RACK, holes=True):
    """A girder along z between a and b, [x, y, z] of its middle: two webs with long openings, as the real stowage has"""
    l = abs(b[2] - a[2]); z0 = min(a[2], b[2]); x, y = a[:2]
    for t in (-1, 1): m.box(w, .016, l, col, r=.003, at=(x, y + t * (h / 2 - .008), z0 + l / 2))
    for s in (-1, 1):
        if not holes: m.box(.012, h - .03, l, col, r=.002, at=(x + s * (w / 2 - .02), y, z0 + l / 2)); continue
        n = max(1, int(round(l / .62))); p = l / n
        for k in range(n): web(m, x + s * (w / 2 - .02), y, z0 + (k + .5) * p, p, h - .03, p * .62, (h - .03) * .52, col)
def web(m, x, y, z, l, h, a, b, col, t=.012):
    """A plate across x with a long rounded opening, l x h and a x b"""
    c = np.arctan2(h / 2, l / 2); th = np.unique(np.concatenate([np.linspace(0, 2 * np.pi, 41)[:-1], [c, np.pi - c, np.pi + c, 2 * np.pi - c]])); u = np.stack([np.cos(th), np.sin(th)], -1); k = len(th); out = u * np.minimum(l / 2 / np.maximum(1e-9, abs(u[:, 0])), h / 2 / np.maximum(1e-9, abs(u[:, 1])))[:, None]; inn = u * ((abs(u[:, 0]) / (a / 2)) ** 5 + (abs(u[:, 1]) / (b / 2)) ** 5)[:, None] ** (-1 / 5); i = np.arange(k); j = (i + 1) % k; f = np.concatenate([np.stack([i, j, j + k], -1), np.stack([i, j + k, i + k], -1)])
    for e in (-1, 1): q = np.concatenate([out, inn]); P = np.stack([np.full(2 * k, x + e * t / 2), y + q[:, 1], z + q[:, 0]], -1); m.add(P, np.broadcast_to([float(e), 0, 0], P.shape), q, f if e < 0 else f[:, ::-1], col, 'paint')
    q = np.concatenate([inn, inn[:1]]); P = np.stack([np.stack([np.full(k + 1, x + e * t / 2), y + q[:, 1], z + q[:, 0]], -1) for e in (-1, 1)], 1); N = -unit(np.stack([0 * q[:, 0], q[:, 1] * 3, q[:, 0]], -1)); g = np.arange(2 * k + 2).reshape(-1, 2); w = np.stack([g[:-1, 0], g[:-1, 1], g[1:, 1], g[1:, 0]], -1); m.add(P, np.repeat(N[:, None], 2, 1), np.stack([np.repeat(np.arange(k + 1)[:, None] * .03, 2, 1), np.repeat([[0, .024]], k + 1, 0)], -1), np.concatenate([w[:, [0, 2, 1]], w[:, [0, 3, 2]]]), col, 'paint')

def stowage(m, d, s):
    """One side: posts, cross beams on which the cradles slide, girders, saddles, straps"""
    lo, hi = -1.68, -.6; x0, x1 = 1.075, 4.48
    for z in AT:
        for x in (x0, 3.325, x1): m.box(.09, d.top - .24 - d.y, .11, RACK, r=.006, at=(s * x, (d.y + d.top - .24) / 2, z)); m.box(.2, .02, .24, RACK, r=.004, at=(s * x, d.y + .01, z)); [m.rod(.013, .02, K['steel'], n=6, at=(s * x + a, d.y + .02, z + b)) for a in (-.075, .075) for b in (-.09, .09)]; m.box(.2, .02, .2, RACK, r=.004, at=(s * x, d.top - .25, z))
        for y in (lo, hi):
            m.box(x1 - x0, .085, .13, RACK, r=.005, at=(s * (x0 + x1) / 2, y - .455, z)) if y == hi else m.box(x1 - x0, .03, .16, RACK, r=.004, at=(s * (x0 + x1) / 2, d.y + .015, z))
            [m.box(.012, .012, .05, K['steel'], 'steel', r=.002, at=(s * (x0 + .1 + k * .055), y - .405 if y == hi else d.y + .035, z + .05)) for k in range(int((x1 - x0 - .2) / .055))] # the toothed bar that moves a cradle sideways
        m.box(.13, .16, .17, 0x59636a, r=.01, at=(s * (x0 - .0), -1.0, z)); m.rod(.03, .05, K['steel'], n=6, at=(s * x0, -.92, z)) # drive of the cross beam
        with m.push((s * (x0 - .047), d.y + 1.42, z), ('y', -s * np.pi / 2)): m.box(.075, .15, .012, K['yellow'], 'plastic', r=.002); m.word(f'{"P" if s < 0 else "S"}{AT.index(z) + 1}', .05, at=(0, 0, .0065), ink=0x111111)
    for y, yy in ((hi, hi - .455), (lo, None)):
        for x in (x0, 3.325, x1): 
            if yy is not None: beam(m, [s * x, yy + .02, AT[0] - .45], [s * x, yy + .02, AT[-1] + .5], .084, .20)
        for x in (1.6, 2.75, 3.9):
            for z in AT:
                row = [1.6, 2.75, 3.9].index(x) * 2 + (y == hi)
                with m.mover(f'cradle.{"port" if s < 0 else "star"}.{row}', (s * x, y, 0), (1, 0, 0)), m.push((s * x, y, z)): saddle(m, strap=False)
    for s_ in (1,): beam(m, [s * x0, d.top - .31, AT[0] - .45], [s * x0, d.top - .31, AT[-1] + .5], .08, .12, holes=False)
    side_ = 'port' if s < 0 else 'star'
    for k in range(6): # 0 1 next to the way, 4 5 at the hull; even ones below
        p = m.boat['parts']; t = next(q for q in p if q['id'] == f'torpedo.{side_}.{k}')['tube']; c = (np.array(t[0]) + t[1]) / 2
        with m.mover(f'torpedo.{side_}.{k}', c.tolist(), (0, 0, 1), loose=True):
            with m.push(c): torpedo(m, kind=1 if (s, k) in ((-1, 3), (1, 2)) else 0)
        with m.mover(f'strap.{side_}.{k}', c.tolist(), (0, 0, 1), loose=True): # taken off before it is loaded
            for z in AT:
                with m.push((c[0], c[1], z)):
                    hoop(m, BODY + .010, -14, 194, .055, .007, K['steel'], 'steel'); m.box(.10, .03, .07, K['trim'], 'steel', r=.005, at=(0, BODY + .018, 0))
                    for q in (-1, 1): m.box(.03, .12, .075, K['trim'], 'steel', r=.004, at=(q * .352, -.02, 0)); m.pipe([[q * .372, .03, 0], [q * .395, -.03, 0], [q * .385, -.1, 0]], .008, K['red'] if q * s > 0 else K['steel'], 'steel', 6)

def breech(m, d, k, x, y, z):
    """The inner end of a tube with its door: a polished dome in a locking ring. The door is a piece that moves"""
    R = .385; s = np.sign(x); first = k < 2
    with m.part(f'tube.{k}'):
        with m.push((x, y, z), ('x', np.pi / 2)): # y runs into the room
            m.turned([[.56, -.02], [.56, .03], [.50, .04], [.47, .045], [.44, .10]], PALE, 'paint', 48) if first else m.turned([[.46, -.02], [.46, .03], [.44, .04], [.44, .10]], PALE, 'paint', 48)
            m.turned([[.44, .10], [.44, .17], [.40, .175], [.365, .17], [.36, -1.6]], POLISHED, 'polished', 48); 
            for a in np.arange(12) * np.pi / 6 + .13: m.rod(.017, .03, K['steel'], n=6, at=(np.cos(a) * .505, .03, np.sin(a) * .505)) if first else None
            m.turned([[.0, -1.58], [.36, -1.58]][::-1], 0x0d0f10, 'paint', 32) # dark inside
        with m.mover(f'tube.{k}.ring', (x, y, z), (0, 0, 1)):
            with m.push((x, y, z + .145), ('x', np.pi / 2)):
                m.turned([[.445, -.03], [.475, -.03], [.48, -.024], [.48, .034], [.47, .042], [.40, .042], [.395, .03]], 0x7c8183, 'polished', 48)
                for a in np.arange(8) * np.pi / 4 + .2: 
                    with m.push((np.cos(a) * .452, .046, np.sin(a) * .452), ('y', -a)): m.box(.085, .03, .10, POLISHED, 'polished', r=.008)
        hx = x + s * .47
        with m.mover(f'tube.{k}.door', (hx, y, z + .20), (0, 1, 0), turn=float(s) * 1.9):
            with m.push((x, y, z + .165), ('x', np.pi / 2)):
                a = np.linspace(0, np.pi / 2, 10); m.turned([[.37, -.02], [.385, -.01], [.385, .03]] + [[.375 * np.cos(t), .035 + .125 * np.sin(t)] for t in a][:-1] + [[0, .16]], POLISHED, 'polished', 48, sharp=25); m.turned([[0, -.02], [.37, -.02]][::-1], K['steel'], 'steel', 32)
                m.turned([[.06, .15], [.06, .175], [.045, .185], [0, .185]], K['steel'], 'steel', 20)
            for q in (-.17, .17): m.box(.30, .05, .05, POLISHED, 'polished', r=.01, at=(x + s * .33, y + q, z + .235))
            m.pipe([[x - s * .24, y - .09, z + .28], [x - s * .24, y - .09, z + .335], [x - s * .24, y + .09, z + .335], [x - s * .24, y + .09, z + .28]], .012, K['dark'], 'rubber', 8, bend=.03)
        for q in (-.17, .17): m.rod(.032, .10, K['steel'], n=14, at=(hx, y + q - .05, z + .22)); m.box(.07, .07, .2, PALE, r=.008, at=(hx + s * .0, y + q, z + .11))
    with m.push((x, y + .635, z + .12) if first else (x - s * .30, y + .475, z + .09)): # the number, and lamps for shut, flooded, ready
        m.box(.34, .10, .05, K['graphite'], r=.006); m.word(f'TUBE {k + 1}', .042, at=(-.075, 0, .0256), ink=0xe8e4d8); [m.dot(c, .010, at=(.05 + j * .04, 0, .0256)) for j, c in enumerate((0x59e08a, 0xffb340, 0xff5a45))]

def tubes(m, d):
    ends = [(p['tube'][1][0], p['tube'][1][1] if int(p['id'][5:]) < 2 else -1.765) for p in m.boat['parts'] if p['id'].startswith('tube.')]; z, g = bulkhead(m, d, 0, holes=lambda p: any(np.hypot(p[0] - a, p[1] - b) < .40 for a, b in ends), col=0xb3bab0, stiff=[-4.5, -3.7, -1.25, 1.25, 3.7, 4.5]); m.cell = .14
    for p in m.boat['parts']:
        if p['id'].startswith('tube.'):
            k = int(p['id'][5:]); x, y, _ = p['tube'][1]; y = y if k < 2 else -1.765; breech(m, d, k, x, y, z + .012)
            s = np.sign(x); ty = y - BODY # the tray on which a torpedo rolls from its rack into the tube
            with m.part('tray.' + str(k)):
                for q in (-1, 1): m.box(.035, .07, 1.25, RACK, r=.004, at=(x + q * .15, max(ty - .045, d.y + .04), z + .92)); m.box(.03, .10, 1.25, RACK, r=.004, at=(x + q * .215, max(ty + .02, d.y + .07), z + .92))
                for j in range(7):
                    with m.push((x - .13, max(ty - .022, d.y + .05), z + .36 + j * .18), ('z', -np.pi / 2)): m.turned([[0, 0], [.022, 0], [.026, .03], [.016, .13], [.026, .23], [.022, .26], [0, .26]], K['steel'], 'steel', 12)
                if k < 2: [m.box(.05, .44, .05, RACK, r=.005, at=(x + q * .17, y - BODY - .29, z + .55 + j * .7)) for q in (-1, 1) for j in (0, 1)] if False else [m.pipe([[x + q * .215, ty - .03, z + 1.3], [x + q * .215, ty - .16, z + 1.3]], .02, RACK, 'paint', 8) for q in (-1, 1)]; k < 2 and [m.hold((x + q * .215, ty - .162, z + 1.3), (0, -1, 0), 1.4, .02, RACK, 'paint') for q in (-1, 1)]
    # Between and around the tubes: flood and drain valves, air flasks, the pipes that join them
    for s in (-1, 1):
        for j, (h, r, c) in enumerate(((.36, .03, PALE), (.28, .022, K['steel']))): m.pipe([[s * 1.16, d.y + .1, z + .12 + j * .05], [s * 1.16, d.y + 2.37 - j * .08, z + .12 + j * .05], [s * 2.9, d.y + 2.37 - j * .08, z + .12 + j * .05], [s * 3.1, d.y + 1.5, z + .12 + j * .05], [s * 3.1, d.y - .01, z + .12 + j * .05]], r, c, 'paint' if c == PALE else 'steel', 10, bend=.12)
        for j, h in enumerate((.62, 1.18)):
            with m.push((s * 1.16, d.y + h, z + .12), ('x', np.pi / 2), ('y', s * np.pi / 2)): valve(m, .03, PALE, [K['green'], K['blue']][j])
        for j in range(3):
            with m.push((s * (3.25 + j * .26), d.y + .35, z + .2)): m.turned([[0, 0], [.07, 0], [.105, .05], [.105, 1.15], [.07, 1.24], [.03, 1.27], [.03, 1.34], [0, 1.34]], K['trim'], 'paint', 22); m.turned([[.1065, .98], [.1065, 1.08]], K['blue'], 'paint', 22); m.pipe([[0, 1.3, 0], [0, 1.45, 0], [-s * .1, 1.5, 0]], .009, K['steel'], 'steel', 6, bend=.03)
            with m.push((s * (3.25 + j * .26), d.y + .9, z + .31)): m.word('HP AIR', .035, ink=0x1c1f20)
        m.pipe([[s * 3.1, d.y + 1.85, z + .12], [s * 3.1, d.y + 1.85, z + .2], [s * 3.69, d.y + 1.85, z + .2]], .014, K['steel'], 'steel', 8, bend=.03) # what the flasks feed
        for h in (.55, 1.3): m.box(.86, .05, .012, K['graphite'], r=.002, at=(s * 3.51, d.y + h, z + .315))
        # beside the panel: a board with gauges and the hand valves that flood, drain and blow the tubes of this side
        with m.push((s * .815, d.y + 1.32, z)):
            m.box(.44, .92, .05, K['cheek'], r=.008, at=(0, 0, .025)); screws(m, [(a, b) for a in (-.2, .2) for b in (-.44, 0, .44)], .006, z=.05); m.word('TUBES ' + ('1 AND 3' if s < 0 else '2 AND 4'), .026, at=(0, .425, .0515), ink=0xe8e4d8)
            for j in range(4):
                with m.push((-.1 + .2 * (j % 2), .30 - .2 * (j // 2), .055)): gauge(m, .075, turn=[.7, .4, .8, .55][j], name=['HP AIR', 'TUBE', 'DRAIN', 'FLOOD'][j])
            for j in range(6):
                with m.push((-.13 + .13 * (j % 3), -.13 - .2 * (j // 3), .10), ('x', np.pi / 2)): wheel(m, .046, [K['red'], K['green'], K['blue']][j % 3]); m.rod(.011, .06, K['steel'], n=8, at=(0, -.055, 0))
                m.word(['BLOW', 'FLOOD', 'VENT', 'DRAIN', 'EQUAL', 'HEAT'][j], .016, at=(-.13 + .13 * (j % 3), -.052 - .2 * (j // 3), .0515), ink=0xe8e4d8)
        for j in range(4): m.pipe([[s * (.68 + j * .09), d.y + 1.78, z + .03], [s * (.68 + j * .09), d.y + 2.02 + j * .05, z + .05], [s * 1.1, d.y + 2.02 + j * .05, z + .05], [s * 1.16, d.y + 2.02 + j * .05, z + .12]], .010, [K['steel'], K['brass'], PALE, K['steel']][j], 'steel', 8, bend=.05); m.pipe([[s * (.68 + j * .09), d.y + .86, z + .03], [s * (.68 + j * .09), d.y + .2 + j * .06, z + .05], [s * 1.1, d.y + .2 + j * .06, z + .05], [s * 1.16, d.y + .2 + j * .06, z + .12]], .010, [K['steel'], PALE, K['brass'], K['steel']][j], 'steel', 8, bend=.05)
        with m.push((s * .74, d.y + .42, z + .02)): cabinet(m, .4, .34, .16, K['cream'], 'TOOLS' if s < 0 else 'SPARE SEALS')
    lanterns(m, d, [(-4.15, 1.7, z + .18, .3), (4.15, 1.7, z + .18, -.3)])

def panel(m, d):
    """Where two people prepare the tubes: two displays, a row of guarded switches for each tube, gauges. In front of the wall between the breech doors"""
    x, y, z, w, h, l = d.box('tubes.panel'); z0 = z - l / 2
    with m.part('tubes.panel'):
        with m.push((0, d.y, z0)):
            m.box(w, .78, l - .12, K['cheek'], r=.01, at=(0, .39, (l - .12) / 2)); m.box(w - .06, .08, .01, K['dark'], at=(0, .05, l - .117)); m.box(w - .1, .5, .012, 0x33393d, r=.004, at=(0, .42, l - .118)); [m.box(.5, .009, .005, K['dark'], 'plastic', r=.001, at=(0, .25 + j * .022, l - .11)) for j in range(7)]
            m.plate([(0, .78), (l, .80), (l, .84), (.27, .98), (.24, 1.50), (0, 1.50)], w, K['graphite'], plane='zy', at=(-w / 2, 0, 0)); m.cell = .1
            with m.push((0, 1.25, .262), ('x', -.04)):
                for s in (-1, 1):
                    with m.push((s * .243, 0, .012)): monitor(m, f'tubes.{0 if s < 0 else 1}', .475, .34, .03, handles=False, buttons=False)
            with m.push((0, .9125, .41), ('x', np.arctan2(.14, .28))):
                for k in range(4):
                    with m.push((-.36 + k * .235, .0, .01), UP): m.box(.205, .20, .004, 0x24282b, r=.002); screws(m, [(a, b) for a in (-.094, .094) for b in (-.092, .092)], .003, z=.002)
                    for j in range(3):
                        with m.push((-.40 + k * .235 + j * .043, .003, .062)): push(m, [0x3a3f42, 0x3a3f42, 0x6a2018][j], .026, [0x59e08a, 0xffb340, None][j])
                    for j in range(3):
                        with m.push((-.40 + k * .235 + j * .043, .002, .005)): toggle(m, guard=j == 2, up=(j + k) % 2 == 0)
                    with m.push((-.36 + k * .235, .003, -.058), UP): m.word(f'TUBE {k + 1}', .015, ink=0xd8dcd8)
                    with m.push((-.36 + k * .235, .003, .038), UP): m.word('FLOOD   DOOR   FIRE', .0085, ink=0xc9ced0)
            m.cell = .14
        with m.push((.0, d.y + 1.62, z0 + .03)): phone(m, cord=False)
        m.pipe([[-.3, d.y + 1.5, z0 + .06], [-.3, d.top - .25, z0 + .06]], .03, K['cable'], 'rubber', 8); m.pipe([[-.22, d.y + 1.5, z0 + .06], [-.22, d.top - .25, z0 + .06]], .02, K['cable'], 'rubber', 8); [m.hold((x_, d.top - .248, z0 + .06), (0, 1, 0), .9, r_, K['cable'], 'rubber') for x_, r_ in ((-.3, .03), (-.22, .02))]

def after(m, d):
    """The after end: bench with its vice and test set to port, lockers to starboard, what hangs on the bulkhead"""
    z, g = bulkhead(m, d, 1, label=None, stiff=[-5.0, -4.6, -.9, -.3, .3, .9, 4.7])
    x, y, zc, w, h, l = d.box('gear.torpedo.port'); f = zc - l / 2
    with m.part('gear.torpedo.port'):
        m.box(w, .05, l, K['steel'], 'steel', r=.006, at=(x, d.y + .92, zc)); m.box(w - .06, .9, l - .08, K['cheek'], r=.008, at=(x, d.y + .45, zc + .03)); m.box(w, .55, .02, 0x9aa39c, r=.004, at=(x, d.y + 1.25, zc + l / 2 - .02))
        for k in range(4): 
            for j in range(3): m.box(w / 4 - .05, .24, .014, 0x59636a, r=.004, at=(x - w / 2 + w / 8 + k * w / 4, d.y + .2 + j * .27, f + .065)); m.box(.14, .018, .02, K['steel'], 'steel', r=.003, at=(x - w / 2 + w / 8 + k * w / 4, d.y + .26 + j * .27, f + .05))
        with m.push((x + w / 2 - .4, d.y + .945, f + .2)): m.box(.16, .05, .16, 0x2f4d68, r=.01, at=(0, .025, 0)); m.box(.13, .12, .06, 0x2f4d68, r=.01, at=(0, .11, .03)); m.box(.13, .12, .05, 0x2f4d68, r=.01, at=(0, .11, -.07)); m.pipe([[0, .1, -.09], [0, .1, -.2]], .012, K['steel'], 'steel', 8); m.pipe([[-.09, .1, -.19], [.09, .1, -.19]], .007, K['steel'], 'steel', 6)
        with m.push((x - .7, d.y + 1.13, f + .32), ('y', np.pi), ('x', -.1)): monitor(m, 'torpedo.test', .46, .33, .12, buttons=False)
        with m.push((x - .1, d.y + .946, f + .22), ('y', np.pi + .2)): m.merge(one(clipboard))
        with m.push((x - 1.22, d.y + .946, f + .25)): m.merge(one(mug, 0x2c4a6a))
        for k in range(9): m.box(.022, .12 + .03 * (k % 4), .012, [K['steel'], K['red'], K['steel']][k % 3], 'steel', r=.003, at=(x - .05 + k * .09, d.y + 1.34, zc + l / 2 - .04)); m.box(.03, .06, .02, K['dark'], 'plastic', r=.006, at=(x - .05 + k * .09, d.y + 1.42 + .015 * (k % 4), zc + l / 2 - .04))
    x, y, zc, w, h, l = d.box('gear.torpedo.star'); f = zc - l / 2; n = 5
    with m.part('gear.torpedo.star'):
        m.box(w, h, l - .02, 0x8b958d, r=.008, at=(x, d.y + h / 2, zc + .01)); m.box(w, .06, .02, K['dark'], at=(x, d.y + .03, f + .004))
        for k in range(n):
            with m.push((x - w / 2 + (k + .5) * w / n, d.y + h / 2 + .03, f + .006), ('y', np.pi)): W = w / n; m.box(W - .03, h - .12, .014, 0x9aa49b, r=.005); [m.box(W * .5, .006, .004, K['dark'], 'plastic', r=.001, at=(0, h * .32 + j * .018, .009)) for j in range(4)]; m.box(.02, .1, .02, K['steel'], 'steel', r=.004, at=(-W * .36, 0, .016)); m.word(['LIFTING GEAR', 'STRAPS', 'OTTO FUEL SPILL', 'FIRE HOSE', 'TOOLS'][k], .026, at=(0, h * .24, .0078), ink=0x15181a, back=0xb9bbb4)
        for k, c in enumerate((0x2456a0, 0xd8d4c4, 0x2456a0)): # helmets on top of the lockers
            with m.push((x - .6 + k * .36, d.y + h, zc), ('y', .5 * k)): m.turned([[.142, 0], [.15, .012], [.135, .02], [.13, .07], [.10, .13], [.05, .155], [0, .16]], c, 'gloss', 22); m.soft(.16, .012, .12, c, 'gloss', 3, 5, at=(0, .012, -.13))
    with on(m, z, g, .55, 1.45, d.y, .0): phone(m)
    with on(m, z, g, -.62, .1, d.y, .1): extinguisher(m)
    with on(m, z, g, .0, 1.55, d.y, .002): m.box(.3, .4, .003, K['paper'], 'plastic', r=.0005); m.word('WEAPONS HANDLING', .022, at=(0, .165, .0026), ink=0x9a221a); [m.box(.24, .003, .0005, 0x5a5f62, 'plastic', r=0, at=(0, .12 - k * .022, .0023)) for k in range(12)]
    with on(m, z, g, 0, 1.98, d.y, .002): m.word('TORPEDO ROOM', .06, ink=0x20262a)
    lanterns(m, d, [(-1.0, 1.95, z - .12, np.pi), (1.0, 1.95, z - .12, np.pi)])

def above(m, d):
    h = d.top; roof(m, d, holes=[], girders=(-1.3, 1.3)); y = h - .30
    pipes(m, d, [(-.86, y, .045, 'SEA WATER', (-48.1,)), (-.70, y, .022, 'HP AIR', ()), (-.62, y, .022, 'HP AIR', ())], z1=-40.35, rise=(0, .3)); pipes(m, d, [(.88, y, .034, 'FIRE MAIN', (-45.6,)), (.74, y, .026, 'HYDRAULIC', (-47.3,)), (.64, y, .02, 'HYDRAULIC', ())]); pipes(m, d, [(4.72, d.y + 1.95, .05, 'TRIM', (-44.1,)), (4.86, d.y + 1.72, .035, 'DRAIN', ()), (-4.72, d.y + 1.95, .05, 'TRIM', (-46.2,)), (-4.86, d.y + 1.72, .035, 'FRESH WATER', ())], hang=False)
    for s in (-1, 1): tray(m, d, s * 2.2, h - .31, .34, 10); tray(m, d, s * 3.9, h - .30, .2, 6); duct(m, d, s * 3.05, h - .17, .42, .26, outlets=())
    lights(m, d, [(0, z) for z in (-50.1, -48.2, -46.1, -44.0, -41.9)]); lights(m, d, [(s * 2.2, z, d.top - d.y - .40) for s in (-1, 1) for z in (-50.35, -39.6)]); lights(m, d, [(s * x, z, 2.06) for s in (-1, 1) for x, l in ((1.62, 0), (4.35, 0)) for z in (-48.1, -46.0, -43.9, -42.1)], w=.16, red=False)
    for z in (-49.0, -45.1, -41.2): air(m, .46, h - .27, z)
    # the rail of the hoist along the way, its chain block, and the plate under the loading hatch
    m.box(.014, .13, 10.6, K['yellow'], r=.002, at=(.28, h - .29, -45.4)); [m.box(.085, .012, 10.6, K['yellow'], r=.002, at=(.28, h - .29 + q * .065, -45.4)) for q in (-1, 1)]
    with m.push((.28, h - .36, -40.35)): m.box(.05, .09, .14, K['graphite'], r=.006, at=(0, -.02, 0)); m.soft(.12, .16, .17, K['yellow'], 'paint', 4, 6, at=(0, -.13, 0)); m.pipe([[0, -.2, .02], [0, -.34, .02]], .007, K['steel'], 'steel', 6); m.pipe([[0, -.34, .02], [0, -.37, .045], [0, -.41, .03], [0, -.42, 0], [0, -.40, -.02]], .011, K['steel'], 'steel', 8)
    m.box(.96, .02, 1.5, 0x9aa39c, r=.006, at=(-.12, h - .012, -47.0)); m.box(.05, .03, 1.5, K['yellow'], r=.004, at=(-.62, h - .02, -47.0)); m.box(.05, .03, 1.5, K['yellow'], r=.004, at=(.16 - .02, h - .02, -47.0)); 
    with m.push((-.25, h - .0225, -47.0), ('x', np.pi / 2), ('z', np.pi / 2)): m.word('LOADING HATCH', .05, ink=0x1c1f20)

def room3(boat):
    m = Room(); m.boat = boat; d = Deck(boat, 3, -51.35, -38, wall0=.0); m.air = [[-4.9, d.y, d.z0 + .15], [4.9, d.top - .2, d.z1]]; m.eye = [0, -.75, -46.2]
    lining(m, d); ribs(m, d); deck(m, d, 0x454d50, 'grit', mats=[(0, -48.1, 1.2, 4.2), (0, -43.2, 1.2, 4.2)], plates=[(.55, -39.9, .6, .9), (0, -50.3, .9, .5)])
    tubes(m, d); panel(m, d)
    for s in (-1, 1): stowage(m, d, s)
    after(m, d); youarehere(m, 'torpedo.3', (-.62, d.y + 1.55, d.z1 - .1125), np.pi); above(m, d); ladder(m, d)
    for s in (-1, 1): # lines on the floor: nobody stands inside them while the racks move
        m.box(.05, .003, 11.6, K['yellow'], 'plastic', r=.0008, at=(s * .93, d.y + .0015, -45.4), skip='y'); m.box(.05, .003, 2.0, K['yellow'], 'plastic', r=.0008, at=(s * .74, d.y + .0016, -50.95 + 1.0), skip='y') if False else None
        with m.push((s * .80, d.y + .0032, -44.6), UP, ('z', -s * np.pi / 2)): m.word('KEEP CLEAR WHILE RACK MOVES', .045, ink=0xc8961a)
    for s in (-1, 1): # the girder of the upper rack is what people hold on to along the way
        note(m, 'torpedo.3', 'rail', (s * 1.032, -.96, -44.4), (-s, 0, 0), along=(0, 0, 1), size=.05, long=8.0)
    for s in (-1, 1): hull_boxes(m, d, [-49.65, -48.15, -45.15, -43.65, -40.65, -39.15], s, 1.0, seed=6 + s, names=('RAM PUMP', 'TUBE HEATERS', 'FLOOD ALARM', 'RACK DRIVE'))
    # what people leave: a coil of strap, gloves on the rack, a torch
    with m.push((-1.02, d.y + 1.245, -45.9)): [m.soft(.09, .025, .17, 0x8a5a2c, 'cloth', 3, 5, at=(0, .012 + .018 * q, .03 * q)) for q in (0, 1)]
    with m.push((1.03, d.y + 1.24, -43.9)): a = np.linspace(0, 2 * np.pi * 4, 60); m.pipe(np.stack([.045 * np.cos(a) * (1 - a / 60), .012 + .006 * np.sin(a * 3), .09 * np.sin(a) * (1 - a / 60)], -1), .008, K['orange'], 'cloth', 5, step=1)
    lived.overhead(m, d, [(['detector', 'speaker'][k % 2], s * 1.3, z) for s in (-1, 1) for k, z in enumerate((-49.4, -46.6, -43.1, -40.4))]); lived.aged(m, d, 31); return m
ROOMS = {'torpedo.3': room3}
