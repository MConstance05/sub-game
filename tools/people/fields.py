# fields.py: textures as fields over the surface: what lies under each texel (place, normal, tangent), noise in space, and heights turned into normals
from common import *
def noise(p, f, seed=0):  # soft noise in space, -1..1
    q = p * f + seed * 17.31; i = np.floor(q).astype(np.int64); t = (q - i).astype(np.float32); t = t * t * t * (t * (t * 6 - 15) + 10); o = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1): o = o + hash_(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed) * np.abs(1 - dx - t[:, 0]) * np.abs(1 - dy - t[:, 1]) * np.abs(1 - dz - t[:, 2])
    return o * 2 - 1
def hash_(x, y, z, s=0):
    h = (x * 73856093 ^ y * 19349663 ^ z * 83492791 ^ (s * 2654435 + 12345)) & 0xffffffff; h = (h ^ (h >> 13)) * 1274126177 & 0xffffffff; h = (h ^ (h >> 16)) * 668265263 & 0xffffffff; return ((h ^ (h >> 15)) & 0xffffff).astype(np.float32) / 0xffffff
def fbm(p, f, n=4, seed=0, fall=.5): return sum(noise(p, f * 2 ** k, seed + k) * fall ** k for k in range(n))
def cells(p, f, seed=0):  # distance to the nearest and the second nearest of scattered points (in cells), and the nearest one's number 0..1
    q = p * f; i = np.floor(q).astype(np.int64); a = np.full(len(p), 9., np.float32); b = a.copy(); n = np.zeros(len(p), np.float32)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = i + (dx, dy, dz); r = hash_(c[:, 0], c[:, 1], c[:, 2], seed); d = np.sqrt(sum((c[:, k] + hash_(c[:, 0], c[:, 1], c[:, 2], seed + 1 + k) - q[:, k]) ** 2 for k in range(3))).astype(np.float32)
                m = d < a; b = np.where(m, a, np.minimum(b, d)); n = np.where(m, r, n); a = np.where(m, d, a)
    return a, b, n
