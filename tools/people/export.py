# export.py: all painted pieces as plain lists for pack.mjs, in the game's axes (right +x, up +y, forward -z). -> parts.json, parts.bin
from common import *
import eyes, mouth, refine
PARTS = ['face', 'hands', 'arms', 'hair', 'hair_low', 'jersey', 'trousers', 'shirt', 'vest', 'helmet', 'goggles_up', 'goggles_down', 'belt', 'radio', 'boots', 'gloves', 'tool', 'overall', 'slacks', 'white', 'kapok', 'armour', 'hardhat', 'cap', 'combat', 'tape', 'pouches', 'chains', 'marks', 'shades', 'names', 'silver', 'rolled', 'bosun', 'hair_part', 'hair_curl', 'hair_back', 'bun', 'braid', 'moustache', 'beard']; HAIRS = PARTS[34:]
WORK_ = PARTS[17:34]  # the clothes and the equipment of the other jobs, on a sheet of their own
TINT = dict(gloves=7, rolled=1, jersey=1, vest=2, helmet=3, hair=5, hair_low=5, **{n: 5 for n in HAIRS}, brows=5, lashes=5, overall=1, white=1, names=1, tape=1, slacks=6, kapok=2, armour=2, marks=2, hardhat=3, cap=3, combat=3); LIFT = .0225  # the soles, under the bare foot
empty(); D = {}
for f in ('hair', 'painted_cloth', 'painted_gear', 'painted_work'):
    for n, o in take(f).items(): D.setdefault(n.split('.')[0], o)
D.update({n: o for n, o in take('headgear', 'lens_up', 'lens_down').items()}); rig = D.pop('skeleton'); TUCK = {}
from mathutils.bvhtree import BVHTree
import bmesh, solid as sd
q = bmesh.new(); q.from_mesh(D['vest'].data); l = q.faces.layers.int['paint']; gone = [p for p in q.faces if p[l] == sd.PAINT_ORDER.index('label')]; print('letters taken off the vest:', len(gone), 'faces'); bmesh.ops.delete(q, geom=gone, context='FACES'); q.to_mesh(D['vest'].data); q.free()  # which letters somebody wears is chosen in the game (marks)
def tuck(o, over, gap=.0035):  # how far the cloth of the overall goes in when a vest is worn over it: straight into the body until it lies under the vest
    t = BVHTree.FromPolygons(verts(over).tolist(), [list(p.vertices) for p in over.data.polygons]); v, n = verts(o), normals(o); a = np.zeros(len(v))
    for i, (p, m) in enumerate(zip(v, n)):
        if not 1.0 < p[2] < 1.56: continue
        c = np.array((np.clip(p[0], -.10, .10), np.clip(p[1], -.03, .05), min(p[2], 1.42))); d = p - c; l = np.linalg.norm(d); d /= l; h = t.ray_cast(Vector(c), Vector(d), .4)
        if h[0] is not None and l - h[3] < .045 and abs(p[0]) < .215: deep = .016 * float(smooth(.195, .168, abs(p[0])) * smooth(1.41, 1.37, p[2]) * smooth(1.09, 1.13, p[2])) + .010 * float(smooth(.095, .075, abs(p[0])) * smooth(1.18, 1.12, p[2]) * (p[1] < 0)); a[i] = np.clip(l - h[3] + gap + max(deep, .0045 * float(smooth(1.18, 1.12, p[2])), .003 * float(smooth(.13, .16, abs(p[0])))), 0, .05) / max(.35, abs(m @ d))  # well inside the vest it goes deeper: the vest and the cloth do not bend alike when the arms go up
    a = np.maximum(a, .020 * smooth(.185, .165, np.abs(v[:, 0])) * smooth(1.42, 1.38, v[:, 2]) * smooth(1.075, 1.095, v[:, 2]))  # also where a slit of the vest let the ray through
    e = edges(o); wide = a.copy()
    for _ in range(4): wide = np.maximum(wide, np.maximum.reduceat(np.r_[wide[e[:, 1]], wide[e[:, 0]]][(k := np.argsort(np.r_[e[:, 0], e[:, 1]], kind='stable'))], np.searchsorted(np.r_[e[:, 0], e[:, 1]][k], np.arange(len(v)))) * .76)
    print(o.name, 'goes in by at most', wide.max().round(4), 'at', (wide > 0).sum(), 'points'); wide *= smooth(1.462, 1.440, v[:, 2]); root = np.arange(len(v))  # and the collar, a piece of its own, lies on top of the vest with its points
    while True:
        r = np.minimum(root[e[:, 0]], root[e[:, 1]]); new = root.copy(); np.minimum.at(new, e[:, 0], r); np.minimum.at(new, e[:, 1], r)
        if (new == root).all(): break
        root = new
    for c in np.unique(root):
        k = root == c
        if v[k, 2].min() > 1.36 and v[k, 2].max() > 1.49: wide[k] = 0; print('collar', k.sum(), 'points stay outside')
    return np.clip(wide, 0, .045)
