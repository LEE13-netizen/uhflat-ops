// ERR-068 ①(2026-12-05 대표 지시): 새로고침해도 보던 메뉴 · 날짜 · 동으로 돌아옴 + 적던 글이 있으면 떠나기 전에 물음 + 실수 당겨서 새로고침 막기
//   뒤로가기(창 → 메뉴 → 나가기 확인)는 다음 묶음에서 따로 시험한다.
const { chromium } = require('playwright'); const C = require('./ui-common.js');
let pass = 0, fail = 0;
const rec = (name, ok, detail) => { console.log(`[${ok ? 'PASS' : 'FAIL'}] ${name}${detail !== undefined ? ' — ' + detail : ''}`); ok ? pass++ : fail++; };
// 지금 화면: 기억해 둔 자리(이 창에만) · 메뉴 제목 · 눌린 날짜 · 눌린 동 · 잠금 화면 여부
const look = page => page.evaluate(() => {
  let v = null; try { v = JSON.parse(sessionStorage.getItem('ops.view') || 'null'); } catch (e) {}
  const h = document.querySelector('.backbar h1'), d = document.querySelector('#view [data-rdate][aria-pressed="true"]'), b = document.querySelector('#view [data-rb][aria-pressed="true"], #view [data-svcb][aria-pressed="true"]'), lk = document.getElementById('lock');
  return { v, title: h ? h.textContent.trim() : '', date: d ? d.dataset.rdate : '', rb: b ? (b.dataset.rb || b.dataset.svcb) : '', svc: !!document.getElementById('sv-stay'), locked: !!(lk && lk.offsetParent), hash: location.hash };
});
const reload = async page => { await page.reload(); await page.waitForTimeout(900); };
const setView = (page, patch) => page.evaluate(p => { const v = Object.assign(JSON.parse(sessionStorage.getItem('ops.view') || '{}'), p); sessionStorage.setItem('ops.view', JSON.stringify(v)); }, patch);

