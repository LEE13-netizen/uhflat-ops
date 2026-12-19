// web/store-supabase.js 실시간 허브 시험(가짜 Supabase) — docs/동시사용-50명-점검.md 11-3 문제 1 고침 확인
//   ① 구독 응답(SUBSCRIBED) 뒤 · DB 변경 구독 준비(system ok) 전에 생긴 기록 → system ok 때 다시 받아 보임
//   ② system error("Too many database timeouts") → 잠시 뒤 새 구독, 그동안 바뀐 줄만 받기로 보임
//   ③ 전체 받기 도중 온 실시간 알림 → 받기가 끝나도 사라지지 않음
//   ④ 실시간이 아무것도 안 보내도 정해진 간격의 "바뀐 줄만 받기"로 보임 · 지운 줄은 전체 받기로 빠짐
//   ⑤ 화면 하나가 여는 DB 변경 구독 = 1개(모음이 많아도)
global.window = global; global.document = { addEventListener() {}, hidden: false }; global.addEventListener = () => {}; global.dispatchEvent = () => {}; global.Event = function () {};
const ROOT = process.argv[2] || require('path').resolve(__dirname, '../..');
require(ROOT + '/js/store.js'); require(ROOT + '/web/store-supabase.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0; const rec = (id, ok, note) => { if (!ok) fails++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
function fakeSb() {
  const server = new Map(); let clock = Date.parse('2026-12-19T00:00:00Z');
  const put = (col, id, data) => { clock += 1000; server.set(col + '|' + id, { col, id, data, updated_at: new Date(clock).toISOString() }); };
  const sb = { server, put, chans: [], removed: 0, fetchDelay: 0, fetches: 0, deltas: 0,
    del(col, id) { server.delete(col + '|' + id); },
    channel(name) { const ch = { name, hs: [], on(t, f, h) { ch.hs.push({ t, f, h }); return ch; }, subscribe(cb) { ch.cb = cb; sb.chans.push(ch); setTimeout(() => cb('SUBSCRIBED'), 0); return ch; },
      sys(p) { ch.hs.filter(x => x.t === 'system').forEach(x => x.h(p)); }, pg(p) { ch.hs.filter(x => x.t === 'postgres_changes').forEach(x => x.h(p)); } }; return ch; },
    removeChannel(ch) { ch.dead = true; sb.removed++; },
    from() { const q = { f: {} }; const o = {
      select() { return o; }, eq(k, v) { q.f[k] = v; return o; }, gte(k, v) { q.gte = v; return o; }, order() { return o; },
      limit() { sb.deltas++; return Promise.resolve({ data: [...server.values()].filter(r => r.updated_at >= q.gte).sort((a, z) => a.updated_at < z.updated_at ? -1 : 1), error: null }); },
      async range() { sb.fetches++; const snap = [...server.values()].filter(r => r.col === q.f.col).map(r => Object.assign({}, r)); if (sb.fetchDelay) await wait(sb.fetchDelay); return { data: snap, error: null }; } }; return o; },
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
  { const sb = fakeSb(), be = OPS.Store.makeSupabaseBackend(sb); be._rt.RE.retry = [30]; let L = [];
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
  console.log(fails ? `결과: 실패 ${fails}` : '결과: 통과');
  process.exit(fails ? 1 : 0);
})();
