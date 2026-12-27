// 2026-12-09 손님 장부(DB 규칙 0050 · 대표 결정 127 = 가: 보관함 안 「👤 손님」, 새 메뉴 없음) — 화면 시험
//   ① 종류 단추는 프론트 · 관리 · OWNER 개인 계정에만(키핑 · 공용 PIN 계정은 없음)
//   ② 기간 목록 = 서버 guest_search(찾기어 없음, 오늘 ~ +31일) · 줄에는 이름 · 예약번호(결정 534 전체, 옛 서버면 뒤 4자리) · 박수 · 상태만(연락처 없음)
//   ③ 찾기 칸은 글자마다 서버에 묻지 않고 [찾기] · Enter 때만(조회 기록 · 하루 100번 알림이 글자 수만큼 늘지 않게)
//   ④ 숫자 1~3자리 = 호수(받은 목록 안에서 거름, 서버에 찾기어를 보내지 않음)
//   ⑤ 줄을 누르면 그때 guest_get → 예약번호 전체 · 연락처(전화 연결) · 출처 · 취소 표시 안내
//   ⑥ 서버 거절(서약 판 3 등)은 그 한국어 문장 그대로 · ⑦ OWNER: 하루 100번 넘은 계정 알림(이름 · 횟수만) · 내려받기 단추 없음(결정 130)
//   ⑧ 휴대폰: 넘침 없음 · 단추 44px
//   2026-12-12 DB 규칙 0058(대표 결정 182~184 = 가): WINGS 「전체 고객 목록」 모양 표(입실 · 퇴실 · 박 · 객실 · 타입 · 이름 · 예약번호 뒤 4자리 · 플랫폼 · 상태)
//   ⑨ 100줄씩 쪽 넘기기(p_offset) · 전체 건수 ⑩ [지난 1년] · [앞으로 1년] ⑪ 기간 직접(1년 넘거나 거꾸로면 서버에 묻지 않음) ⑫ 플랫폼 · 타입이 비면 "—"
//   서버 함수는 시험 안에서 대신 답한다(서버 규칙 자체는 tools/qa/sql/0050-guest-book-test.sql로 시험 DB에서 확인). 이름 · 번호는 지어낸 것
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const ROWS = [
  { room: 'main-201', ci: '2026-12-05', out: '2026-12-07', nights: 2, name: '가짜손님하나', resLast4: '0001', resNo: 'ZZ-5000001', platform: '플랫폼가', state: 'future', hasPhone: true, sheetPos: '본관 12' },
  { room: 'main-202', ci: '2026-12-01', out: '2026-12-04', nights: 3, name: '가짜손님둘', resLast4: '0002', platform: '플랫폼나', state: 'stay', hasPhone: false, sheetPos: null },
  { room: 'main-301', ci: '2026-12-09', out: '2026-12-10', nights: 1, name: '가짜손님셋', resLast4: '0003', resNo: 'ZZ-123456789012345678901234567890ABCDEFG', platform: null, state: 'gone', hasPhone: false, sheetPos: '본관 40' }
];
const FULL = { 'main-201|2026-12-05': { room: 'main-201', ci: '2026-12-05', out: '2026-12-07', name: '가짜손님하나', resNo: 'ZZ-5000001', phone1: '01000005001', phone1Src: 'resv', phone2: null, version: 1, platform: '플랫폼가', sheetPos: '본관 12', state: 'future', gone: false, phoneGone: false },
  'main-301|2026-12-09': { room: 'main-301', ci: '2026-12-09', out: '2026-12-10', name: '가짜손님셋', resNo: 'ZZ-5000003', phone1: null, version: 2, state: 'gone', gone: true, phoneGone: false } };
