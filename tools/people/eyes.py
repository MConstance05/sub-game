# eyes.py: one eyeball with the bulge of the cornea and its picture (painted here): eye(side) -> object, facing -y about the bone's head
from common import *
R, IRIS, CORNEA = .0123, .0058, .0079
def picture(size=512, colour=((.215, .235, .225), (.265, .235, .175)), seed=3, path=WORK + '/eye.png'):  # seen from the front, 24 mm across, sRGB
    rng = np.random.default_rng(seed); y, x = np.mgrid[0:size, 0:size]; x = (x + .5) / size * 2 - 1; y = (y + .5) / size * 2 - 1; r = np.hypot(x, y) * .012; a = np.arctan2(y, x)
    def ring(n, f): t = np.linspace(0, 2 * np.pi, n, False); v = sum(rng.normal() / k ** f * np.cos(k * t + rng.uniform(0, 7)) for k in range(1, n // 3)); return (v - v.mean()) / v.std()
    N = 1440; wob = ring(N, .55); fib = ring(N, .05); fib2 = ring(N, .15); at = lambda v, da=0: np.interp((a + da) % (2 * np.pi), np.linspace(0, 2 * np.pi, N, False), v, period=2 * np.pi)
    t = np.clip((r - .0016) / (IRIS - .0016), 0, 1); f = at(fib, .05 * np.sin(t * 9)) * (1 - t) + at(fib2, .04 * np.sin(t * 7 + 2)) * t
    outer, inner = (np.array(c) for c in colour); collar = smooth(.62, .18, t + .05 * at(wob)); ir = outer * (1 - collar[..., None]) + inner * collar[..., None]
    ir = ir * (1 + .26 * np.clip(f, -2, 2.5))[..., None]; ir *= (1 - .35 * np.exp(-((t - .36 - .03 * at(wob)) / .05) ** 2))[..., None]; ir *= (1 - .72 * smooth(.76, 1.0, t))[..., None]; ir *= (1 + .35 * smooth(.3, -.9, y * .012 / IRIS))[..., None]  # light gathered low in the iris
    pup = smooth(.00165 + .00004 * at(wob), .00140, r); ir *= (1 - pup)[..., None]
    red = np.zeros_like(r)  # veins, creeping in from the corners
    for _ in range(60):
        b = rng.choice([0, np.pi]) + rng.normal(0, .55); q = .0122; px, py = np.cos(b) * q, np.sin(b) * q; d = b + np.pi + rng.normal(0, .3); w = rng.uniform(.00003, .00007)
        for _ in range(rng.integers(15, 60)):
            if np.hypot(px, py) < IRIS * 1.18: break
            i, j = int((px / .012 + 1) / 2 * size), int((py / .012 + 1) / 2 * size); c = int(4)
            if c < i < size - c and c < j < size - c: s_ = np.s_[j - c:j + c + 1, i - c:i + c + 1]; red[s_] = np.maximum(red[s_], .42 * np.exp(-((x[s_] * .012 - px) ** 2 + (y[s_] * .012 - py) ** 2) / (2 * w * w)))
            d += rng.normal(0, .28); px += np.cos(d) * .00006; py += np.sin(d) * .00006
    e = np.clip(np.abs(x), 0, 1); scl = np.array((.60, .565, .535)) * (1 - .10 * smooth(.45, 1, e))[..., None] * np.array((1, 1, 1)); scl = scl * (1 - np.array((.02, .10, .12)) * smooth(.5, 1, e)[..., None]); scl = scl * (1 - np.array((.06, .42, .42)) * red[..., None])
    k = smooth(IRIS * 1.07, IRIS * .93, r)[..., None]; c = np.clip(scl * (1 - k) + ir * k, 0, 1); u_ = np.clip((x + 1) / 2 / .12, 0, 1); pt = (x < -.75) & (y < -.75); g_ = smooth(.05, .85, u_)[..., None]; tm = (x > .75) & (y < -.75); tu = (x + 1) / 2; tk = np.where((tu < .915)[..., None], np.array((.70, .635, .52)), np.where((tu < .96)[..., None], np.array((.50, .20, .175)), np.array((.48, .215, .19)))); c = np.where(tm[..., None], tk, c); c = np.where(pt[..., None], np.array((.66, .56, .52)) * (1 - g_) + np.array((.50, .235, .20)) * g_, c)  # low on the left: from the white of the eye to flesh, for the corners
    im = bpy.data.images.new('eye', size, size); im.pixels = np.dstack([c, np.ones_like(r)]).astype(np.float32).ravel(); im.filepath_raw = path; im.file_format = 'PNG'; im.save(); return im
def socket(name, at, side):  # flesh behind the ball: closes the corners, with the pink caruncle at the nose
    V, F, U = [], [], []; n = 28; Z = .0088  # rows of [distance to the side, depth], close along the ball where it comes out, then outwards
    for r_, d_ in ((.0092, -.0074), (.0108, -.0062), (.0120, -.0054), (.0134, -.0046), (.0156, -.0036)):
        for i in range(n):
            a = 2 * math.pi * i / n; nose = max(-math.cos(a) * side, 0); V.append((r_ * math.cos(a), d_ - .0016 * nose * float(smooth(.0105, .0150, r_)) + (.0022 + .0030 * float(smooth(.0125, .0160, r_))) * (1 - nose), Z * math.sin(a) * r_ / .0156)); U.append((.012 + .10 * float(np.clip((r_ * abs(math.cos(a)) - (.0112 if nose else .0143)) / .0030, 0, 1)), .06))
    F = [(k * n + i, k * n + n + i, k * n + n + (i + 1) % n, k * n + (i + 1) % n) for k in range(4) for i in range(n)]; m = bpy.data.meshes.new(name); m.from_pydata(V, [], F); u = m.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', [c for l in m.loops for c in U[l.vertex_index]]); m.polygons.foreach_set('use_smooth', [True] * len(F)); o = link(bpy.data.objects.new(name, m)); o.location = at; return o
def eye(name, at, side=1, seg=24, rings=(0, .0011, .0022, .0034, .0047, .0058, .0068, .0082, .0098, .0113, .01225)):  # rings: distance from the axis
    V, F, U = [], [], []; hx = lambda r: math.sqrt(R * R - r * r)
    def depth(r):  # the ball, and the cornea standing on it, joined softly at the limbus
        b = hx(r); c0 = hx(IRIS) - math.sqrt(CORNEA ** 2 - IRIS ** 2); c = c0 + math.sqrt(max(0, CORNEA ** 2 - r * r)); s = .0002; return b + s * math.log1p(math.exp((c - b) / s)) - s * math.log(2) if r < .0085 else b
    for r in rings:
        for i in range(1 if r == 0 else seg): a = 2 * math.pi * i / seg; p = (r * math.cos(a), -depth(r), r * math.sin(a)); U.append((p[0] / .024 + .5, p[2] / .024 + .5)); out = p[0] * side; V.append((p[0] * (1 + .17 * float(smooth(.0076, .0123, out))), p[1], p[2]))  # drawn out a little to the temple, so that the white runs into the corner without a step
    for i in range(seg): F.append((0, 1 + i, 1 + (i + 1) % seg))
    for k in range(1, len(rings) - 1):
        for i in range(seg): a, b = 1 + (k - 1) * seg, 1 + k * seg; j = (i + 1) % seg; F.append((a + i, b + i, b + j, a + j))
    m = bpy.data.meshes.new(name); m.from_pydata(V, [], F); u = m.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', [c for l in m.loops for c in U[l.vertex_index]]); m.polygons.foreach_set('use_smooth', [True] * len(F)); o = link(bpy.data.objects.new(name, m)); o.location = at; return o
