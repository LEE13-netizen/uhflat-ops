/* UHC OPS — 정산 연동(결정 270 · 272~276, 설계 docs/정산-예약표연동-270-설계.md) — 구글 안에서 정산 엔진의 "예약표 읽기"를 그대로 돌리는 부분
 * 이 파일이 기준이다(저장소 tools/gsheet-push/Settle.gs). 회사 계정 스크립트 프로젝트에 "Settle" 파일로 붙여 넣는다(Code.gs · Invoice.gs와 같은 프로젝트).
 * 손으로 쓴 부분: 시트 API 응답 → 엔진이 읽는 xlsx 칸 객체(stWb_) · 엔진이 쓰는 XLSX 자리(stXlsx_).
 * 자동 부분: 정산 엔진(js/settle/recon.js) 전체를 글자 그대로 복사 — tools/deploy/gsheet-settle-build.js가 채우고 --check로 대조한다. 손으로 고치지 않는다.
 * 결정 91: 예약표 메모(note)는 여기서만 읽고 OPS로 원문을 보내지 않는다(보내는 쪽에서 값 · 뒤섞은 값만 남김).
 * 같은 결과 확인: tools/qa/gsheet-settle-test.js — 같은 가짜 예약표를 파일로 읽은 결과 = 이 경로로 읽은 결과(엔진 입력 8가지 전부). */

// 시트 API 색(0~1 실수) → 'RRGGBB'
function stHex_(c) { if (!c) return ''; var h = function (x) { var s = Math.round((x || 0) * 255).toString(16); return s.length < 2 ? '0' + s : s; }; return (h(c.red) + h(c.green) + h(c.blue)).toUpperCase(); }
// 시트 API 응답(spreadsheets.get · fields = sheets(properties(title),merges,data(startRow,startColumn,rowData(values(effectiveValue,userEnteredValue.formulaValue,note,userEnteredFormat(backgroundColor,numberFormat))))))
// → 파일 올리기(SheetJS, cellStyles · cellNF)와 같은 칸 객체: t · v · c(메모) · f(수식, '=' 뺌) · s(채우기 색) · z(숫자 서식) · !ref · !merges
// 같은 탭을 여러 범위로 받아도 한 시트로 모은다. 흰색 채우기는 색 없음으로 본다(파일 내보내기와 같음).
function stTab_(v) { var t = String(v === null || v === undefined ? '' : v).normalize('NFC').replace(/（/g, '(').replace(/）/g, ')').replace(/\s+/g, ''); return /^\d{4}\((본관|신관)\)$/.test(t) ? t : ''; }   // Code.gs tabKey_와 같은 규칙(파일마다 따로 시험하므로 사본)
function stWb_(api) {
  var wb = { SheetNames: [], Sheets: {} };
  (api.sheets || []).forEach(function (sh) {
    var t = String((sh.properties || {}).title || '').trim(); if (!t) return; t = stTab_(t) || t;   // 637: 「2026 (본관)」 → 엔진이 아는 꼴
    var ws = wb.Sheets[t], mr = 0, mc = 0;
    if (!ws) { ws = { '!merges': [] }; wb.SheetNames.push(t); wb.Sheets[t] = ws; } else { var g = stRange_(ws['!ref']); mr = g.e.r; mc = g.e.c; }
    (sh.data || []).forEach(function (d) {
      var r0 = d.startRow || 0, c0 = d.startColumn || 0;
      (d.rowData || []).forEach(function (rw, i) {
        (rw.values || []).forEach(function (v, j) {
          var r = r0 + i, c = c0 + j, ev = v.effectiveValue, uf = v.userEnteredFormat || {}, x = null;
          if (ev) { if (typeof ev.numberValue === 'number') x = { t: 'n', v: ev.numberValue }; else if (ev.stringValue !== undefined) x = { t: 's', v: ev.stringValue }; else if (ev.boolValue !== undefined) x = { t: 'b', v: ev.boolValue }; else if (ev.errorValue) x = { t: 'e', v: 0 }; }
          if (v.note) { x = x || { t: 'z' }; x.c = [{ t: v.note }]; }
          var fv = v.userEnteredValue && v.userEnteredValue.formulaValue; if (fv) { x = x || { t: 'z' }; x.f = String(fv).replace(/^=/, ''); }
          var bg = stHex_(uf.backgroundColor); if (bg && bg !== 'FFFFFF') { x = x || { t: 'z' }; x.s = { patternType: 'solid', fgColor: { rgb: 'FF' + bg } }; }
          var nf = uf.numberFormat && uf.numberFormat.pattern; if (x && nf) x.z = nf;
          if (!x) return;
          ws[stCell_(r, c)] = x; if (r > mr) mr = r; if (c > mc) mc = c;
        });
      });
    });
    ws['!ref'] = 'A1:' + stCell_(mr, mc);
    (sh.merges || []).forEach(function (m) { ws['!merges'].push({ s: { r: m.startRowIndex, c: m.startColumnIndex }, e: { r: m.endRowIndex - 1, c: m.endColumnIndex - 1 } }); });
  });
  return wb;
}
// 예약표에서 숨긴 객실 줄의 방 번호(결정 497 = 나, 매출에서 뺄 줄). 규칙은 월 매출(js/sales.js · js/rooms.js hiddenFrom)과 같음: 걸러 보기가 켜져 있거나 객실 줄의 20%를 넘으면 믿지 않음(rooms 비움).
//   → { rooms: ['1018', '3512'](밤 줄과 같은 표기 — 신관은 앞 3), n: 숨긴 객실 줄 수, skip: '' | 'filter' | 'unread' | 'many' }
function stHidden_(api, b) {
  var nm = b === 'annex' ? '신관' : '본관', re = new RegExp('^\\d{4}\\(' + nm + '\\)$'), out = { rooms: [], n: 0, skip: '' };
  var sh = (api.sheets || []).filter(function (x) { return re.test(stTab_((x.properties || {}).title)) && (x.data || []).length; }).sort(function (p, q) { return String(p.properties.title).trim() < String(q.properties.title).trim() ? 1 : -1; })[0];
  if (!sh) return out;
  var hid = {}, val = {}, meta = false, dr = -1, best = 0, col = -1, cnt = {};
  sh.data.forEach(function (d) {
    var r0 = d.startRow || 0, c0 = d.startColumn || 0;
    if (d.rowMetadata) { meta = true; d.rowMetadata.forEach(function (m, i) { if (m && m.hiddenByUser) hid[r0 + i] = 1; }); }
    (d.rowData || []).forEach(function (rw, i) {
      var r = r0 + i, days = 0; (rw.values || []).forEach(function (v, j) {
        var ev = v.effectiveValue; if (!ev) return; var x = typeof ev.numberValue === 'number' ? ev.numberValue : ev.stringValue; if (x === undefined) return;
        if (r < 12 && typeof x === 'number' && x > 4e4 && x < 6e4) days++;
        if (c0 + j <= 10) { val[r + '|' + (c0 + j)] = String(x).trim(); if (r < 12 && String(x).replace(/\s+/g, '') === '호수') col = c0 + j; }
      });
      if (days > best) { best = days; dr = r; }
    });
  });
  if (dr < 0) return out;
  if (col < 0) { Object.keys(val).forEach(function (k) { var p = k.split('|'); if (+p[0] > dr && /^\d{3,4}$/.test(val[k])) cnt[p[1]] = (cnt[p[1]] || 0) + 1; }); Object.keys(cnt).forEach(function (c) { if (col < 0 || cnt[c] > cnt[col]) col = +c; }); }
  var all = 0, rooms = {}; Object.keys(val).forEach(function (k) { var p = k.split('|'); var no = /^(\d{3,4})\s*호?$/.exec(val[k]); if (+p[1] !== col || +p[0] <= dr || !no) return; all++; if (hid[p[0]]) { out.n++; rooms[(b === 'annex' ? '3' : '') + (+no[1])] = 1; } });
  var bf = sh.basicFilter || {};
  if (!meta) out.skip = 'unread'; else if (out.n && ((bf.filterSpecs || []).length || Object.keys(bf.criteria || {}).length)) out.skip = 'filter'; else if (out.n > all * 0.2) out.skip = 'many';
  if (!out.skip) out.rooms = Object.keys(rooms).sort();
  return out;
}
function stCol_(c) { var s = ''; c = c + 1; while (c > 0) { var m = (c - 1) % 26; s = String.fromCharCode(65 + m) + s; c = Math.floor((c - 1) / 26); } return s; }
function stCell_(r, c) { return stCol_(c) + (r + 1); }
function stDecCol_(s) { var n = 0; s = String(s).toUpperCase(); for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n - 1; }
function stDecCell_(a) { var m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(String(a)); return m ? { r: +m[2] - 1, c: stDecCol_(m[1]) } : { r: -1, c: -1 }; }
function stRange_(ref) { var p = String(ref || 'A1').split(':'); return { s: stDecCell_(p[0]), e: stDecCell_(p[1] || p[0]) }; }
// 엔진이 쓰는 XLSX 자리: read(무엇을 주든) = 미리 만든 wb(이름만 · 요청한 시트만도 같게). 엔진이 쓰는 utils 6개만.
function stXlsx_(wb) {
  return {
    read: function (b, o) { o = o || {}; if (o.bookSheets) return { SheetNames: wb.SheetNames.slice() };
      if (o.sheets) { var w = { SheetNames: [], Sheets: {} }; wb.SheetNames.forEach(function (n) { if (o.sheets.indexOf(n) >= 0) { w.SheetNames.push(n); w.Sheets[n] = wb.Sheets[n]; } }); return w; }
      return wb; },
    utils: { encode_cell: function (o) { return stCell_(o.r, o.c); }, decode_cell: stDecCell_, encode_col: stCol_, decode_col: stDecCol_, decode_range: stRange_,
      encode_range: function (s, e) { if (e === undefined) { e = s.e; s = s.s; } return stCell_(s.r, s.c) + ':' + stCell_(e.r, e.c); } },
    CFB: { read: function () { throw new Error('암호 파일은 이 경로에 없음'); } }
  };
}
// 정산 엔진 한 벌을 만든다(부를 때마다 새로 — 엔진 전역 값이 지난 실행과 섞이지 않게). 쓰는 법: var E = ST_(wb); E.loadSheet(null, '예약표'); E.state()
function ST_(wb) {
  var XLSX = stXlsx_(wb), window = {};
// ==== 정산 엔진 사본 시작 — 자동 생성(tools/deploy/gsheet-settle-build.js), 손으로 고치지 않는다. 원본 js/settle/recon.js
/* 예약표 · 플랫폼 파일 읽기 · 월 매출 정산 계산(나이트 오딧 일일 정산대조 · 월 매출 정산) — 정산 엔진 분리(②, docs/정산엔진-재설계.md 3장). 이 파일은 tools/settle-extract.js가 만든다.
   원본: na/index.html 2181~17584줄, 4649~5627줄, 3169~3442줄, 4364~4406줄(2026-12-06 판). 화면(DOM)·기기 저장을 쓰지 않는 순수 계산이다.
   엑셀 읽기는 전역 XLSX(SheetJS 0.18.5, na/·OPS와 같은 판)를 쓴다. 쓰는 곳: OPS.Settle.recon
   na/ 최상위 선언 중 아래 뿌리 이름이 쓰는 것을 모두 옮김(54개 뿌리). 화면 값 하나를 읽는다: window.__seochoDual(본관·신관 두 시트를 함께 올렸는지, roomDisp 표시용).
   원본이 전역에서 읽던 입력은 setInputs로, 월 매출 결과는 runMonth의 돌려준 값으로 주고받는다(계산 코드는 그대로) */
(function (G) {
/* ==== na/index.html에서 그대로 옮김(고치지 말 것 — tools/settle-extract.js --check가 대조) ==== */
function isDateLike(v) {
return v && Object.prototype.toString.call(v) === "[object Date]" && !isNaN(v.getTime());
}

const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30);

function excelSerialToDate(v) {
if (typeof v === "number" && isFinite(v)) return new Date(EXCEL_EPOCH_UTC + Math.floor(v) * 864e5);
if (isDateLike(v)) return new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()));
if (typeof v === "string") {
const m = v.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
if (m) return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
const mk = v.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
if (mk) return new Date(Date.UTC(Number(mk[1]), Number(mk[2]) - 1, Number(mk[3])));
const me = v.match(/^(\d{1,2})[\s-]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s-]+(\d{4})/i);
if (me) return new Date(Date.UTC(Number(me[3]), "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(me[2].toLowerCase()) / 3, Number(me[1])));
return null;
}
return null;
}

function fmtDate(d) {
if (!isDateLike(d)) return "";
const y = d.getUTCFullYear(), m = String(d.getUTCMonth() + 1).padStart(2, "0"), day = String(d.getUTCDate()).padStart(2, "0");
return `${y}-${m}-${day}`;
}

function looksLikeDateCell(cell) {
if (!cell) return false;
if (cell.t === "d" || isDateLike(cell.v)) return true;
if (cell.t === "n" && typeof cell.v === "number" && cell.v > 2e4 && cell.v < 8e4) {
const fmt = cell.z || "";
if (/[ymd]/i.test(String(fmt))) return true;
}
return false;
}

function normKey(s) {
if (s === null || s === undefined) return "";
return String(s).replace(/[^0-9a-zA-Z]/g, "").toUpperCase();
}

function roomDisp(x) {
if (x === null || x === undefined || x === "") return x;
const n = parseInt(String(x).replace(/[^0-9]/g, ""), 10);
if (isNaN(n)) return x;
if (n >= 3000) return "신관 " + +String(n).slice(1);
return window.__seochoDual ? "본관 " + n : x;
}

function roomBld(x) {
const n = parseInt(String(x == null ? "" : x).replace(/[^0-9]/g, ""), 10);
if (isNaN(n)) return "";
return n >= 3000 ? "annex" : window.__seochoDual ? "main" : "";
}

function normRoom(s) {
if (s === null || s === undefined) return "";
const n = parseInt(String(s).replace(/[^0-9]/g, ""), 10);
return isNaN(n) ? "" : String(n);
}

function parseAmount(v) {
if (v === null || v === undefined || v === "") return null;
if (typeof v === "number") return v;
const cleaned = String(v).replace(/[^0-9.\-]/g, "");
if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
const n = Number(cleaned);
return isNaN(n) ? null : n;
}

const CHANNEL_KEYWORDS = [ "여기어때", "네이버", "야놀자", "스테이션", "아고다", "익스피디아", "트립닷컴", "부킹닷컴", "트립토파즈", "디다트래블", "다다트래블", "웹베즈", "쿠팡", "B2B", "VIP", "현장결제", "링크페이", "트래블로카", "에어비앤비" ];

const CHANNEL_SHORTHAND = {
"부킹": "부킹닷컴",
"씨트립": "트립닷컴",
"트립": "트립닷컴",
"익스": "익스피디아",
"고다": "아고다",
"디다트레블": "디다트래블",
"다트래블": "디다트래블",
"디다": "디다트래블",
"웹베드": "웹베즈"
};

function extractChannelFromComment(text) {
if (!text) return null;
const firstLine = text.split("\n")[0];
for (const kw of CHANNEL_KEYWORDS) {
if (firstLine.includes(kw)) return kw;
}
for (const kw of CHANNEL_KEYWORDS) {
if (text.includes(kw)) return kw;
}
for (const kw of Object.keys(CHANNEL_SHORTHAND)) {
if (firstLine.includes(kw)) return CHANNEL_SHORTHAND[kw];
}
for (const kw of Object.keys(CHANNEL_SHORTHAND)) {
if (text.includes(kw)) return CHANNEL_SHORTHAND[kw];
}
return null;
}

function pctRoundEps(row) {
if (!row) return 0;
if (row.feeDerived !== "pct") return Number(row.rawAmount) % 1 ? 1 : 0;
const base = Math.abs(Number(row.rawAmount) || Number(row.amount) || 0);
return Math.max(2, Math.ceil(base * 2e-4));
}

function resNoOrderKey(ch, no) {
const s = String(no || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const okDate = (yy, mm, dd, hh, mi) => {
const M = +mm, D = +dd, h = hh == null ? 0 : +hh, m = mi == null ? 0 : +mi;
return M >= 1 && M <= 12 && D >= 1 && D <= 31 && h <= 23 && m <= 59 ? `20${yy}-${mm}-${dd}` : null;
};
let m, d;
if (ch === "야놀자" && (m = /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\d{6}$/.exec(s)) && (d = okDate(m[1], m[2], m[3], m[4], m[5]))) return {
k: s.slice(0, 10),
d: d,
label: `${+m[2]}/${+m[3]} ${m[4]}:${m[5]}`
};
if (ch === "여기어때" && (m = /^(\d\d)(\d\d)(\d\d)(\d\d)\d{2}/.exec(s)) && (d = okDate(m[1], m[2], m[3], m[4]))) return {
k: s.slice(0, 8),
d: d,
label: `${+m[2]}/${+m[3]} ${m[4]}시`
};
if (ch === "트립토파즈" && (m = /^\d(\d\d)(\d\d)(\d\d)[A-Z]\d{4,}$/.exec(s)) && (d = okDate(m[1], m[2], m[3]))) return {
k: s.slice(1, 7),
d: d,
label: `${+m[2]}/${+m[3]}`
};
if (ch === "FLAT 자체예약" && /^\d{3,6}$/.test(s)) return {
k: s.padStart(8, "0"),
n: +s,
label: `№${+s}`
};
return null;
}

function platExportEdge(list) {
const edge = {}, cnt = {};
list.forEach(({ch: ch, no: no}) => {
const o = ch ? resNoOrderKey(ch, no) : null;
if (!o) return;
cnt[ch] = (cnt[ch] || 0) + 1;
if (!edge[ch] || o.k > edge[ch].k) edge[ch] = o;
});
Object.keys(edge).forEach(ch => {
if (cnt[ch] < 10) delete edge[ch];
});
return edge;
}

function isAfterExport(edge, ch, no) {
const e = edge && edge[ch];
if (!e) return null;
const o = resNoOrderKey(ch, no);
if (!o || !(o.k > e.k)) return null;
if (o.n != null) return o.n - e.n <= 1e3 ? e : null;
return o.d && e.d && Date.parse(o.d) - Date.parse(e.d) <= 45 * 864e5 ? e : null;
}

function extractReservationNo(text) {
if (!text) return null;
text = String(text).replace(/\(\s*\d{5,12}\s*\)/g, " ");
const deb = String(text).match(/\b(DEB\d{12,})\b/i);
if (deb) return deb[1].toUpperCase();
const ttp = String(text).match(/(\d{7}[A-Z]\d{6})/i);
if (ttp) return ttp[1].toUpperCase();
const lines = text.split("\n");
for (let i = 0; i < lines.length; i++) {
if (/예약\s*번호/.test(lines[i])) {
const sameLine = lines[i].match(/[0-9]{4,}(?:[0-9A-Z]{0,8}YE\d)?/);
if (sameLine) return sameLine[0];
for (let j = i + 1; j < Math.min(i + 3, lines.length); j++) {
if (lines[j].trim() === "") continue;
const nextLine = lines[j].match(/[0-9]{4,}(?:[0-9A-Z]{0,8}YE\d)?/);
if (nextLine) return nextLine[0];
break;
}
}
}
const isStation = extractChannelFromComment(text) === "스테이션";
for (let i = 1; i < lines.length; i++) {
const trimmed = lines[i].trim();
if (trimmed === "") continue;
if (/^[0-9]{4,8}$/.test(trimmed)) return trimmed;
if (!isStation) break;
}
if (isStation) return null;
const candidates = (text.match(/\b(?!010|011|02\d)[0-9]{8,20}[A-Z0-9]{0,8}\b/g) || []).filter(c => !(/^[3-6]\d{14,15}$/.test(c) && luhnOk(c)));
if (candidates && candidates.length) return candidates[0];
return null;
}

function isNonOtaCase(text) {
if (!text) return false;
return /워크인|직원명|직책명|부서명|현장\s*카드결제|사장님|소유주/.test(text);
}

function nightsBetween(checkinStr, checkoutStr) {
const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(checkinStr || "");
const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(checkoutStr || "");
if (!m1) return [];
if (!m2) return [ checkinStr ];
const start = Date.UTC(+m1[1], +m1[2] - 1, +m1[3]);
const end = Date.UTC(+m2[1], +m2[2] - 1, +m2[3]);
if (end <= start) return [ checkinStr ];
const out = [];
for (let t = start; t < end; t += 864e5) out.push(fmtDate(new Date(t)));
return out;
}

function extractGuestName(text) {
if (!text) return null;
const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
const labels = [ "예약자명", "예약자", "투숙객 이름", "고객" ];
for (let i = 0; i < lines.length; i++) {
for (const lbl of labels) {
if (lines[i].startsWith(lbl)) {
const rest = lines[i].replace(lbl, "").replace(/^[\s:\t|]+/, "").trim();
if (rest) return rest;
if (lines[i + 1]) return lines[i + 1].trim();
}
}
}
const m = text.match(/고객[:\s]*([A-Za-z][A-Za-z\s]{2,30})/);
if (m) return m[1].trim();
return null;
}

let sheetRows = [];

let occupancyRows = [];

let sheetCells = [];

let miscFeeRows = [];

let sheetCacheSchemaStale = false;

let sheetNights = [];

let sheetDates = [];

let sheetSpans = null;

let sheetBook = null;

let sheetBooks = null;

const BOOK_STATUS_STD = [ "객실보수", "준비중", "신규인수", "인수완료", "오픈예정", "하자발생", "배정불가", "vip", "vvip", "본사", "소유주", "무료숙박권", "단기투숙", "uhc", "마케팅" ];

function buildSheetBook(ws, dateCols, roomRows, miscStartR, miscEndR, dateRow) {
const g = (r, c) => ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
const range = XLSX.utils.decode_range(ws["!ref"]);
const dorm = new Set;
roomRows.forEach(rr => {
for (let c = 0; c <= 3; c++) {
const x = g(rr.r, c);
if (x && typeof x.v === "string" && /기숙사|판매\s*불가|창고/.test(x.v)) dorm.add(rr.r);
}
});
const opRows = roomRows.filter(rr => !dorm.has(rr.r));
const R = opRows.length;
const roomEnd = miscStartR !== null ? miscStartR - 1 : Math.max(...roomRows.map(r => r.r));
const stdSet = new Set(BOOK_STATUS_STD);
const days = {};
let soldRow = -1;
for (let r = roomEnd + 1; r <= Math.min(range.e.r, roomEnd + 150) && soldRow < 0; r++) {
for (let c = 0; c <= 8; c++) {
const x = g(r, c);
if (x && typeof x.v === "string" && /판매\s*완료\s*수량/.test(x.v)) {
soldRow = r;
break;
}
}
}
dateCols.forEach(dc => {
const d = fmtDate(dc.date);
let nm = 0, st = 0, room = 0, misc = 0;
opRows.forEach(rr => {
const x = g(rr.r, dc.c);
if (x && typeof x.v === "string") {
const v = x.v.toLowerCase();
if (v === "none" || v === "miss") nm++; else if (stdSet.has(v)) st++;
}
});
for (let r = dateRow + 1; r <= roomEnd; r++) {
const x = g(r, dc.c);
if (x && typeof x.v === "number" && !looksLikeDateCell(x)) room += x.v;
}
if (miscStartR !== null && miscEndR !== null) {
for (let r = miscStartR; r < miscEndR; r++) {
const x = g(r, dc.c);
if (x && typeof x.v === "number") misc += x.v;
}
}
const sc = soldRow >= 0 ? g(soldRow, dc.c) : null;
let base = null, vac = null;
for (let r = roomEnd + 1; r <= Math.min(range.e.r, roomEnd + 90) && base === null; r++) {
const x = g(r, dc.c);
if (!x || !x.f) continue;
const om = String(x.f).replace(/\s+/g, "").match(/^\((\d+)-sum\(\$?[A-Z]+\$?(\d+):\$?[A-Z]+\$?(\d+)\)\)\/(\d+)$/i);
if (!om || om[1] !== om[4]) continue;
let v = 0, ok = true;
for (let k = +om[2] - 1; k <= +om[3] - 1; k++) {
const y = g(k, dc.c);
const cm = y && y.f ? String(y.f).replace(/\s+/g, "").match(/^countif\(\$?[A-Z]+\$?(\d+)(?::\$?[A-Z]+\$?(\d+))?,"([^"]+)"\)$/i) : null;
if (!cm) {
if (y && y.f) ok = false;
continue;
}
const crit = cm[3].toLowerCase();
for (let q = +cm[1] - 1; q <= +(cm[2] || cm[1]) - 1; q++) {
const z = g(q, dc.c);
if (z && typeof z.v === "string" && z.v.trim().toLowerCase() === crit) v++;
}
}
if (ok) {
base = +om[1];
vac = v;
}
}
days[d] = {
nm: nm,
st: st,
room: room,
misc: misc,
sold: sc && typeof sc.v === "number" ? sc.v : null,
base: base,
vac: vac
};
});
const colOfDate = new Map(dateCols.map(dc => [ dc.c, fmtDate(dc.date) ]));
const months = {}, issues = [];
const seenRange = new Map;
for (let c = range.s.c; c <= range.e.c; c++) {
let revR = -1, availR = -1, soldR = -1, m1 = null;
for (let r = (miscEndR || roomEnd) + 1; r <= Math.min(range.e.r, (miscEndR || roomEnd) + 120); r++) {
const x = g(r, c);
if (!x || !x.f) continue;
const f = String(x.f);
const sm = f.match(/^\s*sum\(\s*\$?([A-Z]+)\$?(\d+)\s*:\s*\$?([A-Z]+)\$?(\d+)\s*\)\s*$/i);
if (sm && revR < 0 && sm[1].toUpperCase() !== sm[3].toUpperCase()) {
revR = r;
m1 = sm;
continue;
}
if (/counta\(/i.test(f)) {
if (/"none"/i.test(f)) {
if (soldR < 0) soldR = r;
} else if (availR < 0) availR = r;
}
}
if (revR < 0 || availR < 0 || soldR < 0) continue;
const a = XLSX.utils.decode_col(m1[1].toUpperCase()), b = XLSX.utils.decode_col(m1[3].toUpperCase());
const ds = [];
for (let k = a; k <= b; k++) {
if (colOfDate.has(k)) ds.push(colOfDate.get(k));
}
const mk = ds.length ? ds[0].slice(0, 7) : null;
const rev = g(revR, c), av = g(availR, c), so = g(soldR, c);
const at = XLSX.utils.encode_col(c);
const rangeTxt = m1[1] + ":" + m1[3];
if (!mk) {
issues.push({
kind: "block",
at: at,
msg: `${at}열 월 집계 블록의 매출 범위(${rangeTxt})가 날짜 열을 가리키지 않습니다.`
});
continue;
}
const full = dateCols.filter(dc => fmtDate(dc.date).slice(0, 7) === mk).length;
if (seenRange.has(rangeTxt)) {
issues.push({
kind: "block",
at: at,
month: mk,
msg: `${at}열 월 집계 블록이 ${seenRange.get(rangeTxt)}열과 같은 범위(${rangeTxt}, ${mk})를 다시 계산합니다 — 복사된 수식이 다음 달로 안 바뀐 것으로 보입니다.`
});
continue;
}
seenRange.set(rangeTxt, at);
if (ds.some(d => d.slice(0, 7) !== mk) || ds.length !== full) issues.push({
kind: "block",
at: at,
month: mk,
msg: `${at}열(${mk}) 매출 범위 ${rangeTxt}가 그 달 날짜 ${full}일과 정확히 맞지 않습니다.`
});
let target = null;
for (let r = revR - 3; r <= revR + 6; r++) {
const x = g(r, c);
if (!x || !x.f) continue;
const mm = String(x.f).match(/^\s*\$?([A-Z]+)\$?(\d+)\s*\/\s*\$?([A-Z]+)\$?(\d+)\s*$/i);
if (mm && +mm[2] === revR + 1 && mm[1].toUpperCase() === at && +mm[4] - 1 < revR) {
const t = g(+mm[4] - 1, XLSX.utils.decode_col(mm[3].toUpperCase()));
if (t && typeof t.v === "number" && t.v > 0) target = t.v;
}
}
const listOf = f => {
const mm = String(f || "").match(/\{([^}]*)\}/);
return mm ? mm[1].split(",").map(s => s.replace(/"/g, "").trim().toLowerCase()).filter(Boolean) : [];
};
const list = listOf(av.f);
const missing = BOOK_STATUS_STD.filter(s => !list.includes(s));
if (missing.length) issues.push({
kind: "list",
at: at,
month: mk,
msg: `${mk} 블록(${at}열)의 가용객실 수식에 상태 ${missing.length}개(${missing.slice(0, 6).join("·")}${missing.length > 6 ? " 등" : ""})가 빠져 있어, 다른 달과 달리 그 객실들이 가용객실에서 빠지지 않습니다.`
});
months[mk] = {
rev: typeof rev.v === "number" ? rev.v : null,
avail: typeof av.v === "number" ? av.v : null,
sold: typeof so.v === "number" ? so.v : null,
target: target,
col: at,
range: rangeTxt
};
}
const dayGap = {};
Object.keys(days).forEach(d => {
const x = days[d];
if (x.sold === null) return;
const rc = R - x.nm;
if (rc !== x.sold) {
const mk = d.slice(0, 7);
(dayGap[mk] = dayGap[mk] || []).push({
d: d,
sheet: x.sold,
recalc: rc
});
}
});
Object.keys(dayGap).sort().forEach(mk => {
const a = dayGap[mk];
const tot = a.reduce((s, x) => s + (x.recalc - x.sheet), 0);
issues.push({
kind: "daily",
month: mk,
msg: `${mk} 일별 "판매완료 수량" ${a.length}일이 객실수 − (none·Miss)로 다시 센 값과 다릅니다 — 시트가 한 달 합계로 ${Math.abs(tot)}실 ${tot > 0 ? "적게" : "많게"} 셉니다(미판매를 세는 행 범위나 none/miss 기준이 날마다 다르게 복사된 것으로 보입니다). 예: ${a[0].d} 시트 ${a[0].sheet}실 / 재계산 ${a[0].recalc}실.`
});
});
return {
R: R,
days: days,
months: months,
issues: issues
};
}

function mergeBooks(a, b) {
if (!a || !b) return a || b || null;
const days = {};
new Set(Object.keys(a.days).concat(Object.keys(b.days))).forEach(d => {
const x = a.days[d], y = b.days[d];
if (!x || !y) {
days[d] = Object.assign({}, x || y, {
only: x ? "main" : "annex"
});
return;
}
days[d] = {
nm: x.nm + y.nm,
st: x.st + y.st,
room: x.room + y.room,
misc: x.misc + y.misc,
sold: x.sold !== null && y.sold !== null ? x.sold + y.sold : null,
base: x.base !== null && x.base !== undefined && y.base !== null && y.base !== undefined ? x.base + y.base : null,
vac: x.vac !== null && x.vac !== undefined && y.vac !== null && y.vac !== undefined ? x.vac + y.vac : null
};
});
const months = {};
Object.keys(a.months || {}).forEach(mk => {
const p = a.months[mk], q = (b.months || {})[mk];
if (!p || !q || p.sold === null || q.sold === null || p.avail === null || q.avail === null) return;
months[mk] = {
rev: p.rev !== null && q.rev !== null ? p.rev + q.rev : null,
avail: p.avail + q.avail,
sold: p.sold + q.sold,
target: (p.target || 0) + (q.target || 0) || null,
col: "본관 " + p.col + " + 신관 " + q.col,
range: p.range
};
});
return {
R: a.R + b.R,
days: days,
months: months,
issues: (a.issues || []).map(i => Object.assign({}, i, {
msg: "본관 — " + i.msg
})).concat((b.issues || []).map(i => Object.assign({}, i, {
msg: "신관 — " + i.msg
}))),
dual: true
};
}

function bookIssuesFor(mk) {
return sheetBook ? sheetBook.issues.filter(i => !mk || i.month === mk) : [];
}

const LEDGER_OOO_RE = /고장|객실\s*보수|보수\s*중|하자|배정\s*불가|수리|공사|점검|사용\s*불가|\bOOO\b|out\s*of\s*order/i;

const LEDGER_COMP_TEXT_RE = /^(소유주|본사|마케팅|무료\s*숙박권|VVIP|VIP|직원|하우스\s*유즈|house\s*use)/i;

const LEDGER_COMP_CMT_RE = /소유주|본사|마케팅|무료\s*숙박|직원\s*숙박|하우스\s*유즈|house\s*use/i;

const LEDGER_CH_COMP = "무상(소유주·본사 등)";

function buildSheetSpans(ws, dateCols, roomRows) {
const out = [];
if (!dateCols.length || !roomRows.length) return out;
const dateOf = new Map(dateCols.map(d => [ d.c, fmtDate(d.date) ]));
const roomOf = new Map(roomRows.map(r => [ r.r, r.room ]));
(ws["!merges"] || []).forEach(m => {
if (!dateOf.has(m.s.c) || !roomOf.has(m.s.r)) return;
if (m.s.r === m.e.r && m.s.c === m.e.c) return;
let n = 0;
for (let c = m.s.c; c <= m.e.c; c++) if (dateOf.has(c)) n++;
const rooms = [];
for (let r = m.s.r; r <= m.e.r; r++) if (roomOf.has(r)) rooms.push(roomOf.get(r));
out.push({
room: roomOf.get(m.s.r),
ad: dateOf.get(m.s.c),
n: n || 1,
rooms: rooms.length > 1 ? rooms : undefined
});
});
return out;
}

function buildSheetNights(ws, dateCols, roomRows) {
const out = [];
if (!dateCols.length || !roomRows.length) return out;
const dateOf = new Map(dateCols.map(d => [ d.c, fmtDate(d.date) ]));
const cs = dateCols.map(d => d.c), rs = roomRows.map(r => r.r);
const minC = Math.min(...cs), maxC = Math.max(...cs), minR = Math.min(...rs), maxR = Math.max(...rs);
const anchorOf = new Map;
(ws["!merges"] || []).forEach(m => {
if (m.e.c < minC || m.s.c > maxC || m.e.r < minR || m.s.r > maxR) return;
if (m.s.r === m.e.r && m.s.c === m.e.c) return;
const ak = m.s.r + "|" + m.s.c;
for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) anchorOf.set(r + "|" + c, ak);
});
const fillOf = cell => cell && cell.s && cell.s.patternType === "solid" && cell.s.fgColor && cell.s.fgColor.rgb ? "#" + String(cell.s.fgColor.rgb).slice(-6).toUpperCase() : "";
const colorMap = Object.assign({}, PLATFORM_COLORS_DEFAULT, sheetPlatformColors || {});
const colorToPlat = {}, hbColors = new Set;
Object.keys(colorMap).forEach(k => {
const c = String(colorMap[k]).toUpperCase();
if (/ 하드블럭$/.test(k)) {
hbColors.add(c);
return;
}
if (k === "기타비용" || k === "VIP") return;
if (!colorToPlat[c]) colorToPlat[c] = k;
});
if (!Object.keys(sheetPlatformColors || {}).some(k => / 하드블럭$/.test(k))) {
hbColors.add(String(colorMap["야놀자"] || "").toUpperCase());
hbColors.add(String(colorMap["여기어때"] || "").toUpperCase());
}
const platNonOta = p => p === "현장결제" || p === "소유주";
const classify = (r, c) => {
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
if (!cell || cell.v === null || cell.v === undefined || typeof cell.v === "string" && !cell.v.trim()) return null;
const cmt = cell.c && cell.c[0] && cell.c[0].t ? String(cell.c[0].t) : "";
const hasC = !!cmt.trim();
const fill = fillOf(cell), plat = colorToPlat[fill] || "";
if (typeof cell.v === "number") {
if (!hasC) {
if (cell.v === 0 && plat) return plat === "소유주" ? {
k: "comp",
amt: 0,
ch: LEDGER_CH_COMP,
no: true,
byColor: true
} : {
k: "sold",
amt: 0,
ch: plat,
no: platNonOta(plat),
res: "",
cmt: "",
byColor: true
};
if (plat && !hbColors.has(fill)) return {
k: "sold",
amt: cell.v,
ch: plat,
no: platNonOta(plat),
res: "",
cmt: "",
byColor: true
};
return {
k: "hb",
amt: cell.v,
ch: "",
no: false
};
}
const chC = extractChannelFromComment(cmt) || "";
return {
k: "sold",
amt: cell.v,
ch: chC || plat,
no: isNonOtaCase(cmt) || !chC && platNonOta(plat),
res: extractReservationNo(cmt) || "",
cmt: cmt,
byColor: !chC && !!plat
};
}
const s = String(cell.v).trim();
if (LEDGER_OOO_RE.test(s)) return {
k: "ooo",
amt: 0,
ch: "",
no: false
};
if (LEDGER_COMP_TEXT_RE.test(s)) return {
k: "comp",
amt: 0,
ch: LEDGER_CH_COMP,
no: true
};
if (hasC) {
if (LEDGER_OOO_RE.test(cmt) && !extractChannelFromComment(cmt)) return {
k: "ooo",
amt: 0,
ch: "",
no: false
};
const chT = extractChannelFromComment(cmt) || "";
return {
k: "sold",
amt: 0,
ch: chT || plat,
no: isNonOtaCase(cmt),
res: extractReservationNo(cmt) || "",
cmt: cmt,
byColor: !chT && !!plat
};
}
return null;
};
const groups = new Map;
roomRows.forEach(rr => {
dateCols.forEach(dc => {
const key = rr.r + "|" + dc.c;
const ak = anchorOf.get(key) || key;
let g = groups.get(ak);
if (g === undefined) {
const [ar, ac] = ak.split("|").map(Number);
g = classify(ar, ac);
if (g) {
g.cells = [];
g.ad = dateOf.get(ac) || fmtDate(dc.date);
}
groups.set(ak, g);
}
if (g) g.cells.push([ rr.room, fmtDate(dc.date) ]);
});
});
const paidKeys = new Set;
const gkey = g => g.ad + "|" + (g.res ? "R" + g.res : g.cmt ? "C" + String(g.cmt).replace(/\s+/g, " ").trim().slice(0, 120) : "X" + Math.random());
groups.forEach(g => {
if (g && g.k === "sold" && g.amt > 0) paidKeys.add(gkey(g));
});
groups.forEach(g => {
if (!g || g.k !== "sold" || g.amt !== 0) return;
if (LEDGER_COMP_CMT_RE.test(g.cmt || "") && !paidKeys.has(gkey(g))) {
g.k = "comp";
g.ch = LEDGER_CH_COMP;
g.no = true;
}
});
const seen = new Set;
groups.forEach(g => {
if (!g) return;
const n = g.cells.length;
const ch = g.k === "sold" ? g.no ? "워크인·소유주 등" : g.ch || "채널 미확인" : g.ch;
g.cells.forEach(([room, d]) => {
const k = room + "|" + d;
if (seen.has(k)) return;
seen.add(k);
out.push({
d: d,
room: room,
k: g.k,
a: n ? g.amt / n : 0,
ch: ch,
no: !!g.no,
ad: g.ad,
n: n,
res: g.res || ""
});
});
});
return out;
}

function findMatrixSheet(wb) {
let best = null, bestCount = 0;
wb.SheetNames.forEach(name => {
const ws = wb.Sheets[name];
if (!ws) return;
const ref = ws["!ref"];
if (!ref) return;
const range = XLSX.utils.decode_range(ref);
if (range.e.r < 3) return;
const loc = ciLocateMatrix(ws);
const count = loc ? loc.dateCount : 0;
if (count > bestCount) {
bestCount = count;
best = name;
}
});
return {
name: best,
dateCount: bestCount
};
}

function guessWorkbookKind(wb) {
try {
const name = wb.SheetNames[0];
const ws = wb.Sheets[name];
if (!ws || !ws["!ref"]) return null;
const range = XLSX.utils.decode_range(ws["!ref"]);
const top = [];
for (let r = range.s.r; r <= Math.min(range.s.r + 10, range.e.r); r++) {
for (let c = range.s.c; c <= Math.min(range.e.c, 60); c++) {
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
if (cell && typeof cell.v === "string") top.push(cell.v.trim());
}
}
const has = s => top.includes(s);
if (top.some(v => v === "재실목록") || has("폴리오번호") && has("객실번호")) return "inhouse";
if (has("예약번호") && has("거래처") || has("Rsvn No") && has("Account")) return "wingsFull";
if (wb.SheetNames.some(n => /^\d{4}(\([^)]*\))?$/.test(String(n).trim()))) return "reservationSheet";
return null;
} catch (e) {
return null;
}
}

const WRONG_FILE_HINT = {
inhouse: '이 파일은 윙스 "재실목록(In House List)"으로 보입니다 — ④ 투숙명단 DB 변환 또는 ⑤ 룸메이드 배정표 탭에 올려주세요.',
wingsFull: '이 파일은 윙스 "전체 고객 목록"으로 보입니다 — 윙스 대조 탭에 올려주세요.',
reservationSheet: "이 파일은 구글시트 예약표로 보입니다 — 일일 정산대조 탭 맨 위 예약표 업로드에 올려주세요."
};

function getCfbStream(cfb, name) {
const re = new RegExp("(^|/)" + name + "$");
const idx = cfb.FullPaths.findIndex(p => re.test(p));
if (idx < 0) return null;
const content = cfb.FileIndex[idx].content;
return content instanceof Uint8Array ? content : new Uint8Array(content);
}

function isEncryptedOfficeFile(bytes) {
try {
const cfb = XLSX.CFB.read(bytes, {
type: "array"
});
return !!getCfbStream(cfb, "EncryptionInfo");
} catch (e) {
return false;
}
}

const CHANNEL_DEFS = {
"여기어때": {
signature: [ "통합예약번호", "입금 예정 금액" ],
resNoCols: [ "통합예약번호", "파트너 예약번호" ],
nameCol: "예약자",
amountCol: "입금 예정 금액",
checkinCol: "입실 일시",
cancelCol: "취소 일시",
isCancelled: v => v && String(v).trim() !== "" && String(v).trim() !== "-",
defaultFeePct: 0,
phoneCol: "연락처"
},
"FLAT 자체예약": {
signature: [ "예약ID", "브랜드명" ],
resNoCols: [ "예약ID" ],
nameCol: null,
amountCol: [ "총지불금액", "총지불금" ],
checkinCol: "체크인",
cancelCol: "예약상태",
isCancelled: v => v && String(v).includes("취소"),
defaultFeePct: 0,
branchCol: "브랜치명",
branchMatch: /SEOCHO|서초/i,
phoneCol: "휴대폰 번호"
},
"트립닷컴": {
signature: [ "예약 번호", "호텔 예약 확정번호" ],
resNoCols: [ "예약 번호", "호텔 예약 확정번호" ],
nameCol: "고객명",
amountCol: [ "입금가", "객실 입금가" ],
checkinCol: "체크인 날짜",
cancelCol: "예약 상태",
isCancelled: v => v && String(v).includes("취소"),
defaultFeePct: 0
},
"트립토파즈": {
signature: [ "TTP 예약번호", "투숙객명(KO)" ],
resNoCols: [ "TTP 예약번호", "예약번호" ],
altResNoCols: [ "예약번호" ],
keepFullResNo: true,
nameCol: "투숙객명(KO)",
amountCol: "입금가",
checkinCol: "체크인",
cancelCol: "예약상태",
isCancelled: v => v && String(v).includes("취소"),
defaultFeePct: 0,
phoneCol: "고객연락처"
},
"아고다": {
signature: [ "BookingIDExternal_reference_ID", "ReferenceSellInclusive" ],
resNoCols: [ "BookingIDExternal_reference_ID" ],
nameCol: "Customer_Name",
amountCol: "Total_inclusive_rate",
checkinCol: "StayDateFrom",
cancelCol: "Status",
isCancelled: v => v && String(v).includes("취소"),
defaultFeePct: 0
},
"익스피디아": {
signature: [ "확인 번호", "예약 ID" ],
resNoCols: [ "예약 ID", "확인 번호" ],
nameCol: "투숙객",
amountCol: "예약 금액",
checkinCol: "체크인",
cancelCol: "상태",
isCancelled: v => v && String(v).toLowerCase().includes("cancel"),
defaultFeePct: 18
},
"네이버": {
signature: [ "예약번호", "실결제금액", "유입경로" ],
resNoCols: [ "예약번호" ],
nameCol: "예약자",
amountCol: "실결제금액",
checkinCol: "이용기간",
checkinParser: raw => {
if (!raw) return null;
const m = String(raw).match(/^(\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})\./);
if (!m) return excelSerialToDate(raw);
return new Date(Date.UTC(2e3 + Number(m[1]), Number(m[2]) - 1, Number(m[3])));
},
cancelCol: "상태",
isCancelled: v => v && String(v).includes("취소"),
defaultFeePct: 0
},
"야놀자": {
signature: [ "NOL 숙소 예약번호", "입금가" ],
resNoCols: [ "NOL 숙소 예약번호" ],
nameCol: "예약자",
amountCol: "입금가",
checkinCol: "입실일시",
cancelCol: "예약상태",
isCancelled: v => v && String(v).includes("취소"),
defaultFeePct: 0
},
"부킹닷컴": {
signature: [ "예약 번호", "수수료율", "수수료 금액" ],
resNoCols: [ "예약 번호" ],
nameCol: "예약자",
amountCol: "요금",
feeAmountCol: "수수료 금액",
feePctCol: "수수료율",
checkinCol: "체크인",
cancelCol: "예약 상태",
isCancelled: v => v && /cancel/i.test(String(v)),
defaultFeePct: 15
},
"디다트래블": {
signature: [ "Booking ID", "Total Price", "Confirmation Code" ],
resNoCols: [ "Booking ID" ],
altResNoCols: [ "Confirmation Code" ],
keepFullResNo: true,
nameCol: "Guest Name",
amountCol: "Total Price",
checkinCol: "Check In Date",
checkoutCol: [ "Check Out Date" ],
nightsCol: [ "RoomNight" ],
cancelCol: "Booking Status",
isCancelled: v => !String(v == null ? "" : v).trim() || /cancel/i.test(String(v)),
defaultFeePct: 0
},
"웹베즈": {
signature: [ "REFER", "WRBTR", "ARRIVAL" ],
resNoCols: [ "REFER" ],
resNoDigits: true,
nameCol: "GUEST",
amountCol: "WRBTR",
checkinCol: "ARRIVAL",
checkoutCol: [ "DEPARTURE" ],
cancelCol: null,
isCancelled: () => false,
defaultFeePct: 0
},
"FLAT 공홈": {
signature: [ "예약번호", "판매가(KRW)", "객실-상품" ],
asChannel: "FLAT 자체예약",
resNoCols: [ "예약번호" ],
nameCol: "투숙자명",
amountCol: "판매가(KRW)",
checkinCol: "체크인",
checkinParser: raw => {
const d = excelSerialToDate(raw);
return d && / 00:00/.test(String(raw)) ? new Date(d.getTime() - 864e5) : d;
},
checkoutCol: [ "체크아웃" ],
cancelCol: "상태",
isCancelled: v => v && String(v).includes("취소"),
defaultFeePct: 0
}
};

let platformFilesData = [];

let fileIdSeq = 0;

function detectChannel(headers) {
for (const [chName, def] of Object.entries(CHANNEL_DEFS)) {
if (def.signature.every(sig => headers.includes(sig))) return chName;
}
return null;
}

function findHeaderRow(ws, range) {
for (let r = range.s.r; r <= Math.min(range.s.r + 40, range.e.r); r++) {
const vals = [];
for (let c = range.s.c; c <= range.e.c; c++) {
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
vals.push(cell ? typeof cell.v === "string" ? cell.v.replace(/^\uFEFF/, "").trim() : cell.v : null);
}
if (detectChannel(vals)) return {
r: r,
rowVals: vals
};
}
for (let r = range.s.r; r <= Math.min(range.s.r + 6, range.e.r); r++) {
const rowVals = [];
for (let c = range.s.c; c <= range.e.c; c++) {
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
rowVals.push(cell ? cell.v : null);
}
const nonNullTextCount = rowVals.filter(v => typeof v === "string" && v.trim() !== "").length;
if (nonNullTextCount >= 3) return {
r: r,
rowVals: rowVals
};
}
return {
r: range.s.r,
rowVals: []
};
}

const MM_CHECKIN_HDR_RE = /^(체크\s*인(\s*(날짜|일자|일시|일))?|입실(\s*(일시|일자|일|날짜))?|check\s*-?\s*in(\s*date)?|staydatefrom|arrival(\s*date)?)$/i;

const MM_CHECKOUT_HDR_RE = /^(체크\s*아웃(\s*(날짜|일자|일시|일))?|퇴실(\s*(일시|일자|일|날짜))?|check\s*-?\s*out(\s*date)?|staydateto|departure(\s*date)?)$/i;

const MM_NIGHTS_HDR_RE = /^(박\s*수|숙박\s*일수|투숙\s*박수|투숙\s*일수|숙박\s*박수|no_of_night|nights?|number\s*of\s*nights|room\s*nights?)$/i;

function mmFindHeaderIdx(headers, re, exclude) {
for (let i = 0; i < headers.length; i++) {
const h = headers[i];
if (h === null || h === undefined || exclude && exclude.includes(i)) continue;
if (re.test(String(h).trim())) return i;
}
return -1;
}

function mmStayOf(entry, def, get, getIdx, checkinDate) {
let co = null, nights = null;
const coCols = def && def.checkoutCol ? [].concat(def.checkoutCol) : [];
for (const col of coCols) {
const v = get(col);
if (v !== null && v !== undefined && String(v).trim() !== "") {
co = excelSerialToDate(v);
if (co) break;
}
}
if (!co && def && def.checkoutParser) {
co = def.checkoutParser(get(def.checkinCol));
}
if (entry.__mmCoIdx === undefined) {
const hs = entry.headers || [];
const ciIdx = def && def.checkinCol && entry.idx ? entry.idx[def.checkinCol] : undefined;
entry.__mmCoIdx = mmFindHeaderIdx(hs, MM_CHECKOUT_HDR_RE, ciIdx !== undefined ? [ ciIdx ] : []);
const nCols = def && def.nightsCol ? [].concat(def.nightsCol) : [];
let ni = -1;
nCols.forEach(c => {
if (ni < 0 && entry.idx && entry.idx[c] !== undefined) ni = entry.idx[c];
});
entry.__mmNiIdx = ni >= 0 ? ni : mmFindHeaderIdx(hs, MM_NIGHTS_HDR_RE);
}
if (!co && entry.__mmCoIdx >= 0) co = excelSerialToDate(getIdx(entry.__mmCoIdx));
if (entry.__mmNiIdx >= 0) {
const nv = parseAmount(getIdx(entry.__mmNiIdx));
if (nv !== null && nv > 0 && nv < 400) nights = Math.round(nv);
}
if (co && checkinDate && co.getTime() <= checkinDate.getTime()) co = null;
if (!co && checkinDate && nights) co = new Date(checkinDate.getTime() + nights * 864e5);
if (co && checkinDate) nights = Math.round((co.getTime() - checkinDate.getTime()) / 864e5);
return {
checkout: co ? fmtDate(co) : "",
nights: nights || null
};
}

function mmAltIdsOf(def, get) {
const cols = [].concat(def && def.resNoCols ? def.resNoCols : [], def && def.altIdCols ? def.altIdCols : []);
const out = [];
cols.forEach(c => {
const v = get(c);
if (v === null || v === undefined) return;
const s = String(v).trim();
if (!s || s === "-") return;
out.push(s);
});
return out;
}

function parsePlatformFile(entry) {
const wb = entry.wb;
const ws = wb.Sheets[wb.SheetNames[0]];
const range = XLSX.utils.decode_range(ws["!ref"]);
const {r: headerRow, rowVals: headers} = findHeaderRow(ws, range);
entry.headers = headers;
entry.headerRow = headerRow;
const chName = detectChannel(headers) || entry.ciChannel || null;
entry.channelType = chName && CHANNEL_DEFS[chName] && CHANNEL_DEFS[chName].asChannel || chName;
const idx = {};
headers.forEach((h, i) => {
if (h) idx[h] = i;
});
entry.idx = idx;
const rows = [];
entry.skippedOtherBranch = 0;
for (let r = headerRow + 1; r <= range.e.r; r++) {
const get = colName => {
if (!colName || idx[colName] === undefined) return null;
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: idx[colName]
})];
return cell ? cell.v : null;
};
const getIdx = ci => {
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: ci
})];
return cell ? cell.v : null;
};
if (chName) {
const def = CHANNEL_DEFS[chName];
if (def.branchCol) {
const br = get(def.branchCol);
if (br !== null && String(br).trim() !== "" && !def.branchMatch.test(String(br))) {
entry.skippedOtherBranch++;
continue;
}
}
let resNo = null;
for (const col of def.resNoCols) {
const v = get(col);
if (v !== null && v !== undefined && String(v).trim() !== "") {
resNo = String(v);
break;
}
}
if (resNo && def.resNoDigits) resNo = resNo.replace(/\D/g, "") || null;
if (!resNo) continue;
const name = def.nameCol ? get(def.nameCol) : chName === "FLAT 자체예약" ? [ get("예약자 성"), get("예약자 이름") ].filter(Boolean).join("") : null;
const amountColCandidates = Array.isArray(def.amountCol) ? def.amountCol : [ def.amountCol ];
let amountRaw = null;
for (const col of amountColCandidates) {
const v = get(col);
if (v !== null && v !== undefined && String(v).trim() !== "") {
amountRaw = v;
break;
}
}
const rawAmount = parseAmount(amountRaw);
let feePct, amount;
let feeDerived = "none";
if (rawAmount === null) {
feePct = entry.feePct !== undefined ? entry.feePct : def.defaultFeePct;
amount = null;
} else if (entry.feeOverride) {
feePct = entry.feePct !== undefined ? entry.feePct : def.defaultFeePct;
amount = Math.round(rawAmount * (1 - feePct / 100));
feeDerived = feePct ? "pct" : "none";
} else if (def.feeAmountCol && parseAmount(get(def.feeAmountCol)) !== null) {
const feeAmt = parseAmount(get(def.feeAmountCol));
amount = Math.round(rawAmount - feeAmt);
feePct = rawAmount ? Math.round(feeAmt / rawAmount * 1e3) / 10 : 0;
} else if (def.feePctCol && get(def.feePctCol) !== null && String(get(def.feePctCol)).trim() !== "") {
feePct = Number(String(get(def.feePctCol)).replace(/[^0-9.\-]/g, ""));
if (isNaN(feePct)) feePct = entry.feePct !== undefined ? entry.feePct : def.defaultFeePct;
amount = Math.round(rawAmount * (1 - feePct / 100));
feeDerived = feePct ? "pct" : "none";
} else {
feePct = entry.feePct !== undefined ? entry.feePct : def.defaultFeePct;
amount = Math.round(rawAmount * (1 - feePct / 100));
feeDerived = feePct ? "pct" : "none";
}
const checkinRaw = get(def.checkinCol);
const checkinDate = def.checkinParser ? def.checkinParser(checkinRaw) : excelSerialToDate(checkinRaw);
const cancelled = def.isCancelled(get(def.cancelCol));
const cleanResNo = def.keepFullResNo ? resNo.trim() : resNo.match(/^[0-9]+/) ? resNo.match(/^[0-9]+/)[0] : resNo;
const altNos = (def.altResNoCols || []).map(col => get(col)).filter(v => v !== null && v !== undefined && String(v).trim() !== "").map(v => String(v).trim());
const resNoFull = resNo.trim();
const phone = def.phoneCol ? String(get(def.phoneCol) || "").replace(/\D/g, "") : "";
const stay = mmStayOf(entry, def, get, getIdx, checkinDate);
let bld = "";
headers.forEach(h => {
if (bld || !h || !/room|객실|상품|요금제|숙소|타입/i.test(String(h))) return;
const v = String(get(h) == null ? "" : get(h));
if (/신관|annex/i.test(v)) bld = "annex"; else if (/본관|메인\s*빌딩|main\s*building/i.test(v)) bld = "main";
});
rows.push({
bld: bld,
resNo: cleanResNo,
resNoFull: resNoFull,
name: name,
amount: amount,
rawAmount: rawAmount,
feePct: feePct,
feeDerived: feeDerived,
checkin: fmtDate(checkinDate),
cancelled: cancelled,
phone: phone,
altNos: altNos,
checkout: stay.checkout,
nights: stay.nights,
altIds: mmAltIdsOf(def, get)
});
} else if (entry.mapping) {
const m = entry.mapping;
const resNoV = get(m.resNoCol);
if (resNoV === null || resNoV === undefined || String(resNoV).trim() === "") continue;
const name = get(m.nameCol);
const rawAmount = parseAmount(get(m.amountCol));
const feePct = entry.feePct !== undefined ? entry.feePct : 15;
const amount = rawAmount === null ? null : Math.round(rawAmount * (1 - feePct / 100));
const feeDerived = feePct ? "pct" : "none";
const checkinRaw = m.checkinCol ? get(m.checkinCol) : null;
const checkinDate = excelSerialToDate(checkinRaw);
const cancelled = m.cancelCol ? /취소|cancel/i.test(String(get(m.cancelCol) || "")) : false;
const resNoStr = String(resNoV);
const cleanResNo = resNoStr.match(/^[0-9]+/) ? resNoStr.match(/^[0-9]+/)[0] : resNoStr;
const resNoFull = resNoStr.trim();
const stay = mmStayOf(entry, null, get, getIdx, checkinDate);
rows.push({
resNo: cleanResNo,
resNoFull: resNoFull,
name: name,
amount: amount,
rawAmount: rawAmount,
feePct: feePct,
feeDerived: feeDerived,
checkin: fmtDate(checkinDate),
cancelled: cancelled,
checkout: stay.checkout,
nights: stay.nights,
altIds: [ resNoFull ]
});
}
}
entry.rows = rows;
entry.byResNo = {};
entry.byResNoFull = {};
entry.byResNoSegment = {};
rows.forEach(row => {
const k = normKey(row.resNo);
if (k) (entry.byResNo[k] = entry.byResNo[k] || []).push(row);
const kf = normKey(row.resNoFull);
if (kf && kf !== k) (entry.byResNoFull[kf] = entry.byResNoFull[kf] || []).push(row);
(row.altNos || []).forEach(a => {
const ak = normKey(a);
if (ak && ak !== k) (entry.byResNoSegment[ak] = entry.byResNoSegment[ak] || []).push(row);
});
if (row.resNoFull && row.resNoFull.includes("-")) {
row.resNoFull.split("-").forEach(seg => {
const sk = normKey(seg);
if (sk) (entry.byResNoSegment[sk] = entry.byResNoSegment[sk] || []).push(row);
});
}
});
}

