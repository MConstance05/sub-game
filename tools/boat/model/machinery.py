# Machines and what belongs to them, for the after end of the boat (aft.py): flanges with their bolts, lagged steam pipes, stop valves, pumps, motors, switchboards, hydraulic valve blocks
# with hoses, hull sides full of pipes and cables. Seen on photographs (docs/new-submarine.md): nearly everything is painted the same pale green, pipes and cables too; bare are only
# polished rods, bronze valve blocks with yellow plates, black hoses and grey castings
from structure import *

SEA, LAG, CAST, IRON, BRONZE, RED, DECKS, BOXES, BARE, GUARD = 0xa3bda3, 0xb7bcb1, 0x7b8580, 0x59625f, 0x6a5336, 0x74201a, 0x566661, 0x8c969c, 0xa3a8a9, 0xc8961a
TURN = {'x': (('z', -np.pi / 2),), 'y': (), 'z': (('x', np.pi / 2),)}
def lie(m, at, ax='z'): return m.push(at, *TURN[ax]) # its own y then runs along this axis of the boat
def aim(m, at, t): t = unit(np.asarray(t, float)); return m.push(at, ('y', np.arctan2(t[0], t[2])), ('x', np.arccos(np.clip(t[1], -1, 1)))) # its own y then looks along t

class Hull(Deck):
    """A deck in the after end, where the hull grows thinner (pressureAt in src/boats/shape.js). y: another floor than that of the deck, for a room that is open from the keel to the top"""
    def __init__(self, boat, no, z0, z1, y=None, **k):
        super().__init__(boat, no, z0, z1, **k)
        if y is not None: self.y, self.top = y, None; self.doors = {q: dict(d, sill=d['at'][1] + d['sill'] - y, top=d['at'][1] + d['top'] - y) for q, d in self.doors.items()}
    def R(self, z):
        h, p = self.boat['hull'], self.boat['pressure']; t = h['tail']; z = np.asarray(z, float); return np.minimum(p['radius'], h['radius'] * (1 - t['taper'] * np.maximum(0, (z - t['from']) / t['long']) ** t['bend']) - h['gap'])

class Works(Room):
    """A room with very many small things: thin pipes get fewer sides and longer pieces, small blocks no rounded edges"""
    def pipe(self, path, r, col, surf='paint', n=10, bend=None, step=None, closed=False, **k):
        q = float(np.max(r))
        if not closed: # both ends, for `run_on`
            v = np.asarray(path, float); rr = np.broadcast_to(np.asarray(r, float), len(v)); self.tips = getattr(self, 'tips', [])
            for a, b, c in ((v[0], v[1], rr[0]), (v[-1], v[-2], rr[-1])): self.tips.append(((a @ self.M.T) + self.T, unit((a - b) @ self.M.T), float(c) * np.linalg.norm(self.M[0]), col, surf, n, len(self.P), self.now))
        if bend and q < .03: path, bend = fillet(np.asarray(path, float), bend, closed, 2), None
        return super().pipe(path, r, col, surf, min(n, 5 if q < .009 else 6 if q < .0145 else 8 if q < .03 else n), bend, step or (.5 if q < .03 else .3 if q < .08 else .2), closed=closed, **k)
    def box(self, w, h, l, col, surf='paint', r=.006, **k): a = sorted((w, h, l)); return super().box(w, h, l, col, surf, 0 if a[2] < .075 or a[1] < .03 else r, **k)
    def turned(self, prof, col, surf='steel', n=20, *a, **k): q = max(x[0] for x in prof); return super().turned(prof, col, surf, min(n, 8 if q < .02 else 12 if q < .05 else 18 if q < .1 else 24 if q < .2 else 28 if q < .45 else min(n, 40)), *a, **k)
# ---- small things
def hexhead(m, r, h, col, at):
    """The head of a bolt standing on a place, sixteen triangles: nobody sees its underside"""
    a = np.arange(7) * np.pi / 3; c, s = np.cos(a), np.sin(a); b = (a[:-1] + a[1:]) / 2; P = [np.stack([c * r, 0 * a + y, s * r], -1) for y in (0, h)]; q = np.stack([np.stack([P[0][k], P[1][k], P[1][k + 1], P[0][k + 1]]) for k in range(6)]); N = np.repeat(np.stack([np.cos(b), 0 * b, np.sin(b)], -1), 4, 0); i = np.arange(6)[:, None] * 4; F = np.concatenate([i + [0, 1, 2], i + [0, 2, 3], 24 + np.array([[0, k + 1, k] for k in range(1, 5)])])
    if h < 0: F = F[:, ::-1]
    m.add(np.concatenate([q.reshape(-1, 3), P[1][:6]]) + at, np.concatenate([N, np.repeat([[0, np.sign(h), 0]], 6, 0)]), np.zeros((30, 2)) + .1, F, col, 'steel')
def bolts(m, R, n, y=0.0, r=.014, h=.02, col=K['steel'], a0=0.0, a1=2 * np.pi, turn=.0):
    """Hexagonal heads in a ring about y, standing on height y (h below 0: hanging from it)"""
    for a in a0 + (a1 - a0) * (np.arange(n) + turn) / n: hexhead(m, r, h, col, (np.cos(a) * R, y, np.sin(a) * R))
def row(m, a, b, n, r=.014, h=.02, col=K['steel'], ax='y'):
    """A straight row of them from a to b"""
    for p in np.linspace(a, b, n):
        with lie(m, p, ax): hexhead(m, r, h, col, (0, 0, 0))
def joint(m, r, y=0.0, col=SEA, over=1.35, t=.035, n=None, s=28):
    """Two flanges on each other with their bolts, round a pipe along y"""
    R = r * over + .02; m.turned([[r * .98, y - t], [R, y - t], [R, y - .003], [R * .985, y], [R, y + .003], [R, y + t], [r * .98, y + t]], col, 'paint', s, sharp=20); k = n or max(6, int(R * 2 * np.pi / .085)); b = min(.016, r * .16); bolts(m, (r + R) / 2 + .004, k, y + t, b, b * 1.5); bolts(m, (r + R) / 2 + .004, k, y - t, b, -b * 1.5)
def tag(m, text, w=.11, h=.035, at=(0, 0, 0), col=K['yellow'], ink=0x111111, size=None): m.box(w, h, .003, col, 'plastic', r=.001, at=at); m.word(text, size or min(h * .5, w / max(1, len(text)) * 1.5), at=(at[0], at[1], at[2] + .0022), ink=ink)
def trefoil(m, r=.05, at=(0, 0, 0), ink=0x7a1450):
    """The sign for radiation on its yellow plate, flat at +z"""
    with m.push(at):
        m.box(r * 2.9, r * 3.6, .003, K['yellow'], 'plastic', r=.001, at=(0, -r * .35, 0))
        for k in range(3): a = np.radians(np.linspace(-120 + k * 120 - 30 + 180, -120 + k * 120 + 30 + 180, 7)) + np.pi / 2; m.plate(np.concatenate([np.stack([np.cos(a), np.sin(a)], -1) * r, np.stack([np.cos(a[::-1]), np.sin(a[::-1])], -1) * r * .3]), .0012, ink, 'plastic', at=(0, 0, .0016))
        with m.push((0, 0, .0016), ('x', np.pi / 2)): m.turned([[r * .2, 0], [r * .2, .0012], [0, .0012]], ink, 'plastic', 14)
        m.word('CAUTION', r * .42, at=(0, -r * 1.35, .0022), ink=0x111111); m.word('RADIATION AREA', r * .28, at=(0, -r * 1.85, .0022), ink=0x111111)
def hose(m, a, b, drop=.25, r=.02, start=None, end=None, col=0x191b1c):
    """A black hydraulic hose that sags between two places, with pressed steel ends. start, end: which way it leaves them"""
    a, b = np.asarray(a, float), np.asarray(b, float); s = np.asarray(start if start is not None else (0, -1, 0), float); e = np.asarray(end if end is not None else (0, -1, 0), float); k = drop * 1.35; t = np.linspace(0, 1, 15)[:, None]; p = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * (a + s * k) + 3 * (1 - t) * t * t * (b + e * k) + t ** 3 * b; m.pipe(p, r, col, 'rubber', 9, step=9)
    for q, d in ((a, s), (b, e)):
        with aim(m, q, d): m.rod(r * 1.5, r * 1.3, K['steel'], n=6); m.turned([[r * 1.25, r * 1.3], [r * 1.25, r * 4], [r * 1.05, r * 4.2]], BARE, 'steel', 12)
def path_at(path, bend, every, first=.3):
    """Places and directions at equal steps along a path with rounded corners, straight pieces only"""
    p = fillet(np.asarray(path, float), bend) if len(path) > 2 else np.asarray(path, float); d = np.diff(p, axis=0); l = np.linalg.norm(d, axis=1); s = np.concatenate([[0], np.cumsum(l)]); out = []
    for q in np.arange(first, s[-1] - .08, every):
        k = min(len(l) - 1, np.searchsorted(s, q) - 1)
        if l[k] > .16: out.append((p[k] + d[k] / l[k] * (q - s[k]), d[k] / l[k]))
    return out
def lagged(m, path, r, col=LAG, every=.55, name=None, flanges=(), sides=20):
    """A pipe for steam or hot water in its insulation: cloth painted over, thin steel bands, boxes of sheet metal round its flanges (which: steps of the path, 0 to 1)"""
    b = r * 1.9; m.pipe(path, r, col, 'lagging', sides, bend=b, step=.16)
    for p, t in path_at(path, b, every):
        with aim(m, p, t): m.turned([[r + .003, -.011], [r + .005, -.009], [r + .005, .009], [r + .003, .011]], BARE, 'steel', sides)
    q = path_at(path, b, .1, .05)
    for f in flanges:
        p, t = q[int(f * (len(q) - 1))]
        with aim(m, p, t): m.turned([[r, -.14], [r * 1.34, -.13], [r * 1.38, -.11], [r * 1.38, .11], [r * 1.34, .13], [r, .14]], col, 'lagging', sides); [m.turned([[r * 1.385, y - .01], [r * 1.395, y], [r * 1.385, y + .01]], BARE, 'steel', sides) for y in (-.07, .07)]
