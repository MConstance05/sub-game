# headgear.py: the deck helmet (cranial): cloth cap, two shells, ear cups with their wires, boom microphone and lead, goggles up and down, chin strap. -> headgear.blend
from common import *
import solid as s, cloth as cl
from mathutils.bvhtree import BVHTree
load('skin'); sk = bpy.data.objects['skin']; rig = bpy.data.objects['skeleton']; co = verts(sk, False); F = [list(p.vertices) for p in sk.data.polygons]; face_tree = BVHTree.FromPolygons(co.tolist(), F)
C = np.array((0, -.022, 1.705)); NU, NV = 96, 64
def dirs(u, v): return np.stack([np.sin(v) * np.sin(u), -np.sin(v) * np.cos(u), np.cos(v)], -1)  # u 0 front, turning to the left; v 0 top
U, V = np.meshgrid(np.linspace(0, 2 * np.pi, NU, False), np.linspace(.001, np.pi * .86, NV), indexing='ij'); D = dirs(U, V); R = np.zeros((NU, NV)); ear = np.zeros((NU, NV), bool)
for i in range(NU):
    for j in range(NV): 
        h = face_tree.ray_cast(Vector(C), Vector(D[i, j]), .3); r = h[3] if h[0] else .1; p = C + D[i, j] * r
        ear[i, j] = abs(p[0]) > .070 and -.075 < p[1] < .035 and 1.60 < p[2] < 1.705; R[i, j] = r
R0 = R.copy()
for i in range(NU):
    for j in range(NV):
        if ear[i, j]: R0[i, j] = min(R[i, j], .083 / max(abs(D[i, j][0]), .3))
def blur(a, n):
    for _ in range(n): b = np.pad(a, ((1, 1), (0, 0)), mode='wrap'); b = np.pad(b, ((0, 0), (1, 1)), mode='edge'); a = (b[:-2, 1:-1] + b[2:, 1:-1] + b[1:-1, :-2] + b[1:-1, 2:] + 2 * b[1:-1, 1:-1]) / 6
    return a
BARE = blur(R0, 3); HULL = np.maximum(blur(R0, 26), blur(BARE, 8))
def look(tab, u, v): x = (np.asarray(u) % (2 * np.pi)) / (2 * np.pi) * NU; y = np.clip((np.asarray(v) - .001) / (np.pi * .86 - .001) * (NV - 1), 0, NV - 1.001); i, j = x.astype(int) % NU, y.astype(int); f, g = x - np.floor(x), y - j; k = (i + 1) % NU; return (tab[i, j] * (1 - f) + tab[k, j] * f) * (1 - g) + (tab[i, j + 1] * (1 - f) + tab[k, j + 1] * f) * g
def uvof(p): d = np.asarray(p, float) - C; l = np.linalg.norm(d, axis=-1); return np.arctan2(d[..., 0], -d[..., 1]), np.arccos(np.clip(d[..., 2] / l, -1, 1)), l
def dome(name, tab, off, keep, paint, nu=72, nv=40, vmax=2.5, seam=np.pi):  # a cut piece of a skin round the head
    u = np.linspace(0, 2 * np.pi, nu, False) + seam; v = np.linspace(.0, 1, nv) ** 1.0 * vmax; P = np.array([[C + dirs(a, b) * (look(tab, a, b) + (off(a, b) if callable(off) else off)) for a in u] for b in np.maximum(v, .012)]); o = s.grid(P, True, (0,), name=name, paint=paint)
    # flat map of the dome: angle and distance from the top, so that patterns keep their size
    w = verts(o, False); a, b, _ = uvof(w); uvs = []
    for l in o.data.loops: i = l.vertex_index; uvs.append((np.sin(a[i]) * b[i] * .115 + .3, np.cos(a[i]) * b[i] * .115 + .3))
    o.data.uv_layers[0].data.foreach_set('uv', np.array(uvs).ravel())
    if (normals(o) * (w - C)).sum() < 0: o.data.flip_normals()  # it looks away from the head, so that its edges turn inwards
    for f in keep: cl.cut(o, f)
    return o
