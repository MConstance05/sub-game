# t_build.py: the builds in clay, bare and dressed, beside today's -> pictures/base/build_<share>_<view>.jpg
from common import *; import clay, refine, shapes
empty(); D = {**take('hair', 'skin', 'skeleton'), **take('painted_gear', 'boots'), **take('painted_work', 'overall', 'slacks', 'hardhat')}; rig = D.pop('skeleton'); refine.lay(D.values(), rig); R_ = {b.name: np.array(b.head_local) for b in rig.data.bones}; F_ = {n: shapes.build(n, R_) for n in shapes.BUILDS}; BN = [b.name for b in rig.data.bones]
g = clay.mat('grey', (.42, .42, .42), .6); clay.setup((560, 1000), samples=16, key=-40); base = {}
for n, o in D.items():
    o.data.materials.clear(); o.data.materials.append(g); m = o.data; gi = [BN.index(q.name) if q.name in BN else -1 for q in o.vertex_groups]; B, W = np.zeros((len(m.vertices), 4), int), np.zeros((len(m.vertices), 4))
    for i, v in enumerate(m.vertices):
        for k, (w, b) in enumerate(sorted(((q.weight, gi[q.group]) for q in v.groups if gi[q.group] >= 0), reverse=True)[:4]): B[i, k] = b; W[i, k] = w
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9); p = verts(o); base[n] = p, {k: f(p, shapes.shares(BN, B, W)) for k, f in F_.items()}
for label, k in (('lean', dict(heavy=-.45)), ('now', {}), ('heavy', dict(heavy=1)), ('woman', dict(woman=1)), ('stout', dict(woman=1, heavy=.6))):
    for n, o in D.items(): M = np.linalg.inv(np.array(o.matrix_world)); q = base[n][0] + sum((base[n][1][j] * a for j, a in k.items()), 0 * base[n][0]); put(o, q @ M[:3, :3].T + M[:3, 3])
    for dress, on in (('a', ('skin',)), ('b', ('skin', 'overall', 'slacks', 'boots', 'hardhat'))):
        for n, o in D.items(): o.hide_render = n not in on
        for v, az in (('0', 0), ('1', 60)): clay.shot(PICS + f'/base/build_{label}_{dress}{v}.jpg', (0, 0, .93), .98, az, 0)
