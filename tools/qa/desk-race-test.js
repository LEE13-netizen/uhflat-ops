// js/desk.js 불출 동시 처리 시험(가짜 저장 창구, ops_merge_if와 같은 규칙) — docs/동시사용-50명-점검.md 11-2 X3
//   [완료] ↔ [불가] · [완료] ↔ [완료] · [출발] ↔ [완료] 동시 → 하나만 저장, 늦은 사람은 "이미 ○○님이 …" · [완료] ↔ [취소]도 하나만 · 되돌리기(undoDone)만 완료 뒤에 됨
global.window = global;
const ROOT = process.argv[2] || require('path').resolve(__dirname, '../..');
global.OPS = { CTX: { propertyId: 'SEOCHO' }, COL: { deliveries: 'deliveries' }, ymd: () => '2026-12-19', mask: s => s };
const srv = {}; let calls = 0;
const eq = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
OPS.Store = {
  async add(c, d) { const id = 'd' + (++calls); srv[id] = JSON.parse(JSON.stringify(d)); return id; },
  async update(c, id, p) { await new Promise(r => setTimeout(r, 5)); Object.assign(srv[id], p); },
  async get(c, id) { return srv[id] ? Object.assign({ id }, srv[id]) : null; },
  async mergeIf(c, id, p, x) { await new Promise(r => setTimeout(r, 5 + Math.random() * 5)); const cur = srv[id] || {}; if (Object.keys(x).some(k => !eq(cur[k], x[k]))) return false; Object.assign(cur, JSON.parse(JSON.stringify(p))); srv[id] = cur; return true; }
};
require(ROOT + '/js/desk.js');
const D = OPS.Desk; let fails = 0; const rec = (id, ok, note) => { if (!ok) fails++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const K1 = { name: '키핑1', uid: 'u1', role: 'HK' }, K2 = { name: '키핑2', uid: 'u2', role: 'HK' };
const mk = () => D.request({ roomId: 'main-1203', b: 'main', building: '본관', no: '1203', items: { water: 3 }, method: 'hang' }, { name: '프론트', uid: 'f', role: 'FO' });
const both = ps => Promise.all(ps.map(p => p.then(() => ({ ok: true }), e => ({ ok: false, e: e.message, conflict: !!e.conflict }))));
(async () => {
  for (let i = 0; i < 20; i++) {   // 순서가 달라지게 여러 번
    const d = await mk(); const r = await both([D.done(d, K1, ''), D.fail(d, K2, '생수 재고 없음')]); const s = srv[d.id];
    const one = r.filter(x => x.ok).length === 1 && !(s.done && s.fail);
    const lost = r.find(x => !x.ok);
    if (!one || !lost || !/이미 키핑[12]님이 (완료했습니다|불가로 처리했습니다)/.test(lost.e)) { rec('[완료] ↔ [불가] 동시 → 하나만, 늦은 사람 안내', false, JSON.stringify({ r, done: !!s.done, fail: !!s.fail })); break; }
    if (i === 19) rec('[완료] ↔ [불가] 동시 20번 → 매번 하나만 저장 · 완료와 불가가 함께 남지 않음', true, `마지막: ${lost.e}`);
  }
  { const d = await mk(); const r = await both([D.done(d, K1, ''), D.done(d, K2, '')]); rec('[완료] ↔ [완료] 동시 → 하나만 · 늦은 사람 "이미 완료"', r.filter(x => x.ok).length === 1 && /이미 키핑[12]님이 완료/.test(r.find(x => !x.ok).e), JSON.stringify(r)); }
  { const d = await mk(); await D.done(d, K1, ''); const r = await both([D.go(d, K2)]); rec('완료된 불출 [출발] → 거절', !r[0].ok && r[0].conflict, r[0].e); }
  { const d = await mk(); await D.done(d, K1, ''); const r = await both([D.cancel(d, K2)]); const c0 = !!srv[d.id].cancel; await D.undoDone(d, K2); rec('완료된 불출 [취소] → 거절(재검수 ① X2) · 채팅 「이미 한 불출」 되돌리기(undoDone)는 그대로 됨', !r[0].ok && r[0].conflict && !c0 && !!srv[d.id].cancel && !!srv[d.id].done, r[0].e); }
  for (let i = 0; i < 20; i++) { const d = await mk(); await both([D.done(d, K1, ''), D.cancel(d, K2)]); const s = srv[d.id], one = !!s.done !== !!s.cancel; if (!one || i === 19) { rec('[완료] ↔ [취소] 동시 20번 → 매번 하나만 남음', one, JSON.stringify({ done: !!s.done, cancel: !!s.cancel })); if (!one) break; } }
  { const d = await mk(); await D.fail(d, K1, '없음'); await D.reopen(d, K1); const r = await both([D.done(d, K2, '')]); rec('불가 → [다시 열기] → [완료] 됨', r[0].ok && !!srv[d.id].done && !srv[d.id].fail, JSON.stringify(r)); }
  { const keep = OPS.Store.mergeIf; delete OPS.Store.mergeIf; const d = await mk(); await D.done(d, K1, ''); OPS.Store.mergeIf = keep; rec('mergeIf 없는 저장 창구 → 예전처럼 저장', !!srv[d.id].done, 'done ' + !!srv[d.id].done); }
  console.log(fails ? `결과: 실패 ${fails}` : '결과: 통과'); process.exit(fails ? 1 : 0);
})();
