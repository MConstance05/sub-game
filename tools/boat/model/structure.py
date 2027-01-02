# What every room of the boat has in common, made from the boat's description for any deck between any two bulkheads: lagging, frames, floors, the deck above with its beams, bulkheads
# with their doors, ladders, pipes, cable trays, ducts, lamps, light walls. A room is a `Deck`: where its floor is, how high it goes, from where to where it runs. See README.md
import numpy as np
from kit import *
from parts import *
from leaf import leaf
from board import youarehere
LEVELS = [2.9, .35, -2.2]; SKIN = 5.9; PALE = K['pale']

def one(f, *a, **k): m = Room(); f(m, *a, **k); return m

class Deck:
    """One finished zone: deck 1 to 3, between z0 and z1 of the description (the faces of the walls lie a little inside)"""
    def __init__(self, boat, no, z0, z1, wall0=.075, wall1=.075):
        self.boat, self.no, self.y = boat, no, LEVELS[no - 1]; self.z0, self.z1 = z0 + wall0, z1 - wall1; self.raw = (z0, z1); self.top = None if no == 1 else LEVELS[no - 2] - .06 # underside of the plate above; none: the hull is the roof
        self.parts = {p['id']: p for p in boat['parts']}; self.doors = {d['id']: d for d in boat['doors']}; p = boat['pressure']; first = p['from'] + p['cap']; self.frames = [z for z in np.arange(first, p['to'], p['step']) if z0 + .12 < z < z1 - .12]
        self.ladders = [l for l in boat['ladders'] if self.y in l['joins'] and z0 < l['at'][1] < z1]; self.up = [l for l in self.ladders if self.y != l['joins'][0]]; self.down = [l for l in self.ladders if self.y != l['joins'][-1]] # those that go on above, and those that come up through this floor
    def R(self, z): # inner radius of the pressure hull
        p = self.boat['pressure']; k = np.clip((np.asarray(z, float) - p['from']) / p['cap'], 0, 1); return p['radius'] * np.sqrt(np.maximum(0, 1 - (1 - k) ** 2))
    def half(self, y, z, off=.34): r = self.R(z) - off; return np.sqrt(np.maximum(0, r * r - y * y)) # how far to the side there is room at a height
    def roof(self, x, z=0, off=.34): return self.top if self.top is not None else float(np.sqrt(max(0, (self.R(z) - off) ** 2 - x * x)))
    def box(self, id): return self.parts[id]['box']

def _arcs(d, z, lo=-.02, hi=.10, least=None): # the two sides, or one arc over the roof. least: the smallest radius of a bay in the round end of the hull, so that it reaches the floor there too
    r = float(d.R(z)); f = lambda y, r=r: np.arcsin(np.clip(y / r, -1, 1)); a = f(d.y + lo, r if least is None or d.y > 0 else min(r, least))
    if d.top is None: return [(a, np.pi - a)]
    b = f(d.top + hi); return [(a, b), (np.pi - b, np.pi - a)]

def lining(m, d, col=0xc6cdbf, pad=.35, z0=None, z1=None):
    """Quilted insulation between the frames"""
    z0, z1 = z0 or d.z0, z1 or d.z1; edges = [z0 - .02] + [z for z in d.frames if z0 < z < z1] + [z1 + .02]
    for za, zb in zip(edges[:-1], edges[1:]):
        if zb - za < .03: continue
        n = max(2, int(np.ceil((zb - za) / .15))); v = np.linspace(0, 1, n + 1)
        for a0, a1 in _arcs(d, (za + zb) / 2, least=float(min(d.R(za), d.R(zb))) - (.10 if abs(d.R(za) - d.R(zb)) > .01 else 0)):
            aa = np.linspace(a0, a1, max(5, int(abs(a1 - a0) * SKIN / .16))); A, V = np.meshgrid(aa, v); quilt = 1 - np.minimum(1, np.abs((A * SKIN / .62) % 1 - .5) * 2) ** 8; quilt *= 1 - np.abs(V * 2 - 1) ** 10; Z = za + (zb - za) * V; r = d.R(Z) - .10 - .035 * quilt
            P = np.stack([np.cos(A) * r, np.sin(A) * r, Z], -1); N = unit(np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))); N *= np.sign((N * -np.stack([np.cos(A), np.sin(A), 0 * A], -1)).sum(-1, keepdims=True)); i = np.arange(A.size).reshape(A.shape); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
            X = P.reshape(-1, 3); c = np.cross(X[f[0, 1]] - X[f[0, 0]], X[f[0, 2]] - X[f[0, 0]]); m.add(P, N, np.stack([A * SKIN, Z], -1), f if np.dot(c, N.reshape(-1, 3)[f[0, 0]]) > 0 else f[:, ::-1], col, 'lagging')

def ribs(m, d, col=PALE, bolts=True):
    """The T frames of the hull"""
    for z in d.frames:
        r = float(d.R(z))
        for a0, a1 in _arcs(d, z):
            q = np.linspace(a0, a1, max(6, int(abs(a1 - a0) * r / .17))); arc = np.stack([np.cos(q) * (r - .06), np.sin(q) * (r - .06), np.full(len(q), z)], -1); ax = np.stack([0 * q, 0 * q, np.full(len(q), z)], -1)
            m.sweep([[-.012, 0], [.012, 0], [.012, .2], [-.012, .2]], arc, col, radial=ax); m.sweep([[-.075, .20], [.075, .20], [.075, .222], [-.075, .222]], arc, col, radial=ax)
            if bolts:
                for a in np.arange(a0 + .08, a1 - .05, .16):
                    for s in (-1, 1):
                        with m.push((np.cos(a) * (r - .285), np.sin(a) * (r - .285), z + s * .058), ('z', a + np.pi / 2)): m.rod(.009, .012, K['steel'], n=6)

