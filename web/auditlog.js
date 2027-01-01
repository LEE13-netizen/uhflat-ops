/* [web] 2026-12-08 「감사 로그」 — 업무 감사 기록 보기 · 찾기 · 내려받기 · 되돌리기(DB 규칙 0039, 설계 docs/업무감사기록-0039-설계.md 5 · 6장)
   - 보는 사람(2026-12-09 대표 변경 · DB 규칙 0052, 0048을 바꿈): OWNER · 프론트 부서장 = 이 지점 전체, 키핑 · 시설 · 관리 부서장 = 자기 부서 기록.
     책임 매니저는 뺐다(책임 매니저이면서 부서장이면 부서장 범위). 본인이 누른 것은 「내 최근 기록」(0047)에서 그대로 되돌린다.
     되돌리기 권한(결정 35)은 그대로 — 프론트 부서장도 다른 부서 사람 줄은 [되돌리기]가 없다. 서버 함수 audit_list가 다시 막는다(일반 직원 · 공용 계정 거절)
   - 서버에 audit_list가 없으면(0039 운영 적용 전) 메뉴 단추를 만들지 않는다(빈 단추 금지)
   - [되돌리기](결정 35 = 가): 누른 본인 · 그 줄을 누른 사람 부서의 부서장 · OWNER에게만 보인다. 미리 보기(방법 · 함께 저장한 기록 수) → 확인 → 되돌림.
     서버(audit_undo, 누른 사람 권한)가 권한 · 충돌("그 뒤에 ○○님이 바꿈")을 다시 판정하고, 못 하면 이유를 그대로 보여 준다
   - 줄 = 업무 문장(2026-12-09 대표 지적 "로그 기록이 현재 코드로 남아 업무 내용으로 남아야하는데"): "본관 1201호 청소 완료" + "칸 이름: 전 → 후"를 한국어로.
     칸 이름 · 내부 값 → 한국어 사전은 이 파일 한 곳(F · SUB · CODE). 사전에 없는 칸은 "기타 변경(칸 이름)"으로 보인다. 서버 기록 · DB 규칙은 그대로(화면에서만 바꿔 읽음)
   - CSV: 공통 함수 web/csv.js(개인 계정만 · 최대 1년). 메모는 감사 기록에 남은 "가린 글" 그대로, 손님 정보 칸은 원래 값이 없다
   - 계정 동작(로그인 · 직원 관리, audit_logs)은 지금처럼 「직원·권한 → 계정 기록」 탭(OWNER)
   - (2026-12-19 대표 결정 333 = 가 · 334, Ops 10기 전달 원문 "333 사람이 한일 334 감사기록도 나눠서 로그인기록 , 업무기록 나누자")
     · 두 칸: 「업무 기록」 · 「로그인 기록」. 「업무 기록」은 사람이 한 일(개인 · 공용 계정)만 기본으로 보이고,
       예약표 · 청소표 연동이 남기는 줄(actor_kind = system, 하루 약 450줄)은 [자동 연동도 보기]를 눌렀을 때만. CSV도 보이는 대로.
       서버 audit_list에는 사람 줄만 고르는 조건이 없어 화면이 500줄씩 최대 10번 읽어 사람 줄 100개를 모은다(DB 변경 없음)
     · 「로그인 기록」: 서버 읽기 함수(audit_logins)가 있으면 그 목록, 없으면 OWNER에게만 칸을 보이고 「직원·권한 → 계정 기록」로 보낸다(빈 칸 금지)
     · (DB 규칙 0086) audit_list에 p.human을 보내 서버가 사람 줄만 돌려준다 — 예전 서버(0086 전)는 이 값을 모르고 다 돌려주므로 아래 반복 읽기는 대비로 남긴다.
       audit_logins = 로그인 · PIN 틀림 · 잠김 · 로그아웃 · 잠금 해제 · PIN 변경 · 초기화. 보는 범위는 업무 기록과 같다(결정 139). IP · 아이디는 오지 않는다
   - (2026-12-27 대표 결정 557 = 가 · 559 "그림대로") 「직원별」 칸: 직원을 고르면 그날 한 일이 시간순 업무 문장으로 · 맨 위 합계 · 근무 시작/끝. 「보관함」 아래 메뉴(js/app.js TABS audit)로 꺼내고,
     「내 계정」 단추도 같은 화면을 연다. 앱 화면 안에 그릴 수 없을 때만(단순 화면 등) 예전처럼 덮는 창. 보는 사람 · 서버 · DB는 그대로. 직원끼리 비교 · 순위는 두지 않는다
     세는 법 · 야간 묶음은 아래 「직원별」 묶음 한 곳(docs/감사로그-직원별-557-메모.md) */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const A = () => OPS.Auth || {};
  const sb = () => (OPS.SB && typeof OPS.SB.rpc === "function" ? OPS.SB : null);
  const DEPT = { FO: "프론트", HK: "키핑", FM: "시설", MG: "관리" };
  // 동작 종류(모음) — 서버 audit_col 등록과 같은 이름(supabase/migrations/0039_biz_audit.sql)
  const COLS = [["roomSvc", "청소 기록"], ["deliveries", "불출"], ["tasks", "업무"], ["taskEvents", "업무 이력"], ["handovers", "인수인계"], ["handoffs", "전달"],
    ["duty", "근무 시작 · 마감"], ["roomNotes", "객실 비고"], ["ooo", "판매 중지"], ["lostFound", "분실물"], ["stock", "재고"], ["linenCfg", "린넨 기준표"],
    ["roomDays", "객실 상태(예약표)"], ["manualStays", "직접 넣은 투숙"], ["property", "객실 · 지점 정보"], ["settings", "설정"], ["tpl", "고객 응대 템플릿"]];
  const METHOD = { R: "바뀐 칸을 전 값으로", P: "메모를 바로 전 글로", V: "저장 직전 판으로", C: "취소 기록을 남김(원래 기록은 그대로)" };
  const pad = x => String(x).padStart(2, "0");
  const kday = (d = new Date()) => { const t = new Date(d.getTime() + 9 * 3600e3); return t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate()); };
  const addDays = (s, n) => { const t = new Date(s + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const fmt = iso => { const t = new Date(new Date(iso).getTime() + 9 * 3600e3); return pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate()) + " " + pad(t.getUTCHours()) + ":" + pad(t.getUTCMinutes()); };
  const PERIODS = [["0", "오늘"], ["1", "어제"], ["7", "7일"], ["30", "30일"], ["x", "직접"]];
  // 전체 범위: 서버 답(st.all)이 먼저, 아직 없으면 화면 짐작(OWNER · 프론트 부서장 — 0052, 책임 매니저 제외)
  const allOf = me => typeof st.all === "boolean" ? st.all : !!(me.owner || (me.head && me.dept === "FO"));
  const st = { all: null, avail: null, open: false, rows: [], more: false, busy: false, msg: "", err: false, f: { per: "7", from: "", to: "", dept: "", col: "", room: "", q: "", uid: "" },
    tab: "staff", auto: false, people: null, sf: { d: "", per: "1", uid: "", k: "", open: 0, find: "", off: false, day: null, mine: null, busy: 0, seq: 0, err: "" }, loginAvail: null, lg: { rows: [], more: false, busy: false, msg: "", err: false, act: "", uid: "" } };
  // 334 「로그인 기록」 동작 이름(서버 audit_logins가 돌려주는 action)
  const LACT = { login: "로그인", login_fail: "PIN 틀림", login_locked: "잠김", logout: "로그아웃", unlock: "잠금 해제", pin_changed: "PIN 바꿈", pin_reset: "PIN 초기화(관리자)" };
  const human = r => r.actor_kind !== "system";   // 333: 사람이 한 일 = 개인 · 공용 계정 줄(연동 · 서버 자동 줄은 system)
  const shown = rows => st.auto ? rows : rows.filter(human);

  const who = r => r.actor_name || (r.actor_kind === "legacy" ? "공용 계정(" + (DEPT[r.actor_dept] || r.actor_dept || "") + ")" : r.actor_kind === "system" ? "시스템" : "알 수 없음");
  const at = (o, p) => p.split(".").reduce((x, k) => (x && typeof x === "object" ? x[k] : undefined), o);
  // ───────── 업무 문장(2026-12-09 대표 지적 "로그 기록이 현재 코드로 남아 업무 내용으로 남아야하는데") ─────────
  //   줄 머리 = 업무 문장("본관 1201호 청소 완료"), 그 아래 = "칸 이름: 전 → 후"를 한국어로.
  //   칸 이름 · 내부 값 → 한국어 이름은 아래 사전 한 곳(원칙 4). 새 칸이 생기면 여기에 한 줄 보탠다.
  //   사전에 없는 칸은 숨기지 않고 "기타 변경(칸 이름)"으로 보인다(기록이 사라져 보이면 안 된다)
  const RID = /^([a-z][a-z0-9]{0,11})-(\d{1,5})$/, BLD0 = { main: "본관", annex: "신관" };
  const blds = () => { try { const X = G.OPS_ROOMS, L = X && X.blds && X.blds(); if (L && L.length) return L; } catch (e) {} return Object.keys(BLD0).map(id => ({ id, name: BLD0[id] })); };
  function roomName(id) {
    if (!id) return "";
    try { const X = G.OPS_ROOMS, n = X && X.name && X.name(id); if (n) return n; } catch (e) {}
    const m = RID.exec(String(id)); if (!m) return String(id);
    return (BLD0[m[1]] ? BLD0[m[1]] + " " : "") + m[2] + "호";
  }
  // 시스템이 붙이는 칸(누가 · 언제는 줄 머리에 이미 있음) — 줄로 보이지 않는다
  const HIDE = new Set(["id", "at", "by", "uid", "byUid", "role", "propertyId", "updatedAt", "createdAt", "createdBy", "createdUid", "createdRole", "date", "roomId", "room_id", "b", "building", "no",
    "part", "log", "hist", "edits", "src", "personal", "parentId", "carryCount", "photoAt", "photoBy", "photoUid", "photoRole", "toBuilding", "toRoomId", "offAt", "offBy", "taskId", "shiftStart",
    "version", "updated_at", "updated_by", "branch_id", "basis", "rule", "left", "other_left", "startedAt", "doneAt", "assignee", "fromDept", "k", "of", "ln", "nm", "sh", "lb"]);
  const SUBHIDE = new Set(["at", "by", "uid", "role", "n", "h", "ln", "m", "from", "to", "len", "hist"]);
  // 도장 · 묶음 안의 칸 이름("" = 이름 없이 값만)
  const SUB = { co: "퇴실", start: "시작", cleaned: "청소 끝", done: "완료", prev: "그 앞", name: "", text: "", time: "", window: "", kinds: "", via: "", kind: "", type: "", why: "사유", note: "메모", items: "메모", memo: "메모", small: "페이스 타월", large: "바스 타월", bed: "침구",
    dirty: "더티룸", rtype: "객실구분", rc: "걷음", partial: "일부만", tasks: "열려 있던 업무", noRet: "복귀 모름", file: "파일", off: "해제", days: "요일", big: "바스 타월", mode: "방식" };
  // 칸 이름 → 한국어(모음마다, 없으면 공통 _)
  const F = {
    _: { status: "상태", memo: "메모", why: "사유", note: "메모", title: "제목", detail: "내용", name: "이름", dept: "부서", toDept: "받는 부서", items: "품목", photo: "사진", priority: "우선순위",
      category: "분류", kind: "종류", room: "객실", start: "시작", nights: "박수", text: "글", due: "희망 시각", urgent: "급함", method: "전달 방법", type: "구분", ack: "확인", hkAck: "키핑 확인", foAck: "프론트 확인" },
    roomSvc: { insp: "인스펙", lnAsk: "린넨 글 · 수량 확인", was: "앞 청소 기록(옮김)", done: "청소 완료", start: "청소 시작", cleaned: "청소 끝(인스펙 대기)", co: "퇴실 완료", hkAck: "키핑 확인", foAck: "프론트 확인(입실 가능)", foCoAck: "프론트 확인(키핑 퇴실 확인)", sent: "재실 안내 보냄",
      reply: "재실 요청 · 회신", memo: "추가 내용", asg: "담당", kindSet: "청소 종류", stillIn: "손님 있음 · 못 들어감 · 배달만 함", late: "레이트 체크아웃", ext: "연장", prio: "우선 준비", pwGiven: "비번 제공 표시",
      pwTask: "비번 변경 업무 연결", vip: "VIP 지정", vipOk: "VIP 인스펙", defectOk: "하자 있는 채 입실 가능", reqTime: "청소 요청 시간", ci: "입실", ns: "노쇼" },
    tasks: { title: "제목", detail: "내용", room: "객실", toDept: "담당 부서", priority: "우선순위", category: "분류", dueAt: "기한", status: "상태", kind: "업무 종류", ack: "확인", toRoom: "옮길 객실" },
    taskEvents: { action: "동작", field: "고친 칸", note: "메모" },
    deliveries: { items: "품목", tasks: "할 일", other: "기타 요청", method: "전달 방법", guestIn: "손님 재실", urgent: "급함", due: "희망 시각", go: "가는 중", done: "불출 완료", fail: "불출 불가", cancel: "취소", reopened: "다시 열기", lack: "부족해서 요청(키핑)" },
    stock: { big: "바스 타월", small: "페이스 타월", dry: "건조 중 메모" },
    lostFound: { item: "물건", place: "보관 위치", status: "상태", photo: "사진", photoDel: "사진 지움", seen: "프론트 받음", placeFix: "보관 위치 고침" },
    ooo: { on: "판매 중지", why: "사유", offWhy: "해제 사유" },
    roomNotes: { FO: "프론트 비고", HK: "키핑 비고", FM: "시설 비고" },
    handovers: { memo: "메모", why: "이유", leftTotal: "남긴 일(건)", toAt: "받을 근무 시작", dept: "부서", other: "다른 몫" },
    handoffs: { items: "넘겨받은 일", hv: "받은 인수인계", proxy: "다른 동 대신 받음", dept: "부서" },
    duty: { type: "구분", name: "이름", dept: "부서" },
    roomDays: { assign: "담당(청소표)", cleanSheet: "청소 종류(청소표)", requests: "청소 요청(청소표)", cleanType: "객실구분(청소표)", rooms: "객실 상태(예약표)" },
    manualStays: { start: "입실일", nights: "박수", memo: "메모" },
    linenCfg: { sets: "인실별 기본 수량", types: "타입별 인실", short: "타입 짧은 이름", items: "인스펙 항목", zones: "인스펙 구역", on: "인스펙 켜짐", since: "켠 날", days: "인스펙 안 된 방 기준(일)", guide: "안내 한 줄", v: "판", seq: "번호표" },   // items 뒤는 인스펙 항목 문서(linenCfg/insp — 2026-12-09)
    settings: { propertyName: "지점 이름", dayStart: "주간 근무 시작", nightStart: "야간 근무 시작", pwDept: "비번 변경 담당 부서", stayCycle: "재실 전체 청소 주기(일)", forceDays: "장기 투숙 점검(일)", stayPolicy: "재실 청소 방식",
      stayWin: "재실 청소 시간대", categories: "이슈 분류", excl: "운영 제외 객실", bothB: "두 동 함께 보기" },
    "public.guest_info": { name: "예약자명", res_no: "예약번호", phone1: "연락처(주)", phone2: "연락처(보조)", phone1_src: "연락처(주) 출처", phone2_src: "연락처(보조) 출처", ci_date: "입실일", plan_out: "퇴실 예정일",
      co_at: "퇴실 처리", noshow_at: "노쇼 처리" },
    "public.papa_rides": { n: "시트 번호", booked: "예약일", lead_days: "리드타임", bld: "동", rooms: "시트 호수", kind: "종류", dir: "출/도", airport: "공항", ride_date: "탑승일", ride_time: "시각", flight: "편명", people: "인원", bags: "러기지", car: "배차", rcode: "호수 읽기", flag: "확인 표시",
      gone_at: "시트에서 없어짐", recheck: "다시 확인", mark: "직원이 정한 것", pick_room: "정한 방", mark_by: "정한 사람", mark_at: "정한 시각" }
  };
  // 내부 값 → 한국어
  const CODE = { why: { dnd: "방해 금지", refuse: "손님이 거절", in: "안에 계심", deliv: "배달만 함" }, stayPolicy: { default: "기본 정비(거절만 입력)", request: "요청한 방만" }, mode: { memo: "메모만", req: "요청 때만", days: "요일마다", daily: "매일", std: "기본값", edit: "고침" }, type: { start: "근무 시작", end: "근무 끝", time: "시간 지정", refuse: "청소 안 함", none: "무응답" }, phone1_src: { resv: "예약표", clean: "청소표", manual: "직접 입력" }, phone2_src: { resv: "예약표", clean: "청소표", manual: "직접 입력" } };
  // 새 기록(추가)에서 보일 칸 — 나머지는 문장에 이미 들어 있거나 빈 기본값
  const INS = { tasks: ["kind", "toDept", "priority", "category", "dueAt", "detail", "toRoom"], deliveries: ["items", "tasks", "other", "method", "due", "urgent", "guestIn"], lostFound: ["item", "place"], duty: [],
    handovers: ["memo", "why", "leftTotal"], handoffs: ["items"], taskEvents: ["note"], manualStays: ["memo"], ooo: ["why"], stock: ["big", "small", "dry"] };
  const NOVAL = "(값은 남기지 않음)";   // 손님 이름 · 예약번호 · 연락처 칸(0028 조건 3) — 바뀌었다는 것만 남는다
  const sp = p => { const i = String(p).indexOf("."); return i < 0 ? [String(p), null] : [p.slice(0, i), p.slice(i + 1)]; };
  const isTime = (k, v) => typeof v === "number" && (v > 1e12 || (v > 1e11 && /At$|^at$/.test(k || "")));
  const cut = s => (s.length > 80 ? s.slice(0, 77) + "…" : s);
  function val(v, k, col) {
    if (v === undefined || v === null || v === "") return "";
    if (typeof v === "object" && v._m) return v.t != null ? (v.t === "" ? "" : "“" + v.t + "”") : v.n === 0 ? "" : NOVAL;
    if (typeof v === "boolean") return v ? "예" : "아니오";
    if (typeof v === "number") return isTime(k, v) ? fmt(new Date(v).toISOString()) : String(v);
    if (typeof v === "string") {
      if (/^(dept|role)$|Dept$/.test(k || "") && DEPT[v]) return DEPT[v];
      if (k === "kind" && col === "tasks" && OPS.kindName) return OPS.kindName(v);
      if (k === "method" && OPS.Desk && OPS.Desk.methodName) return OPS.Desk.methodName(v) || v;
      if (CODE[k] && CODE[k][v]) return CODE[k][v];
      if (RID.test(v)) return roomName(v);
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return fmt(v);
      return cut(v);
    }
    if (Array.isArray(v)) {
      if (!v.length) return "";
      if (k === "days" && v.every(x => typeof x === "number")) return v.map(x => "일월화수목금토"[x] || x).join(" · ");
      return v.every(x => x === null || typeof x !== "object") ? v.slice(0, 6).map(x => val(x, k, col)).filter(Boolean).join(" · ") + (v.length > 6 ? " 외 " + (v.length - 6) : "") : v.length + "건";
    }
    const ks = Object.keys(v); if (!ks.length) return "";
    if ((k === "items" || k === "tasks") && col === "deliveries" && OPS.Desk && OPS.Desk.itemName) return ks.filter(x => v[x]).map(x => OPS.Desk.itemName(x) + (v[x] === true ? "" : " " + v[x])).join(" · ");
    if (ks.every(x => RID.test(x) || x.indexOf("fix:") === 0)) return ks.length + "실";   // 방마다 한 칸인 묶음(담당 · 청소 종류)은 방 수로
    const parts = [];
    ks.forEach(s => {
      if (SUBHIDE.has(s)) return;
      const n = SUB[s] != null ? SUB[s] : "기타(" + s + ")";
      if (v[s] === true) { parts.push(n || "예"); return; }
      if (v[s] === false) return;
      const t = val(v[s], s, col); if (t) parts.push(n ? n + " " + t : t);
    });
    if ("at" in v && ("by" in v || "uid" in v)) return cut(parts.join(" · ")) || "기록함";   // 도장: 누가 · 언제는 줄 머리에 있다
    return cut(parts.join(" · ")) || ks.length + "칸";
  }
  function fname(col, p) {
    const [a, b] = sp(p), D = F[col] || {}, C = F._;
    if (D[p] != null) return D[p];
    if (a.indexOf("fix:") === 0) return roomName(a.slice(4)) + " 고정 청소 규칙";
    if (RID.test(a)) return roomName(a) + (b != null && SUB[b] ? " " + SUB[b] : b != null && SUB[b] == null ? " 기타(" + b + ")" : "");
    const top = D[a] != null ? D[a] : C[a];
    if (b == null) return top != null ? top : "기타 변경(" + a + ")";
    if (RID.test(b)) return roomName(b) + " " + (top != null ? top : "기타 변경(" + a + ")");   // 방마다 한 칸(담당 · 청소 종류)
    if (a === "ack" && DEPT[b]) return DEPT[b] + " 확인";
    if (top == null) return "기타 변경(" + p + ")";
    return SUB[b] != null ? (SUB[b] ? top + " " + SUB[b] : top) : top + " 기타(" + b + ")";
  }
  // 바뀐 내용 "칸 이름: 전 → 후"(이력 배열 · 시스템 칸은 뺀다). skip = 문장에 이미 들어간 칸
  function changes(r, skip, head) {
    const P = r.paths || [], col = r.col || r.tbl || "";
    if (r.too_big) return ["여러 칸이 한꺼번에 바뀜(" + P.length + "칸 — 값은 저장 판으로 보관)"];
    const ins = r.op === "insert", only = ins && INS[r.col], out = [];
    (only ? P.slice().sort((x, y) => only.indexOf(sp(x)[0]) - only.indexOf(sp(y)[0])) : P).forEach(p => {
      const [a, b] = sp(p);
      if (HIDE.has(a) || (b != null && SUBHIDE.has(b)) || (skip && skip.indexOf(a) >= 0) || (only && only.indexOf(a) < 0)) return;
      const k = b != null ? b : a, nm = fname(col, p), bo = at(r.before, p), ao = at(r.after, p);
      if (ins && ao === false) return;   // 새 기록의 "아니오"는 기본값
      const bv = val(bo, k, col), av = val(ao, k, col);
      if (!bv && !av) return;
      if (!bv && av === "기록함" && head && head.indexOf(nm) >= 0) return;   // 문장이 이미 말한 도장("불출 완료" 아래 "불출 완료: 기록함")은 되풀이하지 않는다
      if (bv === NOVAL || av === NOVAL) { out.push(nm + ": " + (bv && av ? "바뀜" : av ? "넣음" : "지움") + NOVAL); return; }
      out.push(nm + ": " + (!bv ? av : !av ? bv + (r.op === "delete" ? "" : " → 지움") : bv + " → " + av));
    });
    return out.length > 6 ? out.slice(0, 6).concat("… 외 " + (out.length - 6) + "칸") : out;
  }
  // 줄 머리 문장. 돌려줌 { s: 문장, skip: 문장에 이미 들어가 아래 줄에서 뺄 칸 }
  function say(r) {
    const c = r.col, a = r.after || {}, b = r.before || {}, P = r.paths || [], tops = [...new Set(P.map(p => sp(p)[0]))].filter(k => !HIDE.has(k));
    const has = k => P.some(p => p === k || p.indexOf(k + ".") === 0), on = k => has(k) && a[k] != null && a[k] !== false;
    const rn = roomName(r.room), R = rn ? rn + " " : "", lab = String(r.label || "").replace(/^되돌리기: /, "");
    let s = "", skip = [], m;
    if (r.op === "note" && c === "room_change") {   // 2026-12-21 결정 399: 룸체인지 기록(사유 · 옛 방 → 새 방). 사유 이름은 화면 표 한 곳(OPS.RC_WHY)
      const w = ((G.OPS && G.OPS.RC_WHY) || []).find(x => x.k === a.kind);
      s = "룸체인지 " + (rn || "") + " → " + (roomName(a.target) || "?") + " · 사유: " + (w ? w.t : a.kind || "?") + (a.dept === "HK" ? " · 키핑에 알림" : a.dept === "FM" ? " · 시설에 알림" : " · 알림 없음");
      skip = ["kind", "room", "target", "dept"];
    }
    else if (r.op === "note" && c === "warn_skip") {   // 2026-12-21 결정 420 · 424: 경고 창에서 [그래도 ○○]를 누름(경고 종류 · 동작만, 값 없음)
      const K = { finished: "이미 청소가 끝난 방", notready: "정비 전", cleaning: "청소 중", inspwait: "인스펙 대기", vipwait: "VIP 인스펙 전", ooo: "판매 중지", fmurgent: "긴급 시설 업무", fmopen: "시설 업무 남음", guestin: "손님 있음", ext: "연장 표시", noco: "퇴실 처리 전", juststart: "방금 시작함", started: "이미 청소 시작", insbad: "인스펙 문제 남음", taskgo: "이미 진행 중", cidone: "이미 입실", taskstarted: "업무 이미 시작", dup: "같은 종류 열린 업무", going: "키핑 가는 중" };
      const A = { req: "다시 청소 요청", time: "다시 청소 요청", ci: "입실", co: "퇴실", unco: "퇴실 취소", ext: "연장", start: "청소 시작", rcto: "룸체인지(새 방)", oooset: "판매 중지", oooff: "판매 중지 해제", cleaned: "청소 완료", done: "입실 가능", vipok: "VIP 인스펙 완료", undone: "완료 취소", excl: "운영 제외 등록", asg: "담당 바꿈", taskcx: "업무 취소", taskdup: "업무 등록", chatcx: "채팅 건 취소" };
      s = R + String(a.kind || "").split(",").map(k => K[k] || k).join(" · ") + "인데 " + (A[a.target] || a.target || "진행") + " — 경고 무시";
      skip = ["kind", "room", "target"];
    }
    else if (r.op === "note" && c === "settle_status") {   // 2026-12-23 정산: 플랫폼 파일의 모르는 상태 글자를 사람이 정함(그 파일 계산에만)
      s = "정산 상태 확인: " + (a.kind || "") + " 「" + (a.target || "") + "」 " + (a.n || 0) + "건을 " + (a.fmt === "cxl" ? "취소로 봄" : a.fmt === "ok" ? "취소 아님으로 봄" : "다시 정하기로 되돌림");
      skip = ["kind", "target", "fmt", "n"];
    }
    else if (r.op === "note") s = lab;
    else if (r.tbl === "public.papa_rides" && r.op === "update" && has("mark")) {   // 결정 545: 사람이 누른 것 셋
      s = "PAPA 예약 " + (a.mark === "pick" ? "방 정함: " + (roomName(a.pick_room) || a.pick_room || "?") : a.mark === "other" ? "「우리 객실 아님」으로 옮김" : "되돌림" + (b.mark === "pick" ? "(정한 방 " + (roomName(b.pick_room) || b.pick_room || "?") + ")" : "(우리 객실 아님)"));
      skip = ["mark", "pick_room", "mark_by", "mark_at", "mark_uid", "recheck"];
    }
    else if (c === "roomSvc") s = R + lab;
    else if (c === "tasks") {
      if ((m = /^업무 만들기: ([\s\S]*)$/.exec(lab))) { s = R + "업무 등록: " + m[1]; skip = ["title", "status", "ack", "room"]; }
      else if ((m = /^업무 상태: (.*?) → (.*?) \(([\s\S]*)\)$/.exec(lab))) { s = R + "업무 「" + m[3] + "」 " + m[1] + " → " + m[2]; skip = ["status", "ack"]; }
      else { s = R + (r.op === "delete" ? "업무 지움" : tops.length === 1 && tops[0] === "ack" ? "업무 확인" : "업무 고침"); if (tops.length === 1 && tops[0] === "ack") skip = ["ack"]; }
    } else if (c === "taskEvents" && r.op === "insert") {
      const act = a.action || "기록", ft = [a.from, a.to].filter(x => x != null && x !== "").map(x => val(x, "", c));
      s = "업무 이력 · " + act + (act === "수정" && a.field ? "(" + a.field + ")" : "") + (/사진/.test(act) || !ft.length ? "" : ": " + ft.join(" → "));
    } else if (c === "deliveries") {
      s = R + (r.op === "insert" ? "불출 요청" : r.op === "delete" ? "불출 요청 지움" : on("reopened") ? "불출 다시 열기" : on("cancel") ? "불출 취소" : on("fail") ? "불출 불가" : on("done") ? "불출 완료" : on("go") ? "불출 가는 중" : "불출 고침");
      if (on("reopened")) skip = ["reopened", "done", "fail", "go"];
    } else if (c === "duty" && r.op === "insert") s = (a.name ? a.name + " " : "") + (CODE.type[a.type] || "근무 기록") + (a.dept && DEPT[a.dept] ? "(" + DEPT[a.dept] + ")" : "");
    else if (c === "handovers" && r.op === "insert") s = "인수인계 보냄" + (a.dept && DEPT[a.dept] ? "(" + DEPT[a.dept] + ")" : "");
    else if (c === "handoffs" && r.op === "insert" && a.k) { s = "인수인계 " + ({ seen: "확인 [확인했습니다]", line: "한 줄 더 적음", end: "끝남", reopen: "끝남 되돌림" }[a.k] || "기록") + (a.dept && DEPT[a.dept] ? "(" + DEPT[a.dept] + ")" : ""); skip = a.k === "line" ? [] : ["items"]; }   // 결정 628
    else if (c === "handoffs" && r.op === "insert") s = "인수인계 받음 [확인했습니다]" + (a.dept && DEPT[a.dept] ? "(" + DEPT[a.dept] + ")" : "");
    else if (c === "ooo" && has("on")) { s = R + (a.on ? "판매 중지 지정" : "판매 중지 해제"); skip = ["on"]; }
    else if (c === "lostFound") {
      if (r.op === "insert") s = R + "분실물 등록";
      else if (r.op === "delete") s = R + "분실물 기록 지움";
      else if (has("status")) { s = R + "분실물 상태: " + (val(b.status, "status", c) || "없음") + " → " + (val(a.status, "status", c) || "없음"); skip = ["status"]; }
      else if (has("photo")) { s = R + (a.photo ? "분실물 사진 올림" : "분실물 사진 지움"); skip = ["photo"]; }
      else if (has("seen")) { s = R + (a.seen ? "분실물 받음" : "분실물 받았음 취소"); skip = ["seen"]; }   // 2026-12-09 프론트 [받았음]
      else if (has("place")) { s = R + "분실물 보관 위치: " + (val(b.place, "place", c) || "없음") + " → " + (val(a.place, "place", c) || "없음"); skip = ["place", "placeFix"]; }
      else s = R + "분실물 고침";
    } else if (c === "roomNotes") { const d = tops.filter(k => DEPT[k]); s = R + (d.length ? d.map(k => DEPT[k]).join(" · ") + " " : "") + "객실 비고 " + (r.op === "delete" ? "지움" : "고침"); }
    else if (c === "stock" && /^av[crxg]__/.test(r.doc_id || "")) {   // 2026-12-27 「오늘 가능」(558)
      const k = r.doc_id.slice(2, 3), B = /__annex/.test(r.doc_id) ? "신관 " : "본관 ", nmI = i => OPS.Desk ? OPS.Desk.itemName(i) : i, L = o => Object.keys(o || {}).filter(i => o[i]).map(i => nmI(i) + " " + o[i]).join(" · ");
      if (k === "c") { const n = tops.filter(t => t.indexOf("n_") === 0 && a[t]).map(t => nmI(t.slice(2)) + " " + (b[t] && b[t].n != null && b[t].n !== a[t].n ? b[t].n + " → " : "") + a[t].n); s = B + "오늘 가능" + (n.length ? " 적음: " + n.join(" · ") : " 알림"); }
      else if (k === "r") s = B + (a.off ? "회수 취소" : a.how === "move" ? "불출한 물건을 새 방으로 옮김" : "회수함" + (L(a.items) ? ": " + L(a.items) : "") + (L(a.lost) ? " · 못 받음 " + L(a.lost) : ""));
      else if (k === "x") s = B + (a.off ? "회수 예정 지움" : a.back ? "회수함(직접 더한 것)" : "회수 예정 더함") + (a.item ? ": " + nmI(a.item) + " " + (a.qty || "") : "");
      else s = B + "오늘 가능 품목 고침";
      skip = tops;
    }
    else if (c === "stock") s = "수건 재고 입력";
    else if (c === "linenCfg" && r.doc_id === "insp") s = has("on") ? (a.on ? "인스펙 켬" : "인스펙 끔") : "인스펙 항목 고침";   // 2026-12-09 인스펙 항목(같은 모음의 문서 하나 — 모음 이름은 "린넨 기준표"로 남는다)
    else if (c === "linenCfg") s = "린넨 기준표 고침" + (tops.length ? "(" + tops.map(k => F.linenCfg[k] || k).join(" · ") + ")" : "");
    else if (c === "roomDays" && r.op === "update") {
      const asg = P.filter(p => sp(p)[0] === "assign" && sp(p)[1]), rest = tops.filter(k => k !== "assign");
      if (rest.some(k => k.indexOf("fix:") === 0)) s = roomName(rest.find(k => k.indexOf("fix:") === 0).slice(4)) + " 고정 청소 규칙 고침";
      else if (rest.some(k => k === "cleanSheet" || k === "requests" || k === "cleanType")) s = "청소표 반영" + (asg.length ? "(담당 " + asg.length + "실 바뀜)" : "");
      else if (rest.indexOf("rooms") >= 0) s = "예약표 반영";
      else if (!rest.length && asg.length === 1) { const id = sp(asg[0])[1]; s = roomName(id) + " 담당 바뀜: " + (val(at(b, asg[0]), "name", c) || "없음") + " → " + (val(at(a, asg[0]), "name", c) || "없음"); skip = ["assign"]; }
      else if (!rest.length && asg.length > 1) s = "청소 담당 " + asg.length + "실 바뀜";
      else if (!rest.length && has("assign")) s = "청소 담당 반영(청소표)";
      else s = lab;
    } else if (c === "property") {
      const rs = tops.filter(k => RID.test(k));
      s = r.doc_id === "cleanRules" ? (rs.length === 1 ? roomName(rs[0]) + " " : rs.length > 1 ? rs.length + "실 " : "") + "고정 청소 규칙 " + (rs.length === 1 && at(a, rs[0] + ".off") === true ? "해제" : "고침")
        : r.doc_id === "mix" ? "객실 구성(판매 · 비판매) 고침" : lab;
    } else if (c === "manualStays") s = R + (r.op === "insert" ? "투숙 직접 추가" + (a.start ? "(" + a.start + (a.nights ? " · " + a.nights + "박" : "") + ")" : "") : r.op === "delete" ? "직접 넣은 투숙 지움" : "직접 넣은 투숙 고침");
    else s = R + lab;
    if (!s.trim()) s = lab || "저장";
    return { s: (r.op === "undo" ? "되돌리기: " : "") + s, skip };
  }
  // "1201" · "본관 1201" · "main-1201" → 서버에 보낼 객실 조건(동을 알면 그 객실만, 모르면 호수로 찾기)
  function roomArg(txt) {
    const t = String(txt || "").trim(); if (!t) return {};
    if (RID.test(t)) return { room: t };
    const m = /^(\D*?)\s*(\d{1,5})\s*호?$/.exec(t); if (!m) return { q: t };
    const w = m[1].trim(), B = blds(), hit = w ? B.find(x => x.name === w || x.id === w) : B.length === 1 ? B[0] : null;
    return hit ? { room: hit.id + "-" + m[2] } : { q: "-" + m[2], no: m[2] };
  }
  // [web] 2026-12-10 DB 규칙 0029(ERR-104): 관리 직원(OWNER 아님)은 서버에서 부서 = 프론트로 기록되고, 0029부터 그 줄에 '관리'(MG)가 함께 붙는다.
  //   그 줄의 실제 부서 = 관리. 화면의 관리 계정 부서 표시는 "MN"(web/auth.js)이라 맞춰 읽는다
  const rowDept = r => r.actor_kind === "personal" && r.actor_dept === "FO" && (r.depts || []).indexOf("MG") >= 0 ? "MG" : r.actor_dept;
  const meDept = me => me.dept === "MN" ? "MG" : me.dept;
  function canUndo(r) {
    const me = A(); if (me.kind !== "personal") return false;
    if (r.undone_by || r.op === "undo" || r.op === "note") return false;
    return !!me.owner || (r.actor_uid === me.uid && r.actor_kind === "personal") || (!!me.head && rowDept(r) === meDept(me));   // 부서장 = 그 부서 직원이 한 일(결정 35 · 서버 0029와 같음)
  }
  function range() {
    const f = st.f, t = kday();
    if (f.per === "x") return { from: f.from || t, to: f.to || t };
    if (f.per === "1") { const y = addDays(t, -1); return { from: y, to: y }; }
    return { from: addDays(t, -(+f.per > 0 ? +f.per - 1 : 0)), to: t };
  }
  // 호수만 적어 찾은 경우(동을 모름): 서버가 호수로 넓게 찾아 주므로, 그 호수 방만 남기고 같이 적은 "찾을 말"은 문장에서 찾는다
  function seen(rows) {
    const ra = roomArg(st.f.room); if (!ra.no) return shown(rows);
    const q = String(st.f.q || "").trim().toLowerCase();
    return shown(rows).filter(r => (!r.room || String(r.room).endsWith("-" + ra.no)) && (!q || (say(r).s + " " + changes(r).join(" ") + " " + (r.label || "")).toLowerCase().indexOf(q) >= 0));
  }
  function params(extra) {
    const f = st.f, r = range(), p = { from: r.from, to: r.to, limit: 100 };
    ["dept", "col", "q", "uid"].forEach(k => { if (f[k]) p[k] = f[k]; });
    const ra = roomArg(f.room);   // 호수만 적으면(동을 모름) 서버에는 호수로 찾게 하고, 같이 적은 "찾을 말"은 화면에서 거른다(keep)
    if (ra.room) p.room = ra.room; else if (ra.q) p.q = ra.q;
    return Object.assign(p, extra || {});
  }
  async function rpc(fn, args) {
    const c = sb(); if (!c) throw new Error("서버에 연결되어 있지 않습니다."); const V = A().view && A().dept !== "FO" && fn === "audit_list";   // 636: 키핑 · 시설 부서장은 자기 부서 기록만(0052)
    if (V) args = { p: Object.assign({}, args.p, { dept: A().dept }) };
    const { data, error } = await c.rpc(fn, args); if (V && data) data.all = false;
    if (error) { const e = new Error(error.message && /[가-힣]/.test(error.message) ? error.message : "처리하지 못했습니다. 잠시 뒤 다시 해 주십시오."); e.code = error.code; throw e; }
    return data;
  }
  async function load(append, keep) {
    st.busy = true; render();
    try {
      let last = append && st.rows.length ? st.rows[st.rows.length - 1].id : null, rows = [], full = false;
      // 333: 자동 연동 줄을 숨길 때는 500줄씩 읽어 사람 줄 100개가 모일 때까지(최대 10번 = 5천 줄). 다 보일 때는 지금처럼 100줄
      const lim = st.auto ? 100 : 500;
      for (let i = 0; i < (st.auto ? 1 : 10); i++) {
        const d = await rpc("audit_list", { p: params(Object.assign({ limit: lim }, last ? { before_id: last } : {}, st.auto ? {} : { human: true })) });
        const got = (d && d.rows) || [];
        if (d && typeof d.all === "boolean") st.all = d.all;   // 전체를 볼 수 있는지는 서버가 정한다(0048 → 0052: OWNER · 프론트 부서장)
        rows = rows.concat(got); full = got.length >= lim;
        if (!full || rows.filter(human).length >= 100) break;
        last = got[got.length - 1].id;
      }
      st.workPer = st.f.per; st.rows = append ? st.rows.concat(rows) : rows; st.more = full; st.msg = keep || ""; st.err = false;
    } catch (e) { st.msg = e.message; st.err = true; }
    st.busy = false; render();
  }
  async function undo(id) {
    const inStaff = st.tab === "staff", r = (inStaff ? (st.sf.mine || {}).rows || [] : st.rows).find(x => String(x.id) === String(id)); if (!r) return;
    try {
      const pv = await rpc("audit_undo", { p_id: +id, p_confirm: false });
      const lines = ["이 기록을 되돌립니다.", "", say(r).s, fmt(r.at) + " · " + who(r), "방법: " + (METHOD[pv.method] || pv.method)];
      if (pv.siblings) lines.push("같은 때(±5초) 같은 사람이 함께 저장한 기록이 " + pv.siblings + "개 더 있습니다. 필요하면 차례로 되돌려 주십시오.");
      lines.push("", pv.note || "OPS 안의 기록만 되돌립니다.");
      if (!confirm(lines.join("\n"))) return;
      await rpc("audit_undo", { p_id: +id, p_confirm: true });
      const done = "되돌렸습니다. 이 일도 감사 기록에 남았습니다.";
      if (inStaff) { await loadStaff(true); st.msg = done; st.err = false; render(); } else await load(false, done);
    } catch (e) { st.msg = e.message; st.err = true; render(); }
  }
  async function csv() {
    if (!OPS.Csv || !OPS.Csv.download) { st.msg = "내려받기 기능을 불러오지 못했습니다."; st.err = true; render(); return; }
    const r = range(); st.busy = true; render();
    try {
      let rows = [], last = null;
      for (let i = 0; i < 40; i++) {   // 500줄씩 최대 2만 줄
        const d = await rpc("audit_list", { p: params(Object.assign({ limit: 500 }, last ? { before_id: last } : {})) });
        const got = (d && d.rows) || []; rows = rows.concat(got);
        if (got.length < 500) break; last = got[got.length - 1].id;
      }
      const out = OPS.Csv.download({ kind: "audit", title: "감사 로그", from: r.from, to: r.to, rows: seen(rows).reverse(),
        cols: [{ k: "at", h: "시각", v: x => fmt(x.at) }, { k: "who", h: "누가", v: who }, { k: "dept", h: "부서", v: x => DEPT[rowDept(x)] || x.actor_dept || "" },
          { k: "say", h: "내용", v: x => say(x).s }, { k: "action", h: "동작", v: x => x.label || "" }, { k: "room", h: "객실", v: x => roomName(x.room) }, { k: "change", h: "바뀐 칸 전 → 후", v: x => ((S) => changes(x, S.skip, S.s))(say(x)).join(" / ") },
          { k: "undone", h: "되돌림", v: x => x.undone_by ? "되돌림됨(" + (x.undone_name || "") + " " + (x.undone_at ? fmt(x.undone_at) : "") + ")" : x.op === "undo" ? "되돌리기 기록" : "" }] });
      st.msg = "감사 로그 " + out.n + "줄을 CSV로 저장했습니다(엑셀에서 열기)."; st.err = false;
    } catch (e) { st.msg = e.message; st.err = true; }
    st.busy = false; render();
  }

  function render() {
    const box = document.getElementById("auditPanel"); if (!box || box.hidden) return;
    const f = st.f, me = A(), names = nameList(st.rows.filter(r => r.actor_uid).map(r => [r.actor_uid, who(r)]));
    if (f.uid && !names.some(n => n[0] === f.uid)) names.unshift([f.uid, "고른 사람"]);
    const all = allOf(me), rows = seen(st.rows);
    const scope = all ? "이 지점 전체" : (DEPT[meDept(me)] || me.dept || "") + " 부서 기록(우리 부서 사람이 한 일 + 우리 부서 일을 다른 부서가 한 것)";
    // 334: 칸 나누기 — 「로그인 기록」은 서버 읽기 함수가 있거나(loginAvail) OWNER일 때만(OWNER는 「직원·권한 → 계정 기록」로)
    const tabs = st.loginAvail || me.owner ? [["staff", "직원별"], ["work", "업무 기록"], ["login", "로그인 기록"]] : [["staff", "직원별"], ["work", "업무 기록"]];
    const tabBar = tabs.length ? `<div class="sp-tabs al-tabs" role="group" aria-label="기록 종류">${tabs.map(([k, n]) => `<button type="button" data-altab="${k}" aria-pressed="${st.tab === k}">${n}</button>`).join("")}</div>` : "";
    const head = (box.classList.contains("sp") ? `<div class="sp-head"><b>감사 로그</b><button type="button" class="x2" data-al="close" aria-label="닫기">×</button></div>` : "") + tabBar;   // 앱 화면 안(보관함 아래 메뉴)에서는 제목 · 돌아가기 줄을 앱이 그린다
    if (st.tab === "staff") { const fi = document.activeElement && document.activeElement.id === "asFind" ? document.activeElement.selectionStart : -1; box.innerHTML = head + staffBody(); find(); if (fi >= 0) { const i = document.getElementById("asFind"); i.focus(); try { i.setSelectionRange(fi, fi); } catch (e) {} } return; }
    if (st.tab === "login") { box.innerHTML = head + (st.loginAvail ? loginBody(me, all) : `<section class="sp-card"><p class="sp-g">로그인 · 로그아웃 · 직원 관리 기록은 지금 「직원·권한 → 계정 기록」에 있습니다(OWNER).</p>
        <button type="button" class="btn main" data-staffopen="audit">로그인 기록 열기</button></section>`); return; }
    const sysN = st.auto ? 0 : st.rows.length - st.rows.filter(human).length;
    box.innerHTML = head + `
      <section class="sp-card"><p class="sp-g"><b>① 찾기</b>(사람 · 날짜 · 객실) → <b>② 줄 확인</b>(무엇을 · 누가 · 언제 · 바뀐 내용) → <b>③ 필요하면 [되돌리기]</b>. 보는 범위: ${esc(scope)}.${tabs.length > 2 ? " 로그인 기록은 위 「로그인 기록」 칸." : ""}</p>
        <div class="sp-tabs" role="group" aria-label="기간">${PERIODS.map(([v, t]) => `<button type="button" data-alp="${v}" aria-pressed="${f.per === v}">${t}</button>`).join("")}</div>
        <form id="alF" class="sp-form" autocomplete="off">
          ${f.per === "x" ? `<label>시작 <input type="date" name="from" value="${esc(f.from || kday())}"></label><label>끝 <input type="date" name="to" value="${esc(f.to || kday())}"></label>` : ""}
          <label>사람 <select name="uid"><option value="">모두</option>${names.map(([u, n]) => `<option value="${esc(u)}" ${f.uid === u ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
          ${all ? `<label>부서 <select name="dept"><option value="">모두</option>${Object.keys(DEPT).map(d => `<option value="${d}" ${f.dept === d ? "selected" : ""}>${DEPT[d]}</option>`).join("")}</select></label>` : ""}
          <label>동작 종류 <select name="col"><option value="">모두</option>${COLS.map(([c, n]) => `<option value="${c}" ${f.col === c ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
          <label>객실 <input name="room" value="${esc(f.room)}" maxlength="20" placeholder="예: 1201 또는 본관 1201"></label>
          <label>찾을 말 <input name="q" value="${esc(f.q)}" maxlength="40" placeholder="예: 청소 완료"></label>
          <button class="btn main" ${st.busy ? "disabled" : ""}>찾기</button>
          ${OPS.Csv && me.kind === "personal" ? `<button type="button" class="btn" data-al="csv" ${st.busy ? "disabled" : ""}>CSV 내려받기</button>` : ""}
        </form>
        <div class="al-auto"><button type="button" class="btn sm" data-al="auto" aria-pressed="${st.auto}" ${st.busy ? "disabled" : ""}>${st.auto ? "사람이 한 일만 보기" : "자동 연동도 보기"}</button>
          <span class="sp-g">${st.auto ? "예약표 · 청소표 연동이 남긴 줄도 함께 보입니다." : "사람이 한 일만 보입니다" + (sysN ? ` — 자동 연동 줄 ${sysN}개는 숨김` : "") + "."}</span></div></section>
      ${st.msg ? `<p class="sp-msg ${st.err ? "err" : ""}">${esc(st.msg)}</p>` : ""}
      <section class="sp-card">${st.busy && !st.rows.length ? `<p class="sp-g">불러오는 중…</p>` : !rows.length ? `<p class="sp-g">이 조건에 맞는 기록이 없습니다.</p>` :
        `<ul class="al">${rows.map(r => { const S = say(r), C = changes(r, S.skip, S.s); return `<li data-alid="${esc(r.id)}" class="${r.op === "undo" ? "al-u" : r.undone_by ? "al-x" : ""}">
          <div class="al-h"><b>${esc(S.s)}</b></div>
          <div class="al-w">${esc(who(r))}${r.actor_dept ? ` <span class="sp-c">${esc(DEPT[rowDept(r)] || r.actor_dept)}</span>` : ""} · ${esc(fmt(r.at))}</div>
          ${C.length ? `<div class="al-c">${C.map(c => `<div>${esc(c)}</div>`).join("")}</div>` : ""}
          ${r.undone_by ? `<div class="sx off">되돌림됨(${esc(r.undone_name || "")} · ${esc(r.undone_at ? fmt(r.undone_at) : "")})</div>` : ""}
          ${canUndo(r) ? `<button type="button" class="btn sm" data-alundo="${esc(r.id)}">되돌리기</button>` : ""}</li>`; }).join("")}</ul>
        ${st.more ? `<button type="button" class="btn" data-al="more" ${st.busy ? "disabled" : ""}>더 보기</button>` : ""}`}</section>`;
  }
  // ───────── 334 「로그인 기록」(DB 규칙 0086 audit_logins) ─────────
  function loginBody(me, all) {
    const L = st.lg, f = st.f, names = nameList(L.rows.filter(r => r.uid).map(r => [r.uid, r.name || "이름 없는 계정"]));
    if (L.uid && !names.some(n => n[0] === L.uid)) names.unshift([L.uid, "고른 사람"]);
    const scope = all ? "이 지점 전체 계정" : (DEPT[meDept(me)] || me.dept || "") + " 부서 계정";
    const what = r => {
      const a = LACT[r.action] || r.action;
      if (r.action === "login_fail") return a + (r.failed ? ` · ${r.failed}번째` : "");
      if (r.action === "login_locked") return a + (r.failed ? ` · ${r.failed}번 틀림` : "") + (r.until ? ` · ${fmt(r.until)}까지` : "");
      return a;
    };
    return `<section class="sp-card"><p class="sp-g">누가 · 언제 · 어떤 기기로 들어오고 나갔는지 봅니다. 보는 범위: ${esc(scope)}. IP는 보이지 않습니다.${me.owner ? " 직원 추가 · 권한 바꿈 기록은 「직원·권한 → 계정 기록」." : ""}</p>
        <div class="sp-tabs" role="group" aria-label="기간">${PERIODS.filter(([v]) => v !== "x").map(([v, t]) => `<button type="button" data-allp="${v}" aria-pressed="${f.per === v}">${t}</button>`).join("")}</div>
        <form id="alL" class="sp-form" autocomplete="off">
          <label>사람 <select name="uid"><option value="">모두</option>${names.map(([u, n]) => `<option value="${esc(u)}" ${L.uid === u ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
          <label>동작 <select name="act"><option value="">모두</option>${Object.keys(LACT).map(k => `<option value="${k}" ${L.act === k ? "selected" : ""}>${LACT[k]}</option>`).join("")}</select></label>
          <button class="btn main" ${L.busy ? "disabled" : ""}>찾기</button>
        </form></section>
      ${L.msg ? `<p class="sp-msg ${L.err ? "err" : ""}">${esc(L.msg)}</p>` : ""}
      <section class="sp-card">${L.busy && !L.rows.length ? `<p class="sp-g">불러오는 중…</p>` : !L.rows.length ? `<p class="sp-g">이 조건에 맞는 로그인 기록이 없습니다.</p>` :
        `<ul class="al al-lg">${L.rows.map(r => `<li data-allid="${esc(r.id)}" class="${r.action === "login_locked" || r.action === "login_fail" ? "al-warn" : ""}">
          <div class="al-h"><b>${esc(r.name || "이름 없는 계정")}</b> ${esc(what(r))}</div>
          <div class="al-w">${r.dept ? `<span class="sp-c">${esc(DEPT[r.dept] || r.dept)}</span> · ` : ""}${r.dev ? esc(r.dev) + " · " : ""}${esc(fmt(r.at))}</div></li>`).join("")}</ul>
        ${L.more ? `<button type="button" class="btn" data-al="lmore" ${L.busy ? "disabled" : ""}>더 보기</button>` : ""}`}
        <p class="sp-g al-lgnote">남지 않는 것: 공용 PIN 계정 로그인 · 없는 아이디로 한 시도 · [잠금]을 누르지 않고 창을 닫은 것.</p></section>`;
  }
  async function loadLogins(append) {
    const L = st.lg; L.busy = true; render();
    try {
      const r = range(), last = append && L.rows.length ? L.rows[L.rows.length - 1].id : null;
      const p = Object.assign({ from: r.from, to: r.to, limit: 100 }, L.uid ? { uid: L.uid } : {}, L.act ? { act: L.act } : {}, last ? { before_id: last } : {});
      const d = await rpc("audit_logins", { p });
      const got = (d && d.rows) || [];
      L.rows = append ? L.rows.concat(got) : got; L.more = got.length >= 100; L.msg = ""; L.err = false;
    } catch (e) { L.msg = e.message; L.err = true; }
    L.busy = false; render();
  }
  // ───────── 557 「직원별」 ─────────
  //   읽기: 직원 목록의 「마지막 시각」 = 그날 사람 줄 전부 + 앞뒤 하루의 근무 시작 · 끝, 고른 직원 = 그 사람 줄만(앞뒤 하루 포함 — 야간 묶음). 새 서버 함수 없음
  //   야간 묶음(타워 정리): 근무 시작 기록이 있으면 그 근무 동안 한 일은 자정이 지나도 근무 시작한 날의 일로 본다. 없으면 날짜대로
  const SHIFT_MAX = 14 * 3600e3, SHIFT_TAIL = 10 * 60e3;   // [근무 끝]을 안 눌렀으면 시작 뒤 14시간까지만 그 근무로 본다 · 근무 끝을 누른 뒤 10분 안의 마무리 저장도 그 근무
  const ONE_TAP = 5000;                                     // 한 번 누름으로 함께 저장된 줄을 묶는 시간
  const T = r => Date.parse(r.at), kd = iso => kday(new Date(iso)), hm = iso => fmt(iso).slice(6), md = d => +d.slice(5, 7) + "/" + +d.slice(8);
  const mdw = d => md(d) + " (" + "일월화수목금토"[new Date(d + "T00:00:00Z").getUTCDay()] + ")";
  const dutyOf = r => r.col === "duty" && r.op === "insert" && !r.undone_by && r.after ? r.after.type : "";
  const KN = { clean: "청소 끝낸 방", insp: "인스펙", ci: "입실·퇴실", dv: "불출", task: "업무", fm: "시설", etc: "그 밖" }, KS = { clean: "청소" }, KOPT = { insp: 1, ci: 1 };   // KOPT = 한 일이 있을 때만 보이는 칸
  // 한 줄 → 칸. 시설 = 시설 부서가 낀 업무(서버가 붙인 depts). 퇴실 방의 완료 도장(객실청소)은 청소가 아니라 인스펙(결정 217 — 부서장 · 하우스맨이 누름)
  function kindOf(r) {
    const P = r.paths || [], has = k => P.some(p => p === k || p.indexOf(k + ".") === 0), dn = (r.after && r.after.done) || (r.before && r.before.done);
    if (r.col === "roomSvc") {
      if (has("ci") || has("co") || has("ns")) return "ci";
      if (has("insp") || has("vipOk") || (has("done") && dn && dn.kind === "객실청소" && !has("cleaned"))) return "insp";
      return ["start", "cleaned", "done", "inspM", "lnAdd", "lnAsk", "redo"].some(has) ? "clean" : "etc";
    }
    if (r.col === "deliveries") return "dv";
    if (r.col === "tasks" || r.col === "taskEvents") return (r.depts || []).indexOf("FM") >= 0 ? "fm" : "task";
    return "etc";
  }
  // 그 줄이 어느 날 몫인지. rows = 한 사람 줄(오래된 것 먼저)
  function shiftsOf(rows) {
    const out = []; let cur = null;
    rows.forEach(r => {
      const t = dutyOf(r); if (!t) return;
      if (t === "start") { if (cur) cur.to = Math.min(cur.to, T(r) - 1); cur = { d: kd(r.at), from: T(r), to: T(r) + SHIFT_MAX, end: null }; out.push(cur); }
      else if (cur && T(r) <= cur.to) { cur.end = r.at; cur.to = T(r) + SHIFT_TAIL; cur = null; }
    });
    return out;
  }
  const dayOf = (r, S) => { const t = T(r), s = S.find(x => t >= x.from && t <= x.to); return s ? s.d : kd(r.at); };
  // 한 번 누름 = 한 줄: 5초 안에 함께 저장된 줄을 묶는다. 같은 종류(col)를 두 번 저장한 것은 따로 한 일이라 묶지 않는다(정산만 예외 — 한 번에 수십 줄). 방이 다르면 묶지 않는다
  function groups(rows) {
    const out = [], c = r => r.col || r.tbl || "", stl = r => /^(public\.)?settle/.test(c(r));
    rows.forEach(r => {
      const g = out[out.length - 1], bulk = g && stl(r) && g.all.every(stl), ok = g && r.op !== "undo" && r.op !== "note" && !r.undone_by && !dutyOf(r) && !g.solo;
      if (ok && T(r) - (bulk ? g.last : T(g.all[0])) <= ONE_TAP && (bulk || g.all.every(x => c(x) !== c(r))) && (!r.room || !g.room || r.room === g.room)) { g.all.push(r); g.last = T(r); g.room = g.room || r.room; }
      else out.push({ all: [r], last: T(r), room: r.room || "", solo: r.op === "undo" || r.op === "note" || !!r.undone_by || !!r.col && r.col === "duty" });
    });
    out.forEach(g => { g.r = g.all.find(x => kindOf(x) !== "etc") || g.all[0]; g.at = g.all[0].at; g.ks = new Set(g.all.map(kindOf)); if (g.ks.size > 1) g.ks.delete("etc"); g.k = kindOf(g.r); });
    return out;
  }
  // 합계: 청소 = 청소를 끝낸 방 수(같은 방은 한 번) · 그 밖 = 누른 건. 되돌린 것 · 되돌리기 · 근무 시작/끝은 세지 않는다
  function counts(gs) {
    const c = { insp: 0, ci: 0, dv: 0, task: 0, fm: 0, etc: 0 }, rooms = new Set();
    gs.forEach(g => {
      if (g.r.undone_by || g.r.op === "undo" || g.r.col === "duty") return;
      g.ks.forEach(k => { if (k !== "clean") c[k]++; });
      g.all.forEach(r => { const a = r.after || {}; if (kindOf(r) === "clean" && (a.cleaned || a.done)) rooms.add(g.d + "|" + r.room); });
    });
    c.clean = rooms.size; return c;
  }
  function staffDays(rows) {   // 한 사람 줄 → 날짜별 묶음
    const L = rows.slice().sort((a, b) => a.id - b.id), S = shiftsOf(L), D = {};
    const put = d => D[d] || (D[d] = { rows: [], gs: [], start: "", end: "" });
    L.forEach(r => put(dayOf(r, S)).rows.push(r));
    S.forEach(s => { const x = put(s.d); if (!x.start) x.start = new Date(s.from).toISOString(); x.end = s.end || ""; });
    Object.keys(D).forEach(d => { D[d].gs = groups(D[d].rows); D[d].gs.forEach(g => { g.d = d; }); });
    return D;
  }
  // 직원 목록: 볼 수 있는 범위(전체 = OWNER · 프론트 부서장, 그 밖 부서장 = 자기 부서)만. 못 읽으면 불러온 줄에 나온 사람으로
  async function loadPeople() {
    if (st.people) return;
    try {
      const { data, error } = await sb().from("profiles").select("user_id, name, active, pending, departments(code)").order("name").limit(500);
      if (error) throw error;
      st.people = (data || []).filter(p => !p.pending).map(p => ({ uid: p.user_id, name: p.name || "이름 없는 계정", dept: (p.departments && p.departments.code) || "", active: !!p.active }));
    } catch (e) { st.people = null; }
  }
  const people = () => { const me = A(), all = allOf(me), d = meDept(me); return (st.people || []).filter(p => all || p.dept === d); };
  const nameList = pairs => { const m = new Map(people().filter(p => p.active).map(p => [p.uid, p.name])); pairs.forEach(([u, n]) => { if (!m.has(u)) m.set(u, n); }); return [...m.entries()]; };
  async function readAll(p) {   // 사람 줄을 500줄씩 끝까지(최대 1만 줄)
    let out = [], last = null;
    for (let i = 0; i < 20; i++) {
      const d = await rpc("audit_list", { p: Object.assign({ limit: 500, human: true }, p, last ? { before_id: last } : {}) }), got = (d && d.rows) || [];
      if (d && typeof d.all === "boolean") st.all = d.all;
      out = out.concat(got); if (got.length < 500) return { rows: out.filter(human), cut: false };
      last = got[got.length - 1].id;
    }
    return { rows: out.filter(human), cut: true };
  }
  const minD = (a, b) => (a < b ? a : b);
  async function loadStaff(keep) {
    const F = st.sf, t = kday(); if (!F.d || F.d > t) F.d = t;
    const seq = ++F.seq, d = F.d, uid = F.uid, per = F.per, to = minD(addDays(d, 1), t);
    if (!keep) { F.mine = null; F.open = 0; }
    if (!F.day || F.day.d !== d) F.day = null;
    st.msg = ""; st.err = false; F.err = ""; F.busy = 1; render();
    try {
      const jobs = [loadPeople()];
      if (per === "1") jobs.push(Promise.all([readAll({ from: d, to: d }), readAll({ from: addDays(d, -1), to, col: "duty" })]).then(([a, b]) => { if (seq === F.seq) F.day = { d, last: lastSeen(d, a.rows, b.rows), cut: a.cut }; }));
      if (uid) jobs.push(readAll({ from: addDays(d, per === "7" ? -7 : -1), to, uid }).then(x => { if (seq === F.seq) F.mine = { uid, d, per, rows: x.rows, cut: x.cut, days: staffDays(x.rows) }; }));
      await Promise.all(jobs);
    } catch (e) { if (seq === F.seq) F.err = e.message; }
    if (seq !== F.seq) return;
    F.busy = 0; render();
  }
  // 직원마다 그날 몫의 마지막 기록 시각 { uid: { at, next } }. next = 다음 날 새벽(야간 근무)
  function lastSeen(d, rows, duty) {
    const by = {}, S = {}, out = {};
    duty.slice().sort((a, b) => a.id - b.id).forEach(r => { if (r.actor_uid) (S[r.actor_uid] = S[r.actor_uid] || []).push(r); });
    Object.keys(S).forEach(u => { S[u] = shiftsOf(S[u]); });
    rows.forEach(r => { const u = r.actor_uid; if (u && dayOf(r, S[u] || []) === d && (!by[u] || by[u] < r.at)) by[u] = r.at; });
    Object.keys(S).forEach(u => S[u].forEach(s => { if (s.d === d && s.end && (!by[u] || by[u] < s.end)) by[u] = s.end; }));
    Object.keys(by).forEach(u => { out[u] = { at: by[u], next: kd(by[u]) > d }; });
    return out;
  }
  const NOTE = `<p class="as-note"><b>기록이 적어도 일을 안 했다는 뜻이 아닙니다.</b> 청소표에만 적은 완료, 공용 계정으로 한 일, 다른 직원이 대신 누른 일은 안 나옵니다.</p>`;
  function staffBody() {
    const F = st.sf, P = people(), t = kday(), me = A();
    const when = `<div class="as-day" role="group" aria-label="날짜"><button type="button" data-asd="-1" aria-label="${F.per === "7" ? "앞 7일" : "전날"}">‹</button><b>${F.per === "7" ? md(addDays(F.d, -6)) + "~" + md(F.d) : mdw(F.d)}</b><button type="button" data-asd="1" aria-label="${F.per === "7" ? "다음 7일" : "다음 날"}" ${F.d >= t ? "disabled" : ""}>›</button>${[["t", "오늘", F.per === "1" && F.d === t], ["y", "어제", F.per === "1" && F.d === addDays(t, -1)], ["7", "7일", F.per === "7"]].map(([k, n, on]) => `<button type="button" data-asq="${k}" aria-pressed="${on}">${n}</button>`).join("")}</div>`;
    const last = p => { if (F.per === "7" || !F.day) return ""; const x = F.day.last[p.uid]; return x ? "마지막 " + (x.next ? "다음 날 " : "") + hm(x.at) : "기록 없음"; };
    const btn = p => `<button type="button" class="as-p" data-asu="${esc(p.uid)}" data-asn="${esc(p.name)}" aria-current="${p.uid === F.uid}"><span>${esc(p.name)}</span><small>${esc(last(p))}</small></button>`;
    const act = P.filter(p => p.active), off = P.filter(p => !p.active), ds = Object.keys(DEPT).concat("");
    const list = `<nav class="sp-card as-list" aria-label="직원"><input id="asFind" type="search" autocomplete="off" placeholder="이름 찾기" aria-label="이름 찾기" value="${esc(F.find)}">
      ${!st.people ? `<p class="sp-g">${F.busy ? "불러오는 중…" : "직원 목록을 불러오지 못했습니다."}</p>` : ds.map(d => { const L = act.filter(p => (DEPT[p.dept] ? p.dept : "") === d); return L.length ? `<div class="as-g"><h3>${d ? DEPT[d] : "부서 없음"} ${L.length}명</h3>${L.map(btn).join("")}</div>` : ""; }).join("")}
      ${off.length ? `<div class="as-off"><button type="button" class="as-p" data-as="off" aria-expanded="${F.off}"><span>쉬는 계정 · 퇴사 ${off.length}명</span><small>${F.off ? "접기" : "펼치기"}</small></button>${F.off ? off.map(btn).join("") : ""}</div>` : ""}</nav>`;
    const p = F.uid && (P.find(x => x.uid === F.uid) || (st.people ? null : { uid: F.uid, name: "고른 사람", dept: "" }));
    const body = p ? staffOne(p, when, me, t) : `<section class="sp-card as-one"><div class="as-hd"><b class="as-nm">직원을 고르세요</b>${when}</div><p class="sp-g">고르면 그날 한 일이 시간순으로 나옵니다.</p></section>`;
    return `<div class="as ${p ? "has" : ""}">${st.msg ? `<p class="sp-msg ${st.err ? "err" : ""}" role="status">${esc(st.msg)}</p>` : ""}${F.err ? `<p class="sp-msg err" role="alert">${esc(F.err)} <button type="button" class="btn sm" data-as="again">다시</button></p>` : ""}
      ${p ? `<button type="button" class="btn as-bk" data-as="back">‹ 직원 목록</button>` : `<div class="sp-card as-when">${when}</div>`}<div class="as-two">${list}${body}</div></div>`;
  }
  function staffOne(p, when, me, t) {
    const F = st.sf, M = F.mine && F.mine.uid === p.uid && F.mine.d === F.d && F.mine.per === F.per ? F.mine : null, wrap = x => `<section class="sp-card as-one"><div class="as-hd"><b class="as-nm">${esc(p.name)}</b><span class="sp-c">${esc(DEPT[p.dept] || "")}</span>${when}</div>${x}</section>`;
    if (!M) return wrap(F.err ? "" : `<p class="sp-g" role="status">불러오는 중…</p>`);
    const cutN = M.cut ? `<p class="sp-msg err">기록이 많아 최근 1만 줄까지만 셌습니다.</p>` : "";
    const tiles = (c, tap) => `<div class="as-sum">${Object.keys(KN).filter(k => c[k] || !KOPT[k]).map(k => { const x = `<span>${KN[k]}</span><b class="${c[k] ? "" : "z"}">${c[k]}<i>${k === "clean" ? "실" : "건"}</i></b>`; return tap ? `<button type="button" data-ask="${k}" aria-pressed="${F.k === k}">${x}</button>` : `<div>${x}</div>`; }).join("")}</div>`;
    const onNow = (d, x) => !x.end && (d === t || (d === addDays(t, -1) && Date.now() - Date.parse(x.start) <= SHIFT_MAX && kd(x.start) !== t));
    const endTxt = (d, x) => x.end ? (kd(x.end) > d ? "다음 날 " : "") + hm(x.end) : x.start && onNow(d, x) ? "근무 중" : "기록 없음";
    if (F.per === "7") {
      const days = []; for (let i = 0; i < 7; i++) days.push(addDays(F.d, -i));
      const all = [].concat(...days.map(d => (M.days[d] || { gs: [] }).gs)), c = counts(all), ks = Object.keys(KN).filter(k => c[k] || !KOPT[k]);
      return wrap(`${cutN}${tiles(c)}${NOTE}<ul class="as-wk">${days.map(d => {
        const x = M.days[d]; if (!x || !x.gs.length) return `<li><div class="as-wd"><b>${mdw(d)}</b><span class="n0">기록 없음</span></div></li>`;
        const q = counts(x.gs), L = ks.filter(k => q[k]).map(k => (KS[k] || KN[k]) + " " + q[k]);
        return `<li><button type="button" class="as-wd" data-asday="${d}"><b>${mdw(d)}</b><span>${x.start ? hm(x.start) + "~" + endTxt(d, x) : "근무 기록 없음"}</span><em>${L.join(" · ") || "센 것 없음"}</em><i aria-hidden="true">›</i></button></li>`; }).join("")}</ul>`);
    }
    const x = M.days[F.d];
    if (!x || !x.gs.length) return wrap(`<p class="as-none"><b>${mdw(F.d)} 이 직원 이름으로 남은 기록이 없습니다.</b></p>${NOTE}`);
    const c = counts(x.gs); if (F.k && !c[F.k]) F.k = "";
    const show = x.gs.filter(g => !F.k || g.ks.has(F.k)); let pd = F.d;
    const li = g => {
      const r = g.r, S = say(r), op = String(F.open) === String(r.id), d = kd(g.at), sep = d > pd ? `<li class="as-nx">다음 날 ${mdw(d)}</li>` : ""; pd = d > pd ? d : pd;
      const more = g.all.filter(z => z !== r), C = op ? changes(r, S.skip, S.s) : [];
      return sep + `<li class="${r.undone_by ? "un" : ""}"><button type="button" class="as-r" data-asr="${esc(r.id)}" aria-expanded="${op}"><time>${hm(g.at)}</time><span class="as-k">${r.col === "duty" ? "근무" : KS[g.k] || KN[g.k]}</span><span class="as-s">${esc(S.s)}</span><small>${r.undone_by ? "되돌림됨" : op ? "접기" : more.length ? "+" + more.length : ""}</small></button>${op ? `<div class="as-ex">${C.map(z => `<div>${esc(z)}</div>`).join("")}${more.slice(0, 20).map(z => `<div>함께 저장: ${esc(say(z).s)}</div>`).join("")}${more.length > 20 ? `<div>… 외 ${more.length - 20}줄</div>` : ""}${r.undone_by ? `<div>되돌림됨(${esc(r.undone_name || "")}${r.undone_at ? " · " + esc(fmt(r.undone_at)) : ""})</div>` : ""}${canUndo(r) ? `<button type="button" class="btn sm" data-alundo="${esc(r.id)}">되돌리기</button>` : r.undone_by || r.op === "undo" || r.op === "note" ? (C.length || more.length ? "" : `<div>더 볼 내용이 없습니다.</div>`) : `<div>되돌리기는 누른 본인 · ${esc(DEPT[rowDept(r)] || "그 부서")} 부서장 · OWNER만 할 수 있습니다.</div>`}</div>` : ""}</li>`; };
    const L = x.gs[x.gs.length - 1].all, lastAt = L[L.length - 1].at;
    return wrap(`${cutN}<p class="as-tm"><span>근무 시작 <b>${x.start ? hm(x.start) : "기록 없음"}</b></span><span>근무 끝 <b>${endTxt(F.d, x)}</b></span><span>첫 기록 <b>${hm(x.gs[0].at)}</b></span><span>마지막 기록 <b>${kd(lastAt) > F.d ? "다음 날 " : ""}${hm(lastAt)}</b></span></p>${tiles(c, true)}${NOTE}
      <ol class="as-tl">${show.map(li).join("")}</ol>
      <div class="as-ft"><span>저장된 줄 ${x.rows.length}개를 누른 순서대로 ${x.gs.length}줄로 보입니다.${F.k ? ` 지금 ${show.length}줄만 보는 중.` : ""}</span><button type="button" class="btn" data-as="towork">「업무 기록」에서 보기 · CSV</button></div>`);
  }
  // 전체 화면이 아니라 앱 화면 안(보관함 아래 메뉴)에 그린다: 앱이 자리(host)를 주면 같은 상자를 거기에 붙인다. 앱이 다시 그려도 상자는 그대로라 적던 글자 · 펼친 줄이 남는다
  function panel() {
    let box = document.getElementById("auditPanel");
    if (!box) { box = document.createElement("div"); box.id = "auditPanel"; box.setAttribute("aria-label", "감사 로그"); }
    return box;
  }
  function start() {
    st.open = true; if (st.sf.on !== kday()) { st.sf.on = st.sf.d = kday(); }   // 날이 바뀌면 오늘부터
    if (st.loginAvail === null) rpc("audit_logins", { p: { limit: 1 } }).then(() => true, () => false).then(v => { st.loginAvail = v; render(); });   // 0086이 있는 서버만
    if (st.tab === "staff") loadStaff(); else if (st.tab === "work") { loadPeople().then(render); render(); load(false); } else { render(); if (st.loginAvail) loadLogins(false); }
  }
  function show(host) {
    const box = panel(), fresh = !st.host || st.host !== host || box.parentNode !== host;
    if (!fresh) return;
    const again = st.host && st.shown;   // 앱이 화면을 다시 그린 것뿐이면(메뉴는 그대로) 새로 읽지 않는다
    box.classList.remove("sp"); box.classList.add("alpage"); box.removeAttribute("role"); box.hidden = false; host.appendChild(box); st.host = host; st.shown = true;
    if (!again) start();
  }
  const hide = () => { st.shown = false; st.host = null; };
  function open() {
    if (OPS.auditGo && OPS.auditGo()) return;   // 「보관함」 아래 메뉴와 같은 화면(이름 하나 — 원칙 6)
    const box = panel(); box.classList.remove("alpage"); box.classList.add("sp"); box.setAttribute("role", "dialog"); document.body.appendChild(box); hide();
    box.hidden = false; start();
  }
  // 직원 고름 · 뒤로(휴대폰): 앱의 뒤로가기 기록과 맞춘다(OPS.auditMoved)
  function pick(uid) { st.sf.uid = uid; st.sf.k = ""; if (uid) loadStaff(); else { st.sf.mine = null; render(); } moved(); }
  const moved = () => { try { if (OPS.auditMoved) OPS.auditMoved(); if (innerWidth <= 700) scrollTo(0, 0); } catch (e) {} };
  function staffClick(e) {
    const F = st.sf, q = s => e.target.closest(s), t = kday(); let x;
    if ((x = q("[data-asu]"))) { pick(x.dataset.asu); return true; }
    if ((x = q("[data-asd]"))) { F.d = minD(addDays(F.d, +x.dataset.asd * (F.per === "7" ? 7 : 1)), t); loadStaff(); return true; }
    if ((x = q("[data-asq]"))) { const k = x.dataset.asq; F.per = k === "7" ? "7" : "1"; F.d = k === "y" ? addDays(t, -1) : t; loadStaff(); return true; }
    if ((x = q("[data-asday]"))) { F.d = x.dataset.asday; F.per = "1"; F.k = ""; loadStaff(); return true; }
    if ((x = q("[data-ask]"))) { F.k = F.k === x.dataset.ask ? "" : x.dataset.ask; render(); return true; }
    if ((x = q("[data-asr]"))) { F.open = String(F.open) === x.dataset.asr ? 0 : x.dataset.asr; render(); const b = document.querySelector(`#auditPanel [data-asr="${x.dataset.asr}"]`); if (b) b.focus({ preventScroll: true }); return true; }
    if ((x = q("[data-as]"))) {
      const k = x.dataset.as;
      if (k === "off") { F.off = !F.off; render(); find(); } else if (k === "back") pick(""); else if (k === "again") loadStaff();
      else if (k === "towork") { st.f = Object.assign(st.f, { per: "x", from: F.d, to: F.d, uid: F.uid, dept: "", col: "", room: "", q: "" }); st.tab = "work"; load(false); }
      return true;
    }
    return false;
  }
  function find() {   // 이름 찾기: 다시 그리지 않고 감추기만(한글 조합이 끊기지 않게)
    const v = String(st.sf.find || "").trim().toLowerCase();
    document.querySelectorAll("#auditPanel .as-p[data-asn]").forEach(b => { b.hidden = !!v && b.dataset.asn.toLowerCase().indexOf(v) < 0; });
    document.querySelectorAll("#auditPanel .as-g").forEach(g => { g.hidden = ![...g.querySelectorAll(".as-p")].some(b => !b.hidden); });
  }
  document.addEventListener("input", e => { if (e.target.id === "asFind") { st.sf.find = e.target.value; find(); } });
  document.addEventListener("click", e => {
    if (e.target.closest("#auditBtn")) { open(); return; }
    const box = document.getElementById("auditPanel"); if (!box || box.hidden || !box.contains(e.target)) return;
    const b = e.target.closest("[data-al]"), p = e.target.closest("[data-alp]"), u = e.target.closest("[data-alundo]");
    if (st.tab === "staff" && staffClick(e)) return;
    if (b && b.dataset.al === "close") { box.hidden = true; st.open = false; return; }
    if (e.target.closest("[data-staffopen]")) { if (!st.shown) { box.hidden = true; st.open = false; } return; }   // 334: 로그인 기록 → 「직원·권한」 창(web/staff.js가 엶)
    if (b && b.dataset.al === "more") { load(true); return; }
    if (b && b.dataset.al === "csv") { csv(); return; }
    if (b && b.dataset.al === "auto") { st.auto = !st.auto; load(false); return; }
    const tb = e.target.closest("[data-altab]"); if (tb) { st.tab = tb.dataset.altab; render(); if (st.tab === "staff" && !st.sf.day) loadStaff(); if (st.tab === "work" && st.workPer !== st.f.per) load(false); if (st.tab === "login" && st.loginAvail && !st.lg.rows.length) loadLogins(false); return; }
    if (b && b.dataset.al === "lmore") { loadLogins(true); return; }
    const lp = e.target.closest("[data-allp]"); if (lp) { st.f.per = lp.dataset.allp; loadLogins(false); return; }
    if (p) { st.f.per = p.dataset.alp; render(); if (st.f.per !== "x") load(false); return; }
    if (u) { undo(u.dataset.alundo); return; }
  });
  document.addEventListener("submit", e => {
    if (e.target.id === "alL") { e.preventDefault(); const fd = new FormData(e.target); st.lg.uid = String(fd.get("uid") || ""); st.lg.act = String(fd.get("act") || ""); loadLogins(false); return; }
    if (e.target.id !== "alF") return; e.preventDefault();
    const fd = new FormData(e.target); ["from", "to", "uid", "dept", "col", "room", "q"].forEach(k => { if (fd.has(k)) st.f[k] = String(fd.get(k) || "").trim(); });
    if (st.f.per === "x" && st.f.from && st.f.to && st.f.from > st.f.to) { const x = st.f.from; st.f.from = st.f.to; st.f.to = x; }
    load(false);
  });

  // 메뉴 단추: 개인 계정 · OWNER · 부서장 + 서버에 audit_list가 있을 때만(0039 운영 적용 전에는 만들지 않음). 책임 매니저만으로는 없음(0052)
  async function probe() {
    try { await rpc("audit_list", { p: { limit: 1 } }); return true; } catch (e) { return false; }
  }
  G.OPS_AUDITLOG = {
    state: st, open, say, changes, roomName, show, hide, staffDays, counts,
    can: () => { const me = A(); return me.kind === "personal" && !!(me.owner || me.head) && !!sb() && st.avail === true; },   // 메뉴에 보일지 — 서버에 물어본 뒤(빈 메뉴 금지)
    sub: () => !!(st.shown && st.tab === "staff" && st.sf.uid), subClose: () => { st.sf.uid = ""; st.sf.mine = null; render(); },   // 뒤로가기: 고른 직원 → 직원 목록
    async mount() {
      const me = A();
      if (me.kind !== "personal" || !(me.owner || me.head) || !sb()) return;
      if (st.avail === null) { st.avail = await probe(); if (st.avail && OPS.auditReady) OPS.auditReady(); }
      if (!st.avail || document.getElementById("auditBtn")) return;
      const place = () => {
        const ap = document.querySelector("#acctDD .wpop") || document.querySelector(".me");
        if (!ap) { setTimeout(place, 300); return; }
        if (document.getElementById("auditBtn")) return;
        const btn = document.createElement("button"); btn.type = "button"; btn.className = "tgl"; btn.id = "auditBtn"; btn.textContent = "감사 로그";
        const lb = ap.querySelector("#lockBtn"); ap.insertBefore(btn, lb || null);
      };
      place();
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
