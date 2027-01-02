# Makes the vehicles of the carrier:  python3 build.py <out folder> [--size 2048] [--samples 24] [--no-bake] [--look]
# Needs `pip install bpy` (Blender as a module) and nothing else. Writes vehicles.glb (not packed yet), colour.png and rough.png. See README.md.
import bpy, sys, os, math, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.read_factory_settings(use_empty=True)
import shapes, paint, models
from mathutils import Matrix

arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
out, size, samples, t0 = sys.argv[1], arg('--size', 2048), arg('--samples', 24), time.time(); os.makedirs(out, exist_ok=True)
S = bpy.context.scene; paint.make(); models.all_()


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    if '--count' in sys.argv: c = {}; [c.__setitem__(k, c.get(k, 0) + 1) for k in (o.data.materials[f.material_index].name for f in o.data.polygons)]; print(name, dict(sorted(c.items(), key=lambda q: -q[1])[:7]))
    o.name = o.data.name = name; return o


done = {}
for name, p in shapes.PIECES.items():
    for k in ('coarse', 'fine'):
        if p[k]: done[name + ('_fine' if k == 'fine' else '')] = join(p[k], name + ('_fine' if k == 'fine' else ''))
count = {n: sum(len(f.vertices) - 2 for f in o.data.polygons) for n, o in done.items()}
for n in sorted({n.removesuffix('_fine') for n in done}): print(f"{n:14} {count.get(n, 0):6} + {count.get(n + '_fine', 0):6}")
of = lambda b: count[b] + count.get(b + '_fine', 0)
for b, w in models.WHEELS.items(): print('whole', b, of(b) + sum(of(x[0]) for x in w))

# One map of all of them, every part at the same scale. Letters need none of their own: a point each is enough
bpy.ops.object.select_all(action='DESELECT'); flat = [o for o in done.values() if o.name != 'crane_glass']
for o in flat:
    o.select_set(True); o.data.uv_layers.new(name='UVMap') if not o.data.uv_layers else None
bpy.context.view_layer.objects.active = flat[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.3, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
# less room for what is hardly looked at: letters, the underside, ropes, tyres. More for the small tractor than for the great crane
LESS = {'dark': 0.5, 'rubber': 0.6, 'nonskid': 0.75, 'black': 0.5}
OWN = {'crane': 0.55, 'crane_fine': 0.5, 'hook': 0.5, 'wheel_crane': 0.5, 'wheel_crane_fine': 0.5, 'tug': 1.2, 'load_bombs': 0.7, 'load_missiles': 0.6, 'fire_truck': 0.85, 'fire_truck_fine': 0.7}
for o in flat:
    uv = o.data.uv_layers.active.data; names = [m.name for m in o.data.materials]; k0 = OWN.get(o.name, 1.0)
    for f in o.data.polygons:
        k = k0 * LESS.get(names[f.material_index], 1.0) * (0.35 if f.normal.z < -0.7 else 1.0)   # the underside is hardly looked at
        for i in f.loop_indices: uv[i].uv *= k


def islands(o):   # lists of faces that hang together on the map
    me = o.data; uv = me.uv_layers.active.data; top = list(range(len(me.polygons))); edge = {}
    def root(a):
        while top[a] != a: top[a] = top[top[a]]; a = top[a]
        return a
    for f in me.polygons:
        l = list(f.loop_indices)
        for i, a in enumerate(l):
            c = l[(i + 1) % len(l)]; k = frozenset(((me.loops[a].vertex_index, round(uv[a].uv.x, 5), round(uv[a].uv.y, 5)), (me.loops[c].vertex_index, round(uv[c].uv.x, 5), round(uv[c].uv.y, 5))))
            if k in edge: top[root(f.index)] = root(edge[k])
            else: edge[k] = f.index
    l = {}; [l.setdefault(root(i), []).append(i) for i in range(len(top))]; return l.values()


SHAPE = 'CONVEX'   # how closely the pieces lie on the picture
def pack():
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in flat]; bpy.context.view_layer.objects.active = flat[0]
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=3.0 / 2048, shape_method=SHAPE); bpy.ops.object.mode_set(mode='OBJECT')


