#!/usr/bin/env bash
# 화면 시뮬레이션(ui-sim.js)용 로컬 시험판을 만들고 띄운다. tools/qa/run-all.sh 5번과 같은 방식(로컬 1인 모드 · 가짜 자료 · 서버 쓰기 규칙 검사기)이지만
# run-all과 겹치지 않게 포트 8766을 쓴다. 운영·시험 DB에는 연결하지 않는다.
# 사용: bash tools/sim/ui-site.sh <작업 폴더>   → <작업 폴더>/site, 서버 번호는 <작업 폴더>/srv.pid (끝나면 kill)
set -eu
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; QA="$ROOT/tools/qa"; W="${1:?작업 폴더}"
mkdir -p "$W/data" "$W/site" "$W/shots"
if [ -f "$QA/data/stayIndex.json" ]; then cp "$QA/data/stayIndex.json" "$W/data/"; else python3 "$QA/gen-stays.py" "$W/data/stayIndex.json" >/dev/null; fi
python3 "$QA/seed.py" "$W" >/dev/null
for d in js web na settle; do ln -sfn "$ROOT/$d" "$W/site/$d"; done
python3 - "$ROOT/index.html" "$W/site/local.html" <<'PY'
import sys
src=open(sys.argv[1],encoding='utf-8').read(); i=src.index('<script>window.OPS_APP_SCRIPTS'); j=src.index('</body>')
files=["js/model.js","js/store.js","js/core.js","js/seocho-ct.js","js/office-crypto.js","js/rooms.js","js/layout.js","js/stays.js","js/i18n.js","js/desk.js","js/svc.js","js/dash.js","js/naudit.js","settle/bld.js","settle/sheet-mode.js","settle/notes.js","web/settle-notes.js","js/sales.js","web/roommix.js","web/plan-seocho.js","web/center-hero.js","js/tpl.js","js/search.js","web/avail.js","web/photo-view.js","js/app.js","web/presence.js"]
out=src[:i]+'<style>#gate{display:none!important}</style>\n'+"\n".join(f'<script src="{f}"></script>' for f in files)+"\n"+src[j:]
open(sys.argv[2],'w',encoding='utf-8').write(out.replace('<body class="gated">','<body>'))
PY
cp "$QA/guard-shim.js" "$W/site/" && sed -i 's#<script src="js/store.js"></script>#<script src="js/store.js"></script><script src="guard-shim.js"></script>#' "$W/site/local.html"
grep -q 'guard-shim.js' "$W/site/local.html" || { echo "검사기를 넣지 못함(local.html 구조 바뀜)"; exit 1; }
if ! curl -s -o /dev/null -m 5 -I "https://fonts.googleapis.com/css2?family=Inter" 2>/dev/null; then sed -i '/fonts\.googleapis\.com/d' "$W/site/local.html"; echo "알림: 글꼴 링크 뺌(연결 안 됨)"; fi
if pgrep -f 'http.server 8766' >/dev/null; then echo "실패: 8766 포트를 다른 서버가 쓰고 있음 → pkill -f 'http.server 8766'"; exit 1; fi
(cd "$W/site" && exec python3 -m http.server 8766 --bind 127.0.0.1 >/dev/null 2>"$W/srv.log") & echo $! > "$W/srv.pid"
for _ in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null --noproxy '*' http://127.0.0.1:8766/local.html && break; sleep 0.5; done
echo "시험판: http://127.0.0.1:8766/local.html (서버 $(cat "$W/srv.pid"))"
