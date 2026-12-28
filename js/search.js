/* [web] 2026-12-07 업무 검색 1차(AI 없음, 대표 결정 12-07): "무엇을 찾나요?" — 업무 이름·낱말로 해당 화면을 바로 찾는다.
   이 파일 = 낱말 사전 한 곳 + 순수 계산(find). 화면(DOM)·저장·서버를 만지지 않는다(node에서 그대로 시험: tools/qa/search-test.js).
   그리기·이동·권한 거르기(메뉴 = tabOk, 정산 = #extLinks에 그려진 링크)·최근 목록 저장은 js/app.js가 한다.
   공개 저장소: 손님 정보·직원 이름·객실 번호·금액 같은 실제 운영 값은 넣지 않는다. 낱말은 직원이 화면을 찾을 때 쓰는 말만.
   to(가는 곳) — 모두 app.js에 이미 있는 상태만 쓴다:
     tab = 메뉴(TABS id) · bf = 현황판 거르기(st.bf) · ak = 보관함 종류(st.ak) · send = 처리 대기 "보내기" 종류(st.sendType) · nl = 야간 기록 종류(st.nl.kind)
     ctab = 커맨드 센터 탭(chat · arr · ntc) · tq = 템플릿 찾기 칸에 넣을 말 · ctm = 「내일 청소표 만들기」 칸을 펴서 엶(2026-12-23 재검수 A16)
     dp = 도어락 비번을 볼 수 있는 사람에게만 · audit = 내 계정 안 「감사 로그」 단추(그려진 사람만 — 못 보면 결과 대신 까닭 한 줄 UI.noAudit)
     guide = 처음 쓰는 분("start") · 용어집("terms") 창 · ext = 옆 메뉴 정산 칸(#extLinks)의 링크 id(그 사람에게 그려진 링크만 — 볼 사람 판정은 app.js settleCan 한 곳)
   roles · mg = 메뉴(TABS)와 같은 모양. 그 화면 안에서 프론트·관리 화면에만 그려지는 칸(예약표 반영 · 프론트 도구)을 다른 부서 결과에서 뺀다(더 넓히는 일은 없다). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const FO = ["FO", "MG", "MN"];
  // 화면 글자(한국어 · 영어). 찾기 창은 이 글자를 그대로 쓴다(data-noi18n — 사전 번역을 한 번 더 거치지 않는다)
  const UI = {
    ko: { btn: "무엇을 찾나요?", title: "무엇을 찾나요?", ph: "예: 분실물, 불출, 인수인계", recent: "최근에 찾은 것", common: "자주 찾는 것", noAudit: "감사 로그는 부서장과 SYSTEM OWNER의 개인 계정에서만 볼 수 있습니다.", none: "맞는 화면을 찾지 못했습니다. 메뉴에서 찾아 주세요.", menu: "메뉴", close: "닫기", note: "호수 · 날짜를 같이 적으면 그 조건으로 걸러서 엽니다(예: 10월 7일 518호 분실물). 호수 뒤에 \"기록\"을 적으면 그 방의 객실 이력을 엽니다. 적은 글자는 저장하지 않습니다.", filt: "걸러서 열기", filtOk: "조건으로 걸러서 열었습니다", noDay: "청소 기록이 OPS에 없습니다(예약표를 올리기 전 날짜).", hist: "객실 이력", noRoom: "없는 호수입니다", histSub: "업무 · 시설 · 청소 · 불출 · 분실물 · 바로 열기" },
    en: { btn: "Find", title: "What are you looking for?", ph: "e.g. lost item, towels, handover", recent: "Recently opened", common: "Often used", noAudit: "The audit log is only for department heads and the SYSTEM OWNER (personal accounts).", none: "No matching screen. Please look in the menu.", menu: "Menu", close: "Close", note: "Add a room number or date to open a filtered list (e.g. 10/7 518 lost item). Room number + \"history\" opens that room's history. What you type is not saved.", filt: "open filtered", filtOk: "— filtered list opened", noDay: "has no cleaning record in OPS (before the reservation sheet was uploaded).", hist: "Room history", noRoom: "no such room", histSub: "tasks · repairs · cleaning · supplies · lost items · open now" }
  };
  // 메뉴 이름의 영어(한국어 이름은 app.js TABS에서 읽는다 — 한 곳에서만 관리)
  const TAB_EN = { center: "Command center", board: "Room board", svc: "Cleaning", rplan: "Room layout", work: "Pending", tpl: "Templates", desk: "Linen & Laundry", shift: "Handover", nlog: "Night log", rooms: "Archive", dash: "Stats", naudit: "Issues & month close", settings: "Settings" };
  const ENTRIES = [
    // ---- 커맨드 센터(채팅 서버가 있을 때만 메뉴에 있음) ----
    { id: "chat", ko: "업무 대화", en: "Team chat", to: { tab: "center", ctab: "chat" }, sub: ["업무 대화", "Chat"], w: ["커맨드 센터", "채팅", "대화", "단톡", "카톡", "chat", "team chat", "command center"] },
    { id: "arr", ko: "금일 입실 · 노쇼", en: "Arrivals · no-show", roles: FO, to: { tab: "center", ctab: "arr" }, sub: ["금일 입실", "Arrivals"], w: ["입실", "체크인", "금일 입실", "오늘 입실", "입실 처리", "입실 명단", "노쇼", "노쇼 처리", "안 온 손님", "윙스 대조", "check-in", "checkin", "check in", "arrivals", "no-show", "no show", "noshow"] },
    { id: "papa", ko: "PAPA 픽업 · 샌딩 예약", en: "PAPA airport rides", roles: FO, to: { tab: "rooms", ak: "papa" }, sub: ["PAPA", "PAPA"], w: ["파파", "PAPA", "픽업", "샌딩", "공항 픽업", "공항 샌딩", "공항 차", "밴 예약", "papa van", "airport pickup", "drop-off"] },   // PAPA(web/papa.js): 볼 수 있는 계정에서만(app.js findOk)
    { id: "notice", ko: "공지", en: "Notices", to: { tab: "center", ctab: "ntc" }, sub: ["공지", "Notices"], w: ["공지사항", "부서 공지", "전체 공지", "공지 쓰기", "notice", "notices", "announcement"] },
    // ---- 현황판 ----
    { id: "board", ko: "운영판", en: "Operations board", to: { tab: "board" }, w: ["현황판", "객실 현황", "객실 상태", "객실판", "방 상태", "전체 객실", "배치도", "room status", "rooms", "floor plan"] },
    { id: "rplan", ko: "객실 구조", en: "Room layout", to: { tab: "rplan" }, w: ["객실 배치", "방 구조", "침대 배치", "침대 방향", "침대 위치", "가구 배치", "객실 도면", "도면", "방 모양", "구조 타입", "토퍼 위치", "room layout", "room plan", "bed layout", "bed position", "furniture"] },
    { id: "out", ko: "오늘 퇴실 객실", en: "Today's check-outs", to: { tab: "board", bf: "c-out" }, sub: ["오늘 퇴실", "Check-out"], w: ["퇴실", "체크아웃", "나가는 방", "퇴실 객실", "check-out", "checkout", "check out", "departures"] },
    { id: "in", ko: "입실 예정 객실", en: "Today's check-ins", to: { tab: "board", bf: "c-in" }, sub: ["입실 예정", "Check-in"], w: ["입실", "체크인", "도착", "들어오는 방", "입실 객실", "check-in", "checkin", "check in", "arrivals"] },
    { id: "roomhist", ko: "객실 이력", en: "Room history", to: { tab: "board" }, sub: ["객실 누르기 › 객실 이력", "Tap a room › Room history"], w: ["호수 히스토리", "히스토리", "객실 히스토리", "방 히스토리", "호수 이력", "방 이력", "객실 기록", "방 기록", "호수 기록", "room history", "room log", "room records"] },
    { id: "invoice", ko: "인보이스 만들기", en: "Invoice", roles: FO, to: { tab: "board" }, sub: ["객실 누르기 › 인보이스", "Tap a room › Invoice"], w: ["인보이스", "영수증", "청구서", "숙박 확인서", "invoice", "receipt", "bill"] },
    { id: "stay", ko: "재실(연박) 객실", en: "In-house rooms", to: { tab: "board", bf: "c-stay" }, sub: ["재실", "In-house"], w: ["재실", "연박", "투숙 중", "묵는 방", "in-house", "inhouse", "stay-over", "stayover"] },
    { id: "vip", ko: "VIP 객실", en: "VIP rooms", to: { tab: "board", bf: "c-vip" }, sub: ["VIP", "VIP"], w: ["vip", "브이아이피", "귀빈", "vip 인스펙"] },
    { id: "ready", ko: "입실 가능 객실", en: "Ready rooms", to: { tab: "board", bf: "c-ready" }, sub: ["입실 가능", "Ready"], w: ["입실 가능", "준비된 방", "준비 끝난 방", "점검 끝난 방", "인스펙 끝난 방", "ready", "inspected rooms"] },
    { id: "vacant", ko: "공실", en: "Vacant rooms", to: { tab: "board", bf: "c-free" }, sub: ["공실", "Vacant"], w: ["빈 방", "빈방", "빈 객실", "오늘 밤 공실", "남는 방", "vacant", "empty rooms", "free rooms"] },
    // ---- 청소·재실 ----
    { id: "svc", ko: "청소표", en: "Cleaning list", to: { tab: "svc" }, w: ["청소·재실", "청소", "청소 목록", "오늘 청소", "내 방", "담당 객실", "재실 청소", "퇴실 청소", "청소 시작", "청소 완료", "청소 시간", "하우스키핑", "cleaning", "housekeeping", "my rooms", "clean"] },
    { id: "ctmake", ko: "내일 청소표 만들기", en: "Make tomorrow's cleaning list", roles: FO, to: { tab: "svc", ctm: true, at: "ctmCard" }, sub: ["내일 청소표 만들기", "Tomorrow's list"], w: ["내일 청소표", "청소표 만들기", "청소표 제작", "내일 청소", "tomorrow's list", "tomorrow cleaning"] },
    { id: "resv", ko: "예약표 올리기 · 예약 추가", en: "Upload reservation sheet", roles: FO, to: { tab: "svc", at: "resvUpCard" }, sub: ["예약표 반영", "Reservation sheet"], w: ["예약표", "예약표 반영", "예약표 올리기", "예약 추가", "새 예약", "엑셀 올리기", "reservation sheet", "upload reservations", "add booking", "booking sheet"] },
    { id: "staynote", ko: "재실 안내 보내기", en: "Stay-over notice", roles: FO, to: { tab: "svc" }, sub: ["재실 안내", "Stay-over notice"], w: ["재실 안내", "재실 문자", "청소 문자", "안내 보냄", "안 보낸 방", "재실 청소 안내", "stay-over notice", "cleaning notice", "notice sent"] },
    // ---- 처리 대기 ----
    { id: "work", ko: "처리 대기", en: "Pending", to: { tab: "work" }, w: ["작업대", "남은 일", "받은 업무", "할 일", "업무 목록", "새로 온 업무", "진행 중", "완료 확인", "보류", "넘어온 것", "인수 확인", "pending", "workbench", "tasks", "to-do", "todo", "inbox", "my tasks"] },
    { id: "deliv", ko: "불출", en: "Supplies delivery", to: { tab: "work", send: "deliv" }, sub: ["불출", "Supplies"], w: ["불출 요청", "수건", "타월", "어메니티", "생수", "휴지", "베개", "이불", "칫솔", "슬리퍼", "갖다 드리기", "객실로 보내기", "supplies", "towel", "towels", "amenity", "amenities", "delivery", "bring to room"] },
    { id: "send-repair", ko: "수리 요청", en: "Repair request", to: { tab: "work", send: "repair" }, sub: ["보내기 › 수리", "Send › Repair"], w: ["수리", "하자", "하자 접수", "시설 하자", "고장", "누수", "막힘", "에어컨", "전등", "보일러", "온수", "리모컨", "시설 요청", "고쳐", "repair", "broken", "maintenance", "fix", "not working", "leak"] },
    { id: "send-request", ko: "고객 요청 보내기", en: "Guest request", to: { tab: "work", send: "request" }, sub: ["보내기 › 고객 요청", "Send › Guest request"], w: ["고객 요청", "손님 요청", "요청 보내기", "모닝콜", "택시", "짐 보관", "guest request", "request", "wake-up call", "luggage"] },
    { id: "send-issue", ko: "이슈 보내기", en: "Report an issue", to: { tab: "work", send: "issue" }, sub: ["보내기 › 이슈", "Send › Issue"], w: ["이슈", "이슈 등록", "문제 알리기", "불만 접수", "소음", "냄새", "벌레", "청결", "issue", "report issue", "problem", "noise", "smell"] },
    { id: "send-clean", ko: "청소 요청 보내기", en: "Cleaning request", to: { tab: "work", send: "clean" }, sub: ["보내기 › 청소", "Send › Cleaning"], w: ["청소 요청", "추가 청소", "재청소", "다시 청소", "cleaning request", "extra cleaning", "re-clean"] },
    { id: "send-inspect", ko: "점검 요청 보내기", en: "Inspection request", to: { tab: "work", send: "inspect" }, sub: ["보내기 › 점검", "Send › Inspection"], w: ["점검 요청", "점검", "인스펙 요청", "객실 점검", "inspection", "inspect", "room check"] },
    { id: "doorpw", ko: "도어락 비번 보기", en: "View door code", to: { tab: "board", dp: true }, sub: ["객실 누르기 › 도어락 비번", "Tap a room › Door code"], w: ["도어락 비번", "비번", "객실 비번", "방 비번", "비밀번호", "도어락 번호", "도어락", "door code", "door lock code"] },
    { id: "pwchange", ko: "비번 변경 요청", en: "Door code change request", to: { tab: "work", send: "pwchange" }, sub: ["보내기 › 비번 변경", "Send › Door code change"], w: ["비번 변경", "비밀번호 변경", "도어락 비번", "비번", "door code", "door lock code", "password change"] },
    { id: "roomchange", ko: "룸체인지", en: "Room change", roles: FO, to: { tab: "work" }, sub: ["프론트 도구", "Front tools"], w: ["객실 변경", "방 바꾸기", "방 변경", "객실 이동", "방 옮기기", "룸 체인지", "room change", "room move", "switch room", "move room"] },
    // ---- 템플릿 ----
    { id: "tpl", ko: "고객 응대 템플릿", en: "Guest message templates", to: { tab: "tpl" }, w: ["템플릿", "고객 응대", "안내 문구", "안내 문자", "문자", "메시지", "응대 문구", "답장", "template", "templates", "guest message", "canned reply", "reply text", "script"] },
    { id: "tpl-wifi", ko: "와이파이 안내 문구", en: "Wi-Fi message", roles: FO, to: { tab: "tpl", tq: "와이파이" }, sub: ["찾기: 와이파이", "Search: Wi-Fi"], w: ["와이파이", "인터넷", "무선 인터넷", "wifi", "wi-fi", "internet"] },
    { id: "tpl-park", ko: "주차 안내 문구", en: "Parking message", roles: FO, to: { tab: "tpl", tq: "주차" }, sub: ["찾기: 주차", "Search: parking"], w: ["주차", "주차장", "주차 요금", "주차 등록", "parking", "car park"] },
    { id: "tpl-refund", ko: "환불 · 취소 안내 문구", en: "Refund message", roles: FO, to: { tab: "tpl", tq: "환불" }, sub: ["찾기: 환불", "Search: refund"], w: ["환불", "환불 규정", "예약 취소", "취소 수수료", "refund", "cancellation"] },
    { id: "tpl-extend", ko: "연장 안내 문구", en: "Extend-stay message", roles: FO, to: { tab: "tpl", tq: "연장" }, sub: ["찾기: 연장(날짜는 예약표에서 고침)", "Search: extend (change dates in the reservation sheet)"], w: ["연장", "숙박 연장", "연박 연장", "하루 더", "extend", "extension", "extend stay"] },
    // ---- 분실물(보관함 한 곳, 2026-12-17) · 린넨 · 세탁 ----
    { id: "lost", ko: "분실물", en: "Lost & found", to: { tab: "rooms", ak: "lost", at: "lostCard" }, sub: ["분실물", "Lost items"], w: ["분실", "유실물", "습득물", "잃어버린", "두고 간", "놓고 간", "발견된 것", "lost", "found", "lost item", "left behind", "forgotten"] },
    { id: "parcel", ko: "택배", en: "Parcels", roles: FO, parcel: true, to: { tab: "rooms", ak: "parcel", at: "pcCard" }, sub: ["받기 · 찾아감", "Receive · hand over"], w: ["택배", "소포", "송장", "택배 보관", "배송", "물건 왔", "parcel", "package", "delivery box", "courier"] },
    { id: "stock", ko: "재고 실사 적기", en: "Count stock", to: { tab: "desk", at: "stkCard" }, sub: ["실사 적기", "Count stock"], w: ["재고", "수건 재고", "린넨", "린넨실", "수건 수량", "재고 수량", "세탁", "세탁 대조", "폐기", "폐수건", "laundry", "towel stock", "linen", "stock", "inventory"] },
    // ---- 교대·인수인계 ----
    { id: "handover", ko: "인수인계", en: "Shift handover", to: { tab: "shift" }, sub: ["인수인계 기록", "Handover records"], w: ["교대", "인계", "인수", "인수인계 기록", "인수인계 받기", "다음 근무자", "전달 사항", "넘겨받은 일", "handover", "hand over", "shift notes", "next shift"] },
    { id: "shift-close", ko: "근무 시작 · 근무 끝", en: "Start · end my shift", to: { tab: "shift" }, sub: ["지금 남은 것 · 근무 끝", "Left to do · End shift"], w: ["근무 시작", "근무 끝", "마감", "퇴근", "출근", "남은 것", "지금 남은 것", "end shift", "start shift", "close shift", "clock out", "left to do"] },
    // ---- 야간 기록 ----
    { id: "nlog-re", ko: "예약 오류 · 특이사항 적기", en: "Reservation error note", to: { ext: "settleLink" }, sub: ["+ 이 날 특이사항 적기", "Add a note for the day"], w: ["예약 오류", "예약 실수", "금액 정정", "판매가", "입금가", "요금 오류", "reservation error", "booking error", "rate correction", "wrong rate"] },
    { id: "nlog-cp", ko: "시설·컴플레인 기록", en: "Facility & complaint log", to: { tab: "nlog", nl: "cp" }, sub: ["시설·컴플레인", "Facility · complaints"], w: ["컴플레인", "불만", "항의", "시설 기록", "야간 기록", "밤 기록", "complaint", "complaints", "night log", "facility log"] },
    { id: "nlog-close", ko: "이상 없음 확인", en: "Nothing to report", to: { ext: "settleLink" }, sub: ["일일 정산", "Daily settlement"], w: ["야간 마감", "이상 없음", "밤 마감", "close night", "nothing to report", "night close"] },
    // ---- 보관함 ----
    { id: "arch", ko: "보관함", en: "Archive", to: { tab: "rooms" }, w: ["끝난 업무", "지난 기록", "완료된 업무", "과거 기록", "기록 찾기", "예전 기록", "증빙", "archive", "history", "past records", "finished tasks", "done"] },
    { id: "arch-issue", ko: "끝난 이슈", en: "Past issues", to: { tab: "rooms", ak: "issue" }, sub: ["이슈", "Issues"], w: ["지난 이슈", "이슈 기록", "반복 객실", "past issues", "issue history", "repeat rooms"] },
    { id: "arch-repair", ko: "끝난 수리", en: "Past repairs", to: { tab: "rooms", ak: "repair" }, sub: ["수리", "Repairs"], w: ["지난 수리", "지난 하자", "하자 기록", "수리 기록", "수리 이력", "repair history", "past repairs"] },
    { id: "arch-deliv", ko: "끝난 불출", en: "Past deliveries", to: { tab: "rooms", ak: "deliv" }, sub: ["불출", "Supplies"], w: ["지난 불출", "불출 기록", "불출 이력", "past deliveries", "delivery history"] },
    { id: "arch-lost", ko: "분실물 기록", en: "Lost item records", to: { tab: "rooms", ak: "lost" }, sub: ["분실물", "Lost items"], w: ["지난 분실물", "분실물 이력", "반환한 분실물", "lost item history", "returned items"] },
    { id: "arch-hand", ko: "인수인계·마감 기록", en: "Past handovers", to: { tab: "rooms", ak: "hand" }, sub: ["인수인계·마감", "Handovers"], w: ["지난 인수인계", "마감 기록", "인수인계 이력", "past handovers", "handover history"] },
    { id: "arch-ooo", ko: "판매 중지 기록", en: "Off-sale records", to: { tab: "rooms", ak: "ooo" }, sub: ["판매 중지", "Off sale"], w: ["판매 중지", "판매 불가", "막은 객실", "off sale", "out of order", "ooo", "blocked rooms"] },
    { id: "arch-photo", ko: "사진 붙은 기록", en: "Records with photos", to: { tab: "rooms", ak: "photo" }, sub: ["📷 사진", "Photos"], w: ["사진", "사진 보기", "사진 찾기", "photo", "photos", "picture", "pictures"] },
    // ---- 통계 · 정산(관리자) ----
    { id: "dash", ko: "통계", en: "Stats", to: { tab: "dash" }, w: ["분석", "처리 시간", "부서별 열린 업무", "오래 열린 업무", "운영 기록", "업무 처리 분석", "stats", "statistics", "analytics", "kpi", "numbers"] },
    { id: "naudit", ko: "특이사항", en: "Settlement notes", to: { tab: "naudit" }, w: ["특이사항", "특이사항 찾기", "미처리", "처리 예정일", "환불 대기", "issues", "settlement notes"] },
    { id: "naudit-mg", ko: "월 매출 · 정산 마감", en: "Month close", roles: ["MG", "MN"], to: { tab: "naudit" }, w: ["정산 마감", "마감 차수", "월정산 특이사항", "보고서", "엑셀 내려받기", "month close", "report"] },
    { id: "settle-db", ko: "DB 명단", en: "Guest DB file", to: { ext: "settleDbLink" }, w: ["db 명단", "디비 명단", "db 변환", "명단 파일", "db list", "guest list file"] },
    { id: "settle-clean", ko: "청소 정산", en: "Cleaning settlement", to: { ext: "settleCleanLink" }, w: ["청소 정산", "청소 단가", "청소 업체 정산", "더티룸", "배달 정산", "cleaning settlement", "cleaning cost", "cleaning invoice"] },
    { id: "settle-daily", ko: "일일 정산", en: "Daily settlement", to: { ext: "settleLink" }, w: ["일일 정산", "일정산", "하루 정산", "정산 대조", "플랫폼 정산 파일", "daily settlement", "reconciliation", "daily close"] },
    { id: "settle-month", ko: "월 정산", en: "Monthly settlement (new)", to: { ext: "settleMonthLink" }, w: ["월 정산", "월정산", "정산", "월 매출", "매출", "총 매출", "목표매출", "달성률", "occ", "adr", "revpar", "revenue", "sales", "month-end", "귀속 매출", "지급 내역 대조", "monthly settlement", "month-end settlement"] },
    // ---- 설정 · 안내 ----
    { id: "settings", ko: "설정", en: "Settings", to: { tab: "settings" }, w: ["내 화면", "환경 설정", "기기 설정", "settings", "preferences", "options"] },
    { id: "set-display", ko: "글자 크기 · 주간 모드 · 다크 모드 · 언어", en: "Text size · day / dark mode · language", to: { tab: "settings" }, sub: ["내 화면", "My screen"], w: ["글자 크게", "글자 크기", "큰 글씨", "화면 밝기", "어둡게", "밝게", "야간 화면", "다크 모드", "영어", "언어", "쉬운 화면", "안내 문구 숨기기", "font size", "text size", "dark mode", "brightness", "theme", "language", "english", "korean"] },
    { id: "set-sound", ko: "알림 소리", en: "Alert sound", to: { tab: "settings" }, sub: ["내 화면", "My screen"], w: ["소리", "알림", "진동", "무음", "소리 끄기", "소리 켜기", "sound", "notification", "alert", "mute", "volume"] },
    { id: "set-pin", ko: "내 PIN 바꾸기", en: "Change my PIN", to: { tab: "settings" }, sub: ["내 화면(개인 계정)", "My screen (personal account)"], w: ["pin", "핀 번호", "핀번호", "내 비밀번호", "pin 변경", "로그인 번호", "change pin", "my pin", "login pin"] },
    { id: "set-staff", ko: "직원·계정 관리", en: "Staff accounts", to: { tab: "settings" }, sub: ["직원·계정 관리(부서장·관리자)", "Staff accounts (heads · owner)"], w: ["직원 관리", "가입 승인", "직원 목록", "직함", "pin 초기화", "잠금 해제", "계정", "staff", "accounts", "approve sign-up", "reset pin", "unlock account"] },
    { id: "set-rooms", ko: "지점 · 객실 · 분류 설정", en: "Property · rooms · categories", to: { tab: "settings" }, sub: ["지점 · 객실 · 분류(SYSTEM OWNER)", "Property setup (SYSTEM OWNER)"], w: ["지점", "객실 등록", "동과 객실", "이슈 분류", "룸 믹스", "운영 제외 객실", "데이터 내보내기", "property", "room setup", "categories", "room mix", "export data"] },
    { id: "audit", ko: "감사 로그", en: "Audit log", to: { audit: true }, sub: ["감사 로그", "Audit log"], w: ["감사 로그", "감사로그", "감사 기록", "로그인 기록", "누가 했는지", "누가 바꿨는지", "audit log", "audit", "login history"] },
    { id: "guide", ko: "처음 쓰는 분 안내", en: "Getting started", to: { guide: "start" }, w: ["처음 쓰는 분", "사용법", "사용 방법", "시작 안내", "도움말", "매뉴얼", "쓰는 법", "guide", "help", "getting started", "manual", "tutorial"] },
    { id: "terms", ko: "용어집", en: "Glossary", to: { guide: "terms" }, w: ["용어", "낱말 뜻", "무슨 뜻", "말뜻", "약어", "glossary", "terms", "meaning", "what does it mean"] }
  ];
  // 빈 칸일 때 보여 줄 "자주 찾는 것"(부서별, 최대 6). 볼 수 없는 것은 app.js가 뺀다
  const COMMON = {
    FO: ["lost", "deliv", "tpl", "handover", "resv", "arch"],
    HK: ["svc", "deliv", "lost", "stock", "send-repair", "handover"],
    FM: ["work", "arch-repair", "handover", "board", "send-issue", "guide"],
    MG: ["dash", "settle-daily", "work", "arch", "set-staff", "settle-month"]
  };
  COMMON.MN = COMMON.MG;

  // ---- 찾기(순수 계산) ----
  // 묻는 말에 붙는 낱말은 버린다("분실물 어디서 봐?" → 분실물)
  const FILLER = new Set(("어디 어디서 어디에 어디에서 어디로 어디야 어디있어 어떻게 어떡해 어케 봐 봐요 보나요 보는 보기 볼 보려면 하나요 해요 해 하는 하지 하려면 할 방법 좀 뭐 무엇 찾아 찾기 찾는 찾아줘 있어 있나요 있어요 알려줘 알려 싶어요 싶어 하고 화면 메뉴 거 것 수 " +
    "where how do does i the to a an is are can find see what of in on for my me show screen page go it we you please which and or").split(" "));
  const norm = s => String(s == null ? "" : s).toLowerCase().replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ]+/g, " ").replace(/\s+/g, " ").trim();
  const ASCII = /^[0-9a-z ]+$/;
  // 낱말 w가 묻는 말 q 안에 들어 있나: 영어·숫자는 낱말 단위로("fixture" 안의 "fix"는 아님), 한글은 붙여 쓴 조사까지("분실물은")
  const inQuery = (q, w) => ASCII.test(w) ? (" " + q + " ").includes(" " + w + " ") : q.includes(w);
  // 띄어쓰기만 다른 말도 같은 말("DB명단" = "db 명단"). 띄어 쓴 사전 낱말만, 3글자부터(짧은 말이 다른 말 사이에 걸리지 않게)
  const tight = s => s.replace(/ /g, "");
  const sameTight = (q, w) => w.includes(" ") && /[가-힣]/.test(w) && tight(w).length >= 3 && tight(q).includes(tight(w));
  // 묻는 말의 낱말 t가 사전 낱말 w의 앞머리(더 높게) · 일부인가: 영어는 낱말 앞머리만("ost"는 lost가 아님)
  const part = (t, w) => {
    if (w.startsWith(t)) return 20 + t.length;
    if (ASCII.test(t)) return w.split(" ").some(p => p.startsWith(t)) ? 10 + t.length : 0;
    return w.includes(t) ? 10 + t.length : 0;
  };
  const IDX = ENTRIES.map(e => ({ e, titles: [norm(e.ko), norm(e.en)], words: e.w.map(norm) }));
  function score(x, q, toks) {
    let whole = 0; const bare = toks.join(" ");
    x.titles.forEach(t => { if (t && (q === t || inQuery(q, t) || sameTight(q, t))) whole = Math.max(whole, 80 + t.length); });   // 제목이 가장 높다
    x.words.forEach(w => { if (w.length >= 2 && (inQuery(q, w) || sameTight(q, w))) whole = Math.max(whole, 40 + w.length); });       // 긴 낱말일수록 높다
    if (bare && x.words.some(w => w === bare || w === q || (w.includes(" ") && tight(w).length >= 5 && inQuery(q, w)))) whole = Math.max(whole, 82 + bare.length);   // 사전 낱말을 그대로 적었으면 제목이 일부만 든 것보다 먼저("내일 청소표" → 청소표가 아니라 내일 청소표 만들기)
    let parts = 0;
    toks.forEach(t => { let b = 0; x.titles.forEach(w => { const p = part(t, w); if (p) b = Math.max(b, p + 5); }); x.words.forEach(w => { b = Math.max(b, part(t, w)); }); parts += b; });
    return Math.max(whole, parts);
  }
  // find(묻는 말, { ok: 보여도 되는 항목인지(app.js가 권한으로 거른다), max: 최대 개수(기본 6) }) → 사전 항목 배열(점수 높은 순 · 같으면 사전 순)
  function find(query, opts) {
    const o = opts || {}, max = o.max || 6, q = norm(query);
    if (!q) return [];
    const toks = q.split(" ").filter(t => t.length >= 2 && !FILLER.has(t));
    return IDX.map((x, i) => ({ e: x.e, i, s: (!o.ok || o.ok(x.e)) ? score(x, q, toks) : 0 }))
      .filter(r => r.s > 0).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, max).map(r => r.e);
  }
  const byId = id => ENTRIES.find(e => e.id === id) || null;

  // ---- 2026-12-08 호수 + 날짜 + 업무 종류(대표 결정 83: "날짜 + 호수 + 분실물"처럼 적으면 그 조건으로 걸러서 연다) ----
  //   순수 계산만. 화면(app.js findRecGo)이 그 조건을 그 화면의 찾기 칸 · 날짜에 넣는다. 서버 호출 없음 · 적은 글자는 어디에도 남기지 않는다.
  //   기록 종류는 3가지(분실물 · 시설 수리 · 청소)만. 가는 곳(to)은 ENTRIES와 같은 모양.
  //   호수 = 3~4자리 숫자(뒤에 "호"가 없어도 됨). 날짜 = "10월 7일" · "10/7" · "10.7" · "해-월-일" · 어제 · 그제 — 구분 글자가 없는 네 자리 숫자는 호수로 본다.
  //   이 파일에는 실제 객실 번호를 적지 않는다(시험이 세 자리 넘는 숫자를 막는다). 화면 안내의 예시 한 줄만 대표 결정 원문의 예를 그대로 쓴다(시험이 그 문장만 허락).
  //   해가 없으면 올해, 그 날이 아직 오지 않았으면 지난해로 본다(기록은 지난 일). "오늘"은 날짜로 치지 않는다(오늘 화면이 기본 — "오늘 퇴실" 같은 기존 찾기를 바꾸지 않으려고).
  //   한계: OPS를 쓰기 전 날짜의 기록은 없다. 호수가 없는 건물 · 다섯 자리 호수는 알아듣지 못한다.
  const REC = [
    { id: "rec-lost", ko: "분실물", en: "Lost items", to: { tab: "rooms", ak: "lost", at: "lostCard" }, sub: ["분실물", "Lost items"], w: ["분실", "유실물", "습득", "두고 간", "놓고 간", "잃어버린", "lost", "found", "left behind", "forgot", "forgotten"] },
    { id: "rec-repair", ko: "시설 수리 기록", en: "Repair records", to: { tab: "rooms", ak: "repair" }, sub: ["수리", "Repairs"], w: ["시설", "수리", "하자", "고장", "고친", "repair", "repairs", "repaired", "facility", "facilities", "maintenance", "broken", "fault"] },
    { id: "rec-clean", ko: "청소 기록", en: "Cleaning record", to: { tab: "svc" }, w: ["청소", "정비", "키핑", "룸메이드", "cleaning", "cleaned", "clean", "housekeeping"] }
  ];
  // 2026-12-09 호수 + "기록 · 이력 · 히스토리" → 그 방의 「객실 이력」을 바로 연다(결정 38 · 83). 호수만 적어도 낸다. 날짜를 같이 적으면 내지 않는다(객실 이력에는 날짜 거르기가 없다 — 그때는 위 3가지)
  const HIST_W = ["기록", "이력", "히스토리", "내역", "history", "log", "logs", "record", "records"];
  const histTok = t => HIST_W.some(w => ASCII.test(w) ? t === w : t.includes(w));
  const p2 = n => (n < 10 ? "0" : "") + n;
  const ymdOf = (y, m, d) => { const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d ? y + "-" + p2(m) + "-" + p2(d) : ""; };
  const dayAdd = (ymd, n) => { const a = ymd.split("-").map(Number), t = new Date(a[0], a[1] - 1, a[2] + n); return t.getFullYear() + "-" + p2(t.getMonth() + 1) + "-" + p2(t.getDate()); };
  // parse(묻는 말, 오늘 "YYYY-MM-DD") → { room: 호수 숫자 | "", date: "YYYY-MM-DD" | "", recs: [기록 종류 id], rest: 호수 · 날짜를 뺀 나머지 }
  //   호수도 날짜도 없으면 recs는 비어 있다(기존 찾기만). 호수 · 날짜만 적으면 3가지를 모두 낸다. hist · histTop = 객실 이력 줄(아래)
  function parse(query, today) {
    const now = new Date(), T = /^\d{4}-\d{2}-\d{2}$/.test(today || "") ? today : now.getFullYear() + "-" + p2(now.getMonth() + 1) + "-" + p2(now.getDate());
    const ty = +T.slice(0, 4);
    let s = " " + String(query == null ? "" : query).toLowerCase().replace(/\s+/g, " ") + " ", date = "", room = "";
    const past = (m, d) => { let v = ymdOf(ty, m, d); if (!v || v > T) v = ymdOf(ty - 1, m, d); return v && v <= T ? v : ""; };   // 2월 29일처럼 올해 없는 날은 지난해에서 찾는다
    // 정규식의 첫 묶음은 앞 글자(숫자가 아닌 것) — 옛 아이폰 사파리에는 뒤돌아보기(lookbehind)가 없어 쓰지 않는다
    //   해까지 적은 날짜가 없는 날 · 앞날이면 날짜 없음으로 두고 더 찾지 않는다(해를 적은 앞날을 지난해 같은 날로 읽지 않게)
    let stop = false;
    const take = (re, fn, full) => { if (date || stop) return; const m = re.exec(s); if (!m) return; const v = fn(m); if (!v && !full) return; date = v; stop = !v; s = s.slice(0, m.index) + m[1] + " " + s.slice(m.index + m[0].length); };
    take(/([^\d])(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?(?!\d)/, m => { const v = ymdOf(+m[2], +m[3], +m[4]); return v && v <= T ? v : ""; }, true);
    take(/([^\d])(\d{1,2})\s*월\s*(\d{1,2})\s*일?(?!\d)/, m => past(+m[2], +m[3]));
    take(/([^\d/.-])(\d{1,2})\s*[/.-]\s*(\d{1,2})(?![\d/.-])/, m => past(+m[2], +m[3]));
    take(/([^가-힣a-z])(엊그제|그저께|그제)/, () => dayAdd(T, -2));
    take(/([^가-힣a-z])(어제|yesterday)(?![a-z])/, () => dayAdd(T, -1));
    const cut = m => { room = m[2]; s = s.slice(0, m.index) + m[1] + " " + s.slice(m.index + m[0].length); };
    const r = /([^\d])(\d{3,4})\s*호(?!\d)/.exec(s) || /(\b(?:room|rm)\s*#?\s*)(\d{3,4})(?!\d)/.exec(s) || /([^\d.])(\d{3,4})(?![\d.]|\s*[년월일원건개분시명장실층])/.exec(s);
    if (r) cut(r);
    const rest = norm(s.replace(/\b(?:room|rm)\b/g, " "));
    if (!room && !date) return { room: "", date: "", recs: [], rest, hist: false, histTop: false };
    const hit = REC.filter(x => x.w.some(w => inQuery(rest, norm(w)))).map(x => x.id);
    // 종류 낱말이 없을 때: 다른 뜻 있는 낱말이 있으면(호수 + "수건") 기록 줄을 내지 않고 기존 찾기에 맡긴다. 호수 · 날짜만 적었으면 3가지를 모두 낸다
    //   "기록 · 이력" 같은 낱말은 다른 뜻으로 치지 않는다("(호수) 기록" · "10월 7일 (호수)호 기록" → 3가지 모두)
    const toks = rest.split(" "), histWord = toks.some(histTok);
    const other = toks.some(t => t.length >= 2 && !FILLER.has(t) && !histTok(t));
    // hist = 객실 이력 줄을 낼지(호수가 있고 날짜가 없을 때: 호수만 · 기록 낱말). histTop = 맨 위에 둘지(기록 낱말을 적었고 종류 낱말이 없을 때 — 호수만 적었으면 전처럼 3가지가 먼저)
    const hist = !!room && !date && (histWord || (!hit.length && !other));
    //   "(호수) 기록"처럼 기록 낱말만 붙였으면 객실 이력 줄 하나만 낸다(3가지는 호수만 적었을 때)
    return { room, date, recs: hit.length ? hit : other || (hist && histWord) ? [] : REC.map(x => x.id), rest, hist, histTop: hist && histWord && !hit.length };
  }
  const recById = id => REC.find(e => e.id === id) || null;
  // 결과 줄의 제목: "(호수)호 · 10월 7일 · 분실물" / "Room (호수) · 해-월-일 · Lost items". 올해가 아니면 해도 적는다
  function recTitle(e, p, en, today) {
    const y = String(today || "").slice(0, 4), d = p.date ? p.date.split("-").map(Number) : null;
    const dt = !d ? "" : en ? p.date : (String(d[0]) !== y ? d[0] + "년 " : "") + d[1] + "월 " + d[2] + "일";
    return [p.room ? (en ? "Room " + p.room : p.room + "호") : "", dt, en ? e.en : e.ko].filter(Boolean).join(" · ");
  }
  // "메뉴 › 보관함 › 분실물" 같은 위치 한 줄. tabKo = app.js TABS의 메뉴 이름(to.tab일 때)
  function where(e, en, tabKo) {
    const U = en ? UI.en : UI.ko, to = e.to, sub = e.sub ? e.sub[en ? 1 : 0] : "";
    if (to.audit) return [en ? "My account" : "내 계정", sub].join(" › ");
    const mid = to.ext ? (en ? "Settlement" : "정산") : to.guide ? (en ? TAB_EN.settings : "설정") : (en ? TAB_EN[to.tab] || tabKo || to.tab : tabKo || to.tab);
    const tail = to.guide ? (en ? "Getting started · Glossary" : "처음 쓰는 분 · 용어집") : sub;
    const head = to.guide || to.tab === "settings" ? (en ? "My account" : "내 계정") : U.menu;   // 대표 결정(12월 18일): 설정은 메뉴가 아니라 내 계정 안
    return [head, mid, tail].filter(Boolean).join(" › ");
  }
  OPS.Search = { ENTRIES, COMMON, UI, TAB_EN, find, byId, where, norm, REC, parse, recById, recTitle };
})(typeof window !== "undefined" ? window : globalThis);
