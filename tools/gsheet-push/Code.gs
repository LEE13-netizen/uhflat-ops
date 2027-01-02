/* UHC OPS — 구글 청소표 → OPS 보내기(DB 규칙 0041, 설계 docs/구글연동-0041-설계.md 14장)
 * 이 파일이 기준이다(저장소 tools/gsheet-push/Code.gs). 붙여 넣은 내용을 고치지 않는다 — 고칠 일이 있으면 저장소에서 고쳐 다시 붙여 넣는다.
 * 하는 일(5분마다 깨어나되, 낮에는 정시마다 1번 · 새벽은 새 파일 1번 — 대표 결정 172 · 175): OPS에 오늘 파일 검색식을 물음 → 드라이브에서 오늘 "MMDD 청소표"를 찾음(이름 · 시각 · 상위 폴더만)
 *   → OPS가 "바뀌었으니 이 칸을 읽어라"라고 하면 그 칸만 읽어 보냄. 읽을 칸은 OPS 서버가 정한다(비번 · 연락처 칸은 목록에 없음).
 * 구글 권한: 드라이브 파일 이름 · 시각 보기, 시트 읽기(편집 없음), 바깥으로 보내기, 5분 실행 예약. (appsscript.json)
 * 비밀: 스크립트 속성 SYNC_SECRET에만 둔다. 채팅 · 메신저 · 저장소에 붙여 넣지 않는다.
 * (2026-12-11 결정 189 = 가) testContacts: 시험 폴더의 최근 「자동 생성 시험 …」 파일에 예약표 메모의 연락처를 넣음(구글 안에서만, 시트 쓰기 권한 필요).
 * (2026-12-24 대표 지시, [청소표 만들기] 버튼) OPS 버튼 요청이 있으면 5분 실행이 전날 청소표를 복사해 「MMDD 청소표」를 만든다(makeReal_). 같은 이름이 있으면 만들지 않는다(덮어쓰지 않음).
 *   비번 · 고정 메모는 이 스크립트 안에서만 전날 표 → 새 표로 옮긴다. 서버 · 로그에는 호수와 건수만. 연습 = makeTry(시험 폴더에만).
 * 대표가 누르는 함수: setup(처음 1번) · useProd(운영 추가) · stagingOff(시험 빼기) · status(최근 실행 시간) · newSecret(비밀 바꾸기)
 * (2026-12-09 예약표 연동, DB 규칙 0045) resvOn(10분마다 예약표 보내기 켜기, 처음엔 시험 DB만) · resvUseProd(운영 추가, 운영 0045 적용 뒤) · resvStagingOff · resvOff(끄기).
 *   예약표는 청소표와 따로 돈다(syncResv, 보낼 곳 RESV_TARGETS — 청소표 OPS_TARGETS와 별개).
 * (2026-12-23 해 넘김) 12/20 ~ 이듬해 봄에는 앞 해 · 새해 예약표를 따로 읽는다. 예약표 파일은 읽기만 한다(본사가 만드는 파일).
 *   예약표 칸 메모는 이 스크립트 안에서만 해석하고(대표 결정 91 = 나) 결과(칸 구조 · 판정 값 · 예약자 정보)만 보낸다. 메모 원문 · 비밀번호 칸은 보내지 않는다.
 */
var OPS_URLS = {
  staging: 'https://vgdavojjtfchdlfzngtk.supabase.co/functions/v1/gsheet-sync',
  prod: 'https://vtlzettgvppkjrvipvyj.supabase.co/functions/v1/gsheet-sync'
};
var RESV_URLS = {
  staging: 'https://vgdavojjtfchdlfzngtk.supabase.co/functions/v1/gsheet-resv',
  prod: 'https://vtlzettgvppkjrvipvyj.supabase.co/functions/v1/gsheet-resv'
};
var SETTLE_URLS = {   // 정산 연동(결정 270, DB 규칙 0072) — 예약표 정산 값을 하루 6번(08 · 11 · 14 · 17 · 20 · 23시, 바뀌었을 때만)
  staging: 'https://vgdavojjtfchdlfzngtk.supabase.co/functions/v1/gsheet-settle',
  prod: 'https://vtlzettgvppkjrvipvyj.supabase.co/functions/v1/gsheet-settle'
};
var PAPA_URLS = {   // PAPA 밴 예약(결정 545, DB 규칙 0109) — 하루 1번 07시(대표 지시 2026-12-28), 시트가 바뀌었을 때만
  staging: 'https://vgdavojjtfchdlfzngtk.supabase.co/functions/v1/gsheet-papa',
  prod: 'https://vtlzettgvppkjrvipvyj.supabase.co/functions/v1/gsheet-papa'
};
var P = PropertiesService.getScriptProperties();

