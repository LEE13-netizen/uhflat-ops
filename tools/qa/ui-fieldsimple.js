// 2026-12-06 3단계 ② 키핑 일반 직원(룸메이드) 단순 화면 (docs/현장직원-단순화면-설계.md 3 · 4 · 6장, js/app.js fieldSimple · fsView)
//   ① 누가 단순 화면을 쓰나: 키핑 일반 직원만(부서장 · 책임 매니저 · 하우스맨 · 프론트는 전체 화면) · 시험판 깃발(fieldSimpleTest)
//   ② 근무 동을 고르기 전에는 방이 나오지 않음(2026-12-07) → 고른 동의 내 방만 · 담당이 없으면 "배정 대기" · 순서(우선 → 당일 입실 → 재실 시간순 → 기다림 → 접은 끝난 방)
//   ③ 큰 단추 1개로 다음 단계(시작 → 끝 → 입실 가능, 재실 1번) · 시작 · 끝이 새 내용 확인도 남김 · 새 내용 카드 OK
//   ④ 들어가지 마세요: 레이트 시각 전 · 프론트 답 기다림 · 판매 중지는 단추를 막음(시각이 지나면 저절로 풀림)
//   ⑤ 문제 알리기 2번(시설 수리 업무 · 분실물 기록) · 도움(같은 부서 업무, 부서장에게 확인 필요로)
//   ⑥ 영문 화면에 한글이 남지 않음(사람이 쓴 글 · 이름 제외) · 360px에서 넘치지 않음 · 단추 48px 이상
//   서버 규칙은 바꾸지 않았다. 계정 표(profiles)는 시험 안에서 대역으로. 이름은 지어낸 것
const { open, chromium } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${note}`); };
const D = '2026-12-02';
const ROSTER = [['u-t1', '오본관', 'HK'], ['u-c', '박하나', 'HK'], ['u-d', '최두리', 'HK'], ['u-f', '이프론', 'FO']];
const login = (page, o) => page.evaluate(([o, ROSTER]) => {
  const roster = ROSTER.map(([user_id, name, code]) => ({ user_id, name, active: true, departments: { code } }));
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: roster }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS.SB = { from: () => q };
  window.OPS.Auth = Object.assign({ kind: 'personal', dept: 'HK', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['HK'], lock() { window.__locked = true; } }, o);
  const n = document.getElementById('myName'); if (n) n.value = o.name;   // 실제 로그인은 작성자 이름 칸을 계정 이름으로 채운다
}, [o, ROSTER]).then(() => paint(page));
const noDlg = async page => { await page.waitForTimeout(450); await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(200); };
// 다시 그리기: 저장소가 바뀌면 화면이 다시 그려진다(다른 기기의 변경이 들어온 것과 같은 길) — 쓰지 않는 칸 하나를 건드린다
const paint = async page => { await page.evaluate(async () => { const g = window.__guardRole; window.__guardRole = 'MG'; await window.OPS.Store.set('ooo', 'zz-0', { on: false, roomId: 'zz-0', at: Date.now() }); window.__guardRole = g || ''; }); await page.waitForTimeout(500); };
const svcDoc = (page, id) => page.evaluate(([D, id]) => (JSON.parse(localStorage.getItem('opsFrame:v1:roomSvc') || '{}'))[D + '__' + id] || null, [D, id]);
const col = (page, c) => page.evaluate(c => Object.values(JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}')), c);
const toastT = page => page.evaluate(() => { const a = document.getElementById('opsToast'); return a && /\bon\b/.test(a.className) ? a.textContent.replace(/\s+/g, ' ').trim() : ''; });
const view = page => page.evaluate(() => {
  const v = document.getElementById('fsView');
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  return { fs: document.body.classList.contains('fsimple'), has: !!v, menu: vis(document.getElementById('menuBtn')) || (!!document.getElementById('rail') && vis(document.getElementById('rail')))   /* 2026-12-19 결정 367: PC는 왼쪽 메뉴 줄이 메뉴 */, head: vis(document.querySelector('body>header')),
    rows: v ? [...v.querySelectorAll('.fsrow')].map(r => ({ id: r.dataset.fsrow, cls: r.className, t: r.innerText.replace(/\s+/g, ' ').trim(), go: (r.querySelector('.fsgo') || {}).textContent || '', act: (r.querySelector('.fsgo') || { dataset: {} }).dataset.svc || '', still: !!r.querySelector('[data-svc="stillin"]'), h: Math.round(r.getBoundingClientRect().height) })) : [],
    txt: v ? v.innerText.replace(/\s+/g, ' ').trim() : '', fold: v && v.querySelector('.fsfold') ? v.querySelector('.fsfold').textContent.replace(/\s+/g, ' ').trim() : '' };
});
// 준비: 프론트 · 부서장이 넣는 값은 그 부서 이름으로(서버 규칙 흉내 guard-shim)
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
(async () => {
  const b = await chromium.launch();
  { // ================= 룸메이드(일반 직원) · 휴대폰 =================
    const { ctx, page, log } = await open(b, { role: 'hk', mobile: true, time: D + 'T10:00:00+09:00' });
    const info = await page.evaluate(D => { const r = (JSON.parse(localStorage.getItem('opsFrame:v1:roomDays') || '{}')[D] || {}).rooms || {}; return { out: Object.keys(r).filter(k => /퇴실/.test(r[k].stay)).sort(), stay: Object.keys(r).filter(k => r[k].stay === '연박').sort() }; }, D);
    const mo = info.out.filter(x => x.startsWith('main-')), ao = info.out.filter(x => x.startsWith('annex-')), ms = info.stay.filter(x => x.startsWith('main-'));
    const no = id => id.split('-')[1];
    const [A, B, C, E, F, G] = mo, AN = ao[0], S1 = ms[0], S2 = ms[1], S3 = ms[2], OTHER = mo[6];   // 2026-12-07 G도 본관(근무 동) · AN = 신관(다른 동에 잘못 배정된 방)
    await login(page, { uid: 'u-c', name: '박하나', title: '룸메이드' }); await noDlg(page);
    // ---- 담당이 없을 때
    let v = await view(page);
    rec('키핑 일반 직원(룸메이드): 단순 화면 — 머리줄 · 메뉴 단추가 보이지 않음', v.fs && v.has && !v.menu && !v.head, `fsimple=${v.fs} 메뉴=${v.menu} 머리=${v.head}`);
    // 2026-12-07 키핑은 본관 · 신관 가운데 하나를 골라야만 방이 나온다(대표 12-07 · Ops 전달)
    const pk = await page.evaluate(() => ({ b: [...document.querySelectorAll('#fsView .fsduty [data-duty="start"][data-dutyb]')].map(e => e.dataset.dutyb).join(','), h: Math.round(Math.min(...[...document.querySelectorAll('#fsView .fsduty button')].map(e => e.getBoundingClientRect().height))) }));
    rec('근무 동을 고르기 전: 방 줄 0 · "근무 동을 골라 주세요" · [본관 근무 시작] [신관 근무 시작](44px 이상) · [전체 방 보기] 없음', v.rows.length === 0 && /근무 동을 골라 주세요/.test(v.txt) && !/배정 대기/.test(v.txt) && pk.b === 'main,annex' && pk.h >= 44 && !(await page.locator('#fsView [data-fsall]').count()), `${v.txt.slice(0, 70)} · 단추 ${pk.b} ${pk.h}px`);
    await page.locator('#fsView .fsduty [data-duty="start"][data-dutyb="main"]').click(); await page.waitForTimeout(800); await noDlg(page); v = await view(page);
    // 2026-12-07 배정이 없는 날(대표 답 12-06 · Ops 전달): "배정 대기" + [전체 방 보기] — 누르면 근무 동(본관)의 오늘 방 전체, [닫기]로 돌아감, 배정이 오면 저절로 내 방만
    const wall = page.locator('#fsView .fswait [data-fsall="1"]');
    const wb = await wall.count() ? await wall.evaluate(e => { const r = e.getBoundingClientRect(); return { h: Math.round(r.height), t: e.textContent.trim(), one: getComputedStyle(e).whiteSpace === 'nowrap' }; }) : {};
    rec('담당이 하나도 없으면 "배정 대기" + [전체 방 보기] 단추(방 줄 0 · 56px · 한 줄)', v.rows.length === 0 && /배정 대기/.test(v.txt) && /부서장 배정 전입니다/.test(v.txt) && wb.t === '전체 방 보기' && wb.h >= 56 && wb.one && !(await page.locator('#fsView [data-hkmine]').count()), v.txt.slice(0, 80) + ' · ' + JSON.stringify(wb));
    await wall.click(); await page.waitForTimeout(400); v = await view(page);
    const allIds = v.rows.map(r => r.id), bar = await page.evaluate(() => { const b = document.querySelector('#fsView .fsallbar'); return b ? { t: b.textContent.replace(/\s+/g, ' ').trim(), h: Math.round(b.querySelector('button').getBoundingClientRect().height), tags: document.querySelectorAll('#fsView .fsrow .fsbd').length, news: !!document.querySelector('#fsView .fsnews'), over: document.documentElement.scrollWidth - innerWidth } : null; });
    rec('[전체 방 보기] 1번 → 근무 동(본관)의 오늘 방 전체(신관 방 0) + 안내 줄 "배정 대기 · 본관 전체 방입니다" + [닫기] 44px', allIds.length >= mo.length && allIds.every(x => x.startsWith('main-')) && bar && /배정 대기 · 본관 전체 방입니다/.test(bar.t) && bar.h >= 44 && bar.tags === 0 && !bar.news && bar.over <= 0, `${allIds.length}줄 · ${bar ? bar.t : '안내 줄 없음'}`);
    await page.reload(); await page.waitForTimeout(700); await login(page, { uid: 'u-c', name: '박하나', title: '룸메이드' }); await noDlg(page); v = await view(page);
    rec('새로고침해도 전체 보기 유지(이번 접속 · 오늘)', v.rows.length === allIds.length && !!(await page.locator('#fsView .fsallbar').count()), `${v.rows.length}줄`);
    await page.click('#fsView .fsallbar [data-fsall="0"]'); await page.waitForTimeout(300); v = await view(page);
    rec('[닫기] → 다시 "배정 대기"(방 줄 0)', v.rows.length === 0 && /배정 대기/.test(v.txt) && !!(await wall.count()), v.txt.slice(0, 50));
    await wall.click(); await page.waitForTimeout(300);   // 켜 둔 채 배정을 받는다 → 아래 "내 담당 방만"이 그대로 통과해야 한다
    rec('날짜 · 동 바꾸는 단추가 없음(오늘 일만)', !(await page.locator('#fsView [data-rdate], #fsView [data-svcb]').count()), '');
    // ---- 방 준비: A 퇴실 완료(당일 입실) · B 우선 14:00 + 퇴실 완료 · C 레이트 10:30 · E 퇴실 전 · F 판매 중지 · G 퇴실 전 · AN 신관(다른 동) 배정 · S1 재실 11~13(정비+수건, 메모) · S2 재실 09~10(수건만) · S3 요청 없음
    await prep(page, [['FO', 'checkout', A], ['FO', 'prio', B, '14:00'], ['FO', 'checkout', B], ['FO', 'late', C, '10:30'],
      ['FO', 'request', S1, { from: '11:00', to: '13:00', kinds: ['정비', '수건 교체'], memo: '문 앞에 두기' }], ['FO', 'request', S2, { from: '09:00', to: '10:00', kinds: ['수건 교체'], memo: '' }],
      ...[A, B, C, E, F, G, S1, S2, S3, AN].map(id => ['HK', 'asg', id, '박하나', 'u-c']), ['HK', 'asg', OTHER, '최두리', 'u-d'], ['FO', 'checkout', OTHER]]);
    await page.evaluate(async id => { window.__guardRole = 'FM'; await window.OPS.Store.set('ooo', id, { on: true, roomId: id, why: '시험: 누수', at: Date.now(), by: '시설', role: 'FM', log: [{ at: Date.now(), by: '시설', role: 'FM', act: '판매 중지 지정', why: '시험: 누수' }] }); window.__guardRole = ''; }, F);
    await paint(page); await noDlg(page);
    // ---- 배정 변경 표시(2026-12-07): 배정 전에 화면을 열어 둔 사람은 배정이 나오는 순간 "새로 배정됨 n실" 카드 1번 → OK 1번이면 사라진다(자세한 것은 ui-asgboard ⑩)
    const ac0 = await page.evaluate(() => { const c = document.getElementById('fsAsgChg'); return { t: c ? c.textContent.replace(/\s+/g, ' ').trim() : '', n: document.querySelectorAll('#fsView .fsrow.asgnew').length, rows: document.querySelectorAll('#fsView .fsrow').length }; });
    await page.locator('#fsAsgChg [data-fsasgok]').click().catch(() => {}); await page.waitForTimeout(400);
    const ac1 = await page.evaluate(() => ({ c: !!document.getElementById('fsAsgChg'), n: document.querySelectorAll('#fsView .fsrow.asgnew').length }));
    rec('배정 전에 열어 둔 화면: 배정이 나오면 "새로 배정됨 9실" 카드(근무 동의 내 방만 셈) + 보이는 줄마다 표시 → OK 1번이면 모두 사라짐', /새로 배정됨 9실/.test(ac0.t) && ac0.n === ac0.rows && ac0.rows === 8 && !ac1.c && ac1.n === 0, `"${ac0.t}" · 표시 ${ac0.n}/${ac0.rows}줄 → OK 뒤 카드 ${ac1.c} · 표시 ${ac1.n}`);
    v = await view(page);
    const ids = v.rows.map(r => r.id), row = id => v.rows.find(r => r.id === id) || { cls: '', t: '', go: '', act: '' };
    // 2026-12-17: 내 방 아래 [전체 방 보기](data-fsall="2", 담당 없는 방 맡기 — 결정 181 · 200)는 남는다. 배정 전 전체 보기(안내 줄 · data-fsall="1")만 사라짐
    rec('전체 보기를 켠 채 배정을 받으면 저절로 내 방만(안내 줄 · 배정 전 전체 단추 없음)', !(await page.locator('#fsView .fsallbar, #fsView [data-fsall="1"], #fsView [data-fsall="0"]').count()) && ids.length === 8, `${ids.length}줄`);
    rec('내 담당 방만 보임(다른 사람 방 없음) · 근무 동(본관)만 — 신관에 배정된 방은 줄에 없고 "다른 동에 내 담당 방이 있습니다 1" 알림', ids.includes(A) && ids.includes(G) && !ids.includes(OTHER) && !ids.includes(AN) && ids.every(x => x.startsWith('main-')) && ids.length === 8 && /다른 동에 내 담당 방이 있습니다 1/.test(v.txt), `${ids.length}줄 ${ids.map(no).join(',')}`);
    rec('순서: 우선(14:00) → 당일 입실 퇴실 → 재실 시간순(09시 → 11시) → 기다림', ids.indexOf(B) === 0 && ids.indexOf(A) === 1 && ids.indexOf(S2) < ids.indexOf(S1) && ids.indexOf(S1) < ids.indexOf(E) && ids.indexOf(S1) < ids.indexOf(C), ids.map(no).join(' → '));
    rec('줄 = 큰 호수 + 청소 종류 꼬리표 + 시각 하나 + 큰 단추 1개', /퇴실 청소/.test(row(B).t) && /14:00 입실 우선/.test(row(B).t) && /시작/.test(row(B).go) && /재실청소/.test(row(S1).t) && /11:00~13:00/.test(row(S1).t) && /청소 완료/.test(row(S1).go), `${row(B).t} / ${row(S1).t}`);
    rec('수건만 요청은 청소 종류 대신 요청 종류(수건 교체) · 사람이 쓴 메모는 그대로', /수건 교체/.test(row(S2).t) && !/재실청소/.test(row(S2).t) && /문 앞에 두기/.test(row(S1).t), `${row(S2).t} / ${row(S1).t}`);
    rec('수건 수 칸 · 확인 단추 · 완료 취소 · 담당 칩이 없음', !(await page.locator('#fsView select[id^="ts-"], #fsView [data-svc="ack"], #fsView [data-svc="undone"], #fsView .asgchip, #fsView select.asgsel').count()), '');
    rec('요청 없는 재실(청소 X)은 접은 줄에만', !ids.includes(S3) && /청소 X\s*1/.test(v.fold), v.fold);
    // ---- 들어가지 마세요
    rec('레이트 시각 전: 빨간 줄 "들어가지 마세요 · 10:30 이후 가능" · 큰 단추 없음 · "손님 있음 → 프론트"는 남음', /\bno\b/.test(row(C).cls) && /들어가지 마세요/.test(row(C).t) && /10:30/.test(row(C).t) && !row(C).go && row(C).still, row(C).t);
    rec('판매 중지 객실: 회색 "수리 중" · 단추 없음', /\bfix\b/.test(row(F).cls) && /수리 중/.test(row(F).t) && !row(F).go && !row(F).still, row(F).t);
    rec('퇴실 전: 회색 "기다림" · "손님 나감 ▶ 시작" + "손님 있음 → 프론트"', /\bwait\b/.test(row(E).cls) && /기다림/.test(row(E).t) && row(E).act === 'hkcostart' && row(E).still, row(E).t);
    await page.locator(`[data-fsrow="${E}"] [data-svc="stillin"]`).click(); await page.waitForTimeout(700);
    v = await view(page); const eDoc = await svcDoc(page, E);
    rec('"손님 있음 → 프론트" 1번 → 기록 남고 "프론트 답 기다림"(단추 모두 막힘)', !!(eDoc && eDoc.stillIn) && /프론트 답 기다림/.test(row(E).t) && !row(E).go && !row(E).still, row(E).t);
    await page.clock.fastForward('00:31:00'); await page.waitForTimeout(600);   // 10:31
    v = await view(page);
    rec('레이트 시각이 지나면 저절로 풀림(다시 그리기 없이 1분 안에)', !/\bno\b/.test(row(C).cls) && row(C).act === 'hkcostart', row(C).t);
    // ---- 새 내용 카드
    const card0 = await page.locator('.fsnews').innerText().catch(() => '');
    rec('새 내용 카드: 확인 안 한 방 호수가 맨 위에', /새 내용/.test(card0) && card0.includes(no(A)) && card0.includes(no(S1)), card0.replace(/\s+/g, ' '));
    // ---- 큰 단추로 다음 단계(퇴실 청소 3번)
    await page.locator(`[data-fsrow="${A}"] .fsgo`).click(); await page.waitForTimeout(700);
    let a1 = await svcDoc(page, A); const t1 = await toastT(page), undo1 = await page.evaluate(() => { const u = document.getElementById('undoBar'); return u && !u.hidden ? u.textContent : ''; });
    v = await view(page);
    rec('① ▶ 시작 1번 → 시작 기록 + 새 내용 확인(hkAck)도 같이 · 다음 단추 "끝"', !!(a1 && a1.start && a1.hkAck) && /끝/.test(row(A).go) && row(A).act === 'cleaned', `${row(A).go} · 알림 "${t1}"`);
    rec('저장 알림은 호수 + 짧은 말 · 6초 되돌리기 그대로', t1 === `✓ ${no(A)} 청소 시작` && /되돌리기/.test(undo1), `${t1} / ${undo1.replace(/\s+/g, ' ')}`);
    await prep(page, [['FO', 'setMemo', A, '침대 옆 얼룩 확인']]); await paint(page);
    v = await view(page);
    rec('청소 중에 추가 내용이 오면 줄이 노랗게(새 내용) · 글은 원문 그대로', /\bnew\b/.test(row(A).cls) && /침대 옆 얼룩 확인/.test(row(A).t), row(A).cls);
    await page.locator(`[data-fsrow="${A}"] .fsgo`).click(); await page.waitForTimeout(800);
    a1 = await svcDoc(page, A); v = await view(page);
    rec('② ✔ 끝 1번 → 청소 끝 기록 + 새 내용 확인도 같이(노란 줄 풀림) · 다음 단추 "입실 가능"', !!(a1 && a1.cleaned) && a1.hkAck.at >= a1.memo.at && !/\bnew\b/.test(row(A).cls) && row(A).act === 'done', `${row(A).go} · ${row(A).cls}`);
    await page.locator(`[data-fsrow="${A}"] .fsgo`).click(); await page.waitForTimeout(800);
    a1 = await svcDoc(page, A); v = await view(page);
    rec('②③-1 단순 화면도 같은 한 번으로: 청소 끝 · 완료 도장에 그 순간의 청소 종류(객실청소) · 객실구분 칸이 같이 남음(2026-12-07 청소 정산 자동)', !!(a1 && a1.cleaned && a1.done) && a1.cleaned.kind === '객실청소' && a1.done.kind === '객실청소' && typeof a1.cleaned.rtype === 'string' && typeof a1.done.rtype === 'string' && !('vendor' in a1.done), JSON.stringify(a1 && a1.done && { kind: a1.done.kind, rtype: a1.done.rtype }));
    rec('③ ✔ 입실 가능 1번 → 완료 기록 · 줄은 접은 "끝난 방"으로 · 남은 방 숫자 줄어듦', !!(a1 && a1.done) && !v.rows.some(r => r.id === A) && /끝난 방\s*1/.test(v.fold) && /남은 방\s*6/.test(v.txt), `${v.fold} · ${(v.txt.match(/남은 방\s*\d+/) || [''])[0]}`);
    // ---- 재실 1번
    await page.locator(`[data-fsrow="${S2}"] .fsgo`).click(); await page.waitForTimeout(800);
    const s2 = await svcDoc(page, S2), t2 = await toastT(page);
    rec('재실은 1번(청소 완료) → 완료 + 확인 기록', !!(s2 && s2.done && s2.hkAck) && t2 === `✓ ${no(S2)} 청소 완료`, t2);
    rec('재실 완료 도장에도 청소 종류(재실청소 · 전체재실 중 그 방의 값)가 남음', !!(s2 && s2.done) && ['재실청소', '전체재실'].includes(s2.done.kind) && typeof s2.done.rtype === 'string' && !('vendor' in s2.done), s2 && s2.done ? s2.done.kind : '(없음)');
    // ---- 새 내용 카드 OK
    await page.locator('[data-fsack]').click(); await page.waitForTimeout(900);
    const s1 = await svcDoc(page, S1), bDoc = await svcDoc(page, B);
    rec('새 내용 카드 OK 1번 → 남은 새 내용을 모두 확인(hkAck) · 카드 사라짐', !!(s1 && s1.hkAck) && !!(bDoc && bDoc.hkAck) && !(await page.locator('.fsnews').count()), `카드 ${await page.locator('.fsnews').count()}`);
    // ---- 손님 나감
    await page.locator(`[data-fsrow="${G}"] .fsgo`).click(); await page.waitForTimeout(900);
    const g1 = await svcDoc(page, G); v = await view(page);
    rec('퇴실 전 방 "손님 나감 ▶ 시작" 1번 → 퇴실 확인 + 청소 시작(프론트에 남음) · 다음 단추 "끝"', !!(g1 && g1.co && g1.co.role === 'HK' && g1.start) && row(G).act === 'cleaned', row(G).t);
    // ---- 문제 알리기(2번)
    await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
    const pre = await page.evaluate(() => ({ room: (document.getElementById('fsRoom') || {}).value, n: document.querySelectorAll('[data-fssend]').length, opts: [...document.getElementById('fsRoom').options].length }));
    rec('문제 알리기: 방은 마지막으로 누른 줄로 미리 채움 · 그림 6칸 · 내 방만 고를 수 있음', pre.room === G && pre.n === 6 && pre.opts === 9, JSON.stringify(pre));
    await page.locator('[data-fssend="elec"]').click(); await page.waitForTimeout(800);
    let tasks = await col(page, 'tasks'); const rp = tasks.find(t => t.title === `${no(G)} 전기·조명`);
    rec('그림 1번(연 것까지 2번) → 시설 수리 업무: 제목 "호수 전기·조명" · 분류 · 객실 · 보낸 부서 키핑', !!rp && rp.kind === 'repair' && rp.toDept === 'FM' && rp.fromDept === 'HK' && rp.category === '전기/조명' && rp.roomId === G && rp.status === '접수' && /시설에 알렸습니다/.test(await toastT(page)), rp ? `${rp.title} · ${rp.category} · ${rp.fromDept}→${rp.toDept}` : '(없음)');
    await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(300); await page.locator('[data-fssend="elec"]').click(); await page.waitForTimeout(700);
    tasks = await col(page, 'tasks');
    rec('같은 방 · 같은 내용이 아직 열려 있으면 다시 만들지 않음("이미 알렸습니다")', tasks.filter(t => t.title === `${no(G)} 전기·조명`).length === 1 && /이미 알렸습니다/.test(await toastT(page)), await toastT(page));
    await page.locator(`[data-fsrow="${G}"] .fsgo`).click(); await page.waitForTimeout(800);
    v = await view(page);
    rec('끝나지 않은 시설 업무가 있는 방: 청소 끝 뒤 입실 가능 단추 대신 "수리 중 · 부서장 확인"(사유 입력 창을 띄우지 않음)', /수리 중 · 부서장 확인/.test(row(G).t) && !row(G).go && !log.some(x => /^dialog/.test(x)), row(G).t);
    await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(300); await page.locator('#fsMemo').fill('검정 충전기'); await page.locator('[data-fssend="lost"]').click(); await page.waitForTimeout(800);
    const lost = await col(page, 'lostFound');
    rec('분실물 발견 → 분실물 기록(객실 · 날짜 · 발견자 자동 · 메모가 물건 이름)', lost.length === 1 && lost[0].roomId === G && lost[0].item === '검정 충전기' && lost[0].by === '박하나' && lost[0].date === D && lost[0].status === '보관', lost[0] ? `${lost[0].no} ${lost[0].item} ${lost[0].place}` : '(없음)');
    // ---- 도움
    await page.locator('[data-fsopen="help"]').click(); await page.waitForTimeout(300);
    const hn = await page.locator('[data-fssend]').count();
    await page.locator('[data-fssend="linen"]').click(); await page.waitForTimeout(800);
    tasks = await col(page, 'tasks'); const hp = tasks.find(t => /린넨 부족$/.test(t.title));
    rec('도움(그림 3칸) → 같은 부서 업무 · 만든 사람이 읽음으로 치지 않음(부서장 화면에 확인 필요)', hn === 3 && !!hp && hp.toDept === 'HK' && hp.fromDept === 'HK' && !(hp.ack && hp.ack.HK) && /부서장에게 알렸습니다/.test(await toastT(page)), hp ? `${hp.title} ack=${JSON.stringify(hp.ack)}` : '(없음)');
    // ---- 근무 시작 · 끝
    const hd = await page.locator('#fsView .fsh').innerText();
    const duty = await col(page, 'duty');
    rec('머리줄: 이름 · 근무 동 · 언어 · 근무 끝 — 처음에 누른 "본관 근무 시작" 1번이 근무 기록(동 포함)으로 남음', /박하나/.test(hd) && /본관/.test(hd) && /근무 끝/.test(hd) && /EN/.test(hd) && duty.some(e => e.type === 'start' && e.uid === 'u-c' && e.b === 'main'), hd.replace(/\s+/g, ' '));
    // ---- 크기(휴대폰 390 · 360)
    v = await view(page);
    const sz = async () => page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('#fsView button')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 44; }).map(e => e.textContent.trim().slice(0, 12) + ':' + Math.round(e.getBoundingClientRect().height)), go: Math.min(...[...document.querySelectorAll('#fsView .fsgo')].map(e => e.getBoundingClientRect().height)), bar: Math.min(...[...document.querySelectorAll('.fsbar button')].map(e => e.getBoundingClientRect().height)) }));
    const z390 = await sz(), plain = v.rows.filter(r => /시작|청소 완료/.test(r.go) && r.act !== 'hkcostart' && !/문 앞에/.test(r.t));
    rec('390px: 가로 넘침 없음 · 단추 44px 이상(큰 단추 48px 이상) · 기본 줄 높이 120px 이하', z390.over <= 0 && !z390.small.length && z390.go >= 48 && z390.bar >= 48 && plain.length > 0 && plain.every(r => r.h <= 120), `넘침 ${z390.over} · 작은 단추 ${z390.small.join(',') || '없음'} · 큰 단추 ${Math.round(z390.go)} · 줄 ${plain.map(r => r.h).join(',')}`);
    await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(300);
    const z360 = await sz();
    rec('360px: 가로 넘침 없음 · 단추 44px 이상', z360.over <= 0 && !z360.small.length, `넘침 ${z360.over} · 작은 단추 ${z360.small.join(',') || '없음'}`);
    // ---- 영문 화면: 사전 밖 한글이 남지 않음(사람이 쓴 글 · 이름 제외)
    await page.locator('[data-fslang]').click(); await page.waitForTimeout(700);
    const en = await page.evaluate(() => { const c = document.getElementById('fsView').cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); const t = c.textContent.replace(/\s+/g, ' '); return { ko: (t.match(/[가-힣][가-힣 ·]*/g) || []).slice(0, 6), t: t.slice(0, 160), over: document.documentElement.scrollWidth - innerWidth, lang: document.querySelector('[data-fslang]').textContent.trim() }; });
    rec('영문 화면: 단순 화면에 한글이 남지 않음(사전 밖 문장 0) · 언어 단추 "한국어" · 360px 넘침 없음', en.ko.length === 0 && en.lang === '한국어' && en.over <= 0 && /Left/.test(en.t), en.ko.length ? '남은 한글: ' + en.ko.join(' | ') : en.t.slice(0, 110));
    await page.locator('[data-fsopen="rep"]').click(); await page.waitForTimeout(400);
    const enS = await page.evaluate(() => { const c = document.getElementById('dlgBody').cloneNode(true); c.querySelectorAll('[data-noi18n]').forEach(x => x.remove()); const t = c.textContent.replace(/\s+/g, ' '); return { ko: (t.match(/[가-힣][가-힣 ·]*/g) || []).slice(0, 6), t: t.slice(0, 400) }; });   // 2026-12-07 사진 칸 안내가 앞에 들어가 길어졌다
    rec('영문 화면: 문제 알리기 창에도 한글이 남지 않음', enS.ko.length === 0 && /Light \/ power/.test(enS.t), enS.ko.length ? '남은 한글: ' + enS.ko.join(' | ') : enS.t);
    await page.evaluate(() => document.getElementById('dlg').close());
    // ---- 근무 끝 1번
    await page.locator('#fsView [data-duty="end"]').click(); await page.waitForTimeout(800);
    const duty2 = await col(page, 'duty');
    rec('근무 끝 1번(이유를 묻지 않음) → 근무 끝 기록 · 다시 동 고르기(근무 시작 단추 2 · 방 줄 0)', duty2.some(e => e.type === 'end' && e.uid === 'u-c') && (await page.locator('#fsView .fsduty [data-duty="start"]').count()) === 2 && !(await page.locator('#fsView .fsrow').count()) && !log.some(x => /^dialog/.test(x)), `기록 ${duty2.map(e => e.type).join(',')}`);
    await page.locator('[data-fslogout]').click(); await page.waitForTimeout(200);
    rec('로그아웃 단추(메뉴가 없어도 나갈 수 있음)', await page.evaluate(() => window.__locked === true), '');
    const errs = log.filter(x => /pageerror|^error/.test(x));
    rec('룸메이드 화면: 콘솔 오류 · 확인 창 없음', !errs.length && !log.some(x => /^dialog/.test(x)), errs.concat(log.filter(x => /^dialog/.test(x))).slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 누가 전체 화면을 쓰나 =================
    const { ctx, page, log } = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' });
    const who = async (o, label, simple) => { await login(page, o); await noDlg(page); const v = await view(page); rec(`${label}: ${simple ? '단순 화면' : '전체 화면(메뉴 있음)'}`, v.fs === simple && v.has === simple && v.menu === !simple, `fsimple=${v.fs} 메뉴=${v.menu}`); };
    await who({ uid: 'u-t1', name: '오본관', title: '본관 하우스키핑 팀장', role: 'dept_admin', head: true, admin: true }, '키핑 부서장', false);
    await who({ uid: 'u-c', name: '박하나', title: '룸메이드', lead: true }, '키핑 책임 매니저', false);
    await who({ uid: 'u-d', name: '최두리', title: '하우스맨' }, '하우스맨(불출 담당)', false);
    await who({ uid: 'u-c', name: '박하나', title: '룸메이드' }, '룸메이드', true);
    await who({ uid: 'u-c', name: '박하나', title: '' }, '직함이 빈 키핑 일반 직원', true);
    await who({ uid: 'u-o', name: '대표', title: '', role: 'super_admin', owner: true, admin: true, allowed: ['FO', 'HK', 'FM', 'MG'] }, 'SYSTEM OWNER(키핑 화면을 볼 때)', false);
    const errs = log.filter(x => /pageerror|^error/.test(x));
    rec('직급 바꿔 보기: 콘솔 오류 없음', !errs.length, errs.slice(0, 2).join(' | ') || '없음');
    await ctx.close();
  }
  { // ================= 프론트 · 로그인 없는 시험판 =================
    const f = await open(b, { role: 'fo', time: D + 'T10:00:00+09:00' });
    await f.page.evaluate(() => { localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); }); await paint(f.page);
    let v = await view(f.page);
    rec('프론트는 깃발이 있어도 지금 화면 그대로', !v.fs && !v.has && v.menu, `fsimple=${v.fs}`);
    await f.ctx.close();
    const h = await open(b, { role: 'hk', time: D + 'T10:00:00+09:00' });
    v = await view(h.page);
    rec('시험판 키핑(깃발 없음): 지금 화면 그대로', !v.fs && v.menu, `fsimple=${v.fs}`);
    await h.page.evaluate(() => { localStorage.setItem('opsFrameUi:fieldSimpleTest', '1'); localStorage.setItem('opsFrameUi:hkMe', '박하나'); }); await paint(h.page);
    v = await view(h.page);
    rec('시험판 깃발 fieldSimpleTest=1 + 키핑: 단순 화면', v.fs && v.has && !v.menu, `fsimple=${v.fs}`);
    await h.page.evaluate(() => { localStorage.setItem('opsFrameUi:staffTestHead', '1'); }); await paint(h.page);
    v = await view(h.page);
    rec('staffTestHead=1이 있으면 깃발이 있어도 전체 화면', !v.fs && v.menu, `fsimple=${v.fs}`);
    await h.ctx.close();
  }
  await b.close();
  const fail = R.filter(x => !x).length;
  console.log(`\n현장 단순 화면(키핑): ${R.length - fail}/${R.length} 통과`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