ay = lambda p: np.abs(p[:, 0]); EAR = np.array((.088, -.020, 1.652))
# --- the cap
LY, LZ = np.array([-.16, -.125, -.097, -.083, -.072, -.056, .030, .060, .10]), np.array([1.7265, 1.7225, 1.703, 1.660, 1.612, 1.596, 1.596, 1.602, 1.606])
line = lambda p: sum(np.interp(p[:, 1] + d, LY, LZ) * w for d, w in ((-.009, .15), (-.0045, .22), (0, .26), (.0045, .22), (.009, .15)))  # rounded where it turns
def edge_of(p): return min(np.linalg.norm(p[1:] - (a + (b - a) * np.clip((p[1:] - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1))) for a, b in zip(np.c_[LY, LZ][:-3], np.c_[LY, LZ][1:-2]))
def puff(u, v): p = C + dirs(u, v) * .1; k = math.exp(-((p[1] - EAR[1]) / .035) ** 2 - ((p[2] - EAR[2]) / .04) ** 2) * (abs(p[0]) > .05); q = C + dirs(u, v) * look(BARE, u, v); near = float(smooth(.002, .024, edge_of(q))) if q[1] < -.03 else 1.; return .0008 + .0037 * near + .019 * k * near * float(smooth(-.082, -.050, q[1]))  # its edge lies on the cheek like a gasket, so that the ear behind it is not seen
cap = dome('cap', np.maximum(BARE, blur(BARE, 6)), puff, [lambda p: p[:, 2] - line(p)], 'liner', 84, 48); cv0 = verts(cap, False); put(cap, cl.outside(cv0, face_tree, np.where((cv0[:, 1] > -.09) & (cv0[:, 2] > 1.60), .0022, .0010))); cap_tree = BVHTree.FromPolygons(verts(cap, False).tolist(), [list(p.vertices) for p in cap.data.polygons]); s.rim(cap, .003, steps=1); s.tag(cap, 'liner', 'head')
# --- the shells
arch = lambda p: np.hypot((p[:, 1] - EAR[1] - .002) / .050, (p[:, 2] - EAR[2] + .012) / .072) - 1
front = dome('shell_front', HULL, .0125, [lambda p: -.010 - p[:, 1] - .10 * np.maximum(0, 1.77 - p[:, 2]) * 0, lambda p: p[:, 2] - np.interp(p[:, 1], [-.17, -.10, -.06, 0], [1.7385, 1.7315, 1.716, 1.712]), arch], 'shell', 84, 46, 1.9)
back = dome('shell_back', HULL, .0125, [lambda p: p[:, 1] - .008, lambda p: p[:, 2] - np.interp(p[:, 1], [0, .05, .11], [1.690, 1.650, 1.642]), arch], 'shell', 84, 46, 2.3)
for o in (front, back): s.rim(o, .0042, steps=2); s.tag(o, 'shell', 'head')
shells = BVHTree.FromPolygons((sv := np.vstack([verts(front, False), verts(back, False)])).tolist(), [list(p.vertices) for p in front.data.polygons] + [[i + len(front.data.vertices) for i in p.vertices] for p in back.data.polygons])
def on(u, v, off=0): d = dirs(np.array(u), np.array(v)); r = look(HULL, u, v) + .0125 + off; return C + d * r
def normal(u, v): e = 1e-3; a = on(u + e, v) - on(u - e, v); b = on(u, v + e) - on(u, v - e); n = np.cross(b, a); n /= np.linalg.norm(n); return n if n @ dirs(np.array(u), np.array(v)) > 0 else -n
P = []  # small parts
def stick(name, u, v, w, h, turn=0, paint='reflective', t=.0006): n = normal(u, v); up = np.array((0, 0, 1.)) if v > .5 else np.array((0, 1., 0)); up = up - n * (up @ n); up /= np.linalg.norm(up); a = math.radians(turn); up = up * math.cos(a) + np.cross(n, up) * math.sin(a); P.append(s.patch(name, shells, on(u, v), n, up, w, h, t, 6, 4, .0015, paint=paint, drop=.0002, bone='head'))
stick('tape_f', 0, .62, .050, .058, 0); stick('tape_b1', math.pi - .42, .92, .036, .070); stick('tape_b2', math.pi + .42, .92, .036, .070); 
for sd in (1, -1): stick('tape_s', sd * 1.02, .93, .040, .026, sd * 10); 
for u, v in ((.30, .30), (-.30, .30), (.55, 1.10), (-.55, 1.10), (math.pi - .22, .38), (math.pi + .22, .38), (math.pi - .62, 1.36), (math.pi + .62, 1.36), (math.pi, 1.42)):
    n = normal(u, v); c = on(u, v); T = np.cross(n, (.3, .2, 1.)); T /= np.linalg.norm(T); B = np.cross(n, T); a = np.arange(12) / 12 * 2 * np.pi; ring = lambda r, h: c + n * h + (np.cos(a)[:, None] * T + np.sin(a)[:, None] * B) * r; P.append(s.grid([ring(.0058, -.0005), ring(.0058, .0010), ring(.0050, .0018), ring(.0042, .0014), ring(.0030, .0018)], True, (4,), 'stud', 'darkmetal', 'head', sharp=45))
# --- ear cups: oval bowls on black cushions
def oval(c, X, Y, Z, rows, seg=36, p=2.5):  # rows: out, half width, half height, tilt
    a = np.arange(seg) / seg * 2 * np.pi; f = (np.abs(np.cos(a)) ** p + np.abs(np.sin(a)) ** p) ** (-1 / p); return [c + X * o + (np.cos(a) * f)[:, None] * Y * w + (np.sin(a) * f)[:, None] * Z * h for o, w, h in rows]
for sd, S in ((1, '_l'), (-1, '_r')):
    c = np.array((sd * .0835, EAR[1], EAR[2])); X = np.array((sd * 1., -.05, .10)); X /= np.linalg.norm(X); Z = np.array((0, .10, 1.)); Z -= X * (Z @ X); Z /= np.linalg.norm(Z); Y = np.cross(Z, X); k = dict(bone='head')
    P.append(s.grid(oval(c, X, Y, Z, [(.004, .025, .034), (.004, .036, .046), (.008, .0385, .0485), (.014, .0385, .0485), (.0185, .0345, .0465), (.0185, .030, .040)]), True, (0,), name='cushion' + S, paint='rubber', flip=sd > 0, **k))
    P.append(s.grid(oval(c, X, Y, Z, [(.0165, .0345, .0445), (.0165, .0385, .0485), (.0175, .0400, .0500), (.0215, .0400, .0500), (.0225, .0390, .0490), (.0235, .0375, .0475), (.032, .0368, .0468), (.0405, .0345, .0442), (.0455, .0300, .0390), (.0478, .0235, .0315), (.0486, .0150, .0210)], p=2.7), True, (10,), name='cup' + S, paint='cup', flip=sd > 0, **k))
    P.append(s.grid(oval(c, X, Y, Z, [(.0478, .0190, .0262), (.0500, .0180, .0250), (.0503, .0168, .0236), (.0492, .0155, .0220), (.0488, .0080, .0120)], p=2.4), True, (4,), name='plate' + S, paint='cup', flip=sd > 0, **k))
    # wire yoke and its slide on the shell
    a = math.radians(0); top = c + Z * .083 + X * .004; W = [c + X * .029 + Y * .0395 - Z * .004, c + X * .031 + Y * .0415 + Z * .022, c + X * .027 + Y * .036 + Z * .052, c + X * .021 + Y * .014 + Z * .066, c + X * .019 + Z * .068, c + X * .021 - Y * .014 + Z * .066, c + X * .027 - Y * .036 + Z * .052, c + X * .031 - Y * .0415 + Z * .022, c + X * .029 - Y * .0395 - Z * .004]
    P.append(s.tube('yoke' + S, s.curve(W, 40), .00135, 6, 'metal', 'head'))
    for q in (1, -1): P.append(s.ball('pivot' + S, c + X * .029 + Y * .0400 * q - Z * .004, (.0036, .0036, .0024), 10, 'metal', 'head', Y))
    u_, v_, _ = uvof(c + Z * .082 + X * .02); n = normal(u_, v_); g = on(u_, v_); t = Z - n * (Z @ n); t /= np.linalg.norm(t); y = np.cross(t, n); P.append(s.box('slide' + S, g + n * .0030 - t * .004, y, t, n, (.022, .032, .0056), .0016, 'darkmetal', 'head')); P.append(s.tube('stem' + S, s.curve([c + X * .019 + Z * .068, (c + X * .019 + Z * .068) * .5 + (g + n * .004) * .5, g + n * .0024 + t * .002], 8), .0022, 8, 'metal', 'head'))
    if sd > 0: cupL, XL, YL, ZL = c, X, Y, Z
fwd = -YL if YL[1] > 0 else YL
# --- microphone on its boom, from the left cup to the corner of the mouth
mouth = np.array((.020, -.1865, 1.5945)); b0 = cupL + XL * .034 + fwd * .030 - ZL * .030; path = s.curve([b0, b0 + fwd * .022 - ZL * .010 + XL * .004, np.array((.080, -.125, 1.592)), np.array((.058, -.168, 1.588)), np.array((.036, -.1845, 1.591)), mouth + (.004, 0, 0)], 44)
P.append(s.box('hinge', b0, fwd, ZL, XL, (.018, .018, .012), .003, 'plastic', 'head')); P.append(s.tube('boom', path, .0019, 7, 'plastic', 'head')); P.append(s.ball('mic', mouth, (.0088, .0088, .0125), 16, 'foam', 'head', (1, .25, .1)))
# --- chin strap
def chin(t):  # from ear to ear under the chin
    a = (t - .5) * 2; x = .0735 * np.sign(a) * abs(a) ** .8; z = 1.5450 + .066 * abs(a) ** 2.2; y = -.130 + .072 * abs(a) ** 1.8; return np.array((x, y, z))
Q, N = [], []
for t in np.linspace(0, 1, 41):
    q = chin(t); h = face_tree.find_nearest(Vector(q)); Q.append(np.array(h[0])); N.append(np.array(h[1]))
for _ in range(14): Q[1:-1] = [(a + b * 2 + c) / 4 for a, b, c in zip(Q, Q[1:], Q[2:])]; N[1:-1] = [(a + b + c) / 3 for a, b, c in zip(N, N[1:], N[2:])]
N = [n / np.linalg.norm(n) for n in N]; gap_ = [.0014 + .0006 * float(smooth(1.0, .45, abs(t - .5) * 2)) for t in np.linspace(0, 1, 41)]; Q = [q + n * g for q, n, g in zip(Q, N, gap_)]; np.save(os.path.join(WORK, 'chin.npy'), np.array(Q)); cs = s.ribbon('chin', Q, N, .019, .0022, 'webbing', 'head'); cv_ = verts(cs, False); gp = np.array([(v - np.array(Q[i])) @ N[i] for v, i in zip(cv_, [int(np.argmin(((np.array(Q) - v) ** 2).sum(1))) for v in cv_])]); import cloth as cl_; put(cs, cl_.outside(cv_, face_tree, np.where(gp > .0010, .0032, .0010))); c2_ = verts(cs, False); on_cap = c2_[:, 2] > np.interp(c2_[:, 1], LY, LZ) - .004; c2_[on_cap] = cl_.outside(c2_[on_cap], cap_tree, np.where(gp[on_cap] > .0010, .0042, .0026)); put(cs, c2_); cs.vertex_groups.clear(); cs.vertex_groups.new(name='head').add(range(len(cs.data.vertices)), 1, 'REPLACE'); P.append(cs); k = 34; T_ = Q[k + 1] - Q[k - 1]; P.append(s.box('snap', Q[k] + N[k] * .0025, T_, np.cross(N[k], T_), N[k], (.022, .021, .004), .0012, 'plastic', 'head')); P[-1].vertex_groups.clear(); cl_.weigh(P[-1], cs, 3)
helmet = s.join('helmet', [front, back, cap] + P)
# --- goggles, worn up on the helmet or down over the eyes
def goggles(name, centre, on_, strap):  # centre(a): middle line of the frame at angle a from the front, radius: outward direction
    G = []; A = np.linspace(-1, 1, 37)
    def section(a, inner=0):  # rounded frame, 30 mm deep
        hh = .036 * (1 - .30 * abs(a) ** 3); nose = .013 * math.exp(-(a / .16) ** 2); return hh - inner, nose
    pr = [(0, 1.00), (.004, 1.045), (.010, 1.05), (.0165, 1.03), (.0210, 1.0), (.0227, .955), (.0223, .90), (.0194, .875)]  # out, share of the height
    rows = []
    c, n, up = zip(*[centre(a) for a in A])
    c, n, up = map(np.array, (c, n, up))
    # the rim is a closed loop: along the top, round the end, back along the bottom
    m = 56; ts = np.arange(2 * m) / (2 * m)
    def edge(t):  # place in the frame's own plane: (angle, height)
        th = t * 2 * np.pi; ca, sa = math.cos(th), math.sin(th); f = (abs(ca) ** 3.2 + abs(sa) ** 3.2) ** (-1 / 3.2); return ca * f, sa * f
    def curve(q, j, f):  # round, not in straight pieces: the lens shows every bend
        p0, p1, p2, p3 = q[max(j - 1, 0)], q[j], q[j + 1], q[min(j + 2, 36)]; p0 = 2 * p1 - p2 if j == 0 else p0; p3 = 2 * p2 - p1 if j == 35 else p3; return p1 + .5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)))
    def at(a, h, o):  # a -1..1 along, h -1..1 up, o outwards
        a = np.clip(a, -1.06, 1.06); i = (a + 1) / 2 * 36; j = int(np.clip(i, 0, 35)); f = i - j; cc, nn, uu = (curve(q, j, f) for q in (c, n, up)); H = .0345 * (1 - .22 * abs(a) ** 3); y = h * H + (.0135 * math.exp(-abs(a / .20) ** 2.6) if h < 0 else 0) * -h; return cc + uu * y + nn * o
    # moved out until nothing of the head touches the frame, then a foam lip down to it all round
    def under(p, n_): h = on_.ray_cast(Vector(p + n_ * .05), Vector(-n_), .12); return .05 - h[3] if h[0] else -.05
    need = np.full(37, -.05)
    for t in ts:
        a_ = float(np.clip(edge(t)[0], -1, 1)); i = int(round((a_ + 1) * 18)); need[i] = max(need[i], under(at(*edge(t), 0), n[i]))
    for i in range(37): need[i] = max(need[i], under(at(A[i], .97, 0), n[i]), under(at(A[i], -.97, 0), n[i]))
    need = np.maximum(need, need[::-1]); wide_ = np.array([max(need[max(0, i - 4):i + 5]) for i in range(37)]); wide_ = np.convolve(np.pad(wide_, 5, mode='edge'), np.ones(11) / 11, 'valid'); wide_ = np.full(37, wide_.max()) if on_ is shells else wide_; c = c + n * (wide_ + .0045)[:, None]; print(name, 'moved', wide_.round(3)[::6])
    foam = []
    for q_, k_ in ((1, .93), (1, 1.035), (.72, 1.055), (.30, 1.05), (-.05, 1.03), (None, 1.0)):  # the last one lies inside the frame
        r_ = []; dep = []
        for t in ts: e_ = edge(t); a_ = e_[0] * (1 - (1 - k_) * .45); p_ = at(a_, e_[1] * k_, .001); i = int(round((np.clip(a_, -1, 1) + 1) * 18)); dep.append(min(.036, max(0, -under(p_, n[i]) + .0012))); r_.append((p_, n[i]))
        dep = np.array(dep); dep = np.max([np.roll(dep, j) for j in range(-2, 3)], 0); dep = np.mean([np.roll(dep, j) for j in range(-1, 2)], 0)  # beside the nose the face falls away in a step: the foam follows it early, a little inside the skin
        r_ = [p_ - n_ * d_ * q_ if q_ is not None else p_ + n_ * .008 for (p_, n_), d_ in zip(r_, dep)]
        foam.append(r_)
    f_ = np.array(foam); 
    for _ in range(3): f_[:-2] = (np.roll(f_[:-2], 1, 1) + 2 * f_[:-2] + np.roll(f_[:-2], -1, 1)) / 4
    G.append(s.grid(list(f_), True, name='lip', paint='foam', bone='head', flip=True))
    for o, k_ in pr: rows.append([at(edge(t)[0] * (1 - (1 - k_) * .45), edge(t)[1] * k_, o) for t in ts])
    G.append(s.grid(rows, True, name='frame', paint='rubber', bone='head', flip=True)); G.append(s.grid(rows[:1] + [[at(edge(t)[0] * .93, edge(t)[1] * .80, .001) for t in ts], [at(edge(t)[0] * .93, edge(t)[1] * .84, .0165) for t in ts]], True, name='inner', paint='rubber', bone='head'))
    L, LU = [], []
    for q in (1.0, .965, .80, .56, .30, .08): LU += [(q * .98, float(t) * .98 + .01) for t in ts]; L.append([at(edge(t)[0] * .955 * q, edge(t)[1] * .885 * q, .0198 + .0025 * (1 - q * q)) for t in ts])
    LU += [(0., .5)] * 4; lens = s.grid(L, True, (5,), name='lens' + name[7:], paint='lens', bone='head'); lens.data.uv_layers[0].data.foreach_set('uv', [c_ for l_ in lens.data.loops for c_ in LU[l_.vertex_index]])  # its outer side looks away from the face; across: how near the edge, up: place along it
    def sheet(a, h): i = (np.clip(a, -1, 1) + 1) / 2 * 36; j = int(np.clip(i, 0, 35)); return curve(c, j, i - j) + curve(up, j, i - j) * h * .0345 + curve(n, j, i - j) * .0025 * (1 - a * a) * (1 - h * h)
    nl = []  # which way the lens faces, from its own smooth sheet and not from the pieces it is drawn with
    for q in (1.0, .965, .80, .56, .30, .08, 0):
        for t in (ts if q else (0.,)): a_, h_ = edge(t)[0] * .955 * q, edge(t)[1] * .885 * q; v_ = np.cross(sheet(a_ + .02, h_) - sheet(a_ - .02, h_), sheet(a_, h_ + .02) - sheet(a_, h_ - .02)); v_ /= np.linalg.norm(v_); nl.append(v_ if v_ @ n[18] > 0 else -v_)
    lens.data.normals_split_custom_set_from_vertices(nl)
    for sd in (1, -1):
        k_ = -1 if sd > 0 else 0; q = at(sd * 1.0, 0, .012); al = np.cross(up[k_], n[k_]) * sd; al = al if al @ (q - c[18]) > 0 else -al; G.append(s.box('post', q + al * .001, up[k_], n[k_], al, (.031, .0085, .0085), .002, 'plastic', 'head'))
    S, M = strap(at); G.append(s.ribbon('strap', S, M, .024, .0014, 'elastic', 'head')); return s.join(name, G)
