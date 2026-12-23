// 목록을 1,000줄씩 나눠 받을 때 빠지거나 겹치지 않는지(web/store-supabase.js fetchAll · fetchWhere, 2026-12-23)
//   가짜 서버: 정렬을 정하지 않으면 요청마다 줄 순서가 바뀐다(실제 DB가 보장하지 않는 것과 같게)
const path = require('path');
const ROOT = path.resolve(process.argv[2] || '.');
let bad = 0; const ok = (c, m) => { console.log((c ? '[PASS] ' : '[FAIL] ') + m); if (!c) bad++; };
const rows = Array.from({ length: 2500 }, (_, i) => ({ col: 'tasks', id: 'd' + String(i).padStart(5, '0'), data: { k: i % 2 ? 'a' : 'b' }, updated_at: '2026-12-01T00:00:00Z' }));
let seed = 7, asks = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sb = { channel: () => { const ch = { on: () => ch, subscribe: () => ch }; return ch; }, removeChannel() {}, rpc: async () => ({ data: null, error: null }),
  from() { const f = {}; let ord = null; const o = { select: () => o, eq: (k, v) => { f[k] = v; return o; }, order: k => { ord = k; return o; },
    range: async (a, z) => { asks++; let L = rows.filter(r => r.col === f.col && (!('data->>k' in f) || r.data.k === f['data->>k']));
      L = ord ? L.slice().sort((x, y) => x[ord] < y[ord] ? -1 : 1) : L.map(r => [rnd(), r]).sort((x, y) => x[0] - y[0]).map(x => x[1]); return { data: L.slice(a, z + 1), error: null }; } }; return o; } };
global.window = global; global.document = { addEventListener() {}, hidden: false }; global.addEventListener = () => {}; global.dispatchEvent = () => {}; global.OPS = {};
require(path.join(ROOT, 'js/store.js')); require(path.join(ROOT, 'web/store-supabase.js'));
(async () => {
  const be = OPS.Store.makeSupabaseBackend(sb);
  const all = await be.all('tasks'); ok(all.length === 2500 && new Set(all.map(x => x.id)).size === 2500, `2,500줄 전부 한 번씩(서로 다른 문서 ${new Set(all.map(x => x.id)).size})`);
  ok(asks === 3, '1,000줄씩 3번 요청(예전과 같은 횟수)');
  const W = be.where ? 'where' : Object.keys(be).find(k => /where/i.test(k)); const w = await be[W]('tasks', 'k', 'a');
  ok(w.length === 1250 && new Set(w.map(x => x.id)).size === 1250, '한 값으로 거른 목록도 전부 한 번씩');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('[FAIL] ' + (e && e.stack || e)); process.exit(1); });
