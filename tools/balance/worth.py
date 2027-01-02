# What one of each thing is worth, from many rounds between different loadouts (field.js): how much it moves the chance of winning, as log odds, with its error
import json, sys
import numpy as np
rows = [json.loads(l) for f in sys.argv[1:] for l in open(f)]
LOT = dict(podair=12, podshield=21, podgun=24)
keys = ['torpedo', 'needle', 'nuketorp', 'tomahawk', 'missile', 'hyper', 'icbm', 'deep', 'rockets', 'podair', 'podshield', 'podgun', 'mine', 'decoy', 'anti', 'sam', 'plane', 'heli', 'jet']
x = np.array([[(r['a'].get(k, 0) - r['b'].get(k, 0)) / LOT.get(k, 1) for k in keys] for r in rows], float); y = np.array([r['s'] for r in rows]); b = np.zeros(len(keys)); R = np.eye(len(keys)) * 0.5
for _ in range(30):
    p = 1 / (1 + np.exp(-x @ b)); H = x.T @ (x * (p * (1 - p))[:, None]) + R; b += np.linalg.solve(H, x.T @ (y - p) - R @ b)
e = np.sqrt(np.diag(np.linalg.inv(H))); p = 1 / (1 + np.exp(-x @ b))
print(len(rows), 'rounds, mean', round(np.mean([r['t'] for r in rows])), 's, right', round(np.mean((p > .5) == (y > .5)), 3))
for k, v, w in sorted(zip(keys, b, e), key=lambda q: -q[1]):
    o = {'rockets': 'rocket', 'jet': 'bomb'}.get(k, k); used = sum(r['f' + s].get(k, 0) for r in rows for s in 'ab'); had = sum(r[s].get(k, 0) for r in rows for s in 'ab'); hurt = sum(r['h' + s].get(o, 0) for r in rows for s in 'ab')
    print(f'{k:10} {v:+.3f} ±{1.96 * w:.3f}  in torpedoes {v / b[0]:5.2f}   taken {had:6} used {used:6}  hull each {hurt / max(1, used):5.1f}')