// 로그인 흉내 + 서버 함수 대역
const login = (page, o, mode) => page.evaluate(([o, ROWS, FULL, mode]) => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: o.uid, name: o.name, active: true, departments: { code: o.dept } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const C = window.__rpc = [];
  window.OPS.SB = { from: () => q, async rpc(fn, args) {
    C.push({ fn, args });
    if (mode === 'pledge' && /^guest_/.test(fn)) return { data: null, error: { code: '42501', message: '개인정보 보호 서약(판 3)에 동의한 뒤 볼 수 있습니다.', hint: 'pledge' } };
    if (fn === 'guest_search') {
      let s = mode === 'many' ? Array.from({ length: 230 }, (_, i) => ({ room: 'main-' + (201 + (i % 5)), ci: '2026-11-' + String(1 + (i % 28)).padStart(2, '0'), out: '2026-11-' + String(2 + (i % 28)).padStart(2, '0'), nights: 1, name: '가짜많이' + i, resLast4: String(1000 + i), platform: i % 2 ? '플랫폼가' : null, state: 'out', hasPhone: false, sheetPos: null })) : ROWS;
      if (args.p_q) s = s.filter(r => r.name.includes(args.p_q) || r.resLast4.includes(args.p_q));
      if (args.p_room) s = s.filter(r => r.room === args.p_room);
      const off = args.p_offset || 0, pg = s.slice(off, off + 100);
      return { data: { rows: pg, more: off + pg.length < s.length, total: s.length, offset: off, stale: false }, error: null };
    }
    if (fn === 'guest_get') return { data: { row: FULL[args.p_room + '|' + args.p_date] || null, stale: false, coFail: 0 }, error: null };
    if (fn === 'guest_heavy') return { data: [{ uid: 'u-x', who: '가짜조회자', n: 132 }], error: null };
    return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
  } };
  window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o);
  if (window.OPS.Guest) window.OPS.Guest.clear();
}, [o, ROWS, FULL, mode]);
const closeDlg = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const view = page => page.evaluate(() => ({ kinds: [...document.querySelectorAll('#view [data-ak]')].map(x => x.textContent.trim()),
  h2: (document.querySelector('#view .card h2') || {}).innerText || '', rows: [...document.querySelectorAll('#view table.gt tr.grow')].map(r => ({ k: r.dataset.gx, t: r.innerText.replace(/\s+/g, ' ').trim(), c: [...r.cells].map(c => c.innerText.trim()) })),
  head: [...document.querySelectorAll('#view table.gt th')].map(x => x.innerText.trim()), cnt: (document.querySelector('#view .gcnt') || {}).innerText || '', msg: (document.getElementById('gMsg') || {}).innerText || '',
  pg: [...document.querySelectorAll('#view [data-gpg]')].map(x => ({ t: x.innerText.trim(), v: x.dataset.gpg, d: x.disabled })),
  det: (document.querySelector('#dlg[open] #gwBox') || {}).innerText || '', tel: [...document.querySelectorAll('#dlg[open] #gwBox a[href^="tel:"]')].map(a => a.getAttribute('href')),
  warn: [...document.querySelectorAll('#view .rhwarn')].map(x => x.innerText.trim()), empty: (document.querySelector('#view .empty') || {}).innerText || '',
  csv: [...document.querySelectorAll('#view button, #view a')].some(x => /CSV|내려받기|엑셀/.test(x.textContent || '') && !/내려받기는 없습니다/.test(x.textContent || '')),
  over: document.documentElement.scrollWidth - document.documentElement.clientWidth }));
const rpc = page => page.evaluate(() => window.__rpc.slice());
const toGuest = async page => { await go(page, 'rooms'); await closeDlg(page); const g = page.locator('#view [data-ak="guest"]'); if (await g.count()) { await g.click(); await page.waitForTimeout(500); } };

