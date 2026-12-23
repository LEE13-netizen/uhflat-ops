/* 구글 예약표 자동 연동(DB 규칙 0045) — 서버 함수 gsheet-resv의 판단 부분(구글 · DB 호출 없음, Node 시험 가능).
   설계: docs/구글연동-예약표-설계.md 10 · 11장. 대표 결정 91 = 나: 메모는 스크립트가 해석하고 결과만 온다(원문 없음).
   1) 계획: 스크립트가 읽을 것(파일 검색식 · 머리 칸 이름 · 날짜 범위 · 받을 필드)
   2) 파일 고르기: 이름 "NN. YYYY … 예약표"(사본 제외), 올해 것 하나
   3) 받은 결과 검사(clean): 정한 칸 · 정한 모양만 남기고 나머지는 버림(긴 글 · 모르는 칸 = 메모가 섞였을 수 있음 → 거절)
   4) 계산(compute): 파일 올리기 importFiles(예약표만 올린 경우)와 같은 함수 — dayFrom · dayDiff(ERR-029) · masterFrom · spansFrom · guestRows
   값(손님 이름 · 예약번호 · 연락처)은 guests에만 있고 로그로 내보내지 않는다. 오류 글은 종류 코드만. */
(function (G) {
  const KST = 9 * 3600e3;
  const kstDate = ms => new Date(ms + KST).toISOString().slice(0, 10);
  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const NAME_RE = /^\d+\.\s*(\d{4})\s.*예약표$/, COPY_RE = /사본|복사본|copy/i;
  const PLAN = {
    head: ["동", "호수", "객실명"],          // 머리 칸은 이 이름의 칸만 받는다(비밀번호 칸 등은 받지 않음)
    win: [-45, 91],                          // 날짜 칸: 오늘 −45일(긴 연박의 시작 칸) ~ +91일(투숙 기간 90일)
    gDays: 7,                                // 예약자 정보: 지금 묵는 손님 + 7일 안에 올 손님(파일 올리기와 같음)
    borders: true,                           // 월 경계 빨간 테두리(userEnteredFormat.borders) 받기
  };
  function fieldsMask(borders) {
    return "sheets(properties(title),merges,basicFilter(filterSpecs,criteria),data(startRow,startColumn,rowMetadata(hiddenByUser),rowData(values(effectiveValue,note" +
      (borders ? ",userEnteredFormat(borders(top(style,color,colorStyle),bottom(style,color,colorStyle)))" : "") + "))))";
  }
  // 테두리만 받는 필드(2026-12-09 시험 실행 32.7MB — 날짜 칸 전체에 테두리를 받으면 측정 11MB의 약 3배). 새 스크립트는 값 · 메모(vmask)와
  //   월 경계 칸(1일 · 말일 열)의 테두리(bmask)를 따로 같이(fetchAll) 받는다. mask(테두리 포함 전체)는 옛 스크립트용으로 그대로 둔다
  const BMASK = "sheets(properties(title),data(startRow,startColumn,rowData(values(userEnteredFormat(borders(top(style,color,colorStyle),bottom(style,color,colorStyle)))))))";
  function plan(nowMs) {
    return { q: "name contains '예약표' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false",
      fields: "files(id,name,modifiedTime)", head: PLAN.head, win: PLAN.win, gDays: PLAN.gDays, borders: PLAN.borders,
      mask: fieldsMask(PLAN.borders), vmask: fieldsMask(false), bmask: PLAN.borders ? BMASK : "", today: kstDate(nowMs) };
  }
  // files = [{id, name, modifiedTime}] → { ok, file, extra } | { ok:false, code, msg }
  // 2026-12-23(Ops 11기 — 해 바뀜): 읽는 날짜(−45 ~ +91일)가 다른 해에 걸치면 그 해 예약표도 extra로 돌려준다(10~12월 = 다음 해, 1 · 2월 = 앞 해).
  //   스크립트가 extra 파일도 읽어 같은 객실의 빠진 날짜 칸만 더한다(올해 파일이 먼저). 올해 파일이 아직 없으면(1 · 2월) 앞 해 파일을 올해 파일 자리에 쓴다.
  //   file.modifiedTime = 쓰는 파일들 중 가장 늦은 수정 시각(어느 파일이 바뀌어도 "바뀜"). 옛 스크립트는 extra를 보지 않아 지금처럼 한 파일만 읽는다.
  function pickFile(files, nowMs) {
    const T = kstDate(nowMs), y = +T.slice(0, 4), mo = +T.slice(5, 7);
    const c = (Array.isArray(files) ? files : []).filter(f => f && f.id && NAME_RE.test(String(f.name || "").trim()) && !COPY_RE.test(f.name));
    const ofYear = yy => c.filter(f => +String(f.name).trim().match(NAME_RE)[1] === yy);
    const slim = f => ({ id: String(f.id).slice(0, 100), name: String(f.name).trim().slice(0, 100), modifiedTime: String(f.modifiedTime || "").slice(0, 40) });
    const newest = L => L.slice().sort((a, b) => String(b.modifiedTime || "").localeCompare(String(a.modifiedTime || "")))[0];
    let mine = ofYear(y), py = y;
    if (!mine.length && mo <= 2 && ofYear(y - 1).length === 1) { mine = ofYear(y - 1); py = y - 1; }   // 새해 파일이 아직 없음 — 앞 해 파일로 계속
    if (!mine.length) return { ok: false, code: "nofile", msg: "올해 예약표를 찾지 못했습니다(이름 \"NN. " + y + " … 예약표\")" };
    if (mine.length > 1) return { ok: false, code: "dup", msg: "올해 예약표로 보이는 파일이 " + mine.length + "개입니다" };
    const extra = [];
    [mo >= 10 ? y + 1 : 0, mo <= 2 ? y - 1 : 0].forEach(yy => { if (!yy || yy === py) return; const f = newest(ofYear(yy)); if (f && f.id !== mine[0].id) extra.push(slim(f)); });
    const file = slim(mine[0]);
    extra.forEach(f => { if (f.modifiedTime > file.modifiedTime) file.modifiedTime = f.modifiedTime; });
    return { ok: true, file, extra };
  }

  // 2026-12-23: 다른 해 파일에서 읽은 stays를 올해 stays에 더한다 — 같은 객실의 빠진 날짜 칸만(올해 파일 칸이 먼저), 없는 객실은 통째로.
  //   rows(탭 이름 → 줄)도 빠진 탭만. 스크립트(Code.gs syncResv)와 시험이 같은 규칙을 쓴다(스크립트는 이 함수를 그대로 복사해 씀).
  function mergeStays(base, add) {
    base = base || {};
    ["main", "annex"].forEach(b => {
      const A = add && add[b]; if (!A || !A.rooms) return;
      const B = base[b] || (base[b] = { rooms: {} });
      if (A.borders && !B.borders) B.borders = A.borders;
      Object.keys(A.rooms).forEach(no => {
        const ra = A.rooms[no], rb = B.rooms[no];
        if (!rb) { B.rooms[no] = ra; return; }
        Object.keys(ra.cells || {}).forEach(d => { if (!(rb.cells = rb.cells || {})[d]) rb.cells[d] = ra.cells[d]; });
        Object.keys(ra.rows || {}).forEach(t => { if ((rb.rows = rb.rows || {})[t] === undefined) rb.rows[t] = ra.rows[t]; });
        if (!rb.label && ra.label) rb.label = ra.label; if (!rb.dong && ra.dong) rb.dong = ra.dong;
      });
    });
    return base;
  }

  // ---- 받은 결과 검사: 아는 칸만 · 길이 제한. 모르는 칸이나 긴 글이 있으면 거절(메모 원문이 섞였을 수 있음) ----
  const DATE = /^\d{4}-\d{2}-\d{2}$/, ID = /^[nqmpb][0-9a-z]{1,10}$/;
  // 카드번호 꼴 · 플랫폼 예약번호 모양 판정은 seocho-ct.js 한 곳(cardLike · resNoKnown)을 쓴다 — 스크립트(guestOf)가 이미 거르지만 서버에서도 한 번 더
  const CTf = () => (G.OPS && G.OPS.SeochoCT) || {};
  const cardLike = v => { const c = CTf(); if (!c.cardLike) throw new Error("seocho-ct.js가 먼저 불러와져야 합니다"); return !!c.cardLike(String(v || "")) && !(c.resNoKnown && c.resNoKnown(v)); };
  class Bad extends Error { constructor(m) { super(m); this.code = "shape"; } }
  // f = 칸 이름(값이 아님) — 어느 칸이 모양 밖인지 오류 글에 남긴다(2026-12-09 시험 DB "칸 값 모양" 원인 찾기). 값 · 길이는 넣지 않는다
  const str = (v, n, re, f) => { if (v === undefined || v === null || v === "") return ""; v = String(v); if (v.length > n || (re && !re.test(v))) throw new Bad("칸 값 모양 " + (f || "?") + (v.length > n ? " 길이" : "형식")); return v; };
  // 예약번호(2026-12-21 대표 결정 388 = 가): 꼴(영문 · 숫자 · 하이픈 5~40자)이 틀리면 결과 전체를 거절하지 않고 그 예약번호만 비운다(카드번호 꼴 비우기와 같은 방식).
  //   값은 저장 · 로그에 남기지 않고 버린 건수만 센다(drop.resNo). 계기: guestOf 표 꼴 메모 갈래(seocho-ct.js)가 꼴을 거르지 않아 한 건 때문에 연동 전체가 멈춤(12/21 01:28 KST~)
  const RESNO = /^[A-Za-z0-9-]{5,40}$/;
  function resNoOk(v, drop) {
    if (v === undefined || v === null || v === "") return "";
    if (typeof v === "string" && RESNO.test(v)) return v;
    if (drop) drop.resNo = (drop.resNo || 0) + 1;
    return "";
  }
  function cleanCell(x, drop) {
    if (!x || typeof x !== "object") throw new Bad("칸");
    const ok = new Set(["s", "e", "ch", "ext", "txt", "z", "a", "cci", "cco", "ids", "rc", "bf", "bl", "g"]);
    Object.keys(x).forEach(k => { if (!ok.has(k)) throw new Bad("모르는 칸 " + k.slice(0, 10)); });
    const o = { s: str(x.s, 10, DATE, "s"), e: str(x.e, 10, DATE, "e"), ch: str(x.ch, 20, null, "ch"), ext: !!x.ext, txt: str(x.txt, 20, null, "txt"), z: !!x.z,
      a: typeof x.a === "number" && isFinite(x.a) ? x.a : null, cci: str(x.cci, 10, DATE, "cci"), cco: str(x.cco, 10, DATE, "cco") };
    if (!o.s || !o.e) throw new Bad("날짜 없음");
    if (x.ids !== undefined) { if (!Array.isArray(x.ids) || x.ids.length > 24) throw new Bad("지문"); o.ids = x.ids.map(v => str(v, 11, ID, "ids")); }
    if (x.rc !== undefined) { if (!Array.isArray(x.rc) || x.rc.length !== 3 || !x.rc.every(n => Number.isInteger(n) && n >= 0 && n < 1e5)) throw new Bad("칸 위치"); o.rc = x.rc.slice(); }
    if (x.bf !== undefined) o.bf = str(x.bf, 1, /^[rR]$/, "bf");
    if (x.bl !== undefined) o.bl = str(x.bl, 1, /^[rR]$/, "bl");
    if (x.g !== undefined) {
      const g = x.g || {}; Object.keys(g).forEach(k => { if (!/^(name|resNo|phones|msg)$/.test(k)) throw new Bad("예약자 정보 칸"); });
      if (!Array.isArray(g.phones || []) || (g.phones || []).length > 2) throw new Bad("연락처");
      o.g = { name: str(g.name, 60, null, "g.name"), resNo: resNoOk(g.resNo, drop), phones: (g.phones || []).map(v => str(v, 16, /^(01[016789]\d{7,8}|\+[1-9]\d{7,14})$/, "g.phones")) };   // 국내 휴대폰 또는 "+국가번호…" 해외 번호(2026-12-12, DB 칸 0028 check 안)
      if (o.g.phones.some(v => v[0] === "+" && cardLike(v.slice(1)))) throw new Bad("연락처");   // 카드번호 꼴은 + 가 붙어도 거절
      if (o.g.resNo && cardLike(o.g.resNo)) o.g.resNo = "";   // 카드번호 꼴(플랫폼 모양 아님) → 버림(결과 전체는 받음)
      // 0062(결정 211): 메신저 아이디 · 종류 — DB 검사(private.guest_msg_ok) · Code.gs(msgOk_)와 같은 규칙. 모양이 틀리면 버림(null, 결과 전체는 받음)
      if (g.msg !== undefined) o.g.msg = msgOk(g.msg) ? { id: g.msg.id, kind: g.msg.kind } : null;
    }
    return o;
  }
  // 메신저 아이디: 영문자로 시작, 영문 · 숫자 · _ . - 3~30자, 숫자 8자리 이상 이어지면(전화 · 카드 꼴) 안 됨 · 종류는 넷 중 하나
  const MSG_KINDS = ["라인", "왓츠앱", "위챗", "카톡"];
  const msgOk = m => !!m && typeof m === "object" && Object.keys(m).every(k => k === "id" || k === "kind") && typeof m.id === "string" && /^[A-Za-z][A-Za-z0-9_.-]{2,29}$/.test(m.id) && !/[0-9]{8}/.test(m.id) && MSG_KINDS.includes(m.kind);
  // drop(선택) = { resNo: 버린 예약번호 수 } — 서버 함수가 응답 · 로그에 숫자로만 남긴다
  function clean(stays, drop) {
    const out = {}; let nRooms = 0, nCells = 0;
    if (!stays || typeof stays !== "object") throw new Bad("예약표 결과 없음");
    Object.keys(stays).forEach(b => { if (b !== "main" && b !== "annex") throw new Bad("동"); });
    ["main", "annex"].forEach(b => {
      const S = stays[b]; if (!S) return;
      if (!S.rooms || typeof S.rooms !== "object") throw new Bad("객실");
      const o = out[b] = { rooms: {} }; if (S.borders === true) o.borders = true;
      Object.keys(S.rooms).forEach(no => {
        if (!/^\d{3,4}$/.test(no) || ++nRooms > 3000) throw new Bad("호수");
        const R = S.rooms[no] || {}, cells = {};
        Object.keys(R.cells || {}).forEach(d => { if (!DATE.test(d) || ++nCells > 200000) throw new Bad("칸 날짜"); cells[d] = cleanCell(R.cells[d], drop); if (cells[d].s !== d) throw new Bad("칸 날짜"); });
        const rows = {}; Object.keys(R.rows || {}).forEach(t => { if (!/^\d{4}\((본관|신관)\)$/.test(t) || !Number.isInteger(R.rows[t])) throw new Bad("줄"); rows[t] = R.rows[t]; });
        o.rooms[no] = { dong: str(R.dong, 10, null, "dong"), label: str(R.label, 120, null, "label"), cells, rows };
      });
    });
    return out;
  }
  function cleanHid(hid) {
    const out = {};
    Object.keys(hid || {}).forEach(t => {
      if (!/^\d{4}\((본관|신관)\)$/.test(t)) throw new Bad("숨긴 행 탭");
      const h = hid[t] || {}; if (!Array.isArray(h.rows) || h.rows.length > 5000 || !h.rows.every(n => Number.isInteger(n) && n > 0)) throw new Bad("숨긴 행");
      out[t] = { rows: h.rows.slice(), filter: !!h.filter };
    });
    return out;
  }

  // ---- 계산: 예약표만 올렸을 때의 importFiles와 같은 순서 ----
  // ctx = { stays, hid, nowMs, prop(객실 정보 문서), days({날짜: roomDays 문서}), busy([오늘 진행 기록이 있는 객실 id]), file, ROOMS, CT }
  function compute(ctx) {
    const R = ctx.ROOMS, T0 = kstDate(ctx.nowMs), T1 = addDays(T0, 1), stays = ctx.stays;
    R.hiddenFrom(ctx.hid, stays);                                  // 숨긴 행(readFile 안에서 하던 것) — masterFrom 전에
    const bm = R.bmapOf(ctx.prop), lm = { main: {}, annex: {} };
    const days = ctx.days || {}, history = {}, breaks = {};
    const srcOf = b => (bm.main === b ? "main" : bm.annex === b ? "annex" : b);
    Object.keys(days).forEach(d => { const doc = days[d] || {};
      Object.entries(doc.cleanSheet || {}).forEach(([id, k]) => { const i = id.indexOf("-"); if (i < 0) return; const sk = srcOf(id.slice(0, i)); ((history[d] = history[d] || {})[sk] = history[d][sk] || {})[id.slice(i + 1)] = k; });   // app.js cleanHistory
      Object.keys(doc).forEach(k => { if (k.slice(0, 4) === "fix:" && doc[k] && doc[k].v === "out") (breaks[k.slice(4)] = breaks[k.slice(4)] || []).push(d); });   // app.js stayBreaks
    });
    const next0 = R.dayFrom(stays, T0, lm, bm, history, breaks);
    const cur0 = (days[T0] || {}).rooms;
    let diff = null, hold = false;
    if (cur0) { diff = R.dayDiff(cur0, next0, ctx.busy || []); hold = !!(diff.big || diff.lost.length); }
    const next1 = R.dayFrom(stays, T1, lm, bm, history, breaks);
    const before = new Set(Object.keys((ctx.prop && ctx.prop.rooms) || {}));
    const m = R.masterFrom(stays, lm, ctx.prop);
    const prop = Object.assign({}, ctx.prop || {}, m, { src: Object.assign({}, (ctx.prop && ctx.prop.src) || {}, { reservation: { file: "구글 연동", at: ctx.nowMs } }), updatedAt: ctx.nowMs });
    delete prop.id;
    const sFrom = addDays(T0, -30), sTo = addDays(T0, 90);
    const stayIndex = { from: sFrom, to: sTo, borders: !!((stays.main && stays.main.borders) || (stays.annex && stays.annex.borders)), rooms: R.spansFrom(stays, bm, sFrom, sTo) };
    const changes = [];
    Object.keys(Object.assign({}, cur0 || {}, next0)).forEach(id => {
      const a = (cur0 || {})[id] || {}, b = next0[id] || {}, f = ["stay", "clean"].filter(k => (a[k] || "") !== (b[k] || ""));
      if (f.length) changes.push({ room: id, fields: f });
    });
    const guests = R.guestRows(stays, bm, T0, addDays(T0, PLAN.gDays));
    const gTo = addDays(T0, PLAN.gDays), seen = { from: T0, to: gTo, keys: R.stayKeys(stays, bm, T0, gTo) };   // 238: 읽은 숙박 전부(사라진 줄 표시용)
    const added = Object.keys(prop.rooms || {}).filter(id => !before.has(id)).length;
    return {
      apply: { days: { [T0]: next0, [T1]: next1 }, stayIndex, property: prop, file: ctx.file, n: changes.length, changes: changes.slice(0, 300), at: ctx.nowMs,
        hold, diff: diff ? { before: diff.before, after: diff.after, lost: diff.lost.length } : null },
      guests, seen, added,
    };
  }
  // DB 규칙 0065(gsheet_resv_input)가 돌려준 days를 compute가 읽는 roomDays 문서 모양으로: { 날짜: { cleanSheet, rooms(오늘만), "fix:<방>": { v } } }
  function daysFromInput(days) {
    const out = {};
    Object.entries(days || {}).forEach(([d, x]) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !x || typeof x !== "object") return;
      const doc = {};
      if (x.cleanSheet && typeof x.cleanSheet === "object") doc.cleanSheet = x.cleanSheet;
      if (x.rooms && typeof x.rooms === "object") doc.rooms = x.rooms;
      Object.entries(x.fix || {}).forEach(([id, v]) => { if (v === "out" || v === "stay") doc["fix:" + id] = { v }; });
      out[d] = doc;
    });
    return out;
  }
  // 시험 환경: 예약자 정보를 가짜 값으로(실제 손님 이름 · 번호를 시험 DB에 넣지 않음)
  function fakeGuests(rows) {
    return (rows || []).map((r, i) => { const n = String(i + 1).padStart(4, "0"), o = { room: r.room, ci: r.ci, out: r.out, phones: r.phones && r.phones.length ? ["0100000" + n] : [] };
      if (r.name) o.name = "손님" + (i + 1); if (r.resNo) o.resNo = "TEST" + n;
      if (Object.prototype.hasOwnProperty.call(r, "msg")) o.msg = r.msg ? { id: "testid" + n, kind: r.msg.kind } : null;   // 0062: 시험 DB엔 가짜 아이디(종류만 그대로)
      return o; });
  }
  const PUSH_FAIL = { gperm: "구글 권한이 없습니다(스크립트 계정이 예약표를 못 봄)", gapi: "구글 응답 오류", head: "예약표 머리 칸(동 · 호수 · 객실명 · 날짜 줄)이 바뀌어 읽지 못했습니다", nofile: "올해 예약표를 찾지 못했습니다", big: "예약표 결과가 너무 큽니다", script: "스크립트 오류" };
  G.OPS = G.OPS || {};
  G.OPS.ResvSyncCore = { plan, pickFile, mergeStays, clean, cleanHid, compute, daysFromInput, fakeGuests, fieldsMask, kstDate, addDays, cardLike, msgOk, MSG_KINDS, PLAN, PUSH_FAIL, Bad };
  if (typeof module !== "undefined") module.exports = G.OPS.ResvSyncCore;
})(typeof window !== "undefined" ? window : globalThis);
