// 표 시험(대표 결정 624): 멈춘 새해 예약표 쪽으로 저장된 손님 줄 · 객실 상태가, 지금 쓰는 예약표만 읽게 바꾼 뒤 첫 연동 한 번으로 돌아오는지.
//   진짜 서버 함수(gsheet-resv/index.ts)를 진짜 저장 함수(guest_put_sync · gsheet_apply_resv)가 든 로컬 PostgreSQL에 붙여 끝까지 돌린다. 구글 · 시험 · 운영 DB 연결 없음, 값은 모두 지어낸 것.
//   사용: bash tools/qa/sql/sql-run.sh book-year-table.js   (날짜는 DB의 오늘 기준. 12/20 ~ 2월 말이면 두 해 파일을 함께 읽던 길로, 아니면 같은 내용의 파일 하나로 "틀린 상태"를 만든다)
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path'), ROOT = path.resolve(__dirname, '../../..'), T0 = process.argv[2], X = 'by_' + process.pid;
if (!T0 || /supabase\.|\.co\b/.test(process.env.PGHOST || '')) { console.log('[FAIL] 로컬 DB 이름이 필요함'); process.exit(1); }
const sql = (db, q) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', db], { input: q, encoding: 'utf8', maxBuffer: 1e8, stdio: ['pipe', 'pipe', 'pipe'] }).trim(), lit = v => v === null || v === undefined ? 'null' : typeof v === 'object' ? `$q$${JSON.stringify(v)}$q$::jsonb` : `$q$${v}$q$`;
let fail = 0, n = 0, DB = ''; const eq = (nm, g, x) => { n++; g = JSON.stringify(g) || '없음'; x = JSON.stringify(x); if (g !== x) { fail++; console.log(`[FAIL] ${nm}\n   나온 것 ${g.slice(0, 700)}\n   맞는 것 ${x.slice(0, 700)}`); } };
// 서버 함수 불러오기: 타입만 벗기고, Supabase 연결 자리에 로컬 DB를 끼운다
global.window = undefined; delete global.window; for (const f of ['seocho-ct', 'rooms', 'resv-sync-core']) require(ROOT + '/supabase/functions/_shared/' + f + '.js');
const CORE = OPS.ResvSyncCore, pick0 = CORE.pickFile, BM = { main: 'main', annex: 'annex' }, add = CORE.addDays;
const rpc = (f, a) => { const p = (async () => { try { const t = sql(DB, `set role service_role; select to_jsonb(public.${f}(${Object.entries(a || {}).map(([k, v]) => k + ' := ' + lit(v)).join(', ')}))`); return { data: t ? JSON.parse(t) : null, error: null }; } catch (e) { return { data: null, error: { code: 'X', message: String(e.stderr || e).slice(0, 300) } }; } })(); p.abortSignal = () => p; return p; };
const admin = { rpc, from: t => ({ select: c => ({ eq: (k, v) => ({ maybeSingle: async () => { const r = sql(DB, `select to_jsonb(x) from (select ${c} from public.${t} where ${k} = '${v}') x`); return { data: r ? JSON.parse(r) : null, error: null }; } }) }) }) };
let handler; const src = fs.readFileSync(ROOT + '/supabase/functions/gsheet-resv/index.ts', 'utf8').replace(/^import .*$/m, '').replace(/^await import\(.*$/gm, ''); process.removeAllListeners('warning');
const js = require('module').stripTypeScriptTypes(src, { mode: 'transform' });
new Function('Deno', 'adminClient', 'json', 'cors', js)({ env: { get: k => ({ SYNC_CALL_SECRET: 's', SUPABASE_URL: 'https://vtlzettgvppkjrvipvyj.local' })[k] }, serve: h => { handler = h; } }, () => admin, (s, b) => new Response(JSON.stringify(b), { status: s }), {});
const post = async b => (await handler(new Request('http://x/', { method: 'POST', headers: { 'x-sync-secret': 's' }, body: JSON.stringify(b) }))).json();
// 예약표: { 호수: [[시작(오늘 기준 날), 밤 수, 손님번호]] }. 손님번호 하나 = 성함 · 예약번호 · 전화 하나
const T = sql(T0, `select (now() at time zone 'Asia/Seoul')::date`), D = k => add(T, k), G = i => ({ name: '가짜' + '가나다라마바사아자차카타파하'[i % 14] + '갸냐댜랴먀뱌샤야쟈챠캬탸퍄햐'[Math.floor(i / 14) % 14], resNo: 'TT' + (100000 + i), phones: ['0109' + String(1000000 + i)] });
const y1 = +T.slice(0, 4) + (T.slice(5) >= '12-20' ? 1 : 0), Y1 = y1 + '-01-01', season = T.slice(5) >= '12-20' || T.slice(5) < '03-01', BK = !season && [CORE.BOOK_YEAR, CORE.BOOK_YEAR + 1].includes(+T.slice(0, 4)) ? CORE.BOOK_YEAR : y1 - 1;   // BK = 지금 쓰는 예약표의 해(스위치를 나중에 끄거나 해가 지나도 이 시험은 켠 때를 본다)
const cells = (L, from) => { const o = {}; L.forEach(([k, len, i]) => { let s = D(k); const e = D(k + len - 1), g = G(i), ids = ['b' + i.toString(36), 'n' + i.toString(36), 'p' + i.toString(36)]; if (e < (from || '')) return; if (from && s < from) s = from;
  while (s <= e) { const me = new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7), 0)).toISOString().slice(0, 10), z = me < e ? me : e; o[s] = { s, e: z, ch: '아고다', ext: false, txt: '', z: false, a: 1, cci: '', cco: '', ids, g }; s = add(z, 1); } }); return o; };