def _cells(d, wide, holes, z0, z1, step): # a flat shape between two x for each z, without holes, as strips
    zs = [z0, z1] + [z for h in holes for z in (h[1], h[3]) if z0 < z < z1]; zs += list(np.arange(z0, z1, step)); zs = np.unique(np.round(zs, 4)); out = []
    for a, b in zip(zs[:-1], zs[1:]):
        for lo, hi in wide:
            la, lb, ha, hb = lo(a), lo(b), hi(a), hi(b); gaps = sorted((h[0], h[2]) for h in holes if h[1] < (a + b) / 2 < h[3]); x0a, x0b = la, lb
            for g0, g1 in gaps + [(None, None)]:
                e = (ha, hb) if g0 is None else (min(g0, ha), min(g0, hb))
                if e[0] - x0a > .005 or e[1] - x0b > .005: out.append((x0a, x0b, max(e[0], x0a), max(e[1], x0b), a, b))
                if g0 is not None: x0a, x0b = max(g1, x0a), max(g1, x0b)
    return out
def sheet(m, d, y, face, col, surf, wide=None, holes=(), z0=None, z1=None, step=.14):
    """A level plate: face +1 is seen from above, -1 from below. wide: [(from, to)] as functions of z or numbers; holes: [x0, z0, x1, z1]"""
    z0, z1 = z0 if z0 is not None else d.z0, z1 if z1 is not None else d.z1; side = lambda z: float(d.half(y, z, .09)); num = lambda v: v if callable(v) else (lambda z, v=v: v); wide = [(num(a), num(b)) for a, b in (wide or [(lambda z: -side(z), side)])]; P, F, n = [], [], 0
    cells = _cells(d, wide, holes, z0, z1, step); rows = {} # the points of a line between two strips belong to both, or single pixels of what lies behind shine through the seam
    for xa, xb, ya, yb, a, b in cells:
        k = max(1, int(np.ceil(max(ya - xa, yb - xb) / step))); t = np.linspace(0, 1, k + 1); rows.setdefault(a, []).append(xa + (ya - xa) * t); rows.setdefault(b, []).append(xb + (yb - xb) * t)
    rows = {z: np.unique(np.round(np.concatenate(l), 5)) for z, l in rows.items()}
    for xa, xb, ya, yb, a, b in cells:
        A, B = (r[(r > lo - 2e-5) & (r < hi + 2e-5)] for r, lo, hi in ((rows[a], xa, ya), (rows[b], xb, yb))); f, i, j, u, v = [], 0, 0, len(A) - 1, len(B) - 1
        while i < u or j < v: # the next point along either side, whichever lies less far ahead
            if j == v or (i < u and A[i + 1] - A[0] <= B[j + 1] - B[0]): f.append([i, u + 1 + j, i + 1]); i += 1
            else: f.append([i, u + 1 + j, u + 2 + j]); j += 1
        P += [np.stack([A, 0 * A + y, 0 * A + a], -1), np.stack([B, 0 * B + y, 0 * B + b], -1)]; f = np.array(f, int).reshape(-1, 3) + n; F.append(f if face > 0 else f[:, ::-1]); n += u + v + 2
    if P: P = np.concatenate(P); m.add(P, np.broadcast_to([0., face, 0.], P.shape), P[:, [0, 2]], np.concatenate(F), col, surf)
hatch_of = lambda l, e=.4: [l['at'][0] - e, l['at'][1] - e, l['at'][0] + e, l['at'][1] + e]

def deck(m, d, col=0x4c565c, surf='floor', mats=(), plates=(), wide=None, holes=(), edge=True, z0=None, z1=None):
    """The floor, with a coaming round each ladder's opening. mats: [x, z, w, l] rubber; plates: [x, z, w, l] to be lifted out"""
    sheet(m, d, d.y, 1, col, surf, wide, [hatch_of(l) for l in d.down] + list(holes), z0, z1)
    if edge:
        for s in (-1, 1): e = z1 or d.z1; zz = np.append(np.arange(z0 or d.z0, e - .05, .3), e); x = d.half(d.y, zz, .16); m.sweep([[-.05, 0], [.05, 0], [.05, .1], [-.05, .1]], np.stack([s * x, 0 * zz + d.y, zz], -1), K['graphite'])
    for l in d.down: coaming(m, l['at'][0], d.y, l['at'][1])
    for x, z, w, l in mats: mat(m, x, d.y, z, w, l)
    for x, z, w, l in plates: panel(m, x, d.y, z, w, l)
def mat(m, x, y, z, w, l, col=0x25292b):
    """Rubber with studs, its edge bevelled so that nobody trips"""
    m.box(w, .010, l, col, 'rubber', r=.004, at=(x, y + .005, z), skip='y'); m.grid((x - w / 2 + .03, y + .0108, z + l / 2 - .03), (w - .06, 0, 0), (0, 0, .06 - l), col, 'studs')
def panel(m, x, y, z, w, l, col=0x565f63, lift=True):
    """A plate of checker steel over what runs under the floor, held by screws, with two holes to lift it out"""
    with m.push((x, y + .0015, z), UP):
        m.plate(rounded(w, l, .02, 3), .0045, col, 'plate'); screws(m, [(a, b) for a in (-w / 2 + .03, w / 2 - .03) for b in np.linspace(-l / 2 + .03, l / 2 - .03, max(2, int(round(l / .45)) + 1))], .008, z=.0045)
        if lift: [m.plate(rounded(.07, .026, .012, 3), .0012, 0x0c0e0f, 'rubber', at=(0, s * (l / 2 - .09), .0045)) for s in (-1, 1)]
