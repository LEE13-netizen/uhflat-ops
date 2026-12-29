// 결정 319(2026-12-18 대표, 가): 월 매출은 정산 「월 정산」 하나 — 보관함 「특이사항」 ①은 링크 · 정산 마감, 커맨드 센터 매출 칸도 「월 정산」으로(2026-12-24)
//   연동 자료가 있는 달: 그 값 + 「예약표 … 기준」 / 없는 달: 올린 파일 + 주황 / 못 읽으면 옛 숫자로 마감하지 않음 · 커맨드 센터 매출 칸도 같은 값. 가짜 자료만
const { open, chromium, S } = require('./ui-common.js');
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note || ''}`); };
const ROOT = path.dirname(fs.realpathSync(path.join(S, 'site', 'js'))), X = require(path.join(S, 'node_modules', 'xlsx')), L = require(path.join(ROOT, 'tools/qa/settle-case-lib.js'))(ROOT, X);
const txt = (p, s) => p.evaluate(s => ((document.querySelector(s) || {}).innerText || '').replace(/\s+/g, ' ').trim(), s);
(async () => {
  const T = L.sync({ start: '2026-11-01', days: 70, main: [[501, '2026-12-03', 3, 100000, L.AG, L.memo('1800000001')], [502, '2026-11-05', 1, 70000, L.AG, L.memo('1800000002')]], annex: [[301, '2026-12-04', 1, 90000, '6D9EEB', L.memo('4123450001', '부킹닷컴')], [302, '2026-11-04', 1, 60000, '6D9EEB', L.memo('4123450002', '부킹닷컴')]], misc: { main: [['2026-12-05', 30000]], annex: [['2026-12-06', 5000]] } });
  const months = {}; T.parts.forEach(p => { const m = p.payload.book.months, sum = p.payload.cells.reduce((a, c) => a + c[2], 0) + Object.values(p.payload.book.days).reduce((a, d) => a + d.misc, 0);
    if (p.ym === '2027-01') return; p.payload.hid = { rooms: [], n: 0, skip: '' }; m[p.ym] = { rev: sum, avail: 120, sold: 100, target: null, col: 'A', range: 'A:B' };
    (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: '2026-12-23T23:18:00Z', fp: 'x' }); });
  const old = (a, b) => ({ main: { rooms: { '아고다': [a, 1, 1] }, misc: { total: 1000, n: 1, cats: { '카드키 분실': [1000, 1] } }, miscPlat: {}, flags: {}, file: '옛.xlsx', at: Date.parse('2026-12-04T17:00:00+09:00'), by: '시험' }, annex: { rooms: { '아고다': [b, 1, 1] }, misc: { total: 0, n: 0, cats: {} }, miscPlat: {}, flags: {}, file: '옛.xlsx', at: Date.parse('2026-12-04T17:00:00+09:00'), by: '시험' } });
  const b = await chromium.launch(), { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-24T09:00:00+09:00' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.evaluate(async ([m, o1, o2]) => { localStorage.setItem('opsSettleLocal:sheetSync', JSON.stringify({ salt: 'x', months: m })); await OPS.Store.set('salesMonth', '2026-12', Object.assign({ ym: '2026-12' }, o1)); await OPS.Store.set('salesMonth', '2026-10', Object.assign({ ym: '2026-10' }, o2)); }, [months, old(11111, 22222), old(33333, 44444)]);
  await page.reload(); await page.waitForTimeout(800);
  const go = () => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); document.querySelector('[data-tab="naudit"]').click(); }); await go(); await page.waitForTimeout(700);
  const now = b => txt(page, `.sl-cb[data-b="${b}"] .sl-now`), nums = async () => (await now('main')) + ' / ' + (await now('annex'));
  rec('12월: 보관함에는 월 매출 표가 없고 링크 하나 · 마감 칸에 동마다 지금 총 매출(연동 자료, 옛 파일 숫자 아님)', (await nums()) === '지금 총 매출 130,000원 / 지금 총 매출 95,000원' && await page.evaluate(() => !document.querySelector('.sl-hero,.sl-t,.sl-bldt') && document.querySelectorAll('.sl-go').length === 1 && document.querySelector('.sl-go').getAttribute('href') === 'settle/month.html?m=2026-12'), await nums());
  const same = await page.evaluate(m => SettleSheet.amounts(m['2026-12'].map(r => ({ ym: '2026-12', bld: r.bld, payload: r.payload })), '2026-12', 'all').total, months);
  rec('정산 「월 정산」 합계 함수와 같은 값', same === 225000, String(same));
  const asof = () => page.evaluate(() => { const e = document.querySelector('.sl-asof'); return e ? { t: e.textContent, old: e.classList.contains('old'), c: getComputedStyle(e).color, h: e.getBoundingClientRect().height } : {}; });
  let a = await asof(); rec('제목 옆 기준 시각 「예약표 12/24 08:18 기준」 · 주황 아님', a.t === '예약표 12/24 08:18 기준' && !a.old, JSON.stringify(a));
  rec('올린 파일에서만 나오는 것은 접어서 날짜와 함께 남김', /올린 파일에서 찾은 것 12\/4 17:00 파일 기준/.test(await txt(page, '.sl-old summary')), await txt(page, '.sl-old summary'));
  await page.click('[data-na="copy"]'); await page.waitForTimeout(300); const cl = await page.evaluate(() => navigator.clipboard.readText());
  rec('보고서 복사: 같은 숫자 + 숫자 기준 시각', /총 매출 225,000원/.test(cl) && /숫자 기준: 예약표 12\/24 08:18 기준/.test(cl), cl.slice(0, 110).replace(/\n/g, ' / '));
  if (process.env.SHOT) { await page.setViewportSize({ width: 1440, height: 900 }); await page.screenshot({ path: process.env.SHOT + '/after-12.png' }); }
  await page.click('[data-na="prevm"]'); await page.waitForTimeout(500);
  rec('11월도 연동 자료(본관 70,000 · 신관 60,000)', (await nums()) === '지금 총 매출 70,000원 / 지금 총 매출 60,000원', await nums());
  await page.click('[data-na="prevm"]'); await page.waitForTimeout(500); a = await asof();
  rec('10월(연동 없음): 올린 파일 숫자 + 주황 「12/4 17:00에 올린 파일 기준」', (await page.evaluate(() => { const d = document.getElementById('slFileD'); return !d.open && d.querySelector('.sl-hx').textContent; })) === '78,777원' && a.old && /^12\/4 17:00에 올린 파일 기준/.test(a.t) && !/월 집계표와 같은 값/.test(await txt(page, '#view')), JSON.stringify(a));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/after-10.png' });
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  rec('휴대폰 390: 가로 넘침 없음', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/after-10-m.png' });
  // 서버에서 읽는 길(가짜 서버): 칸 골라 받기 · 권한 없음 · 끊김
  //   결정 592 · 0114: 새 함수(settle_sheet_parts)로 금액 조각만, 가진 지문이 같으면 다시 받지 않음. old = 규칙 적용 전 서버(새 함수 없음 → 예전 읽기에서 금액 칸만)
  const srv = async (mode) => { await page.evaluate(([mode, m]) => { window.__q = []; const er = mode === 'deny' ? { code: '42501', message: 'x' } : mode === 'fail' ? { message: 'Failed to fetch' } : null;
      const base = r => { const p = Object.assign({}, r.payload); ['memo', 'tk', 'rmap', 'ledger', 'checks'].forEach(k => delete p[k]); return p; };
      OPS.SB = { rpc: (f, a) => {
        if (f === 'settle_sheet_parts') { const q = { f, ym: a.p_ym, want: a.p_want.join(), sent: 0 }; window.__q.push(q); if (mode === 'old') return Promise.resolve({ data: null, error: { code: 'PGRST202' } }); if (er) return Promise.resolve({ data: null, error: er });
          return Promise.resolve({ error: null, data: (m[a.p_ym] || []).map(r => { const b = base(r), fp = JSON.stringify(b), same = a.p_have[r.bld] === fp; if (!same) q.sent++; return { bld: r.bld, synced_at: r.synced_at, base_fp: fp, base: same ? null : b, memo: null }; }) }); }
        return { select: async s => { window.__q.push({ f, ym: a.p_ym, sel: s }); return { data: (m[a.p_ym] || []).map(r => ({ bld: r.bld, synced_at: r.synced_at, cells: r.payload.cells, nights: r.payload.nights, spans: r.payload.spans, hid: r.payload.hid, misc: r.payload.misc, book: r.payload.book })), error: null }; } }; } }; }, [mode, months]);
    await page.clock.fastForward(11 * 60e3); await page.click('[data-na="nextm"]'); await page.waitForTimeout(400); await page.click('[data-na="prevm"]'); await page.waitForTimeout(400); return page.evaluate(() => window.__q); };
  { const q = await srv('old'), o = q.filter(x => x.f === 'settle_sheet_read'); rec('규칙 적용 전 서버: 예전 읽기에서 금액 칸만 받음(메모 묶음 · 열쇠 없음)', o.length > 0 && o.length * 2 === q.length && o.every(x => !/memo|rmap|tk|payload(?!->)/.test(x.sel)), JSON.stringify(o[0])); }
  { const q = await srv('ok'); rec('서버: 금액 조각만 달라고 함(메모 없음)', q.length > 0 && q.every(x => x.f === 'settle_sheet_parts' && x.want === 'base') && q.some(x => x.sent > 0), JSON.stringify(q)); const n0 = await nums(), q2 = await srv('ok'), n1 = await nums(); rec('10분 뒤 다시 물을 때 바뀐 것이 없으면 금액을 다시 받지 않고 숫자는 그대로', q2.length > 0 && q2.every(x => x.sent === 0) && n0 === n1 && /원/.test(n1), JSON.stringify(q2) + ' ' + n1); }
  // 숨긴 줄(결정 497): 마감 숫자에서도 빠짐(501호 3박 100,000원)
  await page.click('[data-na="nextm"]'); await page.waitForTimeout(300); await page.click('[data-na="nextm"]'); await page.waitForTimeout(300);
  months['2026-12'].find(x => x.bld === 'main').payload.hid = { rooms: ['501'], n: 1, skip: '' }; await page.click('[data-na="prevm"]'); await page.waitForTimeout(300); await srv('ok'); await page.click('[data-na="nextm"]'); await page.waitForTimeout(500);
  rec('숨긴 줄은 마감 숫자에서도 빠짐', (await now('main')) === '지금 총 매출 30,000원', await nums()); for (let i = 0; i < 2; i++) { await page.click('[data-na="prevm"]'); await page.waitForTimeout(300); }
  await srv('deny'); a = await asof(); rec('권한이 없는 계정: 올린 파일 + 까닭', a.old && /볼 수 없습니다/.test(a.t), a.t);
  await srv('fail'); a = await asof(); rec('서버를 못 읽음: 주황 + 다시 열기 안내', a.old && /읽지 못했습니다/.test(a.t), a.t);
  await page.fill('#slMemo_main', '시험'); await page.click('[data-na="close"][data-b="main"]'); await page.waitForTimeout(300);
  rec('못 읽은 동안에는 옛 파일 숫자로 마감하지 않음', (await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:salesClose') || '{}')).length)) === 0);
  rec('화면 오류 없음', !log.some(l => /pageerror/.test(l)), log.filter(l => /pageerror/.test(l)).join(' / ').slice(0, 200));
  await b.close(); console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
