/* 내일 청소표 만들기 — OPS 화면 쪽 조립(결정 437 = 가, 설계 메모 docs/내일청소표-OPS화면-437-메모.md).
   판단은 js/clean-make-core.js(= supabase/functions/_shared/clean-make-core.js 같은 글자, 시험 ct-make-test가 비교)만 쓴다.
   조립 순서는 서버 함수 gsheet-sync makeStep과 같다(Ops 판단 E: 서버 파일은 건드리지 않고, 같은 입력에서 결과가 같은지 시험으로 확인).
   입력 = 지금 화면이 읽는 OPS 자료(roomDays · roomSvc · property · clean_room_ref). 손님 이름 · 연락처 · 비번 · 예약번호는 다루지 않는다. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const MK = () => OPS.CleanMakeCore, CT = () => OPS.SeochoCT;

  // DB 규칙 0064 gsheet_make_input과 같은 모양을 화면 자료로 만든다.
  //   days = { 날짜: roomDays 문서 } · svc = [roomSvc 문서](최근 14일, id = 날짜__객실) · prop = property 문서
  function inputFrom(T, days, svc, prop) {
    const add = MK().addDays, dT = (days || {})[T] || {}, rooms = {};
    Object.entries(dT.rooms && typeof dT.rooms === "object" ? dT.rooms : {}).forEach(([id, r]) => {
      if (!r || typeof r !== "object") return;
      const o = {}; ["stay", "clean", "day"].forEach(k => { if (r[k] !== undefined && r[k] !== null) o[k] = r[k]; });
      rooms[id] = o;
    });
    const side = d => { const x = (days || {})[d] || {}; return { cleanSheet: x.cleanSheet || {}, cleanType: x.cleanType || {} }; };
    const lo = add(T, -14), sv = {};
    (svc || []).forEach(x => { const id = String(x && x.id || ""), k = x && x.done && x.done.kind; if (k && id >= lo && id < T) sv[id] = String(k); });
    const P = prop || {}, pr = {};
    Object.entries(P.rooms && typeof P.rooms === "object" ? P.rooms : {}).forEach(([id, r]) => {
      if (!r || typeof r !== "object") return;
      const o = {}; ["b", "no", "dong", "type", "hid"].forEach(k => { if (r[k] !== undefined && r[k] !== null) o[k] = r[k]; });
      pr[id] = o;
    });
    return { date: T, rooms, y: side(add(T, -1)), y2: side(add(T, -2)), svc: sv,
      prop: { buildings: (Array.isArray(P.buildings) ? P.buildings : []).map(b => ({ id: b && b.id, name: b && b.name })), rooms: pr } };
  }

  // makeStep(supabase/functions/gsheet-sync/index.ts)의 "refs 읽은 뒤 ~ rowsOf"와 같은 순서 — 바꾸면 서버도 같이(시험이 잡음)
  //   refs = clean_room_ref 줄 [{ room_id, c, u, fixed_memo, full_ok }]
  function build(inp, refs) {
    const M = MK(), date = inp.date, rooms = inp.rooms || {};
    const P = JSON.parse(JSON.stringify(inp.prop || {})), memos = {};
    P.rooms = P.rooms || {};
    (refs || []).forEach(r => { if (P.rooms[r.room_id]) { P.rooms[r.room_id].c = r.c == null ? undefined : r.c; P.rooms[r.room_id].u = r.u == null ? undefined : r.u; } if (r.fixed_memo) memos[r.room_id] = r.fixed_memo; });
    const y = M.addDays(date, -1), svc = inp.svc || {}, yd = inp.y || {}, y2 = inp.y2 || {};
    const yDone = {};
    Object.entries(svc).forEach(([id, k]) => { if (k && id.startsWith(y + "__")) yDone[id.slice(y.length + 2)] = String(k); });
    const yOk = {};
    (refs || []).forEach(r => { if (r.full_ok && String(r.full_ok).slice(0, 10) >= y) yOk[r.room_id] = 1; });
    const lastFull = {};
    const keep = (id, d) => { if (d && (!lastFull[id] || d > lastFull[id])) lastFull[id] = d; };
    (refs || []).forEach(r => { if (r.full_ok) keep(r.room_id, String(r.full_ok).slice(0, 10)); });
    Object.entries(svc).forEach(([id, k]) => { const i = id.indexOf("__"); if (k === "전체재실" && i > 0) keep(id.slice(i + 2), id.slice(0, i)); });
    const af = M.anchorFull(rooms, date, lastFull, yd.cleanSheet || {}, y2.cleanSheet || {});
    const cf = M.carryFull(af.rooms, yd.cleanSheet || {}, yDone, yOk);
    const rr = M.readyRooms(cf.rooms, yd.cleanSheet || {}, yDone);
    const labels = Object.assign({}, y2.cleanType || {}, yd.cleanType || {});
    const rows = M.rowsOf(rr.rooms, P, { memos, labels });
    return { date, rows, carried: cf.carried, carrySrc: cf.src, anchored: af.anchored, cycled: af.changed, ready: rr.ready, memos };
  }

  // 복사 글(머리 줄 없음, 13행부터) — 야간 검수 「청소표 만들기」 CT.tsv와 같은 칸:
  //   본관 B~I(당일 · C · UH · 동 · 호수 · 객실구분 · 청소 · 메모), 신관 B~D(당일 · UH · 호수) + F~H(객실구분 · 청소 · 메모). 신관 E(비번)는 건드리지 않음
  function copyText(rows, b, part) {
    const L = (rows && rows[b]) || [], memo = {};
    L.forEach(x => { if (x.memo) memo[x.room] = x.memo; });
    return CT().tsv(L, b, b === "main" ? 0 : part, memo);
  }

  // ※확인(결정 439 = 가): OPS 자료로 만들 수 있는 것만. 예약표 코멘트 · 테두리 · 손님 이름으로 보던 것(재예약 · 방 이동 · 성함 다름 · 같은 예약번호 · 월말 분할)은 없음 — 화면에 한 줄로 밝힌다.
  //   ctx = { nowMs, resv: sync_state(resv) 줄 | null, ySheetN: 전날 청소표 연동 방 수, prop } → { checks: [{ k, t, rooms }], info: [{ k, t, rooms }] }
  function checks(res, inp, ctx) {
    const c = [], info = [], M = MK(), P = (inp.prop && inp.prop.rooms) || {}, no = id => (P[id] && P[id].no) || String(id).slice(String(id).indexOf("-") + 1);
    const r = (ctx && ctx.resv) || null, ok = r && r.last_ok_at ? Date.parse(r.last_ok_at) : 0, now = (ctx && ctx.nowMs) || Date.now();
    if (!r) c.push({ k: "resv", t: "예약표 연동 상태를 읽지 못했습니다 — 최신 예약표가 반영됐는지 확인한 뒤 붙여 넣으세요", rooms: [] });
    else if (r.hold_at) c.push({ k: "resv", t: "예약표가 크게 바뀌어 반영을 멈춘 상태입니다 — 「청소 · 재실」에서 [확인하고 반영] 뒤 다시 만드세요", rooms: [] });
    else if ((r.fail_streak || 0) > 0 || !ok || now - ok > M.FRESH_MS) c.push({ k: "resv", t: "예약표 마지막 반영이 30분을 넘었거나 실패 중입니다 — 결과가 최신 예약표와 다를 수 있습니다", rooms: [] });
    if (!(ctx && ctx.ySheetN)) c.push({ k: "ysheet", t: "어제 청소표 연동 자료가 없습니다 — 전체재실 넘김 · 준비완료는 OPS 완료 기록만으로 판단했습니다", rooms: [] });
    const rows = (res.rows.main || []).concat(res.rows.annex || []), fixed = res.memos || {};
    const notStay = rows.filter(x => fixed[x.id] && (x.kind === "객실청소" || x.kind === "준비완료")).map(x => x.room);
    if (notStay.length) c.push({ k: "memo-out", t: "고정 메모가 있는 방인데 내일 연박이 아닙니다(손님이 바뀜) — 메모를 그대로 둘지 확인", rooms: notStay });
    const inRows = new Set(rows.map(x => x.id)), lost = Object.keys(fixed).filter(id => !inRows.has(id) && P[id]).map(no);
    if (lost.length) c.push({ k: "memo-lost", t: "고정 메모가 있는데 내일 청소 줄이 없는 방 — 필요하면 시트에 직접 옮기세요", rooms: lost });
    if (res.cycled.length) info.push({ k: "cycle", t: "전체재실 주기를 마지막 실제 전체재실 날 기준으로 다시 잡음(결정 199)", rooms: res.cycled.map(no) });
    if (res.carried.length) info.push({ k: "carry", t: "어제 전체재실을 마쳤다는 기록이 없어 내일도 전체재실(결정 177)", rooms: res.carried.map(no) });
    return { checks: c, info };
  }
  const tally = rows => { const n = { 객실청소: 0, 재실청소: 0, 전체재실: 0, 준비완료: 0 }; (rows || []).forEach(x => { if (x.kind in n) n[x.kind]++; }); return n; };

  OPS.CtMake = { inputFrom, build, copyText, checks, tally };
})(typeof window !== "undefined" ? window : globalThis);