TUCK['overall'] = tuck(D['overall'], D['vest']); v_ = verts(D['boots']); TUCK['boots'] = .000225 * 200 * smooth(.090, .116, v_[:, 2])  # the shaft gives way under straight trousers
a_, b_ = (np.array(rig.data.bones[n].head_local) for n in ('lowerarm_l', 'hand_l')); v_, n_ = (q * np.where(verts(D['gloves'])[:, :1] < 0, (-1, 1, 1), 1) for q in (verts(D['gloves']), normals(D['gloves']))); u_ = (b_ - a_) / np.linalg.norm(b_ - a_); w_ = v_ - b_; w_ = w_ - (w_ @ u_)[:, None] * u_; TUCK['gloves'] = .007 * ((w_ * n_).sum(1) > 0) * smooth(-.005, -.022, (v_ - b_) @ (b_ - a_) / np.linalg.norm(b_ - a_))  # and the end of the glove under the cuff
BN = [b.name for b in rig.data.bones]; names = [b.name for b in rig.data.bones]
for s in ('_l', '_r'):
    at = rig.data.bones['eye' + s].head_local
    for n, o, b in (('eye' + s, eyes.eye('eye' + s, at, 1 if s == '_l' else -1), 'eye' + s), ('socket' + s, eyes.socket('socket' + s, at, 1 if s == '_l' else -1), 'head')): g = o.vertex_groups.new(name=b); g.add(range(len(o.data.vertices)), 1., 'REPLACE'); D[n] = o
D['mouth'] = mouth.make(); bpy.context.view_layer.update()
def pale(o):  # where skin stays light on everybody: the palms and the inner side of the fingers, and half as much the lips. 0 to 255
    v, n = verts(o), normals(o); s = np.c_[np.where(v[:, 0] < 0, -1., 1.), np.ones((len(v), 2))]; v, n = v * s, n * s; J = {k: np.array(rig.data.bones[k + '_l'].head_local) for k in ('hand', 'index_01', 'pinky_01', 'middle_01')}; out = np.cross(J['middle_01'] - J['hand'], J['pinky_01'] - J['index_01']); out /= np.linalg.norm(out); th = np.array(rig.data.bones['thumb_02_l'].head_local); out = out * np.sign((th - J['hand']) @ out)
    k = smooth(-.15, .45, n @ out) * smooth(-.015, .03, (v - J['hand']) @ (J['middle_01'] - J['hand']) / np.linalg.norm(J['middle_01'] - J['hand'])) * (v[:, 0] > .30) * (v[:, 2] < 1.1); lips = .5 * np.exp(-((v[:, 2] - 1.5975) / .0080) ** 4) * np.exp(-(v[:, 0] / .0265) ** 4) * (v[:, 1] < -.128)
    return np.maximum(k, lips) * .045 / 200 * 255
TUCK['skin'] = pale(D['skin']); refine.lay(D.values(), rig); bpy.context.view_layer.update(); game = lambda a: np.stack([-a[:, 0], a[:, 2], a[:, 1]], 1)
def few(g):  # the game keeps four bones for a point. On the breast five or six pull a little; if the smallest were simply left out, two neighbouring points would lose different ones, and a pocket or a name tape tore there when an arm went up. So the small ones are handed on evenly
    g = dict(g); m = min(g.get('clavicle_l', 0), g.get('clavicle_r', 0))
    if m: g['clavicle_l'] -= m; g['clavicle_r'] -= m; g['spine_03'] = g.get('spine_03', 0) + 2 * m
    for s_ in ('_l', '_r'):
        for u in ('upperarm', 'upperarm_twist'):
            m = min(g.get('spine_01', 0), g.get(u + s_, 0))
            if m: g['spine_01'] -= m; g['spine_02'] = g.get('spine_02', 0) + m; g[u + s_] -= m; g['clavicle' + s_] = g.get('clavicle' + s_, 0) + m
    return g