def stopvalve(m, r, col=SEA, wheelr=None, motor=False, wheelcol=K['red'], lift=None):
    """A large valve: the pipe runs along z, the stem stands along y. motor: with an electric drive"""
    with lie(m, (0, 0, 0)):
        m.turned([[r, -r * 2.3], [r * 1.12, -r * 1.9], [r * 1.5, -r * .9], [r * 1.62, 0], [r * 1.5, r * .9], [r * 1.12, r * 1.9], [r, r * 2.3]], col, 'paint', 24, sharp=60)
        for y in (-r * 2.3, r * 2.3): joint(m, r, y, col, t=r * .2, s=24)
    h = lift or r * 3.6; m.turned([[r * 1.15, 0], [r * 1.15, r * 1.75], [r * 1.65, r * 1.8], [r * 1.65, r * 2.35], [r * .9, r * 2.45], [r * .55, r * 2.8], [r * .55, r * 3.1], [0, r * 3.1]], col, 'paint', 24); bolts(m, r * 1.43, 10, r * 2.35, r * .12, r * .2)
    for s in (-1, 1): m.box(r * .3, h, r * .42, col, r=.005, at=(s * r * .72, r * 2.4 + h / 2, 0))
    m.box(r * 1.75, r * .38, r * .6, col, r=.006, at=(0, r * 2.4 + h, 0)); m.rod(r * .17, h + r * 1.5, BARE, 'polished', 10, at=(0, r * 2.6, 0))
    if motor:
        y = r * 2.6 + h; m.box(r * 1.5, r * 1.3, r * 1.5, BOXES, r=.012, at=(0, y + r * .65, 0)); m.box(r * 1.15, r * .9, .02, BOXES, r=.004, at=(0, y + r * .65, r * .76))
        with lie(m, (r * .7, y + r * .65, 0), 'x'): motor_(m, r * .5, r * 1.9, BOXES, 12)
        with m.push((-r * .85, y + r * .6, 0), ('z', np.pi / 2)): wheel(m, r * .8, K['steel'])
    else:
        with m.push((0, r * 3.3 + h, 0)): wheel(m, wheelr or r * 2.0, wheelcol, 5)
def motor_(m, r, l, col=BOXES, fins=24):
    """An electric motor standing on y = 0 along y: finned barrel, end bells, the cowl of its fan at the far end, box for the cables"""
    m.turned([[0, 0], [r * .8, 0], [r * .96, l * .05], [r, l * .07], [r, l * .1], [r * .88, l * .1], [r * .88, l * .8], [r, l * .8], [r, l * .97], [r * .93, l], [0, l]], col, 'paint', 28); m.turned([[r * .74, l + .001], [0, l + .001]], K['dark'], 'grille', 20)
    for a in np.arange(fins) * 2 * np.pi / fins:
        with m.push((0, l * .45, 0), ('y', a)): m.box(r * .12, l * .68, r * .035, col, r=.001, at=(r * .93, 0, 0), skip='xyY')
    with m.push((0, l * .5, r * 1.05)): m.box(r * .8, l * .24, r * .5, col, r=.008); m.box(r * .8, l * .24, .006, col, r=.002, at=(0, 0, r * .255)); screws(m, [(x, y) for x in (-r * .33, r * .33) for y in (-l * .1, l * .1)], .006, z=r * .26); m.pipe([[0, -l * .1, 0], [0, -l * .2, 0], [0, -l * .28, -r * .28]], r * .09, K['cable'], 'rubber', 7)
def mounts(m, pts, y, h=.09):
    """What a machine stands on so that its noise stays inside: a rubber block between two steel plates"""
    for x, z in pts: m.box(.15, .014, .15, K['steel'], 'steel', r=.003, at=(x, y + .007, z)); m.turned([[.06, .014], [.07, h * .5], [.06, h - .014]], 0x1a1c1d, 'rubber', 16, at=(x, y, z)); m.box(.15, .014, .15, IRON, r=.003, at=(x, y + h - .007, z)); m.rod(.012, .03, K['steel'], n=6, at=(x, y + h, z))
def pump(m, r=.2, l=.75, col=SEA, tone=BOXES, name='PUMP'):
    """A pump with its motor above it, standing on y = 0: volute with two flanged mouths along x, lantern with the coupling, motor"""
    m.box(r * 2.5, .04, r * 2.5, IRON, r=.006, at=(0, .02, 0)); [m.rod(.016, .03, K['steel'], n=6, at=(a * r * 1.1, .04, b * r * 1.1)) for a in (-1, 1) for b in (-1, 1)]; m.turned([[r * .7, .04], [r * .8, .10], [r * 1.05, .16], [r * 1.12, .16 + r * .5], [r * 1.02, .16 + r], [r * .75, .2 + r * 1.1], [r * .7, .24 + r * 1.1]], col, 'paint', 30, sharp=50)
    for s, h in ((-1, .16 + r * .5), (1, .16 + r * .5)):
        with lie(m, (s * r * 1.0, h, 0), 'x'): m.turned([[0, -.163], [r * .42, -.163], [r * .42, .163], [0, .163]], col, 'paint', 18); joint(m, r * .42, s * .13, col, s=20)
    y = .24 + r * 1.1; m.turned([[r * .7, y], [r * .98, y], [r * .98, y + .025], [r * .17, y + .025]], col, 'paint', 26); bolts(m, r * .85, 8, y + .025, .012, .016)
    for a in np.arange(4) * np.pi / 2 + .6: m.rod(r * .11, r * .8, col, 'paint', 8, at=(np.cos(a) * r * .68, y, np.sin(a) * r * .68))
    m.rod(r * .17, r * .8, BARE, 'polished', 12, at=(0, y, 0)); m.turned([[r * .2, y + r * .25], [r * .4, y + r * .25], [r * .4, y + r * .55], [r * .2, y + r * .55]], K['steel'], 'steel', 18); m.turned([[r * .95, y + r * .8], [r * .95, y + r * .9], [0, y + r * .9]], col, 'paint', 26)
    with m.push((0, y + r * .9, 0)): motor_(m, r * .86, l, tone, 22)
    with m.push((0, y + r * .9 + l * .5, r * 1.33)): m.box(r * .6, .03, .002, K['paper'], 'plastic', r=.0005, at=(0, l * .05, 0)); m.word(name, .018, at=(0, l * .05, .0014), ink=0x15181a)
