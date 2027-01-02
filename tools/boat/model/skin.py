# Curved surfaces with holes that fit: a surface is a rule (u, v) -> place, cut into a grid; anything cut out of it (a hatch, a slot, a numeral) is an outline in (u, v), and what
# lies in the hole is made from the same rule, so that a lid closes flush with a real gap round it and its light runs on without a step.
import numpy as np, mapbox_earcut as ear
from shapely.geometry import Polygon, box as rect, MultiPolygon, LinearRing
from shapely.ops import unary_union
from shapely.prepared import prep
unit = lambda v: v / np.maximum(1e-12, np.linalg.norm(v, axis=-1, keepdims=True))

class Surface:
    """at(u, v) -> points (n, 3); side: +1 or -1, so that the normal points outwards"""
    def __init__(self, at, us, vs, side=1, e=2e-3): self.at, self.us, self.vs, self.side, self.e = at, np.asarray(us, float), np.asarray(vs, float), side, e
    def normal(self, u, v): e = self.e; return unit(np.cross(self.at(u + e, v) - self.at(u - e, v), self.at(u, v + e) - self.at(u, v - e))) * self.side
    def full(self): return rect(self.us[0], self.vs[0], self.us[-1], self.vs[-1])

def polys(g): return [] if g.is_empty else [g] if g.geom_type == 'Polygon' else [q for p in getattr(g, 'geoms', []) for q in polys(p)] if g.geom_type != 'LineString' else []
def flat(p): # triangles of a polygon with holes
    rings = [np.asarray(p.exterior.coords)[:-1]] + [np.asarray(q.coords)[:-1] for q in p.interiors]; v = np.concatenate(rings); t = ear.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype(np.uint32)); return v, np.asarray(t, int).reshape(-1, 3)
def cells(s, shape): # (points in u v, triangles) of the grid inside `shape`
    a, b, c, d = shape.bounds; us, vs = s.us[(s.us > a - 1e-9) & (s.us < c + 1e-9)], s.vs[(s.vs > b - 1e-9) & (s.vs < d + 1e-9)]; us = np.unique(np.concatenate([[a], us, [c]])); vs = np.unique(np.concatenate([[b], vs, [d]])); us = us[np.concatenate([[True], np.diff(us) > 1e-7])]; vs = vs[np.concatenate([[True], np.diff(vs) > 1e-7])]
    ready, edge = prep(shape), prep(shape.boundary); P, T, n, whole = [], [], 0, {}
    for i in range(len(us) - 1):
        col = rect(us[i], vs[0], us[i + 1], vs[-1]); touched = edge.intersects(col)
        for j in range(len(vs) - 1):
            q = rect(us[i], vs[j], us[i + 1], vs[j + 1])
            if touched and edge.intersects(q):
                for p in polys(shape.intersection(q)):
                    if p.area < 1e-9: continue
                    v, t = flat(p); P.append(v); T.append(t + n); n += len(v)
            elif ready.contains(q.centroid): P.append(np.array([[us[i], vs[j]], [us[i + 1], vs[j]], [us[i + 1], vs[j + 1]], [us[i], vs[j + 1]]])); T.append(np.array([[0, 1, 2], [0, 2, 3]]) + n); n += 4
    return (np.concatenate(P), np.concatenate(T)) if P else (np.zeros((0, 2)), np.zeros((0, 3), int))

