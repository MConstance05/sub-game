# uniform.py: shirt, green jersey and work trousers, and for the other jobs the top of an overall, straight trousers, the crash crew's silver ones and an officer's shirt, draped over the body. -> uniform.blend: <name> (light), <name>_hi (fine), same uv
from common import *
import cloth as c, fields as fl, bmesh
from mathutils.bvhtree import BVHTree
WHICH = args() or ['jersey', 'trousers', 'shirt']
load('body'); body = bpy.data.objects['body']; rig = bpy.data.objects['skeleton']; next(m for m in body.modifiers if m.type == 'MULTIRES').levels = 1; B = {b.name: np.array(b.head_local) for b in rig.data.bones}
body.modifiers.remove(next(m for m in body.modifiers if m.type == 'ARMATURE')); body.parent = None
solid = link(body.copy()); solid.data = body.data.copy(); solid.name = 'solid'; apply(solid); sc, sn = verts(solid, False), None; tree = BVHTree.FromPolygons(sc.tolist(), [list(p.vertices) for p in solid.data.polygons]); body.hide_render = body.hide_viewport = True
# what the clothes lie on: the same body with its hollows bridged, as cloth would
E_ = edges(solid); w_ = np.clip(smooth(1.0, 1.10, sc[:, 2]) * (np.abs(sc[:, 0]) < .21) * smooth(1.46, 1.36, sc[:, 2]), 0, 1); sc = c.relax(sc, E_, 40, .5, w_); w_ = smooth(.70, .80, sc[:, 2]) * smooth(1.02, .97, sc[:, 2]) * smooth(.12, .07, np.abs(sc[:, 0])); sc = c.relax(sc, E_, 160, .5, w_); put(solid, sc); tree = BVHTree.FromPolygons(sc.tolist(), [list(p.vertices) for p in solid.data.polygons])
b0 = link(body.copy()); b0.data = body.data.copy(); b0.modifiers.clear(); b0.hide_viewport = b0.hide_render = False; base = verts(b0, False)
uv0 = np.empty(len(b0.data.loops) * 2); b0.data.uv_layers[0].data.foreach_get('uv', uv0); T = np.floor(uv0.reshape(-1, 2)); st = np.array([p.loop_start for p in b0.data.polygons]); T = T[st].astype(int)
seg = lambda p, a, b: ((p - a) @ (b - a)) / ((b - a) @ (b - a))
def arm(p): q = p * np.where(p[:, :1] < 0, (-1, 1, 1), 1); return seg(q, B['lowerarm_l'], B['hand_l']), q
def tuck(o): o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); return o
ridge = lambda p, fr, seed: (lambda q: np.clip(1 - np.abs(q) * 2.6, 0, 1) ** 1.5)(fl.noise(p + .012 * np.stack([fl.noise(p, 11, seed + i) for i in (1, 2, 3)], 1), fr, seed))  # long soft creases
def over(h, E, shoes, top=.31, gap=.006, wide=.130):  # a hem lies round the shaft of the boot and on its instep
    t = BVHTree.FromPolygons(verts(shoes).tolist(), [list(p.vertices) for p in shoes.data.polygons])
    for n in range(4):
        for i in np.where(h[:, 2] < top)[0]:
            x, y, z = h[i]; s = 1 if x > 0 else -1; m = np.array((s * np.interp(z, [.05, .30], [.186, .168]), np.interp(z, [.07, .20, .45], [.028, .034, .012]))); d = h[i, :2] - m; L = np.linalg.norm(d); d = d / max(L, 1e-6); a = t.ray_cast(Vector((*(m + d * wide), z)), Vector((*-d, 0)), wide)
            if a[0] is None: continue
            if a[1].x * d[0] + a[1].y * d[1] < 0:  # beyond the instep: up onto it
                b = t.ray_cast(Vector((x, y, .32)), Vector((0, 0, -1)), .32); h[i, 2] = max(z, b[0].z + gap) if b[0] is not None else z
            else: h[i, :2] = m + d * max(L, wide - a[3] + gap)
        if n < 3: h = c.relax(h, E, 3, .5, 1. * (h[:, 2] < top))
    return h
