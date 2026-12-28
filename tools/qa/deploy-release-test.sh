#!/usr/bin/env bash
# 배포 안전장치 시험(2026-12-21 대표 결정 422 = 가, docs/배포-안전장치-422.md) — 가짜 git 저장소만 씀(네트워크 · GitHub · DB 없음)
#   처음 꼬리표 · 정기(run-all 통과한 최근 커밋, 바뀐 것 없으면 건너뜀, 도는 중 · 실패 커밋 건너뜀) · 긴급 · 되돌리기(두 번) · 되돌림 상태 정기 멈춤
#   · 정기 다시 켜기 · 바뀐 것(PR 목록) · 사이트 묶기(/ = 꼬리표 판, 다시 묶어도 같은 파일 · /next/ = 최신 · noindex · 시험 DB 고정)
#   · deploy.yml 모양(두 작업 · 정기 시계 · pages 묶음 · 꼬리표만 추가)
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; R="$ROOT/tools/deploy/release.py"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
F=0; ok(){ if eval "$1"; then echo "[PASS] $2"; else echo "[FAIL] $2"; F=1; fi; }
G="$T/repo"; mkdir -p "$G/js"; cd "$G" || exit 1
git init -q -b main . && git config user.email t@t && git config user.name t && git config tag.gpgSign false && git config commit.gpgSign false
printf '<!doctype html><html><head><title>t</title></head><body><script>window.OPS_V="dev";window.OPS_REL="dev";</script><script src="js/a.js?v=dev"></script></body></html>\n' > index.html
printf 'var a=1;\n' > js/a.js; printf '{"name":"UHC OPS","short_name":"OPS"}\n' > manifest.webmanifest
mkdir -p tools docs && echo x > tools/big.txt && echo x > docs/d.md
git add -A && git commit -qm init
git init -q --bare "$T/remote.git" && git remote add origin "$T/remote.git"   # 꼬리표 올리기(push)도 실제로 해 본다
pr(){ { git checkout -qb "b$1" && echo "$1" > "js/p$1.js" && git add -A && git commit -qm "c$1" && git checkout -q main && git merge -q --no-ff "b$1" -m "Merge pull request #$1 from x/b$1" -m "$2"; } >/dev/null 2>&1; git rev-parse HEAD; }
RA="$T/runall.json"; echo '{}' > "$RA"; export DEPLOY_RUNALL_JSON="$RA" DEPLOY_WAIT_SEC=0
st(){ python3 - "$RA" "$1" "$2" <<'PY'
import json,sys; p,s,v=sys.argv[1:]; j=json.load(open(p)); j[s]=v; json.dump(j,open(p,"w"))
PY
}
plan(){ DEPLOY_NOW="$1" python3 "$R" plan --repo "$G" --wait-min 0 --mode "$2" ${3:+--ref "$3"} --reason "시험" 2>/dev/null; }
jq_(){ python3 -c 'import json,sys;j=json.load(sys.stdin);v=eval(sys.argv[1]);print("" if v is None else v)' "$1"; }
tagit(){ printf '%s' "$1" > "$T/p.json"; ( cd "$G" && bash "$ROOT/tools/deploy/tag-push.sh" "$T/p.json" "$2" >/dev/null 2>&1 ) || echo "[FAIL] 꼬리표 올리기 실패"; }
live(){ python3 "$R" live --repo "$G"; }
kind(){ git -C "$G" for-each-ref "refs/tags/$1" --format='%(contents)' | jq_ 'j["kind"]'; }

