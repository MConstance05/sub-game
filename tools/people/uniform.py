# uniform.py: shirt, green jersey and work trousers, draped over the body. -> uniform.blend: <name> (light), <name>_hi (fine), same uv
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
def garment(name, faces, trim, loose, before, pin, calm=None, fold=None, soft=None, still=None, **kw):  # loose(points, normals): how far off the body
    k = np.zeros(len(b0.data.polygons), bool); k[faces] = True; o = c.part(b0, lambda _: k, name + '_0')
    for f in trim: c.cut(o, f)
    co, E = verts(o, False), edges(o); edge = c.border(o); n = normals(o); co = co + n * loose(co)[:, None]; co = before(co, E, edge); put(o, co); lo = c.finer(o, name); hi = c.finer(lo, name + '_hi'); h = verts(hi, False); h = c.outside(h, tree, np.full(len(h), .0035)); put(hi, h); h0 = h.copy()
    c.drape(hi, [solid], pin(h, c.border(hi)), calm=calm(h) if calm else None, **kw); h = verts(hi, False); E2 = edges(hi); h = c.relax(h, E2, 2, .35); h = c.relax(h, E2, 14, .5, soft(h), hold=c.border(hi)) if soft else h; put(hi, h)
    if fold: h = h + normals(hi) * fold(h)[:, None]; h = c.outside(h, tree, np.full(len(h), .0025)); put(hi, h)
    if still: w, bulge = still(h0); t0 = h0 + normals(hi) * 0; q_ = np.array([np.array(tree.find_nearest(Vector(z))[0]) for z in t0]); v_ = t0 - q_; v_ /= np.maximum(np.linalg.norm(v_, axis=1), 1e-6)[:, None]; h = h * (1 - w[:, None]) + (q_ + v_ * bulge[:, None]) * w[:, None]; h = c.relax(h, E2, 3, .5, 4 * w * (1 - w)); put(hi, h)  # where a band or a belt holds it, the simulation has no say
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
for q in list(bpy.data.objects):
    if q.name not in ('skeleton',) and not any(q.name.startswith(w) for w in WHICH): bpy.data.objects.remove(q)
save('uniform_' + '_'.join(WHICH))
