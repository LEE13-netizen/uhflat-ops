// 2026-12-23 전체 재검수(대표 결정 467 = 가) B2 · B3 · B4 · B10 — 「재고」 숫자가 조용히 틀리던 것
//   가짜 서버가 줄을 실제로 쌓는다(stock_put · stock_fix · stock_chat_undo · stock_moves_list, 저장 0.5초 걸림)
//   ① 저장을 두 번 눌러도 1번 · 저장 단추에 동 이름 ② 동을 바꾸면 묻고 비움(다른 동으로 안 넘어감) · 다른 묶음에 적은 수도 저장
//   ③ [고치기] · [취소](기록 남음) · 채팅에서 온 줄은 글 확정까지 함께 ④ 관리자가 아니면 단추 없음 ⑤ 신관 부서장 = 신관으로 열림 · 지금 할 일은 신관만
//   ⑥ 폐기 저장 두 번 = 1건 · 응답만 잃고 다시 눌러도 1건 · 린넨 추가 기입 두 번 = 1건 ⑦ 연결 끊김 안내
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const FAKE = () => {
  const items = [['large', 'linen', '바스 타월', '장', 10], ['small', 'linen', '페이스 타월', '장', 20], ['water', 'supply', '생수', '병', 110]].map(([id, cat, name, unit, sort]) => ({ id, cat, name, unit, sort, on: true }));
  const now = () => new Date(Date.now()).toISOString(), ago = d => new Date(Date.now() - d * 864e5).toISOString();
  const K = window.__k = { calls: [], net: false, old: false, req: {}, L: [{ id: 1, b: 'main', item: 'large', kind: 'count', qty: 1200, src: 'hand', by: '시험부서장', at: ago(1) }, { id: 2, b: 'main', item: 'water', kind: 'note', qty: 30, src: 'chat', msg: 77, by: '시험직원', at: ago(1) }, { id: 3, b: 'main', item: 'small', kind: 'note', qty: 40, src: 'chat', msg: 77, by: '시험직원', at: ago(1) }] };
  let n = 10; const add = x => K.L.push(Object.assign({ id: ++n, at: now(), by: '나', src: 'hand' }, x)), of = (id, k) => K.L.filter(x => x.ref === id && x.kind === k), day = at => OPS.ymd(Date.parse(at));
  OPS.SB = { rpc: async (fn, a) => {
    a = JSON.parse(JSON.stringify(a || {})); K.calls.push([fn, a]);
    if (fn === 'stock_moves_list') {
      const base = []; ['main', 'annex'].forEach(b => items.forEach(it => { const c = K.L.filter(x => x.b === b && x.item === it.id && x.kind === 'count' && day(x.at) < a.p_from && !of(x.id, 'void').length).pop(); if (!c) return;
        const q = x => { const f = of(x.id, 'fix').pop(); return f ? f.qty : x.qty; };
        base.push({ b, item: it.id, qty: q(c), at: c.at, in_after: K.L.filter(x => x.b === b && x.item === it.id && x.kind === 'in' && x.at > c.at && !of(x.id, 'void').length).reduce((s, x) => s + q(x), 0) }); }));
      return { data: { items, moves: K.L.filter(x => day(x.at) >= a.p_from && day(x.at) <= a.p_to), base }, error: null };
    }
    await new Promise(r => setTimeout(r, 500));
    // DB 규칙 0101 흉내: 같은 번호 = 처음 결과(다른 내용이면 거절). old = 0101 전 서버(p_req를 모름)
    if (a.p_req !== undefined && (fn === 'stock_put' || fn === 'stock_fix')) {
      if (K.old) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function public.' + fn } };
      const h = JSON.stringify(fn === 'stock_put' ? [a.p_kind, a.p_b, a.p_lines.map(l => [l.item, l.qty, l.note])] : [a.p_id, a.p_qty]);
      if (K.req[a.p_req]) { const same = K.req[a.p_req] === h; if (K.net) { K.net = false; return { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } }; } return same ? { data: { dup: true }, error: null } : { data: null, error: { code: '22023', message: '같은 번호로 다른 내용이 왔습니다' } }; }
      if (K.net !== true) K.req[a.p_req] = h;
    }
    if (K.net) { if (K.net === 'after' && fn === 'stock_fix') { const m = K.L.find(x => x.id === a.p_id); add(a.p_qty == null ? { b: m.b, item: m.item, kind: 'void', ref: m.id } : { b: m.b, item: m.item, kind: 'fix', qty: a.p_qty, ref: m.id }); } if (K.net === 'after' && fn === 'stock_put') a.p_lines.forEach(l => add({ b: a.p_b, item: l.item, kind: a.p_kind, qty: l.qty })); K.net = false; return { data: null, error: { message: 'TypeError: Failed to fetch', code: '' } }; }
    if (fn === 'stock_put') { a.p_lines.forEach(l => add({ b: a.p_b, item: l.item, kind: a.p_kind, qty: l.qty, calc: l.calc, note: l.note })); return { data: { n: a.p_lines.length }, error: null }; }
    if (fn === 'stock_fix') { const m = K.L.find(x => x.id === a.p_id); add(a.p_qty == null ? { b: m.b, item: m.item, kind: 'void', ref: m.id } : { b: m.b, item: m.item, kind: 'fix', qty: a.p_qty, ref: m.id }); return { data: { id: n }, error: null }; }
    if (fn === 'stock_chat_undo') { K.L.filter(x => x.msg === a.p_msg && !x.ref).forEach(m => add({ b: m.b, item: m.item, kind: 'void', ref: m.id, msg: m.msg })); return { data: {}, error: null }; }
    return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
  } };
  window.__cm = OPS.Stock.canMgr; OPS.Stock.canMgr = () => window.__mgr !== false; OPS.Stock.S.on = null; OPS.Stock.S.at = 0;
  window.__conf = []; window.__say = true; window.confirm = t => { window.__conf.push(t); return window.__say; };
};
const C = '#stkCard ';
const calls = (p, fn) => p.evaluate(fn => window.__k.calls.filter(c => c[0] === fn).map(c => c[1]), fn);
const card = p => p.evaluate(() => { const c = document.getElementById('stkCard'); const row = id => { const r = c.querySelector(`[data-stkrow="${id}"]`); return r ? [...r.cells].map(x => x.textContent.trim()) : null; };
  return { t: c.innerText.replace(/\s+/g, ' '), msg: [...c.querySelectorAll('.msg')].map(x => x.textContent).join(' / '), large: (row('large') || [])[1], water: (row('water') || [])[1], b: (c.querySelector('[data-stk^="b|"][aria-pressed="true"]') || {}).textContent, save: (c.querySelector('[data-stk^="save|"]') || {}).textContent || '',
    log: [...c.querySelectorAll('[data-stklog]')].map(x => x.textContent.replace(/\s+/g, ' ').trim()), btn: c.querySelectorAll('[data-stk^="edit|"],[data-stk^="void|"]').length, over: document.documentElement.scrollWidth - innerWidth }; });