S1=$(pr 1 "첫 화면"); S2=$(pr 2 "둘째"); st "$S1" success; st "$S2" success
P=$(plan 2026-12-22T10:00:00+09:00 push); ok '[ "$(echo "$P" | jq_ "j[\"new_tag\"]")" = rel/20261222-1000 ] && [ "$(echo "$P" | jq_ "j[\"msg\"][\"kind\"]")" = init ]' "꼬리표 없음 → 합치기 실행이 main 최신에 처음 꼬리표"
tagit "$P" "해당 없음"; ok '[ "$(live)" = rel/20261222-1000 ] && [ "$(git rev-list -n1 rel/20261222-1000)" = "$S2" ]' "처음 꼬리표 = main 최신 커밋"
P=$(plan 2026-12-22T10:05:00+09:00 push); ok '[ -z "$(echo "$P" | jq_ "j[\"new_tag\"]")" ] && [ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S2" ]' "꼬리표가 있으면 합치기는 운영 판 그대로(새 꼬리표 없음)"
P=$(plan 2026-12-22T14:00:00+09:00 schedule); ok '[ "$(echo "$P" | jq_ "j[\"action\"]")" = skip ]' "정기: 바뀐 것 없음 → 건너뜀"
S3=$(pr 3 "셋째 고침"); st "$S3" success; S4=$(pr 4 "넷째 깨짐"); st "$S4" failure; S5=$(pr 5 "다섯째"); st "$S5" pending
P=$(plan 2026-12-22T14:00:00+09:00 schedule); ok '[ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S3" ] && [ "$(echo "$P" | jq_ "j[\"kind\"]")" = scheduled ]' "정기: 최신 도는 중 · 그 앞 실패 → run-all 통과한 #3 커밋"
ok '[ "$(echo "$P" | jq_ "\",\".join(str(x[\"n\"]) for x in j[\"msg\"][\"prs\"])")" = 3 ] && [ "$(echo "$P" | jq_ "j[\"msg\"][\"prs\"][0][\"t\"]")" = "셋째 고침" ]' "바뀐 것 = #3 제목(합치기 커밋 2번째 줄)"
ok '[ "$(echo "$P" | jq_ "j[\"msg\"][\"rel\"]")" = 0.03 ] && [ "$(echo "$P" | jq_ "j[\"msg\"][\"v\"]")" = "20261222-1400-${S3:0:7}" ]' "화면 번호 = 그 커밋까지 합친 횟수(rel.sh) · 배포 버전 = 꼬리표 시각 + 커밋"
tagit "$P" "없음(시험 계정 비밀 미설정)"; ok '[ "$(live)" = rel/20261222-1400 ] && [ "$(git -C "$G" for-each-ref refs/tags/rel/20261222-1400 --format="%(contents)" | jq_ "j[\"flow\"]")" = "없음(시험 계정 비밀 미설정)" ]' "꼬리표 설명에 흐름 시험 결과"
st "$S5" success
P=$(plan 2026-12-22T15:10:00+09:00 urgent); ok '[ "$(echo "$P" | jq_ "j[\"kind\"]")" = urgent ] && [ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S5" ] && [ "$(echo "$P" | jq_ "\",\".join(str(x[\"n\"]) for x in j[\"msg\"][\"prs\"])")" = 5,4 ]' "긴급: main 최신(#5) · 바뀐 것 #5 · #4"
tagit "$P" "없음"; LIVE5=$(live)
P=$(plan 2026-12-22T15:20:00+09:00 rollback); ok '[ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S3" ] && [ "$(echo "$P" | jq_ "j[\"msg\"][\"rollbackFrom\"]")" = "$LIVE5" ]' "되돌리기(판 비움) → 바로 앞 판(#3)"
tagit "$P" "해당 없음"; ok '[ "$(kind "$(live)")" = rollback ] && [ "$(git rev-list -n1 "$(live)")" = "$S3" ]' "되돌림도 새 꼬리표(앞 꼬리표는 그대로)"
ok '[ "$(git -C "$G" tag -l "rel/*" | wc -l)" = 4 ] && [ "$(git -C "$T/remote.git" tag -l "rel/*" | wc -l)" = 4 ]' "꼬리표는 추가만(지운 것 없음) · 원격에도 올라감"
P=$(plan 2026-12-22T23:30:00+09:00 schedule); ok '[ "$(echo "$P" | jq_ "j[\"action\"]")" = skip ] && echo "$P" | grep -q "되돌림 상태"' "되돌림 상태 → 정기 배포 멈춤"
P=$(plan 2026-12-22T23:40:00+09:00 rollback); ok '[ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S2" ]' "한 번 더 되돌리기 → 되돌리기 전 나쁜 판(#5)이 아니라 더 앞 판(처음)"
P=$(plan 2026-12-22T23:41:00+09:00 rollback rel/20261222-1000); ok '[ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S2" ]' "되돌리기 판 이름 지정"
( plan 2026-12-22T23:42:00+09:00 rollback rel/없는판 >/dev/null ); ok '[ $? -ne 0 ]' "없는 판 이름 → 실패"
P=$(plan 2026-12-22T23:50:00+09:00 resume); ok '[ "$(echo "$P" | jq_ "j[\"kind\"]")" = resume ] && [ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S3" ]' "정기 다시 켜기 = 같은 커밋에 꼬리표(화면은 그대로)"
tagit "$P" "해당 없음"
P=$(plan 2026-12-23T14:00:00+09:00 schedule); ok '[ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S5" ]' "다시 켠 뒤 정기 → main 최신(run-all 통과)"
P=$(plan 2026-12-23T14:00:00+09:00 resume); ok '[ "$(echo "$P" | jq_ "j[\"action\"]")" = skip ]' "되돌림 상태가 아니면 다시 켜기는 건너뜀"