class Boat:
    """Collects triangles in named parts. ink: [r, g, b (linear), roughness, metal, pattern, extra], see PAINT in src/view/hull.js"""
    def __init__(self): self.parts, self.meta, self.now = {}, {}, None; self.M, self.T = np.eye(3), np.zeros(3)
    def part(self, name, **meta): self.now = name; self.parts.setdefault(name, []); (self.meta.setdefault(name, {})).update(meta); return self
    def add(self, P, N, F, ink):
        P = np.asarray(P, float).reshape(-1, 3); N = np.asarray(N, float).reshape(-1, 3); F = np.asarray(F, int).reshape(-1, 3)
        if not len(F): return
        g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); ok = np.linalg.norm(g, axis=1) > 1e-11; F, g = F[ok], g[ok]; turn = (g * N[F].mean(1)).sum(1) < 0; F = np.where(turn[:, None], F[:, ::-1], F); self.parts[self.now].append((P, N, F, np.broadcast_to(np.asarray(ink, float), (len(P), 7))))
    def sheet(self, s, shape, ink, lift=0.0, back=False):
        for p in polys(shape):
            v, t = cells(s, p)
            if len(t): n = s.normal(v[:, 0], v[:, 1]); self.add(s.at(v[:, 0], v[:, 1]) + n * lift, -n if back else n, t, ink)
    def inlay(self, s, shape, marks, seam=None):
        """Marks (outline, ink) let into a sheet, flush; where two meet the later one gives way. What comes back is what is left of the sheet. seam: an outline along which the sheet itself is divided"""
        for q, ink in marks:
            q = q.intersection(shape); shape = shape.difference(q)
            for w in ([q] if seam is None else [q.intersection(seam), q.difference(seam)]): self.sheet(s, w, ink)
        return shape
    def wall(self, s, shape, top, down, ink, inward=False, step=0.12, holes=True):
        """What stands on an outline, from height `top` to `down` along the normal. inward: it is the wall of a hole"""
        for p in polys(shape):
            for r in [p.exterior] + (list(p.interiors) if holes else []):
                r = LinearRing(r.coords).segmentize(step); c = np.asarray(r.coords); d = unit(np.diff(c, axis=0)); keep = np.linalg.norm(np.diff(c, axis=0), axis=1) > 1e-9; ccw = 1 if LinearRing(c).is_ccw else -1; ccw = ccw * (1 if r is not None else 1); ext = r.coords[0] == p.exterior.coords[0] or p.exterior.covers(r) if p.interiors else True
                a, b = c[:-1][keep], c[1:][keep]; d = d[keep]; A, B = s.at(a[:, 0], a[:, 1]), s.at(b[:, 0], b[:, 1]); na, nb = s.normal(a[:, 0], a[:, 1]), s.normal(b[:, 0], b[:, 1]); prev = np.roll(np.arange(len(d)), 1); nxt = np.roll(np.arange(len(d)), -1)
                out = unit(np.cross(B - A, na)); probe = (a + b) / 2; mid = s.at(*(probe + np.stack([d[:, 1], -d[:, 0]], -1) * ccw * 1e-3).T) - s.at(*probe.T); out *= np.sign((out * mid).sum(1, keepdims=True)) * (-1 if inward else 1)
                sa, sb = (out * out[prev]).sum(1) > .85, (out * out[nxt]).sum(1) > .85; oa = np.where(sa[:, None], unit(out + out[prev]), out); ob = np.where(sb[:, None], unit(out + out[nxt]), out); m = len(a); P = np.concatenate([A + na * top, B + nb * top, B + nb * down, A + na * down]); i = np.arange(m); self.add(P, np.concatenate([oa, ob, ob, oa]), np.concatenate([np.stack([i, i + m, i + 2 * m], -1), np.stack([i, i + 2 * m, i + 3 * m], -1)]), ink)
    def lid(self, s, shape, ink, thick=0.09, lift=0.0, under=None, edge=None, marks=(), seal=None):
        """A door that fills an outline: upper side, edge and lower side"""
        self.sheet(s, self.inlay(s, shape, marks) if marks else shape, ink, lift); self.wall(s, shape, lift, lift - thick, edge if edge is not None else ink); low = under if under is not None else ink; self.sheet(s, shape.difference(seal[0]) if seal else shape, low, lift - thick, back=True)
        if seal: self.sheet(s, seal[0], seal[1], lift - thick, back=True)
    # ---- shapes that stand by themselves
    def grid(self, P, ink, side=1, wrap=(False, False)): # rows of points; soft normals from the neighbours
        P = np.asarray(P, float); h, w = P.shape[:2]; du = np.roll(P, -1, 1) - np.roll(P, 1, 1); dv = np.roll(P, -1, 0) - np.roll(P, 1, 0)
        if not wrap[0]: du[:, 0], du[:, -1] = P[:, 1] - P[:, 0], P[:, -1] - P[:, -2]
        if not wrap[1]: dv[0], dv[-1] = P[1] - P[0], P[-1] - P[-2]
        N = unit(np.cross(du, dv)) * side; N *= -1 if ((P - P.mean(1, keepdims=True)) * N).sum() < 0 else 1; i = np.arange(h * w).reshape(h, w); a = i if not wrap[0] else np.concatenate([i, i[:, :1]], 1); a = a if not wrap[1] else np.concatenate([a, a[:1]], 0); F = np.concatenate([np.stack([a[:-1, :-1], a[:-1, 1:], a[1:, 1:]], -1).reshape(-1, 3), np.stack([a[:-1, :-1], a[1:, 1:], a[1:, :-1]], -1).reshape(-1, 3)]); self.add(P, N, F, ink)
    def lathe(self, prof, ink, o=(0, 0, 0), axis='z', n=48, sharp=35, arc=None):
        """prof: (radius, along) in order, either way round"""
        th = np.linspace(0, 2 * np.pi, n + 1) if arc is None else np.linspace(*arc, n + 1); pr = np.asarray(prof, float); d = unit(np.diff(pr, axis=0)); nn = np.stack([d[:, 1], -d[:, 0]], -1); a, c = pr[:-1], pr[1:]; mid = (a + c) / 2; w = np.linalg.norm(c - a, axis=1) * mid[:, 0]; nn *= -1 if (((mid - [0, pr[:, 1].mean()]) * nn).sum(1) * w).sum() < 0 else 1
        for j in range(len(d)):
            a = unit(nn[j - 1] + nn[j]) if j and nn[j - 1] @ nn[j] > np.cos(np.radians(sharp)) else nn[j]; b = unit(nn[j + 1] + nn[j]) if j < len(d) - 1 and nn[j + 1] @ nn[j] > np.cos(np.radians(sharp)) else nn[j]; R = np.array([pr[j], pr[j + 1]]); Q = np.array([a, b]); put = lambda q: {'z': lambda c, s, k: np.stack([c, s, k], -1), 'y': lambda c, s, k: np.stack([c, k, s], -1), 'x': lambda c, s, k: np.stack([k, c, s], -1)}[axis](q[:, :1] * np.cos(th), q[:, :1] * np.sin(th), np.repeat(q[:, 1:], n + 1, 1))
            P, N = put(R), put(Q); i = np.arange(2 * (n + 1)).reshape(2, -1); self.add(P + np.asarray(o), N, np.concatenate([np.stack([i[0, :-1], i[0, 1:], i[1, 1:]], -1), np.stack([i[0, :-1], i[1, 1:], i[1, :-1]], -1)]), ink)
    def mesh(self, m, ink=None): # a kit.Mesh: its colours become paint; steel becomes metal
        P, N, U, C, L, F = m.arrays(); lin = C ** 2.2; k = np.concatenate([lin, np.full((len(P), 1), .55), np.zeros((len(P), 3))], 1); k[L == 1, 3:5] = [.38, .85]; k[L == 12, 3:5] = [.20, .92]; k[L == 7, 3] = .14; k[L == 6, 3] = .75; self.add(P, N, F, k if ink is None else ink)