// ---- 대표가 누르는 함수 ----
function setup() {
  if (!P.getProperty('SYNC_SECRET')) P.setProperty('SYNC_SECRET', makeSecret_());
  if (!P.getProperty('OPS_TARGETS')) P.setProperty('OPS_TARGETS', 'staging');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sync') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sync').timeBased().everyMinutes(5).create();
  console.log('설정 완료 — 5분마다 실행합니다. 보낼 곳: ' + P.getProperty('OPS_TARGETS'));
  console.log('아래 값을 Supabase → Edge Functions → Secrets 의 SYNC_CALL_SECRET 에 붙여 넣으세요(채팅 · 메신저에 붙여 넣지 마세요):');
  console.log(P.getProperty('SYNC_SECRET'));
}
function useProd() { setTargets_(['staging', 'prod']); }
function stagingOff() { setTargets_(['prod']); }
function newSecret() { P.setProperty('SYNC_SECRET', makeSecret_()); console.log('새 비밀(Supabase SYNC_CALL_SECRET도 이 값으로 바꾸세요):'); console.log(P.getProperty('SYNC_SECRET')); }
function resvOn() {
  if (!P.getProperty('SYNC_SECRET')) throw new Error('setup을 먼저 실행하세요');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncResv') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncResv').timeBased().everyMinutes(5).create();
  if (!P.getProperty('RESV_TARGETS')) P.setProperty('RESV_TARGETS', 'staging');
  console.log('예약표 보내기 켬 — 5분마다 수정 시각만 확인, 바뀌면 읽기(읽기 사이 최소 5분 — 하루 한도에 가까우면 10~20분, 청소표 실행과 따로). 보낼 곳: ' + P.getProperty('RESV_TARGETS'));
}
function resvUseProd() { P.setProperty('RESV_TARGETS', 'staging,prod'); console.log('예약표 보낼 곳: staging,prod'); }   // 운영 DB 0045 적용 뒤에만
function resvStagingOff() { P.setProperty('RESV_TARGETS', 'prod'); console.log('예약표 보낼 곳: prod'); }
function resvOff() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncResv') ScriptApp.deleteTrigger(t); });
  console.log('예약표 보내기 끔(청소표는 그대로)');
}
// 정산 연동(결정 270): 하루 6번 08 · 11 · 14 · 17 · 20 · 23시(한국, 2026-12-24 대표 결정 495 = 가 — 12/18 "08시 · 23시 2번"을 바꿈),
//   예약표 수정 시각이 바뀌었을 때만 지난달 · 이번 달 · 다음 달 정산 값을 보낸다. 지난 24시간 실행이 CAP_MIN분 이상이면 건너뛰고 서버에 까닭(budget)만 알린다.
//   트리거는 1시간마다 깨어나지만 그 시각 칸에서만(그날 칸마다 1번) 일한다 — 나머지 시각은 시간을 재기 전에 바로 끝남.
//   예약표 메모는 이 스크립트 안(Settle 파일의 정산 엔진 사본)에서만 읽고, OPS로는 정산 값 · 가짜 예약번호 · 뒤섞은 낱말만 보낸다(결정 91 · 272 = 가).
//   처음에는 시험 DB만(SETTLE_TARGETS = staging). 운영은 운영 DB 0072 적용 뒤 settleUseProd.
function settleOn() {
  if (!P.getProperty('SYNC_SECRET')) throw new Error('setup을 먼저 실행하세요');
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncSettle') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('syncSettle').timeBased().everyHours(1).create();
  if (!P.getProperty('SETTLE_TARGETS')) P.setProperty('SETTLE_TARGETS', 'staging');
  console.log('정산 연동 켬 — 하루 ' + SETTLE_HOURS.length + '번(' + SETTLE_HOURS.join(' · ') + '시), 예약표가 바뀌었을 때만. 보낼 곳: ' + P.getProperty('SETTLE_TARGETS'));
}
function settleOff() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'syncSettle') ScriptApp.deleteTrigger(t); });
  console.log('정산 연동 끔(청소표 · 예약표 연동은 그대로)');
}
function settleUseProd() { P.setProperty('SETTLE_TARGETS', 'staging,prod'); P.setProperty('SETTLE_DONE', ''); console.log('정산 보낼 곳: staging,prod'); }   // 운영 DB 0072 적용 뒤에만
function settleStagingOff() { P.setProperty('SETTLE_TARGETS', 'prod'); console.log('정산 보낼 곳: prod'); }
function syncSettleNow() { syncSettle_(true); }   // 대표가 지금 한 번(시간 · 바뀜 여부와 상관없이)
function syncSettle() { var t0 = Date.now(); try { syncSettle_(false); } finally { settleYearTick_(t0); csTick_(t0); } }   // 청소 정산(0102) · 지난 달 채우기(settleYear)는 같은 1시간 트리거에 얹음 — 새 트리거 없음
// 보내지 않고 재기만: 읽기 · 계산 · 묶음 크기 · 걸린 시간(값 · 메모 글은 기록하지 않음). 열쇠는 이 실행 안에서 만든 임시 값(OPS 열쇠 아님)
function settleDry() {
  var t0 = Date.now(), r = settleRead_();
  if (r.fail) { console.log('읽기 실패: ' + r.fail + ' ' + (r.why || GERR)); return; }
  var t1 = Date.now(), x = settleMerge_(r), t2 = Date.now();
  var out = stPayload_(x.E, { mac: stMac_(Utilities.getUuid()), months: x.months, hid: x.hid }), t3 = Date.now();
  console.log('읽기 ' + (t1 - t0) + 'ms · 응답 ' + r.kb + 'KB · 엔진 ' + (t2 - t1) + 'ms(칸 ' + x.cells + ' · 대조 대상 ' + x.rows + ') · 묶음 ' + (t3 - t2) + 'ms' + x.note);
  out.parts.forEach(function (p) { console.log('  ' + p.ym + ' ' + p.bld + ': 칸 ' + p.cells + ' · 밤 ' + p.nights + ' · 메모 ' + Object.keys(p.payload.memo).length + ' · 장부 ' + p.payload.ledger.length + ' · 점검 ' + p.payload.checks.length + ' · ' + Math.round(JSON.stringify(p.payload).length / 1024) + 'KB' + (p.cells ? '' : ' — 칸 0, 보내지 않음')); var H = p.payload.hid; if (H) console.log('    숨긴 객실 줄 ' + H.n + (H.skip ? ' — 빼지 않음(' + H.skip + ')' : '')); console.log('    ' + settleKb_(p.payload)); });
  console.log('글자로 적힌 금액 ' + stTextN_(out) + '칸');
  console.log('전체 ' + (Date.now() - t0) + 'ms');
}
// 금액이 글자로 적힌 칸 수(값 없음, 합친 칸은 1칸)
function stTextN_(out) { var o = {}; out.parts.forEach(function (p) { p.payload.nights.forEach(function (n) { if (n[2] === 'txt') o[n[1] + '|' + n[6]] = 1; }); }); return Object.keys(o).length; }
// 묶음 항목별 크기(KB, 값 없음). 메모는 한 메모에만 있는 낱말(t) · 낱말 번호(x) 몫, 따로 낱말 사전(tk, v2)
function settleKb_(pl) {
  var kb = function (v) { return Math.round(JSON.stringify(v === undefined ? null : v).length / 1024); }, t = 0, x = 0, n = 0;
  Object.keys(pl.memo || {}).forEach(function (g) { var M = pl.memo[g]; t += (M.t || '').length; x += (M.x || '').length; });
  if (pl.tk) n = pl.tk.length / 9;
  return '항목 KB: 칸 ' + kb(pl.cells) + ' · 밤 ' + kb(pl.nights) + ' · 합친 칸 ' + kb(pl.spans) + ' · 메모 ' + kb(pl.memo) + '(한 메모 낱말 ' + Math.round(t / 1024) + ' · 낱말 번호 ' + Math.round(x / 1024) + ') · 낱말 사전 ' + kb(pl.tk || '') + '(' + n + '개) · 월 집계 ' + kb(pl.book) + ' · 장부 ' + kb(pl.ledger) + ' · 점검 ' + kb(pl.checks) + ' · 번호 ' + kb([pl.r4, pl.rmap]);
}
var SETTLE_HOURS = [8, 11, 14, 17, 20, 23];
function syncSettle_(force) {
  var h = new Date(Date.now() + 9 * 3600e3).getUTCHours(), slot = kstDay_() + ' ' + h;
  if (!force && (SETTLE_HOURS.indexOf(h) < 0 || P.getProperty('SETTLE_SLOT') === slot)) return;
  if (!force) {
    P.setProperty('SETTLE_SLOT', slot);
    var used = Math.round(use24_());
    if (use24_() >= CAP_MIN) {
      P.setProperty('SETTLE_LAST', new Date().toISOString() + ' 건너뜀 — 지난 24시간 실행 ' + used + '분(한도 ' + CAP_MIN + '분)'); console.log('정산 건너뜀: 지난 24시간 실행 ' + used + '분');
      (P.getProperty('SETTLE_TARGETS') || 'staging').split(',').forEach(function (k) { if (SETTLE_URLS[k]) try { post_(SETTLE_URLS[k], P.getProperty('SYNC_SECRET'), { step: 'fail', code: 'budget' }); } catch (e) {} });   // 화면이 "건너뜀(구글 실행 한도)"을 보이게
      return;
    }
  }
  var run = +(P.getProperty('SETTLE_RUN') || 0);
  if (run && Date.now() - run < 20 * 60e3) return;   // 앞 실행이 아직 도는 중
  P.setProperty('SETTLE_RUN', String(Date.now()));
  var t0 = Date.now(), last = [];
  try {
    var secret = P.getProperty('SYNC_SECRET'); if (!secret) throw new Error('setup을 먼저 실행하세요');
    var targets = (P.getProperty('SETTLE_TARGETS') || 'staging').split(',').filter(function (k) { return SETTLE_URLS[k]; });
    if (!targets.length) return;
    var r = settleRead_();
    if (r.fail) { targets.forEach(function (k) { try { post_(SETTLE_URLS[k], secret, { step: 'fail', code: r.fail }); } catch (e) {} }); last.push('읽기 실패 ' + r.fail + ' ' + (r.why || GERR)); return; }
    var key = targets.join(',') + '|' + r.file.id + '|' + r.file.modifiedTime + '|' + r.months.join(',') + (r.neu ? '|' + r.neu.file.id + '|' + r.neu.file.modifiedTime : '');
    if (!force && P.getProperty('SETTLE_DONE') === key) { last.push('변경 없음 — 서버 안 부름'); return; }
    var x = settleMerge_(r);
    if (!x.cells) { targets.forEach(function (k) { try { post_(SETTLE_URLS[k], secret, { step: 'fail', code: 'head' }); } catch (e) {} }); last.push('예약표 칸 없음'); return; }
    var okAll = true, sent = settleSent_(force), skip = 0, empty = 0, txt = null;
    targets.forEach(function (k) {
      try {
        var salt = post_(SETTLE_URLS[k], secret, { step: 'salt' }).salt;
        if (!salt) throw new Error('열쇠 없음');
        var out = stPayload_(x.E, { mac: stMac_(salt), months: x.months, hid: x.hid }), got = [], mine = sent.t[k] || (sent.t[k] = {}); txt = stTextN_(out);
        out.parts.forEach(function (p) {
          if (!p.cells) { got.push(p.ym.slice(5) + p.bld.charAt(0) + ':empty'); empty++; return; }   // 칸 0 묶음은 보내지 않음 — 서버의 옛 자료를 빈 값으로 덮지 않게
          // 바뀐 묶음만 보냄(2026-12-18 Ops 9기): 오늘 이미 같은 묶음을 보냈으면 건너뜀. 하루 첫 실행 · syncSettleNow는 모두 보냄
          var id = p.ym + '|' + p.bld, fp = settleFp_(p.payload);
          if (mine[id] === fp) { got.push(p.ym.slice(5) + p.bld.charAt(0) + ':same'); skip++; return; }
          var d = post_(SETTLE_URLS[k], secret, { step: 'put', src_modified: x.mod(p.bld, p.ym), part: p });
          got.push(p.ym.slice(5) + p.bld.charAt(0) + ':' + d.status);
          if (d.status === 'fail') { okAll = false; delete mine[id]; } else mine[id] = fp;
        });
        if (r.half) { post_(SETTLE_URLS[k], secret, { step: 'fail', code: 'tab' }); }   // 637: 한 동 탭만 보임 — 보이는 동은 보냈고, 안 보이는 동은 옛 자료라는 것을 화면에
        if (x.hold) { okAll = false; post_(SETTLE_URLS[k], secret, { step: 'fail', code: 'gapi' }); }   // 새해 파일을 잠깐 못 읽음 — 새해 달은 안 보냈으니 다음 칸에 다시
        last.push(k + ' ' + got.join(' '));
      } catch (e) { okAll = false; last.push(k + ':오류'); console.error('정산 보내기 실패(' + k + '): ' + String(e && e.message || e).slice(0, 120)); }
    });
    P.setProperty('SETTLE_DONE', okAll ? key : '');
    P.setProperty('SETTLE_SENT', JSON.stringify(sent));
    last.push('읽기 ' + r.ms + 'ms · ' + r.kb + 'KB' + (skip ? ' · 같은 묶음 ' + skip + '개 안 보냄' : '') + (empty ? ' · 칸 0 묶음 ' + empty + '개 안 보냄' : '') + (txt === null ? '' : ' · 글자로 적힌 금액 ' + txt + '칸') + x.note);
  } catch (e) {
    last.push('전체 오류: ' + String(e && e.message || e).slice(0, 120));
    console.error(last[last.length - 1]);
    throw e;
  } finally {
    var ms = Date.now() - t0; useAdd_('settle', ms);
    P.setProperty('SETTLE_LAST', new Date().toISOString() + ' ' + Math.round(ms / 1000) + '초 ' + last.join(' '));
    P.setProperty('SETTLE_RUN', '0');
  }
}
// ---- 지난 달 채우기(2026-12-24, 1년치 비교) — 대표가 한 번 누르는 함수 ----
// 2026-01(서버가 1년만 두므로 이르면 12달 전)부터 지지난달까지를 두 달씩 읽어 보냄. 지난달부터는 위 정기 연동이 맡는다.
// 약 3분 30초(또는 채우기 몫 FILL_MIN)에서 멈추고 남은 달은 1시간 트리거가 저절로 이어서(다시 눌러도 이어짐). 다 끝난 뒤 다시 누르면 처음부터 다시 읽되 바뀐 묶음만 보낸다.
var SY_START = '2026-01', SY_RUN_MS = 210e3, SY_MIN_MS = 90e3, SY_TRY = 6;   // SY_MIN_MS = 두 달을 한 번 읽는 데 필요한 여유
function settleYear() { settleYear_(SY_RUN_MS, true); console.log('지난 달 채우기: ' + (P.getProperty('SETTLE_YEAR_LAST') || '')); }
function settleYearTick_(t0) {
  try { var s = syState_(); if (s && s.q.length && s.tries < SY_TRY && Date.now() - t0 < 100e3 && fillLeft_() >= SY_MIN_MS) settleYear_(SY_RUN_MS - (Date.now() - t0), false); }
  catch (e) { console.error('지난 달 채우기 실패: ' + String(e && e.message || e).slice(0, 120)); }
}
function syState_() { try { var s = JSON.parse(P.getProperty('SETTLE_YEAR') || 'null'); return s && s.q && s.fp ? s : null; } catch (e) { return null; } }
function syMonths_() { var end = ymAdd_(kstDay_().slice(0, 7), -2), a = ymAdd_(end, -10), out = [], m; for (m = a > SY_START ? a : SY_START; m <= end; m = ymAdd_(m, 1)) out.push(m); return out; }
function settleYear_(ms, press) {
  var run = +(P.getProperty('SETTLE_RUN') || 0); if (run && Date.now() - run < 20 * 60e3) { if (press) P.setProperty('SETTLE_YEAR_LAST', '다른 정산 실행이 도는 중 — 몇 분 뒤 다시 눌러 주세요'); return; }
  var t0 = Date.now(), last = [], s = syState_() || { q: [], fp: {}, tries: 0 }, secret = P.getProperty('SYNC_SECRET'), cap = fillLeft_();
  if (!secret) throw new Error('setup을 먼저 실행하세요');
  var targets = (P.getProperty('SETTLE_TARGETS') || 'staging').split(',').filter(function (k) { return SETTLE_URLS[k]; }), all = syMonths_(), save = function () { P.setProperty('SETTLE_YEAR', JSON.stringify(s)); };
  s.q = s.q.filter(function (m) { return all.indexOf(m) >= 0; }); if (press) { s.tries = 0; if (!s.q.length) s.q = all; } else s.tries++;
  save(); P.setProperty('SETTLE_RUN', String(Date.now()));
  try {
    var bad = {}, slow = 0, i, over = false;
    for (;;) {
      var rest = s.q.filter(function (m) { return !bad[m]; }); if (!rest.length) break;
      if (Date.now() - t0 + Math.max(slow, SY_MIN_MS) > cap) { over = true; break; }
      if (Date.now() - t0 + slow > ms) break;   // 앞 두 달에 걸린 만큼이 남지 않았으면 다음에
      var span = [rest[0]], t1 = Date.now(); if (rest[1] && rest[1] === ymAdd_(rest[0], 1) && rest[1].slice(0, 4) === rest[0].slice(0, 4)) span.push(rest[1]);
      var r = settleRead_(null, span), drop = function (why) { last.push(span.join('~') + ' ' + why + ' — 건너뜀'); s.q = s.q.filter(function (y) { return span.indexOf(y) < 0; }); save(); };
      if (r.fail === 'head') { drop('날짜 칸 없음'); continue; }
      if (r.fail) { last.push('읽기 실패 ' + r.fail + ' ' + (r.why || GERR)); break; }
      var x = settleMerge_(r), okM = {}, got = [], same = 0, sentN = 0; span.forEach(function (m) { okM[m] = true; });
      if (!x.cells) { drop('예약표 칸 없음'); continue; }
      for (i = 0; i < targets.length; i++) {
        var k = targets[i], mine = s.fp[k] || (s.fp[k] = {});
        try {
          var salt = post_(SETTLE_URLS[k], secret, { step: 'salt' }).salt; if (!salt) throw new Error('열쇠 없음');
          stPayload_(x.E, { mac: stMac_(salt), months: x.months, hid: x.hid }).parts.forEach(function (p) {
            var id = p.ym + '|' + p.bld, fp = settleFp_(p.payload); if (!p.cells) { got.push(id + ' 칸 0'); return; }
            if (mine[id] === fp) { same++; return; }
            var d = post_(SETTLE_URLS[k], secret, { step: 'put', src_modified: x.mod(p.bld, p.ym), part: p });
            if (d.status === 'fail') { okM[p.ym] = false; got.push(k + ' ' + id + ' 실패(' + (d.code || '') + ')'); } else if (d.status === 'hold') got.push(k + ' ' + id + ' 옛 자료 유지(' + (d.code || '') + ')'); else { mine[id] = fp; sentN++; }
          });
        } catch (e) { span.forEach(function (m) { okM[m] = false; }); got.push(k + ' 오류'); console.error('지난 달 채우기(' + k + '): ' + String(e && e.message || e).slice(0, 120)); }
      }
      span.forEach(function (m) { if (okM[m]) s.q = s.q.filter(function (y) { return y !== m; }); else bad[m] = 1; });
      save(); slow = Math.max(slow, Date.now() - t1);
      last.push(span.join('~') + ' 보냄 ' + sentN + (same ? ' · 그대로 ' + same : '') + (got.length ? ' · ' + got.join(', ') : ''));
    }
    last.push(s.q.length ? '남은 달 ' + s.q.join(' ') + (over ? ' — 실행 시간을 나눠 쓰느라 멈춤, 저절로 이어서' : s.tries >= SY_TRY ? ' — 여러 번 실패해 멈춤, 다시 눌러 주세요' : ' — 1시간 안에 저절로 이어서') : '모두 끝');
  } finally {
    var spent = Date.now() - t0; useAdd_('fill', spent); if (over) { s.tries = Math.max(0, s.tries - 1); save(); }
    P.setProperty('SETTLE_YEAR_LAST', new Date().toISOString() + ' ' + Math.round(spent / 1000) + '초 · ' + last.join(' / ')); P.setProperty('SETTLE_RUN', '0');
  }
}
// 오늘 보낸 묶음의 지문(보낼 곳마다 { '2026-12|main': 16글자 }). 날이 바뀌거나 force면 비움 = 하루 한 번은 모두 다시 보냄(서버 쪽이 비었을 때 대비)
function settleSent_(force) {
  var s = null; try { s = JSON.parse(P.getProperty('SETTLE_SENT') || 'null'); } catch (e) {}
  return !force && s && s.d === kstDay_() && s.t ? s : { d: kstDay_(), t: {} };
}
function settleFp_(payload) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(payload), Utilities.Charset.UTF_8), h = '';
  for (var i = 0; i < 8; i++) { var x = (b[i] & 255).toString(16); h += x.length < 2 ? '0' + x : x; }
  return h;
}
// 예약표 읽기(정산용): 연도 탭(본관 · 신관)의 A~K + (지난달 1일 − 15일 ~ 다음 달 말일) 날짜 칸을 값 · 수식 · 메모 · 칸 색 · 숫자 서식 · 합친 칸으로,
//   「플랫폼 색상」 탭은 A1:T200. 앞 15일은 지난달 1일에 걸친 숙박(합친 칸)을 온전히 읽기 위해서 — 보내는 달은 지난달 · 이번 달 · 다음 달만.
// 해 넘김(2026-12-23 재검수 467 B): 12/20 ~ 3/31에는 앞 해 · 새해 파일을 따로 읽는다(settleMerge_가 동 × 달마다 한쪽만 고름).
//   돌려줌: { file, api(앞 해 = 기본), neu: 없음 | { file, api } | { file, fail }, y1: '2027-01-01', months, ms, kb } | { fail, why }
// span(['2026-03', '2026-04'], 같은 해) = 지난 달 채우기(settleYear): 그 해 예약표 하나에서 그 달들만. 앞뒤 15일을 더 읽어 달을 걸친 숙박을 온전히 봄(보내는 것은 span 달만)
function settleRead_(D, span) {
  var t0 = Date.now(), T = D || kstDay_(), y = +T.slice(0, 4), m = +T.slice(5, 7), ym = function (k) { return new Date(Date.UTC(y, m - 1 + k, 1)).toISOString().slice(0, 7); };
  var q = "name contains '예약표' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false";
  var found = google_(function () { return { files: withBook_(gfetch_('https://www.googleapis.com/drive/v3/files?' + qs_({ q: q, fields: 'files(id,name,modifiedTime)', pageSize: '50', corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', orderBy: 'modifiedTime desc' }), '예약표 찾기').files) }; });
  if (found.fail) return { fail: found.fail === 'gperm' ? 'gperm' : 'gapi' };
  if (span) {
    var fy = +span[0].slice(0, 4), bk = bookYear_(T); if (bk && fy > bk) fy = bk;   // 624: 새해 달도 지금 쓰는 예약표에서
    // 637: 쓰는 예약표(번호)가 먼저. 그 해 이름의 다른 파일은 이름이 연도만 다를 때만(다른 지점 예약표를 읽지 않게)
    var pf = bookFile_(found.files), stem = function (v) { return nmOf_(v).replace(/\d+/g, '#'); }, fs = (found.files || []).filter(function (x) { return yrName_(x.name) === fy; });
    if (P.getProperty('BOOK_FILE')) fs = pf ? fs.filter(function (x) { return x.id === pf.id || stem(x.name) === stem(pf.name); }) : [];
    var f1 = fs.filter(function (x) { return pf && x.id === pf.id; })[0] || (fs.length > 1 ? null : fs[0] || pf); if (!f1) return { fail: 'nofile', why: fy + '년 예약표가 보이지 않음' };
    var o1 = settleFile_(f1, serOf_(span[0] + '-01') - 15, serOf_(ymAdd_(span[span.length - 1], 1) + '-01') + 14, span[0].slice(0, 4)); if (o1.fail) return o1;
    return { file: o1.file, api: o1.api, neu: null, y1: '', months: span, ms: Date.now() - t0, kb: o1.kb };
  }
  var pick = yrPick_(found.files, T, '03-31');
  if (!pick) return { fail: 'nofile', why: '후보 ' + found.files.length + '개' };
  if (!pick.old) {   // 앞 해 파일이 안 보임: 2/14까지는 12월 · 이어 묵는 숙박을 확인할 수 없어 보내지 않음(서버의 옛 자료 유지)
    if (T.slice(5) < '02-15' || T.slice(5) >= '12-20') return { fail: 'nofile', why: '앞 해 예약표가 보이지 않음' };
    pick = { old: pick.neu, neu: null, y1: '' };
  }
  var lo = serOf_(ym(-1) + '-01') - 15, hi = serOf_(ym(2) + '-01') - 1;
  var nlo = pick.neu ? Math.max(lo, serOf_(pick.y1)) : 0, two = pick.neu ? pair_(function () { return settleAsk_(pick.old, lo, hi); }, function () { return settleAsk_(pick.neu, nlo, hi, pick.y1.slice(0, 4)); }) : null;
  var o = two ? two[0] : settleFile_(pick.old, lo, hi), n = two ? two[1] : null;
  if (o.fail) return o;
  if (pick.neu) { n = n || settleFile_(pick.neu, nlo, hi, pick.y1.slice(0, 4)); n.file = pick.neu; }
  return { half: !!(o.half || n && n.half), file: o.file, api: o.api, neu: n, y1: pick.y1, multi: !!pick.multi, months: [ym(-1), ym(0), ym(1)], ms: Date.now() - t0, kb: o.kb + (n && n.kb || 0) };
}
function ymAdd_(ym, k) { return new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1)).toISOString().slice(0, 7); }
// ---- 파일 · 탭 이름을 너그럽게(대표 결정 637 = 가, docs/시트연동-파일찾기-637.md) ----
function nmOf_(v) { return String(v === null || v === undefined ? '' : v).normalize('NFC').replace(/\s+/g, ' ').trim(); }   // 서버 nm과 같게
// 청소표 이름 맞추기: 서버 clean-sync-core cleanRank · cleanPick과 글자까지 같은 규칙(tools/qa/sheet-pin-test.js가 비교)
var CLEAN_NOT_ = /사본|복사|copy|만드는|시험|연습|실험|test|백업|backup|이전|예전|옛|old|삭제|폐기|샘플|양식|임시/i;
function cleanRank_(name, iso) {
  var n = nmOf_(name); if (n === cleanName_(iso)) return 0;
  var m = /^(?:(20\d\d)년?[ ._-]*)?(\d\d)[ ._\/-]?(\d\d) ?청소표(.*)$/.exec(n);
  if (!m || (m[1] && m[1] !== iso.slice(0, 4)) || m[2] + m[3] !== iso.slice(5, 7) + iso.slice(8, 10) || CLEAN_NOT_.test(n)) return -1;
  return !m[4].trim() ? 1 : m[4].length <= 12 && !/\d/.test(m[4]) ? 2 : -1;
}
function cleanPick_(files, iso) {
  var L = (files || []).map(function (f) { return { f: f, k: cleanRank_(f.name, iso) }; }).filter(function (x) { return x.k >= 0; }), k = Math.min.apply(null, L.map(function (x) { return x.k; }));
  var A = L.filter(function (x) { return x.k === k; }).map(function (x) { return x.f; }); return { n: A.length, file: A.length === 1 ? A[0] : null };
}
function cleanQ_(iso) { return "name = '" + cleanName_(iso) + "' or name contains '" + cleanName_(iso).slice(0, 4) + "'"; }   // 드라이브 contains는 낱말의 앞부분만 맞춤
var CLEAN_OLD_MS = 20 * 864e5;   // 만든 지 이보다 오래된 같은 이름(작년 표)은 보지 않음 — 서버 MAX_AGE_MS와 같게
// 탭 이름 → '2026(본관)' 꼴(아니면 ''). 띄어쓰기 · 전각 괄호 · 맥에서 나뉜 자모만 너그럽게, 연도가 없으면 받지 않음
function tabKey_(title) { var t = nmOf_(title).replace(/（/g, '(').replace(/）/g, ')').replace(/\s+/g, ''); return /^\d{4}\((본관|신관)\)$/.test(t) ? t : ''; }
// 같은 동의 탭이 둘 이상인가 — 두 탭을 겹쳐 읽으면 새 탭에서 지운 예약이 옛 탭 값으로 되살아난다(637 시험) → 읽지 않고 멈춤
function tabTwice_(tabs) { var c = {}; return tabs.some(function (p) { var b = tabKey_(p.title).slice(4); c[b] = (c[b] || 0) + 1; return c[b] > 1; }); }
function yrName_(name) { name = nmOf_(name); var m = /^\d+\.\s*(\d{4})\s.*예약표$/.exec(name); return m && !/사본|복사본/.test(name) ? +m[1] : 0; }   // yrPick_과 같은 이름 규칙
function serOf_(iso) { return Math.round((Date.parse(iso + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5); }
// 예약표 파일 하나를 날짜 lo ~ hi(시트 날짜 숫자)만 읽음
function settleFile_(f, lo, hi, year) { var s = settleAsk_(f, lo, hi, year); while (s.reqs) s = s.next(fetchList_(s.reqs)); return s; }
// 단계로 나눔: { reqs, next(응답들) } → 다음 단계 또는 결과({ file, api, kb } | { fail, why }). 두 파일이면 pair_가 같은 단계를 함께 보낸다
function settleAsk_(f, lo, hi, year) {
  var tok = { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  var base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(f.id), nm = function (t) { return "'" + t.replace(/'/g, "''") + "'"; };
  var meta = google_(function () { return gfetch_(base + '?fields=' + encodeURIComponent('sheets.properties(title,hidden,gridProperties)'), '탭 보기'); });
  if (meta.fail) return { fail: meta.fail === 'gperm' ? 'gperm' : 'gapi' };
  var all = (meta.sheets || []).map(function (x) { return x.properties; });
  var tabs = all.filter(function (p) { return tabKey_(p.title) && !p.hidden; }), legendTab = all.filter(function (p) { return /플랫폼\s*색상/.test(p.title); })[0];
  tabs = yrTabs_(tabs, year);
  if (!tabs.some(function (p) { return /본관/.test(tabKey_(p.title)); })) return { fail: 'head', why: '연도 탭(본관) 없음' };   // 신관 탭만 보이면 엔진이 신관 방을 본관으로 읽음
  return { reqs: [Object.assign({ url: base + '/values:batchGet?' + tabs.map(function (p) { return 'ranges=' + encodeURIComponent(nm(p.title) + '!A1:' + colL_(p.gridProperties.columnCount) + '6'); }).join('&') + '&valueRenderOption=UNFORMATTED_VALUE' }, tok)], next: function (rs0) { var heads = rs0[0];
  if (heads.getResponseCode() !== 200) return { fail: heads.getResponseCode() === 403 ? 'gperm' : 'gapi', why: '머리 줄 ' + heads.getResponseCode() };
  var hv = (JSON.parse(heads.getContentText()).valueRanges || []).map(function (x) { return x.values || []; }), ranges = [];
  var used = [];
  tabs.forEach(function (p, i) {
    var rows = hv[i] || [], dr = -1, best = 0, c1 = -1, c2 = -1;
    rows.forEach(function (row, r) { var n = row.filter(function (v) { return typeof v === 'number' && v > 4e4 && v < 6e4; }).length; if (n > best) { best = n; dr = r; } });
    if (dr >= 0) (rows[dr] || []).forEach(function (v, c) { if (typeof v === 'number' && v >= lo && v <= hi) { if (c1 < 0) c1 = c; c2 = c; } });
    if (c1 < 0) return;
    used.push(p); ranges.push(nm(p.title) + '!A1:K' + p.gridProperties.rowCount, nm(p.title) + '!' + colL_(c1 + 1) + '1:' + colL_(c2 + 1) + p.gridProperties.rowCount);
  });
  if (!ranges.length) return { fail: 'head', why: '날짜 칸 없음' };
  if (tabTwice_(used)) return { fail: 'tabs', why: '같은 동의 탭이 둘 이상' };
  var half = !used.some(function (p) { return /신관/.test(tabKey_(p.title)); }) || !used.some(function (p) { return /본관/.test(tabKey_(p.title)); });
  if (legendTab) ranges.push(nm(legendTab.title) + '!A1:T200');
  var fields = 'sheets(properties(title),merges,basicFilter(filterSpecs,criteria),data(startRow,startColumn,rowMetadata(hiddenByUser),rowData(values(effectiveValue,userEnteredValue.formulaValue,note,userEnteredFormat(backgroundColor,numberFormat)))))';
  return { reqs: [Object.assign({ url: base + '?' + ranges.map(function (x) { return 'ranges=' + encodeURIComponent(x); }).join('&') + '&fields=' + encodeURIComponent(fields) }, tok)], next: function (rs1) { var res = rs1[0];
  if (res.getResponseCode() !== 200) return { fail: res.getResponseCode() === 403 ? 'gperm' : 'gapi', why: '읽기 ' + res.getResponseCode() };
  var txt = res.getContentText();
  return { file: f, api: JSON.parse(txt), kb: Math.round(txt.length / 1024), half: half };
  } };
  } };
}
// 새해 파일에 앞 해 탭이 함께 남아 있으면(복사해 만든 파일) 새해 탭만 — 두 해 탭을 겹쳐 읽지 않게. 새해 이름의 본관 탭이 없으면 그대로
function yrTabs_(tabs, year) { var t = year ? tabs.filter(function (p) { return tabKey_(p.title).slice(0, 4) === String(year); }) : []; return t.some(function (p) { return /본관/.test(tabKey_(p.title)); }) ? t : tabs; }
// ---- 해 넘김: 두 해 예약표 고르기 · 합치기(2026-12-23 재검수 467 B). 사실: 2026 파일의 날짜 줄은 2027-12-31까지 이어지고, 새해 파일은 본사가 새해 들어 만든다 ----
// 지금 쓰는 예약표의 해(대표 결정 624, 2026-12-31): 이 해 예약표만 읽고 새해 예약표는 고르지 않는다. 0 = 아래 해 넘김 규칙대로.
//   스위치는 서버 resv-sync-core BOOK_YEAR 한 곳 — syncResv가 답(book)을 받아 BOOK_YEAR 속성에 적어 둔다. 한 번도 못 받았으면 2026. 그 해와 다음 해에만 듣는다(서버와 같음)
function bookYear_(T) { var v = P.getProperty('BOOK_YEAR'), b = v ? +v : 2026, y = +T.slice(0, 4); return b && (y === b || y === b + 1) ? b : 0; }
// 쓰는 예약표(637): syncResv가 서버 답(use)을 적어 둔 파일 번호. 목록에 없으면 null — 다른 파일로 대신하지 않는다
// 쓰던 파일이 검색에 안 나오면(이름에서 「예약표」가 빠짐 등) 번호로 직접 물어 목록에 더한다. 휴지통 · 공유 풀림(404)이면 그대로 = 서버가 멈춰 알림. 구글이 잠깐 아픈 것(5xx · 429)은 오류로 올려 「사라짐」으로 오해하지 않게
function withBook_(files) {
  files = files || []; var id = P.getProperty('BOOK_FILE'); if (!id || files.some(function (x) { return x.id === id; })) return files;
  var f = null; try { f = gfetch_('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?' + qs_({ fields: 'id,name,modifiedTime,trashed', supportsAllDrives: 'true' }), '쓰던 예약표 보기'); } catch (e) { if (!e || e.gfail !== 'gperm') throw e; }
  return f && f.id === id && !f.trashed ? files.concat([{ id: f.id, name: f.name, modifiedTime: f.modifiedTime }]) : files;
}
function bookFile_(files) { var id = P.getProperty('BOOK_FILE'); return id ? (files || []).filter(function (x) { return x.id === id; })[0] || null : null; }
// files = 최근 수정 먼저. endMd('MM-DD')까지는 두 해를 함께 본다. → { old, neu, y1, multi } | null. 규칙은 서버 resv-sync-core pickFile과 같은 방향
function yrPick_(files, T, endMd) {
  var bk = bookYear_(T), pf = bookFile_(files); if (bk && P.getProperty('BOOK_FILE')) return pf ? { old: pf, neu: null, y1: '' } : null;
  var y = +T.slice(0, 4), md = T.slice(5), jan = md <= endMd;
  var of = function (yy) { return (files || []).filter(function (x) { return yrName_(x.name) === yy; }); };
  var b0 = bk && of(bk).length === 1 && of(bk)[0]; if (bk) return b0 ? { old: b0, neu: null, y1: '' } : null;
  if (!jan && md < '12-20') { var f = of(y)[0] || of(y - 1)[0]; return f ? { old: f, neu: null, y1: '' } : null; }
  var oy = jan ? y - 1 : y, o = of(oy)[0] || null, n = of(oy + 1), multi = false;
  if (n.length > 1 && o) { var same = n.filter(function (x) { return x.name.trim() === o.name.trim().replace(String(oy), String(oy + 1)); }); if (same.length === 1) n = same; else { n = []; multi = true; } }
  return o || n.length ? { old: o, neu: n[0] || null, y1: (oy + 1) + '-01-01', multi: multi } : null;
}
// 새해 파일이 그 달의 원본인가: 새해 달이고, 새 파일의 밤 수가 앞 해 파일의 95% 이상(앞 해 파일이 24시간 넘게 멈추고 새 파일만 바뀌면 50%) — 서버 resv-sync-core OWN · OWN_MOVED · STALE_H와 같은 값(작업 세션이 고른 값)
var YR_OWN = 0.95, YR_OWN_MOVED = 0.5, YR_STALE_MS = 24 * 3600e3;
function yrNew_(ym, y1, nOld, nNew, oldMod, newMod) {
  var a = Date.parse(oldMod), b = Date.parse(newMod), moved = a && b && Date.now() - a > YR_STALE_MS && b > a;
  return !!y1 && ym >= y1.slice(0, 7) && nNew > 0 && nNew >= nOld * (moved ? YR_OWN_MOVED : YR_OWN);
}
// settleRead_ 결과 → 묶음 만들기(stPayload_)에 넣을 엔진 하나. 파일마다 엔진을 따로 돌리고 동 × 달마다 한 파일 것만 쓴다 → 같은 밤을 두 번 세지 않음.
//   12월 = 늘 앞 해 파일. 1일에 나뉜 칸은 지금처럼 예약번호로 이어진다(엔진). 한 칸이 1/1을 넘어 합쳐져 있으면 그 숙박은 그 칸이 시작한 파일 것만(claim).
//   → { E, cells, rows, months(보낼 달), hold(새해 달을 못 보냄), mod(동, 달) = 원본 수정 시각, note(로그 글, 값 없음) }
function settleMerge_(r) {
  var Eo = ST_(stWb_(r.api)), lo = Eo.loadSheet(null, '예약표'), n = r.neu, y1m = String(r.y1 || '').slice(0, 7);
  var one = function (note, hold) { return { E: Eo, cells: lo.cells, rows: lo.rows, months: hold ? r.months.filter(function (m) { return m < y1m; }) : r.months, hold: !!hold, hid: function (b) { return stHidden_(r.api, b); }, mod: function () { return r.file.modifiedTime; }, note: note }; };
  if (!n) return one(r.multi ? ' · 새해 예약표가 여러 개라 고르지 못함 — 앞 해 파일로' : '');
  if (n.fail === 'gapi') return one(' · 새해 파일 읽기 실패(' + (n.why || GERR) + ') — 새해 달은 보내지 않음', true);
  if (n.fail) return one(' · 새해 파일을 쓰지 못함(' + n.fail + ' ' + (n.why || '') + ') — 앞 해 파일로');
  var En = ST_(stWb_(n.api)), ln = En.loadSheet(null, '예약표');
  if (!ln.cells) return one(' · 새해 파일이 비어 있음 — 앞 해 파일로');
  var so = Eo.state(), sn = En.state(), B = function (room) { return Number(room) >= 3000 ? 'annex' : 'main'; }, add = function (d, k) { return new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10); };
  var count = function (st) { var c = {}; (st.sheetNights || []).forEach(function (x) { if (x.k === 'sold') { var k = B(x.room) + '|' + String(x.d).slice(0, 7); c[k] = (c[k] || 0) + 1; } }); return c; };
  var co = count(so), cn = count(sn), memo = {}, claim = {}, diff = 0;
  var own = function (b, ym) { var k = b + '|' + ym; return memo[k] || (memo[k] = yrNew_(ym, r.y1, co[k] || 0, cn[k] || 0, r.file.modifiedTime, n.file.modifiedTime) ? 'n' : 'o'); };
  [['o', so, sn], ['n', sn, so]].forEach(function (z) {
    var other = null;
    (z[1].sheetSpans || []).forEach(function (s) {
      var b = B(s.room), ad = String(s.ad), end = add(ad, (s.n || 1) - 1), days = [];
      if (own(b, ad.slice(0, 7)) !== z[0]) return;
      for (var d = ad; d <= end; d = add(d, 1)) if (own(b, d.slice(0, 7)) !== z[0]) days.push(d);
      if (!days.length) return;
      if (!other) { other = {}; (z[2].sheetNights || []).forEach(function (x) { other[x.room + '|' + x.d] = x; }); }
      (s.rooms || [s.room]).forEach(function (rm) {
        var hit = days.map(function (d) { return other[rm + '|' + d]; }).filter(Boolean);
        if (hit.length && !(hit.length === days.length && hit[0].ad === days[0] && hit[0].n === days.length * (s.rooms ? s.rooms.length : 1))) { diff++; return; }   // 두 파일이 다르게 적음 — 달마다 자기 파일 것
        days.forEach(function (d) { claim[rm + '|' + d] = z[0]; });
      });
    });
  });
  var mine = function (src, room, d) { return (claim[room + '|' + d] || own(B(room), d.slice(0, 7))) === src; };
  var join = function (key, day) {   // 엔진과 같은 순서: 본관 → 신관, 그 안은 앞 해 → 새해
    var out = []; ['main', 'annex'].forEach(function (b) { [['o', so], ['n', sn]].forEach(function (z) { (z[1][key] || []).forEach(function (x) { if (B(x.room) === b && mine(z[0], x.room, day(x))) out.push(x); }); }); }); return out;
  };
  var bo = so.sheetBooks || { main: so.sheetBook }, bn = sn.sheetBooks || { main: sn.sheetBook }, books = {}, misc = [], cur = r.months[1];
  ['main', 'annex'].forEach(function (b) {
    var x = { o: bo[b], n: bn[b] }, base = x[own(b, cur)] || x.o || x.n; if (!base) return;
    var k = books[b] = { R: base.R, days: {}, months: {}, issues: [] };
    ['o', 'n'].forEach(function (z) { var bk = x[z]; if (!bk) return;
      Object.keys(bk.days || {}).forEach(function (d) { if (own(b, d.slice(0, 7)) === z) k.days[d] = bk.days[d]; });
      Object.keys(bk.months || {}).forEach(function (m) { if (own(b, m) === z) k.months[m] = bk.months[m]; });
      (bk.issues || []).forEach(function (i) { if (i.month ? own(b, i.month) === z : bk === base) k.issues.push(i); }); });
    Object.keys(k.days).sort().forEach(function (d) { if (k.days[d].misc) misc.push({ date: d, amount: k.days[d].misc }); });   // 기타 결제 = 장부의 그날 「매출 반영」 줄 합(엔진 miscFeeRows와 같은 줄)
  });
  var dates = {}; (so.sheetDates || []).concat(sn.sheetDates || []).forEach(function (d) { dates[d] = 1; });
  var st = { sheetCells: join('sheetCells', function (x) { return stYmd_(x.date); }), sheetNights: join('sheetNights', function (x) { return String(x.d); }), sheetTexts: join('sheetTexts', function (x) { return x.d; }), sheetSpans: so.sheetSpans === null || sn.sheetSpans === null ? null : join('sheetSpans', function (x) { return String(x.ad); }), sheetBooks: books, sheetBook: books.main, sheetDates: Object.keys(dates).sort(), miscFeeRows: misc };
  var dualE = Eo.roomBld(101) === 'main' ? Eo : En, colE = own('main', cur) === 'n' ? [En, Eo] : [Eo, En];
  var txt = []; r.months.forEach(function (m) { if (m >= y1m) ['main', 'annex'].forEach(function (b) { txt.push(+m.slice(5) + '월 ' + (b === 'main' ? '본관' : '신관') + ' ' + (own(b, m) === 'n' ? '새해' : '앞 해') + '(' + (cn[b + '|' + m] || 0) + '/' + (co[b + '|' + m] || 0) + '박)'); }); });
  return { E: { state: function () { return st; }, roomBld: dualE.roomBld, findChannelDef: Eo.findChannelDef, resNoOrderKey: Eo.resNoOrderKey, cmPayOf: Eo.cmPayOf, getPlatformColors: function () { return colE[0].getPlatformColors() || colE[1].getPlatformColors(); } },
    cells: st.sheetCells.length, rows: lo.rows + ln.rows, months: r.months, hold: false, hid: function (b, m) { return stHidden_(own(b, m) === 'n' ? n.api : r.api, b); }, mod: function (b, m) { return own(b, m) === 'n' ? n.file.modifiedTime : r.file.modifiedTime; },
    note: ' · 두 해 파일: ' + txt.join(' · ') + (diff ? ' · 해를 넘는 한 칸이 두 파일에서 다름 ' + diff + '건' : '') };
}
// ---- 청소 정산: 드라이브의 청소표 → OPS(DB 규칙 0102, docs/청소정산-드라이브자동-설계.md) ----
// 구글은 읽기만 한다(파일을 만들거나 고치지 않음). 방마다 판정 결과만 보내고 비번 · 연락처 칸은 읽지 않으며 메모 · 담당 이름은 보내지 않는다(Settle 파일 csRead_).
// 처음: CS_QUEUE의 달을 차례로 모두 읽음(지난 달 정산 채우기가 끝난 뒤, 채우기 몫 FILL_MIN 안에서 나눠 이어서). 그 뒤: 하루 2번(09시 · 22시) 이번 달(10일까지는 지난달도)에서 수정 시각이 바뀐 파일만.
// 어디까지 읽었는지는 서버가 가진 원본 수정 시각으로 안다 → 스크립트 기록이 지워져도, 보낼 곳이 늘어도(settleUseProd) 빠진 날짜만 저절로 채운다. 보낼 곳 = 정산과 같음(SETTLE_TARGETS).
// CS_VER = 읽는 방식의 판. 올리면 이미 읽은 파일도 다시 읽는다(끝난 달도 다시 줄 세움 — csQueue_). c2(2026-12-25) = 정산 탭에 같은 날짜 표가 두 벌이면 나눈 표 하나만 · c3(2026-12-27) = "13-21 1208"처럼 시간 뒤에 호수가 이어진 메모와, 시트가 날짜로 바꿔 둔 "11-15" 메모의 시간을 읽음
// CS_GAP = 파일 하나에 쓰는 최소 시간(구글 읽기 한도 1분 60번, 파일 하나 = 3번 → 1분 15개). 그래도 한도에 걸리면 CS_REST만큼 쉬고 그 파일을 한 번 더
var CS_VER = 'c3', CS_GAP = 4e3, CS_REST = 61e3, CS_HOURS = [9, 22], CS_FIRST = ['2026-12', '2026-11', '2026-10', '2026-09'], CS_RUN_MS = 4 * 60e3;
// 대표가 누르는 함수: 지금 이어서 채우기(처음 채우기 + 이번 달). 4분 안에 못 끝내면 다음 시간에 저절로 이어진다
function cleanSettleNow() { csRun_(true); console.log('청소 정산: ' + (P.getProperty('CS_LAST') || '')); }
// 대표가 누르는 함수(2026-12-28): 9월에서 못 읽은 날(신관 9/19 · 9/20)과 12/4(메모 "10-1630")만 다시 읽음. 그 밖에 바뀌지 않은 날은 열지 않는다
function cleanSettleFix() { P.setProperty('CS_AGAIN', '2026-12-04'); var q = csQueue_(); if (q.indexOf('2026-09') < 0) q.push('2026-09'); P.setProperty('CS_QUEUE', q.join(',')); P.setProperty('CS_QVER', CS_VER); cleanSettleNow(); }
// 보내지 않고 읽어 보기만: 이번 달 날짜마다 "청소표에서 센 건수 / 정산 탭 건수 · 다른 칸 수"(값 · 이름 · 금액 없음)
// 편집기의 [실행]은 값을 넣을 수 없어 11월 · 10월 · 9월은 이름이 다른 함수로 누른다
function cleanDry11() { cleanSettleDry('2026-11'); }
function cleanDry10() { cleanSettleDry('2026-10'); }
function cleanDry09() { cleanSettleDry('2026-09'); }
function cleanSettleDry(ym) {
  ym = typeof ym === 'string' ? ym : kstDay_().slice(0, 7);
  var t0 = Date.now(), L = csList_(ym), out = [], S = {}, sum = { skip: 0, extra: 0, time: 0, empty: 0, neg: 0, same: 0, cmp: 0, diff: 0 }, tab = null, days = Object.keys(L.files).sort();
  if (L.fail) { console.log('드라이브 읽기 실패: ' + GERR); return; }
  var rows = days.map(function (d) { if (Date.now() - t0 > 5 * 60e3) return null; var r = csFile_(L.files[d], d); if (!r.fail) tab = r; return { d: d, r: r }; }).filter(Boolean);
  rows.forEach(function (x) { ['main', 'annex'].forEach(function (b) {
    var p = x.r.parts && x.r.parts[b], T = tab && tab.parts[b] && tab.parts[b].tab[x.d]; if (!p) { out.push(x.d + ' ' + b + ': 읽지 못함 ' + (x.r.fail || (x.r.codes || {})[b])); return; }
    var c = csCount_(p), n = 0, diff = 0; Object.keys(c).forEach(function (k) { n += c[k]; });
    var ex = T && T.extra, why = [], dv = 0, filled = T && Object.keys(T).some(function (k) { return k !== 'extra'; });
    if (filled) {
      if (b === 'main' && !T['배달']) { dv = (T['D|재실'] || 0) - (c['D|재실'] || 0); if (dv > 0) dv = Math.max(0, dv - p.list.filter(function (x) { return x[1] === 'D' && x[2] === '재실' && x[3] === 0 && ['omit', 'canc', 'clnx', 'noin', 'cut', 'stay', 'dlv'].indexOf(x[4]) >= 0; }).length); if (dv >= 0) c['D|재실'] = (c['D|재실'] || 0) + dv; else sum.neg++; } else dv = T['배달'] || 0;   // 본관은 사람이 배달을 D 재실에 합쳐 적음
      var K = {}; Object.keys(c).concat(Object.keys(T)).forEach(function (k) { if (k !== '배달' && k !== 'extra') K[k] = 1; });
      Object.keys(K).sort().forEach(function (k) { var d1 = (c[k] || 0) - (T[k] || 0), z = S[b + ' ' + k] = S[b + ' ' + k] || { ok: 0, no: 0, more: 0, less: 0 }; if (d1) { z.no++; if (d1 > 0) z.more += d1; else z.less -= d1; } else z.ok++; if (d1) { diff++; why.push(k + ' ' + (c[k] || 0) + '→' + (T[k] || 0)); } });
    }
    if (filled) { sum.cmp++; sum.diff += diff; if (!diff) sum.same++; }
    var sk = p.iss.filter(function (i) { return i[0] === 'skipdone'; }).length; sum.skip += sk; if (ex) sum.extra++; if (!filled) sum.empty++; sum.time += p.iss.filter(function (i) { return i[0] === 'timeval'; }).length;
    out.push(x.d + ' ' + b + ': 청소표 ' + n + (filled ? ' · 다른 칸 ' + diff + (diff ? ' [' + why.join(', ') + ']' : '') + ' · 배달' + (b === 'main' && !T['배달'] ? '(추정) ' : ' ') + (dv < 0 ? '셀 수 없음' : dv) : ' · 정산 탭 비어 있음') + (sk ? ' · 완료인데 제외 ' + sk : '') + (ex ? ' · 안 들어간 줄 ' + ex : '') + ' · 시각 메모 ' + p.iss.filter(function (i) { return i[0] === 'timeval'; }).length + (p.dm ? ' · 날짜 칸 다름' : ''));
  }); });
  for (var i = 0; i < out.length; i += 20) console.log(out.slice(i, i + 20).join('\n'));   // 기록 한 칸이 길면 잘려서 나눠 찍음
  console.log('[' + ym + ' 비교표] 동 · 구분 · 종류: 같은 날 / 다른 날(청소표가 많음 · 적음)\n' + Object.keys(S).sort().map(function (k) { var z = S[k]; return k + ': ' + z.ok + ' / ' + z.no + (z.no ? ' (+' + z.more + ' · -' + z.less + ')' : ''); }).join('\n')
    + '\n완료인데 제외된 방 ' + sum.skip + '실 · 나이트/청소 차감 줄에 값 있는 날 ' + sum.extra + ' · 시각 값 메모 ' + sum.time + '실 · 정산 탭이 빈 날(동마다) ' + sum.empty + ' · 본관 배달을 셀 수 없는 날 ' + sum.neg);
  console.log('파일 ' + rows.length + ' / ' + days.length + '개 · ' + Math.round((Date.now() - t0) / 1000) + '초' + (L.dup.length ? ' · 같은 이름 2개라 건너뜀 ' + L.dup.length + '일' : ''));
  console.log('▶ 합계 ' + ym + ': 같은 날 ' + sum.same + '/' + sum.cmp + '(날짜 × 동) · 다른 칸 ' + sum.diff + (rows.length < days.length ? ' · 시간이 모자라 ' + (days.length - rows.length) + '일은 못 읽음' : ''));
}
function csCount_(p) { var c = {}; p.list.forEach(function (x) { if (x[3] === 1 && x[1]) { var k = x[1] + '|' + x[2]; c[k] = (c[k] || 0) + 1; } }); return c; }
function csTick_(t0) {
  try {
    var h = new Date(Date.now() + 9 * 3600e3).getUTCHours(), slot = kstDay_() + ' ' + h, reg = CS_HOURS.indexOf(h) >= 0 && P.getProperty('CS_SLOT') !== slot;
    if (!reg && !csFillOk_()) return;
    if (use24_() >= CAP_MIN) { P.setProperty('CS_LAST', new Date().toISOString() + ' 건너뜀 — 지난 24시간 실행 ' + Math.round(use24_()) + '분'); return; }
    if (CS_HOURS.indexOf(h) >= 0) P.setProperty('CS_SLOT', slot);
    csRun_(false, t0);
  } catch (e) { console.error('청소 정산 실패: ' + String(e && e.message || e).slice(0, 120)); }   // 정산 · 청소표 · 예약표 연동에 영향 없음
}
function csQueue_() { var v = P.getProperty('CS_QUEUE'); return v === null || P.getProperty('CS_QVER') !== CS_VER ? CS_FIRST.slice() : v.split(',').filter(Boolean); }
function csFillOk_() { var y = syState_(); return csQueue_().length > 0 && !(y && y.q.length && y.tries < SY_TRY) && fillLeft_() >= 60e3; }
function csRun_(force, from) {
  var run = +(P.getProperty('CS_RUN') || 0); if (run && Date.now() - run < 10 * 60e3) { P.setProperty('CS_LAST', '앞 실행이 아직 도는 중 — 끝난 뒤 다시'); return; }
  P.setProperty('CS_RUN', String(Date.now()));
  var t0 = Date.now(), last = [], reg = 0, fill = 0, fcap = csFillOk_() ? fillLeft_() : 0,
    left = function (more) { var n = Date.now() + (more || 0); return n - t0 < CS_RUN_MS && n - (from || t0) < 320e3; };   // 한 실행 6분 한도 — 앞의 정산 · 지난 달 채우기까지 합쳐서
  try {
    var secret = P.getProperty('SYNC_SECRET'); if (!secret) throw new Error('setup을 먼저 실행하세요');
    var targets = (P.getProperty('SETTLE_TARGETS') || 'staging').split(',').filter(function (k) { return SETTLE_URLS[k]; }), t = kstDay_(), cur = t.slice(0, 7), h = new Date(Date.now() + 9 * 3600e3).getUTCHours();
    var q = csQueue_(), now = force || CS_HOURS.indexOf(h) >= 0 ? [cur] : [];
    if (now.length && +t.slice(8) <= 10) now.push(new Date(Date.UTC(+cur.slice(0, 4), +cur.slice(5) - 2, 1)).toISOString().slice(0, 7));
    now.concat(q.filter(function (m) { return now.indexOf(m) < 0; })).forEach(function (ym) {
      if (!left()) return;
      var isF = q.indexOf(ym) >= 0, m0 = Date.now(); if (isF && fill >= fcap) return;   // 처음 채우는 달은 채우기 몫에서
      var r = csMonth_(ym, targets, secret, isF ? function (more) { return left(more) && fill + Date.now() + (more || 0) - m0 < fcap; } : left); if (isF) fill += Date.now() - m0; last.push(ym.slice(2) + ' ' + r.note);
      if (r.done && q.indexOf(ym) >= 0) { q = q.filter(function (m) { return m !== ym; }); P.setProperty('CS_QUEUE', q.join(',')); P.setProperty('CS_QVER', CS_VER); }
    });
    if (q.length) last.push('남은 달 ' + q.join(' ') + ' — 다음 시간에 이어서');
  } catch (e) { last.push('오류 ' + String(e && e.message || e).slice(0, 100)); console.error(last[last.length - 1]); }
  finally { var ms = Date.now() - t0; useAdd_('cs', ms - fill); if (fill) useAdd_('fill', fill); P.setProperty('CS_LAST', new Date().toISOString() + ' ' + Math.round(ms / 1000) + '초 · ' + last.join(' / ')); P.setProperty('CS_RUN', '0'); }
}
// 한 달: 목록 → 서버가 가진 것과 비교 → 바뀐 파일만 읽어 보냄. done = 모든 보낼 곳이 그 달을 다 가짐(읽지 못한 파일은 까닭을 남기고 다음 정기 때 다시)
function csMonth_(ym, targets, secret, left) {
  var L = csList_(ym); if (L.fail) return { note: '드라이브 ' + L.fail, done: false };
  var days = Object.keys(L.files).sort(), need = {}, bad = [], done = true, n = 0, fails = 0, stop = false, at = 0;
  targets.forEach(function (k) {
    try {
      var r = post_(SETTLE_URLS[k], secret, { step: 'clean-list', ym: ym, days: days, dup: L.dup }); if (r.status !== 'ok') throw new Error(r.code || r.status);
      days.forEach(function (d) { if ((r.known || {})[d] !== csMark_(L.files[d])) (need[d] = need[d] || []).push(k); });
    } catch (e) { bad.push(k); done = false; }   // 그 보낼 곳만 건너뜀(운영 DB 적용 전 등)
  });
  var again = P.getProperty('CS_AGAIN') || ''; if (L.files[again]) need[again] = targets.slice();   // 한 번만 다시 읽을 날(cleanSettleFix) — 다 보낸 뒤 비움
  Object.keys(need).sort().reverse().forEach(function (d) {   // 최근 날짜 먼저
    if (stop || !left()) { done = false; return; }
    var w = at ? at + CS_GAP - Date.now() : 0; if (w > 0) Utilities.sleep(w); at = Date.now();
    var f = L.files[d], r = csFile_(f, d);
    if (r.fail === 'gquota') { if (left(CS_REST + 15e3)) { Utilities.sleep(CS_REST); at = Date.now(); r = csFile_(f, d); } if (r.fail === 'gquota') stop = true; }   // 1분 읽기 한도: 쉬고 한 번 더, 그래도면 이번 실행은 그만(다음 시간에 이어서)
    if (r.fail === 'gquota' || r.fail === 'google') { done = false; fails++; return; }   // 잠깐 오류 — 다음에 다시
    var codes = r.fail ? { main: r.fail, annex: r.fail } : r.codes; if (codes.main || codes.annex) fails++;
    need[d].forEach(function (k) {
      try { var a = post_(SETTLE_URLS[k], secret, { step: 'clean-put', date: d, chain: f.chain, mark: csMark_(f), modified: f.modifiedTime, parts: r.parts || {}, codes: codes }); if (a.status !== 'ok') { done = false; if (bad.indexOf(k + ' ' + a.code) < 0) bad.push(k + ' ' + a.code); } }
      catch (e) { done = false; if (bad.indexOf(k) < 0) bad.push(k); }
    });
    n++;
  });
  if (done && L.files[again]) P.setProperty('CS_AGAIN', '');
  return { done: done, note: '파일 ' + days.length + ' · 읽음 ' + n + (fails ? ' · 읽지 못한 것 ' + fails : '') + (L.dup.length ? ' · 같은 이름 ' + L.dup.length : '') + (bad.length ? ' · 보내기 실패 ' + bad.join(',') : '') };
}
function csMark_(f) { return CS_VER + '|' + f.modifiedTime; }
// 그 달 "MMDD 청소표" 목록. 이름에 해가 없어 만든 날이 그 날짜 앞뒤 20일 안인 것만(작년 같은 이름 파일 거르기). 같은 날짜가 2개면 읽지 않음
function csList_(ym) {
  var n = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)).getUTCDate(), t = kstDay_(), days = [], out = { files: {}, dup: [] }, i, d;
  for (i = 1; i <= n; i++) { d = ym + '-' + (i < 10 ? '0' : '') + i; if (d <= t) days.push(d); }
  if (!days.length) return out;
  var lo = new Date(Date.parse(ym + '-01T00:00:00+09:00') - CLEAN_OLD_MS).toISOString().slice(0, 19) + 'Z';
  var q = '(' + days.map(function (x) { return "name contains '" + cleanName_(x).slice(0, 4) + "'"; }).join(' or ') + ") and createdTime > '" + lo + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false", tok = '';
  var r = google_(function () { var all = []; do { var g = gfetch_('https://www.googleapis.com/drive/v3/files?' + qs_({ q: q, fields: 'nextPageToken,files(id,name,createdTime,modifiedTime,parents)', pageSize: '100', corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true' }) + (tok ? '&pageToken=' + encodeURIComponent(tok) : ''), '청소표 목록'); all = all.concat(g.files || []); tok = g.nextPageToken || ''; } while (tok);
    days.forEach(function (x) { var p = cleanPick_(all.filter(function (f) { return Math.abs(Date.parse(f.createdTime) - Date.parse(x + 'T00:00:00+09:00')) <= CLEAN_OLD_MS; }), x); if (p.n > 1) { out.dup.push(x); return; } if (p.file) { p.file.chain = chainOf_((p.file.parents || [])[0]); out.files[x] = p.file; } }); return {}; });
  if (r.fail) out.fail = r.fail;
  return out;
}
function csFile_(f, day) {
  return google_(function () {
    var meta = gfetch_('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(f.id) + '?fields=' + encodeURIComponent('sheets.properties(title,gridProperties(rowCount))'), '청소표 탭');
    return csRead_((meta.sheets || []).map(function (x) { return x.properties; }), function (ranges) { return batchGet_(f.id, ranges).values; }, day);
  });
}
function status() {
  console.log('지난 24시간 실행 시간: ' + [['clean', '청소표'], ['resv', '예약표'], ['settle', '정산'], ['cs', '청소 정산'], ['papa', 'PAPA'], ['fill', '채우기']].map(function (x) { return x[1] + ' ' + (Math.round(use24_(x[0]) * 10) / 10) + '분'; }).join(' · ') + ' · 합계 ' + (Math.round(use24_() * 10) / 10) + '분(한도 ' + CAP_MIN + '분, 구글 90분) · 예약표 읽기 간격 지금 ' + Math.round(resvGap_()) + '분 · 한 번 읽기 ' + Math.round(+(P.getProperty('RESV_ONE') || 0) / 1000) + '초');
  if (P.getProperty('SETTLE_LAST')) console.log('정산(' + (P.getProperty('SETTLE_TARGETS') || 'staging') + '): ' + P.getProperty('SETTLE_LAST'));
  if (P.getProperty('SETTLE_YEAR_LAST')) console.log('지난 달 채우기: ' + P.getProperty('SETTLE_YEAR_LAST'));
  if (P.getProperty('CS_LAST')) console.log('청소 정산: ' + P.getProperty('CS_LAST'));
  console.log('PAPA(' + (papaTo_().join(',') || '꺼짐') + '): ' + (P.getProperty('PAPA_LAST') || '-'));
  var rm = JSON.parse(P.getProperty('RESV_MS') || '[]');
  if (rm.length) console.log('예약표(' + (P.getProperty('RESV_TARGETS') || 'staging') + '): 최근 ' + rm.length + '번 평균 ' + Math.round(rm.reduce(function (a, b) { return a + b; }, 0) / rm.length) + 'ms · 최대 ' + Math.max.apply(null, rm) + 'ms · 마지막 ' + (P.getProperty('RESV_LAST') || '-'));
  var ms = JSON.parse(P.getProperty('RUN_MS') || '[]');
  var avg = ms.length ? Math.round(ms.reduce(function (a, b) { return a + b; }, 0) / ms.length) : 0;
  console.log('최근 ' + ms.length + '번 평균 ' + avg + 'ms · 최대 ' + (ms.length ? Math.max.apply(null, ms) : 0) + 'ms · 보낼 곳 ' + P.getProperty('OPS_TARGETS') + ' · 마지막 결과 ' + (P.getProperty('LAST') || '-'));
}

// ---- 매일 밤 OPS 완료 → 그날 「MMDD 청소표」 완료 칸(대표 결정 506 = 가, docs/청소표-장부채움-506-설계메모.md) ----
//   쓰는 것 = 완전히 빈 완료 칸(본관 J · 신관 I)에 「완료」 두 글자뿐. 사람이 적은 칸은 덮지 않는다. 비번 · 연락처 · 담당 · 메모 칸은 읽지도 쓰지도 않는다.
//   줄은 위치가 아니라 동 + 호수로 찾고, 청소 종류가 OPS와 글자까지 같을 때만. 스위치는 서버 비밀 CLEAN_LEDGER(기본 꺼짐 · dry = 세기만 · on = 씀)
var LED_WORD = '완료', LED_IDLE_MS = 5 * 60e3, LED_KEEP = 30, LED_P = { main: 'm', annex: 'n' };
// 읽기: 날짜 칸 · 12행 머리글 · 호수 · 청소 · 완료 칸만. 칸 자리가 다르면 { bad: 'cols' }, 날짜가 다르면 { bad: 'date' }
function ledRead_(id, date) {
  var out = { ranges: {} }, base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id) + '/values:batchGet?', bs = ['main', 'annex'];
  var get = function (rs, opt) { return (gfetch_(base + rs.map(function (r) { return 'ranges=' + encodeURIComponent(r); }).concat('valueRenderOption=' + opt, 'dateTimeRenderOption=SERIAL_NUMBER').join('&'), '장부 읽기').valueRanges || []).map(function (v) { return v.values || []; }); };
  var q = function (b, a) { return "'" + MAKE_TAB[b].title + "'!" + a; }, col = function (b, c) { return q(b, colL_(c + 1) + '13:' + colL_(c + 1) + '300'); };
  var hd = get(bs.map(function (b) { return q(b, 'A12:T12'); }).concat(bs.map(function (b) { return q(b, MAKE_TAB[b].date); })), 'UNFORMATTED_VALUE'), ser = Math.round((Date.parse(date + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
  for (var i = 0; i < 2; i++) {
    var T = MAKE_TAB[bs[i]], h = ((hd[i] || [])[0] || []).map(function (v) { return String(v || '').replace(/\s+/g, ''); });
    if (h[T.no] !== '호수' || h[T.lab] !== '객실구분' || h[T.kind] !== '청소' || h[T.kind + 2] || h.indexOf('연락처') < T.kind + 5) return { bad: 'cols' };   // 완료 칸(청소 + 2)은 실제 표에서 머리글이 비어 있음
    if (((hd[2 + i] || [])[0] || [])[0] !== ser) return { bad: 'date' };
  }
  var v = get(bs.reduce(function (a, b) { var T = MAKE_TAB[b]; return a.concat(col(b, T.no), col(b, T.kind), col(b, T.kind + 2)); }, []), 'FORMULA');   // FORMULA = 식이 든 칸을 빈칸으로 보지 않게
  bs.forEach(function (b, i) {
    var R = out[b] = { room: {}, twice: {}, n: 0 }, at = function (k, r) { var x = ((v[i * 3 + k] || [])[r] || [])[0]; return x === undefined || x === null ? '' : String(x); };
    (v[i * 3] || []).forEach(function (_, r) { var m = at(0, r).trim().match(/^(\d{3,4})\s*호?$/); if (!m) return; var no = String(+m[1]); R.n++; if (R.room[no]) R.twice[no] = 1; else R.room[no] = { row: 13 + r, kind: at(1, r).trim(), done: at(2, r) }; });
  });
  return out;
}
// 무엇을 쓸지(순수 계산). S = 읽은 표, D = 서버가 준 완료 { main: { 호수: 종류 } }, mine = 우리가 전에 쓴 칸 { m1203: 1 }
function ledPlan_(S, D, mine) {
  var o = { write: [], clear: [], rows: 0, ops: 0, both: 0, blank: 0, text: [], kind: [], norow: [], twice: [], sheetonly: [] };
  ['main', 'annex'].forEach(function (b) {
    var R = S[b], O = D[b] || {}, p = LED_P[b]; o.rows += R.n;
    Object.keys(O).forEach(function (no) { o.ops++; var x = R.room[no], k = p + no;
      if (!x) o.norow.push(k); else if (R.twice[no]) o.twice.push(k); else if (x.kind !== O[no]) o.kind.push(k);
      else if (x.done === '') o.write.push({ b: b, no: no }); else if (/완료/.test(x.done)) o.both++; else o.text.push(k); });
    Object.keys(R.room).forEach(function (no) { var x = R.room[no], k = p + no; if (O[no]) return;
      if (x.done === '') o.blank++; else if (x.done === LED_WORD && mine && mine[k] && !R.twice[no]) o.clear.push({ b: b, no: no }); else if (/완료/.test(x.done)) o.sheetonly.push(k); });
  });
  var lost = o.norow.length + o.twice.length; if (lost >= 5 && lost * 5 > o.ops) o.stop = 'many';   // OPS 완료 방의 20% 넘게 줄을 못 찾음 = 다른 표로 봄
  return o;
}
function ledPut_(id, cells) {   // cells = [{ b, row, v }] — 완료 칸만
  var data = cells.map(function (c) { var L = colL_(MAKE_TAB[c.b].kind + 3); return { range: "'" + MAKE_TAB[c.b].title + "'!" + L + c.row, values: [[c.v]] }; });
  return UrlFetchApp.fetch('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id) + '/values:batchUpdate', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ valueInputOption: 'RAW', data: data }), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true }).getResponseCode();
}
// 한 표에 채우기. write = false면 세기만. mine = 우리가 전에 쓴 칸(되돌린 완료를 비울 때). 돌려주는 값 = 건수 · 호수
function ledRun_(id, date, D, write, mine) {
  var A = ledRead_(id, date); if (A.bad) return { code: A.bad };
  var pl = ledPlan_(A, D, mine), key = function (x) { return LED_P[x.b] + x.no; }, r = { code: pl.stop || 'ok', rows: pl.rows, ops: pl.ops, both: pl.both, blank: pl.blank, text: pl.text, kind: pl.kind, norow: pl.norow, twice: pl.twice, sheetonly: pl.sheetonly, wrote: pl.write.map(key), cleared: pl.clear.map(key), missed: [] };
  if (pl.stop) { r.wrote = []; r.cleared = []; return r; }
  r.stay = pl.write.filter(function (x) { return A[x.b].room[x.no].kind !== '객실청소'; }).length;   // 결정 525: 요청 시간이 있는 재실 · 전체는 완료가 적히면 청소비에 들어감
  if (!write || !(pl.write.length + pl.clear.length)) return r;
  var B = ledRead_(id, date); if (B.bad) return { code: B.bad };   // 쓰기 직전에 다시 — 그 사이 사람이 적었거나 줄이 바뀌었으면 새로 계산
  pl = ledPlan_(B, D, mine); if (pl.stop) return { code: pl.stop };
  r.stay = 0;
  var want = {}, cells = pl.write.map(function (x) { want[key(x)] = LED_WORD; return { b: x.b, row: B[x.b].room[x.no].row, v: LED_WORD }; }).concat(pl.clear.map(function (x) { want[key(x)] = ''; return { b: x.b, row: B[x.b].room[x.no].row, v: '' }; }));
  r.wrote = []; r.cleared = []; if (!cells.length) return r;
  if (ledPut_(id, cells) !== 200) { r.code = 'google'; return r; }   // batchUpdate는 모두 되거나 모두 안 됨
  // 확인은 줄이 아니라 호수로: 쓰는 1~2초 사이에 사람이 정렬했으면 다른 방에 들어갔을 수 있다 → 그 방의 쓰기 전 값으로 되돌림
  // 우리가 쓴 줄에 지금 있는 방만 본다(그 사이 사람이 다른 방에 직접 적은 「완료」는 건드리지 않음)
  var put = {}; cells.forEach(function (x) { put[x.b + x.row] = x.v; });
  var check = function () { var C = ledRead_(id, date), fix = []; if (C.bad) return null; ['main', 'annex'].forEach(function (b) { Object.keys(C[b].room).forEach(function (no) { var k = LED_P[b] + no, old = B[b].room[no], now = C[b].room[no].done; if (!old || B[b].twice[no] || k in want) return; var at = b + C[b].room[no].row; if (now !== old.done && at in put && now === put[at]) fix.push({ b: b, row: C[b].room[no].row, v: old.done }); }); }); return { C: C, fix: fix }; };
  var c = check(); if (c && c.fix.length) { r.code = 'moved'; ledPut_(id, c.fix); c = check(); }
  if (!c) { r.code = 'script'; r.missed = Object.keys(want); r.unsure = 1; return r; }   // 썼지만 다시 못 읽음
  if (c.fix.length) r.code = 'moved';
  Object.keys(want).forEach(function (k) { var b = k.charAt(0) === 'm' ? 'main' : 'annex', x = c.C[b].room[k.slice(1)]; if (!x || x.done !== want[k]) r.missed.push(k); else if (want[k]) { r.wrote.push(k); if (x.kind !== '객실청소') r.stay++; } else r.cleared.push(k); });
  return r;
}
function ledSay_(r) { return ['rows', 'ops', 'both', 'blank'].map(function (k) { return ({ rows: '줄', ops: 'OPS 완료', both: '둘 다 완료', blank: '둘 다 빔' })[k] + ' ' + (r[k] || 0); }).concat([['wrote', '채움'], ['cleared', '비움'], ['text', '다른 글이 있어 그대로'], ['kind', '청소 종류가 다름'], ['norow', '줄 없음'], ['twice', '같은 호수 두 줄'], ['sheetonly', '표에만 완료'], ['missed', '확인 못 함']].map(function (x) { var a = r[x[0]] || []; return x[1] + ' ' + a.length + (a.length && x[0] !== 'wrote' ? '(' + a.slice(0, 40).join(',') + ')' : a.length ? '(그중 재실 · 전체 ' + (r.stay || 0) + ')' : ''); })).join(' · '); }
function ledMine_(date) { return JSON.parse(P.getProperty('LED_' + date) || '{}'); }
function ledKeep_(date, r) {   // 우리가 쓴 칸 기록(호수만, 30일) — 되돌리기 · 아침에 비우기가 이것만 봄
  var m = ledMine_(date); (r.wrote || []).concat(r.unsure ? r.missed.filter(function (k) { return !(k in m); }) : []).forEach(function (k) { m[k] = 1; }); (r.cleared || []).forEach(function (k) { delete m[k]; }); P.setProperty('LED_' + date, JSON.stringify(m));
  P.setProperty('LED_' + CT_.addDays(date, -LED_KEEP), '');
}
// 23:10~23:59 = 오늘 표, 다음 날 08:30~08:59 = 어제 표(늦은 완료 · 되돌린 완료). 5분 안에 고친 표면 다음 실행에
function ledTick_(secret) {
  var h = kstHour_(), m = new Date(Date.now() + 9 * 3600e3).getUTCMinutes(), pm = h === 23 && m >= 10, am = h === 8 && m >= 30; if (!pm && !am) return '';
  var date = pm ? kstDay_() : CT_.addDays(kstDay_(), -1), slot = date + (pm ? 'pm' : 'am'), url = OPS_URLS.prod; if (P.getProperty('LED_DONE') === slot) return '';
  var q = post_(url, secret, { step: 'ledger', date: date }); if (q && q.mode === 'off') P.setProperty('LED_DONE', slot);   // 꺼져 있으면 한 때에 한 번만 물음(켜면 다음 23:10 · 08:30부터)
  if (!q || (q.mode !== 'dry' && q.mode !== 'on')) return '';
  var note = function (r) { r.step = 'ledgered'; r.date = date; r.mode = q.mode; r.when = pm ? 'pm' : 'am'; P.setProperty('LED_DONE', slot); post_(url, secret, r); return '장부(' + q.mode + '): ' + (r.code === 'ok' ? '' : '멈춤 ' + r.code + ' · ') + ledSay_(r); };
  var F = google_(function () { return driveList_("name = '" + cleanName_(date) + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false", 'files(id,name,createdTime,modifiedTime,parents)'); });
  if (F.fail) return '장부: 구글 ' + F.fail + ' — 다음 실행에';
  var g = post_(url, secret, { step: 'ledger', date: date, files: F.files, chains: F.chains });
  if (g.status === 'retry') return '장부: 다시(' + g.code + ')';
  if (g.status !== 'go' || g.mode !== q.mode || g.date !== date) return note({ code: g.code || 'script' });
  var f = F.files.filter(function (x) { return x.id === g.fileId; })[0]; if (!f) return note({ code: 'script' });
  if (q.mode === 'on' && Date.now() - Date.parse(f.modifiedTime || 0) < LED_IDLE_MS) return '장부: 사람이 고치는 중 — 다음 실행에';
  var r; try { r = ledRun_(f.id, date, g.done, q.mode === 'on', am ? ledMine_(date) : null); } catch (e) { r = { code: e && e.gfail ? 'google' : 'script' }; }
  if (q.mode === 'on') ledKeep_(date, r);
  return note(r);
}
// 복사본 연습(대표가 1번 실행): 오늘 청소표를 시험 폴더에 복사해 그 복사본에만 채운다. 실제 표는 읽고 복사만
function ledTry() {
  var secret = P.getProperty('SYNC_SECRET'); if (!secret) throw new Error('setup을 먼저 실행하세요');
  var date = kstDay_(), SS = "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false", FF = 'files(id,name,createdTime,modifiedTime,parents)';
  var F = driveList_("name = '" + cleanName_(date) + "' and " + SS, FF), g = post_(OPS_URLS.prod, secret, { step: 'ledger', try: true, date: date, files: F.files, chains: F.chains });
  if (g.status !== 'go') { console.log('장부 연습: ' + g.status + ' ' + (g.code || '')); return; }
  var src = F.files.filter(function (x) { return x.id === g.fileId; })[0], tf = driveList_("(name contains '" + MAKE_TEST_PREFIX.trim() + "' or name contains 'test.ver') and " + SS, FF).files.filter(function (f) { return (f.parents || []).length && f.parents[0] !== src.parents[0]; }).sort(function (a, b) { return Date.parse(b.createdTime || 0) - Date.parse(a.createdTime || 0); })[0];
  if (!tf) { console.log('장부 연습: 시험 폴더를 찾지 못함'); return; }
  var name = MAKE_TEST_PREFIX + date + ' 완료 채우기 연습', cp = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(src.id) + '/copy?supportsAllDrives=true&fields=id', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ name: name, parents: [tf.parents[0]] }), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (cp.getResponseCode() !== 200) { console.log('장부 연습: 복사 실패 ' + cp.getResponseCode()); return; }
  var id = JSON.parse(cp.getContentText()).id; if (!id || F.files.some(function (x) { return x.id === id; })) { console.log('장부 연습: 복사본 번호가 실제 표와 같아 멈춤'); return; }   // 쓰는 곳 = 방금 만든 복사본뿐
  var t0 = Date.now(), r = ledRun_(id, date, g.done, true, null), ms = Date.now() - t0;
  // 채운 칸 말고는 한 칸도 다르지 않은지: 완료 칸을 뺀 나머지(비번 · 연락처 칸은 안 읽음)와, 완료 칸 중 채우지 않은 방
  var other = ledSame_(src.id, id), A = ledRead_(src.id, date), C = ledRead_(id, date), odd = [];
  if (!A.bad && !C.bad) ['main', 'annex'].forEach(function (b) { Object.keys(A[b].room).forEach(function (no) { var k = LED_P[b] + no; if (r.wrote.indexOf(k) < 0 && (C[b].room[no] || {}).done !== A[b].room[no].done) odd.push(k); }); });
  console.log('장부 연습(복사본 「' + name + '」): ' + (r.code === 'ok' ? '' : '멈춤 ' + r.code + ' · ') + ledSay_(r) + ' · ' + Math.round(ms / 1000) + '초\n채운 방: ' + (r.wrote || []).join(',') + '\n채우지 않은 칸 중 달라진 것: 완료 칸 ' + odd.length + (odd.length ? '(' + odd.join(',') + ')' : '') + ' · 다른 칸 ' + other + '\n— 여기까지 모두 Ops에 보내 주세요(건수 · 호수만. m = 본관, n = 신관)');
}
function ledSame_(a, b) {   // 두 표에서 완료 · 비번 · 연락처 칸을 뺀 13~300행 값이 다른 칸 수
  var rs = ["'청소표(본관)'!A13:I300", "'청소표(본관)'!K13:L300", "'청소표(신관)'!A13:D300", "'청소표(신관)'!F13:H300", "'청소표(신관)'!J13:K300"], rd = function (id) { return JSON.stringify(gfetch_('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id) + '/values:batchGet?' + rs.map(function (r) { return 'ranges=' + encodeURIComponent(r); }).join('&'), '견주기').valueRanges.map(function (v) { return v.values || []; })); }, x = JSON.parse(rd(a)), y = JSON.parse(rd(b)), n = 0;
  x.forEach(function (R, i) { for (var r = 0; r < Math.max(R.length, y[i].length); r++) for (var c = 0; c < 9; c++) if (String((R[r] || [])[c] || '') !== String((y[i][r] || [])[c] || '')) n++; });
  return n;
}
// 되돌리기(대표가 1번 실행): 가장 최근에 채운 날의 칸 중 아직 우리가 쓴 「완료」 그대로인 것만 비운다. 사람이 고친 칸은 그대로
function ledUndo() {
  var date = kstDay_(); for (var i = 0; i < LED_KEEP && !Object.keys(ledMine_(date)).length; i++) date = CT_.addDays(date, -1);
  var mine = ledMine_(date); if (!Object.keys(mine).length) { console.log('장부 되돌리기: 채운 기록이 없음'); return; }
  var F = driveList_("name = '" + cleanName_(date) + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false", 'files(id,name,createdTime,modifiedTime,parents)').files.filter(function (f) { return Math.abs(Date.parse(f.createdTime || 0) - Date.parse(date + 'T00:00:00+09:00')) < 7 * 864e5; });
  if (F.length !== 1) { console.log('장부 되돌리기: ' + cleanName_(date) + ' 파일이 ' + F.length + '개라 멈춤'); return; }
  var r = ledRun_(F[0].id, date, { main: {}, annex: {} }, true, mine); if (r.code === 'ok' || r.code === 'moved') ledKeep_(date, r);
  console.log('장부 되돌리기 ' + date + ': ' + (r.code === 'ok' ? '' : '멈춤 ' + r.code + ' · ') + '비움 ' + (r.cleared || []).length + ' / 우리가 채운 칸 ' + Object.keys(mine).length);
}

// ---- PAPA 밴 수요조사 → OPS(결정 545 · 548, docs/PAPA-연동-545-설계메모.md 5장). 이 시트는 다른 지점과 함께 쓰므로 읽기만 한다 ----
//   읽는 칸 = 번호 ~ 금액(브랜드 D는 뺌) + 배차여부(V). 결제방식 · 결제 완료 여부 · 승인요청 · 예약 경로 · 비고는 읽지 않는다. 다른 지점 줄은 여기서 버린다.
//   머리글이 하나라도 다르면 줄은 보내지 않고 "머리글 다름"만 알린다. 기록에는 건수 · 초만. 파일 번호는 속성 PAPA_FILE에만(papaDry가 이름으로 찾아 넣음)
//   대표가 누르는 함수: papaDry(보내지 않고 건수만 · 처음 1번) · papaTestOnce(시험 DB로 1번, 성함 · 연락처 · 금액은 가려서) · papaOn(운영으로 보내기 시작 — 켜진 뒤에 누르면 5분 안에 다시 읽음) · papaOff
var PAPA_NAME = 'PAPA 밴 수요조사', PAPA_TAB = "'픽업/샌딩'!", PAPA_RANGES = ['B1:C', 'E1:R', 'V1:V'], PAPA_MAX = 3;   // PAPA_MAX = 24시간에 이만큼(분) 쓰면 그날은 쉼
var PAPA_HEAD = ['N', '탑승자명', '지점', '숙박호수', '종류', '공항', '승하차시간', '출/도', '항공편명', '연락처', '예약일시', '탑승일시', '리드타임', '탑승인원', '러기지수량', '금액', '배차여부'];   // papa-core.js HEAD와 같게(시험이 비교)
function papaTo_() { return (P.getProperty('PAPA_TARGETS') || '').split(',').filter(function (k) { return PAPA_URLS[k]; }); }
function papaOn() { if (!P.getProperty('PAPA_FILE')) { console.log('papaDry를 먼저 실행하세요'); return; } P.setProperty('PAPA_TARGETS', 'prod'); P.setProperty('PAPA_DONE', '{}'); P.setProperty('PAPA_NEXT', '0'); console.log('PAPA: 켬(운영). 5분 안에 처음 보냅니다'); }
function papaOff() { P.setProperty('PAPA_TARGETS', ''); console.log('PAPA: 끔'); }
function papaMod_(id) { return gfetch_('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?fields=modifiedTime&supportsAllDrives=true', 'PAPA 시각').modifiedTime || ''; }
// 서초 줄만 17칸으로. 머리글이 다르면 { bad: true }
function papaRead_(id) {
  var v = batchGet_(id, PAPA_RANGES.map(function (r) { return PAPA_TAB + r; })).values.map(function (x) { return x.values; }), n = Math.max(v[0].length, v[1].length, v[2].length);
  var row = function (i) { var o = []; [2, 14, 1].forEach(function (w, k) { for (var c = 0; c < w; c++) { var x = (v[k][i] || [])[c]; o.push(x === undefined ? '' : x); } }); return o; }, bare = function (x) { return String(x).replace(/\s/g, ''); };
  for (var h = 0; h < Math.min(n, 30); h++) if (row(h).map(bare).join('|') === PAPA_HEAD.join('|')) break;
  if (h >= Math.min(n, 30)) return { bad: true };
  var rows = [], all = 0; for (var i = h + 1; i < n; i++) { var r = row(i); if (bare(r[2])) all++; if (/서초/.test(bare(r[2]))) rows.push(r); }
  return { head: PAPA_HEAD, rows: rows, all: all };
}
function papaTick_(before) {
  var to = papaTo_(), id = P.getProperty('PAPA_FILE'), h = kstHour_(), now = Date.now();
  if (!to.length || !id || h < NIGHT_END || now < +(P.getProperty('PAPA_NEXT') || 0) || before > 180e3) return;
  var secret = P.getProperty('SYNC_SECRET'), hour = (Math.floor(now / 36e5) + 1) * 36e5, next = Date.parse(kstDay_() + 'T0' + NIGHT_END + ':00:00+09:00') + 864e5, say = '', good = false, sent = 0;
  var tell = function (list, body) { list.forEach(function (k) { try { var r = post_(PAPA_URLS[k], secret, body); if (r.status === 'ok' || r.status === 'nochange') sent++; else say += ' ' + k + ':' + (r.code || r.status); } catch (e) { say += ' ' + k + ':오류'; } }); };
  // 한도가 가까우면 예약표가 느려지는 때(CAP_MIN - 1)부터 PAPA가 먼저 쉰다. 1시간 뒤 다시 보고, 까닭은 하루(26시간) 넘게 못 읽었을 때만 화면에 알림(한 번 쉰 것은 멈춤이 아님)
  if (use24_('papa') >= PAPA_MAX || use24_() >= CAP_MIN - 1) { P.setProperty('PAPA_NEXT', String(hour)); if (now - +(P.getProperty('PAPA_OK') || 0) > 26 * 36e5) tell(to, { step: 'fail', code: 'budget' }); useAdd_('papa', Date.now() - now); P.setProperty('PAPA_LAST', new Date().toISOString() + ' 건너뜀(한도)'); return; }
  P.setProperty('PAPA_NEXT', String(now + RETRY_MS));   // 끝까지 못 가면 15분 뒤 다시
  try {
    var done = {}; try { done = JSON.parse(P.getProperty('PAPA_DONE') || '{}') || {}; } catch (e) {}
    var m = google_(function () { return { at: papaMod_(id) }; }), need = m.fail ? to : to.filter(function (k) { return done[k] !== m.at; }), S = m;
    if (!m.fail && need.length) S = google_(function () { return papaRead_(id); });
    var code = S.fail ? (S.fail === 'gperm' ? 'gperm' : 'gapi') : S.bad ? 'header' : '';
    if (code) { tell(need, { step: 'fail', code: code }); say = ' 멈춤 ' + code + (S.fail ? '(' + GERR + ')' : ''); }
    else {
      if (need.length) need.forEach(function (k) { var b = sent; tell([k], { step: 'put', modified: m.at, head: S.head, rows: S.rows }); if (sent > b) done[k] = m.at; });
      tell(to.filter(function (k) { return need.indexOf(k) < 0; }), { step: 'same' }); P.setProperty('PAPA_DONE', JSON.stringify(done));
      good = sent === to.length; say = (need.length ? ' 서초 ' + S.rows.length + '줄 보냄' : ' 그대로') + say;
    }
    if (good) { P.setProperty('PAPA_NEXT', String(next)); P.setProperty('PAPA_OK', String(now)); }
  } finally { var ms = Date.now() - now; useAdd_('papa', ms); P.setProperty('PAPA_LAST', new Date().toISOString() + ' ' + Math.round(ms / 1000) + '초 ·' + say); }
}
// 진단: 보내지 않고 권한 · 머리글 · 건수 · 걸린 초만. 파일 번호가 없으면 이름으로 찾아 하나일 때만 속성에 넣는다
function papaDry() {
  var t0 = Date.now(), id = P.getProperty('PAPA_FILE');
  if (!id) {
    var L = google_(function () { return driveList_("name contains '" + PAPA_NAME + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false", 'files(id,name,parents)'); });
    if (L.fail || L.files.length !== 1) { console.log('PAPA 진단: 시트를 ' + (L.fail ? '찾지 못함(' + GERR + ')' : L.files.length + '개 찾음') + ' — 이 계정에 「' + PAPA_NAME + '」 보기 권한이 있는지 확인하고 이 줄을 OPS 세션에 보내 주세요'); return; }
    id = L.files[0].id; P.setProperty('PAPA_FILE', id);
  }
  var S = google_(function () { papaMod_(id); return papaRead_(id); }), sec = Math.round((Date.now() - t0) / 100) / 10; useAdd_('papa', Date.now() - t0);
  console.log('PAPA 진단: ' + (S.fail ? '구글 ' + S.fail + '(' + GERR + ')' : S.bad ? '권한 됨 · 머리글이 달라 멈춤' : '권한 됨 · 전체 ' + S.all + '줄 중 서초 ' + S.rows.length + '줄') + ' · ' + sec + '초 · 보내지 않음');
}
// 시험 DB로 한 번만: 시트 → 서버 함수 → DB가 끝까지 이어지는지. 성함은 「시험 + 번호」, 연락처 · 금액은 비워 보낸다(실제 손님 값은 시험 DB에 넣지 않음). 켜고 끄는 값은 바꾸지 않음
function papaTestOnce() {
  var t0 = Date.now(), id = P.getProperty('PAPA_FILE'); if (!id) { console.log('papaDry를 먼저 실행하세요'); return; }
  var S = google_(function () { var at = papaMod_(id), r = papaRead_(id); r.at = at; return r; }), say;
  if (S.fail || S.bad) say = S.fail ? '구글 ' + S.fail + '(' + GERR + ')' : '머리글이 달라 멈춤';
  else {
    var rows = S.rows.map(function (r) { r = r.slice(); r[1] = '시험' + r[0]; r[9] = ''; r[15] = ''; return r; }), k = function (v) { return v == null ? 0 : v; };
    try { var a = post_(PAPA_URLS.staging, P.getProperty('SYNC_SECRET'), { step: 'put', modified: S.at, head: S.head, rows: rows }); say = '서초 ' + rows.length + '줄 보냄 → ' + (a.status === 'ok' ? '받음 ' + k(a.rows) + ' · 새로 ' + k(a['new']) + ' · 바뀜 ' + k(a.changed) + ' · 없어짐 ' + k(a.gone) + ' · 못 읽음 ' + k(a.skipped) : '서버 ' + (a.code || a.status)); } catch (e) { say = '서버에 보내지 못함(비밀 값 · 주소 확인)'; }
  }
  useAdd_('papa', Date.now() - t0); console.log('PAPA 시험 DB: ' + say + ' · ' + Math.round((Date.now() - t0) / 100) / 10 + '초');
}

// ---- 5분마다 깨어남(청소표는 07~22시 정시마다 1번 · 22~24시 쉼 · 새벽 새 파일 1번) ----
function sync() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;   // 앞 실행이 아직 돌면 건너뜀
  var t0 = Date.now(), last = [];
  try {
    var secret = P.getProperty('SYNC_SECRET');
    if (!secret) throw new Error('setup을 먼저 실행하세요');
    var targets = (P.getProperty('OPS_TARGETS') || 'staging').split(',').filter(function (k) { return OPS_URLS[k]; });
    if (!targets.length) return;
    if (targets.indexOf('prod') >= 0) { try { var mk = makeTick_(secret); if (mk) last.push(mk); } catch (e) { last.push('만들기: 오류'); console.error('만들기 실패: ' + String(e && e.message || e).slice(0, 120)); } }   // 0056: 01:00 자동 생성(새벽 멈춤 · 정시 기다림보다 먼저)
    if (targets.indexOf('prod') >= 0) { try { var lg = ledTick_(secret); if (lg) last.push(lg); } catch (e) { last.push('장부: 오류'); console.error('장부 채우기 실패: ' + String(e && e.message || e).slice(0, 120)); } }   // 506: 23:10 · 다음 날 08:30
    if (nightDone_()) { last.push('새벽: 오늘 청소표 반영함 — 07:00부터 1시간마다'); return; }   // 대표 결정 172(구글 · 서버 모두 부르지 않음)
    var wait = hourWait_();
    if (wait) { last.push(wait); return; }   // 대표 결정 175: 낮에는 정시마다 1번(실패하면 15분 뒤 다시) — 구글 · 서버 모두 부르지 않음
    var plan = planOf_(OPS_URLS[targets[0]], secret, 'CLEAN_PLAN');
    var found = google_(function () { return driveList_(plan.q, plan.fields); });
    var shared = { files: found.files, chains: found.chains };
    var fp = found.fail ? '' : [kstDay_(), kstHour_() < 2 ? 'early' : '', targets.join(','), filesKey_(found.files)].join('|');
    if (fp && quiet_('CLEAN_QUIET', fp)) { last.push('변경 없음 — 서버 안 부름'); return; }   // A: 파일 · 수정 시각이 그대로면 약 10분에 1번만 알림
    var good = 0;
    var cache = {};   // 두 곳이 같은 칸을 요청하면 시트를 한 번만 읽는다
    targets.forEach(function (k) {
      var url = OPS_URLS[k];
      try {
        if (found.fail) { post_(url, secret, { step: 'fail', code: found.fail }); last.push(k + ':구글 ' + found.fail + '(' + GERR + ')'); return; }
        var d = cleanSend_(url, secret, shared, cache);
        if (d.gfail) { post_(url, secret, { step: 'fail', code: d.gfail }); last.push(k + ':구글 ' + d.gfail + '(' + GERR + ')'); return; }
        if (d.status === 'ok' || d.status === 'nochange') good++;
        last.push(k + ':' + d.status + (d.code ? '(' + d.code + ')' : ''));
      } catch (e) {
        last.push(k + ':오류');
        console.error('보내기 실패(' + k + '): ' + String(e && e.message || e).slice(0, 120));
      }
    });
    var allOk = !!fp && good === targets.length;   // 모든 곳이 성공했을 때만 "그대로"를 기억 — 실패 · 건너뜀이면 다음 실행이 다시 부름
    quietSet_('CLEAN_QUIET', allOk ? fp : '');
    if (!allOk) P.setProperty('CLEAN_PLAN', 'null');
    if (kstHour_() >= NIGHT_END) { if (allOk) P.setProperty('CLEAN_SLOT', hourSlot_()); else P.setProperty('CLEAN_RETRY', String(Date.now() + RETRY_MS)); }
    if (allOk && kstHour_() < NIGHT_END && found.files.some(function (f) { return cleanRank_(f.name, kstDay_()) >= 0; })) P.setProperty('CLEAN_NIGHT', kstDay_());
  } catch (e) {
    P.setProperty('CLEAN_PLAN', 'null');
    if (kstHour_() >= NIGHT_END) P.setProperty('CLEAN_RETRY', String(Date.now() + RETRY_MS));   // 결정 175: 낮에는 실패해도 15분 뒤 다시
    // plan 단계 등 전체 실패: 기록을 남기고 다시 던진다 → 구글이 이 계정에 "실행 실패" 메일을 보냄(OPS 멈춤 경고와 별개의 예비 알림)
    last.push('전체 오류: ' + String(e && e.message || e).slice(0, 120));
    console.error(last[last.length - 1]);
    throw e;
  } finally {
    var ms = Date.now() - t0, runs = JSON.parse(P.getProperty('RUN_MS') || '[]');
    runs.push(ms); P.setProperty('RUN_MS', JSON.stringify(runs.slice(-50))); useAdd_('clean', ms);
    P.setProperty('LAST', new Date().toISOString() + ' ' + last.join(' '));
    try { papaTick_(ms); } catch (e) { console.error('PAPA 실패: ' + String(e && e.message || e).slice(0, 120)); }   // 545: 청소표가 끝난 뒤에만 — 오류가 나도 청소표 · 예약표에 영향 없음
    lock.releaseLock();
  }
}

// ---- 예약표: 5분마다 수정 시각 확인(resvOn) · 바뀌면 읽기(읽기 사이 5~25분 — 남는 실행 시간에 맞춤, resvGap_) ----
// 순서: OPS에 읽을 것을 물음(plan) → 드라이브에서 올해 예약표 이름 · 수정 시각만 → OPS가 "바뀜"이면
//   두 탭의 머리 칸(동 · 호수 · 객실명) + 날짜 칸(오늘 −45 ~ +91일)을 호출 1번에 묶어 읽음(실측 약 18초) → 여기서 해석 → 결과만 보냄.
//   날짜 줄 · 머리 칸 위치는 기억해 두고(RESV_HEAD) 다음 실행은 다시 읽지 않는다(실측 머리 줄 읽기만 약 17초). 어긋나면 지우고 다음에 다시 찾음.
//   청소표 실행(sync)과 잠금을 같이 쓰지 않는다(예약표가 오래 걸려도 청소표가 건너뛰지 않게). 겹침은 실행 표시 + OPS 서버가 막는다.
// 서버가 두 해 파일을 함께 읽으라고 했으면 { old, neu, from: 새해 1/1 }, 아니면 null
function twoOf_(r) {
  var of = function (role) { return ((r.parts || []).filter(function (x) { return x && x.role === role; })[0] || {}).file; }, o = of('old'), n = of('new');
  return o && n ? { old: o, neu: n, from: /\d{4}/.exec(n.name.replace(/^\d+\.\s*/, ''))[0] + '-01-01' } : null;
}
function syncResv() {
  var run = +(P.getProperty('RESV_RUN') || 0);
  if (run && Date.now() - run < 5 * 60e3) return;   // 앞 실행이 아직 도는 중
  if (resvWait_()) return;
  P.setProperty('RESV_RUN', String(Date.now()));
  var t0 = Date.now(), last = [], didRead = false;
  try {
    var secret = P.getProperty('SYNC_SECRET');
    if (!secret) throw new Error('setup을 먼저 실행하세요');
    var targets = (P.getProperty('RESV_TARGETS') || 'staging').split(',').filter(function (k) { return RESV_URLS[k]; });   // 청소표(OPS_TARGETS)와 따로 — 처음엔 시험 DB만
    if (!targets.length) return;
    var plan = planOf_(RESV_URLS[targets[0]], secret, 'RESV_PLAN');
    var found = google_(function () { return { files: withBook_((gfetch_('https://www.googleapis.com/drive/v3/files?' + qs_({ q: plan.q, fields: plan.fields, pageSize: '50', orderBy: 'modifiedTime desc', corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true' }), '예약표 찾기').files || [])) }; });
    var fp = found.fail ? '' : [kstDay_(), targets.join(','), filesKey_(found.files)].join('|');
    if (fp && quiet_('RESV_QUIET', fp)) { last.push('변경 없음 — 서버 안 부름'); return; }   // A: 예약표 파일 수정 시각이 그대로면 약 10분에 1번만 알림
    var need = {}, file = null, same = 0, peek = null;
    targets.forEach(function (k) {
      try {
        if (found.fail) { post_(RESV_URLS[k], secret, { step: 'fail', code: found.fail === 'gperm' ? 'gperm' : 'gapi', http: httpOf_() }); last.push(k + ':구글 ' + found.fail + '(' + GERR + ')'); return; }
        var r = post_(RESV_URLS[k], secret, { step: 'file', v: 2, files: found.files });   // v 2 = 두 해 파일을 함께 읽을 수 있음(해 넘김 — 옛 서버는 무시)
        if (r.book !== undefined && (k === 'prod' || targets.length === 1) && P.getProperty('BOOK_YEAR') !== String(+r.book)) P.setProperty('BOOK_YEAR', String(+r.book));   // 624: 서버 스위치를 그대로 따름(정산 · 청소표 연락처)
        // 637: 정산 · 청소표 연락처도 서버가 고른 예약표 번호를 그대로 따름(이름으로 따로 고르지 않음). 번호를 주지 않는 옛 서버면 비워서 예전 이름 규칙으로
        if ((k === 'prod' || targets.length === 1) && (r.status === 'need' || r.status === 'nochange' || r.code === 'gone' && r.use) && (P.getProperty('BOOK_FILE') || '') !== String(r.use || '')) P.setProperty('BOOK_FILE', String(r.use || ''));
        if (r.peek && r.peek.id && !peek) peek = { url: RESV_URLS[k], f: r.peek };
        if (r.status === 'need') { need[k] = twoOf_(r) || { one: r.file }; file = r.file; } else { if (r.status === 'nochange') same++; last.push(k + ':' + r.status + (r.code ? '(' + r.code + ')' : '')); }
      } catch (e) { last.push(k + ':오류'); console.error('예약표 보내기 실패(' + k + '): ' + String(e && e.message || e).slice(0, 120)); }
    });
    quietSet_('RESV_QUIET', fp && same === targets.length ? fp : '');   // 모든 곳이 "변경 없음"일 때만 기억(읽은 실행은 다음 확인에서 "변경 없음"을 받고 기억)
    if (!fp || same + Object.keys(need).length < targets.length) P.setProperty('RESV_PLAN', 'null');
    if (!file) { if (peek) last.push(resvPeek_(peek, plan, secret)); return; }   // 후보 살펴보기는 쓰는 예약표를 읽지 않는 실행에서만(실행 시간)
    var lastRead = +(P.getProperty('RESV_READ_AT') || 0), gap = resvGap_() * 6e4, two = Object.keys(need).some(function (k) { return !!need[k].neu; });
    if (two) gap = Math.max(gap, 10 * 60e3);   // 두 파일을 읽으면 시간이 두 배 — 하루 한도 보호
    // 다음 읽을 때 = 앞 예정 + 간격(늦게 온 만큼 밀리지 않게 — 평균이 간격과 같아짐, 오래 쉰 뒤에는 5분까지만 당김)
    didRead = true; P.setProperty('RESV_READ_AT', String(Date.now())); P.setProperty('RESV_DUE', String(Math.round(Math.max(+(P.getProperty('RESV_DUE') || 0), t0 - 5 * 60e3) + gap)));
    // 2026-12-22(Ops 11기 — 12/22 21:44 뒤 30분 멈춤): 구글이 5xx · 429면 잠깐 쉬고 1번 더 읽음
    var rd = {}, read = function (f, from) { var id = f.id + '|' + (from || ''); if (rd[id]) return rd[id];
      var g = google_(function () { return resvRead_(f.id, plan, from); });
      if (g.fail === 'google' || g.fail === 'gquota') { var h1 = httpOf_(); Utilities.sleep(g.fail === 'gquota' || h1 === 429 ? 5000 : 2000); last.push('다시 읽기(' + GERR + ')'); g = google_(function () { return resvRead_(f.id, plan, from); }); }
      g.err = GERR; g.http = g.fail ? httpOf_() : null; return (rd[id] = g); };
    Object.keys(need).forEach(function (k) { var x = need[k], ka = x.old && x.old.id + '|', kb = x.neu && x.neu.id + '|' + x.from; if (!x.neu || rd[ka] || rd[kb]) return;
      var pr = pair_(function () { return resvAsk_(x.old.id, plan); }, function () { return resvAsk_(x.neu.id, plan, x.from); }); if (pr) { [ka, kb].forEach(function (id, i) { pr[i].err = ''; pr[i].http = null; rd[id] = pr[i]; }); last.push('두 파일 동시에'); } });
    var got = null, neu = null;   // got = 기본 파일(앞 해 또는 하나뿐인 파일), neu = 새해 파일(1/1부터만)
    Object.keys(need).forEach(function (k) { var x = need[k]; if (!got || !got.fail) got = read(x.one || x.old); });
    if (!got.fail) Object.keys(need).forEach(function (k) { var x = need[k]; if (x.neu) neu = read(x.neu, x.from); });
    // 새해 파일만 실패: 2번까지는 보내지 않고 다음 실행에서 다시. 계속 실패하면(탭 · 날짜 줄이 아직 덜 만들어짐) 실패라고 알려 앞 해 파일로 반영하게 한다
    var newN = neu && neu.fail ? +(P.getProperty('RESV_NEWFAILN') || 0) + 1 : 0;
    if (neu) P.setProperty('RESV_NEWFAILN', String(newN));
    if (newN && newN <= RESV_FAIL_FAST) { P.setProperty('RESV_READ_AT', String(lastRead || 0)); P.setProperty('RESV_DUE', '0'); last.push('새해 파일 읽기 실패 ' + neu.fail + '(' + neu.err + ') — 다음 실행에서 다시 읽음(연속 ' + newN + ')'); return; }
    if (newN) last.push('새해 파일 읽기 실패 ' + neu.fail + '(' + neu.err + ') — 앞 해 파일로 반영');
    // 읽기가 실패하면 읽은 시각을 되돌려 다음 5분 실행에서 다시 읽음 — 연속 2번까지만(그 뒤는 지금 간격, 하루 실행 한도를 갉아먹지 않게)
    var failN = got.fail ? +(P.getProperty('RESV_FAILN') || 0) + 1 : 0;
    P.setProperty('RESV_FAILN', String(failN));
    if (got.fail) { if (failN <= RESV_FAIL_FAST) { P.setProperty('RESV_READ_AT', String(lastRead || 0)); P.setProperty('RESV_DUE', '0'); last.push('읽기 실패 — 다음 실행에서 다시 읽음(연속 ' + failN + ')'); } else last.push('읽기 실패 연속 ' + failN + ' — 지금 간격(' + Math.round(gap / 6e4) + '분) 대기'); }
    var parsed = {}, parse = function (f, from) { var id = f.id + '|' + (from || ''); return parsed[id] || (parsed[id] = resvParse_(read(f, from).api, plan.today, plan.gDays, !!plan.borders)); };
    var bodies = {}, bmax = 0, bodyOf = function (x) { var id = x.one ? x.one.id : x.old.id + '+' + x.neu.id; if (bodies[id]) return bodies[id];
      var o = { step: 'data', files: found.files, file: x.one || x.old, today: plan.today }, a = parse(x.one || x.old), n = x.neu && read(x.neu, x.from);
      if (x.one) { o.stays = a.stays; o.hid = a.hid; if (a.odd) o.odd = a.odd; }
      else { o.v = 2; o.parts = [{ id: x.old.id, stays: a.stays, hid: a.hid }, n.fail ? { id: x.neu.id, fail: n.fail === 'head' ? 'head' : n.fail === 'gperm' ? 'gperm' : 'gapi' } : (function (c) { return { id: x.neu.id, stays: c.stays, hid: c.hid }; })(parse(x.neu, x.from))]; }
      bodies[id] = JSON.stringify(o); bmax = Math.max(bmax, bodies[id].length); return bodies[id]; };
    Object.keys(need).forEach(function (k) {
      try {
        if (got.fail) { post_(RESV_URLS[k], secret, { step: 'fail', code: /^(head|gperm|tabs)$/.test(got.fail) ? got.fail : 'gapi', http: got.http }); last.push(k + ':' + got.fail + '(' + got.err + ')'); return; }
        var d = postRaw_(RESV_URLS[k], secret, bodyOf(need[k]));
        last.push(k + ':' + d.status + (d.code ? '(' + d.code + ')' : '') + (d.n !== undefined ? ' 바뀐 방 ' + d.n : ''));
      } catch (e) { last.push(k + ':오류'); console.error('예약표 보내기 실패(' + k + '): ' + String(e && e.message || e).slice(0, 120)); }
    });
    if (!got.fail) last.push('읽기 ' + got.ms + 'ms · ' + got.kb + 'KB' + (neu && !neu.fail ? ' + 새해 ' + neu.ms + 'ms · ' + neu.kb + 'KB' : '') + ' · 보냄 ' + Math.round(bmax / 1024) + 'KB');
    Object.keys(parsed).forEach(function (id) { var out = parsed[id]; if (out.lmax) last.push('객실명 최대 ' + out.lmax + '자'); if (out.cut) last.push('객실명 자름 ' + out.cut); if (out.odd) last.push('호수로 못 읽은 줄 ' + out.odd); var ov = resvOver_(out.stays); if (ov) last.push('서버 제한 넘는 칸: ' + ov); });
  } catch (e) {
    P.setProperty('RESV_PLAN', 'null');
    last.push('전체 오류: ' + String(e && e.message || e).slice(0, 120));
    console.error(last[last.length - 1]);
    throw e;
  } finally {
    var ms = Date.now() - t0, runs = JSON.parse(P.getProperty('RESV_MS') || '[]');
    runs.push(ms); P.setProperty('RESV_MS', JSON.stringify(runs.slice(-50))); useAdd_('resv', ms); if (didRead) P.setProperty('RESV_ONE', String(Math.round(+(P.getProperty('RESV_ONE') || ms) * 0.8 + ms * 0.2)));
    P.setProperty('RESV_LAST', new Date().toISOString() + ' ' + last.join(' '));
    P.setProperty('RESV_RUN', '0');
  }
}
// ---- 시험: 자동 생성 청소표에 연락처 넣기(2026-12-11 대표 결정 189 = 가) ----
//   대표가 스크립트 화면에서 testContacts를 1번 실행한다. 시험 폴더의 가장 최근 「자동 생성 시험 YYYY-MM-DD …」 파일 하나에만 쓴다.
//   예약표 메모 해석(guestOf, 91 = 나)은 이 스크립트 안에서만 하고, 연락처는 OPS 서버로 보내지 않는다(구글 → 구글).
//   번호가 둘이면 주 / 보조(결정 26 — 예약표 메모의 앞 번호가 주). 국내 휴대폰 · 해외 번호(+ · 00 · 연락처 이름표 줄)를 알아본다(CT_.contactOf).
//   연락처 칸(결정 191): 번호 · 메신저 아이디(번호 먼저, 최대 2개) → 없으면 이메일 → 없으면 "연락처 없음"(손님이 있는 방만, 공실 줄은 비움). 연락수단 칸 = 메신저 이름 · 이메일(CT_.contactOf cell · cellVia).
//   어떤 방의 손님: 그 날 밤 묵는 손님(입실 · 연박). 없으면 그 날 나가는 손님(퇴실만).
//   막는 장치: ① 파일 이름이 "자동 생성 시험 "으로 시작해야 함("MMDD 청소표" 꼴이면 멈춤) ② 12행 머리글의 연락처 · 연락수단 칸 위치 확인 ③ 쓰는 칸은 연락처 · 연락수단 두 열뿐. 로그에는 건수만(번호 없음).
var MAKE_TEST_PREFIX = '자동 생성 시험 ';
function testContacts() {
  var t0 = Date.now();
  var q = "name contains '" + MAKE_TEST_PREFIX.trim() + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false";
  var files = gfetch_('https://www.googleapis.com/drive/v3/files?' + qs_({ q: q, fields: 'files(id,name,modifiedTime)', pageSize: '20', corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', orderBy: 'modifiedTime desc' }), '시험 파일 찾기').files || [];
  var f = files.filter(function (x) { return x.name.indexOf(MAKE_TEST_PREFIX) === 0 && /\d{4}-\d{2}-\d{2}/.test(x.name) && !/^\d{4} 청소표$/.test(x.name.trim()); })[0];
  if (!f) { console.log('시험 파일(이름 "' + MAKE_TEST_PREFIX + 'YYYY-MM-DD …")을 찾지 못함'); return; }
  var D = f.name.match(/\d{4}-\d{2}-\d{2}/)[0];
  var secret = P.getProperty('SYNC_SECRET');
  if (!secret) { console.log('setup을 먼저 실행하세요'); return; }
  var c = fillContacts_(f.id, D, secret);
  console.log('「' + f.name + '」 연락처 넣기: ' + c.line + ' · ' + (Date.now() - t0) + 'ms');
}
// ---- 시험: 연락처 대조(2026-12-12, Ops 5기) — 시험 파일 ↔ 같은 날짜 실제 "MMDD 청소표", 읽기만 · 건수만 ----
//   호수로 맞춰 연락처 칸의 숫자만(번호 꼴) 비교한다. 로그 · 서버에 번호 · 이름은 남기지 않는다. 아무 파일도 고치지 않는다.
// 대조할 두 파일(읽기만): 가장 최근 자동 생성 파일 ↔ 같은 날짜 실제 「MMDD 청소표」.
//   자동 생성 파일 = 「자동 생성 시험 YYYY-MM-DD」(날짜는 이름에서) 또는 「01:00 기준 청소표 자동제작 test.ver」(2026-12-12 대표 결정 220 — 날짜는 만든 시각에서,
//   makeTick_과 같은 식: 만든 시각 + 2시간 + 1일의 날짜). 실제 파일은 그 날짜 이름 중 자동 생성 파일보다 이틀 넘게 앞서 만든 것(지난해 같은 날짜)은 뺀다.
var TESTVER_NAME = '01:00 기준 청소표 자동제작 test.ver';
// 2026-12-14: 사람이 이름을 바꾼 test.ver(예: 「01:00 기준 청소표 test.ver」)도 찾는다 — 12/14 대조가 이름이 바뀐 test.ver 대신 시험 DB 파일(「자동 생성 시험 2026-12-14」, 연락처 없음)을 읽었다
var isTestVer_ = function (n) { n = String(n || '').trim(); return n === TESTVER_NAME || (n.indexOf('01:00') === 0 && /test\.ver$/i.test(n)); };
function comparePair_(tag) {
  var list = function (q) { return gfetch_('https://www.googleapis.com/drive/v3/files?' + qs_({ q: q, fields: 'files(id,name,createdTime,modifiedTime)', pageSize: '20', corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', orderBy: 'createdTime desc' }), '찾기').files || []; };
  var cand = list("(name contains '" + MAKE_TEST_PREFIX.trim() + "' or name contains 'test.ver') and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false")
    .filter(function (x) { var n = String(x.name || '').trim(); return (n.indexOf(MAKE_TEST_PREFIX.trim()) === 0 && /\d{4}-\d{2}-\d{2}/.test(n)) || isTestVer_(n); })
    .sort(function (a, b) { return Date.parse(b.createdTime || 0) - Date.parse(a.createdTime || 0); });
  var f = cand[0];
  if (!f) { console.log(tag + ': 시험 파일을 찾지 못함'); return null; }
  console.log(tag + ': 자동 생성 파일 = 「' + String(f.name).trim() + '」(만든 시각 ' + f.createdTime + ')');   // 어느 파일과 비교했는지 한 줄로
  var n = String(f.name).trim(), at = Date.parse(f.createdTime || 0);
  var D = isTestVer_(n) ? new Date(at + 2 * 3600e3 + 864e5).toISOString().slice(0, 10) : n.match(/\d{4}-\d{2}-\d{2}/)[0];
  var real = list("name = '" + cleanName_(D) + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false")
    .filter(function (x) { return !at || Date.parse(x.createdTime || 0) >= at - 2 * 864e5; })[0];
  if (!real) { console.log(tag + ': 실제 「' + cleanName_(D) + '」를 찾지 못함(' + (isTestVer_(n) ? 'test.ver' : '시험') + ' 파일 날짜 ' + D + ')'); return null; }
  return { f: f, D: D, real: real };
}
function compareContacts() {
  var pr = comparePair_('대조'); if (!pr) return;
  var f = pr.f, D = pr.D, real = pr.real;
  var read = function (id, tab, noCol) {
    var base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id), nm = "'" + tab + "'";
    var head = (gfetch_(base + '/values/' + encodeURIComponent(nm + '!A12:T12'), '머리글').values || [[]])[0] || [];
    var cc = head.map(function (v) { return String(v || '').trim(); }).indexOf('연락처');
    if (cc < 0) return null;
    var no = (gfetch_(base + '/values/' + encodeURIComponent(nm + '!' + noCol + '13:' + noCol + '300'), '호수').values || []);
    var ct = (gfetch_(base + '/values/' + encodeURIComponent(nm + '!' + colL_(cc + 1) + '13:' + colL_(cc + 2) + '300'), '연락처').values || []);
    var out = {};
    no.forEach(function (r, i) { var k = String((r || [])[0] || '').trim(); if (!k) return; var c = ct[i] || [];
      var digits = String(c[0] || '').split(/\s*\/\s*|\n/).map(function (x) { return x.replace(/\D/g, '').replace(/^82(?=10)/, '0'); }).filter(function (x) { return x.length >= 8; });
      out[k] = { d: digits, via: String(c[1] || '').trim() }; });
    return out;
  };
  var n = { rooms: 0, same: 0, partial: 0, diff: 0, realOnly: 0, testOnly: 0, both0: 0, viaSame: 0, viaBoth: 0 };
  [['청소표(본관)', 'F'], ['청소표(신관)', 'D']].forEach(function (t) {
    var a = read(f.id, t[0], t[1]), b = read(real.id, t[0], t[1]);
    if (!a || !b) { console.log('대조: ' + t[0] + ' 연락처 칸을 찾지 못함'); return; }
    Object.keys(b).forEach(function (k) { var x = a[k], y = b[k]; if (!x) return; n.rooms++;
      if (!x.d.length && !y.d.length) n.both0++;
      else if (!x.d.length) n.realOnly++;
      else if (!y.d.length) n.testOnly++;
      else if (x.d[0] === y.d[0]) n.same++;
      else if (x.d.some(function (v) { return y.d.indexOf(v) >= 0; })) n.partial++;
      else n.diff++;
      if (x.via && y.via) { n.viaBoth++; if (x.via === y.via) n.viaSame++; } });
  });
  console.log('대조(' + D + '): 같은 방 ' + n.rooms + ' · 주 번호 같음 ' + n.same + ' · 순서만 다름(다른 칸에 있음) ' + n.partial + ' · 다름 ' + n.diff + ' · 실제에만 번호 ' + n.realOnly + ' · 시험에만 번호 ' + n.testOnly + ' · 둘 다 없음 ' + n.both0 + ' · 연락수단 둘 다 있음 ' + n.viaBoth + '(같음 ' + n.viaSame + ')');
}
// ---- 시험: 색 대조(2026-12-12, Ops 5기) — 시험 파일 ↔ 같은 날짜 실제 "MMDD 청소표", 보이는 색(조건부 서식 포함)을 호수가 같은 줄끼리 칸별로. 읽기만 · 건수만 ----
function compareFormats() {
  var pr = comparePair_('색 대조'); if (!pr) return;
  var f = pr.f, D = pr.D, real = pr.real;
  var hex = function (c) { c = c || {}; return [c.red || 0, c.green || 0, c.blue || 0].map(function (x) { return Math.round(x * 255); }).join(','); };
  var read = function (id, tab, last, noIdx) {
    var j = gfetch_('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id) + '?' + qs_({ ranges: "'" + tab + "'!B13:" + last + '300', fields: 'sheets.data.rowData.values(effectiveFormat.backgroundColor,formattedValue)' }), '색 읽기');
    var rows = ((((j.sheets || [])[0] || {}).data || [])[0] || {}).rowData || [], out = {};
    rows.forEach(function (r) { var v = r.values || [], no = String(((v[noIdx] || {}).formattedValue) || '').trim(); if (!/^\d{3,4}$/.test(no)) return;
      out[no] = v.map(function (c) { return hex((c.effectiveFormat || {}).backgroundColor); }); });
    return out;
  };
  var parts = [];
  [['청소표(본관)', 'R', 4], ['청소표(신관)', 'O', 2]].forEach(function (t) {
    var a = read(f.id, t[0], t[1], t[2]), b = read(real.id, t[0], t[1], t[2]), n = 0, bad = 0, byCol = {};
    Object.keys(b).forEach(function (no) { var x = a[no], y = b[no]; if (!x) return; n++; var any = false;
      y.forEach(function (cy, i) { if ((x[i] || '255,255,255') !== cy) { any = true; var L = colL_(i + 2); byCol[L] = (byCol[L] || 0) + 1; } });
      if (any) bad++; });
    parts.push(t[0] + ' 같은 호수 ' + n + ' · 색 다른 줄 ' + bad + (bad ? '(' + Object.keys(byCol).map(function (L) { return L + ' ' + byCol[L]; }).join(', ') + ')' : ''));
  });
  console.log('색 대조(' + D + '): ' + parts.join(' / '));
}
// 연락처 · 연락수단 넣기(결정 189 = 가, 구글 안에서만) — testContacts · 01:00 자동 생성(makeTick_)이 같이 쓴다.
//   fileId = 「자동 생성 시험 …」 파일 또는 01:00에 스크립트가 방금 만든 파일. 연락처는 OPS 서버로 보내지 않고, 반환 · 로그는 건수만.
// 그 날 방마다 손님 메모(묵는 손님, 없으면 그날 나가는 손님) — 연락처 · 연락수단 계산의 출처(값은 구글 안에서만)
// 613(2026-12-30): 1일에 이어지는 칸을 한 숙박으로 보고 마지막 칸의 메모를 쓰면, 같은 플랫폼의 다음 손님 연락처가 들어가거나(다른 손님) 메모를 다시 적지 않은 같은 손님이 빈칸이 됐다.
//   → 그 밤(D)을 덮는 칸의 메모가 먼저. 거기에 연락처가 없을 때만, 이름 · 전화 · 메신저 · 예약번호가 겹쳐 같은 손님이 확실한 이어진 칸 중 가장 가까운 칸. 확실하지 않으면 그 칸 메모 그대로(연락처 빈칸)
function guestCm_(S, no, D) {
  var R = (S && S.rooms || {})[no], cm = '', L = [], on = null;
  if (!R) return '';
  Object.keys(R.cells).forEach(function (k) { var c = R.cells[k]; if (c.s <= D && D <= c.e) on = c; if (c.txt || !c._cm) return;
    var ci = CT_.stayStart(R, c), co = CT_.addDays(CT_.stayEnd(R, c), 1);
    if (ci <= D && D < co) { cm = c._cm; L.push(c); } else if (co === D && !cm) cm = c._cm; });
  if (!on) return cm;   // 그 밤을 덮는 칸이 없으면(나가는 날) 예전 그대로
  if (on.txt || !on._cm) return '';
  if (makeContact_(on._cm)[0]) return on._cm;
  var ids = function (c) { return (c.ids || []).map(function (x) { return (x[0] === 'q' ? 'n' : x[0]) + x.slice(1); }); }, far = function (c) { return Math.abs(Date.parse(c.e < D ? c.e : c.s) - Date.parse(D)); };
  var sure = [on], had = ids(on), more = true;
  while (more) { more = false; L.forEach(function (c) { if (sure.indexOf(c) < 0 && ids(c).some(function (x) { return had.indexOf(x) >= 0; })) { sure.push(c); had = had.concat(ids(c)); more = true; } }); }
  var hit = sure.filter(function (c) { return c !== on && makeContact_(c._cm)[0]; }).sort(function (a, b) { return far(a) - far(b); })[0];
  return (hit || on)._cm;
}
// 예약표를 읽어 그 날 방별 해석 결과(stays)를 돌려준다 — 01:00 만들기에서 정렬(192)과 연락처 넣기(189)가 한 번 읽은 것을 같이 쓴다
function resvStays_(D, secret) {
  var plan = planOf_(RESV_URLS.prod, secret, 'RESV_PLAN_TEST');
  var rq = "name contains '예약표' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false";
  var files = gfetch_('https://www.googleapis.com/drive/v3/files?' + qs_({ q: rq, fields: 'files(id,name,modifiedTime)', pageSize: '50', corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', orderBy: 'modifiedTime desc' }), '예약표 찾기').files || [];
  files = withBook_(files);
  var pk = yrPick_(files, D, '02-28'), rf = pk && (pk.old || pk.neu);
  if (!rf) return null;
  var stays = resvParse_(resvRead_(rf.id, plan).api, D, 1, false).stays;
  if (!pk.old || !pk.neu || D < pk.y1) return stays;   // 해 넘김: 새해 날짜는 동마다 그 달이 더 채워진 쪽(예약표 연동 서버 · 정산과 같은 기준)
  var got = google_(function () { return resvRead_(pk.neu.id, plan, pk.y1); }); if (got.fail) return stays;
  var ns = resvParse_(got.api, D, 1, false).stays, ym = D.slice(0, 7);
  var cnt = function (S) { var n = 0; Object.keys((S || {}).rooms || {}).forEach(function (no) { var C = S.rooms[no].cells; Object.keys(C).forEach(function (k) { if (C[k].txt) return; for (var d = C[k].s; d <= C[k].e; d = CT_.addDays(d, 1)) if (d.slice(0, 7) === ym) n++; }); }); return n; };
  stays.old = { main: stays.main, annex: stays.annex };   // 새해 예약표로 바꿔도 어젯밤 칸은 지난해 예약표에 있다(sureGuest_)
  ['main', 'annex'].forEach(function (b) { if (yrNew_(ym, pk.y1, cnt(stays[b]), cnt(ns[b]), pk.old.modifiedTime, pk.neu.modifiedTime)) stays[b] = ns[b]; });
  return stays;
}
function fillContacts_(fileId, D, secret, stays) {
  var tok = { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  if (!stays) stays = resvStays_(D, secret);
  if (!stays) return { code: 0, line: '예약표를 찾지 못함' };

  var base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(fileId), data = [], vias = {}, n = { rooms: 0, phone: 0, dom: 0, intl: 0, two: 0, id: 0, mail: 0, none: 0, empty: 0, via: {} };
  [['청소표(본관)', 'main', 'F'], ['청소표(신관)', 'annex', 'D']].forEach(function (t) {
    var nm = "'" + t[0] + "'", S = stays[t[1]] || { rooms: {} };
    var head = (gfetch_(base + '/values/' + encodeURIComponent(nm + '!A12:T12'), '머리글').values || [[]])[0] || [];
    var cc = head.map(function (v) { return String(v || '').trim(); }).indexOf('연락처'), mc = cc + 1;
    if (cc < 0 || String(head[mc] || '').trim() !== '연락수단') { console.log(t[0] + ': 12행 머리글에서 연락처 · 연락수단 칸을 찾지 못해 건너뜀'); return; }
    var nos = (gfetch_(base + '/values/' + encodeURIComponent(nm + '!' + t[2] + '13:' + t[2] + '300'), '호수').values || []);
    var col = [];
    // 2026-12-12 실제 1211 · 1212 청소표 대조: 당일(객실청소 · 준비완료) 줄은 연락처 · 연락수단을 비워 둔다(사람 방식 — 본관 24/24 · 27/27, 신관 140/141)
    var kc = t[1] === 'main' ? 'H' : 'G', kv = (gfetch_(base + '/values/' + encodeURIComponent(nm + '!' + kc + '13:' + kc + '300'), '청소 종류').values || []);
    nos.forEach(function (r, ri) {
      var no = String((r || [])[0] || '').trim(), kd = String(((kv[ri] || [])[0]) || '').trim(), cm = /^(객실청소|준비완료)$/.test(kd) ? '' : guestCm_(S, no, D);
      if (cm === '' && /^(객실청소|준비완료)$/.test(kd)) { if (no) { n.rooms++; n.empty++; } col.push(['', '']); return; }
      var k = CT_.contactOf(cm), guest = !!cm;   // cm = 그날 묵거나 나가는 손님의 메모(없으면 손님 없음 = 공실 줄)
      if (no) { n.rooms++;
        if (k.kind === 'phone') { n.phone++; if (k.dom) n.dom++; if (k.intl) n.intl++; if (k.phones.length > 1) n.two++; }
        else if (k.kind === 'id') n.id++; else if (k.kind === 'mail') n.mail++; else if (guest) n.none++; else n.empty++;
        if (k.cellVia) n.via[k.cellVia] = (n.via[k.cellVia] || 0) + 1; }
      var via = k.kind === 'none' ? '' : (t[1] === 'annex' && k.cellVia && k.cellVia !== '이메일' ? k.cellVia + '2' : k.cellVia);   // 신관 연락수단 글자는 "카톡2"처럼 끝에 2(실제 청소표 그대로)
      col.push(k.kind !== 'none' ? [k.cell, via] : [guest && no ? '연락처 없음' : '', '']);   // 결정 191
    });
    if (col.length) data.push({ range: nm + '!' + colL_(cc + 1) + '13:' + colL_(mc + 1) + (12 + col.length), values: col });
    vias[t[1]] = { col: mc, vals: col.map(function (x) { return x[1]; }) };
  });
  if (!data.length) return { code: 0, line: '쓸 칸이 없음', vias: vias };
  var res = UrlFetchApp.fetch(base + '/values:batchUpdate', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ valueInputOption: 'RAW', data: data }), headers: tok.headers, muteHttpExceptions: true });
  return { code: res.getResponseCode(), n: n, vias: vias, line: '응답 ' + res.getResponseCode() + ' · 방 ' + n.rooms + ' · 번호 ' + n.phone + '(국내 ' + n.dom + ' · 해외 ' + n.intl + ' · 두 개 ' + n.two + ') · 아이디 ' + n.id + ' · 메일 ' + n.mail + ' · 연락처 없음 ' + n.none + ' · 공실 빈칸 ' + n.empty + ' · 수단 ' + (Object.keys(n.via).map(function (v) { return v + ' ' + n.via[v]; }).join(', ') || '없음') };
}
// ---- 시험: 01:00 자동 생성의 "전날 청소표 복사"가 되는지(2026-12-11, 설계 5-1 · Ops 5기) ----
//   권한(2026-12-11 대표 결정 변경, 원문 "그럼 더 큰 권한으로 가자" — Ops 5기 전달): 드라이브 전체(drive). 승인 1번으로 복사가 확실히 되게.
//   대신 구글에 쓰는 곳은 코드에서 막는다: 쓰기는 testContacts(「자동 생성 시험 …」 파일) · testCopy(방금 만든 복사본)뿐, 실제 "MMDD 청소표" · 예약표는 쓰지 않는다,
//   휴지통 보내기는 방금 만든 복사본만 — tools/qa/gsheet-push-test.js가 코드 전체를 훑어 확인한다(정해진 함수 밖에서 구글 쓰기가 생기면 실패).
//   하는 일: 가장 최근 "MMDD 청소표"(실제 청소표, 읽기만) → 시험 폴더(가장 최근 「자동 생성 시험 …」 파일이 있는 폴더)로 복사
//   → 바로 13행 아래 · 11행 값을 모두 지움(손님 연락처 · 비번 · 담당이 시험 파일에 남지 않게) → 지운 칸이 비었는지 확인. 로그는 응답 번호 · 건수만.
//   복사본 이름 "자동 생성 시험 복사 확인 HHmm"(날짜 꼴 없음 → testContacts가 고르지 않음, "MMDD 청소표" 꼴 아님 → 청소표 연동이 읽지 않음).
//   실패하면 지운 것이 확인되지 않은 복사본은 휴지통으로(drive.file 권한 안 — 스크립트가 만든 파일). 원본은 고치지 않는다.
function testCopy() {
  var t0 = Date.now(), H = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  var list = function (q) { return gfetch_('https://www.googleapis.com/drive/v3/files?' + qs_({ q: q, fields: 'files(id,name,parents,modifiedTime)', pageSize: '20', corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', orderBy: 'modifiedTime desc' }), '찾기').files || []; };
  var tf = list("name contains '" + MAKE_TEST_PREFIX.trim() + "' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false").filter(function (x) { return x.name.indexOf(MAKE_TEST_PREFIX) === 0 && (x.parents || []).length; })[0];
  if (!tf) { console.log('시험 폴더를 찾지 못함(「자동 생성 시험 …」 파일이 있는 폴더)'); return; }
  var src = list("name contains '청소표' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false").filter(function (x) { return /^\d{4} 청소표$/.test(x.name.trim()); })[0];
  if (!src) { console.log('실제 청소표("MMDD 청소표")를 찾지 못함'); return; }
  var nm = MAKE_TEST_PREFIX + '복사 확인 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'HHmm');
  var c = copyClear_(src.id, tf.parents[0], nm);
  if (!c.id) { console.log('복사 시험: ' + c.line + ' — Ops에 이 줄을 보내 주세요'); return; }
  console.log('복사 시험: ' + c.line + ' — 01:00 자동 생성 가능(「' + nm + '」, 시험 폴더) · ' + (Date.now() - t0) + 'ms');
}
// 실제 청소표를 복사해 13행 아래 · 11행 값을 모두 지우고 비었는지 확인(testCopy · 01:00 자동 생성 makeTick_ 공용).
//   원본(srcId)은 복사할 때 읽기만 한다. 지우기 · 휴지통은 방금 만든 복사본에만. 지운 것이 확인되지 않으면 복사본을 휴지통으로(손님 연락처 · 비번 · 담당이 남지 않게).
//   돌려줌: { id(성공 때만), line(응답 번호 · 건수만) }
function copyClear_(srcId, folderId, name, ranges) {
  var H = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  var cp = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(srcId) + '/copy?supportsAllDrives=true&fields=id', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ name: name, parents: [folderId] }), headers: H, muteHttpExceptions: true });
  var c1 = cp.getResponseCode(), why = '';
  if (c1 !== 200) { try { var e = JSON.parse(cp.getContentText()).error || {}; why = String(((e.errors || [])[0] || {}).reason || e.status || '').replace(/[^A-Za-z_]/g, '').slice(0, 40); } catch (x) {}
    return { code: c1, line: '복사 실패 ' + c1 + (why ? ' ' + why : '') + ' — 복사가 안 됨(공유 드라이브 역할 확인 필요)' }; }
  var id = JSON.parse(cp.getContentText()).id, base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id);
  var rg = ranges || ["'청소표(본관)'!A13:Z300", "'청소표(신관)'!A13:Z300", "'청소표(본관)'!A11:Z11", "'청소표(신관)'!A11:Z11"];
  var cl = UrlFetchApp.fetch(base + '/values:batchClear', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ ranges: rg }), headers: H, muteHttpExceptions: true });
  var left = -1;
  if (cl.getResponseCode() === 200) { left = 0;
    var got = UrlFetchApp.fetch(base + '/values:batchGet?' + rg.map(function (r) { return 'ranges=' + encodeURIComponent(r); }).join('&'), { headers: H, muteHttpExceptions: true });
    if (got.getResponseCode() !== 200) left = -1;
    else (JSON.parse(got.getContentText()).valueRanges || []).forEach(function (v) { (v.values || []).forEach(function (row) { row.forEach(function (x) { if (String(x).trim() !== '') left++; }); }); }); }
  if (left !== 0) {
    var tr = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?supportsAllDrives=true', { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ trashed: true }), headers: H, muteHttpExceptions: true });
    return { code: 0, line: '복사 200 · 지우기 ' + cl.getResponseCode() + ' · 남은 칸 ' + left + ' → 복사본 휴지통 ' + tr.getResponseCode() };
  }
  return { id: id, code: 200, line: '복사 200 · 지우기 200 · 남은 칸 0' };
}
// 본관 줄(B~I: 당일 · 청소기준 · UH기준 · 동 · 호수 · 객실구분 · 청소 · 메모)을 재실 · 전체 묶음 안에서 연락수단 순으로(결정 192). 다른 묶음 · 순서는 그대로(안정 정렬)
var VIA_ORDER = ['라인', '문자', '왓츠앱', '위챗', '카톡', '이메일'];
function sortByVia_(rows, S, D, viaOf) {
  var rank = viaOf ? function (v) { var i = VIA_ORDER.indexOf(viaOf(String(v[4]))); return i < 0 ? VIA_ORDER.length : i; } : function (v) { var k = CT_.contactOf(guestCm_(S, String(v[4]), D)); if (k.kind === 'none') return VIA_ORDER.length; var i = VIA_ORDER.indexOf(k.cellVia); return i < 0 ? 4.5 : i; };   // 수단 모름(번호 · 아이디만) = 카톡 다음 · 이메일 앞
  var out = rows.slice(), i = 0;
  while (i < out.length) {
    var j = i, kind = out[i][6];
    while (j < out.length && out[j][6] === kind) j++;
    if (kind === '재실청소' || kind === '전체재실') {
      var seg = out.slice(i, j).map(function (v, n) { return { v: v, n: n, r: rank(v) }; });
      seg.sort(function (a, b) { return a.r - b.r || a.n - b.n; });
      for (var t = 0; t < seg.length; t++) out[i + t] = seg[t].v;
    }
    i = j;
  }
  return out;
}
// ---- 줄 색 다시 칠하기(2026-12-12 대표 지적 "당일 청소인것이 객실청소 색상이 재실로 들어가는경우, 303호 재실청소 색상 전체로 … 카톡 어플색상 디테일도 그렇고 전체 잡아줘") ----
//   실제 청소표의 색 = 조건부 서식(C:G — 당일 · 재실 · 전체 · 19CI) + 사람이 줄마다 칠한 색. 전날 파일을 복사하면 칠한 색이 전날 줄 자리에 남아 새 줄과 어긋난다.
//   그래서 값을 쓴 뒤 13~300행의 칠한 색을 새 줄에 맞게 다시 칠한다(실제 1211 청소표에서 읽은 규칙, 값 없이 색만):
//     청소 칸(본관 H · 신관 G) = 객실청소 연파랑 · 재실청소 주황 · 전체재실 하늘 / 연락수단 칸 = 메신저별 색 / 발송확인 칸 = 재실 · 전체만 주황
//     C:G(신관 C:F) = 흰 바탕(조건부 서식이 위에 칠함 — 줄이 조건부 범위(본관 107 · 신관 149행)를 넘으면 그 줄은 직접 칠함) / 그 밖(완료 · 확인 · 메모 · 연락처) = 색 없음
//   fileId = 방금 만든 복사본(makeTick_)만. kinds = { main: [청소 종류…], annex: […] }(13행부터), vias = fillContacts_가 돌려준 연락수단 글자 · 칸
// 2026-12-14: 색은 0~255 정수로 적고 /255 — 소수 셋째 자리(0.886 등)로 적으면 시트가 버림해 실제 청소표 색과 1 차이(226 → 225)가 났다(12/14 색 대조 본관 H · R · Q, 신관 G · N · M 대부분의 원인)
var rgb_ = function (r, g, b) { return { red: r / 255, green: g / 255, blue: b / 255 }; };
var PAINT = {
  kind: { '객실청소': rgb_(207, 226, 243), '재실청소': rgb_(247, 202, 172), '전체재실': rgb_(0, 255, 255) },
  cond: { '당일': rgb_(255, 255, 0), '재실청소': rgb_(247, 202, 172), '전체재실': rgb_(0, 255, 255) },
  via: { '라인': rgb_(0, 255, 0), '문자': rgb_(153, 153, 153), '왓츠앱': rgb_(147, 196, 125), '위챗': rgb_(162, 196, 201), '카톡': rgb_(255, 255, 0), '아고다': rgb_(234, 153, 153),
    '트립': rgb_(69, 129, 142), '익스피디아': rgb_(255, 242, 204), '부킹': rgb_(164, 194, 244), '에어비엔비': rgb_(198, 224, 180), '이메일': rgb_(244, 204, 204) },   // na/ · web/ct-make.js CONTACT_BG와 같은 표(시험이 견줌)
  sent: rgb_(247, 202, 172), white: rgb_(255, 255, 255),
  tabs: { main: { title: '청소표(본관)', kind: 'H', white: ['C', 'D', 'E', 'F', 'G'], sent: 'R', condEnd: 107, today: 0, kindIdx: 6 },
          annex: { title: '청소표(신관)', kind: 'G', white: ['C', 'D', 'E', 'F'], sent: 'N', condEnd: 149 } }
};
function paintRows_(fileId, kinds, todays, vias, more) {
  var H = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(fileId);
  var meta = gfetch_(base + '?fields=' + encodeURIComponent('sheets.properties(sheetId,title,gridProperties(rowCount))'), '탭');
  var idOf = {}, rowsOf = {}; (meta.sheets || []).forEach(function (x) { idOf[x.properties.title] = x.properties.sheetId; rowsOf[x.properties.title] = (x.properties.gridProperties || {}).rowCount || 300; });
  var colN = function (L) { var n = 0; for (var i = 0; i < L.length; i++) n = n * 26 + L.charCodeAt(i) - 64; return n - 1; };
  var reqs = [];
  ['main', 'annex'].forEach(function (b) {
    var T = PAINT.tabs[b], sid = idOf[T.title], K = kinds[b] || [], V = (vias || {})[b] || null, sent = V ? V.col + 1 : colN(T.sent), end = sent + 1;   // 발송확인 칸 = 연락수단 바로 다음(2026-12-24: 본관 연락처가 P~R에서 M~O로 옮겨져 있어 머리글에서 찾은 자리로)
    if (sid === undefined) return;
    reqs.push({ repeatCell: { range: { sheetId: sid, startRowIndex: 12, endRowIndex: Math.min(300, rowsOf[T.title]), startColumnIndex: 1, endColumnIndex: end }, cell: { userEnteredFormat: { backgroundColor: null } }, fields: 'userEnteredFormat.backgroundColor' } });
    var rows = K.map(function (kind, i) {
      var cells = [];
      for (var c = 1; c < end; c++) {
        var L = colL_(c + 1), bg = null;
        if (T.white.indexOf(L) >= 0) bg = PAINT.white;
        if (L === T.kind) bg = PAINT.kind[kind] || null;
        if (c === sent && (kind === '재실청소' || kind === '전체재실')) bg = PAINT.sent;
        if (V && c === V.col) { var v = String(V.vals[i] || '').replace(/2$/, ''); bg = PAINT.via[v] || null; }
        if (12 + i + 1 > T.condEnd && T.white.indexOf(L) >= 0 && ['C', 'D', 'E', 'F', 'G'].indexOf(L) >= 0) {   // 조건부 서식 범위 밖 줄은 직접
          bg = (todays[b] || [])[i] === '당일' ? PAINT.cond['당일'] : PAINT.cond[kind] || PAINT.white; }
        cells.push({ userEnteredFormat: { backgroundColor: bg } });
      }
      return { values: cells };
    });
    if (rows.length) reqs.push({ updateCells: { range: { sheetId: sid, startRowIndex: 12, endRowIndex: 12 + rows.length, startColumnIndex: 1, endColumnIndex: end }, rows: rows, fields: 'userEnteredFormat.backgroundColor' } });
  });
  reqs = reqs.concat(more || []);
  var res = UrlFetchApp.fetch(base + ':batchUpdate', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ requests: reqs }), headers: H, muteHttpExceptions: true });
  return res.getResponseCode();
}
// ---- 01:00 내일 청소표 자동 생성(DB 규칙 0056 — 결정 185 · 186 · 187 · 188 · 189) ----
//   이 함수의 아래쪽(새벽 자동 · 시험 폴더)은 그림자 실행만(185 = 가, 257 = 가로 멈춤): 서버가 시험 폴더(Supabase 함수 비밀 GDRIVE_CLEAN_MAKE_FOLDER)를 알려 줄 때만 만든다.
//   실제 청소표 폴더에 만드는 것은 이 코드에서 꺼 둔다(대조 뒤 Ops · 대표 확인하고 켬). 손으로 만든 "MMDD 청소표"는 서버가 보고 187대로 판단한다.
//   차례(서울 01:00~07:00, 날짜마다 한 번): 서버 make(대상 날짜 · 그날 파일 · 전날 파일) → go면 전날 실제 청소표를 시험 폴더로 복사 · 13행 아래 지움(copyClear_)
//   → 서버가 준 칸 · 날짜 쓰기 → 연락처(189, fillContacts_ — 구글 안에서만) → made(파일 이름 · 줄 수). 구글 오류는 makefail(종류만). 로그 · 서버에 손님 값 없음.
// 지금 물을 때인가(하루 실행 한도 90분 — 2026-12-24 Ops: 5분마다 하루 288번은 부담). 야간 프론트가 누르는 22~07시에만 5분마다(하루 최대 108번, 만든 뒤에는 멈춤),
//   낮(OWNER · 부서장)은 1시간에 1번(정시 뒤 첫 실행). 화면(js/app.js ctmOneBox)의 "최대 5분 / 다음 정시" 문구와 같은 시각
function makeAsk_() {
  var h = kstHour_();
  if (P.getProperty('MAKE_OFF') === new Date(Date.now() + 2 * 3600e3 + 864e5).toISOString().slice(0, 10)) return false;   // 서버 targetDate와 같은 식
  if (+(P.getProperty('MAKE_NEXT') || 0) > Date.now()) return false;
  if (h >= DAY_END || h < NIGHT_END) return true;
  if (P.getProperty('MAKE_SLOT') === hourSlot_()) return false;
  P.setProperty('MAKE_SLOT', hourSlot_()); return true;
}
function makeTick_(secret) {
  var url = OPS_URLS.prod, pend = JSON.parse(P.getProperty('MAKE_POST') || 'null');
  if (pend) {   // 이름까지 바꿨는데 OPS에 알리지 못한 경우: 다시 만들지 않고 결과만 다시 알림(1시간 지나면 그만)
    if (Date.now() - pend.at > 3600e3) P.setProperty('MAKE_POST', 'null');
    else { post_(url, secret, pend); P.setProperty('MAKE_POST', 'null'); return '만들기: 만든 결과를 다시 알림'; }
  }
  if (!makeAsk_()) return '';
  var q = post_(url, secret, { step: 'makeq' });   // 짧게 묻는다 — 만들 것이 없으면 구글은 부르지 않음
  if (q && q.done) P.setProperty('MAKE_OFF', q.done);          // 이 날짜는 이미 만듦 → 07:00에 날짜가 바뀔 때까지 묻지 않음
  if (q && q.off) P.setProperty('MAKE_NEXT', String(Date.now() + (kstHour_() >= DAY_END || kstHour_() < NIGHT_END ? 9 * 60e3 : 3600e3)));   // 버튼이 꺼져 있음 → 밤에는 10분, 낮에는 1시간 뒤에 다시(그날 밤 켜면 바로 듣게)
  if (!q || !q.want) return '';
  var date = q.date, y = new Date(Date.parse(date + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
  if (q.real) return makeReal_(secret, date, y, false);
  if (P.getProperty('MAKE_DONE') === date) return '';
  var found = google_(function () { return driveList_("(name = '" + cleanName_(date) + "' or name = '" + cleanName_(y) + "') and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false", 'files(id,name,createdTime,modifiedTime,parents)'); });
  if (found.fail) return '만들기: 구글 ' + found.fail;
  var by = function (iso) { return found.files.filter(function (f) { return String(f.name || '').trim() === cleanName_(iso); }); };
  var r = post_(url, secret, { step: 'make', date: date, files: by(date), yfiles: by(y), chains: found.chains });
  if (r.status === 'none') { P.setProperty('MAKE_DONE', date); return ''; }   // 만들 차례 아님(이미 만듦 · 기능 꺼짐 등) — 그 날짜는 다시 묻지 않음
  if (r.status === 'retry') return '만들기: 다시(' + (r.code || '') + ')';
  if (r.status !== 'go') { P.setProperty('MAKE_DONE', date); return '만들기: ' + r.status + (r.code ? '(' + r.code + ')' : ''); }
  if (!r.test || !r.folder || r.date !== date || /^\d{4} 청소표$/.test(String(r.name || '').trim())) {   // 실제 폴더 만들기는 아직 꺼짐(185 = 가)
    P.setProperty('MAKE_DONE', date); post_(url, secret, { step: 'makefail', date: date, code: 'script' }); return '만들기: 실제 폴더는 아직 꺼짐';
  }
  var c = copyClear_(r.template, r.folder, String(r.name).slice(0, 100));
  if (!c.id) { post_(url, secret, { step: 'makefail', date: date, code: c.code === 403 || c.code === 404 ? 'gperm' : 'google' }); return '만들기: ' + c.line; }
  // 결정 192 = 가(2026-12-12, 대표 원문 "192가"): 본관 재실 · 전체 묶음 안 = 연락수단 순(라인 → 문자 → 왓츠앱 → 위챗 → 카톡), 그다음 이메일 → 연락처 없음 · 빈 줄, 같으면 서버가 준 순서(UH기준).
  //   객실청소(당일) 묶음 · 신관은 그대로. 연락수단은 서버로 보내지 않으므로 구글 안(여기)에서 정렬한다.
  var stays = null;
  try { stays = resvStays_(date, secret); } catch (e) { stays = null; }
  if (stays) (r.writes || []).forEach(function (w) { if (/본관/.test(w.range)) w.values = sortByVia_(w.values, stays.main, date); });
  var data = (r.writes || []).map(function (w) { return { range: w.range, values: w.values }; })
    .concat([{ range: "'청소표(본관)'!C2", values: [[r.serial]] }, { range: "'청소표(신관)'!B2", values: [[r.serial]] }]);
  var wr = UrlFetchApp.fetch('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(c.id) + '/values:batchUpdate', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ valueInputOption: 'RAW', data: data }), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (wr.getResponseCode() !== 200) { post_(url, secret, { step: 'makefail', date: date, code: 'google' }); return '만들기: 값 쓰기 ' + wr.getResponseCode(); }
  var ct = '', fc = null, pc = 0;
  try { fc = fillContacts_(c.id, date, secret, stays); ct = fc.line; } catch (e) { ct = '연락처 실패'; }
  var kinds = { main: [], annex: [] }, todays = { main: [], annex: [] };   // 서버가 준 칸에서 줄별 청소 종류(본관 B13:I의 7번째 · 신관 F13:H의 2번째)
  (r.writes || []).forEach(function (w) {
    if (/본관/.test(w.range)) w.values.forEach(function (v) { kinds.main.push(v[6]); todays.main.push(v[0]); });
    else if (/!F13:/.test(w.range)) w.values.forEach(function (v) { kinds.annex.push(v[1]); });
    else if (/!B13:/.test(w.range)) w.values.forEach(function (v) { todays.annex.push(v[0]); });
  });
  try { pc = paintRows_(c.id, kinds, todays, fc && fc.vias); } catch (e) { pc = -1; }
  post_(url, secret, { step: 'made', date: date, name: r.name, main: r.main, annex: r.annex, resv_at: r.resv_at });
  P.setProperty('MAKE_DONE', date);
  console.log('만들기: 「' + r.name + '」 본관 ' + r.main + ' · 신관 ' + r.annex + ' · 넘긴 전체재실 ' + r.carried + ' · 색 ' + pc + ' · 연락처 ' + ct);
  return '만들기: 만듦(본관 ' + r.main + ' · 신관 ' + r.annex + ')';
}
// ---- [청소표 만들기] 버튼(2026-12-24 대표 원문 "청소표 제작 너무 어려운데 ? 좀 훨씬 쉽게 해주면 안돼 ?") ----
//   OPS에서 버튼을 누르면(clean_make 요청) 5분 실행이 여기로 온다. 서버 스위치 CLEAN_MAKE_BUTTON이 꺼져 있으면 오지 않는다.
//   차례: 전날 「MMDD 청소표」에서 호수별 고정 메모 · 신관 비번 · 완료 · 발송완료를 읽음(구글 안에서만)
//     → 서버 make(줄 목록) → 전날 표를 「MMDD 청소표 만드는 중」으로 복사 · 두 청소표 탭 13행 아래만 비움(정산 · 린넨 · 객실 현황 탭은 달 · 해 단위로 이어 적는 장부라 그대로)
//     → 줄 · 비번 · 고정 메모 · 연락처(446) · 발송완료(447) · 날짜를 한 번에 씀 → 색 → 다시 읽어 확인 → 같은 이름이 여전히 없으면 「MMDD 청소표」로 이름을 바꿈.
//   중간에 어긋나면 만들던 복사본만 휴지통. 전날 표 · 이미 있는 「MMDD 청소표」에는 쓰지 않는다. 담당 · 완료 · 확인은 비운다(키핑 부서장이 적음).
//   서버로 보내는 것 = 호수 · 줄 수 · 새 파일 id뿐(비번 · 메모 글 · 연락처 · 이름 없음). 로그도 건수만.
var MAKE_ING = ' 만드는 중';   // 끝나기 전 이름 — 청소표 연동은 「MMDD 청소표」만 찾으므로 덜 만든 표를 읽지 않는다
var MAKE_TAB = { main: { title: '청소표(본관)', date: 'C2', from: 1, no: 5, lab: 6, kind: 7 }, annex: { title: '청소표(신관)', date: 'B2', from: 1, no: 3, pw: 4, lab: 5, kind: 6 } };   // 0 = A열. 12행 머리글로 다시 확인
var FIXED_MARK_ = /★\s*고정|고정\s*메모|고정\s*★|\[\s*고정\s*\]|<\s*고정\s*>|\*\s*청소\s*고정/;   // web/ct-make.js FIXED_MARK와 같게(시험이 비교)
function fixedOf_(memo) {
  var L = String(memo || '').split('\n'), i = -1;
  for (var k = 0; k < L.length && i < 0; k++) if (FIXED_MARK_.test(L[k])) i = k;
  return i < 0 ? '' : [L[i].trim()].concat(L.slice(i + 1).map(function (l) { return l.trim(); }).filter(Boolean)).join('\n');
}
// 고정 메모에 한 번짜리로 보이는 줄(날짜 · 시간 · 오늘 …)이 있나 — js/seocho-ct.js fixedSusp와 같게(시험이 비교)
function fixedSusp_(block) {
  return String(block || '').split('\n').slice(1).map(function (t) { return t.trim(); }).some(function (t) { return t && (/^\d{1,2}\s*[\/.월]\s*\d{1,2}/.test(t) || /^[\d\s:~∼\-시분()]+$/.test(t) || /오늘|금일|내일|미체크인|노쇼/.test(t) || (/^\d{1,2}\s*(:\d{2})?\s*시?\s*[~∼\-]/.test(t) && !/매일|고정|항상|요일|월수금|화목/.test(t))); });
}
// 결정 446 = 가(야간 검수 na/와 같게): na/ 해석을 그대로 옮김 = js/settle/sdb.js extractGuest의 전화 · 메신저 부분 + na/index.html contactFromRes. 규칙 글은 원본과 글자까지 같게(gsheet-make-test.js가 비교).
//   한국 휴대폰 → "문자", 없으면 메신저 줄("라인2-이름" · "위챗: 이름" · 한자 · 가나 이름 · 왓츠앱 번호)의 뒤 글 그대로 → 그 종류. 둘 다 없으면 makeContact_가 해외 번호 · 아이디(contactOf)를 봄.
//   2026-12-25 연습 표: contactOf만 써서 19실이 빈칸 · 해외 번호가 메신저보다 먼저 나왔음 → 12/26 실제 표와 견줘 바로잡음
var NA_CHANNEL_ = /^\s*[\\>*\d]*\s*(?:\*?연장\*?\s*)?(아고다|고다|트립닷컴|씨트립|트립|익스피디아|익스|부킹닷컴|부킹|야놀자|여기어때|스테이션|디다트래블|디다트레블|다트래블|웹베즈|현장결제|에어비앤비|비엔비|네이버|트래블로카|올마이투어|직접결제|B2B)\s*[-–]/m;
var NA_MSG_ = /^\s*[*<]?\s*(왓츠앱|와츠앱|왓츠업|whats\s*app|위챗|wechat|라인|line|카톡|카카오톡|카카오|kakao\s*talk|kakao|텔레그램|telegram)(?:\d(?!\d)|\s+\d(?=\s|[:：\-]))?\s*[:：\-]?\s*(.+)$/i;
var NA_MSG_KO_ = /^[^\S\n]*[*<]?[^\S\n]*(?:(왓츠앱|와츠앱|왓츠업|위챗|라인|카톡|카카오톡|카카오|텔레그램)(?:\d(?!\d)|\s+\d(?=\s|[:：\-]))?\s*[:：\-]?|(whats\s*app|wechat|line|kakao\s*talk|kakao|telegram)(?:\d(?!\d)|\s+\d(?=\s|[:：\-]))?\s*[:：])\s*(.+)$/i;
var NA_MSG_ID_ = /(왓츠앱|와츠앱|왓츠업|위챗|라인|카톡|카카오톡|카카오|텔레그램|whats\s*app|wechat|line|kakao\s*talk|kakao|telegram)(?:\d(?!\d)|\s+\d(?=\s|[:：\-]))?\s*[:：\-]?\s*(.+)$/i;
var NA_STD_ = { whatsapp: '왓츠앱', 와츠앱: '왓츠앱', 왓츠업: '왓츠앱', wechat: '위챗', line: '라인', 카카오톡: '카톡', 카카오: '카톡', kakaotalk: '카톡', kakao: '카톡', telegram: '텔레그램' };
function naMsgOk_(id) {
var t = String(id || "").trim();
if (!t.replace(/[\s.,·•_\-:：^~!?'"`]/g, "")) return false;
if (/^(없음|없어요|미기재|미확인|확인\s*필요|확인중|모름|불가|추후)$/.test(t)) return false;
if (!/^\+/.test(t) && /^\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{1,7}$/.test(t)) return false;
return true;
}
function naContact_(cm) {
  var c = String(cm || ''), h = c.match(NA_CHANNEL_), phone = '', msg = '';
  (h ? c.slice(0, h.index) : '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (line) {   // 플랫폼 줄 위쪽만(직원이 적는 곳)
    var m = line.match(NA_MSG_); if (m) { if (!msg && naMsgOk_(m[2])) msg = line; return; }
    if (/^(?:\d{13,19}|\d{4}[ -]\d{4}[ -]\d{4}[ -]\d{1,7})/.test(line) || /^\d{13,19}$/.test(line.replace(/[\s-]/g, '')) || /^\d{1,2}\s*\/\s*\d{2}$/.test(line)) return;   // 카드 꼴
    var k = line.match(/(?:^|[^\d])(01[016789])[\s-]?(\d{3,4})[\s-]?(\d{4})(?!\d)/); if (k && !phone) phone = k[1] + '-' + k[2] + '-' + k[3];
  });
  if (!msg) c.split(/\r?\n/).some(function (raw) { var m = raw.trim().match(NA_MSG_KO_); if (m && naMsgOk_(m[3])) { msg = raw.trim(); return true; } return false; });
  if (phone) return [phone, '문자'];
  var q = msg && msg.match(NA_MSG_ID_); return q ? [q[2].trim().replace(/^(?:id|아이디)(?:\s*[:：]\s*|\s+)/i, ''), NA_STD_[q[1].toLowerCase().replace(/\s/g, '')] || q[1]] : ['', ''];
}
// 이메일 · "연락처 없음"은 넣지 않음
function makeContact_(cm) {
  var a = naContact_(cm); if (a[0]) return a;
  var k = CT_.contactOf(cm), kr = k.phones.filter(function (x) { return /^01[016789]/.test(x); })[0];
  if (k.phones.length) return [kr || k.phones[0], '문자'];
  return k.idList.length ? [k.idList[0].v, k.idList[0].via] : ['', ''];
}
// 전날 표의 연락처를 옮겨도 되는 방인가(2026-12-25 연습에서 계속 묵는 38실이 빈칸 — na/ contactFor는 전날 값을 그대로 둠, 결정 446).
//   다른 손님 번호가 들어가는 것이 빈칸보다 위험하므로 확실할 때만 true: 그저께 밤 · 어젯밤 · 오늘 밤이 같은 칸이거나, 나뉜 칸이면 이름 · 전화 · 메신저 · 예약번호가 하나라도 같거나,
//   「연장」 칸인데 앞 칸과 사람 정보가 부딪히지 않을 때. 빈방(Miss) · 겹친 칸 · 단서 없는 이어짐 · 예약표에 없는 방은 false. O = 해가 바뀌는 날의 지난해 예약표(없으면 생략)
function sureGuest_(S, O, no, D) {
  var key = function (x) { return (x[0] === 'q' ? 'n' : x[0]) + x.slice(1); }, ids = function (c) { return (c.ids || []).map(key); };
  var at = function (d) {
    var go = function (T) { var R = ((T || {}).rooms || {})[no], h = []; if (R) Object.keys(R.cells || {}).forEach(function (k) { var c = R.cells[k]; if (c.s <= d && d <= c.e) h.push(c); }); return h; };
    var h = go(S); if (!h.length && O && O !== S) h = go(O);
    return h.length === 1 && !/^miss$/i.test(String(h[0].txt || '').trim()) ? h[0] : null;
  };
  var same = function (a, b) {
    var A = ids(a), B = ids(b); if (A.some(function (x) { return B.indexOf(x) >= 0; })) return true;
    return !!b.ext && !['n', 'm', 'p'].some(function (k) { var h = function (x) { return x[0] === k; }; return A.some(h) && B.some(h); });
  };
  var from = CT_.addDays(D, -2), cur = at(D); if (!at(from) || !at(CT_.addDays(D, -1))) return false;   // 사흘 밤 모두 칸이 하나씩 분명해야 함
  for (var i = 0; cur && cur.s > from && i < 3; i++) { var prev = at(CT_.addDays(cur.s, -1)); cur = prev && same(prev, cur) ? prev : null; }
  return !!cur && cur.s <= from;
}
// 전날(또는 방금 만든) 청소표의 두 탭: 칸 자리(머리글로 확인) + 호수별 값. 담당 칸은 읽지 않는다. 연락처 · 연락수단은 이 스크립트 안에서만 쓰고 서버 · 로그로 보내지 않는다. 자리가 다르면 null
function makeRead_(id) {
  var base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id), out = {}, ok = true;
  var meta = gfetch_(base + '?fields=' + encodeURIComponent('sheets(properties(sheetId,title,gridProperties(rowCount)),basicFilter)'), '탭');
  var get = function (rs, un) { return (gfetch_(base + '/values:batchGet?' + rs.map(function (r) { return 'ranges=' + encodeURIComponent(r); }).concat(un ? ['valueRenderOption=UNFORMATTED_VALUE'] : []).join('&'), '전날 표 읽기').valueRanges || []).map(function (v) { return v.values || []; }); };
  var heads = get(['main', 'annex'].map(function (b) { return "'" + MAKE_TAB[b].title + "'!A12:T12"; }));
  ['main', 'annex'].forEach(function (b, i) {
    var T = MAKE_TAB[b], sh = (meta.sheets || []).filter(function (x) { return x.properties.title === T.title; })[0];
    var h = ((heads[i] || [])[0] || []).map(function (v) { return String(v || '').replace(/\s+/g, ''); }), ct = h.indexOf('연락처');
    if (!sh || h[T.no] !== '호수' || h[T.lab] !== '객실구분' || h[T.kind] !== '청소' || (T.pw && !/^(비번|비밀번호)$/.test(h[T.pw] || '')) || ct < T.kind + 5 || h[ct + 1] !== '연락수단' || h[ct + 2] !== '발송확인') { ok = false; return; }
    out[b] = { sid: sh.properties.sheetId, rows: Math.min(300, (sh.properties.gridProperties || {}).rowCount || 300), filter: sh.basicFilter || null, ct: ct, memo: T.kind + 1, done: T.kind + 2, room: {}, dup: [], n: 0 };
  });
  if (!ok) return null;
  ['main', 'annex'].forEach(function (b) {
    var T = MAKE_TAB[b], O = out[b], r = function (c1, c2) { return "'" + T.title + "'!" + colL_(c1 + 1) + '13:' + colL_(c2 + 1) + O.rows; };
    var v = get([r(T.no, O.done), r(O.ct, O.ct + 2)]), raw = T.pw ? get([r(T.pw, T.pw)], true)[0] : [];
    v[0].forEach(function (row, i) {
      var m = String((row || [])[0] || '').trim().match(/^(\d{3,4})\s*호?$/); if (!m) return;
      var no = String(+m[1]), at = function (c) { return String((row || [])[c - T.no] || ''); }, x = { kind: at(T.kind).trim(), memo: at(O.memo), done: /완료/.test(at(O.done)), ns: /노\s*쇼/.test(at(O.done)), sent: /발송완료/.test(String((v[1][i] || [])[2] || '')), ct: String((v[1][i] || [])[0] || '').trim(), via: String((v[1][i] || [])[1] || '').trim(), at: 13 + i };
      if (T.pw) { var f = at(T.pw).trim(), u = (raw[i] || [])[0]; x.pw = f === '' ? '' : typeof u === 'number' && String(u) === f ? u : f; }   // 앞자리 0이 있는 비번은 보이는 글자 그대로
      O.n++; O.last = 13 + i;
      if (O.room[no]) { O.dup.push(no); if (T.pw && String(O.room[no].pw) !== String(x.pw)) O.room[no].pw = ''; if (O.room[no].ct !== x.ct) O.room[no].ct = O.room[no].via = ''; return; }   // 같은 호수가 두 번이고 비번 · 연락처가 다르면 모르는 것으로
      O.room[no] = x;
    });
  });
  return out;
}
// 전날 표의 칸 서식 · 줄 높이(값은 읽지 않음). 줄 순서가 바뀌면 전날 그 자리의 서식(빈칸이던 칸의 작은 글자, 혼자 높은 줄)이 다른 방에 남으므로(2026-12-26 대표 지적) 칸마다 하나로 맞춘다.
//   기준값 = 그 칸에서 직접 정해 둔 값 가운데 가장 많은 것(정해 둔 줄이 넷 중 하나보다 적으면 그대로 둠), 줄 높이 = 가장 많은 높이. 못 읽으면 null(서식만 그대로, 만들기는 계속)
var FMT_KEYS = ['horizontalAlignment', 'verticalAlignment', 'wrapStrategy', 'textFormat.fontSize', 'textFormat.bold', 'textFormat.fontFamily'];
function makeFmt_(id, O2, n2) {
  try {
    var bs = ['main', 'annex'], q = bs.map(function (b) { return 'ranges=' + encodeURIComponent("'" + MAKE_TAB[b].title + "'!B13:" + colL_(O2[b].ct + 3) + (n2 ? 12 + n2[b] : O2[b].last)); }).join('&');
    var got = gfetch_('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id) + '?' + q + '&fields=' + encodeURIComponent('sheets(properties.title,data(rowMetadata.pixelSize,rowData.values.userEnteredFormat(horizontalAlignment,verticalAlignment,wrapStrategy,textFormat(fontSize,bold,fontFamily))))'), '서식'), out = {};
    var most = function (a) { var m = {}, k = null; a.forEach(function (v) { if (v === undefined || v === null || v === '') return; var s = JSON.stringify(v); m[s] = (m[s] || 0) + 1; if (k === null || m[s] > m[k]) k = s; }); return k === null ? null : { v: JSON.parse(k), n: m[k], all: Object.keys(m).reduce(function (t, x) { return t + m[x]; }, 0) }; };
    bs.forEach(function (b) {
      var sh = (got.sheets || []).filter(function (x) { return x.properties.title === MAKE_TAB[b].title; })[0], d = sh.data[0], rows = d.rowData || [], w = O2[b].ct + 2, cols = [], cells = [], on = {}; Object.keys(O2[b].room).forEach(function (no) { on[O2[b].room[no].at - 13] = 1; });   // 기준값은 방이 적힌 줄에서만(아래쪽 빈 줄 · 옛 줄이 흐리지 않게)
      var real = function (_, i) { return n2 || on[i]; }, nr = rows.filter(real).length;
      for (var c = 0; c < w; c++) { var one = {}, vs = rows.map(function (r) { var f = ((r.values || [])[c] || {}).userEnteredFormat || {}, t = f.textFormat || {}; return { horizontalAlignment: f.horizontalAlignment, verticalAlignment: f.verticalAlignment, wrapStrategy: f.wrapStrategy, 'textFormat.fontSize': t.fontSize, 'textFormat.bold': t.bold, 'textFormat.fontFamily': t.fontFamily }; });
        var use = vs.filter(real), big = use.filter(function (v) { return v['textFormat.fontSize']; }); if (big.length >= 3 && big.length * 10 >= nr) use = big;   // 글자 크기를 정해 둔 줄이 열에 하나(3줄) 이상이면 그 줄들에서만 고름(기본 서식 줄의 글꼴 · 세로 맞춤이 섞이지 않게). 넷에 하나였을 때는 12/26 신관 담당 칸(137줄 중 33줄만 14 굵게)이 빠져 두 크기가 섞임
        FMT_KEYS.forEach(function (k) { var m = most(use.map(function (v) { return v[k]; })); if (m && m.all * 4 >= use.length) one[k] = m.v; else if (vs.some(function (v) { return v[k] !== undefined; })) one[k] = null; }); cols.push(one);   // null = 몇 줄만 정해 둔 것 → 많은 쪽인 기본 서식으로(지움). 칸마다 서식이 하나만 남게
        cells.push(vs); }
      var hs = (d.rowMetadata || []).map(function (m) { return m.pixelSize; }), hm = most(hs.filter(real));
      out[b] = { cols: cols, cells: cells, h: hs, hm: hm ? hm.v : 0 };
    });
    return out;
  } catch (e) { return null; }
}
function makeFmtReq_(sid, col, n, one) {   // 한 칸(열)의 13행부터 n줄을 기준 서식으로
  var f = {}, t = {}, keys = Object.keys(one); if (!keys.length) return null;
  keys.forEach(function (k) { if (one[k] === null) return; if (k.indexOf('textFormat.') === 0) t[k.slice(11)] = one[k]; else f[k] = one[k]; }); if (Object.keys(t).length) f.textFormat = t;
  return { repeatCell: { range: { sheetId: sid, startRowIndex: 12, endRowIndex: 12 + n, startColumnIndex: col, endColumnIndex: col + 1 }, cell: { userEnteredFormat: f }, fields: keys.map(function (k) { return 'userEnteredFormat.' + k; }).join(',') } };
}
// 혼자 높은(낮은) 줄만 "내용에 맞춤"으로 — 높이를 숫자로 고정하면 긴 메모가 잘릴 수 있음. 방금 만든 복사본에만(부르는 곳 = makeReal_). 실패해도 만들기는 계속
function makeFit_(id, reqs) {
  return reqs.length ? UrlFetchApp.fetch('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(id) + ':batchUpdate', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ requests: reqs }), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true }).getResponseCode() : 200;
}
function makeTrash_(id) {   // 방금 이 스크립트가 만든 복사본만(부르는 곳 = makeReal_)
  return UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?supportsAllDrives=true', { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ trashed: true }), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true }).getResponseCode();
}
function makeName_(id, name) {   // 방금 만든 복사본의 이름 바꾸기(부르는 곳 = makeReal_)
  return UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?supportsAllDrives=true', { method: 'patch', contentType: 'application/json', payload: JSON.stringify({ name: name }), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true }).getResponseCode();
}
// 달이 바뀌는 날은 새 달 폴더에. 해가 같으면 전날과 같은 연도 폴더 안의 「n월」, 해가 바뀌면(12/31 → 1/1) 전날 연도 폴더가 아닌 곳의 「1월」 가운데 지난 340일 안에 만든 것
//   → 지난해 · 지지난해 「1월」은 고르지 않는다. 하나로 정해지지 않으면 전날 폴더 + 화면 안내
function makeDir_(date, y, dir, chain) {
  if (date.slice(0, 7) === y.slice(0, 7)) return { id: dir, old: false };
  var got = driveList_("name = '" + (+date.slice(5, 7)) + "월' and mimeType = 'application/vnd.google-apps.folder' and trashed = false", 'files(id,name,createdTime,parents)');
  var up = (chain || []).slice(2), year = (chain || [])[1], same = date.slice(0, 4) === y.slice(0, 4);   // chain = 전날 파일의 [달 폴더, 연도 폴더, 청소표 폴더, …]
  var c = got.files.filter(function (f) { var p = (f.parents || [])[0]; return same ? p === year : p !== year && Date.parse(f.createdTime || 0) >= Date.now() - 340 * 864e5 && (got.chains[f.id] || []).some(function (q) { return up.indexOf(q) >= 0; }); });
  return c.length === 1 ? { id: c[0].id, old: false } : { id: dir, old: true };
}
// 연습 표 맞춰 보기(2026-12-25 Ops "대조에서 「맞음」으로 볼 기준을 숫자로"): 만든 표를 ① 전날 표(방 · 비번 · 고정 메모) ② 방금 다시 읽은 예약표(나감 · 이어 묵음 · 들어옴)와 견줘
//   건수와 호수만 적는다. 비번 · 메모 글 · 손님 값은 적지 않는다. 예약표는 이 스크립트가 직접 읽은 칸이라 OPS 서버가 늦거나 잘못 받은 것도 드러난다(읽는 규칙은 같으므로 규칙 자체의 오류는 못 잡음)
function makeCheck_(W, Y, N, stays, chk, date, keep) {
  try {
    var pre = CT_.addDays(date, -1), nm = { main: '본관', annex: '신관' }, L = function (a) { return a.length + (a.length ? '(' + a.join(',') + ')' : ''); }, out = [], stay = function (k) { return k === '재실청소' || k === '전체재실'; };
    var blank = 0, had = [], stays2 = 0;   // 기준 9(2026-12-25): 연락처 빈 재실 · 전체재실, 그중 전날 표에는 적혀 있던 방(같은 손님인지 확실하지 않아 비운 것)
    ['main', 'annex'].forEach(function (b) {
      W[b].forEach(function (x) { var o = Y[b].room[String(x.no)] || {}; if (!stay(x.k)) return; stays2++; if (x.ct) return; blank++; if (stay(o.kind) && o.ct && !/^연락처\s*없음$/.test(o.ct)) had.push(nm[b] + ' ' + x.no); });
      var has = {}, k = { 객실청소: 0, 준비완료: 0, 재실청소: 0, 전체재실: 0 }, neu = [], fx = 0, fxAll = 0, pw = 0, pwAll = 0, same = 0, bad = [], lost = [], none = [], chg = 0;
      W[b].forEach(function (x) { var no = String(x.no), o = Y[b].room[no], g = N[b].room[no]; has[no] = x; k[x.k] = (k[x.k] || 0) + 1; if (!o) neu.push(no); if (x.fx) { fxAll++; if (g.memo.trim() === x.fx.trim()) fx++; } });
      Object.keys(Y[b].room).forEach(function (no) { var o = Y[b].room[no]; if (b !== 'annex' || o.pw === '' || !has[no]) return; pwAll++; if (String(N[b].room[no].pw) === String(o.pw)) pw++; });
      var S = stays && stays[b] && stays[b].rooms; if (S) {
        var at = function (R, d) { var hit = null; Object.keys(R.cells || {}).forEach(function (i) { var c = R.cells[i]; if (c.s <= d && d <= c.e && !/^miss$/i.test(String(c.txt || '').trim())) hit = c; }); return hit; };   // Miss = 빈방(결정 475)
        var want = function (no) { var R = S[no]; if (!R) return ''; var a = at(R, pre), c = at(R, date); return a && c ? (a === c || CT_.stayStart(R, c) < date ? '이어' : '나감') : a ? '나감' : c ? '들어옴' : ''; };
        Object.keys(has).forEach(function (no) { var w = want(no), x = has[no].k; if (!w) none.push(no); else if (w === '이어' ? stay(x) : w === '나감' ? x === '객실청소' : x === '객실청소' || x === '준비완료') same++; else bad.push(no + ' ' + w + '/' + x); });
        Object.keys(S).forEach(function (no) { if (!has[String(+no)] && want(no)) lost.push(no); });
      }
      out.push(nm[b] + ' 방 ' + W[b].length + ' — 전날 표에만 ' + L(chk.g.filter(function (no) { return Y[b].room[no] && !has[no]; })) + ' · 새로 생김 ' + L(neu) + ' · ' + Object.keys(k).map(function (x) { return x + ' ' + k[x]; }).join(' · ')
        + ' / 고정 메모 ' + fx + '/' + fxAll + (b === 'annex' ? ' / 비번 ' + pw + '/' + pwAll : '')
        + (S ? ' / 예약표와 맞음 ' + same + ' · 다름 ' + L(bad) + ' · 표에 빠짐 ' + L(lost) + ' · 예약표에는 빈방 ' + L(none) : ' / 예약표를 못 읽어 견주지 못함'));
    });
    return '\n[맞춰 보기] ' + out.join('\n[맞춰 보기] ') + '\n[맞춰 보기] 비번 모르는 방 ' + L(chk.p) + ' · 퇴실이라 옮기지 않은 고정 메모 ' + L(chk.o) + ' · 줄이 없는 고정 메모 ' + L(chk.l) + ' · 한 번짜리로 보이는 메모 ' + L(chk.s)
      + '\n[맞춰 보기] 연락처 빈 재실 ' + blank + '실 / ' + stays2 + '(그중 전날 표에 있던 방 ' + L(had) + ') · 전날 표에서 옮김 ' + keep.n + ' · 옮긴 것이 예약표와 다름 ' + L(keep.diff);
  } catch (e) { return '\n[맞춰 보기] 하지 못함(' + (e && e.name) + ')'; }
}
// 만든 연습 표의 서식을 다시 읽어 기준과 다른 칸 · 높이가 다른 줄을 센다(기준 10, 2026-12-26)
function makeFmtLine_(id, Y, W, FM, fitN, ft) {
  var G2 = FM && makeFmt_(id, Y, { main: W.main.length, annex: W.annex.length }); if (!G2) return '\n[맞춰 보기] 서식을 읽지 못함 — 눈으로 확인';
  var bad = [], hs = [];
  [['main', '본관'], ['annex', '신관']].forEach(function (p) { var b = p[0];
    FM[b].cols.forEach(function (one, c) { var n = G2[b].cells[c].filter(function (v) { return FMT_KEYS.some(function (k) { return (v[k] === undefined ? null : v[k]) !== (one[k] === undefined ? null : one[k]); }); }).length; if (n) bad.push(p[1] + ' ' + colL_(c + 2) + '칸 ' + n); });
    G2[b].h.forEach(function (h, i) { if (h !== FM[b].hm) hs.push(p[1] + ' ' + (13 + i) + '행 ' + h + 'px'); }); });
  return '\n[맞춰 보기] 서식 어긋난 칸 ' + (bad.length ? bad.join(', ') : 0) + ' · 전날 혼자 높던 줄 ' + fitN + '(내용에 맞춤 ' + ft + ') · 지금 높이 다른 줄 ' + hs.length + (hs.length ? '(' + hs.slice(0, 10).join(', ') + ')' : '');
}
// 만들기 직전에 전날 청소표를 OPS로 한 번 더(2026-12-26): 정시 연동은 21시대가 마지막이라, 그 뒤에 적은 전체재실 「완료」를 서버가 몰라 내일도 전체재실로 나왔다.
//   정시 연동과 같은 길 · 같은 칸(서버가 정한 허용 칸)만, 시트에는 쓰지 않음. 못 읽으면 마지막 연동 값으로 만들고 표시만 남김(1 = 못 읽음).
//   구글 오류를 연동 실패로 알리지 않는다(정시 연동이 멈춘 것이 아님). 02~07시에는 서버가 오늘 파일만 받으므로(pickFile) 부르지 않고, 02시 뒤에 고친 표일 때만 표시(00~02시에는 정시 연동도 5분마다 읽음)
function makeReread_(url, secret, f, chains) {
  var h = kstHour_();
  if (h >= 2 && h < NIGHT_END) return Date.parse(f.modifiedTime || 0) > Date.parse(kstDay_() + 'T02:00:00+09:00') ? 1 : 0;
  try { var r = cleanSend_(url, secret, { files: [f], chains: chains }, {}); if (/^(ok|nochange|skip)$/.test(r.status || '')) return 0; console.error('만들기 전 다시 읽기: ' + (r.gfail || r.code || r.status)); }   // skip = 1분 안에 이미 읽음
  catch (e) { console.error('만들기 전 다시 읽기 실패: ' + String(e && e.message || e).slice(0, 120)); }
  return 1;
}
function makeReal_(secret, date, y, trial) {
  var url = OPS_URLS.prod, SS = "mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false", FF = 'files(id,name,createdTime,modifiedTime,parents)', tmp = '', dir = null;
  var fail = function (code, say) {   // 만들던 복사본만 버리고, 까닭 종류만 알림
    if (tmp) { makeTrash_(tmp); tmp = ''; }
    if (trial) return '연습: ' + say;
    var k = JSON.parse(P.getProperty('MAKE_FAILS') || 'null'), n = k && k.d === date ? k.n + 1 : 1;
    var r = post_(url, secret, { step: 'makefail', date: date, code: code, n: n });
    P.setProperty('MAKE_SLOT', '');
    P.setProperty('MAKE_FAILS', JSON.stringify({ d: date, n: n >= 2 || (r && r.held) ? 0 : n }));
    return '만들기: ' + say;
  };
  try {
    // 637: 조금 다르게 적은 이름(「0101청소표」)도 — 바탕으로 쓰거나 "이미 있음"으로 봄(두 장 만들지 않게)
    var NEW60 = "createdTime > '" + new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 19) + "Z' and ";
    var found = driveList_('(' + cleanQ_(date) + ' or ' + cleanQ_(y) + " or name = '" + cleanName_(date) + MAKE_ING + "') and " + NEW60 + SS, FF), like = function (iso) { return found.files.filter(function (f) { return cleanRank_(f.name, iso) >= 0; }); };
    var by = function (n) { return found.files.filter(function (f) { return String(f.name || '').trim() === n; }); };
    if (!trial) by(cleanName_(date) + MAKE_ING).forEach(function (f) { makeTrash_(f.id); });   // 앞 실행이 중간에 끊겨 남은 것(이 이름은 이 스크립트만 씀)
    var yl = like(y).filter(function (f) { return Date.parse(f.createdTime || 0) >= Date.now() - CLEAN_OLD_MS; }), yp = cleanPick_(yl, y), yc = yp.file ? [yp.file] : yl, Y = null;
    if (yc.length === 1) { Y = makeRead_(yc[0].id); if (!Y) return fail('cols', '전날 청소표 칸 위치가 다름'); }
    var again = yc.length === 1 ? makeReread_(url, secret, yc[0], found.chains) : 0;
    var dn = function (b) { return Y ? Object.keys(Y[b].room).filter(function (no) { return Y[b].room[no].done; }) : []; };
    var r = post_(url, secret, { step: 'make', date: date, try: trial || undefined, files: like(date), yfiles: like(y), chains: found.chains, yid: yc.length === 1 ? yc[0].id : '', ydone: { main: dn('main'), annex: dn('annex') } });
    if (r.status === 'retry') P.setProperty('MAKE_SLOT', '');   // 낮에도 다시 해 볼 것은 5분 뒤에
    if (r.status !== 'go') return (trial ? '연습: ' : '만들기: ') + r.status + (r.code ? '(' + r.code + ')' : '') + (trial && r.msg ? ' — ' + r.msg : '');
    if (!r.real || r.date !== date || r.name !== cleanName_(date) || !Y || r.template !== yc[0].id || !r.folder || r.folder !== (yc[0].parents || [])[0]) return fail('script', '서버 답이 예상과 다름');
    if (trial) {   // 연습은 시험 폴더(가장 최근 「자동 생성 시험 …」 · test.ver 파일이 있는 곳)에만
      var tf = driveList_("(name contains '" + MAKE_TEST_PREFIX.trim() + "' or name contains 'test.ver') and " + SS, FF).files.filter(function (f) { return (f.parents || []).length && f.parents[0] !== r.folder; }).sort(function (a, b) { return Date.parse(b.createdTime || 0) - Date.parse(a.createdTime || 0); })[0];
      if (!tf) return '연습: 시험 폴더를 찾지 못함'; dir = { id: tf.parents[0], old: false };
    } else dir = makeDir_(date, y, r.folder, found.chains[yc[0].id]);
    // 예약표(연락처 · 연락수단 순서) — 못 읽으면 한 번 더, 그래도 안 되면 연락처만 비우고 알림
    var stays = null; for (var i = 0; i < 2 && !stays; i++) { try { stays = resvStays_(date, secret); } catch (e) { stays = null; } }
    // 연락처(446 = na/와 같게): 전날도 묵던 같은 손님이면 전날 표에 적힌 것 그대로(신관 "카톡2"도 그대로), 아니면 예약표 메모에서. 둘 다 없으면 빈칸
    var con = {}, keep = { n: 0, diff: [] }, flat = function (v) { return String(v || '').toLowerCase().replace(/[\s().+-]/g, ''); };
    var contact = function (b, no) {   // 재실 · 전체재실 줄에서만 부른다 → [연락처, 연락수단]
      var k = b + no; if (con[k]) return con[k];
      var o = Y[b].room[no] || {}, c = stays ? makeContact_(guestCm_(stays[b], no, date)) : ['', '']; if (c[1] && b === 'annex') c[1] += '2';
      if (stays && stay(o.kind) && o.ct && !/^연락처\s*없음$/.test(o.ct) && sureGuest_(stays[b], stays.old && stays.old[b], no, date)) {
        keep.n++; var f = flat(c[0]); if (f && flat(o.ct).indexOf(/^\d+$/.test(f) ? f.slice(-8) : f) < 0) keep.diff.push(no);
        c = [o.ct, o.via]; }
      return (con[k] = c);
    };
    var chk = { p: [], o: [], l: [], s: [], g: [], k: [], c: stays ? 0 : 1, m: dir.old ? 1 : 0, r: again }, W = { main: [], annex: [] }, stay = function (k) { return k === '재실청소' || k === '전체재실'; };
    var wr = {}; (r.writes || []).forEach(function (w) { wr[(/본관/.test(w.range) ? 'main' : 'annex') + w.range.split('!')[1].charAt(0)] = w.values; });
    // 줄 하나 = { t 당일, c 청소기준, u UH기준, d 동, no 호수, g 객실구분, k 청소, m 메모 }
    W.main = sortByVia_(wr.mainB || [], null, date, function (no) { return contact('main', no)[1]; }).map(function (v) { return { t: v[0], c: v[1], u: v[2], d: v[3], no: v[4], g: v[5], k: v[6], m: v[7] }; });
    W.annex = (wr.annexB || []).map(function (v, i) { var f = (wr.annexF || [])[i] || []; return { t: v[0], u: v[1], no: v[2], g: f[0], k: f[1], m: f[2] }; });
    if (W.main.length !== r.main || W.annex.length !== r.annex || !W.main.length || !W.annex.length) return fail('script', '줄 수가 다름');
    var data = [], vias = {}, kinds = {}, todays = {};
    ['main', 'annex'].forEach(function (b) {
      var T = MAKE_TAB[b], O = Y[b], has = {};
      var vals = W[b].map(function (x) {
        var no = String(x.no), old = O.room[no] || {}, fx = fixedOf_(old.memo), row = []; has[no] = 1;
        if (fx && stay(x.k)) { x.m = x.fx = fx; if (fixedSusp_(fx)) chk.s.push(no); }
        else if (fx) chk.o.push(no);   // 퇴실 방의 고정 메모는 옮기지 않고 호수만 알림(12/17~24 실제 표: 사람도 퇴실 방 9건 모두 지움)
        if (b === 'annex') { x.pw = old.pw === undefined ? '' : old.pw; if (x.pw === '') chk.p.push(no); }
        var ct = stay(x.k) ? contact(b, no) : ['', ''], via = ct[1];
        x.ct = ct[0]; x.via = via; if (stay(x.k) && !x.ct) chk.k.push(no);
        row = b === 'main' ? [x.t, x.c, x.u, x.d, x.no, x.g, x.k, x.m] : [x.t, x.u, x.no, x.pw, x.g, x.k, x.m];
        while (T.from + row.length < O.ct) row.push('');   // 완료 · 담당 · 확인(과 그 사이 칸)은 비움
        if (((r.noshow || {})[b] || []).indexOf(no) >= 0 && O.done < O.ct) { x.ns = 1; row[O.done - T.from] = '노쇼'; }   // 642: 완료 칸에 「노쇼」(직원이 손으로 적던 방식)
        return row.concat([ct[0], via, stay(x.k) && stay(old.kind) && old.sent ? '발송완료' : '']);
      });
      Object.keys(O.room).forEach(function (no) { if (has[no]) return; chk.g.push(no); if (fixedOf_(O.room[no].memo)) chk.l.push(no); });
      if (12 + vals.length > O.rows) throw { gfail: 'cols' };
      data.push({ range: "'" + T.title + "'!" + colL_(T.from + 1) + '13:' + colL_(O.ct + 3) + (12 + vals.length), values: vals }, { range: "'" + T.title + "'!" + T.date, values: [[r.serial]] });
      vias[b] = { col: O.ct + 1, vals: W[b].map(function (x) { return x.via; }) }; kinds[b] = W[b].map(function (x) { return x.k; }); todays[b] = W[b].map(function (x) { return x.t; });
    });
    var c = copyClear_(r.template, dir.id, trial ? MAKE_TEST_PREFIX + date + ' 버튼 연습' : cleanName_(date) + MAKE_ING, ['main', 'annex'].map(function (b) { return "'" + MAKE_TAB[b].title + "'!B13:" + colL_(Y[b].ct + 3) + Y[b].rows; }));
    if (!c.id) return fail(c.code === 403 || c.code === 404 ? 'gperm' : c.code === 429 ? 'gquota' : 'google', c.line);
    tmp = c.id;
    var put = UrlFetchApp.fetch('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(tmp) + '/values:batchUpdate', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ valueInputOption: 'RAW', data: data }), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true }).getResponseCode();
    if (put !== 200) return fail(put === 403 ? 'gperm' : put === 429 ? 'gquota' : 'google', '값 쓰기 ' + put);
    // 색 + 전날 표에 남은 거르기 · 숨긴 줄 풀기 + 메모 글자색 되돌리기(빨간 글씨가 다른 호수로 따라가지 않게)
    var more = []; ['main', 'annex'].forEach(function (b) {
      var O = Y[b], rg = { sheetId: O.sid, startRowIndex: 12, endRowIndex: O.rows };
      if (O.filter && /hiddenValues|"condition"|visible/.test(JSON.stringify(O.filter))) more.push({ clearBasicFilter: { sheetId: O.sid } }, { setBasicFilter: { filter: { range: O.filter.range } } });
      more.push({ updateDimensionProperties: { range: { sheetId: O.sid, dimension: 'ROWS', startIndex: 12, endIndex: O.rows }, properties: { hiddenByUser: false }, fields: 'hiddenByUser' } });
      more.push({ repeatCell: { range: Object.assign({ startColumnIndex: O.memo, endColumnIndex: O.memo + 1 }, rg), cell: { userEnteredFormat: { textFormat: {} } }, fields: 'userEnteredFormat.textFormat.foregroundColor,userEnteredFormat.textFormat.foregroundColorStyle,userEnteredFormat.textFormat.strikethrough' } });
    });
    var FM = makeFmt_(yc[0].id, Y), fit = [], fitN = 0;
    if (FM) ['main', 'annex'].forEach(function (b) {
      FM[b].cols.forEach(function (one, c) { var q = makeFmtReq_(Y[b].sid, c + 1, W[b].length, one); if (q) more.push(q); });
      FM[b].h.slice(0, W[b].length).forEach(function (h, i) { if (h !== FM[b].hm) { fitN++; fit.push({ autoResizeDimensions: { dimensions: { sheetId: Y[b].sid, dimension: 'ROWS', startIndex: 12 + i, endIndex: 13 + i } } }); } });
    });
    var pc = paintRows_(tmp, kinds, todays, vias, more);
    if (pc !== 200) return fail(pc === 429 ? 'gquota' : 'google', '색 칠하기 ' + pc);
    var ft = 0; try { ft = makeFit_(tmp, fit); } catch (e) { ft = -1; }
    // 다시 읽어 확인: 줄 수 · 호수 · 청소 종류 · 비번과 고정 메모 · 연락처가 같은 호수 · 완료 칸 빔
    var N = makeRead_(tmp), bad = !N ? 1 : 0;
    if (N) ['main', 'annex'].forEach(function (b) {
      if (N[b].n !== W[b].length || N[b].dup.length) bad++;
      W[b].forEach(function (x, i) { var g = N[b].room[String(x.no)]; if (!g || g.at !== 13 + i || g.kind !== x.k || g.done || g.ns !== !!x.ns || (b === 'annex' && String(g.pw) !== String(x.pw)) || (x.fx && g.memo.trim() !== x.fx.trim()) || flat(g.ct) !== flat(x.ct)) bad++; });
    });
    if (bad) return fail('verify', '다시 읽기 어긋남 ' + bad);
    var line = '본관 ' + r.main + ' · 신관 ' + r.annex + ' · 넘긴 전체재실 ' + r.carried + ' · 비번 없음 ' + chk.p.length + ' · 고정 메모 확인 ' + (chk.o.length + chk.l.length + chk.s.length) + ' · 전날 표에만 있는 방 ' + chk.g.length + ' · 연락처 빈 방 ' + chk.k.length + (stays ? '' : ' · 연락처 못 넣음') + (FM ? '' : ' · 서식 못 맞춤') + (again ? ' · 전날 표를 다시 못 읽음(마지막 연동 값으로)' : ' · 전날 표 다시 읽음');
    if (trial) return '연습: 시험 폴더에 만듦(' + line + ')' + makeCheck_(W, Y, N, stays, chk, date, keep) + makeFmtLine_(tmp, Y, W, FM, fitN, ft);
    // 이름 바꾸기 직전에 한 번 더: 그 사이 사람이 만든 같은 이름이 있으면 덮지 않고 버린다
    var again = driveList_('(' + cleanQ_(date) + ') and ' + NEW60 + SS, FF).files.filter(function (f) { return f.id !== tmp && cleanRank_(f.name, date) >= 0 && Date.parse(f.createdTime || 0) >= Date.now() - 60 * 864e5; });
    if (again.length) return fail('exists', '같은 이름이 생김');
    var nm = makeName_(tmp, cleanName_(date));
    if (nm !== 200) return fail('google', '이름 바꾸기 ' + nm);
    var done = { step: 'made', date: date, name: r.name, main: r.main, annex: r.annex, resv_at: r.resv_at, fid: tmp, chk: chk, at: Date.now() };
    tmp = '';   // 이제 실제 청소표 — 뒤에서 오류가 나도 버리지 않는다
    P.setProperty('MAKE_POST', JSON.stringify(done)); P.setProperty('MAKE_FAILS', 'null');
    post_(url, secret, done); P.setProperty('MAKE_POST', 'null'); P.setProperty('MAKE_OFF', date);
    return '만들기: 만듦(' + line + ')';
  } catch (e) {
    if (!tmp && P.getProperty('MAKE_POST') && P.getProperty('MAKE_POST') !== 'null') throw e;   // 만든 뒤 알림만 실패 — 다음 실행이 다시 알림
    return fail(e && e.gfail ? e.gfail : 'script', e && e.gfail ? '구글 ' + GERR : '오류');
  }
}
// 버튼과 같은 길을 시험 폴더에만 한 번(대표 · Ops 확인용). 실제 청소표 폴더 · OPS 기록에는 아무것도 남기지 않는다. 끝나면 compareContacts · compareFormats로 실제 표와 견줄 수 있음
function makeTry() {
  var secret = P.getProperty('SYNC_SECRET'); if (!secret) throw new Error('setup을 먼저 실행하세요');
  var date = new Date(Date.now() + 2 * 3600e3 + 864e5).toISOString().slice(0, 10), y = new Date(Date.parse(date + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);   // 서버 targetDate와 같음
  console.log(makeReal_(secret, date, y, true) + '\n— 여기까지 모두 Ops에 보내 주세요(건수 · 호수만 있음)');
}
// ---- 시험 DB에서 만들기 한 번(DB 규칙 0064 실경로 확인 — 2026-12-13 Ops 5기 요청) ----
//   대표가 편집기에서 1번 실행. 보낼 곳 = 시험 DB(staging) 고정 — 운영(prod)을 부르지 않는다. 시간 제한 없음. MAKE_DONE · 01:00 makeTick_에 영향 없음.
//   쓰는 곳 = 서버가 준 시험 폴더의 「자동 생성 시험 날짜」 새 복사본만. 실제 청소표 폴더 · 「MMDD 청소표」 · test.ver 이름에는 쓰지 않는다
//   (그날 · 전날 파일 목록을 보내지 않아 서버가 실제 폴더를 고를 수 없음 + 받은 이름 확인).
//   연락처 넣기(189) · 연락수단 정렬(192)은 하지 않는다(예약표 해석이 운영 서버에 묻기 때문). 확인할 것 = 서버 make 단계가 OPS 자료(0064 함수)를 읽는지 · made 기록.
//   서버가 만들 차례로 보려면 시험 DB의 clean_make에 그 날짜 요청 줄(wait 또는 retry)이 있어야 한다(Ops가 준비).
function makeNowStaging() {
  var secret = P.getProperty('SYNC_SECRET');
  if (!secret) throw new Error('setup을 먼저 실행하세요');
  var url = OPS_URLS.staging, date = new Date(Date.now() + 2 * 3600e3 + 864e5).toISOString().slice(0, 10);   // 서버 targetDate와 같음
  var r = post_(url, secret, { step: 'make', date: date, files: [], yfiles: [], chains: {} });
  if (!r || r.status !== 'go') { console.log('시험 DB 만들기(' + date + '): ' + (r && r.status) + (r && r.code ? '(' + r.code + ')' : '') + ' — Ops에 이 줄을 보내 주세요'); return; }
  var name = String(r.name || '').trim();
  if (!r.test || !r.folder || r.date !== date || name.indexOf(MAKE_TEST_PREFIX) !== 0 || /^\d{4} 청소표$/.test(name)) {
    post_(url, secret, { step: 'makefail', date: date, code: 'script' }); console.log('시험 DB 만들기: 서버가 시험 폴더 · 시험 이름을 주지 않아 만들지 않음'); return; }
  var c = copyClear_(r.template, r.folder, name.slice(0, 100));
  if (!c.id) { post_(url, secret, { step: 'makefail', date: date, code: c.code === 403 || c.code === 404 ? 'gperm' : 'google' }); console.log('시험 DB 만들기: ' + c.line); return; }
  var data = (r.writes || []).map(function (w) { return { range: w.range, values: w.values }; })
    .concat([{ range: "'청소표(본관)'!C2", values: [[r.serial]] }, { range: "'청소표(신관)'!B2", values: [[r.serial]] }]);
  var wr = UrlFetchApp.fetch('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(c.id) + '/values:batchUpdate', { method: 'post', contentType: 'application/json', payload: JSON.stringify({ valueInputOption: 'RAW', data: data }), headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (wr.getResponseCode() !== 200) { post_(url, secret, { step: 'makefail', date: date, code: 'google' }); console.log('시험 DB 만들기: 값 쓰기 ' + wr.getResponseCode()); return; }
  post_(url, secret, { step: 'made', date: date, name: name, main: r.main, annex: r.annex, resv_at: r.resv_at });
  console.log('시험 DB 만들기: 「' + name + '」 본관 ' + r.main + ' · 신관 ' + r.annex + ' · 넘긴 전체재실 ' + r.carried + ' · 준비완료 ' + r.ready + ' — Ops에 이 줄을 보내 주세요');
}
// ---- 서버 덜 부르기(2026-12-10, 하루 실행 한도 90분 — Ops 지시 A · 대표 결정 172) ----
//   A: 드라이브에서 본 파일(id · 수정 시각)이 지난번과 같고 마지막으로 서버에 알린 지 8분이 안 됐으면 OPS 서버를 부르지 않는다.
//      5분 실행이므로 실제로는 약 10분마다 1번 부른다 → 서버의 "마지막 성공"이 화면 멈춤 경고(청소표 75분 · 예약표 30분) 안에 머문다. 청소표는 175 뒤 정시마다 1번이라 그때마다 알림.
//      서버가 정하는 검색식(plan)은 서울 날짜마다 같으므로 하루 1번만 묻는다(실패하면 다음 실행에 다시 물음).
//   172: 서울 00:00~07:00에 오늘 이름의 청소표("MMDD 청소표")를 한 번 반영하면 07:00까지 아무것도 부르지 않는다(구글 · 서버 모두).
//      그 사이 시트를 고친 것은 07:00 첫 실행에 들어간다. 화면은 이 시간대에 멈춤 경고 대신 "새벽 1번 반영"을 보인다(js/app.js syncLine).
var BEAT_MS = 8 * 60e3;
var NIGHT_END = 7;
function kstHour_() { return new Date(Date.now() + 9 * 3600e3).getUTCHours(); }
function cleanName_(iso) { return iso.slice(5, 7) + iso.slice(8, 10) + ' 청소표'; }   // 서버 fileNameOf와 같은 규칙
function nightDone_() { return kstHour_() < NIGHT_END && P.getProperty('CLEAN_NIGHT') === kstDay_(); }
// 대표 결정 175(2026-12-10, 원문 "청소표는 사람이 직접 반영하는게 빠르거든 그래서 첫제작 이후엔 크게 상관없어 1시간에 한번으로 줄여보고 , 예약표를 좀 더. 많이 업데이트 하게"):
//   07:00~22:00에는 청소표를 정시마다 1번만 본다(그 시간 첫 실행). 실패하면 15분 뒤 다시. 22시 뒤 자정까지는 보지 않는다(대표 답 "22시").
//   새벽(00~07시)은 172 그대로 — 새 파일이 보일 때까지 5분마다, 1번 반영하면 07:00까지 쉼.
//   화면 멈춤 경고는 낮 75분(1시간 + 여유, js/app.js SYNC_STALE), 밤(22~07시)에는 연속 실패만 경고
var RETRY_MS = 15 * 60e3, DAY_END = 22, FAST_START = 9, FAST_END = 11;   // 09~11시 5분마다(2026-12-12 대표 원문 "09:00~11시 사이로 해주고")
// 지금 바로 청소표 반영(대표 · 부서장이 스크립트 화면에서 1번 실행) — 정시 · 새벽 · 변경 없음 기억을 지우고 sync를 돌린다. 시트 쓰기 없음
function syncNow() {
  ['CLEAN_SLOT', 'CLEAN_RETRY', 'CLEAN_QUIET', 'CLEAN_NIGHT'].forEach(function (k) { P.setProperty(k, k === 'CLEAN_QUIET' ? 'null' : ''); });
  sync();
  console.log('지금 반영: ' + (P.getProperty('LAST') || ''));
}
function hourSlot_() { return kstDay_() + 'T' + kstHour_(); }
function hourWait_() {
  if (kstHour_() < NIGHT_END) return '';
  if (kstHour_() >= DAY_END) return '밤: 22시 뒤 확인 안 함 — 새 청소표가 생기면 1번';
  if (kstHour_() >= FAST_START && kstHour_() < FAST_END) return '';   // 2026-12-12 대표 "09:00~11시 사이로": 오전 첫 배정 작성 동안은 5분마다(파일이 바뀌었을 때만 읽음 — A)
  if (P.getProperty('CLEAN_SLOT') === hourSlot_()) return '이번 시간 확인함 — 다음 정시에';
  if (+(P.getProperty('CLEAN_RETRY') || 0) > Date.now()) return '실패 뒤 15분 기다림';
  return '';
}
function planOf_(url, secret, key) {
  var c = JSON.parse(P.getProperty(key) || 'null');
  if (c && c.d === kstDay_() && c.url === url && c.plan) return c.plan;
  var plan = post_(url, secret, { step: 'plan' });
  P.setProperty(key, JSON.stringify({ d: kstDay_(), url: url, plan: plan }));
  return plan;
}
function filesKey_(files) { return (files || []).map(function (f) { return f.id + '@' + (f.modifiedTime || ''); }).sort().join(','); }
function quiet_(key, fp) { var c = JSON.parse(P.getProperty(key) || 'null'); return !!c && c.fp === fp && Date.now() - c.at < BEAT_MS; }
function quietSet_(key, fp) { P.setProperty(key, fp ? JSON.stringify({ fp: fp, at: Date.now() }) : 'null'); }
// ---- 실행 시간 나눠 쓰기(2026-12-24, 23시 정산이 80분에 걸려 빠진 뒤 다시 짬) ----
// 회사 계정은 일반 계정이라 트리거 실행 합계가 하루 90분이고, 넘으면 청소표 · 예약표까지 모두 멈춘다.
//   한도는 한국 자정이 아니라 "첫 요청 뒤 24시간"에 다시 채워진다고 한다 — 구글 한도 문서(developers.google.com/apps-script/guides/services/quotas)의 검색 요약으로만 확인했고 원문은 직접 못 봤음.
//   그래서 언제 채워지든 안전하게 "지난 24시간"으로 센다(시간 칸마다 쌓음). 종류마다 속성을 따로 둬 동시에 도는 실행이 서로의 기록을 지우지 않는다.
//   스크립트가 켜지는 시간(하루 약 600번)은 여기서 잴 수 없어 90분까지 쓰지 않는다. status()의 숫자와 구글 "실행" 화면을 보고 CAP_MIN 하나만 고친다.
var CAP_MIN = 84;          // 지난 24시간 합이 이만큼이면 정산은 건너뛰고 예약표는 가장 느린 간격으로
var FILL_MIN = 8;          // 처음 한 번 채우기(지난 달 정산 · 청소 정산)를 합쳐 24시간에 이만큼까지만 — 2~3일에 나눠 끝남
var PLAN_MIN = { clean: 7, settle: 6, cs: 2, papa: 1 };   // 먼저 떼어 두는 몫(하루). 실제로 더 썼으면 그만큼 뗀다. 남는 시간이 예약표 몫
var USE_KINDS = ['clean', 'resv', 'settle', 'cs', 'papa', 'fill'];
function useB_(k) { try { return JSON.parse(P.getProperty('USE24_' + k) || '{}') || {}; } catch (e) { return {}; } }
// 판을 바꾼 첫 실행: 옛 기록(USE_DAY, 오늘 것만)을 24시간으로 늘려 넣는다 — 어제 저녁에 쓴 것을 0으로 보고 더 쓰지 않게
function useSeed_() {
  if (P.getProperty('USE24_ON')) return; P.setProperty('USE24_ON', '1');
  var u = null; try { u = JSON.parse(P.getProperty('USE_DAY') || 'null'); } catch (e) {} if (!u) return;
  var h = Math.floor(Date.now() / 36e5), k = new Date(Date.now() + 9 * 36e5), hrs = Math.max(1, k.getUTCHours() + k.getUTCMinutes() / 60), today = u.d === kstDay_();
  ['clean', 'resv', 'settle', 'cs'].forEach(function (n) { var per = today ? (u[n] || 0) / hrs : n === 'resv' ? 80 * 6e4 / 24 : 0, b = {}; if (!per) return; for (var x = h - 24; x < h; x++) b[x] = Math.round(per); P.setProperty('USE24_' + n, JSON.stringify(b)); });
}
function useAdd_(k, ms) {
  useSeed_(); var b = useB_(k), h = Math.floor(Date.now() / 36e5), o = {}; b[h] = (b[h] || 0) + ms;
  Object.keys(b).forEach(function (x) { if (+x >= h - 24) o[x] = b[x]; }); P.setProperty('USE24_' + k, JSON.stringify(o));
}
// 지난 24시간에 쓴 분. k 없으면 모두 더함(가장 오래된 시간 칸은 남은 만큼만)
function use24_(k) {
  useSeed_(); var now = Date.now() / 36e5, h = Math.floor(now), t = 0;
  (k ? [k] : USE_KINDS).forEach(function (n) { var b = useB_(n); Object.keys(b).forEach(function (x) { t += +x > h - 24 ? b[x] : +x === h - 24 ? b[x] * (1 - (now - h)) : 0; }); });
  return t / 6e4;
}
function kstDay_() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }
function fillPending_() { var s = syState_(); return !!(s && s.q.length && s.tries < SY_TRY) || csQueue_().length > 0; }
// 채우기에 지금 더 쓸 수 있는 ms. 정기 연동 몫을 건드리지 않게 한도보다 3분 앞에서 멈춘다
function fillLeft_() { return Math.max(0, Math.min(FILL_MIN - use24_('fill'), CAP_MIN - 3 - use24_())) * 6e4; }
// 예약표 읽기 간격(분): 떼어 둘 몫을 뺀 나머지를 한 번 읽는 시간(실제로 잰 평균)으로 나눔. 덜 썼으면 더 자주. 5~25분(30분이면 화면이 멈춤으로 봄)
function resvGap_() {
  var o = 0; ['clean', 'settle', 'cs'].concat(papaTo_().length ? ['papa'] : []).forEach(function (k) { o += k === 'papa' ? PLAN_MIN[k] : Math.max(use24_(k), PLAN_MIN[k]); });   // PAPA가 더 써도 예약표 몫은 줄이지 않는다(넘치면 PAPA가 쉼)
  var fill = Math.max(use24_('fill'), fillPending_() ? FILL_MIN : 0), left = Math.max(1, CAP_MIN - 1 - o - fill), one = +(P.getProperty('RESV_ONE') || 45000) / 6e4;
  var g = 1440 * one / left; if (use24_('resv') < left * 0.85) g *= 0.67;
  return Math.max(5, Math.min(25, g));
}
// 아직 읽을 때가 아니면 true — 구글도 서버도 부르지 않고 바로 끝낸다(5분마다 물어보기만 하던 시간을 아낌)
function resvWait_() {
  var last = +(P.getProperty('RESV_READ_AT') || 0); if (!last) return false;
  var due = +(P.getProperty('RESV_DUE') || 0); var u = use24_(); if (u >= CAP_MIN - 1) due = Math.max(due, last + (u >= CAP_MIN ? 25 : 20) * 6e4);
  return Date.now() < due - 45e3;   // 트리거가 몇 초 일찍 와도 한 칸(5분)을 더 기다리지 않게
}
// 머리(날짜 줄 · 머리 칸 위치) 찾기 — 두 탭 머리 6줄을 호출 1번에. 값은 숫자 위치 · 칸 이름만 기억한다
function resvHead_(fileId, base, tabs, names) {
  var all = (JSON.parse(P.getProperty('RESV_HEAD') || 'null') || {}).f || {}, c = all[fileId];   // 파일마다 기억(해 넘김 때 두 파일)
  if (c && tabs.every(function (p) { var h = c.tabs[p.title]; return h && h.rows === p.gridProperties.rowCount && h.cols === p.gridProperties.columnCount; })) return c;
  var nm = function (p) { return "'" + p.title.replace(/'/g, "''") + "'"; };
  var j = gfetch_(base + '/values:batchGet?' + tabs.map(function (p) { return 'ranges=' + encodeURIComponent(nm(p) + '!A1:' + colL_(p.gridProperties.columnCount) + '6'); }).join('&') + '&valueRenderOption=UNFORMATTED_VALUE', '예약표 머리');
  c = { tabs: {} };
  tabs.forEach(function (p, i) {
    var rows = ((j.valueRanges || [])[i] || {}).values || [], dr = -1, best = 0;
    rows.forEach(function (row, r) { var n = 0; for (var x = 0; x < row.length; x += 7) if (typeof row[x] === 'number' && row[x] > 4e4 && row[x] < 6e4) n++; if (n > best) { best = n; dr = r; } });   // readSheet와 같은 찾기
    if (dr < 0) throw { gfail: 'head' };
    var dates = [];
    (rows[dr] || []).forEach(function (v, x) { if (typeof v === 'number' && v > 4e4 && v < 6e4) dates.push([x, v]); });
    var c0 = dates[0][0], s0 = dates[0][1];
    if (!dates.every(function (d, k) { return d[0] === c0 + k && d[1] === s0 + k; })) throw { gfail: 'head' };   // 날짜 칸이 하루 1칸씩 이어져 있어야 함
    var hc = {};
    for (var r = Math.max(0, dr - 2); r <= dr + 1; r++) (rows[r] || []).slice(0, 20).forEach(function (v, x) { var t = String(v === null || v === undefined ? '' : v).trim(); if (names.indexOf(t) >= 0) hc[t] = [r, x]; });
    if (!hc['호수']) throw { gfail: 'head' };
    c.tabs[p.title] = { rows: p.gridProperties.rowCount, cols: p.gridProperties.columnCount, dr: dr, c0: c0, s0: s0, n: dates.length, hc: hc };
  });
  var keep = {}; Object.keys(all).filter(function (k) { return k !== fileId; }).slice(-1).forEach(function (k) { keep[k] = all[k]; }); keep[fileId] = c;
  P.setProperty('RESV_HEAD', JSON.stringify({ f: keep }));
  return c;
}
// from('YYYY-MM-DD', 새해 파일만): 그날 앞의 날짜 칸은 읽지 않음
// 새 예약표 후보 살펴보기(637 C): 서버가 고른 파일 하나를 읽어 「방마다 묵는 기간」만 보낸다 — 손님 이름 · 번호 · 금액 · 메모는 보내지 않음. 판정 · 바꾸기는 서버
function resvPeek_(p, plan, secret) {
  var g = google_(function () { return resvRead_(p.f.id, plan); }), o = { step: 'peek', id: p.f.id, modified: p.f.modifiedTime || '' };
  if (g.fail) o.fail = g.fail;
  else { var S = resvParse_(g.api, plan.today, 0, false).stays; o.rooms = {}; ['main', 'annex'].forEach(function (b) { if (!S[b]) return; var R = o.rooms[b] = {}; Object.keys(S[b].rooms).forEach(function (no) { var C = S[b].rooms[no].cells; R[no] = Object.keys(C).map(function (k) { return [C[k].s, C[k].e]; }); }); }); }
  try { var r = post_(p.url, secret, o); return '후보 살펴봄: ' + (r.say || r.status || '') + (g.fail ? '(' + g.fail + ')' : ''); } catch (e) { return '후보 살펴보기 오류'; }
}
function resvRead_(fileId, plan, from) { var s = resvAsk_(fileId, plan, from); return s.next(fetchList_(s.reqs)); }
function resvAsk_(fileId, plan, from) {
  var base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(fileId);
  var meta = gfetch_(base + '?fields=' + encodeURIComponent('sheets.properties(title,hidden,gridProperties)'), '탭 보기');
  var tabs = (meta.sheets || []).map(function (s) { return s.properties; }).filter(function (p) { return tabKey_(p.title) && !p.hidden; });
  if (!tabs.length) throw { gfail: 'head' };
  tabs = yrTabs_(tabs, from && from.slice(0, 4));
  var H = resvHead_(fileId, base, tabs, plan.head), ts = Math.round((Date.parse(plan.today + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
  // 637: 읽을 날짜와 겹치지 않는 탭(지난해 탭)은 빼고, 그래도 같은 동이 둘이면 멈춤
  var live = tabs.filter(function (p) { var h = H.tabs[p.title]; return h.s0 <= ts + plan.win[1] && h.s0 + h.n - 1 >= ts + plan.win[0]; }); if (live.length) tabs = live;
  if (tabTwice_(tabs)) { GERR = '같은 동의 탭이 둘 이상'; throw { gfail: 'tabs' }; }
  var ranges = [], want = [], bcols = [];
  var split = !!(plan.vmask && plan.bmask);   // 새 서버: 값 · 메모와 월 경계 테두리를 따로(32.7MB → 측정 크기 수준). 옛 서버: 한 번에(mask)
  tabs.forEach(function (p) {
    var h = H.tabs[p.title], nm = "'" + p.title.replace(/'/g, "''") + "'", tc = h.c0 + (ts - h.s0);
    Object.keys(h.hc).forEach(function (k) { var x = h.hc[k][1] + 1; ranges.push(nm + '!' + colL_(x) + '1:' + colL_(x) + h.rows); want.push([p.title, h.hc[k][0], h.hc[k][1], k]); });   // 머리 칸은 이름으로 찾은 칸만(비밀번호 칸 없음)
    var cf = from ? Math.max(h.c0, h.c0 + serOf_(from) - h.s0) : h.c0, c1 = Math.max(cf, Math.min(tc + plan.win[0], h.c0 + h.n - 1)), c2 = Math.min(h.c0 + h.n - 1, Math.max(tc + plan.win[1], h.c0));
    if (c1 > c2) { GERR = '예약표 날짜 칸이 짧음'; throw { gfail: 'head' }; }
    ranges.push(nm + '!' + colL_(c1 + 1) + '1:' + colL_(c2 + 1) + h.rows); want.push([p.title, h.dr, c1, h.s0 + (c1 - h.c0)]);
    if (split) for (var c = c1; c <= c2; c++) {   // 월 경계 열(1일 · 말일)만 테두리를 받는다 — 이어진 열(말일 + 다음 1일)은 한 범위로
      var dd = new Date(Date.UTC(1899, 11, 30) + (h.s0 + (c - h.c0)) * 864e5).getUTCDate(), nx = new Date(Date.UTC(1899, 11, 30) + (h.s0 + (c - h.c0) + 1) * 864e5).getUTCDate();
      if (dd !== 1 && nx !== 1) continue;
      var last = bcols[bcols.length - 1];
      if (last && last[0] === nm && last[2] === c - 1) last[2] = c; else bcols.push([nm, c, c, h.rows]);
    }
  });
  var auth = { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true }, q = function (rs, mask) { return base + '?' + rs.map(function (r) { return 'ranges=' + encodeURIComponent(r); }).join('&') + '&fields=' + encodeURIComponent(mask); };
  var reqs = [Object.assign({ url: q(ranges, split ? plan.vmask : plan.mask) }, auth)];
  if (split && bcols.length) reqs.push(Object.assign({ url: q(bcols.map(function (b) { return b[0] + '!' + colL_(b[1] + 1) + '1:' + colL_(b[2] + 1) + b[3]; }), plan.bmask) }, auth));
  var t = Date.now();
  return { reqs: reqs, next: function (rs) {   // 요청이 둘이면 같이 보냄(기다리는 시간 = 둘 중 긴 것)
  rs.forEach(function (res) { var code = res.getResponseCode(); if (code !== 200) { GERR = '예약표 읽기 ' + code; throw { gfail: code === 403 || code === 404 || code === 401 ? 'gperm' : 'google' }; } });
  var txt = rs[0].getContentText(), api = JSON.parse(txt), kb = txt.length;
  if (rs[1]) { var btxt = rs[1].getContentText(); kb += btxt.length;   // 테두리 응답을 같은 탭의 data에 붙인다(값 없는 칸 = 테두리만 읽힘, resvWb_ 그대로)
    (JSON.parse(btxt).sheets || []).forEach(function (bs) { var t2 = (bs.properties || {}).title; (api.sheets || []).forEach(function (s2) { if (s2.properties && s2.properties.title === t2) s2.data = (s2.data || []).concat(bs.data || []); }); }); }
  // 기억한 위치가 맞는지: 머리 칸 이름 · 첫 날짜 칸의 날짜. 다르면 기억을 지우고 이번은 멈춤(다음 실행이 다시 찾음)
  var at = function (title, r, c) { var sh = (api.sheets || []).filter(function (s) { return s.properties && s.properties.title === title; })[0] || {}, v = null;
    (sh.data || []).forEach(function (d) { var row = ((d.rowData || [])[r - (d.startRow || 0)] || {}).values || [], x = row[c - (d.startColumn || 0)]; if (x && x.effectiveValue && c >= (d.startColumn || 0)) v = x.effectiveValue.numberValue !== undefined ? x.effectiveValue.numberValue : x.effectiveValue.stringValue; });
    return v; };
  var okHead = want.every(function (w) { var v = at(w[0], w[1], w[2]); return typeof w[3] === 'number' ? v === w[3] : String(v === null ? '' : v).trim() === w[3]; });
  if (!okHead) { var hm = (JSON.parse(P.getProperty('RESV_HEAD') || 'null') || {}).f || {}; delete hm[fileId]; P.setProperty('RESV_HEAD', Object.keys(hm).length ? JSON.stringify({ f: hm }) : 'null'); GERR = '예약표 머리 위치 바뀜'; throw { gfail: 'head' }; }
  return { api: api, ms: Date.now() - t, kb: Math.round(kb / 1024) };
  } };
}
// ---- 두 파일 동시에 읽기(2026-12-24, 앞 해 · 새해 예약표를 함께 읽는 기간만) ----
// 차례로 읽으면 기다리는 시간이 더해져 예약표 간격이 길어진다 → 같은 단계의 요청을 한꺼번에 보내 긴 쪽 하나만 기다린다. 파일이 하나면 여기를 지나지 않는다.
//   하나라도 200이 아니거나 읽은 결과가 실패 · 오류면 null → 부른 곳이 예전처럼 차례로 처음부터 읽는다(실패 처리 · 옛 자료 유지는 그쪽 그대로).
//   끄기: PAIR_ON = false.
var PAIR_ON = true;
function fetchList_(reqs) { return reqs.length > 1 ? UrlFetchApp.fetchAll(reqs) : [UrlFetchApp.fetch(reqs[0].url, { headers: reqs[0].headers, muteHttpExceptions: true })]; }
function pair_(askA, askB) {
  if (!PAIR_ON) return null;
  var err0 = GERR;
  try {
    var a = askA(), b = askB();
    while (!a.fail && !b.fail && (a.reqs || b.reqs)) {
      var ra = a.reqs || [], rb = b.reqs || [], rs = UrlFetchApp.fetchAll(ra.concat(rb));
      if (rs.some(function (r) { return r.getResponseCode() !== 200; })) return null;
      if (ra.length) a = a.next(rs.slice(0, ra.length)); if (rb.length) b = b.next(rs.slice(ra.length));
    }
    return a.fail || b.fail ? null : [a, b];
  } catch (e) { GERR = err0; console.log('두 파일 동시에 읽기 안 됨 — 차례로 읽음'); return null; }
}

// ---- 구글 읽기(스크립트 계정의 읽기 권한 토큰) ----
// 구글 오류는 종류만 OPS로 보낸다. 어디서(단계) · 응답 번호 · 구글이 붙인 이유 낱말(예: accessNotConfigured)은 이 스크립트의 실행 기록 · status에만 남긴다(시트 값 없음)
var GERR = '';
// 구글 응답 상태 번호(값 없음) — 서버 실패 기록(sync_runs msg)에 붙여 500 · 503 · 429를 구분한다. 없으면 null
function httpOf_() { var m = String(GERR || '').match(/(?:^|\s)([1-5]\d\d)(?:\s|$)/); return m ? +m[1] : null; }
var RESV_FAIL_FAST = 2;   // 읽기 실패 뒤 바로 다시 읽는 횟수(연속)
function gfetch_(url, stage) {
  var res = UrlFetchApp.fetch(url, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  var c = res.getResponseCode();
  if (c === 200) return JSON.parse(res.getContentText());
  var why = '';
  try { var e = JSON.parse(res.getContentText()).error || {}; why = ((e.errors || [])[0] || {}).reason || e.status || ''; } catch (x) {}
  GERR = (stage || '?') + ' ' + c + (why ? ' ' + String(why).replace(/[^A-Za-z_]/g, '').slice(0, 40) : '');
  console.error('구글 오류: ' + GERR);
  if (c === 403 || c === 404 || c === 401) throw { gfail: 'gperm' };
  if (c === 429) throw { gfail: 'gquota' };
  throw { gfail: 'google' };
}
// 청소표 한 곳에 보내기: file → (바뀌었으면) 서버가 정한 칸만 읽어 data. 구글 오류는 { gfail }
function cleanSend_(url, secret, shared, cache) {
  var r = post_(url, secret, { step: 'file', files: shared.files, chains: shared.chains });
  if (r.status !== 'need') return r;
  var ranges = r.ranges.head.concat(r.ranges.data), key = r.fileId + '|' + ranges.join('|');
  if (!cache[key]) cache[key] = google_(function () { return batchGet_(r.fileId, ranges); });
  if (cache[key].fail) return { gfail: cache[key].fail };
  return post_(url, secret, { step: 'data', files: shared.files, chains: shared.chains, values: cache[key].values });
}
function google_(fn) {
  try { return fn(); } catch (e) { if (e && e.gfail) return { fail: e.gfail }; throw e; }
}
function driveList_(q, fields) {
  var url = 'https://www.googleapis.com/drive/v3/files?' + qs_({ q: q, fields: fields, pageSize: '10', corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true' });
  var files = gfetch_(url, '파일 찾기').files || [], chains = {};
  files.forEach(function (f) { chains[f.id] = chainOf_((f.parents || [])[0]); });
  return { files: files, chains: chains };
}
// 상위 폴더 사슬(ID만, 3단계). 폴더는 잘 안 바뀌므로 6시간 기억
function chainOf_(id) {
  var out = [], cache = CacheService.getScriptCache();
  for (var i = 0; id && i < 3; i++) {
    out.push(id);
    var p = cache.get('p:' + id);
    if (p === null) {
      var f = gfetch_('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(id) + '?fields=parents&supportsAllDrives=true', '폴더 확인');
      p = (f.parents || [])[0] || '-';
      cache.put('p:' + id, p, 21600);
    }
    id = p === '-' ? '' : p;
  }
  if (id) out.push(id);
  return out;
}
function batchGet_(fileId, ranges) {
  var parts = ranges.map(function (r) { return 'ranges=' + encodeURIComponent(r); });
  parts.push('valueRenderOption=UNFORMATTED_VALUE', 'dateTimeRenderOption=SERIAL_NUMBER', 'majorDimension=ROWS');
  var j = gfetch_('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(fileId) + '/values:batchGet?' + parts.join('&'), '시트 읽기');
  return { values: (j.valueRanges || []).map(function (v) { return { values: v.values || [] }; }) };
}

// ---- OPS로 보내기 ----
function post_(url, secret, body) { return postRaw_(url, secret, JSON.stringify(body)); }
function postRaw_(url, secret, payload) {
  var res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', headers: { 'x-sync-secret': secret }, payload: payload, muteHttpExceptions: true });
  var c = res.getResponseCode();
  if (c !== 200) throw new Error('OPS 응답 ' + c + (c === 401 ? ' — Supabase SYNC_CALL_SECRET 값이 스크립트 비밀과 같은지 확인' : ''));
  return JSON.parse(res.getContentText());
}

// ---- 보조 ----
function qs_(o) { return Object.keys(o).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&'); }
function makeSecret_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); }
function setTargets_(list) { P.setProperty('OPS_TARGETS', list.join(',')); console.log('보낼 곳: ' + list.join(', ')); }

// ---- 진단: 예약표 메모 모양(2026-12-14 Ops 6기 — 객실 판 성함 안 뜸 (다)) — 읽기만 · 구글 쓰기 0 · 값은 모두 가림 ----
//   그 날(D, 기본 오늘) 묵는 손님 칸의 메모를 guestOf로 읽어 이름을 못 찾은 메모만 "모양"으로 묶어 센다.
//   남기는 것: 여러 메모에 되풀이되는 머리글 낱말(5개 이상 메모 · 3개 이상 방, 숫자 · @ 없는 것)과 줄 모양.
//   값은 글자 종류로만 바꾼다(한글 → 가, 영문 → a, 숫자 → #, 길이는 뒤 숫자로 — 예: 가3 = 한글 3자, #4 = 숫자 4자). 이름 · 번호 · 연락처 원문은 로그에 남지 않는다.
var MEMO_KEEP = { memos: 5, rooms: 3 };
function memoMask_(v) {
  var out = '', prev = '', n = 0;
  var cls = function (ch) { if (/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(ch)) return '가'; if (/[A-Za-z]/.test(ch)) return 'a'; if (/\d/.test(ch)) return '#'; if (/\s/.test(ch)) return ' '; if (/[-:：\/()+.,#@_]/.test(ch)) return ch; return '?'; };
  var flush = function () { if (!prev) return; out += prev === ' ' ? ' ' : (/^[가a#?]$/.test(prev) && n > 1 ? prev + n : prev); };
  String(v).split('').forEach(function (ch) { var c = cls(ch); if (c === prev && (c === ' ' || /^[가a#?]$/.test(c))) { n++; return; } flush(); prev = c; n = 1; });
  flush();
  return out.trim();
}
function memoKey_(t) { return String(t).replace(/\s+/g, ' ').trim().toLowerCase(); }
// 메모 한 줄 → 칸(탭) 조각 → [머리글 후보, 값]. 머리글 후보는 "낱말:" 앞이나 조각 전체
function memoParts_(cm) {
  var parts = [];
  String(cm || '').split(/\r?\n/).forEach(function (l) { l = l.trim(); if (!l) { parts.push(null); return; }
    l.split('\t').map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (t, j, all) {
      var m = t.match(/^([^:：]{1,24}?)\s*[:：]\s*(.*)$/);
      parts.push({ lb: m ? m[1] : t, val: m ? m[2] : null, colon: !!m, tab: all.length > 1 && j > 0 }); });
    parts.push(null); });
  return parts;
}
// 메모 하나 → 모양 한 줄(줄은 " / ", 탭 칸은 " ⇥ "). keep = memoKeep_이 고른 머리글만 「낱말」로 남기고 나머지는 가림
function memoShape_(cm, keep) {
  var lines = [], cur = '';
  memoParts_(cm).forEach(function (p) {
    if (!p) { if (cur) lines.push(cur); cur = ''; return; }
    var k = memoKey_(p.lb), ok = keep[k] && !/\d|@/.test(k);
    var s = (ok ? '「' + k + '」' : memoMask_(p.lb)) + (p.colon ? ': ' + memoMask_(p.val) : '');
    cur = cur ? cur + ' ⇥ ' + s : s; });
  if (cur) lines.push(cur);
  return lines.slice(0, 8).join(' / ') + (lines.length > 8 ? ' / …+' + (lines.length - 8) : '');
}
function memoKeep_(memos) {
  var cnt = {};
  memos.forEach(function (m) { var seen = {};
    memoParts_(m.cm).forEach(function (p) { if (!p) return; var k = memoKey_(p.lb); if (!k || k.length > 24 || /\d|@/.test(k) || seen[k]) return; seen[k] = 1;
      var c = cnt[k] = cnt[k] || { n: 0, rooms: {} }; c.n++; c.rooms[m.room] = 1; }); });
  var keep = {};
  Object.keys(cnt).forEach(function (k) { if (cnt[k].n >= MEMO_KEEP.memos && Object.keys(cnt[k].rooms).length >= MEMO_KEEP.rooms) keep[k] = cnt[k].n; });
  return keep;
}
// 대표가 누르는 함수: diagMemos() = 오늘, diagMemos('2026-12-14') = 그 날
function diagMemos(D) {
  D = /^\d{4}-\d{2}-\d{2}$/.test(String(D || '')) ? String(D) : kstDay_();
  var secret = P.getProperty('SYNC_SECRET');
  if (!secret) throw new Error('setup을 먼저 실행하세요');
  var stays = resvStays_(D, secret);
  if (!stays) { console.log('메모 진단: 예약표 파일을 찾지 못함'); return; }
  var all = [], no = [];
  [['본관', 'main'], ['신관', 'annex']].forEach(function (p) { var S = stays[p[1]]; if (!S) return;
    Object.keys(S.rooms).forEach(function (r) { var R = S.rooms[r];
      Object.keys(R.cells).forEach(function (k) { var c = R.cells[k]; if (c.txt || !c._cm) return;
        var ci = CT_.stayStart(R, c), co = CT_.addDays(CT_.stayEnd(R, c), 1);
        if (!(ci <= D && D < co)) return;
        var g = CT_.guestOf(c._cm), m = { cm: c._cm, room: p[0] + r, ch: String(c.ch || '없음').slice(0, 12), res: !!g.resNo, ph: CT_.contactOf(c._cm).phones.length > 0 };
        all.push(m); if (!g.name) no.push(m); }); }); });
  var keep = memoKeep_(all), grp = {};
  no.forEach(function (m) { var s = memoShape_(m.cm, keep), x = grp[s] = grp[s] || { n: 0, ch: {}, res: 0, ph: 0 };
    x.n++; x.ch[m.ch] = (x.ch[m.ch] || 0) + 1; if (m.res) x.res++; if (m.ph) x.ph++; });
  console.log('메모 진단 ' + D + ': 묵는 칸 ' + all.length + ' · 이름 찾음 ' + (all.length - no.length) + ' · 못 찾음 ' + no.length);
  console.log('되풀이 머리글 낱말(메모 수): ' + Object.keys(keep).sort(function (a, b) { return keep[b] - keep[a]; }).slice(0, 40).map(function (k) { return k + ' ' + keep[k]; }).join(' · '));
  Object.keys(grp).sort(function (a, b) { return grp[b].n - grp[a].n; }).slice(0, 20).forEach(function (s, i) { var x = grp[s];
    console.log('못 찾음 모양 ' + (i + 1) + ') ' + x.n + '건 · 플랫폼 ' + Object.keys(x.ch).map(function (c) { return c + ' ' + x.ch[c]; }).join(', ') + ' · 예약번호 찾음 ' + x.res + ' · 번호 찾음 ' + x.ph + ' — ' + s); });
}
// ---- 이름 진단(2026-12-29 대표 결정 591 = 가) — 대표가 1번 실행. 이름을 못 읽은 방의 번호와 메모 줄 모양만(글자는 모두 가림: 한글 → 가 · 영문 → A/a · 숫자 → 9). OPS로 보내지 않음 · 구글 쓰기 0 ----
//   D(없으면 오늘)부터 7일 안에 묵거나 나가는 숙박(= OPS로 손님 정보를 보내는 범위). diagMemos와 달리 머리글 낱말도 남기지 않는다
function nameMask_(v) {
  return Array.from(String(v)).map(function (ch) { if (/\s/.test(ch)) return ' '; if (/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(ch)) return '가'; if (/\d/.test(ch)) return '9'; if (/\p{Script=Latin}/u.test(ch)) return /\p{Lu}/u.test(ch) ? 'A' : 'a';
    if (/\p{Script=Han}/u.test(ch)) return '漢'; if (/[\u3040-\u30ff]/.test(ch)) return 'カ'; if (/\p{L}/u.test(ch)) return 'ж'; if (/\p{M}/u.test(ch)) return ''; return /[-:：\/()+.,#@_]/.test(ch) ? ch : '?'; }).join('');
}
// 줄 하나를 가려서 보임. 우리 호텔 이름 줄 · 이름표 줄은 무엇인지만 알리고(값은 그대로 가림) — 호텔 이름이 손님으로 읽히던 방(2026-12-29)을 찾기 위해
function nameMark_(t) { return (CT_.houseName(t) ? '[호텔 이름]' : CT_.nameLabel(t.replace(/\s*[:：\t].*$/, '')) ? '[이름표]' : '') + nameMask_(t.slice(0, 60)); }
function diagNames(D) {
  D = /^\d{4}-\d{2}-\d{2}$/.test(String(D || '')) ? String(D) : kstDay_();
  var secret = P.getProperty('SYNC_SECRET');
  if (!secret) throw new Error('setup을 먼저 실행하세요');
  var stays = resvStays_(D, secret);
  if (!stays) { console.log('이름 진단: 예약표 파일을 찾지 못함'); return; }
  var end = CT_.addDays(D, 7), by = {}, n = 0, miss = [], empty = [], house = [];
  [['본관', 'main'], ['신관', 'annex']].forEach(function (p) { var S = stays[p[1]]; if (!S) return;
    Object.keys(S.rooms).forEach(function (r) { var R = S.rooms[r];
      Object.keys(R.cells).forEach(function (k) { var c = R.cells[k]; if (c.txt) return;
        var ci = CT_.stayStart(R, c), co = CT_.addDays(CT_.stayEnd(R, c), 1);
        if (co < D || ci > end) return;
        var x = by[p[0] + r + '|' + ci] = by[p[0] + r + '|' + ci] || { room: p[0] + r, day: ci.slice(5) + '~' + co.slice(5), ch: '', cm: [], ok: 0 };
        if (c.ch) x.ch = String(c.ch).slice(0, 12); if (c._cm) { x.cm.push(c._cm); if (CT_.guestOf(c._cm).name) x.ok = 1; } }); }); });
  Object.keys(by).forEach(function (k) { var x = by[k]; n++; if (x.cm.some(function (t) { return t.split(/\r?\n/).some(CT_.houseName); })) house.push(x.room + (x.ok ? ' 읽음' : ' 못 읽음')); if (x.ok) return; (x.cm.length ? miss : empty).push(x); });
  console.log('이름 진단 ' + D + ' ~ ' + end + ': 숙박 ' + n + ' · 이름 찾음 ' + (n - miss.length - empty.length) + ' · 못 찾음 ' + miss.length + ' · 메모 빈칸 ' + empty.length + (empty.length ? ' (' + empty.slice(0, 30).map(function (x) { return x.room; }).join(', ') + ')' : ''));
  if (house.length) console.log('메모에 우리 호텔 이름이 있는 방 ' + house.length + ' (손님 이름을 읽었는지): ' + house.slice(0, 40).join(', '));
  miss.slice(0, 40).forEach(function (x) {
    var L = x.cm[0].split(/\r?\n/).map(function (t) { return t.trim(); }).filter(Boolean);
    console.log(x.room + ' · ' + x.day + ' · ' + (x.ch || '플랫폼 모름') + ' — ' + L.slice(0, 14).map(function (t) { return nameMark_(t); }).join(' / ') + (L.length > 14 ? ' / +' + (L.length - 14) : '')); });
}
// ---- 연락처 진단(2027-01-02 대표 결정 638) — 대표가 1번 실행. 오늘부터 7일 안에 묵는 숙박의 건수만. 메신저 낱말은 있는데 못 읽은 줄은 글자를 모두 가린 모양만(한글 → 가 · 영문 → A/a · 숫자 → 9). OPS로 보내지 않음 · 구글 쓰기 0 ----
function diagContact(D) {
  D = /^\d{4}-\d{2}-\d{2}$/.test(String(D || '')) ? String(D) : kstDay_();
  var secret = P.getProperty('SYNC_SECRET');
  if (!secret) throw new Error('setup을 먼저 실행하세요');
  var stays = resvStays_(D, secret);
  if (!stays) { console.log('연락처 진단: 예약표 파일을 찾지 못함'); return; }
  var end = CT_.addDays(D, 7), n = 0, ph = 0, old = 0, now = 0, fill = 0, none = 0, kind = {}, miss = {};
  ['main', 'annex'].forEach(function (b) { var S = stays[b]; if (!S) return;
    Object.keys(S.rooms).forEach(function (r) { var R = S.rooms[r];
      Object.keys(R.cells).forEach(function (k) { var c = R.cells[k]; if (c.txt || !c._cm) return;
        var ci = CT_.stayStart(R, c), co = CT_.addDays(CT_.stayEnd(R, c), 1);
        if (co < D || ci > end) return;
        var K = CT_.contactOf(c._cm), m = CT_.msgOf(c._cm, r), o = K.idList.some(function (x) { return /^[A-Za-z][A-Za-z0-9_.-]{2,29}$/.test(x.v) && !/[0-9]{8}/.test(x.v); });
        n++; if (K.phones.length) ph++; if (o) old++;
        if (m) { now++; kind[m.kind] = (kind[m.kind] || 0) + 1; if (!o && !K.phones.length) fill++; return; }
        if (K.phones.length) return; none++;
        String(c._cm).split(/\r?\n/).forEach(function (l) { if (!/왓츠|와츠|위챗|라인|카톡|카카오|whats\s*app|wechat|(^|[^a-z])line([^a-z]|$)|kakao/i.test(l)) return; var s = nameMask_(l.trim().slice(0, 30)); miss[s] = (miss[s] || 0) + 1; }); }); }); });
  console.log('연락처 진단 ' + D + ' ~ ' + end + ': 메모 있는 숙박 칸 ' + n + ' · 전화번호 있음 ' + ph + ' · 메신저 아이디 예전 규칙 ' + old + ' → 지금 ' + now + ' (' + Object.keys(kind).map(function (k) { return k + ' ' + kind[k]; }).join(' · ') + ')');
  console.log('번호가 없어 비어 있다가 새로 채워지는 칸 ' + fill + ' · 번호도 아이디도 없는 칸 ' + none);
  Object.keys(miss).sort(function (a, b) { return miss[b] - miss[a]; }).slice(0, 20).forEach(function (s) { console.log('메신저 낱말은 있는데 못 읽은 줄 ' + miss[s] + '건 — ' + s); });
}
// ---- 예약번호 진단(2026-12-22 대표 결정 432 = 가) — 대표가 1번 실행 → 실행 기록에 건수만(값 · 메모 글 · 객실은 기록하지 않음). OPS로 아무것도 보내지 않는다 ----
//   D(없으면 오늘)부터 7일 안에 묵는 칸 중 플랫폼별: 칸 수 · 예약번호 찾음(고치기 전 규칙) · 찾음(432 규칙) · 아직 못 찾음 · 못 찾은 칸 메모의 숫자 덩어리 길이(카드 꼴 뺌)
var PLAT_RE_ = /아고다|agoda|부킹|booking|익스|expedia|트립|trip\.?com|ctrip|야놀자|yanolja|에어비앤비|airbnb|스테이션|여기어때|디다|웹베즈|트래블로카|네이버/i;
function diagResNo(D) {
  D = /^\d{4}-\d{2}-\d{2}$/.test(String(D || '')) ? String(D) : kstDay_();
  var secret = P.getProperty('SYNC_SECRET');
  if (!secret) throw new Error('setup을 먼저 실행하세요');
  var stays = resvStays_(D, secret);
  if (!stays) { console.log('예약번호 진단: 예약표 파일을 찾지 못함'); return; }
  var end = CT_.addDays(D, 7), by = {}, tot = { n: 0, a: 0, b: 0 };
  [['본관', 'main'], ['신관', 'annex']].forEach(function (p) { var S = stays[p[1]]; if (!S) return;
    Object.keys(S.rooms).forEach(function (r) { var R = S.rooms[r];
      Object.keys(R.cells).forEach(function (k) { var c = R.cells[k]; if (c.txt || !c._cm) return;
        var ci = CT_.stayStart(R, c), co = CT_.addDays(CT_.stayEnd(R, c), 1);
        if (!(ci < end && D < co)) return;
        CT_.otaOn(0); var a = !!CT_.guestOf(c._cm).resNo; CT_.otaOn(1); var b = !!CT_.guestOf(c._cm).resNo;
        var ch = String(c.ch || '없음').slice(0, 12), x = by[ch] = by[ch] || { n: 0, a: 0, b: 0, len: {}, hd: 0, lb: 0, pw: 0, only: 0, mix: 0 };
        x.n++; tot.n++; if (a) { x.a++; tot.a++; } if (b) { x.b++; tot.b++; }
        if (!b) {   // 못 찾은 칸 — 메모 모양만 센다(값 · 글 없음): 머리줄 · 이름표 낱말 · 플랫폼 낱말 수 · 숫자 덩어리 길이(날짜 · 전화 · 카드 뺌) · 숫자만 줄인지
          var L = String(c._cm).split(/\r?\n/).map(function (t) { return t.trim(); });
          if (L.some(function (t) { return / - /.test(t) && t.length <= 30 && PLAT_RE_.test(t); })) x.hd++;
          if (/(예약|주문|확인)\s*(번호|no)|booking|reservation|confirmation|order|itinerary/i.test(c._cm)) x.lb++;
          if ((String(c._cm).match(new RegExp(PLAT_RE_.source, 'gi')) || []).filter(function (v, i, A) { return A.indexOf(v) === i; }).length) x.pw++;
          L.forEach(function (t) { (t.match(/\d[\d -]{3,24}\d/g) || []).forEach(function (m) { var d = m.replace(/\D/g, '');
            if (d.length < 5 || CT_.cardLike(d) || /^0/.test(d) || /^(19|20)\d\d[01]\d[0-3]\d/.test(d)) return;
            x.len[d.length] = (x.len[d.length] || 0) + 1; if (t.replace(/[#\s-]/g, '') === d) x.only++; else x.mix++; }); });
        }
      }); }); });
  CT_.otaOn(1);
  console.log('예약번호 진단 ' + D + ' ~ ' + end + ': 묵는 칸 ' + tot.n + ' · 예약번호 찾음 ' + tot.a + ' → ' + tot.b + '(432로 새로 ' + (tot.b - tot.a) + ')');
  Object.keys(by).sort(function (a, b) { return by[b].n - by[a].n; }).forEach(function (ch) { var x = by[ch];
    var miss = x.n - x.b;
    console.log(ch + ': 칸 ' + x.n + ' · 찾음 ' + x.a + ' → ' + x.b + ' · 못 찾음 ' + miss + (miss ? ' [머리줄 ' + x.hd + ' · 이름표 낱말 ' + x.lb + ' · 플랫폼 낱말 ' + x.pw + ' · 숫자만 줄 ' + x.only + ' · 글 섞인 줄 ' + x.mix + ']' : '') + (Object.keys(x.len).length ? ' · 못 찾은 칸 숫자 길이(날짜 · 전화 · 카드 뺌) ' + Object.keys(x.len).map(function (l) { return l + '자리 ' + x.len[l]; }).join(', ') : '')); });
}
// ---- 예약표 연동 준비: 크기 · 시간 재기(2026-12-09, 예약표 설계 10-4) ----
// 대표가 1번 실행 → 실행 기록에 숫자만 나옴(탭 · 줄 · 칸 수, 메모 수, 합친 칸 수, 받은 크기, 걸린 시간). 칸 값 · 메모 글은 기록하지 않는다.
// OPS로 아무것도 보내지 않는다. 5분 실행(sync)과 따로 돈다.
function measureResv() {
  var t0 = Date.now(), out = [];
  var q = "name contains '예약표' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false";
  var files = gfetch_('https://www.googleapis.com/drive/v3/files?' + qs_({ q: q, fields: 'files(id,name,modifiedTime)', pageSize: '20', corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', orderBy: 'modifiedTime desc' }), '예약표 찾기').files || [];
  var f = files.filter(function (x) { return /^\d+\.\s*\d{4}\s.*예약표$/.test(x.name) && !/사본|복사본/.test(x.name); })[0];
  if (!f) { console.log('예약표를 찾지 못함(후보 ' + files.length + '개)'); return; }
  out.push('파일 찾기 ' + (Date.now() - t0) + 'ms');
  var base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(f.id);
  var meta = gfetch_(base + '?fields=' + encodeURIComponent('sheets.properties(title,hidden,gridProperties)'), '탭 보기');
  var tabs = (meta.sheets || []).map(function (s) { return s.properties; }).filter(function (p) { return /^\d{4}\((본관|신관)\)$/.test(p.title) && !p.hidden; });
  out.push('연도 탭 ' + tabs.map(function (p) { return p.title + ' ' + p.gridProperties.rowCount + '줄×' + p.gridProperties.columnCount + '칸'; }).join(' · '));
  var T = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd'), serial = Math.round((Date.parse(T + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
  tabs.forEach(function (p) {
    var name = "'" + p.title.replace(/'/g, "''") + "'", cols = p.gridProperties.columnCount, rows = p.gridProperties.rowCount;
    // ① 머리 줄(1~5행)에서 오늘 날짜 칸 찾기 — 숫자 위치만
    var a = Date.now(), head = gfetch_(base + '/values:batchGet?' + qs_({ ranges: name + '!A1:' + colL_(cols) + '6', valueRenderOption: 'UNFORMATTED_VALUE' }), '머리 줄');
    var hv = ((head.valueRanges || [])[0] || {}).values || [], tc = -1, dateCols = 0, dr = -1;
    hv.forEach(function (row, r) { var n = row.filter(function (v) { return typeof v === 'number' && v > 4e4 && v < 6e4; }).length; if (n > dateCols) { dateCols = n; dr = r; } });
    if (dr >= 0) hv[dr].forEach(function (v, c) { if (v === serial) tc = c; });
    out.push(p.title + ': 머리 줄 ' + (Date.now() - a) + 'ms · 날짜 줄 ' + (dr + 1) + '행 · 날짜 칸 ' + dateCols + '개 · 오늘 칸 ' + (tc >= 0 ? colL_(tc + 1) : '못 찾음'));
    // ② 전체 · 이번 달 범위(오늘 −45 ~ +60일 칸)를 값 + 메모 + 합친 칸으로 받기 — 크기 · 시간만
    var spans = [['전체', 'A1:' + colL_(cols) + rows]];
    if (tc >= 0) { var per = dateCols ? Math.max(1, Math.round((cols - 11) / dateCols)) : 1, c1 = Math.max(12, tc + 1 - 45 * per), c2 = Math.min(cols, tc + 1 + 60 * per); spans.push(['−45~+60일', 'A1:' + colL_(11) + rows], ['−45~+60일 날짜 칸', colL_(c1) + '1:' + colL_(c2) + rows]); }
    spans.forEach(function (sp) {
      var b = Date.now(), res = UrlFetchApp.fetch(base + '?' + qs_({ ranges: name + '!' + sp[1], fields: 'sheets(merges,data(rowData(values(effectiveValue,note))))' }), { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
      var ms = Date.now() - b, code = res.getResponseCode(), txt = code === 200 ? res.getContentText() : '';
      var n = 0, notes = 0, merges = 0;
      if (txt) { var j = JSON.parse(txt), sh = (j.sheets || [])[0] || {}; merges = (sh.merges || []).length; ((sh.data || [])[0] || {}).rowData && sh.data[0].rowData.forEach(function (r) { (r.values || []).forEach(function (v) { if (v.effectiveValue) n++; if (v.note) notes++; }); }); }
      out.push('  ' + sp[0] + ' ' + sp[1] + ': 응답 ' + code + ' · ' + Math.round(txt.length / 1024) + 'KB · ' + ms + 'ms · 값 있는 칸 ' + n + ' · 메모 ' + notes + ' · 합친 칸 ' + merges);
    });
  });
  out.push('전체 ' + (Date.now() - t0) + 'ms');
  console.log(out.join('\n'));
}
// (옛 측정 measureSettle은 2026-12-18 뺌 — 모든 탭을 한 번에 받아 응답 한도에서 잘렸고, settleDry가 같은 측정(항목별 KB 포함)을 대신함)
// measureResv에서 작은 범위도 13~18초 → "호출마다 고정 시간"인지 확인. 값 · 메모 글은 기록하지 않고 OPS로 보내지 않는다.
function measureResv2() {
  var t0 = Date.now(), out = [], tok = { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  var q = "name contains '예약표' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false";
  var a = Date.now(), files = gfetch_('https://www.googleapis.com/drive/v3/files?' + qs_({ q: q, fields: 'files(id,name,modifiedTime)', pageSize: '20', corpora: 'allDrives', includeItemsFromAllDrives: 'true', supportsAllDrives: 'true', orderBy: 'modifiedTime desc' }), '예약표 찾기').files || [];
  var f = files.filter(function (x) { return /^\d+\.\s*\d{4}\s.*예약표$/.test(x.name) && !/사본|복사본/.test(x.name); })[0];
  if (!f) { console.log('예약표를 찾지 못함(후보 ' + files.length + '개)'); return; }
  out.push('① 파일 찾기 · 수정 시각 ' + (Date.now() - a) + 'ms');
  var base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(f.id);
  a = Date.now(); var meta = gfetch_(base + '?fields=' + encodeURIComponent('sheets.properties(title,hidden,gridProperties)'), '탭 보기');
  var tabs = (meta.sheets || []).map(function (s) { return s.properties; }).filter(function (p) { return /^\d{4}\((본관|신관)\)$/.test(p.title) && !p.hidden; });
  out.push('② 탭 목록만 ' + (Date.now() - a) + 'ms · 탭 ' + (meta.sheets || []).length + '개 · 연도 탭 ' + tabs.length + '개');
  if (!tabs.length) { console.log(out.join('\n')); return; }
  var nm = function (p) { return "'" + p.title.replace(/'/g, "''") + "'"; };
  var T = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd'), serial = Math.round((Date.parse(T + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5);
  var vget = function (ranges) { return base + '/values:batchGet?' + ranges.map(function (r) { return 'ranges=' + encodeURIComponent(r); }).join('&') + '&valueRenderOption=UNFORMATTED_VALUE'; };
  // ③ · ④ 두 탭 머리 줄(1~6행)을 호출 1번에 — 연달아 2번(두 번째가 빠르면 구글 쪽 캐시가 있음)
  var heads = tabs.map(function (p) { return nm(p) + '!A1:' + colL_(p.gridProperties.columnCount) + '6'; }), hv = null;
  for (var k = 0; k < 2; k++) {
    a = Date.now(); var r = UrlFetchApp.fetch(vget(heads), tok), ms = Date.now() - a;
    out.push((k ? '④ 바로 다시 ' : '③ 두 탭 머리 줄 묶어 1번 ') + ms + 'ms · 응답 ' + r.getResponseCode());
    if (r.getResponseCode() === 200 && !hv) hv = (JSON.parse(r.getContentText()).valueRanges || []).map(function (x) { return x.values || []; });
  }
  a = Date.now(); var r1 = UrlFetchApp.fetch(vget([nm(tabs[0]) + '!A1:A1']), tok);
  out.push('⑤ 칸 1개만 ' + (Date.now() - a) + 'ms · 응답 ' + r1.getResponseCode());
  if (!hv) { console.log(out.join('\n')); return; }
  // 탭마다 오늘 칸 찾기(숫자 위치만)
  var win = function (lo, hi) {
    var rs = [];
    tabs.forEach(function (p, i) {
      var rows = hv[i] || [], dr = -1, best = 0, tc = -1, cols = p.gridProperties.columnCount;
      rows.forEach(function (row, x) { var n = row.filter(function (v) { return typeof v === 'number' && v > 4e4 && v < 6e4; }).length; if (n > best) { best = n; dr = x; } });
      if (dr >= 0) rows[dr].forEach(function (v, c) { if (v === serial) tc = c; });
      if (tc < 0) return;
      var per = best ? Math.max(1, Math.round((cols - 11) / best)) : 1;
      rs.push(nm(p) + '!A1:K' + p.gridProperties.rowCount, nm(p) + '!' + colL_(Math.max(12, tc + 1 + lo * per)) + '1:' + colL_(Math.min(cols, tc + 1 + hi * per)) + p.gridProperties.rowCount);
    });
    return rs;
  };
  var fields = 'sheets(merges,data(rowData(values(effectiveValue,note))))';
  [['⑥ 두 탭 −45~+60일 묶어 1번', win(-45, 60)], ['⑦ 두 탭 −1~+14일 묶어 1번', win(-1, 14)], ['⑧ 두 탭 −1~+14일 다시', win(-1, 14)]].forEach(function (sp) {
    if (!sp[1].length) { out.push(sp[0] + ': 오늘 칸 못 찾음'); return; }
    var b = Date.now(), res = UrlFetchApp.fetch(base + '?' + sp[1].map(function (x) { return 'ranges=' + encodeURIComponent(x); }).join('&') + '&fields=' + encodeURIComponent(fields), tok);
    var ms = Date.now() - b, code = res.getResponseCode(), txt = code === 200 ? res.getContentText() : '', n = 0, notes = 0, merges = 0;
    if (txt) (JSON.parse(txt).sheets || []).forEach(function (sh) { merges += (sh.merges || []).length; (sh.data || []).forEach(function (d) { (d.rowData || []).forEach(function (rw) { (rw.values || []).forEach(function (v) { if (v.effectiveValue) n++; if (v.note) notes++; }); }); }); });
    out.push(sp[0] + ' (범위 ' + sp[1].length + '개): 응답 ' + code + ' · ' + Math.round(txt.length / 1024) + 'KB · ' + ms + 'ms · 값 있는 칸 ' + n + ' · 메모 ' + notes + ' · 합친 칸 ' + merges);
  });
  out.push('전체 ' + (Date.now() - t0) + 'ms');
  console.log(out.join('\n'));
}
function colL_(n) { var s = ''; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }

// ---- 예약표 해석(대표 결정 91 = 나: 메모는 여기서 해석, 원문은 OPS로 보내지 않음) ----
// 구글 응답(spreadsheets.get, 값 · 메모 · 합친 칸 · 테두리 · 숨긴 행)을 파일 올리기 때와 같은 모양(SheetJS 칸)으로 바꿔
// 아래 사본(CT_ = js/seocho-ct.js 글자 그대로)으로 읽는다. 결과의 칸 메모 원문(_cm)은 JSON에 들어가지 않는 속성이다.
var XLSX = { utils: {
  encode_col: function (c) { return colL_(c + 1); },
  encode_cell: function (a) { return colL_(a.c + 1) + (a.r + 1); },
  decode_range: function (ref) { var m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(ref); return { s: { c: colN_(m[1]) - 1, r: +m[2] - 1 }, e: { c: colN_(m[3]) - 1, r: +m[4] - 1 } }; }
} };
function colN_(l) { var n = 0; for (var i = 0; i < l.length; i++) n = n * 26 + (l.charCodeAt(i) - 64); return n; }
function redSide_(b) {   // 파일 올리기 readMonthBorders의 isRed와 같은 기준: 선이 있고 색이 빨강(FF0000)
  if (!b || !b.style || b.style === 'NONE') return false;
  var c = (b.colorStyle && b.colorStyle.rgbColor) || b.color || {};
  return Math.round((c.red || 0) * 255) === 255 && Math.round((c.green || 0) * 255) === 0 && Math.round((c.blue || 0) * 255) === 0;
}
function resvWb_(api) {
  var wb = { SheetNames: [], Sheets: {} }, hid = {}, brd = {};
  (api.sheets || []).forEach(function (sh) {
    var t = tabKey_((sh.properties || {}).title);   // 해석 · 서버는 '2026(본관)' 꼴로만 본다
    if (!t) return;
    var ws = {}, mr = 0, mc = 0, rows = [], bm = {};
    (sh.data || []).forEach(function (d) {
      var r0 = d.startRow || 0, c0 = d.startColumn || 0;
      (d.rowMetadata || []).forEach(function (m, i) { if (m.hiddenByUser && rows.indexOf(r0 + i + 1) < 0) rows.push(r0 + i + 1); });   // 범위를 여러 덩어리로 받으면 같은 줄이 겹쳐 옴
      (d.rowData || []).forEach(function (rw, i) {
        (rw.values || []).forEach(function (v, j) {
          var r = r0 + i, c = c0 + j, ev = v.effectiveValue, x = null, f = v.userEnteredFormat && v.userEnteredFormat.borders;
          if (ev) { if (typeof ev.numberValue === 'number') x = { t: 'n', v: ev.numberValue }; else if (ev.stringValue !== undefined) x = { t: 's', v: ev.stringValue }; else if (ev.boolValue !== undefined) x = { t: 'b', v: ev.boolValue }; }
          if (v.note) { x = x || { t: 'z' }; x.c = [{ t: v.note }]; }
          if (f) { var tp = redSide_(f.top), bo = redSide_(f.bottom); if (tp || bo) bm[r + '|' + c] = tp && bo ? 'R' : 'r'; }
          if (!x) return;
          ws[colL_(c + 1) + (r + 1)] = x; if (r > mr) mr = r; if (c > mc) mc = c;
        });
      });
    });
    ws['!ref'] = 'A1:' + colL_(mc + 1) + (mr + 1);
    ws['!merges'] = (sh.merges || []).map(function (m) { return { s: { r: m.startRowIndex, c: m.startColumnIndex }, e: { r: m.endRowIndex - 1, c: m.endColumnIndex - 1 } }; });
    var bf = sh.basicFilter || {};
    wb.SheetNames.push(t); wb.Sheets[t] = ws;
    hid[t] = { rows: rows.sort(function (a, b) { return a - b; }), filter: !!((bf.filterSpecs || []).length || Object.keys(bf.criteria || {}).length) };
    brd[t] = bm;
  });
  return { wb: wb, hid: hid, brd: brd };
}
// T = 오늘(서울), gDays = 예약자 정보를 붙일 앞날 수(지금 묵는 손님 + gDays일 안에 올 손님 — 파일 올리기 guestRows와 같은 범위)
// withBorders = 응답에 테두리(userEnteredFormat.borders)를 받았는지. 돌려주는 것: { stays, hid, borders } — 메모 원문 없음
var RESV_LABEL_MAX = 120;   // 서버 resv-sync-core.js clean의 label 한도와 같게(바꿀 때 두 곳 같이)
function resvParse_(api, T, gDays, withBorders) {
  var x = resvWb_(api), stays = CT_.readStays(x.wb), to = CT_.addDays(T, gDays), cutAll = 0, lmax = 0, odd = resvOdd_(x.wb);
  [['본관', 'main'], ['신관', 'annex']].forEach(function (p) {
    var S = stays[p[1]]; if (!S) return;
    // 객실명(label)은 서버가 RESV_LABEL_MAX자까지만 받는다(그 이상이면 "칸 값 모양 label 길이"로 전체 거절, 2026-12-09 시험 DB).
    // 2026-12-18 40 → 120: 40자에서 잘려 "… [Main Buildi"로 저장되던 것(인보이스 · 청소표 · 객실 창). 값은 남기지 않고 자른 줄 수 · 가장 긴 길이만 로그에.
    var cut = 0;
    Object.keys(S.rooms).forEach(function (no) { var R = S.rooms[no]; if (!R.label) return; var n = String(R.label).length; if (n > lmax) lmax = n; if (n > RESV_LABEL_MAX) { R.label = String(R.label).slice(0, RESV_LABEL_MAX); cut++; } });
    if (cut) console.log('예약표 ' + p[0] + ' 객실명 ' + RESV_LABEL_MAX + '자 넘어 자른 줄: ' + cut); cutAll += cut;
    if (withBorders) {   // readMonthBorders와 같은 규칙: 그 동의 첫 연도 탭 기준, 1일에 시작한 칸의 앞(bf) · 말일에 끝난 칸의 뒤(bl)
      var tab = x.wb.SheetNames.filter(function (n) { return n.slice(-4) === '(' + p[0] + ')'; })[0], bm = x.brd[tab] || {}, any = false;
      Object.keys(S.rooms).forEach(function (no) { var R = S.rooms[no]; Object.keys(R.cells).forEach(function (k) { var c = R.cells[k]; if (!c.rc) return;
        if (/-01$/.test(c.s)) { c.bf = bm[c.rc[0] + '|' + c.rc[1]] || ''; any = true; }
        if (CT_.addDays(c.e, 1).slice(8) === '01') { c.bl = bm[c.rc[0] + '|' + c.rc[2]] || ''; any = true; }
      }); });
      if (any) S.borders = true;
    }
    // 예약자 정보(0028): 기간이 [T, T+gDays]에 걸친 예약 칸에만 붙인다. 서버가 프론트 확정(실제 퇴실)을 반영해 다시 묶는다 —
    // 확정은 숙박을 짧게만 끊으므로 여기 범위(확정 없이 이은 기간)가 서버가 쓸 칸을 모두 덮는다.
    Object.keys(S.rooms).forEach(function (no) { var R = S.rooms[no]; Object.keys(R.cells).forEach(function (k) { var c = R.cells[k];
      if (c.txt || !c._cm) return;
      var ci = CT_.stayStart(R, c), co = CT_.addDays(CT_.stayEnd(R, c), 1);
      if (co < T || ci > to) return;
      var g = CT_.guestOf(c._cm), k = CT_.contactOf(c._cm), ph = [];
      // 연락처(2026-12-12 Ops 5기 · 결정 26 · 90): 국내 휴대폰 + "+국가번호" 해외 번호까지 서버로(아이디 · 이메일은 보내지 않음). 서버 검사와 같은 꼴만, 카드번호 꼴은 버림
      k.phones.forEach(function (p) { var d = String(p).replace(/[^\d+]/g, ''); if ((/^01[016789]\d{7,8}$/.test(d) || (/^\+[1-9]\d{7,14}$/.test(d) && !CT_.cardLike(d.slice(1)))) && ph.indexOf(d) < 0) ph.push(d); });
      g.phones = ph.slice(0, 2);
      // 메신저 아이디(DB 규칙 0062 · 결정 211 · 210 · 638 「위챗 477」): 메모에서 고른 아이디 · 종류 하나만(없으면 null = 서버가 비움). 메모 원문은 보내지 않음(결정 91)
      var mi = CT_.msgOf(c._cm, no);
      g.msg = mi && msgOk_(mi.id, mi.kind) ? { id: mi.id, kind: mi.kind } : null;
      if (g.name || g.resNo || g.phones.length || g.msg) c.g = g;
    }); });
  });
  return { stays: stays, hid: x.hid, cut: cutAll, lmax: lmax, odd: odd };
}
// 호수 칸에 방 번호처럼 보이는 글(「본 501」 · 「501/502」)이 있는데 호수로 읽지 못한 줄 수(637) — 그 방은 조용히 빠지므로 서버에 수만 알림
function resvOdd_(wb) {
  var n = 0; wb.SheetNames.forEach(function (t) {
    var ws = wb.Sheets[t], g = function (r, c) { var x = ws[colL_(c + 1) + (r + 1)]; return x && x.v !== undefined ? String(x.v).trim() : ''; }, R = +/(\d+)$/.exec(ws['!ref'])[1], hr = -1, hc = -1;
    for (var r = 0; r < 14 && hc < 0; r++) for (var c = 0; c < 20; c++) if (g(r, c) === '호수') { hr = r; hc = c; break; }
    if (hc >= 0) for (r = hr + 1; r < R; r++) { var v = g(r, hc); if (v.length <= 12 && /(^|\D)\d{3,4}(\D|$)/.test(v) && !/^\d{3,4}\s*호?$/.test(v)) n++; }
  }); return n;
}
// 메신저 아이디 규칙(0062 · 638) — 모양은 CT_.msgShape 한 곳(서버 resv-sync-core msgOk · DB private.guest_msg_ok와 같은 판정), 종류는 라인 · 왓츠앱 · 위챗 · 카톡
var MSG_KINDS_ = ['라인', '왓츠앱', '위챗', '카톡'];
function msgOk_(id, kind) { return CT_.msgShape(id) && MSG_KINDS_.indexOf(kind) >= 0; }
// 서버 검사(resv-sync-core.js clean)의 길이 · 모양 제한을 넘는 칸을 칸 이름별로 센다 — 값은 남기지 않음.
// 서버는 첫 칸에서 멈추므로, 이 수를 RESV_LAST에 남겨 한 번 실행으로 원인 칸을 모두 본다(2026-12-09).
function resvOver_(stays) {
  var n = {}, add = function (f) { n[f] = (n[f] || 0) + 1; }, L = function (v, m) { return v !== undefined && v !== null && String(v).length > m; };
  ['main', 'annex'].forEach(function (b) { var S = stays[b]; if (!S) return;
    Object.keys(S.rooms).forEach(function (no) { var R = S.rooms[no];
      if (!/^\d{3,4}$/.test(no)) add('호수');
      if (L(R.dong, 10)) add('dong'); if (L(R.label, RESV_LABEL_MAX)) add('label');
      Object.keys(R.cells || {}).forEach(function (d) { var c = R.cells[d];
        if (L(c.ch, 20)) add('ch'); if (L(c.txt, 20)) add('txt'); if (c.ids && c.ids.length > 24) add('ids');
        if (c.g) { if (L(c.g.name, 60)) add('g.name'); if (c.g.resNo && !/^[A-Za-z0-9-]{5,40}$/.test(c.g.resNo)) add('g.resNo');
          (c.g.phones || []).forEach(function (v) { if (!/^(01[016789]\d{7,8}|\+[1-9]\d{7,14})$/.test(v)) add('g.phones'); }); }
      });
    });
  });
  return Object.keys(n).map(function (k) { return k + ' ' + n[k]; }).join(' · ');
}

// ==== 예약표 해석 사본 시작 — 자동 생성(tools/deploy/gsheet-push-build.js), 손으로 고치지 않는다. 원본 js/seocho-ct.js
var CT_ = (function () {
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
//   결과는 서버 함수(guest_put_many)로만 보낸다. 객실 상태 · 기간 · 로그 · 이 기기 저장에는 넣지 않는다(지문 idKeys는 그대로)
//   Luhn 검사에 맞거나 4자리로 시작해 3묶음 이상이면 지운 뒤 읽는다. 휴대폰(3-4-4, 11자리)은 그대로
const CARD_RUN = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;
const luhnOk = d => { let t = 0; for (let i = d.length - 1, k = 0; i >= 0; i--, k++) { let n = +d[i]; if (k % 2) { n *= 2; if (n > 9) n -= 9; } t += n; } return t % 10 === 0; };
// 카드로 보는 것(플랫폼 모양에 안 맞을 때): 4자리로 시작한 3묶음 이상(카드 적는 꼴) · 또는 Luhn에 맞고 첫 자리가 카드사 번호대(3 · 4 · 5 · 6 · 9, 2221~2720)
const cardLike = v => { const d = String(v).replace(/\D/g, ""), g = String(v).trim().split(/[ -]+/); return d.length >= 13 && d.length <= 19 && ((g.length >= 3 && g[0].length === 4) || (luhnOk(d) && (/^[34569]/.test(d) || (+d.slice(0, 4) >= 2221 && +d.slice(0, 4) <= 2720)))); };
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
const kr = out.phones.filter(x => /^01[016789]\d{7,8}$/.test(x.replace(/\D/g, ""))), other = out.phones.filter(x => kr.indexOf(x) < 0);
const items = kr.slice(0, 2);
out.idList.forEach(x => { if (items.length < 2 && items.indexOf(x.v) < 0) items.push(x.v); });
other.forEach(x => { if (items.length < 2) items.push(x); });
if (items.length) { out.cell = items.join(" / "); out.kind = out.phones.length ? "phone" : "id"; out.cellVia = out.via && out.via !== "이메일" ? out.via : (out.idList[0] || {}).via || (kr.length ? "문자" : other.length ? "왓츠앱" : ""); }
else if (out.emailList.length) { out.cell = out.emailList[0]; out.kind = "mail"; out.cellVia = "이메일"; }
return out;
}
// 메신저 아이디(대표 결정 638, 원문 "위챗 477 카톡 jiny 이런식으로 들어가게") — OPS로 보낼 값 하나를 고른다. contactOf(전화 · 청소표 칸)는 건드리지 않는다.
//   msgShape = 값의 모양. 서버 resv-sync-core · 스크립트 msgOk_가 이 함수를 부르고, DB private.guest_msg_ok(0125)는 같은 식을 SQL로 적은 것(sql/msgid-shape-table.js가 비교).
//   ① 영문으로 시작 2~30자(2026-12 규칙의 값은 모두 그대로 받음 — 저장된 줄의 표 검사가 멈추지 않게) ② 숫자만 2~7자리 ③ 숫자로 시작하는 영문 아이디 ④ 한글 · 한자 · 가나 등 이름(세 낱말까지, 안내 글은 뺌). 숫자 8자리 이상(전화 · 카드)은 안 됨
const MS_L = "A-Za-z\\u00C0-\\u024F\\u0400-\\u04FF\\u0E00-\\u0E7F\\u1E00-\\u1EFF", MS_K = "\\u3005\\u3040-\\u30FF\\u3400-\\u9FFF", MS_W = "[" + MS_L + MS_K + "]";
const MS_KO = new RegExp("^[" + MS_L + MS_K + "\\uAC00-\\uD7A3]+( [" + MS_L + MS_K + "\\uAC00-\\uD7A3]+){0,2}$"), MS_NM = new RegExp("^" + MS_W + "[" + MS_L + MS_K + "0-9_.-]*( " + MS_W + "[" + MS_L + MS_K + "0-9_.-]*){0,2}$"), MS_K1 = new RegExp("^[" + MS_K + "]$");
const MS_NG = /(안내|완료|발송|전송|확인|요청|예정|없음|없어|없는|문의|연락|답장|답변|회신|보냄|보내|대기|추가|친구|가능|불가|필요|미기재|모름|추후|고객|손님|투숙|예약|취소|환불|결제|입금|입실|퇴실|체크|객실|호실|수건|침대|청소|조식|주차|번호|아이디|이름|성함|메시지|메세지|문자|전화|상담|안됨|안 됨|거절|차단|등록|오류|변경|연장|사용|으로|에서|에게|통해|내일|오늘|금일|도착|출발|시간)/;
function msgShape(v) {
if (typeof v !== "string" || v.length > 30 || /[0-9]{8}/.test(v)) return false;
if (/^[A-Za-z][A-Za-z0-9_.-]+$/.test(v) || /^[0-9]{2,7}$/.test(v) || /^[0-9]{1,7}[A-Za-z_][A-Za-z0-9_.-]{2,22}$/.test(v)) return true;
if (/[\uAC00-\uD7A3]/.test(v)) return v.length >= 2 && v.length <= 10 && MS_KO.test(v) && !MS_NG.test(v);
return (v.length >= 2 || MS_K1.test(v)) && MS_NM.test(v) && v.replace(/[^0-9]/g, "").length < 8;
}
//   msgOf(메모, 호수) = { id, kind } | null. 보는 자리 = [청소표 만들기](na/ 해석)와 같게: 줄 맨 앞의 메신저 낱말 — 플랫폼 머리줄 위는 어느 꼴이든, 아래는 한글 낱말이거나 콜론이 있을 때. 없으면 contactOf가 찾던 "낱말 ID: 아이디"(줄 중간)
//   낱말에 붙은 숫자 하나는 직원 번호(라인2-). 한글 이름 · 띄어 쓴 이름은 구분 기호(: -)나 직원 번호가 있을 때만. 자신 없으면 비운다(다른 글이 손님 연락처로 보이는 것이 더 나쁨)
const MO_HD = /^\s*[\\>*\d]*\s*(?:\*?연장\*?\s*)?(아고다|고다|트립닷컴|씨트립|트립|익스피디아|익스|부킹닷컴|부킹|야놀자|여기어때|스테이션|디다트래블|디다트레블|다트래블|웹베즈|현장결제|에어비앤비|비엔비|네이버|트래블로카|올마이투어|직접결제|B2B)\s*[-–]/m;
const MO_LN = /^\s*[*<]?\s*(?:(왓츠앱|와츠앱|왓츠업|위챗|라인|카톡|카카오톡|카카오)|(whats\s*app|wechat|line|kakao\s*talk|kakao)(?![A-Za-z]))(\d(?!\d)|\s+\d(?=\s|[:：\-]))?\s*([:：\-])?\s*(.+)$/i;
const MO_EN = /^(ok|okay|yes|no|none|null|na|nil|id|done|sent|send|sending|check|checked|confirm|confirmed|contact|contacted|message|messaged|messages|msg|call|called|talk|pay|page|channel|bank|friend|friends|unknown|please|pls|plz|guest|guests|customer|room|rooms|user|only|and|or|with|via|by|of|to|the|app|web|chat|group|add|added|later|pending|waiting|wait|reply|replied|read|unread|vip|late|early|arrive|arrives|arrival|checkin|checkout|request|requested)$/i;
const MO_END = /^(안내|발송|전송|완료|확인|연락|보냄|답장|회신|sent|done)/i, MO_CNT = /^\d+(nights?|days?|rooms?|guests?|people|persons?|adults?|hours?|pax|mins?|hrs?)$/i;
function msgOf(cm, no) {
if (!cm) return null;
const t = String(cm).normalize("NFC").replace(/[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g, ""), h = t.match(MO_HD), res = String(guestOf(cm).resNo || "").toUpperCase();
const kind = w => /whats|왓츠|와츠/i.test(w) ? "왓츠앱" : /line|라인/i.test(w) ? "라인" : /wechat|위챗/i.test(w) ? "위챗" : "카톡";
const good = (v, sep) => {
if (!msgShape(v) || v.split(" ").some(x => MO_EN.test(x)) || MO_CNT.test(v) || (res && v.toUpperCase() === res)) return false;
if (/^\d+$/.test(v)) return !(no && +v === +no) && !(v.length === 4 && (/^([01]\d|2[0-3])[0-5]\d$/.test(v) || /^(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(v))) && !/^2\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(v);   // 이 방 호수 · 시각 · 날짜로 읽히면 비움
return sep || !/[\uAC00-\uD7A3 ]/.test(v);
};
const pick = (v, sep) => {
v = v.trim(); const i = v.replace(/^(?:id|아이디)(?:\s*[:：]\s*|\s+)/i, ""); if (i !== v) { v = i; sep = true; }
if (/[가-힣]\s*님$/.test(v)) v = v.replace(/\s*님$/, "");
if (good(v, sep)) return v;
const m = /^([^\s,(（\[\/|·]+)\s*(.*)$/.exec(v);   // "jiny 안내 완료" · "477 (발송)" → 앞의 아이디만
return m && m[2] && /^[A-Za-z0-9_.-]{2,}$/.test(m[1]) && !/^\d{1,2}$/.test(m[1]) && (/^[,(（\[\/|·]/.test(m[2]) || MO_END.test(m[2])) && good(m[1], sep) ? m[1] : "";
};
const top = (h ? t.slice(0, h.index) : "").split(/\r?\n/), L = top.map(l => [l, 1]).concat(t.split(/\r?\n/).map(l => [l, 0]));
for (const [l, up] of L) { const m = MO_LN.exec(l); if (!m || (!up && !m[1] && !/[:：]/.test(m[4] || ""))) continue; const v = pick(m[5], !!(m[3] || m[4])); if (v) return { id: v, kind: kind(m[1] || m[2]) }; }
const o = contactOf(cm).idList.filter(x => good(x.v, true))[0];
return o ? { id: o.v, kind: o.via } : null;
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
const rm = /^(\d{3,4})\s*호?$/.exec(rv);
if (!rm) continue;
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
out[String(+rm[1])] = {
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
return { readStays: readStays, guestOf: guestOf, houseName: houseName, nameLabel: t => FL_LB.test(t) || NAME_LB.test(t) || NAME_LB2.test(t), contactOf: contactOf, msgOf: msgOf, msgShape: msgShape, resNoKnown: resNoKnown, cardLike: cardLike, otaOn: otaOn, stayStart: stayStart, stayEnd: stayEnd, addDays: addDays };
})();
// ==== 예약표 해석 사본 끝
