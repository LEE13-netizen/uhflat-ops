/* 투숙명단 DB 변환 계산(나이트 오딧 SDB 모듈) — 정산 엔진 분리(②, docs/정산엔진-재설계.md 3장). 이 파일은 tools/settle-extract.js가 만든다.
   원본: na/index.html 7261~7302줄, 20143~20541줄(2026-12-06 판). 화면(DOM)·기기 저장을 쓰지 않는 순수 계산이다.
   엑셀 읽기는 전역 XLSX(SheetJS 0.18.5, na/·OPS와 같은 판)를 쓴다. 쓰는 곳: OPS.Settle.sdb */
(function (G) {
/* ==== na/index.html에서 그대로 옮김(고치지 말 것 — tools/settle-extract.js --check가 대조) ==== */
const GUESTLIST_HEADER_ALIASES = {
vip: [ "VIP", "귀빈" ],
sts: [ "Sts", "상태" ],
rsvnNo: [ "Rsvn No", "예약번호" ],
groupId: [ "Group ID", "단체 ID" ],
roomNo: [ "Room No", "객실번호" ],
guestName: [ "Guest Name", "고객명" ],
arrDate: [ "Arr Date", "입실일자" ],
depDate: [ "Dep Date", "퇴실일자" ],
nts: [ "Nts", "박수" ],
rmTy: [ "Rm Ty", "객실타입" ],
serviceCode: [ "Service Code", "서비스코드" ],
rms: [ "Rms", "객실수" ],
gsts: [ "Gsts", "고객수" ],
roomRate: [ "Room Rate", "객실료" ],
serviceRate: [ "Service Rate", "서비스료" ],
totalAmount: [ "Total Amount", "총금액" ],
account: [ "Account", "거래처" ],
raTy: [ "Ra Ty", "요금타입" ],
pkg: [ "Pkg", "패키지" ],
maTy: [ "Ma Ty", "시장" ],
soTy: [ "So Ty", "예약경로" ],
salesPerson: [ "Sales Person", "영업직원" ],
nat: [ "Nat", "국적" ],
region: [ "Region", "지역" ],
tax: [ "Tax", "세금" ],
linkRsvn: [ "Link Rsvn", "연결예약" ],
otaNo: [ "OTA No", "OTA번호" ],
block: [ "Block", "블록" ],
carNo: [ "Car No", "차량번호" ],
rsvnDate: [ "Rsvn Date", "예약일자" ],
confirmDate: [ "Confirm Date", "확인일자" ],
confirmBy: [ "Confirm by", "확인자" ],
cancelDate: [ "Cancel Date", "취소일자" ],
mobile: [ "Mobile", "휴대폰" ],
email: [ "E-Mail", "이메일" ],
visit: [ "Visit", "방문" ],
adr: [ "ADR", "객단가" ],
remark: [ "Remark", "비고" ],
caller: [ "Caller" ],
callerTel: [ "Caller Tel" ]
};
const SDB = function() {
const HEAD = [ "체크인", "체크아웃", "객실타입", "투숙 인원", "예약자 성함", "플랫폼", "예약날짜", "리드타임", "숙박일", "숙박비", "ADR", "국적", "지역", "투숙/취소", "연락처", "투숙인 구성" ];
const s = v => (v === null || v === undefined ? "" : String(v)).trim();
const EPOCH = Date.UTC(1899, 11, 30);
const serialOf = iso => {
const [y, m, d] = iso.split("-").map(Number);
return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5);
};
const isoOfSerial = n => {
const d = new Date(EPOCH + Math.round(n) * 864e5);
return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
};
function isoOf(v) {
if (v === null || v === undefined || v === "") return null;
if (typeof v === "number" && v > 2e4 && v < 8e4) return isoOfSerial(v);
if (Object.prototype.toString.call(v) === "[object Date]") return v.getFullYear() + "-" + String(v.getMonth() + 1).padStart(2, "0") + "-" + String(v.getDate()).padStart(2, "0");
const m = s(v).match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
const me = s(v).match(/^(\d{1,2})[\s-]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s-]+(\d{4})/i);
return me ? `${me[3]}-${String("janfebmaraprmayjunjulaugsepoctnovdec".indexOf(me[2].toLowerCase()) / 3 + 1).padStart(2, "0")}-${me[1].padStart(2, "0")}` : null;
}
const KO_HEAD = (() => {
const m = {};
try {
Object.values(GUESTLIST_HEADER_ALIASES).forEach(a => a.forEach(h => {
m[h] = a[a.length - 1];
}));
} catch (e) {}
return m;
})();
const kh = v => {
const t = s(v);
return KO_HEAD[t] || t;
};
function decodeRoom(raw) {
const w = s(raw).replace(/\D/g, "");
if (!w) return null;
if (/^3\d{3,4}$/.test(w) && (w.length === 5 || +w.slice(0, 2) >= 30)) return {
dong: "annex",
room: String(+w.slice(1)),
wings: w
};
return {
dong: "main",
room: String(+w),
wings: w
};
}
function readWings(wb) {
const ws = wb.Sheets[wb.SheetNames[0]];
const aoa = XLSX.utils.sheet_to_json(ws, {
header: 1,
raw: true,
defval: null
});
let hr = -1;
for (let i = 0; i < Math.min(aoa.length, 15); i++) {
const r = (aoa[i] || []).map(kh);
if (r.includes("예약번호") && r.includes("객실번호") && r.includes("입실일자")) {
hr = i;
break;
}
}
if (hr < 0) return {
error: "윙스 전체 고객 목록 헤더(예약번호·객실번호·입실일자 또는 Rsvn No·Room No·Arr Date)를 찾지 못했습니다."
};
const H = aoa[hr].map(kh), col = n => H.indexOf(n);
const prop = s((aoa[1] || [])[0]);
const out = [];
for (let i = hr + 1; i < aoa.length; i++) {
const r = aoa[i] || [];
const room = decodeRoom(r[col("객실번호")]);
const ci = isoOf(r[col("입실일자")]), co = isoOf(r[col("퇴실일자")]);
if (!room || !ci || !co || !s(r[col("예약번호")])) continue;
const amt = r[col("총금액")];
out.push({
resNo: s(r[col("예약번호")]),
status: s(r[col("상태")]),
dong: room.dong,
room: room.room,
wingsRoom: room.wings,
name: s(r[col("고객명")]),
ci: ci,
co: co,
type: s(r[col("객실타입")]),
guests: s(r[col("고객수")]),
amount: typeof amt === "number" ? amt : Number(s(amt).replace(/,/g, "")) || 0,
partner: s(r[col("거래처")]),
nation: s(r[col("국적")]),
booked: isoOf(r[col("예약일자")]),
order: out.length
});
}
if (!out.length) return {
error: "윙스 머리글은 찾았지만 읽을 수 있는 예약이 0건입니다(객실번호·입실/퇴실 날짜 형식을 확인해주세요)."
};
return {
rows: out,
prop: prop,
isSeocho: /서초/.test(prop) || out.some(x => /\(서초\)|더 서초/.test(x.partner))
};
}
function pickSheet(wb, dongLabel) {
const re = new RegExp("^\\d{4}\\(" + dongLabel + "\\)$");
return wb.SheetNames.find(n => re.test(String(n).trim()));
}
function readMatrix(ws) {
const R = XLSX.utils.decode_range(ws["!ref"]);
const g = (r, c) => ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
let dateRow = -1, best = 0;
for (let r = 0; r <= Math.min(R.e.r, 12); r++) {
let n = 0;
for (let c = 0; c <= R.e.c; c += 7) {
const x = g(r, c);
if (x && x.t === "n" && x.v > 4e4 && x.v < 6e4) n++;
}
if (n > best) {
best = n;
dateRow = r;
}
}
if (dateRow < 0) return {
error: "날짜 머리글 행을 찾지 못했습니다."
};
const dateCol = {};
for (let c = 0; c <= R.e.c; c++) {
const x = g(dateRow, c);
if (x && x.t === "n" && x.v > 4e4 && x.v < 6e4) dateCol[isoOfSerial(x.v)] = c;
}
let roomCol = -1, nameCol = -1;
for (let r = 0; r <= dateRow + 2; r++) for (let c = 0; c < 20; c++) {
const v = s((g(r, c) || {}).v);
if (v === "호수") roomCol = c;
if (v === "객실명") nameCol = c;
}
if (roomCol < 0) return {
error: "호수 열을 찾지 못했습니다."
};
const typeByRow = {};
(ws["!merges"] || []).forEach(m => {
if (nameCol >= 0 && m.s.c === nameCol && m.e.c === nameCol) {
const v = (g(m.s.r, nameCol) || {}).v;
for (let r = m.s.r; r <= m.e.r; r++) typeByRow[r] = v;
}
});
const startOf = {};
(ws["!merges"] || []).forEach(m => {
if (m.s.r === m.e.r && m.s.c > roomCol) for (let c = m.s.c; c <= m.e.c; c++) startOf[m.s.r + "|" + c] = m.s.c;
});
const rooms = {};
for (let r = dateRow + 1; r <= R.e.r; r++) {
const rv = s((g(r, roomCol) || {}).v);
if (!/^\d{3,4}$/.test(rv)) continue;
const tl = typeByRow[r] !== undefined ? typeByRow[r] : (g(r, nameCol) || {}).v;
rooms[String(+rv)] = {
row: r,
typeLabel: s(tl),
cap: capOf(tl)
};
}
return {
rooms: rooms,
dateCol: dateCol,
commentAt(room, iso) {
const info = rooms[room];
const c = dateCol[iso];
if (!info || c === undefined) return null;
const sc = startOf[info.row + "|" + c] !== undefined ? startOf[info.row + "|" + c] : c;
const cell = g(info.row, sc);
if (!cell) return null;
return {
comment: (cell.c || []).map(k => k.t || "").join("\n"),
value: cell.v,
startedHere: sc === c
};
}
};
}
function capOf(label) {
const t = s(label);
let m = t.match(/\((\d)\s*인실\)/) || t.match(/\/\s*(\d)\s*인/) || t.match(/(\d)\s*인실/) || t.match(/(?:^|[\s\n/])(\d)\s*인(?![가-힣])/);
if (m) return +m[1];
if (/studio/i.test(t)) return 2;
return null;
}
const CHANNEL_RE = /^\s*[\\>*\d]*\s*(?:\*?연장\*?\s*)?(아고다|고다|트립닷컴|씨트립|트립|익스피디아|익스|부킹닷컴|부킹|야놀자|여기어때|스테이션|디다트래블|디다트레블|다트래블|웹베즈|현장결제|에어비앤비|비엔비|네이버|트래블로카|올마이투어|직접결제|B2B)\s*[-–]/m;
const CARD_RE = /(?:\d[ -]?){13,19}/;
const MSG_RE = /^\s*[*<]?\s*(왓츠앱|와츠앱|왓츠업|whats\s*app|위챗|wechat|라인|line|카톡|카카오톡|카카오|kakao\s*talk|kakao|텔레그램|telegram)(?:\d(?!\d)|\s+\d(?=\s|[:：\-]))?\s*[:：\-]?\s*(.+)$/i;
const MSG_KO_RE = /^[^\S\n]*[*<]?[^\S\n]*(?:(왓츠앱|와츠앱|왓츠업|위챗|라인|카톡|카카오톡|카카오|텔레그램)(?:\d(?!\d)|\s+\d(?=\s|[:：\-]))?\s*[:：\-]?|(whats\s*app|wechat|line|kakao\s*talk|kakao|telegram)(?:\d(?!\d)|\s+\d(?=\s|[:：\-]))?\s*[:：])\s*(.+)$/i;
function msgOk(id) {
const t = String(id || "").trim();
if (!t.replace(/[\s.,·•_\-:：^~!?'"`]/g, "")) return false;
if (/^(없음|없어요|미기재|미확인|확인\s*필요|확인중|모름|불가|추후)$/.test(t)) return false;
if (!/^\+/.test(t) && /^\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{1,7}$/.test(t)) return false;
return true;
}
const MSG_STD = {
"왓츠앱": "왓츠앱",
"와츠앱": "왓츠앱",
"왓츠업": "왓츠앱",
whatsapp: "왓츠앱",
"위챗": "위챗",
wechat: "위챗",
"라인": "라인",
line: "라인",
"카톡": "카톡",
"카카오톡": "카톡",
"카카오": "카톡",
kakaotalk: "카톡",
kakao: "카톡",
"텔레그램": "텔레그램",
telegram: "텔레그램"
};
const REGIONS = [ [ "서울", "서울" ], [ "경기", "경기" ], [ "인천", "인천" ], [ "부산", "부산" ], [ "대구", "대구" ], [ "광주", "광주" ], [ "대전", "대전" ], [ "울산", "울산" ], [ "세종", "세종" ], [ "강원", "강원" ], [ "충북", "충북" ], [ "충남", "충남" ], [ "충청북도", "충북" ], [ "충청남도", "충남" ], [ "전북", "전북" ], [ "전남", "전남" ], [ "전라북도", "전북" ], [ "전라남도", "전남" ], [ "경북", "경북" ], [ "경남", "경남" ], [ "경상북도", "경북" ], [ "경상남도", "경남" ], [ "제주", "제주" ], [ "경상", "경상" ], [ "전라", "전라" ], [ "충청", "충청" ] ];
const NATIONS = [ [ "대한민국", "KOR" ], [ "한국", "KOR" ], [ "중국", "CHN" ], [ "일본", "JPN" ], [ "미국", "USA" ], [ "대만", "TWN" ], [ "홍콩", "HKG" ], [ "싱가포르", "SGP" ], [ "싱가폴", "SGP" ], [ "태국", "THA" ], [ "인도네시아", "IDN" ], [ "필리핀", "PHL" ], [ "말레이시아", "MYS" ], [ "베트남", "VNM" ], [ "몽골", "MNG" ], [ "호주", "AUS" ], [ "뉴질랜드", "NZL" ], [ "캐나다", "CAN" ], [ "영국", "GBR" ], [ "프랑스", "FRA" ], [ "독일", "DEU" ], [ "이탈리아", "ITA" ], [ "스페인", "ESP" ], [ "네덜란드", "NLD" ], [ "스위스", "CHE" ], [ "러시아", "RUS" ], [ "카자흐스탄", "KAZ" ], [ "인도", "IND" ], [ "아랍", "ARE" ], [ "사우디", "SAU" ], [ "터키", "TUR" ], [ "튀르키예", "TUR" ], [ "멕시코", "MEX" ], [ "브라질", "BRA" ], [ "칠레", "CHL" ], [ "아일랜드", "IRL" ], [ "폴란드", "POL" ], [ "루마니아", "ROU" ], [ "이스라엘", "ISR" ], [ "마카오", "MAC" ], [ "캄보디아", "KHM" ], [ "미얀마", "MMR" ], [ "우즈베키스탄", "UZB" ] ];
function topMemo(comment) {
const c = String(comment || "");
const m = c.match(CHANNEL_RE);
return m ? c.slice(0, m.index) : "";
}
function channelOf(comment) {
const m = String(comment || "").match(CHANNEL_RE);
return m ? m[1] : "";
}
function fmtKoreanPhone(d) {
return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
}
function extractGuest(comment) {
const top = topMemo(comment);
const lines = top.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
const out = {
phone: "",
messenger: "",
unlabeled: "",
region: "",
nation: "",
cardLines: 0,
hasTop: lines.length > 0
};
for (const line of lines) {
const m = line.match(MSG_RE);
if (m) {
if (!out.messenger && msgOk(m[2])) out.messenger = line;
continue;
}
const digits = line.replace(/\D/g, "");
const compact = line.replace(/[\s-]/g, "");
if (/^(?:\d{13,19}|\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{1,7})/.test(line) || /^\d{13,19}$/.test(compact)) {
out.cardLines++;
continue;
}
if (/^\d{1,2}\s*\/\s*\d{2}$/.test(line)) continue;
const kp = line.match(/(?:^|[^\d])(01[016789])[\s-]?(\d{3,4})[\s-]?(\d{4})(?!\d)/);
if (kp && !out.phone) {
out.phone = fmtKoreanPhone(kp[1] + kp[2] + kp[3]);
} else if (!out.phone && !out.unlabeled && /^\+?\d[\d\s()-]{7,}$/.test(line) && digits.length >= 8 && digits.length <= 15) out.unlabeled = line;
if (!out.region) {
for (const [k, v] of REGIONS) if (new RegExp("(^|[^가-힣])" + k + "(?![가-힣])").test(line) || line.startsWith(k)) {
out.region = v;
break;
}
}
if (!out.nation) {
for (const [k, v] of NATIONS) if (new RegExp("(^|[^가-힣])" + k).test(line)) {
out.nation = v;
break;
}
}
}
if (!out.messenger) {
for (const raw of String(comment || "").split(/\r?\n/)) {
const line = raw.trim();
const m = line.match(MSG_KO_RE);
if (m && msgOk(m[3])) {
out.messenger = line;
out.messengerBelow = true;
break;
}
}
}
if (!out.nation) {
const m = String(comment || "").match(/투숙객\s*거주\s*국가\s*\n\s*([^\n]+)/);
if (m) {
const t = m[1].trim();
for (const [k, v] of NATIONS) if (t.startsWith(k)) {
out.nation = v;
break;
}
}
}
if (out.region && !out.nation) out.nation = "KOR";
return out;
}
function platformOf(partner, comment, opts) {
let p = s(partner).replace(/\s*\(\s*서초\s*\)\s*$/, "").trim();
if (p === "유에이치플랫 더 서초") {
const ch = channelOf(comment);
if (ch === "스테이션") p = "스테이션"; else if (ch === "현장결제" || ch === "직접결제") p = "직접결제";
}
if (p === "트립닷컴" && opts.tripLabel) p = opts.tripLabel;
if (p === "에어비앤비" && opts.airbnbLabel) p = opts.airbnbLabel;
return p;
}
function convert(wingsRows, mats, opts) {
opts = Object.assign({
tripLabel: "씨트립",
airbnbLabel: "비엔비",
seoulDefault: true
}, opts || {});
const res = {
main: [],
annex: []
}, stats = {
main: {},
annex: {}
}, issues = [];
const inc = (b, k) => {
stats[b][k] = (stats[b][k] || 0) + 1;
};
const sorted = wingsRows.slice().sort((a, b) => a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : a.order - b.order);
for (const w of sorted) {
const b = w.dong, mat = mats[b];
inc(b, "윙스");
const roomInfo = mat && mat.rooms[w.room];
const cap = roomInfo ? roomInfo.cap : null;
if (!roomInfo) issues.push({
b: b,
w: w,
text: "예약표에 이 호수가 없음 — 객실타입·투숙객 정보 비움"
}); else if (!cap) issues.push({
b: b,
w: w,
text: `객실 타입 "${roomInfo.typeLabel}"에서 인실을 읽지 못함`
});
const cm = mat ? mat.commentAt(w.room, w.ci) : null;
const comment = cm ? cm.comment : "";
if (!cm || !comment) {
inc(b, "코멘트 없음");
if (roomInfo) issues.push({
b: b,
w: w,
text: "예약표 체크인 칸에 코멘트 없음 — 국적 KOR·연락처 객실번호로 채움"
});
} else if (!cm.startedHere) inc(b, "체크인 칸이 앞 블록에 포함");
const gi = extractGuest(comment);
if (gi.cardLines) inc(b, "카드번호 줄 제외");
let contact, csrc;
if (gi.phone) {
contact = gi.phone;
csrc = "휴대폰";
} else if (gi.messenger) {
contact = gi.messenger;
csrc = "메신저";
} else {
contact = w.wingsRoom;
csrc = gi.unlabeled ? "객실번호(종류 불명 번호 있음)" : "객실번호";
}
inc(b, "연락처:" + csrc);
const nation = gi.nation || "KOR";
inc(b, gi.nation ? "국적:예약표" : "국적:KOR 기본값");
if (!gi.nation && w.nation && w.nation !== "KOR" && w.nation !== "OTH") inc(b, "국적:KOR 기본값인데 윙스는 외국");
const region = "서울";
inc(b, "지역:서울 통일");
const nights = Math.round(serialOf(w.co) - serialOf(w.ci));
const lead = w.booked ? serialOf(w.ci) - serialOf(w.booked) : "";
const row = [ serialOf(w.ci), serialOf(w.co), cap ? cap + "인실" : "", cap ? cap + "인" : "", w.name, platformOf(w.partner, comment, opts), w.booked ? serialOf(w.booked) : "", lead, nights, w.amount, nights ? w.amount / nights : 0, nation, region, "체크인", contact, "커플" ];
res[b].push({
row: row,
w: w,
src: {
contact: csrc,
nation: gi.nation ? "예약표" : "기본값",
region: "서울 통일"
}
});
}
return {
res: res,
stats: stats,
issues: issues
};
}
return {
HEAD: HEAD,
decodeRoom: decodeRoom,
readWings: readWings,
pickSheet: pickSheet,
readMatrix: readMatrix,
capOf: capOf,
extractGuest: extractGuest,
platformOf: platformOf,
convert: convert,
isoOfSerial: isoOfSerial,
serialOf: serialOf
};
}();
/* ==== 옮김 끝 ==== */
G.OPS = G.OPS || {}; G.OPS.Settle = G.OPS.Settle || {}; G.OPS.Settle.sdb = SDB;
})(typeof window !== "undefined" ? window : globalThis);
