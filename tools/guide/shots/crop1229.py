# 프론트 책 2026-12-29 판: 새로 자른 그림
from PIL import Image
B='/tmp/claude-0/s/845683449104/scratchpad/bk/';D='/home/user/uhflat-ops/docs/사용가이드/책자/프론트-그림/'
o=lambda n:Image.open(B+n+'.png').convert('RGB')
i=o('rc-find');W=i.width
def stack(i,L):
    r=Image.new('RGB',(i.width,sum(b-a for a,b in L)),'white');y=0
    for a,b in L:r.paste(i.crop((0,a,i.width,b)),(0,y));y+=b-a
    return r
print(i.size)
r=stack(i,[(24,256),(368,634),(764,888),(1206,i.height-6)]);r=r.crop((22,0,W-22,r.height));r.save(D+'룸체인지.png',optimize=True)
s=o('row-sent');print(s.size);s.crop((4,4,s.width-2,s.height-6)).save(D+'보냄.png',optimize=True)