const wire = (S, tab, from) => ({ main: { rooms: Object.fromEntries(Object.entries(S).map(([no, L], i) => [no, { dong: 'A', label: 'T', cells: cells(L, from), rows: { [tab + '(본관)']: i + 5 } }])) } });
const base = {}; for (let i = 0; i < 40; i++) base[301 + i] = [[-40, 5, 500 + i], [-3, i % 3 ? 5 : 3, i], [i % 3 ? 3 : 1, 2, 100 + i], [6, 3, 200 + i]];
const LIVE = JSON.parse(JSON.stringify(base)), OLD = JSON.parse(JSON.stringify(base));   // LIVE = 직원이 계속 고치는 예약표 · OLD = 그 전에 베껴 멈춘 새해 예약표
LIVE[301][3] = [6, 1, 201 - 1]; LIVE[302].push([9, 1, 900]);                                     // 박수 줄음 · 새 예약(범위 밖이라 손님 줄은 없음)
OLD[303][2] = [3, 2, 700]; LIVE[303][2] = [3, 2, 701];                                           // 같은 방 · 같은 날 손님이 바뀜
LIVE[304].splice(2, 1);                                                                          // 취소
{ const m = LIVE[305].splice(2, 1)[0]; LIVE[341] = [m]; OLD[341] = []; base[341] = []; }         // 방 이동
OLD[306].splice(2, 1); OLD[309].splice(2, 1);                                                    // 멈춘 표에는 없는 예약(특이사항 · 사람이 고친 성함이 붙어 있음)
LIVE[308][1] = [-3, 6, 8 - 1]; LIVE[308][2] = [3, 2, 107]; OLD[308][1] = [-3, 4, 7]; LIVE[308][2][0] = 4;   // 묵는 손님이 연장
const A = m => ({ id: 'fA', name: `01. ${y1 - 1} [가짜] 예약표`, modifiedTime: m }), B = m => ({ id: 'fB', name: `01. ${y1} [가짜] 예약표`, modifiedTime: m }), at = h => new Date(Date.parse(sql(DB, 'select now()')) - h * 3600e3).toISOString();
const clock = () => { const t = Date.parse(sql(DB, `select to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`)); Date.now = () => t; };
// 스크립트가 하는 그대로: file로 묻고, 답대로 읽어 data로 보냄
async function sync(files, what) { clock(); sql(DB, `update public.sync_state set last_try_at = null where source = 'resv'`); const f = await post({ step: 'file', v: 2, files }); if (f.status !== 'need') return f; const c = { step: 'data', files, file: f.file, today: CORE.kstDate(Date.now()) };
  const r = await post(Object.assign(c, f.parts ? { v: 2, parts: [{ id: 'fA', stays: wire(what.fA, y1 - 1), hid: {} }, { id: 'fB', stays: wire(what.fB, y1, Y1), hid: {} }] } : { stays: wire(what[f.file.id], y1 - 1), hid: {} })); return Object.assign(r, { two: !!f.parts }); }