def walkway(m, d, x, z0, z1, w=.9, l=1.2, col=0x565f63, holes=()):
    """A way of such plates, one behind the other. holes: [x0, z0, x1, z1] kept free"""
    n = max(1, int(round((z1 - z0) / l))); q = (z1 - z0) / n; [panel(m, x, d.y, z0 + (k + .5) * q, w, q - .006, col, lift=k % 2 == 0) for k in range(n) if not any(h[0] < x + w / 2 and h[2] > x - w / 2 and h[1] < z0 + (k + 1) * q and h[3] > z0 + k * q for h in holes)]
# ---- what people hold on to, and where they fetch things: drawn and written down for the crew in one go (src/dev/aboard/crew/points.js says what the fields mean). build_room.py writes the list beside the room
def note(m, zone, kind, at, face, **more):
    l = m.__dict__.setdefault('points', []); r = lambda v: [round(float(q), 3) for q in v]; k = more.pop('name', kind); w = {q: (list(v) if isinstance(v, list) and isinstance(v[0], str) else r(v) if np.ndim(v) else v if isinstance(v, str) else round(float(v), 3)) for q, v in more.items()}
    l.append({'id': f'{zone}.{k}.{sum(p["id"].startswith(f"{zone}.{k}.") for p in l)}', 'kind': kind, 'at': r(np.asarray(at, float) @ m.M.T + m.T), 'face': r(unit(np.asarray(face, float) @ m.M.T)), **w})
def rail_on(m, zone, l, r=.015, off=.062, col=0xb9bdb6, at=(0, 0, 0), up=False):
    """A straight hand rail on a wall, l long, along x (up: along y), standing `off` from it; +z looks into the room"""
    x, y, z = at; n = max(1, int(round(l / .9))); P = (lambda t, q: [x, y + t, z + q]) if up else (lambda t, q: [x + t, y, z + q]); e = l / 2 - .01
    m.pipe([P(-e, -.004), P(-e, off), P(e, off), P(e, -.004)], r, col, 'steel', 12, bend=.03); [m.rod(.011, off, col, 'steel', n=8, at=P(-e + 2 * e * k / n, 0)) if False else m.pipe([P(-e + 2 * e * k / n, -.004), P(-e + 2 * e * k / n, off)], .010, col, 'steel', 8) for k in range(1, n)]
    note(m, zone, 'rail', P(0, off + r), (0, 0, 1), along=unit(np.array([0, 1, 0] if up else [1, 0, 0], float) @ m.M.T), size=2 * r, long=l - .08)
def rail_round(m, zone, R, y, half=.33, r=.016, off=.062, col=0xb9bdb6):
    """The same round a tube of radius R (its axis is the axis y here), `half` metres to either side of +z"""
    a = np.linspace(-half / R, half / R, 9); q = [[np.sin(t) * (R + off), y, np.cos(t) * (R + off)] for t in a]; ends = [[[np.sin(t) * (R - .004), y, np.cos(t) * (R - .004)]] for t in (a[0], a[-1])]; m.pipe(ends[0] + q + ends[1], r, col, 'steel', 12, bend=.025)
    note(m, zone, 'rail', (0, y, R + off + r), (0, 0, 1), along=unit(np.array([1., 0, 0]) @ m.M.T), size=2 * r, long=2 * half - .12)
def coaming(m, x, y, z, e=.4):
    """Round the opening of a ladder in the floor: a low sill and the thickness of the plate. The rail round it is `rail`"""
    for s in (-1, 1): m.box(.03, .17, 2 * e + .03, PALE, r=.004, at=(x + s * e, y - .045, z)); m.box(2 * e - .026, .17, .03, PALE, r=.004, at=(x, y - .045, z + s * e)); m.box(.05, .006, 2 * e, K['yellow'], 'plastic', r=.001, at=(x + s * (e + .04), y + .003, z))
def rail(m, pts, y, h=1.0, col=K['trim']):
    """A handrail along points [x, z], with posts and a lower bar"""
    p = np.array([[x, 0, z] for x, z in pts], float); m.pipe(p + [0, y + h, 0], .017, col, 'steel', 10, bend=.06); m.pipe(p + [0, y + h * .52, 0], .011, col, 'steel', 8, bend=.06); ln = np.linalg.norm(np.diff(p, axis=0), axis=1)
    for (a, b), l in zip(zip(p[:-1], p[1:]), ln):
        k = max(1, int(round(l / .9)))
        for t in np.arange(0, k + (b == p[-1]).all()) / k: q = a + (b - a) * t; m.rod(.015, h, col, n=8, at=(q[0], y, q[2])); m.turned([[.04, 0], [.04, .008], [.018, .014]], col, 'steel', 10, at=(q[0], y, q[2]))

def roof(m, d, col=0xbcc4b8, holes=(), wide=None, beams=True, z0=None, z1=None, girders=(-1.45, 1.45)):
    """The deck above as it is seen from below: plate, beams with their flanges, two girders"""
    if d.top is None: return
    open_ = [hatch_of(l) for l in d.up] + list(holes); sheet(m, d, d.top, -1, col, 'paint', wide, open_, z0, z1, .2); z0, z1 = z0 or d.z0, z1 or d.z1; h = .24
    for z in np.arange(np.ceil(z0 / 1.5) * 1.5 + .4 - 1.5, z1 - .1, 1.5):
        if z < z0 + .1 or any(abs(l['at'][1] - z) < .5 for l in d.up): continue
        x = float(d.half(d.top, z, .12)); cuts = sorted([(o[0], o[2]) for o in holes if o[1] - .05 < z < o[3] + .05]); a = -x
        for c0, c1 in cuts + [(x, x)]:
            if c0 - a > .1: m.box(c0 - a, h - .02, .014, col, r=.002, at=((a + c0) / 2, d.top - h / 2 + .01, z), skip='Y'); m.box(c0 - a, .016, .12, col, r=.003, at=((a + c0) / 2, d.top - h + .008, z))
            a = max(a, c1)
    for x in girders:
        a = z0
        for c0, c1 in sorted((o[1], o[3]) for o in open_ if o[0] - .06 < x < o[2] + .06) + [(z1, z1)]:
            if c0 - a > .2: m.box(.012, h - .05, c0 - a, col, r=.002, at=(x, d.top - (h - .05) / 2, (a + c0) / 2), skip='Y'); m.box(.09, .012, c0 - a, col, r=.002, at=(x, d.top - h + .05, (a + c0) / 2))
            a = max(a, c1)
