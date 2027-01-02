# Quick pictures of the vehicles as build.py left them:  python3 preview.py <out folder> <vehicle> [az:el[:zoom] ...] [--clay] [--load load_bombs]
import bpy, sys, os, json, math
from mathutils import Matrix, Vector
bpy.ops.wm.read_factory_settings(use_empty=True); d, what = sys.argv[1], sys.argv[2]; views = [a for a in sys.argv[3:] if ':' in a] or ['-35:18', '145:20']; clay = '--clay' in sys.argv
bpy.ops.import_scene.gltf(filepath=os.path.join(d, 'vehicles.glb')); plan = json.load(open(os.path.join(d, 'plan.json'))); S = bpy.context.scene; all_ = {o.name: o for o in S.objects}; G = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.5, .5, .5, 1)
if not clay:
    for f, s, c in (('colour', 'Base Color', 'sRGB'), ('rough', 'Roughness', 'Non-Color')): i = m.node_tree.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(os.path.join(d, f + '.png')); i.image.colorspace_settings.name = c; m.node_tree.links.new(i.outputs[0], b.inputs[s])
glass = bpy.data.materials.new('g'); glass.use_nodes = True; g = glass.node_tree.nodes['Principled BSDF']; g.inputs['Base Color'].default_value = (.05, .1, .11, 1); g.inputs['Roughness'].default_value = .05; g.inputs['Alpha'].default_value = .35
keep = []
def put(n, M=Matrix.Identity(4)):
    for k in (n, n + '_fine'):
        if k in all_: o = bpy.data.objects.new('k', all_[k].data); S.collection.objects.link(o); o.matrix_world = M @ all_[k].matrix_world; o.data.materials.clear(); o.data.materials.append(glass if k == 'crane_glass' else m); keep.append(o)
put(what)
for k, x, y, z, w in plan['wheels'].get(what, []): put(k, G @ Matrix.Translation((x, y, z)) @ (Matrix.Rotation(math.pi, 4, 'Y') if x < 0 else Matrix.Identity(4)) @ Matrix.Diagonal((w, 1, 1, 1)) @ G.inverted())
if what == 'crane': put('crane_glass'); put('hook', G @ Matrix.Translation(plan['hook']) @ G.inverted())
if what == 'tug': put('towbar', G @ Matrix.Translation((0, 0, 2.7)) @ G.inverted())
if '--load' in sys.argv: put(sys.argv[sys.argv.index('--load') + 1])
for o in all_.values(): bpy.data.objects.remove(o)
P = [o.matrix_world @ Vector(c) for o in keep for c in o.bound_box]; lo = Vector(map(min, *P)); hi = Vector(map(max, *P)); mid = (lo + hi) / 2; R = (hi - lo).length / 2
me = bpy.data.meshes.new('f'); me.from_pydata([(-50, -50, 0), (50, -50, 0), (50, 50, 0), (-50, 50, 0)], [], [(0, 1, 2, 3)]); f = bpy.data.objects.new('f', me); S.collection.objects.link(f); fm = bpy.data.materials.new('f'); fm.use_nodes = True; fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.06, .065, .07, 1); me.materials.append(fm)
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.6; s.angle = .01; so = bpy.data.objects.new('s', s); S.collection.objects.link(so); so.rotation_euler = (math.radians(48), math.radians(12), math.radians(-35))
c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); S.collection.objects.link(co); S.camera = co; c.angle = math.radians(30); S.render.engine = 'CYCLES'; S.cycles.samples = 20; S.cycles.use_denoising = True; S.render.resolution_x, S.render.resolution_y = 1100, 720; S.view_settings.view_transform = 'Standard'
for v in views:
    a = [float(q) for q in v.split(':')]; az, el, zoom = math.radians(a[0]), math.radians(a[1]), (a[2] if len(a) > 2 else 1); t = mid if len(a) < 6 else G @ Vector(a[3:6]); D = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el))); co.location = t + D * R * 3.3 * zoom; co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = os.path.join(d, f"{what}_{v.replace(':', '_')}.png"); bpy.ops.render.render(write_still=True)
