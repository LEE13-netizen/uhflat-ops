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

// ===== 아고다 메일 예약 → 예약표 → 윙스에 적을 호수(실험 사본 전용, 대표 지시 2027-01-02). 설계 docs/메일예약-자동배정-639-설계.md =====
// 메일은 읽기만(권한 gmail.readonly — 보내기 · 지우기 · 읽음 표시를 바꿀 수 없다). 쓰는 탭은 아래 이름의 것뿐. 기록(로그)에는 건수만 남긴다
var MAIL_TAB = { main: "메일 배정 시험(본관)", annex: "메일 배정 시험(신관)" }, MAIL_BAK = { main: "메일 배정 보관(본관)", annex: "메일 배정 보관(신관)" }, MAIL_LIST = "윙스에 적을 호수", MAIL_Q = "from:agoda.com newer_than:3d -in:spam", MAIL_PAGE = 40;
var MAIL_HEAD = ["번호", "넣은 시각", "동", "예약번호", "성함", "입실", "퇴실", "타입", "예전 호수", "호수", "윙스 번호", "윙스에 적음", "적은 시각", "상태"];
function mailA_() { pilotF_(); return globalThis.OPS.Agoda; }
function mailOpen() { pilotBook_(); SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(MAIL_HTML.replace("/*LIB*/", function () { return "(" + PILOT_LIB.toString() + ")();"; })).setWidth(1060).setHeight(740), "아고다 메일 예약 자동 배정 (실험 사본)"); }
function mailNow_() { return Utilities.formatDate(new Date(), "Asia/Seoul", "yyyy-MM-dd HH:mm"); }
// 시험 탭이 없으면 예약표 탭을 그대로 베껴 만든다(처음 한 번). 베낀 탭은 그대로 두고 쓰지 않는다
function mailTabs() { return pilotLock_(function () { var b = pilotBook_(), Q = []; ["main", "annex"].forEach(function (k) { Q.push([MAIL_TAB[k], k, 0], [MAIL_BAK[k], k, 1]); }); Q = Q.filter(function (q) { return !b.getSheetByName(q[0]); }); if (!Q.length) { mailSheet_(b); return { left: 0 }; }
  // 탭이 커서 한 번 부를 때 하나씩만 베낀다(스크립트 시간 제한). 시험 탭 = 가장 최근 연도 탭의 사본, 보관 탭 = 시험 탭의 사본(숨김)
  var q = Q[0], w = q[1] === "main" ? "본관" : "신관", s = q[2] ? b.getSheetByName(MAIL_TAB[q[1]]) : b.getSheets().filter(function (x) { return new RegExp("^\\d{4}\\(" + w + "\\)$").test(x.getName()) && !x.isSheetHidden(); }).sort(function (x, y) { return x.getName() < y.getName() ? 1 : -1; })[0]; if (!s) throw new Error("「연도(" + w + ")」 탭이 없어 시험 탭을 만들지 못했습니다");
  var c = s.copyTo(b); c.setName(q[0]); if (q[2]) c.hideSheet(); SpreadsheetApp.flush(); return { left: Q.length - 1 }; }); }
function mailSheet_(b) { var s = b.getSheetByName(MAIL_LIST); if (!s) { s = b.insertSheet(MAIL_LIST); s.getRange(1, 1, 1, MAIL_HEAD.length).setValues([MAIL_HEAD]); s.setFrozenRows(1); } return s; }
function mailRows_(b) { var s = mailSheet_(b), n = s.getLastRow(); if (n < 2) return []; var h = s.getRange(1, 1, 1, MAIL_HEAD.length).getValues()[0]; if (h.join("|") !== MAIL_HEAD.join("|")) throw new Error("「" + MAIL_LIST + "」 탭의 머리글이 바뀌었습니다"); return s.getRange(2, 1, n - 1, MAIL_HEAD.length).getValues().map(function (v, i) { return { r: i + 1, id: String(v[0]), bld: v[2] === "신관" ? "annex" : "main", no: String(v[3]), name: String(v[4]), s: String(v[5]), e: String(v[6]), type: String(v[7]), from: String(v[8]), to: String(v[9]), ok: v[11] === true, at: String(v[12]), back: v[13] === "되돌림" }; }).filter(function (x) { return x.id; }); }
function mailCell_(sid, r, c, vs) { return { updateCells: { range: { sheetId: sid, startRowIndex: r, endRowIndex: r + 1, startColumnIndex: c, endColumnIndex: c + vs.length }, rows: [{ values: vs.map(function (v) { return { userEnteredValue: typeof v === "boolean" ? { boolValue: v } : { stringValue: String(v) } }; }) }], fields: "userEnteredValue" } }; }
function mailLoad() { var b = pilotBook_(), L = {}, t = Date.now(); ["main", "annex"].forEach(function (k) { L[k] = pilotF_().slim(pilotRead_(MAIL_TAB[k])); }); return JSON.stringify({ L: L, today: pilotToday_(), rows: mailRows_(b), undo: ["main", "annex"].filter(function (k) { return !!pilotKeep_(MAIL_TAB[k]); }), ms: Date.now() - t }); }
// ---- 메일 읽기(한 번에 40통) ----
// 휴지통도 본다(대표 2027-01-02 "휴지통도 읽기"). 스팸은 찾는 말과 받은 뒤 두 번 뺀다. 메일을 옮기거나 되살리지 않는다
function mailList_(q, n, tok) { var o = { q: q, maxResults: n, includeSpamTrash: true }; if (tok) o.pageToken = tok; return Gmail.Users.Messages.list("me", o); }
function mailBody_(p) { var a = [], h = []; (function go(x) { if (!x) return; var d = x.body && x.body.data; if (d && !(x.filename)) { var s = Utilities.newBlob(typeof d === "string" ? Utilities.base64DecodeWebSafe(d) : d).getDataAsString("UTF-8"); if (x.mimeType === "text/plain") a.push(s); else if (x.mimeType === "text/html") h.push(s); } (x.parts || []).forEach(go); })(p); return h.length ? mailA_().text(h.join("\n")) : a.join("\n"); }
function mailGet_(id) { var m = Gmail.Users.Messages.get("me", id, { format: "full" }), H = {}; (m.payload.headers || []).forEach(function (x) { H[x.name.toLowerCase()] = x.value; }); return { id: id, star: (m.labelIds || []).indexOf("STARRED") >= 0, trash: (m.labelIds || []).indexOf("TRASH") >= 0, spam: (m.labelIds || []).indexOf("SPAM") >= 0, ms: +m.internalDate, from: H.from, subject: H.subject, body: mailBody_(m.payload) }; }
function mailPull(tok) { pilotBook_(); var A = mailA_(), l = mailList_(MAIL_Q, MAIL_PAGE, tok), out = (l.messages || []).map(function (x) { return mailGet_(x.id); }).filter(function (m) { return !m.spam; }).map(A.parse); return JSON.stringify({ L: out, next: l.nextPageToken || "", n: out.length }); }
// 진단(대표가 처음 한 번): 글자 · 숫자를 가린 모양과 건수만
function mailShape() { pilotBook_(); var A = mailA_(), l = mailList_("from:agoda.com newer_than:14d -in:spam", 60), c = {}, seen = {}, out = [], tr = 0, sr = 0; (l.messages || []).forEach(function (x) { var m = mailGet_(x.id); if (m.spam) return; if (m.trash) tr++; if (m.star) sr++; var r = A.parse(m), k = r.kind + (r.why ? " · " + r.why : ""); c[k] = (c[k] || 0) + 1; if ((seen[k] = (seen[k] || 0) + 1) <= 1) out.push("[" + k + "]\n제목: " + A.mask(m.subject) + "\n본문: " + A.mask(m.body)); });
  var t = "아고다에서 온 메일 " + (l.messages || []).length + "통(14일 안, 최대 60통) · 그중 휴지통 " + tr + "통, 별표 " + sr + "통\n" + Object.keys(c).map(function (k) { return k + ": " + c[k]; }).join("\n") + "\n\n" + out.join("\n\n"); Logger.log(t); SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput('<textarea style="width:100%;height:480px" readonly>' + t.replace(/&/g, "&amp;").replace(/</g, "&lt;") + "</textarea>").setWidth(760).setHeight(520), "메일 모양 진단 — 글자와 숫자는 가렸습니다"); return t; }
// ---- 쓰기: 예약표와 「윙스에 적을 호수」 줄을 한 묶음으로(하나라도 틀리면 전부 거절) ----
function mailApply(k, js) { return pilotLock_(function () {
  var ch = JSON.parse(js), A = mailA_(), F = pilotF_(), b = pilotBook_(); if (!MAIL_TAB[k]) throw new Error("동을 알 수 없습니다"); var tab = MAIL_TAB[k], X = pilotRead_(tab), L = F.slim(X), td = pilotToday_(), have = {}; L.stays.forEach(function (o) { if (o.key) have[o.key] = 1; });
  if (ch.some(function (c) { return (c.t !== "add" && c.t !== "move" && c.t !== "drop") || (c.t === "drop" && c.s <= td) || (c.s0 || c.s) < td || c.s < td; })) return { stop: "새로 넣기 · 자리 옮기기 · 취소가 아닌 것이나 이미 입실한 예약이 들어 있습니다. 아무것도 바꾸지 않았습니다" };
  if (ch.some(function (c) { return c.t === "add" && have[String(c.no)]; })) return { stop: "그 사이 같은 예약번호가 예약표에 들어왔습니다. 두 번 넣지 않으려고 멈췄습니다 — [메일 다시 가져오기]를 눌러 주세요" };
  // 비우기 전에 그 메일을 한 번 더 읽어 정말 같은 번호의 취소 메일인지 본다
  if (ch.some(function (c) { if (c.t !== "drop") return false; var o = L.stays[c.st], m = o && c.cmail ? A.parse(mailGet_(String(c.cmail))) : null; return !m || m.kind !== "cancel" || !o.key || m.no !== o.key || o.ch && o.ch !== "아고다"; })) return { stop: "취소 메일과 예약표의 예약번호가 맞지 않습니다. 아무것도 바꾸지 않았습니다 — [메일 다시 가져오기]를 눌러 주세요" };
  var dup = {}; if (ch.some(function (c) { if (c.t !== "add") return false; var d = dup[c.no]; dup[c.no] = 1; return d || !/^\d{6,12}$/.test(c.no) || !c.mail; })) return { stop: "같은 예약번호가 두 번 들어 있습니다. 아무것도 바꾸지 않았습니다" };
  ch.forEach(function (c) { if (c.t === "add") c.note = A.memo({ no: c.no, name: c.name, nat: c.mail.nat, ci: c.s, co: c.e, ms: c.mail.ms, bld: k, room: c.mail.room, ko: A.koName(X, X.row[c.to].type), net: Math.round(c.amount) }); });
  var bak = b.getSheetByName(MAIL_BAK[k]).getSheetId(), q = F.requests(X, ch, { bak: bak, mark: A.auto }); if (q.stop) return { stop: "확인하는 사이 예약표가 바뀌었습니다. 아무것도 바꾸지 않았습니다 — [메일 다시 가져오기]를 눌러 주세요" };
  if (F.clash(L, ch).length) return { stop: "들어갈 자리에 그 사이 다른 예약이 들어왔습니다. 아무것도 바꾸지 않았습니다 — [메일 다시 가져오기]를 눌러 주세요" }; if (!q.q.length) return { stop: "넣을 것이 없습니다" };
  var ls = mailSheet_(b), sid = ls.getSheetId(), r0 = Math.max(1, ls.getLastRow()), now = mailNow_(), bid = Utilities.getUuid().slice(0, 8), no = function (id) { return String(id || "").split("-")[1] || ""; }; if (ls.getMaxRows() < r0 + ch.length + 1) ls.insertRowsAfter(ls.getMaxRows(), ch.length + 50);
  var lq = ch.map(function (c, i) { var o = c.st == null ? null : L.stays[c.st]; return mailCell_(sid, r0 + i, 0, [bid + "-" + i, now, A.BLD[k], o ? o.resNo : c.no, c.name || "", c.s, c.e, X.row[c.to || c.from].type, o ? no(c.from) : "", no(c.to), c.to ? A.wingsNo(k, no(c.to)) : "", false, "", c.t === "drop" ? "취소" : ""]); });
  Sheets.Spreadsheets.batchUpdate({ requests: q.q.concat(lq) }, b.getId());
  var Y = pilotRead_(tab), bad = F.check(X, Y, q.t), un = F.undo(X, q.rs, q.t, bak);
  if (bad.length) { Sheets.Spreadsheets.batchUpdate({ requests: un.concat(mailBack_(b, bid)) }, b.getId()); var Z = F.check(X, pilotRead_(tab), null); return { stop: Z.length ? "쓴 결과가 계획과 달랐고 되돌린 뒤에도 " + Z.length + "칸이 다릅니다 — 버전 기록에서 확인해 주세요" : "쓴 결과가 계획과 달라 모두 되돌렸습니다. 예약표는 처음과 같습니다" }; }
  pilotSave_(tab, { u: un, rs: q.rs, h: pilotHash_(Y, q.rs), n: ch.length, bid: bid }); return { ok: 1, n: ch.filter(function (c) { return c.t === "add"; }).length, mv: ch.filter(function (c) { return c.t === "move"; }).length, dr: ch.filter(function (c) { return c.t === "drop"; }).length }; }); }
function mailBack_(b, bid) { var sid = mailSheet_(b).getSheetId(); return mailRows_(b).filter(function (x) { return x.id.indexOf(bid + "-") === 0; }).map(function (x) { return mailCell_(sid, x.r, 13, ["되돌림"]); }); }
function mailUndo(k) { return pilotLock_(function () { var tab = MAIL_TAB[k], p = pilotKeep_(tab), b = pilotBook_(); if (!p) return { stop: "되돌릴 것이 없습니다" }; if (pilotHash_(pilotRead_(tab), p.rs) !== p.h) return { stop: "넣은 칸을 그 뒤에 누가 또 바꿨습니다. 덮어쓰지 않으려고 되돌리지 않았습니다" }; Sheets.Spreadsheets.batchUpdate({ requests: p.u.concat(mailBack_(b, p.bid)) }, b.getId()); pilotSave_(tab, null); return { ok: 1, n: p.n }; }); }
// [윙스에 적음]: ids = 그 예약의 줄 모두, last = 지금 살아 있는 마지막 줄. 켜면 그 줄만 체크, 끄면 체크를 지운다
function mailCheck(js) { return pilotLock_(function () { var q = JSON.parse(js), b = pilotBook_(), sid = mailSheet_(b).getSheetId(), R = mailRows_(b).filter(function (x) { return q.ids.indexOf(x.id) >= 0; }); if (R.length !== q.ids.length) return { stop: "목록이 그 사이 바뀌었습니다. 다시 열어 주세요", rows: mailRows_(b) }; var now = mailNow_().slice(11); Sheets.Spreadsheets.batchUpdate({ requests: R.map(function (x) { var on = q.on && x.id === q.last; return mailCell_(sid, x.r, 11, [on, on ? now : ""]); }) }, b.getId()); return { ok: 1, rows: mailRows_(b) }; }); }

