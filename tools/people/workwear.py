# workwear.py: what the other jobs wear and carry, made on the clothes of uniform.py: pockets, plackets and cuffs of the overall, the officer's shirt and the straight trousers; orange life jacket,
# body armour, reflective bands, tool pouches, tie-down chains, letters on the vest; hard hat, cap, combat helmet, sunglasses. -> workwear.blend
from headform import *
import re, bmesh, fields as fl, vestlines as vl
B = {b.name: np.array(b.head_local) for b in rig.data.bones}; tree_of = lambda o: BVHTree.FromPolygons(verts(o, False).tolist(), [list(p.vertices) for p in o.data.polygons]); up_ = np.array((0, 0, 1.))
D = {}
for f in ('uniform_overall', 'uniform_slacks', 'uniform_white', 'uniform_silver'): D.update({n: o for n, o in take(f).items() if o.type == 'MESH'})
D.update(take('gear', 'vest', 'vest_0', 'boots')); D.update(take('uniform_trousers', 'trousers_band'))
for o in D.values(): o.parent = None; o.modifiers.clear()
bo = tree_of(D['boots'])
for n in ('slacks', 'slacks_hi', 'silver', 'silver_hi'):  # over the laces, not through them
    v = verts(D[n], False); k = np.where((v[:, 2] < .17) & (v[:, 1] < .02))[0]; v[k] = cl.outside(v[k], bo, .0115 * smooth(.17, .15, v[k, 2])); put(D[n], v)
for n in ('overall', 'overall_hi', 'white', 'white_hi'):  # and what is tucked in goes under the waistband
    v = verts(D[n], False); k = (.019 if 'white' in n else .011) * smooth(1.092, 1.062, v[:, 2]) * (np.abs(v[:, 0]) < .21); r = np.hypot(v[:, 0], v[:, 1]) + 1e-6; v[:, 0] -= v[:, 0] / r * k; v[:, 1] -= v[:, 1] / r * k; put(D[n], v)
def outward(o, mid): 
    if ((verts(o, False) - mid) * normals(o)).sum() < 0: o.data.flip_normals()
    return o
for n in ('overall_collar', 'white_collar'): v = verts(D[n], False); N_ = normals(D[n]); near = ((v[:, None] - v[None]) ** 2).sum(-1) < .022 ** 2; up = (N_ * (v - (near @ v) / near.sum(1)[:, None])).sum(); print(n, 'normals out', up.round(3)); up < 0 and D[n].data.flip_normals()  # the section of a turned collar is almost closed: out is away from its middle
def even(o, n=14, off=.0004):  # the garment without its folds: what is sewn on spans them
    q = link(o.copy()); q.data = o.data.copy(); p = verts(o, False); p = cl.relax(p, edges(o), n, .5, np.where(cl.border(o), 0, 1.)); put(q, cl.outside(p, tree_of(o), np.full(len(p), off))); t = tree_of(q); bpy.data.objects.remove(q); return t
T = {n: tree_of(D[n]) for n in ('overall', 'slacks', 'white', 'vest', 'silver')}; E_ = {n: even(D[n]) for n in ('overall', 'slacks', 'white', 'vest', 'silver')}
for n in ('overall', 'white'): cl.settle(D[n])
cl.shins(D['slacks'], .055); s.rim(D['slacks'], .022, steps=2, edge=lambda c: c[:, 2] < .3); s.tag(D['slacks'], 'slack')
cl.shins(D['silver'], .055); s.rim(D['silver'], .030, steps=2, edge=lambda c: c[:, 2] < .3); s.tag(D['silver'], 'silver')
def sew(src, name, at, w, h, n=None, turn=0, t=.0016, paint='overall', puff=0, nu=8, nv=8, r=.006, drop=.0006, tree=None, around=None, wide=6):  # onto a garment, by a point near its surface
    tree = tree or E_[src]; q = tree.find_nearest(Vector(at)); p, m = np.array(q[0]), np.array(q[1]); m = np.array(n, float) if n is not None else m * (1 if m @ (p - (0, .02, at[2])) > 0 else -1); m[2] *= .4; m /= np.linalg.norm(m); up = up_ - m * (up_ @ m); up /= np.linalg.norm(up); a = math.radians(turn); up = up * math.cos(a) + np.cross(m, up) * math.sin(a); o = s.patch(name, tree, p, m, up, w, h, t, nu, nv, r, puff, paint, drop=drop, around=around); cl.weigh(o, D[src], wide); s.tag(o, paint); return o
def stiff(o):  # a hard thing moves as one piece
    W = {}; n = len(o.data.vertices)
    for v in o.data.vertices:
        for g in v.groups: W[g.group] = W.get(g.group, 0) + g.weight / n
    for g in o.vertex_groups:
        if g.index in W: g.add(range(n), W[g.index], 'REPLACE')
    return o
def button(src, at, r=.0055, t=.0030, paint='button', n=None): return stiff(sew(src, 'button', at, 2 * r, 2 * r, n=n, t=t, paint=paint, nu=4, nv=4, r=r * .98, wide=12))
def down(tree, x, z0, z1, n, off, soft=6, front=True):  # a line down the middle of the chest
    Q = []; g = -1 if front else 1
    for z in np.linspace(z0, z1, n): h = tree.ray_cast(Vector((x, .6 * g, z)), Vector((0, -g, 0))); Q.append(np.array(h[0]) if h[0] and h[0].y * g > 0 else Q[-1] + (0, 0, (z1 - z0) / (n - 1)))
    Q = np.array(Q)
    for _ in range(soft): Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
    return Q + (0, off * g, 0)
def follow(o, src, n=6): o.vertex_groups.clear(); cl.weigh(o, D[src], n); return o
OUT = {}
def done(name, L): OUT[name] = s.join(name, L); return OUT[name]
# ================= the overall: placket, two chest pockets with buttoned flaps, cuffs
def front(src, paint, z0, z1, w=.030, off=.0004, t=.0016): Q = down(E_[src], .003, z0, z1, 46, off); o = s.ribbon('placket', Q, [np.array((0, -1., 0))] * len(Q), w, t, paint); o.data.flip_normals(); return follow(o, src), Q
P = [front('overall', 'overall', 1.435, 1.052)[0]]
for sd in (1, -1):
    P += [sew('overall', 'pocket', (sd * .083, -.18, 1.268), .105, .125, turn=sd * 3, t=.0022, puff=.003, nu=9, nv=10, r=.010), sew('overall', 'flap', (sd * .083, -.18, 1.326), .112, .046, turn=sd * 3, t=.0075, puff=.0005, nu=9, nv=5, r=.012)]; P.append(button('overall', (sd * .083, -.185, 1.312), t=.0100))