# 사이트 묶기
LT=$(live); git -C "$G" for-each-ref "refs/tags/$LT" --format='%(contents)' > "$T/live.json"
python3 "$R" preview --repo "$G" --head "$S5" --v "20261223-1300-${S5:0:7}" --rel 0.05 --out "$T/next.json"
ok '[ "$(jq_ "\",\".join(str(x[\"n\"]) for x in j[\"prs\"])" < "$T/next.json")" = 5,4 ]' "미리 보기 release.json = 다음 배포에 들어갈 PR(#5 · #4)"
bash "$ROOT/tools/deploy/build-site.sh" "$G" "$S3" "$T/live.json" "$S5" "$T/next.json" "$T/s1" > "$T/b1.log" 2>&1; B1=$?
ok '[ $B1 = 0 ]' "사이트 묶기 성공$( [ $B1 = 0 ] || tail -3 "$T/b1.log" | tr '\n' ' ')"
V3="$(jq_ 'j["v"]' < "$T/live.json")"
ok 'grep -q "OPS_V=\"$V3\"" "$T/s1/index.html" && [ ! -e "$T/s1/js/p4.js" ] && [ -e "$T/s1/js/p3.js" ]' "/ = 꼬리표 판(#3까지, #4 없음) · 꼬리표의 배포 버전"
ok '[ -e "$T/s1/next/js/p5.js" ] && grep -q "OPS_REL=\"0.05\"" "$T/s1/next/index.html" && grep -q "noindex" "$T/s1/next/index.html" && [ ! -e "$T/s1/next/tools" ] && [ ! -e "$T/s1/next/docs" ] && [ ! -e "$T/s1/.git" ]' "/next/ = main 최신 · noindex · tools · docs 뺌"
ok 'grep -q "미리 보기" "$T/s1/next/manifest.webmanifest" && grep -q "\"preview\": true" "$T/s1/next/release.json" && grep -q "\"kind\": \"resume\"" "$T/s1/release.json"' "미리 보기 설치 이름 · release.json 두 곳"
python3 "$R" preview --repo "$G" --head "$S5" --v "20261223-1305-${S5:0:7}" --rel 0.05 --out "$T/next2.json"
bash "$ROOT/tools/deploy/build-site.sh" "$G" "$S3" "$T/live.json" "$S5" "$T/next2.json" "$T/s2" >/dev/null 2>&1
ok 'diff -rq --exclude=next "$T/s1" "$T/s2" >/dev/null' "같은 꼬리표로 다시 묶으면 / 파일이 한 글자도 같음(휴대폰 캐시 그대로)"
ok '[ -z "$(git -C "$G" worktree list | sed 1d)" ]' "묶기 뒤 임시 작업 폴더 정리"
python3 "$R" summary --live "$T/live.json" --next "$T/next.json" > "$T/sum.md"; ok 'grep -q "운영 판" "$T/sum.md" && grep -q "#5 다섯째" "$T/sum.md"' "배포 요약"

