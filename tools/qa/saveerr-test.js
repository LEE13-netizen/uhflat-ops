// 2026-12-07 ERR-050 저장 실패 안내(3단계 안전 P1) — 저장 창구 쪽 시험(js/store.js OPS.saveErr · web/store-supabase.js)
//   ① 영어 원문("Failed to fetch" 등)이 화면 문장에 남지 않는다. 원문은 err.raw에만. 종류(net · login · perm · etc)와 다시 보내기 가능 여부
//   ② 이미 한국어인 거절 · "서버 함수 없음" 신호(PGRST202)는 그대로(엔진이 알아보고 예전 방식으로 저장하는 길을 깨지 않는다)
//   ③ 두 번 저장 막기: 새 기록을 보냈는데 응답을 못 받았을 때, 같은 내용을 다시 보내면 서버에 이미 있는지 읽어 보고 있으면 새로 만들지 않는다
// 실제 Supabase 대신 가짜 클라이언트를 쓴다. 사용: node tools/qa/saveerr-test.js <저장소 경로>
const path = require('path');
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
global.window = global; global.addEventListener = () => {}; global.dispatchEvent = () => {}; global.document = { addEventListener() {} };
global.OPS = {};
const warn = console.warn, W = []; console.warn = (...a) => W.push(a.join(' '));
require(path.join(ROOT, 'js/store.js')); require(path.join(ROOT, 'web/store-supabase.js'));
let fails = 0;
const rec = (id, ok, note) => { if (!ok) fails++; console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const EN = /[A-Za-z]{3,}/;   // 화면 문장에 영어 낱말이 남았는가

// 가짜 서버: insert 한 번을 mode 대로 처리한다 — ok | lostAfter(들어갔는데 응답 없음) | lostBefore(안 들어감) | 그 밖 = 그 오류
function fakeSb() {
  const server = {}; const sb = { server, mode: 'ok', inserts: 0, reads: 0, readFail: false };
  const NET = { message: 'TypeError: Failed to fetch', code: '' };
  sb.from = () => ({
    insert: async r => { sb.inserts++; const k = r.col + '|' + r.id, m = sb.mode;
      if (m === 'lostBefore') return { error: NET };
      if (server[k]) return { error: { code: '23505', message: 'duplicate key value violates unique constraint "ops_docs_pkey"' } };
      if (m === 'ok' || m === 'lostAfter') server[k] = r.data;
      return m === 'ok' ? { error: null } : m === 'lostAfter' ? { error: NET } : { error: m }; },
    upsert: async r => sb.mode === 'ok' ? (server[r.col + '|' + r.id] = r.data, { error: null }) : { error: sb.mode === 'lostBefore' ? NET : sb.mode },
    select: () => { const f = {}; const o = { eq: (k, v) => { f[k] = v; return o; }, maybeSingle: async () => { sb.reads++; if (sb.readFail) return { data: null, error: NET }; const d = server[f.col + '|' + f.id]; return { data: d ? { id: f.id, data: d } : null, error: null }; }, order: () => o, range: async () => ({ data: [], error: null }) }; return o; },
    delete: () => { const o = { eq: () => o, then: r => r({ error: sb.mode === 'ok' ? null : sb.mode }) }; return o; }
  });
  sb.channel = () => { const ch = { on: () => ch, subscribe: cb => { setTimeout(() => cb('SUBSCRIBED'), 0); return ch; } }; return ch; };
  sb.removeChannel = () => {};
  sb.rpc = async () => sb.mode === 'ok' ? { data: true, error: null } : { data: null, error: sb.mode === 'lostBefore' ? NET : sb.mode };
  return sb;
}
const rows = (sb, c) => Object.keys(sb.server).filter(k => k.startsWith(c + '|')).length;
const grab = async p => { try { await p; return null; } catch (e) { return e; } };

(async () => {
  // ① 문장
  const K = [
    ['연결 끊김(크롬)', { message: 'TypeError: Failed to fetch' }, 'net', true, /인터넷이 끊겼습니다/],
    ['연결 끊김(사파리)', { message: 'TypeError: Load failed' }, 'net', true, /인터넷이 끊겼습니다/],
    ['연결 끊김(파이어폭스)', { message: 'NetworkError when attempting to fetch resource.' }, 'net', true, /인터넷이 끊겼습니다/],
    ['로그인 끝남', { message: 'JWT expired', code: 'PGRST301' }, 'login', false, /로그인이 끝났습니다/],
    ['권한 없음', { message: 'new row violates row-level security policy for table "ops_docs"', code: '42501' }, 'perm', false, /권한이 없습니다/],
    ['서버 오류', { message: 'Internal Server Error', code: '500' }, 'etc', true, /서버에서 오류/],
    ['서버 시간 초과(연결 문제 아님)', { message: 'canceling statement due to statement timeout', code: '57014' }, 'etc', true, /서버에서 오류/]
  ];
  for (const [name, raw, kind, retry, re] of K) {
    const e = OPS.saveErr(raw, '저장');
    rec('문장 · ' + name, e.kind === kind && e.retry === retry && re.test(e.message) && /^저장하지 못했습니다 — /.test(e.message) && !EN.test(e.message) && !EN.test(e.why) && e.raw === raw.message && e.code === raw.code, `${e.kind} · 다시 보내기 ${e.retry} · "${e.message}"`);
  }
  const d = OPS.saveErr({ message: 'TypeError: Failed to fetch' }, '삭제'), l = OPS.saveErr({ message: 'TypeError: Failed to fetch' }, '불러오기');
  rec('문장 · 무엇이 안 됐는지(삭제 · 불러오기)', /^지우지 못했습니다 — /.test(d.message) && /^불러오지 못했습니다 — /.test(l.message), d.message.slice(0, 14) + ' / ' + l.message.slice(0, 14));
  rec('원문은 콘솔에만(화면 문장과 따로)', W.some(x => /Failed to fetch/.test(x)) && W.some(x => /JWT expired/.test(x)), `콘솔 ${W.length}줄`);
  const same = OPS.saveErr(d, '저장'); rec('이미 바꾼 오류는 다시 바꾸지 않음', same === d, same.message.slice(0, 20));

  // ② 그대로 두는 것
  const ko = OPS.saveErr({ message: '청소 기록의 이력은 지울 수 없습니다', code: 'P0001' }, '저장');
  rec('한국어 거절은 그대로("저장 실패: …")', !ko.ko && ko.message === '저장 실패: 청소 기록의 이력은 지울 수 없습니다' && ko.code === 'P0001', ko.message);
  const koE = new Error('다른 사람이 방금 이 객실을 바꿨습니다.'); rec('한국어 업무 안내(Error)는 같은 것 그대로', OPS.saveErr(koE) === koE, koE.message);
  const nf = OPS.saveErr({ message: 'Could not find the function public.ops_merge_if(p_col, p_expect) in the schema cache', code: 'PGRST202' }, '저장');
  const noFn = e => /PGRST202|ops_merge_if|Could not find the function/i.test(String(e && (e.code || '') + ' ' + (e.message || '')));   // js/svc.js와 같은 판정
  rec('"서버 함수 없음" 신호는 그대로(엔진의 예전 방식 저장 길 유지)', !nf.ko && noFn(nf) && nf.code === 'PGRST202', nf.message.slice(0, 50));

  // 저장 창구를 거쳐도 같은가(merge · set · update · remove · get)
  { const sb = fakeSb(), be = OPS.Store.makeSupabaseBackend(sb); sb.mode = 'lostBefore';
    const E = [await grab(be.merge('roomSvc', 'k', { a: 1 })), await grab(be.mergeIf('roomSvc', 'k', { a: 1 }, {})), await grab(be.set('tasks', 't', { a: 1 })), await grab(be.update('tasks', 't', { a: 1 }))];
    rec('저장 창구: 연결 끊김 → 한국어 · 다시 보내기 가능 · 원문 보관', E.every(e => e && e.ko && e.kind === 'net' && e.retry && !EN.test(e.message) && /Failed to fetch/.test(e.raw)), E.map(e => e && e.kind).join(' · '));
    sb.mode = { code: '42501', message: 'new row violates row-level security policy for table "ops_docs"' };
    const p = await grab(be.set('tasks', 't', { a: 1 }));
    rec('저장 창구: 권한 거절 → 한국어 · 다시 보내기 없음 · code 유지(화면이 42501을 본다)', p && p.kind === 'perm' && !p.retry && p.code === '42501' && !EN.test(p.message), p && p.message);
    sb.mode = { code: 'PGRST202', message: 'Could not find the function public.ops_merge' };
    const f = await grab(be.merge('roomSvc', 'k', { a: 1 }));
    rec('저장 창구: 서버 함수 없음은 그대로', f && !f.ko && noFn(f), f && f.message.slice(0, 40));
  }

  // ③ 두 번 저장 막기(새 기록)
  { const sb = fakeSb(), be = OPS.Store.makeSupabaseBackend(sb), doc = at => ({ title: '전등 교체', toDept: 'FM', createdAt: at, history: [{ at, act: '접수' }] });
    sb.mode = 'lostAfter'; sb.readFail = true; const e1 = await grab(be.add('tasks', doc(1796500000000))); sb.readFail = false;   // 2026-12-30(615)부터 바로 한 번 읽는다 → 그 읽기도 안 되는 때
    rec('응답 없음(서버에는 들어감 · 확인 읽기도 끊김): 실패로 알림', e1 && e1.kind === 'net' && rows(sb, 'tasks') === 1, `서버 ${rows(sb, 'tasks')}건`);
    sb.mode = 'ok'; const n0 = sb.inserts; const id2 = await be.add('tasks', doc(1796500009000));   // 다시 보내기: 시각만 다른 같은 내용
    rec('다시 보내기: 이미 들어간 기록을 찾아 새로 만들지 않음(서버 1건 그대로)', rows(sb, 'tasks') === 1 && sb.inserts === n0 && !!sb.server['tasks|' + id2], `서버 ${rows(sb, 'tasks')}건 · 새로 보낸 횟수 ${sb.inserts - n0}`);
    const id3 = await be.add('tasks', doc(1796500020000));
    rec('그 뒤 같은 내용을 일부러 한 번 더 만들면 새 기록(막지 않음)', rows(sb, 'tasks') === 2 && id3 !== id2, `서버 ${rows(sb, 'tasks')}건`);
  }
  { const sb = fakeSb(), be = OPS.Store.makeSupabaseBackend(sb), doc = at => ({ title: '수건 추가', createdAt: at });
    sb.mode = 'lostBefore'; await grab(be.add('tasks', doc(1796500000000)));
    sb.mode = 'ok'; await be.add('tasks', doc(1796500005000));
    rec('안 들어간 경우: 다시 보내면 1건 생김', rows(sb, 'tasks') === 1 && sb.reads === 2, `서버 ${rows(sb, 'tasks')}건 · 확인 읽기 ${sb.reads}번`);
  }
  { const sb = fakeSb(), be = OPS.Store.makeSupabaseBackend(sb);
    sb.mode = 'lostAfter'; sb.readFail = true; await grab(be.add('tasks', { title: '가', createdAt: 1796500000000 })); sb.readFail = false;
    sb.mode = 'ok'; const r0 = sb.reads; await be.add('tasks', { title: '나', createdAt: 1796500005000 });
    rec('내용이 다르면 따로 저장(확인 읽기도 안 함)', rows(sb, 'tasks') === 2 && sb.reads === r0, `서버 ${rows(sb, 'tasks')}건`);
    await be.add('handovers', { title: '가', createdAt: 1796500006000 });
    rec('다른 묶음의 같은 내용은 따로 저장', rows(sb, 'handovers') === 1, `인수인계 ${rows(sb, 'handovers')}건`);
  }
  { const sb = fakeSb(), be = OPS.Store.makeSupabaseBackend(sb), doc = at => ({ title: '확인 읽기 실패', createdAt: at });
    sb.mode = 'lostAfter'; sb.readFail = true; await grab(be.add('tasks', doc(1796500000000)));
    sb.mode = 'ok'; await be.add('tasks', doc(1796500005000));
    rec('한계: 확인 읽기가 실패하면 예전처럼 새로 만든다(2건) — 문서에 적음', rows(sb, 'tasks') === 2, `서버 ${rows(sb, 'tasks')}건`);
  }
  console.warn = warn;
  console.log('결과:', fails ? '실패 ' + fails : '통과');
  process.exit(fails ? 1 : 0);
})();
