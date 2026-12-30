# workwear.py: what the other jobs wear and carry, made on the clothes of uniform.py: pockets, plackets and cuffs of the overall, the officer's shirt and the straight trousers; orange life jacket,
# body armour, reflective bands, tool pouches, tie-down chains, letters on the vest; hard hat, cap, combat helmet, sunglasses. -> workwear.blend
from headform import *
import re, fields as fl, vestlines as vl
B = {b.name: np.array(b.head_local) for b in rig.data.bones}; tree_of = lambda o: BVHTree.FromPolygons(verts(o, False).tolist(), [list(p.vertices) for p in o.data.polygons]); up_ = np.array((0, 0, 1.))
D = {}
for f in ('uniform_overall', 'uniform_slacks', 'uniform_white'): D.update({n: o for n, o in take(f).items() if o.type == 'MESH'})
D.update(take('gear', 'vest', 'vest_0', 'boots')); D.update(take('uniform_trousers', 'trousers_band'))
for o in D.values(): o.parent = None; o.modifiers.clear()
bo = tree_of(D['boots'])
for n in ('slacks', 'slacks_hi'):  # over the laces, not through them
    v = verts(D[n], False); k = np.where((v[:, 2] < .17) & (v[:, 1] < .02))[0]; v[k] = cl.outside(v[k], bo, .0115 * smooth(.17, .15, v[k, 2])); put(D[n], v)
for n in ('overall', 'overall_hi', 'white', 'white_hi'):  # and what is tucked in goes under the waistband
    v = verts(D[n], False); k = (.019 if 'white' in n else .011) * smooth(1.092, 1.062, v[:, 2]) * (np.abs(v[:, 0]) < .21); r = np.hypot(v[:, 0], v[:, 1]) + 1e-6; v[:, 0] -= v[:, 0] / r * k; v[:, 1] -= v[:, 1] / r * k; put(D[n], v)
def outward(o, mid): 
    if ((verts(o, False) - mid) * normals(o)).sum() < 0: o.data.flip_normals()
    return o
for n in ('overall_collar', 'white_collar'): v = verts(D[n], False); N_ = normals(D[n]); near = ((v[:, None] - v[None]) ** 2).sum(-1) < .022 ** 2; up = (N_ * (v - (near @ v) / near.sum(1)[:, None])).sum(); print(n, 'normals out', up.round(3)); up < 0 and D[n].data.flip_normals()  # the section of a turned collar is almost closed: out is away from its middle
def even(o, n=14, off=.0004):  # the garment without its folds: what is sewn on spans them
    q = link(o.copy()); q.data = o.data.copy(); p = verts(o, False); p = cl.relax(p, edges(o), n, .5, np.where(cl.border(o), 0, 1.)); put(q, cl.outside(p, tree_of(o), np.full(len(p), off))); t = tree_of(q); bpy.data.objects.remove(q); return t
T = {n: tree_of(D[n]) for n in ('overall', 'slacks', 'white', 'vest')}; E_ = {n: even(D[n]) for n in ('overall', 'slacks', 'white', 'vest')}
for n in ('overall', 'white'): cl.settle(D[n])
cl.shins(D['slacks'], .055); s.rim(D['slacks'], .022, steps=2, edge=lambda c: c[:, 2] < .3); s.tag(D['slacks'], 'slack')
def sew(src, name, at, w, h, n=None, turn=0, t=.0016, paint='overall', puff=0, nu=8, nv=8, r=.006, drop=.0006, tree=None, around=None, wide=6):  # onto a garment, by a point near its surface
    tree = tree or E_[src]; q = tree.find_nearest(Vector(at)); p, m = np.array(q[0]), np.array(q[1]); m = np.array(n, float) if n is not None else m * (1 if m @ (p - (0, .02, at[2])) > 0 else -1); m[2] *= .4; m /= np.linalg.norm(m); up = up_ - m * (up_ @ m); up /= np.linalg.norm(up); a = math.radians(turn); up = up * math.cos(a) + np.cross(m, up) * math.sin(a); o = s.patch(name, tree, p, m, up, w, h, t, nu, nv, r, puff, paint, drop=drop, around=around); cl.weigh(o, D[src], wide); s.tag(o, paint); return o
