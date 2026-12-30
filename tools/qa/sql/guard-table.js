// 표 시험(결정 613 ⑦ · 621): 서버가 거절해야 하는 저장 — 손님 정보를 두 사람이 고칠 때 · 마감한 달의 특이사항 · 특이사항 칸의 긴 숫자. 실제 PostgreSQL에서 확인
//   막힌 뒤에 앞 사람 값이 그대로인지까지 본다. 모두 지어낸 자료, 로컬 DB 사본에서만. 사용: bash tools/qa/sql/sql-run.sh guard-table.js  (직접: node guard-table.js <규칙이 모두 올라간 로컬 DB 이름>  env PGHOST PGPORT PGUSER)
const { execFileSync } = require('child_process'), T = process.argv[2], X = 'gt_' + process.pid; if (!T || /supabase\.|\.co\b/.test(process.env.PGHOST || '')) { console.log('[FAIL] 로컬 DB 이름이 필요함'); process.exit(1); }
const sql = (db, q) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', db], { input: q, encoding: 'utf8', maxBuffer: 1e8, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const ID = n => '00000000-0000-4000-8000-00000000000' + n, STAFF = ID(1), HEAD = ID(2); let fail = 0, n = 0; const eq = (nm, g, x) => { n++; if (g !== x) { fail++; console.log(`[FAIL] ${nm}\n   나온 것 ${g}\n   맞는 것 ${x}`); } };
// 직원으로 한 번 저장해 본다: 되면 'ok', 막히면 까닭 앞부분
const as = (u, q) => { try { sql(X, `select set_config('request.jwt.claims','{"role":"authenticated","sub":"${u}"}',false), set_config('request.jwt.claim.sub','${u}',false); set role authenticated; ${q}`); return 'ok'; } catch (e) { return (/ERROR:\s+(.*)/.exec(String(e.stderr)) || [])[1] || '?'; } };
const has = (nm, g, word) => eq(nm, g.includes(word) ? word : g, word);
try {
  sql('postgres', `create database ${X} template ${T}`);
  const person = (u, id, role, dept) => `insert into auth.users(id,email) values ('${u}','${id}@x') on conflict do nothing; insert into public.profiles(user_id,branch_id,login_id,auth_email,name,dept_id,role,active,must_change_pin) select '${u}','SEOCHO','${id}','${id}@x','가짜 ${id}',(select id from public.departments where code='${dept}' limit 1),'${role}',true,false; insert into public.staff_pledges overriding system value select (jsonb_populate_record(null::public.staff_pledges, jsonb_build_object('user_id','${u}','version',99,'branch_id','SEOCHO','lang','ko','at',now(),'agreed_at',now(),'id',${role === 'staff' ? 1 : 2}))).* ;`;
  sql(X, `do $$ declare c record; begin for c in select conrelid::regclass t, conname from pg_constraint k join pg_class r on r.oid=k.conrelid where r.relname in ('staff_pledges','profiles','settle_month_close') and k.contype in ('c','f') loop execute format('alter table %s drop constraint if exists %I', c.t, c.conname); end loop; end $$; set session_replication_role=replica; ${person(STAFF, 'staff1', 'staff', 'FO')} ${person(HEAD, 'head1', 'dept_admin', 'MG')}`);
  // ① 손님 정보: 두 사람이 같은 창을 열어 둠
  const day = `(now() at time zone 'Asia/Seoul')::date`, put = (nm, v) => `select public.guest_put(jsonb_build_object('room','main-801','ci',${day},'out',${day}+2,'name','${nm}'), ${v});`, row = () => sql(X, `select name||' '||version from public.guest_info where room_id='main-801'`);
  eq('손님 정보 처음 저장', as(STAFF, put('가짜 하나', 'null')), 'ok'); const v = +row().split(' ').pop();
  eq('본 그대로면 고쳐짐', as(HEAD, put('가짜 둘', v)), 'ok'); const after = row(); has('옛 화면에서 고치면 막힘', as(STAFF, put('가짜 셋', v)), '먼저 고쳤습니다'); eq('앞 사람이 고친 이름이 그대로', row(), after); has('번호 없이 보내도 막힘', as(STAFF, put('가짜 넷', 'null')), '먼저 고쳤습니다');
  // ② 특이사항
  const iss = (d, cause) => `insert into public.settle_issues(id,branch_id,occurred_on,kind,cause,period) values (gen_random_uuid(),'SEOCHO','${d}','daily','${cause}','x');`, cnt = c => sql(X, `select count(*) from public.settle_issues where cause='${c}'`);
  eq('열린 달에는 적힘', as(STAFF, iss('2026-11-30', '십일월')), 'ok'); eq('12월도 적힘', as(STAFF, iss('2026-12-01', '십이월')), 'ok');
  sql(X, `set session_replication_role=replica; insert into public.settle_month_close select (jsonb_populate_record(null::public.settle_month_close, jsonb_build_object('branch_id','SEOCHO','ym','2026-11','round',1,'totals','{}'::jsonb,'open_issues',0,'closed_at',now(),'closed_by','${HEAD}'))).*;`);
  has('마감한 달에는 직원이 못 넣음', as(STAFF, iss('2026-11-30', '늦은 글')), '마감된 달'); eq('막힌 글은 안 남음', cnt('늦은 글'), '0'); eq('이웃 달은 그대로 됨', as(STAFF, iss('2026-12-31', '섣달')), 'ok');
  const up = (c, set) => `update public.settle_issues set ${set} where cause='${c}';`;
  has('마감한 달 글을 직원이 못 고침', as(STAFF, up('십일월', `action='고침'`)), '마감된 달'); has('열린 달 글을 마감한 달로 못 옮김', as(STAFF, up('십이월', `occurred_on='2026-11-15'`)), '마감된 달'); eq('막힌 뒤 값 그대로', sql(X, `select string_agg(cause||':'||coalesce(action,'-')||':'||period, ' ' order by occurred_on) from public.settle_issues`), '십일월:-:2026-11 십이월:-:2026-12 섣달:-:2026-12');
  eq('관리 등급은 마감한 달도 고침', as(HEAD, up('십일월', `action='부서장 고침'`)), 'ok'); eq('바뀐 값이 기록에 남음', sql(X, `select string_agg(field||':'||coalesce(before,'-')||'>'||coalesce(after,'-'),' ') from public.settle_issue_log`), 'action:->부서장 고침');
  has('옛 판으로는 못 고침', as(STAFF, up('십이월', `version=99, action='x'`)), '먼저 고쳤습니다');
  [['숫자 8개', '12345678', 0], ['숫자 9개', '123456789', 1], ['전화', '010-1234-5678', 1], ['날짜 · 금액', '2026-12-01 에 1,234,567원', 0]].forEach(([nm, c, bad]) => bad ? has('긴 숫자 막음: ' + nm, as(STAFF, iss('2026-12-05', c)), '긴 숫자') : eq('그냥 적힘: ' + nm, as(STAFF, iss('2026-12-05', c)), 'ok'));
} catch (e) { fail++; console.log('[FAIL] ' + String(e.stderr || e.stack || e).slice(0, 900)); } finally { try { sql('postgres', `drop database if exists ${X} with (force)`); } catch (e) {} }
console.log(fail ? '실패 ' + fail + ' / ' + n : '통과 ' + n); process.exit(fail ? 1 : 0);
