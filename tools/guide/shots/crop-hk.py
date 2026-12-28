from PIL import Image,ImageDraw
import os
B='/tmp/claude-0/s/845683449104/scratchpad/';R='/home/user/uhflat-ops/docs/사용가이드/책자/'
class C:
    def __init__(s,src,book):s.S=B+src+'/';s.D=R+book+'-그림/';os.makedirs(s.D,exist_ok=True)
    def __call__(s,src,dst,box=None,hit=None,r=22,blank=None):
        i=Image.open(s.S+src+'.png').convert('RGB');d=ImageDraw.Draw(i)
        for b in blank or []:d.rectangle(b,fill='white')
        if hit:x,y,X,Y=hit;d.rounded_rectangle((x-7,y-7,X+7,Y+7),r,outline='#111',width=5)
        if box:i=i.crop(box)
        i.save(s.D+dst+'.png',optimize=True)
for en in (1,0):
    x='-en' if en else '';src='bken' if en else 'bkko'
    cut=C(src,'Houseman-en' if en else '하우스맨-새')
    cut('hstart','start');cut('_hrecv','recv',(20,1122,760,1534),(178,1409,601,1518))
    cut('hdeliv','deliv');cut('hpart','part',(8,206,680,640) if en else (8,210,680,546))
    ih=(52,1409,479,1519) if en else (54,1409,528,1519)
    cut('_hinsp0','inspbtn',(0,1396,780,1536),ih);cut('_hinsp0','insp',(0,668 if en else 732,780,1536),ih)
    cut('hmmsg','say',(0,8,672,336 if en else 326))
    cut('_hfull','end',(20,176,760,296),(551,193,737,279) if en else (589,193,737,279))
    cut('_hfull','tab',(36,680,744,776),(290,696,560,760) if en else (284,696,508,760),14)
    cut('_hfull','todo',(20,300,760,404),(251,320,452,386) if en else (226,320,418,386),30)
    cut('hwait','wait');cut('hredo','redo',(0,20,752,300))
    cut('hmin','count');cut('hmback','back',(20,1160,764,1452) if en else (20,1130,764,1444))
    cut('hrow1','row1');cut('hrow2','row2');cut('hplus','plus',(4,4,648,236),None,22,[(0,238,672,260),(646,0,672,260)]);cut('_hend','left',(24,768,764,1128) if en else (24,716,764,980));cut('hpw','pw')
    cut('_h24','lost',(20,920 if en else 832,760,1590 if en else 1500))
    di=(0,224,780,994) if en else (0,190,780,860)
    cut('disc'+x,'disc',di)
    fa=('fail'+x,'fail',(0,10,740,236 if en else 232),None,22,[(490,0,748,14)])
    cut('mine'+x,'mine');cut(*fa);cut('push'+x,'push');cut('sos'+x,'sos')
    # 룸메이드
    cut=C(src,'Room-attendant-en' if en else '룸메이드-새')
    cut('start'+x,'start',(0,204,740,326) if en else (0,164,740,290))
    for n in 'asg card waitinsp done inspend guest late plus prob photo lost help diff mine push sos'.split():cut(n+x,n)
    cut('linen'+x,'linen',(0,28,760,450) if en else (0,28,760,410))
    cut('insp'+x,'insp',(6,106,670,392))
    cut('ne2'+x,'noent',(0,0,716,430));cut('disc'+x,'disc',(0,224,780,790) if en else (0,190,780,760));cut(*fa)
    cut('end'+x,'end',(0,14,764,138),None,22,[(500,0,764,20)])
    cut('_mbot'+x,'bar',(0,1500,780,1688))
exec(open(B+'fix-plus.py').read())
