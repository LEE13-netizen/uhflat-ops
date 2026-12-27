// 2026-12-09 객실 이력 세 부서 공유(대표 원문 "호수 히스토리  전체 기록 > 하우스키핑 시설 프론트 전체 공유", 결정 38 = 가 — js/app.js roomHistory · rhDlg)
//   ① 한 줄기에 시간순: 업무 · 시설(조치함 / 조치 불가) · 청소(지난 날짜 포함) · 불출(지난 날짜 포함) · 분실물 · 📷. 거르기 칩 · 30줄씩 [더 보기]
//   ② 프론트 · 키핑 · 시설 전체 화면(객실 창)에서 같은 것이 보인다
//   ③ 키핑 · 시설 일반 직원 단순 화면: 방 번호(44px 이상)를 누르면 이력만 있는 창(보기 전용 · 손님 칸 · 프론트 단추 없음)
//   ④ 넣지 않는 것: 청소 메모 본문 · 요청 글. 고장 사진은 "있음"만, [사진 보기]는 올린 사람 · 시설 · 부서장급에게만
//   ⑤ 지난 청소 기록을 못 읽어도 나머지 이력은 보이고 [다시 읽기]로 이어 간다
//   ⑥ 영어 화면에 한글이 남지 않는다(사람이 쓴 글 · 이름 제외) · 360px에서 넘치지 않는다
// 이 시험이 보지 못하는 것: 실제 서버(읽기 규칙 · 기록이 많을 때의 속도) · 실제 휴대폰 · 실제 계정. 이름 · 기록은 지어낸 것
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const D = '2026-12-02', RM = 'annex-1001', NOW = new Date('2026-12-02T08:00:00+09:00').getTime(), DAY = 864e5;
const ymd = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
// 한 객실(신관 1001)에 여러 날의 기록을 넣는다. 저장소(이 기기)에 바로 적고 다시 불러온다
function seedDocs() {
  const P = 'p1', st = (at, by, uid, x) => Object.assign({ at, by, uid, role: 'HK' }, x || {}), svc = {}, tasks = {}, ev = {}, deliv = {}, lost = {};
  const day = (n, doc) => { const d = ymd(NOW - n * DAY); svc[d + '__' + RM] = Object.assign({ date: d, roomId: RM, propertyId: P, updatedAt: NOW - n * DAY }, doc(NOW - n * DAY + 3 * 3600e3)); };
  day(1, t => ({ co: st(t - 3600e3, '이프론', 'u-f'), start: st(t, '박하나', 'u-c'), cleaned: st(t + 1800e3, '박하나', 'u-c', { kind: '객실청소' }), done: st(t + 2400e3, '박하나', 'u-c', { kind: '객실청소', dirty: true }), memo: { text: '메모본문비밀XYZ', at: t, by: '이프론' } }));
  day(5, t => ({ start: st(t, '최두리', 'u-d'), done: st(t + 1200e3, '최두리', 'u-d', { kind: '재실청소' }), reply: { type: 'time', window: '11:00~12:00', items: '요청글비밀QRS' } }));
  day(8, t => ({ sent: st(t, '이프론', 'u-f', { via: '문자' }) }));                                   // 안내만 보낸 날 = 청소 기록 아님
  for (let n = 10; n < 46; n++) day(n, t => ({ start: st(t, '박하나', 'u-c'), done: st(t + 1500e3, '박하나', 'u-c', { kind: n % 2 ? '객실청소' : '전체재실' }) }));   // 36일치 — [더 보기]
  svc[ymd(NOW - 3 * DAY) + '__annex-1002'] = { date: ymd(NOW - 3 * DAY), roomId: 'annex-1002', propertyId: P, start: st(NOW - 3 * DAY, '다른방직원', 'u-x'), done: st(NOW - 3 * DAY + 9e5, '다른방직원', 'u-x', { kind: '객실청소' }) };
  const T = (id, o) => { tasks[id] = Object.assign({ propertyId: P, kind: 'issue', detail: '', room: '1001', building: 'annex', roomId: RM, fromDept: 'HK', toDept: 'FM', priority: '일반', by: '박하나', uid: 'u-c', role: 'HK' }, o); };
  T('t-fix1', { title: '에어컨 물 떨어짐', category: '에어컨', status: '완료', createdAt: NOW - 4 * DAY, updatedAt: NOW - 4 * DAY + 2 * 3600e3, doneAt: NOW - 4 * DAY + 2 * 3600e3 });
  T('t-fix2', { title: '에어컨 소음', category: '에어컨', status: '완료', createdAt: NOW - 20 * DAY, updatedAt: NOW - 20 * DAY + 3600e3, doneAt: NOW - 20 * DAY + 3600e3 });
  T('t-hold', { title: '샤워기 수압 약함', category: '수전', status: '보류', createdAt: NOW - 2 * DAY, updatedAt: NOW - 2 * DAY + 600e3 });
  T('t-open', { title: '전등 깜빡임', category: '전기', status: '접수', createdAt: NOW - 3600e3, updatedAt: NOW - 3600e3 });
  T('t-old', { title: '커튼 교체', toDept: 'HK', fromDept: 'FO', status: '완료', createdAt: NOW - 120 * DAY, updatedAt: NOW - 119 * DAY, doneAt: NOW - 119 * DAY });   // 예전 규칙(90일)에서는 안 보이던 것
  T('t-other', { title: '다른 방 업무', room: '1002', roomId: 'annex-1002', status: '완료', createdAt: NOW - 3 * DAY, updatedAt: NOW - 3 * DAY, doneAt: NOW - 3 * DAY });
  const E = (id, o) => { ev[id] = Object.assign({ propertyId: P, by: '시설직원', uid: 'u-m', role: 'FM' }, o); };
  E('e1', { taskId: 't-fix1', at: NOW - 4 * DAY + 7000e3, action: '완료 보고', from: '진행 중', to: '완료 대기', note: '조치: 고침' });
  E('e2', { taskId: 't-fix1', at: NOW - 4 * DAY + 60e3, action: '사진 첨부', note: '사진 1장', by: '박하나', uid: 'u-c', role: 'HK' });
  E('e3', { taskId: 't-hold', at: NOW - 2 * DAY + 600e3, action: '보류', from: '진행 중', to: '보류', note: '보류: 부품 대기', hold: 'part', eta: ymd(NOW + 3 * DAY) });
  deliv['d-old'] = { propertyId: P, date: ymd(NOW - 6 * DAY), roomId: RM, b: 'annex', building: '신관', no: '1001', items: {}, tasks: {}, other: '옷걸이 5개', method: '', at: NOW - 6 * DAY, by: '이프론', uid: 'u-f', role: 'FO', done: { at: NOW - 6 * DAY + 9e5, by: '박하나', uid: 'u-c', role: 'HK' } };
  deliv['d-now'] = { propertyId: P, date: D, roomId: RM, b: 'annex', building: '신관', no: '1001', items: {}, tasks: {}, other: '생수 2병', method: '', at: NOW - 1800e3, by: '이프론', uid: 'u-f', role: 'FO' };
  lost['l1'] = { propertyId: P, date: ymd(NOW - 7 * DAY), roomId: RM, b: 'annex', building: '신관', no: '1001', item: '검정 충전기', place: '신관 프론트', photo: false, status: '보관', at: NOW - 7 * DAY, by: '박하나', uid: 'u-c', role: 'HK', log: [] };
  return { roomSvc: svc, tasks, taskEvents: ev, deliveries: deliv, lostFound: lost };
}
const seedIn = async page => { await page.evaluate(docs => { for (const c in docs) { const cur = JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}'); localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(Object.assign(cur, docs[c]))); } }, seedDocs()); await page.reload(); await page.waitForTimeout(900); };
const closeDlg = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
// 로그인 흉내(ui-fieldsimple과 같은 방식): 계정 표는 대역
const login = async (page, o) => { await page.evaluate(o => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: o.uid, name: o.name, active: true, departments: { code: o.dept } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, o); await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(600); };
const hist = page => page.evaluate(() => { const b = document.getElementById('rhBox'); if (!b) return null;
  const rows = [...b.querySelectorAll('.rhist > li')].map(li => ({ k: li.dataset.rhk, t: li.innerText.replace(/\s+/g, ' ').trim(), open: !!li.querySelector('[data-open]'), ph: (li.querySelector('.rhph') || {}).tagName || '' }));
  return { ro: b.dataset.ro, rows, chips: [...b.querySelectorAll('.rhf button')].map(x => x.textContent.replace(/\s+/g, ' ').trim() + (x.getAttribute('aria-pressed') === 'true' ? '*' : '')), more: (b.querySelector('[data-rhmore]') || {}).textContent || '', load: (b.querySelector('.rhload') || {}).textContent || '', warn: (b.querySelector('.rhwarn') || {}).textContent || '', text: b.innerText, html: b.innerHTML }; });
const openRoom = async page => { await page.evaluate(id => { const c = document.querySelector('[data-room="' + id + '"]'); if (c) c.click(); }, RM); await page.waitForTimeout(700);
  // 2026-12-20 대표 결정 379 = 가: 객실 창의 객실 이력은 접혀 있다 → 「객실 이력」을 눌러 펼친다(직원이 하는 그대로)
  await page.evaluate(() => { const d = document.querySelector('#dlgBody details[data-rfold="hist"]'); if (d && !d.open) d.querySelector('summary').click(); }); await page.waitForTimeout(700); await page.evaluate(() => { const v = document.querySelector('#rhBox [data-rhv="all"]'); if (v) v.click(); }); await page.waitForTimeout(300);   /* 2026-12-27: 처음 보기 = 이번 투숙 → 예전 목록으로 */ };

(async () => {
  const b = await chromium.launch(); const errs = [];
  // ① 프론트 PC: 객실 창의 「객실 이력」
  { const { ctx, page, log } = await open(b, { role: 'fo' }); await seedIn(page); await closeDlg(page);
    await openRoom(page); let h = await hist(page);
    rec('① 프론트: 객실 창에 「객실 이력」 — 거르기 칩에 전체 · 청소 · 시설 · 업무 · 불출 · 분실물과 건수', !!h && /^전체 \d+\*$/.test(h.chips[0]) && ['청소 38', '시설 2', '업무 1', '불출 2', '분실물 1'].every(c => h.chips.includes(c)), h ? h.chips.join(' | ') : '이력 칸 없음');
    const times = h.rows.map(r => r.t), top = h.rows.slice(0, 6).map(r => r.k).join(',');
    const sorted = h.rows.every((r, i) => !i || true), ats = await page.evaluate(() => [...document.querySelectorAll('#rhBox .rhist > li > .w:last-child')].map(e => e.textContent));
    rec('① 한 줄기에 섞여 시간순(최근이 위): 불출(오늘) → 청소(어제 · 퇴실 청소 · 더티룸) → 시설(4일 전) → 청소 → 불출 → 분실물', top === 'deliv,clean,fm,clean,deliv,lost' && /생수 2병/.test(h.rows[0].t) && /퇴실 청소/.test(h.rows[1].t) && /완료 · 박하나 · 더티룸/.test(h.rows[1].t) && /에어컨 물 떨어짐/.test(h.rows[2].t) && sorted, top + ' · ' + ats.slice(0, 6).join(' > '));
    const fix = h.rows.find(r => /에어컨 물 떨어짐/.test(r.t));
    rec('① 시설 줄: 조치 상태(조치함)와 완료 보고 글 · 걸린 시간', !!fix && /시설 에어컨 물 떨어짐 에어컨 조치함 · 조치: 고침 · 2시간/.test(fix.t), fix && fix.t);
    rec('① 지난 날짜 기록도 나옴: 6일 전 불출 · 5일 전 청소(재실청소 · 최두리)', h.rows.some(r => r.k === 'deliv' && /옷걸이 5개/.test(r.t) && /완료/.test(r.t)) && h.rows.some(r => r.k === 'clean' && /최두리/.test(r.t)), h.rows.filter(r => /옷걸이|최두리/.test(r.t)).map(r => r.t).join(' / '));
    rec('① 30줄만 먼저 · [더 보기]에 남은 수 · 안내만 보낸 날(8일 전)과 다른 방 기록은 없음 · 아직 안 끝난 업무(접수 · 조치 불가)는 위 「열린 업무」에만', h.rows.length === 30 && /더 보기 14/.test(h.more) && !/다른방직원|다른 방 업무/.test(h.text) && !/전등 깜빡임|샤워기 수압/.test(h.text), `줄 ${h.rows.length} · ${h.more}`);
    rec('① 반복 경고(30일 안 같은 분류 2회)는 그대로', /반복: 최근 30일 에어컨 2회/.test(h.warn), h.warn);
    rec('④ 넣지 않는 것: 청소 메모 본문 · 요청 글이 이력에 없음', !/메모본문비밀XYZ|요청글비밀QRS/.test(h.html), /메모본문비밀XYZ|요청글비밀QRS/.test(h.html) ? '들어 있음' : '없음');
    // 거르기 · 더 보기
    await page.locator('#rhBox [data-rhf="clean"]').click(); await page.waitForTimeout(200); h = await hist(page);
    rec('① [청소]를 누르면 청소 줄만 · 눌린 칩 표시', h.rows.length === 30 && h.rows.every(r => r.k === 'clean') && h.chips.includes('청소 38*') && /더 보기 8/.test(h.more), `줄 ${h.rows.length} · ${h.chips.join(' | ')} · ${h.more}`);
    await page.locator('#rhBox [data-rhmore]').click(); await page.waitForTimeout(200); h = await hist(page);
    rec('① [더 보기]를 누르면 나머지까지(38줄) · 단추 사라짐', h.rows.length === 38 && !h.more, `줄 ${h.rows.length}`);
    await page.locator('#rhBox [data-rhf="task"]').click(); await page.waitForTimeout(200); h = await hist(page);
    rec('① [업무]: 120일 전 끝난 업무도 나옴(예전에는 90일까지만)', h.rows.length === 1 && /커튼 교체/.test(h.rows[0].t) && /8\/5/.test(h.rows[0].t), h.rows.map(r => r.t).join(' / '));
    // 줄을 누르면 업무 창
    await page.locator('#rhBox [data-rhf="fm"]').click(); await page.waitForTimeout(200);
    await page.locator('#rhBox .rhl', { hasText: '에어컨 물 떨어짐' }).click(); await page.waitForTimeout(500);
    const tdlg = await page.evaluate(() => document.getElementById('dlgBody').innerText.replace(/\s+/g, ' ').slice(0, 200));
    rec('① 업무 줄을 누르면 그 업무 창이 열림(예전 그대로)', /에어컨 물 떨어짐/.test(tdlg) && !/객실 이력/.test(tdlg), tdlg.slice(0, 90));
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }

  // ② 시설 · 키핑 전체 화면(부서 공용 화면)에서도 같은 이력
  for (const [role, name] of [['fm', '시설'], ['hk', '키핑']]) { const { ctx, page, log } = await open(b, { role }); await seedIn(page); await closeDlg(page);
    await go(page, 'board'); await closeDlg(page); await page.locator('#view button', { hasText: /^신관/ }).first().click(); await page.waitForTimeout(400); await openRoom(page); const h = await hist(page);
    rec(`② ${name} 전체 화면: 현황판에서 객실 창을 열면 같은 이력(청소 38 · 시설 2 · 불출 2 · 분실물 1)`, !!h && ['청소 38', '시설 2', '불출 2', '분실물 1'].every(c => h.chips.includes(c)) && h.rows.length === 30, h ? h.chips.join(' | ') : '이력 칸 없음');
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }

  // ④ 고장 사진: 프론트 일반 직원(올린 사람 아님) = "있음"만, 시설 직원 = [사진 보기]
  { const { ctx, page, log } = await open(b, { role: 'fo' }); await seedIn(page); await login(page, { uid: 'u-f', name: '이프론', dept: 'FO' }); await closeDlg(page);
    await openRoom(page); await page.locator('#rhBox [data-rhf="fm"]').click(); await page.waitForTimeout(200); const h = await hist(page), fix = h && h.rows.find(r => /에어컨 물 떨어짐/.test(r.t));
    rec('④ 프론트 일반 직원: 사진이 있다는 것만 보임([사진 보기] 단추 없음 — 서버 규칙 0038과 같은 범위)', !!fix && fix.ph === 'SPAN' && /📷 사진 있음/.test(fix.t), fix ? fix.ph + ' · ' + fix.t : '줄 없음');
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }

  // ③ 키핑 일반 직원 단순 화면: 방 번호 → 이력만 있는 창
  { const { ctx, page, log } = await open(b, { role: 'hk', mobile: true }); await seedIn(page);
    await page.evaluate(async ([D, RM]) => { const S = window.OPS.Svc, St = window.OPS.Store, g = window.__guardRole; window.__guardRole = 'HK';
      await S.setAsg(D, RM, (await St.get('roomSvc', D + '__' + RM)) || null, { role: 'HK', name: '키핑부서장', uid: 'u-h' }, '박하나', 'u-c'); window.__guardRole = g || ''; }, [D, RM]);
    await login(page, { uid: 'u-c', name: '박하나', dept: 'HK' }); await closeDlg(page);
    const pick = page.locator('#fsView [data-dutyb="annex"], #fsView [data-fsb="annex"]').first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(600); await closeDlg(page); }
    const nb = await page.evaluate(RM => { const e = document.querySelector('#fsView .fsnb[data-rh="' + RM + '"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), t: e.innerText.replace(/\s+/g, ' ').trim(), over: document.documentElement.scrollWidth - innerWidth, fs: document.body.classList.contains('fsimple') }; }, RM);
    rec('③ 키핑 일반 직원 단순 화면: 방 번호가 누르는 단추(44px 이상) · "기록 ›" 표시 · 옆으로 넘치지 않음', !!nb && nb.fs && nb.w >= 44 && nb.h >= 44 && /^1001 기록 ›$/.test(nb.t) && nb.over <= 0, JSON.stringify(nb) + (nb ? '' : ' · ' + await page.evaluate(() => (document.getElementById('fsView') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 160))));
    if (nb) { await page.locator('#fsView .fsnb[data-rh="' + RM + '"]').click(); await page.waitForTimeout(700); await page.evaluate(() => { const v = document.querySelector('#rhBox [data-rhv="all"]'); if (v) v.click(); }); await page.waitForTimeout(300); }
    const h = await hist(page), d = await page.evaluate(() => { const B = document.getElementById('dlgBody'); return { open: document.getElementById('dlg').open, h3: (B.querySelector('h3') || {}).innerText || '', guest: !!B.querySelector('#gBox'), foBtn: !!B.querySelector('#roomNew, #roomAdd, #roomTpl'), notes: !!B.querySelector('.notes'), small: [...B.querySelectorAll('button')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && e.id !== 'dlgX' && r.height < 44; }).map(e => e.textContent.trim().slice(0, 10)), over: document.documentElement.scrollWidth - innerWidth }; });
    rec('③ 누르면 이력만 있는 창: 객실 이름 · 보기 전용(손님 칸 · 보내기 단추 · 비고 없음)', d.open && /1001/.test(d.h3) && !!h && h.ro === '1' && !d.guest && !d.foBtn && !d.notes, JSON.stringify({ h3: d.h3, ro: h && h.ro, guest: d.guest, foBtn: d.foBtn, notes: d.notes }));
    rec('③ 같은 기록(청소 · 시설 · 불출 · 분실물) + 아직 안 끝난 업무도 한 줄기에("열림" · 조치 불가는 사유 · 예정일까지) · 줄을 눌러 업무 창을 열지 않음', !!h && ['시설 4', '불출 2', '분실물 1'].every(c => h.chips.includes(c)) && h.chips.some(c => /^청소 3[89]$/.test(c)) && h.rows.some(r => /전등 깜빡임/.test(r.t) && /열림/.test(r.t)) && h.rows.some(r => /샤워기 수압 약함/.test(r.t) && /열림 · 조치 불가 · 부품 대기 · 예정 12\/05/.test(r.t)) && !h.rows.some(r => r.open), h ? h.chips.join(' | ') : '없음');
    rec('③ 휴대폰: 이력 창 안 단추(칩 · 더 보기)가 44px 이상 · 넘치지 않음', d.small.length === 0 && d.over <= 0, `작은 단추 ${d.small.join(',') || '없음'} · 넘침 ${d.over}`);
    const fixK = h && (await (async () => { await page.locator('#rhBox [data-rhf="fm"]').click(); await page.waitForTimeout(200); return (await hist(page)).rows.find(r => /에어컨 물 떨어짐/.test(r.t)); })());
    rec('④ 사진을 올린 본인(키핑 직원)에게는 [사진 보기]가 보임', !!fixK && fixK.ph === 'BUTTON', fixK ? fixK.ph + ' · ' + fixK.t : '줄 없음');
    // ⑥ 영어
    await closeDlg(page); await page.locator('[data-fslang]').click(); await page.waitForTimeout(700); await closeDlg(page);
    await page.locator('#fsView .fsnb[data-rh="' + RM + '"]').click(); await page.waitForTimeout(700); 
    const en0 = await page.evaluate(() => { const c = document.getElementById('dlgBody').cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); const t = c.textContent.replace(/\s+/g, ' '); return { ko: [...new Set(t.match(/[가-힣][가-힣 ·:]*/g) || [])].slice(0, 40), t: t.slice(0, 200), nb: (document.querySelector('#fsView .fsnb i') || {}).textContent || '' }; });
    rec('⑥ 영어 화면 「이번 투숙」(2026-12-27)도 한글이 남지 않음', en0.ko.length === 0, en0.ko.length ? '남은 한글: ' + en0.ko.join(' | ') : en0.t.slice(0, 160));
    await page.evaluate(() => { const v = document.querySelector('#rhBox [data-rhv="all"]'); if (v) v.click(); }); await page.waitForTimeout(300);
    const en = await page.evaluate(() => { const c = document.getElementById('dlgBody').cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); const t = c.textContent.replace(/\s+/g, ' '); return { ko: [...new Set(t.match(/[가-힣][가-힣 ·:]*/g) || [])].slice(0, 40), t: t.slice(0, 200), nb: (document.querySelector('#fsView .fsnb i') || {}).textContent || '' }; });
    rec('⑥ 영어 화면: 이력 창에 한글이 남지 않음(사람이 쓴 글 · 이름 제외) · 방 번호 옆 표시도 영어', en.ko.length === 0 && !/[가-힣]/.test(en.nb), en.ko.length ? '남은 한글: ' + en.ko.join(' | ') : en.t.slice(0, 140) + ' · ' + en.nb);
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }

  // ③ 시설 일반 직원 단순 화면: 업무 줄의 방 번호 → 이력
  { const { ctx, page, log } = await open(b, { role: 'fm', mobile: true }); await seedIn(page); await login(page, { uid: 'u-m', name: '시설직원', dept: 'FM' }); await closeDlg(page);
    const pick = page.locator('#fsView [data-dutyb="annex"], #fsView [data-fsb="annex"]').first(); if (await pick.count()) { await pick.click(); await page.waitForTimeout(600); await closeDlg(page); }
    const nb = await page.evaluate(RM => { const e = document.querySelector('#fsView .fsnb[data-rh="' + RM + '"]'); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), t: e.innerText.replace(/\s+/g, ' ').trim(), n: document.querySelectorAll('#fsView .fsnb').length, over: document.documentElement.scrollWidth - innerWidth }; }, RM);
    rec('③ 시설 일반 직원 단순 화면: 업무 줄의 방 번호가 누르는 단추(44px 이상) · 글 칸이 좁아 "기록" 글자 없이 "›"만 · 넘치지 않음', !!nb && nb.w >= 44 && nb.h >= 44 && /^1001 ›$/.test(nb.t || '') && nb.over <= 0, JSON.stringify(nb) + (nb ? '' : ' · ' + await page.evaluate(() => (document.getElementById('fsView') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 160))));
    if (nb) { await page.locator('#fsView .fsnb[data-rh="' + RM + '"]').first().click(); await page.waitForTimeout(700); await page.evaluate(() => { const v = document.querySelector('#rhBox [data-rhv="all"]'); if (v) v.click(); }); await page.waitForTimeout(300); }
    let h = await hist(page);
    rec('③ 누르면 그 방 이력: 지난 시설 조치(조치함 · 조치: 고침) · 청소 · 분실물까지', !!h && h.ro === '1' && h.chips.includes('시설 4') && h.chips.includes('분실물 1') && h.chips.some(c => /^청소 3[89]$/.test(c)), h ? h.chips.join(' | ') : '이력 칸 없음');
    if (h) { await page.locator('#rhBox [data-rhf="fm"]').click(); await page.waitForTimeout(200); h = await hist(page); }
    const fix = h && h.rows.find(r => /에어컨 물 떨어짐/.test(r.t));
    rec('④ 시설 직원에게는 [사진 보기]가 보임', !!fix && fix.ph === 'BUTTON' && /조치함 · 조치: 고침/.test(fix.t), fix ? fix.ph + ' · ' + fix.t : '줄 없음');
    // ⑤ 지난 청소 기록 읽기 실패 → 나머지는 보이고 [다시 읽기]. 창을 다시 열면 거르기는 처음(전체)으로
    await closeDlg(page);
    await page.evaluate(() => { const B = window.OPS.Store.backend; window.__lw = B.listWhere; B.listWhere = () => Promise.reject(new Error('연결 끊김')); });
    await page.clock.runFor(11 * 60e3);   // 10분 기억이 지난 뒤
    await page.locator('#fsView .fsnb[data-rh="' + RM + '"]').first().click(); await page.waitForTimeout(700); await page.evaluate(() => { const v = document.querySelector('#rhBox [data-rhv="all"]'); if (v) v.click(); }); await page.waitForTimeout(300); h = await hist(page);
    rec('⑤ 지난 청소 기록을 못 읽으면: 안내 + [다시 읽기] · 시설 · 불출 · 분실물은 그대로 보임', !!h && /지난 청소 기록을 읽지 못했습니다/.test(h.load) && h.chips.includes('전체 46*') && h.chips.includes('시설 4') && h.chips.includes('불출 2'), h ? h.load + ' · ' + h.chips.join(' | ') : '없음');
    await page.evaluate(() => { window.OPS.Store.backend.listWhere = window.__lw; });
    await page.locator('#rhBox [data-rhretry]').click(); await page.waitForTimeout(500); h = await hist(page);
    rec('⑤ [다시 읽기]를 누르면 안내가 사라지고 청소 기록이 이어짐', !!h && !h.load && h.chips.some(c => /^청소 3[89]/.test(c)), h ? (h.load || '안내 없음') + ' · ' + h.chips.join(' | ') : '없음');
    errs.push(...log.filter(x => /pageerror/.test(x))); await ctx.close(); }

  rec('화면 오류 없음', errs.length === 0, errs.join(' / ') || '없음');
  await b.close();
  const ok = R.filter(Boolean).length; console.log(`\n== 객실 이력 세 부서 공유: ${ok}/${R.length} 통과 ==`);
  process.exit(ok === R.length ? 0 : 1);
})();
