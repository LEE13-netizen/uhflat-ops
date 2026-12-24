from PIL import Image,ImageDraw,ImageFont
import subprocess
fp=subprocess.check_output(['fc-match','-f','%{file}','Noto Sans KR:lang=ko:bold']).decode();f=ImageFont.truetype(fp,34)
def sheet(items,out,cols,w=1200):
    h=w*900//1440;r=-(-len(items)//cols);W=Image.new('RGB',(cols*(w+20)+20,r*(h+90)+10),'#55565C');d=ImageDraw.Draw(W)
    for i,(n,t) in enumerate(items):
        x=20+(i%cols)*(w+20);y=(i//cols)*(h+90);d.text((x,y+20),t,font=f,fill='#fff');W.paste(Image.open(n+'.png').convert('RGB').resize((w,h),Image.LANCZOS),(x,y+78))
    W.save(out,optimize=True)
sheet([('bg0-black','바탕 1. 지금 검정'),('bg1-mid','바탕 2. 짙은 회색 (권함)'),('bg2-light','바탕 3. 더 밝은 회색')],'compare-bg.png',3)
sheet([('0-now','지금 화면'),('bg1-mid','새 시안 — 정면 + 입체'),('main-chat','채팅을 열었을 때'),('annex','신관 한 층 24칸')],'compare.png',2)
sheet([('morning-red','아침 1. 퇴실 = 빨강 면(지금 규칙)'),('morning-line','아침 2. 회색 방 + 붉은 한 줄')],'compare-morning.png',2)
sheet([('annex','칸 1. 번호만'),('annex-status','칸 2. 번호 + 상태 한 줄')],'compare-cell.png',2)
