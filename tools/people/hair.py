# hair.py: brows and lashes as single hairs, the cut as small cards that carry a tuft each, and their picture. -> hair.blend (objects brows, lashes, hair, hair_low), textures/hair.png
from common import *
import hairline, fields as f
from mathutils.bvhtree import BVHTree
load('skin'); sk = bpy.data.objects['skin']; rig = bpy.data.objects['skeleton']; TEX = WORK + '/textures'; rng = np.random.default_rng(11)
co = verts(sk, False); nor = normals(sk); F = [list(p.vertices) for p in sk.data.polygons]; tree = BVHTree.FromPolygons(co.tolist(), F)
from mathutils.kdtree import KDTree
kd = KDTree(len(co)); [kd.insert(c, i) for i, c in enumerate(co)]; kd.balance(); names = [g.name for g in sk.vertex_groups]; WG = [{names[g.group]: g.weight for g in v.groups} for v in sk.data.vertices]
class Mesh:
    def __init__(s): s.v, s.f, s.uv, s.w, s.n = [], [], [], [], []
    def strip(s, pts, side, wid, u0, u1, v0=0, v1=1, w=None, nrm=None):  # a ribbon along pts; one point at the end when its width is 0
        k = len(pts); at = len(s.v); rows = []
        for i in range(k):
            t = i / (k - 1); v = v0 + (v1 - v0) * t; r = []
            for q, u in (((0, (u0 + u1) / 2),) if wid[i] == 0 else ((-.5, u0), (.5, u1))): r.append(len(s.v)); s.v.append(pts[i] + side[i] * wid[i] * q); s.uv.append((u, v)); s.w.append(w); s.n.append(nrm[i] if nrm is not None else None)
            rows.append(r)
        for a, b in zip(rows, rows[1:]): s.f.append((a[0], a[1], b[1], b[0]) if len(b) == 2 else (a[0], a[1], b[0]))
    def make(s, name):
        m = bpy.data.meshes.new(name); m.from_pydata([tuple(p) for p in s.v], [], s.f); u = m.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', [c for l in m.loops for c in s.uv[l.vertex_index]]); m.polygons.foreach_set('use_smooth', [True] * len(s.f)); o = link(bpy.data.objects.new(name, m)); G = {}
        for i, w in enumerate(s.w):
            for g, k in w.items(): G.setdefault(g, []).append((i, k))
        for g, l in G.items():
            vg = o.vertex_groups.new(name=g); [vg.add([i], k, 'REPLACE') for i, k in l]
        if s.n[0] is not None: m.normals_split_custom_set_from_vertices([tuple(q) for q in s.n])
        o.parent = rig; x = o.modifiers.new('skeleton', 'ARMATURE'); x.object = rig; print(name, len(s.v), 'vertices', sum(len(q) - 2 for q in s.f), 'triangles'); return o
unit = lambda v: v / max(np.linalg.norm(v), 1e-9)
def near(p): h = tree.find_nearest(Vector(p)); return np.array(h[0]), np.array(h[1])
def rimw(p, up, S_):  # as the rim of the lid moves there
    k = 'lid_upper' if up > 0 else 'lid_lower'; w = max(WG[i].get(k + S_, 0) for _, i, d in kd.find_n(Vector(p), 6)); return {k + S_: w, 'head': 1 - w} if w < 1 else {k + S_: 1}
def smoothn(p): r = kd.find_n(Vector(p), 5); return unit(sum(nor[i] / (d + 1e-4) for _, i, d in r))
# --- brows
B = Mesh(); FLAT, LASH = (.970, .981), (.986, .998); TE = Mesh()
for s in (1, -1):
    n = 0
    while n < 1250:
        x = rng.uniform(.010, .060); z = np.interp(x, hairline.BROW[:, 0], hairline.BROW[:, 1]); w = np.interp(x, hairline.BROW[:, 0], hairline.BROW[:, 2]); d = rng.normal(0, .62) * w; dens = hairline.brow(np.array([[x, -.14, z + d]]))[0]
        if rng.random() > dens * 1.15 or dens < .12 or abs(d) > 1.35 * w: continue
        n += 1; r = tree.ray_cast(Vector((x * s, -1, z + d + (.0004 if s > 0 else 0))), Vector((0, 1, 0)))[0]
        if r is None: continue
        p = np.array(r); N = smoothn(p); t = (x - .012) / .046; up = 1.15 * max(0, 1 - t) ** 1.5 - .34 * t - .55 * d / w * smooth(.05, .5, t) - .1; up += rng.normal(0, .16); D = unit(np.array((s * 1., 0, up))); D = unit(D - N * (D @ N)); L = rng.uniform(.0040, .0076) * (1 - .35 * t); lift = rng.uniform(.06, .22); P = [p - N * .0002]; bend = rng.normal(0, .25)
        for k in (.33, .67, 1): q = p + D * L * k + np.cross(N, D) * bend * L * k * k * .3; c, m = near(q); P.append(c + N * (.0002 + L * lift * k * (1.3 - k)))
        S = unit(np.cross(N, D)); wd = rng.uniform(.00005, .00009); B.strip(P, [S] * 4, [wd, wd, wd * .7, 0], *FLAT, .02, .98, {'head': 1}, [unit(N + D * .2)] * 4)