def piece(name, o, mat, part, tint):
    m = o.data; m.calc_loop_triangles(); n = len(m.loops); tri = np.empty(len(m.loop_triangles) * 3, int); m.loop_triangles.foreach_get('loops', tri); vi = np.empty(n, int); m.loops.foreach_get('vertex_index', vi); co = verts(o); co = game(co) + (0, LIFT, 0); nn = np.empty(n * 3); m.corner_normals.foreach_get('vector', nn); nn = game(nn.reshape(-1, 3)); uv = np.zeros(n * 2)
    if m.uv_layers: m.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2); gi = [BN.index(g.name) if g.name in BN else -1 for g in o.vertex_groups]; B = np.zeros((len(co), 4), np.uint8); W = np.zeros((len(co), 4)); lost = 0
    for i, v in enumerate(m.vertices):
        g_ = {BN[gi[g.group]]: g.weight for g in v.groups if gi[g.group] >= 0}
        if name in WORK_: g_ = few(g_)
        l = sorted(((w, BN.index(n_)) for n_, w in g_.items() if w > .003), reverse=True); lost = max(lost, l[4][0] / sum(w for w, _ in l) if len(l) > 4 else 0); l = l[:4]; s = sum(w for w, _ in l) or 1
        for k, (w, b) in enumerate(l): B[i, k] = b; W[i, k] = w / s
    if name in WORK_ and lost > .03: print('a fifth bone is left out of', name, 'with up to', round(lost, 3))
    key = np.c_[vi, np.round(nn * 400).astype(int), np.round(uv * 16384).astype(int)]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); w8 = np.rint(W * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); K = np.rint(TUCK[name][vi[first]] / .045 * 200).astype(np.uint8) if name in TUCK else np.zeros(len(first), np.uint8); return dict(name=name, K=K, mat=mat, part=part, tint=tint, P=co[vi[first]], N=nn[first], U=uv[first], B=B[vi[first]], W=w8[vi[first]].astype(np.uint8), I=inv[tri])
def steady(o, low, high, out, inner=.16, most=.35, share=.45):  # the collar goes with the chest and a little with the neck, never with the head or an arm; and it stands off the neck a little
    v = verts(o); r = np.hypot(v[:, 0], v[:, 1] + .02); k = smooth(low, high, v[:, 2] + .35 * np.clip(v[:, 1], -.10, .06)) * (1 - smooth(inner - .05, inner, r)); g = {q.index: q.name for q in o.vertex_groups}; W = {}
    for i in np.where(k > 0)[0]:
        w = {g[q.group]: q.weight for q in o.data.vertices[i].groups}; t = sum(w.values()) or 1; nk = min(most * t, share * (w.get('neck_01', 0) + w.get('head', 0))); new = {'neck_01': nk, 'spine_03': t - nk}
        for n in set(w) | set(new): W.setdefault(n, []).append((int(i), w.get(n, 0) * (1 - k[i]) + new.get(n, 0) * k[i]))
    for n, l in W.items():
        q = o.vertex_groups.get(n) or o.vertex_groups.new(name=n)
        for i, w in l: q.add([i], w, 'REPLACE')
    v[:, 0] += v[:, 0] / np.maximum(r, 1e-6) * out * k; v[:, 1] += (v[:, 1] + .02) / np.maximum(r, 1e-6) * out * k; M = np.linalg.inv(np.array(o.matrix_world)); put(o, v @ M[:3, :3].T + M[:3, 3])
