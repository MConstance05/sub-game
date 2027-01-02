# Low lamps along the ways: small hooded lamps at the height of the shin, on whatever stands beside the way, so that floors, doorsteps and ladders can be seen with the white light off. Red at night, and
# from their own batteries in emergency light. Every room gets them here, after its own script has run, where a ray from the way meets a firm, flat, still surface and nothing stands before it. Needs the places
# where people walk (cells.json, from tools/boat/cells.mjs, made by build.sh). A room that wants none at some places sets m.no_low = [(x0, x1, z0, z1, floor)]
import json, os, numpy as np
from embreex import rtcore_scene as rtcs
from embreex.mesh_construction import TriangleMesh
from kit import SURFACES
from parts import K
H, REACH, SEES, APART = .30, 1.7, 2.1, 1.2; HOOD = 0x8f9690; FIRM = [SURFACES.index(s) for s in ('paint', 'steel', 'plastic', 'gloss', 'wood') if s in SURFACES]
def low(m):
    """The lamp itself, its back at zero, shining at +z and down"""
    m.box(.21, .088, .008, K['graphite'], 'paint', r=.006, at=(0, 0, .002)); m.box(.19, .014, .05, HOOD, 'paint', r=.005, at=(0, .031, .028)); m.box(.012, .062, .046, HOOD, 'paint', r=.004, at=(-.089, -.004, .027)); m.box(.012, .062, .046, HOOD, 'paint', r=.004, at=(.089, -.004, .027))
    m.box(.19, .022, .006, HOOD, 'paint', r=.002, at=(0, .027, .0505)) # its lip: nobody looks into the lamp, and no beam goes up
    for s in (-1, 1): m.rod(.004, .004, K['steel'], 'steel', n=6, at=(s * .098, .034, .007))
    with m.push((0, -.006, .024), ('x', .98)): m.box(.166, .046, .010, K['trim'], 'steel', r=.002, at=(0, 0, -.0062)); m.lamp('low', .156, .036, 1.0)
def place(m, boat, name, folder):
    f = os.path.join(folder, 'cells.json')
    if not os.path.exists(f): print('no cells.json: no low lamps'); return []
    cells = np.array(json.load(open(f)).get(name, []), float); P, N, U, C, L, F = m.arrays()
    if not len(cells): return []
    tag = np.concatenate([np.full(len(q), t) for t, q in zip(m.tags, m.F)]); moves = np.array([n in m.movers or n.split('.')[0] in ('torpedo', 'silo', 'cruise', 'sam') and n in m.movers for n in m.names]); firm = np.isin(L[F[:, 0]], FIRM) & ~moves[tag]
    scene = rtcs.EmbreeScene(); keep = TriangleMesh(scene, P[F].astype(np.float32)); run = lambda O, D: scene.run(np.asarray(O, np.float32), np.asarray(D, np.float32), output=1)
    ang = np.arange(16) * np.pi / 8; D = np.stack([np.sin(ang), 0 * ang, np.cos(ang)], -1); O = np.repeat(cells + [0, H, 0], 16, 0); d = np.tile(D, (len(cells), 1)); r = run(O, d); hit = (r['primID'] >= 0) & (r['tfar'] < REACH) & (r['tfar'] > .22); g = r['primID'][hit].astype(int); n = np.cross(P[F[g, 1]] - P[F[g, 0]], P[F[g, 2]] - P[F[g, 0]]); n /= np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]
    n *= -np.sign((n * d[hit]).sum(1))[:, None]; at = O[hit] + d[hit] * r['tfar'][hit][:, None]; ok = firm[g] & (np.abs(n[:, 1]) < .12) & ((n * -d[hit]).sum(1) > .8); at, n = at[ok], n[ok]; n[:, 1] = 0; n /= np.linalg.norm(n, axis=1)[:, None]
    for a, b, c, e, y in getattr(m, 'no_low', []): q = ~((at[:, 0] > a) & (at[:, 0] < b) & (at[:, 2] > c) & (at[:, 2] < e) & (np.abs(at[:, 1] - H - y) < .1)); at, n = at[q], n[q]
    for q in boat['doors']: # never where a door swings or its frame stands
        x, y, z = q['at']; k = ~((np.abs(at[:, 1] - H - y) < .1) & (np.hypot(at[:, 0] - x, at[:, 2] - z) < q['wide'] / 2 + .25)); at, n = at[k], n[k]
    if not len(at): return []
    side = np.stack([n[:, 2], 0 * n[:, 0], -n[:, 0]], -1); flat = np.ones(len(at), bool) # the ground under the whole plate: even, firm, nothing in front of it
    for a, h in [(a, h) for a in (-.125, -.06, 0, .06, .125) for h in (-.055, 0, .055)]:
        o = at + n * .2 + side * a + [0, h, 0]; r = run(o, -n); j = r['primID'].astype(int); flat &= (j >= 0) & (np.abs(r['tfar'] - .2) < .005) & firm[np.maximum(j, 0)]
    for h in np.arange(-.15, .16, .05): # and only on what stands on the floor and goes on above: bulkheads, cabinets, plinths. Not on a bicycle, a rail, a table's edge or a case that is carried away
        for a in (-.11, .11): o = at + n * .2 + side * a + [0, h, 0]; r = run(o, -n); flat &= (r['primID'] >= 0) & (np.abs(r['tfar'] - .2) < .035)
    flat &= ~np.isin(tag[np.maximum(run(at + n * .2, -n)['primID'].astype(int), 0)], [i for i, q in enumerate(m.names) if q.split('.')[0] in ('gym', 'kit', 'table', 'plot', 'freezer', 'cold', 'leaf', 'shoring')]); at, n = at[flat], n[flat]
    if not len(at): return []
    # as few as it takes to see every place of the way: each time the one that shows most that is still in the dark
    near = lambda a, v: (lambda w: (np.linalg.norm(w, axis=1) < SEES) & ((w * v).sum(1) > .12 * np.linalg.norm(w, axis=1)) & (np.abs(cells[:, 1] - a[1] + H) < .1))(cells - a * [1, 0, 1] - [0, 1, 0] * cells[:1] * 0 - np.stack([0 * cells[:, 0], cells[:, 1], 0 * cells[:, 0]], -1)); S = []
    for a, v in zip(at, n):
        s = near(a, v); i = np.nonzero(s)[0]
        if len(i): o = np.repeat((a + v * .06)[None], len(i), 0); w = cells[i] + [0, .25, 0] - o; l = np.linalg.norm(w, axis=1); r = run(o, w / l[:, None]); s[i] = ~((r['primID'] >= 0) & (r['tfar'] < l - .05))
        S.append(s)
    S = np.array(S); left = np.ones(len(cells), bool); free = np.ones(len(at), bool); got = []
    while True:
        k = (S & left).sum(1) * free; b = int(k.argmax())
        if k[b] < 2: break
        got.append(b); left &= ~S[b]; free &= np.linalg.norm(at - at[b], axis=1) > APART
    for b in got:
        with m.push(at[b] + n[b] * .002, ('y', float(np.arctan2(n[b, 0], n[b, 2])))): low(m)
    print(name, len(got), 'low lamps;', int(left.sum()), 'of', len(cells), 'places without one'); return cells[left]
