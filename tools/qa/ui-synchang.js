// 화면만 멈춘 것을 "예약표 자동 반영 멈춤"으로 잘못 보이던 문제(2026-12-27 대표 "화면에 8시에 멈췄다고 나와서 매니저들이 사용을 안했다고해") — js/app.js loadSync · resvLine · syncLine0
//   서버는 계속 반영하고 있는데(last_ok_at = 늘 5분 전) 이 화면의 요청만 끝나지 않거나, 탭이 숨었다 돌아온 경우. 어느 때도 "멈춤"이라고 하면 안 된다.
//   ① 요청이 끝나지 않음 → 돌아오면 저절로 회복 ② 망 끊김(오류로 돌아옴) ③ 탭이 40분 숨었다 돌아옴 ④ 아무것도 누르지 않아도 1분마다 새로 읽음 ⑤ 정말 멈춘 때는 그대로 경고 ⑥ 청소표 줄도 같게
const { chromium } = require('playwright'); const fs = require('fs'); const S = process.env.S;
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const D = '2026-12-02', URL = 'http://127.0.0.1:8765/local.html', NOW = Date.parse(`${D}T19:20:00+09:00`), MIN = 60000;
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 330)}`); };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await ctx.addInitScript(s => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); localStorage.setItem('opsFrameUi:theme', 'day'); localStorage.setItem('opsFrameUi:staffTestHead', '1'); } catch (e) {} if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); }, seed);
  const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => d.accept());
  await p.clock.install({ time: new Date(NOW) }); await p.goto(URL + '#mg'); await p.waitForTimeout(500);
  const k = p.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await k.count()) await k.click(); await p.waitForTimeout(600);
  // 가짜 서버: mode ok = 두 줄 모두 5분 전 성공(stop이면 그 시각 그대로) · hang = 답이 오지 않음 · net = 망 끊김(supabase-js는 던지지 않고 error로 돌려줌)
  const fakeOn = () => p.evaluate(() => {
    window.__m = { mode: 'ok', n: 0, okAt: null };
    const ans = src => { const m = window.__m; m.n++;
      if (m.mode === 'hang') return new Promise(() => {});
      if (m.mode === 'net') return Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch', code: '', details: '', hint: '' } });
      const at = new Date(m.okAt || Date.now() - 5 * 60000).toISOString(); return Promise.resolve({ data: src === 'resv' ? { last_ok_at: at, fail_streak: 0, rooms_changed: 0, hold_at: null } : { last_ok_at: at, last_try_at: at, fail_streak: 0, rooms_changed: 0, sheet_date: '2026-12-02' }, error: null }); };
    window.OPS.SB = { from: t => ({ select: () => ({ eq: (c, v) => ({ maybeSingle: () => t === 'sync_state' ? ans(v) : Promise.resolve({ data: null, error: null }) }) }) }) };
  });
  await fakeOn();
  const mode = (m, x) => p.evaluate(([m, x]) => { Object.assign(window.__m, { mode: m, n: 0 }, x || {}); }, [m, x]);
  const go = async t => { await p.evaluate(t => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); const e = document.querySelector(`[data-tab="${t}"]`); if (e) e.click(); }, t); await p.waitForTimeout(150); };
  const step = async (min, t) => { await p.clock.fastForward(min * MIN); await p.waitForTimeout(80); if (t) await go(t); await p.waitForTimeout(120); };
  const look = () => p.evaluate(() => { const v = document.getElementById('view'), q = s => [...v.querySelectorAll(s)].map(e => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' | '); return { stop: /자동 반영 멈춤/.test(v.textContent) || document.getElementById('resvChip').dataset.k === 'stop', top: q('.resvtop'), age: document.getElementById('resvBtn').textContent /* 2026-12-27 지시 543: 판 위 줄 → 머리줄 칩 */, ct: q('#ctCard .ctsync'), btn: !!v.querySelector('[data-pgreload]') }; });
  const seen = []; const watch = async (n, t) => { for (let i = 0; i < n; i++) { await step(1, i % 5 === 4 ? t : ''); const L = await look(); seen.push(L); if (L.stop) return L; } return await look(); };

  await go('board'); await step(1.1, 'board'); let L = await look();
  rec('⓪ 정상: 경고 없음 · 칩 "예약표 5분 전"', !L.stop && !L.top && /^예약표 5분 전$/.test(L.age), JSON.stringify(L));
  // ① 요청이 끝나지 않음(노트북이 잠들었다 깸 · 망 바뀜) — 서버는 그동안에도 계속 반영
  await mode('hang'); L = await watch(45, 'board');
  rec('① 요청이 끝나지 않은 채 45분: "멈춤"이라고 하지 않음 · "이 화면이 새로 바뀌지 않고 있습니다" + [새로고침]', !L.stop && /이 화면이 새로 바뀌지 않고 있습니다/.test(L.top) && L.btn, JSON.stringify(L));
  await mode('ok'); await step(1.2); await step(0.5); L = await look();
  rec('①-2 연결이 돌아오면 아무것도 누르지 않아도 2분 안에 정상 줄', !L.stop && !L.top && /^예약표 [56]분 전$/.test(L.age), JSON.stringify(L));
  // ①-3 글을 쓰는 중에는 연결 글이 달라져도 화면을 다시 그리지 않고(한글 조합이 끊기지 않게), 쓰기를 멈춘 뒤에 바뀐다
  { await mode('hang'); await watch(45, 'board');
    await p.evaluate(() => { window.__t = setInterval(() => document.body.dispatchEvent(new Event('input', { bubbles: true })), 1000); }); await p.clock.runFor(1500); await mode('ok'); await p.clock.runFor(45000); await p.waitForTimeout(150); const a = await look(), n = await p.evaluate(() => window.__m.n);
    await p.evaluate(() => clearInterval(window.__t)); await p.clock.runFor(12000); await p.waitForTimeout(150); const z = await look();
    rec('①-3 글을 쓰는 동안은 다시 그리지 않음 → 멈추면 정상 줄로', n >= 2 && !!a.top && !z.top && !z.stop, JSON.stringify([n, a.top, z.top])); }
  // ② 망 끊김
  await mode('net'); seen.length = 0; L = await watch(45, 'board'); const net = L;
  await mode('ok'); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await p.waitForTimeout(400); L = await look();
  rec('② 망이 끊긴 45분: "멈춤" 아님 · 돌아오면(online) 바로 정상', !net.stop && /이 화면이 새로 바뀌지 않고/.test(net.top) && !L.stop && !L.top, JSON.stringify([net, L]));
  // ③ 탭이 40분 숨었다 돌아옴
  const hide = on => p.evaluate(on => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => on ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, on);
  await mode('ok'); await hide(true); await p.evaluate(() => { window.__m.n = 0; }); await step(40); const nH = await p.evaluate(() => window.__m.n);
  await mode('hang'); await hide(false); await p.waitForTimeout(150); await go('board'); const back = await look();
  await step(0.3); await mode('ok'); await step(0.5); L = await look();
  rec('③ 40분 숨은 탭으로 돌아온 순간: 옛 값으로 "멈춤"이라고 하지 않고 "연결을 다시 확인하는 중" → 곧 정상', !back.stop && /연결을 다시 확인하는 중/.test(back.top) && !L.stop && !L.top, JSON.stringify([back, L]));
  rec('③-2 숨은 동안에는 서버를 부르지 않음', nH === 0, nH);
  await hide(true); await step(40); await p.evaluate(() => { window.__m.n = 0; }); await hide(false); await p.waitForTimeout(300); const n1 = await p.evaluate(() => window.__m.n); L = await look();
  rec('③-3 돌아오면 누르지 않아도 바로 다시 읽음 · 정상 줄', n1 >= 2 && !L.stop && !L.top && /^예약표 5분 전$/.test(L.age), JSON.stringify([n1, L]));
  // ④ 아무것도 누르지 않은 현황판
  await p.evaluate(() => { window.__m.n = 0; window.__m.okAt = Date.now(); }); await step(1.05); await step(1.05); await step(1.05); await step(1.05); await step(1.05); const n5 = await p.evaluate(() => window.__m.n); L = await look();
  rec('④ 아무것도 누르지 않아도 1분마다 새로 읽고(5분에 8~12번 = 두 줄 × 4~6) 분 숫자도 바뀜', n5 >= 8 && n5 <= 12 && /^예약표 [45]분 전$/.test(L.age), JSON.stringify([n5, L.age]));
  // ⑤ 정말 멈춤: 방금 읽은 값이 오래됨
  await step(45, 'board'); await step(1.1); L = await look();
  rec('⑤ 정말 멈춘 때: 경고 그대로 + 날짜 · 시각 + "예약표를 직접 보고 계속 쓰셔도 됩니다"', L.stop && /마지막 성공 12\/2 \d\d:\d\d/.test(L.top) && /예약표를 직접 보고 계속 쓰셔도 됩니다/.test(L.top) && !L.btn, JSON.stringify(L));
  // ⑥ 청소표 줄(낮 14:00에 새로 연 화면): 09:20~11시 밖에서는 75분이 멈춤 기준
  await mode('ok', { okAt: null }); await p.clock.setSystemTime(new Date(`${D}T14:00:00+09:00`)); await p.reload(); await p.waitForTimeout(500);
  const k3 = p.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await k3.count()) await k3.click(); await p.waitForTimeout(500); await fakeOn(); await go('svc'); await step(1.1, 'svc'); const c0 = await look();
  await mode('hang'); for (let i = 0; i < 9; i++) await step(10, 'svc'); const c1 = await look();
  rec('⑥ 청소표 줄: 요청이 끝나지 않은 채 90분 → "청소표 자동 반영 멈춤"이 아니라 이 화면 이야기', /청소표 자동 반영/.test(c0.ct) && !/멈춤/.test(c1.ct + c1.top) && /확인하는 중|새로 바뀌지 않고/.test(c1.ct), JSON.stringify([c0.ct, c1.ct]));
  rec('⑦ 오류 없음', !errs.length, errs.slice(0, 2).join(' / '));
  await b.close(); console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1);
})();
