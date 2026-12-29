# gear.py: flotation vest, belt, boots, gloves, radio and the lead to the headset. -> gear.blend
from common import *
import re, solid as s, cloth as cl, fields as fl, bmesh
from mathutils.bvhtree import BVHTree
load('body'); body = bpy.data.objects['body']; rig = bpy.data.objects['skeleton']; B = {b.name: np.array(b.head_local) for b in rig.data.bones}; TL = {b.name: np.array(b.tail_local) for b in rig.data.bones}
next(m for m in body.modifiers if m.type == 'MULTIRES').levels = 1; body.modifiers.remove(next(m for m in body.modifiers if m.type == 'ARMATURE')); body.parent = None
U = take('uniform_jersey', 'jersey', 'jersey_0', 'jersey_hi'); W = take('uniform_trousers', 'trousers_hi', 'trousers', 'trousers_band')
tree_of = lambda o: BVHTree.FromPolygons(verts(o, False).tolist(), [list(p.vertices) for p in o.data.polygons])
flip = lambda p: p * np.where(p[:, :1] < 0, (-1, 1, 1), 1)
OUT = []
# ================= vest: grown from the jersey, two fingers thick, quilted
j0 = U['jersey_0']; uvj = np.empty(len(j0.data.loops) * 2); j0.data.uv_layers[0].data.foreach_get('uv', uvj); tl = np.floor(uvj.reshape(-1, 2))[[p.loop_start for p in j0.data.polygons]].astype(int)
v0 = cl.part(j0, lambda c: np.isin(tl[:, 1], (1, 3)), 'vest_0')
def armhole(p): q = np.abs(p[:, 0]); return np.hypot((q - .216) / np.where(q < .216, .066, .09), (p[:, 2] - 1.335) / np.where(p[:, 2] < 1.335, .100, .125)) - 1
def neck(p): f = p[:, 1] < .0; zc = np.where(f, 1.500, 1.535); return np.maximum(np.hypot(p[:, 0] / np.where(f, .072, .082), (p[:, 2] - zc) / np.where(f, .092, .052)) - 1, zc * 0 - 1)
for f in (lambda p: p[:, 2] - (1.052 + .012 * np.cos(p[:, 0] * 14)), armhole, neck): cl.cut(v0, f)
co = verts(v0, False); E = edges(v0); ed = cl.border(v0); n = normals(v0); co = co + n * .012; co = cl.relax(co, E, 26, .5, np.where(ed, .25, 1.)); jt = tree_of(U['jersey_hi']); co = cl.outside(co, jt, np.where(ed, .012, .017)); 
w_ = smooth(1.36, 1.42, co[:, 2]) * smooth(.75, .12, armhole(co)); d_ = []
for i in np.where(w_ > 0)[0]: h = jt.find_nearest(Vector(co[i])); a, m = np.array(h[0]), np.array(h[1]); d_.append(np.linalg.norm(co[i] - a)); co[i] += (a + m * .0065 - co[i]) * w_[i]  # over the shoulder it lies on the jersey
print('shoulder stood off', np.percentile(d_, [10, 50, 90, 100]).round(4)); put(v0, cl.relax(co, E, 2, .4))
lo = cl.finer(v0, 'vest'); hi = cl.finer(lo, 'vest_hi', 2)
def quilt(o):  # panels: seams pull it in, the filling pushes it out
    p = verts(o, False); n = normals(o); ax, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; frontm = smooth(-.0, -.03, y); lines = np.full(len(p), 9.)
    for zz in (1.115, 1.180, 1.245, 1.310, 1.375, 1.430): lines = np.minimum(lines, np.abs(z - zz - .004 * np.sin(p[:, 0] * 40 + zz * 90)))
    lines = np.minimum(lines, np.where(frontm > .5, np.abs(ax - .024), 9)); lines = np.minimum(lines, np.where(frontm < .5, np.abs(ax - .0), 9)); lines = np.minimum(lines, np.abs(ax - np.interp(z, [1.05, 1.25, 1.45], [.112, .112, .100])))
    edge = np.minimum(armhole(p) * .08, neck(p) * .07); edge = np.minimum(edge, z - 1.064); lines = np.minimum(lines, np.abs(edge - .010)); h = .0085 * (1 - np.exp(-(lines / .012) ** 1.3)); body_ = smooth(-.002, .012, edge); wr = fl.fbm(p * (1, 1, .55), 38, 3, 8) * .0016 * body_ + fl.noise(p * (.6, .6, 1.5), 90, 12) * .0011 * np.exp(-(lines / .012) ** 2); zip_ = np.exp(-(ax / .016) ** 4) * frontm; h = h * (1 - zip_) - .002 * zip_
    return p + n * (h + wr)[:, None]
