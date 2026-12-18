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

// 결정 236 = 다: 날짜 칸이 다를 때 내용으로 확인(가짜 방 20개)
{
  const ids = Array.from({ length: 20 }, (_, i) => 'main-' + (101 + i));
  const resv = {}, sheet = {}, copy = {};
  ids.forEach((id, i) => { resv[id] = { clean: i < 8 ? '객실청소' : i < 16 ? '재실청소' : '전체재실' }; sheet[id] = i < 8 ? '객실청소' : '재실청소'; copy[id] = i < 12 ? '재실청소' : '객실청소'; });
  sheet[ids[0]] = '준비완료';   // 198: 예약표 객실청소와 같은 묶음(12/14 실제 청소표 35실)
  let m = C.contentMatch(sheet, resv);
  ok(m.n === 20 && m.same === 20 && m.rate === 1, '내용 비교: 재실 ↔ 전체 · 준비완료 ↔ 객실청소는 같은 묶음 → 20/20');
  const dc = C.checkDate({ date: { main: '2026-12-08', annex: '2026-12-07' } }, '2026-12-08');
  const fresh = { last_ok_at: new Date(now - 600e3).toISOString(), hold_at: null };
  let j = C.judgeDateDiff(dc, m, fresh, now);
  ok(j.ok && j.warn === 'datewarn' && /날짜 칸을 고쳐/.test(j.msg), '날짜 칸만 틀리고 내용이 오늘 예약과 맞음 → 반영 + 경고');
  m = C.contentMatch(copy, resv);
  j = C.judgeDateDiff(dc, m, fresh, now);
  ok(!j.ok && j.code === 'copied' && /오늘 예약과 다릅니다/.test(j.msg), '내용이 많이 다름(어제 복사본) → 멈춤 "청소표 내용이 오늘 예약과 다릅니다": ' + Math.round(m.rate * 100) + '%');
  const s17 = Object.assign({}, sheet); ids.slice(0, 3).forEach(id => { s17[id] = '재실청소'; });   // 3/20 다름 = 85%
  ok(C.judgeDateDiff(dc, C.contentMatch(s17, resv), fresh, now).ok, '기준 85% 딱 → 반영');
  const s16 = Object.assign({}, sheet); ids.slice(0, 4).forEach(id => { s16[id] = '재실청소'; });   // 80%
  ok(!C.judgeDateDiff(dc, C.contentMatch(s16, resv), fresh, now).ok, '80% → 멈춤');
  ok(C.judgeDateDiff(dc, C.contentMatch(sheet, resv), { last_ok_at: fresh.last_ok_at, hold_at: new Date(now).toISOString() }, now).code === 'datediff', '예약표 보류 중(결정 92) → 내용 확인 안 하고 지금처럼 멈춤');
  ok(C.judgeDateDiff(dc, C.contentMatch(sheet, resv), { last_ok_at: new Date(now - 3 * 3600e3).toISOString() }, now).code === 'datediff', '예약표 마지막 성공 3시간 전 → 멈춤');
  ok(C.judgeDateDiff(dc, C.contentMatch(sheet, {}), fresh, now).code === 'datediff', '그날 예약표 방 자료 없음 → 멈춤');
  ok(C.judgeDateDiff(dc, null, fresh, now).code === 'datediff', '자료 읽기 실패 → 멈춤');
}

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

// 0060(결정 194): 메모 있음 표시 — 새로 생기면 set(값 1), 없어지면 del, 그대로면 아무것도 안 보냄. 담당 되돌림과 무관
{ const m1 = Object.assign(P({ 'main-206': '재실청소' }, {}, {}), { memoFlag: { 'main-206': 1 } });
  const e1 = C.diff(null, m1), e2 = C.diff(e1.seen, m1), e3 = C.diff(e1.seen, Object.assign(P({ 'main-206': '재실청소' }, {}, {}), { memoFlag: {} }));
  ok(e1.set.memoFlag['main-206'] === 1 && e2.changed === 0 && e3.del.memoFlag.includes('main-206') && e3.changes[0].fields.join() === 'memoFlag' && !e3.revert.length,
     '메모 있음: 생기면 1 · 그대로면 안 보냄 · 없어지면 지움(담당 되돌림 없음)');
  const legacy = {}; Object.keys(e1.seen).forEach(k => { legacy[k] = Object.assign({}, e1.seen[k]); delete legacy[k].m; });
  ok(C.diff(legacy, m1).set.memoFlag['main-206'] === 1 && C.diff(legacy, m1).changes[0].fields.join() === 'memoFlag', '0060 전 지문(m 없음)과 비교하면 메모 있는 방만 한 번 보냄');
  ok(!JSON.stringify(e1).includes('메모'), '메모 있음 묶음에 글 없음(1뿐)'); }

// DB에 넘길 묶음: 허용 칸만(0041 clean_sheet_keys_ok와 같은 모양)
const pay = C.applyPayload(d2, { date: '2026-12-08', fileId: 'F', fileName: '1208 청소표', modified: 'm', ms: 5, why: 'cron' });
ok(Object.keys(pay.set).sort().join() === 'assign,cleanSheet,cleanType,memoFlag,requests' && Object.keys(pay.del).sort().join() === 'assign,cleanSheet,cleanType,memoFlag,requests'
   && Object.values(pay.set.requests).every(v => Object.keys(v).sort().join() === 'from,to') && Object.keys(pay.set.assign).every(k => /^[A-Za-z0-9_]{1,30}-\d{3,4}$/.test(k)),
   '묶음 모양: set · del은 다섯 칸만(cleanType = 0051 · memoFlag = 0060) · 요청은 from/to만 · 객실 id 모양(DB 검사와 같음)');
ok(pay.changes.every(c => Object.keys(c).sort().join() === 'fields,room'), '바뀐 방 목록은 방 · 칸 이름만(값 없음)');

console.log(fail ? '구글 청소표 연동 판단: 실패 ' + fail : '구글 청소표 연동 판단: 통과');
process.exit(fail ? 1 : 0);