# As many points to the metre on all of them, a few more on the tractors, of which there are most, and fewer on the large crane
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in flat]; bpy.context.view_layer.objects.active = flat[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
for o in flat:
    k = 1.35 if o.name.startswith(('tug', 'wheel_tug')) else 0.8 if o.name.startswith(('crane', 'wheel_crane')) else 1.1 if o.name.startswith('fire') else 0.9
    for l in islands(o):   # nobody looks at what faces the deck
        q = [o.data.polygons[f] for f in l]; area = sum(f.area for f in q) or 1; low = sum(f.normal.z * f.area for f in q) / area < -0.8
        for f in q:
            for i in f.loop_indices: o.data.uv_layers.active.data[i].uv = o.data.uv_layers.active.data[i].uv * (k * (0.35 if low else 1))
sheet = paint.swatches(); flat.append(sheet); named = list(paint.LOOK); small = {}
for o in flat[:-1]: small[o.name] = set()
for turn in range(2):   # what is thinner than five points gives up its place, the rest grows into it
    for o in flat: [setattr(f, 'select', f.index not in small.get(o.name, ())) for f in o.data.polygons]
    if turn == 0: [d.uv.__imul__(0.02) for d in sheet.data.uv_layers.active.data]
    pack()
    if turn == 1: break
    for o in flat[:-1]:
        uv = o.data.uv_layers.active.data
        for l in islands(o):
            p = [uv[i].uv for f in l for i in o.data.polygons[f].loop_indices]; w, h = (max(q[a] for q in p) - min(q[a] for q in p) for a in (0, 1)); kind = o.data.materials[o.data.polygons[l[0]].material_index].name
            area = 0
            for f in l: r = [uv[i].uv for i in o.data.polygons[f].loop_indices]; area += abs(sum(r[i - 1].x * q.y - q.x * r[i - 1].y for i, q in enumerate(r))) / 2
            if kind == 'hazard': continue
            if area / max(w, h, 1e-9) * 2048 < 5 or min(w, h) * 2048 < 6 or max(w, h) * 2048 < 11 or kind.startswith('ink') or (kind in ('rope', 'chain', 'strap', 'hose') and min(w, h) * 2048 < 12): small[o.name].update(l)
late = []; suv = sheet.data.uv_layers.active.data; spotted = {}
for i, n in enumerate(named): spotted[n] = sum((suv[k].uv for k in sheet.data.polygons[i].loop_indices), suv[0].uv * 0) / 4
for o in flat[:-1]:
    uv = o.data.uv_layers.active.data
    for f in small[o.name]:
        q = o.data.polygons[f]
        late.append((o, list(q.loop_indices), spotted[o.data.materials[q.material_index].name].copy()))
        for i in q.loop_indices: uv[i].uv = (-1, -1)
print('small', {n: len(s) for n, s in small.items()})
print('map', round(time.time() - t0), 's')

# Everything stands apart on a floor with its wheels on, so that the dark corners fall where they do in the game
where = {n: Matrix.Translation((i * 14.0, 0, 0)) for i, n in enumerate(['tug', 'fire_truck', 'forklift', 'cart_power', 'trailer', 'crane'])}
spare = {n: Matrix.Translation((i * 5.0, 40, 3)) for i, n in enumerate([n for n in done if n.removesuffix('_fine') not in where])}
def base(n): return n.removesuffix('_fine')
for n, o in done.items(): o.matrix_world = where[base(n)] if base(n) in where else Matrix.Translation(spare[base(n)].translation) if base(n) in spare else spare[n]
if 'crane_glass' in done: done['crane_glass'].matrix_world = where['crane'];  done['crane_glass'].hide_render = True
def spot(w): k, x, y, z, wide = w; return shapes.GAME @ Matrix.Translation((x, y, z)) @ (Matrix.Rotation(math.pi, 4, 'Y') if x < 0 else Matrix.Identity(4)) @ Matrix.Diagonal((wide, 1, 1, 1)) @ shapes.GAME.inverted()
extra = []
for b, ws in models.WHEELS.items():
    for w in ws:
        for n in (w[0], w[0] + '_fine'):
            if n in done: o = bpy.data.objects.new('x', done[n].data); S.collection.objects.link(o); o.matrix_world = where[b] @ spot(w); extra.append(o)
me = bpy.data.meshes.new('floor'); me.from_pydata([(-20, -20, 0), (120, -20, 0), (120, 20, 0), (-20, 20, 0)], [], [(0, 1, 2, 3)]); S.collection.objects.link(bpy.data.objects.new('floor', me))

if '--no-bake' not in sys.argv:
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = samples; S.cycles.use_denoising = False; S.render.bake.margin = 6; S.render.bake.margin_type = 'EXTEND'; S.render.bake.use_clear = True; S.view_settings.view_transform = 'Standard'
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in flat]; bpy.context.view_layer.objects.active = flat[0]; sheet.location = (0, 60, 5)
    for which, name, k, n in (('COLOUR', 'colour', 1, samples), ('ROUGH', 'rough', 2, max(4, samples // 4))):
        im = bpy.data.images.new(name, size // k, size // k); im.colorspace_settings.name = 'sRGB' if k == 1 else 'Non-Color'; paint.use(which); S.cycles.samples = n
        for m in bpy.data.materials:
            if m.node_tree and 'INTO' in m.node_tree.nodes: q = m.node_tree.nodes['INTO']; q.image = im; m.node_tree.nodes.active = q
        bpy.ops.object.bake(type='EMIT'); im.filepath_raw = os.path.join(out, name + '.png'); im.file_format = 'PNG'; im.save(); print(name, round(time.time() - t0), 's')

for o in flat[:-1]:   # every piece a point smaller than its place, so that the one beside it never shines in at the edge
    uv = o.data.uv_layers.active.data
    for l in islands(o):
        if l[0] in small[o.name]: continue
        q = [i for f in l for i in o.data.polygons[f].loop_indices]
        for a in (0, 1): lo, hi = min(uv[i].uv[a] for i in q), max(uv[i].uv[a] for i in q); k = max(0.5, 1 - 2.2 / 2048 / max(hi - lo, 1e-9)); m = (lo + hi) / 2; [uv[i].uv.__setitem__(a, m + (uv[i].uv[a] - m) * k) for i in q]
for o, l, at in late:
    uv = o.data.uv_layers.active.data
    for i in l: uv[i].uv = at
# For the game: every piece at its own origin with one material
for o in extra: bpy.data.objects.remove(o)
one = bpy.data.materials.new('vehicle'); pane = bpy.data.materials.new('glass')
for n, o in done.items():
    o.matrix_world = Matrix.Identity(4); o.data.materials.clear(); o.data.materials.append(pane if n == 'crane_glass' else one); [setattr(f, 'material_index', 0) for f in o.data.polygons]
    while o.data.color_attributes: o.data.color_attributes.remove(o.data.color_attributes[0])
bpy.data.objects.remove(bpy.data.objects['floor']); bpy.data.objects.remove(sheet)
S['wheels'] = json.dumps(models.WHEELS); S['hook'] = json.dumps(models.HOOK_AT)
bpy.ops.export_scene.gltf(filepath=os.path.join(out, 'vehicles.glb'), export_format='GLB', export_yup=True, export_materials='EXPORT', export_extras=True, export_apply=False, export_animations=False)
json.dump({'wheels': models.WHEELS, 'hook': models.HOOK_AT}, open(os.path.join(out, 'plan.json'), 'w')); print('done', round(time.time() - t0), 's')
