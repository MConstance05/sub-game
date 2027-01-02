# What stands, hangs and lies about in the living quarters: light walls with their doors, bunks with curtains, tables, lockers, kitchen and washroom fittings, the small belongings of
# a crew. Each thing is drawn round the middle of its foot with its front at +z, x to the right. `face` puts that into a box of the boat's description. Used by living.py; README.md there
from structure import *
from loosened import loose, looses
def it(m, name, kind, draw):
    """One loose thing in the middle of a line"""
    with m.push((0, .0015, 0)), loose(m, name, kind): draw()
from lived import *

WOOD, TEAK, OAK, CREAM, PALEW, NAVY, CURTAIN, SHEET, INOX, KICK = 0x6a4c38, 0x57372a, 0x94754f, 0xa79d84, 0x969b90, 0x1f3355, 0x284a7c, 0xa6a9a5, 0x9ba0a2, 0x33383b
CARD, GREYBLUE, BURGUNDY, TILE, INK_ = 0x9a7448, 0x566a7c, 0x5a1f22, 0x8f9287, 0x15181a
TURN = {'X': np.pi / 2, 'x': -np.pi / 2, 'z': np.pi, 'Z': 0.}
def face(m, d, id, to):
    """Use with `with`: the place of the piece `id`, its front looking to 'X' starboard, 'x' port, 'Z' aft, 'z' forward. m.w, m.h, m.l are its width, height and depth from there"""
    x, y, z, w, h, l = d.box(id); m.w, m.h, m.l = (l, h, w) if to in 'xX' else (w, h, l); return m.push((x, y - h / 2, z), ('y', TURN[to]))

def sheetlike(m, P, col, surf='cloth', both=True, flip=False, thick=.003, wrap=False):
    """A bent surface from a field of points (rows, columns, 3); both: seen from both sides; wrap: its last column is its first. Directions come from the faces, so tight folds keep theirs"""
    P = np.asarray(P, float); i = np.arange(P.shape[0] * P.shape[1]).reshape(P.shape[:2]); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); f = f[:, ::-1] if flip else f; X = P.reshape(-1, 3); g = np.cross(X[f[:, 1]] - X[f[:, 0]], X[f[:, 2]] - X[f[:, 0]]); N = np.zeros_like(X)
    for k in range(3): np.add.at(N, f[:, k], g)
    N = N.reshape(P.shape)
    if wrap: N[:, 0] = N[:, -1] = N[:, 0] + N[:, -1]
    N = unit(N); du = np.linalg.norm(np.diff(P, axis=1), axis=-1).mean(0); dv = np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1); U = np.stack(np.meshgrid(np.append(0, np.cumsum(du)), np.append(0, np.cumsum(dv))), -1); m.add(P, N, U, f, col, surf)
    if both: m.add(P - N * thick, -N, U, f[:, ::-1], col, surf)
def loft(m, rings, col, surf='steel', n=28, cap=True, inside=False):
    """Rounded body through level outlines from below to above: (x, z, half width, half depth, y, squareness)"""
    a = np.linspace(0, 2 * np.pi, n + 1); P = np.array([[[x + rx * np.sign(np.cos(t)) * abs(np.cos(t)) ** (2 / p), y, z - rz * np.sign(np.sin(t)) * abs(np.sin(t)) ** (2 / p)] for t in a] for x, z, rx, rz, y, p in rings]); sheetlike(m, P, col, surf, both=False, flip=inside, wrap=True)
    if cap:
        t = P[-1][:-1]; c = t.mean(0); m.add(np.concatenate([[c], t]), np.repeat([[0., 1, 0]], n + 1, 0), np.concatenate([[c], t])[:, [0, 2]], [[0, k + 1, (k + 1) % n + 1] for k in range(n)], col, surf)
def noise1(m, n, k=3): q = m.rnd.normal(size=n + 2 * k); w = np.hanning(2 * k + 1); return np.convolve(q, w / w.sum(), 'same')[k:-k]

