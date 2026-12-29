# 독립 검산(내일 청소표). 앱 코드를 부르지 않는다. 근거: 결정 176 · 177 · 180 · 188 · 198 · 199와 CLAUDE.md의 정리 글
#  - 연박: 이번 투숙 안에서 마지막으로 실제 전체재실을 한 날을 알면 그날 + 3일부터 전체재실, 아니면 재실청소
#    (매일 전체재실 예외: 오늘 계산이 전체재실이고 어제 · 그제 표가 모두 전체재실이면 그대로 — 어제 마친 방은 숨긴 줄만 예외)
#  - 모르면 입실일 기준(3일째마다) + 어제 전체재실인데 완료를 확인할 수 없으면 전체재실로 넘김
#  - 입실만 있는 방: 어제 준비완료면 준비완료, 어제 객실청소였고 마쳤으면 준비완료 · 못 마쳤으면 객실청소, 그 밖은 넣지 않음
#    마침 = 그 방 OPS 기록이 객실청소. 기록이 없으면 그 동 어제 객실청소 방의 절반 이상에 OPS 기록이 있으면 못 마친 것, 아니면 마친 것
#  - 줄 순서: 두 동 모두 객실청소 → 준비완료 → 재실청소 → 전체재실, 그 안은 UH기준(없으면 맨 뒤) · 호수
import json, sys
from datetime import date, timedelta
D = date.fromisoformat
ORD = {'객실청소': 0, '준비완료': 1, '재실청소': 2, '전체재실': 3}
n = bad = rows = 0; ex = []; shuf = 0
for f in sys.argv[1:]:
    for ln in open(f):
        j = json.loads(ln); n += 1; T = D(j['T']); Y = T - timedelta(1)
        ys, y2 = j['ys'], j['y2s']; ref = {r['room_id']: r for r in j['refs']}
        ydone, last = {}, {}
        for r in j['refs']:
            if r.get('full_ok'): last[r['room_id']] = D(r['full_ok'])
        for i, k in j['svc']:
            d, rid = i.split('__'); d = D(d)
            if d == Y: ydone[rid] = k
            if k == '전체재실' and (rid not in last or d > last[rid]): last[rid] = d
        cnt = {}
        for rid, k in ys.items():
            if k == '객실청소':
                c = cnt.setdefault(rid.split('-')[0], [0, 0]); c[0] += 1; c[1] += rid in ydone
        res = {'main': [], 'annex': []}
        for rid, x in j['rooms'].items():
            b, no = rid.split('-'); st, kind = x['stay'], x['clean']
            if st == '연박':
                ci = T - timedelta(x['day']); lf = last.get(rid)
                if lf and ci <= lf < T:
                    if not (kind == '전체재실' and ys.get(rid) == '전체재실' and y2.get(rid) == '전체재실' and (lf != Y or rid in j['hid'])):
                        kind = '전체재실' if (T - lf).days >= 3 else '재실청소'
                elif kind == '재실청소' and ys.get(rid) == '전체재실':
                    ok = ydone[rid] == '전체재실' if rid in ydone else bool(ref.get(rid, {}).get('full_ok') and D(ref[rid]['full_ok']) >= Y)
                    if not ok: kind = '전체재실'
            elif st == '입실':
                if ys.get(rid) == '준비완료': kind = '준비완료'
                elif ys.get(rid) == '객실청소':
                    c = cnt[b]; done = ydone[rid] == '객실청소' if rid in ydone else c[1] * 2 < c[0]
                    kind = '준비완료' if done else '객실청소'
            if not kind: continue
            res[b].append((ORD[kind], ref[rid].get('u') or 999, int(no), [rid, kind, '당일' if kind == '객실청소' else '', ref[rid].get('fixed_memo', '')]))
        for i, b in enumerate(['main', 'annex']):
            w = [z[3] for z in sorted(res[b], key=lambda z: z[:3])]; rows += len(w)
            if w != j['app'][i]:
                bad += 1
                wd, ad = {z[0]: z for z in w}, {z[0]: z for z in j['app'][i]}
                df = [(k, ad.get(k), wd.get(k), j['rooms'][k], ys.get(k), y2.get(k), ydone.get(k), str(last.get(k))) for k in set(wd) | set(ad) if wd.get(k) != ad.get(k)]
                ex.append((j['seed'], j['T'], b, df[:2] or '순서만 다름'))
        shuf += not j['shuf']
print('자료', n, '줄', rows, '다름', bad, '· 입력 순서를 섞으면 달라짐', shuf)
for x in ex[:8]: print(x)