def garment(name, faces, trim, loose, before, pin, calm=None, fold=None, soft=None, still=None, also=(), **kw):  # loose(points, normals): how far off the body
    k = np.zeros(len(b0.data.polygons), bool); k[faces] = True; o = c.part(b0, lambda _: k, name + '_0')
    for f in trim: c.cut(o, f)
    co, E = verts(o, False), edges(o); edge = c.border(o); n = normals(o); co = co + n * loose(co)[:, None]; co = before(co, E, edge); put(o, co); lo = c.finer(o, name); hi = c.finer(lo, name + '_hi'); h = verts(hi, False); h = c.outside(h, tree, np.full(len(h), .0035)); put(hi, h); h0 = h.copy()
    c.drape(hi, [solid], pin(h, c.border(hi)), calm=calm(h) if calm else None, **kw); h = verts(hi, False); E2 = edges(hi); h = c.relax(h, E2, 2, .35); h = c.relax(h, E2, 14, .5, soft(h), hold=c.border(hi)) if soft else h; put(hi, h)
    if fold: h = h + normals(hi) * fold(h)[:, None]; h = c.outside(h, tree, np.full(len(h), .0025)); put(hi, h)
    if still: w, bulge = still(h0); t0 = h0 + normals(hi) * 0; q_ = np.array([np.array(tree.find_nearest(Vector(z))[0]) for z in t0]); v_ = t0 - q_; v_ /= np.maximum(np.linalg.norm(v_, axis=1), 1e-6)[:, None]; h = h * (1 - w[:, None]) + (q_ + v_ * bulge[:, None]) * w[:, None]; h = c.relax(h, E2, 3, .5, 4 * w * (1 - w)); put(hi, h)
    for q in also: h = over(h, E2, q); put(hi, h)  # where a band or a belt holds it, the simulation has no say
    fin = c.finer(hi, name + '_hi2'); bpy.data.objects.remove(hi); fin.name = name + '_hi'; f2 = verts(fin, False); put(lo, f2[:len(lo.data.vertices)]); put(o, f2[:len(o.data.vertices)]); tuck(lo); tuck(fin); tuck(o); print(name, len(o.data.polygons), len(lo.data.polygons), len(fin.data.polygons)); return lo