def curtain(m, a, b, y0, y1, col=CURTAIN, pitch=.125, deep=.028, full=None, rail=True, rows=3, both=True):
    """Hangs along x from a to b, between heights y0 and y1. full: how much cloth it is (as wide as that when drawn), so that an open one is a thick bunch"""
    full = full or (b - a); k = max(3, int(full / pitch)); squeeze = min(1., (b - a) / full); n = k * (4 if squeeze > .8 else 6); u = np.linspace(0, 1, n + 1); v = np.linspace(0, 1, rows + 1)[:, None]; lean = m.rnd.uniform(-.004, .016); col = tone(m, col, .07); amp = deep * (1 + 1.1 * (1 - squeeze)); ph = u * k * 2 * np.pi + noise1(m, n + 1, 9) * 2.0
    wide = .55 + .45 * v; X = a + (b - a) * u[None] + np.cos(ph)[None] * min(.008, (b - a) / k * .10) * v; Z = np.sin(ph)[None] * amp * wide + noise1(m, n + 1, 12)[None] * .03 * v + lean * v ** 2; Y = y1 - (y1 - y0) * v + (noise1(m, n + 1, 14) * .010)[None] * v
    sheetlike(m, np.stack([X, np.broadcast_to(Y, X.shape), Z], -1)[::-1], col, 'cloth', both=both, thick=min(.003, (b - a) / k * .05))
    if rail: 
        for q in np.linspace(a + .01, b - .01, max(2, k // 3)): m.box(.010, .018, .010, K["steel"], "steel", r=0, at=(q, y1 + .006, 0))

def knobround(m, x, y, z, r=.011): 
    with m.push((x, y, z), ('x', np.pi / 2)): m.turned([[r * 1.3, .002], [r, .003], [r * .9, .008], [0, .008]], K['steel'], 'steel', 12)
def latch(m, x, y, z): m.box(.034, .050, .004, K['trim'], 'steel', r=.0015, at=(x, y, z + .002)); m.box(.022, .030, .003, K['dark'], 'steel', r=.001, at=(x, y - .004, z + .0045)); m.box(.024, .010, .008, K['steel'], 'steel', r=.002, at=(x, y + .012, z + .006))
def lever(m, x, y, z, s=1):
    with m.push((x, y, z), ('x', np.pi / 2)): m.rod(.022, .005, K['steel'], n=16)
    m.pipe([[x, y, z], [x, y, z + .045], [x + s * .10, y, z + .045]], .008, K['steel'], 'steel', 8, bend=.015)
def pull(m, x, y, z, w=.12, up=False): a = (0, w / 2, 0) if up else (w / 2, 0, 0); c = np.array([x, y, z]); a = np.array(a); m.pipe([c - a, c - a + [0, 0, .032], c + a + [0, 0, .032], c + a], .006, K['steel'], 'steel', 7, bend=.012)

# ---- to hold on to. Each also leaves the place for the hands in m.pts; life.py writes them to src/dev/aboard/points (form: src/dev/aboard/crew/points.js)
def pt(m, kind, at, face, along=None, **k):
    w = lambda v: [round(float(q), 4) for q in m.M @ np.asarray(v, float)]; o = dict(kind=kind, at=[round(float(q), 3) for q in m.M @ np.asarray(at, float) + m.T], face=w(face), **k)
    if along is not None: o['along'] = w(along)
    if m.now in PARTS: o['part'] = m.now
    m.__dict__.setdefault('pts', []).append(o)
PARTS = set() # the pieces of the description, filled by life.py
def handrail(m, a, b, to, off=.062, r=.0155, col=0xa9adae):
    """A round steel rail on a wall from a to b, [x, y, z] on the wall itself; to: the way the wall looks. It bends back into the wall at both ends and stands on feet between"""
    a, b, to = np.array(a, float), np.array(b, float), np.array(to, float); u = unit(b - a); L = float(np.linalg.norm(b - a)); o = to * off; m.pipe([a, a + o, b + o, b], r, col, 'steel', 12, bend=.045, step=.3); pt(m, 'rail', (a + b) / 2 + o + to * r, to, u, size=round(2 * r, 3), long=round(L - .09, 3))
    base = np.stack([u, np.cross(to, u), to], 1) # the plates at the wall
    for q in [0, L] + [L * k / (n + 1) for n in [int(L / .95)] for k in range(1, n + 1)]:
        c = a + u * q; M, T = m.M, m.T; m.M, m.T = M @ base, M @ c + T
        with m.push((0, 0, 0), ('x', np.pi / 2)): m.turned([[0, 0], [.030, 0], [.029, .004], [.018, .006], [r, .007]], col, 'steel', 16); 0 < q < L and m.turned([[.007, .004], [.007, off - r * .6]], col, 'steel', 8)
        [m.turned([[.0045, 0], [.0035, .0016], [0, .0016]], K['steel'], 'steel', 6) or m.pop() for x in (-.022, .022) if m.push((x, 0, .004), ('x', np.pi / 2)) or True]; m.M, m.T = M, T
def overrail(m, a, b, r=.0165, col=0xa9adae):
    """A rail under the deck above from a to b, [x, y, z], hung from it every 90 cm: what one walks along with a hand up when the boat leans"""
    a, b = np.array(a, float), np.array(b, float); u = unit(b - a); L = float(np.linalg.norm(b - a)); m.pipe([a, b], r, col, 'steel', 12, step=.3); pt(m, 'rail', (a + b) / 2 - [0, r, 0], (0, -1, 0), u, size=round(2 * r, 3), long=round(L, 3)); n = max(2, int(round(L / .9)) + 1)
    for k in range(n): c = a + u * (.06 + (L - .12) * k / (n - 1)); m.hold(c + [0, r * .8, 0], (0, 1, 0), .8, .0085, col)
    for e, g in ((a, -u), (b, u)): m.soft(*(np.abs(g) * .012 + .040), col, 'steel', 2.4, 6, at=e)
def grip(m, x, y, z, L=.32, up=True, off=.055, r=.0125, col=0xa9adae):
    """A short bar to hold on to beside a door, on a wall that looks to +z"""
    handrail(m, [x, y - L / 2, z] if up else [x - L / 2, y, z], [x, y + L / 2, z] if up else [x + L / 2, y, z], (0, 0, 1), off, r, col); m.pts[-1]['kind'] = 'grip'

# ---- light walls
def pane(m, along, s0, s1, lo, top, at, sg, col, surf, step=.15):
    """One side of a wall: along 'x' or 'z' from s0 to s1, at the other coordinate, looking to sg; top(s) its height there"""
    n = max(1, int(np.ceil((s1 - s0) / step))); s = np.linspace(s0, s1, n + 1); t = np.array([max(lo + .01, top(q)) for q in s]); k = max(1, int(np.ceil((t.max() - lo) / step))); v = np.linspace(0, 1, k + 1)[:, None]; Y = lo + (t - lo)[None] * v; slip = m.rnd.uniform(0, 9, 2); S = np.broadcast_to(s, Y.shape); A = np.full(Y.shape, at); P = np.stack([S, Y, A] if along == 'x' else [A, Y, S], -1); N = np.zeros_like(P); N[..., 2 if along == 'x' else 0] = sg
    i = np.arange(Y.size).reshape(Y.shape); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); front = (along == 'x') == (sg > 0); m.add(P, N, np.stack([S + slip[0], Y + slip[1]], -1), f if front else f[:, ::-1], tone(m, col, .055 if surf == 'wood' else .03), surf)
def walls(m, d, group, a=(CREAM, 'paint'), b=(CREAM, 'paint'), head=2.0, joint=.92, heads={}, sides={}, only=0, to_hull=True):
    """All light walls 'wall.<group>.*' of the description: panels in steel strips, kick plates, jambs and lintels. a: the side looking to port or forward, b: to
    starboard or aft; sides: the same for single lines of walls, by their letter; only: -1 or 1, when the other side belongs to the next zone"""
    lines = {}
    for id, p in d.parts.items():
        if id.startswith(f'wall.{group}.'): lines.setdefault(id.split('.')[2].rstrip('0123456789'), []).append((id, p['box']))
    for name, l in lines.items():
        across = l[0][1][5] < .06 and l[0][1][3] > .06; c, w = (0, 3) if across else (2, 5); l.sort(key=lambda q: q[1][c]); at = l[0][1][2 if across else 0]; ax = 'x' if across else 'z'; R = float(d.R(at)) - .07 if across else 0; (ca, sa), (cb, sb) = sides.get(name, (a, b))
        top = (lambda s: min(d.top if d.top is not None else 9, np.sqrt(max(0, R * R - s * s)))) if across else (lambda s, h=d.roof(abs(at), l[0][1][2], .10): h); hh = heads.get(name, head)
        def piece(s0, s1, lo, low):
            for sg, col, su in ((-1, ca, sa), (1, cb, sb)):
                if only and sg != only: continue
                xs = [q for q in np.arange(np.ceil(s0 / joint) * joint, s1, joint) if s0 + .12 < q < s1 - .12]; [pane(m, ax, q0, q1, lo, top, at + sg * .020, sg, col, su) for q0, q1 in zip([s0] + xs, xs + [s1])]; xs = xs + ([s0 + .018, s1 - .018] if s1 - s0 > .09 else [])
                for q in xs:
                    h = top(q) - lo; h > .1 and m.box(*((.036, h - .004, .006) if across else (.006, h - .004, .036)), K['trim'], 'steel', r=.002, at=((q, lo + h / 2, at + sg * .022) if across else (at + sg * .022, lo + h / 2, q)))
                    for y in np.arange(lo + .12, lo + h - .05, .48):
                        with m.push((q, y, at + sg * .0252) if across else (at + sg * .0252, y, q), ('y', 0 if across and sg > 0 else np.pi if across else sg * np.pi / 2), ('x', np.pi / 2)): m.turned([[.0045, 0], [.0035, .0016], [0, .0016]], K['steel'], 'steel', 6)
                mid, L = (s0 + s1) / 2, s1 - s0
                if low: m.box(*((L, .11, .008) if across else (.008, .11, L)), KICK, 'rubber', r=.002, at=((mid, lo + .055, at + sg * .0255) if across else (at + sg * .0255, lo + .055, mid)))
        sb_ = [(q[1][c] - q[1][w] / 2, q[1][c] + q[1][w] / 2) for q in l]
        for k in range(1, len(sb_)): # pieces that touch or overlap in the description go on without a frame between them
            if sb_[k][0] - sb_[k - 1][1] < .12: sb_[k] = (sb_[k - 1][1], max(sb_[k][1], sb_[k - 1][1] + .01))
        for k, (s0, s1) in enumerate(sb_):
            if to_hull and across and abs(s1) > 2.85 and d.no != 3 and k == len(sb_) - 1 and s1 > 0: s1 = min(R, float(np.sqrt(R * R - (d.y + .0) ** 2)) if abs(d.y) > .01 else R)
            if to_hull and across and abs(s0) > 2.85 and d.no != 3 and k == 0 and s0 < 0: s0 = -min(R, float(np.sqrt(R * R - d.y ** 2)))
            with m.part(l[k][0]): piece(s0, s1, d.y, True)
        fz, fd = (at + only * .019, .037) if only else (at, .075) # where the other side belongs to the next zone, each draws its half of the frame, lit from its own side
        for (a0, a1), (b0, b1) in zip(sb_[:-1], sb_[1:]): # the gap between two pieces: lintel and frame
            if b0 - a1 < .12: continue
            piece(a1, b0, d.y + hh, False); h = hh
            for q, sg in ((a1, 1), (b0, -1)): m.box(*((.05, h, fd) if across else (fd, h, .05)), K['trim'], 'steel', r=.006, at=((q - sg * .012, d.y + h / 2, fz) if across else (fz, d.y + h / 2, q - sg * .012)))
            m.box(*((b0 - a1, .05, fd) if across else (fd, .05, b0 - a1)), K['trim'], 'steel', r=.006, at=(((a1 + b0) / 2, d.y + h + .018, fz) if across else (fz, d.y + h + .018, (a1 + b0) / 2)))
        for s0, s1 in ((sb_[0][0], sb_[-1][1]),): # a rail at the ceiling
            if d.top is not None: m.box(*((s1 - s0, .05, .07) if across else (.07, .05, s1 - s0)), K['trim'], 'steel', r=.004, at=(((s0 + s1) / 2, d.top - .025, at) if across else (at, d.top - .025, (s0 + s1) / 2))) if d.no != 2 or not across else None
def crosswall(m, d, z, doors, a, b, only=0, x=4.6, name=None, head=2.05):
    """A light wall across the whole boat with the doorways named in the description"""
    DD = [d.doors[q] for q in doors]; n = name or f'X{abs(round(z * 10))}'; at = -x; k = 0
    for q in DD + [None]:
        e = q['at'][0] - q['wide'] / 2 if q else x; d.parts[f'wall.{n}.a{k}'] = dict(box=[(at + e) / 2, d.y + 1, z, e - at, 2, .05]); at = q['at'][0] + q['wide'] / 2 if q else 0; k += 1
    walls(m, d, n, a, b, head=head, only=only)
    if only: [m.throats.append([q['at'][0], d.y, d.y + head, q['wide'], z, only]) for q in DD] # the next room gives light too
def leaf(m, x, y, z, w, turn, sign='', col=(WOOD, 'wood'), h=1.96, s=1, louvre=True, glass=False):
    """A light door, its hinge at x, z; the leaf reaches from there along its own +x. turn: direction of the leaf about y. s: the side the sign looks to"""
    with m.push((x, y, z), ('y', turn)):
        m.box(w, h, .030, col[0], col[1], r=.004, at=(w / 2, h / 2 + .012, 0))
        for sg in (-1, 1):
            for q in (.014, w - .014): m.box(.028, h, .004, K['trim'], 'steel', r=.001, at=(q, h / 2 + .012, sg * .0155))
            for q in (.03, h - .005): m.box(w - .004, .03, .004, K['trim'], 'steel', r=.001, at=(w / 2, q, sg * .0168))
            if louvre: m.box(w * .6, .22, .006, K['trim'], 'steel', r=.002, at=(w / 2, .26, sg * .0175)); [m.box(w * .54, .008, .008, K['dark'], 'steel', r=.002, at=(w / 2, .18 + k * .024, sg * .0205)) for k in range(7)]
            with m.push((0, 0, 0), ('y', 0 if sg > 0 else np.pi)): lever(m, sg * (w - .06), 1.0, .0155, -sg)
        for q in (.25, h / 2, h - .22): m.rod(.009, .09, K['steel'], n=8, at=(-.004, q - .045, 0))
        if sign:
            with m.push((w / 2, 1.55, s * .0165), ('y', 0 if s > 0 else np.pi)): plaque(m, sign)
def plaque(m, text, h=.026, w=None, col=0x1d2224, ink=0xe8e4d8): m.word('  ' + text + '  ', h, at=(0, 0, .0022), ink=ink, back=col) # no plate: one would throw its shadow on the nearest points of the wall, which are far apart
def lamps(m, d, at, l=.9, w=.26, power=1., h=2.13, red=True):
    for x, z in at:
        with m.push((x, d.y + h, z)): light(m, l, w, power=power, red=red)
def plain(m, w, h, at, col, surf='polished'): # a surface without any grain: a mirror, the glass of a picture
    x, y, z = at; P = [[x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z]]; m.add(P, [[0, 0, 1.]] * 4, np.zeros((4, 2)), [[0, 1, 2], [0, 2, 3]], col, surf)
def sign(m, d, x, up, z, to, text, **k):
    with m.push((x, d.y + up, z), ('y', TURN[to])): plaque(m, text, **k)

# ---- sleeping
def blanket(m, w, l, y, col, seed_rough=.010, head=0.55, drop=.05, stripe=None, away=0.):
    """Over a mattress whose middle is 0, w along x (the length), l across; the folded edge lies `head` from the +x end. stripe: a second colour in bands; away: pushed this far down the bed in a heap"""
    nx, nz = 24, 12; x1 = w / 2 - head - away; u, v = np.meshgrid(np.append(np.linspace(-w / 2 + .03, x1 - .125, nx - 4), [x1 - .120, x1 - .07, x1 - .015, x1]), np.array([-1, -.975, -.94, -.72, -.45, -.15, .15, .45, .72, .94, .975, 1])); r = np.random.default_rng(int(m.rnd.integers(1 << 30))); h = np.zeros_like(u)
    for _ in range(7): a = r.uniform(0, np.pi) if not away else r.uniform(-.5, .5); f = r.uniform(5, 16) * (1 + away); h += np.sin((u * np.cos(a) + v * l / 2 * np.sin(a)) * f + r.uniform(0, 6)) * r.uniform(.2, 1)
    h = h / np.abs(h).max() * .5 + .5; edge = np.clip((abs(v) - .94) / .06, 0, 1); rough = seed_rough * (1 + 5 * away); Z = v * (l / 2 + .006); Y = y + .010 + h * rough * 1.6 * (1 - edge) - edge ** 2 * drop + np.clip((u - x1 + .121) * 400, 0, 1) * .005 - (u >= x1 - 1e-6) * .012; k = len(m.C); sheetlike(m, np.stack([u, Y, -Z], -1), col, 'cloth', both=False)
    if stripe is not None: band = np.isin(np.arange(nx) % 6, (0, 1)); m.C[k][np.broadcast_to(band, u.shape).reshape(-1)] = SRGB(stripe)
    if not away: m.C[k][np.broadcast_to(np.arange(nx) >= nx - 3, u.shape).reshape(-1)] = SRGB(SHEET) * .96 # the sheet folded back over its edge
    else: m.soft(.16, .07, l - .06, tone(m, col, .02), 'cloth', 2.6, 6, at=(x1 + .02, y + .034, 0))
BERTHS = [] # where somebody could lie: filled while a room is built, read by life.py
@looses('pillow', 'soaks')
def pillow(m, x, y, z, turn=0., col=SHEET, w=.34, l=.52):
    with m.push((x, y, z), ('y', turn)): m.soft(w, .085, l, col, 'cloth', 3.6, 4, at=(0, .036, 0)); m.soft(w * .86, .105, l * .84, col, 'cloth', 2.7, 4, at=(0, .037, 0))
def ticking(m, w, l, y): # the striped cover of a bare mattress
    for k in range(int(l / .026)): m.grid((-w / 2 + .02, y, l / 2 - .016 - k * .026), (w - .04, 0, 0), (0, 0, -.007), 0x2b3550, 'cloth', 8, 1)
TIERS = (.10, .78, 1.46)
def behind(m, w, h, f):
    """The back of a row of berths, where the crew walks along the hull: lockers let into it, a cover over the wiring, a rail to hold on to"""
    r = m.rnd; k = int(r.integers(4)); u = w / 3
    with m.push((0, 0, -f + .0005), ('y', np.pi)):
        for j, q in enumerate((-u, 0, u)):
            t = (j + k) % 4; W = u - .075
            if t < 3: # locker doors: one below, one above
                for y, H in ((.42, .56), (1.47, .44)):
                    m.box(W, H, .016, 0x9aa19a, r=.005, at=(q, y, .006)); m.box(.020, .07, .012, K['steel'], 'steel', r=.003, at=(q + W / 2 - .05, y, .019)); m.box(.012, .05, .012, K['steel'], 'steel', r=.002, at=(q - W / 2 + .004, y + H * .3, .013)); m.box(.012, .05, .012, K['steel'], 'steel', r=.002, at=(q - W / 2 + .004, y - H * .3, .013))
                    for e in range(4): m.box(W * .5, .006, .003, LEAD, 'plastic', r=.001, at=(q - .03, y - H * .32 + e * .016, .0152))
                    m.push((q - .03, y + H * .32, .0144)); m.box(.20, .042, .0015, 0xb7b6a8, 'plastic', r=.0004); m.word(['LIFE JACKETS', 'BEDDING', 'AIR MASKS', 'PILLOWS', 'FIRST AID', 'SPARE CURTAINS'][int(r.integers(6))], .019, at=(0, 0, .0016), ink=0x1b2022); m.pop()
            else: # the wiring of the lamps and fans: a cover with its screws, a box, pipes up to the deck above
                m.box(W, .72, .006, 0xa4aaa2, r=.002, at=(q, .56, .003)); screws(m, [(q + a * (W / 2 - .025), .56 + b) for a in (-1, 1) for b in (-.33, 0, .33)], .006, z=.006); m.box(.26, .30, .09, 0x8d9690, r=.008, at=(q, 1.50, .045)); m.word('BERTH LIGHTS', .018, at=(q, 1.60, .0912), ink=0x1b2022); [m.pipe([[q + e, 1.65, .03], [q + e, h + .12, .03]], .009, 0xa3aaa4, 'paint', 7) for e in (-.06, 0, .06)]; m.dot(0x59e08a, .006, at=(q + .07, 1.54, .0915))
        m.pipe([[-w / 2 + .10, 1.10, 0], [-w / 2 + .10, 1.10, .055], [w / 2 - .10, 1.10, .055], [w / 2 - .10, 1.10, 0]], .013, 0xa9adae, 'steel', 9, bend=.035); [m.turned([[.030, 0], [.030, .005], [.016, .009]], 0xa9adae, 'steel', 12) for _ in ()]
        for q in (-.02, ): m.pipe([[q, 1.10, 0], [q, 1.10, .055]], .009, 0xa9adae, 'steel', 7)
def bunks(m, w=2.0, l=.75, h=1.95, head=1, state=None, names=True, things=True, pans=WOOD, plain=False, cloth=CURTAIN, closed=.55, backs=False):
    """Three berths above one another, w long, front at +z. head: at which end (x) the pillows are. Under each mattress is a locker; its lid is the berth itself, as aboard real boats"""
    f = l / 2; r = m.rnd; was = m.cell; m.cell = .30
    for s in (-1, 1):
        m.box(.030, h, l - .01, CREAM, r=.004, at=(s * (w / 2 - .016), h / 2, -.004)); m.box(.038, h, .018, K['trim'], 'steel', r=.004, at=(s * (w / 2 - .018), h / 2, f - .010))
    m.box(w - .03, h - .1, .012, PALEW, r=.002, at=(0, h / 2, -f + .012)); m.box(w - .06, .09, .03, KICK, 'rubber', r=.003, at=(0, .05, f - .06))
    for q in (-w / 6, w / 6): m.box(.05, h - .12, .010, K['trim'], 'steel', r=.002, at=(q, h / 2, -f + .006), skip='Z') # battens behind, where one can walk past
    backs and behind(m, w, h, f)
    first = len(m.P)
    for e, y in ((-head, .52), (-head, 1.18), (head, 1.18)): # grips and steps to climb by, at the foot end; one at the other end to hold on to
        m.pipe([[e * (w / 2 - .018), y, f], [e * (w / 2 - .018), y, f + .045], [e * (w / 2 - .018), y + .17, f + .045], [e * (w / 2 - .018), y + .17, f]], .008, K['steel'], 'steel', 7, bend=.02); y > 1 and pt(m, 'grip', (e * (w / 2 - .018), y + .085, f + .053), (0, 0, 1), (0, 1, 0), size=.016, long=.12)
    for i, y in enumerate(TIERS):
        st = (state[i] if state else 'shut' if r.random() < closed else 'half' if r.random() < .6 else 'open'); up = (TIERS[i + 1] if i < 2 else h + .06) # where the next pan begins
        m.box(w - .062, .150, l - .05, CREAM, r=.006, at=(0, y + .075, -.012)); m.box(w - .066, .112, .012, pans, 'wood', r=.003, at=(0, y + .072, f - .030))
        for q in (.006, .139): m.box(w - .064, .016, .020, K['trim'], 'steel', r=.003, at=(0, y + q + .002, f - .028))
        for q in (-.86, .1, .62): knobround(m, q * w / 2, y + .078, f - .024)
        m.box(.15, .034, .003, K['dark'], 'plastic', r=.001, at=(-.25 * w, y + .078, f - .0225)); names and m.word(f'RACK {int(r.integers(1, 99)):02d}', .018, at=(-.25 * w, y + .078, f - .0205), ink=0xd8d4c8)
        my = y + .150; m.soft(w - .09, .095, l - .07, SHEET, 'cloth', 9, 3 if st == 'shut' else 5, at=(0, my + .046, -.014)) # mattress
        if st != 'shut' or plain:
            with m.push((0, 0, -.012), ('y', 0 if head > 0 else np.pi)):
                free = False
                if r.random() < .14 and things: ticking(m, w - .1, l - .08, my + .0955); pillow(m, w / 2 - .30, my + .09, .05, .4, 0x8d8f88); it(m, 'bedding', 'soaks', lambda: m.soft(.42, .09, .34, int(r.choice([0x3b4c66, 0x5b6470])), 'cloth', 5, 6, at=(-w / 2 + .40, my + .14, 0))) # nobody's: the mattress bare, the blanket folded at its foot
                else:
                    k = int(r.integers(len(QUILTS))) if things else 0; blanket(m, w - .09, l - .07, my + .094, QUILTS[k][0], .012, stripe=QUILTS[k][1], away=(off := .0 if not things or r.random() < .6 else r.uniform(.25, .75))); free = not off; pillow(m, w / 2 - .25, my + .085, r.uniform(-.06, .06), r.uniform(-.35, .35), int(r.choice([SHEET, SHEET, 0x8fa0a8, 0x6a7686, 0x5a2a2c])) if things else SHEET)
                    if things and r.random() < .35: pillow(m, w / 2 - .22, my + .15, r.uniform(-.08, .08), r.uniform(-.5, .5), int(r.choice([SHEET, 0x3a4a5e, 0x7a7468])), .30, .46)
                    if things and r.random() < .45: # left lying on the bed
                        free = False
                        with m.push((r.uniform(-.35, .25), my + .112, r.uniform(-.08, .08)), ('y', r.uniform(0, 6))): [lambda: book(m, .13, .19, .022, int(r.choice(CLOTH))), lambda: it(m, 'shirt', 'soaks', lambda: m.soft(.30, .07, .24, tone(m, int(r.choice(CLOTH)), .1), 'cloth', 4, 6, at=(0, .025, 0))), lambda: (m.push((0, .012, 0), ('x', -np.pi / 2)), tablet(m), m.pop()), lambda: (m.push((0, .03, 0), ('x', -np.pi / 2)), headphones(m), m.pop())][int(r.integers(4))]()
            if things: # lamp, air outlet, a book, a photograph
                m.box(.20, .05, .09, K['white'], 'plastic', r=.008, at=(head * (w / 2 - .34), up - .026, -f + .055)); m.box(.18, .004, .045, 0xdedbd0, 'plastic', r=.001, at=(head * (w / 2 - .34), up - .0525, -f + .06))
                m.box(.10, .10, .006, K['trim'], 'grille', r=.002, at=(head * (w / 2 - .62), my + .30, -f + .022)); m.box(.34, .012, .09, K['trim'], 'steel', r=.002, at=(-.15 * head, my + .30, -f + .065)); m.box(.34, .03, .005, K['trim'], 'steel', r=.001, at=(-.15 * head, my + .32, -f + .108))
                belongings(m, w, f, my, up, head)
                pt(m, 'berth', (0, my + .10, -.012), (-head, 0, 0), tier=st)
                if free: a = m.M @ np.array([0, my + .10, -.012]) + m.T; h_ = m.M @ np.array([head, 0, 0]); BERTHS.append((st, i, *a, float(np.arctan2(h_[0], -h_[2]))))
        m.pipe([[-w / 2 + .03, up - .032, f - .012], [w / 2 - .03, up - .032, f - .012]], .006, K['steel'], 'steel', 7); drop = my + .012; a, b = -w / 2 + .035, w / 2 - .035
        with m.push((0, 0, f - .006)):
            if st == 'shut': curtain(m, a, b, drop + r.uniform(0, .02), up - .040, cloth, full=w * 1.15, both=i == 2)
            elif st == 'half': c = r.uniform(.45, .65) * w; curtain(m, a if head < 0 else b - c, a + c if head < 0 else b, drop, up - .040, cloth, full=w * .95)
            else: c = r.uniform(.22, .34); curtain(m, a if head > 0 else b - c, a + c if head > 0 else b, drop, up - .040, cloth, pitch=.10, full=w * .75)
        if i < 2: # the small locker of the berth below, at its foot end
            with m.push((-head * (w / 2 - .30), up - .078, f - .040)):
                if st != 'shut': m.box(.44, .135, .05, CREAM, r=.008, at=(0, 0, 0)); m.box(.38, .09, .006, 0xc2b899, r=.004, at=(0, 0, .026)); latch(m, -.05, 0, .028); knobround(m, .05, .0, .028, .009)
        if things and r.random() < .30: # a towel or a shirt over the rail, drying
            with m.part('curtain.hung'), m.push((r.uniform(-.6, .6) * w / 2, up - .022, f + .072)): towel(m, 0, 0, 0, r.uniform(.24, .36), r.uniform(.28, .48), int(r.choice([0xb8b4a4, 0x8fa0a8, 0x5a2a2c, 0x3a4a5e, 0x6a7a66, 0x4a4d50])), over=.096)
    if things: # on the post at the foot of the berths: what its owners wear next, and the bag for the laundry
        x = -head * (w / 2 - .07)
        for y, q in ((h - .10, .5), (1.13, .28)):
            if r.random() < q:
                with m.part('curtain.hung'), m.push((x + r.uniform(-.01, .01), y, f + .004)):
                    m.pipe([[0, 0, 0], [0, -.012, .030], [0, .008, .038]], .004, K['brass'], 'steel', 6, bend=.01)
                    with m.push((0, .0, .035)): bag(m, None, r.uniform(.28, .38), r.uniform(.12, .17)) if r.random() < .5 or y < 1.5 else coat(m, int(r.choice([0x1f2d48, 0x202a22, 0x3a3c3e, 0x5a4c34, 0x1a1c1f])), r.uniform(.50, .62))
    inv = np.linalg.inv(m.M)
    for k in range(first, len(m.P)): # pillows, bags and books lean on the panels; none of them comes out on the other side
        q = (m.P[k] - m.T) @ inv.T; b = (q[:, 2] < -f + .0055); e = (np.abs(q[:, 0]) > w / 2) & (q[:, 2] < f - .03)
        if b.any() or e.any(): q[b, 2] = -f + .009; q[e, 0] = np.sign(q[e, 0]) * (w / 2 - .012); m.P[k] = q @ m.M.T + m.T
    m.cell = was
QUILTS = [(0x3b4c66, None), (0x5b6470, None), (0x2b3a58, None), (0x6b6250, None), (0x5a2a2c, 0x2a2c30), (0x2f4a3a, 0x8a8a78), (0x33475e, 0x9a968a), (0x4a4d50, 0x23262a), (0x6a4a30, 0x3a2a20), (0x27507a, 0xa9a695)]
def belongings(m, w, f, my, up, head):
    """What one person has round a berth: on the shelf, on the back wall, under the next pan. No two alike"""
    r = m.rnd; y = my + .306; z = -f + .065; z0 = -f + .0195; side = lambda q: head * q # along the berth, more than 0 towards the pillow
    x = -.30
    for k in range(int(r.integers(1, 7))): t = r.uniform(.014, .036); hh = r.uniform(.11, .17); it(m, 'book', 'soaks', lambda: m.box(t - .001, hh, r.uniform(.075, .10), int(r.choice([0x7a2c24, 0x274a66, 0x2e5a3e, 0x9a8a5a, 0x3a3a40, 0x1f3350, 0xa9a08a])), 'plastic', r=.002, at=(side(x + t / 2), y + hh / 2, z))); x += t
    if r.random() < .6:
        with m.push((side(x + .05), y, z), ('y', r.uniform(-.4, .4))): [lambda: teddy(m, int(r.choice([0x7a5a3a, 0xa9a08a, 0x4a4d50]))) , lambda: bottle(m), lambda: mug(m, int(r.choice([0xb0b2ac, 0x1f3350, 0x5a1f22]))), lambda: (m.push((0, .0, 0), ('x', -.25)), tablet(m, .15, .09), m.pop())][min(3, int(r.integers(5)))]()
    for k in range(int(r.integers(0, 6))): # photographs and a card or two, taped beside the pillow
        pw, ph = [(.10, .068), (.068, .10)][int(r.random() < .35)]
        with m.push((side(.02 + .082 * k + r.uniform(-.006, .006)), my + r.uniform(.155, .215), z0), ('z', r.uniform(-.10, .10))): it(m, 'photo', 'soaks', lambda: (m.box(pw, ph, .002, 0xbdbbb0, 'plastic', r=.0004, at=(0, 0, 0)), photo(m, pw - .008, ph - .008, z=.0022)))
    q = r.random()
    if q < .30:
        with m.push((side(.50), my + .17, -f + .03)): fan_(m)
    elif q < .50:
        with m.push((side(-.56), my + .30, z0)): pennant(m, int(r.choice([0x1f3350, 0x5a1f22, 0x2e5a3e, 0x9a7a1c])), .26) if head < 0 else (m.push((.26, 0, 0), ('z', np.pi)), pennant(m, int(r.choice([0x1f3350, 0x5a1f22, 0x2e5a3e, 0x9a7a1c])), .26), m.pop())
    elif q < .75:
        with m.push((side(-.52), my + .30, -f + .030)): m.pipe([[0, .10, -.015], [0, .10, .012], [0, .11, .018]], .003, K['brass'], 'steel', 5); headphones(m)
    if r.random() < .25: m.push((side(-.70), my + .30, -f + .02)); cap(m, int(r.choice([0x1a2436, 0x4a4632, 0x15171a]))); m.pop()
@looses('coat', 'soaks')
def coat(m, col, l=.6):
    """A jacket or a working shirt on a hook by its loop: gathered at the neck, folds falling from it, sleeves hanging, collar, a zip"""
    n = 25; a = np.linspace(0, 2 * np.pi, n); ph = m.rnd.uniform(0, 6); col = tone(m, col, .08); rows = []
    for t in np.linspace(0, 1, 9): w = .030 + .095 * min(1, (t * 3.2) ** .7); dd = .016 + .015 * min(1, t * 3); fold = 1 + .26 * min(1, t * 3) * np.sin(6 * a + ph + t * .8) + .06 * np.sin(11 * a + 2 * ph); rows.append(np.stack([w * np.cos(a) * fold + .012 * np.sin(t * 3 + ph), np.full(n, -.02 - t * l) + .012 * t * np.sin(3 * a + ph), .050 + dd * np.sin(a) * fold], -1))
    sheetlike(m, np.array(rows)[::-1], col, 'cloth', both=False, wrap=True, flip=True)
    for s in (-1, 1): k = m.rnd.uniform(.85, 1.1); m.pipe([[s * .045, -.045, .055], [s * .098, -.12, .070], [s * .120, -.26, .078], [s * .105, -.42 * k, .088], [s * .112, -.52 * k, .080]], np.array([.026, .030, .026, .024, .027]), col, 'cloth', 10, step=9)
    m.soft(.10, .035, .060, col, 'cloth', 2.6, 7, at=(0, -.025, .055)); m.pipe([[.004, -.05, .083], [.006, -.20, .104], [-.002, -.40, .100], [.0, -.02 - l, .094]], .0025, K['steel'], 'steel', 5)
@looses('towel', 'soaks')
def towel(m, x, y, z, w=.3, h=.55, col=0xb8b4a4, over=0.):
    """A towel over a rail or a hook: both halves, folds that open downwards, a woven band near the hem. Its back half lies near z"""
    p = m.rnd.uniform(0, 6); col = tone(m, col, .06); u = np.linspace(-w / 2, w / 2, 13); H = h * (1 + .05 * np.sin(u * 9 + p)); k = len(m.C)
    for q, o, hh in ((1, .016, H), (0, .003, H * m.rnd.uniform(.55, .9))): v = np.linspace(0, 1, 8)[:, None]; X = u[None] * (1 - .10 * v); sheetlike(m, np.stack([x + X, y - v * hh[None], z + o + (.004 + .010 * v) * (np.sin(u * 30 + p)[None] * .5 + .5) * (1 if q else .4)], -1)[::-1], col, 'cloth', thick=.002); j = np.abs(v[::-1] - .88) < .05; q and [m.C.__setitem__(i, m.C[i] * np.where(np.repeat(j, 13, 1).reshape(-1, 1), .72, 1)) for i in (k, k + 1)]
    m.soft(w, .024, .026 + over, col, 'cloth', 3.2, 4, at=(x, y, z + .010 - over / 2))
def coverall(m, col=NAVY, l=1.0, cap=False):
    """Working clothes on a hook at 0: shoulders, hanging sleeves, a fold down the middle"""
    k = 12; a = np.linspace(0, 2 * np.pi, 25); rows = []
    for t in np.linspace(0, 1, k): w = .055 + .13 * min(1, t * 5) * (1 - .25 * t) + .012 * np.sin(t * 9); dpt = .035 + .03 * min(1, t * 4); rows.append(np.stack([w * np.cos(a) * (1 + .06 * np.sin(3 * a + 4 * t)), np.full(25, -.03 - t * l), .07 + dpt * np.sin(a) * (1 + .25 * np.sin(5 * a + 3 * t))], -1))
    sheetlike(m, np.array(rows)[::-1], col, 'cloth', both=False, flip=True)
    for s in (-1, 1): m.pipe([[s * .10, -.08, .07], [s * .19, -.22, .075], [s * .20, -.45, .08], [s * .185, -.62, .07]], np.linspace(.055, .040, 4), col, 'cloth', 9, step=9)
    m.pipe([[0, .02, 0], [0, .02, .03], [0, -.01, .05], [0, .01, .06]], .004, K['steel'], 'steel', 6, bend=.01); m.box(.085, .022, .002, 0x10151f, 'cloth', r=.0005, at=(.075, -.22, .142))
def shoes(m): # what stands on the floor before a berth
    k = m.rnd.random(); boots(m, int(m.rnd.choice([0x17181a, 0x17181a, 0x4a3a28]))) if k < .4 else sneakers(m) if k < .8 else slides(m, int(m.rnd.choice([0x1f2a3a, 0x5a1f22, 0x2b2e31])))
@looses('boots', 'soaks', .0015)
def boots(m, col=0x17181a):
    for s in (-1, 1):
        with m.push((s * .07, 0, 0), ('y', s * .08)): loft(m, [(0, .0, .046, .135, 0, 3), (0, 0, .048, .138, .018, 3), (0, .0, .045, .13, .05, 2.6), (0, -.045, .043, .085, .085, 2.4), (0, -.070, .042, .060, .12, 2.2), (0, -.072, .045, .062, .22, 2.2)], col, 'rubber', 16)
def lockers(m, w, h, l, n, rows=3, col=CREAM, names=True, surf='paint'):
    """A bank of steel lockers"""
    m.box(w, h, l - .02, col, r=.005, at=(0, h / 2, -.01)); m.box(w, .07, .012, KICK, 'rubber', r=.003, at=(0, .035, l / 2 - .012)); W, H = w / n, (h - .10) / rows
    for i in range(n):
        for j in range(rows):
            with m.push((-w / 2 + (i + .5) * W, .08 + (j + .5) * H, l / 2 - .018)):
                m.box(W - .016, H - .016, .018, col, surf, r=.005); [m.box(W * .45, .005, .003, K['dark'], 'plastic', r=.001, at=(0, H / 2 - .06 - k * .014, .0095)) for k in range(3)]; latch(m, W * .5 - .045, 0, .009)
                if names: m.box(.07, .020, .002, K['paper'], 'plastic', r=.0005, at=(-.01, H / 2 - .115, .0095))
                if m.rnd.random() < .5: m.box(.026, .034, .012, [K['brass'], K['steel'], 0x2a2c30][int(m.rnd.integers(3))], 'steel', r=.003, at=(W * .5 - .045, -.040, .016))

# ---- sitting and eating
def chair(m, col=0x1f4a63):
    """A steel chair with padded seat and back; one sits looking at -z"""
    pt(m, 'seat', (0, .50, -.01), (0, 0, -1), size=.42)
    for s in (-1, 1): m.pipe([[s * .20, .01, -.21], [s * .205, .44, -.20], [s * .205, .45, .17], [s * .19, .86, .245]], .011, INOX, 'steel', 8, bend=.03); m.pipe([[s * .205, .44, .15], [s * .20, .01, .23]], .011, INOX, 'steel', 8); [m.rod(.015, .012, K['dark'], 'rubber', 8, at=(s * .2, 0, q)) for q in (-.21, .23)]
    m.soft(.43, .06, .42, col, 'vinyl', 6, 7, at=(0, .475, -.01)); m.soft(.40, .15, .035, col, 'vinyl', 5, 6, at=(0, .80, .232)); [m.box(.022, .26, .008, INOX, 'steel', r=.003, at=(q, .60, .203)) for q in (-.12, -.04, .04, .12)]; m.pipe([[-.2, .22, -.2], [.2, .22, -.2]], .007, INOX, 'steel', 6)
@looses('plate', 'sinks', .0015)
def plate(m, r=.125, col=0xa3a59f, food=None, rim=None):
    m.turned([[0, .004], [r * .6, .004], [r * .66, .006], [r, .020], [r * .985, .023], [r * .68, .011], [r * .6, .009], [0, .009]], col, 'gloss', 24, sharp=40)
    m.turned([[r * .58, 0], [r * .60, .0005], [r * .60, .0045]], 0x8a8a84, 'gloss', 20)
    if rim: m.turned([[r * .97, .0236], [r * .90, .0212]], rim, 'gloss', 24)
    if food: meal(m, r, food)
def meal(m, r, food):
    """What is on a plate: two heaps and something flat, or the rest of it"""
    for (x, z), c, n in zip(((-.030, .018), (.034, .022), (.004, -.034)), m.rnd.permutation(food), (11, 9, 1)):
        if n == 1: m.soft(.085, .016, .055, tone(m, int(c), .1), 'rubber', 2.8, 6, at=(x, .018, z)); continue
        for k in range(n): a, q = m.rnd.uniform(0, 6.3), m.rnd.random() ** .5 * .026; m.soft(m.rnd.uniform(.012, .022), .011, m.rnd.uniform(.012, .020), tone(m, int(c), .18), 'rubber', 2.2, 3, at=(x + q * np.cos(a), .015 + .012 * (1 - q / .026), z + q * np.sin(a)))
def cards(m): # a game somebody will go on with
    for k in range(5):
        with m.push((.02 * k - .04, .0012 * (k + 1), -.10 + .006 * abs(k - 2)), ('y', .16 * (2 - k))): m.box(.058, .0008, .088, 0xb8b6ae, 'gloss', r=0); m.box(.016, .0006, .018, [0x8a1f18, 0x15171a][k % 2], 'gloss', r=0, at=(-.014, .0008, -.022))
    m.box(.060, .014, .090, 0x7a2420, 'gloss', r=.002, at=(.05, .007, .05)); [m.box(.058, .0008, .088, 0xb8b6ae, 'gloss', r=0, at=(-.05 + .004 * k, .001 + .0011 * k, .05 + .003 * k)) for k in range(4)]
@looses('cup', 'floats', .0015)
def cup(m, col=0x7f9aa6, h=.11): m.turned([[0, .003], [.029, .003], [.036, h], [.034, h], [.028, .008], [0, .008]], col, 'gloss', 16)
def cutlery(m, x, z, turn=0.):
    with m.push((x, .002, z), ('y', turn)): m.box(.012, .002, .10, K['steel'], 'steel', r=.0008, at=(0, 0, .04)); m.soft(.022, .003, .05, K['steel'], 'steel', 3, 4, at=(0, .001, -.035)); m.box(.014, .002, .18, K['steel'], 'steel', r=.0008, at=(.03, 0, .0))
@looses('sauce', 'floats')
def sauce(m, c, h=.17, cap=None): m.turned([[0, 0], [.024, 0], [.026, .01], [.026, h * .58], [.012, h * .80], [.011, h * .88], [.014, h * .88], [.014, h], [0, h]], c, 'gloss', 12); m.turned([[.0274, h * .18], [.0274, h * .5]], int(m.rnd.choice([0xc9c2a8, 0xb8b4a4, 0x8a1a12, 0x2b5a3a])), 'plastic', 12); m.turned([[.0152, h * .87], [.0152, h * 1.01], [0, h * 1.01]], cap or K['white'], 'plastic', 12)
def condiments(m):
    """The black box with sauces, napkins, salt and pepper in the middle of each mess table"""
    m.box(.34, .012, .15, 0x17181a, 'plastic', r=.003, at=(0, .006, 0)); [m.box(.34, .06, .006, 0x17181a, 'plastic', r=.002, at=(0, .03, s * .073)) for s in (-1, 1)]; [m.box(.006, .06, .15, 0x17181a, 'plastic', r=.002, at=(s * .168, .03, 0)) for s in (-1, 1)]
    for k, (c, h, cp) in enumerate(((0x8a1a12, .18, 0x2b6a34), (0x6a1a10, .15, 0xc9c4b0), (0xb98a14, .17, 0xb98a14), (0x2a140c, .19, 0x9a221a), (0x7c1410, .15, 0xc9c4b0))):
        with m.push((.14 - .056 * k + m.rnd.uniform(-.004, .004), .012, -.03 if k % 2 else .025)): sauce(m, c, h, cp)
    m.box(.10, .13, .12, INOX, 'steel', r=.008, at=(-.112, .076, 0)); m.box(.06, .07, .003, 0xd6d6d0, 'cloth', r=.001, at=(-.112, .08, .0605))
@looses('salt', 'sinks', .0015)
def saltpepper(m):
    for s, c in ((-1, 0xc4c6c2), (1, 0x2c2622)): m.turned([[0, 0], [.018, 0], [.019, .05], [.014, .06], [.014, .075], [0, .08]], c, 'gloss', 12, at=(s * .025, 0, 0))
def booth(m, w, l, top=OAK, seat=0x1a1d22, used=.5, seats=3, things=True):
    """A table along x with a padded bench on each side, backs against those of the next: w long, l from back to back"""
    for s in (-1, 1):
        with m.push((0, 0, s * l / 2), ('y', 0 if s < 0 else np.pi)): # back at z 0, looking to +z
            m.box(w - .02, .335, .36, WOOD, 'wood', r=.005, at=(0, .213, .20)); m.box(w - .05, .05, .32, KICK, 'rubber', r=.003, at=(0, .025, .19)); m.box(w, 1.08, .032, K['trim'], 'steel', r=.005, at=(0, .55, .018))
            [pt(m, 'seat', (-w / 2 + (k + .5) * w / seats, .47, .27), (0, 0, 1), size=round(w / seats, 3)) for k in range(seats)]; n = seats; [(it(m, 'cushion', 'floats', lambda: m.soft(w / n - .008, .09 - .006 * m.rnd.random(), .40, tone(m, seat, .22), 'vinyl', 7, 8, at=(-w / 2 + (k + .5) * w / n, .4265, .245))), m.soft(w / n - .008, .46, .075, tone(m, seat, .22), 'vinyl', 7, 8, at=(-w / 2 + (k + .5) * w / n, .76, .070)), latch(m, -w / 2 + (k + .5) * w / n, .28, .38)) for k in range(n)]; m.pipe([[-w / 2, 1.09, .018], [w / 2, 1.09, .018]], .013, K['trim'], 'steel', 8); pt(m, 'rail', (0, 1.103, .018), (0, 1, 0), (1, 0, 0), size=.026, long=round(w - .06, 3))
    with m.push((0, 0, 0)):
        m.box(w - .03, .030, .70, top, 'wood', r=.008, at=(0, .745, 0)); [m.box(w - .03, .022, .008, K['trim'], 'steel', r=.002, at=(0, .745, s * .352)) for s in (-1, 1)]; [m.box(.008, .022, .70, K['trim'], 'steel', r=.002, at=(s * (w / 2 - .013), .745, 0)) for s in (-1, 1)]
        for q in (-w * .28, w * .28): m.turned([[.11, 0], [.11, .012], [.045, .03], [.038, .05], [.038, .70], [.10, .725], [.10, .73]], K['trim'], 'steel', 18, at=(q, 0, 0)); [m.rod(.010, .01, K['steel'], n=6, at=(q + .085 * np.cos(a), .012, .085 * np.sin(a))) for a in np.arange(4) * np.pi / 2 + .4]
        with m.push((0, .76, 0)):
            if things:
                with m.push((w * m.rnd.choice([.02, -.05, .28, -.30]), 0, m.rnd.uniform(-.03, .03)), ('y', m.rnd.uniform(-.25, .25))): condiments(m)
                with m.push((w * .14, 0, m.rnd.uniform(-.16, .16)), ('y', m.rnd.uniform(0, 6))): saltpepper(m)
                left = m.rnd.random()
                with m.push((-w * .16, 0, m.rnd.uniform(-.05, .05)), ('y', m.rnd.uniform(-.6, .6))): (cards(m) if left < .25 else (book(m, .15, .21, .03, int(m.rnd.choice(CLOTH))), paper(m, .20, .02, .2)) if left < .45 else it(m, 'napkin', 'soaks', lambda: m.soft(.13, .02, .11, 0xb8b6ae, 'cloth', 2.2, 5, at=(0, .01, 0))) if left < .7 else None)
            for k in range(seats):
                for s in (-1, 1):
                    if m.rnd.random() < used:
                        with m.push((-w / 2 + (k + .5) * w / seats + m.rnd.uniform(-.04, .04), 0, s * .22), ('y', 0 if s > 0 else np.pi)):
                            if m.rnd.random() < .6: plate(m, food=[0x8a5a2a, 0xb98a3a, 0x5b7a34, 0xa33a22] if m.rnd.random() < .7 else None); cutlery(m, .165, .0, m.rnd.uniform(-.2, .2))
                            with m.push((-.13, 0, -.13)): (cup if m.rnd.random() < .6 else mug)(m)
# food in its packaging, as it stands about on a mess table. The print is colour only: lettering is drawn apart from things and would stay behind when they come loose
@looses('cereal', 'soaks', .0015)
def cereal(m, col, mark):
    m.box(.19, .275, .062, col, 'plastic', r=.0015, at=(0, .1375, 0)); m.box(.191, .05, .063, mark, 'plastic', r=.001, at=(0, .235, 0))
    for s in (1, -1):
        with m.push((0, .10, s * .0312), ('x', s * np.pi / 2)): m.turned([[.066, 0], [.066, .0006], [0, .0006]], 0xc9c4b0, 'plastic', 22); m.turned([[.052, 0], [.050, .0012], [0, .0012]], 0xa8743a, 'plastic', 18)
    m.box(.12, .012, .0632, 0xc9c4b0, 'plastic', r=.0005, at=(0, .188, 0))
@looses('milk', 'floats', .0015)
def milk(m, col=0x2a5a8a):
    a = .036; m.box(2 * a, .165, 2 * a, 0xc4c6c0, 'plastic', r=.0015, at=(0, .0825, 0)); m.box(2 * a + .0008, .055, 2 * a + .0008, col, 'plastic', r=.001, at=(0, .045, 0)); m.box(2 * a, .022, .003, 0xc4c6c0, 'plastic', r=.0008, at=(0, .212, 0))
    for s in (1, -1): m.add([[-a, .165, s * a], [a, .165, s * a], [a, .203, 0], [-a, .203, 0]], [[0, .69, s * .72]] * 4, [[0, 0], [1, 0], [1, 1], [0, 1]], [[0, 1, 2], [0, 2, 3]] if s > 0 else [[0, 2, 1], [0, 3, 2]], 0xc4c6c0, 'plastic'); m.add([[s * a, .165, a], [s * a, .165, -a], [s * a, .203, 0]], [[s, 0., 0]] * 3, [[0, 0], [1, 0], [.5, 1]], [[0, 1, 2]] if s > 0 else [[0, 2, 1]], col, 'plastic')
@looses('biscuits', 'floats', .0015)
def biscuits(m, col=0x8a2a20): # a packet of them lying down, its ends twisted together
    with m.push((0, .029, 0), ('z', np.pi / 2)): m.turned([[0, -.118], [.016, -.118], [.007, -.100], [.026, -.088], [.029, -.080], [.029, .080], [.026, .088], [.007, .100], [.016, .118], [0, .118]], col, 'gloss', 16); m.turned([[.0294, -.045], [.0294, .045]], 0xc9b98a, 'gloss', 16)
@looses('folder', 'soaks', .0015)
def folder(m, col): m.box(.235, .0015, .315, col, 'plastic', r=.0004, at=(0, .0008, 0)); [m.box(.21, .0012, .297, K['paper'], 'plastic', r=.0003, at=(.004 * (k % 2), .0025 + k * .0016, .003 * k - .004)) for k in range(4)]; m.box(.235, .0015, .315, col, 'plastic', r=.0004, at=(.003, .0098, 0)); m.box(.012, .0115, .315, col, 'plastic', r=.0008, at=(-.117, .0057, 0)); m.box(.09, .0008, .035, 0xc9c4b0, 'plastic', r=.0002, at=(.02, .0108, -.10))
def strewn(m, h, places): # single sheets on a desk, one partly over the other: (x, z, turn)
    for k, (x, z, t) in enumerate(places): m.push((0, h + .0028 * k, 0)); paper(m, x, z, t); m.pop()
@looses('tissue', 'soaks')
def crushed(m, x, z): m.soft(.09, .03, .07, 0xc6c6c0, 'cloth', 2.2, 5, at=(x, .012, z))

# ---- stainless steel
def topsink(m, w, l, y, bowls, lip=.05, back=.10, col=INOX):
    """A steel work top at height y with rectangular bowls [x, z, w, l, deep] let into it"""
    xs = sorted({-w / 2, w / 2, *[b[0] - b[2] / 2 for b in bowls], *[b[0] + b[2] / 2 for b in bowls]})
    for a, b in zip(xs[:-1], xs[1:]):
        hit = [q for q in bowls if q[0] - q[2] / 2 < (a + b) / 2 < q[0] + q[2] / 2]; zs = [(-l / 2, l / 2)] if not hit else [(-l / 2, hit[0][1] - hit[0][3] / 2), (hit[0][1] + hit[0][3] / 2, l / 2)]
        for c, e in zs: m.grid((a, y, e), (b - a, 0, 0), (0, 0, c - e), col, 'steel')
    for x, z, bw, bl, dp in bowls:
        x0, x1, z0, z1, yb = x - bw / 2, x + bw / 2, z - bl / 2, z + bl / 2, y - dp; e = .025; m.grid((x0 + e, yb, z1 - e), (bw - 2 * e, 0, 0), (0, 0, -bl + 2 * e), col, 'steel')
        for o, u, v in (((x0, y, z1), (0, 0, -bl), (e, -dp, 0)), ((x1, y, z0), (0, 0, bl), (-e, -dp, 0)), ((x0, y, z0), (bw, 0, 0), (0, -dp, e)), ((x1, y, z1), (-bw, 0, 0), (0, -dp, -e))): o, u, v = (np.array(q, float) for q in (o, u, v)); m.grid(o + v, u, -v, col, 'steel')
        m.turned([[.030, 0], [.028, .003], [.016, .002], [0, .0015]], K['steel'], 'polished', 14, at=(x, yb, z)); [m.pipe(np.array(q, float), .004, col, 'steel', 5, step=.2) for q in ([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], [x0, y, z0]],)]
    m.box(w + .002, lip, .012, col, 'steel', r=.005, at=(0, y - lip / 2 + .002, l / 2 - .003)); [m.box(.012, lip, l, col, 'steel', r=.004, at=(s * (w / 2 - .005), y - lip / 2 + .0012, -.002)) for s in (-1, 1)]; back and m.box(w, back, .05, col, 'steel', r=.004, at=(0, y + back / 2, -l / 2 - .011))
