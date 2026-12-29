# paint.py <cloth|gear> [size]: lays all pieces of one group into one picture and paints them. -> painted_<group>.blend, textures/<group>-color|normal|arm.png
# normal: r g = the normal, b = kind of fine weave (tiled in the game, see weave.py). arm: occlusion, roughness, share of the team's colour.
from common import *
import fields as f, solid as s, bmesh, vestlines as vl
GROUP = args()[0]; S = int(args()[1]) if len(args()) > 1 else 2048; TEX = WORK + '/textures'; ID = {n: i for i, n in enumerate(s.PAINT_ORDER)}
KIND = dict(none=0, knit=.2, twill=.4, web=.6, grain=.8, metal=1.)
empty(); rig = None; SETS = []  # light mesh, fine mesh, density
def bring(file, names):
    global rig; d = take(file); r = next(q for q in d.values() if q.type == 'ARMATURE')
    if rig is None: rig = r
    out = [d[n] for n in names]
    for q in d.values():
        if q not in out and q is not rig: bpy.data.objects.remove(q)
    return out
def isles(b):  # open shells: each piece of the helmet looks away from the head
    b.faces.ensure_lookup_table(); seen = set(); C = Vector((0, -.022, 1.705)); lay = b.faces.layers.int.get('paint')
    for f0 in b.faces:
        if f0.index in seen or f0[lay] not in (ID['shell'], ID['liner']): continue
        L = [f0]; seen.add(f0.index)
        for q in L:
            for e in q.edges:
                for r in e.link_faces:
                    if r.index not in seen: seen.add(r.index); L.append(r)
        if sum((q.calc_center_median() - C).dot(q.normal) * q.calc_area() for q in L) < 0: bmesh.ops.reverse_faces(b, faces=L)
def paintid(o, n): a = o.data.attributes.new('paint', 'INT', 'FACE'); a.data.foreach_set('value', [ID[n]] * len(o.data.polygons)); return o
def scaleuv(o, k): u = o.data.uv_layers[0]; a = np.empty(len(o.data.loops) * 2); u.data.foreach_get('uv', a); u.data.foreach_set('uv', a * k); return o
def glue(name, objs):
    for o in objs: active(o); o.modifiers.clear(); o.parent = None
    for q in objs: q.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    objs[0].name = objs[0].data.name = name; return objs[0]
TILE = .45  # metres across one tile of the body's own layout
if GROUP == 'cloth':
    j, jh, c1, c2, c3 = bring('uniform_jersey', ['jersey', 'jersey_hi', 'jersey_collar', 'jersey_cuff_l', 'jersey_cuff_r']); [scaleuv(q, TILE) for q in (j, jh)]
    from cloth import weigh
    AG = {g.index: j.vertex_groups for g in j.vertex_groups if g.name.startswith(('upperarm', 'lowerarm'))}; tg = {n: j.vertex_groups.get(n) or j.vertex_groups.new(name=n) for n in ('spine_02', 'spine_03')}
    for q in j.data.vertices:  # the flanks stay with the chest when an arm goes up, as they do under the vest
        x, z = abs(q.co.x), q.co.z; k = float(smooth(1.31, 1.17, z) * smooth(.24, .18, x)); a = [(g.group, g.weight) for g in q.groups if g.group in AG]
        if k and a:
            for g, w in a: j.vertex_groups[g].add([q.index], w * (1 - k), 'REPLACE')
            lo_ = float(smooth(1.30, 1.20, z)); w = k * sum(b for _, b in a); tg['spine_02'].add([q.index], w * lo_, 'ADD'); tg['spine_03'].add([q.index], w * (1 - lo_), 'ADD')
    # and the change from arm to chest is spread over a hand's width, or the cloth would tear open in the armpit
    from cloth import relax
    n_ = len(j.data.vertices); Wt = np.zeros((n_, len(j.vertex_groups))); [Wt.__setitem__((q.index, g.group), g.weight) for q in j.data.vertices for g in q.groups]; Pj = verts(j, False); near = np.exp(-((np.abs(Pj[:, 0]) - .215) / .075) ** 2 - ((Pj[:, 2] - 1.28) / .095) ** 2); Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-6); Wt = relax(Wt, edges(j), 80, .5, np.clip(near * 1.6, 0, 1))
    for q in np.where(near > .02)[0]:
        for g, w in enumerate(Wt[q]): j.vertex_groups[g].add([int(q)], float(w), 'REPLACE') if w > .004 else j.vertex_groups[g].remove([int(q)])
    for q in (c1, c2, c3): weigh(q, j, 5)
    SETS.append((glue('jersey', [paintid(j, 'jersey')] + [paintid(q, 'rib') for q in (c1, c2, c3)]), jh, 1))
    t, th, tb = bring('uniform_trousers', ['trousers', 'trousers_hi', 'trousers_band']); top_ = np.percentile(verts(tb, False)[:, 2], 97); tp, = bring('gear', ['trousers_pockets']); [scaleuv(q, TILE) for q in (t, th)]; weigh(tb, t, 5); SETS.append((glue('trousers', [paintid(t, 'trousers'), paintid(tb, 'trousers'), tp]), th, .86))
    q, qh, qc = bring('uniform_shirt', ['shirt', 'shirt_hi', 'shirt_collar'])
    for x in (q, qh):  # its hem goes in behind the waistband
        w = verts(x, False); m = (w[:, 2] < top_ + .02) & (np.abs(w[:, 0]) < .22); k = smooth(top_ + .010, top_ - .006, w[:, 2]) * m; c = np.array((0, w[m, 1].mean())); d = w[:, :2] - c; d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-6); w[:, :2] -= d * (.016 * k)[:, None]; put(x, w)
    [scaleuv(x, TILE) for x in (q, qh)]; weigh(qc, q, 5); SETS.append((glue('shirt', [paintid(q, 'shirt'), paintid(qc, 'rib')]), qh, .55))