torso = [i for i, (a, b) in enumerate(T) if b in (1, 3)]; arms = [i for i, (a, b) in enumerate(T) if a == 3 and b in (0, 2)]; wrist = [i for i, (a, b) in enumerate(T) if a == 2 and b in (0, 2) and abs(b0.data.polygons[i].center.x) > .25 and arm(np.array([b0.data.polygons[i].center]))[0][0] < 1.0]; print('wrist faces', len(wrist), 'forearm ends', max(arm(np.array([b0.data.polygons[i].center]))[0][0] for i in arms if abs(b0.data.polygons[i].center.x) > .25), [round(float(v), 3) for v in B['hand_l']]); legs = [i for i, (a, b) in enumerate(T) if a in (5, 6, 7, 8) and b in (0, 2)]
if 'jersey' in WHICH:
    def loose(p): t, q = arm(p); a = smooth(.20, .27, q[:, 0]); under = np.exp(-(((q - (.165, .01, 1.27)) / .06) ** 2).sum(1)); return np.maximum(.003, .013 * (1 - a) + a * (.012 + .002 * smooth(.0, .5, t)) * smooth(.79, .66, t) - .004 * under + .004 * smooth(1.25, 1.10, p[:, 2]) * (1 - a) - .016 * smooth(1.10, 1.06, p[:, 2]) * (1 - a) - .010 * smooth(1.42, 1.50, p[:, 2]))
    def before(co, E, edge): return c.relax(co, E, 10, .5, hold=edge)
    def pin(p, edge): t, q = arm(p); return np.maximum(edge * 1., np.maximum(smooth(1.080, 1.055, p[:, 2]) * (np.abs(p[:, 0]) < .25), 0))
    def fold(p):  # creases across the sleeve at the elbow and above the cuff, and slanting ones from the armpit
        t, q = arm(p); a = smooth(.21, .26, q[:, 0]); ax_ = B['hand_l'] - B['upperarm_l']; ax_ = ax_ / np.linalg.norm(ax_); w = q - B['upperarm_l']; al = w @ ax_; r = w - al[:, None] * ax_; L = np.linalg.norm(B['lowerarm_l'] - B['upperarm_l']); u = np.c_[al + r[:, 1] * .5, r[:, 1] * .22, r[:, 2] * .22] + (p[:, :1] < 0) * 3.3
        el = np.exp(-((al - L) / .075) ** 2) * (.55 + .45 * smooth(.03, -.03, q[:, 1])); cu = smooth(.30, .55, t) * smooth(.78, .70, t); up = np.exp(-((al - .07) / .075) ** 2) * .75; return a * (.0125 * el + .0078 * cu + .0105 * up + .0034) * (ridge(u, 19, 31) - .22) + a * (.0050 * el + .0036 * cu + .0034 * up + .0008) * (ridge(u, 45, 32) - .22)
    def cuffed(p):  # the sleeve is gathered into its cuff
        t, q = arm(p); s_ = np.abs(p[:, 0]) > .25; r = q - B['hand_l']; an = np.arctan2(r[:, 1], r[:, 2] + .5 * r[:, 0]); g_ = np.exp(-((t - .765) / .022) ** 2); return s_ * smooth(.36, .64, t), np.interp(t, [.36, .60, .71, .75, .775, .796], [.0135, .0120, .0110, .0096, .0070, .0044]) + g_ * .0013 * np.sin(an * 17 + 2 * np.sin(an * 3))
    garment('jersey', torso + arms + wrist, [lambda p: np.where(np.abs(p[:, 0]) > .25, 1, p[:, 2] - 1.028), lambda p: .795 - np.where(np.abs(p[:, 0]) > .25, arm(p)[0], 0)], loose, before, pin, calm=lambda p: np.maximum(smooth(1.24, 1.40, p[:, 2]) * (1 - .6 * smooth(.2, .28, np.abs(p[:, 0]))), smooth(.68, .77, arm(p)[0]) * (np.abs(p[:, 0]) > .25)), fold=fold, still=cuffed, soft=lambda p: np.maximum(.35 * smooth(.2, .27, np.abs(p[:, 0])), smooth(.72, .77, arm(p)[0]) * (np.abs(p[:, 0]) > .25)), grow=.075, frames=36, stiff=10, bend=.3); j = bpy.data.objects['jersey']
    c.band('jersey_collar', j, lambda p: p[:, 2] > 1.40, (0, .20, 1), [(.004, .0055), (.012, .0060), (.024, .0055), (.034, .0055), (.037, .0045), (.034, .0025), (.020, .0015)], tree)
    for s, S in ((1, '_l'), (-1, '_r')): c.band('jersey_cuff' + S, j, lambda p: (p[:, 0] * s > .25) & (p[:, 2] < 1.2), B['hand' + S] - B['lowerarm' + S], [(.004, .0060), (.012, .0048), (.026, .0038), (.036, .0030), (.039, .0020), (.036, .0012), (.024, .0010)], tree)
if 'shirt' in WHICH:
    def tup(p): q = p * np.where(p[:, :1] < 0, (-1, 1, 1), 1); return seg(q, B['upperarm_l'], B['lowerarm_l']), q
    garment('shirt', torso + arms, [lambda p: p[:, 2] - 1.028, lambda p: .66 - np.where(np.abs(p[:, 0]) > .20, tup(p)[0], 0)], lambda p: .005 + .012 * smooth(.2, .7, tup(p)[0]) * (np.abs(p[:, 0]) > .20), lambda co, E, e: c.relax(co, E, 8, .5, hold=e), lambda p, e: np.maximum(e * (np.where(np.abs(p[:, 0]) > .20, 0, 1.)), smooth(1.055, 1.03, p[:, 2]) * (np.abs(p[:, 0]) < .25)), calm=lambda p: smooth(1.24, 1.40, p[:, 2]), still=lambda p: ((np.abs(p[:, 0]) < .2) * smooth(1.085, 1.06, p[:, 2]), np.full(len(p), .0030)), grow=.045, frames=30, stiff=10, bend=.2); j = bpy.data.objects['shirt']
    c.band('shirt_collar', j, lambda p: p[:, 2] > 1.40, (0, .20, 1), [(.003, .0042), (.010, .0042), (.018, .0036), (.0195, .0026), (.016, .0014)], tree)