def underjaw(o):  # where the chin strap runs the skin goes with the head and the jaw, not with the neck: the strap stays on it
    v = verts(o); q = refine.warp(np.load(os.path.join(WORK, 'chin.npy'))); print('chin strap lies', np.sqrt(((verts(D['helmet'])[:, None] - q[None, ::4]) ** 2).sum(-1)).min(0).max().round(4), 'from its path'); i = np.where((v[:, 2] > 1.40) & (v[:, 2] < 1.70) & (np.abs(v[:, 0]) < .12))[0]; d = np.sqrt(((v[i, None] - q[None]) ** 2).sum(-1)).min(1); k = 1 - smooth(.016, .045, d); K = np.zeros(len(v)); K[i] = k; G = {q.index: q for q in o.vertex_groups}; nk, hd = o.vertex_groups['neck_01'], o.vertex_groups['head']; high = smooth(1.475, 1.505, v[:, 2]) * (np.abs(v[:, 0]) < .10)
    for j in np.where((K > 0) | (high > 0))[0]:  # and nothing up there hangs on the collarbones
        g = {G[q.group].name: q.weight for q in o.data.vertices[j].groups}; c = sum(w for n, w in g.items() if n.startswith('clavicle')); n = g.get('neck_01', 0) + c * high[j]; n, h = n * (1 - K[j]), g.get('head', 0) + n * K[j]; nk.add([int(j)], n, 'REPLACE'); hd.add([int(j)], h, 'REPLACE')
        for m, w in g.items():
            if m.startswith('clavicle'): o.vertex_groups[m].add([int(j)], w * (1 - high[j]), 'REPLACE')
underjaw(D['skin'])
def undercollar(o):  # the neck inside the collar keeps still when the head turns: only what is seen above it follows
    v = verts(o); zz = v[:, 2] - .6 * np.clip(v[:, 1], -.08, .06); low = (1 - smooth(1.488, 1.530, zz)) * (np.hypot(v[:, 0], v[:, 1] + .02) < .12) * (v[:, 2] > 1.40) * .75; G = {q.index: q for q in o.vertex_groups}; sp = o.vertex_groups['spine_03']
    for j in np.where(low > 0)[0]:
        g = {G[q.group].name: q.weight for q in o.data.vertices[j].groups}; m = {n: g.get(n, 0) * low[j] for n in ('neck_01', 'head')}
        for n, w in m.items():
            if w: o.vertex_groups[n].add([int(j)], g[n] - w, 'REPLACE')
        sp.add([int(j)], g.get('spine_03', 0) + sum(m.values()), 'REPLACE')
undercollar(D['skin'])
def cling(o, on, low, high, near=.0075):  # a knitted collar moves with the skin under it: the same weights, so that nothing can come through
    from mathutils.kdtree import KDTree
    v, u = verts(o), verts(on); kd = KDTree(len(u)); [kd.insert(Vector(p), i) for i, p in enumerate(u)]; kd.balance(); H = {q.index: q.name for q in on.vertex_groups}; G = {q.index: q.name for q in o.vertex_groups}; r = np.hypot(v[:, 0], v[:, 1] + .02); k = smooth(low, high, v[:, 2] - .3 * np.clip(v[:, 1], -.08, .06)) * (1 - smooth(.095, .125, r)); W = {}
    for i in np.where(k > 0)[0]:
        new = {}; f = kd.find_n(Vector(v[i]), 8); t = sum(1 / (d + 1e-3) for *_, d in f)
        for _, j, d in f:
            for q in on.data.vertices[j].groups: new[H[q.group]] = new.get(H[q.group], 0) + q.weight / (d + 1e-3) / t
        old = {G[q.group]: q.weight for q in o.data.vertices[i].groups}; s_ = sum(old.values()) or 1
        for n in set(old) | set(new): W.setdefault(n, []).append((int(i), old.get(n, 0) / s_ * (1 - k[i]) + new.get(n, 0) * k[i]))
    for n, l in W.items():
        q = o.vertex_groups.get(n) or o.vertex_groups.new(name=n)
        for i, w in l: q.add([i], w, 'REPLACE')
def blunt(o, most, rounds=12, where=lambda v: v[:, 2] < .46):  # no fold ends in a spike: a point stands out from its neighbours by no more than this
    v = verts(o); e = edges(o); n = np.bincount(e.ravel(), minlength=len(v)); start = v.copy(); inside = np.bincount(np.array([p.edge_keys for p in o.data.polygons if len(p.vertices) == 4]).reshape(-1, 4, 2)[:, :, 0].ravel(), minlength=len(v)) > 0
    for _ in range(rounds):
        m = np.stack([np.bincount(e[:, 0], v[e[:, 1], c], len(v)) + np.bincount(e[:, 1], v[e[:, 0], c], len(v)) for c in range(3)], 1) / np.maximum(n, 1)[:, None]; d = m - v; l = np.linalg.norm(d, axis=1); k = np.where((n == 4) & inside & where(start), np.clip(1 - most / np.maximum(l, 1e-9), 0, 1), 0); v = v + d * (k * .7)[:, None]
    print('blunt', o.name, 'moved', (np.linalg.norm(v - start, axis=1) > 1e-4).sum(), 'of', len(v), 'by at most', np.linalg.norm(v - start, axis=1).max().round(4)); M = np.linalg.inv(np.array(o.matrix_world)); put(o, v @ M[:3, :3].T + M[:3, 3])
