// 단순 화면(룸메이드 · 시설 직원)의 [알림 받기](2026-12-24 시험 운영 준비 점검 — 머리줄이 없어 「잠금 화면 알림」 창을 열 길이 없던 것)
//   ① 두 직급 × 휴대폰 360 · 390 × 한/영: 맨 아래 단추가 보이고 누르면 창이 열림 · 44px · 옆 넘침 0 · 로그아웃은 맨 아래 줄 그대로 · 영어 화면에 한글 0
//   ② 꺼져 있을 때만 목록 위 한 줄 + 단추 → 켜면 사라짐 · 이미 켜진 기기 = 처음부터 없음 · 아직 모를 때 = 없음(깜빡임 방지)
//   ③ 아이폰(홈 화면 추가 전) = 한 줄 있고 창은 3단계 안내 · 공용 계정 = 단추 · 한 줄 없음 · 창에 옛 안내("지금은 [알림 시험]만") 없음
//   브라우저 알림 · 푸시 서버는 흉내(밖으로 보내지 않음). 실제 잠금 화면은 대표 확인 목록
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 260)}`); };
const SHOT = process.env.SHOT || '';
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1', AND = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36';
async function boot(b, o) {
  const { ctx, page, log } = await open(b, { role: o.dept === 'FM' ? 'fm' : 'hk', mobile: true, time: '2026-12-02T10:00:00+09:00' });
  await page.setViewportSize({ width: o.w || 390, height: 844 });
  await page.evaluate(([o, ua]) => {
    const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: 'u-c', name: '박하나', active: true, departments: { code: o.dept } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
    window.OPS.SB = { from: () => q, rpc: async n => (n === 'push_my_subs' ? { data: { subs: window.__sub ? [{ id: 1, device: '안드로이드 · 크롬', on: true }] : [], sent7: 0, opened7: 0 } } : { data: null }),
      functions: { invoke: async (n, { body }) => (body.act === 'key' ? { data: { pub: 'B' + 'A'.repeat(86) } } : { data: { devices: 1, sent: 1 } }) } };
    window.OPS.Auth = { kind: o.shared ? 'legacy' : 'personal', dept: o.dept, role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], uid: 'u-c', name: '박하나', title: o.dept === 'HK' ? '룸메이드' : '', homeB: 'main', lock() {} };
    const n = document.getElementById('myName'); if (n) n.value = '박하나';
    Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => ua });
    const sub = { endpoint: 'https://push.example.test/f', options: { applicationServerKey: new Uint8Array(65).buffer }, toJSON: () => ({ endpoint: 'https://push.example.test/f', keys: { p256dh: 'P'.repeat(87), auth: 'A'.repeat(22) } }), unsubscribe: async () => { window.__sub = null; return true; } };
    let perm = o.on ? 'granted' : 'default'; window.__sub = o.on ? sub : null;
    window.Notification = { get permission() { return perm; }, requestPermission: async () => (perm = 'granted') }; window.PushManager = function () {};
    const reg = { pushManager: { getSubscription: async () => { if (window.__slow) await new Promise(z => window.__go = z); return window.__sub; }, subscribe: async () => (window.__sub = sub) } };
    window.__slow = !!o.slow;
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: async () => reg, ready: Promise.resolve(reg), getRegistration: async () => reg, addEventListener: () => {} } });
  }, [o, o.ios ? IOS : AND]);
  await page.addScriptTag({ url: 'http://127.0.0.1:8765/web/push.js' });   // 시험 페이지(local.html)는 앱 파일만 싣는다
  await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; const d = document.getElementById('dlg'); if (d && d.open) d.close(); window.OPS_PUSH.mount(); });
  if (!o.shared) await page.waitForSelector('#fsView');   /* 공용 계정은 단순 화면이 아니라 전체 화면 */ await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); if (o.en) await page.evaluate(() => document.querySelector('#fsView [data-fslang]').click());
  await page.waitForTimeout(700); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150);
  return { ctx, page, log };
}
const look = page => page.evaluate(() => {
  const vis = e => !!e && e.getClientRects().length > 0, h = e => (e ? Math.round(e.getBoundingClientRect().height) : 0), v = document.getElementById('fsView');
  const bot = v && v.querySelector('.fspush [data-fspush]'), top = v && v.querySelector('.fspoff'), tb = top && top.querySelector('button'), out = v && v.querySelector('[data-fslogout]');
  return { fs: document.body.classList.contains('fsimple') && !!v, bot: vis(bot), bt: bot ? bot.textContent.trim() : '', bh: h(bot), top: vis(top), tt: top ? top.innerText.replace(/\s+/g, ' ') : '', th: h(tb), over: document.documentElement.scrollWidth - innerWidth,
    cut: tb ? tb.scrollWidth - tb.clientWidth : 0, outLast: vis(out) && (!bot || out.getBoundingClientRect().top >= bot.getBoundingClientRect().bottom - 1) && out.parentElement.className === 'fsout' };
});
const panel = page => page.evaluate(() => { const p = document.getElementById('pushPanel'); return { open: !!p && !p.hidden, t: p ? p.innerText.replace(/\s+/g, ' ') : '', over: p ? p.scrollWidth - p.clientWidth : 0 }; });
(async () => {
  const b = await chromium.launch(); const errs = [];
  const run = async (o, f) => { const x = await boot(b, o); try { await f(x.page); } finally { errs.push(...x.log.filter(l => /pageerror/.test(l))); await x.ctx.close(); } };
  const J = [];
  for (const dept of ['HK', 'FM']) for (const w of [360, 390]) for (const en of [false, true]) J.push(() => run({ dept, w, en }, async page => {
    const n = `${dept === 'HK' ? '룸메이드' : '시설 직원'} ${w} ${en ? '영어' : '한국어'}`, v = await look(page);
    rec(`① ${n}: 맨 아래 단추 · 위 한 줄 · 44px · 넘침 0 · 로그아웃 자리`, v.fs && v.bot && v.top && v.bt === (en ? 'Turn on alerts' : '알림 받기') && v.bh >= 44 && v.th >= 44 && v.over <= 0 && v.cut <= 0 && v.outLast, JSON.stringify(v));
    if (SHOT) { await page.addStyleTag({ content: '#conn,#fsView [data-ver],.fsver{display:none!important}' }); await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: `${SHOT}/fspush-${dept}-${w}${en ? '-en' : ''}.png` });
      await page.evaluate(() => scrollTo(0, 99999)); await page.screenshot({ path: `${SHOT}/fspush-${dept}-${w}${en ? '-en' : ''}-end.png` }); }
    await page.click('#fsView .fspush [data-fspush]'); await page.waitForTimeout(300); let p = await panel(page);
    rec(`① ${n}: 누르면 「잠금 화면 알림」 창 · [알림 받기]${en ? ' · 한글 0' : ''}`, p.open && p.over <= 0 && await page.locator('#pushPanel [data-ps=on]').count() === 1 && (en ? !/[가-힣]/.test(p.t) : /나를 부른 글/.test(p.t)) && !/시험\]만/.test(p.t), p.t);
    if (SHOT && w === 390) await page.screenshot({ path: `${SHOT}/fspush-${dept}-panel${en ? '-en' : ''}.png` });
    await page.click('#pushPanel [data-ps=on]'); await page.waitForTimeout(400); p = await panel(page);
    await page.click('#pushPanel [data-ps=test]'); await page.waitForTimeout(300); const t = (await panel(page)).t;
    await page.click('#pushPanel [data-ps=close]'); await page.waitForTimeout(200); const z = await look(page);
    rec(`② ${n}: 켜면 위 한 줄이 사라짐 · 맨 아래 단추는 남음${en ? ' · 창 한글 0' : ''}`, !z.top && z.bot && (!en || !/[가-힣]/.test(p.t + t)), JSON.stringify(z) + (en ? p.t + t : ''));
  }));
  J.push(() => run({ dept: 'HK', on: true }, async page => { const v = await look(page); rec('② 이미 켜진 기기: 한 줄 없음 · 단추 있음', !v.top && v.bot, JSON.stringify(v)); }));
  J.push(() => run({ dept: 'HK', slow: true }, async page => { const v = await look(page); await page.evaluate(() => { window.__slow = false; window.__go(); }); await page.waitForTimeout(300); const z = await look(page); rec('② 상태를 아직 모를 때 한 줄 없음 → 꺼짐이 확인되면 보임', !v.top && v.bot && z.top, v.top + ' → ' + z.top); }));
  J.push(() => run({ dept: 'HK', ios: true }, async page => { const v = await look(page); await page.click('#fsView .fspoff [data-fspush]'); await page.waitForTimeout(300); const p = await panel(page); rec('③ 아이폰(홈 화면 추가 전): 한 줄 → 창에 3단계 안내, 받기 단추 없음', v.top && /공유/.test(p.t) && /홈 화면에 추가/.test(p.t) && await page.locator('#pushPanel [data-ps=on]').count() === 0, p.t); }));
  J.push(() => run({ dept: 'HK', ios: true, en: true }, async page => { await page.click('#fsView .fspoff [data-fspush]'); await page.waitForTimeout(300); const p = await panel(page); rec('③ 아이폰 영어: 안내에 한글 0', !/[가-힣]/.test(p.t), p.t); }));
  J.push(() => run({ dept: 'HK', shared: true }, async page => { const v = await look(page); rec('③ 공용 계정: 단추 · 한 줄 없음', !v.bot && !v.top, JSON.stringify(v)); }));
  while (J.length) await Promise.all(J.splice(0, 4).map(f => f().catch(e => rec('시험 오류', false, e.message))));
  rec('화면 오류 0', !errs.length, errs.join(' | '));
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f})` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
