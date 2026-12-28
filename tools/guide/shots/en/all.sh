cd $(dirname $0)/..; export OV=${OV-$PWD/../wt-i18n} NEW=1 PT=8772 S=$PWD CAP=$PWD/../g
(ONLY="scan" timeout 110 node en/scan.js > en/s1 2>&1 & ONLY="room row" timeout 110 node en/scan.js > en/s2 2>&1 & ONLY="c1 c2" timeout 110 node en/h1.js > en/s4 2>&1 & ONLY="c3 c4 c5 lost" timeout 110 node en/h1.js > en/s5 2>&1 & for j in hmbar hmback hmchat; do ONLY=$j timeout 60 node en/pcl.js > en/s3-$j 2>&1 & done; wait)
cat en/s1 en/s2 | grep -v "proxy\|^TABS\|^SEARCH" ; grep -h "^KO\|^ERR" en/s3-* en/s4 en/s5