(async () => {
  const b = await chromium.launch();
  const errs = [];

  // ---------- 1. 프론트(데스크톱): 메뉴 · 날짜 · 동 ----------
  const { page, log } = await C.open(b, { role: 'fo' });
  const unload = []; page.on('dialog', d => unload.push(d.type()));   // 받아 주는 것은 ui-common이 한다(여기서는 종류만 적는다)
  const s0 = await look(page);
  rec('1-1 처음 열면 부서 첫 화면(프론트 = 현황판) · 오늘', !!s0.v && s0.v.t === 'board' && s0.v.d === '2026-12-02' && !s0.title, JSON.stringify(s0.v));
  await C.go(page, 'svc');
  const other = await page.evaluate(() => { const x = [...document.querySelectorAll('#view [data-rdate]')].find(e => e.getAttribute('aria-pressed') !== 'true'); if (x) x.click(); return x ? x.dataset.rdate : ''; });
  await page.waitForTimeout(400);
  const rbPick = await page.evaluate(() => { const x = [...document.querySelectorAll('#view [data-svcb]')]; const t = x.find(e => e.getAttribute('aria-pressed') !== 'true') || x[0]; if (t) t.click(); return t ? t.dataset.svcb : ''; });
  await page.waitForTimeout(400);
  const a = await look(page);
  rec('1-2 (준비) 청소·재실 메뉴에서 다른 날짜 · 한 동을 골라 둠', a.svc && !!other && a.date === other && !!rbPick && a.rb === rbPick, `${a.title} · ${a.date} · ${a.rb}`);
  await reload(page);
  const r1 = await look(page);
  rec('1-3 새로고침 뒤 같은 메뉴(청소·재실)로 돌아옴', r1.svc && r1.title === a.title && r1.v.t === 'svc', `${r1.title}`);
  rec('1-4 새로고침 뒤 같은 날짜', r1.date === other, `${r1.date}`);
  rec('1-5 새로고침 뒤 같은 동', r1.rb === rbPick, `${r1.rb}`);
  rec('1-6 새로고침 뒤 부서 고르기(잠금) 화면이 다시 나오지 않음 · 부서 주소(#fo) 그대로', !r1.locked && r1.hash === '#fo', `잠금 ${r1.locked} · ${r1.hash}`);
  await reload(page); await reload(page);
  const r2 = await look(page);
  rec('1-7 여러 번 새로고침해도 그대로', r2.svc && r2.date === other && r2.rb === rbPick, `${r2.title} · ${r2.date} · ${r2.rb}`);
  // 다른 메뉴로 옮긴 뒤에도 그 메뉴로
  await C.go(page, 'desk'); const dTitle = (await look(page)).title; await reload(page); const r3 = await look(page);
  rec('1-8 메뉴를 옮긴 뒤 새로고침하면 옮긴 메뉴(재고·분실물)로', !!dTitle && r3.title === dTitle && r3.v.t === 'desk', r3.title);

  await C.go(page, 'board'); await page.waitForTimeout(300);
  const bPick = await page.evaluate(() => { const x = [...document.querySelectorAll('#view [data-rb]')].filter(e => e.dataset.rb !== 'all'); const t = x.find(e => e.getAttribute('aria-pressed') !== 'true') || x[0]; if (t) t.click(); return t ? t.dataset.rb : ''; });
  await page.waitForTimeout(400); await reload(page); const r4 = await look(page);
  rec('1-9 현황판에서 고른 동도 새로고침 뒤 그대로', !!bPick && r4.v.t === 'board' && r4.rb === bPick, `고른 동 ${bPick} · 새로고침 뒤 ${r4.rb}`);

  // ---------- 2. 틀리거나 낡은 기억은 쓰지 않음 ----------
  await C.go(page, 'svc');
  await page.evaluate(d => { const x = document.querySelector(`#view [data-rdate="${d}"]`); if (x) x.click(); }, other); await page.waitForTimeout(300);
  await setView(page, { td: '2026-12-01' }); await page.reload(); await page.waitForTimeout(900);
  const n1 = await look(page);
  rec('2-1 날짜가 바뀐 뒤(어제 저장한 자리)에는 메뉴는 그대로, 날짜는 오늘로', n1.svc && n1.date === '2026-12-02', `${n1.title} · ${n1.date}`);
  await setView(page, { r: 'HK' }); await page.reload(); await page.waitForTimeout(900);
  const n2 = await look(page);
  rec('2-2 다른 부서로 저장된 자리는 쓰지 않음 → 부서 첫 화면', n2.v.r === 'FO' && n2.v.t === 'board' && !n2.title, JSON.stringify({ r: n2.v.r, t: n2.v.t }));
  await setView(page, { t: 'nope' }); await page.reload(); await page.waitForTimeout(900);
  const n3 = await look(page);
  rec('2-3 없는 메뉴가 저장돼 있으면 부서 첫 화면', n3.v.t === 'board', n3.v.t);
  await setView(page, { t: 'dash' }); await page.reload(); await page.waitForTimeout(900);
  const n4 = await look(page);
  rec('2-4 이 부서가 볼 수 없는 메뉴(통계)가 저장돼 있으면 현황판 — 권한 밖 화면이 열리지 않음', n4.v.t === 'board' && !n4.title, n4.v.t);
  await setView(page, { t: 'svc', rb: 'zzz', sb: 'zzz', pb: 'zzz' }); await page.reload(); await page.waitForTimeout(900);
  const n5 = await look(page);
  rec('2-5 없는 동이 저장돼 있어도 화면이 깨지지 않음(전체 또는 있는 동으로)', n5.svc && !!n5.rb && n5.rb !== 'zzz' && n5.v.rb !== 'zzz' && n5.v.sb !== 'zzz', `동 ${n5.rb} · 기억 ${n5.v.rb}/${n5.v.sb}`);
  await page.evaluate(() => sessionStorage.setItem('ops.view', '{깨진 값')); await page.reload(); await page.waitForTimeout(900);
  const n6 = await look(page);
  rec('2-6 저장된 값이 깨져 있어도 부서 첫 화면으로 열림', !!n6.v && n6.v.t === 'board', JSON.stringify(n6.v && n6.v.t));
  // 앱이 스스로 다시 열 때(날짜 바뀜 "다시 열기" · "다시 연결")의 예전 기억이 먼저
  await C.go(page, 'svc');
  await page.evaluate(() => localStorage.setItem('opsFrameUi:tab', 'desk')); await page.reload(); await page.waitForTimeout(900);
  const n7 = await look(page), left = await page.evaluate(() => localStorage.getItem('opsFrameUi:tab'));
  rec('2-7 앱이 스스로 다시 열 때 넘겨 둔 메뉴(예전 방식)가 먼저 · 한 번 쓰고 지움', n7.v.t === 'desk' && left === '', `${n7.v.t} · 남은 값 "${left}"`);

  // ---------- 3. 적던 글이 있으면 떠나기 전에 물음 ----------
  await C.go(page, 'work'); await page.waitForTimeout(300);
  unload.length = 0; await reload(page);
  rec('3-1 적은 글이 없으면 묻지 않고 새로고침', unload.filter(t => t === 'beforeunload').length === 0, `물음 ${unload.length}번`);
  const tSel = await page.evaluate(() => { const i = document.querySelector('#view #fTitle') || document.querySelector('#view form textarea[id], #view form input[type="text"][id], #view form input:not([type])[id]'); return i ? '#' + i.id : ''; });
  if (!tSel) { const ob = page.locator('#view button', { hasText: /업무 보내기|새 업무|요청 보내기|보내기/ }).first(); if (await ob.count()) { await ob.click(); await page.waitForTimeout(400); } }
  const tSel2 = tSel || await page.evaluate(() => { const i = document.querySelector('#fTitle') || document.querySelector('#dlg[open] textarea[id], #view textarea[id]'); return i ? '#' + i.id : ''; });
  if (tSel2) { await page.locator(tSel2).first().click(); await page.locator(tSel2).first().pressSequentially('시험 메모 입력 중', { delay: 10 }); }
  unload.length = 0; await reload(page);
  rec('3-2 글을 적던 중에 새로고침하면 브라우저가 떠날지 한 번 물음', !!tSel2 && unload.filter(t => t === 'beforeunload').length === 1, `글 칸 ${tSel2 || '없음'} · 물음 ${unload.filter(t => t === 'beforeunload').length}번`);
  const w3 = await look(page);
  rec('3-3 (물음에 "떠나기"로 답한 뒤) 같은 메뉴로 돌아옴', w3.v.t === 'work', w3.title);
  await C.go(page, 'svc'); await page.locator('#svq').click(); await page.locator('#svq').pressSequentially('12', { delay: 10 }); await page.waitForTimeout(300);
  unload.length = 0; await reload(page);
  rec('3-4 호수 찾기 칸에 친 글은 묻지 않음(다시 치면 되는 값)', unload.filter(t => t === 'beforeunload').length === 0, `물음 ${unload.length}번`);
  const A = await page.evaluate(() => { const r = [...document.querySelectorAll('#sv-stay .srow')].find(x => x.querySelector('[data-svc="edit"]')); return r ? r.querySelector('[data-svc="edit"]').dataset.id : ''; });
  await page.evaluate(k => document.querySelector(`#sv-stay [data-svc="edit"][data-id="${k}"]`).click(), A); await page.waitForTimeout(300);
  await C.typeTime(page, 'rf-' + A, '1030');
  unload.length = 0; await reload(page);
  rec('3-5 시간만 고르던 중에는 묻지 않음', unload.filter(t => t === 'beforeunload').length === 0, `물음 ${unload.length}번`);
  await page.evaluate(k => document.querySelector(`#sv-stay [data-svc="edit"][data-id="${k}"]`).click(), A); await page.waitForTimeout(300);
  await page.locator(`[id="rm-${A}"]`).click(); await page.locator(`[id="rm-${A}"]`).pressSequentially('생수 2', { delay: 10 });
  unload.length = 0; await reload(page);
  rec('3-6 재실 요청 메모를 적던 중에는 물음', unload.filter(t => t === 'beforeunload').length === 1, `물음 ${unload.filter(t => t === 'beforeunload').length}번`);

  // ---------- 4. 실수 당겨서 새로고침 막기 ----------
  const os = await page.evaluate(() => ({ html: getComputedStyle(document.documentElement).overscrollBehaviorY, body: getComputedStyle(document.body).overscrollBehaviorY }));
  rec('4-1 화면 끌어내려 새로고침 막기 설정(overscroll-behavior-y: contain)', os.html === 'contain' && os.body === 'contain', JSON.stringify(os));
  errs.push(...log.filter(x => !/^dialog:/.test(x)));
  await page.context().close();

  // ---------- 5. 새로 연 창은 지금처럼 부서 첫 화면 ----------
  const f = await C.open(b, { role: 'fo' }); const f0 = await look(f.page);
  rec('5-1 브라우저를 새로 열면(새 창) 지금처럼 부서 첫 화면 · 오늘', f0.v.t === 'board' && f0.v.d === '2026-12-02', JSON.stringify({ t: f0.v.t, d: f0.v.d }));
  errs.push(...f.log.filter(x => !/^dialog:/.test(x))); await f.page.context().close();

  // ---------- 6. 키핑 · 휴대폰 ----------
  const h = await C.open(b, { role: 'hk', mobile: true }); const h0 = await look(h.page);
  rec('6-1 키핑 첫 화면 = 청소·재실', h0.v.t === 'svc' && h0.svc, h0.title);
  await C.go(h.page, 'board'); await h.page.waitForTimeout(300); await reload(h.page);
  const h1 = await look(h.page);
  rec('6-2 휴대폰(키핑): 현황판으로 옮긴 뒤 새로고침하면 현황판 · 잠금 화면 없음', h1.v.t === 'board' && !h1.svc && !h1.locked, `${h1.v.t} · 잠금 ${h1.locked}`);
  await C.go(h.page, 'svc'); await reload(h.page); const h2 = await look(h.page);
  const over = await h.page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  rec('6-3 휴대폰(키핑): 청소·재실로 돌아와 새로고침하면 청소·재실 · 가로 넘침 없음', h2.v.t === 'svc' && h2.svc && !over, `${h2.title} · 넘침 ${over}`);
  errs.push(...h.log.filter(x => !/^dialog:/.test(x))); await h.page.context().close();

  rec('화면 오류 없음', errs.length === 0, errs.length ? errs.slice(0, 3).join(' | ') : '없음');
  console.log(`\n== ERR-068 ① 새로고침 뒤 제자리 · 떠나기 전 물음: ${pass}/${pass + fail} 통과 ==`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