def gauges(m, cols, rows, names, r=.055, col=K['cheek']):
    """A board with dials, its front at +z, zero in the middle of its back"""
    p = r * 2.5; w, h = cols * p + .05, rows * p + .05; m.box(w, h, .03, col, r=.006, at=(0, 0, .015)); screws(m, [(a, b) for a in (-w / 2 + .015, w / 2 - .015) for b in (-h / 2 + .015, h / 2 - .015)], .005, z=.03)
    for k in range(cols * rows):
        x, y = (k % cols - (cols - 1) / 2) * p, ((rows - 1) / 2 - k // cols) * p
        with m.push((x, y + .006, .034)): gauge(m, r, turn=.25 + .6 * ((k * .618) % 1), name=names[k % len(names)][0])
        m.word(names[k % len(names)][1], r * .24, at=(x, y - r * 1.16, .0308), ink=0xe8e4d8); m.pipe([[x, y, .0], [x, y - .05, -.03], [x, -h / 2 - .1, -.03]], .005, K['brass'], 'steel', 5)
def block(m, w, h, seed=1, hoses=True, col=BRONZE):
    """Hydraulic valves on their manifold, front at +z, zero in the middle of its back: bronze castings in a row, plugs, yellow plates, hoses below"""
    rnd = np.random.default_rng(seed); m.box(w, h * .5, .09, col, 'paint', r=.012, at=(0, -h * .1, .045)); n = max(2, int(w / .13)); p = w / n
    for k in range(n):
        x = -w / 2 + (k + .5) * p; d = .07 + .035 * rnd.random(); m.box(p * .84, h * .62, d, col, 'paint', r=.014, at=(x, -h * .04, .09 + d / 2)); [m.box(p * .6, h * .22, .05, [BRONZE, 0x4a4a42, 0x7c6a4c][k % 3], 'paint', r=.01, at=(x, h * (.02 + .26 * s), .09 + d + .02)) for s in (-1, 1)]
        for s in (-1, 1):
            with lie(m, (x, h * .1 * s - h * .04, .09 + d)): m.rod(p * .17, .03, K['steel'], n=6); m.rod(p * .09, .045, BARE, n=8)
        m.turned([[p * .3, 0], [p * .3, h * .16], [p * .24, h * .2], [0, h * .2]], [0x31383b, BRONZE][k % 2], 'paint', 14, at=(x, h * .27, .10)); m.pipe([[x, h * .46, .10], [x, h * .56, .10], [x + .03, h * .62, .03], [x + .03, h * .8, .02], [x + .03, h * .86, -.02]], .007, K['cable'], 'rubber', 6, bend=.02)
        if k % 2 == 0: tag(m, f'V{int(rnd.integers(10, 99))}', p * .55, .024, at=(x, -h * .30, .09 + d + .0035))
        for b in (-1, 1): m.rod(.009, .012, K['steel'], n=6, at=(x + b * p * .3, h * .27, .13))
        if hoses: m.rod(p * .16, .03, K['steel'], n=6, at=(x, -h * .35 - .03, .07)); m.pipe([[x, -h * .37, .07], [x, -h * .5, .07], [x + .02 * b, -h * .62, .03], [x + .02 * b, -h * .84, .03], [x + .02 * b, -h * .9, -.02]], p * .09, [BARE, SEA][k % 2], 'steel', 7, bend=.03)
    if hoses: [m.pipe([[-w / 2 - .1, y, -.06], [-w / 2 - .1, y, .0], [w / 2 + .1, y, .0], [w / 2 + .1, y, -.06]], r, c, 'steel', 9, bend=.03) for y, r, c in ((h * .95, .016, BARE), (-h * 1.1, .02, SEA))]
def unit_board(m, w, h, d, name, seed=1, kind=0, col=0xa9b1a8, lower=True):
    """One section of a switchboard, front at +z, standing on y = 0, zero in the middle of its back: dials above, breakers with their handles and lamps, a door below"""
    rnd = np.random.default_rng(seed); m.box(w, h, d, col, r=.008, at=(0, h / 2, d / 2)); m.box(w, .07, .012, K['dark'], at=(0, .035, d + .002)); f = d + .001
    with m.push((0, 0, f)):
        m.box(w - .02, h * .17, .014, col, r=.005, at=(0, h * .9, .007)); m.box(w * .62, .034, .004, 0x15181a, 'plastic', r=.001, at=(0, h - .035, .0155)); m.word(name, .019, at=(0, h - .035, .018), ink=0xe8e4d8); n = 3 if w > .7 else 2
        for k in range(n):
            with m.push(((k - (n - 1) / 2) * w / (n + .15), h * .865, .016)): gauge(m, .06, turn=rnd.uniform(.35, .7), name=['VOLTS', 'AMPS', 'HZ'][k])
        y = h * .80; lo = h * (.36 if lower else .05); rows = max(2, int((y - lo) / (.235 if kind == 0 else .135))); hh = (y - lo) / rows; cols = 2 if kind == 0 and w > .7 else 1 if kind == 0 else max(3, int(w / .15)); ww = (w - .03) / cols
        for j in range(rows):
            for i in range(cols):
                x, yy = -w / 2 + .015 + (i + .5) * ww, y - (j + .5) * hh; on = rnd.random() > .14; m.box(ww - .012, hh - .012, .018, [col, 0x99a29a][(i + j) % 2] if kind == 0 else 0x3c4347, r=.005, at=(x, yy, .009))
                if kind == 0: # a large breaker: its frame, handle, lamps, plate
                    m.box(ww * .42, hh * .62, .035, 0x2a2e31, 'plastic', r=.006, at=(x - ww * .17, yy, .03)); m.box(ww * .07, hh * .4, .02, K['dark'], 'plastic', r=.003, at=(x - ww * .17, yy, .05))
                    with m.push((x - ww * .17, yy + (.02 if on else -.02), .055), ('x', -.5 if on else .5)): m.box(ww * .055, .035, .07, 0x111314, 'plastic', r=.006, at=(0, 0, .03)); m.box(ww * .15, .022, .022, K['red'] if not on else 0x1c1f21, 'plastic', r=.006, at=(0, 0, .065))
                    m.dot(0x59e08a if on else 0x24402e, .011, at=(x + ww * .15, yy - .03, .0188)); m.dot(0xff5a45 if not on else 0x4a1a15, .011, at=(x + ww * .30, yy - .03, .0188)); m.box(ww * .36, .034, .002, K['paper'], 'plastic', r=.0006, at=(x + ww * .22, yy + .035, .019)); m.word(['LOAD CENTRE', 'PUMPS', 'LIGHTING', 'VENTILATION', 'HYDRAULICS', 'WEAPONS', 'SONAR', 'SPARE', 'GALLEY', 'CHARGER'][int(rnd.integers(10))], .013, at=(x + ww * .22, yy + .035, .0206), ink=0x15181a)
                else: m.box(ww * .34, hh * .5, .02, 0x16181a, 'plastic', r=.004, at=(x, yy + .004, .024)); m.box(ww * .16, .018, .03, K['white'] if on else K['red'], 'plastic', r=.003, at=(x, yy + (.016 if on else -.012), .038)); m.box(ww * .7, .012, .001, K['paper'], 'plastic', r=.0003, at=(x, yy - hh * .36, .0186))
        if lower: m.box(w - .03, lo - .12, .014, col, r=.005, at=(0, .09 + (lo - .12) / 2, .007)); [m.box(w * .5, .008, .006, K['dark'], 'plastic', r=.001, at=(0, .15 + q * .02, .016)) for q in range(7)]; m.box(.02, .09, .02, K['steel'], 'steel', r=.004, at=(w * .4, lo - .13, .02)); screws(m, [(a, b) for a in (-w / 2 + .035, w / 2 - .035) for b in (.11, lo - .05)], .006, z=.014)
def board_rail(m, x0, x1, y, z): m.pipe([[x0, y, z], [x0, y, z + .07], [x1, y, z + .07], [x1, y, z]], .014, K['dark'], 'rubber', 9, bend=.03)
def fan(m, d, z, a0, a1, n, r=.011, col=SEA, deep=.17, seed=0, step=.03, mixed=.0):
    """Pipes or painted cables that run round the hull between two frames, side by side, from one angle to another (0 is starboard, a quarter turn up). They lie before the lagging"""
    rnd = np.random.default_rng(seed + int(z * 10)); R = float(d.R(z)) - deep; off = (np.arange(n) - (n - 1) / 2) * step
    w = np.sign(a1 - a0) * .03 / R
    for o in off: a = np.linspace(a0 + rnd.uniform(-.004, .004), a1 + rnd.uniform(-.004, .004), max(5, int(abs(a1 - a0) * R / .22))); b = np.concatenate([[a[0] - w], a, [a[-1] + w]]); q = np.full(len(b), R); q[[0, -1]] += deep - .09; m.pipe(np.stack([np.cos(b) * q, np.sin(b) * q, z + o + .004 * np.sin(b * 9 + o * 40)], -1), r, col if rnd.random() >= mixed else [0x3a3e41, BARE, K['brass']][int(rnd.integers(3))], 'paint', 6, step=9, caps=True)
    for a in (a0, a1): # where they come out of the insulation: a frame with packing
        with m.push((np.cos(a) * (R + deep - .125), np.sin(a) * (R + deep - .125), z), ('z', a + np.pi / 2)): m.box(.11, .05, n * step + .06, SEA, r=.003, skip='y'); m.box(.07, .054, n * step + .025, 0x2f3335, 'rubber', r=.002, skip='y')
    for a in np.arange(min(a0, a1) + .1, max(a0, a1) - .04, .22):
        with m.push((np.cos(a) * (R - r - .004), np.sin(a) * (R - r - .004), z), ('z', a + np.pi / 2)): m.box(.022, .006, n * step + .03, BARE, 'steel', r=.001)
def sides(m, d, zs, a0, a1, seed=0, n=(5, 11)):
    """Fills the bays between the frames on both sides with pipes and cables of different number and size"""
    rnd = np.random.default_rng(40 + seed)
    for z in zs:
        for s in (0, 1): k = int(rnd.integers(*n)); big = rnd.random() < .3; lo, hi = a0 + rnd.uniform(0, .15), a1 - rnd.uniform(0, .4 * (a1 - a0)); fan(m, d, z + rnd.uniform(-.12, .12), *((lo, hi) if not s else (np.pi - lo, np.pi - hi)), k if not big else 4, .0105 if not big else .024, SEA, seed=seed, step=.03 if not big else .075, mixed=.12)
def shellplate(m, d, a0, a1, col=0x8b9a8c, z0=None, z1=None, off=.10):
    """The bare painted plating of the hull between two angles, where there is no insulation (the bilge)"""
    z0, z1 = z0 or d.z0, z1 or d.z1; A, Z = np.meshgrid(np.linspace(a0, a1, max(6, int((a1 - a0) * 5 / .2))), np.linspace(z0 - .02, z1 + .02, int((z1 - z0) / .2))); R = d.R(Z) - off; P = np.stack([np.cos(A) * R, np.sin(A) * R, Z], -1); i = np.arange(A.size).reshape(A.shape); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); X = P.reshape(-1, 3); N = -np.stack([np.cos(A), np.sin(A), 0 * A], -1)
    m.add(P, N, np.stack([A * 5, Z], -1), f if np.dot(np.cross(X[f[0, 1]] - X[f[0, 0]], X[f[0, 2]] - X[f[0, 0]]), N.reshape(-1, 3)[f[0, 0]]) > 0 else f[:, ::-1], col, 'paint')
def hoist(m, x, y, z0, z1, at, drop=.45):
    """A yellow rail under the overhead with its chain block"""
    l, c = z1 - z0, (z0 + z1) / 2; m.box(.014, .13, l, GUARD, r=.002, at=(x, y, c)); [m.box(.085, .012, l, GUARD, r=.002, at=(x, y + q * .065, c)) for q in (-1, 1)]
    with m.push((x, y - .07, at)): m.box(.05, .09, .14, K['graphite'], r=.006, at=(0, -.02, 0)); m.soft(.13, .17, .18, GUARD, 'paint', 4, 6, at=(0, -.13, 0)); m.pipe([[0, -.2, .02], [0, -drop, .02]], .007, K['steel'], 'steel', 6); m.pipe([[0, -drop, .02], [0, -drop - .03, .045], [0, -drop - .07, .03], [0, -drop - .08, 0], [0, -drop - .06, -.02]], .011, K['steel'], 'steel', 8); a = np.linspace(0, np.pi, 9); m.pipe(np.stack([.06 + .05 * np.cos(a), -.2 - .5 * np.sin(a) ** .6, 0 * a - .04], -1), .006, K['steel'], 'steel', 5)

# ---- what fills walls: one thing after another, each with its pipes or cables, so that nothing hangs there without a reason
def cock(m, r=.016, col=SEA, w=K['red']):
    """A small valve on a pipe along y, its wheel towards +z"""
    m.turned([[r, -r * 3], [r * 1.9, -r * 2.8], [r * 1.9, -r * 1.8], [r * 1.5, -r], [r * 1.5, r], [r * 1.9, r * 1.8], [r * 1.9, r * 2.8], [r, r * 3]], col, 'paint', 8, sharp=70)
    with lie(m, (0, 0, 0)): m.turned([[r * 1.1, r], [r * 1.1, r * 2.2], [r * .35, r * 2.4], [r * .35, r * 4.6], [0, r * 4.6]], col, 'paint', 6)
    with lie(m, (0, 0, r * 4.5)): th = np.linspace(0, 2 * np.pi, 11); Mesh.pipe(m, np.stack([np.cos(th), 0 * th, np.sin(th)], -1) * r * 2.5, r * .38, w, 'paint', 4, closed=True, step=1); m.box(r * 4.8, r * .4, r * .6, w, r=0, skip='xX'); m.box(r * .6, r * .34, r * 4.8, w, r=0, skip='zZ')
