# refine.py: the last change of form of head and neck: one smooth field, laid over everything that sits there (skin, hair, eyes, teeth, helmet, collar) when it is exported.
# So sizes can be corrected without painting anything anew. Sizes: t_measure.py. Places are those of the untouched figure of body.py, in metres; left = +x
from common import *
from register import Warp
HEAD, NECK, AXIS, FROM = .952, .925, -.024, 1.525  # the sculpture's head is that much too large for a man of this height, and its neck too thick
def throat(p):  # the two muscles from behind the ear to the pit of the throat, the hollow before and behind them, the larynx and the pit
    x, y, z = p[:, 0], p[:, 1], p[:, 2]; r = np.hypot(x, y - AXIS) + 1e-9; a = np.degrees(np.arctan2(np.abs(x), -(y - AXIS))); m = 14 + (z - 1.462) / .138 * 88; g = lambda v, w: np.exp(-(v / w) ** 2)
    in_ = smooth(1.440, 1.462, z) * (1 - smooth(1.540, 1.580, z)) * (1 - smooth(.085, .105, r)); d = .0030 * g(a - m, 9.5) - .0022 * g(a - m + 21, 9) * smooth(1.462, 1.485, z) - .0013 * g(a - m - 22, 10); d = d * np.where(x > 0, 1, .88); mid = .0050 * g(z - 1.516, .010) * g(a, 10) + .0012 * g(z - 1.500, .007) * g(a, 9) - .0034 * g(z - 1.463, .008) * g(a, 12)
    d = (d + mid) * in_; o = p.copy(); o[:, 0] += x / r * d; o[:, 1] += (y - AXIS) / r * d; return o
def size(p):
    x, y, z = p[:, 0], p[:, 1], p[:, 2]; up = smooth(1.450, 1.515, z + .35 * np.clip(y, -.10, .06)); k = NECK + (HEAD - NECK) * smooth(1.535, 1.60, z - .25 * np.clip(y + .02, -.09, .06)); k = 1 + (k - 1) * up; far = 1 - smooth(.095, .20, np.hypot(x, y - AXIS)) * (1 - smooth(1.50, 1.56, z)); k = 1 + (k - 1) * far
    return np.stack([x * k, AXIS + (y - AXIS) * k, np.where(z > FROM, FROM + (z - FROM) * HEAD, z)], 1)
