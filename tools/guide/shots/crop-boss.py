from PIL import Image
import shutil,os
R='/home/user/uhflat-ops/docs/사용가이드/책자/';S='/tmp/claude-0/s/845683449104/scratchpad/oldboss/';D=R+'키핑부서장-그림/';H=R+'하우스맨-그림/'
os.makedirs(D,exist_ok=True)
for p in 'start recv push end wait insp redo inspbtn count back sos fail mine left pw row1'.split(): shutil.copy(H+p+'.png',D)
def c(s,d,b,src=S): Image.open(src+s+'.png').convert('RGB').crop(b).save(D+d+'.png',optimize=True)
c('asg','asg',(0,283,1050,688));c('asg','asgday',(0,490,690,688));c('memo','memo',(0,0,1040,205));c('over','over',(0,0,560,230));c('foot','foot',(0,0,1024,118))
c('waste','waste',(0,96,800,594));c('waste','wastebtn',(0,357,690,594));c('wash','wash',(0,132,1040,355));c('gap','gap',(0,250,760,354));c('count','stock',(0,0,1068,412));c('staff','staff',(0,0,950,235))
shutil.copy('/tmp/claude-0/s/845683449104/scratchpad/bk/_kgap.png',D+'towel.png')
i=Image.open(D+'count.png');i.crop((24,216,i.width-20,440)).save(D+'countday.png')
S2='/tmp/claude-0/s/845683449104/scratchpad/oldbj/';D2=R+'부서장-그림/'
for p in 'approve dept excl find hv lock new off pin push read sos2 undo fail'.split(): shutil.copy(S2+p+'.png',D2)
j=lambda s,d,b: Image.open(S2+s+'.png').convert('RGB').crop(b).save(D2+d+'.png',optimize=True)
j('new','new',(0,0,1088,246));j('off','off',(0,0,566,120));j('fail','fail',(0,0,734,240));j('undo','undo',(0,75,800,300))

Image.open('/tmp/claude-0/s/845683449104/scratchpad/'+'bk/_kstk.png').convert('RGB').crop((18,1312,640,1672)).save(D+'stock.png')
c('wash','wash',(0,132,556,244));c('staff','staffb',(402,58,950,235));c('staff','staffn',(0,0,398,235))
j('dept','dept',(0,90,880,454));j('hv','hv',(0,0,850,144));j('approve','approve',(262,0,980,176))
os.remove(D+'staff.png')
j('read','read',(0,0,800,376));j('excl','excl',(0,0,760,470))
