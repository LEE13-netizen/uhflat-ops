// 끝나지 않는 읽기(2026-12-29) — 요청 하나가 답 없이 매달려도(노트북 잠듦 · 망 바뀜) 15초 뒤 놓고 다음에 다시 읽는다(js/model.js OPS.readT 한 곳).
//   예전: "읽는 중" 표시가 풀리지 않아 새로고침 전까지 성함 · 특이사항 · 직원 목록 · 청소표 순서 · 채팅을 다시 읽지 않았다.
//   ① 성함 판 · 객실 창 · 특이사항 · 비번: 처음부터 매달림 → 오류 → 1분 뒤 저절로 읽음 ② 앞서 읽은 값은 늦어도 10분까지 그대로 ③ 저장(guest_put)에는 제한 없음(두 번 저장 막기)
//   ④ 직원 목록: 못 읽은 것을 "0명"으로 두지 않고 다시 읽음 ⑤ 청소표 순서: 매달려도 다시 읽음 ⑥ 채팅: 첫 읽기가 매달려도 저절로 열림
// 이름은 모두 지어낸 값이다. 서버에 연결하지 않는다.
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
(async () => {
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date(`${D}T15:00:00+09:00`) }); await p.goto(URL + '#fo'); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '프론트' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(500);
  await p.evaluate(() => {
    const M = window.__m = { hang: true, n: {}, aborted: 0 }, hit = x => { M.n[x] = (M.n[x] || 0) + 1; };
    const ans = (name, data) => { hit(name); const hung = M.hang === true || (Array.isArray(M.hang) && M.hang.includes(name));
      const pr = hung ? new Promise(() => {}) : Promise.resolve(typeof data === 'function' ? data() : { data, error: null });
      pr.abortSignal = s => { s.addEventListener('abort', () => { M.aborted++; }); return pr; }; return pr; };
    const T = { profiles: () => [{ user_id: 'u1', name: '가짜키핑', clean_name: '가짜', active: true, departments: { code: 'HK' } }], clean_room_ref: () => [{ room_id: 'main-201', u: 7 }], chat_msgs: () => [{ id: 5, at: new Date().toISOString(), uid: 'x', name: '가짜직원', dept: 'FO', kind: 'user', body: '가짜 글', rooms: [], bld: 'common', mention_uids: [], mention_depts: [], photos: [] }] };
    const from = t => { const q = {}; ['select', 'eq', 'is', 'in', 'gt', 'lt', 'gte', 'order', 'limit', 'maybeSingle', 'single'].forEach(f => { q[f] = () => q; });
      let run; const go = () => run || (run = ans(t, (T[t] || (() => []))())); q.then = (a, z) => go().then(a, z); q.abortSignal = s => { go().abortSignal(s); return q; }; return q; };
    window.OPS.Auth = { kind: 'personal', uid: 'u-me', name: '가짜프론트', dept: 'FO', role: 'staff', owner: true, allowed: ['FO'], lock() {} };
    window.OPS.SB = { from, rpc: (fn, a) => ans(fn, () => M.bad && /^guest_/.test(fn) ? { data: null, error: { code: '57014', message: 'canceling statement' } } : ({
      guest_board: { data: { rows: [{ room: 'main-201', k: 'in', name: '가짜손님' }] }, error: null }, guest_note_board: { data: { rows: [{ room: 'main-201', k: 'in', note: '가짜 메모' }] }, error: null },
      guest_get: { data: { row: { room: a && a.p_room, name: '가짜손님' } }, error: null }, door_pw_can: { data: { view: true, edit: true }, error: null }, door_pw_list: { data: [{ room: 'main-201', pw: '0000' }], error: null }
    })[fn] || { data: null, error: { code: 'x', message: 'no' } }), channel() { const c = { on() { return c; }, subscribe() { return c; }, track() {}, unsubscribe() {} }; return c; }, removeChannel() {} };
  });
  const look = () => p.evaluate(D => { const G = OPS.Guest, B = G.board(D), N = G.note(D), P = G.peek('main-201', D), W = OPS.DoorPw && OPS.DoorPw.map(); return { b: B && (B.map ? B.map['main-201'].in : 'err'), be: !!(B && B.err), n: N && (N.map ? N.map['main-201'].in : 'err'), p: P && (P.row ? P.row.name : 'err'), w: W && W['main-201'].pw }; }, D);
  const step = async s => { await p.clock.fastForward(s * 1000); await p.waitForTimeout(80); };
  // ① 처음부터 매달림
  let L = await look(); await step(14); const at14 = await look(); await step(2); const at16 = await look();
  rec('① 처음 읽기가 매달리면 15초 뒤 "못 읽음"으로 돌아옴(전에는 끝없이 읽는 중)', L.b === null && at14.b === null && at16.b === 'err' && at16.p === 'err' && at16.n === 'err', JSON.stringify([L, at14, at16]));
  rec('①-2 매달린 요청은 끊는다', await p.evaluate(() => window.__m.aborted) >= 3, await p.evaluate(() => window.__m.aborted));
  const err = () => p.evaluate(D => [(OPS.Guest.board(D) || {}).err || '', (OPS.Guest.peek('main-201', D) || {}).err || ''], D), e1 = await err();
  await p.evaluate(() => { window.__m.hang = false; window.__m.bad = true; }); await step(62); await look(); await step(1); const e2 = await err();
  rec('①-4 글 구분(결정 598): 답이 늦음 = "서버 답이 늦어 … 저절로 다시" · 서버 오류 = 591 글 그대로', /^서버 답이 늦어 성함을/.test(e1[0]) && /^서버 답이 늦어 예약자 정보를/.test(e1[1]) && e2[0] === '예약자 정보를 불러오지 못했습니다. 잠시 뒤 다시 열어 주십시오.' && e2[1] === e2[0], JSON.stringify([e1, e2]));
  await p.evaluate(() => { window.__m.bad = false; }); await step(62); await look(); await step(1); await look(); await step(1); L = await look();
  rec('①-3 연결이 돌아오면 새로고침 없이 성함 · 특이사항 · 객실 창 · 비번을 다시 읽음', L.b === '가짜손님' && L.n === '가짜 메모' && L.p === '가짜손님' && L.w === '0000', JSON.stringify(L));
  // ② 앞서 읽은 값
  await p.evaluate(() => { window.__m.hang = true; }); await step(62); await look(); await step(16); const keep = await look();
  rec('② 다시 읽기가 매달려도 앞서 읽은 값은 그대로 보임', keep.b === '가짜손님' && keep.n === '가짜 메모' && keep.p === '가짜손님' && keep.w === '0000', JSON.stringify(keep));
  for (let i = 0; i < 11; i++) { await step(62); await look(); await step(16); await look(); } const old = await look();
  rec('②-2 10분 넘게 못 읽으면 옛 성함을 계속 보이지 않음', old.b === 'err' && old.n === 'err' && old.p === 'err', JSON.stringify(old));
  // ③ 저장에는 제한 없음
  const w = await p.evaluate(() => { window.__put = 'wait'; OPS.Guest.put({ room: 'main-201', ci: '2026-12-02' }, 1).then(() => { window.__put = 'ok'; }, () => { window.__put = 'err'; }); return window.__put; });
  await step(40); rec('③ 저장은 시간이 지났다고 실패로 돌리지 않음(서버에 닿았을 수 있음)', w === 'wait' && await p.evaluate(() => window.__put) === 'wait', '');
  // ④ 직원 목록
  const ros = () => p.evaluate(() => { const n = window.__m.n.profiles || 0; const r = OPS.rosterReload(); window.__r = 'busy'; r.then(() => { window.__r = 'done'; }); return n; });
  await ros(); await step(16); const r1 = await p.evaluate(() => window.__r);
  rec('④ 직원 목록 읽기가 매달려도 15초 뒤 놓음', r1 === 'done', r1);
  // ⑤ 청소표 순서(「청소 · 재실」 표)
  await p.evaluate(() => { window.__m.n = {}; }); const svc = async () => { await p.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); (document.querySelector('[data-tab="board"]') || { click() {} }).click(); (document.querySelector('[data-tab="svc"]') || { click() {} }).click(); }); await p.waitForTimeout(150); };
  await svc(); const c0 = await p.evaluate(() => window.__m.n.clean_room_ref || 0); await step(16); await step(50); await svc(); await step(16); await step(50); await svc(); const c1 = await p.evaluate(() => window.__m.n.clean_room_ref || 0);
  rec('⑤ 청소표 순서 읽기가 매달려도 1분쯤 뒤 다시 읽음(전에는 1번 뒤 멈춤)', c0 >= 1 && c1 >= c0 + 1, JSON.stringify([c0, c1]));
  // ⑥ 채팅 첫 읽기
  if (!(await p.evaluate(() => !!window.OPS_CHAT))) await p.addScriptTag({ url: 'http://127.0.0.1:8765/web/chat.js' });
  await p.evaluate(() => { window.OPS_CHAT.mount(); }); await step(5); const on0 = await p.evaluate(() => OPS.Chat.state().on);
  await p.evaluate(() => { window.__m.hang = false; }); await step(12); await step(31); const on1 = await p.evaluate(() => OPS.Chat.state());
  rec('⑥ 채팅 첫 읽기가 매달려도 저절로 다시 열림', !on0 && on1.on && on1.n === 1, JSON.stringify([on0, on1.on, on1.n]));
  rec('화면 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close(); console.log(`읽기 시간 제한: ${R.filter(Boolean).length}/${R.length}`); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