let reconciled = [];

function cmPayOf(text, ch) {
if (!text) return null;
const t = String(text);
const N = "([0-9][0-9,]*(?:\\.[0-9]+)?)";
const num = s => Math.round(parseFloat(String(s).replace(/,/g, "")));
const pick = res => {
for (const re of res) {
const m = t.match(re);
if (m) return m;
}
return null;
};
let g = null, f = null, n = null, how = "";
if (ch === "부킹닷컴") {
let m = pick([ new RegExp("Booking\\.com을 통한 결제\\s*₩?\\s*" + N), new RegExp("총 요금\\s*:?\\s*₩?\\s*" + N), new RegExp("수수료 부과 대상 금액\\s*:?\\s*₩?\\s*" + N) ]);
if (m) g = num(m[1]);
m = pick([ new RegExp("계좌이체\\s*₩?\\s*" + N), new RegExp("수수료 및 기타 비용\\s*:?\\s*₩?\\s*" + N) ]);
if (m) f = num(m[1]);
how = "결제 − 계좌이체";
} else if (ch === "익스피디아") {
let m = t.match(new RegExp("총 고객 결제 금액\\s*" + N));
if (m) g = num(m[1]);
m = t.match(new RegExp("Expedia Group 수수료\\s*-?\\s*" + N));
if (m) f = num(m[1]);
m = t.match(new RegExp("총 지불금\\s*(?:KRW)?\\s*" + N));
if (m) n = num(m[1]);
m = t.match(new RegExp("KRW\\s*" + N + "\\s*Expedia Collect\\s*" + N));
if (m) {
g = num(m[1]);
n = num(m[2]);
}
how = "고객 결제 − Expedia 수수료";
} else return null;
if (n === null && g !== null && f !== null) n = g - f;
if (f === null && g !== null && n !== null) f = g - n;
if (n === null) return null;
return {
g: g,
f: f,
n: n,
how: how
};
}

function dupSplitText(grp, total, who) {
const D = grp.dup;
const where = D.extra.map(x => `${x.nights.join("·")} 칸이 ${roomDisp(x.other)}호·${roomDisp(x.e.room)}호 두 방에 모두 있음(${fmtWon0(x.e.amount)})`).join(", ");
const parts = D.kept.map(e => fmtDate(e.date) + " " + fmtWon0(e.amount)).join(" + ");
return `중복 기입 — 같은 예약번호가 ${where}. 한 방만 남기면 합계(${parts} = ${fmtWon0(D.sum)})가 ${who}(${fmtWon0(total)})과 일치 — 월경계 분할 금액은 정상, 실제 투숙 방 확인 후 다른 방 칸 삭제`;
}

function dupSplitOk(grp, total, tol) {
return !!(grp && grp.dup && Math.abs(grp.dup.sum - total) <= tol + grp.dup.kept.length - 1);
}

function cmCompare(g, match, chKey, tolerance, grp) {
if (chKey !== "부킹닷컴" && chKey !== "익스피디아") return null;
if (match.rawAmount === null || match.rawAmount === undefined) return null;
let cm = cmPayOf(g.comment, chKey);
if (!cm && grp) for (const e of grp.entries) {
cm = cmPayOf(e.comment, chKey);
if (cm) break;
}
if (!cm) return null;
const W = v => fmtWon0(v);
const dbG = Math.round(Number(match.rawAmount));
const fee = cm.f !== null ? cm.f : null;
const net = fee !== null ? dbG - fee : cm.n;
const rate = cm.g ? Math.round(fee / cm.g * 1e3) / 10 : dbG ? Math.round((dbG - cm.n) / dbG * 1e3) / 10 : null;
const grossOk = cm.g === null ? null : Math.abs(dbG - cm.g) <= Math.max(1, tolerance);
const sheetNet = grp ? grp.sum : Number(g.amount) || 0;
const sheetOk = Math.abs(sheetNet - cm.n) <= Math.max(1, tolerance) + (grp ? grp.entries.length - 1 : 0);
const parts = grp ? grp.entries.map(e => fmtDate(e.date) + " " + W(e.amount)).join(" + ") : "";
const ok = grossOk !== false && sheetOk;
const notes = [];
const segs = [];
segs.push(`[코멘트 기준] ${chKey} ${cm.g !== null ? `${cm.how}: ${W(cm.g)} − ${W(fee)} = ${W(cm.n)}` : `코멘트 지불금 ${W(cm.n)}(결제 총액 없음)`} · 수수료율 ${rate === null ? "?" : rate + "%"}`);
segs.push(grossOk === null ? `플랫폼 결제 금액 ${W(dbG)} (코멘트에 결제 총액이 없어 비교 못 함)` : grossOk ? `플랫폼 결제 금액 ${W(dbG)} 일치` : `플랫폼 결제 금액 ${W(dbG)} ≠ 코멘트 결제 금액 ${W(cm.g)} (차이 ${dbG - cm.g > 0 ? "+" : ""}${(dbG - cm.g).toLocaleString("ko-KR")}원)`);
if (grp) segs.push(sheetOk ? `월경계 분할 입력 확인됨(${parts} = 합계 ${W(sheetNet)}) — 코멘트 지불금과 일치` : dupSplitOk(grp, cm.n, Math.max(1, tolerance)) ? dupSplitText(grp, cm.n, "코멘트 지불금") : `월경계 분할로 추정되나 합계(${parts} = ${W(sheetNet)})가 코멘트 지불금 ${W(cm.n)}과 다름`); else segs.push(sheetOk ? `시트 칸 ${W(sheetNet)} = 지불금` : `시트 칸 ${W(sheetNet)} ≠ 지불금 ${W(cm.n)} (차이 ${sheetNet - cm.n > 0 ? "+" : ""}${(sheetNet - cm.n).toLocaleString("ko-KR")}원)`);
if (cm.g === null) notes.push("코멘트에 결제 총액 없음 — 플랫폼 결제 금액 대조 못 함, 확인 필요");
if (rate !== null && (rate < 12 || rate > 26)) notes.push(`수수료율 ${rate}% — 평소 범위(12~26%) 밖, 확인 필요`);
match.__netSB = net;
return {
status: ok ? "일치" : "값불일치",
basis: segs.join(" · "),
wa: grp ? null : net,
diff: grp ? null : sheetNet - net,
grp: grp || null,
notes: notes
};
}

const CHANNEL_ALIASES = {
"스테이션": "FLAT 자체예약",
"링크페이": "FLAT 자체예약",
"다다트래블": "디다트래블"
};

function findChannelDef(channelKeyword) {
if (CHANNEL_DEFS[channelKeyword]) return channelKeyword;
if (CHANNEL_ALIASES[channelKeyword]) return CHANNEL_ALIASES[channelKeyword];
return null;
}

function monthKeyOf(dateKey) {
const m = /^(\d{4}-\d{2})-\d{2}$/.exec(dateKey);
return m ? m[1] : "(월미상)";
}

var reconPlatformSource = [];

let reconAutoRange = null;

function fmtWon0(n) {
return Math.round(n).toLocaleString() + "원";
}

const RES_ERR_TYPES = [ "① 판매금액↔입금가 혼동", "② 중복 입력(2개 방)", "③ 예약 완전 누락", "④ 월경계 분할 오류", "⑤ 날짜 오입력", "⑥ 방 배정 불일치(vs 실PMS)", "⑦ 이상값/오타", "⑧ 정보 미기재", "⑨ 취소건 누락(플랫폼 취소인데 시트에 매출로 남음)", "⑩ 기타" ];

function ciNormHeader(s) {
return String(s == null ? "" : s).replace(/\u00a0/g, " ").toLowerCase().replace(/[\s_\-.()\[\]\/:·,'"]/g, "");
}

function ciBlank(v) {
return v === null || v === undefined || typeof v === "string" && v.replace(/\u00a0/g, "").trim() === "";
}

function ciCell(ws, r, c) {
return ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
}

function ciStr(v) {
if (v instanceof Date) return fmtDate(excelSerialToDate(v));
return String(v).replace(/\u00a0/g, " ").trim();
}

function ciAsDate(cell) {
if (!cell) return null;
const v = cell.v;
if (v instanceof Date) return excelSerialToDate(v);
if (typeof v === "number") {
if (v > 2e4 && v < 8e4 && (cell.t === "d" || /[ymd]/i.test(String(cell.z || "")) || /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}/.test(String(cell.w || "")))) return excelSerialToDate(v);
return null;
}
if (typeof v === "string") {
const s = v.trim();
let m = s.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/);
if (m) return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
m = s.match(/^(\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})\./);
if (m) return new Date(Date.UTC(2e3 + +m[1], +m[2] - 1, +m[3]));
m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
if (m) return new Date(Date.UTC(+m[3], +m[1] - 1, +m[2]));
}
return null;
}

function ciAsNum(v) {
if (typeof v === "number" && isFinite(v)) return v;
if (typeof v === "string") {
const s = v.replace(/\u00a0/g, "").trim();
if (/^-?[₩\\]?\s*[\d,]+(\.\d+)?\s*(원|KRW)?$/i.test(s)) {
const n = Number(s.replace(/[^0-9.\-]/g, ""));
return isFinite(n) ? n : null;
}
}
return null;
}

const CI_SUMMARY_RE = /^(grand\s*total|총\s*합계|합\s*계|total|소\s*계|subtotal)$/i;

function ciFindHeaderRow(ws) {
if (!ws || !ws["!ref"]) return {
range: null,
headerRow: -1
};
const range = XLSX.utils.decode_range(ws["!ref"]);
const maxC = Math.min(range.e.c, range.s.c + 80);
const typed = cell => cell && !ciBlank(cell.v) && (ciAsDate(cell) || ciAsNum(cell.v) !== null);
const isLabel = cell => cell && typeof cell.v === "string" && !ciBlank(cell.v) && !ciAsDate(cell) && ciAsNum(cell.v) === null && cell.v.trim().length <= 40;
let best = -1, bestScore = 0;
for (let r = range.s.r; r <= Math.min(range.s.r + 15, range.e.r - 1); r++) {
let contrast = 0, labels = 0;
const seen = new Set;
for (let c = range.s.c; c <= maxC; c++) {
const cell = ciCell(ws, r, c);
if (!isLabel(cell)) continue;
labels++;
seen.add(ciNormHeader(cell.v));
let below = 0, t = 0;
for (let rr = r + 1; rr <= Math.min(r + 12, range.e.r); rr++) {
const b = ciCell(ws, rr, c);
if (!b || ciBlank(b.v)) continue;
below++;
if (typed(b)) t++;
}
if (below >= 2 && t / below >= .7) contrast++;
}
if (contrast < 2 || seen.size < labels * .8) continue;
const score = contrast + labels * .1;
if (score > bestScore) {
bestScore = score;
best = r;
}
}
return {
range: range,
headerRow: best
};
}

function ciProfile(ws, range, headerRow, maxRows) {
const maxC = Math.min(range.e.c, range.s.c + 80);
const dataRows = [];
for (let r = headerRow + 1; r <= range.e.r && dataRows.length < (maxRows || 1500); r++) {
let filled = 0, summary = false;
for (let c = range.s.c; c <= maxC; c++) {
const cell = ciCell(ws, r, c);
if (!cell || ciBlank(cell.v)) continue;
filled++;
if (typeof cell.v === "string" && CI_SUMMARY_RE.test(cell.v.trim())) summary = true;
}
if (!filled || summary) continue;
dataRows.push(r);
}
const cols = [];
for (let c = range.s.c; c <= maxC; c++) {
const hc = headerRow >= 0 ? ciCell(ws, headerRow, c) : null;
const p = {
c: c,
header: hc && !ciBlank(hc.v) ? String(hc.v).replace(/\u00a0/g, " ").trim() : "",
rows: dataRows,
vals: [],
dates: [],
nums: [],
strs: []
};
let n = 0, date = 0, num = 0, room = 0, text = 0, chan = 0, code = 0, phone = 0, id = 0, nameL = 0, pct = 0, email = 0, lenSum = 0, time = 0;
const uniq = new Set;
dataRows.forEach(r => {
const cell = ciCell(ws, r, c);
const blank = !cell || ciBlank(cell.v);
const s = blank ? "" : ciStr(cell.v);
const d = blank ? null : ciAsDate(cell);
const x = blank ? null : ciAsNum(cell.v);
p.vals.push(blank ? null : cell.v);
p.dates.push(d);
p.nums.push(x);
p.strs.push(s);
if (blank) return;
n++;
uniq.add(s);
lenSum += s.length;
if (d) date++;
if (x !== null) num++;
if (/^\d{3,4}(\s*,\s*\d{3,4})*$/.test(s) && s.split(",").every(t => {
const k = +t;
return k >= 100 && k <= 9999;
})) room++;
if (x === null && !d) text++;
if (x === null && extractChannelFromComment(s)) chan++;
if (/^[A-Z]{1,4}$/.test(s) || /^(예약|재실|퇴실|취소|확정|노쇼|완료|대기|확정된 예약|변경된 예약|취소된 예약)$/.test(s)) code++;
if (/^(\+?\d[\d*\s-]{7,}\d)$/.test(s) && /\d{2,}/.test(s) && /[-*\s]|^0\d{9,10}$|^\+/.test(s)) phone++;
if (/^[0-9A-Z][0-9A-Z-]{5,39}$/i.test(s) && (s.match(/\d/g) || []).length >= 6 && !d) id++;
if (x === null && !d && /[A-Za-z가-힣]/.test(s) && !/\d{3,}/.test(s) && s.length >= 2 && s.length <= 40) nameL++;
if (/^\d{1,2}(\.\d+)?\s*%$/.test(s) || x !== null && x > 0 && x <= 40) pct++;
if (/@/.test(s)) email++;
if (/\d{1,2}:\d{2}/.test(s)) time++;
});
const N = Math.max(n, 1);
Object.assign(p, {
n: n,
fill: dataRows.length ? n / dataRows.length : 0,
uniq: uniq.size / N,
card: uniq.size,
date: date / N,
num: num / N,
room: room / N,
text: text / N,
chan: chan / N,
code: code / N,
phone: phone / N,
id: id / N,
nameL: nameL / N,
pct: pct / N,
email: email / N,
avgLen: lenSum / N,
time: time / N
});
const ns = p.nums.filter(v => v !== null).sort((a, b) => a - b);
p.median = ns.length ? ns[Math.floor(ns.length / 2)] : null;
p.intSmall = ns.length ? ns.filter(v => Number.isInteger(v) && v >= 0 && v <= 60).length / N : 0;
cols.push(p);
}
return {
cols: cols,
dataRows: dataRows
};
}

function ciAgree(a, b, fn) {
let both = 0, ok = 0;
for (let i = 0; i < a.length; i++) {
if (a[i] === null || b[i] === null) continue;
both++;
if (fn(a[i], b[i], i)) ok++;
}
return {
both: both,
ok: ok,
ratio: both ? ok / both : 0
};
}

const ciDayDiff = (a, b) => Math.round((b.getTime() - a.getTime()) / 864e5);

