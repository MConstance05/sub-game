# The light of a room, worked out once and kept in its points: how much of each group of lamps (white, screens, red, battery lanterns) reaches them, directly and off the walls.
# Rays are followed with Embree (pip install embreex). Four numbers for each point; the game mixes them, so lamps can fail, flicker or change without a new calculation.
import numpy as np, time, multiprocessing as mp, os
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
GROUPS = ['white', 'screen', 'red', 'lantern']; BACK = 0.004; AGAIN = 2.0; REST = .12 # light off the walls counts double: a camera's (and an eye's) picture of such a room is far flatter than the plain sum, and small parts eat too much of it

def quads(l): p = np.array([q['p'] for q in l]).reshape(-1, 4, 3); a, b = p[:, 1] - p[:, 0], p[:, 3] - p[:, 0]; c = np.cross(a, b); A = np.linalg.norm(c, axis=1); return p, a, b, c / A[:, None], A
def halton(n, b): 
    i = np.arange(1, n + 1); f, r = 1.0, np.zeros(n)
    while i.max() > 0: f /= b; r += f * (i % b); i //= b
    return r
def bake(P, N, C, F, lamps, rays=256, bounces=3, parts=None):
    """All processors together, each for its share of the points. See `share`"""
    n = parts or os.cpu_count(); cuts = np.linspace(0, len(P), n + 1).astype(int); q = mp.Queue(); same = np.frombuffer(mp.RawArray('f', len(P) * 4), np.float32).reshape(-1, 4); direct = np.frombuffer(mp.RawArray('f', len(P) * 4), np.float32).reshape(-1, 4); wait = mp.Barrier(n)
    l = [mp.get_context('fork').Process(target=share, args=(P, N, C, F, lamps, rays, bounces, cuts[i], cuts[i + 1], same, direct, wait, i, n)) for i in range(n)]; [p.start() for p in l]; [p.join() for p in l]
    if any(p.exitcode for p in l): raise SystemExit('light: a part failed')
    return calm(P, N, same, direct)
def calm(P, N, E, D):
    """Small lamps light a small place very brightly, and only some of the rays of a point happen to find it: pale flecks on the walls, like light through water. So what comes off the walls is taken together over
    a hand's breadth, and what red lamps and lanterns send over two or three. Where the white light is weaker in a corner, they stay so too"""
    from scipy.spatial import cKDTree
    way = np.argmax(np.concatenate([N, -N], 1), 1)
    def over(X, cell, wide, ways):
        k = np.concatenate([np.floor(P / cell).astype(np.int64), way[:, None]], 1); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.reshape(-1); n = np.bincount(inv); m = lambda A: np.stack([np.bincount(inv, A[:, i]) / n for i in range(A.shape[1])], -1)
        C, W, L = m(P), m(N), m(X); W /= np.maximum(1e-6, np.linalg.norm(W, axis=1))[:, None]; d, j = cKDTree(C).query(P, min(ways, len(C)), workers=-1); w = np.exp(-(d / wide) ** 2 * 2) * np.maximum(0, (W[j] * N[:, None]).sum(-1)) ** 4 + 1e-9; return (L[j] * w[..., None]).sum(1) / w.sum(1)[:, None]
    X = over(np.maximum(0, E - D), .09, .18, 20); S = over(X, .14, .24, 24); out = D + X; out[:, 2:] = D[:, 2:] + S[:, 2:] * np.clip(X[:, :1] / np.maximum(1e-6, S[:, :1]), .35, 1.5); return out
