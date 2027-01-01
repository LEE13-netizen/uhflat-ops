// 메신저 아이디(대표 결정 638 · DB 규칙 0125): DB private.guest_msg_ok = 화면 · 서버 · 스크립트 msgShape(정답표 + 무작위) · 옛 규칙의 값은 모두 통과 · 진짜 저장 함수로 끝까지 · 재실 안내 목록 · 권한 · 3개월 삭제. 값은 지어낸 것
//   사용: bash tools/qa/sql/sql-run.sh msgid-shape-table.js
const { execFileSync } = require('child_process'), path = require('path'), ROOT = path.resolve(__dirname, '../../..'), DB = process.argv[2];
if (!DB || /supabase\.|\.co\b/.test(process.env.PGHOST || '')) { console.log('[FAIL] 로컬 DB 이름이 필요함'); process.exit(1); }
const sql = q => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', DB], { input: q, encoding: 'utf8', maxBuffer: 1e8 }).trim(), J = v => `$q$${JSON.stringify(v)}$q$::jsonb`;
globalThis.window = globalThis; require(ROOT + '/js/seocho-ct.js'); const CT = OPS.SeochoCT, { SHAPE, KINDS } = require('../msgid-cases.js'), KN = ['라인', '왓츠앱', '위챗', '카톡'];
let n = 0, fail = 0; const eq = (m, g, x) => { n++; if (JSON.stringify(g) !== JSON.stringify(x)) { fail++; console.log('[FAIL] ' + m + ': ' + JSON.stringify(g).slice(0, 400) + ' ≠ ' + JSON.stringify(x).slice(0, 400)); } };
const db = L => JSON.parse(sql(`select jsonb_agg(private.guest_msg_ok(x.v ->> 0, x.v ->> 1) order by x.n) from jsonb_array_elements(${J(L)}) with ordinality x(v, n)`));
{ const r = db(SHAPE.map(([v]) => [v, '위챗'])); SHAPE.forEach(([v, w], i) => eq('모양 ' + JSON.stringify(v), r[i], !!w)); const k = db(KINDS.map(([x]) => ['jiny', x])); KINDS.forEach(([x, w], i) => eq('종류 ' + x, k[i], !!w)); eq('null 아이디', db([[null, '위챗']]), [false]); }
{ // 무작위: 세 언어 글자 · 숫자 · 기호 · 안내 글을 섞어 DB와 화면 판정이 글자까지 같은지
  const P = ['a', 'Z', 'jin', '4', '77', '0', '12345678', '_', '.', '-', ' ', '  ', '가', '홍길', '안내', '완료', '시간', '漢', 'あ', 'ナ', '々', 'é', 'Я', 'ก', 'ạ', '\u00d7', '@', ':', '(', '\n', '\t', '!', 'ㅋ', '，', '・'], L = []; let s = 11; const r = k => (s = (s * 48271) % 2147483647) % k;
  for (let i = 0; i < 20000; i++) { let v = ''; for (let j = 1 + r(6); j > 0; j--) v += P[r(P.length)]; L.push([v, KN[i % 4]]); }
  const g = db(L), bad = L.filter(([v], i) => g[i] !== CT.msgShape(v)).map(x => x[0]); eq('무작위 20,000개: DB = 화면 · 서버', bad.slice(0, 5), []); eq('무작위에 받는 것 · 안 받는 것이 모두 있음', [g.filter(x => x).length > 1000, g.filter(x => !x).length > 1000], [true, true]);
  const A = 'abzABZ019_.-', O = []; for (let i = 0; i < 5000; i++) { let v = 'aZ'[r(2)]; for (let j = 2 + r(28); j > 0; j--) v += A[r(A.length)]; if (!/[0-9]{8}/.test(v)) O.push([v, '라인']); } eq('옛 규칙(0062)의 값은 모두 통과', db(O.concat([['none', '라인'], ['sent', '카톡']])).filter(x => !x).length, 0); }
