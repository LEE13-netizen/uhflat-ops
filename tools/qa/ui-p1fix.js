// 2026-12-04 2단계(현장 점검 P1 · docs/현장-업무-점검-20261204.md) — 화면만 고친 오류 5건
//   ERR-027 우선 준비 시각: 같은 묶음의 레이트 칸 값이 저장되던 것 → 단추의 자기 칸 값
//   ERR-026 비번 변경 업무는 시설 하자가 아님: "수리 중" 표시 · 인스펙 완료 때 사유 창 없음 (진짜 시설 업무는 그대로)
//   ERR-067 재실 청소 완료 때 "입실 가능 · 프론트 알림" 문구가 뜨던 것 → "청소 완료" 문구 (퇴실 객실은 그대로 · 단독 PR, 자세한 시험은 ui-err067.js)
//   ERR-028 불출 · 분실물 · 업무 보내기의 동 기본값 = 근무 동(한 동만 보는 직원은 동 칸 없음) · 그 밖 = 보고 있는 동
//   ERR-044 키핑 근무 시작 창: 내 담당 방이 있는 동을 미리 골라 둠(2026-12-18 결정 283: 한 동에만 있으면 고르지 않고 그 동으로 [근무 시작] 1개)
const { open, chromium, go, setTime, openStayReq, ctRowsBy } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const DAY = '2026-12-02';
const svcDoc = (page, id) => page.evaluate(k => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[k] || null, DAY + '__' + id);
const col = (page, c) => page.evaluate(k => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:' + k) || '{}')), c);
const pickRole = async (page, name) => { const p = page.locator('#lock button:visible', { hasText: name }).first(); if (await p.count()) { await p.click(); await page.waitForTimeout(500); } };
const rowOf = (page, id) => page.locator('.srow, #ctCard tbody[data-ctroom]', { has: page.locator(`[data-id="${id}"]`) }).first();
const errs = log => log.filter(x => /^(error|pageerror)/.test(x));
(async () => {
  const b = await chromium.launch();

  // ================= A. ERR-027 · ERR-026 · ERR-067 =================
  {
    const { ctx, page, log } = await open(b, { role: 'fo', time: DAY + 'T08:30:00+09:00' });
    await go(page, 'svc'); await page.waitForTimeout(500);
    const outs = await page.evaluate(() => [...new Set([...document.querySelectorAll('.srow [data-svc="co"], #ctCard [data-svc="co"]')].map(e => e.dataset.id))].slice(0, 4));
    const [X, Y, Z] = outs;
    // --- ERR-027: 목록의 "레이트·연장·우선" 묶음(레이트 칸과 입실 칸이 같이 있음)
    await rowOf(page, X).locator('[data-svc="edit"]').click(); await page.waitForTimeout(300);
    const lt0 = await page.inputValue('#lt-' + X);
    await setTime(page, 'pt-' + X, '11:00');
    await page.locator(`.sedit [data-svc="prio"][data-id="${X}"]`).click(); await page.waitForTimeout(500);
    const d1 = await svcDoc(page, X);
    rec('ERR-027 목록: 입실 11:00 고르고 우선 준비 → 11:00 저장(레이트 칸 값 아님)', !!(d1 && d1.prio && d1.prio.time === '11:00') && lt0 !== '11:00', `저장 ${d1 && d1.prio ? d1.prio.time : '없음'} · 같은 묶음 레이트 칸 ${lt0}`);
    await rowOf(page, X).locator('[data-svc="edit"]').click(); await page.waitForTimeout(300);
    await setTime(page, 'lt-' + X, '14:00');
    await page.locator(`.sedit [data-svc="late"][data-id="${X}"]`).click(); await page.waitForTimeout(500);
    const d2 = await svcDoc(page, X);
    rec('ERR-027 레이트 지정은 자기 칸(14:00) 그대로 · 우선 준비 11:00 유지', !!(d2 && d2.late && d2.late.time === '14:00' && d2.prio && d2.prio.time === '11:00'), `레이트 ${d2 && d2.late ? d2.late.time : '없음'} · 우선 ${d2 && d2.prio ? d2.prio.time : '없음'}`);
    // 객실 창에서도(시간 칸이 하나뿐인 묶음) 그대로
    await go(page, 'board'); await page.waitForTimeout(300);
    await page.locator(`[data-room="${Z}"]`).first().click(); await page.waitForTimeout(400);
    const inp = page.locator('#dlg .lt .tpkw').last();
    if (await inp.count()) { await setTime(page, inp, '12:30'); await page.locator('#dlg [data-svc="prio"]').click(); await page.waitForTimeout(500); }
    const d3 = await svcDoc(page, Z);
    rec('ERR-027 객실 창: 입실 12:30 → 12:30 저장', !!(d3 && d3.prio && d3.prio.time === '12:30'), `저장 ${d3 && d3.prio ? d3.prio.time : '없음'}`);
    await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); });

    // --- ERR-026 준비: X = 비번 변경 업무(시설로 감), Y = 진짜 시설 업무. 둘 다 퇴실 완료
    await page.evaluate(async ([x, y]) => {
      const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))['2026-12-02'].rooms, u = { name: '박프론트', uid: '', role: 'FO' };
      const no = id => id.split('-')[1], bd = id => id.split('-')[0];
      await OPS.Core.createTask({ kind: 'pwchange', title: '비번 변경 (비밀번호 제공 객실 퇴실)', room: no(x), building: bd(x), roomId: x, toDept: 'FM', priority: '일반' }, u);
      await OPS.Core.createTask({ kind: 'repair', title: '샤워기 누수', room: no(y), building: bd(y), roomId: y, toDept: 'FM', priority: '일반' }, u);
      return !!d;
    }, [X, Y]);
    await go(page, 'svc'); await page.waitForTimeout(400);
    for (const id of [X, Y]) { await rowOf(page, id).locator('[data-svc="co"]').click(); await page.waitForTimeout(500); }
    // 재실 청소 요청 하나(ERR-067용)
    const W = ((await ctRowsBy(page, 'sNo')).find(x => !/ · /.test(x.lab)) || {}).id || '';   // 비판매(운영 제외 · 창고) 객실은 빼고   // 2026-12-09 요청 입력 전 재실 = 요약 [요청 없음] 숫자로 거른 청소표 줄
    await openStayReq(page, W);
    await setTime(page, 'rf-' + W, '10:00'); await setTime(page, 'rt-' + W, '12:00');
    await page.locator(`.sedit [data-svc="req"][data-id="${W}"]`).click(); await page.waitForTimeout(500);
    const foErr = errs(log);
    await page.close();

    // --- 키핑
    const hk = await open(b, { role: 'hk', time: DAY + 'T10:00:00+09:00', keep: ctx });
    const p = hk.page; await go(p, 'svc'); await p.waitForTimeout(600);
    const chips = id => rowOf(p, id).evaluate(r => [...r.querySelectorAll('.chip')].map(c => c.textContent.trim()).join(','));
    const cx = await chips(X), cy = await chips(Y);
    rec('ERR-026 키핑 줄: 비번 변경 객실에는 "수리 중" 없음 · 진짜 시설 업무 객실에는 있음', !/수리 중/.test(cx) && /수리 중/.test(cy), `비번 변경 객실 [${cx}] · 시설 업무 객실 [${cy}]`);
    // 결정 623: 시작 3분 안 [입실 가능]은 따로 묻는다(ui-dlv) — 여기서는 그 시간을 지나게
    const finish = async id => { for (const a of ['ack', 'start', 'cleaned', 'done']) { if (a === 'done') await p.clock.fastForward(4 * 60e3); const bt = rowOf(p, id).locator(`[data-svc="${a}"]`); if (await bt.count()) { await bt.first().click(); await p.waitForTimeout(600); } } };
    hk.log.length = 0;
    await finish(X);
    const dx = await svcDoc(p, X), barX = await p.locator('#undoBar').innerText().catch(() => '');
    const wOpen = () => p.evaluate(() => { const d = document.getElementById('warnDlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ') : ''; });   // 2026-12-21 결정 424 K4: 사유는 브라우저 prompt 대신 경고 창 안 사유 칸
    const askX = hk.log.filter(x => /끝나지 않은 시설 업무/.test(x)).concat((await wOpen()) ? ['warnDlg'] : []);
    rec('ERR-026 비번 변경 객실: 인스펙 완료가 사유 창 없이 저장됨', !!(dx && dx.done) && !askX.length, `입실 가능 ${!!(dx && dx.done)} · 사유 창 ${askX.length}번`);
    rec('ERR-067 퇴실 객실 인스펙 완료 문구는 그대로("입실 가능으로 … 프론트에 바로 알림")', /입실 가능으로 바꿨습니다/.test(barX) && /프론트에 바로 알림/.test(barX), `"${barX.replace(/\s+/g, ' ').trim()}"`);
    hk.log.length = 0;
    await finish(Y);
    const wY = await wOpen(), whyY = await p.locator('#warnDlg[open] #warnWhy').count();
    if (wY) { await p.locator('#warnDlg [data-warn="1"]').click(); await p.waitForTimeout(300); await p.locator('#warnDlg [data-warn="0"]').click(); await p.waitForTimeout(500); }   // 빈 사유로 [그래도 입실 가능] → 막힘 → [취소]
    const dy = await svcDoc(p, Y), askY = (/끝나지 않은 시설 업무 1건/.test(wY) && whyY ? ['warnDlg'] : []).concat(hk.log.filter(x => /^dialog.*끝나지 않은 시설 업무/.test(x)));
    rec('ERR-026 진짜 시설 업무가 있는 객실은 지금처럼 사유를 묻고, 비우면 입실 가능으로 안 바뀜', askY.length === 1 && !(dy && dy.done), `사유 창 ${askY.length}번 · 입실 가능 ${!!(dy && dy.done)}`);
    // --- ERR-067 재실
    await p.evaluate(() => { const u = document.getElementById('undoBar'); if (u) u.hidden = true; });
    const hasW = await rowOf(p, W).count();
    await finish(W);
    const dw = await svcDoc(p, W), barW = await p.locator('#undoBar').innerText().catch(() => '');
    rec('ERR-067 재실 청소 완료: "청소 완료" 문구 · "입실 가능"·"프론트 알림" 없음(자세한 시험은 ui-err067)', !!(dw && dw.done) && /청소 완료로 바꿨습니다/.test(barW) && !/입실 가능|프론트에/.test(barW), `줄 ${hasW} · 완료 ${!!(dw && dw.done)} · "${barW.replace(/\s+/g, ' ').trim()}"`);
    // 운영 요약의 "손볼 곳"(시설 하자)에도 비번 변경 객실은 없다
    const mg = await open(b, { role: 'mg', time: DAY + 'T10:05:00+09:00', keep: ctx });
    await go(mg.page, 'ctl'); await mg.page.waitForTimeout(600);
    const ctlTxt = await mg.page.evaluate(() => (document.getElementById('view').innerText || '').replace(/\s+/g, ' '));
    const noX = X.split('-')[1], noY = Y.split('-')[1];
    rec('ERR-026 운영 요약: "하자 있는 채 입실 가능"에 비번 변경 객실 없음', !new RegExp('하자[^|]{0,40}' + noX + '\\b').test(ctlTxt), `비번 변경 ${noX}호 · 시설 업무 ${noY}호`);
    rec('A 화면 오류 없음(프론트 · 키핑 · 관리)', !foErr.length && !errs(hk.log).length && !errs(mg.log).length, [...foErr, ...errs(hk.log), ...errs(mg.log)].slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }

  // ================= B. ERR-028 =================
  // 2026-12-06: 화면이 근무 동에 고정되는 직원 = 키핑 · 시설 일반 직원(동 칸 없이 근무 동). 프론트 일반 직원은 동을 바꿔 볼 수 있어 동 칸이 있고 기본값 = 보는 동
  // 2026-12-07: 프론트는 근무 동이 없다(직급과 상관없이 "전체"로 시작) → 동 칸은 처음에 비어 있고, 두 동에 다 있는 호수는 동을 골라야 저장된다. 한 동으로 좁혀 보면 그 동이 기본값
  for (const [role, staff] of [['hk', true], ['fo', true], ['fo', false]]) {
    const RU = role.toUpperCase(), lock = staff && role !== 'fo';
    const r = await open(b, { role, time: DAY + 'T09:00:00+09:00' }); const { ctx, page, log } = r;
    await page.evaluate(([s, RU]) => { localStorage.setItem('opsFrameUi:dutyAskTest', '1'); localStorage.setItem('opsFrameUi:dutyMe:' + RU, RU === 'HK' ? '김민지' : '박프론트'); if (RU === 'HK') localStorage.setItem('opsFrameUi:hkMe', '김민지'); if (s) localStorage.setItem('opsFrameUi:staffTest', '1'); }, [staff, RU]);
    await ctx.addInitScript(RU => { if (!sessionStorage.getItem('qaAskReset')) { sessionStorage.setItem('qaAskReset', '1'); localStorage.removeItem('opsFrameUi:dutyAsk:' + RU); } }, RU);
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, role === 'hk' ? '키핑' : '프론트'); await page.waitForTimeout(600);
    // 두 동에 다 있는 호수
    const no = await page.evaluate(() => { const ids = Object.keys(JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))['2026-12-02'].rooms); const a = ids.find(i => i.startsWith('annex-') && ids.includes('main-' + i.split('-')[1])); return a.split('-')[1]; });
    await page.locator(role === 'hk' ? '#dlg [data-dutyb="annex"]' : '#dlg [data-duty="start"]').click(); await page.waitForTimeout(700);
    await go(page, 'work'); await page.waitForTimeout(500);
    const f1 = await page.evaluate(() => { const e = document.getElementById('fBld'); return e ? { tag: e.tagName, type: e.type, v: e.value, fix: (document.querySelector('#newForm .bfix') || {}).textContent || '' } : null; });
    if (lock) {
      rec('ERR-028 한 동만 보는 직원(키핑 · 신관 근무): 업무 보내기에 동 칸 없음 · 신관으로 고정 · "신관" 표시', !!f1 && f1.type === 'hidden' && f1.v === 'annex' && f1.fix === '신관', JSON.stringify(f1));
      await page.fill('#fRoom', no); await page.fill('#fTitle', '에어컨 소음'); await page.locator('#newForm button[type=submit]').click(); await page.waitForTimeout(700);
      const t = (await col(page, 'tasks')).find(x => x.title === '에어컨 소음');
      const after = await page.evaluate(() => (document.getElementById('fBld') || {}).value);
      rec('ERR-028 두 동에 다 있는 호수로 업무 보내기 → 신관 객실로 저장 · 보낸 뒤에도 신관 유지', !!t && t.roomId === 'annex-' + no && after === 'annex', `저장 ${t ? t.roomId : '없음'} · 보낸 뒤 동 ${after}`);
      await go(page, 'rooms'); await page.click('#view [data-ak="lost"]'); await page.waitForTimeout(500);   // 2026-12-17 분실물은 보관함 「분실물」
      const l1 = await page.evaluate(() => { const e = document.getElementById('lqB'); return e ? { type: e.type, v: e.value } : null; });
      await page.fill('#lqNo', no); await page.fill('#lItem', '검정 충전기'); await page.locator('#lForm button[type=submit]').click(); await page.waitForTimeout(700);
      const lf = (await col(page, 'lostFound')).find(x => x.item === '검정 충전기');
      rec('ERR-028 분실물(키핑): 동 칸 없음 · 신관 고정 → 신관 객실로 저장', !!l1 && l1.type === 'hidden' && l1.v === 'annex' && !!lf && lf.roomId === 'annex-' + no, `${JSON.stringify(l1)} · 저장 ${lf ? lf.roomId : '없음'}`);
    } else {
      // 프론트(일반 직원 · 부서장급 모두, 2026-12-07~): 근무 동이 없어 "전체"로 시작 → 동 칸이 있고 처음엔 비어 있다
      const who = staff ? '프론트 일반 직원' : '프론트 부서장급';
      rec(`ERR-028 ${who}(전체 보기): 업무 보내기에 동 칸이 있고 처음엔 비어 있음(근무 동 없음)`, !!f1 && f1.tag === 'SELECT' && f1.v === '', JSON.stringify(f1));
      await page.fill('#fRoom', no); await page.fill('#fTitle', '에어컨 소음'); await page.locator('#newForm button[type=submit]').click(); await page.waitForTimeout(700);
      const t0 = (await col(page, 'tasks')).filter(x => x.title === '에어컨 소음').length;
      await page.selectOption('#fBld', 'annex'); await page.locator('#newForm button[type=submit]').click(); await page.waitForTimeout(700);
      const t = (await col(page, 'tasks')).find(x => x.title === '에어컨 소음');
      rec(`ERR-028 ${who}: 두 동에 다 있는 호수는 동을 고르지 않으면 저장되지 않음 → 신관을 고르면 신관 객실로 저장`, t0 === 0 && !!t && t.roomId === 'annex-' + no, `동 없이 ${t0}건 · 고른 뒤 ${t ? t.roomId : '없음'}`);
      await page.locator('[data-send="deliv"]').click(); await page.waitForTimeout(400);
      const q0 = await page.evaluate(() => { const e = document.getElementById('dqB'); return e ? e.tagName + ':' + e.value : ''; });
      await page.evaluate(() => document.querySelectorAll('details.hubmore').forEach(d => { d.open = true; }));   // 2026-12-17 흐름 명확화 9: 처리 대기 동 칩은 [더 거르기] 안
      await page.locator('[data-rb="annex"],[data-svcb="annex"],[data-pb="annex"]').filter({ visible: true }).first().click(); await page.waitForTimeout(500);
      const q1 = await page.evaluate(() => { const e = document.getElementById('dqB'); return e ? e.tagName + ':' + e.value : ''; });
      await page.locator('[data-rb="main"],[data-svcb="main"],[data-pb="main"]').filter({ visible: true }).first().click(); await page.waitForTimeout(500);
      const q2 = await page.evaluate(() => ({ v: (document.getElementById('dqB') || {}).value || '', note: (document.querySelector('.bwork') || {}).textContent || '' }));
      rec(`ERR-028 ${who} 불출 동 칸: 전체 = 빈칸 → 신관으로 좁히면 신관 → 본관으로 바꾸면 본관(보는 동을 따라감) · "보는 중" 알림 없음`, q0 === 'SELECT:' && q1 === 'SELECT:annex' && q2.v === 'main' && !q2.note, `${q0} → ${q1} → ${q2.v} · 알림 "${q2.note}"`);
      await page.selectOption('#dqB', 'annex'); await page.fill('#dqNo', no);
      await page.evaluate(() => window.dispatchEvent(new Event('ops-pending')));   // 다른 이유로 다시 그려져도
      await page.waitForTimeout(400);
      const q3 = await page.evaluate(() => { const e = document.getElementById('dqB'); return e.value + ':' + document.getElementById('dqNo').value; });
      rec(`ERR-028 ${who}: 직접 고른 동과 적던 호수는 화면이 다시 그려져도 유지`, q3 === 'annex:' + no, q3);
      await page.fill('#di-big', '2').catch(async () => { const i = page.locator('#dForm .qgrid input').first(); await i.fill('2'); });
      await page.locator('#dForm button[type=submit]').click(); await page.waitForTimeout(700);
      const dv = (await col(page, 'deliveries')).find(x => String(x.no) === no);
      rec(`ERR-028 ${who} 불출: 고른 동(신관) 객실로 저장`, !!dv && dv.roomId === 'annex-' + no, `저장 ${dv ? dv.roomId : '없음'}`);
    }
    rec(`B 화면 오류 없음(${lock ? '한 동만 보는 직원(키핑)' : staff ? '프론트 일반 직원' : '프론트 부서장급'})`, !errs(log).length, errs(log).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }

  // ================= C. ERR-044 =================
  {
    const r = await open(b, { role: 'hk', time: DAY + 'T09:00:00+09:00' }); const { ctx, page, log } = r;
    // 청소표 담당: 김민지 = 신관 객실 3실(본관 0실)
    await page.evaluate(() => {
      const all = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays')), d = all['2026-12-02'], ids = Object.keys(d.rooms).filter(i => i.startsWith('annex-')).slice(0, 3);
      d.assign = Object.assign({}, d.assign || {}); ids.forEach(i => { d.assign[i] = '김민지'; });
      localStorage.setItem('opsFrame:v1:roomDays', JSON.stringify(all));
      localStorage.setItem('opsFrameUi:dutyAskTest', '1'); localStorage.setItem('opsFrameUi:dutyMe:HK', '김민지'); localStorage.setItem('opsFrameUi:hkMe', '김민지'); localStorage.setItem('opsFrameUi:staffTest', '1');
    });
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('qaAskReset')) { sessionStorage.setItem('qaAskReset', '1'); localStorage.removeItem('opsFrameUi:dutyAsk:HK'); } });
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, '키핑'); await page.waitForTimeout(700);
    const d0 = await page.evaluate(() => { const d = document.getElementById('dlg'); return d.open ? [...d.querySelectorAll('[data-dutyb]')].map(e => e.dataset.dutyb + ':' + (e.classList.contains('main') ? '진하게' : '보통') + ':' + e.textContent.replace(/\s+/g, ' ').trim()) : []; });
    // 2026-12-18 결정 283(키핑은 한 동 고정): 내 방이 한 동에만 있으면 동 단추 없이 [근무 시작] 1개 = 그 동(예전: 두 동 단추 + 내 담당 동 진하게)
    rec('ERR-044 · 283 키핑 근무 시작 창: 내 방이 신관에만 → [근무 시작] 1개(신관) · 본관 단추 없음', d0.join(',') === 'annex:진하게:근무 시작 신관', d0.join(' / ') || '창 없음');
    // 동이 정해졌으므로 "근무 동을 골라 주세요" 카드는 없고, 근무 시작 줄의 단추도 [근무 시작] 1개
    const bar = await page.evaluate(() => document.querySelectorAll('.bgate').length + ' / ' + [...document.querySelectorAll('.dutycell [data-dutyb]')].map(e => e.dataset.dutyb).join(','));
    rec('ERR-044 · 283 "근무 동을 골라 주세요" 카드 없음 · 근무 시작 줄 단추 = 신관 1개', bar === '0 / annex', bar);
    await page.locator('#dlg [data-dutyb="annex"]').click(); await page.waitForTimeout(700);
    const bw = await page.evaluate(() => [...document.querySelectorAll('.bwork')].map(e => e.textContent.trim()).join(','));
    rec('ERR-044 신관 근무 시작 → "신관 근무"', /신관 근무/.test(bw), bw);
    rec('C 화면 오류 없음', !errs(log).length, errs(log).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // 2026-12-07 프론트는 근무 동을 묻지 않는다 → "근무 시작" 단추 하나
    const r = await open(b, { role: 'fo', time: DAY + 'T09:00:00+09:00' }); const { ctx, page } = r;
    await page.evaluate(() => { localStorage.setItem('opsFrameUi:dutyAskTest', '1'); localStorage.setItem('opsFrameUi:dutyMe:FO', '박프론트'); localStorage.setItem('opsFrameUi:staffTest', '1'); });
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('qaAskReset')) { sessionStorage.setItem('qaAskReset', '1'); localStorage.removeItem('opsFrameUi:dutyAsk:FO'); } });
    await page.reload(); await page.waitForTimeout(900); await pickRole(page, '프론트'); await page.waitForTimeout(700);
    const d0 = await page.evaluate(() => { const d = document.getElementById('dlg'); return d.open ? [...d.querySelectorAll('[data-duty="start"]')].map(e => (e.dataset.dutyb || '동 없음') + ':' + (e.classList.contains('main') ? '진하게' : '보통') + ':' + e.textContent.trim()) : []; });
    rec('ERR-044 프론트는 동을 묻지 않음: 근무 시작 창에 "근무 시작" 단추 하나(진하게)', d0.join(',') === '동 없음:진하게:근무 시작', d0.join(' / ') || '창 없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
