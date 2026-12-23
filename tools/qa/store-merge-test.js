// 2026-12-02 전수 검사 ERR-004 회귀 시험: Supabase 저장 창구(web/store-supabase.js)에서 "바꾼 칸만 저장"(merge·mergeIf·update) 뒤
// 이 기기의 화면 사본이 잘리지 않는가. 청소 기록(roomSvc)처럼 날짜로 걸러 보는 구독(watchWhere)만 있는 모음이 대상.
// 실제 Supabase 대신 가짜 클라이언트를 쓴다. 실시간 알림이 저장 응답보다 먼저 오는 경우·늦게 오는 경우·안 오는 경우를 모두 본다.
// 사용: node tools/qa/store-merge-test.js <저장소 경로>
const path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
global.window = global; global.addEventListener = () => {}; global.dispatchEvent = () => {}; global.document = { addEventListener() {} };
global.OPS = {};
require(path.join(ROOT, 'js/store.js')); require(path.join(ROOT, 'web/store-supabase.js'));

function fakeSb(mode) {   // mode: before(알림 먼저) | after(응답 먼저) | none(알림 없음 — 실시간 끊김)
  const server = {}; let rt = [];
  const q = c => { const o = { select: () => o, eq: () => o, order: () => o, range: async () => ({ data: Object.entries(server).filter(([k]) => k.startsWith(c + '|')).map(([k, d]) => ({ id: k.split('|')[1], data: d })), error: null }) }; return o; };
  let col = '';
  const sb = {
    server,
    from: () => ({ select: () => { const o = { eq: (f, v) => { if (f === 'col') col = v; return o; }, order: () => o, range: async () => q(col).range() }; return o; } }),
    channel: () => { const ch = { on: (t, f, h) => { if (f.event === '*') rt.push(h); return ch; }, subscribe: cb => { setTimeout(() => cb('SUBSCRIBED'), 0); return ch; } }; return ch; },
    removeChannel() {},
    rpc: async (fn, a) => {
      const k = a.p_col + '|' + a.p_id, cur = server[k] || {};
      if (fn === 'ops_merge_if') { for (const x of Object.keys(a.p_expect || {})) if (JSON.stringify(cur[x] == null ? null : cur[x]) !== JSON.stringify(a.p_expect[x] == null ? null : a.p_expect[x])) return { data: false, error: null }; }
      const p = Object.assign({}, a.p_patch); if (Array.isArray(p.log)) p.log = p.log.concat(cur.log || []).slice(0, 20);
      server[k] = Object.assign({}, cur, p);
      const tell = () => rt.forEach(h => h({ eventType: 'UPDATE', new: { id: a.p_id, data: server[k] } }));
      if (mode === 'before') tell();
      await new Promise(r => setTimeout(r, 15));
      if (mode === 'after') setTimeout(tell, 5);
      return { data: fn === 'ops_merge_if' ? true : null, error: null };
    }
  };
  return sb;
}
const KEY = '2026-12-02__main-206';
const START = { date: '2026-12-02', roomId: 'main-206', co: { at: 1, by: 'FO' }, start: { at: 2, by: 'HK' }, vip: { at: 3, note: 'x' }, log: [{ act: '청소 시작' }, { act: '퇴실 완료' }] };
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const rec = (id, ok, note) => { if (!ok) fails++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };

(async () => {
  for (const mode of ['before', 'after', 'none']) {
    for (const op of ['merge', 'mergeIf', 'update']) {
      const sb = fakeSb(mode); sb.server['roomSvc|' + KEY] = JSON.parse(JSON.stringify(START));
      const be = OPS.Store.makeSupabaseBackend(sb); let last = null;
      be.watchWhere('roomSvc', 'date', '2026-12-02', l => { last = l; });
      await wait(30);
      const patch = { cleaned: { at: 4, by: 'HK' }, date: '2026-12-02', roomId: 'main-206' };
      if (op === 'merge') await be.merge('roomSvc', KEY, Object.assign({ log: [{ act: '청소 끝' }] }, patch));
      else if (op === 'mergeIf') await be.mergeIf('roomSvc', KEY, Object.assign({ log: [{ act: '청소 끝' }] }, patch), { co: START.co });
      else await be.update('roomSvc', KEY, patch);
      await wait(40);
      const x = (last || []).find(d => d.id === KEY) || {};
      const ok = !!(x.co && x.start && x.vip && x.cleaned && (op === 'update' || (x.log && x.log.length === 3)));
      rec(`화면 사본 유지 · ${op} · 실시간 ${mode === 'before' ? '먼저' : mode === 'after' ? '나중' : '없음'}`, ok, `퇴실 ${!!x.co} · 청소 시작 ${!!x.start} · VIP ${!!x.vip} · 청소 끝 ${!!x.cleaned} · 이력 ${(x.log || []).length}건`);
    }
  }
  console.log('결과:', fails ? '실패 ' + fails : '통과');
  process.exit(fails ? 1 : 0);
})();
