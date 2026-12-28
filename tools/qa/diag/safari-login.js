// qa:skip 진단 전용(합치지 않음): Safari 엔진에서 "2시간 안 쓴 창 다시 열기"가 멈추는 곳 찾기. run-all이 ui-auth-tab 자리에서 부른다(인자 = supabase.js)
const { chromium } = require('playwright'), fs = require('fs'); const LIB = fs.readFileSync(process.argv[2], 'utf8'), URL0 = process.env.GATE_URL;
const T00 = Date.now(), say = (...a) => console.log('[D] ' + String(Date.now() - T00).padStart(6) + ' ' + a.join(' '));
const cap = (pr, ms) => Promise.race([pr.then(v => ({ v }), e => ({ e: String(e.message || e).split('\n')[0] })), new Promise(r => setTimeout(() => r({ hang: ms }), ms))]);
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), UID = '11111111-1111-1111-1111-111111111111';
const jwt = () => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: UID, exp: Math.floor(Date.now() / 1000) + 3600, role: 'authenticated', aud: 'authenticated' }) + '.sig';
const USER = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'qa@staff.uhc.internal', app_metadata: { kind: 'staff' }, user_metadata: {} };
const PROF = { user_id: UID, login_id: 'qa', name: '시험', title: '', role: 'staff', active: true, must_change_pin: false, dept_id: 1, departments: { code: 'FO', name: '프론트' } };
const H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
const SB = /(jsdelivr\.net\/npm\/@supabase|web\/vendor\/supabase-js-)/;
async function mk(b) {
  const c = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: 'ko-KR' });
  await c.route(SB, r => r.fulfill({ status: 200, contentType: 'application/javascript', body: LIB }));
  await c.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await c.route(/supabase\.co\//, r => { const u = r.request().url(), m = r.request().method(), j = o => r.fulfill({ status: 200, contentType: 'application/json', headers: H, body: JSON.stringify(o) });
    if (m === 'OPTIONS') return j({}); if (/auth\/v1\/user/.test(u)) return j(USER); if (/auth\/v1\/logout/.test(u)) return r.fulfill({ status: 204, headers: H, body: '' });
    if (/auth\/v1\/token/.test(u)) return j({ access_token: jwt(), refresh_token: 'r2', token_type: 'bearer', expires_in: 3600, user: USER });
    if (/ops_login_cfg/.test(u)) return j({ legacy: false, signup: true }); if (/rest\/v1\/profiles/.test(u)) return j(/user_id=eq/.test(u) ? [PROF] : []); if (/rest\/v1\//.test(u)) return m === 'POST' ? r.fulfill({ status: 201, headers: H, body: '' }) : j([]); return r.abort(); });
  return c;
}
const st = () => { const g = document.getElementById('gate'); return { rs: document.readyState, gate: g ? !g.hidden : null, cls: g && g.className, txt: g && g.innerText.replace(/\s+/g, ' ').slice(0, 60), name: window.name, ss: Object.keys(sessionStorage).filter(k => k.startsWith('ops-')) }; };
const SES = () => JSON.stringify({ access_token: jwt(), refresh_token: 'old', expires_at: Math.floor(Date.now() / 1000) + 3600, expires_in: 3600, token_type: 'bearer', user: USER });
const watch = (p, tag, n) => { p.on('framenavigated', f => { if (f === p.mainFrame()) { n.nav++; if (n.nav < 12) say(tag, 'navigated', n.nav); } }); p.on('load', () => { n.load++; if (n.load < 12) say(tag, 'load', n.load); }); p.on('pageerror', e => say(tag, 'pageerror', e.message.slice(0, 160))); p.on('crash', () => say(tag, 'CRASH')); p.on('requestfailed', r => { if (n.nav < 12) say(tag, 'reqfail', r.url().slice(-70), (r.failure() || {}).errorText); }); };
const BT = []; require('http').createServer((q, r) => { const o = Object.fromEntries(new URL(q.url, 'http://x').searchParams); o.at = Date.now(); BT.push(o); r.writeHead(204, { 'access-control-allow-origin': '*' }); r.end(); }).listen(8799);
(async () => {
  const b = await chromium.launch(); say('engine', b.version());
  for (const how of ['name', 'name2', 'seed', 'name', 'seed']) {   // name = 정식 시험의 방법(window.name) · seed = 오래된 로그인을 처음부터 넣고 엶 · plain-reload = 오래되지 않은 창 새로고침 · lock = 업무 화면에서 잠금
    const tag = how, n = { nav: 0, load: 0, id: Math.random().toString(36).slice(2, 6) }, c = await mk(b); const s = SES();
    await c.addInitScript(([k, v, old]) => { if (!sessionStorage.getItem('__s')) { sessionStorage.setItem('__s', '1'); sessionStorage.setItem(k, v); sessionStorage.setItem('ops-last-staging', String(Date.now() - old)); } }, ['ops-auth-staging', s, how === 'seed' ? 2 * 3600e3 : 1000]);
    const run = tag + n.id; await c.addInitScript(run => { const id = Math.random().toString(36).slice(2, 7); setInterval(() => { const g = document.getElementById('gate'); new Image().src = 'http://127.0.0.1:8799/?run=' + run + '&id=' + id + '&login=' + (g && !g.hidden && g.querySelector('[data-gdept]') ? 1 : 0) + '&r=' + Math.random(); }, 300); }, run);
    const p = await c.newPage(); watch(p, tag, n);
    say(tag, 'goto', JSON.stringify(await cap(p.goto(URL0 + '?env=staging').then(() => 1), 20000)));
    await new Promise(r => setTimeout(r, 2500)); if (how !== 'seed') { await cap(p.click('.gpl-c', { timeout: 4000 }), 5000); await cap(p.click('#gPlGo', { timeout: 4000 }), 5000); await new Promise(r => setTimeout(r, 9000)); }
    let p2 = null; if (how === 'name2') { p2 = await c.newPage(); await cap(p2.goto(URL0), 9000); await new Promise(r => setTimeout(r, 1500)); }   // 정식 시험처럼 두 번째 창이 앞에 떠 있는 상태
    say(tag, 'opened', JSON.stringify(await cap(p.evaluate(st), 5000)));
    if (/^name/.test(how)) {
      await c.addInitScript(() => { if (window.name === 'stale') { window.name = ''; sessionStorage.setItem('ops-last-staging', String(Date.now() - 2 * 3600e3)); } });
      await cap(p.evaluate(() => { window.name = 'stale'; }), 5000);
    }
    if (how === 'lock') say(tag, 'lock', JSON.stringify(await cap(p.evaluate(() => { const l = document.getElementById('lockBtn'); if (l) l.click(); return !!l; }), 5000)));
    else if (how !== 'seed') say(tag, 'reload', JSON.stringify(await cap(p.reload().then(() => 1), 20000)));
    for (const w of [500, 1500, 2500]) { await new Promise(r => setTimeout(r, w)); const r = await cap(p.evaluate(st), 5000); say(tag, 'state', JSON.stringify(r)); }
    const tq = Date.now(), last = await cap(p.evaluate(st), 5000), ok = last.v && last.v.gate === (how !== 'plain-reload'); console.log(`[${ok ? 'PASS' : 'FAIL'}] D-${how} — 도구 읽기 ${last.hang ? '멈춤' : '됨'} · 그 순간 화면이 스스로 보낸 알림 ${BT.filter(x => x.run === run && x.at >= tq - 3000).length}개(로그인 화면 ${BT.filter(x => x.run === run && x.at >= tq - 3000 && x.login === '1').length}) · nav ${n.nav} load ${n.load} ${JSON.stringify(last)}`);
    await cap(c.close(), 5000);
  }
  await cap(b.close(), 5000); process.exit(0);
})().catch(e => { console.log('ERR ' + e.message); process.exit(1); });