const twice = (p, sel) => p.evaluate(sel => { const f = () => { const e = document.querySelector(sel); if (e) e.click(); }; f(); f(); setTimeout(f, 120); }, sel);
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', mobile: true, time: '2026-12-21T10:00:00+09:00' });
  page.setDefaultTimeout(6000);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  await page.evaluate(FAKE); await go(page, 'desk'); await page.waitForTimeout(1200);
  // ① 두 번 누름
  await page.click(C + '[data-stk="form|in"]'); await page.fill(C + '[data-stkq="large"]', '50'); await page.waitForTimeout(150);
  let v = await card(page); const lbl = v.save;
  await twice(page, C + '[data-stk="save|in"]'); await page.waitForTimeout(250);
  const mid = await page.evaluate(() => { const e = document.querySelector('#stkCard [data-stk="save|in"]'); return e ? [e.disabled, e.textContent, document.querySelector('#stkCard [data-stkq="large"]').value] : null; });
  await page.waitForTimeout(1500); let P = await calls(page, 'stock_put'); v = await card(page);
  rec('①-1 [본관에 입고 저장] 3번 연달아 누름 → 서버 저장 1번 · 저장하는 동안 단추 꺼짐 · 적은 수는 보임', P.length === 1 && lbl === '본관에 입고 저장' && mid && mid[0] === true && mid[1] === '저장 중…' && mid[2] === '50', JSON.stringify([P.length, lbl, mid]));
  rec('①-2 총재고 = 1200 + 50 · 결과 한 줄에 동 이름', v.large === '1,250' && /✓ 본관 입고 1품목 저장/.test(v.msg), v.large + ' ' + v.msg);
  // ② 동 바꾸기 · 다른 묶음
  await page.click(C + '[data-stk="form|count"]'); await page.fill(C + '[data-stkq="large"]', '999'); await page.fill('[data-stknote]', '오전 실사');
  await page.evaluate(() => { window.__say = false; }); await page.click(C + '[data-stk="b|annex"]'); await page.waitForTimeout(300); v = await card(page);
  const keep = await page.evaluate(() => [document.querySelector('#stkCard [data-stkq="large"]').value, document.querySelector('[data-stknote]').value, window.__conf.slice(-1)[0]]);
  rec('②-1 적는 중 [신관] → 묻고, 아니오면 본관 그대로 · 적은 수 · 메모 그대로', v.b === '본관' && keep[0] === '999' && keep[1] === '오전 실사' && /본관에 적던 수가 있습니다\(1품목\)/.test(keep[2]), JSON.stringify(keep));
  await page.evaluate(() => { window.__say = true; }); await page.click(C + '[data-stk="b|annex"]'); await page.waitForTimeout(900); v = await card(page);
  const emp = await page.evaluate(() => [document.querySelector('#stkCard [data-stkq="large"]').value, document.querySelector('[data-stknote]').value]);
  rec('②-2 네 → 신관 칸이 비어 있음(본관에서 센 수가 넘어오지 않음) · 단추 "신관에 실사 저장"', v.b === '신관' && emp.join('') === '' && v.save === '신관에 실사 저장', JSON.stringify([emp, v.save]));
  await page.fill(C + '[data-stkq="large"]', '300'); await page.click(C + '[data-stk="cat|supply"]'); await page.waitForTimeout(300); await page.fill(C + '[data-stkq="water"]', '24'); await page.waitForTimeout(150); v = await card(page);
  await page.click(C + '[data-stk="save|count"]'); await page.waitForTimeout(1500); P = await calls(page, 'stock_put'); const last = P[P.length - 1];
  rec('②-3 [린넨] 묶음에 적고 [비품]으로 바꿔도 둘 다 저장 · "다른 묶음에 적은 수도 함께" 안내', /다른 묶음에 적은 수도 함께 저장됩니다: 바스 타월 300/.test(v.t) && last.p_b === 'annex' && last.p_lines.map(l => l.item + l.qty).sort().join() === 'large300,water24', JSON.stringify(last));
  await page.click(C + '[data-stk="cat|all"]'); await page.click(C + '[data-stk="b|main"]'); await page.waitForTimeout(900);
  // ③ 고치기 · 취소
  v = await card(page); rec('③-1 최근 실사 · 입고: 본관 4줄(신관 줄 없음) · 줄마다 [고치기] · [취소] · 넘침 0', v.log.length === 4 && v.btn === 8 && v.over <= 0, JSON.stringify(v.log));
  const inId = await page.evaluate(() => window.__k.L.find(x => x.kind === 'in').id);
  await page.click(C + `[data-stk="edit|${inId}"]`); await page.fill(`#stkFix-${inId}`, '5'); await twice(page, C + `[data-stk="fix|${inId}"]`); await page.waitForTimeout(1600);
  v = await card(page); let F = await calls(page, 'stock_fix');
  rec('③-2 입고 50 → 5로 고침(두 번 눌러도 1번) → 총재고 1,205 · 줄에 "고침 50 → 5 · 나"', F.length === 1 && F[0].p_qty === 5 && v.large === '1,205' && v.log.some(x => /고침 50 → 5 · 나/.test(x)), JSON.stringify([F, v.large]));
  await page.click(C + `[data-stk="void|${inId}"]`); await page.waitForTimeout(1600); v = await card(page); F = await calls(page, 'stock_fix');
  rec('③-3 [취소] → 묻고 총재고 1,200 · 줄은 "취소됨"으로 남음(지우지 않음)', F.length === 2 && F[1].p_qty === null && v.large === '1,200' && v.log.length === 4 && v.log.some(x => /취소됨 나/.test(x)), JSON.stringify([F, v.large, v.log[0]]));
  await page.click(C + '[data-stk="void|2"]'); await page.waitForTimeout(1600); const U = await calls(page, 'stock_chat_undo'), cf = await page.evaluate(() => window.__conf.slice(-1)[0]); v = await card(page);
  rec('③-4 채팅에서 온 줄 취소 = 그 글의 품목 모두 · 글 확정도 함께(stock_chat_undo)', U.length === 1 && U[0].p_msg === 77 && /생수 30 · 페이스 타월 40|페이스 타월 40 · 생수 30/.test(cf) && /채팅 글의 확정도/.test(cf) && v.log.filter(x => /취소됨/.test(x)).length === 3, cf);
  await page.evaluate(() => { const L = window.__k.L; L.push({ id: 90, b: 'main', item: 'large', kind: 'count', qty: 700, src: 'hand', by: '가', at: new Date(Date.now() - 8 * 864e5).toISOString() }, { id: 91, b: 'main', item: 'large', kind: 'fix', qty: 710, ref: 90, src: 'hand', by: '가', at: new Date().toISOString() }); });
  await page.click(C + '[data-stk="off|-1"]'); await page.waitForTimeout(1200);
  const old = await page.evaluate(() => { const S = OPS.Stock.S; return OPS.Stock.settle(S.moves).find(m => m.id === 90); });
  rec('③-5 지난주 실사를 오늘 고친 것 → 지난주를 봐도 고친 값(710)', old && old.qty === 710, JSON.stringify(old)); await page.click(C + '[data-stk="off|0"]'); await page.waitForTimeout(900);
  // ⑦ 연결 끊김: 저장은 됐는데 응답만 못 받음
  await page.click(C + '[data-stk="form|in"]'); await page.fill(C + '[data-stkq="water"]', '7'); await page.evaluate(() => { window.__k.net = 'after'; }); await page.click(C + '[data-stk="save|in"]'); await page.waitForTimeout(1500); v = await card(page);
  const w7 = await page.evaluate(() => document.querySelector('#stkCard [data-stkq="water"]').value);
  rec('⑦-1 응답을 못 받으면 "그대로 다시 저장을 눌러 주세요 … 두 번 저장되지 않습니다" · 적은 수 그대로 · 기록 칸에 그 줄이 보임', /저장됐는지 모릅니다 — 그대로 다시 저장을 눌러/.test(v.msg) && w7 === '7' && /생수 7/.test(v.log[0]), v.msg + ' / ' + v.log[0]);
  const nIn = q => page.evaluate(q => window.__k.L.filter(x => x.kind === 'in' && x.item === 'water' && (q == null || x.qty === q)).length, q);
  const reqs = async () => (await calls(page, 'stock_put')).map(x => x.p_req), save = C + '[data-stk="save|in"]', openIn = async q => { await page.click(C + '[data-stk="form|in"]'); await page.fill(C + '[data-stkq="water"]', String(q)); };
  await twice(page, save); await page.waitForTimeout(1600); let rq = (await reqs()).slice(-2); v = await card(page);
  rec('⑦-2 그대로 다시 누름(연달아 3번) → 같은 번호 · 입고 1줄뿐 · 저장됨으로 끝남', rq[0] && rq[0] === rq[1] && (await nIn(7)) === 1 && /✓ 본관 입고 1품목 저장/.test(v.msg), JSON.stringify([rq, await nIn(7), v.msg]));
  await openIn(7); await page.click(save); await page.waitForTimeout(1500); const rq3 = (await reqs()).pop();
  rec('⑦-3 저장이 끝난 뒤 창을 새로 열어 같은 수를 적음 → 새 번호 · 새 줄(진짜 두 번째 입고)', rq3 !== rq[1] && (await nIn(7)) === 2, await nIn(7));
  await openIn(8); await page.evaluate(() => { window.__k.net = 'after'; }); await page.click(save); await page.waitForTimeout(1500); await page.fill(C + '[data-stkq="water"]', '9'); await page.click(save); await page.waitForTimeout(1500); rq = (await reqs()).slice(-2);
  rec('⑦-4 값을 바꿔 다시 누름(8 → 9) → 새 번호 · 새 줄', rq[0] !== rq[1] && (await nIn(8)) === 1 && (await nIn(9)) === 1, JSON.stringify(rq));
  await openIn(11); await page.evaluate(() => { window.__k.net = true; }); await page.click(save); await page.waitForTimeout(1500); const z0 = await nIn(11); await page.click(save); await page.waitForTimeout(1500);
  rec('⑦-5 서버에 닿지도 못한 실패 → 다시 누르면 그때 1줄 저장', z0 === 0 && (await nIn(11)) === 1, z0);
  const vid = await page.evaluate(() => window.__k.L.find(x => x.kind === 'in' && x.qty === 9).id), fixN = k => page.evaluate(([id, k]) => window.__k.L.filter(x => x.ref === id && x.kind === k).length, [vid, k]);
  await page.click(C + `[data-stk="edit|${vid}"]`); await page.fill(`#stkFix-${vid}`, '6'); await page.evaluate(() => { window.__k.net = 'after'; }); await page.click(C + `[data-stk="fix|${vid}"]`); await page.waitForTimeout(1500); v = await card(page); const fm = v.msg;
  rec('⑦-6 [고치기] 응답만 잃음 → 다시 읽어 들어간 것을 알아봄: "고쳤습니다" · 고침 1줄 · 적는 칸 닫힘', (await fixN('fix')) === 1 && /✓ 입고 생수 6\(으\)로 고쳤습니다/.test(fm) && !(await page.locator(`#stkFix-${vid}`).count()), fm);
  const vo = C + `[data-stk="void|${vid}"]`; await page.evaluate(() => { window.__k.net = true; }); await page.click(vo); await page.waitForTimeout(1500); const v0 = [await fixN('void'), (await card(page)).msg];
  await page.evaluate(() => { window.__k.net = 'after'; }); await page.click(vo); await page.waitForTimeout(1500); v = await card(page);
  rec('⑦-8 [취소] 서버에 못 닿음 → "그대로 다시 [취소]" · 응답만 잃음 → "취소했습니다" · 취소 1줄', v0[0] === 0 && /그대로 다시 \[취소\]를/.test(v0[1]) && (await fixN('void')) === 1 && /✓ 입고 1품목을 취소했습니다/.test(v.msg), JSON.stringify([v0, v.msg]));
  await openIn(15); await page.evaluate(() => { window.__k.net = 'after'; }); await page.click(save); await page.waitForTimeout(1500); await page.click(C + '.stkform [data-stk="form|"]'); await page.waitForTimeout(200); const c1 = (await card(page)).msg; await page.click(C + '[data-stk="form|in"]'); await page.waitForTimeout(200); const c2 = (await card(page)).msg;
  await page.fill(C + '[data-stkq="water"]', '15'); await page.click(save); await page.waitForTimeout(1500); const c3 = await nIn(15); await page.click(C + '[data-stk="form|in"]'); await page.waitForTimeout(200); const c4 = (await card(page)).msg;
  rec('⑦-9 끊긴 뒤 창을 닫았다 열어도 "맨 위를 먼저 보세요" · 그래도 저장하면 새 줄(진짜 두 번째 입고) · 저장 뒤에는 안내 없음', /맨 위를 먼저 보세요/.test(c1) && /맨 위를 먼저 보세요/.test(c2) && c3 === 2 && !/맨 위/.test(c4), JSON.stringify([c1, c3, c4]));
  await page.click(C + '[data-stk="form|item"]'); await page.fill('#stkName', '가짜 품목'); await page.evaluate(() => { window.__k.net = true; }); await page.click(C + '[data-stk="save|item"]'); await page.waitForTimeout(1500); v = await card(page);
  rec('⑦-10 「기타 품목 더하기」가 끊기면 "위 품목 표에 없을 때만"', /위 품목 표에 없을 때만/.test(v.msg), v.msg); await page.click(C + '.stkform [data-stk="form|"]');
  // 0101 전 서버: 번호를 모른다 → 번호 없이 저장되고, 끊기면 예전 안내(기록에 없을 때만)
  await page.evaluate(() => { window.__k.old = true; }); await openIn(13); await page.click(save); await page.waitForTimeout(2000); v = await card(page); const o1 = [await nIn(13), v.msg];
  await openIn(14); await page.evaluate(() => { const K = window.__k, r = OPS.SB.rpc; OPS.SB.rpc = async (f, a) => { if (f === 'stock_put' && a.p_req === undefined) { K.net = 'after'; OPS.SB.rpc = r; } return r(f, a); }; }); await page.click(save); await page.waitForTimeout(2200); v = await card(page);
  rec('⑦-7 0101이 아직 없는 서버: 저장 1줄 그대로 됨 · 끊기면 "아래 기록에 없을 때만" 안내', o1[0] === 1 && /✓ 본관 입고/.test(o1[1]) && (await nIn(14)) === 1 && /없을 때만 다시 저장/.test(v.msg), JSON.stringify([o1, v.msg]));
  await page.evaluate(() => { window.__k.old = false; });
  await page.click(C + '.stkform [data-stk="form|"]');
  // ④ 관리자 아님
  await page.evaluate(() => { window.__mgr = false; }); await page.click(C + '[data-stk="view|d"]'); await page.waitForTimeout(900); v = await card(page);
  rec('④ 재고 관리자가 아니면 기록은 보이고 [고치기] · [취소] 없음', v.log.length > 0 && v.btn === 0, v.btn);
  // ⑤ 신관 부서장
  await page.evaluate(() => { window.__mgr = undefined; OPS.Stock.canMgr = window.__cm; OPS.Auth = { kind: 'personal', uid: 'u-annex', name: '신관부서장', dept: 'HK', role: 'dept_admin', head: true, homeB: 'annex', hbKnown: true, lead: false, owner: false, admin: true, allowed: ['HK'], lock() {} }; });
  await page.evaluate(() => document.querySelector('[data-tab="desk"]').click()); await page.waitForTimeout(1500);
  v = await card(page); const flow = await page.evaluate(() => (document.querySelector('.deskflow') || {}).innerText || '');
  rec('⑤ 신관 부서장: 「재고」가 신관으로 열림 · 지금 할 일 · 판정 줄은 신관만(1동 남음, 본관 실사 알림 없음)', v.b === '신관' && /1동/.test(flow) && !/2동|본관/.test(flow), flow.replace(/\s+/g, ' ').slice(0, 220));
  // ⑤-2 하우스맨: 실사는 재고 관리자 몫(391 = 가) — 할 수 없는 [실사 적기] · ① 수 적기를 시키지 않음
  await page.evaluate(() => { OPS.Auth = { kind: 'personal', uid: 'u-hm', name: '박하우스', title: '하우스맨', dept: 'HK', role: 'staff', head: false, homeB: 'main', hbKnown: true, lead: false, owner: false, admin: false, allowed: ['HK'], lock() {} }; document.querySelector('[data-tab="desk"]').click(); }); await page.waitForTimeout(1500);
  const hm = await page.evaluate(() => ({ t: document.getElementById('view').innerText.replace(/\s+/g, ' '), b: document.querySelectorAll('#view [data-stk="form|count"]').length }));
  rec('⑤-2 하우스맨: [실사 적기] 단추가 없고, "수 적기"를 지금 할 일로 보이지 않음 · 누가 세는지 한 줄', hm.b === 0 && !/수 적기/.test(hm.t) && !/\[실사 적기\]로 (처음|세어)/.test(hm.t) && /키핑 부서장이/.test(hm.t), hm.t.slice(0, 200));
  await page.evaluate(() => { OPS.Auth = undefined; });
  // ⑥ 폐기 · 추가 기입 두 번
  const { page: p2, log: log2 } = await open(b, { role: 'hk', time: '2026-12-02T13:00:00+09:00' });
  p2.setDefaultTimeout(6000);
  await p2.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const A = OPS.LinenLedger.api; window.__n = 0; window.__lose = false;
    OPS.LinenLedger.api = me => { const a = A(me), add = a.add; a.add = async x => { window.__n++; await new Promise(r => setTimeout(r, 400));
      if (x.id && JSON.parse(localStorage.getItem('opsFrame:v1:linenLog') || '[]').some(r => r.id === x.id)) throw Object.assign(new Error('duplicate key'), { code: '23505' });
      const r = await add.call(a, x); if (window.__lose && x.kind === 'discard') { window.__lose = false; throw new Error('저장하지 못했습니다 — 인터넷 연결을 확인한 뒤 다시 눌러 주세요.'); } return r; }; return a; }; });
  await go(p2, 'desk'); await p2.waitForTimeout(700);
  const lg = () => p2.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:linenLog') || '[]').map(r => r.kind + ':' + (r.qty || '')));
  const newLg = async () => { await p2.locator('[data-lgnew="1"]:visible').first().click(); await p2.waitForTimeout(200); await p2.click('#dlg [data-lgi="large"]'); await p2.click('#dlg [data-lgw="torn"]'); };
  await newLg(); await twice(p2, '#dlg [data-lgsave]'); await p2.waitForTimeout(1500); let L = await lg();
  rec('⑥-1 폐기 [저장] 3번 연달아 → 폐기 1건(+ 부서장 확인 1줄)', L.join() === 'discard:1,ok:', L.join());
  await newLg(); await p2.evaluate(() => { window.__lose = true; }); await p2.click('#dlg [data-lgsave]'); await p2.waitForTimeout(900);
  const st1 = await p2.evaluate(() => { const e = document.querySelector('#dlg [data-lgsave]'); return document.getElementById('dlg').open && e && !e.disabled && e.textContent; });
  await p2.click('#dlg [data-lgsave]'); await p2.waitForTimeout(1500); L = await lg();
  rec('⑥-2 저장은 됐는데 응답만 잃음 → 창이 남아 다시 누름 → 같은 번호라 1건만 늘고 확인까지 이어짐', st1 === '저장' && L.join() === 'discard:1,ok:,discard:1,ok:' && !(await p2.evaluate(() => document.getElementById('dlg').open)), JSON.stringify([st1, L]));
  const rid = await p2.evaluate(async () => { const D = '2026-12-02', r = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[D].rooms, id = Object.keys(r).filter(k => r[k].stay === '연박' && k.startsWith('main-')).sort()[0], w = { role: 'HK', name: '오본관', uid: 'u-t1' }; window.__guardRole = 'FO'; await OPS.Svc.request(D, id, (await OPS.Store.get('roomSvc', D + '__' + id)) || null, { role: 'FO', name: '이프론', uid: 'u-f' }, { from: '11:00', to: '13:00', kinds: ['정비'], memo: '' }); window.__guardRole = 'HK'; await OPS.Svc.start(D, id, (await OPS.Store.get('roomSvc', D + '__' + id)) || null, w); window.__guardRole = ''; const f = OPS.Svc.lnAdd; OPS.Svc.lnAdd = async (...a) => { await new Promise(r => setTimeout(r, 300)); return f(...a); }; return id; });
  await go(p2, 'svc'); await p2.waitForTimeout(700); await p2.locator(`[data-lnadd="${rid}"]:visible`).first().click(); await p2.click('#dlg [data-lnadd-n="large.1"]'); await twice(p2, '#dlg [data-lnadd-ok]'); await p2.waitForTimeout(1300);
  const ad = await p2.evaluate(id => ((JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc'))['2026-12-02__' + id] || {}).lnAdd || []).length, rid);
  rec('⑥-3 [린넨 추가 기입] 저장 3번 연달아 → 1줄', ad === 1, ad);
  // 저장은 됐는데 응답만 잃음 → 같은 수로 다시 = 1줄, 수를 바꾸면 새 줄
  await p2.evaluate(() => { const w = OPS.Svc.lnAdd; window.__cut = true; OPS.Svc.lnAdd = async (...a) => { const r = await w(...a); if (window.__cut) { window.__cut = false; throw new Error('저장하지 못했습니다 — 인터넷 연결을 확인한 뒤 다시 눌러 주세요.'); } return r; }; });
  const adN = () => p2.evaluate(id => ((JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc'))['2026-12-02__' + id] || {}).lnAdd || []).map(x => x.large), rid);
  const opAdd = async n => { await p2.locator(`[data-lnadd="${rid}"]:visible`).first().click(); await p2.click(`#dlg [data-lnadd-n="large.${n}"]`); };
  await opAdd(2); await p2.click('#dlg [data-lnadd-ok]'); await p2.waitForTimeout(900); const a1 = await adN(); await p2.click('#dlg [data-lnadd-n="large.2"]'); await p2.click('#dlg [data-lnadd-ok]'); await p2.waitForTimeout(1300); const a2 = await adN();
  rec('⑥-4 추가 기입: 응답만 잃고 켜져 있는 같은 숫자를 또 누른 뒤 다시 → 1줄만 늘어남 · 창 닫힘', a1.length === 2 && a2.join() === '2,1' && !(await p2.evaluate(() => document.getElementById('dlg').open)), JSON.stringify([a1, a2]));
  await opAdd(2); await p2.evaluate(() => { window.__cut = true; }); await p2.click('#dlg [data-lnadd-ok]'); await p2.waitForTimeout(900); await p2.click('#dlg [data-lnadd-n="large.3"]'); await p2.click('#dlg [data-lnadd-ok]'); await p2.waitForTimeout(1300); const a3 = await adN();
  rec('⑥-5 추가 기입: 새로 열면 같은 수라도 새 줄 · 수를 바꾸면(2 → 3) 새 줄', a3.join() === '3,2,2,1', a3.join());
  const E = log.concat(log2).filter(x => /pageerror/.test(x)); rec('화면 오류 없음', !E.length, E.slice(0, 2).join(' | ') || '0');
  await b.close(); const ok = R.every(Boolean); console.log(`결과: ${ok ? '통과' : '실패'} (${R.filter(Boolean).length}/${R.length})`); process.exit(ok ? 0 : 1);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.stack || e)); process.exit(1); });