if 'trousers' in WHICH:
    HEM = .160  # gathered round the shaft of the boot, the cloth above it hangs over
    def leg(p): q = p * np.where(p[:, :1] < 0, (-1, 1, 1), 1); return q
    def loose(p): z = p[:, 2]; return np.interp(z, [.05, .30, .48, .75, .88, .96, 1.0, 1.05], [.023, .024, .025, .025, .024, .018, .012, .012]) * (1 - .6 * smooth(.09, .04, np.abs(p[:, 0])) * smooth(.88, .82, z))
    def before(co, E, edge):
        z = co[:, 2]; ax_y = np.interp(z, [.05, .45, .9], [.055, .012, .0]); s = np.sign(co[:, 0]); ax_x = np.interp(z, [.05, .30, .47, .80], [.182, .168, .147, .105]); low = smooth(.93, .66, z); r = np.stack([co[:, 0] - s * ax_x, co[:, 1] - ax_y], 1); l = np.linalg.norm(r, axis=1); want = np.interp(z, [.16, .20, .28, .35, .48, .62, .78], [.088, .101, .110, .112, .111, .116, .122]); k = np.maximum(1, (l * (1 - .88 * low) + want * .88 * low) / np.maximum(l, 1e-6)); co = co.copy(); co[:, 0] = s * ax_x + r[:, 0] * k; co[:, 1] = ax_y + r[:, 1] * k; below = z < .83; co[below, 0] = s[below] * np.maximum(np.abs(co[below, 0]), .005 + .03 * smooth(.83, .70, z[below])); co = c.relax(co, E, 14, .5, hold=edge)
        g = smooth(.205, .172, co[:, 2])
        for i in np.where(g > 0)[0]: h = tree.find_nearest(Vector(co[i])); q = np.array(h[0]); v = co[i] - q; v[2] = 0; v /= max(np.linalg.norm(v), 1e-6); co[i, :2] += (q[:2] + v[:2] * .0065 - co[i, :2]) * g[i]
        return co
    def pin(p, edge): return np.maximum(smooth(1.000, 1.020, p[:, 2]), smooth(.178, .166, p[:, 2]))
    def held(p):  # the waist lies under the band and the belt, the hem on the boot, in small pleats
        z = p[:, 2]; cx = np.sign(p[:, 0]) * .176; an = np.arctan2(p[:, 1] - .04, p[:, 0] - cx); lo_ = smooth(.186, .170, z); up = smooth(.992, 1.012, z); return np.maximum(lo_, up), np.where(z < .5, np.interp(z, [.160, .170, .186], [.0060, .0085, .018]) + .0014 * np.sin(an * 21 + 2 * np.sin(an * 4)) * smooth(.162, .172, z), .0095)
    def fold(p):  # the cloth stacks above the boots, creases behind the knee and fans out from the crotch
        z = p[:, 2]; q = np.abs(p[:, 0]); cx = np.interp(z, [.05, .30, .47, .80, .9], [.182, .168, .147, .105, .10]); r = np.c_[q - cx, p[:, 1]]; u = np.c_[z + r[:, 1] * .45 + r[:, 0] * .25, r[:, 0] * .20, r[:, 1] * .20] + (p[:, :1] < 0) * 2.7
        low = smooth(.42, .27, z) * smooth(.175, .205, z); kn = np.exp(-((z - .50) / .075) ** 2) * (.45 + .75 * smooth(-.03, .05, p[:, 1])); d = np.hypot(q, z - .84); cr = np.exp(-(np.abs(z - .82) / .075) ** 2) * smooth(.19, .06, q); an = np.arctan2(z - .86, q + .01); fan = np.clip(1 - np.abs(fl.noise(np.c_[an * .30, 0 * an, p[:, 1] * 1.2 + (p[:, 0] < 0)], 16, 44)) * 2.6, 0, 1) ** 1.5; seat = np.exp(-((z - .775) / .05) ** 2) * smooth(.0, .05, p[:, 1])
        return (.0085 * low + .0090 * kn + .0060 * seat + .0030 * smooth(1.0, .94, z)) * (ridge(u, 17, 41) - .22) + (.0045 * low + .004 * kn) * (ridge(u, 38, 42) - .22) + .0075 * cr * (fan - .25)
    garment('trousers', legs + torso, [lambda p: 1.045 - p[:, 2], lambda p: p[:, 2] - HEM, lambda p: .26 - np.abs(p[:, 0])], loose, before, pin, fold=fold, still=held, soft=lambda p: .45 * smooth(1.03, .98, p[:, 2]) + .5 * smooth(.27, .21, p[:, 2]), grow=.085, frames=44, stiff=12, bend=.9)