var PILOT_HTML = "<!DOCTYPE html><html lang=\"ko\"><head><meta charset=\"utf-8\"><style>\n*{box-sizing:border-box}body{margin:0;font:15px/1.5 -apple-system,BlinkMacSystemFont,\"Apple SD Gothic Neo\",\"Malgun Gothic\",sans-serif;color:#1d1d1f;background:#f7f7f7}\nmain{padding:16px 20px 96px}h2{font-size:17px;margin:20px 0 8px}h2 small{font-weight:400;color:#5f5f5f;font-size:14px}p{margin:4px 0}.mut{color:#5f5f5f;font-size:14px}\nbutton,select,input{font:inherit}button{min-height:40px;padding:0 16px;border-radius:10px;border:1px solid #cfcfcf;background:#fff;cursor:pointer}button.go{background:#1d1d1f;color:#fff;border-color:#1d1d1f}button.end{background:#257c55;border-color:#257c55;color:#fff}button:disabled{opacity:.4;cursor:default}\nbutton:focus-visible,select:focus-visible,label:focus-within{outline:2px solid #00727a;outline-offset:2px}\n.top{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.say{margin:14px 0;padding:12px 14px;border-radius:10px;background:#fff;border:1px solid #e3e3e3}.say b{font-size:17px}.say.bad{border-color:#c83b43;background:#fdf3f3}.say.ok{border-color:#257c55;background:#f1f8f4}\ntable{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e3e3e3;border-radius:10px;overflow:hidden}td,th{padding:8px 10px;text-align:left;border-top:1px solid #eee;vertical-align:top}th{font-weight:600;font-size:13px;color:#5f5f5f;border-top:0}td.n{white-space:nowrap}\n.seg{display:inline-flex;border:1px solid #cfcfcf;border-radius:10px;overflow:hidden}.seg button{border:0;border-radius:0;border-left:1px solid #cfcfcf;padding:0 12px;min-height:36px}.seg button:first-child{border-left:0}.seg button.on{background:#1d1d1f;color:#fff}\ntr.wait td:first-child{box-shadow:inset 3px 0 #c83b43}.mv{color:#00727a}.no{color:#c83b43}\nfooter{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid #ddd;padding:12px 20px;display:flex;gap:10px;align-items:center}footer .mut{flex:1}\ndetails{margin:8px 0}summary{cursor:pointer;min-height:32px}\n</style></head><body><main>\n<div class=\"top\"><label>탭 <select id=\"tab\"></select></label><label><input type=\"file\" id=\"f\" accept=\".xls,.xlsx\"></label><button id=\"re\" hidden>다시 읽기</button><button id=\"un\" hidden>지난번 고친 것 되돌리기</button></div>\n<div id=\"say\" class=\"say\" aria-live=\"polite\">예약표를 읽는 중입니다…</div><div id=\"body\"></div></main>\n<footer><span class=\"mut\" id=\"ft\"></span><button id=\"all\" hidden>모두 맞음</button><button id=\"go\" class=\"go\" hidden>예약표 고치기</button></footer>\n<script src=\"https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js\"></script>\n<script>/*LIB*/</script>\n<script>\nvar F=OPS.SheetFix,RC=SettleDbRecon,SDB=OPS.Settle.sdb,S={},$=function(i){return document.getElementById(i)},E=function(t){return String(t==null?\"\":t).replace(/[&<>\"]/g,function(c){return{\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\"}[c]})};\nfunction call(n){var a=[].slice.call(arguments,1);return new Promise(function(y,x){var r=google.script.run.withSuccessHandler(y).withFailureHandler(x);r[n].apply(r,a)})}\nfunction say(h,k){$(\"say\").className=\"say \"+(k||\"\");$(\"say\").innerHTML=h}\nfunction md(s){return +s.slice(5,7)+\"/\"+ +s.slice(8)}function rm(id){return String(id||\"\").split(\"-\")[1]||\"\"}function nights(a,b){return Math.round((Date.parse(b)-Date.parse(a))/864e5)}\nfunction err(e){busy(false);say(\"<b>멈췄습니다</b><p>\"+E(e&&e.message||e)+\"</p>\",\"bad\")}\nfunction busy(v){S.busy=v;[\"go\",\"all\",\"re\",\"un\",\"tab\",\"f\"].forEach(function(i){$(i).disabled=v});if(!v&&S.D)draw()}\nasync function read(){busy(true);say(\"예약표를 읽는 중입니다…\");var r=JSON.parse(await call(\"pilotLoad\",$(\"tab\").value));S.L=r.L;S.today=r.today;S.readMs=r.ms;$(\"un\").hidden=!r.undo;$(\"re\").hidden=false;S.done=null;busy(false);S.W?calc():say(\"예약표를 읽었습니다(\"+(r.ms/1000).toFixed(1)+\"초). <b>윙스 전체 고객 목록 파일을 골라 주세요.</b>\")}\nasync function file(){var f=$(\"f\").files[0];if(!f)return;S.fn=f.name;var wb=XLSX.read(await f.arrayBuffer(),{type:\"array\"}),w=F.wings(wb,XLSX,SDB,RC);if(w.error){S.W=S.D=null;$(\"body\").innerHTML=\"\";return say(\"<b>윙스 파일을 읽지 못했습니다</b><p>\"+E(w.error)+\"</p>\",\"bad\")}S.W=w;S.done=null;calc()}\n// 사람에게 하나씩 물을 것 = 시스템이 어느 쪽이 맞는지 모르는 것. 나머지는 [모두 맞음] 1번\nfunction clear(x){return x.k===\"num\"?!!x.auto:x.k===\"gone\"?!!S.W.hasSts:x.k===\"add\"?!!x.type&&S.W.hasSts&&!x.twin:false}\nfunction calc(){var D=S.D=F.diff(S.L,S.W.rows,RC,S.today);S.ans={};S.ok=false;\n D.items.forEach(function(x){if(x.k===\"add\"){var t=D.items.find(function(y){return y!==x&&y.st!=null&&y.ci===x.ci&&y.name&&x.name&&y.name.toUpperCase().replace(/\\s/g,\"\")===x.name.toUpperCase().replace(/\\s/g,\"\")});if(t)x.twin=rm(t.room)}});\n D.ask=D.items.filter(function(x){return/^(add|date|gone|num)$/.test(x.k)});D.easy=D.ask.filter(clear);D.hard=D.ask.filter(function(x){return!clear(x)});D.info=D.items.filter(function(x){return x.k===\"info\"});D.wroom=D.items.filter(function(x){return x.k===\"wroom\"});\n D.easy.forEach(function(x){S.ans[x.id]={on:true,take:\"wings\",type:x.type}});plan();draw()}\nfunction plan(){var A={};Object.keys(S.ans).forEach(function(k){A[k]=S.ans[k]});var t=performance.now();S.P=F.arrange(S.L,S.D.items,A,S.today,{ms:3000});S.planMs=performance.now()-t}\nfunction what(x){return x.k===\"add\"?\"예약표에 없음 → 넣기\":x.k===\"gone\"?E(x.why)+\" → 빼기\":x.k===\"num\"?(x.from?\"번호 다름\":\"번호 없음 → 적기\"):\"날짜 다름\"}\nfunction res(x){var a=S.ans[x.id];if(!a)return\"\";if(!a.on)return'<span class=\"mut\">그대로 둠</span>';var r=S.P.res[x.id];if(!r)return\"\";if(!r.ok)return'<span class=\"no\">못 넣음 — '+E(r.why)+\"</span>\";if(x.k!==\"add\"&&x.k!==\"date\")return\"\";return\"<b>\"+E(rm(r.room))+\"호</b>\"+(r.moves?' <span class=\"mv\">예약 '+r.moves+\"건 옮김</span>\":\"\")}\nfunction who(x){return E(x.name||\"(이름 없음)\")+'<br><span class=\"mut\">'+E(x.no)+\"</span>\"}\nfunction when(x){var w=md(x.ci)+\"~\"+md(x.co)+\" · \"+nights(x.ci,x.co)+\"박\";return x.k===\"date\"?\"윙스 \"+w+'<br><span class=\"mut\">예약표 '+md(x.s)+\"~\"+md(x.e)+\" · \"+nights(x.s,x.e)+\"박</span>\":w}\nfunction pick(x){var a=S.ans[x.id],b=function(v,t){return'<button data-id=\"'+E(x.id)+'\" data-v=\"'+v+'\" class=\"'+(a&&(a.on?\"wings\":\"keep\")===v?\"on\":\"\")+'\" aria-pressed=\"'+!!(a&&(a.on?\"wings\":\"keep\")===v)+'\">'+t+\"</button>\"};\n var s=x.k===\"add\"&&!x.type?'<select data-ty=\"'+E(x.id)+'\" aria-label=\"객실 타입\"><option value=\"\">타입 고르기</option>'+S.D.types.map(function(t){return\"<option\"+(a&&a.type===t?\" selected\":\"\")+\">\"+E(t)+\"</option>\"}).join(\"\")+\"</select> \":\"\";\n return s+'<span class=\"seg\">'+b(\"wings\",x.k===\"add\"?\"넣기\":x.k===\"gone\"?\"빼기\":\"윙스대로\")+b(\"keep\",x.k===\"add\"?\"안 넣기\":\"그대로\")+\"</span>\"}\nfunction table(L,ask){return\"<table><tr><th>예약</th><th>날짜</th><th>지금 방</th><th>할 일</th><th>\"+(ask?\"고르기\":\"\")+\"</th><th>결과</th></tr>\"+L.map(function(x){return'<tr class=\"'+(ask&&!S.ans[x.id]?\"wait\":\"\")+'\"><td>'+who(x)+'</td><td class=\"n\">'+when(x)+'</td><td class=\"n\">'+(x.room?rm(x.room)+\"호\":\"—\")+\"</td><td>\"+what(x)+(x.twin?'<br><span class=\"no\">같은 이름이 '+x.twin+\"호에 있음</span>\":\"\")+'</td><td class=\"n\">'+pick(x)+\"</td><td>\"+res(x)+\"</td></tr>\"}).join(\"\")+\"</table>\"}\nfunction draw(){var D=S.D,h=\"\",left=D.hard.filter(function(x){return!S.ans[x.id]}).length,ch=S.P.changes,mv=ch.filter(function(c){return c.t===\"move\"});\n if(S.done){return drawDone()}\n var odd=D.pairs<D.wings*0.5;\n if(!D.ask.length)say(\"<b>모두 맞습니다.</b><p>윙스 \"+D.wings+\"건과 예약표가 같습니다.\"+(D.info.length?\" 직접 볼 것 \"+D.info.length+\"건은 아래에 있습니다.\":\"\")+\"</p>\",\"ok\");\n else say(\"<b>틀린 곳 \"+D.ask.length+\"건</b> — 미리 정한 것 \"+D.easy.length+\"건, 골라야 할 것 \"+D.hard.length+\"건<p class='mut'>윙스 \"+D.wings+\"건 중 \"+D.pairs+\"건 짝을 찾음 · \"+E(S.fn)+\"</p>\"+(odd?\"<p class='no'>짝이 절반도 안 맞습니다. 다른 동이나 다른 날짜의 파일인지 확인해 주세요.</p>\":\"\")+(S.W.hasSts?\"\":\"<p class='no'>이 파일에는 상태 칸이 없어 취소를 알 수 없습니다. 하나씩 확인해 주세요.</p>\"),odd?\"bad\":\"\");\n if(D.hard.length)h+=\"<h2>골라 주세요 <small>\"+(left?\"남은 것 \"+left+\"건\":\"모두 고름\")+\"</small></h2>\"+table(D.hard,1);\n if(D.easy.length)h+=\"<h2>이렇게 고칩니다 <small>틀리면 바꾸세요</small></h2>\"+table(D.easy,1);\n if(mv.length)h+=\"<h2>자리를 만들려고 옮기는 예약 \"+mv.length+\"건 <small>같은 타입 안에서만, 묵는 중인 손님은 옮기지 않음</small></h2><table><tr><th>예약</th><th>날짜</th><th>옮김</th></tr>\"+mv.map(function(c){return\"<tr><td>\"+E(c.name||\"(이름 없음)\")+'</td><td class=\"n\">'+md(c.s)+\"~\"+md(c.e)+'</td><td class=\"n mv\">'+rm(c.from)+\"호 → <b>\"+rm(c.to)+\"호</b></td></tr>\"}).join(\"\")+\"</table>\";\n h+=side();$(\"body\").innerHTML=h;\n $(\"all\").hidden=$(\"go\").hidden=!D.ask.length||S.ok&&false;$(\"all\").hidden=S.ok||!D.ask.length;$(\"go\").hidden=!S.ok;$(\"all\").disabled=S.busy||left>0;$(\"go\").disabled=S.busy||!ch.length||!S.P.ok;\n $(\"ft\").textContent=!D.ask.length?\"\":left?\"먼저 위에서 \"+left+\"건을 골라 주세요\":S.ok?\"확인했습니다 → [예약표 고치기]를 누르면 \"+ch.length+\"건을 한 번에 고칩니다\":\"표가 맞으면 [모두 맞음] → 다음은 [예약표 고치기]\"}\nfunction side(){var D=S.D,h=\"\";if(D.wroom.length)h+=\"<details\"+(S.done?\" open\":\"\")+\"><summary>윙스에서 바꿀 방 번호 \"+D.wroom.length+\"건</summary><table><tr><th>예약</th><th>입실</th><th>윙스</th><th>예약표</th></tr>\"+D.wroom.map(function(x){return\"<tr><td>\"+who(x)+'</td><td class=\"n\">'+md(x.ci)+\"</td><td>\"+(rm(x.wr)||\"배정 전\")+\"</td><td><b>\"+rm(x.room)+\"</b></td></tr>\"}).join(\"\")+\"</table></details>\";\n var M=D.info.concat(S.W.multi.map(function(w){return{name:w.name,no:w.ota||w.resNo,ci:w.ci,co:w.co,room:\"\",why:\"방이 여러 개인 예약 — 직접 확인\"}}));if(M.length)h+=\"<details><summary>직접 볼 것 \"+M.length+\"건 <span class='mut'>(고치지 않습니다)</span></summary><table><tr><th>예약</th><th>날짜</th><th>방</th><th>까닭</th></tr>\"+M.map(function(x){return\"<tr><td>\"+who(x)+'</td><td class=\"n\">'+md(x.ci)+\"~\"+md(x.co)+\"</td><td>\"+rm(x.room)+\"</td><td>\"+E(x.why)+\"</td></tr>\"}).join(\"\")+\"</table></details>\";\n if(S.W.lost)h+=\"<p class='mut'>윙스 파일에서 번호나 날짜가 없어 읽지 못한 줄 \"+S.W.lost+\"개</p>\";return h}\nfunction drawDone(){var D=S.D,n=D.ask.length,r=S.done;say(n?\"<b>\"+r.n+\"건을 고쳤습니다. 아직 다른 곳 \"+n+\"건</b><p class='mut'>그대로 두기로 했거나 자리가 없던 것입니다.</p>\"+r.t:\"<b>\"+r.n+\"건을 고쳤습니다. 이제 모두 맞습니다.</b>\"+r.t,n?\"\":\"ok\");$(\"body\").innerHTML=(n?\"<h2>아직 다른 곳</h2><table><tr><th>예약</th><th>날짜</th><th>지금 방</th><th>할 일</th></tr>\"+D.ask.map(function(x){return\"<tr><td>\"+who(x)+'</td><td class=\"n\">'+when(x)+\"</td><td>\"+(x.room?rm(x.room)+\"호\":\"—\")+\"</td><td>\"+what(x)+(r.why[x.id]?'<br><span class=\"no\">'+E(r.why[x.id])+\"</span>\":\"\")+\"</td></tr>\"}).join(\"\")+\"</table>\":\"\")+side();$(\"all\").hidden=$(\"go\").hidden=true;$(\"ft\").textContent=D.wroom.length?\"다음 → 윙스에서 방 번호 \"+D.wroom.length+\"건을 바꿔 주세요\":\"\"}\nasync function go(){var why={};Object.keys(S.P.res).forEach(function(k){if(!S.P.res[k].ok)why[k]=S.P.res[k].why});busy(true);say(\"예약표를 고치는 중입니다. 창을 닫지 마세요…\");var t=Date.now(),r=JSON.parse(await call(\"pilotApply\",$(\"tab\").value,JSON.stringify(S.P.changes)));if(r.stop){S.ok=false;busy(false);return say(\"<b>고치지 않았습니다</b><p>\"+E(r.stop)+\"</p>\",\"bad\")}\n S.L=r.L;S.done={n:r.n,why:why,t:\"<p class='mut'>\"+((Date.now()-t)/1000).toFixed(1)+\"초 걸림 · 쓴 뒤 \"+r.cells.toLocaleString()+\"칸을 다시 읽어 확인함(\"+Object.keys(r.ms).map(function(k){return k+\" \"+(r.ms[k]/1000).toFixed(1)}).join(\" · \")+\")</p>\"};$(\"un\").hidden=false;recheck();busy(false)}\nfunction recheck(){var d=S.done;calc();S.done=d;S.ans={};S.P={changes:[],res:{},ok:true}}\nasync function undo(){busy(true);say(\"되돌리는 중입니다…\");var r=JSON.parse(await call(\"pilotUndo\",$(\"tab\").value));if(r.stop){busy(false);return say(\"<b>되돌리지 않았습니다</b><p>\"+E(r.stop)+\"</p>\",\"bad\")}S.L=r.L;S.done=null;$(\"un\").hidden=true;if(S.W)calc();busy(false);say(\"<b>\"+r.n+\"건을 되돌렸습니다.</b> 예약표는 고치기 전과 같습니다. <span class='mut'>\"+(r.ms/1000).toFixed(1)+\"초</span>\",\"ok\")}\n$(\"body\").addEventListener(\"click\",function(e){var b=e.target.closest(\"button[data-id]\");if(!b||S.busy)return;var x=S.D.items.find(function(y){return y.id===b.dataset.id}),a=S.ans[x.id]||{};S.ans[x.id]={on:b.dataset.v===\"wings\",take:b.dataset.v,type:a.type||x.type};S.ok=false;plan();draw()});\n$(\"body\").addEventListener(\"change\",function(e){var s=e.target.closest(\"select[data-ty]\");if(!s)return;S.ans[s.dataset.ty]=s.value?{on:true,take:\"wings\",type:s.value}:undefined;if(!s.value)delete S.ans[s.dataset.ty];S.ok=false;plan();draw()});\n$(\"all\").onclick=function(){S.ok=true;draw();$(\"go\").focus()};$(\"go\").onclick=function(){go().catch(err)};$(\"un\").onclick=function(){undo().catch(err)};$(\"re\").onclick=function(){read().catch(err)};$(\"f\").onchange=function(){file().catch(err)};$(\"tab\").onchange=function(){S.D=null;$(\"body\").innerHTML=\"\";read().catch(err)};\ncall(\"pilotTabs\").then(function(t){if(!t.length)throw new Error(\"「(본관)」이나 「(신관)」 탭이 없습니다\");$(\"tab\").innerHTML=t.map(function(n){return\"<option>\"+E(n)+\"</option>\"}).join(\"\");return read()}).catch(err);\n</script></body></html>\n";
var MAIL_HTML = "<!DOCTYPE html><html lang=\"ko\"><head><meta charset=\"utf-8\"><style>\n*{box-sizing:border-box}body{margin:0;font:15px/1.5 -apple-system,BlinkMacSystemFont,\"Apple SD Gothic Neo\",\"Malgun Gothic\",sans-serif;color:#1d1d1f;background:#f7f7f7}\nmain{padding:16px 20px 96px}h2{font-size:17px;margin:20px 0 8px}h2 small{font-weight:400;color:#5f5f5f;font-size:14px}p{margin:4px 0}.mut{color:#5f5f5f;font-size:14px}\nbutton,select,input{font:inherit}button{min-height:40px;padding:0 16px;border-radius:10px;border:1px solid #cfcfcf;background:#fff;cursor:pointer}button.go{background:#1d1d1f;color:#fff;border-color:#1d1d1f}button.end{background:#257c55;border-color:#257c55;color:#fff}button:disabled{opacity:.4;cursor:default}\nbutton:focus-visible,select:focus-visible,label:focus-within{outline:2px solid #00727a;outline-offset:2px}\n.top{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.say{margin:14px 0;padding:12px 14px;border-radius:10px;background:#fff;border:1px solid #e3e3e3}.say b{font-size:17px}.say.bad{border-color:#c83b43;background:#fdf3f3}.say.ok{border-color:#257c55;background:#f1f8f4}\ntable{width:100%;border-collapse:collapse;background:#fff;border:1px solid #e3e3e3;border-radius:10px;overflow:hidden}td,th{padding:8px 10px;text-align:left;border-top:1px solid #eee;vertical-align:top}th{font-weight:600;font-size:13px;color:#5f5f5f;border-top:0}td.n{white-space:nowrap}\n.seg{display:inline-flex;border:1px solid #cfcfcf;border-radius:10px;overflow:hidden}.seg button{border:0;border-radius:0;border-left:1px solid #cfcfcf;padding:0 12px;min-height:36px}.seg button:first-child{border-left:0}.seg button.on{background:#1d1d1f;color:#fff}\ntr.wait td:first-child{box-shadow:inset 3px 0 #c83b43}.mv{color:#00727a}.no{color:#c83b43}\nfooter{position:fixed;left:0;right:0;bottom:0;background:#fff;border-top:1px solid #ddd;padding:12px 20px;display:flex;gap:10px;align-items:center}footer .mut{flex:1}\ndetails{margin:8px 0}summary{cursor:pointer;min-height:32px}\n\n.big{font-size:26px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.1}.b{display:inline-block;font-size:12px;font-weight:600;padding:1px 7px;border-radius:6px;border:1px solid #cfcfcf;margin-right:6px}.num{font-variant-numeric:tabular-nums}.cp{min-height:36px;padding:0 10px;font-size:13px;border-radius:8px;white-space:nowrap}\n.ck{display:inline-flex;gap:8px;align-items:center;min-height:40px;white-space:nowrap;cursor:pointer}.ck input{width:20px;height:20px;accent-color:#257c55}tr.dn td{color:#6f6f6f;background:#fafafa}tr.off td{color:#6f6f6f}td{vertical-align:middle;overflow-wrap:anywhere}td select{min-height:40px;border-radius:8px;border:1px solid #cfcfcf;background:#fff;padding:0 6px}.bar{height:8px;border-radius:4px;background:#e6e6e6;overflow:hidden;margin-top:8px}.bar i{display:block;height:100%;background:#257c55}\n</style></head><body><main>\n<div class=\"top\"><span class=\"seg\"><button id=\"t1\" class=\"on\">메일 예약</button><button id=\"t2\">윙스에 적을 호수</button></span><button id=\"re\">메일 다시 가져오기</button><button id=\"un\" hidden>지난번 넣은 것 되돌리기</button></div>\n<div id=\"say\" class=\"say\" aria-live=\"polite\">예약표를 읽는 중입니다…</div><div id=\"body\"></div></main>\n<footer><span class=\"mut\" id=\"ft\"></span><button id=\"go\" class=\"go\" hidden>예약표에 넣기</button></footer>\n<script>/*LIB*/</script>\n<script>\nvar F=OPS.SheetFix,A=OPS.Agoda,B=[\"main\",\"annex\"],S={v:1,L:null,M:[],off:{},room:{},P:{}},$=function(i){return document.getElementById(i)},E=function(t){return String(t==null?\"\":t).replace(/[&<>\"]/g,function(c){return{\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\"}[c]})};\nfunction call(n){var a=[].slice.call(arguments,1);return new Promise(function(y,x){var r=google.script.run.withSuccessHandler(y).withFailureHandler(x);r[n].apply(r,a)})}\nfunction say(h,k){$(\"say\").className=\"say \"+(k||\"\");$(\"say\").innerHTML=h}function md(s){return +s.slice(5,7)+\"/\"+ +s.slice(8)}function rm(id){return String(id||\"\").split(\"-\")[1]||\"\"}function nights(a,b){return Math.round((Date.parse(b)-Date.parse(a))/864e5)}\nfunction bb(k){return'<span class=\"b\">'+A.BLD[k]+\"</span>\"}function tr(r){return r.star?' <span class=\"b\">처리한 메일</span>':r.trash?' <span class=\"b no\">휴지통</span>':\"\"}function ty(t){var m=/\\]\\s*([^\\]]+)$/.exec(t||\"\");return m?m[1]:t}function when(s,e){return md(s)+\"~\"+md(e)+\" · \"+nights(s,e)+\"박\"}function who(n,no){return E(n||\"(이름 없음)\")+'<br><span class=\"mut num\">'+E(no)+\"</span>\"}\nfunction busy(v){S.busy=v;[\"go\",\"re\",\"un\",\"t1\",\"t2\"].forEach(function(i){$(i).disabled=v});document.querySelectorAll(\"#body input,#body select\").forEach(function(x){x.disabled=v})}\nfunction err(e){busy(false);$(\"go\").hidden=true;$(\"body\").innerHTML=\"\";var t=e&&e.message||String(e);say(\"<b>멈췄습니다</b><p>\"+E(t)+\"</p><p>\"+(/Gmail|insufficient|permission|권한/i.test(t)?\"회사 계정으로 이 시트를 열었는지, 메일 읽기 권한을 허용했는지 확인해 주세요.\":\"[메일 다시 가져오기]를 누르면 예약표에 이미 들어간 것은 빼고 남은 것만 나옵니다.\")+\"</p>\",\"bad\")}\nfunction take(r){S.L=r.L;S.today=r.today;S.rows=r.rows;S.undo=r.undo;$(\"un\").hidden=!r.undo.length}\nasync function load(){busy(true);S.ready=false;S.note=\"\";say(\"시험 탭을 확인하는 중입니다…\");var t;do{t=JSON.parse(await call(\"mailTabs\"));if(t.stop)throw new Error(t.stop);if(t.left)say(\"처음이라 예약표 탭을 베껴 시험 탭을 만드는 중입니다(남은 것 \"+t.left+\"개). 창을 닫지 마세요…\")}while(t.left);say(\"본관 · 신관 예약표를 읽는 중입니다…\");take(JSON.parse(await call(\"mailLoad\")));S.M=[];S.n=0;S.off={};S.room={};var k=\"\";do{var r=JSON.parse(await call(\"mailPull\",k));S.M=S.M.concat(r.L);S.n+=r.n;k=r.next;say(\"메일을 읽는 중입니다… \"+S.n+\"통\")}while(k&&S.n<600);S.more=!!k;plan(true);S.ready=true;busy(false);draw()}\n// 직원은 예약표에 적은 메일에 별표를 달고 지운다(대표 2027-01-02) → 별표가 있는 메일은 이미 처리한 것으로 보고 체크를 끈 채로 보인다\nfunction plan(first){var have={},was={},T={};B.forEach(function(b){T[b]=S.L[b].rows;S.L[b].stays.forEach(function(o){if(o.key){var p=have[o.key];have[o.key]={bld:b,room:rm(o.id),s:o.s,e:o.e,st:o.i,name:o.name,ch:o.ch,lock:o.lock,n:p?p.n+1:1}}})});S.rows.forEach(function(r){if(!r.back&&!r.from)was[r.no]=1});S.D=A.sort(S.M,have,was,T,S.today);if(first)S.D.add.forEach(function(r){if(r.star)S.off[r.no]=1});if(first)S.D.drop.forEach(function(r){if(r.star||r.lock)S.off[\"c\"+r.no]=1});lay()}\n// 배정: 지금 있는 테트리스 계산 그대로. 사람이 고른 호수가 있으면 그것을 먼저\nfunction lay(){B.forEach(function(b){var it=[],an={};S.D.add.forEach(function(r){if(r.bld!==b)return;var x={id:\"a\"+r.no,k:\"add\",no:r.no,name:r.name,ci:r.ci,co:r.co,type:r.type,amount:r.net,partner:\"아고다\",wr:\"\",w:0};it.push(x);if(!S.off[r.no])an[x.id]={on:true,type:r.type,room:S.room[r.no]||\"\"}});S.D.drop.forEach(function(r){if(r.h.bld!==b||S.off[\"c\"+r.no])return;var x={id:\"c\"+r.no,k:\"gone\",st:r.h.st};it.push(x);an[x.id]={on:true,take:\"wings\"}});var P=S.P[b]=F.arrange(S.L[b],it,an,S.today,{ms:1200});var re=false;S.D.add.forEach(function(r){var q=P.res[\"a\"+r.no];if(r.bld===b&&S.room[r.no]&&q&&q.room!==S.room[r.no]){delete S.room[r.no];re=true}});if(re)lay.again=true});if(lay.again){lay.again=false;lay()}}\n// 고를 수 있는 방 = 지금도 비어 있고 계획대로 해도 비어 있는 방(다른 예약을 옮겨야 비는 방은 골라도 그대로 되지 않는다)\nfunction free(r){var L=S.L[r.bld],C=S.P[r.bld].changes,mv={},all=[];C.forEach(function(c){if(c.st!=null)mv[c.st]=c;else if(c.no!==r.no)all.push([c.to,c.s,c.e])});L.stays.forEach(function(o){var c=mv[o.i];if(c&&c.t===\"drop\")return;all.push([o.id,o.s,o.e]);if(c)all.push([c.to,o.s,o.e])});return L.rows.filter(function(q){return!q.off&&q.type===r.type&&!all.some(function(a){return a[0]===q.id&&a[1]<r.co&&r.ci<a[2]})&&!(L.holes[q.id]||[]).some(function(h){return h[0]<r.co&&r.ci<h[1]})}).map(function(q){return q.id})}\nfunction res(r){return S.P[r.bld].res[\"a\"+r.no]||{}}\nfunction mvs(b){return S.P[b].changes.filter(function(c){return c.t===\"move\"})}\nfunction drops(){return S.D.drop.filter(function(r){return!S.off[\"c\"+r.no]})}\nfunction draw(){$(\"t1\").className=S.v===1?\"on\":\"\";$(\"t2\").className=S.v===2?\"on\":\"\";var T=A.todo(S.rows,S.today),n=T.move.length+T.add.length;$(\"t2\").textContent=\"윙스에 적을 호수\"+(n?\" \"+n:\"\");if(S.v===2)return list(T,n);$(\"re\").hidden=false;if(!S.ready){$(\"body\").innerHTML=\"\";$(\"go\").hidden=true;return}\n var D=S.D,dr=drops(),put=D.add.filter(function(r){return!S.off[r.no]&&res(r).ok}),no=D.add.filter(function(r){return!S.off[r.no]&&!res(r).ok}),tab=D.add.filter(function(r){return S.off[r.no]||res(r).ok}),h=\"\",old=tab.filter(function(r){return r.star&&S.off[r.no]}).length,hand=no.map(function(r){return Object.assign({},r,{why:res(r).why||\"자리를 찾지 못함\"})}).concat(D.hand);\n if(!S.n)say(\"<b>이 계정 메일함에 최근 3일 아고다 예약 메일이 없습니다.</b><p>회사 계정으로 시트를 열었는지 확인해 주세요.</p>\",\"bad\");\n else say((S.note||\"\")+\"<b>새 예약 \"+(tab.length+hand.length)+\"건</b> — 바로 넣을 수 있음 \"+(tab.length-old)+\"건, \"+(old?\"처리한 메일 \"+old+\"건, \":\"\")+\"직접 볼 것 \"+hand.length+\"건\"+(D.drop.length?\"<br><b>취소된 예약 \"+D.drop.length+\"건</b> — 예약표에서 비움\":\"\")+\"<p class='mut'>메일 \"+S.n+\"통을 읽음 · 이미 예약표에 있는 \"+D.had+\"건은 뺐습니다\"+(D.off?\" · 취소된 새 예약 \"+D.off+\"건은 넣지 않음\":\"\")+\"<br>휴지통에 있는 메일도 읽습니다. 지운 지 30일이 지났거나 휴지통을 비운 메일은 읽을 수 없습니다.</p>\"+(S.more?\"<p class='no'>메일이 너무 많아 600통까지만 읽었습니다.</p>\":\"\"),!tab.length&&!hand.length&&!D.ask.length&&!D.drop.length?\"ok\":\"\");\n if(D.drop.length)h+=\"<h2>취소된 예약 <small>체크한 것만 예약표에서 비웁니다. 되돌리기로 살릴 수 있습니다</small></h2><table><tr><th>비우기</th><th>예약</th><th>날짜</th><th>동 · 호수</th><th></th></tr>\"+D.drop.map(function(r){var on=!S.off[\"c\"+r.no],q=S.L[r.h.bld].stays[r.h.st];return'<tr class=\"'+(on?\"\":\"off\")+'\"><td><label class=\"ck\"><input type=\"checkbox\" data-on=\"c'+r.no+'\" aria-label=\"'+E(r.name)+' 비우기\"'+(on?\" checked\":\"\")+\"></label></td><td>\"+who(r.name,r.no)+tr(r)+'</td><td class=\"n\">'+when(r.h.s,r.h.e)+\"</td><td>\"+bb(r.h.bld)+r.h.room+'호</td><td>'+[r.lock?'<span class=\"no\">'+E(r.lock)+\" — 확인하고 체크</span>\":\"\",q.val?'<span class=\"mut num\">예약표 금액 '+q.val.toLocaleString(\"en-US\")+\"</span>\":\"\",r.dated?\"\":'<span class=\"mut\">메일에서 날짜를 못 읽어 번호로만 맞춤</span>'].filter(Boolean).join(\"<br>\")+\"</td></tr>\"}).join(\"\")+\"</table><p class='mut'>취소 요금을 받는 예약이면 체크를 풀고 직접 고쳐 주세요.</p>\";\n if(tab.length)h+=\"<h2>이렇게 배정합니다 <small>호수는 바꿀 수 있습니다. 같은 동 · 같은 타입 빈방만 나옵니다</small></h2>\"+(old?\"<p class='mut'>별표가 있는 메일은 이미 예약표에 적은 것으로 보고 체크를 껐습니다. <button id='olds'>처리한 메일 \"+old+\"건도 넣기</button></p>\":\"\")+\"<table><tr><th>넣기</th><th>예약</th><th>날짜</th><th>동 · 타입</th><th>입금가</th><th>호수</th><th></th></tr>\"+tab.map(function(r){var q=res(r),on=!S.off[r.no],o=on?free(r):[];if(on&&o.indexOf(q.room)<0)o.unshift(q.room);return'<tr class=\"'+(on?\"\":\"off\")+'\"><td><label class=\"ck\"><input type=\"checkbox\" data-on=\"'+r.no+'\" aria-label=\"'+E(r.name)+' 넣기\"'+(on?\" checked\":\"\")+\"></label></td><td>\"+who(r.name,r.no)+tr(r)+'</td><td class=\"n\">'+when(r.ci,r.co)+(r.ci.slice(0,7)!==r.co.slice(0,7)&&r.co.slice(8)!==\"01\"?'<br><span class=\"mut\">달이 바뀌어 두 칸</span>':\"\")+\"</td><td>\"+bb(r.bld)+E(ty(r.type))+'</td><td class=\"n num\">'+r.net.toLocaleString(\"en-US\")+'</td><td class=\"n\">'+(on?'<select data-rm=\"'+r.no+'\" aria-label=\"호수\">'+o.map(function(i){return'<option value=\"'+i+'\"'+(i===q.room?\" selected\":\"\")+\">\"+rm(i)+\"호</option>\"}).join(\"\")+\"</select>\":\"\")+'</td><td class=\"n\">'+(!on?\"안 넣음\":q.moves?'<span class=\"mv\">예약 '+q.moves+\"건 옮김</span>\":'<span class=\"mut\">빈방</span>')+\"</td></tr>\"}).join(\"\")+\"</table>\";\n var mv=[];B.forEach(function(b){mvs(b).forEach(function(c){mv.push([b,c])})});if(mv.length)h+=\"<h2>자리를 만들려고 옮기는 예약 \"+mv.length+\"건 <small>같은 타입 안에서만, 묵는 중인 손님은 옮기지 않음</small></h2><table><tr><th>예약</th><th>날짜</th><th>옮김</th></tr>\"+mv.map(function(m){var c=m[1];return\"<tr><td>\"+who(c.name,S.L[m[0]].stays[c.st].resNo)+'</td><td class=\"n\">'+when(c.s,c.e)+'</td><td class=\"n\">'+bb(m[0])+rm(c.from)+'호 → <b class=\"mv\">'+rm(c.to)+\"호</b></td></tr>\"}).join(\"\")+\"</table>\";\n if(hand.length)h+=\"<h2>직접 볼 것 \"+hand.length+\"건 <small>예약표에 넣지 않습니다</small></h2><table><tr><th>예약</th><th>날짜</th><th>동 · 타입</th><th>까닭</th></tr>\"+hand.map(function(r){return\"<tr><td>\"+who(r.name,r.no)+tr(r)+'</td><td class=\"n\">'+(r.ci&&r.co?when(r.ci,r.co):\"\")+\"</td><td>\"+(r.bld?bb(r.bld):\"\")+E(r.room||\"\")+(r.rooms>1?\" × \"+r.rooms:\"\")+'</td><td class=\"no\">'+E(r.why)+\"</td></tr>\"}).join(\"\")+\"</table>\";\n if(D.ask.length)h+=\"<h2>직접 고칠 취소 · 변경 \"+D.ask.length+\"건 <small>예약표는 그대로 둡니다</small></h2><table><tr><th>예약번호</th><th>예약표</th><th>할 일</th></tr>\"+D.ask.map(function(x){return'<tr><td class=\"num\">'+E(x.no||\"번호 못 읽음\")+'</td><td class=\"n\">'+(x.h?bb(x.h.bld)+x.h.room+\"호 · \"+when(x.h.s,x.h.e):\"—\")+\"</td><td>\"+(x.ci&&x.co?\"메일 날짜 \"+when(x.ci,x.co)+\"<br>\":\"\")+\"아고다 \"+x.w+(x.why?' · <span class=\"no\">'+E(x.why)+\"</span>\":\"\")+\" — 보고 직접 고쳐 주세요</td></tr>\"}).join(\"\")+\"</table>\";\n $(\"body\").innerHTML=h;$(\"go\").hidden=!put.length&&!dr.length;$(\"go\").textContent=dr.length?\"예약표에 반영 — \"+(put.length?\"넣기 \"+put.length+\"건 · \":\"\")+\"비우기 \"+dr.length+\"건\":\"예약표에 넣기 \"+put.length+\"건\";$(\"go\").disabled=S.busy;$(\"ft\").textContent=put.length||dr.length?\"표가 맞으면 → 오른쪽 단추 · 다음은 윙스에 적을 호수 목록\":\"\"}\nfunction list(T,n){$(\"re\").hidden=true;$(\"go\").hidden=true;var d=T.done.length,all=n+d,h=\"\";say((S.note||\"\")+(n?\"<b>윙스에 적을 것 \"+n+\"건</b>\":all?\"<b>윙스에 모두 적었습니다.</b>\":\"<b>윙스에 적을 것이 없습니다.</b>\")+(all?\"<p class='mut'>\"+all+\"개 중 \"+d+\"개 적음 · 창을 닫아도 이 목록은 그대로 남습니다</p><div class='bar'><i style='width:\"+Math.round(d/all*100)+\"%'></i></div>\":\"\"),!n&&all?\"ok\":\"\");\n var cp=function(v,t){return'<button class=\"cp\" data-cp=\"'+E(v)+'\">'+t+\"</button>\"},row=function(x,k){var t=k===\"off\"?\"\":x.t,w=t&&x.bld===\"annex\"?'<br><span class=\"mut num\">윙스 번호 '+A.wingsNo(x.bld,t)+\"</span>\":\"\";return'<tr class=\"'+(k===\"done\"?\"dn\":\"\")+'\"><td class=\"n\">'+bb(x.bld)+(k===\"move\"?'<span class=\"mut num\">'+E(x.w)+' →</span> <span class=\"big mv\">'+E(t)+\"</span>\":k===\"off\"||!t?'<span class=\"big\">'+E(x.w||x.r)+'</span> <span class=\"no\">'+(x.can?\"취소된 예약\":\"배정 지우기\")+\"</span>\":'<span class=\"big\">'+E(t)+\"</span>\")+w+(x.swap?'<br><span class=\"no\">서로 자리를 바꾸는 예약 — 하나를 잠깐 배정 해제한 뒤</span>':\"\")+\"</td><td>\"+(t?cp(A.wingsNo(x.bld,t),\"호수 복사\"):\"\")+\"</td><td>\"+who(x.name,x.no)+\"</td><td>\"+(x.no?cp(x.no,\"번호 복사\"):\"\")+'</td><td class=\"n\">'+when(x.s,x.e)+\"</td><td>\"+E(ty(x.type))+'</td><td><label class=\"ck\"><input type=\"checkbox\" data-ck=\"'+E(x.ids.join(\",\"))+'\" data-last=\"'+E(x.last)+'\"'+(k===\"done\"?\" checked\":\"\")+\">\"+(k===\"move\"?\"윙스에서 바꿈\":x.can?\"윙스도 취소 확인\":k===\"off\"?\"윙스에서 지움\":\"윙스에 적음\")+(k===\"done\"&&x.at?' <span class=\"mut\">'+E(x.at)+\"</span>\":\"\")+\"</label></td></tr>\"},H=\"<tr><th>호수</th><th></th><th>예약</th><th></th><th>날짜</th><th>타입</th><th>윙스</th></tr>\";\n if(T.move.length)h+=\"<h2>① 먼저 윙스에서 바꿀 방 <small>자리를 비워야 새 예약이 들어갑니다 · 위에서부터 \"+T.move.length+\"건</small></h2><table>\"+H+T.move.map(function(x){return row(x,x.k)}).join(\"\")+\"</table>\";\n if(T.add.length)h+=\"<h2>\"+(T.move.length?\"② \":\"\")+\"새로 배정한 호수 <small>\"+T.add.length+\"건</small></h2><table>\"+H+T.add.map(function(x){return row(x,\"new\")}).join(\"\")+\"</table>\";\n if(d)h+=\"<details\"+(n?\"\":\" open\")+\"><summary>윙스에 적음 \"+d+\"건</summary><table>\"+T.done.map(function(x){return row(x,\"done\")}).join(\"\")+\"</table></details>\";\n if(S.fail&&S.fail.length)h+=\"<h2>못 넣은 예약 \"+S.fail.length+\"건 <small>사람이 배정해 주세요</small></h2><table>\"+S.fail.map(function(r){return\"<tr><td>\"+who(r.name,r.no)+'</td><td class=\"n\">'+(r.ci&&r.co?when(r.ci,r.co):\"\")+'</td><td class=\"no\">'+E(r.why)+\"</td></tr>\"}).join(\"\")+\"</table>\";\n $(\"body\").innerHTML=h;$(\"ft\").textContent=!n?\"\":T.move.length?\"다음 → ① 윙스에서 방 \"+T.move.length+\"건 바꾸기\":\"다음 → 윙스에 호수 \"+T.add.length+\"건 적기\"}\nasync function go(){var n=0,dn=0,bad=[],fail=S.D.add.filter(function(r){return!S.off[r.no]&&!res(r).ok}).map(function(r){return Object.assign({},r,{why:res(r).why})}).concat(S.D.hand);busy(true);say(\"예약표에 넣는 중입니다. 창을 닫지 마세요…\");\n for(var i=0;i<2;i++){var b=B[i],C=S.P[b].changes;if(!C.length)continue;C.forEach(function(c){if(c.t===\"drop\"){c.cmail=S.D.drop.find(function(x){return x.h.bld===b&&x.h.st===c.st}).mail;return}if(c.t!==\"add\")return;var r=S.D.add.find(function(x){return x.no===c.no});c.mail={nat:r.nat,ms:r.ms,room:r.room}});var q=JSON.parse(await call(\"mailApply\",b,JSON.stringify(C)));if(q.stop)bad.push(A.BLD[b]+\": \"+q.stop);else{n+=q.n;dn+=q.dr}}\n var re=JSON.parse(await call(\"mailLoad\"));take(re);S.fail=fail;busy(false);if(!n&&!dn){S.ready=false;draw();return say(\"<b>바꾸지 않았습니다</b>\"+bad.map(function(t){return\"<p>\"+E(t)+\"</p>\"}).join(\"\"),\"bad\")}S.note=\"<b>\"+(n?\"예약표에 \"+n+\"건을 넣었습니다.\":\"\")+(n&&dn?\" \":\"\")+(dn?\"취소된 \"+dn+\"건을 비웠습니다.\":\"\")+\"</b> \"+(bad.length?'<span class=\"no\">'+bad.map(E).join(\" \")+\"</span> \":\"\")+\"<br>\";plan();S.v=2;draw()}\nasync function undo(){busy(true);say(\"되돌리는 중입니다…\");var t=[],n=0;for(var i=0;i<2;i++){if(S.undo.indexOf(B[i])<0)continue;var q=JSON.parse(await call(\"mailUndo\",B[i]));if(q.stop)t.push(A.BLD[B[i]]+\": \"+q.stop);else n+=q.n}take(JSON.parse(await call(\"mailLoad\")));busy(false);S.fail=[];S.note=(n?\"<b>\"+n+\"건을 되돌렸습니다.</b> \":\"\")+(t.length?'<span class=\"no\">'+t.map(E).join(\" \")+\"</span>\":\"\")+\"<br>\";if(S.ready)plan();draw()}\nasync function check(x){var ids=x.dataset.ck.split(\",\"),on=x.checked;busy(true);var q=JSON.parse(await call(\"mailCheck\",JSON.stringify({ids:ids,last:x.dataset.last,on:on||!x.dataset.last})));busy(false);if(q.rows)S.rows=q.rows;S.note=q.stop?'<span class=\"no\">'+E(q.stop)+\"</span><br>\":\"\";draw()}\nfunction copy(t,b){var old=b.textContent,f=function(){var a=document.createElement(\"textarea\");a.value=t;document.body.appendChild(a);a.select();var k=document.execCommand(\"copy\");a.remove();return k},done=function(k){b.textContent=k?\"✓ 복사함\":\"복사 안 됨\";setTimeout(function(){b.textContent=old},1500)};if(f())return done(true);if(navigator.clipboard)navigator.clipboard.writeText(t).then(function(){done(true)},function(){done(false)});else done(false)}\n$(\"body\").addEventListener(\"click\",function(e){if(e.target.id===\"olds\"&&!S.busy){S.D.add.forEach(function(r){if(r.star)delete S.off[r.no]});lay();return draw()}var b=e.target.closest(\"button[data-cp]\");if(b)copy(b.dataset.cp,b)});\n$(\"body\").addEventListener(\"change\",function(e){var x=e.target;if(S.busy)return;if(x.dataset.on){if(x.checked)delete S.off[x.dataset.on];else S.off[x.dataset.on]=1;lay();draw()}else if(x.dataset.rm){S.room[x.dataset.rm]=x.value;lay();draw()}else if(x.dataset.ck)check(x).catch(err)});\n$(\"t1\").onclick=function(){S.v=1;S.note=\"\";draw();if(!S.ready)load().catch(err)};$(\"t2\").onclick=function(){S.v=2;S.note=\"\";draw()};$(\"re\").onclick=function(){load().catch(err)};$(\"un\").onclick=function(){undo().catch(err)};$(\"go\").onclick=function(){go().catch(err)};load().catch(err);\n</script></body></html>\n";
function PILOT_LIB() {
/* 룸체인지 방 찾기 · 연쇄 이동 계산(대표 결정 595 = 방 찾기 + 옮길 순서까지, 예약표에 쓰지 않음). 설계 docs/테트리스-595-설계.md
   순수 함수 — 화면 · 서버 · 저장을 부르지 않는다. 손님 값은 받지 않는다(호수 · 날짜 구간만).
   S = { today, to(자료 마지막 날), rooms: {id: {b, type, cap}}, stays: {id: [[입실, 퇴실, 1?]]}  ← stayIndex.rooms 그대로(셋째 값 1 = UHC · VIP 같은 표기 칸),
         block: {id: 까닭}(판매 중지 · 운영 제외 · 긴급 하자 …), ready: {id: ready|insp|cleaning|dirty|dueout}(오늘 청소 상태, 없으면 ready),
         inn: {id: 1}(오늘 입실이 끝난 방), fixed: {"id|입실일": 1}(사람이 고정한 예약),
         soft: {id: [[시작, 끝]]}(예약표 분홍 칸 = 특이사항 — 추천 맨 아래 + 꼬리표, 자동으로 옮길 자리로 쓰지 않고 그 칸의 예약도 움직이지 않음, 2026-12-29 대표 "분홍색은 보통 특이사항 있는객실 표기긴해") } */
(function (G) {
  const OPS = G.OPS = G.OPS || {};
  const DC = {}, IC = {}, day = s => DC[s] || (DC[s] = Math.round(Date.parse(s + "T00:00:00Z") / 864e5)), iso = n => IC[n] || (IC[n] = new Date(n * 864e5).toISOString().slice(0, 10));
  const LONG = 14, MAX = 5, MS = 800, WANT = 3, TUNE = 250;            // 장박(이 박수부터 옮기지 않음) · 옮기는 건수 상한 · 계산 시간 상한(ms) · 보일 안의 수 · 더 나은 자리를 고르는 시간(ms) — 바꾸는 곳은 여기 한 줄
  const CLEAN = { insp: 1, cleaning: 2, dirty: 3, dueout: 4 };   // 먼저 청소하면 되는 방의 순서(끝에 가까운 것부터)
  const hit = (a, s, e) => a.s < e && s < a.e;

  const soft = (S, r, s, e) => ((S.soft || {})[r] || []).some(x => day(x[0]) < e && s < day(x[1]));

  function build(S) {
    const t = day(S.today), by = {}, all = [];
    Object.keys(S.rooms).forEach(r => { by[r] = ((S.stays || {})[r] || []).map(x => {
      const o = { r, s: day(x[0]), e: day(x[1]), mark: !!x[2] };
      o.fix = o.mark || o.s < t || (o.s === t && !!(S.inn || {})[r]) || o.e - o.s >= LONG || !!(S.fixed || {})[r + "|" + x[0]] || soft(S, r, o.s, o.e);
      all.push(o); return o; }).filter(o => o.e > t); });
    return { t, by, all };
  }
  const guest = (M, rq) => { const f = day(rq.from); return (M.by[rq.room] || []).find(o => !o.mark && o.s <= f && f < o.e) || null; };
  const okRoom = (S, r) => !(S.block || {})[r];
  // 같은 타입 = 같은 동 + 예약표 객실 타입 글자가 같음(앞뒤 · 이어진 공백만 무시). 손님도 다른 예약도 같은 타입 안에서만(2026-12-29 대표 "일단 룸체인지는 같은 타입 안에서만 이동 가능해야함"). 타입을 모르는 방은 어느 방과도 같지 않다
  const tname = x => String((x && x.type) || "").replace(/\s+/g, " ").trim(), cls = (S, r) => { const t = tname(S.rooms[r]); return t ? S.rooms[r].b + "|" + t : ""; }, same = (S, a, b) => !!cls(S, a) && cls(S, a) === cls(S, b);
  // 직접 적은 호수가 같은 타입인지(결정 600 = 가: 다르면 경고 한 번 뒤 옮길 수 있음). why: ""(같음) · type(다른 타입) · small(더 작은 방) · unknown(타입을 모름)
  function kind(S, a, b) { const x = S.rooms[a], y = S.rooms[b], o = { from: tname(x), to: tname(y), why: "" }; if (!same(S, a, b)) o.why = !o.from || !o.to ? "unknown" : (y.cap || 0) && (y.cap || 0) < (x.cap || 0) ? "small" : "type"; return o; }
  const gap = (L, s, e) => { let a = 9, b = 9; L.forEach(o => { if (o.e <= s) a = Math.min(a, s - o.e); if (o.s >= e) b = Math.min(b, o.s - e); }); return a + b; };   // 앞뒤 빈틈 — 작을수록 딱 맞는 자리

  // 빈틈 손해(2026-12-29 대표 "가장 합리적인 방향으로 테트리스가 되어야하는데"): 이어진 빈 밤을 길이의 제곱으로 세어, 옮긴 뒤 얼마나 줄었나. 긴 빈자리를 잘게 쪼개면 크고 딱 맞는 틈을 메우면 작다
  const sq = (L, t, end) => { let c = t, n = 0; L.slice().sort((a, b) => a.s - b.s).forEach(o => { if (o.s > c) n += (o.s - c) * (o.s - c); c = Math.max(c, o.e); }); return end > c ? n + (end - c) * (end - c) : n; };
  const last = (S, M) => { let e = S.to ? day(S.to) : 0; if (!e) M.all.forEach(o => { e = Math.max(e, o.e); }); return Math.max(e, M.t + 30); };

  // 손님의 남은 박수가 통째로 비는 방. fit = 바로 됨 · clean = 청소만 끝나면 됨(많아야 3곳)
  function find(S, rq) {
    const M = build(S), g = guest(M, rq), s = day(rq.from), out = { fit: [], clean: [], nights: 0, to: "", beyond: false, none: !g, unknown: Object.keys(S.rooms).filter(r => okRoom(S, r) && !cls(S, r)).length, peers: Object.keys(S.rooms).filter(r => r !== rq.room && okRoom(S, r) && same(S, rq.room, r)).length };   // unknown = 타입을 몰라 뺀 방 수 · peers = 같은 타입의 다른 방 수
    if (!g) return out;
    out.to = iso(g.e); out.nights = g.e - s; out.beyond = !!S.to && g.e > day(S.to);
    const now = s === M.t, end = last(S, M);
    Object.keys(S.rooms).forEach(r => { if (r === rq.room || !okRoom(S, r)) return; if (!same(S, rq.room, r) || M.by[r].some(o => hit(o, s, g.e))) return;
      const st = now ? ((S.ready || {})[r] || "ready") : "ready", x = { room: r, gap: gap(M.by[r], s, g.e), loss: sq(M.by[r], M.t, end) - sq(M.by[r].concat({ s, e: g.e }), M.t, end), ready: st, note: soft(S, r, s, g.e) };
      (st === "ready" ? out.fit : out.clean).push(x); });
    const ord = (a, b) => a.note - b.note || a.loss - b.loss || a.gap - b.gap || (a.room < b.room ? -1 : 1);
    out.fit.sort(ord); out.clean = out.clean.sort((a, b) => a.note - b.note || (CLEAN[a.ready] || 9) - (CLEAN[b.ready] || 9) || ord(a, b)).slice(0, 3);
    return out;
  }

  // 자리를 만드는 계획: 아직 입실하지 않은 예약을 가장 적게 옮긴다(건수를 1부터 하나씩 늘려 봄 → 처음 찾은 건수가 가장 적은 건수)
  function plan(S, rq) {
    const F = find(S, rq), t0 = Date.now(), lim = rq.ms || MS, max = rq.max || MAX, out = Object.assign({}, F, { plans: [], done: true, tried: 0, near: [], split: null });
    if (F.none || F.fit.some(x => !x.note)) return out;   // 바로 되는 방이 특이사항 방뿐이면 옮기는 길도 함께 찾는다
    const M = build(S), g = guest(M, rq), s = day(rq.from), by = M.by, ids = Object.keys(S.rooms).filter(r => okRoom(S, r));
    const end = last(S, M), was = {}, base = {}, cand = {}, rooms = r0 => cand[r0] || (cand[r0] = ids.filter(r => r !== r0 && same(S, r0, r)));
    by[g.r] = by[g.r].filter(o => o !== g); if (g.s < s) by[g.r].push({ r: g.r, s: g.s, e: s, fix: true });
    ids.concat(g.r).forEach(r => { base[r] = by[r]; was[r] = sq(by[r], M.t, end); });
    const shut = rq.oldOk ? "" : g.r;                       // 하자로 비운 방에는 다른 예약을 넣지 않는다(이미 있던 뒤 예약은 그대로)
    const me = { r: g.r, s, e: g.e, lead: 1 }; let over = false, tight = false;
    // 이동 건수가 같은 안의 순서: 오늘 오는 손님을 적게 옮김 → 고칠 방이 적음 → 빈틈 손해가 적음 → 달을 걸친 예약이 적음 → 늦게 올 손님
    const score = m => { const T1 = {}; let td = 0, ed = 0, soon = 1e9, loss = 0; m.forEach(o => { T1[o.at] = 1; T1[o.r] = 1; if (!o.lead) { if (o.s === M.t) td++; soon = Math.min(soon, o.s - M.t); } if (iso(o.s).slice(0, 7) !== iso(o.e - 1).slice(0, 7)) ed++; });
      const R = Object.keys(T1); R.forEach(r => { if (r === shut) return; const out1 = m.filter(o => o.r === r && !o.lead).map(o => o.s + "|" + o.e), L = base[r].filter(o => out1.indexOf(o.s + "|" + o.e) < 0).concat(m.filter(o => o.at === r)); loss += was[r] - sq(L, M.t, end); });
      return [m.length, td, R.length, loss, ed, -soon]; };
    const less = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
    const clash = (r, x) => { if (soft(S, r, x.s, x.e)) return null; const c = []; for (const o of by[r]) if (hit(o, x.s, x.e)) { if (o.fix || o.at) return null; c.push(o); } return c; };
    const free = x => { for (const r of rooms(x.r)) if (r !== shut && !by[r].some(o => hit(o, x.s, x.e)) && !soft(S, r, x.s, x.e)) return true; return false; };
    function go(q, rem, moved, sink) {                      // q = 갈 곳을 정해야 할 예약들
      if (!q.length) return sink(moved);
      if ((++out.tried & 255) === 0 && Date.now() - (tight || t0) > (tight ? TUNE : lim)) { if (!tight) over = true; return true; }
      if (!rem) for (const x of q) if (!free(x)) return false;
      const x = q[q.length - 1], rest = q.slice(0, -1), L = [];
      for (const r of rooms(x.r)) { if (r === shut) continue; const c = clash(r, x); if (c && c.length <= rem) L.push([c.length, r, c, c.length ? 0 : sq(by[r], M.t, end) - sq(by[r].concat(x), M.t, end)]); }
      L.sort((a, b) => a[0] - b[0] || a[3] - b[3]);
      for (const [n, r, c] of L) { const keep = by[r]; by[r] = keep.filter(o => c.indexOf(o) < 0); const y = { r: x.r, s: x.s, e: x.e, at: r }; by[r].push(y);
        const stop = go(rest.concat(c), rem - n, moved.concat(y), sink); by[r] = keep; if (stop) return true; }
      return false;
    }
    const now = s === M.t;
    // 같은 타입 안에서만 옮기므로 밤마다 빈방 수는 그대로다 → 손님이 묵을 밤 가운데 빈방이 하나도 없는 밤이 있으면 어떻게 옮겨도 안 된다(바로 거름). full = 그 밤들(화면에 까닭으로 보임)
    const L0 = shut ? rooms(g.r) : rooms(g.r).concat(g.r); out.full = []; for (let d = s; d < g.e; d++) if (L0.every(q => soft(S, q, d, d + 1) || by[q].some(o => hit(o, d, d + 1)))) out.full.push(iso(d));
    // 방마다 옮기는 건수가 가장 적은 안을 찾고(찾기), 같은 건수 안에서 더 나은 자리가 있는지 마저 본다(고르기 — 시간이 다 되면 그때까지의 가장 나은 안)
    const found = [], had = {}, run = (r, k, sink) => { const c = clash(r, me); if (!c || !c.length || c.length > k) return; const keep = by[r]; by[r] = keep.filter(o => c.indexOf(o) < 0); const y = { r: g.r, s, e: g.e, at: r, lead: 1 }; by[r].push(y); go(c, k - c.length, [y], m => m.length === k + 1 && sink(m)); by[r] = keep; };
    for (let k = 1; k <= max && !over && !out.full.length && found.length < WANT; k++) for (const r of rooms(g.r)) {
      if (had[r] || (now && ((S.ready || {})[r] || "ready") !== "ready")) continue;
      run(r, k, m => { found.push({ r, k, m: m.slice(), v: score(m) }); had[r] = 1; return true; }); if (over) break;
    }
    if (found.length) { tight = Date.now(); found.sort((a, b) => less(a.v, b.v) ? -1 : less(b.v, a.v) ? 1 : 0).forEach(f => run(f.r, f.k, m => { const v = score(m); if (less(v, f.v)) { f.v = v; f.m = m.slice(); } return false; })); out.tuned = Date.now() - tight <= TUNE; }
    found.sort((a, b) => less(a.v, b.v) ? -1 : less(b.v, a.v) ? 1 : 0).forEach(f => { const p = pack(S, f.r, f.m, f.k, M.t); p.loss = f.v[3]; p.rooms = f.v[2]; out.plans.push(p); });
    out.done = !over; out.ms = Date.now() - t0;
    out.plans = out.plans.filter(p => verify(S, p).ok).slice(0, WANT);
    if (!out.plans.length) near(S, rq, out, g, s);
    return out;
  }
  function pack(S, to, mv, k, t) {
    const moves = mv.map(m => ({ from: m.r, to: m.at, s: iso(m.s), e: iso(m.e), lead: !!m.lead, month: iso(m.s).slice(0, 7) !== iso(m.e - 1).slice(0, 7), year: iso(m.s).slice(0, 4) !== iso(m.e - 1).slice(0, 4), today: m.s === t }));
    return { to, count: k, moves, steps: order(moves), edge: moves.filter(m => m.month).length, soon: Math.min.apply(null, mv.slice(1).map(m => m.s)) - t };
  }
  // 예약표에서 고칠 순서: 갈 자리가 이미 빈 것부터. 서로 물린 것(맞바꾸기)은 swap 표시 — 두 칸을 함께 고쳐야 한다
  function order(moves) {
    const L = moves.map(m => Object.assign({}, m, { a: day(m.s), b: day(m.e) })), out = []; let rn = 0;
    while (L.length) { let i = L.findIndex(m => !L.some(o => o !== m && o.from === m.to && o.a < m.b && m.a < o.b)); const swap = i < 0; if (swap) { i = 0; rn++; }
      const take = swap ? ring(L) : [L[i]]; take.forEach(m => { L.splice(L.indexOf(m), 1); const o = Object.assign({}, m, { swap }); if (swap) o.ring = rn; delete o.a; delete o.b; out.push(o); }); }
    return out;
  }
  // 함께 고칠 묶음 = 그 예약이 비켜야 하는 상대를 끝까지 따라간 것 가운데 가장 작은 묶음(상대가 둘 이상이어도 빠지지 않게)
  function ring(L) { let best = null; L.forEach(m => { const set = [m]; for (let i = 0; i < set.length; i++) L.forEach(o => { if (set.indexOf(o) < 0 && o.from === set[i].to && o.a < set[i].b && set[i].a < o.b) set.push(o); }); if (!best || set.length < best.length) best = set; }); return best; }

  // 마지막 검사 — 계산과 다른 방법으로: 옮긴 뒤 모든 방 · 모든 밤을 하나씩 세어 두 번 쓰인 밤이 있는지, 예약이 사라지거나 늘지 않았는지, 옮기면 안 되는 예약이 섞였는지
  function verify(S, p) {
    const M = build(S), clash = [], cells = {}, why = [], put = (r, a, b) => { for (let d = a; d < b; d++) { const k = r + "|" + d; if (cells[k]) clash.push([r, iso(d)]); cells[k] = 1; } };
    const mv = p.moves.map(m => ({ from: m.from, to: m.to, a: day(m.s), b: day(m.e), lead: m.lead, u: 0 })); let n0 = 0, n1 = 0;
    Object.keys(S.rooms).forEach(r => ((S.stays || {})[r] || []).forEach(x => { const a = day(x[0]), b = day(x[1]); if (b <= M.t) return; const m = mv.find(q => !q.u && q.from === r && q.b === b && (q.lead ? q.a >= a && q.a < b : q.a === a));
      n0 += b - a; if (!m) { put(r, a, b); return; } m.u = 1; const o = M.by[r].find(q => q.s === a && q.e === b); if (!m.lead && o && o.fix) why.push("옮길 수 없는 예약"); if (m.a > a) put(r, a, m.a); put(m.to, m.a, b); }));
    n1 = Object.keys(cells).length + clash.length;
    mv.forEach(m => { if (!m.u) why.push("예약표에 없는 예약"); if (!S.rooms[m.to] || !okRoom(S, m.to)) why.push("쓸 수 없는 방"); else if (!same(S, m.from, m.to)) why.push("타입이 맞지 않는 방"); if (S.rooms[m.to] && soft(S, m.to, m.a, m.b)) why.push("특이사항 칸"); }); if (n0 !== n1) why.push("밤 수가 다름");
    return { ok: !clash.length && !why.length, clash, why, nights: n1 };
  }
  // 답이 없을 때: 며칠까지 되는 방 · 중간에 한 번 옮기는 길
  function near(S, rq, out, g, s) {
    const M = build(S), now = s === M.t, L = Object.keys(S.rooms).filter(r => r !== rq.room && okRoom(S, r) && same(S, rq.room, r) && !soft(S, r, s, g.e) && !(now && ((S.ready || {})[r] || "ready") !== "ready"));
    out.near = L.map(r => { let e = g.e; M.by[r].forEach(o => { if (hit(o, s, g.e)) e = Math.min(e, Math.max(o.s, s)); }); return { room: r, nights: e - s, until: iso(e), short: g.e - e }; }).filter(x => x.nights > 0).sort((a, b) => b.nights - a.nights).slice(0, 3);
    const all = Object.keys(S.rooms).filter(r => r !== rq.room && okRoom(S, r) && same(S, rq.room, r) && !soft(S, r, s, g.e));
    for (const a of out.near) { const m = day(a.until), b = all.filter(r => r !== a.room && !M.by[r].some(o => hit(o, m, g.e)))[0]; if (b) { out.split = { a: a.room, b, on: a.until }; break; } }
  }
  // 순서대로 한 건씩 고쳐도 중간에 겹치지 않는가(맞바꾸기 swap은 이어진 묶음을 한 번에). 되돌리면 처음과 같은가
  function replay(S, p) {
    const t = day(S.today), at = {}, bad = [], key = () => Object.keys(at).sort().join(); Object.keys(S.rooms).forEach(r => ((S.stays || {})[r] || []).forEach(x => { for (let d = Math.max(t, day(x[0])); d < day(x[1]); d++) at[r + "|" + d] = 1; }));
    const first = key(), put = (L, f, g) => { L.forEach(m => { for (let d = day(m.s); d < day(m.e); d++) { if (!at[m[f] + "|" + d]) bad.push("빈 칸을 옮김"); delete at[m[f] + "|" + d]; } }); L.forEach(m => { for (let d = day(m.s); d < day(m.e); d++) { if (at[m[g] + "|" + d]) bad.push(m[g] + " " + iso(d)); at[m[g] + "|" + d] = 1; } }); };
    const G0 = []; p.steps.forEach((m, i) => { if (m.swap && i && p.steps[i - 1].swap && p.steps[i - 1].ring === m.ring) G0[G0.length - 1].push(m); else G0.push([m]); });
    G0.forEach(L => put(L, "from", "to")); G0.slice().reverse().forEach(L => put(L, "to", "from")); if (key() !== first) bad.push("되돌린 뒤 다름");
    return { ok: !bad.length, bad };
  }
  // 진행 체크: 직원이 예약표를 고친 뒤 연동된 날짜에서 그 이동이 보이는가. 옮긴 자리에 들어온 다른 예약을 옛 예약으로 잘못 보지 않게, 시작할 때의 날짜와 다 고친 뒤의 날짜를 견줘 무엇을 볼지 미리 정한다
  //   see: t = 새 방에 나타나야 함 · f = 옛 방에서 없어져야 함 · "" = 날짜가 같은 예약끼리 바꿔서 날짜로는 알 수 없음(직원이 직접 누름). a0 = 손님의 원래 입실일
  const nTo = (L, m) => (L || []).filter(x => !x[2] && x[1] === m.e && (m.lead ? x[0] <= m.s && x[0] >= m.a0 : x[0] === m.s)).length, nFrom = (L, m) => (L || []).filter(x => !x[2] && x[1] === m.e && x[0] === m.a0).length;
  function mark(stays, steps) {
    const A = {}, get = r => A[r] || (A[r] = ((stays || {})[r] || []).slice()), L = steps.map(m => { const g = m.lead && ((stays || {})[m.from] || []).find(x => !x[2] && x[0] <= m.s && x[1] === m.e); return Object.assign({}, m, { a0: g ? g[0] : m.s }); });
    L.forEach(m => { const a = get(m.from), i = a.findIndex(x => !x[2] && x[0] === m.a0 && x[1] === m.e); if (i >= 0) a.splice(i, 1); if (m.a0 < m.s) a.push([m.a0, m.s]); }); L.forEach(m => get(m.to).push([m.s, m.e]));
    return L.map(m => { const t0 = nTo((stays || {})[m.to], m), t1 = nTo(A[m.to], m), f0 = nFrom((stays || {})[m.from], m), f1 = nFrom(A[m.from], m); return Object.assign(m, { see: (t1 > t0 ? "t" : "") + (f1 < f0 ? "f" : ""), nt: t1, nf: f1 }); });
  }
  const moved = (m, to, from) => !!m.see && (m.see.indexOf("t") < 0 || nTo(to, m) >= m.nt) && (m.see.indexOf("f") < 0 || nFrom(from, m) <= m.nf);

  OPS.Tetris = { find, kind, plan, verify, replay, mark, moved, day, iso, LONG, MAX };
  if (typeof module !== "undefined" && module.exports) module.exports = OPS.Tetris;
})(typeof window !== "undefined" ? window : globalThis);

;
/* 서초 예약표·청소표 해석 모듈 (UHC NIGHT AUDIT SEOCHO 관리자용 V0.61의 CT 모듈을 그대로 복사).
   원본: artifact 90f25fc5-966f-44ee-b5a5-9aa04ba54229, 버전 1795402629-1978. 원본은 수정하지 않는다.
   여기서는 객실 기준 정보와 그날의 퇴실·입실·연박·청소 유형만 꺼내 쓴다. 이름·연락처·예약번호는 저장하지 않는다(0028: guestOf로 꺼낸 값은 서버 함수로만 보낸다). */
(function (G) {
const OPS = G.OPS = G.OPS || {};
OPS.SeochoCT = function() {
const EPOCH = Date.UTC(1899, 11, 30);
const isoOfSerial = n => new Date(EPOCH + Math.round(n) * 864e5).toISOString().slice(0, 10);
const s = v => (v === null || v === undefined ? "" : String(v)).trim();
const addDays = (iso, n) => {
const d = new Date(iso + "T00:00:00Z");
d.setUTCDate(d.getUTCDate() + n);
return d.toISOString().slice(0, 10);
};
const diff = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const CH_RE = /(아고다|고다|트립|씨트립|익스|부킹|야놀자|여기어때|스테이션|디다|다트래블|웹베즈|현장결제|에어비앤비|비엔비|네이버|트래블로카|올마이투어|직접결제|B2B)/;
const chOf = cm => {
const m = s(cm).match(CH_RE);
if (!m) return "";
const k = m[1];
return /고다/.test(k) ? "아고다" : /트립/.test(k) ? "트립" : /다트래블|디다/.test(k) ? "디다" : /비엔비|에어비앤비/.test(k) ? "에어비앤비" : k;
};
const OCC_TXT = /^(VIP|UHC|마케팅|본사|CELL|하자발생|무료숙박권|Miss)(?![A-Za-z0-9가-힣])/i;
const txtKey = t => (String(t || "").match(OCC_TXT) || [ "" ])[0].toUpperCase();
const BLDG = {
main: "본관",
annex: "신관"
};
const fnv = t => {
let h = 2166136261;
for (let i = 0; i < t.length; i++) {
h ^= t.charCodeAt(i);
h = Math.imul(h, 16777619) >>> 0;
}
return h.toString(36);
};
const kdate = t => {
const m = String(t || "").match(/(20\d{2})\s*[년.\/-]\s*(\d{1,2})\s*[월.\/-]\s*(\d{1,2})/);
return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
};
const NAME_LB = /^(투숙객\s*이름|예약자\s*명|예약자\s*이름|예약자|투숙자\s*명|투숙자\s*이름|고객\s*명|고객\s*이름|이용자\s*성함|성함|이름|guest\s*name\(?s?\)?|guest\s*names|lead\s*guest|guest)$/i;
const NM_STOP = /^(예약번호|예약자명|예약자|예약정보|예약상태|예약내역|예약일|체크인|체크아웃|투숙객|투숙기간|고객|고객명|이름|성함|국적|요청사항|결제|입금|현장|숙박|예약확정|미확인|인쇄|도보|차량|확정|예약|객실|연박|연장|성인|아동|대한민국|미국|일본|중국|대만|확정된예약|연락처정보|없음|정보|요청|문의|조식|주차|none|na|ok|confirmed|booking|number|status|hotel|name|names|guest|guests|room|adult|adults|children|child|type|date|dates|double|twin|suite|studio|deluxe|standard|family|main|building|new|wings|only|free|wifi|expedia|agoda|trip|collect|bed|city|seoul|korea|address|hotel)$/i;
const MSG_LB = /^(왓츠앱|와츠앱|whats\s*app|카톡|카카오톡|카카오|위챗|wechat|라인|line)\s*[:：]?\s*(\S.{2,40})$/i;
function nameKey(v) {
v = String(v || "").trim();
if (!v || /\*|\d|@/.test(v)) return "";
v = v.split(/[,;]|\s+and\s+|&/i)[0].trim();
if (/[가-힣]/.test(v)) {
const n = v.replace(/[^가-힣]/g, "");
return n.length >= 2 && n.length <= 5 && !NM_STOP.test(n) ? n : "";
}
const t = v.toLowerCase().split(/[^a-z]+/).filter(x => x && !/^(mr|mrs|ms|miss|dr|mstr)$/.test(x));
if (t.length < 2 || t.length > 4 || t.some(x => NM_STOP.test(x)) || t.join("").length < 4) return "";
return t.sort().join(" ");
}
// [web] 2026-12-08 0028: 칸 메모에서 예약자명 · 예약번호 · 휴대폰 번호(원래 값)를 꺼낸다. 프론트 · 관리 · OWNER가 예약표를 올릴 때만 부르고,
//   결과는 서버 함수(guest_put_many)로만 보낸다. 객실 상태 · 기간 · 로그 · 이 기기 저장에는 넣지 않는다(지문 idKeys는 그대로)
// [web] 2026-12-09 카드번호 꼴은 예약번호 · 연락처 후보에서 뺀다(대표 질문 "카드번호 안 가져오지?"): 13~19자리 숫자 묶음(공백 · 하이픈 사이)이
//   Luhn 검사에 맞거나 4자리로 시작해 3묶음 이상이면 지운 뒤 읽는다. 휴대폰(3-4-4, 11자리)은 그대로
const CARD_RUN = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;
const luhnOk = d => { let t = 0; for (let i = d.length - 1, k = 0; i >= 0; i--, k++) { let n = +d[i]; if (k % 2) { n *= 2; if (n > 9) n -= 9; } t += n; } return t % 10 === 0; };
// 카드로 보는 것(플랫폼 모양에 안 맞을 때): 4자리로 시작한 3묶음 이상(카드 적는 꼴) · 또는 Luhn에 맞고 첫 자리가 카드사 번호대(3 · 4 · 5 · 6 · 9, 2221~2720)
const cardLike = v => { const d = String(v).replace(/\D/g, ""), g = String(v).trim().split(/[ -]+/); return d.length >= 13 && d.length <= 19 && ((g.length >= 3 && g[0].length === 4) || (luhnOk(d) && (/^[34569]/.test(d) || (+d.slice(0, 4) >= 2221 && +d.slice(0, 4) <= 2720)))); };
// [web] 2026-12-09 플랫폼별 예약번호 모양(한 곳 — 대표 지적 "플랫폼별 예약번호 구조가 있어"). 식은 정산 엔진 js/settle/recon.js(resNoOrderKey)와 같은 글자(시험이 대조).
//   날짜로 시작하는 모양(야놀자 · 여기어때 · 트립토파즈)은 그 날짜가 올해 ±(3년 전 ~ 1년 뒤) · 맞는 월일일 때만 — 카드번호(3~6으로 시작 = 30~69년)는 여기에 들 수 없다.
//   맞으면 예약번호로 확정(카드 거르기 예외). 코드에 모양이 없는 플랫폼은 카드 거르기 그대로.
//   (2026-12-09 정산 대조 세션 회신, Ops 전달 — 값 없이 모양만) 네이버 · 트래블로카 · 야놀자 주문번호 = 20YYMMDD로 시작하는 14~16자리, 트립닷컴(추정) · 웹베즈 = "1"로 시작하는 16자리,
//   디다트래블 DEB+15자리 · 에어비앤비 HM+영숫자 8 · 여기어때 영숫자 17 · 웹베즈 영문 6-숫자 9~10 · 아고다 9~10 · 부킹닷컴 · 네이버 10 · 스테이션 4~5(12자리 이하는 원래 카드 꼴이 아님). 익스피디아는 모양을 모름(카드 거르기 그대로)
const RESNO_SHAPES = [ [ "야놀자", /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\d{6}$/, 1 ], [ "여기어때", /^(\d\d)(\d\d)(\d\d)(\d\d)\d{2}/, 1 ], [ "트립토파즈", /^\d(\d\d)(\d\d)(\d\d)[A-Z]\d{4,}$/, 1 ], [ "FLAT 자체예약", /^\d{3,6}$/, 0 ],
  [ "네이버 · 트래블로카 · 야놀자(주문번호)", /^20(\d\d)(\d\d)(\d\d)\d{6,8}$/, 1 ], [ "트립닷컴 · 웹베즈", /^1\d{15}$/, 0 ], [ "디다트래블", /^DEB\d{12,}$/, 0 ], [ "에어비앤비", /^HM[0-9A-Z]{8}$/, 0 ],
  [ "아고다 · 부킹닷컴 · 네이버 · 디다트래블", /^\d{8,10}$/, 0 ], [ "여기어때", /^(?=.*[A-Z])[0-9A-Z]{17}$/, 0 ], [ "웹베즈", /^[A-Z]{6}\d{9,10}$/, 0 ] ];
// 2026-12-22 대표 결정 432 = 가: 익스피디아 · 부킹닷컴 · 트립닷컴 예약번호 꼴 — 「플랫폼 - 직원」 줄에 그 플랫폼이 적힌 메모에서만 쓴다(플랫폼을 모르면 카드 거르기 그대로).
//   운영 OPS 손님 목록에 이미 잡힌 번호 모양(값 없이 길이만, 12/22): 익스 10자리 66 · 5자리 3 · 영숫자 17자리 1, 부킹 10 · 9 · 5자리, 트립 10 · 16자리.
//   익스피디아 일정 번호(Itinerary)는 13자리까지 쓰여 8~14자리로 넓힌다. 트립닷컴 주문번호는 10~19자리. 카드 거르기(noCard)가 먼저 돈 뒤라 카드번호는 여기까지 오지 않고, 그래도 카드 꼴이면 받지 않는다.
const OTA_RESNO = [ [ /익스|expedia/i, /^\d{8,14}$/ ], [ /부킹|booking/i, /^\d{8,11}$/ ], [ /트립|씨트립|trip\.?com|ctrip/i, /^\d{10,19}$/ ],
  // (2026-12-22 대표 "전부 읽게 해줘", Ops 11기 전달 — 432 범위 넓힘) 야놀자 · 에어비앤비 · 스테이션 등 모든 플랫폼. 길이는 진단(diagResNo) 못 찾은 칸 숫자 길이 기준
  [ /야놀자|yanolja/i, /^\d{10,16}$/ ], [ /에어비앤비|비엔비|airbnb/i, /^HM[0-9A-Z]{8,10}$/ ], [ /스테이션/, /^\d{5,10}$/ ], [ /아고다|고다|agoda/i, /^\d{8,11}$/ ],
  [ /여기어때/, /^[0-9A-Z]{10,20}$/ ], [ /디다|다트래블/, /^(DEB)?\d{10,20}$/ ], [ /웹베즈/, /^[0-9A-Z]{8,20}$/ ], [ /트래블로카/, /^\d{8,16}$/ ], [ /네이버/, /^\d{8,16}$/ ] ];
let OTA_ON = 1;
const otaOn = v => { OTA_ON = v ? 1 : 0; };   // 진단(diagResNo)이 고치기 전 · 뒤를 세려고만 끈다
// 그 플랫폼 꼴인가(head = 플랫폼 낱말이 든 글). 전화(0 · 82 시작) · 날짜(20YYMMDD · 19YYMMDD) · 카드 꼴은 아님
const otaResNo = (head, v) => { if (!OTA_ON || !head) return ""; const d = String(v || "").replace(/[\s-]/g, "").toUpperCase(); if (!d || /^0|^82\d{8,}$/.test(d) || /^(19|20)\d\d[01]\d[0-3]\d/.test(d)) return "";
  for (const [ch, re] of OTA_RESNO) if (ch.test(head) && re.test(d) && !cardLike(d)) return d; return ""; };
// 432 넓힘: 이름표 줄 — "Booking number: …" · "Order ID …" · "주문번호 …" · "예약 번호 #…" 등(어느 플랫폼이든). 값 = 숫자가 든 5~30자
const RES_LBL = /^(?:[^\d]{0,20}?)(예약\s*번호|예약\s*no\.?|주문\s*번호|확인\s*번호|booking\s*(?:number|no\.?|id|code|reference|ref\.?)|reservation\s*(?:number|no\.?|id|code)|confirmation\s*(?:number|no\.?|code|#)|order\s*(?:number|no\.?|id|#)|itinerary\s*(?:number|no\.?|#)?|res\.?\s*(?:no\.?|#))\s*[:：#.]?\s*#?\s*([A-Za-z0-9][A-Za-z0-9-]{4,29})\s*$/i;
const lblResNo = l => { if (!OTA_ON) return ""; const m = RES_LBL.exec(String(l || "")); if (!m) return ""; const v = m[2].replace(/-+$/, ""), d = v.replace(/-/g, "");
  if (!/\d/.test(v) || /^0\d{8,}$/.test(d) || (/^\d+$/.test(d) && /^(19|20)\d\d[01]\d[0-3]\d$/.test(d)) || cardLike(d)) return ""; return v; };
// (독립 검수 12/22, Ops 11기 전달) 해외 전화가 예약번호(1년 보관)로 저장되면 연락처 3개월 규칙을 벗어남 → 예약번호 판정보다 먼저 거른다
//   PH_CC = 국가번호 + 휴대폰 꼴(1 북미 · 86 중국 · 81 일본 · 66 태국 · 84 베트남 · 82 한국 · 852/853 · 886 · 65 · 60 · 62 · 63 · 61 · 44 · 7). 이름표 없는 숫자에만 쓴다
const PH_CC = /^(?:1[2-9]\d{9}|861[3-9]\d{9}|81[789]0\d{8}|66[689]\d{8}|84[35789]\d{8}|821\d{8,9}|85[23][5-9]\d{7}|8869\d{8}|65[89]\d{7}|601\d{8,9}|628\d{8,11}|639\d{9}|614\d{8}|447\d{9}|79\d{9})$/;
const RES_W = /(예약|주문|확인\s*번호|booking|reservation|confirmation|order|itinerary)/i, AMT_W = /(금액|요금|결제|객실료|숙박비|판매가|입금|total|amount|price|rate|krw|usd|원\b|₩|\$)/i;
// 메모 안에서 연락처로 읽히는 숫자(+ · 00 시작, 전화 낱말 줄, 전화 낱말 바로 다음 줄) — 예약번호 후보가 이것과 같으면(끝 9자리) 받지 않는다
const memoPhones = L => { const out = [], put = d => { if (d.length >= 8 && out.indexOf(d) < 0) out.push(d); };
  L.forEach((l, i) => { if (!l) return; let m; const re = /(\+|(?<!\d)00(?=[1-9]))?[\s(]*\d[\d\s().-]{6,22}\d/g;
    let pj = i - 1; while (pj >= 0 && !L[pj]) pj--; const prevLb = pj >= 0 && PH_LB.test(L[pj]) && !RES_W.test(L[pj]) && !/\d/.test(L[pj]);   // 이전 줄 = 번호 없는 전화 이름표만
    const lb = (PH_LB.test(l.replace(/\d[\d\s().-]+/g, " ")) && !RES_W.test(l)) || (prevLb && /^[+\d\s().-]+$/.test(l));
    while ((m = re.exec(l))) { let d = m[0].replace(/\D/g, ""); if (m[1] === "00") d = d.slice(2); if (m[1] || lb) put(d); } });
  return out; };
const samePh = (d, ph) => !!d && ph.some(p => p === d || (d.length >= 9 && p.length >= 9 && p.slice(-9) === d.slice(-9)));
function resNoKnown(v, nowMs) {
const s = String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
if (!s || s.length > 30) return "";
const yNow = new Date(nowMs || Date.now()).getUTCFullYear() % 100;
for (const [ch, re, dated] of RESNO_SHAPES) {
const m = re.exec(s);
if (!m) continue;
if (!dated) return ch;
const yy = +m[1], mm = +m[2], dd = +m[3];
if (yy >= yNow - 3 && yy <= yNow + 1 && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) return ch;
}
return "";
}
// 2026-12-16(diagMemos: 메모에 "#4 #4 #4 #4" 꼴 줄): 4자리씩 띄어 쓴 13~19자리는 예약번호 모양과 겹쳐도 카드로 본다(플랫폼 예약번호는 이렇게 쓰지 않음 —
//   여기어때 모양은 끝 고정이 없어 23~27로 시작하는 카드번호를 예약번호로 볼 수 있었음)
const cardGrouped = v => { const g = String(v).trim().split(/[ -]+/), d = String(v).replace(/\D/g, ""); return g.length >= 3 && g[0].length === 4 && d.length >= 13 && d.length <= 19; };
const noCard = t => String(t).replace(CARD_RUN, m => cardLike(m) && (cardGrouped(m) || !resNoKnown(m)) ? " " : m);
// 2026-12-29 대표 결정 591 = 가: 이름을 못 읽던 메모 모양을 넓힌다. 틀린 이름이 빈칸보다 나쁘므로 애매하면 잡지 않는다. 예전에 찾던 이름은 그대로(끝의 「님」만 뗌)
//   NB_* = 이름이 아닌 말. 성씨 표는 띄어 쓴 이름("홍 길동") · 번호와 붙은 이름에만 쓴다
const NB_KO = /(추가|요청|포함|결제|입실|퇴실|체크|조식|수건|침대|객실|고층|저층|금연|흡연|환불|취소|레이트|얼리|여권|보증금|요금|할인|발송|완료|필요|가능|불가)|^(확인|예정|문자|안내|대표|직원|담당|매니저|부장|과장|팀장|사장|실장|주임|대리|프론트|본인|남편|아내|배우자|일행|동행|지인|가족|친구|손님|고객|투숙객|게스트|외국인|내국인|남자|여자|남성|여성|아기|유아|단체|한국|한국인|중국인|일본인|홍콩|마카오|태국|베트남|싱가포르|싱가폴|말레이시아|필리핀|인도|몽골|호주|캐나다|영국|독일|프랑스|러시아|스페인|이탈리아|본관|신관|전화|연락|연락처|휴대폰|핸드폰|카톡|라인|위챗|왓츠앱|이메일|메일|도착|늦은|당일|오전|오후|야간|새벽|내일|오늘|어제|청소|비번|비고|메모|특이사항|참고|주의|수기|구두|현금|카드|방문|번호|선불|후불|미정|공실|스위트|디럭스|스탠다드|트윈|더블|퀸|킹|싱글|온돌|패밀리)$/;
const NB_EN = /^(check|checkin|checkout|floor|please|request|requests|smoking|nonsmoking|arrival|arrive|departure|airport|pickup|baby|crib|cot|extra|towel|towels|pillow|pillows|breakfast|included|include|excluded|paid|payment|prepaid|credit|refund|refundable|view|quiet|near|connecting|adjoining|adjacent|together|honeymoon|birthday|anniversary|thank|thanks|night|nights|people|person|persons|pax|states|kingdom|zealand|taiwan|japan|thailand|vietnam|singapore|malaysia|indonesia|philippines|australia|canada|france|germany|russia|usa|customer|booker|confirmation|reservation|genius|parking|luggage|storage|upgrade|information|details|detail|total|contact|property|country|region|superior|premier|executive|residence|apartment|penthouse|loft|terrace|com|airbnb|bnb|kakaotalk|kakao|whatsapp|wechat|instagram|email|phone|mobile|language|chinese|japanese|korean|preferred|special|with|without|the|and|for|not|provided|cancelled|canceled|cancellation|policy|free|female|same|today|tomorrow|pending|virtual|card|visa|mastercard|amex|manager|staff|front|desk|hotel|flat|station|superhost|manual|walkin|hello|dear|sorry|review|message|instant)$/i;
const NB_PH = /hong\s*kong|south\s*africa|saudi\s*arabia|sri\s*lanka|^the\s/i;
const KO_SUR = /^(김|이|박|최|정|강|조|윤|장|임|한|오|서|신|권|황|안|송|류|유|전|홍|고|문|양|손|배|백|허|남|심|노|하|곽|성|차|주|우|구|민|진|나|지|엄|채|원|천|방|공|현|함|변|염|여|추|도|소|석|선|설|마|길|연|위|표|명|기|반|왕|금|옥|육|인|맹|제|모|탁|국|어|은|편|용|남궁|황보|제갈|사공|선우|서문|독고)$/;
const KO_SUR_W = /^(한|이|전|안|방|고|주|현|명|인|원|성|금|기|위|모|반|선|도|소|공|제|국|용|차|우|나|지|구|오|하)$/;   // 성씨이면서 흔한 낱말("이 고객" · "한 달간") — 머리줄 · 번호 바로 다음 줄일 때만
const KO_G2 = /^(고객|객실|손님|예약|번호|사람|정도|이상|이하|달간|주간|박만|박은|방은|방에|방만|분만|분이|분은|명만|침구|식사|기간|상태|사용|이용|대기|배정|이동|부탁|전달|드림|나옴|나감|있음|없음|안됨|안함|됩니|합니)$/;
const CJ_NO = /[房楼层層樓床餐巾早晚需请請要不有无無入退住店费費元已未加换換送接停车車客人名国國籍号號码碼电電话話日台港急层]/;   // 「早餐」 · 「高楼层」 · 「中国」 같은 요청 · 나라 말
const CJ_SUR = /^[王李张張刘劉陈陳杨楊黄黃赵趙吴吳周徐孙孫马馬朱胡郭何林罗羅郑鄭梁谢謝宋唐许許韩韓冯馮邓鄧曹彭曾肖田董袁潘蔡蒋蔣余于杜叶葉程苏蘇魏吕呂丁任沈姚卢盧姜崔钟鐘谭譚陆陸汪范石廖贾賈夏韦韋方邹鄒孟熊秦邱江尹薛段雷侯龙龍史陶黎贺賀顾顧毛郝龚龔邵万萬钱錢严嚴戴莫孔汤湯]/;
const NAME_LB2 = /^(성명|영문\s*(?:이름|성함|성명|명)|한글\s*(?:이름|성함|성명)|예약자\s*성[함명]|고객\s*성[함명]|투숙[객자]\s*성[함명]|투숙객\s*명|투숙객|투숙자|대표\s*투숙객(?:\s*이름)?|게스트(?:\s*이름|\s*명)?|방문자(?:\s*이름|\s*명)?|여행자(?:\s*이름|\s*명)?|투숙자\s*이름|고객\s*이름|name|full\s*name|booked\s*by|booker(?:'s)?(?:\s*name)?|customer(?:'s)?\s*name|main\s*guest|primary\s*guest|lead\s*guest|guest(?:'s)?|guest'?s?\s*names?|travell?er(?:'s)?(?:\s*name)?|姓名|客人姓名|入住人(?:姓名)?|氏名|お名前|宿泊者名)$/i;
const PLAT_W = "아고다|agoda|부킹닷컴|부킹|booking\\.?com|booking|익스피디아|익스|expedia|트립닷컴|씨트립|트립|trip\\.?com|ctrip|야놀자|yanolja|에어비앤비|에어비엔비|비엔비|airbnb|스테이션|여기어때|디다트래블|다트래블|디다|웹베즈|트래블로카|traveloka|네이버|올마이투어";
const HD_STAFF = new RegExp("^(?:" + PLAT_W + ")(?:닷컴|\\.com)?\\s*[-–—]\\s*[가-힣A-Za-z]{1,12}(?:\\s*(?:님|매니저))?$", "i"), HD_ONLY = new RegExp("^(?:" + PLAT_W + ")(?:닷컴|\\.com)?(?:\\s*[\\/·:]?\\s*[가-힣]{2,4})?$", "i"), HD_ANY = new RegExp("(?:" + PLAT_W + ")", "i");
const latKey = v => nameKey(String(v).replace(/[^\x00-\x7f]/g, ch => { const x = ch.normalize("NFD")[0]; return /[a-z]/i.test(x) ? x : /\p{L}/u.test(ch) ? "x" : ""; }));   // 악센트 · đ · ø 글자도 한 글자로 셈
const enBad = v => NB_PH.test(v) || v.split(/[^\p{L}]+/u).some(x => NB_EN.test(x));
// 2026-12-29 대표 지적("성함 오류"): 메모에 적힌 우리 호텔 이름은 손님 이름이 아니다(앞 글자 빠짐 · 띄어쓰기 · 대소문자 · 한글 표기 포함). 한글 「서초」만으로는 막지 않음(서초○ = 사람 이름일 수 있음)
const houseName = v => { v = String(v || ""); return /seocho|플랫|플렛|더\s*서초/i.test(v) || /^[\s"'(\[]*(?:u\W{0,2})?h\W{0,2}flat(?![a-z])/i.test(v); };
// 2026-12-29(diagNames): 부킹 회원 등급 「Genius」(Genius Level 1~3)가 이름 줄 끝이나 앞에 붙은 꼴 → 등급만 떼고 이름을 읽는다. 등급뿐이거나 할인 · 요금 글이면 이름 아님
const GEN_W = "genius(?:\\s*(?:level|lvl?\\.?)?\\s*[1-3])?", GEN_END = new RegExp("[\\s,·|/(\\[–—-]+" + GEN_W + "\\s*[)\\]]?$", "i"), GEN_TOP = new RegExp("^[(\\[]?" + GEN_W + "\\s*[)\\]]?[\\s,·|/–—-]+(?=\\p{L})", "iu"), GEN_ONLY = new RegExp("^[(\\[]?" + GEN_W + "[)\\]]?$", "i");
const genOff = v => { v = String(v || "").trim(); if (GEN_ONLY.test(v)) return ""; const n = v.replace(GEN_END, "").replace(GEN_TOP, "").trim(); return n !== v && /(?<![a-z])(discounts?|rates?|members?|membership|programs?|programme|benefits?|deals?|offers?|rewards?|level|loyalty|price|travell?ers?|booking)(?![a-z])/i.test(n) ? "" : n; };
// 이름표 First/Last name(앞에 Customer · Guest · Traveler 등이 붙은 것 포함). 붙은 것은 한 줄에 둘이 있어도 나눠 읽는다
const FL_PRE = "(?:(?:lead|main|primary)\\s+)?(?:customer|guest|travell?er|passenger)(?:['’]?s)?\\s*", FL_CUT = new RegExp("(?=(?<![a-z])(?<!(?:lead|main|primary)\\s+)" + FL_PRE + "(?:first|given|last|family|sur)\\s*name)", "i");
const FL_LB = new RegExp("^[\\s\\-•·*▶]*(" + FL_PRE + ")?(?:(first|given)|last|family|sur)\\s*name(?![a-z])\\s*(?:\\([^)]{0,30}\\))?[\\s:：=|–—-]*(.*)$", "i");
const flVal = v => { v = genOff(String(v || "").replace(/\s+/g, " ")); return v && v.length <= 40 && /^[\p{L}\p{M}'’ .-]+$/u.test(v) && !/(?<![a-z])name(?![a-z])/i.test(v) && !houseName(v) && !HD_ANY.test(v) && !NM_STOP.test(v.replace(/\s/g, "")) && !v.split(/[^\p{L}]+/u).some(x => NM_STOP.test(x) || NB_EN.test(x)) ? v : ""; };
// First/Last 이름표가 짝으로 있으면 다른 후보보다 먼저. 꼴: 두 줄 · 콜론 · 빈칸 · 탭 · 이름표 두 개 뒤에 값 두 개
function nameFL(L) {
let f = "", l = "", sf = 0, sl = 0, pre = 0, q = [];
const put = (first, v) => { v = flVal(v); if (first) f = f || v; else l = l || v; };
for (const t of L.flatMap(x => x.split(FL_CUT)).flatMap(x => x.split("\t")).map(x => x.trim()).filter(Boolean)) {
const m = FL_LB.exec(t);
if (!m) { if (q.length) put(q.shift(), t); continue; }
if (m[1]) pre = 1; if (m[2]) sf = 1; else sl = 1;
if (m[3]) { q = []; put(!!m[2], m[3]); } else q.push(!!m[2]);
}
return (f && l) || ((f || l) && pre && sf && sl) ? (f + " " + l).trim() : "";
}
// 한 줄이 사람 이름인가 → 이름 또는 "". o.lb = 이름표가 붙은 값, o.first = 머리줄 · 번호 바로 다음 줄, o.strict = 담당 없는 머리줄(더 좁게), o.air = 에어비앤비(이름 한 낱말만 보여 주는 곳)
function personOf(v, o) {
v = String(v || "").trim();
if (houseName(v)) return "";
const g0 = genOff(v), gen = g0 !== v;
v = g0.replace(/\s*[(（[]?\s*(?:외\s*)?\d{1,2}\s*(?:인|명|pax|people|persons?|guests?|adults?)\s*[)）\]]?$/i, "").trim();   // "… 2명" · "… 외 1명" · "… (2 guests)"
let tel = 0;
const t = v.replace(/[\s\/,|]*(?:\(?\+?\d[\d\s().-]{7,}\d)$/, ""); if (t !== v) { if (PH_LB.test(t)) return ""; v = t.trim(); tel = 1; }   // "이름 010-0000-0000"
if (!v || v.length > 60 || /[\d@#:：*?!~=<>\[\]{}₩$%]/.test(v)) return "";
const ho = /[가-힣]\s*님$/.test(v); if (ho) v = v.replace(/\s*님$/, "");
if (/[가-힣]/.test(v)) {
const n = v.replace(/\s+/g, ""), p = v.split(/\s+/);
if (!/^[가-힣]{2,5}$/.test(n) || NM_STOP.test(n) || NB_KO.test(n) || p.some(x => NB_KO.test(x) || (x.length > 1 && NM_STOP.test(x)))) return "";
if (p.length === 1) return o.lb || ho ? n.length <= 5 ? v : "" : o.strict || n.length > 4 || (tel && !KO_SUR.test(n[0])) ? "" : v;
if (gen && p.length === 2 && p[0].length === 2 && p[1].length === 1 && KO_SUR.test(p[1]) && !KO_G2.test(p[0])) return v;   // 「이름 성」 순서는 등급이 붙은 줄(= 부킹이 적은 손님 이름)일 때만
if (p.length !== 2 || !KO_SUR.test(p[0]) || p[1].length < 1 || p[1].length > 2 || KO_G2.test(p[1])) return "";
if (o.lb || ho || gen) return v;
return o.strict || p[1].length !== 2 || (KO_SUR_W.test(p[0]) && !o.first) ? "" : v;
}
if (/^[\p{Script=Latin}][\p{Script=Latin}\p{M}'’ .,\/-]*$/u.test(v)) {
v = v.replace(/[\s,.\/-]+$/, "");
if (enBad(v)) return "";
const c = v.split(",").map(x => x.trim());
if (c.length === 2) return /^\p{Lu}[\p{Lu}'’-]+$/u.test(c[0]) && /^\p{Lu}[\p{Lu}'’ -]+$/u.test(c[1]) && latKey(c.join(" ")) ? c.join(", ") : "";   // "SMITH, JOHN"(모두 큰 글자일 때만)
if (c.length > 2) return "";
const w = v.split(/[^\p{L}'’.-]+/u).filter(Boolean);
if (latKey(v)) return o.strict && !w.every(x => /^\p{Lu}/u.test(x)) ? "" : v;
const one = /^(?:(?:mr|mrs|ms|miss|dr)\.?\s+)?\p{L}[\p{L}'’-]{1,24}$/iu.test(v) && w.length <= 2 && /^\p{Lu}/u.test(w[w.length - 1]) && !w.some(x => NM_STOP.test(x));
return one && (o.lb || (w.length === 2 && !o.strict) || (o.air && o.first && w[0].length >= 3)) ? v : "";
}
if (/^\p{Lu}\p{L}+(?:[ -]\p{Lu}\p{L}+){1,3}$/u.test(v) && !/\p{Script=Latin}/u.test(v)) return v;   // 키릴 · 그리스 글자 두 낱말부터
const jh = /(?:さん|様|さま|先生|女士|小姐)$/.test(v), j = v.replace(/\s*(?:さん|様|さま|先生|女士|小姐)$/, "");
if (CJ_NO.test(j)) return "";
if (/^\p{Script=Han}{2,4}$/u.test(j) || /^\p{Script=Han}{1,3}[ 　]\p{Script=Han}{1,3}$/u.test(j)) return o.lb || jh || (o.first && !o.strict && CJ_SUR.test(j) && j.replace(/\s/g, "").length <= 3) ? j : "";
if (/^[\u30a0-\u30ff]{2,10}[ 　・·][\u30a0-\u30ff]{2,10}$/.test(j)) return j;   // 가타카나는 두 낱말일 때만("タオル" = 수건)
if (/^[\p{Script=Han}\u3040-\u30ff][\p{Script=Han}\u3040-\u30ff ・　]{1,14}$/u.test(j)) return o.lb || jh ? j : "";
return "";
}
// 예전 규칙이 이름을 못 찾았을 때만: ① 다른 이름표(성명 · Booked by · 姓名 …) · 이름표와 값 사이가 빈칸뿐인 줄 · First/Last name 두 줄 ② 머리줄 아래 이름 줄
function nameMore(L) {
const next = i => { let j = i + 1; while (j < L.length && !L[j]) j++; return L[j] || ""; };
let fn = "", ln = "";
for (let i = 0; i < L.length; i++) {
const l = L[i]; if (!l) continue;
const m = l.match(/^([^:：\t]{1,16}?)\s*(?:[:：]|\t|\s[-–—=]\s)\s*(.*)$/), k = (m ? m[1] : l).replace(/^[\s\-•·*▶]+/, "").trim(), val = m && m[2] ? m[2].split("\t")[0] : m || NAME_LB2.test(k) || NAME_LB.test(k) ? next(i) : "";
if (/^(first|given)\s*name$/i.test(k)) fn = personOf(val, { lb: 1 }); else if (/^(last|family|sur)\s*name$|^surname$/i.test(k)) ln = personOf(val, { lb: 1 });
else if (NAME_LB2.test(k) || NAME_LB.test(k)) { const p = personOf(val.split(/[;]/)[0], { lb: 1 }); if (p) return p; }
const sp = l.match(/^(투숙객\s*이름|예약자\s*명|예약자\s*이름|예약자\s*성함|고객\s*명|고객\s*이름|성함|성명|guest\s*names?)\s+(.+)$/i); if (sp) { const p = personOf(sp[2], { lb: 1 }); if (p) return p; }
}
if (fn && ln) return fn + " " + ln;
let ci = L.findIndex(l => l.length <= 30 && (HD_STAFF.test(l) || (/ - /.test(l) && CH_RE.test(l)))), strict = 0;
if (ci < 0) { ci = L.findIndex(l => l.length <= 30 && HD_ONLY.test(l)); strict = 1; }
if (ci < 0) return "";
const staff = ((L[ci].match(/[-–—\/·:]\s*([^-–—\/·:]+)$/) || [])[1] || (strict ? L[ci].split(/\s+/)[1] : "") || "").replace(/\s*(님|매니저)$/, "").trim(), air = /에어비[앤엔]비|비엔비|airbnb/i.test(L[ci]);
let first = 1;
for (const v of L.slice(ci + 1).filter(Boolean).slice(0, strict ? 4 : 6)) {
if (HD_ANY.test(v)) break;   // 다른 머리줄이 나오면 그 아래는 다른 예약일 수 있음
if (staff && v.replace(/\s*(님|매니저)$/, "") === staff) { first = 0; continue; }
const p = personOf(v, { first, strict, air }); if (p) return p;
if (!/^[\d\s().+\-\/#~]+$/.test(v) && !/^[A-Z]{2,4}[0-9A-Z]{6,}$/.test(v)) first = 0;   // 번호 · 날짜만인 줄은 건너뛰어도 "바로 다음"으로 봄
}
return "";
}
function guestOf(cm) {
const out = { name: "", resNo: "", phones: [] };
if (!cm) return out;
const L = noCard(String(cm).normalize("NFC").replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, "")).split(/\r?\n/).map(x => x.trim());   // 591: 풀어 쓴 한글(맥) · 보이지 않는 글자
const PH = memoPhones(L), dg = v => String(v || "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
const keep = (v, bare) => { const d = dg(v); if (!d || (/^\d+$/.test(d) && samePh(d, PH)) || (bare && PH_CC.test(d))) return ""; return v; };   // bare = 이름표 없는 숫자
const next = i => { let j = i + 1; while (j < L.length && !L[j]) j++; return L[j] || ""; };
const nm = v => { v = genOff(String(v || "").split(/[,;]/)[0].replace(/\s+/g, " ")); return v && v.length <= 60 && !/\d{4}/.test(v) && !houseName(v) ? v : ""; };
let first = "", last = "";
out.name = nm(nameFL(L));
L.forEach((l, i) => {
if (!l) return;
if (!out.name && NAME_LB.test(l.replace(/\s*[:：]$/, ""))) out.name = nm(next(i));
const il = l.match(/^(투숙객\s*이름|예약자\s*명|예약자\s*이름|예약자|투숙자\s*명|고객\s*명|이용자\s*성함|성함|이름|guest\s*name\(?s?\)?)\s*[:：]\s*(.+)$/i);
if (il && !out.name) out.name = nm(il[2]);
const tb = l.split("\t").map(x => x.trim()).filter(Boolean);
if (tb.length > 1) tb.forEach((t, j) => {
if (j + 1 >= tb.length) return;
if (!out.name && /^(guest\s*name\(?s?\)?|lead\s*guest|투숙객\s*이름|예약자\s*명)$/i.test(t)) out.name = nm(tb[j + 1]);
if (FL_LB.test(tb[j + 1])) return;   // 값 자리에 다른 이름표
if (/^customer\s*first\s*name$/i.test(t)) first = tb[j + 1];
if (/^customer\s*last\s*name$/i.test(t)) last = tb[j + 1];
if (!out.resNo && /^(예약\s*번호|booking\s*(number|no\.?|id)|reservation\s*(number|no\.?|id)|confirmation\s*(number|no\.?))$/i.test(t)) out.resNo = tb[j + 1].replace(/\s+/g, "").slice(0, 40);
});
if (!out.resNo && /^예약\s*번호\s*:?$/.test(l)) { const v = next(i).replace(/\s+/g, ""); if (/^[A-Za-z0-9-]{5,40}$/.test(v)) out.resNo = v; }
const rn = l.match(/^(예약\s*번호|booking\s*(?:number|no\.?|id)|reservation\s*(?:number|no\.?|id)|itinerary\s*(?:number|no\.?|#)?|confirmation\s*(?:number|no\.?|#))\s*[:：]\s*([A-Za-z0-9-]{5,40})$/i);   // 432: 익스피디아 Itinerary · Confirmation 이름표도
if (rn && !out.resNo) out.resNo = rn[2];
const p = l.match(/(?:^|[^\d])(01[016789])[\s-]?(\d{3,4})[\s-]?(\d{4})(?!\d)/);
if (p && out.phones.length < 2) { const n = p[1] + p[2] + p[3]; if (out.phones.indexOf(n) < 0) out.phones.push(n); }
});
if (!out.name && (first || last)) out.name = nm((first + " " + last).trim());
if (out.resNo && !keep(out.resNo, 0)) out.resNo = "";   // 이름표로 읽은 번호도 같은 메모의 연락처와 같으면 버림
// 2026-12-16(diagMemos 못 찾음 81건 — 직원이 손으로 적은 메모): 「플랫폼 - 직원」 줄(idKeys와 같은 판단) 뒤 6줄 안에서
//   이름 = 숫자 · 쌍점 · @ 없는 줄 중 영문 2~4낱말(트립 "성/이름" 포함) 또는 띄어쓰기 없는 한글 2~4자. 예약번호 = 플랫폼 모양에 맞는 줄만(resNoKnown)
if (!out.name || !out.resNo) {
const ci = L.findIndex(l => / - /.test(l) && CH_RE.test(l) && l.length <= 30);
if (ci >= 0) L.slice(ci + 1).filter(Boolean).slice(0, 6).forEach(v0 => {
const v = genOff(v0.replace(/\s*\(\d{4,12}\)\s*$/, ""));   // 이름 뒤 "(숫자)" 꼬리는 떼고 본다(트래블로카)
if (!out.resNo && /^[A-Za-z0-9-]{6,30}$/.test(v0) && /\d/.test(v0) && !/^\d{2,6}000$/.test(v0) && resNoKnown(v0)) out.resNo = keep(v0, 1);
if (!out.resNo && !AMT_W.test(v0) && !/\d,\d{3}/.test(v0) && !/^\d{2,6}000$/.test(v0)) { const lab = /^(?:#|no\.?|itinerary\s*#?|확인\s*번호|예약\s*번호)\s*[:：]?\s*/i.test(v0), o = otaResNo(L[ci], v0.replace(/^(?:#|no\.?|itinerary\s*#?|확인\s*번호|예약\s*번호)\s*[:：]?\s*/i, "")); if (o) out.resNo = keep(o, !lab); }   // 432: 그 플랫폼 꼴(위). 금액 꼴(5~9자리 숫자만 · 끝 000)은 받지 않음
if (out.name || /\d|[:：@]/.test(v) || v === (L[ci].split(" - ").pop() || "").trim()) return;   // 591: 머리줄의 담당 직원 이름이 다시 적힌 줄은 손님이 아님
const w = nm(v.replace(/\t.*/, ""));
if (!w || !nameKey(w) || NB_KO.test(w.replace(/\s*님$/, "")) || enBad(w)) return;   // 591: 「수건추가」 · "High floor" 같은 요청 글 · 나라 · 방 타입은 이름이 아님
if (/[가-힣]/.test(w) ? /^[가-힣]{2,4}$/.test(w) : /^[A-Za-z][A-Za-z' .\/-]{2,58}$/.test(w)) out.name = w;
});
}
if (!out.name) out.name = nameMore(L); else if (/^[가-힣][가-힣 ]{1,5}님$/.test(out.name) && !NM_STOP.test(out.name.replace(/\s*님$/, ""))) out.name = out.name.replace(/\s*님$/, "");   // 591
// 432 넓힘(2026-12-22 대표 "전부 읽게 해줘"): 「플랫폼 - 직원」 머리줄이 없거나 꼴이 달라도 — 진단에서 부킹 10자리 31 · 트립 16자리 22가 못 잡힘
//   ① 이름표 줄(어느 플랫폼이든) ② 플랫폼 낱말과 같은 줄의 번호("부킹 1234567890") ③ 메모의 플랫폼 낱말이 한 종류면 그 꼴에 맞는 숫자만인 줄
//   카드 거르기(noCard)가 먼저 돌았고, 전화 · 날짜 · 카드 꼴은 받지 않는다
if (!out.resNo && OTA_ON) {
for (const l of L) { const v = keep(lblResNo(l), 0); if (v) { out.resNo = v; break; } }
if (!out.resNo) for (const l of L) { const m = /(아고다|고다|agoda|부킹|booking(?:\.com)?|익스피디아|익스|expedia|트립닷컴|씨트립|트립|trip\.?com|ctrip|야놀자|yanolja|에어비앤비|airbnb|스테이션|여기어때|디다|웹베즈|트래블로카|네이버)\S*[\s:：#\-/]+#?\s*([A-Za-z]{0,3}\d[\d-]{3,22})\s*$/i.exec(l); if (m && !AMT_W.test(l) && !PH_LB.test(l.replace(m[1], " ")) && !/\d,\d{3}/.test(l)) { const o = keep(otaResNo(m[1], m[2]), 1); if (o) { out.resNo = o; break; } } }
if (!out.resNo) { const ws = OTA_RESNO.filter(([ch]) => ch.test(L.join(" "))); if (ws.length === 1) for (const l of L) { if (!/^#?\s*[A-Za-z0-9][A-Za-z0-9]{3,23}$/.test(l) || !/\d/.test(l) || (/^\d{5,9}$/.test(l) && /000$/.test(l))) continue; const o = keep(otaResNo(L.join(" "), l.replace(/^#\s*/, "")), 1); if (o) { out.resNo = o; break; } } }   // 하이픈 든 숫자만 줄 · 금액 꼴(끝 000) 줄은 이름표가 있을 때만
}
return out;
}
// [web] 2026-12-11 결정 189 = 가 · Ops 지시(손님 대부분 해외): 청소표 연락처 칸용 — 구글 안(testContacts)에서만 쓴다.
// [web]   서버로 보내는 guestOf.phones는 그대로 국내 휴대폰만(서버 검사 ^01…와 맞춤). 이 함수 결과는 OPS 서버로 보내지 않는다.
// [web]   번호: 국내 휴대폰 · "+" 또는 "00"으로 시작하는 해외 번호(10~15자리, +82 10…은 010…으로) · 연락처 이름표가 붙은 줄의 10~15자리.
// [web]   카드 꼴(0 · + 로 시작하는 국제 번호는 예외) · 예약번호(guestOf.resNo · 예약 · 주문 이름표 줄) · 20YYMMDD 날짜 꼴은 뺀다. 아이디(메신저 이름표 뒤 영문)와 이메일은 세기만 한다(칸에 쓸지는 대표 확인 전).
// [web]   수단: 메모에 먼저 나온 메신저 낱말(왓츠앱 · 라인 · 위챗 · 카톡 · 문자). 이메일은 플랫폼 양식에 늘 있어 다른 낱말이 없을 때만.
const VIA_WORDS = [ [ "왓츠앱", /왓츠앱|whats\s*app/i ], [ "라인", /(?<![가-힣])라인(?!업)|(?<![A-Za-z])(?:LINE|Line)(?![A-Za-z])/ ], [ "위챗", /위챗|we\s*chat|微信/i ], [ "카톡", /카톡|카카오\s*톡|kakao\s*talk/i ], [ "문자", /문자|(?<![A-Za-z])SMS(?![A-Za-z])/ ] ];
const PH_LB = /(연락처|연락|전화|휴대폰|핸드폰|phone|(?<![a-z])tel(?![a-z])|mobile|(?<![a-z])cell(?![a-z])|contact|whats\s*app|왓츠앱|we\s*chat|위챗|카톡|kakao|(?<![A-Za-z])line(?![a-z]))/i;
function contactOf(cm) {
const out = { phones: [], via: "", dom: 0, intl: 0, ids: 0, emails: 0, idList: [], emailList: [], cell: "", cellVia: "", kind: "none" };
if (!cm) return out;
const t = String(cm).replace(CARD_RUN, (x, at, all) => cardLike(x) && (cardGrouped(x) || !resNoKnown(x)) && !/^0/.test(x) && all[at - 1] !== "+" ? " " : x), rn = guestOf(cm).resNo.replace(/\D/g, ""), seen = [];   // 카드 거르기 + 예외: 0 · "+"로 시작하는 국제 번호(카드번호는 0으로 시작하지 않음)
const add = (d, show, k) => { if (seen.indexOf(d) >= 0 || out.phones.length >= 2) return; seen.push(d); out.phones.push(show); out[k]++; };
t.split(/\r?\n/).forEach(l => {
l = l.trim(); if (!l) return;
const lb = PH_LB.test(l), re = /(?:(\+|(?<!\d)00(?=[1-9]))[\s(]*|(?<![\d+]))\d[\d\s().-]{7,22}\d/g;   // "/"는 번호 사이 구분("010-… / 010-…")이라 한 번호로 묶지 않음
let m;
while ((m = re.exec(l))) {
const raw = m[0], plus = !!m[1];
let d = raw.replace(/\D/g, "");
if (plus && m[1] === "00") d = d.slice(2);
if (rn && d === rn) continue;
if (plus && /^8210\d{7,8}$/.test(d)) d = "0" + d.slice(2);
if (/^01[016789]\d{7,8}$/.test(d)) { add(d, d.slice(0, 3) + "-" + d.slice(3, d.length - 4) + "-" + d.slice(-4), "dom"); continue; }
if (d.length < 10 || d.length > 15) continue;
if (plus) { add(d, "+" + d, "intl"); continue; }
if (lb && !/(예약|주문|booking|reservation|confirmation|order)/i.test(l) && !/^20\d\d[01]\d[0-3]\d/.test(d)) add(d, raw.trim(), /^0[1-9]/.test(d) && d.length <= 11 ? "dom" : "intl");
}
const im = /(whats\s*app|왓츠앱|(?<![A-Za-z])line(?![a-z])|라인|we\s*chat|위챗|카톡|카카오\s*톡|kakao(?:\s*talk)?)\s*(?:(?:id|아이디)\s*[:：]?|[:：])\s*([A-Za-z][\w.\-]{2,29})/i.exec(l);
if (im && !/^id$/i.test(im[2])) { out.ids++; const w = im[1].toLowerCase().replace(/\s+/g, ""); out.idList.push({ v: im[2], via: /whats|왓츠/.test(w) ? "왓츠앱" : /line|라인/.test(w) ? "라인" : /wechat|위챗/.test(w) ? "위챗" : "카톡" }); }
});
out.emailList = t.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) || [];
out.emails = out.emailList.length;
let best = -1;
VIA_WORDS.forEach(([nm, re]) => { const i = t.search(re); if (i >= 0 && (best < 0 || i < best)) { best = i; out.via = nm; } });
if (!out.via && /이메일|(?<![A-Za-z])e-?mail(?![a-z])/i.test(t)) out.via = "이메일";
// [web] 연락처 칸에 넣을 글(2026-12-12 대표 답 191, 원문 "메신저 아이디, 연락처 있을시 기입 , 아무것도 없을시 메일 기입, 이것조차 없을 시 연락처 없음으로 기입"):
// [web]   ① 전화번호 · 메신저 아이디 — 번호 먼저, 합쳐 최대 2개(결정 26 주 · 보조), " / "로 나눔. 수단 = 메모의 메신저 낱말, 없고 아이디가 있으면 그 아이디의 메신저
// [web]   ② 둘 다 없으면 이메일 1개, 수단 "이메일" ③ 그것도 없으면 kind "none" — "연락처 없음"은 손님이 있는 방에만 부르는 쪽이 쓴다(공실 줄은 비움)
// [web] 2026-12-12 대표 답 210(원문 "한국 핸드폰 번호가 기입되어있는경우, 먼저 기입해주고"): 순서 = 한국 휴대폰(01x) → 메신저 아이디 → 그 밖 번호(해외 · 유선). 최대 2개 그대로
const kr = out.phones.filter(x => /^01[016789]\d{7,8}$/.test(x.replace(/\D/g, ""))), other = out.phones.filter(x => kr.indexOf(x) < 0);
const items = kr.slice(0, 2);
out.idList.forEach(x => { if (items.length < 2 && items.indexOf(x.v) < 0) items.push(x.v); });
other.forEach(x => { if (items.length < 2) items.push(x); });
// [web] 2026-12-12 실제 1212 청소표 대조(연락수단 칸이 연박 줄마다 다 차 있음): 메모에 메신저 낱말 · 아이디가 없으면 한국 휴대폰 = 문자, 해외 번호 = 왓츠앱(사람이 적는 방식)
if (items.length) { out.cell = items.join(" / "); out.kind = out.phones.length ? "phone" : "id"; out.cellVia = out.via && out.via !== "이메일" ? out.via : (out.idList[0] || {}).via || (kr.length ? "문자" : other.length ? "왓츠앱" : ""); }
else if (out.emailList.length) { out.cell = out.emailList[0]; out.kind = "mail"; out.cellVia = "이메일"; }
return out;
}
function idKeys(cm) {
const out = {
ids: [],
ci: "",
co: ""
};
if (!cm) return out;
const L = String(cm).split(/\r?\n/).map(x => x.trim());
const add = k => {
if (out.ids.indexOf(k) < 0 && out.ids.length < 24) out.ids.push(k);
};
const next = i => {
let j = i + 1;
while (j < L.length && !L[j]) j++;
return L[j] || "";
};
const addName = (v, strong) => {
v = String(v || "");
const parts = v.split(/[,;]/).slice(0, 3);
parts.forEach(p => {
const k = nameKey(p);
if (k) add((strong ? "n" : "q") + fnv(k));
});
};
let first = "", last = "";
L.forEach((l, i) => {
if (!l) return;
if (NAME_LB.test(l.replace(/\s*[:：]$/, ""))) addName(next(i), true);
const il = l.match(/^(투숙객\s*이름|예약자\s*명|예약자\s*이름|예약자|투숙자\s*명|고객\s*명|이용자\s*성함|성함|이름|guest\s*name\(?s?\)?)\s*[:：]\s*(.+)$/i);
if (il) addName(il[2], true);
const tb = l.split("\t").map(x => x.trim()).filter(Boolean);
if (tb.length > 1) tb.forEach((t, j) => {
if (j + 1 < tb.length && /^(guest\s*name\(?s?\)?|lead\s*guest|투숙객\s*이름|예약자\s*명)$/i.test(t)) addName(tb[j + 1], true);
if (j + 1 < tb.length && /^customer\s*first\s*name$/i.test(t)) first = tb[j + 1];
if (j + 1 < tb.length && /^customer\s*last\s*name$/i.test(t)) last = tb[j + 1];
});
const ms = l.match(MSG_LB);
if (ms) {
const id = ms[2].toLowerCase().replace(/\s+/g, "").replace(/^[:：]/, "");
if (id.length >= 3) add("m" + fnv(id));
}
if (/^예약\s*번호\s*:?$/.test(l)) {
const v = next(i).replace(/\D/g, "");
if (v.length >= 5) add("b" + fnv(v));
}
if (l === "체크인" && !out.ci) out.ci = kdate(next(i));
if (l === "체크아웃" && !out.co) out.co = kdate(next(i));
const rg = l.match(/(20\d{2}[-\/.]\d{1,2}[-\/.]\d{1,2})\s*[-~∼]\s*(20\d{2}[-\/.]\d{1,2}[-\/.]\d{1,2})/);
if (rg && !out.ci) {
out.ci = kdate(rg[1]);
out.co = kdate(rg[2]);
}
if (!out.ci && /\[(Main Building|New Wings|본관|신관)\]/i.test(l)) {
const ds = l.match(/20\d{2}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일/g);
if (ds && ds.length >= 2) {
const x = kdate(ds[0]), y = kdate(ds[1]), n = Math.round((Date.parse(y) - Date.parse(x)) / 864e5);
if (n >= 1 && n <= 90) {
out.ci = x;
out.co = y;
}
}
}
const p = l.match(/(?:^|[^\d])(01[016789])[\s-]?(\d{3,4})[\s-]?(\d{4})(?!\d)/);
if (p) add("p" + fnv((p[2] + p[3]).slice(-8)));
if (/^(?:\d{4}[ -]\d{4,6}[ -]\d{4,5}|\d{13,19})/.test(l)) return;
if (/20\d{2}\s*[-\/.년]\s*\d{1,2}|\d{1,2}:\d{2}/.test(l)) return;
(l.match(/(?<![\d-])\d{8,16}(?![\d-])/g) || []).forEach(x => {
if (!/^01[016789]/.test(x) && !/^20\d{6}$/.test(x)) add("b" + fnv(x));
});
});
if (first && last) addName(first + " " + last, true);
const ci = L.findIndex(l => / - /.test(l) && CH_RE.test(l) && l.length <= 30);
if (ci >= 0) {
const nx = L.slice(ci + 1).filter(Boolean).slice(0, 2);
for (const v of nx) {
const k = nameKey(v.replace(/\t.*/, ""));
if (k) {
add("q" + fnv(k));
break;
}
}
}
if (!out.ci) {
const DO = /^(20\d{2})\s*[년.\/-]\s*(\d{1,2})\s*[월.\/-]\s*(\d{1,2})\s*일?$/;
const D = L.filter(Boolean);
for (let i = 0; i + 1 < D.length; i++) {
if (!DO.test(D[i]) || !DO.test(D[i + 1])) continue;
const a = kdate(D[i]), c = kdate(D[i + 1]);
const n = Math.round((Date.parse(c) - Date.parse(a)) / 864e5);
const nx = D.slice(i + 2, i + 5);
const nl = nx.map(x => x.match(/^(\d{1,3})\s*박$/)).find(Boolean);
const ok = nl ? +nl[1] === n : nx.some(x => /^\[(본관|신관)\]|^\d{1,2}\s*객실$/.test(x));
if (n >= 1 && n <= 90 && ok) {
out.ci = a;
out.co = c;
break;
}
}
}
return out;
}
const ID_KIND = {
n: "이름",
q: "이름",
m: "메신저",
p: "전화",
b: "예약번호"
};
const pkey = x => (x[0] === "q" ? "n" : x[0]) + x.slice(1);
function sameIds(a, b, only) {
if (!a || !b || !a.ids || !b.ids) return [];
const bs = b.ids.map(pkey), k = {};
a.ids.forEach(x => {
if (only && only.indexOf(x[0]) < 0) return;
if (bs.indexOf(pkey(x)) >= 0) k[ID_KIND[x[0]]] = 1;
});
return Object.keys(k);
}
const samePerson = (a, b) => sameIds(a, b, "nqmp");
const sameBooking = (a, b) => sameIds(a, b, "b").length > 0;
function namesDiffer(a, b) {
if (!a || !b || !a.ids || !b.ids) return false;
const na = a.ids.filter(x => x[0] === "n" || x[0] === "q").map(pkey), nb = b.ids.filter(x => x[0] === "n" || x[0] === "q").map(pkey);
return na.length > 0 && nb.length > 0 && !na.some(x => nb.indexOf(x) >= 0);
}
const md = iso => `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}`;
function readStays(wb) {
const out = {
main: null,
annex: null
};
wb.SheetNames.forEach(n => {
const m = String(n).trim().match(/^(\d{4})\((본관|신관)\)$/);
if (!m || !wb.Sheets[n]) return;
const b = m[2] === "본관" ? "main" : "annex";
const r = readSheet(wb.Sheets[n]);
if (!r) return;
if (!out[b]) out[b] = {
rooms: {}
};
Object.entries(r).forEach(([room, x]) => {
const o = out[b].rooms[room] || (out[b].rooms[room] = {
dong: x.dong,
label: x.label,
cells: {}
});
if (!o.dong) o.dong = x.dong;
if (!o.label) o.label = x.label;
(o.rows = o.rows || {})[String(n).trim()] = x.row;   // [web] 2026-12-04 이 호수가 있는 시트 줄(숨긴 행 판정용 · 0부터)
Object.assign(o.cells, x.cells);
});
});
const seen = {};
[ "main", "annex" ].forEach(b => out[b] && Object.entries(out[b].rooms).forEach(([room, R]) => Object.values(R.cells).forEach(x => (x.ids || []).forEach(k => {
const kk = pkey(k), mk = kk[0] === "b" ? kk : kk + "|" + x.s.slice(0, 7);
(seen[mk] = seen[mk] || {})[b + room] = 1;
}))));
const common = {};
Object.keys(seen).forEach(k => {
if (Object.keys(seen[k]).length >= (k[0] === "b" ? 4 : 15)) common[k.split("|")[0]] = 1;
});
[ "main", "annex" ].forEach(b => out[b] && Object.values(out[b].rooms).forEach(R => Object.values(R.cells).forEach(x => {
if (x.ids) x.ids = x.ids.filter(k => !common[pkey(k)]);
})));
return out;
}
function readSheet(ws) {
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
if (dateRow < 0) return null;
const dc = {};
for (let c = 0; c <= R.e.c; c++) {
const x = g(dateRow, c);
if (x && x.t === "n" && x.v > 4e4 && x.v < 6e4) dc[c] = isoOfSerial(x.v);
}
let roomCol = -1, nameCol = -1, dongCol = -1;
for (let r = Math.max(0, dateRow - 2); r <= dateRow + 1; r++) for (let c = 0; c < 20; c++) {
const v = s((g(r, c) || {}).v);
if (v === "호수") roomCol = c;
if (v === "객실명") nameCol = c;
if (v === "동") dongCol = c;
}
if (roomCol < 0) return null;
const typeByRow = {};
(ws["!merges"] || []).forEach(m => {
if (nameCol >= 0 && m.s.c === nameCol && m.e.c === nameCol) {
const v = (g(m.s.r, nameCol) || {}).v;
for (let r = m.s.r; r <= m.e.r; r++) typeByRow[r] = v;
}
});
const span = {};
(ws["!merges"] || []).forEach(m => {
if (m.s.r === m.e.r && dc[m.s.c] !== undefined) span[m.s.r + "|" + m.s.c] = m.e.c;
});
const covered = {};
Object.keys(span).forEach(k => {
const [r, c] = k.split("|").map(Number);
for (let cc = c + 1; cc <= span[k]; cc++) covered[r + "|" + cc] = 1;
});
const out = {};
for (let r = dateRow + 1; r <= R.e.r; r++) {
const rv = s((g(r, roomCol) || {}).v);
if (!/^\d{3,4}$/.test(rv)) continue;
const cells = {};
Object.keys(dc).forEach(cs => {
const c = +cs;
if (covered[r + "|" + c]) return;
const x = g(r, c);
if (!x) return;
const end = span[r + "|" + c] !== undefined ? span[r + "|" + c] : c;
const occ = x.t === "n" || OCC_TXT.test(s(x.v));
if (!occ) return;
const cm = (x.c || []).map(k => k.t || "").join("\n");
let last = dc[c];
for (let cc = c; cc <= end; cc++) if (dc[cc]) last = dc[cc];
const ik = idKeys(cm);
cells[dc[c]] = {
s: dc[c],
e: last,
ch: chOf(cm),
ext: /연장/.test(cm),
txt: x.t === "n" ? "" : s(x.v),
z: x.t === "n" && x.v === 0,
a: x.t === "n" ? x.v : null,
cci: ik.ci,
cco: ik.co,
ids: ik.ids,
rc: [ r, c, end ]
};
Object.defineProperty(cells[dc[c]], "_cm", { value: cm, enumerable: false });   // [web] 0028: 메모 원문은 이 화면 메모리에만(저장 · JSON에 안 들어감)
});
out[String(+rv)] = {
dong: dongCol >= 0 ? s((g(r, dongCol) || {}).v) : "",
label: s(typeByRow[r] !== undefined ? typeByRow[r] : (g(r, nameCol) || {}).v),
cells: cells,
row: r
};
}
return out;
}
function cellAt(room, d) {
for (const k in room.cells) {
const x = room.cells[k];
if (x.s <= d && d <= x.e) return x;
}
return null;
}
function monthSplitApart(a, b) {
if (sameIds(a, b).length) return false;
if (a.cco && a.cco > b.s || b.cci && b.cci < b.s) return false;
return a.cco === b.s && b.cci === b.s;
}
// [web] 2026-12-30 결정 613(월 경계): 1일에 새로 시작한 칸이 앞 칸과 번호 · 성함 · 연락처가 하나도 안 겹치면 다른 손님 → 잇지 않는다("연장" 글자가 있으면 위에서 이미 이음).
// [web] 메모 날짜가 1일을 넘어도 끊는다(방을 옮긴 손님의 흔적 — 실제 예약표 확인). SPLIT_FROM 전의 숙박은 바꾸지 않는다(기존 데이터 유지).
const SPLIT_FROM = "2027-01-01";
function otherGuest(a, b) {
if (!a || !b || b.s < SPLIT_FROM || b.s.slice(8) !== "01" || b.ext || a.txt || b.txt || !a.ids || !b.ids) return false;
const no = x => x.ids.some(k => k[0] === "b");
return no(a) && no(b) && namesDiffer(a, b) && !sameIds(a, b).length;
}
function isLinked(a, b) {
if (b.brk) return false;   // [web] 2026-12-04 프론트가 "실제 퇴실"로 확정한 칸(성함이 다른 연박) — 앞 예약과 잇지 않는다 → 그날 퇴실·입실, 숙박 일수·청소 주기는 새 손님 입실일부터
if (b.ext) return true;
if (a.txt && b.txt && txtKey(a.txt) === txtKey(b.txt)) return true;
return b.s.slice(8) === "01" && (!b.ch || !a.ch || b.ch === a.ch) && !monthSplitApart(a, b) && !otherGuest(a, b);
}
function stayStart(room, cell) {
let cur = cell, hops = 0;
while (cur && hops < 40) {
const prev = cellAt(room, addDays(cur.s, -1));
if (!prev) break;
const linked = isLinked(prev, cur);
if (!linked) break;
cur = prev;
hops++;
}
return cur.s;
}
function stayEnd(room, cell) {
let cur = cell, hops = 0;
while (cur && hops < 40) {
const nx = cellAt(room, addDays(cur.e, 1));
if (!nx) break;
const linked = isLinked(cur, nx);
if (!linked) break;
cur = nx;
hops++;
}
return cur.e;
}
function generate(stays, T, history, master, hdone) {
history = history || {};
hdone = hdone || {};
master = master || {
main: {},
annex: {}
};
const Y = addDays(T, -1);
const res = {
date: T,
main: [],
annex: [],
stats: {}
};
const dupIx = {};
[ "main", "annex" ].forEach(b => stays[b] && Object.entries(stays[b].rooms).forEach(([room, R]) => {
const c = cellAt(R, Y);
if (!c || !c.ids) return;
c.ids.forEach(k => {
if (k[0] === "b") (dupIx[k] = dupIx[k] || []).push({
b: b,
room: room,
z: c.z,
a: c.a,
s: c.s,
e: c.e
});
});
}));
const inIx = {};
[ "main", "annex" ].forEach(b => stays[b] && Object.entries(stays[b].rooms).forEach(([room, R]) => {
const c = cellAt(R, T);
if (!c || c.s !== T || !c.ids) return;
c.ids.forEach(k => {
if (/[nqmp]/.test(k[0])) (inIx[pkey(k)] = inIx[pkey(k)] || []).push({
b: b,
room: room
});
});
}));
const hasIds = [ "main", "annex" ].some(b => stays[b] && Object.values(stays[b].rooms).some(R => Object.values(R.cells).some(x => x.ids)));
res.idCheck = hasIds;
[ "main", "annex" ].forEach(b => {
const S = stays[b];
if (!S) return;
Object.entries(S.rooms).forEach(([room, R]) => {
const last = cellAt(R, Y);
if (!last) return;
const ms = (master[b] || {})[room] || {};
const row = {
b: b,
room: room,
dong: ms.dong || R.dong || "",
label: ms.label || "",
c: ms.c,
u: ms.u,
sheetLabel: R.label,
kind: "",
day: null,
checkin: null,
checkout: null,
today: "",
flags: []
};
const end = stayEnd(R, last);
const startCell = cellAt(R, T);
if (end === Y) {
row.kind = "객실청소";
row.today = "당일";
if (!startCell) row.info = [ "오늘 들어올 예약 없음(예약표 기준)" ];
if (startCell && startCell.s === T) {
if (startCell.ch && last.ch && startCell.ch === last.ch && !startCell.txt && !last.txt) row.sameCh = true;
}
if (last.txt || startCell && startCell.txt) row.flags.push(`예약표 표기 "${startCell && startCell.txt || last.txt}" — 퇴실/재실 확인`);
row.risk = [];
if (last.txt && txtKey(last.txt) !== "UHC") row.risk.push(`예약표 ${last.txt} 표기 — 정말 퇴실인지`);
row.state = startCell && startCell.s === T ? "퇴실·입실" : "퇴실";
if (startCell && startCell.s === T && !startCell.brk && (!startCell.ch || !last.ch || startCell.ch === last.ch) && !monthSplitApart(last, startCell) && otherGuest(last, startCell)) row.apart = true;   // [web] 결정 613: 전에는 이어 보던 방 — 그날 하루 "같은 손님이면 [연박 맞음]"을 보인다
if (startCell && startCell.s === T && !last.txt && !startCell.txt) {
const ps = stayStart(R, last), p0 = last.cci && last.cci < ps ? last.cci : ps;
const pn = diff(p0, T), ne = startCell.cco && startCell.cci === startCell.s ? startCell.cco : addDays(stayEnd(R, startCell), 1), nn = diff(T, ne);
if (pn >= 5 && nn >= 5) row.risk.push(`${pn}박 장기 투숙 퇴실 날 같은 방에 ${nn}박 예약 체크인(${last.ch || "?"}→${startCell.ch || "?"}) — 같은 손님 재예약(연박)인지`);
}
if (last.ids) {
const mv = {};
last.ids.forEach(k => {
if (!/[nqmp]/.test(k[0]) || !inIx[pkey(k)]) return;
inIx[pkey(k)].forEach(o => {
if (o.b === b && o.room === room) return;
mv[BLDG[o.b] + o.room] = 1;
});
});
const ml = Object.keys(mv);
if (ml.length && ml.length <= 2) row.risk.push(`어제 손님과 같은 이름·연락처로 오늘 ${ml.join("·")} 체크인 — 방 이동(연박)인지`);
}
if (startCell && startCell.s === T && T.slice(8) === "01" && (!startCell.ch || !last.ch || startCell.ch === last.ch) && !startCell.ext) row.info = (row.info || []).concat([ `월경계 — 예약 상세상 어제 손님 ${md(T)} 퇴실·오늘 손님 ${md(T)} 체크인(다른 예약)` ]);
if (startCell && startCell.s === T && T.slice(8) === "01" && last.bl === "R" && startCell.bf === "R") row.risk.push(`빨간 테두리로 월 분할(같은 숙박) 표시인데 예약 상세상 다른 예약 — 퇴실인지 연박인지`);
if (startCell && startCell.s === T) {
const sm = sameIds(last, startCell);
if (sm.length) row.risk.push(`어제 손님과 오늘 손님의 ${sm.join("·")} 같음 — 퇴실 아니고 연박인지`);
if (startCell.cci && startCell.cci < T && startCell.cci >= addDays(T, -60)) row.risk.push(`오늘 예약 상세상 체크인 ${md(startCell.cci)} — 어제부터 묵던 손님인지`);
}
if (last.cco && last.cco > T && last.cco <= addDays(T, 120)) row.risk.push(`어제 손님 예약 상세상 ${md(last.cco)} 퇴실 — 예약표는 오늘 퇴실(조기퇴실·칸 나뉨 확인)`);
} else {
const ci = stayStart(R, last);
row.checkin = ci;
row.checkout = addDays(end, 1);
const d = diff(ci, T);
row.day = d;
let anchor = null, lastF = null;
for (let k = 1; k <= Math.min(d - 1, 31); k++) {
const dd = addDays(T, -k);
if (dd < ci) break;
const h = history[dd] && history[dd][b];
const dn = hdone[dd] && hdone[dd][b];
const marked = !!(dn && dn.full && dn.full[room]);
if (h && h[room] === "전체재실" || marked) {
lastF = dd;
if (!marked && dn && !dn.low && !dn.rooms[room]) break;
anchor = dd;
if (marked) row.marked = dd;
break;
}
}
if (!anchor && !lastF) {
const yd = hdone[Y] && hdone[Y][b];
const tg = yd && yd.tag && yd.tag[room];
if (tg && tg >= ci && tg < T) {
anchor = tg;
row.fromTag = tg;
}
}
const CY = (typeof OPS !== "undefined" && OPS.CTX && +OPS.CTX.stayCycle) || 3;   // [web] 전체 청소 주기(설정, 기본 3일)
const base = d % CY === CY - 1;
const lastTxt = txtKey(last.txt);
if (lastTxt === "UHC") {
row.kind = "전체재실";
row.info = [ "UHC 객실 — 매일 전체재실" ];
} else if (lastF && !anchor) {
row.kind = "전체재실";
row.carry = lastF;
row.info = [ `전체재실 이월 — ${lastF.slice(5)} 정비 안 됨` ];
} else if (anchor) {
const da = diff(anchor, T);
const byAnchor = da % CY === 0;
row.kind = byAnchor ? "전체재실" : "재실청소";
const ad = diff(ci, anchor);
if (ad % CY !== CY - 1) {
row.flags.push(`사이클 변경 — ${anchor.slice(5)} 전체재실 기준(원래 주기면 ${base ? "전체재실" : "재실청소"})`);
row.anchor = anchor;
}
} else {
row.kind = base ? "전체재실" : "재실청소";
}
if (d >= 3 && !row.carry && lastTxt !== "UHC") {
const a0 = row.anchor || anchor;
let due = null;
for (let k = 1; k <= Math.min(d - 1, 31); k++) {
const dd = addDays(T, -k);
if (dd <= ci) break;
const isDue = a0 ? diff(a0, dd) % CY === 0 && dd > a0 : diff(ci, dd) % CY === CY - 1;
if (isDue) {
due = dd;
break;
}
}
if (due && history[due] && history[due][b] && history[due][b][room] && history[due][b][room] !== "전체재실" && row.kind !== "전체재실" && !(hdone[due] && hdone[due][b] && hdone[due][b].full && hdone[due][b].full[room])) {
row.kind = "전체재실";
row.overdue = due;
row.info = (row.info || []).concat([ `전체재실 예정일 ${due.slice(5)}에 ${history[due][b][room]}로 적혀 오늘 전체재실(이월)` ]);
} else if (due && !(history[due] && history[due][b])) row.flags.push(`직전 전체재실 예정일 ${due.slice(5)} 청소표 없음 — 그날 실제로 했는지 확인`); else if (due && history[due][b][room] && history[due][b][room] !== "전체재실") row.flags.push(`${due.slice(5)} 전체재실 예정이었는데 ${history[due][b][room]}로 적힘 — 사이클 확인`);
}
const yh = history[Y] && history[Y][b] && history[Y][b][room];
if (yh === "전체재실" && row.kind === "전체재실" && !row.carry && lastTxt !== "UHC") row.flags.push("어제도 전체재실");
if (lastTxt === "MISS" || txtKey(startCell && startCell.txt) === "MISS") row.flags.push("예약표 Miss 표기 — 실제 투숙·빈방 확인");
if (yh === "객실청소" && ci < Y) row.flags.push("어제는 객실청소(퇴실)로 적힘 — 예약 연결 확인");
row.risk = [];
if (lastTxt === "MISS" || txtKey(startCell && startCell.txt) === "MISS") row.risk.push("예약표 Miss — 실제 투숙인지");
else if (last.txt && lastTxt !== "UHC") row.risk.push(`예약표 ${last.txt} 표기 — 실제 투숙인지`);
if (yh === "객실청소" && ci < Y) row.risk.push("어제 청소표엔 퇴실 — 계속 묵는지");
if (startCell && startCell.s === T && startCell.ext && startCell.ch && last.ch && startCell.ch !== last.ch && !samePerson(last, startCell).length) row.risk.push(`예약표 연장 표시인데 채널이 바뀜(${last.ch}→${startCell.ch}) — 같은 손님인지`);
const sg = hdone[Y] && hdone[Y][b] && hdone[Y][b].sig && hdone[Y][b].sig[room];
if (sg) row.risk.push(`어제 메모 '${sg}' — 계속 묵는지`);
row.state = "연박";
if (startCell && startCell !== last && startCell.s === T) {
const sp = samePerson(last, startCell);
if (sp.length && !sameBooking(last, startCell)) row.risk.push(`어제·오늘 칸이 다른 예약인데 손님 ${sp.join("·")} 같음(${last.ch || "?"}→${startCell.ch || "?"}) — 연박(연장) 맞는지`);
}
if (startCell && startCell !== last && startCell.s === T && T.slice(8) === "01" && !startCell.ext && !(last.txt && startCell.txt)) {
const known = S.borders && last.bl !== undefined && startCell.bf !== undefined;
const redAny = known && (last.bl || startCell.bf);
const evid = sameIds(last, startCell).length || last.cco && last.cco > T || startCell.cci && startCell.cci < T;
if (known && !redAny) row.risk.push(`월초 칸 나뉨인데 빨간 테두리로 묶여 있지 않음 — 같은 숙박(월 분할)인지 확인`); else if (!known && !evid) row.risk.push(`월이 바뀌며 예약표 칸이 나뉨 — 같은 예약인지(예약 상세로 확인 안 됨)`);
}
if (startCell && startCell !== last && startCell.s === T && namesDiffer(last, startCell) && !sameBooking(last, startCell)) row.risk.push(`연박으로 이어졌지만 앞뒤 예약 성함이 다름(${last.ch || "?"}→${startCell.ch || "?"}) — 예약자만 다른 연박인지, 실제 퇴실인지`);
if (startCell && startCell !== last && startCell.s === T && namesDiffer(last, startCell) && !sameBooking(last, startCell)) row.nameDiff = true;   // [web] 2026-12-04 연박으로 확정하지 않고 "확인 필요"로 둔다(프론트가 실제 퇴실 / 연박 맞음으로 확정)
if (last.cco && last.e >= T && last.cco <= T && last.cco >= addDays(last.s, 1)) row.risk.push(`예약 상세상 ${md(last.cco)} 퇴실 — 예약표 칸이 더 길게 칠해짐(오늘 퇴실인지)`);
const endCell = cellAt(R, end);
if (endCell && endCell.cco && endCell.cco !== row.checkout && endCell.cco > T && endCell.cco <= addDays(T, 120) && !endCell.ext) row.flags.push(`예약 상세 퇴실일 ${md(endCell.cco)} ≠ 예약표 ${md(row.checkout)} — 퇴실일 확인`);
row.lastFull = lastTxt === "UHC" ? null : anchor || null;
}
if (last.ids) {
const same = {}, other = {};
last.ids.forEach(k => {
if (k[0] !== "b" || !dupIx[k]) return;
dupIx[k].forEach(o => {
if (o.b === b && o.room === room) return;
if (o.z || last.z) return;
if (o.a !== null && o.a === last.a && o.s === last.s && o.e === last.e) same[BLDG[o.b] + o.room] = 1; else other[BLDG[o.b] + o.room] = 1;
});
});
const sl = Object.keys(same), dl = Object.keys(other).filter(k => !same[k]);
if (sl.length && sl.length <= 3) row.risk.push(`같은 예약번호·같은 금액·같은 날짜가 ${sl.join("·")}에도 적힘 — 중복 기입인지(실제 투숙 방 확인)`);
if (dl.length && dl.length <= 3 && last.s === Y) row.flags.push(`같은 예약번호가 ${dl.join("·")}에도 있음(금액·날짜 다름) — 여러 객실 예약이면 정상`);
}
if (!row.label) {
row.flags.push("객실구분 미확인(청소표 기록 없음)");
}
res[b].push(row);
});
const KO = {
"재실청소": 0,
"전체재실": 1,
"객실청소": 2
};
const KA = {
"객실청소": 0,
"재실청소": 1,
"전체재실": 2
};
res[b].sort((p, q) => b === "main" ? KO[p.kind] - KO[q.kind] || (p.u || 999) - (q.u || 999) || +p.room - +q.room : KA[p.kind] - KA[q.kind] || (p.u || 999) - (q.u || 999) || +p.room - +q.room);
const st = {
"객실청소": 0,
"재실청소": 0,
"전체재실": 0,
"당일": 0,
flags: 0
};
res[b].forEach(x => {
st[x.kind]++;
if (x.today) st.당일++;
if (x.flags.length) st.flags++;
});
res.stats[b] = st;
});
return res;
}
// [web] 메모에서 재실 요청 시간 읽기. 날짜(11/24)·호수(1512호)·※확인 줄은 먼저 지운다. 6~22시만, 끝이 없으면 시작+2시간
function reqTimeOf(memo) {
const t = String(memo || "").replace(/※확인[^\n]*/g, " ").replace(/\(\s*전체[^)]*\)/g, " ").replace(/\d{1,2}\s*\/\s*\d{1,2}/g, " ").replace(/\d{3,4}\s*호/g, " ").replace(/오후\s*(\d{1,2})/g, (x, h) => String(+h < 12 ? +h + 12 : +h)).replace(/오전\s*(\d{1,2})/g, "$1");
const hh = (h, m) => { h = +h; m = m === undefined ? 0 : +m; return h >= 6 && h <= 22 && m >= 0 && m < 60 ? String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0") : ""; };
const plus2 = v => { const h = Math.min(23, +v.slice(0, 2) + 2); return String(h).padStart(2, "0") + v.slice(2); };
let m = t.match(/(?:^|[^\d:])(\d{1,2})(?::(\d{2}))?\s*시?\s*[~∼～\-]\s*(?:(\d{1,2})(?::(\d{2}))?\s*시?)?/);
if (m) { const f = hh(m[1], m[2]); if (f) { let to = m[3] !== undefined ? hh(m[3], m[4]) : ""; if (!to || to <= f) to = plus2(f); return { from: f, to: to }; } }
m = t.match(/(?:^|[^\d])(\d{1,2}):(\d{2})(?!\d)/) || t.match(/(?:^|[^\d])(\d{1,2})\s*시(?:\s*(\d{1,2})\s*분)?/);
if (m) { const f = hh(m[1], m[2]); if (f) return { from: f, to: plus2(f) }; }
return null;
}
function learnFromCleanSheet(wb) {
const out = {
date: {},
master: {
main: {},
annex: {}
},
kinds: {
main: {},
annex: {}
},
memos: {
main: {},
annex: {}
},
done: {
main: { rooms: {}, low: false, full: {}, tag: {}, sig: {}, ok: {} },
annex: { rooms: {}, low: false, full: {}, tag: {}, sig: {}, ok: {} }
},
order: {
main: [],
annex: []
},
cols: {
main: {},
annex: {}
},
contact: {
main: {},
annex: {}
},
contactCols: {
main: null,
annex: null
},
assign: {
main: {},
annex: {}
},
requests: {
main: {},
annex: {}
},
memo: {
main: {},
annex: {}
}
};
[ [ "청소표(본관)", "main" ], [ "청소표(신관)", "annex" ] ].forEach(([sn, b]) => {
const ws = wb.Sheets[sn];
if (!ws) return;
const R = XLSX.utils.decode_range(ws["!ref"]);
const g = (r, c) => ws[XLSX.utils.encode_cell({
r: r,
c: c
})];
let hr = -1, col = {};
for (let r = 0; r <= Math.min(R.e.r, 20) && hr < 0; r++) {
const m = {};
for (let c = 0; c <= Math.min(R.e.c, 30); c++) {
const v = s((g(r, c) || {}).v);
if (v) m[v] = c;
}
if (m["호수"] !== undefined && m["청소"] !== undefined) {
hr = r;
col = m;
}
}
if (hr < 0) return;
for (let r = 0; r < hr; r++) for (let c = 0; c < 6; c++) {
const x = g(r, c);
if (x && x.t === "n" && x.v > 4e4 && x.v < 6e4) {
out.date[b] = isoOfSerial(x.v);
r = hr;
break;
}
}
const kc = col["청소"], memoC = b === "main" ? kc + 1 : col["비고"] !== undefined ? col["비고"] : kc + 1;
const L = c => XLSX.utils.encode_col(c);
let nK = 0, nDone = 0;
const cI = col["연락처"], cT = col["연락수단"], cS = col["발송확인"];
if (cI !== undefined && cT === cI + 1) out.contactCols[b] = {
id: L(cI),
type: L(cT),
sent: cS === cI + 2 ? L(cS) : null
};
out.cols[b] = {
first: hr + 2,
B: "B",
kind: L(kc),
memo: L(memoC),
done: L(memoC + 1),
last: L(memoC + 3)
};
for (let r = hr + 1; r <= R.e.r; r++) {
const rm = s((g(r, col["호수"]) || {}).v);
if (!/^\d{3,4}$/.test(rm)) continue;
const room = String(+rm);
out.order[b].push(room);
const num = c => {
if (c === undefined) return undefined;
const x = g(r, c);
return x && x.t === "n" ? x.v : x && /^\d+$/.test(s(x.v)) ? +s(x.v) : undefined;
};
const m = {
label: s((g(r, col["객실구분"]) || {}).v) || undefined,
u: num(col["UH기준"])
};
if (b === "main") {
m.c = num(col["청소기준"]);
m.dong = s((g(r, col["동"]) || {}).v) || undefined;
}
out.master[b][room] = m;
if (out.contactCols[b]) {
const ci = s((g(r, cI) || {}).v), ct = s((g(r, cT) || {}).v), cs = out.contactCols[b].sent ? s((g(r, cS) || {}).v) : "";
if (ci || ct || cs) out.contact[b][room] = {
id: ci,
type: ct,
sent: cs
};
}
const k = s((g(r, kc) || {}).v);
if (k) out.kinds[b][room] = k;
// [web] 담당(룸메이드 이름): 머리글 "담당" 열, 없으면 메모/비고 오른쪽 두 번째 칸(완료·담당·확인 순). 직원 이름만, 숫자·시간은 버린다
const ac = col["담당"] !== undefined ? col["담당"] : memoC + 2;
const who = s((g(r, ac) || {}).v).replace(/\s+/g, " ");
if (who && /[가-힣A-Za-z]/.test(who) && !/^\d/.test(who) && who.length <= 20) out.assign[b][room] = who;
const memo = s((g(r, memoC) || {}).v);
if (memo && k) out.memo[b][room] = (g(r, memoC) || {}).raw || memo;   // [web] 메모 칸 글(결정 194 → 596, 0118) — 가리고 줄이는 곳은 OPS.Rooms.sheetMemo
const tm = memo.match(/\(\s*전체\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*\)/);
if (tm && out.date[b]) {
let yy = +out.date[b].slice(0, 4);
const mo = +tm[1], dy = +tm[2], cm = +out.date[b].slice(5, 7);
if (mo > cm + 1) yy--;
if (mo >= 1 && mo <= 12 && dy >= 1 && dy <= 31) out.done[b].tag[room] = `${yy}-${String(mo).padStart(2, "0")}-${String(dy).padStart(2, "0")}`;
}
if (/^(재실청소|전체재실)$/.test(k)) {
// [web] 재실 요청 시간: 메모/비고에 적힌 시간(11~13 · 13:00 · 13시 · 12~) = 그 시간에 정비해 달라는 요청(야간 검수 청소 정산 기준과 같음)
const rq = reqTimeOf(memo);
if (rq) out.requests[b][room] = rq;
const sm = memo.replace(/※확인[^\n]*/g, "").match(/조기\s*퇴실|퇴실\s*완|퇴실\s*함|퇴실\s*했|체크\s*아웃\s*(?:완|함|했)|미\s*체크인|노\s*쇼|입실\s*예정|방\s*이동|객실\s*이동|룸\s*무브|룸\s*체인지/);
if (sm) out.done[b].sig[room] = sm[0].replace(/\s+/g, "");
}
if (/^(객실청소|재실청소|전체재실)$/.test(k)) {
nK++;
const side = [ 1, 2, 3 ].map(o => s((g(r, memoC + o) || {}).v));
if (/완료/.test(side[0])) { nDone++; out.done[b].ok[room] = 1; }   // [web] 2026-12-10 결정 177 = 다: 방별 완료 칸(전날 전체재실 넘김 판단, 0056)
if (side.some(v => /전체/.test(v))) out.done[b].full[room] = 1;
if (k === "전체재실") {
const extra = side.some(v => /^추가(건|청소|정비|요청)?$/.test(v));
let ok = extra;
const CLm = G.OPS && G.OPS.Settle && G.OPS.Settle.clean;   // 청소 정산 판정(js/settle/clean.js) — 있을 때만(2026-12-11 결정 180: 원본의 CL이 이 파일에 없어 판정이 돌지 않던 것을 고침)
if (CLm) { out.done[b].judged = 1; try { ok = ok || CLm.serviceJudge("전체", memo).status === "count"; } catch (e) {} }
if (ok) out.done[b].rooms[room] = 1;
}
}
const fx = fixedBlock(memo);
if (fx) out.memos[b][room] = fx;
}
out.done[b].low = nK >= 20 && nDone / nK < .3;
});
return out;
}
const FIXED_MARK = /★\s*고정|고정\s*메모|고정\s*★|\[\s*고정\s*\]|<\s*고정\s*>/;
function fixedBlock(memo) {
const L = String(memo || "").split(/\r?\n/);
const i = L.findIndex(l => FIXED_MARK.test(l));
if (i < 0) return "";
const keep = [ L[i].trim() ];
L.slice(i + 1).forEach(l => {
const t = l.trim();
if (t) keep.push(t);
});
return keep.join("\n");
}
function fixedSusp(block) {
return String(block || "").split("\n").slice(1).map(t => t.trim()).filter(t => t && (/^\d{1,2}\s*[\/.월]\s*\d{1,2}/.test(t) || /^[\d\s:~∼\-시분()]+$/.test(t) || /오늘|금일|내일|미체크인|노쇼/.test(t) || /^\d{1,2}\s*(:\d{2})?\s*시?\s*[~∼\-]/.test(t) && !/매일|고정|항상|요일|월수금|화목/.test(t)));
}
const cellTxt = v => {
const t = v === undefined || v === null ? "" : String(v);
return /[\t\n"]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
};
function tsv(rows, b, part, memos) {
memos = memos || {};
return rows.map(x => {
const memo = memos[x.room] || "";
if (b === "main") return [ x.today, x.c, x.u, x.dong, +x.room, x.label, x.kind, memo ].map(cellTxt).join("\t");
if (part === 1) return [ x.today, x.u, x.room ].map(cellTxt).join("\t");
return [ x.label, x.kind, memo ].map(cellTxt).join("\t");
}).join("\n");
}
async function readMonthBorders(bytes, wb, stays) {
if (typeof JSZip === "undefined" || !bytes || !stays) return false;
const zip = await JSZip.loadAsync(bytes);
const txt = async p => {
const f = zip.file(p);
return f ? await f.async("string") : "";
};
const wbx = await txt("xl/workbook.xml"), rels = await txt("xl/_rels/workbook.xml.rels"), sty = await txt("xl/styles.xml");
if (!wbx || !sty) return false;
const relT = {};
rels.replace(/<Relationship\b[^>]*>/g, t => {
const id = (t.match(/Id="([^"]+)"/) || [])[1], tg = (t.match(/Target="([^"]+)"/) || [])[1];
if (id && tg) relT[id] = tg.replace(/^\/?xl\//, "").replace(/^\//, "");
return t;
});
const bsec = (sty.match(/<borders[^>]*>([\s\S]*?)<\/borders>/) || [])[1] || "";
const borders = bsec.match(/<border\b[^>]*?(?:\/>|>[\s\S]*?<\/border>)/g) || [];
const isRed = (b, side) => {
const m = b.match(new RegExp("<" + side + "\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/" + side + ">)"));
if (!m || !/style="/.test(m[1] || "")) return false;
const c = (m[2] || "").match(/rgb="([0-9A-Fa-f]{6,8})"/);
return !!c && /FF0000$/i.test(c[1]);
};
const bMark = borders.map(b => {
const t = isRed(b, "top"), bo = isRed(b, "bottom");
return t && bo ? "R" : t || bo ? "r" : "";
});
const xsec = (sty.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/) || [])[1] || "";
const xfs = xsec.match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g) || [];
const xMark = xfs.map(x => bMark[+((x.match(/borderId="(\d+)"/) || [])[1] || 0)] || "");
let any = false;
for (const [n, b] of [ [ "본관", "main" ], [ "신관", "annex" ] ]) {
const S = stays[b];
if (!S) continue;
const sm = wbx.match(new RegExp('<sheet\\b[^>]*name="[^"]*\\(' + n + '\\)"[^>]*>'));
if (!sm) continue;
const rid = (sm[0].match(/r:id="([^"]+)"/) || [])[1];
const path = rid && relT[rid] ? "xl/" + relT[rid] : "";
if (!path) continue;
const want = {}, cols = new Set();
Object.values(S.rooms).forEach(R => Object.values(R.cells).forEach(x => {
if (!x.rc) return;
if (/-01$/.test(x.s)) {
want[x.rc[0] + "|" + x.rc[1]] = [ x, "bf" ];
cols.add(x.rc[1]);
}
if (addDays(x.e, 1).slice(8) === "01") {
want[x.rc[0] + "|" + x.rc[2]] = [ x, "bl" ];
cols.add(x.rc[2]);
}
}));
if (!cols.size) continue;
const colL = {};
cols.forEach(c => colL[XLSX.utils.encode_col(c)] = c);
const xml = await txt(path);
const re = /<c r="([A-Z]+)(\d+)"([^>]*)>/g;
let m;
while (m = re.exec(xml)) {
const c = colL[m[1]];
if (c === undefined) continue;
const w = want[(+m[2] - 1) + "|" + c];
if (!w) continue;
const si = (m[3].match(/\ss="(\d+)"/) || [])[1];
w[0][w[1]] = si ? xMark[+si] || "" : "";
}
Object.values(want).forEach(([x, k]) => {
if (x[k] === undefined) x[k] = "";
});
S.borders = true;
any = true;
}
return any;
}
// [web] 2026-12-11 청소표 객실구분 꼴로 줄이기(결정 115 · 대표 지적 "1Ct정리" — 청소표에 객실구분 글자가 없을 때만 쓴다).
//   본관 "1C type. FLAT STUDIO+ (2인실)…" → "C(2인실)"(인실 글자가 없으면 타입 기본 인실), 신관 "[New Wings] Studio Double 2인" → "SD 2인". 모르면 원래 글자.
//   화면(js/app.js 「청소 · 재실」 표 타입 칸)과 내일 청소표 자동 생성(서버 clean-make-core)이 같은 이 함수 하나를 쓴다(원칙 4)
function typeLabel(type, b) {   // 혼자 쓰는 함수(모듈 위쪽 도우미 · 상수를 쓰지 않음 — 서버 묶음이 이 함수만 잘라 쓸 수 있게)
const MAIN_CAP = { "A": 4, "B-1": 4, "B": 2, "C": 2, "D": 2 };
const t = String(type == null ? "" : type).trim();
if (!t) return "";
if (b === "main") {
const m = /^1\s*(A|B-1|B|C|D)\s*type/i.exec(t);
if (!m) return t;
const k = m[1].toUpperCase(), n = /\((\d)\s*인실\)/.exec(t);
return k + "(" + (n ? n[1] : MAIN_CAP[k]) + "인실)";
}
const a = /\]\s*([A-Za-z]+)\s+([A-Za-z]+)\s+(\d)\s*인/.exec(t);
return a ? a[1][0].toUpperCase() + a[2][0].toUpperCase() + " " + a[3] + "인" : t;
}
return {
stayStart: stayStart,
typeLabel: typeLabel,
stayEnd: stayEnd,
readMonthBorders: readMonthBorders,
readStays: readStays,
generate: generate,
learnFromCleanSheet: learnFromCleanSheet,
guestOf: guestOf,
houseName: houseName,
nameLabel: t => FL_LB.test(t) || NAME_LB.test(t) || NAME_LB2.test(t),
otaOn: otaOn,
contactOf: contactOf,
resNoKnown: resNoKnown,
cardLike: cardLike,
fixedSusp: fixedSusp,
tsv: tsv,
BLDG: BLDG,
addDays: addDays
};
}();
})(typeof window !== "undefined" ? window : globalThis);

;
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
const MSG_RE = /^\s*[*<]?\s*(왓츠앱|와츠앱|왓츠업|whats\s*app|위챗|wechat|라인|line|카톡|카카오톡|카카오|kakao\s*talk|kakao|텔레그램|telegram)\s*\d?\s*[:：\-]?\s*(.+)$/i;
const MSG_KO_RE = /^[^\S\n]*[*<]?[^\S\n]*(?:(왓츠앱|와츠앱|왓츠업|위챗|라인|카톡|카카오톡|카카오|텔레그램)\s*\d?\s*[:：\-]?|(whats\s*app|wechat|line|kakao\s*talk|kakao|telegram)\s*\d?\s*[:：])\s*(.+)$/i;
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

;
/* WINGS 명단 ↔ OPS 전체 고객 목록 대조 — 2026-12-09 대표 결정(4단계 "DB 명단 대조" · 138 = 가 시안대로 · 132 = 가 대조는 예약표 파일 없이)
   설계: docs/손님장부-0050-설계.md 6-3 · 7장 · 8장, 시안 tools/mock/대조결과-시안.png
   - 기준(원본) = 예약표 = OPS 전체 고객 목록(서버 guest_recon, 0050). WINGS 값으로 목록을 고치지 않는다(126 = 가) — 화면에서만 맞춘다.
   - 기본 가정: WINGS가 맞을 가능성이 높다 → 고칠 곳 기본 = 예약표, 늘 "확인 필요", 자동으로 고치지 않는다(설계 8-1).
   - 맞추는 순서: ① 동 · 객실 · 입실일 같음 → ② 예약번호 뒤 4자리 같고 입실일 ±7일 안(옮김 · 날짜 바뀜).
     이름만으로는 같은 예약이라 하지 않는다(설계 7-2). 정산만 볼 수 있는 사람은 목록에 이름 · 전체 예약번호가 없으므로 ① · ②만 쓴다.
   - 2026-12-22(대표 지적 "208호가 0329 인데 예약번호가 8913으로 뜨는지" · "302호도 8926이 시트안에 들어가있지도 않은데", Ops 11기 전달):
     sdb readWings(원본 그대로)는 윙스가 매긴 자체 「예약번호」만 읽어 플랫폼 번호와 끝자리가 달랐다. 윙스 파일의 「OTA번호」 칸(플랫폼 번호)을
     여기서 따로 읽어(addOta) 맞추기 · 끝자리 · 화면 번호를 그 번호로 한다. OTA번호가 빈 줄만 윙스 번호로 맞추고 따로 센다(stat.wings).
   - 화면(DOM) · 저장을 쓰지 않는 순수 계산. 쓰는 곳: settle/db.html, 시험 tools/qa/settle-db-recon-test.js */
(function (G) {
  "use strict";
  const BN = { main: "본관", annex: "신관" };
  const KIND = ["누락", "날짜 · 박수", "객실", "상태", "플랫폼", "예약번호"];   // 묶음 순서(설계 8-1) — 「예약번호」(2026-12-22 이중점검 #9 · #10)는 맨 뒤에 붙임
  const key4 = v => { const s = String(v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase(); return s ? s.slice(-4) : ""; };
  const dayN = iso => { const [y, m, d] = String(iso).split("-").map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const addDays = (iso, n) => new Date((dayN(iso) + n) * 864e5).toISOString().slice(0, 10);
  const nights = (ci, co) => dayN(co) - dayN(ci);
  // OPS 객실 id = "동id-호수"(js/rooms.js roomId). 동 id가 main · annex가 아니면 동은 모름(호수만 맞춤)
  const splitRoom = id => { const s = String(id || ""), i = s.lastIndexOf("-"); const b = i > 0 ? s.slice(0, i) : "", no = i >= 0 ? s.slice(i + 1) : s;
    return { dong: b === "main" || b === "annex" ? b : "", no: String(+no || no) }; };
  const roomTxt = (dong, no) => (dong === "annex" ? "신관 " : "") + no + "호";
  const md = iso => { const p = String(iso || "").split("-"); return p.length === 3 ? (+p[1]) + "/" + (+p[2]) : String(iso || ""); };

  // WINGS 상태 글자 → 예약 / 취소 / 노쇼. 모르는 글자는 대조에서는 "예약"(known()으로 따로 알림)
  //   2026-12-23 결정 470: 옛 야간 검수 na/가 쓰던 윙스 코드를 넣음 — X가 든 코드(X · CX · RX · XX) · RC = 취소(na/ staffLogKindLabel · v3dWingsStays), NS = 노쇼, RR · RS · CI · CO … = 정상(na/ CI_STS_CODES)
  function wState(t) {
    const s = String(t || "").trim();
    if (/취소|cancel|^(cxl|cx|cn|x|xx|rx|rc)$/i.test(s)) return "cancel";
    if (/노쇼|no[\s-]?show|^ns$/i.test(s)) return "noshow";
    return "live";
  }
  // 아는 상태 글자인가(취소 · 노쇼 · 정상). 아니면 화면이 "모르는 상태"로 알리고 체크인으로 단정하지 않는다
  const wKnown = t => wState(t) !== "live" || /^(rr|rs|r|ci|i|in|co|o|out|du|ok|예약|예약완료|예약확정|확정|재실|투숙|투숙중|입실|체크인|퇴실|체크아웃|check[\s-]?in|check[\s-]?out|reserved|confirmed)$/i.test(String(t || "").trim());
  // 「확인 못 함」(예약표에서 칸이 나뉜 예약) — 까닭마다 직원이 할 일
  const UNK_FIX = { unread: "예약표 다음 달 칸을 눈으로 확인(다음 달 자료가 OPS에 없음)", nono: "예약표에서 나뉜 칸마다 메모에 같은 예약번호 적기", numck: "예약표 1일 칸 메모의 예약번호를 윙스 번호로 고치기(다른 예약이면 그 칸 확인)" };
  const W_TXT = { live: "예약", cancel: "취소", noshow: "노쇼" };
  const L_TXT = { future: "예정", stay: "투숙", out: "퇴실", noshow: "노쇼", gone: "예약표에서 사라짐" };
  const wGone = s => s === "cancel" || s === "noshow";
  const lGone = s => s === "gone" || s === "noshow";

  // 플랫폼 글자 맞추기: 아는 채널만 비교(둘 다 알 때만 — 표기 차이로 거짓 불일치가 나지 않게)
  const CH = [["agoda", /아고다|agoda/i], ["booking", /부킹|booking/i], ["expedia", /익스피디아|expedia|hotels\.com/i], ["airbnb", /에어비앤비|비엔비|airbnb/i],
    ["trip", /씨트립|트립닷컴|trip\.com|ctrip|트립/i], ["yanolja", /야놀자|yanolja/i], ["yeogi", /여기어때|yeogi/i], ["naver", /네이버|naver/i]];
  const chan = t => { const s = String(t || ""); const x = CH.find(([, re]) => re.test(s)); return x ? x[0] : ""; };

  // ---- 윙스 「OTA번호」(플랫폼 예약번호) — sdb readWings가 읽지 않는 칸. 쓰는 곳: settle/db.html · 16칸 연락처 짝(db-calc) · 커맨드 센터 「오늘 입실」(js/app.js)
  const norm = v => String(v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const H_RES = ["예약번호", "Rsvn No", "RsvnNo", "Rsvn No."], H_OTA = ["OTA번호", "OTA No", "OTA No.", "OTA 번호", "OTA예약번호", "채널예약번호", "외부예약번호", "OtaNo"];
  // 날짜 칸 읽기 — sdb isoOf와 같은 규칙(엔진이 밖에 내놓지 않아 같은 글을 옮김, 시험이 readWings와 대조)
  function isoCell(v) {
    const p = n => String(n).padStart(2, "0");
    if (v === null || v === undefined || v === "") return null;
    if (typeof v === "number" && v > 2e4 && v < 8e4) return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 864e5).toISOString().slice(0, 10);
    if (Object.prototype.toString.call(v) === "[object Date]") return v.getFullYear() + "-" + p(v.getMonth() + 1) + "-" + p(v.getDate());
    const s = String(v).trim(), m = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/); if (m) return `${m[1]}-${p(m[2])}-${p(m[3])}`;
    const e = s.match(/^(\d{1,2})[\s-]+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[\s-]+(\d{4})/i);
    return e ? `${e[3]}-${p("janfebmaraprmayjunjulaugsepoctnovdec".indexOf(e[2].toLowerCase()) / 3 + 1)}-${p(e[1])}` : null;
  }
  // 객실 칸에 방이 여러 개("3307, 3507" → readWings가 "33073507"로 이어 붙임) = 호수 꼴(3~4자리)이 아님
  const multiRoom = w => !/^\d{3,4}$/.test(String(+w.room || w.room || ""));
  // 윙스 파일 → { has(칸 있음), map: 윙스 예약번호(norm) → OTA번호 글자 그대로 }
  function otaMap(wb, X) {
    X = X || G.XLSX;
    const out = { has: false, map: new Map() };
    try {
      const ws = wb.Sheets[wb.SheetNames[0]], aoa = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });   // raw: true — 숫자 칸의 12자리 넘는 OTA번호가 보이는 글자("1.23457E+11")로 읽히지 않게(독립 검수 12/22). readWings도 raw: true
      const t = v => (v == null ? "" : typeof v === "number" ? (Number.isInteger(v) && Math.abs(v) < 1e21 ? v.toFixed(0) : String(v)) : String(v)).trim(), hk = v => t(v).replace(/\s+/g, "").toLowerCase();
      const R0 = H_RES.map(hk), O0 = H_OTA.map(hk);
      for (let i = 0; i < Math.min(aoa.length, 15); i++) {
        const r = (aoa[i] || []).map(hk), cr = r.findIndex(x => R0.includes(x)), co = r.findIndex(x => O0.includes(x));
        if (cr < 0) continue;
        out.sts = r.some(x => x === "상태" || x === "sts");   // readWings가 읽는 상태 칸이 있는가(없으면 취소를 알 수 없음)
        // [2026-12-23 재검수 C10] readWings(원본 그대로)는 객실 · 날짜 · 예약번호 중 하나라도 없는 줄을 말없이 뺀다 → 같은 조건으로 뺀 줄을 까닭과 함께 모은다(lost). 손님 이름은 담지 않음
        const at = ns => r.findIndex(x => ns.map(hk).includes(x)), cs = at(["상태", "Sts"]), cm = at(["객실번호", "Room No"]), ca = at(["입실일자", "Arr Date"]), cd = at(["퇴실일자", "Dep Date"]);
        out.lost = []; out.total = 0; out.rawRoom = new Map();
        aoa.slice(i + 1).forEach(x => { x = x || [];
          const no = t(x[cr]), room = t(x[cm]), ci = isoCell(x[ca]), cod = isoCell(x[cd]), dig = /\d/.test(room);
          if (!no && !(dig && (ci || cod))) return;   // 빈 줄 · 합계 줄
          out.total++; if (no && dig) out.rawRoom.set(norm(no) + "|" + room.replace(/\D/g, ""), room);
          const why = !ci || !cod ? "date" : !no ? "resno" : !dig ? "room" : ""; if (!why) return;
          out.lost.push({ why, no, room, ci: ci || "", co: cod || "", dateRaw: why === "date" ? [t(x[ca]) || "(빈칸)", t(x[cd]) || "(빈칸)"].join(" ~ ") : "", status: cs >= 0 ? t(x[cs]) : "" });
        });
        if (co < 0) return out;
        out.has = true;
        aoa.slice(i + 1).forEach(x => { const k = norm((x || [])[cr]), o = t((x || [])[co]); if (k && o && !out.map.has(k)) out.map.set(k, o); });
        return out;
      }
    } catch (e) {}
    return out;
  }
  // readWings 줄마다 .ota(글자 그대로, 없으면 "")를 붙인다. 돌려줌 = { has, n(OTA번호 있는 줄) }
  function addOta(rows, wb, X) {
    const m = otaMap(wb, X); let n = 0;
    (rows || []).forEach(w => { w.ota = m.map.get(norm(w.resNo)) || ""; if (w.ota) n++; w.noSts = m.sts === false; if (m.rawRoom && multiRoom(w)) w.roomRaw = m.rawRoom.get(norm(w.resNo) + "|" + w.wingsRoom) || w.wingsRoom; });
    markShared(rows);
    return { has: m.has, n, rows: (rows || []).length, total: m.total == null ? (rows || []).length : m.total, lost: m.lost || [] };
  }
  // OTA번호 → 맞출 열쇠들(전체 + 6자리 넘는 조각 — 윙스 접미번호 "-1" 등은 버림, 옛 야간 검수 na/와 같은 규칙)
//   2026-12-25(Ops 11기 실제 파일 대조): 「번호-번호-호텔코드」 꼴(웹베즈)은 마지막 조각이 모든 예약에 같다 → 열쇠로 쓰지 않는다(다른 손님과 짝이 됨).
  //     세 조각 이상이면 마지막 조각, 그 밖에는 파일 안에서 번호가 다른 예약들이 같이 가진 조각(skip, markShared)을 뺀다. 뺀 줄은 이어 붙인 전체도 끝자리가 같아 열쇠에서 뺀다
  const segs = v => String(v || "").split(/[-_\s/]+/).map(norm).filter(Boolean);
  const otaKeys = (v, skip) => {
    const f = norm(v); if (!f) return [];
    const S = segs(v), all = S.filter(p => p.length >= 6 && p !== f), cut = S.length >= 3 ? S[S.length - 1] : "";
    const keep = all.filter((p, i) => !(skip && skip.has(p)) && !(cut && p === cut && all.indexOf(p) > 0));
    return keep.length && (cut || keep.length < all.length) ? keep : (keep.length ? keep : all).concat([f]);
  };
  // 줄마다 .otaSkip = 여러 예약이 같이 가진 조각. 맨 앞 번호가 서로 다른 예약에 함께 나오고 자기 맨 앞 번호가 아닌 조각만(한 예약의 방 번호 "-1" · "-2"는 앞 번호가 같아 그대로)
  function markShared(rows) {
    const by = new Map(), P = (rows || []).filter(w => w && w.ota).map(w => { const p = segs(w.ota).filter(x => x.length >= 6), first = p.find(x => /\d/.test(x)) || p[0]; return { w, p, first }; });
    P.forEach(({ p, first }) => p.forEach(x => { if (!by.has(x)) by.set(x, new Set()); by.get(x).add(first); }));
    P.forEach(({ w, p, first }) => { const s = p.filter(x => x !== first && by.get(x).size > 1); if (s.length) w.otaSkip = new Set([...(w.otaSkip || []), ...s]); });
  }
  // 한 윙스 줄의 비교 번호 = OTA번호(있으면) · 없으면 윙스 자체 번호. 16칸 짝 · 오늘 입실 대조도 이것 하나를 쓴다(원칙 4)
  const resKeysOf = w => { const ks = w && w.ota ? otaKeys(w.ota, w.otaSkip) : []; return ks.length ? ks : (w && norm(w.resNo) ? [norm(w.resNo)] : []); };
  const resShow = w => w && w.ota ? String(w.ota).trim() : w && w.resNo ? "윙스 " + String(w.resNo).trim() : "";

  // 목록 줄 { room, ci, out, nights, platform, state, sheetPos, resLast4, resKey?, name?, src } · WINGS 줄(sdb readWings) { resNo, status, dong, room, wingsRoom, name, ci, co, partner }
  function compare(wings, list, opts) {
    opts = opts || {}; markShared(wings);
    // 2026-12-21(대표 지적 "807 윙스보니. 있고 시트도있는데 왜뜰까", Ops 11기 전달): WINGS 객실 칸에 방이 여러 개("3307, 3507")거나 배정 전이면
    //   sdb readWings가 숫자를 이어 붙여 "33073507"처럼 읽는다(sdb.js는 원본 그대로라 여기서 막음) → 호수 꼴(3~4자리)이 아니면 호수로 쓰지 않는다(결정 284 문구 "윙스 배정 전")
    const W = (wings || []).map((w, i) => { const no = String(+w.room || w.room || ""), bad = !/^\d{3,4}$/.test(no);
      const ks = resKeysOf(w).map(key4).filter(Boolean);
      return { i, w, dong: bad ? "" : w.dong, no: bad ? "" : no, bad, ci: w.ci, co: w.co, k4: ks[0] || "", k4s: ks, byOta: !!w.ota, st: wState(w.status), ch: chan(w.partner) }; });
    const same = (w, l) => !!(l.k4 && w.k4s.includes(l.k4));
    const stat = { ota: 0, wings: 0, room: 0 };   // 짝 맞춘 근거: OTA번호 같음 · 윙스 자체 번호 같음 · 번호는 다르거나 없고 방 · 입실일만
    const wRoom = w => w.bad ? "윙스 객실 배정 전" : roomTxt(w.dong, w.no);
    const L = (list || []).map((g, i) => { const r = splitRoom(g.room); return { i, g, dong: r.dong, no: r.no, ci: g.ci, co: g.out, k4: g.resLast4 || key4(g.resKey), st: g.state, ch: chan(g.platform) }; });
    const usedL = new Set(), pairs = [], loneW = [];
    // 예약표 칸(정산 연동 자료) — 있으면 목록에서 생긴 거짓 경고를 거른다. sheetFrom ~ sheetTo = 그 자료가 덮는 입실일
    const SH = new Map(); (opts.sheet || []).forEach(b => SH.set(b.room + "|" + b.ci, b));
    const shOn = !!(opts.sheet && opts.sheet.length), inSh = ci => shOn && (!opts.sheetFrom || ci >= opts.sheetFrom) && (!opts.sheetTo || ci <= opts.sheetTo);
    const shOf = (dong, no, ci) => SH.get((dong || "main") + "-" + no + "|" + ci) || (!dong ? SH.get("annex-" + no + "|" + ci) : null);
    // 달을 걸친 예약(2026-12-25): 예약표 칸 기준 박수를 윙스와 맞춘다 → "same" | "diff" | "unread"(이어질 달 자료 없음) | "nono"(다음 달 칸에 번호가 없어 이을 수 없음)
    //   윙스도 두 줄로 나눠 적었으면(같은 방 · 같은 번호 · 이어지는 날짜) 끝까지 이어서 본다
    const wEnd = w => { let co = w.co; for (let i = 0; i < 24; i++) { const n = W.find(x => !x.bad && !wGone(x.st) && x.no === w.no && x.dong === w.dong && x.ci === co && x.k4s.some(k => w.k4s.includes(k))); if (!n || n.co <= co) break; co = n.co; } return co; };
    const spanOf = (w, l, s) => {
      const end = s.end || s.co;
      if (w.co === end) return s.open === "unread" && !lGone(l.st) && l.co > end ? "unread" : "same";
      // 1일 칸의 번호만 다름(취소 뒤 다시 예약해 옛 번호가 남은 칸): 윙스 · 목록 퇴실이 모두 뒤 칸 끝과 같고 1일에 따로 든 윙스 예약이 없으면 박수는 맞고 번호만 확인. 그 칸 메모에 윙스 번호가 있으면 같은 예약
      if (s.alt && w.co === s.alt.co && l.co === w.co && !W.some(x => !x.bad && !wGone(x.st) && x.no === w.no && x.dong === w.dong && x.ci === s.alt.ci)) return memoAt(w, s.room, s.alt.ci, s.alt.co) ? "same" : "numck";
      if (w.co > end) return s.open === "unread" ? "unread" : s.open === "nono" && l.co === w.co ? "nono" : "diff";   // 번호가 없어 못 잇는데 목록 퇴실은 윙스와 같음 = 맞음도 틀림도 아님. 목록도 다르면 그대로 틀림
      return end !== s.co && wEnd(w) === end ? "same" : "diff";
    };
    const unk = [];   // 「확인 못 함」 줄
    let quiet = 0;   // 거른 거짓 경고 수(화면 한 줄 안내용)
    // ① 동 · 객실 · 입실일
    const byRC = new Map();
    L.forEach(l => { const k = l.no + "|" + l.ci; if (!byRC.has(k)) byRC.set(k, []); byRC.get(k).push(l); });
    const rest = [];
    // 같은 방 · 동에서 WINGS 예약 기간을 덮는 살아 있는 예약표 줄 — 예약표 연동은 같은 손님 연박을 한 줄로 합친다(808 · 1406 · 1609, 2026-12-21 운영 확인)
    //   2026-12-22 이중점검 #10: 양쪽 번호가 있고(윙스 OTA번호 · 목록 번호) 다르면 같은 예약이 아니다 → 덮음으로 보지 않고 「같은 방 겹침」(overlap)으로 남김
    //   2026-12-25: 예약표 메모에 윙스 자체 번호를 적은 예약도 있다(익스피디아 일부) → 목록 번호가 그 줄의 자체 번호 · OTA번호 전체와 같으면 같은 예약
    const ownNo = (w, l) => { const k = norm(l.g.resKey); return k ? k === norm(w.w.resNo) || k === norm(w.w.ota) : !!l.k4 && l.k4 === key4(w.w.resNo); };
    const numDiff = (w, l) => !!(w.byOta && l.k4 && !same(w, l) && !ownNo(w, l));
    const coverAll = w => w.bad ? [] : L.filter(l => !lGone(l.st) && l.no === w.no && (!l.dong || !w.dong || l.dong === w.dong) && l.ci <= w.ci && w.co <= l.co && l.ci !== w.ci);
    const overlap = [];
    //   연장을 새 예약번호로 받은 손님(예약표는 한 줄로 이어 적고 메모에 두 번호, 윙스는 두 예약) = 덮음 — 그 방 그 기간 예약표 칸 메모에 윙스 번호가 있으면(opts.memoHas, Ops 11기 2026-12-22)
    const memoAt = (w, room, from, to) => !!(opts.memoHas && opts.memoHas(room, from, to, [...new Set(resKeysOf(w.w).concat(w.w.ota ? [norm(w.w.ota)] : []))]));
    const inMemo = (w, l) => memoAt(w, (l.dong || w.dong || "main") + "-" + w.no, l.ci, l.co);
    const cover = w => { const all = coverAll(w), ok = all.find(l => !numDiff(w, l) || inMemo(w, l)); if (!ok && all.length) overlap.push([w, all[0]]); return ok || null; };
    const covered = [];
    W.forEach(w => {
      if (w.bad) { rest.push(w); return; }
      const c = (byRC.get(w.no + "|" + w.ci) || []).filter(l => !usedL.has(l.i) && (!l.dong || !w.dong || l.dong === w.dong))
        .sort((a, b) => (lGone(a.st) ? 1 : 0) - (lGone(b.st) ? 1 : 0));   // 같은 방 · 입실일이면 살아 있는 줄 먼저
      let hit = c.find(l => same(w, l) && !lGone(l.st)) || c.find(l => !lGone(l.st)) || c.find(l => same(w, l)) || c[0];
      if (hit && lGone(hit.st) && !wGone(w.st)) { const n0 = overlap.length, cv = cover(w); overlap.length = n0; if (cv) { usedL.add(hit.i); usedL.add(cv.i); covered.push([w, cv]); return; } }   // 사라진 줄 대신 연박 줄(번호 다른 겹침은 사라진 줄과 짝으로 그대로 봄)
      if (hit) { usedL.add(hit.i); pairs.push([w, hit]); } else rest.push(w);
    });
    // ② 예약번호 뒤 4자리 + 입실일 ±7일(룸체인지 · 날짜 변경). 윙스 객실 배정 전 · 여러 객실 줄은 같은 예약번호 줄을 모두 가져간다
    rest.forEach(w => {
      const cand = w.k4s.length ? L.filter(l => !usedL.has(l.i) && same(w, l) && Math.abs(dayN(l.ci) - dayN(w.ci)) <= 7)
        .sort((a, b) => (lGone(a.st) ? 1 : 0) - (lGone(b.st) ? 1 : 0) || Math.abs(dayN(a.ci) - dayN(w.ci)) - Math.abs(dayN(b.ci) - dayN(w.ci))) : [];
      const hit = cand[0];
      if (hit) { usedL.add(hit.i); pairs.push([w, hit]); if (w.bad) cand.slice(1).filter(l => l.ci === hit.ci).forEach(l => usedL.add(l.i)); return; }
      const n0 = overlap.length, cv = cover(w);   // ③ 연박으로 합쳐진 줄이 덮음 → 같은 예약으로 봄(문제 아님). 번호가 다르면 overlap(아래 「예약번호」 줄)
      if (cv) { usedL.add(cv.i); covered.push([w, cv]); } else if (overlap.length === n0) loneW.push(w);
    });

    const probs = [];
    const lNo = l => l && l.g.resKey && !opts.short ? String(l.g.resKey) : l && l.k4 ? "…" + l.k4 : "";   // 예약표 쪽 = 상세 등급만 전체(guest_recon full), 그 밖은 끝 4자리
    const wShow = w => opts.short ? (w.k4 ? "…" + w.k4 : "") : resShow(w.w);   // opts.short = 커맨드 센터 「오늘 입실」(끝 4자리만, 결정 453은 DB 명단 화면만)
    const fixOf = l => l && l.g.sheetPos ? "예약표 " + l.g.sheetPos + "행" : "예약표 · 확인 필요";
    // 짝 맞은 줄: 다른 칸마다 한 줄(시트 값 ← WINGS 값). 묶음 = 처음 다른 칸
    pairs.forEach(([w, l]) => {
      if (same(w, l)) stat[w.byOta ? "ota" : "wings"]++; else stat.room++;
      const lines = [];
      if (l.ci !== w.ci) lines.push({ f: "입실일", s: md(l.ci), w: md(w.ci), kind: 1 });
      const sb = !w.bad && inSh(w.ci) ? shOf(w.dong, w.no, w.ci) : null, sj = sb ? spanOf(w, l, sb) : "", un = sj === "unread" || sj === "nono" || sj === "numck";   // 그 방 · 입실일의 예약표 칸(달을 걸치면 이은 것)
      const sc = l.ci === w.ci ? sb : null, lco = sc ? sc.end || sc.co : l.co;   // 예약표 칸이 있으면 그 칸의 퇴실(목록은 연박을 합쳐 길 수 있음)
      const ln = nights(l.ci, lco), wn = nights(w.ci, w.co);
      if (un && !wGone(w.st)) unk.push({ why: sj, room: roomTxt(w.dong, w.no), ci: w.ci, wNo: wShow(w), s: nights(sb.ci, sb.end || sb.co), w: wn, text: sj === "numck" ? `${md(sb.alt.ci)} 칸 메모의 예약번호가 윙스와 다름(박수 ${wn}박은 맞음)` : `칸이 나뉜 예약 박수 확인 못 함(예약표 ${nights(sb.ci, sb.end || sb.co)}박까지 · 윙스 ${wn}박)`, fix: UNK_FIX[sj], wi: w.i, li: l.i });
      if (sc && (sj === "same" || un)) { /* 박수 맞음(이은 칸) · 확인 못 함은 틀린 줄로 세지 않음 */ }
      else if (ln !== wn) lines.push({ f: "박수", s: ln + "박", w: wn + "박", kind: 1 });
      else if (lco !== w.co) lines.push({ f: "퇴실일", s: md(lco), w: md(w.co), kind: 1 });
      if (!w.bad && (l.no !== w.no || (l.dong && w.dong && l.dong !== w.dong))) lines.push({ f: "호수", s: roomTxt(l.dong || w.dong, l.no), w: roomTxt(w.dong, w.no), kind: 2 });
      if (wGone(w.st) !== lGone(l.st)) lines.push({ f: "상태", s: L_TXT[l.st] || l.st, w: W_TXT[w.st], kind: 3 });
      if (l.ch && w.ch && l.ch !== w.ch) lines.push({ f: "플랫폼", s: l.g.platform, w: w.w.partner, kind: 4 });
      // 2026-12-22 이중점검 #9: 같은 방 · 입실일이라도 양쪽 번호가 있고(윙스 OTA번호 · 목록 번호) 다르면 「예약번호 다름」 — 윙스 자체 번호만 있는 줄은 보지 않음(OTA번호와 꼴이 달라 거짓 경고)
      //   그 방 · 그 기간 예약표 칸 메모에 윙스 번호가 있으면(맨 앞이 아닌 줄에 적힘 — 웹베즈) 다름이 아님(2026-12-25)
      if (numDiff(w, l) && !memoAt(w, (l.dong || w.dong || "main") + "-" + l.no, w.ci, w.co)) lines.push({ f: "예약번호", s: lNo(l), w: wShow(w), kind: 5 });
      // 예약표 칸에 WINGS와 같은 방 · 입실일 · 퇴실일 예약이 따로 있으면 날짜 · 박수 · 사라짐 차이는 목록 쪽 모양 차이(연박 합침 · 늦은 반영)
      if (!lines.length) { if (sc && !un && l.co !== lco) quiet++; return; }   // 목록만 연박을 합쳐 길었던 줄 = 거른 것으로 셈
      if (sb && (sj === "same" || un)) { const n0 = lines.length; for (let j = lines.length - 1; j >= 0; j--) if (lines[j].kind === 1 || (lines[j].kind === 3 && !wGone(w.st))) lines.splice(j, 1); if (n0 !== lines.length && !lines.length && !un) quiet++; }
      if (!lines.length) return;
      probs.push({ kind: Math.min(...lines.map(x => x.kind)), room: w.bad ? roomTxt(l.dong, l.no) : roomTxt(w.dong, w.no), ci: w.ci, last4: w.k4 || l.k4, wNo: wShow(w), lNo: lNo(l), numSame: same(w, l), lines, fix: fixOf(l),
        id: ["p", w.dong, w.no, w.ci, w.k4].join("|"), wi: w.i, li: l.i, roomId: l.g.room });
    });
    // WINGS엔 있는데 예약표(목록)에 없음 — WINGS에서 취소 · 노쇼인 줄은 빼고
    //   OPS 손님 목록은 예약표 칸 메모에 손님 정보(이름 · 예약번호 · 연락처)가 있는 칸만 받는다(예약표 연동 guestRows) — 메모가 빈 칸은 예약표에 있어도 여기 "없음"으로 나온다
    loneW.filter(w => !wGone(w.st)).filter(w => { if (!w.bad && inSh(w.ci) && shOf(w.dong, w.no, w.ci)) { quiet++; return false; } return true; }).forEach(w => probs.push({ kind: 0, room: wRoom(w), ci: w.ci, last4: w.k4, wNo: wShow(w), lNo: "",
      lines: [{ f: "", s: "OPS 손님 목록에 없음", w: "WINGS 있음" }], fix: w.bad ? "윙스 객실 배정 · 예약표 확인" : "예약표에 있으면 그 칸 메모에 이름 · 예약번호 적기(없으면 예약표에 적기)", id: ["w", w.dong, w.no, w.ci, w.k4].join("|"), wi: w.i, li: -1, roomId: "" }));
    // 예약표엔 있는데 WINGS에 없음 — WINGS 파일 입실일 범위 안 · 예약표에서 사라짐 · 노쇼가 아닌 줄만
    const ws = W.map(w => w.ci).sort(), lo = ws[0], hi = ws[ws.length - 1];
    //   달을 걸친 예약의 뒤쪽 칸이 목록에 따로 있는 줄은, 앞 칸과 짝 맞은 윙스 예약이 그 기간을 덮으면 같은 예약(2026-12-25)
    const tail = l => { const x = inSh(l.ci) ? shOf(l.dong, l.no, l.ci) : null; return !!(x && x.head && W.some(w => !w.bad && !wGone(w.st) && w.no === l.no && (!l.dong || w.dong === l.dong) && w.ci === x.head && w.co >= l.co)); };
    if (lo) L.filter(l => !usedL.has(l.i) && !lGone(l.st) && l.ci >= lo && l.ci <= hi && !tail(l)).forEach(l => probs.push({ kind: 0, room: roomTxt(l.dong, l.no), ci: l.ci, last4: l.k4, wNo: "", lNo: lNo(l),
      lines: [{ f: "", s: "예약표 있음", w: "WINGS 없음" }], fix: "확인 필요(WINGS 반영 · 취소 여부)", id: ["l", l.dong, l.no, l.ci, l.k4].join("|"), wi: -1, li: l.i, roomId: l.g.room }));

    // 같은 방 겹침(#10): 목록의 긴 연박 줄 안에 번호가 다른 윙스 예약 — 같은 방에 두 예약이 겹침 또는 예약표 배정 · 번호 잘못
    overlap.filter(([w]) => !wGone(w.st)).forEach(([w, l]) => probs.push({ kind: 5, room: roomTxt(w.dong, w.no), ci: w.ci, last4: w.k4, wNo: wShow(w), lNo: lNo(l), numSame: false,
      lines: [{ f: "같은 방 겹침", s: md(l.ci) + "~" + md(l.co) + " " + lNo(l), w: md(w.ci) + "~" + md(w.co) + " " + wShow(w), kind: 5 }],
      fix: fixOf(l) + " — 이 방 이 기간 배정 확인(연장 손님이면 그 칸 메모에 윙스 번호 적기)", id: ["o", w.dong, w.no, w.ci, w.k4].join("|"), wi: w.i, li: l.i, roomId: l.g.room }));
    probs.sort((a, b) => a.kind - b.kind || (a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : 0) || (a.room < b.room ? -1 : 1));
    const counts = KIND.map((name, k) => ({ name, n: probs.filter(p => p.kind === k).length })).filter(x => x.n);
    const wLive = W.filter(w => !wGone(w.st)).length;
    return { probs, unk, counts, nW: W.length, nWLive: wLive, nCovered: covered.length, nQuiet: quiet, sheetUsed: shOn, nL: L.filter(l => !lGone(l.st) && lo && l.ci >= lo && l.ci <= hi).length, nPairs: pairs.length, stat, nOtaRows: W.filter(w => w.byOta).length, from: lo || "", to: hi || "" };
  }

  // 서버 guest_recon은 한 번에 입실일 62일까지 → 나눠 부른다. 앞뒤 7일은 ② 맞추기(날짜 바뀜)용
  function chunks(from, to, max) {
    max = max || 62;
    if (!from || !to) return [];
    const out = []; let a = addDays(from, -7); const z = addDays(to, 7);
    while (a <= z) { const b = addDays(a, max) < z ? addDays(a, max) : z; out.push([a, b]); a = addDays(b, 1); }
    return out;
  }
  // 2026-12-21(대표 "내가 몰땐 오류가 그 이상으로 잡힌거 같아서", Ops 11기 전달): OPS 손님 목록은 예약표를 그대로 옮긴 것이 아니다
  //   (오늘 + 7일까지만 · 메모에 손님 정보가 있는 칸만 · 같은 손님 연박은 한 줄). 그래서 예약표 칸을 하나씩 옮긴 정산 연동 자료(settle_sheet_month nights, 0072)로
  //   "예약표에 정말 있나 · 날짜가 정말 다른가"를 한 번 더 본다. 손님 값은 없다(방 · 입실일 · 박수만).
  //   2026-12-25 달을 걸친 예약(Ops 11기 전달 대표 지적): 예약표는 달이 바뀌면 한 예약을 두 칸(두 달 탭)으로 나눠 적는다 → 말일에 끝난 칸과 다음 달 1일에 시작하는 같은 방 칸이
  //   **같은 예약번호(뒤섞은 값)**면 한 예약으로 잇는다(end = 이은 퇴실, 뒤쪽 칸 head = 맨 앞 칸 입실). 번호가 없거나 다르면 잇지 않는다. 같은 달 안에서 나눠 적은 칸도 같은 번호면 같은 규칙.
  //   open = 이어지는지 알 수 없음: "unread"(다음 달 자료 없음) · "nono"(바로 이어지는 칸이 있는데 어느 한쪽 번호가 없음)
  //   parts = [{ym, bld, payload}] → [{ room:"main-807", ci, co, tok, end, open?, head?, alt? }] · alt = 1일에 이어지지만 번호가 다른 칸(잇지 않음)
  function sheetBookings(parts) {
    const by = new Map(), read = new Set();
    (parts || []).forEach(p => (p.payload && p.payload.nights || []).forEach(n => {
      if (n[2] !== "sold" && n[2] !== "comp") return;   // 2026-12-22 이중점검 #11: 유상 · 무상 칸만 예약 — 하드블럭(hb) · 고장(ooo, 객실보수) 칸은 예약으로 세지 않음
      const raw = String(n[1] || ""), annex = p.bld === "annex", no = annex ? String(+raw.slice(1)) : String(+raw);
      const ci = String(n[6] || n[0]).slice(0, 10), nn = Math.max(1, +n[7] || 1), k = (annex ? "annex-" : "main-") + no + "|" + ci;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(ci) || !/^\d{3,4}$/.test(no)) return;
      read.add((annex ? "annex" : "main") + "|" + String(n[0]).slice(0, 7));   // 예약 칸이 하나라도 있는 달만 읽은 것으로 봄(빈 묶음 = 못 읽음)
      if (!by.has(k)) by.set(k, { room: (annex ? "annex-" : "main-") + no, ci, co: addDays(ci, nn), tok: String(n[8] || ""), amt: +n[3] || 0 });
    }));
    const all = [...by.values()].sort((a, b) => (a.ci < b.ci ? 1 : a.ci > b.ci ? -1 : 0));   // 늦은 칸부터 — 앞 칸이 뒤에서 이미 이은 끝을 물려받음
    all.forEach(s => {
      s.end = s.co; const mon = s.co.slice(8) === "01", n = by.get(s.room + "|" + s.co);   // mon = 달 끝에서 나뉨
      if (!n) { if (mon && !read.has(s.room.split("-")[0] + "|" + s.co.slice(0, 7))) s.open = "unread"; return; }
      if (!s.tok || !n.tok) { if (mon || (!s.amt && !n.amt)) s.open = "nono"; return; }   // 달 안에서는 금액 없이 글자로 하루씩 적은 칸만(금액 있는 칸은 칸 하나 = 예약 하나)
      if (s.tok === n.tok) { s.end = n.end; if (n.open) s.open = n.open; if (n.alt) s.alt = n.alt; n.prev = s; }
      else if (mon) s.alt = { ci: n.ci, co: n.end };
    });
    all.forEach(s => { let h = s; while (h.prev) h = h.prev; if (h !== s) s.head = h.ci; });
    all.forEach(s => { delete s.prev; });
    return all.reverse();
  }
  // 예약표 칸을 읽을 달: base = 윙스 입실 달 전부, more = 달을 걸친 예약을 이으려고 더 읽을 달(가장 늦은 퇴실 달까지). 합쳐 max달까지
  function monthsFor(wings, max) {
    max = max || 14;
    const ci = (wings || []).map(w => w.ci).sort(), last = (wings || []).filter(w => !wGone(wState(w.status))).map(w => w.co).sort().pop() || "";
    const next = m => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 7), base = [], more = [];
    if (!ci.length) return { base, more };
    let m = ci[0].slice(0, 7); const to = ci[ci.length - 1].slice(0, 7);
    for (; m <= to && base.length < max; m = next(m)) base.push(m);
    if (m > to) for (; m <= last.slice(0, 7) && base.length + more.length < max; m = next(m)) more.push(m);
    return { base, more };
  }
  // 예약표 칸 메모 안 예약번호 찾기(정산 연동 자료 · 열쇠 salt — 원문 없이 같은 열쇠로 뒤섞은 값끼리 비교, settle/sheet-sync.js와 같은 꼴)
  //   parts = [{ym, bld, payload}], SS = SettleSync → memoHas("main-808", 칸 시작일, 끝(제외), [번호 norm…]) — 그 방 그 기간 칸의 메모 낱말 · 칸 번호 중 하나라도 같으면 true
  function memoIndex(parts, salt, SS) {
    if (!SS || !salt || !parts || !parts.length) return null;
    const mac = SS.hmacFn(salt), H = {}, h = (t, v) => { const k = t + "|" + v; return H[k] || (H[k] = SS.tk(mac, t, v)); };
    const byRoom = new Map(), rmap = {};
    parts.forEach(p => {
      const P = p.payload || {}; Object.assign(rmap, P.rmap || {});
      const memo = P.memo || {}, annex = p.bld === "annex";
      (P.cells || []).forEach(c => {
        const raw = String(c[1] || ""), no = annex ? String(+raw.slice(1)) : String(+raw), key = (annex ? "annex-" : "main-") + no, M = c[7] ? memo[c[7]] : null;
        const toks = M ? (P.tk && SS.unpack ? SS.unpack(M, P.tk) : M.t || "") : "";
        if (!byRoom.has(key)) byRoom.set(key, []);
        byRoom.get(key).push({ d: String(c[0]).slice(0, 10), toks, rt: c[4] || "" });
      });
    });
    return (room, from, to, keys) => {
      const cs = (byRoom.get(room) || []).filter(c => c.d >= from && c.d < to); if (!cs.length || !keys || !keys.length) return false;
      return keys.filter(Boolean).some(k => { const kt = h("K", k), rt = rmap[h("R", k)];
        return cs.some(c => (rt && c.rt === rt) || (() => { for (let i = 0; i + 9 <= c.toks.length; i += 9) if (c.toks.slice(i, i + 9) === kt) return true; return false; })()); });
    };
  }
  const kindName = k => KIND[k];
  G.SettleDbRecon = { compare, memoIndex, otaMap, addOta, otaKeys, resKeysOf, resShow, chunks, sheetBookings, monthsFor, kindName, wState, wKnown, multiRoom, chan, splitRoom, roomTxt, md, UNK_FIX, W_TXT, L_TXT, BN };
})(typeof window !== "undefined" ? window : globalThis);

;
/* 윙스 검수 → 사람 확인 → 예약표 고치기 · 자동 테트리스(대표 지시 2027-01-01 "중간에 사람 확인 필요 만 넣어서 확인 다 되면 자동 테트리스 진행", 실험 사본에서만). 설계 docs/윙스검수-자동테트리스-설계.md
   순수 함수 — 시트를 직접 부르지 않는다. 읽은 것(Sheets API spreadsheets.get)을 받아 쓸 것(batchUpdate 요청)을 돌려준다. 방 찾기 · 연쇄 이동은 js/tetris.js, 윙스 짝 맞추기는 settle/db-recon.js 그대로.
   아직 입실하지 않은 예약만 고친다. 묵는 중 · 고정 메모 · 분홍 칸 · 표기 칸(UHC · VIP …)은 움직이지 않는다 */
(function (G) {
  "use strict";
  const OPS = G.OPS = G.OPS || {};
  const day = s => Math.round(Date.parse(s + "T00:00:00Z") / 864e5), iso = n => new Date(n * 864e5).toISOString().slice(0, 10), serIso = n => iso(Math.round(n) - 25569);
  const norm = v => String(v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const FREE = /^(none|miss|lv\s*조정)$/i, FIX = /고정|고층|저층|(객실|방)\s*(이동|변경)|(이동|변경)\s*불가/;
  const MARK = "테트리스", GREEN = { style: "SOLID_THICK", color: { red: 0.22, green: 1, blue: 0.08 } }, THIN = { style: "SOLID", color: {} };
  const hash = t => { let h = 2166136261, g = 5381; for (let i = 0; i < t.length; i++) { h = Math.imul(h ^ t.charCodeAt(i), 16777619) >>> 0; g = (Math.imul(g, 33) + t.charCodeAt(i)) >>> 0; } return h.toString(36) + g.toString(36); };
  const rgb = b => b ? [b.red || 0, b.green || 0, b.blue || 0].map(x => Math.round(x * 255)).join() : "255,255,255", PINK = { "244,204,204": 1 };
  const valOf = v => { const u = v && v.userEnteredValue; return !u ? null : "numberValue" in u ? u.numberValue : "stringValue" in u ? u.stringValue : "formulaValue" in u ? "\u0001" + u.formulaValue : "boolValue" in u ? u.boolValue : null; };

  // ---------- 1. 읽기 ----------
  // sh = spreadsheets.get의 sheets[] 하나(merges · data[].rowData). opt = { guestOf, chan, bld } → guestOf = OPS.SeochoCT().guestOf(메모에서 번호 · 이름)
  function read(sh, opt) {
    const at = {}, own = {}, hid = {}, rows = [], X = { id: sh.properties && sh.properties.sheetId, title: (sh.properties || {}).title || "", bld: opt.bld || (/신관/.test((sh.properties || {}).title) ? "annex" : "main"), at, own, rows, segs: [], col: {}, date: {}, holes: {}, tpl: {} };
    (sh.data || []).forEach(d => { const r0 = d.startRow || 0, c0 = d.startColumn || 0; (d.rowMetadata || []).forEach((m, i) => { if (m.hiddenByUser) hid[r0 + i] = 1; }); (d.rowData || []).forEach((r, i) => (r.values || []).forEach((v, j) => { at[(r0 + i) + "," + (c0 + j)] = v; })); });
    (sh.merges || []).forEach(m => { if (m.endRowIndex - m.startRowIndex === 1) for (let c = m.startColumnIndex; c < m.endColumnIndex; c++) own[m.startRowIndex + "," + c] = [m.startColumnIndex, m.endColumnIndex]; });
    let hr = -1, no = -1, ty = -1; for (let r = 0; r < 8 && hr < 0; r++) for (let c = 0; c < 12; c++) if (String(valOf(at[r + "," + c]) || "").trim() === "호수") { hr = r; no = c; break; }
    if (hr < 0) throw new Error("「호수」 머리글을 찾지 못했습니다");
    for (let c = 0; c < no; c++) if (String(valOf(at[hr + "," + c]) || "").trim() === "객실명") ty = c;
    const H = Object.keys(at).filter(k => +k.split(",")[0] === hr).map(k => +k.split(",")[1]).sort((a, b) => a - b); let p = null;
    H.forEach(c => { const v = valOf(at[hr + "," + c]); if (typeof v === "number" && v > 40000 && v < 60000) { const d = serIso(v); if (p && (day(d) !== day(p.d) + 1 || c !== p.c + 1)) throw new Error("날짜 칸이 이어지지 않습니다: " + d); p = { c, d }; X.col[d] = c; X.date[c] = d; } });
    if (!p) throw new Error("날짜 줄을 찾지 못했습니다"); X.c0 = Math.min(...Object.values(X.col)); X.c1 = p.c + 1; X.hr = hr;
    let type = ""; const lastR = Math.max(...Object.keys(at).map(k => +k.split(",")[0])), dup = {};
    for (let r = hr + 1; r <= lastR; r++) { const t = ty < 0 ? "" : String(valOf(at[r + "," + ty]) || "").trim(); if (t) type = t; const n = String(valOf(at[r + "," + no]) || "").trim(); if (!/^\d{3,4}$/.test(n)) continue; if (dup[n]) throw new Error("같은 호수가 두 줄입니다: " + n); dup[n] = 1;
      rows.push({ r, no: n, id: X.bld + "-" + n, type: type.replace(/\s+/g, " "), off: !!hid[r] || /판매불가|장기형/.test(type) }); }
    const bgN = {};
    rows.forEach(q => { X.holes[q.id] = []; let c = X.c0; while (c < X.c1) { const m = own[q.r + "," + c], a = m ? m[0] : c, z = m ? m[1] : c + 1, v = at[q.r + "," + a] || {}, val = valOf(v), txt = typeof val === "string" ? val.trim() : "", note = v.note || "", bg = rgb((v.userEnteredFormat || {}).backgroundColor);
      if (note || val !== null && txt !== "" && !FREE.test(txt) || typeof val === "number") {
        const mark = !note && typeof val !== "number", g = mark ? { resNo: "", name: "" } : opt.guestOf(note), s = { i: X.segs.length, r: q.r, id: q.id, a, z, val, note, bg, mark, key: norm(g.resNo), resNo: g.resNo || "", name: g.name || "", ch: opt.chan ? opt.chan(note) : "", fixW: (FIX.exec(note) || [""])[0], pink: !!PINK[bg] };
        s.sig = hash(JSON.stringify([q.id, a, z, val, note, bg])); X.segs.push(s); if (!mark && s.ch && typeof val === "number") { (bgN[s.ch] = bgN[s.ch] || {})[bg] = ((bgN[s.ch] || {})[bg] || 0) + 1; if (z - a === 1) X.tpl[s.ch + "|" + bg] = X.tpl[s.ch + "|" + bg] || [q.r, a]; if (z - a === 1) X.tpl.any = X.tpl.any || [q.r, a]; }
      } else if (val === null || txt === "" || PINK[bg]) X.holes[q.id].push([Math.max(a, X.c0), z]);          // 빈칸 · 분홍 빈방 = 특이사항 → 자리로 쓰지 않음
      else if (!X.tpl.none && /^none$/i.test(txt) && bg === "255,255,255" && !m) X.tpl.none = [q.r, a];
      c = z; } });
    X.color = {}; Object.keys(bgN).forEach(k => { X.color[k] = Object.keys(bgN[k]).sort((a, b) => bgN[k][b] - bgN[k][a])[0]; });
    X.row = {}; rows.forEach(q => { X.row[q.id] = q; }); join(X); return X;
  }
  // 달이 바뀌며 나뉜 칸을 한 예약으로(같은 번호가 이어질 때만). 번호가 없어 모르는 것은 양쪽 모두 움직이지 않는다
  function join(X) {
    const by = {}; X.segs.forEach(s => { (by[s.id] = by[s.id] || []).push(s); }); X.stays = [];
    Object.keys(by).forEach(id => { let p = null; by[id].forEach(s => { const mon = X.date[s.a] && X.date[s.a].slice(8) === "01", touch = p && p.z === s.a && !p.mark && !s.mark;
      if (touch && p.key && p.key === s.key) { p.segs.push(s.i); p.z = s.z; p.fixW = p.fixW || s.fixW; p.pink = p.pink || s.pink; return; }
      const o = { id, a: s.a, z: s.z, segs: [s.i], mark: s.mark, key: s.key, resNo: s.resNo, name: s.name, ch: s.ch, fixW: s.fixW, pink: s.pink, unsure: false }; if (touch && mon && (!p.key || !s.key)) { p.unsure = true; o.unsure = true; } X.stays.push(o); p = o; }); });
    X.stays.forEach((o, i) => { o.i = i; o.s = X.date[o.a]; o.e = o.z >= X.c1 ? iso(day(X.date[X.c1 - 1]) + 1) : X.date[o.z]; o.sig = o.segs.map(k => X.segs[k].sig).join("."); o.edge = o.a === X.c0 || o.z === X.c1; });
  }
  // 화면으로 보낼 것 — 메모 글은 빼고
  const slim = X => ({ title: X.title, bld: X.bld, rows: X.rows.map(q => ({ no: q.no, id: q.id, type: q.type, off: q.off })), from: X.date[X.c0], to: iso(day(X.date[X.c1 - 1]) + 1), holes: Object.keys(X.holes).reduce((o, id) => { if (X.holes[id].length) o[id] = X.holes[id].map(h => [X.date[h[0]], iso(day(X.date[h[0]]) + h[1] - h[0])]); return o; }, {}), stays: X.stays.map(o => ({ i: o.i, id: o.id, s: o.s, e: o.e, mark: o.mark, resNo: o.resNo, key: o.key, name: o.name, ch: o.ch, lock: lockOf(o), sig: o.sig, val: o.segs.reduce((n, k) => n + (typeof X.segs[k].val === "number" ? X.segs[k].val : 0), 0) })) });
  const lockOf = o => o.mark ? "표기 칸" : o.fixW ? "메모에 「" + o.fixW + "」" : o.pink ? "분홍 칸" : o.unsure ? "나뉜 칸의 예약번호 없음" : o.edge ? "자료 끝에 걸침" : "";

  // ---------- 2. 윙스와 비교 ----------
  // L = slim(), wings = sdb readWings 줄(addOta 뒤), R = SettleDbRecon. 돌려줌: 항목마다 kind · 사람이 고를 것(ask) · 미리 체크(auto)
  const PLAT = { 고다: "아고다", 비엔비: "에어비앤비" };
  function diff(L, wings, R, today) {
    const num = w => /^\d{3,4}$/.test(String(+w.room || "")), W0 = wings.filter(w => w.co > today && (num(w) ? w.dong === L.bld : !w.dong || w.dong === L.bld)), live = L.stays.filter(o => !o.mark && o.e > today), items = [], put = x => { x.id = x.k + ":" + (x.w != null ? "w" + x.w : "s" + x.st); items.push(x); };
    // 예약번호가 똑같으면 방이 달라도 그 예약이다: 테트리스로 옮긴 뒤 윙스 방 번호가 아직 옛 방이면, 같은 날 그 방에 들어온 다른 예약과 잘못 짝지어진다 → 번호로 먼저 짝을 정하고 방은 예약표 것으로 비교한다
    const lo = wings.reduce((a, w) => w.ci < a ? w.ci : a, "9999"), hi = wings.reduce((a, w) => w.ci > a ? w.ci : a, ""), out = { n: 0 };
    const byK = {}, took = {}; live.forEach(o => { if (o.key) (byK[o.key] = byK[o.key] || []).push(o); }); const W = W0.slice(), wr = W0.map(() => null);
    [1, 0].forEach(same => W0.forEach((w, i) => { if (wr[i]) return; const c = [].concat(...R.resKeysOf(w).map(k => byK[k] || [])).filter(o => !took[o.i] && (!same || num(w) && o.id === L.bld + "-" + +w.room)).sort((a, b) => Math.abs(day(a.s) - day(w.ci)) - Math.abs(day(b.s) - day(w.ci)))[0]; if (!c || Math.abs(day(c.s) - day(w.ci)) > 7) return; took[c.i] = 1; wr[i] = c; W[i] = Object.assign({}, w, { dong: L.bld, room: c.id.split("-")[1] }); }));
    const row = o => ({ room: o.id, ci: o.s, out: o.e, resKey: o.resNo, resLast4: norm(o.resNo).slice(-4), platform: PLAT[o.ch] || o.ch, state: "live" }), probs = [], hitW = {}, K = w => R.resKeysOf(w); let pairs = 0;
    const inn = o => o.s < today, lk = o => o.lock;
    // 번호로 짝이 맞은 것은 하나씩 견준다(다른 예약과 섞이지 않게)
    W.forEach((w, i) => { const o = wr[i]; if (!o) return; pairs++; R.compare([w], [row(o)], {}).probs.forEach(p => probs.push(Object.assign(p, { W: i, O: o }))); });
    // 남은 것끼리 방 · 날짜로. 윙스에서 취소된 줄은 번호가 다른 예약과 짝짓지 않는다 — 엉뚱한 손님을 빼게 된다
    const LL = live.filter(o => !took[o.i]), at0 = {}; LL.forEach(o => { at0[o.id + "|" + o.s] = o; });
    const WI = W.map((w, i) => i).filter(i => { if (wr[i]) return false; const w = W[i], o = at0[L.bld + "-" + +w.room + "|" + w.ci]; return R.wState(w.status) === "live" || !!(o && (!o.key || !w.ota)); }), C = R.compare(WI.map(i => W[i]), LL.map(row), {}); pairs += C.nPairs;
    C.probs.forEach(p => { const i = p.wi >= 0 ? WI[p.wi] : -1, o = p.li >= 0 ? LL[p.li] : null, w = W[i];
      if (w && o && o.key && w.ota && K(w).indexOf(o.key) < 0 && !(num(w) && o.id === L.bld + "-" + +w.room) && !p.lines.some(l => l.f === "같은 방 겹침")) { probs.push({ W: i, O: null, lines: [] }, { W: -1, O: o, lines: [] }); return; }   // 끝 4자리만 우연히 같은 다른 예약
      probs.push(Object.assign(p, { W: i, O: o })); });
    probs.forEach(p => { const w = p.W >= 0 ? W[p.W] : null, o = p.O, gone = w && R.wState(w.status) !== "live";
      if (w) hitW[p.W] = 1; const base = { w: w ? wings.indexOf(W0[p.W]) : null, st: o ? o.i : null, room: o ? o.id : "", no: w ? R.resShow(w) : o.resNo, name: (w && w.name) || (o && o.name) || "", ci: w ? w.ci : o.s, co: w ? w.co : o.e };
      if (w && !o) { if (w.ci < today) return put(Object.assign(base, { k: "info", why: "이미 묵는 중인데 예약표에 없음 — 직접 확인" })); return put(Object.assign(base, { k: "add", ask: "room", wr: /^\d{3,4}$/.test(String(+w.room || "")) ? L.bld + "-" + +w.room : "", wtype: w.type, amount: w.amount, partner: w.partner })); }
      if (o && !w && (o.s < lo || o.s > hi)) { out.n++; return; }   // 윙스 파일이 다루지 않는 날짜
      if (o && !w) return put(Object.assign(base, { k: "info", why: "윙스에 없음 — 취소인지 확인" }));
      if (p.lines.some(l => l.f === "같은 방 겹침")) return put(Object.assign(base, { k: "info", why: "같은 방에 번호가 다른 예약이 겹침" }));
      if (gone) return put(Object.assign(base, { k: inn(o) ? "info" : "gone", ask: "gone", why: "윙스에서 " + (R.wState(w.status) === "noshow" ? "노쇼" : "취소") }));
      if (p.lines.some(l => /입실일|퇴실일|박수/.test(l.f))) put(Object.assign(base, { k: inn(o) || lk(o) ? "info" : "date", ask: "date", s: o.s, e: o.e, why: "날짜 · 박수가 다름" + (inn(o) ? "(묵는 중인 손님) — 직접 확인" : lk(o) ? "(" + lk(o) + ") — 직접 확인" : ""), same: p.numSame }));
      const nl = p.lines.find(l => l.f === "예약번호"); if (nl) put(Object.assign({}, base, { k: "num", ask: "num", from: o.resNo, why: "예약번호가 다름" }));
      if (!wr[p.W] && p.lines.some(l => l.f === "호수")) put(Object.assign({}, base, { k: "wroom", why: "윙스 방 번호를 바꿔야 함", wr: num(w) ? L.bld + "-" + +w.room : "" })); });
    W0.forEach((w, i) => { const o = wr[i]; if (o && R.wState(w.status) === "live" && (!num(w) || o.id !== L.bld + "-" + +w.room)) put({ k: "wroom", w: wings.indexOf(w), st: o.i, room: o.id, no: R.resShow(w), name: w.name || o.name, ci: w.ci, co: w.co, wr: num(w) ? L.bld + "-" + +w.room : "", why: num(w) ? "윙스 방 번호를 바꿔야 함" : "윙스 객실 배정 전" }); });
    // 짝은 맞는데 예약표 메모에 번호가 없음 → 윙스 번호를 적는다(미리 체크)
    const fre = {}; live.forEach(o => { if (!o.resNo) fre[o.id + "|" + o.s] = o; }); W.forEach((w, i) => { const o = !hitW[i] && w.ota && fre[L.bld + "-" + +w.room + "|" + w.ci]; if (o && o.e === w.co && R.wState(w.status) === "live") put({ k: "num", auto: true, w: wings.indexOf(W0[i]), st: o.i, room: o.id, no: R.resShow(w), from: "", name: w.name || o.name, ci: w.ci, co: w.co, why: "예약표 메모에 예약번호가 없음" }); });
    // 윙스 타입 글자 → 예약표 타입: 이미 짝이 맞은 예약에서 배운다(80% 넘게 같을 때만)
    const M = {}; W.forEach(w => { const o = live.find(x => x.id === L.bld + "-" + +w.room && x.s === w.ci), q = o && L.rows.find(y => y.id === o.id); if (q && w.type) { const m = M[w.type] = M[w.type] || {}; m[q.type] = (m[q.type] || 0) + 1; } }); const ty = {}; Object.keys(M).forEach(k => { const e = Object.entries(M[k]).sort((a, b) => b[1] - a[1]), n = e.reduce((x, y) => x + y[1], 0); if (e[0][1] / n >= 0.8 && n >= 2) ty[k] = e[0][0]; });
    items.forEach(x => { if (x.k === "add") { const q = L.rows.find(y => y.id === x.wr); x.type = ty[x.wtype] || (q && q.type) || ""; } });
    return { items, pairs, wings: W.length, outside: out.n, types: [...new Set(L.rows.filter(q => !q.off).map(q => q.type))] };
  }

  // ---------- 3. 배치 ----------
  // ans[id] = { on, take:"wings"|"keep", type, room, amount }. 돌려줌: changes(마지막 자리) · res[id] = { ok, room, moves, why }
  function arrange(L, items, ans, today, opt) {
    const T = OPS.Tetris; opt = opt || {}; const S = { today, to: L.to, rooms: {}, stays: {}, soft: {}, fixed: {}, block: {}, ready: {}, inn: {} }, res = {}, cur = {}, news = [];
    L.rows.forEach(q => { S.rooms[q.id] = { b: L.bld, type: q.type, cap: 0 }; S.stays[q.id] = []; if (q.off) S.block[q.id] = "못 쓰는 방"; }); Object.keys(L.holes).forEach(id => { S.soft[id] = L.holes[id].slice(); });
    L.stays.forEach(o => { cur[o.i] = { at: o.id, s: o.s, e: o.e, o }; });
    const load = () => { Object.keys(S.stays).forEach(id => { if (S.rooms[id]) S.stays[id] = []; }); S.fixed = {}; Object.values(cur).concat(news).forEach(x => { if (!x.at) return; S.stays[x.at].push([x.s, x.e].concat(x.o && x.o.mark ? [1] : [])); if (x.hold || x.o && (x.o.lock || x.o.s <= today)) S.fixed[x.at + "|" + x.s] = 1; }); };
    const busy = (id, s, e, me) => s < L.from || e > L.to || !(s < e) || S.block[id] || !S.rooms[id] || (S.soft[id] || []).some(h => h[0] < e && s < h[1]) || Object.values(cur).concat(news).some(x => x !== me && x.at === id && x.s < e && s < x.e);
    const on = items.filter(x => (ans[x.id] || {}).on), need = [];
    on.forEach(x => { const a = ans[x.id], c = cur[x.st]; if (x.k === "gone" && a.take === "wings") { c.at = ""; c.drop = 1; res[x.id] = { ok: 1 }; } else if (x.k === "num") { c.num = x.no; c.from = x.from; res[x.id] = { ok: 1 }; } });
    on.forEach(x => { const a = ans[x.id]; if (x.k === "date" && a.take === "wings") { const c = cur[x.st]; if (c.drop) return; if (c.o.lock) { res[x.id] = { ok: 0, why: c.o.lock + " — 직접 고치세요" }; return; } c.s = x.ci; c.e = x.co; c.hold = 1; c.re = 1; c.was = c.at; c.at = ""; need.push({ x, c, type: S.rooms[c.was].type, want: c.was }); } });
    on.forEach(x => { const a = ans[x.id]; if (x.k === "add") { const c = { at: "", s: x.ci, e: x.co, hold: 1, add: x, amount: a.amount, n: news.length }; news.push(c); need.push({ x, c, type: a.type || x.type, want: a.room || x.wr, must: !!a.room }); } });
    // 제자리에 그대로 되는 것 먼저, 그다음 긴 예약부터
    need.forEach(n => { n.len = day(n.c.e) - day(n.c.s); }); need.sort((a, b) => b.c.was ? 1 : a.c.was ? -1 : 0); need.sort((a, b) => (!!b.c.was - !!a.c.was) || b.len - a.len || (a.c.s < b.c.s ? -1 : 1));
    const fit = n => { const q = S.rooms[n.want]; return q && (!n.type || q.type === n.type || n.must) && !busy(n.want, n.c.s, n.c.e, n.c); };
    need.forEach(n => { if (fit(n)) { n.c.at = n.want; res[n.x.id] = { ok: 1, room: n.want, moves: 0 }; } });
    need.filter(n => !n.c.at).forEach(n => { const R = res[n.x.id] = { ok: 0 };
      if (!(n.c.s < n.c.e) || n.c.s < L.from || n.c.e > L.to) { R.why = "예약표에서 읽은 날짜 밖"; return; } if (n.c.s < today) { R.why = "이미 지난 입실일"; return; } if (!n.type) { R.why = "객실 타입을 골라 주세요"; return; }
      load(); const V = "new-0"; S.rooms[V] = { b: L.bld, type: n.type, cap: 0 }; S.stays[V] = [[n.c.s, n.c.e]]; S.block[V] = "새 예약"; if (n.must) Object.keys(S.rooms).forEach(id => { if (id !== V && id !== n.want && S.rooms[id].type === n.type) S.only = 1; });
      const p = T.plan(S, { room: V, from: n.c.s, oldOk: false, ms: opt.ms || 2000, max: opt.max }); delete S.rooms[V]; delete S.stays[V]; delete S.block[V];
      const f = p.fit.filter(q => !q.note); if (f.length) { n.c.at = f[0].room; R.ok = 1; R.room = f[0].room; R.moves = 0; R.alt = f.slice(1, 4).map(q => q.room); return; }
      if (p.plans.length) { const P = p.plans[0]; const mv = P.moves.filter(m => !m.lead).map(m => [Object.values(cur).concat(news).find(c => c.at === m.from && c.s === m.s && c.e === m.e), m.to]); if (mv.some(m => !m[0])) { R.why = "계산이 맞지 않음"; return; } mv.forEach(m => { m[0].at = m[1]; }); n.c.at = P.to; R.ok = 1; R.room = P.to; R.moves = mv.length; R.list = P.moves.filter(m => !m.lead); return; }
      R.why = p.full && p.full.length ? +p.full[0].slice(5, 7) + "/" + +p.full[0].slice(8, 10) + " 밤에 같은 타입 빈방이 하나도 없음" : p.done ? "같은 타입 안에서 옮겨도 자리가 나지 않음" : "시간 안에 찾지 못함"; });
    // 못 넣은 날짜 고침은 원래대로 — 그 자리를 다른 예약이 가져갔으면 전부 다시(그 항목을 빼고)
    for (const n of need) if (!n.c.at && n.c.was) { if (busy(n.c.was, n.c.o.s, n.c.o.e, n.c)) { const A = Object.assign({}, ans, { [n.x.id]: { on: false } }), Z = arrange(L, items, A, today, opt); Z.res[n.x.id] = res[n.x.id]; return Z; } n.c.at = n.c.was; n.c.s = n.c.o.s; n.c.e = n.c.o.e; n.c.re = 0; }
    const ch = []; Object.values(cur).forEach(c => { if (c.drop) ch.push({ t: "drop", st: c.o.i, sig: c.o.sig, from: c.o.id, s: c.o.s, e: c.o.e, name: c.o.name }); else if (c.at !== c.o.id || c.re || c.num) ch.push({ t: c.re ? "date" : c.at !== c.o.id ? "move" : "num", st: c.o.i, sig: c.o.sig, from: c.o.id, to: c.at, s: c.s, e: c.e, s0: c.o.s, e0: c.o.e, num: c.num || "", numFrom: c.from || "", name: c.o.name }); });
    news.forEach(c => { if (c.at) ch.push({ t: "add", to: c.at, s: c.s, e: c.e, w: c.add.w, name: c.add.name, no: c.add.no, ch: platOf(c.add.partner), amount: c.amount != null && c.amount !== "" ? +c.amount : c.add.amount || 0 }); });
    return { changes: ch, res, ok: !clash(L, ch).length, clash: clash(L, ch) };
  }
  const platOf = t => { const s = String(t || ""); return /agoda|아고다/i.test(s) ? "아고다" : /booking|부킹/i.test(s) ? "부킹" : /expedia|익스/i.test(s) ? "익스" : /trip|ctrip|트립/i.test(s) ? "트립" : /야놀자|yanolja/i.test(s) ? "야놀자" : /여기어때/.test(s) ? "여기어때" : /naver|네이버/i.test(s) ? "네이버" : /airbnb|에어비/i.test(s) ? "에어비앤비" : /플랫|스테이션|flat/i.test(s) ? "스테이션" : /디다|dida/i.test(s) ? "디다" : /웹베즈|webbeds/i.test(s) ? "웹베즈" : s.trim().slice(0, 12); };
  // 마지막 검사(배치와 다른 방법): 고친 뒤 모든 방 · 모든 밤을 세어 겹침 · 못 쓰는 칸 · 움직이면 안 되는 예약을 찾는다
  function clash(L, ch) {
    const bad = [], at = {}, by = {}; ch.forEach(c => { if (c.st != null) by[c.st] = c; }); const put = (id, s, e, n) => { for (let d = day(s); d < day(e); d++) { const k = id + "|" + d; if (at[k]) bad.push(id + " " + iso(d) + " 겹침"); at[k] = n; } };
    L.stays.forEach(o => { const c = by[o.i]; if (!c) return put(o.id, o.s, o.e, 1); if (c.t === "drop") return; if (o.lock && c.t !== "num") bad.push(o.id + " " + o.s + " 움직이면 안 되는 예약"); put(c.to, c.s, c.e, 1); }); ch.filter(c => c.t === "add").forEach(c => put(c.to, c.s, c.e, 1));
    ch.forEach(c => { if (!c.to) return; const q = L.rows.find(r => r.id === c.to); if (!q || q.off) bad.push("쓸 수 없는 방"); if (c.t !== "num" && (L.holes[c.to] || []).some(h => h[0] < c.e && c.s < h[1])) bad.push(c.to + " 특이사항 칸"); }); return bad;
  }

  // ---------- 4. 쓰기 ----------
  const R4 = (id, r, a, z) => ({ sheetId: id, startRowIndex: r, endRowIndex: r + 1, startColumnIndex: a, endColumnIndex: z });
  const runs = L => { const o = []; L.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([r, c, k]) => { const p = o[o.length - 1]; if (p && p[0] === r && p[2] === c && p[3] === k) p[2] = c + 1; else if (!(p && p[0] === r && p[2] > c)) o.push([r, c, c + 1, k]); }); return o; };
  const months = (X, a, z) => { const o = []; let s = a; for (let c = a + 1; c <= z; c++) if (c === z || X.date[c].slice(8) === "01") { o.push([s, c]); s = c; } return o; };
  const noteNew = (c, by) => `${c.ch} - ${by || "자동"}\n예약번호 : ${c.no}\n투숙객 이름 : ${c.name}\n체크인 : ${c.s}\n체크아웃 : ${c.e}\n금액 : ${c.amount} (윙스 금액 — 확인 필요)\n[${MARK}] 윙스로 자동 기입`;
  const noteNum = (n, from, no) => { if (from && n.indexOf(from) >= 0) return n.split(from).join(no); const L = n.split("\n"); return [L[0], "예약번호 : " + no].concat(L.slice(1)).join("\n"); };
  const noteMark = (n, txt) => n.replace(new RegExp("\\n?\\[" + MARK + "\\][^\\n]*", "g"), "") + "\n[" + MARK + "] " + txt;

  // 고친 뒤 시트가 어떤 모습이어야 하는지를 칸 단위로 만든다 → 쓰기 요청과 쓴 뒤 검사가 같은 것을 본다
  function target(X, ch, opt) {
    opt = opt || {}; const U = {}, blocks = [], sigBad = [], tag = opt.note !== false, md = s => +s.slice(5, 7) + "/" + +s.slice(8); const use = (r, a, z) => { for (let c = a; c < z; c++) U[r + "," + c] = [r, c]; };
    ch.forEach(c => { const o = c.st == null ? null : X.stays[c.st], q = c.to ? X.row[c.to] : null; if (c.st != null && (!o || o.sig !== c.sig)) { sigBad.push(c); return; }
      const no = id => X.row[id].no; if (o) o.segs.forEach(k => { const s = X.segs[k]; use(s.r, s.a, s.z); }); if (c.t === "drop") return;
      if (c.t === "add") { const a = X.col[c.s], z = a + day(c.e) - day(c.s), M = months(X, a, z), n = z - a; let left = Math.round(c.amount); M.forEach(([x, y], i) => { const v = i === M.length - 1 ? left : Math.round(c.amount * (y - x) / n); left -= v; use(q.r, x, y); blocks.push({ r: q.r, a: x, z: y, val: v, note: c.note || noteNew(c, opt.by), bg: X.color[c.ch] || "", ch: c.ch, how: "put" }); }); return; }
      const ed = s => { let t = s.note; if (c.num) t = noteNum(t, c.numFrom, c.num); if (tag && c.t !== "num") t = noteMark(t, [c.from !== c.to ? no(c.from) + "→" + no(c.to) : "", c.t === "date" ? md(c.s0) + "~" + md(c.e0) + " → " + md(c.s) + "~" + md(c.e) : ""].filter(Boolean).join(" · ")); return t; };
      if (c.t === "date") { const a = X.col[c.s], z = a + day(c.e) - day(c.s), M = months(X, a, z), sum = o.segs.reduce((n, k) => n + (+X.segs[k].val || 0), 0), s0 = X.segs[o.segs[0]]; let left = sum; M.forEach(([x, y], i) => { const v = i === M.length - 1 ? left : Math.round(sum * (y - x) / (z - a)); left = Math.round((left - v) * 100) / 100; use(q.r, x, y); blocks.push({ r: q.r, a: x, z: y, val: typeof s0.val === "number" ? v : s0.val, note: ed(s0), bg: s0.bg, ch: s0.ch, how: "put", ask: 1 }); }); return; }
      o.segs.forEach(k => { const s = X.segs[k]; use(q.r, s.a, s.z); blocks.push({ r: q.r, a: s.a, z: s.z, val: s.val, note: ed(s), bg: s.bg, ch: s.ch, how: c.t === "num" ? "note" : "copy", from: s.r, was: s.note }); }); });
    const inB = {}; blocks.forEach(b => { for (let c = b.a; c < b.z; c++) { if (inB[b.r + "," + c]) sigBad.push({ why: "겹침" }); inB[b.r + "," + c] = b; } });
    return { U, blocks, inB, vac: Object.values(U).filter(k => !inB[k[0] + "," + k[1]]), sigBad };
  }
  const bd = b => b ? b.style + "|" + rgb(b.color || {}) : "", isG = k => k.indexOf("SOLID_THICK|56,255,20") === 0, unB = k => { const [s, c] = k.split("|"), v = c.split(",").map(Number); return v.some(x => x) ? { style: s, color: { red: v[0] / 255, green: v[1] / 255, blue: v[2] / 255 } } : { style: s }; };
  // 합친 칸은 선을 첫 칸에만 적어 둔다(사본에서 확인) → 덩어리(합친 칸 전체) 단위로 읽고 긋는다. 일부만 그으면 구글이 나머지를 지운다
  const unit = (X, r, c) => X.own[r + "," + c] || [c, c + 1], sides = (X, r, c) => ((X.at[r + "," + unit(X, r, c)[0]] || {}).userEnteredFormat || {}).borders || {}, SD = ["top", "bottom", "left", "right"];
  const hL = (X, r, c) => bd(sides(X, r - 1, c).bottom) || bd(sides(X, r, c).top), vL = (X, r, c) => bd(sides(X, r, c).left) || bd(sides(X, r, c - 1).right);   // r줄 위 가로선 · c칸 왼쪽 세로선
  // 옆 덩어리(이번에 바뀌지 않은 것)는 이쪽과 맞닿은 변만 원래 선으로 다시 긋는다. 반대쪽 변까지 그으면 그 너머 칸의 선이 지워진다(신관 자료에서 찾음).
  // 맞닿은 두 선이 다르게 적혀 있으면 보이는 쪽(hL = 위 칸의 아랫선, vL = 오른쪽 칸의 왼선)이 이기게 그것을 나중에 긋는다
  function beside(X, t, id) { const done = {}, L = { top: [], bottom: [], right: [], left: [] }; Object.values(t.U).forEach(([r, c]) => [[r + 1, c, "top"], [r - 1, c, "bottom"], [r, c - 1, "right"], [r, c + 1, "left"]].forEach(([y, x, w]) => { if (t.U[y + "," + x] || x < X.c0 || x >= X.c1 || y <= X.hr + 1) return; const m = unit(X, y, x), k = y + "," + m[0] + w, b = bd(sides(X, y, x)[w]); if (done[k] || !b) return; done[k] = 1; L[w].push([y, m[0], m[1], b]); }));
    return ["top", "bottom", "right", "left"].reduce((q, w) => { const o = []; L[w].sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(x => { const p = o[o.length - 1]; if (p && w !== "right" && w !== "left" && p[0] === x[0] && p[2] === x[1] && p[3] === x[3]) p[2] = x[2]; else o.push(x.slice()); }); return q.concat(o.map(([y, a, z, k]) => ({ updateBorders: { range: R4(id, y, a, z), [w]: unB(k) } }))); }, []); }
  // 줄 자리에 있던 굵은 선(타입 · 동 · 달 구분)은 그 자리에 남기고, 예약을 따라다니던 중간 굵기 테두리는 옮긴 자리에 남기지 않는다. 옮긴 · 넣은 예약은 형광 테두리
  function borders(X, t, id, markOn) {
    const keep = k => k && !isG(k) && !/^SOLID_MEDIUM/.test(k) ? k : "", box = (r, a, z, k) => ({ updateBorders: { range: R4(id, r, a, z), top: unB(k), bottom: unB(k), left: unB(k), right: unB(k) } }), K = bd(THIN), g = bd(GREEN), q = [], H = [], V = [], G1 = [];
    t.vac.forEach(([r, c]) => q.push([r, c])); const Q = runs(q).map(([r, a, z]) => { const b = box(r, a, z, K); if (z - a > 1) b.updateBorders.innerVertical = unB(K); return b; });
    const thick = (r, a, z) => { for (let c = a; c < z; c++) { const u = keep(hL(X, r, c)), d = keep(hL(X, r + 1, c)); if (u && u !== K) H.push([r, c, u]); if (d && d !== K) H.push([r + 0.5, c, d]); } const l = keep(vL(X, r, a)), w = keep(vL(X, r, z)); if (l && l !== K) V.push([r, a, l, "left"]); if (w && w !== K) V.push([r, z - 1, w, "right"]); };
    t.vac.forEach(([r, c]) => thick(r, c, c + 1)); t.blocks.forEach(b => { if (b.how === "note") return; Q.push(box(b.r, b.a, b.z, K)); thick(b.r, b.a, b.z); if (typeof markOn === "function" ? markOn(b) : markOn) G1.push(box(b.r, b.a, b.z, g)); });
    const seen = {}; runs(H).forEach(([l, a, z, k]) => { const r = Math.floor(l), dn = l > r; for (let c = a; c < z; c++) { const b = t.inB[r + "," + c], m = b ? [b.a, b.z] : [c, c + 1], y = l + "|" + m[0]; if (seen[y]) continue; seen[y] = 1; Q.push({ updateBorders: { range: R4(id, r, m[0], m[1]), [dn ? "bottom" : "top"]: unB(k) } }); } });
    V.forEach(([r, c, k, w]) => { const b = t.inB[r + "," + c]; Q.push({ updateBorders: { range: b ? R4(id, r, b.a, b.z) : R4(id, r, c, c + 1), [w]: unB(k) } }); });
    return Q.concat(beside(X, t, id), G1, tails(X, t, id), G1);   // 이어 긋기(tails)가 형광 선을 덮는 일이 있어 마지막에 한 번 더
  }
  // 되돌릴 때: 되살린 칸의 아랫선 · 왼선이 보이는 선인데 맞닿은 칸에 다른 선이 적혀 있으면, 옆 칸을 그을 때 지워진다(본관 사본에서 확인) → 이쪽 선을 한 번 더 긋는다
  function mine(X, t, id) { const q = [], done = {}; Object.values(t.U).forEach(([r, c]) => [["bottom", r + 1, c, "top"], ["left", r, unit(X, r, c)[0] - 1, "right"]].forEach(([w, y, x, v]) => { const m = unit(X, r, c), k = r + "," + m[0] + w; if (done[k] || x < X.c0) return; const a = bd(sides(X, r, c)[w]); let d = false; for (let i = m[0]; i < (w === "bottom" ? m[1] : m[0] + 1); i++) { const b = bd(sides(X, y, w === "bottom" ? i : x)[v]); if (b && b !== a) d = true; } if (!a || !d) return; done[k] = 1; q.push({ updateBorders: { range: R4(id, r, m[0], m[1]), [w]: unB(a) } }); })); return q; }
  // 선을 그은 범위 안에 첫 칸이 있는 위 · 아래 예약은 그쪽 선을 통째로 잃는다(사본에서 확인) → 범위 밖으로 남는 부분을 이쪽 줄 칸에서 다시 긋는다. 이번에 비우거나 새로 그린 예약은 제 선이 따로 있어 뺀다
  function tails(X, t, id) { const o = [], done = {}; Object.values(t.U).forEach(([r, c]) => [[r - 1, "top", r], [r + 1, "bottom", r + 1]].forEach(([y, w, l]) => { const m = unit(X, y, c); if (y <= X.hr + 1 || t.U[y + "," + m[0]] || w === "top" && m[0] !== c || m[1] - m[0] < 2) return;
      for (let x = w === "top" ? c + 1 : m[0]; x < m[1] && x < X.c1; x++) { const u = unit(X, r, x), k = r + w + u[0], L = hL(X, l, x); if (t.U[r + "," + x] || done[k] || !L) continue; done[k] = 1; const p = o[o.length - 1]; if (p && p[0] === r && p[4] === w && p[2] === u[0] && p[3] === L) p[2] = u[1]; else o.push([r, u[0], u[1], L, w]); } }));
    return o.map(([r, a, z, k, w]) => ({ updateBorders: { range: R4(id, r, a, z), [w]: unB(k) } })); }
  // 한 번에 보낼 요청 묶음(하나라도 틀리면 구글이 전부 거절한다). bak = 보관 탭 id(같은 칸 자리에 옮기기 전 모습을 둔다)
  function requests(X, ch, opt) {
    const t = target(X, ch, opt), id = X.id, bak = opt.bak, q = [], rs = runs(Object.values(t.U)); if (t.sigBad.length) return { stop: t.sigBad, q: [] };
    rs.forEach(([r, a, z]) => q.push({ unmergeCells: { range: R4(bak, r, a, z) } }, { copyPaste: { source: R4(id, r, a, z), destination: R4(bak, r, a, z), pasteType: "PASTE_NORMAL" } }));
    rs.forEach(([r, a, z]) => q.push({ unmergeCells: { range: R4(id, r, a, z) } }));
    const nn = X.tpl.none; if (!nn) return { stop: [{ why: "빈칸 본보기 없음" }], q: [] };
    // 빈칸 본보기가 이번에 덮이는 자리일 수 있어 맨 먼저 쓴다
    runs(t.vac).forEach(([r, a, z]) => { q.push({ repeatCell: { range: R4(id, r, a, z), cell: { note: "" }, fields: "note" } }, { copyPaste: { source: R4(id, nn[0], nn[1], nn[1] + 1), destination: R4(id, r, a, z), pasteType: "PASTE_NO_BORDERS" } }); });
    t.blocks.forEach(b => { if (b.how === "copy") q.push({ copyPaste: { source: R4(bak, b.from, b.a, b.z), destination: R4(id, b.r, b.a, b.z), pasteType: "PASTE_NO_BORDERS" } });
      else if (b.how === "note") q.push({ copyPaste: { source: R4(bak, b.r, b.a, b.z), destination: R4(id, b.r, b.a, b.z), pasteType: "PASTE_NORMAL" } });
      else { const tp = X.tpl[b.ch + "|" + b.bg] || X.tpl.any || nn, src = t.U[tp[0] + "," + tp[1]] ? bak : id; q.push({ copyPaste: { source: R4(src, tp[0], tp[1], tp[1] + 1), destination: R4(id, b.r, b.a, b.z), pasteType: "PASTE_FORMAT" } }); if (b.bg) { const v = b.bg.split(",").map(x => x / 255); q.push({ repeatCell: { range: R4(id, b.r, b.a, b.z), cell: { userEnteredFormat: { backgroundColor: { red: v[0], green: v[1], blue: v[2] } } }, fields: "userEnteredFormat.backgroundColor" } }); }
        if (b.z - b.a > 1) q.push({ repeatCell: { range: R4(id, b.r, b.a, b.z), cell: {}, fields: "userEnteredValue,note" } }, { mergeCells: { range: R4(id, b.r, b.a, b.z), mergeType: "MERGE_ALL" } });
        q.push({ updateCells: { range: R4(id, b.r, b.a, b.a + 1), rows: [{ values: [{ userEnteredValue: typeof b.val === "number" ? { numberValue: b.val } : b.val === null ? {} : String(b.val)[0] === "\u0001" ? { formulaValue: b.val.slice(1) } : { stringValue: b.val }, note: b.note }] }], fields: "userEnteredValue,note" } }); return; }
      if (b.note !== b.was) q.push({ updateCells: { range: R4(id, b.r, b.a, b.a + 1), rows: [{ values: [{ note: b.note }] }], fields: "note" } }); });
    borders(X, t, id, opt.mark === undefined ? true : opt.mark).forEach(x => q.push(x)); return { q, t, rs, n: q.length };
  }
  // 쓴 뒤 검사: 모든 칸의 값 · 메모 · 바탕색 · 합친 칸. 다른 칸 목록을 돌려준다(값은 담지 않음)
  function check(X, Y, t) {
    const bad = [], q = X.rows; if (Y.c0 !== X.c0 || Y.c1 !== X.c1 || Y.rows.map(r => r.r + r.no).join() !== q.map(r => r.r + r.no).join()) return [{ why: "줄이나 날짜가 바뀜" }];
    const one = (Z, r, c) => { const v = Z.at[r + "," + c] || {}, m = Z.own[r + "," + c]; return [m && m[0] !== c ? "" : JSON.stringify(valOf(v)), m && m[0] !== c ? "" : v.note || "", rgb((v.userEnteredFormat || {}).backgroundColor), m ? m.join() : ""]; }, nn = one(X, X.tpl.none[0], X.tpl.none[1]);
    q.forEach(w => { for (let c = X.c0; c < X.c1; c++) { const b = t && t.inB[w.r + "," + c], y = one(Y, w.r, c); let x; if (b) x = [b.a === c ? JSON.stringify(b.val) : "", b.a === c ? b.note : "", b.bg || y[2], b.z - b.a > 1 ? b.a + "," + b.z : ""]; else if (t && t.U[w.r + "," + c]) x = [nn[0], "", nn[2], ""]; else x = one(X, w.r, c);
      const d = ["값", "메모", "색", "합친 칸"].filter((_, i) => x[i] !== y[i] && !(b && i === 2 && b.a !== c)); if (d.length) bad.push({ room: w.no, date: X.date[c], d: d.join("·") }); } }); return bad;
  }
  // 되돌리기: 보관 탭의 그 칸들을 그대로 다시. rs = requests가 돌려준 칸 묶음, X = 고치기 전에 읽은 것(선을 되살릴 때)
  function undo(X, rs, t, bak) { const q = [], id = X.id; rs.forEach(([r, a, z]) => q.push({ unmergeCells: { range: R4(id, r, a, z) } })); rs.forEach(([r, a, z]) => q.push({ copyPaste: { source: R4(bak, r, a, z), destination: R4(id, r, a, z), pasteType: "PASTE_NORMAL" } }));
    return q.concat(beside(X, t, id), mine(X, t, id), tails(X, t, id)); }
  // ---------- 5. 윙스 파일 · 메모의 플랫폼 ----------
  // 방이 비어 있는 줄도 읽는다(readWings는 버린다): 빈 객실 칸에 9999를 넣고 같은 함수로 읽은 뒤 도로 비운다. 동은 같은 타입의 다른 줄에서 배운다(모르면 비워 두고 사람이 고름)
  function wings(wb, X, SDB, R) {
    const ws = wb.Sheets[wb.SheetNames[0]], aoa = X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }), tx = v => String(v == null ? "" : v).trim(); let hr = -1, c = -1;
    for (let i = 0; i < Math.min(aoa.length, 15) && hr < 0; i++) { const k = (aoa[i] || []).findIndex(v => /^(객실번호|Room No)$/i.test(tx(v))); if (k >= 0) { hr = i; c = k; } }
    if (hr >= 0) for (let i = hr + 1; i < aoa.length; i++) if ((aoa[i] || []).some(v => tx(v)) && !/\d/.test(tx(aoa[i][c]))) aoa[i][c] = "9999";
    const w2 = { SheetNames: ["w"], Sheets: { w: X.utils.aoa_to_sheet(aoa) } }, rd = SDB.readWings(w2); if (rd.error) return { error: rd.error }; const ota = R.addOta(rd.rows, w2, X), D = {}, multi = [];
    rd.rows.forEach(w => { if (w.room !== "9999" && w.type && !R.multiRoom(w)) { const m = D[w.type] = D[w.type] || {}; m[w.dong] = (m[w.dong] || 0) + 1; } });
    const rows = rd.rows.filter(w => { if (w.room === "9999") { const d = Object.keys(D[w.type] || {}); w.room = w.wingsRoom = ""; w.dong = d.length === 1 ? d[0] : ""; } else if (R.multiRoom(w)) { multi.push(w); return false; } return true; });
    return { rows, multi, lost: (ota.lost || []).length, hasOta: ota.has, hasSts: !rows.some(w => w.noSts), from: rows.reduce((a, w) => !a || w.ci < a ? w.ci : a, ""), to: rows.reduce((a, w) => w.ci > a ? w.ci : a, "") };
  }
  const CH = /아고다|고다|부킹|익스|트립|야놀자|여기어때|네이버|에어비앤비|비엔비|스테이션|링크페이|디다|웹베즈|현장/, chanOf = n => { const L = String(n || "").split("\n"), m = CH.exec(L.find(l => / - /.test(l)) || "") || CH.exec(String(n || "")); return m ? PLAT[m[0]] || m[0] : ""; };
  OPS.SheetFix = { wings, chanOf, read, slim, diff, arrange, clash, target, requests, check, undo, platOf, hL, vL, MARK, rgb, valOf, lockOf };
})(typeof window !== "undefined" ? window : globalThis);

;
/* 아고다 예약 메일 읽기 · 예약표 메모 글 · 윙스에 적을 호수 목록(실험 사본 전용, 대표 지시 2027-01-02). 설계 docs/메일예약-자동배정-639-설계.md
   순수 함수 — 메일함이나 시트를 직접 부르지 않는다. 메일 모양이 조금이라도 다르면 읽은 척하지 않고 why(까닭)를 돌려준다 */
(function (G) {
  "use strict";
  const OPS = G.OPS = G.OPS || {}, p2 = n => String(n).padStart(2, "0"), day = s => Math.round(Date.parse(s + "T00:00:00Z") / 864e5), BLD = { main: "본관", annex: "신관" };
  const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const NAT = [["대한민국", "south korea|korea, republic of|republic of korea|korea"], ["중국", "china|mainland china"], ["일본", "japan"], ["대만", "taiwan.*"], ["홍콩", "hong kong.*"], ["마카오", "maca[ou].*"], ["미국", "united states.*|usa"], ["싱가포르", "singapore"], ["태국", "thailand"], ["베트남", "viet ?nam"], ["필리핀", "philippines"], ["인도네시아", "indonesia"], ["말레이시아", "malaysia"], ["몽골", "mongolia"], ["호주", "australia"], ["뉴질랜드", "new zealand"], ["캐나다", "canada"], ["영국", "united kingdom|great britain"], ["프랑스", "france"], ["독일", "germany"], ["이탈리아", "italy"], ["스페인", "spain"], ["네덜란드", "netherlands"], ["러시아", "russia.*"], ["인도", "india"], ["카자흐스탄", "kazakhstan"], ["우즈베키스탄", "uzbekistan"], ["튀르키예", "turkey|t[uü]rkiye"], ["브라질", "brazil"], ["멕시코", "mexico"]];
  const nat = s => { s = String(s || "").trim(); const h = NAT.find(n => new RegExp("^(?:" + n[1] + ")$", "i").test(s)); return h ? h[0] : s; };
  const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " ", "#39": "'", apos: "'" };
  const text = h => String(h || "").replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, " ").replace(/<(br|\/p|\/div|\/tr|\/td|\/th|\/li|\/h\d)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => ENT[e.toLowerCase()] || (/^#x/i.test(e) ? String.fromCodePoint(parseInt(e.slice(2), 16)) : /^#\d/.test(e) ? String.fromCodePoint(+e.slice(1)) : m));
  const flat = s => String(s || "").normalize("NFC").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/\*/g, " ").replace(/\s+/g, " ").trim();
  const ok = (y, m, d) => { const s = y + "-" + p2(m) + "-" + p2(d), t = new Date(s + "T00:00:00Z"); return !isNaN(t) && t.toISOString().slice(0, 10) === s ? s : ""; };
  const date = s => { let m = /^\D{0,12}?(\d{4})\s*[년.\-\/]\s*(\d{1,2})\s*[월.\-\/]\s*(\d{1,2})/.exec(s); if (m) return ok(m[1], m[2], m[3]); m = /^\D{0,6}?([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(s); if (m && MON[m[1].toLowerCase()]) return ok(m[3], MON[m[1].toLowerCase()], m[2]); m = /^\D{0,6}?(\d{1,2})[\s-]+([A-Za-z]{3})[a-z]*\.?,?[\s-]+(\d{4})/.exec(s); return m && MON[m[2].toLowerCase()] ? ok(m[3], MON[m[2].toLowerCase()], m[1]) : ""; };
  const won = s => { const m = /^(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(String(s || "")); return m ? Math.round(parseFloat(m[1].replace(/,/g, "") + "." + (m[2] || 0))) : 0; };
  const fromAgoda = f => /(?:^|[<\s])[\w.+-]+@agoda\.com>?\s*$/i.test(String(f || ""));
  // msg = { id, from, subject, body(글), ms } → { kind: new | cancel | change | bad | skip, no, name, nat, ci, co, n, bld, room, rooms, guests, net, why }
  function parse(msg) {
    const sj = flat(msg.subject), b = flat(msg.body), r = { id: msg.id, ms: msg.ms, trash: !!msg.trash, star: !!msg.star, kind: "skip", no: "", why: "" }; if (!fromAgoda(msg.from)) return r;
    const sn = /(?:예약 ID|예약 번호|Booking ID|Booking)\s*[:#]?\s*(\d{6,12})(?!\d)/i.exec(sj), bn = /Booking ID\s*(?:예약 번호)?\s*[:#]?\s*(\d{6,12})(?!\d)/i.exec(b) || /예약 번호\s*[:#]?\s*(\d{6,12})(?!\d)/.exec(b); r.no = (sn || bn || [])[1] || "";
    const dt = () => { const ci = /Check-?in\s*(?:체크인)?\s*[:：]?\s*(.{6,40})/i.exec(b), co = /Check-?out\s*(?:체크아웃)?\s*[:：]?\s*(.{6,40})/i.exec(b); r.ci = ci ? date(ci[1]) : ""; r.co = co ? date(co[1]) : ""; r.n = r.ci && r.co ? day(r.co) - day(r.ci) : 0; };
    if (/취소|cancel|변경|수정|amend|modif|change/i.test(sj)) dt(); if (/취소|cancel/i.test(sj)) return Object.assign(r, { kind: "cancel" }); if (/변경|수정|amend|modif|change/i.test(sj)) return Object.assign(r, { kind: "change" });
    if (!r.no) return r; const bad = w => Object.assign(r, { kind: "bad", why: w }); if (!/확정|confirm/i.test(sj)) return bad("처음 보는 제목의 메일");
    if (!sn || !bn || sn[1] !== bn[1]) return bad("제목과 본문의 예약번호가 다르거나 없음");
    const val = (a, z) => { const m = new RegExp(a + "\\s*[:：]?\\s*(.{1,80}?)\\s*(?:" + z + ")", "i").exec(b); return m ? m[1].trim() : ""; };
    const fn = val("Customer First Name\\s*(?:고객 이름)?", "Customer Last Name"), ln = val("Customer Last Name\\s*(?:고객 성)?", "Country of Residence"); r.name = (fn + " " + ln).replace(/\s+/g, " ").trim(); r.nat = nat(val("Country of Residence\\s*(?:거주 국가)?", "Check-?in"));
    dt();
    const i = b.search(/Extra Bed/i), tail = i < 0 ? "" : b.slice(i + 9).replace(/^\s*(?:간이 ?침대 ?수?)?\s*[:：]?\s*/, ""), rm = /^(.{3,90}?)\s+(\d{1,2})\s+(\d{1,2})\s*Adults?(?:\s*,?\s*(\d{1,2})\s*Child(?:ren)?)?/i.exec(tail);
    if (rm) { r.room = rm[1].trim(); r.rooms = +rm[2]; r.guests = +rm[3] + (+rm[4] || 0); r.bld = /신관|new\s*wings?/i.test(r.room) ? "annex" : /본관|main\s*building/i.test(r.room) ? "main" : ""; r.room = r.room.replace(/\[?\s*(?:신관|본관|new\s*wings?|main\s*building)\s*\]?/gi, " ").replace(/\s+/g, " ").trim(); if ((tail.slice(rm[0].length).split(/요금제명|Rate ?Plan|Cancellation/i)[0].match(/\d+\s*Adults?/gi) || []).length) r.rooms += 1; }
    const nt = /Net rate.{0,60}?입금 금액.{0,40}?\s([A-Z]{3})\s*([\d,.]+)/i.exec(b) || /Net rate\s*(?:\([^)]*\))?\s*([A-Z]{3})\s*([\d,.]+)/i.exec(b), sl = /Reference sell rate.{0,110}?\s([A-Z]{3})\s*([\d,.]+)/i.exec(b); if (nt) { r.cur = nt[1]; r.net = won(nt[2].replace(/[.,]$/, "")); }
    if (!fn || !ln || /[:：@\d]/.test(r.name) || r.name.length > 60) return bad("손님 이름을 못 읽음"); if (!r.ci || !r.co || r.n < 1 || r.n > 60) return bad("날짜를 못 읽음"); if (!rm) return bad("객실 줄을 못 읽음"); if (!r.bld) return bad("본관 · 신관을 못 읽음"); if (!nt || !r.net) return bad("입금가를 못 읽음"); if (r.cur !== "KRW") return bad("입금가가 원화가 아님(" + r.cur + ")"); if (sl && sl[1] === "KRW" && won(sl[2].replace(/[.,]$/, "")) < r.net) return bad("입금가가 판매가보다 큼"); if (r.rooms !== 1) return bad("방이 여러 개인 예약 — 사람이 나눠 적어야 함");
    return Object.assign(r, { kind: "new" });
  }
  // 메일의 타입 이름(영어) → 예약표 타입. 이름이 똑같을 때만. 비슷한 것은 고르지 않는다
  const nm = s => String(s || "").toLowerCase().replace(/premiere/g, "premier").replace(/[^a-z]/g, "").replace(/room$/, ""), lab = t => { const m = /\]\s*([A-Za-z][A-Za-z ]*)/.exec(t); return nm(m ? m[1] : t); };
  const typeOf = (rows, room) => { const k = nm(room), h = [...new Set(rows.filter(q => !q.off).map(q => q.type))].filter(t => k && !/[가-힣\d]/.test(room) && lab(t) === k); return h.length === 1 ? h[0] : ""; };
  // 그 타입 줄의 메모에 가장 많이 적힌 객실 이름("본관 …"). 상품번호 괄호는 뺀다
  function koName(X, type) { const n = {}; X.segs.forEach(s => { if (!X.row[s.id] || X.row[s.id].type !== type) return; const m = /^\s*1\s*[xX×]\s+((?:본관|신관)\s[^\n(]{2,30}?)\s*\(\d{5,}\)\s*$/m.exec(s.note); if (m) { const k = m[1].replace(/\s+/g, " "); n[k] = (n[k] || 0) + 1; } }); return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || ""; }
  const ko = s => { const [y, m, d] = s.split("-"); return y + "년 " + +m + "월 " + +d + "일 " + "일월화수목금토"[new Date(s + "T00:00:00Z").getUTCDay()] + "요일"; }, at = ms => { const t = new Date(ms + 7 * 36e5).toISOString(); return ko(t.slice(0, 10)) + ", " + t.slice(11, 16); }, one = s => String(s == null ? "" : s).replace(/\s+/g, " ").trim();
  // 지금 직원이 적는 아고다 기본 폼 그대로(대표 2027-01-02 "기본 폼만 유지되고 이름대신 아고다 - 자동배정"). 연락처 · 요청은 나중에 사람이 적는다
  const memo = r => ["아고다 - 자동배정", "", "예약 번호", one(r.no), "", "확정된 예약", "", "투숙객 이름", one(r.name), "", "투숙객 거주 국가", one(r.nat), "", "연락처 정보", "체크인", ko(r.ci) + ", 15:00", "", "체크아웃", ko(r.co) + ", 11:00", "", "", "예약 로그", "", "예약 생성일(방콕, UTC+7)", at(r.ms), "", "최종 변경:", at(r.ms), "", "", "객실 및 투숙 인원", "", "객실 종류 및 혜택", "1 X " + one(r.ko || BLD[r.bld] + " " + r.room), "", "KRW " + r.net.toLocaleString("en-US")].join("\n");
  // 자동 배정으로 넣은 칸인가(형광 테두리 — 칸 색은 그대로). 넣은 뒤 다른 방으로 옮겨져도 테두리가 따라간다
  const auto = b => /^아고다 - 자동배정\s*$/m.test(b.note || "");
  // 메일들 → 할 일. have = { 번호: { bld, room, s, e } }(예약표에 있는 것), was = { 번호: 1 }(전에 자동으로 넣은 것)
  function sort(list, have, was, rows, today) {
    const by = {}, o = { add: [], drop: [], hand: [], ask: [], had: 0, off: 0 }; list.forEach(r => { if (r.kind === "skip") return; const k = r.no || "?" + r.id; (by[k] = by[k] || []).push(r); });
    Object.keys(by).forEach(k => { const L = by[k].sort((a, b) => a.ms - b.ms || (a.kind === "cancel") - (b.kind === "cancel")), h = have[k], c = L.filter(r => r.kind === "cancel"), g = L.filter(r => r.kind === "change"), n = L.filter(r => r.kind === "new").pop(), b = L.filter(r => r.kind === "bad").pop();
      if (c.length || g.length) { const w = c.length ? "취소" : "변경", z = L[L.length - 1]; if (h && c.length) { const why = z.kind !== "cancel" ? "취소 메일 뒤에 다른 메일이 또 옴" : h.n > 1 ? "예약표에 같은 번호가 " + h.n + "칸" : h.ch && h.ch !== "아고다" ? "예약표에는 아고다가 아닌 예약" : h.s <= today ? "오늘 입실이거나 이미 묵는 예약" : z.ci && z.co && (z.ci !== h.s || z.co !== h.e) ? "메일 날짜가 예약표와 다름" : h.lock && !/메모에|분홍/.test(h.lock) ? h.lock : ""; if (!why) { o.drop.push({ no: k, h, name: h.name, mail: z.id, star: z.star, lock: h.lock || "", dated: !!(z.ci && z.co) }); return; } o.ask.push({ no: k, w, h, why, ci: z.ci, co: z.co }); return; } if (h || !r0(k)) o.ask.push({ no: k[0] === "?" ? "" : k, w, h, ci: z.ci, co: z.co }); else if (c.length) o.off++; else o.hand.push(Object.assign({}, n || b || g[0], { why: "변경 메일이 온 예약" })); return; }
      if (h) { o.had++; return; } const r = Object.assign({}, n || b); r.trash = L.filter(x => x.kind === r.kind).every(x => x.trash); r.star = L.some(x => x.kind === r.kind && x.star);   // 받은편지함에도 있으면 휴지통 표시를 하지 않는다
      if (!n) { o.hand.push(r); return; } r.type = typeOf(rows[r.bld] || [], r.room); const w = was[k] ? "전에 넣었는데 지금 예약표에 없음" : r.ci < today ? "이미 지난 입실일" : !r.type ? "예약표에 같은 이름의 타입이 없음" : ""; if (w) o.hand.push(Object.assign(r, { why: w })); else o.add.push(r); });
    o.drop.sort((a, b) => a.h.s < b.h.s ? -1 : 1); o.add.sort((a, b) => a.bld === b.bld ? a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : 0 : a.bld === "main" ? -1 : 1); return o;
  }
  const r0 = k => k[0] !== "?";
  // 윙스에 적을 것. rows = 목록 탭의 줄(넣은 순서) { id, bld, no, name, s, e, type, from, to, ok, back }. back = 되돌린 줄. 윙스에 지금 적혀 있을 방(w)과 예약표의 방(t)이 다른 것만 남는다
  function todo(rows, today) {
    const by = {}; rows.forEach(r => { const k = r.bld + "|" + (r.no || r.id); (by[k] = by[k] || []).push(r); }); const L = [], done = [];
    Object.values(by).forEach(g => { const live = g.filter(r => !r.back), z = live[live.length - 1] || g[g.length - 1]; if (z.e <= today) return; const s0 = g[0].from, ck = g.filter(r => r.ok), w = ck.length ? ck[ck.length - 1].to : s0, t = live.length ? z.to : s0, o = { ids: g.map(r => r.id), last: live.length ? z.id : "", bld: z.bld, no: z.no, name: z.name, s: z.s, e: z.e, type: z.type, w, t, at: (ck[ck.length - 1] || {}).at || "", can: live.length > 0 && !t, r: s0 || g.map(r => r.to).filter(x => x).pop() || "" }; if (w === t) { if (live.length && ck.length) done.push(o); return; } o.k = !t ? "off" : !w ? "new" : "move"; L.push(o); });
    // 방을 먼저 비워야 다음 예약이 들어간다 → 내 자리에 지금 있는 예약이 먼저
    const cut = (a, b) => a.s < b.e && b.s < a.e, out = [], left = L.slice(); while (left.length) { let i = left.findIndex(x => !left.some(y => y !== x && y.bld === x.bld && y.w && y.w === x.t && cut(x, y))); if (i < 0) { i = left.findIndex(x => x.k === "move"); if (i < 0) i = 0; left[i].swap = 1; } out.push(left.splice(i, 1)[0]); } const mv = out.filter(x => x.k !== "new"); return { move: mv, add: out.filter(x => x.k === "new"), done };
  }
  // 윙스에 적는 방 번호: 신관은 호수 앞에 3만(대표 2027-01-02 "0은 빼고 3812 1122호면 31122호 이런식"). 윙스 파일에는 30812 꼴도 있어 읽는 쪽(sdb decodeRoom)은 둘 다 812호로 읽는다
  const wingsNo = (bld, no) => (bld === "annex" ? "3" : "") + no;
  // 진단: 글자와 숫자를 가린 줄 모양만. 아는 이름표 글은 그대로
  const KEEP = /(Booking ID|Customer First Name|Customer Last Name|Country of Residence|Check-?in|Check-?out|Room Type|No\. of Rooms|Occupancy|No\. of Extra Bed|Adults?|Child(?:ren)?|Cancellation Policy|Reference Sell Rate|Net rate|incl\. taxes & fees|KRW|Main Building|New Wings?|Customer Notes|예약 번호|예약 ID|확정|취소|변경|고객 이름|고객 성|거주 국가|체크인|체크아웃|객실 종류|객실 수|인원 수|간이 침대 수|요금제명|취소 정책|입금 금액|세금 및 봉사료 포함|고객 관련 정보|고객 정보|전화 번호|이름)/gi;
  const mask = s => flat(s).split(KEEP).map((x, i) => i % 2 ? x : x.replace(/\d/g, "9").replace(/[가-힣]+/g, "가").replace(/\p{L}+/gu, m => m === "가" ? m : "x").replace(/(?:x[\s,.'&()\/-]*){3,}/g, "x… ")).join("").slice(0, 1500);
  OPS.Agoda = { parse, text, typeOf, koName, memo, auto, sort, todo, wingsNo, mask, nat, BLD };
})(typeof window !== "undefined" ? window : globalThis);

}
