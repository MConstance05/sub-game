# body.py: the bare man. Blender Studio's realistic male (CC0), scaled to a real height, given the skeleton and its weights -> body.blend
from common import *
import skeleton as sk
TALL = 1.79
empty()
with bpy.data.libraries.load(BUNDLE) as (a, b): b.objects = ['GEO-body_male_realistic']
o = link(b.objects[0]); o.name = 'body'; o.data.name = 'body'; K = TALL / 1.690; low = -.0056
o.location = (0, 0, 0); bpy.context.view_layer.update()
o.scale = (K,) * 3; o.location.z = -low * K; active(o); bpy.ops.object.transform_apply(location=True, scale=True)  # multires follows
if max(abs(v) for v in o.scale) != 1: raise SystemExit('scale')
P = {n: Vector((x * K, y * K, (z - low) * K if n != 'root' else 0)) for n, (x, y, z) in sk.J.items()}
import face; put(o, face.shape(verts(o)))
arm = bpy.data.armatures.new('skeleton'); rig = link(bpy.data.objects.new('skeleton', arm)); active(rig); bpy.ops.object.mode_set(mode='EDIT'); made = {}
def bone(n, h, t, p, side=1):
    e = arm.edit_bones.new(n); m = Vector((side, 1, 1)); e.head, e.tail = h * m, t * m; e.parent = arm.edit_bones.get(p) if p else None; return e
for side in (1, -1):
    for n, p in [('root', None)] + list(sk.PARENT.items()):
        if side < 0 and not n.endswith('_l'): continue
        s = sk.right if side < 0 else (lambda q: q)
        if n == 'root': h, t = Vector(), Vector((0, .15, 0))
        elif n == 'upperarm_twist_l': a_, b_ = P['upperarm_l'], P['lowerarm_l']; h, t = a_, a_.lerp(b_, .5)
        elif n == 'lowerarm_twist_l': a_, b_ = P['lowerarm_l'], P['hand_l']; h, t = a_.lerp(b_, .5), b_
        elif n in ('eye_l', 'lid_upper_l', 'lid_lower_l'): h = P['eye_l'] - Vector((0, 0, .002 if n == 'lid_upper_l' else 0)); t = h + Vector((0, -.03 if n == 'eye_l' else -.022, 0))
        else: h, t = P[n], P[sk.TAIL[n]]
        bone(s(n), h, t, s(p) if p else None, side)
# which way each bone turns: x across, so that bending is a turn about x
for e in arm.edit_bones:
    n = e.name; d = (e.tail - e.head).normalized()
    if any(n.startswith(q) for q in ('index', 'middle', 'ring', 'pinky')): # bends in the plane its own joints lie in, across the palm
        s = '_l' if n.endswith('_l') else '_r'; k, q = arm.edit_bones['index_01' + s].head, arm.edit_bones['pinky_01' + s].head; ax = (k - q).normalized() * (1 if s == '_l' else -1); e.align_roll(-ax.cross(d))
    elif n.startswith('thumb'): s = '_l' if n.endswith('_l') else '_r'; a_, m_, c_ = (arm.edit_bones['thumb_0%d%s' % (i, s)].head for i in (1, 2, 3)); e.align_roll((m_ - a_).cross(c_ - m_).cross(d))
    else: e.align_roll(Vector((0, -1, 0)) if abs(d.y) < .8 else Vector((0, 0, 1)))
bpy.ops.object.mode_set(mode='OBJECT')
SPECIAL = ('root', 'eye', 'lid', 'jaw', 'upperarm_twist', 'lowerarm_twist')
for b_ in arm.bones: b_.use_deform = not b_.name.startswith(SPECIAL)
mr = next(m for m in o.modifiers if m.type == 'MULTIRES'); mr.levels = 0; mr.render_levels = mr.total_levels
# weights by heat, on a closed copy
c = link(o.copy()); c.data = o.data.copy(); c.modifiers.clear(); active(c); rig.select_set(True); bpy.context.view_layer.objects.active = rig; bpy.ops.object.parent_set(type='ARMATURE_AUTO')
n = len(c.data.vertices); names = [g.name for g in c.vertex_groups]; W = np.zeros((n, len(names)))
for v in c.data.vertices:
    for g in v.groups: W[v.index, g.group] = g.weight
