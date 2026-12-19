// 2026-12-07 영어 표시 1차(CLAUDE.md 3단계 단톡 ① — 업체 키핑 직원 · 시설 단순 화면 영어 표시)
//   처음부터 영어로 켠 기기에서 키핑 · 시설 일반 직원 단순 화면의 흐름을 끝까지 따라가며, 단계마다 화면 · 창 · 알림(토스트) · 단추 설명(aria · title)에
//   사전 밖 한글이 남지 않는지 본다. 사람이 쓴 글(업무 제목 · 메모)과 사람 이름은 data-noi18n 또는 아래 DATA 목록으로 뺀다.
//   ① 근무 동 고르기 → 근무 시작 창(이름이 번역되어 망가지지 않음) → 배정 대기 → 전체 방 보기
//   ② 배정이 나옴(새로 배정됨 카드) → 내 방 목록(우선 · 레이트 · 판매 중지 · 재실 요청 · 기다림) → 손님 있음 알림 → 청소 시작 · 끝 · 입실 가능 → 문제 알리기 · 분실물 · 도움 → 근무 끝
//   ③ 시설: 근무 시작 → 새 업무 확인 → 시작 → 완료 보고 창 → 보류 창 → 다시 시작 → 방 못 씀 창 → 문제 알리기 · 도움
//   이름 · 메모 · 업무 제목은 모두 지어낸 시험 값이다
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
// 사람이 넣은 값(번역하지 않는 것이 맞음): 시험 이름 · 업무 제목 · 메모 · 설정 값
const DATA = ['한시설', '오야간', '1207호 23시 도착 예정', '정재실', '오본관', '최두리', '이프론', '최시설', '옛기사', '문 앞에 두기', '검정 충전기', '밸브 조임', '에어컨 안 나옴', '전등 나감', '로비 문 삐걱', '변기 물 샘', '손님이 밤에 말함', '시험: 누수', '침대 옆 얼룩 확인'];
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(500); };
const login = (page, o, roster) => page.evaluate(([o, roster]) => {
  const list = roster.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: list }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;
}, [o, roster]).then(() => paint(page));
const closeDlg = page => page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); });
// 남은 한글: 단순 화면 · 열린 창 · 켜진 알림 · 배정 변경 카드. 글자와 단추 설명(aria-label · title · placeholder)을 모두 본다
const left = page => page.evaluate(DATA => {
  const out = [];
  for (const sel of ['#fsView', '#dlg[open]', '#opsToast.on', '#fsAsgChg']) {
    const e = document.querySelector(sel); if (!e) continue;
    const c = e.cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove());
    let t = c.textContent.replace(/\s+/g, ' ');
    const at = [...c.querySelectorAll('[aria-label],[title],[placeholder]')].flatMap(x => ['aria-label', 'title', 'placeholder'].map(a => x.getAttribute(a) || ''));
    // 이름이 번역돼 망가진 흔적: 한글 바로 옆에 붙은 번역 낱말(예: "최Engineering", "정In-house")
    // 글자 칸 하나 안에서만 본다(부서 표시 옆에 이름 칸이 붙어 있는 것은 망가진 것이 아님)
    const tw = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let raw = ''; for (let n; (n = tw.nextNode());) raw += n.nodeValue + '\n';
    (raw.match(/[가-힣](?:Engineering|Front|Housekeeping|Management|In-house|Check-out|Check-in|Stay-over|Vacant|Main|New wing)|(?:Engineering|Front|Housekeeping|In-house|Check-out|Check-in|Stay-over|Vacant)[가-힣]/g) || []).forEach(m => out.push(sel.replace(/\[open\]|\.on/, '') + ': 이름 망가짐 ' + m));
    for (let s of [t, ...at]) { DATA.forEach(d => { s = s.split(d).join(''); }); (s.match(/[가-힣][가-힣 ·]*/g) || []).forEach(m => out.push(sel.replace(/\[open\]|\.on/, '') + ': ' + m.trim())); }
  }
  return [...new Set(out)];
}, DATA);
const check = async (page, id) => { const L = await left(page); rec(id, L.length === 0, L.length ? '남은 한글: ' + L.slice(0, 6).join(' | ') : '한글 0'); };
const prep = (page, steps) => page.evaluate(async ([D, steps]) => {
  const S = window.OPS.Svc, who = { FO: { role: 'FO', name: '이프론', uid: 'u-f' }, HK: { role: 'HK', name: '오본관', uid: 'u-t1' } };
  const room = id => ({ no: id.split('-')[1], b: id.split('-')[0] });
  for (const [dept, fn, id, ...a] of steps) {
    window.__guardRole = dept;
    const cur = (await window.OPS.Store.get('roomSvc', D + '__' + id)) || null, w = who[dept];
    if (fn === 'checkout') await S.checkout(D, id, cur, w, room(id));
    else if (fn === 'asg') await S.setAsg(D, id, cur, w, a[0], a[1]);
    else if (fn === 'request') await S.request(D, id, cur, w, a[0]);
    else await S[fn](D, id, cur, w, ...a);
  }
  window.__guardRole = '';
}, [D, steps]);
const dlgText = page => page.evaluate(() => { const d = document.getElementById('dlg'); return d && d.open ? d.textContent.replace(/\s+/g, ' ').trim() : ''; });
const en = async page => { await page.evaluate(() => localStorage.setItem('opsFrameUi:lang', 'en')); await page.reload(); await page.waitForTimeout(700); };
(async () => {
  const b = await chromium.launch();
  { // ⑤ 사전 한 곳 한 이름(원칙 4 · 6): 같은 한국어가 사전에 두 번 있으면 먼저 적힌 것만 쓰이고 나머지는 죽은 줄이 된다 → 같은 상태가 두 이름이 되는 원인. 중복 키 0
    const src = await (await fetch('http://127.0.0.1:8765/js/i18n.js')).text();
    const a = src.indexOf('const PHRASES'), z = src.indexOf('const RULES'), keys = [...src.slice(a, z).matchAll(/\["((?:[^"\\]|\\.)*)",\s*"/g)].map(m => m[1]);
    const ex = src.indexOf('const EXACT'), exKeys = [...src.slice(ex, src.indexOf('};', ex)).matchAll(/"((?:[^"\\]|\\.)*)":/g)].map(m => m[1]);
    const dup = L => [...new Set(L.filter((k, i) => L.indexOf(k) !== i))];
    rec('⑤ 사전: 같은 한국어 키가 두 번 없음(한 낱말 = 영어 한 이름)', keys.length > 300 && !dup(keys).length && !dup(exKeys).length, `낱말 ${keys.length}개 · 중복 ${dup(keys).concat(dup(exKeys)).join(', ') || '0'}`);
  }
  { // ================= 키핑 일반 직원(업체 룸메이드) · 휴대폰 · 영어 =================
    const { page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
    await en(page);
    const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay)).sort(), stay: Object.keys(r).filter(k => r[k].stay === '연박').sort() }; }, D);
    const mo = info.out.filter(x => x.startsWith('main-')), ms = info.stay.filter(x => x.startsWith('main-'));
    const [A, B, C, E, F, G] = mo, S1 = ms[0], S2 = ms[1], S3 = ms[2];
    const ROSTER = [['u-t1', '오본관', 'HK'], ['u-c', '정재실', 'HK'], ['u-f', '이프론', 'FO']];
    await login(page, { uid: 'u-c', name: '정재실', title: '룸메이드', dept: 'HK', allowed: ['HK'] }, ROSTER); await page.waitForTimeout(500);
    const d0 = await dlgText(page);
    rec('① 로그인 직후 근무 시작 창이 뜸 · 이름이 번역되지 않고 그대로(정재실)', /정재실/.test(d0), d0.slice(0, 80) || '(창 없음)');
    await check(page, '① 근무 시작 창'); await closeDlg(page);
    rec('영어로 켜진 단순 화면(언어 단추 "한국어")', await page.evaluate(() => document.body.classList.contains('fsimple') && (document.querySelector('[data-fslang]') || {}).textContent.trim() === '한국어'), '');
    // 같은 상태 = 같은 이름(2026-12-07 Ops 판단): 한국어 상태 이름에 "키핑:"이 없고 프론트 · 키핑 화면이 같이 쓰므로 영어도 그대로
    const gs = await page.evaluate(() => OPS.I18n.tr('손님 아직 있음'));
    rec('상태 이름 "손님 아직 있음" = "Guest still in"(앞에 "HK:" 없음)', gs === 'Guest still in', gs);
    await check(page, '① 근무 동 고르기 화면');
    await page.locator('#fsView .fsduty [data-duty="start"][data-dutyb="main"]').click(); await page.waitForTimeout(800);
    await check(page, '① 본관 근무 시작 뒤(알림 · 이름 그대로)'); await closeDlg(page); await page.waitForTimeout(300);
    await check(page, '① 배정 대기');
    await page.locator('#fsView .fswait [data-fsall="1"]').click(); await page.waitForTimeout(400);
    await check(page, '① 전체 방 보기(안내 줄 · 닫기)');
    await prep(page, [['FO', 'checkout', A], ['FO', 'prio', B, '14:00'], ['FO', 'checkout', B], ['FO', 'late', C, '10:30'],
      ['FO', 'request', S1, { from: '11:00', to: '13:00', kinds: ['정비', '수건 교체'], memo: '문 앞에 두기' }], ['FO', 'request', S2, { from: '09:00', to: '10:00', kinds: ['수건 교체'], memo: '' }],
      ...[A, B, C, E, F, G, S1, S2, S3].map(id => ['HK', 'asg', id, '정재실', 'u-c'])]);
    await page.evaluate(async id => { window.__guardRole = 'FM'; await window.OPS.Store.set('ooo', id, { on: true, roomId: id, why: '시험: 누수', at: Date.now(), by: '시설', role: 'FM', log: [] }); window.__guardRole = ''; }, F);
    await paint(page); await page.waitForTimeout(300);
    await check(page, '② 배정이 나옴: 새로 배정됨 카드 · 내 방 목록(우선 · 레이트 · 판매 중지 · 재실 요청 · 퇴실 전)');
    await page.locator('#fsAsgChg [data-fsasgok]').click().catch(() => {}); await page.waitForTimeout(400);
    await page.locator(`[data-fsrow="${E}"] [data-svc="stillin"]`).click().catch(() => {}); await page.waitForTimeout(700);
    await check(page, '② 손님 아직 있음 알림 뒤(프론트 답 기다림 · 알림)');
    await closeDlg(page);
    for (const step of ['청소 시작', '청소 끝', '입실 가능']) {
      await page.locator(`[data-fsrow="${A}"] .fsgo`).click().catch(() => {}); await page.waitForTimeout(800);
      await check(page, `② ${step} 단계 뒤(알림 · 창 · 목록)`); await closeDlg(page); await page.waitForTimeout(200);
    }
    await page.locator(`[data-fsrow="${S2}"] .fsgo`).click().catch(() => {}); await page.waitForTimeout(800);
    await check(page, '② 재실 요청(수건만) 1번 뒤'); await closeDlg(page);
    await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
    await check(page, '② 문제 알리기 창');
    await page.locator('[data-fssend="elec"]').click(); await page.waitForTimeout(800);
    await check(page, '② 고장 알림 보낸 뒤'); await closeDlg(page);
    await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(300); await page.locator('#fsMemo').fill('검정 충전기'); await page.locator('[data-fssend="lost"]').click(); await page.waitForTimeout(800);
    await check(page, '② 분실물 기록 뒤(보관 장소 안내)'); await closeDlg(page);
    await page.locator('[data-fsopen="help"]').click(); await page.waitForTimeout(400);
    await check(page, '② 도움 창');
    await page.locator('[data-fssend="linen"]').click(); await page.waitForTimeout(800);
    await check(page, '② 도움(린넨 부족) 보낸 뒤'); await closeDlg(page);
    await page.locator('#fsView [data-duty="end"]').click(); await page.waitForTimeout(800);
    await check(page, '② 근무 끝 뒤');
    rec('키핑: 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ').slice(0, 160));
  }
  { // ================= 시설 일반 직원 · 휴대폰 · 영어 =================
    const { page, log } = await open(b, { role: 'fm', mobile: true, time: D + 'T10:00:00+09:00' });
    await en(page);
    const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}, ids = Object.keys(r).sort(); return { inn: ids.find(k => k.startsWith('main-') && /입실/.test(r[k].stay)), stay: ids.find(k => k.startsWith('main-') && r[k].stay === '연박'), ann: ids.find(k => k.startsWith('annex-') && /입실/.test(r[k].stay)) }; }, D);
    await page.evaluate(async ([A, S1, U]) => {
      const C = window.OPS.Core, fo = { role: 'FO', name: '이프론', uid: 'u-f' }, fm = { role: 'FM', name: '옛기사', uid: 'u-o' };
      const rm = id => ({ room: id.split('-')[1], building: id.split('-')[0], roomId: id });
      window.__guardRole = 'FM';
      for (const n of [1, 2]) { const t = await C.createTask(Object.assign({ kind: 'repair', title: '에어컨 안 나옴', category: '냉방/난방', toDept: 'FM' }, rm(S1)), fm); window.__guardRole = 'MG'; await window.OPS.Store.update('tasks', t.id, { status: '완료', doneAt: Date.now() }); window.__guardRole = 'FM'; }
      window.__guardRole = 'FO';
      await C.createTask(Object.assign({ kind: 'repair', title: '에어컨 안 나옴', category: '냉방/난방', priority: '일반', toDept: 'FM' }, rm(S1)), fo);
      await C.createTask(Object.assign({ kind: 'repair', title: '전등 나감', category: '전기/조명', priority: '일반', toDept: 'FM' }, rm(A)), fo);
      await C.createTask({ kind: 'repair', title: '로비 문 삐걱', category: '기타', priority: '일반', toDept: 'FM' }, fo);
      await C.createTask(Object.assign({ kind: 'repair', title: '변기 물 샘', detail: '손님이 밤에 말함', category: '수도/배관', priority: '긴급', toDept: 'FM' }, rm(S1)), fo);
      await C.createTask(Object.assign({ kind: 'pwchange', title: '비번 변경 (비밀번호 제공 객실 퇴실)', toDept: 'FM' }, rm(U)), fo);
      window.__guardRole = '';
    }, [info.inn, info.stay, info.ann]);
    await login(page, { uid: 'u-m', name: '최시설', title: '시설 기사', dept: 'FM', allowed: ['FM'] }, []); await page.waitForTimeout(500);
    const d1 = await dlgText(page);
    rec('③ 시설: 로그인 직후 근무 시작 창 · 이름이 번역되지 않음(최시설 → "최Engineering"이 되지 않음)', /최시설/.test(d1) && !/최Engineering/.test(d1), d1.slice(0, 80) || '(창 없음)');
    await check(page, '③ 시설: 근무 시작 창'); await closeDlg(page);
    await check(page, '③ 시설: 근무 시작 전 화면');
    await page.locator('.fsduty [data-duty="start"]').first().click(); await page.waitForTimeout(800);
    const tz = await page.evaluate(() => { const a = document.getElementById('opsToast'); return a ? a.textContent.replace(/\s+/g, ' ').trim() : ''; });
    rec('③ 시설: 근무 시작 알림의 이름이 그대로(최시설)', /최시설/.test(tz) && !/최Engineering/.test(tz), tz.slice(0, 60) || '(알림 없음)');
    await check(page, '③ 시설: 근무 시작 뒤'); await closeDlg(page); await page.waitForTimeout(300);
    await check(page, '③ 시설: 업무 목록(새 업무 · 긴급 · 오늘 입실 · 30일 반복 · 비번 변경)');
    await page.locator('[data-fsack]').click().catch(() => {}); await page.waitForTimeout(800);
    const rowBtn = (title, sel) => page.locator('.fsrow', { hasText: title }).locator(sel).first();
    await rowBtn('변기 물 샘', '[data-fmact="start"]').click(); await page.waitForTimeout(700);
    await check(page, '③ 시설: 시작 뒤');
    await rowBtn('변기 물 샘', '[data-fmopen="done"]').click(); await page.waitForTimeout(500);
    await check(page, '③ 시설: 완료 보고 창');
    await page.locator('#fsMemo').fill('밸브 조임'); await page.locator('[data-fmpick="done"][data-code="swap"]').click(); await page.waitForTimeout(800);
    await check(page, '③ 시설: 완료 보고 뒤(확인 기다림)'); await closeDlg(page);
    await rowBtn('에어컨 안 나옴', '[data-fmopen="hold"]').click(); await page.waitForTimeout(500);
    await check(page, '③ 시설: 보류 창');
    await page.locator('[data-fmpick="hold"][data-code="part"]').click(); await page.waitForTimeout(800);
    await check(page, '③ 시설: 보류 뒤'); await closeDlg(page);
    await rowBtn('에어컨 안 나옴', '[data-fmact="start"]').click(); await page.waitForTimeout(700);
    await check(page, '③ 시설: 다시 시작 뒤');
    await rowBtn('에어컨 안 나옴', '[data-fmopen="ooo"]').click(); await page.waitForTimeout(500);
    await check(page, '③ 시설: 방 못 씀 창');
    await page.locator('#dlg [data-fmpick="ooo"][data-code="on"]').click(); await page.waitForTimeout(900);
    await check(page, '③ 시설: 판매 중지 뒤'); await closeDlg(page);
    await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
    await check(page, '③ 시설: 문제 알리기 창'); await closeDlg(page);
    await page.locator('[data-fsopen="help"]').click(); await page.waitForTimeout(400);
    await check(page, '③ 시설: 도움 창'); await closeDlg(page);
    rec('시설: 화면 오류 없음', !log.some(x => /pageerror/.test(x)), log.filter(x => /pageerror/.test(x)).join(' | ').slice(0, 160));
  }
  { // ================= ④ 인수인계(전체 화면 키핑 직원 — 하우스맨 · 저녁 불출 담당): 보냄 창 · 받기 창 · 기록의 이름이 번역되지 않음 =================
    //   단순 화면 직원은 받기 창을 쓰지 않는다(hvPending). 이름은 사전 낱말이 든 지어낸 이름(한시설 → "시설"이 Engineering으로 바뀌면 드러남)
    const URL = 'http://127.0.0.1:8765/local.html';
    const r0 = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' }); const ctx = r0.ctx;
    await r0.page.evaluate(async () => { window.__guardRole = 'FO'; try { await OPS.Core.createTask({ kind: 'request', title: '로비 문 삐걱', room: '', building: '', toDept: 'HK', priority: '일반' }, { name: '이프론', uid: 'u-f', role: 'FO' }); } finally { window.__guardRole = ''; } });
    await r0.page.close();
    const tab = async (time, me) => { const p = await ctx.newPage(); await p.clock.install({ time: new Date(`${D}T${time}:00+09:00`) });
      await p.addInitScript(me => { localStorage.setItem('opsFrameUi:dutyAskTest', '1'); localStorage.setItem('opsFrameUi:dutyMe:HK', me); localStorage.setItem('opsFrameUi:staffTest', '1'); localStorage.setItem('opsFrameUi:lang', 'en'); }, me);
      const log = []; p.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 200))); p.on('dialog', d => d.accept());
      await p.goto(URL + '#hk'); await p.waitForTimeout(900);
      const k = p.locator('#lock button:visible', { hasText: /Housekeeping|키핑/ }).first(); if (await k.count()) { await k.click(); await p.waitForTimeout(700); }
      p.__log = log; return p; };
    const start = async p => { const x = p.locator('#dlg [data-duty="start"]').first(); if (await x.count()) { await x.click(); await p.waitForTimeout(800); } };
    const p = await tab('17:50', '한시설'); await start(p); await closeDlg(p);
    if (!(await p.locator('#sideDuty [data-duty="end"]').isVisible().catch(() => false))) { await p.click('#menuBtn:visible, #rail .rmenu:visible'); await p.waitForTimeout(450); }
    await p.locator('#sideDuty [data-duty="end"]').click(); await p.waitForTimeout(600);
    await check(p, '④ 인수인계 창(보냄)');
    await p.locator('[data-hvwhy]').first().click().catch(() => {}); await p.fill('#hvMemo', '1207호 23시 도착 예정'); await p.click('#hvForm button[type=submit]'); await p.waitForTimeout(800);
    await check(p, '④ 인수인계하고 근무 끝 뒤(알림)');
    const sent = p.__log.filter(x => /pageerror/.test(x)); await p.close();
    const q = await tab('22:10', '오야간'); await start(q);
    const d2 = await dlgText(q);
    rec('④ 받기 창이 뜸 · 직원이 쓴 메모는 번역하지 않고 그대로("1207호 23시 도착 예정" — 호수 · 시각이 바뀌면 뜻이 달라짐)', /Receive handover/.test(d2) && /1207호 23시 도착 예정/.test(d2), d2.slice(0, 120) || '(창 없음)');
    await check(q, '④ 받기 창');
    await q.locator('#dlg [data-handoff]').click().catch(() => {}); await q.waitForTimeout(800);
    await check(q, '④ 받은 뒤(알림)');
    rec('인수인계: 화면 오류 없음', !sent.length && !q.__log.some(x => /pageerror/.test(x)), sent.concat(q.__log).join(' | ').slice(0, 160));
  }
  await b.close();
  console.log(R.every(Boolean) ? 'ALL PASS' : 'SOME FAIL');
  process.exit(R.every(Boolean) ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
