/* 데이터 정의: 부서, 업무 종류, 상태, 분류. 화면과 엔진이 모두 이 파일을 기준으로 한다. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};

  // 버전 번호(2026-12-09 대표 지시): main에 합친 횟수 ÷ 100(207번 → "v2.07"). 배포 때 index.html의 OPS_REL에 찍힌 값을 쓴다.
  //   손으로 적던 "v0.23"은 없앴다(버전은 한 곳). 배포본이 아니면(시험 페이지 · 내 컴퓨터) "dev".
  // 2027-01-01 대표 지시 634: 이 직함인 키핑 일반 직원 = 간편 화면 고정(web/easy.js). 이름은 여기 한 곳(영어는 js/i18n.js) — 바꾸면 이미 준 직함도 [정보 수정]에서 다시 골라야 한다
  OPS.EZ_TITLE = "룸메이드 간편"; OPS.isMaidTitle = v => { const s = String(v || "").trim(); return s === "룸메이드" || s === OPS.EZ_TITLE; };
  OPS.VERSION = typeof G.OPS_REL === "string" && /^\d+\.\d{2}$/.test(G.OPS_REL) ? "v" + G.OPS_REL : "dev";

  // 읽기 시간 제한(한 곳, 2026-12-29): 노트북이 잠들거나 망이 바뀌면 요청이 끝나지 않아 "읽는 중" 표시가 풀리지 않고, 새로고침할 때까지 다시 읽지 않았다.
  //   답이 없으면 요청을 끊고 Error("timeout")(code "TIMEOUT")를 던진다 → 부르는 쪽은 망이 끊긴 때와 같게 다룬다. 읽기에만 쓴다(저장은 끊어도 서버에 닿았을 수 있음)
  OPS.READ_MS = 15000;
  OPS.readT = async (q, ms) => {
    const c = typeof AbortController === "function" ? new AbortController() : null; let t;
    if (c && q && typeof q.abortSignal === "function") q = q.abortSignal(c.signal);
    const late = new Promise((_, no) => { t = setTimeout(() => { try { if (c) c.abort(); } catch (e) {} no(Object.assign(new Error("timeout"), { code: "TIMEOUT" })); }, ms || OPS.READ_MS); });
    try { return await Promise.race([q, late]); } finally { clearTimeout(t); }
  };

  // 현재 지점·설정 값(설정 화면에서 바뀜)
  OPS.CTX = { propertyId: "p1", propertyName: "", dayStart: "07:00", nightStart: "22:00", pwDept: "FM" };

  // 부서
  OPS.DEPTS = [
    // en·code는 화면 표시용. 저장 값(id)은 그대로 둔다(기존 기록 호환)
    { id: "FO", name: "프론트", en: "Front Office", code: "FO" },
    { id: "HK", name: "키핑", en: "Housekeeping", code: "HK" },
    { id: "FM", name: "시설", en: "Engineering", code: "ENG" },
    { id: "MG", name: "SYSTEM OWNER", en: "System Owner", code: "OWN" }     // 프로그램 전체 관리자 = 소유자 전용
  ];
  OPS.isMgr = r => r === "MG" || r === "MN";
  // [web] 매니지먼트(MN) 칸은 없앴다. 예전 기록의 MN은 이름만 읽는다. 전체 관리는 SYSTEM OWNER(MG), 부서 관리는 각 부서의 부서장
  OPS.deptName = id => (OPS.DEPTS.find(d => d.id === id) || {}).name || (id === "MN" ? "매니지먼트(예전)" : id) || "";

  // 근무 파트: v0.21(2026-11-25)부터 화면에서 구분하지 않음. 예전 기록의 part 값을 읽을 때와 화면 자동 밝기(guessPart)에만 남겨 둠
  OPS.PARTS = [
    { id: "day", name: "주간 파트" },
    { id: "night", name: "야간 파트" }
  ];
  OPS.partName = id => (OPS.PARTS.find(p => p.id === id) || {}).name || "";
  // 가정: 07:00~21:59 주간, 그 외 야간. 화면에서 바꿀 수 있다.
  const hm2min = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : null; };
  OPS.guessPart = (d = new Date()) => {
    const a = hm2min(OPS.CTX.dayStart), b = hm2min(OPS.CTX.nightStart), n = d.getHours() * 60 + d.getMinutes();
    if (a == null || b == null || a === b) return "day";
    return a < b ? (n >= a && n < b ? "day" : "night") : (n >= a || n < b ? "day" : "night");
  };

  // 업무 종류와 기본으로 받는 부서
  OPS.KINDS = [
    { id: "issue", name: "이슈", to: "FO" },
    { id: "request", name: "고객 요청", to: "HK" },
    { id: "clean", name: "청소", to: "HK" },
    { id: "inspect", name: "점검", to: "HK" },
    { id: "repair", name: "수리", to: "FM" },
    { id: "check", name: "체크 미완료", to: "FO" },
    { id: "pwchange", name: "비번 변경", to: "FM" }
  ];
  OPS.kindName = id => (OPS.KINDS.find(k => k.id === id) || {}).name || id || "";
  OPS.defaultTo = kind => (OPS.KINDS.find(k => k.id === kind) || {}).to || "FO";

  // 업무 상태: 데이터는 7단계, 화면은 4묶음
  OPS.STATUS = ["접수", "배정", "진행 중", "완료 대기", "완료", "보류", "취소"];
  OPS.GROUP = { "접수": "대기", "배정": "대기", "진행 중": "진행", "완료 대기": "진행", "완료": "완료", "취소": "완료", "보류": "보류" };
  OPS.OPEN = new Set(["접수", "배정", "진행 중", "완료 대기", "보류"]);

  // 허용되는 상태 이동
  OPS.FLOW = {
    "접수": ["배정", "진행 중", "보류", "취소"],
    "배정": ["진행 중", "접수", "보류", "취소"],
    "진행 중": ["완료 대기", "완료", "보류"],
    "완료 대기": ["완료", "진행 중"],
    "보류": ["진행 중", "접수", "취소"],
    "완료": ["진행 중"],
    "취소": []
  };

  OPS.PRIORITY = ["긴급", "주의", "일반"];
  OPS.PRIORITY_RANK = { "긴급": 0, "주의": 1, "일반": 2 };

  // 컴플레인 기록부(서초·속초)에서 가져온 이슈 분류
  OPS.DEFAULT_CATEGORIES = ["냉방/난방", "수도/배관", "전기/조명", "전자기기/IT", "소음", "안전/보안", "청소/위생", "예약/정산", "직원응대", "기타"];
  OPS.CATEGORIES = OPS.DEFAULT_CATEGORIES.slice();

  // 인수인계 정리(서초)에서 가져온 인수인계 분류
  OPS.HANDOVER_TAGS = ["후속 필요", "예약/결제", "VIP", "픽업", "보관물", "시설/민원", "공지"];

  // 객실 정비 상태. 판매 가능 여부는 윙스가 기준이므로 두지 않는다.
  OPS.HK_STATUS = ["재실", "퇴실·청소 전", "청소 중", "청소 완료·점검 전", "점검 완료", "사용불가"];

  // 그날 객실 상태(예약표 기준)
  OPS.STAY = ["퇴실", "퇴실·입실", "입실", "연박", "공실"];
  // 현황에서 기본으로 숨기는 일상 업무
  OPS.ROUTINE = new Set(["clean", "inspect"]);

  // [web] 2026-12-18 결정 61(모든 버튼 되돌리기 — 추가만 되는 기록은 취소 기록 + 화면 원래대로): 0039 audit_undo는 추가만 되는 모음
  //   (근무 duty · 인수인계 handovers · 전달 handoffs · 업무 이력 taskEvents · 하루 기록 daySnap)을 되돌릴 때 원래 문서는 그대로 두고
  //   "<id>__cancel"(cancelOf = 원래 id) 문서를 하나 더 만든다. 읽는 쪽이 이 둘을 함께 빼야 화면이 원래대로 돌아간다. DB 변경 없음
  OPS.liveDocs = list => { const L = list || [], c = new Set(); L.forEach(x => { if (x && x.cancelOf) c.add(String(x.cancelOf)); }); return c.size || L.some(x => x && x.cancelOf) ? L.filter(x => x && !x.cancelOf && !c.has(String(x.id))) : L; };
  // 저장소 모음 이름
  OPS.COL = {
    property: "property",
    rooms: "rooms",
    staff: "staff",
    shifts: "shifts",
    tasks: "tasks",
    events: "taskEvents",
    checklists: "checklists",
    checkRuns: "checkRuns",
    handovers: "handovers",
    roomDays: "roomDays",
    roomNotes: "roomNotes",
    roomSvc: "roomSvc",
    manualStays: "manualStays",
    deliveries: "deliveries",
    stayIndex: "stayIndex",
    stock: "stock",
    linenCfg: "linenCfg",   // [web] 2026-12-07 린넨 기준표(인실별 기본 수량 · 객실 타입별 인실). 저장 = SYSTEM OWNER · 키핑 부서장(DB 규칙 0031)
    roomPlan: "roomPlan",   // [web] 2026-12-28 객실 구조(도면 자료 · 호수별 침대 배치, web/room-plan.js). 저장 = 도면 SYSTEM OWNER · 배치 키핑 부서장까지(DB 규칙 0112)
    lostFound: "lostFound",
    settings: "settings"
  };
})(typeof window !== "undefined" ? window : globalThis);