if 'trousers' in WHICH: c.band('trousers_band', bpy.data.objects['trousers'], lambda p: p[:, 2] > .9, (0, 0, 1), [(.003, .0130), (.018, .0130), (.034, .0130), (.037, .0110), (.034, .0070), (.02, .0060)], tree)
def turned(name, o, rows, open_=.012, tip=.030):  # a turned-down collar, open in front. rows: (height, gap to the neck, 1 where it falls outwards) from the seam up, over the fold and down to the edge; tip: how much longer the points are
    co = verts(o, False); P = co[np.where(c.border(o) & (co[:, 2] > 1.40))[0]]; a = np.arctan2(P[:, 0], -(P[:, 1] + .018)); q = np.argsort(a); a, P = a[q], P[q]; t = np.linspace(.09, 2 * np.pi - .09, 73); wrap = lambda v: np.interp(t, np.r_[a, a + 2 * np.pi], np.r_[v, v]); B0 = np.stack([wrap(P[:, i]) for i in range(3)], 1); mid = np.array((0, -.018)); out = B0[:, :2] - mid; L = np.linalg.norm(out, axis=1); out /= L[:, None]; fr = np.exp(-(np.minimum(t, 2 * np.pi - t) / .55) ** 2); R = [B0.copy()]
    for h, g, fall in rows:
        r = B0.copy(); r[:, 2] += h * (1 - .55 * fr * (1 - fall)) - fall * tip * fr; r[:, 1] -= .010 * fr * fall
        for i in range(len(t)):
            m = Vector((0, -.018, r[i, 2])); d = Vector((*out[i], 0)); hit = tree.ray_cast(m, d, .2); base = hit[3] if hit[0] and r[i, 2] > 1.44 else L[i]; base = max(base, L[i] - .004) if fall else base; r[i, :2] = mid + out[i] * (base + g) + np.array((0, r[i, 1] - B0[i, 1]))
        for _ in range(5): r[1:-1] = r[1:-1] * .5 + (r[2:] + r[:-2]) * .25
        R.append(r)
    b = c.ring(name, R, len(t), False); print(name, len(b.data.polygons)); return b
if 'overall' in WHICH:  # the top half of an overall: loose, bloused over the waist, with buttoned cuffs
    def loose(p): t, q = arm(p); a = smooth(.20, .27, q[:, 0]); under = np.exp(-(((q - (.165, .01, 1.27)) / .06) ** 2).sum(1)); return np.maximum(.004, .017 * (1 - a) + a * (.018 + .003 * smooth(.0, .5, t)) * smooth(.80, .68, t) - .004 * under + .013 * smooth(1.22, 1.09, p[:, 2]) * (1 - a) - .024 * smooth(1.09, 1.05, p[:, 2]) * (1 - a) - .010 * smooth(1.42, 1.49, p[:, 2]))
    def before(co, E, edge): return c.relax(co, E, 12, .5, hold=edge)
    def pin(p, edge): return np.maximum(edge * 1., smooth(1.070, 1.050, p[:, 2]) * (np.abs(p[:, 0]) < .25))
    def fold(p):
        t, q = arm(p); a = smooth(.21, .26, q[:, 0]); ax_ = B['hand_l'] - B['upperarm_l']; ax_ = ax_ / np.linalg.norm(ax_); w = q - B['upperarm_l']; al = w @ ax_; r = w - al[:, None] * ax_; L = np.linalg.norm(B['lowerarm_l'] - B['upperarm_l']); u = np.c_[al + r[:, 1] * .45, r[:, 1] * .16, r[:, 2] * .16] + (p[:, :1] < 0) * 4.1
        el = np.exp(-((al - L) / .09) ** 2) * (.5 + .5 * smooth(.03, -.03, q[:, 1])); cu = smooth(.25, .5, t) * smooth(.78, .70, t); up = np.exp(-((al - .06) / .08) ** 2) * .8; wa = (1 - a) * smooth(1.24, 1.12, p[:, 2]) * smooth(1.055, 1.075, p[:, 2]); bk = (1 - a) * smooth(.0, .05, p[:, 1]) * smooth(1.05, 1.1, p[:, 2]); v = p * (.30, .30, 1) + (p[:, :1] * .30 + .05 * np.sin(p[:, :1] * 21 + 1)) * np.array((0, 0, 1.))
        return a * (.0150 * el + .0095 * cu + .0120 * up + .0040) * (ridge(u, 15, 71) - .22) + a * (.0050 * el + .0040 * cu + .0036 * up + .0010) * (ridge(u, 38, 72) - .22) + (.0090 * wa + .0045 * bk) * (ridge(v, 16, 73) - .24) + .0030 * wa * (ridge(v, 36, 74) - .24)
    def cuffed(p):
        t, q = arm(p); s_ = np.abs(p[:, 0]) > .25; r = q - B['hand_l']; an = np.arctan2(r[:, 1], r[:, 2] + .5 * r[:, 0]); g_ = np.exp(-((t - .74) / .025) ** 2); return s_ * smooth(.45, .68, t), np.interp(t, [.45, .60, .70, .73, .755, .775], [.0190, .0175, .0155, .0125, .0095, .0085]) + g_ * .0016 * np.sin(an * 11 + 2 * np.sin(an * 3))
    garment('overall', torso + arms + wrist, [lambda p: np.where(np.abs(p[:, 0]) > .25, 1, p[:, 2] - 1.028), lambda p: .775 - np.where(np.abs(p[:, 0]) > .25, arm(p)[0], 0)], loose, before, pin, calm=lambda p: np.maximum(smooth(1.16, 1.36, p[:, 2] + .06 * smooth(.0, -.05, p[:, 1])) * (1 - .6 * smooth(.2, .28, np.abs(p[:, 0]))), smooth(.68, .76, arm(p)[0]) * (np.abs(p[:, 0]) > .25)), fold=fold, still=cuffed, soft=lambda p: np.maximum(.3 * smooth(.2, .27, np.abs(p[:, 0])), smooth(.70, .75, arm(p)[0]) * (np.abs(p[:, 0]) > .25)), grow=.10, frames=38, stiff=14, bend=1.4); j = bpy.data.objects['overall']
    for s, S in ((1, '_l'), (-1, '_r')): c.band('overall_cuff' + S, j, lambda p: (p[:, 0] * s > .25) & (p[:, 2] < 1.2), B['hand' + S] - B['lowerarm' + S], [(.002, .0100), (.014, .0095), (.030, .0090), (.044, .0088), (.046, .0070), (.040, .0050), (.020, .0040)], tree)
    turned('overall_collar', j, [(.010, .0060, 0), (.024, .0055, 0), (.033, .0065, 0), (.035, .0095, 0), (.028, .0135, 0), (.008, .0165, 1), (-.012, .0190, 1), (-.0135, .0170, 1), (.004, .0130, 1), (.024, .0085, 0)])
