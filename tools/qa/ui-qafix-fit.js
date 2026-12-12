// 2026-12-12 대표 검수 ③ · ④ — 글자 넘침 · 쪼개짐 (web/web.css)
//   ③ 휴대폰 머리줄 워드마크 "UHC"가 360px에서 "UH / C" 두 줄로 쪼개지지 않음(한 줄, 안 들어가면 숨김) · 360 · 390 가로 넘침 없음
//   ④ 청소 · 재실 표(PC 1366 · 1024)의 재실 안내 칸: 번호 · 출처 한 줄(쪼개지지 않음) · [문자] 글이 단추 안 가운데 · "없음"(담당) 같은 낱말이 글자마다 쪼개지지 않음
//   시험 자료(손님 번호)는 지어낸 값. 서버(guest_list)는 화면 안 가짜
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const fake = page => page.evaluate(() => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const D = '2026-12-02', rd = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {};
  const rows = Object.keys(rd).filter(k => rd[k].stay && !/퇴실/.test(rd[k].stay)).map((k, i) => ({ room: k, ci: '2026-11-30', out: '2026-12-04', name: '가짜 손님', resNo: '00000000', phone1: i % 3 ? '01000001111' : '+8613900001111', phone1Src: 'resv', phone2: i % 2 ? '01000002222' : null, phone2Src: i % 2 ? 'clean' : null }));
  window.OPS.SB = { from: () => q, rpc: async fn => fn === 'guest_list' ? { data: { rows, stale: false } } : { data: null, error: { code: 'PGRST202', message: 'x' } } };
  window.OPS.Auth = { kind: 'personal', dept: 'FO', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], uid: 'u-fo', name: '가짜 직원', lock() {} };
});
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
(async () => {
  const b = await chromium.launch(); const errs = [];
  // ---- ③ 휴대폰 머리줄
  for (const w of [360, 390]) {
    const { page, log } = await open(b, { role: 'fo' }); await page.setViewportSize({ width: w, height: 760 }); await page.waitForTimeout(500); await closeDlg(page);
    const m = await page.evaluate(() => { const wm = document.querySelector('.top>.mark .wm'), mk = wm && wm.closest('.mark'); const r = wm.getBoundingClientRect(), lh = parseFloat(getComputedStyle(wm).fontSize);
      return { h: Math.round(r.height), fs: lh, hidden: mk.classList.contains('nofit'), over: document.documentElement.scrollWidth - innerWidth, topOver: [...document.querySelectorAll('.top > *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && getComputedStyle(e).display !== 'none').map(e => e.id || e.className) }; });
    rec(`③ ${w}px 머리줄 워드마크 한 줄(또는 숨김) · 머리줄 · 화면 가로 넘침 없음`, (m.hidden || m.h <= m.fs * 1.6) && m.over <= 0 && !m.topOver.length, JSON.stringify(m));
    errs.push(...log.filter(x => /pageerror/.test(x))); await page.context().close();
  }
  // ---- ④ PC 청소 · 재실 표 재실 안내 칸
  for (const w of [1366, 1024]) {
    const { page, log } = await open(b, { role: 'fo' }); await page.setViewportSize({ width: w, height: 900 });
    await fake(page); await page.waitForTimeout(800); await closeDlg(page);
    await go(page, 'svc'); await page.waitForTimeout(900); await closeDlg(page); await page.waitForTimeout(300);
    const c = await page.evaluate(() => {
      const lines = e => { const r = document.createRange(); r.selectNodeContents(e); const tops = [...r.getClientRects()].filter(x => x.width > 0).map(x => (x.top + x.bottom) / 2).sort((a, b) => a - b), lh = parseFloat(getComputedStyle(e).fontSize) || 14; let n = 0, last = -1e9; tops.forEach(t => { if (t - last > lh * 0.6) { n++; last = t; } }); return n; };   // 줄 = 글자 가운데 높이가 글자 크기의 0.6배 넘게 다른 묶음(대체 글꼴 글자의 위아래 차이는 같은 줄로)
      const gph = [...document.querySelectorAll('table.ct td.ctnc .gph')];
      const bad = []; gph.forEach(g => { const t = g.querySelector('.gtel'), s = g.querySelector('.w'), a = g.querySelector('.btn.sm');
        if (t && lines(t) > 1) bad.push('번호 쪼개짐 ' + t.textContent); if (s && s.textContent && lines(s) > 1) bad.push('출처 쪼개짐 ' + s.textContent);
        if (a) { const br = a.getBoundingClientRect(), rg = document.createRange(); rg.selectNodeContents(a); const tr = rg.getBoundingClientRect(); if (tr.top < br.top + 4 || tr.bottom > br.bottom - 4 || Math.abs((tr.top + tr.bottom) / 2 - (br.top + br.bottom) / 2) > 4) bad.push('[문자] 글 위치 ' + Math.round(tr.top - br.top) + '/' + Math.round(br.bottom - tr.bottom)); if (br.height < 44) bad.push('[문자] 높이 ' + br.height); } });
      const split = [...document.querySelectorAll('table.ct tbody td')].filter(td => /^없음$/.test(td.textContent.trim()) && lines(td) > 1).length;
      return { n: gph.length, bad: bad.slice(0, 5), split };
    });
    rec(`④ ${w}px 재실 안내 칸: 번호 · 출처 한 줄 · [문자] 글이 단추 안 가운데(44px) · "없음" 쪼개짐 0`, c.n > 0 && !c.bad.length && c.split === 0, JSON.stringify(c));
    errs.push(...log.filter(x => /pageerror/.test(x))); await page.context().close();
  }
  rec('화면 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  const pass = R.filter(Boolean).length; console.log(`\n${pass}/${R.length} 통과`); process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