for n in ('overall_collar', 'overall_cuff_l', 'overall_cuff_r'): o = follow(D[n], 'overall', 5); s.tag(o, 'overall'); P.append(o)
done('overall_sewn', P)
# straps over the breast with the service and the name, gold thread on the cloth of the overall
done('names', [sew('overall', 'tape_r', (-.083, -.18, 1.362), .112, .024, turn=-3, t=.0016, paint='tapes', nu=9, nv=3, r=.0015, drop=-.0010), sew('overall', 'tape_l', (.083, -.18, 1.362), .112, .024, turn=3, t=.0016, paint='tapes', nu=9, nv=3, r=.0015, drop=-.0010)])
# ================= straight trousers: band, slanting pockets, hip pockets with flaps, a rule pocket on the right leg
sb = follow(D['slacks_band'], 'slacks', 5); s.tag(sb, 'slack'); P = [sb]
for sd in (1, -1):
    P.append(sew('slacks', 'side', (sd * .165, -.045, .965), .026, .155, n=(sd * .8, -.6, 0), turn=sd * 14, t=.0009, paint='slack', nu=4, nv=12, r=.002)); P += [sew('slacks', 'hip', (sd * .088, .14, .912), .106, .115, n=(sd * .25, 1, 0), t=.0016, puff=.002, paint='slack', nu=9, nv=9, r=.010, drop=.0035), sew('slacks', 'hipflap', (sd * .088, .14, .960), .112, .040, n=(sd * .25, 1, 0), t=.0050, paint='slack', nu=9, nv=4, r=.009)]
q = verts(D['slacks'], False); q = q[(np.abs(q[:, 2] - .66) < .03) & (q[:, 0] < -.01)]; mid = np.array((*((q.min(0) + q.max(0)) / 2)[:2], .66)); P.append(sew('slacks', 'rule', (-.24, .02, .66), .085, .170, n=(-1, .1, 0), t=.0018, puff=.002, paint='slack', nu=7, nv=10, r=.006, around=mid))
done('slacks_sewn', P)
# ================= the silver trousers: band, a flap over the fly with snaps, large pockets on the hips
sb = follow(D['silver_band'], 'silver', 5); s.tag(sb, 'silver'); Q = down(E_['silver'], .012, 1.000, .845, 12, .0008); fl_ = s.ribbon('fly', Q, [np.array((0, -1., 0))] * len(Q), .052, .0022, 'silver'); fl_.data.flip_normals() if normals(fl_)[:, 1].mean() > 0 else 0; P = [sb, follow(fl_, 'silver')]
for z in (.985, .930, .875): P.append(button('silver', (.022, -.2, z), .0075, .0062, 'metal'))
for sd in (1, -1): P += [sew('silver', 'hip', (sd * .20, .010, .845), .150, .190, n=(sd, .1, 0), t=.0030, puff=.007, paint='silver', nu=10, nv=11, r=.010), sew('silver', 'hipflap', (sd * .20, .010, .925), .160, .055, n=(sd, .1, 0), t=.0090, puff=.002, paint='silver', nu=10, nv=4, r=.008), button('silver', (sd * .22, .010, .912), .0070, .0125, 'metal', n=(sd, .1, 0))]
done('silver_sewn', P)
# ================= sleeves rolled up to above the elbow: the cloth turned over twice. The sleeve below it is drawn in under the roll in the game (crewman.js)
P = []
for sd, S in ((1, '_l'), (-1, '_r')):
    a, b = B['upperarm' + S], B['lowerarm' + S]; ax = (b - a) / np.linalg.norm(b - a); c0 = a + (b - a) * .84; x = np.cross((0, 1., 0), ax); x /= np.linalg.norm(x); y = np.cross(ax, x); an = np.arange(44) / 44 * 2 * np.pi; o_ = []
    for g in an: d = x * math.cos(g) + y * math.sin(g); h = T['overall'].ray_cast(Vector(c0 + d * .10), Vector(-d), .10); o_.append(.10 - h[3] if h[0] else .055)
    o_ = np.array(o_); 
    for _ in range(5): o_ = np.maximum(o_ * .5 + (np.roll(o_, 1) + np.roll(o_, -1)) * .25, o_ * .985)
    R = [c0[None] + ax * (h + .0030 * np.sin(an * 2 + h * 40 + sd))[:, None] + (x[None] * np.cos(an)[:, None] + y[None] * np.sin(an)[:, None]) * (o_ + k + (.0016 * np.sin(an * 7 + 3 * np.sin(an * 2) + h * 90) if -.030 < h < .034 and k > 0 else 0))[:, None] for h, k in ((-.034, -.006), (-.036, .0025), (-.029, .0068), (-.012, .0074), (-.003, .0058), (-.001, .0052), (.001, .0100), (.010, .0128), (.024, .0120), (.034, .0086), (.037, .0020), (.034, -.0060), (.016, -.0160))]
    q = s.grid(R, True, name='roll', paint='overall'); q.data.flip_normals() if (normals(q)[44 * 3:44 * 9] * (verts(q, False)[44 * 3:44 * 9] - c0)).sum() < 0 else 0; P.append(follow(q, 'overall', 24))
done('rolled', P)
# ================= the officer's shirt: placket with buttons, pockets, shoulder boards with the bars of a chief mate
pl, Q = front('white', 'white', 1.440, 1.055, .032); P = [pl] + [button('white', Q[i] + (0, -.001, 0), .0048, .0042) for i in (6, 14, 22, 30, 38)]
for sd in (1, -1):
    P += [sew('white', 'pocket', (sd * .083, -.18, 1.275), .100, .115, turn=sd * 3, t=.0018, puff=.002, paint='white', nu=9, nv=9, r=.012), sew('white', 'flap', (sd * .083, -.18, 1.326), .106, .042, turn=sd * 3, t=.0055, paint='white', nu=9, nv=5, r=.014), button('white', (sd * .083, -.185, 1.314), .0048, .0078)]
    a, b = np.array((sd * .104, .016, 1.60)), np.array((sd * .190, .020, 1.60)); L = []
    for t in np.linspace(0, 1, 12): g = a + (b - a) * t; h = E_['white'].ray_cast(Vector(g), Vector((0, 0, -1))); L.append((np.array(h[0]) + (0, 0, .0045), np.array(h[1])))
    N = np.array([n for _, n in L]); N = np.stack([np.convolve(np.pad(N[:, i], 3, mode='edge'), np.ones(7) / 7, 'valid') for i in range(3)], 1); N *= np.sign(N[:, 2:3]); N /= np.linalg.norm(N, axis=1, keepdims=True); G = np.array([g for g, _ in L]); e = s.ribbon('board', G, N, .052, .0030, 'gold'); e.data.flip_normals() if normals(e)[:, 2].mean() < 0 else 0; P.append(follow(e, 'white'))
for n in ('white_collar',): o = follow(D[n], 'white', 5); s.tag(o, 'white'); P.append(o)
done('white_sewn', P)
# ================= orange life jacket: grown from the overall, foam panels in front and behind, a thick collar round the neck, black straps
o0 = D['overall_0']; uvj = np.empty(len(o0.data.loops) * 2); o0.data.uv_layers[0].data.foreach_get('uv', uvj); tl = np.floor(uvj.reshape(-1, 2))[[p.loop_start for p in o0.data.polygons]].astype(int)
def bodyonly(o, share=.35):  # it goes with the chest, as the vest does
    N_ = {g.index: g.name for g in o.vertex_groups}; get = {n: (o.vertex_groups.get(n) or o.vertex_groups.new(name=n)) for n in ('spine_01', 'spine_02', 'spine_03')}
    for v in o.data.vertices:
        a = [(g.group, g.weight) for g in v.groups if re.match('(upperarm|lowerarm|hand|clavicle|thigh|neck|head)', N_.get(g.group, ''))]; w = sum(x for _, x in a); cla = share * float(smooth(1.38, 1.45, v.co.z) * smooth(.04, .10, abs(v.co.x)))
        for g, x in a: o.vertex_groups[N_[g]].remove([v.index])
        lo_ = float(smooth(1.30, 1.20, v.co.z)); g_ = 'clavicle_l' if v.co.x > 0 else 'clavicle_r'; g_ = o.vertex_groups.get(g_) or o.vertex_groups.new(name=g_); g_.add([v.index], w * cla, 'ADD'); get['spine_03'].add([v.index], w * (1 - cla) * (1 - lo_), 'ADD'); get['spine_02'].add([v.index], w * (1 - cla) * lo_, 'ADD')
    return o
