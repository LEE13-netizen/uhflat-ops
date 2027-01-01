// 대표 결정 626 · DB 규칙 0121 — 정산 연동 묶음을 나눠서 저장. 진짜 서버 함수(gsheet-settle/index.ts · settle-sync-core.js)를 로컬 PostgreSQL에 붙여 끝까지 돌린다. 값은 모두 지어낸 것, 구글 · 시험 · 운영 DB 연결 없음.
//   지키는 것: 저장된 글자 = 통째 저장 · 바뀐 조각만 보냄 · 토막 크기 상한(운영에서 가장 큰 묶음의 1.5배까지) · 겹친 실행이 섞이지 않음 · 중간에 끊기면 옛 자료 그대로 · 옛 서버/옛 함수와 섞어 써도 됨 · 묶음별 실패 기록
//   사용: bash tools/qa/sql/sql-run.sh settle-chunks-table.js
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), crypto = require('crypto'), ROOT = path.resolve(__dirname, '../../..'), DB = process.argv[2];
if (!DB || /supabase\.|\.co\b/.test(process.env.PGHOST || '')) { console.log('[FAIL] 로컬 DB 이름이 필요함'); process.exit(1); }
const sql = (q, o) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-d', DB], Object.assign({ input: q, encoding: 'utf8', maxBuffer: 1e8, stdio: ['pipe', 'pipe', 'pipe'] }, o)).trim(), lit = v => typeof v === 'object' ? `$q$${JSON.stringify(v)}$q$::jsonb` : `$q$${v}$q$`;
let bad = 0, n = 0; const ok = (c, t, note) => { n++; if (!c) bad++; console.log(`[${c ? 'PASS' : 'FAIL'}] ${t}${note ? ' — ' + note : ''}`); };
// 서버 함수: 타입만 벗기고 Supabase 연결 자리에 로컬 DB를 끼운다
for (const f of ['settle-sync-core', 'clean-settle-core']) require(ROOT + '/supabase/functions/_shared/' + f + '.js');
const CORE = globalThis.OPS.SettleSyncCore, log = []; let hook = null;
const rpc = async (f, a) => { const size = Buffer.byteLength(JSON.stringify(a)); log.push({ f, a, size }); const h = hook && hook(f, a, log); if (h) return h;
  try { const t = sql(`set role service_role; select to_jsonb(public.${f}(${Object.entries(a || {}).map(([k, v]) => k + ' := ' + lit(v)).join(', ')}))`); return { data: t ? JSON.parse(t) : null, error: null }; }
  catch (e) { const m = String(e.stderr || e), c = (/ERROR:\s+([0-9A-Z]{5})/.exec(m) || [])[1] || 'X'; return { data: null, error: { code: c === '42883' ? 'PGRST202' : c, message: m.slice(0, 200) } }; } };
