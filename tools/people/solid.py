# solid.py: building blocks for equipment. Each piece is a mesh with uv in metres ('UVMap'), a paint ('mat') and the bone it hangs on
from common import *
import bmesh
PAINT = {}
def mesh(name, V, F, UV=None, paint=None, bone=None, sharp=None):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(map(int, f)) for f in F]); o = link(bpy.data.objects.new(name, m)); u = m.uv_layers.new(name='UVMap')
    if UV is not None: u.data.foreach_set('uv', np.asarray(UV, float).ravel())
    m.polygons.foreach_set('use_smooth', [True] * len(m.polygons)); tag(o, paint, bone)
    if sharp: crisp(o, sharp)
    return o
def tag(o, paint, bone=None):
    if paint: o['paint'] = paint
    if bone: o.vertex_groups.clear(); o.vertex_groups.new(name=bone).add(range(len(o.data.vertices)), 1, 'REPLACE')
    return o
def crisp(o, deg): o.data.set_sharp_from_angle(angle=math.radians(deg)); return o
def join(name, objs):  # one mesh, each face keeps the number of its paint
    names = list(PAINT_ORDER); at = []
    for o in objs:
        n = o.get('paint', 'cloth'); assert n in names, n; a = o.data.attributes.new('paint', 'INT', 'FACE'); a.data.foreach_set('value', [names.index(n)] * len(o.data.polygons))
    for o in objs: active(o); [m for m in list(o.modifiers) if o.modifiers.remove(m)]
    for q in objs: q.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = objs[0]; o.name = o.data.name = name; return o
