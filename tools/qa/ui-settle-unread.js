// 재검수 ③ C4 — 화면: 파일마다 「받은 줄 n · 읽음 n · 못 읽음 n」이 늘 보이고, 못 읽은 줄이 있으면 정상 완료 · 「틀린 줄이 없습니다」가 아니며 펼치면 줄 번호와 이유(손님 이름 없음). 정상 파일은 경고 없음(일일 · 월). 지어낸 값만
const path = require('path'), fs = require('fs'), cp = require('child_process'), { chromium } = require('playwright');
const R = [], rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), XM = path.resolve(W, 'node_modules', 'xlsx');
  if (!fs.existsSync(XM)) { try { cp.execSync('npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent', { cwd: W, stdio: 'ignore' }); } catch (e) {} }
  const L = require(path.join(ROOT, 'tools/qa/settle-case-lib.js'))(ROOT, require(XM)), { AG, memo, HEAD } = L, d = '2026-12-10', d2 = '2026-12-11';
  const S = L.sync({ main: [[501, d, 1, 100000, AG, memo('1800000001')]] }), months = {}, g = ['1800000001', 100000, d, d2];
  S.parts.forEach(p => { (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(Date.now() - 6e5).toISOString(), fp: 'fp' + p.ym + p.bld }); });
  const good = L.file('아고다.xlsx', [g]), bad = L.file('아고다.xlsx', [g, ['', 55000, d, d2], ['1800000009', 55000, '12/11/2026', '12/12/2026']], null, [[HEAD, ['1800000010', 55000, 'X Y', 55000, d, d2, '확정']]]);
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
  await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, JSON.stringify({ salt: S.salt, months }));
  await c.clock.setFixedTime(new Date('2026-12-18T03:00:00Z'));
  const log = [], pg = await c.newPage(); pg.on('pageerror', e => log.push(e.message.slice(0, 200)));
  const run = async (u, fn, f) => { await pg.goto(BASE + 'settle/' + u); await pg.waitForTimeout(900); await pg.evaluate(async ([fn, n, a]) => { await window[fn]([new File([new Uint8Array(a)], n)]); }, [fn, f.name, Array.from(f.bytes)]); await pg.waitForTimeout(500);
    if (u.startsWith('month')) await pg.selectOption('#monSel', '2026-12').catch(() => {}); await pg.waitForTimeout(200);
    return pg.evaluate(() => ({ f: document.querySelector('#files').textContent.replace(/\s+/g, ' '), all: document.body.innerText.replace(/\s+/g, ' ') })); };
  for (const [id, u, fn] of [['일일', 'index.html?grade=detail&d=' + d, '__settleTake'], ['월', 'month.html?grade=detail', '__settleMonthTake']]) {
    const x = await run(u, fn, good), y = await run(u, fn, bad);
    rec(id + ' 정상 파일: 줄 수가 보이고 못 읽은 줄 경고 없음', /받은 줄 1 · 읽음 1 · 못 읽음 0/.test(x.f) && !/못 읽은 줄 [1-9]/.test(x.all) && !/고쳐 다시 올리기/.test(x.all), x.f.slice(0, 120));
    rec(id + ' 못 읽은 줄 3: 파일 줄 · 판정에 보이고 정상 완료 아님', /받은 줄 4 · 읽음 1 · 못 읽음 3/.test(y.f) && /못 읽은 줄 3/.test(y.all) && /못 읽은 줄 고쳐 다시 올리기/.test(y.all) && !/정상 완료(?!가)|틀린 줄이 없습니다|✓ 일치|일치 1\b/.test(y.all) && /대조 전/.test(y.all) && !/✓ 아고다/.test(y.f), (y.all.match(/.{60}못 읽은 줄 3.{60}/) || [''])[0]);
    await pg.evaluate(() => document.querySelectorAll('#files details').forEach(x => { x.open = true; })); const t = (await pg.innerText('#files')).replace(/\s+/g, ' ');
    rec(id + ' 펼치면 줄 번호 · 이유 · 고칠 곳(손님 이름 없음)', /3째 줄 예약번호가 비어 있음/.test(t) && /4째 줄 체크인 날짜 「12\/11\/2026」/.test(t) && /시트 「Sheet2」.*따로 저장/.test(t) && !/X Y/.test(t), t.slice(-170));
    const tg = await pg.$$eval('.pl-r[data-ch]', L => L.map(x => x.dataset.ch + ':' + ((x.querySelector('.pl-tag') || {}).textContent || ''))); rec(id + ' 그 플랫폼 줄에도 「못 읽은 줄 3」 꼬리표', tg.includes('아고다:못 읽은 줄 3') && !/▸|undefined/.test(tg.join()), tg.join(' | '));
    const w = {}; for (const v of [1440, 390]) { await pg.setViewportSize({ width: v, height: 844 }); await pg.waitForTimeout(200); w[v] = await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth); await pg.screenshot({ path: path.join(W, 'shots', `settle-unread-${id === '월' ? 'month' : 'day'}-${v}.png`), fullPage: true }).catch(() => {}); }
    rec(id + ' 가로 밀림 없음(1440 · 390)', w[1440] && w[390], JSON.stringify(w)); await pg.setViewportSize({ width: 1440, height: 900 });
  }
  { const AB = ['확인 코드', '상태', '게스트', '숙소'], ab = L.file('airbnb.xlsx', [{ raw: ['HMABCD1234', '확정', 'X Y', '숙소'] }], AB), nn = L.file('모르는표.xlsx', [{ raw: ['x', 'y', 'z'] }, { raw: ['x', 'y', 'z'] }], ['가', '나', '다']), us = L.file('아고다.xlsx', [{ raw: ['1800000001', '', 'X Y', 'USD 75.50', d, d2, '확정'] }]);
    for (const [id, u, fn] of [['일일', 'index.html?grade=detail&d=' + d, '__settleTake'], ['월', 'month.html?grade=detail', '__settleMonthTake']]) { await pg.goto(BASE + 'settle/' + u); await pg.waitForTimeout(900); if (id === '월') { const s0 = await pg.innerText('#steps'); rec('월 다음 반영 시각 = 08:00 · 23:00(1시간 안 아님)', /08:00 · 23:00/.test(s0) && !/1시간 안/.test(s0), s0.replace(/\s+/g, ' ')); }
      await pg.evaluate(() => { window.__csv = null; if (window.OPS && OPS.Csv) OPS.Csv.download = o => { window.__csv = o; }; });
      await pg.evaluate(async ([fn, L]) => { await window[fn](L.map(([n, a]) => new File([new Uint8Array(a)], n))); }, [fn, [us, ab].map(f => [f.name, Array.from(f.bytes)])]); await pg.waitForTimeout(500); if (id === '월') await pg.selectOption('#monSel', '2026-12').catch(() => {}); await pg.waitForTimeout(200);
      const t = (await pg.innerText('body')).replace(/\s+/g, ' '); await pg.screenshot({ path: path.join(W, 'shots', `settle-notes-${id === '월' ? 'month' : 'day'}.png`) }).catch(() => {});
      rec(id + ' 에어비앤비만 빼고 계산 · 외화 줄 알림 · 플랫폼 줄 꼬리표', /! airbnb\.xlsx/.test(t) && /이 파일만 계산에서 뺍니다/.test(t) && /2째 줄 「USD 75\.50」/.test(t) && /원화 아님 1/.test(t) && !/✓ 정상 완료/.test(t), (t.match(/airbnb\.xlsx.{0,90}/) || [''])[0]);
      const c0 = id === '월' ? await (async () => { await pg.click('#csvBtn'); return pg.evaluate(() => window.__csv && [window.__csv.from, window.__csv.to]); })() : null;
      // A7(2026-12-24): 못 읽은 파일만 빼고 계속 대조 — 파일 이름이 크게 보이고 정상 완료가 아님
      await pg.evaluate(async ([fn, L]) => { await window[fn](L.map(([n, a]) => new File([new Uint8Array(a)], n))); }, [fn, [good, nn].map(f => [f.name, Array.from(f.bytes)])]); await pg.waitForTimeout(500); if (id === '월') await pg.selectOption('#monSel', '2026-12').catch(() => {}); await pg.waitForTimeout(200);
      { const er = await pg.$eval('#errs', e => ({ t: e.innerText.replace(/\s+/g, ' '), v: !!e.offsetParent })), a = (await pg.innerText('body')).replace(/\s+/g, ' ');
        rec(id + ' 못 읽은 파일만 빼고 나머지는 대조 · 이름이 보임 · 정상 완료 아님', er.v && /모르는표\.xlsx/.test(er.t) && /이 파일만 빼고 계산했습니다/.test(er.t) && /못 읽은 파일 1개/.test(a) && !/✓ 정상 완료/.test(a) && await pg.$$eval('.pl-r[data-ch="아고다"]', L => L.length > 0 && /100,000/.test(L[0].innerText)), er.t.slice(0, 160)); }
      if (id === '월') { const c = c0; rec('월 CSV 기간 끝날 = 말일(28일 고정 아님)', c && c[0] === '2026-12-01' && c[1] === '2026-12-31', JSON.stringify(c)); } } }
  rec('화면 오류 없음', !log.length, log.slice(0, 2).join(' | ') || '0');
  await b.close(); const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
