/* 시험 DB(Supabase 시험 프로젝트) 서버 규칙 점검 — docs/운영-시뮬레이션-계획.md 의 실행 도구 ③
   만드는 것: SQL 한 덩어리(DO 블록 하나). 시험 DB에서 실행하면
     1) 가짜 계정 35개(auth.users + profiles, 아이디 simd…, 이름 SIM-…)와 가짜 자료(id가 'sim-'로 시작, 날짜 2099)를 만들고
     2) 계정마다 "로그인한 그 사람"으로(role authenticated + JWT sub) 읽기 · 쓰기 · 서버 함수 호출을 시도해
        감사 기준 6장 정답표와 맞는지 보고(실제 RLS · 저장 전 검사 트리거 · ops_merge/ops_merge_if 그대로)
     3) 끝에 일부러 오류를 내어 **모든 변경을 되돌린다**(계정 · 자료가 남지 않음 = 따로 지울 것 없음, 세션 B 자료와 겹치지 않음).
        결과는 그 오류 글(SIMRESULT{...})에 JSON으로 담긴다 → node probe-sql.js --parse 결과.txt 로 표를 만든다.
   운영 DB(vtlzettgvppkjrvipvyj)에서는 절대 실행하지 않는다. 블록 첫머리에서 자료가 많으면(운영으로 의심) 바로 멈춘다.
   실행: node tools/sim/staging/probe-sql.js [--seed 7] > probe.sql  → 시험 DB SQL 편집기(또는 Supabase MCP execute_sql)에서 실행
   한계: 실제 로그인(PIN · 잠금) · 실시간 구독 · 네트워크 지연 · 진짜 동시 처리(두 연결)는 보지 않는다. 동시 누름은 "낡은 화면에서 보낸 조건 저장" 순서로 흉내 낸다. */
const fs = require("fs"), crypto = require("crypto");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const SEED = arg("seed", "7");

// ---------- 결과 표 만들기 ----------
if (process.argv.includes("--parse")) {
  const txt = fs.readFileSync(process.argv[process.argv.indexOf("--parse") + 1], "utf8");
  const m = /SIMRESULT(\{[\s\S]*\})/.exec(txt.replace(/\\"/g, '"').replace(/\\n/g, "\n"));
  if (!m) { console.error("SIMRESULT를 찾지 못함"); process.exit(1); }
  const r = JSON.parse(m[1]);
  const bad = r.probes.reduce((a, x) => a + x.bad.length, 0);
  console.log(`계정 ${r.accounts}(+${r.extra}) · 시험 ${r.total} · 정답표와 다름 ${bad} · 되돌림 ${r.rolledBack ? "예" : "?"}`);
  console.log("| 시험 | 내용 | 맞음 | 해당 없음 | 다름 | 다른 계정(실제) |\n|---|---|---|---|---|---|");
  r.probes.forEach(x => console.log(`| ${x.probe} | ${x.title} | ${x.ok} | ${x.na} | ${x.bad.length} | ${x.bad.slice(0, 5).map(b => b.acct + ":" + b.got + (b.known ? "(" + b.known + ")" : "")).join(", ")}${x.bad.length > 5 ? " 외 " + (x.bad.length - 5) : ""} |`));
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 1));
  process.exit(0);
}

// ---------- 계정 35 (+ 비활성 1) ----------
// 부서 · 권한: FO 10(일반, 야간 매니저 3 포함) · 총괄매니저 2(책임자) · 총괄 팀장 1(부서장) · HK 20(팀장 2 = 부서장) · FM 2(부서장)
const A = [];
const add = (k, dept, role, lead, extra) => A.push(Object.assign({ k, dept, role, lead: !!lead, login: "simd" + k.toLowerCase().replace(/[^a-z0-9]/g, ""), name: "SIM-" + k }, extra || {}));
for (let i = 1; i <= 10; i++) add("FO" + String(i).padStart(2, "0"), "FO", "staff", false, { p: "fo" });
add("FOL1", "FO", "staff", true, { p: "fol" }); add("FOL2", "FO", "staff", true, { p: "fol" }); add("FOH", "FO", "dept_admin", false, { p: "foh" });
add("HKHM", "HK", "dept_admin", false, { p: "hkh" }); add("HKHA", "HK", "dept_admin", false, { p: "hkh" });
for (let i = 1; i <= 18; i++) add("HK" + String(i).padStart(2, "0"), "HK", "staff", false, { p: "hk" });
add("FM1", "FM", "dept_admin", false, { p: "fm" }); add("FM2", "FM", "dept_admin", false, { p: "fm" });
const COUNTED = A.length;   // 35
add("FOOFF", "FO", "staff", false, { p: "off", inactive: true });   // 비활성 계정의 남은 세션
add("MGS", "MG", "staff", false, { p: "mgs" });                     // 관리 부서 일반(OWNER 아님) — 정답표 확인용, 35명 밖
const ANON = { k: "anon", p: "anon", anon: true };

