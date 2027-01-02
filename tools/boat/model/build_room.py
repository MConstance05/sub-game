# Builds a finished room: shape (its own file), lettering (words.py), light (light.py), and writes one file for the game. See build.sh
#   python3 build_room.py <boat.json> <folder> <room> [rays]        rooms: every name in the ROOMS of the files below
import sys, json, struct, time, os, importlib, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import light, lowlamps, pack, words
from kit import unit
FILES = ['control', 'torpedo', 'missiles', 'living', 'aft', 'trunks']
def find(name):
    for f in FILES:
        if os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), f + '.py')):
            r = importlib.import_module(f).ROOMS.get(name)
            if r: return lambda boat: r(boat).settle()
    raise SystemExit('no room ' + name)
def lit(l): # which of the four lights of a room a lamp gives. 'low': red at night, and with its own battery in emergency light. 'sign': a lettered plate that always glows a little
    if l['group'] == 'low': return [dict(l, group='red', power=6.0 * l['power']), dict(l, group='lantern', power=.5 * l['power'])]
    if l['group'] == 'sign': return [dict(l, group='screen', power=.5 * l['power'])]
    return [dict(l, beam=3)] if l['group'] == 'lantern' else [l]
SMALL, LONG = .075, 3.0 # a piece smaller than this is left out from far away; the index is in stretches of this length along the boat, so that only those in view are drawn
def seams(P, N, U, C, L, F, more):
    """Where surfaces that lie in one plane meet, a point of one often lies on the middle of its neighbour's edge. Rounded to the steps of the file the two no longer meet exactly, and single pixels of what lies behind
    flash along the line as one walks. Here such an edge gets the point too. more: lists with a value for each triangle"""
    from scipy.spatial import cKDTree
    lo = P.min(0); st = np.maximum(1e-12, (P.max(0) - lo) / 65535); X, inv = np.unique(np.round((P - lo) / st).astype(np.int64), axis=0, return_inverse=True); X = lo + X * st; inv = inv.reshape(-1); n0 = len(F)
    for _ in range(12):
        T = inv[F]; G = unit(np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])); t, k = np.tile(np.arange(len(F)), 3), np.repeat([0, 1, 2], len(F)); e = np.stack([T[t, k], T[t, (k + 1) % 3]], 1); s = np.sort(e, 1)
        _, i, c = np.unique(s[:, 0] * len(X) + s[:, 1], return_inverse=True, return_counts=True); q = (c[i.reshape(-1)] == 1) & (e[:, 0] != e[:, 1]); e, t, k = e[q], t[q], k[q]; a, b = X[e[:, 0]], X[e[:, 1]]; l = np.linalg.norm(b - a, axis=1); v, vt = np.concatenate([e[:, 0], e[:, 1]]), np.concatenate([t, t]); done, new = {}, []
        q = np.flatnonzero(l > .004)
        for j, near in zip(q, cKDTree(X[v]).query_ball_point((a[q] + b[q]) / 2, l[q] / 2 - .0008)):
            if not near or t[j] in done: continue
            near = np.array(near); d = (b[j] - a[j]) / l[j]; w = X[v[near]] - a[j]; h = w @ d; g = (np.linalg.norm(w - h[:, None] * d, axis=1) < .0006) & (h > .0008) & (h < l[j] - .0008) & (G[vt[near]] @ G[t[j]] > .97) & (vt[near] != t[j])
            if g.any(): o = near[g][np.argmin(np.abs(h[g] - l[j] / 2))]; done[t[j]] = (k[j], v[o], float(h[near == o][0] / l[j]))
        if not done: break
        tr = np.array(list(done)); k, pt, h = (np.array(z) for z in zip(*done.values())); i, j, o = F[tr, k], F[tr, (k + 1) % 3], F[tr, (k + 2) % 3]; h = h[:, None]; m = len(P) + np.arange(len(tr)); mix = lambda A: np.concatenate([A, A[i] * (1 - h) + A[j] * h])
        P, N, U, C, L, inv = np.concatenate([P, X[pt]]), mix(N), mix(U), mix(C), np.append(L, L[i]), np.append(inv, pt); N[-len(tr):] = unit(N[-len(tr):]); F = F.copy(); F[tr] = np.stack([i, m, o], 1); F = np.concatenate([F, np.stack([m, j, o], 1)]); more = [np.append(q, q[tr]) for q in more]
    print('seams closed with', len(F) - n0, 'triangles'); return P, N, U, C, L, F, more
