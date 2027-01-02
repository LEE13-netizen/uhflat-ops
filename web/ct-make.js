/* 내일 청소표 만들기 — OPS 화면 쪽 조립(결정 437 = 가, 설계 메모 docs/내일청소표-OPS화면-437-메모.md).
   판단은 js/clean-make-core.js(= supabase/functions/_shared/clean-make-core.js 같은 글자, 시험 ct-make-test가 비교)만 쓴다.
   조립 순서는 서버 함수 gsheet-sync makeStep과 같다(Ops 판단 E: 서버 파일은 건드리지 않고, 같은 입력에서 결과가 같은지 시험으로 확인).
   입력 = 지금 화면이 읽는 OPS 자료(roomDays · roomSvc · property · clean_room_ref). 손님 이름 · 연락처 · 비번 · 예약번호는 다루지 않는다. */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const MK = () => OPS.CleanMakeCore, CT = () => OPS.SeochoCT;

  // 642: 노쇼로 빈 방 { 객실: { d: 입실일, out } } — DB 규칙 0127 gsheet_make_input.ns와 같은 뜻. 입실일 [노쇼] 기록(뒤에 [입실] 없음)이 있고 그 뒤 전날까지 연박으로 이어진 방만
  function nsFrom(T, days, svc) {
    const add = MK().addDays, by = {}, out = {}, R = d => ((days || {})[d] || {}).rooms || {};
    (svc || []).forEach(x => { if (x && x.id) by[x.id] = x; });
    Object.entries(R(T)).forEach(([id, r]) => { if (!r || !/^(퇴실|퇴실·입실|연박)$/.test(r.stay || "")) return;
      for (let i = 1; i <= 14; i++) { const d = add(T, -i), v = by[d + "__" + id] || {}, z = (R(d)[id] || {}).stay || ""; if (v.ci) return; if (v.ns) { out[id] = { d, out: z === "퇴실·입실" }; return; } if (z !== "연박") return; } });
    return out;
  }
  // DB 규칙 0064 gsheet_make_input과 같은 모양을 화면 자료로 만든다.
  //   days = { 날짜: roomDays 문서 } · svc = [roomSvc 문서](최근 14일, id = 날짜__객실) · prop = property 문서
  function inputFrom(T, days, svc, prop) {
    const add = MK().addDays, dT = (days || {})[T] || {}, rooms = {};
    Object.entries(dT.rooms && typeof dT.rooms === "object" ? dT.rooms : {}).forEach(([id, r]) => {
      if (!r || typeof r !== "object") return;
      const o = {}; ["stay", "clean", "day"].forEach(k => { if (r[k] !== undefined && r[k] !== null) o[k] = r[k]; });
      rooms[id] = o;
    });
    const side = d => { const x = (days || {})[d] || {}; return { cleanSheet: x.cleanSheet || {}, cleanType: x.cleanType || {}, noshow: x.noshow || {} }; };
    const lo = add(T, -14), sv = {};
    (svc || []).forEach(x => { const id = String(x && x.id || ""), k = x && x.done && x.done.kind; if (k && id >= lo && id < T) sv[id] = String(k); });
    const P = prop || {}, pr = {};
    Object.entries(P.rooms && typeof P.rooms === "object" ? P.rooms : {}).forEach(([id, r]) => {
      if (!r || typeof r !== "object") return;
      const o = {}; ["b", "no", "dong", "type", "hid"].forEach(k => { if (r[k] !== undefined && r[k] !== null) o[k] = r[k]; });
      pr[id] = o;
    });
    return { date: T, rooms, y: side(add(T, -1)), y2: side(add(T, -2)), svc: sv, ns: nsFrom(T, days, svc), yns: nsFrom(add(T, -1), days, svc),
      prop: { buildings: (Array.isArray(P.buildings) ? P.buildings : []).map(b => ({ id: b && b.id, name: b && b.name })), rooms: pr } };
  }

  // makeStep(supabase/functions/gsheet-sync/index.ts)의 "refs 읽은 뒤 ~ rowsOf"와 같은 순서 — 바꾸면 서버도 같이(시험이 잡음)
  //   refs = clean_room_ref 줄 [{ room_id, c, u, fixed_memo, full_ok }]
  //   ySheet = 붙여 넣은 어제 청소표의 완료 칸 { 동 id: { 객실 id: 1 } }(붙인 동만, 화면 안에서만 — 서버 makeStep에는 없음)
  function build(inp, refs, extraMemos, ySheet) {
    const M = MK(), date = inp.date, rooms = inp.rooms || {};
    const P = JSON.parse(JSON.stringify(inp.prop || {})), memos = {};
    P.rooms = P.rooms || {};
    (refs || []).forEach(r => { if (P.rooms[r.room_id]) { P.rooms[r.room_id].c = r.c == null ? undefined : r.c; P.rooms[r.room_id].u = r.u == null ? undefined : r.u; } if (r.fixed_memo) memos[r.room_id] = r.fixed_memo; });
    Object.entries(extraMemos || {}).forEach(([id, m]) => { if (P.rooms[id] && m) memos[id] = m; });   // 어제 청소표 붙여 넣기(화면 안에서만) — 서버 makeStep에는 없음
    const y = M.addDays(date, -1), svc = inp.svc || {}, yd = inp.y || {}, y2 = inp.y2 || {};
    const yDone = {};
    Object.entries(svc).forEach(([id, k]) => { if (k && id.startsWith(y + "__")) yDone[id.slice(y.length + 2)] = String(k); });
    const yOk = {};
    (refs || []).forEach(r => { if (r.full_ok && String(r.full_ok).slice(0, 10) >= y) yOk[r.room_id] = 1; });
    const lastFull = {};
    const keep = (id, d) => { if (d && (!lastFull[id] || d > lastFull[id])) lastFull[id] = d; };
    (refs || []).forEach(r => { if (r.full_ok) keep(r.room_id, String(r.full_ok).slice(0, 10)); });
    Object.entries(svc).forEach(([id, k]) => { const i = id.indexOf("__"); if (k === "전체재실" && i > 0) keep(id.slice(i + 2), id.slice(0, i)); });
    const af = M.anchorFull(rooms, date, lastFull, yd.cleanSheet || {}, y2.cleanSheet || {}, M.dailyOf(P.rooms));
    const cf = M.carryFull(af.rooms, yd.cleanSheet || {}, yDone, yOk);
    const yNs = Object.assign({}, M.sheetNs(yd.noshow, y2.cleanSheet), M.noShows(inp.yns, y, svc).hit), ns = M.noShows(inp.ns, date, svc, ySheet);   // 642
    const rr = M.readyRooms(cf.rooms, yd.cleanSheet || {}, yDone, ySheet, yNs);
    const labels = Object.assign({}, y2.cleanType || {}, yd.cleanType || {});
    const rows = M.rowsOf(rr.rooms, P, { memos, labels, ns: ns.hit });
    return { date, rows, carried: cf.carried, carrySrc: cf.src, anchored: af.anchored, cycled: af.changed, ready: rr.ready, unsure: rr.unsure, norec: rr.norec, memos, noshow: Object.keys(ns.hit), nsAsk: ns.ask };
  }

  // 복사 글(머리 줄 없음, 13행부터) — 야간 검수 「청소표 만들기」 CT.tsv와 같은 칸:
  //   본관 B~I(당일 · C · UH · 동 · 호수 · 객실구분 · 청소 · 메모), 신관 B~D(당일 · UH · 호수) + F~H(객실구분 · 청소 · 메모). 신관 E(비번)는 copyTextPw(OPS 비번을 읽을 수 있을 때)
  const lastCol = (rows, b) => ((rows && rows[b]) || []).some(x => x.ns) ? (b === "main" ? "J" : "I") : (b === "main" ? "I" : "H");   // 노쇼가 있으면 완료 칸까지(642)
  function copyText(rows, b, part) {
    const L = (rows && rows[b]) || [], memo = {};
    L.forEach(x => { if (x.memo) memo[x.room] = x.memo; });
    if (+part !== 1 && L.some(x => x.ns)) return L.map(x => CT().tsv([x], b, b === "main" ? 0 : part, memo) + "\t" + (x.ns ? MK().NS_WORD : "")).join("\n");   // 642: 메모 바로 오른쪽(본관 J · 신관 I 완료 칸)까지
    return CT().tsv(L, b, b === "main" ? 0 : part, memo);
  }

  // [web] 2026-12-22 결정 448(Ops 조건): 신관 B~E = B~D(당일 · UH · 호수) + E(그 호수의 OPS 도어락 비번, 없으면 빈칸). pw = { 객실 id: 비번 }.
  //   B~D는 copyText(annex, 1)과 같은 글자(시험이 비교). 비번은 이 복사 글(클립보드)에만 — 저장 · 감사 기록 · 로그에는 넣지 않는다
  function copyTextPw(rows, pw) {
    const L = (rows && rows.annex) || [], P = pw || {}, base = CT().tsv(L, "annex", 1, {}).split("\n");
    return L.map((x, i) => base[i] + "\t" + cellTxt(P[x.id] || "")).join("\n");
  }


  // [web] 2026-12-23 Ops 긴급 ②: 「어제 청소표 붙여 넣기」 — 어제 시트 본관 B~I · 신관 B~H(13행부터)를 복사해 붙이면 호수 기준으로 ★고정 메모 · 신관 비번을 찾는다.
  //   값은 이 화면(메모리) 안에서만 쓴다 — 저장 · 감사 기록 · 로그 · 서버로 보내지 않는다(결정 69 · 448 조건). 칸 위치: 본관 F(호수) · I(메모), 신관 D(호수) · E(비번) · H(메모)
  function parseTsv(text) {
    const t = String(text || "").replace(/\r\n?/g, "\n"), out = []; let row = [], cell = "", q = false;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if (ch === '"' && cell === "") { q = true; continue; }
      if (ch === "\t") { row.push(cell); cell = ""; continue; }
      if (ch === "\n") { row.push(cell); out.push(row); row = []; cell = ""; continue; }
      cell += ch;
    }
    if (cell !== "" || row.length) { row.push(cell); out.push(row); }
    return out;
  }
  const FIXED_MARK = /★\s*고정|고정\s*메모|고정\s*★|\[\s*고정\s*\]|<\s*고정\s*>|\*\s*청소\s*고정/;
  function fixedOf(memo) {   // na/ fixedBlock과 같은 규칙(표시 줄부터 아래 줄 모두) + "*청소고정" 표기
    const L = String(memo || "").split("\n"), i = L.findIndex(l => FIXED_MARK.test(l));
    if (i < 0) return "";
    return [L[i].trim()].concat(L.slice(i + 1).map(l => l.trim()).filter(Boolean)).join("\n");
  }
  //   b = "main" | "annex", prop = property(rooms { id: { b, no } }) → { n, ids, kinds: { id: 청소 칸 }, pw0: [0으로 시작하는 비번 호수], memos: { id: 고정 메모 }, pw: { id: 비번 }(신관), unknown: [호수], dup: [호수], susp: [호수] }
  // [web] 2026-12-23 Ops 긴급 2: 실제 1222 · 1223 청소표 칸(Ops 확인). 붙인 글의 첫 칸 = B열(0번)
  //   본관 B 당일 · C 청소기준 · D UH기준 · E 동 · F 호수 · G 객실구분 · H 청소 · I 메모 · J 완료 · K 담당 · L 확인 · M 연락처 · N 연락수단 · O 발송확인
  //   신관 B 당일 · C UH기준 · D 호수 · E 비번 · F 객실구분 · G 청소 · H 메모 · I 완료 · J 담당 · K 확인 · L 연락처 · M 연락수단 · N 발송확인
  //   12행 머리글에 당일 · 메모 · 완료 · 담당 · 확인 글자는 없다(빈칸) → 이 넷은 "청소 바로 오른쪽부터 연락처 바로 앞까지 네 칸"이라는 간격으로 확인. 글자가 있으면 그 자리여야 함
  const SHEET_COLS = {
    main: { 호수: 4, 객실구분: 5, 청소: 6, 메모: 7, 완료: 8, 담당: 9, 확인: 10, 연락처: 11, 연락수단: 12, 발송확인: 13 },
    annex: { 호수: 2, 비번: 3, 객실구분: 4, 청소: 5, 메모: 6, 완료: 7, 담당: 8, 확인: 9, 연락처: 10, 연락수단: 11, 발송확인: 12 } };
  const colL = i => String.fromCharCode(66 + i);   // 붙인 글 0번 칸 = B
  // 안내에 쓰는 시트 열 글자 { contact, contactEnd, end, done, who, chk } — headerOf가 자리를 모두 확인하므로 확인된 표 = 위 칸 그대로
  function sheetCols(b) { const E = SHEET_COLS[b]; return { contact: colL(E.연락처), contactEnd: colL(E.발송확인), end: colL(E.발송확인), done: colL(E.완료), who: colL(E.담당), chk: colL(E.확인) }; }
  const GAP = ["메모", "완료", "담당", "확인"];
  // 머리글 줄(12행)에서 칸을 확인 → { hdr: 붙인 글 안 머리글 줄 번호 | -1, colErr: 막을 까닭 | "" }
  function headerOf(cells, b) {
    const E = SHEET_COLS[b], norm = v => String(v == null ? "" : v).replace(/\s+/g, "");
    const hr = cells.findIndex(c => c.some(v => norm(v) === "호수"));
    if (hr < 0) return { hdr: -1, colErr: "" };
    const h = {}; cells[hr].forEach((v, i) => { let k = norm(v); if (k === "비고") k = "메모"; if (k === "비밀번호") k = "비번"; if (k && h[k] == null) h[k] = i; });
    const L = k => h[k] == null ? "없음" : colL(h[k]) + "열", bad = ks => ks.filter(k => h[k] !== E[k]), say = ks => ks.map(k => `${k} ${L(k)} → ${colL(E[k])}열이어야 함`).join(" · "), fail = t => ({ hdr: hr, colErr: t });
    if (h.호수 !== E.호수) return fail(`머리글의 호수 칸이 ${L("호수")}입니다(${colL(E.호수)}열이어야 함) — B열부터 복사했는지 확인하세요`);
    const core = bad(b === "main" ? ["객실구분", "청소"] : ["비번", "객실구분", "청소"]);
    if (core.length) return fail(`어제 시트 칸이 예상과 다릅니다(${say(core)})`);
    const ct = ["연락처", "연락수단", "발송확인"];
    if (ct.some(k => h[k] == null)) return fail(`머리글에서 연락처 · 연락수단 · 발송확인 세 칸을 찾지 못했습니다 — ${b === "main" ? "본관 B12~O" : "신관 B12~N"} 끝까지 복사했는지 확인하세요`);
    if (bad(ct).length) return fail(`청소와 연락처 사이가 네 칸(메모 · 완료 · 담당 · 확인)이 아니거나 연락처 칸이 다른 자리입니다(${say(bad(ct))})`);
    const mid = GAP.filter(k => h[k] != null && h[k] !== E[k]);
    if (mid.length) return fail(`어제 시트 칸이 예상과 다릅니다(${say(mid)})`);
    return { hdr: hr, colErr: "" };
  }
  //   머리글(12행)부터 붙이면 칸 위치를 확인하고(colErr), 13행부터 붙이면 hdr = -1(칸 위치 확인 못 함 — 화면 경고). 담당 값은 읽지 않는다. 연락처 · 연락수단은 머리글로 자리를 확인한 때만(ct — 화면 메모리에만, contactRows가 같은 손님이 확실한 방에만 씀). 완료 칸은 머리글로 자리를 확인한 때만 "완료"가 있는지(참/거짓)만 — 준비완료 판단(재검수 A12)
  function readSheet(text, b, prop) {
    const R = (prop && prop.rooms) || {}, byNo = {};
    Object.entries(R).forEach(([id, r]) => { if (r && r.b === b) byNo[String(r.no)] = id; });
    const ix = b === "main" ? { room: 4, kind: 6, memo: 7, done: SHEET_COLS.main.완료 } : { room: 2, pw: 3, kind: 5, memo: 6, done: SHEET_COLS.annex.완료 };
    const cells = parseTsv(text), H = headerOf(cells, b);
    const out = { n: 0, ids: [], kinds: {}, done: {}, ct: {}, memos: {}, pw: {}, pw0: [], unknown: [], dup: [], susp: [], hdr: H.hdr >= 0, colErr: H.colErr, last: 0 }, seen = {};
    if (H.colErr) return out;
    cells.slice(H.hdr + 1).forEach((c, i) => {
      if (c.some(v => String(v == null ? "" : v).trim())) out.last = 13 + i;   // 어제 시트에서 값이 있는 끝 줄(지우는 안내용)
      const m = String(c[ix.room] == null ? "" : c[ix.room]).trim().match(/^(\d{3,4})\s*호?$/);
      if (!m) return;
      const id = byNo[String(+m[1])];
      if (!id) { out.unknown.push(m[1]); return; }
      if (seen[id]) { out.dup.push(m[1]); delete out.ct[id]; return; }   // 같은 호수가 두 번이면 어느 줄 연락처인지 모름
      seen[id] = 1; out.n++; out.ids.push(id);
      const k = String(c[ix.kind] == null ? "" : c[ix.kind]).trim(); if (k) out.kinds[id] = k;
      if (H.hdr >= 0 && /완료/.test(String(c[ix.done] == null ? "" : c[ix.done]))) out.done[id] = 1;
      if (H.hdr >= 0) { const q = k2 => String(c[SHEET_COLS[b][k2]] == null ? "" : c[SHEET_COLS[b][k2]]).trim(), ct = q("연락처"); if (ct && !/^연락처\s*없음$/.test(ct)) out.ct[id] = [ct, q("연락수단")]; }
      const fx = fixedOf(c[ix.memo]);
      if (fx) { out.memos[id] = fx; if ((CT().fixedSusp ? CT().fixedSusp(fx) : []).length) out.susp.push(m[1]); }
      if (ix.pw != null) { const p = String(c[ix.pw] == null ? "" : c[ix.pw]).trim(); if (p) { out.pw[id] = p; if (/^0/.test(p)) out.pw0.push(m[1]); } }
    });
    return out;
  }

  // 붙인 표가 어제 것인지: 붙인 줄의 청소 칸과 OPS 어제 cleanSheet가 같은 비율. 비교할 줄이 없으면 null
  function sheetMatch(rd, ySheet) {
    let n = 0, same = 0;
    Object.entries((rd && rd.kinds) || {}).forEach(([id, k]) => { const y = (ySheet || {})[id]; if (!y) return; n++; if (String(y) === k) same++; });
    return n ? { n, same, rate: same / n } : null;
  }

  // ※확인(결정 439 = 가): OPS 자료로 만들 수 있는 것만. 예약표 코멘트 · 테두리 · 손님 이름으로 보던 것(재예약 · 방 이동 · 성함 다름 · 같은 예약번호 · 월말 분할)은 없음 — 화면에 한 줄로 밝힌다.
  //   ctx = { nowMs, resv: sync_state(resv) 줄 | null, ySheetN: 전날 청소표 연동 방 수, prop } → { checks: [{ k, t, rooms }], info: [{ k, t, rooms }] }
  function checks(res, inp, ctx) {
    const c = [], info = [], M = MK(), P = (inp.prop && inp.prop.rooms) || {}, no = id => (P[id] && P[id].no) || String(id).slice(String(id).indexOf("-") + 1);
    const r = M.resvOf((ctx && ctx.resv) || null), ok = r && r.last_ok_at ? Date.parse(r.last_ok_at) : 0, now = (ctx && ctx.nowMs) || Date.now();
    if (!r) c.push({ k: "resv", t: "예약표 연동 상태를 읽지 못했습니다 — 최신 예약표가 반영됐는지 확인한 뒤 붙여 넣으세요", rooms: [] });
    else if (r.hold_at) c.push({ k: "resv", t: "예약표가 크게 바뀌어 반영을 멈춘 상태입니다 — 「청소 · 재실」에서 [확인하고 반영] 뒤 다시 만드세요", rooms: [] });
    else if ((r.fail_streak || 0) > 0 || !ok || now - ok > M.FRESH_MS) c.push({ k: "resv", t: "예약표 마지막 반영이 30분을 넘었거나 실패 중입니다 — 결과가 최신 예약표와 다를 수 있습니다", rooms: [] });
    else if (M.quietH(r)) c.push({ k: "resv", t: "예약표가 " + M.quietH(r) + "시간째 그대로입니다 — 다른 예약표에 적고 있지 않은지 확인하세요", rooms: [] });
    if (!(ctx && ctx.ySheetN)) c.push({ k: "ysheet", t: "어제 청소표 연동 자료가 없습니다 — 전체재실 넘김 · 준비완료를 판단하지 못한 방이 있을 수 있습니다", rooms: [] });
    const rows = (res.rows.main || []).concat(res.rows.annex || []), fixed = res.memos || {};
    const notStay = rows.filter(x => fixed[x.id] && (x.kind === "객실청소" || x.kind === "준비완료")).map(x => x.room);
    if (notStay.length) c.push({ k: "memo-out", t: "고정 메모가 있는 방인데 내일 연박이 아닙니다(손님이 바뀜) — 메모를 그대로 둘지 확인", rooms: notStay });
    if ((res.unsure || []).length) c.push({ k: "ready", t: "어제 청소를 마쳤는지 OPS 기록이 없어 「준비완료」로 넣은 방 — 어제 청소표(12행 머리글부터)를 붙여 넣으면 완료 칸으로 다시 판단합니다", rooms: res.unsure.map(no) });
    // 어제 청소표에 없던 빈방이 내일 입실(이틀 넘게 빈 방 — Miss가 이어진 방 포함): 표에 넣지 않고 확인만(2026-12-23 Ops 11기, 매니저 확인 전)
    const yk = (inp.y && inp.y.cleanSheet) || {}, idle = ctx && ctx.ySheetN ? Object.keys(inp.rooms || {}).filter(id => { const x = inp.rooms[id] || {}; return x.stay === "입실" && !x.clean && !yk[id] && P[id] && !P[id].hid; }) : [];
    if ((res.nsAsk || []).length) c.push({ k: "ns", t: "노쇼 방인데 앞 손님 정비를 마쳤다는 기록이 없어 「노쇼」를 적지 않은 방 — 정비가 끝났으면 완료 칸에 직접 적으세요", rooms: res.nsAsk.map(no) });
    if (idle.length) c.push({ k: "idle", t: "이틀 넘게 비어 있다가 내일 입실인 방 — 표에 넣지 않았습니다. 청소 줄이 필요하면 시트에 직접 더하세요", rooms: idle.map(no) });
    if ((res.norec || []).length) c.push({ k: "norec", t: "어제 청소를 마쳤다는 OPS 기록이 없어 「객실청소」로 넣은 방 — 이미 마친 방이면 어제 청소표(12행 머리글부터)를 붙여 넣으면 완료 칸으로 다시 판단합니다", rooms: res.norec.map(no) });
    const inRows = new Set(rows.map(x => x.id)), lost = Object.keys(fixed).filter(id => !inRows.has(id) && P[id]).map(no);
    if (lost.length) c.push({ k: "memo-lost", t: "고정 메모가 있는데 내일 청소 줄이 없는 방 — 필요하면 시트에 직접 옮기세요", rooms: lost });
    if (res.cycled.length) info.push({ k: "cycle", t: "전체재실 주기를 마지막 실제 전체재실 날 기준으로 다시 잡음", rooms: res.cycled.map(no) });
    if (res.carried.length) info.push({ k: "carry", t: "어제 전체재실을 마쳤다는 기록이 없어 내일도 전체재실", rooms: res.carried.map(no) });
    return { checks: c, info };
  }
  const tally = rows => { const n = { 객실청소: 0, 재실청소: 0, 전체재실: 0, 준비완료: 0 }; (rows || []).forEach(x => { if (x.kind in n) n[x.kind]++; }); return n; };

  // ---- 연락처 · 연락수단 · 발송확인 · 색(결정 445 · 446 · 447 = 가, 2026-12-22) — 야간 검수(na/) 「청소표 만들기」 contactFor · copyContactHtml · copyKindHtml과 같은 값 · 같은 색 ----
  //   연락처 출처 = OPS 손님 목록(guest_contacts 0071 · 0083, 화면이 부를 때마다 조회 기록 1번). 저장하지 않는다(화면 · 클립보드에만)
  //   고르기(446 = na/와 같게): 퇴실 · 준비완료(새 손님) 줄 = 빈칸 / 한국 휴대폰 → "문자" / 없으면 메신저 아이디 → 종류 / 그것도 없으면 해외 번호 → "문자"(2026-12-26 사실 정정) / 신관은 끝 숫자(카톡2) / 이메일 · "연락처 없음" 넣지 않음
  //   발송확인(447): 어제(만들 날짜 전날) OPS 재실 안내 [보냄] 기록이 있고 그 손님이 어제 전부터 묵던 손님이면 "발송완료"
  const KIND_BG = { "객실청소": "#CFE2F3", "전체재실": "#00FFFF", "재실청소": "#F7CAAC" };   // na/ KIND_BG 그대로(준비완료는 na/에 없음 → 흰색)
  const CONTACT_BG = { "문자": "#999999", "왓츠앱": "#93C47D", "위챗": "#A2C4C9", "카톡": "#FFFF00", "라인": "#00FF00", "아고다": "#EA9999", "트립": "#45818E", "익스피디아": "#FFF2CC", "부킹": "#A4C2F4", "에어비엔비": "#C6E0B4", "이메일": "#F4CCCC" };
  const SENT_BG = "#F7CAAC", ANNEX_SUF = "2";   // 신관 연락수단 끝 숫자(실제 청소표 "카톡2" — 결정 192 무렵 연동 2 확인)
  const contactBg = t => CONTACT_BG[String(t || "").trim().replace(/\d+$/, "")] || "";
  const fmtPhone = p => { const s = String(p || ""); if (/^01\d{9}$/.test(s)) return `${s.slice(0, 3)}-${s.slice(3, 7)}-${s.slice(7)}`; if (/^0\d{9}$/.test(s)) return `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`; return s; };   // settle/db-calc.js fmtPhone과 같음
  // rows = build().rows[b] · inp = inputFrom() · gc = guest_contacts 줄 [{ room, ci, phone1, msgId, msgKind }] · svcY = { 객실 id: 어제 roomSvc 문서 }
  // [web] 2026-12-26 타워 판단(가): 계속 묵는 방은 붙인 어제 표의 연락처 · 연락수단을 그대로(na/ contactFor · 구글 스크립트 makeReal_과 같은 뜻). 저장하지 않음(화면 · 클립보드에만).
  //   다른 손님 번호가 들어가는 것이 빈칸보다 위험 → 확실할 때만: 어제 줄이 재실 · 전체재실이고, OPS가 어제와 내일 모두 같은 입실일로 보며 그 입실일이 어제보다 앞이고, 성함 다름 표시(ask)가 없고,
  //   어제 · 내일이 1일이 아닐 때(달이 바뀌면 예약표 칸이 나뉘어 이 화면에서는 같은 손님인지 모름). 화면에는 손님 이름 단서가 없어 스크립트(sureGuest_)보다 좁게 본다
  //   k = { ps: 붙인 표(readSheet), dT · dY: 내일 · 어제 roomDays.rooms }
  function sameStay(id, T, k) {
    const Y = MK().addDays(T, -1), t = ((k && k.dT) || {})[id] || {}, y = ((k && k.dY) || {})[id] || {};
    if (T.slice(8) === "01" || Y.slice(8) === "01" || t.ask || y.ask || !(+t.day > 1) || !(+y.day > 0)) return false;
    const ci = MK().addDays(T, -t.day); return ci === MK().addDays(Y, -y.day) && ci < Y;
  }
  function contactRows(rows, b, inp, gc, svcY, k) {
    const T = inp.date, Y = MK().addDays(T, -1), map = new Map();
    (gc || []).forEach(g => { if (g && g.room && g.ci) map.set(String(g.room) + "|" + String(g.ci).slice(0, 10), g); });
    return (rows || []).map(x => {
      const blank = { id: "", type: "", sent: "", src: "out" };
      if (!x.kind || x.kind === "객실청소" || x.kind === "준비완료") return blank;
      const day = +(((inp.rooms || {})[x.id] || {}).day || 0);
      if (!(day > 0)) return { id: "", type: "", sent: "", src: "none" };
      const ci = MK().addDays(T, -day), g = map.get(x.id + "|" + ci);
      let id = "", type = "";
      if (g && g.phone1 && (/^01[016789]/.test(g.phone1) || !g.msgId)) { id = fmtPhone(g.phone1); type = "문자"; }   // 한국 휴대폰 → 메신저 → 해외 번호(na/ 실제 순서, 2026-12-26)
      else if (g && g.msgId) { id = String(g.msgId); type = String(g.msgKind || ""); }
      if (type && b === "annex") type += ANNEX_SUF;
      const ps = (k && k.ps) || {}, old = (ps.ct || {})[x.id], keep = !!old && /^(재실청소|전체재실)$/.test((ps.kinds || {})[x.id] || "") && sameStay(x.id, T, k);
      if (keep) { id = old[0]; type = old[1]; }
      const sv = (svcY || {})[x.id], sent = sv && sv.sent && ci < Y ? "발송완료" : "";
      return { id, type, sent, src: keep ? "sheet" : id ? "ops" : "none" };
    });
  }
  const cellTxt = v => { const t = v === undefined || v === null ? "" : String(v); return /[\t\n"]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const escH = v => String(v === undefined || v === null ? "" : v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // na/ copyContactHtml과 같은 글꼴 · 테두리 · 색(본관 Arial 왼쪽 · 신관 Calibri 가운데, 14pt 굵게)
  function contactCopy(cr, b) {
    const main = b === "main", base = `font-family:${main ? "Arial" : "Calibri"},sans-serif;font-size:14pt;font-weight:bold;color:#000000;text-align:${main ? "left" : "center"};vertical-align:middle;border:1px solid #000000;`;
    const td = (v, bg) => `<td style="${base}${bg ? "background-color:" + bg + ";" : ""}">${escH(v)}</td>`;
    return { html: `<meta charset="utf-8"><table style="border-collapse:collapse;"><tbody>${cr.map(c => `<tr>${td(c.id)}${td(c.type, contactBg(c.type))}${td(c.sent, /발송완료/.test(c.sent) ? SENT_BG : "")}</tr>`).join("")}</tbody></table>`,
      text: cr.map(c => [c.id, c.type, c.sent].map(cellTxt).join("\t")).join("\n") };
  }
  // na/ copyKindHtml과 같음(청소 칸 하나, 본관 H · 신관 G)
  function kindCopy(rows) {
    const td = k => `<td style="background-color:${KIND_BG[k] || "#FFFFFF"};font-family:Calibri,Arial,sans-serif;font-size:14pt;font-weight:bold;color:#000000;text-align:center;vertical-align:middle;border:1px solid #000000;">${escH(k || "")}</td>`;
    return { html: `<meta charset="utf-8"><table style="border-collapse:collapse;"><tbody>${(rows || []).map(x => `<tr>${td(x.kind)}</tr>`).join("")}</tbody></table>`, text: (rows || []).map(x => x.kind || "").join("\n") };
  }

  OPS.CtMake = { inputFrom, nsFrom, build, copyText, lastCol, copyTextPw, parseTsv, readSheet, sheetCols, SHEET_COLS, fixedOf, sheetMatch, checks, tally, contactRows, contactCopy, kindCopy, contactBg, KIND_BG, CONTACT_BG, SENT_BG, ANNEX_SUF };
})(typeof window !== "undefined" ? window : globalThis);