# 정기 배포 시작 전(2026-12-22 대표 지시 "다음주 월요일 부터"): DEPLOY_SCHEDULE_FROM 전에는 합치면 바로 · 정기는 건너뜀 · 지나면 저절로 정기만
SF=2026-12-28T00:00:00+09:00
pe(){ DEPLOY_SCHEDULE_FROM=$SF DEPLOY_NOW="$1" python3 "$R" plan --repo "$G" --wait-min 0 --mode "$2" --event "$3" 2>/dev/null; }
P=$(pe 2026-12-23T10:00:00+09:00 push push); ok '[ "$(echo "$P" | jq_ "j[\"kind\"]")" = direct ] && [ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S5" ] && [ "$(echo "$P" | jq_ "\",\".join(str(x[\"n\"]) for x in j[\"msg\"][\"prs\"])")" = 5,4 ]' "시작 전 · 합침(push) → main 최신을 바로 운영 판(direct) · 바뀐 것 #5 · #4"
P=$(pe 2026-12-23T10:00:00+09:00 push workflow_dispatch); ok '[ -z "$(echo "$P" | jq_ "j[\"new_tag\"]")" ]' "시작 전 · 「미리 보기만 새로」(수동)는 운영 판 그대로"
P=$(pe 2026-12-23T14:00:00+09:00 schedule schedule); ok '[ "$(echo "$P" | jq_ "j[\"action\"]")" = skip ] && echo "$P" | grep -q "정기 배포는 2026-12-28"' "시작 전 · 정기 실행은 건너뜀"
P=$(pe 2026-12-28T00:00:00+09:00 push push); ok '[ -z "$(echo "$P" | jq_ "j[\"new_tag\"]")" ]' "시작 시각이 지나면 · 합쳐도 운영 판 그대로(정기만 — 저절로 바뀜)"
P=$(pe 2026-12-28T14:00:00+09:00 schedule schedule); ok '[ "$(echo "$P" | jq_ "j[\"kind\"]")" = scheduled ] && [ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S5" ]' "시작 시각이 지나면 · 정기 배포가 돈다"
P=$(DEPLOY_NOW=2026-12-23T11:00:00+09:00 python3 "$R" plan --repo "$G" --mode rollback 2>/dev/null); tagit "$P" "해당 없음"
P=$(pe 2026-12-23T11:10:00+09:00 push push); ok '[ -z "$(echo "$P" | jq_ "j[\"new_tag\"]")" ]' "시작 전이라도 되돌림 상태면 합쳐도 바로 내보내지 않음"

# 정기 시계(2026-12-28): 예약이 몇 시간 늦어도 그 시각까지 기다림 · 늦은 회차는 안 내보냄 · 회차마다 한 번 · 회차 시각 뒤에 끝난 run-all은 다음 회차
P=$(DEPLOY_NOW=2027-01-04T10:00:00+09:00 python3 "$R" plan --repo "$G" --mode resume 2>/dev/null); tagit "$P" "해당 없음"
sl(){ DEPLOY_SCHEDULE_FROM=$SF DEPLOY_NOW="$1" python3 "$R" slot --repo "$G" 2>/dev/null | tr '\n' ' '; }
ps(){ pe "$1" schedule schedule; }
echo "{\"$S5\":\"success@2027-01-04T13:10:00+09:00\"}" > "$T/runall.json"   # 다른 커밋은 기록 없음
ok '[[ "$(sl 2027-01-04T08:00:00+09:00)" == "go=0 "* ]]' "시계: 6시간 전 → 끝냄(다음 예약이 맡음)"
ok '[[ "$(sl 2027-01-04T09:00:00+09:00)" == "go=1 wait=18001 at=01-04 14:00 missed=0"* ]]' "시계: 5시간 전 도착 → 14:00까지 기다림"
ok '[[ "$(sl 2027-01-04T14:20:00+09:00)" == "go=1 wait=0 at=01-04 14:00"* ]]' "시계: 20분 늦게 도착 → 바로 부름"
ok '[[ "$(sl 2027-01-04T15:30:00+09:00)" == "go=0 "*"missed=1"* ]]' "시계: 90분 늦음 → 안 부르고 놓침 알림"
ok '[[ "$(sl 2027-01-04T18:30:00+09:00)" == "go=1 wait=18001 at=01-04 23:30 missed=1"* ]]' "시계: 14:00을 놓쳐도 23:30은 기다림"
P=$(ps 2027-01-04T19:00:00+09:00); ok '[ "$(echo "$P" | jq_ "j[\"action\"]")" = skip ] && echo "$P" | grep -q "정기 시각이 아님"' "정기: 5시간 늦은 실행은 내보내지 않음"
P=$(ps 2027-01-04T13:59:00+09:00); ok '[ "$(echo "$P" | jq_ "j[\"action\"]")" = skip ]' "정기: 14:00 전에 불러도 내보내지 않음"
st "$S5" "success@2027-01-04T14:05:00+09:00"
P=$(ps 2027-01-04T14:10:00+09:00); ok '[ "$(echo "$P" | jq_ "j[\"action\"]")" = skip ] && [[ "$(sl 2027-01-04T15:30:00+09:00)" == *"missed=0"* ]]' "정기: 14:05에 끝난 run-all은 14:00 회차에 안 들어감 · 놓침도 아님"
P=$(pe 2027-01-04T14:10:00+09:00 urgent workflow_dispatch); ok '[ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S5" ]' "긴급은 시각 제한 없음"
P=$(ps 2027-01-04T23:31:00+09:00); ok '[ "$(echo "$P" | jq_ "j[\"target\"]")" = "$S5" ]' "그 커밋은 23:30 회차에 나감"
tagit "$P" "없음"; S6=$(pr 6 "여섯째"); st "$S6" "success@2027-01-04T23:00:00+09:00"
P=$(ps 2027-01-04T23:50:00+09:00); ok '[ "$(echo "$P" | jq_ "j[\"action\"]")" = skip ] && echo "$P" | grep -q "이미 나감" && [[ "$(sl 2027-01-04T23:50:00+09:00)" == "go=0 "* ]]' "회차마다 한 번(줄에 섰던 시계가 또 부르지 않음)"
P=$(DEPLOY_NOW=2027-01-05T09:00:00+09:00 python3 "$R" plan --repo "$G" --mode rollback 2>/dev/null); tagit "$P" "해당 없음"
ok '[[ "$(sl 2027-01-05T15:30:00+09:00)" == *"missed=0"* ]]' "되돌림 상태면 놓침 알림 없음"
# 다시 돌린 run-all 읽기: GitHub 답(가짜 서버)에서 번호가 가장 큰 것
export PYTHONDONTWRITEBYTECODE=1
cat > "$T/api.py" <<'PY'
import http.server,json,sys,threading,os
sys.path.insert(0,sys.argv[1]); import release
A={}
class H(http.server.BaseHTTPRequestHandler):
    def do_GET(s): s.send_response(200); s.end_headers(); s.wfile.write(json.dumps({"check_runs":A["r"]}).encode())
    def log_message(s,*a): pass
