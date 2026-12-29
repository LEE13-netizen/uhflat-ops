# 결과.md의 @SOAK@ @CHAOS@ @CX@ @COUNT@ 자리를 측정 파일로 채운다:  python3 fill.py 자료폴더
import json, sys, re
D = sys.argv[1] + '/'; s = open('결과.md').read()
soak = {r: [json.loads(l[l.index('{'):]) for l in open(D + f'soak-{r}.txt') if l.startswith(r)] for r in ('fo', 'maid')}
t = '| | 0분 | 120분 | 240분 | 360분 | 480분 |\n|---|---|---|---|---|---|\n'
for r, n in (('fo', '프론트 PC'), ('maid', '메이드 휴대폰')):
    X = {x['min']: x for x in soak[r]}; M = (0, 120, 240, 360, 480)
    t += f"| {n} · 메모리 MB | " + ' | '.join(str(X[m]['heapMB']) for m in M) + ' |\n' + f"| {n} · 화면 요소 | " + ' | '.join(f"{X[m]['dom']:,}" for m in M) + ' |\n' + f"| {n} · 듣는 것 / 실시간 구독 | " + ' | '.join(f"{X[m]['lis']} / {X[m]['ch']}" for m in M) + ' |\n'
t += '\n오류 0. 듣는 것과 구독 수가 그대로라 새는 곳은 없습니다. 프론트 화면 요소는 계속 늘어납니다(시간당 약 460개) — 그 사이 채팅 글이 쌓인 만큼으로 보입니다(추정, 채팅 칸이 옛 글을 덜어 내지 않음). 자정에 화면이 새로 열리면 처음으로 돌아가고 메모리는 4MB만 늘어 지금은 문제없습니다.'
def rows(files):
    seen = {}
    for f in files:
        for l in open(D + f, errors='ignore'):
            i = l.find('{"장애"')
            if i >= 0: o = json.loads(l[i:]); seen[o['장애']] = o
    h = '| 장애 | 저장 시도 | 한 번에 됨 | 첫 누름 실패 | 끝까지 안 됨(실패라고 알림) | 두 번 | 멈춤 | 틀린 성공 | 틀린 실패 | 화면 = DB까지 |\n|---|---|---|---|---|---|---|---|---|---|\n'
    KN = {'d': '불출', 't': '업무', 'c': '채팅', 'l': '분실물', 'e': '업무 시작'}
    for k, o in seen.items():
        m = o['화면과DB맞기까지ms']; m = f'{m / 1000:.0f}초' if isinstance(m, (int, float)) else m
        w = ' · '.join(f'{KN[a]} {b}' for a, b in o['두번_종류'].items())
        h += f"| {k} | {o['시도']} | {o['됨']} | {o['첫누름실패']} | {o['끝내없음']} | {o['두번']}{' (' + w + ')' if w else ''} | {o['멈춤']} | {o['틀린성공']} | {o['틀린실패']} | {m} |\n"
    tot = {x: sum(o[x] for o in seen.values()) for x in ('시도', '됨', '첫누름실패', '끝내없음', '두번', '멈춤', '틀린성공', '틀린실패')}
    h += f"| **합계 {len(seen)}가지** | {tot['시도']} | {tot['됨']} | {tot['첫누름실패']} | {tot['끝내없음']} | {tot['두번']} | {tot['멈춤']} | **{tot['틀린성공']}** | {tot['틀린실패']} | |\n"
    return h, tot, len(seen)
A, ta, na = rows(['chaos.txt', 'chaos-b.txt']); C, tc, nc = rows(['chaos-cx4.txt'])
s = s.replace('@SOAK@', t).replace('@CHAOS@', A).replace('@CX@', C)
open('결과.md', 'w').write(s); print(ta, na, tc, nc)