function ciShiftDown(ws, fromRow) {
const range = XLSX.utils.decode_range(ws["!ref"]);
const cells = [];
Object.keys(ws).forEach(k => {
if (k[0] === "!") return;
const a = XLSX.utils.decode_cell(k);
if (a.r >= fromRow) {
cells.push([ a, ws[k] ]);
delete ws[k];
}
});
cells.forEach(([a, cell]) => {
ws[XLSX.utils.encode_cell({
r: a.r + 1,
c: a.c
})] = cell;
});
range.e.r += 1;
ws["!ref"] = XLSX.utils.encode_range(range);
}

function ciApplyHeaders(ws, headerRow, labelsByCol, reservedLabels) {
const range = XLSX.utils.decode_range(ws["!ref"]);
if (headerRow < 0) {
const first = range.s.r;
ciShiftDown(ws, first);
headerRow = first;
}
const rs = new Set((reservedLabels || []).map(ciNormHeader));
for (let c = range.s.c; c <= Math.max(range.e.c, ...Object.keys(labelsByCol).map(Number)); c++) {
const addr = XLSX.utils.encode_cell({
r: headerRow,
c: c
});
if (labelsByCol[c] !== undefined) {
ws[addr] = {
t: "s",
v: labelsByCol[c]
};
continue;
}
const cell = ws[addr];
if (cell && typeof cell.v === "string" && rs.has(ciNormHeader(cell.v))) ws[addr] = {
t: "s",
v: cell.v + " (미사용)"
};
}
const r2 = XLSX.utils.decode_range(ws["!ref"]);
Object.keys(labelsByCol).forEach(c => {
if (+c > r2.e.c) r2.e.c = +c;
});
ws["!ref"] = XLSX.utils.encode_range(r2);
return headerRow;
}

function ciAddColumn(ws, headerRow, label, valueFor) {
const range = XLSX.utils.decode_range(ws["!ref"]);
const c = range.e.c + 1;
ws[XLSX.utils.encode_cell({
r: headerRow,
c: c
})] = {
t: "s",
v: label
};
for (let r = headerRow + 1; r <= range.e.r; r++) {
const v = valueFor(r);
if (v !== null && v !== undefined) ws[XLSX.utils.encode_cell({
r: r,
c: c
})] = {
t: "s",
v: String(v)
};
}
range.e.c = c;
ws["!ref"] = XLSX.utils.encode_range(range);
}

const CI_CHANNEL_FILE_HINTS = [ [ /agoda|아고다/i, "아고다" ], [ /booking|부킹/i, "부킹닷컴" ], [ /yanolja|야놀자|\bnol\b/i, "야놀자" ], [ /여기어때|goodchoice|yeogi/i, "여기어때" ], [ /trip\.?com|트립닷컴|ctrip/i, "트립닷컴" ], [ /expedia|익스피디아/i, "익스피디아" ], [ /naver|네이버|smartplace|스마트플레이스/i, "네이버" ], [ /uh_?flat|station|스테이션|reservation_\d{8}/i, "FLAT 자체예약" ], [ /topas|토파즈|예약관리_?리스트/i, "트립토파즈" ], [ /dida|디다|다다/i, "디다트래블" ], [ /webbeds|웹베즈|invoice/i, "웹베즈" ] ];

function ciChannelRoles(def) {
const a = v => v ? Array.isArray(v) ? v : [ v ] : [];
return [ {
role: "resNo",
names: a(def.resNoCols),
required: true
}, {
role: "amount",
names: a(def.amountCol),
required: true
}, {
role: "checkin",
names: a(def.checkinCol),
required: false
}, {
role: "checkout",
names: a(def.checkoutCol),
required: false
}, {
role: "nights",
names: a(def.nightsCol),
required: false
}, {
role: "cancel",
names: a(def.cancelCol),
required: false
}, {
role: "name",
names: a(def.nameCol),
required: false
}, {
role: "feeAmount",
names: a(def.feeAmountCol),
required: false
}, {
role: "feePct",
names: a(def.feePctCol),
required: false
}, {
role: "phone",
names: a(def.phoneCol),
required: false
}, {
role: "branch",
names: a(def.branchCol),
required: false
}, {
role: "sig",
names: def.signature.filter(s => ![].concat(a(def.resNoCols), a(def.amountCol), a(def.checkinCol), a(def.cancelCol), a(def.nameCol), a(def.feeAmountCol), a(def.feePctCol), a(def.phoneCol), a(def.branchCol), a(def.checkoutCol), a(def.nightsCol), a(def.altIdCols)).includes(s)),
required: false
} ];
}

const CI_ROLE_LABEL = {
checkout: "체크아웃",
nights: "박수",
resNo: "예약번호",
amount: "금액",
checkin: "체크인",
cancel: "예약상태",
name: "예약자",
feeAmount: "수수료 금액",
feePct: "수수료율",
phone: "연락처",
branch: "지점",
sig: "판매가(참고)"
};

function ciPlatformContent(prof, def, taken) {
const out = {};
const used = new Set(Object.values(taken));
const free = () => prof.cols.filter(p => p.n > 0 && !used.has(p.c));
const take = (role, p, why) => {
if (!p || used.has(p.c)) return;
out[role] = {
c: p.c,
header: p.header,
why: why
};
used.add(p.c);
};
const roles = ciChannelRoles(def).map(r => r.role);
const has = r => taken[r] !== undefined || out[r];
if (roles.includes("resNo") && !has("resNo")) {
const sheetRes = new Set((typeof sheetCells !== "undefined" ? sheetCells : []).map(c => normKey(c.reservationNo)).filter(Boolean));
const c = free().filter(p => p.id + p.num > .8 && p.uniq > .85 && p.date < .1 && p.room < .5 && p.phone < .3 && (p.median === null || p.median > 9999)).map(p => ({
p: p,
hit: sheetRes.size ? p.strs.filter(s => s && (sheetRes.has(normKey(String(s).match(/^[0-9]+/) ? String(s).match(/^[0-9]+/)[0] : s)) || String(s).split("-").some(t => sheetRes.has(normKey(t))))).length : 0
})).sort((a, b) => b.hit - a.hit || b.p.uniq - a.p.uniq || a.p.c - b.p.c);
if (c[0]) take("resNo", c[0].p, c[0].hit ? `구글시트 예약번호와 ${c[0].hit}건 일치` : `고유한 번호(고유 ${Math.round(c[0].p.uniq * 100)}%)`);
}
const money = free().filter(p => p.num > .8 && p.date < .2 && p.median !== null && p.median >= 1e3 && !(p.uniq > .95 && p.median > 1e7));
let triple = null;
money.forEach(g => money.forEach(n => prof.cols.forEach(f => {
if (g === n || f === g || f === n || f.num < .8 || f.date > .2) return;
const ag = ciAgree(n.nums, g.nums, (x, y, i) => f.nums[i] !== null && Math.abs(y - f.nums[i] - x) <= 2);
if (ag.both >= 3 && ag.ratio > .9 && (!triple || ag.ratio > triple.ratio)) triple = {
g: g,
n: n,
f: f,
ratio: ag.ratio,
ok: ag.ok,
both: ag.both
};
})));
const wantsGross = !!(def.feeAmountCol || def.feePctCol);
if (!has("amount")) {
if (triple) take("amount", wantsGross ? triple.g : triple.n, `${wantsGross ? "판매가" : "순입금"} = ${wantsGross ? "순입금 + 수수료" : "판매가 − 수수료"} 관계 ${triple.ok}/${triple.both}행`); else if (money.length === 1) take("amount", money[0], "금액 열이 하나뿐"); else if (money.length > 1) {
const m = money.slice().sort((a, b) => wantsGross ? b.median - a.median : a.median - b.median)[0];
take("amount", m, `금액 열 ${money.length}개 중 ${wantsGross ? "가장 큰" : "가장 작은"} 값 — 확인 필요`);
out.amount.low = true;
}
}
if (roles.includes("feeAmount") && !has("feeAmount") && triple && wantsGross) take("feeAmount", triple.f, "판매가 − 순입금과 같은 값");
if (roles.includes("feeAmount") && !has("feeAmount") && !triple) {
const amtC = taken.amount !== undefined ? taken.amount : out.amount && out.amount.c;
const A = prof.cols.find(p => p.c === amtC);
if (A) {
const f = free().filter(p => p.num > .8).map(p => ({
p: p,
g: ciAgree(p.nums, A.nums, (x, y) => y > 0 && x / y > .03 && x / y < .35)
})).filter(o => o.g.ratio > .9).sort((a, b) => b.g.ratio - a.g.ratio)[0];
if (f) take("feeAmount", f.p, "금액의 3~35% 범위(수수료)");
}
}
if (roles.includes("feePct") && !has("feePct")) {
const p = free().filter(p => p.strs.filter(s => /^\d{1,2}(\.\d+)?\s*%?$/.test(s) && +String(s).replace("%", "") <= 40).length / Math.max(p.n, 1) > .9 && p.card <= 20).sort((a, b) => a.card - b.card)[0];
if (p) take("feePct", p, "0~40 사이 비율 값");
}
if (roles.includes("checkin") && !has("checkin")) {
const ds = free().filter(p => p.date > .8);
let best = null;
ds.forEach(a => ds.forEach(b => {
if (a === b) return;
const g = ciAgree(a.dates, b.dates, (x, y) => {
const d = ciDayDiff(x, y);
return d >= 1 && d <= 60;
});
if (g.ratio > .9 && (!best || g.ratio > best.ratio)) best = {
a: a,
g: g,
ratio: g.ratio
};
}));
if (best) take("checkin", best.a, `체크아웃보다 1~60일 앞선 날짜 ${best.g.ok}/${best.g.both}행`); else if (ds.length === 1) take("checkin", ds[0], "날짜 열이 하나뿐"); else if (ds.length) {
const d = ds.sort((a, b) => {
const ma = a.dates.filter(Boolean).map(x => x.getTime()).sort()[0], mb = b.dates.filter(Boolean).map(x => x.getTime()).sort()[0];
return mb - ma;
})[0];
take("checkin", d, "날짜 열 중 가장 늦은 쪽(예약일 제외) — 확인 필요");
out.checkin.low = true;
}
}
if (roles.includes("cancel") && !has("cancel")) {
const p = free().filter(p => p.text > .8 && p.card <= 12 && p.strs.some(s => /취소|cancel|확정|confirm|완료|변경|정상|예약/i.test(s))).sort((a, b) => a.card - b.card)[0];
if (p) take("cancel", p, "예약 상태 값(확정·취소 등)");
}
if (roles.includes("branch") && !has("branch")) {
const p = free().filter(p => p.strs.filter(s => /SOKCHO|속초|강남|서초|대구|송도|지점|branch/i.test(s)).length / Math.max(p.n, 1) > .5).sort((a, b) => a.card - b.card)[0];
if (p) take("branch", p, "지점명 값");
}
if (roles.includes("phone") && !has("phone")) {
const p = free().filter(p => p.phone > .5)[0];
if (p) take("phone", p, "전화번호 형태");
}
if (roles.includes("name") && !has("name")) {
const p = free().filter(p => p.nameL > .7 && p.chan < .2 && p.uniq > .4 && p.email < .1 && p.card > 2).sort((a, b) => a.c - b.c)[0];
if (p) take("name", p, "사람 이름 형태");
}
return out;
}

function ciPreparePlatform(entry) {
entry.ciReport = null;
const wb = entry.wb;
if (!wb) return;
const ws = wb.Sheets[wb.SheetNames[0]];
if (!ws || !ws["!ref"]) return;
const range0 = XLSX.utils.decode_range(ws["!ref"]);
const fh = findHeaderRow(ws, range0);
if (detectChannel(fh.rowVals) && !entry.ciForcedChannel) return;
let headerRow = ciFindHeaderRow(ws).headerRow;
const headerInferred = headerRow !== fh.r;
const prof = ciProfile(ws, range0, headerRow, 1500);
if (!prof.dataRows.length) return;
const headersNorm = prof.cols.map(p => ciNormHeader(p.header));
let channel = entry.ciForcedChannel || null, how = channel ? "직접 지정" : "";
if (!channel) {
let best = null;
Object.entries(CHANNEL_DEFS).forEach(([ch, def]) => {
const hit = def.signature.filter(s => headersNorm.includes(ciNormHeader(s))).length;
if (hit === def.signature.length && (!best || hit > best.hit)) best = {
ch: ch,
hit: hit
};
});
if (best) {
channel = best.ch;
how = "비슷한 헤더 이름";
}
}
if (!channel) {
const f = CI_CHANNEL_FILE_HINTS.find(([re]) => re.test(entry.file ? entry.file.name : ""));
if (f) {
channel = f[1];
how = `파일명("${entry.file.name}")`;
}
}
if (!channel) {
const txt = prof.cols.map(p => p.strs.slice(0, 50).join(" ")).join(" ");
const f = CI_CHANNEL_FILE_HINTS.find(([re]) => re.test(txt));
if (f) {
channel = f[1];
how = "파일 내용 속 채널명";
}
}
const items = [], warnings = [];
if (!channel) {
const g = ciPlatformContent(prof, {
resNoCols: [ "예약번호" ],
amountCol: "금액",
checkinCol: "체크인",
cancelCol: "상태",
nameCol: "예약자",
signature: []
}, {});
const hdr = c => {
const p = prof.cols.find(x => x.c === c);
return p ? p.header : null;
};
if (headerRow < 0 || Object.values(g).some(o => !hdr(o.c))) {
const labels = {};
prof.cols.forEach(p => {
if (!p.header) labels[p.c] = ciColLetter(p.c) + "열";
});
headerRow = ciApplyHeaders(ws, headerRow, labels, []);
}
const nh = c => {
const cell = ciCell(ws, headerRow, c);
return cell ? String(cell.v) : null;
};
entry.mapping = {
resNoCol: g.resNo ? nh(g.resNo.c) : null,
amountCol: g.amount ? nh(g.amount.c) : null,
checkinCol: g.checkin ? nh(g.checkin.c) : null,
cancelCol: g.cancel ? nh(g.cancel.c) : null,
nameCol: g.name ? nh(g.name.c) : null
};
entry.ciGuess = true;
Object.keys(g).forEach(k => items.push({
label: CI_ROLE_LABEL[k] || k,
col: ciColLetter(g[k].c) + "열",
header: prof.cols.find(p => p.c === g[k].c).header,
method: "content",
why: g[k].why
}));
warnings.push('채널을 판별하지 못했습니다 — 아래 "채널 지정"에서 채널을 고르면 그 채널 규칙(수수료 등)으로 다시 읽습니다. 지금은 내용으로 찾은 열로 임시 대조합니다.');
entry.ciReport = {
items: items,
warnings: warnings,
headerInferred: headerInferred
};
return;
}
const def = CHANNEL_DEFS[channel];
const roles = ciChannelRoles(def);
const taken = {};
const meth = {};
roles.forEach(r => {
const syn = r.names.map(ciNormHeader);
const p = prof.cols.find(x => x.n > 0 && !Object.values(taken).includes(x.c) && syn.includes(ciNormHeader(x.header)));
if (p) {
taken[r.role] = p.c;
meth[r.role] = r.names.includes(p.header) ? "name" : "loose";
}
});
const P = c => prof.cols.find(p => p.c === c);
if (taken.amount !== undefined && P(taken.amount).num < .5) {
delete taken.amount;
}
if (taken.resNo !== undefined && P(taken.resNo).id + P(taken.resNo).num < .5) {
delete taken.resNo;
}
if (taken.checkin !== undefined && P(taken.checkin).date < .5 && !def.checkinParser) {
delete taken.checkin;
}
[ [ "checkin", MM_CHECKIN_HDR_RE ], [ "checkout", MM_CHECKOUT_HDR_RE ] ].forEach(([role, re]) => {
if (taken[role] !== undefined || !roles.some(r => r.role === role)) return;
const p = prof.cols.find(x => x.n > 0 && !Object.values(taken).includes(x.c) && re.test(String(x.header || "").trim()) && x.date >= .5);
if (p) {
taken[role] = p.c;
meth[role] = "loose";
}
});
const found = ciPlatformContent(prof, def, taken);
const labels = {};
roles.forEach(r => {
const c = taken[r.role] !== undefined ? taken[r.role] : found[r.role] ? found[r.role].c : undefined;
if (c === undefined || !r.names.length) return;
labels[c] = r.names[0];
const m = taken[r.role] !== undefined ? meth[r.role] : "content";
items.push({
label: CI_ROLE_LABEL[r.role] || r.role,
col: ciColLetter(c) + "열",
header: P(c).header,
method: m,
why: m === "content" ? found[r.role].why : m === "loose" ? `비슷한 이름("${P(c).header}")` : "헤더 이름 일치"
});
if (found[r.role] && found[r.role].low) warnings.push(`${CI_ROLE_LABEL[r.role]}을(를) ${ciColLetter(c)}열로 읽었지만 확신이 낮습니다 — ${found[r.role].why}.`);
});
const reserved = [].concat(...roles.map(r => r.names));
headerRow = ciApplyHeaders(ws, headerRow, labels, reserved);
const hdrNow = (() => {
const rg = XLSX.utils.decode_range(ws["!ref"]);
const a = [];
for (let c = rg.s.c; c <= rg.e.c; c++) {
const cell = ciCell(ws, headerRow, c);
a.push(cell ? cell.v : null);
}
return a;
})();
def.signature.forEach(s => {
if (!hdrNow.includes(s)) ciAddColumn(ws, headerRow, s, () => null);
});
const missReq = roles.filter(r => r.required && !items.some(i => i.label === CI_ROLE_LABEL[r.role]));
if (missReq.length) warnings.push(`${channel} 파일에서 ${missReq.map(r => CI_ROLE_LABEL[r.role]).join(", ")} 열을 찾지 못했습니다 — 대조 결과가 비어 있을 수 있습니다.`);
items.unshift({
label: "채널",
col: channel,
header: "",
method: how === "직접 지정" ? "user" : how === "비슷한 헤더 이름" ? "loose" : "content",
why: how
});
entry.ciChannel = channel;
entry.ciReport = {
items: items,
warnings: warnings,
headerInferred: headerInferred
};
}

function ciLocateMatrix(ws) {
if (!ws || !ws["!ref"]) return null;
const range = XLSX.utils.decode_range(ws["!ref"]);
let dateRow = -1, dateCount = 0;
for (let r = range.s.r; r <= Math.min(range.s.r + 20, range.e.r); r++) {
let n = 0;
for (let c = range.s.c; c <= Math.min(range.e.c, 800); c++) {
if (looksLikeDateCell(ciCell(ws, r, c))) n++;
}
if (n > dateCount) {
dateCount = n;
dateRow = r;
}
}
if (dateRow < 0) return null;
let firstDateCol = -1;
for (let c = range.s.c; c <= range.e.c; c++) {
if (looksLikeDateCell(ciCell(ws, dateRow, c))) {
firstDateCol = c;
break;
}
}
let roomCol = -1, roomCount = 0;
for (let c = range.s.c; c < firstDateCol; c++) {
const seen = new Set;
let n = 0;
for (let r = dateRow + 1; r <= Math.min(range.e.r, dateRow + 600); r++) {
const cell = ciCell(ws, r, c);
if (!cell || ciBlank(cell.v)) continue;
const k = typeof cell.v === "number" ? cell.v : /^\s*\d{3,4}\s*$/.test(String(cell.v)) ? parseInt(cell.v, 10) : NaN;
if (Number.isInteger(k) && k >= 100 && k <= 9999 && !seen.has(k)) {
seen.add(k);
n++;
}
}
if (n > roomCount) {
roomCount = n;
roomCol = c;
}
}
return {
dateRow: dateRow,
dateCount: dateCount,
firstDateCol: firstDateCol,
roomCol: roomCol,
roomCount: roomCount,
range: range
};
}

function v3dAddDays(ds, n) {
const t = excelSerialToDate(ds);
return t ? fmtDate(new Date(t.getTime() + n * 864e5)) : ds;
}

const PLATFORM_COLORS_DEFAULT = {
"네이버": "#6AA84F",
"에어비앤비": "#B6D7A8",
"야놀자": "#FFFF00",
"여기어때": "#EAD1DC",
"아고다": "#EA9999",
"익스피디아": "#F6B26B",
"부킹닷컴": "#6D9EEB",
"트립닷컴": "#45818E",
"스테이션": "#00FFFF",
"링크페이": "#00FFFF",
"디다트래블": "#8E7CC3",
"다다트래블": "#8E7CC3",
"트립토파즈": "#B45F06",
"쿠팡": "#980000",
"현장결제": "#999999",
"소유주": "#A64D79",
B2B: "#9900FF",
VIP: "#00FF00",
"기타비용": "#4A86E8"
};

let sheetPlatformColors = null;

function readPlatformColors(bytes) {
const names = XLSX.read(bytes, {
type: "array",
bookSheets: true
}).SheetNames;
const nm = names.find(n => /플랫폼\s*색상/.test(String(n)));
if (!nm) return null;
const ws = XLSX.read(bytes, {
type: "array",
sheets: [ nm ],
cellStyles: true
}).Sheets[nm];
if (!ws || !ws["!ref"]) return null;
const rg = XLSX.utils.decode_range(ws["!ref"]);
const out = {};
for (let r = rg.s.r; r <= Math.min(rg.e.r, rg.s.r + 200); r++) {
for (let c = rg.s.c; c <= Math.min(rg.e.c, rg.s.c + 20); c++) {
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
if (!cell || typeof cell.v !== "string" || !cell.s || cell.s.patternType !== "solid" || !cell.s.fgColor || !cell.s.fgColor.rgb) continue;
const rgb = String(cell.s.fgColor.rgb).slice(-6);
if (!/^[0-9A-F]{6}$/i.test(rgb)) continue;
const label = cell.v.trim();
if (!label || label.length > 12) continue;
const left = c > rg.s.c ? ws[XLSX.utils.encode_cell({
r: r,
c: c - 1
})] : null;
const leftName = left && typeof left.v === "string" ? left.v.trim() : "";
if (!leftName || leftName.length > 12) continue;
if (label === "하드블럭") {
out[leftName + " 하드블럭"] = "#" + rgb;
continue;
}
if (!out[leftName]) out[leftName] = "#" + rgb;
if (!out[label]) out[label] = "#" + rgb;
}
}
return Object.keys(out).length >= 3 ? out : null;
}

function luhnOk(d) {
let sum = 0;
for (let i = 0; i < d.length; i++) {
let x = +d[d.length - 1 - i];
if (i % 2) {
x *= 2;
if (x > 9) x -= 9;
}
sum += x;
}
return d.length >= 13 && sum % 10 === 0;
}

const MM_LABEL = {
OK: "정상",
SPLIT_ERR: "월 경계 분할 오류",
AMT: "금액 차이",
SHEET_MISS: "시트 누락",
PLAT_MISS: "플랫폼 누락",
CANCEL: "취소/환불 차이",
INFO: "예약정보 불일치",
SET_DUP: "중복 정산",
SET_MISS: "정산 누락",
XSRC: "자료 간 불일치",
SPLIT: "월 경계 분할 검수 필요",
MANUAL: "수동 확인 필요",
LACK: "자료 부족",
ZERO: "0원 예약 확인"
};

const MM_ORDER = [ "SPLIT_ERR", "AMT", "SHEET_MISS", "PLAT_MISS", "CANCEL", "INFO", "SET_DUP", "SET_MISS", "XSRC", "SPLIT", "MANUAL", "LACK", "ZERO" ];

const MM_STAGE1 = new Set([ "AMT", "SHEET_MISS", "PLAT_MISS", "CANCEL", "INFO", "SET_DUP", "SET_MISS", "XSRC", "MANUAL" ]);

const MM_STAGE2 = new Set([ "SPLIT_ERR", "SPLIT" ]);

const MM_NON_PLATFORM = new Set([ "VIP", "현장결제" ]);

function mmIsErr(r) {
return r.status !== "OK" && r.status !== "LACK" && r.status !== "ZERO";
}

let mmSettleFiles = [];

let mmResult = null;

function mmD(v) {
if (!v) return "";
if (typeof v === "string") return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : fmtDate(excelSerialToDate(v));
return fmtDate(v);
}

function mmUtc(d) {
return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
}

function mmAdd(d, n) {
if (!d) return "";
return fmtDate(new Date(mmUtc(d) + n * 864e5));
}

function mmDays(a, b) {
return Math.round((mmUtc(b) - mmUtc(a)) / 864e5);
}

function mmMonLabel(mk, withYear) {
if (!mk) return "";
return (withYear ? mk.slice(0, 4) + "년 " : "") + +mk.slice(5, 7) + "월";
}

function mmWon(n) {
return n === null || n === undefined || isNaN(n) ? "—" : Math.round(n).toLocaleString();
}

function mmSigned(n) {
if (n === null || n === undefined || isNaN(n)) return "—";
const r = Math.round(n);
return (r > 0 ? "+" : "") + r.toLocaleString();
}

function mmChan(ch) {
if (!ch) return "";
return findChannelDef(ch) || ch;
}

function mmNormChannelText(s) {
if (s === null || s === undefined) return "";
const t = String(s);
for (const kw of CHANNEL_KEYWORDS) {
if (t.includes(kw)) return mmChan(kw);
}
const en = [ [ /agoda/i, "아고다" ], [ /expedia/i, "익스피디아" ], [ /booking/i, "부킹닷컴" ], [ /trip\.?com|ctrip/i, "트립닷컴" ], [ /yanolja|\bnol\b/i, "야놀자" ], [ /naver/i, "네이버" ], [ /goodchoice|yeogi/i, "여기어때" ], [ /triptopaz|\bttp\b/i, "트립토파즈" ], [ /station|uh\s*flat/i, "FLAT 자체예약" ] ];
const f = en.find(([re]) => re.test(t));
return f ? f[1] : t.trim();
}

let __mmIdx = null, __mmIdxSrc = null, __mmIdxSpans = null;

function mmSheetIndex() {
if (__mmIdx && __mmIdxSrc === sheetCells && __mmIdxSpans === sheetSpans) return __mmIdx;
const cells = [], tok = new Map, res = new Map;
const spanMap = new Map;
(sheetSpans || []).forEach(s => {
spanMap.set(s.room + "|" + s.ad, s);
});
(sheetCells || []).forEach((c, i) => {
const d = mmD(c.date);
if (!d) return;
const cmt = c.rawComment ? String(c.rawComment) : "";
const rawCh = c.channel || "";
const x = {
k: cells.length,
d: d,
room: c.room,
amt: Number(c.amount) || 0,
ch: mmChan(rawCh),
rawCh: rawCh,
res: c.reservationNo ? String(c.reservationNo) : "",
name: c.guestName || "",
nonOta: !!c.nonOta,
noCmt: c.noComment !== undefined ? !!c.noComment : !cmt.trim(),
cmt: cmt,
span: spanMap.get(c.room + "|" + d) || null
};
cells.push(x);
const ts = new Set;
(cmt.match(/[0-9A-Za-z]{6,}/g) || []).forEach(t => ts.add(normKey(t)));
(cmt.match(/\d{6,}/g) || []).forEach(t => ts.add(t));
if (x.res) {
const rk = normKey(x.res);
if (rk) {
ts.add(rk);
let a = res.get(rk);
if (!a) {
a = [];
res.set(rk, a);
}
a.push(x.k);
}
}
ts.forEach(t => {
if (t.length < 6) return;
let a = tok.get(t);
if (!a) {
a = [];
tok.set(t, a);
}
a.push(x.k);
});
});
const ds = sheetDates && sheetDates.length ? sheetDates.map(mmD).filter(Boolean).sort() : cells.map(c => c.d).sort();
__mmIdx = {
cells: cells,
tok: tok,
res: res,
from: ds[0] || "",
to: ds[ds.length - 1] || ""
};
__mmIdxSrc = sheetCells;
__mmIdxSpans = sheetSpans;
return __mmIdx;
}

function mmBuildUnits() {
const ready = platformFilesData.filter(e => !e.needsPassword && Array.isArray(e.rows));
const groups = new Map, files = [], seenSig = new Map;
let dupAcrossFiles = 0;
ready.forEach(e => {
const ch = e.channelType || "(미인식 채널)";
const fname = e.file ? e.file.name : "(파일)";
let from = "", to = "", withCo = 0;
e.rows.forEach(r => {
if (r.checkin) {
if (!from || r.checkin < from) from = r.checkin;
if (!to || r.checkin > to) to = r.checkin;
}
if (r.checkout) withCo++;
const nk = normKey(r.resNoFull) || normKey(r.resNo);
if (!nk) return;
const key = ch + "|" + nk;
const sig = key + "|" + r.checkin + "|" + r.checkout + "|" + r.amount + "|" + (r.cancelled ? 1 : 0);
if (seenSig.has(sig) && seenSig.get(sig) !== e.id) {
dupAcrossFiles++;
return;
}
seenSig.set(sig, e.id);
let g = groups.get(key);
if (!g) {
g = {
key: key,
ch: ch,
files: new Set,
rows: []
};
groups.set(key, g);
}
g.files.add(fname);
g.rows.push(Object.assign({
__file: fname
}, r));
});
const minCo = e.rows.map(r => r.checkout).filter(Boolean).sort()[0];
const effFrom = minCo && mmAdd(minCo, -1) > from ? mmAdd(minCo, -1) : from;
files.push({
id: e.id,
name: fname,
ch: ch,
rows: e.rows.length,
from: effFrom,
rawFrom: from,
to: to,
withCo: withCo
});
});
const units = [];
groups.forEach(g => {
const act = g.rows.filter(r => !r.cancelled);
const use = act.length ? act : g.rows;
const u = {
key: g.key,
ch: g.ch,
files: [ ...g.files ],
rows: use,
allRows: g.rows,
cancelled: !act.length
};
u.resNo = use[0].resNoFull || use[0].resNo;
u.name = use.map(r => r.name).filter(Boolean)[0] || "";
u.checkin = use.map(r => r.checkin).filter(Boolean).sort()[0] || "";
const cos = use.map(r => r.checkout).filter(Boolean).sort();
u.checkout = cos.length ? cos[cos.length - 1] : "";
u.amountKnown = use.some(r => r.amount !== null && r.amount !== undefined);
u.amount = use.reduce((s, r) => s + (Number(r.amount) || 0), 0);
u.rawAmount = use.reduce((s, r) => s + (Number(r.rawAmount) || 0), 0);
u.feePct = use[0].feePct;
u.pct = use.some(r => r.feeDerived === "pct");
u.pctEps = u.pct ? Math.max(2, Math.ceil(Math.abs(u.rawAmount || u.amount || 0) * 2e-4)) : 0;
const ids = new Set;
g.rows.forEach(r => {
[ r.resNo, r.resNoFull ].concat(r.altIds || []).forEach(v => {
if (v === null || v === undefined) return;
const s = String(v);
const k = normKey(s);
if (k) ids.add(k);
if (s.includes("-")) s.split("-").forEach(p => {
const pk = normKey(p);
if (pk && pk.length >= 4) ids.add(pk);
});
});
});
u.ids = [ ...ids ];
units.push(u);
});
return {
units: units,
files: files,
dupAcrossFiles: dupAcrossFiles
};
}

function mmMatch(idx, units) {
const claims = new Map;
units.forEach(u => {
u.stray = [];
});
units.forEach((u, ui) => {
const lo = u.checkin ? mmAdd(u.checkin, -3) : "";
const hi = u.checkout ? mmAdd(u.checkout, 2) : u.checkin ? mmAdd(u.checkin, 30) : "";
const cand = new Set;
u.ids.forEach(id => {
if (id.length >= 6) (idx.tok.get(id) || []).forEach(k => cand.add(k)); else (idx.res.get(id) || []).forEach(k => {
const cc = idx.cells[k];
if (cc.ch === u.ch || !cc.ch) cand.add(k);
});
});
cand.forEach(k => {
const c = idx.cells[k];
if (MM_NON_PLATFORM.has(c.ch) && c.ch !== u.ch) return;
if (lo && (c.d < lo || c.d > hi)) {
if (Math.abs(mmDays(u.checkin, c.d)) <= 120) u.stray.push(c);
return;
}
const score = (c.ch && c.ch !== u.ch ? 1e3 : 0) + (u.checkin ? Math.abs(mmDays(u.checkin, c.d)) : 0) + (u.cancelled ? 500 : 0) - (Math.abs(c.amt - u.amount) <= 2 && u.amount ? .25 : 0) - (c.res && u.ids.includes(normKey(c.res)) ? .5 : 0);
const cur = claims.get(k);
if (!cur || score < cur.score) claims.set(k, {
ui: ui,
score: score
});
});
});
const owned = new Set;
claims.forEach(v => owned.add(v.ui));
units.forEach((u, ui) => {
if (owned.has(ui) || u.cancelled || !u.checkin) return;
const lo = mmAdd(u.checkin, -1), hi = u.checkout ? mmAdd(u.checkout, -1) : u.checkin;
u.ids.forEach(id => {
if (id.length >= 6) return;
(idx.res.get(id) || []).forEach(k => {
if (claims.has(k)) return;
const c = idx.cells[k];
if (MM_NON_PLATFORM.has(c.ch) || c.d < lo || c.d > hi) return;
claims.set(k, {
ui: ui,
score: 9997
});
});
});
});
mmSecondPass(idx, units, claims);
units.forEach(u => {
u.cells = [];
});
claims.forEach((v, k) => units[v.ui].cells.push(idx.cells[k]));
const noNumByRoom = new Map;
idx.cells.forEach(c => {
if (c.res || c.noCmt || claims.has(c.k) || !(c.amt > 0) || !c.ch) return;
const rk = String(c.room);
let a = noNumByRoom.get(rk);
if (!a) {
a = [];
noNumByRoom.set(rk, a);
}
a.push(c);
});
units.forEach((u, ui) => {
if (u.cancelled || !u.checkin || !u.checkout || !u.cells.length) return;
new Set(u.cells.map(c => String(c.room))).forEach(rk => (noNumByRoom.get(rk) || []).forEach(c => {
if (claims.has(c.k) || c.ch !== u.ch || !(c.d > u.checkin && c.d < u.checkout)) return;
claims.set(c.k, {
ui: ui,
score: 9996
});
u.cells.push(c);
u.attachedNoNum = (u.attachedNoNum || 0) + 1;
}));
});
const ncByRoom = new Map;
idx.cells.forEach(c => {
if (!c.noCmt || claims.has(c.k) || !(c.amt > 0)) return;
const rk = String(c.room);
let a = ncByRoom.get(rk);
if (!a) {
a = [];
ncByRoom.set(rk, a);
}
a.push(c);
});
units.forEach((u, ui) => {
if (u.cancelled || !u.checkin || !u.checkout || !u.cells.length || !(u.amount > 0)) return;
const rooms = new Set(u.cells.map(c => String(c.room)));
if (rooms.size !== 1) return;
const sum0 = u.cells.reduce((a, c) => a + c.amt, 0);
const eps = Math.max(1, u.pctEps || 0);
if (Math.abs(sum0 - u.amount) <= eps) return;
const add = (ncByRoom.get([ ...rooms ][0]) || []).filter(c => !claims.has(c.k) && c.d > u.checkin && c.d < u.checkout);
if (!add.length) return;
if (Math.abs(sum0 + add.reduce((a, c) => a + c.amt, 0) - u.amount) > eps * (1 + add.length)) return;
add.forEach(c => {
claims.set(c.k, {
ui: ui,
score: 9995
});
u.cells.push(c);
});
u.attachedNoCmt = add.length;
});
units.forEach(u => {
u.cells.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.room - b.room);
u.stray = u.stray.filter(c => !claims.has(c.k));
});
return claims;
}

function mmNameKeys(name) {
const n = String(name || "").toLowerCase().replace(/[^a-z가-힣]/g, " ").trim();
if (!n || /\*/.test(String(name))) return [];
const parts = n.split(/\s+/).filter(Boolean);
const out = new Set([ parts.join("") ]);
if (parts.length > 1) out.add(parts.slice().reverse().join(""));
return [ ...out ].filter(k => k.length >= 3 || /[가-힣]/.test(k) && k.length >= 2);
}

