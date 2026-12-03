// 2026-12-03 가입 승인 · 직원 직접 추가 때 "프론트 야간 파트" → 운영 설정 settings/main.bothB(본관·신관 모두 보는 직원)에 자동으로 들어간다
//            서버 함수(staff-admin)·계정 표는 시험 안에서 대역으로. 지정값 저장은 실제 화면 저장 창구(Store) 그대로
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const bothB = page => page.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}'); return ((o.main || {}).bothB || []).slice().sort().join(','); });
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-02T15:00:00+09:00' });
  await page.evaluate(() => {
    const iso = new Date().toISOString(), depts = [{ id: 'd-fo', code: 'FO', name: '프론트' }, { id: 'd-hk', code: 'HK', name: '키핑' }, { id: 'd-fm', code: 'FM', name: '시설' }, { id: 'd-mg', code: 'MG', name: '관리자' }];
    const staff = [
      { user_id: 'owner1', login_id: '관리자', name: '관리자', title: '대표', dept_id: 'd-mg', role: 'super_admin', active: true, pending: false, created_at: iso },
      { user_id: 'u-night', login_id: '박야간', name: '박야간', title: '', dept_id: 'd-fo', role: 'staff', active: false, pending: true, created_at: iso },
      { user_id: 'u-day', login_id: '이주간', name: '이주간', title: '', dept_id: 'd-fo', role: 'staff', active: false, pending: true, created_at: iso }];
    window.__calls = [];
    window.OPS.callFn = async (fn, body) => {
      window.__calls.push(fn + ':' + body.action);
      if (body.action === 'list') return { status: 200, data: { me: { user_id: 'owner1', role: 'super_admin', dept_id: 'd-mg' }, staff: staff.map(x => ({ ...x })), settings: {} } };
      if (body.action === 'approve') { const s = staff.find(x => x.user_id === body.user_id); s.pending = false; s.active = true; s.title = body.title; if (body.dept_code) s.dept_id = depts.find(d => d.code === body.dept_code).id; return { status: 200, data: { ok: true } }; }
      if (body.action === 'create') { const d = depts.find(x => x.code === body.dept_code); staff.push({ user_id: 'u-new', login_id: body.name, name: body.name, title: body.title, dept_id: d.id, role: 'staff', active: true, pending: false, created_at: iso }); return { status: 200, data: { ok: true, user_id: 'u-new', login_id: body.name, temp_pin: '482913' } }; }
      return { status: 200, data: { ok: true } };
    };
    const q = { select() { return q; }, order() { return Promise.resolve({ data: depts }); }, eq() { return q; }, then(r) { r({ data: [] }); } };
    window.OPS.SB = { from: () => q };
    window.OPS.Auth = { kind: 'personal', uid: 'owner1', name: '관리자', dept: 'MG', owner: true, head: false, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] };
    const sc = document.createElement('script'); sc.src = 'web/staff.js'; document.body.appendChild(sc);
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => { const x = document.createElement('button'); x.dataset.staffopen = 'staff'; x.id = 'qaOpen'; document.body.appendChild(x); x.click(); });
  await page.waitForTimeout(700);
  const rows = await page.evaluate(() => [...document.querySelectorAll('#spPend tr[data-pu]')].map(tr => tr.dataset.pu + ':' + !!tr.querySelector('.sp-pn')));
  rec('승인 대기 줄에 "프론트 야간 파트" 체크', rows.join(',') === 'u-night:true,u-day:true', rows.join(', '));
  // 야간 파트로 승인
  await page.locator('#spPend tr[data-pu="u-night"] .sp-pt').fill('프론트 사원');
  await page.locator('#spPend tr[data-pu="u-night"] .sp-pn').check();
  await page.locator('#spPend tr[data-pu="u-night"] [data-sp="approve"]').click(); await page.waitForTimeout(900);
  const m1 = await page.locator('#staffPanel .sp-msg').first().textContent().catch(() => '');
  const b1 = await bothB(page);
  rec('야간 파트로 승인 → bothB에 그 계정 id · 안내 문구', b1 === 'u-night' && /야간 파트로 지정/.test(m1), `bothB ${b1} · "${m1.trim()}"`);
  // 체크 없이 승인 → 안 들어감
  await page.locator('#spPend tr[data-pu="u-day"] .sp-pt').fill('프론트 사원');
  await page.locator('#spPend tr[data-pu="u-day"] [data-sp="approve"]').click(); await page.waitForTimeout(900);
  const b2 = await bothB(page);
  rec('야간 파트 없이 승인 → bothB 그대로', b2 === 'u-night', `bothB ${b2}`);
  // 직접 추가: 키핑이면 야간 파트 칸 숨김, 프론트면 보임 → 체크해서 추가
  await page.evaluate(() => { const d = document.querySelector('#staffPanel details'); if (d) d.open = true; });
  const vis0 = await page.locator('#spNightL').isVisible();
  await page.selectOption('#spDept', 'HK'); await page.waitForTimeout(150);
  const visHK = await page.locator('#spNightL').isVisible();
  await page.selectOption('#spDept', 'FO'); await page.waitForTimeout(150);
  await page.fill('#spAdd input[name="name"]', '최야간'); await page.fill('#spTitle', '프론트 사원');
  await page.locator('#spNightL input').check();
  await page.locator('#spAdd button.main').click(); await page.waitForTimeout(1000);
  const b3 = await bothB(page);
  rec('직원 직접 추가: 프론트만 야간 파트 칸 · 체크해서 추가 → bothB에 새 계정', vis0 && !visHK && b3 === 'u-new,u-night', `처음 보임 ${vis0} · 키핑 ${visHK} · bothB ${b3}`);
  const badges = await page.evaluate(() => [...document.querySelectorAll('#staffPanel .sp-both')].map(e => e.closest('tr').querySelector('b').textContent));
  rec('직원 목록에 "본관·신관 모두" 표시(지정된 사람만)', badges.sort().join(',') === '박야간,최야간', badges.join(','));
  rec('콘솔 오류 없음', !log.filter(x => /error/.test(x)).length, log.filter(x => /error/.test(x)).slice(0, 3).join(' | ') || '없음');
  await ctx.close(); await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
