/* 객실 청소 흐름(서초 청소표 분석 기반, 2026-11-25 사용자 확인 반영)
   재실(v0.19): 청소표의 재실 객실에 프론트가 "몇 시~몇 시 · 어떤 청소"만 적는다 → 키핑 확인 → 완료
         시간이 적힌 것 = 그 시간대 청소 요청(서초 청소표 기준, 사용자 확정). 안 적으면 청소하지 않는다.
         예전 기록(무응답)은 읽기만 한다. 재실 안내 발송(sent)은 2026-12-07 되살림: 프론트가 [안내 보냄] 1번 → 누가 · 언제 · 수단.
         청소 X여도 쓰레기·수건 같은 요청이 있으면 키핑 일로 남는다.
   퇴실: 프론트 "퇴실 완료" → 키핑 확인 → 완료(사용 수건 수). 비밀번호를 제공한 객실은 퇴실 완료 때 "비번 변경" 업무가 생긴다.
   "확인" = 키핑이 추가 내용(시간·요청·퇴실 완료)을 확인했다는 표시. 내용이 바뀌면 다시 확인 대상이 된다.
   저장: roomSvc 모음, 문서 id = 날짜__객실id (객실·날짜마다 한 문서라 동시 수정 충돌이 적다). */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const S = () => OPS.Store;

  const STAY_KINDS = new Set(["재실청소", "전체재실"]);
  // ---- 입실 가능 판정 한 곳(613) ----
  // 끝낸 청소가 "퇴실 청소"인가: 재실 완료 도장은 손님이 나간 방의 정비가 아니다. 청소표가 재실로 적혀 종류만 재실인 퇴실 방(116)은 퇴실 처리 뒤에 끝낸 것이면 인정
  //   종류를 모르는 옛 도장은 퇴실 처리나 청소 끝(퇴실 방에만 있는 단계)이 함께 있을 때만 인정
  const moved = s => (s && s.rmChg && s.rmChg.live ? s.rmChg : null);   // 룸체인지로 손님이 나감 = 퇴실과 같다
  const outDone = s => !!(s && s.done && ([s.co, moved(s)].some(c => c && c.at <= s.done.at) || (s.done.kind ? !STAY_KINDS.has(s.done.kind) : !!(s.co || s.cleaned))));
  // 퇴실 줄로 볼 때의 기록: 재실 완료(와 그 시작)는 퇴실 청소 단계에서 뺀다. stayDone = 재실 청소는 했었음
  const outView = s => s && s.done && !outDone(s) ? Object.assign({}, s, { done: null, start: s.start && s.start.at > s.done.at ? s.start : null, stayDone: s.done }) : s;
  const usedAt = s => Math.max((s && s.ci && s.ci.at) || 0, (moved(s) || {}).at || 0);
  // "비었는가": 오늘 들어왔던 손님([입실] · 룸체인지로 비움)이 그날 상태로 보아 이미 떠났는가 — 이 판정은 여기 한 곳(rows · owed · 저장 · 판이 같이 씀)
  const goneOf = (stay, s) => { if (!usedAt(s)) return false; if (stay === "퇴실" || stay === "공실") return true; const m = moved(s); return (stay === "입실" || stay === "퇴실·입실") && !!m && !(s.ci && s.ci.at > m.at); };
  // 손님이 들어갔다가(입실 · 룸체인지) 예약표에서 빠진 방의 기록: 그 뒤에 남긴 단계만 친다. 룸체인지로 비운 것은 퇴실로 보고, 아니면 프론트가 [퇴실 완료]로 확인할 때까지 "퇴실 전"
  const LEFT_K = ["start", "cleaned", "done", "insp", "inspM", "redo", "stillIn", "late", "hkAck"];
  const leftView = s => { const u = usedAt(s), a = k => s[k] && s[k].at > u ? s[k] : null, m = moved(s); return Object.assign({}, s, Object.fromEntries(LEFT_K.map(k => [k, a(k)])), { co: a("co") || (m ? Object.assign({}, m) : null), gone: true }); };
  // "무엇이 남았는가": 퇴실 줄 하나가 볼 기록 = 연장 표시를 떼고(퇴실 줄이 됐다는 것은 연장이 끝났다는 뜻), 떠난 손님 것과 재실 청소 것을 뺀 것. 칸 지우기는 여기 한 곳
  const outRec = (s, gone) => outView(Object.assign({}, gone ? leftView(s) : s, s && s.ext ? { ext: null } : {}));
  // 한 문서에 청소가 두 번(was = 앞 손님 재실 청소 + 지금 정비) — 린넨 · CSV · 인스펙처럼 "한 청소 = 한 줄"로 세는 곳이 쓴다. 문서에 하나뿐인 칸(추가 기입 · 인스펙)은 앞 것에 넣지 않는다
  const wasList = s => { const L = []; for (let w = s && s.was; w; w = w.prev) if (w.done || w.cleaned) L.unshift(w); return L; };   // 오래된 것부터
  const wasDocs = s => wasList(s).map(w => Object.assign({}, s, { co: w.co || null, start: w.start || null, cleaned: w.cleaned || null, done: w.done || null, lnAdd: null, insp: null, inspM: null, was: null, old: true })).concat([s]);
  const BACK = 7, MANY = 10;   // MANY: 한 동에 「정비 확인」이 이만큼이면 칸마다 표시하지 않고 위 한 줄로만
  // 오늘 줄이 없는 빈 방 · 입실 예정 방에 지난 손님의 정비가 남았는가. 읽기만 하는 순수 함수
  //   o = { T, id, add(날짜, n), stay(날짜) → 그날 상태, svc(날짜) → 기록 | null(없음) | undefined(아직 안 읽음), sheet(날짜) → 청소표에 퇴실 청소 완료, kind(날짜) → 청소표 종류, uses(날짜) → 그 동이 그날 OPS 완료를 쓰는가 }
  //   → null(정비 끝 · 모를 까닭 없음) | { d, sure, co, start, cleaned, why } · sure = 확실히 정비 전(목록에 올림), 아니면 "정비 확인"(막지 않고 알림) · { wait: 날짜[] } = 더 읽어야 함
  function owed(o) {
    if (o.moved) return { d: o.T, sure: false, why: "룸체인지로 들어간 방" };   // 예약표가 아직 안 따라왔거나, 옮긴 뒤 예약이 빠짐 — 어느 쪽이든 빈 방으로 보이면 안 된다
    const t = o.svc(o.T) || {}, u0 = o.live ? 0 : usedAt(t);
    if (u0 && !outDone(leftView(t))) { return { d: o.T, sure: true, why: moved(t) ? "룸체인지" : "예약표에서 빠짐" }; }
    if (outDone(t)) return null;
    if (t.co || t.cleaned) return { d: o.T, sure: true, why: "예약표가 바뀜" };   // 오늘 나간 방인데 예약표에서 퇴실이 빠짐(앞 예약 취소 · 이동)
    if (o.live || o.kind(o.T) === "준비완료") return null;
    const wait = []; let blank = "";   // blank = 그 뒤에 기록 없이 지나간 퇴실이 있음(그때 치웠을 수도 있어 "확실"이라고 하지 않는다)
    for (let i = 1; i <= BACK; i++) {
      const d = o.add(o.T, -i), z = o.stay(d); if (!z) break;
      const v0 = o.svc(d), v = v0 || {}, out = /^퇴실/.test(z.stay || "") || !!v.co, used = usedAt(v);
      const proof = o.sheet(d) || o.kind(d) === "준비완료";   // 청소표의 완료 · 준비완료 — 그날 방을 쓴 기록이 없을 때만 믿는다(그래서 기록부터 읽는다)
      if (v0 === undefined) { wait.push(d); if (out || proof || z.stay === "연박") return { wait }; continue; }
      if (wait.length) { if (out || used || proof || z.stay === "연박") return { wait }; continue; }
      if (proof && !used) return null;
      if (outDone(v) && (out || moved(v) || z.stay !== "연박") && !(used > v.done.at)) return null;
      const R = (sure, why) => ({ d, sure: sure && !blank, co: v.co || moved(v), start: v.start && v.start.at > used ? v.start : null, cleaned: v.cleaned && v.cleaned.at > used ? v.cleaned : null, why });
      if (used && moved(v) && !(v.ci && v.ci.at > moved(v).at)) return R(true, "룸체인지");
      if (used && !out) return R(false, "예약표에서 빠짐");
      if (out) { if (v.ext && !v.co) return R(false, "연장 뒤 예약표에서 빠짐"); if (used) return R(false, "예약표에서 빠짐");
        const w = outView(v); if (w.start || w.cleaned) return R(true, "청소 덜 끝남"); if (v.co) return R(!!o.uses(d), "완료 기록 없음"); if (o.uses(d)) return R(false, "퇴실 · 완료 기록 없음"); blank = blank || d; continue; }   // 기록이 아예 없는 날 = OPS를 안 쓴 날 → 말하지 않고(prevOpen과 같음) 더 앞의 기록만 본다
      if (z.stay === "연박" && !z.nsc) return R(false, "예약표에서 빠짐");
    }
    if (wait.length) return { wait };
    return o.strict && blank ? { d: blank, sure: false, why: "정비 기록 없음" } : null;   // 642: 노쇼로 빼는 방은 앞 손님 정비를 끝냈다는 기록이 없으면 「모름」
  }

  const sid = (date, roomId) => date + "__" + roomId;

  function stateOf(day, id) {
    if (!day) return null;
    const r = (day.rooms || {})[id] || null;
    const ck = (day.cleanSheet || {})[id];
    if (!r && !ck) return null;
    // [web] 2026-12-09 대표 지시 "퇴실청소도 동일하게 넣어줘": 예약표 상태가 없는 방은 청소표 "객실청소"를 퇴실로 본다(청소표에 있는 방은 같은 줄로)
    return Object.assign({ stay: !r && ck === "객실청소" ? "퇴실" : "", clean: "" }, r || {}, ck ? { clean: ck, cleanFromSheet: true, sheetOverRes: !!r } : {});
  }

  // 재실 회신이 키핑 일감인지
  const stayWork = s => !!(s.reply && (s.reply.type === "time" || (s.reply.type === "refuse" && s.reply.items)));

  // [web] VIP 객실(인스펙 필요): 청소·점검(done)이 끝나도 부서장·관리자의 VIP 인스펙(vipOk)까지 해야 입실 가능
  const vipWait = s => !!(s && s.vip && !s.vipOk);
  const isReady = s => !!(s && s.done && !vipWait(s));
  // [web] 2026-12-27 대표 결정 554 = 가: 재실 방에 갔다가 못 들어감 + 까닭. 저장 = 이미 있는 칸 stillIn에 why를 더함(서버 0053 · 0061이 본인 담당 방 · 담당 동만 받음 — tools/qa/sql/554-noentry-test.sql)
  //   그 뒤에 청소를 시작 · 완료했거나 손님 요청이 새로 들어오면 "못 들어감"은 끝난 것으로 본다(기록은 남음)
  const NOENT = { dnd: "방해 금지", refuse: "손님이 거절", in: "안에 계심" };
  function noEnt(row) { const s = row.s || {}, z = s.stillIn; return row.type === "stay" && z && NOENT[z.why] && !s.done && !(s.start && s.start.at > z.at) && !(s.reply && s.reply.at > z.at) ? z : null; }
  // [web] 2026-12-30 대표 결정 622 = 가 [배달만 함]: 청소 없이 린넨만 문 앞에 드린 재실 · 전체재실 방. 저장 = 못 들어감과 같은 칸 stillIn에 why "deliv"(서버 담당 · 담당 동 검사 그대로, DB 변경 없음)
  //   완료(done) 도장이 없으므로 청소 1건 · 린넨 기본 수량 · 마지막 전체재실(3일 주기) 어디에도 세지 않는다 → 전체재실은 다음 날 다시 나온다. 오늘 할 일에서는 빠진다
  //   그 뒤 청소를 시작했거나 손님 요청(OPS · 청소표 시간 qAt)이 새로 들어오면 다시 할 일
  const DLV = "deliv", DLV_ACT = "배달만 함", DLV_BACK = "배달만 함 되돌림";   // 되돌림 이름은 "…취소"로 끝내지 않는다(채팅 자동 글 0075 규칙 22)
  function dlvOnly(row) { const s = (row && row.s) || {}, z = s.stillIn, r = s.reply; return row && row.type === "stay" && z && z.why === DLV && !s.done && !(s.start && s.start.at > z.at) && !(r && Math.max(+r.at || 0, +r.qAt || 0) > z.at) ? z : null; }
  // 누를 수 있는 방: 오늘 할 일인 재실 · 전체재실(퇴실 방 · 청소표 객실청소 제외), 시작 전. 못 들어간 방(방해 금지)도 문 앞에 드릴 수 있다
  const canDlv = row => !!row && row.type === "stay" && STAY_KINDS.has(row.kind) && !(row.s && (row.s.start || row.s.done)) && !dlvOnly(row) && (hkTodo(row) || !!noEnt(row));
  function status(row) {
    const s = row.s || {};
    if (s.done && vipWait(s)) return "VIP 인스펙 대기";
    if (row.type === "stay") {
      if (s.done) return "청소 완료";   // [web] 2026-12-04 ERR-067 재실은 "청소 완료"(입실 가능이 아님)
      if (dlvOnly(row)) return DLV_ACT;
      if (noEnt(row)) return "못 들어감 · " + NOENT[s.stillIn.why];
      if (s.start && hkTodo(row)) return "청소 중";   // [web] 2026-12-21 대표 결정 415 = 가: 재실도 [▶ 시작]
      if (!s.reply) return ruleSkip(row) ? (row.rule.mode === "days" ? "청소 없는 날" : "요청 시에만") : "요청 없음";
      if (s.reply.type === "time") return "시간 확정";
      if (s.reply.type === "refuse") return s.reply.items ? "쓰레기·수건만" : "청소 없음";
      if (s.reply.type === "none") return "무응답·청소 없음";
    }
    if (row.type === "out") {
      if (s.done) return "입실 가능";
      if (s.cleaned) return "인스펙 대기";
      if (s.start) return "청소 중";
      if (s.co) return "퇴실 완료·청소 대기";
      if (foNeeds(row)) return "손님 아직 있음";
      if (s.late) return "레이트 " + s.late.time;
      return "퇴실 전";
    }
    return "";
  }

  // 키핑이 "손님 아직 있음"을 알렸는데 프론트가 아직 답(레이트·연장·퇴실 완료)을 안 한 퇴실 객실
  const askFo = s => !!(s && s.stillIn && !s.stillIn.why && !s.co && !s.ext && !s.done && !(s.late && s.late.at > s.stillIn.at));   // 기록만으로(알림 풍선 · 소리도 같은 판정)
  function foNeeds(row) { return row.type === "out" && askFo(row.s); }

  // 키핑이 아직 확인하지 않은 새 내용이 있는가(깜빡임 대상)
  function hkNeedsAck(row) {
    const s = row.s || {};
    if (s.done || row.carry) return false;
    const ackAt = (s.hkAck && s.hkAck.at) || 0;
    if (row.type === "stay") return stayWork(s) && s.reply.at > ackAt;
    if (row.type === "out") return Math.max(s.co ? s.co.at : 0, s.co && s.memo ? s.memo.at : 0, s.prio ? s.prio.at : 0, s.late ? s.late.at : 0, s.redo && !s.cleaned ? s.redo.at : 0) > ackAt && (!!s.co || !!s.late || !!s.prio);
    return false;
  }

  // [web] 프론트가 아직 안 읽은 "입실 가능"(키핑 인스펙 완료). 기능을 넣기 전(2026-11-26 15:00)에 끝난 객실은 읽은 것으로 본다
  const FOACK_FROM = 1795672800000;
  function foNeedsAck(row) {
    const s = row.s || {};
    if (row.type !== "out" || !s.done || s.ext || !s.done.at || s.done.at < FOACK_FROM) return false;
    if (vipWait(s)) return false;   // [web] VIP는 인스펙 끝난 뒤 알림
    const at = s.vip && s.vipOk ? Math.max(s.done.at, s.vipOk.at) : s.done.at;
    return !(s.foAck && s.foAck.at >= at);
  }

  // [web] 키핑이 직접 퇴실을 확인한 객실(프론트 퇴실 완료 전에 손님이 나감) → 프론트가 읽었는가
  function foCoNeedsAck(row) {
    const s = row.s || {};
    if (row.type !== "out" || !s.co || !s.co.role || s.co.role === "FO" || s.ext || s.done) return false;   // 프론트가 아닌 사람(키핑·관리자)이 퇴실을 기록
    return !(s.foCoAck && s.foCoAck.at >= s.co.at);
  }

  function hkTodo(row) {
    const s = row.s || {};
    if (s.done) return false;
    if (dlvOnly(row)) return false;   // 622: 배달만 함 = 오늘 할 일은 끝(청소로 세지 않음)
    { const z = noEnt(row); if (z && z.why === "refuse") return false; }   // 554: 손님이 거절 = 오늘 청소 없음(손님이 "안 함"이라고 한 방과 같게). 방해 금지 · 안에 계심은 남은 일 그대로
    return row.type === "out" ? !!s.co : stayWork(s) || forceDue(row) || (!!row.mis && row.kind === "객실청소");   // [web] 2026-12-09 결정 116: 청소표가 객실청소인 방은 예약표가 달라도 키핑 일감
  }
  // [web] 장기 투숙 점검: 체크인 후 N일째마다(설정, 기본 7일) 요청이 없어도 전체 청소. 손님이 청소를 거절했으면 제외
  function forceDue(row) {
    const s = row.s || {}, n = +(OPS.CTX && OPS.CTX.forceDays) || 7;
    if (row.type !== "stay" || s.done || !(row.day >= n) || row.day % n !== 0) return false;
    if (row.rule && row.rule.chk7 === false) return false;   // [web] 2026-12-04 고정 청소 규칙에서 "점검 적용 안 함"으로 정한 객실
    return !(s.reply && s.reply.type === "refuse" && !s.reply.items);
  }

  // 재실 요청 종류. "정비"는 청소표에 적힌 종류(재실청소·전체재실)로 보인다
  // [web] 2026-12-04(2단계 ③) "전체 정비" = 손님이 전체 청소를 요청함 → 그날 그 방의 청소 종류가 전체 청소(전체재실)가 된다(rows의 kind)
  const REQ_KINDS = ["정비", "전체 정비", "쓰레기 수거", "수건 교체", "침구 교체", "비품 전달"];
  const NORET_TO = "20:00";   // "복귀 모름" = 이 시각까지 청소할 수 있는 것으로 저장
  const reqFull = s => !!(s && s.reply && s.reply.type === "time" && (s.reply.kinds || []).includes("전체 정비"));
  // [web] 2026-12-18 결정 197 = 가(DB 규칙 0060): 재실 요청 시간은 OPS 값(roomSvc reply, 저장 시각 reply.at)과 청소표 값(roomDays.requests,
  //   바뀐 서버 시각 roomDays.requestsAt) 중 더 나중에 바뀐 쪽을 보인다. 보여 줄 때만 고르고 저장은 바꾸지 않는다.
  //   → "ops"(OPS 값 그대로) | "sheet"(청소표 시간이 더 나중). 규칙:
  //   · OPS 값이 없으면 "sheet"(지금과 같음 — 청소표 · 고정 규칙 · 기본 정비 순은 autoReq가 정함)
  //   · 청소표 시각(qAt)이 없으면 = 0060 전 자료 · 파일 올리기 → 청소표가 더 오래된 것으로 봄 → "ops"(적용한 날 표시가 뒤집히지 않게)
  //   · 청소표에서 시간을 지웠으면(q 없음, 시각만 있음) "ops" — 지운 것은 "요청 취소"가 아니라 "청소표에 시간 없음"으로 본다(프론트가 넣은 요청을 숨기지 않음)
  //   · 청소 완료(done)면 "ops"
  const reqPick = (s, q, qAt) => {
    const r = s && s.reply;
    if (!r) return "sheet";
    if ((s && s.done) || !q || !(Number(qAt) > 0)) return "ops";
    return Number(qAt) > (Number(r.at) || 0) ? "sheet" : "ops";
  };
  function reqText(row) {
    const r = (row.s || {}).reply; if (!r) return "";
    const k = (r.kinds || []).map(x => x === "정비" ? row.kind : x);
    if (r.noRet) k.unshift("복귀 모름");   // 복귀 예정 시각을 모르는 요청: 시간대(~20:00) 옆에 항상 같이 보인다
    const t = k.join(" + ").replace(/^복귀 모름 \+ /, "복귀 모름 · ") + (r.items ? (k.length ? " · " : "") + r.items : "");
    // [web] 2026-12-04 고정 메모: 그날 요청을 직접 넣었어도 요청 글 끝에 붙여 보인다(고정 규칙으로 올라온 요청은 메모가 이미 요청 글이다)
    const fm = row.fmemo && r.auto !== "rule" && r.type !== "refuse" ? row.fmemo : "";   // 청소 X 한 날은 붙이지 않는다
    return t + (fm ? (t ? " · " : "") + "고정 메모: " + fm : "");
  }

  // ---- 고정 청소 규칙(2026-12-04) ----
  // 객실마다 한 번 정해 두는 규칙(예약표를 다시 올려도 유지). 저장: property 모음의 cleanRules 문서, 객실 id마다 한 칸
  //   mode: "req" 요청 있을 때만 · "days" 요일 지정(days: 0=일 … 6=토) · "daily" 매일
  //   chk7: false면 장기 투숙 점검(N일째 전체 청소)에서 뺀다 · memo: 고정 메모 · from/to: 적용 기간(to 없음 = 해제할 때까지) · off: 해제
  // 그날 프론트가 직접 넣은 요청(청소 X 포함)과 청소표 메모의 시간이 항상 먼저다(화면의 autoReq)
  // "memo" = 메모만: 청소 방식은 정하지 않고 고정 메모만 붙인다 → 목록 · 자동 요청 · 경고 · 점검은 하나도 바꾸지 않는다(줄에 rule을 붙이지 않고 fmemo만 붙인다)
  const RULE_MODES = ["memo", "req", "days", "daily"], WD = ["일", "월", "화", "수", "목", "금", "토"];
  const wdOf = date => new Date(String(date) + "T00:00:00Z").getUTCDay();
  function ruleOn(f, date) { return !!(f && !f.off && RULE_MODES.includes(f.mode) && (!f.from || f.from <= date) && (!f.to || date <= f.to)); }
  function ruleDue(f, date) { return ruleOn(f, date) && (f.mode === "daily" || (f.mode === "days" && (f.days || []).includes(wdOf(date)))); }
  // 줄에 붙일 규칙 요약(그날 적용되는 규칙만). due = 오늘 규칙으로 청소가 올라오는 날
  function ruleFor(map, id, date) {
    const f = map && map[id]; if (!ruleOn(f, date) || f.mode === "memo") return null;
    return { mode: f.mode, days: (f.days || []).slice(), chk7: f.chk7 !== false, memo: String(f.memo || ""), due: ruleDue(f, date), from: f.from || "", to: f.to || "" };
  }
  // 그날 적용되는 고정 메모(방식과 무관. 메모만 등록한 객실 포함)
  function memoFor(map, id, date) { const f = map && map[id]; return ruleOn(f, date) ? String(f.memo || "").trim() : ""; }
  const ruleLabel = r => !r ? "" : r.mode === "memo" ? "메모만" : r.mode === "daily" ? "매일" : r.mode === "days" ? (r.days || []).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => WD[d]).join("·") : "요청 있을 때만";
  // 규칙이 있는데 오늘은 규칙으로 청소가 없고(요청 있을 때만 · 지정 요일이 아님) 직접 넣은 요청도 없는 줄 → "요청 없음" 경고 · 기본 정비에서 뺀다
  // 장기 투숙 점검일(row.force)은 규칙이 있어도 점검 청소가 있는 날이라 여기에 넣지 않는다(규칙에서 점검을 뺀 객실은 force가 꺼져 있다)
  function ruleSkip(row) { const s = row.s || {}; return !!(row.type === "stay" && row.rule && !row.rule.due && !row.force && !s.reply && !s.done); }
  const hhmm = v => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(v || "").trim()); return m && +m[1] < 24 && +m[2] < 60 ? String(+m[1]).padStart(2, "0") + ":" + m[2] : ""; };

  const windowStart = w => { const m = /(\d{1,2})(?::(\d{2}))?/.exec(String(w || "")); return m ? +m[1] * 60 + (m[2] ? +m[2] : 0) : 24 * 60; };

  // 키핑 작업 순서: 프론트가 입실 시각을 건 객실(시각 순) → 당일 입실 퇴실 객실 → 나머지 퇴실 완료(먼저 된 순) → 재실 시간 순 → 쓰레기·수건만
  function hkSort(rows) {
    const rank = r => r.type === "out" ? (r.s.prio ? -1 : r.s.vip ? -0.5 : r.sameDayIn ? 0 : 1) : (r.s.vip ? 1.5 : r.s.reply && r.s.reply.type === "time" ? 2 : 3);   // [web] VIP는 우선 준비 다음
    const key = r => r.type === "out" ? (r.s.prio ? windowStart(r.s.prio.time) : r.s.co ? r.s.co.at : 0) : windowStart(r.s.reply && r.s.reply.window);
    return rows.slice().sort((a, b) => rank(a) - rank(b) || key(a) - key(b) || (+a.r.no - +b.r.no));
  }

  // 날짜 T의 청소 대상 목록(예약표·청소표 상태 기준)
  // getState: (객실id) => 그날 상태. 예전 방식(그날 문서)도 받는다.
  function rows(M, getState, svcMap, ruleMap, date) {
    const out = [];
    const gs = typeof getState === "function" ? getState : (id => stateOf(getState, id));
    Object.keys(M.rooms || {}).forEach(id => {
      const st = gs(id);
      if (!st) return;
      const r = M.rooms[id];
      const s = (svcMap && svcMap[id]) || {};
      if (st.nsc) return;   // 2026-12-23 재검수 A27: 노쇼 처리한 숙박(예약표 정리 전) — 재실 청소 · 재실 안내에서 뺀다
      if (st.ask) return;   // [web] 2026-12-04 성함이 다른 연박 = 확인 필요: 프론트가 확정(실제 퇴실 / 연박 맞음)하기 전에는 정비 목록 · 키핑 할 일에 올리지 않는다
      // [web] 2026-12-09 대표 결정 116 = 가: 청소 화면 · 청소 정산은 청소표 종류 그대로, 프론트의 퇴실 · 재실 판단(줄의 흐름 type)은 예약표.
      //   예약표와 청소표가 다르면 줄 흐름은 예약표대로 두고 종류(kind = 표시 · 완료 기록 · 정산)만 청소표로 + mis 표시("청소표와 예약표 다름")
      const sk = st.sheetOverRes ? st.clean : "";
      // 2026-12-29 대표 지시 602: [연장]한 방은 화면(app.js byExt)이 이미 "연박"으로 바꿔 준다 → 여기 남은 퇴실 줄은 퇴실 완료 · 입실 · 노쇼 기록이 먼저인 방이라 연장 표시를 보지 않는다(줄이 사라지지 않게)
      if (st.stay === "퇴실" || st.stay === "퇴실·입실") { const row = { id, r, type: "out", kind: STAY_KINDS.has(sk) ? sk : "객실청소", sameDayIn: st.stay === "퇴실·입실", s: outRec(s, st.gone) }; if (STAY_KINDS.has(sk)) row.mis = 1; const rl = date ? ruleFor(ruleMap, id, date) : null; if (rl) row.rule = rl; const fm = date ? memoFor(ruleMap, id, date) : ""; if (fm) row.fmemo = fm; out.push(row); }   // [web] 저장된 sameDayIn은 예전 오류값일 수 있어 숙박 상태로만 판단
      else if (sk === "객실청소") { const row = { id, r, type: "stay", kind: "객실청소", base: "객실청소", day: st.day, force: false, s, mis: 1 }; const rule = date ? ruleFor(ruleMap, id, date) : null; if (rule) row.rule = rule; out.push(row); }   // 예약표는 퇴실이 아닌데 청소표는 객실청소
      else if (STAY_KINDS.has(st.clean) || st.stay === "연박") {
        // [web] 직접 바꾼 종류가 있으면 그것, 점검일이면 전체 청소
        const rule = date ? ruleFor(ruleMap, id, date) : null;   // [web] 2026-12-04 고정 청소 규칙(그날 적용되는 것만)
        const n = +(OPS.CTX && OPS.CTX.forceDays) || 7, force = typeof st.day === "number" && st.day >= n && st.day % n === 0 && !(rule && rule.chk7 === false);
        const base = s.kindSet && s.kindSet.kind ? s.kindSet.kind : force ? "전체재실" : STAY_KINDS.has(st.clean) ? st.clean : "재실청소";
        const kind = reqFull(s) ? "전체재실" : base;   // [web] 2026-12-04 요청 종류 "전체 정비" → 전체 청소. base = 요청을 빼고 본 종류(입력 칸의 "정비" 이름)
        const row = { id, r, type: "stay", kind, base, day: st.day, force, s }; if (st.exs) { row.exs = st.exs; if (s.late || s.prio) row.s = Object.assign({}, s, { late: null, prio: null }); } if (rule) row.rule = rule; const fm = date ? memoFor(ruleMap, id, date) : ""; if (fm) row.fmemo = fm;
        out.push(row);
      }
    });
    return out;
  }

  function summary(list) {
    const c = { stay: 0, sent: 0, time: 0, refuse: 0, none: 0, wait: 0, out: 0, co: 0, done: 0, ack: 0 };
    list.forEach(x => {
      const s = x.s || {};
      if (x.type === "stay") {
        c.stay++; if (s.sent) c.sent++;
        if (!s.reply) { if (!ruleSkip(x)) c.wait++; } else c[s.reply.type === "time" ? "time" : s.reply.type === "refuse" ? "refuse" : "none"]++;
      } else { c.out++; if (s.co) c.co++; }
      if (s.done) c.done++;
      if (hkNeedsAck(x)) c.ack++;
    });
    return c;
  }

  // ---- 쓰기 ----
  const clean = (v, n) => OPS.mask(String(v == null ? "" : v).trim()).slice(0, n);
  // [web] 바꾼 칸만 저장한다(merge). 예전처럼 내 화면의 문서를 통째로 덮어쓰면, 다른 사람이 방금 바꾼 칸이 사라질 수 있다
  //       (시뮬레이션: 하루 5~8건 "키핑 확인" 손실). 서버에 ops_merge가 아직 없으면 예전 방식(set)으로 저장한다.
  // [web] expect: "내가 본 값이 아직 그대로일 때만"(0012 ops_merge_if). 다른 사람이 먼저 바꿨으면 저장하지 않고 알린다
  const CONFLICT = "다른 사람이 방금 이 객실을 바꿨습니다. 바뀐 화면을 확인하고 다시 눌러 주십시오.";
  const noFn = e => /PGRST202|ops_merge_if|Could not find the function/i.test(String(e && (e.code || "") + " " + (e.message || "")));
  // [web] 2026-12-18 동시 사용 H2(docs/동시사용-50명-점검.md): 청소 단계 도장(시작 · 청소 끝 · 완료 · 퇴실 · 입실)은 "아직 없을 때만" 저장한다(0012 ops_merge_if, DB 변경 없음).
  //   예전에는 두 사람이 같은 방 [청소 완료]를 거의 같이 누르면 둘 다 "성공"이고 도장에는 나중 사람 린넨 수만 남아, 앞 사람 수가 재고 · 세탁 대조에서 빠졌다. 늦은 사람은 CONFLICT 안내를 받는다
  const STAGE_K = ["start", "cleaned", "done", "co", "ci"];
  const sameStamp = (a, b) => { if (!a || !b || !a.uid || a.uid !== b.uid) return false; const s = o => JSON.stringify(Object.assign({}, o, { at: 0 }), (k, v) => v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).sort().reduce((m, x) => (m[x] = v[x], m), {}) : v); return s(a) === s(b); };   // 서버(jsonb)는 칸 순서를 바꾸므로 칸 이름순으로 비교
  const firstOnly = (k, extra) => Object.assign({ [k]: null }, extra || {});
  // 옛 도장을 was로 옮기는 저장 조각. 같은 날 여러 번 치운 방: 앞서 옮긴 것 위에 덮지 않고 prev로 이어 둔다. expect = 그사이 바뀌었으면 거절
  const stash = (cur, keys) => { const w = cur.was ? { prev: cur.was } : {}, n = {}, x = { was: cur.was || null }; keys.forEach(k => { w[k] = cur[k]; n[k] = null; x[k] = cur[k]; }); return { patch: Object.assign(n, { was: w }), expect: x }; };
  async function write(date, roomId, cur, patch, actor, act, expect) {
    // 613: 옛 도장(재실 완료 · 이미 떠난 손님 때의 것) 자리에 새 청소 단계를 쓸 때만 옛 것을 was 칸으로 옮긴다(덮어써서 린넨 · 정산 기록이 사라지지 않게). [퇴실 완료]만으로는 옮기지 않아 취소하면 그대로 돌아온다
    if (cur && (patch.co || patch.start || patch.cleaned || patch.done)) {
      const K = ["co", "start", "cleaned", "done"], left = OPS.Svc.left && OPS.Svc.left(date, roomId) && usedAt(cur), stayD = !patch.co && cur.done && !outDone(cur) && (!!cur.co || !!(OPS.Svc.outNow && OPS.Svc.outNow(date, roomId)));
      const old = K.filter(k => cur[k] && (left ? cur[k].at <= left : stayD && k !== "co" && cur[k].at <= cur.done.at));
      if (old.length) { const m = stash(cur, old); patch = Object.assign(m.patch, patch); expect = Object.assign({}, expect || {}, m.expect); }
    }
    const now = Date.now();
    const meta = { date, roomId, propertyId: OPS.CTX.propertyId, updatedAt: now };
    const entry = { at: now, by: actor.name || "", uid: actor.uid || "", role: actor.role, act };
    const doc = Object.assign({}, cur || {}, patch, meta);
    delete doc.id;
    doc.log = [entry].concat((cur && cur.log) || []).slice(0, 20);
    const store = S(), key = sid(date, roomId);
    if (expect && store.mergeIf) {
      let ok = null;
      try { ok = await store.mergeIf(OPS.COL.roomSvc, key, Object.assign({}, patch, meta, { log: [entry] }), expect); }
      catch (e) { if (!noFn(e)) throw e; }   // 서버에 0012가 아직 없으면 예전처럼 조건 없이 저장
      if (ok === false) {
        // [web] 2026-12-18 동시 사용 H2: 청소 단계 도장이 이미 있는데 그것이 "같은 계정이 같은 내용으로 방금 누른 것"이면(연결이 끊겨 응답만 못 받고 다시 보냄 · 같은 단추 연타)
        //   이미 저장된 것으로 본다 — 실패 안내를 띄우지 않는다(ERR-050 다시 보내기). 다른 사람 · 다른 내용이면 지금처럼 CONFLICT
        const sk = Object.keys(expect).filter(k => STAGE_K.includes(k) && expect[k] === null && patch[k]);
        if (sk.length && store.get) {
          let now0 = null; try { now0 = await store.get(OPS.COL.roomSvc, key); } catch (e) {}
          if (now0 && sk.every(k => sameStamp(now0[k], patch[k]))) { const d = Object.assign({}, now0); delete d.id; return d; }
        }
        const err = new Error(CONFLICT); err.conflict = true; throw err;
      }
      if (ok === true) return doc;
    }
    if (store.merge) {
      try { await store.merge(OPS.COL.roomSvc, key, Object.assign({}, patch, meta, { log: [entry] })); return doc; }
      catch (e) { if (!/PGRST202|ops_merge|Could not find the function/i.test(String(e && (e.code || "") + " " + (e.message || "")))) throw e; }
    }
    await store.set(OPS.COL.roomSvc, key, doc);
    return doc;
  }
  const by = (actor, extra) => Object.assign({ at: Date.now(), by: actor.name || "", uid: actor.uid || "", role: actor.role }, extra || {});
  // [web] 2026-12-07 청소 정산 자동(대표 결정): 청소 끝 · 완료를 누르는 순간의 청소 종류 · 객실구분을 그 도장 안에 같이 남긴다(추가 누름 0).
  //   업체는 남기지 않는다(2026-12-07 대표 답 "업체는 한 곳" — 정산 화면이 설정 한 곳에서 읽는다).
  //   종류는 화면을 열 때마다 다시 계산되는 값이라(청소표 · 직접 바꿈 · 7일 점검 · 요청) 나중에는 그날 값을 알 수 없다 → 누른 순간 값을 굳힌다.
  //   도장 안에 두므로 완료 취소 · 재실 요청 다시 저장으로 done이 지워지면 같이 지워진다. 모르는 값은 추측하지 않고 ""로 둔다.
  const DONE_KINDS = ["객실청소", "전체재실", "재실청소"];
  const doneSnap = o => ({ kind: o && DONE_KINDS.includes(o.kind) ? o.kind : "", rtype: clean(o && o.rtype, 20) });
  // [web] 2026-12-07 린넨 투입 자동 기록(2026-12-06 대표 결정): 청소 끝 · 완료 도장에 그 객실에 넣은 린넨(큰수건 · 작은수건 · 침구 세트 수)을 같이 남긴다(추가 누름 0).
  //   ln = "std"(기준표 기본값 그대로) · "edit"(그 자리에서 고침). ln이 없는 도장 = 미입력(기준표 없음 · 인실 없는 방 · 예전 기록) → 집계에서 뺀다(0장 사용과 구분, 설계 3-4)
  //   새 칸은 도장 안의 bed · ln 둘(small · large는 예전부터 있던 칸). 서버 규칙(0020 · 0021)이 막지 않는 칸이다 — DB 변경 없음
  const lnN = v => Math.max(0, Math.min(20, parseInt(v, 10) || 0));
  // 2026-12-13 린넨 8품목(대표 지시 — web/hk-linen.js ITEMS와 같은 키): 바스 large · 페이스 small(예전 키) + 침구 6품목. bed(침구 세트)는 예전 화면이 보낸 값만 받는다(새 화면은 보내지 않음)
  const LN_K = ["large", "small", "mq", "tq", "ms", "ts", "pc", "dc"], LN_SH = { large: "바스", small: "페이스", mq: "퀸커버", tq: "퀸토퍼", ms: "싱글커버", ts: "싱글토퍼", pc: "베개", dc: "이불", bed: "침구" };
  const lnVals = l => { const v = {}; LN_K.forEach(k => { v[k] = lnN(l[k]); }); if (lnN(l.bed)) v.bed = lnN(l.bed); return v; };   // 예전 침구 세트(bed): 값이 있을 때만(새 화면은 보내지 않음)
  const lnSnap = o => { const l = o && o.ln; return l && (l.mode === "std" || l.mode === "edit") ? Object.assign(lnVals(l), { ln: l.mode }) : {}; };
  const lnLog = o => { const l = lnSnap(o); return l.ln ? ` (린넨 ${LN_K.concat("bed").filter(k => k === "large" || k === "small" || l[k]).map(k => LN_SH[k] + l[k]).join(" ")}${l.ln === "edit" ? " 고침" : o.lnc && o.lnc.m === "std" ? " 기본대로" : ""})` : ""; };
  // [web] 2026-12-08 걷음(회수) — 그 청소에서 걷어 낸 수건 · 침구(설계 docs/키핑-린넨세탁-고도화-설계.md 3장). 계산은 web/hk-linen.js, 여기는 도장에 남기기만.
  //   rc = { large, small, bed, m }(m = "std" 기본값 · "edit" 고침). rc가 없는 도장 = 미입력. DB 변경 없음(도장 안 칸)
  // [web] 2026-12-08 더티룸 표시: 완료 도장 done.dirty === true(정산 #167이 읽는 키). 없으면 칸을 만들지 않는다
  const ezSnap = o => (o && o.ez === true ? { ez: true } : {});   // 634: 쉬운 화면에서 끝낸 청소(메이드 체크 없음)
  const dirtySnap = o => (o && o.dirty === true ? { dirty: true } : {});
  // [web] 2026-12-09 인스펙(대표 결정 136 = 나 · 140 = 가 화면만 먼저): 점검 결과는 청소 기록 문서의 insp 칸에 남긴다(설계 docs/객실점검-인스펙션-설계메모.md 4-1).
  //   항목은 id로만(글은 기준표 linenCfg/insp에). 모양은 web/hk-insp.js build()가 만든 것만 받는다 — 여기서는 길이 · 글자만 다시 자른다. DB 변경 없음(서버 규칙 0021이 막지 않는 칸)
  const INSP_ID = /^[a-z][a-z0-9]{0,11}$/, INSP_TO = ["fm", "hk", "lost", "note"], INSP_KIND = ["out", "stay", "only"];
  const INSP_TEL = /(?<!\d)(?:\+\d{1,3}[-\s.]?)?0\d{1,2}[-\s.]?\d{3,4}[-\s.]?\d{4}(?!\d)/g;
  const inspClean = i => {
    if (!i || !INSP_KIND.includes(i.kind) || !Array.isArray(i.ok) || !Array.isArray(i.bad)) return null;
    const ok = i.ok.filter(x => INSP_ID.test(x)).slice(0, 160), bad = i.bad.filter(b => b && INSP_ID.test(b.i) && INSP_TO.includes(b.to)).slice(0, 160).map(b => {
      const o = { i: b.i, to: b.to };
      if (b.ref) o.ref = String(b.ref).slice(0, 60);
      if (b.ref && b.d) o.d = 1;
      if (b.note) o.note = clean(String(b.note).replace(INSP_TEL, "[번호 가림]"), 80);   // 전화번호 꼴 숫자는 저장 전에 가린다(손님 연락처가 객실 기록에 남지 않게 — 0028 조건 3)
      if (b.x && b.x.at > 0) o.x = { at: +b.x.at, uid: String(b.x.uid || "").slice(0, 64), by: clean(b.x.by, 40) };
      return o;
    });
    if (!ok.length && !bad.length) return null;
    const all = Math.min(ok.length, Math.max(0, parseInt(i.all, 10) || 0));   // 2026-12-28 결정 577: [전체 · 나머지 이상 없음]으로 한 번에 O로 채운 개수(선택 칸 — 없으면 하나씩 누른 기록)
    return Object.assign({ v: Math.max(0, parseInt(i.v, 10) || 0), kind: i.kind, t0: +i.t0 > 0 ? +i.t0 : 0, n: ok.length + bad.length, ok, bad }, all ? { all } : {});
  };
  const inspSnap = (o, actor) => { const i = inspClean(o && o.insp); return i ? { insp: by(actor, i) } : {}; };
  const inspLog = o => { const i = inspClean(o && o.insp); if (!i) return ""; const n = i.bad.filter(b => !b.x).length; return " · 인스펙" + (n ? `(문제 ${n}건)` : ""); };
  const rcSnap = o => { const r = o && o.rc; return r && (r.mode === "std" || r.mode === "edit") ? { rc: Object.assign(lnVals(r), { m: r.mode }) } : {}; };
  // [web] 2026-12-09 린넨 직접 입력(대표 지시): 룸메이드가 센 값이면 lnc = { m: "same"(투입 = 회수와 같음) | "each", dev: [기본과 ±2 넘게 다른 칸] }
  //   2026-12-22 대표 결정(기본값 + 다를 때만): m = "std"([이상 없음 — 기본대로], 자동값) | "diff"([다르게 넣었음]) + cnt = 사람이 정한 칸(나머지 칸은 기본값 그대로) — 센 값과 자동값을 나중에 구분
  const lncCells = a => (Array.isArray(a) ? a : []).filter(x => /^(rc|ln)\.(large|small|mq|tq|ms|ts|pc|dc|bed)$/.test(x)).slice(0, 18);
  const lncSnap = o => { const c = o && o.lnc; return c && ["same", "each", "std", "diff"].includes(c.m) ? { lnc: Object.assign({ m: c.m, dev: lncCells(c.dev) }, c.m === "std" || c.m === "diff" ? { cnt: lncCells(c.cnt) } : {}) } : {}; };

  // [web] 2026-12-18 결정 326 = 가: 채팅 글로 넣은 재실 요청은 그 글 번호(cm)를 함께 남긴다 — 청소표 「채팅」 표시 · 누르면 그 글. 숫자만(글 본문 · 손님 정보 없음)
  const chatRef = v => { const n = Number(v); return Number.isInteger(n) && n > 0 ? { cm: n } : {}; };
  // [web] 2026-12-30 대표 결정 618 = 가: 재실 요청 · 청소 X · 무응답을 저장해도 끝난 청소 기록(누가 · 언제 · 린넨)이 사라지지 않는다. 예전에는 셋 모두 done을 말없이 비웠다
  //   끝난 방이면 저장하지 않고 err.finished(끝난 도장) · err.cur(최신 기록)를 던진다 → 화면이 묻는다. again = 직원이 [다시 청소 요청]을 누름 → 끝난 도장을 was로 옮기고 새 요청을 받는다
  //   화면을 열어 둔 사이 끝난 방도 같다(expect done: null에 걸리면 서버 기록을 다시 읽어 판단)
  const AGAIN_K = ["start", "cleaned", "done", "vipOk"], stampK = r => JSON.stringify(Object.assign({}, r, { at: 0 }), Object.keys(r || {}).sort());
  const finishedErr = (id, d) => { const e = new Error(`${String(id).replace(/^.*-/, "")}호는 이미 청소가 끝났습니다.`); e.finished = d.done; e.cur = d; return e; };
  async function replyWrite(date, id, cur, reply, actor, act, again) {
    const had = !!(cur && cur.done); if (had && !again) throw finishedErr(id, cur);
    const m = had ? stash(cur, AGAIN_K.filter(k => cur[k])) : null, rp = m ? Object.assign({}, reply, { again: true }) : reply;
    try { return await write(date, id, cur, Object.assign({ reply: rp }, m ? m.patch : {}), actor, act + (m ? " · 다시 청소" : ""), m ? m.expect : { done: null }); }
    catch (e) {
      if (!e || !e.conflict || !S().get) throw e;
      let now0 = null; try { now0 = await S().get(OPS.COL.roomSvc, sid(date, id)); } catch (e2) {}
      if (now0 && now0.reply && now0.reply.uid && !now0.done && stampK(now0.reply) === stampK(rp)) { const d = Object.assign({}, now0); delete d.id; return d; }   // 응답만 못 받고 다시 보냄
      if (now0 && now0.done) throw finishedErr(id, now0);
      throw e;
    }
  }
  OPS.Svc = {
    sid, outDone, outView, leftView, outRec, goneOf, usedAt, owed, wasList, wasDocs, OWED_BACK: BACK, OWED_MANY: MANY, NOENT, noEnt, DLV, dlvOnly, canDlv, rows, status, DONE_KINDS, doneSnap, lnN, vipWait, isReady, REQ_KINDS, NORET_TO, reqFull, reqText, reqPick, RULE_MODES, WD, ruleOn, ruleDue, ruleFor, memoFor, ruleLabel, ruleSkip, hhmm, askFo, foNeeds, hkNeedsAck, foNeedsAck, foCoNeedsAck, hkTodo, forceDue, hkSort, summary, windowStart, stayWork,
    // [web] 2026-12-07 재실 안내 발송 되살림(대표 결정 ⑮): 이력 글은 화면 단추 이름 그대로("안내 보냄")
    send: (date, id, cur, actor, via) => { const v = clean(via, 12); return write(date, id, cur, { sent: by(actor, { via: v }) }, actor, "안내 보냄" + (v ? "(" + v + ")" : "")); },
    unsend: (date, id, cur, actor) => write(date, id, cur, { sent: null }, actor, "안내 보냄 취소"),
    // [web] 2026-12-11 [입실](현황판 객실 판 ② · 결정 157, 서버 규칙 0054: 프론트 · 관리 · OWNER만 — 0021 프론트만 칸 ci). 누가 · 언제만, 손님 정보 없음
    checkin: (date, id, cur, actor) => write(date, id, cur, { ci: by(actor) }, actor, "입실", firstOnly("ci")),
    uncheckin: (date, id, cur, actor) => write(date, id, cur, { ci: null }, actor, "입실 취소"),
    // [web] 2026-12-21 대표 결정 400 = 가: 룸체인지 등록 기록(옛 방 그날 문서 rmChg) — 사유와 상관없이 판 옛 방에 "룸체인지 · 예약표 반영 대기".
    //   새 방 객실 번호 · 사유 코드 · 누가 · 언제 · 손님이 그 방에 있었는지(live)만. 손님 정보 없음. 알림 · 업무 없음(이력 글은 채팅 자동 글 규칙에 걸리지 않는 말)
    roomChg: (date, id, cur, actor, to, why, live) => {
      const t = /^[a-z][a-z0-9]{0,11}-\d{1,5}$/.test(String(to || "")) ? String(to) : "", w = /^[a-z]{2,12}$/.test(String(why || "")) ? String(why) : "";
      if (!t) return Promise.reject(new Error("새 객실 번호가 맞지 않습니다."));
      return write(date, id, cur, { rmChg: by(actor, { to: t, why: w, live: !!live }) }, actor, "룸체인지 등록(→ " + t.split("-")[1] + "호)");
    },
    // [web] 2026-12-18 결정 284 · 288 = 가(DB 규칙 0073): [노쇼] = 그날 roomSvc ns(누가 · 언제). [입실]이 없을 때만(첫 기록), 서버가 손님 정보 노쇼 시각으로 옮겨 적는다
    noshow: (date, id, cur, actor) => write(date, id, cur, { ns: by(actor) }, actor, "노쇼", firstOnly("ns", { ci: null })),
    // 642: 노쇼로 빠진 방을 사람이 다시 정비할 방으로(쓴 흔적 등). 그날 기록 nsw에 누가 · 언제. 이력 이름은 "노쇼"로 시작하지 않는다(채팅 자동 글 0079 규칙 23은 "노쇼" 한 낱말만이지만 헷갈리지 않게)
    nsWork: (date, id, cur, actor, on) => write(date, id, cur, { nsw: on ? by(actor) : null }, actor, on ? "정비 필요(노쇼 방)" : "정비 필요 되돌림(노쇼 방)", { start: null, cleaned: null, done: null }),
    unnoshow: (date, id, cur, actor) => write(date, id, cur, { ns: null }, actor, "노쇼 취소"),
    replyTime: (date, id, cur, actor, window, items, again) => {
      const w = clean(window, 30);
      if (!w) throw new Error("청소 시간대를 적어 주십시오. 예: 11~13");
      return replyWrite(date, id, cur, by(actor, { type: "time", window: w, items: clean(items, 200) }), actor, "회신: 시간 " + w, again);
    },
    // 재실 요청 입력(v0.19): 외출 시각·복귀 예정 시각(전에는 시작·끝) + 요청 종류(1개 이상) + 짧은 메모(선택)
    request: (date, id, cur, actor, o, again) => {
      // [web] 2026-12-04(2단계 ③) 시작 = 외출 시각, 끝 = 복귀 예정 시각. "복귀 모름"이면 끝 = 20:00으로 저장하고 noRet 표시를 남긴다
      const noRet = !!(o && o.noRet), from = hhmm(o && o.from), to = noRet ? NORET_TO : hhmm(o && o.to);
      if (!from || !to) throw new Error(!from ? "외출 시각을 골라 주십시오." : "복귀 예정 시각을 골라 주십시오. 모르면 \"복귀 모름\"을 누르십시오.");
      if (to <= from) throw new Error(noRet ? "외출 시각이 " + NORET_TO + " 이후면 복귀 예정 시각을 직접 골라 주십시오." : "복귀 예정 시각이 외출 시각보다 늦어야 합니다.");
      let kinds = REQ_KINDS.filter(k => ((o && o.kinds) || []).includes(k));
      if (kinds.includes("전체 정비")) kinds = kinds.filter(k => k !== "정비");   // 전체 정비가 정비를 포함한다
      if (!kinds.length) throw new Error("요청한 청소를 하나 이상 골라 주십시오.");
      const w = from + "~" + to, memo = clean(o && o.memo, 100), cm = chatRef(o && o.cm);
      return replyWrite(date, id, cur, by(actor, Object.assign({ type: "time", window: w, from, to, kinds, items: memo }, noRet ? { noRet: true } : {}, cm)), actor, "재실 요청 " + w + (noRet ? "(복귀 모름)" : "") + " " + kinds.join("·") + (memo ? " / " + memo : "") + (cm.cm ? " · 채팅" : ""), again);
    },
    replyRefuse: (date, id, cur, actor, items, cmId) => replyWrite(date, id, cur, by(actor, Object.assign({ type: "refuse", window: "", items: clean(items, 200) }, chatRef(cmId))), actor, (items ? "회신: 청소 X, " + clean(items, 40) : "회신: 청소 X") + (cmId ? " · 채팅" : "")),
    replyNone: (date, id, cur, actor) => replyWrite(date, id, cur, by(actor, { type: "none", window: "", items: "" }), actor, "무응답(청소 없음)"),
    // [다시 청소 요청]으로 받은 요청을 지우면(아직 새 청소를 시작하기 전) was로 옮겼던 앞 완료 기록이 제자리로 돌아온다 — 이미 치운 방이 "안 치운 방"으로 남지 않게.
    //   새 청소를 이미 시작했으면 되돌리지 않고 까닭을 알린다(하던 청소가 할 일에서 사라지지 않게 요청도 그대로). 새 청소까지 끝났으면 예전처럼 요청만 지운다
    clearReply: async (date, id, cur, actor) => {
      const again = c => !!(c && c.reply && c.reply.again && c.was && c.was.done && !c.done), going = c => again(c) && (c.start || c.cleaned);
      const stop = c => { const g = c.start || c.cleaned, t = new Date(g.at + 9 * 36e5).toISOString().slice(11, 16); return new Error(`${String(id).replace(/^.*-/, "")}호는 ${t}에 새 청소를 시작해${g.by ? "(" + g.by + ")" : ""} 앞 완료로 되돌리지 않았습니다. 요청은 그대로입니다.`); };
      if (going(cur)) throw stop(cur);
      if (!again(cur)) return write(date, id, cur, { reply: null }, actor, "회신 지움");
      const w = cur.was;
      try { return await write(date, id, cur, Object.assign({ reply: null }, Object.fromEntries(AGAIN_K.filter(k => w[k]).map(k => [k, w[k]])), { was: w.prev || null }), actor, "회신 지움 · 앞 완료로 되돌림", { reply: cur.reply, was: w, start: null, cleaned: null, done: null }); }
      catch (e) { if (!e || !e.conflict || !S().get) throw e; let c = null; try { c = await S().get(OPS.COL.roomSvc, sid(date, id)); } catch (e2) {} if (going(c)) throw stop(c); throw e; }
    },
    checkout: async (date, id, cur, actor, room) => {
      const doc = await write(date, id, cur, { co: by(actor) }, actor, "퇴실 완료", firstOnly("co"));
      // 비밀번호를 제공한 객실은 퇴실 때 비번 변경 업무를 만든다
      // 퇴실 완료를 취소했다가 다시 눌러도 업무는 한 번만(문서에 업무 id를 남긴다)
      if (doc.pwGiven && !(cur && cur.co) && !doc.pwTask && OPS.Core) {
        // [web] 2026-12-02 퇴실 완료는 이미 저장됐으니 업무 만들기가 실패해도 "저장 실패"로 보이지 않게 따로 알린다.
        //       못 만든 업무는 ensurePwTask가 1분마다 다시 만든다(ERR-010: 예전에는 다시 만들 길이 없어 도어락 비밀번호 교체가 빠질 수 있었다)
        try { return await OPS.Svc.ensurePwTask(date, id, doc, actor, room); }
        catch (e) { const err = new Error("퇴실 완료는 저장됐습니다. 비번 변경 업무는 아직 못 만들었습니다(" + (e && e.message || e) + "). 연결이 돌아오면 자동으로 다시 만듭니다."); err.saved = true; throw err; }
      }
      return doc;
    },
    // [web] 2026-12-02 비밀번호 제공 객실이 퇴실 완료됐는데 비번 변경 업무가 연결되지 않았으면 만든다(여러 기기가 동시에 불러도 업무는 하나 — 정해진 id)
    needsPwTask: s => !!(s && s.pwGiven && s.co && !s.pwTask),
    ensurePwTask: async (date, id, cur, actor, room) => {
      if (!OPS.Svc.needsPwTask(cur) || !OPS.Core) return cur;
      // [web] 여러 명이 거의 동시에 눌러도 업무는 하나(정해진 id로 한 번만 만들기). 시뮬레이션: 50명 동시 → 전에는 15건
      const t = await OPS.Core.createTask({ kind: "pwchange", title: "비번 변경 (비밀번호 제공 객실 퇴실)", room: room && room.no, building: room && room.b, roomId: id, toDept: OPS.CTX.pwDept || "FM", priority: "주의", onceId: "pw__" + sid(date, id) }, actor);
      if (t.dup && cur.pwTask === t.id) return cur;
      return write(date, id, cur, { pwTask: t.id }, actor, t.dup ? "비번 변경 업무 연결" : "비번 변경 업무 등록");
    },
    undoCheckout: (date, id, cur, actor) => write(date, id, cur, { co: null }, actor, "퇴실 완료 취소", { done: cur && cur.done && !outDone(cur) ? cur.done : null }),   // [web] 그사이 입실 가능이 되었으면 취소 안 함
    // [web] 키핑: 손님이 나간 것을 직접 확인(프론트 퇴실 완료 전). 퇴실 완료와 같게 기록하고(비번 변경 업무 포함), 키핑 확인·청소 시작까지
    hkCheckout: async (date, id, cur, actor, room, startNow) => {
      const doc = await OPS.Svc.checkout(date, id, cur, actor, room);
      const p = actor.role === "HK" ? { hkAck: by(actor) } : {}; if (startNow) p.start = by(actor);   // 관리자가 누르면 키핑에는 "새로 온 것"으로 남긴다
      const who = actor.role === "HK" ? "키핑" : "관리자";
      return write(date, id, doc, p, actor, startNow ? who + " 퇴실 확인·청소 시작" : who + " 퇴실 확인", startNow ? firstOnly("start") : undefined);
    },
    foCoAck: (date, id, cur, actor) => write(date, id, cur, { foCoAck: by(actor) }, actor, "프론트 확인(키핑 퇴실 확인)"),
    // 키핑: 청소하러 갔는데 아직 손님이 있음 → 프론트가 레이트·연장·퇴실 완료로 답한다
    // [web] 재실 청소 종류를 직접 바꾸기(객실 이동·손님 사정). 누가 바꿨는지 남는다
    setKind: (date, id, cur, actor, kind) => write(date, id, cur, { kindSet: kind ? by(actor, { kind }) : null }, actor, kind ? "청소 종류 → " + (kind === "전체재실" ? "전체재실" : "재실청소") : "청소 종류 자동으로"),
    stillIn: (date, id, cur, actor) => write(date, id, cur, { stillIn: by(actor) }, actor, "손님 아직 있음"),
    noEntry: (date, id, cur, actor, why) => { if (!NOENT[why]) throw new Error("까닭을 골라 주십시오."); return write(date, id, cur, { stillIn: by(actor, { why }) }, actor, "못 들어감 · " + NOENT[why]); },
    // 622: 시작 · 완료한 방에는 남기지 않는다(그사이 다른 사람이 시작했으면 저장하지 않고 알림)
    dlv: (date, id, cur, actor) => write(date, id, cur, { stillIn: by(actor, { why: DLV }), hkAck: by(actor) }, actor, DLV_ACT, { start: null, cleaned: null, done: null }),
    undoDlv: (date, id, cur, actor) => write(date, id, cur, { stillIn: null }, actor, DLV_BACK, { stillIn: (cur && cur.stillIn) || null }),
    // 604: [손님 있음 → 프론트]를 잘못 눌렀을 때. 내가 본 알림 그대로일 때만(그사이 프론트가 답했으면 화면이 단추를 뺀다). 이력 이름은 "손님 아직 있음"으로 시작하지 않는다(채팅 자동 글 규칙 17이 ⚠ 글을 또 올림)
    undoStill: (date, id, cur, actor) => write(date, id, cur, { stillIn: null }, actor, "손님 있음 알림 취소", { stillIn: cur.stillIn, co: cur.co !== undefined ? cur.co : null }),
    undoNoEntry: (date, id, cur, actor) => write(date, id, cur, { stillIn: null }, actor, "못 들어감 되돌림")   /* "…취소"로 끝나면 채팅 자동 글(0075 규칙 22)이 올라간다 — 이 이름을 바꾸지 않는다 */,
    late: (date, id, cur, actor, time) => {
      if (!/^\d{1,2}:\d{2}$/.test(time || "")) throw new Error("레이트 체크아웃 시각을 골라 주십시오.");
      return write(date, id, cur, { late: by(actor, { time }) }, actor, "레이트 " + time);
    },
    ext: (date, id, cur, actor, on) => write(date, id, cur, { ext: on ? by(actor) : null }, actor, on ? "연장(재실로 바뀜)" : "연장 취소"),   // 글은 "연장("으로 시작해야 한다 — 채팅 자동 글 규칙(DB 0075 19번 '^연장\(')
    // 프론트: 이 객실 먼저(입실 시각)
    prio: (date, id, cur, actor, time) => write(date, id, cur, { prio: time ? by(actor, { time }) : null }, actor, time ? "우선 준비 " + time : "우선 해제"),
    // 키핑: 퇴실 객실 진행 단계
    start: (date, id, cur, actor) => write(date, id, cur, { start: by(actor), hkAck: by(actor) }, actor, "청소 시작", firstOnly("start")),   // [web] 시작 = 새 내용도 본 것
    cleaned: (date, id, cur, actor, snap) => write(date, id, cur, { cleaned: by(actor, Object.assign(doneSnap(snap), lnSnap(snap), rcSnap(snap), lncSnap(snap), ezSnap(snap), dirtySnap(snap))) }, actor, "청소 끝·인스펙 대기" + (dirtySnap(snap).dirty ? " · 더티룸" : "") + lnLog(snap), firstOnly("cleaned")),   // [web] 2026-12-14 결정 231: 퇴실 더티룸 = 청소 끝 도장
    // [web] 2026-12-14 대표 결정 234 = 가 [린넨 추가 기입]: 정비 중 린넨을 더 갈았을 때 키핑 전원(메이드 · 하우스맨 · 부서장)이 그 방에 더 적는다.
    //   한 줄 = 교체한 수(걷은 수 = 넣은 수) 8품목. 앞에 덧붙이기만(최근 20줄), 누가 · 언제 남음. 청소 단계 칸이 아니라 0053 · 0059 담당 검사 밖 — DB 변경 없음
    //   2026-12-23 재검수 B9: "내가 본 줄들이 그대로일 때만" 저장하고(0012 ops_merge_if), 그 사이 다른 사람이 적었으면 새 줄들을 읽어 그 위에 다시 붙인다 — 예전에는 늦은 사람이 앞 사람 줄을 덮어썼다.
    //   20줄이 넘으면 오래된 줄이 합계에서 조용히 빠지던 것 → 60줄까지 모두 두고, 넘으면 저장하지 않고 알린다
    // 604: 린넨 추가 기입 취소 — 내가 적은 그 줄만 뺀다(이력에는 남음). 그사이 다른 사람이 더 적었으면 새 줄들을 읽어 그 줄만 뺀다
    lnAddUndo: async (date, id, cur, actor, at) => {
      const store = S();
      for (let i = 0, base = cur; ; i++) {
        const had = Array.isArray(base && base.lnAdd) ? base.lnAdd : [], z = had.find(y => y && y.at === at && (y.uid || "") === (actor.uid || ""));
        if (!z) { if (i > 0) { const d = Object.assign({}, base); delete d.id; return d; } throw new Error("이미 취소된 기록입니다."); }
        try { return await write(date, id, base, { lnAdd: had.filter(y => y !== z) }, actor, "린넨 추가 기입 취소 (" + LN_K.filter(k => z[k]).map(k => LN_SH[k] + z[k]).join(" ") + ")", { lnAdd: base.lnAdd }); }
        catch (e) { if (!e || !e.conflict || i >= 4 || !store.get) throw e; base = await store.get(OPS.COL.roomSvc, sid(date, id)); }
      }
    },
    lnAdd: async (date, id, cur, actor, v, at) => {   // at(선택) = 이 창에서 처음 누른 시각. 응답을 잃고 같은 수로 다시 누르면 같은 값이 와서 이미 들어간 줄을 알아본다
      const x = lnVals(v || {}); delete x.bed;
      const n = LN_K.reduce((a, k) => a + x[k], 0);
      if (!n) throw new Error("더 갈은 린넨 수를 하나 이상 눌러 주십시오.");
      const row = Object.assign(by(actor, x), at ? { at } : {}), act = "린넨 추가 기입 (" + LN_K.filter(k => x[k]).map(k => LN_SH[k] + x[k]).join(" ") + ")", store = S();
      for (let i = 0, base = cur; ; i++) {
        const had = Array.isArray(base && base.lnAdd) ? base.lnAdd : [];
        if ((i > 0 || at) && had.some(z => z && z.at === row.at && (z.uid || "") === row.uid && LN_K.every(k => (z[k] || 0) === (row[k] || 0)))) { const d = Object.assign({}, base); delete d.id; return d; }   // 응답만 못 받고 이미 들어간 줄
        if (had.length >= 60) throw new Error("이 방의 추가 기입이 60번을 넘었습니다. 키핑 부서장에게 알려 주십시오.");
        try { return await write(date, id, base, { lnAdd: [row].concat(had) }, actor, act, { lnAdd: base && base.lnAdd !== undefined ? base.lnAdd : null }); }
        catch (e) { if (!e || !e.conflict || i >= 4 || !store.get) throw e; base = await store.get(OPS.COL.roomSvc, sid(date, id)); }
      }
    },
    // [web] 2027-01-01 대표 지시 634: 쉬운 화면 메이드가 쓴 린넨 글("수건 2장 없음"). 수를 짐작해 고치지 않고 그 방에 글을 남겨 부서장이 확인한다. 같은 날 여러 번 쓰면 이어 붙인다
    lnAskOpen: s => { const q = s && s.lnAsk, e = s && (s.cleaned || s.done); return !!(q && q.text && e && !(q.ok && q.ok.at >= e.at && q.ok.at >= q.at)); },
    lnAsk: (date, id, cur, actor, text) => { const t = clean(String(text || "").replace(INSP_TEL, "[번호 가림]").replace(/\s+/g, " "), 60), p = cur && cur.lnAsk; if (!t) throw new Error("글이 비어 있습니다.");
      return write(date, id, cur, { lnAsk: by(actor, { text: p && p.text && !p.ok ? (p.text + " / " + t).slice(0, 180) : t }) }, actor, "린넨 글 — " + t); },
    // 확인: v 없음 = 기본 수량 맞음 · v = { ln, rc, lnc } 고친 수(그 방 도장의 린넨 칸만 바꿈 — 끝낸 사람 · 시각 · 청소 종류 그대로). "내가 본 도장 그대로일 때만"
    lnOk: (date, id, cur, actor, v) => {
      if (!cur || !cur.lnAsk || !(cur.cleaned || cur.done)) throw new Error("확인할 린넨 글이 없습니다.");
      const p = { lnAsk: Object.assign({}, cur.lnAsk, { ok: by(actor) }) };
      if (v) ["cleaned", "done"].forEach(k => { if (cur[k] && (k === "cleaned" || !cur.cleaned || cur.done.ln)) p[k] = Object.assign({}, cur[k], lnSnap(v), rcSnap(v), lncSnap(v)); });
      return write(date, id, cur, p, actor, v ? "린넨 수 고침" + lnLog(v) : "린넨 확인 · 기본 수량 맞음", { lnAsk: cur.lnAsk, cleaned: cur.cleaned || null, done: cur.done || null });
    },
    setPwGiven: (date, id, cur, actor, on) => write(date, id, cur, { pwGiven: !!on }, actor, on ? "비번 제공 표시" : "비번 제공 해제"),
    // [web] 담당 바꾸기(청소표 담당보다 우선). name "" = 담당 없음, null = 청소표 담당으로 되돌리기
    //   [web] 2026-12-06 to = 계정 목록에서 고른 담당의 계정 id(있을 때만). "내 방"을 이름 글자가 아니라 계정으로 가리는 데 쓴다
    //   [web] 2026-12-07 expect(선택) = "내가 본 담당이 그대로일 때만"(붓 칠하기 배정: 두 기기가 같은 방을 동시에 바꾸면 나중 것은 저장하지 않고 알린다). 안 주면 예전처럼 조건 없이 저장
    setAsg: (date, id, cur, actor, name, to, expect) => write(date, id, cur, { asg: name === null ? null : by(actor, Object.assign({ name: clean(name, 20) }, to && name ? { to: String(to).slice(0, 64) } : {})) }, actor, name === null ? "담당 → 청소표대로" : name ? "담당 → " + clean(name, 20) : "담당 없음", expect),
    // [web] 2026-12-18 동시 사용 L2(docs/동시사용-50명-점검.md): "내가 본 메모가 그대로일 때만" 저장한다(0012 ops_merge_if, DB 변경 없음).
    //   예전에는 두 사람이 같은 방 메모를 거의 같이 저장하면 둘 다 "저장됨"이고 앞 사람 글이 사라졌다(이력에만 남음). 늦은 사람은 CONFLICT를 받고, 쓴 글은 칸에 그대로 남는다(화면 ctMemoSave)
    setMemo: (date, id, cur, actor, text) => write(date, id, cur, { memo: text ? by(actor, { text: clean(text, 300) }) : null }, actor, "추가 내용", { memo: (cur && cur.memo) || null }),
    ack: (date, id, cur, actor) => write(date, id, cur, { hkAck: by(actor) }, actor, "키핑 확인"),
    foAck: (date, id, cur, actor) => write(date, id, cur, { foAck: by(actor) }, actor, "프론트 확인(입실 가능)"),
    done: (date, id, cur, actor, small, large, snap) => {
      const n = v => Math.max(0, Math.min(20, parseInt(v, 10) || 0));
      return write(date, id, cur, Object.assign({ done: by(actor, Object.assign({ small: n(small), large: n(large) }, doneSnap(snap), lnSnap(snap), rcSnap(snap), lncSnap(snap), ezSnap(snap), dirtySnap(snap))), hkAck: (cur && cur.hkAck) || by(actor) }, inspSnap(snap, actor)), actor, "청소 완료" + (dirtySnap(snap).dirty ? " · 더티룸" : "") + (lnLog(snap) || (n(small) || n(large) ? ` (작${n(small)} 큰${n(large)})` : "")) + inspLog(snap), firstOnly("done", { co: (cur && cur.co) || null }));   // [web] 그사이 퇴실 완료가 취소됐으면 저장 안 함
    },
    // [web] 2026-11-30 시설 업무가 열린 채 입실 가능으로 바꾼 사유(객실 기록에 남김). tasks = 그때 열려 있던 시설 업무 id
    defectOk: (date, id, cur, actor, why, tasks) => write(date, id, cur, { defectOk: by(actor, { why: clean(why, 120), tasks: (tasks || []).slice(0, 10) }) }, actor, "하자 있는 채 입실 가능 — 사유: " + clean(why, 120)),
    // [web] 2026-12-08 완료 뒤에 더티룸 표시를 고침(빠뜨림 · 잘못 누름). 완료 도장은 그대로 두고 dirty 칸만 켜고 끈다. 이력 한 줄
    //   [web] 2026-12-14 결정 231: 퇴실 방은 청소 끝 도장(cleaned)에 남긴다 — 청소 끝이 있으면 그 도장, 없으면 완료 도장. 끌 때는 두 도장 모두에서 지운다(예전 재실 기록 포함)
    setDirty: (date, id, cur, actor, on) => {
      if (!cur || !(cur.done || cur.cleaned)) throw new Error("청소 완료 뒤에만 더티룸 표시를 고칠 수 있습니다.");
      const p = {};
      ["cleaned", "done"].forEach(k => { if (!cur[k]) return; const d = Object.assign({}, cur[k]); delete d.dirty; p[k] = d; });
      if (on) p[cur.cleaned ? "cleaned" : "done"].dirty = true;
      return write(date, id, cur, p, actor, on ? "더티룸 표시" : "더티룸 표시 취소");
    },
    // [web] 2026-12-09 인스펙만 남기기(완료 도장 없이): 시설 문제가 열려 있어 입실 가능을 못 누르는 퇴실 방 · 문제 하나 취소(144)
    // [web] 2026-12-12 대표 결정 217(퇴실 [인스펙 완료] = 키핑 부서장 · 하우스맨): 룸메이드가 청소하며 체크한 결과는 inspM 칸(인스펙 대기). 최종 인스펙(insp)은 부서장 · 하우스맨이 이 목록을 보고 남긴다. DB 변경 없음(0021 · 0053 막지 않는 칸)
    inspM: (date, id, cur, actor, i) => { const c = inspClean(i); if (!c) throw new Error("인스펙 체크가 비어 있습니다."); const n = c.bad.filter(b => !b.x).length; return write(date, id, cur, { inspM: by(actor, c) }, actor, "청소 중 인스펙 체크" + (n ? `(문제 ${n}건)` : "") + " → 인스펙 대기"); },
    insp: (date, id, cur, actor, i, act) => { const s = inspSnap({ insp: i }, actor); if (!s.insp) throw new Error("인스펙 결과가 비어 있습니다."); if (act && cur && cur.insp && cur.insp.at) { s.insp.at = cur.insp.at; s.insp.by = cur.insp.by || ""; s.insp.uid = cur.insp.uid || ""; s.insp.role = cur.insp.role || s.insp.role; } return write(date, id, cur, s, actor, act || ("인스펙 끝" + inspLog({ insp: i }).replace(" · 인스펙", ""))); },
    // [web] 2026-12-23 재검수 B13 [다시 청소](부서장 · 하우스맨 인스펙): 시작 · 청소 끝 · 룸메이드 체크를 비워 담당의 할 일로 되돌리고, 누가 · 언제 · 어디(선택)를 redo 칸에 남긴다.
    //   지운 청소 끝 값(린넨 수 포함)은 이력 글과 감사 기록에 남고, 다시 끝낼 때 린넨을 다시 적는다(같은 방을 두 번 세지 않게). 더티룸 표시는 redo.dirty로 이어진다. DB 변경 없음
    reclean: (date, id, cur, actor, why) => {
      if (!cur || !cur.cleaned || cur.done) throw new Error("인스펙 대기 방이 아닙니다(이미 끝났거나 다시 청소 중).");
      const w = clean(String(why || "").replace(INSP_TEL, "[번호 가림]"), 60);
      return write(date, id, cur, { start: null, cleaned: null, inspM: null, redo: by(actor, Object.assign(w ? { why: w } : {}, cur.cleaned.dirty ? { dirty: true } : {})) }, actor, "다시 청소" + (w ? " — " + w : ""), { cleaned: cur.cleaned, done: null });
    },
    undoDone: (date, id, cur, actor) => write(date, id, cur, { done: null, vipOk: null }, actor, "완료 취소"),
    // [web] 2026-12-29 대표 지시 604("메이드분들 실수로 체크하는경우 많은거같으니 상시 취소 가능하게"): 카드의 [취소] = 마지막 한 단계만 뒤로.
    //   backOf = 지금 취소할 단계 { k, at, uid, keep(지울 도장), patch, act, stop } · stop = 다음 사람이 이미 이어서 했거나 남이 누른 것이라 바로 취소하지 않는 까닭("" = 바로 취소)
    //   이력 이름은 "청소 시작 …" · "청소 완료 …"로 시작하지 않는다 — 채팅 자동 글(0075 규칙 11 · 13)이 ▶ 시작 · ✓ 완료를 한 번 더 올린다. "…취소"로 끝나면 규칙 22(↩ 취소)
    backOf: (x, actor, boss) => {
      const s = (x && x.s) || {}, out = !!x && x.type === "out"; if (!x || (s.ext && out)) return null;   // 연장한 방(602)은 재실 줄 — 재실과 같게 취소
      const base = Math.max((s.start && s.start.at) || 0, (s.cleaned && s.cleaned.at) || 0), live = i => !!(i && i.at && s.cleaned && i.at >= base);
      const B = (k, keep, patch, act) => ({ k, at: keep.at, uid: keep.uid || "", keep, patch, act, stop: "" });
      let b = null;
      if (s.done) b = B("done", s.done, { done: null, vipOk: null }, "완료 취소");
      else if (out && live(s.insp)) b = B("insp", s.insp, { insp: null }, "인스펙 취소");
      else if (out && live(s.inspM)) b = B("check", s.inspM, { inspM: null }, "인스펙 체크 취소");
      else if (out && s.cleaned) b = B("cleaned", s.cleaned, { cleaned: null, inspM: null }, "청소 끝 취소");
      else if (s.start) {
        // [손님 나감 ▶ 시작]은 한 번 누름으로 퇴실 확인과 시작을 함께 남긴다 → 취소도 둘 다(손님이 아직 있는 방이 "퇴실"로 남지 않게)
        const both = out && s.co && s.co.role === "HK" && s.co.uid === s.start.uid && s.start.at >= s.co.at && s.start.at - s.co.at < 60000;
        b = both ? B("left", s.start, { start: null, co: null }, "손님 나감 · 시작 취소") : B("start", s.start, { start: null }, "시작 취소");
      }
      if (!b) return null;
      const mine = !!boss || b.uid === ((actor && actor.uid) || "");
      b.stop = s.ci ? "ci" : !mine ? (out && (b.k === "done" || b.k === "insp") ? "insp" : "other") : b.k === "done" && s.vipOk && s.vipOk.uid !== b.uid && !boss ? "vip" : b.k === "left" && s.pwTask ? "pw" : "";
      return b;
    },
    // "내가 본 단계 그대로일 때만"(0012 ops_merge_if). 그사이 다른 사람이 이어서 했으면 저장하지 않고 err.now = 지금 기록. 응답만 못 받고 이미 취소된 것이면 그대로 성공
    back: async (date, id, cur, actor, b) => {
      const expect = {}; ["co", "start", "cleaned", "inspM", "insp", "done", "vipOk", "ci", "ext"].forEach(k => { expect[k] = (cur && cur[k]) || null; });
      try { return await write(date, id, cur, b.patch, actor, b.act, expect); }
      catch (e) {
        if (!e || !e.conflict || !S().get) throw e;
        const now = await S().get(OPS.COL.roomSvc, sid(date, id)), l = now && now.log && now.log[0];
        if (l && l.act === b.act && (l.uid || "") === (actor.uid || "") && l.at >= b.at && Object.keys(b.patch).every(k => !now[k])) { const d = Object.assign({}, now); delete d.id; return d; }
        e.now = now || null; throw e;
      }
    },
    // [web] VIP 객실 지정(인스펙 필요) / 해제, VIP 인스펙 완료 / 취소. 메모에 투숙객 이름·연락처는 적지 않는다
    setVip: (date, id, cur, actor, note) => write(date, id, cur, note === null ? { vip: null, vipOk: null } : { vip: by(actor, { note: clean(note, 60) }) }, actor, note === null ? "VIP 해제" : "VIP 지정(인스펙 필요)" + (note ? " / " + clean(note, 60) : "")),
    vipOk: (date, id, cur, actor, on) => write(date, id, cur, { vipOk: on ? by(actor) : null }, actor, on ? "VIP 인스펙 완료" : "VIP 인스펙 취소")
  };
})(typeof window !== "undefined" ? window : globalThis);
