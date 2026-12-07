/* 예약표 · 플랫폼 파일 읽기 · 월 매출 정산 계산(나이트 오딧 일일 정산대조 · 월 매출 정산) — 정산 엔진 분리(②, docs/정산엔진-재설계.md 3장). 이 파일은 tools/settle-extract.js가 만든다.
   원본: na/index.html 2181~14908줄(2026-12-06 판). 화면(DOM)·기기 저장을 쓰지 않는 순수 계산이다.
   엑셀 읽기는 전역 XLSX(SheetJS 0.18.5, na/·OPS와 같은 판)를 쓴다. 쓰는 곳: OPS.Settle.recon
   na/ 최상위 선언 중 아래 뿌리 이름이 쓰는 것을 모두 옮김(24개 뿌리). 화면 값 하나를 읽는다: window.__seochoDual(본관·신관 두 시트를 함께 올렸는지, roomDisp 표시용).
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

function parseAmount(v) {
if (v === null || v === undefined || v === "") return null;
if (typeof v === "number") return v;
const cleaned = String(v).replace(/[^0-9.\-]/g, "");
if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
const n = Number(cleaned);
return isNaN(n) ? null : n;
}

const CHANNEL_KEYWORDS = [ "여기어때", "네이버", "야놀자", "스테이션", "아고다", "익스피디아", "트립닷컴", "부킹닷컴", "트립토파즈", "디다트래블", "다다트래블", "웹베즈", "쿠팡", "B2B", "VIP", "현장결제", "링크페이" ];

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

let sheetCells = [];

let sheetDates = [];

let sheetSpans = null;

let sheetBook = null;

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

function fmtWon0(n) {
return Math.round(n).toLocaleString() + "원";
}

const CI_CHANNEL_FILE_HINTS = [ [ /agoda|아고다/i, "아고다" ], [ /booking|부킹/i, "부킹닷컴" ], [ /yanolja|야놀자|\bnol\b/i, "야놀자" ], [ /여기어때|goodchoice|yeogi/i, "여기어때" ], [ /trip\.?com|트립닷컴|ctrip/i, "트립닷컴" ], [ /expedia|익스피디아/i, "익스피디아" ], [ /naver|네이버|smartplace|스마트플레이스/i, "네이버" ], [ /uh_?flat|station|스테이션|reservation_\d{8}/i, "FLAT 자체예약" ], [ /topas|토파즈|예약관리_?리스트/i, "트립토파즈" ], [ /dida|디다|다다/i, "디다트래블" ], [ /webbeds|웹베즈|invoice/i, "웹베즈" ] ];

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
/* ==== 옮김 끝 ==== */
G.OPS = G.OPS || {}; G.OPS.Settle = G.OPS.Settle || {}; G.OPS.Settle.recon = { excelSerialToDate, normKey, parseAmount, extractChannelFromComment, extractReservationNo, isNonOtaCase, extractGuestName, pctRoundEps, resNoOrderKey, nightsBetween, buildSheetBook, mergeBooks, buildSheetSpans, buildSheetNights, CHANNEL_DEFS, detectChannel, findHeaderRow, parsePlatformFile, cmPayOf, mmStayOf, cmCompare, mmRun, mmParseSettle, MM_LABEL,
  setPlatformColors: v => { sheetPlatformColors = v; }, getPlatformColors: () => sheetPlatformColors,
  setInputs: o => { if ('sheetCells' in o) sheetCells = o.sheetCells; if ('sheetDates' in o) sheetDates = o.sheetDates; if ('sheetSpans' in o) sheetSpans = o.sheetSpans; if ('sheetBook' in o) sheetBook = o.sheetBook; if ('platformFilesData' in o) platformFilesData = o.platformFilesData; if ('mmSettleFiles' in o) mmSettleFiles = o.mmSettleFiles; __mmIdx = null; },
  runMonth: (M, tol) => { mmRun(M, tol); return mmResult; } };
})(typeof window !== "undefined" ? window : globalThis);
