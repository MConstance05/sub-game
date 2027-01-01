# t_looks.py: whether the shared skin could carry expressions later (nothing of this goes into the game): four looks of MakeHuman's face units (CC0) laid on each face, in clay -> pictures/base/look_<look>_<face>.jpg
from common import *; import clay, eyes, refine, shapes, time
import mh; plain = mh.target; L = DOWN + '/packs/faceunits01/targets/faceunits/'
def target(v, name, k):
    if not name.startswith('look/'): return plain(v, name, k)
    for l in open(L + name[5:] + '.target'):
        if l[0] != '#' and l.strip(): i, *q = l.split(); v[int(i)] += np.array([float(x) for x in q]) * k
mh.target = target; two = lambda n, k: {f'look/{n}Left': k, f'look/{n}Right': k}; LOOKS = dict(smile={**two('mouthSmile', .9), **two('cheekSquint', .7)}, sad={**two('mouthFrown', 1), 'look/browInnerUp': 1}, surprise={'look/browInnerUp': 1, **two('browOuterUp', 1), 'look/mouthPucker': .4}, strain={**two('browDown', 1), **two('noseSneer', .9), **two('mouthStretch', .6)})
for n, t in LOOKS.items(): shapes.FACES[n] = dict(targets=t, eye=(0, 0, 0), size=1.0, tilt=0, push=[])
people = ['none', 'broad', 'long']; looks = {n: shapes.face(n) for n in LOOKS}; faces = {n: shapes.face(n) for n in people[1:]}; names = [f'{l}_{p}' for l in LOOKS for p in people]
def both(n):
    l, p = n.split('_'); return lambda co: looks[l](co) + (faces[p](co) if p in faces else 0)
fields = {n: both(n) for n in names}
empty(); D = take('hair', 'skin', 'skeleton', 'lashes', 'brows'); o, rig = D['skin'], D['skeleton']
import bmesh; b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[f for f in b.faces if f.calc_center_median().z < 1.42], context='FACES'); b.to_mesh(o.data); b.free()
for s in ('_l', '_r'):
    at = rig.data.bones['eye' + s].head_local; k = 1 if s == '_l' else -1; D['eye' + s] = eyes.eye('eye' + s, at, k); D['soc' + s] = eyes.socket('soc' + s, at, k)
bpy.context.view_layer.update(); D.pop('lashes').hide_render = True; D.pop('brows').hide_render = True; refine.lay([q for q in D.values() if q.type == 'MESH'], rig); base = {n: verts(q) for n, q in D.items() if q.type == 'MESH'}
g, w, k_ = clay.mat('grey', (.42, .42, .42), .6), clay.mat('white', (.62, .62, .62), .25), clay.mat('k', (.3, .3, .3), .5); [q.data.materials.clear() or q.data.materials.append(g if n == 'skin' else w if n.startswith('eye') else k_) for n, q in D.items() if q.type == 'MESH']
clay.setup((700, 860), samples=32, key=-40)
for n in names:
    t = time.time()
    for m, co in base.items(): D[m].data.vertices.foreach_set('co', ((co + (fields[n](co) if n in fields else 0)) @ np.linalg.inv(np.array(D[m].matrix_world))[:3, :3].T + np.linalg.inv(np.array(D[m].matrix_world))[:3, 3]).ravel()); D[m].data.update()
    print(n, round(time.time() - t, 1), 's')
    clay.shot(PICS + f'/base/look_{n}.jpg', (0, -.055, 1.645), .150, 20, 0)