if 'slacks' in WHICH:  # straight trousers, hanging over the boots
    shoes = take('gear', 'boots')['boots']; shoes.parent = None; shoes.modifiers.clear()
    def loose(p): z = p[:, 2]; return np.interp(z, [.05, .30, .48, .75, .88, .96, 1.0, 1.05], [.026, .026, .027, .026, .024, .018, .012, .012]) * (1 - .6 * smooth(.09, .04, np.abs(p[:, 0])) * smooth(.88, .82, z))
    def before(co, E, edge):
        z = co[:, 2]; ax_y = np.interp(z, [.07, .20, .45, .9], [.044, .040, .012, .0]); s = np.sign(co[:, 0]); ax_x = np.interp(z, [.05, .30, .47, .80], [.186, .168, .147, .105]); low = smooth(.93, .66, z); r = np.stack([co[:, 0] - s * ax_x, co[:, 1] - ax_y], 1); l = np.linalg.norm(r, axis=1); want = np.interp(z, [.07, .16, .28, .35, .48, .62, .78], [.090, .092, .100, .105, .108, .114, .121]); k = np.maximum(1, (l * (1 - .92 * low) + want * .92 * low) / np.maximum(l, 1e-6)); co = co.copy(); co[:, 0] = s * ax_x + r[:, 0] * k; co[:, 1] = ax_y + r[:, 1] * k; below = z < .83; co[below, 0] = s[below] * np.maximum(np.abs(co[below, 0]), .005 + .03 * smooth(.83, .70, z[below])); d = smooth(.24, .075, z); co[:, 2] -= d * (.036 - .036 * smooth(.03, -.06, co[:, 1])); return c.relax(co, E, 16, .5, hold=edge)
    def pin(p, edge): return smooth(1.000, 1.020, p[:, 2])
    def held(p): z = p[:, 2]; return smooth(.992, 1.012, z), np.full(len(p), .0095)
    def fold(p):  # it breaks over the boot, behind the knee and at the crotch
        z = p[:, 2]; q = np.abs(p[:, 0]); cx = np.interp(z, [.05, .30, .47, .80, .9], [.186, .168, .147, .105, .10]); r = np.c_[q - cx, p[:, 1]]; u = np.c_[z + r[:, 1] * .55 + r[:, 0] * .25, r[:, 0] * .20, r[:, 1] * .20] + (p[:, :1] < 0) * 3.9; low = smooth(.34, .20, z) * smooth(.045, .09, z); kn = np.exp(-((z - .50) / .08) ** 2) * (.45 + .75 * smooth(-.03, .05, p[:, 1])); d = np.hypot(q, z - .84); cr = np.exp(-(np.abs(z - .82) / .075) ** 2) * smooth(.19, .06, q); an = np.arctan2(z - .86, q + .01); fan = np.clip(1 - np.abs(fl.noise(np.c_[an * .30, 0 * an, p[:, 1] * 1.2 + (p[:, 0] < 0)], 16, 84)) * 2.6, 0, 1) ** 1.5; seat = np.exp(-((z - .775) / .05) ** 2) * smooth(.0, .05, p[:, 1])
        return (.0105 * low + .0085 * kn + .0065 * seat + .0030 * smooth(1.0, .94, z) * smooth(.05, .3, z)) * (ridge(u, 15, 81) - .22) + (.0035 * low + .0035 * kn) * (ridge(u, 34, 82) - .22) + .0075 * cr * (fan - .25)
    garment('slacks', legs + torso, [lambda p: 1.045 - p[:, 2], lambda p: p[:, 2] - .122 - .052 * smooth(.035, -.045, p[:, 1]), lambda p: .26 - np.abs(p[:, 0])], loose, before, pin, fold=fold, still=held, soft=lambda p: .45 * smooth(1.03, .98, p[:, 2]), also=[shoes], grow=.040, frames=40, stiff=14, bend=1.6); c.band('slacks_band', bpy.data.objects['slacks'], lambda p: p[:, 2] > .9, (0, 0, 1), [(.003, .0130), (.018, .0130), (.034, .0130), (.037, .0110), (.034, .0070), (.02, .0060)], tree)
