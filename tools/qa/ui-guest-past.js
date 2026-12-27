// 2026-12-27 대표 지시: 손님 장부 줄 → 객실 창과 같은 모양의 손님 창 + 지난 손님 인보이스 — 화면 시험(가짜 자료)
//   ① 지난 손님 창: 성함 · 예약번호 · 연락처 · 메신저 · 룸타입 · 날짜 · 특이사항 · 기록 / 오늘 업무 단추 없음
//   ② 같은 방에 지금 다른 손님이 있어도 값이 섞이지 않음(창 · 인보이스) ③ 연락처가 지워졌으면 인보이스도 빈칸
//   ④ 노쇼 줄: guest_get이 같은 날 나간 앞 손님을 주면 쓰지 않고 다음 날로 한 번 더 · 1박이면 "열 수 없음"(인보이스 없음)
//   ⑤ 특이사항 고치기(guest_note_set · 그 입실일 · 판) · 적는 중 다시 그려도 글 유지 ⑥ 투숙 중 → [지금 객실 창 열기] ⑦ 휴대폰 넘침 · 44px · 이 기기 저장에 손님 값 없음
// 이름 · 번호는 지어낸 것. 가짜 guest_get은 서버와 같은 규칙(그날에 걸친 줄 중 살아 있는 줄 먼저 · 입실일 늦은 줄)
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const G = (room, ci, out, name, o) => Object.assign({ room, ci, out, name, resNo: 'ZZ-' + name, phone1: null, phone2: null, version: 3, platform: '플랫폼가', sheetPos: '본관 12', state: 'out', gone: false, phoneGone: false, checkedOut: true, note: null }, o || {});
const DB = [
  G('main-201', '2026-11-10', '2026-11-13', 'PASTGUEST', { phone1: '01000001111', phone1Src: 'resv', msgId: 'fakeline', msgKind: '라인', note: '가짜 특이사항 — 높은 층 요청' }),
  G('main-201', '2026-11-30', '2026-12-05', 'NOWGUEST', { phone1: '01000002222', phone1Src: 'resv', state: 'stay', checkedOut: false }),
  G('main-202', '2026-08-01', '2026-08-04', 'OLDGUEST', { phoneGone: true }),
  G('main-203', '2026-11-18', '2026-11-20', 'PREVGUEST', { phone1: '01000003333' }),
  G('main-203', '2026-11-20', '2026-11-22', 'NOSHOWTWO', { state: 'noshow', checkedOut: false }),
  G('main-301', '2026-11-18', '2026-11-20', 'PREVB'),
  G('main-301', '2026-11-20', '2026-11-21', 'NOSHOWONE', { state: 'noshow', checkedOut: false }),
];
const lib = async page => { if (!(await page.evaluate(() => !!window.OPS_INV))) { for (const f of ['audit', 'invoice']) await page.addScriptTag({ url: `http://127.0.0.1:8765/web/${f}.js` }); await page.addStyleTag({ url: 'http://127.0.0.1:8765/web/ui-invoice.css' }); } };   // 시험판에는 인보이스 파일이 없어 붙인다(ui-invoice와 같음)
const login = page => page.evaluate(DB => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const C = window.__rpc = []; window.__db = DB; const J = x => JSON.parse(JSON.stringify(x));
  window.OPS.SB = { from: () => q, async rpc(fn, a) { C.push({ fn, args: a });
    if (fn === 'guest_search') { const rows = DB.map(g => ({ room: g.room, ci: g.ci, out: g.out, nights: Math.round((Date.parse(g.out) - Date.parse(g.ci)) / 864e5), name: g.name, resLast4: g.name.slice(-4), platform: g.platform, state: g.state, hasPhone: !!g.phone1, sheetPos: g.sheetPos })); return { data: { rows, more: false, total: rows.length, offset: 0 }, error: null }; }
    if (fn === 'guest_get') { const live = g => !g.gone && g.state !== 'noshow'; const L = DB.filter(g => g.room === a.p_room && g.ci <= a.p_date && g.out >= a.p_date).sort((x, y) => live(y) - live(x) || (x.ci < y.ci ? 1 : -1)); return { data: { row: L[0] ? J(L[0]) : null }, error: null }; }
    if (fn === 'guest_note_set') { const g = DB.find(g => g.room === a.p_room && g.ci === a.p_ci); if (!g || g.version !== a.p_version) return { data: null, error: { code: '40001', message: 'x' } }; g.note = a.p_note || null; g.version++; return { data: J(g), error: null }; }
    return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }; } };
  window.OPS.Auth = { kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: ['FO'], uid: 'u-f', name: '가짜프론트', dept: 'FO', lock() {} };
  window.OPS.Guest.clear();
}, DB);
const close = async page => { await page.evaluate(() => { for (const i of ['invDlg', 'dlg']) { const d = document.getElementById(i); if (d && d.open) d.close(); } }); await page.waitForTimeout(200); };
const pick = async (page, k) => { await close(page); await page.locator(`#view .grow[data-gx="${k}"]`).click(); await page.waitForTimeout(700); };
const win = page => page.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open, t: d.open ? d.innerText : '', b: [...d.querySelectorAll('button, a.btn')].map(x => x.innerText.trim()) }; });
const inv = async page => { await page.locator('#dlg [data-inv]').click(); await page.waitForTimeout(400); return page.evaluate(() => { const d = document.getElementById('invDlg'), o = {}; d.querySelectorAll('[data-ik]').forEach(i => { o[i.dataset.ik] = i.value; }); d.querySelectorAll('[data-lk]').forEach(i => { o['l_' + i.dataset.lk] = i.value; }); o.txt = d.innerText + ' ' + [...d.querySelectorAll('input, textarea')].map(i => i.value).join(' '); return o; }); };
const WORK = /퇴실 완료|\[입실\]|입실 처리|노쇼 처리|룸체인지|청소 시작|청소 완료|인스펙|VIP|안내 보내기|이 객실로 보내기|문자|도어락|열린 업무/;

