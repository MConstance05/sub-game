# Looks for faults in the shape of finished rooms before anybody sees them: built in memory (no light, a few seconds a room), then searched with rays from where people can stand.
#   python3 tools/boat/model/faults.py <boat.json> [zone ...] [--only gaps,flicker,loose,ends,turned,stretched,seams] [--top 15] [--json file]        no zone: all of them
# gaps       sight lines that leave the room beside its doors and ladder openings, or look through the back of a surface (the game doesn't draw backs)
# flicker    two surfaces that look the same way within 0.6 mm of each other, both seen: which one is in front changes as one walks (places are kept in steps of up to 0.3 mm)
# loose      pieces more than 12 mm from anything that reaches the walls or the floor
# ends       pipes and cables that stop in the air
# turned     normals that point into the thing       stretched: pictures of a surface drawn out more than three times one way
# seams      a point of one surface lies on the middle of its neighbour's edge: rounded differently, single bright or dark pixels flash along the line
# Each line: how bad (share of what is seen, or cm2), where (x y z in metres of the boat), the piece of the description, and who drew it (function:line, from the room inwards).
import sys, os, json, time, traceback, multiprocessing as mp, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit, build_room
from kit import Mesh, SURFACES, unit
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
HERE = os.path.dirname(os.path.abspath(__file__)); BAND, NEAR = .0006, .012; PLAIN = {'gloss', 'polished', 'plastic'}
CHECKS = ['gaps', 'flicker', 'loose', 'ends', 'turned', 'stretched', 'seams']

# ---- every piece remembers who drew it
def watch():
    add, pipe = Mesh.add, Mesh.pipe
    def who():
        f = sys._getframe(2); out = []
        while f: 
            c = f.f_code
            if c.co_filename.startswith(HERE) and not c.co_filename.endswith(('faults.py', 'kit.py', 'build_room.py')) and c.co_name not in ('add',) : out.append(f'{os.path.basename(c.co_filename)[:-3]}.{c.co_name}:{f.f_lineno}')
            f = f.f_back
        return ' < '.join(out[:4])
    def add_(self, *a, **k): add(self, *a, **k); self.__dict__.setdefault('who', []).append(who())
    def pipe_(self, path, r, *a, **k):
        pipe(self, path, r, *a, **k); p = np.asarray(path, float)
        if k.get('closed') or not k.get('caps', True): return
        q = p @ self.M.T + self.T; rr = np.ravel(r); s = np.cbrt(abs(np.linalg.det(self.M))); e = self.__dict__.setdefault('ends', [])
        for a_, b_, R in ((q[0], q[1], rr[0]), (q[-1], q[-2], rr[-1])): e.append((a_, unit(a_ - b_), float(R * s), len(self.P) - 1, who()))
    Mesh.add, Mesh.pipe = add_, pipe_
    import parts
    room_merge, mesh_merge = parts.Room.merge, Mesh.merge
    def merge_(self, o, at=(0, 0, 0), *turns):
        n = len(self.P); w = who(); mesh_merge(self, o, at, *turns); self.__dict__.setdefault('who', []).extend([f'{x} < {w}' for x in getattr(o, 'who', [''] * len(o.P))])
        with self.push(at, *turns): self.__dict__.setdefault('ends', []).extend([(p @ self.M.T + self.T, unit(t @ self.M.T), r, k + n, f'{x} < {w}') for p, t, r, k, x in getattr(o, 'ends', [])])
    Mesh.merge = merge_

class Scene:
    def __init__(self, V): self.s = rtcs.EmbreeScene(); self.keep = TriangleMesh(self.s, V.astype(np.float32))
    def first(self, o, d, far=None):
        r = self.s.run(o.astype(np.float32), d.astype(np.float32), output=1, **({'dists': np.full(len(o), far, np.float32)} if far is not None else {})); return r['primID'].astype(int), np.where(r['primID'] >= 0, r['tfar'], np.inf)