def shell(name, cuts, thick, rounds, paint, rim=.04):  # a second skin over the overall, thick(points) off it
    v = cl.part(o0, lambda c: np.isin(tl[:, 1], (1, 3)), name + '_0')
    for f in cuts: cl.cut(v, f)
    co = verts(v, False); E = edges(v); ed = cl.border(v); n = normals(v); co = co + n * thick(co)[:, None]; co = cl.relax(co, E, rounds, .5, np.where(ed, .25, 1.)); co = cl.outside(co, T['overall'], np.where(ed, .85, 1.) * thick(co)); put(v, cl.relax(co, E, 3, .4)); lo = cl.finer(v, name); bpy.data.objects.remove(v); cl.weigh(lo, D['overall'], 6); bodyonly(lo); s.tag(lo, paint); lo.data.polygons.foreach_set('use_smooth', [True] * len(lo.data.polygons)); return lo
fr = lambda p: smooth(.01, -.05, p[:, 1])
arm_ = lambda p: np.hypot((np.abs(p[:, 0]) - .222) / np.where(np.abs(p[:, 0]) < .222, .086, .09), (p[:, 2] - 1.315) / np.where(p[:, 2] < 1.315, .150, .130)) - 1
def soft(o, seams):  # foam under cloth: drawn in along the seams, with small wrinkles
    p = verts(o, False); l = seams(p); w = np.clip(1 - np.abs(fl.noise(p * (.5, .5, 1), 26, 41)) * 2.2, 0, 1) ** 1.6; put(o, p + normals(o) * (-.0050 * np.exp(-(l / .007) ** 2) + .0026 * (w - .3) + .0012 * fl.fbm(p, 50, 3, 9))[:, None]); return o
side_ = lambda p: np.abs(np.abs(p[:, 0]) - .128) + 9. * (p[:, 2] > 1.33)
kap = lambda p: .010 + .046 * fr(p) * smooth(.150, .105, np.abs(p[:, 0])) * smooth(1.455, 1.40, p[:, 2]) + .020 * smooth(.05, .09, p[:, 1]) * smooth(.150, .10, np.abs(p[:, 0]))
k_ = shell('kapok', [lambda p: p[:, 2] - 1.078, arm_, lambda p: .176 - np.abs(p[:, 0]), lambda p: np.where(p[:, 1] < 0, np.maximum(np.abs(p[:, 0]) - .009, np.hypot(p[:, 0] / .080, (p[:, 2] - 1.500) / .115) - 1 + 9 * (p[:, 2] < 1.36) * 0), np.hypot(p[:, 0] / .085, (p[:, 2] - 1.535) / .055) - 1)], kap, 16, 'kapok')
soft(k_, lambda p: np.minimum(side_(p), np.where(p[:, 1] < 0, np.abs(p[:, 2] - 1.245 - .001), np.abs(p[:, 2] - 1.215)))); kt = tree_of(k_); D['kapok_'] = k_; T['kapok_'] = kt; E_['kapok_'] = even(k_, 6); s.rim(k_, .030, steps=3, even=8); P = [k_]
# collar: a padded horseshoe from breast to breast round the back of the neck
L = []; rad = []
for a in np.linspace(-1, 1, 41):
    t = a * 2.62; x = .104 * math.sin(t); y = .016 + .086 * math.cos(t) if abs(t) < math.pi / 2 else .012 + .110 * math.cos(t); z = 1.512 - .060 * float(smooth(.35, 1.0, abs(a))) - .012 * math.cos(t); L.append((x, y, z)); rad.append(1 - .35 * float(smooth(.80, 1.0, abs(a))))
L = np.array(L); g = np.arange(18) / 18 * 2 * np.pi; tan = np.gradient(L, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True); ro = []
for p, t, r in zip(L, tan, rad):
    o_ = np.array((p[0], (p[1] - .012), 0)); o_ -= t * (o_ @ t); o_ /= np.linalg.norm(o_); w_ = np.cross(t, o_); w_ = w_ * np.sign(w_[2]); ax1 = w_ * .94 + o_ * .34; ax1 /= np.linalg.norm(ax1); ax2 = o_ - ax1 * (o_ @ ax1); ax2 /= np.linalg.norm(ax2); ro.append(p + (np.cos(g)[:, None] * ax1 * .050 + np.sin(g)[:, None] * ax2 * .026) * r)
c_ = s.grid(ro, True, True, 'collar', 'kapok'); c_.data.flip_normals() if (normals(c_) * (verts(c_, False) - L[np.argmin(((verts(c_, False)[:, None] - L[None]) ** 2).sum(-1), 1)])).sum() < 0 else 0
v = verts(c_, False); hw = smooth(1.46, 1.50, v[:, 2]); c_.vertex_groups.clear(); a, b = c_.vertex_groups.new(name='spine_03'), c_.vertex_groups.new(name='neck_01'); [(a.add([i], 1 - .35 * float(q), 'REPLACE'), b.add([i], .35 * float(q), 'REPLACE')) for i, q in enumerate(hw)]
def hoop(tree, z, w, off, paint, thick=.0018, seg=72, axis=None, mid=(0, .01, 0), rows=1, soft=6, tilt=0, flat=True, far=None):  # a band round the body or a limb, drawn tight over hollows
    mid = np.array(mid, float); ax = up_ if axis is None else np.asarray(axis, float) / np.linalg.norm(axis); x = np.cross((0, 1., 0), ax); x /= np.linalg.norm(x); y = np.cross(ax, x); an = np.arange(seg) / seg * 2 * np.pi; R = []; far = .085 if far is None else far
    for h in np.linspace(-w / 2, w / 2, rows + 1):
        o = []; m = mid * ((1, 1, 0) if axis is None else (1, 1, 1)) + (up_ * z if axis is None else 0) + ax * h
        for a in an: d = x * math.cos(a) + y * math.sin(a); hh = tree.ray_cast(Vector(m + ax * tilt * math.sin(a)), Vector(d), .34) if axis is None else tree.ray_cast(Vector(m + d * far + ax * tilt * math.sin(a)), Vector(-d), far); o.append(np.linalg.norm(np.array(hh[0]) - m - ax * tilt * math.sin(a)) if hh[0] else (o[-1] if o else .06))
        o = np.array(o); lim = np.maximum(np.maximum(o, np.roll(o, 1)), np.roll(o, -1))
        for _ in range(soft): lim = np.maximum((np.roll(lim, 1) + 2 * lim + np.roll(lim, -1)) / 4, o)
        R.append((m, lim))
    if flat: lim = np.max([r for _, r in R], 0); R = [(m, lim) for m, _ in R]
    at = lambda i, h, k: np.array([R[i][0] + ax * (h + tilt * math.sin(a)) + (x * math.cos(a) + y * math.sin(a)) * (r + k) for a, r in zip(an, R[i][1])]); G = [at(0, -.0004, off - .003), at(0, 0, off + thick)] + [at(i, 0, off + thick) for i in range(1, rows)] + [at(rows, 0, off + thick), at(rows, .0004, off - .003)]; o = s.grid(G, True, name='band', paint=paint, sharp=50)
    if ((verts(o, False) - mid) * normals(o) * ((1, 1, 0) if axis is None else 1)).sum() < 0: o.data.flip_normals()
    return o, R, (x, y)
