"""The lines of what can come loose in a room, without building its light: python3 tools/boat/model/loose_list.py <boat.json> <folder> <zone> [<zone> ...]
Says which boxes hold something else as well (see `loose` in machinery.py); <folder>/<zone>.json has the lines for src/dev/aboard/loose.js"""
import json, os, sys
os.environ['LOOSE_TO'] = sys.argv[2]
from build_room import find
boat = json.load(open(sys.argv[1]))
for z in sys.argv[3:]:
    find(z)(boat); print(z, len(json.load(open(os.path.join(sys.argv[2], z + '.json')))), 'loose things')
