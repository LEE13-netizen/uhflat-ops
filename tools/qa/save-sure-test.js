// 2026-12-30 대표 결정 615: 저장은 됐는데 답만 못 받은 때 — 두 번 저장 0 · 틀린 성공 0 · 틀린 "저장하지 못했습니다" 0 (web/store-supabase.js add)
//   가짜 서버가 새 기록 하나마다 고장을 넣고, 화면이 실패라고 하면 사람처럼 같은 것을 한 번 더 누른다. 모음 6개 × 고장 10가지 × 20번.
// 사용: node tools/qa/save-sure-test.js <저장소 경로>
const path = require('path'), ROOT = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
global.window = global; global.addEventListener = () => {}; global.dispatchEvent = () => {}; global.document = { addEventListener() {} }; global.OPS = { Auth: { uid: 'u1' } }; console.warn = () => {};
const realST = setTimeout; let fast = 1; global.setTimeout = (f, ms, ...a) => realST(f, ms / fast, ...a);   // 답 없음(15초) 시험만 1000배 빠르게
require(path.join(ROOT, 'js/store.js')); require(path.join(ROOT, 'web/store-supabase.js'));
let bad = 0; const rec = (n, ok, t) => { if (!ok) bad++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${n} — ${t}`); };
// 서버(jsonb)는 칸 순서를 바꿔 돌려준다
const jsonb = v => Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(k => [k, jsonb(v[k])])) : v;
const DUP = { code: '23505', message: 'duplicate key value violates unique constraint "ops_docs_pkey"' }, NET = { code: '', message: 'TypeError: Failed to fetch' }, GW = { message: '<html>502 Bad Gateway</html>' }, NEVER = () => new Promise(() => {});
function server() {
  const db = {}, sb = { db, mode: 'ok', reads: 0, inserts: 0 };
  sb.from = () => ({
    insert: r => { sb.inserts++; const k = r.col + '|' + r.id, m = sb.mode; sb.mode = 'ok';   // 고장은 한 번만
      const put = () => { if (db[k]) return DUP; db[k] = jsonb(Object.assign(JSON.parse(JSON.stringify(r.data)), { byUid: 'u1', role: 'MG' })); return null; };   // 서버가 「누가」 칸을 채움(ops_guard)
      if (m === 'resend') { put(); return Promise.resolve({ error: put() }); }                 // 저장됨 → 연결 끊김 → 브라우저가 스스로 다시 보냄 → 번호 겹침
      if (m === 'after502') { put(); return Promise.resolve({ error: GW }); } if (m === 'afterNet') { put(); return Promise.resolve({ error: NET }); } if (m === 'afterThrow') { put(); return Promise.reject(new TypeError('Failed to fetch')); }
      if (m === 'hush') { put(); return NEVER(); }
      if (m === 'cut') return Promise.resolve({ error: NET }); if (m === 'before502') return Promise.resolve({ error: GW });
      if (m === 'clash') { db[k] = { title: '다른 직원 것', by: '박' }; return Promise.resolve({ error: put() }); }
      if (m === 'twin') { db[k] = jsonb(Object.assign(JSON.parse(JSON.stringify(r.data)), { uid: 'u9', by: '박' })); return Promise.resolve({ error: DUP }); }   // 같은 번호 · 거의 같은 글 · 다른 계정
      if (m === 'perm') return Promise.resolve({ error: { code: '42501', message: 'new row violates row-level security policy' } });
      return Promise.resolve({ error: put() }); },
    select: () => { const f = {}, o = { eq: (k, v) => { f[k] = v; return o; }, maybeSingle: async () => { sb.reads++; const d = db[f.col + '|' + f.id]; return { data: d ? { id: f.id, data: d } : null, error: null }; } }; return o; } });
  sb.channel = () => { const c = { on: () => c, subscribe: () => c }; return c; }; sb.removeChannel = () => {}; return sb;
}
const press = p => p.then(id => ({ ok: true, id }), e => ({ ok: false, e }));
(async () => {
  const COLS = ['lostFound', 'deliveries', 'tasks', 'taskEvents', 'handovers', 'duty'];
  // [고장, 이름, 첫 누름이 성공이어야 하나]
  for (const [m, name, want] of [['resend', '답만 유실(브라우저가 다시 보냄)', true], ['after502', '저장 뒤 502', true], ['afterNet', '저장 뒤 연결 끊김', true], ['afterThrow', '저장 뒤 요청이 던짐', true], ['hush', '저장 뒤 답이 아예 없음', true], ['cut', '저장 전 끊김', false], ['before502', '저장 전 502', false], ['clash', '진짜 번호 겹침(다른 직원 글)', false], ['twin', '번호 겹침(내용이 거의 같은 다른 계정 글)', false], ['perm', '권한 거절', false]]) {
    let two = 0, lie = 0, wrong = 0, none = 0, n = 0, reads = 0, first = 0; fast = m === 'hush' ? 1000 : 1;
    for (const c of COLS) for (let i = 0; i < 20; i++) { n++; const sb = server(), be = OPS.Store.makeSupabaseBackend(sb), doc = () => ({ title: '검정 지갑 ' + i, at: Date.now(), uid: 'u1', role: 'FO', log: [{ act: '등록', at: Date.now(), by: '김' }], place: undefined, items: { water: 2, big: 1 } }), mine = () => Object.values(sb.db).filter(d => d.by !== '박').length;
      sb.mode = m; const a = await press(be.add(c, doc())), k = mine(); reads += sb.reads; if (a.ok) first++; if (a.ok && !k) lie++; if (!a.ok && k) wrong++;
      if (!a.ok) { const b = await press(be.add(c, doc())); if (b.ok && !sb.db[c + '|' + b.id] || b.ok && sb.db[c + '|' + b.id].by === '박') lie++; }
      if (mine() > 1) two++; if (!mine()) none++; if (m === 'clash' && !Object.values(sb.db).some(d => d.title === '다른 직원 것')) lie++; }
    rec(name, !two && !lie && !wrong && !none && first === (want ? n : 0) && (m !== 'perm' || reads === 0), `${n}번 · 첫 누름 성공 ${first} · 두 번 ${two} · 틀린 성공 ${lie} · 틀린 실패 ${wrong} · 끝에 없음 ${none} · 확인 읽기 ${reads}`); }
  fast = 1; const sb = server(), be = OPS.Store.makeSupabaseBackend(sb); await be.add('duty', { type: 'start', at: 1 }); rec('정상 저장은 읽기 0 · 보내기 1', sb.reads === 0 && sb.inserts === 1, `읽기 ${sb.reads} · 보내기 ${sb.inserts}`);
  console.log('결과:', bad ? '실패 ' + bad : '통과'); process.exit(bad ? 1 : 0);
})();