def transit(m, x, y, w):
    """Where pipes or cables go into a wall or into the insulation: a welded frame with black packing, zero on the wall. On the curved hull the wall comes nearer the further one goes from the middle"""
    b = getattr(m, 'bow', 0)
    if b: m.push((0, y, y * y / 2 / b), ('x', -y / b)); m.bow = 0; transit(m, x, 0, w); m.bow = b; m.pop(); return
    m.box(w + .05, .10, .07, SEA, r=.003, at=(x, y, -.014), skip='z'); m.box(w + .015, .065, .072, 0x2f3335, 'rubber', r=.002, at=(x, y, -.012), skip='z'); [hexhead_(m, .007, .008, (x + a * (w / 2 + .016), y + b * .038, .021)) for a in (-1, 1) for b in (-1, 1)]
def hexhead_(m, r, h, at): m.push(at, *TURN['z']); hexhead(m, r, h, K['steel'], (0, 0, 0)); m.pop()
KINDS = ['STARTER', 'DRAIN', 'LEVEL', 'SPACE HEATER', 'FAN', 'ALARM', 'VIBRATION', 'LIGHTING', 'SOUND', 'FLOOD', 'SMOKE', 'PRESSURE']
def item(m, rnd, kind, up=.5, down=.5):
    """A thing on a wall, its front at +z, zero on the wall; its pipes or cables run up and down as far as said"""
    if kind == 0: # a box with its cables
        w, h, d = rnd.uniform(.22, .44), rnd.uniform(.24, .46), rnd.uniform(.10, .19); [m.box(w * .8, .025, .06, BARE, 'steel', r=.002, at=(0, q * h * .3, .03)) for q in (-1, 1)]
        with m.push((0, 0, .05)): cabinet(m, w, h, d, [SEA, BOXES, 0x9aa39c, 0x7d878a][int(rnd.integers(4))], KINDS[int(rnd.integers(12))], vents=rnd.random() > .5, door=rnd.random() > .3)
        ends = {}
        for k in range(int(rnd.integers(2, 5))): x = (k - 1.5) * w * .22; y = -1 if rnd.random() < .6 else 1; l = max(.27, down if y < 0 else up); ends.setdefault(y, []).append(x + .02); m.turned([[.017, 0], [.017, .025], [.012, .03]], K['steel'], 'steel', 8, at=(x, h / 2, .05 + d / 2)) if y > 0 else m.turned([[.012, -.03], [.017, -.025], [.017, 0]], K['steel'], 'steel', 8, at=(x, -h / 2, .05 + d / 2)); m.pipe([[x, y * h / 2, .05 + d / 2], [x, y * (h / 2 + .08), .05 + d / 2], [x + .02, y * (h / 2 + .2), .03], [x + .02, y * (h / 2 + l), .03], [x + .02, y * (h / 2 + l + .07), -.07]], .0105, K['cable'], 'rubber', 6, bend=.05)
        for y, q in ends.items(): transit(m, (min(q) + max(q)) / 2, y * (h / 2 + max(.27, down if y < 0 else up) + .03), max(q) - min(q) + .03)
        if rnd.random() < .5: m.dot([0x59e08a, 0xffb340][int(rnd.integers(2))], .008, at=(w * .3, -h * .36, .05 + d + .012))
    elif kind == 1: # a few valves side by side on pipes that come up and go on
        n = int(rnd.integers(2, 5)); r = rnd.uniform(.014, .021); p = r * 7
        for k in range(n): x = (k - (n - 1) / 2) * p; c = [SEA, SEA, BARE][int(rnd.integers(3))]; m.pipe([[x, -down - .27, -.07], [x, -down - .2, .03], [x, -.16, .03], [x, -.1, .07], [x, .1, .07], [x, .16, .03], [x, up + .2, .03], [x, up + .27, -.07]], r, c, 'paint' if c == SEA else 'steel', 9, bend=.04); m.push((x, 0, .07)); cock(m, r, c, [K['red'], K['green'], K['blue'], K['yellow']][int(rnd.integers(4))]); m.pop(); tag(m, f'{int(rnd.integers(100, 999))}', .05, .022, at=(x + r * 2.6, .11, .07))
        [transit(m, 0, y, (n - 1) * p + 2 * r + .02) for y in (up + .235, -down - .235)]
        for y in (-.24, .24): m.box(n * p + .03, .02, .012, BARE, 'steel', r=.002, at=(0, y, .055))
    elif kind == 2: # dials with their thin pipes
        n = int(rnd.integers(1, 4)); m.box(.16 * n + .02, .19, .012, 0x59636a, r=.004, at=(0, 0, .05)); [m.box(.02, .24, .05, BARE, 'steel', r=.002, at=(q * .07 * n, 0, .025)) for q in (-1, 1)]
        transit(m, 0, -max(.15, down) - .175, (n - 1) * .16 + .02)
        for k in range(n):
            x = (k - (n - 1) / 2) * .16
            with m.push((x, .012, .07)): gauge(m, .058, turn=rnd.uniform(.3, .75), name=['BAR', 'C', 'M', 'KPA'][int(rnd.integers(4))])
            m.pipe([[x, -.04, .055], [x, -.16, .055], [x, -.2, .03], [x, -max(.15, down) - .15, .03], [x, -max(.15, down) - .2, -.07]], .006, K['brass'], 'steel', 6, bend=.02); m.word(['OIL', 'STEAM', 'FEED', 'AIR', 'SEA', 'VAC'][int(rnd.integers(6))], .016, at=(x, -.074, .0565), ink=0xe8e4d8)
    elif kind == 3: # measuring cells in a frame
        n = int(rnd.integers(2, 4))
        for k in range(n):
            x = (k - (n - 1) / 2) * .15; m.box(.09, .11, .07, 0x3f5a78, r=.01, at=(x, 0, .07)); m.push((x, .01, .105), *TURN['z']); m.turned([[.05, 0], [.05, .03], [.042, .036], [.0, .036]], 0x3f5a78, 'gloss', 18); m.pop(); m.box(.07, .05, .06, BARE, 'steel', r=.005, at=(x, -.09, .07)); [m.pipe([[x + q, -.11, .07], [x + q, -.2, .07], [x + q, -.25, .03], [x + q, -down - .1, .03], [x + q, -down - .15, -.07]], .005, BARE, 'steel', 5, bend=.02) for q in (-.018, .018)]; m.pipe([[x, .055, .07], [x, .12, .07], [x + .02, .2, .03], [x + .02, up + .1, .03], [x + .02, up + .15, -.07]], .008, K['cable'], 'rubber', 5, bend=.03)
        transit(m, 0, -down - .125, (n - 1) * .15 + .05); transit(m, .02, up + .125, (n - 1) * .15 + .03)
        m.box(.15 * n + .06, .03, .03, BARE, 'steel', r=.003, at=(0, .0, .018))
    else: # a filter or small vessel with its clamps
        r = rnd.uniform(.055, .085); transit(m, .06, up + .23, .04); transit(m, -.05, -down - .23, .04); m.turned([[0, -.2], [r * .7, -.19], [r, -.15], [r, .1], [r * 1.18, .105], [r * 1.18, .15], [r * .9, .155], [r * .8, .2], [0, .205]], [SEA, BOXES, 0x7d8b92][int(rnd.integers(3))], 'paint', 20, at=(0, 0, r + .05)); [m.turned([[r + .002, y], [r + .004, y + .002], [r + .004, y + .022], [r + .002, y + .024]], BARE, 'steel', 20, at=(0, 0, r + .05)) for y in (-.1, .04)]; m.box(.06, .26, .05, BARE, 'steel', r=.003, at=(0, -.04, .03)); m.pipe([[0, .2, r + .05], [0, .27, r + .05], [.06, .33, .03], [.06, up + .2, .03], [.06, up + .26, -.07]], .014, SEA, 'paint', 8, bend=.04); m.pipe([[0, -.2, r + .05], [0, -.26, r + .05], [-.05, -.32, .03], [-.05, -down - .2, .03], [-.05, -down - .26, -.07]], .014, SEA, 'paint', 8, bend=.04)
def at_hull(m, d, z, a, off=.145):
    """A place on the side of the hull at an angle, looking at the middle of the boat, upright on both sides. Use with `with`"""
    R = float(d.R(z)) - off; s = 1 if np.cos(a) >= 0 else -1; return m.push((np.cos(a) * R, np.sin(a) * R, z), ('z', a if s > 0 else a - np.pi), ('y', -s * np.pi / 2))
def dressed(m, d, zs, rows, seed=0, skip=()):
    """Things in the bays between the frames on both sides: rows of angles above the horizontal"""
    rnd = np.random.default_rng(seed + 90)
    for i, z in enumerate(zs):
        for s in (1, -1):
            for j, a in enumerate(rows):
                if rnd.random() < .12 or (i, s, j) in skip: continue
                with at_hull(m, d, z + rnd.uniform(-.28, .28), a + rnd.uniform(-.03, .03) if s > 0 else np.pi - a + rnd.uniform(-.03, .03)): m.bow = float(d.R(z)); item(m, rnd, [0, 1, 2, 3, 4, 1, 0][int(rnd.integers(7))], .28, .3); m.bow = 0
def wall(m, z, g, y, l, seed=0):
    """Things on a bulkhead: [x, height, kind, how far its pipes go up, and down]"""
    rnd = np.random.default_rng(seed + 300)
    for x, h, k, u, w in l:
        with on(m, z, g, x, h, y, .0): item(m, rnd, k, u, w)
def crown(m, d, zs, seed=0, a=(.95, 1.35), n=(6, 12)):
    """Bundles of painted cables that go across under the crown"""
    rnd = np.random.default_rng(seed + 7)
    for z in zs: fan(m, d, z + rnd.uniform(-.25, .25), rnd.uniform(*a), np.pi - rnd.uniform(*a), int(rnd.integers(*n)), .011, SEA, seed=seed, mixed=.1)

