# 독립 검산(재고). 앱 · 서버 코드를 부르지 않는다. 근거 = 결정 394(실사 + 입고 − 폐기) · 463(분실 · 타지점은 빼고 오염은 빼지 않음, 부서장 확인을 거친 것만)
#   총재고 = 마지막 실사(취소 안 된 것, 고친 값) + 그 뒤 입고 − 그 뒤에 적고 확인된 폐기 · 분실 · 타지점
import json, sys
tot = bad = tries = wrong = again = 0
ex = []
for f in sys.argv[1:]:
    M, G, order = {}, {}, 0
    for i, ln in enumerate(open(f)):
        e = json.loads(ln); order += 1; t = e['t']
        if t == 'try':
            tries += 1
            if e['good'] != e['ok']:
                wrong += 1; ex.append((f[-10:], i, '받아야/거절해야 할 것이 다름', e))
        elif t == 'again':
            again += 1
            if not e['same']: wrong += 1; ex.append((f[-10:], i, '같은 요청 번호가 두 번 저장됨', e))
        elif t == 'put': M[e['id']] = dict(e, o=order, void=False)
        elif t == 'fix':
            if e['qty'] is None: M[e['id']]['void'] = True
            else: M[e['id']]['qty'] = e['qty']
        elif t == 'loss': G[e['id']] = dict(e, o=order, st='')
        elif t == 'rev': G[e['id']]['st'] = '' if e['k'] == 'undo' else e['k']
        elif t == 'chk':
            want = {}
            for m in M.values():
                if m['kind'] == 'count' and not m['void']:
                    k = (m['b'], m['item'])
                    if k not in want or m['o'] > want[k][1]: want[k] = [m['qty'], m['o']]
            for k, w in want.items():
                q = w[0]
                q += sum(m['qty'] for m in M.values() if m['kind'] == 'in' and not m['void'] and (m['b'], m['item']) == k and m['o'] > w[1])
                q -= sum(g['qty'] for g in G.values() if g['flow'] != 'soil' and g['st'] == 'ok' and (g['b'], g['item']) == k and g['o'] > w[1])
                w.append(q)
            got = {(a, b): c for a, b, c in e['now']}
            tot += len(want)
            for k in set(want) | set(got):
                w = want[k][2] if k in want else None
                if got.get(k) != w: bad += 1; ex.append((f[-10:], i, k, '서버', got.get(k), '검산', w))
            dw = {}
            for g in G.values():
                if (g['flow'] == 'soil' and g['st'] != 'void') or (g['flow'] != 'soil' and g['st'] == 'ok'):
                    k = (g['b'], g['item'], g['flow']); dw[k] = dw.get(k, 0) + g['qty']
            dg = {}
            for a, b, c, q in e['days']: dg[(a, b, c)] = dg.get((a, b, c), 0) + q
            tot += 1
            if dw != dg: bad += 1; ex.append((f[-10:], i, '구분별 합 다름', {k: (dg.get(k), dw.get(k)) for k in set(dw) | set(dg) if dw.get(k) != dg.get(k)}))
print('숫자 비교', tot, '다름', bad, '· 받기/거절 확인', tries, '틀림', wrong, '· 다시 보내기', again)
for x in ex[:8]: print(x)
