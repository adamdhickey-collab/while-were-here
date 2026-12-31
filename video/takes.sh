#!/bin/sh
# Voice part $1 from the recordings in dist/video/takes: chN-K-a.mp3 and chN-K-b.mp3,
# piece K, two takes. The text of each piece is in dist/video/chN/say-K.txt.
T=dist/video/takes; list=
for a in $T/ch$1-*-a.mp3; do b=${a%-a.mp3}-b.mp3; [ -f "$b" ] && a="$a|$b"; list="$list${list:+,}$a"; done
exec node video/voice.mjs --part "$1" --take "$list"