def ease(o, joints, r, rounds=14):  # the bend is shared out over more of the sleeve, or its outer side ends in a point when the arm is bent far
    v = verts(o); e = edges(o); G = [g.name for g in o.vertex_groups]; W = np.zeros((len(v), len(G)))
    for q in o.data.vertices:
        for g in q.groups: W[q.index, g.group] = g.weight
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9); d = np.min([np.linalg.norm(v - np.array(rig.data.bones[j].head_local), axis=1) for j in joints], 0); k = smooth(r, r * .5, d)[:, None]; n = np.maximum(np.bincount(e.ravel(), minlength=len(v)), 1)[:, None]; at = np.where(k[:, 0] > 0)[0]
    for _ in range(rounds): s = np.zeros_like(W); np.add.at(s, e[:, 0], W[e[:, 1]]); np.add.at(s, e[:, 1], W[e[:, 0]]); W = W * (1 - .6 * k) + s / n * .6 * k
    for j, name in enumerate(G):
        for i in at: o.vertex_groups[j].add([int(i)], float(W[i, j]), 'REPLACE')
ease(D['overall'], ('lowerarm_l', 'lowerarm_r'), .11)
blunt(D['trousers'], .0016); blunt(D['overall'], .0019, where=lambda v: np.linalg.norm(np.abs(v) * (1, 0, 1) + v * (0, 1, 0) - np.array(rig.data.bones['lowerarm_l'].head_local), axis=1) < .095)
steady(D['jersey'], 1.425, 1.462, .0042, .16, .4, .4); cling(D['jersey'], D['skin'], 1.435, 1.470); steady(D['shirt'], 1.425, 1.462, .0030, .16, .4, .4); cling(D['shirt'], D['skin'], 1.435, 1.470)
import cloth as cl
for n in ('overall', 'white'): steady(D[n], 1.425, 1.462, .0, .16, .3, .3)
sk_ = D['skin']; vs = verts(D['shirt']); up_ = (vs[:, 2] > 1.42) & (np.hypot(vs[:, 0], vs[:, 1] + .02) < .095); vs[up_] = cl.outside(vs[up_], BVHTree.FromPolygons(verts(sk_).tolist(), [list(p.vertices) for p in sk_.data.polygons]), np.full(up_.sum(), .0030)); M_ = np.linalg.inv(np.array(D['shirt'].matrix_world)); put(D['shirt'], vs @ M_[:3, :3].T + M_[:3, 3])
def hem(o, boots, low=.185, high=.250, gap=.0045):  # the end of a straight trouser leg falls smoothly over the boot: what the simulation crumpled into itself there is drawn even and laid on the outside of the boot
    v = verts(o); e = edges(o); n = np.bincount(e.ravel(), minlength=len(v)); use = {}
    for p in o.data.polygons:
        for k in p.edge_keys: use[k] = use.get(k, 0) + 1
    rim = np.zeros(len(v), bool); rim[[i for k, c in use.items() if c == 1 for i in k]] = True; re_ = np.array([k for k, c in use.items() if c == 1 and max(v[k[0], 2], v[k[1], 2]) < high]).reshape(-1, 2); rn = np.bincount(re_.ravel(), minlength=len(v)); k = smooth(high, low, v[:, 2]); body = BVHTree.FromPolygons(verts(boots).tolist(), [list(p.vertices) for p in boots.data.polygons]); near = np.where(v[:, 2] < .135)[0]
    for j in range(160):
        m = np.stack([np.bincount(e[:, 0], v[e[:, 1], c], len(v)) + np.bincount(e[:, 1], v[e[:, 0], c], len(v)) for c in range(3)], 1) / np.maximum(n, 1)[:, None]; mr = np.stack([np.bincount(re_[:, 0], v[re_[:, 1], c], len(v)) + np.bincount(re_[:, 1], v[re_[:, 0], c], len(v)) for c in range(3)], 1) / np.maximum(rn, 1)[:, None]
        t = np.where((rim & (rn > 0))[:, None], mr, m); t[rim, 2] = v[rim, 2] * .7 + t[rim, 2] * .3; v = v + (t - v) * (k * (.6 if j % 2 == 0 else -.615))[:, None]
        if j % 8 == 7: v[near] = cl.outside(v[near], body, np.full(len(near), gap) * k[near])
    M_ = np.linalg.inv(np.array(o.matrix_world)); put(o, v @ M_[:3, :3].T + M_[:3, 3])
