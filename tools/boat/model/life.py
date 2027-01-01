"""Where the crew can be in the living quarters: seats, berths with an open curtain, places to stand at. Writes src/dev/aboard/life-living.js, because which berths stand open and who
lies there is drawn by lot while the rooms are built. Run it again after a change of living.py or quarters.py:   python3 tools/boat/model/life.py <boat.json>"""
import sys, json, os
import numpy as np
import build_room, quarters
from structure import LEVELS
D1, D2, D3 = LEVELS[0], LEVELS[1], LEVELS[2]; BOW, AFT, STAR, PORT = 0., np.pi, np.pi / 2, -np.pi / 2; out = []
def add(zone, x, y, z, yaw, does, seat=None, **more): out.append(dict(zone=zone, at=[round(float(q), 3) for q in (x, y, z)], yaw=round(float(yaw), 2), does=does, **({} if seat is None else dict(seat=round(float(seat), 3))), **{k: round(float(v), 3) for k, v in more.items()}))
boat = json.load(open(sys.argv[1])); box = lambda id: boat_parts[id]
boat_parts = {p['id']: p['box'] for p in boat['parts'] if 'box' in p}
# mess: who eats where (table, side: -1 the bench nearer the bow, place 0 to 2 from port)
for t, s, k, does in ((0, -1, 1, 'eat'), (0, 1, 0, 'eat'), (1, -1, 2, 'eat'), (2, 1, 1, 'eat'), (2, 1, 2, 'talk'), (3, -1, 0, 'read'), (4, 1, 1, 'eat'), (5, -1, 0, 'eat'), (5, -1, 1, 'talk'), (5, 1, 1, 'eat'), (7, -1, 1, 'eat')):
    x, y, z, w, h, l = box(f'mess.{t}'); add('mess', x - w / 2 + (k + .5) * w / 3, D2, z + s * (l / 2 - .27), AFT if s < 0 else BOW, does, .47, table=.76)
add('mess', 3.96, D2, -21.35, STAR, 'cook', table=.92); add('mess', 2.46, D2, -21.6, PORT, 'serve', table=.92); add('mess', 2.75, D2, -17.45, BOW, 'wash', table=.92); add('mess', -2.5, D2, -22.92, BOW, 'stand')
# officers' mess, sick bay, cabins, washrooms
for x, s, does in ((-3.72, 1, 'read'), (-2.95, -1, 'talk'), (-2.18, 1, 'talk')): add('cabins', x, D2, -13.25 + s * .70, BOW if s > 0 else AFT, does, .50, table=.76)
add('cabins', 2.2, D2, -14.25, BOW, 'work'); add('cabins', 4.25, D2, -10.41, BOW, 'work', .50); add('cabins', -4.05, D2, -10.72, PORT, 'wash'); add('bunks', 1.52, D3, -12.13, STAR, 'wash'); add('bunks', .28, D3, -11.1, AFT, 'talk'); add('bunks', .22, D3, -10.1, BOW, 'talk')
# deck 1: captain, radio, office, laundry, stores
add('lobby', 1.62, D1, -12.28, PORT + .35, 'read', .50); add('lobby', -1.60, D1, -11.95, PORT, 'type', .47, keys=.57)
for k in range(2): add('torpedo.1', -1.80, D1, (-48.42, -47.12)[k], PORT, 'type', .47, keys=.44)
add('torpedo.1', -1.66, D1, -44.72, PORT, 'count'); add('torpedo.1', 1.74, D1, -47.1, STAR, 'count')
# forward, deck 2: study and exercise
for t, s, k, does in ((0, 1, 1, 'read'), (1, -1, 1, 'read'), (1, 1, 1, 'sit')): x, y, z, w, h, l = box(f'study.{t}'); add('torpedo.2', x - w / 2 + (k + .5) * w / 3, D2, z + s * (l / 2 - .27), AFT if s < 0 else BOW, does, .47, table=.76)
add('torpedo.2', -.82, D2, -42.0, PORT, 'stand')   # before the dumbbells; nobody can ride the bicycle yet
# who sleeps: berths whose curtain stands open, made and with nothing lying on them
for zone, want in (('bunks', 11), ('torpedo.2', 3), ('cabins', 1)):
    quarters.BERTHS.clear(); build_room.find(zone)(boat); free = sorted(quarters.BERTHS, key=lambda b: (b[1], b[4])); free = [free[i] for i in np.unique(np.linspace(0, len(free) - 1, want).round().astype(int))] if free else []
    for st, i, x, y, z, yaw in free: lev = D3 if zone == 'bunks' else D2; add(zone, x, lev, z, (yaw + 2 * np.pi) % (2 * np.pi) - np.pi, 'sleep', high=y - lev)
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../src/dev/aboard/life-living.js')
with open(root, 'w') as f:
    f.write("// Where the crew can be in the living quarters: written by tools/boat/model/life.py, not by hand. at: the floor there (sleep: under the middle of the mattress), yaw: where one looks\n// (0 the bow, pi / 2 starboard; sleep: where the feet point), seat, high, table: height of the seat, the mattress, the table or counter above the floor.\nexport const LIFE = [\n")
    for q in out: f.write('  { ' + ', '.join(f"{k}: {json.dumps(v) if not isinstance(v, str) else chr(39) + v + chr(39)}" for k, v in q.items()) + ' },\n')
    f.write('];\n')
print(len(out), 'places;', sum(q['does'] == 'sleep' for q in out), 'berths')
