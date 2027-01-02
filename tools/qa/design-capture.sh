#!/usr/bin/env bash
# 직급별 화면 측정(디자인 기준 검토용, 2026-12-06): run-all.sh 5번과 같은 로컬 시험판(local.html · 가짜 자료)을 띄우고 design-capture.js로 잰다.
# 사용: bash tools/qa/design-capture.sh [결과폴더]   → 결과폴더/design-capture.json · design-capture.txt (캡처 이미지는 결과폴더/shots, 저장소에 넣지 않음)
# - run-all 목록에는 넣지 않았다(Ops가 정함). 8766 포트를 쓴다(run-all의 8765와 겹치지 않게).
# - 화면 파일은 바꾸지 않는다. 운영 DB·운영 자료에 접근하지 않는다.
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; QA="$ROOT/tools/qa"
W="${1:-$(mktemp -d)}"; mkdir -p "$W/data" "$W/site" "$W/shots"
trap 'kill "$(cat "$W/srv.pid" 2>/dev/null)" 2>/dev/null' EXIT
node -e "require('playwright')" 2>/dev/null || { echo "playwright 없음"; exit 1; }
[ -f "$W/data/stayIndex.json" ] || python3 "$QA/gen-stays.py" "$W/data/stayIndex.json"
python3 "$QA/seed.py" "$W" >/dev/null
for d in js web na settle; do [ -e "$W/site/$d" ] || ln -s "$ROOT/$d" "$W/site/$d"; done
python3 - "$ROOT/index.html" "$W/site/local.html" <<'PY'
import sys
src=open(sys.argv[1],encoding='utf-8').read(); i=src.index('<script>window.OPS_APP_SCRIPTS'); j=src.index('</body>')
files=["js/model.js","js/store.js","js/core.js","js/seocho-ct.js","js/office-crypto.js","js/rooms.js","js/layout.js","js/stays.js","js/i18n.js","js/desk.js","js/svc.js","js/dash.js","js/naudit.js","settle/bld.js","settle/sheet-mode.js","settle/notes.js","web/settle-notes.js","js/sales.js","web/roommix.js","web/plan-seocho.js","web/center-hero.js","js/tpl.js","js/search.js","js/guest.js","web/parcel.js","web/minor.js","js/clean-make-core.js","web/ct-make.js","web/avail.js","web/photo-view.js","js/tetris.js","web/room-move.js","web/resv-book.js","web/easy.js","js/app.js","web/presence.js"]
out=src[:i]+'<style>#gate{display:none!important}</style>\n'+"\n".join(f'<script src="{f}"></script>' for f in files)+"\n"+src[j:]
open(sys.argv[2],'w',encoding='utf-8').write(out.replace('<body class="gated">','<body>'))
PY
cp "$QA/guard-shim.js" "$W/site/" && sed -i 's#<script src="js/store.js"></script>#<script src="js/store.js"></script><script src="guard-shim.js"></script>#' "$W/site/local.html"
if ! curl -s -o /dev/null -m 5 -I "https://fonts.googleapis.com/css2?family=Inter" 2>/dev/null; then
  sed -i '/fonts\.googleapis\.com/d' "$W/site/local.html"; echo "알림: 글꼴 서버에 연결할 수 없어 기기 기본 글꼴로 잼(글자 폭·줄 수가 운영과 다를 수 있음)"
fi
(cd "$W/site" && exec python3 -m http.server 8766 --bind 127.0.0.1 >/dev/null 2>"$W/srv.log") & echo $! > "$W/srv.pid"
sleep 1.5
S="$W" node "$QA/design-capture.js" | tee "$W/design-capture.txt"
echo "기록: $W"
