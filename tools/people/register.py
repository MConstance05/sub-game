# register.py: where each point of our head lies on MakeHuman's man, whose skin pictures (CC0) give the broad colours of the face.
# Landmarks were read from straight pictures of both heads (t_heads.py), 0.2 mm a pixel, eye height at row 750.
from common import *
import mh
from mathutils.bvhtree import BVHTree
FRONT = dict(outer=((400,757),(430,762)), inner=((550,772),(568,768)), upper=((470,724),(490,735)), lower=((465,790),(490,786)), crease=((468,708),(490,718)), bag=((470,830),(490,825)),
    tip=((650,930),(650,945)), wing=((560,965),(578,960)), base=((650,988),(650,997)), corner=((488,1135),(524,1110)), line=((600,1122),(610,1098)), cupid=((650,1088),(650,1066)), lip=((650,1178),(650,1152)),
    fold=((650,1205),(650,1180)), chin=((650,1290),(650,1235)), glabella=((650,650),(650,655)), bridge=((650,760),(650,765)), forehead=((650,450),(650,470)), brow=((480,650),(495,665)), tail=((390,680),(415,690)), cheek=((470,900),(490,900)), temple=((290,600),(325,610)), jaw=((390,1200),(415,1170)), side=((330,950),(365,940)))
SIDE = dict(top=((705,725),(658,735)), lobe=((645,990),(628,975)), tragus=((640,870),(608,865)), rim=((775,820),(728,820)), angle=((520,1230),(500,1200)), crown=((700,200),(620,250)), back=((1150,630),(1080,650)), nape=((980,1200),(955,1150)), high=((900,450),(840,470)), front=((420,500),(400,520)))
def ray(t, o, d):
    h = t.ray_cast(Vector(o), Vector(d)); assert h[0] is not None, o; return np.array(h[0])
def marks(t, eye, k):
    P = []
    for a in FRONT.values():
        u, w = a[k]; x = (u - 650) * 2e-4; z = eye[2] - (w - 750) * 2e-4
        for s in ((1,) if abs(x) < 1e-6 else (1, -1)): P.append(ray(t, (x * s, -1, z), (0, 1, 0)))
    for a in SIDE.values():
        u, w = a[k]; y = eye[1] + .08 + (u - 650) * 2e-4; z = eye[2] - (w - 750) * 2e-4
        for s in (1, -1): P.append(ray(t, (s, y, z), (-s, 0, 0)))
    return np.array(P)
class Warp:  # thin plate spline in space, r as the kernel
    def __init__(s, a, b, stiff=1e-4):
        n = len(a); K = np.linalg.norm(a[:, None] - a[None], axis=2) + np.eye(n) * stiff; Q = np.c_[np.ones(n), a]; M = np.block([[K, Q], [Q.T, np.zeros((4, 4))]])
        s.w = np.linalg.solve(M, np.r_[b, np.zeros((4, 3))]); s.a = a
    def __call__(s, p):
        o = np.empty((len(p), 3))
        for i in range(0, len(p), 100000): q = p[i:i + 100000]; o[i:i + 100000] = np.linalg.norm(q[:, None] - s.a[None], axis=2) @ s.w[:-4] + np.c_[np.ones(len(q)), q] @ s.w[-4:]
        return o
class Skin:
    def __init__(s, co, faces, eye):
        v, vt, f, ft, grp = mh.man(); k = [i for i, g in enumerate(grp) if g == 'body']; idx = sorted({i for a, g in zip(f, grp) if g == 'joint-l-eye' for i in a}); e = v[idx].mean(0)
        s.v, s.vt = v, vt; s.tri = []; s.uv = []
        for i in k:
            a, b = f[i], ft[i]; s.tri += [(a[0], a[1], a[2])] + ([(a[0], a[2], a[3])] if len(a) > 3 else []); s.uv += [(b[0], b[1], b[2])] + ([(b[0], b[2], b[3])] if len(a) > 3 else [])
        s.tri = np.array(s.tri); s.uv = np.array(s.uv)
        # not the insides of mouth, nose and eyes: only what can be seen from outside
        full = BVHTree.FromPolygons(v.tolist(), s.tri.tolist()); A, B, G = (v[s.tri[:, j]] for j in range(3)); c = (A + B + G) / 3; nn = np.cross(B - A, G - A); nn /= np.linalg.norm(nn, axis=1, keepdims=True) + 1e-12; rng = np.random.default_rng(1); D = rng.normal(size=(24, 3)); D /= np.linalg.norm(D, axis=1, keepdims=True); see = np.zeros(len(c)); up = np.zeros(len(c))
        for d in D: 
            for i in np.where((nn @ d > .2) & (c[:, 2] > .60))[0]: up[i] += 1; see[i] += full.ray_cast(Vector(c[i] + d * 2e-4), Vector(d), .12)[0] is None
        ok = see > .45 * np.maximum(up, 1); s.tri, s.uv = s.tri[ok], s.uv[ok]; s.t = BVHTree.FromPolygons(v.tolist(), s.tri.tolist())
        s.warp = Warp(marks(BVHTree.FromPolygons(co.tolist(), faces), np.array(eye), 0), marks(s.t, e, 1))
    def places(s, p):  # uv on the skin picture, and how far off the surface
        q = s.warp(p); F = np.empty(len(q), int); C = np.empty((len(q), 3)); D = np.empty(len(q))
        for i, r in enumerate(q.tolist()): a, _, F[i], D[i] = s.t.find_nearest(r); C[i] = a
        A, B, G = (s.v[s.tri[F, j]] for j in range(3)); e0, e1, e2 = B - A, G - A, C - A; d = lambda x, y: (x * y).sum(1)
        a, b, c, x, y = d(e0, e0), d(e0, e1), d(e1, e1), d(e2, e0), d(e2, e1); n = a * c - b * b + 1e-20; u = (c * x - b * y) / n; w = (a * y - b * x) / n
        return s.vt[s.uv[F, 0]] * (1 - u - w)[:, None] + s.vt[s.uv[F, 1]] * u[:, None] + s.vt[s.uv[F, 2]] * w[:, None], D
def picture(path):
    im = bpy.data.images.load(path); w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(h, w, 4)[..., :3]
def sample(a, uv):
    h, w = a.shape[:2]; x = np.clip(uv[:, 0] * w - .5, 0, w - 1.001); y = np.clip(uv[:, 1] * h - .5, 0, h - 1.001); i, j = x.astype(int), y.astype(int); f, g = (x - i)[:, None], (y - j)[:, None]
    return (a[j, i] * (1 - f) + a[j, i + 1] * f) * (1 - g) + (a[j + 1, i] * (1 - f) + a[j + 1, i + 1] * f) * g
SKIN = DOWN + '/packs/makehuman_system_assets/skins/young_caucasian_male2/young_lightskinned_male_diffuse2.png'
