/* 업무 공통 엔진: 등록, 상태 이동, 댓글, 수정, 이력.
   모든 부서의 업무(이슈·요청·청소·점검·수리)가 이 한 엔진을 지난다. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const S = () => OPS.Store;
  const C = () => OPS.COL;

  // 입력 가림 규칙(서초 인수인계 정리에서 가져옴): 카드번호, 객실·도어락 비밀번호
  const CARD_RE = /(?:\d[ -]?){12,18}\d/g;
  const PW_RE = /(비밀번호|비번|도어락|패스워드|password|pw)(\s*[:：=]?\s*)([0-9*#]{3,})/gi;
  // 서초 톡방 표기: "1512호:37216", 출입 코드 "41769*", "door code 12867"
  const ROOMPW_RE = /(\d{3,4}\s*호\s*[:：]\s*)(\d{4,6})(?!\d)/g;
  const STAR_RE = /(?<!\d)\d{4,6}\*/g;
  const CODE_RE = /((?:door|room)\s*code|출입\s*코드|도어\s*코드)(\s*[:：=]?\s*)([0-9*#]{3,})/gi;
  OPS.mask = t => String(t == null ? "" : t)
    .replace(CARD_RE, "[카드번호 가림]")
    .replace(ROOMPW_RE, (m, a) => a + "[가림]")
    .replace(STAR_RE, "[가림]")
    .replace(CODE_RE, (m, a, b) => a + b + "[가림]")
    .replace(PW_RE, (m, a, b) => a + b + "[가림]");

  const clean = (s, max) => OPS.mask(String(s == null ? "" : s).trim()).slice(0, max);
  const pad = n => String(n).padStart(2, "0");
  OPS.ymd = ms => { const d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };

  const FIELD_LABEL = { title: "제목", detail: "내용", room: "객실", toDept: "담당 부서", priority: "우선순위", category: "분류", dueAt: "기한" };

  async function logEvent(taskId, actor, action, extra) {
    const e = Object.assign({
      taskId, propertyId: OPS.CTX.propertyId, at: Date.now(), by: actor.name || "(이름 없음)", uid: actor.uid || "", role: actor.role,
      action, from: "", to: "", field: "", note: ""
    }, extra || {});
    await S().add(C().events, e);
    return e;
  }

  function actionLabel(from, to) {
    if (to === "진행 중") return from === "보류" ? "재개" : from === "완료 대기" ? "반려" : from === "완료" ? "다시 열기" : "시작";
    if (to === "완료 대기") return "완료 보고";
    if (to === "완료") return from === "완료 대기" ? "완료 확인" : "완료";
    if (to === "보류") return "보류";
    if (to === "취소") return "취소";
    if (to === "배정") return "배정";
    if (to === "접수") return "접수로 되돌리기";
    return to;
  }

  // 다른 부서가 요청한 업무는 끝내면 요청 부서의 확인을 기다린다(지침서 사례 1·3의 "프론트 최종 확인").
  const finishTarget = t => (t.fromDept && t.fromDept !== t.toDept ? "완료 대기" : "완료");

  // 역할별 허용: 처리 동작은 담당 부서, 확인·취소는 요청 부서, 관리자는 모두.
  function allowed(t, to, role) {
    if (!(OPS.FLOW[t.status] || []).includes(to)) return false;
    if (OPS.isMgr(role)) return true;                       // 관리자(SYSTEM OWNER)는 모든 업무
    if (OPS.headOf && OPS.headOf(role) && (t.toDept === role || t.fromDept === role)) return true;   // [web] 부서장: 자기 부서 업무 전부
    const doer = role === t.toDept, asker = role === t.fromDept;
    if (t.status === "완료 대기") return asker;            // 완료 확인, 반려
    if (t.status === "완료") return asker;                  // 다시 열기
    if (to === "취소") return asker;
    if (to === "접수" || to === "배정") return doer;
    return doer;                                            // 시작, 완료, 보류, 재개
  }

  // [web] 2026-12-07 프론트 처리 완료(DB 규칙 0032 — 화면 쪽): 하우스맨 · 시설이 없는 시간에 프론트가 직접 해결한 다른 부서 업무를 그 자리에서 끝낸다(ERR-087~089).
  //   서버(0032)는 프론트(FO)가 다른 부서 업무를 "진행 중 · 완료 대기 · 완료"로 옮기는 것을 받는다. 접수 → 완료는 바로 못 가서 두 번 저장한다(시작 → 끝).
  //   끝 상태: 프론트가 요청한 업무 = 완료(요청한 쪽이 직접 끝냈으므로 확인 단계 없음) / 다른 부서가 요청한 업무 = 완료 대기(요청 부서가 확인 — 기존 흐름 그대로)
  //   보통 단추(actions)에는 넣지 않는다 — 보낸 업무 줄마다 [시작]이 뜨면 프론트가 남의 일을 잘못 시작한다. 화면은 [프론트가 처리 완료] 단추 하나만 쓴다.
  //   "프론트 처리" 표시는 새 칸 없이 이력에서 읽는다: 받은 부서 ≠ 프론트인데 진행 중 → 완료(완료 대기)로 옮긴 줄의 role = FO(서버가 로그인 계정으로 채움 — 화면이 지어낼 수 없음)
  const FO_FROM = ["접수", "배정", "보류", "진행 중"], FO_NOTE = "프론트 처리";
  const foCan = (t, role) => role === "FO" && !!t && !!t.toDept && t.toDept !== "FO" && FO_FROM.includes(t.status);
  const foEnd = t => (t.fromDept === "FO" ? "완료" : "완료 대기");

  // [web] 2026-12-07 시설 작업대 보강: 보류 이유 · 예정일은 업무 문서가 아니라 업무 이력(추가만 되는 기록)에 남긴다 — DB 변경 없음.
  //   업무 문서는 서버 규칙(0018 · 0032)이 상태 칸만 바꾸게 막고 있다. 화면(app.js)이 이력에서 "업무별 지금 보류 정보"를 읽어 holdInfo로 넣어 준다.
  //   기한 초과 계산은 이 파일의 isOverdue 한 곳: 보류가 아니면 기한(dueAt), 보류면 예정일(eta)이 지났는지.
  //   0029(서버 규칙 보안 묶음) 때 업무 문서의 eta 칸으로 옮기는 것이 후보 — 그때는 holdOf만 바꾸면 된다(docs/현장직원-단순화면-설계.md 5-4).
  let holdInfo = null;
  const ETA_RE = /^\d{4}-\d{2}-\d{2}$/;
  const holdExtra = x => { const o = {}; if (x && ETA_RE.test(x.eta || "")) o.eta = x.eta; else if (x && x.eta === "") o.eta = ""; if (x && /^[a-z]{1,12}$/.test(x.hold || "")) o.hold = x.hold; return o; };
  OPS.Core = {
    finishTarget,
    actionLabel,
    canMove: (t, to, role) => allowed(t, to, role),

    // 화면에 보여 줄 버튼: 첫 번째가 주 동작
    actions(t, role) {
      const out = [];
      const push = to => { if (allowed(t, to, role) && !out.some(a => a.to === to)) out.push({ to, label: actionLabel(t.status, to) }); };
      if (t.status === "접수" || t.status === "배정") { push("진행 중"); push("보류"); push("취소"); }
      else if (t.status === "진행 중") { push(finishTarget(t)); push("보류"); }
      else if (t.status === "완료 대기") { push("완료"); push("진행 중"); }
      else if (t.status === "보류") { push("진행 중"); push("취소"); }
      else if (t.status === "완료") { push("진행 중"); }
      return out;
    },

    async createTask(input, actor) {
      const title = clean(input.title, 120);
      if (!title) throw new Error("제목을 적어 주세요.");
      const kind = OPS.KINDS.some(k => k.id === input.kind) ? input.kind : "issue";
      const toDept = OPS.DEPTS.some(d => d.id === input.toDept) ? input.toDept : OPS.defaultTo(kind);
      const priority = OPS.PRIORITY.includes(input.priority) ? input.priority : "일반";
      const now = Date.now();
      const t = {
        propertyId: OPS.CTX.propertyId,
        kind, title,
        detail: clean(input.detail, 2000),
        room: clean(input.room, 20),
        building: /^[a-z][a-z0-9]{0,11}$/.test(input.building || "") ? input.building : "",
        roomId: /^[a-z][a-z0-9]{0,11}-\d{1,5}$/.test(input.roomId || "") ? input.roomId : "",
        // [web] 2026-12-03 룸체인지: 새 객실(있을 때만 저장. 다른 업무에는 칸이 생기지 않음)
        ...(/^[a-z][a-z0-9]{0,11}-\d{1,5}$/.test(input.toRoomId || "") ? { toRoomId: input.toRoomId, toRoom: clean(input.toRoom, 20), toBuilding: /^[a-z][a-z0-9]{0,11}$/.test(input.toBuilding || "") ? input.toBuilding : "" } : {}),
        category: OPS.CATEGORIES.includes(input.category) ? input.category : "",
        fromDept: actor.role, toDept,
        assignee: "", status: "접수", priority,
        dueAt: Number(input.dueAt) || null,
        createdAt: now, updatedAt: now, startedAt: null, doneAt: null,
        createdBy: actor.name || "(이름 없음)", createdUid: actor.uid || "", createdRole: actor.role,
        part: actor.part || "", date: OPS.ymd(now),
        carryCount: 0, parentId: input.parentId || "",
        ack: input.unread ? {} : { [actor.role]: now }   // [web] 2026-12-06 unread: 같은 부서 안에서 보낸 알림(도움 필요 등)은 만든 사람이 읽음으로 치지 않는다 → 부서장 화면에 확인 필요로 뜬다
      };
      // [web] onceId: 정해진 id로 한 번만(동시에 여러 명이 같은 자동 업무를 만들 때). 이미 있으면 새로 만들지 않는다
      let id;
      if (input.onceId && S().addOnce) { id = String(input.onceId).slice(0, 80); if (!(await S().addOnce(C().tasks, id, t))) return Object.assign({ id, dup: true }, t); }
      else id = await S().add(C().tasks, t);
      await logEvent(id, actor, "등록", { to: t.status, note: OPS.deptName(t.fromDept) + " → " + OPS.deptName(t.toDept) });
      return Object.assign({ id }, t);
    },

    async move(t, to, actor, note, extra) {   // extra = { hold: 이유 코드, eta: "YYYY-MM-DD" } — 보류할 때만(이력 줄에 함께 남는다) · { fo: true } = 프론트 처리(foFinish만 씀)
      const fo = !!(extra && extra.fo) && foCan(t, actor.role) && (OPS.FLOW[t.status] || []).includes(to) && (to === "진행 중" || to === foEnd(t));
      if (!fo && !allowed(t, to, actor.role)) throw new Error(OPS.deptName(actor.role) + " 역할에서는 '" + actionLabel(t.status, to) + "'을(를) 할 수 없습니다.");
      const now = Date.now();
      const patch = { status: to, updatedAt: now };
      if (to === "진행 중" && !t.startedAt) patch.startedAt = now;
      // 완료 보고·반려·다시 열기처럼 상대 부서가 알아야 하는 변경만 확인을 초기화한다(잦은 깜빡임 방지)
      const resetAck = to === "완료 대기" || t.status === "완료 대기" || t.status === "완료";
      patch.ack = resetAck ? { [actor.role]: now } : Object.assign({}, t.ack || {}, { [actor.role]: now });
      if (to === "완료") patch.doneAt = now;
      if (t.status === "완료" && to !== "완료") patch.doneAt = null;
      // [web] 0012: 내가 본 상태가 서버에서도 그대로일 때만 바꾼다(동시에 누르면 먼저 저장된 한 사람만). 서버에 함수가 없으면 예전처럼
      let ok = null;
      if (S().mergeIf) { try { ok = await S().mergeIf(C().tasks, t.id, patch, { status: t.status }); } catch (e) { if (!/PGRST202|ops_merge_if|Could not find the function/i.test(String(e && (e.code || "") + " " + (e.message || "")))) throw e; } }
      if (ok === false) { const err = new Error("다른 사람이 먼저 이 업무 상태를 바꿨습니다. 바뀐 상태를 확인하고 다시 눌러 주십시오."); err.conflict = true; throw err; }
      if (ok === null) await S().update(C().tasks, t.id, patch);
      await logEvent(t.id, actor, actionLabel(t.status, to), Object.assign({ from: t.status, to, note: clean(note, 500) }, to === "보류" ? holdExtra(extra) : {}));
      return Object.assign({}, t, patch);
    },

    // [web] 프론트 처리 완료: 아직 시작 전이면 시작부터 저장하고 끝 상태로 옮긴다. 첫 저장만 되고 끊기면 같은 단추를 다시 눌러 나머지만 저장한다(이력 중복 없음)
    foCan, foEnd,
    async foFinish(t, actor) {
      if (!foCan(t, actor.role)) throw new Error("프론트가 처리 완료로 바꿀 수 없는 업무입니다. 화면을 새로 확인해 주십시오.");
      let cur = t;
      if (cur.status !== "진행 중") cur = await this.move(cur, "진행 중", actor, FO_NOTE, { fo: true });
      return this.move(cur, foEnd(t), actor, FO_NOTE, { fo: true });
    },
    // 프론트가 대신 끝낸 업무인가(받은 부서 화면의 "프론트 처리" 표시). 끝낸 이력 줄을 돌려준다(없으면 null)
    foDone(t, events) {
      if (!t || !t.toDept || t.toDept === "FO" || (t.status !== "완료" && t.status !== "완료 대기")) return null;
      let last = null;
      (events || []).forEach(e => { if (e.taskId === t.id && e.from === "진행 중" && (e.to === "완료" || e.to === "완료 대기") && (!last || e.at > last.at)) last = e; });
      return last && last.role === "FO" ? last : null;
    },

    // 부서별 확인: 깜빡임은 "우리 부서가 아직 확인 안 함"을 뜻한다
    needsAck(t, role) {
      if (!OPS.OPEN.has(t.status)) return false;
      if (t.ack && t.ack[role]) return false;
      if (OPS.isMgr(role) || role === "FO") return true;           // 프론트는 응대 창구라 모든 열린 업무를 확인
      return t.toDept === role || (t.fromDept === role && t.status === "완료 대기");
    },
    // [web] 읽음 표시: 지금 읽어야 할 부서 = 받은 부서(완료 보고면 요청 부서). 그 부서 누구든 열거나 확인·처리하면 읽음.
    // events를 주면 읽은 사람 이름도 찾는다(읽은 시각과 가장 가까운 그 부서 기록).
    readState(t, events) {
      if (!OPS.OPEN.has(t.status)) return null;
      const dept = t.status === "완료 대기" ? t.fromDept : t.toDept;
      if (!dept || t.fromDept === t.toDept) return null;
      const at = (t.ack && t.ack[dept]) || 0;
      if (!at) return { dept, at: 0 };
      let who = null;
      (events || []).forEach(e => { if (e.taskId === t.id && e.role === dept && Math.abs(e.at - at) < 60000 && (!who || Math.abs(e.at - at) < Math.abs(who.at - at))) who = e; });
      return { dept, at, by: who ? who.by : "", uid: who ? who.uid : "" };
    },
    async ack(t, actor) {
      if (t.ack && t.ack[actor.role]) return t;
      const ack = Object.assign({}, t.ack || {}, { [actor.role]: Date.now() });
      await S().update(C().tasks, t.id, { ack });
      await logEvent(t.id, actor, "확인", {});
      return Object.assign({}, t, { ack });
    },

    async comment(t, text, actor) {
      const note = clean(text, 1000);
      if (!note) throw new Error("내용을 적어 주세요.");
      await S().update(C().tasks, t.id, { updatedAt: Date.now() });
      return logEvent(t.id, actor, "댓글", { note });
    },

    // 항목별 전·후 값을 이력에 남긴다(서초·속초 변경 이력 구조).
    async edit(t, patch, actor) {
      const changes = [];
      const next = {};
      Object.keys(FIELD_LABEL).forEach(k => {
        if (!(k in patch)) return;
        let v = patch[k];
        if (k === "title") v = clean(v, 120);
        else if (k === "detail") v = clean(v, 2000);
        else if (k === "room") v = clean(v, 20);
        if (String(t[k] == null ? "" : t[k]) !== String(v == null ? "" : v)) { next[k] = v; changes.push(k); }
      });
      if (!changes.length) return t;
      next.updatedAt = Date.now();
      await S().update(C().tasks, t.id, next);
      for (const k of changes) {
        await logEvent(t.id, actor, "수정", { field: FIELD_LABEL[k], from: String(t[k] == null ? "" : t[k]).slice(0, 80), to: String(next[k] == null ? "" : next[k]).slice(0, 80) });
      }
      return Object.assign({}, t, next);
    },

    isOpen: t => OPS.OPEN.has(t.status),
    // 기한 초과: 보류가 아니면 기한(dueAt)이 지남, 보류면 예정일(eta, 그날까지는 괜찮음)이 지남. 예정일 없는 보류는 세지 않는다(전과 같음)
    isOverdue: (t, now = Date.now()) => { if (!OPS.OPEN.has(t.status)) return false; if (t.status !== "보류") return !!t.dueAt && now > t.dueAt; const h = OPS.Core.holdOf(t); return !!(h && h.eta && OPS.ymd(now) > h.eta); },
    setHoldInfo(fn) { holdInfo = typeof fn === "function" ? fn : null; },
    holdOf: t => (t && t.status === "보류" && holdInfo ? holdInfo(t.id) : null) || null,   // { hold, eta, note, at, by } | null
    // 보류 중에 예정일만 바꾸기: 상태는 그대로, 이력 한 줄(누가 언제 바꿨는지 남는다)
    // [web] 2026-12-07 고장 신고 사진(0038): 사진 파일은 저장 칸(Storage)에, 업무에는 이력 한 줄만(업무 문서에 새 칸 없음)
    photoNote: (taskId, actor) => logEvent(taskId, actor, "사진 첨부", { note: "사진 1장" }),
    // [web] 2026-12-09 완료 사진(대표 결정 106 · DB 규칙 0049): 완료할 때 붙인 사진 1장. n = 그 업무의 몇 번째 완료 사진인지(1~3)
    donePhotoNote: (taskId, actor, n) => logEvent(taskId, actor, "완료 사진", { note: "사진 1장", to: String(n || 1) }),
    // 사진을 지운 것도 이력 한 줄(2026-12-08 대표 지시 "모든걸 반영하고 기록" — taskEvents는 0039 감사 기록 대상).
    //   key = 그 파일을 가리키는 값(올린 시각). 같은 파일은 한 줄만 남는다(정해진 id — 여러 기기가 함께 지워도 겹치지 않음). 이미 있으면 false
    //   which = "완료 사진 n"이면 그 완료 사진을 지운 것(비우면 고장 신고 사진)
    async photoDelNote(taskId, actor, why, key, which) {
      const e = { taskId, propertyId: OPS.CTX.propertyId, at: Date.now(), by: actor.name || "(이름 없음)", uid: actor.uid || "", role: actor.role, action: "사진 삭제", from: "", to: which || "", field: "", note: why || "" };
      const st = S(); if (!st.addOnce) { await st.add(C().events, e); return true; }
      return st.addOnce(C().events, "phdel_" + taskId + "_" + String(key || 0), e);
    },
    // [web] 2026-12-08 조치 판단(설계 5-5 · 대표 결정 78 = 가): 시설이 "오늘 조치 가능"을 고르거나 취소한다. 업무 문서는 그대로 두고 이력(추가만 되는 기록)에 한 줄 — 누가 · 언제는 이력이 남긴다.
    async setPlan(t, actor, plan) {
      if (!t || t.toDept !== "FM" || (t.status !== "접수" && t.status !== "배정" && t.status !== "진행 중")) throw new Error("지금은 조치 판단을 바꿀 수 없는 업무입니다.");
      if (actor.role !== "FM" && actor.role !== "MG") throw new Error(OPS.deptName(actor.role) + " 역할에서는 조치 판단을 바꿀 수 없습니다.");
      const p = plan === "today" ? "today" : "";
      return logEvent(t.id, actor, "조치 판단", { from: t.status, to: t.status, plan: p, note: p ? "오늘 조치 가능" : "오늘 조치 가능 취소" });
    },
    async setEta(t, actor, eta, hold) {
      if (t.status !== "보류") throw new Error("보류 중인 업무만 예정일을 바꿀 수 있습니다.");
      const x = holdExtra({ eta: eta || "", hold: hold || "" });
      return logEvent(t.id, actor, "예정일", Object.assign({ from: "보류", to: "보류", note: x.eta ? "예정일 " + x.eta.slice(5).replace("-", "/") : "예정일 모름" }, x));
    },

    // 긴급 먼저, 같은 우선순위는 오래된 것 먼저
    sort: list => list.slice().sort((a, b) =>
      (OPS.PRIORITY_RANK[a.priority] - OPS.PRIORITY_RANK[b.priority]) || (a.createdAt - b.createdAt))
  };
})(typeof window !== "undefined" ? window : globalThis);
