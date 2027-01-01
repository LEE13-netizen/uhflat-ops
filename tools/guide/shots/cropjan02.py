# 2027-01-02 판(jan02.js) 그림 자르기. 부서장 카드 그림은 tools/qa/ui-easy.js가 찍은 easy-4-boss(OUT=폴더)
from PIL import Image
B='/tmp/claude-0/s/845683449104/scratchpad/bk/';EZ=B+'../ez/easy-4-boss.png';P='/home/user/uhflat-ops/docs/사용가이드/책자/'
def put(i,*D):
    i=i.resize((i.width*2//3,i.height*2//3),Image.LANCZOS)
    for d in D:i.save(P+d+'.png',optimize=True)
def load(s):return Image.open(s if '/' in s else B+s+'.png').convert('RGB')
def rows(s,L,bg='white'):   # L = (위, 아래) 화면 px
    i=load(s);o=Image.new('RGB',(i.width,sum(b-a for a,b in L)*3),bg);y=0
    for a,b in L:o.paste(i.crop((0,a*3,i.width,b*3)),(0,y));y+=(b-a)*3
    return o
put(rows('h-end-fo',[(205,318),(820,950),(1018,1096)]),'인수인계-그림/hvend','프론트야간-그림/근무끝')
put(load('h-new-fo'),'인수인계-그림/hvnew');put(rows('h-open-fo',[(0,207)]),'인수인계-그림/hvopen')
put(load('h-new-hk'),'하우스맨-그림/recv');put(load('h-new-hk-en'),'Houseman-en-그림/recv')
put(rows('h-end-fo',[(822,954)]),'하우스맨-그림/left','키핑부서장-그림/left');put(rows('h-end-fo-en',[(934,1118)]),'Houseman-en-그림/left')
i=load('h-old');o=Image.new('RGB',(i.width*8//5,i.height),i.getpixel((3,3)));o.paste(i,(0,0));put(o,'부서장-그림/hv')
put(load('u-last'),'룸메이드-그림/undo');put(load('u-last-en'),'Room-attendant-en-그림/undo')
put(load('u-plus'),'룸메이드-그림/plus');put(load('u-plus-en'),'Room-attendant-en-그림/plus')
for n in '123':put(load('e-'+n),'룸메이드간편-그림/ez'+n)
i=load('e-4');k=i.height/746.5;put(i.crop((0,int(20*k),i.width,int(232*k))),'룸메이드간편-그림/_a')
a=i.crop((0,int(24*k),i.width,int(234*k)));b=i.crop((0,int(412*k),i.width,int(508*k)));o=Image.new('RGB',(i.width,a.height+b.height),'white');o.paste(a,(0,0));o.paste(b,(0,a.height));put(o,'룸메이드간편-그림/ez4')
import os;os.remove(P+'룸메이드간편-그림/_a.png')
put(load('e-2'),'키핑부서장-그림/ez2')
i=load('e-title');put(i.crop((0,258,i.width,608)),'키핑부서장-그림/eztitle')
i=load(EZ);a=i.crop((40,560,1130,1150));b=i.crop((40,1425,1130,2015));o=Image.new('RGB',(1090,1180),'white');o.paste(a,(0,0));o.paste(b,(0,590));put(o,'키핑부서장-그림/ezboss')