hem(D['slacks'], D['boots'])
for v_ in D['pouches'].data.vertices:  # the pouches hang on the belt (workwear.py says the same for the next time they are made)
    g_ = {D['pouches'].vertex_groups[q.group].name: q.weight for q in v_.groups}; t_ = next((n for n in g_ if n.startswith('thigh')), None)
    if t_ and g_[t_] > .1: w_ = .10 if v_.co[1] < .02 else 0; D['pouches'].vertex_groups[t_].add([v_.index], w_, 'REPLACE'); D['pouches'].vertex_groups['pelvis'].add([v_.index], 1 - w_, 'REPLACE')
for v_ in D['names'].data.vertices: v_.co += Vector((0, .0018, .006))  # the name tapes stand clear of the pocket flaps, up along the slope of the breast
OUT = []
a, b = (np.array(rig.data.bones[n].head_local) for n in ('lowerarm_l', 'hand_l'))
sk = piece('skin', D['skin'], 'skin', 0, 4); q = game(sk['P'][sk['I'].reshape(-1, 3)].mean(1) - (0, LIFT, 0)); q = np.stack([-sk['P'][:, 0], sk['P'][:, 2], sk['P'][:, 1] - LIFT], 1)[sk['I'].reshape(-1, 3)].mean(1); f = q * np.where(q[:, :1] < 0, (-1, 1, 1), 1); t = ((f - a) @ (b - a)) / ((b - a) @ (b - a)); which = np.where(f[:, 0] < .16, 0, np.where(t > .72, 1, 2)); wrist = (which == 1) & (t < .97)
up0, up1 = (np.array(rig.data.bones[n].head_local) for n in ('upperarm_l', 'lowerarm_l')); v_ = np.stack([-sk['P'][:, 0], sk['P'][:, 2], sk['P'][:, 1] - LIFT], 1); v_ = v_ * np.where(v_[:, :1] < 0, (-1, 1, 1), 1); t_ = ((v_ - up0) @ (up1 - up0)) / ((up1 - up0) @ (up1 - up0)); inside = (v_[:, 0] > .165) * np.clip((.74 - t_) / .09, 0, 1); sk['P'] = sk['P'] - sk['N'] * (.025 * inside)[:, None]  # under the short sleeve the arm is a little thinner, so that it never comes through
for p, n in enumerate(('face', 'hands', 'arms')):
    I = sk['I'].reshape(-1, 3)[(which == p) | (wrist if p == 2 else False)];  # bare arms reach into the gloves
    u, inv = np.unique(I, return_inverse=True); OUT.append(dict(sk, name=n, part=p, I=inv.ravel(), **{k: sk[k][u] for k in 'PNUBWK'}))
for n, mat, part in (('brows', 'hair', 0), ('lashes', 'hair', 0), ('tears', 'eye', 0), ('mouth', 'eye', 0), ('lens_up', 'lens', PARTS.index('goggles_up')), ('lens_down', 'lens', PARTS.index('goggles_down')), ('hair', 'hair', 3), ('hair_low', 'hair', 4), *((k, 'hair', PARTS.index(k)) for k in HAIRS), ('eye_l', 'eye', 0), ('eye_r', 'eye', 0), ('socket_l', 'eye', 0), ('socket_r', 'eye', 0), *((k, 'cloth', PARTS.index(k)) for k in ('jersey', 'trousers', 'shirt')), *((k, 'gear', PARTS.index(k)) for k in ('vest', 'helmet', 'goggles_up', 'goggles_down', 'belt', 'radio', 'boots', 'gloves', 'tool')), *((k, 'work', PARTS.index(k)) for k in WORK_)):
    q = piece(n, D[n], mat, part, TINT.get(n, 0)); 
    OUT.append(q)
