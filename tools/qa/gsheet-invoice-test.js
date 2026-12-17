// 인보이스 스크립트(tools/gsheet-push/Invoice.gs, 결정 260 = 가) 시험 — 구글 문서 · 드라이브를 흉내 내 Apps Script 없이 Node에서 돌린다.
//   확인: ① invMark_가 원본 모양(손님 칸 표 · 내역 큰 칸)의 예시 값만 {{자리}}로 바꾸고 이름표 · 다른 글은 그대로 ② invPut_은 값을 글자 그대로($ · 정규식 기호 해석 없음)
//         ③ doPost 비밀이 틀리면 거절 ④ 만들기 = 「인보이스」 폴더에 표시(ops=invoice)를 붙여 복사 · 내보내기 ⑤ 표시 없는 파일 · 폴더 밖 파일은 내보내지 않음 ⑥ 실행 기록에 손님 값 없음
//   사용: node tools/qa/gsheet-invoice-test.js <저장소>   (값은 모두 지어낸 것)
const fs = require('fs'), path = require('path');
const ROOT = process.argv[2] || path.join(__dirname, '..', '..');
const src = fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Invoice.gs'), 'utf8');
let fail = 0; const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fail++; };

// ---- 구글 문서 흉내 ----
class Txt { constructor(p, s) { this.p = p; this.s = s; } getText() { return this.s; } deleteText(a, z) { this.s = this.s.slice(0, a) + this.s.slice(z + 1); } insertText(i, x) { this.s = this.s.slice(0, i) + x + this.s.slice(i); } getParent() { return this.p; } asText() { return this; } }
class Para { constructor(box, s) { this.box = box; this.t = new Txt(this, s); } getText() { return this.t.s; } getType() { return 'PARAGRAPH'; } asParagraph() { return this; } asText() { return this.t; } editAsText() { return this.t; }
  getNextSibling() { const L = this.box.kids, i = L.indexOf(this); return L[i + 1] || null; } removeFromParent() { const L = this.box.kids; L.splice(L.indexOf(this), 1); } }
class Cell { constructor(lines) { this.kids = []; [].concat(lines).forEach(l => this.kids.push(new Para(this, l))); } getText() { return this.kids.map(p => p.getText()).join('\n'); }
  editAsText() { const c = this; return { getText: () => c.getText(), deleteText: () => { c.kids = [new Para(c, '')]; }, insertText: (i, x) => { c.kids[0].t.insertText(i, x); } }; } }
class Row { constructor(cells) { this.cells = cells.map(x => new Cell(x)); } getNumCells() { return this.cells.length; } getCell(i) { return this.cells[i]; } }
class Table { constructor(rows) { this.rows = rows.map(r => new Row(r)); } getNumRows() { return this.rows.length; } getRow(i) { return this.rows[i]; } }
class Body {
  constructor(items) { this.kids = []; items.forEach(x => this.kids.push(Array.isArray(x) ? new Table(x) : new Para(this, x))); }
  getTables() { return this.kids.filter(k => k instanceof Table); }
  paras() { const out = []; this.kids.forEach(k => { if (k instanceof Para) out.push(k); else k.rows.forEach(r => r.cells.forEach(c => c.kids.forEach(p => out.push(p)))); }); return out; }
  findText(pat, from) {
    const re = new RegExp(pat), L = this.paras(); let start = 0, off = 0;
    if (from) { start = L.findIndex(p => p.t === from.getElement()); off = from.getEndOffsetInclusive() + 1; }
    for (let i = Math.max(0, start); i < L.length; i++) {
      const s = L[i].t.s, sub = i === start && from ? s.slice(off) : s, m = re.exec(sub);
      if (m) { const a = (i === start && from ? off : 0) + m.index, t = L[i].t; return { getElement: () => t, getStartOffset: () => a, getEndOffsetInclusive: () => a + m[0].length - 1 }; }
    }
    return null;
  }
  text() { return this.paras().map(p => p.getText()).join('\n'); }
}
// 원본 「인보이스 템플릿」 모양(값은 지어낸 것). 객실 목록이 다음 문단으로 이어지는 경우도 넣음
const mkDoc = () => new Body([
  'UH FLAT TEST', 'Tel. 000-0000-0000',
  [['Guest Name', ': FAKE NAME', '', 'Booking No.', ['', ':']],
   ['Account', ': FAKE ACC', '', 'Room No.', ': 22 ROOM'],
   ['Company', ': FAKE CO', '', 'Arrival', ': 10/28'],
   ['Address', ': FAKE ADDR', '', 'Departure', ': 10/29'],
   ['E-Mail Address', ': : fake@example.invalid', '', 'Contact No.', ': 000-0000-0000']],
  [['Date', 'Description', 'Amount', 'Reference'],
   ['', ['Reservation Name : FAKE NAME', 'Room Type : [Fake] Studio', 'Room No. : 203,204,214', '1310,1413,1414', 'Total Price    KRW 5,236,000'], '', '']],
  'I agree that my liability for this bill is not waived.'
]);

