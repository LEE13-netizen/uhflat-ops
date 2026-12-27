// 재검수 ③ C9 · C16 — 화면: ① 11/30 체크인 예약을 12월 월 정산에서 적은 특이사항이 새로고침 뒤에도 12월에 보임 ② 신관 묶음이 없거나 하루 넘게 멈추면 점이 주황 + 안내(본관만 볼 때는 초록), 묶음이 없으면 정상 완료 아님. 지어낸 값만
const path = require('path'), fs = require('fs'), cp = require('child_process'), { chromium } = require('playwright');
const R = [], rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), XM = path.resolve(W, 'node_modules', 'xlsx');
  if (!fs.existsSync(XM)) { try { cp.execSync('npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent', { cwd: W, stdio: 'ignore' }); } catch (e) {} }
  const L = require(path.join(ROOT, 'tools/qa/settle-case-lib.js'))(ROOT, require(XM)), { AG, memo } = L, NOW = Date.parse('2026-12-18T03:00:00Z');
  const cross = L.sync({ main: [[501, '2026-11-30', 3, 300000, AG, memo('1800000001')]], annex: [[301, '2026-12-10', 1, 50000, AG, memo('1800000002')], [301, '2026-11-20', 1, 50000, AG, memo('1800000004')]] });
  const plain = L.sync({ main: [[501, '2026-12-10', 1, 100000, AG, memo('1800000001')]], annex: [[301, '2026-12-10', 1, 50000, AG, memo('1800000002')]] });
  const f1 = L.file('아고다.xlsx', [['1800000001', 330000, '2026-11-30', '2026-12-03'], ['1800000002', 50000, '2026-12-10', '2026-12-11'], ['1800000004', 50000, '2026-11-20', '2026-11-21']]);
  const f2 = L.file('아고다.xlsx', [['1800000001', 100000, '2026-12-10', '2026-12-11']]), f3 = L.file('아고다.xlsx', [['1800000001', 100000, '2026-12-10', '2026-12-11'], ['1800000002', 50000, '2026-12-10', '2026-12-11']]);
  const pack = (S, age, drop) => { const m = {}; S.parts.forEach(p => { if (drop && p.bld === drop) return; (m[p.ym] = m[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(NOW - (p.bld === 'annex' ? age : 6e5)).toISOString(), fp: 'fp' + p.ym + p.bld }); }); return JSON.stringify({ salt: S.salt, months: m }); };
  const b = await chromium.launch(), log = [];
  const open = async js => { const c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }); await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
    await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, js); await c.clock.setFixedTime(new Date(NOW)); const pg = await c.newPage(); pg.on('pageerror', e => log.push(e.message.slice(0, 200))); return pg; };
  const go = async (pg, u) => { await pg.goto(BASE + 'settle/' + u); await pg.waitForTimeout(900); }, put = (pg, fn, f) => pg.evaluate(async ([fn, n, a]) => { await window[fn]([new File([new Uint8Array(a)], n)]); }, [fn, f.name, Array.from(f.bytes)]).then(() => pg.waitForTimeout(500));
  const shot = (pg, n) => pg.screenshot({ path: path.join(W, 'shots', n + '.png') }).catch(() => {});
  // C9
  { const pg = await open(pack(cross, 6e5)); await go(pg, 'month.html?grade=detail'); await put(pg, '__settleMonthTake', f1); await pg.selectOption('#monSel', '2026-12').catch(() => {}); await pg.waitForTimeout(300);
    await pg.evaluate(() => { const b = document.querySelector('#probs [data-tga][aria-expanded=false]'); if (b) b.click(); });   // PR 2: 플랫폼 줄은 처음에 접혀 있음
    await pg.click('#probs button[data-issue]'); await pg.fill('#probs form textarea', '월 경계 시험 특이사항'); await pg.click('#probs form button[type=submit]'); await pg.waitForTimeout(400);
    const saved = await pg.evaluate(() => JSON.parse(localStorage.getItem('opsSettleLocal:v1')).issues.map(x => [x.period, x.occurred_on, x.kind]));
    await go(pg, 'month.html?grade=detail'); await pg.selectOption('#amtMon', '2026-12'); await pg.waitForTimeout(400); const t = await pg.evaluate(() => { const x = document.querySelector('#issMon'); return x.hidden ? '' : x.innerText.replace(/\s+/g, ' '); });
    rec('C9 11/30 체크인 예약의 특이사항: 새로고침 뒤 12월 목록에 보임', saved.length === 1 && saved[0][0] === '2026-11' && /특이사항 1건 · 미처리 1건/.test(t) && /앞 달 체크인 1건 포함/.test(t) && /월 경계 시험 특이사항/.test(t), JSON.stringify(saved) + ' ' + t.slice(0, 120)); await pg.evaluate(() => document.querySelector('#issMon').scrollIntoView()); await shot(pg, 'settle-fresh-iss');
    await put(pg, '__settleMonthTake', f1); await pg.selectOption('#monSel', '2026-12').catch(() => {}); await pg.waitForTimeout(500); await pg.evaluate(() => { const b = document.querySelector('#probs [data-tga][aria-expanded=false]'); if (b) b.click(); }); const p = await pg.innerText('#probs');
    rec('C9 파일을 다시 올리면 그 예약 줄에도 적은 것이 보임', /월 경계 시험 특이사항/.test(p), (p.match(/.{0,60}월 경계 시험.{0,30}/s) || [''])[0].replace(/\s+/g, ' '));
    await pg.selectOption('#amtMon', '2027-01'); await pg.waitForTimeout(400); const n = await pg.evaluate(() => document.querySelector('#issMon').hidden); rec('C9 이어지지 않은 달(1월)에는 안 보임', n, String(n)); await pg.context().close(); }
  // C16
  const look = pg => pg.evaluate(() => ({ dot: document.querySelector('#srcSheet .av-dot').className, s: document.querySelector('#srcSheet').innerText, l: document.querySelector('#syncLine').innerText, st: document.querySelector('#steps').innerText.replace(/\s+/g, ' '), v: document.querySelector('#verdict').innerText.replace(/\s+/g, ' ') }));
  for (const [id, u, fn] of [['일일', 'index.html?grade=detail&d=2026-12-10', '__settleTake'], ['월', 'month.html?grade=detail', '__settleMonthTake']]) { const k = id === '월' ? 'month' : 'day', set = async pg => { if (id === '월') await pg.selectOption('#amtMon', '2026-12'); await pg.waitForTimeout(300); };
    { const pg = await open(pack(plain, 6e5)); await go(pg, u); await set(pg); const a = await look(pg); await put(pg, fn, f3); if (id === '월') await pg.selectOption('#monSel', '2026-12').catch(() => {}); const c = await look(pg); rec(id + ' 두 동 모두 방금: 초록 · 안내 없음 · 정상 완료', !/ w/.test(a.dot) && /^✓/.test(a.l) && !/없습니다/.test(a.l) && /정상 완료/.test(c.st), a.s + ' | ' + c.st); await pg.context().close(); }
    { const pg = await open(pack(plain, 5 * 864e5)); await go(pg, u); await set(pg); const a = await look(pg); await shot(pg, `settle-fresh-${k}-old`); await pg.click('#bldBar button[data-b="main"]'); await pg.waitForTimeout(200); const m = await look(pg);
      rec(id + ' 신관만 5일 전: 주황 · 「신관 12월(5일 전)」, 본관만 보면 초록', / w/.test(a.dot) && /신관 12월\(5일 전\)/.test(a.l) && !/본관/.test(a.l) && !/ w/.test(m.dot) && /^✓/.test(m.l), a.l + ' | ' + m.l); await pg.context().close(); }
    { const pg = await open(pack(plain, 6e5, 'annex')); await go(pg, u); await set(pg); const a = await look(pg); await shot(pg, `settle-fresh-${k}-miss`); await put(pg, fn, f2); if (id === '월') await pg.selectOption('#monSel', '2026-12').catch(() => {}); await pg.waitForTimeout(300); const c = await look(pg); await pg.setViewportSize({ width: 390, height: 900 }); await pg.waitForTimeout(200); const w = await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth); await shot(pg, `settle-fresh-${k}-miss-390`);
      rec(id + ' 신관 묶음 없음: 주황 · 안내 · 정상 완료 · 일치 아님 · 가로 밀림 없음', / w/.test(a.dot) && /신관 12월 자료 없음/.test(a.s) && /신관 12월 예약표 자료가 없습니다/.test(a.l) && !/정상 완료(?!가)|✓ 일치|일치 1/.test(c.st + c.v) && /신관 12월 예약표 자료 없음/.test(c.v) && w, c.v.slice(0, 200)); await pg.context().close(); }
  }
  rec('화면 오류 없음', !log.length, log.slice(0, 2).join(' | ') || '0');
  await b.close(); const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
