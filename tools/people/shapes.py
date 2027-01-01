# shapes.py: what makes the one approved man into other people: smooth fields of displacement over the finished figure (after refine.lay), in metres. Skin, eyes, hair, clothes and equipment
# are all moved by the same field, so what lay on something still lies on it. The differences between people come from MakeHuman's shapes (CC0), carried over to our own head and body; none is a real person.
from common import *
from mathutils.kdtree import KDTree
import mh, refine, register as reg
OLD, YOUNG = 'macrodetails/caucasian-male-young', 'macrodetails/universal-male-young-averagemuscle-averageweight'
M = 'macrodetails/'; SOFT = [((.056, -.052, 1.575), (-3.6, 0, 1.0), 26), ((.046, -.116, 1.612), (.4, -2.2, 0), 17), ((.028, -.139, 1.696), (0, 2.6, .8), 14), ((0, -.146, 1.697), (0, 1.6, 0), 14), ((0, -.133, 1.724), (0, -3.2, 0), 17), ((.036, -.126, 1.724), (0, -3.2, 0), 17), ((.040, -.132, 1.634), (.8, -2.4, .6), 15), ((.022, -.138, 1.560), (-3.0, .6, 1.2), 13), ((.014, -.146, 1.688), (0, -.8, 1.6), 9)]  # SOFT, for women: a finer corner of the jaw, hardly a ridge over the eyes, fuller below them, a rounder and narrower chin
WOMAN = {'mouth/mouth-scale-horiz-decr': .5, 'nose/nose-width1-decr': .4, 'nose/nose-width3-decr': .5, 'nose/nose-flaring-decr': .4, 'chin/chin-width-decr': .6, 'chin/chin-bones-decr': .4, 'nose/nose-width2-decr': .4, 'mouth/mouth-upperlip-height-incr': .45, 'mouth/mouth-lowerlip-height-incr': .4, 'mouth/mouth-upperlip-volume-incr': .4, 'mouth/mouth-lowerlip-volume-incr': .4}
two = lambda n, k: {f'{p}-{n}': k for p in ('cheek/l', 'cheek/r')}
# ---- faces. targets: MakeHuman's shapes and how much of each. The rest is ours: eye = how far each eye moves (out, back, up; millimetres), its size and how far its outer corner lies higher (degrees);
# push = places on the approved face (left half, metres), how far they go (millimetres) and how wide that reaches
FACES = {
 'broad': dict(follow=0, # wide cheekbones and jaw, a short broad nose, full lips, a strong brow
  targets={'macrodetails/african-male-young': .75, OLD: -.75, 'head/head-square': .55, 'chin/chin-width-incr': .5, 'nose/nose-scale-vert-decr': .25, **two('cheek-bones-incr', .5)}, eye=(1.6, .4, -.4), size=1.0, tilt=1.5, push=[]),
 'long': dict(follow=0, # long, lean and fairly narrow: the length lies in the whole face, not in the chin. A straight high nose with a hump, deep eyes, flat cheeks, a jaw as wide as it has to be for him
  targets={'head/head-scale-vert-incr': .34, 'head/head-scale-horiz-decr': .26, 'nose/nose-hump-incr': .5, 'nose/nose-scale-depth-incr': .4, 'nose/nose-width2-decr': .2, 'nose/nose-scale-vert-incr': .35, 'mouth/mouth-scale-horiz-incr': .25, 'mouth/mouth-upperlip-height-decr': .3, 'mouth/mouth-lowerlip-height-decr': .2, 'chin/chin-prominent-incr': .25, **two('cheek-volume-decr', .35), **two('cheek-bones-incr', .3)}, eye=(-.8, 1.2, 0), size=.98, tilt=-2.5, push=[((.064, -.060, 1.580), (-1.6, 0, 0), 30)]),
 'level': dict(  # a rather flat face with wide, high cheekbones, a low bridge, eyes with a low fold, a small jaw
  targets={M+'asian-male-young': .85, OLD: -.85, 'head/head-oval': .10, 'chin/chin-jaw-drop-decr': .3, 'nose/nose-scale-horiz-incr': .3, **two('cheek-bones-incr', .3)}, eye=(.3, -.4, 0), size=1.0, tilt=5.0, open=.90, hood=1.3, push=[]),
 'round': dict(  # short, round and soft: full cheeks, a short nose with a round tip, small chin
  targets={'head/head-round': .22, 'head/head-fat-incr': .55, 'head/head-scale-vert-decr': .22, 'chin/chin-height-decr': .22, 'chin/chin-bones-decr': .8, 'nose/nose-scale-vert-decr': .45, 'nose/nose-point-up': .35, 'nose/nose-point-width-incr': .5, 'nose/nose-scale-depth-decr': .25, 'mouth/mouth-lowerlip-height-incr': .25, 'eyebrows/eyebrows-trans-up': .5, 'forehead/forehead-nubian-incr': .2, **two('cheek-volume-incr', .7)}, eye=(.2, -.2, 0), size=1.03, tilt=-1.0, push=[((.064, -.060, 1.580), (-2.6, 0, 1.5), 30)]),
 'square': dict(  # a heavy brow over deep eyes, a big straight nose, a wide mouth and a broad, square chin
  targets={'head/head-square': .55, 'head/head-rectangular': .35, 'chin/chin-width-incr': .7, 'chin/chin-prominent-incr': .45, 'chin/chin-cleft-incr': .4, 'chin/chin-bones-incr': .5, 'nose/nose-scale-horiz-incr': .35, 'nose/nose-scale-depth-incr': .45, 'nose/nose-scale-vert-incr': .3, 'nose/nose-width1-incr': .5, 'mouth/mouth-scale-horiz-incr': .3, 'mouth/mouth-upperlip-height-decr': .5, 'eyebrows/eyebrows-trans-down': .4, 'eyebrows/eyebrows-trans-forward': .2, 'forehead/forehead-trans-backward': .3, **two('cheek-volume-decr', .2)}, eye=(.2, .9, 0), size=.97, tilt=-3.0, open=.94, hood=.8, push=[]),
 # women. Their sizes are those before the whole figure is made smaller (crewpeople.js), so a twentieth more than one measures on them in the end
 'oval': dict(sex='f',  # an even oval, straight nose, medium lips
  targets={M+'caucasian-female-young': 1, OLD: -1, **WOMAN, **two('cheek-volume-incr', .5), 'head/head-scale-horiz-decr': .16, 'chin/chin-height-decr': .22, 'nose/nose-scale-horiz-decr': .3}, eye=(-.2, -.3, 0), size=1.10, tilt=2.0, push=SOFT),
 'wide': dict(sex='f',  # wide cheekbones, a short broad nose, full lips, a round forehead
  targets={M+'african-female-young': .85, OLD: -.85, **WOMAN, **two('cheek-volume-incr', .5), 'chin/chin-height-decr': .35, 'nose/nose-scale-horiz-decr': .35, 'forehead/forehead-nubian-incr': .25, **two('cheek-bones-incr', .4)}, eye=(.6, -.3, 0), size=1.10, tilt=3.0, push=SOFT),
 'heart': dict(sex='f',  # wide above and narrow below, a low bridge, eyes with a low fold
  targets={M+'asian-female-young': .55, M+'caucasian-female-young': .35, OLD: -.90, **WOMAN, **two('cheek-volume-incr', .5), 'head/head-scale-horiz-decr': .20, 'chin/chin-height-decr': .1, 'nose/nose-scale-horiz-decr': .15, 'nose/nose-scale-vert-decr': .2}, eye=(.2, -.5, 0), size=1.06, tilt=2.5, open=.95, hood=.5, push=[p for p in SOFT if p[0][2] < 1.69] + [((.024, -.140, 1.696), (0, 1.5, 1.6), 20), ((.022, -.134, 1.713), (0, -2.6, 0), 12), ((0, -.140, 1.712), (0, -2.0, 0), 12)]),
 'lean': dict(sex='f',  # longer and lean, with a high narrow nose, clear cheekbones and a firm chin
  targets={M+'caucasian-female-young': 1, OLD: -1, **WOMAN, **two('cheek-volume-incr', .5), 'head/head-scale-vert-incr': .16, 'head/head-scale-horiz-decr': .12, 'nose/nose-hump-incr': .25, 'nose/nose-scale-depth-incr': .35, 'nose/nose-scale-vert-incr': .2, 'chin/chin-prominent-incr': .3, 'chin/chin-height-decr': .15, 'mouth/mouth-upperlip-height-decr': .3, **two('cheek-bones-incr', .5)}, eye=(-.6, .3, .1), size=1.06, tilt=.5, push=SOFT),
}
# laid over any of them: a face that has put on weight with the body, or lost some (crewpeople.js says how much), and one of about 55 years
OVER = {
 'full': dict(targets={'head/head-fat-incr': .62, 'neck/neck-double-incr': .40, 'neck/neck-scale-horiz-incr': .25, 'chin/chin-bones-decr': .5, **two('cheek-volume-incr', .40)}, eye=(0, 0, 0), size=1, tilt=0, push=[((.058, -.085, 1.592), (1.2, -.6, -.5), 26), ((0, -.100, 1.535), (0, -2.5, -4.0), 24)]),
 'aged': dict(targets={M+'caucasian-male-old': .75, OLD: -.75, 'head/head-age-incr': .8, 'chin/chin-height-incr': .16, **two('cheek-volume-decr', .4)}, eye=(0, .8, 0), size=1, tilt=-1.5, open=.93, hood=1.4, push=[((.044, -.110, 1.572), (2.4, -.6, -2.6), 15), ((.034, -.128, 1.634), (0, 1.6, -.6), 13), ((0, -.115, 1.535), (0, -1.0, -2.4), 18)]),
}
_mh = {}
def carrier():  # MakeHuman's man, which of his points are seen from outside, and the way from our head to his
    if not _mh:
        b = {q.type: q for q in take('skin', 'skin', 'skeleton').values()}; o, rig = b['MESH'], b['ARMATURE']; bpy.context.view_layer.update(); co = verts(o); eye = rig.data.bones['eye_l'].head_local; s = reg.Skin(co, [list(p.vertices) for p in o.data.polygons], eye); s.eye = np.array(eye); h = co[co[:, 2] > 1.44]; h = h[::2]; _mh.update(skin=s, ours=refine.warp(h), theirs=s.warp(h), v=s.v)
        for q in b.values(): bpy.data.objects.remove(q)
    return _mh
