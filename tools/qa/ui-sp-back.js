// 2026-12-12 대표 검수 ⑦(Ops 5기 진행 지시) — 「감사 로그」 · 「직원·권한」 패널도 휴대폰 뒤로가기로 닫힘(js/app.js spOpen · spClose · HIST)
//   ① 패널을 열고 뒤로가기 → 패널만 닫히고 같은 메뉴 · 앱 안
//   ② × 로 닫은 뒤 뒤로가기 → 패널이 다시 열리지 않고 이전 메뉴로(닫은 칸을 스스로 물림)
//   ③ 감사 로그 패널도 같음 · 화면 오류 없음
//   서버는 화면 안 가짜(목록 읽기 실패해도 패널은 열림). 이름은 지어낸 값
const C = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
const back = async page => { await page.goBack({ waitUntil: 'commit', timeout: 5000 }).catch(() => {}); await page.waitForTimeout(500); };
const look = page => page.evaluate(() => { let v = null; try { v = JSON.parse(sessionStorage.getItem('ops.view') || 'null'); } catch (e) {}
  const p = id => { const x = document.getElementById(id); return !!(x && !x.hidden); };
  return { i: history.state && history.state.i, tab: v ? v.t : '', staff: p('staffPanel'), audit: p('auditPanel'), inApp: !!document.getElementById('view') }; });
const fake = page => page.evaluate(() => {
  const q = { select() { return q; }, eq() { return q; }, order() { return q; }, in() { return q; }, limit() { return q; }, then(f) { return Promise.resolve({ data: [], error: null }).then(f); } };
  window.OPS.SB = { from: () => q, rpc: async () => ({ data: { rows: [], more: false }, error: null }), functions: { invoke: async () => ({ data: {}, error: null }) } };
  window.OPS.Auth = { kind: 'personal', dept: 'FO', role: 'dept_admin', owner: true, head: true, lead: false, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'], uid: 'u-o', name: '가짜 관리', lock() {} };
  ['staffBtn', 'auditBtn'].forEach(id => { if (!document.getElementById(id)) { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = id; b.style.cssText = 'position:fixed;bottom:8px;left:' + (id === 'staffBtn' ? 8 : 120) + 'px;z-index:5;min-height:44px'; document.body.appendChild(b); } });
});
(async () => {
  const b = await C.chromium.launch(); const errs = [];
  const { page, log } = await C.open(b, { role: 'fo', mobile: true });
  const closeDlg = async () => { await page.waitForTimeout(500); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
  await fake(page);
  for (const f of ['web/staff.js', 'web/auditlog.js']) await page.evaluate(f => new Promise(ok => { const sc = document.createElement('script'); sc.src = f; sc.onload = ok; sc.onerror = ok; document.body.appendChild(sc); }), f);   // 시험 페이지(local.html)는 앱 파일만 싣는다
  await closeDlg();
  await C.go(page, 'svc'); await closeDlg(); await C.go(page, 'desk'); await closeDlg(); const s0 = await look(page);
  // ① 직원·권한
  await page.locator('#staffBtn').click(); await page.waitForTimeout(500); const s1 = await look(page);
  await back(page); const s2 = await look(page);
  rec('① 「직원·권한」 패널 열고 뒤로가기 → 패널만 닫힘 · 같은 메뉴(재고·분실물) · 앱 안', s1.staff && !s2.staff && s2.tab === 'desk' && s2.inApp, JSON.stringify({ s0, s1, s2 }));
  // ② × 로 닫은 뒤 뒤로가기 → 이전 메뉴
  await page.locator('#staffBtn').click(); await page.waitForTimeout(500);
  await page.locator('#staffPanel [data-sp="close"]').click(); await page.waitForTimeout(900); const s3 = await look(page);
  await back(page); const s4 = await look(page);
  rec('② × 로 닫으면 패널 칸을 스스로 물림(재고·분실물 칸으로) · 뒤로가기 → 패널이 다시 열리지 않고 그 앞 칸(메뉴)', !s3.staff && s3.i === s0.i && s3.tab === 'desk' && !s4.staff && s4.i === s0.i - 1 && s4.tab !== 'desk' && s4.inApp, JSON.stringify({ s0, s3, s4 }));
  // ③ 감사 로그
  await page.locator('#auditBtn').click(); await page.waitForTimeout(600); const s5 = await look(page);
  await back(page); const s6 = await look(page);
  rec('③ 「감사 로그」 패널 열고 뒤로가기 → 패널만 닫힘 · 같은 메뉴', s5.audit && !s6.audit && s6.tab === s4.tab && s6.inApp, JSON.stringify({ s5, s6 }));
  errs.push(...log.filter(x => /pageerror/.test(x)));
  rec('화면 오류 없음', !errs.length, errs.slice(0, 3).join(' | '));
  await b.close();
  const pass = R.filter(Boolean).length; console.log(`\n${pass}/${R.length} 통과`); process.exit(pass === R.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
