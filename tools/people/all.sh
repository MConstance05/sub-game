#!/bin/bash
# all.sh: from the painted pieces to the files of the game (export, pictures, movements, one GLB)
cd "$(dirname "$0")"; set -e; bash run.sh export > /dev/null & A=$!; bash run.sh webp > /dev/null & B=$!; wait $A; wait $B; node moves.mjs; node pack.mjs | grep -E "GLB|level"
