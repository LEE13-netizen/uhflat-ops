// 재검수 B4 · B3(2026-12-23)
//   B4: 새로고침하면 보던 화면 그대로(전에는 채팅에 붙는 순간 배치도 · 청소표 · 처리 대기가 커맨드 센터로 바뀜) · 처음 들어오면 첫 화면(결정 295 · 308 · 320) · 잠갔다 들어온 사람은 자기 첫 화면(ERR-068)
//   B3: 적는 칸(글자 칸 · 고르기 칸 · 여러 줄) 테두리가 칸 바탕 · 바깥 바탕과 3:1 이상(다크 · 주간, 앱 + 정산)
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const P = (dept, x) => Object.assign({ dept, role: 'staff', allowed: [dept] }, x || {});
const WHO = { fo: ['프론트', P('FO')], hk: ['키핑 부서장', P('HK', { head: true, homeB: 'main', hbKnown: true })], fm: ['시설 부서장', P('FM', { head: true })], mg: ['OWNER', P('MG', { role: 'owner', owner: true, allowed: ['FO', 'HK', 'FM', 'MG'] })] };
// 채팅 서버에 붙은 것처럼(로그인 뒤 잠시 있다가 붙는 실제 순서 그대로: 앱이 먼저 그려지고 → chat.js가 알림)
async function attach(page, auth) {
  await page.evaluate(auth => { OPS.Auth = Object.assign({ kind: 'personal', uid: 'u-me', name: '시험직원', owner: false, head: false, lead: false }, auth);
    const data = t => t === 'ops_docs' ? [{ data: (JSON.parse(localStorage.getItem('opsFrame:v1:property') || '{}')).main || {} }] : t === 'chat_reads' ? [{ last_id: 0 }] : [];
    const q = t => { const p = new Proxy(function () {}, { get: (_, k) => k === 'then' ? (a, c) => Promise.resolve({ data: data(t), error: null }).then(a, c) : k === 'maybeSingle' || k === 'single' ? () => Promise.resolve({ data: data(t)[0] || null, error: null }) : () => p }); return p; };
    OPS.SB = { from: q, rpc: async () => ({ data: null, error: { code: 'x', message: 'no' } }), channel() { const c = { on: () => c, subscribe(cb) { setTimeout(() => cb && cb('SUBSCRIBED'), 0); return c; } }; return c; }, removeChannel() {} }; }, auth);
  if (!(await page.evaluate(() => !!window.OPS_CHAT))) for (const f of ['js/chatparse.js', 'web/chat-data.js', 'web/chat.js']) await page.addScriptTag({ url: 'http://127.0.0.1:8765/' + f });
  await page.evaluate(() => OPS_CHAT.mount()); await page.waitForFunction(() => OPS.Chat && OPS.Chat.state && OPS.Chat.state().on, null, { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(500);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
}
const at = page => page.evaluate(() => JSON.parse(sessionStorage.getItem('ops.view') || '{}').t || '');
const tap = async (page, t) => { await page.evaluate(t => { const q = t => document.querySelector(`[data-tab="${t}"]`); if (t === 'board') window.__qaBoard(); else (q(t) || q('board') || q('svc')).click(); }, t); await page.waitForTimeout(400); };
const again = async (page, auth) => { await page.reload(); await page.waitForTimeout(700); await attach(page, auth); };
// 보이는 칸 가운데 테두리가 3:1 아래인 것
const weak = page => page.evaluate(() => { const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), px = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; }, L = p => p.slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0);
  const bg = e => { for (; e; e = e.parentElement) { const p = px(getComputedStyle(e).backgroundColor); if (p[3] > 200) return p; } return px(getComputedStyle(document.documentElement).colorScheme === 'dark' ? '#000' : '#fff'); }, cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const F = [...document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]):not([type=color]):not([type=hidden]),select,textarea')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 8 && r.height > 8 && getComputedStyle(e).visibility !== 'hidden'; });
  const seg = e => { for (let k = e, i = 0; k && i < 3; k = k.parentElement, i++) { const s = getComputedStyle(k); if (parseFloat(s.borderTopWidth) > 0 && s.borderTopStyle !== 'none') return k; } return null; };   // 칸에 테두리가 없으면 그 칸을 감싼 상자의 테두리
  return { n: F.length, bad: F.map(e => { const b = seg(e); if (!b) return (e.id || e.className || e.tagName) + ' 테두리 없음'; const c = px(getComputedStyle(b).borderTopColor); const v = c[3] < 200 ? 1 : Math.min(cr(c, bg(b)), cr(c, bg(b.parentElement))); return v < 3 ? `${e.tagName}#${e.id}.${String(e.className).slice(0, 20)}${b === e ? '' : '(상자)'} ${v.toFixed(2)}` : ''; }).filter(Boolean) }; });
