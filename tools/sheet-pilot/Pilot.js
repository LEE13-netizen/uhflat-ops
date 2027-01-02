// ===== 윙스 검수 + 자동 테트리스 — 실험 사본 전용(대표 지시 2027-01-01 "사본시트에서 만들어줘"). 설계 docs/윙스검수-자동테트리스-설계.md =====
// 이 글은 사본 시트에 붙인 스크립트에서만 돈다: 지금 열린 파일의 이름에 아래 이름이 없으면 읽지도 쓰지도 않는다. 다른 파일을 여는 길이 없다
var PILOT_NAMES = ["테트리스 실험 사본", "예약건 자동생성 및 테트리스 test ver."];   // 두 번째 = 대표가 2027-01-02에 새로 만든 연습 사본
// 진짜 예약표는 두 번 막는다: 이름에 「예약표」가 있으면 멈추고, 이름을 바꿔도 파일 번호의 지문(되돌릴 수 없는 값)이 아래와 같으면 멈춘다
var PILOT_REAL = ["dbGEBOZ/LXBmY+DFHZgn", "OMwk3CTExJ/yiXLezTzb", "wf+dWIh8ESndkUN7u3ta", "tEUOB8/rPD/t8E67UNOy", "GS1tTc5/smqRluEJ5eeP"];
function onOpen() { SpreadsheetApp.getUi().createMenu("테트리스 실험").addItem("윙스 검수 + 자동 테트리스", "pilotOpen").addItem("아고다 메일 예약 가져오기", "mailOpen").addItem("메일 모양 진단(처음 한 번)", "mailShape").addToUi(); }
function pilotOpen() { pilotBook_(); SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(PILOT_HTML.replace("/*LIB*/", function () { return "(" + PILOT_LIB.toString() + ")();"; })).setWidth(1040).setHeight(720), "윙스 검수 + 자동 테트리스 (실험 사본)"); }
function pilotBook_() { var b = SpreadsheetApp.getActiveSpreadsheet(); if (!b || !PILOT_NAMES.some(function (n) { return b.getName().indexOf(n) >= 0; })) throw new Error("실험 사본이 아닙니다 — 파일 이름에 「" + PILOT_NAMES.join("」 또는 「") + "」이 있어야 돕니다. 아무것도 바꾸지 않았습니다"); if (b.getName().indexOf("예약표") >= 0 || PILOT_REAL.indexOf(Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, b.getId())).slice(0, 20)) >= 0) throw new Error("실험 사본이 아닙니다 — 진짜 예약표에서는 돌지 않습니다. 아무것도 바꾸지 않았습니다"); return b; }
function pilotTabs() { return pilotBook_().getSheets().filter(function (s) { var n = s.getName(); return /\((본관|신관)\)/.test(n) && !/보관/.test(n) && !s.isSheetHidden(); }).map(function (s) { return s.getName(); }); }
function pilotF_() { if (!globalThis.OPS || !globalThis.OPS.SheetFix) PILOT_LIB(); return globalThis.OPS.SheetFix; }
function pilotToday_() { return Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd"); }
function pilotCol_(c) { var s = ""; for (c++; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + (c - 1) % 26) + s; return s; }
// 읽기: 객실 · 타입 · 호수 칸과 날짜 칸만(도어락 비번 칸 등 그 사이 칸은 읽지 않는다)
function pilotRead_(tab) {
  var b = pilotBook_(), id = b.getId(), sh = b.getSheetByName(tab), F = pilotF_(), q = "'" + tab.replace(/'/g, "''") + "'!"; if (!sh) throw new Error("탭이 없습니다: " + tab);
  var R = sh.getLastRow(), C = sh.getLastColumn(), h = [], no = -1, d0 = -1; for (var i = 1; i <= 8 && no < 0; i++) { h.push(sh.getRange(i, 1, 1, C).getValues()[0]); [h[i - 1]].forEach(function (r) {   // 머리글 줄까지만 한 줄씩(그 아래 줄에는 비번이 있다)
    var k = r.slice(0, 12).map(function (v) { return String(v).trim(); }).indexOf("호수"); if (k >= 0) { no = k; r.forEach(function (v, c) { if (d0 < 0 && c > k && (Object.prototype.toString.call(v) === "[object Date]" || typeof v === "number" && v > 40000)) d0 = c; }); } }); }
  if (no < 0 || d0 < 0) throw new Error("「호수」나 날짜 줄을 찾지 못했습니다");
  // 날짜는 45일 전부터 150일 뒤까지, 줄은 마지막 호수까지만(1년 치를 다 읽으면 오래 걸린다). 밖의 날짜는 「예약표에 읽은 날짜 밖」으로 알린다
  var v0 = h.filter(function (r) { return String(r[no]).trim() === "호수"; })[0][d0], n0 = typeof v0 === "number" ? v0 - 25569 : Math.round(Date.parse(Utilities.formatDate(v0, b.getSpreadsheetTimeZone(), "yyyy-MM-dd") + "T00:00:00Z") / 864e5), t0 = Math.round(Date.parse(pilotToday_() + "T00:00:00Z") / 864e5), c0 = Math.max(d0, d0 + t0 - 45 - n0); C = Math.min(C, d0 + t0 + 150 - n0);
  var rn = sh.getRange(1, no + 1, R, 1).getValues(); while (R > 9 && !/^\d{3,4}$/.test(String(rn[R - 1][0]).trim())) R--; if (C <= c0) throw new Error("이 탭에는 오늘 앞뒤 날짜가 없습니다"); d0 = c0;
  var g = Sheets.Spreadsheets.get(id, { ranges: [q + "A1:" + pilotCol_(no) + R, q + pilotCol_(d0) + "1:" + pilotCol_(C - 1) + R], fields: "sheets(properties(sheetId,title),merges,data(startRow,startColumn,rowMetadata(hiddenByUser),rowData(values(userEnteredValue,note,userEnteredFormat(backgroundColor,borders)))))" });
  // 날짜 줄은 수식(=앞 칸+1)일 수 있다 → 보이는 값(날짜 번호)으로 바꿔 읽는다. 쓰는 자리가 아니라 시트에는 아무 일도 없다
  var hi = h.map(function (r) { return String(r[no]).trim(); }).indexOf("호수"), tz = b.getSpreadsheetTimeZone(), num = function (v) { return typeof v === "number" ? v : Object.prototype.toString.call(v) === "[object Date]" ? Math.round(Date.parse(Utilities.formatDate(v, tz, "yyyy-MM-dd") + "T00:00:00Z") / 864e5) + 25569 : null; };
  (g.sheets[0].data || []).forEach(function (d) { var c1 = d.startColumn || 0, q = (d.rowData || [])[hi - (d.startRow || 0)]; if (!q) return; (q.values || []).forEach(function (v, i) { var n = c1 + i < d0 ? null : num(h[hi][c1 + i]); if (n !== null) v.userEnteredValue = { numberValue: n }; }); });
  return F.read(g.sheets[0], { guestOf: globalThis.OPS.SeochoCT.guestOf, chan: F.chanOf });
}
function pilotLoad(tab) { var t = Date.now(), X = pilotRead_(tab), L = pilotF_().slim(X); return JSON.stringify({ L: L, today: pilotToday_(), ms: Date.now() - t, undo: !!pilotKeep_(tab) }); }
function pilotBak_(b, X) { var n = "테트리스 보관" + (X.bld === "annex" ? "(신관)" : "(본관)"), s = b.getSheetByName(n); if (!s) { s = b.getSheetByName(X.title).copyTo(b); s.setName(n); s.hideSheet(); SpreadsheetApp.flush(); } return s.getSheetId(); }
function pilotSave_(tab, v) { var p = PropertiesService.getDocumentProperties(), k = "pilot:" + tab, n = +(p.getProperty(k) || 0), i; for (i = 0; i < n; i++) p.deleteProperty(k + ":" + i); p.deleteProperty(k); if (!v) return; var s = Utilities.base64Encode(Utilities.gzip(Utilities.newBlob(JSON.stringify(v))).getBytes()), m = Math.ceil(s.length / 8000); for (i = 0; i < m; i++) p.setProperty(k + ":" + i, s.substr(i * 8000, 8000)); p.setProperty(k, String(m)); }
function pilotKeep_(tab) { var p = PropertiesService.getDocumentProperties(), k = "pilot:" + tab, n = +(p.getProperty(k) || 0), s = ""; for (var i = 0; i < n; i++) s += p.getProperty(k + ":" + i) || ""; return s ? JSON.parse(Utilities.ungzip(Utilities.newBlob(Utilities.base64Decode(s), "application/x-gzip")).getDataAsString()) : null; }
// 바뀐 칸들의 지금 모습(되돌리기 전에 그 뒤로 누가 고쳤는지 본다)
function pilotHash_(X, rs) { var F = pilotF_(), o = []; rs.forEach(function (r) { for (var c = r[1]; c < r[2]; c++) { var v = X.at[r[0] + "," + c] || {}; o.push([F.valOf(v), v.note || "", F.rgb((v.userEnteredFormat || {}).backgroundColor), X.own[r[0] + "," + c] || 0]); } }); return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(o), Utilities.Charset.UTF_8)); }
function pilotLock_(f) { var k = LockService.getDocumentLock(); if (!k.tryLock(20000)) return JSON.stringify({ stop: "다른 사람이 지금 고치는 중입니다. 잠시 뒤 다시 눌러 주세요" }); try { return JSON.stringify(f()); } finally { k.releaseLock(); } }
// 실행: 다시 읽기 → 그 사이 바뀌었는지 → 보관 + 쓰기(한 묶음, 하나라도 틀리면 구글이 전부 거절) → 다시 읽어 검사 → 다르면 저절로 되돌리기
function pilotApply(tab, js) { return pilotLock_(function () {
  var ch = JSON.parse(js), F = pilotF_(), b = pilotBook_(), t0 = Date.now(), ms = {}, lap = function (k) { ms[k] = Date.now() - t0; t0 = Date.now(); }, X = pilotRead_(tab), L = F.slim(X); lap("다시 읽기");
  var td = pilotToday_(); if (ch.some(function (c) { return c.t !== "num" && ((c.s0 || c.s) < td || c.s < td); })) return { stop: "이미 입실한 예약이 들어 있습니다. 아무것도 바꾸지 않았습니다" };
  var q = F.requests(X, ch, { bak: pilotBak_(b, X) }); if (q.stop) return { stop: "확인하는 사이 예약표가 바뀌었습니다. 아무것도 바꾸지 않았습니다 — [다시 읽기]를 눌러 주세요" };
  var cl = F.clash(L, ch); if (cl.length) return { stop: "옮길 자리에 그 사이 다른 예약이 들어왔습니다. 아무것도 바꾸지 않았습니다 — [다시 읽기]를 눌러 주세요", why: cl.slice(0, 5) };
  if (!q.q.length) return { stop: "고칠 것이 없습니다" }; Sheets.Spreadsheets.batchUpdate({ requests: q.q }, b.getId()); lap("쓰기");
  var Y = pilotRead_(tab), bad = F.check(X, Y, q.t), un = F.undo(X, q.rs, q.t, pilotBak_(b, X)); lap("검사");
  if (bad.length) { Sheets.Spreadsheets.batchUpdate({ requests: un }, b.getId()); var Z = F.check(X, pilotRead_(tab), null); return { stop: Z.length ? "쓴 결과가 계획과 달랐고 되돌린 뒤에도 " + Z.length + "칸이 다릅니다 — 버전 기록에서 확인해 주세요" : "쓴 결과가 계획과 달라 모두 되돌렸습니다. 예약표는 처음과 같습니다", why: bad.slice(0, 5) }; }
  pilotSave_(tab, { u: un, rs: q.rs, h: pilotHash_(Y, q.rs), n: ch.length }); lap("보관"); return { ok: 1, n: ch.length, ms: ms, L: F.slim(Y), cells: X.rows.length * (X.c1 - X.c0) }; }); }
function pilotUndo(tab) { return pilotLock_(function () {
  var k = pilotKeep_(tab), b = pilotBook_(), F = pilotF_(), t0 = Date.now(); if (!k) return { stop: "되돌릴 것이 없습니다" }; var X = pilotRead_(tab); if (pilotHash_(X, k.rs) !== k.h) return { stop: "고친 칸을 그 뒤에 누가 또 바꿨습니다. 덮어쓰지 않으려고 되돌리지 않았습니다" };
  Sheets.Spreadsheets.batchUpdate({ requests: k.u }, b.getId()); pilotSave_(tab, null); return { ok: 1, n: k.n, ms: Date.now() - t0, L: F.slim(pilotRead_(tab)) }; }); }