// ---- 드라이브 · 스크립트 흉내 ----
function world() {
  const props = { SYNC_SECRET: 'S'.repeat(64) }, log = [], calls = [], docs = {}, files = { SRC: { id: 'SRC', name: '인보이스 템플릿', parents: ['FOLDER'] } };
  let n = 0;
  const W = {
    props, log, calls, docs, files,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); } }) },
    ScriptApp: { getOAuthToken: () => 'gtok' },
    Utilities: { base64Encode: b => Buffer.from(b).toString('base64') },
    console: { log: m => log.push(String(m)), error: m => log.push('ERR ' + m) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType: () => ({ body: JSON.parse(s) }) }) },
    DocumentApp: { openById: id => ({ getBody: () => docs[id], saveAndClose: () => {} }) },
    UrlFetchApp: {
      fetch(url, o) {
        o = o || {}; calls.push({ url: decodeURIComponent(url), method: o.method || 'get', body: o.payload ? JSON.parse(o.payload) : null });
        const res = (code, body, bytes) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body), getContent: () => bytes || [] });
        let m;
        if ((m = /\/files\/([^/?]+)\/copy\?/.exec(url))) { const id = 'FILEID0000' + (++n), b = JSON.parse(o.payload); files[id] = { id, name: b.name, parents: b.parents, appProperties: b.appProperties }; docs[id] = mkDoc(); if (m[1] !== 'SRC') { docs[id] = W.tplBody(); } return res(200, { id, name: b.name, parents: b.parents }); }
        if ((m = /\/files\/([^/?]+)\/export\?mimeType=(.+)$/.exec(url))) return res(200, {}, Buffer.from('EXPORT:' + decodeURIComponent(m[2]) + ':' + docs[m[1]].text()));
        if ((m = /\/files\/([^/?]+)\?supportsAllDrives/.exec(url))) return files[m[1]] ? res(200, files[m[1]]) : res(404, {});
        if (/\/files\?/.test(url)) return res(200, { files: [files.SRC] });
        return res(404, {});
      }
    }
  };
  W.tplBody = () => { const b = mkDoc(); api(W).invMark_(b); return b; };
  return W;
}
const names = ['PropertiesService', 'ScriptApp', 'Utilities', 'console', 'ContentService', 'DocumentApp', 'UrlFetchApp'];
const api = W => new Function(...names, src + '\nreturn { invSetup, invTest, doPost, invMark_, invPut_, invMake_, invExport_ };')(...names.map(k => W[k]));

// ① 자리 넣기
{ const W = world(), A = api(W), b = mkDoc(); const got = A.invMark_(b); const t = b.text();
  ok(got.length === 14, '① 자리 14개 모두 찾음: ' + got.length);
  ok(/Guest Name\n: \{\{GUEST\}\}/.test(t) && /Booking No\.\n: \{\{BOOKING\}\}/.test(t) && /Room No\.\n: \{\{ROOMNO\}\}/.test(t) && /Contact No\.\n: \{\{CONTACT\}\}/.test(t), '① 손님 칸: 이름표 그대로 · 오른쪽 값 칸만 ": {{자리}}"');
  ok(/Reservation Name : \{\{RES_NAME\}\}/.test(t) && /Room Type : \{\{ROOM_TYPE\}\}/.test(t) && /Room No\. : \{\{ROOMS\}\}/.test(t) && /Total Price {4}\{\{TOTAL\}\}/.test(t), '① 내역 큰 칸: 이름표 · 띄어쓰기 그대로, 값만 {{자리}}');
  ok(!/1310,1413/.test(t) && !/FAKE|5,236,000|10\/28|22 ROOM/.test(t), '① 예시 값 남지 않음(이어진 객실 목록 문단 포함)');
  ok(/^UH FLAT TEST\nTel\. 000-0000-0000/.test(t) && /I agree that my liability/.test(t), '① 머리(발행처) · 책임 문구는 그대로'); }

// ② 값 넣기 — 글자 그대로
{ const W = world(), A = api(W), b = mkDoc(); A.invMark_(b);
  A.invPut_(b, 'TOTAL', 'USD $1,234.50 $& \\1 (.*)'); A.invPut_(b, 'GUEST', ''); const t = b.text();
  ok(t.includes('Total Price    USD $1,234.50 $& \\1 (.*)'), '② $ · 역슬래시 · 정규식 기호를 글자 그대로 넣음');
  ok(/Guest Name\n: \n/.test(t) && !/\{\{GUEST\}\}/.test(t), '② 빈 값 = 자리만 지움'); }