def run_on(m, reach=.34):
    """Pipes, cables and rods that stop a little short of what they lead to are carried on to it. Returns the ends that lead nowhere, for a message: those need a path of their own"""
    from light import rtcs, TriangleMesh
    V, F = np.concatenate(m.P), np.concatenate(m.F); own = np.repeat(np.arange(len(m.F)), [len(f) for f in m.F]); sc = rtcs.EmbreeScene(); TriangleMesh(sc, V[F].astype(np.float32)); k = np.arange(60) + .5; ph, th = np.arccos(1 - k / 30), np.pi * (1 + 5 ** .5) * k; D = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], -1); left = []; ends, m.tips = m.tips, []; add = []
    for p, d, r, col, surf, n, i, tag in ends:
        W = np.concatenate([d[None], D]); res = sc.run(np.repeat((p + d * .006)[None], 61, 0).astype(np.float32), W.astype(np.float32), output=1); g, t = res['primID'], res['tfar']; ok = g >= 0; T = V[F[np.where(ok, g, 0)]]; front = ok & ((np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]) * W).sum(1) < 0)
        if (front & (t > r * 1.5))[1:].sum() < 24 or (ok & (t < max(.03, r + .02)) & ((own[np.where(ok, g, 0)] < i) | (own[np.where(ok, g, 0)] > i + 2)))[1:].any(): continue # it is inside something, or touches it
        if front[0] and t[0] < (3.2 if d[1] > .97 and r < .0066 else reach): # a hanger goes up to whatever is above it
            add.append((p, d, r, col, surf, n, tag, float(t[0])))
        elif r > .0055: left.append((np.round(p, 2).tolist(), round(r, 3), m.names[tag]))
    for p, d, r, col, surf, n, tag, t in add: m.now = tag; m.pipe([p - d * .004, p + d * (t + .012)], r, col, surf, n, caps=False)
    m.now = 0; return left
