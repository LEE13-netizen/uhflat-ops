// 2026-12-02 전수 검사(보고서는 공개 저장소 밖에 보관) 2번 묶음 회귀 시험
// ERR-005 저장이 늦을 때 두 번 누름 · ERR-007 되돌리기(바꾼 칸만·충돌이면 안 함) · ERR-008 암호 창 Esc · ERR-010 비번 변경 업무 자동 복구
// 기존 X3(두 번 누름)은 저장이 바로 끝나는 로컬 저장소라 경쟁이 안 생겼다 → 여기서는 저장마다 0.4초를 늦춘다
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const col = (page, c) => page.evaluate(c => JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}'), c);
const slow = (page, ms) => page.evaluate(ms => { const be = OPS.Store.backend; ['add', 'set', 'update', 'merge', 'mergeIf', 'addOnce'].forEach(k => { const f = be[k]; if (!f) return; be[k] = async function (...a) { await new Promise(r => setTimeout(r, ms)); return f.apply(this, a); }; }); }, ms);
const toast = page => page.evaluate(() => { const t = document.getElementById('opsToast'), a = document.getElementById('alert'); return ((t ? t.textContent : '') + ' | ' + (a ? a.textContent : '')).replace(/\s+/g, ' '); });
const D = '2026-12-02';
(async () => {
  const b = await chromium.launch();
  { // ERR-005: 업무 보내기 — 두 번 누름(더블클릭)·Enter 뒤 클릭
    const { ctx, page, log } = await open(b, { role: 'fo', time: D + 'T14:00:00+09:00' });
    await go(page, 'work'); await slow(page, 400);
    await page.fill('#fRoom', '209'); await page.fill('#fTitle', '느린 저장 두 번 누름');
    await page.locator('#newForm .btn.main', { hasText: '보내기' }).first().dblclick(); await page.waitForTimeout(1500);
    const n1 = Object.values(await col(page, 'tasks')).filter(x => x.title === '느린 저장 두 번 누름').length;
    // 2026-12-21 결정 424 C7: 같은 방 · 같은 종류 열린 업무가 있으면 경고 창이 뜬다(전에는 브라우저 확인 창 — 시험이 저절로 "예") → 두 번 누름 시험은 다른 방으로
    await page.fill('#fRoom', '211'); await page.fill('#fTitle', '느린 저장 엔터 뒤 클릭');
    await page.press('#fTitle', 'Enter'); await page.locator('#newForm .btn.main', { hasText: '보내기' }).first().click({ force: true }).catch(() => {}); await page.waitForTimeout(1500);
    const n2 = Object.values(await col(page, 'tasks')).filter(x => x.title === '느린 저장 엔터 뒤 클릭').length;
    rec('ERR-005 업무 보내기 두 번 누름(저장 0.4초)', n1 === 1 && n2 === 1, `더블클릭 ${n1}건 · Enter+클릭 ${n2}건`);
    // 저장이 끝나면 다시 보낼 수 있어야 한다(버튼이 잠긴 채 남지 않음)
    await page.fill('#fRoom', '214'); await page.fill('#fTitle', '이어서 한 번 더');
    await page.locator('#newForm .btn.main', { hasText: '보내기' }).first().click(); await page.waitForTimeout(1200);
    const n3 = Object.values(await col(page, 'tasks')).filter(x => x.title === '이어서 한 번 더').length;
    rec('ERR-005 저장 끝난 뒤 다음 업무 보내기 가능', n3 === 1, `${n3}건`);
    rec('ERR-005 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ERR-005: 인수 확인·근무 시작 — 두 번 누름
    const { ctx, page } = await open(b, { role: 'fo', time: D + 'T14:00:00+09:00' });
    // 2026-12-31(621): 넘어온 것이 없어 이 확인이 한 번도 돌지 않고 있었다 → 앞 근무가 남긴 인수인계를 넣고, 단추가 없으면 실패
    await page.evaluate(() => OPS.Store.add('handovers', { dept: 'FO', date: '2026-12-02', at: Date.now() - 7 * 3600e3, shiftStart: Date.now() - 16 * 3600e3, by: '앞근무', uid: '', role: 'FO', memo: '두 번 누름 시험', why: '', leftTotal: 0, left: [], other: [], rule: 3, propertyId: OPS.CTX.propertyId })); await page.waitForTimeout(500);
    await go(page, 'work'); await slow(page, 400);
    const h0 = Object.keys(await col(page, 'handoffs')).length;
    const hb = page.locator('[data-handoff]').filter({ visible: true }).first();
    if (await hb.count()) {
      await hb.dblclick(); await page.waitForTimeout(1500);
      const h1 = Object.keys(await col(page, 'handoffs')).length;
      rec('ERR-005 인수 확인 두 번 누름', h1 - h0 === 1, `인수 확인 기록 ${h1 - h0}건`);
    } else rec('ERR-005 인수 확인 두 번 누름', false, '인수 확인 단추가 없음');
    await ctx.close();
  }
  { // ERR-008: 암호 걸린 예약표 — 암호 창을 Esc로 닫으면 "읽는 중"에서 멈추지 않고 끝난다(관리자 월 매출)
    const { ctx, page, log } = await open(b, { role: 'mg', time: D + 'T14:00:00+09:00' });
    await go(page, 'naudit'); await page.waitForTimeout(300);
    await page.evaluate(() => { window.XLSX = window.XLSX || { utils: {}, read() { throw new Error('시험: 읽지 않음'); } }; window.forge = window.forge || {}; OPS.isEncryptedOfficeFile = () => true; });
    const inp = page.locator('#slFile');
    if (await inp.count()) {
      await inp.setInputFiles({ name: '암호예약표.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('ENCRYPTED-TEST') });
      await page.waitForTimeout(500);
      const asked = await page.evaluate(() => !!document.getElementById('pwIn') && document.getElementById('dlg').open);
      await page.keyboard.press('Escape'); await page.waitForTimeout(800);
      const s = await page.evaluate(() => ({ busy: /읽는 중/.test(document.body.innerText), up: !!document.querySelector('#slFile:not([disabled])') }));
      rec('ERR-008 암호 창 Esc → 올리기 끝남(다시 올릴 수 있음)', asked && !s.busy && s.up, `암호 창 ${asked} · 읽는 중 남음 ${s.busy} · 다시 올리기 ${s.up}`);
    } else rec('ERR-008 월 매출 올리기 칸', false, '#slFile 없음');
    rec('ERR-008 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ERR-007: 되돌리기 — 그 동작이 바꾼 칸만 되돌리고, 그사이 다른 기기가 바꾼 다른 칸은 남긴다 / 같은 칸을 바꿨으면 되돌리지 않는다
    const { ctx, page, log } = await open(b, { role: 'mg', time: D + 'T10:00:00+09:00' });
    await go(page, 'svc'); await page.waitForTimeout(400);
    // 퇴실 전(퇴실 완료 버튼이 있는) 객실 중 [⋯]가 있는 것 — 청소 단계 메뉴는 그 안(2026-12-29 대표 지시 603)
    const ids = await page.evaluate(() => { const m = new Set([...document.querySelectorAll('#view [data-svc="edit"]')].map(e => e.dataset.id)); return [...new Set([...document.querySelectorAll('[data-svc="co"]')].map(e => e.dataset.id))].filter(id => m.has(id)); });
    const pickPre = async () => { for (const id of ids) { const d = (await col(page, 'roomSvc'))[D + '__' + id]; if (!d || !d.co) return id; } return null; };
    const stage = async id => {
      const m = page.locator(`[data-stagemenu="${id}"]`).first();
      if (!(await m.count())) { await page.locator(`#view [data-svc="edit"][data-id="${id}"]`).first().click(); await page.waitForTimeout(250); }
      if (!(await m.count())) return false;
      await m.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);   // 메뉴는 화면이 밀리면 닫힌다 → 먼저 보이게 한 뒤 누른다
      await m.click(); await page.waitForTimeout(250);
      const it = page.locator('.cmenu [data-cm="hkco"]'); if (!(await it.count())) return false;
      await it.click(); await page.waitForTimeout(500); return true;
    };
    // (1) 다른 칸(VIP)은 남기고 퇴실 확인만 되돌린다
    const id1 = await pickPre();
    if (id1 && await stage(id1)) {
      await page.evaluate(([k]) => OPS.Store.merge('roomSvc', k, { vip: { at: Date.now(), by: '다른 기기', note: '시험' }, log: [{ at: Date.now(), by: '다른 기기', act: 'VIP 지정' }] }), [D + '__' + id1]);
      await page.waitForTimeout(200); await page.click('#undoBtn'); await page.waitForTimeout(600);
      const d = (await col(page, 'roomSvc'))[D + '__' + id1] || {};
      rec('ERR-007 되돌리기: 퇴실 확인만 취소 · 다른 기기 VIP 남음', !d.co && !!d.vip && d.vip.by === '다른 기기' && /되돌리기/.test((d.log || [])[0] && d.log[0].act), `퇴실 ${!!d.co} · VIP ${d.vip ? d.vip.by : '없음'} · 첫 이력 "${(d.log || [])[0] ? d.log[0].act : ''}"`);
    } else rec('ERR-007 되돌리기 준비(청소 단계 메뉴 → 퇴실 확인)', false, '퇴실 전 객실 또는 메뉴 없음');
    // (2) 같은 칸(퇴실)을 다른 기기가 바꿨으면 되돌리지 않고 알린다
    const id2 = await pickPre();
    if (id2 && await stage(id2)) {
      await page.evaluate(([k]) => OPS.Store.merge('roomSvc', k, { co: { at: Date.now() + 1, by: '프론트 다른 기기', role: 'FO' }, log: [{ at: Date.now(), by: '프론트 다른 기기', act: '퇴실 완료' }] }), [D + '__' + id2]);
      await page.waitForTimeout(200); await page.click('#undoBtn'); await page.waitForTimeout(600);
      const d = (await col(page, 'roomSvc'))[D + '__' + id2] || {}, t = await toast(page);
      rec('ERR-007 되돌리기: 그사이 같은 칸이 바뀌면 되돌리지 않음 + 안내', !!d.co && d.co.by === '프론트 다른 기기' && /다른 사람이 먼저/.test(t), `퇴실 ${d.co ? d.co.by : '없음'} · 안내 "${t.slice(0, 70)}"`);
    } else rec('ERR-007 되돌리기 충돌 준비', false, '퇴실 전 객실 또는 메뉴 없음');
    rec('ERR-007 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ERR-010: 비번 제공 객실 퇴실 완료 때 업무 만들기가 실패해도 퇴실 완료는 저장됐다고 알리고, 1분 뒤 업무를 다시 만든다
    const { ctx, page, log } = await open(b, { role: 'fo', time: D + 'T10:00:00+09:00' });
    await go(page, 'svc'); await page.waitForTimeout(400);
    const id = await page.evaluate(() => { const e = [...document.querySelectorAll('[data-svc="co"]')].find(x => x.offsetParent); return e ? e.dataset.id : null; });
    if (id) {
      const k = D + '__' + id;
      await page.evaluate(([k, id]) => OPS.Store.merge('roomSvc', k, { date: '2026-12-02', roomId: id, pwGiven: true }), [k, id]); await page.waitForTimeout(300);
      await page.evaluate(() => { window.__ct = OPS.Core.createTask; OPS.Core.createTask = async () => { throw new Error('시험: 연결 끊김'); }; });
      await page.locator(`[data-svc="co"][data-id="${id}"]`).first().click(); await page.waitForTimeout(600);
      const t = await toast(page), d1 = (await col(page, 'roomSvc'))[k] || {};
      rec('ERR-010 업무 만들기 실패: 퇴실 완료는 저장 · "저장됐습니다" 안내', !!d1.co && !d1.pwTask && /퇴실 완료는 저장됐습니다/.test(t) && !/저장 실패: 퇴실/.test(t), `퇴실 ${!!d1.co} · 업무 연결 ${!!d1.pwTask} · 안내 "${t.slice(0, 80)}"`);
      await page.evaluate(() => { OPS.Core.createTask = window.__ct; });
      await page.clock.runFor(125000); await page.waitForTimeout(800);
      const d2 = (await col(page, 'roomSvc'))[k] || {}, tasks = await col(page, 'tasks'), pw = Object.keys(tasks).filter(x => x === 'pw__' + k);
      rec('ERR-010 1분 뒤 비번 변경 업무 자동으로 다시 만듦(한 건)', pw.length === 1 && d2.pwTask === 'pw__' + k && tasks['pw__' + k].kind === 'pwchange', `업무 ${pw.length}건 · 연결 ${d2.pwTask || '없음'}`);
      await page.clock.runFor(65000); await page.waitForTimeout(500);
      const again = Object.keys(await col(page, 'tasks')).filter(x => x.startsWith('pw__')).length;
      rec('ERR-010 이미 연결되면 더 만들지 않음', again === 1, `비번 변경 업무 ${again}건`);
    } else rec('ERR-010 퇴실 완료 버튼', false, '보이는 퇴실 완료 버튼 없음');
    rec('ERR-010 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
