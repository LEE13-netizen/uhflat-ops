// 2026-12-09 손님 장부(DB 규칙 0050 · 대표 결정 127 = 가: 보관함 안 「👤 손님」, 새 메뉴 없음) — 화면 시험
//   ① 종류 단추는 프론트 · 관리 · OWNER 개인 계정에만(키핑 · 공용 PIN 계정은 없음)
//   ② 기간 목록 = 서버 guest_search(찾기어 없음, 오늘 ~ +31일) · 줄에는 이름 · 예약번호 뒤 4자리 · 박수 · 상태만(전체 번호 · 연락처 없음)
//   ③ 찾기 칸은 글자마다 서버에 묻지 않고 [찾기] · Enter 때만(조회 기록 · 하루 100번 알림이 글자 수만큼 늘지 않게)
//   ④ 숫자 1~3자리 = 호수(받은 목록 안에서 거름, 서버에 찾기어를 보내지 않음)
//   ⑤ 줄을 누르면 그때 guest_get → 예약번호 전체 · 연락처(전화 연결) · 출처 · 취소 표시 안내
//   ⑥ 서버 거절(서약 판 3 등)은 그 한국어 문장 그대로 · ⑦ OWNER: 하루 100번 넘은 계정 알림(이름 · 횟수만) · 내려받기 단추 없음(결정 130)
//   ⑧ 휴대폰: 넘침 없음 · 단추 44px
//   서버 함수는 시험 안에서 대신 답한다(서버 규칙 자체는 tools/qa/sql/0050-guest-book-test.sql로 시험 DB에서 확인). 이름 · 번호는 지어낸 것
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const ROWS = [
  { room: 'main-201', ci: '2026-12-05', out: '2026-12-07', nights: 2, name: '가짜손님하나', resLast4: '0001', platform: '플랫폼가', state: 'future', hasPhone: true, sheetPos: '본관 12' },
  { room: 'main-202', ci: '2026-12-01', out: '2026-12-04', nights: 3, name: '가짜손님둘', resLast4: '0002', platform: '플랫폼나', state: 'stay', hasPhone: false, sheetPos: null },
  { room: 'main-301', ci: '2026-12-09', out: '2026-12-10', nights: 1, name: '가짜손님셋', resLast4: '0003', platform: null, state: 'gone', hasPhone: false, sheetPos: '본관 40' }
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
    if (fn === 'guest_search') { const s = args.p_q ? ROWS.filter(r => r.name.includes(args.p_q) || r.resLast4.includes(args.p_q)) : ROWS; return { data: { rows: s, more: false, stale: false }, error: null }; }
    if (fn === 'guest_get') return { data: { row: FULL[args.p_room + '|' + args.p_date] || null, stale: false, coFail: 0 }, error: null };
    if (fn === 'guest_heavy') return { data: [{ uid: 'u-x', who: '가짜조회자', n: 132 }], error: null };
    return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
  } };
  window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o);
  if (window.OPS.Guest) window.OPS.Guest.clear();
}, [o, ROWS, FULL, mode]);
const closeDlg = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const view = page => page.evaluate(() => ({ kinds: [...document.querySelectorAll('#view [data-ak]')].map(x => x.textContent.trim()),
  h2: (document.querySelector('#view .card h2') || {}).innerText || '', rows: [...document.querySelectorAll('#view .alist .grow')].map(r => ({ k: r.dataset.gx, t: r.innerText.replace(/\s+/g, ' ').trim() })),
  det: (document.querySelector('#view .gdet') || {}).innerText || '', tel: [...document.querySelectorAll('#view .gdet a[href^="tel:"]')].map(a => a.getAttribute('href')),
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
    rec('②-2 제목 「손님 장부」 · 3줄 · 줄 = 날짜 · 호수 · 이름 · 플랫폼 · …뒤 4자리 · 박수 · 상태', v.h2 === '손님 장부' && v.rows.length === 3 && /12\/5~12\/7/.test(v.rows[0].t) && /201호/.test(v.rows[0].t) && /가짜손님하나/.test(v.rows[0].t) && /…0001/.test(v.rows[0].t) && /2박/.test(v.rows[0].t) && /예정/.test(v.rows[0].t), v.rows.map(r => r.t).join(' / '));
    rec('②-3 상태 이름: 투숙 중 · 취소 — 확인 필요', /투숙 중/.test(v.rows[1].t) && /취소 — 확인 필요/.test(v.rows[2].t), v.rows.slice(1).map(r => r.t).join(' / '));
    rec('②-4 목록에는 예약번호 전체 · 연락처가 없음(펼칠 때만)', !v.rows.some(r => /ZZ-5000|0100000|010-0000/.test(r.t)) && !v.det, '');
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
    rec('④ 숫자 3자리(호수) → 서버에는 찾기어 없이 기간 목록만 · 화면에서 301호 1줄', s2.every(c => c.args.p_q === null) && v.rows.length === 1 && /301호/.test(v.rows[0].t), JSON.stringify(s2.map(c => c.args)) + ' · ' + v.rows.map(r => r.t).join(' / '));
    await page.locator('#view [data-gq]').click(); await page.waitForTimeout(400); v = await view(page);
    rec('④-2 [찾기 풀기] → 다시 3줄', v.rows.length === 3, v.rows.length);
    // ⑤ 펼치기
    const n2 = (await rpc(page)).length;
    await page.locator('#view .grow[data-gx="main-201|2026-12-05"]').click(); await page.waitForTimeout(500); v = await view(page); C = await rpc(page);
    const g1 = C.slice(n2).filter(c => c.fn === 'guest_get');
    rec('⑤-1 줄을 누르면 그때 guest_get(그 객실 · 입실일) 1번', g1.length === 1 && g1[0].args.p_room === 'main-201' && g1[0].args.p_date === '2026-12-05', JSON.stringify(g1.map(c => c.args)));
    rec('⑤-2 펼친 줄: 예약번호 전체 · 연락처(전화 연결 tel:) · 출처 "예약표 · 본관 12" · [객실 열기]', /ZZ-5000001/.test(v.det) && v.tel.length === 1 && /01000005001/.test(v.tel[0]) && /예약표 · 본관 12/.test(v.det) && /객실 열기/.test(v.det), v.det);
    await page.locator('#view .grow[data-gx="main-301|2026-12-09"]').click(); await page.waitForTimeout(500); v = await view(page);
    rec('⑤-3 취소 표시 줄: "예약표에서 사라진 예약 · 확인" 안내 · 연락처 없음', /예약표에서 사라진 예약/.test(v.det) && /연락처 없음/.test(v.det) && !v.tel.length, v.det);
    await page.locator('#view .grow[data-gx="main-301|2026-12-09"]').click(); await page.waitForTimeout(300); v = await view(page);
    rec('⑤-4 같은 줄을 다시 누르면 접힘', !v.det, v.det);
    // 기간 칩
    const n3 = (await rpc(page)).length;
    await page.locator('#view [data-agp="past"]').click(); await page.waitForTimeout(500); C = await rpc(page);
    const s3 = C.slice(n3).filter(c => c.fn === 'guest_search');
    rec('②-5 [지난 31일] → 2026-11-01 ~ 2026-12-02', s3.length === 1 && s3[0].args.p_from === '2026-11-01' && s3[0].args.p_to === '2026-12-02', JSON.stringify(s3.map(c => c.args)));
    v = await view(page);
    rec('⑦-1 OWNER가 아니면 "100번 넘은 계정" 알림 없음 · guest_heavy를 부르지 않음', !v.warn.some(w => /100번/.test(w)) && !(await rpc(page)).some(c => c.fn === 'guest_heavy'), v.warn.join(' / '));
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
    const v = await view(page), hs = await page.evaluate(() => [...document.querySelectorAll('#view [data-agp], #gFind button[type=submit]')].map(x => Math.round(x.getBoundingClientRect().height)));
    rec('⑧ 휴대폰: 옆으로 넘침 없음 · 기간 칩 · [찾기] 단추 높이 44px 이상 · 펼친 줄 보임', v.over <= 0 && hs.length >= 4 && hs.every(h => h >= 44) && /ZZ-5000001/.test(v.det), JSON.stringify({ over: v.over, hs }));
    errs.push(...log.filter(l => /pageerror/.test(l))); await ctx.close(); }
  rec('화면 오류 없음', !errs.length, errs.join(' / ') || '없음');
  await b.close();
  const ok = R.every(Boolean); console.log(ok ? 'ALL PASS' : 'SOME FAIL'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
