// 업무 채팅 다시 읽기 줄이기(단톡 재생 F2, 2026-12-20) — 브라우저 없이 web/chat-data.js cleanStates만 시험한다
//   ① 청소 요청 글 30개(방 12개) → 저장소 읽기 1번(getMany, 방 12개) — 예전 cleanState는 30번
//   ② 결과 모양 = 예전 cleanState와 같음(mine · other · none · done · reply)
//   ③ 저장소에 getMany가 없으면(로컬 · 옛 저장소) 방마다 1번(같은 방은 1번)
const path = require('path'), ROOT = path.resolve(__dirname, '..', '..');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
global.window = global; global.OPS = {};
OPS.ymd = () => '2026-12-20'; OPS.Svc = { sid: (d, rid) => d + '__' + rid };
require(path.join(ROOT, 'web/chat-data.js'));
const D = OPS.ChatData;
const docs = {}; for (let i = 0; i < 12; i++) docs['2026-12-20__main-12' + String(i).padStart(2, '0')] = i % 3 === 0 ? { reply: { cm: 100 + i } , done: i === 6 } : i % 3 === 1 ? { reply: { cm: 999 } } : null;
const jobs = Array.from({ length: 30 }, (_, k) => ({ key: 100 + k, msgId: 100 + k, pz: { rid: 'main-12' + String(k % 12).padStart(2, '0') } }));
const old = async (B, j) => { OPS.Store = { backend: B, get: (c, id) => B.get(c, id) }; const m = new Map(); for (const x of j) m.set(x.key, await D.cleanState(x.msgId, x.pz)); return m; };
(async () => {
  let gets = 0, many = [];
  const B1 = { get: async (c, id) => { gets++; return docs[id] ? Object.assign({ id }, docs[id]) : null; }, getMany: async (c, ids) => { many.push(ids.length); return ids.filter(id => docs[id]).map(id => Object.assign({ id }, docs[id])); } };
  OPS.Store = { backend: B1, get: (c, id) => B1.get(c, id) };
  const now = await D.cleanStates(jobs);
  rec('① 30글 · 12방 → 읽기 1번', many.length === 1 && many[0] === 12 && gets === 0, `getMany ${many.join(',')} · get ${gets}`);
  gets = 0; const was = await old(B1, jobs); const oldGets = gets;
  const same = jobs.every(x => JSON.stringify(now.get(x.key)) === JSON.stringify(was.get(x.key)));
  rec('② 결과 = 예전 cleanState', same && now.size === 30, `예전 방식 읽기 ${oldGets}번 · 같음 ${same}`);
  gets = 0; const B2 = { get: B1.get }; OPS.Store = { backend: B2, get: (c, id) => B2.get(c, id) };
  const loc = await D.cleanStates(jobs);
  rec('③ getMany 없음 → 방마다 1번', gets === 12 && jobs.every(x => JSON.stringify(loc.get(x.key)) === JSON.stringify(was.get(x.key))), `get ${gets}`);
  const f = R.filter(x => !x).length;
  console.log(f ? `chat-reads-test: ${f}개 실패` : `chat-reads-test: ${R.length}/${R.length} 통과`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