for z in (1.300, 1.150):
    b_, R, _ = hoop(kt, z, .038, .0010, 'webbing', .0022, rows=2); P.append(bodyonly(follow(b_, 'kapok_'))); h = tree_of(b_).ray_cast(Vector((0, -.6, z)), Vector((0, 1, 0))); f_ = np.array(h[0]); K = [s.box('buckle', f_ + (0, -.0045, 0), (1, 0, 0), up_, (0, -1, 0), (.058, .046, .0110), .0035, 'plastic', None, 2)]; P += [bodyonly(follow(q, 'kapok_', 1)) for q in K]
for sd in (1, -1): P += [bodyonly(sew('kapok_', 'refl', (sd * .078, -.2, 1.372), .050, .075, turn=sd * 8, t=.0022, paint='reflective', nu=6, nv=8, r=.002)), bodyonly(sew('kapok_', 'reflb', (sd * .060, .2, 1.385), .050, .075, t=.0022, paint='reflective', nu=6, nv=8, r=.002))]
done('kapok', P + [c_])
# ================= body armour of the armed watch: plates in a dark cover that reaches to the shoulders, bands of webbing in rows on breast, back and sides, magazine pouches, a radio
plate = lambda p: .013 + .024 * smooth(.150, .128, np.abs(p[:, 0])) * smooth(1.455, 1.40, p[:, 2]) * (fr(p) + smooth(.04, .07, p[:, 1])); wide_ = lambda p: np.interp(p[:, 2], [1.105, 1.262, 1.275, 1.300, 1.340, 1.42, 1.47, 1.55], [.40, .30, .176, .156, .146, .143, .150, .150])
a_ = shell('armour', [lambda p: p[:, 2] - 1.098, lambda p: wide_(p) - np.abs(p[:, 0]), lambda p: np.where(p[:, 1] < 0, np.hypot(p[:, 0] / .078, (p[:, 2] - 1.515) / .085) - 1, np.hypot(p[:, 0] / .082, (p[:, 2] - 1.545) / .060) - 1)], plate, 14, 'armour')
soft(a_, lambda p: np.where(p[:, 2] < 1.41, np.abs(np.abs(p[:, 0]) - .140), np.abs(p[:, 2] - 1.415))); D['armour_'] = a_; T['armour_'] = tree_of(a_); E_['armour_'] = even(a_, 8); s.rim(a_, .026, steps=3, even=8); arm = lambda o: bodyonly(o, .62); P = [arm(a_)]
on2 = lambda x, z, sg=-1: (lambda h: (np.array(h[0]), np.array(h[1])))(E_['armour_'].ray_cast(Vector((x, .6 * sg, z)), Vector((0, -sg, 0))))
def row(xs, z, sg):  # one band of webbing, sewn down every inch and a half: it stands off a little in between
    X_ = np.linspace(*xs, 25); Q = np.array([on2(x, z, sg)[0] for x in X_]); N_ = np.array([on2(x, z, sg)[1] for x in X_]); N_ *= np.sign(N_[:, 1:2] * sg); N_[:, 2] *= .3; N_ /= np.linalg.norm(N_, axis=1, keepdims=True); q = s.ribbon('rail', Q + N_ * (.0004 + .0022 * np.abs(np.sin((X_ - xs[0]) / .038 * np.pi)))[:, None], N_, .0245, .0017, 'webbing'); q.data.flip_normals() if (normals(q)[:, 1] * sg).mean() < 0 else 0; return arm(follow(q, 'armour_'))
for z in (1.350, 1.315, 1.280): P.append(row((-.114, .114), z, -1))
for z in (1.325, 1.288, 1.251, 1.214, 1.177, 1.140): P.append(row((-.114, .114), z, 1))
for sd in (1, -1):  # the broad band that closes it round the sides
    P.append(arm(sew('armour_', 'side', (sd * .19, .012, 1.180), .165, .132, n=(sd, 0, 0), t=.0060, puff=.002, paint='armour', nu=12, nv=8, r=.012)))
    for z in (1.217, 1.180, 1.143): P.append(arm(sew('armour_', 'siderow', (sd * .19, .012, z), .150, .0245, n=(sd, 0, 0), t=.0098, paint='webbing', nu=10, nv=2, r=.002)))
for i, x in enumerate((-.080, 0, .080)):
    p_, n_ = on2(x, 1.190); n_ = n_ * -np.sign(n_[1]) * (1, 1, .3); n_ /= np.linalg.norm(n_); X = np.cross(up_, n_); X /= np.linalg.norm(X); Y = np.cross(n_, X); c_ = p_ + n_ * .0165
    for q in (s.box('mag', c_, X, Y, n_, (.072, .128, .033), .010, 'pouch', None, 3), s.box('magflap', c_ + Y * .044 + n_ * .0020, X, Y, n_, (.075, .058, .037), .009, 'pouch', None, 3), s.box('magpull', c_ + Y * .008 + n_ * .0205, X, Y, n_, (.022, .046, .0026), .0012, 'webbing', None)): P.append(stiff(arm(follow(q, 'armour_', 6))))
# a radio high on the left of the breast, its lead over the shoulder; a loop of webbing at the nape to pull somebody by
p_, n_ = on2(.108, 1.372); n_ = n_ * -np.sign(n_[1]) * (1, 1, .4); n_ /= np.linalg.norm(n_); X = np.cross(up_, n_); X /= np.linalg.norm(X); Y = np.cross(n_, X); c_ = p_ + n_ * .016; K = [s.box('mic', c_, X, Y, n_, (.046, .066, .026), .007, 'plastic', None, 3), s.box('talk', c_ - X * .024 + Y * .006, Y, n_, X, (.030, .012, .003), .001, 'rubber', None), s.box('clip', c_ - Y * .020 + n_ * .0125, X, Y, n_, (.030, .012, .004), .001, 'darkmetal', None)]; P += [stiff(arm(follow(q, 'armour_', 6))) for q in K]
L_ = [c_ - Y * .030, c_ - Y * .046 + X * .012]; L_ += [(lambda h: np.array(h[0]) + np.array(h[1]) * np.sign(np.array(h[1]) @ (np.array(h[0]) - (0, .01, 1.35))) * .006)(T['armour_'].find_nearest(Vector(q))) for q in ((.146, -.15, 1.36), (.138, -.08, 1.44), (.128, .0, 1.50), (.122, .08, 1.45), (.118, .16, 1.38), (.128, .17, 1.27))]; P.append(arm(follow(s.tube('lead', s.curve(L_, 40), .0030, 6, 'rubber'), 'armour_', 3)))
h0, h1 = on2(-.040, 1.452, 1), on2(.040, 1.452, 1); P.append(arm(follow(s.ribbon('pull', s.curve([h0[0] + (0, -.002, 0), h0[0] + (.006, .008, .006), (h0[0] + h1[0]) / 2 + (0, .010, .007), h1[0] + (-.006, .008, .006), h1[0] + (0, -.002, 0)], 14), [np.array((0, .5, .86))] * 14, .024, .0022, 'webbing'), 'armour_')))
P += [arm(sew('armour_', 'us', (0, -.2, 1.395), .150, .040, t=.0024, paint='tapes', nu=12, nv=5, r=.002)), arm(sew('armour_', 'usb', (0, .2, 1.378), .215, .062, t=.0024, paint='tapes', nu=14, nv=6, r=.002))]
done('armour', P)
# ================= reflective bands of the seaman's overall: chest, sleeves, shins; the company across the back
def strip(src, f, u, v, off=.0009):  # the cloth itself between two lines, a hair further out: it lies in every fold and moves as the cloth does. u, v: how far round and how far across, in metres
    q = link(D[src].copy()); q.data = D[src].data.copy(); q.name = 'band'; cl.cut(q, f); b = bmesh.new(); b.from_mesh(q.data); b.faces.ensure_lookup_table(); seen, gone, sizes = set(), [], []
    for f0 in b.faces:  # small bits of another part of the garment at the same height go
        if f0.index in seen: continue
        L_ = [f0]; seen.add(f0.index); [(seen.add(r.index), L_.append(r)) for g in L_ for e in g.edges for r in e.link_faces if r.index not in seen]
        sizes.append(len(L_)); gone += L_ if len(L_) < 100 else []
    bmesh.ops.delete(b, geom=gone, context='FACES'); b.to_mesh(q.data); b.free(); print('band', src, sizes); p = verts(q, False); put(q, p + normals(q) * off); p = verts(q, False); a, b = u(p), v(p); k = 2 * np.pi * .1; w = []
    for g in q.data.polygons:
        i = list(g.vertices); z = a[i]; z = np.where(z - z[0] > np.pi, z - 2 * np.pi, np.where(z - z[0] < -np.pi, z + 2 * np.pi, z)); w += [c for x, y in zip(z, b[i]) for c in (x * .14 + 1, y)]
    q.data.uv_layers[0].data.foreach_set('uv', w); s.tag(q, 'reflective'); return q
