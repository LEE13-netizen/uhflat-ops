// 정산 엔진 분리(②) 월 매출 정산 · 일일 정산대조 같은 결과 확인 — docs/정산엔진-재설계.md 3-1
//   na/ 화면(관리자용)에 가짜 예약표(sales-fixture.py)와 가짜 아고다 정산 파일을 올리고 원본 mmRun(11월)을 돌린 결과와,
//   같은 화면의 입력(예약표 칸 · 플랫폼 파일)을 새 모듈 js/settle/recon.js(OPS.Settle.recon.runMonth)에 넣은 결과가 같은지 본다.
//   허용차 0원 · 1,000원 두 번. 결과 JSON 전체(예약 단위 상태 · 금액 · 차액 · 합계)를 비교한다. 가짜 자료만 쓴다.
const path = require('path'), fs = require('fs');
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const W = process.env.S || '.';
(async () => {
  const sheet = path.join(W, 'sales', '예약표_시험.xlsx');
  if (!fs.existsSync(sheet)) { console.log('[FAIL] 가짜 예약표 없음 — ' + sheet); process.exit(1); }
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'mg' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.evaluate(() => localStorage.setItem('opsNA:v1', JSON.stringify({ edition: 'full', name: '시험', exp: Date.now() + 6 * 3600e3 })));
  await page.goto(BASE + 'na/'); await page.waitForTimeout(2500);
  // 가짜 아고다 정산 파일(예약표 303호 11/5 1800000001 300,000 → 플랫폼 290,000: 차이 10,000)
  const agoda = await page.evaluate(() => {
    const aoa = [['BookingIDExternal_reference_ID', 'ReferenceSellInclusive', 'Customer_Name', 'Total_inclusive_rate', 'StayDateFrom', 'StayDateTo', 'Status'],
      ['1800000001', 290000, 'K*', 290000, '2026-11-05', '2026-11-06', '확정']];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1');
    return Array.from(new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })));
  });
  const agPath = path.join(W, 'sales', '아고다_시험.xlsx'); fs.writeFileSync(agPath, Buffer.from(agoda));
  // 파일 올리기 = 화면이 쓰는 함수(handleSheetFile · handlePlatformFiles)에 파일을 그대로 넘김(올리기 칸을 누르는 것과 같은 읽기 코드)
  const give = (fn, p) => page.evaluate(([fn, name, bytes]) => { const f = new File([new Uint8Array(bytes)], name); window[fn](fn === 'handlePlatformFiles' ? [f] : f); }, [fn, path.basename(p), Array.from(fs.readFileSync(p))]);
  await give('handleSheetFile', sheet);
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(300); if (await page.evaluate(() => Array.isArray(sheetCells) && sheetCells.length > 0)) break; }
  await give('handlePlatformFiles', agPath);
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(300); if (await page.evaluate(() => platformFilesData.length && Array.isArray(platformFilesData[0].rows))) break; }
  const ready = await page.evaluate(() => ({ cells: Array.isArray(sheetCells) ? sheetCells.length : -1, plat: platformFilesData.length, rows: (platformFilesData[0] || {}).rows ? platformFilesData[0].rows.length : 0 }));
  rec('na/ 화면: 가짜 예약표 · 아고다 파일을 읽음', ready.cells > 0 && ready.plat === 1 && ready.rows === 1, JSON.stringify(ready));
  // 새 모듈을 같은 화면에 붙이고 두 결과 비교
  await page.addScriptTag({ url: BASE + 'js/settle/recon.js' });
  for (const tol of [0, 1000]) {
    const r = await page.evaluate(t => {
      const M = '2026-11';
      mmRun(M, t); const a = JSON.stringify(mmResult);
      const S = window.OPS.Settle.recon;
      S.setPlatformColors(typeof sheetPlatformColors !== 'undefined' ? sheetPlatformColors : null);
      S.setInputs({ sheetCells, sheetDates, sheetSpans, sheetBook, platformFilesData, mmSettleFiles });
      const bRes = S.runMonth(M, t), bb = JSON.stringify(bRes);
      const o = JSON.parse(a);
      const units = (o.units || o.rows || []).length;
      return { same: a === bb, len: a.length, units, keys: Object.keys(o).slice(0, 12).join(','), diffAt: a === bb ? -1 : [...a].findIndex((ch, i) => ch !== bb[i]) };
    }, tol);
    rec(`월 매출(11월, 허용차 ${tol}원): 원본 mmRun과 새 모듈 결과가 글자까지 같음`, r.same && r.len > 200, `${r.len}자 · 항목 ${r.keys}${r.same ? '' : ' · 처음 다른 곳 ' + r.diffAt}`);
  }
  // 일일 정산대조: 원본 = na/ 화면의 "대조 실행" 단추(허용차 입력 칸), 새 모듈 = OPS.Settle.recon.runDay(같은 입력)
  for (const tol of [0, 1000]) {
    const r = await page.evaluate(t => {
      document.getElementById('tolerance').value = String(t);
      document.getElementById('runCompare').click();
      const a = JSON.stringify({ rec: reconciled, src: reconPlatformSource, range: reconAutoRange });
      const S = window.OPS.Settle.recon;
      S.setInputs({ sheetCells, sheetDates, sheetSpans, sheetBook, platformFilesData, mmSettleFiles });
      const o = S.runDay({ sheetRows, sheetCacheSchemaStale, tolerance: t });
      const bb = JSON.stringify({ rec: o.reconciled, src: o.reconPlatformSource, range: o.reconAutoRange });
      const st = {}; reconciled.forEach(x => { st[x.status] = (st[x.status] || 0) + 1; });
      return { same: a === bb, n: reconciled.length, st: JSON.stringify(st), len: a.length, diffAt: a === bb ? -1 : [...a].findIndex((ch, i) => ch !== bb[i]) };
    }, tol);
    rec(`일일 정산대조(허용차 ${tol}원): 원본 "대조 실행" 결과와 새 모듈 결과가 글자까지 같음`, r.same && r.n > 0, `${r.n}건 ${r.st} · ${r.len}자${r.same ? '' : ' · 처음 다른 곳 ' + r.diffAt}`);
  }
  const bad = log.filter(l => /pageerror/.test(l) && !/Chart|forge|JSZip|Failed to load|net::/.test(l));
  rec('화면 오류 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
