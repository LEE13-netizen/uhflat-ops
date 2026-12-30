// web/store-supabase.js watchWhere 동작 시험(가짜 Supabase 클라이언트)
global.window = global; global.document = { addEventListener() {}, hidden: false }; global.addEventListener = () => {}; global.dispatchEvent = () => {}; global.Event = function () {};
const ROOT = process.argv[2]; require(ROOT + '/js/store.js'); require(ROOT + '/web/store-supabase.js');
const rows = [{ id: '2026-12-02__a', data: { date: '2026-12-02', roomId: 'a' } }, { id: '2026-12-01__b', data: { date: '2026-12-01', roomId: 'b' } }, { id: '2026-12-02__c', data: { date: '2026-12-02', roomId: 'c' } }];
function fakeSb(failFilter) {
  const chans = [];
  const sb = {
    queries: [],
    channel(name) { const ch = { name, on(e, f, h) { ch.f = f; ch.h = h; return ch; }, subscribe(cb) { setTimeout(() => cb('SUBSCRIBED'), 0); chans.push(ch); return ch; } }; return ch; },
    removeChannel(ch) { ch.removed = true; },
    from() { const q = { f: {}, select() { return q; }, eq(k, v) { q.f[k] = v; return q; }, order() { return q; }, range() { sb.queries.push(Object.assign({}, q.f)); const jf = Object.keys(q.f).find(k => k.includes('->>'));
      if (jf && failFilter) return Promise.resolve({ data: null, error: { message: 'filter not supported', code: 'PGRST100' } });
      return Promise.resolve({ data: rows.filter(r => !jf || r.data[jf.split('->>')[1]] === q.f[jf]), error: null }); } }; return q; },
    rpc() { return Promise.resolve({ error: null }); }, chans
  };
  return sb;
}
let bad = 0; const ok = (c, n, d) => { if (!c) bad++; console.log(`[${c ? 'PASS' : 'FAIL'}] ${n}${c ? '' : ' — ' + JSON.stringify(d)}`); };
(async () => {
  for (const fail of [false, true]) {
    const sb = fakeSb(fail), be = OPS.Store.makeSupabaseBackend(sb); let got = [];
    const off = be.watchWhere('roomSvc', 'date', '2026-12-02', l => { got = l.map(x => x.id).sort(); });
    await new Promise(r => setTimeout(r, 30));
    const first = got.slice();
    // 실시간: 같은 날짜 새 문서 / 다른 날짜 문서
    const ch = sb.chans.find(c => c.f && c.f.event === '*' && c.f.table === 'ops_docs');   // 2026-12-19: 모음별 구독 대신 ops_docs 구독 하나(알림의 col로 나눔)
    ch.h({ eventType: 'INSERT', new: { col: 'roomSvc', id: '2026-12-02__d', data: { date: '2026-12-02', roomId: 'd' } } });
    ch.h({ eventType: 'INSERT', new: { col: 'roomSvc', id: '2026-12-03__e', data: { date: '2026-12-03', roomId: 'e' } } });
    await new Promise(r => setTimeout(r, 10));
    console.log(fail ? '[필터 실패 → 전체 받기]' : '[정상: 서버에서 거르기]', 'first', JSON.stringify(first), 'after', JSON.stringify(got), 'queries', JSON.stringify(sb.queries.map(q => Object.keys(q).join('+'))));
    const J = JSON.stringify, D2 = x => '2026-12-02__' + x;   // 2026-12-31(621): 찍기만 하고 판정이 없던 시험 — 정답을 적음
    ok(J(first) === J([D2('a'), D2('c')]), '처음 받기 = 그 날짜 두 건만', first); ok(J(got) === J([D2('a'), D2('c'), D2('d')]), '실시간: 같은 날짜는 더하고 다른 날짜는 넣지 않음', got);
    ok(sb.queries.length === (fail ? 2 : 1), fail ? '서버가 거르기를 거절하면 전체를 다시 받음' : '정상이면 한 번만 읽음', sb.queries); off();
    const n0 = got.length; ch.h({ eventType: 'INSERT', new: { col: 'roomSvc', id: '2026-12-02__f', data: { date: '2026-12-02', roomId: 'f' } } }); await new Promise(r => setTimeout(r, 10)); ok(got.length === n0, '구독을 끈 뒤에는 새 알림이 와도 화면을 다시 부르지 않음', got);
  }
  console.log(bad ? 'SOME FAIL' : 'ALL PASS'); process.exit(bad ? 1 : 0);
})();