def button(src, at, r=.0055, t=.0030, paint='button', n=None): return sew(src, 'button', at, 2 * r, 2 * r, n=n, t=t, paint=paint, nu=4, nv=4, r=r * .98, wide=3)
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
    P.append(sew('slacks', 'side', (sd * .165, -.045, .965), .010, .150, n=(sd * .8, -.6, 0), turn=sd * 14, t=.0014, paint='slack', nu=3, nv=12, r=.002)); P += [sew('slacks', 'hip', (sd * .088, .14, .912), .106, .115, n=(sd * .25, 1, 0), t=.0016, puff=.002, paint='slack', nu=9, nv=9, r=.010, drop=.0035), sew('slacks', 'hipflap', (sd * .088, .14, .960), .112, .040, n=(sd * .25, 1, 0), t=.0050, paint='slack', nu=9, nv=4, r=.009)]
q = verts(D['slacks'], False); q = q[(np.abs(q[:, 2] - .66) < .03) & (q[:, 0] < -.01)]; mid = np.array((*((q.min(0) + q.max(0)) / 2)[:2], .66)); P.append(sew('slacks', 'rule', (-.24, .02, .66), .085, .170, n=(-1, .1, 0), t=.0018, puff=.002, paint='slack', nu=7, nv=10, r=.006, around=mid))
done('slacks_sewn', P)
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
def bodyonly(o):  # it goes with the chest, as the vest does
    N_ = {g.index: g.name for g in o.vertex_groups}; get = {n: (o.vertex_groups.get(n) or o.vertex_groups.new(name=n)) for n in ('spine_01', 'spine_02', 'spine_03')}
    for v in o.data.vertices:
        a = [(g.group, g.weight) for g in v.groups if re.match('(upperarm|lowerarm|hand|clavicle|thigh|neck|head)', N_.get(g.group, ''))]; w = sum(x for _, x in a); cla = .35 * float(smooth(1.38, 1.45, v.co.z) * smooth(.04, .10, abs(v.co.x)))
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
k_ = shell('kapok', [lambda p: p[:, 2] - 1.078, arm_, lambda p: np.where(p[:, 1] < 0, np.maximum(np.abs(p[:, 0]) - .009, np.hypot(p[:, 0] / .080, (p[:, 2] - 1.500) / .115) - 1 + 9 * (p[:, 2] < 1.36) * 0), np.hypot(p[:, 0] / .085, (p[:, 2] - 1.535) / .055) - 1)], kap, 16, 'kapok')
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
# ================= body armour of the armed watch: plates in a dark cover, shoulder straps, a wide band round the waist, magazine pouches
plate = lambda p: .012 + .020 * smooth(.130, .118, np.abs(p[:, 0])) * (fr(p) + smooth(.04, .07, p[:, 1])); zc = lambda p: 1.115 + .0 * p[:, 0]
a_ = shell('armour', [lambda p: p[:, 2] - 1.108, lambda p: np.where(p[:, 2] < 1.235, 1, np.where(p[:, 2] < 1.42, np.interp(p[:, 2], [1.235, 1.25, 1.33, 1.42], [.30, .134, .128, .106]), np.interp(p[:, 2], [1.42, 1.45, 1.55], [.106, .112, .112])) - np.abs(p[:, 0])), lambda p: np.where(p[:, 1] < 0, np.hypot(p[:, 0] / .072, (p[:, 2] - 1.500) / .100) - 1, np.hypot(p[:, 0] / .076, (p[:, 2] - 1.535) / .075) - 1)], plate, 12, 'armour')
soft(a_, lambda p: np.where(p[:, 2] < 1.235, np.abs(np.abs(p[:, 0]) - .135), 9.)); D['armour_'] = a_; T['armour_'] = tree_of(a_); E_['armour_'] = even(a_, 6); s.rim(a_, .022, steps=2, even=6); P = [a_]
on2 = lambda x, z, sg=-1: (lambda h: (np.array(h[0]), np.array(h[1])))(E_['armour_'].ray_cast(Vector((x, .6 * sg, z)), Vector((0, -sg, 0))))
for z in (1.345, 1.318, 1.291):  # rows of webbing to hang things on
    Q = np.array([on2(x, z)[0] for x in np.linspace(-.112, .112, 15)]); q = s.ribbon('rail', Q + (0, -.0008, 0), [np.array((0, -1., 0))] * 15, .018, .0016, 'webbing'); q.data.flip_normals() if normals(q)[:, 1].mean() > 0 else 0; P.append(bodyonly(follow(q, 'armour_')))