def tap(m, x, y, z, h=.20, out=.16, two=True):
    m.pipe([[x, y, z], [x, y + h, z], [x, y + h, z + out], [x, y + h - .05, z + out]], .010, 0xa9adae, 'steel', 9, bend=.045)
    for s in ((-1, 1) if two else (1,)): m.turned([[.016, 0], [.014, .03], [.008, .035], [.008, .045], [0, .045]], 0xa9adae, 'steel', 12, at=(x + s * .07, y, z)); m.box(.05, .008, .012, 0xa9adae, 'steel', r=.003, at=(x + s * (.07 + .015), y + .048, z))
def steelbody(m, w, h, l, doors=2, y0=.0, col=INOX, handle=True, legs=True):
    """The body below a work top: doors or drawers with pulls"""
    lo = .12 if legs else .02; m.box(w - .004, h - lo - .006, l - .03, col, 'steel', r=.006, at=(0, y0 + (h + lo) / 2 - .003, -.01)); m.box(w - .06, lo, l - .12, KICK, 'rubber', r=.003, at=(0, y0 + lo / 2, -.03))
    for k in range(doors): W = w / doors; x = -w / 2 + (k + .5) * W; m.box(W - .02, h - lo - .05, .014, col, 'steel', r=.005, at=(x, y0 + (h + lo) / 2 - .01, l / 2 - .022)); handle and pull(m, x, y0 + h - .10, l / 2 - .016, min(.16, W * .5))
