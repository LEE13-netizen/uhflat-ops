# 독립 검산(청소 정산). 앱 코드를 부르지 않는다. 근거: 정산엔진-재설계 71줄(금액 식) · 결정 455(준비완료 0원) · 484 · 515 · 518(완료 칸 글로 뺌) · 525(요청 시간이 있어도 완료 빈칸이면 뺌) · 49(본관 배달 = D 재실)
#   객실청소 = 셈 / 재실 · 전체 = 메모에 시간이 있어야 셈 / 「청소 안 함」 글 · 노쇼 = 안 셈 / 「수건만 교체」 = 안 셈
import json, sys, re
TY = {'SD': 'Studio Double', 'ST': 'Standard Twin', 'FT': 'Family Twin', 'FS': 'Family Suite'}
K = {'객실청소': '청소', '재실청소': '재실', '전체재실': '전체'}
OFF = ('누락', '청소취소', '청소 X', '입실금지', '객실차감', '미퇴실')
NO = ('청소 X', '수건만 교체', '11~13 청소 안 함', '노쇼')
TIME = ('11~13', '14시', '15:00', '오후 2시')
n = cmp_ = bad = rooms = 0; ex = []
for f in sys.argv[1:]:
    for ln in open(f):
        j = json.loads(ln); n += 1; P = j['PR']; M = {'main': [0, 0], 'annex': [0, 0]}
        for (d, T), D in zip(j['truth'], j['days']):
            for z, (cnt, amt, lst) in zip(('main', 'annex'), D):
                w = {t: {'청소': 0, '전체': 0, '재실': 0} for t in P[z] if t not in ('배달', '관리비')}; hit = {}
                for b, no, t, kd, m, dn in T:
                    if b != z: continue
                    rooms += 1
                    k = K.get(kd); t = t.split('(')[0] if z == 'main' else TY[t[:2]]
                    if not k or m in NO or dn in OFF: continue
                    if k != '청소' and (m not in TIME or dn == ''): continue
                    w[t][k] += 1; hit[str(no)] = 1
                dv = (j['deliv'].get(d) or {}).get(z, 0)
                if z == 'main': w['D']['재실'] += dv
                a = sum((c['청소'] + c['전체']) * P[z][t]['청소'] + c['재실'] * P[z][t]['재실'] for t, c in w.items()) + (dv * P[z]['배달'] if z == 'annex' else 0)
                M[z][0] += sum(sum(c.values()) for c in w.values()); M[z][1] += a; cmp_ += 2
                if cnt != w or amt != a:
                    bad += 1; src = {str(x[1]): x for x in T if x[0] == z}
                    df = [(src.get(str(x[0])), x[1], x[2]) for x in lst if (x[1] == 'count') != (str(x[0]) in hit)]
                    ex.append((j['seed'], d, z, '금액', amt, a, df[:3]))
        for z in M:
            cmp_ += 1; w = [M[z][0], M[z][1], M[z][1] + P[z]['관리비']]
            if w != j['month'][z]: bad += 1; ex.append((j['seed'], z, '달', j['month'][z], w))
print('달', n, '방', rooms, '비교', cmp_, '다름', bad)
for x in ex[:8]: print(x)
