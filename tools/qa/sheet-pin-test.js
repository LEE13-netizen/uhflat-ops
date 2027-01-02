// 시트 파일을 이름이 아니라 번호로 따르기(대표 결정 637 = 가, docs/시트연동-파일찾기-637.md) — 가짜 구글 · 가짜 OPS, 지어낸 자료만. 실행: node tools/qa/sheet-pin-test.js <저장소>
//   막을 것: ① 이름이 바뀌면 끊김 ② 다른 지점 · 복사본 · 멈춘 새해 파일을 말없이 읽음 ③ 예약표 · 정산 · 연락처가 서로 다른 파일을 봄 ④ 두 탭이 섞임 ⑤ 알림 없이 멈춤
//   끝에 일부러 고장 낸 코드로 같은 무작위 시험을 돌려, 고장을 잡는지도 본다. 시각은 모두 정해 둔 값(기기 시계를 쓰지 않음)
const fs = require('fs'), path = require('path'), X = require('./sheet-world.js'), { ROOT, rd, CORE, at, world, puts, NAME, nos, OLD, NEW, A, Bf, NOW, nightSum, norm, SRC } = X;
const CL = require(ROOT + '/supabase/functions/_shared/clean-sync-core.js'), ROOMS = OPS.Rooms;
let fail = 0, n = 0; const ok = (c, m, x) => { n++; console.log((c ? '[PASS] ' : '[FAIL] ') + m + (c || x === undefined ? '' : ' — ' + JSON.stringify(x).slice(0, 400))); if (!c) fail++; };
const t = (m, f) => { try { f(); } catch (e) { ok(false, m + ' — 오류 ' + (e && e.stack || JSON.stringify(e)).slice(0, 500)); } };
const PROP = { buildings: [{ id: 'main', name: '본관' }, { id: 'annex', name: '신관' }], rooms: Object.fromEntries(nos.flatMap(x => [['main-' + x, {}], ['annex-' + x, {}]])) };
const other = () => Object.fromEntries(Array.from({ length: 20 }, (_, i) => [String(301 + i), [['2026-12-30', 5, 777000, '19000' + (20000 + i)]]]));
const O = o => A(Object.assign({ id: 'O', name: '02. 2026 [다른지점] 예약표', m: '2027-01-02T02:00:00.000Z', tabs: { '2026(본관)': other(), '2026(신관)': other() }, misc: {} }, o));
// 세 길을 한 번에: 예약표 연동 → (서버가 준 번호를 받은 뒤) 정산 · 청소표 연락처
function all(files, o) {
  const w = world(files, NOW, Object.assign({ book: 2026, sv: { file_id: 'A' }, prop: PROP }, o)); w.props.RESV_RUN = '0'; w.syncResv();
  const r = { w, use: w.props.BOOK_FILE, resv: w.applied ? w.applied.file.id : '-', rf: w.ops.filter(x => x.b.step === 'fail').map(x => x.b.code).join(), odd: w.applied && w.applied.odd };
  w.ops.length = 0; w.google.length = 0; w.syncSettleNow(); r.set = [...new Set(w.google.map(u => (/spreadsheets\/([^/?]+)/.exec(u) || [])[1]).filter(Boolean))].join() || '-'; r.puts = puts(w); r.sf = w.ops.filter(x => x.b.step === 'fail').map(x => x.b.code).join();
  w.google.length = 0; try { r.ct = w.resvStays_('2027-01-02', 's'); } catch (e) { r.ct = null; r.cf = e.gfail || String(e.message); } r.cid = [...new Set(w.google.map(u => (/spreadsheets\/([^/?]+)/.exec(u) || [])[1]).filter(Boolean))].join() || '-';
  return r; }
