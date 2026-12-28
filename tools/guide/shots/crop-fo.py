from PIL import Image
import shutil
B='/tmp/claude-0/s/845683449104/scratchpad/';R='/home/user/uhflat-ops/docs/사용가이드/책자/';S=B+'oldfo/';D=R+'프론트-그림/'
for p in '로그인 공지 근무끝 금일입실 당일입실 인수인계받기 퇴실 취소 객실창 룸체인지 템플릿 보냄 채팅-불출 채팅-하자 채팅-청소 채팅-분실물 택배받기'.split():shutil.copy(S+p+'.png',D)
def c(s,d,b,src=S):
    i=Image.open(src+s+'.png').convert('RGB');i.crop((b[0],b[1],min(b[2],i.width),min(b[3],i.height))).save(D+d+'.png',optimize=True)
c('전체화면','배치도',(1580,876,2836,1560));c('전체화면','급한일',(420,170,1130,232));c('금일입실','입실줄',(0,430,576,664))
c('sync','연동멈춤',(0,0,9999,9999),B+'bk/');c('택배찾기','택배찾기',(0,498,1048,830));c('avl','오늘가능',(0,0,636,360),B+'bkko/')
c('채팅-불출','불출',(0,0,756,272));c('퇴실','퇴실단추',(0,300,812,424));c('템플릿','템플릿',(0,0,880,468))
H=R+'하우스맨-그림/'
for x in 'start end sos push fail'.split():shutil.copy(H+x+'.png',D)
N=R+'프론트야간-그림/'
for x in '파파 파파확인'.split():shutil.copy(N+x+'.png',D)
for x in ('숫자','저장됨'):
    import os
    if os.path.exists(D+x+'.png') and x!='숫자':os.remove(D+x+'.png')
