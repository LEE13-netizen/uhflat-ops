// 상황판 2단계: 부서 첫 화면 맨 위 "호텔 흐름 한 줄"(상황판과 같은 숫자) + "지금 우리 부서 다음 할 일"(기존 버튼 그대로)
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const T = '2026-12-02';
const A = r => ({ name: 'qa', uid: '', role: r });
const outIds = page => page.evaluate(T => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T]; return Object.entries(d.rooms).filter(([i, s]) => s.stay === '퇴실·입실').map(([i]) => i).filter(i => i.startsWith('main-')); }, T);   // 2026-12-03 부서 화면은 한 동만 — 처음은 본관
const cur = (page, id) => page.evaluate(([T, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id]) || null, [T, id]);
const nx = page => page.evaluate(() => { const c = document.querySelector('.nextc'); return c ? { no: (c.querySelector('.nx-no') || {}).textContent || '', t: c.querySelector('.nx-t p').textContent, btn: (c.querySelector('.nx-a .btn.main') || {}).textContent || '', idle: c.classList.contains('idle') } : null; });
(async () => {
  const b = await chromium.launch();
  { // 키핑: 퇴실 완료가 오면 다음 할 일 = 그 방 "청소 시작", 누르면 "청소 끝"으로 넘어감
    const { ctx, page, log } = await open(b, { role: 'hk', time: '2026-12-02T10:00:00+09:00' });
    const strip0 = await page.locator('.hstrip').count(), idle = await nx(page);
    const ids = await outIds(page);
    await page.evaluate(async ([T, id]) => { await OPS.Svc.checkout(T, id, null, { name: 'qa', uid: '', role: 'FO' }, { no: id.split('-')[1], b: id.split('-')[0] }); }, [T, ids[0]]);
    await page.waitForTimeout(500);
    const n1 = await nx(page);
    await page.locator('.nextc .nx-a .btn.main').click(); await page.waitForTimeout(600);
    const n2 = await nx(page), s = await cur(page, ids[0]);
    rec('키핑 다음 할 일: 퇴실 완료 → 청소 시작 → 청소 끝', strip0 === 1 && idle && idle.idle && /청소 시작/.test(n1.btn) && !!(s && s.start) && /청소 끝/.test(n2.btn) && n1.no === n2.no, `처음 "${idle && idle.t}" → ${n1.no} ${n1.btn} → ${n2.btn} · 저장 start ${!!(s && s.start)}`);
    // 호텔 한 줄 숫자 = 상황판 숫자
    const sTxt = await page.locator('.hs-t').textContent();
    await page.evaluate(() => document.querySelector('.hs-go').click()); await page.waitForTimeout(500);
    // 2026-12-03 부서 화면은 한 동만(예: "본관 지금"), 운영 요약은 처음에 두 동 전체 → 같은 동을 골라 비교
    const bn = (sTxt.match(/(\S+) 지금/) || [])[1];   // 2026-12-07 키핑 띠는 "오늘 키핑이 볼 것 · 본관 지금 …"
    const allOnCtl = await page.locator('[data-ctlrb="all"][aria-pressed="true"]').count();
    if (bn && bn !== '호텔') { await page.locator('[data-ctlrb]', { hasText: bn }).first().click(); await page.waitForTimeout(400); }
    const cTxt = await page.locator('.ctl-main').textContent();
    const pick = x => (x.match(/퇴실 (\d+)실 중 (\d+)실/) || []).slice(1).join('/');
    rec('호텔 한 줄 숫자 = 운영 상황판 숫자(같은 동) · 운영 요약은 처음에 두 동 전체', pick(sTxt) && pick(sTxt) === pick(cTxt) && allOnCtl === 1, `${bn} · 운영 요약 처음 전체 ${allOnCtl} · 한 줄 ${pick(sTxt)} · 상황판 ${pick(cTxt)}`);
    rec('오류 없음(키핑)', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ') || '없음');
    await ctx.close();
  }
  { // 프론트: 키핑 "손님 아직 있음" → 다음 할 일 = 그 방 답하기, 입실 가능 → 확인
    const { ctx, page } = await open(b, { role: 'fo', time: '2026-12-02T10:30:00+09:00' });
    const ids = await outIds(page);
    await page.evaluate(async ([T, id]) => { await OPS.Svc.stillIn(T, id, null, { name: 'qa', uid: '', role: 'HK' }); }, [T, ids[1]]);
    await page.waitForTimeout(500);
    const n1 = await nx(page);
    await page.evaluate(async ([T, id]) => { const c = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc'))[T + '__' + id]; await OPS.Svc.checkout(T, id, c, { name: 'qa', uid: '', role: 'FO' }, { no: id.split('-')[1], b: id.split('-')[0] }); }, [T, ids[1]]);
    await page.evaluate(async ([T, id]) => { const g = () => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc'))[T + '__' + id]; await OPS.Svc.start(T, id, g(), { name: 'qa', uid: '', role: 'HK' }); await OPS.Svc.cleaned(T, id, g(), { name: 'qa', uid: '', role: 'HK' }); await OPS.Svc.done(T, id, g(), { name: 'qa', uid: '', role: 'HK' }, 0, 0); }, [T, ids[1]]);
    await page.waitForTimeout(500);
    const n2 = await nx(page);
    await page.locator('.nextc .nx-a .btn.main').click(); await page.waitForTimeout(500);
    const s = await cur(page, ids[1]);
    rec('프론트 다음 할 일: 손님 아직 있음 → 입실 가능 확인', /손님 아직 있음/.test(n1.t) && /입실 가능 확인/.test(n2.btn) && !!(s && s.foAck), `${n1.no} "${n1.t}" → ${n2.no} ${n2.btn} · 확인 저장 ${!!(s && s.foAck)}`);
    await ctx.close();
  }
  { // 시설: 오늘 입실 객실 하자를 다른 긴급 업무보다 먼저
    const { ctx, page } = await open(b, { role: 'fm', time: '2026-12-02T10:00:00+09:00' });
    const inRoom = await page.evaluate(T => { const d = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays'))[T]; return Object.entries(d.rooms).find(([i, s]) => s.stay === '입실' && i.startsWith('main-'))[0]; }, T);
    await page.evaluate(async id => {
      window.__guardRole = 'FO'; try { await OPS.Core.createTask({ kind: 'repair', title: '복도 조명(긴급)', room: '', toDept: 'FM', priority: '긴급' }, { name: 'qa', uid: '', role: 'FO' }); } finally { window.__guardRole = ''; }
      window.__guardRole = 'HK'; try { await OPS.Core.createTask({ kind: 'repair', title: '오늘 입실 방 수전', room: id.split('-')[1], building: id.split('-')[0], roomId: id, toDept: 'FM', priority: '일반' }, { name: 'qa', uid: '', role: 'HK' }); } finally { window.__guardRole = ''; }
    }, inRoom);
    await page.waitForTimeout(500);
    const n = await nx(page);
    rec('시설 다음 할 일: 오늘 입실 객실 하자 먼저', /오늘 입실 방 수전/.test(n.t) && /업무 열기/.test(n.btn), `${n.no} "${n.t}" (긴급 복도 조명보다 먼저)`);
    await ctx.close();
  }
  { // 관리자는 상황판이 첫 화면이라 한 줄·카드 없음 · 휴대폰 넘침 없음
    const { ctx, page } = await open(b, { role: 'mg', time: '2026-12-02T10:00:00+09:00' });
    const c = await page.locator('.hstrip, .nextc').count();
    await ctx.close();
    const m = await open(b, { role: 'hk', mobile: true, time: '2026-12-02T10:00:00+09:00' });
    const over = await m.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), strip = await m.page.locator('.hstrip').count();
    await m.ctx.close();
    rec('관리자 화면엔 없음 · 휴대폰 넘침 없음', c === 0 && !over && strip === 1, `관리자 ${c} · 휴대폰 한 줄 ${strip} · 넘침 ${over}`);
  }
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