for i, x in enumerate((-.078, 0, .078)):
    p_, n_ = on2(x, 1.195); n_ = n_ * -np.sign(n_[1]) * (1, 1, .3); n_ /= np.linalg.norm(n_); X = np.cross(up_, n_); X /= np.linalg.norm(X); Y = np.cross(n_, X); c_ = p_ + n_ * .0150
    for q in (s.box('mag', c_, X, Y, n_, (.070, .125, .030), .008, 'armour', None, 3), s.box('magflap', c_ + Y * .046 + n_ * .0015, X, Y, n_, (.072, .052, .034), .007, 'armour', None, 3), s.box('magpull', c_ + Y * .018 + n_ * .0185, X, Y, n_, (.018, .034, .0022), .001, 'webbing', None)): P.append(bodyonly(follow(q, 'armour_', 1)))
P += [bodyonly(sew('armour_', 'us', (0, -.2, 1.385), .150, .040, t=.0020, paint='tapes', nu=12, nv=5, r=.002)), bodyonly(sew('armour_', 'usb', (0, .2, 1.335), .205, .062, t=.0020, paint='tapes', nu=14, nv=6, r=.002))]
done('armour', P)
# ================= reflective bands of the seaman's overall: chest, sleeves, shins; the company across the back
P = []; b_, *_ = hoop(T['overall'], 1.168, .050, .0045, 'reflective', .0012, rows=4, soft=9); P.append(bodyonly(follow(b_, 'overall', 24)))
for sd, S in ((1, '_l'), (-1, '_r')):
    a, b = B['upperarm' + S], B['lowerarm' + S]; ax = b - a
    q, *_ = hoop(T['overall'], 0, .050, .0010, 'reflective', .0012, 40, ax, a + ax * .66, 4, 4); P.append(follow(q, 'overall'))
    c, e = B['calf' + S], B['foot' + S]; ax = e - c
    for t in (.28, .46): ce = c + ax * t; q = verts(D['slacks'], False); q = q[(np.abs(q[:, 2] - ce[2]) < .02) & (q[:, 0] * sd > .01)]; ce[:2] = ((q.min(0) + q.max(0)) / 2)[:2]; q, *_ = hoop(T['slacks'], 0, .050, .0010, 'reflective', .0012, 40, up_, ce, 4, 4, far=.135); P.append(follow(q, 'slacks'))
P.append(sew('overall', 'company', (0, .18, 1.345), .240, .060, t=.0010, paint='tapes', nu=18, nv=6, r=.002))
done('tape', P)
# ================= tool pouches of the ordnance crew, on a belt of their own
zb = verts(D['trousers_band'], False)[:, 2].min() + .0185
b_, R, (x_, y_) = hoop(tree_of(D['trousers_band']), zb, .044, .0050, 'webbing', .0026, rows=2); r_ = lambda an: R[0][1][int(round(an / 2 / np.pi * 72)) % 72]; P = [b_]
for an, w, h, t, S in ((-.62, .105, .140, .050, '_l'), (-2.55, .100, .130, .046, '_r'), (-1.95, .040, .170, .026, '_r'), (.45, .075, .120, .040, '_l')):  # angle from the left side, forwards negative
    d = x_ * math.cos(an) + y_ * math.sin(an); m = np.array((0, .01, zb)); c = m + d * (r_(an) + .0075 + t / 2) + (0, 0, -h / 2 + .016); X = np.cross(up_, d); L_ = [s.box('pouch', c, X, up_, d, (w, h, t), .009, 'pouch', None, 3), s.box('pouchflap', c + d * .0015 + (0, 0, h / 2 - .022), X, up_, d, (w + .004, .046, t + .004), .007, 'pouch', None, 3), s.box('snap', c + d * (t / 2 + .0035) + (0, 0, h / 2 - .036), X, up_, d, (.011, .011, .003), .0014, 'metal', None)]
    if t < .03: L_ = L_[:1] + [s.tube('handle' + str(i), [c + X * o + (0, 0, h / 2 - .01), c + X * o + (0, 0, h / 2 + l)], [.0075, .0068], 8, 'red' if i else 'plastic') for i, (o, l) in enumerate(((-.009, .052), (.010, .040)))]
    for q in L_: v = range(len(q.data.vertices)); q.vertex_groups.clear(); leg = max(0, math.cos(an) ** 2 * .3 + .55); q.vertex_groups.new(name='pelvis').add(v, 1 - leg, 'REPLACE'); q.vertex_groups.new(name='thigh' + ('_l' if d[0] > 0 else '_r')).add(v, leg, 'REPLACE'); P.append(q)
