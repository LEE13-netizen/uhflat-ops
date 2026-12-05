/* 메일 예약 자동 접수 — Google Apps Script(회사 계정에서 실행)
   예약 알림 메일을 5분마다 읽어 "사본 시트"의 [메일접수] 탭에 한 줄씩 넣는다.
   - 원본 시트·예약표는 건드리지 않는다. CONFIG.SHEET_ID 에는 반드시 사본 시트 주소를 넣는다.
   - 같은 메일은 한 번만 처리한다([메일기록] 탭에 메일 ID를 남김). 같은 예약번호의 새 예약 메일이 또 와도 줄을 다시 만들지 않는다.
   - 취소·변경 메일은 아직 견본이 없어 내용을 자동으로 고치지 않는다: 원래 줄에 "취소(또는 변경) 메일 받음"을 적고 색을 칠한다.
   - 메일 본문은 시트에 남기지 않는다. 연락처는 CONFIG.SAVE_PHONE 을 true로 바꿀 때만 넣는다.
   설치: tools/mail-booking/README.md
   읽기 규칙: parse.gs(= tools/mail-booking/parse.js 를 그대로 붙여 넣음) */

var CONFIG = {
  SHEET_ID: '',                 // ← 사본 시트 주소의 /d/ 와 /edit 사이 글자. 원본 ID를 넣지 마십시오
  TAB: '메일접수',
  LOG_TAB: '메일기록',
  LOOKBACK: '3d',               // 처음 실행(또는 기록이 없을 때) 최근 3일 메일을 본다
  OVERLAP_MIN: 30,              // 그 뒤로는 "지난 실행 30분 전 이후" 메일만 본다(Gmail 하루 읽기 한도 안에서 5분마다 돌게)
  SAVE_PHONE: false,            // 손님 연락처를 시트에 넣을지(기본: 넣지 않음)
  LABEL: 'OPS메일접수',         // 처리한 메일에 붙이는 Gmail 라벨(보기용. 중복 방지는 [메일기록]으로 함)
  SENDERS: [
    'naverbooking_noreply@navercorp.com', 'noreply@yeogi.com', 'no_reply@nol-universe.com', 'automated@airbnb.com',
    'no-reply@agoda.com', 'hotel@traveloka.com', 'noreply@mail.dida.com', 'noreply-bookings@webbeds.com',
    'noreply_htl@trip.com', 'service.uhc@urbanhost.co.kr'
  ]
};

var COLOR = { check: '#fff4c2', cancel: '#f8d0d0', change: '#d9e8fb' };

// 처음 한 번 실행: 탭·제목 줄·5분마다 실행을 만든다
function setup() {
  var ss = book_();
  tab_(ss, CONFIG.TAB, MailBooking.HEAD);
  tab_(ss, CONFIG.LOG_TAB, ['메일 ID', '처리 시각', '결과', '플랫폼', '예약번호']);
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'checkMail') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('checkMail').timeBased().everyMinutes(5).create();
  checkMail();
}
// 자동 실행 멈추기
function stop() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'checkMail') ScriptApp.deleteTrigger(t); });
}

function checkMail() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return;   // 앞 실행이 아직 도는 중
  try {
    var ss = book_(), sh = tab_(ss, CONFIG.TAB, MailBooking.HEAD), log = tab_(ss, CONFIG.LOG_TAB, ['메일 ID', '처리 시각', '결과', '플랫폼', '예약번호']);
    var seen = {}; colValues_(log, 1).forEach(function (v) { seen[v] = true; });
    var byNo = indexByNo_(sh);
    var label = GmailApp.getUserLabelByName(CONFIG.LABEL) || GmailApp.createLabel(CONFIG.LABEL);
    var props = PropertiesService.getScriptProperties(), last = +props.getProperty('lastRun') || 0, now = new Date();
    var since = last ? 'after:' + Math.floor((last - CONFIG.OVERLAP_MIN * 60e3) / 1000) : 'newer_than:' + CONFIG.LOOKBACK;
    var q = '{' + CONFIG.SENDERS.map(function (s) { return 'from:' + s; }).join(' ') + '} ' + since;
    var threads = GmailApp.search(q, 0, 100), logs = [];
    threads.forEach(function (th) {
      var touched = false;
      th.getMessages().forEach(function (m) {
        var id = m.getId(); if (seen[id]) return;
        var r = MailBooking.parse({ from: m.getFrom(), subject: m.getSubject(), body: m.getPlainBody(), date: m.getDate() });
        var res = apply_(sh, byNo, r, id);
        logs.push([id, now, res, r.platformName, r.bookingNo]); seen[id] = true;
        if (res !== '제외') touched = true;
      });
      if (touched) th.addLabel(label);
    });
    if (logs.length) log.getRange(log.getLastRow() + 1, 1, logs.length, logs[0].length).setValues(logs);
    trimLog_(log);
    props.setProperty('lastRun', String(now.getTime()));   // 끝까지 처리한 뒤에만 기록(중간에 멈추면 다음 실행이 같은 구간을 다시 봄 — 메일 ID로 중복은 막힘)
  } finally { lock.releaseLock(); }
}