// 진짜 저장 함수(예약표 연동)로: 새 꼴이 들어가고, 틀린 꼴은 그 칸만 비고 줄은 받음
const day = sql(`select (now() at time zone 'Asia/Seoul')::date`), add = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10), ci = add(day, -1), out = add(day, 2);
const ROWS = { 'm-1': ['477', '위챗'], 'm-2': ['jiny', '카톡'], 'm-3': ['홍길', '카톡'], 'm-4': ['안내 완료', '카톡'], 'm-5': ['12345678', '위챗'], 'm-6': null }, mk = R => Object.entries(R).map(([room, m], i) => ({ room, ci, out, name: '가짜' + '가나다라마바'[i] + '갸', resNo: 'MM1000' + i, phones: [], platform: '시험', msg: m ? { id: m[0], kind: m[1] } : null }));
const sync = R => JSON.parse(sql(`insert into public.branches(id, name) values ('MSG', '시험 지점') on conflict do nothing; select public.guest_put_sync(${J(mk(R))}, 'MSG', ${J({ from: day, to: add(day, 5), keys: mk(R).map(x => [x.room, x.ci]) })})`)), have = () => JSON.parse(sql(`select jsonb_object_agg(room_id, concat_ws(' ', msg_kind, msg_id)) from public.guest_info where branch_id = 'MSG' and gone_at is null`));
{ const a = sync(ROWS); eq('연동 저장: 줄은 모두 받음', a.ok, 6); eq('연동 저장: 새 꼴은 들어가고 틀린 꼴은 빈칸', have(), { 'm-1': '위챗 477', 'm-2': '카톡 jiny', 'm-3': '카톡 홍길', 'm-4': '', 'm-5': '', 'm-6': '' });
  eq('같은 값을 다시 보내면 바뀐 것 0', sync({ ...ROWS, 'm-4': null, 'm-5': null }).changed, 0); sync({ ...ROWS, 'm-1': null, 'm-2': ['jiny2', '카톡'] }); eq('예약표에서 사라지면 비움 · 바뀌면 따라감', [have()['m-1'], have()['m-2']], ['', '카톡 jiny2']); sync(ROWS); }
eq('감사 기록은 남았음(칸 이름만)', +sql(`select count(*) from private.biz_audit x where to_jsonb(x)::text like '%guest%'`) > 0, true);
eq('감사 기록 · 조회 기록 어디에도 값 없음', sql(`select (select count(*) from private.biz_audit x where to_jsonb(x)::text ~ '(477"|jiny)') + (select count(*) from public.guest_view_log x where to_jsonb(x)::text ~ '(477"|jiny)')`), '0');
{ const due = sql(`update public.guest_info set co_at = now() - interval '4 months', plan_out = (now() - interval '4 months')::date, ci_date = (now() - interval '4 months')::date - 2 where branch_id = 'MSG' and room_id = 'm-1'; select private.guest_purge_branch('MSG'); select count(*) from public.guest_info where branch_id = 'MSG' and room_id = 'm-1' and msg_id is null and name is not null`); eq('퇴실 3개월 뒤: 아이디만 지워지고 성함은 남음', due.split('\n').pop(), '1'); }
// 재실 안내 목록: 프론트 개인 계정에게 msgId까지, 키핑 · 시설은 거절
{ const src = sql(`select pg_get_functiondef('public.guest_list(date)'::regprocedure)`); eq('guest_list: msgId · 볼 사람 판정 · 조회 기록 그대로', [/'msgId', g\.msg_id/.test(src), /guest_actor\(\)/.test(src), /array\['phone', 'msg'\]/.test(src)], [true, true, true]);
  eq('권한', sql(`select has_function_privilege('anon', 'public.guest_list(date)', 'execute'), has_function_privilege('authenticated', 'public.guest_list(date)', 'execute'), has_function_privilege('anon', 'private.guest_msg_ok(text, text)', 'execute')`), 'f|t|f'); }
// 두 번 돌려도 같고, 되돌리기 파일이 저장된 줄을 막지 않음
{ const f = p => execFileSync('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', DB, '-f', ROOT + '/supabase/' + p], { stdio: 'pipe' }); f('migrations/0125_guest_msg_wide.sql'); f('rollback/0125_guest_msg_wide.down.sql');
  eq('되돌린 뒤: 목록에서 msgId 빠짐', /msgId/.test(sql(`select pg_get_functiondef('public.guest_list(date)'::regprocedure)`)), false); eq('되돌린 뒤에도 연동은 계속', sync({ ...ROWS, 'm-2': ['jiny3', '카톡'] }).ok >= 5, true); f('migrations/0125_guest_msg_wide.sql'); }
console.log(fail ? '실패 ' + fail + ' / ' + n : '통과 ' + n); process.exit(fail ? 1 : 0);
