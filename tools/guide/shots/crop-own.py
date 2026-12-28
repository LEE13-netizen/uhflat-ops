from PIL import Image
import shutil
B='/tmp/claude-0/s/845683449104/scratchpad/';R='/home/user/uhflat-ops/docs/사용가이드/책자/';D=R+'관리-그림/';K=B+'bk/'
def c(s,d,b=None):
    i=Image.open(s).convert('RGB')
    if b:i=i.crop((b[0],b[1],min(b[2],i.width),min(b[3],i.height)))
    i.save(D+d+'.png',optimize=True)
c(K+'_own3.png','sum',(36,884,890,1186));c(K+'_own4.png','fix',(0,0,820,400));c(K+'_sday.png','tabs',(622,4,1570,92));c(K+'_sclv.png','clean',(0,0,1040,160))
c(B+'nb/ma1.png','day',(22,1660,862,2140));c(K+'_sclv.png','cleanday',(0,0,800,160));c(K+'_own2.png','set',(1886,1004,2700,1130));c(K+'_smonv.png','mon',(56,0,1090,94))
c(B+'sync_n.png','sync')
for x in 'sos mine fail'.split():shutil.copy(R+'하우스맨-그림/'+x+'.png',D)
shutil.copy(R+'부서장-그림/approve.png',D);shutil.copy(R+'부서장-그림/undo.png',D)
