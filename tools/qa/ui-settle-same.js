// 재검수 ③ C8 · C12 · C13 — 화면에서 「예약표」 합계가 플랫폼 파일을 올리기 전 · 뒤 원 단위로 같음(일일 · 월 × 전체 · 본관 · 신관), 판정 옆 금액 차 = 표의 차이 합,
//   대조 못 한 예약표 예약 · 구분 없는 금액 · 나눠 적음이 보임. 지어낸 값만(tools/qa/settle-case-lib.js)
const path = require('path'), fs = require('fs'), cp = require('child_process'), { chromium } = require('playwright');
const R = [], rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), XM = path.resolve(W, 'node_modules', 'xlsx');
  if (!fs.existsSync(XM)) { try { cp.execSync('npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent', { cwd: W, stdio: 'ignore' }); } catch (e) {} }
  const L = require(path.join(ROOT, 'tools/qa/settle-case-lib.js'))(ROOT, require(XM)), { AG, COL, memo } = L, d = '2026-12-10';
  const book = { main: [[501, d, 1, 100000, AG, memo('1800000001')], [502, d, 1, 88000, COL['에어비앤비'], '에어비앤비 - 시험\n\nHMABCD1234'], [503, d, 1, 77000, null, '현장결제 - 시험'], [504, d, 1, 66000, null, null], [505, '2026-12-12', 1, 60000, AG, memo('1800000005')], [506, '2026-12-13', 1, 60000, AG, memo('1800000005')]],
    annex: [[301, d, 1, 99000, AG, null], [302, d, 1, 40000, AG, memo('1800000003')]], misc: { main: [[d, 30000]], annex: [[d, 12000]] } };
  const S = L.sync(book), f = L.file('아고다.xlsx', [['1800000001', 100000, d, '2026-12-11'], ['1800000003', 40000, d, '2026-12-11'], ['1800000005', 120000, '2026-12-12', '2026-12-14']]), months = {};
  S.parts.forEach(p => { (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(Date.now() - 6e5).toISOString(), fp: 'fp' + p.ym + p.bld }); });
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
  await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, JSON.stringify({ salt: S.salt, months }));
  await c.clock.setFixedTime(new Date('2026-12-18T03:00:00Z'));
  const log = [], pg = await c.newPage(); pg.on('pageerror', e => log.push(e.message.slice(0, 200)));
  const go = async u => { await pg.goto(BASE + 'settle/' + u); await pg.waitForTimeout(900); }, shot = n => pg.screenshot({ path: path.join(W, 'shots', n + '.png'), fullPage: true }).catch(() => {});
  const put = fn => pg.evaluate(async ([fn, n, a]) => { await window[fn]([new File([new Uint8Array(a)], n)]); }, [fn, f.name, Array.from(f.bytes)]).then(() => pg.waitForTimeout(500));
  const see = () => pg.evaluate(() => { const t = s => (document.querySelector(s) || {}).textContent || ''; return { sheet: t('#probs .pl-t .ps'), n: t('#probs .pl-t .pn'), diff: t('#probs .pl-t .pd').replace('−', '-').replace('+', ''), all: t('#probs'), card: (t('#verdict').match(/금액 차 합\(예약표 − 플랫폼\)([+-]?[\d,]+원)/) || ['', ''])[1].replace('+', ''), v: t('#verdict'), ok: !document.querySelector('#okline').hidden }; });
  const chips = async pick => { const o = {}; for (const k of ['main', 'annex', 'all']) { await pg.click(`#bldBar button[data-b="${k}"]`); await pg.waitForTimeout(150); if (pick) await pick(); o[k] = await see(); } return o; };
  const cmp = (id, x, y) => { const K = ['all', 'main', 'annex'];
    rec(id + ': 파일 전 · 뒤 「예약표」 합계 · 예약 수 같음(전체 · 본관 · 신관)', K.every(k => x[k].sheet && x[k].sheet === y[k].sheet && x[k].n === y[k].n), K.map(k => `${k} ${x[k].sheet} → ${y[k].sheet}`).join(' | '));
    rec(id + ': 판정 옆 금액 차 = 표의 차이 합', K.every(k => y[k].card === y[k].diff), K.map(k => `${y[k].card}/${y[k].diff}`).join(' | '));
    rec(id + ': 대조 못 한 예약 · 구분 없는 금액이 보이고 「틀린 줄이 없습니다」 없음, 설명 안 됨 0', /대조 못 함 1건 · 99,000원/.test(y.all.all) && /구분 없는 금액 1칸 · 66,000원/.test(y.all.all) && /구분 없는 금액/.test(x.all.all) && !y.all.ok && !K.some(k => /설명 안 됨/.test(y[k].all)) && !/✓ 맞음/.test(y.annex.all), y.all.v.slice(0, 160)); };
  await go('index.html?grade=detail&d=' + d); const day = async () => { await pg.fill('#dPick', d); await pg.dispatchEvent('#dPick', 'change'); await pg.waitForTimeout(120); };
  const d0 = await chips(day); await put('__settleTake'); const d1 = await chips(day); await shot('settle-same-day-1440'); cmp('일일', d0, d1);
  await pg.fill('#dPick', '2026-12-12'); await pg.dispatchEvent('#dPick', 'change'); await pg.waitForTimeout(150); const sp = await see();
  rec('일일 방 옮김: 차이 −60,000원이 「나눠 적음(합계는 맞음)」으로 풀림', /나눠 적음\(월 경계 · 방 옮김, 합계는 맞음\) 1건 −60,000원/.test(sp.all) && /맞음/.test(sp.all) && !/설명 안 됨/.test(sp.all), sp.v.slice(0, 120));
  await go('month.html?grade=detail'); await pg.selectOption('#amtMon', '2026-12'); const m0 = await chips(); await put('__settleMonthTake'); await pg.selectOption('#monSel', '2026-12').catch(() => {}); await pg.waitForTimeout(300); const m1 = await chips(); await shot('settle-same-month-1440'); cmp('월', m0, m1);
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(200); const w = () => pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), w1 = await w(); await shot('settle-same-month-390');
  await go('index.html?grade=detail&d=' + d); await put('__settleTake'); await day(); const w2 = await w(); await shot('settle-same-day-390');
  rec('휴대폰 폭(390) 가로 밀림 없음 · 화면 오류 없음', w1 && w2 && !log.length, `${w1} ${w2} ${log.slice(0, 2).join(' | ')}`);
  await b.close(); const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