def bake(o, size, what, margin=0, samples=1, uv=None, dist=.12):  # what: 'pos', 'nor', 'tan' or a cycles pass such as 'AO' -> float picture h, w, 4 (alpha: covered)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    s.cycles.device = 'GPU'; s.cycles.samples = samples; s.cycles.use_denoising = False; s.cycles.filter_width = .01
    if uv: o.data.uv_layers.active = o.data.uv_layers[uv]; o.data.uv_layers[uv].active_render = True
    w, h = size if isinstance(size, tuple) else (size, size); im = bpy.data.images.new('bake', w, h, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    m = bpy.data.materials.new('bake'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = t.nodes.new('ShaderNodeOutputMaterial'); e = t.nodes.new('ShaderNodeEmission'); t.links.new(e.outputs[0], out.inputs[0]); n = t.nodes.new('ShaderNodeTexImage'); n.image = im
    if what == 'tan': g = t.nodes.new('ShaderNodeTangent'); g.direction_type = 'UV_MAP'; g.uv_map = uv or o.data.uv_layers.active.name; src = g.outputs[0]
    else: g = t.nodes.new('ShaderNodeNewGeometry'); src = g.outputs['Normal' if what == 'nor' else 'Position']
    if what.startswith('uv:'): q = t.nodes.new('ShaderNodeUVMap'); q.uv_map = what[3:]; src = q.outputs[0]
    if what.startswith('at:'): q = t.nodes.new('ShaderNodeAttribute'); q.attribute_name = what[3:]; src = q.outputs['Fac']
    if what == 'AO': a = t.nodes.new('ShaderNodeAmbientOcclusion'); a.samples = 4; a.inputs['Distance'].default_value = dist; a.only_local = True; t.links.new(a.outputs['AO'], e.inputs[0])
    else: t.links.new(src, e.inputs[0])
    old = list(o.data.materials); idx = np.empty(len(o.data.polygons), np.int32); o.data.polygons.foreach_get('material_index', idx); o.data.materials.clear(); o.data.materials.append(m); t.nodes.active = n; n.select = True; hid = o.hide_render; o.hide_render = False; active(o)
    o.data.validate()
    bpy.ops.object.bake(type='EMIT', margin=margin, use_clear=True); a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); o.hide_render = hid; o.data.materials.clear(); [o.data.materials.append(q) for q in old]; o.data.polygons.foreach_set('material_index', idx)
    return a.reshape(h, w, 4)
def mask(o, size, uv=None): a = bake(o, size, 'pos', uv=uv); return a
def spread(a, m, n=24):  # grows the pictures past the edges of the pieces, so that small copies stay clean
    a = a.copy(); m = m.copy()
    for _ in range(n):
        s = np.zeros_like(a); c = np.zeros(m.shape, np.float32)
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): q = np.roll(m, d, ax); s += np.roll(a, d, ax) * q[..., None]; c += q
        k = ~m & (c > 0); a[k] = s[k] / c[k][:, None]; m |= k
    if (~m).any():  # further out: what lies nearest, from ever smaller copies, so that no pale ground gets into the small pictures of a dark piece
        P_ = [(a * m[..., None], m.astype(np.float32))]
        while min(P_[-1][1].shape) > 1: q, w = P_[-1]; g = lambda z: z.reshape(z.shape[0] // 2, 2, z.shape[1] // 2, 2, *z.shape[2:]).sum((1, 3)); q2, w2 = g(q), g(w); P_.append((q2 / np.maximum(w2, 1e-9)[..., None] * np.minimum(w2, 1)[..., None], np.minimum(w2, 1)))
        up = None
        for q, w in P_[::-1]: full = q / np.maximum(w, 1e-9)[..., None]; up = full if up is None else np.where((w > 0)[..., None], full, up.repeat(2, 0).repeat(2, 1))
        a[~m] = up[~m]
    return a
def slope(P, N, h, m):  # normals of the surface P, N with a height h (metres) on it; h, m: pictures
    def d(a, ax):  # differences that stay on the piece
        f = np.roll(a, -1, ax) - a; b = a - np.roll(a, 1, ax); mf = m & np.roll(m, -1, ax); mb = m & np.roll(m, 1, ax); e = (lambda x: x[..., None]) if a.ndim > 2 else (lambda x: x); n = np.maximum(mf.astype(np.float32) + mb, 1); return (f * e(mf) + b * e(mb)) / e(n)
    Pu, Pv, hu, hv = d(P, 1), d(P, 0), d(h, 1), d(h, 0); det = (N * np.cross(Pu, Pv)).sum(-1); ok = np.abs(det) > 1e-14; g = (np.cross(Pv, N) * hu[..., None] + np.cross(N, Pu) * hv[..., None]) / np.where(ok, det, 1)[..., None]
    l = np.linalg.norm(g, axis=-1, keepdims=True); g = g * np.minimum(1, 1.2 / np.maximum(l, 1e-9)); n = N - g * ok[..., None]; return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
def tangent(n, N, T, hand):  # into the space of the lighter mesh
    N = N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9); T = T - N * (T * N).sum(-1, keepdims=True); T = T / np.maximum(np.linalg.norm(T, axis=-1, keepdims=True), 1e-9); B = np.cross(N, T) * hand[..., None]; return np.stack([(n * T).sum(-1), (n * B).sum(-1), (n * N).sum(-1)], -1)
def blur(a, n):  # box, three times
    for _ in range(3):
        for ax in (0, 1): c = np.cumsum(np.pad(a, [(n + 1, n) if i == ax else (0, 0) for i in range(a.ndim)], mode='edge'), ax, dtype=np.float64); L = a.shape[ax]; a = (np.take(c, range(2 * n + 1, L + 2 * n + 1), ax) - np.take(c, range(0, L), ax)) / (2 * n + 1)
    return a.astype(np.float32)
def write(path, a):  # 0..1, first row at the bottom
    h, w = a.shape[:2]; c = a.shape[2] if a.ndim > 2 else 1; im = bpy.data.images.new('w', w, h, alpha=c == 4); q = np.ones((h, w, 4), np.float32); q[..., :c if c > 1 else 3] = a if c > 1 else a[..., None] if a.ndim < 3 else a; im.pixels.foreach_set(np.clip(q, 0, 1).ravel()); im.filepath_raw = path; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)