turned_ = lambda p: np.arctan2(p[:, 0], -(p[:, 1] - .01)); P = [strip('overall', lambda p: np.minimum(.025 - np.abs(p[:, 2] - 1.168), .236 - np.abs(p[:, 0])), turned_, lambda p: p[:, 2])]
a, b = B['upperarm_l'], B['lowerarm_l']; ax = b - a; la = np.linalg.norm(ax); ax = ax / la; mir = lambda p: p * np.where(p[:, :1] < 0, (-1, 1, 1), 1); far_ = lambda p: np.linalg.norm(mir(p) - a - ((mir(p) - a) @ ax)[:, None] * ax, axis=1)
P.append(strip('overall', lambda p: np.minimum(np.minimum(.025 - np.abs((mir(p) - a) @ ax - .62 * la), .105 - far_(p)), np.abs(p[:, 0]) - .20), lambda p: np.arctan2((mir(p) - a)[:, 1], ((mir(p) - a) @ np.cross(ax, (0, 1., 0)))) + 7 * (p[:, 0] < 0), lambda p: (mir(p) - a) @ ax))
c, e = B['calf_l'], B['foot_l']
for t in (.28, .46): z0 = (c + (e - c) * t)[2]; P.append(strip('slacks', lambda p: .025 - np.abs(p[:, 2] - z0), lambda p: np.arctan2(p[:, 1] - .03, np.abs(p[:, 0]) - .17) + 7 * (p[:, 0] < 0), lambda p: p[:, 2]))
cp = sew('overall', 'company', (0, .18, 1.345), .240, .060, t=.0006, paint='tapes', nu=22, nv=8, r=.002); q = np.empty(len(cp.data.loops) * 2); cp.data.uv_layers[0].data.foreach_get('uv', q); cp.data.uv_layers[0].data.foreach_set('uv', q * 1.9); P.append(cp)  # its letters get a larger share of the picture
done('tape', P)
# ================= tool pouches of the ordnance crew, on a belt of their own
zb = verts(D['trousers_band'], False)[:, 2].min() + .0185
b_, R, (x_, y_) = hoop(tree_of(D['trousers_band']), zb, .044, .0050, 'webbing', .0026, rows=2); r_ = lambda an: R[0][1][int(round(an / 2 / np.pi * 72)) % 72]; P = [b_]
for an, w, h, t, S in ((-.62, .105, .140, .050, '_l'), (-2.55, .100, .130, .046, '_r'), (-1.95, .040, .170, .026, '_r'), (.45, .075, .120, .040, '_l')):  # angle from the left side, forwards negative
    d = x_ * math.cos(an) + y_ * math.sin(an); m = np.array((0, .01, zb)); c = m + d * (r_(an) + .0075 + t / 2) + (0, 0, -h / 2 + .016); X = np.cross(up_, d); L_ = [s.box('pouch', c, X, up_, d, (w, h, t), .009, 'pouch', None, 3), s.box('pouchflap', c + d * .0015 + (0, 0, h / 2 - .022), X, up_, d, (w + .004, .046, t + .004), .007, 'pouch', None, 3), s.box('snap', c + d * (t / 2 + .0035) + (0, 0, h / 2 - .036), X, up_, d, (.011, .011, .003), .0014, 'metal', None)]
    if t < .03: L_ = L_[:1] + [s.tube('handle' + str(i), [c + X * o + (0, 0, h / 2 - .01), c + X * o + (0, 0, h / 2 + l)], [.0075, .0068], 8, 'red' if i else 'plastic') for i, (o, l) in enumerate(((-.009, .052), (.010, .040)))]
    for q in L_: v = range(len(q.data.vertices)); q.vertex_groups.clear(); leg = .10 if an < 0 else 0  # they hang on the belt, above the joint of the hip: what follows the thigh from there swings behind him in a deep squat; q.vertex_groups.new(name='pelvis').add(v, 1 - leg, 'REPLACE'); q.vertex_groups.new(name='thigh' + ('_l' if d[0] > 0 else '_r')).add(v, leg, 'REPLACE') if leg else None; P.append(q)
