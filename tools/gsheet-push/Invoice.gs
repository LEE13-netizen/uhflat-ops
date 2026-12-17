/* UHC OPS — 인보이스를 구글 원본 양식 그대로 만들기(대표 결정 251~256 · 260 = 가, 2026-12-17)
 * 이 파일이 기준이다(저장소 tools/gsheet-push/Invoice.gs). Apps Script 프로젝트에 "Invoice" 파일로 따로 붙여 넣는다(Code.gs와 같은 프로젝트).
 * 하는 일: OPS 서버 함수(invoice-make)가 웹 앱 주소로 부르면
 *   ① 「인보이스 양식 (OPS)」(invSetup이 원본 「인보이스 템플릿」을 복사해 값 자리에 {{이름}}을 넣은 사본)을 「인보이스」 폴더에 복사
 *   ② {{이름}} 자리에 값을 넣음(글자 그대로 — 원본의 글꼴 · 칸 · 로고 · 서명란은 건드리지 않음)
 *   ③ PDF 또는 Word(.docx)로 내보내 돌려줌. 같은 인보이스의 다른 형식은 만든 파일을 다시 내보냄(새로 복사하지 않음).
 * 쓰기 범위(구글 쓰기 = 결정 39 예외, 결정 260 = 가): 「인보이스」 폴더 안에 새 파일 만들기 · 이 스크립트가 만든 파일(표시 appProperties ops=invoice)만 채우기.
 *   원본 「인보이스 템플릿」 · 폴더 밖 파일은 쓰지 않는다. 내보내기도 표시가 있는 파일만.
 * 손님 값(이름 · 예약번호 · 금액 등)은 실행 기록(console)에 남기지 않는다.
 * 비밀: Code.gs와 같은 스크립트 속성 SYNC_SECRET(= Supabase SYNC_CALL_SECRET). 부르는 쪽이 본문에 넣어 보내고 여기서 맞춰 본다.
 * 대표가 누르는 함수: invSetup(처음 1번 — OPS 양식 만들기, 나온 주소를 열어 {{…}} 자리 확인) · invTest(가짜 값으로 1장 만들어 보기)
 */
var INV_SRC_NAME = '인보이스 템플릿';
var INV_TPL_NAME = '인보이스 양식 (OPS · 고치지 마세요)';
var INV_KEYS = ['GUEST', 'BOOKING', 'ACCOUNT', 'COMPANY', 'ADDRESS', 'EMAIL', 'ROOMNO', 'ARRIVAL', 'DEPARTURE', 'CONTACT', 'RES_NAME', 'ROOM_TYPE', 'ROOMS', 'TOTAL'];
// 손님 칸: 이름표 칸 바로 오른쪽 칸이 값(원본 표 모양)
var INV_LABELS = { 'Guest Name': 'GUEST', 'Booking No.': 'BOOKING', 'Account': 'ACCOUNT', 'Company': 'COMPANY', 'Address': 'ADDRESS', 'E-Mail Address': 'EMAIL',
  'Room No.': 'ROOMNO', 'Arrival': 'ARRIVAL', 'Departure': 'DEPARTURE', 'Contact No.': 'CONTACT' };