if 'silver' in WHICH:  # firefighting trousers of the crash crew: thick cloth under a skin of aluminium, wide and stiff, over the boots
    shoes = take('gear', 'boots')['boots']; shoes.parent = None; shoes.modifiers.clear()
    def loose(p): z = p[:, 2]; return np.interp(z, [.05, .30, .48, .75, .88, .96, 1.0, 1.05], [.034, .034, .036, .038, .036, .028, .020, .018]) * (1 - .6 * smooth(.09, .04, np.abs(p[:, 0])) * smooth(.88, .82, z))
    def before(co, E, edge):
        z = co[:, 2]; ax_y = np.interp(z, [.07, .20, .45, .9], [.044, .040, .012, .0]); s = np.sign(co[:, 0]); ax_x = np.interp(z, [.05, .30, .47, .80], [.186, .168, .147, .105]); low = smooth(.93, .66, z); r = np.stack([co[:, 0] - s * ax_x, co[:, 1] - ax_y], 1); l = np.linalg.norm(r, axis=1); want = np.interp(z, [.07, .16, .28, .35, .48, .62, .78], [.106, .110, .118, .124, .128, .132, .136]); k = np.maximum(1, (l * (1 - .92 * low) + want * .92 * low) / np.maximum(l, 1e-6)); co = co.copy(); co[:, 0] = s * ax_x + r[:, 0] * k; co[:, 1] = ax_y + r[:, 1] * k; below = z < .83; co[below, 0] = s[below] * np.maximum(np.abs(co[below, 0]), .005 + .03 * smooth(.83, .70, z[below])); d = smooth(.24, .075, z); co[:, 2] -= d * (.036 - .036 * smooth(.03, -.06, co[:, 1])); return c.relax(co, E, 16, .5, hold=edge)
    def pin(p, edge): return smooth(1.000, 1.020, p[:, 2])
    def held(p): z = p[:, 2]; return smooth(.992, 1.012, z), np.full(len(p), .0150)
    def fold(p):  # it breaks over the boot, behind the knee and at the crotch
        z = p[:, 2]; q = np.abs(p[:, 0]); cx = np.interp(z, [.05, .30, .47, .80, .9], [.186, .168, .147, .105, .10]); r = np.c_[q - cx, p[:, 1]]; u = np.c_[z + r[:, 1] * .55 + r[:, 0] * .25, r[:, 0] * .20, r[:, 1] * .20] + (p[:, :1] < 0) * 3.9; low = smooth(.34, .20, z) * smooth(.045, .09, z); kn = np.exp(-((z - .50) / .08) ** 2) * (.45 + .75 * smooth(-.03, .05, p[:, 1])); d = np.hypot(q, z - .84); cr = np.exp(-(np.abs(z - .82) / .075) ** 2) * smooth(.19, .06, q); an = np.arctan2(z - .86, q + .01); fan = np.clip(1 - np.abs(fl.noise(np.c_[an * .30, 0 * an, p[:, 1] * 1.2 + (p[:, 0] < 0)], 16, 84)) * 2.6, 0, 1) ** 1.5; seat = np.exp(-((z - .775) / .05) ** 2) * smooth(.0, .05, p[:, 1])
        return .0038 * (ridge(p * (1, 1, .8), 30, 135) - .22) + (.0150 * low + .0165 * kn + .0110 * seat + .0085 * smooth(1.0, .94, z) * smooth(.05, .3, z)) * (ridge(u, 12, 131) - .22) + (.0060 * low + .0065 * kn + .0040) * (ridge(u, 27, 132) - .22) + .0075 * cr * (fan - .25)
    garment('silver', legs + torso, [lambda p: 1.045 - p[:, 2], lambda p: p[:, 2] - .122 - .052 * smooth(.035, -.045, p[:, 1]), lambda p: .26 - np.abs(p[:, 0])], loose, before, pin, fold=fold, still=held, soft=lambda p: .45 * smooth(1.03, .98, p[:, 2]), also=[shoes], grow=.055, frames=40, stiff=22, bend=5.); c.band('silver_band', bpy.data.objects['silver'], lambda p: p[:, 2] > .9, (0, 0, 1), [(.003, .0190), (.018, .0185), (.034, .0180), (.037, .0160), (.034, .0110), (.02, .0100)], tree)
