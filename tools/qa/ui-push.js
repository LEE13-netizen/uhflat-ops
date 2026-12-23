// 잠금 화면 알림(웹 푸시 0035, web/push.js) 화면 시험 — 브라우저 알림 · 푸시 서버는 흉내(가짜 구독 주소 · 가짜 키, 밖으로 보내지 않음)
//   ① 안드로이드처럼: [알림 받기] → 허용 → 서버에 구독 저장(push_subscribe) → [알림 시험] → "기기 1대 중 1대" → [이 기기 끄기]
//   ② 아이폰 사파리(홈 화면 추가 전): 3단계 안내만, 단추 없음 · ③ 공용 계정: 받을 수 없음 안내 · ④ 알림을 눌러 연 주소 ?push=42 → push_opened(42) · 주소에서 지움
//   ⑤ 휴대폰 폭 360: 옆으로 넘침 0 · 단추 44px 이상
// 이 시험이 보지 못하는 것: 실제 푸시 서버 · 실제 아이폰/안드로이드 잠금 화면(대표 확인 목록) · 서버 함수 push-send(Deno)
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:8765';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const HTML = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="stylesheet" href="/web/web.css"><link rel="stylesheet" href="/web/tokens.css"></head><body><div class="me"><button id="lockBtn">로그아웃</button></div>
<script src="/web/push.js"></script></body></html>`;
function stub(opt) {
  return (o => {
    window.__calls = [];
    window.OPS_CONFIG = { env: 'staging' };
    window.OPS = { Auth: o.shared ? { kind: 'legacy', dept: 'FO' } : { kind: 'personal', uid: 'u1', name: '시험프론트' },
      SB: { rpc: async (n, a) => { window.__calls.push([n, a]); return n === 'push_my_subs' ? { data: { subs: window.__sub ? [{ id: 1, device: '안드로이드 · 크롬', on: true }] : [], sent7: 0, opened7: 0 } } : { data: null }; },
        functions: { invoke: async (n, { body }) => { window.__calls.push([n, body.act]); return body.act === 'key' ? { data: { pub: 'B' + 'A'.repeat(86) } } : { data: { devices: 1, sent: 1, gone: 0, fail: 0 } }; } } } };
    if (o.ua) Object.defineProperty(navigator, 'userAgent', { get: () => o.ua });
    if (o.noPush) return;
    let perm = 'default';
    window.Notification = { get permission() { return perm; }, requestPermission: async () => (perm = 'granted') };
    window.PushManager = function () {};
    const sub = { endpoint: 'https://push.example.test/fake1', options: { applicationServerKey: new Uint8Array(65).buffer },
      toJSON: () => ({ endpoint: 'https://push.example.test/fake1', keys: { p256dh: 'P'.repeat(87), auth: 'A'.repeat(22) } }), unsubscribe: async () => { window.__sub = null; return true; } };
    const reg = { pushManager: { getSubscription: async () => window.__sub || null, subscribe: async () => (window.__sub = sub) } };
    Object.defineProperty(navigator, 'serviceWorker', { value: { register: async u => { window.__calls.push(['register', u]); window.__reg = reg; return reg; }, ready: Promise.resolve(reg), getRegistration: async () => window.__reg || null, addEventListener: () => {} } });
  })(opt);
}
async function page(b, opt, url) {
  const ctx = await b.newContext({ viewport: opt.mobile ? { width: 360, height: 760 } : { width: 1280, height: 800 } });
  await ctx.route(BASE + '/push-test.html*', r => r.fulfill({ contentType: 'text/html', body: HTML }));
  await ctx.addInitScript(stub, opt);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/push-test.html' + (url || ''));
  await p.evaluate(() => window.OPS_PUSH.mount()); await p.waitForTimeout(100);
  return { ctx, p, errs };
}
const txt = p => p.evaluate(() => (document.getElementById('pushPanel') || {}).innerText || '');
const calls = p => p.evaluate(() => window.__calls.map(c => c[0] + (typeof c[1] === 'string' ? ':' + c[1] : '')).join(','));
(async () => {
  const b = await chromium.launch();
  { const { ctx, p, errs } = await page(b, {});
    rec('① 내 계정에 "잠금 화면 알림" 단추', await p.locator('#pushBtn').count() === 1, '');
    await p.click('#pushBtn'); await p.waitForTimeout(200);
    let t = await txt(p);
    rec('① 처음: "아직 알림을 받지 않습니다" + [알림 받기] 하나', /아직 알림을 받지 않습니다/.test(t) && await p.locator('[data-ps=on]').count() === 1 && await p.locator('[data-ps=test]').count() === 0, t);
    await p.click('[data-ps=on]'); await p.waitForTimeout(300); t = await txt(p);
    const c = await calls(p), sv = await p.evaluate(() => (window.__calls.find(x => x[0] === 'push_subscribe') || [])[1]);
    rec('① [알림 받기] → 서비스 워커 등록(env 유지) · 서버 키 · push_subscribe 저장', /register/.test(c) && /push-send:key/.test(c) && sv && sv.p_endpoint === 'https://push.example.test/fake1' && sv.p_device, c + ' ' + JSON.stringify(sv));
    rec('① 등록 주소에 시험 환경 env=staging', await p.evaluate(() => (window.__calls.find(x => x[0] === 'register') || [])[1]) === 'sw.js?env=staging', '');
    rec("① 저장 뒤 한 줄 + 다음 → [알림 시험] 단추", /이 기기로 알림을 받습니다/.test(t) && /다음 → \[알림 시험\]/.test(t) && await p.locator('[data-ps=test]').count() === 1, t);
    await p.click('[data-ps=test]'); await p.waitForTimeout(300); t = await txt(p);
    rec('① [알림 시험] → "기기 1대 중 1대" 결과', /기기 1대 중 1대/.test(t) && /push-send:test/.test(await calls(p)), t);
    await p.click('[data-ps=off]'); await p.waitForTimeout(300); t = await txt(p);
    rec('① [이 기기 끄기] → push_unsubscribe · 다시 [알림 받기]', /push_unsubscribe/.test(await calls(p)) && await p.locator('[data-ps=on]').count() === 1, t);
    rec('① 화면 오류 0', !errs.length, errs.join(' | '));
    await ctx.close(); }
  { const { ctx, p } = await page(b, { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1', mobile: true });
    await p.click('#pushBtn'); await p.waitForTimeout(200); const t = await txt(p);
    rec('② 아이폰(홈 화면 추가 전): 3단계 안내 · 받기 단추 없음', /홈 화면에 추가/.test(t) && /공유/.test(t) && await p.locator('[data-ps=on]').count() === 0, t);
    await ctx.close(); }
  { const { ctx, p } = await page(b, { shared: true });
    await p.click('#pushBtn'); await p.waitForTimeout(200); const t = await txt(p);
    rec('③ 공용 계정: 받을 수 없음 · 단추 없음', /공용 계정으로는 알림을 받을 수 없습니다/.test(t) && await p.locator('[data-ps=on]').count() === 0, t);
    await ctx.close(); }
  { const { ctx, p } = await page(b, {}, '?env=staging&push=42');
    const op = await p.evaluate(() => (window.__calls.find(x => x[0] === 'push_opened') || [])[1]), u = p.url();
    rec('④ 알림을 눌러 연 주소 ?push=42 → push_opened(42) · 주소에서 push 지움(env 남음)', op && op.p_id === 42 && !/push=/.test(u) && /env=staging/.test(u), JSON.stringify(op) + ' ' + u);
    await ctx.close(); }
  // ⑥ 나갈 때 · 다시 들어올 때(2026-12-23): [로그아웃] = 이 기기 알림 끔 · 자동 잠금 = PC만 끔 · 같은 사람은 다시 켜짐 · 다른 사람은 앞사람 것을 풀기만
  for (const c of [{ n: 'PC [로그아웃]', o: {}, auto: false, off: true }, { n: 'PC 자동 잠금', o: {}, auto: true, off: true },
    { n: '휴대폰 [로그아웃]', o: { ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile', mobile: true }, auto: false, off: true }, { n: '휴대폰 자동 잠금', o: { ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile', mobile: true }, auto: true, off: false }]) {
    const { ctx, p, errs } = await page(b, c.o);
    await p.click('#pushBtn'); await p.waitForTimeout(150); await p.click('[data-ps=on]'); await p.waitForTimeout(250);
    const r = await p.evaluate(async a => { window.__calls.length = 0; await window.OPS_PUSH.leave(a); return { sub: !!window.__sub, un: window.__calls.filter(x => x[0] === 'push_unsubscribe').length }; }, c.auto);
    rec(`⑥ ${c.n} → 알림 ${c.off ? '꺼짐(브라우저 · 서버)' : '그대로'}`, r.sub === !c.off && r.un === (c.off ? 1 : 0), JSON.stringify(r));
    const back = await p.evaluate(async who => { window.__calls.length = 0; window.OPS.Auth.uid = who; document.getElementById('pushBtn').remove(); window.OPS_PUSH.mount(); await new Promise(z => setTimeout(z, 3300)); return { sub: !!window.__sub, save: window.__calls.filter(x => x[0] === 'push_subscribe').length }; }, 'u1');
    rec('⑥ 같은 사람이 다시 로그인 → 누르지 않아도 알림 켜짐', back.sub && back.save >= 1, JSON.stringify(back));
    const oth = await p.evaluate(async () => { window.__calls.length = 0; window.OPS.Auth.uid = 'u2'; document.getElementById('pushBtn').remove(); window.OPS_PUSH.mount(); await new Promise(z => setTimeout(z, 3300)); return { sub: !!window.__sub, save: window.__calls.filter(x => x[0] === 'push_subscribe').length }; });
    rec('⑥ 다른 사람이 로그인 → 앞사람 알림 풀림 · 이 사람 것으로 저장하지 않음', !oth.sub && oth.save === 0 && !errs.length, JSON.stringify(oth) + errs.join('|'));
    await ctx.close(); }
  { const { ctx, p } = await page(b, { mobile: true });
    await p.click('#pushBtn'); await p.waitForTimeout(200);
    const m = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h: Math.round(document.querySelector('[data-ps=on]').getBoundingClientRect().height) }));
    rec('⑤ 휴대폰 360: 옆 넘침 0 · [알림 받기] 44px 이상', m.over <= 0 && m.h >= 44, JSON.stringify(m));
    await ctx.close(); }
  await b.close();
  const f = R.filter(x => !x).length; console.log(f ? `SOME FAIL (${f})` : 'ALL PASS'); process.exit(f ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
