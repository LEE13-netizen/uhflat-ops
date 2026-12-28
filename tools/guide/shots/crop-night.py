from PIL import Image
import os
N='/tmp/claude-0/s/845683449104/scratchpad/nb/';D='/home/user/uhflat-ops/docs/사용가이드/책자/프론트야간-그림/'
T='/tmp/claude-0/s/845683449104/scratchpad/t28/docs/사용가이드/책자/프론트-그림/'
C={'파일올리기':('ma1',22,480,862,1180),'확인남음':('ma1',22,1660,862,2140),'판정':('ma1',22,1660,862,1810),'빨강주황':('ma2',22,3510,862,4240),
'근거':('wev',0,56,9999,712),'직접확인':('ma3',22,2440,862,3080),'확인취소':('mb4',22,2946,862,3190),
'적기':('mb1',22,3580,862,4460),'적음':('mb4',22,3690,862,4160),'정리됨':('mb4',22,1555,862,1915),
'예약고르기':('t1',14,215,866,875),'유형':('t2',14,220,866,905),'저장됨':('t3',14,225,880,558),'이날':('t3',14,20,880,140),'잘못적음':('t7',14,368,866,676),'비번':('pw',0,0,560,236),'이상없음':('t1',14,20,866,210)}
for k,(n,*b) in C.items():
  i=Image.open(N+n+'.png').convert('RGB');b[2]=min(b[2],i.width);b[3]=min(b[3],i.height);i.crop(b).save(D+k+'.png',optimize=True)

P='/tmp/claude-0/s/845683449104/scratchpad/n/'
def e(a,b,box):Image.open(P+a+'.png').convert('RGB').crop(box).save(D+b+'.png',optimize=True)
e('근무끝','근무끝',(0,0,880,412));e('정산탭','정산탭',(0,0,850,317));e('내일청소표-만들기','표만들기',(0,0,820,392));e('내일청소표-만든뒤','표만든뒤',(0,0,820,410))
H='/home/user/uhflat-ops/docs/사용가이드/책자/하우스맨-그림/'
for x in('start','end','sos','mine','fail'):open(D+x+'.png','wb').write(open(H+x+'.png','rb').read())
def k(a,b,box):Image.open(D+a+'.png').crop(box).save(D+b+'.png',optimize=True)
k('파일올리기','파일올리기b',(0,440,840,580));k('적음','적음b',(0,310,840,470));k('직접확인','직접확인b',(0,420,840,640))
import os;os.remove(D+'sos.png')
def m(a,b,box):Image.open(N+a+'.png').convert('RGB').crop(box).save(D+b+'.png',optimize=True)
m('day1','정산탭',(30,488,660,876));m('day3','묻기',(36,770,1020,996));m('papa1','파파',(20,320,776,1090));m('papa2','파파확인',(20,338,776,696))