let handler; const src = fs.readFileSync(ROOT + '/supabase/functions/gsheet-settle/index.ts', 'utf8').replace(/^import .*$/m, '').replace(/^await import\(.*$/gm, ''); process.removeAllListeners('warning');
new Function('Deno', 'adminClient', 'json', 'cors', require('module').stripTypeScriptTypes(src, { mode: 'transform' }))({ env: { get: k => ({ SYNC_CALL_SECRET: 's' })[k] }, serve: h => { handler = h; } }, () => ({ rpc }), (s, b) => new Response(JSON.stringify(b), { status: s }), {});
const YM = CORE.ymAdd(CORE.kstYm(Date.now()), -1), YM0 = CORE.ymAdd(YM, -1);   // 지난달 = 가장 큰 묶음
const send = async (P, bld, ym) => { log.length = 0; const r = await (await handler(new Request('http://x/', { method: 'POST', headers: { 'x-sync-secret': 's' }, body: JSON.stringify({ step: 'put', src_modified: 'm', part: { ym: ym || YM, bld, payload: P, cells: P.cells.length, nights: P.nights.length } }) }))).json(); return Object.assign(r, { pieces: log.filter(x => x.f === 'settle_sheet_piece'), whole: log.some(x => x.f === 'settle_sheet_put') }); };
// 가짜 묶음: k = 1이면 운영에서 가장 큰 묶음(신관 12월, 2.7MB)과 같은 크기 · 같은 모양
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function pack(k, ym, seed) {
  let s = seed || 7; const r = m => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % m; }, h = m => { let x = ''; for (let i = 0; i < m; i++) x += B64[r(64)]; return x; }, dg = m => { let x = ''; for (let i = 0; i < m; i++) x += r(10); return x; };
  const N = x => Math.round(x * k), day = i => ym + '-' + String(1 + i % 28).padStart(2, '0'), CH = ['아고다', '부킹닷컴', '', 'Trip "A"\\'], P = { v: 2, dual: true, spanFail: false, cells: [], nights: [], spans: [], tk: '', memo: {}, r4: {}, ledger: [], checks: [], book: { R: 3, days: { [day(0)]: { misc: 0.5, '기타': null } }, months: {}, issues: [] }, rmap: {} };
  const res = []; for (let i = 0; i < N(2064); i++) res.push(i % 5 ? dg(12) + 'A' : String(10000 + i)); const G = [];
  for (let i = 0; i < N(2000); i++) { const g = h(8); let x = ''; for (let j = 0; j < Math.min(230, 230 * k); j++) x += B64[r(32)]; G.push(g); let t = ''; for (let j = 0; j < 42; j++) t += 'P' + h(8); P.memo[g] = { h: h(8), b: h(8), o: 0, pay: '', rate: '', t, x }; }
  for (let i = 0; i < N(24000); i++) P.tk += 'P' + h(8);
  for (let i = 0; i < N(2122); i++) P.cells.push([day(i), 3201 + i % 240, 100000 + r(200000) + (i % 7 ? 0 : 0.5), CH[i % 3], res[i % res.length], 0, 0, G[i % G.length]]);
  for (let i = 0; i < N(4158); i++) P.nights.push([day(i), 3201 + i % 240, 'sold', (100000 + r(200000)) / 3, CH[i % 4].slice(0, 30), 0, day(i >> 1), 2, res[i % res.length]]);
  for (let i = 0; i < N(1500); i++) P.spans.push([3201 + i % 240, day(i), 2, i]);
  res.forEach(x => { P.r4[x] = x.slice(-4); P.rmap['R' + h(8)] = x; });
  for (let i = 0; i < N(2123); i++) P.ledger.push({ id: res[i % res.length] + 'L' + i, r4: dg(4), rooms: [3201 + i % 240], in: day(i), last: day(i + 1), n: 2, amt: r(900000), ch: CH[i % 3], k: 'sold' });
  for (let i = 0; i < N(200); i++) P.checks.push({ k: 'zero', d: day(i), room: 3201, r4: dg(4) });
  return P;
}
const clone = x => JSON.parse(JSON.stringify(x)), rows = (bld, ym) => sql(`select coalesce(string_agg(part || ' ' || fp || ' ' || md5(data::text) || ' ' || octet_length(data::text), ';' order by part), '') from public.settle_sheet_part where ym = '${ym || YM}' and bld = '${bld}'`), stage = () => +sql('select count(*) from private.settle_sheet_stage');
const month = (bld, ym) => sql(`select fp || ' ' || cells || ' ' || nights || ' ' || payload::text || ' ' || (fail_at is not null) from public.settle_sheet_month where ym = '${ym || YM}' and bld = '${bld}'`);
// 통째 저장으로 넣은 답(다른 달 칸에 넣고 비교 — 글에 달 이름이 없음). 장부 시각은 나눠 저장이 넣은 것과 같게
const wholeOf = P => { sql(`delete from public.settle_sheet_month where ym = '${YM0}'`); const e = sql(`set role service_role; select public.settle_sheet_put(${lit({ branch: 'SEOCHO', ym: YM0, bld: 'main', fp: crypto.createHash('md5').update(JSON.stringify(P)).digest('hex'), payload: P, src_modified: 'm', cells: 1, nights: 1 })})`); return rows('main', YM0); };
const stored = bld => { const L = JSON.parse(sql(`select data from public.settle_sheet_part where ym = '${YM}' and bld = '${bld}' and part = 'ledger'`)).ledger; return L; };
(async () => {
  const P1 = pack(1, YM), kb = x => Math.round(Buffer.byteLength(JSON.stringify(x)) / 1024); let r, w;
  // 1) 같은 글자 · 토막 크기
  r = await send(clone(P1), 'annex'); const LIM = CORE.CHUNK * 1.1;
  ok(r.status === 'ok' && !r.whole && r.pieces.length > 1, '운영에서 가장 큰 묶음과 같은 크기가 나눠서 저장됨', `${kb(P1)}KB → 토막 ${r.pieces.length}번`);
  ok(r.pieces.every(x => x.size <= LIM), '보낸 토막은 모두 상한 안', `가장 큰 것 ${Math.round(Math.max(...r.pieces.map(x => x.size)) / 1024)}KB / ${Math.round(LIM / 1024)}KB`);
  w = wholeOf(Object.assign(clone(P1), { ledger: stored('annex') })); ok(rows('annex') === w, '저장된 글자 · 지문이 통째 저장과 똑같음(조각 4개)', w.split(';').map(x => x.split(' ')[0] + ' ' + x.split(' ')[3]).join(' · '));
  ok(stage() === 0, '저장이 끝나면 토막이 남지 않음');
  // 2) 바뀐 조각만
  const P2 = clone(P1); P2.cells[5][2] += 1000; r = await send(clone(P2), 'annex'); const sent = x => [...new Set(x.pieces.flatMap(y => y.a.p.items.map(i => i.part)))].sort().join();
  ok(r.status === 'ok' && sent(r) === 'base', '금액 한 칸만 바뀌면 금액 조각만 보냄(메모 · 장부 · 점검은 안 보냄)', `${sent(r)} · ${r.pieces.length}번 · ${Math.round(r.pieces.reduce((a, x) => a + x.size, 0) / 1024)}KB`);
  ok(rows('annex') === wholeOf(Object.assign(clone(P2), { ledger: stored('annex') })), '그래도 결과는 통째 저장과 똑같음');
  r = await send(clone(P2), 'annex'); ok(r.status === 'nochange' && !r.pieces.length && !r.whole, '같은 묶음이면 아무 토막도 안 보내고 "받음"만');
  // 3) 옛 서버 함수(통째 저장)와 번갈아 써도 맞음
  const P3 = clone(P2); P3.memo[Object.keys(P3.memo)[0]].h = 'zzzzzzzz'; const L2 = stored('annex');
  sql(`set role service_role; select public.settle_sheet_put(${lit({ branch: 'SEOCHO', ym: YM, bld: 'annex', fp: 'c'.repeat(32), payload: Object.assign(clone(P3), { ledger: L2 }), src_modified: 'm', cells: 1, nights: 1 })})`);
  r = await send(clone(P2), 'annex'); ok(r.status === 'ok' && sent(r).includes('memo') && rows('annex') === wholeOf(Object.assign(clone(P2), { ledger: stored('annex') })), '그 사이 옛 함수가 메모를 바꿔 놓았으면 메모도 다시 보냄', sent(r));
  // 4) 중간에 끊김 · 한도 초과
  const before = rows('annex') + month('annex'), P4 = clone(P2); P4.cells[0][2] = 1; P4.memo[Object.keys(P4.memo)[1]].h = 'yyyyyyyy';
  let k = 0; hook = (f) => f === 'settle_sheet_piece' && ++k >= 3 ? { data: null, error: { code: '57014' } } : null; r = await send(clone(P4), 'annex'); hook = null;
  ok(r.status === 'fail' && rows('annex') === before.slice(0, rows('annex').length) && / true$/.test(month('annex')) && month('annex').slice(0, 32) === before.slice(rows('annex').length, rows('annex').length + 32), '토막 하나가 계속 실패하면 옛 자료 그대로 · 이 묶음에 실패가 남음');
  ok(stage() > 0, '보내다 만 토막은 따로 남아 있음(화면 자료와 섞이지 않음)', stage() + '개');
  sql(`update private.settle_sheet_stage set at = now() - interval '61 minutes'`);
  k = 0; hook = f => f === 'settle_sheet_piece' && ++k === 2 ? { data: null, error: { message: 'fetch failed', code: '' } } : null; r = await send(clone(P4), 'annex'); hook = null;
  ok(r.status === 'ok' && rows('annex') === wholeOf(Object.assign(clone(P4), { ledger: stored('annex') })), '한 번 끊긴 토막은 그 토막만 다시 보내고 저장됨'); ok(stage() === 0 && / false$/.test(month('annex')), '한 시간 지난 토막은 저절로 지워지고, 다시 저장되면 실패 표시도 사라짐');
  hook = (f, a, l) => { if (f !== 'settle_sheet_commit' || l.filter(x => x.f === f).length > 1) return null; sql(`set role service_role; select public.settle_sheet_commit(${lit(a.p)})`); return { data: null, error: { code: '' } }; };
  { const P = clone(P4); P.cells[1][2] = 2; r = await send(P, 'annex'); hook = null; ok(r.status === 'nochange' && rows('annex') === wholeOf(Object.assign(clone(P), { ledger: stored('annex') })), '저장은 됐는데 답을 못 받아 다시 불러도 한 번 저장한 것과 같음'); }
  // 5) 겹친 두 실행: 뒤 실행이 먼저 끝나며 메모를 바꿈 → 앞 실행은 안 보낸 메모를 믿지 않고 모두 다시 보냄
  { const A = clone(P4), B = clone(P4); A.cells[2][2] = 11; B.cells[3][2] = 22; B.memo[Object.keys(B.memo)[2]].h = 'xxxxxxxx'; let once = false, mid = '';
    const H = hook = (f, a) => { if (f !== 'settle_sheet_commit' || once) return null; once = true; const old = JSON.parse(sql(`set role service_role; select public.settle_sheet_srv('SEOCHO', '${YM}', 'annex')`)); mid = 'wait'; return (async () => { await CORE.savePart(rpc, { branch: 'SEOCHO', ym: YM, bld: 'annex', fp: 'b'.repeat(32), src_modified: 'B', cells: 1, nights: 1 }, Object.assign(clone(B), { ledger: old.ledger }), old.parts); mid = rows('annex'); return rpc(f, a); })(); };
    r = await send(clone(A), 'annex'); hook = null;
    ok(r.status === 'ok' && mid.length > 9 && rows('annex') !== mid && rows('annex') === wholeOf(Object.assign(clone(A), { ledger: stored('annex') })) && sent(r).includes('memo'), '두 실행이 겹쳐도 섞이지 않음(마지막 실행의 묶음 그대로)'); ok(stage() === 0, '겹친 뒤에도 토막이 남지 않음'); }
  // 6) 덜 온 토막 · 꼴이 다른 토막
  { const was = rows('annex') + month('annex'), run = crypto.randomUUID(), pl = await CORE.planPieces(clone(P1), {}), H = { branch: 'SEOCHO', ym: YM, bld: 'annex', fp: 'd'.repeat(32), src_modified: 'x', cells: 1, nights: 1 };
    for (const items of pl.batches.slice(1)) await rpc('settle_sheet_piece', { p: { run, items } }); let c = await rpc('settle_sheet_commit', { p: { ...H, run, parts: pl.parts } });
    ok(c.data && c.data.stale && rows('annex') + month('annex') === was, '토막이 덜 왔으면 바꾸지 않음', JSON.stringify(c.data));
    c = await rpc('settle_sheet_piece', { p: { run, items: [{ part: 'base', k: 'cells', seq: 0, kind: 'a', data: { a: 1 } }] } }); const c2 = await rpc('settle_sheet_piece', { p: { run, items: [{ part: 'nope', k: 'cells', seq: 0, kind: 'v', data: 1 }] } }), c3 = await rpc('settle_sheet_commit', { p: { ...H, run, parts: { base: { fp: 'a', n: 0 } } } });
    ok(c.error && c2.error && c3.error && rows('annex') + month('annex') === was, '꼴이 다른 토막 · 모르는 조각 · 빠진 조각 목록은 거절', [c, c2, c3].map(x => x.error && x.error.code).join()); }
  { const was = rows('annex'); const c = await rpc('settle_sheet_put', { p: { branch: 'SEOCHO', ym: YM, bld: 'annex', fp: 'e'.repeat(32), payload: { v: 1 }, cells: 1, nights: 1 } }); ok(c.error && rows('annex') === was, '"같은 묶음" 표시가 그 사이 바뀐 자료를 지우지 않음', c.error && c.error.code); }
  // 7) 1.5배 크기
  { const P = pack(1.5, YM, 11), t0 = Date.now(), T = []; hook = () => { T.push(Date.now()); return null; }; r = await send(clone(P), 'main'); hook = null; const end = Date.now(), d = T.map((x, i) => (T[i + 1] || end) - x);
    ok(r.status === 'ok' && !r.whole && r.pieces.every(x => x.size <= LIM), '가장 큰 묶음의 1.5배도 토막마다 상한 안', `${kb(P)}KB → ${r.pieces.length}번, 가장 큰 것 ${Math.round(Math.max(...r.pieces.map(x => x.size)) / 1024)}KB · 참고: 한 번 부르는 데 가장 오래 ${Math.max(...d)}ms · 전체 ${end - t0}ms`);
    ok(rows('main') === wholeOf(Object.assign(clone(P), { ledger: stored('main') })), '1.5배도 저장된 글자가 통째 저장과 똑같음'); }
  // 8) 실패는 그 묶음에만, 다음 묶음의 성공이 지우지 않음
  { hook = f => f === 'settle_sheet_piece' ? { data: null, error: { code: '57014' } } : null; const A = clone(P1); A.cells[0][2] = 7; await send(A, 'annex'); hook = null; const M = pack(0.1, YM0); const r2 = await send(clone(M), 'annex', YM0);
    const st = sql(`select coalesce(last_code, '-') from public.sync_state where source = 'settle'`), u = crypto.randomUUID(), u2 = crypto.randomUUID(), ask = x => sql(`set role authenticated; select set_config('request.jwt.claims', '{"sub":"${x}","role":"authenticated"}', false), set_config('request.jwt.claim.sub', '${x}', false); select public.settle_sheet_fails()`).split('\n').pop();
    sql(`insert into auth.users (id) values ('${u}'), ('${u2}'); insert into public.profiles (user_id, login_id, auth_email, name, dept_id, role, lead, must_change_pin, active) select x.id::uuid, x.l, x.l || '@x', '시험', (select id from public.departments where code = x.d and branch_id = 'SEOCHO'), 'staff', false, false, true from (values ('${u}', 't.fo', 'FO'), ('${u2}', 't.hk', 'HK')) x(id, l, d)`);
    const F = JSON.parse(ask(u)); let hk = ''; try { ask(u2); } catch (e) { hk = String(e.stderr); }
    ok(r2.status === 'ok' && st === '-' && F.length === 1 && F[0].ym === YM && F[0].bld === 'annex' && /^신관 \d+월 저장 실패\(57014\)$/.test(F[0].msg), '신관 한 묶음만 실패하고 다음 묶음이 성공해도 화면이 그 묶음을 앎', JSON.stringify([r2.status, r2.msg, st, F.map(x => [x.ym, x.bld, x.msg])])); ok(/42501/.test(hk), '실패 목록은 정산 자료를 보는 사람만'); }
  // 9) 권한
  ok(sql(`select string_agg(r || ':' || has_function_privilege(r, 'public.settle_sheet_piece(jsonb)', 'execute') || has_function_privilege(r, 'public.settle_sheet_commit(jsonb)', 'execute') || has_function_privilege(r, 'private.settle_sheet_mark(jsonb)', 'execute'), ' ' order by r) from unnest(array['anon','authenticated','service_role']) r`) === 'anon:falsefalsefalse authenticated:falsefalsefalse service_role:truetruefalse', '나눠 저장 함수는 서버 함수만 부름');
  ok(sql(`select bool_or(has_table_privilege(r, 'private.settle_sheet_stage', x)) from unnest(array['anon','authenticated','service_role']) r, unnest(array['select','insert','update','delete']) x`) === 'f' && sql(`select relrowsecurity from pg_class where oid = 'private.settle_sheet_stage'::regclass`) === 't', '토막 표는 아무도 직접 못 읽고 못 씀');
  // 10) 새 서버 함수 + 옛 DB(되돌림 파일) → 통째 저장, 자료 그대로. 다시 올려도 같음
  { const was = rows('main') + rows('annex'); sql(fs.readFileSync(ROOT + '/supabase/rollback/0121_settle_chunks.down.sql', 'utf8')); ok(rows('main') + rows('annex') === was, '되돌려도 저장된 자료는 그대로');
    const A = clone(P1); A.cells[9][2] = 99; r = await send(clone(A), 'annex'); ok(r.status === 'ok' && r.whole, '규칙이 없는 서버에서는 통째로 저장'); const L = stored('annex'); r = await send(clone(A), 'annex'); ok(r.status === 'nochange', '규칙이 없는 서버에서도 같은 묶음은 "받음"만');
    const up = fs.readFileSync(ROOT + '/supabase/migrations/0121_settle_chunks.sql', 'utf8'), b4 = rows('annex'); sql(up); sql(up); ok(rows('annex') === b4, '규칙을 두 번 올려도 자료 그대로'); A.cells[9][2] = 100; r = await send(clone(A), 'annex'); ok(r.status === 'ok' && !r.whole && rows('annex') === wholeOf(Object.assign(clone(A), { ledger: stored('annex') })), '다시 올린 뒤에는 나눠 저장'); }
})().catch(e => { bad++; console.log('[FAIL] ' + String(e.stderr || e.stack || e).slice(0, 900)); }).finally(() => { console.log(bad ? `실패 ${bad} / ${n}` : `통과 ${n}`); process.exit(bad ? 1 : 0); });
