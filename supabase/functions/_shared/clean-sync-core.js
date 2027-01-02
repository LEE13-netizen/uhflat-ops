/* 구글 청소표 자동 연동(0041) — 서버 함수의 판단 부분(구글 · DB 호출 없음, Node 시험 가능). 설계: docs/구글연동-0041-설계.md 3-2 · 6 · 6-1장.
   1) 오늘 파일 고르기(파일 이름 "MMDD 청소표", 00~02시 어제 파일, 같은 이름 2개 = 멈춤)
   2) 날짜 확인(파일 이름 날짜 = 시트 날짜 칸, 오늘 · 어제만)
   3) "직전에 읽은 청소표"와 방별로 비교 → 바뀐 방만 저장할 값(set · del) + 담당이 바뀐 방(결정 33 되돌림 후보, 결정 Q2 = 가)
   값(사람 이름 · 메모)은 결과 묶음에만 있고 로그로 내보내지 않는다. 오류 글은 종류 코드 + 칸 위치 · 파일 이름만. */
(function (G) {
  const KST = 9 * 3600e3;
  const kstDate = ms => new Date(ms + KST).toISOString().slice(0, 10);
  const kstHour = ms => new Date(ms + KST).getUTCHours();
  const addDays = (iso, n) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const fileNameOf = iso => iso.slice(5, 7) + iso.slice(8, 10) + " 청소표";
  const EARLY_HOUR = 2;                 // 00~02시: 오늘 파일이 아직 없으면 어제 파일을 계속 읽는다(경고 없음)
  const MAX_AGE_MS = 20 * 864e5;        // 만든 지 20일 넘은 같은 이름(작년 파일 등)은 보지 않는다(2026-12 ~ 637 전까지 3일 — 미리 만들어 둔 표를 못 찾던 것)
  // ---- 이름을 너그럽게(대표 결정 637 = 가) — 구글 스크립트 Code.gs cleanRank_ · cleanPick_과 글자까지 같은 규칙(tools/qa/sheet-pin-test.js가 비교) ----
  //   0 = 「MMDD 청소표」 그대로 · 1 = 띄어쓰기 · 점 · 앞의 연도만 다름 · 2 = 뒤에 짧은 글이 붙음(「(수정)」) · -1 = 그날 청소표가 아님(사본 · 만드는 중 · 시험 · 백업 …)
  const nm = v => String(v == null ? "" : v).normalize("NFC").replace(/\s+/g, " ").trim();
  const NOT_RE = /사본|복사|copy|만드는|시험|연습|실험|test|백업|backup|이전|예전|옛|old|삭제|폐기|샘플|양식|임시/i;
  function cleanRank(name, iso) {
    const n = nm(name); if (n === fileNameOf(iso)) return 0;
    const m = /^(?:(20\d\d)년?[ ._-]*)?(\d\d)[ ._\/-]?(\d\d) ?청소표(.*)$/.exec(n);
    if (!m || (m[1] && m[1] !== iso.slice(0, 4)) || m[2] + m[3] !== iso.slice(5, 7) + iso.slice(8, 10) || NOT_RE.test(n)) return -1;
    return !m[4].trim() ? 1 : m[4].length <= 12 && !/\d/.test(m[4]) ? 2 : -1;
  }
  // 그날 청소표 하나: 이름이 가장 정확한 것끼리만 견준다. 둘이면 [청소표 만들기] 버튼이 만든 파일(made)이 가장 최근에 고친 것일 때만 그것으로, 아니면 정하지 않음
  function cleanPick(files, iso, made) {
    const L = (files || []).map(f => ({ f, k: f ? cleanRank(f.name, iso) : -1 })).filter(x => x.k >= 0), k = Math.min(...L.map(x => x.k)), A = L.filter(x => x.k === k).map(x => x.f);
    if (A.length < 2) return { n: A.length, file: A[0] || null };
    const t = f => Date.parse(f.modifiedTime || 0) || 0, M = made && A.find(f => f.id === made);
    return M && A.every(f => f === M || t(f) < t(M)) ? { n: 1, file: M, twin: A.length } : { n: A.length, file: null };
  }

  // Drive 검색어: 오늘 · 어제 이름, 스프레드시트, 휴지통 아님
  //   637: 이름이 「0102」로 시작하는 것도(드라이브 contains는 낱말의 앞부분만 맞춤). 한 번에 10개까지 받으므로 최근 20일로 좁힌다
  function driveQuery(nowMs) {
    const t = kstDate(nowMs), y = addDays(t, -1), of = d => "name = '" + fileNameOf(d) + "' or name contains '" + fileNameOf(d).slice(0, 4) + "'";
    return "(" + of(t) + " or " + of(y) + ") and createdTime > '" + new Date(nowMs - MAX_AGE_MS).toISOString().slice(0, 19) + "Z' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false";
  }

  // files = Drive files.list 결과 [{ id, name, createdTime, modifiedTime, parents }]
  //   → { ok:true, file, date } | { ok:false, code, msg, early? }
  //   made = { 날짜: 버튼이 만든 파일 번호 }(같은 이름이 둘일 때만 쓴다)
  function pickFile(files, nowMs, made) {
    const t = kstDate(nowMs), y = addDays(t, -1);
    const fresh = (files || []).filter(f => f && f.id && Date.parse(f.createdTime || 0) >= nowMs - MAX_AGE_MS);
    const by = iso => cleanPick(fresh, iso, (made || {})[iso]);
    const today = by(t);
    if (today.n > 1) return { ok: false, code: "dup", date: t, msg: "같은 이름의 청소표가 " + today.n + "개입니다(" + fileNameOf(t) + ") — 쓰지 않는 것의 이름을 바꾸거나 지워 주세요" };
    if (today.file) return { ok: true, file: today.file, date: t, twin: today.twin };
    const yest = by(y);
    if (kstHour(nowMs) < EARLY_HOUR) {
      if (yest.n > 1) return { ok: false, code: "dup", date: y, msg: "같은 이름의 청소표가 " + yest.n + "개입니다(" + fileNameOf(y) + ") — 쓰지 않는 것의 이름을 바꾸거나 지워 주세요" };
      if (yest.file) return { ok: true, file: yest.file, date: y, early: true, twin: yest.twin };
      return { ok: false, code: "nofile", msg: "청소표 파일이 아직 없습니다(" + fileNameOf(t) + ")", early: true };
    }
    return { ok: false, code: "nofile", msg: "오늘 청소표 파일이 없습니다(" + fileNameOf(t) + " — 이름과 폴더를 확인해 주세요)" };
  }

  // 시트 날짜 칸 확인: 해석 결과 learned.date = { main, annex }
  function checkDate(learned, fileDate) {
    const d = (learned && learned.date) || {};
    const got = ["main", "annex"].map(b => d[b]).filter(Boolean);
    if (!got.length) return { ok: false, code: "nodate", msg: "청소표 위 날짜 칸을 찾지 못했습니다" };
    if (got.some(x => x !== fileDate)) return { ok: false, code: "datediff", msg: "파일 이름 날짜(" + fileDate + ")와 시트 날짜 칸(" + [...new Set(got)].join(" · ") + ")이 다릅니다" };
    return { ok: true };
  }

  // 대표 결정 236 = 다(2026-12-14): 날짜 칸이 파일 이름과 다를 때(datediff) 제목만 보지 않고 내용으로 확인한다.
  //   청소표 방별 종류 vs 같은 날 예약표 연동 값(roomDays.rooms[방].clean, gsheet_make_input)을 두 묶음(퇴실 · 입실 = 객실청소 · 준비완료 / 연박 = 재실청소 · 전체재실)으로 비교.
  //   재실 ↔ 전체는 같은 묶음(177 · 180 · 199 넘김은 사람이 바꾸는 부분). 준비완료(198)는 예약표 쪽에서 객실청소로 나오므로 같은 묶음
  //   (12/14 실제 청소표: 준비완료 35실이 모두 예약표 객실청소 — 빼면 84%로 맞는 청소표를 멈춤, 같은 묶음이면 99%).
  //   분모 = 어느 한쪽이라도 "오늘 청소할 방"이라고 한 방(합집합), 분자 = 양쪽에 있고 묶음이 같은 방.
  //   운영 실측(12/10~12/14, 방 번호 · 종류만): 같은 날 청소표 99.1~99.6%(12/14 실제 파일 99%), 어제 복사본 68.5~74.1% → 시작값 85%(며칠 보며 맞춤, 설계 메모 docs/청소표-날짜칸-내용확인-236-메모.md)
  const CONTENT_MIN = 0.85;
  const RESV_FRESH_MS = 2 * 3600e3;     // 예약표 마지막 성공이 이보다 오래면 비교 기준을 믿지 않는다(결정 92와 같은 방향)
  const grpOf = k => (k === "객실청소" || k === "준비완료") ? "o" : (k === "재실청소" || k === "전체재실") ? "s" : "";
  // sheetKinds = { 방 id: 청소 종류 }(rooms.js cleanFrom kinds) · resvRooms = { 방 id: { clean } }(gsheet_make_input rooms)
  function contentMatch(sheetKinds, resvRooms) {
    const a = {}, b = {};
    Object.keys(sheetKinds || {}).forEach(id => { const g = grpOf(String(sheetKinds[id] || "")); if (g) a[id] = g; });
    Object.keys(resvRooms || {}).forEach(id => { const g = grpOf(String(((resvRooms || {})[id] || {}).clean || "")); if (g) b[id] = g; });
    const all = new Set(Object.keys(a).concat(Object.keys(b)));
    let same = 0; all.forEach(id => { if (a[id] && a[id] === b[id]) same++; });
    return { n: all.size, same, sheet: Object.keys(a).length, resv: Object.keys(b).length, rate: all.size ? same / all.size : 0 };
  }
  // dc = checkDate 결과(code datediff) · m = contentMatch 결과(없으면 null) · resvState = sync_state resv 줄 { last_ok_at, hold_at }
  //   → { ok:true, warn:"datewarn", pct, msg } | { ok:false, code, msg }
  function judgeDateDiff(dc, m, resvState, nowMs) {
    const rs = resvState || {}, at = rs.last_ok_at ? Date.parse(rs.last_ok_at) : 0;
    if (rs.hold_at || !at || nowMs - at > RESV_FRESH_MS || !m || !m.resv || !m.sheet)
      return { ok: false, code: "datediff", msg: dc.msg + " — 예약표 반영이 멈춰 내용을 확인하지 못했습니다" };
    const pct = Math.round(m.rate * 100);
    if (m.rate >= CONTENT_MIN) return { ok: true, warn: "datewarn", pct, msg: dc.msg + " — 내용이 오늘 예약과 맞아(" + pct + "%) 반영했습니다. 날짜 칸을 고쳐 주세요" };
    return { ok: false, code: "copied", msg: "청소표 내용이 오늘 예약과 다릅니다(일치 " + pct + "%) — 어제 청소표를 복사한 채인지 확인하세요" };
  }

  // 방 하나의 청소표 값과 그 지문(FNV-1a 32비트 — 바뀌었는지 보는 용도, 보안 용도 아님)
  const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
  const reqKey = r => r ? r.from + "~" + r.to : "";
  function roomVals(patch, id) { return { k: patch.cleanSheet[id] || "", a: patch.assign[id] || "", r: reqKey(patch.requests[id]), t: (patch.cleanType || {})[id] || "", m: (patch.memoFlag || {})[id] ? "1" : "", x: (patch.memoTxt || {})[id] || "", n: (patch.noshow || {})[id] ? "1" : "" }; }
  const hashVals = v => ({ k: v.k ? fnv("k" + v.k) : "", a: v.a ? fnv("a" + v.a) : "", r: v.r ? fnv("r" + v.r) : "", t: v.t ? fnv("t" + v.t) : "", m: v.m ? fnv("m1") : "", x: v.x ? fnv("x" + v.x) : "", ...(v.n ? { n: fnv("n1") } : {}) });   // t = 객실구분(0051) · m = 메모 있음(0060)

  // prev = 직전에 읽은 같은 날짜 청소표의 방별 지문 { id: {k,a,r} } 또는 null(그 날짜 첫 반영)
  // patch = clean-adapter patchOf 결과 { date, cleanSheet, assign, requests }
  // → { set:{cleanSheet,assign,requests}, del:{…:[ids]}, revert:[ids], seen:{id:{k,a,r}}, changes:[{room, fields}], changed:n }
  function diff(prev, patch) {
    const F = [["cleanSheet", "k"], ["assign", "a"], ["requests", "r"], ["cleanType", "t"], ["memoFlag", "m"], ["memoTxt", "x"], ["noshow", "n"]];
    const ct = patch.cleanType || {}, mf = patch.memoFlag || {}, mx = patch.memoTxt || {}, nx = patch.noshow || {};
    const ids = new Set([...Object.keys(patch.cleanSheet), ...Object.keys(patch.assign), ...Object.keys(patch.requests), ...Object.keys(ct), ...Object.keys(mf), ...Object.keys(mx), ...Object.keys(nx), ...Object.keys(prev || {})]);
    const out = { set: { cleanSheet: {}, assign: {}, requests: {}, cleanType: {}, memoFlag: {}, memoTxt: {}, noshow: {} }, del: { cleanSheet: [], assign: [], requests: [], cleanType: [], memoFlag: [], memoTxt: [], noshow: [] }, revert: [], seen: {}, changes: [], changed: 0 };
    [...ids].sort().forEach(id => {
      const v = roomVals(patch, id), h = hashVals(v), p = (prev || {})[id] || { k: "", a: "", r: "", t: "", m: "", x: "" };
      if (v.k || v.a || v.r || v.t || v.m || v.x || v.n) out.seen[id] = h;
      const fields = [];
      F.forEach(([col, s]) => {
        if ((h[s] || "") === (p[s] || "")) return;
        fields.push(col);
        if (h[s]) out.set[col][id] = col === "cleanSheet" ? patch.cleanSheet[id] : col === "assign" ? patch.assign[id] : col === "cleanType" ? ct[id] : col === "memoFlag" || col === "noshow" ? 1 : col === "memoTxt" ? mx[id] : { from: patch.requests[id].from, to: patch.requests[id].to };
        else out.del[col].push(id);
      });
      if (!fields.length) return;
      out.changed++;
      out.changes.push({ room: id, fields });
      // 결정 33 · Q2 = 가: 그 방의 청소표 담당이 "다른 사람으로 바뀌었을 때만" OPS 급한 수정을 지운다.
      //   그 날짜 첫 반영(prev 없음) · 청소표에서 담당 칸을 비움(다시 배정이 아님)은 되돌리지 않는다 → OPS 값 유지, "청소표와 다름"으로 보임
      if (prev && fields.includes("assign") && v.a) out.revert.push(id);
    });
    return out;
  }


  // ---- D2(2026-12-23): 청소표 줄이 비었거나 크게 줄었을 때(지우고 다시 붙여 넣는 중간 · 실수) 저장하지 않는다 ----
  //   줄 수 = 청소 종류가 있는 방 수(동별). 담당 칸만 비운 것은 줄이 그대로라 걸리지 않는다(정상 — 어제 담당을 지운 새 청소표).
  //   비교 기준 = 직전에 읽은 줄 수, 그 날짜 첫 읽기면 예약표 쪽 방 수(roomDays.rooms).
  //   운영 실측(12/9~12/23, 방 수만): 청소표는 날마다 모든 방을 담아 신관 137 · 본관 95로 고정, 가장 적은 날이 신관 122(89%) → 80% 미만 + 10실 이상 감소면 멈춤.
  //   풀림: 시트가 채워지면 다음 확인 때 바로 / 같은 줄 수가 HOLD_MS 동안 이어지면 사람이 줄인 것으로 보고 반영 / 한 동이 0줄이면 저절로 반영하지 않는다.
  const ROWS_MIN = 0.8, ROWS_DROP = 10, HOLD_MS = 3600e3;
  const BLD = [["main", "본관"], ["annex", "신관"]];
  const kstMD = ms => new Date(ms + KST).toISOString().slice(5, 16).replace("-", "/").replace("T", " ");   // "12/24 09:05"
  // prev = gsheet_seen_get 결과 · kinds = cleanFrom kinds · resvRooms = gsheet_make_input rooms · bm = 동 id · last = sync_state 줄(last_code · last_msg — 언제부터 멈췄는지를 여기서 읽음)
  //   → { ok:true, accepted? } | { ok:false, code:"shrunk", msg } — msg는 숫자 · 시각만, 화면이 140자까지 보임
  function rowGuard(o) {
    const cnt = (m, b, has) => Object.keys(m || {}).filter(id => id.startsWith(o.bm[b] + "-") && has(m[id])).length;
    const low = [];
    BLD.forEach(([b, name]) => {
      const now = cnt(o.kinds, b, v => !!v), p = cnt(o.prev, b, v => !!(v && v.k)), rv = cnt(o.resvRooms, b, v => !!(v && v.clean));
      // 직전 값이 온전했으면 예약표 쪽과 큰 값을 기준으로(조금씩 나눠 지워도 잡음). 이미 줄인 것으로 받아들인 뒤면 직전 값만
      const byResv = !p || (p >= rv * ROWS_MIN && rv > p), base = byResv ? rv : p;
      const bad = base ? now < base * ROWS_MIN && base - now >= ROWS_DROP && (!p || now < p) : !now;
      if (bad) low.push({ now, text: name + (byResv && base ? " 예약표 " : " ") + base + "→" + now + "실" });
    });
    if (!low.length) return { ok: true };
    const sig = o.date.slice(5).replace("-", "/") + " " + low.map(x => x.text).join(" · ");
    let since = kstMD(o.nowMs);
    const m = o.last && o.last.last_code === "shrunk" ? /\((.+) · (\d\d)\/(\d\d) (\d\d:\d\d)부터\)/.exec(String(o.last.last_msg || "")) : null;
    if (m && m[1] === sig) {
      const y = +kstDate(o.nowMs).slice(0, 4), at = yy => Date.parse(yy + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":00+09:00");
      const t = at(y) > o.nowMs ? at(y - 1) : at(y);   // 글에는 해가 없다(12/31 → 1/1)
      since = kstMD(t);
      if (low.every(x => x.now) && o.nowMs - t >= HOLD_MS) return { ok: true, accepted: true };
    }
    return { ok: false, code: "shrunk", msg: "청소표가 비었거나 줄었습니다 — 시트를 확인하세요(" + sig + " · " + since + "부터). " + (low.every(x => x.now) ? "줄인 것이 맞으면 1시간 뒤 저절로 반영됩니다" : "반영하지 않고 앞의 값을 그대로 둡니다") };
  }

  // ---- 보내기 방식(2026-12-09 방식 변경, 설계 14장): 스크립트가 보낸 값을 서버가 다시 검사 ----
  // 파일이 정해 둔 폴더 아래인가. chain = 파일의 상위 폴더 사슬 [월 폴더, 연도 폴더, 맨 위, …](ID만). 4단계까지 본다(637: 달 폴더 안에 폴더를 하나 더 만든 경우. 스크립트가 보내는 사슬이 4개)
  function rootOk(file, chain, root) {
    if (!root) return false;
    if ((file && file.parents || []).includes(root)) return true;
    return (chain || []).slice(0, 4).includes(root);
  }
  // A1 범위 → { sheet, r1, c1, r2, c2 }(1부터). 끝이 없으면(C13:L) 행 끝 = 무한
  const colN = L => [...L].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
  function boundsOf(a1) {
    const m = /^('(?:[^']|'')+'|[^!]+)!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d*))?$/.exec(String(a1));
    if (!m) return null;
    return { sheet: m[1], c1: colN(m[2]), r1: +m[3], c2: m[4] ? colN(m[4]) : colN(m[2]), r2: m[5] ? +m[5] : (m[4] ? Infinity : +m[3]) };
  }
  // 서버가 요청한 범위(req)와 스크립트가 보낸 값(got = valueRanges)을 맞춘다.
  //   범위 글자는 서버 것으로 바꾸고(스크립트가 다른 칸 이름을 붙여 보내도 허용 칸 자리에만 놓임), 값은 요청한 줄 · 칸 수까지만 자른다.
  //   → 비번 · 연락처 칸 값이 와도 저장 · 해석에 들어가지 않는다. 개수가 다르면 거절.
  function fitRanges(req, got) {
    if (!Array.isArray(got) || got.length !== req.length) return null;
    const out = [];
    for (let i = 0; i < req.length; i++) {
      const b = boundsOf(req[i]); if (!b) return null;
      const rows = Array.isArray(got[i] && got[i].values) ? got[i].values : [];
      const h = b.r2 - b.r1 + 1, w = b.c2 - b.c1 + 1;
      out.push({ range: req[i], values: rows.slice(0, h).map(r => (Array.isArray(r) ? r : []).slice(0, w).map(v => (typeof v === "number" || typeof v === "boolean") ? v : String(v == null ? "" : v).slice(0, 2000))) });
    }
    return out;
  }
  // 스크립트가 알린 실패 종류(고정 목록) → 화면에 보일 글. 스크립트가 보낸 글은 쓰지 않는다(값이 섞일 수 있음)
  const PUSH_FAIL = {
    gperm: "스크립트 계정이 청소표를 볼 수 없습니다 — 그 계정의 폴더 권한 · 스크립트 권한 확인",
    gquota: "구글 사용 한도 초과",
    google: "구글 응답 오류",
    script: "청소표 스크립트 오류 — 스크립트 실행 기록 확인",
  };

  // 서버 함수가 DB 함수(gsheet_apply_clean)에 넘길 묶음
  function applyPayload(d, meta) {
    ["set", "del"].forEach(k => { const x = d[k].noshow; if (x && !(Array.isArray(x) ? x.length : Object.keys(x).length)) { d = Object.assign({}, d, { [k]: Object.assign({}, d[k]) }); delete d[k].noshow; } });   // 642: 비었으면 보내지 않음(0127 전 DB도 받게)
    return { date: meta.date, set: d.set, del: d.del, revert: d.revert, seen: d.seen, changes: d.changes,
             file: { id: meta.fileId, name: meta.fileName, modified: meta.modified }, ms: meta.ms || 0, why: meta.why || "" };
  }

  // 「전체재실 마침」 날짜(clean_room_ref.full_ok)를 올려도 되는 때인가 — 그날 09:00(한국)부터.
  //   새 청소표는 어제 표를 복사해 만들기 때문에, 자정~아침에 읽으면 어제 완료 표시가 오늘 완료로 남는다(한 번 남으면 늦은 날짜만 남기는 규칙이라 되돌아가지 않음).
  //   운영 기록 12/14~12/23: 09시 전 완료 27건(12/16 00:01 · 12/21 00:16) 중 24건이 거짓, 그 밖의 날 첫 완료는 모두 10:11 이후(2026-12-23, Ops 11기 지시)
  const DONE_FROM_HOUR = 9;
  const doneOk = (nowMs, date) => nowMs >= Date.parse(date + "T00:00:00+09:00") + DONE_FROM_HOUR * 3600e3;

  // ---- 매일 밤 OPS 완료 → 그날 청소표 완료 칸(대표 결정 506 = 가, docs/청소표-장부채움-506-설계메모.md) ----
  // 스위치 = 함수 비밀 CLEAN_LEDGER: 없음 · 다른 값 = off(아무것도 안 함) / dry = 쓰지 않고 "썼다면"만 셈 / on = 빈칸에 씀
  const ledgerMode = v => v === "on" || v === "dry" ? v : "off";
  // 오늘(밤 실행) · 어제(아침 실행)만
  const ledgerDateOk = (date, nowMs) => date === kstDate(nowMs) || date === addDays(kstDate(nowMs), -1);
  // 그날 OPS 완료 → 동별 { 호수: 청소 종류 }. 이름 · 시각 · 메모는 넘기지 않는다(gsheet_make_input에도 없음). 끝에 완료 종류가 없는 기록(준비완료 등)은 이미 빠져 있음
  function ledgerDone(inp, date) {
    const P = (inp && inp.prop) || {}, bm = {}, out = { main: {}, annex: {} };
    (P.buildings || []).forEach(x => { if (x.name === "본관") bm[x.id] = "main"; if (x.name === "신관") bm[x.id] = "annex"; });
    Object.entries((inp && inp.svc) || {}).forEach(([id, k]) => {
      if (!k || !id.startsWith(date + "__")) return;
      const r = (P.rooms || {})[id.slice(date.length + 2)], b = r && bm[r.b];
      if (b && /^\d{3,4}$/.test(String(r.no))) out[b][String(+r.no)] = String(k);
    });
    return out;
  }
  // 쓸 파일: 이름이 「MMDD 청소표」이고 정해 둔 폴더 안에 있는 것이 정확히 하나(지난해 같은 이름은 뺌)
  function ledgerFile(files, chains, root, date) {
    const t = Date.parse(date + "T00:00:00+09:00"), hit = (files || []).filter(f => String(f.name || "").trim() === fileNameOf(date) && Math.abs(Date.parse(f.createdTime || "") - t) < 7 * 864e5 && rootOk(f, ((chains || {})[f.id] || []).map(String), root));
    return hit.length === 1 ? { ok: true, id: hit[0].id } : { ok: false, code: hit.length ? "dup" : "nofile" };
  }
  // 스크립트가 알린 결과 → 서버 기록 한 줄. 숫자와 호수만(다른 글자는 버림)
  const LEDGER_CODES = ["ok", "cols", "date", "many", "moved", "google", "script", "nofile", "dup"];
  const LEDGER_LISTS = ["wrote", "cleared", "text", "kind", "norow", "twice", "sheetonly", "missed"];
  function ledgerNote(b) {
    const o = { ledger: /^\d{4}-\d{2}-\d{2}$/.test(String(b.date || "")) ? b.date : "", mode: ledgerMode(b.mode), when: b.when === "am" ? "am" : "pm", code: LEDGER_CODES.includes(b.code) ? b.code : "script" };
    ["rows", "ops", "both", "blank", "stay"].forEach(k => { const v = Math.round(+b[k]); o[k] = v >= 0 && v < 2000 ? v : 0; });
    LEDGER_LISTS.forEach(k => { const a = (Array.isArray(b[k]) ? b[k] : []).map(String).filter(x => /^[mn]\d{3,4}$/.test(x)); if (a.length) { o[k] = a.length; o[k + "_"] = a.slice(0, 60).join(","); } });
    return o;
  }
  const API = { ledgerMode, ledgerDateOk, ledgerDone, ledgerFile, ledgerNote, kstDate, kstHour, DONE_FROM_HOUR, doneOk, addDays, fileNameOf, nm, cleanRank, cleanPick, MAX_AGE_MS, driveQuery, pickFile, checkDate, contentMatch, judgeDateDiff, CONTENT_MIN, rowGuard, ROWS_MIN, ROWS_DROP, HOLD_MS, diff, applyPayload, fnv, EARLY_HOUR, rootOk, boundsOf, fitRanges, PUSH_FAIL };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  G.OPS = G.OPS || {}; G.OPS.CleanSyncCore = API;
})(typeof window !== "undefined" ? window : globalThis);
