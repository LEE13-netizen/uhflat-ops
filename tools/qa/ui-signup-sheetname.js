// 2026-12-28 대표 결정 574 = 가("574 가 만들기"): 가입을 승인할 때 「청소표 이름」도 바로 고른다. 가짜 이름 · 가짜 계정만, 서버 함수는 대역
//   ① 키핑 신청 줄에만 칸 · 고를 것 = 오늘 청소표 이름 중 아직 안 맞는 이름(신청자 동 먼저) ② 똑같은 이름이면 묻지 않음 ③ 안 골라도 승인됨 + 안내
//   ④ 승인 → 이어서 update(clean_name만) ⑤ 이름 저장 실패 → 승인됐다고 밝히고 [다시] ⑥ 다른 활성 계정(다른 동 · 안 쓰는 계정)이 쓰는 이름 알림
//   ⑦ 직접 적기: 적고 바로 [승인] 1번 ⑧ [정보 수정]에 "아직 계정이 없는 이름"(누르면 채움) · 목록 줄에 같은 이름을 쓰는 계정(2026-12-28 청소표 위 상자에서 옮김) ⑨ 메이드 배정 0실 한 줄(영어 · 한국어) ⑩ 360 · 390 · PC 넘침 0 · 44px
//   SHOT=폴더 를 주면 그림도 남긴다
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02', SHOT = process.env.SHOT || '';
const shot = async (page, n, sel) => { if (!SHOT) return; if (sel) await page.locator(sel).first().scrollIntoViewIfNeeded(); await page.screenshot({ path: `${SHOT}/${n}.png` }); };
const P = (id, name, dept, o) => Object.assign({ user_id: id, login_id: name, name, title: '', dept_id: 'd-' + dept, role: 'staff', lead: false, active: true, pending: false, clean_name: null, home_b: null }, o || {});
const PEND = o => Object.assign({ active: false, pending: true }, o);
const STAFF = () => [
  P('head', '오본관', 'hk', { role: 'dept_admin', title: '본관 하우스키핑 팀장', home_b: 'main' }),
  P('u-old', '연습계정', 'hk', { title: '룸메이드', clean_name: '두리', home_b: 'main' }),
  P('p-1', 'Hana Test', 'hk', PEND({ home_b: 'main' })), P('p-2', '세나', 'hk', PEND({ home_b: 'main' })), P('p-3', 'Mina Test', 'hk', PEND({ home_b: 'main', title: '하우스맨' })), P('p-4', '김프론', 'fo', PEND({}))];