function mmSecondPass(idx, units, claims) {
const byDate = new Map;
idx.cells.forEach(c => {
if (c.noCmt || MM_NON_PLATFORM.has(c.ch)) return;
let a = byDate.get(c.d);
if (!a) {
a = [];
byDate.set(c.d, a);
}
a.push(c);
});
const isCode = r => {
const k = normKey(r);
const a = idx.tok.get(k) || idx.res.get(k);
return !!(a && a.length > 8);
};
const claimedSum = new Map, hasCells = new Set;
claims.forEach((v, k) => {
hasCells.add(v.ui);
claimedSum.set(v.ui, (claimedSum.get(v.ui) || 0) + idx.cells[k].amt);
});
const order = units.map((u, ui) => ui).filter(ui => !units[ui].cancelled && !hasCells.has(ui) && units[ui].checkin).sort((a, b) => units[a].checkin < units[b].checkin ? -1 : 1);
const headOf = c => c.cmt.replace(/\s+/g, " ").trim().slice(0, 80);
order.forEach(ui => {
const u = units[ui];
const names = [].concat(...u.rows.map(r => mmNameKeys(r.name)));
const phones = u.rows.map(r => String(r.phone || "").replace(/\D/g, "")).filter(p => p.length >= 8).map(p => p.slice(-8));
const tol = (u.pctEps || 0) + 1;
const takeable = c => {
const cl = claims.get(c.k);
if (!cl) return {
ok: true,
prev: null
};
const v = units[cl.ui];
if (v.cancelled) return {
ok: true,
prev: v
};
const sum = claimedSum.get(cl.ui) || 0;
if (v.amount && sum > v.amount + 1 && Math.abs(sum - c.amt - v.amount) <= (v.pctEps || 0) + 1) return {
ok: true,
prev: v,
over: true
};
return {
ok: false
};
};
const opts = [];
[ -1, 0, 1 ].forEach(off => {
const pool = (byDate.get(mmAdd(u.checkin, off)) || []).filter(c => (!c.ch || c.ch === u.ch) && (!c.nonOta || u.ch === "FLAT 자체예약"));
const groups = new Map;
pool.forEach(c => {
const t = takeable(c);
if (!t.ok) return;
const h = headOf(c);
let g = groups.get(h);
if (!g) {
g = [];
groups.set(h, g);
}
g.push({
c: c,
t: t
});
});
groups.forEach(g => {
g.forEach(x => opts.push({
cells: [ x.c ],
prevs: [ x.t ],
off: off
}));
if (g.length > 1 && g.length <= 6) opts.push({
cells: g.map(x => x.c),
prevs: g.map(x => x.t),
off: off,
group: true
});
});
});
if (!opts.length) return;
opts.forEach(o => {
const flat = o.cells.map(c => c.cmt.toLowerCase().replace(/[^a-z가-힣]/g, "") + "|" + String(c.name || "").toLowerCase().replace(/[^a-z가-힣]/g, "")).join("|");
const digits = o.cells.map(c => c.cmt.replace(/\D/g, "")).join("|");
o.amt = o.cells.reduce((s, c) => s + c.amt, 0);
o.nameHit = names.some(k => flat.includes(k));
o.phoneHit = phones.some(p => digits.includes(p));
o.amtHit = u.amount > 0 && Math.abs(o.amt - u.amount) <= tol + o.cells.length - 1;
o.score = (o.nameHit ? 2 : 0) + (o.phoneHit ? 2 : 0) + (o.amtHit ? 1 : 0) + (o.off === 0 ? .5 : 0) - (o.group && !o.amtHit ? 1 : 0);
});
opts.sort((a, b) => b.score - a.score || b.amtHit - a.amtHit);
let best = opts[0];
if (opts[1] && opts[1].score === best.score && !best.group) {
const grp = opts.find(o => o.group && (o.nameHit || o.phoneHit) && o.cells.includes(best.cells[0]) && o.cells.includes(opts[1].cells[0]));
if (grp) best = grp;
}
const strong = best.nameHit || best.phoneHit;
const amtOnly = !strong && best.amtHit && best.off === 0 && opts.filter(x => x.amtHit && x.off === 0 && x.score === best.score).length === 1;
if (!strong && !amtOnly) return;
if (strong && opts.some(o => o !== best && o.score >= best.score && !o.cells.every(c => best.cells.includes(c)))) return;
if (best.prevs.some(t => t.over) && !best.amtHit) return;
const numsInCells = [ ...new Set(best.cells.map(c => c.res).filter(r => r && !isCode(r))) ];
if (numsInCells.length && !strong) return;
const how = [ best.nameHit ? "예약자명" : "", best.phoneHit ? "연락처" : "", best.amtHit ? "금액" : "", "날짜" ].filter(Boolean).join("·") + (best.group ? ` (같은 코멘트 ${best.cells.length}개 객실 합산)` : "");
const take = best.cells.slice();
if (u.checkout) {
best.cells.forEach(b => {
const head = headOf(b);
idx.cells.forEach(c => {
if (!take.includes(c) && c.room === b.room && c.d > b.d && c.d < u.checkout && headOf(c) === head && !claims.has(c.k)) take.push(c);
});
});
}
const prevs = [];
take.forEach(c => {
const cl = claims.get(c.k);
if (cl) {
claimedSum.set(cl.ui, (claimedSum.get(cl.ui) || 0) - c.amt);
const v = units[cl.ui];
if (!prevs.includes(v)) prevs.push(v);
}
claims.set(c.k, {
ui: ui,
score: 9999
});
claimedSum.set(ui, (claimedSum.get(ui) || 0) + c.amt);
});
const sheetRes = [ ...new Set(take.map(c => c.res).filter(r => r && !isCode(r))) ];
const kind = sheetRes.length ? "diff" : strong ? "nonum" : "weak";
u.secondPass = {
how: how,
kind: kind,
prev: prevs.map(v => v.resNo + (v.cancelled ? "(취소된 예약)" : "(다른 예약)")).join(", "),
sheetRes: sheetRes.join(", ")
};
prevs.forEach(v => {
if (!v.cancelled) v.gaveAway = (v.gaveAway || []).concat(take.map(c => c.d.slice(5) + " " + c.room + "호"));
});
});
}

const MM_RATE_LINE = /^[ \t]*(\d{4})[ \t]*[-./년][ \t]*(\d{1,2})[ \t]*[-./월][ \t]*(\d{1,2})[ \t]*일?\.?[ \t]*(?:\([^)\n]*\))?[ \t]*\t[ \t]*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{4,})(?:\.\d+)?(?=[ \t]|$)/gm;

function mmDayRates(cells) {
const m = {};
let conflict = false;
cells.forEach(c => {
if (!c.cmt) return;
MM_RATE_LINE.lastIndex = 0;
let x;
const seen = {};
while (x = MM_RATE_LINE.exec(c.cmt)) {
const d = `${x[1]}-${String(x[2]).padStart(2, "0")}-${String(x[3]).padStart(2, "0")}`;
const v = Number(String(x[4]).replace(/,/g, ""));
if (!(v >= 1e3)) continue;
if (seen[d] !== undefined) continue;
seen[d] = v;
}
Object.keys(seen).forEach(d => {
if (m[d] !== undefined && m[d] !== seen[d]) conflict = true;
if (m[d] === undefined) m[d] = seen[d];
});
});
return {
rates: m,
conflict: conflict
};
}

function mmNightsOf(u) {
if (!u.checkin || !u.checkout) return null;
const n = mmDays(u.checkin, u.checkout);
if (!(n > 0) || n > 120) return null;
const a = [];
for (let i = 0; i < n; i++) a.push(mmAdd(u.checkin, i));
return a;
}

const MM_SET_ID_RE = /예약\s*(번호|id|코드|관리번호)|예약id|booking\s*(id|number|no|reference)|reservation\s*(id|number|no)?|confirmation|확인\s*번호|확정\s*번호|주문\s*번호|order\s*(id|no|number)|itinerary|ttp/i;

const MM_SET_AMT_RE = /정산\s*(금액|액|예정\s*금액|예정액|대상\s*금액)?$|지급\s*(금액|액|예정\s*금액)|payout|송금\s*(액|금액)|net\s*(amount|payable|revenue|payout)|정산가|입금\s*(액|금액)|실\s*지급|amount\s*paid/i;

const MM_SET_CH_RE = /^(채널|판매\s*채널|플랫폼|거래처|채널명|channel|ota|source|판매처)$/i;

const MM_SET_DATE_RE = /(정산|지급|입금|송금|payout|paid|settle).*(일|일자|날짜|월|date|month)/i;

function mmParseSettle(entry) {
const ws = entry.wb.Sheets[entry.sheetName || entry.wb.SheetNames[0]];
if (!ws || !ws["!ref"]) {
entry.rows = [];
entry.err = "빈 시트입니다.";
return;
}
const range = XLSX.utils.decode_range(ws["!ref"]);
let hr = range.s.r, rowVals = [], best = -1;
for (let r = range.s.r; r <= Math.min(range.s.r + 9, range.e.r); r++) {
const vals = [];
let n = 0;
for (let c = range.s.c; c <= range.e.c; c++) {
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
const v = cell ? cell.v : null;
vals.push(v);
if (typeof v === "string" && v.trim() && !/^[0-9\s,.\-]+$/.test(v)) n++;
}
if (n >= 2 && n > best) {
best = n;
hr = r;
rowVals = vals;
}
}
const headers = rowVals.map(h => h === null || h === undefined ? "" : String(h).trim());
entry.headers = headers;
entry.headerRow = hr;
const known = detectChannel(rowVals);
const def = known ? CHANNEL_DEFS[known] : null;
if (!entry.map) {
const idCols = [];
headers.forEach((h, i) => {
if (h && MM_SET_ID_RE.test(h) && !MM_SET_AMT_RE.test(h)) idCols.push(i);
});
if (def) [].concat(def.resNoCols || [], def.altIdCols || []).forEach(n => {
const i = headers.indexOf(n);
if (i >= 0 && !idCols.includes(i)) idCols.push(i);
});
let amt = headers.findIndex(h => h && /정산/.test(h) && MM_SET_AMT_RE.test(h));
if (amt < 0) amt = headers.findIndex(h => h && MM_SET_AMT_RE.test(h));
if (amt < 0 && def) {
const ac = [].concat(def.amountCol);
for (const n of ac) {
const i = headers.indexOf(n);
if (i >= 0) {
amt = i;
break;
}
}
}
if (amt < 0) amt = headers.findIndex(h => h && /입금가|금액|amount|total/i.test(h));
const chCol = headers.findIndex(h => h && MM_SET_CH_RE.test(h));
const dateCol = headers.findIndex(h => h && MM_SET_DATE_RE.test(h) && !MM_SET_AMT_RE.test(h));
entry.map = {
idCols: idCols,
amt: amt,
chCol: chCol,
dateCol: dateCol,
auto: true
};
}
const hint = CI_CHANNEL_FILE_HINTS.find(([re]) => re.test(entry.name || ""));
entry.autoCh = known || (hint ? hint[1] : "");
const fileCh = entry.forceCh !== undefined && entry.forceCh !== null ? entry.forceCh : entry.autoCh;
entry.fileCh = fileCh;
const m = entry.map, rows = [];
let skippedNoId = 0, skippedNoAmt = 0;
for (let r = hr + 1; r <= range.e.r; r++) {
const v = c => {
if (c === undefined || c < 0) return null;
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
return cell ? cell.v : null;
};
const ids = new Set, rawIds = [];
m.idCols.forEach(c => {
const x = v(c);
if (x === null || x === undefined) return;
const s = String(x).trim();
if (!s || s === "-") return;
rawIds.push(s);
const k = normKey(s);
if (k) ids.add(k);
if (s.includes("-")) s.split("-").forEach(p => {
const pk = normKey(p);
if (pk && pk.length >= 4) ids.add(pk);
});
});
const amount = parseAmount(v(m.amt));
if (!ids.size) {
if (amount !== null) skippedNoId++;
continue;
}
if (amount === null) {
skippedNoAmt++;
continue;
}
const ch = m.chCol >= 0 ? mmNormChannelText(v(m.chCol)) : fileCh;
const dv = m.dateCol >= 0 ? v(m.dateCol) : null;
rows.push({
ids: [ ...ids ],
rawId: rawIds[0] || "",
amount: amount,
ch: ch || "",
date: dv !== null ? mmD(dv) || String(dv) : "",
file: entry.name,
r: r + 1
});
}
entry.rows = rows;
entry.skippedNoId = skippedNoId;
entry.skippedNoAmt = skippedNoAmt;
entry.err = "";
if (!m.idCols.length) entry.err = "예약번호 열을 찾지 못했습니다 — 아래에서 직접 골라주세요."; else if (m.amt < 0) entry.err = "정산 금액 열을 찾지 못했습니다 — 아래에서 직접 골라주세요.";
}

function mmSettleIndex() {
const idx = new Map;
mmSettleFiles.forEach(f => (f.rows || []).forEach(r => r.ids.forEach(id => {
let a = idx.get(id);
if (!a) {
a = [];
idx.set(id, a);
}
if (!a.includes(r)) a.push(r);
})));
return idx;
}

function mmRun(M, userTol) {
const idx = mmSheetIndex();
const {units: units, files: files, dupAcrossFiles: dupAcrossFiles} = mmBuildUnits();
mmMatch(idx, units);
const settleIdx = mmSettleIndex();
const settleOn = mmSettleFiles.some(f => (f.rows || []).length);
const fileByCh = {};
const exportEdge = platExportEdge([].concat(...platformFilesData.filter(e => !e.needsPassword && Array.isArray(e.rows) && e.channelType).map(e => e.rows.map(r => ({
ch: e.channelType,
no: r.resNo || r.resNoFull
})))));
files.forEach(f => {
const a = fileByCh[f.ch] || (fileByCh[f.ch] = {
from: "",
to: "",
names: []
});
if (f.from && (!a.from || f.from < a.from)) a.from = f.from;
if (f.to && (!a.to || f.to > a.to)) a.to = f.to;
a.names.push(f.name);
});
const mStart = M + "-01";
const mEnd = mmAdd(fmtDate(new Date(Date.UTC(+M.slice(0, 4), +M.slice(5, 7), 1))), -1);
const inM = d => d && d.slice(0, 7) === M;
const rows = [];
const claimed = new Set;
units.forEach(u => u.cells.forEach(c => claimed.add(c.k)));
const settleChans = new Set;
if (settleOn) {
mmSettleFiles.forEach(f => (f.rows || []).forEach(r => {
if (r.ch) settleChans.add(r.ch);
}));
units.forEach(u => {
if (u.ids.some(id => (settleIdx.get(id) || []).some(r => !r.ch))) settleChans.add(u.ch);
});
}
units.forEach(u => {
const nights = mmNightsOf(u);
const cells = u.cells;
const cellInM = cells.some(c => inM(c.d));
const nightInM = nights ? nights.some(inM) : inM(u.checkin);
if (!cellInM && !nightInM) return;
const P = u.cancelled ? 0 : u.amount;
const S = {};
let Stot = 0;
cells.forEach(c => {
const mk = c.d.slice(0, 7);
S[mk] = (S[mk] || 0) + c.amt;
Stot += c.amt;
});
if (u.cancelled && !Stot) return;
const monthsN = {};
if (nights) nights.forEach(d => {
const mk = d.slice(0, 7);
monthsN[mk] = (monthsN[mk] || 0) + 1;
});
const sheetMonths = Object.keys(S).filter(mk => S[mk] !== 0 || cells.some(c => c.d.slice(0, 7) === mk));
const stayMonths = Object.keys(monthsN).sort();
const boundary = nights ? stayMonths.length > 1 : new Set(sheetMonths).size > 1;
const boundaryMonths = [ ...new Set(stayMonths.concat(sheetMonths)) ].sort();
const C = {};
let basis = "none", rateNote = "";
if (u.cancelled) {
basis = "cancel";
} else if (nights) {
const {rates: rates, conflict: conflict} = mmDayRates(cells);
const have = nights.filter(d => rates[d] !== undefined);
const rsum = have.reduce((s, d) => s + rates[d], 0);
if (!conflict && have.length === nights.length && Math.abs(rsum - P) <= Math.max(2, nights.length)) {
basis = "rates";
nights.forEach(d => {
const mk = d.slice(0, 7);
C[mk] = (C[mk] || 0) + rates[d];
});
const lastMk = nights[nights.length - 1].slice(0, 7);
C[lastMk] += P - rsum;
} else {
basis = "even";
if (have.length) rateNote = `코멘트에 일자별 요금 ${have.length}일분(합계 ${mmWon(rsum)}원)이 있으나 ${conflict ? "같은 날짜 금액이 서로 달라" : have.length !== nights.length ? "숙박일과 맞지 않아" : "플랫폼 총액과 달라"} 계산에 쓰지 않음`;
let acc = 0;
stayMonths.forEach((mk, i) => {
const v = i === stayMonths.length - 1 ? P - acc : Math.round(P * monthsN[mk] / nights.length);
C[mk] = v;
acc += v;
});
}
} else {
basis = "noco";
C[(u.checkin || mStart).slice(0, 7)] = P;
}
const cellsInM = cells.filter(c => inM(c.d)).length;
const tolU = userTol + (u.pctEps || 0) + Math.max(0, cells.length - 1);
const tolM = userTol + (u.pctEps || 0) + (boundary ? 1 : 0) + Math.max(0, cellsInM - 1);
const S_M = S[M] || 0, C_M = C[M] || 0;
let X = null, X_M = null;
const setRows = [];
const covered = settleOn && settleChans.has(u.ch);
if (covered) {
u.ids.forEach(id => (settleIdx.get(id) || []).forEach(r => {
if (!setRows.includes(r) && (!r.ch || r.ch === u.ch)) setRows.push(r);
}));
X = setRows.reduce((s, r) => s + r.amount, 0);
X_M = P ? Math.round(X * (C_M / P)) : inM(u.checkin) ? X : 0;
if (!setRows.length) {
X = null;
X_M = null;
}
}
const issues = [], notes = [];
const add = (code, msg) => issues.push({
code: code,
msg: msg
});
const rooms = [ ...new Set([].concat(...cells.map(c => c.span && c.span.rooms ? c.span.rooms : [ c.room ]))) ];
if (u.cancelled) {
if (Math.abs(Stot) > tolU) add("CANCEL", `플랫폼은 취소 상태인데 시트에 ${mmWon(Stot)}원 기입(${cells.map(c => c.d.slice(5) + " " + c.room + "호").join(", ")}) — 취소 위약금 매출이면 정상, 아니면 시트 정리 필요 (파일상 원금액 ${mmWon(u.amount)}원)`);
} else if (!cells.length) {
const outOfSheet = nights ? nights.some(d => d < idx.from || d > idx.to) : u.checkin < idx.from || u.checkin > idx.to;
if (outOfSheet) add("LACK", `예약표 기간(${idx.from}~${idx.to}) 밖의 숙박일이 있어 시트 기입 여부를 확인할 수 없음`); else if (!(P > 0)) add("ZERO", "0원 예약(소유주·무료 숙박 등) — 시트에서 이 예약번호가 적힌 칸을 못 찾음(텍스트 칸으로만 기입됐을 수 있음). 매출 금액 영향 없음"); else add("SHEET_MISS", `플랫폼에 있는 예약번호가 시트 코멘트 어디에도 없음(체크인 ${u.checkin || "?"} 전후 숙박 기간 확인)`);
} else {
if (u.secondPass) {
const sp = u.secondPass;
if (sp.kind === "diff") add("INFO", `시트 코멘트의 번호(${sp.sheetRes}${sp.prev ? " = " + sp.prev : ""})가 플랫폼 예약번호 ${u.resNo}와 달라 ${sp.how}로 연결 — 코멘트 예약번호 확인(오기입·재예약 전 번호·객실타입 코드 등)`); else if (sp.kind === "weak") add("MANUAL", `시트 코멘트에 예약번호가 없어 ${sp.how}만으로 연결 — 같은 예약인지 확인 필요`); else notes.push(`코멘트에 예약번호가 없어 ${sp.how}로 연결`);
}
if (u.attachedNoNum) notes.push(`예약번호 없이 채널명만 적힌 이어지는 칸 ${u.attachedNoNum}개를 같은 방·숙박 기간으로 연결`);
if (u.attachedNoCmt) notes.push(`코멘트 없이 금액만 적힌 이어지는 밤 칸 ${u.attachedNoCmt}개를 같은 방·숙박 기간으로 연결(합계가 플랫폼 총액과 맞을 때만)`);
const chs = [ ...new Set(cells.map(c => c.ch).filter(Boolean)) ].filter(ch => ch !== u.ch);
if (chs.length) add("INFO", `시트 채널 표기 "${chs.join("·")}" ↔ 플랫폼 파일 "${u.ch}"`);
const first = cells[0].d;
if (u.checkin && first !== u.checkin) add("INFO", `체크인 날짜 불일치 — 시트 ${first} ↔ 플랫폼 ${u.checkin}`);
if (u.checkout) {
const late = cells.filter(c => c.d >= u.checkout);
if (late.length) add("INFO", `체크아웃(${u.checkout}) 이후 날짜에 시트 기입: ${late.map(c => c.d.slice(5)).join(", ")}`);
}
if (u.checkout && cells.some(c => c.span && c.span.n > 1)) {
const sEnd = cells.reduce((mx, c) => {
const e = mmAdd(c.d, c.span ? c.span.n : 1);
return e > mx ? e : mx;
}, "");
if (sEnd && sEnd !== u.checkout) add("INFO", `시트 연박(병합) 표기는 ${first}~${sEnd} (${mmDays(first, sEnd)}박) ↔ 플랫폼 ${u.checkin}~${u.checkout} (${mmDays(u.checkin, u.checkout)}박)`);
}
if (u.gaveAway && u.gaveAway.length) add("INFO", `이 예약번호가 적힌 칸 중 ${u.gaveAway.join(", ")}은(는) 금액·예약자 기준으로 다른 예약에 연결함 — 다객실 코멘트 복사 여부 확인`);
const nightsOut = nights && nights.some(d => d < idx.from || d > idx.to);
if (Math.abs(Stot - P) > tolU) {
if (nightsOut) add("LACK", `예약표 기간(${idx.from}~${idx.to}) 밖 숙박일이 있어 시트 합계를 확정할 수 없음 — 시트 ${mmWon(Stot)}원 / 플랫폼 ${mmWon(P)}원`); else if (boundary) {
const d = Stot - P;
add("SPLIT_ERR", `월별 분할 합계 ${boundaryMonths.map(mk => mmMonLabel(mk) + " " + mmWon(S[mk] || 0)).join(" + ")} = ${mmWon(Stot)}원 ≠ 예약 총액 ${mmWon(P)}원 → ${mmWon(Math.abs(d))}원 ${d > 0 ? "초과(이중 계상 의심)" : "누락"}`);
} else {
const sameDay = cells.filter(c => c.d === cells[0].d);
let multi = sameDay.length > 1 && sameDay.filter(c => c.amt).length > 1 ? ` — 시트는 ${sameDay.map(c => c.room + "호").join("·")} ${sameDay.length}개 객실에 ${sameDay.every(c => c.res) ? "같은 예약번호로" : "같은 예약으로"} 각각 금액 기입(플랫폼 ${u.rows.length}행). 다객실 예약이면 나머지 객실의 예약번호 확인` : "";
if (multi && Stot < P) {
const per = sameDay[0].amt, need = per > 0 ? Math.round((P - Stot) / per) : 0;
if (need >= 1 && Math.abs(Stot + need * per - P) <= tolU) {
const cand = idx.cells.filter(c => c.noCmt && c.d === sameDay[0].d && c.amt === per && !claimed.has(c.k));
if (cand.length >= need) multi += ` — 같은 날 코멘트 없이 ${mmWon(per)}원만 적힌 칸(${cand.slice(0, 4).map(c => c.room + "호").join("·")}${cand.length > 4 ? " 등" : ""})이 빠진 객실일 수 있음`;
}
}
add("AMT", `시트 ${mmWon(Stot)}원 ↔ 플랫폼 입금가 ${mmWon(P)}원 (차이 ${mmSigned(Stot - P)}원)${multi}${u.ch === "부킹닷컴" ? " — 부킹닷컴은 예약건마다 실제 수수료율이 달라 계좌이체 명세로 재확인 필요" : ""}`);
}
}
}
if (boundary && !u.cancelled && cells.length) {
const crossed = cells.filter(c => c.span && c.span.n > 1 && mmAdd(c.d, c.span.n - 1).slice(0, 7) !== c.d.slice(0, 7));
const totalsOk = Math.abs(Stot - P) <= tolU;
if (basis === "noco") {
add("MANUAL", "체크아웃 정보가 없어 월별 귀속을 계산할 수 없음 — 플랫폼 원자료에서 숙박일 확인 필요");
} else if (crossed.length && stayMonths.length > 1 && totalsOk) {
const c0 = crossed[0];
add("SPLIT_ERR", `월 경계 미분할 — ${c0.d} ${c0.room}호 한 칸(${c0.span.n}박 병합)에 ${mmWon(c0.amt)}원 전액 기입 → ${mmMonLabel(c0.d.slice(0, 7))} 매출에 다음 달 숙박분이 포함됨`);
} else if (totalsOk && stayMonths.length > 1 && new Set(sheetMonths.filter(mk => S[mk])).size === 1 && P > 0) {
const only = sheetMonths.filter(mk => S[mk])[0];
add("SPLIT_ERR", `월 경계 미분할 — 숙박은 ${stayMonths.map(mk => mmMonLabel(mk) + " " + monthsN[mk] + "박").join(" + ")}인데 시트는 ${mmMonLabel(only)}에 전액 ${mmWon(Stot)}원 기입`);
} else if (totalsOk) {
const bad = boundaryMonths.filter(mk => Math.abs((S[mk] || 0) - (C[mk] || 0)) > (mk === M ? tolM : tolU));
if (bad.length) {
const txt = bad.map(mk => `${mmMonLabel(mk)} 시트 ${mmWon(S[mk] || 0)} ↔ 계산 ${mmWon(C[mk] || 0)}`).join(", ");
if (basis === "rates") add("SPLIT_ERR", `일자별 입금가(코멘트 원자료) 기준 월 귀속과 다름 — ${txt}`); else add("SPLIT", `일자별 요금 자료가 없어 박수 균등 안분과 비교 — ${txt}. 날짜별 요금이 달랐다면 정상일 수 있으니 플랫폼 원자료로 확인`);
}
}
}
if (covered) {
if (u.cancelled) {
if (X && Math.abs(X) > tolU) add("CANCEL", `취소 예약인데 정산 자료에 ${mmWon(X)}원`);
} else if (!setRows.length) {
if (P > 0) add("SET_MISS", "정산 자료에 이 예약번호가 없음 — 지급 주기(정산월)가 다를 수 있음");
} else {
const pos = setRows.filter(r => r.amount > 0);
if (pos.length > 1 && X > P + tolU) add("SET_DUP", `같은 예약번호가 정산 자료에 ${pos.length}번 — 합계 ${mmWon(X)}원(플랫폼 ${mmWon(P)}원)`); else if (Math.abs(X - P) > tolU) add("XSRC", `실제 정산 ${mmWon(X)}원 ↔ 플랫폼 입금가 ${mmWon(P)}원 (차이 ${mmSigned(X - P)}원)`);
}
}
const status = issues.length ? MM_ORDER.find(code => issues.some(i => i.code === code)) : "OK";
rows.push({
id: "U" + rows.length,
kind: "unit",
u: u,
ch: u.ch,
resNo: u.resNo,
name: u.name,
rooms: rooms,
checkin: u.checkin,
checkout: u.checkout,
nights: nights ? nights.length : null,
nightsInM: nights ? nights.filter(inM).length : inM(u.checkin) ? 1 : 0,
P: P,
Stot: Stot,
S: S,
C: C,
S_M: S_M,
C_M: C_M,
X: X,
X_M: X_M,
setRows: setRows,
diff: u.cancelled ? S_M - C_M : S_M - C_M,
boundary: boundary,
boundaryMonths: boundaryMonths,
basis: basis,
rateNote: rateNote,
cancelled: u.cancelled,
tolM: tolM,
tolU: tolU,
covered: covered,
issues: issues,
notes: notes,
status: status,
cells: cells
});
});
const strayOf = new Map;
units.forEach(u => (u.stray || []).forEach(c => {
if (!strayOf.has(c.k)) strayOf.set(c.k, u);
}));
const sheetOnly = new Map;
const nonComparable = {
nonOta: 0,
noCmt: 0,
noCh: 0,
nonPlat: 0,
zero: 0,
nonOtaN: 0,
noCmtN: 0,
noChN: 0,
nonPlatN: 0,
zeroN: 0
};
idx.cells.forEach(c => {
if (claimed.has(c.k)) return;
const eligible = !c.nonOta && !c.noCmt && c.ch && !MM_NON_PLATFORM.has(c.ch);
if (!eligible) {
if (inM(c.d)) {
const b = c.nonOta ? "nonOta" : c.noCmt ? "noCmt" : !c.ch ? "noCh" : "nonPlat";
nonComparable[b] += c.amt;
nonComparable[b + "N"]++;
}
return;
}
const key = c.ch + "|" + (normKey(c.res) || "cell" + c.k);
let g = sheetOnly.get(key);
if (!g) {
g = {
key: key,
ch: c.ch,
res: c.res,
cells: []
};
sheetOnly.set(key, g);
}
g.cells.push(c);
});
sheetOnly.forEach(g => {
const cellsM = g.cells.filter(c => inM(c.d));
if (!cellsM.length) return;
if (!g.res && g.cells.every(c => !c.amt)) {
nonComparable.zeroN += cellsM.length;
return;
}
g.cells.sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
const S = {};
let Stot = 0;
g.cells.forEach(c => {
const mk = c.d.slice(0, 7);
S[mk] = (S[mk] || 0) + c.amt;
Stot += c.amt;
});
const S_M = S[M] || 0;
const fc = fileByCh[g.ch];
const first = g.cells[0].d;
const issues = [];
const afterEdge = fc && g.res ? isAfterExport(exportEdge, g.ch, g.res) : null;
if (!fc) issues.push({
code: "LACK",
lack: "nofile",
msg: `${g.ch} 채널 DB 파일이 올라오지 않아 대조할 수 없음`
}); else if (afterEdge) issues.push({
code: "LACK",
lack: "after",
msg: `${g.ch} 파일의 가장 늦은 예약(예약번호 기준 ${afterEdge.label})보다 뒤에 들어온 예약 — 파일을 내려받은 뒤 예약이라 대조 불가, 최신 파일 필요`
}); else if (fc.from && (first < fc.from || first > fc.to)) issues.push({
code: "LACK",
lack: "range",
msg: first < fc.from && first.slice(0, 7) < M ? `${mmMonLabel(first.slice(0, 7))} 체크인(${first}) 예약 — ${g.ch} 파일의 체크인 범위(${fc.from}~${fc.to}) 밖이라 대조 불가. 전월 체크인분이 들어 있는 파일(또는 투숙일 기준 파일)이 필요` : `${g.ch} 파일의 체크인 범위(${fc.from}~${fc.to}) 밖 예약(시트 ${first}) — 해당 기간 파일 필요`
}); else if (!g.res) issues.push({
code: "MANUAL",
msg: "시트 코멘트에서 예약번호를 읽지 못해 플랫폼 자료와 연결할 수 없음 — 코멘트 확인"
}); else issues.push({
code: "PLAT_MISS",
msg: `시트에는 있는데 ${g.ch} 파일(${fc.names.join(", ")})에 이 예약번호가 없음`
});
const sv = g.cells.map(c => strayOf.get(c.k)).find(Boolean);
if (sv) issues[0].msg += ` — 코멘트에 다른 예약 ${sv.resNo}(체크인 ${sv.checkin})의 번호가 적혀 있음: 번호 복사 오기입 의심`;
const mks = [ ...new Set(g.cells.map(c => c.d.slice(0, 7))) ].sort();
rows.push({
id: "S" + rows.length,
kind: "sheet",
u: null,
ch: g.ch,
resNo: g.res || "(예약번호 없음)",
name: g.cells.map(c => c.name).filter(Boolean)[0] || "",
rooms: [ ...new Set(g.cells.map(c => c.room)) ],
checkin: first,
checkout: "",
nights: null,
nightsInM: cellsM.length,
P: null,
Stot: Stot,
S: S,
C: {},
S_M: S_M,
C_M: 0,
X: null,
X_M: null,
setRows: [],
diff: S_M,
boundary: mks.length > 1,
boundaryMonths: mks,
basis: "none",
rateNote: "",
cancelled: false,
tolM: userTol + Math.max(0, cellsM.length - 1),
tolU: userTol,
covered: false,
issues: issues,
notes: [],
status: issues[0].code,
cells: g.cells
});
});
const sev = r => r.status === "OK" ? 99 : MM_ORDER.indexOf(r.status);
rows.sort((a, b) => sev(a) - sev(b) || Math.abs(b.diff) - Math.abs(a.diff) || (a.checkin < b.checkin ? -1 : a.checkin > b.checkin ? 1 : 0));
const sheetAllM = idx.cells.filter(c => inM(c.d)).reduce((s, c) => s + c.amt, 0);
const cmpRows = rows.filter(r => r.status !== "LACK" || r.kind === "unit");
const sum = (arr, f) => arr.reduce((s, r) => s + (f(r) || 0), 0);
const lackRows = rows.filter(r => r.issues.some(i => i.code === "LACK"));
const matchedS = sum(rows.filter(r => r.kind === "unit"), r => r.S_M);
const platMissS = sum(rows.filter(r => r.kind === "sheet" && r.status !== "LACK"), r => r.S_M);
const lackS = sum(rows.filter(r => r.kind === "sheet" && r.status === "LACK"), r => r.S_M);
const ncS = nonComparable.nonOta + nonComparable.noCmt + nonComparable.noCh + nonComparable.nonPlat + nonComparable.zero;
const T = {
sheetAllM: sheetAllM,
matchedS: matchedS,
platMissS: platMissS,
lackS: lackS,
ncS: ncS,
nonComparable: nonComparable,
sheetCmp: matchedS + platMissS,
platC: sum(rows.filter(r => r.kind === "unit" && !r.cancelled), r => r.C_M) + sum(rows.filter(r => r.kind === "unit" && r.cancelled), r => r.C_M),
identityGap: sheetAllM - (matchedS + platMissS + lackS + ncS)
};
T.diff = T.sheetCmp - T.platC;
T.rowDiffSum = sum(cmpRows, r => r.diff);
T.tolTotal = Math.max(userTol, sum(rows.filter(r => Math.abs(r.diff) <= r.tolM), r => Math.abs(r.diff)));
const setScope = rows.filter(r => r.kind === "unit" && r.covered);
T.settleOn = settleOn;
T.settleChans = [ ...settleChans ].sort();
T.setX = sum(setScope, r => r.X_M);
T.setS = sum(setScope, r => r.S_M);
T.setC = sum(setScope, r => r.C_M);
T.setDiff = T.setS - T.setX;
const days = sheetBook && sheetBook.days ? Object.keys(sheetBook.days).filter(inM) : [];
const bookRoom = days.reduce((s, d) => s + (sheetBook.days[d].room || 0), 0);
const bookMisc = days.reduce((s, d) => s + (sheetBook.days[d].misc || 0), 0);
const blk = sheetBook && sheetBook.months ? sheetBook.months[M] : null;
T.book = {
room: bookRoom,
misc: bookMisc,
formula: blk && blk.rev !== null && blk.rev !== undefined ? blk.rev : null,
col: blk ? blk.col : "",
issues: typeof bookIssuesFor === "function" ? bookIssuesFor(M) : []
};
T.book.gap = T.book.formula !== null ? T.book.formula - (sheetAllM + bookMisc) : null;
const errRows = rows.filter(mmIsErr);
const bRows = rows.filter(r => r.boundary);
const stage1Bad = rows.filter(r => r.issues.some(i => MM_STAGE1.has(i.code)));
const stage2Bad = bRows.filter(r => r.issues.some(i => MM_STAGE2.has(i.code)));
const lackChans = [ ...new Set(lackRows.map(r => r.ch)) ];
const lackMap = new Map;
lackRows.forEach(r => {
const is = r.issues.find(i => i.code === "LACK");
const kind = r.kind === "unit" ? "sheet" : is.lack || "nofile";
const k = r.ch + "|" + kind;
let g = lackMap.get(k);
if (!g) {
g = {
ch: r.ch,
kind: kind,
n: 0,
amt: 0,
minIn: "",
maxIn: "",
file: fileByCh[r.ch] || null
};
lackMap.set(k, g);
}
g.n++;
g.amt += r.kind === "sheet" ? r.S_M || 0 : 0;
if (r.checkin) {
if (!g.minIn || r.checkin < g.minIn) g.minIn = r.checkin;
if (!g.maxIn || r.checkin > g.maxIn) g.maxIn = r.checkin;
}
});
const lackGroupsAll = [ ...lackMap.values() ].sort((a, b) => (a.kind === "nofile" ? 0 : 1) - (b.kind === "nofile" ? 0 : 1) || b.amt - a.amt);
const lackGroups = lackGroupsAll;
const lockedFiles = platformFilesData.filter(e => e.needsPassword).map(e => e.file ? e.file.name : "(이름 없음)");
const unknownFiles = platformFilesData.filter(e => !e.needsPassword && Array.isArray(e.rows) && !e.channelType).map(e => e.file ? e.file.name : "(이름 없음)");
T.coverBase = T.sheetCmp + T.lackS;
T.coverPct = T.coverBase ? T.sheetCmp / T.coverBase : 1;
const stage3 = {
diffOk: Math.abs(T.diff) <= T.tolTotal,
identityOk: Math.abs(T.identityGap) < 1 && Math.abs(T.diff - T.rowDiffSum) < 1,
bookOk: T.book.formula === null ? null : Math.abs(T.book.gap) < 1,
settleOk: settleOn ? Math.abs(T.setDiff) <= Math.max(T.tolTotal, userTol) : null,
lackOk: !lackRows.length
};
const s1 = !stage1Bad.length, s2 = !stage2Bad.length;
const s3 = stage3.diffOk && stage3.identityOk && stage3.bookOk !== false && stage3.settleOk !== false && stage3.lackOk;
const verdict = s1 && s2 && s3 ? "ok" : "bad";
mmResult = {
M: M,
mStart: mStart,
mEnd: mEnd,
rows: rows,
T: T,
files: files,
units: units,
errRows: errRows,
bRows: bRows,
stage1Bad: stage1Bad,
stage2Bad: stage2Bad,
stage3: stage3,
s1: s1,
s2: s2,
s3: s3,
verdict: verdict,
lackChans: lackChans,
lackRows: lackRows,
lackGroups: lackGroups,
lockedFiles: lockedFiles,
unknownFiles: unknownFiles,
settleOn: settleOn,
dupAcrossFiles: dupAcrossFiles,
userTol: userTol,
idx: idx
};
return mmResult;
}

