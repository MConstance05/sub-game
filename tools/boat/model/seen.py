# Which triangles of the hull can be seen at all. While a door is shut its underside, its hinges and the rim it lies in are hidden, and that is a third of everything; the game leaves it out then
# (src/dev/aboard/outer.js). From each triangle rays go out to all sides; one that reaches the open is enough
import numpy as np
RAYS = 480

def seen(P, F, scene, ask, out=70.0):
    """P: points, F: triangles. scene: which of them stand in the way, ask: which are asked about. Gives back which of these can be seen from outside"""
    from embreex import rtcore_scene as rs; from embreex.mesh_construction import TriangleMesh
    s = rs.EmbreeScene(); TriangleMesh(s, P[F[scene]].astype('f4')); T = P[F]; N = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); N /= np.maximum(np.linalg.norm(N, axis=1), 1e-12)[:, None]; rng = np.random.default_rng(7); free = np.zeros(len(F), bool)
    for _ in range(RAYS):
        l = np.where(ask & ~free)[0]
        if not len(l): break
        u = rng.dirichlet((1, 1, 1), len(l)); d = rng.normal(size=(len(l), 3)); d = d / np.linalg.norm(d, axis=1)[:, None] + N[l] * 1.02; d /= np.linalg.norm(d, axis=1)[:, None]
        free[l[s.run(((T[l] * u[:, :, None]).sum(1) + N[l] * 2e-3).astype('f4'), d.astype('f4'), dists=np.full(len(l), out, 'f4')) < 0]] = True
    return free

HIGH = 2.5 # metres over the middle of the hull: what is lower never stands out of the sea, so the sea never mirrors it
def order(parts, P, F, moves=('mast', 'well', 'rotor', 'rudder', 'stern', 'bow', 'plug'), lids=('mastdoor', 'bridge')):
    """Sorts the triangles of each part that lies still: first those that are seen. parts get `seen`, and the skin `high`, how many of these may be mirrored in the sea. The lids over the masts
    stand open all the time at the surface, so what lies under them counts as seen"""
    kind = np.empty(len(F), object)
    for p in parts: kind[p['from_'] // 3:(p['from_'] + p['count']) // 3] = p.get('kind', '')
    mast = kind == 'mast'; skin = kind == ''; lid = np.isin(kind, lids); door = ~np.isin(kind, moves) & ~skin
    free = seen(P, F, ~mast & ~lid, skin) | seen(P, F, ~mast, door); F = F.copy(); high = P[F][:, :, 1].max(1) > HIGH
    for p in parts:
        a, b = p['from_'] // 3, (p['from_'] + p['count']) // 3
        if p.get('kind', '') in moves: continue
        rank = np.where(~free[a:b], 2, np.where(high[a:b] | (kind[a] != ''), 0, 1)); F[a:b] = F[a:b][np.argsort(rank, kind='stable')]; p['seen'] = int((rank < 2).sum()) * 3
        if kind[a] == '': p['high'] = int((rank == 0).sum()) * 3
    return F
