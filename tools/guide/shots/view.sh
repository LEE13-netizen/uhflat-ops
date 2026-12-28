cd /home/user/uhflat-ops; node tools/guide/build-sheet.js "$1"; cd /tmp/claude-0/s/845683449104/scratchpad; rm -f pg-*; O=$(sed -n 's/^out: //p' "/home/user/uhflat-ops/docs/사용가이드/책자/$1.md"); pdftoppm -r 75 -png "/home/user/uhflat-ops/docs/사용가이드/책자/$O.pdf" pg 2>/dev/null; python3 -c "
from PIL import Image
import glob
L=[Image.open(f) for f in sorted(glob.glob('pg-*.png'))];w,h=L[0].size
o=Image.new('RGB',(3*(w+8),(len(L)+2)//3*(h+8)),'#888')
for i,x in enumerate(L):o.paste(x,(i%3*(w+8),i//3*(h+8)))
o.save('m.png')"
