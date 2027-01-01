# t_pv.py <name> <file:obj,obj;file:obj> <x,y,z,r,az,el> ...: quick clay pictures side by side
from common import *
import clay
A = args(); empty(); K = []
for q in A[1].split(';'):
    f, o = q.split(':'); d = take(f, *o.split(',')); K += [x for x in d.values() if x.type == 'MESH']
C = dict(trousers=(.12, .15, .25), boots=(.06, .06, .06), vest=(.05, .25, .12), jersey=(.1, .5, .2), body=(.5, .35, .28), gloves=(.4, .3, .2), belt=(.15, .15, .1), helmet=(.4, .4, .35))
for o in K:
    for m in list(o.modifiers): o.modifiers.remove(m)
    o.parent = None; o.hide_render = False; o.data.materials.clear(); c = next((v for k, v in C.items() if o.name.startswith(k)), (.45, .45, .45)); o.data.materials.append(clay.mat(o.name, c)); o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
W = 760; clay.setup((W, W), samples=16, bg=(.25, .27, .3)); P = []
for i, v in enumerate(A[2:]): x, y, z, r, az, el = map(float, v.split(',')); p = f'{PICS}/{A[0]}_{i}.jpg'; clay.shot(p, (x, y, z), r, az, el); P.append(p)
import fields as f; I = []
for p in P: im = bpy.data.images.load(p); a = np.empty(W * W * 4, np.float32); im.pixels.foreach_get(a); I.append(a.reshape(W, W, 4))
im = bpy.data.images.new('s', W * len(I), W); im.pixels.foreach_set(np.concatenate(I, 1).ravel()); im.filepath_raw = f'{PICS}/{A[0]}.png'; im.file_format = 'PNG'; im.save()
for p in P: os.remove(p)