def same(a, b, w):  # the turn, size and place that bring b onto a
    w = w[:, None] / w.sum(); ca, cb = (a * w).sum(0), (b * w).sum(0); U, S, V = np.linalg.svd(((b - cb) * w).T @ (a - ca)); d = np.sign(np.linalg.det(U @ V)); D = np.diag((1, 1, d)); R = (U @ D @ V); k = (S * np.diag(D)).sum() / ((b - cb) ** 2 * w).sum(); return lambda p: (p - cb) @ R * k + ca
def face(name):  # -> a function: places on the finished figure -> how far they go
    c = carrier(); F = FACES.get(name) or OVER[name]; open_, hood = F.get('open', 1), F.get('hood', 0); v = c['v']; d = np.zeros_like(v)
    for n, k in F['targets'].items(): mh.target(d, n, k)
    d = np.stack([d[:, 0], -d[:, 2], d[:, 1]], 1) * .1; used = np.unique(c['skin'].tri); used = used[v[used, 2] > v[used, 2].max() - .36]; u = v[used]; e = c['skin'].warp(c['skin'].eye[None])[0]
    crown = smooth(.030, .055, u[:, 2] - e[2]) + smooth(.05, .09, u[:, 1] - e[1]) * (u[:, 2] > e[2] - .03); moved = u + d[used]; d_ = same(u, moved, np.clip(crown, 0, 1) + (.20 * (u[:, 2] > e[2] - .11) if F.get('sex') == 'f' else 0) + 1e-6)(moved) - u; mir = np.array((-1, 1, 1)); d_ = np.r_[d_, d_ * mir]; u = np.r_[u, u * mir]  # what the helmet sits on stays: only the difference to it counts. And both sides are one shape
    kd = KDTree(len(u)); [kd.insert(Vector(p), i) for i, p in enumerate(u)]; kd.balance(); ours = KDTree(len(c['ours'])); [ours.insert(Vector(p), i) for i, p in enumerate(c['ours'])]; ours.balance()
    E = refine.warp(c['skin'].eye[None])[0]; go = np.array(F['eye']) * (1e-3, 1e-3, 1e-3); a, s_ = math.radians(F['tilt']), F['size']
    def raw(p):  # as MakeHuman's points say it
        o = np.zeros_like(p)
        for i in range(len(p)):
            q = p[i]; f = ours.find_n(Vector(q), 40); w = np.array([math.exp(-((r[2] - f[0][2]) / .007) ** 2) for r in f]); w /= w.sum(); j = [r[1] for r in f]; t = q + ((c['theirs'][j] - c['ours'][j]) * w[:, None]).sum(0)
            g = kd.find_n(Vector(t), 120); r = np.array([x[2] for x in g]); near = max(.0056 + .0060 * float(smooth(.022, .042, abs(q[0]))), r[0] * 1.2); w = np.exp(-((r - r[0]) / near) ** 2); k = [x[1] for x in g]; o[i] = (d_[k] * w[:, None]).sum(0) / w.sum()
        return o
    some = c['ours'][c['ours'][:, 1] < .03]; some = np.r_[some, some * (-1, 1, 1)]; known = raw(some); near_ = KDTree(len(some)); [near_.insert(Vector(q), i) for i, q in enumerate(some)]; near_.balance()
    if F.get('follow', 1):  # the eye goes where the shapes take the bone around it, or it stands in a trench; what the face asks for comes on top
        r = np.linalg.norm(some - E, axis=1); ring = known[(r > .019) & (r < .027) & (some[:, 1] < E[1]) & (np.abs(some[:, 2] - E[2]) > .010)].mean(0); go = go + ring; print(name, 'eye', (go * 1e3).round(1), 'of it the bone', (ring * 1e3).round(1))
    def field(p):  # and evened out over our own skin: fine about nose and mouth, broad over cheeks, temples and jaw
        o = np.zeros_like(p)
        for i in np.where(p[:, 2] > 1.44)[0]:
            wide = .0028 + .0072 * float(smooth(.024, .046, abs(p[i, 0])) + smooth(1.690, 1.715, p[i, 2]) * smooth(.046, .024, abs(p[i, 0]))); near = near_.find_n(Vector(p[i]), 1)[0][2]; g = near_.find_range(Vector(p[i]), near + wide * 2.2); r = np.array([x[2] for x in g]); w = np.exp(-((r - near) / wide) ** 2) - math.exp(-2.2 ** 2) + 1e-9; o[i] = (known[[x[1] for x in g]] * w[:, None]).sum(0) / w.sum()
        for at, by, wide in F['push'] + ([((E[0] + .004, -.1425, E[2] + .0165), (.2 * hood, -.35 * hood, -hood), 9)] if hood else []):
            for s in ((1, -1) if at[0] else (1,)): o += np.exp(-(((p - np.array(at) * (s, 1, 1)) / (wide * 1e-3)) ** 2).sum(1))[:, None] * np.array(by) * (s * 1e-3, 1e-3, 1e-3)
        still = smooth((1.758 if F.get('sex') == 'f' else 1.735) - F.get('brow', 0), 1.690 - F.get('brow', 0), p[:, 2] - .30 * np.clip(-p[:, 1] - .10, 0, .05)) * smooth(-.005, -.045, p[:, 1]) * smooth(1.490, 1.535, p[:, 2] - .3 * np.clip(p[:, 1] + .10, -.05, .1)); o *= still[:, None]
        for s in (1, -1):  # around each eye everything turns and grows as one piece, so that lids still close on the ball
            at = E * (s, 1, 1); q = p - at; m = go * (s, 1, 1); R = np.array(((math.cos(a), 0, -s * math.sin(a)), (0, 1, 0), (s * math.sin(a), 0, math.cos(a)))); r = np.linalg.norm(q * (.85, 1, 1.1), axis=1);
            if open_ != 1:  # the lids lie lower and higher on the ball: along its round, never through it
                h = np.hypot(q[:, 1], q[:, 2]); b = np.arctan2(q[:, 2], -q[:, 1]); b2 = b * (1 + (open_ - 1) * smooth(1.35, .75, np.abs(b))); q2 = np.stack([q[:, 0], np.where(q[:, 1] < .004, -h * np.cos(b2), q[:, 1]), np.where(q[:, 1] < .004, h * np.sin(b2), q[:, 2])], 1)
            else: q2 = q
            w = smooth(.0275, .0135, r)[:, None]; o = o * (1 - w) + (q2 @ R.T * s_ - q + m) * w
        return o
    field.eye = E, go; return field
