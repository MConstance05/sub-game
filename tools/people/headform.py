# headform.py: the head as a field of distances from its middle, and domes laid over it: what every helmet, hard hat and cap is made on. Opens skin.blend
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
def on(u, v, off=0): d = dirs(np.array(u), np.array(v)); r = look(HULL, u, v) + .0125 + off; return C + d * r
def normal(u, v): e = 1e-3; a = on(u + e, v) - on(u - e, v); b = on(u, v + e) - on(u, v - e); n = np.cross(b, a); n /= np.linalg.norm(n); return n if n @ dirs(np.array(u), np.array(v)) > 0 else -n