h=http.server.HTTPServer(("127.0.0.1",0),H); threading.Thread(target=h.serve_forever,daemon=True).start()
os.environ.pop("DEPLOY_RUNALL_JSON",None); os.environ.update(GITHUB_TOKEN="x",GITHUB_REPOSITORY="a/b",GITHUB_API_URL=f"http://127.0.0.1:{h.server_port}",no_proxy="127.0.0.1")
c={"id":1,"status":"completed","conclusion":"cancelled","completed_at":"2027-01-04T01:00:00Z"}; g={"id":2,"status":"completed","conclusion":"success","completed_at":"2027-01-04T05:10:00Z"}
from datetime import datetime
by=lambda x: datetime.fromisoformat(x)
A["r"]=[c]; assert release.runall_state(".","s")=="failure"
A["r"]=[g,c]; assert release.runall_state(".","s")=="success"
assert release.runall_state(".","s",by("2027-01-04T14:00:00+09:00"))=="late" and release.runall_state(".","s",by("2027-01-04T23:30:00+09:00"))=="success"
A["r"]=[]; assert release.runall_state(".","s")=="none"
PY
ok 'python3 "$T/api.py" "$ROOT/tools/deploy"' "취소된 run-all을 다시 돌려 성공하면 그 성공을 읽음 · 회차 시각과 견줌"

