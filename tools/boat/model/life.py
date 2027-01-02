"""Where the crew can be in the living quarters: seats, berths with an open curtain, places to stand at. Writes src/dev/aboard/life-living.js, because which berths stand open and who
lies there is drawn by lot while the rooms are built. And what people hold, sit on and work at there: src/dev/aboard/points/<zone>.json, from the marks pt() leaves in the model. Run it again after a change of living.py or quarters.py:   python3 tools/boat/model/life.py <boat.json>"""
import sys, json, os, subprocess
import numpy as np
import build_room, quarters
from structure import LEVELS
D1, D2, D3 = LEVELS[0], LEVELS[1], LEVELS[2]; BOW, AFT, STAR, PORT = 0., np.pi, np.pi / 2, -np.pi / 2; out = []
def add(zone, x, y, z, yaw, does, seat=None, **more): out.append(dict(zone=zone, at=[round(float(q), 3) for q in (x, y, z)], yaw=round(float(yaw), 2), does=does, **({} if seat is None else dict(seat=round(float(seat), 3))), **{k: v if isinstance(v, list) else round(float(v), 3) for k, v in more.items()}))
boat = json.load(open(sys.argv[1])); box = lambda id: boat_parts[id]
boat_parts = {p['id']: p['box'] for p in boat['parts'] if 'box' in p}
# mess: who eats where (table, side: -1 the bench nearer the bow, place 0 to 2 from port)
for t, s, k, does in ((0, -1, 1, 'eat'), (0, 1, 0, 'eat'), (1, -1, 2, 'eat'), (2, 1, 1, 'eat'), (2, 1, 2, 'talk'), (3, -1, 0, 'read'), (4, 1, 1, 'eat'), (5, -1, 0, 'eat'), (5, -1, 1, 'talk'), (5, 1, 1, 'eat'), (7, -1, 1, 'eat')):
    x, y, z, w, h, l = box(f'mess.{t}'); add('mess', x - w / 2 + (k + .5) * w / 3, D2, z + s * (l / 2 - .27), AFT if s < 0 else BOW, does, .47, table=.76)
add('mess', 3.96, D2, -21.35, STAR, 'cook', table=.92); add('mess', 2.46, D2, -21.6, PORT, 'serve', table=.92); add('mess', 2.75, D2, -17.45, BOW, 'wash', table=.92, basin=[.10, .46]); add('mess', -2.5, D2, -22.92, BOW, 'stand')
# officers' mess, sick bay, cabins, washrooms
for x, s, does in ((-3.72, 1, 'read'), (-2.95, -1, 'talk'), (-2.18, 1, 'talk')): add('cabins', x, D2, -13.25 + s * .70, BOW if s > 0 else AFT, does, .50, table=.76)
add('cabins', 2.2, D2, -14.25, BOW, 'work'); add('cabins', 4.25, D2, -10.41, BOW, 'work', .50, table=.785, pile=.045); add('cabins', -4.05, D2, -10.72, PORT, 'wash', table=.88, basin=[0, .43]); add('bunks', 1.52, D3, -12.13, STAR, 'wash', table=.88, basin=[.035, .28]); add('bunks', .28, D3, -11.1, AFT, 'talk'); add('bunks', .22, D3, -10.1, BOW, 'talk')
# deck 1: captain, radio, office, laundry, stores
add('lobby', 1.62, D1, -12.28, PORT + .35, 'read', .50); add('lobby', -1.60, D1, -11.95, PORT, 'type', .47, keys=.52, keysX=-.09)
for k in range(2): add('torpedo.1', -1.80, D1, (-48.42, -47.12)[k], PORT, 'type', .47, keys=.34)
add('torpedo.1', -1.66, D1, -44.72, PORT, 'count'); add('torpedo.1', 1.74, D1, -47.1, STAR, 'count')
# forward, deck 2: study and exercise
for t, s, k, does in ((0, 1, 1, 'read'), (1, -1, 1, 'read'), (1, 1, 1, 'sit')): x, y, z, w, h, l = box(f'study.{t}'); add('torpedo.2', x - w / 2 + (k + .5) * w / 3, D2, z + s * (l / 2 - .27), AFT if s < 0 else BOW, does, .47, table=.76)
add('torpedo.2', -.82, D2, -42.0, PORT, 'stand')   # before the dumbbells; nobody can ride the bicycle yet
# who sleeps: berths whose curtain stands open, made and with nothing lying on them
quarters.PARTS.update(boat_parts); models = {}
for zone, want in (('bunks', 11), ('torpedo.2', 3), ('cabins', 1), ('lobby', 0), ('mess', 0), ('torpedo.1', 0)):
    quarters.BERTHS.clear(); models[zone] = build_room.find(zone)(boat); free = sorted(quarters.BERTHS, key=lambda b: (b[1], b[4])) if want else []; free = [free[i] for i in np.unique(np.linspace(0, len(free) - 1, want).round().astype(int))] if free else []
    for st, i, x, y, z, yaw in free: lev = D3 if zone == 'bunks' else D2; add(zone, x, lev, z, (yaw + 2 * np.pi) % (2 * np.pi) - np.pi, 'sleep', high=y - lev)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../src/dev/aboard/life-living.js')
