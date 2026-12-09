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
  const MAX_AGE_MS = 3 * 864e5;         // 만든 지 3일 넘은 같은 이름(작년 파일 등)은 보지 않는다

  // Drive 검색어: 오늘 · 어제 이름, 스프레드시트, 휴지통 아님
  function driveQuery(nowMs) {
    const t = kstDate(nowMs), y = addDays(t, -1);
    return "(name = '" + fileNameOf(t) + "' or name = '" + fileNameOf(y) + "') and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false";
  }

  // files = Drive files.list 결과 [{ id, name, createdTime, modifiedTime, parents }]
  //   → { ok:true, file, date } | { ok:false, code, msg, early? }
  function pickFile(files, nowMs) {
    const t = kstDate(nowMs), y = addDays(t, -1);
    const fresh = (files || []).filter(f => f && f.id && Date.parse(f.createdTime || 0) >= nowMs - MAX_AGE_MS);
    const by = iso => fresh.filter(f => String(f.name || "").trim() === fileNameOf(iso));
    const today = by(t);
    if (today.length > 1) return { ok: false, code: "dup", msg: "같은 이름의 청소표가 " + today.length + "개입니다(" + fileNameOf(t) + ")" };
    if (today.length === 1) return { ok: true, file: today[0], date: t };
    const yest = by(y);
    if (kstHour(nowMs) < EARLY_HOUR) {
      if (yest.length > 1) return { ok: false, code: "dup", msg: "같은 이름의 청소표가 " + yest.length + "개입니다(" + fileNameOf(y) + ")" };
      if (yest.length === 1) return { ok: true, file: yest[0], date: y, early: true };
      return { ok: false, code: "nofile", msg: "청소표 파일이 아직 없습니다(" + fileNameOf(t) + ")", early: true };
    }
    return { ok: false, code: "nofile", msg: "오늘 청소표 파일이 없습니다(" + fileNameOf(t) + ")" };
  }

  // 시트 날짜 칸 확인: 해석 결과 learned.date = { main, annex }
  function checkDate(learned, fileDate) {
    const d = (learned && learned.date) || {};
    const got = ["main", "annex"].map(b => d[b]).filter(Boolean);
    if (!got.length) return { ok: false, code: "nodate", msg: "청소표 위 날짜 칸을 찾지 못했습니다" };
    if (got.some(x => x !== fileDate)) return { ok: false, code: "datediff", msg: "파일 이름 날짜(" + fileDate + ")와 시트 날짜 칸(" + [...new Set(got)].join(" · ") + ")이 다릅니다" };
    return { ok: true };
  }

  // 방 하나의 청소표 값과 그 지문(FNV-1a 32비트 — 바뀌었는지 보는 용도, 보안 용도 아님)
  const fnv = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
  const reqKey = r => r ? r.from + "~" + r.to : "";
  function roomVals(patch, id) { return { k: patch.cleanSheet[id] || "", a: patch.assign[id] || "", r: reqKey(patch.requests[id]), t: (patch.cleanType || {})[id] || "" }; }
  const hashVals = v => ({ k: v.k ? fnv("k" + v.k) : "", a: v.a ? fnv("a" + v.a) : "", r: v.r ? fnv("r" + v.r) : "", t: v.t ? fnv("t" + v.t) : "" });   // t = 객실구분(0051)

  // prev = 직전에 읽은 같은 날짜 청소표의 방별 지문 { id: {k,a,r} } 또는 null(그 날짜 첫 반영)
  // patch = clean-adapter patchOf 결과 { date, cleanSheet, assign, requests }
  // → { set:{cleanSheet,assign,requests}, del:{…:[ids]}, revert:[ids], seen:{id:{k,a,r}}, changes:[{room, fields}], changed:n }
  function diff(prev, patch) {
    const F = [["cleanSheet", "k"], ["assign", "a"], ["requests", "r"], ["cleanType", "t"]];
    const ct = patch.cleanType || {};
    const ids = new Set([...Object.keys(patch.cleanSheet), ...Object.keys(patch.assign), ...Object.keys(patch.requests), ...Object.keys(ct), ...Object.keys(prev || {})]);
    const out = { set: { cleanSheet: {}, assign: {}, requests: {}, cleanType: {} }, del: { cleanSheet: [], assign: [], requests: [], cleanType: [] }, revert: [], seen: {}, changes: [], changed: 0 };
    [...ids].sort().forEach(id => {
      const v = roomVals(patch, id), h = hashVals(v), p = (prev || {})[id] || { k: "", a: "", r: "", t: "" };
      if (v.k || v.a || v.r || v.t) out.seen[id] = h;
      const fields = [];
      F.forEach(([col, s]) => {
        if (h[s] === (p[s] || "")) return;
        fields.push(col);
        if (h[s]) out.set[col][id] = col === "cleanSheet" ? patch.cleanSheet[id] : col === "assign" ? patch.assign[id] : col === "cleanType" ? ct[id] : { from: patch.requests[id].from, to: patch.requests[id].to };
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


  // ---- 보내기 방식(2026-12-09 방식 변경, 설계 14장): 스크립트가 보낸 값을 서버가 다시 검사 ----
  // 파일이 정해 둔 폴더 아래인가. chain = 파일의 상위 폴더 사슬 [월 폴더, 연도 폴더, 맨 위, …](ID만). 3단계까지 본다(맨 위 폴더를 설정 값으로 써도 됨)
  function rootOk(file, chain, root) {
    if (!root) return false;
    if ((file && file.parents || []).includes(root)) return true;
    return (chain || []).slice(0, 3).includes(root);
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
      out.push({ range: req[i], values: rows.slice(0, h).map(r => (Array.isArray(r) ? r : []).slice(0, w).map(v => (typeof v === "number" || typeof v === "boolean") ? v : String(v == null ? "" : v).slice(0, 500))) });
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
    return { date: meta.date, set: d.set, del: d.del, revert: d.revert, seen: d.seen, changes: d.changes,
             file: { id: meta.fileId, name: meta.fileName, modified: meta.modified }, ms: meta.ms || 0, why: meta.why || "" };
  }

  const API = { kstDate, kstHour, addDays, fileNameOf, driveQuery, pickFile, checkDate, diff, applyPayload, fnv, EARLY_HOUR, rootOk, boundsOf, fitRanges, PUSH_FAIL };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  G.OPS = G.OPS || {}; G.OPS.CleanSyncCore = API;
})(typeof window !== "undefined" ? window : globalThis);