def drawers(m, w, h, l, rows=4, y0=.04, col=INOX, surf='steel'):
    m.box(w, h - y0, l - .02, col, surf, r=.005, at=(0, (h + y0) / 2, -.01)); H = (h - y0) / rows
    for j in range(rows): m.box(w - .02, H - .014, .014, col, surf, r=.004, at=(0, y0 + (j + .5) * H, l / 2 - .012)); pull(m, 0, y0 + (j + .5) * H + H * .18, l / 2 - .006, min(.14, w * .5))
def oven(m, w, h, l, racks=True, name='CONVECTION'):
    """One oven with a glass door, its panel to the right"""
    m.box(w, h, l - .03, INOX, 'steel', r=.008, at=(0, h / 2, -.01)); W = w * .72; x = -w * .12
    m.box(W, h - .08, .03, INOX, 'steel', r=.008, at=(x, h / 2, l / 2 - .016)); m.box(W - .16, h - .26, .006, 0x0c0e10, 'gloss', r=.003, at=(x, h / 2 + .0, l / 2 + .000)); pull(m, x, h - .10, l / 2, W * .7)
    for k in range(3): m.box(W - .2, .003, .002, 0x565a5c, 'steel', r=.0005, at=(x, h * .32 + k * h * .16, l / 2 + .0035))
    with m.push((w * .385, 0, l / 2 - .014)):
        m.box(w * .2, h - .08, .008, 0x23282b, 'plastic', r=.003, at=(0, h / 2, 0)); m.word(name, .014, at=(0, h - .08, .0045), ink=0xd8dcd8); m.dot(0x59e08a, .005, at=(-.03, h - .12, .0045)); m.dot(0xffb340, .005, at=(.03, h - .12, .0045))
        for k in range(3): 
            with m.push((0, h * .62 - k * h * .17, .004), ('x', np.pi / 2)): knob(m, .020, turn=.6 * k)