put(hi, quilt(hi)); hv = verts(hi, False); put(lo, hv[:len(lo.data.vertices)]); put(v0, hv[:len(v0.data.vertices)]); vt = tree_of(lo)
sm = verts(lo, False); sm = cl.relax(sm, edges(lo), 14, .5, np.where(cl.border(lo), 0, 1.)); sm = cl.outside(sm, vt, np.full(len(sm), .0004)); ev = cl.finer(v0, 'even'); put(ev, sm); st_ = tree_of(ev); bpy.data.objects.remove(ev)  # tape and labels span the seams
def bodyonly(o):  # the vest goes with the chest; an arm that is raised lifts its shoulder a little, no more
    N_ = {g.index: g.name for g in o.vertex_groups}; get = {n: (o.vertex_groups.get(n) or o.vertex_groups.new(name=n)) for n in ('spine_02', 'spine_03', 'clavicle_l', 'clavicle_r')}
    for v in o.data.vertices:
        a = [(g.group, g.weight) for g in v.groups if re.match('(upperarm|lowerarm|hand)', N_.get(g.group, ''))]; w = sum(x for _, x in a)
        keep = float(smooth(1.425, 1.470, v.co.z)); part_ = a; w *= 1 - keep  # over the shoulder it sinks with the arm, or it would stand off like a wing
        if w: up_ = .35 * float(smooth(1.38, 1.44, v.co.z)); lo_ = float(smooth(1.30, 1.20, v.co.z)); get['clavicle_l' if v.co.x > 0 else 'clavicle_r'].add([v.index], w * up_, 'ADD'); get['spine_03'].add([v.index], w * (1 - up_) * (1 - lo_), 'ADD'); get['spine_02'].add([v.index], w * (1 - up_) * lo_, 'ADD')
        for g, x in part_: o.vertex_groups[N_[g]].add([v.index], x * keep, 'REPLACE') if keep else o.vertex_groups[N_[g]].remove([v.index])
    # nor do the collar bones pull at its middle and its lower half: the zip would be pinched
    T_ = [g.index for g in o.vertex_groups if g.name.startswith('thigh')]; low_ = o.vertex_groups.get('spine_01') or o.vertex_groups.new(name='spine_01')
    for v in o.data.vertices:  # a raised knee does not take the hem along
        for g, x in [(g.group, g.weight) for g in v.groups if g.group in T_]: o.vertex_groups[g].remove([v.index]); low_.add([v.index], x, 'ADD')
    S_ = get['spine_03'].index; C_ = [get['clavicle_l'].index, get['clavicle_r'].index]
    for v in o.data.vertices:
        c = 1 - float(smooth(.02, .075, abs(v.co.x)) * smooth(1.27, 1.38, v.co.z)); l = [(g.group, g.weight) for g in v.groups if g.group in C_]
        for g, x in l: o.vertex_groups[g].add([v.index], x * (1 - c), 'REPLACE'); o.vertex_groups[S_].add([v.index], x * c, 'ADD')
    return o
for o in (lo, hi, v0):
    cl.weigh(o, U['jersey'], 6); bodyonly(o); s.tag(o, 'vest'); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    if o is not hi: s.rim(o, .022, steps=2)
def sew(name, x, y, z, w, h, n=None, turn=0, t=.003, paint='vest', puff=0, nu=8, nv=8, r=.006, tree=vt, src=None):  # by a point near the surface
    c = Vector((x, y, z)); q = tree.find_nearest(c); p, m = np.array(q[0]), np.array(q[1]); m = np.array(n, float) if n is not None else m * (1 if m @ (p - (0, .02, z)) > 0 else -1); m[2] *= .4; m /= np.linalg.norm(m); up = np.array((0, 0, 1.)); up -= m * (up @ m); up /= np.linalg.norm(up); a = math.radians(turn); up = up * math.cos(a) + np.cross(m, up) * math.sin(a); o = s.patch(name, tree, p, m, up, w, h, t, nu, nv, r, puff, paint); cl.weigh(o, src or U['jersey'], 6); src or bodyonly(o); s.tag(o, paint); return o, p, m, up
P = []
for sd in (1, -1):
    P.append(sew('refl', sd * .098, -.16, 1.392, .052, .088, turn=sd * 14, t=.0019, paint='reflective', nu=8, nv=12, r=.002, tree=st_)[0])
    P.append(sew('reflback', sd * .085, .16, 1.395, .055, .095, turn=-sd * 8, t=.0019, paint='reflective', nu=8, nv=12, r=.002, tree=st_)[0])
    o, p, m, up = sew('pocket', sd * .078, -.18, 1.170, .092, .100, t=.0065, puff=.007, nu=9, nv=9, r=.008); P.append(o); P.append(sew('flap', sd * .078, -.18, 1.216, .098, .040, t=.0165, puff=.001, nu=9, nv=4, r=.009)[0]); q, k_ = sew('snap', sd * .078, -.2, 1.206, .010, .010, t=.0200, paint='metal', nu=4, nv=4, r=.0048)[0], 0; P.append(q)