const BASE = all([A()]), same = r => r.puts.length === BASE.puts.length && r.puts.every(p => { const q = BASE.puts.find(x => x.ym === p.ym && x.bld === p.bld); return q && norm(q.payload) === norm(p.payload); }) && JSON.stringify(r.w.applied.stays) === JSON.stringify(BASE.w.applied.stays) && JSON.stringify(r.ct) === JSON.stringify(BASE.ct);

t('이름', () => {
  ok(BASE.resv === 'A' && BASE.use === 'A' && BASE.puts.length === 6 && BASE.cid === 'A', '기준: 서버가 준 번호를 정산 · 연락처가 받아 씀');
  for (const nm of ['01. 2027 [가짜] 예약표', '01. 2026 [가짜] 예약표 ', '01. 2026 [가짜] 예약표(최종)', '2026 [가짜] 예약표', '01. 2026~2027 [가짜] 예약표', '[가짜] 27년 예약표', '01. 2026 [가짜] 예약표'.normalize('NFD'), '01. 2026 [가짜] 예약표 사본'])
    { const r = all([A({ name: nm })]); ok(r.resv === 'A' && r.set === 'A' && r.cid === 'A' && same(r) && !r.rf && !r.sf, '이름을 「' + nm + '」로 바꿔도 셋 다 같은 파일 · 결과가 글자까지 같음', [r.resv, r.set, r.cid, r.rf, r.sf]); }
  let r = all([O(), Bf(), A({ name: NAME(2027) }), A({ id: 'C', m: '2027-01-02T03:00:00.000Z' })]);
  ok(r.resv === 'A' && r.set === 'A' && r.cid === 'A' && same(r), '이름이 2027로 바뀌고 본사 2027 파일 · 다른 지점 · 같은 이름 복사본이 더 최근에 고쳐져도 쓰던 파일 그대로');
  r = all([A(), A({ id: 'X', name: '01. 2026 [가짜] 예약표', m: '2027-01-02T04:00:00.000Z' }), A({ id: 'X2', name: '테트리스 실험 01. 2026 [가짜] 예약표', m: '2027-01-02T05:00:00.000Z' })]);
  ok(r.resv === 'A' && r.set === 'A' && r.cid === 'A', '내용이 똑같은 실험 사본(595)이 더 최근에 바뀌어도 진짜로 보지 않음');
});
t('사라짐', () => {
  const r = all([O(), A({ id: 'C' }), Bf()]);
  ok(r.resv === '-' && r.set === '-' && !r.puts.length && r.cid === '-', '쓰던 파일이 목록에 없음: 셋 다 아무것도 읽지 않음', [r.resv, r.set, r.sf, r.use]);
  const w = world([A()], NOW, { book: 2026, sv: { file_id: 'A' }, prop: PROP }); w.syncResv(); w.files = [O(), A({ id: 'C' })]; w.ops.length = 0; w.google.length = 0; w.syncSettleNow();
  ok(!puts(w).length && w.ops.some(x => x.b.code === 'nofile') && !w.google.some(u => /spreadsheets/.test(u)) && w.resvStays_('2027-01-02', 's') === null, '번호를 받은 뒤 파일이 사라짐: 정산은 까닭을 알리고 멈춤 · 연락처는 빈칸(다른 파일을 열지 않음)');
  const p = CORE.pickFile([{ id: 'C', name: NAME(2026), modifiedTime: 'x' }], at(NOW), 2026, 'A'); ok(p.code === 'gone' && /저절로 바꾸지 않았습니다/.test(p.msg), '화면 글: 쓰던 예약표가 보이지 않음 + 다른 파일로 바꾸지 않음');
});
t('같은 폴더의 복사본(2027-01-01 실제로 생긴 꼴)', () => {   // 탭 · 호수 · 예약이 모두 같아 내용 확인은 통과한다 → 번호로만 막을 수 있다
  const cp = o => A(Object.assign({ id: 'G', name: 'ㅁㅁㅁㅁㅁㅁㅁ', m: '2027-01-02T02:57:00.000Z' }, o)), cb = A({ id: 'K', name: '01. 2026 [가짜] 예약표  - 복사본', m: '2027-01-02T02:58:00.000Z' });
  let r = all([cp(), cb, A()]); ok(r.resv === 'A' && r.set === 'A' && r.cid === 'A' && same(r) && !r.rf && !r.sf, '뜻 없는 이름의 복사본이 방금 고쳐졌어도 쓰던 파일 그대로', [r.resv, r.set, r.cid]);
  r = all([cp(), cb]); ok(r.resv === '-' && r.set === '-' && !r.puts.length && r.cid === '-', '쓰던 파일이 사라지고 복사본만 남음: 저절로 넘어가지 않고 셋 다 멈춤', [r.resv, r.set, r.cid]);
  r = all([cp(), cb], { sv: { file_id: '' } }); ok(r.resv === '-' && !r.puts.length, '기억한 번호가 없을 때도 복사본은 고르지 않음', [r.resv, r.puts.length]);
});
t('예약표 탭과 비슷한 이름', () => {   // 보이는 요금표 탭 · 숨겨 둔 사본 탭(누가 숨김을 풀 수 있음) — 이름으로도 걸러야 한다
  const like = { '2026년 객실요금표 본관(가짜연동)': NEW(), '2027년 객실요금표 본관': NEW(), '2027년 객실요금표 신관': NEW(), '2026(신관)의 사본': NEW(), '2026(신관) 10월 전 삭제됨': NEW(), '사본 2026(본관)': NEW() };
  let r = all([A({ tabs: Object.assign({}, like, { '2026(본관)': OLD(), '2026(신관)': OLD() }) })]); ok(same(r) && !r.rf && !r.sf, '요금표 · 사본 · 삭제됨 탭이 모두 보여도 예약표 탭 둘만 읽음(결과 같음)', [r.rf, r.sf]);
  r = all([A({ tabs: like })]); ok(r.resv === '-' && r.rf === 'head' && !r.puts.length, '예약표 탭이 없고 비슷한 이름만 있으면 읽지 않고 알림', [r.rf, r.sf]);
});
t('이름에서 「예약표」가 빠짐', () => {   // 구글 검색에는 안 나오지만 번호로 직접 물어 계속 읽는다
  const w = world([A({ name: '2027 객실 현황' }), Bf()], NOW, { book: 2026, sv: { file_id: 'A' }, prop: PROP }), step = () => { w.props.RESV_RUN = '0'; w.props.RESV_DUE = '0'; w.props.RESV_READ_AT = '0'; w.now += 6 * 60e3; w.syncResv(); };
  step(); const first = !w.applied && w.props.BOOK_FILE === 'A'; step(); ok(first && w.applied && w.applied.file.id === 'A', '처음 한 번은 번호를 받고, 5분 뒤 다음 실행부터 번호로 찾아 계속 읽음', [first, w.props.BOOK_FILE]);
  w.syncSettleNow(); ok(puts(w).length === 6 && w.resvStays_('2027-01-02', 's'), '정산 · 청소표 연락처도 계속');
  w.files[0].trash = true; w.applied = null; w.ops.length = 0; step(); ok(!w.applied && w.ops.some(x => x.b.step === 'file' && !x.b.files.some(f => f.id === 'A')), '휴지통에 들어가면 읽지 않음(서버가 「보이지 않음」)');
  w.files[0].trash = false; w.driveErr = 503; w.ops.length = 0; step(); ok(!w.applied && w.ops.some(x => x.b.step === 'fail' && x.b.code === 'gapi') && !w.ops.some(x => x.b.step === 'file'), '구글이 잠깐 아프면 「사라짐」이 아니라 구글 오류로 알림');
});
t('후보 살펴보기(C에서 씀)', () => {
  const w = world([Bf()], NOW, { book: 2026, sv: { file_id: 'A' }, prop: PROP, peek: { id: 'B', modifiedTime: 'm' } }); w.syncResv(); const s = JSON.stringify(w.peeked || {});
  ok(w.peeked && w.peeked.id === 'B' && Object.keys(w.peeked.rooms.main).length === 20 && w.peeked.rooms.main['501'][0].length === 2 && !w.applied, '서버가 고른 파일을 읽어 방마다 기간만 보냄 · 반영은 하지 않음', s.slice(0, 200));
  ok(!/김가짜|1234|18000|아고다|00000/.test(s), '손님 이름 · 전화 · 예약번호 · 금액 · 플랫폼 없음', s.slice(0, 200));
});
t('우리 예약표인가', () => {
  let r = all([O({ name: NAME(2026) })], { sv: { file_id: '' } }); ok(r.resv === '-' && /우리 예약표로 보이지 않습니다/.test(r.w.refused), '번호가 아직 없는 첫 읽기: 다른 지점 파일은 호수로 걸러 반영하지 않음', r.w.refused);
  r = all([A()], { sv: { file_id: '' } }); ok(r.resv === 'A' && !r.w.refused, '첫 읽기: 우리 파일은 통과 · 번호를 기억');
  r = all([A({ tabs: { '2026(본관)': OLD(), '신관': OLD() } })]); ok(r.resv === '-' && /신관 탭을 찾지 못했습니다/.test(r.w.refused) && r.puts.length === 3 && r.puts.every(p => p.bld === 'main') && r.sf === 'tab', '신관 탭 이름만 바뀜: 예약표는 반영하지 않고, 정산은 본관만 보내고 까닭을 알림', [r.w.refused, r.sf]);
  const S = k => ({ main: { rooms: Object.fromEntries(nos.slice(0, k).map(x => [x, {}])) }, annex: { rooms: Object.fromEntries(nos.map(x => [x, {}])) } });
  ok(!CORE.notOurs(S(17), PROP, null, true) && CORE.notOurs(S(9), PROP, null, true) && CORE.notOurs(S(17), PROP, null, false) && !CORE.notOurs(S(19), PROP, null, false) && !CORE.notOurs(S(3), { rooms: {} }, null, false), '쓰던 파일은 객실이 줄어도 통과(절반 미만만 멈춤), 처음 보는 파일은 90% 이상');
});
t('탭', () => {
  for (const [a, b] of [['2027(본관)', '2027(신관)'], ['2026 (본관)', '2026 (신관)'], ['2026(본관) ', ' 2026(신관)'], ['2026（본관）', '2026（신관）'], ['2026(본관)'.normalize('NFD'), '2026(신관)'.normalize('NFD')]])
    { const r = all([A({ tabs: { [a]: OLD(), [b]: OLD() } })]), J = s => JSON.stringify(s).replace(/2027\((본관|신관)\)/g, '2026($1)'); ok(r.puts.length === 6 && !r.sf && J(r.w.applied.stays) === J(BASE.w.applied.stays) && r.puts.every(p => p.cells === BASE.puts.find(q => q.ym === p.ym && q.bld === p.bld).cells), '탭 이름 ' + JSON.stringify([a, b]).normalize('NFC') + ': 같은 결과', [r.puts.length, r.sf, r.rf]); }
  for (const [a, b] of [['본관', '신관'], ['26(본관)', '26(신관)'], ['2026(본관) 사본', '2026(신관) 사본']]) { const r = all([A({ tabs: { [a]: OLD(), [b]: OLD() } })]); ok(r.resv === '-' && r.rf === 'head' && !r.puts.length && r.sf === 'head', '탭 이름 ' + JSON.stringify([a, b]) + ': 짐작하지 않고 멈추고 알림', [r.rf, r.sf]); }
  const two = o => A(Object.assign({ tabs: { '2026(본관)': OLD(), '2026(신관)': OLD(), '2027(본관)': NEW(), '2027(신관)': NEW() } }, o));
  let r = all([two()]); ok(r.resv === '-' && r.rf === 'tabs' && !r.puts.length && r.sf === 'tabs' && !r.ct, '한 파일에 2026 · 2027 탭이 함께 보임: 섞지 않고 셋 다 멈추고 알림', [r.rf, r.sf]);
  r = all([two({ hide: ['2027(본관)', '2027(신관)'] })]); ok(same(r), '한쪽 해의 탭을 숨기면 그대로 계속');
});
t('호수', () => {
  const ho = f => Object.fromEntries(Object.entries(OLD()).map(([x, v], i) => [f(x, i), v]));
  let r = all([A({ tabs: { '2026(본관)': ho((x, i) => i < 3 ? x + '호' : x), '2026(신관)': ho((x, i) => i < 2 ? x + ' 호' : x) } })]); const set = L => JSON.stringify(L.flatMap(p => p.payload.nights.map(x => x.slice(0, 8).join('|'))).sort()), rm = s => JSON.stringify(['main', 'annex'].map(b => Object.entries(s[b].rooms).map(([k, R]) => k + Object.values(R.cells).map(c => c.s + c.e + c.a)).sort()));   // 지어낸 표는 글자 호수가 맨 아래로 가므로 순서는 보지 않음
  ok(set(r.puts) === set(BASE.puts) && rm(r.w.applied.stays) === rm(BASE.w.applied.stays) && !r.odd, '「501호」로 적어도 방이 빠지지 않음 · 예약표 · 정산의 밤 · 금액이 같음');
  r = all([A({ tabs: { '2026(본관)': ho((x, i) => i < 2 ? '본관 ' + x : x), '2026(신관)': OLD() } })]); ok(r.odd === 2 && !r.w.applied.stays.main.rooms['501'], '「본관 501」은 읽지 않고 몇 줄인지 서버에 알림', r.odd);
});
t('옛 서버 · 새 서버', () => {
  let w = world([A(), Bf()], NOW, { book: 2026 }); w.syncResv(); ok(w.props.BOOK_FILE === undefined || w.props.BOOK_FILE === '', '새 스크립트 + 옛 서버(번호를 주지 않음): 예전 이름 규칙'); w.syncSettleNow(); ok(puts(w).length === 6 && puts(w).every(p => norm(p.payload) === norm(BASE.puts.find(q => q.ym === p.ym && q.bld === p.bld).payload)), '새 스크립트 + 옛 서버: 정산 결과 그대로');
  w = world([A()], NOW, { book: 2026 }); w.props.BOOK_FILE = 'A'; w.syncResv(); ok(w.props.BOOK_FILE === '', '서버를 옛 판으로 되돌리면 기억한 번호를 비움');
  w = world([A(), O({ name: NAME(2026) })], NOW, { book: 2026 }); w.syncSettleNow(); ok(!puts(w).length && w.ops.some(x => x.b.code === 'nofile'), '번호가 없을 때 이름이 맞는 예약표가 둘이면 정산도 최근 것을 고르지 않고 멈춤');
  w = world([A({ name: NAME(2027) }), Bf(), O()], '2027-03-05T12:00:00', { book: 2026 }); w.props.BOOK_FILE = 'A'; const y = w.settleRead_(null, ['2026-03']); ok(!y.fail && y.file.id === 'A', '정산 지난 달 채우기: 다른 지점의 2026 파일이 아니라 쓰던 파일에서', y.fail);
});
t('멈춤 알림', () => {
  const P = (m, now) => CORE.staleMsg(CORE.pickFile([{ id: 'A', name: '아무 예약표', modifiedTime: new Date(at(m)).toISOString() }], at(now), 2026, 'A'), at(now), false);
  ok(!P('2027-01-05T09:00:00', '2027-01-05T14:00:00') && /6시간째/.test(P('2027-01-05T09:00:00', '2027-01-05T15:00:00')), '낮에 6시간 조용하면 알림 · 5시간은 아님');
  ok(!P('2027-01-05T23:30:00', '2027-01-06T09:00:00') && !P('2027-01-05T23:30:00', '2027-01-06T12:50:00') && !!P('2027-01-05T23:30:00', '2027-01-06T13:10:00'), '밤새 조용한 것으로는 울리지 않음(낮 3시간이 지나야)');
});

