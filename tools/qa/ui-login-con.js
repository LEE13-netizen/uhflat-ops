// 2026-12-18 대표 결정 280 = A 운영 콘솔: 로그인 왼쪽 판 접속 기록이 실제 상태만 보이는지
//   서버 응답 → SYS CONNECTED · 01 연결 ✓, 부서 고르면 AUTH "프론트 · 이름 · PIN n/6", 연동 · 객실 줄은 로그인 전 "—",
//   서버 응답 없음 → OFFLINE · 01 연결 빨강, 움직임 줄이기면 커서 깜빡임 없음
const fs = require('fs'); const { chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const STUB = eval(fs.readFileSync(__dirname + '/ui-login-v3.js', 'utf8').match(/const STUB = (`[\s\S]*?`);/)[1]);
async function gate(b, { up = true, motion = 'no-preference' } = {}) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', reducedMotion: motion });
  await ctx.route('https://cdn.jsdelivr.net/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: STUB }));
  await ctx.route('**/auth/v1/health', r => up ? r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }) : r.abort());
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('http://127.0.0.1:8765/gate.html'); await page.waitForTimeout(1200);
  return { ctx, page, errs };
}
const con = page => page.evaluate(() => { const c = document.querySelector('[data-gcon]'); if (!c) return null;
  const rows = [...c.querySelectorAll('.glog > div')].map(d => d.textContent.replace(/\s+/g, ' ').trim());
  const cur = c.querySelector('.gcur');
  return { steps: [...c.querySelectorAll('.gstep li')].map(l => l.className + ':' + l.textContent.trim()), rows, st: (c.querySelector('[data-gsys]') || {}).dataset?.st, anim: cur ? getComputedStyle(cur).animationName : '' }; });
(async () => {
  const b = await chromium.launch();
  { const { ctx, page, errs } = await gate(b);
    const a = await con(page);
    rec('서버 응답 → SYS CONNECTED · 01 연결 ✓ · AUTH 부서 선택 대기', a && a.st === 'ok' && /CONNECTED/.test(a.rows[0]) && /^done/.test(a.steps[0]) && /^now/.test(a.steps[1]) && /부서 선택 대기/.test(a.rows[2]), JSON.stringify(a));
    rec('로그인 전 연동 · 객실 줄은 값 없이 "—"(가짜 숫자 없음)', a && /LOAD/.test(a.rows[3]) && /—$/.test(a.rows[3]) && !/분 전/.test(a.rows.join(' ')), a ? a.rows[3] : '');
    await page.click('[data-gdept="FO"]'); await page.waitForTimeout(300);
    await page.fill('#gId', '홍길동'); for (const k of ['1', '2', '3']) await page.click(`[data-k="${k}"]`); await page.waitForTimeout(200);
    const b2 = await con(page);
    rec('부서 · 이름 · PIN 누르면 AUTH 줄이 그대로 따라감(프론트 · 홍길동 · PIN 3/6)', b2 && /프론트 · 홍길동 · PIN 3\/6/.test(b2.rows[2]), b2 ? b2.rows[2] : '');
    rec('깜빡이는 커서(움직임 허용)', b2 && b2.anim === 'gcur', b2 && b2.anim);
    rec('콘솔 오류 없음', !errs.length, errs.join(' | '));
    await ctx.close(); }
  { const { ctx, page } = await gate(b, { up: false, motion: 'reduce' });
    await page.waitForTimeout(800); const a = await con(page);
    rec('서버 응답 없음 → OFFLINE · 01 연결 빨강(err)', a && a.st === 'down' && /OFFLINE/.test(a.rows[0]) && /^err/.test(a.steps[0]), a ? a.rows[0] + ' / ' + a.steps[0] : '');
    rec('움직임 줄이기 → 커서 깜빡임 없음', a && a.anim !== 'gcur', a && a.anim);
    await ctx.close(); }
  await b.close();
  console.log(R.every(Boolean) ? '결과: 통과' : '결과: 실패'); process.exit(R.every(Boolean) ? 0 : 1);
})();