B.make('brows')
# --- lashes: along the edge of each lid, found by looking out from the middle of the eye
H = Mesh()
for s, S_ in ((1, '_l'), (-1, '_r')):
    e = np.array(rig.data.bones['eye' + S_].head_local); 
    for up, num, L0 in ((1, 190, .0060), (-1, 60, .0026)):
        E = []
        for az in np.linspace(-46, 50, 60):
            for el in np.arange(0, 45, .4):
                a, b = math.radians(az), math.radians(el * up); d = np.array((s * math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))); h = tree.ray_cast(Vector(e), Vector(d))
                if h[0] is not None and h[3] < .0175: E.append((az, el * up, h[3])); break
        E = np.array(E); 
        if len(E) < 9: print('no lid edge', S_, up, len(E)); continue
        E[:, 1] = np.convolve(np.pad(E[:, 1], 3, mode='edge'), np.ones(7) / 7, 'valid'); lo, hi = E[0, 0] + 5, E[-1, 0] + (3 if up > 0 else -4)
        if up < 0:  # the wet line where the lid meets the eye: it catches the light
            az = np.linspace(E[0, 0] + 9, E[-1, 0] - 3, 22); el = np.interp(az, E[:, 0], E[:, 1]); R_ = []; thin_ = np.sin(np.linspace(0, np.pi, 22)) ** .55
            for q_, r_ in ((-.4, .01268), (.7, .01262), (1.7, .01246)): a, b = np.radians(az), np.radians(el + .2 + (q_ - .2) * thin_); R_.append(e + np.stack([s * np.sin(a) * np.cos(b), -np.cos(a) * np.cos(b), np.sin(b)], 1) * r_)
            for j in range(2):
                for i in range(21): k = len(TE.v); up_n = unit(np.array((0, -.72, .70))); TE.v += [R_[j][i], R_[j][i + 1], R_[j + 1][i + 1], R_[j + 1][i]]; TE.f.append((k, k + 1, k + 2, k + 3) if s > 0 else (k + 3, k + 2, k + 1, k)); TE.uv += [(.050, .06)] * 4; TE.w += [rimw(TE.v[-4 + c_], -1, S_) for c_ in range(4)]; TE.n += [up_n] * 4
        for i in range(num):
            t = (i + rng.uniform(-.4, .4)) / num; az = lo + (hi - lo) * t; el = np.interp(az, E[:, 0], E[:, 1]) + up * (rng.uniform(-.5, .7) if up > 0 else rng.uniform(-1.6, -.6)); a, b = math.radians(az), math.radians(el); d = np.array((s * math.sin(a) * math.cos(b), -math.cos(a) * math.cos(b), math.sin(b))); 
            c, _ = near(e + d * .0152); q = c - e; p = c; L = L0 * rng.uniform(.75, 1.1) * (.62 + .5 * t) ; fan = s * (az / 50) * .75 + s * .10; clump = .30 * math.sin(i * .9) * rng.uniform(.4, 1) + rng.normal(0, .06); D0 = unit(np.array((fan + clump, -1.0, -.05) if up > 0 else (fan + clump, -.80, -.62))); P = [p + D0 * -.0004]
            for k in (.35, .7, 1): P.append(p + D0 * L * k + np.array((0, .15 * k * k * L, up * L * ((-.24 * k + .84 * k * k) if up > 0 else (.08 * k + .30 * k * k)))))
            sd = unit(np.cross(D0, (0, 0, 1.))); wd = rng.uniform(.00009, .00014) * (1 if up > 0 else .60); H.strip(P, [sd] * 4, [wd, wd * .9, wd * .6, 0], *LASH, .02, .98, rimw(c, up, S_), [unit(np.array((0, -.6, .8)))] * 4)
