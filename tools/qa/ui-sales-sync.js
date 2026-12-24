// 보관함 「월정산·특이사항」 ① 월 매출 = 정산 「월 정산」과 같은 연동 자료(2026-12-24 대표 지적 "시트랑 너무달라")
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
  rec('12월: 총 매출 = 연동 자료 225,000원(옛 파일 숫자 아님)', (await txt(page, '.sl-hx')) === '225,000원', await txt(page, '.sl-hx'));
  const same = await page.evaluate(m => SettleSheet.amounts(m['2026-12'].map(r => ({ ym: '2026-12', bld: r.bld, payload: r.payload })), '2026-12', 'all').total, months);
  rec('정산 「월 정산」 합계 함수와 같은 값', same === 225000, String(same));
  const asof = () => page.evaluate(() => { const e = document.querySelector('.sl-asof'); return e ? { t: e.textContent, old: e.classList.contains('old'), c: getComputedStyle(e).color, h: e.getBoundingClientRect().height } : {}; });
  let a = await asof(); rec('제목 옆 기준 시각 「예약표 12/24 08:18 기준」 · 주황 아님', a.t === '예약표 12/24 08:18 기준' && !a.old, JSON.stringify(a));
  const bl = await page.evaluate(() => ({ h: [...document.querySelectorAll('.sl-card h2')].map(x => x.textContent).find(t => /^본관 · 신관/.test(t)), r: [...document.querySelectorAll('.sl-bldt tr')].map(tr => [...tr.cells].map(td => td.childNodes[0].textContent.trim()).join('|')) }));
  rec('동별 표: 시트와 차이 0원 · 판매가능 · 판매완료 · OCC · ADR · RevPAR', /✓ 시트 달성매출 칸과 같음\(차이 0원\)/.test(bl.h) && bl.r[1] === '달성매출|130,000|95,000|225,000' && bl.r[2] === '판매가능 객실|120|120|240' && bl.r[3] === '판매완료 객실|100|100|200' && bl.r[4] === 'OCC|83.3%|83.3%|83.3%' && bl.r[5] === 'ADR|1,300|950|1,125' && bl.r[6] === 'RevPAR|1,083|792|938', bl.h + ' ' + bl.r.join(' / '));
  rec('올린 파일에서만 나오는 것은 접어서 날짜와 함께 남김', /올린 파일에서 찾은 것 12\/4 17:00 파일 기준/.test(await txt(page, '.sl-old summary')), await txt(page, '.sl-old summary'));
  await page.click('[data-na="copy"]'); await page.waitForTimeout(300); const cl = await page.evaluate(() => navigator.clipboard.readText());
  rec('보고서 복사: 같은 숫자 + 숫자 기준 시각', /총 매출 225,000원/.test(cl) && /숫자 기준: 예약표 12\/24 08:18 기준/.test(cl), cl.slice(0, 110).replace(/\n/g, ' / '));
  if (process.env.SHOT) { await page.setViewportSize({ width: 1440, height: 900 }); await page.screenshot({ path: process.env.SHOT + '/after-12.png' }); }
  const hidL = () => txt(page, '.sl-hid');
  rec('숨긴 객실 줄 없음도 한 줄로 밝힘', /본관 숨긴 객실 줄에 금액 없음 신관 숨긴 객실 줄에 금액 없음/.test(await hidL()), await hidL());
  await page.click('[data-na="prevm"]'); await page.waitForTimeout(500);
  rec('11월도 연동 자료(130,000원)', (await txt(page, '.sl-hx')) === '130,000원', await txt(page, '.sl-hx'));
  await page.click('[data-na="prevm"]'); await page.waitForTimeout(500); a = await asof();
  rec('10월(연동 없음): 올린 파일 숫자 + 주황 「12/4 17:00에 올린 파일 기준」', (await txt(page, '.sl-hx')) === '78,777원' && a.old && /^12\/4 17:00에 올린 파일 기준/.test(a.t) && !/월 집계표와 같은 값/.test(await txt(page, '#view')), JSON.stringify(a));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/after-10.png' });
  await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
  rec('휴대폰 390: 가로 넘침 없음', (await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/after-10-m.png' });
  // 서버에서 읽는 길(가짜 서버): 칸 골라 받기 · 권한 없음 · 끊김
  const srv = async (mode) => { await page.evaluate(([mode, m]) => { window.__q = []; OPS.SB = { rpc: (f, a) => ({ select: async s => { window.__q.push([f, a.p_ym, s]); if (mode === 'deny') return { data: null, error: { code: '42501', message: 'x' } }; if (mode === 'fail') return { data: null, error: { message: 'Failed to fetch' } };
      return { data: (m[a.p_ym] || []).map(r => ({ bld: r.bld, synced_at: r.synced_at, cells: r.payload.cells, nights: r.payload.nights, spans: r.payload.spans, hid: r.payload.hid, misc: r.payload.misc, book: r.payload.book })), error: null }; } }) }; }, [mode, months]);
    await page.clock.fastForward(11 * 60e3); await page.click('[data-na="nextm"]'); await page.waitForTimeout(400); await page.click('[data-na="prevm"]'); await page.waitForTimeout(400); return page.evaluate(() => window.__q); };
  for (let i = 0; i < 1; i++) { const q = await srv('ok'); rec('서버: settle_sheet_read에서 금액 칸만 받음(메모 묶음 · 열쇠 없음)', q.length > 0 && q.every(x => x[0] === 'settle_sheet_read' && !/memo|rmap|tk|payload(?!->)/.test(x[2])), JSON.stringify(q[0])); }
  // 숨긴 줄(결정 497): 뺀 방 · 금액 · 「시트 − 숨긴 줄 = OPS」 / 자료가 아직 없으면 「확인 전」
  const setHid = async (h, shot) => { months['2026-12'].forEach(x => { if (x.bld === 'main') { if (h) x.payload.hid = h; else delete x.payload.hid; } }); months['2026-11'].forEach(x => { if (x.bld === 'main') { if (h) x.payload.hid = h; else delete x.payload.hid; } });
    await srv('ok'); for (let i = 0; i < 2; i++) { await page.click('[data-na="nextm"]'); await page.waitForTimeout(400); } const o = [await txt(page, '.sl-hx'), await hidL(), await txt(page, '.sl-notes')]; if (process.env.SHOT) { await page.evaluate(() => { document.querySelector('.sl-hero').scrollIntoView(); scrollBy(0, -160); }); await page.waitForTimeout(150); await page.screenshot({ path: process.env.SHOT + '/' + shot + '.png' }); } for (let i = 0; i < 2; i++) { await page.click('[data-na="prevm"]'); await page.waitForTimeout(300); } return o; };
  // 501호의 100,000원(3박)을 숨긴 줄로
  let hv = await setHid({ rooms: ['501'], n: 1, skip: '' }, 'hid'); rec('숨긴 줄: 매출에서 빼고 한 줄로 보임(나머지 0원)', hv[0] === '125,000원' && /본관 숨긴 객실 줄 제외 1실\(501호\) 100,000원 시트 130,000 − 숨긴 줄 100,000 = 30,000원 · OPS와 나머지 0원/.test(hv[1]) && !/다릅니다/.test(hv[2]), hv[1]);
  hv = await setHid(null, 'wait'); rec('숨긴 줄 자료가 없으면 빼지 않고 「확인 전」', hv[0] === '225,000원' && /본관 숨긴 객실 줄 확인 전/.test(hv[1]) && !/확인 전/.test(hv[2]), hv[1]);
  await srv('deny'); a = await asof(); rec('권한이 없는 계정: 올린 파일 + 까닭', a.old && /볼 수 없습니다/.test(a.t), a.t);
  await srv('fail'); a = await asof(); rec('서버를 못 읽음: 주황 + 다시 열기 안내', a.old && /읽지 못했습니다/.test(a.t), a.t);
  await page.fill('#slMemo_main', '시험'); await page.click('[data-na="close"][data-b="main"]'); await page.waitForTimeout(300);
  rec('못 읽은 동안에는 옛 파일 숫자로 마감하지 않음', (await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:salesClose') || '{}')).length)) === 0);
  rec('화면 오류 없음', !log.some(l => /pageerror/.test(l)), log.filter(l => /pageerror/.test(l)).join(' / ').slice(0, 200));
  await b.close(); console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
