// 2026-12-18 v3 남은 칸(Ops 10기 — docs/v3-적용-전수표.md): 설정의 직원 창 · 재고 K(「린넨 · 세탁」 — 인스펙 항목 · 폐기 적기 · 세탁 대조 · 장부)
//   모양만, 기능 · 순서 · 권한 · 누름 수 그대로. PC · 휴대폰 × 주간 · 다크: v3 규칙(tools/qa/v3-rules.js) 걸림 0 · 옆 넘침 0 · 휴대폰 누르는 칸 44
//   가짜 이름 · 가짜 계정만(직원 관리 서버 함수는 시험 안 대역 — ui-home-b.js와 같은 방식)
const { open, chromium } = require('./ui-common.js');
const { audit, group } = require('./v3-rules.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 400)}`); };
const SHOT = process.env.SHOT;
const show = a => a.cand + '곳 중 ' + a.bad + ' · ' + group(a.items).slice(0, 6).map(i => i.k + ' ' + i.el + ' ' + i.d + (i.txt ? ' «' + i.txt + '»' : '')).join(' / ');
const geo = (page, sel) => page.evaluate(sel => { const root = document.querySelector(sel) || document.body; return { ov: document.documentElement.scrollWidth - innerWidth,
  small: innerWidth <= 600 ? [...root.querySelectorAll('button, select, input:not([type=hidden]):not([type=checkbox]):not([type=radio])')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 43.5 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('details:not([open])'); }).map(e => (e.className || e.tagName) + '«' + (e.textContent || e.value || '').trim().slice(0, 10) + '»:' + Math.round(e.getBoundingClientRect().height)).slice(0, 6) : [] }; }, sel);
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g; }); await page.waitForTimeout(600); };
const noDlg = async page => { await page.waitForTimeout(300); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const P = (id, name, dept, o) => Object.assign({ user_id: id, login_id: name, name, title: '', dept_id: 'd-' + dept, role: 'staff', lead: false, active: true, pending: false }, o || {});
const mount = (page, me, auth, staff) => page.evaluate(([me, auth, staff]) => {
  const iso = new Date().toISOString(), depts = [{ id: 'd-fo', code: 'FO', name: '프론트' }, { id: 'd-hk', code: 'HK', name: '키핑' }, { id: 'd-fm', code: 'FM', name: '시설' }, { id: 'd-mg', code: 'MG', name: '관리자' }];
  staff.forEach(s => { s.created_at = iso; });
  window.OPS.callFn = async (fn, b) => b.action === 'list' ? { status: 200, data: { me, staff: staff.map(x => ({ ...x })), settings: {} } } : { status: 200, data: { ok: true } };
  const q = { select() { return q; }, order() { return Promise.resolve({ data: depts }); }, eq() { return q; }, then(r) { r({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = auth;
  if (!document.querySelector('script[src="web/staff.js"]')) { const sc = document.createElement('script'); sc.src = 'web/staff.js'; document.body.appendChild(sc); }
}, [me, auth, staff]);

(async () => {
  const b = await chromium.launch();
  for (const [mobile, t] of (process.env.ONE ? [[false, 'day']] : [[false, 'day'], [false, 'night'], [true, 'day'], [true, 'night']])) {
    const tag = (mobile ? '휴대폰' : 'PC') + ' · ' + (t === 'day' ? '주간' : '다크'), sf = (mobile ? 'phone' : 'pc') + '-' + t;
    // ① 직원 창(OWNER가 열기 · [정보 수정] 열림)
    { const { ctx, page, log } = await open(b, { role: 'mg', mobile });
      await page.evaluate(t => localStorage.setItem('opsFrameUi:theme', t), t); await page.reload(); await page.waitForTimeout(800);
      { const k = page.locator('#lock button:visible', { hasText: '관리자' }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(500); } }
      const staff = [P('owner1', '관리자', 'mg', { role: 'super_admin', title: '관리자' }), P('u-h', '다팀장', 'hk', { role: 'dept_admin', title: '하우스키핑 팀장', home_b: 'main' }), P('u-r1', '라메이드', 'hk', { title: '룸메이드', home_b: null }), P('u-f', '마프론', 'fo', { title: '프론트' }), P('u-p', '바대기', 'fo', { active: false, pending: true })];
      await mount(page, { user_id: 'owner1', role: 'super_admin', dept_id: 'd-mg' }, { kind: 'personal', uid: 'owner1', name: '관리자', dept: 'MG', owner: true, head: false, lead: false, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] }, staff);
      await page.waitForTimeout(600);
      await page.evaluate(() => { const x = document.createElement('button'); x.dataset.staffopen = 'staff'; document.body.appendChild(x); x.click(); }); await page.waitForTimeout(900);
      const has = await page.evaluate(() => !!document.getElementById('staffPanel'));
      rec(`${tag} 직원 창 열림`, has);
      if (has) {
        const a = await audit(page, '#staffPanel'); rec(`${tag} 직원 창 목록 v3 걸림 0`, a.cand > 0 && a.bad === 0, show(a));
        if (SHOT) await page.locator('#staffPanel').screenshot({ path: `${SHOT}/staff-${sf}.png` }).catch(() => {});
        const ed = page.locator('#staffPanel [data-sp="edit"][data-u="u-r1"]');
        if (await ed.count()) { await ed.click(); await page.waitForTimeout(400);
          const e = await audit(page, '#staffPanel'); rec(`${tag} 직원 창 [정보 수정] v3 걸림 0`, e.cand > 0 && e.bad === 0, show(e));
          if (SHOT) await page.locator('#staffPanel').screenshot({ path: `${SHOT}/staff-edit-${sf}.png` }).catch(() => {}); }
        else rec(`${tag} 직원 창 [정보 수정] 단추`, false, '없음');
        const g = await geo(page, '#staffPanel'); rec(`${tag} 직원 창 옆 넘침 0 · 휴대폰 누르는 칸 44`, g.ov <= 0 && !g.small.length, JSON.stringify(g));
      }
      rec(`${tag} 직원 창 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | '));
      await ctx.close(); }
    // ② 재고 K(「린넨 · 세탁」, 키핑 부서장)
    { const { ctx, page: Pg, log } = await open(b, { role: 'hk', mobile, time: '2026-12-02T10:00:00+09:00' });
      await Pg.evaluate(t => localStorage.setItem('opsFrameUi:theme', t), t); await Pg.reload(); await Pg.waitForTimeout(800);
      { const k = Pg.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await k.count()) { await k.click(); await Pg.waitForTimeout(500); } }
      await Pg.evaluate(async () => { const H = window.OPS.HkInsp; let c = H.addItems({}, H.parsePaste(Array.from({ length: 6 }, (_, i) => `가짜 항목 ${i + 1}`).join('\n'))).cfg; window.__guardRole = 'MG'; try { await window.OPS.Store.set('linenCfg', H.DOC, H.forSave(c, null, { on: true }, '2026-12-02')); } catch (e) {} window.__guardRole = ''; });
      await Pg.evaluate(o => { const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } }; window.OPS.SB = { from: () => q };
        window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'dept_admin', owner: false, head: true, lead: false, admin: true, allowed: ['HK'], hbKnown: true, homeB: 'main', lock() {} }, o); const n = document.getElementById('myName'); if (n) n.value = o.name; }, { uid: 'u-h', name: '다팀장', title: '본관 하우스키핑 팀장' });
      await paint(Pg); await noDlg(Pg);
      await Pg.evaluate(() => { const t = document.querySelector('[data-tab="desk"]'); if (t) t.click(); }); await Pg.waitForTimeout(800); await noDlg(Pg);
      await Pg.evaluate(() => document.querySelectorAll('#view details').forEach(d => { d.open = true; })); await Pg.waitForTimeout(300);
      const a = await audit(Pg, '#view'); rec(`${tag} 린넨 · 세탁(재고 K) v3 걸림 0`, a.cand > 0 && a.bad === 0, show(a));
      const g = await geo(Pg, '#view'); rec(`${tag} 린넨 · 세탁 옆 넘침 0 · 휴대폰 누르는 칸 44`, g.ov <= 0 && !g.small.length, JSON.stringify(g));
      if (SHOT) await Pg.screenshot({ path: `${SHOT}/desk-${sf}.png`, fullPage: true });
      rec(`${tag} 린넨 · 세탁 오류 없음`, !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | '));
      await ctx.close(); }
  }
  await b.close();
  const f = R.filter(x => !x).length;
  console.log(f ? `결과: 실패 ${f} / ${R.length}` : `결과: 통과 ${R.length}`);
  process.exit(f ? 1 : 0);
})().catch(e => { console.log('[FAIL] 시험 중단 — ' + (e && e.message || e)); process.exit(1); });