H.make('lashes'); TE.make('tears')
# --- the cut: a crown from which it all grows; longest on top, short at the sides, shorter still at the nape
CROWN = np.array((.012, .035, 1.795))
def length(p): x, y, z = abs(p[0]), p[1], p[2]; top = smooth(1.735, 1.772, z); side = .0045 + .0075 * smooth(1.655, 1.735, z); return (side * (1 - top) + (.019 + .009 * smooth(-.02, -.10, y)) * top)
def flow(p, N): 
    d = p - CROWN; top = smooth(1.735, 1.775, p[2]); d = unit(d) * (1 - .55 * top) + np.array((-.38, -.85, 0)) * top * smooth(.05, -.02, p[1]); d = d + np.array((0, 0, -.9)) * (1 - top) + np.array((0, .25, 0)) * (1 - top) * (p[1] > -.05); return unit(d - N * (d @ N))
cand = []; A_ = np.array([p.area for p in sk.data.polygons]); cen = np.array([p.center for p in sk.data.polygons]); dens = hairline.scalp(cen, .002, -.001); uvc = np.empty(len(sk.data.loops) * 2); sk.data.uv_layers[0].data.foreach_get('uv', uvc); cnt = np.array([p.loop_total for p in sk.data.polygons]); own_ = np.repeat(np.arange(len(cnt)), cnt); uvc = np.stack([np.bincount(own_, uvc.reshape(-1, 2)[:, k_]) / cnt for k_ in (0, 1)], 1); dens = dens * ~hairline.on_ear(cen, (uvc[:, 0] * 2 % 1 > .79) & (uvc[:, 1] > .5)); pick = rng.choice(len(A_), 110000, p=A_ * dens / (A_ * dens).sum()); C = {}; T, U = Mesh(), Mesh()
def free(p, r):
    k = tuple(np.floor(p / .008).astype(int)); 
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                for q in C.get((k[0] + a, k[1] + b, k[2] + c), ()):
                    if np.linalg.norm(q - p) < r: return False
    C.setdefault(k, []).append(p); return True
for i in pick:
    v = co[F[i]]; a = rng.dirichlet(np.ones(len(v))); p = a @ v; L = length(p); 
    if hairline.scalp(p[None], .0015, -.0015)[0] < .5 or not free(p, (.0013 + .072 * L) * (1.25 - .25 * hairline.scalp(p[None], .010, -.008)[0])): continue
    fade_ = hairline.fade(p[None])[0]
    if rng.random() > smooth(.12, .7, fade_): continue
    L *= .45 + .55 * fade_; N = smoothn(p); D = flow(p, N); D = unit(D + np.cross(N, D) * rng.normal(0, .28)); top = smooth(1.735, 1.772, p[2]); lift = (.42 + rng.normal(0, .16)) * top + (.30 + rng.normal(0, .08)) * (1 - top); L *= rng.uniform(.8, 1.15); edge = hairline.scalp(p[None], .008, -.006)[0]; L *= .34 + .66 * edge
    k = 4 if top > .5 else 3; P, NN, SS = [], [], []; X = unit(np.cross(D, N)); 
    for j in range(k):
        t = j / (k - 1); q = p + D * L * t; c, m = near(q); h = L * lift * (t * 1.35 - .55 * t * t) - .0004; P.append(c + N * h); NN.append(unit(N + D * (.25 * t - .1) + X * rng.normal(0, .10))); SS.append(unit(X + N * 0))
    w = (.0036 + .15 * L) * (.55 + .45 * fade_) * rng.uniform(.8, 1.2) * (.6 + .4 * edge); c = rng.integers(0, 6) if L > .010 else rng.integers(6, 12); tilt = rng.normal(0, .35); SS = [unit(x * math.cos(tilt) + n_ * math.sin(tilt)) for x, n_ in zip(SS, NN)]
    low = p[2] < np.interp(p[1], [-.125, -.095, -.076, -.064, -.050, .030, .060, .10], [1.722, 1.702, 1.664, 1.618, 1.610, 1.610, 1.614, 1.618]); (U if low else T).strip(P, SS, [w, w, w * .95, w * .9][:k], c / 12.4, (c + 1) / 12.4, 0, 1, {'head': 1}, NN)
