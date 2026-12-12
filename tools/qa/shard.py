#!/usr/bin/env python3
# run-all 조각 나누기(2026-12-12 대표 지시 "빠른 반영 괜찮은건 진행" · Ops 질문 213 방안 2)
#   표준 입력 = 시험 항목 이름(한 줄에 하나). 걸리는 시간표(shard-weights.tsv)로 N조각에 나눈다.
#   같은 입력이면 늘 같은 결과(이름 · 시간으로만 정함) → 조각마다 따로 계산해도 겹치거나 빠지는 항목이 없다.
#   시간표에 없는 항목(새 시험)은 기본 시간으로 친다. 시간표가 틀려도 나누기만 고르지 않을 뿐, 빠지는 시험은 없다.
# 사용: python3 shard.py <시간표> <N> <K>   → K번 조각 항목만 출력(K = 1..N)
#       python3 shard.py <시간표> <N> 0     → "조각번호<TAB>예상초<TAB>항목" 전부
import sys

DEFAULT = 30.0


def load(path):
    w = {}
    try:
        for line in open(path, encoding='utf-8'):
            line = line.strip()
            if not line or line.startswith('#'):
                continue
            name, sec = line.split('\t')[:2]
            w[name] = float(sec)
    except FileNotFoundError:
        pass
    return w


def main():
    path, n, k = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    if n < 1 or not (0 <= k <= n):
        sys.exit('잘못된 조각: %d/%d' % (k, n))
    items = sorted({l.strip() for l in sys.stdin if l.strip()})
    w = load(path)
    known = [v for v in w.values()]
    dflt = sorted(known)[len(known) // 2] if known else DEFAULT
    # 긴 것부터, 지금 가장 가벼운 조각에(같으면 번호가 작은 조각) — LPT
    order = sorted(items, key=lambda x: (-w.get(x, dflt), x))
    load_ = [0.0] * n
    out = []
    for it in order:
        i = min(range(n), key=lambda j: (load_[j], j))
        load_[i] += w.get(it, dflt)
        out.append((i + 1, w.get(it, dflt), it))
    if k == 0:
        for s, sec, it in sorted(out):
            print('%d\t%.0f\t%s' % (s, sec, it))
        for i in range(n):
            print('# 조각 %d 예상 %.0f초' % (i + 1, load_[i]), file=sys.stderr)
    else:
        for s, _, it in sorted(out, key=lambda t: t[2]):
            if s == k:
                print(it)


main()