(async () => {
  const b = await chromium.launch(), errs = [];
  const start = async mobile => { const o = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00', mobile }); await lib(o.page); await login(o.page); await close(o.page); await go(o.page, 'rooms'); await close(o.page); await o.page.locator('#view [data-ak="guest"]').click(); await o.page.waitForTimeout(500); return o; };
  { const { ctx, page, log } = await start(false);
    await pick(page, 'main-201|2026-11-10'); let w = await win(page);
    rec('① 손님 창: 성함 · 예약번호 · 연락처 · 메신저 · 룸타입 · 날짜 · 특이사항 · 기록', ['PASTGUEST', 'ZZ-PASTGUEST', '010-0000-1111', 'fakeline', '룸타입', '11/10', '11/13', '3박', '높은 층 요청', '이 투숙 기간 기록', '지난 손님'].every(x => w.t.includes(x)), w.t);
    rec('① 날짜 · 룸타입은 한 번씩(해는 투숙 날짜 줄에)', (w.t.split('이 투숙 기간 기록')[0].match(/11\/10/g) || []).length === 1 && /2026년 11\/10/.test(w.t), '');
    rec('① 오늘 업무 단추 · 지금 상태 없음 · [객실 창 열기] 없음', !w.b.some(x => WORK.test(x) || /객실 창/.test(x)) && !/도어락|열린 업무|박째|오늘 퇴실/.test(w.t), w.b.join(' | '));
    rec('② 같은 방 지금 손님(NOWGUEST) 값이 창에 없음', !/NOWGUEST|0000-2222/.test(w.t), '');
    let v = await inv(page);
    rec('② 인보이스 = 그 투숙 값(이름 · 번호 · 연락처 · 날짜 · 3박)', v.name === 'PASTGUEST' && v.resNo === 'ZZ-PASTGUEST' && v.phone === '010-0000-1111' && v.ci === '2026-11-10' && v.co === '2026-11-13' && /3 nights/.test(v.l_desc), JSON.stringify(v));
    rec('② 인보이스에 지금 손님 값이 없음', !/NOWGUEST|0000-2222|2026-12-05|2026-11-30/.test(v.txt), '');
    await pick(page, 'main-201|2026-11-30'); w = await win(page); v = await inv(page);
    rec('② 거꾸로: 지금 손님 창 · 인보이스에 지난 손님 값이 없음', /NOWGUEST/.test(w.t) && v.name === 'NOWGUEST' && v.phone === '010-0000-2222' && !/PASTGUEST|0000-1111/.test(w.t + v.txt), v.name);
    await close(page); await pick(page, 'main-201|2026-11-30'); await page.locator('#dlg [data-gwroom]').click(); await page.waitForTimeout(500); w = await win(page);
    rec('⑥ 투숙 중 손님: [지금 객실 창 열기] → 객실 창(업무 단추 있음)', /이 객실로 보내기/.test(w.t) && /NOWGUEST/.test(w.t), w.t.slice(0, 120));
    await pick(page, 'main-202|2026-08-01'); w = await win(page); v = await inv(page);
    rec('③ 연락처 지움(퇴실 3개월) 표시 · 인보이스 연락처 빈칸', /연락처 지움\(퇴실 3개월\)/.test(w.t) && v.name === 'OLDGUEST' && v.phone === '', v.phone);
    await pick(page, 'main-203|2026-11-20'); w = await win(page); v = await inv(page);
    rec('④ 노쇼 2박: 앞 손님(PREVGUEST) 대신 그 손님 값', /NOSHOWTWO/.test(w.t) && /노쇼/.test(w.t) && v.name === 'NOSHOWTWO' && !/PREVGUEST|3333/.test(w.t + v.txt), v.name);
    await pick(page, 'main-301|2026-11-20'); w = await win(page);
    rec('④ 노쇼 1박: 앞 손님만 오면 값을 보이지 않고 안내 · 인보이스 없음', !/PREVB/.test(w.t) && /다른 손님 줄이 있어/.test(w.t) && !w.b.includes('인보이스'), w.t.slice(0, 200));
    // ⑤ 특이사항
    await pick(page, 'main-201|2026-11-10'); await page.locator('#dlg [data-gwedit="1"]').click(); await page.locator('#gwNote').fill('가짜 새 글');
    await page.evaluate(() => window.OPS.Guest.onChange()); await page.waitForTimeout(200);
    rec('⑤ 적는 중 창이 다시 그려져도 글 · 커서 유지', await page.evaluate(() => document.getElementById('gwNote').value === '가짜 새 글' && document.activeElement.id === 'gwNote'), '');
    await page.locator('#gwForm button[type=submit]').click(); await page.waitForTimeout(700); w = await win(page);
    const ns = await page.evaluate(() => window.__rpc.filter(c => c.fn === 'guest_note_set').map(c => c.args));
    rec('⑤ 저장 = 그 투숙(입실일 11/10 · 판 3)에만 · 창에 새 글', ns.length === 1 && ns[0].p_ci === '2026-11-10' && ns[0].p_version === 3 && /가짜 새 글/.test(w.t) && !(await page.locator('#gwForm').count()) && (await page.evaluate(() => window.__db[1].note === null)), JSON.stringify(ns));
    await page.locator('#dlg [data-gwedit="1"]').click(); await page.evaluate(() => { window.__db[0].version = 9; }); await page.locator('#gwNote').fill('가짜 늦은 글'); await page.locator('#gwForm button[type=submit]').click(); await page.waitForTimeout(500);
    rec('⑤ 남이 먼저 고쳤으면 거절 · 적던 글 그대로', await page.evaluate(() => document.getElementById('gwNote') && document.getElementById('gwNote').value === '가짜 늦은 글' && window.__db[0].note === '가짜 새 글'), '');
    const ls = await page.evaluate(() => JSON.stringify(localStorage));
    rec('⑦ 이 기기 저장에 손님 이름 · 번호 없음', !/PASTGUEST|NOWGUEST|01000001111|0000-1111/.test(ls), '');
    await close(page); await page.locator('#view .grow').first().focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
    rec('① 키보드 Enter로도 열림', (await win(page)).open, '');
    errs.push(...log.filter(l => /pageerror/.test(l))); await ctx.close(); }
  { const { ctx, page, log } = await start(true); await pick(page, 'main-201|2026-11-10');
    const m = await page.evaluate(() => { const d = document.getElementById('dlg'); return { over: d.scrollWidth - d.clientWidth, h: [...d.querySelectorAll('#gwBox button')].map(x => Math.round(x.getBoundingClientRect().height)) }; });
    rec('⑦ 휴대폰: 넘침 없음 · 단추 44px 이상', m.over <= 0 && m.h.length >= 2 && m.h.every(h => h >= 44), JSON.stringify(m));
    errs.push(...log.filter(l => /pageerror/.test(l))); await ctx.close(); }
  rec('화면 오류 없음', !errs.length, errs.join(' / ') || '없음');
  await b.close(); const ok = R.every(Boolean); console.log(ok ? 'ALL PASS' : 'SOME FAIL'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