def sphere(n): k = np.arange(n) + .5; y = 1 - 2 * k / n; a = k * 2.399963; r = np.sqrt(1 - y * y); return np.stack([r * np.cos(a), y, r * np.sin(a)], -1)
def groups(p, size): # neighbours within `size` belong together
    from scipy.spatial import cKDTree
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    q = cKDTree(p).query_pairs(size, output_type='ndarray'); return connected_components(coo_matrix((np.ones(len(q)), (q[:, 0], q[:, 1])), shape=(len(p),) * 2))[1]

def openings(boat): # doorways (z plane, round corners) and ladder holes (y plane)
    out = [('z', d['at'][2], d['at'][0], (d['at'][1] + d.get('sill', 0) + d['at'][1] + d['top']) / 2, d['wide'] / 2, (d['top'] - d.get('sill', 0)) / 2, .2 if d.get('kind') == 'hatch' else 0) for d in boat['doors']]
    return out + [('y', y, l['at'][0], l['at'][1], .4, .4, 0) for l in boat['ladders'] for y in l['joins'][:-1]]
def through(o, d, holes, slack=.03):
    ok = np.zeros(len(o), bool)
    for ax, at, a, b, w, h, r in holes:
        k = 'xyz'.index(ax); i, j = (0, 1) if ax == 'z' else (0, 2)
        for near in (-.10, 0, .10) if ax == 'z' else (0,): # it has to pass the whole depth of the frame
            with np.errstate(all='ignore'): t = (at + near - o[:, k]) / d[:, k]
            u, v = np.abs(o[:, i] + d[:, i] * t - a), np.abs(o[:, j] + d[:, j] * t - b); c = np.hypot(np.maximum(0, u - (w - r)), np.maximum(0, v - (h - r))); g = (t > 0) & (np.where(r > 0, c < r + slack, (u < w + slack) & (v < h + slack)) if r else (u < w + slack) & (v < h + slack)); ok |= g & (near == 0)
    return ok

def stands(boat, m, sc, V, step=.7): # where eyes can be: free air of the room, three heights
    lo, hi = m.air; E = []
    for y in (1.62, 1.0, 1.95):
        xs, zs = np.arange(lo[0] + .2, hi[0] - .1, step), np.arange(lo[2] + .25, hi[2] - .2, step); E.append(np.stack(np.meshgrid(xs, zs), -1).reshape(-1, 2) @ np.array([[1, 0, 0], [0, 0, 1]]) + [0, LEVEL(m, y), 0])
    E = np.concatenate(E); E = E[E[:, 1] < hi[1] - .1]; N = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); S = sphere(60); ok = np.zeros(len(E), bool)
    for i, e in enumerate(E): f, t = sc.first(np.repeat(e[None], 60, 0), S); h = f >= 0; ok[i] = (t.min() > .16) and ((N[f[h]] * S[h]).sum(1) > 0).sum() < 6 # not inside a thing
    return E[ok]
LEVEL = lambda m, y: m.air[0][1] + y

