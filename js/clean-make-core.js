/* 내일 청소표 자동 생성(DB 규칙 0056) — 서버 함수의 판단 부분(구글 · DB 호출 없음, Node 시험 가능). 설계: docs/내일청소표-자동생성-설계.md 3 · 4 · 13장.
   1) 대상 날짜: (한국 시각 − 7시간)의 날짜 + 1일(주간 시작 07:00)
   2) 줄 목록: 예약표 연동이 저장한 roomDays[대상].rooms의 청소 종류 + 객실 정보(동 · 호수 · 객실구분 · 청소기준 · UH기준)
      → 야간 검수 「청소표 만들기」(js/seocho-ct.js generate)와 같은 순서(본관 재실청소 → 전체재실 → 객실청소, 신관 객실청소 → 재실청소 → 전체재실, 그 안에서 UH기준 · 호수)
   3) 쓸 칸: na/가 붙여 넣던 자리 그대로(js/seocho-ct.js tsv) — 본관 B~I 한 덩어리, 신관 B~D · F~H 두 덩어리(E 비번 칸은 건드리지 않음)
   4) 만들기 전 확인(4장): 예약표 연동이 30분 안에 성공 · 멈춤/큰 변화 보류 아님 · 그날 파일 없음 · 내일 객실 상태 있음
   손님 이름 · 연락처 · 비번 · 예약번호는 쓰지 않는다. 메모 = 고정 메모(기준표) · 재실 요청 시간만. */
