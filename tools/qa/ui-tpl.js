// 2026-12-03 고객 응대 템플릿(노션 대체 1차, docs/노션-대체-설계.md 2장) 화면 시험
//  A 프론트 전용: 메뉴는 프론트·관리 화면에만(키핑·시설·OWNER가 키핑 화면으로 볼 때 없음)
//  B 고치기: SYSTEM OWNER(로컬: 관리자 화면) 새 템플릿·공통 값 · 고정 목록 · 프론트 부서장 고치기(이력·동시 수정) · 관리 부서장·직원은 고치기 없음 · 서버 규칙(검사기)
//  C 보내기: 객실 화면 "안내 보내기" → 객실·체크인·체크아웃 자동 · 건물 자동 · 빈칸을 다 채우기 전 복사 꺼짐 · 언어 · 번역 없음 · 입력값 저장 안 함
//  D 자동 값이 틀릴 수 있는 경우: 연장 · 룸체인지 직후(새 객실 칸) · 예약표 지연 · 기간 없음
//  E 가져오기(중복 없음·경고) · 기존 안내 문구 옮기기 · 휴대폰 화면
// 모두 이 기기 저장소(로컬 시험)만 쓴다. 손님 이름·도어락은 가짜 값
const { open, chromium, go: go0, S } = require('./ui-common.js');
const go = async (page, tab) => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); return go0(page, tab); };   // 근무 시작 창 등이 열려 있으면 닫고 메뉴로
const { devices } = require('playwright');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const NAME = '테스트손님QA', DOOR = '908172';
const clipInit = ctx => ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.__clip = t; } } }); } catch (e) {} });
const menuHas = async page => page.evaluate(() => !!document.querySelector('[data-tab="tpl"]'));
const lsAll = page => page.evaluate(() => Object.keys(localStorage).map(k => k + '=' + localStorage.getItem(k)).join('\n'));
const tpls = page => page.evaluate(() => { const o = JSON.parse(localStorage.getItem('opsFrame:v1:tpl') || '{}'); Object.keys(o).forEach(k => { o[k].id = k; }); return o; });   // 저장 문서에는 id 칸이 없어 붙여 줌
const setAuth = (page, a) => page.evaluate(a => { window.OPS.Auth = a; }, a);
async function openRoom(page, id) {
  await go(page, 'board');
  const bb = page.locator('[data-rb="' + id.split('-')[0] + '"]').filter({ visible: true }).first();   // 현황판은 한 건물씩 보인다
  if (await bb.count()) { await bb.click(); await page.waitForTimeout(300); }
  const ok = await page.evaluate(id => { const el = document.querySelector('[data-room="' + id + '"]'); if (!el) return false; el.click(); return true; }, id);
  await page.waitForTimeout(400); return ok;
}
async function sendFromRoom(page, id, title) {
  if (!(await openRoom(page, id))) return false;
  const b = page.locator('#roomTpl'); if (!(await b.count())) return false;
  await b.click(); await page.waitForTimeout(400);
  await page.locator('.tpi', { hasText: title }).first().click(); await page.waitForTimeout(700);
  return true;
}
const sheet = page => page.evaluate(() => ({ room: (document.getElementById('tpRNo') || {}).value || '', b: (document.getElementById('tpRB') || {}).value || '', cin: (document.getElementById('tpIn') || {}).value || '', cout: (document.getElementById('tpOut') || {}).value || '', dis: !!(document.getElementById('tpCopy') || {}).disabled, why: (document.getElementById('tpWhy') || {}).textContent || '', note: (document.getElementById('tpAutoNote') || {}).textContent || '', pv: (document.getElementById('tpPv') || {}).textContent || '', cands: document.querySelectorAll('[data-tpcand]').length, bld: (document.querySelector('[data-tpb][aria-pressed="true"]') || {}).textContent || '', okBox: !!document.getElementById('tpOk') }));
const switchTo = async (page, role, auth) => {   // 다른 부서 화면으로(같은 주소에서 # 만 바꾸면 새로 읽지 않으므로 다시 읽음). 계정 흉내는 읽은 뒤에
  await page.evaluate(() => { window.OPS.Auth = null; });
  await page.goto('http://127.0.0.1:8765/local.html#' + role); await page.reload(); await page.waitForTimeout(900);
  const k = page.locator('#lock button:visible', { hasText: { fo: '프론트', hk: '키핑', fm: '시설', mg: '관리자' }[role] }).first(); if (await k.count()) { await k.click(); await page.waitForTimeout(500); }
  if (auth) await setAuth(page, Object.assign({ kind: 'personal' }, auth));
  const now = await page.evaluate(() => (location.hash || '').slice(1)); return now;
};
const pickTpl = async (page, text) => { const ok = await page.evaluate(t => { const d = document.getElementById('dlg'); if (d.open && !document.getElementById('tpSheet')) d.close(); const b = [...document.querySelectorAll('.tpl-list .tpi')].find(x => x.textContent.includes(t)); if (!b) return false; b.click(); return true; }, text); await page.waitForTimeout(350); return ok; };   // 근무 시작 창이 떠 있으면 닫고 누름
const closeDlg = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d.open) d.close(); }); await page.waitForTimeout(200); };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  // ---------- A. 메뉴 ----------
  for (const [r, want] of [['fo', true], ['hk', false], ['fm', false], ['mg', true]]) {
    const { ctx, page, log } = await open(b, { role: r, time: '2026-12-02T10:00:00+09:00' });
    await page.waitForTimeout(900);
    const has = await menuHas(page);
    rec(`A 메뉴(${r.toUpperCase()})`, has === want, has ? '템플릿 있음' : '템플릿 없음');
    errs.push(...log.filter(x => /pageerror/.test(x)));
    await ctx.close();
  }
  {
    const { ctx, page, log } = await open(b, { role: 'hk', time: '2026-12-02T10:00:00+09:00' });
    await page.waitForTimeout(900);
    await setAuth(page, { owner: true, dept: 'MG', allowed: ['FO', 'HK', 'FM', 'MG'], name: 'OWNER', uid: 'u-owner' });
    await go(page, 'svc'); await page.waitForTimeout(300);
    const has = await menuHas(page), opened = await openRoom(page, 'annex-1001') && await page.evaluate(() => document.getElementById('dlg').open), btn = await page.locator('#roomTpl').count();
    rec('A SYSTEM OWNER가 키핑 화면으로 볼 때 메뉴·안내 보내기 없음', !has && opened && !btn, `메뉴 ${has ? '있음' : '없음'} · 객실 창 ${opened ? '열림' : '안 열림'} · 버튼 ${btn ? '있음' : '없음'}`);
    errs.push(...log.filter(x => /pageerror/.test(x)));
    await ctx.close();
  }

  // ---------- B. 관리자 화면(로컬 = SYSTEM OWNER)에서 템플릿·공통 값 만들기 ----------
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  await clipInit(ctx);
  await ctx.addInitScript(s => { try { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); if (!localStorage.getItem('opsFrame:v1:property')) for (const c in s) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(s[c])); } catch (e) {} }, JSON.parse(require('fs').readFileSync(S + '/data/seed.json', 'utf8')));
  let { page, log } = await open(b, { role: 'mg', time: '2026-12-02T10:00:00+09:00', keep: ctx });
  await page.waitForTimeout(600);
  await page.route('**/__guard*', r => r.fulfill({ status: 204, body: '' }));   // 일부러 막히는 저장(아래 B5)이 전체 점검의 "서버 규칙에 걸린 저장" 집계에 들어가지 않게
  await go(page, 'tpl');
  const mk = async (title, cat, pin, bodies) => {
    await page.click('[data-tpa="new"]'); await page.waitForTimeout(250);
    await page.fill('#teTitle', title); await page.selectOption('#teCat', cat); if (pin) await page.selectOption('#tePin', String(pin));
    if (bodies.main) { await page.check('#teSplit'); await page.waitForTimeout(150); }
    for (const [bk, g] of Object.entries(bodies)) for (const [l, x] of Object.entries(g)) await page.fill(`[data-teb="${bk}"][data-tel="${l}"]`, x);
    await page.click('[data-tpa="esave"]'); await page.waitForTimeout(350);
    if (await page.locator('#tpEditF').count()) { await page.click('[data-tpa="esave"]'); await page.waitForTimeout(350); }   // 경고 확인 후 저장
  };
  await mk('체크인 전날 안내(1차)', '예약 안내', 1, {
    main: { ko: '{예약자명}님, {체크인} 입실 · {체크아웃} 퇴실, 객실 {객실}호입니다. 도어락 {도어락}. 본관 프런트 {{본관 프런트 운영시간}}', en: 'Dear {예약자명}, room {객실}, {체크인} to {체크아웃}. Door code {도어락}.' },
    annex: { ko: '[신관] {예약자명}님, {객실}호 {체크인}~{체크아웃}. 도어락 {도어락}. 신관 프런트 {{신관 프런트 운영시간}}', en: '[Annex] Dear {예약자명}, room {객실}, {체크인} to {체크아웃}. Door {도어락}. Front {{신관 프런트 운영시간}}' }
  });
  await mk('와이파이', '문의 답변', 2, { all: { ko: '와이파이는 객실 안내문을 봐 주십시오.', en: 'Please see the Wi-Fi card in your room.' } });
  await mk('주차 안내', '부가 서비스', 0, { all: { ko: '주차는 {{주차 위치}}에 하시면 됩니다.' } });
  const T = await tpls(page), t1 = Object.values(T).find(x => x.title === '체크인 전날 안내(1차)');
  const pins = await page.locator('.tpl-list.pins .tpi').allInnerTexts();
  rec('B1 새 템플릿 저장(본관·신관 × 한·영) · 고정 목록 순서', Object.keys(T).length === 3 && !!t1 && !!t1.body.main && !!t1.body.annex && t1.pin === 1 && pins.length === 2 && /체크인 전날/.test(pins[0]), `템플릿 ${Object.keys(T).length}개 · 고정 ${pins.map(x => x.split('\n')[0]).join(' > ')}`);
  // 공통 값: 신관(대표 확정 → 확인됨) · 본관(확인 필요)
  await page.click('[data-tpa="vars"]'); await page.waitForTimeout(250);
  for (const [k, v, ok] of [['신관 프런트 운영시간', '08시~24시(24시~08시는 본관 프런트 통합 운영)', true], ['본관 프런트 운영시간', '24시간', false]]) {
    await page.click('[data-tpa="vnew"]'); await page.waitForTimeout(200);
    await page.fill('#tvKey', k); await page.fill('#tpVarF [data-tvl]', v); if (ok) await page.check('#tvOk');
    await page.click('[data-tpa="vsave"]'); await page.waitForTimeout(300);
  }
  await closeDlg(page);
  const V = await page.evaluate(() => JSON.parse(localStorage.getItem('opsFrame:v1:tplVar') || '{}'));
  const vtxt = await page.locator('[data-tpa="vars"]').innerText();
  rec('B2 공통 값 저장 · 확인 필요 표시', Object.keys(V).length === 2 && V['v_신관 프런트 운영시간'].confirmed === true && V['v_본관 프런트 운영시간'].confirmed === false && /확인 필요 1/.test(vtxt), `공통 값 ${Object.keys(V).length}개 · 버튼 "${vtxt}"`);
  errs.push(...log.filter(x => /pageerror/.test(x)));

  // ---------- C. 프론트 직원: 객실 화면 → 안내 보내기 ----------
  await switchTo(page, 'fo');
  await go(page, 'tpl');
  const foTools = await page.locator('[data-tpa="new"], [data-tpa="vars"]').count();
  rec('B3 프론트 직원: 새 템플릿·공통 값 버튼 없음', foTools === 0, `버튼 ${foTools}개`);
  const sent = await sendFromRoom(page, 'annex-1001', '체크인 전날');
  let s = await sheet(page);
  // 2026-12-23 재검수 A6: 퇴실 처리 전에는 객실 창이 나가는 손님을 보이므로 안내도 그 손님 날짜로 시작 → 숙박 칩에서 들어올 손님으로 1번
  rec('C1-0 퇴실 처리 전 객실 창에서 연 안내 = 나가는 손님 날짜로 시작', s.cin === '2026-11-30' && s.cout === '2026-12-02', `${s.cin}~${s.cout}`);
  await page.click('#tpCand [data-tpcand="0"]'); await page.waitForTimeout(300); s = await sheet(page);
  rec('C1 객실 화면 "안내 보내기" → 객실·체크인·체크아웃 자동(투숙 기간과 같음) · 건물 신관 자동', sent && s.room === '1001' && s.b === 'annex' && s.cin === '2026-12-02' && s.cout === '2026-12-06' && s.bld === '신관' && /\[신관\]/.test(s.pv), `객실 ${s.b} ${s.room} · ${s.cin}~${s.cout} · 건물 칩 ${s.bld}`);
  rec('C2 후보가 둘(오늘 입실·오늘 퇴실)이면 칩으로 고름', s.cands === 2, `후보 칩 ${s.cands}개`);
  rec('C3 예약자명·도어락을 채우기 전 복사 꺼짐 + 이유', s.dis && /예약자명/.test(s.why) && /도어락/.test(s.why), `꺼짐 ${s.dis} · "${s.why.slice(0, 50)}"`);
  await page.fill('#tpS_예약자명', NAME); await page.waitForTimeout(100);
  s = await sheet(page);
  const halfDis = s.dis;
  await page.fill('#tpS_도어락', DOOR); await page.waitForTimeout(150);
  s = await sheet(page);
  await page.click('#tpCopy'); await page.waitForTimeout(300);
  const clip = await page.evaluate(() => window.__clip || '');
  rec('C4 다 채우면 복사 · 복사된 글에 { 가 없고 자동 값·공통 값이 들어감', halfDis && !s.dis && !!clip && !/[{}]/.test(clip) && clip.includes('1001호') && clip.includes('12월 2일(수)~12월 6일(일)') && clip.includes(NAME) && clip.includes(DOOR) && clip.includes('08시~24시'), `"${clip.slice(0, 90)}"`);
  await page.click('[data-tpl-lang="en"]'); await page.waitForTimeout(150);
  s = await sheet(page);
  const jaOff = await page.evaluate(() => { const b = [...document.querySelectorAll('#tpChips button')].find(x => x.textContent.startsWith('일')); return b ? b.disabled && /번역 없음/.test(b.textContent) : false; });
  rec('C5 언어 바꾸기(영: 날짜 영어 표기) · 없는 언어는 "번역 없음"(못 누름)', /Dec 2 \(Wed\) to Dec 6 \(Sun\)/.test(s.pv) && /\[Annex\]/.test(s.pv) && jaOff, `"${s.pv.slice(0, 70)}" · 일본어 ${jaOff ? '번역 없음' : '?'}`);
  await page.click('[data-tpb="main"]'); await page.click('[data-tpl-lang="ko"]'); await page.waitForTimeout(150);
  s = await sheet(page);
  rec('C6 확인 필요 공통 값은 노란 안내(복사는 막지 않음)', !s.dis && /확인 필요 공통 값: 본관 프런트 운영시간/.test(s.why), `"${s.why.slice(0, 60)}"`);
  await page.click('[data-tpcand="1"]'); await page.waitForTimeout(150);
  s = await sheet(page);
  rec('C7 다른 후보(오늘 퇴실 손님)를 고르면 날짜가 바뀜', s.cin === '2026-11-30' && s.cout === '2026-12-02', `${s.cin}~${s.cout}`);
  await closeDlg(page);
  const all1 = await lsAll(page), dlgTxt = await page.evaluate(() => document.getElementById('dlgBody').innerHTML);
  rec('C8 입력값 저장 안 함(이 기기 저장소·화면 모두) — 창을 닫으면 지움', !all1.includes(NAME) && !all1.includes(DOOR) && !dlgTxt.includes(NAME) && !dlgTxt.includes(DOOR), `저장소 ${all1.includes(NAME) || all1.includes(DOOR) ? '남음' : '없음'} · 창 ${dlgTxt.length ? '내용 남음' : '비움'}`);
  // 공통 값이 없는 템플릿: 복사 막음
  await go(page, 'tpl'); await pickTpl(page, '주차 안내'); await page.waitForTimeout(300);
  s = await sheet(page);
  rec('C9 관리 화면에 없는 공통 값을 쓰면 복사 꺼짐', s.dis && /주차 위치/.test(s.why), `"${s.why.slice(0, 50)}"`);
  await closeDlg(page);
  // 검색
  await page.fill('#tpq', 'door'); await page.waitForTimeout(250);
  const found = await page.locator('.tpl-list .tpi').allInnerTexts();
  rec('C10 찾기(외국어 본문 포함)', found.length === 1 && /체크인 전날/.test(found[0]) && await page.evaluate(() => document.activeElement && document.activeElement.id === 'tpq'), `"door" → ${found.length}개 · 입력 칸 커서 유지`);
  await page.fill('#tpq', ''); await page.waitForTimeout(150);

  // ---------- D. 자동 값이 틀릴 수 있는 경우 ----------
  // D1 연장: 오늘 연장 표시 → 체크아웃 비움
  await page.evaluate(async () => { const T = OPS.ymd(Date.now()), id = 'annex-1002', cur = JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}')[T + '__' + id] || null; await OPS.Svc.ext(T, id, cur, { name: '프론트QA', uid: '', role: 'FO' }, true); });
  await sendFromRoom(page, 'annex-1002', '체크인 전날'); s = await sheet(page);
  rec('D1 연장 객실: 체크아웃 비워 두고 직접 입력 안내 · 복사 꺼짐', s.cin && !s.cout && /연장/.test(s.note) && s.dis && /체크아웃/.test(s.why), `${s.cin}~${s.cout || '(빈칸)'} · "${(s.note.match(/[^.]*연장[^.]*\./) || [''])[0].slice(0, 50)}"`);
  await closeDlg(page);
  // D2 룸체인지: 처리 대기에서 annex-1004 → main-213 등록(새 객실 칸 저장) → main-213에서 열면 기존 객실 기간 제안 + 날짜 확인 필요
  await go(page, 'work');
  await page.evaluate(() => { const d = document.querySelector('details[data-fold="tools"]'); if (d) d.open = true; }); await page.waitForTimeout(200);
  const multi = await page.locator('#rcFromB').count();
  if (multi) { await page.selectOption('#rcFromB', 'annex'); await page.selectOption('#rcToB', 'main'); }
  await page.fill('#rcFromNo', '1004'); await page.fill('#rcToNo', '213'); await page.selectOption('#rcWhy', 'retouch');   // 399: 키핑 업무가 생기는 사유(리터치)만 새 객실 칸을 남김
  await page.click('[data-rc="save"]'); await page.waitForTimeout(500);
  const rcw = await page.evaluate(() => { const d = document.getElementById('warnDlg'); return d && d.open ? d.innerText.replace(/\s+/g, ' ') : ''; });   // 결정 600: 타입이 다르거나 모르면 등록 전에 한 번 묻는다
  rec('D2 같은 타입인지 모르는 방으로 룸체인지 → 경고 뒤 [그래도 등록]', /같은 타입인지 모릅니다/.test(rcw), rcw.slice(0, 160));
  if (rcw) { await page.click('#warnDlg [data-warn="1"]'); await page.waitForTimeout(500); }
  const task = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:tasks') || '{}')).find(t => /^룸체인지 /.test(t.title)));
  rec('D2 룸체인지 등록에 새 객실 칸 저장', !!task && task.roomId === 'annex-1004' && task.toRoomId === 'main-213' && task.toRoom === '213', task ? `${task.roomId} → ${task.toRoomId}(${task.toRoom})` : '업무 없음');
  const span1004 = await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('opsFrame:v1:stayIndex')).main.rooms['annex-1004']; return r; });
  await sendFromRoom(page, 'main-213', '체크인 전날'); s = await sheet(page);
  const want = (span1004 || []).find(x => x.length === 2 && x[0] <= '2026-12-02' && '2026-12-02' <= x[1]) || [];
  const disBefore = s.dis;
  await page.fill('#tpS_예약자명', NAME); await page.fill('#tpS_도어락', DOOR); await page.waitForTimeout(100);
  const s2 = await sheet(page);
  await page.check('#tpOk'); await page.waitForTimeout(100);
  const s3 = await sheet(page);
  rec('D3 룸체인지 새 객실: 기존 객실 기간 제안 + "날짜 확인함" 전 복사 꺼짐', disBefore && s.okBox && /옮겨 온/.test(s.note) && s.cin === want[0] && s2.dis && /날짜 확인함/.test(s2.why) && !s3.dis, `${s.cin}~${s.cout} (1004호 기간 ${want.join('~')}) · 확인 전 ${s2.dis ? '꺼짐' : '켜짐'} → 확인 후 ${s3.dis ? '꺼짐' : '켜짐'}`);
  await closeDlg(page);
  await sendFromRoom(page, 'annex-1004', '체크인 전날'); s = await sheet(page);
  rec('D4 룸체인지 기존 객실: 경고 + 날짜 확인 필요', /룸체인지/.test(s.note) && s.okBox, `"${s.note.slice(0, 60)}"`);
  await closeDlg(page);
  // D5 기간 없음
  await sendFromRoom(page, 'main-1611', '체크인 전날'); s = await sheet(page);
  rec('D5 숙박 기간 없는 객실: 날짜 비움 + 직접 입력 안내', !s.cin && !s.cout && /기간이 없습니다/.test(s.note) && s.dis, `${s.cin || '(빈칸)'}~${s.cout || '(빈칸)'}`);
  await closeDlg(page);
  // D6 예약표 지연(07:30 예약표 → 14:00)
  await page.clock.fastForward('04:00:00'); await page.waitForTimeout(300);
  await sendFromRoom(page, 'annex-1005', '체크인 전날'); s = await sheet(page);
  rec('D6 예약표 6시간 넘음: 경고 + 날짜 확인 필요', /시간 전 것입니다/.test(s.note) && s.okBox, `"${(s.note.match(/예약표가[^.]*\./) || [''])[0].slice(0, 50)}"`);
  await closeDlg(page);
  errs.push(...log.filter(x => /pageerror/.test(x)));

  // ---------- B. 권한: 직원 강제 저장 · 관리 부서장 · 프론트 부서장 고치기 · 동시 수정 ----------
  const forced = await page.evaluate(async () => { try { await OPS.Store.set('tpl', 'x_forced', { title: '몰래', body: { all: { ko: 'x' } }, edits: [] }); return 'saved'; } catch (e) { return 'blocked: ' + e.message; } });
  rec('B4 프론트 직원이 억지로 저장해도 서버 규칙(검사기)에 막힘', /^blocked/.test(forced), forced.slice(0, 70));
  await switchTo(page, 'mg', { head: true, owner: false, dept: 'MG', allowed: ['MG'], name: '관리부서장', uid: 'u-mgh' });
  await go(page, 'tpl'); await page.waitForTimeout(200);
  const mgh = await page.locator('[data-tpa="new"]').count();
  await pickTpl(page, '와이파이'); await page.waitForTimeout(250);
  const mghEdit = await page.locator('#tpSheet [data-tpa="edit"]').count();
  await closeDlg(page);
  rec('B5 관리 부서장(OWNER 아님): 보기·복사만, 고치기 없음', mgh === 0 && mghEdit === 0, `새 템플릿 ${mgh} · 고치기 ${mghEdit}`);
  await switchTo(page, 'fo', { head: true, owner: false, dept: 'FO', allowed: ['FO'], name: '프론트부서장', uid: 'u-foh' });
  await go(page, 'tpl'); await page.waitForTimeout(200);
  await pickTpl(page, '와이파이'); await page.waitForTimeout(250);
  await page.click('#tpSheet [data-tpa="edit"]'); await page.waitForTimeout(250);
  await page.fill('[data-teb="all"][data-tel="ko"]', '와이파이 이름과 비밀번호는 객실 안내문에 있습니다.');
  await page.click('[data-tpa="esave"]'); await page.waitForTimeout(400);
  let w = Object.values(await tpls(page)).find(x => x.title === '와이파이');
  const e1 = w && w.edits.length, by1 = w && w.by;
  // 동시 수정: 창을 연 뒤 다른 사람이 먼저 고침 → 내 저장은 막히고 안내
  await pickTpl(page, '와이파이'); await page.waitForTimeout(250);
  await page.click('#tpSheet [data-tpa="edit"]'); await page.waitForTimeout(250);
  await page.evaluate(async id => { window.__guardRole = 'MG'; try { await OPS.Store.mergeIf('tpl', id, { title: '와이파이', at: Date.now() + 5 }, {}); } finally { window.__guardRole = ''; } }, w.id);
  await page.fill('[data-teb="all"][data-tel="ko"]', '늦게 고친 글');
  await page.click('[data-tpa="esave"]'); await page.waitForTimeout(400);
  const conf = await page.locator('#teMsg').innerText().catch(() => '');
  w = Object.values(await tpls(page)).find(x => x.title === '와이파이');
  rec('B6 프론트 부서장 고치기(이력 남음) · 동시 수정이면 나중 사람에게 안내', e1 === 1 && by1 === '프론트부서장' && /먼저 고쳤습니다/.test(conf) && w.body.all.ko !== '늦게 고친 글', `이력 ${e1}건 · 고친 사람 ${by1} · "${conf.slice(0, 30)}"`);
  await closeDlg(page);
  // 되돌리기(이력 → 칸에 넣기)
  await pickTpl(page, '와이파이'); await page.waitForTimeout(250);
  await page.click('#tpSheet [data-tpa="edit"]'); await page.waitForTimeout(250);
  await page.click('[data-tpa="ehist"][data-i="0"]'); await page.waitForTimeout(200);
  const back = await page.inputValue('[data-teb="all"][data-tel="ko"]');
  rec('B7 고친 이력으로 되돌리기(칸에 넣기)', back === '와이파이는 객실 안내문을 봐 주십시오.', `"${back}"`);
  await closeDlg(page);
  const delBtn = await (async () => { await pickTpl(page, '와이파이'); await page.waitForTimeout(200); await page.click('#tpSheet [data-tpa="edit"]'); await page.waitForTimeout(200); const n = await page.locator('[data-tpa="edel"]').count(); await closeDlg(page); return n; })();
  rec('B8 지우기는 SYSTEM OWNER만(프론트 부서장에게 버튼 없음)', delBtn === 0, `지우기 버튼 ${delBtn}`);

  // ---------- E. 가져오기 · 기존 문구 옮기기 · 휴대폰 ----------
  await switchTo(page, 'mg');
  await go(page, 'tpl');
  const J = { tpl: [{ id: 'loc', title: '위치 안내', cat: '예약 안내', body: { main: { ko: '본관은 {{본관 주소}}입니다.' }, annex: { ko: '신관은 1층 프런트 09시~24시' } } }, { id: 'parcel', title: '택배 안내', cat: '부가 서비스', body: { all: { ko: '택배는 프런트에서 받습니다.', zh: '快递请在前台领取。' } } }], tplVar: [{ key: '본관 주소', value: '(가짜 주소)', confirmed: false }] };
  const fs = require('fs'), jf = S + '/tpl-import.json'; fs.writeFileSync(jf, JSON.stringify(J));
  const imp = async () => { await page.click('[data-tpa="import"]'); await page.waitForTimeout(200); await page.setInputFiles('#tpImpFile', jf); await page.waitForTimeout(300); const t = await page.locator('#tpImpOut').innerText(); await page.click('[data-tpa="iput"]'); await page.waitForTimeout(500); const o = await page.locator('#tpImpOut').innerText(); await closeDlg(page); return [t, o]; };
  const [p1, o1] = await imp(), [, o2] = await imp();
  const T2 = await tpls(page);
  rec('E1 가져오기: 미리 보기(수·경고) → 넣기 · 검토 전 · 두 번 넣어도 중복 없음', /템플릿 2개/.test(p1) && /경고 \d/.test(p1) && /09시 운영시간/.test(p1) && /템플릿 2개 · 공통 값 1개/.test(o1) && /템플릿 0개 · 공통 값 0개/.test(o2) && T2['n_loc'] && T2['n_loc'].reviewed === false, `1회 "${o1.replace(/\s+/g, ' ').slice(0, 40)}" · 2회 "${o2.replace(/\s+/g, ' ').slice(0, 40)}"`);
  await page.click('[data-tpa="move"]'); await page.waitForTimeout(600);
  const T3 = await tpls(page), moved = Object.values(T3).filter(x => x.src === 'settings.tpl');
  const moveBtn = await page.locator('[data-tpa="move"]').count();
  rec('E2 기존 안내 문구 옮기기: 문의 답변으로 5개 · 기존 카드는 그대로 · 버튼 사라짐', moved.length === 5 && moved.every(x => x.cat === '문의 답변' && x.reviewed === false) && moveBtn === 0, `옮긴 것 ${moved.length}개 · 버튼 ${moveBtn}`);
  errs.push(...log.filter(x => /pageerror/.test(x)));
  await ctx.close();
  // 휴대폰: 자주 쓰는 템플릿이 첫 화면에 보이고, 빈칸 없는 템플릿은 템플릿 → 복사 2번
  {
    const mctx = await b.newContext({ ...devices['iPhone 13'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    await clipInit(mctx);
    const seed = JSON.parse(require('fs').readFileSync(S + '/data/seed.json', 'utf8'));
    await mctx.addInitScript(x => { try { ['FO','HK','FM','MG'].forEach(r => localStorage.setItem('opsFrameUi:guided:' + r, '1')); localStorage.getItem('opsFrameUi:bmode') || localStorage.setItem('opsFrameUi:bmode', 'grid'); } catch (e) {} for (const c in x) if (!localStorage.getItem('opsFrame:v1:' + c)) localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(x[c])); }, Object.assign({}, seed, { tpl: T3, tplVar: V }));
    const m = await open(b, { role: 'fo', mobile: true, time: '2026-12-02T10:00:00+09:00', keep: mctx });
    await m.page.waitForTimeout(600);
    await go(m.page, 'tpl');
    const pin = m.page.locator('.tpl-list.pins .tpi', { hasText: '와이파이' }).first();
    // 로컬 시험에는 "공유 DB 연결 안 됨" 안내(운영에는 없음)·근무 시작 안내가 위에 붙으므로, 템플릿 카드 맨 위에서 거리로 잰다(검색 칸 바로 아래)
    const top = await m.page.locator('.tpl-top').boundingBox(), pb = await m.page.locator('.tpl-list.pins .tpi').first().boundingBox(), gap = pb && top ? Math.round(pb.y - top.y) : 9999;
    const vis = await pin.isVisible() && gap < 200;
    await pin.click(); await m.page.waitForTimeout(300);
    const dis = await m.page.locator('#tpCopy').isDisabled();
    await m.page.click('#tpCopy'); await m.page.waitForTimeout(200);
    const c = await m.page.evaluate(() => window.__clip || '');
    rec('E3 휴대폰: 자주 쓰는 템플릿이 검색 칸 바로 아래 · 빈칸 없는 템플릿은 2번(템플릿 → 복사)', vis && !dis && /와이파이/.test(c), `카드 맨 위에서 ${gap}px · 복사 "${c.slice(0, 30)}"`);
    errs.push(...m.log.filter(x => /pageerror/.test(x)));
    await mctx.close();
  }
  // ---------- F. 자정 뒤 스스로 다시 열림(2026-12-03) ----------
  // 3분 넘게 손대지 않으면 보던 탭에서 바로 다시 시작한다. 템플릿 탭은 첫 그리기에서 받기(Store.watch)를 거는데,
  // 저장소 연결 전에 걸면 시작이 통째로 멈춘다(야간 기록·월정산에서 실제로 난 오류와 같은 꼴) → 연결된 뒤에 걸어야 한다
  {
    const until = async (page, read, ok, ms = 8000) => { const t0 = Date.now(); for (;;) { const v = await read(page); if (ok(v) || Date.now() - t0 > ms) return v; await page.waitForTimeout(50); } };
    const U = await open(b, { role: 'fo', time: '2026-12-02T23:58:00+09:00' }); const pg = U.page;
    await pg.evaluate(() => localStorage.setItem('opsFrame:v1:tpl', JSON.stringify({ tmid: { cat: '문의 답변', title: '자정시험 안내', body: { all: { ko: '자정시험 본문' } }, pin: 1, reviewed: true, at: 1 } })));
    await go(pg, 'tpl');
    const shown = p => p.evaluate(() => [...document.querySelectorAll('.tpl-list .tpi')].some(x => /자정시험/.test(x.textContent)));
    const before = await until(pg, shown, Boolean);
    await pg.evaluate(() => document.activeElement && document.activeElement.blur());
    const nav = pg.waitForEvent('load', { timeout: 10000 }).then(() => true).catch(() => false);
    await pg.clock.fastForward('00:06:00');   // 자정이 지나고 6분 동안 아무도 만지지 않음
    const reloaded = await nav;
    await until(pg, p => p.evaluate(() => ((document.getElementById('foot') || {}).textContent || '').trim()), Boolean);
    const after = await until(pg, shown, Boolean);
    const s = await pg.evaluate(() => ({ store: !!(window.OPS.Store && window.OPS.Store.backend), tab: !!document.querySelector('.tpl-top'), wait: /연결하는 중/.test(document.body.innerText), day: (document.getElementById('clockD') || {}).innerText || '' }));
    const bad = U.log.filter(l => /^(pageerror|error)/.test(l) && !/favicon|net::ERR/.test(l));
    rec('F1 자정 뒤 스스로 다시 열림: 템플릿 화면·목록이 그대로 뜸(저장소 연결됨 · 멈추지 않음 · 오류 없음)', before && reloaded && after && s.store && s.tab && !s.wait && /12\/3/.test(s.day) && !bad.length, JSON.stringify(Object.assign({ before, reloaded, after }, s)) + (bad.length ? ' · ' + bad.slice(0, 2).join(' | ') : ''));
    await U.ctx.close();
  }
  rec('오류 없음', !errs.length, errs.slice(0, 3).join(' | ') || '없음');
  await b.close();
  console.log(`결과: ${R.filter(Boolean).length}/${R.length}`);
  process.exit(R.every(Boolean) ? 0 : 1);
})();