if 'white' in WHICH:  # an officer's shirt with short sleeves, tucked in
    def tup(p): q = p * np.where(p[:, :1] < 0, (-1, 1, 1), 1); return seg(q, B['upperarm_l'], B['lowerarm_l']), q
    def fold(p): v = p * (.35, .35, 1) + (p[:, :1] * .30 + .05 * np.sin(p[:, :1] * 21 + 1)) * np.array((0, 0, 1.)); a = smooth(.20, .24, np.abs(p[:, 0])); wa = (1 - a) * smooth(1.20, 1.10, p[:, 2]) * smooth(1.05, 1.07, p[:, 2]); return (.0070 * wa + .0025 * (1 - a) + .0050 * a) * (ridge(v, 17, 91) - .24) + .0020 * (wa + a) * (ridge(v, 38, 92) - .24)
    garment('white', torso + arms, [lambda p: p[:, 2] - 1.028, lambda p: .78 - np.where(np.abs(p[:, 0]) > .20, tup(p)[0], 0)], lambda p: .012 + .016 * smooth(.2, .7, tup(p)[0]) * (np.abs(p[:, 0]) > .20) + .006 * smooth(1.20, 1.10, p[:, 2]) * (np.abs(p[:, 0]) < .2), lambda co, E, e: c.relax(co, E, 8, .5, hold=e), lambda p, e: np.maximum(e * (np.where(np.abs(p[:, 0]) > .20, 0, 1.)), smooth(1.055, 1.03, p[:, 2]) * (np.abs(p[:, 0]) < .25)), calm=lambda p: smooth(1.10, 1.30, p[:, 2] + .10 * smooth(.0, -.05, p[:, 1])), fold=fold, still=lambda p: ((np.abs(p[:, 0]) < .2) * smooth(1.085, 1.06, p[:, 2]), np.full(len(p), .0030)), grow=.06, frames=32, stiff=14, bend=1.2); j = bpy.data.objects['white']
    turned('white_collar', j, [(.010, .0045, 0), (.024, .0040, 0), (.032, .0050, 0), (.034, .0080, 0), (.027, .0110, 0), (.006, .0140, 1), (-.014, .0165, 1), (-.0150, .0150, 1), (.002, .0110, 1), (.022, .0070, 0)], tip=.026)
for q in list(bpy.data.objects):
    if q.name not in ('skeleton',) and not any(q.name.startswith(w) for w in WHICH): bpy.data.objects.remove(q)
save('uniform_' + '_'.join(WHICH))
