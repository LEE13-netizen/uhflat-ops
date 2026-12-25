// 재검수 ③(2026-12-23, Ops 11기) — 대조하지 않은 것을 끝난 것으로 보이지 않는다: 칸 0 묶음(그 달만 비어 있음) · 일부 달만 · 파일 줄 일부만 대조
//   일일: 「정상 완료 · 0건 모두 일치 · 결과 저장됨」이 나오지 않음, 올린 줄 수 · 못 한 줄 수가 판정 줄에 보임 / 월: 「확인할 예약이 없습니다」 · 「통과」가 나오지 않음. 가짜 자료만
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), DIR = path.join(W, 'ssfx-zr'), OUT = path.join(W, 'ssfx-zr.json'), XM = path.join(W, 'node_modules', 'xlsx');
  if (!fs.existsSync(XM)) { try { cp.execSync('npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent', { cwd: W, stdio: 'ignore' }); } catch (e) {} }
  try {
    cp.execSync(`python3 "${ROOT}/tools/qa/settle-sync-fixture.py" "${DIR}"`, { stdio: 'ignore' });
    cp.execSync(`node "${ROOT}/tools/qa/settle-sync-test.js" "${ROOT}" "${XM}" "${DIR}"`, { stdio: 'ignore', env: Object.assign({}, process.env, { PARTS_OUT: OUT }) });
  } catch (e) { console.log('[FAIL] 가짜 자료를 만들지 못함 — ' + String(e.message).slice(0, 120)); process.exit(1); }
  const D = JSON.parse(fs.readFileSync(OUT, 'utf8')), months = {};
  D.parts.forEach(p => { (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(Date.now() - 12 * 60000).toISOString(), fp: 'fp-' + p.ym + p.bld }); });
  const FILES = D.plats.map(n => [n, Array.from(fs.readFileSync(path.join(DIR, n)))]);
  // 10 · 11월 묶음은 있는데 칸이 0(12월만 칸 있음) — 재검수 ③ 재현
  const empty = {}; Object.keys(months).forEach(ym => { empty[ym] = months[ym].map(p => (ym === '2026-12' ? p : Object.assign({}, p, { fp: p.fp + '-0', payload: Object.assign({}, p.payload, { cells: [], nights: [], spans: [], dates: [], misc: [], book: null }) }))); });
  const NOV = ['부킹닷컴.xlsx', 'FLAT.xlsx', '익스피디아.xlsx'];   // 11월 체크인뿐인 파일
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
  await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, JSON.stringify({ salt: D.salt, months: empty }));
  await c.clock.setFixedTime(new Date('2026-12-18T03:00:00Z'));
  const log = [], pg = await c.newPage(); pg.on('pageerror', e => log.push(e.message.slice(0, 200))); pg.on('dialog', d => { log.push('dialog ' + d.message()); d.dismiss(); });
  const go = async u => { await pg.goto(BASE + 'settle/' + u); await pg.waitForTimeout(1200); };
  const put = (fn, names) => pg.evaluate(async ([fn, fs2]) => { await window[fn](fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, [fn, FILES.filter(f => !names || names.includes(f[0]))]).then(() => pg.waitForTimeout(500));
  const big = () => pg.evaluate(() => (document.querySelector('#verdict .vb') || {}).textContent || '');
  const cells = () => pg.evaluate(() => { const o = {}; document.querySelectorAll('#amtD tbody tr[data-row]').forEach(tr => { o[tr.querySelector('td a').textContent.split(' ')[0]] = (tr.querySelector('.ds') || {}).textContent; }); return o; });
  const month = async () => { await go('month.html?grade=detail'); await pg.selectOption('#amtMon', '2026-11'); await pg.waitForTimeout(200); };
  const shot = async n => { await pg.screenshot({ path: path.join(W, 'shots', n + '.png'), fullPage: true }).catch(() => {}); };

  const txt = () => pg.evaluate(() => [...document.querySelectorAll('main, body')].slice(0, 1).map(e => e.innerText).join('')), vis = s => pg.evaluate(s => { const e = document.querySelector(s); return !!e && !e.hidden && e.getClientRects().length > 0; }, s);
  const vs = () => pg.evaluate(() => (document.querySelector('#verdict') || {}).textContent || ''), runs = () => pg.evaluate(() => (JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}').runs || []).map(r => r.kind + ':' + r.status));
  const wide = () => pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  await go('index.html?grade=detail'); await put('__settleTake', NOV); await shot('settle-zero-day-1440');
  const t1 = await txt(), r1 = await runs();
  rec('① 일일: 그 달 칸이 0이면 「정상 완료 · 저장됨 · 틀린 줄이 없습니다」가 나오지 않음', !/정상 완료|결과 저장됨/.test(t1) && !(await vis('#okline')) && !r1.some(x => /정상 완료/.test(x)) && /11월이라 연동 자료\(12월\) 밖입니다/.test(t1), (await vs()).slice(0, 90) + ' | 저장 ' + (r1.join() || '없음'));
  await go('index.html?grade=detail'); await put('__settleTake'); await shot('settle-zero-part-1440');
  const v2 = await vs(), n2 = /올린 (\d+)줄\(취소 제외\) 중 (\d+)줄 대조 · (\d+)줄 못 함/.exec(v2);
  rec('② 일일: 일부 달만 대조되면 판정 줄에 올린 줄 = 대조 + 못 함', !!n2 && +n2[1] === +n2[2] + +n2[3] && +n2[3] > 0 && !/정상 완료 ·/.test(v2) && !/^✓/.test(v2.trim()), v2.slice(0, 170));
  await go('month.html?grade=detail'); await put('__settleMonthTake', NOV); await pg.selectOption('#monSel', '2026-11').catch(() => {}); await pg.waitForTimeout(400); await shot('settle-zero-month-1440');
  const cov = await pg.textContent('#amtCov').catch(() => ''), v3 = await vs(), r3 = await runs();
  rec('③ 월: 칸 0인 달은 「확인할 예약이 없습니다」 · 「플랫폼 대조까지 통과」가 없고 대조 0건을 밝힘', !(await vis('#okline')) && !/대조까지 통과/.test(cov) && /대조한 예약 0건/.test(v3) && /못 함/.test(v3) && !r3.some(x => /month:정상 완료/.test(x)), v3.slice(0, 170) + ' | ' + cov);
  const lk = await pg.evaluate(() => { const L = [...document.querySelectorAll('#probs details.lk')]; L.forEach(e => { e.open = true; }); const n = [...document.querySelectorAll('#probs .pl-lack .pst')].reduce((a, e) => a + +(/못 함 (\d+)건/.exec(e.textContent) || [0, 0])[1], 0); return { box: L.length, row: L.reduce((a, e) => a + e.querySelectorAll('.lk-r').length, 0), n, card: document.querySelector('#tPlat').textContent, foot: (n => n(document.querySelector('#probs .pl-t .pp')) + n(document.querySelector('#probs .pl-t .pl-lp')))(e => e ? +e.textContent.replace(/[^0-9]/g, '') : 0).toLocaleString('ko-KR') + '원', bad: document.querySelectorAll('#probs .pl-bad').length }; });
  rec('③ C15 월: 못 한 예약을 펼치면 하나씩 보이고, 카드 플랫폼 금액 = 표의 파일 금액 + 「대조 못 함」 칸의 파일 금액', lk.n > 0 && lk.row === lk.n && lk.card === lk.foot && !/^0원/.test(lk.card) && !lk.bad, JSON.stringify(lk)); await shot('settle-zero-lack-1440');
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(200); const w1 = await wide(); await shot('settle-zero-month-390');
  await go('index.html?grade=detail'); await put('__settleTake'); const w2 = await wide(); await shot('settle-zero-part-390');
  rec('④ 휴대폰 폭(390) 가로 밀림 없음 · 화면 오류 없음', w1 && w2 && !log.length, `${w1} ${w2} ${log.slice(0, 2).join(' | ')}`);
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
