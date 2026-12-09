/* UHC OPS — 구글 청소표 → OPS 보내기(DB 규칙 0041, 설계 docs/구글연동-0041-설계.md 14장)
 * 이 파일이 기준이다(저장소 tools/gsheet-push/Code.gs). 붙여 넣은 내용을 고치지 않는다 — 고칠 일이 있으면 저장소에서 고쳐 다시 붙여 넣는다.
 * 하는 일(5분마다): OPS에 오늘 파일 검색식을 물음 → 드라이브에서 오늘 "MMDD 청소표"를 찾음(이름 · 시각 · 상위 폴더만)
 *   → OPS가 "바뀌었으니 이 칸을 읽어라"라고 하면 그 칸만 읽어 보냄. 읽을 칸은 OPS 서버가 정한다(비번 · 연락처 칸은 목록에 없음).
 * 구글 권한: 드라이브 파일 이름 · 시각 보기, 시트 읽기(편집 없음), 바깥으로 보내기, 5분 실행 예약. (appsscript.json)
 * 비밀: 스크립트 속성 SYNC_SECRET에만 둔다. 채팅 · 메신저 · 저장소에 붙여 넣지 않는다.
 * 대표가 누르는 함수: setup(처음 1번) · useProd(운영 추가) · stagingOff(시험 빼기) · status(최근 실행 시간) · newSecret(비밀 바꾸기)
 */
var OPS_URLS = {
  staging: 'https://vgdavojjtfchdlfzngtk.supabase.co/functions/v1/gsheet-sync',
  prod: 'https://vtlzettgvppkjrvipvyj.supabase.co/functions/v1/gsheet-sync'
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
function status() {
  var ms = JSON.parse(P.getProperty('RUN_MS') || '[]');
  var avg = ms.length ? Math.round(ms.reduce(function (a, b) { return a + b; }, 0) / ms.length) : 0;
  console.log('최근 ' + ms.length + '번 평균 ' + avg + 'ms · 최대 ' + (ms.length ? Math.max.apply(null, ms) : 0) + 'ms · 보낼 곳 ' + P.getProperty('OPS_TARGETS') + ' · 마지막 결과 ' + (P.getProperty('LAST') || '-'));
}

// ---- 5분마다 ----
function sync() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;   // 앞 실행이 아직 돌면 건너뜀
  var t0 = Date.now(), last = [];
  try {
    var secret = P.getProperty('SYNC_SECRET');
    if (!secret) throw new Error('setup을 먼저 실행하세요');
    var targets = (P.getProperty('OPS_TARGETS') || 'staging').split(',').filter(function (k) { return OPS_URLS[k]; });
    if (!targets.length) return;
    var plan = post_(OPS_URLS[targets[0]], secret, { step: 'plan' });
    var found = google_(function () { return driveList_(plan.q, plan.fields); });
    var shared = { files: found.files, chains: found.chains };
    var cache = {};   // 두 곳이 같은 칸을 요청하면 시트를 한 번만 읽는다
    targets.forEach(function (k) {
      var url = OPS_URLS[k];
      try {
        if (found.fail) { post_(url, secret, { step: 'fail', code: found.fail }); last.push(k + ':구글 ' + found.fail + '(' + GERR + ')'); return; }
        var r = post_(url, secret, { step: 'file', files: shared.files, chains: shared.chains });
        if (r.status !== 'need') { last.push(k + ':' + r.status + (r.code ? '(' + r.code + ')' : '')); return; }
        var ranges = r.ranges.head.concat(r.ranges.data), key = r.fileId + '|' + ranges.join('|');
        if (!cache[key]) cache[key] = google_(function () { return batchGet_(r.fileId, ranges); });
        if (cache[key].fail) { post_(url, secret, { step: 'fail', code: cache[key].fail }); last.push(k + ':구글 ' + cache[key].fail + '(' + GERR + ')'); return; }
        var d = post_(url, secret, { step: 'data', files: shared.files, chains: shared.chains, values: cache[key].values });
        last.push(k + ':' + d.status + (d.code ? '(' + d.code + ')' : ''));
      } catch (e) {
        last.push(k + ':오류');
        console.error('보내기 실패(' + k + '): ' + String(e && e.message || e).slice(0, 120));
      }
    });
  } catch (e) {
    // plan 단계 등 전체 실패: 기록을 남기고 다시 던진다 → 구글이 이 계정에 "실행 실패" 메일을 보냄(OPS 멈춤 경고와 별개의 예비 알림)
    last.push('전체 오류: ' + String(e && e.message || e).slice(0, 120));
    console.error(last[last.length - 1]);
    throw e;
  } finally {
    var ms = Date.now() - t0, runs = JSON.parse(P.getProperty('RUN_MS') || '[]');
    runs.push(ms); P.setProperty('RUN_MS', JSON.stringify(runs.slice(-50)));
    P.setProperty('LAST', new Date().toISOString() + ' ' + last.join(' '));
    lock.releaseLock();
  }
}

// ---- 구글 읽기(스크립트 계정의 읽기 권한 토큰) ----
// 구글 오류는 종류만 OPS로 보낸다. 어디서(단계) · 응답 번호 · 구글이 붙인 이유 낱말(예: accessNotConfigured)은 이 스크립트의 실행 기록 · status에만 남긴다(시트 값 없음)
var GERR = '';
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
function post_(url, secret, body) {
  var res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', headers: { 'x-sync-secret': secret }, payload: JSON.stringify(body), muteHttpExceptions: true });
  var c = res.getResponseCode();
  if (c !== 200) throw new Error('OPS 응답 ' + c + (c === 401 ? ' — Supabase SYNC_CALL_SECRET 값이 스크립트 비밀과 같은지 확인' : ''));
  return JSON.parse(res.getContentText());
}

// ---- 보조 ----
function qs_(o) { return Object.keys(o).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&'); }
function makeSecret_() { return Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''); }
function setTargets_(list) { P.setProperty('OPS_TARGETS', list.join(',')); console.log('보낼 곳: ' + list.join(', ')); }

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
// ---- 예약표 2차 재기(2026-12-09): 호출 1번에 드는 고정 시간 · 여러 범위 묶어 읽기 · 바로 다시 읽기 ----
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