def search(args):
    boat, name, only = args; t0 = time.time(); watch(); holes = openings(boat); m = build_room.find(name)(boat); P, N, U, C, L, F = m.arrays(); piece = np.repeat(np.arange(len(m.F)), [len(f) for f in m.F]); move = {m.names.index(n) for n in m.movers if n in m.names}
    V = P[F]; G = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); A = np.linalg.norm(G, axis=1) / 2; keep = A > 1e-9; F, V, G, A, piece = F[keep], V[keep], unit(G[keep]), A[keep], piece[keep]; tags = np.array(m.tags); sc = Scene(V); rng = np.random.default_rng(1); out = []
    say = lambda kind, bad, p, k, more='': out.append(dict(zone=name, kind=kind, bad=float(bad), at=np.round(np.asarray(p, float), 2).tolist(), part=m.names[tags[k]], who=m.who[k], more=more)); E = stands(boat, m, sc, V)
    if 'gaps' in only:
        quad = [np.array(q['p'])[[a, b, c]] for q in m.lamps + m.screens for a, b, c in ((0, 1, 2), (0, 2, 3))]; VV = np.concatenate([V, np.array(quad).reshape(-1, 3, 3)]); GG = np.concatenate([G, unit(np.cross(VV[len(V):, 1] - VV[len(V):, 0], VV[len(V):, 2] - VV[len(V):, 0]))]); all_ = Scene(VV) # lamps and displays are drawn by themselves
        D = sphere(24000); bag = []
        for e in E[:: max(1, len(E) // 60)]:
            d = D; o = np.repeat(e[None], len(d), 0); back = np.full(len(d), -1); far = np.zeros(len(d)); live = np.arange(len(d)); hit = np.full(len(d), -1); oo = o.copy(); bp = np.zeros((len(d), 3))
            for _ in range(6):
                f, t = all_.first(oo[live], d[live]); g = f >= 0; b = g.copy(); b[g] = (GG[f[g]] * d[live][g]).sum(1) > 0; w = live[b]; new = (back[w] < 0) & (f[b] < len(V)); back[w[new]] = f[b][new]; bp[w[new]] = (oo[live] + d[live] * np.where(np.isfinite(t), t, 0)[:, None])[b][new]; hit[live[g & ~b]] = f[g & ~b]; oo[w] += d[w] * (t[b] + 1e-4)[:, None]; live = w
                if not len(live): break
            void = (hit < 0) & ~through(o, d, holes); seen = (back >= 0) & ~((hit < 0) & ~void); q = np.flatnonzero(void | seen)
            for i in q:
                if back[i] >= 0: bag.append((*bp[i], back[i], void[i]))
                else: bag.append((*wall(e, d[i], m), -1, True))
        if bag:
            b = np.array(bag); pc = np.where(b[:, 3] >= 0, piece[b[:, 3].astype(int)], -1); total = len(E[:: max(1, len(E) // 60)]) * len(D)
            for k in np.unique(pc):
                for v in (True, False):
                    s = b[(pc == k) & (b[:, 4] == v)]
                    if not len(s): continue
                    g = groups(s[:, :3], .15)
                    for j in np.unique(g):
                        q = s[g == j]
                        if len(q) < 3: continue
                        c = np.median(q[:, :3], 0)
                        if k < 0: near = sc_near(c, V); say('gap: nothing behind', len(q) / total * 1e6, c, piece[near])
                        else: say('gap: nothing behind a turned or missing face' if v else 'back of a surface', len(q) / total * 1e6, c, k)
    if 'flicker' in only:
        n = np.minimum(400, np.maximum(1, np.ceil(A / .0004))).astype(int); tri = np.repeat(np.arange(len(A)), n); u, v = rng.random((2, len(tri))); s = u + v > 1; u[s], v[s] = 1 - u[s], 1 - v[s]; p = V[tri, 0] + (V[tri, 1] - V[tri, 0]) * u[:, None] + (V[tri, 2] - V[tri, 0]) * v[:, None]; g = G[tri]; w = A[tri] / n[tri]; bad = np.full(len(tri), -1)
        for s in (1, -1):
            f, t = sc.first(p + g * BAND * s, -g * s, BAND * 2.2); ok = (f >= 0) & (t < BAND * 2); o = np.where(ok, f, 0); hit = ok & (piece[o] != piece[tri]) & ((G[o] * g).sum(1) > .999); bad = np.where(hit & (bad < 0), o, bad)
        i = np.flatnonzero(bad >= 0)
        if len(i): # only what somebody can see
            q = p[i] + g[i] * .004; see = np.zeros(len(i), bool)
            for e in E:
                d = e - q; r = np.linalg.norm(d, axis=1); c = np.flatnonzero(~see & (r < 7) & ((d * g[i]).sum(1) > .05 * r))
                if len(c): dd = d[c] / r[c, None]; f, t = sc.first(q[c], dd); see[c] = t > r[c] - .05
            i = i[see]; a, b = piece[tri[i]], piece[bad[i]]; lo, hi = np.minimum(a, b), np.maximum(a, b); key = lo * (len(m.F) + 1) + hi
            for k in np.unique(key):
                s = i[key == k]; x, y = int(k // (len(m.F) + 1)), int(k % (len(m.F) + 1)); same = np.abs(C[F[tri[s], 0]] - C[F[bad[s], 0]]).sum(1).mean() < .02 and (L[F[tri[s], 0]] == L[F[bad[s], 0]]).all(); say('flicker' + (', same colour' if same else ''), w[s].sum() * 1e4 / 2, np.median(p[s], 0), x, f'with {m.names[tags[y]]} {m.who[y]}')
    if 'loose' in only:
        lo, hi = np.array([p.min(0) for p in m.P]), np.array([p.max(0) for p in m.P]); par = np.arange(len(lo)); find = lambda a: a if par[a] == a else find_(par, a); order = np.argsort(lo[:, 2]); act = []; sys.setrecursionlimit(100000); verts = [q for q in m.P]; big = np.flatnonzero((hi - lo).max(1) > min(3.5, (hi - lo).max() * .9)); root = big[0]
        for k in big: par[find(k)] = find(root)
        for k in order:
            act = [q for q in act if hi[q, 2] > lo[k, 2] - NEAR]
            if act:
                a = np.array(act); c = a[((lo[a] < hi[k] + NEAR) & (hi[a] > lo[k] - NEAR)).all(1)]
                for q in c: par[find(q)] = find(k)
            act.append(k)
        r = np.array([find(k) for k in range(len(par))])
        for g in np.unique(r):
            if g != find(root): s = np.flatnonzero(r == g); l, h = lo[s].min(0), hi[s].max(0); say('loose', np.prod(np.sort(h - l)[1:]) * 1e4, (l + h) / 2, s[0], f'{len(s)} pieces, {np.round(h - l, 2).tolist()} m')
    if 'ends' in only:
        for p, t, r, k, who in getattr(m, 'ends', []):
            if r < .0045: continue
            e = unit(np.cross(t, [.3, .9, .2])); b = np.cross(t, e); a = np.arange(8) * np.pi / 4; o = np.concatenate([p[None], p + (e * np.cos(a)[:, None] + b * np.sin(a)[:, None]) * r * .8]) - t * .004; f, d = sc.first(o + t * .0045, np.repeat(t[None], 9, 0), .03); f2, d2 = sc.first(o - t * .05, np.repeat(t[None], 9, 0), .08) # something before it, or it is already inside something
            inside = ((f2 >= 0) & (piece[np.maximum(0, f2)] != k)).any()
            if (d > .03).all() and not inside:
                near = (np.linalg.norm(E - p, axis=1) < 6); q = p + t * .006; d = E[near] - q; rr = np.linalg.norm(d, axis=1); _, td = sc.first(np.repeat(q[None], len(d), 0), d / rr[:, None]) if len(d) else (0, np.zeros(0)); 
                if len(d) and (td > rr - .05).any(): out.append(dict(zone=name, kind='ends in the air', bad=r * 1000, at=np.round(p, 2).tolist(), part=m.names[tags[k]], who=who, more=f'radius {r * 1000:.0f} mm'))
    if 'turned' in only:
        bad = (N[F].mean(1) * G).sum(1) < -.1
        for k in np.unique(piece[bad]): s = bad & (piece == k); say('normals inside', A[s].sum() * 1e4, V[s].mean((0, 1)), k)
    if 'stretched' in only:
        q = U[F]; e1, e2 = V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]; x = unit(e1); y = np.cross(G, x); M = np.stack([np.stack([(e1 * x).sum(1), (e2 * x).sum(1)], -1), np.stack([(e1 * y).sum(1), (e2 * y).sum(1)], -1)], 1); J = np.stack([q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]], -1)
        with np.errstate(all='ignore'): s = np.linalg.svd(J @ np.linalg.inv(M + np.eye(2) * 1e-12), compute_uv=False)
        bad = ((s[:, 0] / np.maximum(1e-9, s[:, 1]) > 3) | (s[:, 0] > 3) | (s[:, 0] < .33)) & (2 * A / np.sqrt(np.maximum(1e-12, np.maximum(np.maximum((e1 ** 2).sum(1), (e2 ** 2).sum(1)), ((e1 - e2) ** 2).sum(1)))) > .015) & ~np.isin(L[F[:, 0]], [SURFACES.index(x) for x in PLAIN])
        for k in np.unique(piece[bad]):
            g = bad & (piece == k)
            if A[g].sum() > .002: say('stretched', A[g].sum() * 1e4, V[g].mean((0, 1)), k, f'{SURFACES[L[F[g][0, 0]]]}, {np.median(s[g], 0).round(2).tolist()} of 1')
    if 'seams' in only:
        from scipy.spatial import cKDTree
        lo = P.min(0); st = np.maximum(1e-12, (P.max(0) - lo) / 65535); u, inv = np.unique(np.round((P - lo) / st).astype(np.int64), axis=0, return_inverse=True); X = lo + u * st; T = inv.reshape(-1)[F]; e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); t = np.tile(np.arange(len(T)), 3); s = np.sort(e, 1)
        _, i, c = np.unique(s[:, 0] * len(X) + s[:, 1], return_inverse=True, return_counts=True); a, b = X[e[:, 0]], X[e[:, 1]]; l = np.linalg.norm(b - a, axis=1); q = (c[i.reshape(-1)] == 1) & (l > 1e-9); e, t, a, b, l = e[q], t[q], a[q], b[q], l[q]; v, vt = np.concatenate([e[:, 0], e[:, 1]]), np.concatenate([t, t]); q = np.flatnonzero(l > .02) # edges that belong to one triangle only
        for k, near in zip(q, cKDTree(X[v]).query_ball_point((a[q] + b[q]) / 2, l[q] / 2 - .0008)):
            near = np.array(near, int); d = (b[k] - a[k]) / l[k]; w = X[v[near]] - a[k]; h = w @ d; g = (np.linalg.norm(w - h[:, None] * d, axis=1) < .0006) & (h > .0008) & (h < l[k] - .0008) & (G[vt[near]] @ G[t[k]] > .97) & (vt[near] != t[k])
            if g.any(): say('seam', l[k] * 100, (a[k] + b[k]) / 2, piece[t[k]], f'with {m.who[piece[vt[near[g][0]]]]}')
    print(f'{name}: {len(F)} triangles, {len(E)} places to stand, {len(out)} findings, {time.time() - t0:.0f} s', file=sys.stderr, flush=True); return out
def find_(par, a):
    while par[a] != a: par[a] = par[par[a]]; a = par[a]
    return a
def sc_near(c, V): return int(((V.mean(1) - c) ** 2).sum(1).argmin())
def wall(e, d, m): # where a lost sight line leaves the box of the room
    lo, hi = np.array(m.air[0]) - [3, .1, .0], np.array(m.air[1]) + [3, .2, .0]; w = np.array([5.8, 5.8]); t = np.inf
    for k in range(3):
        if abs(d[k]) > 1e-6: q = ((hi if d[k] > 0 else lo)[k] - e[k]) / d[k]; t = min(t, q) if q > 0 else t
    return e + d * (t if np.isfinite(t) else 1)
def main():
    a = sys.argv[1:]; opt = {}
    while any(x.startswith('--') for x in a): i = next(i for i, x in enumerate(a) if x.startswith('--')); opt[a[i][2:]] = a[i + 1]; del a[i:i + 2]
    boat = json.load(open(a[0])); import importlib; rooms = a[1:] or [r for f in build_room.FILES for r in importlib.import_module(f).ROOMS]; only = opt.get('only', ','.join(CHECKS)).split(',')
    with mp.get_context('fork').Pool(min(4, len(rooms)), maxtasksperchild=1) as pool: found = [q for l in pool.imap(search, [(boat, r, only) for r in rooms]) for q in l]
    if 'json' in opt: json.dump(found, open(opt['json'], 'w'))
    top = int(opt.get('top', 15))
    for z in rooms:
        for kind in sorted({q['kind'] for q in found if q['zone'] == z}):
            l = {}
            for q in found:
                if q['zone'] == z and q['kind'] == kind: l.setdefault(q['who'], []).append(q) # one line for each place in the code
            l = sorted(l.values(), key=lambda v: -sum(q['bad'] for q in v)); print(f'\n{z}  {kind}: {sum(map(len, l))} in {len(l)} places of the code')
            for v in l[:top]: q = max(v, key=lambda q: q['bad']); print(f"  {sum(x['bad'] for x in v):9.1f}  {len(v):3d}x  {q['at']}  {q['part'] or '-'}  {q['who']}  {q['more']}")
if __name__ == '__main__': main()