def buckle(): c = np.array((0, .01, zb)) + np.array((0, -1., 0)) * (R[0][1][54] + .0085); return s.tag(s.box('buckle', c, (1, 0, 0), up_, (0, -1, 0), (.062, .050, .012), .004, 'plastic', None, 2), 'plastic', 'pelvis')
P.append(buckle()); b_.vertex_groups.clear(); b_.vertex_groups.new(name='pelvis').add(range(len(b_.data.vertices)), 1, 'REPLACE'); done('pouches', P)
# ================= what a bosun has about him: a radio clipped to the breast pocket, a belt with a knife and a marlinspike in a leather sheath
b_, R, (x_, y_) = hoop(tree_of(D['trousers_band']), zb, .040, .0050, 'leather', .0030, rows=2); b_.vertex_groups.clear(); b_.vertex_groups.new(name='pelvis').add(range(len(b_.data.vertices)), 1, 'REPLACE'); q = buckle(); s.tag(q, 'metal'); P = [b_, q]
h = E_['overall'].ray_cast(Vector((-.086, -.5, 1.300)), Vector((0, 1, 0))); n_ = np.array(h[1]) * (1, 1, .5); n_ *= -np.sign(n_[1]); n_ /= np.linalg.norm(n_); X = np.cross(up_, n_); X /= np.linalg.norm(X); Y = np.cross(n_, X); c_ = np.array(h[0]) + n_ * .0285
K = [s.box('radio', c_, X, Y, n_, (.056, .112, .034), .007, 'plastic', None, 3), s.box('face', c_ + n_ * .0172 + Y * .016, X, Y, n_, (.040, .046, .0024), .001, 'rubber', None), s.tube('knob', [c_ + X * .012 + Y * .054, c_ + X * .012 + Y * .068], .0062, 10, 'plastic'), s.tube('aerial', [c_ - X * .016 + Y * .052, c_ - X * .016 + Y * .066, c_ - X * .016 + Y * .070, c_ - X * .016 + Y * .150], [.0070, .0070, .0050, .0040], 10, 'rubber'), s.box('clip', c_ - n_ * .0180 + Y * .030, X, Y, n_, (.024, .060, .008), .002, 'darkmetal', None)]
P += [stiff(bodyonly(follow(q, 'overall', 24))) for q in K]
d = x_ * math.cos(-2.80) + y_ * math.sin(-2.80); X = np.cross(up_, d); c_ = np.array((0, .01, zb)) + d * (R[0][1][int(round(-2.80 / 2 / np.pi * 72)) % 72] + .0125); K = [s.box('sheath', c_ - up_ * .070, X, up_, d, (.040, .165, .014), .006, 'leather', None, 3), s.tube('grip', [c_ + up_ * .010 - X * .006, c_ + up_ * .030 - X * .006, c_ + up_ * .095 - X * .006, c_ + up_ * .102 - X * .006], [.0085, .0100, .0110, .0080], 10, 'plastic'), s.tube('spike', [c_ + up_ * .010 + X * .013, c_ + up_ * .060 + X * .013, c_ + up_ * .066 + X * .013], [.0045, .0055, .0040], 8, 'metal'), s.box('strap', c_ + up_ * .004 + d * .0085, X, up_, d, (.046, .016, .003), .001, 'leather', None)]
for q in K: v = range(len(q.data.vertices)); q.vertex_groups.clear(); q.vertex_groups.new(name='pelvis').add(v, .55, 'REPLACE'); q.vertex_groups.new(name='thigh_r' if d[0] < 0 else 'thigh_l').add(v, .45, 'REPLACE'); P.append(q)
done('bosun', P)
# ================= tie-down chains of the plane captain: two of them, round the neck and in a loop over the back, with the yellow tensioners and hooks hanging before the belly
P = []; vt = T['vest']; ve = E_['vest']
def lay(pts, push):  # a line over the vest through these points
    G = s.curve(pts, 120); mid = lambda p: np.array((0, .01, min(p[2], 1.42) - .05))
    def off(q, want): h = vt.find_nearest(Vector(q)); p, n = np.array(h[0]), np.array(h[1]); n = n * np.sign(n @ (p - mid(p))); return p, n, (q - p) @ n
    for i in range(len(G)): p, n, _ = off(G[i], 0); G[i] = p + n * push
    for _ in range(14):
        G[1:-1] = (G[:-2] + 2 * G[1:-1] + G[2:]) / 4
        for i in range(len(G)):
            p, n, g_ = off(G[i], push)
            if g_ < push: G[i] += n * (push - g_)
    return G
def chain(G, pitch=.0268, r=.0040):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=1))]; n = int(d[-1] / pitch); c = np.array([np.interp(np.linspace(0, d[-1], n + 1), d, G[:, i]) for i in range(3)]).T; T_ = np.gradient(c, axis=0); T_ /= np.linalg.norm(T_, axis=1, keepdims=True)
    for i in range(n + 1):
        t = T_[i]; h = vt.find_nearest(Vector(c[i])); m = c[i] - np.array(h[0]); m -= t * (m @ t); m /= np.linalg.norm(m); b = np.cross(t, m); q = (m * .75 + b) if i % 2 else (m * .75 - b); q /= np.linalg.norm(q); nn = np.cross(t, q); g = np.arange(5) / 5 * 2 * np.pi; rg = []
        for a in np.r_[np.arange(8) / 8 * 2 * np.pi + .39, .39]: ca, sa = math.cos(a), math.sin(a); p = c[i] + t * (np.sign(ca) * .0085 + ca * .0095) + q * sa * .0102; o_ = t * ca + q * sa; rg.append([p + o_ * r * math.cos(z) + nn * r * math.sin(z) for z in g])
        l = s.grid(rg, True, name='link', paint='chain'); cl.weigh(l, D['vest'], 4); P.append(stiff(bodyonly(l, .5)))
    return c
def tensioner(e, lean=0.):  # hangs from the end of a chain: two yellow plates with the lever between them, the ring to turn, the threaded rod, a link and the hook
    h = ve.find_nearest(Vector(e + (0, 0, -.07))); m = np.array(h[1]) * (1, 1, 0); m *= -np.sign(m[1]); m /= np.linalg.norm(m); d = np.array((lean, 0, -1.)); d -= m * (d @ m); d /= np.linalg.norm(d); x = np.cross(d, m); far = min((np.array(e) + d * z - np.array(vt.ray_cast(Vector(np.array(e) + d * z + m * .3), Vector(-m), .5)[0] or e)) @ m for z in np.linspace(0, .19, 12)); e = np.array(e) + m * max(0, .0185 - far); w = lambda z, y=0, o=0: e + d * z + x * y + m * o
    K = [s.box('plate', w(.036, .0095), x, d, m, (.0045, .066, .030), .0020, 'hook', None, 2), s.box('plate', w(.036, -.0095), x, d, m, (.0045, .066, .030), .0020, 'hook', None, 2), s.box('lever', w(.030, 0, .007), x, d, m, (.0130, .070, .020), .004, 'hook', None, 2), s.tube('pin', [w(.012, -.0145), w(.012, .0145)], .0042, 8, 'metal'), s.tube('pin', [w(.056, -.0145), w(.056, .0145)], .0038, 8, 'metal'),
         s.tube('turn', [w(.066), w(.068), w(.069), w(.083), w(.084), w(.086)], [.0100, .0130, .0165, .0165, .0130, .0100], 14, 'metal'), s.tube('rod', [w(.084), w(.120)], .0052, 8, 'chain'), s.tube('eye', s.curve([w(.118), w(.124, .0065), w(.134, .0070), w(.142, .0), w(.134, -.0070), w(.124, -.0065), w(.118)], 13), .0036, 6, 'chain'),
         s.tube('hook', s.curve([w(.136), w(.150), w(.166, -.002), w(.182, .004), w(.190, .016), w(.184, .028), w(.170, .031)], 18), np.interp(np.linspace(0, 1, 18), [0, .2, .6, 1], [.0050, .0056, .0062, .0032]), 7, 'chain')]
    for q in K: cl.weigh(q, D['vest'], 2)
    q = s.join('tensioner', K); q['paint'] = 'hook'; return q