// ③ ~ ⑥ 웹 앱
{ const W = world(), A = api(W);
  A.invSetup();
  ok(W.props.INV_TPL_ID && W.props.INV_FOLDER_ID === 'FOLDER', '④ invSetup: OPS 양식 사본 · 폴더 기억');
  const c0 = W.calls.find(c => /\/copy\?/.test(c.url));
  ok(c0 && c0.body.parents[0] === 'FOLDER' && c0.body.appProperties.ops === 'template' && /SRC\/copy/.test(c0.url), '④ 원본은 복사만(원본에 쓰지 않음) · 사본은 표시 template');
  ok(W.log.some(l => /자리 14개 모두 넣음/.test(l)), '④ invSetup 안내: 자리 14개');
  const bad = A.doPost({ postData: { contents: JSON.stringify({ secret: 'x', act: 'make', v: {} }) } }).body;
  ok(bad.ok === false && bad.code === 'auth', '③ 비밀이 틀리면 거절');
  const v = { GUEST: 'FAKE GUEST Z', BOOKING: 'ZZ-777', TOTAL: 'KRW 150,000', ROOMS: '1215', ROOMNO: '1215', ARRIVAL: '12/17', DEPARTURE: '12/18', RES_NAME: 'FAKE GUEST Z', ROOM_TYPE: 'Fake Twin' };
  W.calls.length = 0; W.log.length = 0;
  const r = A.doPost({ postData: { contents: JSON.stringify({ secret: W.props.SYNC_SECRET, act: 'make', v, fmt: 'pdf' }) } }).body;
  const cp = W.calls.find(c => /\/copy\?/.test(c.url));
  ok(r.ok && cp && cp.body.parents[0] === 'FOLDER' && cp.body.appProperties.ops === 'invoice' && cp.url.includes('/' + W.props.INV_TPL_ID + '/copy') && cp.body.name === 'Invoice_FAKE GUEST Z', '④ 만들기: OPS 양식을 「인보이스」 폴더에 Invoice_이름으로 복사 · 표시 invoice');
  const out = Buffer.from(r.b64, 'base64').toString();
  ok(/^EXPORT:application\/pdf:/.test(out) && out.includes('Guest Name\n: FAKE GUEST Z') && out.includes('Total Price    KRW 150,000') && out.includes('Room No. : 1215') && !/\{\{/.test(out) && r.name === 'Invoice_FAKE GUEST Z.pdf', '④ 값이 원본 자리에 들어간 PDF · 남은 {{자리}} 없음');
  const r2 = A.doPost({ postData: { contents: JSON.stringify({ secret: W.props.SYNC_SECRET, act: 'export', fileId: r.fileId, fmt: 'docx' }) } }).body;
  ok(r2.ok && /wordprocessingml/.test(Buffer.from(r2.b64, 'base64').toString()) && r2.fileId === r.fileId && W.calls.filter(c => /\/copy\?/.test(c.url)).length === 1, '④ 같은 인보이스 Word = 만든 파일 다시 내보냄(새 복사 없음)');
  W.files.OUT = { id: 'OUTSIDE0000', name: 'x', parents: ['OTHER'], appProperties: { ops: 'invoice' } }; W.files.OUTSIDE0000 = W.files.OUT;
  W.files.NOMARK0000 = { id: 'NOMARK0000', name: 'y', parents: ['FOLDER'] };
  const e1 = A.invExport_('OUTSIDE0000', 'pdf'), e2 = A.invExport_('NOMARK0000', 'pdf'), e3 = A.invExport_(W.props.INV_TPL_ID, 'pdf');
  ok(!e1.ok && !e2.ok && !e3.ok && e1.code === 'notmine' && e2.code === 'notmine' && e3.code === 'notmine', '⑤ 폴더 밖 · 표시 없는 파일 · OPS 양식 자체는 내보내지 않음');
  const writes = W.calls.filter(c => c.method !== 'get');
  ok(writes.every(c => /\/copy\?/.test(c.url) && c.body.parents[0] === 'FOLDER'), '⑤ 드라이브 쓰기 = 「인보이스」 폴더로 복사뿐');
  ok(!W.log.join('\n').match(/FAKE GUEST Z|ZZ-777|150,000/), '⑥ 실행 기록에 손님 값 없음'); }

console.log(fail ? '인보이스 스크립트 시험: 실패 ' + fail : '인보이스 스크립트 시험: 통과'); process.exit(fail ? 1 : 0);