function ciColLetter(c) {
try {
return XLSX.utils.encode_col(Number(c));
} catch (e) {
return String(Number(c) + 1);
}
}
function __runCompare(document, window, customAlert, populateDateFilterOptions, renderAgg, applyFilters, diag, __srPlatSnap) {
return (() => {
if (!sheetRows.length) {
customAlert('먼저 구글시트 매출표를 올려주세요.\n\n대조는 "구글시트에 적힌 매출"과 "플랫폼(채널) DB"를 맞춰보는 작업이라, 시트가 없으면 비교할 대상이 없습니다.\n(이전에 올린 시트가 저장되어 있다면 페이지를 새로고침하면 자동으로 복원됩니다.)');
return;
}
const notice = document.getElementById("compareNotice");
if (notice) {
const noPlatform = !platformFilesData.length;
notice.textContent = noPlatform ? '채널(플랫폼) DB 파일이 하나도 올라오지 않아, 모든 건이 "플랫폼미확인"으로 나옵니다 — 금액 대조 결과가 아니라 시트 목록에 가깝습니다. 아고다·야놀자 등 채널 파일을 올린 뒤 다시 "대조 실행"을 눌러주세요.' : "";
notice.classList.toggle("hidden", !noPlatform);
}
const readyPlatform = platformFilesData.filter(e => !e.needsPassword && e.byResNo && e.rows);
const lockedCount = platformFilesData.length - readyPlatform.length;
if (notice && lockedCount > 0 && readyPlatform.length) {
notice.textContent = `비밀번호를 아직 입력하지 않은 채널 파일 ${lockedCount}개는 이번 대조에서 빠졌습니다 — 그 채널 예약은 "플랫폼미확인"으로 나올 수 있으니, 파일 카드에서 비밀번호를 입력한 뒤 다시 "대조 실행"을 눌러주세요.`;
notice.classList.remove("hidden");
}
const tolerance = Number(document.getElementById("tolerance").value) || 0;
reconciled = [];
const sheetDateKeys = typeof sheetDates !== "undefined" && sheetDates.length ? sheetDates : sheetRows.map(g => fmtDate(g.date)).filter(Boolean).sort();
const sheetMinD = sheetDateKeys.length ? sheetDateKeys.reduce((a, b) => a < b ? a : b) : null;
const sheetMaxD = sheetDateKeys.length ? sheetDateKeys.reduce((a, b) => a > b ? a : b) : null;
const outOfSheet = ci => !!(ci && sheetMinD && (ci < sheetMinD || ci > sheetMaxD));
readyPlatform.forEach(entry => {
entry.outOfSheetRange = entry.rows.filter(r => !r.cancelled && outOfSheet(r.checkin)).length;
entry.sheetRangeTxt = sheetMinD ? sheetMinD + " ~ " + sheetMaxD : "";
});
reconPlatformSource = [];
const platRowSig = (entry, row) => (entry.channelType || "") + "|" + normKey(row.resNoFull || row.resNo) + "|" + (row.checkin || "") + "|" + (row.checkout || "") + "|" + row.amount + "|" + (row.cancelled ? 1 : 0);
const platSigOwner = new Map;
let platDupRows = 0;
readyPlatform.forEach(entry => entry.rows.forEach(row => {
delete row.__dupOf;
delete row.__netSB;
const sg = platRowSig(entry, row);
if (!platSigOwner.has(sg)) platSigOwner.set(sg, entry.id); else if (platSigOwner.get(sg) !== entry.id) {
row.__dupOf = platSigOwner.get(sg);
platDupRows++;
}
}));
if (notice && platDupRows > 0) {
notice.textContent = (notice.textContent ? notice.textContent + " " : "") + `같은 채널 파일끼리 기간이 겹쳐 두 파일에 똑같이 들어 있는 예약 ${platDupRows}건은 한 번만 셌습니다.`;
notice.classList.remove("hidden");
}
readyPlatform.forEach(entry => entry.rows.forEach(row => {
if (row.cancelled || row.amount === null || row.amount === undefined) return;
if (row.__dupOf) return;
if (outOfSheet(row.checkin)) return;
reconPlatformSource.push({
bld: row.bld || "",
channel: entry.channelType || "(미인식)",
date: row.checkin ? excelSerialToDate(row.checkin) : null,
amount: Number(row.amount) || 0
});
}));
const matchedPlatformKeys = new Set;
const dayShift = (d, n) => {
const t = excelSerialToDate(d);
return t ? fmtDate(new Date(t.getTime() + n * 864e5)) : d;
};
const chCoverage = {};
readyPlatform.forEach(e => {
const ch = e.channelType;
if (!ch) return;
const cis = e.rows.map(r => r.checkin).filter(Boolean).sort();
const cos = e.rows.map(r => r.checkout).filter(Boolean).sort();
if (!cis.length) return;
let from = cis[0];
if (cos.length) {
const c1 = dayShift(cos[0], -1);
if (c1 > from) from = c1;
}
const to = cis[cis.length - 1];
const cv = chCoverage[ch];
if (!cv) chCoverage[ch] = {
from: from,
to: to
}; else {
if (from < cv.from) cv.from = from;
if (to > cv.to) cv.to = to;
}
});
const firstSheetDate = {};
sheetRows.forEach(g => {
const k = (findChannelDef(g.channel) || g.channel || "") + "|" + normKey(g.reservationNo);
const d = fmtDate(g.date);
if (d && (!firstSheetDate[k] || d < firstSheetDate[k])) firstSheetDate[k] = d;
});
const NON_PLATFORM_SHEET_CH = /^(현장결제|VIP)$/;
const exportEdge = platExportEdge([].concat(...readyPlatform.map(e => e.channelType ? e.rows.map(r => ({
ch: e.channelType,
no: r.resNo || r.resNoFull
})) : [])));
const monthSplitGroups = {};
const __stIso = (iso, n) => {
const t = new Date(iso + "T00:00:00Z");
t.setUTCDate(t.getUTCDate() + n);
return t.toISOString().slice(0, 10);
};
const __stCell = new Map, __stSpan = new Map, __stRes = new Map;
(sheetCells || []).forEach(c => {
const d = fmtDate(c.date);
if (!d) return;
__stCell.set(normRoom(c.room) + "|" + d, c);
if (c.reservationNo) {
const k = normKey(c.reservationNo);
if (k) {
if (!__stRes.has(k)) __stRes.set(k, []);
__stRes.get(k).push(c);
}
}
});
(sheetSpans || []).forEach(s => __stSpan.set(normRoom(s.room) + "|" + s.ad, s.n || 1));
const __stDone = new Set;
const __stSpanOf = c => __stSpan.get(normRoom(c.room) + "|" + fmtDate(c.date)) || 1;
function sheetChainOf(gk, room, d, want) {
const same = __stRes.get(gk) || [];
const start = !same.some(c => {
const cd = fmtDate(c.date);
return cd < d && __stIso(cd, __stSpanOf(c)) === d && (normRoom(c.room) === normRoom(room) || true);
});
const nights = [];
const rooms = [];
let cur = {
room: room,
d: d
};
const take = (rm, dd) => {
const n = __stSpan.get(normRoom(rm) + "|" + dd) || 1;
for (let i = 0; i < n; i++) nights.push(__stIso(dd, i));
if (rooms.indexOf(String(rm)) < 0) rooms.push(String(rm));
cur = {
room: rm,
d: __stIso(dd, n - 1)
};
};
take(room, d);
let guard = 0;
while (guard++ < 62) {
const nx = __stIso(cur.d, 1);
const c = __stCell.get(normRoom(cur.room) + "|" + nx);
if (c && c.reservationNo && normKey(c.reservationNo) === gk) {
take(c.room, nx);
continue;
}
if (c && !c.reservationNo && c.noComment && nights.length < want) {
take(c.room, nx);
continue;
}
if (!c || c.noComment) {
const mv = same.find(x => fmtDate(x.date) === nx && normRoom(x.room) !== normRoom(cur.room));
if (mv) {
take(mv.room, nx);
continue;
}
}
break;
}
return {
start: start,
ci: d,
n: nights.length,
rooms: rooms,
gap: false
};
}
sheetRows.forEach(g => {
const gChKey = findChannelDef(g.channel);
if (!gChKey || !g.reservationNo) return;
const k = gChKey + "|" + normKey(g.reservationNo);
monthSplitGroups[k] = monthSplitGroups[k] || {
sum: 0,
entries: []
};
monthSplitGroups[k].sum += g.amount || 0;
monthSplitGroups[k].entries.push(g);
});
Object.keys(monthSplitGroups).forEach(k => {
const info = monthSplitGroups[k];
const seen = {}, kept = [], extra = [];
info.entries.map((e, i) => [ e, i ]).sort((a, b) => fmtDate(a[0].date) < fmtDate(b[0].date) ? -1 : fmtDate(a[0].date) > fmtDate(b[0].date) ? 1 : a[1] - b[1]).forEach(([e]) => {
const d0 = fmtDate(e.date);
const n = __stSpan.get(normRoom(e.room) + "|" + d0) || 1;
const ns = [];
for (let i = 0; i < n; i++) ns.push(__stIso(d0, i));
const clash = ns.filter(x => seen[x] && normRoom(seen[x]) !== normRoom(e.room));
if (clash.length) {
extra.push({
e: e,
nights: clash,
other: seen[clash[0]]
});
return;
}
ns.forEach(x => seen[x] = e.room);
kept.push(e);
});
if (extra.length) info.dup = {
kept: kept,
extra: extra,
sum: kept.reduce((s, e) => s + (Number(e.amount) || 0), 0)
};
});
Object.keys(monthSplitGroups).forEach(k => {
const info = monthSplitGroups[k];
const months = new Set(info.entries.map(e => monthKeyOf(fmtDate(e.date))));
if (info.entries.length < 2 || months.size < 2) delete monthSplitGroups[k];
});
sheetRows.forEach(g => {
const chKey = findChannelDef(g.channel);
const gk = normKey(g.reservationNo);
if (NON_PLATFORM_SHEET_CH.test(String(g.channel || ""))) {
let conv = "";
for (const entry of readyPlatform) {
const hit = [].concat(entry.byResNo[gk] || [], entry.byResNoFull[gk] || []).find(x => x.cancelled);
if (hit) {
conv = ` — 코멘트에 적힌 ${entry.channelType || "채널"} 예약 ${hit.resNoFull || hit.resNo}는 플랫폼에서 취소됨(OTA 취소 후 현장결제로 바꾼 건으로 보임)`;
break;
}
}
reconciled.push({
status: "플랫폼미확인",
date: g.date,
room: g.room,
channel: g.channel,
sheetAmount: g.amount,
platformAmount: null,
diff: null,
resNo: g.reservationNo,
name: null,
basis: `${g.channel} 칸(플랫폼 밖 결제) — 채널 DB 대조 대상 아님${conv}`,
note: "",
fromSheet: true
});
return;
}
let match = null, matchEntry = null, splitGroup = null;
let matchBasisNote = "";
for (const entry of readyPlatform) {
const targetsThisChannel = chKey ? entry.channelType === chKey : true;
if (!targetsThisChannel && entry.channelType) continue;
let cands = entry.byResNo[gk];
if (cands && cands.length) {
match = cands.find(c => c.checkin === fmtDate(g.date)) || cands[0];
matchEntry = entry;
break;
}
cands = entry.byResNoFull[gk];
if (cands && cands.length) {
match = cands.find(c => c.checkin === fmtDate(g.date)) || cands[0];
matchEntry = entry;
break;
}
const cands2 = entry.byResNoSegment[gk];
if (cands2 && cands2.length) {
match = cands2.find(c => c.checkin === fmtDate(g.date)) || cands2[0];
matchEntry = entry;
matchBasisNote = " (예약번호 부분일치)";
break;
}
}
let crossChannelMismatch = false;
if (!match) {
for (const entry of readyPlatform) {
const targetsThisChannel = chKey ? entry.channelType === chKey : true;
if (targetsThisChannel) continue;
let cands = entry.byResNo[gk];
if (cands && cands.length) {
match = cands.find(c => c.checkin === fmtDate(g.date)) || cands[0];
matchEntry = entry;
crossChannelMismatch = true;
break;
}
cands = entry.byResNoFull[gk];
if (cands && cands.length) {
match = cands.find(c => c.checkin === fmtDate(g.date)) || cands[0];
matchEntry = entry;
crossChannelMismatch = true;
break;
}
}
}
let status, basis, wingsAmount = null, diff = null, cmRes0 = null;
let platMissInRange = false;
if (!match) {
status = "플랫폼미확인";
const hasChannelFile = chKey && readyPlatform.some(e => e.channelType === chKey);
const cv = chKey ? chCoverage[chKey] : null;
const d0 = firstSheetDate[(chKey || g.channel || "") + "|" + gk] || fmtDate(g.date);
const afterEdge = hasChannelFile ? isAfterExport(exportEdge, chKey, g.reservationNo) : null;
if (afterEdge) {
basis = `"${chKey}" DB 파일의 가장 늦은 예약(예약번호 기준 ${afterEdge.label})보다 뒤에 들어온 예약 — 파일을 내려받은 뒤 예약이라 파일에 없는 게 정상, 최신 파일을 올리면 대조됨`;
} else if (hasChannelFile && cv && (d0 < cv.from || d0 > cv.to)) {
basis = `"${chKey}" 채널 DB는 ${cv.from}~${cv.to} 체크인 예약만 담고 있어 이 예약(시트 첫 칸 ${d0})은 대조 범위 밖 — 해당 기간 파일을 올리면 대조됨`;
} else if (hasChannelFile) {
platMissInRange = true;
basis = `업로드된 "${chKey}" 채널 DB의 기간(${cv ? cv.from + "~" + cv.to : "?"}) 안인데 이 예약번호가 없음 — 예약번호 오기입·채널 표기 오류·플랫폼 누락 확인`;
} else {
basis = "시트엔 있는데 해당 채널의 DB 파일이 이번 세션에 업로드되지 않음 (파일을 올리면 대조 가능)";
}
} else {
matchedPlatformKeys.add(matchEntry.id + "|" + normKey(match.resNo) + "|" + (match.checkin || ""));
if (match.cancelled) {
status = "취소건";
basis = "플랫폼DB상 취소된 예약 — 시트에 매출로 남아있다면 확인 필요" + matchBasisNote;
} else if (match.amount === null) {
status = "값불일치";
basis = "플랫폼DB에 금액 정보 없음(빈 값)" + matchBasisNote;
} else if (!crossChannelMismatch && (cmRes0 = cmCompare(g, match, chKey, tolerance, chKey && g.reservationNo ? monthSplitGroups[chKey + "|" + normKey(g.reservationNo)] : null))) {
status = cmRes0.status;
basis = cmRes0.basis + matchBasisNote;
wingsAmount = cmRes0.wa;
diff = cmRes0.diff;
if (cmRes0.grp) splitGroup = cmRes0.grp;
} else {
wingsAmount = match.amount;
diff = g.amount - match.amount;
const bookingFeeNote = matchEntry.channelType === "부킹닷컴" ? " — 부킹닷컴은 예약건마다 실제 수수료율이 달라 DB 표시 수수료와 시트 기입액(계좌이체 하단 수수료 기준)이 정상적으로 다를 수 있음, 계좌이체 명세로 재확인 필요" : "";
const roundEps = pctRoundEps(match);
const withinRound = Math.abs(diff) > tolerance && Math.abs(diff) <= roundEps;
if (Math.abs(diff) <= tolerance || withinRound) {
status = "일치";
basis = `${matchEntry.channelType || "채널"} DB 매칭 (수수료 ${match.feePct}% 반영)${withinRound ? ` — 수수료율 계산 반올림 차이 ${diff > 0 ? "+" : ""}${diff}원 허용` : ""}${matchBasisNote}`;
} else {
const splitKey = chKey && g.reservationNo ? chKey + "|" + normKey(g.reservationNo) : null;
splitGroup = splitKey ? monthSplitGroups[splitKey] : null;
if (splitGroup) {
const splitDiff = splitGroup.sum - match.amount;
const partsStr = splitGroup.entries.map(e => fmtDate(e.date) + " " + fmtWon0(e.amount)).join(" + ");
wingsAmount = null;
diff = null;
if (Math.abs(splitDiff) <= Math.max(tolerance, splitGroup.entries.length - 1 + roundEps)) {
status = "일치";
basis = `월경계 분할 입력 확인됨(${partsStr} = 합계 ${fmtWon0(splitGroup.sum)}) — ${matchEntry.channelType || "채널"} DB 총액과 일치${matchBasisNote}`;
} else if (dupSplitOk(splitGroup, match.amount, Math.max(tolerance, roundEps))) {
status = "값불일치";
basis = dupSplitText(splitGroup, match.amount, `${matchEntry.channelType || "채널"} DB 총액`) + matchBasisNote;
} else {
status = "값불일치";
basis = `월경계 분할로 추정되나 합계(${partsStr} = ${fmtWon0(splitGroup.sum)})가 ${matchEntry.channelType || "채널"} DB 총액(${fmtWon0(match.amount)})과 불일치 — 분할 금액 재확인 필요${splitGroup.dup ? ` (같은 날짜 칸이 두 방에 있음: ${splitGroup.dup.extra.map(x => x.nights.join("·") + " " + roomDisp(x.other) + "·" + roomDisp(x.e.room)).join(", ")})` : ""}${matchBasisNote}${bookingFeeNote}`;
}
} else {
status = "값불일치";
basis = `${matchEntry.channelType || "채널"} DB 매칭이나 금액 차이 발생 (원금액 ${match.rawAmount}, 수수료 ${match.feePct}%)${matchBasisNote}${bookingFeeNote}`;
}
}
}
if (crossChannelMismatch) {
basis = `[채널 오기입 의심] 시트 코멘트엔 "${g.channel || "(인식 안됨)"}"(으)로 적혀있으나 예약번호가 "${matchEntry.channelType || "다른"}" 채널 DB에서 발견됨 — ` + basis;
}
}
let note = "";
const addNote = n => {
note = note ? note + " / " + n : n;
};
if (crossChannelMismatch) addNote("채널 오기입 의심 — 확인 필요"); else if (!match && platMissInRange) addNote("플랫폼미확인 — 확인 필요");
if (status === "취소건" && Number(g.amount) > 0) addNote("취소건인데 시트에 매출이 남아있음 — 확인 필요");
if (splitGroup) addNote(status === "일치" ? "월경계 분할 — 확인 필요" : /^중복 기입 — 같은 예약번호가/.test(basis) ? "같은 예약 두 방 중복 기입 — 확인 필요" : "월경계 분할 의심(합계 불일치) — 확인 필요");
if (cmRes0) cmRes0.notes.forEach(addNote);
if (status === "값불일치" && wingsAmount !== null && (g.amount === 0 || wingsAmount === 0)) {
addNote("연결객실(2R) 가능성 — 확인 필요");
}
let stayErr = null;
if (match && !match.cancelled && match.checkin && !crossChannelMismatch && gk) {
let pn = Number(match.nights) || 0;
if (!pn && match.checkout) pn = Math.round((new Date(match.checkout + "T00:00:00Z") - new Date(match.checkin + "T00:00:00Z")) / 864e5);
const sk = gk + "|" + normRoom(g.room) + "|" + fmtDate(g.date);
if (pn > 0 && pn < 400 && !__stDone.has(sk)) {
const ss = sheetChainOf(gk, g.room, fmtDate(g.date), pn);
if (ss.start) {
__stDone.add(sk);
let ciBad = ss.ci !== match.checkin, nBad = ss.n !== pn;
if (ciBad) {
const owned = (__stRes.get(gk) || []).some(c => fmtDate(c.date) === match.checkin);
const cvx = chKey ? chCoverage[chKey] : null;
if (owned || cvx && (ss.ci < cvx.from || ss.ci > cvx.to)) ciBad = nBad = false;
}
if (ciBad || nBad) {
stayErr = {
sci: ss.ci,
sn: ss.n,
pci: match.checkin,
pn: pn,
pco: match.checkout || __stIso(match.checkin, pn),
gap: ss.gap,
rooms: ss.rooms,
kind: ciBad && nBad ? "체크인·박수" : ciBad ? "체크인" : nBad ? "박수" : "칸 끊김"
};
addNote(`숙박 기간 다름 — 시트 ${ss.ci} ${ss.n}박 · 플랫폼 ${match.checkin} ${pn}박${ss.rooms.length > 1 ? ` · 방 이동 ${ss.rooms.join("→")}` : ""}`);
}
}
}
}
let mrKey = null, mrRows = null;
if (match && !match.cancelled && match.amount !== null && !splitGroup) {
mrKey = matchEntry.id + "|" + normKey(match.resNo) + "|" + (match.checkin || "");
const pool = [].concat(matchEntry.byResNo[normKey(match.resNo)] || [], matchEntry.byResNoFull[normKey(match.resNoFull)] || [], [ match ]);
mrRows = Array.from(new Set(pool)).filter(c => c && !c.cancelled && c.amount !== null && normKey(c.resNo) === normKey(match.resNo) && (c.checkin || "") === (match.checkin || ""));
}
reconciled.push({
status: status,
date: g.date,
room: g.room,
channel: g.channel,
sheetAmount: g.amount,
platformAmount: wingsAmount,
diff: diff,
resNo: g.reservationNo,
name: match ? match.name : null,
basis: basis,
note: note,
stayErr: stayErr,
fromSheet: true,
_mrKey: mrKey,
_mrRows: mrRows,
_mrCh: match ? matchEntry.channelType || "채널" : null,
_mrEps: match ? pctRoundEps(match) : 0,
_mrBasisNote: matchBasisNote
});
});
(function attachUnnumberedStayCells() {
if (!Array.isArray(sheetCells) || !sheetCells.length || sheetCacheSchemaStale) return;
const taken = new Set(reconciled.filter(r => r.fromSheet).map(r => fmtDate(r.date) + "|" + normRoom(r.room)));
const byRoom = {};
sheetCells.forEach(c => {
if (c.reservationNo || c.noComment || !(Number(c.amount) > 0)) return;
const k = normRoom(c.room);
(byRoom[k] = byRoom[k] || []).push(c);
});
const extra = [];
reconciled.forEach(r => {
if (!r._mrKey || !r._mrRows || !r._mrRows.length) return;
const p = r._mrRows[0], ci = p.checkin, co = p.checkout;
if (!ci || !co || fmtDate(r.date) !== ci) return;
const rCh = findChannelDef(r.channel);
(byRoom[normRoom(r.room)] || []).forEach(c => {
const d = fmtDate(c.date);
if (!(d > ci && d < co)) return;
const ck = d + "|" + normRoom(c.room);
if (taken.has(ck)) return;
if (!rCh || findChannelDef(c.channel) !== rCh) return;
taken.add(ck);
extra.push({
status: "일치",
date: c.date,
room: c.room,
channel: r.channel,
sheetAmount: Number(c.amount),
platformAmount: null,
diff: null,
resNo: r.resNo,
name: r.name,
basis: "",
note: "",
fromSheet: true,
unnumbered: true,
_mrKey: r._mrKey,
_mrRows: r._mrRows,
_mrCh: r._mrCh,
_mrEps: r._mrEps,
_mrBasisNote: r._mrBasisNote
});
});
});
extra.forEach(x => reconciled.push(x));
const ncByRoom = {};
sheetCells.forEach(c => {
if (c.noComment && Number(c.amount) > 0) {
const k = normRoom(c.room);
(ncByRoom[k] = ncByRoom[k] || []).push(c);
}
});
const grp = {};
reconciled.forEach(r => {
if (r._mrKey && r._mrRows && r._mrRows.length) (grp[r._mrKey] = grp[r._mrKey] || []).push(r);
});
const extra2 = [];
Object.values(grp).forEach(gs => {
const pr = gs[0]._mrRows, ci = pr[0].checkin, co = pr[0].checkout;
if (!ci || !co) return;
const first = gs.filter(x => fmtDate(x.date) === ci);
if (first.length !== 1) return;
const room = normRoom(first[0].room);
const platTotal = pr.reduce((a, x) => a + (Number(x.amount) || 0), 0);
const sheetTotal = gs.reduce((a, x) => a + (Number(x.sheetAmount) || 0), 0);
const eps = Math.max(tolerance, gs[0]._mrEps || 0);
if (!(platTotal > 0) || Math.abs(sheetTotal - platTotal) <= eps) return;
const add = (ncByRoom[room] || []).filter(c => {
const d = fmtDate(c.date);
return d > ci && d < co && !taken.has(d + "|" + room);
});
if (!add.length) return;
const sum = add.reduce((a, c) => a + Number(c.amount), 0);
if (Math.abs(sheetTotal + sum - platTotal) > eps * (1 + add.length)) return;
const r = first[0];
add.forEach(c => {
taken.add(fmtDate(c.date) + "|" + room);
extra2.push({
status: "일치",
date: c.date,
room: c.room,
channel: r.channel,
sheetAmount: Number(c.amount),
platformAmount: null,
diff: null,
resNo: r.resNo,
name: r.name,
basis: "",
note: "",
fromSheet: true,
unnumbered: true,
noCommentCont: true,
_mrKey: r._mrKey,
_mrRows: r._mrRows,
_mrCh: r._mrCh,
_mrEps: r._mrEps,
_mrBasisNote: r._mrBasisNote
});
});
});
extra2.forEach(x => reconciled.push(x));
})();
(function mergeMultiRoomGroups() {
const groups = {};
reconciled.forEach(r => {
if (r._mrKey) (groups[r._mrKey] = groups[r._mrKey] || []).push(r);
});
Object.values(groups).forEach(cells0 => {
const pRows = cells0[0]._mrRows || [];
const ci = pRows[0] && pRows[0].checkin ? pRows[0].checkin : "";
const co = pRows[0] && pRows[0].checkout ? pRows[0].checkout : "";
const inStay = c => {
const d = fmtDate(c.date);
return !!(ci && co && d > ci && d < co);
};
const onDate = ci ? cells0.filter(c => fmtDate(c.date) === ci) : cells0;
const stayCells = ci && onDate.length ? cells0.filter(c => fmtDate(c.date) !== ci && inStay(c)) : [];
const stayZero = stayCells.filter(c => !(Number(c.sheetAmount) > 0));
const stayPaid = stayCells.filter(c => Number(c.sheetAmount) > 0);
stayZero.forEach(c => {
const onRooms = onDate.map(o => normRoom(o.room));
const moved = !onRooms.includes(normRoom(c.room));
c.status = "일치";
c.platformAmount = null;
c.diff = null;
c.basis = `예약번호 ${c.resNo}(${ci}~${co}) 투숙 중 ${fmtDate(c.date)} 칸 — ${moved ? `객실 이동(${onDate.map(o => roomDisp(o.room) + "호").join("·")} → ${roomDisp(c.room)}호) 기록` : "연박을 날짜별로 나눠 적은 칸"}, 금액은 체크인일(${ci}) 칸 기준으로 대조${c._mrBasisNote || ""}`;
c.note = String(c.note || "").split(" / ").filter(n => n && !/연결객실\(2R\) 가능성/.test(n)).join(" / ");
});
const offDate = ci && onDate.length ? cells0.filter(c => fmtDate(c.date) !== ci && !inStay(c)) : [];
offDate.forEach(c => {
c.status = "값불일치";
c.platformAmount = null;
c.diff = null;
c.basis = `예약번호 ${c.resNo}는 ${ci} 체크인 예약으로 ${onDate.map(o => roomDisp(o.room) + "호").join("·")}(${ci}) 칸에 이미 기록됨 — 이 칸(${fmtDate(c.date)}, ${roomDisp(c.room)}호)은 다른 예약에 번호를 잘못 붙였거나 중복 기입한 것으로 보임${c._mrBasisNote || ""}`;
const keep = String(c.note || "").split(" / ").filter(n => n && !/연결객실\(2R\) 가능성/.test(n));
keep.push("예약번호 중복(투숙일 밖 칸) — 확인 필요");
c.note = keep.join(" / ");
});
const cells = ci && onDate.length ? onDate.concat(stayPaid) : cells0;
if (cells.length < 2 && pRows.length < 2) {
return;
}
const platTotal = pRows.reduce((s, x) => s + (Number(x.__netSB !== undefined && x.__netSB !== null ? x.__netSB : x.amount) || 0), 0);
const sheetTotal = cells.reduce((s, x) => s + (Number(x.sheetAmount) || 0), 0);
const ordered = cells.slice().sort((a, b) => (Number(b.sheetAmount) || 0) - (Number(a.sheetAmount) || 0) || (fmtDate(a.date) === ci ? 0 : 1) - (fmtDate(b.date) === ci ? 0 : 1) || String(a.room).localeCompare(String(b.room)));
const primary = ordered[0];
const d = sheetTotal - platTotal;
const eps = Math.max(tolerance, cells[0]._mrEps * Math.max(cells.length, pRows.length));
const ok = Math.abs(d) <= eps;
const sameRoom = new Set(cells.map(c => normRoom(c.room))).size === 1;
const dupFull = cells.length >= 2 && pRows.length === 1 && platTotal > 0 && cells.every(c => Math.abs((Number(c.sheetAmount) || 0) - platTotal) <= Math.max(tolerance, cells[0]._mrEps));
const kind = dupFull ? `같은 예약번호가 ${cells.length}칸에 각각 전액` : cells.length >= 2 ? sameRoom ? `같은 예약 ${cells.length}개 셀` : `연결객실 ${cells.length}실` : "한 셀";
const parts = ordered.map(c => `${roomDisp(c.room)}호${sameRoom ? " " + fmtDate(c.date) : ""} ${fmtWon0(Number(c.sheetAmount) || 0)}`).join(" + ");
const platStr = pRows.length >= 2 ? `플랫폼 ${pRows.length}행 합계 ${fmtWon0(platTotal)}` : `${cells[0]._mrCh} DB 총액 ${fmtWon0(platTotal)}`;
const epsNote = (ok && Math.abs(d) > tolerance ? ` — 수수료율 계산 반올림 차이 ${d > 0 ? "+" : ""}${d}원 허용` : "") + (cells.some(c => c.unnumbered && !c.noCommentCont) ? " — 예약번호 없이 채널명만 적힌 이어지는 칸을 같은 방·숙박 기간으로 연결" : "") + (cells.some(c => c.noCommentCont) ? " — 코멘트 없이 금액만 적힌 이어지는 밤 칸을 같은 방·숙박 기간으로 연결(합계가 플랫폼 총액과 맞을 때만)" : "");
const basisTxt = ok ? `${kind} 합산 확인됨(${parts} = ${fmtWon0(sheetTotal)}) — ${platStr}과 일치${epsNote}${cells[0]._mrBasisNote || ""}` : dupFull ? `${kind}(${parts}) — ${platStr}은 1건분이라 시트가 ${d > 0 ? "+" : ""}${d.toLocaleString()}원 많음. 한 예약이 여러 칸에 전액씩 적혀 있으니 실제 투숙 칸만 남기고 나머지 칸이 다른 예약이면 그 예약번호로 고쳐 주세요${cells[0]._mrBasisNote || ""}` : `${kind} 합산(${parts} = ${fmtWon0(sheetTotal)})이 ${platStr}과 ${d > 0 ? "+" : ""}${d.toLocaleString()}원 차이${cells[0]._mrBasisNote || ""}`;
cells.forEach(c => {
const isP = c === primary;
c.status = ok ? "일치" : "값불일치";
c.platformAmount = isP ? platTotal : null;
c.diff = isP ? d : null;
c.basis = isP ? basisTxt : `${basisTxt} — 플랫폼 금액은 ${roomDisp(primary.room)}호 행에 한 번만 반영`;
const keep = String(c.note || "").split(" / ").filter(n => n && !/연결객실\(2R\) 가능성/.test(n));
if (!ok && isP) keep.push(dupFull ? "같은 예약번호 중복 기입 의심(방 이동 후 이전 칸 미정리·다른 예약 칸에 번호 오기입 등) — 확인 필요" : `${cells.length >= 2 ? "다객실" : "플랫폼 다행"} 합계 불일치 — 확인 필요`);
c.note = keep.join(" / ");
if (dupFull && !ok) c._dupFullGroup = cells.__dupG = cells.__dupG || {
cells: cells,
platTotal: platTotal,
resNo: c.resNo,
spare: cells.length - 1
};
});
});
reconciled.forEach(r => {
delete r._mrKey;
delete r._mrRows;
delete r._mrCh;
delete r._mrEps;
delete r._mrBasisNote;
});
})();
const addDaysStr = (d, n) => {
const t = excelSerialToDate(d);
if (!t) return null;
return fmtDate(new Date(t.getTime() + n * 864e5));
};
const cellKey = c => fmtDate(c.date) + "|" + normRoom(c.room);
const canSecondPass = Array.isArray(sheetCells) && sheetCells.length > 0 && !sheetCacheSchemaStale;
const cellsByDate = {};
const cellsByResNo = {};
const consumedCells = new Set;
const unconfirmedIdxByCell = {};
if (canSecondPass) {
sheetCells.forEach(c => {
if (c.noComment || !c.rawComment) return;
const k = fmtDate(c.date);
(cellsByDate[k] = cellsByDate[k] || []).push(c);
const rk = normKey(c.reservationNo);
if (rk) (cellsByResNo[rk] = cellsByResNo[rk] || []).push(c);
});
reconciled.forEach((r, i) => {
if (!r.fromSheet) return;
const k = fmtDate(r.date) + "|" + normRoom(r.room);
if (r.status === "플랫폼미확인") unconfirmedIdxByCell[k] = i; else consumedCells.add(k);
});
}
const normName = s => String(s || "").toLowerCase().replace(/[\s\/,.\-·_]/g, "");
const escRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const replacedUnconfirmed = new Set;
const SECOND_PASS_KIND = {
channel: {
label: "플랫폼명 누락/오기",
type: RES_ERR_TYPES[7]
},
resNoMissing: {
label: "예약번호 누락",
type: RES_ERR_TYPES[7]
},
resNoWrong: {
label: "예약번호 오기입",
type: RES_ERR_TYPES[6]
}
};
function identifyInSheet(entry, row) {
if (!canSecondPass || !row.checkin) return null;
const rn = normKey(row.resNo);
const rnFull = normKey(row.resNoFull);
const ph8 = (row.phone || "").length >= 9 ? row.phone.slice(-8) : "";
const nm = normName(row.name);
const nmUsable = nm.length >= 3 && !nm.includes("*");
const nmNoDigits = nm.replace(/\d+$/, "");
const nmMaskRe = nm.includes("*") && nm.replace(/\*/g, "").length >= 2 && nm.length <= 6 ? new RegExp("(^|[^가-힣a-z])" + nm.split("").map(ch => ch === "*" ? "[가-힣a-z]" : escRe(ch)).join("") + "($|[^가-힣a-z])") : null;
const phPre = (() => {
const p = String(row.phone || "").replace(/\D/g, "");
return p.length >= 7 && p.length <= 8 && p[0] === "0" ? p : "";
})();
const dates = [ addDaysStr(row.checkin, 0), addDaysStr(row.checkin, -1), addDaysStr(row.checkin, 1) ].filter(Boolean);
const cands = [];
dates.forEach((ds, di) => {
(cellsByDate[ds] || []).forEach(c => {
const ck = cellKey(c);
if (consumedCells.has(ck)) return;
const text = String(c.rawComment);
const cellRn = normKey(c.reservationNo);
let resHit = !!rn && (cellRn === rn || rnFull && cellRn === rnFull);
if (!resHit && rn) {
if (rn.length >= 6) resHit = new RegExp("(^|[^0-9A-Za-z])" + escRe(row.resNo) + "([^0-9A-Za-z]|$)").test(text); else resHit = new RegExp("(^|\\n)\\s*#?" + escRe(row.resNo) + "\\s*(\\n|$)").test(text);
}
const phoneHit = !!ph8 && text.replace(/\D/g, "").includes(ph8) || !!phPre && (text.match(/0\d{1,3}[-\s.]?\d{3,4}[-\s.]?\d{4}/g) || []).some(t => t.replace(/\D/g, "").startsWith(phPre));
const tn = normName(text);
const nameHitFull = nmUsable && (tn.includes(nm) || nmNoDigits.length >= 3 && tn.includes(nmNoDigits));
const tokenNameHit = (() => {
const toks = String(row.name || "").toLowerCase().replace(/,/g, " ").split(/[\s\/\-·_]+/).map(t => t.replace(/[^0-9a-z가-힣]/g, "")).filter(t => t.length >= 2);
if (toks.length < 2) return false;
const textToks = new Set(String(text).toLowerCase().replace(/,/g, " ").split(/[\s\/\-·_]+/).map(t => t.replace(/[^0-9a-z가-힣]/g, "")).filter(Boolean));
return toks.every(t => textToks.has(t));
})();
const maskHit = !!nmMaskRe && String(text).toLowerCase().split("\n").some(l => nmMaskRe.test(l.trim()));
const sameCh = findChannelDef(c.channel) === entry.channelType;
const amtHit = Number(row.amount) > 0 && Number(c.amount) === Number(row.amount);
const nameHit = nameHitFull || tokenNameHit || maskHit && (amtHit || phoneHit);
const strong = resHit || phoneHit;
if (!strong && !nameHit && !(amtHit && sameCh && di === 0)) return;
const score = (resHit ? 8 : 0) + (phoneHit ? 6 : 0) + (nameHit ? 4 : 0) + (amtHit ? 2 : 0) + (sameCh ? 1 : 0) + (di === 0 ? .5 : 0);
cands.push({
c: c,
ck: ck,
resHit: resHit,
phoneHit: phoneHit,
nameHit: nameHit,
amtHit: amtHit,
sameCh: sameCh,
weakOnly: !strong && !nameHit,
score: score
});
});
});
if (!cands.length) return null;
cands.sort((a, b) => b.score - a.score);
const best = cands[0];
if (best.weakOnly && cands.filter(x => x.weakOnly).length > 1) return null;
const tie = cands.filter(x => x.score === best.score).length > 1;
return Object.assign({}, best, {
tie: tie
});
}
const matchedSigs = new Set;
readyPlatform.forEach(entry => entry.rows.forEach(row => {
if (matchedPlatformKeys.has(entry.id + "|" + normKey(row.resNo) + "|" + (row.checkin || ""))) matchedSigs.add(platRowSig(entry, row));
}));
const unmatchedSigSeen = new Set;
const strayPool = [];
const seenDupGroups = new Set;
reconciled.forEach(r => {
if (r._dupFullGroup && !seenDupGroups.has(r._dupFullGroup)) {
seenDupGroups.add(r._dupFullGroup);
strayPool.push({
kind: "dup",
g: r._dupFullGroup,
ch: findChannelDef(r.channel) || r.channel,
date: fmtDate(r.date),
amount: Number(r.sheetAmount) || 0,
left: r._dupFullGroup.spare,
rows: r._dupFullGroup.cells
});
} else if (r.fromSheet && r.status === "취소건" && Number(r.sheetAmount) > 0) strayPool.push({
kind: "cancel",
ch: findChannelDef(r.channel) || r.channel,
date: fmtDate(r.date),
amount: Number(r.sheetAmount) || 0,
left: 1,
rows: [ r ]
});
});
readyPlatform.forEach(entry => {
entry.rows.forEach(row => {
const key = entry.id + "|" + normKey(row.resNo) + "|" + (row.checkin || "");
if (matchedPlatformKeys.has(key)) return;
const sigU = platRowSig(entry, row);
if (matchedSigs.has(sigU) || unmatchedSigSeen.has(sigU)) return;
unmatchedSigSeen.add(sigU);
if (row.cancelled) return;
if (outOfSheet(row.checkin)) return;
const found = identifyInSheet(entry, row);
if (found) {
const c = found.c;
consumedCells.add(found.ck);
const evid = [ found.resHit ? "예약번호" : "", found.phoneHit ? "전화번호" : "", found.nameHit ? "예약자명" : "", found.amtHit ? "금액" : "" ].filter(Boolean).join("·") || "날짜·채널";
const cLines = String(c.rawComment).split("\n").map(x => x.trim()).filter(Boolean);
const firstLine = cLines[0] || "";
const chLineIdx = Math.max(0, cLines.findIndex(l => !/^[A-Za-z0-9 ]{1,6}\s*(>|→|->)\s*[A-Za-z0-9 ]{1,6}$/.test(l)));
const chLine = cLines[chLineIdx] || "";
let sheetAmt = Number(c.amount) || 0;
let splitNote = "";
const cRk = normKey(c.reservationNo);
if (found.resHit && cRk) {
const t0 = excelSerialToDate(row.checkin);
const extra = (cellsByResNo[cRk] || []).filter(o => o !== c && !consumedCells.has(cellKey(o)) && normRoom(o.room) === normRoom(c.room) && t0 && o.date - t0 >= 0 && o.date - t0 <= 45 * 864e5);
if (extra.length) {
extra.forEach(o => {
sheetAmt += Number(o.amount) || 0;
consumedCells.add(cellKey(o));
});
splitNote = ` / 같은 예약번호가 ${extra.length + 1}개 셀에 나뉘어 적혀 있어 합산(${[ c ].concat(extra).map(o => fmtDate(o.date) + " " + (Number(o.amount) || 0).toLocaleString()).join(" + ")})`;
}
}
let grpNote = "";
const epsG = Math.max(tolerance, pctRoundEps(row));
if (!found.resHit && row.amount != null && Math.abs(sheetAmt - Number(row.amount)) > epsG) {
const bodyOf = x => String(x.rawComment || "").replace(/\s+/g, " ").trim();
const h = bodyOf(c);
const sib = (cellsByDate[fmtDate(c.date)] || []).filter(o => o !== c && !consumedCells.has(cellKey(o)) && bodyOf(o) === h && normKey(o.reservationNo) === normKey(c.reservationNo));
const sibSum = sib.reduce((t, o) => t + (Number(o.amount) || 0), 0);
if (sib.length && sib.length <= 8 && sheetAmt + sibSum <= Number(row.amount) + epsG) {
sib.forEach(o => {
sheetAmt += Number(o.amount) || 0;
consumedCells.add(cellKey(o));
});
grpNote = ` / 같은 코멘트가 ${sib.length + 1}개 객실(${[ c ].concat(sib).map(o => roomDisp(o.room) + "호").join("·")})에 복사돼 있어 한 예약(다객실)으로 합산`;
}
}
const d = sheetAmt - (row.amount || 0);
let missRoomHint = "";
if (grpNote && d < 0) {
const per = Number(c.amount) || 0, need = per > 0 ? Math.round(-d / per) : 0;
if (need >= 1 && Math.abs(sheetAmt + need * per - Number(row.amount)) <= epsG) {
const ds0 = fmtDate(c.date);
const cand = sheetCells.filter(o => o.noComment && Number(o.amount) === per && fmtDate(o.date) === ds0);
if (cand.length >= need) missRoomHint = ` — 같은 날 코멘트 없이 ${per.toLocaleString()}원만 적힌 칸(${cand.slice(0, 4).map(o => roomDisp(o.room) + "호").join("·")}${cand.length > 4 ? " 등" : ""})이 빠진 객실일 수 있음, 코멘트 확인`;
}
}
const amtNote = row.amount != null && Math.abs(d) > Math.max(tolerance, pctRoundEps(row)) ? ` / 금액도 차이 ${d > 0 ? "+" : ""}${d.toLocaleString()}원(시트 ${sheetAmt.toLocaleString()} ↔ 플랫폼 ${Number(row.amount).toLocaleString()})${grpNote && d < 0 ? " — 객실 일부가 시트에 빠졌거나 다른 코멘트로 적혔을 수 있음" + missRoomHint : ""}` : "";
const tieNote = (found.tie && !grpNote ? " / 같은 근거의 후보 셀이 여러 개라 한 곳을 골랐음" : "") + splitNote + grpNote;
const isOwner = entry.channelType === "FLAT 자체예약" && /소유주/.test(firstLine);
const uIdx = unconfirmedIdxByCell[found.ck];
if (uIdx !== undefined) replacedUnconfirmed.add(uIdx);
if (isOwner) {
reconciled.push({
status: "일치",
date: c.date,
room: c.room,
channel: entry.channelType,
sheetAmount: sheetAmt,
platformAmount: row.amount,
diff: row.amount != null ? d : null,
resNo: row.resNo,
name: row.name,
note: found.resHit ? "" : "소유주 예약(예약번호 없이 " + evid + "로 연결) — 확인 필요",
basis: `소유주 예약 — 시트 ${roomDisp(c.room)}호 "${firstLine.slice(0, 20)}" 셀과 ${evid}로 연결${amtNote}${tieNote}`,
fromSheet: false,
secondPass: true
});
return;
}
const cellCh = findChannelDef(c.channel);
const cellRn = normKey(c.reservationNo);
let kind;
if (found.resHit && cellCh !== entry.channelType) kind = "channel"; else if (!found.resHit && cellRn && cellRn !== normKey(row.resNo)) kind = "resNoWrong"; else if (!found.resHit && !cellRn) kind = "resNoMissing"; else kind = "resNoWrong";
const K = SECOND_PASS_KIND[kind];
let why;
if (kind === "channel") why = cellCh ? `시트엔 플랫폼이 "${c.channel}"(으)로 적혀 있음` : `시트 코멘트에 플랫폼명이 없거나 알아볼 수 없게 적힘(${chLineIdx > 0 ? chLineIdx + 1 + "번째 줄" : "첫 줄"}: "${chLine.slice(0, 20)}")`; else if (kind === "resNoMissing") why = "시트 코멘트에 예약번호가 없음" + (cellCh ? "" : " — 플랫폼명도 인식 안 됨"); else why = `시트엔 예약번호가 ${c.reservationNo}(으)로 적혀 있음 — 실제 ${entry.channelType} 예약번호는 ${row.resNo}`;
const weak = found.weakOnly ? " (날짜·채널·금액만 일치하는 약한 근거)" : "";
reconciled.push({
status: "예약정보 오류",
errKind: K.label,
errType: K.type,
date: c.date,
room: c.room,
channel: entry.channelType,
sheetAmount: sheetAmt,
platformAmount: row.amount,
diff: row.amount != null ? d : null,
resNo: row.resNo,
sheetResNo: c.reservationNo || null,
name: row.name,
note: K.label + " — 확인 필요",
basis: `[${K.label}] 시트 ${roomDisp(c.room)}호에 ${evid}(이)가 일치하는 셀이 있어 ${entry.channelType} 예약으로 식별 — ${why}${weak}${amtNote}${tieNote}`,
fromSheet: false,
secondPass: true
});
return;
}
const eps0 = Math.max(tolerance, pctRoundEps(row));
const sp = row.amount != null ? strayPool.find(p => p.left > 0 && p.ch === entry.channelType && p.date === row.checkin && Math.abs(p.amount - Number(row.amount)) <= eps0) : null;
if (sp) {
sp.left--;
const rooms = sp.rows.map(x => roomDisp(x.room) + "호").join("·");
const K = SECOND_PASS_KIND.resNoWrong;
const why = sp.kind === "dup" ? `시트 ${rooms}(${sp.date})에 다른 예약번호 ${sp.g.resNo}가 같은 금액(${fmtWon0(sp.amount)})으로 ${sp.rows.length}칸 모두 적혀 있음 — 그중 한 칸이 이 예약일 가능성(코멘트 복사 후 번호 미수정)` : `시트 ${rooms}(${sp.date})에는 플랫폼에서 취소된 예약 ${sp.rows[0].resNo}의 번호가 ${fmtWon0(sp.amount)}으로 남아 있음 — 이 칸이 같은 날·같은 금액인 이 예약일 가능성(재예약·교체 후 옛 번호 남음)`;
const linkNote = ` / 같은 날·같은 금액의 ${entry.channelType} 예약 ${row.resNoFull || row.resNo}(${row.name || "-"})가 시트에 없어 이 칸의 예약번호 오기입 가능성`;
sp.rows.forEach(x => {
if (!String(x.basis || "").includes(linkNote)) x.basis = (x.basis || "") + linkNote;
});
reconciled.push({
status: "예약정보 오류",
errKind: K.label,
errType: K.type,
date: excelSerialToDate(row.checkin),
room: sp.rows.map(x => x.room).join("·"),
channel: entry.channelType,
sheetAmount: sp.amount,
platformAmount: row.amount,
diff: row.amount != null ? sp.amount - row.amount : null,
resNo: row.resNo,
sheetResNo: sp.kind === "dup" ? sp.g.resNo : sp.rows[0].resNo,
name: row.name,
note: K.label + " — 확인 필요",
basis: `[${K.label}] 이 ${entry.channelType} 예약(${row.resNoFull || row.resNo}, ${row.name || "-"}, ${fmtWon0(Number(row.amount) || 0)})은 시트에 번호가 없음 — ${why}`,
fromSheet: false,
secondPass: true
});
return;
}
reconciled.push({
status: "시트미기재",
date: excelSerialToDate(row.checkin),
room: null,
channel: entry.channelType || "(미인식)",
sheetAmount: null,
platformAmount: row.amount,
diff: null,
resNo: row.resNo,
name: row.name,
note: "",
basis: canSecondPass ? "플랫폼 DB에는 있으나 구글시트에서 매칭되는 셀을 찾지 못함(체크인 ±1일 셀의 예약번호·전화번호·예약자명까지 대조해도 없음)" : "플랫폼 DB에는 있으나 구글시트에서 매칭되는 셀을 찾지 못함",
fromSheet: false
});
});
});
reconciled.forEach(r => {
delete r._dupFullGroup;
});
if (replacedUnconfirmed.size) {
reconciled = reconciled.filter((r, i) => !replacedUnconfirmed.has(i));
}
const dupGroups = {};
reconciled.forEach(r => {
if (!r.fromSheet || !r.resNo) return;
if (r.sheetAmount === null || r.sheetAmount === undefined || r.sheetAmount === 0) return;
const dateKey = fmtDate(r.date);
if (!dateKey) return;
const k = (r.channel || "") + "|" + normKey(r.resNo) + "|" + dateKey;
(dupGroups[k] = dupGroups[k] || []).push(r);
});
Object.values(dupGroups).forEach(group => {
const byAmount = {};
group.forEach(r => {
(byAmount[r.sheetAmount] = byAmount[r.sheetAmount] || []).push(r);
});
Object.values(byAmount).forEach(sameAmtGroup => {
const distinctRooms = new Set(sameAmtGroup.map(r => r.room).filter(Boolean));
if (distinctRooms.size < 2) return;
const roomList = Array.from(distinctRooms).map(roomDisp).join("·");
const dateStr = fmtDate(sameAmtGroup[0].date);
const amtStr = Number(sameAmtGroup[0].sheetAmount).toLocaleString("ko-KR");
const dupNote = `시트 중복 의심 — 같은 예약번호·같은 금액(${amtStr}원)이 같은 날짜(${dateStr})에 서로 다른 방 ${distinctRooms.size}곳(${roomList})에 입력됨 — 한 예약이 같은 날 두 방에 동시에 들어갈 수 없으므로 중복 입력 가능성`;
sameAmtGroup.forEach(r => {
r.note = r.note ? r.note + " / " + dupNote : dupNote;
});
});
});
(function attachBuilding() {
const bldByRes = {};
platformFilesData.forEach(e => (e.rows || []).forEach(p => {
if (!p.bld) return;
[ p.resNo, p.resNoFull ].forEach(k => {
const nk = normKey(k);
if (nk) bldByRes[nk] = p.bld;
});
}));
const KO = {
main: "본관",
annex: "신관"
};
reconciled.forEach(r => {
const sb = r.room ? roomBld(r.room) : "";
const pb = r.resNo ? bldByRes[normKey(r.resNo)] || "" : "";
r.bld = sb || pb;
if (sb && pb && sb !== pb && r.status !== "취소건") {
const n = `동 다름 — 플랫폼은 ${KO[pb]} 객실 예약인데 시트는 ${roomDisp(r.room)}호에 적힘 — 확인 필요`;
r.note = r.note ? r.note + " / " + n : n;
}
});
})();
document.getElementById("summaryCard").classList.remove("hidden");
document.getElementById("tableCard").classList.remove("hidden");
const chSel = document.getElementById("channelFilter");
const channels = Array.from(new Set(reconciled.map(r => r.channel).filter(Boolean)));
chSel.innerHTML = '<option value="">전체</option>' + channels.map(c => `<option value="${c}">${c}</option>`).join("");
const monthSel = document.getElementById("monthFilter");
const months = Array.from(new Set(reconciled.map(r => monthKeyOf(fmtDate(r.date) || "")).filter(m => m !== "(월미상)"))).sort();
monthSel.innerHTML = '<option value="">전체</option>' + months.map(m => `<option value="${m}">${m}</option>`).join("");
monthSel.value = "";
reconAutoRange = null;
{
const ds = [];
platformFilesData.forEach(e => (e.rows || []).forEach(r => {
if (r.checkin) ds.push(r.checkin);
if (r.checkout && r.checkin && r.checkout > r.checkin) ds.push(v3dAddDays(r.checkout, -1));
}));
ds.sort();
if (ds.length) reconAutoRange = {
from: ds[0],
to: ds[ds.length - 1]
};
}
document.getElementById("reconDateFrom").value = reconAutoRange ? reconAutoRange.from : "";
document.getElementById("reconDateTo").value = reconAutoRange ? reconAutoRange.to : "";
populateDateFilterOptions();
renderAgg();
diag("[대조] 총 대조 건수", reconciled.length);
applyFilters();
try {
window.__srPlat = __srPlatSnap();
if (window.__srRenderDay) window.__srRenderDay();
} catch (e) {
diag("[대조] 그날 표 연결 오류", e && e.message);
}
})();
}
function __readSheet(statusEl, file, diag, updateReconSheetStatusNote, ciAttachReport, maybeEnableRun, renderRevenue, saveSheetCache, tryWingsReconcile) {
return (function(bytes) {
try {
let wb = null;
try {
const nameOnly = XLSX.read(bytes, {
type: "array",
bookSheets: true
});
const yearCandidates = nameOnly.SheetNames.filter(n => /^\d{4}(\([^)]*\))?$/.test(String(n).trim()));
if (yearCandidates.length) {
const fastWb = XLSX.read(bytes, {
type: "array",
sheets: yearCandidates,
cellNF: true,
cellStyles: true
});
const fast = findMatrixSheet(fastWb);
if (fast.name && fast.dateCount >= 5) wb = fastWb;
}
} catch (fastErr) {}
if (!wb) {
statusEl.textContent = "파일 읽는 중... (시트 수가 많아 다소 시간이 걸릴 수 있습니다)";
wb = XLSX.read(bytes, {
type: "array",
cellNF: true,
cellStyles: true
});
}
const {name: name, dateCount: dateCount} = findMatrixSheet(wb);
if (!name || dateCount < 5) {
const kind = guessWorkbookKind(wb);
const hint = kind && kind !== "reservationSheet" ? " " + WRONG_FILE_HINT[kind] : ' (3행에 날짜가 가로로 나열된 "연도 이름(예: 2026)" 시트가 있는 예약표 원본인지 확인해주세요.)';
statusEl.textContent = "날짜 매출 매트릭스 시트를 찾지 못했습니다." + hint;
return;
}
const ws = wb.Sheets[name];
try {
if (typeof window.srOnWorkbook === "function") window.srOnWorkbook(wb, file.name);
} catch (srErr) {}
try {
if (typeof window.ctOnReservationWb === "function") window.ctOnReservationWb(wb, file.name, bytes);
} catch (ctErr) {}
try {
sheetPlatformColors = readPlatformColors(bytes) || sheetPlatformColors;
} catch (colErr) {}
const __pairs = (() => {
const out = [];
wb.SheetNames.forEach(n => {
const m = String(n).trim().match(/^(\d{4})\((본관|신관)\)$/);
if (m && wb.Sheets[n]) out.push({
n: n,
b: m[2] === "본관" ? "main" : "annex",
y: m[1]
});
});
const y0 = (String(name).trim().match(/^(\d{4})/) || [])[1];
const pick = out.filter(o => !y0 || o.y === y0);
const mn = pick.find(o => o.b === "main"), an = pick.find(o => o.b === "annex");
return mn && an ? [ mn, an ] : null;
})();
window.__seochoDual = !!__pairs;
const __list = __pairs ? __pairs.map(p => ({
ws: wb.Sheets[p.n],
b: p.b,
n: p.n
})) : [ {
ws: wb.Sheets[name],
b: "",
n: name
} ];
sheetRows = [];
occupancyRows = [];
sheetCells = [];
miscFeeRows = [];
sheetCacheSchemaStale = false;
let __nights = [], __spans = [], __spanFail = false;
const __dates = new Set;
const __bookCount = {};
const __books = {};
for (const __S of __list) {
const ws = __S.ws;
const __rx = n => __S.b === "annex" ? Number("3" + n) : n;
const range = XLSX.utils.decode_range(ws["!ref"]);
const mloc = ciLocateMatrix(ws);
const DATE_ROW = mloc ? mloc.dateRow : 2;
const ROOM_COL = mloc && mloc.roomCol >= 0 ? mloc.roomCol : 3;
const FIRST_DATE_COL = mloc && mloc.firstDateCol >= 0 ? mloc.firstDateCol : 9;
const dateCols = [];
for (let c = FIRST_DATE_COL; c <= range.e.c; c++) {
const addr = XLSX.utils.encode_cell({
r: DATE_ROW,
c: c
});
const cell = ws[addr];
if (cell && looksLikeDateCell(cell)) {
const d = excelSerialToDate(cell.v);
if (d) dateCols.push({
c: c,
date: d
});
}
}
let roomEndR = Math.min(range.e.r, DATE_ROW + 600);
for (let r = DATE_ROW + 1; r <= roomEndR; r++) {
let hit = false;
for (let c = 0; c <= Math.min(range.e.c, 20); c++) {
const cc = ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
if (cc && typeof cc.v === "string" && (cc.v.includes("매출 반영") || cc.v.includes("매출 미반영"))) {
hit = true;
break;
}
}
if (hit) {
roomEndR = r - 1;
break;
}
}
const roomRows = [];
const roomSeen = new Set;
for (let r = DATE_ROW + 1; r <= roomEndR; r++) {
const dCell = ws[XLSX.utils.encode_cell({
r: r,
c: ROOM_COL
})];
if (dCell && dCell.v !== null && dCell.v !== "") {
const roomNum = typeof dCell.v === "number" ? dCell.v : parseInt(String(dCell.v).replace(/[^0-9]/g, ""), 10);
if (!isNaN(roomNum) && roomNum >= 100 && roomNum <= 9999 && !roomSeen.has(roomNum)) {
roomSeen.add(roomNum);
roomRows.push({
r: r,
room: __rx(roomNum)
});
}
}
}
const matrixMoved = DATE_ROW !== 2 || ROOM_COL !== 3 || FIRST_DATE_COL < 9;
window.__ciSheetReport = matrixMoved ? {
items: [ {
label: "날짜 헤더 행",
col: DATE_ROW + 1 + "행",
header: "",
method: "content",
why: `날짜 ${dateCols.length}개가 가로로 나열된 행`
}, {
label: "호수 열",
col: ciColLetter(ROOM_COL) + "열",
header: "",
method: "content",
why: `객실번호 ${roomRows.length}개가 세로로 나열된 열`
}, {
label: "첫 날짜 열",
col: ciColLetter(FIRST_DATE_COL) + "열",
header: "",
method: "content",
why: "날짜 헤더의 시작 위치"
} ],
warnings: [],
headerInferred: false
} : null;
let miscStartR = null, miscEndR = null;
for (let r = 0; r <= Math.min(range.e.r, 400) && (miscStartR === null || miscEndR === null); r++) {
for (let c = 0; c <= Math.min(range.e.c, 20); c++) {
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
if (!cell || typeof cell.v !== "string") continue;
if (miscStartR === null && cell.v.includes("매출 반영") && !cell.v.includes("매출 미반영")) miscStartR = r;
if (miscEndR === null && cell.v.includes("매출 미반영")) miscEndR = r;
}
}
if (miscStartR !== null && miscEndR !== null && miscEndR > miscStartR) {
dateCols.forEach(dc => {
let sumForDate = 0;
for (let r = miscStartR; r < miscEndR; r++) {
const cell = ws[XLSX.utils.encode_cell({
r: r,
c: dc.c
})];
if (cell && typeof cell.v === "number") sumForDate += cell.v;
}
if (sumForDate) miscFeeRows.push({
date: dc.date,
amount: sumForDate
});
});
}
dateCols.forEach(dc => {
roomRows.forEach(rr => {
const addr = XLSX.utils.encode_cell({
r: rr.r,
c: dc.c
});
const cell = ws[addr];
if (!cell) return;
const comment = cell.c && cell.c[0] && cell.c[0].t ? cell.c[0].t : null;
const isNumericAmount = typeof cell.v === "number";
if (!isNumericAmount && !comment) return;
const amount = isNumericAmount ? cell.v : 0;
const channel = extractChannelFromComment(comment);
const resNo = extractReservationNo(comment);
const nonOta = isNonOtaCase(comment);
const noComment = !comment || !String(comment).trim();
occupancyRows.push({
date: dc.date,
room: rr.room,
amount: amount
});
sheetCells.push({
date: dc.date,
room: rr.room,
amount: amount,
channel: channel,
reservationNo: resNo,
guestName: extractGuestName(comment),
nonOta: nonOta,
noComment: noComment,
rawComment: comment
});
if (!channel || !resNo) return;
sheetRows.push({
date: dc.date,
room: rr.room,
amount: amount,
channel: channel,
reservationNo: resNo,
nonOta: nonOta,
comment: comment
});
});
});
dateCols.forEach(dc => __dates.add(fmtDate(dc.date)));
__nights = __nights.concat(buildSheetNights(ws, dateCols, roomRows));
try {
__spans = __spans.concat(buildSheetSpans(ws, dateCols, roomRows) || []);
} catch (spErr) {
__spanFail = true;
console.warn("병합 범위 읽기 실패", spErr);
}
__bookCount[__S.n] = roomRows.length;
__books[__S.b || "main"] = buildSheetBook(ws, dateCols, roomRows, miscStartR, miscEndR, DATE_ROW);
}
sheetBooks = __books.main && __books.annex ? __books : null;
sheetBook = sheetBooks ? mergeBooks(__books.main, __books.annex) : __books.main || __books.annex || null;
sheetDates = Array.from(__dates).sort();
sheetNights = __nights;
sheetNightsApprox = false;
sheetSpans = __spanFail ? null : __spans;
diag("[시트] 예약표 기준", `객실수 ${sheetBook.R}, 월 블록 ${Object.keys(sheetBook.months).length}개, 수식 점검 ${sheetBook.issues.length}건`);
diag("[시트] 밤 단위 원장", `${sheetNights.length}건 (유상 ${sheetNights.filter(n => n.k === "sold").length} · 무상 ${sheetNights.filter(n => n.k === "comp").length} · 하드블럭 ${sheetNights.filter(n => n.k === "hb").length} · 고장 ${sheetNights.filter(n => n.k === "ooo").length})`);
diag("[시트] 인식 시트명", __list.map(o => o.n + (o.b ? `(객실 ${__bookCount[o.n] || 0})` : "")).join(" + ") + (window.__seochoDual ? " — 신관 호수는 윙스 방식(앞에 3)으로 내부 구분" : ""));
diag("[시트] 날짜×객실 셀 중 점유(occupied)로 인식된 건", occupancyRows.length);
diag("[시트] 그 중 채널+예약번호 모두 확인된 건(금액대조 대상)", sheetRows.length);
diag("[시트] 기타비용(객실번호 없는 부가매출) 인식 행범위", miscFeeRows.length ? `시트 ${__list.length}개, 날짜 ${miscFeeRows.length}건, 합계 ${miscFeeRows.reduce((s, o) => s + o.amount, 0).toLocaleString()}원` : '탐지 안됨("매출 반영"/"매출 미반영" 안내문을 찾지 못함)');
statusEl.textContent = (window.__seochoDual ? `본관·신관 두 시트 함께 읽음 (본관 ${occupancyRows.filter(o => Number(o.room) < 3000).length} · 신관 ${occupancyRows.filter(o => Number(o.room) >= 3000).length}). ` : "") + `완료: 점유 셀 ${occupancyRows.length}건 인식 (채널·예약번호까지 확인된 금액대조 대상 ${sheetRows.length}건 — 소유주/워크인 등은 매출현황 탭에서 함께 집계됨, 기타비용 ${miscFeeRows.reduce((s, o) => s + o.amount, 0).toLocaleString()}원 별도 집계). 이 결과는 브라우저에 저장되어 다시 열어도 유지됩니다.`;
updateReconSheetStatusNote();
ciAttachReport(statusEl, window.__ciSheetReport, "sheet");
maybeEnableRun();
sheetDataLoadedAt = Date.now();
renderRevenue();
sheetCacheOldBuild = null;
saveSheetCache({
fileName: file.name,
sheetName: name
});
tryWingsReconcile();
} catch (err) {
statusEl.textContent = "오류: " + err.message;
console.error(err);
}
});
}
function __readPlatform(file, renderPlatformFileRow, diag, customAlert) {
return (function(e) {
try {
const bytes = new Uint8Array(e.target.result);
const id = ++fileIdSeq;
if (isEncryptedOfficeFile(bytes)) {
const entry = {
id: id,
file: file,
feePct: 0,
needsPassword: true,
encryptedBytes: bytes
};
platformFilesData.push(entry);
renderPlatformFileRow(entry);
diag("[플랫폼] " + file.name, "비밀번호로 보호됨 — 입력 대기 중");
return;
}
const wb = XLSX.read(bytes, {
type: "array"
});
const entry = {
id: id,
file: file,
wb: wb,
feePct: 0,
rawBytes: bytes
};
platformFilesData.push(entry);
ciPreparePlatform(entry);
const ws = wb.Sheets[wb.SheetNames[0]];
const range = XLSX.utils.decode_range(ws["!ref"]);
const {rowVals: headers} = findHeaderRow(ws, range);
const chName = detectChannel(headers) || entry.ciChannel;
entry.feePct = chName ? CHANNEL_DEFS[chName].defaultFeePct : 15;
parsePlatformFile(entry);
renderPlatformFileRow(entry);
diag("[플랫폼] " + file.name + " 인식 채널", entry.channelType || "미인식");
diag("[플랫폼] " + file.name + " 파싱 건수", entry.rows.length);
} catch (err) {
console.error(err);
customAlert(file.name + " 처리 중 오류: " + err.message);
}
});
}
/* ==== 옮김 끝 ==== */
function __runDay(o, run) {
  o = o || {};
  if ('sheetRows' in o) sheetRows = o.sheetRows; if ('sheetCacheSchemaStale' in o) sheetCacheSchemaStale = !!o.sheetCacheSchemaStale;
  const alerts = [], el = id => ({ id, value: id === 'tolerance' ? String(o.tolerance || 0) : '', textContent: '', innerHTML: '', classList: { add() {}, remove() {}, toggle() {} } });
  const els = {}, doc = { getElementById: id => els[id] || (els[id] = el(id)) };
  const win = {};
  run(doc, win, m => alerts.push(String(m)), () => {}, () => {}, () => {}, () => {}, () => null);
  return { reconciled, reconPlatformSource, reconAutoRange, alerts, notice: els.compareNotice ? els.compareNotice.textContent : '' };
}
// 예약표 읽기 창구: 원본 콜백을 가짜 화면 함수와 함께 부른다(암호 파일은 부르기 전에 풀어서 넘긴다)
function __loadSheet(bytes, name, mk) {
  const st = { textContent: '' }, alerts = [];
  const noop = () => {};
  mk(st, { name: name || '' }, noop, noop, noop, noop, noop, noop, noop)(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  return { status: st.textContent, rows: sheetRows.length, cells: sheetCells.length };
}
// 플랫폼 파일 창구: 원본 onload에 파일 내용을 그대로 넘긴다
function __addPlatform(bytes, name, mk) {
  const alerts = [];
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  mk({ name: name || '' }, () => {}, () => {}, m => alerts.push(String(m)))({ target: { result: u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength) } });
  const e = platformFilesData[platformFilesData.length - 1] || null;
  return { alerts, entry: e && { channel: e.channelType || null, rows: (e.rows || []).length, needsPassword: !!e.needsPassword } };
}
G.OPS = G.OPS || {}; G.OPS.Settle = G.OPS.Settle || {}; G.OPS.Settle.recon = { excelSerialToDate, normKey, parseAmount, extractChannelFromComment, extractReservationNo, isNonOtaCase, extractGuestName, pctRoundEps, resNoOrderKey, nightsBetween, buildSheetBook, mergeBooks, buildSheetSpans, buildSheetNights, CHANNEL_DEFS, detectChannel, findHeaderRow, parsePlatformFile, cmPayOf, mmStayOf, cmCompare, mmRun, mmParseSettle, MM_LABEL, findChannelDef, platExportEdge, isAfterExport, normRoom, monthKeyOf, roomBld, v3dAddDays, RES_ERR_TYPES, fmtWon0, dupSplitOk, dupSplitText, sheetRows, sheetCacheSchemaStale, reconciled, reconPlatformSource, reconAutoRange, findMatrixSheet, guessWorkbookKind, WRONG_FILE_HINT, readPlatformColors, ciLocateMatrix, looksLikeDateCell, ciColLetter, miscFeeRows, occupancyRows, sheetNights, sheetBooks, ciPreparePlatform, isEncryptedOfficeFile, fileIdSeq,
  setPlatformColors: v => { sheetPlatformColors = v; }, getPlatformColors: () => sheetPlatformColors,
  setInputs: o => { if ('sheetCells' in o) sheetCells = o.sheetCells; if ('sheetDates' in o) sheetDates = o.sheetDates; if ('sheetSpans' in o) sheetSpans = o.sheetSpans; if ('sheetBook' in o) sheetBook = o.sheetBook; if ('platformFilesData' in o) platformFilesData = o.platformFilesData; if ('mmSettleFiles' in o) mmSettleFiles = o.mmSettleFiles; __mmIdx = null; },
  runMonth: (M, tol) => { mmRun(M, tol); return mmResult; },
  runDay: o => __runDay(o, __runCompare),
  loadSheet: (bytes, name) => __loadSheet(bytes, name, __readSheet),
  addPlatform: (bytes, name) => __addPlatform(bytes, name, __readPlatform),
  clearPlatforms: () => { platformFilesData = []; },
  state: () => ({ sheetRows, sheetCells, sheetDates, sheetSpans, sheetBook, sheetBooks, sheetNights, occupancyRows, miscFeeRows, platformFilesData, sheetCacheSchemaStale }) };
})(typeof window !== "undefined" ? window : globalThis);
// ==== 정산 엔진 사본 끝
  var E = window.OPS.Settle.recon, st0 = E.state, tx = null;
  E.state = function () { var s = st0(); if (tx === null || tx.of !== s.sheetNights) tx = { of: s.sheetNights, list: stTexts_(E, wb, s) }; s.sheetTexts = tx.list; return s; };   // 엔진 결과는 그대로, 글자 금액 칸 목록만 덧붙임
  return E;
}
// 금액이 글자로 적힌 칸(재검수 ③ F6): 엔진은 숫자 칸만 금액으로 읽어, 글자 "66,000"은 색이 있어도 소리 없이 빠진다. 날짜 · 방만 알려 화면이 정상 완료로 끝내지 않게 한다(금액 · 글은 보내지 않음)
//   메모 · 색과 상관없이 모두 — 메모가 있어도 엔진은 0원으로 읽고, 「현장결제」 메모면 화면이 0원을 알리지 않는다. 숫자 0 · 빈칸은 글자가 아니라 들어가지 않는다. 고장 · 보수 글, 전화 · 긴 번호는 금액으로 보지 않는다.
function stAmtText_(v) {
  if (typeof v !== 'string') return false;
  var s = v.normalize('NFKC').trim();
  if (!s || /고장|보수|하자|배정\s*불가|수리|공사|점검|사용\s*불가|OOO|out\s*of\s*order/i.test(s) || /\d{2,4}-\d{3,4}-\d{4}/.test(s)) return false;
  if (/[₩\\]\s*\d{1,3}(,?\d{3})+(?![\d,])|(^|[^\d,.])\d{1,3}(,?\d{3})+(\.\d+)?\s*(원|won|KRW)(?!룸)/i.test(s)) return true;   // 돈 표시가 붙어 있으면 금액
  if (/\d\s*만\s*(\d{1,4}\s*천?\s*)?(원|$)/.test(s)) return true;   // 6만 6천 · 6만원 (「2만 6세」 · 「3만 명」은 아님)
  if (/^\d{5,8}(\.0+)?$/.test(s)) return /00(\.0+)?$/.test(s);       // 쉼표 없는 숫자는 00으로 끝날 때만 — 붙여 쓴 날짜(261210 · 20261210) · 번호는 00으로 끝나지 않는다
  var re = /(^|[^\d,.])(\d{1,3}(?:,\d{3})+)(?![\d,])(?!\s*(?:호|연결|객실|룸|실))/g, m;
  while ((m = re.exec(s))) { var g = m[2].split(','); if (g[0].length < 3 || !g.every(function (x) { var t = +x.slice(-2); return t >= 1 && t <= 24; })) return true; }   // 「501,502」처럼 묶음마다 끝이 01~24인 세 자리 = 방 목록
  return false;
}
function stTexts_(E, wb, s) {
  var pair = wb.SheetNames.filter(function (n) { return /^\d{4}\((본관|신관)\)$/.test(n); }), dual = E.roomBld(101) === 'main', out = [], dates = {};
  (s.sheetDates || []).forEach(function (d) { dates[d] = 1; });
  if (!s.sheetNights) return out;
  var names = dual ? pair : [(E.findMatrixSheet(wb) || {}).name];
  names.forEach(function (n) {
    var ws = wb.Sheets[n], L = ws && E.ciLocateMatrix(ws); if (!L || L.roomCol < 0 || L.firstDateCol < 0) return;
    var cols = [], span = {}, seen = {}, c, r, x;
    for (c = L.firstDateCol; c <= L.range.e.c; c++) { x = ws[stCell_(L.dateRow, c)]; if (x && E.looksLikeDateCell(x)) { var d = stYmd_(E.excelSerialToDate(x.v)); if (dates[d]) cols.push([c, d]); } }
    (ws['!merges'] || []).forEach(function (m) { span[m.s.r + '|' + m.s.c] = m.e.c; });
    for (r = L.dateRow + 1; r <= Math.min(L.range.e.r, L.dateRow + 600); r++) {
      for (c = 0; c <= Math.min(20, L.range.e.c); c++) { x = ws[stCell_(r, c)]; if (x && typeof x.v === 'string' && /매출 (미)?반영/.test(x.v)) return; }   // 엔진과 같게: 기타 결제 칸부터는 방이 아님
      x = ws[stCell_(r, L.roomCol)]; if (!x || x.v === null || x.v === undefined || x.v === '') continue;
      var no = typeof x.v === 'number' ? x.v : parseInt(String(x.v).replace(/[^0-9]/g, ''), 10); if (!(no >= 100 && no <= 9999) || seen[no]) continue; seen[no] = 1;
      var room = dual && /신관/.test(n) ? Number('3' + no) : no;
      cols.forEach(function (q) {
        var y = ws[stCell_(r, q[0])]; if (!y || !stAmtText_(y.v)) return;
        var end = span[r + '|' + q[0]] || q[0], ds = cols.filter(function (z) { return z[0] >= q[0] && z[0] <= end; });
        ds.forEach(function (z) { out.push({ d: z[1], room: room, ad: q[1], n: ds.length }); });
      });
    }
  });
  return out;
}