const live = () => JSON.parse(sql(DB, `select coalesce(jsonb_agg(jsonb_build_array(room_id, ci_date, plan_out, name, res_no, phone1) order by room_id, ci_date), '[]') from public.guest_info where gone_at is null`)), board = () => JSON.parse(sql(DB, `select jsonb_object_agg(id, data -> 'rooms') from public.ops_docs where col = 'roomDays' and id >= '${T}'`));
const fresh = nm => { DB = X + nm; sql('postgres', `create database ${DB} template ${T0}`); }, off = () => { CORE.pickFile = (f, t) => pick0(f, t, 0); }, on = () => { CORE.pickFile = (f, t) => pick0(f, t, BK); };
(async () => {
  // 정답 = 처음부터 지금 쓰는 예약표만 읽은 DB
  fresh('_t'); on(); const own = y => [Object.assign(A(at(1)), { name: `01. ${BK} [가짜] 예약표` })]; let r = await sync(own(), { fA: LIVE }); eq('정답 DB 첫 반영', [r.status, r.two, r.msg || ''], ['ok', false, '']); const want = live(), wantB = board(); eq('정답 줄이 충분함', want.length > 100, true);
  fresh('_a');
  r = await sync(own(), { fA: base }); eq('멈추기 전 예약표', [r.status, r.msg || ''], ['ok', '']);
  sql(DB, `update public.guest_info set note = '늦은 도착', note_at = now() where room_id = 'main-306' and ci_date = '${D(3)}'; update public.guest_info set name = '사람이 고침', locked = '{name}' where room_id = 'main-309' and ci_date = '${D(3)}';`);
  // 틀린 상태 만들기: 새해 예약표가 원본이 된 때
  const seen = [A(at(0.5)), B(at(30))]; if (season) { off(); r = await sync(seen, { fA: LIVE, fB: OLD }); eq('새해 예약표를 함께 읽는 길', r.two, true); } else r = await sync([Object.assign(own()[0], { modifiedTime: at(0.5) })], { fA: OLD });
  const bad = live(); if (!season || D(3) >= Y1) { eq('고치기 전에는 정답과 다름', JSON.stringify(bad) !== JSON.stringify(want), true); eq('멈춘 표에 없는 예약은 사라짐', bad.some(x => x[0] === 'main-306' && x[1] === D(3)), false); }
  // 스위치를 켠 뒤 첫 연동. 예약표는 그동안 아무도 고치지 않음(수정 시각 그대로)
  on(); const files = season ? seen : [Object.assign(own()[0], { modifiedTime: at(0.2) })];
  { r = await sync(files, { fA: LIVE }); eq('첫 연동: 멈추지 않고(확인 대기 0) 파일 하나로 반영', [r.status, r.hold, r.two, r.guests && r.guests.goneHold, r.guests && r.guests.goneCurHold], ['ok', false, false, null, null]);
    const fix = x => x[0] === 'main-309' && x[1] === D(3) ? [x[0], x[1], x[2], G(108).name, x[4], x[5]] : x;
    eq('손님 줄이 지금 쓰는 예약표와 똑같아짐(방 · 입실일 · 퇴실일 · 성함 · 예약번호 · 전화)', live().map(fix), want); eq('객실 상태(오늘 · 내일)도 똑같음', board(), wantB);
    eq('특이사항 · 사람이 고친 성함이 남음', sql(DB, `select string_agg(coalesce(note, name), ',' order by room_id) from public.guest_info where gone_at is null and ci_date = '${D(3)}' and room_id in ('main-306', 'main-309')`), '늦은 도착,사람이 고침');
    eq('한 방 한 밤에 살아 있는 줄이 둘인 곳 0', sql(DB, `select count(*) from public.guest_info a join public.guest_info b on a.room_id = b.room_id and a.id < b.id and a.gone_at is null and b.gone_at is null and a.ci_date < b.plan_out and b.ci_date < a.plan_out`), '0');
    eq('화면이 볼 표시: 읽은 예약표의 해 · 한 해만 · 알림 0', JSON.parse(sql(DB, `select data -> 'yr' from public.ops_docs where col = 'stayIndex' and id = 'main'`) || 'null'), { src: BK, two: false, hold: 1, warn: [] });
    { const b4 = live(); r = await post({ step: 'data', v: 2, files, file: { id: 'fA' }, today: CORE.kstDate(Date.now()), parts: [{ id: 'fA', stays: wire(LIVE, y1 - 1), hid: {} }, { id: 'fB', stays: wire(OLD, y1, Y1), hid: {} }] }); eq('배포 순간 두 파일을 읽던 실행이 끝에 도착해도 지금 쓰는 예약표 것만', [r.status, JSON.stringify(live()) === JSON.stringify(b4)], ['ok', true]); }
    eq('다음 확인은 "변경 없음"(경고 아님)', [(await sync(files, {})).status, sql(DB, `select fail_streak || ' ' || coalesce(last_code, '-') from public.sync_state where source = 'resv'`)], ['nochange', '0 -']); }
})().catch(e => { fail++; console.log('[FAIL] ' + String(e.stderr || e.stack || e).slice(0, 900)); }).finally(() => { for (const x of ['_t', '_a']) try { sql('postgres', `drop database if exists ${X + x} with (force)`); } catch (e) {} console.log(fail ? '실패 ' + fail + ' / ' + n : '통과 ' + n); process.exit(fail ? 1 : 0); });
