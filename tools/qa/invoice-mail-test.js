// 인보이스 메일 바로 보내기(대표 결정 625 = 가) 시험 — 서버 함수 invoice-mail과 구글 스크립트 Mail.gs를 그대로 돌리고 구글 · DB만 대역으로 바꾼다. 실제 메일은 보내지 않는다
//   사용: node tools/qa/invoice-mail-test.js [저장소]   (값은 모두 지어낸 것)
const fs = require('fs'), path = require('path'), mod = require('node:module'), vm = require('vm');
const ROOT = process.argv[2] || path.join(__dirname, '..', '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0; const ok = (c, m, d) => { if (!c) bad++; console.log(`[${c ? 'PASS' : 'FAIL'}] ${m}${!c && d !== undefined ? ' — ' + JSON.stringify(d).slice(0, 300) : ''}`); };
if (!mod.stripTypeScriptTypes) { console.log('[FAIL] Node 22.13 이상 필요'); process.exit(1); }
const SEC = 'm'.repeat(64), PDF = Buffer.from('%PDF-1.3 fake invoice body').toString('base64'), TO = "o'brien+a@mail.example.invalid", T0 = Date.parse('2027-01-01T09:00:00+09:00');

// ---- 구글 흉내 ----
function gas() {
  const W = { now: T0, props: { MAIL_SECRET: SEC }, sent: [], log: [], quota: 100, fail: null, locked: false };
  class D extends Date { constructor(...a) { super(...(a.length ? a : [W.now])); } static now() { return W.now; } }
  const P = { getProperty: k => (k in W.props ? W.props[k] : null), setProperty: (k, v) => { if (W.propFail && W.propFail(k, v)) throw new Error('prop'); W.props[k] = String(v); }, deleteProperty: k => { delete W.props[k]; }, getProperties: () => ({ ...W.props }) };
  const box = { Date: D, JSON, String, Object, PropertiesService: { getScriptProperties: () => P }, console: { log: m => W.log.push(m), error: m => W.log.push(m) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: s => ({ setMimeType: () => s }) },
    LockService: { getScriptLock: () => ({ tryLock: () => !W.locked, releaseLock: () => {} }) },
    Utilities: { getUuid: () => require('crypto').randomUUID(), base64Decode: s => Buffer.from(s, 'base64'), newBlob: (b, t, n) => ({ b, t, n }), formatDate: d => new Date(+d + 9 * 36e5).toISOString().slice(0, 10) },
    MailApp: { getRemainingDailyQuota: () => W.quota, sendEmail: (to, su, body, o) => { if (W.fail) throw new Error(W.fail); W.sent.push({ to, su, body, o }); } } };
  vm.runInNewContext(rd('tools/invoice-mail/Mail.gs'), box);
  W.post = b => JSON.parse(box.doPost({ postData: { contents: typeof b === 'string' ? b : JSON.stringify(b) } })); W.box = box; return W;
}
const B = (o) => ({ secret: SEC, id: 'req-0000000000000001', by: 'a'.repeat(24), to: TO, subject: 'Invoice - FAKE', body: 'Dear', from: 'FAKE HOTEL', reply: 'front@hotel.example', file: 'Invoice_1215_20261129.pdf', pdf: PDF, ...o });
const id = n => 'req-' + String(n).padStart(16, '0');

// ---- 서버 함수 ----
let SRC = mod.stripTypeScriptTypes(rd('supabase/functions/invoice-mail/index.ts'), { mode: 'transform' }).replace(/^import .*$/gm, '');
function fn(o) {
  const L = { rpc: [], err: [], posts: [] }; let h; const env = { INVOICE_MAIL_URL: 'https://gas.example/exec', INVOICE_MAIL_SECRET: SEC, SUPABASE_URL: 'u', SUPABASE_ANON_KEY: 'k', ...(o.env || {}) };
  const user = { rpc: async (n, a) => { L.rpc.push([n, a]); if (n === 'guest_get' && o.deny) return { error: { message: '공용 계정은 손님 정보를 볼 수 없습니다.' } }; return { data: 1 }; }, auth: { getUser: async () => ({ data: { user: { id: o.uid || 'u-1' } } }) },
    from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { data: { invoice: o.inv || { name: 'FAKE HOTEL', email: 'front@hotel.example' } } } }) }; return q; } };
  const fetch = async (u, r) => { L.posts.push(JSON.parse(r.body)); return o.fetch(r.body); };
  new Function('Deno', 'json', 'cors', 'createClient', 'fetch', 'console', SRC + '\n;globalThis.__T = MAILT;')({ env: { get: k => env[k] }, serve: f => { h = f; } }, (c, b) => ({ c, b }), {}, () => user, fetch, { error: m => L.err.push(m), log: m => L.err.push(m) });
  L.call = (b, hd) => h(new Request('http://x/', { method: 'POST', headers: hd || { Authorization: 'Bearer t' }, body: JSON.stringify(b) })); return L;
}
const Q = o => ({ act: 'send', id: id(1), room: 'main-1215', date: '2026-12-02', to: TO, cur: 'KRW', n: 150000, ci: '2026-11-29', co: '2026-12-05', lang: 'en', file: 'Invoice_1215_20261129.pdf', pdf: PDF, ...o });
const res = s => ({ text: async () => s });

