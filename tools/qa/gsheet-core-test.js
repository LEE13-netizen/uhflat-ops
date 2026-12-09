// 구글 청소표 연동(0041) 서버 함수의 판단 부분 시험 — supabase/functions/_shared/clean-sync-core.js
//   ① 서버용 해석 코드 사본(_shared/seocho-ct.js · rooms.js)이 화면 원본(js/)과 글자까지 같은가(파서 한 벌)
//   ② 오늘 파일 고르기 · 날짜 확인 · 직전 청소표와 방별 비교(결정 33 되돌림 후보) · DB에 넘길 묶음 모양
// 가짜 자료만. 실행: node gsheet-core-test.js <저장소 뿌리> (xlsx가 있는 폴더에서, run-all 4-00)
const fs = require('fs');
const XLSX = require('xlsx'); global.XLSX = XLSX; global.window = global;
const ROOT = process.argv[2];
const C = require(ROOT + '/supabase/functions/_shared/clean-sync-core.js');
let fail = 0;
const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) fail++; };

// ① 사본 = 원본
['seocho-ct.js', 'rooms.js'].forEach(f => ok(fs.readFileSync(ROOT + '/js/' + f, 'utf8') === fs.readFileSync(ROOT + '/supabase/functions/_shared/' + f, 'utf8'),
  '서버용 사본 _shared/' + f + ' = js/' + f + ' (다르면: cp js/' + f + ' supabase/functions/_shared/)'));

// ② 오늘 파일 고르기 — 한국 시간 2026-12-08
const at = (iso, hh) => Date.parse(iso + 'T' + String(hh).padStart(2, '0') + ':30:00+09:00');
const F = (id, name, created) => ({ id, name, createdTime: new Date(created).toISOString(), modifiedTime: new Date(created).toISOString(), parents: ['M'] });
const now = at('2026-12-08', 10);
const q = C.driveQuery(now);
ok(q.includes("name = '1208 청소표'") && q.includes("name = '1207 청소표'") && q.includes('trashed = false'), '검색어: 오늘 · 어제 이름, 휴지통 제외');
let r = C.pickFile([F('a', '1208 청소표', now - 9 * 3600e3), F('b', '1207 청소표', now - 33 * 3600e3), F('c', '1208 청소표의 사본', now)], now);
ok(r.ok && r.file.id === 'a' && r.date === '2026-12-08', '오늘 파일을 고름(사본 이름은 무시)');
r = C.pickFile([F('a', '1208 청소표', now - 3600e3), F('d', '1208 청소표', now - 1800e3)], now);
ok(!r.ok && r.code === 'dup', '같은 이름 2개 → 멈춤(추측하지 않음)');
r = C.pickFile([F('b', '1207 청소표', now - 33 * 3600e3)], at('2026-12-08', 1));
ok(r.ok && r.file.id === 'b' && r.date === '2026-12-07' && r.early, '01시: 오늘 파일이 아직 없으면 어제 파일을 계속 읽음');
r = C.pickFile([F('b', '1207 청소표', now - 33 * 3600e3)], at('2026-12-08', 3));
ok(!r.ok && r.code === 'nofile' && /1208 청소표/.test(r.msg), '03시: 오늘 파일이 없으면 경고(어제 파일로 오늘을 채우지 않음)');
r = C.pickFile([F('x', '1208 청소표', now - 400 * 864e5)], now);
ok(!r.ok && r.code === 'nofile', '만든 지 3일 넘은 같은 이름(작년 파일)은 보지 않음');
ok(C.pickFile([F('y', '1231 청소표', Date.parse('2026-12-31T08:00:00+09:00'))], Date.parse('2027-01-01T00:20:00+09:00')).date === '2026-12-31', '해 바뀜: 1월 1일 00시대는 12월 31일 파일');

// 날짜 확인
ok(C.checkDate({ date: { main: '2026-12-08', annex: '2026-12-08' } }, '2026-12-08').ok, '날짜 칸 = 파일 이름 날짜 → 통과');
r = C.checkDate({ date: { main: '2026-12-08', annex: '2026-12-07' } }, '2026-12-08');
ok(!r.ok && r.code === 'datediff', '신관 날짜 칸을 안 바꿈 → 저장 안 함');
ok(C.checkDate({ date: {} }, '2026-12-08').code === 'nodate', '날짜 칸 없음 → 저장 안 함');

// 방별 비교
const P = (cs, as, rq) => ({ date: '2026-12-08', cleanSheet: cs, assign: as, requests: rq });
const p1 = P({ 'main-206': '객실청소', 'main-208': '재실청소' }, { 'main-206': '김가짜', 'main-208': '박가짜' }, { 'main-208': { from: '11:00', to: '13:00' } });
const d1 = C.diff(null, p1);
ok(d1.changed === 2 && d1.revert.length === 0 && d1.set.assign['main-208'] === '박가짜' && d1.set.requests['main-208'].from === '11:00', '그 날짜 첫 반영: 모든 방 저장 · 되돌림 없음(바뀐 것으로 보지 않음)');
ok(!JSON.stringify(d1.seen).includes('가짜') && !JSON.stringify(d1.seen).includes('11:00'), '지문(seen)에는 이름 · 시간대 값이 없음');
ok(C.diff(d1.seen, p1).changed === 0, '같은 청소표 다시 읽음 → 바뀐 방 0(저장 안 함)');
const p2 = P({ 'main-206': '객실청소' }, { 'main-206': '이가짜' }, {});
const d2 = C.diff(d1.seen, p2);
ok(d2.changed === 2 && JSON.stringify(d2.revert) === '["main-206"]' && d2.set.assign['main-206'] === '이가짜', '206 담당이 바뀜 → 그 방만 되돌림 후보(결정 33 · Q2 = 가)');
ok(d2.del.cleanSheet.includes('main-208') && d2.del.assign.includes('main-208') && d2.del.requests.includes('main-208') && !d2.revert.includes('main-208'), '208이 청소표에서 빠짐 → 세 칸 지움, 되돌림 아님');
const p3 = P({ 'main-206': '객실청소' }, { 'main-206': '이가짜' }, { 'main-206': { from: '14:00', to: '16:00' } });
const d3 = C.diff(C.diff(d1.seen, p2).seen, p3);
ok(d3.changed === 1 && d3.revert.length === 0 && d3.changes[0].fields.join() === 'requests', '요청 시간만 바뀜 → 담당 되돌림 없음');

// DB에 넘길 묶음: 허용 칸만(0041 clean_sheet_keys_ok와 같은 모양)
const pay = C.applyPayload(d2, { date: '2026-12-08', fileId: 'F', fileName: '1208 청소표', modified: 'm', ms: 5, why: 'cron' });
ok(Object.keys(pay.set).sort().join() === 'assign,cleanSheet,cleanType,requests' && Object.keys(pay.del).sort().join() === 'assign,cleanSheet,cleanType,requests'
   && Object.values(pay.set.requests).every(v => Object.keys(v).sort().join() === 'from,to') && Object.keys(pay.set.assign).every(k => /^[A-Za-z0-9_]{1,30}-\d{3,4}$/.test(k)),
   '묶음 모양: set · del은 네 칸만(cleanType = 0051) · 요청은 from/to만 · 객실 id 모양(DB 검사와 같음)');
ok(pay.changes.every(c => Object.keys(c).sort().join() === 'fields,room'), '바뀐 방 목록은 방 · 칸 이름만(값 없음)');

console.log(fail ? '구글 청소표 연동 판단: 실패 ' + fail : '구글 청소표 연동 판단: 통과');
process.exit(fail ? 1 : 0);
