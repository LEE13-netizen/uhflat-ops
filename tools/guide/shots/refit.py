import subprocess,io,sys
import numpy as np
from PIL import Image
R='/home/user/uhflat-ops/';B='/tmp/claude-0/s/845683449104/scratchpad/';P=R+'docs/사용가이드/책자/'
def old(p):return Image.open(io.BytesIO(subprocess.run(['git','-C',R,'show','HEAD:docs/사용가이드/책자/'+p+'.png'],capture_output=True).stdout)).convert('RGB')
def fit(dst,src,dxs=range(0,60,2),save=True):
    o=old(dst);s=Image.open(B+src+'.png').convert('RGB');a=np.asarray(o.convert('L'),float)[::2,::2];S=np.asarray(s.convert('L'),float)
    best=(1e9,)
    H,W=o.height,o.width
    for x in dxs:
        for y in range(0,max(1,S.shape[0]-H//2),1):
            t=S[y:y+H:2,x:x+W:2]
            h,w=min(t.shape[0],a.shape[0]),min(t.shape[1],a.shape[1])
            if w<a.shape[1]-6 or h<a.shape[0]*.8:continue
            d=np.abs(t[:h:3,:w:3]-a[:h:3,:w:3]).mean()
            if d<best[0]:best=(d,x,y)
    print(dst,src,o.size,s.size,best)
    if save and len(best)>1:
        _,x,y=best;s.crop((x,y,min(x+W,s.width),min(y+H,s.height))).save(P+dst+'.png',optimize=True)
if __name__=='__main__':
    for d,s in (l.split() for l in sys.stdin if l.strip()):
        try:fit(d,s)
        except Exception as e:print('ERR',d,e)