# ---- builds. How far the surface of MakeHuman's man moves away from the middle of each limb and of the trunk when he grows heavier and stronger, by height and direction; the same is added to ours
BELLY = .031
BUILDS = {'heavy': {'macrodetails/universal-male-young-maxmuscle-maxweight': .70, 'macrodetails/universal-male-young-minmuscle-averageweight': .30, YOUNG: -1.0},
          'woman': {M + 'universal-female-young-averagemuscle-averageweight': 1, M + 'caucasian-female-young': 1, YOUNG: -1.0, OLD: -1.0}}  # a grown woman of ordinary strength, compared at equal height: narrower waist and ribs, wider about hips and thighs, slim arms and neck. Shoulders, height and size of the head are bones (crewpeople.js)
LIMBS = dict(thigh=('upper-leg', 'knee'), calf=('knee', 'ankle'), upperarm=('shoulder', 'elbow'), lowerarm=('elbow', 'hand')); ENDS = dict(thigh=('thigh_l', 'calf_l'), calf=('calf_l', 'foot_l'), upperarm=('upperarm_l', 'lowerarm_l'), lowerarm=('lowerarm_l', 'hand_l')); TURNS, STEPS = 32, 24; MOST = dict(thigh=.019, calf=.009, upperarm=.013, lowerarm=.007, trunk=.027)  # no more than this, in metres: where MakeHuman's limbs run into the trunk the difference says nothing
def about(p, a, b):  # how far along the line from a to b, in which direction from it (0: to the front, a quarter: outwards), and that direction
    u = (b - a) / np.linalg.norm(b - a); f = np.array((0, -1., 0)); f = f - (f @ u) * u; f /= np.linalg.norm(f); s = np.cross(u, f); s = s * np.sign(s[0] or 1); q = p - a; t = q @ u / np.linalg.norm(b - a); q = q - (q @ u)[:, None] * u; r = np.linalg.norm(q, axis=1) + 1e-9; return t, (np.arctan2(q @ s, q @ f) / 2 / np.pi) % 1, q / r[:, None], r