// ---- 청소표 이름 ----
const one = world([], NOW), D = '2027-01-02', F = (name, o) => Object.assign({ id: name + ((o || {}).m || ''), name, createdTime: '2027-01-01T16:00:00Z', modifiedTime: '2027-01-02T00:00:00Z', parents: ['M'] }, o);
t('청소표 이름', () => {
  const T = [['0102 청소표', 0], ['0102 청소표 ', 0], ['0102  청소표', 0], ['0102 청소표'.normalize('NFD'), 0], ['0102청소표', 1], ['01.02 청소표', 1], ['01/02 청소표', 1], ['2027 0102 청소표', 1], ['2027년 0102 청소표', 1], ['0102 청소표(수정)', 2], ['0102 청소표 최종', 2],
    ['2026 0102 청소표', -1], ['0102 청소표의 사본', -1], ['0102 청소표 만드는 중', -1], ['0102 청소표 백업', -1], ['0102 청소표 (1)', -1], ['0102 청소표 사본', -1], ['01:00 기준 청소표 자동제작 test.ver', -1], ['자동 생성 시험 2027-01-02', -1], ['0103 청소표', -1], ['청소표', -1], ['0102 린넨', -1], ['10102 청소표', -1]];
  const bad = T.filter(([x, k]) => CL.cleanRank(x, D) !== k || one.cleanRank_(x, D) !== k); ok(!bad.length, '이름 ' + T.length + '가지: 그대로 · 조금 다름 · 뒤에 글 · 아님(서버 = 스크립트)', bad.map(x => [x[0], CL.cleanRank(x[0], D), one.cleanRank_(x[0], D)]));
  const now = at('2027-01-02T09:00:00'), P = (L, made) => { const p = CL.pickFile(L, now, made); return p.ok ? p.file.name : p.code; };
  ok(P([F('0102청소표')]) === '0102청소표' && P([F('0102청소표'), F('0102 청소표')]) === '0102 청소표' && P([F('0102 청소표(수정)'), F('0102청소표')]) === '0102청소표' && P([F('0102청소표'), F('01.02 청소표')]) === 'dup', '더 정확한 이름이 있으면 그것만, 같은 정도로 둘이면 멈춤');
  const a = F('0102 청소표', { id: 'a', modifiedTime: '2027-01-02T01:00:00Z' }), b = F('0102 청소표', { id: 'b', modifiedTime: '2027-01-02T00:30:00Z' });
  ok(P([a, b]) === 'dup' && P([a, b], { [D]: 'a' }) === '0102 청소표' && P([a, b], { [D]: 'b' }) === 'dup' && P([a, b], { [D]: 'zz' }) === 'dup', '같은 이름 둘: 버튼이 만든 표가 가장 최근에 고친 것일 때만 그것으로(다른 쪽에 적고 있으면 멈춤)');
  ok(P([F('0102 청소표', { createdTime: '2026-12-20T00:00:00Z' })]) === '0102 청소표' && P([F('0102 청소표', { createdTime: '2026-01-01T00:00:00Z' })]) === 'nofile', '13일 전에 미리 만든 표도 읽음 · 작년 표는 읽지 않음');
  ok(CL.rootOk({ parents: ['W'] }, ['W', 'M', 'Y', 'ROOT'], 'ROOT') && !CL.rootOk({ parents: ['W'] }, ['W', 'M', 'Y', 'Z'], 'ROOT'), '달 폴더 안에 폴더를 하나 더 만들어도 읽음 · 맨 위 폴더 밖은 안 읽음');
  const q = CL.driveQuery(now); ok(/name contains '0102'/.test(q) && /name contains '0101'/.test(q) && /createdTime > '2026-12-13T00:00:00Z'/.test(q), '드라이브 검색: 날짜로 시작하는 이름 · 최근 20일');
});
t('스크립트 = 서버 사본', () => {
  let seed = 7, bad = []; const r = k => (seed = (seed * 48271) % 2147483647) % k, W = ['0102', '01', '02', '2027', '년', ' ', '  ', '.', '-', '청소표', '청소표'.normalize('NFD'), '사본', '(수정)', '최종', 'test', '（', '）', '(', ')', '본관', '신관', '2026', '예약표', '1'];
  for (let i = 0; i < 20000; i++) { let s = ''; for (let j = 1 + r(6); j; j--) s += W[r(W.length)]; if (CL.cleanRank(s, D) !== one.cleanRank_(s, D) || one.tabKey_(s) !== one.stTab_(s) || CORE.nm(s) !== one.nmOf_(s)) bad.push(s); }
  ok(!bad.length, '무작위 이름 2만 개: 서버 · Code.gs · Settle.gs의 판정이 모두 같음', bad.slice(0, 3));
});

