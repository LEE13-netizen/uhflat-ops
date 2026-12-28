import sys
from PIL import Image,ImageDraw
d,cols,out=sys.argv[1],int(sys.argv[2]),sys.argv[3];L=sys.argv[4:]
I=[Image.open(f'{d}/{n}.png').convert('RGB') for n in L];rows=[I[i:i+cols] for i in range(0,len(I),cols)]
o=Image.new('RGB',(cols*800,sum(max(x.height for x in r)+60 for r in rows)),'#888');y=0;D=ImageDraw.Draw(o);k=0
for r in rows:
    for i,x in enumerate(r):o.paste(x,(i*800,y+40));D.text((i*800+4,y+4),L[k]+str(x.size),fill='yellow',font_size=30);k+=1
    y+=max(x.height for x in r)+60
s=min(1,2000/o.width,2000/o.height);o.resize((int(o.width*s),int(o.height*s))).save(out)
