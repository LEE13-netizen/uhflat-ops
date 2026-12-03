#!/usr/bin/env bash
# 전체 점검 한 번에: 문법 → 동시 사용 시뮬레이션(기록 손실 0) → 불러오기 시험 → 화면 시나리오(로컬 1인 모드)
# 사용: bash tools/qa/run-all.sh   (실제 예약 패턴을 쓰려면 tools/qa/data/stayIndex.json 을 두면 됨 — 저장소에 올리지 않음)
# 끝에 "결과: 통과"면 배포해도 된다. (교대·인수인계·근무 마감 D2·D3·E1도 이제 통과해야 한다)
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; QA="$ROOT/tools/qa"
W="$(mktemp -d)"; mkdir -p "$W/data" "$W/site" "$W/shots"; FAIL=0
say(){ printf '\n== %s\n' "$1"; }
say "1. 문법"
for f in "$ROOT"/js/*.js "$ROOT"/web/*.js; do node --check "$f" || { echo "문법 오류: $f"; FAIL=1; }; done
say "2. 동시 사용 시뮬레이션(34대, 하루)"
for sd in 7 21; do
  node "$ROOT/tools/sim/ops-day-sim.js" hybrid $sd smart urgent normal > "$W/sim-$sd.json" || FAIL=1
  python3 -c "import json,sys; d=json.load(open('$W/sim-$sd.json')); ok=d['lostUpdates']['count']==0 and d['errorCount']==0; print('시드 $sd: 기록 손실', d['lostUpdates']['count'], '· 엔진 오류', d['errorCount'], '·', '통과' if ok else '실패'); sys.exit(0 if ok else 1)" || FAIL=1
done
say "2-1. 한 카드 50명 동시(같은 객실·같은 업무, 2초 안)"
for sd in 7 21; do
  node "$ROOT/tools/sim/hotspot-sim.js" 50 2000 $sd > "$W/hot-$sd.json" || FAIL=1
  python3 -c "
import json,sys; c=json.load(open('$W/hot-$sd.json'))['cases']
pw=c['1 퇴실 완료 동시']['비번변경업무']; bad3=c['3 반대 동작 동시(입실 가능 vs 퇴실 취소)']['모순상태']; bad6=c['6 업무 상태 동시 변경(시설)']['이력과맞지않는변경']
conv=all(v.get('모든화면일치',True) for v in c.values())
ok=pw==1 and not bad3 and bad6==0 and conv
print('시드 $sd: 비번 변경 업무',pw,'· 모순 상태',bad3,'· 지난 화면 기준 상태 변경',bad6,'· 모든 화면 일치',conv,'·','통과' if ok else '실패'); sys.exit(0 if ok else 1)" || FAIL=1
done
say "3. 청소 기록 불러오기(서버 거르기·자동 전환)"
node "$QA/ww-test.js" "$ROOT" || FAIL=1
say "3-1. 저장 창구: 바꾼 칸만 저장한 뒤 화면 사본 유지(전수 검사 ERR-004)"
node "$QA/store-merge-test.js" "$ROOT" > "$W/store-merge.log" 2>&1 || FAIL=1
grep -E "FAIL|결과|Error" "$W/store-merge.log"
say "4. 청소표 담당 읽기"
if (cd "$W" && npm i xlsx@0.18.5 jszip@3.10.1 --silent >/dev/null 2>&1); then (cd "$W" && cp "$QA/clean-sheet-parse-test.js" . && node clean-sheet-parse-test.js "$ROOT") || FAIL=1; say "4-0. 정산 계산(월 매출 · 나이트 오딧 가져오기)"; (cd "$W" && cp "$QA/settle-test.js" . && node settle-test.js "$ROOT" | grep -E "^\[FAIL\]|ALL PASS|SOME FAIL"; exit ${PIPESTATUS[0]}) || FAIL=1; else echo "건너뜀: xlsx 설치 불가"; fi
say "4-1. 당일 입실 판정(예약표 → 청소 목록)"
node "$QA/sameday-test.js" "$ROOT" || FAIL=1
say "5. 화면 시나리오"
if node -e "require('playwright')" 2>/dev/null; then
  if [ -f "$QA/data/stayIndex.json" ]; then cp "$QA/data/stayIndex.json" "$W/data/"; echo "실제 예약 패턴 사용"; else python3 "$QA/gen-stays.py" "$W/data/stayIndex.json"; fi
  python3 "$QA/seed.py" "$W" >/dev/null
  ln -s "$ROOT/js" "$W/site/js"; ln -s "$ROOT/web" "$W/site/web"
  python3 - "$ROOT/index.html" "$W/site/local.html" <<'PY'
import sys
src=open(sys.argv[1],encoding='utf-8').read(); i=src.index('<script>window.OPS_APP_SCRIPTS'); j=src.index('</body>')
files=["js/model.js","js/store.js","js/core.js","js/seocho-ct.js","js/office-crypto.js","js/rooms.js","js/layout.js","js/stays.js","js/i18n.js","js/desk.js","js/svc.js","js/dash.js","js/naudit.js","js/sales.js","web/roommix.js","web/plan-seocho.js","js/app.js","web/presence.js"]
out=src[:i]+'<style>#gate{display:none!important}</style>\n'+"\n".join(f'<script src="{f}"></script>' for f in files)+"\n"+src[j:]
open(sys.argv[2],'w',encoding='utf-8').write(out.replace('<body class="gated">','<body>'))
PY
  # 서버 쓰기 규칙(0018·0020·0021)을 흉내 내는 검사기: 화면이 정상 동작 중 서버에서 거절될 저장을 하면 srv.log에 "__guard"가 남는다(아래에서 실패로 셈)
  cp "$QA/guard-shim.js" "$W/site/" && sed -i 's#<script src="js/store.js"></script>#<script src="js/store.js"></script><script src="guard-shim.js"></script>#' "$W/site/local.html"
  grep -q 'guard-shim.js' "$W/site/local.html" || { echo "검사기를 넣지 못함(local.html 구조 바뀜)"; FAIL=1; }
  mkdir -p "$W/na" && node "$QA/na-fixtures.js" "$W/na" >/dev/null   # 나이트 오딧 내보내기 시험 파일(가짜 자료)
  python3 "$QA/sales-fixture.py" "$W/sales" >/dev/null   # 월 매출 시험 예약표(가짜 자료, openpyxl)
  cp "$ROOT/index.html" "$W/site/gate.html"   # 로그인 첫 화면 시험용(ui-brand: Supabase 라이브러리·서버 응답은 시험 안에서 대신 준다)
  # 엑셀 도구(cdnjs)를 못 받는 환경(사내망·클라우드 작업 환경)이면 4단계에서 받은 같은 판(xlsx 0.18.5)을 미리 넣는다. 안내를 남긴다
  if ! curl -s -o /dev/null -m 5 -I https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js 2>/dev/null && [ -f "$W/node_modules/xlsx/dist/xlsx.full.min.js" ]; then
    (cd "$W" && npm i jszip@3.10.1 node-forge@1.3.1 --silent >/dev/null 2>&1)
    for f in node_modules/xlsx/dist/xlsx.full.min.js node_modules/jszip/dist/jszip.min.js node_modules/node-forge/dist/forge.min.js; do [ -f "$W/$f" ] && cp "$W/$f" "$W/site/"; done
    python3 - "$W/site/local.html" <<'PY2'
import sys,os
p=sys.argv[1]; d=os.path.dirname(p); s=open(p,encoding='utf-8').read()
pre="".join(f'<script src="{f}"></script>' for f in ["xlsx.full.min.js","jszip.min.js","forge.min.js"] if os.path.exists(os.path.join(d,f)))
open(p,'w',encoding='utf-8').write(s.replace('<script src="js/model.js"></script>',pre+'\n<script src="js/model.js"></script>',1))
PY2
    echo "알림: cdnjs에 연결할 수 없어 엑셀 도구를 로컬 사본으로 넣고 시험함(같은 판)"
  fi
  # exec: 저장한 번호가 서버 자체여야 끝에 확실히 끈다(전에는 감싼 셸 번호라 서버가 남아, 다음 회차가 이전 화면 파일로 시험됐다)
  (cd "$W/site" && exec python3 -m http.server 8765 --bind 127.0.0.1 >/dev/null 2>"$W/srv.log") & echo $! > "$W/srv.pid"; sleep 1
  cp "$QA"/ui-*.js "$W/"; mkdir -p "$W/scripts"; cp "$QA"/ui-*.js "$W/scripts/"
  for t in ui-scen ui-asg ui-board ui-vip ui-autoreq ui-home ui-mgr ui-shift ui-duty ui-r3 ui-ctl ui-s2 ui-color ui-s3 ui-snap ui-brand ui-naudit ui-nlog ui-sales ui-fb ui-signup ui-ia ui-audit ui-hkfo ui-nextq ui-bwork; do
    echo "-- $t"; S="$W" timeout 600 node "$W/$t.js" > "$W/$t.log" 2>&1; RC=$?
    # 시험 스크립트가 중간에 죽으면(예외·시간 초과) FAIL 줄이 없어도 실패로 친다
    [ $RC -ne 0 ] && { echo "   시험 중단(종료 코드 $RC):"; grep -E "Error|Timeout|at " "$W/$t.log" | head -3 | sed 's/^/     /'; FAIL=1; }
    grep -E "^\[(PASS|FAIL|ERROR|NOTE)\]" "$W/$t.log" | sed 's/ — .*//' | sort | uniq -c | sed 's/^/   /' | head -40
    BAD=$(grep -E "^\[(FAIL|ERROR)\]|^errors" "$W/$t.log" | head -5)
    [ -n "$BAD" ] && { echo "   예상 밖 실패:"; echo "$BAD" | sed 's/^/     /'; FAIL=1; }
  done
  echo "-- ui-auth-tab(로그인은 이 창에만)"
  if (cd "$W" && npm i @supabase/supabase-js@2.45.4 --silent >/dev/null 2>&1); then
    timeout 300 node "$QA/ui-auth-tab.js" "$W/node_modules/@supabase/supabase-js/dist/umd/supabase.js" > "$W/ui-auth-tab.log" 2>&1 || FAIL=1
    grep -E "^\[(PASS|FAIL)\]" "$W/ui-auth-tab.log" | sed 's/ — .*//' | sed 's/^/   /'
  else echo "   건너뜀: supabase-js 설치 불가"; fi
  kill "$(cat "$W/srv.pid")" 2>/dev/null
  say "5-1. 서버 쓰기 규칙(0018·0020·0021)에 걸린 화면 저장"
  GV=$(grep -c "__guard" "$W/srv.log" 2>/dev/null); GV=${GV:-0}
  if [ "$GV" -gt 0 ]; then echo "   $GV 건 — 화면 동작이 서버에서 거절됨:"; grep -o "__guard?[^ ]*" "$W/srv.log" | python3 -c "import sys,urllib.parse; [print('     '+urllib.parse.unquote(l.strip()[8:])) for l in sys.stdin]" | sort | uniq -c | head -20; FAIL=1; else echo "   0건"; fi
else echo "건너뜀: playwright 없음"; fi
say "6. 배포 버전(휴대폰 캐시)"
V_NOW=$(grep -o 'OPS_V="[0-9a-z]*"' "$ROOT/index.html" | head -1)
V_MAIN=$(cd "$ROOT" && git show origin/main:index.html 2>/dev/null | grep -o 'OPS_V="[0-9a-z]*"' | head -1)
if [ -n "$V_NOW" ] && [ "$V_NOW" = "$V_MAIN" ] && ! (cd "$ROOT" && git diff --quiet origin/main -- js web index.html 2>/dev/null); then echo "경고: 화면 파일이 main과 다른데 $V_NOW 가 같음 — index.html OPS_V·?v= 를 올려야 휴대폰에 바로 반영"; else echo "버전 $V_NOW (main ${V_MAIN:-없음})"; fi
say "결과: $([ $FAIL = 0 ] && echo 통과 || echo 실패)  (기록: $W)"
exit $FAIL