def table(v, tri, a, b, low=0., high=1.):  # from the middle outwards: where the surface is
    from mathutils.bvhtree import BVHTree
    t = BVHTree.FromPolygons(v.tolist(), tri.tolist()); u = (b - a) / np.linalg.norm(b - a); f = np.array((0, -1., 0)); f = f - (f @ u) * u; f /= np.linalg.norm(f); s = np.cross(u, f); s = s * np.sign(s[0] or 1); o = np.full((STEPS, TURNS), np.nan)
    for i in range(STEPS):
        for j in range(TURNS): w = 2 * np.pi * j / TURNS; h = t.ray_cast(Vector(a + (b - a) * (low + (high - low) * i / (STEPS - 1))), Vector(f * np.cos(w) + s * np.sin(w)), .45); o[i, j] = h[3] if h[0] is not None else np.nan
    return o
def soft(o, n):
    for _ in range(n): o = (o + np.roll(o, 1, 1) + np.roll(o, -1, 1)) / 3; q = np.pad(o, ((1, 1), (0, 0)), 'edge'); o = (q[:-2] + q[1:-1] + q[2:]) / 3
    return o
LEAST = dict(thigh=.010, calf=.007, upperarm=.011, lowerarm=.008, trunk=.030); NECK, HAND = dict(heavy=.0055, woman=-.0075), dict(woman=.075)
def build(name, rig):  # rig: the places of our joints. -> a function: places, and how much each belongs to a limb -> how far they go
    v, vt, f, ft, grp = mh.man(); raw = v; new = mh.man(BUILDS[name])[0]; at = lambda w, n: w[sorted({i for a, g in zip(f, grp) if g == 'joint-' + n for i in a})].mean(0); tri = np.array([t for a, g in zip(f, grp) if g == 'body' for t in ((a[0], a[1], a[2]), (a[0], a[2], a[3]))]); T = {}; k = np.linalg.norm(at(raw, 'neck') - at(raw, 'ground')) / np.linalg.norm(at(new, 'neck') - at(new, 'ground')); new = new * k; low_ = {n: -v if name == 'woman' else 0 for n, v in LEAST.items()}; print(name, 'compared at', round(float(k), 3), 'of the size')
    for n, (a, b) in LIMBS.items(): T[n] = soft(np.clip(np.nan_to_num(table(new, tri, at(new, 'l-' + a), at(new, 'l-' + b)) - table(raw, tri, at(raw, 'l-' + a), at(raw, 'l-' + b))), low_[n], MOST[n]), 3)
    hip, top = at(raw, 'pelvis'), at(raw, 'neck'); hip2, top2 = at(new, 'pelvis'), at(new, 'neck'); d = table(new, tri, hip2, top2, -.15, .98) - table(raw, tri, hip, top, -.15, .98); w = np.minimum(1, np.arange(STEPS) / 3)[:, None]; d = np.clip(np.nan_to_num(d) * w, low_['trunk'], MOST['trunk'] + (.012 if name == 'woman' else 0)); h = (np.arange(STEPS) / (STEPS - 1) * 1.13 - .15)[:, None]; way = np.cos(2 * np.pi * np.arange(TURNS) / TURNS)[None]; d = d + (BELLY if name == 'heavy' else 0) * np.exp(-((h - .20) / .24) ** 2) * (.62 + .38 * way); T['trunk'] = soft(d, 3)  # and the belly, where a man of his age puts it on
    for n, d in T.items(): print(name, n, 'grows by', (d.min() * 1e3).round(1), 'to', (d.max() * 1e3).round(1), 'mm')
    def look(d, t, a): x, y = np.clip(t, 0, 1) * (STEPS - 1), a * TURNS; i, j = np.minimum(x.astype(int), STEPS - 2), y.astype(int) % TURNS; g, h = x - i, y - y.astype(int); k = (j + 1) % TURNS; return (d[i, j] * (1 - h) + d[i, k] * h) * (1 - g) + (d[i + 1, j] * (1 - h) + d[i + 1, k] * h) * g
    ends = {n: (np.array(rig[a]), np.array(rig[b])) for n, (a, b) in ENDS.items()}; low, high = np.array(rig['pelvis']), np.array(rig['neck_01']); low[1] = high[1] = .5 * (low[1] + high[1])
    def field(p, W):  # W: dict limb -> share of each point, both sides together
        side = np.where(p[:, 0] < 0, -1., 1.); q = p * np.c_[side, np.ones((len(p), 2))]; o = np.zeros_like(p); rest = np.ones(len(p))
        for n, w in W.items():
            if n == 'still' or not w.any(): rest = rest - w; continue
            if n == 'thigh': w = w * smooth(1.00, .87, p[:, 2])  # about the hips it is the place that counts: belt, shirt and trousers hang on different bones there
            t, a, u, r = about(q, *ends[n]); g = look(T[n], t, a) * smooth(0, .02, r); g = np.where(g < 0, np.maximum(g, -.25 * r) * (smooth(1.02, .86, t) if n == 'calf' else 1), g); g = g * (1 - .55 * smooth(.35, -.35, u[:, 0])) if n == 'thigh' else g; o += (u * (g * w)[:, None]); rest = rest - w
        t, a, u, r = about(q, low, high); g = look(T['trunk'], (t + .15) / 1.13, a) * smooth(0, .03, r) * smooth(1.47, 1.36, p[:, 2]) * np.where(q[:, 0] > .15, smooth(.23, .15, q[:, 0]), 1); neck = NECK[name] * smooth(1.40, 1.47, p[:, 2]) * smooth(1.575, 1.52, p[:, 2] - .2 * np.clip(p[:, 1], -.1, .1)) * smooth(.12, .08, r)
        o += u * ((g + neck) * np.clip(rest, 0, 1))[:, None]; o[:, 0] = np.maximum(o[:, 0], -.5 * np.abs(p[:, 0]))  # no leg goes through the other
        if name in HAND and W['still'].any():  # slimmer hands: every finger towards its own bone, the palm towards its middle
            for i in np.where((q[:, 0] > .30) & (W['still'] > .3) & (q[:, 2] < 1.1) & (q[:, 2] > .5))[0]:
                best = min(((np.linalg.norm(q[i] - (a + (b - a) * (t := float(np.clip((q[i] - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1))))), tuple(a + (b - a) * t), n) for n, a, b in FINGERS), key=lambda x: x[0]); o[i] += (np.array(best[1]) - q[i]) * HAND[name] * W['still'][i] * float(smooth(0, .03, np.linalg.norm(q[i] - np.array(rig['hand_l'])) - .01))
        return o * np.c_[side, np.ones((len(p), 2))]
    FINGERS = [(f, np.array(rig[f'{f}_0{i}_l']), np.array(rig[f'{f}_0{i + 1}_l'])) for f in ('index', 'middle', 'ring', 'pinky', 'thumb') for i in (1, 2)] + [(f, np.array(rig[f'{f}_03_l']), 2 * np.array(rig[f'{f}_03_l']) - np.array(rig[f'{f}_02_l'])) for f in ('index', 'middle', 'ring', 'pinky', 'thumb')] + [('palm', np.array(rig['hand_l']), np.array(rig['middle_01_l']))]
    return field
def shares(names, B, W):  # how much of each point hangs on which limb
    g = [next((k for k in LIMBS if n.startswith(k)), 'still' if n.startswith(('hand', 'thumb', 'index', 'middle', 'ring', 'pinky', 'foot', 'ball', 'head', 'jaw', 'eye', 'lid')) else '') for n in names]; o = {k: np.zeros(len(B)) for k in (*LIMBS, 'still')}
    for c in range(4):
        for k in o: o[k] += W[:, c] * np.array([x == k for x in g])[B[:, c]]
    return o
