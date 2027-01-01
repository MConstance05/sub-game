# mouth.py: teeth, gums and tongue as one piece, painted from the corner of the eye's picture (eyes.py). Upper ones hang on the head, lower ones and the tongue on the jaw
from common import *
TOOTH, GUM, TONGUE = (.892, .06), (.938, .06), (.982, .06)  # u, v in the picture
def make():
    V, F, U, B = [], [], [], []
    def add(rows, uv, bone, wrap=True, caps=(True, True)):
        at = len(V); n = len(rows[0]); m = len(rows)
        for i, r in enumerate(rows): V.extend(tuple(p) for p in r); U.extend([uv(i) if callable(uv) else uv] * n); B.extend([bone] * n)
        for i in range(m - 1):
            for j in range(n if wrap else n - 1): k = (j + 1) % n; F.append((at + i * n + j, at + i * n + k, at + i * n + n + k, at + i * n + n + j))
        if caps[0]: F.append(tuple(at + j for j in range(n))[::-1])
        if caps[1]: F.append(tuple(at + (m - 1) * n + j for j in range(n)))
    def arch(front, w=.0275, back=.050):  # places along the row of teeth by length from the middle
        t = np.linspace(0, math.pi / 2, 200); x = w * np.sin(t); y = front + back * (1 - np.cos(t)); s = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]
        def at(q): a = abs(q); xx, yy = np.interp(a, s, x), np.interp(a, s, y); e = .0004; d = np.array((np.interp(a + e, s, x) - np.interp(a - e, s, x), np.interp(a + e, s, y) - np.interp(a - e, s, y))); d /= np.linalg.norm(d); g = 1 if q >= 0 else -1; return np.array((xx * g, yy)), np.array((d[0], d[1] * g)), np.array((d[1] * g, -d[0]))  # place, along, out
        return at
    for up, front, edge, wide, tall, deep in ((1, -.1485, 1.5962, (.0086, .0068, .0076, .0070, .0068, .0098, .0092), (.0098, .0084, .0094, .0080, .0074, .0068, .0062), (.0062, .0060, .0070, .0082, .0086, .0104, .0100)), (-1, -.1452, 1.5950, (.0054, .0060, .0068, .0070, .0072, .0106, .0098), (.0088, .0090, .0098, .0082, .0074, .0066, .0062), (.0058, .0060, .0070, .0076, .0082, .0100, .0098))):
        at = arch(front, .0275 if up > 0 else .0255); bone = 'head' if up > 0 else 'jaw'; far = 0
        for sd in (1, -1):
            q = 0
            for i, (w, h, d) in enumerate(zip(wide, tall, deep)):
                c, a, out = at(sd * (q + w / 2)); q += w + .0001; rows = []; lift = (.0005 if i == 1 else 0) + .00015 * math.sin(i * 7.3 + sd) + .0042 * (q / .045) ** 1.5
                for t, kw, kd in ((0, .72, .20 if i < 3 else .70), (.04, .90, .34 if i < 3 else .88), (.14, .985, .52 if i < 3 else .97), (.35, 1.0, .74 if i < 3 else 1), (.60, .97, .90 if i < 3 else 1), (.85, .91, .98), (1.12, .84, 1)):
                    n = 14; an = np.arange(n) / n * 2 * np.pi; f = (np.abs(np.cos(an)) ** 3.4 + np.abs(np.sin(an)) ** 3.4) ** (-1 / 3.4); u_, v_ = np.cos(an) * f * w / 2 * kw * .985, np.sin(an) * f * d / 2 * kd; back = d / 2 * kd + .0004 + .0005 * (1 - t) ** 3; zz = edge + up * (lift + t * h); rows.append([(c[0] + a[0] * p + out[0] * (r - back), c[1] + a[1] * p + out[1] * (r - back), zz) for p, r in zip(u_, v_)])
                add(rows if up > 0 else [r[::-1] for r in rows], TOOTH, bone)
            far = max(far, q)
        L = np.linspace(-far, far, 61); n = 10; rows = []
        for l in L:
            c, a, out = at(l); i = min(6, int(np.searchsorted(np.cumsum(wide), abs(l)))); m_ = np.cumsum((0,) + wide); k = (abs(l) - m_[i]) / wide[i]; scal = abs(2 * min(max(k, 0), 1) - 1) ** 2; h = tall[i]; ring = []
            for t in range(n): b = 2 * math.pi * t / n; r = -.0040 + .0056 * math.cos(b); zz = edge + up * (h + .0045 - .0022 * scal + .0062 * math.sin(b)); ring.append((c[0] + out[0] * r, c[1] + out[1] * r, zz))
            rows.append(ring if up > 0 else ring[::-1])
        add(rows, GUM, bone)
    rows = []  # tongue
    for t in np.linspace(0, 1, 17) ** 1.7:
        y = -.1375 + .070 * t; w = .0195 * math.sqrt(max(.002, 1 - (1 - min(1, t / .42)) ** 2)); h = .0060 * math.sqrt(max(.01, 1 - (1 - min(1, t / .30)) ** 2)); z = 1.5865 + .0065 * math.sin(math.pi * min(1, t * .75)); a = np.arange(16) / 16 * 2 * np.pi; rows.append([(math.cos(b) * w, y, z + math.sin(b) * h - (.0016 * math.exp(-(math.cos(b) / .25) ** 2) if math.sin(b) > 0 else 0)) for b in a])
    add(rows, TONGUE, 'jaw')
    m = bpy.data.meshes.new('mouth'); m.from_pydata(V, [], F); u = m.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', [c for l in m.loops for c in U[l.vertex_index]]); m.polygons.foreach_set('use_smooth', [True] * len(F))
    import bmesh; b = bmesh.new(); b.from_mesh(m); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(m); b.free(); o = link(bpy.data.objects.new('mouth', m))
    for k in ('head', 'jaw'): o.vertex_groups.new(name=k).add([i for i, q in enumerate(B) if q == k], 1., 'REPLACE')
    return o