@looses('pot', 'sinks', .0015)
def pot(m, r=.15, h=.18, lid=True, col=INOX): 
    m.turned([[0, 0], [r * .96, 0], [r, .01], [r, h], [r * 1.03, h + .004], [r * .97, h + .004], [r * .96, .012], [0, .012]], col, 'steel', 26); [m.pipe([[s * r, h * .75, -.05], [s * (r + .045), h * .75, -.05], [s * (r + .045), h * .75, .05], [s * r, h * .75, .05]], .006, K['steel'], 'steel', 6, bend=.02) for s in (-1, 1)]
    if lid: m.turned([[r * 1.02, h + .006], [r * .9, h + .02], [.02, h + .032], [.02, h + .05], [0, h + .052]], col, 'steel', 26)
def gn(m, w, l, food=None, lid=False): # a steel insert in a hot well; food: colours of what is in it
    m.pipe(np.array([[-w / 2, 0, -l / 2], [w / 2, 0, -l / 2], [w / 2, 0, l / 2], [-w / 2, 0, l / 2], [-w / 2, 0, -l / 2]], float), .006, K['steel'], 'steel', 6, step=.3)
    if lid: loft(m, [(0, 0, w / 2, l / 2, .002, 9), (0, 0, w / 2 - .02, l / 2 - .02, .022, 9)], INOX, 'steel', 24); pull2 = m.pipe([[-.05, .022, 0], [-.05, .055, 0], [.05, .055, 0], [.05, .022, 0]], .006, K['dark'], 'plastic', 6, bend=.015)
    else:
        m.grid((-w / 2, -.035, l / 2), (w, 0, 0), (0, 0, -l), 0x777b7d, 'steel', 3, 3)
        if food: # a heap with a dent where the spoon was, small pieces on it
            nx, nz = 14, 18; u, v = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(-1, 1, nz)); dent = np.exp(-((u - m.rnd.uniform(-.3, .3)) ** 2 + (v - m.rnd.uniform(-.2, .5)) ** 2) * 5); H = -.030 + .020 * (1 - np.maximum(abs(u), abs(v)) ** 6) - .016 * dent; H += m.rnd.normal(0, .0016, H.shape); k = len(m.C); sheetlike(m, np.stack([u * (w / 2 - .008), H, -v * (l / 2 - .008)], -1), food[0], 'rubber', both=False); m.C[k] = np.clip(m.C[k] * (1 + m.rnd.normal(0, .10, (len(m.C[k]), 1))), 0, 1)
            for _ in range(int(w * l * 420)): a, b = m.rnd.uniform(-.92, .92, 2); i, j = int((a + 1) / 2 * (nx - 1)), int((b + 1) / 2 * (nz - 1)); m.soft(m.rnd.uniform(.018, .042), .018, m.rnd.uniform(.018, .036), tone(m, int(m.rnd.choice(food)), .2), 'rubber', 2.4, 3, at=(a * (w / 2 - .02), H[j, i] + .004, -b * (l / 2 - .02)))
