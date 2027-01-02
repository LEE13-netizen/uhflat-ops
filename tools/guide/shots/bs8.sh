ROOT=/tmp/claude-0/s/845683449104/scratchpad/wtz; QA=$ROOT/tools/qa; W=/tmp/claude-0/s/845683449104/scratchpad/w; FAIL=0
  for d in js web na settle; do [ -e "$W/site8/$d" ] || ln -s "$ROOT/$d" "$W/site8/$d"; done
  python3 - "$ROOT/index.html" "$W/site8/local.html" <<'PY'
import sys
src=open(sys.argv[1],encoding='utf-8').read(); i=src.index('<script>window.OPS_APP_SCRIPTS'); j=src.index('</body>')
files=["js/model.js","js/store.js","js/core.js","js/seocho-ct.js","js/office-crypto.js","js/rooms.js","js/layout.js","js/stays.js","js/i18n.js","js/desk.js","js/svc.js","js/dash.js","js/naudit.js","settle/bld.js","settle/sheet-mode.js","settle/notes.js","web/settle-notes.js","js/sales.js","web/roommix.js","web/plan-seocho.js","web/center-hero.js","web/room-plan.js","js/tpl.js","web/csv.js","web/csv-sets.js","web/hk-linen.js","web/room-stay.js","web/memo-words.js","web/sheet-memo.js","web/linen-ledger.js","web/laundry.js","web/stock.js","web/hk-insp.js","js/search.js","js/guest.js","web/parcel.js","web/minor.js","js/clean-make-core.js","web/ct-make.js","web/avail.js","web/photo-view.js","js/tetris.js","web/room-move.js","web/resv-book.js","web/easy.js","js/app.js","web/presence.js","web/icons.js"]
out=src[:i]+'<style>#gate{display:none!important}</style>\n'+"\n".join(f'<script src="{f}"></script>' for f in files)+"\n"+src[j:]
open(sys.argv[2],'w',encoding='utf-8').write(out.replace('<body class="gated">','<body>'))
PY
  # 서버 쓰기 규칙(0018·0020·0021 · 템플릿 예정 규칙)을 흉내 내는 검사기: 화면이 정상 동작 중 서버에서 거절될 저장을 하면 srv.log에 "__guard"가 남는다(아래에서 실패로 셈)
  cp "$QA/guard-shim.js" "$W/site8/" && sed -i 's#<script src="js/store.js"></script>#<script src="js/store.js"></script><script src="guard-shim.js"></script>#' "$W/site8/local.html"
  grep -q 'guard-shim.js' "$W/site8/local.html" || { echo "검사기를 넣지 못함(local.html 구조 바뀜)"; FAIL=1; }
  mkdir -p "$W/na" && node "$QA/na-fixtures.js" "$W/na" >/dev/null   # 나이트 오딧 내보내기 시험 파일(가짜 자료)
  python3 "$QA/sales-fixture.py" "$W/sales" >/dev/null   # 월 매출 시험 예약표(가짜 자료, openpyxl)
  cp "$ROOT/index.html" "$W/site8/gate.html"   # 로그인 첫 화면 시험용(ui-brand: Supabase 라이브러리·서버 응답은 시험 안에서 대신 준다)
  # 시험이 대신 주는 가짜 Supabase 라이브러리는 무결성 해시(SRI)와 맞지 않아 브라우저가 거절한다 → 시험 사본에서만 integrity를 뺀다
  # (해시가 맞는지는 3-4 sri-test가 npm 원본으로 따로 확인 — 실제 화면 index.html은 그대로)
  sed -i -E 's# integrity="sha384-[A-Za-z0-9+/=]+" crossorigin="anonymous"##g' "$W/site8/gate.html"
  # 로그인 인트로(web/space-intro.js, 로그인 화면이 뜰 때마다 6초 — 결정 491)는 시험 사본에서 끈다(opsFrameUi:introOff, 화면에는 없는 값) — 새 창으로 여는 시험마다 6초를 기다리지 않게. 인트로 자체는 ui-space-intro가 ?intro=1로 본다
  python3 -c "import sys;p=sys.argv[1];s=open(p,encoding='utf-8').read();open(p,'w',encoding='utf-8').write(s.replace('<head>','<head><script>try{if(!/intro=1/.test(location.search))localStorage.setItem(\"opsFrameUi:introOff\",\"1\")}catch(e){}</script>',1))" "$W/site8/gate.html"
  # 엑셀 도구(jsDelivr — 2026-12-18 보안 점검 C1 전에는 cdnjs)를 못 받는 환경(사내망·클라우드 작업 환경)이면 4단계에서 받은 같은 판(xlsx 0.18.5)을 미리 넣는다. 안내를 남긴다
  # (조각으로 돌면 4단계가 다른 조각에 있을 수 있어 xlsx도 여기서 받는다)
  if ! curl -s -o /dev/null -m 5 -I https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js 2>/dev/null && { [ -f "$W/node_modules/xlsx/dist/xlsx.full.min.js" ] || (cd "$W" && npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent >/dev/null 2>&1); }; then
    (cd "$W" && npm i jszip@3.10.1 node-forge@1.4.0 --silent >/dev/null 2>&1)
    for f in node_modules/xlsx/dist/xlsx.full.min.js node_modules/jszip/dist/jszip.min.js node_modules/node-forge/dist/forge.min.js; do [ -f "$W/$f" ] && cp "$W/$f" "$W/site8/"; done
    python3 - "$W/site8/local.html" <<'PY2'
import sys,os
p=sys.argv[1]; d=os.path.dirname(p); s=open(p,encoding='utf-8').read()
pre="".join(f'<script src="{f}"></script>' for f in ["xlsx.full.min.js","jszip.min.js","forge.min.js"] if os.path.exists(os.path.join(d,f)))
open(p,'w',encoding='utf-8').write(s.replace('<script src="js/model.js"></script>',pre+'\n<script src="js/model.js"></script>',1))
PY2
    echo "알림: jsDelivr에 연결할 수 없어 엑셀 도구를 로컬 사본으로 넣고 시험함(같은 판)"
  fi
  # 글꼴(Google Fonts) 링크는 시험 페이지에서 항상 뺀다(2026-12-08, Ops 판단 "가") — 시험 도구만, 실제 화면(index.html)은 그대로.
  # 왜: ① 글꼴 서버가 응답 없이 막힌 환경에서는 페이지를 열 때마다 30초씩 멈춘다 ② 시작할 때는 연결되다가 도중에 끊기면
  #     "net::ERR_TUNNEL_CONNECTION_FAILED" 콘솔 오류가 나서 "화면 오류 없음" 검사가 화면과 상관없이 실패한다(12/8 ui-asgtool에서 실제로 있었음).
  # 한계: 치수 검사(글자 넘침 · 단추 크기 등)가 웹 글꼴이 아니라 기기 기본 글꼴 기준이 된다. 실제 글꼴로 보는 것은 시험용 주소 · 실기기 확인에서 한다.
  sed -i '/fonts\.googleapis\.com/d' "$W/site8/local.html"

