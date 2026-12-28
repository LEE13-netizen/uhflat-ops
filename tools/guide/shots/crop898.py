from PIL import Image,ImageDraw
B='/tmp/claude-0/s/845683449104/scratchpad/';P='/home/user/uhflat-ops/docs/사용가이드/책자/'
def c(s,d,b,hit=None):
    i=Image.open(B+s+'.png').convert('RGB')
    if hit:x,y,X,Y=hit;ImageDraw.Draw(i).rounded_rectangle((x-7,y-7,X+7,Y+7),22,outline='#111',width=5)
    i.crop((b[0],b[1],min(b[2],i.width),min(b[3],i.height))).save(P+d+'.png',optimize=True)
F='프론트-그림/'
c('bk/hero-pc',F+'배치도',(1550,900,2840,1612))
for s,d in (('req','채팅-불출'),('fix','채팅-하자'),('clean','채팅-청소'),('lost','채팅-분실물')):c('bk/'+s,F+d,(0,24,612,150))
c('bk/req',F+'불출',(0,24,612,150))
c('bkko/pcin',F+'택배받기',(0,0,9999,9999))
# 가입 승인 줄: 이름 · 직함 · 청소표 이름 · 승인을 한 줄로
i=Image.open(B+'bk/_kap.png').convert('RGB');y0,y1=530,735
L=[(130,262),(880,1108),(1274,1770),(1960,2200)]
w=sum(b-a for a,b in L)+30*(len(L)-1)+30;o=Image.new('RGB',(w,y1-y0),'white');x=15
for a,b in L:o.paste(i.crop((a,y0,b,y1)),(x,0));x+=b-a+30
o.save(P+'키핑부서장-그림/approvehk.png',optimize=True);print(o.size);o.save(B+'c1.png')
for book,src in (('하우스맨','bkko'),('Houseman-en','bken')):
    s=Image.open(B+src+'/hmmsg.png');print(s.size);c(src+'/hmmsg',book+'-그림/say',(0,8,672,s.height-6))
    