P.append(sew('stencil', .0, .18, 1.300, .150, .060, t=.0016, paint='label', nu=16, nv=8, r=.003, tree=st_)[0]); P.append(sew('nametape', .086, -.18, 1.300, .074, .022, t=.0016, paint='label', nu=6, nv=3, r=.002, tree=st_)[0])
# zip down the front, with its pull
zs = np.linspace(1.402, 1.080, 60); Q, N = [], []
for z in zs: h = vt.ray_cast(Vector((.0004, -.6, z)), Vector((0, 1, 0))); h = h if h[0] and h[0].y < 0 else vt.find_nearest(Vector((0, -.2, z))); Q.append(np.array(h[0]) * (0, 1, 0) + (0, 0, z)); N.append(np.array((0, -1., .0)))
Q = np.array(Q); 
for _ in range(6): Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
z_ = s.ribbon('zip', Q + (0, -.0052, 0), N, .024, .0022, 'zip'); z_.data.flip_normals(); cl.weigh(z_, U['jersey'], 6); bodyonly(z_); s.tag(z_, 'zip'); P.append(z_)
g = Q[5] + (0, -.0092, 0)
for b_ in (s.box('slider', g, (1, 0, 0), (0, 0, 1), (0, -1, 0), (.009, .013, .0045), .0015, 'metal', None), s.box('pull', g + (0, -.003, -.020), (1, 0, 0), (0, 0, 1), (0, -1, 0), (.006, .030, .0022), .001, 'webbing', None)): b_.vertex_groups.clear(); cl.weigh(b_, z_, 1); P.append(b_)
# inflation handle: a red bead on a short cord, low on the left
h_ = vt.ray_cast(Vector((.128, -.6, 1.115)), Vector((0, 1, 0)))[0]; h_ = np.array(h_); P.append(s.tube('cord', s.curve([h_ + (0, .002, .035), h_ + (.002, -.006, .022), h_ + (.001, -.006, .006)], 10), .0013, 6, 'webbing', 'spine_01')); P.append(s.ball('bead', h_ + (.001, -.0075, -.004), (.0062, .0062, .0095), 12, 'red', 'spine_01'))
# collar binding and shoulder loops
vest = s.join('vest', [lo] + P[:]); 
# ================= radio in its pouch on the right breast, with the lead to the headset
R = []; h_ = np.array(vt.ray_cast(Vector((-.112, -.6, 1.262)), Vector((0, 1, 0)))[0]); nn = np.array((-.28, -1., .10)); nn /= np.linalg.norm(nn); X = np.cross((0, 0, 1.), nn); X /= np.linalg.norm(X); Yv = np.cross(nn, X); c = h_ + nn * .017; k = 'spine_03'
R.append(s.box('pouch', c - Yv * .016, X, Yv, nn, (.062, .078, .036), .006, 'webbing', k, 3)); R.append(s.box('radio', c + Yv * .030, X, Yv, nn, (.054, .060, .028), .005, 'plastic', k, 3)); R.append(s.box('strap', c + nn * .001 + Yv * .010, X, Yv, nn, (.020, .104, .0385), .003, 'webbing', k))
top = c + Yv * .060; A = lambda r, h, o: [o + Yv * h + (np.cos(a) * X + np.sin(a) * nn) * r for a in np.arange(12) / 12 * 2 * np.pi]
for x_, r_, h__ in ((-.012, .0062, .012), (.004, .0050, .009)): o = top + X * x_; R.append(s.grid([A(r_, -.002, o), A(r_, h__ - .001, o), A(r_ * .85, h__, o)], True, (2,), 'knob', 'plastic', k, 40))
o = top + X * .019; R.append(s.grid([A(.0052, -.002, o), A(.0052, .010, o), A(.0040, .014, o), A(.0036, .080, o), A(.0028, .083, o)], True, (4,), 'aerial', 'rubber', k, 40))
# lead: from the left cup, down behind the shoulder of the vest to the radio, coiled for a hand's length
def lead(p): h = vt.find_nearest(Vector(p)); a, m = np.array(h[0]), np.array(h[1]); return a + m * .006
st = np.array((.108, -.020, 1.603)); L = s.curve([st, (.112, -.020, 1.570), (.104, -.050, 1.535), lead((.095, -.09, 1.47)), lead((.060, -.16, 1.36)), lead((.030, -.19, 1.318)), lead((-.030, -.19, 1.300)), lead((-.075, -.2, 1.325)), top + nn * .0 + X * .0 + Yv * .006], 150)
for _ in range(6):  # nowhere closer to the vest than its own coils and the tape on it need
    for i in range(38, 143):
        h = vt.find_nearest(Vector(L[i])); a, m = np.array(h[0]), np.array(h[1]); want = .0100 if i < 100 else .0050; g_ = (L[i] - a) @ m
        if g_ < want: L[i] = L[i] + m * (want - g_)
    L[1:-1] = L[1:-1] * .5 + (L[:-2] + L[2:]) * .25