else:
    v, vh, b, r, bo, g, gh = bring('gear', ['vest', 'vest_hi', 'belt', 'radio', 'boots', 'gloves', 'gloves_hi'])
    # the vest and the gloves carry the body's layout on their first faces, metres on the sewn-on pieces
    for o, h in ((v, vh), (g, gh)):
        a = np.empty(len(o.data.polygons), int); o.data.attributes['paint'].data.foreach_get('value', a); m = a == ID['vest' if o is v else 'glove']; first = len(m) if m.all() else int(np.argmin(m)); u = o.data.uv_layers[0]; w = np.empty(len(o.data.loops) * 2); u.data.foreach_get('uv', w); k = o.data.polygons[first].loop_start * 2 if first < len(m) else len(w); w[:k] *= TILE; u.data.foreach_set('uv', w); scaleuv(h, TILE); o['first'] = first
    tl, = bring('gear', ['tool']); he, gu, gd = bring('headgear', ['helmet', 'goggles_up', 'goggles_down'])
    for o in (he, gu, gd, b, r, bo, tl): q = bmesh.new(); q.from_mesh(o.data); bmesh.ops.recalc_face_normals(q, faces=q.faces); isles(q) if o is he else None; q.to_mesh(o.data); q.free()  # all faces look outwards
    SETS = [(v, vh, 1.), (he, None, 1.25), (gu, None, 1.25), (b, None, .9), (r, None, 1.1), (bo, None, 1.), (g, gh, 1.05), (tl, None, .8)]
if GROUP == 'cloth':  # the leg of the trousers goes with the shin down to its hem, not with the foot
    for q in t.data.vertices:
        k = float(smooth(.10, .15, q.co.z)) * (q.co.z < .4)
        for g, w in [(g.group, g.weight) for g in q.groups if k and t.vertex_groups[g.group].name.startswith(('foot', 'ball'))]: nm = 'calf' + t.vertex_groups[g].name[-2:]; t.vertex_groups[g].add([q.index], w * (1 - k), 'REPLACE'); t.vertex_groups[nm].add([q.index], w * k, 'ADD')
def still(o):  # what sits round the waist stays with the hips when a knee goes up, or the band would gape
    T_ = [g.index for g in o.vertex_groups if g.name.startswith('thigh')]; p_ = o.vertex_groups.get('pelvis') or o.vertex_groups.new(name='pelvis')
    for v in o.data.vertices:
        k = float(smooth(.90, 1.0, v.co.z)); a = [(g.group, g.weight) for g in v.groups if g.group in T_]
        if k and a: [o.vertex_groups[g].add([v.index], w * (1 - k), 'REPLACE') for g, w in a]; p_.add([v.index], k * sum(w for _, w in a), 'ADD')
for q in [a for a, _, _ in SETS]:
    if q.name.split('.')[0] in ('jersey', 'trousers', 'shirt', 'belt', 'vest'): still(q)
# --- layout
los = [a for a, _, _ in SETS]
for a, _, k in SETS:
    a.data.uv_layers.new(name='A', do_init=True); u = a.data.uv_layers['A']; w = np.empty(len(a.data.loops) * 2); a.data.uv_layers[0].data.foreach_get('uv', w); u.data.foreach_set('uv', w * k); a.data.uv_layers.active = u
    if a.name.startswith('vest'): t_ = np.empty(len(a.data.polygons), int); a.data.attributes['paint'].data.foreach_get('value', t_); t_ = np.repeat(t_, [q.loop_total for q in a.data.polygons]) == ID['label']; w = w.reshape(-1, 2) * k; w[t_] *= 3.4; u.data.foreach_set('uv', w.ravel())  # letters want finer paint
for q in bpy.context.selected_objects: q.select_set(False)
for a in los: a.select_set(True)
bpy.context.view_layer.objects.active = los[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0022, shape_method='CONCAVE' if GROUP == 'cloth' else 'CONVEX'); bpy.ops.object.mode_set(mode='OBJECT')
def uvs(o, n): w = np.empty(len(o.data.loops) * 2); o.data.uv_layers[n].data.foreach_get('uv', w); return w.reshape(-1, 2)
def move(lo, hi):  # the fine mesh follows its coarse faces: each face's own turn, scale and shift
    P = lo.data.polygons; M, A = uvs(lo, 'UVMap' if 'UVMap' in lo.data.uv_layers else 0), uvs(lo, 'A'); nh = len(hi.data.polygons); hu = uvs(hi, 0); kids = []; i = 0; tot = 0
    while tot < nh: k = P[i].loop_total * 4; kids += [i] * k; tot += k; i += 1
    assert tot == nh, (tot, nh); T = {}; out = np.empty_like(hu); sh = np.array([p.loop_start for p in hi.data.polygons])
    for q in range(i):
        l = list(P[q].loop_indices); m, a = M[l], A[l]; c = lambda z: z[:, 0] + 1j * z[:, 1]; x, y = c(m), c(a); xm, ym = x.mean(), y.mean(); k = (np.conj(x - xm) @ (y - ym)) / (np.conj(x - xm) @ (x - xm)); T[q] = (k, ym - k * xm)
    k = np.array([T[q][0] for q in kids]); b = np.array([T[q][1] for q in kids]); z = (hu[:, 0] + 1j * hu[:, 1]); z = z * np.repeat(k, 4) + np.repeat(b, 4); hi.data.uv_layers.new(name='A'); hi.data.uv_layers['A'].data.foreach_set('uv', np.stack([z.real, z.imag], 1).ravel())
for a, h, _ in SETS:
    if h: move(a, h)
