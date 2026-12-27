#!/usr/bin/env python3
"""배포 안전장치(2026-12-21 대표 결정 422 = 가) — 운영 판 꼬리표 계획 · 마무리.

설계: docs/배포-안전장치-422.md
  운영 판 = 가장 최근에 만든 git 꼬리표 rel/YYYYMMDD-HHMM(KST). 꼬리표는 추가만 한다(지우거나 옮기지 않음, 되돌림도 새 꼬리표).
  꼬리표 설명 = JSON 한 덩어리(아래 msg). 사이트의 release.json도 같은 내용.

쓰는 법(표준 라이브러리만, git 필요):
  python3 tools/deploy/release.py plan --mode push|schedule|urgent|rollback|resume [--ref rel/…] [--reason 글] [--repo .] [--wait-min 30]
      → 계획 JSON을 표준 출력으로. action = deploy | skip
  python3 tools/deploy/release.py slot [--repo .]
      → 정기 시각까지 기다릴지(deploy-clock.yml): go=1|0 · wait=초 · until=그 시각(유닉스 초) · at=회차 · missed=1|0 · why
  python3 tools/deploy/release.py finalize --plan plan.json --flow "글" --out-msg msg.json
      → 꼬리표 설명(= 운영 release.json) 파일
  python3 tools/deploy/release.py preview --repo . --head SHA --v V --rel REL --out next-release.json
      → 미리 보기(/next/) release.json: 지금 운영 판 뒤로 들어온(다음 배포에 들어갈) PR 목록

run-all 결과 읽기: GITHUB_TOKEN + GITHUB_REPOSITORY로 GitHub 점검 결과(check-runs, 이름 "run-all")를 읽는다.
  시험용: DEPLOY_RUNALL_JSON=파일({"커밋": "success|success@끝난 시각(ISO)|pending|failure|none"}) 이면 그 파일을 쓴다(네트워크 없음).
"""
import argparse, json, os, re, subprocess, sys, time, urllib.request
from datetime import datetime, timedelta, timezone

KST = timezone(timedelta(hours=9))
# 정기 배포 시각(KST) — 설정 한 곳(2026-12-21 대표 결정 422 · 2026-12-22 444 = 나: 14:00 · 23:30 그대로)
SLOTS = ("14:00", "23:30")
LATE_MIN = 60            # 이만큼 넘게 늦은 회차는 내보내지 않는다(근무 중 아무 때나 화면이 바뀌지 않게)
MAX_WAIT_MIN = 330       # 한 번에 기다리는 최대(GitHub 작업 하나의 한도 6시간보다 짧게)
TAG_RE = re.compile(r"^rel/\d{8}-\d{4}(-\d+)?$")
KINDS = {"init": "처음 꼬리표", "direct": "합치면 바로(정기 시작 전)", "scheduled": "정기", "urgent": "긴급", "rollback": "되돌림", "resume": "정기 다시 켬"}


def git(repo, *a, check=True):
    r = subprocess.run(["git", "-C", repo, *a], capture_output=True, text=True)
    if check and r.returncode != 0:
        raise SystemExit(f"git {' '.join(a)} 실패: {r.stderr.strip()}")
    return r.stdout.strip()


def tags(repo):
    """rel/ 꼬리표를 만든 순서(오래된 것 → 최근)로. 같은 초에 만든 것은 이름순."""
    out = git(repo, "for-each-ref", "refs/tags/rel/", "--sort=creatordate", "--sort=refname",
              "--format=%(refname:short)%09%(creatordate:unix)")
    rows = []
    for line in out.splitlines():
        name, _, ts = line.partition("\t")
        if TAG_RE.match(name):
            rows.append((int(ts or 0), name))
    rows.sort()
    return [n for _, n in rows]


def tag_info(repo, name):
    sha = git(repo, "rev-list", "-n", "1", name)
    body = git(repo, "for-each-ref", f"refs/tags/{name}", "--format=%(contents)")
    try:
        msg = json.loads(body)
    except Exception:
        msg = {}
    return sha, msg


def now_kst():
    v = os.environ.get("DEPLOY_NOW")
    return datetime.fromisoformat(v).astimezone(KST) if v else datetime.now(KST)