def share(P0, N0, C, F, lamps, rays, bounces, a0, a1, same, all_direct, wait, me, parts, shadow=20, chunk=6000):
    """P, N: points and directions; C: how much each reflects (linear, one number); lamps: [dict(group, p, power, beam: how narrow)]. Returns (points, 4)"""
    t0 = time.time(); scene = rtcs.EmbreeScene(); keep = TriangleMesh(scene, P0[F].astype(np.float32)); P, N = P0[a0:a1], N0[a0:a1]; G = np.array([GROUPS.index(l['group']) for l in lamps]); power = np.array([l['power'] for l in lamps]); _, a, b, nl, area = quads(lamps); o = np.array([l['p'][0] for l in lamps]); m = len(P); E = np.zeros((m, 4), np.float32); rng = np.random.default_rng(1 + me)
    s = np.stack([halton(shadow, 2), halton(shadow, 3)], -1); centre = o + a / 2 + b / 2
    for i in range(0, m, chunk * 4): # straight from the lamps
        p = P[i:i + chunk * 4] + N[i:i + chunk * 4] * BACK; n = N[i:i + chunk * 4]
        for k in range(len(lamps)):
            d = centre[k] - p; r2 = (d ** 2).sum(1); size = max(np.linalg.norm(a[k]), np.linalg.norm(b[k])); on = ((d * nl[k]).sum(1) < size) & ((d * n).sum(1) > -size) & (r2 < 100) & (power[k] * area[k] / np.maximum(r2, .02) > 4e-5); w = np.nonzero(on)[0]
            if not len(w): continue
            ns = shadow if G[k] != 1 else max(4, shadow // 3); u = (s[None, :ns] + rng.random((len(w), 1, 2))) % 1; q = o[k] + u[..., :1] * a[k] + u[..., 1:] * b[k] + nl[k] * .003; v = q - p[w, None]; r2 = (v ** 2).sum(-1); r = np.sqrt(r2); v /= r[..., None]; cl = -(v * nl[k]).sum(-1); cp = (v * n[w, None]).sum(-1); f = np.maximum(0, cl) * np.maximum(0, cp) / np.maximum(r2, 1e-3)
            if lamps[k].get('beam'): f = f * np.maximum(0, cl) ** lamps[k]['beam'] # a reflector behind it
            fl = f.reshape(-1); g = np.nonzero(fl > 0)[0]; vis = np.zeros(len(fl), bool)
            if len(g): O = np.repeat(p[w], ns, 0)[g]; V = v.reshape(-1, 3)[g]; hit = scene.run(O.astype(np.float32), V.astype(np.float32), dists=np.full(len(g), 1e3, np.float32), query='DISTANCE'); vis[g] = hit >= r.reshape(-1)[g] - .006
            E[i + w, G[k]] += (fl * vis).reshape(len(w), ns).mean(1) * area[k] * power[k] / np.pi
    direct = E.copy(); same[a0:a1] = E; all_direct[a0:a1] = E; wait.wait()
    if me == 0: print('  direct', round(time.time() - t0), 's', flush=True)
    phi = np.arange(rays) * 2.399963; h = (np.arange(rays) + .5) / rays; L = np.stack([np.sqrt(h) * np.cos(phi), np.sqrt(h) * np.sin(phi), np.sqrt(1 - h)], -1); up = np.where(np.abs(N[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]]); T = np.cross(up, N); T /= np.linalg.norm(T, axis=1, keepdims=True); B = np.cross(N, T); turn = rng.random(m) * 6.283; open_ = np.zeros(m, np.float32); hits = []
    for i in range(0, m, chunk): # what each point sees round it, once; the bounces only read it
        c, sn = np.cos(turn[i:i + chunk]), np.sin(turn[i:i + chunk]); t = T[i:i + chunk]; bb = B[i:i + chunk]; t, bb = t * c[:, None] + bb * sn[:, None], bb * c[:, None] - t * sn[:, None]; d = L[None, :, 0, None] * t[:, None] + L[None, :, 1, None] * bb[:, None] + L[None, :, 2, None] * N[i:i + chunk, None]; O = np.repeat(P[i:i + chunk] + N[i:i + chunk] * BACK, rays, 0)
        r = scene.run(O.astype(np.float32), d.reshape(-1, 3).astype(np.float32), output=1); f = r['primID'].astype(np.int32); hits.append((f, (r['u'] * 255).astype(np.uint8), (r['v'] * 255).astype(np.uint8), (r['Ng'] * d.reshape(-1, 3)).sum(1) < 0)); open_[i:i + chunk] = (1 - np.exp(-np.minimum(np.nan_to_num(r['tfar'], posinf=9), 9) / .5)).reshape(-1, rays).mean(1)
    if me == 0: print('  seen', round(time.time() - t0), 's', flush=True)
    for k in range(bounces):
        wait.wait(); S = (same * C[:, None]).astype(np.float32); wait.wait(); X = np.zeros_like(E); j = 0
        for i in range(0, m, chunk): f, u, v, front = hits[j]; j += 1; u = u[:, None] / 255.; v = v[:, None] / 255.; tr = F[np.maximum(f, 0)]; z = S[tr[:, 0]] * (1 - u - v) + S[tr[:, 1]] * u + S[tr[:, 2]] * v; z[f < 0] = 0; X[i:i + chunk] = z.reshape(-1, rays, 4).mean(1)
        same[a0:a1] = direct + X * (1 if k < bounces - 1 else AGAIN)
    wait.wait(); mean = same.mean(0); wait.wait(); same[a0:a1] += REST * mean * open_[:, None] # what would still come after the last bounce: nobody can stand in a corner that is black in a room with the lamps on
    if me == 0: print('  done', round(time.time() - t0), 's', flush=True)
def uncover(P, N, F, E, near=.03, turns=40):
    """A point of a sheet that lies under something standing on it is dark, and would draw that dark over the whole square round it, like soot. It gets the light of the points round it instead, a little less"""
    scene = rtcs.EmbreeScene(); keep = TriangleMesh(scene, P[F].astype(np.float32)); r = scene.run((P + N * .0008).astype(np.float32), N.astype(np.float32), output=1); d = r['tfar']; hid = (r['primID'] >= 0) & (d < near) & (((r['Ng'] * N).sum(1) > 0) | (d < .022)) # inside something, or hardly a finger behind it: pictures hang a little off the wall
    k = np.round(np.concatenate([P * 2000, N * 8], 1)).astype(np.int64); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.reshape(-1); m = inv.max() + 1; n = np.bincount(inv, minlength=m); light = np.stack([np.bincount(inv, E[:, i], m) / n for i in range(4)], -1); under = np.bincount(inv, hid, m) > 0
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = e[(N[e[:, 0]] * N[e[:, 1]]).sum(1) > .95]; e = inv[e]; e = np.concatenate([e, e[:, ::-1]]); e = np.unique(e[under[e[:, 0]]], axis=0); known = ~under; first = light.copy()
    for _ in range(turns):
        q = e[known[e[:, 1]]]; w = np.bincount(q[:, 0], minlength=m); new = np.nonzero((w > 0) & under)[0]
        if not len(new): break
        s = np.stack([np.bincount(q[:, 0], light[q[:, 1], i], m) for i in range(4)], -1); light[new] = s[new] / w[new, None]; known[new] = True
    light[under] = np.maximum(light[under] * .82, first[under]); print('  under something', int(under.sum()), 'of', m); E = E.copy(); E[hid | under[inv]] = light[inv][hid | under[inv]]; return E
def even(P, N, E):
    """Points at the same place with the same direction get the same light"""
    k = np.round(np.concatenate([P * 2000, N * 8], 1)).astype(np.int64); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.reshape(-1); n = np.bincount(inv); return np.stack([np.bincount(inv, E[:, i]) / n for i in range(E.shape[1])], -1)[inv]