module.exports = { attach, WHO, weak };
if (require.main !== module) return;
(async () => { const b = await chromium.launch();
  for (const [k, home, tabs] of [['fo', 'center', ['board', 'work', 'svc']], ['hk', 'center', ['svc', 'board']], ['fm', 'center', ['work', 'board']], ['mg', '', ['board', 'center', 'work']]]) {
    const [nm, auth] = WHO[k], { ctx, page, log } = await open(b, { role: k, bmode: '' }); await attach(page, auth); const first = await at(page);
    if (home) rec(`${nm}: 처음 들어오면 커맨드 센터`, first === home, first); else rec(`${nm}: 처음 들어오면 커맨드 센터가 아닌 자기 첫 화면(320)`, first !== 'center', first);
    await again(page, auth); rec(`${nm}: 첫 화면에서 새로고침 = 첫 화면 그대로`, (await at(page)) === first, await at(page));
    for (const t of tabs) { await tap(page, t); const was = await at(page); await again(page, auth); const now = await at(page); await again(page, auth); const now2 = await at(page); rec(`${nm}: ${t} 보다 새로고침 두 번 = 그대로`, was === t && now === t && now2 === t, `${was} → ${now} → ${now2}`); }
    // 채팅에 붙기 전에 새로고침해도 임시 첫 화면을 "보던 화면"으로 굳히지 않음
    if (home) { await page.evaluate(() => sessionStorage.removeItem('ops.view')); await page.reload(); await page.waitForTimeout(500); await again(page, auth); rec(`${nm}: 채팅에 붙기 전에 또 새로고침해도 첫 화면 = 커맨드 센터`, (await at(page)) === 'center', await at(page)); }
    if (k === 'fo') { await tap(page, 'work'); await page.evaluate(() => sessionStorage.removeItem('ops.view')); await again(page, auth); rec('잠금 · 로그아웃(보던 자리를 지움) 뒤 들어온 사람 = 자기 첫 화면', (await at(page)) === 'center', await at(page));
      await tap(page, 'work'); await page.evaluate(() => { sessionStorage.setItem('ops.view', JSON.stringify(Object.assign(JSON.parse(sessionStorage.getItem('ops.view')), { r: 'HK' }))); }); await again(page, auth); rec('다른 부서가 보던 자리는 쓰지 않음', (await at(page)) === 'center', await at(page)); }
    rec(`${nm}: 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join('|') || '0'); await ctx.close(); }
  // B3
  for (const th of ['dark', 'light']) { let N = 0; const bad = [];
    const look = async (page, n) => { await page.evaluate(th => { document.documentElement.dataset.theme = th; document.activeElement && document.activeElement.blur(); document.querySelectorAll('#view details,#dlg details,main details').forEach(d => { d.open = true; }); }, th); await page.waitForTimeout(350); const m = await weak(page); N += m.n; m.bad.forEach(x => bad.push(n + ' ' + x)); if (process.env.KEEP_LOG) console.log('  ', th, n, m.n, m.bad.length); };
    for (const [k, tabs] of [['fo', ['center', 'work', 'svc', 'desk', 'box', 'tpl', 'shift']], ['hk', ['svc', 'desk', 'work']], ['fm', ['work']], ['mg', ['settings', 'desk', 'ctl', 'staff']]]) { const { ctx, page } = await open(b, { role: k, bmode: '' }); await attach(page, WHO[k][1]);
      for (const t of tabs) { if (!(await page.evaluate(t => !!document.querySelector(`[data-tab="${t}"]`), t))) continue; await tap(page, t); await look(page, k + ' ' + t); }
      if (k === 'fo') { await page.evaluate(() => { const x = document.querySelector('[data-off],[data-dutyoff],#dutyOff'); if (x) x.click(); }); await page.waitForTimeout(300); await look(page, 'fo 근무 끝');
        await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); }); await tap(page, 'board'); await page.evaluate(() => { const x = document.querySelector('.fpc[data-room],.fpc[data-rid],.fpc'); if (x) x.click(); }); await page.waitForTimeout(400); await look(page, 'fo 객실 창'); }
      await ctx.close(); }
    const c = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ko-KR' }), p = await c.newPage(); await c.route(/fonts\.|cdn\./, r => r.abort());
    const sg = [];   // 재검수 C1: 정산의 붙은 단추(위쪽 탭 · 동 고르기)에서 고른 칸 = 틀 바탕과 3:1 이상인 테두리
    for (const f of ['clean', 'db', 'index', 'month']) { await p.goto(`http://127.0.0.1:8765/settle/${f}.html?grade=detail`); await p.waitForTimeout(700); await look(p, '정산 ' + f);
      sg.push(...await p.evaluate(f => { const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), L = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((a, v, i) => a + v * [.2126, .7152, .0722][i], 0); };
        return [...document.querySelectorAll('.sv7-tabs a[aria-current=page],.seg .btn[aria-pressed=true],.dseg .btn[aria-pressed=true]')].map(e => { const m = getComputedStyle(e).boxShadow.match(/((?:rgba?|color|oklab)\([^)]*\)) 0px 0px 0px 1px inset/), a = m && L(m[1]), b = L(getComputedStyle(e.parentElement).backgroundColor); return { k: f + ' ' + (e.closest('.seg,.dseg') ? '동' : '탭'), v: m ? +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2) : 0 }; }); }, f)); }
    rec(`${th} 정산 붙은 단추: 고른 칸 테두리 3:1 이상(탭 4 · 동 고르기)`, sg.filter(x => /탭/.test(x.k)).length === 4 && sg.some(x => /동/.test(x.k)) && sg.every(x => x.v >= 3), JSON.stringify(sg));
    await c.close(); rec(`${th} 적는 칸 테두리 3:1 이상(앱 · 정산)`, N > 60 && !bad.length, `칸 ${N}개 · 약한 것 ${bad.length}: ${[...new Set(bad)].slice(0, 25).join(' | ')}`); }
  await b.close(); console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL'); process.exit(R.every(Boolean) ? 0 : 1); })();
