# Builds the finished control room: shape (control.py), lettering (words.py), light (light.py), and writes one file for the game. See build.sh
#   python3 build_room.py <boat.json> <folder> [rays] [cell]
import sys, json, struct, time, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import control, light, words
from kit import unit
boat, out = json.load(open(sys.argv[1])), sys.argv[2]; rays = int(sys.argv[3]) if len(sys.argv) > 3 else 256; t0 = time.time(); os.makedirs(out, exist_ok=True)
m = control.build(boat); P, N, U, C, L, F = m.arrays()
a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; F = F[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10]
# Points that are the same in everything become one
key = np.concatenate([np.round(P * 20000), np.round(N * 60), np.round(U * 2000), np.round(C * 255), L[:, None]], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); P, N, U, C, L, F = P[first], N[first], U[first], C[first], L[first], inv[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
print(len(P), 'points', len(F), 'triangles', flush=True)
lamps = m.lamps + [dict(group='screen', p=s['p'], power=1.0) for s in m.screens]; lin = (C ** 2.2).mean(1)
E = light.even(P, N, light.bake(P, N, np.minimum(.8, lin * 1.15), F, lamps, rays=rays, beam={3: 3})); top = np.array([np.percentile(E[:, i], 99.7) for i in range(4)]); Q = np.round(np.sqrt(np.clip(E / top, 0, 1)) * 255).astype(np.uint8); print('light', top, E.mean(0))
im, W = words.sheet(m.words); im.save(f'{out}/words.png')
wp = np.concatenate([w[0] for w in W]); wuv = np.concatenate([w[1] for w in W]); ink = np.repeat([[(w[2] >> 16) & 255, (w[2] >> 8) & 255, w[2] & 255, 255] for w in W], 4, 0).astype(np.uint8); back = np.repeat([[0, 0, 0, 0] if w[3] is None else [(w[3] >> 16) & 255, (w[3] >> 8) & 255, w[3] & 255, 255] for w in W], 4, 0).astype(np.uint8)
near = lambda q, k=6000: None
from scipy.spatial import cKDTree
wn = np.concatenate([np.repeat(unit(np.cross(w[0][1] - w[0][0], w[0][3] - w[0][0]))[None], 4, 0) for w in W]); tree = cKDTree(np.concatenate([P, N * .2], 1)); _, i = tree.query(np.concatenate([wp, wn * .2], 1)); wl = Q[i]
arrays = {'position': P.astype(np.float32), 'normal': np.concatenate([np.round(N * 127), np.zeros((len(N), 1))], 1).astype(np.int8), 'uv': U.astype(np.float32), 'color': np.concatenate([np.round(C * 255), L[:, None]], 1).astype(np.uint8), 'light': Q, 'index': F.astype(np.uint32).reshape(-1),
          'word.position': wp.astype(np.float32), 'word.uv': wuv.astype(np.float32), 'word.ink': ink, 'word.back': back, 'word.light': wl}
# Points in the order the triangles use them, numbers as whole steps, each written as the difference to the one before, high and low bytes apart, then gzip: the browser unpacks that
def used(F, n): _, first = np.unique(F, return_index=True); o = F[np.sort(first)]; to = np.full(n, -1); to[o] = np.arange(len(o)); return o, to
F0 = arrays['index'].astype(np.int64); order, to = used(F0, len(P)); arrays['index'] = to[F0].astype(np.uint32)
for k in ('position', 'normal', 'uv', 'color', 'light'): arrays[k] = arrays[k][order]
def planes(v): # whole numbers of up to 16 bits: difference to the row before, by column
    v = v.astype(np.int64); d = np.diff(v, axis=0, prepend=np.zeros((1, v.shape[1]), np.int64)).astype(np.int64) & 0xffff; d = np.where(d > 32767, d - 65536, d); z = np.where(d < 0, -2 * d - 1, 2 * d).astype(np.uint32); return z
blob, meta = b'', {}
for k, v in arrays.items():
    if k == 'index': z = np.maximum.accumulate(np.concatenate([[0], v[:-1].astype(np.int64) + 1])) - v.astype(np.int64); bits, lo, step, each = 32, [0], [1], 1; z = z.reshape(-1, 1).astype(np.uint32); kind = 'high'
    else:
        v = v.reshape(len(v), -1); each = v.shape[1]
        if v.dtype == np.float32: lo = v.min(0); step = (v.max(0) - lo) / 65535; q = np.round((v - lo) / step).astype(np.int64); bits, kind = 16, 'near'
        else: q = v.astype(np.int64); lo, step, bits, kind = [0] * each, [1] * each, 8, 'near'
        z = planes(q)
        if bits == 8: z = z & 0x1ff
    n = 4 if kind == 'high' else 2; b = z.T.reshape(-1).astype('<u4').view(np.uint8).reshape(-1, 4)[:, :n].T.reshape(-1).tobytes(); meta[k] = dict(type=str(v.dtype), at=len(blob), rows=len(z), each=each, bytes=n, kind=kind, lo=[float(x) for x in lo], step=[float(x) for x in step]); blob += b
r3 = lambda p: np.round(np.asarray(p), 4).tolist()
head = json.dumps(dict(arrays=meta, top=top.tolist(), screens=[dict(id=s['id'], p=r3(s['p']), size=r3(s['size'])) for s in m.screens], lamps=[dict(group=l['group'], p=r3(l['p'])) for l in m.lamps], dots=[dict(c=d['c'], p=r3(d['p'])) for d in m.dots])).encode(); head += b' ' * (-len(head) % 4)
import gzip; packed = gzip.compress(struct.pack('<I', len(head)) + head + blob, 9, mtime=0); open(f'{out}/room.bin', 'wb').write(packed); print(round(len(packed) / 1e6, 2), 'MB', round(time.time() - t0), 's')
