// 정산 4화면 "지금" 그림(시안 v7 비교용). 가짜 자료만(tools/qa/sales-fixture.py 예약표 + 화면 안에서 만든 가짜 아고다 · 윙스 파일).
// 쓰는 법: ROOT=<화면 파일 폴더(#722 · #730 합친 판)> FIX=<sales-fixture 출력 폴더> node tools/mock/settle-v7/capture-now.js
// 그림은 tools/mock/settle-v7/now-*.png. 운영 · 시험 DB에 붙지 않는다(supabase 스크립트 막음).
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'), http = require('http');
const ROOT = process.env.ROOT, FIX = process.env.FIX, OUT = __dirname, PORT = 8791;
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(b); }); });
const sheet = path.join(FIX, '예약표_시험.xlsx');
(async () => {
  await new Promise(r => srv.listen(PORT, r));
  const b = await chromium.launch(); const BASE = `http://127.0.0.1:${PORT}/settle/`;
  // 가짜 플랫폼 · 윙스 파일
  const mk = await b.newPage(); await mk.goto(BASE + 'month.html?grade=detail'); await mk.waitForTimeout(800);
  const made = await mk.evaluate(() => {
    const X = XLSX, arr = wb => Array.from(new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' })));
    const ag = X.utils.book_new(); X.utils.book_append_sheet(ag, X.utils.aoa_to_sheet([['BookingIDExternal_reference_ID', 'ReferenceSellInclusive', 'Customer_Name', 'Total_inclusive_rate', 'StayDateFrom', 'StayDateTo', 'Status'], ['1800000001', 290000, 'K*', 290000, '2026-11-05', '2026-11-06', '확정']]), 'Sheet1');
    const w = X.utils.book_new(); X.utils.book_append_sheet(w, X.utils.aoa_to_sheet([['전체 고객 목록'], ['UH FLAT 서초'], [], ['상태', '예약번호', '객실번호', '고객명', '입실일자', '퇴실일자', '박수', '객실타입', '총금액', '예약일자', '거래처', '국적'],
      ['IN', 'R12345678', '303', '가나다', '2026-11-05', '2026-11-06', 1, 'A', 290000, '2026-11-01', '아고다', 'KOR'], ['IN', 'R23456789', '1299', '라마바', '2026-11-05', '2026-11-07', 2, 'A', 180000, '2026-11-01', '네이버', 'KOR']]), 'Sheet1');
    return { ag: arr(ag), wings: arr(w) };
  });
  await mk.close();
  const files = { sheet: ['예약표_시험.xlsx', Array.from(fs.readFileSync(sheet))], ag: ['아고다_11월.xlsx', made.ag], wings: ['윙스_전체고객목록.xlsx', made.wings] };
  const SC = [['month', 'month.html', '__settleMonthTake', ['sheet', 'ag']], ['daily', 'index.html', '__settleTake', ['sheet', 'ag']], ['db', 'db.html', '__settleDbTake', ['wings', 'sheet']], ['clean', 'clean.html', null, []]];
  for (const [n, page, take, fl] of SC) for (const [dev, vw] of [['pc', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) for (const th of ['day', 'navy']) {
    const c = await b.newContext({ viewport: vw, deviceScaleFactor: 2, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await c.route(/supabase|fonts\.(googleapis|gstatic)/, r => r.abort());
    await c.addInitScript(t => { try { localStorage.setItem('opsFrameUi:theme', t); } catch (e) {} }, th === 'navy' ? 'night' : 'day');
    const p = await c.newPage(); await p.goto(BASE + page + '?grade=detail'); await p.waitForTimeout(900);
    if (take) { await p.evaluate(async ([fn, list]) => { await window[fn](list.map(([nm, by]) => new File([new Uint8Array(by)], nm))); }, [take, fl.map(k => files[k])]).catch(e => console.log(n, e.message)); await p.waitForTimeout(1500); }
    await p.screenshot({ path: path.join(OUT, `now-${n}-${dev}-${th}.png`), fullPage: true });
    console.log('now', n, dev, th); await c.close();
  }
  await b.close(); srv.close();
})();
