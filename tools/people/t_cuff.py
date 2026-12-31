# t_cuff.py: where along the forearm (0 elbow, 1 wrist) and how far from the bone the pieces round the wrist lie
from common import *
load('uniform_jersey'); B = {b.name: np.array(b.head_local) for b in bpy.data.objects['skeleton'].data.bones}; a, b = B['lowerarm_l'], B['hand_l']
def show(o):
    p = verts(o, False); p = p[p[:, 0] > .25]; t = ((p - a) @ (b - a)) / ((b - a) @ (b - a)); r = np.linalg.norm(p - a - t[:, None] * (b - a), axis=1); print(o.name, 'rows'); 
    for lo in np.arange(.6, 1.2, .03):
        k = (t >= lo) & (t < lo + .03)
        if k.any(): print('  t', round(lo, 2), k.sum(), 'r', np.round([r[k].min(), r[k].mean(), r[k].max()], 4))
for n in ('jersey', 'jersey_cuff_l'): show(bpy.data.objects[n])
g = take('gear', 'gloves')['gloves']; show(g); print(np.linalg.norm(b - a))