# ---- what makes a room look used
def loom(m, d, a, s, n=12, seed=0, z0=None, z1=None, off=.315, r=.0105):
    """A bundle of cables along the boat, clamped to every frame, at an angle above the horizontal on one side. It goes into the wall at both ends"""
    rnd = np.random.default_rng(seed + 500); za, zb = z0 if z0 is not None else d.z0, z1 if z1 is not None else d.z1; zs = np.unique(np.round([za - .02, *[z for z in d.frames if za + .2 < z < zb - .2], *[z + .75 for z in d.frames if za + .2 < z + .75 < zb - .2], zb + .02], 3)); R = d.R(zs) - off; out = np.zeros(len(zs), bool); ends_ = [z for z, w in ((za, d.z0), (zb, d.z1)) if abs(z - w) > .05]
    if ends_: # an end inside the room turns into the insulation
        more = [(z + g * a_, b_) for z in ends_ for g in ((-1 if z == za else 1),) for a_, b_ in ((.08, .04), (.14, .13), (.17, .30))]; zs = np.concatenate([zs, [q for q, _ in more]]); R = np.concatenate([R, [float(d.R(q)) - off + b_ for q, b_ in more]]); o = np.argsort(zs); zs, R = zs[o], R[o]; out = np.isin(zs, [q for q, _ in more])
    at = lambda t, h, k: np.stack([s * (np.cos(a) * (R - h) - np.sin(a) * t), np.sin(a) * (R - h) + np.cos(a) * t, zs], -1)
    half = -(-n // 2); mid = np.array([any(abs(z - f) < .01 for f in d.frames) for z in zs])
    for k in range(n):
        t, h = ((k % half) - (half - 1) / 2) * 2.3 * r, .012 + (k // half) * 2.05 * r; sag = np.where(mid | out, 0, rnd.uniform(-.012, .004)); col = [SEA, SEA, SEA, 0x3a3e41, 0x8f9a8f, SEA, 0x4a5053][int(rnd.integers(7))]
        m.pipe(at(t + sag, h + np.where(mid, 0, rnd.uniform(0, .01)), k), r * rnd.uniform(.75, 1.05), col, 'rubber' if col != SEA else 'paint', 6, step=9)
    for z in [f for f in d.frames if za + .2 < f < zb - .2]: # a saddle on the frame, a strap over the bundle
        q = float(d.R(z)) - off
        with m.push((s * np.cos(a) * q, np.sin(a) * q, z), ('z', (a if s > 0 else np.pi - a) + np.pi / 2)): w = half * 2.3 * r + .03; m.box(w + .05, .012, .05, BARE, 'steel', r=.001, at=(0, -.006, 0)); m.box(w, .006, .022, BARE, 'steel', r=.001, at=(0, .018 + 4.1 * r, 0)); [m.box(.006, .024 + 4.1 * r, .022, BARE, 'steel', r=.001, at=(e * w / 2, .009 + 2.05 * r, 0)) for e in (-1, 1)]
    for z, g in ((za, 1), (zb, -1)):
        q = float(d.R(z)) - off - .02
        if z0 is None or z1 is None or z in (d.z0, d.z1):
            with m.push((s * np.cos(a) * q, np.sin(a) * q, z), ('y', 0 if g > 0 else np.pi), ('z', (a if s * g > 0 else np.pi - a) + np.pi / 2)): transit(m, 0, 0, half * 2.3 * r)
def piped(m, d, runs, z0=None, z1=None, **k):
    """`pipes`, with a collar where they go through the walls at the ends of the room"""
    pipes(m, d, runs, z0=z0, z1=z1, **k)
    for x, y, r, name, vs in runs:
        for z, g, own in ((d.z0, 1, z0), (d.z1, -1, z1)):
            if own is None or abs(own - z) < .05:
                with m.push((x, y, z), ('x', g * np.pi / 2)): m.turned([[r + .03, 0], [r + .03, .014], [r + .012, .018], [r + .012, .05], [r, .052]], SEA, 'paint', 16, sharp=40)
def chips(m, w, h, n, rnd, col=0x8f928e, big=.022, edge=True):
    """Paint knocked off: small ragged spots on a flat side that looks to +z, w by h round zero, most of them along its upper edge"""
    for _ in range(n):
        s = big * rnd.uniform(.15, 1) ** 1.6; x = rnd.uniform(-.5, .5) * (w - 2 * s); y = h / 2 - s * .45 - abs(rnd.normal(0, h * .12)) if edge else rnd.uniform(-.5, .5) * (h - 2 * s); y = max(y, -h / 2 + s); k = int(rnd.integers(5, 8)); a = np.linspace(0, 2 * np.pi, k, endpoint=False) + rnd.uniform(0, 1); q = s * rnd.uniform(.45, 1, k); P = np.stack([x + np.cos(a) * q * 1.5, np.minimum(y + np.sin(a) * q * .7, h / 2 - .001), np.full(k, .0012)], -1)
        m.add(P, np.broadcast_to([0., 0, 1], P.shape), P[:, :2], [[0, i, i + 1] for i in range(1, k - 1)], col, 'paint')
def panels(m, y, xs, zs, skip=()):
    """Seams and flush screws of the plates a floor is made of: at these x and z (m of the boat)"""
    for x in xs[1:-1]: m.box(.005, .002, zs[-1] - zs[0], 0x23292a, 'rubber', r=0, at=(x, y + .0005, (zs[0] + zs[-1]) / 2), skip='yxXzZ')
    for z in zs[1:-1]: m.box(xs[-1] - xs[0], .002, .005, 0x23292a, 'rubber', r=0, at=((xs[0] + xs[-1]) / 2, y + .0005, z), skip='yxXzZ')
    for i, (a, b) in enumerate(zip(xs[:-1], xs[1:])):
        for c, e in zip(zs[:-1], zs[1:]):
            for x in (a + .05, b - .05):
                for z in (c + .05, e - .05): m.turned([[.013, 0], [.012, .0014], [.006, .0014], [.005, .0008], [0, .0008]], K['steel'], 'steel', 8, at=(x, y, z))
def tone(m, n0=0, floors=(), seed=0):
    """Takes the evenness out of everything built since piece n0: large soft patches in the paint, dust and scuffs where walls and feet of machines meet the floor, and floors worn
    pale where people walk. floors: [height, [[x, z], ...] the way people take]"""
    rnd = np.random.default_rng(seed + 900); K_ = rnd.normal(0, 1, (7, 3)); K_ = K_ / np.linalg.norm(K_, axis=1)[:, None] * rnd.uniform(2.2, 11, 7)[:, None]; ph = rnd.uniform(0, 6.3, 7); noise = lambda P: np.sin(P @ K_.T + ph).sum(1) / 3.2; paint = [SURFACES.index(q) for q in ('paint', 'lagging', 'tread', 'floor', 'plate') if q in SURFACES]
    for i in range(n0, len(m.P)):
        P, C, N = m.P[i], m.C[i], m.N[i]; v = np.clip(noise(P), -1, 1)[:, None]; on = np.isin(m.L[i], paint)[:, None]; C = C * np.where(on, 1 + .055 * v, 1)
        for y, way in floors:
            h = P[:, 1] - y; near = (h > -.004) & (h < .16)
            if not near.any(): continue
            flat = near & (h < .006) & (N[:, 1] > .9); up = near & ~flat & (np.abs(N[:, 1]) < .7); C[up] *= (1 - .20 * (1 - h[up] / .16) * (.65 + .35 * v[up, 0]))[:, None]
            if flat.any():
                q = P[flat][:, [0, 2]]; W = np.asarray(way, float); far = np.full(len(q), 9.)
                for a, b in zip(W[:-1], W[1:]): t = np.clip(((q - a) @ (b - a)) / max(1e-9, ((b - a) ** 2).sum()), 0, 1); far = np.minimum(far, np.linalg.norm(q - a - t[:, None] * (b - a), axis=1))
                k = np.exp(-(far / .42) ** 2) * (.7 + .3 * v[flat, 0]); C[flat] = C[flat] * (1 - .16 * np.clip((far - .5) / .6, 0, 1))[:, None] * (1 - .30 * k[:, None]) + .30 * k[:, None] * SRGB(0x7d8883)
        m.C[i] = np.clip(C, 0, 1)
# ---- floors, and what hands hold on to
def grating(m, x0, x1, z0, z1, y, along='z', lift=True):
    """Open steel grating let into the floor: bars on edge, thin rods across, a flat frame. The floor (and what closes it from below) has to be open there: same numbers in `holes`. About 300 triangles a square metre"""
    w, l = x1 - x0, z1 - z0; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; col, cell = 0x77807d, m.cell; m.cell = .45
    for s in (-1, 1): m.box(.045, .006, l + .09, BARE, 'steel', r=.0015, at=(cx + s * (w / 2 + .0225), y + .0025, cz)); m.box(w, .006, .045, BARE, 'steel', r=.0015, at=(cx, y + .0025, cz + s * (l / 2 + .0225))); m.box(.006, .055, l, IRON, r=0, at=(cx + s * (w / 2 - .003), y - .028, cz)); m.box(w - .012, .055, .006, IRON, r=0, at=(cx, y - .028, cz + s * (l / 2 - .003)))
    a, b = (w, l) if along == 'z' else (l, w); n = int((a - .03) / .034); pitch = (a - .03) / n
    for k in range(n + 1):
        q = -a / 2 + .015 + k * pitch
        if along == 'z': m.box(.006, .034, l - .012, col, 'steel', r=0, at=(cx + q, y - .018, cz), skip='yzZ')
        else: m.box(w - .012, .034, .006, col, 'steel', r=0, at=(cx, y - .018, cz + q), skip='yxX')
    for q in np.arange(-b / 2 + .06, b / 2 - .03, .105):
        if along == 'z': m.box(w - .012, .006, .007, col, 'steel', r=0, at=(cx, y - .0068, cz + q), skip='yxX')
        else: m.box(.007, .006, l - .012, col, 'steel', r=0, at=(cx + q, y - .0068, cz), skip='yzZ')
    if lift: [m.box(.05, .004, .03, K['steel'], 'steel', r=.001, at=(cx + i * (w / 2 - .06), y + .001, cz + j * (l / 2 - .05)), skip='y') for i in (-1, 1) for j in (-1, 1)] # the clamps that hold it down
    m.cell = cell
def sump(m, x0, x1, z0, z1, y, deep=.55, seed=0):
    """What lies under a grating where there is no deck below: a well with pipes, the strum box of the bilge pump, a float switch and a little oily water"""
    w, l = x1 - x0, z1 - z0; cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; t = .02; b = y - deep; rnd = np.random.default_rng(seed + 60); col = 0x8b9a8c
    for s in (-1, 1): m.box(t, deep, l + 2 * t, col, r=0, at=(cx + s * (w / 2 + t / 2), y - deep / 2 - .003, cz), skip='y' + ('X' if s > 0 else 'x')); m.box(w, deep, t, col, r=0, at=(cx, y - deep / 2 - .003, cz + s * (l / 2 + t / 2)), skip='yxX' + ('Z' if s > 0 else 'z')); m.box(w, .09, .012, IRON, r=.002, at=(cx, y - .20, cz + s * l * .22), skip='xX')
    m.box(w, .01, l, 0x3a4440, r=0, at=(cx, b + .002, cz), skip='yxXzZ'); m.box(w, .004, l, 0x10191a, 'polished', r=0, at=(cx, b + .05, cz), skip='yxXzZ')
    for k, (q, r, c) in enumerate(((-.30, .035, SEA), (-.12, .022, K['yellow']), (.02, .028, SEA))): m.pipe([[cx + q * w, b + .22 + .03 * k, z0 - .005], [cx + q * w, b + .22 + .03 * k, z1 + .005]], r, c, 'paint', 12)
    with m.push((cx + w * .27, b + .01, cz - l * .18)): m.box(.20, .16, .26, 0x6d7672, 'grille', r=.006, at=(0, .08, 0)); m.pipe([[0, .15, 0], [0, .30, 0], [0, .30, l * .18 + l / 2 + .0]], .032, SEA, 'paint', 12, bend=.06)
    with m.push((cx + w * .30, b + .02, cz + l * .28)): m.rod(.010, .34, BARE, 'steel', 8); m.turned([[0, .05], [.04, .07], [.045, .10], [.04, .13], [0, .15]], K['orange'], 'plastic', 14); m.box(.07, .05, .07, BOXES, r=.006, at=(0, .36, 0)); m.pipe([[0, .38, 0], [0, .42, 0], [0, .42, l * .23]], .008, K['cable'], 'rubber', 6, bend=.03)
def nonslip(m, x, z, w, l, y, edge=False):
    """A sheet of nonslip coat on the plates, where feet need it: before doors, at ladders, before lockers. edge: a yellow line round it"""
    m.box(w, .004, l, 0x2b3032, 'grit', r=0, at=(x, y + .002, z), skip='y')
    if edge: [m.box(.035, .0052, l, K['yellow'], 'paint', r=0, at=(x + s * (w / 2 + .0175), y + .0026, z), skip='y') for s in (-1, 1)]
def slots(m, y, xs, zs, skip=()):
    """The holes by which floor plates are lifted: a slot near two sides of each plate"""
    for i, (a, b) in enumerate(zip(xs[:-1], xs[1:])):
        for j, (c, e) in enumerate(zip(zs[:-1], zs[1:])):
            if (i, j) in skip or b - a < .3: continue
            for z in (c + .14, e - .14):
                with m.push(((a + b) / 2, y, z), ('x', -np.pi / 2)): m.plate(rounded(.118, .038, .0185, 4), .0016, BARE, 'steel'); m.plate(rounded(.100, .022, .0105, 4), .0024, 0x0b0d0e, 'rubber')
def held(m, kind, a, b, face, r):
    """Remembers what hands can hold, for src/dev/aboard/points (section 5 of docs/submarine-shared.md): a straight piece from a to b"""
    a, b = (np.asarray(q, float) @ m.M.T + m.T for q in (a, b)); f = np.asarray(face, float) @ m.M.T; t = unit(b - a); f = unit(f - t * (f @ t)); m.hands = getattr(m, 'hands', []); m.hands.append((kind, (a + b) / 2, f, t, 2 * r, float(np.linalg.norm(b - a))))
def rail(m, pts, y, h=1.0, col=0x869089):
    """A handrail on posts: the upper bar bends down into the floor at both ends, a second bar half way, a foot plate under each post. With the points where people hold it"""
    p = np.array([[x, y, z] for x, z in pts], float); up = np.array([0, h, 0]); m.pipe(np.concatenate([[p[0]], p + up, [p[-1]]]), .019, col, 'paint', 10, bend=.085); m.pipe(p + up * .52, .011, col, 'paint', 8, bend=.06)
    for i, (a, b) in enumerate(zip(p[:-1], p[1:])):
        l = np.linalg.norm(b - a); k = max(1, int(round(l / .95)))
        for t in np.arange(0, k + (i == len(p) - 2)) / k: q = a + (b - a) * t; end = (i == 0 and t == 0) or (i == len(p) - 2 and t == 1); m.rod(.015, h, col, 'paint', 8, at=q) if not end else None; m.turned([[.045, 0], [.045, .008], [.022, .016]], col, 'paint', 12, at=q)
        if l > .35 and h > .55: held(m, 'rail', a + up, b + up, (0, 1, 0), .019)
def bar(m, pts, face, out=.075, r=.016, col=BARE, every=.9, kind='rail'):
    """A handrail fixed to a wall, a frame or a machine: points of its middle line; face: away from what it is fixed to, `out` in front of it"""
    p = np.asarray(pts, float); f = unit(np.asarray(face, float)); m.pipe(np.concatenate([[p[0] - f * out], p, [p[-1] - f * out]]), r, col, 'steel', 10, bend=.045)
    for a, b in zip(p[:-1], p[1:]):
        l = np.linalg.norm(b - a); n = max(1, int(np.ceil(l / every))); [m.pipe([a + (b - a) * k / n, a + (b - a) * k / n - f * out], r * .7, col, 'steel', 8) for k in range(1, n)]; held(m, kind, a, b, f, r)
    for q in (p[0], p[-1]):
        with aim(m, q - f * out, f): m.turned([[.036, 0], [.036, .006], [.018, .010]], col, 'steel', 12)
def grab(m, at, face, l=.42, along=(0, 1, 0), out=.065, r=.015, col=K['yellow']):
    """A short grip"""
    c, t = np.asarray(at, float), unit(np.asarray(along, float)) * l / 2; bar(m, [c - t, c + t], face, out, r, col, 9, 'grip')
def over(m, a, b, every=.95, r=.0155, col=0x869089):
    """A bar overhead to hold on to in a sea or a list, over a way where nothing stands within reach: hung from whatever is above it. a, b: its ends"""
    a, b = np.asarray(a, float), np.asarray(b, float); up = np.array([0, .15, 0]); m.pipe([a + up, a, b, b + up], r, col, 'paint', 10, bend=.045); n = max(1, int(np.ceil(np.linalg.norm(b - a) / every))); held(m, 'rail', a, b, (0, -1, 0), r)
    for k in range(n + 1):
        q = a + (b - a) * (k / n); m.hold(q + (up if k in (0, n) else [0, r * .6, 0]), (0, 1, 0), 1.3, r=.009, col=col)
def redlamps(m, at, y, power=2.0):
    """Small red lamps of the night lighting overhead, where the strips of the usual ones don't suffice: [(x, z)]"""
    for x, z in at:
        with m.push((x, y, z)): m.box(.13, .045, .24, K['trim'], 'paint', r=.008, at=(0, .0235, 0)); [m.hold((0, .045, q), (0, 1, 0), 1.2) for q in (-.07, .07)]; m.push((0, 0, 0), ('x', np.pi / 2)); m.lamp('red', .10, .20, power); m.pop()
def write_holds(m, zone, root):
    """What was remembered by `held`, as the file the crew reads"""
    import json, os
    out = [dict(id=f'{zone}.{k}.{i}', kind=k, at=[round(float(v), 3) for v in c], face=[round(float(v), 4) for v in f], along=[round(float(v), 4) for v in t], size=round(s, 3), long=round(l, 2)) for i, (k, c, f, t, s, l) in enumerate(getattr(m, 'hands', []))]
    p = os.path.join(root, zone + '.json'); old = json.load(open(p)) if os.path.exists(p) else {}; open(p, 'w').write('{ "points": [\n' + ',\n'.join(json.dumps(q) for q in out) + '\n], "places": ' + json.dumps(old.get('places', [])) + ' }\n'); return len(out)
# ---- insulation
def pins(m, d, zs, a0, a1, col=0x9fae9c, rows=(.30, .70)):
    """The washers that hold the insulation to the hull: two rows round the hull in each quilted piece, four along the boat"""
    for z in zs:
        for s in (0, 1):
            for k in range(int(np.ceil(a0 * SKIN / .62)), int(a1 * SKIN / .62)):
                for q in rows:
                    for e in (-.45, -.15, .15, .45):
                        a = (k + q) * .62 / SKIN if not s else np.pi - (k + q) * .62 / SKIN; R = float(d.R(z + e)) - .131
                        with m.push((np.cos(a) * R, np.sin(a) * R, z + e), ('z', a + np.pi / 2)): h = np.arange(6) * np.pi / 3; P = np.concatenate([[[0, .0065, 0]], np.stack([np.cos(h) * .019, 0 * h + .0035, np.sin(h) * .019], -1)]); m.add(P, unit(P * [18, 0, 18] + [0, 1, 0]), P[:, [0, 2]], [[0, 1 + (i + 1) % 6, 1 + i] for i in range(6)], col, 'steel')
def pads(m, R, y0, y1, n, a0, a1, col=0xa3aa9d, puff=.032):
    """Mattresses laced round a hot casing, about y: n of them side by side from angle a0 to a1, with the hooks of their lacing"""
    for k in range(n):
        g = .006 / R; aa = np.linspace(a0 + (a1 - a0) * k / n + g, a0 + (a1 - a0) * (k + 1) / n - g, 8); vv = np.linspace(y0, y1, 7); A, V = np.meshgrid(aa, vv); u, v = (A - aa[0]) / (aa[-1] - aa[0]) * 2 - 1, (V - y0) / (y1 - y0) * 2 - 1; r = R + .004 + puff * (1 - np.abs(u) ** 6) * (1 - np.abs(v) ** 6) * (1 + .12 * np.sin(u * 7 + k) * np.cos(v * 5 + k * 2)); P = np.stack([np.cos(A) * r, V, np.sin(A) * r], -1)
        N = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))); N *= np.sign((N * np.stack([np.cos(A), 0 * A, np.sin(A)], -1)).sum(-1, keepdims=True)); i = np.arange(A.size).reshape(A.shape); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); X = P.reshape(-1, 3); c = np.cross(X[f[20, 1]] - X[f[20, 0]], X[f[20, 2]] - X[f[20, 0]]); m.add(P, N, np.stack([A * R, V], -1), f if np.dot(c, N.reshape(-1, 3)[f[20, 0]]) > 0 else f[:, ::-1], col, 'lagging')
        for v in np.linspace(y0 + .07, y1 - .07, max(2, int((y1 - y0) / .16))):
            for e in (aa[0] + .035 / R, aa[-1] - .035 / R):
                with m.push((np.cos(e) * (R + .020), v, np.sin(e) * (R + .020)), ('y', -e + np.pi / 2), ('x', np.pi / 2)): m.turned([[.010, 0], [.010, .012], [0, .014]], BARE, 'steel', 6)
            if k: e = a0 + (a1 - a0) * k / n; c = lambda o, h: [np.cos(e + o / R) * (R + h), v, np.sin(e + o / R) * (R + h)]; m.pipe([c(-.041, .032), c(0, .038), c(.041, .032)], .0028, 0x8d8a78, 'cloth', 4)