def shelf(m, w, h, l, levels, col=INOX, surf='steel', bar=True, posts=True):
    """Open shelves with a bar in front that holds things in a seaway; levels: heights. Returns nothing; what stands on them is drawn by the caller"""
    for s in (-1, 1): posts and [m.box(.03, h, .03, col, surf, r=.004, at=(s * (w / 2 - .016), h / 2, q * (l / 2 - .016))) for q in (-1, 1)]
    for y in levels: m.box(w - .01, .018, l - .01, col, surf, r=.004, at=(0, y - .009, 0)); m.box(w - .01, .035, .006, col, surf, r=.002, at=(0, y - .006, l / 2 - .006)); bar and m.pipe([[-w / 2 + .01, y + .13, l / 2 - .014], [w / 2 - .01, y + .13, l / 2 - .014]], .006, K['steel'], 'steel', 6)
@looses('carton', 'soaks')
def carton(m, w, h, l, label=None, col=None):
    c = col or int(m.rnd.choice([0x9a7448, 0x8f6b42, 0xa58050, 0xb0a894])); m.box(w, h, l, c, 'plastic', r=.004, at=(0, h / 2, 0)); m.box(.05, .0012, l + .001, 0xb59a6a, 'gloss', r=.0003, at=(0, h + .0002, 0)); m.box(.05, h * .3, .0012, 0xb59a6a, 'gloss', r=.0003, at=(0, h * .85, l / 2 + .0002))
    if label: m.word(label, min(.032, w * .13), at=(0, h * .48, l / 2 + .0012), ink=0x2a1c10); m.box(w * .36, h * .2, .001, K['paper'], 'plastic', r=.0003, at=(w * .22, h * .2, l / 2 + .0006))
