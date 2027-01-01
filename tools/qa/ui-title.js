// 2026-12-04 2단계: 직급 → 직함(부서별 고정 목록) · 직함을 고르면 권한 등급이 자동으로 정해진다 (docs/운영투입-감사-기준.md 6장)
//   권한 이름: 일반 · 책임자 · 부서장 · 관리자(OWNER). 저장 값(role · lead)과 서버 함수(staff-admin)는 그대로 — 화면이 직함에 맞는 요청을 보낸다
//   ① 관리자(OWNER): 승인 대기 줄에서 직함만 고름(권한 칸 · 야간 파트 체크 없음) → 책임자 직함 = 승인 + 책임자 지정, 부서장 직함 = 승인 요청에 부서장
//   ② 직원 목록: 예전에 적은 직함 = "직함 다시 고르기", 직함 기준과 권한이 다르면 표시
//   ③ 정보 수정(창 3번 → 한 줄 양식): 직함을 그대로 두면 권한 그대로, 바꾸면 한 번 묻고 권한을 맞춤, 야간 매니저를 떼면 야간 파트도 꺼짐
//   ④ 부서장: 줄 수 있는 직함만 보임(부서장 직함 없음)
//   ⑤ 2026-12-06 직함 정리(대표 지시): 키핑 팀장 = "본관 · 신관 하우스키핑 팀장"(부서장), 예전 "하우스키핑 팀장"은 예전 직함 ·
//      직원 목록의 표시는 누르면 그 줄의 정보 수정이 열리는 단추(부서장 줄은 관리자(OWNER)에게만) · 목록 머리에 몇 명인지 · 권한이 내려가면 확인 글에 알림
//   서버 함수 · 계정 표는 시험 안에서 대역으로(ui-grade · ui-night와 같은 방식)
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const bothB = page => page.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:settings') || '{}'); return ((o.main || {}).bothB || []).slice().sort().join(','); });
const calls = page => page.evaluate(() => { const c = window.__calls.filter(x => x !== 'list').join(' → '); window.__calls = []; return c; });
const rowTxt = (page, name) => page.evaluate(n => { const tr = [...document.querySelectorAll('#staffPanel .sp-t tbody tr')].find(t => !t.dataset.pu && !t.classList.contains('sp-editr') && t.querySelector('b') && t.querySelector('b').textContent === n); return tr ? tr.children[0].textContent.replace(/\s+/g, ' ').trim() + ' | ' + tr.children[3].textContent.trim() : ''; }, name);
const opts = (page, sel) => page.evaluate(s => [...document.querySelectorAll(s + ' option')].map(o => o.textContent).join('/'), sel);
const msgOf = page => page.locator('#staffPanel .sp-msg').first().textContent().catch(() => '');
// 서버 함수 대역: 실제 함수와 같은 규칙만 흉내(부서장 지정은 관리자만 · 권한을 바꾸면 책임자 표시를 끔)
const mount = (page, me, staff) => page.evaluate(([me, staff]) => {
  const iso = new Date().toISOString(), depts = [{ id: 'd-fo', code: 'FO', name: '프론트' }, { id: 'd-hk', code: 'HK', name: '키핑' }, { id: 'd-fm', code: 'FM', name: '시설' }, { id: 'd-mg', code: 'MG', name: '관리자' }];
  staff.forEach(s => { s.created_at = iso; });
  const sup = me.role === 'super_admin', find = id => staff.find(x => x.user_id === id);
  window.__calls = [];
  window.OPS.callFn = async (fn, b) => {
    window.__calls.push(b.action + (b.user_id ? ':' + b.user_id : '') + (b.title !== undefined ? ':' + b.title : '') + (b.role ? ':' + b.role : '') + (b.lead !== undefined ? ':' + b.lead : '') + (b.dept_code ? ':' + b.dept_code : ''));
    const ok = { status: 200, data: { ok: true } };
    if (b.action === 'list') return { status: 200, data: { me, staff: staff.filter(x => sup || x.dept_id === me.dept_id).map(x => ({ ...x })), settings: {} } };
    if (b.action === 'approve') { const s = find(b.user_id); s.pending = false; s.active = true; s.title = b.title; if (sup && b.dept_code) s.dept_id = depts.find(d => d.code === b.dept_code).id; if (sup && b.role === 'dept_admin') s.role = 'dept_admin'; return ok; }
    if (b.action === 'set_lead') { find(b.user_id).lead = b.lead === true; return ok; }
    if (b.action === 'set_role') { if (!sup) return { status: 403, data: { error: '프로그램 관리자만 할 수 있습니다.' } }; const s = find(b.user_id); s.role = b.role; s.lead = false; return ok; }
    if (b.action === 'update') { const s = find(b.user_id); s.name = b.name; s.title = b.title; s.login_id = b.login_id; return ok; }
    if (b.action === 'create') { const d = sup ? depts.find(x => x.code === b.dept_code) : depts.find(x => x.id === me.dept_id); staff.push({ user_id: 'u-new', login_id: b.name, name: b.name, title: b.title, dept_id: d.id, role: sup && b.role === 'dept_admin' ? 'dept_admin' : 'staff', lead: false, active: true, pending: false, created_at: iso }); return { status: 200, data: { ok: true, user_id: 'u-new', login_id: b.name, temp_pin: '000000' } }; }
    return ok;
  };
  const q = { select() { return q; }, order() { return Promise.resolve({ data: depts }); }, eq() { return q; }, then(r) { r({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = sup ? { kind: 'personal', uid: me.user_id, name: '관리자', dept: 'MG', owner: true, head: false, lead: false, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] }
    : { kind: 'personal', uid: me.user_id, name: '최부장', dept: (depts.find(x => x.id === me.dept_id) || {}).code || 'FO', owner: false, head: true, lead: false, admin: true, allowed: [(depts.find(x => x.id === me.dept_id) || {}).code || 'FO'] };
  const sc = document.createElement('script'); sc.src = 'web/staff.js'; document.body.appendChild(sc);
}, [me, staff]);
const openPanel = async page => { await page.waitForTimeout(600); await page.evaluate(() => { const x = document.createElement('button'); x.dataset.staffopen = 'staff'; document.body.appendChild(x); x.click(); }); await page.waitForTimeout(700); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); };
const P = (id, name, dept, o) => Object.assign({ user_id: id, login_id: name, name, title: '', dept_id: 'd-' + dept, role: 'staff', lead: false, active: true, pending: false }, o || {});
(async () => {
  const b = await chromium.launch();
  { // ================= 관리자(OWNER) =================
    const { ctx, page, log } = await open(b, { role: 'mg', time: '2026-12-04T15:00:00+09:00' });
    await page.evaluate(() => window.OPS_BOTHB.set('u-nt', true)); await page.waitForTimeout(300);
    await mount(page, { user_id: 'owner1', role: 'super_admin', dept_id: 'd-mg' }, [
      P('owner1', '관리자', 'mg', { role: 'super_admin', title: '관리자' }),
      P('u-head', '최부장', 'fo', { role: 'dept_admin', title: '프론트 팀장' }),      // 예전에 적은 직함
      P('u-lead', '김책임', 'fo', { lead: true, title: '총괄매니저' }),                // 직함과 권한이 맞음
      P('u-mgr', '이매니저', 'fo', { title: '프론트 매니저' }),                        // 예전에 적은 직함
      P('u-mis', '정다름', 'fo', { lead: true, title: '매니저' }),                     // 직함 기준(일반)과 다름(책임자)
      P('u-nt', '박야간', 'fo', { title: '야간 매니저' }),
      P('u-hk', '한메이드', 'hk', { title: '룸메이드' }),
      P('u-hko', '오옛팀', 'hk', { role: 'dept_admin', title: '하우스키핑 팀장' }),    // 예전 직함(부서장)
      P('u-hkm', '육하맨', 'hk', { role: 'dept_admin', title: '하우스맨' }),            // 직함 기준(일반)과 다름(부서장)
      P('u-nil', '칠빈칸', 'fo', { title: '' }),                                        // 직함 빈칸
      P('p1', '신청일', 'fo', { pending: true, active: false }), P('p2', '신청이', 'hk', { pending: true, active: false }), P('p3', '신청삼', 'fm', { pending: true, active: false })]);
    await openPanel(page);
    const row = id => page.locator(`#spPend tr[data-pu="${id}"]`);
    const o1 = await opts(page, '#spPend tr[data-pu="p1"] select.sp-pt'), o2 = await opts(page, '#spPend tr[data-pu="p2"] select.sp-pt'), o3 = await opts(page, '#spPend tr[data-pu="p3"] select.sp-pt');
    const old = await page.evaluate(() => document.querySelectorAll('#spPend .sp-pr, #spPend .sp-pn, #spPend input.sp-pt').length);
    const th = await page.evaluate(() => [...document.querySelectorAll('#spPend thead th')].map(x => x.textContent).join(','));
    rec('승인 대기: 직함은 부서별 고정 목록에서 고름(적는 칸 · 권한 칸 · 야간 파트 체크 없음)', o1 === '직함 고르기/매니저/야간 매니저/총괄매니저/총괄 팀장' && o2 === '직함 고르기/룸메이드/룸메이드 간편/하우스맨/본관 하우스키핑 팀장/신관 하우스키핑 팀장' && o3 === '직함 고르기/시설 매니저/시설 팀장' && old === 0 && /직함 → 권한/.test(th) && !/직급/.test(th), `프론트 ${o1} · 키핑 ${o2} · 시설 ${o3} · 예전 칸 ${old} · 머리줄 ${th}`);
    await calls(page);
    await row('p1').locator('[data-sp="approve"]').click(); await page.waitForTimeout(500);
    const c0 = await calls(page), m0 = await msgOf(page);
    rec('직함을 고르지 않고 승인 → 서버에 보내지 않고 "직함을 골라 주십시오"', c0 === '' && /직함을 골라 주십시오/.test(m0), `요청 "${c0}" · "${(m0 || '').trim()}"`);
    await row('p1').locator('select.sp-pt').selectOption('총괄매니저'); await page.waitForTimeout(250);
    const n1 = await row('p1').locator('.sp-gr').textContent();
    await row('p1').locator('[data-sp="approve"]').click(); await page.waitForTimeout(900);
    const c1 = await calls(page), m1 = await msgOf(page), r1 = await rowTxt(page, '신청일');
    rec('"총괄매니저"로 승인 → 안내 "권한: 책임자" · 승인 뒤 책임자 지정 요청 · 목록에 책임자', n1 === '권한: 책임자' && c1 === 'approve:p1:총괄매니저:FO → set_lead:p1:true' && /권한 책임자/.test(m1) && /\| 책임자$/.test(r1), `안내 "${n1}" · ${c1} · ${r1}`);
    await row('p2').locator('select.sp-pt').selectOption('본관 하우스키핑 팀장'); await page.waitForTimeout(250);
    await row('p2').locator('[data-sp="approve"]').click(); await page.waitForTimeout(900);
    const c2 = await calls(page), r2 = await rowTxt(page, '신청이');
    rec('"본관 하우스키핑 팀장"으로 승인 → 승인 요청에 부서장 · 목록에 부서장', c2 === 'approve:p2:본관 하우스키핑 팀장:dept_admin:HK' && /\| 부서장$/.test(r2), `${c2} · ${r2}`);
    await row('p3').locator('select.sp-pt').selectOption('시설 팀장'); await page.waitForTimeout(200);
    await row('p3').locator('select.sp-pd').selectOption('FO'); await page.waitForTimeout(300);
    const o3b = await opts(page, '#spPend tr[data-pu="p3"] select.sp-pt'), v3 = await row('p3').locator('select.sp-pt').inputValue();
    rec('승인할 부서를 바꾸면 그 부서의 직함 목록으로 바뀌고 고른 직함은 비워짐', o3b === o1 && v3 === '', `목록 ${o3b} · 고른 값 "${v3}"`);
    // ---- 직원 목록 표시
    const t = {}; for (const n of ['관리자', '최부장', '김책임', '이매니저', '정다름', '박야간']) t[n] = await rowTxt(page, n);
    rec('직원 목록: 예전 직함 = "직함 다시 고르기" · 직함 기준과 다르면 표시 · 맞으면 표시 없음', /직함 다시 고르기/.test(t['최부장']) && /직함 다시 고르기/.test(t['이매니저']) && /직함 기준\(일반\)과 다름/.test(t['정다름']) && !/직함/.test(t['김책임']) && !/직함/.test(t['관리자']) && !/다시 고르기|과 다름/.test(t['박야간']) && /관리자\(OWNER\)$/.test(t['관리자']),
      Object.values(t).join(' // '));
    // ---- 정보 수정
    const edit = async id => { await page.locator(`#staffPanel [data-sp="edit"][data-u="${id}"]`).click(); await page.waitForTimeout(300); };
    log.length = 0;
    await edit('u-mgr');
    const e1 = await page.evaluate(() => { const f = document.getElementById('spEdit'); return f ? { sel: f.elements.title.value, first: f.elements.title.options[0].textContent, note: document.getElementById('spEGrade').textContent, name: f.elements.name.value } : null; });
    await page.fill('#spEdit input[name="name"]', '이매니저2'); await page.locator('#spEdit button.main').click(); await page.waitForTimeout(900);
    const c3 = await calls(page), dl3 = log.filter(x => /^dialog/.test(x)).length;
    rec('정보 수정(한 줄 양식): 예전 직함은 "그대로 두기"가 골라져 있고, 이름만 바꾸면 권한 요청 없음 · 확인 창 없음', !!e1 && e1.sel === '프론트 매니저' && /그대로 두기/.test(e1.first) && /지금 권한: 일반/.test(e1.note) && c3 === 'update:u-mgr:프론트 매니저' && dl3 === 0, `${JSON.stringify(e1)} · ${c3} · 창 ${dl3}`);
    log.length = 0;
    await edit('u-mgr');
    await page.selectOption('#spETitle', '총괄 팀장'); await page.waitForTimeout(200);
    const n4 = await page.locator('#spEGrade').textContent();
    await page.locator('#spEdit button.main').click(); await page.waitForTimeout(900);
    const c4 = await calls(page), dl4 = log.filter(x => /^dialog/.test(x)), r4 = await rowTxt(page, '이매니저2');
    rec('직함을 "총괄 팀장"으로 → 안내 "권한: 부서장" · 한 번 묻고 · 직함 저장 뒤 부서장 지정 · 목록에 부서장', n4 === '권한: 부서장' && dl4.length === 1 && /일반 → 부서장/.test(dl4[0]) && c4 === 'update:u-mgr:총괄 팀장 → set_role:u-mgr:dept_admin' && /총괄 팀장 \| 부서장$/.test(r4), `안내 "${n4}" · 창 ${dl4.length} · ${c4} · ${r4}`);
    log.length = 0;
    await edit('u-nt'); await page.selectOption('#spETitle', '매니저'); await page.locator('#spEdit button.main').click(); await page.waitForTimeout(900);
    const c5 = await calls(page), b5 = await bothB(page), dl5 = log.filter(x => /^dialog/.test(x)).length;
    rec('"야간 매니저" → "매니저": 권한은 같아 묻지 않음 · 야간 파트(본관·신관 모두) 꺼짐', c5 === 'update:u-nt:매니저' && b5 === '' && dl5 === 0, `${c5} · bothB "${b5}" · 창 ${dl5}`);
    log.length = 0;
    await edit('u-mis');
    const n6 = await page.locator('#spEGrade').textContent();
    await page.locator('#spEdit button.main').click(); await page.waitForTimeout(900);
    const c6 = await calls(page), dl6 = log.filter(x => /^dialog/.test(x)), r6 = await rowTxt(page, '정다름');
    rec('직함 기준과 권한이 다른 직원: 저장할 때 맞출지 묻고(확인) → 책임자 해제 · 표시 사라짐', /지금 권한: 책임자 \(직함 기준: 일반\)/.test(n6) && dl6.length === 1 && /기준에 맞출까요/.test(dl6[0]) && c6 === 'update:u-mis:매니저 → set_lead:u-mis:false' && /\| 일반$/.test(r6) && !/과 다름/.test(r6), `안내 "${n6}" · 창 ${dl6.length} ${JSON.stringify(dl6).slice(0, 160)} · ${c6} · ${r6}`);
    // ---- 직접 추가
    await page.evaluate(() => { document.getElementById('spAddBox').open = true; }); await page.waitForTimeout(200);
    await page.fill('#spAdd input[name="name"]', '새야간'); await page.selectOption('#spTitle', '야간 매니저'); await page.waitForTimeout(250);
    const a1 = await page.evaluate(() => ({ open: document.getElementById('spAddBox').open, name: document.querySelector('#spAdd input[name="name"]').value, note: document.getElementById('spGrade').textContent, role: document.querySelectorAll('#spAdd [name="role"], #spAdd [name="night"]').length }));
    await page.locator('#spAdd button.main').click(); await page.waitForTimeout(1000);
    const c7 = await calls(page), b7 = await bothB(page);
    rec('직접 추가: 직함을 골라도 접히지 않고 적던 이름 유지 · 권한 칸 · 야간 체크 없음 · "야간 매니저" → 야간 파트 켜짐', a1.open && a1.name === '새야간' && /권한: 일반 · 프론트 야간 파트/.test(a1.note) && a1.role === 0 && c7 === 'create:야간 매니저:FO' && b7 === 'u-new', `${JSON.stringify(a1)} · ${c7} · bothB ${b7}`);
    const mgT = await (async () => { await page.evaluate(() => { document.getElementById('spAddBox').open = true; }); await page.selectOption('#spDept', 'MG'); await page.waitForTimeout(250); return { o: await opts(page, '#spTitle'), n: await page.locator('#spGrade').textContent() }; })();
    await page.selectOption('#spTitle', '관리자'); await page.waitForTimeout(200);
    const mgN = await page.locator('#spGrade').textContent();
    rec('관리 부서 직접 추가: 직함 "관리자" 하나 · 관리자(OWNER) 권한은 여기서 줄 수 없다고 안내(일반으로 만들어짐)', mgT.o === '직함 고르기/관리자' && /권한: 일반/.test(mgN) && /관리자\(OWNER\) 권한은 여기서 줄 수 없습니다/.test(mgN), `${mgT.o} · "${mgN}"`);
    // ---- 2026-12-06 직함 정리
    const mark = id => page.evaluate(u => { const tr = [...document.querySelectorAll('#staffPanel .sp-t tbody tr')].find(t => t.querySelector(`[data-sp="edit"][data-u="${u}"]`)); const m = tr && tr.querySelector('.sp-tfix'); return m ? { tag: m.tagName, txt: m.textContent.trim(), h: Math.round(m.getBoundingClientRect().height) } : null; }, id);
    const head = () => page.evaluate(() => { const h = document.querySelector('#staffPanel .sp-tfixn'); return { n: h ? +(h.textContent.match(/(\d+)명/) || [0, -1])[1] : 0, marks: document.querySelectorAll('#staffPanel .sp-t tbody .sp-tfix').length }; });
    const h0 = await head(), mo = await mark('u-hko'), mm = await mark('u-hkm'), mn = await mark('u-nil'), mok = await mark('u-hk');
    rec('목록 머리 "직함 다시 고를 직원 n명" = 줄의 표시 개수 · 맞는 직원에는 표시 없음', h0.n === h0.marks && h0.n >= 4 && mok === null, `머리 ${h0.n}명 · 표시 ${h0.marks}개 · 룸메이드 줄 ${JSON.stringify(mok)}`);
    rec('예전 "하우스키핑 팀장" · 빈칸 = "직함 다시 고르기" 단추, 하우스맨인데 부서장 = "직함 기준(일반)과 다름" 단추(누를 높이 32 이상)',
      !!mo && mo.tag === 'BUTTON' && /직함 다시 고르기/.test(mo.txt) && !!mn && mn.tag === 'BUTTON' && /직함 다시 고르기/.test(mn.txt) && !!mm && mm.tag === 'BUTTON' && /직함 기준\(일반\)과 다름/.test(mm.txt) && Math.min(mo.h, mn.h, mm.h) >= 32, JSON.stringify([mo, mn, mm]));
    const tfix = async id => { await page.locator(`#staffPanel .sp-tfix[data-u="${id}"]`).click(); await page.waitForTimeout(300); };
    const form = () => page.evaluate(() => { const f = document.getElementById('spEdit'); return f ? { u: f.dataset.u, sel: f.elements.title.value, first: f.elements.title.options[0].textContent, opts: [...f.elements.title.options].map(o => o.textContent).join('/'), note: document.getElementById('spEGrade').textContent, focus: document.activeElement && document.activeElement.id } : null; });
    await calls(page); log.length = 0;
    await tfix('u-hko'); const f1 = await form();
    await tfix('u-hko'); const f1b = await form();
    rec('표시를 누르면 그 줄의 정보 수정이 열리고 직함 칸에 커서 · 다시 눌러도 닫히지 않음 · 예전 직함은 "그대로 두기" · 목록에 본관 · 신관 팀장',
      !!f1 && f1.u === 'u-hko' && f1.sel === '하우스키핑 팀장' && /하우스키핑 팀장 \(그대로 두기\)/.test(f1.first) && /본관 하우스키핑 팀장\/신관 하우스키핑 팀장$/.test(f1.opts) && /지금 권한: 부서장 · 예전 직함/.test(f1.note) && f1.focus === 'spETitle' && !!f1b && f1b.u === 'u-hko', JSON.stringify(f1));
    await page.selectOption('#spETitle', '본관 하우스키핑 팀장'); await page.waitForTimeout(200);
    const n8 = await page.locator('#spEGrade').textContent();
    await page.locator('#spEdit button.main').click(); await page.waitForTimeout(900);
    const c8 = await calls(page), dl8 = log.filter(x => /^dialog/.test(x)).length, m8 = await mark('u-hko'), r8 = await rowTxt(page, '오옛팀');
    rec('예전 팀장 → "본관 하우스키핑 팀장": 권한은 같은 부서장이라 묻지 않고 직함만 저장 · 표시 사라짐', n8 === '권한: 부서장' && c8 === 'update:u-hko:본관 하우스키핑 팀장' && dl8 === 0 && m8 === null && /본관 하우스키핑 팀장( 담당 동 없음 )?\| 부서장$/.test(r8), `"${n8}" · ${c8} · 창 ${dl8} · ${r8}`);
    log.length = 0;
    await tfix('u-hkm'); await page.selectOption('#spETitle', '신관 하우스키핑 팀장'); await page.locator('#spEdit button.main').click(); await page.waitForTimeout(900);
    const c9 = await calls(page), dl9 = log.filter(x => /^dialog/.test(x)).length, m9 = await mark('u-hkm'), r9 = await rowTxt(page, '육하맨');
    rec('하우스맨인데 부서장 → "신관 하우스키핑 팀장": 직함만 저장(권한 요청 · 확인 창 없음) · 표시 사라짐', c9 === 'update:u-hkm:신관 하우스키핑 팀장' && dl9 === 0 && m9 === null && /신관 하우스키핑 팀장( 담당 동 없음 )?\| 부서장$/.test(r9), `${c9} · 창 ${dl9} · ${r9}`);
    log.length = 0;
    await tfix('u-head'); await page.selectOption('#spETitle', '매니저'); await page.waitForTimeout(200);
    await page.locator('#spEdit button.main').click(); await page.waitForTimeout(900);
    const c10 = await calls(page), dl10 = log.filter(x => /^dialog/.test(x)), r10 = await rowTxt(page, '최부장');
    rec('권한이 내려가는 직함(부서장 → "매니저")을 고르면 확인 글에 "권한이 낮아집니다" · 확인하면 직함 저장 뒤 부서장 해제',
      dl10.length === 1 && /부서장 → 일반/.test(dl10[0]) && /권한이 낮아집니다/.test(dl10[0]) && c10 === 'update:u-head:매니저 → set_role:u-head:staff' && /매니저 \| 일반$/.test(r10), `${dl10[0] || '창 없음'} · ${c10} · ${r10}`);
    rec('권한이 올라가는 확인 글에는 "낮아집니다" 없음 · 기준에 맞추며 내려갈 때(책임자 → 일반)는 있음', !/낮아집니다/.test(dl4[0] || '') && /낮아집니다/.test(dl6[0] || ''), `올림 "${dl4[0]}" · 맞춤 "${dl6[0]}"`);
    const h1 = await head();
    rec('고친 만큼 머리의 숫자가 줄어듦', h1.n === h1.marks && h1.n === h0.n - 3, `전 ${h0.n} → 후 ${h1.n} · 표시 ${h1.marks}`);
    const txt = await page.evaluate(() => document.getElementById('staffPanel').textContent);
    rec('직원·권한 창에 "직급" · "책임 매니저" 글자 없음', !/직급|책임 매니저/.test(txt), (txt.match(/직급|책임 매니저/g) || []).join(',') || '없음');
    rec('콘솔 오류 없음(관리자)', !log.filter(x => /^(error|pageerror)/.test(x)).length, log.filter(x => /^(error|pageerror)/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 부서장(프론트) =================
    const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-04T15:00:00+09:00' });
    await mount(page, { user_id: 'u-head', role: 'dept_admin', dept_id: 'd-fo' }, [
      P('owner1', '관리자', 'mg', { role: 'super_admin', title: '관리자' }), P('u-head', '최부장', 'fo', { role: 'dept_admin', title: '총괄 팀장' }),
      P('u-mgr', '이매니저', 'fo', { title: '매니저' }), P('u-hk', '한메이드', 'hk', { title: '룸메이드' }), P('p1', '신청일', 'fo', { pending: true, active: false }),
      P('u-old', '구매니', 'fo', { title: '프론트 매니저' }), P('u-h2', '둘팀장', 'fo', { role: 'dept_admin', title: '프론트 팀장' })]);
    await openPanel(page);
    const o1 = await opts(page, '#spPend tr[data-pu="p1"] select.sp-pt');
    await page.evaluate(() => { document.getElementById('spAddBox').open = true; });
    const o2 = await opts(page, '#spTitle'), dsel = await page.locator('#spDept').count();
    rec('부서장: 줄 수 있는 직함만 보임(부서장 직함 "총괄 팀장" 없음) · 부서 고르기 없음', o1 === '직함 고르기/매니저/야간 매니저/총괄매니저' && o2 === o1 && dsel === 0, `승인 ${o1} · 추가 ${o2} · 부서 칸 ${dsel}`);
    await calls(page);
    await page.fill('#spAdd input[name="name"]', '새책임'); await page.selectOption('#spTitle', '총괄매니저'); await page.waitForTimeout(250);
    await page.locator('#spAdd button.main').click(); await page.waitForTimeout(1000);
    const c1 = await calls(page), r1 = await rowTxt(page, '새책임');
    rec('부서장이 "총괄매니저"로 직접 추가 → 추가 뒤 책임자 지정 요청 · 목록에 책임자', c1 === 'create:총괄매니저 → set_lead:u-new:true' && /\| 책임자$/.test(r1), `${c1} · ${r1}`);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
    await page.locator('#staffPanel [data-sp="edit"][data-u="u-mgr"]').click(); await page.waitForTimeout(300);
    const o3 = await opts(page, '#spETitle');
    rec('부서장의 정보 수정 직함 목록에도 부서장 직함 없음', o3 === '직함 고르기/매니저/야간 매니저/총괄매니저', o3);
    const mk = await page.evaluate(() => { const g = u => { const tr = [...document.querySelectorAll('#staffPanel .sp-t tbody tr')].find(t => t.querySelector(`[data-sp="edit"][data-u="${u}"]`)); const m = tr && tr.querySelector('.sp-tfix'); return m ? m.tagName + ':' + m.textContent.trim() + ':' + (m.getAttribute('title') || '') : ''; }; return { old: g('u-old'), h2: g('u-h2') }; });
    await page.locator('#staffPanel .sp-tfix[data-u="u-old"]').click(); await page.waitForTimeout(300);
    const fu = await page.evaluate(() => { const f = document.getElementById('spEdit'); return f ? f.dataset.u : ''; });
    rec('부서장 화면: 일반 직원의 예전 직함 = 누르는 단추(정보 수정 열림) · 다른 부서장의 예전 직함 = 누를 수 없는 표시("관리자(OWNER)가 바꿉니다")',
      /^BUTTON:직함 다시 고르기/.test(mk.old) && fu === 'u-old' && /^SPAN:직함 다시 고르기/.test(mk.h2) && /관리자\(OWNER\)가 바꿉니다/.test(mk.h2), JSON.stringify(mk) + ` · 열린 줄 ${fu}`);
    rec('콘솔 오류 없음(부서장)', !log.filter(x => /^(error|pageerror)/.test(x)).length, log.filter(x => /^(error|pageerror)/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 부서장(키핑 · 본관 팀장): 2026-12-06 직함 정리 =================
    const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: '2026-12-06T10:00:00+09:00' });
    await mount(page, { user_id: 'u-hkh', role: 'dept_admin', dept_id: 'd-hk' }, [
      P('owner1', '관리자', 'mg', { role: 'super_admin', title: '관리자' }), P('u-hkh', '최부장', 'hk', { role: 'dept_admin', title: '본관 하우스키핑 팀장' }),
      P('u-rm', '한메이드', 'hk', { title: '룸메이드' }), P('u-x', '옛직함', 'hk', { title: '메이드' }), P('p5', '신청오', 'hk', { pending: true, active: false })]);
    await openPanel(page);
    const o1 = await opts(page, '#spPend tr[data-pu="p5"] select.sp-pt');
    const k = await page.evaluate(() => { const g = u => { const tr = [...document.querySelectorAll('#staffPanel .sp-t tbody tr')].find(t => t.querySelector(`[data-sp="edit"][data-u="${u}"]`)); const m = tr && tr.querySelector('.sp-tfix'); return m ? { tag: m.tagName, h: Math.round(m.getBoundingClientRect().height) } : null; };
      const h = document.querySelector('#staffPanel .sp-tfixn'); return { self: g('u-hkh'), rm: g('u-rm'), x: g('u-x'), head: h ? h.textContent.trim() : '' }; });
    rec('키핑 부서장(본관 팀장): 줄 수 있는 직함 = 룸메이드 · 룸메이드 간편 · 하우스맨(팀장 직함 없음) · 자기 줄 "본관 하우스키핑 팀장"에는 표시 없음',
      o1 === '직함 고르기/룸메이드/룸메이드 간편/하우스맨' && k.self === null && k.rm === null, `승인 ${o1} · 내 줄 ${JSON.stringify(k.self)}`);
    await page.locator('#staffPanel .sp-tfix[data-u="u-x"]').click(); await page.waitForTimeout(300);
    const fx = await page.evaluate(() => { const f = document.getElementById('spEdit'); if (!f) return null; const r = f.getBoundingClientRect(); return { u: f.dataset.u, l: Math.round(r.left), rt: Math.round(r.right), w: innerWidth, opts: [...f.elements.title.options].map(o => o.textContent).join('/') }; });
    rec('휴대폰 폭: 표시 단추 높이 32 이상 · 머리에 1명 · 누르면 정보 수정이 화면 폭 안에 열림', !!k.x && k.x.tag === 'BUTTON' && k.x.h >= 32 && /1명/.test(k.head) && !!fx && fx.u === 'u-x' && fx.l >= 0 && fx.rt <= fx.w, JSON.stringify(k.x) + ` · ${k.head} · ${JSON.stringify(fx)}`);
    rec('콘솔 오류 없음(키핑 부서장)', !log.filter(x => /^(error|pageerror)/.test(x)).length, log.filter(x => /^(error|pageerror)/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 부서장(시설): 2027-01-01 대표 지시로 「시설 매니저」(일반)가 생겨 시설 팀장도 승인 · 추가한다 =================
    const { ctx, page, log } = await open(b, { role: 'fm', time: '2026-12-04T15:00:00+09:00' });
    await mount(page, { user_id: 'u-fm', role: 'dept_admin', dept_id: 'd-fm' }, [
      P('owner1', '관리자', 'mg', { role: 'super_admin', title: '관리자' }), P('u-fm', '최부장', 'fm', { role: 'dept_admin', title: '시설 팀장' }), P('p9', '신청구', 'fm', { pending: true, active: false })]);
    await openPanel(page);
    await page.evaluate(() => { document.getElementById('spAddBox').open = true; });
    const f1 = await page.evaluate(() => { const r = document.querySelector('#spPend tr[data-pu="p9"]'); return { opts: [...r.querySelectorAll('select.sp-pt option')].map(o => o.textContent).join('/'), note: r.querySelector('.sp-gr').textContent, ok: r.querySelector('[data-sp="approve"]').disabled, no: !!r.querySelector('[data-sp="reject"]') && !r.querySelector('[data-sp="reject"]').disabled,
      addNote: document.getElementById('spGrade').textContent, addBtn: document.querySelector('#spAdd button.main').disabled }; });
    await calls(page);
    await page.locator('#spPend tr[data-pu="p9"] select.sp-pt').selectOption('시설 매니저'); await page.waitForTimeout(200);
    await page.locator('#spPend tr[data-pu="p9"] [data-sp="approve"]').click(); await page.waitForTimeout(700);
    const cF = await calls(page), rF = await rowTxt(page, '신청구');
    rec('시설 부서장: 「시설 매니저」만 줄 수 있음(시설 팀장은 안 보임) · 승인 → 권한 일반',
      f1.opts === '직함 고르기/시설 매니저' && !/관리자\(OWNER\)만/.test(f1.note + f1.addNote) && f1.ok === false && f1.no === true && f1.addBtn === false && /^approve:p9:시설 매니저/.test(cF) && !/→|dept_admin/.test(cF) && /\| 일반$/.test(rF), JSON.stringify(f1) + ` · 요청 "${cF}" · ${rF}`);
    rec('콘솔 오류 없음(시설 부서장)', !log.filter(x => /^(error|pageerror)/.test(x)).length, log.filter(x => /^(error|pageerror)/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
