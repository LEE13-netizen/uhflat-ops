/* 예약표 · 플랫폼 파일 읽기 계산(나이트 오딧 일일 정산대조 · 월 매출의 바탕) — 정산 엔진 분리(②, docs/정산엔진-재설계.md 3장). 이 파일은 tools/settle-extract.js가 만든다.
   원본: na/index.html 2181~13422줄(2026-12-06 판). 화면(DOM)·기기 저장을 쓰지 않는 순수 계산이다.
   엑셀 읽기는 전역 XLSX(SheetJS 0.18.5, na/·OPS와 같은 판)를 쓴다. 쓰는 곳: OPS.Settle.sp
   na/ 최상위 선언 중 아래 뿌리 이름이 쓰는 것을 모두 옮김(21개 뿌리). 화면 값 하나를 읽는다: window.__seochoDual(본관·신관 두 시트를 함께 올렸는지, roomDisp 표시용) */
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

function fmtWon0(n) {
return Math.round(n).toLocaleString() + "원";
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
/* ==== 옮김 끝 ==== */
G.OPS = G.OPS || {}; G.OPS.Settle = G.OPS.Settle || {}; G.OPS.Settle.sp = { excelSerialToDate, normKey, parseAmount, extractChannelFromComment, extractReservationNo, isNonOtaCase, extractGuestName, pctRoundEps, resNoOrderKey, nightsBetween, buildSheetBook, mergeBooks, buildSheetSpans, buildSheetNights, CHANNEL_DEFS, detectChannel, findHeaderRow, parsePlatformFile, cmPayOf, mmStayOf, cmCompare, setPlatformColors: v => { sheetPlatformColors = v; }, getPlatformColors: () => sheetPlatformColors };
})(typeof window !== "undefined" ? window : globalThis);