# place on the surface, and where it goes from there, in millimetres; both sides alike
E_ = (-2.0, .7, 0)
FACES = {'a': [
 *(((.0348 + a, y, 1.6727 + b), E_) for a, y, b in ((0, -.129, 0), (0, -.112, 0), (0, -.1435, 0), (.0152, -.131, -.001), (-.0148, -.140, -.002), (0, -.144, .0065), (0, -.143, -.0075), (.009, -.142, .005), (-.009, -.144, .004), (0, -.146, .012), (0, -.143, -.015))),  # the eyes move as a whole
 ((.030, -.1515, 1.6930), (-1.8, -.8, -1.6)), ((.050, -.137, 1.6890), (-2.0, -.6, -1.2)), ((.013, -.152, 1.690), (-.8, -.5, -2.8)), ((0, -.153, 1.693), (0, -.3, 0)),  # brows
 ((.0070, -.158, 1.664), (-1.1, -.9, 0)), ((0, -.158, 1.664), (0, -1.4, 0)), ((.0085, -.166, 1.640), (-2.0, .3, .3)), ((.0060, -.163, 1.650), (-1.3, 0, 0)), ((0, -.172, 1.638), (0, -.4, .8)), ((.0180, -.150, 1.630), (-2.3, 0, .3)), ((.0150, -.156, 1.634), (-2.2, 0, .3)), ((0, -.160, 1.6251), (0, 0, .6)),  # nose
 ((.0324, -.144, 1.5960), (-4.0, -.6, 1.1)), ((.017, -.156, 1.598), (-1.7, 0, .2)), ((0, -.163, 1.598), (0, .5, -.75)), ((.010, -.160, 1.598), (-.6, .4, .85)), ((0, -.161, 1.606), (0, .5, -.5)), ((.014, -.156, 1.606), (-1.2, .5, -.5)), ((0, -.161, 1.590), (0, .6, .6)), ((.014, -.155, 1.590), (-1.2, .6, .5)), ((.0420, -.133, 1.598), (-4.6, 0, 0)), ((.032, -.141, 1.612), (-2.6, 0, 0)), ((0, -.158, 1.581), (0, .3, 0)),  # mouth
 ((0, -.156, 1.563), (0, -.8, -.8)), ((.018, -.150, 1.562), (-1.6, -.4, -.8)), ((.030, -.137, 1.562), (-4.2, 0, -.4)), ((.045, -.116, 1.572), (-6.2, 0, 0)), ((.056, -.095, 1.580), (-7.2, 0, 0)), ((.066, -.072, 1.588), (-6.6, 0, -.4)), ((0, -.120, 1.547), (0, 0, 0)), ((.020, -.105, 1.548), (-1.5, 0, 0)), ((.045, -.075, 1.555), (-4.0, 0, 0)),  # chin and jaw
 ((.0705, -.080, 1.605), (-7.4, 0, 0)), ((.060, -.108, 1.605), (-8.0, .5, 0)), ((.070, -.080, 1.628), (-5.6, 0, 0)), ((.057, -.118, 1.628), (-5.0, .9, 0)), ((.062, -.050, 1.565), (-2.5, 0, 0)), ((.064, -.030, 1.560), (0, 0, 0)), ((.071, -.045, 1.60), (-3.0, 0, 0)),
 ((.074, -.075, 1.660), (-.6, 0, 0)), ((.060, -.115, 1.655), (.6, -1.9, .2)), ((.042, -.136, 1.648), (-1.2, -1.0, 0)), ((.074, -.085, 1.700), (-2.5, .4, 0)), ((.062, -.120, 1.705), (-1.0, .4, 0)),  # cheekbones and temples
], 'none': []}
# no face is the same on both sides: small differences, given for one side only
UNEVEN = [((.0324, -.144, 1.5960), (.3, 0, -.5)), ((-.0324, -.144, 1.5960), (0, 0, .35)), ((.030, -.1515, 1.6930), (0, 0, .7)), ((.050, -.137, 1.6890), (0, 0, .8)), ((-.030, -.1515, 1.6930), (0, 0, -.4)), ((0, -.172, 1.638), (.7, 0, 0)), ((0, -.158, 1.655), (.4, 0, 0)), ((0, -.156, 1.563), (-.8, 0, 0)), ((.066, -.072, 1.588), (1.0, 0, 0)), ((-.060, -.115, 1.655), (.6, 0, .3))]
STILL = [(0, -.150, 1.720), (.040, -.138, 1.725), (0, -.125, 1.765), (.060, -.085, 1.760), (.080, -.040, 1.720), (.080, .010, 1.720), (.083, -.040, 1.670), (.082, -.035, 1.640), (.095, -.015, 1.660), (.070, -.020, 1.620), (0, -.035, 1.812), (0, .055, 1.70), (.050, .035, 1.70), (0, .025, 1.58), (.050, .0, 1.58), (0, -.100, 1.530), (.045, -.050, 1.525), (0, -.080, 1.48), (.080, 0, 1.48), (0, .05, 1.48), (0, -.02, 1.62), (0, 0, 1.70)]
def points(name):
    a, b = [], []
    for p, v in FACES[name] + [(q, (0, 0, 0)) for q in STILL]:
        for s in ((1, -1) if p[0] else (1,)): a.append((p[0] * s, *p[1:])); b.append((v[0] * s * 1e-3, v[1] * 1e-3, v[2] * 1e-3))
    for p, v in UNEVEN if name != 'none' else (): i = int(np.argmin(((np.array(a) - p) ** 2).sum(1))); b[i] = tuple(np.array(b[i]) + np.array(v) * 1e-3)
    return np.array(a), np.array(b)
_w = {}
def warp(p, name=os.environ.get('FACE', 'a')):
    p = np.asarray(p, float); o = p.copy(); k = p[:, 2] > 1.40
    if not k.any(): return o
    q = p[k]
    if FACES[name]:
        if name not in _w: a, b = points(name); _w[name] = Warp(a, b)
        far = smooth(1.47, 1.53, q[:, 2]) * (1 - smooth(.02, .06, q[:, 1])) * (1 - smooth(1.77, 1.82, q[:, 2])); q = q + _w[name](q) * far[:, None]
    o[k] = size(throat(q)); return o
def lay(objects, rig):  # over the meshes, and the bones with them
    for o in objects:
        w = verts(o); n = warp(w)
        if np.abs(n - w).max() > 1e-7: M = np.linalg.inv(np.array(o.matrix_world)); put(o, n @ M[:3, :3].T + M[:3, 3])
    active(rig); bpy.ops.object.mode_set(mode='EDIT')
    for b in rig.data.edit_bones: b.use_connect = False
    E = {b.name: (np.array(b.head), np.array(b.tail), b.matrix.copy()) for b in rig.data.edit_bones}
    for n, (h, t, m) in E.items():
        if h[2] > 1.40: b = rig.data.edit_bones[n]; h2 = warp(h[None])[0]; b.head = h2; b.tail = h2 + (t - h); 
    bpy.ops.object.mode_set(mode='OBJECT')