// 내역 큰 칸: 이 글자 뒤 값(다음 이름표 앞까지)
var INV_DESC = [['Reservation Name', 'RES_NAME'], ['Room Type', 'ROOM_TYPE'], ['Room No.', 'ROOMS'], ['Total Price', 'TOTAL']];
var INV_MIME = { pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
var INV_API = 'https://www.googleapis.com/drive/v3/files';
var invProps_ = function () { return PropertiesService.getScriptProperties(); };

// ---- 대표가 누르는 함수 ----
function invSetup() {
  var src = invFind_(INV_SRC_NAME);
  if (src.length !== 1) throw new Error('「' + INV_SRC_NAME + '」 문서가 ' + src.length + '개입니다 — 1개여야 합니다');
  var folder = (src[0].parents || [])[0];
  if (!folder) throw new Error('원본 양식의 폴더를 찾지 못했습니다');
  var old = invProps_().getProperty('INV_TPL_ID');
  var copy = invCopy_(src[0].id, folder, INV_TPL_NAME, 'template');
  var doc = DocumentApp.openById(copy.id), body = doc.getBody();
  var got = invMark_(body);
  doc.saveAndClose();
  var miss = INV_KEYS.filter(function (k) { return got.indexOf(k) < 0; });
  invProps_().setProperty('INV_TPL_ID', copy.id);
  invProps_().setProperty('INV_FOLDER_ID', folder);
  console.log('OPS 양식을 만들었습니다: https://docs.google.com/document/d/' + copy.id + '/edit');
  console.log(miss.length ? '찾지 못한 자리 ' + miss.length + '개: ' + miss.join(', ') + ' — 위 문서를 열어 그 값 자리에 {{' + miss[0] + '}}처럼 직접 적어 주세요(글꼴은 그대로)' : '자리 14개 모두 넣음 — 위 문서를 열어 {{…}} 자리가 원본 값 자리와 같은지 확인하세요');
  if (old && old !== copy.id) console.log('전에 만든 OPS 양식은 그대로 둡니다(필요 없으면 직접 휴지통으로).');
}
function invTest() {
  var v = { GUEST: 'TEST GUEST', BOOKING: 'TEST-0000', ACCOUNT: 'UH FLAT THE SEOCHO', COMPANY: 'UHC', ADDRESS: '-', EMAIL: '-', ROOMNO: '1215', ARRIVAL: '12/17', DEPARTURE: '12/18',
    CONTACT: '-', RES_NAME: 'TEST GUEST', ROOM_TYPE: 'TEST TYPE', ROOMS: '1215', TOTAL: 'KRW 100,000' };
  var r = invMake_(v, 'pdf');
  console.log(r.ok ? '시험 인보이스: https://docs.google.com/document/d/' + r.fileId + '/edit (PDF ' + Math.round(r.b64.length * 0.75 / 1024) + 'KB) — 확인 뒤 휴지통으로' : '실패: ' + r.code);
}

// ---- OPS 서버 함수가 부름(웹 앱) ----
function doPost(e) {
  var out = function (o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); };
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var sec = invProps_().getProperty('SYNC_SECRET');
    if (!sec || !invEq_(String(b.secret || ''), sec)) return out({ ok: false, code: 'auth' });
    var fmt = b.fmt === 'docx' ? 'docx' : 'pdf';
    if (b.act === 'make') return out(invMake_(b.v || {}, fmt));
    if (b.act === 'export') return out(invExport_(String(b.fileId || ''), fmt));
    return out({ ok: false, code: 'act' });
  } catch (err) {
    return out({ ok: false, code: 'err', msg: String(err && err.message || err).slice(0, 120) });
  }
}