def ladder(m, d):
    """The ladders of this room: up to the deck above, and the top of those that come from below"""
    for l in d.ladders:
        x, z = l['at']; s = -np.sign(l['off'][0]) or 1.; lo = d.y if l in d.up else None; w = .2
        ends = ([(d.y, LEVELS[d.no - 2] - .34)] if l in d.up else []) + ([(d.y - .34, d.y + .0)] if l in d.down else []) # s: the side away from where one steps off
        for a, b in ends:
            for q in (-w, w): m.box(.055, b - a, .016, K['trim'], 'steel', r=.003, at=(x + s * .17, (a + b) / 2, z + q)); 
            for y in np.arange(np.ceil((a - d.y) / .28) * .28 + d.y + (.28 if a == d.y else 0), b - .02, .28): m.box(.045, .022, 2 * w, K['steel'], 'tread', r=.004, at=(x + s * .17, y, z)); m.box(.0484, .0254, .19 + .03 * np.sin(y * 9), 0xb4b8b6, 'polished', r=.004, at=(x + s * .17, y, z + .012 * np.sin(y * 23))) # where boots step it is bare
            for y in (a + .25, b - .3): 
                if b - a > 1: [m.box(.16, .03, .03, K['trim'], 'steel', r=.003, at=(x + s * .26, y, z + q)) for q in (-w, w)]
        if l in d.down: # grips to hold on to, above the opening
            for q in (-w - .06, w + .06): m.pipe([[x + s * .46, d.y, z + q], [x + s * .46, d.y + 1.02, z + q], [x + s * .17, d.y + 1.02, z + q], [x + s * .17, d.y - .12, z + q]], .016, K['yellow'], 'steel', 14, bend=.08); m.pipe([[x + s * .46, d.y + .62, z + q], [x + s * .46, d.y + .80, z + q]], .0174, 0x9a8d5a, 'polished', 14); m.box(.05, .085, .09, K['trim'], 'steel', r=.004, at=(x + s * .17, d.y - .09, z + np.sign(q) * (w + .035))); [m.box(.006, .014, .014, K['steel'], 'steel', r=.002, at=(x + s * .198, d.y - .09 + o, z + np.sign(q) * (w + .05))) for o in (-.022, .022)]; m.turned([[.04, 0], [.04, .008], [.018, .016]], K['yellow'], 'steel', 10, at=(x + s * .46, d.y, z + q)) # they stand on the deck beside the sill; the foot is clamped to the side of the ladder

def cutout(m, x, y0, y1, w, O, r=.2, c=.1, margin=-.01, col=0xa2aaa0):
    """A door's opening in a wall that was laid in squares of c metres from O: answers which squares to leave out, and fills what is left between them and the frame with plates that follow its round corners. Draws in the plane of the wall, front towards +z"""
    lo = lambda v, o: np.floor((v - .035 - o) / c) * c + o; hi = lambda v, o: np.ceil((v + .035 - o) / c) * c + o; X0, X1, Y0, Y1 = lo(x - w / 2, O[0]), hi(x + w / 2, O[0]), lo(y0, O[1]), hi(y1, O[1]); mx, my = x, (y0 + y1) / 2
    o = rounded(w + 2 * margin, y1 - y0 + 2 * margin, r + margin, 8) + [mx, my]; e = [[X1, Y1], [X0, Y1], [X0, Y0], [X1, Y0]]; P, F = [], []
    def tri(a, b, c_): n = len(P); P.extend([a, b, c_]); F.append([n, n + 1, n + 2])
    k = 9 # points of each corner's arc
    def strip(A, B): # from one row of points to the next, with a row between them, so that the light does not run in long streaks
        M = [(a + b) / 2 for a, b in zip(A, B)]
        for U, V in ((A, M), (M, B)): 
            for i in range(len(U) - 1): tri(U[i], V[i], V[i + 1]); tri(U[i], V[i + 1], U[i + 1])
    arcs = [o[q * k:(q + 1) * k] for q in range(4)]; ends = [(np.array([e[q][0], arcs[q][0][1]]), np.array([arcs[q][-1][0], e[q][1]])) if q % 2 == 0 else (np.array([arcs[q][0][0], e[q][1]]), np.array([e[q][0], arcs[q][-1][1]])) for q in range(4)]
    for q in range(4):
        arc, corner, (first, last) = arcs[q], np.array(e[q]), ends[q]; rim = [first + (corner - first) * 2 * s if s <= .5 else corner + (last - corner) * (2 * s - 1) for s in np.linspace(0, 1, k)]; row = arc
        for s in (1 / 3, 2 / 3, 1): # rows from the arc out to the corner of the squares, so that the light lies evenly
            far = [a_ + (b_ - a_) * s for a_, b_ in zip(arc, rim)]
            for i in range(k - 1): tri(row[i], far[i], far[i + 1]); tri(row[i], far[i + 1], row[i + 1])
            row = far
        a, b, nxt = arc[-1], arcs[(q + 1) % 4][0], ends[(q + 1) % 4][0]; n = max(1, int(round(np.linalg.norm(b - a) / c))); strip([a + (b - a) * t for t in np.linspace(0, 1, n + 1)], [last + (nxt - last) * t for t in np.linspace(0, 1, n + 1)]) # the straight strip to the next corner
    P = np.array(P); P = np.concatenate([P, np.zeros((len(P), 1))], 1); F = np.array(F); flip = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])[:, 2] < 0; F[flip] = F[flip][:, ::-1]
    m.add(P, np.broadcast_to([0., 0, 1], P.shape), P[:, :2] - O, F, col, 'paint'); return lambda p: X0 < p[0] < X1 and Y0 < p[1] < Y1
