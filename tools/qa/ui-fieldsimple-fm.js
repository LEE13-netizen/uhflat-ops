// 2026-12-06 3단계 ③ 시설 일반 직원 단순 화면 (docs/현장직원-단순화면-설계.md 5 · 6장, js/app.js fieldSimple · fmView)
//   ① 누가 쓰나: 시설 일반 직원만(부서장 · 책임 매니저는 전체 화면) · 시험판 깃발(fieldSimpleTest + 시설 화면)
//   ② 시설은 두 동 전체: 근무 시작 때 동을 묻지 않음 · 목록에 본관 · 신관 업무가 함께(동 꼬리표) · 순서(긴급 → 오늘 입실 → 받은 순)
//   ③ 큰 단추 1개: ▶ 시작 → ✔ 완료 보고(조치 그림 1번 = 조치 기록) · 완료 보고한 것은 "확인 기다림"에 남음(ERR-046)
//   ④ 보류는 이유 그림이 필수이고 줄에 남음(ERR-047) · 반려된 업무는 "↩ 반려"가 보임 · 30일 반복 수리 표시(ERR-048)
//   ⑤ 방 못 씀(판매 중지) 2번, 사유 = 업무 제목(ERR-045) · 완료 보고 뒤 판매 중지 풀기를 물음
//   ⑥ 문제 알리기(호수 입력, 두 동에 다 있는 호수는 동 필수) · 도움 · 새 업무 카드 OK
//   ⑦ 영문 화면에 한글이 남지 않음(사람이 쓴 글 · 이름 제외) · 390/360px에서 넘치지 않음 · 단추 44px 이상
//   서버 규칙은 바꾸지 않았다. 이름은 지어낸 것
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const login = (page, o) => page.evaluate(o => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'FM', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FM'], lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, o).then(() => paint(page));
const noDlg = async page => { await page.waitForTimeout(450); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(500); };
const col = (page, c) => page.evaluate(c => Object.entries(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')).map(([id, v]) => Object.assign({ id }, v)), c);
const task = async (page, title) => (await col(page, 'tasks')).find(t => t.title === title) || null;
const needT = page => page.evaluate(() => { const m = document.getElementById('fsNeed'); return m && document.getElementById('dlg').open ? m.textContent : ''; });   // 2026-12-17: 창이 떠 있을 때는 알림 줄 대신 창 안 한 줄
const toastT = page => page.evaluate(() => { const a = document.getElementById('opsToast'); return a && /\bon\b/.test(a.className) ? a.textContent.replace(/\s+/g, ' ').trim() : ''; });
const view = page => page.evaluate(() => {
  const v = document.getElementById('fsView');
  const vis = e => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const T = e => e ? e.innerText.replace(/\s+/g, ' ').trim() : '';
  return { fs: document.body.classList.contains('fsimple'), has: !!v, menu: vis(document.getElementById('menuBtn')),
    rows: v ? [...v.querySelectorAll('.fsrow')].map(r => ({ id: r.dataset.fsrow, cls: r.className, t: T(r), go: T(r.querySelector('.fsgo')), nGo: r.querySelectorAll('.fsgo').length, subs: [...r.querySelectorAll('.fsa .fs2')].map(T), h: Math.round(r.getBoundingClientRect().height),
      bh: [...r.querySelectorAll('button')].map(x => Math.round(x.getBoundingClientRect().height)) })) : [],
    sum: T(v && v.querySelector('.fssum')), news: T(v && v.querySelector('.fsnews')), fold: T(v && v.querySelector('.fsfold summary')), minis: v ? [...v.querySelectorAll('.fsm')].map(e => e.textContent.replace(/\s+/g, ' ').trim()) : [],   // 접힌 칸이라 textContent로 읽는다
    duty: v ? [...v.querySelectorAll('.fsduty button')].map(x => ({ t: T(x), b: x.dataset.dutyb || '' })) : [], end: !!(v && v.querySelector('[data-duty="end"]')),
    ov: document.documentElement.scrollWidth - innerWidth, all: T(v && v.querySelector('.fsall')) };
});
const row = (v, title) => v.rows.find(r => r.t.includes(title)) || null;
const sheet = page => page.evaluate(() => { const d = document.getElementById('dlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ').trim() : ''; });
const hangulLeft = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return 'none'; const c = e.cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); return (c.textContent.match(/[가-힣][가-힣 ·]*/g) || []).slice(0, 5).join(' | '); }, sel);
const clickRow = async (page, title, sel) => { const r = page.locator('.fsrow', { hasText: title }); await r.locator(sel).first().click(); await page.waitForTimeout(600); };