@looses('tin', 'sinks')
def can(m, r=.05, h=.12, col=0x8a2a20): m.turned([[0, 0], [r, 0], [r, .003], [r * .97, .006], [r * .97, h - .006], [r, h - .003], [r, h], [r * .93, h], [r * .93, h - .004], [0, h - .004]], K['steel'], 'steel', 11); m.turned([[r * .97 + .0014, .010], [r * .97 + .0014, h - .010]], col, 'gloss', 11)
def stock(m, w, l, high, kind):
    """Fills a shelf board from -w/2 to w/2 with things of one kind"""
    x = -w / 2 + .03; r = m.rnd; C = [0x8a2a20, 0x2e5a34, 0xb08a24, 0x274a66, 0xb8b0a0, 0x7a4a22]; FOOD = ['TOMATOES', 'RICE 10 KG', 'FLOUR', 'BEANS', 'PASTA', 'MILK POWDER', 'COFFEE', 'SUGAR', 'FRUIT', 'SOUP']; PARTS = ['SEALS', 'FILTERS', 'FUSES', 'LAMPS', 'VALVES', 'BEARINGS', 'GASKETS', 'RELAYS']
    while x < w / 2 - .10:
        if kind == 'cans': 
            R, H = r.uniform(.048, .062), r.uniform(.11, .15); c = int(r.choice(C)); k = int(r.integers(2, 4))
            for i in range(k):
                for q in range(max(1, int((l - .04) // (2 * R + .004)))):
                    if x + R < w / 2 - .02:
                        for t in range(2 if high > .33 else 1): can_at = m.push((x + R, t * (H + .001), l / 2 - .03 - R - q * (2 * R + .004))); can(m, R, H, c); m.pop()
                x += 2 * R + .004
        elif kind == 'sacks':
            W = min(r.uniform(.34, .46), w / 2 - .02 - x)
            if W < .2: break
            for t in range(int(min(3, high // .13))): m.soft(W, .145, l - .06, [0xb0a488, 0xa9a290, 0x9a8a68][t % 3], 'cloth', 3.4, 8, at=(x + W / 2 + r.uniform(-.01, .01), .068 + t * .118, 0))
            with m.push((x + W / 2, .07, l / 2 - .028)): m.word(str(r.choice(FOOD[1:8:2])), .040, ink=0x3a2a1a)
            x += W + .01
        elif kind == 'bins': W = .155; c = int(r.choice([0x27507a, 0x27507a, 0x8a2a20, 0xb08a24])); H = min(.13, high - .05); m.box(W - .01, H, l - .08, c, 'plastic', r=.006, at=(x + W / 2, H / 2, 0)); m.box(W - .03, H - .03, .006, 0x15181a, 'plastic', r=.001, at=(x + W / 2, H / 2 + .012, l / 2 - .0385)); m.box(.09, .024, .002, K['paper'], 'plastic', r=.0005, at=(x + W / 2, .022, l / 2 - .0345)); m.word(f'{str(r.choice(PARTS))[:7]} {int(r.integers(10, 99))}', .012, at=(x + W / 2, .022, l / 2 - .0330), ink=INK_); x += W
        else:
            W = r.uniform(.20, .38); H = min(high - .06, r.uniform(.16, .30)); 
            if x + W > w / 2 - .02: break
            with m.push((x + W / 2, 0, r.uniform(-.015, .0)), ('y', r.uniform(-.03, .03))): carton(m, W - .01, H, l - .07, str(r.choice(FOOD if kind == 'food' else PARTS)))
            x += W + .008

# ---- washing
CREAMP, FLUSH, SOIL = 0xb9b39a, 0x2f5f7a, 0x6a5138 # painted pipe, and the bands that say what is in it
def collar_(m, at, r, turn=('x', np.pi / 2), col=INOX): # the plate round a pipe where it goes through a wall; z 0 on the wall, or turned
    with m.push(at, turn): m.turned([[r * .98, 0], [r * 2.1, 0], [r * 2.0, .004], [r * 1.25, .007], [r * 1.05, .016], [r * .98, .016]], col, 'steel', 16)
def band_(m, at, r, col, turn): # a ring of paint
    with m.push(at, turn): m.turned([[r + .0006, -.016], [r + .0006, .016]], col, 'paint', 14)
def stop_(m, r=.030, col=0x17191b): # a small globe valve on a pipe along x, its wheel to the front (+z)
    for s in (-1, 1):
        with m.push((s * .030, 0, 0), ('z', np.pi / 2)): m.turned([[0, -.011], [.023, -.011], [.023, .011], [0, .011]], K['brass'], 'steel', 6)
    m.soft(.050, .042, .042, K['brass'], 'steel', 2.6, 6)
    with m.push((0, 0, .012), ('x', np.pi / 2)): m.turned([[.018, 0], [.018, .018], [.011, .024], [.011, .034], [.005, .036], [.005, .062]], K['brass'], 'steel', 12); m.push((0, .060, 0)); wheel(m, r, col); m.pop()
def toilet(m, lid=True, back=.30, span=(-.305, .305), ends=(True, True)):
    """Stainless steel, without a cistern: sea water comes along the wall in a painted pipe and is let in by the black wheel; a ball valve under the bowl, worked by the lever beside it, opens
    the soil pipe. back: how far behind the middle the wall stands, span: how far the pipe along it runs to both sides; ends: does it go through something there"""
    b = -back
    with m.push((0, 0, 0)): m.turned([[0, 0], [.150, 0], [.150, .010], [.142, .013], [0, .013]], INOX, 'steel', 26, at=(0, 0, -.02)); [m.rod(.009, .012, K['steel'], n=6, at=(.130 * np.cos(a), .012, -.02 + .130 * np.sin(a))) for a in np.arange(6) * np.pi / 3 + .3]
    loft(m, [(0, -.02, .098, .115, .01, 2.2), (0, -.02, .088, .105, .05, 2.2), (0, -.01, .088, .115, .15, 2.2), (0, .02, .12, .17, .25, 2.2), (0, .03, .168, .222, .362, 2.3), (0, .03, .178, .232, .372, 2.3), (0, .03, .178, .232, .394, 2.3)], INOX, 'steel', 30, cap=False)
    loft(m, [(0, .05, .045, .050, .18, 2), (0, .045, .075, .10, .25, 2.1), (0, .035, .118, .165, .34, 2.2), (0, .032, .138, .190, .392, 2.3)], 0x7e8486, 'steel', 30, cap=False, inside=True); a = np.linspace(0, 2 * np.pi, 31); m.sweep([[-.022, 0], [.022, 0], [.022, .004], [-.022, .004]], np.stack([.158 * np.cos(a), np.full(31, .392), .031 + .211 * np.sin(a)], -1), INOX, 'steel')
    with m.push((0, .182, .05)): m.turned([[.050, .004], [.036, .007], [.033, .0]], K['brass'], 'steel', 20); m.turned([[0, .0015], [.034, .0015]][::-1], 0x0d0f10, 'gloss', 16)
    # the seat, open at the front, on its hinge
    a = np.radians(np.linspace(118, 422, 34)); m.sweep([[-.026, 0], [.020, 0], [.027, .006], [.022, .019], [.004, .025], [-.018, .021], [-.028, .010]], np.stack([.151 * np.cos(a), np.full(34, .404), .038 + .203 * np.sin(a)], -1), 0x141517, 'plastic')
    for q in (a[0], a[-1]): m.soft(.050, .025, .040, 0x141517, 'plastic', 2.4, 6, at=(.151 * np.cos(q), .4165, .038 + .203 * np.sin(q)))
    m.box(.17, .030, .050, 0x141517, 'plastic', r=.007, at=(0, .411, -.188)); [m.rod(.008, .020, K['steel'], n=6, at=(s * .055, .424, -.196)) for s in (-1, 1)]
    if lid:
        with m.push((0, .436, -.196), ('x', -.06)): m.soft(.35, .42, .020, 0x141517, 'plastic', 3.0, 8, at=(0, .205, 0)); [m.box(.05, .012, .012, 0x141517, 'plastic', r=.003, at=(s * .09, .02, .014)) for s in (-1, 1)]
    # flushing water: along the wall, down through the valve, into the rim
    y, z = .98, b + .055; m.pipe([[span[0], y, z], [span[1], y, z]], .0165, CREAMP, 'paint', 12, caps=True); [collar_(m, (span[k], y, z), .0165, ('z', s * np.pi / 2), CREAMP) for k, s in enumerate((-1, 1)) if ends[k]]
    for x in (span[0] * .62, span[1] * .62): m.box(.030, .010, .050, K['steel'], 'steel', r=.002, at=(x, y - .021, b + .026)); m.pipe([[x, y - .020, z], [x, y, z + .020], [x, y + .020, z]], .0035, K['steel'], 'steel', 6, bend=.012); m.box(.045, .060, .005, K['steel'], 'steel', r=.001, at=(x, y - .010, b + .003))
    band_(m, (span[1] * .36, y, z), .0165, FLUSH, ('z', np.pi / 2)); m.soft(.052, .050, .050, CREAMP, 'paint', 2.6, 6, at=(0, y, z)); v = .80
    with m.push((0, v, z), ('z', np.pi / 2)): stop_(m, .034)
    m.pipe([[0, y, z], [0, .56, z], [0, .385, -.20]], .0130, CREAMP, 'paint', 11, bend=.06)
    with m.push((0, .60, z)): m.turned([[.013, -.016], [.021, -.014], [.021, .014], [.013, .016]], K['brass'], 'steel', 6)
    with m.push((0, .378, -.206), ('x', -.35)): m.turned([[.030, -.012], [.030, .004], [.022, .016], [.014, .022]], K['brass'], 'steel', 14)
    # what leaves: ball valve under the bowl, a flange, the pipe into the wall
    s = .135; m.pipe([[0, s, -.08], [0, s, b]], .040, CREAMP, 'paint', 18); collar_(m, (0, s, b), .040, ('x', np.pi / 2), CREAMP); zf = min(-.155, (b - .10) / 2 - .02)
    with m.push((0, s, zf), ('x', np.pi / 2)): [m.turned([[0, q], [.066, q], [.066, q + .010], [0, q + .010]], CREAMP, 'paint', 20) for q in (-.0115, .0015)]; [m.rod(.006, .040, K['steel'], n=6, at=(.055 * np.cos(t), -.020, .055 * np.sin(t))) for t in np.arange(6) * np.pi / 3]
    band_(m, (0, s, b + .045), .040, SOIL, ('x', np.pi / 2)) if back > .28 else None
    m.pipe([[.07, .12, -.06], [.195, .12, -.06], [.195, .17, -.055], [.195, .50, .01]], .0085, K['steel'], 'steel', 9, bend=.025); m.soft(.032, .11, .032, 0x8a1f18, 'rubber', 2.6, 6, at=(.195, .50, .01)); m.turned([[0, 0], [.018, 0], [.018, .012], [0, .012]], K['brass'], 'steel', 14, at=(.195, .112, -.06)); m.box(.030, .005, .075, K['steel'], 'steel', r=.001, at=(.172, .25, -.045)); m.box(.006, .25, .030, K['steel'], 'steel', r=.001, at=(.160, .125, -.045)) # the lever and its guide
def chase(m, x0, x1, z, h=1.16, deep=.16):
    """A low light wall behind a toilet where the hull leans away: the pipes come out of it, a hatch in it lets one reach them. Its front at z"""
    w = x1 - x0; c = (x0 + x1) / 2; m.box(w, h, .018, PALEW, r=.003, at=(c, h / 2, z - .009)); m.box(w, .022, deep + .03, INOX, 'steel', r=.005, at=(c, h + .010, z - deep / 2 + .006)); m.box(w, .09, .012, KICK, 'rubber', r=.003, at=(c, .045, z + .005)); q = x0 + .03 + .11
    m.box(.20, .26, .005, INOX, 'steel', r=.002, at=(q + .02, .58, z + .0025)); [m.turned([[.006, 0], [.005, .002], [0, .002]], K['steel'], 'steel', 6, at=(0, 0, 0)) or m.pop() for a in (-.085, .085) for b in (-.115, .115) if m.push((q + .02 + a, .58 + b, z + .005), ('x', np.pi / 2)) or True]
@looses('roll', 'soaks')
def roll(m): 
    with m.push((0, 0, .06), ('z', np.pi / 2)): m.turned([[.018, -.05], [.052, -.05], [.052, .05], [.018, .05]], 0xc9c9c4, 'cloth', 18); m.turned([[.006, -.065], [.006, .065]], K['steel'], 'steel', 8)
    m.box(.14, .012, .05, K['steel'], 'steel', r=.003, at=(0, .0, .012)); m.grid((-.05, -.13, .1125), (.1, 0, 0), (0, .13, 0), 0xc9c9c4, 'cloth')
def mirror_(m, w, h): m.box(w + .03, h + .03, .060, K['trim'], 'steel', r=.005, at=(0, 0, -.012)); plain(m, w, h, (0, 0, .0196), 0xc4cacb); m.screen(f'mirror.{m.now or "wall"}.{len(m.screens)}', w, h, at=(0, 0, .0199)) # src/dev/aboard/mirrors.js draws what it shows; what lies behind is for the picture from afar
def basins(m, w, h, l, n=2, mirror=True, deep=.15, col=INOX):
    """Washbasins let into a steel top with mirrors, lamp, shelf and dispensers above"""
    topsink(m, w, l, h, [(-w / 2 + (k + .5) * w / n, .035, min(.36, w / n - .10), l * .60, deep) for k in range(n)], back=.08); m.box(w - .024, .19, .012, col, 'steel', r=.004, at=(0, h - .115, l / 2 - .016)); m.box(w - .01, .012, l - .02, col, 'steel', r=.003, at=(0, h - deep - .02, 0))
    for s in (-1, 1): m.box(.012, .19, l - .03, col, 'steel', r=.003, at=(s * (w / 2 - .011), h - .115, 0)); m.pipe([[s * (w / 2 - .04), h - .2, l / 2 - .05], [s * (w / 2 - .04), 0.25, -l / 2 - .05]], .010, K['steel'], 'steel', 7)
    for k in range(n):
        x = -w / 2 + (k + .5) * w / n; tap(m, x, h, -l / 2 + .055, .13, .13); m.pipe([[x, h - deep - .02, .035], [x, h - deep - .16, .035], [x, h - deep - .20, -.02], [x, h - deep - .16, -.07], [x, h - deep - .2, -l / 2 - .05]], .017, 0xa9adae, 'steel', 9, bend=.03)
        collar_(m, (x, h - deep - .2, -l / 2), .017); [m.rod(.022, .018, K['brass'], 'steel', 8, at=(x, h - deep - q, .035)) for q in (.055,)]
        for q, c in ((-.07, 0x8a221a), (.07, 0x2a4a80)): # hot and cold, each with its small valve
            m.pipe([[x + q, h - .005, -l / 2 + .055], [x + q, h - .36, -l / 2 + .055], [x + q, h - .40, -l / 2]], .0065, 0xa9adae, 'steel', 8, bend=.03); collar_(m, (x + q, h - .40, -l / 2), .0065)
            with m.push((x + q, h - .30, -l / 2 + .055)): m.soft(.022, .034, .022, K['brass'], 'steel', 2.6, 5); m.push((0, 0, .008), ('x', np.pi / 2)); m.turned([[.005, 0], [.005, .016], [.013, .017], [.013, .025], [0, .025]], c, 'plastic', 8); m.pop()
        if mirror:
            with m.push((x, h + .44, -l / 2)): mirror_(m, min(.40, w / n - .08), .50)
            m.box(min(.40, w / n - .08), .012, .10, 0xa9adae, 'steel', r=.003, at=(x, h + .145, -l / 2 + .05)); m.pipe([[x - .17, h + .175, -l / 2 + .095], [x + .17, h + .175, -l / 2 + .095]], .003, 0xa9adae, 'steel', 5)
            if m.rnd.random() < .8: 
                with m.push((x - .10, h + .151, -l / 2 + .045)), loose(m, 'toothcup', 'floats'): cup(m, 0xb9c4c8, .09); m.pipe([[0, .01, 0], [.02, .15, .01]], .004, 0x2a6ab0, 'plastic', 5); m.pipe([[.0, .01, .01], [-.022, .14, .0]], .004, 0xb0302a, 'plastic', 5)
                it(m, 'soap', 'floats', lambda: m.turned([[0, 0], [.022, 0], [.022, .09], [.010, .10], [.010, .12], [0, .12]], int(m.rnd.choice([0x2f7a6a, 0xc4c6c2, 0x2a4a80])), 'plastic', 12, at=(x + .06, h + .151, -l / 2 + .05)))
    m.box(.09, .16, .08, K['white'], 'plastic', r=.012, at=(w / 2 - .07, h + .30, -l / 2 + .04)) if n > 1 and w > .9 else None
def washlight(m, w, y, z, power=.9): # a short lamp over mirrors, shining out and down
    with m.push((0, y, z), ('x', -.9)): m.box(w + .03, .09, .05, K['trim'], 'steel', r=.01, at=(0, 0, -.027)); 
    with m.push((0, y, z), ('x', .9)): m.lamp('white', w, .07, power, at=(0, 0, .002))
def shower(m, w, h, l, top=2.05, curtain_=True, shut=False, side_=1, name='curtain.shower'):
    """A steel shower: tray with its drain, walls, mixer, hose and head on the wall at -z; the curtain in front"""
    for s in (-1, 1): m.box(.008, top, l, INOX, 'steel', r=.002, at=(s * (w / 2 - .005), top / 2, 0))
    m.box(w - .018, top - .004, .008, INOX, 'steel', r=.002, at=(0, top / 2, -l / 2 + .005)); m.box(w - .02, .035, l - .01, 0x8a9092, 'steel', r=.006, at=(0, .018, 0)); m.box(w - .004, .10, .035, INOX, 'steel', r=.008, at=(0, .052, l / 2 - .016)); m.box(.11, .004, .11, K['steel'], 'grille', r=.001, at=(0, .0385, 0)); [m.box(w - .10, .006, .03, 0x26292c, 'rubber', r=.002, at=(0, .0385, -l / 2 + .10 + k * .05)) for k in range(int((l - .2) / .05)) if abs(-l / 2 + .10 + k * .05) > .08]
    z = -l / 2 + .03; m.pipe([[0, 1.05, z], [0, 1.95, z], [0, 1.95, z + .14]], .010, 0xa9adae, 'steel', 8, bend=.04)
    for q, c in ((-.075, 0x8a221a), (.075, 0x2a4a80)): m.pipe([[q, 1.06, z - .004], [q, top + .12, z - .004], [q, top + .12, -l / 2 - .06]], .0075, 0xa9adae, 'steel', 8, bend=.03); band_(m, (q, 1.55, z - .004), .0075, c, ('x', 0)); [m.box(.030, .012, .016, K['steel'], 'steel', r=.002, at=(q, t, z - .012)) for t in (1.30, 1.78)]
    with m.push((0, 1.94, z + .15), ('x', .5)): m.turned([[.045, -.03], [.048, -.022], [.022, .012], [.012, .03], [0, .03]], 0xa9adae, 'steel', 18)
    m.box(.20, .05, .05, 0xa9adae, 'steel', r=.014, at=(0, 1.05, z + .01)); [m.turned([[.020, 0], [.020, .03], [0, .032]], c, 'plastic', 12, at=(s * .13, 1.04, z + .02)) for s, c in ((-1, 0x8a221a), (1, 0x2a4a80))]; m.box(.24, .012, .09, K['steel'], 'steel', r=.003, at=(-side_ * (w / 2 - .14), 1.25, z + .03)); 
    for k, c in enumerate((0x2f7a6a, 0xc98a2a)): m.turned([[0, 0], [.025, 0], [.025, .12], [.010, .135], [.010, .16], [0, .16]], c, 'plastic', 12, at=(-side_ * (w / 2 - .09 - k * .07), 1.256, z + .03))
    e = side_ * (w / 2 - .009); handrail(m, [e, 1.02, -.02], [e, 1.38, -.02], (-side_, 0, 0), .048, .0125); m.pts[-1]['kind'] = 'grip' # to hold on to when the boat leans
    if curtain_:
        m.pipe([[-w / 2, top - .03, l / 2 - .02], [w / 2, top - .03, l / 2 - .02]], .010, K['steel'], 'steel', 8)
        with m.part(name), m.push((0, 0, l / 2 - .02)): curtain(m, *((-w / 2 + .02, w / 2 - .02) if shut else (side_ * (w / 2 - .11) - .09, side_ * (w / 2 - .11) + .09)), .12, top - .045, 0xaeb4b0, pitch=.10, full=w * 1.3)
def washer(m, w=.68, h=.85, l=.72, name='WASHER', glow=0x59e08a):
    m.box(w, h, l - .02, 0xb4b8b6, r=.014, at=(0, h / 2, -.01)); z = l / 2 - .02; m.box(w - .03, .12, .012, 0x2b3033, 'plastic', r=.004, at=(0, h - .08, z)); m.word(name, .020, at=(-w * .27, h - .065, z + .0065), ink=0xd8dcd8)
    with m.push((.05, h - .08, z + .006), ('x', np.pi / 2)): knob(m, .026)
    for k in range(4): m.box(.022, .014, .006, K['grey'], 'plastic', r=.003, at=(w * .22 + k * .034, h - .085, z + .008))
    m.dot(glow, .005, at=(w * .22, h - .055, z + .0068))
    with m.push((0, h * .44, z), ('x', np.pi / 2)): m.turned([[.235, -.01], [.235, .022], [.215, .034], [.180, .034], [.165, .022]], 0xa9adae, 'steel', 36); a = np.linspace(0, np.pi / 2, 6); m.turned([[.168 * np.cos(t), .018 + .022 * np.sin(t)] for t in a][:-1] + [[0, .04]], 0x10161b, 'gloss', 30)
    m.box(.045, .10, .035, 0xa9adae, 'steel', r=.008, at=(.21, h * .44, z + .035)); m.box(.03, .09, .04, 0xb4b8b6, r=.006, at=(-.235, h * .44, z + .02))

# ---- what people bring and what hangs on walls
def frame(m, w, h, kind='boat'):
    m.box(w + .03, h + .03, .016, 0x1b1c1e, 'gloss', r=.004, at=(0, 0, .008)); z = .0168; m.box(w, h, .002, K['paper'], 'plastic', r=.0005, at=(0, 0, z)); W, H = w * .88, h * .84; z += .0018
    if kind == 'boat' or kind == 'section': # drawings in thin lines: the boat from the side with its decks and rooms, or a section through it
        I = 0x2c3a48; m.box(W, H, .0006, 0xb9b39c, 'plastic', r=.0002, at=(0, 0, z)); z += .0011; e = max(.0009, W * .0035)
        def line(P, k=1.): [m.box(float(np.hypot(*(q - p))) + e * k, e * k, .0005, I, 'plastic', r=0, at=(0, 0, 0)) or m.pop() for p, q in zip(P[:-1], P[1:]) if m.push((*((p + q) / 2), z), ('z', float(np.arctan2(*(q - p)[::-1])))) or True]
        A = lambda *q: np.array(q, float)
        if kind == 'boat':
            L = W * .44; R = L * .105; y0 = -H * .03; a = np.linspace(np.pi / 2, -np.pi / 2, 9); nose = np.stack([-L * .72 - np.cos(a) * L * .28, y0 + np.sin(a) * R], -1); line(np.concatenate([nose, A([L * .45, y0 - R], [L, y0 - R * .12], [L, y0 + R * .12], [L * .45, y0 + R]), nose[:1]])); line(A([-L * .36, y0 + R], [-L * .34, y0 + R * 2.1], [-L * .15, y0 + R * 2.1], [-L * .13, y0 + R])); line(A([L * .84, y0 + R * .5], [L * .89, y0 + R * 1.3], [L * .96, y0 + R * 1.3], [L * .97, y0 + R * .2])); line(A([L * .84, y0 - R * .5], [L * .89, y0 - R * 1.3], [L * .96, y0 - R * 1.3], [L * .97, y0 - R * .2]))
            [line(A([-L * .78, y0 + q * R], [L * .5, y0 + q * R]), .6) for q in (-.35, .33)]; [line(A([L * q, y0 - R], [L * q, y0 + R]), .8) for q in (-.78, -.56, -.36, -.11, .28, .44, .6)]; [line(A([L * (-.06 + k * .045), y0 - R * .8], [L * (-.06 + k * .045), y0 + R]), .6) for k in range(7)]; [line(A([-L * .25 + k * L * .03, y0 + R * 2.1], [-L * .25 + k * L * .03, y0 + R * 2.6]), .8) for k in range(3)]
            m.box(W * .34, H * .010, .0005, I, 'plastic', r=0, at=(0, -H * .33, z)); m.box(W * .22, H * .008, .0005, I, 'plastic', r=0, at=(0, -H * .38, z))
        else:
            R = min(W, H) * .40; a = np.linspace(0, 2 * np.pi, 25); C = np.stack([np.cos(a), np.sin(a)], -1); line(C * R); line(C * R * .9, .6); [line(A([-np.sqrt(.81 - q * q) * R, q * R], [np.sqrt(.81 - q * q) * R, q * R]), .8) for q in (-.42, .06, .5)]; [line(A([q * R, .06 * R], [q * R, .5 * R]), .6) for q in (-.25, .3)]; [line(A([q * R, -.42 * R], [q * R, .06 * R]), .6) for q in (-.5, .15, .5)]
    elif kind == 'chart': m.box(W, H, .001, 0x9fb6b4, 'gloss', r=.0002, at=(0, 0, z)); [m.plate([(W * .5 * r_ * np.cos(a) * (1 + .2 * np.sin(3 * a + q)) + q * W * .2, H * .42 * r_ * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 15)[:-1]], .0006, c, 'plastic', at=(0, 0, z + .0012 * (j + 1))) for j, (r_, c, q) in enumerate(((.62, 0x86a6a8, 0), (.40, 0xa9b08a, .4), (.22, 0xb4a56a, .6)))]
    elif kind == 'port': m.push((0, 0, z)); photo(m, W, H, 'sea' if W > .2 else str(m.rnd.choice(['home', 'crew'])), 0.); m.pop()
    else: [m.box(W * (.5 + .4 * m.rnd.random()), .003, .0006, 0x3a3f44, 'plastic', r=0, at=(0, H * .4 - k * H * .09, z)) for k in range(9)]
def notice(m, w, h, title='PLAN OF THE DAY', n=7):
    """A pin board with papers"""
    m.box(w, h, .014, 0x8a6a44, 'cloth', r=.003, at=(0, 0, .007)); [m.box(w + .02, .022, .02, K['trim'], 'steel', r=.003, at=(0, s * h / 2, .01)) for s in (-1, 1)]; [m.box(.022, h - .024, .022, K['trim'], 'steel', r=.003, at=(s * w / 2, 0, .0112)) for s in (-1, 1)]; m.box(w * .52, .05, .003, K['dark'], 'plastic', r=.001, at=(0, h / 2 - .05, .0160)); m.word(title, .024, at=(0, h / 2 - .05, .0184), ink=0xe8e4d8); k = 0
    cols = max(2, int(w / .24)); rows = max(1, int((h - .12) / .30))
    for i in range(cols):
        for j in range(rows):
            if k >= n: break
            k += 1; x, y = -w / 2 + (i + .5) * w / cols, h / 2 - .24 - j * .30
            with m.push((x + m.rnd.uniform(-.01, .01), y, .0150), ('z', m.rnd.uniform(-.04, .04))): m.box(.19, .26, .0016, int(m.rnd.choice([0xcfcdc2, 0xcfcdc2, 0xc9c27a, 0xa9c0c8])), 'plastic', r=.0003); [m.box(.14 * m.rnd.uniform(.6, 1), .0028, .0004, 0x45494c, 'plastic', r=0, at=(-.01, .085 - q * .020, .0018)) for q in range(9)]; m.box(.008, .008, .005, K['red'], 'plastic', r=.002, at=(0, .12, .002))
def clock(m, r=.11): 
    with m.push((0, 0, 0), ('x', np.pi / 2)): m.turned([[r, 0], [r * 1.03, .02], [r * .95, .034], [r * .90, .026]], 0x1b1c1e, 'plastic', 30); m.turned([[r * .91, .024], [0, .024]], K['white'], 'plastic', 30)
    for k in range(12): 
        with m.push((0, 0, .0245), ('z', k * np.pi / 6)): m.box(.004, r * .12, .0006, INK_, 'plastic', r=.0001, at=(0, r * .78, 0))
    for a, L, w in ((-1.1, .5, .006), (.5, .74, .004)): 
        with m.push((0, 0, .0258), ('z', a)): m.box(w, r * L, .0008, INK_, 'plastic', r=.0002, at=(0, r * L / 2, 0))
@looses('book', 'soaks', .0015)
def book(m, w=.15, l=.21, t=.025, col=0x274a66): m.box(w, t, l, col, 'plastic', r=.002, at=(0, t / 2, 0)); m.box(w - .006, t - .006, l - .004, K['paper'], 'plastic', r=.0005, at=(.005, t / 2, .0))
def laptop(m, id, lean=.35):
    pt(m, 'keys', (-.01, .020, -.045), (0, 1, 0), size=.30)
    m.box(.34, .018, .24, 0x2a2d30, 'plastic', r=.006, at=(0, .009, 0)); [[m.box(.0165, .002, .0155, 0x17191b, 'plastic', r=.0006, at=(-.14 + k * .0187, .019, -.085 + j * .019)) for k in range(16)] for j in range(5)]; m.box(.09, .001, .055, 0x1d2022, 'plastic', r=.0004, at=(0, .0185, .065))
    with m.push((0, .018, -.118), ('x', -lean)): m.box(.34, .22, .008, 0x2a2d30, 'plastic', r=.004, at=(0, .11, -.004)); m.screen(id, .315, .195, at=(0, .113, .0008))
def telly(m, id, w=1.0, h=.58): m.box(w, h, .035, 0x0e0f11, 'plastic', r=.008, at=(0, 0, .0)); m.screen(id, w - .03, h - .04, at=(0, .004, .0198)); m.box(.2, .2, .07, K['dark'], r=.006, at=(0, 0, -.05)); m.dot(0xff5a45, .002, at=(w / 2 - .03, -h / 2 + .008, .0178))
def mask(m, name='BREATHING MASK'):
    """A breathing mask in its bag on a hook"""
    pt(m, 'store', (0, -.10, .14), (0, 0, 1), holds=['mask'])
    m.soft(.24, .30, .13, 0x2b4a30, 'cloth', 4, 7, at=(0, -.17, .07)); m.soft(.23, .13, .135, 0x2b4a30, 'cloth', 4, 6, at=(0, -.07, .072)); m.pipe([[-.09, -.03, .05], [-.06, .03, .012], [.06, .03, .012], [.09, -.03, .05]], .008, 0x23392a, 'cloth', 6, bend=.03); m.word(name, .018, at=(0, -.2, .1365), ink=0xd9d6c4)
@looses('bin', 'sinks')
def bin_(m, w=.3, h=.55, col=INOX): loft(m, [(0, 0, w / 2 - .02, w / 2 - .02, 0, 5), (0, 0, w / 2, w / 2, h, 5)], col, 'steel', 24, cap=False); loft(m, [(0, 0, w / 2 - .01, w / 2 - .01, h * .4, 5), (0, 0, w / 2 - .003, w / 2 - .003, h, 5)], 0x1c1f21, 'plastic', 24, cap=False, inside=True); m.grid((-w / 2 + .022, h * .45, w / 2 - .022), (w - .044, 0, 0), (0, 0, -w + .044), 0x1c1f21, 'plastic', 2, 2)
def hooks(m, w, n, y=0.): m.box(w, .06, .014, WOOD, 'wood', r=.004, at=(0, y, .007)); [m.pipe([[-w / 2 + (k + .5) * w / n, y + .015, .012], [-w / 2 + (k + .5) * w / n, y + .01, .05], [-w / 2 + (k + .5) * w / n, y + .035, .06]], .005, K['brass'], 'steel', 7, bend=.015) for k in range(n)]
@looses('paper', 'soaks', .0015)
def paper(m, x, z, turn=0., col=K['paper'], lines=True):
    with m.push((x, .001, z), ('y', turn)): m.box(.21, .0012, .297, col, 'plastic', r=.0003); lines and [m.box(.15, .0002, .0025, 0x555a5e, 'plastic', r=0, at=(0, .0008, -.10 + k * .018)) for k in range(11)]
def desklamp(m): 
    m.turned([[.06, 0], [.055, .018], [.012, .022]], K['dark'], 'plastic', 18); m.pipe([[0, .02, 0], [0, .22, -.05], [0, .36, .08]], .007, K['trim'], 'steel', 7, bend=.03)
    with m.push((0, .36, .10), ('x', .35)): m.turned([[.055, -.045], [.045, -.005], [.022, .025], [0, .03]], K['dark'], 'plastic', 18)
    with m.push((0, .34, .115), ('x', np.pi / 2 + .35)): m.lamp('white', .05, .05, 1.2)
def hose(m, r=.20):
    """A fire hose folded on its rack, with nozzle and valve"""
    pt(m, 'store', (0, -.2, .10), (0, 0, 1), holds=['hose'])
    m.box(.34, .05, .14, K['red'], r=.006, at=(0, .0, .07)); [m.pipe([[-.15 + k * .033, -.01, .05], [-.15 + k * .033, -.36 - .01 * (k % 3), .055], [-.135 + k * .033, -.385, .075], [-.12 + k * .033, -.36, .09], [-.12 + k * .033, -.01, .095]], .013, 0xb9ae90, 'cloth', 7, bend=.012) for k in range(9)]; m.turned([[.03, 0], [.03, .05], [.018, .07], [.018, .17], [.024, .18], [.024, .2], [0, .2]], K['brass'], 'steel', 14, at=(.22, -.16, .07)); m.box(.08, .03, .05, K['red'], 'paint', r=.004, at=(.19, -.005, .05)); m.word('FIRE', .03, at=(0, 0, .1405), ink=0xffffff)