// 계정 목록(profiles) 대역 = 활성 계정 전부 + 직원 창 목록에는 없는 다른 동 계정
const mount = (page, who, staff, away) => page.evaluate(([who, staff, away]) => {
  const iso = new Date().toISOString(), depts = [{ id: 'd-fo', code: 'FO', name: '프론트' }, { id: 'd-hk', code: 'HK', name: '키핑' }, { id: 'd-fm', code: 'FM', name: '시설' }];
  staff.forEach(s => { s.created_at = iso; }); window.__staff = staff; window.__calls = []; window.__failName = false;
  const find = id => staff.find(x => x.user_id === id);
  window.OPS.callFn = async (fn, b) => {
    if (b.action === 'list') return { status: 200, data: { me: who.me, staff: staff.map(x => ({ ...x })), settings: {} } };
    window.__calls.push(JSON.parse(JSON.stringify(b))); const s = find(b.user_id);
    if (b.action === 'approve') Object.assign(s, { active: true, pending: false, title: b.title || s.title });
    if (b.action === 'update') { if (window.__failName) return { status: 500, data: { error: '저장하지 못했습니다.' } }; ['name', 'title', 'login_id'].forEach(k => { if (b[k] !== undefined) s[k] = b[k]; }); if (b.clean_name !== undefined) s.clean_name = b.clean_name || null; }
    return { status: 200, data: { ok: true } };
  };
  const prof = () => staff.filter(x => x.active).concat(away).map(x => ({ user_id: x.user_id, name: x.name, clean_name: x.clean_name, active: true, departments: { code: x.dept_id.slice(2).toUpperCase() } }));
  window.OPS.SB = { rpc: async () => ({ data: null, error: { message: 'x' } }), from: t => { const q = { select() { return q; }, order() { return t === 'departments' && window.__dept ? window.__dept(depts) : Promise.resolve({ data: t === 'departments' ? depts : [] }); }, in() { return Promise.resolve({ data: [] }); }, eq() { return q; }, then(r) { r({ data: t === 'profiles' ? prof() : [] }); } }; return q; } };
  window.OPS.Auth = Object.assign({ kind: 'personal', lock() {} }, who.auth);
  if (!document.querySelector('script[src="web/staff.js"]')) { const sc = document.createElement('script'); sc.src = 'web/staff.js'; document.body.appendChild(sc); }
}, [who, staff, away]);
const HEAD = { me: { user_id: 'head', role: 'dept_admin', dept_id: 'd-hk' }, auth: { uid: 'head', name: '오본관', dept: 'HK', role: 'dept_admin', title: '본관 하우스키핑 팀장', owner: false, head: true, lead: false, admin: true, allowed: ['HK'], homeB: 'main' } };
const OWNER = { me: { user_id: 'owner1', role: 'super_admin', dept_id: 'd-mg' }, auth: { uid: 'owner1', name: '관리자', dept: 'MG', role: 'super_admin', owner: true, head: false, lead: false, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] } };
const AWAY = [P('u-away', '신관직원', 'hk', { clean_name: '다온', home_b: 'annex' })];
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
const panel = async page => { await page.waitForTimeout(700); await page.evaluate(() => { const x = document.createElement('button'); x.dataset.staffopen = 'staff'; document.body.appendChild(x); x.click(); x.remove(); }); await page.waitForTimeout(800); await closeDlg(page); };
const sheet = (page, day, map) => page.evaluate(async ([D, map]) => { const g = window.__guardRole; window.__guardRole = 'FO'; const d = (await window.OPS.Store.get('roomDays', D)) || {}; d.assign = map; await window.OPS.Store.set('roomDays', D, d); window.__guardRole = g || ''; }, [day, map]).then(() => page.waitForTimeout(500));
const row = (page, id) => page.evaluate(id => { const t = document.querySelector(`#spPend tr[data-pu="${id}"]`); if (!t) return null; const s = t.querySelector('.sp-cs');
  return { t: t.innerText.replace(/\s+/g, ' '), groups: s ? [...s.querySelectorAll('optgroup')].map(g => g.label + ': ' + [...g.children].map(o => o.textContent).join(',')) : null, flat: s ? [...s.children].filter(o => o.tagName === 'OPTION').map(o => o.textContent) : null, note: (t.querySelector('.sp-cnn') || {}).innerText || '', auto: !!t.querySelector('.sp-cna') }; }, id);
