#!/usr/bin/env bash
# 배포 버전(휴대폰 캐시) 검사. run-all.sh 6번이 부르고, 혼자 돌려도 된다(몇 초).
#   bash tools/qa/ops-v-check.sh
# 규칙(2026-12-08 대표 결정 20 · 22 = 가, DEVELOPMENT.md "배포 버전"):
#   저장소에는 표식 "dev"만 둔다 — index.html의 OPS_V="dev"와 css · js 주소 끝 ?v=dev, settle/ · na/ 화면의 자기 파일 주소 끝 ?v=dev.
#   main에 합쳐 배포할 때 GitHub Actions(tools/deploy/stamp.sh)가 배포 시각 + 커밋으로 바꾼다. PR은 이 줄을 손으로 바꾸지 않는다.
# 실패로 치는 것:
#   1) index.html의 OPS_V가 1개가 아니거나 "dev"가 아님(숫자를 손으로 넣음)
#   2) index.html · settle/*.html · na/*.html의 ?v= 값 중 dev가 아닌 것
#   3) settle/ · na/ 화면이 자기 파일(js · css)을 ?v=dev 없이 부름 — 새 파일을 붙일 때 빠뜨림(휴대폰이 예전 파일을 씀)
#   4) 배포 찍기(stamp.sh)를 시험 폴더에 한 번 돌려 실패하면
#   5) index.html에 서약 문구 파일 줄(web/pledge.js)이 없거나 web/auth.js보다 뒤에 있음 — 빠지면 로그인 직후 서약 화면이 문구 없이 막힌다
#   6) (2026-12-09 화면 버전 번호) index.html의 OPS_REL이 1개가 아니거나 "dev"가 아님 · 버전 계산(tools/deploy/rel.sh)이 1 → 0.01 · 10 → 0.10 · 100 → 1.00과 다름
#      · deploy.yml이 전체 이력(fetch-depth: 0)을 받지 않거나 rel.sh를 부르지 않음(얕은 복제로는 합친 횟수를 못 센다)
# 끝 코드: 0 통과 · 1 실패
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT" || exit 1
python3 - <<'PY'
import re, glob, sys
bad = []
idx = open("index.html", encoding="utf-8").read()
ov = re.findall(r'OPS_V="([^"]*)"', idx)
if len(ov) != 1: bad.append(f"index.html: OPS_V가 {len(ov)}개(1개여야 함)")
elif ov[0] != "dev": bad.append(f'index.html: OPS_V="{ov[0]}" — 표식 "dev"로 두세요(배포 때 자동으로 찍힘)')
rl = re.findall(r'OPS_REL="([^"]*)"', idx)
if len(rl) != 1: bad.append(f"index.html: OPS_REL이 {len(rl)}개(1개여야 함)")
elif rl[0] != "dev": bad.append(f'index.html: OPS_REL="{rl[0]}" — 표식 "dev"로 두세요(화면 버전 번호는 배포 때 자동으로 찍힘)')
dy = open(".github/workflows/deploy.yml", encoding="utf-8").read()
if not re.search(r"fetch-depth:\s*0\b", dy): bad.append("deploy.yml: checkout에 fetch-depth: 0이 없음 — 얕은 복제로는 main에 합친 횟수(화면 버전 번호)를 셀 수 없다")
if "tools/deploy/rel.sh --count" not in dy: bad.append("deploy.yml: 화면 버전 번호 계산(tools/deploy/rel.sh --count)을 부르지 않음")
pl = re.search(r'<script src="web/pledge\.js[^"]*"', idx); au = re.search(r'<script src="web/auth\.js[^"]*"', idx)
if au and not pl: bad.append("index.html에 서약 문구 파일 줄(web/pledge.js)이 없음 — web/auth.js 바로 앞에 넣어야 로그인 직후 서약 화면이 뜬다")
elif au and pl.start() > au.start(): bad.append("index.html에서 web/pledge.js가 web/auth.js보다 뒤에 있음 — 앞에 있어야 한다")
files = ["index.html"] + sorted(glob.glob("settle/*.html")) + sorted(glob.glob("na/*.html"))
for f in files:
    s = open(f, encoding="utf-8").read()
    for v in re.findall(r'\?v=([^"\'\s)&>]+)', s):
        if v != "dev": bad.append(f"{f}: ?v={v} — ?v=dev로 두세요")
    if f == "index.html": continue
    for src in re.findall(r'<script src="([^"]+)"', s) + re.findall(r'<link[^>]*href="([^"]+\.css[^"]*)"', s):
        if re.match(r'(https?:)?//', src): continue
        if not src.endswith("?v=dev"): bad.append(f"{f}: 자기 파일 {src} 에 ?v=dev가 없음(휴대폰이 예전 파일을 씀)")
for b in bad: print("   실패: " + b)
if not bad: print(f"   표식 dev 그대로(index.html OPS_V 1 · 화면 {len(files)}개 검사)")
sys.exit(1 if bad else 0)
PY
R=$?
T="$(mktemp -d)"
# 화면 버전 번호 계산(2026-12-09 대표 지시 "열번이면 0.10 백번이면 1.00"): 합친 횟수 ÷ 100, 소수 둘째 자리
for pair in "1 0.01" "10 0.10" "99 0.99" "100 1.00" "207 2.07" "1000 10.00"; do
  set -- $pair; got="$(bash "$ROOT/tools/deploy/rel.sh" "$1" 2>/dev/null)"
  [ "$got" = "$2" ] || { echo "   실패: 화면 버전 번호 계산 — 합친 횟수 $1 → $got (기대 $2)"; R=1; }
done
for badn in 0 x ""; do bash "$ROOT/tools/deploy/rel.sh" "$badn" >/dev/null 2>&1 && { echo "   실패: 화면 버전 번호 계산이 틀린 값(\"$badn\")을 받아들임"; R=1; }; done
if bash "$ROOT/tools/deploy/stamp.sh" "$ROOT" "$T/bad" "20000101-0000-0000000" "v2.07" >/dev/null 2>&1; then echo "   실패: 배포 찍기가 틀린 화면 버전 번호 형식(v2.07)을 받아들임"; R=1; fi
if ! bash "$ROOT/tools/deploy/stamp.sh" "$ROOT" "$T/site" "20000101-0000-0000000" "2.07" > "$T/stamp.log" 2>&1; then
  echo "   실패: 배포 찍기 시험(tools/deploy/stamp.sh):"; sed 's/^/     /' "$T/stamp.log" | tail -8; R=1
else
  echo "   배포 찍기 시험: $(tail -1 "$T/stamp.log" | sed 's/^ *//')"
  grep -q 'OPS_REL="2.07"' "$T/site/index.html" || { echo "   실패: 배포 찍기 뒤 index.html에 OPS_REL=\"2.07\"이 없음"; R=1; }
fi
rm -rf "$T"
exit $R
