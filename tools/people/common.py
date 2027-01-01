# common.py: where things are, and small helpers for all steps. Blender 5.3, run through run.sh
import bpy, os, sys, json, math
import numpy as np
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(__file__))
STORE = os.environ.get('PEOPLE_STORE') or os.path.abspath(os.path.join(HERE, '../../../../people'))  # downloads, .blend files and pictures: outside the repository
DOWN, WORK, PICS = (os.path.join(STORE, d) for d in ('downloads', 'work', 'pictures'))
BUNDLE = os.path.join(DOWN, 'basemesh/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend')
for d in (WORK, PICS): os.makedirs(d, exist_ok=True)

def args(): return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def empty(): bpy.ops.wm.read_factory_settings(use_empty=True)
def load(name): bpy.ops.wm.open_mainfile(filepath=os.path.join(WORK, name + '.blend'), use_scripts=False)
def save(name): bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, name + '.blend'), compress=True)
def link(o, col=None): (col or bpy.context.scene.collection).objects.link(o); return o
def take(name, *objs):  # objects of another working file, as copies
    with bpy.data.libraries.load(os.path.join(WORK, name + '.blend')) as (a, b): b.objects = [n for n in a.objects if not objs or n in objs]
    for o in b.objects: link(o)
    return {o.name: o for o in b.objects}
def verts(o, world=True):
    m = o.data; a = np.empty(len(m.vertices) * 3); m.vertices.foreach_get('co', a); a = a.reshape(-1, 3)
    if world: M = np.array(o.matrix_world); a = a @ M[:3, :3].T + M[:3, 3]
    return a
def put(o, co): o.data.vertices.foreach_set('co', np.asarray(co, float).ravel()); o.data.update()
def normals(o): m = o.data; a = np.empty(len(m.vertices) * 3); m.vertex_normals.foreach_get('vector', a); return a.reshape(-1, 3)
def edges(o): m = o.data; a = np.empty(len(m.edges) * 2, int); m.edges.foreach_get('vertices', a); return a.reshape(-1, 2)
def apply(o):  # the shape after all modifiers, as a mesh of its own
    d = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(d), preserve_all_data_layers=True, depsgraph=d); o.modifiers.clear(); o.data = m; return o
def active(o):
    for q in bpy.context.selected_objects: q.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o; return o
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def geodesic(n, E, co, start, limit=1e9):  # along the edges
    import heapq
    near = [[] for _ in range(n)]; L = np.linalg.norm(co[E[:, 0]] - co[E[:, 1]], axis=1)
    for (a, b), l in zip(E, L): near[a].append((b, l)); near[b].append((a, l))
    d = np.full(n, np.inf); h = []
    for s in np.atleast_1d(start): d[s] = 0; h.append((0., int(s)))
    heapq.heapify(h)
    while h:
        q, i = heapq.heappop(h)
        if q > d[i] or q > limit: continue
        for j, l in near[i]:
            if q + l < d[j]: d[j] = q + l; heapq.heappush(h, (q + l, j))
    return d