// 결과 글자: 추가 · 추가(확인 필요) · 이미 있음 · 취소 표시 · 변경 표시 · 원래 줄 없음 · 제외 · 읽기 실패
function apply_(sh, byNo, r, id) {
  if (r.kind === '기타') return '제외';
  var key = r.platform + '|' + r.bookingNo;
  if (r.kind === '신규') {
    if (r.bookingNo && byNo[key]) return '이미 있음';
    var row = MailBooking.toRow(r, { id: id, savePhone: CONFIG.SAVE_PHONE });
    if (!r.ok) row[20] = '읽기 실패 — 메일을 직접 확인: ' + row[20];
    sh.appendRow(row);
    var n = sh.getLastRow(); if (r.bookingNo) byNo[key] = n;
    if (!r.ok || r.problems.length) sh.getRange(n, 1, 1, row.length).setBackground(COLOR.check);
    return !r.ok ? '읽기 실패' : r.problems.length ? '추가(확인 필요)' : '추가';
  }
  // 취소 · 변경: 원래 줄을 찾아 표시만 한다(날짜·객실은 사람이 확인 뒤 고침)
  var at = r.bookingNo && byNo[key];
  var note = r.kind + ' 메일 받음(' + r.receivedAt + ') — 확인 필요';
  if (at) {
    var H = MailBooking.HEAD, cNote = H.indexOf('확인할 것') + 1, cState = H.indexOf('투숙/취소') + 1;
    var prev = sh.getRange(at, cNote).getValue();
    sh.getRange(at, cNote).setValue(prev ? prev + ' / ' + note : note);
    if (r.kind === '취소') sh.getRange(at, cState).setValue('취소');
    sh.getRange(at, 1, 1, H.length).setBackground(r.kind === '취소' ? COLOR.cancel : COLOR.change);
    return r.kind + ' 표시';
  }
  var row2 = MailBooking.toRow(r, { id: id, savePhone: CONFIG.SAVE_PHONE });
  row2[20] = note + ' · 이 시트에 원래 예약 줄 없음' + (r.problems.length ? ' / ' + r.problems.join(' / ') : '');
  sh.appendRow(row2);
  sh.getRange(sh.getLastRow(), 1, 1, row2.length).setBackground(r.kind === '취소' ? COLOR.cancel : COLOR.change);
  return '원래 줄 없음';
}

// 오류를 찾을 때만: 가장 최근 예약 메일 1건이 어떻게 읽히는지 실행 기록(본인만 보임)에 남긴다. 시트에는 쓰지 않는다
function debugLatest() {
  var q = '{' + CONFIG.SENDERS.map(function (s) { return 'from:' + s; }).join(' ') + '} newer_than:7d';
  var th = GmailApp.search(q, 0, 1)[0]; if (!th) { Logger.log('최근 7일 예약 메일 없음'); return; }
  var m = th.getMessages().pop();
  var r = MailBooking.parse({ from: m.getFrom(), subject: m.getSubject(), body: m.getPlainBody(), date: m.getDate() });
  Logger.log(JSON.stringify(r, null, 1));
}

function book_() {
  if (!CONFIG.SHEET_ID) throw new Error('CONFIG.SHEET_ID 에 사본 시트 ID를 넣어 주십시오.');
  return SpreadsheetApp.openById(CONFIG.SHEET_ID);
}
function tab_(ss, name, head) {
  var sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(head); sh.setFrozenRows(1); sh.getRange(1, 1, 1, head.length).setFontWeight('bold'); }
  return sh;
}
function colValues_(sh, col) {
  var n = sh.getLastRow(); if (n < 2) return [];
  return sh.getRange(2, col, n - 1, 1).getValues().map(function (r) { return String(r[0]); });
}
function indexByNo_(sh) {
  var H = MailBooking.HEAD, n = sh.getLastRow(), out = {}; if (n < 2) return out;
  var plat = sh.getRange(2, H.indexOf('플랫폼') + 1, n - 1, 1).getValues(), no = sh.getRange(2, H.indexOf('예약번호') + 1, n - 1, 1).getValues();
  var name2key = {}; MailBooking.PLATFORMS.forEach(function (p) { name2key[p.name] = p.key; });
  for (var i = 0; i < n - 1; i++) { var k = name2key[plat[i][0]], b = String(no[i][0]).replace(/\s*\(확정.*$/, ''); if (k && b) out[k + '|' + b] = i + 2; }
  return out;
}
function trimLog_(log) {   // 기록은 최근 3,000건만 둔다(LOOKBACK보다 훨씬 김)
  var extra = log.getLastRow() - 1 - 3000; if (extra > 0) log.deleteRows(2, extra);
}