# single hairs along the line where it begins, so that no edge shows
line_ = A_ * dens * (hairline.scalp(cen, .003, .006) * (1 - hairline.scalp(cen, .003, -.010)) + 1e-6); n = 0
for i in rng.choice(len(A_), 16000, p=line_ / line_.sum()):
    v = co[F[i]]; p = rng.dirichlet(np.ones(len(v))) @ v; inn = hairline.scalp(p[None], .0025, .0005)[0]; deep = hairline.scalp(p[None], .003, -.007)[0]
    if inn * (1 - deep) * min(1, 1.6 * hairline.fade(p[None])[0]) < rng.random() * .9 or n > 2200: continue
    n += 1; N = smoothn(p); D = flow(p, N); D = unit(D + np.cross(N, D) * rng.normal(0, .35)); top = smooth(1.735, 1.772, p[2]); L = length(p) * rng.uniform(.45, .9) * (.4 + .6 * hairline.fade(p[None])[0]); lift = .34 + .12 * top; P = []; X = unit(np.cross(D, N))
    for t in (0, .5, 1): q = p + D * L * t; c, m = near(q); P.append(c + N * (L * lift * (t * 1.35 - .55 * t * t) - .0002))
    wd = rng.uniform(.00011, .00018); low = p[2] < np.interp(p[1], [-.125, -.095, -.076, -.064, -.050, .030, .060, .10], [1.722, 1.702, 1.664, 1.618, 1.610, 1.610, 1.614, 1.618]); (U if low else T).strip(P, [X] * 3, [wd, wd * .9, 0], *FLAT, .02, .98, {'head': 1}, [unit(N + D * .15)] * 3)
if not U.v: p = co[int(np.argmin(np.abs(co - (0, .07, 1.62)).sum(1)))]; U.strip([p, p + (0, .001, -.002)], [np.array((1., 0, 0))] * 2, [.0001, 0], *FLAT, .02, .98, {'head': 1}, [np.array((0, 1., 0))] * 2)  # nothing but stubble shows under the cap: one hair, so that the piece exists
T.make('hair'); U.make('hair_low')
exec(open(os.path.join(HERE, 'hairdo.py')).read())
# --- the picture of the tufts: 12 cards side by side, root at the bottom; r tone, g height, a cover. The last strip is plain, for single hairs
W, Hh = 1024, 512; tone = np.zeros((Hh, W), np.float32); cov = np.zeros((Hh, W), np.float32); hh = np.zeros((Hh, W), np.float32); cw = W / 12.4; yy = np.arange(Hh)
for c in range(12):
    n = 22 if c < 6 else 18
    for i in range(n):
        x0 = rng.uniform(.08, .92); beg = rng.uniform(0, .16) * Hh; end = rng.uniform(.62, 1.0) * (1 - .30 * abs(x0 - .5)); con = rng.uniform(-.10, .18) * (.5 - x0) * 1.6 + rng.normal(0, .05); wv = rng.normal(0, .025); ph = rng.uniform(0, 6); wd = rng.uniform(1.1, 1.9); tn = rng.uniform(.66, 1); z_ = rng.random()
        for y in yy[int(beg):int(end * Hh)]:
            t = y / Hh; x = (c + x0 + con * t * t + wv * math.sin(t * 4 + ph)) * cw; r = wd * (1 - .75 * (t / end) ** 3); a = int(x) - 2
            for q in range(max(a, int(c * cw) + 1), min(a + 6, int((c + 1) * cw) - 1)):
                k = np.clip(r + .5 - abs(q + .5 - x), 0, 1)
                if k > 0 and (z_ >= hh[y, q] or cov[y, q] < .5): tone[y, q] = tn * (.80 + .20 * t) * (1 - .25 * abs(q + .5 - x) / r); hh[y, q] = z_
                cov[y, q] = max(cov[y, q], k)
tone[:, int(12 * cw) + 1:] = .8; tone[:, int(.984 * W):] = .30; cov[:, int(12 * cw) + 1:] = 1
full = f.spread(tone[..., None], cov > .02, 12)[..., 0]; f.write(TEX + '/hair.png', np.dstack([full, full, full, cov])); 
save('hair')