function invMake_(v, fmt) {
  var tpl = invProps_().getProperty('INV_TPL_ID'), folder = invProps_().getProperty('INV_FOLDER_ID');
  if (!tpl || !folder) return { ok: false, code: 'setup' };
  var val = {};
  INV_KEYS.forEach(function (k) { val[k] = String(v[k] == null ? '' : v[k]).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').slice(0, 400); });
  var name = ('Invoice_' + (val.GUEST || val.RES_NAME || 'guest')).replace(/[\\/\n\r]/g, ' ').slice(0, 80);
  var f = invCopy_(tpl, folder, name, 'invoice');
  var doc = DocumentApp.openById(f.id), body = doc.getBody();
  INV_KEYS.forEach(function (k) { invPut_(body, k, val[k]); });
  doc.saveAndClose();
  return invExport_(f.id, fmt);
}

function invExport_(id, fmt) {
  if (!/^[A-Za-z0-9_-]{10,100}$/.test(id)) return { ok: false, code: 'id' };
  var folder = invProps_().getProperty('INV_FOLDER_ID');
  var meta = invJson_(INV_API + '/' + id + '?supportsAllDrives=true&fields=id,name,parents,appProperties', 'get');
  if (!meta || !meta.appProperties || meta.appProperties.ops !== 'invoice' || (meta.parents || []).indexOf(folder) < 0) return { ok: false, code: 'notmine' };
  var r = UrlFetchApp.fetch(INV_API + '/' + id + '/export?mimeType=' + encodeURIComponent(INV_MIME[fmt]), { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return { ok: false, code: 'export' + r.getResponseCode() };
  return { ok: true, fileId: id, name: meta.name + (fmt === 'pdf' ? '.pdf' : '.docx'), mime: INV_MIME[fmt], b64: Utilities.base64Encode(r.getContent()) };
}

// ---- 도움 ----
// {{KEY}} 자리를 글자 그대로 바꿈(정규식 · $ 기호를 해석하지 않게 지우고 넣음). 자리 앞 글자의 꾸밈(굵기 · 크기)을 이어받는다
function invPut_(body, k, s) {
  var pat = '\\{\\{' + k + '\\}\\}', n = 0, r;
  while ((r = body.findText(pat)) && n++ < 20) {
    var t = r.getElement().asText(), a = r.getStartOffset(), z = r.getEndOffsetInclusive();
    t.deleteText(a, z);
    if (s) t.insertText(a, s);
  }
}
// 원본 사본의 예시 값을 {{KEY}} 자리로. 돌려주는 것 = 넣은 KEY 목록
function invMark_(body) {
  var got = [];
  var tables = body.getTables();
  tables.forEach(function (tb) {
    for (var i = 0; i < tb.getNumRows(); i++) {
      var row = tb.getRow(i);
      for (var c = 0; c + 1 < row.getNumCells(); c++) {
        var k = INV_LABELS[row.getCell(c).getText().replace(/\s+/g, ' ').trim()];
        if (!k || got.indexOf(k) >= 0) continue;
        var cell = row.getCell(c + 1), t = cell.editAsText(), s = t.getText();
        if (s.length) t.deleteText(0, s.length - 1);
        t.insertText(0, ': {{' + k + '}}');
        got.push(k);
      }
    }
  });
  INV_DESC.forEach(function (d, i) {
    var r = body.findText(d[0].replace(/\./g, '\\.') + '\\s*:?');
    while (r && r.getElement().asText().getText().replace(/\s+/g, ' ').trim() === d[0]) r = body.findText(d[0].replace(/\./g, '\\.') + '\\s*:?', r);   // 손님 칸의 이름표(Room No.)는 건너뜀
    if (!r || got.indexOf(d[1]) >= 0) return;
    var t = r.getElement().asText(), s = t.getText(), from = r.getEndOffsetInclusive() + 1;
    var to = s.length;
    INV_DESC.slice(i + 1).forEach(function (n) { var j = s.indexOf(n[0], from); if (j >= 0 && j < to) to = j; });
    while (to > from && /[\s\u000b]/.test(s.charAt(to - 1))) to--;   // 다음 이름표 앞의 줄바꿈 · 띄어쓰기는 남김
    var lead = s.slice(from, to).match(/^[\s:]*/)[0].length;
    if (to > from + lead) t.deleteText(from + lead, to - 1);
    t.insertText(from + lead, (lead || /\s$/.test(s.slice(0, from)) ? '' : ' ') + '{{' + d[1] + '}}');
    got.push(d[1]);
    // 객실 목록이 다음 문단으로 이어진 경우(예: "1310,1413,…") 그 문단은 지움 — 숫자 · 쉼표만 있는 문단만
    if (d[1] === 'ROOMS' && t.getParent && t.getParent().getNextSibling) {
      var nx = t.getParent().getNextSibling(), guard = 0;
      while (nx && guard++ < 10 && nx.getType && String(nx.getType()) === 'PARAGRAPH' && /^[\d,\s-]+$/.test(nx.asParagraph().getText()) && /\d/.test(nx.asParagraph().getText())) {
        var nn = nx.getNextSibling(); nx.removeFromParent(); nx = nn;
      }
    }
  });
  return got;
}
function invFind_(name) {
  var q = "name = '" + name.replace(/'/g, "\\'") + "' and mimeType = 'application/vnd.google-apps.document' and trashed = false";
  var o = invJson_(INV_API + '?supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives&fields=files(id,name,parents)&q=' + encodeURIComponent(q), 'get');
  return (o && o.files) || [];
}
function invCopy_(srcId, folder, name, kind) {
  var o = invJson_(INV_API + '/' + srcId + '/copy?supportsAllDrives=true&fields=id,name,parents', 'post',
    { name: name, parents: [folder], appProperties: { ops: kind } });
  if (!o || !o.id) throw new Error('복사 실패');
  return o;
}
function invJson_(url, method, body) {
  var o = { method: method, headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true };
  if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
  var r = UrlFetchApp.fetch(url, o);
  if (r.getResponseCode() >= 300) throw new Error('구글 ' + r.getResponseCode());
  return JSON.parse(r.getContentText() || '{}');
}
function invEq_(a, b) { if (a.length !== b.length) return false; var x = 0; for (var i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; }
