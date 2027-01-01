# t_sizes.py [names]: the sizes of each face, in millimetres, beside those of living people, before anybody looks at a picture: means and spread (one standard deviation) of grown men and women in published
# surveys of heads (Farkas and others). What lies more than LIMIT spreads from the mean is an exaggeration, however different it makes somebody look; the step then says so.
from common import *; import shapes, refine
from mathutils.bvhtree import BVHTree
LIMIT = 2.0
# places on the untouched head; the face is measured between them
SPOT = dict(nasion=(0, -.150, 1.679), below_nose=(0, -.159, 1.620), mouth=(0, -.160, 1.597), lip_fold=(0, -.154, 1.576), chin=(0, -.140, 1.551), cheekbone=(.0745, -.075, 1.655), jaw=(.0650, -.040, 1.575), nostril=(.0205, -.150, 1.630), corner=(.0324, -.144, 1.596), jaw_front=(.045, -.110, 1.568), chin_side=(.022, -.143, 1.558))
NORM = {'m': dict(face=(121.5, 6.5), lower=(70.5, 5.0), chin=(48.0, 3.8), pad=(29.5, 3.0), cheeks=(138.0, 6.0), jaw=(108.0, 7.5), nose=(36.0, 3.2), mouth=(53.0, 3.6), long=(.880, .052), low_share=(.585, .025), taper=(.775, .042)),
        'f': dict(face=(111.5, 5.5), lower=(64.0, 4.5), chin=(43.0, 3.2), pad=(26.0, 2.8), cheeks=(130.0, 5.0), jaw=(98.0, 6.5), nose=(32.0, 2.8), mouth=(50.0, 3.4), long=(.860, .048), low_share=(.575, .025), taper=(.755, .042))}
def sizes(at):
    d = lambda a, b: np.linalg.norm(at[a] - at[b]) * 1e3; w = lambda a: 2e3 * abs(at[a][0]); o = dict(face=d('nasion', 'chin'), lower=d('below_nose', 'chin'), chin=d('mouth', 'chin'), pad=d('lip_fold', 'chin'), cheeks=w('cheekbone'), jaw=w('jaw'), nose=w('nostril'), mouth=w('corner'))
    return {**o, 'long': o['face'] / o['cheeks'], 'low_share': o['lower'] / o['face'], 'taper': o['jaw'] / o['cheeks']}
def surface():
    o = take('skin', 'skin')['skin']; bpy.context.view_layer.update(); T = BVHTree.FromPolygons(verts(o).tolist(), [list(p.vertices) for p in o.data.polygons]); at = {n: np.array(T.find_nearest(Vector(p))[0]) for n, p in SPOT.items()}; bpy.data.objects.remove(o); return dict(zip(at, refine.warp(np.array(list(at.values())))))
if __name__ == '__main__':
    names = args() or ['none', *shapes.FACES]; base = surface(); bad = 0; print('%-10s' % 'face', *('%-13s' % k for k in NORM['m']))
    for n in names:
        p = np.array(list(base.values())); p = p if n == 'none' else p + shapes.face(n)(p); s = sizes(dict(zip(base, p))); N = NORM[shapes.FACES.get(n, {}).get('sex', 'm')]; row = []
        for k, v in s.items(): m, d = N[k]; m, d = (m, d) if N is NORM['m'] or m < 2 else (m * 1.05, d * 1.05); q = (v - m) / d; bad += abs(q) > LIMIT; row.append('%6s %+.1f%s ' % (('%.1f' if v > 3 else '%.3f') % v, q, '!!' if abs(q) > LIMIT else '  '))
        print('%-10s' % n, *('%-13s' % r for r in row))
    print(bad, 'sizes no head has')