const calls = page => page.evaluate(() => window.__calls.splice(0));
const msg = page => page.evaluate(() => [...document.querySelectorAll('#staffPanel .sp-msg')].map(e => e.innerText.replace(/\s+/g, ' ').trim()).join(' | '));
const approve = async (page, id) => { await page.locator(`#spPend tr[data-pu="${id}"] [data-sp="approve"]`).click(); await page.waitForTimeout(800); };
const fit = page => page.evaluate(() => { const b = document.querySelector('#staffPanel'), p = document.querySelector('#spPend'), w = p.getBoundingClientRect(), sc = p.querySelector('.scroll');
  const out = [...p.querySelectorAll('td *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > w.right + 1 || r.left < w.left - 1); }).map(e => e.className || e.tagName);
  const low = [...p.querySelectorAll('button,select,input')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 43.5; }).map(e => (e.className || e.tagName) + Math.round(e.getBoundingClientRect().height));
  return { over: b.scrollWidth - b.clientWidth, scroll: sc ? sc.scrollWidth - sc.clientWidth : 0, out, low }; });
(async () => {
  const b = await chromium.launch(), logs = [];
  const boot = async (o, who, staff, away) => { const x = await open(b, Object.assign({ role: 'hk', time: D + 'T10:00:00+09:00' }, o)); logs.push(x.log); await mount(x.page, who, staff || STAFF(), away || AWAY); return x.page; };
  { // 부서장 · PC
    const page = await boot({}, HEAD);
    const ids = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; const f = p => Object.keys(r).filter(k => k.startsWith(p)).sort(); return { m: f('main-'), a: Object.keys(r).filter(k => !k.startsWith('main-')).sort() }; }, D);
    const [m1, m2, m3, m4, m5] = ids.m, [a1, a2] = ids.a;
    const S1 = { [m1]: '하나', [m2]: '두리', [m3]: '세나', [m4]: '미나/하나', [m5]: '다온', [a1]: '가람', [a2]: '가람' };
    await sheet(page, D, S1); await panel(page);
    let r = await row(page, 'p-1');
    rec('① 고를 것: 오늘 청소표 · 신청자 동(본관) 이름 먼저 → 다른 동 → 이름과 같음 · 직접 적기', !!r && /^오늘 청소표 · 본관: 미나,하나$/.test(r.groups[0]) && /다른 동: 가람$/.test(r.groups[1]) && r.flat[0] === '청소표 이름 고르기' && r.flat.includes('이름과 같음 (Hana Test)') && r.flat.includes('직접 적기'), JSON.stringify(r));
    rec('① 저절로 고르지 않음(짐작 금지) · 안 고르면 "안 보입니다" 한 줄', await page.locator('#spPend tr[data-pu="p-1"] .sp-cs').inputValue() === '' && /안 정하면 방이 안 보입니다/.test(r.note), r.note);
    rec('⑥ 다른 계정이 쓰는 이름은 따로 묶고 그 계정 이름을 보임(같은 동 · 다른 동 계정)', /이미 다른 계정이 쓰는 이름: 다온 \(신관직원\),두리 \(연습계정\),세나 \(승인 대기\)/.test(r.groups[2] || ''), r.groups[2] || '없음');
    const r2 = await row(page, 'p-2'); rec('② 가입 이름 = 청소표 이름 → "이름과 같음" · 묻지 않음', r2.auto && !r2.groups, r2.t);
    const r3 = await row(page, 'p-3'); rec('① 하우스맨도 칸이 보이고, 급한 안내 대신 "안 정해도 됩니다"', !!r3.groups && /안 정해도 됩니다/.test(r3.note), r3.note);
    const r4 = await row(page, 'p-4'); rec('① 프론트 신청 줄에는 칸 없음', !!r4 && !r4.groups && !r4.auto, r4 && r4.t);
    const sel = id => page.locator(`#spPend tr[data-pu="${id}"] .sp-cs`), ttl = id => page.locator(`#spPend tr[data-pu="${id}"] .sp-pt`);
    await sel('p-1').selectOption('n:두리'); await page.waitForTimeout(200); r = await row(page, 'p-1');
    rec('⑥ 이미 쓰는 이름을 고르면 누구 계정인지 · 어떻게 할지 알림(막지 않음)', /이미 연습계정 계정이 쓰는/.test(r.note) && /정보 수정/.test(r.note), r.note);
    await shot(page, 'pc-head-dup', '#spPend');
    await sel('p-1').selectOption('n:하나'); await page.waitForTimeout(200); await ttl('p-1').selectOption('룸메이드'); await page.waitForTimeout(200);
    rec('고른 이름은 직함을 바꿔도 남음', await sel('p-1').inputValue() === 'n:하나', await sel('p-1').inputValue());
    await shot(page, 'pc-head-pick', '#spPend');
    const f = await fit(page); rec('⑩ PC: 넘침 0', f.over <= 0 && f.scroll <= 0 && !f.out.length, JSON.stringify(f));
    await calls(page); await approve(page, 'p-1'); let c = await calls(page), m = await msg(page);
    rec('④ 승인 → 이어서 update에 clean_name만', c.length === 2 && c[0].action === 'approve' && !('clean_name' in c[0]) && JSON.stringify(c[1]) === JSON.stringify({ action: 'update', user_id: 'p-1', clean_name: '하나' }), JSON.stringify(c));
    rec('④ 결과 한 줄: 승인 + 청소표 이름', /승인했습니다/.test(m) && /청소표 이름 「하나」\(으\)로 맞췄습니다/.test(m) && !/다만/.test(m), m);
    r = await row(page, 'p-3'); rec('④ 방금 맞춘 이름은 다음 신청 줄에서 "이미 쓰는 이름"으로', !/본관: .*하나/.test(r.groups[0]) && r.groups.some(g => /이미 다른.*하나 \(Hana Test\)/.test(g)), JSON.stringify(r.groups));
    await ttl('p-2').selectOption('룸메이드'); await page.waitForTimeout(200); await approve(page, 'p-2'); c = await calls(page);
    rec('② 이름이 같은 신청은 승인 1번으로 끝(update 없음)', c.length === 1 && c[0].action === 'approve', JSON.stringify(c));
    // ⑤ 실패 → [다시]
    await page.evaluate(() => { window.__failName = true; }); await sel('p-3').selectOption('n:미나'); await page.waitForTimeout(200); await approve(page, 'p-3'); m = await msg(page);
    rec('⑤ 이름 저장 실패: "승인은 됐지만" + 까닭 + [다시]', /승인했습니다/.test(m) && /승인은 됐지만 청소표 이름 「미나」/.test(m) && await page.locator('[data-sp="cnretry"]').count() === 1 && !(await row(page, 'p-3')), m);
    await shot(page, 'pc-head-retry');
    await page.locator('[data-sp="cnretry"]').click(); await page.waitForTimeout(700);
    rec('⑤ 다시 실패하면 줄이 남음', await page.locator('[data-sp="cnretry"]').count() === 1, await msg(page));
    await page.evaluate(() => { window.__failName = false; }); await calls(page); await page.locator('[data-sp="cnretry"]').click(); await page.waitForTimeout(700); c = await calls(page);
    rec('⑤ [다시] → 이름만 저장하고 줄이 사라짐(승인을 또 부르지 않음)', c.length === 1 && c[0].action === 'update' && c[0].clean_name === '미나' && await page.locator('[data-sp="cnretry"]').count() === 0, JSON.stringify(c) + ' ' + await msg(page));
    // ⑥ 정보 수정에서도 알림
    await page.locator('#staffPanel [data-sp="edit"][data-u="p-2"]').click(); await page.waitForTimeout(200); await page.fill('#spEdit input[name="clean_name"]', '두리'); await page.locator('#spEdit button.main').click(); await page.waitForTimeout(700); m = await msg(page);
    rec('⑥ [정보 수정]에서 다른 계정이 쓰는 이름 → 저장하고 알림', /이미 연습계정 계정이 쓰는/.test(m) && await page.evaluate(() => window.__staff.find(x => x.user_id === 'p-2').clean_name) === '두리', m);
    // ⑧ 2026-12-28 대표 지시로 청소표 위 상자를 없애고, 거기에만 있던 것을 직원 창으로
    await page.evaluate(() => { document.querySelector('#staffPanel [data-sp="close"]').click(); const s = document.querySelector('[data-duty="start"][data-dutyb="main"]'); if (s) s.click(); }); await page.waitForTimeout(700); await closeDlg(page);
    await sheet(page, D, Object.assign({}, S1, { [m5]: '보라' })); await page.evaluate(() => document.querySelector('[data-tab="svc"]').click()); await page.waitForTimeout(700);
    rec('⑧ 청소표 위 「계정 없는 이름」 상자 없음', await page.locator('.asgap,[data-asgmatch]').count() === 0, '');
    await panel(page); const tw = await page.evaluate(() => [...document.querySelectorAll('#staffPanel .sp-twin')].map(e => e.closest('tr').querySelector('b').textContent + ': ' + e.textContent.replace(/\s+/g, ' ')));
    rec('⑧ 직원 목록: 같은 이름(두리)을 쓰는 계정 줄에 표시', tw.length >= 1 && tw.every(x => /「두리」/.test(x) && /계정도 씀/.test(x)) && /연습계정/.test(tw.join()), tw.join(' | '));
    await page.locator('#staffPanel [data-sp="edit"][data-u="p-2"]').click(); await page.waitForTimeout(250);
    const fr = await page.evaluate(() => [...document.querySelectorAll('#spEdit [data-sp="cnfill"]')].map(e => e.textContent)); await shot(page, 'pc-head-edit', '#spEdit');
    rec('⑧ [정보 수정]: 아직 계정이 없는 이름(보라)만 · 이미 쓰는 이름은 없음', fr.includes('보라') && !fr.some(x => /하나|미나|두리/.test(x)), fr.join());
    await calls(page); await page.locator('#spEdit [data-sp="cnfill"][data-v="보라"]').click(); await page.waitForTimeout(150); const nv = await page.inputValue('#spEdit input[name="clean_name"]'), c0 = (await calls(page)).length;
    await page.locator('#spEdit button.main').click(); await page.waitForTimeout(700); c = await calls(page);
    rec('⑧ 이름을 누르면 칸에 채워지기만 하고, [저장]을 눌러야 저장', nv === '보라' && c0 === 0 && c.length >= 1 && c[0].action === 'update' && c[0].clean_name === '보라', JSON.stringify([nv, c0, c]));
  }
  { // 2027-01-01 대표 지시: 책임자도 자기 부서 가입 신청을 승인(그 밖의 계정 일은 없음) — 서버는 신청만 돌려준다
    const LEAD = { me: { user_id: 'ld', role: 'staff', dept_id: 'd-hk' }, auth: { uid: 'ld', name: '문책임', dept: 'HK', role: 'staff', title: '하우스맨', owner: false, head: false, lead: true, admin: false, allowed: ['HK'], homeB: 'main', hbKnown: true } };
    for (const mobile of [false, true]) {
      const page = await boot({ mobile }, LEAD, STAFF().filter(x => x.pending && x.dept_id === 'd-hk')), T = mobile ? '휴대폰' : 'PC';
      const rm = await page.evaluate(D => Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}).filter(k => k.startsWith('main-'))[0], D);
      await sheet(page, D, { [rm]: '하나' });
      await page.evaluate(() => { document.querySelectorAll('#staffBtn').forEach(b => b.remove()); window.OPS_STAFF.mount(); }); await page.waitForFunction(() => window.OPS_STAFF.pendingN === 3, null, { timeout: 8000 });
      await panel(page);
      const v = await page.evaluate(() => { const b = document.querySelector('#staffPanel'); return { btn: document.querySelector('#staffBtn').textContent, head: b.querySelector('.sp-head b').textContent, rows: b.querySelectorAll('#spPend tr[data-pu]').length, cards: b.querySelectorAll('.sp-card').length, other: b.querySelectorAll('#spAddBox,.sp-tabs,[data-sp="reset_pin"],[data-sp="delete"],[data-sp="set_lead"],[data-sp="set_active"],[data-sp="edit"]').length, ttl: [...b.querySelector('.sp-pt').options].map(o => o.textContent).join() }; });
      rec(`⑫ 책임자 ${T}: 「가입 승인」 단추 · 숫자, 신청 3건만 · 다른 계정 단추 없음`, v.btn === '가입 승인3' && v.head === '가입 승인' && v.rows === 3 && v.cards === 1 && v.other === 0, JSON.stringify(v));
      rec(`⑫ 책임자 ${T}: 줄 수 있는 직함 = 룸메이드 · 룸메이드 간편 · 하우스맨`, v.ttl === '직함 고르기,룸메이드,룸메이드 간편,하우스맨', v.ttl);
      await page.locator('#spPend tr[data-pu="p-1"] .sp-cs').selectOption('n:하나'); await page.waitForTimeout(200); await page.locator('#spPend tr[data-pu="p-1"] .sp-pt').selectOption('룸메이드'); await page.waitForTimeout(200);
      await shot(page, (mobile ? 'ph' : 'pc') + '-lead'); const f = await fit(page); rec(`⑫ 책임자 ${T}: 넘침 0`, f.over <= 0 && f.scroll <= 0 && !f.out.length && (!mobile || !f.low.length), JSON.stringify(f));
      await calls(page); await approve(page, 'p-1'); const c = await calls(page), m = await msg(page);
      rec(`⑫ 책임자 ${T}: 승인 1번에 직함 · 청소표 이름까지(따로 고치기 없음)`, c.length === 1 && c[0].action === 'approve' && c[0].title === '룸메이드' && c[0].clean_name === '하나' && !('role' in c[0]) && /승인했습니다/.test(m) && /「하나」/.test(m), JSON.stringify(c) + ' ' + m);
      await page.locator('#spPend tr[data-pu="p-3"] [data-sp="reject"]').click(); await page.waitForTimeout(700); rec(`⑫ 책임자 ${T}: 거절`, (await calls(page)).some(x => x.action === 'reject' && x.user_id === 'p-3'), '');
    }
  }
  { // ⑬ 2027-01-01 대표 지시 634: 직함 「룸메이드 간편」 — 승인 · 정보 수정 · 직접 추가에서 고름, 담당 동이 비면 먼저 고르게, 룸메이드와 똑같이 다룸
    const EZ = '룸메이드 간편', S = STAFF().concat([P('e-1', '가메이드', 'hk', { title: '룸메이드', clean_name: '두울', home_b: 'main' }), P('e-3', '다메이드', 'hk', { title: '룸메이드' }), P('p-9', '새신청', 'hk', PEND({}))]), page = await boot({ role: 'mg' }, OWNER, S); await panel(page);
    const ed = async id => { await page.locator(`#staffPanel [data-sp="edit"][data-u="${id}"]`).click(); await page.waitForTimeout(250); }, save = async () => { await page.locator('#spEdit button.main').click(); await page.waitForTimeout(700); return (await calls(page)).filter(x => x.action === 'update'); }; await calls(page);
    await ed('e-1'); rec('⑬ 정보 수정: 직함 목록 · 「메이드 화면」 칸은 없음', JSON.stringify(await page.locator('#spETitle option').allInnerTexts()) === JSON.stringify(['직함 고르기', '룸메이드', EZ, '하우스맨', '본관 하우스키핑 팀장', '신관 하우스키핑 팀장']) && await page.locator('#spEdit select[name="easy_ui"]').count() === 0, (await page.locator('#spETitle option').allInnerTexts()).join());
    await page.locator('#spETitle').selectOption(EZ); await shot(page, 'pc-title', '#spEdit'); rec('⑬ 고르면 무슨 화면인지 한 줄', /글자가 크고/.test(await page.locator('#spEGrade').innerText())); let c = await save(), m = await msg(page);
    rec('⑬ 저장 → 직함으로 나감 · 권한은 안 바뀜 · 다시 열라는 안내', c.length === 1 && c[0].title === EZ && c[0].home_b === 'main' && /다시 열면 간편 화면/.test(m) && !/직함 다시 고르기|직함 기준/.test(await page.locator('#staffPanel tr', { hasText: '가메이드' }).first().innerText()), m);
    await ed('e-1'); await page.locator('#spETitle').selectOption('룸메이드'); c = await save(); rec('⑬ 룸메이드로 되돌리면 보통 화면', c[0].title === '룸메이드' && /다시 열면 보통 화면/.test(await msg(page)));
    await ed('e-3'); await page.locator('#spETitle').selectOption(EZ); await page.locator('#spEdit input[name="clean_name"]').fill('적던글'); c = await save(); rec('⑬ 담당 동이 비었으면 저장하지 않고 고르게 · 적던 글 그대로', !c.length && /담당 동을 먼저/.test(await page.locator('#spEdit').innerText()) && await page.locator('#spEdit input[name="clean_name"]').inputValue() === '적던글');
    await page.locator('#spEdit select[name="home_b"]').selectOption('annex'); c = await save(); rec('⑬ 동을 고르면 저장됨', c.length === 1 && c[0].home_b === 'annex' && c[0].title === EZ);
    const ap = async (id, t) => { await page.locator(`#spPend tr[data-pu="${id}"] .sp-pt`).selectOption(t); await page.waitForTimeout(250); const n = await page.locator(`#spPend tr[data-pu="${id}"] .sp-cnn`).innerText().catch(() => ''); await approve(page, id); return [n, (await calls(page)).filter(x => x.action === 'approve')]; };
    let [n, a] = await ap('p-1', EZ); rec('⑬ 가입 승인: 직함 그대로 나감 · 청소표 이름 안내는 룸메이드와 같음', a.length === 1 && a[0].title === EZ && /방이 안 보입니다/.test(n) && /청소표 이름은 아직/.test(await msg(page)), n); [n, a] = await ap('p-9', EZ); rec('⑬ 가입 승인: 담당 동이 빈 신청은 승인하지 않고 까닭을 말함', !a.length && /담당 동이 비어/.test(await msg(page)), await msg(page));
    await page.locator('#spAddBox summary').click(); await page.waitForTimeout(300); const q = s => page.locator('#spAdd ' + s); await q('#spDept').selectOption('HK'); await page.waitForTimeout(200); await q('input[name="name"]').fill('새메이드'); await q('#spTitle').selectOption(EZ); await page.waitForTimeout(200); await q('button.main').click(); await page.waitForTimeout(400);
    rec('⑬ 직접 추가: 담당 동이 비면 만들지 않음 · 이름 그대로', !(await calls(page)).length && /담당 동을 먼저/.test(await page.locator('#spAdd').innerText()) && await q('input[name="name"]').inputValue() === '새메이드'); await q('select[name="home_b"]').selectOption('main'); await shot(page, 'pc-add', '#spAdd'); await q('button.main').click(); await page.waitForTimeout(700);
    c = (await calls(page)).filter(x => x.action === 'create'); rec('⑬ 직접 추가: 직함 · 담당 동이 한 번에', c.length === 1 && c[0].title === EZ && c[0].home_b === 'main', await msg(page));
  }
  { // 오늘 청소표가 비면 가장 최근 것 · OWNER가 부서를 바꾸면 칸이 따라감
    const page = await boot({ role: 'mg' }, OWNER), rm = await page.evaluate(D => Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}).filter(k => k.startsWith('main-'))[0], D);
    await page.evaluate(async () => { window.__guardRole = 'FO'; const all = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}'); for (const k in all) if (all[k].assign) await window.OPS.Store.set('roomDays', k, Object.assign({}, all[k], { assign: {} })); window.__guardRole = ''; });
    await sheet(page, '2026-12-01', { [rm]: '하나' }); await sheet(page, '2026-12-03', { [rm]: '내일이름' }); await panel(page);
    let r = await row(page, 'p-1'); rec('① 오늘 청소표에 담당이 없으면 가장 최근 청소표(내일 것은 안 씀)', /12\/01 청소표/.test(r.groups[0]) && /하나/.test(r.groups[0]) && !/내일이름/.test(JSON.stringify(r.groups)), JSON.stringify(r.groups));
    await page.locator('#spPend tr[data-pu="p-4"] .sp-pd').selectOption('HK'); await page.waitForTimeout(250); r = await row(page, 'p-4');
    rec('① OWNER가 신청 부서를 키핑으로 바꾸면 칸이 생김', !!r.groups, r.t);
    await page.locator('#spPend tr[data-pu="p-1"] .sp-pd').selectOption('FO'); await page.waitForTimeout(250); r = await row(page, 'p-1');
    rec('① 키핑 신청을 프론트로 바꾸면 칸이 없어짐', !r.groups, r.t);
  }
  { // 2026-12-28 시험 DB 확인에서 찾음: 승인 대기 수를 세며 먼저 받은 목록이 부서 목록보다 빠를 때
    const page = await boot({}, HEAD); await page.waitForTimeout(700);
    // 진짜 순서대로: mount → 1.5초 뒤 승인 대기 수를 세며 직원 목록만 먼저 받아 둠 → 창을 엶
    await page.evaluate(() => { document.querySelectorAll('#staffBtn').forEach(b => b.remove()); window.OPS_STAFF.mount(); }); await page.waitForFunction(() => window.OPS_STAFF.pendingN === 4, null, { timeout: 8000 });
    const look = () => page.evaluate(() => { const b = document.querySelector('#staffPanel'); return { t: b.innerText.replace(/\s+/g, ' ').slice(0, 200), row: !!b.querySelector('#spPend tr[data-pu]'), ok: !!b.querySelector('[data-sp="approve"]') }; });
    await page.evaluate(() => { window.__dept = d => new Promise(r => { window.__deptGo = () => r({ data: d }); }); }); await panel(page); let v = await look();
    rec('⑪ 부서 목록이 오기 전: "불러오는 중"만 — 틀린 직함 안내 · [승인] 없음', /불러오는 중/.test(v.t) && !v.row && !v.ok && !/관리자\(OWNER\)만/.test(v.t), JSON.stringify(v));
    await page.evaluate(() => window.__deptGo()); await page.waitForTimeout(700); const r = await row(page, 'p-1');
    rec('⑪ 오면 신청 줄과 「청소표 이름」 칸이 함께 나옴', !!r && !!r.groups && !/관리자\(OWNER\)만/.test(r.t), r && r.t);
    // 승인 뒤 다시 읽다 부서 목록만 실패해도 승인 결과가 남음
    await page.evaluate(() => { window.__dept = () => Promise.resolve({ data: null, error: { message: 'x' } }); }); await closeDlg(page); await page.locator('#spPend tr[data-pu="p-2"] .sp-pt').selectOption('룸메이드'); await page.waitForTimeout(200); await approve(page, 'p-2'); const m = await msg(page); v = await look();
    rec('⑪ 승인 뒤 부서 목록만 못 읽어도 승인 결과 글과 목록이 남음', /승인했습니다/.test(m) && v.row, m);
    const p2 = await boot({}, HEAD); await p2.waitForTimeout(700); await p2.evaluate(() => { window.__dept = () => Promise.resolve({ data: null, error: { message: 'x' } }); }); await panel(p2); const e = await p2.evaluate(() => document.querySelector('#staffPanel').innerText.replace(/\s+/g, ' '));
    rec('⑪ 처음부터 못 읽으면 까닭과 할 일을 말함', /부서 목록을 읽지 못했습니다/.test(e) && /다시 열어/.test(e) && !/불러오는 중/.test(e), e.slice(0, 120));
  }
  for (const w of [390, 360]) { // 부서장 · 휴대폰
    const page = await boot({ mobile: true }, HEAD); await page.setViewportSize({ width: w, height: 844 });
    const ids = await page.evaluate(D => Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}).filter(k => k.startsWith('main-')).sort(), D);
    await sheet(page, D, { [ids[0]]: '하나', [ids[1]]: '두리', [ids[2]]: '세나', [ids[3]]: '미나' }); await panel(page);
    await shot(page, `phone-${w}-head`, '#spPend tr[data-pu]');
    const tr = page.locator('#spPend tr[data-pu="p-1"]');
    await tr.locator('.sp-pt').selectOption('룸메이드'); await page.waitForTimeout(200); await tr.locator('.sp-cs').selectOption('type'); await page.waitForTimeout(250);
    rec(`⑦ ${w}: [직접 적기]를 고르면 칸이 열리고 바로 적을 수 있음`, await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('sp-ct')), '');
    await page.keyboard.type('두리'); await page.waitForTimeout(150); const n1 = (await row(page, 'p-1')).note;
    await tr.locator('.sp-ct').fill('새이름'); const f = await fit(page);
    rec(`⑥ ${w}: 직접 적은 이름도 다른 계정과 겹치면 알림`, /이미 연습계정/.test(n1), n1);
    rec(`⑩ ${w}: 넘침 0 · 옆으로 밀지 않음 · 44px`, f.over <= 0 && f.scroll <= 0 && !f.out.length && !f.low.length, JSON.stringify(f));
    await calls(page); await approve(page, 'p-1'); const c = await calls(page);
    rec(`⑦ ${w}: 적고 바로 [승인] 1번 → 승인 + 이름 저장`, c.length === 2 && c[1].clean_name === '새이름', JSON.stringify(c));
    // ③ 안 고르고 승인
    const t2 = page.locator('#spPend tr[data-pu="p-3"]'); await t2.locator('.sp-pt').selectOption('룸메이드'); await page.waitForTimeout(200); await approve(page, 'p-3'); const c2 = await calls(page), m = await msg(page);
    rec(`③ ${w}: 안 골라도 승인됨(update 없음) · 어디서 정하는지 안내`, c2.length === 1 && c2[0].action === 'approve' && /아직 안 정했습니다/.test(m) && /정보 수정/.test(m), m);
  }
  for (const [w, en] of [[390, true], [360, false], [360, true]]) { // ⑨ 메이드 배정 0실
    const me = P('m-1', 'Hana Test', 'hk', { title: '룸메이드', home_b: 'main' });
    const page = await boot({ mobile: true }, { me: { user_id: 'm-1', role: 'staff', dept_id: 'd-hk' }, auth: { uid: 'm-1', name: 'Hana Test', dept: 'HK', role: 'staff', title: '룸메이드', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], homeB: 'main' } }, [me], []); await page.setViewportSize({ width: w, height: 844 });
    const ids = await page.evaluate(D => Object.keys((JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}).filter(k => k.startsWith('main-')).sort(), D);
    await sheet(page, D, { [ids[0]]: '하나' }); await closeDlg(page);
    await page.evaluate(() => { const s = document.querySelector('#fsView [data-duty="start"]'); if (s) s.click(); }); await page.waitForTimeout(800); await closeDlg(page);
    if (en) { await page.locator('[data-fslang]').click(); await page.waitForTimeout(700); }
    const v = await page.evaluate(() => { const e = document.querySelector('#fsView .fswait'); return e ? { t: e.innerText.replace(/\s+/g, ' '), n: e.querySelectorAll('.fsnm').length, over: document.documentElement.scrollWidth - document.documentElement.clientWidth } : null; });
    const EN = /Got rooms today but can't see them\? Ask your team leader to match your name on the cleaning sheet\./, KO = /배정을 받았는데 방이 안 보이면, 부서장에게 「청소표 이름」을 맞춰 달라고 하세요/;
    rec(`⑨ ${w} ${en ? '영어' : '한국어'} 화면: 배정 0실 한 줄${en ? '(한글 없음)' : '(한국어 + 영어)'} · 넘침 0`, !!v && EN.test(v.t) && (en ? v.n === 1 && !/[가-힣]/.test(v.t) : KO.test(v.t)) && v.over <= 0, JSON.stringify(v));
    await shot(page, `phone-${w}-maid-${en ? 'en' : 'ko'}`);
    if (!en) { await page.evaluate(async () => { window.__staff[0].clean_name = '하나'; await window.OPS.rosterReload(); }); await page.waitForTimeout(700);
      const n = await page.evaluate(() => ({ r: document.querySelectorAll('#fsView .fsrow').length, w: document.querySelectorAll('#fsView .fsnm').length })); rec('⑨ 이름을 맞추면 방이 보이고 그 한 줄은 없음', n.r + n.w > 0 && n.w === 0, JSON.stringify(n)); }
  }
  const bad = logs.flat().filter(l => /pageerror/.test(l)); rec('화면 오류 없음', !bad.length, bad.slice(0, 3).join(' | ') || '0');
  await b.close(); const f = R.filter(x => !x).length; console.log(f ? `errors ${f}` : 'ALL PASS'); process.exit(f ? 1 : 0);
})();