b_.vertex_groups.clear(); b_.vertex_groups.new(name='pelvis').add(range(len(b_.data.vertices)), 1, 'REPLACE'); done('pouches', P)
# ================= tie-down chains over the plane captain's left shoulder, a hook and the tensioner hanging on them
P = []; vt = T['vest']
def drape(x0, x1, z0, z1, push, side=1):  # from the front of the hip over the shoulder down the back
    K = []
    for t in np.linspace(0, 1, 90):
        a = t * 2 - 1; y = .5 * a; x = side * (x0 + (x1 - x0) * (1 - abs(a) ** 1.5)); z = (z0 if a < 0 else z1) + (1.56 - (z0 if a < 0 else z1)) * math.sqrt(max(0, 1 - abs(a) ** 2.2)); K.append((x, .5 * a / max(.25, abs(a)) * min(1, abs(a) * 3) * .45, z))
    G = []
    for x, y, z in K: h = vt.find_nearest(Vector((x, y, z))); p, n = np.array(h[0]), np.array(h[1]); n = n * np.sign(n @ (p - (0, .01, min(p[2], 1.40) - .05))); G.append(p + n * push)
    G = np.array(G)
    for _ in range(8):
        G[1:-1] = (G[:-2] + 2 * G[1:-1] + G[2:]) / 4
        for i in range(len(G)):
            h = vt.find_nearest(Vector(G[i])); p, n = np.array(h[0]), np.array(h[1]); n = n * np.sign(n @ (p - (0, .01, min(p[2], 1.40) - .05))); g_ = (G[i] - p) @ n
            if g_ < push: G[i] += n * (push - g_)
    return G
def chain(G, pitch=.0205, r=.0030):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G, axis=0), axis=1))]; n = int(d[-1] / pitch); c = np.array([np.interp(np.linspace(0, d[-1], n + 1), d, G[:, i]) for i in range(3)]).T; T_ = np.gradient(c, axis=0); T_ /= np.linalg.norm(T_, axis=1, keepdims=True)
    for i in range(n + 1):
        t = T_[i]; h = vt.find_nearest(Vector(c[i])); m = c[i] - np.array(h[0]); m -= t * (m @ t); m /= np.linalg.norm(m); b = np.cross(t, m); q = (m + b) if i % 2 else (m - b); q /= np.linalg.norm(q); an = np.arange(8) / 8 * 2 * np.pi; e = [c[i] + t * math.cos(a) * .0150 + q * math.sin(a) * .0085 for a in an]; nn = np.cross(t, q); g = np.arange(5) / 5 * 2 * np.pi; mid = c[i]; rg = []
        for a, p in zip(np.r_[an, 0], e + e[:1]): o_ = t * math.cos(a) + q * math.sin(a); rg.append([p + o_ * r * math.cos(z) + nn * r * math.sin(z) for z in g])
        l = s.grid(rg, True, name='link', paint='chain'); P.append(l)
    return c
for x0, x1, z0, z1, pu in ((.150, .105, 1.13, 1.10, .0085), (.118, .122, 1.18, 1.06, .0095), (.080, .090, 1.10, 1.14, .0165)): G = drape(x0, x1, z0, z1, pu); c = chain(G)
e, d = c[0], np.array((0, 0, -1.)); h = vt.find_nearest(Vector(e + d * .06)); m = np.array(h[1]); m *= np.sign(-m[1]); e = np.array(h[0]) + m * .017 + (0, 0, .055)
P += [s.tube('tension', [e, e + d * .012, e + d * .014, e + d * .085, e + d * .087, e + d * .100], [.0065, .0065, .0135, .0135, .0080, .0080], 14, 'hook'), s.tube('hook', s.curve([e + d * .098, e + d * .118, e + d * .140 + (.012, 0, 0), e + d * .150 + (.026, 0, 0), e + d * .134 + (.036, 0, 0), e + d * .120 + (.034, 0, 0)], 18), np.linspace(.0062, .0040, 18), 8, 'hook')]
c_ = s.join('chains', P); cl.weigh(c_, D['vest'], 2); OUT['chains'] = c_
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
ear = lambda p: np.hypot((p[:, 1] + .022) / .064, (p[:, 2] - 1.640) / .072) - 1
hl = dome('combat', HULL, .0215, [lambda p: p[:, 2] - np.interp(p[:, 1], [-.18, -.12, -.075, -.05, .06, .13], [1.7330, 1.7290, 1.7000, 1.668, 1.640, 1.640]), ear], 'combat', 84, 48); ht = tree_of(hl); s.rim(hl, .010, steps=2); s.tag(hl, 'combat', 'head'); K = [hl]
h = ht.ray_cast(Vector((0, -.4, 1.782)), Vector((0, 1, 0))); K += [s.patch('mount', ht, np.array(h[0]), (0, -1, .30), up_, .040, .050, .0055, 5, 6, .006, paint='darkmetal', bone='head')]
for sd in (1, -1):
    h = ht.ray_cast(Vector((sd * .4, .0, 1.742)), Vector((-sd, 0, 0))); K.append(s.patch('rail', ht, np.array(h[0]), (sd, 0, .15), up_, .100, .022, .0060, 12, 4, .005, paint='plastic', bone='head'))
    for y, z in ((-.095, 1.752), (.075, 1.690)): h = ht.ray_cast(Vector((sd * .4, y, z)), Vector((-sd, 0, 0))); K.append(s.patch('bolt', ht, np.array(h[0]), np.array(h[1]) * np.sign(h[1][0] * sd), up_, .011, .011, .0022, 4, 4, .0054, paint='darkmetal', bone='head'))