bad = np.where(W.sum(1) < .5)[0]; print('no weight', len(bad), 'of', n)
co = verts(c); E = edges(c)
if len(bad):
    good = np.where(W.sum(1) >= .5)[0]
    from mathutils.kdtree import KDTree
    t = KDTree(len(good)); [t.insert(co[i], i) for i in good]; t.balance()
    for i in bad: W[i] = W[t.find(co[i])[1]]
bpy.data.objects.remove(c)
G = {g: W[:, i].copy() for i, g in enumerate(names)}
def even(w, times, k=.5):
    deg = np.zeros(n); np.add.at(deg, E[:, 0], 1); np.add.at(deg, E[:, 1], 1)
    for _ in range(times): s = np.zeros_like(w); np.add.at(s, E[:, 0], w[E[:, 1]]); np.add.at(s, E[:, 1], w[E[:, 0]]); w = w * (1 - k) + k * s / np.maximum(deg, 1).reshape((-1,) + (1,) * (w.ndim - 1))
    return w
A = np.stack([G[g] for g in names], 1); A = even(A, 2); sh_ = sum(np.exp(-(np.linalg.norm(co - np.array(P['upperarm_l'] * Vector((s_, 1, 1))) - (0, 0, .01), axis=1) / (.085 * K)) ** 4) for s_ in (1, -1))[:, None]; A = A * (1 - sh_) + even(A, 14) * sh_; A /= A.sum(1, keepdims=True); G = {g: A[:, i] for i, g in enumerate(names)}
# the head is bone: nothing above the jaw follows the neck
line = np.interp(co[:, 1] / K, [-.15, -.11, -.045, .0, .06], [1.462, 1.466, 1.500, 1.515, 1.520]); lim = (line - low) * K; k = smooth(-.020, .016, co[:, 2] - lim) * (np.abs(co[:, 0]) < .13)
for g in names: G[g] = G[g] * (1 - k) + (k if g == 'head' else 0)
# twist: the upper arm turns less near the shoulder, the forearm turns towards the wrist
def split(main, twist, a, b, rise):
    d = np.array(b - a); t = np.clip(((co - np.array(a)) @ d) / (d @ d), 0, 1); share = smooth(.05, .95, t) if rise else 1 - smooth(0, .8, t); G[twist] = G[main] * share; G[main] = G[main] * (1 - share)
for s in ('_l', '_r'):
    m = Vector((1 if s == '_l' else -1, 1, 1)); split('lowerarm' + s, 'lowerarm_twist' + s, P['lowerarm_l'] * m, P['hand_l'] * m, True); split('upperarm' + s, 'upperarm_twist' + s, P['upperarm_l'] * m, P['lowerarm_l'] * m, False)
# lids: they slide round the eyeball, wholly at their edge and not at all at the brow and the cheek
np.savez(WORK + '/body_w.npz', co=co)
head = G['head'].copy(); r = K * .0125
for s in ('_l', '_r'):
    e = np.array(P['eye_l'] * Vector((1 if s == '_l' else -1, 1, 1))); q = co - e; d = np.linalg.norm(q, axis=1); ang = np.degrees(np.arctan2(q[:, 2], -q[:, 1])); front = (q[:, 1] < .002) & (np.abs(q[:, 0]) < .021 * K)
    nose = q[:, 0] * (-1 if s == '_l' else 1); side = np.where(nose > 0, 1 - smooth(.0095 * K, .0155 * K, nose), 1 - smooth(.012 * K, .0195 * K, -nose)); inside = 1 - smooth(r * 1.25, r * 1.9, d)
    up = front * side * inside * (1 - smooth(22, 48, ang)) * (ang > -4); dn = front * side * inside * (1 - smooth(18, 50, -ang)) * (ang <= -4)
    G['lid_upper' + s] = up; G['lid_lower' + s] = dn; G['head'] = G['head'] * (1 - up - dn)
# jaw: chin, lower lip and the line of the jaw
w = face.jaw(co); G['jaw'] = G['head'] * w; G['head'] = G['head'] * (1 - w)
for name, w in G.items(): 
    g = o.vertex_groups.new(name=name)
    for i in np.where(w > .004)[0]: g.add([int(i)], float(w[i]), 'REPLACE')
for b_ in arm.bones: b_.use_deform = b_.name != 'root'
m = o.modifiers.new('skeleton', 'ARMATURE'); m.object = rig; o.parent = rig
o.data.materials.clear(); save('body'); print('bones', len(arm.bones), 'faces', len(o.data.polygons), 'head faces', sum(1 for p in o.data.polygons if p.center.z > 1.5), 'hand', sum(1 for p in o.data.polygons if p.center.x > .39))
