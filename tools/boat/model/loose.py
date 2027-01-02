"""The loose things of the living quarters (marks of loosened.py), each with its box in the boat's metres, checked against the finished rooms in src/assets/aboard: every triangle of the thing lies in
its box, and none of anything else. Writes src/dev/aboard/loose-living.js. Run it again after a change of living.py or quarters.py, once the rooms are built:
python3 tools/boat/model/loose.py <boat.json> [--rooms folder]"""
import sys, json, os, subprocess, tempfile, collections
import numpy as np
from scipy.spatial import cKDTree
import build_room
here = os.path.dirname(os.path.abspath(__file__)); root = here + '/../../..'; boat = json.load(open(sys.argv[1])); rooms = sys.argv[sys.argv.index('--rooms') + 1] if '--rooms' in sys.argv else root + '/src/assets/aboard'
ZONES = ('mess', 'cabins', 'bunks', 'lobby', 'torpedo.1', 'torpedo.2'); MOST, EDGE, MANY = .66, .0006, dict(tin=18, book=18, sauce=12, mug=12, cushion=14, pillow=14) # metres: the longest side of a thing; air round it, a few steps of the file's numbers; how many of a kind in one room, otherwise 10
def node(code, *args): return subprocess.run(['node', '--input-type=module', '-e', "import fs from 'node:fs'; const [r, f, out] = process.argv.slice(1); " + code, os.path.abspath(root), *args], check=True, capture_output=True, text=True).stdout
def finished(zone, out):
    """Corners of every triangle of a finished room"""
    node("""globalThis.fetch = async () => new Response(fs.readFileSync(f)); const { unpack } = await import(r + '/src/dev/aboard/read.js'), d = await unpack(f);
fs.writeFileSync(out + '/p', Buffer.from(new Float32Array(d.a.position.array).buffer)); fs.writeFileSync(out + '/i', Buffer.from(Uint32Array.from(d.a.index.array).buffer));""", f'{rooms}/{zone}.bin', out)
    return np.fromfile(out + '/p', np.float32).reshape(-1, 3).astype(float)[np.fromfile(out + '/i', np.uint32).reshape(-1, 3)]
def picked(boxes, low, high, out):
    """Which triangles the page takes for each box (pick in loose.js): only shapes that lie wholly inside it, never what reaches into it"""
    near = [np.nonzero(((low <= b[3:]) & (high >= b[:3])).all(1))[0] for b in boxes]; json.dump([[b.tolist(), n.tolist()] for b, n in zip(boxes, near)], open(out + '/b', 'w'))
    return [n[np.array(k, int)] for n, k in zip(near, json.loads(node("""const { pick } = await import(r + '/src/dev/aboard/loose.js'), read = (n) => new Uint8Array(fs.readFileSync(out + n)).buffer, p = new Float32Array(read('/p')), all = new Uint32Array(read('/i'));
console.log(JSON.stringify(JSON.parse(fs.readFileSync(out + '/b')).map(([box, near]) => { const index = new Uint32Array(near.length * 3); near.forEach((t, k) => { for (let j = 0; j < 3; j++) index[k * 3 + j] = all[t * 3 + j]; }); const was = index.slice(); pick({ box }, p, index); return near.map((_, k) => k).filter((k) => index[k * 3] === index[k * 3 + 1] && was[k * 3] !== was[k * 3 + 1]); })));""", '-', out)))]
def on(p, tri, off=.0003):
    """Does p lie in one of these triangles? Long edges of a thing were divided while the room was finished (seams in build_room.py), so its triangles are not all the same as in the model"""
    a, u, v = tri[:, 0], tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]; n = np.cross(u, v); A = (n * n).sum(1); ok = A > 1e-16; a, u, v, n, A = a[ok], u[ok], v[ok], n[ok], A[ok]; w = p - a; t = (np.cross(w, v) * n).sum(1) / A; s = (np.cross(u, w) * n).sum(1) / A
    return bool(((np.abs((w * n).sum(1)) / np.sqrt(A) < off) & (t > -.01) & (s > -.01) & (t + s < 1.01)).any())
