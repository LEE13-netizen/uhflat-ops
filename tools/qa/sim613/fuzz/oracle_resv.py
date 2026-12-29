# 독립 검산: 앱 함수를 부르지 않는다. 결정 문서만: 퇴실 = 오늘 나감, 연박 = 어젯밤 · 오늘밤 같은 예약, 입실, 공실 · 전체재실 = 입실 뒤 3일째(d%3==2) · 하룻밤 손님 한 명
import json,sys,os
from datetime import date,timedelta as td
D=date.fromisoformat; n=bad=chk=0; ex={}
def note(k,s):
    ex.setdefault(k,[]).append(s)
for f in sys.argv[1:]:
  for ln in open(f):
    j=json.loads(ln); n+=1; lo,hi=j['lo'],j['hi']
    if os.environ.get('MERGE'):   # 원인 확인용: 1일에 같은 플랫폼으로 이어지는 두 예약을 하나로 본다면(앱이 날짜 없는 메모에서 하는 일) 남는 차이가 있나
      for rid,L in j['rooms'].items():
        o=[]
        for q in L:
          if o and q[0][8:]=='01' and q[5]==o[-1][5] and (D(o[-1][0])+td(o[-1][1])).isoformat()==q[0]: o[-1]=o[-1][:1]+[o[-1][1]+q[1]]+o[-1][2:]
          else: o.append(q)
        j['rooms'][rid]=o
    for T,app in j['app'].items():
      t=D(T)
      for rid,L in j['rooms'].items():
        y=next((q for q in L if D(q[0])<t and D(q[0])+td(q[1])>=t),None); i=next((q for q in L if D(q[0])==t),None)
        if y and D(y[0])+td(y[1])==t: st='퇴실·입실' if i else '퇴실'; cl='객실청소'
        elif y: d=(t-D(y[0])).days; st='연박'; cl='전체재실' if d%3==2 else '재실청소'
        else: st='입실' if i else '공실'; cl=''
        a=app.get(rid) or {}; chk+=1
        if (a.get('stay'),a.get('clean') or '')!=(st,cl): note('상태',(j['seed'],T,rid,(a.get('stay'),a.get('clean')),(st,cl)))
    sp={k:sorted([x[0],x[1]] for x in v) for k,v in j['sp'].items()}
    want={}; gw=[]
    for rid,L in j['rooms'].items():
      for q in L:
        co=(D(q[0])+td(q[1])).isoformat()
        if co<lo or q[0]>hi: continue
        want.setdefault(rid,[]).append([q[0],co]); gw.append([rid,q[0],co,q[2],q[3],q[4]])
    chk+=2
    for rid in set(sp)|set(want):
      if sorted(want.get(rid,[]))!=sp.get(rid,[]): note('투숙 기간',(j['seed'],rid,sp.get(rid),want.get(rid))); break
    if sorted(gw)!=sorted(j['gr']):
      x=[z for z in j['gr'] if z not in gw][:2]; note('손님 줄',(j['seed'],x,[z for z in gw if z not in j['gr']][:2]))
print('자료',n,'비교',chk,{k:len(v) for k,v in ex.items()})
for k,v in ex.items(): [print(k,x) for x in v[:4]]
