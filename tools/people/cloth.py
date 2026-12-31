# cloth.py: tools for clothes grown from the body: cutting along lines, finer copies that keep the numbers of the coarser one, draping by simulation
from common import *
import bmesh
def part(body, keep, name):  # the faces of the body for which keep(centre array) holds
    o = link(body.copy()); o.data = body.data.copy(); o.modifiers.clear(); o.name = o.data.name = name; o.parent = None; c = np.array([p.center for p in o.data.polygons]); k = keep(c); b = bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.faces[i] for i in np.where(~k)[0]], context='FACES'); b.to_mesh(o.data); b.free(); return o
def cut(o, f, snap=.18):  # keeps where f(points) > 0, with a clean edge along f = 0
    b = bmesh.new(); b.from_mesh(o.data); b.verts.ensure_lookup_table(); co = np.array([v.co for v in b.verts]); d = f(co)
    mv = {}  # points close to the line are drawn onto it: no slivers
    for e in list(b.edges):
        i, j = e.verts[0].index, e.verts[1].index
        if d[i] * d[j] < 0:
            t = d[i] / (d[i] - d[j])
            for k, l, s in ((i, j, t), (j, i, 1 - t)):
                if s < snap and (k not in mv or s < mv[k][1]): mv[k] = (co[k] + (co[l] - co[k]) * s, s)
    for k, (p, _) in mv.items(): b.verts[k].co = p; d[k] = 0
    val = {v: d[v.index] for v in b.verts}
    for e in list(b.edges):
        a, c = e.verts
        if val[a] * val[c] < 0: t = val[a] / (val[a] - val[c]); _, n = bmesh.utils.edge_split(e, a, t); val[n] = 0
    for fc in list(b.faces):
        z = [v for v in fc.verts if val[v] == 0]
        if len(z) >= 2 and any(val[v] > 0 for v in fc.verts) and any(val[v] < 0 for v in fc.verts):
            try: bmesh.utils.face_split(fc, z[0], z[-1])
            except ValueError: pass
    bmesh.ops.delete(b, geom=[fc for fc in b.faces if min(val[v] for v in fc.verts) < 0 or max(val[v] for v in fc.verts) <= 0], context='FACES'); b.to_mesh(o.data); b.free(); o.data.update(); return o
def finer(o, name, times=1, smooth_=True):  # the first points of the copy are those of o
    for _ in range(times):
        q = link(o.copy()); q.data = o.data.copy(); q.modifiers.clear(); m = q.modifiers.new('s', 'SUBSURF'); m.levels = m.render_levels = 1; m.subdivision_type = 'CATMULL_CLARK' if smooth_ else 'SIMPLE'; m.boundary_smooth = 'PRESERVE_CORNERS'; m.use_limit_surface = False; apply(q); o = q
    q.name = q.data.name = name; return q
def relax(co, E, n, k=.5, w=None, hold=None):  # evens out; hold: points that stay
    deg = np.zeros(len(co)); np.add.at(deg, E[:, 0], 1); np.add.at(deg, E[:, 1], 1); deg = np.maximum(deg, 1)[:, None]; s0 = co.copy()
    for _ in range(n):
        s = np.zeros_like(co); np.add.at(s, E[:, 0], co[E[:, 1]]); np.add.at(s, E[:, 1], co[E[:, 0]]); d = (s / deg - co) * k
        if w is not None: d *= w[:, None]
        if hold is not None: d[hold] = 0
        co = co + d
    return co
def border(o):  # points on open edges
    b = bmesh.new(); b.from_mesh(o.data); r = np.array([v.is_boundary for v in b.verts]); b.free(); return r
def outside(co, tree, gap):  # pushes points out of the body to at least the gap
    for i, p in enumerate(co):
        h = tree.find_nearest(Vector(p)); q, n = np.array(h[0]), np.array(h[1]); d = (p - q) @ n
        if d < gap[i]: co[i] = q + n * gap[i]
    return co
