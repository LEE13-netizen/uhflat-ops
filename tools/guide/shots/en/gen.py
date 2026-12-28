# 한국어 그림 스크립트 → 영어 판(같은 순서로 누르고, 화면만 영어). KT = 번역 전 원래 글자
import re,glob,os
NM=[('이메이드','Anna'),('박하우스','Ben'),('한팀장','Han'),('김키핑','Han'),('김프론','Kim'),('이프론','Lee'),('오야간','Oh'),('최시설','Choi'),('최하우스','Dan'),
 ('세면대 물이 안 내려감','Sink is blocked'),('거실 전등 깜빡임','Living room light flickers'),('에어컨 소음','Air conditioner is noisy'),('샤워기 물샘','Shower leaks'),('욕실 바닥 물기','Bathroom floor is wet'),
 ('1203호 이불 추가 요청, 아침에 갖다 드리기','1203 asked for an extra blanket. Take it in the morning.')]
def tr(s):
    for a,b in NM:s=s.replace(a,b)
    return s
for f in ['gcommon','gseed','gcenter2','greal','gmark','gtop','h1','h2','pcl','m2','ne','up']:
    if not os.path.exists(f+'.js'):continue
    s=tr(open(f+'.js',encoding='utf-8').read())
    s=re.sub(r'\.textContent(?!\s*=[^=])','.KT',s)
    s=s.replace("'/data/seed.json'","'/data/seed-en.json'")
    if f=='gcommon':
        s=s.replace("if (!keep) await localLibs(ctx);","if (!keep) await localLibs(ctx); if(process.env.OV)for(const f of ['js/i18n.js','js/app.js','web/avail.js','web/chat.js'])await ctx.route('**/'+f,r=>r.fulfill({path:process.env.OV+'/'+f,contentType:'application/javascript'}));",1)
        s=s.replace("const page = await ctx.newPage();","const page = await (await ctx.addInitScript({path:__dirname+'/kt.js'}),ctx).newPage();",1)
    open('en/'+f+'.js','w',encoding='utf-8').write(s)
s=tr(open('data/seed.json',encoding='utf-8').read());open('data/seed-en.json','w',encoding='utf-8').write(s)
