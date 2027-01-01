# x_shape.py kind name out.npz: how far every point of every piece goes for one shape of shapes.py, and how its direction turns. Called by export.py, several at a time
from common import *; import shapes
LIFT = .0225; HARD = {'radio', 'pouches', 'chains', 'bosun'}  # things of a hard stuff keep their form and only move along
kind, name, out = args(); Z = np.load(WORK + '/shapes/pieces.npz'); BN = [str(n) for n in Z['bones']]; REST = {n: p for n, p in zip(BN, Z['rest'])}; fld = shapes.face(name) if kind == 'face' else shapes.build(name, REST); game = lambda a: np.stack([-a[:, 0], a[:, 2], a[:, 1]], 1)
def moved(who, P, N, B, W, tri):
    p = np.stack([-P[:, 0], P[:, 2], P[:, 1] - LIFT], 1).astype(float); n = np.stack([-N[:, 0], N[:, 2], N[:, 1]], 1).astype(float); W = W / 255.; still = who == 'tool' or (kind == 'face' and p[:, 2].max() < 1.44)
    if still: return np.zeros_like(p), np.zeros_like(p)
    f = fld if kind == 'face' else (lambda x, w=shapes.shares(BN, B, W): fld(x, w)); d = f(p); a = np.where(np.abs(n[:, :1]) < .8, (1., 0, 0), (0, 1., 0)); t = np.cross(n, a); t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9; b = np.cross(n, t); h = 8e-4; T = [t * h + (f(p + t * h) - f(p - t * h)) / 2, b * h + (f(p + b * h) - f(p - b * h)) / 2]; m = np.cross(T[0], T[1]); m /= np.linalg.norm(m, axis=1, keepdims=True) + 1e-12; dn = m - n
    if who in HARD:
        _, w = np.unique(np.round(p * 2e4).astype(int), axis=0, return_inverse=True); w = w.ravel(); root = np.arange(w.max() + 1); I = w[tri.reshape(-1, 3)]; e = np.r_[I[:, :2], I[:, 1:]]
        while True:
            r = np.minimum(root[e[:, 0]], root[e[:, 1]]); new = root.copy(); np.minimum.at(new, e[:, 0], r); np.minimum.at(new, e[:, 1], r)
            if (new == root).all(): break
            root = new
        c = root[w]; k = np.maximum(np.bincount(c), 1); lo, hi = np.full(len(root), 9.), np.full(len(root), -9.); np.minimum.at(lo, c, p[:, 0]); np.maximum.at(hi, c, p[:, 0]); hard = ((hi - lo)[c] < .2)[:, None]  # what goes round the waist gives way like the cloth under it
        d = np.where(hard, np.stack([np.bincount(c, d[:, i])[c] / k[c] for i in range(3)], 1), d); dn = np.where(hard, 0, dn)
    return game(d), game(dn)
OLD = dict(np.load(out)) if os.path.exists(out) else {}  # what was worked out before for a piece that is still the same
S = {str(m): OLD[str(m)] if str(m) in OLD else np.concatenate(moved(str(n), *(Z[f'{k}{i}'] for k in 'PNBWI')), 1).astype(np.float32) for i, (n, m) in enumerate(zip(Z['names'], Z['mark']))}; np.savez(out + '.part.npz', eye=fld.eye[1] if kind == 'face' else np.zeros(3), **S); os.replace(out + '.part.npz', out)