def round_off(m, r):
    """Cuts the flat wall drawn last to the round of the hull: points outside the circle r move onto it, so that no steps show along the lining and no point stands in the dark behind it"""
    P, F, n = m.P[-1], m.F[-1], m.n - len(m.P[-1]); h = np.hypot(P[:, 0], P[:, 1]); out = h > r; m.F[-1] = F[~out[F - n].all(1)]; was = P[:, :2].copy(); P[out, :2] *= (r / h[out])[:, None]; m.U[-1] = m.U[-1] + (P[:, :2] - was) * [np.sign(m.M[0, 0]), 1]
def glowing(m, text, h, at, w=None):
    """A plate that glows from behind, with dark letters: where a door or a ladder leads to can be read in every light. Its back at `at`, looking at +z"""
    w = w or len(text) * h * .5 + .09; x, y, z = at; m.box(w, h * 1.9, .014, K['trim'], 'steel', r=.004, at=(x, y, z + .006)); m.lamp('sign', w - .022, h * 1.9 - .022, 1.0, at=(x, y, z + .0138)); m.word(text, h, at=(x, y, z + .0148), ink=0x101412)
def bulkhead(m, d, end, doors=(), col=0xa2aaa0, label=None, stiff=None, holes=None, seals=None, marks=True):
    """The watertight wall at an end of the room, 0 towards the bow, 1 towards the stern, seen from inside. doors: names in the description. Returns z of its face and the direction to the room"""
    z = (d.z0, d.z1)[end]; g = 1 if end == 0 else -1; top = d.top if d.top is not None else SKIN; R = float(d.R(z)); DD = [d.doors[q] for q in doors]; m.cell = .1
    def inside(p):
        if np.hypot(p[0], p[1]) > R + .1: return True
        if holes is not None and holes(p): return True
        return any(c(p) for c in cuts)
    with m.push((0, 0, z), ('y', 0 if g > 0 else np.pi)):
        h = top - d.y; nv = int((h + .05) / .1); cuts = [cutout(m, g * q['at'][0], d.y + q['sill'], d.y + q['top'], q['wide'], (-5.9, d.y - .02), col=col) for q in DD]; m.grid((-5.9, d.y - .02, 0), (11.8, 0, 0), (0, nv * .1, 0), col, hole=inside, nu=118, nv=nv); round_off(m, R - .1012); rest = h + .05 - nv * .1; rest > .002 and (m.grid((-5.9, d.y - .02 + nv * .1, 0), (11.8, 0, 0), (0, rest, 0), col, hole=inside, nu=118, nv=1), round_off(m, R - .1012)); m.cell = .14; busy = lambda x, w=.12: any(abs(x - g * q['at'][0]) < q['wide'] / 2 + w for q in DD)
        for x in (stiff if stiff is not None else np.arange(-5.4, 5.41, .6)):
            r = R - .25; hh = min(h - .02, np.sqrt(max(0, r * r - x * x)) - d.y) if d.top is None or True else h; lo = 0
            if d.y < 0: lo = max(0, -np.sqrt(max(0, r * r - x * x)) - d.y)
            if busy(x) or hh - lo < .3: continue
            m.box(.014, hh - lo, .1, col, r=.003, at=(x, d.y + (hh + lo) / 2, .05), skip='zyY'); m.box(.09, hh - lo, .012, col, r=.003, at=(x, d.y + (hh + lo) / 2, .106), skip='yY')
        for q in DD:
            oy0, oy1, w = d.y + q['sill'], d.y + q['top'], q['wide']; gx = g * q['at'][0]; m.box(w + 1.4, .09, .0124, col, r=.003, at=(gx, oy1 + .2, .1066)); m.box(w + 1.4, .014, .098, col, r=.003, at=(gx, oy1 + .2, .05)) if oy1 + .3 < top else None
            with m.push((gx, (oy0 + oy1) / 2, 0)):
                o = rounded(w, oy1 - oy0, .2, 8); path = np.concatenate([o, o[:1]]); path = np.stack([path[:, 0], path[:, 1], 0 * path[:, 0]], -1)
                m.throats.append([g * gx, oy0, oy1, w, z, g])
                if g > 0: m.sweep([[-.02, -.09], [.0, -.09], [.0, .07], [.035, .07], [.035, .10], [-.09, .10], [-.09, .0], [-.02, .0]], path, 0x8b938c, up=(0, 0, 1)); m.sweep([[-.052, .1], [-.03, .1], [-.03, .108], [-.052, .108]], path, K['dark'], 'rubber', up=(0, 0, 1)) # the side the leaf closes on
                else: m.sweep([[.0, -.06], [.0, .05], [-.07, .05], [-.07, .0], [-.018, .0], [-.018, -.06]], path, 0x8b938c, up=(0, 0, 1)) # meets the frame of the other side in the middle of the wall; what leads on to the leaf belongs to the door (src/dev/aboard/door.js)
            m.box(w - .42, .008, .088, K['steel'], 'tread', r=.002, at=(gx, oy0 + .0205, 0)) # narrower than the frame, or its edge lies in the frame's
            if label: glowing(m, label, .046, (gx, oy1 + .2, .1128)) # on the stiffener over the door, where the open leaf does not hide it
            if marks:
                with m.push((gx - w / 2 - .44, d.y + 1.75, .002)): m.box(.3, .11, .004, K['yellow'], 'plastic', r=.001); m.word('WATERTIGHT DOOR', .026, at=(0, .02, .0026), ink=0x111111); m.word('KEEP CLEAR', .02, at=(0, -.018, .0026), ink=0x111111)
    for q in DD: q.get('kind') == 'hatch' and leaf(m, q, g, d.y, col, f"DOOR {1 + int(np.argmin(np.abs(np.array(LEVELS) - q['at'][1])))}-{next((w for w in (label or '').split() if w.isdigit()), '')}".rstrip('-'))
    return z, g
