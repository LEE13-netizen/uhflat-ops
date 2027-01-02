/* 구글 청소표 자동 연동(DB 규칙 0041) — 어댑터. 설계: docs/구글연동-0041-설계.md 4 · 5장.
   하는 일:
     1) 받을 범위(A1 표기) 만들기 — 허용한 칸만. 비번 · 연락처 · 연락수단 · 발송확인 · 6~11행은 범위에 없다.
     2) 머리글 줄(12행)이 설정의 기대 모양과 같은지 확인 — 다르면 아무것도 저장하지 않는다.
     3) Sheets API values:batchGet 응답을 원래 좌표 그대로 SheetJS 모양의 통합 문서로 만든다
        → 파일 올리기와 같은 해석 코드(js/seocho-ct.js learnFromCleanSheet)에 그대로 넣는다(파서 한 벌, 원칙 4).
     4) 시험 환경 전용: 담당 이름을 "직원1 · 직원2 …"로 바꾼다(설계 11장 Q5 = 다). 운영에서는 부르지 않는다.
   화면(브라우저) · 시험(Node) · 서버 함수(Deno)에서 같은 파일을 쓴다. 바깥 의존 없음(XLSX는 받아서 씀).
   시트의 실제 값(이름 · 연락처 · 메모)은 이 파일과 저장소에 넣지 않는다. 열 글자와 머리글 글자만 둔다(Ops 확인 2026-12-08). */