(async () => {
  const b = await chromium.launch();
  { // ================= 시설 일반 직원 =================
    const { ctx, page } = await open(b, { role: 'fm', mobile: true, time: D + 'T10:00:00+09:00' });
    // 시험 자료에서 방 고르기: 오늘 입실 방 · 연박 방 · 두 동에 다 있는 호수
    const info = await page.evaluate(D => {
      const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}, ids = Object.keys(r).sort();
      const no = id => id.split('-')[1], inn = ids.filter(k => /입실/.test(r[k].stay)), stay = ids.filter(k => r[k].stay === '연박');
      const both = ids.filter(k => k.startsWith('main-') && ids.includes('annex-' + no(k))).map(no);
      return { inMain: inn.find(k => k.startsWith('main-')), inAnnex: inn.find(k => k.startsWith('annex-')), stayMain: stay.find(k => k.startsWith('main-') && both.includes(no(k))), stayAnnex: stay.find(k => k.startsWith('annex-')), both };
    }, D);
    const no = id => id.split('-')[1], bd = id => id.split('-')[0];
    const A = info.inMain, U = info.inAnnex, S1 = info.stayMain, S2 = info.stayAnnex;
    rec('시험 자료: 오늘 입실(본관 · 신관) · 연박 방 · 두 동에 다 있는 호수가 있음', !!(A && U && S1 && S2 && info.both.length), `${A} ${U} ${S1} ${S2} 겹치는 호수 ${info.both.length}`);
    await page.evaluate(async ([A, U, S1, S2]) => {
      const C = window.OPS.Core, fo = { role: 'FO', name: '이프론', uid: 'u-f' }, hk = { role: 'HK', name: '박하나', uid: 'u-c' }, fm = { role: 'FM', name: '옛기사', uid: 'u-o' };
      const no = id => id.split('-')[1], bd = id => id.split('-')[0], rm = id => ({ room: no(id), building: bd(id), roomId: id });
      window.__guardRole = 'FM';   // 지난 수리 2건(같은 방, 끝남) → 반복 표시용
      for (const n of [1, 2]) { const t = await C.createTask(Object.assign({ kind: 'repair', title: `지난 수리 ${n}`, category: '냉방/난방', toDept: 'FM' }, rm(S1)), fm); window.__guardRole = 'MG'; await window.OPS.Store.update('tasks', t.id, { status: '완료', doneAt: Date.now() }); window.__guardRole = 'FM'; }
      window.__guardRole = 'FO';
      await C.createTask(Object.assign({ kind: 'repair', title: '에어컨 안 나옴', category: '냉방/난방', priority: '일반', toDept: 'FM' }, rm(S1)), fo);
      await C.createTask(Object.assign({ kind: 'repair', title: '전등 나감', category: '전기/조명', priority: '일반', toDept: 'FM' }, rm(A)), fo);
      await C.createTask({ kind: 'repair', title: '로비 문 삐걱', category: '기타', priority: '일반', toDept: 'FM' }, fo);
      await C.createTask(Object.assign({ kind: 'repair', title: '변기 물 샘', detail: '손님이 밤에 말함', category: '수도/배관', priority: '긴급', toDept: 'FM' }, rm(S2)), fo);
      await C.createTask(Object.assign({ kind: 'pwchange', title: '비번 바꾸기', toDept: 'FM' }, rm(U)), fo);
      window.__guardRole = 'HK';
      await C.createTask({ kind: 'issue', title: '키핑끼리 도움', toDept: 'HK', priority: '일반' }, hk);
      window.__guardRole = '';
    }, [A, U, S1, S2]);
    await login(page, { uid: 'u-m', name: '최시설', title: '시설 기사' }); await noDlg(page);
    let v = await view(page);
    rec('시설 일반 직원: 단순 화면(메뉴 없음)', v.fs && v.has && !v.menu, `fsimple=${v.fs} 메뉴=${v.menu}`);
    rec('시설로 온 열린 업무만, 본관 · 신관 모두(끝난 것 · 다른 부서 것 없음)', v.rows.length === 5 && !v.rows.some(r => /지난 수리|키핑끼리/.test(r.t)) && v.rows.some(r => r.t.startsWith('본관')) && v.rows.some(r => r.t.startsWith('신관')), `${v.rows.length}줄: ${v.rows.map(r => r.t.slice(0, 14)).join(' / ')}`);
    const ord = v.rows.map(r => ['변기 물 샘', '전등 나감', '비번 바꾸기', '에어컨 안 나옴', '로비 문 삐걱'].findIndex(t => r.t.includes(t)));
    rec('순서: 긴급 → 오늘 입실 객실(받은 순) → 나머지(받은 순)', ord.join(',') === '0,1,2,3,4', ord.join(','));
    let r0 = row(v, '변기 물 샘');
    rec('긴급 줄: 빨간 줄 · "긴급" · 내용(원문) · 분류 그림', /hot/.test(r0.cls) && /긴급/.test(r0.t) && /🚿 물·배관/.test(r0.t) && /손님이 밤에 말함/.test(r0.t), r0.t.slice(0, 70));
    rec('오늘 입실 객실 표시 · 위치 없는 업무 · 비번 변경 그림', /오늘 입실/.test(row(v, '전등 나감').t) && !/오늘 입실/.test(row(v, '에어컨 안 나옴').t) && /위치 없음/.test(row(v, '로비 문 삐걱').t) && /🔑 비번 변경/.test(row(v, '비번 바꾸기').t), row(v, '비번 바꾸기').t.slice(0, 50));
    rec('같은 객실 수리 30일 안 3번째 표시(ERR-048)', /🔁 30일 3번째/.test(row(v, '에어컨 안 나옴').t), row(v, '에어컨 안 나옴').t.slice(0, 80));
    rec('줄마다 큰 단추 1개 · 처음은 "▶ 시작"', v.rows.every(r => r.nGo === 1 && /▶ 시작/.test(r.go)), v.rows.map(r => r.go).join(' | '));
    rec('객실 업무에는 [오늘 가능] · [⛔ 조치 불가] · [🚫 방 못 씀], 위치 없는 업무에는 [오늘 가능] · [⛔ 조치 불가]만(2026-12-08 「보류」 → 「조치 불가」, 대표 결정 79)', row(v, '전등 나감').subs.join('|') === '오늘 가능|⛔ 조치 불가|🚫 방 못 씀' && row(v, '로비 문 삐걱').subs.join('|') === '오늘 가능|⛔ 조치 불가', row(v, '로비 문 삐걱').subs.join('|'));
    const base = row(v, '전등 나감');
    rec('줄 높이 150px 이하(기본 줄) · 단추 44px 이상 · 넘침 0 (390px)', base.h <= 150 && v.rows.every(r => r.bh.every(h => h >= 44)) && v.ov <= 0, `줄 ${base.h}px · 단추 최소 ${Math.min(...v.rows.flatMap(r => r.bh))}px · 넘침 ${v.ov}`);
    rec('새 업무 카드: 확인 안 한 시설 업무 수', /새 업무 5/.test(v.news) && /남은 일 5/.test(v.sum), `${v.news} · ${v.sum}`);

    // ----- 근무 시작: 동을 묻지 않는다 -----
    rec('근무 시작 단추 1개(동 고르기 없음)', v.duty.length === 1 && v.duty[0].b === '' && /근무 시작/.test(v.duty[0].t), JSON.stringify(v.duty));
    await page.locator('.fsduty [data-duty="start"]').click(); await page.waitForTimeout(700);
    v = await view(page); const duty = (await col(page, 'duty')).filter(x => x.type === 'start' && x.name === '최시설');
    rec('근무 시작 1번 → 근무 기록(동 없음) · 동을 묻는 창 없음 · "근무 끝" 단추', duty.length === 1 && !duty[0].b && v.end && !(await sheet(page)), `기록 ${duty.length} · b=${duty[0] && duty[0].b} · 근무 끝=${v.end}`);

    // ----- 새 업무 카드 OK -----
    await page.locator('[data-fsack]').click(); await page.waitForTimeout(900);
    v = await view(page); let T = await col(page, 'tasks');
    rec('새 업무 카드 OK 1번 → 시설 업무 전부 확인 기록 · 카드 사라짐', !v.news && T.filter(t => t.toDept === 'FM' && t.status === '접수').every(t => t.ack && t.ack.FM), `카드="${v.news}"`);

    // ----- 시작 → 완료 보고(조치 그림) → 확인 기다림 -----
    await clickRow(page, '변기 물 샘', '[data-fmact="start"]');
    v = await view(page); let t = await task(page, '변기 물 샘');
    rec('▶ 시작 1번 → 진행 중 · 단추가 "✔ 완료 보고"', t.status === '진행 중' && !!t.startedAt && /✔ 완료 보고/.test(row(v, '변기 물 샘').go), `${t.status} · ${await toastT(page)}`);
    await clickRow(page, '변기 물 샘', '[data-fmopen="done"]');
    let sh = await sheet(page);
    rec('완료 보고 창: 조치 그림 3칸(고침 · 부품 교체 · 점검), 아직 저장 안 됨', /고침/.test(sh) && /부품 교체/.test(sh) && /이상 없음/.test(sh) && (await task(page, '변기 물 샘')).status === '진행 중', sh.slice(0, 80));
    await page.locator('#fsMemo').fill('밸브 조임'); await page.locator('[data-fmpick="done"][data-code="swap"]').click(); await page.waitForTimeout(800);
    t = await task(page, '변기 물 샘'); let ev = (await col(page, 'taskEvents')).filter(e => e.taskId === t.id);
    rec('조치 그림 1번 → 완료 대기(요청 부서 확인) · 조치가 이력에 남음(ERR-043)', t.status === '완료 대기' && ev.some(e => e.action === '완료 보고' && e.note === '조치: 부품 교체 · 밸브 조임' && e.by === '최시설'), `${t.status} · ${(ev.find(e => e.action === '완료 보고') || {}).note}`);
    v = await view(page);
    rec('완료 보고한 업무는 목록에서 빠지고 "확인 기다림 1"에 남음(ERR-046)', !row(v, '변기 물 샘') && /확인 기다림 1/.test(v.fold) && /확인 기다림 1/.test(v.sum) && v.minis.length === 1 && v.minis[0].includes(no(S2)), `${v.fold} · ${v.minis.join(',')}`);

    // ----- 반려 -----
    await page.evaluate(async id => { const C = window.OPS.Core, cur = Object.assign({ id }, JSON.parse(localStorage.getItem('opsFrame:v1:tasks'))[id]); window.__guardRole = 'FO'; await C.move(cur, '진행 중', { role: 'FO', name: '이프론', uid: 'u-f' }, '아직 물이 샘'); window.__guardRole = ''; }, t.id);
    await page.waitForTimeout(700); v = await view(page); r0 = row(v, '변기 물 샘');
    rec('프론트가 반려 → 목록 맨 위로 돌아오고 "↩ 반려 · 이유"가 보임(ERR-047)', !!r0 && /↩ 반려 · 아직 물이 샘/.test(r0.t) && /✔ 완료 보고/.test(r0.go) && v.rows[0].id === r0.id, r0 ? r0.t.slice(0, 80) : '줄 없음');

    // ----- 보류: 이유 필수 -----
    await clickRow(page, '에어컨 안 나옴', '[data-fmopen="hold"]');
    sh = await sheet(page);
    rec('보류 창: 이유 그림 4칸(부품 대기 · 외부 업체 · 손님 있음 · 다음 근무), 고르기 전에는 저장 안 됨', /부품 대기/.test(sh) && !/부품 기다림/.test(sh) && /외부 업체/.test(sh) && /손님 있음/.test(sh) && /다음 근무/.test(sh) && (await task(page, '에어컨 안 나옴')).status === '접수', sh.slice(0, 70));
    await page.locator('[data-fmpick="hold"][data-code="part"]').click(); await page.waitForTimeout(500);
    sh = await sheet(page); t = await task(page, '에어컨 안 나옴');
    rec('부품 대기를 고르면 예정일을 한 번 더 고름(내일 · 모레 · 3일 뒤 · 1주 뒤 · 날짜 고르기 · 모름) · 아직 저장 전', /예정일/.test(sh) && /내일/.test(sh) && /모레/.test(sh) && /3일 뒤/.test(sh) && /1주 뒤/.test(sh) && /날짜 고르기/.test(sh) && /모름/.test(sh) && t.status === '접수', sh.slice(0, 110));
    await page.locator('#dlg [data-fmpick="eta"]').nth(1).click(); await page.waitForTimeout(800);   // 모레 = 12/04
    t = await task(page, '에어컨 안 나옴'); ev = (await col(page, 'taskEvents')).filter(e => e.taskId === t.id); v = await view(page); r0 = row(v, '에어컨 안 나옴');
    let hv = ev.find(e => e.action === '보류') || {};
    rec('예정일 1번 → 보류 · 이유 코드와 예정일이 이력에 남고(업무 문서에는 칸을 만들지 않음) 줄에 "부품 대기 · 예정 12/04" · [📅 예정일] 단추', t.status === '보류' && hv.note === '보류: 부품 대기' && hv.hold === 'part' && hv.eta === '2026-12-04' && !('eta' in t) && !('hold' in t) && /⛔ 조치 불가 · 🧩 부품 대기 · 예정 12\/04/.test(r0.t) && /▶ 다시 시작/.test(r0.go) && r0.subs.includes('📅 예정일'), r0.t.slice(0, 80));
    const od = await page.evaluate(id => { const C = window.OPS.Core, t = Object.assign({ id }, JSON.parse(localStorage.getItem('opsFrame:v1:tasks'))[id]), d = 864e5, n = Date.now(); return [C.isOverdue(t, n), C.isOverdue(t, n + 2 * d), C.isOverdue(t, n + 3 * d)]; }, t.id);
    rec('기한 초과 계산(한 곳): 예정일(12/04) 당일까지는 아님 · 다음 날부터 기한 초과', od[0] === false && od[1] === false && od[2] === true, JSON.stringify(od));
    await clickRow(page, '에어컨 안 나옴', '[data-fmopen="eta"]');
    await page.locator('#dlg [data-fmpick="eta"][data-code=""]').click(); await page.waitForTimeout(800);
    ev = (await col(page, 'taskEvents')).filter(e => e.taskId === t.id); v = await view(page); r0 = row(v, '에어컨 안 나옴'); t = await task(page, '에어컨 안 나옴');
    const e2 = ev.filter(e => e.action === '예정일');
    const od2 = await page.evaluate(id => { const C = window.OPS.Core, t = Object.assign({ id }, JSON.parse(localStorage.getItem('opsFrame:v1:tasks'))[id]); return C.isOverdue(t, Date.now() + 30 * 864e5); }, t.id);
    rec('[📅 예정일] → 모름: 상태는 그대로 보류 · 바꾼 것이 이력 한 줄로 남음(누가) · 줄에 "예정일 모름" · 예정일 없는 보류는 기한 초과로 세지 않음', t.status === '보류' && e2.length === 1 && e2[0].eta === '' && e2[0].hold === 'part' && !!e2[0].by && /부품 대기 · 예정일 모름/.test(r0.t) && od2 === false, r0.t.slice(0, 80));
    rec('보류한 업무는 목록 맨 아래 · 남은 일에 그대로 셈', v.rows[v.rows.length - 1].id === t.id && /남은 일 5/.test(v.sum), v.sum);
    await clickRow(page, '에어컨 안 나옴', '[data-fmact="start"]');
    t = await task(page, '에어컨 안 나옴');
    rec('▶ 다시 시작 1번 → 진행 중', t.status === '진행 중', `${t.status} · ${await toastT(page)}`);

    // ----- 방 못 씀(판매 중지) -----
    await clickRow(page, '에어컨 안 나옴', '[data-fmopen="ooo"]');
    sh = await sheet(page);
    rec('방 못 씀 창: 무엇이 바뀌는지 알리고 단추 1개', /판매 중지로 바꿉니다/.test(sh) && (await page.locator('#dlg [data-fmpick="ooo"]').count()) === 1, sh.slice(0, 80));
    await page.locator('#dlg [data-fmpick="ooo"][data-code="on"]').click(); await page.waitForTimeout(900);
    let oo = (await col(page, 'ooo')).find(x => x.id === S1); v = await view(page); r0 = row(v, '에어컨 안 나옴');
    rec('2번 만에 판매 중지 · 사유 = 업무 제목 · 누가 했는지 남음(ERR-045)', !!oo && oo.on === true && oo.why === '에어컨 안 나옴' && oo.by === '최시설' && /🚫 판매 중지 중/.test(r0.t) && r0.subs.includes('✔ 판매 중지 풀기'), oo ? `${oo.on} · ${oo.why} · ${oo.by}` : '기록 없음');
    await clickRow(page, '에어컨 안 나옴', '[data-fmopen="done"]');
    await page.locator('[data-fmpick="done"][data-code="fix"]').click(); await page.waitForTimeout(900);
    sh = await sheet(page); t = await task(page, '에어컨 안 나옴');
    rec('판매 중지 중인 방을 완료 보고하면 풀지 묻는다', t.status === '완료 대기' && /판매 중지 중/.test(sh) && /판매 중지 풀기/.test(sh) && /그대로 두기/.test(sh), sh.slice(0, 80));
    await page.locator('#dlg [data-fmpick="ooo"][data-code="off"]').click(); await page.waitForTimeout(900);
    oo = (await col(page, 'ooo')).find(x => x.id === S1);
    rec('"판매 중지 풀기" 1번 → 해제 기록(누가 · 왜)', !!oo && oo.on === false && oo.offBy === '최시설' && /에어컨 안 나옴/.test(oo.offWhy || ''), oo ? `${oo.on} · ${oo.offBy} · ${oo.offWhy}` : '기록 없음');

    // ----- 문제 알리기 -----
    await page.locator('.fsrow', { hasText: '전등 나감' }).locator('.fsk').click(); await page.waitForTimeout(200);
    await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
    let pre = await page.evaluate(() => ({ no: document.getElementById('fsNo').value, b: [...document.querySelectorAll('#dlg [data-fsb]')].filter(x => x.getAttribute('aria-pressed') === 'true').map(x => x.dataset.fsb).join(',') }));
    rec('문제 알리기: 마지막으로 누른 업무의 호수 · 동이 미리 들어감', pre.no === no(A) && pre.b === bd(A), JSON.stringify(pre));
    await page.locator('[data-fssend="water"]').click(); await page.waitForTimeout(800);
    t = await task(page, `${no(A)} 물·배관`);
    rec('그림 1번 → 시설 수리 업무(분류 · 방 · 동 자동), 내 목록에 바로 보임', !!t && t.kind === 'repair' && t.toDept === 'FM' && t.fromDept === 'FM' && t.category === '수도/배관' && t.roomId === A && !!row(await view(page), `${no(A)} 물·배관`), t ? `${t.title} · ${t.category} · ${t.roomId} · ${await toastT(page)}` : '업무 없음');
    const dupNo = info.both[0];
    await page.evaluate(() => { window.__fsClear = true; }); await page.locator('.fsrow', { hasText: '로비 문 삐걱' }).locator('.fsk').click(); await page.waitForTimeout(200);
    await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
    pre = await page.evaluate(() => ({ no: document.getElementById('fsNo').value, b: [...document.querySelectorAll('#dlg [data-fsb]')].filter(x => x.getAttribute('aria-pressed') === 'true').length }));
    await page.locator('#fsNo').fill(dupNo); await page.locator('[data-fssend="elec"]').click(); await page.waitForTimeout(600);
    let n1 = (await col(page, 'tasks')).filter(x => x.title === `${dupNo} 전기·조명`).length, to1 = await needT(page);
    rec('두 동에 다 있는 호수는 동을 고르기 전에는 저장 안 됨(ERR-070)', pre.no === '' && pre.b === 0 && n1 === 0 && /동을 골라 주세요/.test(to1), `미리 채움="${pre.no}" · 업무 ${n1} · ${to1}`);
    await page.locator('#dlg [data-fsb="annex"]').click(); await page.locator('[data-fssend="elec"]').click(); await page.waitForTimeout(800);
    t = await task(page, `${dupNo} 전기·조명`);
    rec('동을 고르면 그 동 객실로 저장', !!t && t.roomId === 'annex-' + dupNo && t.building === 'annex', t ? t.roomId : '업무 없음');
    await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
    await page.locator('#fsNo').fill('99999'); await page.locator('[data-fssend="elec"]').click(); await page.waitForTimeout(500);
    rec('없는 호수는 저장 안 됨', /없는 호수입니다/.test(await needT(page)) && !(await task(page, '99999 전기·조명')), await needT(page));
    await page.locator('#fsNo').fill(''); await page.locator('[data-fssend="tv"]').click(); await page.waitForTimeout(500);
    { const nd = await page.evaluate(() => ({ t: (document.getElementById('fsNeed') || {}).textContent || '', f: document.activeElement && document.activeElement.id, open: document.getElementById('dlg').open })); const n0 = (await col(page, 'tasks')).filter(x => /TV/.test(x.title) && !x.roomId).length;
      rec('호수 없이 종류 단추 → 창 안에 "호수를 먼저 적어 주세요" · 호수 칸으로 이동 · 저장 안 됨(#466, 알림 줄이 창 뒤에 가려 반응 없음으로 보이던 것)', nd.open && /호수를 먼저 적어 주세요/.test(nd.t) && nd.f === 'fsNo' && n0 === 0, JSON.stringify(nd) + ' 업무 ' + n0); }
    await page.locator('#fsNo').fill(no(U)); await page.locator('#dlg [data-fsb="annex"]').click(); await page.locator('#fsMemo').fill('검은 우산'); await page.locator('[data-fssend="lost"]').click(); await page.waitForTimeout(800);
    const lost = (await col(page, 'lostFound')).find(x => x.roomId === U);
    rec('분실물 발견 → 분실물 기록(객실 · 발견자 자동, 메모 = 물건)', !!lost && lost.item === '검은 우산' && /최시설/.test(JSON.stringify(lost)), lost ? `${lost.item} · ${lost.place}` : '기록 없음');

    // ----- 도움 -----
    await page.locator('[data-fsopen="help"]').click(); await page.waitForTimeout(400);
    sh = await sheet(page);
    await page.locator('#fsNo').fill(''); await page.locator('[data-fssend="help"]').click(); await page.waitForTimeout(800);
    t = await task(page, '도움 필요');
    rec('도움 2번 → 시설 부서 업무(호수 없이도), 부서장 화면에 확인 필요로', /도움 필요/.test(sh) && /부품·자재 부족/.test(sh) && !!t && t.toDept === 'FM' && t.fromDept === 'FM' && t.priority === '주의' && !(t.ack && t.ack.FM), t ? `${t.toDept} · ${t.priority} · ack=${JSON.stringify(t.ack)}` : '업무 없음');

    // ----- 360px · 영문 -----
    await page.setViewportSize({ width: 360, height: 740 }); await paint(page);
    v = await view(page);
    rec('360px: 넘침 0 · 단추 44px 이상', v.ov <= 0 && v.rows.every(r => r.bh.every(h => h >= 44)), `넘침 ${v.ov} · 단추 최소 ${Math.min(...v.rows.flatMap(r => r.bh))}px`);
    await page.locator('[data-fslang]').click(); await page.waitForTimeout(800);
    let left = await hangulLeft(page, '#fsView');
    rec('영문: 목록에 한글이 남지 않음(사람이 쓴 글 · 이름 제외)', left === '', left || '없음');
    v = await view(page);
    rec('영문 360px: 넘침 0', v.ov <= 0, `넘침 ${v.ov}`);
    const anyIng = await page.locator('[data-fmopen="done"]').count();
    if (anyIng) { await page.locator('[data-fmopen="done"]').first().click(); await page.waitForTimeout(500); left = await hangulLeft(page, '#dlgBody'); rec('영문: 완료 보고 창에 한글이 남지 않음', left === '', left || '없음'); await page.evaluate(() => document.getElementById('dlg').close()); }
    await page.locator('[data-fmopen="hold"]').first().click(); await page.waitForTimeout(500);
    left = await hangulLeft(page, '#dlgBody'); rec('영문: 보류 창에 한글이 남지 않음', left === '', left || '없음'); await page.evaluate(() => document.getElementById('dlg').close());
    await page.locator('[data-fsopen="help"]').click(); await page.waitForTimeout(500);
    left = await hangulLeft(page, '#dlgBody'); rec('영문: 도움 창에 한글이 남지 않음', left === '', left || '없음'); await page.evaluate(() => document.getElementById('dlg').close());
    await page.locator('[data-fslang]').click(); await page.waitForTimeout(1500);
    await ctx.close();
  }
  { // ================= 직급별 화면 · 동 범위 =================
    const { ctx, page } = await open(b, { role: 'fm', time: D + 'T10:00:00+09:00' });
    await login(page, { uid: 'u-l', name: '한책임', title: '시설 책임', lead: true }); await noDlg(page);
    let v = await view(page);
    rec('시설 책임 매니저: 전체 화면 그대로', !v.fs && !v.has && v.menu, `fsimple=${v.fs}`);
    const lk = await page.evaluate(() => ({ lock: !!document.querySelector('.bwork:not(.away)'), dutyB: [...document.querySelectorAll('[data-duty="start"]')].map(x => x.dataset.dutyb || '') }));
    rec('시설 전체 화면도 근무 동에 묶이지 않음(동 고정 표시 없음 · 근무 시작에 동 없음)', !lk.lock && lk.dutyB.every(x => x === ''), JSON.stringify(lk));
    await login(page, { uid: 'u-h', name: '강팀장', title: '시설 팀장', role: 'dept_admin', head: true, admin: true }); await noDlg(page);
    v = await view(page);
    rec('시설 부서장: 전체 화면 그대로', !v.fs && v.menu, `fsimple=${v.fs}`);
    await ctx.close();
    const h = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' });
    await login(h.page, { uid: 'u-k', name: '윤책임', title: '키핑 책임', dept: 'HK', allowed: ['HK'], lead: true }); await noDlg(h.page);
    const hb = await h.page.evaluate(() => [...document.querySelectorAll('[data-duty="start"]')].map(x => x.dataset.dutyb || ''));
    rec('키핑은 그대로: 근무 시작 때 동을 고름', hb.length >= 2 && hb.every(x => x), JSON.stringify(hb));
    await h.ctx.close();
    const f = await open(b, { role: 'fm', time: D + 'T10:00:00+09:00' });
    v = await view(f.page);
    rec('시험판 시설(깃발 없음): 지금 화면 그대로', !v.fs && v.menu, `fsimple=${v.fs}`);
    await f.page.evaluate(() => { localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); }); await paint(f.page);
    v = await view(f.page);
    rec('시험판 깃발 fieldSimpleTest=1 + 시설: 단순 화면', v.fs && v.has && !v.menu, `fsimple=${v.fs}`);
    await f.page.evaluate(() => { localStorage.setItem('opsFrameUi:staffTestLead', '1'); }); await paint(f.page);
    v = await view(f.page);
    rec('staffTestLead=1이 있으면 깃발이 있어도 전체 화면', !v.fs && v.menu, `fsimple=${v.fs}`);
    await f.ctx.close();
  }
  await b.close();
  const fail = R.filter(x => !x).length;
  console.log(`\n현장 단순 화면(시설): ${R.length - fail}/${R.length} 통과`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