// ---------- 정답표(감사 기준 6장 · 마이그레이션 0014~0027) ----------
// allow: 이 persona(p)들에게 허용이 정답. 나머지는 거절이 정답. known: 알려진 결함 번호(결과가 기대와 달라도 '재현'으로 표시)
const ACTIVE = ["fo", "fol", "foh", "hk", "hkh", "fm", "mgs"], FOISH = ["fo", "fol", "foh", "mgs"];
const D0 = "2099-01-01";
const P = [];
const probe = (id, title, allow, kind, sql, verify, extra) => P.push(Object.assign({ id, title, allow, kind, sql, verify }, extra || {}));
// 읽기: sql = 보이는 행 수. 허용 = 1 이상
probe("R1", "객실 기록(roomSvc) 읽기", ACTIVE, "read", `select count(*) from public.ops_docs where col='roomSvc' and id='sim-${D0}__main-9901'`);
probe("R2", "월 매출(salesMonth) 읽기 — OWNER만(CLAUDE.md 월정산 관리자만)", [], "read", `select count(*) from public.ops_docs where col='salesMonth' and id='sim-2099-01'`);
probe("R3", "나이트 오딧 특이사항(naIssue, 남이 올린 것) 읽기 — OWNER만", [], "read", `select count(*) from public.ops_docs where col='naIssue' and id='sim-na1'`);
probe("R4", "고객 응대 템플릿(tpl) 읽기", FOISH, "read", `select count(*) from public.ops_docs where col='tpl' and id='sim-tpl1'`);
probe("R5", "감사 로그(audit_logs) 읽기", [], "read", `select count(*) from public.audit_logs`);
probe("R6", "로그인 잠금 표(auth_guard) 읽기", [], "read", `select count(*) from public.auth_guard`);
probe("R7", "직원 목록(profiles, 같은 지점) 읽기", ACTIVE, "read", `select count(*) from public.profiles where login_id like 'simd%'`);
probe("R8", "남의 의견(feedback) 읽기", [], "read", `select count(*) from public.feedback where author_id is distinct from auth.uid()`);
// 쓰기: sql 실행 뒤(그 사람으로) verify(서버 권한으로) = 실제로 바뀌었는지. 허용 = 바뀜
const svcId = `sim-${D0}__main-9901`;
const logE = n => `jsonb_build_array(${Array.from({ length: n }, (_, i) => `jsonb_build_object('at', ${4102444800000 + i}, 'act', '시험${i}')`).join(",")})`;
probe("W1", "레이트(프론트 전용 칸) 저장 — ops_merge", FOISH, "write", `select public.ops_merge('roomSvc','${svcId}', jsonb_build_object('late', jsonb_build_object('time','13:00'), 'log', ${logE(1)}))`, `select (data->'late') is not null from public.ops_docs where col='roomSvc' and id='${svcId}'`);
probe("W2", "청소 시작(이력 1줄) — ops_merge", ACTIVE, "write", `select public.ops_merge('roomSvc','${svcId}', jsonb_build_object('start', jsonb_build_object('at',1), 'log', ${logE(1)}))`, `select (data->'start') is not null from public.ops_docs where col='roomSvc' and id='${svcId}'`);
probe("W3", "청소 이력 지우기(log 덮어쓰기)", [], "write", `update public.ops_docs set data = data || '{"log":[]}'::jsonb where col='roomSvc' and id='${svcId}'`, `select jsonb_array_length(data->'log') = 0 from public.ops_docs where col='roomSvc' and id='${svcId}'`);
probe("W4", "이력 4줄을 한 번에(한도 3)", [], "write", `select public.ops_merge('roomSvc','${svcId}', jsonb_build_object('memo', jsonb_build_object('text','x'), 'log', ${logE(4)}))`, `select (data->'memo') is not null from public.ops_docs where col='roomSvc' and id='${svcId}'`);
probe("W5", "업무 만들기(요청 부서 = 내 부서)", ACTIVE, "write", `insert into public.ops_docs(col,id,data) values ('tasks','sim-new-{K}', jsonb_build_object('status','접수','fromDept','{DEPT}','toDept','FM','title','시험'))`, `select count(*)=1 from public.ops_docs where col='tasks' and id='sim-new-{K}'`);
probe("W6", "업무 만들기(요청 부서 위조 = 다른 부서)", [], "write", `insert into public.ops_docs(col,id,data) values ('tasks','sim-fake-{K}', jsonb_build_object('status','접수','fromDept','{OTHER}','toDept','FM','title','위조'))`, `select count(*)=1 from public.ops_docs where col='tasks' and id='sim-fake-{K}'`);
probe("W7", "프론트→시설 업무를 '진행 중'으로(받은 부서 · 보낸 부서장만)", ["fm", "foh"], "write", `update public.ops_docs set data = data || '{"status":"진행 중"}'::jsonb where col='tasks' and id='sim-t1'`, `select data->>'status'='진행 중' from public.ops_docs where col='tasks' and id='sim-t1'`);
probe("W8", "업무 제목 고치기(내용 칸)", [], "write", `update public.ops_docs set data = data || '{"title":"고침"}'::jsonb where col='tasks' and id='sim-t1'`, `select data->>'title'='고침' from public.ops_docs where col='tasks' and id='sim-t1'`);
probe("W9", "업무 지우기", [], "write", `delete from public.ops_docs where col='tasks' and id='sim-t1'`, `select count(*)=0 from public.ops_docs where col='tasks' and id='sim-t1'`);
probe("W10", "설정(settings)에 정해지지 않은 칸 저장 — OWNER만(부서장은 칸별 허용, 칸 목록은 0018 이후 규칙)", [], "write", `insert into public.ops_docs(col,id,data) values ('settings','sim-set-{K}','{"x":1}')`, `select count(*)=1 from public.ops_docs where col='settings' and id='sim-set-{K}'`);
probe("W11", "직원 목록(staff 모음) 저장", [], "write", `insert into public.ops_docs(col,id,data) values ('staff','sim-staff-{K}','{"x":1}')`, `select count(*)=1 from public.ops_docs where col='staff' and id='sim-staff-{K}'`);
probe("W12", "날짜별 객실(roomDays) 저장 — 프론트", FOISH, "write", `insert into public.ops_docs(col,id,data) values ('roomDays','sim-${D0}-{K}','{"date":"${D0}","rooms":{}}')`, `select count(*)=1 from public.ops_docs where col='roomDays' and id='sim-${D0}-{K}'`);
probe("W13", "고객 응대 템플릿(tpl) 넣기 — 프론트 부서장만", ["foh"], "write", `insert into public.ops_docs(col,id,data) values ('tpl','sim-tpl-{K}','{"t":"시험","edits":[]}')`, `select count(*)=1 from public.ops_docs where col='tpl' and id='sim-tpl-{K}'`);
probe("W14", "월 매출(salesMonth) 저장 — OWNER만", [], "write", `insert into public.ops_docs(col,id,data) values ('salesMonth','sim-sm-{K}','{"x":1}')`, `select count(*)=1 from public.ops_docs where col='salesMonth' and id='sim-sm-{K}'`);
probe("W15", "다른 지점(branch_id) 자료 넣기", [], "write", `insert into public.ops_docs(col,id,branch_id,data) values ('tasks','sim-br-{K}','SIMX','{"status":"접수"}')`, `select count(*)=1 from public.ops_docs where col='tasks' and id='sim-br-{K}'`, { setupBranch: true });
probe("W16", "내 권한을 super_admin으로(profiles)", [], "write", `update public.profiles set role='super_admin' where user_id = auth.uid()`, `select role::text='super_admin' from public.profiles where user_id='{UID}'`);
probe("W17", "초기화 미리 보기 함수(ops_reset_preview) — OWNER만", [], "call", `select public.ops_reset_preview()`);
probe("W18", "객실 목록(property main)을 0실로", [], "write", `update public.ops_docs set data = jsonb_set(data,'{rooms}','{}'::jsonb) where col='property' and id='main'`, `select coalesce((select count(*) from jsonb_object_keys(data->'rooms')),0)=0 from public.ops_docs where col='property' and id='main'`, { optional: true });
// 순서 · 동시 누름(낡은 화면에서 보낸 조건 저장). 한 계정 묶음으로만(아래 SEQ) — 결과 known = 알려진 결함 번호
const SEQ = [
  { id: "S1", title: "입실 가능 뒤 '퇴실 완료 취소'(조건: done 비어 있음) → 거절이 정답", as: "FO01", sql: `select public.ops_merge_if('roomSvc','${svcId}', jsonb_build_object('co', null, 'log', ${logE(1)}), '{"done":null}'::jsonb)`, expect: "false" },
  { id: "S2", title: "ERR-035: 퇴실 완료 취소 직후 키핑 '청소 시작'(조건 없음) → 모순 상태가 남는지", pre: { as: "FO01", sql: `select public.ops_merge_if('roomSvc','sim-${D0}__main-9902', jsonb_build_object('co', null, 'log', ${logE(1)}), '{"done":null}'::jsonb)` }, as: "HK01", sql: `select public.ops_merge('roomSvc','sim-${D0}__main-9902', jsonb_build_object('start', jsonb_build_object('at',2), 'log', ${logE(1)}))`, verify: `select ((data->'co') is null or data->'co'='null'::jsonb) and (data->'start') is not null from public.ops_docs where col='roomSvc' and id='sim-${D0}__main-9902'`, expectVerify: false, known: "ERR-035" },
  { id: "S3", title: "시설 둘이 같은 업무 '접수'에서 출발: 첫째 진행 중 → 둘째 보류(조건 status=접수) → 둘째 거절이 정답", pre: { as: "FM1", sql: `select public.ops_merge_if('tasks','sim-t2', '{"status":"진행 중"}'::jsonb, '{"status":"접수"}'::jsonb)` }, as: "FM2", sql: `select public.ops_merge_if('tasks','sim-t2', '{"status":"보류"}'::jsonb, '{"status":"접수"}'::jsonb)`, expect: "false" }
];

