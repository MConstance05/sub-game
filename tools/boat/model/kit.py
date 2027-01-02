# Shapes for the inside and outside of submarines, made with numpy alone: bevelled boxes, turned parts, pipes along a path, profiles, lettering. Everything carries a colour, a
# surface (a layer of the shared picture, surfaces.py) and a mapping in metres, so that a whole room is one mesh with one material. Metres of the boat: x starboard, y up, z aft.
import numpy as np

SURFACES = ['paint', 'steel', 'plastic', 'vinyl', 'floor', 'lagging', 'rubber', 'gloss', 'grille', 'cloth', 'wood', 'tread', 'polished', 'sheet', 'epoxy', 'grit', 'studs', 'quarry', 'plate']
SRGB = lambda h: np.array([((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255])
rot = lambda ax, a: {'x': np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]), 'y': np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]), 'z': np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])}[ax]
unit = lambda v: v / np.maximum(1e-12, np.linalg.norm(v, axis=-1, keepdims=True))

class Mesh:
    """Triangles with everything a point needs. `cell`: large faces are cut into squares of about this size, because the light is stored in the points."""
    def __init__(self, cell=0.14): self.P, self.N, self.U, self.C, self.L, self.F, self.n, self.cell, self.M, self.T, self.stack = [], [], [], [], [], [], 0, cell, np.eye(3), np.zeros(3), []
    # ---- where the next parts go
    def push(self, at=(0, 0, 0), *turns, scale=1.0):
        self.stack.append((self.M, self.T)); R = np.eye(3)
        for ax, a in turns: R = R @ rot(ax, a)
        self.T = self.M @ np.asarray(at, float) + self.T; self.M = self.M @ R * scale; return self
    def pop(self): self.M, self.T = self.stack.pop(); return self
    def __enter__(self): return self
    def __exit__(self, *a): self.pop()
    def add(self, P, N, U, F, col, surf):
        P = np.asarray(P, float).reshape(-1, 3); N = np.asarray(N, float).reshape(-1, 3); F = np.asarray(F, int).reshape(-1, 3); c = SRGB(col) if isinstance(col, (int, np.integer)) else np.asarray(col, float)
        if np.linalg.det(self.M) < 0: F = F[:, ::-1]
        self.P.append(P @ self.M.T + self.T); self.N.append(unit(N @ np.linalg.inv(self.M))); self.U.append(np.asarray(U, float).reshape(-1, 2)); self.C.append(np.broadcast_to(c, P.shape).copy()); self.L.append(np.full(len(P), SURFACES.index(surf))); self.F.append(F + self.n); self.n += len(P)
    def merge(self, o, at=(0, 0, 0), *turns):
        with self.push(at, *turns):
            for P, N, U, C, L in zip(o.P, o.N, o.U, o.C, o.L): self.P.append(P @ self.M.T + self.T); self.N.append(unit(N @ np.linalg.inv(self.M))); self.U.append(U); self.C.append(C); self.L.append(L)
            self.F.extend([f + self.n for f in o.F]); self.n += o.n
    def arrays(self): return tuple(np.concatenate(a) for a in (self.P, self.N, self.U, self.C, self.L, self.F))
    # ---- shapes
    def grid(self, o, u, v, col, surf='paint', nu=None, nv=None, hole=None, off=(0, 0)):
        """A flat sheet from corner o along u and v; its front is u x v. hole(x, y): leave out the squares whose middle is in it"""
        o, u, v = (np.asarray(q, float) for q in (o, u, v)); lu, lv = np.linalg.norm(u), np.linalg.norm(v); nu = nu or max(1, int(np.ceil(lu / self.cell))); nv = nv or max(1, int(np.ceil(lv / self.cell)))
        a, b = np.meshgrid(np.linspace(0, 1, nu + 1), np.linspace(0, 1, nv + 1)); P = o + a[..., None] * u + b[..., None] * v; i = np.arange((nu + 1) * (nv + 1)).reshape(nv + 1, nu + 1); q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
        if hole is not None: m = P.reshape(-1, 3)[q].mean(1); q = q[[not hole(p) for p in m]]
        self.add(P, np.broadcast_to(unit(np.cross(u, v)), (P.size // 3, 3)), np.stack([a * lu + off[0], b * lv + off[1]], -1), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), col, surf)
    def box(self, w, h, l, col, surf='paint', r=0.006, at=(0, 0, 0), skip='', off=None):
        """A box round `at` with softened edges: flat sides keep their direction, the narrow edge between blends them. skip: sides nobody sees, of 'xXyYzZ' (small: the lower end)"""
        r = min(r, w * 0.45, h * 0.45, l * 0.45); s = np.array([w, h, l]) / 2; at = np.asarray(at, float); off = off or (float(at[0] + at[2]) * 1.7, float(at[1] + at[2]) * 1.3); corner = {}; P, N, U, F = [], [], [], []; n = 0
        for ax in range(3):
            for sg in (-1, 1):
                a, b = [(1, 2), (2, 0), (0, 1)][ax]; name = 'xyz'[ax] if sg < 0 else 'XYZ'[ax]; la, lb = s[a] - r, s[b] - r; na, nb = max(1, int(np.ceil(2 * la / self.cell))), max(1, int(np.ceil(2 * lb / self.cell)))
                A, B = np.meshgrid(np.linspace(-la, la, na + 1), np.linspace(-lb, lb, nb + 1)); p = np.zeros(A.shape + (3,)); p[..., a], p[..., b], p[..., ax] = A, B, sg * s[ax]; d = np.zeros(3); d[ax] = sg; i = np.arange(A.size).reshape(A.shape) + n
                if name not in skip:
                    q = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); q = q if sg > 0 else q[:, ::-1]; F += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
                P.append(p.reshape(-1, 3)); N.append(np.broadcast_to(d, (A.size, 3))); uv = np.stack([A, B], -1) if ax != 0 else np.stack([B, A], -1); U.append(uv.reshape(-1, 2) + off)
                for x, y, k in ((-1, -1, i[0, 0]), (1, -1, i[0, -1]), (1, 1, i[-1, -1]), (-1, 1, i[-1, 0])): key = [0, 0, 0]; key[ax], key[a], key[b] = sg, x, y; corner[(ax, *key)] = k
                n += A.size
        if r > 0.0005:
            C = np.concatenate(P); T = []
            for ax in range(3):
                a, b = [(1, 2), (2, 0), (0, 1)][ax]
                for x in (-1, 1):
                    for y in (-1, 1):
                        k = lambda f, e: corner[(f, *[e if j == ax else (x if j == a else y) for j in range(3)])]; q = [k(b, -1), k(b, 1)]
                        if r > .0035 and 2 * s[ax] > .12: # a long edge carries the pattern of the side it starts from on round the corner, instead of squeezing what lies between two sides into it
                            u = np.concatenate(U)[[k(a, -1), k(a, 1)]]; first = (1, 2, 0)[a]; u[:, (0 if first == b else 1) ^ (a == 0)] += y * r * 1.41; P.append(C[q]); N.append(np.concatenate(N)[q]); U.append(u); q = [n, n + 1]; n += 2
                        T += [[k(a, -1), k(a, 1), q[1]], [k(a, -1), q[1], q[0]]]
            for x in (-1, 1):
                for y in (-1, 1):
                    for z in (-1, 1): T.append([corner[(f, x, y, z)] for f in range(3)])
            C = np.concatenate(P); T = np.array(T); nn = np.cross(C[T[:, 1]] - C[T[:, 0]], C[T[:, 2]] - C[T[:, 0]]); mid = np.concatenate(N)[T].sum(1); T[(nn * mid).sum(1) < 0] = T[(nn * mid).sum(1) < 0][:, ::-1]; F.append(T)
        self.add(np.concatenate(P) + at, np.concatenate(N), np.concatenate(U), np.concatenate(F), col, surf)
    def soft(self, w, h, l, col, surf='vinyl', power=5, n=7, at=(0, 0, 0), puff=0.0):
        """A cushion: between a box and an ellipsoid"""
        th, ph = np.meshgrid(np.linspace(0, 2 * np.pi, n * 4 + 1), np.linspace(-np.pi / 2, np.pi / 2, n * 2 + 1)); d = np.stack([np.cos(ph) * np.cos(th), np.sin(ph), np.cos(ph) * np.sin(th)], -1); k = (np.abs(d) ** power).sum(-1) ** (-1 / power); p = d * k[..., None] * np.array([w, h, l]) / 2; g = np.sign(d) * np.abs(d * k[..., None]) ** (power - 1) / np.array([w, h, l])
        i = np.arange(th.size).reshape(th.shape); q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); e = unit(g) ** 2; low = h / 2 - p[..., 1]; self.add(p + np.asarray(at), unit(g), np.stack([p[..., 0] + np.sign(p[..., 0]) * low * e[..., 0], p[..., 2] + np.sign(p[..., 2]) * low * e[..., 2]], -1), np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]), col, surf)
    def turned(self, prof, col, surf='steel', n=20, at=(0, 0, 0), sharp=35, arc=(0, 2 * np.pi)):
        """A turned part: (radius, height) from below to above, about y. Edges sharper than `sharp` degrees stay edges"""
        pr = np.asarray(prof, float); d = np.diff(pr, axis=0); keep = np.linalg.norm(d, axis=1) > 1e-6; d = unit(d); nrm = np.stack([d[:, 1], -d[:, 0]], -1); rows = []
        for j in range(len(d)):
            if not keep[j]: continue
            a, b = nrm[j], nrm[j]
            if j > 0 and np.dot(nrm[j - 1], nrm[j]) > np.cos(np.radians(sharp)): a = unit(nrm[j - 1] + nrm[j])
            if j < len(d) - 1 and np.dot(nrm[j + 1], nrm[j]) > np.cos(np.radians(sharp)): b = unit(nrm[j + 1] + nrm[j])
            m = max(1, int(np.ceil(np.linalg.norm(pr[j + 1] - pr[j]) / self.cell))); t = np.linspace(0, 1, m + 1)[:, None]; rows.append((pr[j] + (pr[j + 1] - pr[j]) * t, unit(a + (b - a) * t)))
        th = np.linspace(arc[0], arc[1], n + 1); s = 0
        for p, q in rows:
            m = len(p); P = np.stack([np.outer(p[:, 0], np.cos(th)), np.repeat(p[:, 1:2], n + 1, 1), np.outer(p[:, 0], np.sin(th))], -1); Q = np.stack([np.outer(q[:, 0], np.cos(th)), np.repeat(q[:, 1:2], n + 1, 1), np.outer(q[:, 0], np.sin(th))], -1); i = np.arange(m * (n + 1)).reshape(m, n + 1)
            k = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4); ln = np.linalg.norm(p - p[0], axis=1); U = np.stack([np.repeat((th * max(0.01, p[:, 0].mean()))[None], m, 0), np.repeat((s + ln)[:, None], n + 1, 1)], -1); s += ln[-1]; self.add(P + np.asarray(at), Q, U, np.concatenate([k[:, [0, 1, 2]], k[:, [0, 2, 3]]]), col, surf)
    def rod(self, r, h, col, surf='steel', n=16, at=(0, 0, 0), bevel=0.0): self.turned([[0, 0], [r - bevel, 0], [r, bevel], [r, h - bevel], [r - bevel, h], [0, h]] if bevel else [[0, 0], [r, 0], [r, h], [0, h]], col, surf, n, at)
    def pipe(self, path, r, col, surf='paint', n=10, bend=None, step=None, caps=True, closed=False):
        """A round bar along points. bend: radius of its corners; none: straight pieces with sharp corners made soft"""
        p = np.asarray(path, float)
        if bend: p = fillet(p, bend, closed)
        if closed and np.linalg.norm(p[0] - p[-1]) > 1e-6: p = np.concatenate([p, p[:1]]) # a ring is closed whether or not its first point was given twice
        s = step or max(0.12, self.cell); q = [p[0]]
        for a, b in zip(p[:-1], p[1:]): m = max(1, int(np.ceil(np.linalg.norm(b - a) / s))); q += [a + (b - a) * (k + 1) / m for k in range(m)]
        p = np.array(q); t = unit(np.gradient(p, axis=0)) if len(p) > 2 else np.repeat(unit(p[1:] - p[:1]), 2, 0)
        if closed: t[0] = t[-1] = unit((p[1] - p[0]) + (p[-1] - p[-2]))
        up = np.array([0, 1, 0.0]) if abs(t[0][1]) < 0.9 else np.array([1, 0, 0.0]); e = unit(np.cross(t[0], up)); E = []
        for k in range(len(p)): e = unit(e - t[k] * np.dot(e, t[k])); E.append(e)
        E = np.array(E); B = np.cross(t, E); th = np.linspace(0, 2 * np.pi, n + 1); d = E[:, None] * np.cos(th)[None, :, None] + B[:, None] * np.sin(th)[None, :, None]; rr = np.broadcast_to(np.asarray(r, float), len(p)); P = p[:, None] + d * rr[:, None, None]; ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        i = np.arange(len(p) * (n + 1)).reshape(len(p), n + 1); k = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4); self.add(P, d, np.stack([np.repeat((th * rr.mean())[None], len(p), 0), np.repeat(ln[:, None], n + 1, 1)], -1), np.concatenate([k[:, [0, 1, 2]], k[:, [0, 2, 3]]]), col, surf)
        if caps and not closed:
            for j, sg in ((0, -1), (-1, 1)): c = P[j][:-1]; f = [[0, a, a + 1] for a in range(1, n - 1)]; f = np.array(f); self.add(c, np.repeat((t[j] * sg)[None], n, 0), c[:, :2] - p[j][:2], f if sg > 0 else f[:, ::-1], col, surf)
    def sweep(self, prof, path, col, surf='paint', closed=True, sharp=35, up=(0, 1, 0), radial=None, caps=False):
        """A profile (a, b) along a path: a to the side, b up. radial: the centre line b points to, for hoops round the boat"""
        p = np.asarray(path, float); t = unit(np.gradient(p, axis=0)); u = unit(np.asarray(radial, float) * 1.0 - p) if radial is not None else np.broadcast_to(np.asarray(up, float), p.shape)
        if radial is not None: u = u - t * (u * t).sum(-1, keepdims=True); u = unit(u)
        s = unit(np.cross(t, u)); u = np.cross(s, t); pr = np.asarray(prof, float); m = len(pr); segs = range(m if closed else m - 1); ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        for j in segs:
            a, b = pr[j], pr[(j + 1) % m]; d = unit(b - a); nn = np.array([d[1], -d[0]]); P = np.stack([p + s * a[0] + u * a[1], p + s * b[0] + u * b[1]], 1); N = np.repeat((s * nn[0] + u * nn[1])[:, None], 2, 1); i = np.arange(len(p) * 2).reshape(-1, 2); q = np.stack([i[:-1, 0], i[1:, 0], i[1:, 1], i[:-1, 1]], -1)
            f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); c = np.cross(P.reshape(-1, 3)[f[0, 1]] - P.reshape(-1, 3)[f[0, 0]], P.reshape(-1, 3)[f[0, 2]] - P.reshape(-1, 3)[f[0, 0]]); f = f if np.dot(c, N[0, 0]) > 0 else f[:, ::-1]; w = np.linalg.norm(b - a); self.add(P, N, np.stack([np.repeat(ln[:, None], 2, 1), np.repeat(np.array([[0, w]]), len(p), 0)], -1), f, col, surf)
    def plate(self, outline, thick, col, surf='paint', plane='xy', at=(0, 0, 0), sharp=30):
        """A flat piece with any outline (counterclockwise), thick towards the third axis"""
        o = np.asarray(outline, float); x_, y_ = o[:, 0], o[:, 1]; o = o[::-1] if (x_ * np.roll(y_, -1) - np.roll(x_, -1) * y_).sum() < 0 else o; ax = {'xy': (0, 1, 2), 'zy': (2, 1, 0), 'xz': (0, 2, 1)}[plane]; f = np.array(ears(o)); at = np.asarray(at, float)
        def put(q, h): p = np.zeros((len(q), 3)); p[:, ax[0]], p[:, ax[1]], p[:, ax[2]] = q[:, 0], q[:, 1], h; return p + at
        flip = plane != 'xy'
        for h, sg in ((0, -1), (thick, 1)): n = np.zeros(3); n[ax[2]] = sg; g = f if (sg > 0) != flip else f[:, ::-1]; self.add(put(o, h), np.repeat(n[None], len(o), 0), o, g, col, surf)
        m = len(o); d = unit(np.roll(o, -1, 0) - o); nn = np.stack([d[:, 1], -d[:, 0]], -1)
        for j in range(m):
            k = (j + 1) % m; a, b = nn[j], nn[j]
            if np.dot(nn[j - 1], nn[j]) > np.cos(np.radians(sharp)): a = unit(nn[j - 1] + nn[j])
            if np.dot(nn[k], nn[j]) > np.cos(np.radians(sharp)): b = unit(nn[k] + nn[j])
            q = o[[j, k]]; P = np.concatenate([put(q, 0), put(q, thick)]); N = np.zeros((4, 3)); N[[0, 2]] = put(a[None], 0) - at; N[[1, 3]] = put(b[None], 0) - at; F = np.array([[0, 1, 3], [0, 3, 2]]); self.add(P, N, o[[j, k, j, k]] + np.array([[0, 0], [0, 0], [1, 1], [1, 1]]) * nn[j] * thick, F if not flip else F[:, ::-1], col, surf)