// ==== 보내는 묶음(결정 270 · 272 = 가) — 엔진이 읽은 결과에서 메모 원문 · 손님 이름 · 전화번호를 빼고 정산 값과 뒤섞은 낱말만 남긴다 ====
// 화면(settle/sheet-sync.js)이 같은 열쇠(salt)로 플랫폼 파일 값을 뒤섞어 같은지 본다. 열쇠는 OPS 서버에서 받아 실행 중에만 쓴다(저장 안 함).
// 뒤섞은 값 = HMAC-SHA256(열쇠, 종류 + '|' + 값) 앞 6바이트(48비트)를 base64url 8글자로. 종류 글자:
//   R 예약번호(normKey) · K 메모의 영숫자 덩어리(3자 이상, normKey) · D 메모의 숫자 덩어리(6자 이상) · L 메모의 한 줄(#·공백 뺀, 20자 이하)
//   P 메모 숫자를 모두 이은 것의 8자리 창(전화 끝 8자리 대조) · Q 전화 모양의 앞 7 · 8자리 · W 메모 낱말(소문자, 2자 이상)
//   N 이름 낱말(글자만 — 이어진 1~3개를 붙인 것, 한글 3~6자는 끝 한 글자 뺀 것도)
//   H 메모 앞 80자 · B 메모 전체(빈칸 하나로) — 같은 메모 묶기에만 씀
var ST_B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
var ST_RATE_LINE = /^[ \t]*(\d{4})[ \t]*[-./년][ \t]*(\d{1,2})[ \t]*[-./월][ \t]*(\d{1,2})[ \t]*일?\.?[ \t]*(?:\([^)\n]*\))?[ \t]*\t[ \t]*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{4,})(?:\.\d+)?(?=[ \t]|$)/gm;   // = recon.js MM_RATE_LINE(시험이 대조)
var ST_KEEP = { '야놀자': 10, '여기어때': 8, '트립토파즈': 7, 'FLAT 자체예약': 99 };   // 예약번호 앞부분(예약 시각 · 순번) — 엔진 resNoOrderKey가 읽는 만큼만 그대로 둔다
// HMAC-SHA256(순수 JS, 열쇠 블록을 미리 계산) — 메모 낱말이 수십만 개라 Utilities.computeHmacSha256Signature(호출마다 느림) 대신 쓴다.
// 결과는 표준 HMAC과 같다(시험: tools/qa/settle-sync-test.js가 Node crypto와 대조). 같은 값은 한 번만 계산(캐시).
var ST_K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
function stUtf8_(s) { var o = []; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) { var d = s.charCodeAt(i + 1); if (d >= 0xdc00 && d < 0xe000) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } } if (c < 0x80) o.push(c); else if (c < 0x800) o.push(0xc0 | c >> 6, 0x80 | c & 63); else if (c < 0x10000) o.push(0xe0 | c >> 12, 0x80 | c >> 6 & 63, 0x80 | c & 63); else o.push(0xf0 | c >> 18, 0x80 | c >> 12 & 63, 0x80 | c >> 6 & 63, 0x80 | c & 63); } return o; }
function stBlk_(H, m, i, w) {
  for (var t = 0; t < 16; t++) w[t] = m[i + 4 * t] << 24 | m[i + 4 * t + 1] << 16 | m[i + 4 * t + 2] << 8 | m[i + 4 * t + 3];
  for (t = 16; t < 64; t++) { var x = w[t - 15], y = w[t - 2]; w[t] = w[t - 16] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3) + w[t - 7] + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) | 0; }
  var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
  for (t = 0; t < 64; t++) {
    var t1 = h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + ST_K[t] + w[t] | 0;
    var t2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
    h = g; g = f; f = e; e = d + t1 | 0; d = c; c = b; b = a; a = t1 + t2 | 0;
  }
  H[0] = H[0] + a | 0; H[1] = H[1] + b | 0; H[2] = H[2] + c | 0; H[3] = H[3] + d | 0; H[4] = H[4] + e | 0; H[5] = H[5] + f | 0; H[6] = H[6] + g | 0; H[7] = H[7] + h | 0;
}
function stShaFrom_(H0, msg, pre) {   // H0 = 앞 블록(pre바이트)까지 계산한 상태
  var H = H0.slice(), m = msg.slice(), l = pre + msg.length, w = new Array(64);
  m.push(0x80); while (m.length % 64 !== 56) m.push(0);
  var bl = l * 8; m.push(0, 0, 0, Math.floor(bl / 0x100000000) & 255, bl >>> 24 & 255, bl >>> 16 & 255, bl >>> 8 & 255, bl & 255);
  for (var i = 0; i < m.length; i += 64) stBlk_(H, m, i, w);
  var o = []; for (i = 0; i < 8; i++) o.push(H[i] >>> 24 & 255, H[i] >>> 16 & 255, H[i] >>> 8 & 255, H[i] & 255); return o;
}
function stMac_(salt) {
  var IV = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], k = stUtf8_(String(salt)), w = new Array(64);
  if (k.length > 64) k = stShaFrom_(IV, k, 0); while (k.length < 64) k.push(0);
  var hi = IV.slice(), ho = IV.slice();
  stBlk_(hi, k.map(function (x) { return x ^ 0x36; }), 0, w); stBlk_(ho, k.map(function (x) { return x ^ 0x5c; }), 0, w);
  var memo = {};
  return function (msg) { var c = memo[msg]; if (c) return c; return (memo[msg] = stShaFrom_(ho, stShaFrom_(hi, stUtf8_(String(msg)), 64), 64)); };
}
function stB64_(b) { var s = ''; for (var i = 0; i < 6; i += 3) { var x = ((b[i] & 255) << 16) | ((b[i + 1] & 255) << 8) | (b[i + 2] & 255); s += ST_B64[(x >> 18) & 63] + ST_B64[(x >> 12) & 63] + ST_B64[(x >> 6) & 63] + ST_B64[x & 63]; } return s; }
function stTk_(mac, t, v) { return t + stB64_(mac(t + '|' + v)); }
function stNorm_(s) { return s === null || s === undefined ? '' : String(s).replace(/[^0-9a-zA-Z]/g, '').toUpperCase(); }
// 메모 하나 → 뒤섞은 낱말 묶음(글자 하나 + 8글자씩 이어 붙인 문자열)
function stMemoToks_(mac, text) {
  var out = {}, add = function (t, v) { if (v) out[stTk_(mac, t, v)] = 1; };
  var s = String(text), m, re;
  re = /[0-9A-Za-z]+/g; while ((m = re.exec(s))) if (m[0].length >= 3) add('K', stNorm_(m[0]));
  re = /\d{6,}/g; while ((m = re.exec(s))) add('D', m[0]);
  s.split('\n').forEach(function (l) { var t = l.trim(); if (t.charAt(0) === '#') t = t.slice(1); if (t && t.length <= 20) add('L', t); });
  // 전화 끝 8자리(엔진: 메모 숫자를 모두 이어 붙인 글에 플랫폼 전화 끝 8자리가 들어 있나). 전화번호는 숫자 덩어리 끝에서 끝나므로
  //   이어 붙인 숫자에서 "덩어리가 끝나는 자리"로 끝나는 8자리만 만든다(2026-12-18 — 모든 자리로 만들면 요금 · 금액 줄 때문에 묶음이 커짐)
  var dg = '', rn = /\d+/g; while ((m = rn.exec(s))) { dg += m[0]; if (dg.length >= 8) add('P', dg.slice(-8)); }
  (s.match(/0\d{1,3}[-\s.]?\d{3,4}[-\s.]?\d{4}/g) || []).forEach(function (t) { var p = t.replace(/\D/g, ''); add('Q', p.slice(0, 7)); add('Q', p.slice(0, 8)); });
  s.toLowerCase().replace(/,/g, ' ').split(/[\s\/\-·_]+/).forEach(function (t) { t = t.replace(/[^0-9a-z가-힣]/g, ''); if (t.length >= 2) add('W', t); });
  var runs = s.toLowerCase().split(/[^a-z가-힣]+/).filter(Boolean);
  runs.forEach(function (r, i) {
    var cat = '';
    for (var j = i; j < Math.min(runs.length, i + 3); j++) { cat += runs[j]; if (cat.length > 20) break; if (cat.length >= 2) add('N', cat); }
    if (/^[가-힣]{3,6}$/.test(r)) add('N', r.slice(0, -1));   // "홍길동님" → 홍길동(뒤 한 글자 존칭)
  });
  return Object.keys(out).sort().join('');
}
// 낱말 사전(v2, 2026-12-20 — 신관 묶음 저장 시간 초과 57014 고침): 메모 낱말의 약 80%가 여러 메모에 되풀이된다(실측: 신관 11월 46만 5천 번 중 서로 다른 값 9만 1천).
//   두 메모 이상에 나오는 낱말은 묶음 맨 위 tk에 한 번만(많이 나오는 순), 메모에는 그 번호(x)만 남긴다. 한 메모에만 나오는 낱말은 지금처럼 t에 그대로.
//   번호 글자: 번호를 작은 것부터 늘어놓고 앞 번호와의 간격(-1)을 base64url 글자에 5비트씩 — 큰 자리 먼저, 마지막 글자가 아니면 +32.
//   받는 쪽(settle/sheet-sync.js)은 t + 사전[x]로 v1과 같은 낱말 모음을 다시 만든다 → 대조 결과는 같다(시험 tools/qa/settle-sync-test.js).
function stVarint_(n) { var g = ST_B64.charAt(n & 31); n = Math.floor(n / 32); while (n > 0) { g = ST_B64.charAt(32 | (n & 31)) + g; n = Math.floor(n / 32); } return g; }
function stPack_(memo) {
  var cnt = {}, gids = Object.keys(memo);
  gids.forEach(function (g) { var t = memo[g].t; for (var i = 0; i + 9 <= t.length; i += 9) { var k = t.substr(i, 9); cnt[k] = (cnt[k] || 0) + 1; } });
  var dict = Object.keys(cnt).filter(function (k) { return cnt[k] > 1; }).sort(function (a, b) { return cnt[b] - cnt[a] || (a < b ? -1 : a > b ? 1 : 0); });
  var at = {}; dict.forEach(function (k, i) { at[k] = i; });
  var out = {};
  gids.forEach(function (g) {
    var M = memo[g], t = M.t, solo = '', ix = [];
    for (var i = 0; i + 9 <= t.length; i += 9) { var k = t.substr(i, 9); if (at[k] === undefined) solo += k; else ix.push(at[k]); }
    ix.sort(function (a, b) { return a - b; });
    var x = '', prev = -1; ix.forEach(function (n) { x += stVarint_(n - prev - 1); prev = n; });
    out[g] = { h: M.h, b: M.b, o: M.o, pay: M.pay, rate: M.rate, t: solo, x: x };
  });
  return { tk: dict.join(''), memo: out };
}
// 부킹 · 익스피디아 메모의 결제 · 수수료 · 정산 숫자 → 엔진 cmPayOf가 같은 값을 다시 읽는 줄(숫자와 고정 낱말뿐)
function stPayText_(E, raw) {
  var L = [], b = E.cmPayOf(raw, '부킹닷컴'), x = E.cmPayOf(raw, '익스피디아');
  if (b) { L.push('총 요금 ' + b.g); L.push('수수료 및 기타 비용 ' + b.f); }
  if (x) {
    if (x.g !== null) L.push('총 고객 결제 금액 ' + x.g);
    if (x.n >= 0) { L.push('총 지불금 ' + x.n); if (x.f !== null && !(x.g !== null && x.f === x.g - x.n)) L.push('Expedia Group 수수료 ' + x.f); }
    else L.push('Expedia Group 수수료 ' + x.f);
  }
  return L.join('\n');
}
function stYmd_(d) { return d instanceof Date ? d.toISOString().slice(0, 10) : String(d || '').slice(0, 10); }
// E = ST_(wb)로 예약표를 읽은 엔진. o = { mac(문자열) → 바이트 배열, months: ['YYYY-MM', …] }
// → { dual, parts: [{ ym, bld, payload, cells, nights }] } — 메모 원문 · 손님 이름 · 전화 · 예약번호 전체는 어디에도 없다
function stPayload_(E, o) {
  var st = E.state(), mac = o.mac, want = {}; (o.months || []).forEach(function (m) { want[m] = 1; });
  var dual = E.roomBld(101) === 'main';   // 본관 · 신관 두 탭을 함께 읽었으면 신관 호수 앞에 3(엔진 roomBld)
  var bldOf = function (room) { return dual && Number(room) >= 3000 ? 'annex' : 'main'; };
  var parts = {}, P = function (ym, bld) { var k = ym + '|' + bld; return parts[k] || (parts[k] = { ym: ym, bld: bld, cells: [], nights: [], spans: [], memo: {}, toks: {}, r4: {}, ledger: [], checks: [] }); };
  // 예약번호 → 같은 꼴(글자 종류 · 길이)의 가짜 번호. 앞부분은 엔진 순서 판단(resNoOrderKey)에 필요한 만큼만 남긴다
  var tokOf = {}, used = {};
  var resTok = function (raw, chKey) {
    if (!raw) return '';
    raw = String(raw); if (tokOf[raw]) return tokOf[raw];
    var keep = E.resNoOrderKey(chKey, raw) ? (ST_KEEP[chKey] || 0) : 0, salt = 0, t;
    do {
      var b = mac('T|' + stNorm_(raw) + (salt ? '|' + salt : '')).concat(mac('U|' + stNorm_(raw) + (salt ? '|' + salt : ''))), n = 0, i = 0; t = '';
      for (var j = 0; j < raw.length; j++) {
        var ch = raw.charAt(j), isD = /\d/.test(ch), isU = /[A-Z]/.test(ch), isL = /[a-z]/.test(ch);
        if (!(isD || isU || isL)) { t += ch; continue; }
        if (n++ < keep) { t += ch; continue; }
        var v = b[i++ % b.length] & 255;
        t += isD ? String(v % 10) : String.fromCharCode((isU ? 65 : 97) + v % 26);
      }
      if (++salt >= 200) keep = 0;   // 앞부분을 다 남긴 번호(스테이션)가 이미 쓰인 가짜 번호와 같으면 끝나지 않던 것(613) — 그때는 앞부분도 바꾼다
    } while ((used[stNorm_(t)] && used[stNorm_(t)] !== stNorm_(raw)) || (stNorm_(t) === stNorm_(raw) && keep < 99 && salt < 50));
    used[stNorm_(t)] = stNorm_(raw); tokOf[raw] = t;
    return t;
  };
  // 글자 그대로 두는 번호(ST_KEEP 99)를 먼저 맡아 두어 다른 번호의 가짜 번호가 피해 가게 한다(613)
  [[st.sheetCells, 'channel', 'reservationNo'], [st.sheetNights, 'ch', 'res']].forEach(function (x) { (x[0] || []).forEach(function (c) { var raw = String(c[x[2]] || ''), k = E.findChannelDef(c[x[1]]) || ''; if (raw && ST_KEEP[k] >= 99 && E.resNoOrderKey(k, raw)) used[stNorm_(raw)] = stNorm_(raw); }); });
  var memoGid = {};
  var gidOf = function (part, raw) {
    if (!raw || !String(raw).trim()) return '';
    var g = memoGid[raw];
    if (!g) {
      g = memoGid[raw] = stTk_(mac, 'G', raw).slice(1);
      var body = String(raw).replace(/\s+/g, ' ').trim(), lines = String(raw).split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
      var rates = []; ST_RATE_LINE.lastIndex = 0; var m; while ((m = ST_RATE_LINE.exec(raw))) rates.push(m[0]);
      memoGid[raw + '\u0000'] = { h: stTk_(mac, 'H', body.slice(0, 80)).slice(1), b: stTk_(mac, 'B', body).slice(1), o: /소유주/.test(lines[0] || '') ? 1 : 0, pay: stPayText_(E, raw), rate: rates.join('\n'), t: stMemoToks_(mac, raw) };
    }
    part.memo[g] = memoGid[raw + '\u0000'];
    return g;
  };
  (st.sheetCells || []).forEach(function (c) {
    var d = stYmd_(c.date), ym = d.slice(0, 7); if (!want[ym]) return;
    var p = P(ym, bldOf(c.room)), chKey = E.findChannelDef(c.channel) || '', tk = resTok(c.reservationNo, chKey);
    if (tk) p.r4[tk] = stNorm_(c.reservationNo).slice(-4);
    p.cells.push([d, c.room, c.amount, c.channel || '', tk, c.nonOta ? 1 : 0, c.noComment ? 1 : 0, gidOf(p, c.rawComment)]);
  });
  (st.sheetNights || []).forEach(function (n) {
    var ym = String(n.d).slice(0, 7); if (!want[ym]) return;
    var p = P(ym, bldOf(n.room)), tk = n.res ? (tokOf[n.res] || resTok(n.res, E.findChannelDef(n.ch) || '')) : '';
    if (tk) p.r4[tk] = stNorm_(n.res).slice(-4);
    p.nights.push([n.d, n.room, n.k, n.a, n.ch || '', n.no ? 1 : 0, n.ad || '', n.n || 1, tk]);
  });
  (st.sheetSpans || []).forEach(function (s, i) { var ym = String(s.ad).slice(0, 7); if (want[ym]) P(ym, bldOf(s.room)).spans.push(s.rooms ? [s.room, s.ad, s.n, i, s.rooms] : [s.room, s.ad, s.n, i]); });   // i = 원래 순서
  var books = st.sheetBooks || { main: st.sheetBook };
  Object.keys(want).forEach(function (ym) {
    ['main', 'annex'].forEach(function (b) {
      var bk = books[b]; if (!bk) return;
      var days = {}; Object.keys(bk.days || {}).forEach(function (d) { if (d.slice(0, 7) === ym) days[d] = bk.days[d]; });
      var months = {}; if (bk.months && bk.months[ym]) months[ym] = bk.months[ym];
      P(ym, b).book = { R: bk.R, days: days, months: months, issues: (bk.issues || []).filter(function (i) { return !i.month || i.month === ym; }) };
    });
    var pm = P(ym, 'main');
    pm.dates = (st.sheetDates || []).filter(function (d) { return d.slice(0, 7) === ym; });
    pm.misc = (st.miscFeeRows || []).filter(function (r) { return stYmd_(r.date).slice(0, 7) === ym; }).map(function (r) { return [stYmd_(r.date), r.amount]; });
    pm.colors = E.getPlatformColors() || null;
  });
  // 예약 1건 = 1줄(3A ①) · 매일 자동 점검(3A ④) — 예약번호는 가짜 번호(id)와 뒤 4자리만
  Object.keys(parts).forEach(function (k) {
    var p = parts[k], grp = {}, seen = {};
    p.nights.forEach(function (n) {
      var id = n[8] || (n[1] + '|' + n[6]), g = grp[id] || (grp[id] = { id: id, r4: n[8] ? p.r4[n[8]] : '', rooms: {}, in: n[0], last: n[0], n: 0, amt: 0, ch: n[4], k: n[2] });
      g.rooms[n[1]] = 1; if (n[0] < g.in) g.in = n[0]; if (n[0] > g.last) g.last = n[0]; g.n++; g.amt += Number(n[3]) || 0;
      if (n[2] === 'sold' && !(Number(n[3]) > 0)) p.checks.push({ k: 'zero', d: n[0], room: n[1], r4: g.r4 });
      if (n[2] === 'sold' && !n[8] && !n[5] && n[4] && n[0] === n[6]) p.checks.push({ k: 'nores', d: n[0], room: n[1], r4: '' });
      if (n[8]) { var sk = n[8] + '|' + n[0]; if (seen[sk] !== undefined && seen[sk] !== n[1]) p.checks.push({ k: 'dup', d: n[0], room: n[1], r4: g.r4 }); seen[sk] = n[1]; }
    });
    p.ledger = Object.keys(grp).sort().map(function (id) { var g = grp[id]; return { id: id, r4: g.r4, rooms: Object.keys(g.rooms).map(Number).sort(function (a, b) { return a - b; }), in: g.in, last: g.last, n: g.n, amt: Math.round(g.amt), ch: g.ch, k: g.k }; });
  });
  // F6: 글자로 적힌 금액 칸 — 종류 'txt' · 금액 0. 장부 · 매일 점검을 만든 뒤에 넣어 다른 숫자는 그대로다(모르는 종류라 옛 화면은 건너뜀)
  (st.sheetTexts || []).forEach(function (x) { var ym = x.d.slice(0, 7); if (want[ym]) P(ym, bldOf(x.room)).nights.push([x.d, x.room, 'txt', 0, '', 0, x.ad, x.n, '']); });
  // 이 묶음은 글자 금액을 확인했다는 표시 1줄(방 없음 — 본관 0 · 신관 3000) — 없으면 옛 스크립트가 보낸 묶음이라 화면이 "아직 확인하지 못함"을 보인다. Code.gs가 옛 판이라 목록이 안 넘어오면 표시하지 않는다
  if (st.sheetTexts) Object.keys(parts).forEach(function (k) { var p = parts[k]; if (p.cells.length) p.nights.push([p.ym + '-01', p.bld === 'annex' ? 3000 : 0, 'txtok', 0, '', 0, '', 1, '']); });
  return {
    dual: dual,
    parts: Object.keys(parts).sort().map(function (k) {
      var p = parts[k], toks = {};
      var pk = stPack_(p.memo);
      var payload = { v: 2, dual: dual, spanFail: st.sheetSpans === null, cells: p.cells, nights: p.nights, spans: p.spans, tk: pk.tk, memo: pk.memo, r4: p.r4, ledger: p.ledger, checks: p.checks, book: p.book || null };
      var rmap = {}; Object.keys(p.r4).forEach(function (t) { rmap[stTk_(mac, 'R', used[stNorm_(t)])] = t; });   // 플랫폼 번호를 뒤섞어 이 표에서 찾으면 → 가짜 번호
      payload.rmap = rmap;
      if (o.hid) payload.hid = o.hid(p.bld, p.ym);   // 숨긴 객실 줄(결정 497) — 다른 칸(cells · nights …)은 숨긴 줄도 그대로 담음, 빼는 것은 화면
      if (p.bld === 'main') { payload.dates = p.dates || []; payload.misc = p.misc || []; payload.colors = p.colors || null; }
      return { ym: p.ym, bld: p.bld, payload: payload, cells: p.cells.length, nights: p.nights.length };
    })
  };
}

