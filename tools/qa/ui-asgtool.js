// 2026-12-06 3단계(배정 도구): 키핑 부서장이 OPS 안에서 배정한다 (docs/현장직원-단순화면-설계.md 4-1 · docs/운영투입-감사-기준.md 6장)
//   ① 미마감 줄 "배정 안 된 방 n"(퇴실 확인됐거나 할 재실인데 담당 없음) → 누르면 「오늘 배정」 화면(2026-12-07~, ui-asgboard). 이 파일은 [담당 바꾸기]로 여는 예전 배정판을 본다
//   ② 배정판: 사람 → 층(한 번에 여러 방) · 담당 없는 방 전부 · 어제와 같게 · 이미 담당이 있으면 한 번 물음
//   ③ 계정 목록에서 고른 담당은 계정 id(asg.to)를 함께 남김 → "내 방"은 이름 글자가 아니라 계정으로(이름이 비슷한 다른 사람에게 안 보임)
//   ④ 직함에 동이 있는 팀장("본관 하우스키핑 팀장")은 자기 동만 배정 · 다른 동은 보기만. 직함에 동이 없는 부서장은 두 동 모두
//   서버 규칙은 바꾸지 않았다(담당 저장을 서버에서 막는 것은 0029). 계정 표(profiles)는 시험 안에서 대역으로. 이름은 지어낸 것
const { open, go: go0, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02', Y = '2026-12-01';
const ROSTER = [['u-t1', '오본관', 'HK'], ['u-t2', '육신관', 'HK'], ['u-a', '김민', 'HK'], ['u-b', '김민지', 'HK'], ['u-c', '박하나', 'HK'], ['u-f', '이프론', 'FO']];
const login = (page, uid, name, title, head) => page.evaluate(([uid, name, title, head, ROSTER]) => {
  const roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = { kind: 'personal', uid, name, title, dept: 'HK', role: head ? 'dept_admin' : 'staff', owner: false, head: !!head, lead: false, admin: !!head, allowed: ['HK'] };
}, [uid, name, title, head, ROSTER]);
const noDlg = async page => { await page.waitForTimeout(500); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const go = async (page, tab) => { await noDlg(page); await go0(page, tab); await noDlg(page); };   // 로그인 흉내 뒤 뜨는 근무 시작 창을 닫고 간다
const svcDocs = page => page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'));
const bar = page => page.evaluate(() => { const b = document.getElementById('openBar') || document.querySelector('.openbar'); return b && !b.hidden ? b.textContent.replace(/\s+/g, ' ').trim() : ''; });
const tool = page => page.evaluate(() => { const t = document.querySelector('.asgt'); if (!t) return null;
  return { txt: t.textContent.replace(/\s+/g, ' ').trim(), people: [...t.querySelectorAll('[data-asgpick]')].map(x => x.textContent.trim()), floors: [...t.querySelectorAll('[data-asgfloor]')].map(x => ({ f: x.dataset.asgfloor, off: x.disabled, t: x.textContent.replace(/\s+/g, ' ').trim(), h: Math.round(x.getBoundingClientRect().height) })), prev: !!t.querySelector('[data-asgprev]'), prevT: (t.querySelector('[data-asgprev]') || {}).textContent || '' }; });
// 2026-12-07 키핑은 부서장(팀장)도 근무 동 하나만 본다 → 시험에서는 이 탭의 근무 동을 직접 넣는다(근무 시작 때 고른 것과 같은 칸)
const setWB = async (page, b) => { await page.evaluate(async b => { sessionStorage.setItem('ops.workB:HK', b); const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }, b); await page.waitForTimeout(500); };
const svcB = async (page, b) => { await page.evaluate(b => { const x = document.querySelector(`[data-svcb="${b}"]`); if (x && x.getAttribute('aria-pressed') !== 'true') x.click(); }, b); await page.waitForTimeout(450); };   // 키핑 화면의 동 단추는 접힌 칸 안에 있을 수 있어 직접 누른다
const flashT = page => page.evaluate(() => { const a = document.getElementById('opsToast'); return a && /\bon\b/.test(a.className) ? a.textContent.replace(/\s+/g, ' ').trim() : ''; });
(async () => {
  const b = await chromium.launch();
  { // ================= 본관 팀장 =================
    const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T09:00:00+09:00' });
    await login(page, 'u-t1', '오본관', '본관 하우스키핑 팀장', true); await noDlg(page);
    await go(page, 'svc');   // 로그인 흉내 뒤 화면을 다시 그린다
    const g0 = await page.evaluate(() => ({ gate: !!document.querySelector('.bgate'), b: [...document.querySelectorAll('.bgate [data-dutyb]')].map(e => e.dataset.dutyb + (e.classList.contains('main') ? '*' : '')).join(','), rows: document.querySelectorAll('#view .srow, .asgt, #view [data-asgedit]').length }));
    rec('키핑 팀장도 근무 동을 고르기 전에는 목록이 나오지 않음 · 직함의 동(본관) 단추가 진하게', g0.gate && g0.b === 'main*,annex' && g0.rows === 0, JSON.stringify(g0));
    await setWB(page, 'main');
    // 어제 기록: 본관 2개 방은 어제 박하나(계정) · 한 방은 청소표 이름뿐
    const ids = await page.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')['2026-12-02'] || {}; return Object.keys(o.rooms || {}).filter(k => /퇴실/.test(o.rooms[k].stay)).sort(); });
    const mainOut = ids.filter(x => x.startsWith('main-')), annexOut = ids.filter(x => x.startsWith('annex-'));
    await page.evaluate(async ([Y, a, c]) => { for (const id of [a, c]) await window.OPS.Store.set('roomSvc', Y + '__' + id, { date: Y, roomId: id, asg: { name: '박하나', to: 'u-c', at: 1, by: '오본관', uid: 'u-t1', role: 'HK' } }); }, [Y, mainOut[0], mainOut[1]]);
    await go(page, 'svc'); await svcB(page, 'main');
    const b0 = await bar(page);
    rec('처음(퇴실 확인 전 · 재실 요청 없음): 미마감 줄에 "담당 없음 · 지금 할 방" 없음(2차 리허설 B6 — 옛 이름 "배정 안 된 방"도 없음)', !/담당 없음 · 지금 할 방|배정 안 된 방/.test(b0), b0.slice(0, 80) || '(미마감 줄 없음)');
    // 퇴실 확인 1실 → 지금 손댈 수 있는데 담당 없음
    await page.locator(`[data-svc="hkcostart"][data-id="${mainOut[2]}"]`).first().click(); await page.waitForTimeout(700);
    const b1 = await bar(page), m1 = (b1.match(/담당 없음 · 지금 할 방 (\d+)/) || [])[1];
    rec('퇴실 확인된 방에 담당이 없으면 미마감 줄에 "담당 없음 · 지금 할 방 1"(B6 — 이름 하나)', m1 === '1', b1.slice(0, 90));
    await page.locator('[data-asgnone]').first().click(); await page.waitForTimeout(600);
    // 2026-12-07 배정 간결화: 알림은 새 「오늘 배정」 화면으로 열린다(ui-asgboard가 그 화면을 본다). 예전 배정판은 [배정 끝] 뒤 [담당 바꾸기]로 연다 — 기능은 그대로
    const nb = await page.locator('#asgBoard').count();
    rec('알림을 누르면 「오늘 배정」 화면이 열림(2026-12-07 배정하는 길을 하나로)', nb === 1, `배정 화면 ${nb}`);
    // 2026-12-22 2차 리허설 B6(Ops 판단 가): 배정판 = 「담당 없음 n실 · 지금 할 방 m」 — m = 미마감 칩 숫자, n = 퇴실 확인 전 방까지 센 전체(같은 이름 하나, 숫자 둘 나란히)
    { const bh = await page.evaluate(() => { const e = document.querySelector('#asgBoard .asgb-none'), f = document.querySelector('#asgBoard .asgb-foot [data-asgnext]'); return { h: e ? e.innerText.replace(/\s+/g, ' ') : '', f: f ? f.innerText.replace(/\s+/g, ' ') : '' }; });
      const hn = +(bh.h.match(/담당 없음 (\d+)실/) || [])[1], hm = (bh.h.match(/지금 할 방 (\d+)/) || [])[1];
      rec('B6 배정판 머리: "담당 없음 n실 · 지금 할 방 1"(칩과 같은 숫자 · n ≥ 1) + 뜻 한 줄 · 아래 단추도 같은 두 숫자 · 옛 이름 "배정 안 된 방" 없음', hm === m1 && hn >= +m1 && /지금 할 방 = 재실 할 방 \+ 프론트가 퇴실 확인한/.test(bh.h) && new RegExp(`담당 없음 ${hn}실 · 지금 할 방 ${m1}`).test(bh.f) && !/배정 안 된 방/.test(await page.evaluate(() => document.body.innerText)), JSON.stringify(bh)); }
    await page.locator('#asgBoard [data-asgclose]').first().click(); await page.waitForTimeout(400);
    await page.locator('#view [data-asgedit]').first().click(); await page.waitForTimeout(400);
    const t1 = await tool(page), rows1 = await page.locator('#view .srow, #ctCard tr[data-ctrow]').count(), sel1 = await page.locator('#view select.asgsel').count();
    rec('[담당 바꾸기]를 누르면 청소·재실 줄에 고르기 칸 · 배정판이 열림(사람 고르기 전에는 층 단추 꺼짐)', !!t1 && rows1 > 0 && sel1 > 0 && t1.floors.length > 0 && t1.floors.every(f => f.off) && /한꺼번에 배정 · 본관/.test(t1.txt), t1 ? `${t1.txt.slice(0, 70)} · 줄 ${rows1} · 층 ${t1.floors.map(f => f.f).join(',')}` : '배정판 없음');
    rec('배정판의 사람 = 키핑 계정만(프론트 계정 없음)', !!t1 && t1.people.join(',') === ['김민', '김민지', '박하나', '오본관', '육신관'].sort((a, c) => a.localeCompare(c, 'ko')).join(','), t1 ? t1.people.join(',') : '');
    rec('"어제와 같게 2실"(어제 그 방의 담당이 있는 방만)', !!t1 && t1.prev && /어제와 같게\s*2\s*실/.test(t1.prevT), t1 ? t1.prevT : '');
    // 어제와 같게
    await page.locator('[data-asgprev]').click(); await page.waitForTimeout(900);
    let S1 = await svcDocs(page); const p0 = S1[D + '__' + mainOut[0]], p1 = S1[D + '__' + mainOut[1]], f1 = await flashT(page);
    rec('어제와 같게 → 두 방이 어제 담당(박하나 · 계정 id까지)으로 · 알림 글', !!p0 && !!p1 && p0.asg.name === '박하나' && p0.asg.to === 'u-c' && p1.asg.to === 'u-c' && /어제와 같게: 2실/.test(f1), `${JSON.stringify(p0 && p0.asg && { n: p0.asg.name, to: p0.asg.to })} · "${f1}"`);
    // 사람 → 층
    await page.locator('[data-asgpick="u:u-a"]').click(); await page.waitForTimeout(300);
    const t2 = await tool(page), fl = t2.floors.find(f => f.f !== '__none'), flIds = mainOut.filter(id => { const no = id.split('-')[1]; return (no.length > 2 ? no.slice(0, -2) : '0') === fl.f; });
    log.length = 0;
    await page.locator(`[data-asgfloor="${fl.f}"]`).click(); await page.waitForTimeout(1500);
    S1 = await svcDocs(page);
    const got = flIds.map(id => S1[D + '__' + id] && S1[D + '__' + id].asg), okFloor = got.filter(a => a && a.to === 'u-a' && a.name === '김민').length, keptPrev = flIds.filter(id => [mainOut[0], mainOut[1]].includes(id)).length;
    const dl2 = log.filter(x => /^dialog/.test(x));
    rec(`"김민" → ${fl.f}층: 그 층의 담당 없는 퇴실 방이 한 번에 김민(계정 id)으로 · 이미 담당이 있던 방은 물어봄`, okFloor >= flIds.length - keptPrev && okFloor > 0 && (keptPrev === 0 || dl2.length === 1), `층 방 ${flIds.length} · 김민 ${okFloor} · 어제 채운 방 ${keptPrev} · 창 ${dl2.length}`);
    const v2 = await page.locator(`select[data-asg="${flIds[flIds.length - 1]}"]`).first().inputValue().catch(() => '(줄 없음)');
    const og = await page.evaluate(() => { const s = document.querySelector('select.asgsel'); return s ? [...s.querySelectorAll('optgroup')].map(g => g.label + ':' + g.children.length).join(' / ') : ''; });
    await page.locator('[data-asgwho=""]').first().click().catch(() => {}); await page.waitForTimeout(300);
    const v2b = await page.locator(`select[data-asg="${flIds[flIds.length - 1]}"]`).first().inputValue().catch(() => '(줄 없음)');
    rec('줄의 고르기 칸: "키핑 직원" 묶음에 계정 · 배정한 방은 그 계정이 골라져 있음', /키핑 직원:5/.test(og) && v2b === 'u:u-a', `묶음 ${og} · 고른 값 ${v2b}`);
    // 다른 사람으로 같은 층 → 묻고 바꿈
    await page.locator('[data-asgedit]').first().getAttribute('aria-pressed').then(async v => { if (v !== 'true') await page.locator('[data-asgedit]').first().click(); });
    await page.locator('[data-asgpick="u:u-b"]').click(); await page.waitForTimeout(300);
    log.length = 0;
    await page.locator(`[data-asgfloor="${fl.f}"]`).click(); await page.waitForTimeout(1500);
    S1 = await svcDocs(page); const dl3 = log.filter(x => /^dialog/.test(x));
    const nowB = flIds.filter(id => (S1[D + '__' + id].asg || {}).to === 'u-b').length;
    rec('이미 담당이 있는 층을 다른 사람에게: 한 번 묻고(확인) 그 층 전부 바뀜', dl3.length === 1 && /이미 담당이 있는 방/.test(dl3[0]) && nowB === flIds.length, `창 ${dl3.length} "${(dl3[0] || '').slice(8, 60)}" · 김민지 ${nowB}/${flIds.length}`);
    // 담당 없는 방 전부
    await page.locator('[data-asgpick="u:u-c"]').click(); await page.waitForTimeout(300);
    const t4 = await tool(page), noneBtn = t4.floors.find(f => f.f === '__none');
    await page.locator('[data-asgfloor="__none"]').click(); await page.waitForTimeout(3500);
    S1 = await svcDocs(page);
    const leftMain = mainOut.filter(id => !((S1[D + '__' + id] || {}).asg || {}).name).length, annexTouched = annexOut.filter(id => (S1[D + '__' + id] || {}).asg).length, t5 = await tool(page);
    rec('"담당 없는 방 전부" → 본관의 남은 방이 모두 배정됨 · 신관 방은 건드리지 않음 · 단추 사라짐', !!noneBtn && leftMain === 0 && annexTouched === 0 && !!t5 && !t5.floors.some(f => f.f === '__none'), `단추 "${noneBtn && noneBtn.t}" · 본관 남음 ${leftMain} · 신관 바뀜 ${annexTouched}`);
    const b5 = await bar(page);
    rec('배정이 끝나면 미마감 줄의 "담당 없음 · 지금 할 방" 사라짐', !/담당 없음 · 지금 할 방/.test(b5), b5.slice(0, 80));
    // 다른 동(신관) 근무를 고르면: 보기만(직함의 동이 아님)
    await setWB(page, 'annex'); await go(page, 'svc'); await page.waitForTimeout(300);
    const t6 = await tool(page), sel6 = await page.locator('#view select.asgsel').count(), chip6 = await page.locator('#view .srow, #ctCard tr[data-ctrow]').count();
    rec('본관 팀장이 신관 근무를 고르면: 배정판 대신 "다른 팀장의 동" · 줄에 고르기 칸 없음', !!t6 && /다른 팀장의 동/.test(t6.txt) && t6.floors.length === 0 && sel6 === 0 && chip6 > 0, t6 ? `${t6.txt.slice(0, 50)} · 고르기 칸 ${sel6} · 줄 ${chip6}` : '');
    // 내 방: 계정으로 가림 (김민지 = u-b 가 받은 층. 이름이 겹치는 김민 = u-a 에게는 안 보여야 함)
    await setWB(page, 'main'); await go(page, 'svc'); await page.waitForTimeout(300);
    await page.locator('[data-asgedit]').first().click(); await page.waitForTimeout(300);
    const mineOf = async (uid, name) => { await login(page, uid, name, '하우스키핑 팀장', true); await noDlg(page); await go(page, 'board'); await noDlg(page); await go(page, 'svc'); await page.waitForTimeout(300); return page.evaluate(() => { const m = document.querySelector('.minebar .mme'); return m ? m.textContent.replace(/\s+/g, ' ').trim() : ''; }); };
    const mB = await mineOf('u-b', '김민지'), mA = await mineOf('u-a', '김민');
    const nB = +(mB.match(/담당 (\d+)실/) || [0, -1])[1], nA = +(mA.match(/담당 (\d+)실/) || [0, -1])[1];
    rec('내 방은 계정으로: 김민지가 받은 방은 김민지에게만(이름이 겹치는 "김민"에게 안 보임)', nB === flIds.length && nA === 0, `김민지 "${mB}" · 김민 "${mA}"`);
    // 직접 적은 이름(계정 없음)은 지금처럼 이름으로 맞춤
    await page.evaluate(async ([D, id]) => { const cur = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc'))[D + '__' + id]; await window.OPS.Svc.setAsg(D, id, cur, { name: '오본관', uid: 'u-t1', role: 'HK' }, '김민', ''); }, [D, flIds[0]]);
    await page.waitForTimeout(400);
    const mA2 = await mineOf('u-a', '김민'), nA2 = +(mA2.match(/담당 (\d+)실/) || [0, -1])[1];
    rec('계정 id 없이 이름만 적힌 담당(청소표 · 직접 입력)은 지금처럼 이름으로 맞춤', nA2 === 1, mA2);
    // 직함에 동이 없는 부서장: 고른 근무 동에서 배정(본관 근무 → 본관, 신관 근무 → 신관)
    const sel7m = await page.locator('#view select.asgsel').count() + await page.locator('[data-asgedit]').count();
    await setWB(page, 'annex'); await go(page, 'svc'); await page.waitForTimeout(300);
    await page.locator('[data-asgedit]').first().click(); await page.waitForTimeout(300);
    const t7 = await tool(page), sel7 = await page.locator('#view select.asgsel').count();
    rec('직함에 동이 없는 키핑 부서장(예전 직함): 고른 근무 동에서 배정할 수 있음(본관 근무 때 본관 · 신관 근무로 바꾸면 신관에 배정판 · 고르기 칸)', sel7m > 0 && !!t7 && /한꺼번에 배정 · 신관/.test(t7.txt) && sel7 > 0, t7 ? t7.txt.slice(0, 50) + ` · 고르기 칸 ${sel7}` : '');
    rec('콘솔 오류 없음(팀장)', !log.filter(x => /^(error|pageerror)/.test(x)).length, log.filter(x => /^(error|pageerror)/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 휴대폰 폭 · 신관 팀장 =================
    const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T09:00:00+09:00' });
    await login(page, 'u-t2', '육신관', '신관 하우스키핑 팀장', true); await noDlg(page);
    await setWB(page, 'annex'); await go(page, 'svc');
    await page.locator('[data-asgedit]').first().click(); await page.waitForTimeout(500);
    const t = await tool(page), ov = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const ph = await page.evaluate(() => Math.min(...[...document.querySelectorAll('.asgt [data-asgpick]')].map(x => Math.round(x.getBoundingClientRect().height))));
    rec('휴대폰 폭 · 신관 팀장: 신관에 배정판 · 사람 · 층 단추 높이 44 이상 · 옆으로 넘치지 않음', !!t && /한꺼번에 배정 · 신관/.test(t.txt) && ph >= 44 && t.floors.every(f => f.h >= 44) && ov <= 0, t ? `사람 단추 ${ph}px · 층 ${t.floors.map(f => f.h).join(',')} · 넘침 ${ov}` : '배정판 없음');
    await page.screenshot({ path: process.env.S + '/shots/asgtool-m.png' });
    await setWB(page, 'main'); await go(page, 'svc'); await page.waitForTimeout(300);
    const t2 = await tool(page);
    rec('신관 팀장이 본관 근무를 고르면 보기만', !!t2 && /다른 팀장의 동/.test(t2.txt), t2 ? t2.txt.slice(0, 40) : '');
    rec('콘솔 오류 없음(휴대폰)', !log.filter(x => /^(error|pageerror)/.test(x)).length, log.filter(x => /^(error|pageerror)/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 일반 직원(계정): 배정 단추 없음 =================
    const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T09:00:00+09:00' });
    await login(page, 'u-a', '김민', '룸메이드', false); await noDlg(page);
    await setWB(page, 'main');
    await go(page, 'svc'); await page.waitForTimeout(300);
    const n = await page.evaluate(() => ({ edit: document.querySelectorAll('[data-asgedit]').length, tool: document.querySelectorAll('.asgt').length, sel: document.querySelectorAll('select.asgsel').length, none: document.querySelectorAll('[data-asgnone]').length, view: !!document.querySelector('#view .minebar, #view .srow, #view .card') }));
    rec('키핑 일반 직원 계정: "담당 바꾸기" · 배정판 · 고르기 칸 · "배정 안 된 방" 알림 없음', n.edit === 0 && n.tool === 0 && n.sel === 0 && n.none === 0, JSON.stringify(n));
    rec('콘솔 오류 없음(일반 직원)', !log.filter(x => /^(error|pageerror)/.test(x)).length, log.filter(x => /^(error|pageerror)/.test(x)).slice(0, 3).join(' | ') || '없음');
    await ctx.close();
  }
  await b.close();
  const f = R.filter(x => !x).length; console.log(`\n${R.length - f}/${R.length} 통과`); process.exit(f ? 1 : 0);
})();