with open(root, 'w') as f:
    f.write("// Where the crew can be in the living quarters: written by tools/boat/model/life.py, not by hand. at: the floor there (sleep: under the middle of the mattress), yaw: where one looks\n// (0 the bow, pi / 2 starboard; sleep: where the feet point), seat, high, table: height of the seat, the mattress, the table or counter above the floor.\nexport const LIFE = [\n")
    for q in out: f.write('  { ' + ', '.join(f"{k}: {json.dumps(v) if not isinstance(v, str) else chr(39) + v + chr(39)}" for k, v in q.items()) + ' },\n')
    f.write('];\n')
print(len(out), 'places;', sum(q['does'] == 'sleep' for q in out), 'berths')

# ---- points: where one can stand comes from the free floor of the boat (reach in src/dev/boats/fit.js)
here = os.path.dirname(os.path.abspath(__file__)); cells = np.array(json.loads(subprocess.run(['node', '--input-type=module', '-e', """
import fs from 'node:fs'; const r = process.argv[1], { default: next } = await import(r + '/src/dev/boats/next.js'), { reach, bodyOf } = await import(r + '/src/dev/boats/fit.js'), solids = JSON.parse(fs.readFileSync(r + '/src/dev/aboard/solids.json'));
console.log(JSON.stringify(reach({ ...next, parts: [...next.parts, ...Object.values(solids).flat().map((box, i) => ({ id: 's' + i, box }))] }, bodyOf(1.79, .23)).cells))""", os.path.abspath(here + '/../../..')], capture_output=True, text=True, check=True, env={**os.environ, 'NODE_NO_WARNINGS': '1'}).stdout))
way = lambda yaw: np.array([np.sin(yaw), 0, -np.cos(yaw)]); turn = lambda v: round(float(np.arctan2(v[0], -v[2])), 2); r3 = lambda v: [round(float(q), 3) for q in v]
lost = 0
for zone, m in models.items():
    pts, places, count = [], [], {}
    def name(kind): count[kind] = count.get(kind, -1) + 1; return f'{zone}.{kind}.{count[kind]}'
    def put(o): o = dict(id=name(o['kind']), **o); pts.append(o); return o
    def stand(at, yaw=None, far=1.0, floor=None):
        """The free place nearest to at, on the same deck"""
        f = floor if floor is not None else max(q for q in LEVELS[:3] if q < at[1]); c = cells[np.abs(cells[:, 1] - f) < .1]; h = np.hypot(c[:, 0] - at[0], c[:, 2] - at[2]); i = int(np.argmin(h))
        return None if h[i] > far else r3([*c[i], turn(np.array(at) - c[i]) if yaw is None else yaw])
    marks = [dict(o) for o in m.pts]; mine = [q for q in out if q['zone'] == zone]
    for q in mine: # seats the models of other files brought along
        if 'seat' in q and not any(o['kind'] == 'seat' and np.hypot(o['at'][0] - q['at'][0], o['at'][2] - q['at'][2]) < .3 for o in marks): marks.append(dict(kind='seat', at=r3([q['at'][0], q['at'][1] + q['seat'], q['at'][2]]), face=r3(way(q['yaw'])), size=.42))
    for o in marks:
        o.pop('tier', None); a, f = np.array(o['at']), np.array(o['face'])
        if o['kind'] == 'seat': o['stand'] = stand(a, turn(f), 2.1)
        if o['kind'] == 'berth': o['stand'] = stand(a, None, 1.6)
        if o['kind'] == 'store': o['stand'] = stand(a + f * .42, None, .6); o['stand'] and o.update(stand=[*o['stand'][:3], turn(a - o['stand'][:3])])
        if 'stand' in o and o['stand'] is None: lost += 1; print('  nobody gets to', zone, o['kind'], o['at']); continue
        put(o)
    near = lambda kind, at, far: min((o for o in pts if o['kind'] == kind and np.hypot(o['at'][0] - at[0], o['at'][2] - at[2]) < far), key=lambda o: np.linalg.norm(np.array(o['at']) - at), default=None)
    for q in mine:
        id_ = name(q['does']); use = []; at = np.array(q['at']); d = way(q['yaw'])
        if q['does'] == 'sleep': b = near('berth', at + [0, q['high'], 0], .3); use = [b['id']]
        elif 'seat' in q:
            b = near('seat', at, .3); use = [b['id']]; k = near('keys', at + d * .5, .5)
            if k: k['of'] = b['id']; use.append(k['id'])
            elif 'table' in q: use.append(put(dict(kind='work', at=r3(at + d * .40 + [0, q['table'], 0]), face=[0, 1, 0], size=.4, of=b['id']))['id'])
        elif q['does'] not in ('stand', 'talk'): flat = 'table' in q and not (q['does'] == 'wash' and zone != 'mess'); use = [put(dict(kind='work', at=r3(at + d * .42 + [0, q.get('table', 1.1) if flat else 1.1, 0]), face=[0, 1, 0] if flat else r3(-d), size=.4, stand=r3([*at, q['yaw']]), of=id_))['id']]
        if use: places.append(dict(id=id_, does=q['does'], use=use))
    line = lambda l: ',\n'.join('  ' + json.dumps(o) for o in l)
    with open(f'{here}/../../../src/dev/aboard/points/{zone}.json', 'w') as f: f.write('{ "points": [\n' + line(pts) + '\n], "places": [\n' + line(places) + '\n] }\n')
    print(zone, len(pts), 'points', len(places), 'places')