# 미리 보기 = 시험 DB 고정(web/config.js)
cfg(){ node -e '
const vm=require("vm"),fs=require("fs");const [path,search,host]=process.argv.slice(1);
const c={location:{pathname:path,search,hostname:host},URLSearchParams,window:{}};vm.createContext(c);
vm.runInContext(fs.readFileSync(process.argv[4],"utf8"),c);console.log(c.window.OPS_CONFIG.env+(c.window.OPS_CONFIG.preview?"+p":""));' "$1" "$2" lee13-netizen.github.io "$ROOT/web/config.js"; }
ok '[ "$(cfg /uhflat-ops/next/ "")" = "staging+p" ] && [ "$(cfg /uhflat-ops/next/index.html "?env=prod")" = "staging+p" ]' "/next/ = 시험 DB 고정(?env=prod도 안 들음)"
ok '[ "$(cfg /uhflat-ops/ "")" = prod ] && [ "$(cfg /uhflat-ops/index.html "?env=staging")" = staging ] && [ "$(cfg /uhflat-ops/nextday/ "")" = prod ]' "운영 주소는 그대로(운영 · ?env=staging)"

# deploy.yml 모양
DY="$ROOT/.github/workflows/deploy.yml"
ok '! grep -qE "^ *schedule:" "$DY" && grep -q "정기 배포" "$DY" && grep -q "SLOTS = (\"14:00\", \"23:30\")" "$R"' "정기 시각 한 곳(release.py SLOTS 14:00 · 23:30 KST) · deploy.yml은 GitHub 예약을 직접 쓰지 않음"
CY="$ROOT/.github/workflows/deploy-clock.yml"
ok 'grep -q "group: deploy-clock" "$CY" && grep -q "cancel-in-progress: false" "$CY" && ! grep -qE "group: (release|pages)|contents: write|secrets\." "$CY" && grep -q "kind=.정기 배포." "$CY"' "정기 시계: 긴급 배포와 다른 묶음(안 막음) · 비밀 · 쓰기 권한 없음(부르기만)"
ok 'python3 -c "
import yaml,sys
J=yaml.safe_load(open(sys.argv[1]))[\"jobs\"]; w=J[\"wait\"]; r=[s.get(\"run\",\"\") for s in w[\"steps\"]]
assert \"sleep\" in r[0] and \"gh workflow run deploy.yml\" in r[1] and \"called=1\" in r[1]
assert w[\"permissions\"]=={\"actions\":\"write\"} and w[\"timeout-minutes\"]>330
assert J[\"go\"][\"if\"].replace(\" \",\"\")==\"needs.wait.outputs.called!=\x271\x27\"
" "$CY"' "정기 시계: 기다린 작업이 바로 부름(자리를 새로 얻지 않음) · 못 불렀을 때만 새 작업"
ok 'python3 - "$DY" <<PY
import re,sys
s=open(sys.argv[1],encoding="utf-8").read()
jobs=s[s.index("\\njobs:"):]
names=re.findall(r"^  ([a-z-]+):\\s*$", jobs, re.M)
assert names==["release","deploy"], names
dep=jobs[jobs.index("\\n  deploy:"):]
assert re.search(r"needs: release", dep) and re.search(r"group: pages\\s*$", dep, re.M)
rel=jobs[:jobs.index("\\n  deploy:")]
assert re.search(r"group: release\\s*$", rel, re.M) and "group: pages" not in rel
assert "push --force" not in s and "push -f" not in s and "tag -d" not in s and ":refs/tags" not in s
PY' "deploy.yml: release · deploy 두 작업 · pages 묶음 · 꼬리표 지우기 · 강제 올리기 없음"
ok 'grep -q "DEPLOY_SCHEDULE_FROM: '"'"'2026-12-28T00:00:00+09:00'"'"'" "$DY" && grep -q -- "--mode push --event" "$DY"' "deploy.yml: 정기 배포 시작 시각 한 곳(env) · 합침 실행이 event를 넘김"
# 흐름 시험 계정 신청(11장): 서버는 절대 부르지 않는다(FLOW_ACCOUNTS_DRY=1 + 모두 규칙 위반 PIN)
#   PIN 규칙에 안 맞으면 실패 · PIN 값은 출력하지 않음 · 비밀 없으면 이름만
O="$(FLOW_ACCOUNTS_DRY=1 STG_FLOW_FO_PIN=111111 STG_FLOW_MAID_PIN=123456 STG_FLOW_HKHEAD_PIN=98765 node "$ROOT/tools/qa/flow-staging/accounts.js" apply 2>&1)"; RC=$?
ok '[ $RC -ne 0 ] && ! echo "$O" | grep -qE "111111|123456|98765" && echo "$O" | grep -q "STG_FLOW_FM_PIN 없음" && echo "$O" | grep -q "qaflow-maid: STG_FLOW_MAID_PIN가 PIN 규칙" && ! echo "$O" | grep -q "마른 실행"' "흐름 시험 계정 신청: PIN 값 출력 없음 · 규칙 위반 · 비밀 없음 표시(서버 안 부름)"
ok 'grep -q "refs/heads/main" "$ROOT/.github/workflows/flow-accounts.yml" && ! grep -qE "SERVICE_ROLE|service_role|OWNER_PIN" "$ROOT/.github/workflows/flow-accounts.yml" && grep -q "vgdavojjtfchdlfzngtk.supabase.co" "$ROOT/tools/qa/flow-staging/accounts.js"' "흐름 시험 계정 신청: main에서만 · 관리 키 없음 · 시험 DB 주소 고정"
[ $F = 0 ] && echo "ALL PASS" || echo "SOME FAIL"
exit $F