def main(boat, out, name, rays):
    t0 = time.time(); os.makedirs(out, exist_ok=True); m = find(name)(boat); lowlamps.place(m, boat, name, out); P, N, U, C, L, F = m.arrays()
    if getattr(m, 'points', None): f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../src/dev/aboard/points', name + '.json'); open(f, 'w').write('{ "points": [\n' + ',\n'.join('  ' + json.dumps(p) for p in m.points) + '\n], "places": [\n' + ',\n'.join('  ' + json.dumps(p) for p in getattr(m, 'places', [])) + '\n] }\n')
    size = np.concatenate([np.full(len(f), np.linalg.norm(np.ptp(p, axis=0))) for p, f in zip(m.P, m.F)]); tag = np.concatenate([np.full(len(f), t) for t, f in zip(m.tags, m.F)]); move = np.array([n in m.movers for n in m.names])
    def drop(keep): nonlocal F, size, tag; F, size, tag = F[keep], size[keep], tag[keep]
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]; drop(np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10)
    own = np.zeros(len(P), int); own[F[:, 0]] = own[F[:, 1]] = own[F[:, 2]] = tag * move[tag] # a point of something that moves is never shared with what stands
    key = np.concatenate([np.round(P * 20000), np.round(N * 60), np.round(U * 2000), np.round(C * 255), L[:, None], own[:, None]], 1).astype(np.int64); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); P, N, U, C, L = P[first], N[first], U[first], C[first], L[first]; F = inv[F]; drop((F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]))
    P, N, U, C, L, F, (size, tag) = seams(P, N, U, C, L, F, [size, tag])
    z = P[F].mean(1)[:, 2]; low = P[:, 2].min(); cell = np.floor((z - low) / LONG).astype(int); group = np.where(move[tag], 2, np.where(size < SMALL, 1, 0)); order = np.lexsort((tag, np.where(group == 2, 0, cell), group)); F, tag, cell, group = F[order], tag[order], cell[order], group[order]
    print(name, len(P), 'points', len(F), 'triangles', (group == 1).sum(), 'of them small', flush=True)
    im, W = words.sheet(m.words); im.save(f'{out}/{name}-words.png')
    wp = np.concatenate([w[0] for w in W]); wuv = np.concatenate([w[1] for w in W]); ink = np.repeat([[(w[2] >> 16) & 255, (w[2] >> 8) & 255, w[2] & 255, 255] for w in W], 4, 0).astype(np.uint8); back = np.repeat([[0, 0, 0, 0] if w[3] is None else [(w[3] >> 16) & 255, (w[3] >> 8) & 255, w[3] & 255, 255] for w in W], 4, 0).astype(np.uint8)
    lamps = [q for l in m.lamps for q in lit(l)] + [dict(group='screen', p=s['p'], power=1.0) for s in m.screens if not s['id'].startswith('mirror.')]; lin = (C ** 2.2).mean(1)
    wn = np.concatenate([np.repeat(unit(np.cross(w[0][1] - w[0][0], w[0][3] - w[0][0]))[None], 4, 0) for w in W]); PP = np.concatenate([P, wp * .8 + np.repeat(wp.reshape(-1, 4, 3).mean(1), 4, 0) * .2 + wn * .002]); NN = np.concatenate([N, wn]) # lettering is lit for itself: the nearest point of what it is written on can be a hidden one
    shade = np.append(np.minimum(.8, lin * 1.15), np.zeros(len(wp))); 
    # A lid that is opened (lid: by how much, radians) throws no shadow on what lies under it, and its inner side is lit as it looks when it stands open. most: how far what is lit so may look the other way; hub: the piece it goes round with
    lid = np.array([float(m.movers.get(n, {}).get('lid', 0)) for n in m.names]); body = lid[tag] == 0
    for t in np.nonzero(lid)[0]:
        q = np.unique(F[tag == t]); o = m.movers[m.names[t]]; q = q[N[q] @ np.asarray(o['up']) < o.get('most', -.5)]; o = m.movers[o.get('hub', m.names[t])]; c, k, v = np.asarray(o['pivot']), np.asarray(o['axis']), lid[t]; turn = lambda p: p * np.cos(v) + np.cross(k, p) * np.sin(v) + k * (p @ k)[:, None] * (1 - np.cos(v)); PP[q] = c + turn(PP[q] - c); NN[q] = turn(NN[q])
    B = light.bake(PP, NN, shade, F[body], lamps, rays=rays)
    # Pieces that leave their place (loose: torpedoes) uncover what stood in the dark behind them: those of them are lit half as they lie together and half as if each lay alone
    loose = np.array([bool(m.movers.get(n, {}).get('loose')) for n in m.names]); aw = np.repeat([w[4] for w in W], 4); pt = np.zeros(len(P), int); pt[F.reshape(-1)] = np.repeat(tag, 3); on = np.append(loose[pt], loose[aw])
    if on.any(): Q2 = light.bake(PP, NN, shade, F[~loose[tag]], lamps, rays=rays); B = [np.where(on, .45 * a + .55 * b, a) for a, b in zip(B, Q2)] if isinstance(B, (list, tuple)) else np.where(on[:, None], .45 * B + .55 * Q2, B)
    B[:len(P)] = light.uncover(P, N, F[body], B[:len(P)])
    for x, y0, y1, w, z, g in m.throats: # a leaf stands nearer to the lamp before the door than the wall does, and its paint turned white: above the light of the wall beside it, it gains only a third
        leaf_ = np.array([n.startswith('door.') for n in m.names])[pt] & (np.abs(P[:, 2] - z) < .5) & (np.abs(P[:, 0] - x) < w / 2 + .3) & (P[:, 1] > y0 - .3) & (P[:, 1] < y1 + .3); u, v = np.abs(P[:, 0] - x), np.maximum(y0 - P[:, 1], P[:, 1] - y1); away = np.maximum(u - w / 2, v); wall = (away > .11) & (away < .4) & (np.abs(P[:, 2] - z) < .07) & (N[:, 2] * g > .9) & ~leaf_
        if wall.any() and leaf_.any(): ref = np.maximum(1e-6, np.percentile(B[:len(P)][wall], 60, axis=0)); r = B[:len(P)][leaf_] / ref; B[:len(P)][leaf_] = ref * np.where(r > 1, 1 + (r - 1) * .33, r)
    for n in [n for n in m.names if n.startswith('door.') and n.count('.') < 9]: # the side of a leaf that looks into the next room is seen when it stands open: then it has about the light of the front
        q = pt == m.names.index(n); hz = m.movers[n.removesuffix('.far').removesuffix('.wheel')]['pivot'][2] + .07; fr = (pt == m.names.index(n.removesuffix('.far').removesuffix('.wheel'))) & (N[:, 2] > .9) & (P[:, 2] > hz + .04); dark = q & (P[:, 2] < hz + .012)
        if dark.any() and fr.any(): flat = -N[dark][:, 2:3]; near = np.clip((hz + .0005 - P[dark][:, 2:3]) / .05, 0, 1); B[:len(P)][dark] = np.median(B[:len(P)][fr], 0) * np.where(flat > .7, .74 + .24 * near, .50 + .30 * N[dark][:, 1:2] + .10 * near) # the ribs stand out: what looks up is lighter, the plate between them a little darker than they are
    for x, y0, y1, w, z, g in m.throats: # light comes through an open door from the other side too, which is not there when this room is worked out alone
        u, v, s = np.abs(P[:, 0] - x), np.maximum(y0 - P[:, 1], P[:, 1] - y1), (P[:, 2] - z) * g; away = np.maximum(u - w / 2, v); leaf_ = np.array([n.startswith(('door.', 'back.')) for n in m.names])[pt]
        wall = (away > .11) & (away < .4) & (np.abs(s) < .07) & (N[:, 2] * g > .9) & ~leaf_; frame = (away < .105) & (s > -.3) & (s < .112) & ~leaf_
        if wall.any(): ref = np.percentile(B[:len(P)][wall], 60, axis=0); B[:len(P)][frame] = np.maximum(B[:len(P)][frame], ref * np.where(s[frame] > .06, .85, .6)[:, None] * (.8 + .2 * np.abs(N[frame][:, 2:3]))) # the leaf that stands shut before the frame while the light is worked out doesn't keep it dark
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
