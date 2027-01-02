# Building blocks for the vehicles of the carrier (build.py). Everything is given in the metres and directions of the game: x to starboard, y up, z aft.
# A "piece" is what becomes one mesh: the body of a vehicle, or a wheel that many share. Parts marked `fine` go into a second mesh that is left out from far away.
import bpy, bmesh, math
from mathutils import Vector, Matrix

PIECES = {}          # name -> {'coarse': [objects], 'fine': [objects]}
state = {'piece': None, 'fine': False, 'mat': None, 'move': Matrix.Identity(4)}
GAME = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))   # from the game's directions to those of Blender


def piece(name):
    PIECES.setdefault(name, {'coarse': [], 'fine': []}); state['piece'] = name; state['fine'] = False; state['move'] = Matrix.Identity(4)


def fine(on=True): state['fine'] = on
def at(x=0, y=0, z=0, turn=0, tilt=0, roll=0): state['move'] = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Y') @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Rotation(roll, 4, 'Z')


def _done(bm, mat, bevel=0.0, seg=1, cuts=(), smooth=35):
    if bevel < (0.0095 if state['fine'] else 0.0065): bevel = 0   # too small to be seen
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(bpy.data.materials[mat])
    for c in cuts:
        m = o.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = c
    if bevel:
        m = o.modifiers.new('bevel', 'BEVEL'); m.width = bevel; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(38); m.use_clamp_overlap = True; m.miter_outer = 'MITER_SHARP'
    apply(o)
    me = o.data; me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(smooth if not bevel else 50))
    if bevel: o.modifiers.new('w', 'WEIGHTED_NORMAL').keep_sharp = True; apply(o)
    for c in cuts: bpy.data.objects.remove(c)
    o.data.transform(GAME @ state['move']); PIECES[state['piece']]['fine' if state['fine'] else 'coarse'].append(o); return o


def apply(o):
    if not o.modifiers: return
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); o.modifiers.clear(); o.data = me


def _prism(bm, pts, axis, a, b):
    put = {'x': lambda u, v, t: (t, v, u), 'y': lambda u, v, t: (u, t, v), 'z': lambda u, v, t: (u, v, t)}[axis]   # x: points are (z, y); y: (x, z); z: (x, y)
    lo = [bm.verts.new(put(u, v, a)) for u, v in pts]; hi = [bm.verts.new(put(u, v, b)) for u, v in pts]; n = len(pts)
    bm.faces.new(lo); bm.faces.new(hi)
    for i in range(n): bm.faces.new((lo[i], lo[(i + 1) % n], hi[(i + 1) % n], hi[i]))


def prism(mat, pts, axis, a, b, bevel=0.012, seg=1, cuts=(), smooth=35):
    bm = bmesh.new(); _prism(bm, pts, axis, a, b); return _done(bm, mat, bevel, seg, cuts, smooth)


def box(mat, x0, x1, y0, y1, z0, z1, bevel=0.01, seg=1, cuts=()):
    return prism(mat, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 'z', z0, z1, bevel, seg, cuts)