A_ = chain(lay([(-.062, -.2, 1.262), (-.086, -.2, 1.340), (-.100, -.13, 1.430), (-.104, -.02, 1.52), (-.075, .08, 1.50), (0, .13, 1.45), (.075, .08, 1.50), (.104, -.02, 1.52), (.100, -.13, 1.430), (.090, -.2, 1.340), (.050, -.2, 1.250)], .0100)); B_ = chain(lay([(-.122, -.2, 1.240), (-.126, -.2, 1.330), (-.136, -.10, 1.440), (-.140, .0, 1.51), (-.125, .11, 1.44), (-.080, .2, 1.32), (0, .2, 1.250), (.080, .2, 1.32), (.125, .11, 1.44), (.140, .0, 1.51), (.136, -.10, 1.440), (.128, -.2, 1.330), (.112, -.2, 1.275)], .0105))
c_ = s.join('links', P); J_ = [tensioner(e + (0, 0, -.012), l) for e, l in ((A_[0], -.10), (A_[-1], .06), (B_[0], .05), (B_[-1], -.04))]
for q in J_: bodyonly(q); stiff(q)
bpy.ops.object.select_all(action='DESELECT'); [q.select_set(True) for q in [c_] + J_]; bpy.context.view_layer.objects.active = c_; bpy.ops.object.join(); c_.name = c_.data.name = 'chains'; OUT['chains'] = c_
# ================= the letters on breast and back of the vest: one patch each, which of the texts is chosen in the game; and the sheet with all of them
f_, b_ = sew('vest', 'markb', (0, .18, 1.297), .230, .1150, t=.0013, paint='marks', nu=20, nv=10, r=.0002, drop=-.0002), sew('vest', 'markf', (.083, -.18, 1.300), .092, .0460, t=.0013, paint='marks', nu=9, nv=5, r=.0002, drop=-.0002)
for o in (f_, b_):  # both show the first cell of the sheet
    w = np.empty(len(o.data.loops) * 2); o.data.uv_layers[0].data.foreach_get('uv', w); w = w.reshape(-1, 2); a, b = w.min(0), w.max(0); w = (w - a) / (b - a) * (.230, .115); o.data.uv_layers[0].data.foreach_set('uv', w.ravel())
marks = s.join('marks', [f_, b_]); OUT['marks'] = marks
OUT['letters'] = s.mesh('letters', [(5 + x * .92, 5, y * .46) for x, y in ((0, 0), (1, 0), (1, 1), (0, 1))], [(0, 1, 2, 3)], [(0, 0), (.92, 0), (.92, .46), (0, .46)], 'marks'); s.join('letters', [OUT['letters']])
# ================= hats. The hard hat: a shell with three ribs, a peak and a gutter, the band inside, a strap under the chin
HC = np.array((0, -.022, 1.728)); NA = 72; an = np.arange(NA) / NA * 2 * np.pi; ex = lambda a, rx, rf, rb: np.stack([rx * np.sin(a), -np.where(np.cos(a) > 0, rf, rb) * np.cos(a), 0 * a], -1); K = []
def ringat(k, z, more=0): return HC + ex(an, .1130 * k + more, .1330 * k + more, .1310 * k + more) + np.stack([0 * an, 0 * an, z], -1)
rows = []
for t in np.linspace(.03, 1, 26):
    k = math.sin(t * math.pi / 2) ** .86 * (.955 + .045 * t); z = .129 * math.cos(t * math.pi / 2) ** .78; p = ringat(k, np.full(NA, z)); x = p[:, 0]; y = p[:, 1] + .02; long_ = smooth(.112, .060, np.abs(y)); ribs = sum(np.exp(-((x - q) / .0075) ** 2) for q in (0, .034, -.034)) * long_; p[:, 2] += .0052 * ribs * smooth(1., .55, t); rows.append(p)
peak = np.exp(-(np.minimum(an, 2 * np.pi - an) / .62) ** 4); drop_ = -.004 - .010 * peak; w_ = .0085 + .040 * peak
for q, dz, th in ((.35, .4, 0), (.75, .8, 0), (1., 1., 0), (1.02, 1., -.0030), (.75, .8, -.0034), (.0, 0, -.0034)): rows.append(HC + ex(an, .1130, .1330, .1310) * (1 + 0 * an)[:, None] + ex(an, 1, 1, 1) * (w_ * q)[:, None] + np.stack([0 * an, 0 * an, drop_ * dz + th], -1))
rows.append(ringat(.975, np.full(NA, .010))); rows.append(ringat(.94, np.full(NA, .040))); rows.append(ringat(.80, np.full(NA, .085))); K.append(s.grid(rows, True, (0, len(rows) - 1), 'hat', 'hardshell', 'head')); outward(K[0], HC)
U_ = np.arange(48) / 48 * 2 * np.pi
def headring(z, off): 
    o = []
    for a in U_: d = np.array((math.sin(a), -math.cos(a), 0)); h = face_tree.ray_cast(Vector(np.array((0, -.022, z)) + d * .3), Vector(-d), .3); o.append(.3 - h[3] if h[0] else .08)
    o = np.array(o)
    for _ in range(5): o = np.maximum(o * .5 + (np.roll(o, 1) + np.roll(o, -1)) * .25, o * .96)
    return np.stack([np.sin(U_) * (o + off), -.022 - np.cos(U_) * (o + off), np.full(48, z)], 1)
K.append(s.grid([headring(1.712, .003), headring(1.712, .006), headring(1.744, .006), headring(1.744, .003)], True, name='sweat', paint='foam', bone='head')); K.append(s.box('dial', headring(1.722, .010)[24], (1, 0, 0), up_, (0, 1, 0), (.046, .034, .016), .006, 'plastic', 'head', 2))
CH = np.load(os.path.join(WORK, 'chin.npy'))
def chin(top_l, w=.017, paint='webbing', cup=False):  # the strap of the deck helmet, led on to where this one hangs
    N = [np.array(face_tree.find_nearest(Vector(q))[1]) for q in CH]; Q = CH.copy(); e0, e1 = top_l * np.sign((Q[0][0], 1, 1)), top_l * np.sign((Q[-1][0], 1, 1)); a = np.linspace(e0, Q[0], 12)[:-1]; b = np.linspace(Q[-1], e1, 12)[1:]; Z = []
    for q in np.r_[a, b]: h = face_tree.find_nearest(Vector(q)); g = (q - np.array(h[0])) @ np.array(h[1]); Z.append(q + np.array(h[1]) * max(0, .0040 - g))
    Q = np.r_[Z[:11], Q + np.array(N) * .0006, Z[11:]]; 
    for _ in range(5): Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
    N = np.array([np.array(face_tree.find_nearest(Vector(q))[1]) for q in Q])
    for _ in range(12): N[1:-1] = (N[:-2] + 2 * N[1:-1] + N[2:]) / 4
    N /= np.linalg.norm(N, axis=1, keepdims=True); o = s.ribbon('chin', Q, N, w, .0018, paint, 'head'); o.data.flip_normals() if (normals(o) * (verts(o, False) - (0, -.05, 1.62))).sum() < 0 else 0; return o