(async () => {
  console.log('스크립트 Mail.gs');
  { const W = gas(); const r = W.post(B()), m = W.sent[0];
    ok(r.ok && !r.dup && W.sent.length === 1 && m.to === TO && m.o.attachments.length === 1 && m.o.attachments[0].n === 'Invoice_1215_20261129.pdf' && m.o.attachments[0].b.toString().startsWith('%PDF-') && m.o.replyTo === 'front@hotel.example' && m.o.name === 'FAKE HOTEL' && !m.o.cc && !m.o.bcc, '한 사람에게 PDF 1개로 1통 · 답장 = 숙소 메일', r);
    const r2 = W.post(B()); W.now += 2 * 864e5; const r3 = W.post(B()); ok(r2.ok && r2.dup && r3.dup && r3.at === T0 && W.sent.length === 1, '같은 요청 번호는 몇 번을 보내도 한 통(이틀 뒤에도)', [r2, r3]);
    const keep = JSON.stringify(W.props) + W.log.join(); ok(!keep.includes('example') && !keep.includes(PDF) && !keep.includes('Invoice'), '받는 주소 · 제목 · PDF는 속성에도 실행 기록에도 없음'); }
  { const W = gas(); ok(W.post(B({ secret: 'x'.repeat(64) })).code === 'auth' && W.post(B({ secret: '' })).code === 'auth' && W.post('not json').code === 'form' && !W.sent.length, '비밀이 다르거나 없으면 거절'); delete W.props.MAIL_SECRET; ok(W.post(B({ secret: '' })).code === 'auth', '비밀을 아직 안 만들었으면 모두 거절'); }
  { const W = gas(); const N = [{ to: 'a@b.example,c@d.example' }, { to: 'a@b.example;c@d.example' }, { to: 'a@b.example\nBcc: c@d.example' }, { to: 'A <a@b.example>' }, { to: '' }, { subject: 'x\r\nBcc: c@d.example' }, { from: 'x\nB' }, { reply: 'a@b.example,c@d.example' }, { pdf: Buffer.from('<html>').toString('base64') }, { pdf: PDF + '!' }, { pdf: 'JVBERi0' + 'A'.repeat(2100001) }, { file: '../x.pdf' }, { id: 'short' }, { by: '홍' }, { body: '' }, { body: 'x'.repeat(3001) }];
    ok(N.every(x => W.post(B(x)).code === 'form') && !W.sent.length, '두 명 · 줄바꿈으로 끼워 넣기 · PDF가 아닌 파일 · 큰 파일은 거절'); }
  { const W = gas(); W.fail = 'Service error'; const r = W.post(B()); W.fail = null; const r2 = W.post(B()); ok(r.code === 'stuck' && r2.code === 'stuck' && !W.sent.length, '보내다 멈춘 것은 "모름" · 같은 번호로 다시 보내지 않음', [r, r2]); }
  { const W = gas(); W.fail = 'Invalid email: x'; const r = W.post(B()); W.fail = null; const r2 = W.post(B()); ok(r.code === 'addr' && r2.ok && W.sent.length === 1, '구글이 주소를 거절한 것만 "안 감"(고쳐서 다시 됨)', [r, r2]); }
  { const W = gas(); W.propFail = (k, v) => /^o:/.test(v); const r = W.post(B()); W.propFail = null; const r2 = W.post(B()); ok(r.code === 'stuck' && r2.code === 'stuck' && W.sent.length === 1, '보낸 뒤 기록만 실패해도 두 통이 되지 않음', [r, r2]); W.propFail = k => k === 'day'; ok(W.post(B({ id: id(2) })).ok, '세는 줄만 실패하면 "보냄" 그대로'); }
  { const W = gas(); const a = []; for (let i = 0; i < 9; i++) a.push(W.post(B({ id: id(i) }))); ok(a.slice(0, 8).every(x => x.ok) && a[8].code === 'rate' && W.post(B({ id: id(50), by: 'b'.repeat(24) })).ok, '한 사람 10분에 8통까지 · 다른 직원은 됨', a[8]); W.now += 11 * 60e3; ok(W.post(B({ id: id(51) })).ok, '10분이 지나면 다시 됨');
    let n = 0; for (let i = 100; i < 200; i++) { W.now += 2 * 60e3; if (W.post(B({ id: id(i) })).ok) n++; } ok(W.sent.length === 60 && W.post(B({ id: id(300) })).code === 'day', '하루 60통까지', W.sent.length); W.now += 864e5; ok(W.post(B({ id: id(301) })).ok, '다음 날 다시 됨'); W.now += 4 * 864e5; W.post(B({ id: id(302) })); ok(Object.keys(W.props).filter(k => /^i:/.test(k)).length === 1, '오래된 번호는 지움'); }
  { const W = gas(); W.quota = 0; ok(W.post(B()).code === 'quota' && !W.sent.length, '구글 하루 한도가 없으면 보내기 전에 거절'); W.quota = 9; W.locked = true; ok(W.post(B()).code === 'busy' && !W.sent.length, '앞 메일을 보내는 중이면 거절(안 보냄)'); }
  { const W = gas(); delete W.props.MAIL_SECRET; W.box.mailSetup(); const s = W.props.MAIL_SECRET; W.box.mailSetup(); W.box.mailCheck(); ok(s.length === 64 && W.props.MAIL_SECRET === s && W.props.MAIL_SECRET_TEST.length === 64 && W.props.MAIL_SECRET_TEST !== s && ![s, W.props.MAIL_SECRET_TEST].some(x => W.log.join().includes(x)), 'mailSetup: 운영 · 시험 비밀을 따로 한 번만 만들고 실행 기록에 쓰지 않음');
    const t = W.props.MAIL_SECRET_TEST; let er = ''; try { W.box.mailTest(); } catch (e) { er = e.message; } ok(/TEST_TO/.test(er) && !W.sent.length && W.post(B({ secret: t })).code === 'testonly', '본인 주소를 적기 전에는 시험 메일도 나가지 않음', er);
    W.props.TEST_TO = 'Me@Mail.example.invalid'; W.box.mailTest(); ok(W.sent.length === 1 && W.sent[0].to === 'Me@Mail.example.invalid' && !W.log.join().includes('Me@'), 'mailTest: 본인 주소로 1통(실행 기록에 주소 없음)');
    const a = W.post(B({ secret: t })), b = W.post(B({ secret: t, to: 'me@mail.example.invalid' })); ok(a.code === 'testonly' && b.ok && W.sent.length === 2, '시험 DB 비밀로는 본인 주소로만 나감(손님에게 안 감)', [a, b]); }
  const mf = JSON.parse(rd('tools/invoice-mail/appsscript.json')); ok(mf.oauthScopes.join() === 'https://www.googleapis.com/auth/script.send_mail', '권한은 「메일 보내기」 하나뿐(메일 읽기 · 드라이브 없음)', mf.oauthScopes);
  ok(!/send_mail|gmail|MailApp|GmailApp/i.test(rd('tools/gsheet-push/appsscript.json') + rd('tools/gsheet-push/Code.gs')), '예약표 · 청소표 연동 프로젝트의 권한은 그대로');

  console.log('서버 함수 invoice-mail');
  { const W = gas(), F = fn({ fetch: b => res(JSON.stringify(W.post(JSON.parse(b)))) }); const r = await F.call(Q()), p = F.posts[0], n = F.rpc.filter(x => x[0] === 'audit_note');
    ok(r.c === 200 && r.b.ok && W.sent.length === 1, '서버 함수 → 스크립트까지 이어서 1통', r);
    ok(p.subject === 'Invoice - FAKE HOTEL (2026/11/29 ~ 2026/12/05)' && p.reply === 'front@hotel.example' && !/u-1/.test(p.by), '제목 · 글 · 답장 주소는 서버가 정한 문구 · 설정으로', p.subject);
    ok(n.length === 1 && JSON.stringify(n[0][1]) === JSON.stringify({ p_act: 'invoice', p: { kind: 'invoice', room: 'main-1215', target: 'KRW', n: 150000, fmt: 'send' } }), '감사 기록 = 객실 · 통화 · 금액 · 결과만', n);
    ok(F.rpc[0][0] === 'guest_get', '보내기 전에 서버가 권한 판정');
    const r2 = await F.call(Q({ again: true })); ok(r2.b.ok && r2.b.dup && W.sent.length === 1, '[다시 확인]은 한 통 그대로'); ok(!F.err.join().includes('example'), '기록(console)에 주소 없음');
    const r3 = await F.call(Q({ id: id(2), subject: '내가 쓴 글', body: '내가 쓴 글' })); ok(r3.b.ok && !JSON.stringify(F.posts[2]).includes('내가 쓴 글'), '화면이 보낸 글은 쓰지 않음'); }
  { const F = fn({ deny: true, fetch: () => res('{"ok":true}') }), r = await F.call(Q()); ok(r.c === 403 && r.b.code === 'perm' && !F.posts.length, '공용 PIN · 권한 없는 계정은 서버가 거절(스크립트를 부르지 않음)', r); const r2 = await F.call(Q(), {}); ok(r2.c === 401 && !F.posts.length, '로그인 없으면 거절'); }
  { const F = fn({ env: { INVOICE_MAIL_URL: undefined }, fetch: () => res('{}') }), a = await F.call({ act: 'status' }), b = await F.call(Q()); ok(a.b.on === false && b.c === 503 && b.b.code === 'off' && !F.posts.length, '연결 전에는 꺼짐으로 답함'); ok((await fn({}).call({ act: 'status' })).b.on === true, '연결되면 켜짐'); }
  for (const [n, f] of [['답 없음', () => { throw new Error('timeout'); }], ['오류 쪽(HTML)', () => res('<html>err</html>')], ['모르는 답', () => res('{"ok":false,"code":"zzz"}')], ['null', () => res('null')]]) { const F = fn({ fetch: f }), r = await F.call(Q()); ok(r.b.code === 'unknown' && !r.b.ok && F.rpc.some(x => x[1].p && x[1].p.fmt === 'send-unknown'), `${n} → "확인하지 못함"(안 갔다고도 갔다고도 하지 않음)`, r); }
  { const F = fn({ fetch: () => res('{"ok":false,"code":"stuck"}') }); ok((await F.call(Q())).b.code === 'stuck', '보내다 멈춤 → stuck'); const G = fn({ fetch: () => res('{"ok":false,"code":"rate"}') }), r = await G.call(Q()); ok(r.b.code === 'rate' && /10분/.test(r.b.error) && !G.rpc.some(x => x[0] === 'audit_note'), '안 보낸 것이 확실하면 이유를 말함'); }
  { const F = fn({ fetch: () => res('{"ok":true}') }); const c = []; for (const x of [{ to: 'a@b.example,c@d.example' }, { to: 'a@b.example\r\nBcc:x@y.example' }, { pdf: 'AAAA' }, { pdf: 'JVBERi0' + 'A'.repeat(2100001) }, { n: -1 }, { n: 'x' }, { room: '../' }, { file: 'x.exe' }, { ci: 'x' }, { id: '1' }]) c.push((await F.call(Q(x))).c); ok(c.every(x => x === 400 || x === 413) && !F.posts.length, '모양이 틀린 값은 보내기 전에 거절', c); }
  // 화면과 같은 글
  const win = {}; vm.runInNewContext(rd('web/invoice.js'), { window: win, globalThis: win, OPS: {}, console }); const M = (win.OPS_INV || {}).MAILT;
  ok(M && ['en', 'ko'].every(l => ['', '2026/11/29 ~ 2026/12/05'].every(d => M[l].s('H', d) === globalThis.__T[l].s('H', d) && M[l].b('H', d) === globalThis.__T[l].b('H', d))), '메일 글: 화면(예비 Gmail 길)과 서버가 같음');
  // 미리보기에 보인 제목 · 글 = 서버가 실제로 보내는 제목 · 글(2027-01-01 미리보기) — 긴 이름 · 줄바꿈 · 날짜 없음까지
  for (const [n, name, ci, co] of [['보통', 'FAKE HOTEL', '2026-11-29', '2026-12-05'], ['긴 이름', 'H'.repeat(118), '2026-11-29', '2026-12-05'], ['줄바꿈 · 빈칸', '  FAKE\nHOTEL ', '2026-11-29', '2026-12-05'], ['날짜 없음', 'FAKE', '', '']]) for (const lang of ['en', 'ko']) {
    const F = fn({ inv: { name, email: '' }, fetch: () => res('{"ok":true}') }); await F.call(Q({ lang, ci, co })); const s = F.posts[0] || {}, v = win.OPS_INV.mailOf(lang, name, ci ? ci.replace(/-/g, '/') + ' ~ ' + co.replace(/-/g, '/') : ''); ok(s.subject === v.subject && s.body === v.body, `미리보기 글 = 보낸 글(${n} · ${lang})`, [s.subject, v.subject]); }
  console.log(bad ? `실패 ${bad}` : '모두 통과'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
