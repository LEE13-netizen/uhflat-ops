// 2026-12-09 사진 보관함 — 따로 메뉴 없이 두 곳(대표 결정 107 = 가 · docs/업무사진-0049-설계메모.md 2장 B · js/app.js rhItems · archView "photo")
//   ① 객실 이력: 완료 사진 · 분실물 사진 · 고장 신고 사진이 그 줄에서 바로 열린다 · 거르기 칩 「📷 사진만 n」
//   ② 지운 사진 · 1년 지난 사진 · 옛 기록의 "사진 있음"(파일 없음)은 「📷 사진만」에 세지 않는다
//   ③ 보관함 「📷 사진」: 모든 방의 사진 붙은 기록이 최근순 — 진행 중인 업무도 나옴(상태 표시) · 기간 · 부서 · 호수로 거르기
//   ④ 줄 안의 [📷 사진 보기] = 사진만 열림(업무 창은 안 열림) · 줄을 누르면 그 업무가 열림
//   ⑤ 고장 신고 사진은 볼 권한이 없으면 "📷 사진 있음"만(결정 113 — 0038 범위 그대로)
//   ⑥ 키핑 일반 직원 단순 화면: 방 번호 → 이력 창에서 분실물 사진 · 완료 사진을 본다(결정 111 — 분실물 기록을 볼 수 있는 사람 모두)
//   ⑦ 휴대폰: 칩 · 사진 단추 44px 이상 · 넘치지 않음 · 영어 화면에 한글이 남지 않음
//   저장 칸(Storage)은 시험 안에서 대역으로 둔다 — 서버 규칙은 시험 DB에서 따로 확인했다(tools/qa/sql/0049-work-photos-test.sql). 이름 · 기록은 지어낸 것
// 이 시험이 보지 못하는 것: 실제 Storage 내려받기 · 실제 휴대폰 · 실제 계정
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const D = '2026-12-02', RM = 'annex-1001', RM2 = 'annex-1002', NOW = new Date('2026-12-02T08:00:00+09:00').getTime(), DAY = 864e5, BR = 'SEOCHO';
const ymd = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
function seedDocs() {
  const P = 'p1', tasks = {}, ev = {}, lost = {};
  const T = (id, o) => { tasks[id] = Object.assign({ propertyId: P, kind: 'repair', detail: '', room: '1001', building: 'annex', roomId: RM, fromDept: 'FO', toDept: 'FM', priority: '일반', by: '이프론', uid: 'u-f', role: 'FO' }, o); };
  T('tdone001', { title: '세면대 물샘', category: '수전', status: '완료', createdAt: NOW - 3 * DAY, updatedAt: NOW - 3 * DAY + 3600e3, doneAt: NOW - 3 * DAY + 3600e3 });           // 완료 사진 2장(1장은 지움)
  T('tfault01', { title: '창문 잠금 고장', kind: 'issue', fromDept: 'HK', by: '박하나', uid: 'u-c', role: 'HK', category: '창호', status: '완료', createdAt: NOW - 5 * DAY, updatedAt: NOW - 5 * DAY + 7200e3, doneAt: NOW - 5 * DAY + 7200e3 });   // 고장 신고 사진(키핑이 올림)
  T('topen001', { title: '옷장 문 수리', status: '완료 대기', createdAt: NOW - 3600e3, updatedAt: NOW - 1800e3 });                                                              // 진행 중(확인 기다림) + 완료 사진
  T('thk00001', { title: '커튼 얼룩 교체', kind: 'request', room: '1002', roomId: RM2, toDept: 'HK', status: '완료', createdAt: NOW - 20 * DAY, updatedAt: NOW - 20 * DAY + 3600e3, doneAt: NOW - 20 * DAY + 3600e3 });   // 키핑이 맡은 업무 · 20일 전 사진
  T('told0001', { title: '오래된 수리', status: '완료', createdAt: NOW - 400 * DAY, updatedAt: NOW - 399 * DAY, doneAt: NOW - 399 * DAY });                                       // 1년 지난 사진
  T('tother01', { title: '다른 방 전등', room: '1002', roomId: RM2, status: '완료', createdAt: NOW - 2 * DAY, updatedAt: NOW - 2 * DAY + 3600e3, doneAt: NOW - 2 * DAY + 3600e3 });
  T('tnoph001', { title: '사진 없는 수리', status: '완료', createdAt: NOW - 6 * DAY, updatedAt: NOW - 6 * DAY + 3600e3, doneAt: NOW - 6 * DAY + 3600e3 });
  const E = (id, o) => { ev[id] = Object.assign({ propertyId: P, by: '최시설', uid: 'u-m', role: 'FM' }, o); };
  E('e01', { taskId: 'tdone001', at: NOW - 3 * DAY + 3500e3, action: '완료 사진', to: '1', note: '사진 1장' });
  E('e02', { taskId: 'tdone001', at: NOW - 3 * DAY + 3550e3, action: '완료 사진', to: '2', note: '사진 1장' });
  E('e03', { taskId: 'tdone001', at: NOW - 3 * DAY + 3580e3, action: '사진 삭제', to: '완료 사진 2', note: '직접 삭제' });
  E('e04', { taskId: 'tfault01', at: NOW - 5 * DAY + 60e3, action: '사진 첨부', note: '사진 1장', by: '박하나', uid: 'u-c', role: 'HK' });
  E('e05', { taskId: 'topen001', at: NOW - 1800e3, action: '완료 사진', to: '1', note: '사진 1장' });
  E('e06', { taskId: 'thk00001', at: NOW - 20 * DAY + 3500e3, action: '완료 사진', to: '1', note: '사진 1장', by: '박하나', uid: 'u-c', role: 'HK' });
  E('e07', { taskId: 'told0001', at: NOW - 399 * DAY, action: '완료 사진', to: '1', note: '사진 1장' });
  E('e08', { taskId: 'tother01', at: NOW - 2 * DAY + 3500e3, action: '완료 사진', to: '1', note: '사진 1장' });
  const L = (id, o) => { lost[id] = Object.assign({ propertyId: P, date: ymd(NOW - 4 * DAY), roomId: RM, b: 'annex', building: '신관', no: '1001', place: '신관 프론트', status: '보관', at: NOW - 4 * DAY, by: '박하나', uid: 'u-c', role: 'HK', log: [] }, o); };
  L('lphoto0001', { item: '파란 우산', photo: true, photoAt: NOW - 4 * DAY + 60e3, photoBy: '박하나', photoUid: 'u-c', photoRole: 'HK' });
  L('loldmark01', { item: '옛 기록 모자', photo: true, at: NOW - 9 * DAY, date: ymd(NOW - 9 * DAY) });                                                    // 체크만 한 옛 기록(파일 없음)
  L('ldeleted01', { item: '지운 사진 장갑', photo: false, photoDel: { at: NOW - DAY, by: '이프론', uid: 'u-f', role: 'FO', why: '직접 삭제' }, at: NOW - 8 * DAY, date: ymd(NOW - 8 * DAY) });
  return { tasks, taskEvents: ev, lostFound: lost };
}
const FILES = {}; [['t/tdone001-1', 3], ['t/topen001-1', 0], ['t/thk00001-1', 20], ['t/tother01-1', 2], ['l/lphoto0001', 4]].forEach(([n, d]) => { FILES[`${BR}/${n}.jpg`] = { bucket: 'work-photos', created_at: new Date(NOW - d * DAY).toISOString() }; });
FILES[`${BR}/tfault01.jpg`] = { bucket: 'fault-photos', created_at: new Date(NOW - 5 * DAY).toISOString() };
const seedIn = async page => { await page.evaluate(docs => { for (const c in docs) { const cur = JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}'); localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(Object.assign(cur, docs[c]))); } }, seedDocs()); await page.reload(); await page.waitForTimeout(900); };
const zc = page => page.evaluate(() => { const v = window.OPS.PhotoView, on = v.on(); v.close(); return on; });   // 2026-12-29(605): [사진 보기]는 전체 화면 보기로 바로 열린다 → 열렸는지 보고 닫는다
const closeDlg = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
// 로그인 흉내 + 저장 칸 대역(ui-workphoto와 같은 방식)
const login = async (page, o) => { await page.evaluate(([o, FILES]) => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: o.uid, name: o.name, active: true, departments: { code: o.dept } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const F = window.__fakeSt = { files: Object.assign({}, FILES), calls: [] };
  const api = bucket => ({
    async download(path) { F.calls.push({ op: 'download', bucket, path }); const f = F.files[path]; return f && f.bucket === bucket ? { data: new Blob(['x'], { type: 'image/jpeg' }), error: null } : { data: null, error: { message: 'Object not found' } }; },
    async list() { return { data: [], error: null }; }, async remove() { return { data: [], error: null }; }, async upload() { return { data: null, error: { message: 'no' } }; }
  });
  window.OPS.SB = { from: () => q, storage: { from: api } };
  window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, [o, FILES]); await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(500); };
const hist = page => page.evaluate(() => { const b = document.getElementById('rhBox'); if (!b) return null;
  const rows = [...b.querySelectorAll('.rhist > li')].map(li => ({ k: li.dataset.rhk, t: li.innerText.replace(/\s+/g, ' ').trim(), btn: [...li.querySelectorAll('button.rhph')].map(x => x.dataset.phview), span: !!li.querySelector('span.rhph'), img: li.querySelectorAll('.phimg img').length }));
  return { ro: b.dataset.ro, rows, chips: [...b.querySelectorAll('.rhf button')].map(x => x.textContent.replace(/\s+/g, ' ').trim() + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')) }; });
const arch = page => page.evaluate(() => ({ rows: [...document.querySelectorAll('#view .alist .arow')].map(r => ({ t: r.innerText.replace(/\s+/g, ' ').trim(), open: r.dataset.open || '', room: r.dataset.room || '', btn: (r.querySelector('button[data-phview]') || { dataset: {} }).dataset.phview || '', span: !!r.querySelector('span.aph') })),
  h2: (document.querySelector('#view .card h2') || {}).innerText || '', hint: (document.querySelector('#view .card .hint') || {}).innerText || '', empty: (document.querySelector('#view .empty') || {}).innerText || '',
  depts: [...document.querySelectorAll('#view [data-apd]')].map(x => x.textContent.trim() + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')), kinds: [...document.querySelectorAll('#view [data-ak]')].map(x => x.textContent.trim()) }));
const calls = page => page.evaluate(() => window.__fakeSt.calls.slice());
const openRoom = async page => { await page.evaluate(id => { const c = document.querySelector('[data-room="' + id + '"]'); if (c) c.click(); }, RM); await page.waitForTimeout(700);
  await page.evaluate(() => { const d = document.querySelector('#dlgBody details[data-rfold="hist"]'); if (d && !d.open) d.querySelector('summary').click(); }); await page.waitForTimeout(700); await page.evaluate(() => { const v = document.querySelector('#rhBox [data-rhv="all"]'); if (v) v.click(); }); await page.waitForTimeout(300);   /* 2026-12-27: 처음 보기 = 이번 투숙 → 예전 목록으로 */ };   // 379: 객실 이력은 접힘 → 펼침

(async () => {
  const b = await chromium.launch(); const errs = [];
  // ================= 프론트 일반 직원(PC) =================
  { const { ctx, page, log } = await open(b, { role: 'fo' }); await seedIn(page); await login(page, { uid: 'u-f', name: '이프론', dept: 'FO' }); await closeDlg(page);
    // ---- ① 객실 이력
    await openRoom(page); let h = await hist(page);
    const done = h && h.rows.find(r => /세면대 물샘/.test(r.t)), lostR = h && h.rows.find(r => /파란 우산/.test(r.t)), fault = h && h.rows.find(r => /창문 잠금 고장/.test(r.t));
    rec('①-1 객실 이력: 완료 사진 줄에 [📷 완료 사진 보기] 1개(지운 2번째는 없음) · 분실물 줄에 [📷 사진 보기]', !!done && done.btn.join() === 't:tdone001-1' && /완료 사진 보기/.test(done.t) && !!lostR && lostR.btn.join() === 'l:lphoto0001', `${done && done.btn.join()} · ${lostR && lostR.btn.join()}`);
    rec('①-2 고장 신고 사진: 프론트 일반 직원(올린 사람 아님)은 "📷 사진 있음"만(결정 113 — 그대로)', !!fault && fault.span && !fault.btn.length && /사진 있음/.test(fault.t), fault ? fault.t : '줄 없음');
    const chip = h && h.chips.find(c => /사진만/.test(c));
    rec('①-3 거르기 칩 「📷 사진만 3」(완료 사진 · 고장 신고 사진 · 분실물 사진 — 진행 중 업무는 객실 창의 「열린 업무」에)', chip === '📷 사진만 3', h ? h.chips.join(' | ') : '이력 없음');
    await page.locator('#rhBox [data-rhf="ph"]').click(); await page.waitForTimeout(250); h = await hist(page);
    rec('①-4 [📷 사진만]을 누르면 사진 붙은 줄만(3줄) · 눌린 칩 표시', !!h && h.rows.length === 3 && h.chips.includes('📷 사진만 3*') && h.rows.every(r => r.btn.length || r.span), h ? h.rows.map(r => r.t.slice(0, 26)).join(' / ') : '');
    rec('② 지운 사진(장갑 · 완료 사진 2) · 1년 지난 사진(오래된 수리) · 옛 기록의 "사진 있음"(모자) · 사진 없는 업무는 「📷 사진만」에 없음', !!h && !h.rows.some(r => /지운 사진 장갑|오래된 수리|옛 기록 모자|사진 없는 수리/.test(r.t)), h ? `줄 ${h.rows.length}` : '');
    const c0 = (await calls(page)).length;
    await page.locator('#rhBox [data-phview="t:tdone001-1"]').click(); await page.waitForTimeout(500); const z1 = await zc(page);
    let cs = (await calls(page)).slice(c0); h = await hist(page);
    rec('①-5 [📷 완료 사진 보기] → 전체 화면 보기 + 그 줄 아래에 사진(work-photos "지점/t/업무 id-1.jpg") · 창은 그대로', z1 && cs.length === 1 && cs[0].bucket === 'work-photos' && cs[0].path === `${BR}/t/tdone001-1.jpg` && h.rows.find(r => /세면대 물샘/.test(r.t)).img === 1 && h.chips.includes('📷 사진만 3*'), JSON.stringify(cs));
    await page.locator('#rhBox [data-phview="l:lphoto0001"]').click(); await page.waitForTimeout(500); await zc(page);
    cs = (await calls(page)).slice(c0 + 1); h = await hist(page);
    rec('①-6 분실물 [📷 사진 보기] → 그 줄 아래에 열림(work-photos "지점/l/분실물 id.jpg")', cs.length === 1 && cs[0].path === `${BR}/l/lphoto0001.jpg` && h.rows.find(r => /파란 우산/.test(r.t)).img === 1, JSON.stringify(cs));
    await closeDlg(page);

    // ---- ③ 보관함 「📷 사진」
    await go(page, 'rooms'); await closeDlg(page);
    let a = await arch(page);
    rec('③-1 보관함 종류 칩 끝에 「📷 사진」 하나(새 메뉴 없음)', a.kinds[a.kinds.length - 1] === '📷 사진' && a.kinds.filter(k => /사진/.test(k)).length === 1 && !a.depts.length, a.kinds.join(' | '));
    await page.locator('#view [data-ak="photo"]').click(); await page.waitForTimeout(300); a = await arch(page);
    const order = a.rows.map(r => (r.t.match(/옷장 문 수리|다른 방 전등|세면대 물샘|파란 우산|창문 잠금 고장|커튼 얼룩 교체/) || ['?'])[0]).join(' > ');
    rec('③-2 모든 방의 사진 붙은 기록이 최근순(30일): 진행 중 업무 → 다른 방 → 완료 → 분실물 → 고장 신고 → 20일 전', a.rows.length === 6 && order === '옷장 문 수리 > 다른 방 전등 > 세면대 물샘 > 파란 우산 > 창문 잠금 고장 > 커튼 얼룩 교체', `${a.rows.length}줄 · ${order}`);
    const op = a.rows.find(r => /옷장 문 수리/.test(r.t)), lr = a.rows.find(r => /파란 우산/.test(r.t)), fr = a.rows.find(r => /창문 잠금 고장/.test(r.t));
    rec('③-3 줄: 무엇(완료 사진 · 분실물 · 고장 신고) · 상태(진행 중이면 그 상태) · 누가 · [📷 사진 보기]', !!op && /완료 사진 옷장 문 수리/.test(op.t) && /완료 대기/.test(op.t) && /최시설/.test(op.t) && op.btn === 't:topen001-1' && !!lr && /분실물 파란 우산/.test(lr.t) && /박하나/.test(lr.t) && lr.btn === 'l:lphoto0001', `${op && op.t} / ${lr && lr.t}`);
    rec('⑤ 고장 신고 사진은 볼 권한이 없으면 "📷 사진 있음"만(단추 없음)', !!fr && /고장 신고 창문 잠금 고장/.test(fr.t) && fr.span && !fr.btn, fr ? fr.t : '줄 없음');
    rec('③-4 안내: 진행 중인 업무도 나온다 · 1년 뒤 지워진다 · 지운 사진 · 1년 지난 사진 · 사진 없는 기록은 없음', /진행 중인 업무 사진 포함/.test(a.hint) && /1년/.test(a.hint) && /사진 보관함/.test(a.h2) && !a.rows.some(r => /오래된 수리|지운 사진 장갑|옛 기록 모자|사진 없는 수리/.test(r.t)), a.h2.replace(/\s+/g, ' ') + ' · ' + a.hint.slice(0, 60));
    // 부서 · 기간 · 호수
    rec('③-5 부서 칩: 모든 부서 · 프론트 · 키핑 · 시설(「📷 사진」에서만)', a.depts.join(' | ') === '모든 부서* | 프론트 | 키핑 | 시설', a.depts.join(' | '));
    await page.locator('#view [data-apd="HK"]').click(); await page.waitForTimeout(250); a = await arch(page);
    rec('③-6 [키핑]: 키핑이 맡은 업무(커튼)와 키핑이 올린 분실물 사진(우산)만', a.rows.length === 2 && a.rows.some(r => /커튼 얼룩 교체/.test(r.t)) && a.rows.some(r => /파란 우산/.test(r.t)) && a.depts.includes('키핑*'), a.rows.map(r => r.t.slice(0, 30)).join(' / '));
    await page.locator('#view [data-apd="FM"]').click(); await page.waitForTimeout(250); a = await arch(page);
    rec('③-7 [시설]: 시설이 맡은 업무의 사진만(4줄)', a.rows.length === 4 && !a.rows.some(r => /커튼|우산/.test(r.t)), `${a.rows.length}줄`);
    await page.locator('#view [data-apd="all"]').click(); await page.waitForTimeout(200); await page.locator('#view [data-ap="7"]').click(); await page.waitForTimeout(250); a = await arch(page);
    rec('③-8 [7일]: 20일 전 사진(커튼)이 빠짐(5줄)', a.rows.length === 5 && !a.rows.some(r => /커튼/.test(r.t)), `${a.rows.length}줄`);
    await page.locator('#aq').fill('1002'); await page.waitForTimeout(500); a = await arch(page);
    rec('③-9 호수 찾기 "1002": 그 방 사진만(1줄)', a.rows.length === 1 && /다른 방 전등/.test(a.rows[0].t), a.rows.map(r => r.t.slice(0, 30)).join(' / '));
    await page.locator('#aq').fill('9999'); await page.waitForTimeout(500); a = await arch(page);
    rec('③-10 없는 호수: "찾는 기록이 없습니다"', !a.rows.length && /찾는 기록이 없습니다/.test(a.empty), a.empty);
    await page.locator('#aq').fill(''); await page.waitForTimeout(500);
    // ---- ④ 줄 안의 [사진 보기] · 줄 누르기
    const c1 = (await calls(page)).length;
    await page.locator('#view .arow button[data-phview="t:topen001-1"]').click(); await page.waitForTimeout(600);
    let d = await page.evaluate(() => { const Z = document.getElementById('phZoom'); return { open: !!Z && Z.open, dlg: document.getElementById('dlg').open, txt: Z ? Z.innerText.replace(/\s+/g, ' ').slice(0, 80) : '' }; }); await zc(page);
    cs = (await calls(page)).slice(c1);
    rec('④-1 줄 안의 [📷 사진 보기] → 전체 화면 사진 보기만 열림(업무 창 아님) · 호수 · 제목 표시 · 내려받기 1번', d.open && !d.dlg && /옷장 문 수리/.test(d.txt) && cs.length === 1 && cs[0].path === `${BR}/t/topen001-1.jpg`, JSON.stringify(d));
    await closeDlg(page);
    await page.locator('#view .arow', { hasText: '세면대 물샘' }).locator('.at').click(); await page.waitForTimeout(600);
    d = await page.evaluate(() => document.getElementById('dlgBody').innerText.replace(/\s+/g, ' ').slice(0, 300));
    rec('④-2 줄을 누르면 그 업무 창이 열림(처리 기록 · 완료 사진 줄)', /세면대 물샘/.test(d) && /완료 사진 보기/.test(await page.evaluate(() => document.getElementById('dlgBody').innerText)), d.slice(0, 80));
    await closeDlg(page);
    await page.locator('#view .arow', { hasText: '파란 우산' }).locator('.at').click(); await page.waitForTimeout(700);
    d = await page.evaluate(() => { const B = document.getElementById('dlgBody'); return { h: (B.querySelector('h3') || {}).innerText || '', hist: !!B.querySelector('#rhBox') }; });
    rec('④-3 분실물 줄을 누르면 그 객실 창이 열림(객실 이력 포함)', /1001/.test(d.h) && d.hist, JSON.stringify(d));
    await closeDlg(page);
    // 다른 종류로 가면 부서 칩이 없다(다른 보관함은 그대로)
    await page.locator('#view [data-ak="repair"]').click(); await page.waitForTimeout(300); a = await arch(page);
    rec('③-11 다른 종류(수리)는 그대로: 부서 칩 없음 · 진행 중인 것 → 처리 대기 안내 · 진행 중 업무 없음', !a.depts.length && /진행 중인 것 → 처리 대기/.test(a.hint) && !a.rows.some(r => /옷장 문 수리/.test(r.t)) && a.rows.some(r => /세면대 물샘/.test(r.t)), a.hint.slice(0, 40) + ` · ${a.rows.length}줄`);
    // 업무 검색 "사진" → 보관함 「📷 사진」
    const sr = await page.evaluate(() => { const S = window.OPS.Search, f = q => S.find(q).map(e => e.id); return { a: f('사진')[0], b: f('photos')[0], c: f('분실물').includes('arch-photo'), d: f('고장 신고').includes('arch-photo'), to: (S.byId('arch-photo') || {}).to }; });
    rec('③-12 업무 검색 "사진" · "photos" → 보관함 「📷 사진」 · "분실물" · "고장 신고" 검색 결과에는 끼어들지 않음', sr.a === 'arch-photo' && sr.b === 'arch-photo' && !sr.c && !sr.d && !!sr.to && sr.to.tab === 'rooms' && sr.to.ak === 'photo', JSON.stringify(sr));
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }

  // ================= 시설 부서장(전체 화면): 고장 신고 사진도 [사진 보기] =================
  { const { ctx, page, log } = await open(b, { role: 'fm' }); await seedIn(page); await login(page, { uid: 'u-m', name: '최시설', dept: 'FM', head: true, role: 'dept_admin' }); await closeDlg(page);
    { const st = page.locator('[data-duty="start"]').first(); if (await st.count()) { await st.click(); await page.waitForTimeout(600); await closeDlg(page); } }
    await go(page, 'rooms'); await closeDlg(page); await page.locator('#view [data-ak="photo"]').click(); await page.waitForTimeout(300); const a = await arch(page), fr = a.rows.find(r => /창문 잠금 고장/.test(r.t));
    rec('⑤-2 시설 부서장: 고장 신고 사진 줄에 [📷 사진 보기](0038 범위)', !!fr && fr.btn === 'tfault01' && !fr.span, fr ? fr.t : `줄 없음 · ${a.rows.length}줄`);
    if (fr) { const c0 = (await calls(page)).length; await page.locator('#view .arow button[data-phview="tfault01"]').click(); await page.waitForTimeout(600); const cs = (await calls(page)).slice(c0);
      rec('⑤-3 누르면 fault-photos에서 읽어 사진 보기가 열림', cs.length === 1 && cs[0].bucket === 'fault-photos' && await zc(page), JSON.stringify(cs)); }
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }

  // ================= 키핑 일반 직원(휴대폰 · 단순 화면) =================
  { const { ctx, page, log } = await open(b, { role: 'hk', mobile: true }); await seedIn(page);
    await page.evaluate(async ([D, RM]) => { const S = window.OPS.Svc, St = window.OPS.Store, g = window.__guardRole; window.__guardRole = 'HK';
      await S.setAsg(D, RM, (await St.get('roomSvc', D + '__' + RM)) || null, { role: 'HK', name: '키핑부서장', uid: 'u-h' }, '김두리', 'u-d'); window.__guardRole = g || ''; }, [D, RM]);
    await login(page, { uid: 'u-d', name: '김두리', dept: 'HK' }); await closeDlg(page);
    const pick = page.locator('#fsView [data-dutyb="annex"], #fsView [data-fsb="annex"]').first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(600); await closeDlg(page); }
    const nb = page.locator('#fsView .fsnb[data-rh="' + RM + '"]'); const has = await nb.count();
    if (has) { await nb.first().click(); await page.waitForTimeout(700); await page.evaluate(() => { const v = document.querySelector('#rhBox [data-rhv="all"]'); if (v) v.click(); }); await page.waitForTimeout(300); }
    let h = await hist(page);
    const lr = h && h.rows.find(r => /파란 우산/.test(r.t)), dr = h && h.rows.find(r => /세면대 물샘/.test(r.t)), fr = h && h.rows.find(r => /창문 잠금 고장/.test(r.t));
    rec('⑥-1 키핑 일반 직원(올린 사람 아님): 이력 창에서 분실물 사진 · 완료 사진 [보기]가 보임(결정 111) · 고장 신고 사진은 "있음"만', !!has && !!h && h.ro === '1' && !!lr && lr.btn.join() === 'l:lphoto0001' && !!dr && dr.btn.join() === 't:tdone001-1' && !!fr && fr.span && !fr.btn.length, h ? `${lr && lr.btn} · ${dr && dr.btn} · ${fr && fr.t.slice(0, 40)}` : `방 번호 단추 ${has}`);
    const chip = h && h.chips.find(c => /사진만/.test(c));
    rec('⑥-2 「📷 사진만 4」(진행 중 업무의 완료 사진 포함 — 이력만 있는 창은 열린 업무도 한 줄기에)', chip === '📷 사진만 4', h ? h.chips.join(' | ') : '');
    if (h) { await page.locator('#rhBox [data-rhf="ph"]').click(); await page.waitForTimeout(250); const c0 = (await calls(page)).length; await page.locator('#rhBox [data-phview="l:lphoto0001"]').click(); await page.waitForTimeout(500); await zc(page);
      const cs = (await calls(page)).slice(c0); h = await hist(page);
      const m = await page.evaluate(() => { const B = document.getElementById('dlgBody'); return { small: [...B.querySelectorAll('button')].filter(x => x.offsetParent && x.getBoundingClientRect().height < 44).map(x => x.textContent.trim().slice(0, 14)), over: document.documentElement.scrollWidth - innerWidth, imgW: Math.round((B.querySelector('.phimg img') || { getBoundingClientRect: () => ({ width: 0 }) }).getBoundingClientRect().width), w: innerWidth }; });
      rec('⑥-3 [📷 사진만] → 분실물 사진 보기: 그 줄 아래에 열림 · 줄을 눌러 업무 창을 열지 않음', h.rows.length === 4 && cs.length === 1 && cs[0].path === `${BR}/l/lphoto0001.jpg` && h.rows.find(r => /파란 우산/.test(r.t)).img === 1 && h.ro === '1', JSON.stringify(cs));
      rec('⑦-1 휴대폰: 이력 창 단추(칩 · 사진 보기)가 44px 이상 · 옆으로 넘치지 않음 · 사진이 화면 너비 안', m.small.length === 0 && m.over <= 0 && m.imgW <= m.w, JSON.stringify(m)); }
    // 영어
    await closeDlg(page); await page.locator('[data-fslang]').click(); await page.waitForTimeout(700); await closeDlg(page);
    if (has) { await page.locator('#fsView .fsnb[data-rh="' + RM + '"]').click(); await page.waitForTimeout(700); await page.evaluate(() => { const v = document.querySelector('#rhBox [data-rhv="all"]'); if (v) v.click(); }); await page.waitForTimeout(300); }
    const en = await page.evaluate(() => { const c = document.getElementById('dlgBody').cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); const t = c.textContent.replace(/\s+/g, ' '); return { ko: [...new Set(t.match(/[가-힣][가-힣 ·:]*/g) || [])].slice(0, 20), chip: ([...document.querySelectorAll('#rhBox .rhf button')].map(x => x.textContent.replace(/\s+/g, ' ').trim()).find(x => /Photo/.test(x)) || '') }; });
    rec('⑦-2 영어 화면: 이력 창에 한글이 남지 않음 · 칩 "📷 Photos only 4"', en.ko.length === 0 && /Photos only 4/.test(en.chip), en.ko.length ? '남은 한글: ' + en.ko.join(' | ') : en.chip);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }

  rec('콘솔 오류 없음', errs.length === 0, errs.join(' | ').slice(0, 200) || '없음');
  await b.close();
  const ok = R.filter(Boolean).length; console.log(`== 사진 보관함: ${ok}/${R.length} 통과 ==`); process.exit(ok === R.length ? 0 : 1);
})();
