# One file for a finished model. Points in the order the triangles use them, numbers as whole steps, each written as the difference to the one before, low and high bytes apart, then
# gzip, which the browser unpacks by itself: about a twelfth of the plain size. Read by readRoom in src/dev/aboard/room.js
import gzip, json, struct, numpy as np
from seen import order as byseen

def arrays(a, points=('position', 'normal', 'uv', 'color', 'light', 'paint')):
    """a: name -> array; 'index' first decides the order of the points"""
    F = a['index'].astype(np.int64); _, first = np.unique(F, return_index=True); order = F[np.sort(first)]; to = np.full(len(a['position']), -1); to[order] = np.arange(len(order)); a['index'] = to[F].astype(np.uint32)
    for k in points:
        if k in a: a[k] = a[k][order]
    blob, meta = b'', {}
    for k, v in a.items():
        if k == 'index': v = v.astype(np.int64); z = (np.maximum.accumulate(np.concatenate([[0], v[:-1] + 1])) - v).reshape(-1, 1); n, kind, lo, step, each, name = 4, 'high', [0], [1], 1, 'uint32'
        else:
            v = v.reshape(len(v), -1); each = v.shape[1]; name = str(v.dtype); kind, n = 'near', 2
            if v.dtype == np.float32: lo = v.min(0); step = np.maximum(1e-12, (v.max(0) - lo) / 65535); q = np.round((v - lo) / step).astype(np.int64)
            else: q = v.astype(np.int64); lo, step = [0] * each, [1] * each
            d = np.diff(q, axis=0, prepend=np.zeros((1, each), np.int64)) & 0xffff; d = np.where(d > 32767, d - 65536, d); z = np.where(d < 0, -2 * d - 1, 2 * d)
        b = z.T.reshape(-1).astype('<u4').view(np.uint8).reshape(-1, 4)[:, :n].T.reshape(-1).tobytes(); meta[k] = dict(type=name, at=len(blob), rows=len(z), each=each, bytes=n, kind=kind, lo=[float(x) for x in lo], step=[float(x) for x in step]); blob += b
    return blob, meta
def save(path, head, blob):
    packed = gzip.compress(struct.pack('<I', len(head)) + head + blob, 9, mtime=0); open(path, 'wb').write(packed); return packed

def boat(b, path):
    """A skin.Boat: all parts behind one another in the same lists; the head says which stretch of the triangles each part is"""
    P, N, C, K, F, parts, n, at = [], [], [], [], [], [], 0, 0
    for name, l in b.parts.items():
        if not l: continue
        p, q, f, ink, o = [], [], [], [], 0
        for a, c, t, i in l: p.append(a); q.append(c); f.append(t + o); ink.append(i); o += len(a)
        p, q, f, ink = np.concatenate(p), np.concatenate(q), np.concatenate(f), np.concatenate(ink); key = np.concatenate([np.round(p * 5000), np.round(q * 40), np.round(ink * 500)], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); f = inv.reshape(-1)[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; ink = ink[first]
        P.append(p[first]); N.append(q[first]); C.append(np.sqrt(np.clip(ink[:, :3], 0, 1))); K.append(np.stack([ink[:, 3] * 255, ink[:, 4] * 255, ink[:, 5], ink[:, 6]], -1)); F.append(f + n); m = {k: (np.round(np.asarray(v, float), 4).tolist() if k not in ('kind',) else v) for k, v in b.meta.get(name, {}).items()}; parts.append(dict(name=name, from_=at, count=len(f) * 3, **m)); n += len(first); at += len(f) * 3
    P = np.concatenate(P); F = byseen(parts, P, np.concatenate(F)); blob, meta = arrays(dict(position=P.astype(np.float32), normal=np.concatenate([np.round(np.concatenate(N) * 127), np.zeros((len(P), 1))], 1).astype(np.int8), color=np.round(np.concatenate(C) * 65535).astype(np.uint16), paint=np.round(np.concatenate(K)).astype(np.uint8), index=F.reshape(-1).astype(np.uint32)))
    head = json.dumps(dict(arrays=meta, parts=parts)).encode(); head += b' ' * (-len(head) % 4); packed = save(path, head, blob); print(len(P), 'points', at // 3, 'triangles', len(parts), 'parts', round(len(packed) / 1e6, 2), 'MB')
    for q in sorted(parts, key=lambda q: -q['count'])[:12]: print('  ', q['name'], q['count'] // 3)