def cut_prism(pts, axis, a, b, mat='dark'):   # what is cut away. Its walls are as dark as the inside of a wheel arch
    bm = bmesh.new(); _prism(bm, pts, axis, a, b); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('c'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('c', me); bpy.context.scene.collection.objects.link(o); o.hide_render = True; me.materials.append(bpy.data.materials[mat]); return o


def cut_box(x0, x1, y0, y1, z0, z1): return cut_prism([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 'z', z0, z1)
def cut_disc(axis, u, v, r, a, b, n=20): return cut_prism([(u + r * math.cos(i / n * math.tau), v + r * math.sin(i / n * math.tau)) for i in range(n)], axis, a, b)


def lathe(mat, prof, at_=(0, 0, 0), axis='x', n=20, smooth=40):   # prof: (along, radius)
    bm = bmesh.new(); rings = []
    f = {'x': lambda t, r, c, s: (t, r * c, r * s), 'y': lambda t, r, c, s: (r * s, t, r * c), 'z': lambda t, r, c, s: (r * c, r * s, t)}[axis]
    for t, r in prof:
        if r < 1e-5: rings.append([bm.verts.new(Vector(f(t, 0, 0, 0)) + Vector(at_))])
        else: rings.append([bm.verts.new(Vector(f(t, r, math.cos(i / n * math.tau), math.sin(i / n * math.tau))) + Vector(at_)) for i in range(n)])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1 and len(b) == 1: continue
            if len(a) == 1: bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1: bm.faces.new((a[i], b[0], a[j]))
            else: bm.faces.new((a[i], b[i], b[j], a[j]))
    return _done(bm, mat, smooth=smooth)


def cyl(mat, at_, axis, r, a, b, n=14, chamfer=0.0, r2=None):
    r2 = r if r2 is None else r2; c = chamfer
    p = [(a, 0), (a, r - c), (a + c, r), (b - c, r2), (b, r2 - c), (b, 0)] if c else [(a, 0), (a, r), (b, r2), (b, 0)]
    return lathe(mat, p, at_, axis, n)


def tube(mat, pts, r, n=8, closed=False, caps=True):
    pts = [Vector(p) for p in pts]; bm = bmesh.new(); m = len(pts); rings = []; u = None
    for i, p in enumerate(pts):
        a = pts[i - 1] if i or closed else p; b = pts[(i + 1) % m] if i < m - 1 or closed else p; d = (b - a).normalized(); k = 1.0
        if 0 < i < m - 1 or closed:
            c = (p - a).normalized().dot((b - p).normalized()); k = 1 / max(0.5, math.sqrt((1 + c) / 2))
        if u is None: u = d.cross(Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))).normalized()
        else: u = (u - d * u.dot(d)).normalized()
        v = d.cross(u); rings.append([bm.verts.new(p + (u * math.cos(j / n * math.tau) + v * math.sin(j / n * math.tau)) * r * k) for j in range(n)])
    for i in range(m if closed else m - 1):
        a, b = rings[i], rings[(i + 1) % m]
        for j in range(n): bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
    if caps and not closed: bm.faces.new(rings[0]); bm.faces.new(rings[-1])
    return _done(bm, mat, smooth=60)


def ring(mat, at_, axis, R, r, n=12, m=5, arc=(0, 1)):   # a hoop; axis: what it turns round
    f = {'x': lambda c, s: (0, c, s), 'y': lambda c, s: (c, 0, s), 'z': lambda c, s: (c, s, 0)}[axis]; full = arc == (0, 1); k = n if full else n + 1
    return tube(mat, [Vector(at_) + Vector(f(math.cos((arc[0] + (arc[1] - arc[0]) * i / n) * math.tau), math.sin((arc[0] + (arc[1] - arc[0]) * i / n) * math.tau))) * R for i in range(k)], r, m, closed=full)


def bar(mat, a, b, w, h, bevel=0.006, up=(0, 1, 0)):   # a square beam from a to b
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); s = d.cross(Vector(up)).normalized(); u = s.cross(d); bm = bmesh.new()
    v = [[bm.verts.new(p + s * i * w / 2 + u * j * h / 2) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for p in (a, b)]
    bm.faces.new(v[0]); bm.faces.new(v[1]); [bm.faces.new((v[0][i], v[0][(i + 1) % 4], v[1][(i + 1) % 4], v[1][i])) for i in range(4)]
    return _done(bm, mat, bevel)


def words(mat, s, size, place, right, up, squeeze=1.0):   # flat letters that stand 3 mm off the plate. place: their middle; right, up: where they read to and stand
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size * 1.4; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.resolution_u = 1; c.space_character = 1.06; c.font = FONT()
    o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    r, u = Vector(right).normalized(), Vector(up).normalized(); n = r.cross(u); M = Matrix.Translation(Vector(place) + n * 0.003) @ Matrix((r * squeeze, u, n)).transposed().to_4x4()
    me.transform(M); me.materials.clear(); me.materials.append(bpy.data.materials[mat]); q = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(q)
    q.data.transform(GAME @ state['move']); PIECES[state['piece']]['fine'].append(q); return q


_font = None
def FONT():
    global _font
    if _font is None:
        import glob
        l = [f for k in ('*arrow*Bold.ttf', '*Condensed*Bold.ttf', 'DejaVuSans-Bold.ttf', '*Bold*.ttf') for f in glob.glob('/usr/share/fonts/**/' + k, recursive=True) if 'Oblique' not in f and 'Italic' not in f]
        _font = bpy.data.fonts.load(l[0]) if l else bpy.data.fonts.get('Bfont')
    return _font


def both(f):   # the same on the left and on the right
    for s in (-1, 1): f(s)
