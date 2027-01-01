# Builds a finished room: shape (its own file), lettering (words.py), light (light.py), and writes one file for the game. See build.sh
#   python3 build_room.py <boat.json> <folder> <room> [rays]        rooms: every name in the ROOMS of the files below
import sys, json, struct, time, os, importlib, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import light, pack, words
from kit import unit
FILES = ['control', 'torpedo', 'missiles', 'living', 'aft']
def find(name):
    for f in FILES:
        if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), f + '.py')):
            r = importlib.import_module(f).ROOMS.get(name)
            if r: return lambda boat: r(boat).settle()
    raise SystemExit('no room ' + name)
SMALL, LONG = .075, 3.0 # a piece smaller than this is left out from far away; the index is in stretches of this length along the boat, so that only those in view are drawn
def main(boat, out, name, rays):
    t0 = time.time(); os.makedirs(out, exist_ok=True); m = find(name)(boat); P, N, U, C, L, F = m.arrays()
    size = np.concatenate([np.full(len(f), np.linalg.norm(np.ptp(p, axis=0))) for p, f in zip(m.P, m.F)]); tag = np.concatenate([np.full(len(f), t) for t, f in zip(m.tags, m.F)]); move = np.array([n in m.movers for n in m.names])
    def drop(keep): nonlocal F, size, tag; F, size, tag = F[keep], size[keep], tag[keep]
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; drop(np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10)
    own = np.zeros(len(P), int); own[F[:, 0]] = own[F[:, 1]] = own[F[:, 2]] = tag * move[tag] # a point of something that moves is never shared with what stands
    key = np.concatenate([np.round(P * 20000), np.round(N * 60), np.round(U * 2000), np.round(C * 255), L[:, None], own[:, None]], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); P, N, U, C, L = P[first], N[first], U[first], C[first], L[first]; F = inv[F]; drop((F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]))
    z = P[F].mean(1)[:, 2]; low = P[:, 2].min(); cell = np.floor((z - low) / LONG).astype(int); group = np.where(move[tag], 2, np.where(size < SMALL, 1, 0)); order = np.lexsort((tag, np.where(group == 2, 0, cell), group)); F, tag, cell, group = F[order], tag[order], cell[order], group[order]
    print(name, len(P), 'points', len(F), 'triangles', (group == 1).sum(), 'of them small', flush=True)
    im, W = words.sheet(m.words); im.save(f'{out}/{name}-words.png')
    wp = np.concatenate([w[0] for w in W]); wuv = np.concatenate([w[1] for w in W]); ink = np.repeat([[(w[2] >> 16) & 255, (w[2] >> 8) & 255, w[2] & 255, 255] for w in W], 4, 0).astype(np.uint8); back = np.repeat([[0, 0, 0, 0] if w[3] is None else [(w[3] >> 16) & 255, (w[3] >> 8) & 255, w[3] & 255, 255] for w in W], 4, 0).astype(np.uint8)
    lamps = m.lamps + [dict(group='screen', p=s['p'], power=1.0) for s in m.screens]; lin = (C ** 2.2).mean(1)
    wn = np.concatenate([np.repeat(unit(np.cross(w[0][1] - w[0][0], w[0][3] - w[0][0]))[None], 4, 0) for w in W]); PP = np.concatenate([P, wp * .8 + np.repeat(wp.reshape(-1, 4, 3).mean(1), 4, 0) * .2 + wn * .002]); NN = np.concatenate([N, wn]) # lettering is lit for itself: the nearest point of what it is written on can be a hidden one
    shade = np.append(np.minimum(.8, lin * 1.15), np.zeros(len(wp))); B = light.bake(PP, NN, shade, F, lamps, rays=rays, beam={3: 3})
    # Pieces that leave their place (loose: torpedoes) uncover what stood in the dark behind them: those of them are lit half as they lie together and half as if each lay alone
    loose = np.array([bool(m.movers.get(n, {}).get('loose')) for n in m.names]); aw = np.repeat([w[4] for w in W], 4); pt = np.zeros(len(P), int); pt[F.reshape(-1)] = np.repeat(tag, 3); on = np.append(loose[pt], loose[aw])
    if on.any(): Q2 = light.bake(PP, NN, shade, F[~loose[tag]], lamps, rays=rays, beam={3: 3}); B = [np.where(on, .45 * a + .55 * b, a) for a, b in zip(B, Q2)] if isinstance(B, (list, tuple)) else np.where(on[:, None], .45 * B + .55 * Q2, B)
    B[:len(P)] = light.uncover(P, N, F, B[:len(P)])
    for x, y0, y1, w, z, g in m.throats: # light comes through an open door from the other side too, which is not there when this room is worked out alone
        a = (np.abs(P[:, 0] - x) < w / 2 + .06) & (P[:, 1] > y0 - .06) & (P[:, 1] < y1 + .06); face = a & ((P[:, 2] - z) * g > .04) & ((P[:, 2] - z) * g < .11) & (N[:, 2] * g > .9)
        if face.any(): inner = a & ((P[:, 2] - z) * g < .099); B[:len(P)][inner] = np.maximum(B[:len(P)][inner], np.median(B[:len(P)][face], 0) * .55)
    E = light.even(PP, NN, B); top = np.array([max(1e-4, np.percentile(E[:, i], 99.7)) for i in range(4)]); Q = np.round(np.sqrt(np.clip(E / top, 0, 1)) * 255).astype(np.uint8); wl = Q[len(P):]; Q = Q[:len(P)]; print('light', top, E.mean(0))
    cuts = np.flatnonzero(np.diff(group * 100000 + cell * (group < 2))) + 1; runs = []
    for s, e in zip(np.append(0, cuts), np.append(cuts, len(F))):
        if group[s] < 2: q = P[F[s:e]].reshape(-1, 3); runs.append([int(group[s]), int(s * 3), int((e - s) * 3), *np.round(q.min(0), 3).tolist(), *np.round(q.max(0), 3).tolist()])
    spans = {}; cuts = np.flatnonzero(np.diff(tag)) + 1
    for s, e in zip(np.append(0, cuts), np.append(cuts, len(F))):
        if tag[s]: spans.setdefault(m.names[tag[s]], []).append([int(s * 3), int((e - s) * 3)])
    arrays = {'position': P.astype(np.float32), 'normal': np.concatenate([np.round(N * 127), np.zeros((len(N), 1))], 1).astype(np.int8), 'uv': U.astype(np.float32), 'color': np.concatenate([np.round(C * 255), L[:, None]], 1).astype(np.uint8), 'light': Q, 'index': F.astype(np.uint32).reshape(-1), 'word.position': wp.astype(np.float32), 'word.uv': wuv.astype(np.float32), 'word.ink': ink, 'word.back': back, 'word.light': wl}
    blob, meta = pack.arrays(arrays); r3 = lambda p: np.round(np.asarray(p), 4).tolist()
    head = json.dumps(dict(name=name, arrays=meta, top=top.tolist(), box=r3([P.min(0), P.max(0)]), air=r3(getattr(m, 'air', [P.min(0), P.max(0)])), eye=r3(getattr(m, 'eye', (P.min(0) + P.max(0)) / 2)), runs=runs, parts=spans, movers=m.movers, writing={m.names[t]: [i for i, w in enumerate(W) if w[4] == t] for t in {w[4] for w in W} if m.names[t] in m.movers}, screens=[dict(id=s['id'], p=r3(s['p']), size=r3(s['size'])) for s in m.screens], panes=[dict(c=q['c'], p=r3(q['p'])) for q in m.panes], lamps=[dict(group=l['group'], p=r3(l['p'])) for l in m.lamps], dots=[dict(c=d['c'], p=r3(d['p'])) for d in m.dots])).encode(); head += b' ' * (-len(head) % 4)
    packed = pack.save(f'{out}/{name}.bin', head, blob); print(round(len(packed) / 1e6, 2), 'MB', round(time.time() - t0), 's')
if __name__ == '__main__': main(json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 256)
