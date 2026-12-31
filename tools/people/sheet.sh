#!/bin/sh
# sheet.sh out.jpg columns width pictures...
O=$1; C=$2; W=$3; shift 3; n=$#; I=""; F=""; L=""; i=0
for f in "$@"; do I="$I -i $f"; F="$F[$i:v]scale=$W:-2,pad=iw+4:ih+4:0:0:black[v$i];"; L="$L[v$i]"; i=$((i+1)); done
if [ $n -eq 1 ]; then ffmpeg -loglevel error -y $I -vf scale=$W:-2 $O; exit; fi
for f in "$@"; do :; done; R=$(( (n+C-1)/C )); H=$(ffprobe -v error -show_entries stream=width,height -of csv=p=0 $1 | awk -F, -v w=$W '{h=int(w*$2/$1/2+.5)*2; print h+4}')
P=""; i=0; while [ $i -lt $n ]; do P="$P$(( (i%C)*(W+4) ))_$(( (i/C)*H ))|"; i=$((i+1)); done
ffmpeg -loglevel error -y $I -filter_complex "$F${L}xstack=inputs=$n:layout=${P%|}:fill=black" -q:v 3 $O
