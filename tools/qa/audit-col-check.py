#!/usr/bin/env python3
# 감사 기록 빠뜨림 막기(DB 규칙 0039, 설계 docs/업무감사기록-0039-설계.md 2-5) — run-all 9번이 부른다. 혼자 돌려도 된다(1초).
#   화면이 서버에 저장하는 모음(ops_docs · na_docs의 col) 이름을 코드에서 모아, 규칙 파일의 private.audit_col('이름', ...) 등록과 비교한다.
#   등록이 없어도 감사 기록은 남지만(담당 부서 = 프론트 + 누른 사람 부서), 메모 칸이 가려지지 않고 부서장 읽기 범위가 틀릴 수 있다 → 실패로 친다.
#   새 모음을 만들면 그 PR의 DB 규칙 파일 끝에 select private.audit_col('새모음', '화면 이름', array['담당 부서'], array['메모 칸']); 한 줄을 넣는다.
# 모으는 곳: js/model.js OPS.COL 값 · const COL = {..} · COL_XX = "이름" · OPS.Sales COL/CLOSE · na/ 서버 모음(js/naudit.js · web/na-*.js의 col: "이름")
# 끝 코드: 0 통과 · 1 실패
import re, glob, os, sys
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
src = {}
for f in glob.glob(os.path.join(ROOT, "js", "**", "*.js"), recursive=True) + glob.glob(os.path.join(ROOT, "web", "*.js")):
    src[os.path.relpath(f, ROOT)] = open(f, encoding="utf-8").read()
names = {}
def add(n, where):
    names.setdefault(n, where)
m = re.search(r"OPS\.COL\s*=\s*\{(.*?)\};", src.get("js/model.js", ""), re.S)
for v in re.findall(r':\s*"([A-Za-z]+)"', m.group(1) if m else ""): add(v, "js/model.js OPS.COL")
for f, s in src.items():
    for blk in re.findall(r"const COL\s*=\s*\{([^}]*)\}", s):
        for v in re.findall(r':\s*"([A-Za-z]+)"', blk): add(v, f + " COL")
    for v in re.findall(r"COL_[A-Z_]+\s*=\s*\"([A-Za-z]+)\"", s): add(v, f + " COL_")
    for v in re.findall(r"\b(?:COL|CLOSE):\s*\"([A-Za-z]+)\"", s): add(v, f)
# 서버에 저장하지 않는 옛 모음(로컬 1인 모드 · 예전 판 흔적). 서버 쓰기 규칙(0018 ops_guard)에도 없다
NOT_SERVER = {"rooms", "shifts", "checklists", "checkRuns"}
reg = set()
for f in sorted(glob.glob(os.path.join(ROOT, "supabase", "migrations", "*.sql"))):
    reg |= set(re.findall(r"private\.audit_col\(\s*'([A-Za-z]+)'", open(f, encoding="utf-8").read()))
if not reg:
    print("   감사 등록(audit_col)이 규칙 파일에 없음 — 0039 전 판이면 건너뜀"); sys.exit(0)
miss = sorted(n for n in names if n not in reg and n not in NOT_SERVER)
for n in miss: print(f"   실패: 모음 '{n}'({names[n]})이 감사 등록(private.audit_col)에 없음 — DB 규칙 파일 끝에 한 줄 넣기")
if not miss: print(f"   화면 모음 {len(names)}개 중 서버 모음 {len([n for n in names if n not in NOT_SERVER])}개 모두 감사 등록됨(등록 {len(reg)}개)")
sys.exit(1 if miss else 0)
