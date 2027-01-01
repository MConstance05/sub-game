#!/bin/bash
# all.sh: from the painted pieces to the files of the game (export, pictures, movements, one GLB)
cd "$(dirname "$0")"; set -e; bash run.sh export > "${TMPDIR:-/tmp}/export.log" & A=$!; bash run.sh webp > /dev/null & B=$!; wait $A || { tail -n 5 "${TMPDIR:-/tmp}/export.log"; exit 1; }; wait $B; node moves.mjs; node pack.mjs | grep -E "GLB|level|shapes"
