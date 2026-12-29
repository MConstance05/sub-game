# export.py: all painted pieces as plain lists for pack.mjs, in the game's axes (right +x, up +y, forward -z). -> parts.json, parts.bin
from common import *
import eyes, mouth, refine
PARTS = ['face', 'hands', 'arms', 'hair', 'hair_low', 'jersey', 'trousers', 'shirt', 'vest', 'helmet', 'goggles_up', 'goggles_down', 'belt', 'radio', 'boots', 'gloves', 'tool']
TINT = dict(jersey=1, vest=2, helmet=3, hair=5, hair_low=5, brows=5, lashes=5); LIFT = .0225  # the soles, under the bare foot
empty(); D = {}
for f in ('hair', 'painted_cloth', 'painted_gear'):
    for n, o in take(f).items(): D.setdefault(n.split('.')[0], o)
D.update({n: o for n, o in take('headgear', 'lens_up', 'lens_down').items()}); rig = D.pop('skeleton'); BN = [b.name for b in rig.data.bones]; names = [b.name for b in rig.data.bones]
for s in ('_l', '_r'):
    at = rig.data.bones['eye' + s].head_local
    for n, o, b in (('eye' + s, eyes.eye('eye' + s, at, 1 if s == '_l' else -1), 'eye' + s), ('socket' + s, eyes.socket('socket' + s, at, 1 if s == '_l' else -1), 'head')): g = o.vertex_groups.new(name=b); g.add(range(len(o.data.vertices)), 1., 'REPLACE'); D[n] = o
D['mouth'] = mouth.make(); bpy.context.view_layer.update(); refine.lay(D.values(), rig); bpy.context.view_layer.update(); game = lambda a: np.stack([-a[:, 0], a[:, 2], a[:, 1]], 1)
def piece(name, o, mat, part, tint):
    m = o.data; m.calc_loop_triangles(); n = len(m.loops); tri = np.empty(len(m.loop_triangles) * 3, int); m.loop_triangles.foreach_get('loops', tri); vi = np.empty(n, int); m.loops.foreach_get('vertex_index', vi); co = verts(o); co = game(co) + (0, LIFT, 0); nn = np.empty(n * 3); m.corner_normals.foreach_get('vector', nn); nn = game(nn.reshape(-1, 3)); uv = np.zeros(n * 2)
    if m.uv_layers: m.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2); gi = [BN.index(g.name) if g.name in BN else -1 for g in o.vertex_groups]; B = np.zeros((len(co), 4), np.uint8); W = np.zeros((len(co), 4))
    for i, v in enumerate(m.vertices):
        l = sorted(((g.weight, gi[g.group]) for g in v.groups if gi[g.group] >= 0 and g.weight > .003), reverse=True)[:4]; s = sum(w for w, _ in l) or 1
        for k, (w, b) in enumerate(l): B[i, k] = b; W[i, k] = w / s
    key = np.c_[vi, np.round(nn * 400).astype(int), np.round(uv * 16384).astype(int)]; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); w8 = np.rint(W * 255).astype(int); w8[:, 0] += 255 - w8.sum(1); return dict(name=name, mat=mat, part=part, tint=tint, P=co[vi[first]], N=nn[first], U=uv[first], B=B[vi[first]], W=w8[vi[first]].astype(np.uint8), I=inv[tri])
OUT = []
a, b = (np.array(rig.data.bones[n].head_local) for n in ('lowerarm_l', 'hand_l'))
sk = piece('skin', D['skin'], 'skin', 0, 4); q = game(sk['P'][sk['I'].reshape(-1, 3)].mean(1) - (0, LIFT, 0)); q = np.stack([-sk['P'][:, 0], sk['P'][:, 2], sk['P'][:, 1] - LIFT], 1)[sk['I'].reshape(-1, 3)].mean(1); f = q * np.where(q[:, :1] < 0, (-1, 1, 1), 1); t = ((f - a) @ (b - a)) / ((b - a) @ (b - a)); which = np.where(f[:, 0] < .16, 0, np.where(t > .72, 1, 2))
up0, up1 = (np.array(rig.data.bones[n].head_local) for n in ('upperarm_l', 'lowerarm_l')); v_ = np.stack([-sk['P'][:, 0], sk['P'][:, 2], sk['P'][:, 1] - LIFT], 1); v_ = v_ * np.where(v_[:, :1] < 0, (-1, 1, 1), 1); t_ = ((v_ - up0) @ (up1 - up0)) / ((up1 - up0) @ (up1 - up0)); inside = (v_[:, 0] > .165) * np.clip((.60 - t_) / .12, 0, 1); sk['P'] = sk['P'] - sk['N'] * (.011 * inside)[:, None]  # under the short sleeve the arm is a little thinner, so that it never comes through
for p, n in enumerate(('face', 'hands', 'arms')):
    I = sk['I'].reshape(-1, 3)[which == p]; u, inv = np.unique(I, return_inverse=True); OUT.append(dict(sk, name=n, part=p, I=inv.ravel(), **{k: sk[k][u] for k in 'PNUBW'}))
for n, mat, part in (('brows', 'hair', 0), ('lashes', 'hair', 0), ('tears', 'eye', 0), ('mouth', 'eye', 0), ('lens_up', 'lens', PARTS.index('goggles_up')), ('lens_down', 'lens', PARTS.index('goggles_down')), ('hair', 'hair', 3), ('hair_low', 'hair', 4), ('eye_l', 'eye', 0), ('eye_r', 'eye', 0), ('socket_l', 'eye', 0), ('socket_r', 'eye', 0), *((k, 'cloth', PARTS.index(k)) for k in ('jersey', 'trousers', 'shirt')), *((k, 'gear', PARTS.index(k)) for k in ('vest', 'helmet', 'goggles_up', 'goggles_down', 'belt', 'radio', 'boots', 'gloves', 'tool'))):
    q = piece(n, D[n], mat, part, TINT.get(n, 0)); 
    OUT.append(q)
blob, L = bytearray(), []
for q in OUT:
    e = {k: q[k] for k in ('name', 'mat', 'part', 'tint')}; e['n'] = len(q['P']); e['i'] = len(q['I'])
    for k, t in (('P', np.float32), ('N', np.float32), ('U', np.float32), ('B', np.uint8), ('W', np.uint8), ('I', np.uint32)): e['at' + k] = len(blob); blob += np.ascontiguousarray(q[k].astype(t)).tobytes(); blob += b'\0' * (-len(blob) % 4)
    L.append(e); print(q['name'], e['n'], 'points', e['i'] // 3, 'triangles')
M3 = np.array(((-1, 0, 0), (0, 0, 1), (0, 1, 0)), float); bones = []
for b in rig.data.bones:
    h = np.array(b.head_local); t = np.array(b.tail_local); R = M3 @ np.array(b.matrix_local.to_3x3()); q = Matrix(R.tolist()).to_quaternion(); up = (0, LIFT if b.name != 'root' else 0, 0); bones.append(dict(name=b.name, parent=BN.index(b.parent.name) if b.parent else -1, at=(M3 @ h + up).tolist(), end=(M3 @ t + up).tolist(), axes=[q.x, q.y, q.z, q.w]))
open(WORK + '/parts.bin', 'wb').write(blob); json.dump(dict(parts=PARTS, pieces=L, bones=bones), open(WORK + '/parts.json', 'w'))