# ---- the shapes of other people (shapes.py): how far every point goes for each, and how its direction turns
import shapes, subprocess, hashlib, inspect; REST = {b.name: np.array(b.head_local) for b in rig.data.bones}; FIELDS = [('face', n) for n in (*shapes.FACES, *shapes.OVER)] + [('build', n) for n in shapes.BUILDS]; CACHE = WORK + '/shapes'; os.makedirs(CACHE, exist_ok=True)
MARK = [q['name'] + hashlib.sha1(b''.join(np.ascontiguousarray(q[k]).tobytes() for k in 'PNBW')).hexdigest()[:12] for q in OUT]
np.savez(CACHE + '/pieces.npz', mark=np.array(MARK), names=np.array([q['name'] for q in OUT]), bones=np.array(BN), rest=np.array([REST[n] for n in BN]), **{f'{k}{i}': q[k] for i, q in enumerate(OUT) for k in 'PNBWI'}); code = open(os.path.join(HERE, 'shapes.py')).read(); shared = code[:code.index('FACES = {')] + code[code.index('_mh = {}'):] + open(os.path.join(HERE, 'x_shape.py')).read()
def id_(k, n): return hashlib.sha1((shared + repr(shapes.FACES.get(n) or shapes.OVER.get(n) or shapes.BUILDS.get(n))).encode()).hexdigest()[:16]
def has(p): return os.path.exists(p) and set(MARK) <= set(np.load(p).files)
todo = [(k, n) for k, n in FIELDS if not has(f'{CACHE}/{n}-{id_(k, n)}.npz')]; print('shapes to work out:', [n for _, n in todo], flush=True); run = []
while todo or run:
    while todo and len(run) < 7: k, n = todo.pop(0); [os.remove(f'{CACHE}/{q}') for q in os.listdir(CACHE) if q.startswith(n + '-') and id_(k, n) not in q]; run.append((n, subprocess.Popen([bpy.app.binary_path, '-b', '--python-use-system-env', '--factory-startup', '--python-exit-code', '1', '-P', os.path.join(HERE, 'x_shape.py'), '--', k, n, f'{CACHE}/{n}-{id_(k, n)}.npz'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)))
    n, p = run.pop(0)
    if p.wait(): raise SystemExit(f'the shape {n} failed: run.sh x_shape by hand')
GOT = {n: np.load(f'{CACHE}/{n}-{id_(k, n)}.npz') for k, n in FIELDS}
for i, q in enumerate(OUT): q['S'] = np.stack([GOT[n][MARK[i]] for _, n in FIELDS], 1)  # point, shape, six numbers
SHAPES = []
for k, n in FIELDS: SHAPES.append(dict(name=n, kind=k, most=round(float(max(np.abs(q['S'][:, len(SHAPES), :3]).max() for q in OUT)), 5), eyes=[game((GOT[n]['eye'] * (s, 1, 1))[None])[0].tolist() for s in (1, -1)] if k == 'face' else [])); print('shape', SHAPES[-1])
blob, L = bytearray(), []
for q in OUT:
    e = {k: q[k] for k in ('name', 'mat', 'part', 'tint')}; e['n'] = len(q['P']); e['i'] = len(q['I'])
    for k, t in (('P', np.float32), ('N', np.float32), ('U', np.float32), ('B', np.uint8), ('W', np.uint8), ('K', np.uint8), ('I', np.uint32), ('S', np.float32)): e['at' + k] = len(blob); blob += np.ascontiguousarray(q[k].astype(t)).tobytes(); blob += b'\0' * (-len(blob) % 4)
    L.append(e); print(q['name'], e['n'], 'points', e['i'] // 3, 'triangles')
M3 = np.array(((-1, 0, 0), (0, 0, 1), (0, 1, 0)), float); bones = []
for b in rig.data.bones:
    h = np.array(b.head_local); t = np.array(b.tail_local); R = M3 @ np.array(b.matrix_local.to_3x3()); q = Matrix(R.tolist()).to_quaternion(); up = (0, LIFT if b.name != 'root' else 0, 0); bones.append(dict(name=b.name, parent=BN.index(b.parent.name) if b.parent else -1, at=(M3 @ h + up).tolist(), end=(M3 @ t + up).tolist(), axes=[q.x, q.y, q.z, q.w]))
open(WORK + '/parts.bin', 'wb').write(blob); json.dump(dict(parts=PARTS, shapes=SHAPES, letters=json.load(open(WORK + '/letters.json')), tape=json.load(open(WORK + '/tape.json')), pieces=L, bones=bones), open(WORK + '/parts.json', 'w'))