def on(m, z, g, x, h, y, out=.0):
    """Where something hangs on a bulkhead: x as one sees it in the boat, h above the floor y. Use with `with`; its +z looks into the room"""
    return m.push((x, y + h, z + g * out), ('y', 0 if g > 0 else np.pi))

def side(d, h, z, s, deep=.0): # a place on the hull's side at height h: where the frames end, looking inwards
    x = float(min(d.half(d.y + h, z, .30), 9)) - deep; return (s * x, d.y + h, z), ('y', -s * np.pi / 2)

BAND = {'TRIM': 'green', 'DRAIN': None, 'SEA WATER': 'green', 'FIRE MAIN': 'red', 'HP AIR': 'blue', 'LP AIR': 'blue', 'OXYGEN': 'brass', 'HYDRAULIC': 'orange', 'CHILL WATER': None, 'FRESH WATER': None, 'STEAM': 'grey', 'LUBE OIL': 'yellow', 'FUEL': 'brown', 'FEED WATER': 'green'}
def pipes(m, d, runs, z0=None, z1=None, hang=True, rise=(0, 0)):
    """Pipes that run along the boat. runs: [x, y, radius, what is in it (BAND), valves at z]. They step aside once, as real ones do, and carry bands, names, flanges and hangers.
    rise: how far the first and the last end turn up (or down), where pipes don't go on to the wall"""
    za, zb = z0 if z0 is not None else d.z0, z1 if z1 is not None else d.z1
    for n, (x, y, r, name, vs) in enumerate(runs):
        band = BAND.get(name); tone = K['steel'] if name in ('HP AIR', 'OXYGEN', 'LP AIR') else 0xa8aaa0 if name == 'STEAM' else PALE; surf = 'lagging' if name == 'STEAM' else 'steel' if tone == K['steel'] else 'paint'; L = zb - za; k = (.05 if r < .03 else .09) * (1 if n % 2 else -1); sides = 14 if r > .05 else 12 if r > .03 else 8; zk = za + L * (.3 + .37 * ((n * .618) % 1))
        bent = L > 5 and not any(zk - .4 < v < zk + 1.6 for v in vs); path = [[x, y, za], [x, y, zk], [x + k * .4, y + .02, zk + .16], [x + k * .4, y + .02, zk + 1.05], [x, y, zk + 1.21], [x, y, zb]] if bent else [[x, y, za], [x, y, zb]]; path = ([[x, y + rise[0], za]] if rise[0] else []) + path + ([[x, y + rise[1], zb]] if rise[1] else []); m.pipe(path, r, tone, surf, sides, bend=max(.06, r * 2), step=.2); off = lambda q: bent and zk - .3 < q < zk + 1.5
        if band: [m.pipe([[x, y, q], [x, y, q + w]], r + .0012, K[band], 'paint', sides) for q0 in np.arange(za + .55 + n * .07, zb - .5, 2.4) for q, w in ((q0, .16), (q0 + .2, .04)) if not off(q)]
        if r > .028: 
            for z in np.arange(za + 1 + (n * .73) % 1, zb - .4, 3.1):
                if not off(z) and not any(abs(z - v) < r * 5 for v in vs):
                    with m.push((x, y, z)): flange(m, r, tone)
        for z in vs:
            with m.push((x, y, z)): valve(m, r, tone, K['red'] if band != 'blue' else K['blue'])
        for z in np.arange(za + 1.5 + (n * .53) % 1.2, zb, 3.6):
            if not off(z):
                with m.push((x, y - r - .0014, z), ('x', np.pi / 2), ('z', np.pi / 2)): m.word(name + '  >', min(.026, r * .9), ink=0x15181a)
        if hang:
            for z in d.frames:
                if za < z + .11 < zb: yy = y - r - .008; m.box(r * 2 + .05, .012, .03, K['trim'], 'steel', r=.002, at=(x, yy, z + .11)); t = d.roof(x, z, .1); [m.pipe([[x + q * (r + .016), yy, z + .11], [x + q * (r + .016), t, z + .11]], .005, K['trim'], 'steel', 5, step=1, caps=False) for q in ((-1, 1) if r > .025 else (1,))] if 0 < t - yy < .9 else None
def tray(m, d, x, y, w, n=8, layers=2, z0=None, z1=None, seed=8, hang=True):
    """A cable tray along the boat with its cables"""
    za, zb = z0 if z0 is not None else d.z0, z1 if z1 is not None else d.z1; rnd = np.random.default_rng(seed + int(abs(x) * 100))
    for q in (-1, 1): m.box(.012, .06, zb - za, K['trim'], 'steel', r=.002, at=(x + q * w / 2, y, (za + zb) / 2))
    for z in np.arange(za + .2, zb, .3): m.box(w, .008, .025, K['trim'], 'steel', r=.002, at=(x, y - .024, z))
    for layer in range(layers):
        k_ = max(1, n - layer * 3)
        for k in range(k_): r = rnd.uniform(.008, .0145); u = x + (k - (k_ - 1) / 2) * w / n * .95; zz = np.append(np.arange(za, zb - .05, .6), zb); px = np.clip(u + np.cumsum(rnd.normal(0, .003, len(zz))) * .6, u - .012, u + .012); m.pipe(np.stack([px, y - .012 + r + layer * .022 - .004 * (np.arange(len(zz)) % 2), zz], -1), r, [0x3a3e41, 0x2c2f32, 0x4a5053, 0x5d6568, 0x7b8385, 0x6b2f27, 0x35506a][int(rnd.integers(7))], 'rubber', 6, step=1)
    for z in np.arange(za + .8, zb, 1.5): m.box(w * .95, .03, .012, K['dark'], 'plastic', r=.003, at=(x, y + .015, z))
    if hang:
        for z in d.frames:
            t = d.roof(x, z, .1)
            if za < z - .1 < zb and .03 < t - y < .9: [m.box(.016, t - y, .016, K['trim'], 'steel', r=.002, at=(x + q * (w / 2 + .01), (t + y) / 2, z - .1)) for q in (-1, 1)]
