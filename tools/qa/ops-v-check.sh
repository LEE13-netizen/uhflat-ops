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
if ! bash "$ROOT/tools/deploy/stamp.sh" "$ROOT" "$T/site" "20000101-0000-0000000" > "$T/stamp.log" 2>&1; then
  echo "   실패: 배포 찍기 시험(tools/deploy/stamp.sh):"; sed 's/^/     /' "$T/stamp.log" | tail -8; R=1
else
  echo "   배포 찍기 시험: $(tail -1 "$T/stamp.log" | sed 's/^ *//')"
fi
rm -rf "$T"
exit $R
