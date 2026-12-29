# lids.py: how eyelids and lips follow their bones, worked out on the fine skin mesh. A lid turns as far as the eye is open above it, so that it meets the other one everywhere;
# above the crease the skin unrolls by its distance along the surface, and nothing folds over itself. body.py gives only a first guess
from common import *
import face, refine
from mathutils.bvhtree import BVHTree
TURN = 38.  # what the upper one turns in fact: it slides down as well
SHUT = (44., 8.)  # degrees that the upper and the lower lid turn in a blink (crewmotion.js)
def edge(tree, e, s, up):  # the rim of a lid, found by looking out from the middle of the eye: places in the eye's own room, x to the temple
    R = []
    for az in np.linspace(-58, 88, 147):
        mid = np.interp(az, (-50, 0, 40, 66, 78, 88), (-2, -5, -11, -12, -10.5, -9))  # inside the slit, whose outer corner lies lower
        for el in np.arange(0, 45, .4):
            a, b = math.radians(az), math.radians(mid + el * up); d = np.array((s * math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))); h = tree.ray_cast(Vector(e), Vector(d))
            if h[0] is not None and h[3] < .0175: R.append((np.array(h[0]) - e) * (s, 1, 1)); break
    return np.array(R)
def weigh(o, rig):
    raw = verts(o, False); no = normals(o); co = refine.warp(raw) / refine.HEAD;  # on the face as it will be, not as it was sculpted: every tenth of a millimetre counts in a closed lid
    E = edges(o); n = len(co); tree = BVHTree.FromPolygons(co.tolist(), [list(p.vertices) for p in o.data.polygons]); vg = o.vertex_groups; G = {}
    def read(k):
        w = np.zeros(n); i = vg[k].index
        for v in o.data.vertices:
            for g in v.groups:
                if g.group == i: w[v.index] = g.weight
        return w
    head, jaw = read('head'), read('jaw')
    for s, S_ in ((1, '_l'), (-1, '_r')): head += read('lid_upper' + S_) + read('lid_lower' + S_)
    for s, S_ in ((1, '_l'), (-1, '_r')):
        e = refine.warp(np.array(rig.data.bones['eye' + S_].head_local)[None])[0] / refine.HEAD; P = (co - e) * (s, 1, 1); r = np.linalg.norm(P, axis=1); ang = np.degrees(np.arctan2(P[:, 2], -P[:, 1])); az_ = np.degrees(np.arctan2(P[:, 0], -P[:, 1])); near = (r < .034) & (P[:, 1] < .004); inner = r < .0122
        rim = {u: edge(tree, e, s, u) for u in (1, -1)}; turn_ = lambda q: np.degrees(np.arctan2(q[:, 0], -q[:, 1])); X = np.linspace(-58, 88, 74); A = {}  # by the angle round the eye: the slit runs to its side
        for u in (1, -1): q = rim[u]; k = np.argsort(turn_(q)); a = np.interp(X, turn_(q)[k], np.degrees(np.arctan2(q[k, 2], -q[k, 1]))); A[u] = np.convolve(np.pad(a, 2, mode='edge'), np.ones(5) / 5, 'valid')
        gap = np.maximum(A[1] - A[-1], 0); k0 = int(np.argmax(gap > 32)); gap[:k0] = gap[k0]; gap = np.minimum(gap, 60); lw = np.clip(gap / 50, 0, 1); uw = np.clip((gap - SHUT[1] * lw + 1.6 * smooth(0, 6, gap) + 14 * smooth(18, 60, X) + 10 * smooth(62, 80, X)) / SHUT[0], 0, 1); print('eye', S_, 'open', gap.max().round(1), 'degrees; upper lid follows', uw.max().round(2), 'ends', X[-1].round(4), gap[::7].round(0))
        fade = smooth(-.0165, -.0125, P[:, 0]) * (1 - smooth(87, 108, az_)); out = {}
        for u, tab, F in ((1, uw, ((0, .0032, .0055, .0080, .0110, .0150, .0200), (1, 1, .80, .48, .24, .08, 0))), (-1, lw, ((0, .002, .005, .009, .013), (1, 1, .70, .22, 0)))):
            seeds = sorted({int(np.argmin(((P - q) ** 2).sum(1))) for q in rim[u]}); g = geodesic(n, E, np.where(near[:, None], co, co + 9.), seeds, .03); g = np.where(near, g, 9.)
            for _ in range(8): t = np.zeros(n); c = np.zeros(n); far = np.minimum(g, .03); np.add.at(t, E[:, 0], far[E[:, 1]]); np.add.at(t, E[:, 1], far[E[:, 0]]); np.add.at(c, E[:, 0], 1); np.add.at(c, E[:, 1], 1); g = np.where(near & (g > .002), .4 * g + .6 * t / np.maximum(c, 1), g)  # along edges the way zigzags: evened out
            w = np.interp(az_, X, tab) * fade * np.where(inner, 1 - smooth(20, 46, u * ang), np.interp(g, *F)) * near
            if u == 1:  # above the lid the skin lies evenly between the closed rim and the brow, wherever the open eye keeps it folded away
                far_ = near & (np.abs(g - .017) < .0018) & (P[:, 1] < 0) & (ang > 12); q = np.where(far_)[0]; q = q[np.argsort(az_[q])]; top = np.interp(az_, X, np.array([np.average(ang[q], weights=np.exp(-((az_[q] - x_) / 7) ** 2) + 1e-9) for x_ in X]))
                full = np.interp(az_, X, tab); low_ = np.interp(az_, X, A[1]) - TURN * full; even = np.clip((ang - low_ - (top - low_) * np.clip(g / .017, 0, 1)) / TURN, 0, full) * (1 - smooth(.0135, .018, g)) * (ang > 0); k_ = smooth(.0030, .0052, g); w = np.where(inner | ~near, w, (full * (1 - k_) + even * k_) * fade)
            both_ = rim[-u]; mid_ = np.interp(az_, X, (A[1] + A[-1]) / 2); w = w * (smooth(-2.5, 2.5, u * (ang - mid_))); out[u] = w  # each lid on its own side of the slit
        for _ in range(8):
            for u in (1, -1): w = out[u]; t = np.zeros(n); c = np.zeros(n); np.add.at(t, E[:, 0], w[E[:, 1]]); np.add.at(t, E[:, 1], w[E[:, 0]]); np.add.at(c, E[:, 0], 1); np.add.at(c, E[:, 1], 1); soft = near & (r > .0134) & (g > .0024); out[u] = np.where(soft, .5 * w + .5 * t / np.maximum(c, 1), w)
        G['lid_upper' + S_], G['lid_lower' + S_] = out[1], out[-1]; head = head * (1 - out[1] - out[-1])
    # lips: what faces down belongs to the upper one, what faces up to the lower one
    x, y, z = np.abs(raw[:, 0]), raw[:, 1], raw[:, 2]; all_ = head + jaw; k = (y < -.128) * (1 - smooth(.026, .031, x)) * (1 - smooth(.0022, .0042, np.abs(z - face.LIP(x)))); up = smooth(-.25, .25, no[:, 2]); up = .5 + (up - .5) * (1 - smooth(.012, .031, x)) ** .7;  # towards the corner both lips stay together, so that the mouth opens round
    jw = jaw / np.maximum(all_, 1e-6); jw = jw * (1 - k) + up * k; 
    # beyond the corner the cheek hands over from one to the other ever more slowly, inside and outside alike
    h_ = .0022 + .55 * np.clip(x - .026, 0, .02); t_ = 1 - smooth(-h_, h_, z - face.LIP(x)); c_ = smooth(.0255, .0285, x) * (1 - smooth(.038, .050, x)) * (y < -.122) * (np.abs(z - 1.596) < .016 ); c_ = c_ * (1 - smooth(.010, .016, np.abs(z - 1.596))); jw = jw * (1 - c_) + t_ * c_
    jaw = all_ * jw; head = all_ - jaw
    G['head'], G['jaw'] = head, jaw
    for k, w in G.items():
        vg[k].remove(range(n))
        for i in np.where(w > .004)[0]: vg[k].add([int(i)], float(w[i]), 'REPLACE')
