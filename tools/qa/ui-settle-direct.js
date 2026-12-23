// 결정 477 = 가 — 화면: 에어비앤비 · 쿠팡 예약이 있으면 확인 대기, [직접 확인함] 1번씩으로 정상 완료(누가 · 언제), 다시 올려도 그대로, [확인 취소] · 예약표 금액이 바뀌면 다시 확인, 저장 실패는 알림. 일일에서 확인하면 월에도. 지어낸 값만
const path = require('path'), fs = require('fs'), cp = require('child_process'), { chromium } = require('playwright');
const R = [], rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), XM = path.resolve(W, 'node_modules', 'xlsx');
  if (!fs.existsSync(XM)) { try { cp.execSync('npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent', { cwd: W, stdio: 'ignore' }); } catch (e) {} }
  const L = require(path.join(ROOT, 'tools/qa/settle-case-lib.js'))(ROOT, require(XM)), { AG, COL, memo } = L, d = '2026-12-10', NOW = Date.parse('2026-12-18T03:00:00Z');
  const pack = air => { const S = L.sync({ main: [[501, d, 1, 100000, AG, memo('1800000001')], [502, d, 1, air, COL['에어비앤비'], '에어비앤비 - 시험\n\n예약 번호\nHM12345678'], [503, d, 1, 70000, null, '쿠팡 - 시험\n\n예약 번호\n5512345678']], annex: [[301, '2026-12-11', 1, 50000, AG, memo('1800000002')]] }), m = {};
    S.parts.forEach(p => { (m[p.ym] = m[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(NOW - 6e5).toISOString(), fp: 'fp' + air + p.ym + p.bld }); }); return JSON.stringify({ salt: S.salt, months: m }); };
  const f = L.file('아고다.xlsx', [['1800000001', 100000, d, '2026-12-11'], ['1800000002', 50000, '2026-12-11', '2026-12-12']]), P1 = pack(88000), P2 = pack(95000);
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
  await c.addInitScript(s => { try { if (!localStorage.getItem('opsSettleLocal:sheetSync')) localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, P1);
  await c.clock.setFixedTime(new Date(NOW)); let T = 0; const tick = () => c.clock.setFixedTime(new Date(NOW + 6e4 * ++T));   // 이 기기 저장의 번호 = 시각이라 누를 때마다 1분씩 옮김
  const log = [], pg = await c.newPage(); pg.on('pageerror', e => log.push(e.message.slice(0, 200)));
  const U = { day: ['index.html?grade=detail&d=' + d, '__settleTake'], month: ['month.html?grade=detail', '__settleMonthTake'] }, wait = n => pg.waitForTimeout(n || 500);
  const open = async k => { await pg.goto(BASE + 'settle/' + U[k][0]); await wait(900); await pg.evaluate(async ([fn, n, a]) => { await window[fn]([new File([new Uint8Array(a)], n)]); }, [U[k][1], f.name, Array.from(f.bytes)]); await wait(); if (k === 'month') { await pg.selectOption('#monSel', '2026-12').catch(() => {}); await wait(300); } };
  const see = () => pg.evaluate(() => { const t = s => ((document.querySelector(s) || {}).innerText || '').replace(/\s+/g, ' '); return { st: t('#steps'), v: t('#verdict'), p: t('#probs'), s: t('#save'), box: document.querySelector('#issBox') && !document.querySelector('#issBox').hidden ? t('#issBox') : '', ok: [...document.querySelectorAll('#probs [data-dx=ok]')].length, no: [...document.querySelectorAll('#probs [data-dx=no]')].length, fit: [...document.querySelectorAll('#probs .pl-r')].every(x => { const p = x.querySelector('.pst'), q = x.querySelector('.pd'); if (!p || !q || innerWidth < 700) return true; const R = document.createRange(); R.selectNodeContents(p); return R.getBoundingClientRect().left >= q.getBoundingClientRect().right - 1; }), runs: JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{"runs":[]}').runs.map(r => r.kind + ':' + r.status), iss: JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{"issues":[]}').issues }; });
  const shot = n => pg.screenshot({ path: path.join(W, 'shots', n + '.png'), fullPage: true }).catch(() => {});
  const wide = async n => { const o = {}; for (const v of [390, 1440]) { await pg.setViewportSize({ width: v, height: 900 }); await wait(200); o[v] = await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth && [...document.querySelectorAll('[data-dx]')].every(x => x.offsetHeight >= 44)); await shot(n + '-' + v); } return o[390] && o[1440]; };
  // 일일
  await open('day'); const a = await see(), w1 = await wide('settle-direct-day-before');
  rec('일일 확인 전: 확인 대기 · 직접 확인 2건 · 「파일 없음」이라 하지 않음 · 단추 44px · 가로 밀림 없음', a.ok === 2 && /직접 확인 2건/.test(a.st) && /확인 남음/.test(a.v) && /대조 방법이 없습니다/.test(a.p) && a.fit && !/파일 없음/.test(a.p) && a.runs.join() === 'daily:확인 대기' && w1, a.st + ' | ' + a.runs);
  await tick(); await pg.click('#probs [data-dx=ok]'); await wait(); const a1 = await see(); rec('일일 1건 확인: 1건 남음 · 아직 정상 완료 아님', a1.ok === 1 && a1.no === 1 && !/✓ 정상 완료/.test(a1.st) && a1.runs.length === 1, a1.st);
  await tick(); await pg.click('#probs [data-dx=ok]'); await wait(); const a2 = await see(), i0 = a2.iss[0], w2 = await wide('settle-direct-day-after');
  rec('일일 모두 확인(2번 누름): 정상 완료 · 정리됨 · 다시 저장 · 누가 언제 · 그때 금액', /✓ 정상 완료/.test(a2.st) && /정리됨/.test(a2.v) && /대조한 2건 모두 일치 · 대조 방법이 없는 2건은 직접 확인함/.test(a2.v) && !/적은 특이사항/.test(a2.box) && a2.ok === 0 && /✓ 직접 확인함 · 이 기기 · 12\/18 12:0/.test(a2.p) && a2.runs.join() === 'daily:확인 대기,daily:정상 완료' && a2.iss.length === 2 && i0.amount_before === 88000 && i0.cause === '직접 확인: 에어비앤비' && i0.room === '502' && i0.kind === 'daily' && w2, JSON.stringify([i0.cause, i0.room, i0.res_last4, i0.amount_before]));
  await open('day'); const a3 = await see(); rec('일일 새로고침 뒤 같은 파일: 확인한 것이 그대로 · 정상 완료 · 겹쳐 저장하지 않음', /✓ 정상 완료/.test(a3.st) && a3.ok === 0 && a3.runs.length === 2 && /이미 저장된/.test(a3.s), a3.st + ' | ' + a3.s);
  // 월: 일일에서 확인한 것이 그대로
  await open('month'); const m1 = await see(), w3 = await wide('settle-direct-month-after'); rec('월: 일일에서 확인한 것이 그대로 · 정상 완료', m1.ok === 0 && m1.no === 2 && m1.runs.slice(-1)[0] === 'month:정상 완료' && /✓ 직접 확인함 1건/.test(m1.p) && w3, m1.st + ' | ' + m1.runs.slice(-1));
  await tick(); await pg.click('#probs [data-dx=no]'); await wait(); const m2 = await see(); rec('월 [확인 취소]: 확인 대기로 돌아감 · 취소도 기록으로 남음(지우지 않음)', m2.ok === 1 && m2.runs.slice(-1)[0] === 'month:확인 대기' && m2.iss.length === 3 && /^직접 확인 취소: /.test(m2.iss[2].cause) && /확인 취소함/.test(m2.p) && /직접 확인 1건/.test(m2.v), m2.v.slice(0, 160));
  await pg.click('#amtD [data-day="' + d + '"]'); await wait(400); const od = await pg.evaluate(() => { const x = document.querySelector('.ds-day'); return x ? { t: x.innerText.replace(/\s+/g, ' '), n: x.querySelectorAll('[data-dx=ok]').length } : null; }); await shot('settle-direct-month-open');
  await tick(); await pg.click('.ds-day [data-dx=ok]'); await wait(); const m3 = await see(); rec('월 날짜 펼침에서도 [직접 확인함] 1번 → 다시 정상 완료', od && od.n === 1 && m3.ok === 0 && m3.runs.slice(-1)[0] === 'month:정상 완료', JSON.stringify(od).slice(0, 160));
  // 예약표 금액이 바뀜
  await pg.evaluate(s => localStorage.setItem('opsSettleLocal:sheetSync', s), P2); await open('day'); const z = await see(); await shot('settle-direct-day-changed'); rec('예약표 금액이 88,000 → 95,000으로 바뀌면 그 예약만 다시 확인', z.ok === 1 && z.no === 1 && /88,000원 → 95,000원/.test(z.p) && !/✓ 정상 완료/.test(z.st), z.st);
  // 저장 실패
  await pg.evaluate(async () => { const S = await SettleStore.ready(); window.__put = S.api.putIssue; S.api.putIssue = async () => { throw new Error('마감된 달입니다'); }; }); await tick(); await pg.click('#probs [data-dx=ok]'); await wait(); const e1 = await see(); rec('저장 실패: 확인된 것으로 보이지 않고 까닭을 말함 · 다시 누를 수 있음', /저장하지 못했습니다 — 마감된 달입니다/.test(e1.p) && e1.ok === 1 && await pg.isEnabled('#probs [data-dx=ok]'), (e1.p.match(/! 저장하지.{0,40}/) || [''])[0]);
  await pg.evaluate(async () => { const S = await SettleStore.ready(); S.api.putIssue = window.__put; });
  await tick(); await pg.click('#probs [data-dx=diff]'); await pg.fill('#probs form textarea', '에어비앤비 금액 다름 — 수수료 확인 중'); await pg.click('#probs form button[type=submit]'); await wait(); const y = await see(); rec('[금액이 다름]으로 특이사항을 적으면 그 예약은 끝남', y.ok === 0 && /✓ 특이사항 적음/.test(y.p) && /✓ 정상 완료/.test(y.st), y.st);
  rec('화면 오류 없음', !log.length, log.slice(0, 2).join(' | ') || '0');
  await b.close(); const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
