cd /tmp/claude-0/s/845683449104/scratchpad/w8; export NEW=1 PT=8772 S=$PWD CAP=$PWD/../g OUT=$PWD/au
one(){ L2=$3 ONLY=$2 timeout 170 node $1.js > lg/$1-${2:-x}-${3:-ko} 2>&1; echo "$? $1 $2 $3" >> lg/_rc; }
export -f one; rm -rf lg; mkdir lg
{ for f in b1 b2 bk1 bk2 bk3 bk4 bk5 bk5n bk6 bk7 bk8 m1 ct ctm s2 s2b s2c s2d s3 s4 au hero2 papa wk; do [ -f $f.js ] && echo "$f||"; done
for f in f1 k1 k2 k3 h1 h2 o1 d1 m2 ne; do for j in $(grep -oE "job\('[a-z0-9A-Z_-]+'" $f.js|cut -d"'" -f2|sort -u); do echo "$f|$j|"; done; done
for j in $(grep -oE "job\('[a-z0-9A-Z_-]+'" m2.js|cut -d"'" -f2|sort -u); do echo "m2|$j|en"; done; echo "ne|ne|en"
for f in h1 m2 ne pcl norm; do for j in $(grep -oE "job\('[a-z0-9A-Z_-]+'" ko/$f.js 2>/dev/null|cut -d"'" -f2|sort -u); do echo "ko/$f|$j|"; done; done; } > lg/_list
sed -i 's#ko/#ko/#' lg/_list; mkdir -p lg/ko
xargs -P4 -I{} bash -c 'IFS="|" read a b c <<< "{}"; one $a "$b" $c' < lg/_list; echo ALLDONE