PAINT_ORDER = ['cloth', 'jersey', 'rib', 'trousers', 'shirt', 'vest', 'webbing', 'reflective', 'shell', 'liner', 'cup', 'rubber', 'foam', 'metal', 'lens', 'elastic', 'glove', 'gloveknit', 'boot', 'sole', 'lace', 'plastic', 'label', 'zip', 'red', 'leather', 'steel', 'darkmetal', 'overall', 'slack', 'white', 'hardshell', 'capcloth', 'gold', 'kapok', 'armour', 'marks', 'tapes', 'chain', 'hook', 'pouch', 'button', 'combat', 'sticker', 'silver']
def grid(P, wrap=False, cap=False, name='grid', paint=None, bone=None, sharp=None, flip=False):  # P (rows, n, 3)
    P = np.asarray(P, float); r, n = P.shape[:2]; V = P.reshape(-1, 3).tolist(); L = np.zeros((r, n + 1)); H = np.zeros((r, n + 1)); d = np.linalg.norm(np.roll(P, -1, 1) - P, axis=2); L[:, 1:] = np.cumsum(d, 1); L -= L.mean(1, keepdims=True); L += abs(L).max(); q = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))]; H[:] = q[:, None]; F, U = [], []
    for i in range(r - 1):
        for j in range(n if wrap else n - 1):
            k = (j + 1) % n; f = [(i, j, j), (i, k, j + 1), (i + 1, k, j + 1), (i + 1, j, j)]; f = f[::-1] if flip else f; F.append([a * n + b for a, b, _ in f]); U += [(L[a, c], H[a, c]) for a, _, c in f]
    if cap:
        for i in ((0, r - 1) if cap is True else cap):
            c = P[i].mean(0); V.append(c.tolist()); x = P[i][0] - c; x /= np.linalg.norm(x); y = P[i][n // 4] - c; y -= x * (y @ x); y /= np.linalg.norm(y) + 1e-9; w = P[i] - c; w = np.stack([w @ x, w @ y], 1) + (L.max() + .02 + abs(w).max(), abs(w).max() * (1 if i == 0 else 3.2))
            for j in range(n):
                k = (j + 1) % n; t = [(i * n + j, w[j]), (i * n + k, w[k]), (len(V) - 1, w.mean(0))]; t = t if (i != 0) ^ flip else t[::-1]; F.append([a for a, _ in t]); U += [b for _, b in t]
    return mesh(name, V, F, U, paint, bone, sharp)
def frames(P, up=(0, 0, 1), closed=False):  # along a line: direction, and two across, without twisting
    P = np.asarray(P, float); T = np.gradient(P, axis=0) if not closed else np.roll(P, -1, 0) - np.roll(P, 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-12; N = []; n = np.cross(T[0], up); n = n if np.linalg.norm(n) > 1e-3 else np.cross(T[0], (1, 0, 0))
    for t in T: n = n - t * (n @ t); n = n / np.linalg.norm(n); N.append(n)
    N = np.array(N); return T, N, np.cross(T, N)
def tube(name, P, r, seg=8, paint='rubber', bone=None, cap=True, **k):
    T, A, B = frames(P); a = np.arange(seg) / seg * 2 * np.pi; r = np.broadcast_to(r, len(P)); return grid([p + (np.cos(a)[:, None] * x + np.sin(a)[:, None] * y) * q for p, x, y, q in zip(np.asarray(P, float), A, B, r)], True, cap, name, paint, bone, **k)
def curve(pts, n):  # a smooth line through points
    P = np.asarray(pts, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); o = []
    for t in np.linspace(0, len(P) - 1 - 1e-9, n):
        i = int(t); f = t - i; a, b, c, d = Q[i:i + 4]; o.append(.5 * ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(o)
def box(name, c, X, Y, Z, size, r=.003, paint='plastic', bone=None, seg=2):  # rounded box, X Y Z its axes
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1); 
    for v in b.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    bmesh.ops.bevel(b, geom=b.edges[:], offset=min(r, min(size) * .45), segments=seg, profile=.5, affect='EDGES'); V = np.array([v.co for v in b.verts]); F = [[v.index for v in f.verts] for f in b.faces]; U = []; b.verts.index_update()
    for f in b.faces:
        n = f.normal; a = int(np.argmax(np.abs(n))); i, j = [q for q in range(3) if q != a]; s = sum(size); off = (a * 2 + (n[a] > 0)); U += [(v.co[i] + off * max(size) * 1.3, v.co[j]) for v in f.verts]
    b.free(); M = np.stack([np.asarray(q, float) / np.linalg.norm(q) for q in (X, Y, Z)]); return mesh(name, V @ M + np.asarray(c), F, U, paint, bone, 40)
def ball(name, c, r, seg=12, paint='foam', bone=None, axis=None):
    a = np.linspace(.12, np.pi - .12, seg // 2 + 1); t = np.arange(seg) / seg * 2 * np.pi; r = np.broadcast_to(np.asarray(r, float), 3); P = [np.stack([np.sin(q) * np.cos(t), np.sin(q) * np.sin(t), np.full(seg, np.cos(q))], 1) * r for q in a]
    if axis is not None: z = np.asarray(axis, float); z /= np.linalg.norm(z); x = np.cross(z, (0, 0, 1.)) if abs(z[2]) < .9 else np.cross(z, (1., 0, 0)); x /= np.linalg.norm(x); M = np.stack([x, np.cross(z, x), z]); P = [p @ M for p in P]
    return grid([p + np.asarray(c) for p in P], True, True, name, paint, bone, flip=True)
def rim(o, depth, inward=.35, steps=2, edge=None, even=0):  # turns the open edges inwards, as thickness
    b = bmesh.new(); b.from_mesh(o.data); b.normal_update(); u = b.loops.layers.uv.active; D = b.verts.layers.deform.active
    E = [e for e in b.edges if e.is_boundary and (edge is None or edge(np.array([(e.verts[0].co + e.verts[1].co) / 2]))[0])]; N = {v: v.normal.copy() for e in E for v in e.verts}; out = {}
    for e in E:
        f = e.link_faces[0]; c = f.calc_center_median(); 
        for v in e.verts: m = (e.verts[0].co + e.verts[1].co) / 2; d = (m - c); d -= N[v] * d.dot(N[v]); d.normalize(); out[v] = out.get(v, Vector()) + d
    cur = {v: v for v in N}; prevE = [(e.verts[0], e.verts[1], e.link_faces[0]) for e in E]; luv = {}
    for a, c, f in prevE:
        for l in f.loops:
            if l.vert in (a, c): luv[(l.vert, f)] = l[u].uv.copy()
    near = {v: [v] for v in N}
    for a, c, f in prevE: near[a].append(c); near[c].append(a)
    N = {v: n.copy() for v, n in N.items()}; W_ = {v: dict(v[D].items()) for v in N} if D is not None else {}
    for _ in range(even):  # a deep rim: its directions, and how it moves, change evenly along the edge
        N = {v: sum((N[q] for q in near[v]), Vector()).normalized() for v in N}; out = {v: sum((out[q].normalized() for q in near[v]), Vector()) for v in N}
        if D is not None: W_ = {v: {g: sum(W_[q].get(g, 0) for q in near[v]) / len(near[v]) for g in {g for q in near[v] for g in W_[q]}} for v in N}
    prof = [(1 - math.cos(math.pi / 2 * (k + 1) / steps), math.sin(math.pi / 2 * (k + 1) / steps)) for k in range(steps)] if steps > 1 else [(1, 1)]; w = depth * .28; lay = [(w * (1 - math.cos(math.pi / 2 * (k + 1) / steps)), w * .5 * math.sin(math.pi / 2 * (k + 1) / steps)) for k in range(steps)] + [(depth, w * .5 - depth * inward * .3)]; done = 0; last = (0, 0)
    for dn, do in lay:
        new = {}
        for v in N: q = b.verts.new(v.co - N[v] * dn + out[v].normalized() * do); new[v] = q; 
        if D is not None:
            for v in N:
                a_ = min(1, dn / depth * 1.5) if even else 0
                for g in set(W_[v]) | set(v[D].keys()): new[v][D][g] = W_[v].get(g, 0) * a_ + (v[D][g] if g in v[D] else 0) * (1 - a_)
        s = math.hypot(dn - last[0], do - last[1]); done += s; last = (dn, do)
        for a, c, f in prevE:
            order = [l.vert for l in f.loops]; i, j = order.index(a), order.index(c); fw = (i + 1) % len(order) == j; p, q = (a, c) if fw else (c, a); nf = b.faces.new((cur[q], cur[p], new[p], new[q])); nf.smooth = True; ctr = sum((l[u].uv for l in f.loops), Vector((0, 0))) / len(f.loops)
            up, uq = luv[(p, f)], luv[(q, f)]; e_ = uq - up; nn = Vector((e_.y, -e_.x)); nn = nn.normalized() if nn.length > 0 else Vector((0, 1)); nn = nn if nn.dot((up + uq) / 2 - ctr) > 0 else -nn
            for l, z, dd in zip(nf.loops, (uq, up, up, uq), (done - s, done - s, done, done)): l[u].uv = z + nn * dd
        cur = new
    b.to_mesh(o.data); b.free(); o.data.update(); return o
def patch(name, tree, c, n, up, w, h, thick=.003, nu=8, nv=8, r=.006, puff=0, paint='vest', drop=.0006, bone=None, shape=None, reach=.08, around=None):  # a sewn-on piece: laid on the surface below, with rounded corners and edge
    c, n, up = (np.asarray(q, float) for q in (c, n, up)); n /= np.linalg.norm(n); x = np.cross(up, n); x /= np.linalg.norm(x); y = np.cross(n, x); far = np.linalg.norm(c - np.asarray(around)) if around is not None else 0; e = min(thick * .9, min(w, h) * .2); us = np.r_[-w / 2, np.linspace(-w / 2 + e, w / 2 - e, nu + 1), w / 2]; vs = np.r_[-h / 2, np.linspace(-h / 2 + e, h / 2 - e, nv + 1), h / 2]; P = np.zeros((len(vs), len(us), 3)); limb = None
    if around is not None:  # laid round a limb: measured along the turn, the folds of the cloth under it evened out
        way = lambda a: n * math.cos(a / far) + x * math.sin(a / far); mid = c - n * far; limb = np.full(P.shape[:2], far)
        for i, b in enumerate(vs):
            for j, a in enumerate(us): hh = tree.ray_cast(Vector(mid + y * b + way(a) * (far + .06)), Vector(-way(a)), far + .03); limb[i, j] = far + .06 - hh[3] if hh[0] else limb[i, max(0, j - 1)]
        for _ in range(3): q = np.pad(limb, 1, mode='edge'); limb = limb * .4 + .6 * (q[:-2, 1:-1] + q[2:, 1:-1] + q[1:-1, :-2] + q[1:-1, 2:]) / 4
    for i, b in enumerate(vs):
        for j, a in enumerate(us):
            aa, bb = a, b; cx, cy = w / 2 - r, h / 2 - r; dx, dy = abs(a) - cx, abs(b) - cy
            if dx > 0 and dy > 0:  # squares to rounded corners
                m = max(dx, dy); l = math.hypot(dx, dy); aa, bb = math.copysign(cx + dx * m / l, a), math.copysign(cy + dy * m / l, b)
            if shape: aa, bb = shape(aa, bb)
            q = c + x * aa + y * bb; s = tree.ray_cast(Vector(q + n * reach / 2), Vector(-n), reach)
            if s[0] is None: s = tree.find_nearest(Vector(q))
            g, m_ = np.array(s[0]), np.array(s[1]); m_ = m_ if m_ @ n > 0 else -m_; edge = i in (0, len(vs) - 1) or j in (0, len(us) - 1); lift = -drop if edge else thick + puff * (1 - (2 * a / w) ** 4) * (1 - (2 * b / h) ** 4); P[i, j] = g + m_ * lift if limb is None else mid + y * bb + way(aa) * (limb[i, j] + lift)
    return grid(P, name=name, paint=paint, bone=bone)
def ribbon(name, P, N, w, thick=.0016, paint='webbing', bone=None, closed=False):  # a strap along P lying on normals N
    P, N = np.asarray(P, float), np.asarray(N, float); T = np.roll(P, -1, 0) - np.roll(P, 1, 0) if closed else np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); S = np.cross(T, N); S /= np.linalg.norm(S, axis=1, keepdims=True); prof = [(-.5, 0), (-.5, 1), (-.25, 1.15), (0, 1.2), (.25, 1.15), (.5, 1), (.5, 0)]; G = np.stack([P + S * w * a + N * thick * b for a, b in prof], 0); return grid(np.concatenate([G, G[:, :1]], 1) if closed else G, name=name, paint=paint, bone=bone, sharp=50)