// ---- 무작위: 파일을 만들고 · 이름 바꾸고 · 지우고 · 되살리고 · 고치는 일을 시간 순서로 ----
//   늘 지켜야 할 것: 예약표 · 정산 · 연락처는 쓰던 파일(U)만 읽는다 / U가 보이면 끊기지 않는다 / U가 안 보이면 셋 다 멈춘다 / 서버가 멈추면 까닭 글이 있다
function fuzz(core, src, N, seed0) {
  let seed = seed0; const r = k => (seed = (seed * 48271) % 2147483647) % k, pickOf = a => a[r(a.length)], w = world([], NOW, { book: 2026, src }), cnt = { step: 0, bad: 0, gone: 0, ren: 0 }; let first = '';
  const NM = ['01. 2026 [가짜] 예약표', '01. 2027 [가짜] 예약표', '01. 2026 [가짜] 예약표 ', '2027 예약표', '[가짜] 예약표 27', '01. 2026 [가짜] 예약표(최종)', '01. 2028 [가짜] 예약표', '01. 2026 [가짜] 예약표 사본'], ON = ['02. 2026 [다른지점] 예약표', '03. 2027 [다른지점] 예약표', '01. 2026 [가짜] 예약표', '01. 2027 [가짜] 예약표', '01. 2026 [가짜] 예약표의 사본', '실험 예약표'];
  for (let i = 0; i < N; i++) {
    let now = at('2026-12-15T09:00:00') + r(120) * 864e5, U = { id: 'U', name: NM[0], modifiedTime: new Date(now).toISOString(), on: 1 }, L = [U], pin = ''; w.props.BOOK_FILE = '';
    for (let k = 0; k < 14; k++) {
      now += (1 + r(600)) * 6e4; const e = k ? r(9) : 9;
      if (e === 0) { U.name = pickOf(NM); cnt.ren++; } else if (e === 1) U.on = 0; else if (e === 2) U.on = 1; else if (e === 3 || e === 4) L.push({ id: 'Z' + k, name: pickOf(ON), modifiedTime: new Date(now).toISOString(), on: 1 });
      else if (e === 5) { const z = pickOf(L); z.modifiedTime = new Date(now).toISOString(); } else if (e === 6 && L.length > 1) L.splice(1 + r(L.length - 1), 1); else if (e === 7) { const z = pickOf(L); if (z !== U) z.name = pickOf(ON); } else if (e === 8) U.modifiedTime = new Date(now).toISOString();
      const see = L.filter(x => x.on).map(x => ({ id: x.id, name: x.name, modifiedTime: x.modifiedTime })).sort((a, b) => a.modifiedTime < b.modifiedTime ? 1 : -1), p = core.pickFile(see, now, 2026, pin), T = core.kstDate(now); w.now = now; cnt.step++;
      if (p.ok) { pin = p.file.id; w.props.BOOK_FILE = p.hold ? p.file.id : ''; }   // 서버가 기억 · 스크립트가 따름(실패 답이면 그대로)
      const s = w.yrPick_(see, T, '03-31'), sid = s ? (s.old || {}).id + (s.neu ? '+' + s.neu.id : '') : '-', bad = U.on ? !(p.ok && p.file.id === 'U' && sid === 'U') : !(!p.ok && p.msg && sid === '-');
      if (!U.on) cnt.gone++; if (bad) { cnt.bad++; if (!first) first = JSON.stringify({ i, k, T, on: U.on, names: see.map(x => x.id + ':' + x.name), p: p.ok ? p.file.id : p.code, sid }); }
    }
  }
  return Object.assign(cnt, { first });
}
const CS = rd('supabase/functions/_shared/resv-sync-core.js'), coreOf = s => { const g = { OPS: { SeochoCT: OPS.SeochoCT } }; new Function('window', 'module', s)(g, undefined); return g.OPS.ResvSyncCore; };
t('무작위', () => { const z = fuzz(CORE, SRC, +process.env.FUZZ || 4000, 12345); ok(!z.bad && z.gone > 1000 && z.ren > 1000, '무작위 ' + z.step + '걸음(이름 바꿈 ' + z.ren + ' · 사라져 있음 ' + z.gone + '): 다른 파일을 읽음 0 · 까닭 없이 끊김 0', z.first); });
t('일부러 고장', () => {
  const rep = (s, a, b) => { if (s.split(a).length !== 2) throw new Error('고장 낼 자리를 찾지 못함: ' + a.slice(0, 50)); return s.replace(a, () => b); };
  for (const [nm, c, s] of [['서버가 번호를 무시하고 이름으로 고름', rep(CS, 'if (hold && pin) {', 'if (false) {'), SRC], ['사라지면 이름이 맞는 다른 파일로', rep(CS, 'if (!f) return { ok: false, code: "gone"', 'if (!f) return pickFile(files, nowMs, book, ""); if (!f) return { ok: false, code: "gone"'), SRC], ['사라진 까닭을 안 알림', rep(CS, 'code: "gone", msg: "쓰던', 'code: "gone", msgx: "쓰던'), SRC],
    ['정산이 번호를 안 따름', CS, rep(SRC, "if (bk && P.getProperty('BOOK_FILE')) return pf", "if (false) return pf")], ['정산이 번호 없으면 최근 파일로', CS, rep(SRC, "return pf ? { old: pf, neu: null, y1: '' } : null;", "return { old: pf || files[0] || null, neu: null, y1: '' };")]])
    { const z = fuzz(coreOf(c), s, 300, 777); ok(z.bad > 0, '고장 「' + nm + '」을 잡음(' + z.bad + '번)'); }
  // 내용 쪽 고장: 탭 섞임 · 다른 지점 · 한 동만
  const two = A({ tabs: { '2026(본관)': OLD(), '2026(신관)': OLD(), '2027(본관)': NEW(), '2027(신관)': NEW() } }), m1 = all([two], { src: rep(SRC, 'return c[b] > 1; }); }', 'return false; }); }') }); ok(m1.resv === 'A' && m1.puts.length > 0, '고장 「두 탭 검사를 뺌」이면 섞어서 반영함(그래서 위 시험이 잡음)');
  const m2 = all([O({ name: NAME(2026) })], { sv: { file_id: '' }, core: coreOf(rep(CS, 'const hit = known.filter', 'continue; const hit = known.filter')) }); ok(m2.resv === 'O', '고장 「호수 검사를 뺌」이면 다른 지점을 반영함(그래서 위 시험이 잡음)');
});
console.log(fail ? '시트 파일 찾기 시험: 실패 ' + fail : '시트 파일 찾기 시험: 통과 ' + n); process.exit(fail ? 1 : 0);
