#!/bin/bash
# Finished rooms, from the boat's description to the files of the page. Needs python3 with numpy, scipy, pillow, fonttools, embreex
#   bash tools/boat/model/build.sh <room> [<room> ...] [--rays 256 for the real one, 48 for a look] [--surfaces] [--into folder for what is in between]
set -e; here=$(cd "$(dirname "$0")" && pwd); root=$here/../../..; out=/tmp/boat-build; rays=256; rooms=(); surf=
while [ $# -gt 0 ]; do case "$1" in --rays) rays=$2; shift 2;; --into) out=$2; shift 2;; --surfaces) surf=1; shift;; *) rooms+=("$1"); shift;; esac; done; mkdir -p "$out"
node --input-type=module -e "import b from '$root/src/dev/boats/next.js'; import fs from 'fs'; fs.writeFileSync('$out/boat.json', JSON.stringify(b, (k, v) => (typeof v === 'function' ? undefined : v)))"
node "$root/tools/boat/cells.mjs" "$out/cells.json"
if [ -n "$surf" ]; then python3 "$here/surfaces.py" "$root/src/assets/aboard/surfaces.webp"; fi
for r in "${rooms[@]}"; do python3 "$here/build_room.py" "$out/boat.json" "$out" "$r" "$rays"; cp "$out/$r.bin" "$root/src/assets/aboard/$r.bin"; python3 -c "import sys; from PIL import Image; Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2], lossless=True)" "$out/$r-words.png" "$root/src/assets/aboard/$r-words.webp"; done
