// 2026-12-19 [더티룸] 켠/끈 상태가 보이는가(Ops 10기 지시 — 룸메이드 시안 #623 결함 1). DB 변경 없음
//   결함: 휴대폰은 누른 뒤 :hover가 남아, v3 공통 단추 .btn:not(.main):hover(바탕 --soft)가 켠 바탕(--warn)을 덮었다 → 흰 글자 on 연회색, 대비 약 1.2.
//         [더티룸]은 청소 정산에 배달 1이 더해지는 단추라 켰는지 눈으로 알아야 한다.
//   본다(주간 · 다크 모드 각각, 전체 화면 「청소 · 재실」 줄 + 룸메이드 「청소 기록」 창):
//     ① 끈 상태 = "더티룸" · aria-pressed=false · 글자 대비 4.5 이상(손가락 올림 · 뗌 모두)
//     ② 누르면 켠 상태 = "✓ 더티룸 켜짐"(색만이 아니라 글자로도) · aria-pressed=true · 대비 4.5 이상(손가락이 남은 채 · 뗀 뒤 모두)
//     ③ 켠 바탕 ≠ 끈 바탕(바탕색으로도 구분)
//   시험 자료 · 이름은 지어낸 값. 로컬 저장 + 서버 규칙 흉내 — 운영 DB는 보지 않는다
const { open, chromium, go } = require('./ui-common.js');
const D = '2026-12-02';
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const errs = log => log.filter(x => /pageerror|^error/.test(x));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
// 단추 하나의 글자 · 상태 · 대비(단추 자신의 바탕, 투명하면 부모로)
const look = (page, sel) => page.evaluate(sel => {
  const b = document.querySelector(sel); if (!b) return null;
  const rgb = c => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { v: v.slice(0, 3), a: v.length > 3 ? v[3] : 1 }; };
  const lum = v => { const f = x => { x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }; return .2126 * f(v[0]) + .7152 * f(v[1]) + .0722 * f(v[2]); };
  let bg = null; for (let n = b; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c && c.a > .9) { bg = c.v; break; } }
  bg = bg || [255, 255, 255]; const fg = rgb(getComputedStyle(b).color).v, a = lum(fg), c = lum(bg);
  return { t: b.textContent.trim(), on: b.getAttribute('aria-pressed'), bg: getComputedStyle(b).backgroundColor, ratio: +((Math.max(a, c) + .05) / (Math.min(a, c) + .05)).toFixed(2), h: Math.round(b.getBoundingClientRect().height) };
}, sel);
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' }, HK: { role: 'HK', name: '가메이드', uid: 'u-m' } };
  for (const [dept, fn, id, ...a] of steps) {
    window.__guardRole = dept; const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null;
    if (fn === 'checkout') await S.checkout(D, id, cur, who[dept], { no: id.split('-')[1], b: id.split('-')[0] }); else await S[fn](D, id, cur, who[dept], ...a);
  }
  window.__guardRole = '';
}, [D, steps]);
// 같은 단추를 두 번 재기: 손가락(마우스)이 단추 위에 남은 채 · 단추 밖으로 뗀 뒤
async function both(page, sel) { await page.hover(sel); await page.waitForTimeout(150); const over = await look(page, sel); await page.mouse.move(2, 2); await page.waitForTimeout(150); const away = await look(page, sel); return { over, away }; }
async function check(page, sel, where, theme) {
  const off = await both(page, sel);
  rec(`① ${where} · ${theme}: 끈 상태 = "더티룸" · 대비 4.5 이상(올림 · 뗌)`, off.away && off.away.t === '더티룸' && off.away.on === 'false' && off.over.ratio >= 4.5 && off.away.ratio >= 4.5, JSON.stringify(off));
  await page.locator(sel).first().click(); await page.waitForTimeout(400);
  const onOver = await look(page, sel);   // 누른 손가락이 그대로 남은 상태(휴대폰과 같음)
  await page.mouse.move(2, 2); await page.waitForTimeout(150); const onAway = await look(page, sel);
  rec(`② ${where} · ${theme}: 누르면 "✓ 더티룸 켜짐" · 누른 채 · 뗀 뒤 대비 4.5 이상`, onOver && /✓ 더티룸 켜짐/.test(onOver.t) && onOver.on === 'true' && onOver.ratio >= 4.5 && onAway.ratio >= 4.5, JSON.stringify({ onOver, onAway }));
  rec(`③ ${where} · ${theme}: 켠 바탕 ≠ 끈 바탕`, onAway && off.away && onAway.bg !== off.away.bg, `${off.away && off.away.bg} → ${onAway && onAway.bg} · ${onAway && onAway.h}px`);
  await page.locator(sel).first().click(); await page.waitForTimeout(300);   // 다시 꺼 둔다(다음 시험이 같은 상태에서)
}
(async () => {
  const b = await chromium.launch();
  for (const theme of ['day', 'night']) {
    // A. 전체 화면(키핑 부서장 · 시험판) 「청소 · 재실」 줄의 [더티룸]
    const { page, log } = await open(b, { role: 'hk', time: D + 'T13:00:00+09:00' });
    await page.evaluate(t => localStorage.setItem('opsFrameUi:theme', t), theme);
    const out = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return Object.keys(r).filter(k => /퇴실/.test(r[k].stay) && k.startsWith('main-')).sort(); }, D);
    const [O1, O2] = out;
    await prep(page, [['FO', 'checkout', O1], ['HK', 'start', O1], ['FO', 'checkout', O2], ['HK', 'start', O2]]);
    await page.reload(); await page.waitForTimeout(900);
    const k = page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(500); }
    await closeDlg(page); await go(page, 'svc'); await page.waitForTimeout(700);
    rec(`⓪ ${theme}: 화면 모드 적용`, (await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'light')) === (theme === 'night' ? 'dark' : 'light'), theme);
    await check(page, `.srow [data-hkdirty="${O1}"]`, '전체 화면 줄', theme);
    // B. 룸메이드 단순 화면 「청소 기록」 창의 [더티룸](린넨 기준표가 있어야 창이 켜짐 — 지어낸 8품목 기준)
    await page.evaluate(async () => { window.__guardRole = 'MG';
      const types = {}; Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:property')).main.rooms).forEach(r => { const t = (r.sheetType || r.type || '').replace(/\s+/g, ' ').trim(); if (t) types[t] = 2; });
      await window.OPS.Store.set('linenCfg', 'main', { sets: { 2: { large: 2, small: 2, bed: 1 }, 3: { large: 3, small: 3, bed: 2 } }, types, short: {} }); window.__guardRole = '';
      localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); });
    await prep(page, [['HK', 'setAsg', O2, '가메이드', 'u-m']]);   // (setAsg 인자: 이름 · 계정)
    await page.reload(); await page.waitForTimeout(900);
    const k2 = page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k2.count()) { await k2.click(); await page.waitForTimeout(500); }
    // 룸메이드 개인 계정처럼(ui-hk-day.js와 같은 흉내): 담당 동 본관
    await page.evaluate(() => { const R = [['u-m', '가메이드', 'HK']].map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
      const q = { select() { return q; }, eq() { return Promise.resolve({ data: R }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
      window.OPS.SB = { from: () => q };
      window.OPS.Auth = { kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], hbKnown: true, homeB: 'main', uid: 'u-m', name: '가메이드', title: '룸메이드', lock() {} };
      const n = document.getElementById('myName'); if (n) n.value = '가메이드'; });
    await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(600);
    await closeDlg(page);
    await page.evaluate(() => { const e = document.querySelector('#fsView [data-duty="start"]'); if (e) e.click(); }); await page.waitForTimeout(800); await closeDlg(page);
    let opened = false;   // 내 방(O2)의 [청소 기록 ▶]
    for (const sel of [`[data-fsrow="${O2}"] [data-work]`]) { const l = page.locator(sel); if (await l.count()) { await l.first().click(); await page.waitForTimeout(700); opened = true; break; } }
    const inDlg = await page.locator('#dlg[open] [data-hkdirty]').count();
    rec(`⓪ ${theme}: 룸메이드 「청소 기록」 창에 [더티룸]`, inDlg === 1, `창 안 단추 ${inDlg}`);
    if (inDlg) await check(page, '#dlg[open] [data-hkdirty]', '「청소 기록」 창', theme);
    rec(`④ ${theme}: 화면 오류 0 · 서버 규칙 흉내 거절 0`, errs(log).length === 0 && !(await page.evaluate(() => (window.__guardRejects || []).length)), errs(log).slice(0, 2).join(' | '));
    await page.context().close();
  }
  await b.close();
  const f = R.filter(x => !x).length;
  console.log(f ? `결과: 실패 ${f} / ${R.length}` : `결과: 통과 ${R.length}`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.message || e)); process.exit(1); });