d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; T, Na, Nb = s.frames(L); co_ = smooth(.115, .135, d) * smooth(.300, .280, d); rr = .0042 * co_
fine = np.interp(np.linspace(0, d[-1], 620), d, np.arange(150)); at = lambda a, i: np.stack([np.interp(i, np.arange(150), a[:, q]) for q in range(3)], 1); ph = np.cumsum(np.interp(fine, np.arange(150), co_)) * 2 * np.pi / 12; r_ = np.interp(fine, np.arange(150), rr); H = at(L, fine) + at(Na, fine) * (np.cos(ph) * r_)[:, None] + at(Nb, fine) * (np.sin(ph) * r_)[:, None]
keep = np.r_[0:len(H):6]; mk = np.interp(fine, np.arange(150), co_) > .02; keep = np.array(sorted(set(keep) | set(np.where(mk)[0][::1]))); lead_ = s.tube('lead', H[keep], .0014, 5, 'rubber'); lv = verts(lead_, False); lead_.vertex_groups.clear(); a = lead_.vertex_groups.new(name='head'); b = lead_.vertex_groups.new(name='spine_03'); hw = smooth(1.50, 1.595, lv[:, 2]) * (np.arange(len(lv)) < len(lv) * .4)
for i, q in enumerate(hw): a.add([i], float(q), 'REPLACE'); b.add([i], float(1 - q), 'REPLACE')
radio = s.join('radio', R + [lead_])
# ================= an open spanner, held in the right fist
hr, dx_ = B['hand_r'], B['middle_01_r'] - B['hand_r']; dx_ /= np.linalg.norm(dx_); tr_ = B['index_01_r'] - B['pinky_01_r']; tr_ -= dx_ * (tr_ @ dx_); tr_ /= np.linalg.norm(tr_); pn = np.cross(dx_, tr_); pn *= np.sign(pn @ (B['middle_03_r'] - B['middle_01_r'] - dx_ * ((B['middle_03_r'] - B['middle_01_r']) @ dx_)) + 1e-9); mc = (B['index_01_r'] + B['pinky_01_r']) / 2 + pn * .024 + dx_ * .006
def spanner():
    hd = np.array((.125, 0)); a_ = np.radians(np.linspace(35, 325, 26) + 15); jaw = np.radians(15); u_ = np.array((math.cos(jaw), math.sin(jaw))); w_ = np.array((-u_[1], u_[0])); o_ = [hd + .0195 * np.array((math.cos(q), math.sin(q))) for q in a_]; o_ += [hd + u_ * .021 - w_ * .0078, hd - u_ * .003 - w_ * .0078, hd - u_ * .0075, hd - u_ * .003 + w_ * .0078, hd + u_ * .021 + w_ * .0078]
    keep_ = [q for q in o_ if not (q[0] < .110 and abs(q[1]) < .0075)]; k0 = next(i for i, q in enumerate(o_) if q[0] < .110 and abs(q[1]) < .0075); out_ = o_[:k0]; rest_ = [q for q in o_[k0:] if not (q[0] < .110 and abs(q[1]) < .0075)]; t_ = np.radians(np.linspace(90, 270, 14)); shank = [np.array((x, .0062)) for x in np.linspace(.104, -.085, 12)] + [np.array((-.094, 0)) + .0125 * np.array((math.cos(q), math.sin(q))) for q in np.radians(np.linspace(35, 325, 18))] + [np.array((x, -.0062)) for x in np.linspace(-.085, .104, 12)]
    L_ = np.array(out_ + shank + rest_); b_ = bmesh.new(); vs_ = [b_.verts.new((x, y, -.0032)) for x, y in L_]; f_ = b_.faces.new(vs_); r_ = bmesh.ops.extrude_face_region(b_, geom=[f_]); bmesh.ops.translate(b_, verts=[g for g in r_['geom'] if isinstance(g, bmesh.types.BMVert)], vec=(0, 0, .0064)); bmesh.ops.recalc_face_normals(b_, faces=b_.faces); bmesh.ops.triangulate(b_, faces=[f for f in b_.faces if len(f.verts) > 4]); m_ = bpy.data.meshes.new('tool'); u = b_.loops.layers.uv.new('UVMap')
    for f in b_.faces:
        k_ = abs(f.normal.z) > .5
        for l in f.loops: c_ = l.vert.co; l[u].uv = (c_.x, c_.y + (.05 if c_.z > 0 else 0)) if k_ else (c_.x + c_.y * .6, c_.z + (.10 if f.normal.y > 0 else .12))
    b_.to_mesh(m_); b_.free(); o = link(bpy.data.objects.new('tool', m_)); v_ = verts(o, False); put(o, mc + v_[:, :1] * tr_ + v_[:, 1:2] * dx_ + v_[:, 2:] * pn); s.tag(o, 'metal', 'hand_r'); s.crisp(o, 40); return o
