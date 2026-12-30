# skin.py [size] [draft]: the skin that can be seen: head, neck, hands and (for the bare figure) arms, in one picture. -> skin.blend (object 'skin'), textures/skin-*.png
# Colour: broad tones of the head from a CC0 photograph skin (register.py); everything finer, and the hands, is made here from the shape itself.
from common import *
import fields as f, register as reg, skeleton as sk, face
A = args(); S = int(A[0]) if A else 2048; TEX = WORK + '/textures'; os.makedirs(TEX, exist_ok=True); rng = np.random.default_rng(5)
load('body'); o = bpy.data.objects['body']; rig = bpy.data.objects['skeleton']; bone = {b.name: np.array(b.head_local) for b in rig.data.bones}; tail = {b.name: np.array(b.tail_local) for b in rig.data.bones}
me = o.data; n0 = len(me.vertices); base = verts(o, False)
# --- a new layout: the face gets more of the picture than the scalp
uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); st = np.empty(len(me.polygons), int); me.polygons.foreach_get('loop_start', st); ct = np.empty(len(me.polygons), int); me.polygons.foreach_get('loop_total', ct)
fi = np.repeat(np.arange(len(st)), ct); mid = np.stack([np.bincount(fi, uv[:, k]) / ct for k in (0, 1)], 1); tile = np.floor(mid).astype(int); q = uv - tile[fi]; t0, t1 = tile[fi, 0], tile[fi, 1]; right = t1 == 0; left = t1 == 2
def bend(x, stops, dens):  # places by density, kept in 0..1
    g = np.linspace(0, 1, 2001); d = np.interp(g, stops, dens); c = np.cumsum(d); c = (c - c[0]) / (c[-1] - c[0]); return np.interp(x, g, c)
new = np.full_like(q, -1.)
ear = np.zeros(len(q), bool); m = (t0 == 0) & (right | left)
isl = mid[fi] - tile[fi]; ear = m & (isl[:, 0] > .73) & ((isl[:, 1] > .74) | (isl[:, 1] < .33))
h = m & ~ear; hx, hy = q[:, 0] / .79, (q[:, 1] - .03) / .94
new[h] = np.c_[bend(hx[h], (0, .45, .70, 1), (.55, .7, 1.7, 1.7)) * .79 + .005, bend(hy[h], (0, .22, .34, .66, .78, 1), (.8, .9, 1.45, 1.45, .8, .6)) * .97 + .015]
new[ear] = np.c_[(q[ear, 0] - .74) * 1.0 + .795, np.where(q[ear, 1] > .5, (q[ear, 1] - .74) * 1.05 + .725, (q[ear, 1] - .07) * 1.05 + .02)]
mo = (t0 == 1) & (right | left); new[mo] = np.c_[(q[mo, 0] - .06) * .55 + .82, (q[mo, 1] - .2) * .50 + .30]
new[m | mo] = new[m | mo] * .5 + np.c_[np.where(right[m | mo], 0, .5), np.full((m | mo).sum(), .5)]
ha = (t0 == 2) & (right | left); new[ha] = np.c_[(q[ha, 0] - .06) * .425 + np.where(right[ha], .006, .392), (q[ha, 1] - .02) * .50 + .004]
ar = (t0 == 3) & (right | left); new[ar] = np.c_[(q[ar, 0] - .16) * .21 + .84, (q[ar, 1] - .02) * .25 + np.where(right[ar], .006, .255)]
keep = (new[:, 0] >= 0); kf = np.bincount(fi, keep) == ct
lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv); o.vertex_groups.new(name='bag').add([int(i) for i in np.unique(lv[mo])], 1., 'REPLACE')
u = me.uv_layers[0]; u.data.foreach_set('uv', np.where(keep[:, None], new, 0).ravel())
print('faces of skin', kf.sum(), 'in picture', new[keep].min(0), new[keep].max(0))
# --- fine shape: three levels of the sculpture; the light mesh takes its places from it
for x in list(o.modifiers):
    if x.type == 'ARMATURE': o.modifiers.remove(x)
    else: x.levels = x.render_levels = 3
hi = link(o.copy()); hi.data = o.data.copy(); hi.name = 'hi'; apply(hi); hc = verts(hi, False); 
next(x for x in o.modifiers if x.type == 'MULTIRES').levels = 1; next(x for x in o.modifiers if x.type == 'MULTIRES').render_levels = 1
lo = link(o.copy()); lo.data = o.data.copy(); lo.name = 'skin'; apply(lo)
import bmesh
def only(ob, k):
    b = bmesh.new(); b.from_mesh(ob.data); b.faces.ensure_lookup_table(); bmesh.ops.delete(b, geom=[b.faces[i] for i in np.where(~k)[0]], context='FACES'); b.to_mesh(ob.data); b.free()
