# 2027-01-01 판(jan01.js) 그림 자르기
from PIL import Image,ImageDraw
B='/tmp/claude-0/s/845683449104/scratchpad/bk/';P='/home/user/uhflat-ops/docs/사용가이드/책자/'
def load(s):return Image.open(B+s+'.png').convert('RGB')
def put(i,d):i.resize((i.width*2//3,i.height*2//3),Image.LANCZOS).save(P+d+'.png',optimize=True)
for s,d in (('j-dlv','룸메이드-그림/dlv'),('j-dlv-en','Room-attendant-en-그림/dlv')):put(load(s),d)
for s,D in (('j-more',("하우스맨",)),('j-more-en',('Houseman-en',))):
    i=load(s);a=i.crop((0,int(i.height*(.25 if s=='j-more' else .205)),i.width,int(i.height*(.47 if s=='j-more' else .385))));b=i.crop((0,int(i.height*(.69 if s=='j-more' else .557)),i.width,int(i.height*(.975 if s=='j-more' else .785))))
    o=Image.new('RGB',(i.width,a.height+b.height),'white');o.paste(a,(0,0));o.paste(b,(0,a.height))
    ImageDraw.Draw(o).rectangle((0,0,int(i.width*.39),int(i.height*.016)),fill='white')   # 위 줄의 청소 색 자투리
    for d in D:put(o,d+'-그림/dlv')
i=load('j-owed-warn');m=Image.new('L',i.size,0);ImageDraw.Draw(m).rounded_rectangle((0,0,i.width-1,i.height-1),60,fill=255);o=Image.new('RGB',i.size,'white');o.paste(i,(0,0),m);put(o,'프론트-그림/정비확인')
for n,y in (('prob',0),('lost',220)):   # 영어 룸메이드 6쪽 자리를 줄이려고 누를 줄만 남김
    f=P+'Room-attendant-en-그림/'+n+'.png';i=Image.open(f)
    if i.height>300:i.crop((0,y,i.width,y+220)).save(f,optimize=True)