def tray_end(m, d, x, y, w, z, to=1, name='CABLE END'):
    """Where a tray stops before a ladder: its cables go into a box with glands, and the box hangs on two flats. to: the side the box lies on"""
    q = z + to * .075; m.box(w + .10, .2, .14, K['cream'], r=.008, at=(x, y + .03, q)); m.box(w + .06, .16, .008, 0x9da398, r=.003, at=(x, y + .03, q + to * .072)); t = d.roof(x, q, .1)
    with m.push((x, y + .06, q + to * .078), ('y', 0 if to > 0 else np.pi)): m.word(name, .03, ink=0x15181a); screws(m, [(a, b) for a in (-w / 2, w / 2) for b in (-.09, .03)], .006, z=.0)
    m.box(w * .96, .075, .03, K['dark'], 'rubber', r=.006, at=(x, y + .012, z)) # the glands
    for e in (-1, 1): m.box(.035, max(.03, t - y - .1), .006, K['trim'], 'steel', r=.001, at=(x + e * (w / 2 - .02), (t + y + .11) / 2, q)); m.box(.05, .006, .06, K['trim'], 'steel', r=.001, at=(x + e * (w / 2 - .02), t - .004, q)); [m.box(.018, .03, .018, K['dark'], 'rubber', r=.004, at=(x + e * .05, y - .085, q))]
def duct(m, d, x, y, w=.44, h=.24, outlets=(), z0=None, z1=None, col=0xc2c9bf):
    """An air duct with flanged joints; outlets at z blow downwards"""
    za, zb = z0 if z0 is not None else d.z0, z1 if z1 is not None else d.z1; m.box(w, h, zb - za, col, r=.012, at=(x, y, (za + zb) / 2))
    for z in np.arange(za + .6, zb, 1.22): m.box(w + .05, h + .05, .022, col, r=.002, at=(x, y, z)); [m.box(.014, d.roof(x, z, .1) - y, .014, K['trim'], 'steel', r=.002, at=(x + q * (w / 2 + .03), (d.roof(x, z, .1) + y) / 2, z + .06)) for q in (-1, 1) if d.roof(x, z, .1) - y > .03]
    for z in outlets:
        with m.push((x, y - h / 2, z), ('x', np.pi)): a = min(.3, w - .06); m.box(a, .035, .30, K['white'], r=.004, at=(0, .015, 0)); [m.box(a - .04, .006, .022, K['trim'], 'steel', r=.002, at=(0, .036, -.11 + k * .037)) for k in range(7)]; m.box(a - .04, .003, .26, K['dark'], at=(0, .0325, 0))
def lights(m, d, at, l=1.12, w=.28, red=True):
    """at: [x, z] or [x, z, height of the glass above the floor]; without it they hang under the beams"""
    for q in at:
        x, z = q[:2]; h = q[2] if len(q) > 2 else (d.top - d.y - .33 if d.top is not None else 2.075)
        with m.push((x, d.y + h, z)): light(m, l, w, red=red)
def lanterns(m, d, at):
    for x, h, z, turn in at:
        with m.push((x, d.y + h, z), ('y', turn)): lantern(m)
def air(m, x, y, z):
    """A manifold of the emergency breathing air, with its quick couplings below"""
    m.box(.07, .06, .30, K['red'], r=.008, at=(x, y, z)); [m.turned([[0, -.05], [.014, -.05], [.017, -.03], [.012, -.028], [.012, .0]], K['brass'], 'steel', 10, at=(x, y - .03, z - .11 + j * .073)) for j in range(4)]; m.word('AIR', .03, at=(x, y, z + .1512), ink=0xffffff); [m.hold((x, y + .03, z + q), (0, 1, 0), .9, .007, K['trim']) for q in (-.1, .1)]
def hull_boxes(m, d, zs, s, h=1.5, seed=4, names=(), skip=()):
    """Junction boxes, starters and gauges on the hull's side between the frames"""
    rnd = np.random.default_rng(seed)
    for k, z in enumerate(zs):
        if k in skip: continue
        w, hh, dd = rnd.uniform(.34, .6), rnd.uniform(.3, .55), rnd.uniform(.12, .2); p, t = side(d, h + rnd.uniform(-.1, .1), z, s, .0)
        with m.push(p, t): cabinet(m, w, hh, dd, [PALE, 0x9aa39c, 0x767e80, K['cream']][int(rnd.integers(4))], names[k % len(names)] if names else None, door=rnd.random() > .3); [m.box(.03, .03, .22, K['trim'], 'steel', r=.002, at=(a * (w / 2 - .05), b * (hh / 2 - .06), -.108)) for a in (-1, 1) for b in (-1, 1)] # it stands off the plate on four feet
        y0 = p[1] - hh / 2; yy = np.append(np.arange(y0 - .42, d.y + .1, -.35), d.y + .04)
        for q in (-w * .25, 0, w * .2): # its cables run down on the plate, behind what runs along the frames, until the skirting hides them
            r = .011; zq = z + s * q; G = lambda y, o: s * (float(d.half(y, zq, .137 + o + r))); inn = p[0] - s * dd / 2; m.pipe([[inn, y0, zq], [inn, y0 - .10, zq], *[[G(y, .004), y, zq] for y in yy]], r, K['cable'], 'rubber', 6, bend=.07); m.turned([[.019, -.022], [.019, .0]], K['dark'], 'plastic', 8, at=(inn, y0, zq))
            for y in yy[:-1:2]: m.box(.05, .018, .03, K['trim'], 'steel', r=.002, at=(G(y - .03, .004), y - .03, zq))