def upc(a):  # over the brow of the front shell
    u = a * .86; v = 1.02 + .06 * a * a; p = on(u, v, .0035); n = dirs(np.array(u), np.array(v + .17)); t = np.array((0, 0, 1.)); t = t - n * (t @ n); t /= np.linalg.norm(t); return p, n, t
def band(at, vs):
    S, M = [], []; a0, a1 = at(1.0, 0, .012), at(-1.0, 0, .012); u0, v0, _ = uvof(a0); u1, _, _ = uvof(a1)
    for t in np.linspace(0, 1, 49):
        u = u0 + (2 * np.pi - 2 * u0) * t; v = v0 + (vs - v0) * math.sin(math.pi * t) ** .8; off = .0015 + .010 * (math.exp(-(t / .035) ** 2) + math.exp(-((1 - t) / .035) ** 2)); w_ = float(smooth(0, .085, min(t, 1 - t))); S.append((a0 if t < .5 else a1) * (1 - w_) + on(u, v, off) * w_); M.append(normal(u, v))
    return S, M
goggles('goggles_up', upc, shells, lambda at: band(at, 1.12))
def downc(a):
    x = .076 * math.sin(a * 1.12); y = -.112 - .038 * math.cos(a * 1.12) + .018 * 0; p = np.array((x, y, 1.6735)); n = np.array((math.sin(a * 1.05), -math.cos(a * 1.05), 0)); return p, n, np.array((0, -.06, 1.))
goggles('goggles_down', downc, face_tree, lambda at: band(at, 1.12))
for q in list(bpy.data.objects):
    if q.name not in ('skeleton', 'helmet', 'goggles_up', 'goggles_down', 'lens_up', 'lens_down'): bpy.data.objects.remove(q)
for q in bpy.data.objects: 
    if q.type == 'MESH': print(q.name, sum(len(p.vertices) - 2 for p in q.data.polygons), 'triangles')
save('headgear')