K.append(chin(np.array((.1015, -.030, 1.722)))); hs = tree_of(K[0]); h = hs.ray_cast(Vector((0, -.4, 1.775)), Vector((0, 1, 0))); 
K.append(s.patch('sticker', hs, np.array(h[0]), (0, -1, .25), up_, .044, .036, .0005, 8, 6, .004, paint='sticker', drop=.0002, bone='head')); done('hardhat', K)
# the cap: six panels, a button, a curved peak, letters sewn over the brow
crown = lambda u, v: .0045 + .012 * math.exp(-(min(u % (2 * math.pi), 2 * math.pi - u % (2 * math.pi)) / .8) ** 4) * float(smooth(.35, .95, v)) - .0010 * math.exp(-((math.sin(3 * u)) / .10) ** 2)
low = lambda p: np.interp(p[:, 1], [-.17, -.09, 0, .10], [1.7225, 1.7180, 1.7010, 1.6900]); cap = dome('cap', HULL, crown, [lambda p: p[:, 2] - low(p)], 'capcloth', 84, 44); s.tag(cap, 'capcloth', 'head'); ct = tree_of(cap); s.rim(cap, .010, steps=2); K = [cap]
cr = lambda a, z: (lambda d: (lambda h: np.array(h[0]) if h[0] else np.array((0, -.02, z)) + d * .1)(ct.ray_cast(Vector(np.array((0, -.022, z)) + d * .3), Vector(-d), .3)))(np.array((math.sin(a), -math.cos(a), 0)))
ps, bs = [], []; A = np.linspace(-1.02, 1.02, 27)
for q in (0, .15, .35, .55, .75, .92, 1.0): ps.append([(lambda e, w: e + np.array((math.sin(a) * .25, -1, 0)) * w * q + (0, 0, (-.018 * q - .024 * (a / 1.02) ** 2 * q ** .8) * w / .072))(cr(a, 1.7265), .072 * math.sqrt(max(.0012, 1 - (abs(a) / 1.02) ** 2.6))) for a in A])
ps = np.array(ps); th = np.array((0, 0, -.0030)); K.append(s.grid(np.concatenate([ps, ps[::-1] + th]), name='peak', paint='capcloth', bone='head')); v = verts(K[-1], False); K[-1].data.flip_normals() if normals(K[-1])[13 + 27 * 3][2] < 0 else 0
K.append(s.ball('button', on(0, .02, -.0065), (.0065, .0065, .0035), 12, 'capcloth', 'head')); h = ct.ray_cast(Vector((0, -.4, 1.768)), Vector((0, 1, 0))); K.append(s.patch('badge', ct, np.array(h[0]), (0, -1, .35), up_, .084, .036, .0012, 12, 6, .003, paint='tapes', drop=.0002, bone='head')); done('cap', K)
# the combat helmet: high-cut over the ears, a rim, a mount over the brow, bolts, the strap with its chin cup
ear = lambda p: np.hypot((p[:, 1] + .020) / .046, (p[:, 2] - 1.634) / .040) - 1
hl = dome('combat', HULL, .0215, [lambda p: p[:, 2] - np.interp(p[:, 1], [-.18, -.12, -.075, -.05, .06, .13], [1.7330, 1.7290, 1.7020, 1.672, 1.655, 1.640]), ear], 'combat', 84, 48); ht = tree_of(hl); s.rim(hl, .010, steps=2); s.tag(hl, 'combat', 'head'); K = [hl]
h = ht.ray_cast(Vector((0, -.4, 1.782)), Vector((0, 1, 0))); K += [s.patch('mount', ht, np.array(h[0]), (0, -1, .30), up_, .040, .050, .0055, 5, 6, .006, paint='darkmetal', bone='head')]
for sd in (1, -1):
    for y, z in ((-.095, 1.752), (.075, 1.690)): h = ht.ray_cast(Vector((sd * .4, y, z)), Vector((-sd, 0, 0))); K.append(s.patch('bolt', ht, np.array(h[0]), np.array(h[1]) * np.sign(h[1][0] * sd), up_, .011, .011, .0022, 4, 4, .0054, paint='darkmetal', bone='head'))
for sd in (1, -1):  # straps from behind the ears to the chin strap, and the pad across the nape
    L_ = []; N_ = []
    for q in s.curve([(sd * .080, .075, 1.690), (sd * .080, .045, 1.640), (sd * .074, .016, 1.600), (sd * .066, -.030, 1.580), (sd * .056, -.074, 1.572)], 14): h = face_tree.find_nearest(Vector(q)); n_ = np.array(h[1]); L_.append(np.array(h[0]) + n_ * .0035); N_.append(n_)
    q = s.ribbon('back', cl.relax(np.array(L_), np.array([(i, i + 1) for i in range(13)]), 4, .5, hold=[0, 13]), N_, .015, .0018, 'webbing', 'head'); q.data.flip_normals() if (normals(q) * np.array(N_).mean(0)).sum() < 0 else 0; K.append(q)
L_ = []; N_ = []
for g in np.linspace(-1.25, 1.25, 21): d = np.array((math.sin(g), math.cos(g), 0)); h = face_tree.ray_cast(Vector(np.array((0, .0, 1.628)) + d * .3), Vector(-d), .3); L_.append(np.array(h[0]) + d * .006); N_.append(d)
q = s.ribbon('nape', L_, N_, .034, .0050, 'webbing', 'head'); q.data.flip_normals() if (normals(q)[:, 1]).mean() < 0 else 0; K.append(q)
K.append(chin(np.array((.0890, -.050, 1.715)), .019)); inn = dome('pads', np.maximum(BARE, blur(BARE, 6)), .006, [lambda p: p[:, 2] - np.interp(p[:, 1], [-.18, -.12, -.075, -.05, .06, .13], [1.7350, 1.7320, 1.7120, 1.70, 1.672, 1.655])], 'foam', 60, 34); s.tag(inn, 'foam', 'head'); K.append(inn); done('combat', K)
# ================= sunglasses: a wrapped frame, two dark lenses, the arms along the temples
K = []; fz = 1.6725; fx = lambda x: -.1555 + .060 * (abs(x) / .072) ** 2.3
need = max(0, max(fx(x) - (lambda h: h[0].y if h[0] else 9)(face_tree.ray_cast(Vector((x, -.4, fz + dz)), Vector((0, 1, 0)))) for x in np.linspace(-.060, .060, 25) for dz in (-.016, -.008, 0, .010, .016) if abs(x) > .016)) + .0025; print('sunglasses moved', round(need, 4)); fy = lambda x: fx(x) - need
def lens(sd, k, o): t = np.arange(32) / 32 * 2 * np.pi; f = (np.abs(np.cos(t)) ** 2.7 + np.abs(np.sin(t)) ** 2.7) ** (-1 / 2.7); x = sd * (.0355 + np.cos(t) * f * .0275 * k + 0); z = fz - .001 + np.sin(t) * f * (.0182 - .0032 * np.cos(t)) * k; return np.stack([x, [fy(q) + o for q in x], z], 1)
for sd in (1, -1):
    K.append(s.grid([lens(sd, .90, .0014), lens(sd, .93, -.0018), lens(sd, 1.06, -.0024), lens(sd, 1.10, 0), lens(sd, 1.06, .0022), lens(sd, .93, .0022)], True, name='frame', paint='plastic', bone='head')); L = s.grid([lens(sd, .95, 0), lens(sd, .6, -.0008), lens(sd, .25, -.0012)], True, (2,), name='glass', paint='lens', bone='head'); K.append(L)
    x0 = sd * .0625; K.append(s.tube('arm', s.curve([(x0, fy(x0) + .0004, fz + .005), (sd * .0705, fy(.0705) + .0015, fz + .0065), (sd * .0765, fy(.0765) + .006, fz + .007), (sd * .0800, -.060, fz + .008), (sd * .0800, -.022, fz + .005), (sd * .0780, .000, fz - .012)], 18), .0021, 6, 'plastic', 'head'))
K.append(s.tube('bridge', s.curve([(.0085, fy(0) - .0005, fz + .004), (0, fy(0) - .002, fz + .007), (-.0085, fy(0) - .0005, fz + .004)], 7), .0024, 7, 'plastic', 'head')); done('shades', K)
KEEP = {o.name for o in OUT.values()} | {'skeleton', 'overall', 'overall_hi', 'overall_0', 'slacks', 'slacks_hi', 'white', 'white_hi', 'silver', 'silver_hi'}
for q in list(bpy.data.objects):
    if q.name not in KEEP: bpy.data.objects.remove(q)
for q in bpy.data.objects:
    if q.type == 'MESH': print(q.name, sum(len(p.vertices) - 2 for p in q.data.polygons), 'triangles')
save('workwear')
