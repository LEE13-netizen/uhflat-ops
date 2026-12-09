// 2026-12-03 권한 3등급(DB 규칙 0025): 일반 · 책임자 · 부서장 — 모두 자기 부서만 (2026-12-04 화면 이름: 매니저 → 일반, 책임 매니저 → 책임자)
//   ① 책임 매니저: 설정 "본관·신관 모두 보는 직원" 카드가 보이고 자기 부서 직원만 나온다 · 켜면 bothB에 들어간다(그 칸만 저장)
//   ② 매니저(일반): 카드 없음
//   ③ 직원·권한 창: 권한 칸 "일반 / 책임자 / 부서장" · "책임자 지정/해제" 단추 → 서버 함수 set_lead
// 서버 함수 · 계정 표는 시험 안에서 대역으로. 서버 쪽 규칙(자기 부서만 · 템플릿 · 기입 오류자)은 시험 DB에서 SQL로 따로 확인
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const bothB = page => page.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}'); return ((o.main || {}).bothB || []).slice().sort().join(','); });
(async () => {
  const b = await chromium.launch();
  const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T15:00:00+09:00' });
  // 로그인한 사람 = 프론트 책임 매니저(김책임). 계정 명단(profiles) 대역: 프론트 2명 · 키핑 1명
  await page.evaluate(() => {
    const roster = [
      { user_id: 'u-lead', name: '김책임', active: true, departments: { code: 'FO' } },
      { user_id: 'u-mgr', name: '이매니저', active: true, departments: { code: 'FO' } },
      { user_id: 'u-hk', name: '박키핑', active: true, departments: { code: 'HK' } }];
    const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); } };
    window.OPS.SB = { from: () => q };
    window.OPS.Auth = { kind: 'personal', uid: 'u-lead', name: '김책임', dept: 'FO', role: 'staff', owner: false, head: false, lead: true, admin: false, allowed: ['FO'] };
  });
  // 운영 설정에 다른 칸(지점 이름 · 템플릿)이 이미 있는 상태 — 관리자가 미리 저장
  await page.evaluate(async () => { window.__guardRole = 'MG'; await window.OPS.Store.set('settings', 'main', { propertyName: 'QA호텔', tpl: [{ t: '안내', b: '문구' }], updatedAt: 1 }); delete window.__guardRole; });
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const t = document.querySelector('[data-tab="settings"]'); if (t) t.click();
  });
  await page.waitForTimeout(800);
  const c1 = await page.evaluate(() => { const c = document.querySelector('.bothc'); return c ? [...c.querySelectorAll('[data-bothb]')].map(x => x.dataset.bothb).sort().join(',') : null; });
  rec('책임 매니저: "본관·신관 모두 보는 직원" 카드 · 자기 부서(프론트) 직원만', c1 === 'u-lead,u-mgr', String(c1));
  // 켜기(로컬 시험의 서버 규칙 흉내는 부서장 · 책임 매니저를 모르므로 이 저장만 관리자 자격으로 — 실제 서버 규칙은 시험 DB에서 확인)
  await page.evaluate(() => { window.__guardRole = 'MG'; });
  // 로그인한 직원이라 근무 시작 창(#dlg)이 떠 있을 수 있다 → 칸을 직접 바꾼다(화면의 change 처리 그대로)
  await page.evaluate(() => { const c = document.querySelector('.bothc [data-bothb="u-mgr"]'); c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(700);
  await page.evaluate(() => { delete window.__guardRole; });
  const b1 = await bothB(page);
  const keep = await page.evaluate(() => { const m = (JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}').main) || {}; return m.propertyName + '/' + JSON.stringify(m.tpl); });
  rec('켜면 bothB에 그 직원 · 다른 설정 칸(지점 이름 · 템플릿)은 그대로', b1 === 'u-mgr' && keep === 'QA호텔/[{"t":"안내","b":"문구"}]', `bothB ${b1} · ${keep}`);
  // 매니저(일반)
  await page.evaluate(() => { window.OPS.Auth = Object.assign({}, window.OPS.Auth, { uid: 'u-mgr', name: '이매니저', lead: false }); const t = document.querySelector('[data-tab="board"]'); if (t) t.click(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const t = document.querySelector('[data-tab="settings"]'); if (t) t.click(); });
  await page.waitForTimeout(500);
  const c2 = await page.locator('.bothc').count();
  rec('매니저(일반): 카드 없음', c2 === 0, `카드 ${c2}`);

  // 직원·권한 창(SYSTEM OWNER로 열기)
  await page.evaluate(() => {
    const iso = new Date().toISOString(), depts = [{ id: 'd-fo', code: 'FO', name: '프론트' }, { id: 'd-hk', code: 'HK', name: '키핑' }, { id: 'd-mg', code: 'MG', name: '관리자' }];
    const staff = [
      { user_id: 'owner1', login_id: '관리자', name: '관리자', title: '대표', dept_id: 'd-mg', role: 'super_admin', active: true, pending: false, lead: false, created_at: iso },
      { user_id: 'u-head', login_id: '최부장', name: '최부장', title: '', dept_id: 'd-fo', role: 'dept_admin', active: true, pending: false, lead: false, created_at: iso },
      { user_id: 'u-lead', login_id: '김책임', name: '김책임', title: '', dept_id: 'd-fo', role: 'staff', active: true, pending: false, lead: true, created_at: iso },
      { user_id: 'u-mgr', login_id: '이매니저', name: '이매니저', title: '', dept_id: 'd-fo', role: 'staff', active: true, pending: false, lead: false, created_at: iso }];
    window.__calls = [];
    window.OPS.callFn = async (fn, body) => {
      window.__calls.push(fn + ':' + body.action + (body.action === 'set_lead' ? ':' + body.user_id + ':' + body.lead : ''));
      if (body.action === 'list') return { status: 200, data: { me: { user_id: 'owner1', role: 'super_admin', dept_id: 'd-mg' }, staff: staff.map(x => ({ ...x })), settings: {} } };
      if (body.action === 'set_lead') { const s = staff.find(x => x.user_id === body.user_id); s.lead = body.lead === true; return { status: 200, data: { ok: true } }; }
      return { status: 200, data: { ok: true } };
    };
    const q = { select() { return q; }, order() { return Promise.resolve({ data: depts }); }, eq() { return q; }, then(r) { r({ data: [] }); } };
    window.OPS.SB = { from: () => q };
    window.OPS.Auth = { kind: 'personal', uid: 'owner1', name: '관리자', dept: 'MG', owner: true, head: false, lead: false, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] };
    const sc = document.createElement('script'); sc.src = 'web/staff.js'; document.body.appendChild(sc);
  });
  await page.waitForTimeout(600);
  await page.evaluate(() => { const x = document.createElement('button'); x.dataset.staffopen = 'staff'; document.body.appendChild(x); x.click(); });
  await page.waitForTimeout(700);
  const roles = await page.evaluate(() => [...document.querySelectorAll('#staffPanel .sp-t tbody tr')].map(tr => tr.querySelector('b').textContent + ':' + tr.children[3].textContent).join(','));
  rec('권한 칸(2026-12-04 이름): 관리자(OWNER) · 부서장 · 책임자 · 일반', roles === '관리자:관리자(OWNER),최부장:부서장,김책임:책임자,이매니저:일반', roles);
  const btns = await page.evaluate(() => [...document.querySelectorAll('#staffPanel [data-sp="set_lead"]')].map(x => x.dataset.u + ':' + x.textContent).join(','));
  rec('지정/해제 단추는 일반 · 책임자 줄에만(부서장 · OWNER 줄 없음)', btns === 'u-lead:책임자 해제,u-mgr:책임자 지정', btns);
  await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
  await page.locator('#staffPanel [data-sp="set_lead"][data-u="u-mgr"]').click(); await page.waitForTimeout(900);
  const calls = await page.evaluate(() => window.__calls.filter(x => /set_lead/.test(x)).join(','));
  const after = await page.evaluate(() => [...document.querySelectorAll('#staffPanel .sp-t tbody tr')].map(tr => tr.querySelector('b').textContent + ':' + tr.children[3].textContent).filter(x => /이매니저/.test(x)).join(''));
  const msg = await page.locator('#staffPanel .sp-msg').first().textContent().catch(() => '');
  rec('지정 누름 → set_lead(lead=true) · 목록 갱신 · 안내', calls === 'staff-admin:set_lead:u-mgr:true' && after === '이매니저:책임자' && /책임자로 지정/.test(msg), `${calls} · ${after} · "${(msg || '').trim()}"`);
  rec('콘솔 오류 없음', !log.filter(x => /error/.test(x)).length, log.filter(x => /error/.test(x)).slice(0, 3).join(' | ') || '없음');
  await ctx.close(); await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