K.append(chin(np.array((.0890, -.050, 1.715)), .019)); inn = dome('pads', np.maximum(BARE, blur(BARE, 6)), .006, [lambda p: p[:, 2] - np.interp(p[:, 1], [-.18, -.12, -.075, -.05, .06, .13], [1.7350, 1.7320, 1.7100, 1.70, 1.660, 1.655])], 'foam', 60, 34); s.tag(inn, 'foam', 'head'); K.append(inn); done('combat', K)
# ================= sunglasses: a wrapped frame, two dark lenses, the arms along the temples
K = []; fz = 1.6725; fx = lambda x: -.1555 + .060 * (abs(x) / .072) ** 2.3
need = max(0, max(fx(x) - (lambda h: h[0].y if h[0] else 9)(face_tree.ray_cast(Vector((x, -.4, fz + dz)), Vector((0, 1, 0)))) for x in np.linspace(-.060, .060, 25) for dz in (-.016, -.008, 0, .010, .016) if abs(x) > .016)) + .0025; print('sunglasses moved', round(need, 4)); fy = lambda x: fx(x) - need
def lens(sd, k, o): t = np.arange(32) / 32 * 2 * np.pi; f = (np.abs(np.cos(t)) ** 2.7 + np.abs(np.sin(t)) ** 2.7) ** (-1 / 2.7); x = sd * (.0355 + np.cos(t) * f * .0275 * k + 0); z = fz - .001 + np.sin(t) * f * (.0182 - .0032 * np.cos(t)) * k; return np.stack([x, [fy(q) + o for q in x], z], 1)
for sd in (1, -1):
    K.append(s.grid([lens(sd, .90, .0014), lens(sd, .93, -.0018), lens(sd, 1.06, -.0024), lens(sd, 1.10, 0), lens(sd, 1.06, .0022), lens(sd, .93, .0022)], True, name='frame', paint='plastic', bone='head')); L = s.grid([lens(sd, .95, 0), lens(sd, .6, -.0008), lens(sd, .25, -.0012)], True, (2,), name='glass', paint='lens', bone='head'); K.append(L)
    x0 = sd * .0625; K.append(s.tube('arm', s.curve([(x0, fy(x0) + .0004, fz + .005), (sd * .0705, fy(.0705) + .0015, fz + .0065), (sd * .0765, fy(.0765) + .006, fz + .007), (sd * .0800, -.060, fz + .008), (sd * .0800, -.022, fz + .005), (sd * .0780, .000, fz - .012)], 18), .0021, 6, 'plastic', 'head'))
K.append(s.tube('bridge', s.curve([(.0085, fy(0) - .0005, fz + .004), (0, fy(0) - .002, fz + .007), (-.0085, fy(0) - .0005, fz + .004)], 7), .0024, 7, 'plastic', 'head')); done('shades', K)
KEEP = {o.name for o in OUT.values()} | {'skeleton', 'overall', 'overall_hi', 'overall_0', 'slacks', 'slacks_hi', 'white', 'white_hi'}
for q in list(bpy.data.objects):
    if q.name not in KEEP: bpy.data.objects.remove(q)
for q in bpy.data.objects:
    if q.type == 'MESH': print(q.name, sum(len(p.vertices) - 2 for p in q.data.polygons), 'triangles')
save('workwear')
