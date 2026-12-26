// web/store-supabase.js 실시간 허브 시험(가짜 Supabase) — docs/동시사용-50명-점검.md 11-3 문제 1 고침 확인
//   ① 구독 응답(SUBSCRIBED) 뒤 · DB 변경 구독 준비(system ok) 전에 생긴 기록 → system ok 때 다시 받아 보임
//   ② system error("Too many database timeouts") → 잠시 뒤 새 구독, 그동안 바뀐 줄만 받기로 보임
//   ③ 전체 받기 도중 온 실시간 알림 → 받기가 끝나도 사라지지 않음
//   ④ 실시간이 아무것도 안 보내도 정해진 간격의 "바뀐 줄만 받기"로 보임 · 지운 줄은 전체 받기로 빠짐
//   ⑥~⑮ 다시 붙기를 가볍게(2026-12-24): 바뀐 줄만 · 지운 줄 · 자정 · 기기 시계 · 같은 시각 겹쳐 읽기 · 저장 순서 · 간격
//   ⑤ 화면 하나가 여는 DB 변경 구독 = 1개(모음이 많아도)
global.window = global; global.document = { addEventListener() {}, hidden: false }; global.addEventListener = () => {}; global.dispatchEvent = () => {}; global.Event = function () {};
const ROOT = process.argv[2] || require('path').resolve(__dirname, '../..');
require(ROOT + '/js/store.js'); require(ROOT + '/web/store-supabase.js');
const RE0 = Object.assign({}, OPS.RT.RE), RE = OPS.RT.RE; const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const rec = (id, ok, note) => { if (!ok) fails++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
function fakeSb() {
  Object.assign(RE, RE0);   // 설정은 한 곳(OPS.RT.RE)이라 묶음마다 처음 값으로
  const server = new Map(); let clock = Date.parse('2026-12-19T00:00:00Z');
  const put = (col, id, data) => { clock += 1000; server.set(col + '|' + id, { col, id, data, updated_at: new Date(clock).toISOString() }); };
  const sb = { server, put, chans: [], removed: 0, fetchDelay: 0, fetches: 0, deltas: 0, deltaDelay: 0,
    del(col, id) { server.delete(col + '|' + id); },
    channel(name) { const ch = { name, hs: [], on(t, f, h) { ch.hs.push({ t, f, h }); return ch; }, subscribe(cb) { ch.cb = cb; sb.chans.push(ch); if (!(sb.joinDelay < 0)) setTimeout(() => cb('SUBSCRIBED'), sb.joinDelay || 0); return ch; },
      sys(p) { ch.hs.filter(x => x.t === 'system').forEach(x => x.h(p)); }, pg(p) { ch.hs.filter(x => x.t === 'postgres_changes').forEach(x => x.h(p)); } }; return ch; },
    removeChannel(ch) { ch.dead = true; sb.removed++; },
    from() { const q = { f: {} }; const o = {
      select() { return o; }, in(k, v) { q.in = v; return o; }, or(v) { q.or = v; return o; }, eq(k, v) { q.f[k] = v; return o; }, gte(k, v) { q.gte = v; return o; }, order() { return o; },
      async limit(n) {
        if (q.in) { sb.fetches++; if (sb.failMulti) return { data: null, error: sb.failMulti };
          const m = q.or && q.or.match(/^col\.gt\."(.*?)",and\(col\.eq\."(.*?)",id\.gt\."(.*)"\)$/), un = v => v.replace(/\\(.)/g, '$1'), cmp = (x, y) => x.col < y.col ? -1 : x.col > y.col ? 1 : x.id < y.id ? -1 : x.id > y.id ? 1 : 0;
          const all = [...server.values()].filter(r => q.in.includes(r.col) && (!m || cmp(r, { col: un(m[1]), id: un(m[3]) }) > 0)).sort(cmp).slice(0, n).map(r => Object.assign({}, r));
          if (sb.afterPage) sb.afterPage(sb.fetches); if (sb.fetchDelay) await wait(sb.fetchDelay); return { data: all, error: null }; }
        sb.deltas++; sb.gte = q.gte; const snap = [...server.values()].filter(r => r.updated_at >= q.gte).sort((a, z) => a.updated_at < z.updated_at ? -1 : 1).slice(0, n).map(r => Object.assign({}, r)); if (sb.deltaDelay) await wait(sb.deltaDelay); return { data: snap, error: null }; },
      async range(a, z) { sb.fetches++; if (sb.failCol === q.f.col) return { data: null, error: { message: 'Failed to fetch' } }; const snap = [...server.values()].filter(r => r.col === q.f.col && (!q.f['data->>date'] || r.data.date === q.f['data->>date'])).map(r => Object.assign({}, r)); if (sb.fetchDelay) await wait(sb.fetchDelay); return { data: snap, error: null }; } }; return o; },
    rpc: async () => ({ data: null, error: null }) };
  return sb;
}
const live = sb => sb.chans.filter(c => !c.dead);
(async () => {
  // ① + ⑤
  { const sb = fakeSb(), be = OPS.Store.makeSupabaseBackend(sb); let L = [];
    ['tasks', 'deliveries', 'stock', 'lostFound', 'handoffs'].forEach(c => be.watch(c, c === 'deliveries' ? (l => { L = l; }) : () => {}));
    be.watchWhere('roomSvc', 'date', '2026-12-19', () => {});
    await wait(20);
    rec('⑤ 모음 5개 + 날짜 거르기 1개 → DB 변경 구독 1개', live(sb).length === 1 && live(sb)[0].hs.filter(x => x.t === 'postgres_changes').length === 1, `구독 ${live(sb).length}개`);
    sb.put('deliveries', 'd1', { roomId: 'main-1203' });   // 틈(구독 응답 뒤, DB 구독 준비 전) — 알림 없음
    await wait(20); const before = L.length;
    live(sb)[0].sys({ extension: 'postgres_changes', status: 'ok', message: 'Subscribed to PostgreSQL' });
    await wait(20);
    rec('① system ok 전에 생긴 불출 → system ok 뒤 목록에 보임', before === 0 && L.some(x => x.id === 'd1'), `전 ${before}건 → 뒤 ${L.length}건`); }
  // ②
  { const sb = fakeSb(), be = OPS.Store.makeSupabaseBackend(sb); RE.hold = 30; let L = [];
    sb.put('deliveries', 'd0', {}); be.watch('deliveries', l => { L = l; }); await wait(20);
    const c1 = live(sb)[0]; c1.sys({ extension: 'postgres_changes', status: 'error', message: '{:error, "Too many database timeouts"}' });
    rec('② system error → 연결 표시 down', OPS.Conn.state === 'down', OPS.Conn.state);
    sb.put('deliveries', 'd2', { roomId: 'main-1303' });
    await be._rt.tick();   // 문제 있을 때: 20초 간격 바뀐 줄만 받기(시험은 간격을 0으로)
    be._rt.RE.deltaBad = 0; await be._rt.tick(); await wait(10);
    rec('② 구독이 죽어 있는 동안에도 바뀐 줄만 받기로 보임', L.some(x => x.id === 'd2'), `목록 ${L.map(x => x.id)} · 바뀐 줄 받기 ${sb.deltas}번`);
    await wait(80);
    const c2 = live(sb)[0];
    rec('② 잠시 뒤 새로 구독(옛 구독은 닫음)', c1.dead && c2 && c2 !== c1, `닫은 구독 ${sb.removed} · 새 구독 ${c2 && c2.name}`);
    sb.put('deliveries', 'd3', {}); c2.sys({ extension: 'postgres_changes', status: 'ok' }); await wait(20);
    rec('② 새 구독 system ok → 다시 받아 맞춤 · 연결 ok', L.some(x => x.id === 'd3') && OPS.Conn.state === 'ok', `목록 ${L.length}건 · ${OPS.Conn.state}`); }
  // ③
  { const sb = fakeSb(), be = OPS.Store.makeSupabaseBackend(sb); let L = [];
    be.watch('deliveries', l => { L = l; }); await wait(20);
    sb.fetchDelay = 40; const c = live(sb)[0];
    c.sys({ extension: 'postgres_changes', status: 'ok' });   // 전체 받기 시작(옛 사본을 들고 40ms 걸림)
    await wait(5);
    sb.put('deliveries', 'd4', { roomId: 'main-1313' }); c.pg({ eventType: 'INSERT', new: Object.assign({}, sb.server.get('deliveries|d4')) });
    await wait(80);
    rec('③ 전체 받기 도중 온 알림이 받기 끝난 뒤에도 남음', L.some(x => x.id === 'd4'), `목록 ${L.map(x => x.id)}`); }
  // ④
  { const sb = fakeSb(), be = OPS.Store.makeSupabaseBackend(sb); let L = [], W = [];
    sb.put('deliveries', 'd5', {}); be.watch('deliveries', l => { L = l; }); be.watchWhere('roomSvc', 'date', '2026-12-19', l => { W = l; });
    await wait(20); live(sb)[0].sys({ extension: 'postgres_changes', status: 'ok' }); await wait(20);
    sb.put('deliveries', 'd6', {}); sb.put('roomSvc', '2026-12-19__main-1203', { date: '2026-12-19', memo: 'x' }); sb.put('roomSvc', '2026-12-18__main-1203', { date: '2026-12-18' });
    be._rt.RE.delta = 0; await be._rt.tick();
    rec('④ 알림 없이 바뀐 불출 · 청소 기록 → 바뀐 줄만 받기로 보임(다른 날짜는 안 들어옴)', L.some(x => x.id === 'd6') && W.length === 1, `불출 ${L.length} · 청소 ${W.map(x => x.id)}`);
    sb.del('deliveries', 'd5'); be._rt.RE.full = 0; await be._rt.tick(); await wait(20);
    rec('④ 지운 줄은 전체 받기(10분 간격)로 빠짐', !L.some(x => x.id === 'd5'), `목록 ${L.map(x => x.id)}`); }
  // ── 2026-12-24 다시 붙기를 가볍게(docs/동시사용-50명-점검.md 12장) ──
  const OKMSG = { extension: 'postgres_changes', status: 'ok' };
  const up = async (cols, seed) => { const sb = fakeSb(); (seed || []).forEach(x => sb.put(...x)); const be = OPS.Store.makeSupabaseBackend(sb), L = {}; cols.forEach(c => be.watch(c, l => { L[c] = l; })); await wait(10); live(sb)[0].sys(OKMSG); await wait(10); return { sb, be, L, ch: live(sb)[0] }; };
  const has = (l, id) => (l || []).some(x => x.id === id);
  // ⑥ 다시 붙기 = 바뀐 줄만
  { const cols = ['tasks', 'deliveries', 'stock', 'lostFound', 'handoffs', 'settings'], { sb, be, L, ch } = await up(cols, cols.map(c => [c, 'a', { v: 1 }]));
    rec('⑥ 첫 접속: 모음 6개를 요청 1번으로 받음(예전 12번)', sb.fetches === 1, `전체 받기 요청 ${sb.fetches} · 바뀐 줄 ${sb.deltas}`);
    ch.cb('CHANNEL_ERROR'); sb.put('deliveries', 'gap', {}); sb.put('tasks', 'a', { v: 2 }); sb.del('stock', 'a'); sb.fetches = sb.deltas = 0;
    ch.cb('SUBSCRIBED'); ch.sys(OKMSG); await wait(20);
    rec('⑥ 다시 붙기: 전체 받기 0번 · 바뀐 줄 1~2번으로 끊긴 동안 생긴 것 · 고친 것 모두 보임', sb.fetches === 0 && sb.deltas >= 1 && sb.deltas <= 2 && has(L.deliveries, 'gap') && L.tasks[0].v === 2, `전체 ${sb.fetches} · 바뀐 줄 ${sb.deltas}`);
    rec('⑥ 라이브러리가 스스로 다시 붙으면 새 구독을 만들지 않음', !be._rt.state().retrying && live(sb).length === 1, JSON.stringify(be._rt.state()));
    const w = be._rt.state().soonAt - Date.now();
    rec('⑥ 지운 줄: 다시 붙은 뒤 1~3분 사이 전체 받기 예약', has(L.stock, 'a') && w > 55e3 && w <= 180e3, `${Math.round(w / 1000)}초 뒤`);
    const now = Date.now; Date.now = () => now() + 181e3; await be._rt.tick(); Date.now = now; await wait(20);
    rec('⑥ 그 전체 받기로 지운 줄이 빠짐', !has(L.stock, 'a') && sb.fetches === 1, `받기 ${sb.fetches}`); }
  // ⑦ 날짜별 모음(자정 넘김): 어제 방 → 오늘로 바뀐 줄은 어제 목록에서 빠지고, 새 날짜 목록은 따로 받음
  { const D1 = '2026-12-24', D2 = '2026-12-25', sb = fakeSb(); sb.put('roomSvc', 'x', { date: D1 }); const be = OPS.Store.makeSupabaseBackend(sb); let A, B; be.watchWhere('roomSvc', 'date', D1, l => { A = l; }); await wait(10); const ch = live(sb)[0]; ch.sys(OKMSG); await wait(10);
    ch.cb('CHANNEL_ERROR'); sb.put('roomSvc', 'y', { date: D2 }); sb.put('roomSvc', 'z', { date: D1 }); sb.put('roomSvc', 'x', { date: D2 });
    be.watchWhere('roomSvc', 'date', D2, l => { B = l; }); ch.cb('SUBSCRIBED'); ch.sys(OKMSG); await wait(20);
    rec('⑦ 끊긴 사이 자정을 넘겨도 어제 · 오늘 목록이 섞이지 않음', A.length === 1 && has(A, 'z') && B.length === 2 && has(B, 'x') && has(B, 'y'), `어제 ${A.map(x => x.id)} · 오늘 ${(B || []).map(x => x.id)}`); }
  // ⑧ 기기 시계가 틀림(하루 빠름 · 하루 느림)
  for (const off of [864e5, -864e5]) { const now = Date.now; Date.now = () => now() + off;
    const { sb, L, ch } = await up(['deliveries'], [['deliveries', 'a', {}]]); ch.cb('CHANNEL_ERROR'); sb.put('deliveries', 'gap', {}); ch.cb('SUBSCRIBED'); await wait(20); Date.now = now;
    rec(`⑧ 기기 시계가 하루 ${off > 0 ? '빠름' : '느림'} → 끊긴 동안 생긴 줄 보임`, has(L.deliveries, 'gap'), `시작점 ${sb.gte}`); }
  // ⑨ 서버 시각 경계: 마지막으로 본 줄과 같은 시각 · 그보다 조금 이른 시각(늦게 끝난 저장)
  { const { sb, L, ch } = await up(['deliveries'], [['deliveries', 'a', {}]]); const at = sb.server.get('deliveries|a').updated_at; ch.cb('CHANNEL_ERROR');
    sb.server.set('deliveries|same', { col: 'deliveries', id: 'same', data: {}, updated_at: at }); sb.server.set('deliveries|late', { col: 'deliveries', id: 'late', data: {}, updated_at: new Date(Date.parse(at) - 90e3).toISOString() });
    ch.cb('SUBSCRIBED'); await wait(20);
    rec('⑨ 같은 시각 · 90초 늦게 끝난 저장도 겹쳐 읽기로 보임', has(L.deliveries, 'same') && has(L.deliveries, 'late'), (L.deliveries || []).map(x => x.id).join()); }
  // ⑩ 끊긴 사이 화면이 새 모음을 받아도 다른 모음의 시작점이 건너뛰지 않음
  { const { sb, be, L, ch } = await up(['deliveries'], [['deliveries', 'a', {}]]); ch.cb('CHANNEL_ERROR'); sb.put('deliveries', 'gap', {}); for (let i = 0; i < 400; i++) sb.put('tasks', 't', { i });   // 400초 뒤
    be.watch('tasks', l => { L.tasks = l; }); be.refresh('tasks'); await wait(10); ch.cb('SUBSCRIBED'); await wait(20);
    rec('⑩ 다른 모음을 먼저 받아도 끊긴 동안의 불출이 빠지지 않음', has(L.deliveries, 'gap') && has(L.tasks, 't'), (L.deliveries || []).map(x => x.id).join()); }
  // ⑪ 저장 순서: 바뀐 줄을 받는 사이 내 저장 · 더 새 알림 · 지움이 먼저 들어오면 옛것으로 덮지 않음
  { const { sb, be, L, ch } = await up(['tasks'], ['a', 'b', 'c'].map(i => ['tasks', i, { st: '접수' }])); const val = i => (L.tasks.find(x => x.id === i) || {}).st;
    ['a', 'b', 'c'].forEach(i => sb.put('tasks', i, { st: '진행' })); sb.deltaDelay = 30; ch.cb('SUBSCRIBED'); await wait(5);
    await be.merge('tasks', 'a', { st: '완료' }); sb.put('tasks', 'b', { st: '완료' }); ch.pg({ eventType: 'UPDATE', new: sb.server.get('tasks|b') }); ch.pg({ eventType: 'DELETE', old: { col: 'tasks', id: 'c' } }); await wait(50);
    rec('⑪ 받는 사이의 내 저장 · 새 알림 · 지움이 옛 줄로 되돌아가지 않음', val('a') === '완료' && val('b') === '완료' && !val('c'), JSON.stringify([val('a'), val('b'), val('c')])); }
  // ⑫ 첫 받기에서 한 모음이 실패해도 나머지는 보이고, 실패한 모음은 다음 안전망 때 그것만 다시
  { const sb = fakeSb(); sb.put('tasks', 'a', {}); sb.put('stock', 's', {}); sb.failCol = 'stock'; sb.failMulti = { code: '57014', message: 'canceling statement due to statement timeout' }; const be = OPS.Store.makeSupabaseBackend(sb), L = {}; ['tasks', 'stock'].forEach(c => be.watch(c, l => { L[c] = l; })); await wait(10); const ch = live(sb)[0]; ch.sys(OKMSG); await wait(10);
    const one = has(L.tasks, 'a') && !L.stock; sb.failCol = sb.failMulti = null; sb.fetches = 0; RE.delta = 0; await be._rt.tick(); await wait(10);
    rec('⑫ 한 모음 실패 → 나머지는 보임 · 실패한 것만 다시 받음', one && has(L.stock, 's') && sb.fetches === 1, `다시 받기 ${sb.fetches}번`); }
  // ⑯ 모음 한 번에 읽기: 1,000줄이 넘어도 빠짐 · 겹침 없음 · 빈 모음도 "빈 목록"으로 끝남 · 앞 모음은 먼저 보임 · 망 끊김이면 하나씩 다시 부르지 않음
  { const sb = fakeSb(); for (let i = 0; i < 2300; i++) sb.put('events', 'e' + String(i).padStart(4, '0'), {}); sb.put('deliveries', 'd', {}); sb.put('tasks', 't', {}); sb.put('other', 'x', {}); sb.fetchDelay = 20;
    const be = OPS.Store.makeSupabaseBackend(sb), L = {}, at = {}, t0 = Date.now(); ['deliveries', 'events', 'stock', 'tasks'].forEach(c => be.watch(c, l => { L[c] = l; at[c] = at[c] || Date.now() - t0; })); await wait(130);
    rec('⑯ 2,300줄 모음 + 작은 모음 3개 → 요청 3번 · 빠짐 · 겹침 없음', sb.fetches === 3 && L.events.length === 2300 && new Set(L.events.map(x => x.id)).size === 2300 && L.deliveries.length === 1 && L.tasks.length === 1 && L.stock.length === 0 && !L.other, `요청 ${sb.fetches} · ${Object.entries(L).map(([k, v]) => k + ' ' + v.length)}`);
    rec('⑯ 앞 모음은 큰 모음을 기다리지 않고 먼저 보임', at.deliveries < at.events, JSON.stringify(at));
    const s4 = fakeSb(); for (let i = 0; i < 1500; i++) s4.put('events', 'e"' + String(i).padStart(4, '0') + '\\,)', {}); s4.afterPage = n => { if (n === 1) for (let i = 0; i < 5; i++) s4.del('events', 'e"000' + i + '\\,)'); };
    let E = []; const b4 = OPS.Store.makeSupabaseBackend(s4); b4.watch('events', l => { E = l; }); b4.watch('tasks', () => {}); await wait(30);
    rec('⑯ 읽는 사이 앞쪽 5줄이 지워져도 뒤 줄을 건너뛰지 않음(문서 이름에 따옴표 · 쉼표가 있어도)', [...Array(495)].every((_, i) => has(E, 'e"' + String(1000 + i).padStart(4, '0') + '\\,)')) && has(E, 'e"1499\\,)'), `받은 줄 ${E.length}`);
    const s2 = fakeSb(); s2.failMulti = { message: 'Failed to fetch' }; const b2 = OPS.Store.makeSupabaseBackend(s2); let errs = 0; ['a', 'b', 'c'].forEach(c => b2.watch(c, () => {}, () => { errs++; })); await wait(20);
    const s3 = fakeSb(); s3.failMulti = { code: 'PGRST301', message: 'JWT expired' }; const b3 = OPS.Store.makeSupabaseBackend(s3); ['a', 'b', 'c'].forEach(c => b3.watch(c, () => {}, () => {})); await wait(20);
    rec('⑯ 로그인이 끝남 → 모음마다 다시 부르지 않음', s3.fetches <= 2, `요청 ${s3.fetches}`);
    rec('⑯ 망 끊김 → 모음마다 다시 부르지 않음(처음 1번 + 붙은 뒤 1번) · 오류는 알림', s2.fetches <= 2 && errs === 3, `요청 ${s2.fetches} · 오류 ${errs}`); }
  // ⑰ 첫 화면은 실시간 연결을 기다리지 않고 바로 읽음(2026-12-25)
  { const cols = ['tasks', 'deliveries', 'stock'], sb = fakeSb(); cols.forEach(c => sb.put(c, 'a', {})); sb.put('roomSvc', 'r', { date: '2026-12-25' }); sb.joinDelay = 60;
    const be = OPS.Store.makeSupabaseBackend(sb), L = {}; let n = 0; cols.forEach(c => be.watch(c, l => { L[c] = l; })); be.watchWhere('roomSvc', 'date', '2026-12-25', l => { L.svc = l; }); await wait(20);
    rec('⑰ 연결되기 전에 모든 목록이 보임', !be._rt.state().joined && cols.every(c => has(L[c], 'a')) && has(L.svc, 'r'), `요청 ${sb.fetches}`);
    sb.put('deliveries', 'mid', {}); sb.put('tasks', 'a', { v: 2 }); await wait(60); live(sb)[0].sys(OKMSG); await wait(20);
    rec('⑰ 먼저 읽고 구독이 준비되기 전에 들어온 것 · 고친 것 → 준비된 뒤 보임', has(L.deliveries, 'mid') && L.tasks[0].v === 2, '');
    rec('⑰ 읽기 횟수가 늘지 않음: 모음 묶음 1 + 날짜 1 + 바뀐 줄 1(예전과 같음) · 곧바로 전체를 또 받는 예약도 없음', sb.fetches === 2 && sb.deltas === 1 && !be._rt.state().soonAt, `전체 ${sb.fetches} · 바뀐 줄 ${sb.deltas}`);
    sb.fetches = 0; ['handoffs', 'staff'].forEach(c => { sb.put(c, 'n', {}); be.watch(c, l => { L[c] = l; }); }); await wait(20);
    rec('⑰ 나중에 연 화면의 모음 2개도 요청 하나로', sb.fetches === 1 && has(L.staff, 'n') && has(L.handoffs, 'n'), `요청 ${sb.fetches}`); }
  { const sb = fakeSb(); sb.put('tasks', 'a', {}); sb.put('stock', 'a', {}); sb.joinDelay = 60; const be = OPS.Store.makeSupabaseBackend(sb), L = {}; ['tasks', 'stock'].forEach(c => be.watch(c, l => { L[c] = l; })); await wait(20); sb.put('tasks', 'mid', {}); await wait(60);
    live(sb)[0].sys({ extension: 'postgres_changes', status: 'error', message: 'too many' }); RE.deltaBad = 0; await be._rt.tick(); await wait(10);
    rec('⑰ 구독이 거절돼도 그 사이 들어온 것은 안전망(20초)이 채움', has(L.tasks, 'mid'), `바뀐 줄 ${sb.deltas}`); }
  { const sb = fakeSb(); sb.put('tasks', 'a', {}); sb.put('stock', 'a', {}); sb.failMulti = { message: 'Failed to fetch' }; sb.failCol = 'tasks'; sb.joinDelay = -1; let errs = 0; const be = OPS.Store.makeSupabaseBackend(sb), L = {}; ['tasks', 'stock'].forEach(c => be.watch(c, l => { L[c] = l; }, () => { errs++; })); await wait(20);
    const none = !L.tasks && errs === 2; sb.failMulti = null; sb.failCol = null; live(sb)[0].cb('SUBSCRIBED'); await wait(20);
    rec('⑰ 인터넷이 끊긴 채 열면 오류를 알리고(빈 목록으로 보이지 않음), 붙으면 바로 다시 읽음', none && has(L.tasks, 'a') && has(L.stock, 'a'), `오류 알림 ${errs}`); }
  // ⑬ 간격: 첫 시도 0~3초, 그 뒤 5~60초 · 서버 거절은 60초 이상 기다림
  { Object.assign(RE, RE0); const r = n => Array.from({ length: 400 }, () => OPS.RT.wait(n)), mm = a => [Math.min(...a), Math.max(...a)]; const a = mm(r(1)), rest = [2, 3, 4, 5, 6, 9].map(n => mm(r(n)));
    rec('⑬ 첫 시도 0~3초(흩어짐) · 2번째부터 5~30초(상한에서도 흩어짐)', a[0] >= 0 && a[1] <= 3000 && a[1] - a[0] > 2000 && rest.every(x => x[0] >= 5000 && x[1] <= 30000) && rest[5][0] >= 18000 && rest[5][1] - rest[5][0] > 8000, JSON.stringify([a, ...rest].map(x => x.map(Math.round))));
    const { sb, be, ch } = await up(['tasks'], [['tasks', 'a', {}]]), T = setTimeout; let d = null; global.setTimeout = (f, ms, ...x) => { d = ms; return T(f, ms, ...x); };
    ch.sys({ extension: 'postgres_changes', status: 'error', message: 'too many' }); global.setTimeout = T;
    rec('⑬ 서버 거절 → 60~75초 뒤에야 새 구독', d >= 60e3 && d <= 75e3 && be._rt.state().retrying, Math.round(d) + 'ms');
    ch.sys(OKMSG); rec('⑬ 그 전에 서버가 ok를 보내면 새 구독 취소', !be._rt.state().retrying && live(sb).length === 1, ''); }
  // ⑭ 소켓: 실패할수록 길어지고, 3초 넘게 붙어 있었거나 망이 돌아오면 첫 시도부터 · 열리면 끊긴 채널을 바로 다시 붙임
  { const so = { reconnectTimer: { timerCalc: null, n: 0, scheduleTimeout() { this.last = this.timerCalc(1); this.n++; } }, stateChangeCallbacks: { open: [] }, channels: [], up: false, isConnected() { return this.up; } }, k = OPS.RT.tuneSocket({ realtime: so });
    const c = () => so.reconnectTimer.timerCalc(1), v = [c(), c(), c(), c()]; k.kick(); const kk = so.reconnectTimer.last; c(); c(); k.kick(true); const kn = so.reconnectTimer.last, n0 = so.reconnectTimer.n; so.up = true; k.kick(true); k.kick(); so.up = false; const idle = so.reconnectTimer.n === n0;
    const mk = state => ({ state, rejoinTimer: { tries: 0 }, j: 0, _rejoinUntilConnected() { this.j++; } }), e = mk('errored'), j = mk('joined'); so.channels = [e, j]; so.stateChangeCallbacks.open.forEach(f => f());
    const flap = c(); RE.stable = 0; so.stateChangeCallbacks.open.forEach(f => f()); const again = c();
    rec('⑭ 소켓 간격 · 망 돌아옴 · 저장 누름 = 바로 시도 · 붙어 있으면 아무것도 안 함 · 채널 바로 다시 붙이기', v[0] <= 3000 && v[1] >= 5000 && v[3] > v[1] && kk <= 3000 && kn === 0 && idle && e.j === 2 && j.j === 0 && e.rejoinTimer.tries === 1 && flap >= 5000 && again <= 3000, JSON.stringify({ v: v.map(Math.round), kk: Math.round(kk), flap: Math.round(flap), again: Math.round(again) })); }
  // ⑮ 자정 새로고침 흩뜨리기
  { const m = new Date(2026, 11, 25, 0, 0, 1).getTime(), a = Array.from({ length: 300 }, () => OPS.RT.rollWait(m)), late = OPS.RT.rollWait(m + 7 * 3600e3);
    rec('⑮ 자정 직후 0~5분 흩어짐 · 아침에 켠 기기는 바로', Math.max(...a) <= 300e3 && Math.max(...a) - Math.min(...a) > 200e3 && late === 0 && /rollAt = Date\.now\(\) \+ \(OPS\.RT \? OPS\.RT\.rollWait/.test(require('fs').readFileSync(ROOT + '/js/app.js', 'utf8')), `${Math.round(Math.min(...a) / 1000)}~${Math.round(Math.max(...a) / 1000)}초`); }
  console.log(fails ? `결과: 실패 ${fails}` : '결과: 통과');
  process.exit(fails ? 1 : 0);
})();
