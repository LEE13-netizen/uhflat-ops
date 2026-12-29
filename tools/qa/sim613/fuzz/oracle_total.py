# 독립 검산(예약표 금액 합계). 앱 코드를 부르지 않는다. 근거: 결정 496(날짜 열 = 적힌 칸의 날짜에 전액) · 497(숨긴 줄은 매출에서 뺌) · 443(기타 결제는 동별) · 월 표 = 투숙한 밤 몫
#   매출 칸 = 숫자이고 색이나 메모가 있음. 하드블럭 색(FFFF00 · EAD1DC)은 메모가 있어야 매출
import json, sys
from fractions import Fraction as Q
from datetime import date, timedelta
SAME = {'FLAT 자체예약': '스테이션', '다다트래블': '디다트래블'}   # 같은 플랫폼의 두 이름(화면은 하나로 묶음)
HB = ('FFFF00', 'EAD1DC'); n = cmp_ = bad = 0; ex = []
for f in sys.argv[1:]:
    for ln in open(f):
        j = json.loads(ln); n += 1
        for b in ('all', 'main', 'annex'):
            day, ch, start, tot, nights, misc = {}, {}, {}, Q(0), 0, 0
            for (bl, room, d, k, amt, col, memo, c) in j['cells']:
                if b != 'all' and bl != b: continue
                if not isinstance(amt, (int, float)) or not (memo or col) or (col in HB and not memo): continue
                if room in j['hid'][bl]: continue
                if d[:7] == j['M']: start[d] = start.get(d, 0) + Q(str(amt))
                for i in range(k):
                    e = (date.fromisoformat(d) + timedelta(i)).isoformat()
                    if e[:7] != j['M']: continue
                    x = Q(str(amt)) / k; day[e] = day.get(e, 0) + x; tot += x; nights += 1; ch[SAME.get(c, c)] = ch.get(SAME.get(c, c), 0) + x
            for bl in ('main', 'annex'):
                if b != 'all' and bl != b: continue
                for d, a in j['misc'][bl]:
                    day[d] = day.get(d, 0) + a; start[d] = start.get(d, 0) + a; tot += a; misc += a
            A = j['app'][b]; g = {}
            for k, v in A['ch'].items(): g[SAME.get(k, k)] = g.get(SAME.get(k, k), 0) + v
            A['ch'] = g
            def eq(w, a, nm):
                global cmp_, bad
                cmp_ += 1
                if abs(float(w) - a) > 0.02: bad += 1; ex.append((j['seed'], b, nm, '앱', a, '검산', float(w)))
            eq(tot, A['total'], '달'); eq(nights, A['nights'], '밤'); eq(misc, A['misc'], '기타')
            for nm, w, a in (('날짜(밤 몫)', day, A['day']), ('날짜 열', start, A['start']), ('플랫폼', ch, A['ch'])):
                for k in set(w) | set(a): eq(w.get(k, 0), a.get(k, 0), nm + ' ' + str(k))
print('자료', n, '비교', cmp_, '다름', bad)
for x in ex[:10]: print(x)