def slots(now):
    """(바로 앞 회차, 다음 회차)"""
    ts = sorted(datetime.combine((now + timedelta(days=d)).date(), datetime.strptime(x, "%H:%M").time(), KST)
                for d in (-1, 0, 1) for x in SLOTS)
    return max(t for t in ts if t <= now), min(t for t in ts if t > now)


def slot_done(repo, tl, slot):
    """이 회차의 정기 판이 이미 나갔는가(회차마다 한 번만)"""
    key = "rel/" + slot.strftime("%Y%m%d-%H%M")
    return next((t for t in tl if t[:17] >= key and tag_info(repo, t)[1].get("kind") == "scheduled"), None)


def runall_state(repo, sha, by=None):
    """by = 이 시각까지 끝난 성공만 success(그 뒤에 끝났으면 late)"""
    def late(at):
        return bool(by and at) and datetime.fromisoformat(at.replace("Z", "+00:00")) > by
    f = os.environ.get("DEPLOY_RUNALL_JSON")
    if f:
        st, _, at = json.load(open(f, encoding="utf-8")).get(sha, "none").partition("@")
        return "late" if st == "success" and late(at) else st
    tok, rep = os.environ.get("GITHUB_TOKEN"), os.environ.get("GITHUB_REPOSITORY")
    if not tok or not rep:
        raise SystemExit("run-all 결과를 읽을 수 없음: GITHUB_TOKEN · GITHUB_REPOSITORY 없음")
    api = os.environ.get("GITHUB_API_URL", "https://api.github.com")
    req = urllib.request.Request(f"{api}/repos/{rep}/commits/{sha}/check-runs?check_name=run-all&per_page=50",
                                 headers={"Authorization": f"Bearer {tok}", "Accept": "application/vnd.github+json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        runs = json.load(r).get("check_runs", [])
    if not runs:
        return "none"
    last = max(runs, key=lambda x: x.get("id", 0))   # 다시 돌린 것이 있으면 가장 최근 것
    if last.get("status") != "completed":
        return "pending"
    if last.get("conclusion") != "success":
        return "failure"
    return "late" if late(last.get("completed_at")) else "success"


def pick(repo, head, live_sha, wait_min, log, by=None):
    """main 줄기를 거슬러 올라가며 run-all이 성공한 첫 커밋. 운영 판 커밋에 닿으면 거기서 멈춤(옛 판을 후보로 잡지 않음)."""
    shas = git(repo, "rev-list", "--first-parent", "-n", "60", head).split()
    deadline = time.time() + wait_min * 60
    sleep = float(os.environ.get("DEPLOY_WAIT_SEC", "60"))
    for i, sha in enumerate(shas):
        if live_sha and sha == live_sha:
            log(f"운영 판 커밋 {sha[:7]}에 닿음 — 그 뒤로 run-all 통과한 커밋 없음")
            return live_sha
        st = runall_state(repo, sha, by)
        while st == "pending" and i == 0 and time.time() < deadline:
            log(f"{sha[:7]} run-all 도는 중 — {int(sleep)}초 뒤 다시 봄")
            time.sleep(sleep)
            st = runall_state(repo, sha, by)
        log(f"{sha[:7]} run-all: {st}")
        if st == "success":
            return sha
    return None


def merges(repo, a, b):
    """a..b 사이 main 줄기 합치기 커밋의 PR 번호 · 제목(최근 것 먼저)."""
    if not a or a == b:
        return []
    out = git(repo, "log", "--first-parent", "--merges", "--format=%s%x1f%b%x1e", f"{a}..{b}", check=False)
    prs = []
    for rec in out.split("\x1e"):
        rec = rec.strip("\n")
        if not rec:
            continue
        subj, _, body = rec.partition("\x1f")
        m = re.match(r"Merge pull request #(\d+)", subj)
        if not m:
            continue
        title = next((l.strip() for l in body.splitlines() if l.strip()), "")
        prs.append({"n": int(m.group(1)), "t": title[:120]})
    return prs


def rel_count(repo, sha):
    """화면 버전 번호(결정 103 · 104) — 셈은 tools/deploy/rel.sh 한 곳(시작 번호 BASE 포함)."""
    n = git(repo, "rev-list", "--count", "--merges", "--first-parent", sha)
    r = subprocess.run(["bash", os.path.join(os.path.dirname(os.path.abspath(__file__)), "rel.sh"), n], capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit("화면 버전 번호 계산 실패: " + r.stderr.strip())
    return r.stdout.strip()


def new_name(existing, now):
    base = "rel/" + now.strftime("%Y%m%d-%H%M")
    name, k = base, 2
    while name in existing:
        name, k = f"{base}-{k}", k + 1
    return name


def cmd_plan(a):
    repo, log = a.repo, (lambda s: print("  · " + s, file=sys.stderr))
    head = git(repo, "rev-parse", a.head or "HEAD")
    tl = tags(repo)
    live_tag = tl[-1] if tl else None
    live_sha, live_msg = tag_info(repo, live_tag) if live_tag else (None, {})
    now = now_kst()
    plan = {"mode": a.mode, "head": head, "live_tag": live_tag, "live_sha": live_sha, "live_kind": live_msg.get("kind"),
            "action": "deploy", "new_tag": None, "target": live_sha, "kind": None, "skip": None, "reason": a.reason or ""}

    def make(kind, target, prev_sha, prs=None):
        plan.update(new_tag=new_name(set(tl), now), target=target, kind=kind)
        plan["msg"] = {"tag": plan["new_tag"], "kind": kind, "kindKo": KINDS[kind], "sha": target,
                       "v": now.strftime("%Y%m%d-%H%M") + "-" + target[:7], "rel": rel_count(repo, target),
                       "at": now.strftime("%Y-%m-%d %H:%M KST"), "prev": live_tag, "prevSha": prev_sha,
                       "prs": merges(repo, prev_sha, target) if prs is None else prs, "reason": a.reason or ""}

    def skip(why):
        plan.update(action="skip", skip=why)

    if a.mode in ("push", "schedule", "urgent") and not live_tag:
        # 처음: 이 판(main 최신)이 지금 운영에 나가는 것과 같다(결정 422 전 방식 그대로) — 그 판에 처음 꼬리표
        make("init", head, None, prs=[])
        log("rel/ 꼬리표가 없음 — main 최신에 처음 꼬리표")
        return plan
    # 2026-12-22 대표 지시 "다음주 월요일 부터 진행": 정기 배포 시작 시각(DEPLOY_SCHEDULE_FROM, deploy.yml env 한 곳) 전에는
    #   main에 합칠 때(push) 바로 운영 배포(예전 방식) · 정기 실행은 건너뜀. 그 시각이 지나면 저절로 정기 배포만.
    start = os.environ.get("DEPLOY_SCHEDULE_FROM", "")
    before = bool(start) and now < datetime.fromisoformat(start)
    plan["scheduleFrom"] = start
    if a.mode == "push":
        if before and a.event == "push" and head != live_sha:
            if live_msg.get("kind") == "rollback":
                log("되돌림 상태 — 합쳐도 바로 내보내지 않음(긴급 배포 · 정기 다시 켜기로 풂)")
                return plan
            make("direct", head, live_sha)
            log(f"정기 배포 시작({start}) 전 — 합친 판을 바로 운영 판으로")
        return plan                                   # 운영 판 그대로 다시 묶고 /next/만 새로
    if a.mode == "schedule" and before:
        skip(f"정기 배포는 {start}부터 — 그 전에는 합치면 바로 배포")
        return plan
    if a.mode == "schedule":
        if live_msg.get("kind") == "rollback":
            skip("되돌림 상태 — 고침이 합쳐진 뒤 Ops가 [정기 다시 켜기] 또는 [긴급 배포]로 풀 때까지 정기 배포 멈춤")
            return plan
        slot, _ = slots(now)
        plan["slot"] = slot.strftime("%Y-%m-%d %H:%M")
        gone = (now - slot).total_seconds() / 60
        if gone > LATE_MIN:
            skip(f"정기 시각이 아님 — {plan['slot']} 회차에서 {int(gone)}분 지남({LATE_MIN}분까지만 내보냄). 다음 회차에 나감, 급하면 [긴급 배포]")
            return plan
        done = slot_done(repo, tl, slot)
        if done:
            skip(f"{plan['slot']} 회차는 이미 나감({done})")
            return plan
    if a.mode in ("schedule", "urgent"):
        # 정기 = 회차 시각까지 run-all이 끝난 커밋만(그 뒤에 끝난 것은 다음 회차 — 언제 실행돼도 같은 판이 나가게)
        cand = pick(repo, head, live_sha, 0 if a.mode == "schedule" else a.wait_min, log, slot if a.mode == "schedule" else None)
        if not cand:
            (skip if a.mode == "schedule" else fail)("run-all을 통과한 커밋이 없음")
            return plan
        if cand == live_sha:
            skip("바뀐 것 없음 — run-all 통과한 새 커밋이 운영 판과 같음")
            return plan
        make("scheduled" if a.mode == "schedule" else "urgent", cand, live_sha)
        return plan
    if a.mode == "rollback":
        if a.ref:
            if a.ref not in tl:
                fail(f"없는 판: {a.ref} (rel/… 꼬리표 이름)")
            target = tag_info(repo, a.ref)[0]
        else:
            # 바로 앞 판 = 지금 운영 커밋을 처음 내보낸 꼬리표(되돌림 · 다시 켬 제외)보다 앞의, 커밋이 다른 가장 최근 꼬리표.
            #   되돌린 뒤 한 번 더 되돌려도 되돌리기 전의 나쁜 판으로 가지 않고 더 앞 판으로 간다
            info = [(t,) + tag_info(repo, t) for t in tl]
            intro = next((i for i in range(len(info) - 1, -1, -1)
                          if info[i][1] == live_sha and info[i][2].get("kind") not in ("rollback", "resume")), len(info) - 1)
            target = next((sh for t, sh, m in reversed(info[:intro]) if sh != live_sha), None)
            if not target:
                fail("되돌릴 앞 판이 없음")
        if target == live_sha:
            fail("고른 판이 지금 운영 판과 같음")
        make("rollback", target, live_sha, prs=[])
        plan["msg"]["rollbackFrom"] = live_tag
        return plan
    if a.mode == "resume":
        if live_msg.get("kind") != "rollback":
            skip("되돌림 상태가 아님 — 정기 배포가 이미 켜져 있음")
            return plan
        make("resume", live_sha, live_sha, prs=[])
        return plan
    fail(f"모르는 mode: {a.mode}")


def cmd_slot(a):
    """정기 배포 시계(deploy-clock.yml): 지금 부를지 · 다음 회차까지 기다릴지 · 놓친 회차가 있는지"""
    repo, now = a.repo, now_kst()
    prev, nxt = slots(now)
    out = {"go": 0, "wait": 0, "at": "", "missed": 0, "why": ""}
    start = os.environ.get("DEPLOY_SCHEDULE_FROM", "")
    began = not start or prev >= datetime.fromisoformat(start)
    tl = tags(repo)
    gone, left = (now - prev).total_seconds() / 60, (nxt - now).total_seconds()
    done = slot_done(repo, tl, prev)
    live_sha, live_msg = tag_info(repo, tl[-1]) if tl else (None, {})
    due = None
    if began and live_sha and not done and live_msg.get("kind") != "rollback":
        head = git(repo, "rev-parse", a.head or "HEAD")
        c = pick(repo, head, live_sha, 0, lambda s: print("  · " + s, file=sys.stderr), prev)
        due = c if c and c != live_sha else None
    if due and gone <= LATE_MIN:
        out.update(go=1, at=prev.strftime("%m-%d %H:%M"), why=f"{int(gone)}분 늦음 — 바로 부름")
    else:
        if due:
            out["missed"] = 1
            out["why"] = f"{prev:%m-%d %H:%M} 정기 배포가 나가지 않음({due[:7]} 대기) — 지금은 내보내지 않음. 다음 회차 {nxt:%m-%d %H:%M}, 급하면 deploy → [긴급 배포]"
        if left <= MAX_WAIT_MIN * 60:
            out.update(go=1, wait=int(left) + 1, at=nxt.strftime("%m-%d %H:%M"))
            out["why"] = (out["why"] + " · " if out["why"] else "") + f"{nxt:%H:%M}까지 {int(left // 60)}분 기다림"
        elif not out["why"]:
            out["why"] = f"다음 회차 {nxt:%m-%d %H:%M}까지 {int(left // 60)}분 — 너무 이름, 다음 예약이 맡음"
    out["until"] = int(now.timestamp()) + out["wait"]
    for k, v in out.items():
        print(f"{k}={v}")


def fail(why):
    print("::error title=배포 계획::" + why, file=sys.stderr)
    raise SystemExit(1)


def cmd_finalize(a):
    plan = json.load(open(a.plan, encoding="utf-8"))
    msg = plan["msg"]
    msg["flow"] = a.flow
    json.dump(msg, open(a.out_msg, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def cmd_preview(a):
    tl = tags(a.repo)
    live_sha = tag_info(a.repo, tl[-1])[0] if tl else None
    j = {"preview": True, "sha": a.head, "v": a.v, "rel": a.rel, "live": tl[-1] if tl else None,
         "prs": merges(a.repo, live_sha, a.head) if live_sha else []}
    json.dump(j, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


def cmd_outputs(a):
    p = json.load(open(a.plan, encoding="utf-8"))
    for k in ("mode", "action", "new_tag", "kind", "target", "skip"):
        v = str(p.get(k) or "").replace("\n", " ")
        print(f"{k}={v}")


def cmd_live(a):
    tl = tags(a.repo)
    if not tl:
        fail("rel/ 꼬리표가 없음")
    print(tl[-1])


def cmd_summary(a):
    L = json.load(open(a.live, encoding="utf-8"))
    N = json.load(open(a.next, encoding="utf-8"))
    out = [f"### 운영 판(/) {L.get('tag')} · v{L.get('rel')} · {L.get('kindKo', '')}",
           f"- 커밋 {str(L.get('sha', ''))[:7]} · {L.get('at', '')} · 흐름 시험: {L.get('flow', '')}"]
    if L.get("reason"):
        out.append(f"- 사유: {L['reason']}")
    if L.get("rollbackFrom"):
        out.append(f"- 되돌림: {L['rollbackFrom']} → {L.get('tag')}")
    for x in L.get("prs", [])[:20]:
        out.append(f"- #{x['n']} {x['t']}")
    out.append(f"### 미리 보기(/next/) v{N.get('rel')} · 다음 배포에 들어갈 PR {len(N.get('prs', []))}개")
    for x in N.get("prs", [])[:20]:
        out.append(f"- #{x['n']} {x['t']}")
    print("\n".join(out))


def main():
    p = argparse.ArgumentParser()
    s = p.add_subparsers(dest="cmd", required=True)
    pl = s.add_parser("plan")
    pl.add_argument("--mode", required=True)
    pl.add_argument("--ref", default="")
    pl.add_argument("--reason", default="")
    pl.add_argument("--repo", default=".")
    pl.add_argument("--head", default="")
    pl.add_argument("--event", default="")
    pl.add_argument("--wait-min", type=float, default=30)
    fz = s.add_parser("finalize")
    fz.add_argument("--plan", required=True)
    fz.add_argument("--flow", required=True)
    fz.add_argument("--out-msg", required=True)
    pv = s.add_parser("preview")
    pv.add_argument("--repo", default=".")
    pv.add_argument("--head", required=True)
    pv.add_argument("--v", required=True)
    pv.add_argument("--rel", required=True)
    pv.add_argument("--out", required=True)
    op = s.add_parser("outputs")
    op.add_argument("--plan", required=True)
    sl = s.add_parser("slot")
    sl.add_argument("--repo", default=".")
    sl.add_argument("--head", default="")
    lv = s.add_parser("live")
    lv.add_argument("--repo", default=".")
    sm = s.add_parser("summary")
    sm.add_argument("--live", required=True)
    sm.add_argument("--next", required=True)
    a = p.parse_args()
    if a.cmd == "plan":
        print(json.dumps(cmd_plan(a), ensure_ascii=False, indent=1))
    elif a.cmd == "finalize":
        cmd_finalize(a)
    elif a.cmd == "preview":
        cmd_preview(a)
    else:
        {"outputs": cmd_outputs, "live": cmd_live, "slot": cmd_slot, "summary": cmd_summary}[a.cmd](a)


if __name__ == "__main__":
    main()