# ---- things people leave and need: y up, standing on zero or hanging at zero
def dangertag(m, x=0, y=0, z=0, col=0xb3261e, text='DANGER'):
    """A tag tied to a valve or a switch that must not be touched"""
    m.pipe([[x, y, z], [x + .004, y - .05, z + .012]], .0015, 0xd8d4c4, 'cloth', 4); m.box(.055, .10, .0015, K['white'], 'plastic', r=0, at=(x + .005, y - .10, z + .014)); m.box(.055, .032, .0044, col, 'plastic', r=0, at=(x + .005, y - .072, z + .014)); m.word(text, .013, at=(x + .005, y - .072, z + .0169), ink=0xffffff); [m.box(.04, .002, .0036, 0x555555, 'plastic', r=0, at=(x + .005, y - .102 - j * .012, z + .014)) for j in range(4)]
# ---- what can come loose
class loose:
    """`with loose(m, 'tool', 'sinks'):` what is drawn inside is one thing that blow or water can carry off (src/dev/aboard/loose.js, section 10 of docs/submarine-shared.md). kind: floats, sinks, soaks.
    `write_loose` puts the lines for the list into the folder LOOSE_TO, if that is set; tools/boat/loose.mjs checks them"""
    def __init__(self, m, name, kind): self.m, self.name, self.kind = m, name, kind
    def __enter__(self): self.n = len(self.m.P); return self.m
    def __exit__(self, *a):
        P = np.concatenate(self.m.P[self.n:]); l = self.m.__dict__.setdefault('free', []); k = sum(q['name'] == self.name for q in l) + 1; l.append(dict(name=self.name, n=k, kind=self.kind, own=(self.n, len(self.m.P)), lo=P.min(0) - .002, hi=P.max(0) + .002, tris=sum(len(f) for f in self.m.F[self.n:])))
def write_loose(m, zone):
    import json, os
    to = os.environ.get('LOOSE_TO'); free = getattr(m, 'free', [])
    if free: # a box takes along every shape that is wholly inside it, so there must be none of anything else
        R = [(P.min(0), P.max(0)) for P in m.P]; lo, hi = (np.array([q[k] for q in R]) for k in (0, 1))
        for q in free:
            i = np.where((lo >= q['lo']).all(1) & (hi <= q['hi']).all(1))[0]; i = i[(i < q['own'][0]) | (i >= q['own'][1])]; big = (q['hi'] - q['lo']).max()
            if len(i) or big > .65: print(zone, q['name'], q['n'], f'{len(i)} shapes of other things in its box, {big:.2f} m, at', [np.round((lo[k] + hi[k]) / 2, 2).tolist() for k in i[:4]])
    if to: os.makedirs(to, exist_ok=True); json.dump([dict(id=f"{zone}.{q['name']}.{q['n']}", zone=zone, box=[round(float(v), 3) for v in (*q['lo'], *q['hi'])], kind=q['kind'], tris=q['tris']) for q in free], open(os.path.join(to, zone + '.json'), 'w'))
def pocket(m, cols, w=.30, name='LOG'):
    """A holder of sheet metal on a wall for the folders of the watch: zero in the middle of its lower edge on the wall, front to +z"""
    m.box(w, .012, .085, IRON, r=.002, at=(0, .006, .0425)); m.box(w, .15, .004, IRON, r=.001, at=(0, .075, .084)); m.box(w, .26, .004, IRON, r=.001, at=(0, .13, .002)); [m.box(.004, .15, .085, IRON, r=.001, at=(s * (w / 2 - .002), .075, .0425)) for s in (-1, 1)]; m.word(name, .026, at=(0, .07, .0865), ink=0xe8e4d8)
    for k, c in enumerate(cols):
        with loose(m, 'folder', 'soaks'), m.push((-.018 + k * .028, .0135, .016 + k * .026), ('z', (-.03, .045, 0)[k])): m.box(.215, .30, .020, c, 'plastic', r=.003, at=(0, .156, 0)); m.box(.205, .288, .014, K['paper'], 'plastic', r=.001, at=(.006, .156, 0)); m.box(.10, .05, .0008, K['paper'], 'plastic', r=0, at=(0, .25, .0106))
def boardhung(m, l=.10):
    """A clipboard that hangs by its cord from a pin at zero, front to +z"""
    with m.push((0, -.0005, -.01), *TURN['z']): m.rod(.004, .036, BARE, n=8)
    with loose(m, 'clipboard', 'floats'):
        m.pipe([[-.005, -l, .012], [-.009, -.01, .018], [0, .0065, .018], [.009, -.01, .018], [.005, -l, .012]], .0022, 0xb8b2a0, 'cloth', 5, bend=.004)
        with m.push((0, -l - .165, .006), ('x', np.pi / 2)): clipboard(m)
def worksuit(m, col=0x24324a):
    """A working jacket, folded and laid down, and a book: what somebody on watch has with them. Zero where it lies"""
    with loose(m, 'jacket', 'soaks'): m.soft(.27, .035, .23, col, 'cloth', 3.5, 8, at=(0, .0175, 0)); m.soft(.26, .032, .21, col, 'cloth', 3.2, 8, at=(.004, .046, -.004)); m.soft(.15, .022, .055, col, 'cloth', 3, 6, at=(-.02, .064, .06)); m.soft(.12, .020, .05, 0x1c273b, 'cloth', 3, 6, at=(.03, .066, -.05)); m.box(.006, .004, .18, BARE, 'steel', r=.001, at=(.07, .0625, 0))
def book(m, col=0x8a2f24):
    with loose(m, 'book', 'soaks'): m.box(.108, .0015, .175, col, 'plastic', r=0, at=(0, .00085, 0)); m.box(.104, .018, .169, 0xd8d0b8, 'plastic', r=.0005, at=(.001, .0107, 0)); m.box(.108, .0015, .175, col, 'plastic', r=0, at=(0, .0206, 0)); m.box(.0015, .0205, .175, col, 'plastic', r=0, at=(-.0537, .0107, 0)); m.box(.07, .0006, .05, 0xd9c48a, 'plastic', r=0, at=(.0, .0216, -.03))
def jacket(m, R=.125, l=.34, th=.03, col=0x858879):
    """One half of the insulation that is laced round a flange: a stiff shell of glass cloth, lying on its two edges on zero, its length along x. Closed all round, so that it can turn over in the water"""
    a, x = np.linspace(.0, np.pi, 15), np.linspace(-1, 1, 9); A, X = np.meshgrid(a, x); puff = (1 - np.abs(X) ** 8) * (1 - np.abs(A / np.pi * 2 - 1) ** 10) * (1 + .10 * np.sin(A * 9) * np.cos(X * 5)); i = np.arange(A.size).reshape(A.shape); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    def sheet(rad, sign, c):
        P = np.stack([X * l / 2, np.sin(A) * rad, np.cos(A) * rad], -1); N = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))); out = np.stack([0 * A, np.sin(A), np.cos(A)], -1) * sign; N *= np.sign((N * out).sum(-1, keepdims=True) + 1e-9); Q = P.reshape(-1, 3); c_ = np.cross(Q[f[40, 1]] - Q[f[40, 0]], Q[f[40, 2]] - Q[f[40, 0]]); m.add(P, N, np.stack([A * R, X * l / 2], -1), f if np.dot(c_, N.reshape(-1, 3)[f[40, 0]]) > 0 else f[:, ::-1], c, 'cloth'); return P
    sheet(R + th * (.55 + .45 * puff), 1, col); sheet(R, -1, 0xb9b6a6)
    for s in (-1, 1): # the rims: two half rings and two long edges
        m.box(l * .985, .012, th * .62, col, 'cloth', r=.003, at=(0, .006, s * (R + th * .29))); m.pipe(np.stack([0 * a + s * l * .4985, np.sin(a) * (R + th * .28), np.cos(a) * (R + th * .28)], -1)[1:-1], th * .30, col, 'cloth', 8, step=1)
        for w in (-.28, .0, .28): m.pipe([[w * l, .012, s * (R + th * .75)], [w * l + .004, .03, s * (R + th * 1.05)], [w * l + .012, .010, s * (R + th * 1.5)], [w * l + .05, .004, s * (R + th * 2.0)]], .0022, 0x5d5a4c, 'cloth', 5, bend=.01) # the cord it is laced with