tool = spanner()
# ================= belt
tt = tree_of(W['trousers_band']); mid = np.array((0, .012, 0.)); K = []; seg = 72; an = np.arange(seg) / seg * 2 * np.pi; bandv = verts(W['trousers_band'], False); zb = bandv[:, 2].min() + .0185
def round_(z, off):
    o = []
    for a in an: d = np.array((np.sin(a), -np.cos(a), 0)); h = tt.ray_cast(Vector((0, .01, z)) + Vector(d) * .4, Vector(-d)); o.append(np.array(h[0]) + d * off if h[0] else (o[-1] if o else np.array((0, .01, z)) + d * .15))
    o = np.array(o)
    for _ in range(6): o = np.maximum(0, 1) * (np.roll(o, 1, 0) + 2 * o + np.roll(o, -1, 0)) / 4 + np.stack([np.sin(an), -np.cos(an), 0 * an], 1) * .0002
    return o
be = s.grid([round_(zb - .017, .0002), round_(zb - .017, .0032), round_(zb, .0038), round_(zb + .017, .0032), round_(zb + .017, .0002)], True, name='belt', paint='webbing', sharp=50); cl.weigh(be, W['trousers'], 6); s.tag(be, 'webbing'); fr = round_(zb, .0045)[0]; K.append(be)
K += [s.box('buckle', fr + (0, -.0015, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0), (.046, .037, .004), .0014, 'metal', 'pelvis', 2), s.box('tip', round_(zb, .0052)[4], (.95, .3, 0), (0, 0, 1), (.3, -.95, 0), (.052, .0335, .0026), .001, 'webbing', 'pelvis')]
for a in (.62, 1.55, 2.6, -.62, -1.55, -2.6):
    i = int(a / 2 / np.pi * seg) % seg; d = np.array((np.sin(an[i]), -np.cos(an[i]), 0)); K.append(s.box('loop', round_(zb, .0052)[i], np.cross((0, 0, 1.), d), (0, 0, 1), d, (.0125, .050, .0030), .0011, 'trousers', 'pelvis'))
# a pouch with a torch on the right hip
i = int(-1.10 / 2 / np.pi * seg) % seg; d = np.array((np.sin(an[i]), -np.cos(an[i]), 0)); x = np.cross((0, 0, 1.), d); c = round_(zb, 0)[i] + d * .021 + (0, 0, -.028); K += [s.box('toolpouch', c, x, (0, 0, 1), d, (.058, .100, .034), .006, 'webbing', 'pelvis', 3), s.box('toolflap', c + d * .0015 + (0, 0, .034), x, (0, 0, 1), d, (.062, .042, .038), .005, 'webbing', 'pelvis', 3)]
belt = s.join('belt', K)
# trouser pockets, sewn on (they go with the trousers)
wt = tree_of(W['trousers_hi']); TP = []
for sd in (1, -1):
    for nm, z, w, h, t, pf in (('cargo', .640, .150, .165, .0045, .007), ('cargoflap', .728, .158, .056, .0125, .0010)): TP.append(sew(nm, sd * .24, .012, z, w, h, n=(sd, -.10, 0), t=t, puff=pf, paint='trousers', nu=10, nv=9 if h > .1 else 4, r=.006, tree=wt, src=W['trousers'])[0])
    TP.append(sew('hippocket', sd * .072, .14, .930, .115, .012, n=(sd * .25, 1, 0), t=.0016, paint='trousers', nu=8, nv=3, r=.002, tree=wt, src=W['trousers'])[0])
pockets = s.join('trousers_pockets', TP)
# ================= gloves: the hand itself a little larger, with a cuff
b0 = link(body.copy()); b0.data = body.data.copy(); b0.modifiers.clear(); uvb = np.empty(len(b0.data.loops) * 2); b0.data.uv_layers[0].data.foreach_get('uv', uvb); tb = np.floor(uvb.reshape(-1, 2))[[p.loop_start for p in b0.data.polygons]].astype(int)
bpy.context.view_layer.update(); bh = link(body.copy()); bh.data = body.data.copy(); apply(bh); lim = verts(bh, False)[:len(b0.data.vertices)]; put(b0, lim); g0 = cl.part(b0, lambda c: (tb[:, 0] == 2) & np.isin(tb[:, 1], (0, 2)) & (np.abs(c[:, 0]) > .33), 'gloves_0')
wrist = lambda p: .55 + (((flip(p) - B['lowerarm_l']) @ (B['hand_l'] - B['lowerarm_l'])) / ((B['hand_l'] - B['lowerarm_l']) ** 2).sum() - .97)
cl.cut(g0, lambda p: wrist(p) - .55); co = verts(g0, False); n = normals(g0); co = co + n * .0026; co = cl.relax(co, edges(g0), 5, .4, np.where(cl.border(g0), 0, 1.)); body_t = tree_of(bh); co = cl.outside(co, body_t, np.full(len(co), .0016)); put(g0, co)
gl = cl.finer(g0, 'gloves'); gh = cl.finer(gl, 'gloves_hi', 2); p = verts(gh, False); n = normals(gh); q = flip(p); w = np.zeros(len(p))
for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
    for i in (1, 2, 3): c = B[f'{f}_0{i}_l']; d = TL[f'{f}_0{i}_l'] - c; d /= np.linalg.norm(d); r = np.linalg.norm(q - c, axis=1); w += np.exp(-(r / .012) ** 2) * np.sin((q - c) @ d * 2 * np.pi / .0052 + 2 * fl.noise(p, 180, i)) * .00045