norm_keep = kf.copy(); only(lo, np.repeat(kf, ct))  # normals at the cut edges stay close enough: they are hidden by clothes
only(hi, np.repeat(kf, ct * 16))
for ob in (hi, lo): ob.data.polygons.foreach_set('use_smooth', [True] * len(ob.data.polygons)); ob.data.update()
bpy.data.objects.remove(o)  # with it in the scene the baking can hang
# --- what lies under each texel
P, N = f.bake(hi, S, 'pos'), f.bake(hi, S, 'nor')
def finer(pick, times=1):  # more points where the light mesh has to fold: each new one is put on the fine shape by its place in the picture
    for _ in range(times):
        b = bmesh.new(); b.from_mesh(lo.data); b.verts.ensure_lookup_table(); n = len(b.verts); k = pick(verts(lo, False)); E_ = [e for e in b.edges if k[e.verts[0].index] and k[e.verts[1].index]]; bmesh.ops.subdivide_edges(b, edges=E_, cuts=1, use_grid_fill=True); b.verts.ensure_lookup_table(); lay = b.loops.layers.uv.active; moved = 0
        for v in b.verts[n:]:
            q = []
            for l in v.link_loops:
                x_, y_ = l[lay].uv.x * S - .5, l[lay].uv.y * S - .5; i, j = int(np.floor(x_)), int(np.floor(y_)); fx, fy = x_ - i, y_ - j; w_ = np.array(((1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy)); t_ = np.array([P[min(max(j + b_, 0), S - 1), min(max(i + a_, 0), S - 1)] for b_ in (0, 1) for a_ in (0, 1)]); w_ = w_ * (t_[:, 3] > .5)
                if w_.sum() > .4: q.append((w_[:, None] * t_[:, :3]).sum(0) / w_.sum())
            if q and max(np.linalg.norm(z_ - q[0]) for z_ in q) < .0006: v.co = np.mean(q, 0); moved += 1
        b.to_mesh(lo.data); b.free(); lo.data.update(); print('finer: from', n, 'to', len(lo.data.vertices), 'points,', moved, 'on the fine shape')
    lo.data.polygons.foreach_set('use_smooth', [True] * len(lo.data.polygons)); lo.data.update()
def lidpart(v, far): q = v * np.where(v[:, :1] < 0, (-1, 1, 1), 1) - bone['eye_l']; r_ = np.linalg.norm(q, axis=1); a_ = np.degrees(np.arctan2(q[:, 2], -q[:, 1])); return (r_ < far) & (r_ > .0125) & (a_ > -40) & (a_ < 62) & (q[:, 1] < .002)
finer(lambda v: lidpart(v, .0225)); finer(lambda v: lidpart(v, .0178))
finer(lambda v: (np.abs(np.abs(v[:, 0]) - .028) < .010) & (np.abs(v[:, 2] - 1.596) < .010) & (v[:, 1] < -.128))
LN, LT = f.bake(lo, S, 'nor'), f.bake(lo, S, 'tan'); M = (P[..., 3] > .5) & (LN[..., 3] > .5); AO = f.bake(hi, 1024, 'AO', margin=4, samples=16)[..., 0]; AO = f.blur(np.repeat(np.repeat(AO, S // 1024, 0), S // 1024, 1), 2) if S > 1024 else AO
P, N, LN, LT = (a[..., :3] for a in (P, N, LN, LT)); _fold = sum(np.exp(-(np.linalg.norm(P - np.array((s_ * bone['eye_l'][0], *bone['eye_l'][1:])), axis=-1) / .0175) ** 6) for s_ in (1, -1)); AO = 1 - (1 - AO) * (1 - .6 * _fold);  # the fold of the lid opens in a blink
p, n = P[M].astype(np.float64), N[M]; print('texels', len(p))
E3 = np.array(face.EYE); ax = np.abs(p[:, 0]); y, z = p[:, 1], p[:, 2]; head = z > 1.45; hand = (ax > .33) & (z < 1.03); g3 = lambda c, r, s=None: np.exp(-(((p if s is None else p * (s, 1, 1)) - np.array(c)) ** 2).sum(1) / r ** 2)
both = lambda c, r: g3(c, r) + g3((-c[0], c[1], c[2]), r)
# broad colour; one half of the photograph for both halves of the head: evenness is broken below
hv, hf = verts(hi, False), [list(q.vertices) for q in hi.data.polygons]; sk_ = reg.Skin(hv, hf, bone['eye_l']); tex = reg.picture(reg.SKIN); tex = f.blur(tex, 2)
col = np.empty((len(p), 3), np.float32); w, d = sk_.places(np.c_[-np.abs(p[head][:, 0]), p[head][:, 1:]]); col[head] = reg.sample(tex, w); arms = ~head; mean = col[head & (z > 1.60) & (y < -.1)].mean(0); col[arms] = mean
neck = 1 - smooth(1.50, 1.56, z); col = col * (1 - (neck * head)[:, None]) + mean * np.array((1.0, .985, .97)) * (neck * head)[:, None]
col = np.clip(col, 0, 1) ** 2.2; mean = np.clip(mean, 0, 1) ** 2.2
# the picture's scalp is hair stubble: here a plain scalp, the hair is made in hair.py
import hairline; sc = np.maximum(hairline.scalp(p, .012, .012), smooth(-.045, -.020, y) * smooth(1.50, 1.54, z) * (1 - np.minimum(1, 1.4 * both((.098, -.02, 1.66), .036)))) * head; col = col * (1 - .85 * sc[:, None]) + mean * np.array((.94, .92, .90)) * (.85 * sc)[:, None]
TONE = np.array((1.0, .90, .82)); col = col * TONE * .93  # a face that works outdoors
n1 = f.fbm(p, 60, 4, 1); n2 = f.fbm(p, 260, 3, 5); n3 = f.fbm(p, 900, 2, 9)
red = .34 * both((.050, -.126, 1.644), .030) + .10 * g3((0, -.172, 1.636), .020) + .5 * both((.098, -.02, 1.66), .034) + .28 * g3((0, -.148, 1.568), .018) + .25 * both((.030, -.150, 1.700), .025) + .35 * smooth(.02, .10, z - 1.46) * 0
red = red + .35 * (1 - smooth(1.50, 1.58, z)) * head * smooth(-.02, -.09, y)
red = red - .75 * np.clip(g3((0, -.165, 1.642), .022) + .75 * both((.022, -.148, 1.638), .016), 0, 1); red *= 1.25 + 1.2 * n1 + .8 * n2; red = np.clip(red, -.9, 1.5)[:, None]; col = col * (1 - red * np.array((.015, .20, .19)))
tan_ = np.clip(.5 + .5 * smooth(1.60, 1.72, z) - .3 * both((.036, -.15, 1.66), .02), 0, 1) * head; col = col * (1 - .10 * tan_[:, None] * np.array((.5, .9, 1.4)))
# hands
def seg(a, b): a, b = np.array(a), np.array(b); d = b - a; t = np.clip(((p * (s_, 1, 1)) - a) @ d / (d @ d), 0, 1); return t, np.linalg.norm(p * (s_, 1, 1) - a - t[:, None] * d, axis=1)
hh = np.zeros(len(p)); crease = np.zeros(len(p), np.float32); nail = np.zeros(len(p), np.float32); knuck = np.zeros(len(p)); 
for s_ in (1, -1):
    k = hand & (p[:, 0] * s_ > 0); q = p[k] * (s_, 1, 1); nn = n[k] * (s_, 1, 1); a, b, c = bone['index_01_l'], bone['pinky_01_l'], bone['hand_l']; back = np.cross(a - c, b - c); back /= np.linalg.norm(back); back = back if back[0] > 0 else -back
    pal = smooth(-.15, -.55, nn @ back) * smooth(.045, .02, np.abs(0) + 0 * nn[:, 0]) ; c0 = col[k]; c0 = c0 * (1 - pal[:, None] * np.array((-.10, .04, .02))); kn = np.zeros(k.sum()); na = np.zeros(k.sum()); cr = np.zeros(k.sum())
    for fg in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        J = [bone[f'{fg}_0{i}_l'] for i in (1, 2, 3)] + [tail[f'{fg}_03_l']]; bk = back if fg != 'thumb' else None
        for i in range(3):
            r = (.011, .0085, .0065)[i]; on = np.exp(-(np.linalg.norm(q - J[i] , axis=1) / (r * 1.45)) ** 2); d = J[min(i + 1, 3)] - J[i]; d /= np.linalg.norm(d); along = (q - J[i]) @ d
            up = nn @ (back if bk is not None else -np.cross(d, back) * 0 + back); kn += on * smooth(-.1, .5, up) * (1.0 if i else .8); w = np.exp(-(along / (r * .75)) ** 2) * np.exp(-(np.linalg.norm(q - J[i], axis=1) / (r * 1.9)) ** 2)
            cr += w * smooth(.0, .5, up) * (.5 + .5 * np.sin(along * 2 * np.pi / .0016 + 2.2 * f.noise(q, 260, 40 + i))) ** 2 * (1 if i else .3)
            cr += np.exp(-((along + .001) / .0008) ** 2) * np.exp(-(np.linalg.norm(q - J[i], axis=1) / (r * 1.9)) ** 2) * smooth(-.0, -.5, up) * (1.2 if i else .4)
    pal = pal * smooth(-.45, -.8, nn @ back); lines = f.noise(q, 55, 71); cr += .15 * pal * np.exp(-(lines / .035) ** 2) * (np.linalg.norm(q - (a + b + c) / 3, axis=1) < .05)
    kr = np.clip(kn * .8, 0, 1)[:, None]; c0 = c0 * (1 - kr * np.array((.05, .22, .22))); c0 = c0 * (1 - .10 * np.clip(cr, 0, 1))[:, None]; col[k] = c0; crease[k] = cr; knuck[k] = kr[:, 0]
BI = np.array(rig.data.bones['index_02_l'].matrix_local)[:3, :3]; _c = bone['hand_l']; _b = np.cross(bone['index_01_l'] - _c, bone['pinky_01_l'] - _c); _b = _b if _b[0] > 0 else -_b; DORSAL = 1 if BI[:, 2] @ _b > 0 else -1; print('dorsal', DORSAL)
# nails: from the sculpture, where the surface is flat and faces the back of the last joint
for s_ in (1, -1):
    for fg in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        a, b = bone[f'{fg}_03_l'], tail[f'{fg}_03_l']; X = np.array(rig.data.bones[f'{fg}_03_l'].matrix_local)[:3, :3]; q = (p * (s_, 1, 1) - a) @ X; nn = (n * (s_, 1, 1)) @ X; L = np.linalg.norm(b - a); k = np.abs(q[:, 1] - L * .6) < L * .75
        side = q[:, 0] / (.0058 if fg != 'thumb' else .0078); al = (q[:, 1] - L * .50) / (L * .40); nz = nn[:, 2] * DORSAL; inn = 1 - smooth(.80, 1.0, (np.abs(side) ** 3 + np.abs(al) ** 3) ** (1 / 3)); nail = np.maximum(nail, k * inn * smooth(.35, .6, nz) * (np.linalg.norm(q - (0, L / 2, 0), axis=1) < .03))
# the inside of the mouth: its own part of the layout, dark red and darker to the back; and the openings of the nose
rx, ry = np.where(M)[1] / S * 2 % 1, np.where(M)[0] / S; inside_ = np.zeros(len(p)); bi_ = hi.vertex_groups['bag'].index; bagv = np.array([any(g.group == bi_ and g.weight > .5 for g in v.groups) for v in hi.data.vertices]); bagv &= hv[:, 2] > 1.45
from mathutils.kdtree import KDTree
box_ = np.where((ax < .055) & (y < .02) & (np.abs(z - 1.60) < .07) & head)[0]; near_ = np.where((np.abs(hv[:, 0]) < .06) & (hv[:, 1] < .03) & (np.abs(hv[:, 2] - 1.60) < .075))[0]; kd_ = KDTree(len(near_)); [kd_.insert(hv[i], i) for i in near_]; kd_.balance()
for i in box_: inside_[i] = np.mean([bagv[j] for _, j, _ in kd_.find_n(Vector(p[i]), 3)])
print('mouth', bagv.sum(), 'points,', int(inside_.sum()), 'texels'); bag = inside_[:, None]; deep_ = smooth(-.145, -.105, y); col = col * (1 - bag) + np.array((.105, .036, .032)) * (1 - .95 * deep_)[:, None] * bag
slit = np.exp(-((z - face.LIP(ax)) / .0011) ** 2) * (1 - .75 * smooth(.022, .030, ax)) * (ax < .031) * smooth(-.1615, -.1570, y) * (y < -.12) * head; col = col * (1 - np.maximum(slit, 0) * .72 * (1 - inside_))[:, None]
hole = np.clip(both((.0098, -.1500, 1.6275), .0062) * 1.5, 0, 1) * smooth(.75, .40, AO[M]) * head; col = col * (1 - .94 * hole)[:, None]
# --- fine relief, metres
hgt = np.zeros(len(p), np.float32); a, b, c_ = f.cells(p, 1150, 3); pore = np.exp(-(a / .30) ** 2); nose = np.clip(g3((0, -.165, 1.642), .022) + .75 * both((.028, -.145, 1.638), .018) + .35 * g3((0, -.14, 1.73), .035), 0, 1); hgt -= pore * (.000016 + .000050 * nose) * head
a2, b2, _ = f.cells(p + .0004 * np.stack([f.noise(p, 700, 60 + i) for i in range(3)], 1), 900, 11); net = np.exp(-((b2 - a2) / .10) ** 2); hgt -= net * np.where(head, .000014, .000034); hgt += .00001 * n3 + .00004 * n2 * np.where(head, .5, 1)
lipm = np.exp(-((z - (1.5975)) / .0085) ** 4) * np.exp(-(ax / .0275) ** 4) * (y < -.128) * head; rg = col[:, 0] / np.maximum(col[:, 1], 1e-3); lipm = lipm * smooth(1.9, 2.35, rg + .25 * lipm); lw = np.stack([p[:, 0] * 1, p[:, 2] * .22, p[:, 1] * .22], 1); hgt -= lipm * .00010 * np.abs(f.noise(lw, 900, 21)) ** .5
fore = np.exp(-((z - 1.722) / .022) ** 2) * smooth(.06, .02, ax) * (y < -.09); wz = z + .0016 * np.sin(ax * 70) + .0012 * f.noise(p * (1, 1, .4), 60, 31); 
for zz, k in ((1.709, .7), (1.722, 1), (1.737, .6)): hgt -= .00004 * k * np.exp(-((wz - zz) / .0011) ** 2) * fore * (.6 + .4 * f.noise(p, 45, 33))
for s_ in (1, -1):  # crow's feet
    q = p * (s_, 1, 1) - (.052, -.112, 1.672); r = np.hypot(q[:, 1], q[:, 2]); an = np.arctan2(q[:, 2], q[:, 1]); fan = np.exp(-((r - .010) / .006) ** 2) * (np.abs(an) < .9) * (q[:, 0] > -.006); hgt -= .00007 * fan * (.5 + .5 * np.cos(an * 14 + f.noise(p, 90, 35))) ** 4
nk = head * (z < 1.56) * (z > 1.44); hgt -= .00009 * nk * np.exp(-(f.noise(p * (.25, .25, 1), 95, 37) / .08) ** 2)
def way(u, v, pts):  # distance to a drawn line
    d = np.full(len(u), 9.); P_ = np.array(pts, float)
    for a, b in zip(P_, P_[1:]): e = b - a; t = np.clip(((u - a[0]) * e[0] + (v - a[1]) * e[1]) / (e @ e), 0, 1); d = np.minimum(d, np.hypot(u - a[0] - t * e[0], v - a[1] - t * e[1]))
    return d
front_ = head * (y < -.10); un = 1 + .18 * np.sign(p[:, 0]) + .3 * f.noise(p, 70, 91)
d = way(ax, z, [(.0195, 1.646), (.0235, 1.635), (.0295, 1.621), (.0340, 1.607)]); fd_ = np.exp(-((z - 1.630) / .020) ** 2); hgt -= front_ * un * fd_ * (.00085 * np.exp(-(d / .0058) ** 2) + .00016 * np.exp(-(d / .0012) ** 2)); col *= (1 - .07 * front_ * fd_ * np.exp(-(d / .0030) ** 2))[:, None]
d = way(ax, z, [(.0220, 1.6640), (.0280, 1.6585), (.0370, 1.6565), (.0460, 1.6600)]); hgt -= front_ * un * (.00030 * np.exp(-(d / .0030) ** 2) + .00010 * np.exp(-(d / .0007) ** 2)); col *= 1 - (front_ * np.exp(-(d / .0050) ** 2))[:, None] * np.array((.07, .12, .08))
hgt -= front_ * .00022 * np.exp(-((ax - .0082 - .15 * (z - 1.690)) / .0011) ** 2) * np.exp(-((z - 1.694) / .008) ** 2) * un
for s_ in (1, -1):  # the hand: sinews over its back, the three lines of the palm
    k = hand & (p[:, 0] * s_ > 0); q = p[k] * (s_, 1, 1); nn = n[k] * (s_, 1, 1); c = bone['hand_l']; mid_ = (bone['index_01_l'] + bone['pinky_01_l']) / 2; dx_ = mid_ - c; Lm = np.linalg.norm(dx_); dx_ /= Lm; ac = bone['index_01_l'] - bone['pinky_01_l']; ac -= dx_ * (ac @ dx_); ac /= np.linalg.norm(ac); bk_ = np.cross(dx_, ac); bk_ *= np.sign(bk_[0]); u, v = (q - c) @ dx_ / Lm, (q - c) @ ac; on_ = smooth(.2, .55, nn @ bk_); un_ = smooth(-.35, -.7, nn @ bk_); h_ = np.zeros(k.sum())
    for i, fg in enumerate(('index', 'middle', 'ring', 'pinky')): m_ = bone[f'{fg}_01_l'] - c; vv = (m_ @ ac) * (.18 + .82 * u); h_ += .00060 * np.exp(-((v - vv) / .0020) ** 2) * on_ * smooth(.30, .55, u) * smooth(1.0, .85, u)
    ln = np.zeros(k.sum())
    for w_, pts in ((1, [(.80, -.038), (.79, -.018), (.85, .006), (.93, .020)]), (.9, [(.73, .036), (.68, .014), (.58, -.010), (.47, -.030)]), (1, [(.73, .036), (.68, .026), (.61, .0165), (.52, .010), (.42, .0055), (.32, .0035), (.22, .0045), (.15, .0075)])): d = way(u * Lm, v, [(a * Lm, b) for a, b in pts]) + .0006 * f.noise(q, 160, 93); w_ = w_ * (.35 + .65 * smooth(.16, .45, u)); ln = np.maximum(ln, w_ * np.exp(-(d / .0008) ** 2)); h_ -= .0006 * w_ * np.exp(-(d / .0035) ** 2) * un_
    h_ -= .00045 * ln * un_; col[k] *= 1 - (ln * un_)[:, None] * np.array((.10, .19, .19)); hgt[k] += h_
hgt -= crease * .00036; col *= (1 - .10 * np.clip(crease, 0, 1))[:, None]; hgt *= 1 - inside_; hgt = hgt * (1 - nail) - .00001 * nail
vein = hand * (n[:, 0] * np.sign(p[:, 0]) > .3) * (z > .80) * (z < .90); vn = np.exp(-(f.noise(p * (1, 1, .16), 85, 41) / .20) ** 2) * vein; hgt += .00026 * vn; col = col * (1 - .10 * vn[:, None] * np.array((1.2, .5, .2)))
ruddy = f.fbm(p, 55, 3, 77); tip = np.zeros(len(p))
for s_ in (1, -1):
    for fg in ('index', 'middle', 'ring', 'pinky', 'thumb'): tip = np.maximum(tip, hand * np.exp(-(np.linalg.norm(p * (s_, 1, 1) - tail[f'{fg}_03_l'], axis=1) / .013) ** 2))
col *= 1 + (hand * (.55 * np.clip(knuck, 0, 1) + .5 * tip + .35 * ruddy))[:, None] * np.array((.03, -.17, -.17))  # hands that work: red knuckles and fingertips, uneven between
# colour of the fine relief, spots, beard, nails, lips
col *= (1 + .065 * n1 + .055 * n2 + .05 * n3)[:, None]; blot = f.fbm(p, 120, 3, 23); col *= 1 + (blot * head)[:, None] * np.array((.015, -.075, -.08)); col *= (1 - (.10 * pore * (.4 + nose) * head + .07 * net * np.where(head, .5, 1)))[:, None]
fa, fb, fn = f.cells(p, 170, 14); fr = .35 * (fn > .80) * smooth(.23, .12, fa + .05 * n3) * np.where(head, both((.03, -.14, 1.64), .05), .35); col *= (1 - .13 * fr[:, None] * np.array((.7, 1, 1.2)))
ma, _, mn = f.cells(p, 38, 15); mole = (mn > .90) * smooth(.045, .028, ma) * head * (1 - sc) * 0;  # moles: each person has their own (crewman.js)
col *= (1 - .55 * mole[:, None]); hgt += mole * .0002
beard = hairline.beard(p) * head; ba, _, bn = f.cells(p, 1250, 51); dots = np.exp(-(ba / .27) ** 2) * (bn > .25); bd = beard * (.75 + .25 * n2); own_beard = 1 - (1 - .19 * bd) * (1 - .52 * beard * dots); hgt += beard * dots * .00004
col = col * (1 - nail[:, None]) + nail[:, None] * np.clip(mean * np.array((1.24, 1.02, .97)), 0, 1)
lipc = np.array((.335, .165, .128)); lk = lipm * (.62 + .2 * n1); col = col * (1 - lk[:, None]) + lipc * (1 + .15 * n2 - .10 * np.abs(f.noise(lw, 900, 21)))[:, None] * lk[:, None]
brow = hairline.brow(p) * head; bk_ = np.clip(brow * (.70 + .25 * f.noise(p * (.5, 1, 1), 900, 97)), 0, .82)[:, None]; own_brow = bk_[:, 0]
# the lid itself and its fold, which only a blink shows: plain thin skin, without the streaks and the dark that the fold gives the photograph
q_ = p * np.where(p[:, :1] < 0, (-1, 1, 1), 1) - E3; r_ = np.linalg.norm(q_, axis=1); a_ = np.degrees(np.arctan2(q_[:, 2], -q_[:, 1])); plate = head * smooth(.0172, .0158, r_) * smooth(9, 17, a_) * smooth(.0125, .0130, r_) * smooth(.019, .016, np.abs(q_[:, 0])); plate = np.maximum(plate, head * smooth(-.25, -.60, N[M][:, 2]) * smooth(.0205, .0190, r_) * smooth(.0125, .0130, r_) * smooth(16, 21, a_) * smooth(.019, .016, np.abs(q_[:, 0]))); pk = (.88 * plate)[:, None]; near_ = head & (np.abs(q_[:, 0]) < .014) & (r_ > .0200) & (r_ < .0250) & (a_ > 20) & (a_ < 60); col = col * (1 - pk) + (col[near_].mean(0) * np.array((.95, .87, .85)) * (1 + .05 * n1 + .04 * n2)[:, None]) * pk; hgt *= 1 - .75 * plate; plate_ = np.zeros(M.shape, np.float32); plate_[M] = plate; AO = 1 - (1 - AO) * (1 - .9 * f.blur(plate_, 3))
# all round the fold the photograph is lilac from its shadow: the hue of the skin above it, and half of its brightness
fk = (head * smooth(.0232, .0205, r_) * smooth(.0122, .0128, r_) * smooth(6, 14, a_) * smooth(74, 58, a_) * smooth(.026, .021, np.abs(q_[:, 0])))[:, None]; skin_ = col[near_].mean(0); lum = np.array((.21, .72, .07)); bright = (col @ lum)[:, None]; col = col * (1 - fk) + fk * skin_ * (.5 + .5 * bright / (skin_ @ lum))
dn_ = np.zeros(M.shape, np.float32); dn_[M] = head * smooth(-.50, -.80, N[M][:, 2]) * smooth(.0200, .0185, r_) * smooth(.0135, .0145, r_) * smooth(14, 22, a_) * smooth(70, 56, a_) * smooth(.024, .018, np.abs(q_[:, 0])); AO = AO * (1 - .60 * np.clip(f.blur(dn_, 2), 0, 1))  # what faces down in the fold lies in shadow
lid = both((.0348, -.141, 1.6727), .0145); col = col * (1 - .10 * lid[:, None] * np.array((.9, .95, .85)))
ear = (np.where(M)[1] / S * 2 % 1 > .79) & (np.where(M)[0] > S / 2)
# the hair's shadowed ground: dark at the root, thinner to the edge and down the sides
fd = hairline.fade(p); hs = hairline.scalp(p, .0065 + .009 * (1 - fd), -.001 - .004 * (1 - fd)) * head * ~hairline.on_ear(p, ear); strand = .5 + .5 * f.noise(np.stack([p[:, 0], p[:, 1] * .35, p[:, 2] * .35], 1), 1500, 81); thick = .92 + .04 * smooth(1.66, 1.75, z); sa, sb, _s = f.cells(p * (1, 1, .55), 1250, 83); dots = np.exp(-(sa / .34) ** 2); hk = np.clip(hs * ((thick * (.82 + .3 * strand)) * fd + (1 - fd) * ((.58 + .32 * fd ** .6) + (.62 - .4 * fd) * (dots - .3))), 0, .95)[:, None]; own_scalp = hk[:, 0]; lower = smooth(-.026, .0, hairline.above(p)[0]) * smooth(1.690, 1.715, z) * head * ~hairline.on_ear(p, ear); own_scalp = np.where(brow > .05, 0, np.maximum(.30 * lower * (.85 + .3 * strand), .30 + .70 * own_scalp * (own_scalp > .01) - .30 * (own_scalp <= .01)))  # up to 0.3: skin just below the line, which women's hair covers too
cheek_ = both((.050, -.126, 1.640), .030); rough = .60 + .05 * n2 + .06 * n3 - .12 * nose - .07 * g3((0, -.145, 1.725), .035) + .05 * cheek_ + .05 * neck * head + .06 * net - .15 * lipm - .27 * nail + .05 * hand + .06 * sc; rough = np.clip(rough, .25, .8); rough = rough * (1 - hole) + .95 * hole; rough = rough * (1 - inside_) + (.42 + .5 * deep_) * inside_
# --- creases of about 55 years: brow, between the brows, round the eyes, from nose to mouth, beside the mouth, neck. 0 to 1, how deep
old = np.zeros(len(p)); add = lambda d, w, k: np.maximum(old, k * np.exp(-(d / w) ** 2))
for zz, k in ((1.706, .8), (1.7165, 1), (1.7275, .95), (1.739, .7)): old = add(wz - zz, .0012, k * fore * (.55 + .45 * f.noise(p, 40, 35)))
old = add(ax - .0085 - .15 * (z - 1.690), .0010, front_ * np.exp(-((z - 1.694) / .010) ** 2))
for s_ in (1, -1): q = p * (s_, 1, 1) - (.049, -.116, 1.671); r = np.hypot(q[:, 1], q[:, 2]); an = np.arctan2(q[:, 2], q[:, 1]); old = np.maximum(old, .9 * np.exp(-((r - .013) / .008) ** 2) * (np.abs(an) < 1.0) * (q[:, 0] > -.006) * (.5 + .5 * np.cos(an * 15 + f.noise(p, 90, 35))) ** 5)
old = add(way(ax, z, [(.0195, 1.646), (.0235, 1.635), (.0295, 1.621), (.0350, 1.606), (.0365, 1.594)]), .0014, 1. * front_)
old = add(way(ax, z, [(.0335, 1.594), (.0345, 1.584), (.0330, 1.574)]), .0012, .7 * front_); old = add(way(ax, z, [(.0215, 1.6590), (.0280, 1.6530), (.0370, 1.6505), (.0450, 1.6540)]), .0013, .8 * front_); old = add(way(ax, z, [(.0225, 1.6620), (.0290, 1.6575), (.0370, 1.6555)]), .0010, .5 * front_)
old = np.maximum(old, .8 * nk * np.exp(-(f.noise(p * (.25, .25, 1), 60, 38) / .06) ** 2)); old = np.clip(old * (.8 + .4 * n1), 0, 1) * (1 - inside_)
# --- pictures
def pic(v): a = np.zeros(M.shape + v.shape[1:], np.float32); a[M] = v; return a
T = f.slope(P, N, pic(hgt), M); w_ = f.blur(plate_, 3)[..., None]; T = T * (1 - w_) + LN * w_; T /= np.maximum(np.linalg.norm(T, axis=-1, keepdims=True), 1e-9); du = np.roll(P, -1, 1) - np.roll(P, 1, 1); dv = np.roll(P, -1, 0) - np.roll(P, 1, 0); hand_ = np.where((np.cross(du, dv) * N).sum(-1) < 0, -1, 1).astype(np.float32); inn = M.copy()
for a_ in (0, 1):
    for d_ in (1, -1): inn &= np.roll(M, d_, a_)
hand_ = f.spread(hand_[..., None], inn, 3)[..., 0]; ts = f.tangent(T, LN, LT, hand_); ts[~M] = (0, 0, 1)
srgb = lambda c: np.where(c < .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055)
thin = (1 - hole) * (1 - inside_) * np.clip(both((.103, -.012, 1.66), .026) * 1.3 + .2 * g3((0, -.17, 1.63), .013) + .55 * (hand * (z < .80)), 0, 1)  # where light shines through: ears, wings of the nose, fingers
f.write(TEX + '/skin-color.png', f.spread(srgb(pic(np.clip(col, 0, 1))), M)); f.write(TEX + '/skin-own.png', f.spread(np.dstack([pic(np.maximum(own_scalp, own_brow).astype(np.float32)), pic(own_beard.astype(np.float32)), pic(old.astype(np.float32))]), M)); f.write(TEX + '/skin-normal.png', f.spread(ts * .5 + .5, M)); f.write(TEX + '/skin-arm.png', f.spread(np.dstack([np.where(M, AO, 1), pic(rough), pic(thin)]), M))
bpy.data.objects.remove(hi); lo.vertex_groups.remove(lo.vertex_groups['bag']); import lids; lids.weigh(lo, rig); x = lo.modifiers.new('skeleton', 'ARMATURE'); x.object = rig; lo.parent = rig; save('skin'); print('skin', len(lo.data.polygons), 'quads')
