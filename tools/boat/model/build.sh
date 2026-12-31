#!/bin/bash
# The finished control room, from the boat's description to the files of the page. Needs python3 with numpy, scipy, pillow, fonttools, embreex
#   bash tools/boat/model/build.sh [folder for what is in between] [rays, 256 for the real one, 48 for a look]
set -e; here=$(cd "$(dirname "$0")" && pwd); root=$here/../../..; out=${1:-/tmp/boat-build}; mkdir -p "$out"
node --input-type=module -e "import b from '$root/src/dev/boats/next.js'; import fs from 'fs'; fs.writeFileSync('$out/boat.json', JSON.stringify(b, (k, v) => (typeof v === 'function' ? undefined : v)))"
python3 "$here/surfaces.py" "$root/src/assets/aboard/surfaces.webp" & python3 "$here/build_room.py" "$out/boat.json" "$out" "${2:-256}"; wait
cp "$out/room.bin" "$root/src/assets/aboard/control.bin"; python3 -c "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], lossless=True)" "$out/words.png" "$root/src/assets/aboard/control-words.webp"