dens = np.median([abs(np.linalg.norm(uvs(a, 'A')[1] - uvs(a, 'A')[0]) / max(np.linalg.norm(uvs(a, 0)[1] - uvs(a, 0)[0]), 1e-9)) for a in los]) * S / 1000; print('texels per mm about', round(float(dens), 2))
# --- fields under the texels
Z = lambda c: np.zeros((S, S, c), np.float32); Pp, Nn, Ln, Lt, Mm = Z(3), Z(3), Z(3), Z(3), Z(3); Idd = np.full((S, S), -1, int); Ob = np.full((S, S), -1, int); AO = np.ones((S, S), np.float32); every = [q for a, h, _ in SETS for q in (a, h) if q]
for q in bpy.data.objects: q.hide_render = True
for i, (a, h, _) in enumerate(SETS):
    a.hide_render = False; ps = f.bake(a, S, 'pos', uv='A'); m = ps[..., 3] > .5; Pp[m] = ps[m][:, :3]; Nn[m] = Ln[m] = f.bake(a, S, 'nor', uv='A')[m][:, :3]; Lt[m] = f.bake(a, S, 'tan', uv='A')[m][:, :3]; Mm[m] = f.bake(a, S, 'uv:' + a.data.uv_layers[0].name, uv='A')[m][:, :3]; Idd[m] = np.rint(f.bake(a, S, 'at:paint', uv='A')[m][:, 0]).astype(int); Ob[m] = i
    ao = f.bake(a, 1024, 'AO', uv='A', margin=4, samples=16, dist=.05)[..., 0]; ao = np.repeat(np.repeat(ao, S // 1024, 0), S // 1024, 1); AO[m] = ao[m]; a.hide_render = True
    if h:
        h.hide_render = False; q = f.bake(h, S, 'pos', uv='A'); k = (q[..., 3] > .5) & m; Pp[k] = q[k][:, :3]; Nn[k] = f.bake(h, S, 'nor', uv='A')[k][:, :3]; h.hide_render = True
M = Idd >= 0; print('covered', round(float(M.mean()), 3)); AO = f.blur(AO, 1); idx = Idd[M]; ob = Ob[M]; p = Pp[M].astype(np.float64); n = Nn[M]; m = Mm[M][:, :2].astype(np.float64); ao = AO[M]
# how far from the edge of its piece, in mm; and where the surface is raised or hollow
dist = np.zeros((S, S), np.float32); e = M.copy(); 
for _ in range(26): 
    dist += e; e = e & np.roll(e, 1, 0) & np.roll(e, -1, 0) & np.roll(e, 1, 1) & np.roll(e, -1, 1)
d_mm = dist[M] / dens
same = lambda a: a
def curvature(r):
    a = np.where(M[..., None], Nn, 0); w = f.blur(M.astype(np.float32), r); b = f.blur(a, r) / np.maximum(w, .05)[..., None]; # low-passed normal against position gives convexity
    pm = f.blur(np.where(M[..., None], Pp, 0), r) / np.maximum(w, .05)[..., None]; return ((Pp - pm) * Nn).sum(-1)[M] * 1000
cv = np.clip(curvature(4), -3, 3)
N1, N2, N3 = f.fbm(p, 9, 3, 1), f.fbm(p, 42, 4, 4), f.fbm(p, 330, 3, 8); N4 = f.fbm(p, 170, 3, 19); gx = lambda a: p[:, 0] if a == 0 else p[:, a]
col = np.full((len(p), 3), .5, np.float32); hgt = np.zeros(len(p), np.float32); rough = np.full(len(p), .8, np.float32); tint = np.zeros(len(p), np.float32); kind = np.zeros(len(p), np.float32); is_ = lambda *a: np.isin(idx, [ID[q] for q in a]); ax = np.abs(p[:, 0]); L = lambda *c: np.array(c, np.float32)
def put_(k, c, r, t=0, kd='none', mod=None): col[k] = L(*c) if mod is None else L(*c) * mod[k][:, None]; rough[k] = r; tint[k] = t; kind[k] = KIND[kd]
var = 1 + .06 * N1 + .07 * N2 + .05 * N3
wear = np.clip(.5 + cv * .8, 0, 1)
def seam(k, off=2.2, amp=.0004, pitch=.0032, deep=.0005):  # a sewn edge: a groove, then a row of stitches beside it
    q = k & (d_mm < 9); hgt[q] -= deep * np.exp(-(d_mm[q] / 1.1) ** 2); st = np.exp(-((d_mm[q] - off) / .55) ** 2); along = (p[q] @ np.array((.36, .48, .80))) / pitch; dash = smooth(-.5, .1, np.sin(along * 2 * np.pi)); hgt[q] += st * (dash * amp - amp * .8); hgt[q] += -.00025 * np.exp(-((d_mm[q] - off) / 1.6) ** 2); col[q] *= (1 + .10 * st * dash - .16 * np.exp(-(d_mm[q] / 1.0) ** 2))[:, None]
def grime(k, amount, tone=(.35, .33, .30)):  # hands, oil and deck dirt, where it gathers
    a = np.clip(amount * (.62 + .28 * N2 + .40 * N1 + .45 * N4), 0, .85)[k]; col[k] = col[k] * (1 - a[:, None]) + col[k] * L(*tone) * a[:, None]; tint[k] *= 1 - .25 * a; rough[k] = rough[k] * (1 - .25 * a)
if GROUP == 'cloth':
    k = is_('jersey'); put_(k, (.5, .5, .5), .86, 1, 'knit', var * (1 + .16 * (wear - .5)) * (1 + .05 * f.noise(p * (1, 1, .1), 900, 3))); seamy = k & ~((ax < .02) & (ax < .2)); seam(seamy, 2.4); k2 = k & (ax > .25); el = np.exp(-(((np.abs(p) * (1, 1, 1) - (.33, 0, 1.13)) / (.09, .2, .09)) ** 2).sum(1)); grime(k, .10 + .22 * smooth(1.10, 1.0, p[:, 2]) * (ax > .25) + .12 * el); hgt[k] += (.00022 * N2 + .00008 * N3)[k]
    k = is_('rib'); r_ = np.abs(np.sin(m[:, 0] * np.pi / .0030)); put_(k, (.47, .47, .47), .88, 1, 'knit', var * (.72 + .36 * r_)); hgt[k] += (.0007 * r_)[k]; grime(k & (p[:, 2] < 1.2), np.full(len(p), .30)); e = k & (d_mm < 1.2); 
    sh_ = ob == 2; tint[sh_] = 0; q = is_('shirt') | (sh_ & is_('rib')); put_(is_('shirt'), (.60, .60, .585), .88, 0, 'knit', var); col[sh_ & is_('rib')] *= 1.18; seam(is_('shirt') & (ax > .02), 2.4)
    k = is_('trousers'); put_(k, (.030, .034, .050), .84, 0, 'twill', var * (1 + .30 * np.clip(cv, -.6, 1.0)) * (1 + .22 * np.exp(-(((np.abs(p) - (.145, .06, .50)) / (.10, .12, .10)) ** 2).sum(1)))); seam(k, 2.0, .00045); seam(k, 7.0, .00035, deep=0); low = smooth(.48, .17, p[:, 2]); FD = f.fbm(p, 150, 4, 61); dust = np.clip(low * (.20 + .10 * N2 + .12 * FD) + .10 * np.exp(-(((np.abs(p) - (.145, .07, .50)) / (.07, .08, .08)) ** 2).sum(1)) * (.7 + .5 * N2 + .5 * FD), 0, .5); col[k] = (col * (1 - dust[:, None]) + L(.115, .105, .092) * dust[:, None])[k]; hgt[k] += (.00016 * N2 + .00006 * N3)[k]
    # the fly: a doubled edge to the left of the middle, turning in at the bottom, sewn twice
    fr = k & (p[:, 1] < 0) & (ax < .08); fx = np.interp(p[:, 2], [.885, .892, .902, .915, 1.03], [.000, .022, .031, .035, .036])
    for o_ in (0, .0055): e = fr & (p[:, 2] > .884) & (np.abs(p[:, 0] - fx + o_) < .0007); hgt[e] -= .0004; col[e] *= (.75 + .7 * (np.sin(p[e, 2] / .0030 * 2 * np.pi) > 0))[:, None]
    e = np.exp(-(p[:, 0] / .0011) ** 2) * fr * (p[:, 2] > .86); hgt -= .0010 * e; col *= (1 - .35 * e)[:, None]; e = np.exp(-(np.abs(p[:, 0] - .0045) / .0007) ** 2) * fr * (p[:, 2] > .86) * (p[:, 2] < 1.0); hgt -= .0003 * e
    e = k & (np.abs(p[:, 2] - .1745) < .0006); hgt[e] -= .0003; col[e] *= .8
else:
    def text(t, x, y):  # x y 0..1 over the label; Blender's own letters, made bolder
        c_ = bpy.data.curves.new('t', 'FONT'); c_.body = t; c_.offset = .035; o_ = link(bpy.data.objects.new('t', c_)); bpy.context.view_layer.update(); me = o_.to_mesh(); v_ = np.array([q.co[:2] for q in me.vertices]); me.calc_loop_triangles(); tr = np.array([q.vertices for q in me.loop_triangles]); a0, a1 = v_.min(0), v_.max(0); v_ = (v_ - a0) / (a1 - a0) * (799, 199); G = np.zeros((200, 800), bool)
        for q in v_[tr]:
            lo_x, lo_y = np.floor(q.min(0)).astype(int); hi_x, hi_y = np.ceil(q.max(0)).astype(int); yy, xx = np.mgrid[lo_y:hi_y + 1, lo_x:hi_x + 1]; e = [(q[(i + 1) % 3][0] - q[i][0]) * (yy - q[i][1]) - (q[(i + 1) % 3][1] - q[i][1]) * (xx - q[i][0]) for i in range(3)]; k_ = np.all([z >= -1e-6 for z in e], 0) | np.all([z <= 1e-6 for z in e], 0); G[np.clip(yy, 0, 199)[k_], np.clip(xx, 0, 799)[k_]] = True
        bpy.data.objects.remove(o_); ok = (x >= 0) & (x < 1) & (y >= 0) & (y < 1); s_ = f.blur(G.astype(np.float32), 1); return np.where(ok, s_[np.clip(y * 200, 0, 199).astype(int), np.clip(x * 800, 0, 799).astype(int)], 0)
    k = is_('vest'); fade = 1 + .16 * smooth(1.30, 1.48, p[:, 2]); put_(k, (.5, .5, .5), .82, 1, 'twill', var * fade * (1 + .12 * (wear - .5))); shell_ = k & (m[:, 0] < 9) & (ob == 0) & (np.abs(p[:, 0]) >= 0); sewn = np.zeros(len(p), bool); first_ = SETS[0][0]['first']
    # panels: a seam is a groove with a row of stitches on either side; the outline is bound with tape
    big = shell_ & (d_mm > -1); sm_, ed_ = vl.seams(p) * 1000, vl.edge(p) * 1000; onbody = big & (np.abs(cv) < 9); dash = smooth(-.45, .15, np.sin((p @ np.array((.55, .35, .76))) / .0034 * 2 * np.pi)); g_ = np.exp(-(sm_ / .7) ** 2) * onbody; st = np.exp(-(np.abs(sm_ - 2.8) / .5) ** 2) * onbody; tape = onbody * smooth(12.6, 11.8, ed_); te = np.exp(-(np.abs(ed_ - 12.6) / .6) ** 2) * onbody; ts_ = np.exp(-(np.abs(ed_ - 10.6) / .5) ** 2) * onbody
    hgt += -.0007 * g_ - .0006 * te + .0003 * tape + (st + ts_) * (.00045 * dash - .00030); col *= (1 - .30 * g_ - .25 * te - .13 * tape + .14 * (st + ts_) * dash)[:, None]
    hand_ = np.exp(-(((np.abs(p) - (.08, .15, 1.15)) / (.09, .12, .09)) ** 2).sum(1)); grime(k, .16 + .30 * hand_ + .22 * smooth(1.16, 1.06, p[:, 2]) + .20 * smooth(.35, .0, ao), (.30, .27, .24)); hgt[k] += (.0002 * N2 + .00006 * N3)[k]
    k = is_('label'); back = p[:, 1] > 0; lo_, hi_ = (lambda q, a: np.percentile(a[q], .5)), (lambda q, a: np.percentile(a[q], 99.5)); put_(k, (.5, .5, .5), .8, 1, 'twill', var)
    for q, t, mx, my in ((k & back, 'MAINT', .05, .12), (k & ~back, 'LINE 4', .06, .16)):
        if q.any(): x = (m[q, 0] - lo_(q, m[:, 0])) / (hi_(q, m[:, 0]) - lo_(q, m[:, 0])); y = (m[q, 1] - lo_(q, m[:, 1])) / (hi_(q, m[:, 1]) - lo_(q, m[:, 1])); j = N3[q] * .0022; g = text(t, (x - mx) / (1 - 2 * mx) + j, (y - my) / (1 - 2 * my) + j) * np.clip(1.15 + .9 * N2[q] + .5 * N3[q] * .6, .25, 1); col[q] = col[q] * (1 - g[:, None]) + L(.60, .60, .57) * g[:, None]; tint[q] = 1 - .97 * g; print('label', t, q.sum())
    k = is_('reflective'); hx = f.cells(np.c_[m, 0 * m[:, :1]], 520, 3)[1]; gr = np.minimum(np.abs((m[:, 0] / .0065) % 1 - .5), np.abs((m[:, 1] / .0065) % 1 - .5)); wn = np.clip(f.fbm(p * (1, 1, .6), 70, 3, 88), 0, 1); put_(k, (.50, .50, .485), .46, 0, 'none', 1 + .10 * N2 + .08 * (hx - .8) - .14 * smooth(.05, .02, gr) - .22 * wn); grime(k, .34 + .40 * smooth(5, .5, d_mm) + .25 * wn, (.20, .19, .17)); rough[k] += (.12 * N2)[k]; hgt[k] += (.00016 * N2 - .0004 * wn)[k]; seam(k & (ob == 0), 3.0, .0005)
    k = is_('webbing'); w = np.abs(np.sin(m[:, 1] * np.pi / .0021)); put_(k, (.060, .060, .046), .82, 0, 'web', var * (1 + .5 * np.clip(cv, -.5, 1)) * (.85 + .2 * w)); hgt[k] += (.0002 * w)[k]; seam(k, 2.4, .0004); blk = k & (ob == 3) & (np.abs(m[:, 0]) >= 0); grime(k, np.full(len(p), .16))
    k = is_('zip'); xz = p[:, 0] * 1000; t_ = np.abs(xz) < 3.6; tooth = smooth(-.2, .3, np.sin(p[:, 2] / .0030 * 2 * np.pi + np.where(xz > 0, np.pi, 0))); put_(k, (.028, .036, .028), .75, 0, 'web', var); q = k & t_; col[q] = (L(.09, .085, .07)[None] * (.45 + .75 * tooth[:, None]))[q]; rough[q] = .38; hgt[q] += (.0009 * tooth + .0006)[q]; kind[q] = 0; q = k & (np.abs(np.abs(xz) - 9.5) < .5); hgt[q] -= .0003
    k = is_('shell'); up = p[:, 2]; scr = np.zeros(len(p)); 
    for i in range(5): v = f.noise(p * np.roll((1., .16, .4), i), 130 + 40 * i, 60 + i); scr = np.maximum(scr, np.exp(-(v / .012) ** 2) * (f.noise(p, 34, 70 + i) > .30))
    chips = smooth(.77, .80, f.fbm(p, 620, 3, 77) * .55 + .80 * smooth(2.6, .2, d_mm) * (.75 + N2) + .42 * smooth(.35, .62, N1 + .5 * N2) - .08); put_(k, (.5, .5, .5), .66, 1, 'none', 1 + .14 * N1 + .10 * N2); hgt[k] += (.00007 * f.fbm(p, 420, 2, 21) + .00012 * N2 - .00006 * scr - .00010 * chips)[k]; col[k] = (col * (1 + .45 * scr[:, None]))[k]; q = np.clip(chips, 0, 1)[:, None]; col[k] = (col * (1 - q) + L(.42, .42, .38) * q)[k]; tint[k] = (1 - .85 * q[:, 0] - .25 * scr)[k]; rough[k] += (.12 * scr + .15 * chips + .06 * N2)[k]; grime(k, .16 + .30 * smooth(.6, .1, ao))
    k = is_('liner'); put_(k, (.165, .125, .070), .92, 0, 'twill', var * (1 + .35 * np.clip(cv, -.6, 1))); hgt[k] += (.0004 * N2 + .0001 * N3)[k]; u_ = np.arctan2(p[:, 0], -(p[:, 1] + .022)); qs = np.abs(np.sin(u_ * 9)); hgt[k] -= (.0007 * np.exp(-(qs / .07) ** 2))[k]; col[k] = (col * (1 - .25 * np.exp(-(qs / .06) ** 2))[:, None])[k]; seam(k, 3.0, .0005); grime(k, .22 + .35 * smooth(1.77, 1.73, p[:, 2]) * (p[:, 1] < -.09), (.45, .38, .32))
    k = is_('cup'); put_(k, (.56, .455, .255), .36, 0, 'none', 1 + .05 * N1 + .05 * N2); sc = np.zeros(len(p))
    for i in range(5): v = f.noise(p * np.roll((.4, 1., .2), i), 150 + 30 * i, 80 + i); sc = np.maximum(sc, np.exp(-(v / .010) ** 2) * (f.noise(p, 45, 90 + i) > .32))
    col[k] = (col * (1 - .40 * sc[:, None]))[k]; hgt[k] -= (.00007 * sc)[k]; rough[k] += (.18 * sc + .08 * N2)[k]; grime(k, .16 + .5 * smooth(.7, .15, ao), (.40, .33, .25))
    k = is_('rubber'); put_(k, (.018, .018, .019), .62, 0, 'none', 1 + .25 * N2 + .5 * np.clip(cv, 0, 1)); grime(k, np.full(len(p), .1), (2.6, 2.4, 2.1)); hgt[k] += (.00008 * N3)[k]
    k = is_('foam'); c1, c2, _ = f.cells(p, 800, 5); put_(k, (.012, .012, .012), .96, 0, 'none', .6 + .9 * c1); hgt[k] += (.0006 * c1)[k]
    k = is_('metal'); put_(k, (.36, .35, .335), .46, 0, 'metal', 1 + .10 * N2); grime(k, .15 + .5 * smooth(.7, .2, ao), (.35, .30, .24)); rough[k] += (.10 * N2)[k]
    k = is_('darkmetal'); put_(k, (.050, .048, .045), .44, 0, 'metal', 1 + .2 * N2 + 1.6 * np.clip(cv, 0, 1)); grime(k, np.full(len(p), .12), (1.6, 1.4, 1.1))
    k = is_('steel'); tx = m[:, 0]; oil = np.clip(.45 + .8 * N2 + .5 * N1, 0, 1); jaw_ = smooth(.112, .122, np.abs(tx)); sc = np.zeros(len(p))  # a used spanner: grey steel, darker where oil sits, bright where it meets the nut
    for i in range(4): v = f.noise(p * np.roll((1., .2, .5), i), 160 + 40 * i, 40 + i); sc = np.maximum(sc, np.exp(-(v / .012) ** 2) * (f.noise(p, 60, 50 + i) > .1))
    put_(k, (.255, .250, .240), .40, 0, 'metal', 1 + .12 * N2 + .5 * np.clip(cv, 0, 1) + .35 * sc); col[k] = (col * (1 - .62 * (oil * (1 - .7 * jaw_))[:, None] * np.array((.96, 1.0, 1.06))))[k]; rough[k] += (.16 * oil - .10 * jaw_ + .10 * sc)[k]; hgt[k] += (.00005 * N3 - .00005 * sc)[k]
    k = is_('lens'); put_(k, (.010, .011, .013), .07, 0); rough[k] += (.10 * np.clip(N2, 0, 1) + .08 * (np.exp(-(f.noise(p * (1, .3, 1), 200, 31) / .012) ** 2)))[k]
    k = is_('elastic'); w = np.abs(np.sin(m[:, 1] * np.pi / .0016)); put_(k, (.030, .030, .032), .88, 0, 'web', var * (.8 + .3 * w)); hgt[k] += (.00022 * w)[k]; grime(k, np.full(len(p), .20), (2.4, 2.1, 1.8))
    # work gloves: olive cloth over the back of the hand, leather palm and finger tips, sewn together along the sides of the fingers
    k = is_('glove'); q = (p * np.where(p[:, :1] < 0, (-1, 1, 1), 1))[k]; Bn = {b.name: (np.array(b.head_local), np.array(b.tail_local)) for b in rig.data.bones}; c0 = Bn['hand_l'][0]; bk = np.cross(Bn['index_01_l'][0] - c0, Bn['pinky_01_l'][0] - c0); bk /= np.linalg.norm(bk); bk = bk if bk[0] > 0 else -bk; near_ = np.full(len(q), 9.); sd = np.zeros(len(q)); along_ = np.zeros(len(q)); joint = np.zeros(len(q))
    for fg in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        J = [c0] + [Bn[f'{fg}_0{i}_l'][0] for i in (1, 2, 3)] + [Bn[f'{fg}_03_l'][1]]
        for i in range(4):
            a, b = J[i], J[i + 1]; d = b - a; t = np.clip((q - a) @ d / (d @ d), 0, 1); r = q - a - t[:, None] * d; l = np.linalg.norm(r, axis=1); w = l < near_; near_[w] = l[w]; h_ = r @ bk + .0015
            if fg == 'thumb': h_ = np.full(len(q), -.012) if i else h_ - .012 * smooth(.35, .55, t)
            if i == 3: h_ = np.minimum(h_, (.45 - t) * np.linalg.norm(d))
            sd[w] = h_[w]; joint[w] = (np.exp(-(t / .16) ** 2) * (i > 0) + np.exp(-((1 - t) / .16) ** 2) * (i < 3))[w]
    wr = (q - c0) @ ((Bn['middle_01_l'][0] - c0) / np.linalg.norm(Bn['middle_01_l'][0] - c0)); lea = smooth(.0004, -.0004, sd); lea3 = lea[:, None]; n1, n2, n3, cv_ = N1[k], N2[k], N3[k], cv[k]; pore, pb, _ = f.cells(q, 900, 23); crk = np.clip(.5 - 1.6 * np.abs(f.fbm(q, 210, 3, 91)), 0, .5) * smooth(-.2, .5, f.noise(q, 60, 95))
    cloth_ = np.array((.082, .092, .058)) * (1 + .10 * n2 + .08 * n3 + .35 * np.clip(cv_, -.7, .8))[:, None]; hide = np.array((.190, .138, .080)) * (1 + .16 * n1 + .14 * n2 + .06 * n3 + .45 * np.clip(cv_, -.8, .8))[:, None] * (1 - .30 * crk)[:, None]; fine_ = f.fbm(q, 700, 3, 98); dirt = np.clip(.40 + .10 * n2 + .22 * n1 + .10 * f.fbm(q, 200, 3, 96) + .22 * fine_ + .35 * smooth(.86, .76, q[:, 2]), 0, .88)[:, None]; hide = hide * (1 - dirt) + np.array((.050, .044, .036)) * dirt; dc = np.clip(.12 + .16 * n2 + .14 * n1 + .12 * fine_, 0, .5)[:, None]; cloth_ = cloth_ * (1 + .16 * fine_)[:, None]; cloth_ = cloth_ * (1 - dc) + np.array((.045, .042, .034)) * dc
    MC = [Bn[f'{a}_01_l'][0] for a in ('index', 'middle', 'ring', 'pinky')]; ax_ = MC[0] - MC[3]; ax_ /= np.linalg.norm(ax_); fw = (Bn['middle_01_l'][0] - c0) / np.linalg.norm(Bn['middle_01_l'][0] - c0); lt = (q - c0) @ ax_; o_ = np.argsort([(m_ - c0) @ ax_ for m_ in MC]); row = np.interp(lt, [(MC[i] - c0) @ ax_ for i in o_], [(MC[i] - c0) @ fw for i in o_])  # the row of knuckles, and a second layer of cloth sewn over it
    onback = smooth(.003, .005, sd); edge_ = np.abs(wr - row + .002) - .0120; cloth_ = cloth_ * (1 - .22 * smooth(.0004, -.0004, edge_) * onback)[:, None]; hp = smooth(.0012, -.0008, edge_) * onback; mid_ = np.abs((q - (MC[1] + MC[2]) / 2) @ ((MC[0] - MC[3]) / np.linalg.norm(MC[0] - MC[3]))); yoke = np.where((wr > .022) & (wr < .078), np.abs(mid_ - .013), 9.); gath = smooth(.030, .022, wr) * smooth(.004, .010, wr) * onback
    c_ = cloth_ * (1 - lea3) + hide * lea3; g_ = np.maximum(np.exp(-(sd / .0007) ** 2), np.maximum(np.exp(-(edge_ / .0007) ** 2), .8 * np.exp(-(yoke / .0006) ** 2)) * onback); s2 = np.maximum(np.exp(-(np.abs(sd + .0024) / .0005) ** 2), np.maximum(np.exp(-((edge_ + .0022) / .0005) ** 2), np.exp(-((yoke - .0020) / .0005) ** 2)) * onback); dash = smooth(-.4, .2, np.sin((q @ np.array((.5, .35, .8))) / .0030 * 2 * np.pi)); c_ *= (1 - .55 * g_ + .35 * s2 * dash)[:, None]; col[k] = c_; tint[k] = 0; kind[k] = np.where(lea > .5, KIND['grain'], KIND['twill']); rough[k] = .86 - .20 * lea + .08 * n2 * lea; hgt[k] = -.0008 * g_ + .0007 * hp + .0007 * gath * np.sin(wr / .0042 * 2 * np.pi)  + .0003 * lea + s2 * (.0005 * dash - .0003) + .00016 * n2 + .00012 * n3 - .00035 * crk * lea - .00006 * np.exp(-(pore / .3) ** 2) * lea - .0004 * joint * np.abs(np.sin(f.noise(q, 200, 14) * 2 + wr / .0024 * 2 * np.pi / 2))
    k = is_('gloveknit'); r_ = np.abs(np.sin(m[:, 0] * np.pi / .0030)); put_(k, (.10, .095, .075), .9, 0, 'knit', var * (.7 + .4 * r_)); hgt[k] += (.0006 * r_)[k]
    # boots: each in its own frame: l along the foot from the ankle, w across, z up
    k = is_('boot') | is_('sole') | is_('leather'); FA, FB = (np.array(rig.data.bones[q].head_local) for q in ('foot_l', 'ball_l')); fd = (FB - FA) * (1, 1, 0); fd /= np.linalg.norm(fd); sdv = np.cross((0, 0, 1.), fd); pm_ = p * np.where(p[:, :1] < 0, (-1, 1, 1), 1); l_, w_, z_ = (pm_ - FA) @ fd, (pm_ - FA) @ sdv, p[:, 2]
    k = is_('boot'); flex = np.exp(-((l_ - .118 - .10 * np.abs(w_)) / .022) ** 2) * smooth(.015, .04, z_) + np.exp(-((z_ - .115 - .3 * l_) / .025) ** 2) * smooth(.06, .02, l_) * .8; wz_ = f.noise(np.stack([l_ * 1. + z_ * .5, w_ * .28, z_ * .7], 1), 95, 55); cr = np.clip(-wz_ * 1.6 - .25, 0, 1) * np.clip(flex, 0, 1); toe_ = smooth(.150, .195, l_); fine_ = np.clip(.35 * f.fbm(p, 60, 2, 57) + .75 * f.fbm(p, 330, 3, 56) + .30, 0, 1); scuff = np.clip(fine_ * (.25 + .60 * toe_ + .5 * smooth(.035, .0, z_)) + .35 * np.clip(cv, 0, 1), 0, 1)
    put_(k, (.0165, .0155, .0145), .46, 0, 'grain', 1 + .25 * N2 + .6 * cr); col[k] = (col * (1 - .42 * scuff[:, None]) + L(.070, .062, .052) * (.42 * scuff)[:, None])[k]; rough[k] += (.30 * scuff + .05 * N2)[k]; hgt[k] += (.0012 * flex * wz_ + .00015 * N2)[k]
    def sewn(g, amp=1.): # a seam: g = signed distance in metres; the upper piece lies on the side g > 0
        global hgt, col; ed = np.exp(-(g / .0006) ** 2) * k; hgt = hgt + .0007 * smooth(-.0004, .0004, g) * k * amp - .0004 * ed; col = col * (1 - .4 * ed)[:, None]
        for o_ in (.0022, .0046): st = np.exp(-(np.abs(g - o_) / .0004) ** 2) * k; da = smooth(-.4, .2, np.sin((l_ * .8 + w_ + z_ * .9) / .0026 * 2 * np.pi)); hgt = hgt + st * (.0003 * da - .00025); col = col * (1 + .9 * st * da)[:, None]
    capg = l_ - (.150 + .012 * np.cos(w_ * 42)); sewn(np.where(z_ > .004, capg, 9.)); heelg = (.012 - .55 * np.maximum(z_ - .045, 0) - l_); sewn(np.where((z_ < .082) & (z_ > .004), heelg, -9.), .8)
    stay = np.where((l_ < .124) & (l_ > .02) & (z_ > .05), np.abs(w_ - .004) - .0245 - .02 * smooth(.06, .124, l_) * 0, 9.); sewn(np.where(np.abs(stay) < .02, -stay, -9.), .8); gap = (l_ > .03) & (l_ < .116) & (z_ > .055); tong = smooth(.0085, .0075, np.abs(w_ - .004)) * gap * k; hgt -= .0016 * tong; col *= (1 - .35 * tong)[:, None]; back_ = np.exp(-((np.abs(w_ - .003) - .006) / .0006) ** 2) * k * (l_ < -.03) * (z_ > .06); hgt -= .0005 * back_
    k = is_('sole'); put_(k, (.0150, .0148, .0145), .82, 0, 'none', 1 + .15 * N2 + .08 * N3); dn = k & (n[:, 2] < -.7); a, b = l_ / .017, w_ / .013; lug = 1 - (np.abs((a + .5 * (np.floor(b) % 2)) % 1 - .5) > .38) * 1.; lug *= 1 - (np.abs(b % 1 - .5) > .40); hgt[dn] += (.0030 * lug)[dn]; col[dn] *= (.6 + .6 * lug)[dn][:, None]
    side_ = k & (np.abs(n[:, 2]) < .5); per = m[:, 0]; g = smooth(-.2, .2, np.sin(per / .0085 * 2 * np.pi)) * smooth(-.0045, -.0060, z_); hgt[side_] += (.0011 * g)[side_]; col[side_] *= (.75 + .35 * g)[side_][:, None]; we = side_ & (z_ > .0026); da = smooth(-.3, .2, np.sin(per / .0042 * 2 * np.pi)); top_s = k & (n[:, 2] > .6); col[we] *= (.9 + .5 * da)[we][:, None]; hgt[we] += (.0003 * da)[we]
    du = np.clip(.20 + .10 * f.fbm(p, 60, 3, 58) + .26 * f.fbm(p, 420, 3, 59) + .12 * smooth(.0, -.02, z_), 0, .5) * k; col[k] = (col * (1 - du[:, None]) + L(.078, .072, .062) * du[:, None])[k]
    k = is_('lace'); put_(k, (.022, .021, .020), .9, 0, 'none', .7 + .6 * np.abs(np.sin(m[:, 1] / .0012))); k = is_('leather'); put_(k, (.030, .026, .022), .6, 0, 'grain', var); seam(k, 2, .0004)
    k = is_('plastic'); put_(k, (.022, .022, .023), .48, 0, 'none', 1 + .15 * N2 + .9 * np.clip(cv, 0, 1)); hgt[k] += (.00005 * N3)[k]; grime(k, np.full(len(p), .10), (2.5, 2.3, 2.))
    k = is_('red'); put_(k, (.42, .018, .014), .38, 0, 'none', 1 + .08 * N2); k = is_('trousers'); put_(k, (.030, .034, .050), .84, 0, 'twill', var); seam(k, 1.6)
if GROUP == 'gear': e_ = is_('liner', 'reflective', 'label', 'vest', 'webbing'); q_ = AO[M]; q_[e_] = np.maximum(q_[e_], .62); AO[M] = q_; k = is_('liner') & (d_mm < 3.2); col[k] = L(.150, .115, .068) * var[k][:, None]
rough = np.clip(rough, .06, .98); col = np.clip(col, 0.004, 1)
pic = lambda v: (lambda a: (a.__setitem__(M, v), a)[1])(np.zeros(M.shape + v.shape[1:], np.float32))
du = np.roll(Pp, -1, 1) - np.roll(Pp, 1, 1); dv = np.roll(Pp, -1, 0) - np.roll(Pp, 1, 0); hand = np.where((np.cross(du, dv) * Nn).sum(-1) < 0, -1, 1).astype(np.float32); inn = M.copy()
for a_ in (0, 1):
    for d_ in (1, -1): inn &= np.roll(M, d_, a_)
hand = np.sign(f.blur(np.where(inn, hand, 0), 1) + 1e-6)
T = f.slope(Pp, Nn, pic(hgt), M); ts = f.tangent(T, Ln, Lt, hand); ts[~M] = (0, 0, 1); ts[..., 2] = np.maximum(ts[..., 2], .05); ts /= np.linalg.norm(ts, axis=-1, keepdims=True); nm = ts * .5 + .5; nm[..., 2] = pic(kind)
srgb = lambda c: np.where(c < .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, 1) ** (1 / 2.4) - .055)
f.write(f'{TEX}/{GROUP}-color.png', f.spread(srgb(pic(col)), M, 10)); f.write(f'{TEX}/{GROUP}-normal.png', f.spread(nm, M, 10)); f.write(f'{TEX}/{GROUP}-arm.png', f.spread(np.dstack([AO, pic(rough), pic(tint)]), M, 10))
if GROUP == 'gear':  # the lowered goggles are the same piece in another place
    gd.data.uv_layers.new(name='A'); gd.data.uv_layers['A'].data.foreach_set('uv', uvs(gu, 'A').ravel()); los.append(gd)
for o in list(bpy.data.objects):
    if o not in los and o is not rig: bpy.data.objects.remove(o)
for o in los:
    o.hide_render = False; first = o.data.uv_layers[0]; o.data.uv_layers.remove(first); o.data.uv_layers[0].name = 'UVMap'; o.parent = rig; o.modifiers.clear(); x = o.modifiers.new('skeleton', 'ARMATURE'); x.object = rig; print(o.name, sum(len(q.vertices) - 2 for q in o.data.polygons), 'triangles')
rig.name = 'skeleton'; save('painted_' + GROUP)
