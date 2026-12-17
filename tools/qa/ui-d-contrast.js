// 2026-12-17 전체 점검 D(시설 · 공통 · 디자인 마무리): 글자 대비 4.5 이상 · 화면 옆 넘침 0 · 휴대폰 누르는 칸 44px 이상(결정 261 = 가) — 밝은 · 어두운 화면, 휴대폰 · 맥 크기
//   대상: 프론트 · 키핑 · 관리자 주요 화면(메뉴 탭 전부) + 시설 일반 직원 단순 화면(시작 뒤 · 조치 불가 · 방 못 씀 · 문제 알리기 창)
//   재는 것: 보이는 글자마다 실제 바탕(반투명은 섞어서)과의 대비, 문서 전체 옆 넘침. 비활성 단추 · 그림 바탕은 뺀다
//   이 시험이 잡은 것(고침 PR): 어두운 화면 꽉 찬 초록 · 빨강 바탕 위 흰 글자 2.3 · 3.1, 옅은 칩 위 보조 글자 4.36, 시설 꼬리표 흰 글자 3.88. 가짜 자료
const { S, chromium } = require('./ui-common.js'); const { devices } = require('playwright'); const fs = require('fs');
const seed = JSON.parse(fs.readFileSync(S + '/data/seed.json', 'utf8'));
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const measure = (page, scope) => page.evaluate(scope => {
  const root = document.querySelector(scope) || document.body; const out = { ov: document.documentElement.scrollWidth - innerWidth, small: [], low: [], clip: [], brown: 0 };
  const vis = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const rgb = s => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) { return null; } const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const bgOf = e => { let c = { r: 255, g: 255, b: 255 }, stack = []; for (let x = e; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.backgroundImage !== 'none') return null; const b = rgb(s.backgroundColor); if (b && b.a > 0) { stack.push(b); if (b.a >= 1) break; } } let base = stack.length && stack[stack.length - 1].a >= 1 ? stack.pop() : rgb(getComputedStyle(document.body).backgroundColor); for (let i = stack.length - 1; i >= 0; i--) { const b = stack[i]; base = { r: b.r * b.a + base.r * (1 - b.a), g: b.g * b.a + base.g * (1 - b.a), b: b.b * b.a + base.b * (1 - b.a) }; } return base; };
  const name = e => (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '') + ' «' + (e.innerText || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 24) + '»');
  const phone = innerWidth <= 600;
  root.querySelectorAll('button, a[href], [role=tab], summary, select, input:not([type=hidden])').forEach(e => { if (!vis(e)) return; const lab = /^(checkbox|radio)$/.test(e.type) && e.closest('label'); const r = (lab || e).getBoundingClientRect(); if (phone && r.height < 43.5 && !e.closest('.verb,.ver,[data-ver]')) out.small.push(name(e) + ' ' + Math.round(r.height)); });
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const seen = new Set();
  while (walker.nextNode()) { const t = walker.currentNode; if (!t.textContent.trim()) continue; const e = t.parentElement; if (!e || seen.has(e) || !vis(e)) continue; seen.add(e); const s = getComputedStyle(e); const fg = rgb(s.color); const bg = bgOf(e); if (!fg || !bg) continue;
    const col = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) }; const L1 = lum(col), L2 = lum(bg); const cr = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    const disabled = e.closest('[disabled],[aria-disabled=true],.fpc.other');   /* .fpc.other = 배치도 타 운영사 자리 표시(결정 264 "호수는 흐리게", 누를 수 없음 · aria-hidden) — 시안 v1~v3.1 판정과 같게 제외 */ if (cr < 4.5 && !disabled) out.low.push(name(e) + ' ' + cr.toFixed(2) + ' ' + s.color + '/' + `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`);
    if ((s.overflow === 'visible' || s.overflowX === 'visible') && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && s.whiteSpace !== 'normal' && s.display !== 'inline') out.clip.push(name(e) + ' ' + e.scrollWidth + '>' + e.clientWidth);
    const r = e.getBoundingClientRect(); let sc=false; for (let x=e.parentElement;x;x=x.parentElement){const o=getComputedStyle(x).overflowX; if(o==='auto'||o==='scroll'||o==='hidden'){sc=true;break;}} if (!sc && r.right > innerWidth + 1 && s.position !== 'fixed') out.clip.push('화면 밖 ' + name(e) + ' right=' + Math.round(r.right)); }
  document.querySelectorAll('*').forEach(e => { const s = getComputedStyle(e); if ([s.backgroundColor, s.color, s.borderTopColor].some(c => /rgb\(74, 56, 38\)|rgb\(176, 138, 91\)|rgb\(110, 82, 51\)/.test(c))) out.brown++; });
  out.small = [...new Set(out.small)]; out.low = [...new Set(out.low)]; out.clip = [...new Set(out.clip)]; return out;
}, scope);
const seedTasks = page => page.evaluate(async D => {
  const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}, ids = Object.keys(r).sort();
  const A = ids.find(k => k.startsWith('main-') && /입실/.test(r[k].stay)), S = ids.find(k => k.startsWith('annex-') && r[k].stay === '연박');
  const C = window.OPS.Core, fo = { role: 'FO', name: '이프론', uid: 'u-f' }; const rm = id => ({ room: id.split('-')[1], building: id.split('-')[0], roomId: id });
  window.__guardRole = 'FO';
  await C.createTask(Object.assign({ kind: 'repair', title: '에어컨 안 나옴 — 바람이 약하고 소리가 크다고 하심', category: '냉방/난방', priority: '일반', toDept: 'FM' }, rm(A)), fo);
  await C.createTask(Object.assign({ kind: 'repair', title: '변기 물 샘', detail: '손님이 밤에 말함', category: '수도/배관', priority: '긴급', toDept: 'FM' }, rm(S)), fo);
  await C.createTask({ kind: 'repair', title: '로비 문 삐걱', category: '기타', priority: '일반', toDept: 'FM' }, fo);
  window.__guardRole = ''; return [A, S];
}, D);
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const dev of ['phone', 'mac']) for (const theme of ['light', 'dark']) for (const role of ['fo', 'hk', 'mg', 'fm']) {
    const ctx = await b.newContext(dev === 'phone' ? { ...devices['iPhone 13'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' } : { viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await ctx.addInitScript(([s, theme]) => { try { ['FO', 'HK', 'FM', 'MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.setItem('opsFrameUi:theme', theme === 'dark' ? 'night' : 'day'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, [seed, theme]);
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message.slice(0, 120)));
    await page.clock.install({ time: new Date(D + 'T10:00:00+09:00') });
    await page.goto('http://127.0.0.1:8765/local.html#' + role); await page.waitForTimeout(600);
    const pick = page.locator('#lock [data-unlock=' + role.toUpperCase() + ']:visible').first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(600); }
    await seedTasks(page); await closeDlg(page);
    const tag = `${dev} · ${theme === 'dark' ? '어두운' : '밝은'} · ${role}`; const bad = [], ov = [], small = [];
    const take = async (where, scope) => { await page.waitForTimeout(250); const m = await measure(page, scope); m.low.forEach(x => bad.push(where + ' ' + x)); m.small.forEach(x => small.push(where + ' ' + x)); if (m.ov > 0) ov.push(where + ' +' + m.ov + 'px'); };
    if (role === 'fm') {
      await page.evaluate(() => { const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } }; window.OPS.SB = { from: () => q }; window.OPS.Auth = { kind: 'personal', dept: 'FM', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FM'], uid: 'u-m', name: '최시설', title: '시설 기사', lock() {} }; const n = document.getElementById('myName'); if (n) n.value = '최시설'; });
      await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(600); await closeDlg(page);
      await take('단순 화면', 'body');
      const go = page.locator('.fsrow .fsgo').first(); if (await go.count()) { await go.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(500); await closeDlg(page); }
      await take('시작 뒤', 'body');
      for (const [lbl, w] of [[/조치 불가/, '조치 불가 창'], [/방 못 씀/, '방 못 씀 창']]) { const x = page.locator('.fsrow .fs2:visible', { hasText: lbl }).first(); if (await x.count()) { await x.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(500); await take(w, '#dlg'); await closeDlg(page); } }
      const rp = page.locator('button:visible', { hasText: '문제 알리기' }).first(); if (await rp.count()) { await rp.click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(500); await take('문제 알리기 창', '#dlg'); await closeDlg(page); }
    } else {
      for (const tab of ['board', 'dash', 'work', 'desk', 'svc', 'ctl', 'rooms', 'shift']) {
        const ok = await page.evaluate(t => { const e = document.querySelector('[data-tab="' + t + '"]'); if (!e) return false; e.click(); return true; }, tab); if (!ok) continue;
        await page.waitForTimeout(700); await closeDlg(page);
        for (const y of [0, 1]) { await page.evaluate(y => scrollTo(0, y * innerHeight * 1.5), y); await take(tab + (y ? '(아래)' : ''), '#view'); }
      }
    }
    rec(`${tag}: 글자 대비 4.5 미만 0곳`, bad.length === 0, bad.length ? [...new Set(bad)].slice(0, 4).join(' / ') : '0');
    rec(`${tag}: 화면 옆 넘침 0`, ov.length === 0, ov.join(', ') || '0');
    if (dev === 'phone') rec(`${tag}: 휴대폰 누르는 칸 44px 미만 0(결정 261 = 가, 체크 칸은 이름표 높이)`, small.length === 0, small.length ? small.length + '곳: ' + [...new Set(small)].slice(0, 4).join(' / ') : '0');
    await ctx.close();
  }
  rec('화면 오류 없음', errs.length === 0, errs.slice(0, 3).join(' | ') || '0');
  await b.close(); process.exit(R.every(Boolean) ? 0 : 1);
})();
