#!/usr/bin/env bash
# 배포 버전(휴대폰 캐시) 검사. run-all.sh 6번이 부르고, 합치기 직전에 혼자 돌려도 된다(몇 초).
#   bash tools/qa/ops-v-check.sh
# 규칙(DEVELOPMENT.md "배포 버전"):
#   1) OPS_V와 css·js 주소 끝 ?v= 는 모두 같은 값
#   2) 형식은 날짜-시각(한국 시간) YYYYMMDD-HHMM  예: 20261203-1240
#   3) 화면 파일(js·web·index.html)이 main과 다르면 main보다 높아야 한다(같거나 낮으면 실패)
#      예전 형식(20261203k 등)은 같은 날의 날짜-시각보다 낮게 친다
#   4) (2026-12-08) index.html에 서약 문구 파일(web/pledge.js)이 로그인 파일(web/auth.js)보다 앞에 있어야 한다
#      main을 합치다 그 줄이 빠지면 서약 화면이 뜨지 못한다(화면은 그때 막지만, 올리기 전에 여기서 먼저 잡는다)
# 끝 코드: 0 통과 · 1 실패
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT" || exit 1
# main이 그사이 바뀌었을 수 있으니 먼저 받아 본다(안 되면 가진 것으로 비교하고 알린다)
if ! timeout 20 git fetch -q origin main 2>/dev/null; then echo "   알림: main 최신을 받지 못해 이 컴퓨터에 있는 origin/main과 비교합니다"; fi
VALS=$(grep -oE 'OPS_V="[^"]*"|\?v=[^"'"'"' )]*' index.html | sed -E 's/^OPS_V="//; s/"$//; s/^\?v=//' | grep -v '^$' | sort -u)
N=$(printf '%s\n' "$VALS" | grep -c .)
V_NOW=$(grep -oE 'OPS_V="[^"]*"' index.html | head -1 | sed -E 's/^OPS_V="//; s/"$//')
V_MAIN=$(git show origin/main:index.html 2>/dev/null | grep -oE 'OPS_V="[^"]*"' | head -1 | sed -E 's/^OPS_V="//; s/"$//')
SCREEN_DIFF=0; git diff --quiet origin/main -- js web index.html 2>/dev/null || SCREEN_DIFF=1
PL_LINE=$(grep -nE '<script[^>]+src="web/pledge\.js' index.html | head -1 | cut -d: -f1)
AU_LINE=$(grep -nE '<script[^>]+src="web/auth\.js' index.html | head -1 | cut -d: -f1)
python3 - "$V_NOW" "$V_MAIN" "$N" "$SCREEN_DIFF" "$VALS" "${PL_LINE:-0}" "${AU_LINE:-0}" <<'PY'
import re, sys
now, main, n, diff, vals = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4] == "1", sys.argv[5].split()
pl, au = int(sys.argv[6]), int(sys.argv[7])
def key(v):
    m = re.fullmatch(r"(\d{8})-(\d{2})(\d{2})", v)
    if m:
        if int(m.group(2)) > 23 or int(m.group(3)) > 59: return None
        return (m.group(1), 1, m.group(2) + m.group(3))
    m = re.fullmatch(r"(\d{8})([a-z]*)", v)   # 예전 형식: 같은 날 새 형식보다 낮다
    return (m.group(1), 0, m.group(2)) if m else None
bad = []
if au and not pl: bad.append("index.html에 서약 문구 파일 줄(web/pledge.js)이 없음 — web/auth.js 바로 앞에 넣어야 로그인 직후 서약 화면이 뜬다")
elif au and pl > au: bad.append(f"index.html에서 web/pledge.js({pl}행)가 web/auth.js({au}행)보다 뒤에 있음 — 앞에 있어야 한다")
if not now: bad.append("index.html에서 OPS_V를 찾지 못함")
if n > 1: bad.append("OPS_V와 ?v= 값이 서로 다름: " + ", ".join(vals) + " — 모두 같은 값으로")
mine = now and (now != main or diff)   # 이 브랜치가 버전을 정한 경우만 형식 검사(문서만 바꾼 브랜치는 main 값 그대로 둬도 됨)
if mine and not re.fullmatch(r"\d{8}-\d{4}", now): bad.append(f'OPS_V="{now}" 형식이 날짜-시각이 아님 — 예: 20261203-1240 (TZ=Asia/Seoul date +%Y%m%d-%H%M)')
elif mine and key(now) is None: bad.append(f'OPS_V="{now}" 시각이 올바르지 않음')
if now and main and diff and key(now) and key(main) and key(now) <= key(main):
    bad.append(f'화면 파일이 main과 다른데 OPS_V="{now}" 가 main "{main}" 보다 높지 않음 — main을 합친 뒤 지금 시각으로 다시 올려야 휴대폰에 반영')
for b in bad: print("   실패: " + b)
if not bad: print(f'   버전 {now} (main {main or "없음"}{" · 화면 파일 바뀜" if diff else " · 화면 파일 같음"})')
sys.exit(1 if bad else 0)
PY
