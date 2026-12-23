// 재검수 ③ C3 — 화면: 같은 예약이 두 파일에 다르면 고르는 창이 먼저 뜨고(계산 · 저장 없음), 파일을 1번 누르면 그 파일로 계산. 모르는 상태는 정상 완료 아님(일일 · 월). 지어낸 값만
const path = require('path'), fs = require('fs'), cp = require('child_process'), { chromium } = require('playwright');
const R = [], rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const BASE = process.env.BASE || 'http://127.0.0.1:8765/', W = process.env.S || '.';
(async () => {
  const ROOT = path.dirname(fs.realpathSync(path.join(W, 'site', 'js'))), XM = path.resolve(W, 'node_modules', 'xlsx');
  if (!fs.existsSync(XM)) { try { cp.execSync('npm i https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz --silent', { cwd: W, stdio: 'ignore' }); } catch (e) {} }
  const L = require(path.join(ROOT, 'tools/qa/settle-case-lib.js'))(ROOT, require(XM)), { AG, memo, HEAD } = L, d = '2026-12-10', d2 = '2026-12-11';
  const S = L.sync({ main: [[501, d, 1, 90000, AG, memo('1800000001')]] }), months = {};
  S.parts.forEach(p => { (months[p.ym] = months[p.ym] || []).push({ bld: p.bld, payload: p.payload, synced_at: new Date(Date.now() - 6e5).toISOString(), fp: 'fp' + p.ym + p.bld }); });
  const old = L.file('아고다_옛.xlsx', [['1800000001', 100000, d, d2]]), neu = L.file('아고다_새.xlsx', [['1800000001', 90000, d, d2]]), unk = L.file('아고다.xlsx', [['1800000001', 90000, d, d2, '승인 대기']]);
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
  await c.addInitScript(s => { try { localStorage.setItem('opsSettleLocal:sheetSync', s); } catch (e) {} }, JSON.stringify({ salt: S.salt, months }));
  await c.clock.setFixedTime(new Date('2026-12-18T03:00:00Z'));
  const log = [], pg = await c.newPage(); pg.on('pageerror', e => log.push(e.message.slice(0, 200)));
  const see = () => pg.evaluate(() => ({ e: document.querySelector('#errs').innerText.replace(/\s+/g, ' '), s: document.querySelector('#save').innerText, st: document.querySelector('#steps').innerText.replace(/\s+/g, ' '), all: document.body.innerText.replace(/\s+/g, ' ') }));
  const put = async (u, fn, fs) => { await pg.goto(BASE + 'settle/' + u); await pg.waitForTimeout(900); await pg.evaluate(async ([fn, L]) => { await window[fn](L.map(([n, a, t]) => new File([new Uint8Array(a)], n, { lastModified: t }))); }, [fn, fs.map((f, i) => [f.name, Array.from(f.bytes), Date.parse('2026-12-1' + (5 + i) + 'T01:00:00Z')])]); await pg.waitForTimeout(500); return see(); };
  for (const [id, u, fn] of [['일일', 'index.html?grade=detail&d=' + d, '__settleTake'], ['월', 'month.html?grade=detail', '__settleMonthTake']]) { const k = id === '월' ? 'month' : 'day';
    const a = await put(u, fn, [old, neu]);
    rec(id + ' 두 파일이 다름: 고르는 창이 뜨고 계산 · 저장 없음', /파일 2개의 내용이 다른 아고다 예약 1건 — 어느 파일이 최신인지 골라 주세요/.test(a.e) && /100,000원/.test(a.e) && /90,000원/.test(a.e) && /파일 시각 12\. ?15\./.test(a.e) && !a.s && /어느 파일이 최신인지 고르기/.test(a.st) && !/X Y|1800000001/.test(a.all), a.e.slice(0, 200));
    const w = {}; for (const v of [390, 1440]) { await pg.setViewportSize({ width: v, height: 900 }); await pg.waitForTimeout(200); w[v] = await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth && [...document.querySelectorAll('.fp-b')].every(b => b.offsetHeight >= 44)); await pg.screenshot({ path: path.join(W, 'shots', `settle-pick-${k}-${v}.png`) }).catch(() => {}); }
    rec(id + ' 고르는 단추 44px 이상 · 가로 밀림 없음', w[390] && w[1440], JSON.stringify(w));
    await pg.click('.fp-b:has-text("아고다_새")'); await pg.waitForTimeout(600); const b1 = await see();
    rec(id + ' 새 파일 1번 누름: 90,000원으로 계산 · 정상 완료 · 어느 파일인지 남음', !b1.e && /정상 완료/.test(b1.all) && /「아고다_새\.xlsx」 내용으로 계산했습니다/.test(b1.all) && !/190,000원/.test(b1.all) && /저장됨/.test(b1.s), b1.st + ' | ' + b1.s);
    await put(u, fn, [old, neu]); await pg.click('.fp-b:has-text("아고다_옛")'); await pg.waitForTimeout(600); const b2 = await see();
    rec(id + ' 옛 파일을 고르면 불일치이고 따로 저장됨(앞 결과와 같은 것으로 보지 않음)', !/✓ 정상 완료/.test(b2.st) && /10,000원/.test(b2.all) && !/이미 저장된/.test(b2.s), b2.st + ' | ' + b2.s);
    const c1 = await put(u, fn, [unk]); rec(id + ' 모르는 상태: 이름 · 줄 번호가 보이고 정상 완료 · 일치 아님', /모르는 상태 「승인 대기」 1건\(2째 줄\)/.test(c1.all) && /취소인지 확인하기/.test(c1.st) && !/✓ 일치|정상 완료(?!가)|틀린 줄이 없습니다/.test(c1.all), c1.st); await pg.screenshot({ path: path.join(W, 'shots', `settle-unk-${k}.png`) }).catch(() => {});
    await pg.evaluate(() => localStorage.setItem('opsSettleLocal:v1', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('opsSettleLocal:v1') || '{}'), { notes: [] })))); const h = await pg.$$eval('[data-say]', x => x.every(b => b.offsetHeight >= 44));
    await pg.click('button[data-say="ok"]'); await pg.waitForTimeout(600); const c2 = await see(), nt = await pg.evaluate(() => JSON.parse(localStorage.getItem('opsSettleLocal:v1')).notes); await pg.screenshot({ path: path.join(W, 'shots', `settle-say-${k}.png`) }).catch(() => {});
    rec(id + ' [취소 아님] 1번 → 정상 완료 · 누가 · 감사 기록', h && /정상 완료/.test(c2.st) && /「승인 대기」 1건을 취소 아님으로 봄 · 시험/.test(c2.all) && nt.length === 1 && nt[0].act === 'settle_status' && nt[0].p.fmt === 'ok' && nt[0].p.target === '승인 대기' && !/이미 저장된/.test(c2.s), c2.st + ' | ' + JSON.stringify(nt));
    const m1 = await put(u, fn, [unk]); rec(id + ' 같은 글자는 다시 묻지 않음(이 기기에 기억) · 화면에 보임', /정상 완료/.test(m1.st) && /이 기기에 기억해 둔 답/.test(m1.all) && /기억해 둔 답 1건 사용/.test(m1.all) && /이미 저장된/.test(m1.s), m1.st + ' | ' + m1.s);
    await pg.click('button[data-say=""]'); await pg.waitForTimeout(600); await pg.click('button[data-say="cxl"]'); await pg.waitForTimeout(600); const c3 = await see(); rec(id + ' [다시 정하기] → [취소]: 취소로 계산(정상 완료 아님)', !/✓ 정상 완료/.test(c3.st) && /1건을 취소로 봄/.test(c3.all), c3.st); await pg.click('button[data-say=""]'); await pg.waitForTimeout(500); const m2 = await put(u, fn, [unk]); rec(id + ' [다시 정하기] 뒤에는 다시 물음', /취소인지 확인하기/.test(m2.st), m2.st);
  }
  rec('화면 오류 없음', !log.length, log.slice(0, 2).join(' | ') || '0');
  await b.close(); const n = R.filter(x => !x).length; console.log(n ? `errors ${n}` : 'ALL PASS'); process.exit(n ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + e.message); process.exit(1); });
