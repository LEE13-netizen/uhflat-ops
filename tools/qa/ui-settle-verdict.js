// 재검수 ③ 2차(N1~N9, Ops 11기) — 화면: 저장 상태 · 앞머리 · 다음 할 일 · 「틀린 줄이 없습니다」가 한 판정(settle/judge.js verdict)에서 나와 서로 다른 말을 하지 않는지. 일일 · 월. 지어낸 값만
const path = require('path'), fs = require('fs'), cp = require('child_process'), { chromium } = require('playwright');
const R = [], rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), XM = path.resolve(W, 'node_modules', 'xlsx');
  if (!fs.existsSync(XM)) { try { cp.execSync('npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent', { cwd: W, stdio: 'ignore' }); } catch (e) {} }
  const L = require(path.join(ROOT, 'tools/qa/settle-case-lib.js'))(ROOT, require(XM)), { AG, memo } = L, d = '2026-12-10', d2 = '2026-12-11', n1 = '1800000001', n2 = '1800000002';
  const c1 = [501, d, 1, 100000, AG, memo(n1)], r1 = [n1, 100000, d, d2], F = (rows, n) => L.file((n || '아고다') + '.xlsx', rows), YA = 'FFFF00';
  const CASE = [   // [이름, 예약표, 파일, 일일 저장, 월 저장, 다음 할 일(일일)]
    ['정상', [c1], [F([r1])], '정상 완료', '정상 완료', /정상 완료/],
    ['N1 환불완료', [c1], [F([[n1, 100000, d, d2, '환불완료']])], '확인 대기', '확인 대기', /취소인지 확인하기/],
    ['N3 구분 없는 금액', [c1, [502, d, 1, 66000, null, null]], [F([r1])], '확인 대기', '확인 대기', /색이나 메모/],
    ['N3 채널 모름', [c1, [502, d, 1, 66000, null, '레이트 체크아웃']], [F([r1])], '확인 대기', '확인 대기', /메모에 플랫폼/],
    ['N7 박수 1 ↔ 2', [c1], [F([[n1, 100000, d, '2026-12-12']])], '불일치 있음', '불일치 있음', /특이사항 남기기/],
    ['N7 같은 번호 다른 날', [c1, [502, '2026-12-12', 1, 100000, AG, memo(n1)]], [F([r1])], '불일치 있음', '불일치 있음', /특이사항 남기기/],
    ['N8 부킹 파일 없음', [c1, [502, d, 1, 85000, '6D9EEB', memo('4123450001', '부킹닷컴')]], [F([r1])], '확인 대기', '확인 대기', /빠진 플랫폼 파일/],
    ['N8 파일 기간 밖', [c1, [504, '2026-12-14', 1, 50000, AG, memo('1800000079')], [502, d, 1, 90000, YA, memo('2612010930123456', '야놀자')], [503, '2026-12-12', 1, 77000, YA, memo('2612010930123457', '야놀자')]],
      [F([r1, ['1800000079', 50000, '2026-12-14', '2026-12-15']]), L.file('야놀자.xlsx', [{ raw: ['2612010930123456', 'X Y', 90000, d + ' 15:00', d2 + ' 11:00', '예약완료'] }], ['NOL 숙소 예약번호', '예약자', '입금가', '입실일시', '퇴실일시', '예약상태'])], '확인 대기', '확인 대기', /그 날짜까지/]];
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort()); await c.clock.setFixedTime(new Date('2026-12-18T03:00:00Z'));
  const log = [], pg = await c.newPage(); pg.on('pageerror', e => log.push(e.message.slice(0, 200)));
  const setBook = async (cells, old) => { const S = L.sync({ main: cells }), months = {}; if (old) S.parts.forEach(p => { p.payload.nights = p.payload.nights.filter(n => !/^txt/.test(n[2])); }); S.parts.forEach(p => { (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(Date.parse('2026-12-18T02:50:00Z')).toISOString(), fp: 'v' + p.ym + p.bld }); }); await pg.goto(BASE + 'settle/index.html?grade=detail'); await pg.evaluate(s => { localStorage.setItem('opsSettleLocal:sheetSync', s); localStorage.removeItem('opsSettleLocal:v1'); }, JSON.stringify({ salt: S.salt, months })); };
  const see = () => pg.evaluate(() => { const t = s => { const x = document.querySelector(s); return x ? x.innerText.replace(/\s+/g, ' ') : ''; }, V = JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}').runs || []; const l = Array.isArray(V) ? V[V.length - 1] : Object.values(V).pop();
    return { save: l && l.status, v: t('#verdict'), green: !!document.querySelector('#verdict .av-verdict.ok, #verdict .ok'), okline: document.querySelector('#okline').hidden, st: t('#steps'), e: t('#errs'), p: t('#probs'), all: document.body.innerText.replace(/\s+/g, ' ') }; });
  const put = async (u, fn, fs2) => { await pg.goto(BASE + 'settle/' + u); await pg.waitForTimeout(700); await pg.evaluate(async ([fn, L]) => { await window[fn](L.map(([n, a]) => new File([new Uint8Array(a)], n))); }, [fn, fs2.map(f => [f.name, Array.from(f.bytes)])]); await pg.waitForTimeout(500); return see(); };
  const PG = [['일일', 'index.html?grade=detail', '__settleTake'], ['월', 'month.html?grade=detail', '__settleMonthTake']];
  for (const [n, cells, fs2, wd, wm, fix] of CASE) { await setBook(cells);
    for (const [id, u, fn] of PG) { const x = await put(u, fn, fs2), want = id === '월' ? wm : wd, fine = want === '정상 완료';
      rec(`${n} · ${id}: 저장 「${want}」 = 앞머리 · 다음 할 일`, x.save === want && x.okline === !fine && (fine || !x.green) && (want !== '불일치 있음' || !/아고다[^└]{0,60}✓ 맞음/.test(x.p)) && /✓ 정상 완료/.test(x.st) === fine && (id === '월' && !fine && want !== '확인 대기' || id === '월' && fine || fix.test(x.st)), `${x.save} | ${x.st} | ${x.v.slice(0, 150)}`);
      if (/N3 구분|N7 같은|N8 파일/.test(n)) for (const v of [390, 1440]) { await pg.setViewportSize({ width: v, height: 1000 }); await pg.waitForTimeout(150); const w = await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth); if (!w) rec(`${n} · ${id} ${v} 가로 밀림 없음`, false, ''); await pg.screenshot({ path: path.join(W, 'shots', `settle-verdict-${n.slice(0, 2)}-${id === '월' ? 'month' : 'day'}-${v}.png`), fullPage: v < 500 }).catch(() => {}); } } }
  // N2: 한쪽 파일에만 있는 예약 — 묻고, 고르면 끝
  await setBook([c1, [502, d, 1, 100000, AG, memo(n2)]]); const two = [F([r1, [n2, 100000, d, d2]], '아고다_옛'), F([r1], '아고다_새')];
  for (const [id, u, fn] of PG) { const a = await put(u, fn, two); let w = true; for (const v of [390, 1440]) { await pg.setViewportSize({ width: v, height: 1000 }); await pg.waitForTimeout(150); w = w && await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth && [...document.querySelectorAll('.fp-b')].every(x => x.offsetHeight >= 44)); await pg.screenshot({ path: path.join(W, 'shots', `settle-verdict-N2-${id === '월' ? 'month' : 'day'}-${v}.png`) }).catch(() => {}); }
    rec(`N2 ${id}: 한쪽에만 있는 예약을 묻고 계산 · 저장 없음`, /한쪽 파일에만 있는 아고다 예약 1건/.test(a.e) && /아고다_새\.xlsx: 없음/.test(a.e) && !a.save && w, a.e.slice(0, 160)); await pg.evaluate(() => localStorage.removeItem('opsSettleLocal:v1'));
    await pg.click('.fp-b:has-text("아고다_새")'); await pg.waitForTimeout(600); const n = await see(); rec(`N2 ${id}: 새 파일이 최신 → 불일치`, n.save === '불일치 있음' && !/✓ 정상 완료/.test(n.st), n.save + ' | ' + n.st);
    await put(u, fn, two); await pg.click('.fp-b:has-text("둘 다 맞음")'); await pg.waitForTimeout(600); const o = await see(); rec(`N2 ${id}: [둘 다 맞음] → 정상 완료 · 고른 것이 남음`, o.save === '정상 완료' && /모두 계산했습니다/.test(o.all), o.save + ' | ' + o.st); await pg.evaluate(() => localStorage.removeItem('opsSettleLocal:v1')); }
  // F6: 글자 금액(현장결제 메모)은 막고, 옛 스크립트 묶음이면 판정 아래 한 줄
  const pay = [502, d, 1, '66,000', null, '현장결제 - 시험'];
  for (const old of [false, true]) { await setBook([c1, pay], old);
    for (const [id, u, fn] of PG) { const a = await put(u, fn, [F([r1])]); let w = true; for (const v of [390, 1440]) { await pg.setViewportSize({ width: v, height: 1000 }); await pg.waitForTimeout(150); w = w && await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1); if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/txt-${old ? 'old' : 'new'}-${id === '월' ? 'm' : 'd'}-${v}.png` }); }
      const line = /글자로 적힌 금액은 아직 확인하지 못함/.test(a.all);
      rec(`F6 ${id} · ${old ? '옛 스크립트: 아직 확인하지 못함 한 줄' : '새 스크립트: 현장결제 글자 금액을 막음'} · 넘침 없음`, w && (old ? line : !line && a.save === '확인 대기' && /숫자로 고치기/.test(a.st)), a.save + ' | ' + a.st); } }
  // C23: 0줄 파일
  { const x = await put(PG[0][1], PG[0][2], [F([])]); rec('C23 0줄 파일만: 예약표가 아니라 플랫폼 파일을 말함', /아고다 파일에 예약이 0줄입니다/.test(x.e) && !/예약표 파일을/.test(x.e), x.e); }
  rec('화면 오류 없음', !log.length, log.slice(0, 2).join(' | ') || '0');
  await b.close(); const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