(function (G) {
  // 기대하는 시트 모양 — 설정 한 곳(settings 문서 gsheet.clean)에 둘 처음 값. 시트 모양이 바뀌면 설정에서 고친다.
  //   hdr: 머리글 줄 번호(1부터), head: 열 → 머리글 글자(빈 머리글은 ""), take: 받을 열, memo: 메모 열(설계 Q1 = 가일 때만 받음)
  //   head에는 받지 않는 열(비번 · 연락처 등)의 머리글도 넣는다: 빈 머리글 칸(완료 · 담당 · 확인)은 상대 위치로 읽히므로,
  //   열이 하나 끼어 연락처가 담당 자리로 밀려 오는 일을 머리글 전체 모양으로 막는다.
  const LAYOUT = {
    rows: 700,          // 자료를 읽을 마지막 줄(넉넉히, 빈 줄은 버림)
    dateRange: "A1:F5", // 날짜 칸이 있는 곳(머리글 위 0~5열 — 해석 코드가 날짜를 찾는 자리). 6~11행은 받지 않는다
    sheets: {
      "청소표(본관)": {
        hdr: 12, last: "R",
        head: { C: "청소기준", D: "UH기준", E: "동", F: "호수", G: "객실구분", H: "청소", I: "", J: "", K: "", L: "", M: "피난도", N: "안마의자커버", O: "에어컨 리모컨", P: "연락처", Q: "연락수단", R: "발송확인" },
        take: ["C", "D", "E", "F", "G", "H", "J", "K", "L"],
        memo: "I"
      },
      "청소표(신관)": {
        hdr: 12, last: "O",
        head: { C: "UH기준", D: "호수", E: "비번", F: "객실구분", G: "청소", H: "비고", I: "", J: "", K: "", L: "의자", M: "연락처", N: "연락수단", O: "발송확인" },
        take: ["C", "D", "F", "G", "I", "J", "K"],
        memo: "H"
      }
    }
  };
  // 어떤 설정이 와도 절대 받지 않는 머리글(설정 실수 막기)
  const NEVER = /비번|비밀번호|도어락|연락처|연락수단|발송확인|전화|phone|tel/i;

  const colNum = L => { let n = 0; for (const ch of String(L).toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };   // A → 0
  const colLet = n => { let s = ""; n += 1; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
  const q = name => "'" + String(name).replace(/'/g, "''") + "'";

  // 열 목록 → 이어진 덩어리(C,D,E → C:E)
  function runs(cols) {
    const ns = [...new Set(cols.map(colNum))].sort((a, b) => a - b), out = [];
    ns.forEach(n => { const l = out[out.length - 1]; if (l && l[1] === n - 1) l[1] = n; else out.push([n, n]); });
    return out.map(([a, b]) => [colLet(a), colLet(b)]);
  }

  // 받을 열(설정 + 메모 여부). 받지 않는 머리글이 끼어 있으면 오류
  function takeCols(sh, opts) {
    const cols = sh.take.slice().concat(opts && opts.memo && sh.memo ? [sh.memo] : []);
    const bad = cols.filter(c => NEVER.test(sh.head[c] || ""));
    if (bad.length) throw new Error("설정 오류: 받으면 안 되는 칸이 받을 목록에 있습니다(" + bad.join(",") + ")");
    return cols;
  }

  // 1) 머리글 확인용 범위(1번 요청)
  function headerRanges(layout) {
    layout = layout || LAYOUT;
    return Object.entries(layout.sheets).map(([n, sh]) => q(n) + "!A" + sh.hdr + ":" + sh.last + sh.hdr);
  }
  // 1) 본문 범위(머리글이 맞을 때 2번 요청): 날짜 칸 + 머리글 줄 + 받을 열(머리글 다음 줄 ~ rows)
  function dataRanges(layout, opts) {
    layout = layout || LAYOUT;
    const out = [];
    Object.entries(layout.sheets).forEach(([n, sh]) => {
      out.push(q(n) + "!" + layout.dateRange);
      out.push(q(n) + "!A" + sh.hdr + ":" + sh.last + sh.hdr);
      runs(takeCols(sh, opts)).forEach(([a, b]) => out.push(q(n) + "!" + a + (sh.hdr + 1) + ":" + b + layout.rows));
    });
    return out;
  }

  // 범위 글자 → { sheet, r, c }(왼쪽 위 칸, 0부터)
  function parseRange(a1) {
    const m = /^(?:'((?:[^']|'')+)'|([^!]+))!\$?([A-Z]+)\$?(\d+)/.exec(String(a1));
    if (!m) throw new Error("범위를 읽지 못했습니다: " + a1);
    return { sheet: (m[1] !== undefined ? m[1].replace(/''/g, "'") : m[2]), c: colNum(m[3]), r: +m[4] - 1 };
  }

  // 2) 머리글 줄 확인. headRows = { 시트이름: [A칸, B칸, …] }(12행 값). 다르면 { ok:false, why:[…] }
  function checkHeader(layout, headRows) {
    layout = layout || LAYOUT;
    const why = [];
    Object.entries(layout.sheets).forEach(([n, sh]) => {
      const row = headRows[n];
      if (!row) { why.push(n + " 탭을 찾지 못함"); return; }
      // (2026-12-11) 읽는 칸만 엄격히: 받는 열(take · memo) 중 가장 오른쪽 열까지만 머리글을 맞춘다.
      //   그 오른쪽(의자 · 연락처 · 연락수단 · 발송확인 등 받지 않는 칸)은 빠지거나 당겨지거나 새로 생겨도 읽는 범위 밖이라 멈추지 않는다
      //   (실제 1210 · 1211 신관: '의자' 열 삭제로 연락처가 L로 당겨져 하루 넘게 멈췄던 일).
      //   읽는 칸 안쪽에 칸이 끼거나 빠지면(연락처가 담당 자리로 밀려 옴 등) 지금처럼 멈춘다. 메모 열 머리글은 원래 글자 또는 빈칸.
      const maxRead = Math.max(...sh.take.concat(sh.memo ? [sh.memo] : []).map(colNum));
      Object.entries(sh.head).forEach(([L, want]) => {
        if (colNum(L) > maxRead) return;
        const got = String(row[colNum(L)] === undefined || row[colNum(L)] === null ? "" : row[colNum(L)]).replace(/\s+/g, " ").trim();   // 칸 안 줄바꿈 · 겹친 띄어쓰기는 띄어쓰기 1칸으로(2026-12-09 실제 청소표 O12 "에어컨⏎리모컨")
        // 안내 글에는 머리글처럼 보이는 글자만 옮긴다(숫자 4자리 이상 · 20자 넘음 = 값일 수 있어 숨김 — 로그에 칸 값 금지)
        const show = got.length <= 20 && !/\d{4,}/.test(got.replace(/\D(?=\d)/g, "")) && !/\d[\d\- ]{3,}\d/.test(got) ? "\"" + got + "\"" : "(값 숨김)";
        if (L === sh.memo && got === "") return;
        if (got !== String(want).replace(/\s+/g, " ").trim()) why.push(n + " " + L + sh.hdr + ": 기대 \"" + want + "\" · 지금 " + show);
      });
    });
    return { ok: !why.length, why };
  }
  // batchGet 응답에서 머리글 줄만 뽑기
  function headRowsOf(resp) {
    const out = {};
    ((resp && resp.valueRanges) || []).forEach(v => { const p = parseRange(v.range); out[p.sheet] = Array(p.c).fill("").concat(((v.values || [])[0]) || []); });
    return out;
  }

  // 3) batchGet 응답(valueRenderOption=UNFORMATTED_VALUE, dateTimeRenderOption=SERIAL_NUMBER, majorDimension=ROWS)
  //    → SheetJS 통합 문서. 받은 칸만 원래 좌표에 둔다. 받지 않은 칸은 없다(빈칸으로 읽힘).
  //    메모 칸(대표 결정 Q1 = 가): 판정 전에 전화번호 꼴(숫자 8자리 이상 덩어리)을 "(연락처)"로 바꾼다 — 정산 scrub(settle/clean-calc.js)과 같은 규칙.
  //    시간(14:00 · 3시 · 11~13)은 그대로. 청소 칸도 같은 처리(scrub과 같음).
  // 시간 범위 뒤에 호수가 띄어쓰기로 이어진 메모("13-21 1208")는 앞의 시간만 남기고 뒤는 그대로 가린다(2026-12-27)
  const maskPhone = v => String(v).replace(/\+?\d[\d\- ().]{6,}\d/g, m => { if (m.replace(/\D/g, "").length < 8) return m; const t = /^(\d{1,2})\s*-\s*(\d{1,2})(?=\s+[1-9]\d{2,3}(?!\d))/.exec(m); return (t && +t[1] < +t[2] && +t[2] <= 24 ? t[0] + " " : "") + "(연락처)"; });
  // 메모에 "11-15" · "14:00"만 적으면 시트가 날짜 · 시각 값(숫자)으로 바꿔 둔다 → 사람이 보는 대로 시간으로 되돌림. 그대로 두면 요청 시간을 못 읽고, 끝낸 전체재실이 다음 날 또 전체재실이 된다(2026-12-27 본1316 · 신1317).
  //   날짜는 시작 8~12 · 끝 22 이하 · 시작 < 끝일 때만(진짜 날짜를 시간으로 읽지 않게) — 정산 memoMd(settle/clean-calc.js) · csMd_(Settle.gs)와 같은 식(시험이 대조)
  const memoMd = v => { if (v !== Math.floor(v) || v < 4e4 || v > 6e4) return ""; const d = new Date((v - 25569) * 864e5), a = d.getUTCMonth() + 1, b = d.getUTCDate(); return a >= 8 && a < b && b <= 22 ? a + "-" + b : ""; };
  const memoHm = v => { if (!(v > 0 && v < 1)) return ""; const m = Math.round(v * 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
  function toWorkbook(resp, XLSX, layout) {
    layout = layout || LAYOUT;
    const maskCols = {};
    Object.entries(layout.sheets).forEach(([n, sh]) => {
      const kind = Object.keys(sh.head).find(L => sh.head[L] === "청소");
      maskCols[n] = new Set([sh.memo, kind].filter(Boolean).map(colNum));
    });
    // 보일 메모 글(raw, 결정 596): 판정용 v는 예전 규칙 그대로 두고, 청소표에 있는 호수끼리 띄어 쓴 것만 가리지 않은 글을 따로 싣는다
    const nos = new Set(); ((resp && resp.valueRanges) || []).forEach(v => { const p = parseRange(v.range), sh = layout.sheets[p.sheet], L = sh && Object.keys(sh.head).find(x => sh.head[x] === "호수"); if (L) (v.values || []).forEach(row => { const n = String((row || [])[colNum(L) - p.c] ?? "").trim(); if (/^\d{3,4}$/.test(n)) nos.add(n); }); });
    const RM = G.OPS && G.OPS.Rooms;
    const wb = { SheetNames: [], Sheets: {} };
    const ensure = n => { if (!wb.Sheets[n]) { wb.SheetNames.push(n); wb.Sheets[n] = { _er: 0, _ec: 0 }; } return wb.Sheets[n]; };
    ((resp && resp.valueRanges) || []).forEach(v => {
      const p = parseRange(v.range);
      if (!layout.sheets[p.sheet]) return;                    // 허용한 탭만
      const ws = ensure(p.sheet);
      (v.values || []).forEach((row, i) => (row || []).forEach((val, j) => {
        if (val === "" || val === null || val === undefined) return;
        const r = p.r + i, c = p.c + j, sh = layout.sheets[p.sheet];
        if (typeof val === "number" && sh.memo && c === colNum(sh.memo) && r >= sh.hdr) val = memoMd(val) || memoHm(val) || val;
        const cell = typeof val === "number" ? { t: "n", v: val } : typeof val === "boolean" ? { t: "b", v: val } : { t: "s", v: maskCols[p.sheet].has(c) ? maskPhone(val) : String(val) };
        if (cell.t === "s" && sh.memo && c === colNum(sh.memo) && RM && RM.maskTel) { const raw = RM.maskTel(val, nos).trim(); if (raw !== cell.v.trim()) cell.raw = raw; }
        ws[XLSX.utils.encode_cell({ r, c })] = cell;
        if (r > ws._er) ws._er = r; if (c > ws._ec) ws._ec = c;
      }));
    });
    Object.keys(layout.sheets).forEach(n => { if (wb.Sheets[n]) { const ws = wb.Sheets[n]; ws["!ref"] = "A1:" + XLSX.utils.encode_cell({ r: ws._er, c: ws._ec }); delete ws._er; delete ws._ec; } });
    return wb;
  }

  // 저장할 값만 남기기(대표 결정 Q1 = 가: 메모 원문 저장 0). cleanFrom 결과 → roomDays[날짜]에 넣을 칸.
  //   cleanSheet(종류) · assign(담당) · requests(시간대 from/to만). master(객실구분)는 저장하지 않고 비교에만 쓴다(설계 6장).
  function patchOf(cf) {
    const req = {};
    Object.entries((cf && cf.requests) || {}).forEach(([k, r]) => { if (r && /^\d{2}:\d{2}$/.test(r.from) && /^\d{2}:\d{2}$/.test(r.to)) req[k] = { from: r.from, to: r.to }; });
    const mf = {}; Object.keys((cf && cf.memoFlag) || {}).forEach(k => { mf[k] = 1; });   // memoFlag = 0060(결정 194): 메모 칸에 글이 있는 방 = 1, 글은 없음
    return { date: cf.date, cleanSheet: Object.assign({}, cf.kinds), assign: Object.assign({}, cf.assign), requests: req, cleanType: Object.assign({}, cf.types), memoFlag: mf, memoTxt: Object.assign({}, cf.memoTxt), noshow: Object.assign({}, cf.noshow) };   // cleanType = 0051(결정 115) · memoTxt = 0118 가린 메모 글(결정 596)
  }

  // 4) 시험 환경 전용: 담당 이름 → "직원n"(그날 안에서 같은 사람 = 같은 번호, 이름 순서로 번호를 정해 실행마다 같음).
  //    여러 명("A / B")은 사람마다 바꾼다. 운영에서는 부르지 않는다(서버 함수가 환경 값으로 막고, 시험이 확인).
  function fakeAssign(assign) {
    const split = v => String(v).split(/\s*[\/,·&+]\s*|\s{2,}/).map(x => x.trim()).filter(Boolean);
    const names = [...new Set(Object.values(assign || {}).flatMap(split))].sort();
    const no = new Map(names.map((n, i) => [n, "직원" + (i + 1)]));
    const out = {};
    Object.entries(assign || {}).forEach(([k, v]) => { out[k] = split(v).map(n => no.get(n)).join(" / "); });
    return out;
  }

  // 시험 환경 이름 바꾸기를 켤지(설계 11장 Q5 = 다 — 시험 환경에서는 늘 바꿈).
  //   켜짐 = Supabase 주소가 정확히 시험 프로젝트(web/config.js와 같은 공개 주소)일 때. 함수 비밀 OPS_FAKE_NAMES = "0"이면 끌 수 있다(대조용).
  //   운영 주소 · 모르는 주소 · 다른 주소면 어떤 설정이어도 끈다(운영 담당 이름이 번호로 바뀌는 사고 막기). 서버 함수는 이 값으로만 fakeAssign을 부른다.
  //   (2026-12-08 시험 DB 적용 때 바꿈: 처음엔 비밀 "1"도 필요했으나, 함수 비밀은 대시보드에서 사람이 넣어야 해 시험 환경 기본값을 켜짐으로)
  const STAGING_REF = "vgdavojjtfchdlfzngtk", PROD_REF = "vtlzettgvppkjrvipvyj";
  function fakeNamesOn(env) {
    const url = String((env && env.SUPABASE_URL) || "");
    let host = ""; try { host = new URL(url).hostname; } catch (e) { return false; }
    if (host.split(".")[0] === PROD_REF) return false;
    return host === STAGING_REF + ".supabase.co" && String(env.OPS_FAKE_NAMES || "") !== "0";
  }

  const API = { LAYOUT, NEVER, headerRanges, dataRanges, checkHeader, headRowsOf, toWorkbook, parseRange, fakeAssign, fakeNamesOn, patchOf, maskPhone, memoMd, memoHm, colNum, colLet };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  G.OPS = G.OPS || {}; G.OPS.CleanAdapter = API;
})(typeof window !== "undefined" ? window : globalThis);