def tray_of(m):
    """What was taken off for a repair, kept together in a tin tray: a flange, its nuts, and a brush beside it"""
    with loose(m, 'tray', 'sinks'):
        m.box(.34, .004, .24, BARE, 'steel', r=.001, at=(0, .002, 0)); [m.box(.34, .03, .004, BARE, 'steel', r=.001, at=(0, .016, s * .118)) for s in (-1, 1)]; [m.box(.004, .03, .232, BARE, 'steel', r=.001, at=(s * .168, .016, 0)) for s in (-1, 1)]
        for x, z in ((.05, -.06), (.085, -.02), (.06, .03), (.11, .05), (.125, -.07)): hexhead(m, .014, .014, K['steel'], (x, .005, z))
    with loose(m, 'flange', 'sinks'), m.push((-.275, .0005, .02)): m.turned([[.032, 0], [.085, 0], [.087, .002], [.087, .016], [.085, .018], [.050, .018], [.046, .034], [.032, .034], [.032, 0]], CAST, 'paint', 26, sharp=40)
    with loose(m, 'brush', 'floats'), m.push((-.03, .009, .19), ('y', 1.3)): m.box(.026, .014, .13, 0x8a6a42, 'wood', r=.004); m.box(.022, .016, .05, 0x2a2420, 'cloth', r=.003, at=(0, 0, -.085))
def drinks(m, what, gap=.13):
    """A small shelf with rings that keep what the watch drinks from falling: zero on the wall at its height, front to +z. what: 'bottle', 'mug' or a colour for a mug"""
    n = len(what); m.box(gap * n, .006, .11, BARE, 'steel', r=.002, at=(0, -.003, .055)); m.box(gap * n, .03, .004, BARE, 'steel', r=.001, at=(0, .012, .002))
    for k, w in enumerate(what):
        x = (k - (n - 1) / 2) * gap; r = .0415 if w == 'bottle' else .047; a = np.linspace(.0, 2 * np.pi, 17); m.pipe(np.stack([x + r * np.cos(a), 0 * a + .05, .057 + r * np.sin(a)], -1), .003, BARE, 'steel', 5, step=1); [m.box(.004, .05, .004, BARE, 'steel', r=0, at=(x + e * r, .025, .057)) for e in (-1, 1)]
        with loose(m, 'bottle' if w == 'bottle' else 'mug', 'floats' if w == 'bottle' else 'sinks'), m.push((x, .0005, .057), ('y', -np.pi / 2)): bottle(m) if w == 'bottle' else mug(m, w)
def muffs(m, col=0x6f9a83):
    """Ear defenders on a hook"""
    a = np.linspace(-.25, np.pi + .25, 11); m.pipe([[0, -.003, -.02], [0, -.003, .05], [0, .026, .064]], .005, BARE, 'steel', 6)
    with loose(m, 'muffs', 'floats'): m.pipe(np.stack([.072 * np.cos(a), -.062 + .072 * np.sin(a), 0 * a + .035], -1), .0065, 0x26292b, 'plastic', 6, step=1); [m.soft(.036, .095, .07, col, 'plastic', 3, 6, at=(e * .066, -.115, .037)) and None or m.soft(.02, .09, .066, 0x1d2022, 'vinyl', 3, 5, at=(e * .045, -.115, .037)) for e in (-1, 1)]
def bucket(m, mop=True):
    m.turned([[0, .006], [.11, .006], [.115, .0], [.118, .006], [.145, .27], [.152, .272], [.152, .282], [.14, .28], [.113, .02], [0, .02]], 0x50606a, 'plastic', 22); m.turned([[.138, .2], [0, .2]], 0x6b7370, 'gloss', 20); m.pipe([[-.15, .26, 0], [-.13, .34, .06], [0, .37, .09], [.13, .34, .06], [.15, .26, 0]], .004, BARE, 'steel', 6, bend=.05)
def spray(m, col=0xd9ded8): m.turned([[0, 0], [.034, 0], [.038, .01], [.038, .13], [.014, .17], [.014, .19]], col, 'plastic', 14); m.box(.03, .035, .07, 0x9c2f26, 'plastic', r=.006, at=(0, .205, .012)); m.box(.008, .04, .008, 0x9c2f26, 'plastic', r=.002, at=(0, .18, .035))
def rag(m, col=0x8d3a2c, seed=0): m.soft(.22, .018, .15, col, 'cloth', 3, 6, at=(0, .009, 0)); m.soft(.13, .03, .10, col, 'cloth', 3, 6, at=(.03, .022, .02))
def toolbag(m):
    """An open canvas bag with tools"""
    for s in (-1, 1): m.soft(.42, .24, .035, 0x4d4a38, 'cloth', 5, 6, at=(0, .12, s * .085)); m.pipe([[-.09, .18, s * .10], [-.08, .30, s * .09], [.08, .30, s * .09], [.09, .18, s * .10]], .008, 0x33301f, 'cloth', 6, bend=.05); m.soft(.035, .22, .18, 0x4d4a38, 'cloth', 4, 5, at=(s * .2, .11, 0))
    m.box(.38, .04, .15, 0x24241d, 'cloth', at=(0, .09, 0)); [m.pipe([[x, .10, z], [x + dx, .33, z + .01]], r, c, su, 8) for x, z, dx, r, c, su in ((-.12, .02, -.05, .011, BARE, 'polished'), (-.03, -.03, .03, .014, 0xa8281f, 'plastic'), (.05, .03, .02, .012, 0xc9961a, 'plastic'), (.12, -.01, .05, .009, BARE, 'polished'))]; m.box(.05, .016, .11, BARE, 'polished', r=.003, at=(-.172, .335, .03))
def stool(m, h=.62):
    m.turned([[0, h - .05], [.15, h - .05], [.165, h - .035], [.165, h - .012], [.14, h], [0, h + .004]], 0x22272a, 'vinyl', 24); m.turned([[.028, .05], [.028, h - .05]], BARE, 'steel', 12); m.turned([[0, 0], [.17, 0], [.17, .012], [.05, .03], [.03, .07]], IRON, 'paint', 24); [hexhead(m, .011, .012, K['steel'], (.14 * np.cos(a), .012, .14 * np.sin(a))) for a in np.arange(4) * np.pi / 2 + .6]; a = np.linspace(0, 2 * np.pi, 17); m.pipe(np.stack([.15 * np.cos(a), 0 * a + .22, .15 * np.sin(a)], -1), .010, BARE, 'steel', 7, closed=True, step=1); [m.pipe([[.02 * np.cos(q), .22, .02 * np.sin(q)], [.15 * np.cos(q), .22, .15 * np.sin(q)]], .008, BARE, 'steel', 6) for q in (0, np.pi)]
def notice(m, w, h, title, lines, col=K['white'], bar=None):
    """A laminated sheet on a wall, zero on the wall, front to +z"""
    m.box(w, h, .003, col, 'plastic', r=.001, at=(0, 0, .002)); top = h / 2 - .035
    if bar is not None: m.box(w, .05, .0060, bar, 'plastic', r=0, at=(0, h / 2 - .025, .002))
    m.word(title, min(.022, w / len(title) * 1.45), at=(0, h / 2 - .027, .0056 if bar is not None else .0042), ink=0xffffff if bar is not None else 0x15181a); [m.word(t, min(.012, w / max(8, len(t)) * 1.4), at=(0, top - .035 - k * .022, .0042), ink=0x24282a) for k, t in enumerate(lines)]; [m.turned([[.005, 0], [.005, .002], [0, .003]], K['steel'], 'steel', 6) for _ in ()]
# ---- the reactor: thick walls of panels, heavy windows
def holed(m, x, n, z0, z1, y0, y1, holes, col, surf='paint'):
    """An upright sheet at x that looks to n (1 or -1), with openings [z0, z1, y0, y1] cut exactly"""
    zz = sorted({z0, z1, *[q for h in holes for q in h[:2]]}); yy = sorted({y0, y1, *[q for h in holes for q in h[2:]]})
    for a, b in zip(zz[:-1], zz[1:]):
        for c, e in zip(yy[:-1], yy[1:]):
            if not any(h[0] - 1e-6 < a and b < h[1] + 1e-6 and h[2] - 1e-6 < c and e < h[3] + 1e-6 for h in holes): m.grid((x, c, b if n > 0 else a), (0, 0, a - b if n > 0 else b - a), (0, e - c, 0), col, surf, off=(a, c))
def leadpanel(m, w, h, col, deep=.03, step=.19, r=.011):
    """A shielding panel with countersunk edges and its bolts, front at +z, zero in the middle of its back"""
    m.box(w, h, deep, col, r=.007, at=(0, 0, deep / 2), skip='z'); nx, ny = max(2, int(w / step) + 1), max(2, int(h / step) + 1); P = [(x, s * (h / 2 - .035)) for x in np.linspace(-w / 2 + .035, w / 2 - .035, nx) for s in (-1, 1)] + [(s * (w / 2 - .035), y) for y in np.linspace(-h / 2 + .035, h / 2 - .035, ny)[1:-1] for s in (-1, 1)]
    for x, y in P:
        with lie(m, (x, y, deep)): m.turned([[r * 1.5, 0], [r * 1.5, .003], [0, .003]], BARE, 'steel', 8); hexhead(m, r, .011, K['steel'], (0, .003, 0))
