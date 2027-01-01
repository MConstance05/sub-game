# t_faces.py [names]: the faces side by side in clay, without hair or colour -> pictures/base/face_<name>_<view>.jpg
from common import *; import clay, eyes, refine, shapes, time
names = args() or ['none', *shapes.FACES]; fields = {n: shapes.face(n) for m in names for n in m.split('+') if n != 'none'}  # broad+full: one laid over the other, broad*.5+long*.5: mixed
empty(); D = take('hair', 'skin', 'skeleton', 'lashes', 'brows'); o, rig = D['skin'], D['skeleton']
import bmesh; b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.delete(b, geom=[f for f in b.faces if f.calc_center_median().z < 1.42], context='FACES'); b.to_mesh(o.data); b.free()
for s in ('_l', '_r'):
    at = rig.data.bones['eye' + s].head_local; k = 1 if s == '_l' else -1; D['eye' + s] = eyes.eye('eye' + s, at, k); D['soc' + s] = eyes.socket('soc' + s, at, k)
bpy.context.view_layer.update(); D.pop('lashes').hide_render = True; D.pop('brows').hide_render = True; refine.lay([q for q in D.values() if q.type == 'MESH'], rig); base = {n: verts(q) for n, q in D.items() if q.type == 'MESH'}
g, w, k_ = clay.mat('grey', (.42, .42, .42), .6), clay.mat('white', (.62, .62, .62), .25), clay.mat('k', (.3, .3, .3), .5); [q.data.materials.clear() or q.data.materials.append(g if n == 'skin' else w if n.startswith('eye') else k_) for n, q in D.items() if q.type == 'MESH']
clay.setup((700, 860), samples=32, key=-40)
for n in names:
    t = time.time()
    for m, co in base.items(): D[m].data.vertices.foreach_set('co', ((co + sum((fields[k](co) for k in n.split('+') if k in fields), 0 * co)) @ np.linalg.inv(np.array(D[m].matrix_world))[:3, :3].T + np.linalg.inv(np.array(D[m].matrix_world))[:3, 3]).ravel()); D[m].data.update()
    print(n, round(time.time() - t, 1), 's')
    for v, az in (('0', 0), ('1', -40), ('2', -88)): clay.shot(PICS + f'/base/face_{n}_{v}.jpg', (0, -.055, 1.645), .150, az, 0)