/* ======== 청소 정산 — 구글 청소표에서 자동(DB 규칙 0102, docs/청소정산-드라이브자동-설계.md) ========
 * 「MMDD 청소표」 하나를 정산 엔진(js/settle/clean.js 사본, 아래)으로 읽어 방마다 "결과"만 남긴다: 호수 · 객실구분 · 종류 · 판정 · 까닭 코드 · 완료 · 배달 수.
 * 읽지 않는 칸: 비번 · 연락처 · 연락수단 · 발송확인(머리글을 먼저 보고 그 앞에서 멈춤). 메모는 여기서 판정에만 쓰고 글은 보내지 않는다(결정 69 · 91).
 * 담당 이름 자리는 「추가」 표시를 찾느라 지나가지만 「추가」가 아닌 글자는 바로 버린다(엔진에도 넣지 않음).
 * 같은 결과 확인: tools/qa/clean-settle-test.js — 같은 가짜 청소표를 파일 올리기로 읽은 것 = 이 경로. */
var CS_SHEETS = { main: /^청소표\s*\(\s*본관\s*\)$/, annex: /^청소표\s*\(\s*신관\s*\)$/, tab: /^정산$/ };
var CS_NEVER = /비번|비밀번호|도어락|연락처|연락수단|발송확인|전화|phone|tel/i, CS_HDR = 12;
function csS_(v) { return (v === null || v === undefined ? '' : String(v)).trim(); }
function csNm_(t) { return "'" + String(t).replace(/'/g, "''") + "'"; }
// 전화번호처럼 보이는 숫자 덩어리는 판정 전에 바꾼다 — 파일 올리기(settle/clean-calc.js scrub)와 같은 식
//   시간 범위 뒤에 호수가 띄어쓰기로 이어진 메모("13-21 1208")는 앞의 시간만 남기고 뒤는 그대로 가린다(2026-12-27)
function csMask_(v) { return v.replace(/\+?\d[\d\- ().]{6,}\d/g, function (m) { if (m.replace(/\D/g, '').length < 8) return m; var t = /^(\d{1,2})\s*-\s*(\d{1,2})(?=\s+[1-9]\d{2,3}(?!\d))/.exec(m); return (t && +t[1] < +t[2] && +t[2] <= 24 ? t[0] + ' ' : '') + '(연락처)'; }); }
// 머리글 줄 → 읽을 칸. { col, reads: [칸 번호…] } | { code }
function csCols_(row) {
  var col = {}, reads = [], c;
  (row || []).forEach(function (x, i) { var v = csS_(x); if (i > 40) return; if (v === '호수') col.room = i; else if (v === '객실구분') col.type = i; else if (v === '청소') col.kind = i; else if (v === '배달' || v === '배달(문앞)' || v === '배달 횟수') col.deliv = i; });
  if (col.type === undefined) (row || []).some(function (x, i) { if (i > 40 || csS_(x) !== '타입') return false; col.type = i; return true; });   // 2026-12-28: 신관 9/19 · 9/20은 「객실구분」을 「타입」으로 적음. 「객실구분」이 있으면 그 칸만 쓴다
  if (col.room === undefined || col.type === undefined || col.kind === undefined) return { code: 'header' };
  for (c = col.kind + 1; c <= col.kind + 5; c++) { if (CS_NEVER.test(csS_(row[c]))) break; reads.push(c); }
  if (reads.length < 2) return { code: 'header' };   // 메모 · 완료 자리가 비번 · 연락처 칸이면 읽지 않고 멈춤
  [col.room, col.type, col.kind, col.deliv].forEach(function (x) { if (x !== undefined && reads.indexOf(x) < 0) reads.push(x); });
  return { col: col, reads: reads.sort(function (a, b) { return a - b; }) };
}
// 탭 목록 → 첫 번째로 읽을 범위(머리글 12행 · 날짜 칸 A1:G5 · 정산 탭)
function csHead_(props) {
  var o = { tabs: {}, ranges: [], keys: [] };
  Object.keys(CS_SHEETS).forEach(function (k) { var p = (props || []).filter(function (x) { return CS_SHEETS[k].test(String(x.title).trim()); })[0]; if (p) o.tabs[k] = p; });
  ['main', 'annex'].forEach(function (b) { var p = o.tabs[b]; if (!p) return; o.ranges.push(csNm_(p.title) + '!A' + CS_HDR + ':AO' + CS_HDR, csNm_(p.title) + '!A1:G5'); o.keys.push(b + '.h', b + '.d'); });
  if (o.tabs.tab) { o.ranges.push(csNm_(o.tabs.tab.title) + '!A1:AZ200'); o.keys.push('tab'); }
  return o;
}
// 두 번째로 읽을 범위(본문): 이어진 칸끼리 묶음
function csBody_(p, cols) {
  var runs = [], last = Math.min((p.gridProperties || {}).rowCount || 1000, 1500);
  cols.reads.forEach(function (c) { var l = runs[runs.length - 1]; if (l && l[1] === c - 1) l[1] = c; else runs.push([c, c]); });
  return runs.map(function (r) { return { c: r[0], range: csNm_(p.title) + '!' + stCol_(r[0]) + (CS_HDR + 1) + ':' + stCol_(r[1]) + last }; });
}
function csCell_(v) { return typeof v === 'number' ? { t: 'n', v: v } : typeof v === 'boolean' ? { t: 'b', v: v } : { t: 's', v: String(v) }; }
// 시트의 시각 값(하루 = 1) → 14:00
function csHm_(v) { var m = Math.round(v * 1440) % 1440; return ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + m % 60).slice(-2); }
// 메모에 "11-15"만 적으면 시트가 11월 15일(날짜 값)로 바꿔 둔다 → 시간 범위로 되돌림(시작 8~12 · 끝 22 이하 · 시작 < 끝일 때만 — 진짜 날짜를 시간으로 읽지 않게). 파일 올리기 memoMd와 같은 식
// 뒤 시각을 네 자리로 붙여 적은 메모 "10-1630" → "10-16:30"(정시 · 30분만, 시작 7시부터 · 시작 < 끝 ≤ 23시). settle/clean-calc.js memoHm과 같은 식
function csHm4_(v) { return v.replace(/(^|[^\d\-~∼:.])(\d{1,2})\s*([-~∼])\s*(\d{2})([03]0)(?![\d\-:.])/, function (m, p, a, t, b, n) { return +a >= 7 && +a < +b && +b <= 23 ? p + a + t + b + ':' + n : m; }); }
function csMd_(v) { if (v !== Math.floor(v) || v < 4e4 || v > 6e4) return ''; var d = new Date((v - 25569) * 864e5), a = d.getUTCMonth() + 1, b = d.getUTCDate(); return a >= 8 && a < b && b <= 22 ? a + '-' + b : ''; }
function csBlank_(v) { return v === '' || v === null || v === undefined; }
// 한 동 → 엔진이 읽는 시트. body = [{ c, values }]
function csSheet_(cols, headRow, dates, body) {
  var ws = {}, mr = CS_HDR - 1, mc = 6, put = function (r, c, x) { ws[stCell_(r, c)] = x; if (r > mr) mr = r; if (c > mc) mc = c; };
  (dates || []).forEach(function (row, r) { (row || []).forEach(function (v, c) { if (typeof v === 'number' && v > 4e4 && v < 6e4) put(r, c, { t: 'n', v: v, z: 'yyyy-mm-dd' }); }); });
  cols.reads.forEach(function (c) { if (!csBlank_(headRow[c]) && c <= 40) put(CS_HDR - 1, c, csCell_(c === cols.col.type ? '객실구분' : headRow[c])); });
  var memo = cols.col.kind + 1, timeval = {};
  body.forEach(function (b) { (b.values || []).forEach(function (row, i) { (row || []).forEach(function (v, j) {
    if (csBlank_(v)) return;
    var c = b.c + j, r = CS_HDR + i, x = csCell_(v);
    if (c >= cols.col.kind + 3 && c <= cols.col.kind + 5 && c !== cols.col.deliv && c !== cols.col.room && c !== cols.col.type && !/^\s*추가\s*(건|청소|정비|요청)?\s*$/.test(csS_(v))) return;
    if (x.t === 's' && (c === memo || c === cols.col.kind)) { x.v = csMask_(x.v); if (c === memo) x.v = csHm4_(x.v); }
    if (c === memo && x.t === 'n' && v > 0 && v < 1) { timeval[r + 1] = 1; x = { t: 's', v: csHm_(v) }; }   // 메모에 시각 값(글자 아님)을 넣은 방 — 사람이 보는 대로 14:00으로 읽음(파일 올리기 scrub과 같은 식)
    if (c === memo && x.t === 'n' && csMd_(v)) { timeval[r + 1] = 2; x = { t: 's', v: csMd_(v) }; }
    put(r, c, x);
  }); }); });
  ws['!ref'] = 'A1:' + stCell_(mr, mc);
  return { ws: ws, timeval: timeval };
}
var CS_TYPE = { 'Family Suite': 'FS', 'Family Twin': 'FT', 'Standard Twin': 'ST', 'Studio Double': 'SD' };
var CS_WHY = { '': '', '청소 안 함 표현': 'neg', '시간 기입 없음': 'time', '노쇼': 'noshow', '정비X 표기': 'x', '추가건 표시(시간 없음)': 'add', '일부 공간만 청소 제외': 'part', '청소유형 없음': 'nokind', '완료 칸 「누락」': 'omit', '완료 칸 「청소취소」': 'canc', '완료 칸 「청소 X」': 'clnx', '완료 칸 「입실금지」': 'noin', '완료 칸 「객실차감」': 'cut', '완료 칸 「미퇴실」': 'stay', '완료 칸 「청소취소 배달만」': 'dlv' };
// 엔진 결과(한 동) → 보낼 줄. 엔진의 안내 글 · 메모 · 모르는 종류의 글자는 넣지 않고 코드만
function csPack_(d, day, timeval) {
  var iss = d.issues.map(function (x) { var code = x.code === 'other' && /^"준비\s*완료"/.test(x.text) ? 'ready' : x.code; return [code, x.room, x.row]; });
  var list = d.list.map(function (x) {
    var why = CS_WHY[x.reason]; if (why === undefined) throw new Error('모르는 까닭');
    if (timeval[x.row]) iss.push(['timeval', x.room, x.row]);
    if (timeval[x.row] === 2) iss.push(['timeval', x.room, x.row]);   // 두 번 = 날짜 값을 시간으로 되돌린 방(화면이 「확인 필요」로 보임). 새 코드를 만들면 서버 함수를 먼저 배포해야 해서 두 번으로 알림
    return [x.room, x.type ? CS_TYPE[x.type] || x.type : '', x.kind, x.status === 'count' ? 1 : x.status === 'skip' ? 0 : 2, why, x.review ? 1 : 0, x.done ? 1 : x.mark || 0, x.deliv || 0, x.row];
  });
  return { v: 2, rows: d.rows, dcol: d.hasDelivCol ? 1 : 0, dsum: d.delivSum || 0, dm: d.date === day ? 0 : 1, list: list, iss: iss, tab: {} };
}
// 정산 탭 → 그 달 날짜별 건수(금액 · 단가는 넣지 않음)
function csTab_(CL, values, ym) {
  var ws = {}, mr = 0, mc = 0, isD = function (v) { return typeof v === 'number' && v > 4e4 && v < 6e4 && v === Math.floor(v); };
  (values || []).forEach(function (row, r) { (row || []).forEach(function (v, c) {
    if (csBlank_(v)) return; var x = csCell_(v);
    if (isD(v) && [row[c - 1], row[c + 1]].some(function (n) { return isD(n) && Math.abs(n - v) === 1; })) x.z = 'yyyy-mm-dd';   // 이어지는 날짜 줄만 날짜로(금액을 날짜로 보지 않게)
    ws[stCell_(r, c)] = x; if (r > mr) mr = r; if (c > mc) mc = c;
  }); });
  ws['!ref'] = 'A1:' + stCell_(mr, mc);
  var pk = CL.pickTab(ws), days, out = { main: {}, annex: {}, odd: {} }; ws = pk.ws; days = CL.parseSettleSheet(ws).days;   // 같은 날짜 표가 두 벌이면 나눈 표 하나만(js/settle/clean-tab.js)
  ['main', 'annex'].forEach(function (b) { out.odd[b] = pk.odd[b].filter(function (d) { return d.slice(0, 7) === ym; }); });
  ['main', 'annex'].forEach(function (b) { Object.keys(days[b]).forEach(function (d) {
    if (d.slice(0, 7) !== ym) return; var o = {};
    Object.keys(days[b][d]).forEach(function (k) { var p = k.split('|'), n = days[b][d][k]; if (n > 0 && n < 1000 && n === Math.floor(n)) o[(CS_TYPE[p[0]] || p[0]) + (p[1] ? '|' + p[1] : '')] = n; });
    if (Object.keys(o).length) out[b][d] = o;
  }); });
  // 「나이트」 · 「청소 차감」 줄(대표 결정 484: 계산에 넣지 않음) — 값이 적힌 날이면 줄 수만 남겨 화면이 알린다
  var hdr = null, bld = null;
  for (var r = 0; r <= mr; r++) {
    var ds = {}, n = 0, c, lab = ''; for (c = 0; c <= mc; c++) { var x = ws[stCell_(r, c)]; if (x && x.z) { ds[c] = new Date(Date.UTC(1899, 11, 30) + x.v * 864e5).toISOString().slice(0, 10); n++; } }
    if (n >= 5) { hdr = ds; continue; } if (!hdr) continue;
    for (c = 0; c <= 5; c++) { var y = ws[stCell_(r, c)]; if (!y || y.t !== 's') continue; if (/^(A|B-1|B|C|D)\s*\(/.test(y.v.trim())) bld = 'main'; else if (/^(Family|Standard|Studio)/.test(y.v.trim())) bld = 'annex'; if (/나이트|차감/.test(y.v)) lab = y.v; }
    if (lab && bld) Object.keys(hdr).forEach(function (cc) { var z = ws[stCell_(r, +cc)], d = hdr[cc]; if (z && z.t === 'n' && z.v && d.slice(0, 7) === ym) { var o = out[bld][d] = out[bld][d] || {}; o.extra = (o.extra || 0) + 1; } });
  }
  return out;
}
// 파일 하나 읽기. get(범위들) → [{ values }], props = 탭 목록. → { parts: { main, annex }, codes: { main, annex } }
function csRead_(props, get, day) {
  var H = csHead_(props), out = { parts: {}, codes: {} }, got = {}, CL = CS_();
  if (!H.tabs.main && !H.tabs.annex) return { parts: {}, codes: { main: 'tab', annex: 'tab' } };
  get(H.ranges).forEach(function (v, i) { got[H.keys[i]] = (v && v.values) || []; });
  var cols = {}, want = [], own = [];
  ['main', 'annex'].forEach(function (b) {
    if (!H.tabs[b]) { out.codes[b] = 'tab'; return; }
    cols[b] = csCols_(got[b + '.h'][0]); if (cols[b].code) { out.codes[b] = cols[b].code; return; }
    csBody_(H.tabs[b], cols[b]).forEach(function (x) { want.push(x.range); own.push([b, x.c]); });
  });
  var body = { main: [], annex: [] };
  if (want.length) get(want).forEach(function (v, i) { body[own[i][0]].push({ c: own[i][1], values: (v && v.values) || [] }); });
  var tab = { main: {}, annex: {}, odd: {} };
  if (H.tabs.tab) { try { tab = csTab_(CL, got.tab, day.slice(0, 7)); } catch (e) { tab = { main: {}, annex: {}, odd: {} }; } }
  ['main', 'annex'].forEach(function (b) {
    if (out.codes[b]) return;
    var S = csSheet_(cols[b], got[b + '.h'][0], got[b + '.d'], body[b]), d = CL.omit(S.ws, CL.parseCleanSheet(CL.names(S.ws, b), b));
    if (d.error) { out.codes[b] = 'header'; return; }
    out.parts[b] = csPack_(d, day, S.timeval); out.parts[b].tab = tab[b]; if ((tab.odd[b] || []).length) out.parts[b].odd = tab.odd[b];
  });
  return out;
}
// 청소 정산 엔진 한 벌
function CS_() {
  var XLSX = { utils: stXlsx_({ SheetNames: [], Sheets: {} }).utils, SSF: { parse_date_code: function (v) { var d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; } } }, window = {};
// ==== 청소 엔진 사본 시작 — 자동 생성(tools/deploy/gsheet-settle-build.js), 손으로 고치지 않는다. 원본 js/settle/clean.js
/* 청소 정산 계산(나이트 오딧 CL 모듈) — 정산 엔진 분리(②, docs/정산엔진-재설계.md 3장). 이 파일은 tools/settle-extract.js가 만든다.
   원본: na/index.html 18573~19153줄(2026-12-06 판). 화면(DOM)·기기 저장을 쓰지 않는 순수 계산이다.
   엑셀 읽기는 전역 XLSX(SheetJS 0.18.5, na/·OPS와 같은 판)를 쓴다. 쓰는 곳: OPS.Settle.clean */
(function (G) {
/* ==== na/index.html에서 그대로 옮김(고치지 말 것 — tools/settle-extract.js --check가 대조) ==== */
const CL = function() {
const KINDS = [ "청소", "전체", "재실" ];
const TL = {
"Family Suite": "FS",
"Family Twin": "FT",
"Standard Twin": "ST",
"Studio Double": "SD"
};
const tl = t => TL[t] ? `${TL[t]} (${t})` : t;
const KIND_MAP = {
"객실청소": "청소",
"전체재실": "전체",
"재실청소": "재실"
};
const BLDG = {
main: {
name: "본관",
types: [ "A", "B-1", "B", "C", "D" ]
},
annex: {
name: "신관",
types: [ "Family Suite", "Family Twin", "Standard Twin", "Studio Double" ]
}
};
const ANNEX_CODE = {
FS: "Family Suite",
FT: "Family Twin",
ST: "Standard Twin",
SD: "Studio Double"
};
const DEFAULT_PRICES = {
main: {
A: {
"청소": 26e3,
"재실": 13e3
},
"B-1": {
"청소": 22e3,
"재실": 11e3
},
B: {
"청소": 22e3,
"재실": 11e3
},
C: {
"청소": 22e3,
"재실": 11e3
},
D: {
"청소": 18e3,
"재실": 7e3
},
"관리비": 7e6
},
annex: {
"Family Suite": {
"청소": 27e3,
"재실": 13500
},
"Family Twin": {
"청소": 27e3,
"재실": 13500
},
"Standard Twin": {
"청소": 23e3,
"재실": 11500
},
"Studio Double": {
"청소": 19e3,
"재실": 9500
},
"배달": 7e3,
"관리비": 7e6
}
};
const DELIVERY_ITEM = "(?:이불|침구|토퍼|베개|매트리스|메트리스|베드|침대|요\\s*이불)";
const DELIVERY_RES = [ new RegExp(DELIVERY_ITEM + "[^\\n/]{0,14}(?:추가|전달|배달|가져|갖다|옮|이동|운반|넣어|비치|세팅\\s*요청)"), new RegExp("(?:추가|엑스트라|여분)\\s*" + DELIVERY_ITEM), /D\s*재실\s*추가|배달\s*건|배달\s*요청/ ];
function deliveryKw(memo) {
for (const line of String(memo || "").split(/\n|\s\/\s/)) {
if (/말아|마세요|하지\s*마/.test(line)) continue;
for (const re of DELIVERY_RES) {
const m = line.match(re);
if (m) return m[0].replace(/\s+/g, " ").slice(0, 16);
}
}
return "";
}
const DELIVERY_HINT = {
test: memo => String(memo || "").split(/\n|\s\/\s/).some(line => !/말아|마세요|하지\s*마/.test(line) && DELIVERY_RES.some(re => re.test(line)))
};
const TIME_RE = /\d{1,2}\s*:\s*\d{2}|\d{1,2}\s*시|\d{1,2}\s*[~∼\-]\s*\d{1,2}(?!\d)|(?<!\d)\d{1,2}\s*[~∼]|[~∼]\s*\d{1,2}(?!\d)/;
const NEG_RE = /청소\s*(?:는|은|도)?\s*(?:[xX×✕]|안\s*해|안\s*함|않|없|필요\s*(?:없|[xX])|말아|하지\s*마|거절|거부|사양|원치|불필요|생략|패스|스킵|금지|노노|됐|괜찮)|노\s*청소|no\s*clean|\bDND\b|방해\s*금지|(?:요청|원|말씀|부르)\S{0,4}\s*때만|비품만|(?:교체|수거|회수|전달|요청|불출|지급)\s*만(?!\s*원)|(?:생수|수건|물|쓰레기)\s*만(?!\s*원)/gi;
const AREA_RE = /(?:침실|안방|작은\s*방|큰\s*방|거실|주방|부엌|욕실|화장실|베란다|바닥)\s*$/;
const POS_RE = /청소(?!\s*(?:는|은|도)?\s*(?:[xX×✕]|안|않|없|필요\s*없|말|거절|거부|사양|원치|불필요|생략|패스|스킵|금지))|정리|정비|시트|커버|침구\s*(?:교체|정리)|세면대|샤워|배수구|변기|화장실|욕실(?!\s*매트)|바닥|설거지|청결|꼼꼼|냄새/;
const SERVICE_RE = /수건|타올|타월|생수|물\s*\d|비품|휴지|화장지|티슈|쓰레기|쓰봉|봉투|세제|매트|칫솔|샴푸|린넨|슬리퍼/;
const SERVICE_VERB_RE = /요청|교체|수거|회수|불출|전달|지급|비치|문고리|문\s*앞/;
const COND_RE = /회신\s*(?:대기|없)|연락\s*(?:따로|주시면|오면|시)|\d\s*박\s*마다|격일|이틀에\s*한/;
function serviceJudge(kind, memoRaw) {
const memo = String(memoRaw || "");
let fullNeg = false, partialNeg = false, m;
NEG_RE.lastIndex = 0;
while (m = NEG_RE.exec(memo)) {
if (AREA_RE.test(memo.slice(Math.max(0, m.index - 8), m.index))) partialNeg = true; else fullNeg = true;
}
const hasPos = POS_RE.test(memo), hasTime = TIME_RE.test(memo);
if (fullNeg) return {
status: "skip",
reason: "청소 안 함 표현",
review: false
};
if (partialNeg && !hasPos) return {
status: "skip",
reason: "청소 안 함 표현",
review: true
};
if ((kind === "재실" || kind === "전체") && !hasTime) return {
status: "skip",
reason: "시간 기입 없음",
review: false
};
if (partialNeg) return {
status: "count",
reason: "일부 공간만 청소 제외",
review: true
};
return {
status: "count",
reason: "",
review: false
};
}
function serviceSkip(kind, memo) {
const j = serviceJudge(kind, memo);
return j.status === "skip" ? j.reason : "";
}
const pad = n => String(n).padStart(2, "0");
const dkey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const s = v => (v === null || v === undefined ? "" : String(v)).trim();
function cellDate(cell) {
if (!cell) return null;
if (cell.v instanceof Date) return new Date(cell.v.getFullYear(), cell.v.getMonth(), cell.v.getDate() + (cell.v.getHours() >= 12 ? 1 : 0));
if (cell.t === "n" && cell.z && /[ymd]/i.test(cell.z) && !/^[hms:\s\[\]]+$/i.test(cell.z) && cell.v > 2e4 && cell.v < 8e4) {
const o = XLSX.SSF.parse_date_code(cell.v);
return o ? new Date(o.y, o.m - 1, o.d) : null;
}
return null;
}
function get(ws, r, c) {
return ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
}
function val(ws, r, c) {
const x = get(ws, r, c);
return x ? x.v : null;
}
function emptyCounts(bldg) {
const o = {};
BLDG[bldg].types.forEach(t => {
o[t] = {
"청소": 0,
"전체": 0,
"재실": 0
};
});
return o;
}
function mapType(bldg, raw) {
const t = s(raw);
if (!t) return null;
if (bldg === "main") {
const k = t.replace(/\(.*?\)/g, "").replace(/\s+/g, "").toUpperCase();
return BLDG.main.types.includes(k) ? k : null;
}
const code = (t.match(/^[A-Za-z]{2}/) || [ "" ])[0].toUpperCase();
if (ANNEX_CODE[code]) return ANNEX_CODE[code];
const full = BLDG.annex.types.find(x => t.replace(/\s+/g, "").toLowerCase().startsWith(x.replace(/\s+/g, "").toLowerCase()));
return full || null;
}
function parseCleanSheet(ws, bldg) {
const range = XLSX.utils.decode_range(ws["!ref"]);
let hr = -1, col = {};
for (let r = 0; r <= Math.min(range.e.r, 40) && hr < 0; r++) {
const found = {};
for (let c = 0; c <= Math.min(range.e.c, 40); c++) {
const v = s(val(ws, r, c));
if (v === "호수") found.room = c; else if (v === "객실구분") found.type = c; else if (v === "청소") found.kind = c; else if (v === "배달" || v === "배달(문앞)" || v === "배달 횟수") found.deliv = c;
}
if (found.room !== undefined && found.type !== undefined && found.kind !== undefined) {
hr = r;
col = found;
}
}
if (hr < 0) return {
error: "헤더(호수·객실구분·청소)를 찾지 못했습니다."
};
col.memo = col.kind + 1;
col.done = col.kind + 2;
let date = null;
for (let r = 0; r < hr && !date; r++) for (let c = 0; c <= 6 && !date; c++) date = cellDate(get(ws, r, c));
const counts = emptyCounts(bldg), noShow = emptyCounts(bldg), skipped = emptyCounts(bldg);
const list = [], memoMap = {};
const issues = [], other = {}, seen = {};
let rows = 0;
const X_RE = /^(정비\s*[xX×✕]|미정비|정비\s*안\s*함|노쇼|no\s*show)$/i;
let delivSum = 0;
for (let r = hr + 1; r <= range.e.r; r++) {
const roomRaw = s(val(ws, r, col.room));
const room = (roomRaw.match(/\d{3,4}/) || [ "" ])[0];
if (!room) continue;
rows++;
const typeRaw = s(val(ws, r, col.type)), kindRaw = s(val(ws, r, col.kind));
const memo = s(val(ws, r, col.memo)), done = s(val(ws, r, col.done));
const rowNo = r + 1;
let deliv = 0;
if (col.deliv !== undefined) {
const dv = val(ws, r, col.deliv);
if (typeof dv === "number") deliv = Math.max(0, Math.round(dv)); else if (s(dv)) {
const m = s(dv).match(/\d+/);
deliv = m ? +m[0] : 1;
}
delivSum += deliv;
}
if (seen[room]) issues.push({
code: "dup",
room: room,
row: rowNo,
text: `같은 호수가 두 번 나옵니다(${seen[room]}행·${rowNo}행)`
});
seen[room] = seen[room] || rowNo;
const explicitX = X_RE.test(kindRaw.replace(/\s+/g, " ").trim());
if (!kindRaw) {
issues.push({
code: "nokind",
room: room,
row: rowNo,
text: "청소유형 비어 있음 — 집계 제외" + (deliv ? ` (배달 ${deliv}회는 집계)` : "")
});
if (deliv) list.push({
room: room,
row: rowNo,
type: mapType(bldg, typeRaw),
kind: "",
status: "none",
reason: "청소유형 없음",
review: false,
opt: "",
done: false,
memo: !!memo,
deliv: deliv
});
continue;
}
const kind = explicitX ? "정비X" : KIND_MAP[kindRaw.replace(/\s+/g, "")];
if (!kind) {
other[kindRaw] = (other[kindRaw] || 0) + 1;
issues.push({
code: "other",
room: room,
row: rowNo,
text: `"${kindRaw}" — 정산 탭에 해당 행 없음, 집계 제외`
});
continue;
}
const type = mapType(bldg, typeRaw);
if (!type) {
issues.push({
code: "notype",
room: room,
row: rowNo,
text: `객실구분 "${typeRaw || "(빈칸)"}"을 정산 행에 연결하지 못함 — 집계 제외`
});
continue;
}
const isNoShow = /노쇼|no\s*show/i.test(kindRaw + " " + done + " " + memo);
let addMark = false;
for (let cc = col.kind + 2; cc <= col.kind + 5; cc++) {
if (cc === col.memo || cc === col.deliv) continue;
if (/^\s*추가\s*(건|청소|정비|요청)?\s*$/.test(s(val(ws, r, cc)))) {
addMark = true;
break;
}
}
let j;
if (isNoShow) j = {
status: "skip",
reason: "노쇼",
review: false
}; else if (explicitX) j = {
status: "skip",
reason: "정비X 표기",
review: false
}; else j = serviceJudge(kind, memo);
if (addMark && j.status === "skip" && j.reason === "시간 기입 없음") j = {
status: "count",
reason: "추가건 표시(시간 없음)",
review: false
};
list.push({
room: room,
row: rowNo,
type: type,
kind: kind,
status: j.status,
reason: j.reason,
review: j.review,
opt: j.opt || "",
done: /완료/.test(done),
memo: !!memo,
deliv: deliv
});
memoMap[room] = memo;
if (j.status === "skip") {
if (KINDS.includes(kind)) skipped[type][kind]++;
if (isNoShow && KINDS.includes(kind)) noShow[type][kind]++;
if (j.reason !== "정비X 표기" && j.reason !== "노쇼") issues.push({
code: "skip",
room: room,
row: rowNo,
type: type,
kind: kind,
text: `정비 미실시(${j.reason}) — ${tl(type)} ${kind} 단가 제외`,
memo: memo.slice(0, 80)
});
if (/완료/.test(done) && j.reason === "시간 기입 없음") issues.push({
code: "skipdone",
room: room,
row: rowNo,
type: type,
kind: kind,
text: `완료 표시가 있는데 시간 기입이 없어 제외됨 — 실제로 정비했다면 판정 상세에서 인정하거나 기입란에 시간을 적어주세요`,
memo: memo.slice(0, 80)
});
if (explicitX && /완료/.test(done)) issues.push({
code: "xdone",
room: room,
row: rowNo,
type: type,
kind: kind,
text: `청소 칸은 정비X인데 완료 칸에 "완료" — 어느 쪽이 맞는지 확인`
});
} else counts[type][kind]++;
const dkw = deliveryKw(memo);
if (dkw) issues.push({
code: "delivery",
kw: dkw,
room: room,
row: rowNo,
type: type,
kind: kind,
text: `메모에 이불·침구 등 무거운 물품 전달 표기 — 배달(문앞) 후보 (객실은 ${tl(type)} ${kind}로 따로 집계됨)`,
memo: memo.slice(0, 60)
});
}
return {
date: date ? dkey(date) : null,
hasDelivCol: col.deliv !== undefined,
delivSum: delivSum,
counts: counts,
noShow: noShow,
skipped: skipped,
list: list,
memos: memoMap,
other: other,
issues: issues,
rows: rows
};
}
function parseSettleSheet(ws) {
const range = XLSX.utils.decode_range(ws["!ref"]);
const out = {
days: {
main: {},
annex: {}
},
prices: {
main: {},
annex: {}
},
sheetAmount: {},
sheetCounts: {
main: [],
annex: []
}
};
const dateRows = [];
for (let r = 0; r <= range.e.r; r++) {
const cols = {};
let n = 0;
for (let c = 0; c <= range.e.c; c++) {
const d = cellDate(get(ws, r, c));
if (d) {
cols[c] = dkey(d);
n++;
}
}
if (n >= 5) dateRows.push({
r: r,
cols: cols
});
}
const typeBldg = t => BLDG.main.types.includes(t) ? "main" : BLDG.annex.types.includes(t) ? "annex" : null;
for (let r = 0; r <= range.e.r; r++) {
for (let c = 0; c <= 5; c++) {
const lab = s(val(ws, r, c));
if (!lab) continue;
const hdr = dateRows.filter(x => x.r < r).pop();
if (!hdr) continue;
let bldg = null, type = null, kind = null;
const m = lab.match(/^(.+?)\s*\((청소|전체|재실)\)$/);
if (m) {
type = m[1].trim();
kind = m[2];
bldg = typeBldg(type);
} else if (/^배달/.test(lab)) {
kind = "배달";
bldg = s(val(ws, r - 1, c)).match(/^(.+?)\s*\(/) ? typeBldg(s(val(ws, r - 1, c)).match(/^(.+?)\s*\(/)[1].trim()) : null;
}
if (!bldg) continue;
Object.keys(hdr.cols).forEach(cc => {
const v = val(ws, r, +cc);
if (typeof v !== "number" || !v) return;
const day = hdr.cols[cc];
const D = out.days[bldg][day] = out.days[bldg][day] || {};
const key = kind === "배달" ? "배달" : type + "|" + kind;
D[key] = (D[key] || 0) + v;
});
}
}
for (let r = 0; r <= range.e.r; r++) for (let c = 0; c <= range.e.c; c++) {
const lab = s(val(ws, r, c));
const bm = lab.match(/^\[(본관|신관)\s*청소비\]$/);
if (!bm) continue;
const bldg = bm[1] === "본관" ? "main" : "annex";
for (let rr = r + 1; rr <= Math.min(range.e.r, r + 30); rr++) {
const L = s(val(ws, rr, c));
if (!L) continue;
if (L === "금액") {
out.sheetAmount[bldg] = val(ws, rr, c + 2);
continue;
}
if (L === "관리비") {
const v = val(ws, rr, c + 2);
if (typeof v === "number") out.prices[bldg].관리비 = v;
continue;
}
if (L === "합계") break;
const price = val(ws, rr, c + 3), cnt = val(ws, rr, c + 1);
if (/^배달/.test(L)) {
if (typeof price === "number") out.prices[bldg].배달 = price;
out.sheetCounts[bldg].push({
label: L,
types: [],
kind: "배달",
count: cnt,
amount: val(ws, rr, c + 2)
});
continue;
}
const m = L.match(/^(.+?)\s*\((청소|재실)\)$/);
if (!m || typeof price !== "number") continue;
const types = m[1].split("/").map(x => x.trim());
types.forEach(t => {
if (typeBldg(t) === bldg) {
out.prices[bldg][t] = out.prices[bldg][t] || {};
out.prices[bldg][t][m[2]] = price;
}
});
out.sheetCounts[bldg].push({
label: L,
types: types,
kind: m[2],
count: cnt,
amount: val(ws, rr, c + 2)
});
}
}
return out;
}
function mergePrices(base, extra) {
const p = JSON.parse(JSON.stringify(base));
[ "main", "annex" ].forEach(b => {
if (!extra || !extra[b]) return;
Object.keys(extra[b]).forEach(k => {
if (typeof extra[b][k] === "number") p[b][k] = extra[b][k]; else p[b][k] = Object.assign({}, p[b][k] || {}, extra[b][k]);
});
});
return p;
}
function deliveryPrice(prices, bldg) {
const P = prices[bldg] || {};
if (bldg === "main") return (P.D || {}).재실 || 0;
return P.배달 || 0;
}
function dayAmount(bldg, counts, delivery, prices) {
let sum = 0;
const P = prices[bldg];
BLDG[bldg].types.forEach(t => {
const c = counts[t] || {};
sum += ((c.청소 || 0) + (c.전체 || 0)) * ((P[t] || {}).청소 || 0) + (c.재실 || 0) * ((P[t] || {}).재실 || 0);
});
return sum + (delivery || 0) * deliveryPrice(prices, bldg);
}
function pasteColumn(bldg, counts, delivery) {
const lines = [];
BLDG[bldg].types.forEach(t => KINDS.forEach(k => {
const v = (counts[t] || {})[k] || 0;
lines.push(v ? String(v) : "");
}));
lines.push(delivery ? String(delivery) : "");
return lines.join("\n");
}
function checkSettle(st, prices) {
const res = {};
[ "main", "annex" ].forEach(b => {
const tot = {};
Object.values(st.days[b]).forEach(D => Object.keys(D).forEach(k => {
tot[k] = (tot[k] || 0) + D[k];
}));
const counts = emptyCounts(b);
Object.keys(tot).forEach(k => {
if (k === "배달") return;
const [t, kd] = k.split("|");
if (counts[t]) counts[t][kd] += tot[k];
});
const expect = dayAmount(b, counts, tot.배달 || 0, prices);
const rows = st.sheetCounts[b].map(x => {
let need;
if (x.kind === "배달") need = tot.배달 || 0; else need = x.types.reduce((a, t) => a + (counts[t] ? x.kind === "청소" ? counts[t].청소 + counts[t].전체 : counts[t].재실 : 0), 0);
if (b === "main" && x.kind === "재실" && x.types.length === 1 && x.types[0] === "D") need += tot.배달 || 0;
return {
label: x.label,
sheet: typeof x.count === "number" ? x.count : 0,
expect: need,
amount: x.amount
};
});
res[b] = {
totals: counts,
delivery: tot.배달 || 0,
expect: expect,
sheet: typeof st.sheetAmount[b] === "number" ? st.sheetAmount[b] : null,
rows: rows
};
});
return res;
}
function readWorkbook(wb) {
const pick = re => wb.SheetNames.find(n => re.test(String(n).trim()) && wb.Sheets[n]);
const nMain = pick(/^청소표\s*\(\s*본관\s*\)$/), nAnnex = pick(/^청소표\s*\(\s*신관\s*\)$/), nSettle = pick(/^정산$/);
const out = {
sheets: {
main: nMain || null,
annex: nAnnex || null,
settle: nSettle || null
}
};
if (nMain) out.main = parseCleanSheet(wb.Sheets[nMain], "main");
if (nAnnex) out.annex = parseCleanSheet(wb.Sheets[nAnnex], "annex");
if (nSettle) out.settle = parseSettleSheet(wb.Sheets[nSettle]);
return out;
}
return {
KINDS: KINDS,
BLDG: BLDG,
DEFAULT_PRICES: DEFAULT_PRICES,
deliveryPrice: deliveryPrice,
serviceSkip: serviceSkip,
serviceJudge: serviceJudge,
parseCleanSheet: parseCleanSheet,
parseSettleSheet: parseSettleSheet,
readWorkbook: readWorkbook,
mergePrices: mergePrices,
dayAmount: dayAmount,
pasteColumn: pasteColumn,
checkSettle: checkSettle,
emptyCounts: emptyCounts,
dkey: dkey
};
}();
/* ==== 옮김 끝 ==== */
G.OPS = G.OPS || {}; G.OPS.Settle = G.OPS.Settle || {}; G.OPS.Settle.clean = CL;
})(typeof window !== "undefined" ? window : globalThis);
// ==== 청소 엔진 사본 끝
// ==== 청소 정산 탭 고르기 사본 시작 — 자동 생성(tools/deploy/gsheet-settle-build.js), 손으로 고치지 않는다. 원본 js/settle/clean-tab.js
/* 청소 정산 엔진 앞뒤에 붙이는 규칙 두 가지: ① 「정산」 탭에서 읽을 표 고르기(pick) ② 완료 칸 「누락 · 청소취소 …」(omit, 아래). ① — 엔진(js/settle/clean.js parseSettleSheet)에 넘기기 전에 부른다.
   왜(2026-12-25): 엔진은 날짜 줄 아래에 같은 이름의 줄이 있으면 모두 더한다. 실제 탭(10 · 11 · 12월)에는 같은 날짜 표가 두 벌 있다 —
     위 = 청소 · 전체 · 재실을 나눈 표, 아래 = 전체를 청소에 합친 청구용 표. 둘을 더해 건수 · 배달이 두 배가 됐다.
   규칙: 줄 이름에 청소 · 전체 · 재실이 다 있는 표(나눈 표)만 읽는다. 자리(위 · 아래)로 고르지 않는다.
     그 날짜에 나눈 표가 없거나(합친 표만) 둘 이상이면 더하지도 고르지도 않고 odd에 날짜를 남긴다 → 화면 「탭 모양 확인」.
   엔진은 na/ 원본 그대로라 고치지 않는다. 파일 올리기(settle/clean-calc.js)와 구글 스크립트(Settle.gs 사본)가 이 파일 하나를 쓴다. */
(function (G) {
  "use strict";
  const KINDS = ["청소", "전체", "재실"], LAB_C = 5;   // 엔진이 줄 이름을 찾는 칸(0~5)
  // ws → { ws: 읽을 줄만 이름이 남은 사본, odd: { main: ["YYYY-MM-DD"], annex: [] } }
  function pick(ws, CL, XLSX) {
    const odd = { main: [], annex: [] }; if (!ws || !ws["!ref"]) return { ws, odd };
    const U = XLSX.utils, R = U.decode_range(ws["!ref"]), at = (r, c) => ws[U.encode_cell({ r, c })], p2 = n => String(n).padStart(2, "0");
    const dateOf = x => {   // 엔진 cellDate와 같은 기준
      if (!x) return ""; let y, m, d;
      if (x.v instanceof Date) { const t = new Date(x.v.getFullYear(), x.v.getMonth(), x.v.getDate() + (x.v.getHours() >= 12 ? 1 : 0)); y = t.getFullYear(); m = t.getMonth() + 1; d = t.getDate(); }
      else if (x.t === "n" && x.z && /[ymd]/i.test(x.z) && !/^[hms:\s\[\]]+$/i.test(x.z) && x.v > 2e4 && x.v < 8e4) { const o = XLSX.SSF.parse_date_code(x.v); if (!o) return ""; y = o.y; m = o.m; d = o.d; } else return "";
      return y + "-" + p2(m) + "-" + p2(d);
    };
    const bldOf = t => ["main", "annex"].find(b => CL.BLDG[b].types.includes(t)) || null, secs = []; let sec = null;
    for (let r = 0; r <= R.e.r; r++) {
      const cols = {}; for (let c = 0; c <= R.e.c; c++) { const d = dateOf(at(r, c)); if (d) cols[c] = d; }
      if (Object.keys(cols).length >= 5) { secs.push(sec = { cols, labs: [], T: {} }); continue; }
      if (!sec) continue;
      let cur = null;
      for (let c = 0; c <= LAB_C; c++) {
        const x = at(r, c), s = x && x.t === "s" ? String(x.v).trim() : ""; if (!s) continue;
        const m = s.match(/^(.+?)\s*\((청소|전체|재실)\)$/); if (m && bldOf(m[1].trim())) cur = { b: bldOf(m[1].trim()), key: m[1].trim() + "|" + m[2], kind: m[2] };
        sec.labs.push({ r, c });
      }
      if (cur) { const t = sec.T[cur.b] = sec.T[cur.b] || { rows: [], kinds: new Set(), keys: new Set(), twice: false }; if (t.keys.has(cur.key)) t.twice = true; t.keys.add(cur.key); t.kinds.add(cur.kind); sec.last = cur.b; }
      if (sec.last && sec.T[sec.last]) sec.T[sec.last].rows.push(r);   // 배달 · 나이트 줄은 바로 앞 구분 줄의 동
    }
    const out = Object.assign({}, ws), drop = (r, c) => { delete out[U.encode_cell({ r, c })]; };
    ["main", "annex"].forEach(b => {
      const mine = secs.filter(s => s.T[b]), full = mine.filter(s => KINDS.every(k => s.T[b].kinds.has(k))), has = (s, d) => Object.values(s.cols).includes(d);
      const days = [...new Set(mine.flatMap(s => Object.values(s.cols)))].sort();
      const badDay = new Set(days.filter(d => { const f = full.filter(s => has(s, d)); return f.length !== 1 || f[0].T[b].twice; })); odd[b] = [...badDay];
      mine.forEach(s => {
        const rows = new Set(s.T[b].rows);
        if (!full.includes(s)) { s.labs.forEach(x => { if (rows.has(x.r)) drop(x.r, x.c); }); return; }
        Object.keys(s.cols).forEach(c => { if (badDay.has(s.cols[c])) rows.forEach(r => drop(r, +c)); });
      });
    });
    return { ws: out, odd };
  }
  // 완료 칸 글(대표 결정 515 = 가 「누락」 · 518 = 나 「청소취소 · 청소 X · 입실금지 · 객실차감 · 미퇴실」): 건수 · 금액에서 빼고 「확인 필요」로. 엔진이 센 방만 바꾼다(이미 뺀 방은 그대로)
  //   그 말로 시작하면(띄어쓰기 · 뒤에 붙은 글 상관없음) 해당, "완료"가 함께 있으면 아님. 뒤에 「배달」이 붙었으면(예: 청소취소 배달만) 청소만 빼고 배달은 세지도 지어내지도 않고 따로 묻는다(dlv)
  //   밖으로 나가는 것은 정해 둔 코드뿐 — 완료 칸 글 그대로는 보내지 않는다
  const TAIL = " — 청구에서 뺌. 실제로 정비했으면 판정 상세에서 인정";
  const OMITS = [["omit", "누락", /^누락/], ["canc", "청소취소", /^청소취소/], ["clnx", "청소 X", /^청소[xX×✕╳]/], ["noin", "입실금지", /^입실금지/], ["cut", "객실차감", /^객실차감/], ["stay", "미퇴실", /^미퇴실/], ["dlv", "청소취소 배달만", null]]
    .map(([code, word, re]) => ({ code, word, re, why: `완료 칸 「${word}」`, text: code === "dlv" ? "완료 칸이 청소는 안 하고 배달만 — 청소는 청구에서 뺌. 배달 1회로 셀지 확인해 「실제」 칸에 넣기" : `완료 칸이 「${word}」${TAIL}` }));
  const flat = v => String(v === null || v === undefined ? "" : v).replace(/\s+/g, "");
  const omitOf = v => { const t = flat(v); if (/완료/.test(t)) return null; const o = OMITS.find(x => x.re && x.re.test(t)); return o && /배달/.test(t) ? OMITS.find(x => x.code === "dlv") : o || null; };
  // 완료 대신 적힌 글(세는 것은 그대로, 화면에 보이기만): 0 = 빈칸, 아는 말은 번호, 모르는 글은 9(글자는 보내지 않음)
  const MARKS = { 2: "확인", 3: "후배정", 4: "프론트완", 5: "연박", 6: "정상", 9: "그 밖의 글" };
  const markOf = v => { const t = flat(v); if (!t) return 0; const k = Object.keys(MARKS).find(n => n !== "9" && t === MARKS[n]); return k ? +k : 9; };
  function omit(ws, d, XLSX) {
    if (!d || !d.list || !ws || !ws["!ref"]) return d;
    const U = XLSX.utils, R = U.decode_range(ws["!ref"]), at = (r, c) => { const x = ws[U.encode_cell({ r, c })]; return x ? x.v : ""; }; let k = -1;
    for (let r = 0; r <= Math.min(R.e.r, 40) && k < 0; r++) { const h = {}; for (let c = 0; c <= Math.min(R.e.c, 40); c++) h[String(at(r, c) || "").trim()] = c; if ("호수" in h && "객실구분" in h && "청소" in h) k = h["청소"]; }
    if (k < 0) return d;
    d.list.forEach(x => {
      const v = at(x.row - 1, k + 2), o = omitOf(v); if (!x.done) x.mark = markOf(v);
      if (x.status !== "count" || !o) return;
      x.status = "skip"; x.reason = o.why; x.review = false; d.counts[x.type][x.kind]--; d.skipped[x.type][x.kind]++;
      d.issues.push({ code: o.code, room: x.room, row: x.row, type: x.type, kind: x.kind, text: o.text });
    });
    return d;
  }
  // 신관 객실구분을 약자(SD) 대신 이름 그대로 「Studio Double」로 적은 방(무작위 시험 597 ③): 엔진은 앞 두 글자만 보아 St → ST(Standard Twin)로 센다 → 읽기 전에 약자로. 다른 이름은 엔진이 맞게 읽는다
  const sdName = v => (typeof v === "string" ? v.replace(/^\s*studio\s*double/i, "SD") : v);
  function names(ws, b, XLSX) {
    if (b !== "annex" || !ws || !ws["!ref"]) return ws; const U = XLSX.utils, R = U.decode_range(ws["!ref"]), at = (r, c) => ws[U.encode_cell({ r, c })]; let col = -1, head = -1;
    for (let r = 0; r <= Math.min(R.e.r, 40) && col < 0; r++) for (let c = 0; c <= Math.min(R.e.c, 40); c++) if (at(r, c) && String(at(r, c).v).trim() === "객실구분") { col = c; head = r; break; }
    for (let r = head + 1; col >= 0 && r <= R.e.r; r++) { const x = at(r, col); if (x) x.v = sdName(x.v); }
    return ws;
  }
  G.OPS = G.OPS || {}; G.OPS.Settle = G.OPS.Settle || {}; G.OPS.Settle.cleanTab = { pick, omit, names, sdName, OMITS, MARKS };
})(typeof window !== "undefined" ? window : globalThis);
// ==== 청소 정산 탭 고르기 사본 끝
  return Object.assign({ pickTab: function (ws) { return window.OPS.Settle.cleanTab.pick(ws, window.OPS.Settle.clean, XLSX); }, names: function (ws, b) { return window.OPS.Settle.cleanTab.names(ws, b, XLSX); }, omit: function (ws, d) { return window.OPS.Settle.cleanTab.omit(ws, d, XLSX); } }, window.OPS.Settle.clean);
}