(async () => {
  const b = await chromium.launch(); const errs = [];
  // ================= 프론트 개인 계정(PC) =================
  { const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T08:00:00+09:00' }); await login(page, { uid: 'u-f', name: '이프론', dept: 'FO' }); await closeDlg(page);
    await go(page, 'rooms'); await closeDlg(page); let v = await view(page);
    rec('①-1 프론트 개인 계정: 보관함 종류 끝에 「👤 손님」 하나(새 메뉴 없음)', v.kinds[v.kinds.length - 1] === '👤 손님' && v.kinds.filter(k => /손님/.test(k)).length === 1, v.kinds.join(' | '));
    await page.locator('#view [data-ak="guest"]').click(); await page.waitForTimeout(600); v = await view(page);
    let C = await rpc(page); const first = C.find(c => c.fn === 'guest_search');
    rec('②-1 기간 목록: 서버 guest_search(찾기어 없음, 2026-12-02 ~ 2027-01-02)', !!first && first.args.p_q === null && first.args.p_from === '2026-12-02' && first.args.p_to === '2027-01-02', JSON.stringify(first && first.args));
    rec('②-2 제목 「손님 장부」 · 표 머리 = 입실 · 퇴실 · 박 · 객실 · 타입 · 이름 · 예약번호 · 플랫폼 · 상태(WINGS 전체 고객 목록 모양)', v.h2 === '손님 장부' && v.head.join('|') === '입실|퇴실|박|객실|타입|이름|예약번호|플랫폼|상태', v.head.join('|'));
    const c0 = v.rows[0] && v.rows[0].c;
    rec('②-2b 3줄 · 첫 줄 칸 = 12/5 · 12/7 · 2박 · 201호 · (타입) · 가짜손님하나 · ZZ-5000001(전체 — 결정 534) · 플랫폼가 · 예정', v.rows.length === 3 && c0 && c0[0] === '12/5' && c0[1] === '12/7' && c0[2] === '2박' && /201호$/.test(c0[3]) && c0[5] === '가짜손님하나' && c0[6] === 'ZZ-5000001' && c0[7] === '플랫폼가' && c0[8] === '예정', JSON.stringify(c0));
    rec('⑫ 플랫폼이 비면 "—"(셋째 줄) · 전체 건수 "전체 3건 · 1~3번째" · 쪽 단추 없음(3건)', v.rows[2].c[7] === '—' && /전체 3건/.test(v.cnt) && /1~3번째/.test(v.cnt) && !v.pg.length, v.rows[2].c[7] + ' · ' + v.cnt);
    rec('②-3 상태 이름: 투숙 중 · 취소 — 확인 필요', /투숙 중/.test(v.rows[1].t) && /취소 — 확인 필요/.test(v.rows[2].t), v.rows.slice(1).map(r => r.t).join(' / '));
    rec('②-4 전체 번호를 안 주는 옛 서버면 뒤 4자리(둘째 줄) · 목록에 연락처 없음(펼칠 때만)', v.rows[1].c[6] === '…0002' && !v.rows.some(r => /0100000|010-0000/.test(r.t)) && !v.det, v.rows[1].c[6]);
    rec('⑦-2 손님 장부에 내려받기(CSV) 단추 없음(결정 130)', !v.csv, '');
    // ③ 글자마다 묻지 않음
    const n0 = (await rpc(page)).length;
    await page.locator('#gq').fill('가짜손님하'); await page.waitForTimeout(400);
    rec('③-1 찾기 칸에 글자를 쳐도 서버에 묻지 않음([찾기] 전)', (await rpc(page)).length === n0, `${n0} → ${(await rpc(page)).length}`);
    await page.locator('#gq').press('Enter'); await page.waitForTimeout(500); v = await view(page); C = await rpc(page);
    const s1 = C.slice(n0).filter(c => c.fn === 'guest_search');
    rec('③-2 Enter 1번 → guest_search 1번(찾기어 그대로) · 결과 1줄', s1.length === 1 && s1[0].args.p_q === '가짜손님하' && v.rows.length === 1 && /가짜손님하나/.test(v.rows[0].t), JSON.stringify(s1.map(c => c.args.p_q)) + ' · ' + v.rows.length);
    // ④ 호수
    const n1 = (await rpc(page)).length;
    await page.locator('#gq').fill('301'); await page.locator('#gFind button[type=submit]').click(); await page.waitForTimeout(500); v = await view(page); C = await rpc(page);
    const s2 = C.slice(n1).filter(c => c.fn === 'guest_search');
    rec('④ 숫자 3자리(호수) → 서버에는 찾기어 없이 · 화면에서 301호 1줄', s2.every(c => c.args.p_q === null) && v.rows.length === 1 && /301호/.test(v.rows[0].t), JSON.stringify(s2.map(c => c.args)) + ' · ' + v.rows.map(r => r.t).join(' / '));
    await page.locator('#view [data-gq]').click(); await page.waitForTimeout(400); v = await view(page);
    rec('④-2 [찾기 풀기] → 다시 3줄', v.rows.length === 3, v.rows.length);
    // ⑤ 펼치기
    const n2 = (await rpc(page)).length;
    await page.locator('#view .grow[data-gx="main-201|2026-12-05"]').click(); await page.waitForTimeout(500); v = await view(page); C = await rpc(page);
    const g1 = C.slice(n2).filter(c => c.fn === 'guest_get');
    rec('⑤-1 줄을 누르면 그때 guest_get(그 객실 · 입실일) 1번', g1.length === 1 && g1[0].args.p_room === 'main-201' && g1[0].args.p_date === '2026-12-05', JSON.stringify(g1.map(c => c.args)));
    rec('⑤-2 손님 창(12/27 대표 지시: 펼침 → 객실 창과 같은 모양): 예약번호 전체 · 연락처(tel:) · 예약표 본관 12 · [문자] · [객실 열기] 없음(오늘 묵는 손님 아님)', /ZZ-5000001/.test(v.det) && v.tel.length === 1 && /01000005001/.test(v.tel[0]) && /예약표 본관 12/.test(v.det) && !/객실 창 열기|문자/.test(v.det), v.det);
    await closeDlg(page); await page.locator('#view .grow[data-gx="main-301|2026-12-09"]').click(); await page.waitForTimeout(500); v = await view(page);
    rec('⑤-3 취소 표시 줄: "예약표에서 사라진 예약 · 확인" 안내 · 연락처 없음', /예약표에서 사라진 예약/.test(v.det) && /연락처\s*없음/.test(v.det) && !v.tel.length, v.det);
    await page.locator('#dlgX').click(); await page.waitForTimeout(300); v = await view(page);
    rec('⑤-4 × → 창이 닫히고 목록 그대로', !v.det, v.det);
    // 기간 칩
    const n3 = (await rpc(page)).length;
    await page.locator('#view [data-agp="past"]').click(); await page.waitForTimeout(500); C = await rpc(page);
    const s3 = C.slice(n3).filter(c => c.fn === 'guest_search');
    rec('②-5 [지난 31일] → 2026-11-01 ~ 2026-12-02', s3.length === 1 && s3[0].args.p_from === '2026-11-01' && s3[0].args.p_to === '2026-12-02', JSON.stringify(s3.map(c => c.args)));
    let n4 = (await rpc(page)).length;
    await page.locator('#view [data-agp="year"]').click(); await page.waitForTimeout(500); C = await rpc(page);
    let s4 = C.slice(n4).filter(c => c.fn === 'guest_search');
    rec('⑩-1 [지난 1년] → 2025-12-02 ~ 2026-12-02', s4.length === 1 && s4[0].args.p_from === '2025-12-02' && s4[0].args.p_to === '2026-12-02', JSON.stringify(s4.map(c => c.args)));
    n4 = (await rpc(page)).length;
    await page.locator('#view [data-agp="fyear"]').click(); await page.waitForTimeout(500); C = await rpc(page);
    s4 = C.slice(n4).filter(c => c.fn === 'guest_search');
    rec('⑩-2 [앞으로 1년] → 2026-12-02 ~ 2027-12-02', s4.length === 1 && s4[0].args.p_from === '2026-12-02' && s4[0].args.p_to === '2027-12-02', JSON.stringify(s4.map(c => c.args)));
    n4 = (await rpc(page)).length;
    await page.locator('#gf').fill('2025-01-01'); await page.locator('#gt').fill('2026-12-01'); await page.locator('#gDates button[type=submit]').click(); await page.waitForTimeout(400);
    v = await view(page); C = await rpc(page);
    rec('⑪-1 기간 직접 1년 넘음 → 서버에 묻지 않고 "기간은 1년까지" 한 줄', !C.slice(n4).some(c => c.fn === 'guest_search') && /1년까지/.test(v.msg), v.msg);
    await page.locator('#gf').fill('2026-03-01'); await page.locator('#gt').fill('2026-02-01'); await page.locator('#gDates button[type=submit]').click(); await page.waitForTimeout(400);
    v = await view(page); C = await rpc(page);
    rec('⑪-2 끝이 시작보다 앞 → 서버에 묻지 않고 안내', !C.slice(n4).some(c => c.fn === 'guest_search') && /앞입니다/.test(v.msg), v.msg);
    await page.locator('#gf').fill('2026-01-10'); await page.locator('#gt').fill('2026-03-15'); await page.locator('#gDates button[type=submit]').click(); await page.waitForTimeout(500);
    v = await view(page); C = await rpc(page); s4 = C.slice(n4).filter(c => c.fn === 'guest_search');
    rec('⑪-3 기간 직접 2026-01-10 ~ 2026-03-15 → 그대로 서버에 · 안내 지워짐 · 칩은 어느 것도 눌림 아님', s4.length === 1 && s4[0].args.p_from === '2026-01-10' && s4[0].args.p_to === '2026-03-15' && !v.msg && !(await page.locator('#view [data-agp][aria-pressed="true"]').count()), JSON.stringify(s4.map(c => c.args)) + ' ' + v.msg);
    v = await view(page);
    rec('⑦-1 OWNER가 아니면 "100번 넘은 계정" 알림 없음 · guest_heavy를 부르지 않음', !v.warn.some(w => /100번/.test(w)) && !(await rpc(page)).some(c => c.fn === 'guest_heavy'), v.warn.join(' / '));
    errs.push(...log.filter(l => /pageerror/.test(l))); await ctx.close(); }
  // ================= 쪽 넘기기(230건) =================
  { const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T08:00:00+09:00' }); await login(page, { uid: 'u-f', name: '이프론', dept: 'FO' }, 'many'); await closeDlg(page); await toGuest(page);
    await page.locator('#view [data-agp="past"]').click(); await page.waitForTimeout(500);
    let v = await view(page);
    if (process.env.SHOT) { await page.setViewportSize({ width: 1280, height: 900 }); await page.screenshot({ path: process.env.SHOT + '/gbook-1280.png', fullPage: false, clip: { x: 0, y: 0, width: 1280, height: 900 } }); }
    rec('⑨-1 첫 쪽 100줄 · "전체 230건 · 1~100번째" · [‹ 앞 100건] 꺼짐 · [다음 100건 ›] 켜짐', v.rows.length === 100 && /전체 230건/.test(v.cnt) && /1~100번째/.test(v.cnt) && v.pg.length === 2 && v.pg[0].d && !v.pg[1].d, v.cnt + ' ' + JSON.stringify(v.pg));
    let n = (await rpc(page)).length;
    await page.locator('#view [data-gpg="100"]').first().click(); await page.waitForTimeout(500); v = await view(page); let C = await rpc(page);
    const p2 = C.slice(n).filter(c => c.fn === 'guest_search');
    rec('⑨-2 [다음 100건] → p_offset 100 · 101~200번째 · 첫 줄 가짜많이100', p2.length === 1 && p2[0].args.p_offset === 100 && /101~200번째/.test(v.cnt) && v.rows[0].c[5] === '가짜많이100', JSON.stringify(p2.map(c => c.args.p_offset)) + ' ' + v.cnt);
    await page.locator('#view [data-gpg="200"]').first().click(); await page.waitForTimeout(500); v = await view(page);
    rec('⑨-3 셋째 쪽 30줄 · 201~230번째 · [다음] 꺼짐', v.rows.length === 30 && /201~230번째/.test(v.cnt) && v.pg[1].d && !v.pg[0].d, v.cnt + ' ' + JSON.stringify(v.pg));
    await page.locator('#view [data-gpg="100"]').first().click(); await page.waitForTimeout(400); v = await view(page);
    rec('⑨-4 [‹ 앞 100건] → 101~200번째', /101~200번째/.test(v.cnt), v.cnt);
    n = (await rpc(page)).length;
    await page.locator('#view [data-agp="now"]').click(); await page.waitForTimeout(500); C = await rpc(page);
    const p3 = C.slice(n).filter(c => c.fn === 'guest_search');
    rec('⑨-5 기간을 바꾸면 첫 쪽부터(p_offset 없음)', p3.length === 1 && !p3[0].args.p_offset, JSON.stringify(p3.map(c => c.args)));
    errs.push(...log.filter(l => /pageerror/.test(l))); await ctx.close(); }
  // ================= 서약 판 3 미동의(서버 거절) =================
  { const { ctx, page, log } = await open(b, { role: 'fo' }); await login(page, { uid: 'u-f', name: '이프론', dept: 'FO' }, 'pledge'); await closeDlg(page); await toGuest(page);
    const v = await view(page);
    rec('⑥ 서버 거절(서약 판 3) → 그 한국어 문장 그대로 · 줄 없음', v.warn.some(w => /서약\(판 3\)에 동의한 뒤/.test(w)) && !v.rows.length, v.warn.join(' / '));
    errs.push(...log.filter(l => /pageerror/.test(l))); await ctx.close(); }
  // ================= OWNER =================
  { const { ctx, page, log } = await open(b, { role: 'mg' }); await login(page, { uid: 'u-o', name: '오너', dept: 'MG', owner: true }); await closeDlg(page); await toGuest(page);
    await page.waitForTimeout(400); const v = await view(page);
    rec('⑦-3 OWNER: "오늘 손님 찾기가 100번을 넘은 계정: 가짜조회자 132번" 한 줄(값 없이 이름 · 횟수)', v.warn.some(w => /100번을 넘은 계정/.test(w) && /가짜조회자/.test(w) && /132번/.test(w)), v.warn.join(' / '));
    errs.push(...log.filter(l => /pageerror/.test(l))); await ctx.close(); }
  // ================= 키핑 개인 계정 · 공용 PIN 계정 =================
  for (const [role, o, nm] of [['hk', { uid: 'u-h', name: '박키핑', dept: 'HK', head: true }, '키핑 부서장'], ['fo', { uid: 'u-p', name: '프론트 공용', dept: 'FO', kind: 'legacy' }, '프론트 공용 PIN']]) {
    const { ctx, page, log } = await open(b, { role }); await login(page, o); await closeDlg(page); await go(page, 'rooms'); await closeDlg(page);
    const v = await view(page), C = await rpc(page);
    rec(`①-2 ${nm}: 「👤 손님」 단추 없음 · 손님 함수를 부르지 않음`, !v.kinds.some(k => /손님/.test(k)) && !C.some(c => /^guest_/.test(c.fn)), v.kinds.join(' | '));
    await page.evaluate(() => { const b = document.createElement('button'); b.dataset.ak = 'guest'; document.getElementById('view').appendChild(b); b.click(); }); await page.waitForTimeout(400);
    const v2 = await view(page);
    rec(`①-3 ${nm}: 억지로 「손님」을 골라도 이슈 보관함으로(손님 장부가 그려지지 않음)`, v2.h2 !== '손님 장부' && !(await rpc(page)).some(c => /^guest_/.test(c.fn)), v2.h2);
    errs.push(...log.filter(l => /pageerror/.test(l))); await ctx.close(); }
  // ================= 휴대폰 =================
  { const { ctx, page, log } = await open(b, { role: 'fo', mobile: true }); await login(page, { uid: 'u-f', name: '이프론', dept: 'FO' }); await closeDlg(page); await toGuest(page);
    await page.locator('#view .grow').first().click(); await page.waitForTimeout(500);
    const v = await view(page), hs = await page.evaluate(() => [...document.querySelectorAll('#view [data-agp], #gFind button[type=submit], #gDates button, #gDates input, #view table.gt tr.grow')].map(x => Math.round(x.getBoundingClientRect().height)));
    rec('⑧ 휴대폰: 화면은 옆으로 넘침 없음(표만 안에서 밀림) · 기간 칩 · [찾기] · [이 기간] · 날짜 칸 · 표 줄 높이 44px 이상 · 손님 창 보임', v.over <= 0 && hs.length >= 10 && hs.every(h => h >= 44) && /ZZ-5000001/.test(v.det), JSON.stringify({ over: v.over, hs }));
    if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT + '/gbook-360.png', fullPage: true }); }
    const cw = await page.evaluate(() => [...document.querySelectorAll('#view table.gt tr.grow td')].filter(td => getComputedStyle(td).display !== 'none').every(td => td.getBoundingClientRect().right <= document.documentElement.clientWidth + 1));
    rec('⑧-2 휴대폰: 표 줄의 모든 칸이 화면 안 · 가장 긴 예약번호(40자)도 줄바꿈되어 다 보임', cw && await page.evaluate(() => [...document.querySelectorAll('#view td.grs')].every(td => td.scrollWidth <= td.clientWidth + 1 && td.getBoundingClientRect().right <= document.documentElement.clientWidth + 1)), '');
    errs.push(...log.filter(l => /pageerror/.test(l))); await ctx.close(); }
  rec('화면 오류 없음', !errs.length, errs.join(' / ') || '없음');
  await b.close();
  const ok = R.every(Boolean); console.log(ok ? 'ALL PASS' : 'SOME FAIL'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