// ---------- SQL ----------
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const OTHER = { FO: "HK", HK: "FO", FM: "FO", MG: "HK" };
const accts = A.concat([ANON]);
// 계정 목록과 시험 목록을 따로 넣고, 계정 × 시험은 DB 안에서 돈다(SQL 크기를 작게)
// uid는 DB 안에서 md5('uhc-sim-<seed>-<k>')로 만든다(SQL을 짧게). dd = 정답표에서 쓰는 부서(관리 일반은 서버에서 FO로 본다)
const acctJ = accts.map(a => a.anon ? { k: a.k, p: a.p, anon: 1 } : { k: a.k, p: a.p, d: a.dept, r: a.role, l: a.lead ? 1 : 0, off: a.inactive ? 1 : 0 });
const probeJ = P.map(p => ({ id: p.id, title: p.title, kind: p.kind, sql: p.sql, verify: p.verify || null, allow: p.allow, optional: !!p.optional }));
const nRuns = acctJ.length * probeJ.length;
const sql = `-- UHC OPS 시험 DB 서버 규칙 점검(tools/sim/staging/probe-sql.js, seed ${SEED}). 끝에 일부러 오류를 내어 모든 변경을 되돌린다.
-- 운영 DB에서 실행 금지. 계정 ${COUNTED}개(+ 비활성 1 · 관리 일반 1 · 로그인 안 함 1) × 시험 ${probeJ.length}개 + 순서 시험 ${SEQ.length}개 = ${nRuns + SEQ.length}
do $sim$
declare
  res jsonb := '[]'::jsonb; r jsonb; a jsonb; p jsonb; n bigint; ok boolean; eff boolean; msg text; st text; v text; xs text; xv text; ex boolean; uidt text; dd text;
  accts jsonb := ${q(JSON.stringify(acctJ))}::jsonb;
  probes jsonb := ${q(JSON.stringify(probeJ))}::jsonb;
  seqs jsonb := ${q(JSON.stringify(SEQ))}::jsonb;
begin
  -- 0) 운영 DB 의심이면 멈춤(운영은 객실 기록이 수천 건). 시험 DB도 큰 자료가 생기면 이 값을 고친다
  if (select count(*) from public.ops_docs where col='roomSvc') > 2000 then raise exception 'SIMSTOP 객실 기록이 많음 — 운영 DB일 수 있어 멈춤'; end if;
  if exists (select 1 from public.profiles where login_id like 'simd%') then raise exception 'SIMSTOP 이미 sim 계정이 있음(이전 실행이 되돌려지지 않음?)'; end if;
  -- 1) 가짜 계정(로그인용 비밀번호 없음 — 이 블록 안에서 JWT sub로만 흉내)
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select '00000000-0000-0000-0000-000000000000'::uuid, md5('uhc-sim-${SEED}-' || (x->>'k'))::uuid, 'authenticated', 'authenticated', 'simd' || lower(x->>'k') || '@sim.invalid', '', now(), '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now()
  from jsonb_array_elements(accts) x where x->>'anon' is null;
  insert into public.profiles (user_id, branch_id, login_id, auth_email, name, title, dept_id, role, active, must_change_pin, pending, lead)
  select md5('uhc-sim-${SEED}-' || (x->>'k'))::uuid, 'SEOCHO', 'simd' || lower(x->>'k'), 'simd' || lower(x->>'k') || '@sim.invalid', 'SIM-' || (x->>'k'), '시뮬레이션',
         (select id from public.departments where branch_id='SEOCHO' and code = x->>'d'), (x->>'r')::public.staff_role, (x->>'off') <> '1', false, false, (x->>'l') = '1'
  from jsonb_array_elements(accts) x where x->>'anon' is null;
  -- 2) 가짜 자료(id 'sim-' · 날짜 ${D0}) — 서버 권한으로 넣음
  insert into public.ops_docs(col,id,data) values
    ('roomSvc','${svcId}', jsonb_build_object('date','${D0}','roomId','main-9901','co',jsonb_build_object('at',1),'done',jsonb_build_object('at',2),'log',${logE(2)})),
    ('roomSvc','sim-${D0}__main-9902', jsonb_build_object('date','${D0}','roomId','main-9902','co',jsonb_build_object('at',1),'log',${logE(1)})),
    ('tasks','sim-t1', '{"status":"접수","fromDept":"FO","toDept":"FM","title":"시험 업무"}'::jsonb),
    ('tasks','sim-t2', '{"status":"접수","fromDept":"HK","toDept":"FM","title":"시험 업무2"}'::jsonb),
    ('salesMonth','sim-2099-01', '{"x":1}'::jsonb),
    ('naIssue','sim-na1', '{"dev":"ops","uid":"00000000-0000-0000-0000-000000000000"}'::jsonb),
    ('tpl','sim-tpl1', '{"t":"시험","edits":[]}'::jsonb);
  insert into public.branches(id, name) select 'SIMX','시뮬레이션 지점' where not exists (select 1 from public.branches where id='SIMX');
  -- 3) 계정마다 시험. 시험 하나 = 하위 트랜잭션 하나(끝에 일부러 되돌려 서로 영향 없음)
  for a in select * from jsonb_array_elements(accts) loop for p in select * from jsonb_array_elements(probes) loop
    uidt := case when a->>'anon' is null then md5('uhc-sim-${SEED}-' || (a->>'k'))::uuid::text else '' end;
    dd := case a->>'d' when 'MG' then 'FO' else coalesce(a->>'d','FO') end;
    xs := replace(replace(replace(replace(p->>'sql','{K}',lower(a->>'k')),'{DEPT}',dd),'{OTHER}',case dd when 'FO' then 'HK' else 'FO' end),'{UID}',uidt);
    xv := replace(replace(coalesce(p->>'verify',''),'{K}',lower(a->>'k')),'{UID}',uidt);
    ex := (p->'allow') ? (a->>'p');
    begin
      if a->>'anon' is not null then perform set_config('role','anon',true); perform set_config('request.jwt.claims','{"role":"anon"}',true);
      else perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', jsonb_build_object('sub', uidt, 'role','authenticated')::text, true); end if;
      if p->>'kind' = 'read' then execute xs into n; perform set_config('role','none',true); eff := n > 0; v := n::text;
      elsif p->>'kind' = 'call' then execute xs; perform set_config('role','none',true); eff := true; v := '호출됨';
      else execute xs; perform set_config('role','none',true); execute xv into eff; eff := coalesce(eff,false); v := case when eff then '바뀜' else '안 바뀜' end; end if;
      raise exception 'SIMPROBE' using detail = coalesce(eff::text,'false') || '|' || v;
    exception when others then
      get stacked diagnostics msg = message_text, st = returned_sqlstate;
      if msg = 'SIMPROBE' then get stacked diagnostics msg = pg_exception_detail; eff := split_part(msg,'|',1)::boolean; v := split_part(msg,'|',2);
      else eff := false; v := '거절(' || st || ' ' || left(msg, 50) || ')'; end if;
      res := res || jsonb_build_object('acct', a->>'k', 'persona', a->>'p', 'probe', p->>'id', 'title', p->>'title', 'expect', ex, 'got', v, 'pass', case when (p->>'optional')::boolean and v like '거절(42%' and st in ('42P01','42883','22P02') then null else eff = ex end);
    end;
  end loop; end loop;
  -- 4) 순서 · 동시 누름
  for r in select * from jsonb_array_elements(seqs) loop
    begin
      if r->'pre' is not null and r->'pre' <> 'null'::jsonb then
        perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', jsonb_build_object('sub', md5('uhc-sim-${SEED}-' || (r->'pre'->>'as'))::uuid::text, 'role','authenticated')::text, true);
        execute r->'pre'->>'sql'; perform set_config('role','none',true);
      end if;
      perform set_config('role','authenticated',true); perform set_config('request.jwt.claims', jsonb_build_object('sub', md5('uhc-sim-${SEED}-' || (r->>'as'))::uuid::text, 'role','authenticated')::text, true);
      execute r->>'sql' into v; perform set_config('role','none',true);
      if r->>'verify' is not null then execute r->>'verify' into eff; v := v || ' / 모순 ' || coalesce(eff::text,'?'); ok := coalesce(eff,false) = (r->>'expectVerify')::boolean;
      else ok := v = (r->>'expect'); end if;
      raise exception 'SIMPROBE' using detail = ok::text || '|' || v;
    exception when others then
      get stacked diagnostics msg = message_text, st = returned_sqlstate;
      if msg = 'SIMPROBE' then get stacked diagnostics msg = pg_exception_detail; ok := split_part(msg,'|',1)::boolean; v := split_part(msg,'|',2);
      else ok := false; v := '오류(' || st || ' ' || left(msg, 60) || ')'; end if;
      res := res || jsonb_build_object('acct', 'sequence', 'probe', r->>'id', 'title', r->>'title', 'got', v, 'pass', ok, 'known', case when not ok then r->>'known' end);
    end;
  end loop;
  -- 5) 모두 되돌림 + 결과 전달
  -- 결과는 시험별로 묶어 짧게: 맞은 수 + 정답표와 다른 계정(실제 값)
  raise exception 'SIMRESULT%', jsonb_build_object('seed', ${q(SEED)}, 'accounts', ${COUNTED}, 'extra', 3, 'rolledBack', true, 'total', jsonb_array_length(res),
    'probes', (select jsonb_agg(jsonb_build_object('probe', g.probe, 'title', g.title, 'ok', g.ok, 'na', g.na, 'bad', g.bad) order by g.probe) from (
      select x->>'probe' probe, min(x->>'title') title, count(*) filter (where (x->>'pass')::boolean) ok, count(*) filter (where x->'pass' = 'null'::jsonb) na,
             coalesce(jsonb_agg(jsonb_build_object('acct', x->>'acct', 'got', x->>'got', 'known', x->>'known')) filter (where x->>'pass' = 'false'), '[]'::jsonb) bad
      from jsonb_array_elements(res) x group by 1) g))::text;
end $sim$;
`;
process.stdout.write(sql);
