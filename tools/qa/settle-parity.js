// 정산 엔진 분리(②) 같은 결과 확인 — docs/정산엔진-재설계.md 3장
//   ① js/settle/*.js의 계산 부분이 na/index.html과 글자까지 같은지(tools/settle-extract.js --check)
//   ② 같은 가짜 입력을 na/ 원본 계산과 새 모듈에 넣어 결과가 1원 단위까지 같은지
//   ③ 새 모듈이 화면 없이 혼자 돈다(직접 계산한 기대값과 같음)
//   가짜 자료만 쓴다(실제 청소표·윙스 파일은 저장소에 넣지 않음).
//   쓰는 법: node tools/qa/settle-parity.js <저장소> <xlsx 모듈 경로(없으면 require('xlsx'))>
const fs = require("fs"), path = require("path"), vm = require("vm"), cp = require("child_process");
const ROOT = process.argv[2] || path.join(__dirname, "..", "..");
let XLSX; try { XLSX = require(process.argv[3] || "xlsx"); } catch (e) { console.log("[SKIP] xlsx 없음 — " + e.message); process.exit(0); }
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? "PASS" : "FAIL"}] ${id}${note ? " — " + note : ""}`); };

// ① 글자 대조
const chk = cp.spawnSync(process.execPath, [path.join(ROOT, "tools/settle-extract.js"), "--check"], { encoding: "utf8" });
process.stdout.write(chk.stdout); if (chk.status !== 0) R.push(false);

// 두 구현 불러오기: na/ 원본 덩어리(그때그때 잘라 냄) · 새 모듈
const NA = fs.readFileSync(path.join(ROOT, "na/index.html"), "utf8").split("\n");
const cut = (start, endRe) => { const a = NA.indexOf(start); let b = a + 1; while (!endRe.test(NA[b])) b++; return NA.slice(a, b + 1).join("\n"); };
const ctxOf = () => { const c = vm.createContext({ XLSX, console, Date, Math, JSON, Object, Array, String, Number, RegExp, Set, Map, isNaN, isFinite, parseInt, parseFloat }); c.globalThis = c; return c; };
const naCtx = ctxOf();
vm.runInContext(cut("const CL = function() {", /^}\(\);$/) + "\n" + cut("const GUESTLIST_HEADER_ALIASES = {", /^};$/) + "\n" + cut("const SDB = function() {", /^}\(\);$/) + "\nthis.__CL = CL; this.__SDB = SDB;", naCtx);
const modCtx = ctxOf();
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/settle/clean.js"), "utf8"), modCtx);
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/settle/sdb.js"), "utf8"), modCtx);
const A = { CL: naCtx.__CL, SDB: naCtx.__SDB }, B = { CL: modCtx.OPS.Settle.clean, SDB: modCtx.OPS.Settle.sdb };
rec("새 모듈이 화면 없이 불러와짐(OPS.Settle.clean · sdb)", !!(B.CL && B.SDB && B.CL.readWorkbook && B.SDB.convert), "");
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);

// ② ③ 청소 정산: 가짜 청소표(본관 · 신관 · 정산)
function cleanBook() {
  const wb = XLSX.utils.book_new();
  const main = [
    ["", "", new Date(2026, 11, 5)], [],
    ["호수", "객실구분", "청소", "메모", "완료", "배달"],
    ["1201", "A", "객실청소", "", "O", ""],
    ["1202", "A", "객실청소", "", "O", ""],
    ["1203", "D", "재실청소", "14:00 요청", "O", 1],
    ["1204", "D", "재실청소", "", "O", ""],            // 시간 없음 → 셈에서 빠짐
    ["1205", "B", "객실청소", "정비X", "", ""],         // 정비X → 빠짐
    ["1206", "C", "전체재실", "11시 전체", "O", ""],
    ["1206", "C", "객실청소", "", "O", ""],             // 같은 방 두 번 → 확인
    ["1207", "Z", "객실청소", "", "O", ""]              // 모르는 객실 유형
  ];
  const annex = [
    ["", new Date(2026, 11, 5)], [],
    ["호수", "객실구분", "청소", "메모", "완료"],
    ["3101", "Family Suite", "객실청소", "", "O"],
    ["3102", "ST", "재실청소", "15:30", "O"],
    ["3103", "SD", "객실청소", "노쇼", ""]
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(main, { cellDates: true }), "청소표(본관)");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(annex, { cellDates: true }), "청소표(신관)");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["구분", "단가"]]), "정산");
  return XLSX.read(XLSX.write(wb, { type: "buffer", bookType: "xlsx", cellDates: true }), { type: "buffer", cellDates: true, cellStyles: true });
}
const wb = cleanBook();
const ra = A.CL.readWorkbook(wb), rb = B.CL.readWorkbook(wb);
rec("청소: 청소표 읽기 결과가 원본과 같음(본관·신관·정산)", same(ra, rb), "");
const price = A.CL.DEFAULT_PRICES;
const amtA = ["main", "annex"].map(b => A.CL.dayAmount(b, ra[b].counts, ra[b].delivery || 0, price));
const amtB = ["main", "annex"].map(b => B.CL.dayAmount(b, rb[b].counts, rb[b].delivery || 0, price));
rec("청소: 하루 금액이 원본과 1원까지 같음", same(amtA, amtB), amtB.join(" / "));
// 직접 계산한 기대값(DEFAULT_PRICES): 본관 A 청소 2 × 26,000 + D 재실 1 × 7,000 + C 전체·청소 (판정대로) …
//   셈 규칙은 원본 그대로이므로, 여기서는 원본이 센 개수로 금액 공식만 따로 계산해 맞춰 본다
const hand = b => { const P = price[b], c = rb[b].counts; let s = 0; Object.keys(c).forEach(t => { s += ((c[t].청소 || 0) + (c[t].전체 || 0)) * ((P[t] || {}).청소 || 0) + (c[t].재실 || 0) * ((P[t] || {}).재실 || 0); }); return s; };
rec("청소: 금액 공식 = (청소+전체)×청소 단가 + 재실×재실 단가 (+ 배달)", hand("annex") === amtB[1] && hand("main") <= amtB[0], `본관 ${hand("main")} + 배달 → ${amtB[0]} · 신관 ${hand("annex")}`);
rec("청소: 같은 방 두 번 · 모르는 객실 유형을 찾아냄", (rb.main.issues || []).some(x => x.code === "dup") && JSON.stringify(rb.main.issues || []).includes("1207"), (rb.main.issues || []).map(x => x.code).join(","));
const judge = ["", "14:00 요청", "정비X", "노쇼"].map(m => [B.CL.serviceJudge("재실", m).status, A.CL.serviceJudge("재실", m).status]);
rec("청소: 메모 판정(시간 없음·정비X·노쇼)이 원본과 같음", judge.every(([x, y]) => x === y), judge.map(x => x[0]).join(","));

// ② 투숙명단 DB 변환: 가짜 윙스 전체 고객 목록
function wingsBook() {
  const aoa = [
    ["전체 고객 목록"], ["UH FLAT 서초"], [],
    ["상태", "예약번호", "객실번호", "고객명", "입실일자", "퇴실일자", "박수", "객실타입", "총금액", "예약일자"],
    ["IN", "R0001", "1201", "가나다", "2026-12-01", "2026-12-03", 2, "A", 200000, "2026-11-20"],
    ["CO", "R0002", "3101", "라마바", "2026-12-02", "2026-12-05", 3, "FS", 450000, "2026-11-01"],
    ["CX", "R0003", "1202", "사아자", "2026-12-04", "2026-12-05", 1, "A", 90000, "2026-12-01"]
  ];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "Sheet1");
  return XLSX.read(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }), { type: "buffer" });
}
const wk = wingsBook();
const wa = A.SDB.readWings(wk), wbb = B.SDB.readWings(wk);
rec("DB 변환: 윙스 목록 읽기가 원본과 같음", same(wa, wbb), Array.isArray(wbb.rows) ? wbb.rows.length + "줄" : (wbb.error || Object.keys(wbb).join(",")));
let ca, cb;
try { ca = A.SDB.convert(wa.rows || wa, { main: null, annex: null }); } catch (e) { ca = { err: e.message }; }
try { cb = B.SDB.convert(wbb.rows || wbb, { main: null, annex: null }); } catch (e) { cb = { err: e.message }; }
rec("DB 변환: 변환 결과가 원본과 같음", same(ca, cb), cb && cb.err ? "둘 다 같은 오류: " + cb.err : "");

// ③ 예약표 · 플랫폼 파일 읽기(js/settle/sheet-platform.js): 화면 없이 혼자 돌고, 손으로 계산한 기대값과 같음
//   (계산 부분은 ① 글자 대조로 na/ 원본과 같다는 것을 이미 확인 — 여기서는 빠진 선언 없이 돌아가는지와 값)
const spCtx = ctxOf(); spCtx.window = {};
vm.runInContext(fs.readFileSync(path.join(ROOT, "js/settle/sheet-platform.js"), "utf8"), spCtx);
const SP = (spCtx.window.OPS || {}).Settle && spCtx.window.OPS.Settle.sp;   // 모듈은 window가 있으면 window.OPS에 붙는다
rec("예약표·플랫폼: 새 모듈이 화면 없이 불러와짐(OPS.Settle.sp)", !!(SP && SP.parsePlatformFile && SP.buildSheetNights), "");
if (SP) {
  rec("예약번호 맞추는 열쇠 normKey: 영문·숫자만 · 대문자", SP.normKey("ab-12 3") === "AB123", SP.normKey("ab-12 3"));
  rec("금액 읽기 parseAmount: 쉼표·원 빼기", SP.parseAmount("1,234원") === 1234 && SP.parseAmount("") === null, String(SP.parseAmount("1,234원")));
  const defs = Object.keys(SP.CHANNEL_DEFS), detected = defs.filter(ch => SP.detectChannel(SP.CHANNEL_DEFS[ch].signature.slice()) === ch);
  rec("플랫폼 알아내기: 채널 표의 머리줄 모양마다 그 채널로", detected.length === defs.length, detected.length + "/" + defs.length + " (" + defs.join("·") + ")");
  // 가짜 여기어때 정산 파일 2줄(하나는 취소) → 수수료 0% · 입금 예정 금액 그대로
  const aoa = [["통합예약번호", "파트너 예약번호", "예약자", "입금 예정 금액", "입실 일시", "퇴실 일시", "취소 일시", "연락처"],
    ["Y100001", "P1", "가*", "120,000", "2026-12-01 15:00", "2026-12-03 11:00", "", ""],
    ["Y100002", "P2", "나*", 80000, "2026-12-02 15:00", "2026-12-03 11:00", "2026-11-30 10:00", ""]];
  const wbk = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wbk, XLSX.utils.aoa_to_sheet(aoa), "Sheet1");
  const entry = { name: "fake.xlsx", wb: XLSX.read(XLSX.write(wbk, { type: "buffer", bookType: "xlsx" }), { type: "buffer" }) };
  let err = null; try { SP.parsePlatformFile(entry); } catch (e) { err = e.message; }
  const rows = entry.rows || [];
  rec("플랫폼 파일: 여기어때로 알아냄 · 2줄 · 금액 120,000 / 80,000 · 두 번째 취소", !err && entry.channelType === "여기어때" && rows.length === 2 && rows[0].amount === 120000 && rows[1].amount === 80000 && !rows[0].cancelled && !!rows[1].cancelled,
    err || `${entry.channelType} ${rows.map(r => r.resNo + ":" + r.amount + (r.cancelled ? "(취소)" : "")).join(" ")}`);
  rec("플랫폼 파일: 예약번호 색인(byResNo)", !!(entry.byResNo && entry.byResNo[SP.normKey("Y100001")] || entry.byResNo && entry.byResNo["Y100001"]), Object.keys(entry.byResNo || {}).join(","));
  rec("% 수수료 반올림 허용차 pctRoundEps = max(2, ceil(금액 × 0.0002)) (% 수수료일 때만)", SP.pctRoundEps({ feeDerived: "pct", rawAmount: 1000000 }) === 200 && SP.pctRoundEps({ feeDerived: "pct", rawAmount: 5000 }) === 2 && SP.pctRoundEps({ feeDerived: "none", rawAmount: 1000000 }) === 0,
    [SP.pctRoundEps({ feeDerived: "pct", rawAmount: 1000000 }), SP.pctRoundEps({ feeDerived: "pct", rawAmount: 5000 }), SP.pctRoundEps({ feeDerived: "none", rawAmount: 1000000 })].join(","));
  rec("코멘트에서 채널 · 예약번호 읽기", SP.extractChannelFromComment("아고다\n예약번호 1234567890") === "아고다" && SP.extractReservationNo("아고다\n예약번호 1234567890") === "1234567890",
    SP.extractChannelFromComment("아고다\n예약번호 1234567890") + " / " + SP.extractReservationNo("아고다\n예약번호 1234567890"));
}

const f = R.filter(x => !x).length;
console.log(f ? `SOME FAIL ${f}` : "ALL PASS");
process.exit(f ? 1 : 0);
