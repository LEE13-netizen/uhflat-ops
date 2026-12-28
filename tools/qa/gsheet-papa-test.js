// PAPA 밴 수요조사 → OPS(결정 545) — Code.gs papaTick_ · papaDry를 가짜 구글 · 가짜 서버로, 줄 해석은 진짜 papa-core로 돌린다. 값은 모두 가짜.
//   확인: 읽지 않기로 한 칸(브랜드 · 결제방식 뒤)은 부르지 않음 · 서초 줄만 보냄 · 1시간에 1번 · 그대로면 읽지 않음 · 머리글이 다르면 줄을 보내지 않음 · 실패해도 청소표는 그대로 · 구글 쓰기 0 · 기록에 값 없음
//   사용: node tools/qa/gsheet-papa-test.js <저장소>
const fs = require('fs'), path = require('path'), ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const src = fs.readFileSync(path.join(ROOT, 'tools/gsheet-push/Code.gs'), 'utf8'), CORE = require(path.join(ROOT, 'supabase/functions/_shared/papa-core.js'));
let fail = 0; const ok = (c, m, x) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m + (!c && x !== undefined ? ' — ' + JSON.stringify(x) : '')); if (!c) fail++; };
const K = s => Date.parse(s + '+09:00'), H = ['N', '탑승자명', '브랜드', '지점', '숙박호수', '종류', '공항', '승하차 시간', '출/도', '항공편명', '연락처', '예약일시', '탑승일시', '리드타임', '탑승 인원', '러기지\n수량', '금액', '결제방식', '결제 완료 여부', '승인요청', '배차여부', '예약 경로', 'Remark1', 'Remark2'];
const line = (n, name, br, room) => [n, name, '브랜드X', br, room, '샌딩', '인천', 0.375, '출발', 'ZZ101', '01099990000', 46380, 46384, 4, 2, '3개', 77000, '비밀결제', '비밀완료', '비밀승인', 'PAPA', '비밀경로', '비밀비고', ''];
const sheet = () => [[], [], [], [], [], [], [], [], H.slice(), line(1, '가짜하나', '4_더 서초(본관)', '1203'), line(2, '남의손님', '1_다른 지점', '302'), line(3, '가짜둘', '8_더 서초(별관)', '신관 507'), []];
function world(o) {
  o = Object.assign({ now: '2026-12-29T09:02:00', on: 'prod' }, o);
  const W = { o, now: K(o.now), rows: sheet(), mod: 'm1', log: [], google: [], ops: [], props: { SYNC_SECRET: 's'.repeat(64), OPS_TARGETS: 'prod', PAPA_FILE: 'PF', PAPA_TARGETS: o.on, CS_QUEUE: '', CS_QVER: 'c3', USE24_ON: '1' } };
  const res = (c, b) => ({ getResponseCode: () => c, getContentText: () => JSON.stringify(b || {}) }), col = L => L.charCodeAt(0) - 66;
  const env = { PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in W.props ? W.props[k] : null), setProperty: (k, v) => { W.props[k] = String(v); } }) }, CacheService: { getScriptCache: () => ({ get: () => '-', put() {} }) }, LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) }, ScriptApp: { getOAuthToken: () => 'g' }, Utilities: {}, console: { log: x => W.log.push(String(x)), error: x => W.log.push(String(x)) },
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [W.now])); } static now() { return W.now; } },
    UrlFetchApp: { fetch: (url, q) => { q = q || {}; W.now += 500; const du = decodeURIComponent(url);
      if (/gsheet-papa/.test(url)) { const b = JSON.parse(q.payload); W.ops.push(Object.assign({ to: /vtlz/.test(url) ? 'prod' : 'staging' }, b)); if (o.server) return o.server(b, res); return res(200, b.step === 'put' ? (CORE.headOk(b.head) ? { status: 'ok', new: b.rows.length } : { status: 'fail', code: 'header' }) : b.step === 'same' ? { status: 'nochange' } : { status: 'fail', code: b.code }); }
      if (/supabase\.co/.test(url)) { if (o.clean) throw new Error('청소표 서버 오류'); return res(200, { status: 'nochange', q: 'x', fields: 'y' }); }
      W.google.push((q.method || 'get') + ' ' + du); if (o.deny && /files\/PF|spreadsheets/.test(url)) return res(o.deny, {});
      if (/drive\/v3\/files\/PF\?/.test(url)) return res(200, { modifiedTime: W.mod });
      if (/drive\/v3\/files\?/.test(url)) return res(200, { files: /PAPA/.test(du) ? o.found || [{ id: 'PF', name: 'PAPA 밴 수요조사', parents: [] }] : [] });
      if (/spreadsheets\/PF\/values:batchGet/.test(url)) return res(200, { valueRanges: [...du.matchAll(/ranges='픽업\/샌딩'!([A-Z])1:([A-Z])/g)].map(m => { const v = W.rows.map(r => r.slice(col(m[1]), col(m[2]) + 1)); while (v.length && !v[v.length - 1].length) v.pop(); return { values: v }; }) });
      return res(200, {}); } } };
  Object.assign(W, new Function(...Object.keys(env), src + '\nreturn { sync, papaTick_, papaDry, papaTestOnce, papaOn, papaOff, papaTo_, status, use24_, PAPA_HEAD, PAPA_RANGES };')(...Object.values(env)));
  W.tick = min => { if (min) W.now += min * 6e4; W.ops.length = 0; W.google.length = 0; W.papaTick_(0); return W; };
  return W;
}
const steps = W => W.ops.map(b => b.to + ':' + b.step + (b.code ? '(' + b.code + ')' : '')).join();
let W = world();
ok(W.PAPA_HEAD.join() === CORE.HEAD.join(), '머리글 17칸이 서버(papa-core HEAD)와 같음');
W.tick(); const p = W.ops[0];
ok(steps(W) === 'prod:put' && p.modified === 'm1' && p.rows.length === 2 && p.rows.every(r => r.length === 17), '서초 두 줄만 17칸으로 보냄(다른 지점 줄 없음)', p);
ok(!/남의손님|브랜드X|비밀/.test(JSON.stringify(p)) && W.google.every(g => !/![A-Z]1:[ST-U]|!D|!W|!S|!T|!U/.test(g)), '브랜드 · 결제방식 뒤 칸 · 다른 지점은 부르지도 보내지도 않음', W.google);
const P2 = CORE.parse(p.rows, '2026-12-29');
ok(P2.length === 2 && P2[0].n === 1 && P2[0].rooms[0] === 'main-1203' && P2[0].time === '09:00' && P2[0].amount === '77,000' && P2[0].car === 'papa' && P2[1].rooms[0] === 'annex-507', '보낸 줄이 서버 해석에서 제자리로 읽힘(호수 · 시각 · 금액 · 배차)', P2);
ok(W.google.every(g => /^get /.test(g)), '구글에는 읽기만');
let extra = 0; const to7 = () => { const k = W.now + 2 * 36e5; return ((Math.floor(k / 864e5) + 1) * 864e5 - k) / 6e4; };
while (to7() > 6) { W.tick(5); extra += W.ops.length + W.google.length; } ok(!extra, '하루 1번: 다음 날 07시 전까지 5분마다 깨어나도 아무것도 부르지 않음', extra);
W.tick(to7()); ok(steps(W) === 'prod:same' && W.google.length === 1 && new Date(W.now + 9 * 36e5).getUTCHours() === 7, '다음 날 07시: 그대로면 수정 시각만 보고 읽지 않음', [steps(W), W.google, new Date(W.now + 9 * 36e5).toISOString()]);
W.papaOn(); W.tick(5); ok(steps(W) === 'prod:put', 'papaOn을 다시 누르면 그날 바로 다시 읽음', steps(W));
W.mod = 'm2'; W.rows.splice(9, 0, line(9, '가짜셋', '4_더 서초(본관)', '1510')); W.tick(to7()); ok(steps(W) === 'prod:put' && W.ops[0].rows.length === 3, '바뀌면 다시 읽어 보냄');
W.mod = 'm3'; W.rows[8][11] = '예약 일자'; W.tick(to7()); ok(steps(W) === 'prod:fail(header)' && !/가짜/.test(JSON.stringify(W.ops)), '머리글이 바뀌면 줄은 보내지 않고 알림만', W.ops);
W.rows[8] = H.slice(); W.tick(16); ok(steps(W) === 'prod:put', '고쳐지면 15분 뒤 저절로 다시');
W = world(); W.rows[8].splice(3, 0, '새 칸'); W.tick(); ok(steps(W) === 'prod:fail(header)', '칸이 하나 끼어들면 멈춤');
W = world({ now: '2026-12-29T03:00:00' }); W.tick(); ok(!W.ops.length && !W.google.length, '새벽(0~7시)에는 쉼');
W = world({ on: '' }); W.tick(); ok(!W.ops.length && !W.google.length && !W.papaTo_().length, '켜기 전에는 아무 일도 하지 않음');
W = world({ deny: 403 }); W.tick(); ok(steps(W) === 'prod:fail(gperm)', '보기 권한이 없으면 까닭을 알림'); W.tick(5); ok(!W.ops.length, '실패 뒤 15분은 기다림');
W = world({ deny: 503 }); W.tick(); ok(steps(W) === 'prod:fail(gapi)', '구글 오류도 알림');
W = world({ server: (b, res) => res(500, {}) }); W.tick(); ok(!JSON.parse(W.props.PAPA_DONE || '{}').prod, '서버가 못 받으면 "보냄"으로 적지 않음'); W.o.server = null; W.tick(16); ok(steps(W) === 'prod:put', '다음에 다시 보냄');
W = world(); W.props.USE24_papa = JSON.stringify({ [Math.floor(W.now / 36e5)]: 3.1 * 6e4 }); W.tick(); ok(steps(W) === 'prod:fail(budget)' && !W.google.length, '하루 3분을 넘기면 쉬고 까닭만'); W = world(); W.props.PAPA_OK = String(W.now - 36e5); W.props.USE24_resv = JSON.stringify({ [Math.floor(W.now / 36e5)]: 83.2 * 6e4 }); W.tick(); ok(!W.ops.length && !W.google.length && /한도/.test(W.props.PAPA_LAST), '한도 1분 앞(예약표가 느려지기 시작하는 때)부터 PAPA가 먼저 쉼 · 방금 읽었으면 화면에 멈춤으로 알리지 않음', [steps(W), W.props.PAPA_LAST]);
W = world(); W.props.USE24_resv = JSON.stringify({ [Math.floor(W.now / 36e5)]: 84 * 6e4 }); W.tick(); ok(steps(W) === 'prod:fail(budget)' && !W.google.length, '전체 한도에 닿으면 쉼');
W = world(); W.sync(); ok(steps(W) === 'prod:put' && W.use24_('papa') > 0 && /prod:nochange/.test(W.props.LAST), '5분 실행: 청소표가 끝난 뒤 이어서 · 시간은 따로 셈', [steps(W), W.props.LAST]);
W = world({ server: () => { throw new Error('x'); } }); W.sync(); ok(/prod:nochange/.test(W.props.LAST) && /오류/.test(W.props.PAPA_LAST), 'PAPA 오류는 청소표에 영향 없음', [W.props.LAST, W.props.PAPA_LAST]);
W = world({ clean: 1 }); let threw = 0; try { W.sync(); } catch (e) { threw = 1; } ok(threw && steps(W) === 'prod:put', '청소표가 실패해도 PAPA는 돌고, 청소표 실패는 그대로 드러남');
W = world({ on: '' }); delete W.props.PAPA_FILE; W.papaOn(); ok(!W.papaTo_().length, '파일을 찾기 전에는 켜지지 않음'); W.papaDry(); ok(/전체 3줄 중 서초 2줄/.test(W.log.join()) && W.props.PAPA_FILE === 'PF' && !W.ops.length, 'papaDry: 이름으로 찾음 · 건수만 · 보내지 않음', W.log); W.papaOn(); W.status(); ok(/PAPA\(prod\)/.test(W.log.join()), 'papaOn · status 한 줄');
W.papaOff(); W.tick(); ok(!W.ops.length, 'papaOff');
W.log.length = 0; W.papaTestOnce(); ok(steps(W) === 'staging:put' && W.ops[0].rows.every(r => /^시험\d+$/.test(r[1]) && r[9] === '' && r[15] === '') && !/가짜|0109999|77000/.test(JSON.stringify(W.ops)) && /받음/.test(W.log.join()) && !W.papaTo_().length, 'papaTestOnce: 시험 DB로만 1번 · 성함 · 연락처 · 금액은 가림 · 건수만 적음 · 켜지지 않음', [W.ops, W.log]);
const L = W.log.join(); ok(!/가짜|0109999|77000|1203|PF/.test(L), '기록에 값 · 파일 번호 없음', L);
W = world({ on: '', found: [{ id: 'A' }, { id: 'B' }] }); delete W.props.PAPA_FILE; W.papaDry(); ok(/2개 찾음/.test(W.log.join()) && !W.props.PAPA_FILE, '같은 이름이 둘이면 고르지 않음');
console.log(fail ? 'SOME FAIL' : 'ALL PASS'); process.exit(fail ? 1 : 0);