def drape(o, bodies, pin, frames=40, grow=.06, stiff=12, bend=.35, gravity=1., mass=.3, gap=.003, own=False, calm=None):  # pin: weight per point (1 held)
    s = bpy.context.scene; s.frame_start, s.frame_end = 1, frames; s.gravity = (0, 0, -9.81 * gravity)
    for c in bodies:
        if not any(m.type == 'COLLISION' for m in c.modifiers): c.modifiers.new('c', 'COLLISION')
        c.collision.thickness_outer = gap; c.collision.cloth_friction = 12
    g = o.vertex_groups.new(name='pin_'); 
    for i in np.where(pin > .01)[0]: g.add([int(i)], float(pin[i]), 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH'); c = m.settings; c.quality = 5; c.mass = mass; c.tension_stiffness = c.compression_stiffness = stiff; c.shear_stiffness = stiff * .5; c.bending_stiffness = bend; c.air_damping = 2; c.tension_damping = c.compression_damping = 8; c.vertex_group_mass = 'pin_'; c.shrink_min = -grow; c.shrink_max = 0
    if calm is not None:
        h = o.vertex_groups.new(name='calm_'); [h.add([int(i)], float(calm[i]), 'REPLACE') for i in np.where(calm > .01)[0]]; c.vertex_group_shrink = 'calm_'
    m.collision_settings.collision_quality = 2; m.collision_settings.distance_min = gap; m.collision_settings.use_self_collision = own; m.collision_settings.self_distance_min = .002
    m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    import time; t = time.time()
    for f in range(1, frames + 1): s.frame_set(f)
    apply(o); [o.vertex_groups.remove(o.vertex_groups[q]) for q in ('pin_', 'calm_') if q in o.vertex_groups]; print('draped', o.name, len(o.data.vertices), 'points in', round(time.time() - t), 's'); return o
def band(name, o, at, up, rows, tree, fine=1):  # a band sewn to an open edge: at(points) picks the edge; up: its axis; rows: (height, gap to the body or None for the edge's own place)
    co = verts(o, False); k = np.where(border(o) & at(co))[0]; P = co[k]; mid = P.mean(0); up = np.array(up, float); up /= np.linalg.norm(up); x = np.cross(up, (0, 1, 0) if abs(up[1]) < .8 else (1, 0, 0)); x /= np.linalg.norm(x); y = np.cross(up, x); q = np.argsort(np.arctan2((P - mid) @ y, (P - mid) @ x)); P = P[q]; P = np.stack([np.stack([P * (1 - t / fine) + np.roll(P, -1, 0) * (t / fine)], 0)[0] for t in range(fine)], 1).reshape(-1, 3); R = [P.copy()]
    for h, g in rows:
        r = []
        for p in P:
            a = mid + up * (h + (p - mid) @ up); d = p - a; d -= up * (d @ up); L = np.linalg.norm(d); d /= L; hit = tree.ray_cast(Vector(a), Vector(d), .2)[0]; r.append(a + d * ((np.linalg.norm(np.array(hit) - a) if hit else L) + g))
        r = np.array(r); 
        for _ in range(4): r = r * .5 + (np.roll(r, 1, 0) + np.roll(r, -1, 0)) * .25
        R.append(r)
    b = ring(name, R, len(P)); b['round'] = len(P); print(name, len(P), 'round'); return b
def ring(name, rows, seg, closed=True):  # rows of points (k, seg, 3) -> a band with uv in metres; the seam at index 0
    k = len(rows); R = np.asarray(rows); V = R.reshape(-1, 3); F = [(r * seg + i, r * seg + (i + 1) % seg, (r + 1) * seg + (i + 1) % seg, (r + 1) * seg + i) for r in range(k - 1) for i in range(seg if closed else seg - 1)]
    m = bpy.data.meshes.new(name); m.from_pydata(V.tolist(), [], F); mid = R[k // 2]; L = np.r_[0, np.cumsum(np.linalg.norm(np.roll(mid, -1, 0) - mid, axis=1))]; H = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R, axis=0), axis=2).mean(1))]; u = m.uv_layers.new(name='UVMap'); uv = []
    for r in range(k - 1):
        for i in range(seg if closed else seg - 1): uv += [L[i], H[r], L[i + 1], H[r], L[i + 1], H[r + 1], L[i], H[r + 1]]
    u.data.foreach_set('uv', uv); m.polygons.foreach_set('use_smooth', [True] * len(F)); return link(bpy.data.objects.new(name, m))
def weigh(o, src, n=4):  # weights from the nearest points of another mesh
    from mathutils.kdtree import KDTree
    S = verts(src); t = KDTree(len(S)); [t.insert(c, i) for i, c in enumerate(S)]; t.balance(); names = [g.name for g in src.vertex_groups]; W = [[(names[g.group], g.weight) for g in v.groups] for v in src.data.vertices]; G = {}
    for i, c in enumerate(verts(o)):
        a = {}
        for _, j, d in t.find_n(Vector(c), n):
            for g, w in W[j]: a[g] = a.get(g, 0) + w / (d + .002)
        s = sum(a.values())
        for g, w in a.items():
            if w / s > .01: G.setdefault(g, []).append((i, w / s))
    o.vertex_groups.clear()
    for g, l in G.items():
        q = o.vertex_groups.new(name=g); [q.add([i], w, 'REPLACE') for i, w in l]
    return o
def settle(j):  # a sleeved garment: the flanks stay with the chest when an arm goes up, as they do under the vest
    AG = {g.index: j.vertex_groups for g in j.vertex_groups if g.name.startswith(('upperarm', 'lowerarm'))}; tg = {n: j.vertex_groups.get(n) or j.vertex_groups.new(name=n) for n in ('spine_02', 'spine_03')}
    for q in j.data.vertices:
        x, z = abs(q.co.x), q.co.z; k = float(smooth(1.31, 1.17, z) * smooth(.24, .18, x)); a = [(g.group, g.weight) for g in q.groups if g.group in AG]
        if k and a:
            for g, w in a: j.vertex_groups[g].add([q.index], w * (1 - k), 'REPLACE')
            lo_ = float(smooth(1.30, 1.20, z)); w = k * sum(b for _, b in a); tg['spine_02'].add([q.index], w * lo_, 'ADD'); tg['spine_03'].add([q.index], w * (1 - lo_), 'ADD')
    # and the change from arm to chest is spread over a hand's width, or the cloth would tear open in the armpit
    n_ = len(j.data.vertices); Wt = np.zeros((n_, len(j.vertex_groups))); [Wt.__setitem__((q.index, g.group), g.weight) for q in j.data.vertices for g in q.groups]; Pj = verts(j, False); near = np.exp(-((np.abs(Pj[:, 0]) - .215) / .075) ** 2 - ((Pj[:, 2] - 1.28) / .095) ** 2); Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-6); Wt = relax(Wt, edges(j), 80, .5, np.clip(near * 1.6, 0, 1))
    for q in np.where(near > .02)[0]:
        for g, w in enumerate(Wt[q]): j.vertex_groups[g].add([int(q)], float(w), 'REPLACE') if w > .004 else j.vertex_groups[g].remove([int(q)])
def shins(t, front=0.):  # the leg of the trousers goes with the shin down to its hem, not with the foot
    for q in t.data.vertices:
        up = front * float(smooth(.03, -.02, q.co.y)); k = float(smooth(.10 + up, .15 + up, q.co.z)) * (q.co.z < .4)
        for g, w in [(g.group, g.weight) for g in q.groups if k and t.vertex_groups[g.group].name.startswith(('foot', 'ball'))]: nm = 'calf' + t.vertex_groups[g].name[-2:]; t.vertex_groups[g].add([q.index], w * (1 - k), 'REPLACE'); t.vertex_groups[nm].add([q.index], w * k, 'ADD')
        g_ = front * 18 * float(smooth(.175, .140, q.co.z) * smooth(.045, .005, q.co.y))  # what lies on the instep goes with the foot, or the boot would come through when the heel lifts
        for g, w in [(g.group, g.weight) for g in q.groups if g_ and t.vertex_groups[g.group].name.startswith('calf')]: nm = 'foot' + t.vertex_groups[g].name[-2:]; k = min(g_, 1.); t.vertex_groups[g].add([q.index], w * (1 - k), 'REPLACE'); t.vertex_groups[nm].add([q.index], w * k, 'ADD')
