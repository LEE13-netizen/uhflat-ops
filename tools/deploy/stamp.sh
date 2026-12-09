#!/usr/bin/env bash
# 배포 버전 찍기(2026-12-08 대표 결정 20 · 22 = 가 — 화면 PR 대기 줄 개선 ①)
#   저장소의 표식 OPS_V="dev" · ?v=dev 를 배포 버전(한국 시각 + 커밋)으로 바꿔 배포할 사이트 폴더를 만든다.
#   GitHub Actions 배포(.github/workflows/deploy.yml)와 run-all 6번(시험으로 한 번 찍어 봄)이 같은 스크립트를 쓴다.
# 쓰는 법: bash tools/deploy/stamp.sh <저장소 폴더> <만들 사이트 폴더> <버전> <화면 버전 번호>
#   예: bash tools/deploy/stamp.sh . _site 20261208-1712-ab12cd3 2.07
#   화면 버전 번호(2026-12-09 대표 지시): 머리줄에 보이는 "v2.07". main에 합친 횟수 ÷ 100 — tools/deploy/rel.sh가 계산한다. index.html의 표식 OPS_REL="dev"를 이 값으로 바꾼다.
# 검사(하나라도 틀리면 끝 코드 1 → 배포하지 않음, 사이트는 직전 판 그대로):
#   1) 버전 형식 YYYYMMDD-HHMM-커밋7자
#   2) 파일마다 "바꾼 수 = 원래 있던 dev 표식 수"(기대 개수를 손으로 적지 않고 세어서 맞춤 → 새 화면 파일도 저절로)
#   3) 바꾼 뒤 사이트 어디에도 dev 표식이 남지 않음
#   4) index.html의 OPS_V가 1개이고 바꾼 값이어야 함
#   5) 화면 버전 번호 형식 숫자.두자리(예: 2.07) · index.html의 OPS_REL이 1개이고 바꾼 값이어야 함
set -u
SRC="${1:?저장소 폴더}"; OUT="${2:?사이트 폴더}"; V="${3:?버전}"; REL="${4:?화면 버전 번호(예: 2.07 — tools/deploy/rel.sh)}"
err(){ printf '::error title=배포 버전%s::%s\n' "${2:+,file=$2}" "$1"; printf '   실패: %s\n' "$1" >&2; BAD=1; }
BAD=0
[[ "$V" =~ ^[0-9]{8}-[0-9]{4}-[0-9a-f]{7}$ ]] || { err "버전 형식이 맞지 않음: $V (YYYYMMDD-HHMM-커밋7자)"; exit 1; }
[[ "$REL" =~ ^[0-9]+\.[0-9]{2}$ ]] || { err "화면 버전 번호 형식이 맞지 않음: $REL (숫자.두자리, 예: 2.07)"; exit 1; }
rm -rf "$OUT"; mkdir -p "$OUT"
# 지금 GitHub Pages(브랜치 배포)가 내보내는 범위 그대로: 저장소 전체에서 .git · .github · 만들 폴더만 뺀다
tar -C "$SRC" --exclude=./.git --exclude=./.github --exclude="./$(basename "$OUT")" -cf - . | tar -C "$OUT" -xf -
TOTAL=0
while IFS= read -r -d '' f; do
  rel="${f#"$OUT"/}"
  before=$(grep -oE 'OPS_V="dev"|\?v=dev\b' "$f" | wc -l)
  [ "$before" -eq 0 ] && continue
  sed -i -E "s/OPS_V=\"dev\"/OPS_V=\"$V\"/g; s/\?v=dev\b/?v=$V/g" "$f"
  after=$(grep -oE "OPS_V=\"$V\"|\?v=$V\b" "$f" | wc -l)
  left=$(grep -oE 'OPS_V="dev"|\?v=dev\b' "$f" | wc -l)
  if [ "$after" -ne "$before" ] || [ "$left" -ne 0 ]; then err "$rel: dev 표식 ${before}곳 중 ${after}곳만 바뀜(남은 dev ${left}곳)" "$rel"; fi
  printf '   %s: %s곳\n' "$rel" "$after"
  TOTAL=$((TOTAL + after))
done < <(find "$OUT" -type f \( -name '*.html' -o -name '*.js' \) -not -path '*/node_modules/*' -print0)
# 남은 표식(어느 파일이든)
LEFT=$(grep -rlE 'OPS_V="dev"|\?v=dev\b' "$OUT" --include='*.html' --include='*.js' 2>/dev/null || true)
[ -n "$LEFT" ] && err "dev 표식이 남은 파일: $(echo $LEFT | sed "s#$OUT/##g")"
n=$(grep -oE 'OPS_V="[^"]*"' "$OUT/index.html" | wc -l); v1=$(grep -oE 'OPS_V="[^"]*"' "$OUT/index.html" | head -1)
[ "$n" -eq 1 ] && [ "$v1" = "OPS_V=\"$V\"" ] || err "index.html OPS_V가 1개 · 새 버전이어야 함(지금 ${n}개, ${v1})" "index.html"
[ "$TOTAL" -gt 0 ] || err "바꾼 곳이 0 — dev 표식을 찾지 못함"
# 화면 버전 번호: index.html의 OPS_REL="dev" 한 곳만 바꾼다(다른 파일에는 이 표식을 두지 않는다)
sed -i -E "s/OPS_REL=\"dev\"/OPS_REL=\"$REL\"/g" "$OUT/index.html"
rn=$(grep -oE 'OPS_REL="[^"]*"' "$OUT/index.html" | wc -l); r1=$(grep -oE 'OPS_REL="[^"]*"' "$OUT/index.html" | head -1)
[ "$rn" -eq 1 ] && [ "$r1" = "OPS_REL=\"$REL\"" ] || err "index.html OPS_REL이 1개 · 새 번호여야 함(지금 ${rn}개, ${r1})" "index.html"
RLEFT=$(grep -rlE 'OPS_REL="dev"' "$OUT" --include='*.html' --include='*.js' 2>/dev/null || true)
[ -n "$RLEFT" ] && err "OPS_REL dev 표식이 남은 파일: $(echo $RLEFT | sed "s#$OUT/##g")"
if [ $BAD -ne 0 ]; then echo "   결과: 배포하지 않음(사이트는 직전 판 그대로)"; exit 1; fi
echo "   버전 $V · ${TOTAL}곳 바꿈 · 화면 버전 v$REL"
