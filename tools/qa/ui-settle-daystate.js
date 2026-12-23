// 2026-12-22 대표 지시 D — 날짜별 완료 상태(일치 / 특이사항 정리됨 / 확인 남음 / 대조 전), 일일 · 월 정산 같은 말 · 같은 함수(settle/daystate.js)
//   ① 파일 전: 일일 · 월 모두 「대조 전」(일치로 보이지 않음)  ② 월 파일 뒤: 한 줄 합 = 그 달 날 수 = 표의 상태 칸  ③ [다음: n/n 확인 ▶] → 그날 일일 정산
//   ④ 일일에서 그날 불일치에 모두 적으면 「특이사항 정리됨」, 월에서도 정리됨  ⑤ 동 화면  ⑥ 휴대폰 가로 밀림 없음 · 오류 없음. 가짜 자료만
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { chromium } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), DIR = path.join(W, 'ssfx-ds'), OUT = path.join(W, 'ssfx-ds.json'), XM = path.join(W, 'node_modules', 'xlsx');
  if (!fs.existsSync(XM)) { try { cp.execSync('npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent', { cwd: W, stdio: 'ignore' }); } catch (e) {} }
  try {
    cp.execSync(`python3 "${ROOT}/tools/qa/settle-sync-fixture.py" "${DIR}"`, { stdio: 'ignore' });
    cp.execSync(`node "${ROOT}/tools/qa/settle-sync-test.js" "${ROOT}" "${XM}" "${DIR}"`, { stdio: 'ignore', env: Object.assign({}, process.env, { PARTS_OUT: OUT }) });
  } catch (e) { console.log('[FAIL] 가짜 자료를 만들지 못함 — ' + String(e.message).slice(0, 120)); process.exit(1); }
  const D = JSON.parse(fs.readFileSync(OUT, 'utf8')), months = {};
  D.parts.forEach(p => { (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(Date.now() - 12 * 60000).toISOString(), fp: 'fp-' + p.ym + p.bld }); });
  const FILES = D.plats.map(n => [n, Array.from(fs.readFileSync(path.join(DIR, n)))]);
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
  await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, JSON.stringify({ salt: D.salt, months }));
  await c.clock.setFixedTime(new Date('2026-12-18T03:00:00Z'));
  const log = [], pg = await c.newPage(); pg.on('pageerror', e => log.push(e.message.slice(0, 200))); pg.on('dialog', d => { log.push('dialog ' + d.message()); d.dismiss(); });
  const go = async u => { await pg.goto(BASE + 'settle/' + u); await pg.waitForTimeout(1200); };
  const put = (fn, sel) => pg.evaluate(async ([fn, fs2]) => { await window[fn](fs2.map(([n, b]) => new File([new Uint8Array(b)], n))); }, [fn, FILES]).then(() => pg.waitForTimeout(500));
  const big = () => pg.evaluate(() => (document.querySelector('#verdict .vb') || {}).textContent || '');
  const cells = () => pg.evaluate(() => { const o = {}; document.querySelectorAll('#amtD tbody tr').forEach(tr => { o[tr.querySelector('td a').textContent.split(' ')[0]] = tr.querySelector('a.ds').textContent; }); return o; });
  const month = async () => { await go('month.html?grade=detail'); await pg.selectOption('#amtMon', '2026-11'); await pg.waitForTimeout(200); };
  const shot = async n => { await pg.screenshot({ path: path.join(W, 'shots', n + '.png'), fullPage: true }).catch(() => {}); };

  await go('index.html?grade=detail&d=2026-11-05');
  const d0 = await big(); await month(); const m0 = await big(), c0 = await cells();
  rec('① 파일 전: 일일 = 대조 전 · 월 = 30일 모두 대조 전', d0 === '대조 전' && m0 === '30일 중 대조 전 30' && Object.values(c0).every(t => t === '대조 전'), `${d0} | ${m0}`);
  await put('__settleMonthTake'); await pg.selectOption('#monSel', '2026-11').catch(() => {}); await pg.waitForTimeout(500);
  const m1 = await big(), c1 = await cells(), nums = [...m1.replace(/^\d+일 중/, '').matchAll(/ (\d+)/g)].reduce((a, x) => a + +x[1], 0), left = Object.entries(c1).filter(([, t]) => /^확인 남음/.test(t));
  rec('② 월 파일 뒤: 한 줄 숫자 합 = 30일, 확인 남음 수 = 표의 칸 수', nums === 30 && new RegExp('확인 남음 ' + left.length + '( |$)').test(m1) && Object.values(c1).includes('일치') && c1['11/1'] === '대조 전', m1);
  await shot('settle-day-month-1440');
  const rs = await pg.evaluate(() => [[...document.querySelectorAll('#probs .xp-rest')].length, document.querySelector('#verdict .vs').textContent]);
  rec('② 플랫폼 줄에 「설명 안 됨」이 남으면 월 판정 줄에도 밝힘', rs[0] > 0 && /날짜를 모르는 설명 안 됨 .+원/.test(rs[1]), rs[1].slice(0, 80));
  const nx = await pg.evaluate(() => { const a = document.querySelector('.ds-next a'); return { t: a && a.textContent, h: a && a.getAttribute('href') }; });
  await pg.click('.ds-next a'); await pg.waitForTimeout(1200);
  const at = await pg.evaluate(() => ({ u: location.pathname + location.search, d: document.getElementById('dPick').value }));
  rec('③ [다음 확인 ▶] = 확인 남은 첫 날 → 그날 일일 정산', !!left.length && nx.t === left[0][0] + ' 확인 ▶' && /index\.html/.test(at.u) && at.d === '2026-11-' + left[0][0].split('/')[1].padStart(2, '0'), JSON.stringify([nx, at]));
  // ④ 그날 불일치에 모두 적기
  await put('__settleTake'); await pg.fill('#dPick', at.d); await pg.dispatchEvent('#dPick', 'change'); await pg.waitForTimeout(200);
  const b1 = await big(); await shot('settle-day-daily-1440');
  const ids = await pg.evaluate(() => [...document.querySelectorAll('#probs button[data-issue]')].map(x => x.dataset.issue));
  for (const i of ids) { await pg.click(`#probs button[data-issue="${i}"]`); await pg.fill('#c' + i, '시험 원인'); await pg.click(`#probs li[data-i="${i}"] form button[type=submit]`); await pg.waitForTimeout(250); }
  const b2 = await big();
  rec('④ 일일: 확인 남음 → 모두 적으면 「특이사항 정리됨」', b1 === left[0][1] && ids.length > 0 && /특이사항 정리됨$/.test(b2), `${b1} → ${b2} (${ids.length}건 적음)`);
  await pg.click('#dAll'); await pg.waitForTimeout(200);
  const all = await pg.evaluate(() => ({ v: document.querySelector('#verdict .vb').textContent, n: (document.querySelector('.ds-next [data-d]') || {}).dataset }));
  rec('④ 일일 기간 전체: 월과 같은 한 줄 · 다음에 볼 날', /^\d+일 중 .*정리됨 1.*확인 남음/.test(all.v) && all.n && all.n.d > at.d, JSON.stringify(all));
  await month(); await put('__settleMonthTake'); await pg.selectOption('#monSel', '2026-11').catch(() => {}); await pg.waitForTimeout(600);
  const c2 = await cells(), m2 = await big();
  rec('④ 월: 일일에서 적은 날 = 정리됨, 확인 남음 1 줄어듦', c2[left[0][0]] === '정리됨' && new RegExp('정리됨 1 · 확인 남음 ' + (left.length - 1) + '( |$)').test(m2), m2);
  await pg.click('#bldBar button[data-b="annex"]'); await pg.waitForTimeout(200);
  const m3 = await big(), c3 = await cells(), l3 = Object.values(c3).filter(t => /^확인 남음/.test(t)).length;
  rec('⑤ 신관 화면: 한 줄 · 표가 그 동 기준으로 함께 바뀜', /^신관 · 30일 중/.test(m3) && m3 !== m2 && new RegExp('확인 남음 ' + l3 + '( |$)').test(m3), m3);
  await pg.click('#bldBar button[data-b="all"]');
  await pg.setViewportSize({ width: 390, height: 844 }); await pg.waitForTimeout(300);
  const m = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: Math.min(...[...document.querySelectorAll('a.ds, .ds-next .btn')].map(x => x.getBoundingClientRect().height)) }));
  rec('⑥ 휴대폰 폭(390): 가로로 밀리지 않음 · 상태 칸 · 다음 단추 44px 이상', m.sw <= m.cw && m.h >= 44, JSON.stringify(m)); await shot('settle-day-month-390');
  await go('index.html?grade=detail&d=2026-11-05'); await put('__settleTake'); await pg.click('#dAll'); await pg.waitForTimeout(200); await shot('settle-day-daily-390');
  const m4 = await pg.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  rec('⑥ 화면 오류 · 확인창 없음(일일 휴대폰 가로 밀림 없음)', !log.length && m4[0] <= m4[1], log.slice(0, 3).join(' | ') || '0');
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
