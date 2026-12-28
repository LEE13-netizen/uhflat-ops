from PIL import Image,ImageDraw
P='/home/user/uhflat-ops/docs/사용가이드/책자/하우스맨-그림/plus.png'
i=Image.open('/tmp/claude-0/s/845683449104/scratchpad/bkko/hplus.png').convert('RGB').crop((4,4,648,236))
d=ImageDraw.Draw(i)
d.rectangle((102,128,644,232),fill='white')          # 옆 글 뺌
for b in ((0,128,14,232),(97,128,103,232),(0,128,103,134),(0,223,103,232)):d.rectangle(b,fill='white')
o=Image.new('RGB',(i.width+16,i.height),'white');o.paste(i,(16,0))
ImageDraw.Draw(o).rounded_rectangle((8,136,134,222),18,outline='#111',width=5);o.save(P,optimize=True)