h = w + fl.fbm(p, 70, 3, 5) * .0006; put(gh, p + n * h[:, None]); put(gl, verts(gh, False)[:len(gl.data.vertices)]); put(g0, verts(gh, False)[:len(g0.data.vertices)])
bones_only = lambda o: None
GP = []
def swap_(o, S):  # the knitted cuff stays round the sleeve when the wrist bends
    h = o.vertex_groups['hand' + S]; t = o.vertex_groups.get('lowerarm_twist' + S) or o.vertex_groups.new(name='lowerarm_twist' + S)
    for v in o.data.vertices:
        for x in [g.weight for g in v.groups if g.group == h.index]: h.add([v.index], x * .1, 'REPLACE'); t.add([v.index], x * .9, 'ADD')
for sd, S in ((1, '_l'), (-1, '_r')): o = cl.band('cuff' + S, gl, lambda p: (p[:, 0] * sd > 0), B['lowerarm' + S] - B['hand' + S], [(.003, .0066), (.009, .0068), (.021, .0072), (.024, .0060), (.019, .0048)], body_t); cl.weigh(o, b0, 6); swap_(o, S); s.tag(o, 'gloveknit'); GP.append(o)
for o in (gl, gh, g0): s.tag(o, 'glove'); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
gloves = s.join('gloves', [gl] + GP)
# ================= boots: sections round the foot, turning from the shaft to the toe
Z0 = -.022; BO = []
for sd, S in ((1, '_l'), (-1, '_r')):
    an_, ba = B['foot' + S].copy(), B['ball' + S].copy(); f = ba - an_; f[2] = 0; f /= np.linalg.norm(f); side = np.cross((0, 0, 1.), f); up = np.array((0, 0, 1.)); O = an_ * (1, 1, 0); foot = (verts(bh, False)); foot = foot[(foot[:, 2] < .10) & (foot[:, 0] * sd > .02)]; lf = (foot - O) @ f; toe, heel = lf.max(), lf.min(); lw = (foot - O) @ side; wmid = lambda l: np.interp(l, np.linspace(heel, toe, 12), [np.mean([lw[(np.abs(lf - x) < .012)].max(), lw[(np.abs(lf - x) < .012)].min()]) if (np.abs(lf - x) < .012).any() else 0 for x in np.linspace(heel, toe, 12)]); half = lambda l: np.interp(l, np.linspace(heel, toe, 12), [(lw[(np.abs(lf - x) < .012)].max() - lw[(np.abs(lf - x) < .012)].min()) / 2 for x in np.linspace(heel, toe, 12)])
    if sd > 0: print('foot', round(heel, 3), round(toe, 3), [round(float(half(x)), 3) for x in np.linspace(heel, toe, 6)])
    n_ = 40; ta = np.arange(n_) / n_ * 2 * np.pi; pt = lambda l, w, z: O + f * l + side * w + up * z
    H0, T0 = heel - .010, toe + .016; Lh = T0 - H0
    def shaft(z): # rings round the shin; angle 0 at the front
        yb, yf = np.interp(z, [.04, .07, .10, .14, .20], [H0 + .001, H0 + .003, H0 + .011, H0 + .016, H0 + .012]), np.interp(z, [.085, .10, .14, .20], [.066, .048, .036, .034]); w = np.interp(z, [.05, .09, .14, .20], [.036, .037, .038, .040]); return [pt((yf + yb) / 2 + (yf - yb) / 2 * np.sign(math.cos(a)) * abs(math.cos(a)) ** .9, w * math.sin(a) + wmid(0) * .5, z) for a in ta]
    rows = [shaft(z) for z in (.200, .180, .160, .142, .126, .112)]
    # then rings leaning forward about the bend of the instep, until they stand across the foot
    def ring(t): # t 0 lying (ankle) .. 1 standing at the toe
        pass
    prof_top = lambda l: np.interp(l, [H0, .045, .066, .085, .110, .135, .160, T0 - .035, T0 - .015, T0 - .004, T0], [.100, .108, .096, .083, .070, .061, .055, .0500, .0420, .0270, .012])
    def ws(l):  # half width of the upper at the sole
        e = np.clip((T0 - l) / .055, 0, 1); g = np.clip((l - H0) / .032, 0, 1); return (np.maximum(half(np.clip(l, heel + .015, toe - .035)) + .006, .031)) * math.sqrt(max(0, 1 - (1 - e) ** 2.4)) * math.sqrt(max(0, 1 - (1 - g) ** 2.2))
    piv = np.array((.060, .100)); 
    for k in range(1, 13):  # leaning
        th = k / 12 * math.pi / 2 * .98; r_ = []
        for a in ta:
            ca, sa = math.cos(a), math.sin(a)  # ca 1 front/top, -1 back/bottom
            back = np.array((H0 + .001, .112)) if False else None; dl, dz = -math.cos(th), -math.sin(th); far = min((piv[0] - (H0 + .002)) / max(math.cos(th), 1e-3), (piv[1] - .004) / max(math.sin(th), 1e-3)); near = -.004; m = (near + far) / 2; q = m - (far - near) / 2 * np.sign(ca) * abs(ca) ** (.85 if ca > 0 else .55); l, z = piv[0] + dl * q, piv[1] + dz * q; w = np.interp(z, [.0, .03, .07, .11], [ws(np.clip(l, H0 + .004, .06)), ws(np.clip(l, H0 + .004, .06)) + .001, .036, .038]); r_.append(pt(l, w * np.sign(sa) * abs(sa) ** (.8 if ca > 0 else .8 - .42 * smooth(.25, .6, math.sin(th))) + wmid(np.clip(l, 0, .1)) * .8, z))
        rows.append(r_)
    for l in np.r_[np.linspace(.075, T0 - .040, 8), T0 - .026, T0 - .014, T0 - .006, T0 - .0015]:
        zt = prof_top(l); w = ws(l); zb_ = .002; r_ = []
        for a in ta: ca, sa = math.cos(a), math.sin(a); z = (zt + zb_) / 2 + (zt - zb_) / 2 * np.sign(ca) * abs(ca) ** .75; r_.append(pt(l, w * np.sign(sa) * abs(sa) ** .62 * np.interp(z / zt, [0, .45, 1], [1, 1.0, .80]) + wmid(np.clip(l, 0, toe - .03)), z))
        rows.append(r_)
    rows = np.array(rows); 
    for _ in range(1): rows[1:-1] = rows[1:-1] * .6 + (rows[:-2] + rows[2:]) * .2
    ub = s.grid(rows, True, (len(rows) - 1,), 'upper', 'boot', flip=sd > 0 or True); 
    if normals(ub)[3 * n_ + 0] @ f < 0: ub.data.flip_normals()
    BO.append((ub, sd)); ut = tree_of(ub)
    # collar of the shaft
    top_ = np.array(shaft(.2)); cc = top_.mean(0); BO.append((s.grid([top_ + (0, 0, -.004), top_ + (top_ - cc) * .02 + (0, 0, .0), top_ + (top_ - cc) * .02 + (0, 0, .010), top_ - (top_ - cc) * .02 + (0, 0, .013), top_ - (top_ - cc) * .09 + (0, 0, .004), top_ - (top_ - cc) * .10 - (0, 0, .03)], True, name='collar', paint='leather'), sd))
    # sole: outline in rows, with a heel
    m_ = 28; ls = H0 - .002 + (Lh + .004) * (1 - np.cos(np.linspace(0, np.pi, m_))) / 2; ls[0] += .0004; ls[-1] -= .0004; w_ = np.array([ws(np.clip(l, H0 + .0006, T0 - .0006)) + .0026 for l in ls]); w_[0] = w_[-1] = .004; cen = np.array([wmid(np.clip(l, 0, toe - .03)) for l in ls]); out = np.r_[np.stack([ls, cen + w_], 1), np.stack([ls, cen - w_], 1)[::-1]]
    for _ in range(3): out = out * .5 + (np.roll(out, 1, 0) + np.roll(out, -1, 0)) * .25
    dd = np.r_[0, np.cumsum(np.linalg.norm(np.roll(out, -1, 0) - out, axis=1))]; o2 = np.r_[out, out[:1]]; uu = np.linspace(0, dd[-1], 65)[:-1]; out = np.stack([np.interp(uu, dd, o2[:, i]) for i in (0, 1)], 1)
    for _ in range(2): out = out * .5 + (np.roll(out, 1, 0) + np.roll(out, -1, 0)) * .25
    mid_ = out.mean(0); arch_ = lambda l: Z0 + .0085 * np.exp(-(((l - .035) / .024) ** 4)) + .010 * smooth(T0 - .06, T0 + .01, l) ** 2
    def lay(k, z): return [pt(mid_[0] + (l - mid_[0]) * k, mid_[1] + (w - mid_[1]) * k, z(l) if callable(z) else z) for l, w in out]
    so = s.grid([lay(.60, .0160), lay(.86, .0120), lay(.93, .0100), lay(.965, .0090), lay(1.0, .0075), lay(1.0, .0022), lay(.985, .0012), lay(.985, -.0006), lay(1.005, -.002), lay(1.0, lambda l: arch_(l) + .003), lay(.975, lambda l: arch_(l))], True, name='sole', paint='sole', sharp=42); 
    if (verts(so, False)[4 * len(out)] - pt(*mid_, 0)) @ normals(so)[4 * len(out)] < 0: so.data.flip_normals()
    BO.append((so, sd)); bt = s.mesh('tread', lay(.975, lambda l: arch_(l)), [list(range(len(out)))], [(l, w + .2 * sd) for l, w in out], 'sole'); 
    if bt.data.polygons[0].normal.z > 0: bt.data.flip_normals()
    BO.append((bt, sd))
    # laces through eyelets, up the instep
    zs_ = [(.118, .070), (.104, .079), (.089, .090), (.072, .104), (.056, .122), (.0475, .140), (.045, .158), (.046, .176)]; ey = []
    for l, z in zs_:
        r_ = []
        for q in (1, -1): d_ = up * .6 + f * .8 if l > .06 else f; h = ut.ray_cast(Vector(pt(l, .0135 * q + wmid(np.clip(l, 0, .1)) * .8, z) + d_ * .05), Vector(-d_), .12); g = np.array(h[0]) if h[0] else pt(l, .0135 * q, z); nm = np.array(h[1]) if h[0] else f; nm = nm if nm @ d_ > 0 else -nm; r_.append((g, nm)); a_ = np.cross(nm, up); a_ /= np.linalg.norm(a_); b_ = np.cross(nm, a_); c8 = np.arange(8) / 8 * 2 * np.pi; rg = lambda r, h: g + nm * h + (np.cos(c8)[:, None] * a_ + np.sin(c8)[:, None] * b_) * r; BO.append((s.grid([rg(.0040, -.0004), rg(.0038, .0010), rg(.0024, .0010), rg(.0018, -.0002)], True, (3,), 'eyelet', 'metal'), sd))
        ey.append(r_)
    for i in range(len(ey) - 1):
        for q in (0, 1): a_, b_ = ey[i][q], ey[i + 1][1 - q]; m1 = (a_[0] + b_[0]) / 2; h = ut.find_nearest(Vector(m1)); nn_ = (a_[1] + b_[1]) / 2; nn_ /= np.linalg.norm(nn_); BO.append((s.tube('lace', s.curve([a_[0] - a_[1] * .001, a_[0] + a_[1] * .0022, m1 + nn_ * (.0036 + .0014 * q), b_[0] + b_[1] * .0022, b_[0] - b_[1] * .001], 9), .0015, 5, 'lace', cap=False), sd))
    a_, b_ = ey[0]; BO.append((s.tube('lace', s.curve([a_[0], a_[0] + a_[1] * .002, (a_[0] + b_[0]) / 2 + a_[1] * .003, b_[0] + b_[1] * .002, b_[0]], 7), .0015, 5, 'lace', cap=False), sd))
    wl = pt(T0 - .035, wmid(toe - .03), .048)