lines, why = [], collections.Counter()
for zone in ZONES:
  with tempfile.TemporaryDirectory() as tmp:
    m = build_room.find(zone)(boat); T = finished(zone, tmp); low, high, mid = T.min(1), T.max(1), T.mean(1); P = np.concatenate(m.P); good, may, ends = [], [], [] # ends: where everything is that is marked
    for o in m.loosed:
        a, b = o['lists']; Q = np.concatenate(m.P[a:b]); lo, hi = Q.min(0), Q.max(0); name = f"{zone} {o['name']}"
        if o['lettered']: why[name + ': lettering of its own'] += 1; continue
        if (hi - lo).max() > MOST: why[name + ': too big'] += 1; continue
        tri = np.concatenate(m.F[a:b]); inside = np.nonzero(((mid > lo - .002) & (mid < hi + .002)).all(1))[0]; d = cKDTree(P[tri].mean(1)).query(mid[inside])[0] if len(inside) else np.zeros(0); mine = inside[d < .0005]
        if not len(mine): why[name + ': not in the finished room'] += 1; continue
        ends.append((id(o), lo, hi)); may.append((o, low[mine].min(0) - EDGE, high[mine].max(0) + EDGE, mine, tri))
    for (o, lo, hi, mine, tri), got in zip(may, picked([np.concatenate([q[1], q[2]]) for q in may], low, high, tmp)):
        name = f"{zone} {o['name']}"; other = [i for i in np.setdiff1d(got, mine) if not on(mid[i], P[tri])]; left = np.setdiff1d(mine, got)
        if other or len(left): why[name + (': takes others along' if other else ': hangs together with something else')] += 1; '--why' in sys.argv and print(name, len(other), 'others', len(left), 'left of', len(mine), np.round(lo, 2).tolist()); continue
        if any(i != id(o) and abs(l[1] - hi[1]) < .022 and h[1] > hi[1] and (w := np.minimum(h, hi) - np.maximum(l, lo))[[0, 2]].min() > 0 and w[0] * w[2] > .25 * (h - l)[0] * (h - l)[2] for i, l, h in ends): why[name + ': something lies on it'] += 1; continue # it would be left in the air
        good.append((o, lo, hi)); why[name + ': good'] += 1
    kinds = collections.defaultdict(list)
    for g in good: kinds[g[0]['name']].append(g)
    for name, all_ in sorted(kinds.items()): # so many of one kind, spread over the room: nobody tells two hundred tins from twenty
        n = MANY.get(name, 10); all_ = [all_[i] for i in np.unique(np.linspace(0, len(all_) - 1, min(n, len(all_))).round().astype(int))]
        for i, (o, lo, hi) in enumerate(all_): lines.append(dict(id=f'{zone}.{name}.{i}', zone=zone, box=[round(float(v), 4) for v in (*lo, *hi)], kind=o['kind']))
for k, v in sorted(why.items()): print(v, k)
with open(root + '/src/dev/aboard/loose-living.js', 'w') as f:
    f.write("// What can come loose in the living quarters, for loose.js: written by tools/boat/model/loose.py, not by hand. box: [x0, y0, z0, x1, y1, z1] in the boat's metres, holds the whole thing and no whole\n// triangle of anything else in the finished room. kind: floats, sinks, soaks (floats, and goes down after a while)\nexport const LOOSE_LIVING = [\n")
    for o in lines: f.write(f"  {{ id: '{o['id']}', zone: '{o['zone']}', box: {json.dumps(o['box'])}, kind: '{o['kind']}' }},\n")
    f.write('];\n')
print(len(lines), 'things:', dict(collections.Counter(o['zone'] for o in lines)), dict(collections.Counter(o['kind'] for o in lines)))
