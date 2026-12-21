// 2026-12-21 「재고」 카드(web/stock.js, 결정 389 넓힌 범위 · 390~397 = 가) — 가짜 서버(stock_moves_list · stock_put · stock_item_put)로 시험
//   ① 서버에 0092가 없으면(지금 시험판 = OPS.SB 없음) 카드가 숨고 아래 「린넨 · 세탁」 칸은 그대로
//   ② 가짜 서버: 메뉴 「재고」 · 카드 · 표(린넨 8 · 비품 · 기타 묶음) · 지금 계산 = 실사 + 그 뒤 입고 − 그 뒤 불출(비품)
//   ③ [실사 적기] → 센 값 넣으면 차이 표시 → [실사 저장] → 서버에 count · 동 · 계산 값 · 린넨실 수(기존 기록)도 같은 값 · 한 줄 결과
//   ④ [입고 적기] · [기타 품목 더하기] · 신관 · 월간 전환 → 서버 다시 읽음 · CSV 내려받기 · 휴대폰 넘침 0 · 화면 오류 0
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
// 가짜 서버: 바스 1200(본관, 어제 실사) · 생수 360(본관) + 그 뒤 입고 240. 불출 완료(본관 생수 2병)를 한 건 넣어 둔다
const FAKE = () => {
  const items = [['large', 'linen', '바스 타월', '장', 10], ['small', 'linen', '페이스 타월', '장', 20], ['pc', 'linen', '베개 커버', '장', 70],
    ['water', 'supply', '생수', '병', 110], ['roll', 'supply', '롤휴지', '롤', 120], ['xshampoo1', 'etc', '샴푸 리필', '통', 900]].map(([id, cat, name, unit, sort]) => ({ id, cat, name, unit, sort, on: true }));
  const y = new Date(Date.now() - 864e5).toISOString();
  window.__stk = { calls: [] };
  OPS.SB = { rpc: async (fn, args) => {
    window.__stk.calls.push([fn, JSON.parse(JSON.stringify(args || {}))]);
    if (fn === 'stock_moves_list') return { data: { items, moves: [{ id: 1, b: 'main', item: 'large', kind: 'count', qty: 1200, src: 'hand', by: '시험부서장', at: y }],
      base: [{ b: 'main', item: 'large', qty: 1200, at: y, in_after: 0 }, { b: 'main', item: 'water', qty: 360, at: y, in_after: 240 }] }, error: null };
    if (fn === 'stock_put') return { data: { n: args.p_lines.length, ids: [9] }, error: null };
    if (fn === 'stock_item_put') return { data: { id: 'xabc12345' }, error: null };
    return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
  } };
  OPS.Stock.canMgr = () => true; OPS.Stock.S.on = null; OPS.Stock.S.at = 0;
};
const V = page => page.evaluate(() => {
  const v = document.getElementById('view'), c = document.getElementById('stkCard'), side = document.querySelector('[data-tab="desk"]');
  const row = n => { const tr = [...(c ? c.querySelectorAll('.stktbl tr') : [])].find(r => r.cells[0] && r.cells[0].textContent.trim().startsWith(n)); return tr ? [...tr.cells].map(x => x.textContent.trim()) : null; };
  return { menu: side ? side.textContent.trim() : '', card: !!c, t: c ? c.innerText : '', grp: c ? [...c.querySelectorAll('tr.grp')].map(r => r.textContent.trim()) : [],
    large: row('바스 타월'), water: row('생수'), over: document.documentElement.scrollWidth - innerWidth, stockCard: !!v.querySelector('#stockCard'),
    stockForm: !!v.querySelector('form[data-stock]') };
});
(async () => {
  const b = await chromium.launch();
  const { page, log } = await open(b, { role: 'hk', mobile: true, time: '2026-12-21T10:00:00+09:00' });
  await closeDlg(page); await go(page, 'desk'); await page.waitForTimeout(900);
  let v = await V(page);
  rec('①-1 0092 없는 서버: 「재고」 카드 숨김 · 린넨실 수 칸 · 입력 그대로', !v.card && v.stockCard && v.stockForm, JSON.stringify({ card: v.card, sc: v.stockCard, f: v.stockForm }));
  rec('①-2 메뉴 이름 「재고」(397)', v.menu === '재고', v.menu);
  await page.evaluate(FAKE);
  await go(page, 'board'); await go(page, 'desk'); await page.waitForTimeout(1200);
  v = await V(page);
  rec('②-1 가짜 서버: 카드 보임 · 묶음 린넨 8 · 비품 · 기타', v.card && v.grp.join('|') === '린넨 8|비품|기타', v.grp.join('|'));
  rec('②-2 바스 타월 = 마지막 실사 1,200 · 지금 계산 1,200', v.large && v.large[1] === '1,200' && v.large[5] === '1,200', JSON.stringify(v.large));
  rec('②-3 생수 지금 계산 = 360 + 입고 240 − 그 뒤 불출(시험판 기록) — 600 이하', v.water && +v.water[5].replace(/,/g, '') <= 600 && +v.water[5].replace(/,/g, '') > 0, JSON.stringify(v.water));
  rec('②-4 아래 린넨실 수 칸은 보기만(입력은 [실사 적기] 한 곳)', v.stockCard && !v.stockForm && /실사 적기/.test(await page.evaluate(() => document.getElementById('stockCard').innerText)), String(v.stockForm));
  // ③ 실사
  await page.click('#stkCard [data-stk="form|count"]'); await page.waitForTimeout(400);
  await page.fill('#stkCard [data-stkq="large"]', '1180'); await page.fill('#stkCard [data-stkq="small"]', '700'); await page.waitForTimeout(200);
  const diff = await page.evaluate(() => { const d = document.querySelector('[data-stkd="large"]'); return d ? [d.textContent, d.className] : null; });
  rec('③-1 센 값 1180 → 차이 −20 빨강', diff && diff[0] === '-20' && diff[1] === 'bad', JSON.stringify(diff));
  await page.click('#stkCard [data-stk="save|count"]'); await page.waitForTimeout(1200);
  const call = await page.evaluate(() => window.__stk.calls.filter(c => c[0] === 'stock_put').pop());
  rec('③-2 서버: stock_put count · 본관 · 바스 1180(계산 값 1200) · 페이스 700(기준 없음 → 계산 값 없음)', call && call[1].p_kind === 'count' && call[1].p_b === 'main' && call[1].p_lines.length === 2 && call[1].p_lines[0].qty === 1180 && call[1].p_lines[0].calc === 1200 && call[1].p_lines[1].item === 'small' && !('calc' in call[1].p_lines[1]), JSON.stringify(call));
  const after = await page.evaluate(() => ({ msg: (document.querySelector('#stkCard .msg') || {}).textContent || '', sc: document.getElementById('stockCard').innerText }));
  rec('③-3 한 줄 결과 "✓ 실사 2품목 저장 · 린넨실 수도 맞춤" · 린넨실 수 칸 바스 1180 · 페이스 700(999 넘어도 그대로)', /✓ 실사 2품목 저장 · 린넨실 수도 맞춤/.test(after.msg) && /바스 타월\s*1180장 · 페이스 타월\s*700장/.test(after.sc), after.msg + ' / ' + after.sc.slice(80, 400));
  // ④ 입고 · 기타 · 전환
  await page.click('#stkCard [data-stk="form|in"]'); await page.waitForTimeout(300);
  await page.fill('#stkCard [data-stkq="water"]', '120'); await page.click('#stkCard [data-stk="save|in"]'); await page.waitForTimeout(900);
  const c2 = await page.evaluate(() => window.__stk.calls.filter(c => c[0] === 'stock_put').pop());
  rec('④-1 입고: stock_put in · 생수 120(계산 값 없음)', c2 && c2[1].p_kind === 'in' && c2[1].p_lines[0].item === 'water' && c2[1].p_lines[0].qty === 120 && !('calc' in c2[1].p_lines[0]), JSON.stringify(c2));
  await page.click('#stkCard [data-stk="form|item"]'); await page.waitForTimeout(300);
  await page.fill('#stkName', '린스 리필'); await page.selectOption('#stkUnit', '통'); await page.click('#stkCard [data-stk="save|item"]'); await page.waitForTimeout(900);
  const c3 = await page.evaluate(() => [window.__stk.calls.filter(c => c[0] === 'stock_item_put').pop(), (document.querySelector('#stkCard .msg') || {}).textContent]);
  rec('④-2 기타 품목: stock_item_put 린스 리필 · 통 · 한 줄 결과', c3[0] && c3[0][1].p_name === '린스 리필' && c3[0][1].p_unit === '통' && /✓ 「린스 리필」 품목을 더했습니다/.test(c3[1]), JSON.stringify(c3));
  const n0 = await page.evaluate(() => window.__stk.calls.filter(c => c[0] === 'stock_moves_list').length);
  await page.click('#stkCard [data-stk="b|annex"]'); await page.waitForTimeout(700); await page.click('#stkCard [data-stk="view|m"]'); await page.waitForTimeout(900);
  const sw = await page.evaluate(() => [window.__stk.calls.filter(c => c[0] === 'stock_moves_list').map(c => c[1].p_from + '~' + c[1].p_to).slice(-3), document.querySelector('#stkCard h2').textContent]);
  rec('④-3 신관 · 월간 → 다시 읽음(이번 달 1일~말일) · 제목 신관', sw[0].length && sw[0].some(x => x === '2026-12-01~2026-12-31') && /신관/.test(sw[1]) && (await page.evaluate(() => window.__stk.calls.filter(c => c[0] === 'stock_moves_list').length)) > n0, JSON.stringify(sw));
  const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await page.click('#stkCard [data-stk="csv|1"]'); const f = await dl;
  rec('④-4 CSV 내려받기(UHC_stock-ledger_…csv)', f && /UHC_stock-ledger_2026-12-01~2026-12-31_.*\.csv$/.test(f.suggestedFilename()), f ? f.suggestedFilename() : 'none');
  v = await V(page);
  rec('④-5 휴대폰 넘침 0(표는 안에서 옆으로)', v.over <= 2, v.over);
  // ⑤ 서버 오류(함수 있음 · 다른 오류) → 끝없이 다시 부르지 않음 · 단추가 그대로 남아 누를 수 있음(12/21 ui-homecc 중단 원인)
  const loop = await page.evaluate(async () => {
    const S = OPS.Stock.S; let n = 0;
    OPS.SB = { rpc: async () => { n++; return { data: null, error: { code: 'XX000', message: '시험 오류' } }; } };
    Object.assign(S, { on: null, at: 0, err: '', busy: false, from: '', to: '' });
    document.querySelector('[data-tab="desk"]').click();
    await new Promise(r => setTimeout(r, 1500));
    const el = document.getElementById('stkCard'); await new Promise(r => setTimeout(r, 1000));
    return { n, same: !!el && el.isConnected, t: (document.getElementById('stkCard') || {}).innerText || '' };
  });
  rec('⑤ 서버 오류 때 2.5초 동안 다시 부름 ≤ 2번 · 화면 다시 그리기 멈춤 · "불러오지 못했습니다" 안내', loop.n <= 2 && loop.same && /불러오지 못했습니다/.test(loop.t), JSON.stringify(loop));
  rec('④-6 화면 오류 없음', !errs(log).length, errs(log).slice(0, 2).join(' | ') || '0');
  await b.close();
  const ok = R.every(Boolean); console.log(`결과: ${ok ? '통과' : '실패'} (${R.filter(Boolean).length}/${R.length})`); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
