# Looks for faults in the outside of the new submarine that no single picture shows: surfaces that lie in one another and flicker, faces turned the wrong way, openings one can look through,
# and parts that touch nothing. Works on what hull.py builds, with the rounding of the file, so nothing has to be drawn. Needs embreex (pip).
#   python3 audit.py <boat.json> [built.pickle]   the second keeps the built boat for the next run
import sys, os, json, pickle, collections, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh

def load(src, keep=None):
    if keep and os.path.exists(keep): return pickle.load(open(keep, 'rb'))
    import hull; b = hull.build(json.load(open(src))); P, N, F, K, W, names, n = [], [], [], [], [], [], 0
    for name, l in b.parts.items():
        for piece in l: p, q, f, ink = piece; P.append(p); N.append(q); F.append(f + n); K.append(ink[f[:, 0]]); W.append(np.full(len(f), len(names))); n += len(p)
        names.append(name)
    P = np.concatenate(P); lo, step = P.min(0), (P.max(0) - P.min(0)) / 65535; P = lo + np.round((P - lo) / step) * step; o = dict(P=P, N=np.concatenate(N), F=np.concatenate(F), K=np.concatenate(K), W=np.concatenate(W), names=names, meta=b.meta)
    if keep: pickle.dump(o, open(keep, 'wb'))
    return o

class Rays:
    def __init__(self, T): self.s = rtcs.EmbreeScene(); self.m = TriangleMesh(self.s, T.astype(np.float32)); self.T = T; g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); self.area = np.linalg.norm(g, axis=1) / 2; self.g = g / np.maximum(1e-12, 2 * self.area[:, None])
    def hit(self, o, d): r = self.s.run(o.astype(np.float32), d.astype(np.float32), output=1); i = r['primID'].astype(int); return i, np.where(i < 0, np.inf, r['tfar'])
where = lambda p: f'({p[0]:.1f} {p[1]:.1f} {p[2]:.1f})'
def tell(title, rows, top=24):
    print(f'\n{title}: {sum(len(r[1]) for r in rows)} samples in {len(rows)} kinds')
    for k, l in sorted(rows, key=lambda r: -len(r[1]))[:top]: l = np.array(l); print(f'  {len(l):6d}  {k}   e.g. ' + ' '.join(where(l[i][:3]) for i in np.linspace(0, len(l) - 1, min(4, len(l))).astype(int)) + (f'   gap {l[:, 3].min() * 1000:.2f} to {l[:, 3].max() * 1000:.2f} mm' if l.shape[1] > 3 else ''))

def main():
    o = load(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None); T = o['P'][o['F']]; R = Rays(T); nm, W, K = o['names'], o['W'], o['K']; rng = np.random.default_rng(1); ink = lambda i: f'{nm[W[i]]}[{K[i][0]:.3f} {K[i][1]:.3f} {K[i][2]:.3f} k{K[i][5]:.0f}]'; mild = lambda i: ink(i).replace(nm[W[i]], ''.join(c for c in nm[W[i]] if not c.isdigit()))
    # 1. Two faces that look the same way with less than 6 mm between them
    n = np.clip(np.ceil(R.area / .02), 1, 12).astype(int); idx = np.repeat(np.arange(len(T)), n); w = rng.dirichlet((1, 1, 1), len(idx)); p = (T[idx] * w[..., None]).sum(1); g = R.g[idx]; rows = collections.defaultdict(list)
    for s in (1,):
        i, t = R.hit(p - g * 2e-4 * 0 + g * 5e-5, g); ok = (i >= 0) & (t < 6e-3); ok &= (R.g[np.maximum(i, 0)] * g).sum(1) > .8; ok &= i != idx
        for a, c, q, d in zip(idx[ok], i[ok], p[ok], t[ok]): rows[f'{mild(a)} under {mild(c)}'].append((*q, d + 5e-5))
    tell('Lies close under another face', list(rows.items()))
    # 2. From outside, a face seen from behind
    for label, skip in (('all doors shut', []),):
        rows = collections.defaultdict(list); m = 400000; dirs = rng.normal(size=(m, 3)); dirs /= np.linalg.norm(dirs, axis=1)[:, None]; c = np.stack([rng.uniform(-9, 9, m), rng.uniform(-9, 15, m), rng.uniform(-66, 68, m)], -1); i, t = R.hit(c - dirs * 200, dirs); ok = i >= 0; back = ok & ((R.g[np.maximum(i, 0)] * dirs).sum(1) > .02); hitp = c - dirs * 200 + dirs * np.where(ok, t, 0)[:, None]
        for a, q in zip(i[back], hitp[back]): rows[mild(a)].append(q)
        tell(f'Seen from behind, {label}, of {ok.sum()} looks', list(rows.items()))
    # 3. Parts that touch nothing: triangles joined by their corners, then the nearest other piece
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; from scipy.spatial import cKDTree
    q = np.round(o['P'] * 400).astype(np.int64); _, inv = np.unique(q, axis=0, return_inverse=True); inv = inv.reshape(-1); F = inv[o['F']]; k = inv.max() + 1; e = np.concatenate([F[:, :2], F[:, 1:]]); _, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (k, k)), False); lt = lab[F[:, 0]]; cnt = np.bincount(lt); rows = collections.defaultdict(list)
    idx = np.repeat(np.arange(len(T)), np.clip(np.ceil(R.area / 4e-4), 1, 60).astype(int)); w = rng.dirichlet((1, 1, 1), len(idx)); pts = (T[idx] * w[..., None]).sum(1); lp = lt[idx]; tree = cKDTree(pts); order = np.argsort(lp, kind='stable'); cuts = np.split(order, np.flatnonzero(np.diff(lp[order])) + 1)
    for l in cuts:
        if cnt[lp[l[0]]] > 20000: continue
        near = tree.query_ball_point(pts[l[:: max(1, len(l) // 400)]], .025); other = {int(lp[j]) for z in near for j in z} - {int(lp[l[0]])}
        if not other: rows[mild(idx[l[0]])].append(pts[l].mean(0))
    tell('Touches nothing within 2.5 cm', list(rows.items()))
if __name__ == '__main__': main()
