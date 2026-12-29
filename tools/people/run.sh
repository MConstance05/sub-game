#!/bin/bash
# run.sh <step> [arguments]: runs a step (<step>.py) in Blender, without its chatter
cd "$(dirname "$0")"; F=$1; shift; B=${BLENDER:-../../../../tools/blender/blender.exe}
export PYTHONPATH="$(cygpath -m "$PWD" 2>/dev/null || pwd)" PYTHONDONTWRITEBYTECODE=1
set -o pipefail; "$B" -b --python-use-system-env --factory-startup --python-exit-code 1 -P "$F.py" -- "$@" </dev/null 2>&1 | { grep --line-buffered -vE "WARN|^Fra|^Blender|^$|Time:|Remaining|Saved|Read blend|blend  "; true; }
