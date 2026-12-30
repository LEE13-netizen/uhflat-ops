# 키핑 책 2026-12-29 판(603 · 604): 청소표 줄 · 룸메이드 카드
from PIL import Image
B='/tmp/claude-0/s/845683449104/scratchpad/bk/';P='/home/user/uhflat-ops/docs/사용가이드/책자/'
def c(s,d,t=4,l=4,r=4,b=8):
    i=Image.open(B+s+'.png').convert('RGB');i.crop((l,t,i.width-r,i.height-b)).save(P+d+'.png',optimize=True)
def v(s,d,L):
    i=Image.open(B+s+'.png').convert('RGB');o=Image.new('RGB',(i.width,sum(b-a for a,b in L)),'white');y=0
    for a,b in L:o.paste(i.crop((0,a,i.width,b)),(0,y));y+=b-a
    o.resize((o.width*2//3,o.height*2//3),Image.LANCZOS).save(P+d+'.png',optimize=True)   # 휴대폰 그림은 3배로 찍혀 2배로 줄임
for bk,e in (('하우스맨',''),('Houseman-en','-en')):
    v('hk-1001-open'+e,bk+'-그림/row1',[(176,496)]);v('hk-1101-open'+e,bk+'-그림/plus',[(176,316),(414,586)])
c('../bk/hrow2','하우스맨-그림/row2',6,0,0,10);c('../bken/hrow2','Houseman-en-그림/row2',6,0,0,10)
v('hk-1001-open','키핑부서장-그림/row1',[(176,496)])
for n in 'plus','waitinsp':c(n,'룸메이드-그림/'+n,8,0,0,0)
for n in 'plus','waitinsp','guest','late':c(n+'-en','Room-attendant-en-그림/'+n,8,0,0,0)
c('../bken/norm','Room-attendant-en-그림/norm',44,14,14,10)
c('norm-ko','룸메이드-그림/norm',44,14,14,196)