def cluster(m, n=3, seed=1):
    """Small valves on a header with a dial: what hangs between the frames nearly everywhere aboard. Zero on the frames' inner face, +z looks into the room"""
    rnd = np.random.default_rng(seed); L = .17 * n + .12; col = [PALE, K['brass'], K['steel']][int(rnd.integers(3))]; surf = 'paint' if col == PALE else 'steel'; r = .019
    m.box(L + .06, .035, .012, K['trim'], 'steel', r=.002, at=(0, -.15, .0)); m.box(L + .06, .035, .012, K['trim'], 'steel', r=.002, at=(0, .15, .0)); [m.box(.03, .03, .24, K['trim'], 'steel', r=.002, at=(x, y, -.122)) for x in (-L / 2 + .02, L / 2 - .02) for y in (-.15, .15)]
    m.pipe([[-L / 2 - .05, .10, -.38], [-L / 2 - .05, .10, .055], [L / 2, .10, .055]], r, col, surf, 10, bend=.05); m.turned([[0, 0], [r * 1.5, 0], [r * 1.5, .03], [0, .03]], col, surf, 10, at=(L / 2, .085, .055))
    for k in range(n):
        x = -L / 2 + .09 + k * .17; m.pipe([[x, .10, .055], [x, -.15, .055], [x, -.32, .055], [x, -.36, -.38]], r * .8, col, surf, 9, bend=.05); m.soft(r * 2.6, r * 3.2, r * 2.6, col, surf, 2.6, 6, at=(x, -.03, .055))
        with m.push((x, -.03, .125), ('x', np.pi / 2)): wheel(m, .042, [K['red'], K['green'], K['blue'], K['red']][int(rnd.integers(4))]); m.rod(.006, .06, K['steel'], n=6, at=(0, -.055, 0))
        for y in (-.15,): m.box(.05, .03, .02, K['trim'], 'steel', r=.002, at=(x, y, .045))
        m.box(.075, .035, .002, [K['paper'], K['yellow'], 0xb8b2a4][int(rnd.integers(3))], 'plastic', r=.0006, at=(x, -.235, .055 + r + .0015)); m.word(f'{"ABHW"[int(rnd.integers(4))]}V-{int(rnd.integers(10, 99))}', .016, at=(x, -.235, .055 + r + .0028), ink=0x15181a)
    with m.push((L / 2 - .02, .22, .055)): m.pipe([[0, -.12, 0], [0, -.03, 0]], .007, K['steel'], 'steel', 7); gauge(m, .05, turn=float(rnd.uniform(.3, .8)), name='BAR')
def flank(m, d, s, runs, z0=None, z1=None, clusters=(), at=2.0, seed=5):
    """What runs along the boat's side on the frames: runs: [height above the floor, cables beside one another, or (radius, colour) of a pipe]. The ends go into the side.
    clusters: z where valves hang between two frames, at the height `at`"""
    za, zb = (z0 if z0 is not None else d.z0 + .5), (z1 if z1 is not None else d.z1 - .5); rnd = np.random.default_rng(seed + (s > 0)); zz = [za] + [z for z in d.frames if za + .3 < z < zb - .3] + [zb]
    def line(h, r, col, surf, n, slack=0.): # from frame to frame, a little slack between them
        X = lambda z, more=0.: s * (float(d.half(d.y + h, z, .2835 + r + .014)) + more); pts = [[X(za, .40), d.y + h, za]]
        for i, z in enumerate(zz): pts.append([X(z), d.y + h + float(rnd.normal(0, slack)), z]); slack and i < len(zz) - 1 and pts.append([X((z + zz[i + 1]) / 2), d.y + h - slack * 3, (z + zz[i + 1]) / 2])
        pts.append([X(zb, .40), d.y + h, zb]); m.pipe(pts, r, col, surf, n, bend=.05, step=.9 if slack else .4)
    for h, w in runs:
        if isinstance(w, tuple): line(h, w[0], w[1], 'steel' if w[1] in (K['steel'], K['brass']) else 'paint', 12 if w[0] > .025 else 8); lo = hi = w[0] + .006; out = w[0] * 2 + .016
        else:
            for k in range(w): line(h - k * .027, float(rnd.uniform(.009, .0125)), [0x3a3e41, 0x2c2f32, 0x4a5053, 0x7b8385, 0x6b2f27, 0x35506a][int(rnd.integers(6))], 'rubber', 6, .002)
            lo, hi, out = (w - 1) * .027 + .016, .018, .04
        for z in zz[1:-1]:
            c, turn = side(d, h, z, s, 0)
            with m.push(c, turn): x0 = -.0165; m.box(.045, .012, out + .0, K['trim'], 'steel', r=.002, at=(0, hi + .004, out / 2 + x0)); m.box(.045, .012, out, K['trim'], 'steel', r=.002, at=(0, -lo - .004, out / 2 + x0)); m.box(.045, lo + hi + .02, .006, K['trim'], 'steel', r=.002, at=(0, (hi - lo) / 2, out + x0))
    for i, z in enumerate(clusters):
        c, turn = side(d, at, z, s, 0)
        with m.push(c, turn): cluster(m, 2 + (i + (s > 0)) % 3, seed * 7 + i * 3 + (s > 0))
