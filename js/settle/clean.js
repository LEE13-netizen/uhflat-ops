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
