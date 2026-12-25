// 2026-12-21 「재고」 카드(web/stock.js, 결정 389 넓힌 범위 · 390~397 = 가) — 가짜 서버(stock_moves_list · stock_put · stock_item_put)로 시험
//   ① 서버에 0092가 없으면(지금 시험판 = OPS.SB 없음) 카드가 숨고 아래 「린넨 · 세탁」 칸은 그대로
//   ② 가짜 서버: 메뉴 「재고」 · 카드 · 표(린넨 · 기타 묶음, 비품은 뺌 — 2026-12-25 대표 지시)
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
  const row = n => { const tr = [...(c ? c.querySelectorAll('.stktbl tr') : [])].find(r => r.dataset.stkrow && r.cells[0] && r.cells[0].textContent.trim().startsWith(n)); return tr ? [...tr.cells].map(x => x.textContent.trim()) : null; };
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
  rec('②-1 가짜 서버: 카드 보임 · 묶음 린넨 · 기타(비품 묶음 없음)', v.card && v.grp.join('|') === '린넨|기타' && !(await page.locator('#stkCard [data-stk="cat|supply"]').count()), v.grp.join('|'));
  rec('②-2 바스 타월 = 총재고 1,200 · 마지막 실사 1,200(날짜)', v.large && /^1,200 /.test(v.large[2]) && v.large[1] === '1,200', JSON.stringify(v.large));
  rec('②-3 비품(생수)은 서버에 기록이 있어도 표에 없음(대표 지시 2026-12-25)', v.water === null, JSON.stringify(v.water));
  rec('②-4 「린넨실 수」 카드 없음(결정 507) · 청소 기록 합계만 남음 · [기타 품목 더하기] 없음 · 순서 칩 ① 실사 적기', !v.stockCard && !v.stockForm && await page.locator('#lnAutoCard').count() === 1 && !/기타 품목 더하기/.test(v.t) && /① 실사 적기/.test(await page.evaluate(() => (document.querySelector('.deskflow') || {}).innerText || '')), String(v.stockCard));
  // ③ 실사
  await page.click('#stkCard [data-stk="form|count"]'); await page.waitForTimeout(400);
  await page.fill('#stkCard [data-stkq="large"]', '1180'); await page.fill('#stkCard [data-stkq="small"]', '700'); await page.waitForTimeout(200);
  const diff = await page.evaluate(() => { const d = document.querySelector('[data-stkd="large"]'); return d ? [d.textContent, d.className] : null; });
  rec('③-1 센 값 1180 → 차이 −20 빨강', diff && diff[0] === '-20' && diff[1] === 'bad', JSON.stringify(diff));
  await page.click('#stkCard [data-stk="save|count"]'); await page.waitForTimeout(1200);
  const call = await page.evaluate(() => window.__stk.calls.filter(c => c[0] === 'stock_put').pop());
  rec('③-2 서버: stock_put count · 본관 · 바스 1180(계산 값 1200) · 페이스 700(기준 없음 → 계산 값 없음)', call && call[1].p_kind === 'count' && call[1].p_b === 'main' && call[1].p_lines.length === 2 && call[1].p_lines[0].qty === 1180 && call[1].p_lines[0].calc === 1200 && call[1].p_lines[1].item === 'small' && !('calc' in call[1].p_lines[1]), JSON.stringify(call));
  const after = await page.evaluate(() => ({ msg: (document.querySelector('#stkCard .msg') || {}).textContent || '', st: localStorage.getItem('opsFrame:v1:stock') || '' }));
  rec('③-3 한 줄 결과 "✓ 본관 실사 2품목 저장" · 합계를 린넨실 선반 수로 복사하지 않음(결정 507)', /✓ 본관 실사 2품목 저장 →/.test(after.msg) && !/린넨실/.test(after.msg) && !/1180/.test(after.st), after.msg + ' / ' + after.st.slice(0, 200));
  // ③-4 시트 표 붙여 넣기(505 · 507): 이름으로 맞춤, 하나라도 이상하면 채우지도 저장하지도 않음
  const HD = '품목\t구매\t"현재\n장부재고"\t비고\n', row = (n, v) => `${n}\t5\t${v}\t\n`;
  await page.click('#stkCard [data-stk="form|count"]'); await page.waitForTimeout(300);
  const paste = async txt => { await page.evaluate(txt => { const dt = new DataTransfer(); dt.setData('text/plain', txt); document.getElementById('stkPasteIn').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, txt); await page.waitForTimeout(400);
    return page.evaluate(() => ({ v: ['large', 'small', 'pc'].map(k => document.querySelector(`#stkCard [data-stkq="${k}"]`).value).join(), d: (document.querySelector('[data-stkd="large"]') || {}).textContent, m: (document.querySelector('#stkCard .stkpst') || {}).textContent || '', over: document.documentElement.scrollWidth - innerWidth })); };
  const puts = () => page.evaluate(() => window.__stk.calls.filter(c => c[0] === 'stock_put').length), n1 = await puts();
  const bad = await paste(HD + row('바스 타올', 7) + row('바스 타올', 8) + row('가운', 3)); await page.click('#stkCard [data-stk="save|count"]'); await page.waitForTimeout(400);
  const er = await page.evaluate(() => (document.querySelector('#stkCard .msg.err') || {}).textContent || '');
  rec('③-4 두 번 나온 품목 · 못 읽은 줄 · 빠진 품목을 모두 보이고 채우지 않음 · 저장도 막음', bad.v === ',,' && /두 번 나온 품목: 바스 타월/.test(bad.m) && /못 읽은 줄: "가운"/.test(bad.m) && /빠진 품목: 페이스 타월 · 베개 커버/.test(bad.m) && (await puts()) === n1 && /저장하지 않았습니다/.test(er) && bad.over <= 2, JSON.stringify([bad, er]));
  const good = await paste(HD + row('베개피', 80) + row('페이스 타올', 640) + row('바스 타올', '1,200') + row('합계', 1920));
  rec('③-5 순서가 달라도 이름으로 맞춤(베개피 = 베개 커버 · 타올 = 타월) · 「현재 장부재고」 칸만 읽음 · 동 이름을 보임', good.v === '1200,640,80' && good.d === '0' && /3품목을 이름으로 맞췄습니다/.test(good.m) && /현재 장부재고/.test(good.m) && /본관에 넣습니다/.test(good.m), JSON.stringify(good));
  await page.click('#stkCard [data-stk="pclear|1"]'); await page.waitForTimeout(300); const clr = await page.evaluate(() => document.querySelector('#stkCard [data-stkq="large"]').value + '|' + document.querySelectorAll('#stkCard .stkpst').length);
  rec('③-5b [붙여 넣은 것 지우기] → 칸 비움', clr === '|0', clr); await paste(HD + row('베개피', 80) + row('페이스 타올', 640) + row('바스 타올', '1,200'));
  await page.click('#stkCard [data-stk="save|count"]'); await page.waitForTimeout(900);
  const cp = await page.evaluate(() => [window.__stk.calls.filter(c => c[0] === 'stock_put').pop()[1].p_lines.map(l => l.item + l.qty).sort().join(), (document.querySelector('#stkCard .msg') || {}).textContent]);
  rec('③-6 붙여 넣은 수 그대로 저장 · 저장 뒤 화면 숫자와 비교(가짜 서버는 바스만 돌려줌 → 다른 2품목을 밝힘)', cp[0] === 'large1200,pc80,small640' && /⚠ 확인/.test(cp[1]) && /페이스 타월\(시트 640 \/ 화면 —\)/.test(cp[1]) && /베개 커버\(시트 80 \/ 화면 —\)/.test(cp[1]) && !/바스 타월\(시트/.test(cp[1]), JSON.stringify(cp));
  const rs = await page.evaluate(() => { const I = [['a', '이불 커버 S'], ['b', '이불 커버 Q'], ['c', '이불솜 S']].map(([id, name]) => ({ id, name })), f = t => { const r = OPS.Stock.readSheet(t, I); return r.ok ? Object.keys(r.vals).sort().map(k => k + r.vals[k]).join() : 'X ' + r.errs[0]; };
    return [f('\t이불 커버 S\t이불 커버 Q\t이불솜 S\n현재 장부재고\t1\t2\t3'), f('이불커버(퀸)\t2\n이불 솜 싱글\t3\n이불 커버 S\t1'), f('1\n2\n3'), f('이불 커버 S\t1\t9\n이불 커버 Q\t2\t9\n이불솜 S\t3\t9'), f('품목\t현재 장부재고\t현재 장부재고\n이불 커버 S\t1\t9'), f('이불 커버 S\t1.5\n이불 커버 Q\t2\n이불솜 S\t3')]; });
  rec('③-7 가로 표 · 표기 차이는 읽고, 이름 없음 · 제목 없는 여러 칸 · 두 동 · 소수는 거절', rs[0] === 'a1,b2,c3' && rs[1] === 'a1,b2,c3' && /이름을 찾지 못/.test(rs[2]) && /어느 칸이 재고인지/.test(rs[3]) && /둘 이상/.test(rs[4]) && /읽을 수 없는 수/.test(rs[5]), JSON.stringify(rs));
  // ④ 입고 · 기타 · 전환
  await page.click('#stkCard [data-stk="form|in"]'); await page.waitForTimeout(300);
  await page.fill('#stkCard [data-stkq="xshampoo1"]', '120'); await page.click('#stkCard [data-stk="save|in"]'); await page.waitForTimeout(900);
  const c2 = await page.evaluate(() => window.__stk.calls.filter(c => c[0] === 'stock_put').pop());
  rec('④-1 입고: stock_put in · 샴푸 리필 120(계산 값 없음)', c2 && c2[1].p_kind === 'in' && c2[1].p_lines[0].item === 'xshampoo1' && c2[1].p_lines[0].qty === 120 && !('calc' in c2[1].p_lines[0]), JSON.stringify(c2));
  const n0 = await page.evaluate(() => window.__stk.calls.filter(c => c[0] === 'stock_moves_list').length);
  await page.click('#stkCard [data-stk="b|annex"]'); await page.waitForTimeout(700); await page.click('#stkCard [data-stk="view|m"]'); await page.waitForTimeout(900);
  const sw = await page.evaluate(() => [window.__stk.calls.filter(c => c[0] === 'stock_moves_list').map(c => c[1].p_from + '~' + c[1].p_to).slice(-3), document.querySelector('#stkCard h2').textContent]);
  rec('④-3 신관 · 월간 → 다시 읽음(이번 달 1일~말일) · 제목 신관', sw[0].length && sw[0].some(x => x === '2026-12-01~2026-12-31') && /신관/.test(sw[1]) && (await page.evaluate(() => window.__stk.calls.filter(c => c[0] === 'stock_moves_list').length)) > n0, JSON.stringify(sw));
  const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await page.click('#stkCard [data-stk="csv|1"]'); const f = await dl;
  rec('④-4 CSV 내려받기(UHC_stock-ledger_…csv)', f && /UHC_stock-ledger_2026-12-01~2026-12-31_.*\.csv$/.test(f.suggestedFilename()), f ? f.suggestedFilename() : 'none');
  v = await V(page);
  rec('④-5 휴대폰 넘침 0(표는 안에서 옆으로)', v.over <= 2, v.over);
  rec('④-5b 휴대폰: 옆으로 밀면 나머지 칸이 나온다는 한 줄이 보임', await page.locator('#stkCard .stkslide').isVisible(), '');
  // ⑥ (2026-12-22) 품목 한 줄: 총 투입 · 회수 · 차이 · 폐기 · 폐기율 · 실사 차이 · 기본대로 비율 · 자료 없는 날 · 오래된 실사 — 지어낸 수로 손 계산과 맞춤
  const K = await page.evaluate(() => {
    const T = OPS.Stock, S = T.S, d = n => { const t = new Date(Date.now() + n * 864e5); return OPS.ymd(t.getTime()); }, iso = n => new Date(Date.now() + n * 864e5).toISOString(), keep = Object.assign({}, S);
    const it = (id, name) => ({ id, name, cat: 'linen', unit: '장', on: true });
    Object.assign(S, { on: true, busy: true, at: Date.now(), b: 'main', view: 'd', off: 0, cat: 'all', from: d(-3), to: d(0), form: null, msg: '', err: '', items: [it('large', '바스 타월'), it('mq', '매트리스 커버 퀸(침대)'), it('dc', '이불 커버')],
      base: [{ b: 'main', item: 'large', qty: 480, at: iso(-20), in_after: 50 }, { b: 'main', item: 'dc', qty: 100, at: iso(-2), in_after: 0 }], moves: [], recent: [{ id: 5, b: 'main', item: 'large', kind: 'count', qty: 480, calc: 500, at: iso(-20), by: '가부장', src: 'hand' }] });
    const day = (n, ln, rc, dl, dr) => ({ kind: 'auto', date: d(n), hk: { bb: { main: Object.assign({ ln: { large: ln, dc: 10, bed: 0 }, rc: { large: rc, dc: 10, bed: 0 } }, dl == null ? {} : { dl: { large: dl, dc: 0 }, dr: { large: dr, dc: 0 }, n: { all: 9, std: 7, none: 2 } }) } } });
    const lg = (item, qty, n, why) => ({ st: 'ok', row: { b: 'main', item, qty, at: iso(n), why } });
    const ctx = { snaps: [day(-3, 100, 90), day(-1, 100, 95, 80, 65)], deliv: [], lgOk: [lg('large', 4, -1, 'dirty'), lg('large', 6, -10, 'torn'), lg('cover_d', 2, -1, 'torn'), lg('cover_m', 3, -1, 'torn')], lgFull: true, live: { date: d(0), bb: {} } };
    const c = T.calc(ctx), html = T.card(Object.assign({ render() {} }, ctx)), box = document.createElement('div'); box.innerHTML = html;
    const no = T.calc(Object.assign({}, ctx, { snaps: [], live: null })), part = T.calc(Object.assign({}, ctx, { lgFull: false }));
    const o = { L: c.rows[0], M: c.rows[1], D: c.rows[2], sum: c.sum, auto: c.auto, days: c.days, bb: c.bbDays, none: c.none, t: box.textContent.replace(/\s+/g, ' '), noLn: no.rows[0].ln, noPct: no.sum.disPct, partDis: part.rows[0].disP, partSum: part.sum.dis, stale: T.stale().map(T.staleTxt), need: T.needDays() };
    Object.assign(S, keep); return o; });
  rec('⑥-1 총재고 = 실사 480 + 입고 50 − 그 뒤 폐기 10 = 520 · 투입 200 · 회수 185 · 차이 15 · 기간 폐기 4 · 폐기율 4÷200 = 2%', K.L.now === 520 && K.L.ln === 200 && K.L.rc === 185 && K.L.gap === 15 && K.L.disP === 4 && K.L.disPct === 0.02, JSON.stringify(K.L));
  rec('⑥-2 실사 차이 = 480 − 그때 장부 500 = −20(4%)', K.L.diff === -20 && K.L.diffPct === -0.04 && /−20 \(4%\)/.test(K.t), String(K.L.diffPct));
  rec('⑥-3 이불 커버 폐기 2 → 총재고 98 · 매트리스 커버 폐기 3은 "구분 안 됨"으로 품목에서 안 빼고 합계(4 + 2 + 3 = 9)에만 · 밝힘', K.D.now === 98 && K.M.disP === null && K.sum.dis === 9 && K.sum.matt === 3 && /매트리스 커버 폐기 3장은/.test(K.t) && /구분 안 됨/.test(K.t), JSON.stringify(K.sum));
  rec('⑥-4 린넨 합계: 투입 바스 200 + 이불 20 = 220 · 회수 205 · 총재고는 안 센 품목이 있어 비움 · 오염 사유 4장', K.sum.ln === 220 && K.sum.rc === 205 && K.sum.now === null && K.sum.dirty === 4, JSON.stringify(K.sum));
  rec('⑥-5 기본대로 비율 = 표시 있는 1일만: (80 + 65) ÷ (110 + 105) = 67.4% · "실제로 센 수가 아님"', K.auto.days === 1 && Math.abs(K.auto.pct - 145 / 215) < 1e-9 && /67\.4%/.test(K.t) && /실제로 센 수가 아님/.test(K.t), JSON.stringify(K.auto));
  rec('⑥-6 4일 중 마감 기록 없는 날 1일(오늘은 지금까지로 셈) = "자료 없는 날 1일 … 0이 아님" · 린넨 안 적은 방 2실', K.days === 4 && K.bb === 3 && K.none === 2 && /자료 없는 날 1일\(4일 중\)/.test(K.t) && /안 적고 끝낸 방 2실/.test(K.t), `${K.bb}/${K.days}`);
  rec('⑥-7 기록이 하나도 없으면 0이 아니라 빈 값 · 폐기를 다 못 보는 계정은 폐기 칸 비움', K.noLn === null && K.noPct === null && K.partDis === null && K.partSum === null, JSON.stringify([K.noLn, K.noPct, K.partDis]));
  rec('⑥-8 실사 알림: 본관 20일 지남 · 안 센 품목 1개 · 신관 아직 없음(7일 기준) · 폐기 장부는 20일 전까지 필요하면 45일 그대로', /본관 린넨 실사 안 센 품목 1개 · 20일 지남/.test(K.stale[0]) && /신관 린넨 실사 아직 없음/.test(K.stale[1]) && K.need === 45 && /7일마다/.test(K.t), K.stale.join(' / '));
  rec('⑥-9 비율의 분모를 글로 밝힘', /폐기율 = 이 기간 폐기 ÷ 이 기간 투입/.test(K.t) && /괄호 = 차이 ÷ 그때 장부/.test(K.t), '');

  // ⑧ (0104 · 결정 505) 시트 11품목: 이름 · 순서 · 청소 기록 8품목을 묶은 투입 · 회수(이불 커버 = S+Q 합 한 번, 패드 · 이불솜 = —, 0으로 안 보임) · 시트 붙여 넣기 · 저장 뒤 확인
  const N11 = [['dcs', '이불 커버 S', 10], ['dcq', '이불 커버 Q', 20], ['mcs', '매트 커버 S', 30], ['mcq', '매트 커버 Q', 40], ['pds', '패드 S', 50], ['pdq', '패드 Q', 60], ['pc', '베개피', 70], ['large', '바스 타올', 80], ['small', '페이스 타올', 90], ['dfs', '이불솜 S', 100], ['dfq', '이불솜 Q', 105]];
  const E = await page.evaluate(N11 => {
    const T = OPS.Stock, S = T.S, d = n => OPS.ymd(Date.now() + n * 864e5), keep = Object.assign({}, S);
    const items = N11.map(([id, name, sort]) => ({ id, name, cat: 'linen', unit: '장', sort, on: true })).concat([['mq', '매트리스 커버 퀸(침대)'], ['dc', '이불 커버']].map(([id, name]) => ({ id, name, cat: 'linen', unit: '장', on: false })), [{ id: 'water', name: '생수', cat: 'supply', unit: '병', on: true }]);
    Object.assign(S, { on: true, busy: true, at: Date.now(), b: 'annex', view: 'd', off: 0, cat: 'all', from: d(-1), to: d(0), form: null, msg: '', err: '', items, base: [], moves: [{ id: 1, b: 'annex', item: 'dc', kind: 'in', qty: 3, at: new Date().toISOString(), by: '가부장', src: 'hand' }], recent: [],
      loss: { days: [{ d: d(-1), b: 'annex', item: 'pdq', flow: 'discard', qty: 2 }, { d: d(-1), b: 'annex', item: 'dc', flow: 'discard', qty: 1 }], start: [{ b: 'annex', item: 'pdq', qty: 100 }], now: N11.map(([id], i) => ({ b: 'annex', item: id, qty: 100 + i })) } });
    const ctx = { snaps: [{ kind: 'auto', date: d(-1), hk: { bb: { annex: { ln: { large: 50, small: 40, mq: 7, tq: 3, ms: 4, ts: 2, pc: 20, dc: 9 }, rc: { large: 48, small: 40, mq: 6, tq: 3, ms: 4, ts: 2, pc: 20, dc: 8 } } } } }], deliv: [], lgOk: [], lgFull: false, live: null };
    const c = T.calc(ctx), R = Object.fromEntries(c.rows.map(r => [r.id, r])), box = document.createElement('div'); box.innerHTML = T.card(Object.assign({ render() {} }, ctx));
    const tr = id => { const r = box.querySelector(`[data-stkrow="${id}"]`); return [...r.cells].map(x => x.textContent.replace(/\s+/g, ' ').trim()); };
    const o = { names: [...box.querySelectorAll('[data-stkrow]')].map(r => r.cells[0].textContent.replace(/장/g, '').trim()), q: [R.mcq.ln, R.mcq.rc, R.mcs.ln], sum: [c.sum.ln, c.sum.rc, c.sum.dis, c.sum.matt], dcs: tr('dcs'), dcq: tr('dcq'), pds: tr('pds'), mcq: tr('mcq'), t: box.textContent.replace(/\s+/g, ' ') };
    const sheet = T.readSheet('품목\t구매\t현재 장부재고\n' + N11.map(([, n], i) => `${n}\t0\t${200 + i}`).join('\n'), items.filter(x => x.on && x.cat === 'linen')); o.sheet = [sheet.ok, Object.keys(sheet.vals).length, sheet.vals.dcs, sheet.vals.dfq];
    Object.keys(S).forEach(k => { if (!(k in keep)) delete S[k]; }); Object.assign(S, keep, { loss: keep.loss || null }); return o; }, N11);
  rec('⑧-1 시트와 같은 11품목 이름 · 순서', E.names.join('|') === N11.map(x => x[1]).join('|'), E.names.join('|'));
  rec('⑧-2 매트 커버 Q 투입 = 침대 7 + 토퍼 3 · 회수 9 · S 6 · 합계 = 품목 합 + 이불 커버 9(한 번만)', E.q.join() === '10,9,6' && E.sum[0] === 50 + 40 + 10 + 6 + 20 + 9 && E.sum[1] === 48 + 40 + 9 + 6 + 20 + 8, JSON.stringify([E.q, E.sum]));
  rec('⑧-3 이불 커버: S 줄에 "9 S+Q 합 · 8 S+Q 합 · +1"을 두 줄 묶어 한 번 · Q 줄은 그 칸 없음 · 패드는 "—"(0 아님)', /^9 S\+Q 합$/.test(E.dcs[5]) && /^8 S\+Q 합$/.test(E.dcs[6]) && /^\+1 S\+Q 합$/.test(E.dcs[7]) && E.dcq.length === E.dcs.length - 3 && E.pds.slice(5, 8).join() === '—,—,—' && E.mcq[5] === '10', JSON.stringify([E.dcs, E.dcq, E.pds]));
  rec('⑧-4 끈 옛 품목: 지난 줄 이름 그대로("이불 커버") · 옛 이름 폐기 1은 합계에만(2 + 1)', E.sum[2] === 3 && E.sum[3] === 1 && /입고 이불 커버 3/.test(E.t) && /옛 품목 이름으로 적힌 폐기 1장/.test(E.t), E.sum.join());
  rec('⑧-5 시트 11줄 붙여 넣기 = 11품목 모두 이름으로 맞춤', E.sheet.join() === 'true,11,200,210', E.sheet.join());

  // ⑦ (0096) 서버 합계가 있으면: 총재고 = 서버 값 · 로스율 = (폐기 + 분실) ÷ 기간 시작 재고 · 오염률 = 오염 ÷ 회수 — 폐기 장부를 못 보는 계정도 같음
  const W = await page.evaluate(() => {
    const T = OPS.Stock, S = T.S, d = n => OPS.ymd(Date.now() + n * 864e5), keep = Object.assign({}, S), it = (id, name) => ({ id, name, cat: 'linen', unit: '장', on: true });
    const L = (item, flow, qty, n, b) => ({ d: d(n), b: b || 'main', item, flow, qty });
    Object.assign(S, { on: true, busy: true, at: Date.now(), b: 'main', view: 'd', off: 0, cat: 'all', from: d(-3), to: d(0), form: null, msg: '', err: '', items: [it('large', '바스 타월'), it('mq', '매트리스 커버 퀸(침대)'), { id: 'water', name: '생수', cat: 'supply', unit: '병', on: true }], base: [], moves: [], recent: [],
      loss: { days: [L('large', 'discard', 4, -1), L('large', 'lost', 6, -1), L('large', 'out', 30, -2), L('large', 'soil', 9, -1), L('large', 'lost', 50, -1, 'annex'), L('mq', 'discard', 1, -1), L('cover_m', 'discard', 2, -1)], start: [{ b: 'main', item: 'large', qty: 500 }, { b: 'main', item: 'mq', qty: 100 }], now: [{ b: 'main', item: 'large', qty: 460 }, { b: 'main', item: 'mq', qty: 99 }] } });
    const ctx = { snaps: [{ kind: 'auto', date: d(-1), hk: { bb: { main: { ln: { large: 200, mq: 20 }, rc: { large: 180, mq: 20 } } } } }], deliv: [], lgOk: [], lgFull: false, live: null };
    const c = T.calc(ctx), box = document.createElement('div'); box.innerHTML = T.card(Object.assign({ render() {} }, ctx)); const tr = [...box.querySelectorAll('.stktbl tr')];
    const o = { L: c.rows[0], M: c.rows[1], sum: c.sum, t: box.textContent.replace(/\s+/g, ' '), cells: tr.filter(r => !r.classList.contains('gh') && !r.classList.contains('grp')).map(r => r.cells.length).join(), need: T.needDays() };
    S.loss.start = []; o.noStart = T.calc(ctx).rows[0].lossPct; Object.keys(S).forEach(k => { if (!(k in keep)) delete S[k]; }); Object.assign(S, keep, { loss: keep.loss || null }); return o; });
  rec('⑦-1 바스: 총재고 460(서버) · 로스율 (4 + 6) ÷ 500 = 2% · 타지점 불출 30은 로스가 아님 · 오염률 9 ÷ 180 = 5% · 신관 분실 안 섞임', W.L.now === 460 && W.L.lossPct === 0.02 && W.L.outP === 30 && W.L.soilPct === 0.05 && W.L.lost === 6, JSON.stringify(W.L));
  rec('⑦-2 매트리스 커버도 품목별 폐기 1 · 옛 구분 없는 2장은 합계에만(로스율 (4 + 1 + 2 + 6) ÷ 600)', W.M.disP === 1 && W.sum.dis === 7 && W.sum.matt === 2 && Math.abs(W.sum.lossPct - 13 / 600) < 1e-9, JSON.stringify(W.sum));
  rec('⑦-3 기간 시작 재고가 없으면 로스율 빈 값 · 모든 줄 칸 수 같음(15) · 폐기 장부 못 본다는 안내 없음 · 분모 글', W.noStart === null && /^15(,15)+$/.test(W.cells) && !/모두 읽지 못했습니다/.test(W.t) && /로스율 = 이 기간 \(폐기 \+ 분실\) ÷ 기간 시작 장부재고/.test(W.t) && /오염률 = 이 기간 오염 ÷ 이 기간 회수/.test(W.t) && W.need === 45, `${W.cells} ${W.noStart}`);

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
  rec('⑤ 서버 오류 때 2.5초 동안 부름 ≤ 3번(한 번 불러오기 = 3개, 되풀이 없음) · 화면 다시 그리기 멈춤 · "불러오지 못했습니다" 안내', loop.n <= 3 && loop.same && /불러오지 못했습니다/.test(loop.t), JSON.stringify(loop));
  rec('④-6 화면 오류 없음', !errs(log).length, errs(log).slice(0, 2).join(' | ') || '0');
  await b.close();
  const ok = R.every(Boolean); console.log(`결과: ${ok ? '통과' : '실패'} (${R.filter(Boolean).length}/${R.length})`); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