for o, sd in BO:  # by height and length: shin, foot, toes
    S = '_l' if sd > 0 else '_r'; v = verts(o, False); an_, ba = B['foot' + S], B['ball' + S]; f = (ba - an_) * (1, 1, 0); f /= np.linalg.norm(f); l = (v - ba) @ f; sh = smooth(.075, .135, v[:, 2] + .25 * np.minimum(0, (v - an_) @ f - .03)); to = smooth(-.016, .022, l) * (1 - sh); o.vertex_groups.clear()
    for nme, w in (('calf', sh), ('foot', 1 - sh - to), ('ball', to)):
        g = o.vertex_groups.new(name=nme + S)
        for i in np.where(w > .003)[0]: g.add([int(i)], float(w[i]), 'REPLACE')
boots = s.join('boots', [o for o, _ in BO])
KEEP = ('vest', 'vest_hi', 'vest_0', 'belt', 'radio', 'boots', 'gloves', 'gloves_hi', 'gloves_0', 'trousers_pockets', 'tool', 'skeleton')
for q in list(bpy.data.objects):
    if q.name not in KEEP: bpy.data.objects.remove(q)
for q in bpy.data.objects:
    if q.type == 'MESH': print(q.name, sum(len(p.vertices) - 2 for p in q.data.polygons), 'triangles')
save('gear')
