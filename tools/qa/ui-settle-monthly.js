// 정산 재설계 ⑦ 새 "월 정산" 화면(settle/month.html) — docs/정산엔진-재설계.md 4-9
//   ① na/ 원본 "월 매출 정산"(mmRun)과 같은 파일(가짜 예약표 + 가짜 아고다)로 큰 숫자 셋 · 판정 · 확인할 예약 수가 같은지
//   ② 개인정보: 플랫폼 파일에 가짜 손님 이름 · 전화 · 카드번호 칸을 넣고 이 기기 저장 · 서버 기록 · 화면 글자 · console 어디에도 없는지
//   ③ 저장 · 멱등, 등급(일반 직원 = 권한 없음, 책임자급만), 휴대폰 폭. 가짜 자료만 쓴다.
const path = require('path'), fs = require('fs');
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/';
const W = process.env.S || '.';
const libs = ctx => ctx.route(/cdn\.jsdelivr\.net\/npm\/xlsx@/, r => { const f = W + '/node_modules/xlsx/dist/xlsx.full.min.js'; return fs.existsSync(f) ? r.fulfill({ path: f, contentType: 'application/javascript' }) : r.continue(); });
const SECRET = ['HongSecretGuest', '010-2222-3333', '01022223333', '4111111111111111', '4111-1111-1111-1111'];
(async () => {
  const sheet = path.join(W, 'sales', '예약표_시험.xlsx');
  if (!fs.existsSync(sheet)) { console.log('[FAIL] 가짜 예약표 없음 — ' + sheet); process.exit(1); }
  const b = await chromium.launch();
  const { ctx, page } = await open(b, { role: 'mg' });
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.evaluate(() => localStorage.setItem('opsNA:v1', JSON.stringify({ edition: 'full', name: '시험', exp: Date.now() + 6 * 3600e3 })));
  await page.goto(BASE + 'na/'); await page.waitForTimeout(2500);
  // 가짜 아고다 예약 파일(예약표 303호 11/5 1800000001 300,000 → 290,000) + 가짜 개인정보 칸(이름 · 전화 · 카드번호)
  const agoda = await page.evaluate(S => {
    const aoa = [['BookingIDExternal_reference_ID', 'ReferenceSellInclusive', 'Customer_Name', 'Total_inclusive_rate', 'StayDateFrom', 'StayDateTo', 'Status', 'Phone', 'CardNumber'],
      ['1800000001', 290000, S[0], 290000, '2026-11-05', '2026-11-06', '확정', S[1], S[3]]];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1');
    return Array.from(new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })));
  }, SECRET);
  const agPath = path.join(W, 'sales', '아고다_월시험.xlsx'); fs.writeFileSync(agPath, Buffer.from(agoda));
  const give = (fn, p) => page.evaluate(([fn, name, bytes]) => { const f = new File([new Uint8Array(bytes)], name); window[fn](fn === 'handlePlatformFiles' ? [f] : f); }, [fn, path.basename(p), Array.from(fs.readFileSync(p))]);
  await give('handleSheetFile', sheet);
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(300); if (await page.evaluate(() => Array.isArray(sheetCells) && sheetCells.length > 0)) break; }
  await give('handlePlatformFiles', agPath);
  for (let i = 0; i < 30; i++) { await page.waitForTimeout(300); if (await page.evaluate(() => platformFilesData.length && Array.isArray(platformFilesData[0].rows))) break; }
  const want = await page.evaluate(() => { mmRun('2026-11', 0); const r = mmResult; return { s: r.T.sheetCmp, p: r.T.platC, d: r.T.diff, v: r.verdict, n: r.rows.filter(x => x.status !== 'OK' && x.status !== 'LACK').length, rows: r.rows.length }; });
  rec('원본(na/) 월 매출 정산(2026-11) 준비', want.rows > 0, JSON.stringify(want));
  await ctx.close();

  const mk = async (q, vw) => {
    const c = await b.newContext({ viewport: vw || { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await libs(c); await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net\/npm\/@supabase/, r => r.abort());
    const pg = await c.newPage(), log = [];
    pg.on('console', m => log.push(m.text())); pg.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200)));
    pg.on('dialog', d => { log.push('dialog: ' + d.message()); d.dismiss(); });
    await pg.goto(BASE + 'settle/month.html' + (q || '')); await pg.waitForTimeout(1000);
    return { c, pg, log };
  };
  const { pg, log } = await mk('?grade=detail');
  const files = [sheet, agPath].map(p => [path.basename(p), Array.from(fs.readFileSync(p))]);
  const put = () => pg.evaluate(async fs2 => { await window.__settleMonthTake(fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, files);
  await put(); await pg.waitForSelector('#resCard:not([hidden])', { timeout: 15000 }).catch(() => {});
  const got = await pg.evaluate(() => ({ s: document.getElementById('tSheet').textContent, p: document.getElementById('tPlat').textContent, d: document.getElementById('tDiff').textContent, v: document.getElementById('verdict').textContent.trim(), n: document.querySelectorAll('#probs > li:not(.av-grp):not(.pl-xp)').length, m: document.getElementById('monSel').value, save: document.getElementById('save').textContent.trim() }));
  const wn = n => Math.round(n).toLocaleString('ko-KR') + '원';
  { const s1 = await pg.evaluate(() => { const e = document.getElementById('steps'); return { t: e.textContent.replace(/\s+/g, ' ').trim(), now: (e.querySelector('.now') || {}).textContent || '' }; });
    const ok = /정상 완료/.test(got.v) ? /할 일 없음/.test(s1.t) : /확인할 예약 \d+건 보기|노란 줄/.test(s1.now) && /다시 올리기/.test(s1.t);
    rec('다음 할 일 줄(월): 결과 뒤 ② 확인할 예약 보기 → ③ 예약표 고친 뒤 파일 다시 올리기(마감 단추가 없어 "마감"이라 쓰지 않음)', ok && !/마감/.test(s1.t), `${s1.t.slice(0, 100)} | now: ${s1.now}`); }
  rec('새 화면: 월은 파일에서(2026-11)', got.m === '2026-11', got.m);
  rec('새 화면: 큰 숫자 셋(예약표 · 플랫폼 · 차액)이 원본 mmRun과 같음', got.s === wn(want.s) && got.p === wn(want.p) && got.d.replace('+', '') === wn(want.d), `${got.s} / ${got.p} / ${got.d} (원본 ${wn(want.s)} / ${wn(want.p)} / ${wn(want.d)})`);
  rec('새 화면: 판정 · 확인할 예약 수가 원본과 같음', (want.v === 'ok') === /정상 완료/.test(got.v) && got.n === want.n, `${got.v.slice(0, 30)} · ${got.n}건 (원본 ${want.v} · ${want.n}건)`);
  rec('저장: 파일 지문 · 채널별 합계', /결과 저장됨/.test(got.save), got.save);
  await put(); await pg.waitForTimeout(600);
  const again = await pg.evaluate(() => ({ save: document.getElementById('save').textContent, runs: (JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}').runs || []).filter(r => r.kind === 'month').length }));
  rec('같은 파일 다시 올리기: 새 실행을 만들지 않음(멱등)', /이미 저장된/.test(again.save) && again.runs === 1, JSON.stringify(again));
  // 개인정보
  const leak = await pg.evaluate(S => { document.querySelectorAll('details').forEach(x => { x.open = true; }); const all = Object.keys(localStorage).map(k => localStorage.getItem(k)).join('\n') + '\n' + document.body.innerText + document.body.innerHTML; return S.filter(x => all.includes(x)); }, SECRET);
  const conLeak = SECRET.filter(x => log.join('\n').includes(x));
  rec('개인정보: 플랫폼 파일의 손님 이름 · 전화 · 카드번호가 이 기기 저장 · 서버 기록 · 화면 글자에 없음', leak.length === 0, leak.join(',') || '없음');
  rec('개인정보: console에도 없음', conLeak.length === 0, conLeak.join(',') || '없음');
  // 휴대폰 폭
  await pg.setViewportSize({ width: 375, height: 800 }); await pg.waitForTimeout(300);
  const m = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, tap: Math.min(...[...document.querySelectorAll('.btn, select')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().height)) }));
  rec('휴대폰 폭(375): 가로로 밀리지 않음 · 누르는 곳 44 이상', m.sw <= m.cw && m.tap >= 44, JSON.stringify(m));
  await pg.screenshot({ path: path.join(W, 'shots', 'settle-month-375.png'), fullPage: true }).catch(() => {});
  // 등급: 프론트 일반(결과 등급) = 월 정산 권한 없음, 권한 없는 계정도
  const s1 = await mk('?grade=staff'); const blk1 = await s1.pg.evaluate(() => (document.getElementById('stBlock') || {}).textContent || '');
  rec('프론트 일반 직원: 월 정산은 권한 없음(OWNER · 책임 매니저 · 프론트 · 관리 부서장만)', /권한 없음/.test(blk1) && /책임 매니저/.test(blk1), blk1.slice(0, 50));
  const s2 = await mk('?grade=none'); const blk2 = await s2.pg.evaluate(() => (document.getElementById('stBlock') || {}).textContent || '');
  rec('권한 없는 계정: 막힘', /권한 없음/.test(blk2), blk2.slice(0, 40));
  const bad = log.filter(l => /pageerror|dialog/.test(l));
  rec('화면 오류 · 브라우저 확인창 없음', bad.length === 0, bad.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