(function (G) {
  const KST = 9 * 3600e3, DAY_START = 7, AUTO_HOUR = 1,   // 결정 186 = 가(2026-12-11, 대표 원문 "자동생성은 새벽1 시로 고정하자"): 자동 생성 01:00 고정
    FRESH_MS = 30 * 60e3, FIRST_ROW = 13;
  const kstDate = ms => new Date(ms + KST).toISOString().slice(0, 10);
  const kstHour = ms => new Date(ms + KST).getUTCHours();
  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const fileNameOf = iso => iso.slice(5, 7) + iso.slice(8, 10) + " 청소표";   // clean-sync-core와 같은 규칙
  const SHEET = { main: "청소표(본관)", annex: "청소표(신관)" };
  const KINDS = ["객실청소", "준비완료", "재실청소", "전체재실"];   // 준비완료 = 결정 198 = 가(readyRooms)
  // 줄 순서: 신관 = generate(KA) 그대로. 본관 = 결정 188 = 가(2026-12-11, 대표 원문 "188가 189 가"): 객실청소(당일) → 재실 → 전체(실제 1211 청소표 모양) —
  //   야간 검수 generate(KO = 재실 → 전체 → 객실)와 다름. 종류 안의 순서(UH기준 · 호수)는 그대로
  const ORDER = { main: { "객실청소": 0, "준비완료": 0.5, "재실청소": 1, "전체재실": 2 }, annex: { "객실청소": 0, "준비완료": 0.5, "재실청소": 1, "전체재실": 2 } };

  // 12/9 22:00 → 12/10 · 12/10 00:30 → 12/10 · 12/10 03:00 → 12/10 · 12/10 08:00 → 12/11
  function targetDate(nowMs) { return addDays(kstDate(nowMs - DAY_START * 3600e3), 1); }

  // rooms = roomDays[대상].rooms { 객실 id: { stay, clean } } · prop = 객실 정보 문서 { buildings, rooms: { id: { b, no, dong, type, c, u, hid } } }
  // opt = { memos: { id: 고정 메모 }, req: { id: "11:00~13:00" } } → { main: [행], annex: [행] }
  // 청소표 객실구분 글자(결정 115 — 청소표와 똑같이): 1순위 = 가장 최근 청소표의 객실구분(roomDays.cleanType, opt.labels),
  //   없으면 객실 정보 타입(예약표의 긴 이름)을 청소표 꼴로 줄인다 — 본관 "1C type. FLAT STUDIO+ (2인실)…" → "C(2인실)",
  //   신관 "[New Wings] Studio Double⏎2인" → "SD 2인"(2026-12-09 · 12-10 실제 청소표 글자와 같음). 모르면 원래 글자.
  //   줄이는 규칙은 js/seocho-ct.js typeLabel 한 곳(화면 「청소 · 재실」 표와 같음, 원칙 4) — 서버 묶음에도 그 함수를 함께 넣는다(tools/deploy/gsheet-sync-bundle.js).
  const sheetLabel = (type, src) => G.OPS.SeochoCT.typeLabel(type, src);

  function rowsOf(rooms, prop, opt) {
    opt = opt || {};
    const P = (prop && prop.rooms) || {}, bm = { main: "main", annex: "annex" };
    ((prop && prop.buildings) || []).forEach(x => { if (x.name === "본관") bm.main = x.id; if (x.name === "신관") bm.annex = x.id; });   // rooms.js bmapOf와 같음
    const out = { main: [], annex: [] };
    Object.keys(rooms || {}).forEach(id => {
      const kind = String((rooms[id] || {}).clean || "");
      if (KINDS.indexOf(kind) < 0) return;
      const i = id.indexOf("-"), r = P[id] || { b: id.slice(0, i), no: id.slice(i + 1) };
      const src = r.b === bm.main ? "main" : r.b === bm.annex ? "annex" : "";
      if (!src) return;   // 예약표 숨긴 행(hid)도 청소할 방이면 넣는다 — 직원 거주 방(매출 제외 · 청소 포함, 대표 답 176 2026-12-10). 매출 · 정산 · 공실 계산은 이 모듈을 쓰지 않음
      const memo = [(opt.memos || {})[id], (opt.req || {})[id]].filter(Boolean).join("\n").slice(0, 500);
      out[src].push({ id, room: String(r.no), dong: r.dong || "", c: r.c, u: r.u, label: (opt.labels || {})[id] || sheetLabel(r.type, src), kind, today: kind === "객실청소" ? "당일" : "", memo, ...((opt.ns || {})[id] && kind !== "준비완료" ? { ns: 1 } : {}) });
    });
    ["main", "annex"].forEach(b => out[b].sort((p, q) => ORDER[b][p.kind] - ORDER[b][q.kind] || (p.u || 999) - (q.u || 999) || (+p.room - +q.room) || p.room.localeCompare(q.room)));
    return out;
  }

  // 대표 결정 177 = 가(2026-12-10, 원문 "177 가"): 전날 전체재실이었는데 완료 확인이 없으면 다음 날도 전체재실로 넘긴다(지금 사람 방식).
  //   완료 판정 출처 순서(방마다 — 2026-12-23 재검수 A12, 예전에는 완료 기록이 1건만 있어도 두 동 모두 OPS만 봤음):
  //   ① 그 방의 OPS 청소 완료 기록(roomSvc 전날 done.kind)이 있으면 그것 ② 없으면 전날 청소표 완료 칸(대표 답 "다로진행") → 둘 다 없으면 넘김.
  //   고정 메모 방도 같은 규칙(3일에 한 번 전체재실 — 대표 답 "고정메모여도 3일에 한번 전체재실은 동일해").
  //   대상 = 오늘도 연박(재실청소 · 전체재실로 계산된 방). 퇴실 · 입실 방은 손대지 않는다.
  // rooms = 대상 날짜 roomDays.rooms · yKinds = 전날 청소표 종류 { id: "전체재실" … } · yDone = 전날 OPS 완료 종류 { id: "전체재실" … }(없으면 {})
  //   yOk = 전날 청소표에서 전체재실 + 완료 칸이 찍힌 방 { id: 1 }(clean_room_ref.full_ok = 전날)
  //   → { rooms(고친 사본), carried: [id], src: "ops"(OPS 기록이 하나라도 있음) | "sheet" }
  function carryFull(rooms, yKinds, yDone, yOk) {
    const out = {}, carried = [], ops = Object.keys(yDone || {}).length > 0;
    Object.keys(rooms || {}).forEach(id => {
      const x = rooms[id] || {}; out[id] = x;
      if (x.clean !== "재실청소" || x.anchor || (yKinds || {})[id] !== "전체재실") return;
      const k = (yDone || {})[id], done = k ? k === "전체재실" : !!(yOk || {})[id];
      if (!done) { out[id] = Object.assign({}, x, { clean: "전체재실", carry: 1 }); carried.push(id); }
    });
    return { rooms: out, carried, src: ops ? "ops" : "sheet" };
  }

  // 대표 결정 199 = 나(2026-12-12, 원문 "마지막 전체재실 기준으로 3일 싸이클이 맞긴해"): 연박 방의 전체재실 = "마지막으로 실제 전체재실을 한 날 + 3일".
  //   lastFull = { id: "YYYY-MM-DD" } 마지막 실제 전체재실 날짜 — 출처 순서: ① OPS 청소 완료 기록(roomSvc done.kind = 전체재실, 최근 14일)
  //   ② 청소표 완료 칸(clean_room_ref.full_ok — 결정 177 = 다 · 180 = 가: 완료 칸 + '청소 안 함' 메모 아님). 둘 다 있으면 늦은 날짜.
  //   그 날짜가 이번 투숙(입실일 = 대상 날짜 − day) 안이면: 대상 날짜 − 마지막 ≥ 3일 → 전체재실, 아니면 재실청소.
  //   → 3일이 지났는데 못 한 방은 저절로 전체재실로 남음(177 넘김과 같은 결과). 마지막 날짜를 모르는 방(입실 뒤 전체재실 기록 없음)은
  //   지금 계산(입실일 기준 3일 + carryFull 넘김) 그대로.
  //   매일 전체재실 방(UHC 등): 오늘 계산이 전체재실이고 어제 · 그제 청소표가 모두 전체재실이면 그대로 둔다(매일 하는 방을 재실로 내리지 않게).
  //   2026-12-24(12/17~24 실제 청소표 대조): 밀려서 이틀 이어 전체재실이다가 어제 마친 방도 이 예외에 걸려 오늘 또 전체재실이 됐다 — 그런 41번 가운데 사람은 36번을 재실로 적었고,
  //   전체로 둔 5번 중 4번은 직원 거주 방(예약표 숨긴 행)이었다. 그래서 어제 마친 방은 숨긴 행(daily)만 예외로 둔다.
  //   → { rooms(사본), anchored: [id], changed: [id] }
  const CYCLE = 3;
  function anchorFull(rooms, date, lastFull, yKinds, y2Kinds, daily) {
    const out = {}, anchored = [], changed = [];
    Object.keys(rooms || {}).forEach(id => {
      const x = rooms[id] || {}; out[id] = x;
      if (x.clean !== "재실청소" && x.clean !== "전체재실") return;
      const lf = (lastFull || {})[id];
      if (!lf || typeof x.day !== "number") return;
      const ci = addDays(date, -x.day);
      if (lf < ci || lf >= date) return;
      if (x.clean === "전체재실" && (yKinds || {})[id] === "전체재실" && (y2Kinds || {})[id] === "전체재실" && (lf !== addDays(date, -1) || (daily || {})[id])) return;
      const gap = Math.round((Date.parse(date + "T00:00:00Z") - Date.parse(lf + "T00:00:00Z")) / 864e5);
      const k = gap >= CYCLE ? "전체재실" : "재실청소";
      anchored.push(id);
      if (k !== x.clean) { changed.push(id); out[id] = Object.assign({}, x, { clean: k, anchor: lf }); }
      else out[id] = Object.assign({}, x, { anchor: lf });
    });
    return { rooms: out, anchored, changed };
  }
  // 대표 결정 198 = 가(2026-12-12, 원문 "198 가"): 오늘 입실만 있고(전날 밤 빈방) 어제 객실청소를 마친 방 = 「준비완료」 줄.
  //   같은 날 퇴실 · 입실 방은 객실청소 그대로(키핑 부서장이 낮에 바꿈).
  //   "어제 마침" 출처(방마다 — 2026-12-23 재검수 A12): ① 그 방의 어제 OPS 청소 완료 기록(done.kind = 객실청소면 마침, 다른 종류면 아님)
  //   ①-2 화면에서 붙여 넣은 어제 청소표의 완료 칸(ySheet, 그 동을 붙였을 때만 — 서버에는 없음)
  //   ①-3 둘 다 없는 방: 그 동의 어제 객실청소 방 가운데 OPS 완료 기록이 절반 이상이면 OPS를 쓰는 동으로 보고 못 마친 것(객실청소)
  //   ② 절반이 안 되면(그 동이 OPS를 안 쓰거나 몇 건만 적은 날) 어제 청소표에 객실청소로 적힌 방을 마친 것으로 본다(청소표 객실청소 완료 칸은 서버에 남기지 않음 — 한계, 아침 부서장 확인).
  //      몇 건이라도 적은 동에서 이렇게 본 방은 unsure로 돌려준다(화면 ※확인).
  //   어제도 준비완료였고 어젯밤 빈방(stay "입실" = 퇴실 없이 입실만) · 오늘 입실인 방 = 오늘도 준비완료(2026-12-23 Ops 11기 지시 — 12/23 대조에서 1실이 표에서 빠졌음).
  //   어제 객실청소였는데 못 마친 입실 방 = 오늘 객실청소(빠지지 않게). 그 밖의 입실 방(오래 빈방)은 지금처럼 넣지 않는다.
  //   ySheet = { 동 id: { 객실 id: 1(완료 칸 있음) } } — 붙인 동만. → { rooms(사본), ready: [id], redo: [id], unsure: [id], norec: [id](③에서 기록이 없어 객실청소로 본 방 — redo의 일부) }
  // 대표 지시 642(2027-01-02 "청소표 노쇼 인경우 정비가 안들어가니까 노쇼 반영 가능하게"): 노쇼 방은 줄을 그대로 두고 완료 칸에 「노쇼」(직원이 손으로 적던 방식 · 정산은 이미 뺌).
  //   ns = { id: { d: 노쇼 난 입실일, out: 그날 앞 손님이 나갔는가 } }(DB 규칙 0127 gsheet_make_input.ns = 화면 ct-make.js nsFrom)
  //   앞 손님이 나간 날인데 그 정비를 마쳤다는 기록(OPS 완료 svc · 붙인 전날 표 완료 칸)이 없으면 적지 않고 ask로 돌려준다 — 정비가 필요한 방일 수 있다
  const NS_WORD = "노쇼";
  function noShows(ns, date, svc, ySheet) {
    const hit = {}, ask = [], y = addDays(date, -1), bOf = id => String(id).slice(0, String(id).indexOf("-"));
    Object.keys(ns || {}).forEach(id => { const n = ns[id] || {}; if (!n.d) return;
      if (n.out && (svc || {})[n.d + "__" + id] !== "객실청소" && !(n.d === y && ((ySheet || {})[bOf(id)] || {})[id])) ask.push(id); else hit[id] = 1; });
    return { hit, ask: ask.sort() };
  }
  const nsMarks = rows => { const o = {}; ["main", "annex"].forEach(b => { o[b] = ((rows && rows[b]) || []).filter(x => x.ns).map(x => x.room); }); return o; };   // 스크립트가 완료 칸에 적을 호수
  // yNs = 어제 노쇼로 청소하지 않은 방(어제 표 완료 칸 「노쇼」 · 어제의 noShows) → 방은 그대로 깨끗하므로 준비완료
  // 642: 전날 청소표 완료 칸의 「노쇼」 중 그 전날 묵은 손님이 없던 방만 — 그 전날 재실 · 전체재실이면 나간 손님이 있어 청소가 필요하다(화면 js/app.js sleptIn과 같은 뜻)
  function sheetNs(yNoshow, y2Kinds) { const o = {}; Object.keys(yNoshow || {}).forEach(id => { if (!/^(재실청소|전체재실)$/.test((y2Kinds || {})[id] || "")) o[id] = yNoshow[id]; }); return o; }
  function readyRooms(rooms, yKinds, yDone, ySheet, yNs) {
    const out = {}, ready = [], redo = [], unsure = [], norec = [], D = yDone || {}, bOf = id => String(id).slice(0, String(id).indexOf("-")), B = {};
    Object.keys(D).forEach(id => { const b = B[bOf(id)] = B[bOf(id)] || { n: 0, k: 0, any: 0 }; b.any++; });
    Object.keys(yKinds || {}).forEach(id => { if (yKinds[id] !== "객실청소") return; const b = B[bOf(id)] = B[bOf(id)] || { n: 0, k: 0, any: 0 }; b.n++; if (D[id]) b.k++; });
    Object.keys(rooms || {}).forEach(id => {
      const x = rooms[id] || {}; out[id] = x;
      if (x.stay !== "입실" || x.clean) return;
      if ((yKinds || {})[id] === "준비완료") { out[id] = Object.assign({}, x, { clean: "준비완료" }); ready.push(id); return; }
      if ((yKinds || {})[id] !== "객실청소") return;
      if ((yNs || {})[id] && !D[id]) { out[id] = Object.assign({}, x, { clean: "준비완료" }); ready.push(id); return; }
      const b = B[bOf(id)], sh = (ySheet || {})[bOf(id)];
      const done = D[id] ? D[id] === "객실청소" : sh ? !!sh[id] : b.k * 2 < b.n;
      if (!D[id] && !sh) { if (!done) norec.push(id); else if (b.any) unsure.push(id); }
      out[id] = Object.assign({}, x, { clean: done ? "준비완료" : "객실청소" });
      (done ? ready : redo).push(id);
    });
    return { rooms: out, ready, redo, unsure, norec };
  }

  // carryFull는 anchorFull이 정한 방(anchor 있음)은 건드리지 않는다 — 마지막 실제 날짜를 알면 그쪽이 맞음(결정 199)

  const num = v => (/^\d+$/.test(String(v)) ? +v : String(v));
  const blank = v => (v === undefined || v === null ? "" : v);
  // rows → 시트에 쓸 범위와 값(values API 한 번 · RAW). na/ tsv와 같은 칸 순서
  function writePlan(rows) {
    const out = [], q = n => "'" + n + "'!";
    const last = n => FIRST_ROW + n - 1;
    const m = rows.main || [], a = rows.annex || [];
    if (m.length) out.push({ range: q(SHEET.main) + "B" + FIRST_ROW + ":I" + last(m.length), values: m.map(x => [x.today, blank(x.c), blank(x.u), x.dong, num(x.room), x.label, x.kind, x.memo]) });
    if (a.length) {
      out.push({ range: q(SHEET.annex) + "B" + FIRST_ROW + ":D" + last(a.length), values: a.map(x => [x.today, blank(x.u), num(x.room)]) });
      out.push({ range: q(SHEET.annex) + "F" + FIRST_ROW + ":H" + last(a.length), values: a.map(x => [x.label, x.kind, x.memo]) });
    }
    return out;
  }
  // 날짜 칸에 쓸 값(시트 날짜 일련번호 — 1899-12-30 기준). 스크립트가 양식 1~5행에서 날짜 칸을 찾아 이 값으로 바꾼다
  const serialOf = iso => Math.round((Date.parse(iso + "T00:00:00Z") - Date.UTC(1899, 11, 30)) / 864e5);

  // 예약표 연동 상태 줄 읽는 법 한 곳(637): 「오래 그대로」 알림(code oldyear)은 서버가 실패로 적지만 파일은 방금 확인했고 내용도 최신이다
  //   → 확인한 시각(last_try_at)을 마지막 성공으로 보고, 알림 글만 quiet에 남긴다. 다른 실패는 그대로 실패
  const resvOf = r => r && r.last_code === "oldyear" && r.last_try_at ? Object.assign({}, r, { last_ok_at: r.last_try_at, fail_streak: 0, quiet: String(r.last_msg || "") }) : r;
  const quietH = r => { const q = (resvOf(r) || {}).quiet; return q === undefined ? 0 : +(/(\d+)시간째/.exec(q) || [0, 1])[1]; };   // 몇 시간째 그대로인가(알림이 없으면 0)
  // 만들기 전 확인. s = { nowMs, resv: sync_state(resv) 줄, exists: 그날 파일 있음, rooms: 대상 roomDays.rooms }
  //   → { ok:true } | { ok:false, code, msg }  (code: stale · hold · exists · norooms)
  function check(s) {
    const r = resvOf(s.resv) || {}, ok = r.last_ok_at ? Date.parse(r.last_ok_at) : 0;
    if (s.exists) return { ok: false, code: "exists", msg: "그날 청소표가 이미 있습니다 — 덮어쓰지 않습니다" };
    if (r.hold_at) return { ok: false, code: "hold", msg: "예약표가 크게 바뀌어 확인을 기다리는 중 — 프론트가 [확인하고 반영] 뒤 다시" };
    if (!ok || s.nowMs - ok > FRESH_MS || (r.fail_streak || 0) > 0) return { ok: false, code: "stale", msg: "최신 예약표 반영이 확인되지 않았습니다(마지막 성공 30분 넘음 또는 실패)" };
    const n = Object.values(s.rooms || {}).filter(x => x && KINDS.indexOf(String(x.clean || "")) >= 0).length;
    if (!n) return { ok: false, code: "norooms", msg: "내일 청소할 방이 계산되지 않았습니다(예약표 연동 확인)" };
    return { ok: true };
  }
  // 지금 만들 차례인가. req = 그 날짜의 요청 줄(없으면 null) · exists = 그날 파일 있음
  //   요청 상태: wait(버튼 · 대기) · retry(예약표 확인 안 됨 · 구글 일시 오류 — 다음 실행에 다시) · made(만듦) · held(보류 — 사람 확인 뒤 다시 누름)
  //   요청(버튼)이 wait · retry면 만들기. 요청 줄이 없어도 한국 01:00~07:00이고 오늘 파일이 없으면 자동(결정 186 = 가 · 187 = 가: 야간 프론트가 01:00 전에 손으로 만든 파일이 있으면 만들지 않음)(그날 한 번, held면 멈춤)
  function due(nowMs, req, exists) {
    const date = targetDate(nowMs);
    if (exists) return null;
    if (req && (req.status === "wait" || req.status === "retry")) return { date, why: req.auto ? "auto" : "req", id: req.id };
    const h = kstHour(nowMs);
    if (!req && h >= AUTO_HOUR && h < DAY_START && date === kstDate(nowMs)) return { date, why: "auto" };
    return null;
  }

  // 전날 전체재실을 실제로 끝냈나(넘김 판단, clean_room_ref.full_ok에 남김)
  //   결정 177 = 다(2026-12-10): 청소표 완료 칸이 찍혀야 함.
  //   결정 180 = 가(2026-12-11, 대표 원문 "180 원래 전체재실인데 다음날로 넘어갈시 전체재실로 ㄱ"): 메모가 '청소 안 함' 꼴이면 완료여도 못 끝낸 것.
  //   '청소 안 함' 판정은 청소 정산과 같은 한 곳(settle/clean.js serviceJudge) — 청소표 해석(seocho-ct)이 done.rooms = 정산에서 전체재실로 인정한 방으로 넘겨 준다.
  //   메모 원문은 여기 오지 않는다(참/거짓만).
  function fullOk(learned, src, no) {
    const L = learned || {}, dn = (L.done || {})[src] || {};
    return ((L.kinds || {})[src] || {})[no] === "전체재실" && !!(dn.ok || {})[no] && (!dn.judged || !!(dn.rooms || {})[no]);   // 판정 모듈이 없으면(judged 없음) 177 = 다 그대로
  }

  // ---- [청소표 만들기] 버튼(2026-12-24 대표 지시) ----
  // 스크립트가 보낸 전날 청소표의 완료 호수 { main: ["1203"], annex: [] } → readyRooms의 ySheet { 동 id: { 객실 id: 1 } }. 한 줄도 없는 동은 넘기지 않는다(안 쓰는 칸으로 봄 — 화면과 같음)
  function doneOf(y, prop, ok) {
    if (!ok || !y || typeof y !== "object") return undefined;
    const out = {}, bm = { main: "main", annex: "annex" }, R = (prop && prop.rooms) || {}, by = {};
    ((prop && prop.buildings) || []).forEach(x => { if (x.name === "본관") bm.main = x.id; if (x.name === "신관") bm.annex = x.id; });
    Object.keys(R).forEach(id => { by[R[id].b + "|" + R[id].no] = id; });
    ["main", "annex"].forEach(k => (Array.isArray(y[k]) ? y[k] : []).slice(0, 500).forEach(no => {
      const id = by[bm[k] + "|" + String(no)]; if (id) (out[bm[k]] = out[bm[k]] || {})[id] = 1; }));
    return out;
  }
  // 만들기 결과를 clean_make.msg(300자) 한 칸에: { f: 파일 id, p: 비번을 못 찾은 신관 호수, o: 퇴실이라 옮기지 않은 고정 메모, l: 고정 메모가 있었는데 줄이 없는 방, s: 한 번짜리로 보이는 고정 메모, g: 전날 표에는 있었는데 새 표에 줄이 없는 방, k: 연락처가 빈 재실 · 전체재실, c: 연락처 못 넣음, m: 지난달 폴더에 만듦 }
  //   호수만(비번 · 메모 글 · 이름 없음). 길면 줄이고 개수(n)는 그대로 — 화면이 "외 n실"로 보인다
  const MADE_KEYS = ["p", "o", "l", "s", "g", "k"];
  function madeMsg(fid, chk) {
    if (!/^[A-Za-z0-9_-]{15,80}$/.test(String(fid || ""))) return "";
    const L = {}, n = {}, x = chk && typeof chk === "object" ? chk : {};
    MADE_KEYS.forEach(k => { const a = (Array.isArray(x[k]) ? x[k] : []).map(String).filter(v => /^\d{3,4}$/.test(v)); if (a.length) { L[k] = a; n[k] = a.length; } });
    const make = () => { const o = { f: String(fid) }; MADE_KEYS.forEach(k => { if (L[k]) { o[k] = L[k].join(","); if (n[k] > L[k].length) o[k + "n"] = n[k]; } }); if (x.c) o.c = 1; if (x.m) o.m = 1; if (x.r) o.r = 1; return JSON.stringify(o); };
    let t = make();
    while (t.length > 300) { const k = MADE_KEYS.filter(q => L[q] && L[q].length).sort((a, b) => L[b].length - L[a].length)[0]; if (!k) return ""; L[k].pop(); t = make(); }
    return t;
  }
  // 화면이 읽는 쪽(js/app.js) → { f, p: { rooms, n }, …, c, m, r } | null
  function readMade(msg) {
    let o; try { o = JSON.parse(msg || ""); } catch (_e) { return null; }
    if (!o || !/^[A-Za-z0-9_-]{15,80}$/.test(String(o.f || ""))) return null;
    const out = { f: o.f, c: !!o.c, m: !!o.m, r: !!o.r };   // r = 만들기 직전에 전날 표를 다시 못 읽음
    MADE_KEYS.forEach(k => { const a = String(o[k] || "").split(",").filter(v => /^\d{3,4}$/.test(v)); out[k] = { rooms: a, n: Math.max(a.length, +o[k + "n"] || 0) }; });
    return out;
  }
  // 스크립트가 만들다 멈춘 까닭 → 상태. 다시 해도 같은 것 · 두 번째 실패(n)는 held(사람이 다시 누름), 처음 겪는 구글 오류는 retry(다음 실행에 한 번 더)
  const MAKE_FAIL = {
    gperm: "구글이 파일 만들기를 허락하지 않았습니다 — 스크립트 계정의 폴더 권한 확인", gquota: "구글 사용 한도 초과", google: "구글 응답 오류", script: "만들기 스크립트 오류",
    cols: "전날 청소표의 칸 위치가 예상과 달라 만들지 않았습니다 — 12행 머리글 확인", exists: "만드는 사이 같은 이름의 청소표가 생겨 만들지 않았습니다 — 덮어쓰지 않습니다",
    verify: "만든 표를 다시 읽어 보니 값이 맞지 않아 쓰지 않고 버렸습니다", noy: "바탕이 될 전날 청소표를 하나로 정하지 못했습니다" };
  const MAKE_STOP = ["cols", "exists", "verify", "noy"];
  function failOf(code, n) {
    const c = Object.prototype.hasOwnProperty.call(MAKE_FAIL, code) ? code : "script", stop = MAKE_STOP.indexOf(c) >= 0 || (+n || 0) >= 2;
    return { status: stop ? "held" : "retry", code: c, msg: MAKE_FAIL[c] + (stop ? "" : " — 다음 실행(5분 안)에 한 번 더 해 봅니다") };
  }

  const dailyOf = rooms => { const o = {}; Object.keys(rooms || {}).forEach(id => { if (rooms[id] && rooms[id].hid) o[id] = 1; }); return o; };   // 매일 전체재실로 볼 방 = 예약표 숨긴 행(직원 거주 · 본사 사용)

  const API = { NS_WORD, noShows, nsMarks, dailyOf, doneOf, madeMsg, readMade, failOf, MAKE_FAIL, fullOk, anchorFull, sheetNs, readyRooms, sheetLabel, kstDate, kstHour, addDays, fileNameOf, targetDate, rowsOf, carryFull, writePlan, serialOf, resvOf, quietH, check, due, SHEET, FIRST_ROW, AUTO_HOUR, DAY_START, FRESH_MS };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  G.OPS = G.OPS || {}; G.OPS.CleanMakeCore = API;
})(typeof window !== "undefined" ? window : globalThis);