def ears(o):
    idx, out = list(range(len(o))), []; cross = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); area = sum(o[i - 1][0] * o[i][1] - o[i][0] * o[i - 1][1] for i in range(len(o)))
    if area < 0: idx.reverse()
    while len(idx) > 3:
        for k in range(len(idx)):
            a, b, c = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            if cross(o[a], o[b], o[c]) <= 1e-12: continue
            if any(cross(o[a], o[b], o[p]) >= 0 and cross(o[b], o[c], o[p]) >= 0 and cross(o[c], o[a], o[p]) >= 0 for p in idx if p not in (a, b, c)): continue
            out.append([a, b, c]); idx.pop(k); break
        else: idx.pop()
    out.append(idx[:3]); return out if area > 0 else out
def fillet(p, r, closed=False, n=5):
    out = [p[0]]
    for a, b, c in zip(p[:-2], p[1:-1], p[2:]):
        u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); u, v = u / lu, v / lv; ang = np.arccos(np.clip(np.dot(u, v), -1, 1))
        if ang > 3.1: out.append(b); continue
        d = min(r / np.tan(ang / 2), lu * 0.49, lv * 0.49); s, e = b + u * d, b + v * d; out += [(1 - t) ** 2 * s + 2 * t * (1 - t) * (b * 0.75 + (s + e) * 0.125) + t * t * e for t in np.linspace(0, 1, n + 1)]
    return np.array(out + [p[-1]])
def rounded(w, h, r, n=6):
    """Outline of a rectangle with round corners, counterclockwise round 0"""
    c = [(w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)]; return np.array([[x + r * np.cos(np.radians(a + 90 * k / n)), y + r * np.sin(np.radians(a + 90 * k / n))] for x, y, a in c for k in range(n + 1)])
