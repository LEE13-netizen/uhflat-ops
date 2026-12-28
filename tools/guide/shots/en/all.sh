cd /tmp/claude-0/s/845683449104/scratchpad/w8; export OV= NEW=1 PT=8772 S=$PWD CAP=$PWD/../g L2=en NODE_PATH=$(npm root -g)
one(){ L2=en ONLY=$2 timeout 170 node en/$1.js > lg/en-$1-$2 2>&1; echo "$? en/$1 $2" >> lg/_rc2; }; export -f one; rm -f lg/_rc2
for f in h1 m2 ne pcl norm; do for j in $(grep -oE "job\('[a-z0-9A-Z_-]+'" en/$f.js|cut -d"'" -f2|sort -u); do echo "$f $j"; done; done | xargs -P4 -L1 bash -c 'one $0 $1'
[ -s /dev/null ]; one norm x; L2=en timeout 170 node norm-ko.js > lg/norm-ko 2>&1; echo DONE
