// 2026-12-21 대표 결정 419 = 가(Ops 11기 전달): 손님 장부 줄을 누르면(12/27부터 손님 창) 「이 투숙 기간 기록」 — 화면 시험(가짜 자료)
//   ① 특이사항(note) 한 줄 · 기록 0건이면 "이 기간 기록 없음"
//   ② 30박 손님: 앞 손님(입실일 15:00 전) · 뒤 손님(퇴실 처리 시각 뒤) 기록이 섞이지 않음 — 경계일은 시각으로 나눔
//   ③ 룸체인지: OPS 등록(rmChg) 옛 방 → 새 방 구간을 이어 붙임 · 같은 예약번호의 다른 방 줄(예약표가 나눈 것)도 합침
//   ④ 인수인계(남긴 일 호수) · 채팅(글 안 호수) 포함 · 목록 줄에 손님 이름 없음 · 20건 + [더 보기]
//   ⑤ 누르면 기존 창(업무 창 · 분실물 칸) ⑥ 휴대폰 390 · PC 1440 넘침 없음 · 줄 44px
// 서버 함수(guest_search · guest_get)와 채팅 읽기는 시험 안에서 대신 답한다. 이름 · 번호 · 기록은 지어낸 것
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 320)}`); };
const T = s => new Date(s + '+09:00').getTime();
const P = 'p1';
const ROWS = [
  { room: 'main-201', ci: '2026-12-01', out: '2026-12-31', nights: 30, name: '가짜장기손님', resLast4: '0001', platform: '플랫폼가', state: 'stay', hasPhone: false, sheetPos: '본관 12' },
  { room: 'main-203', ci: '2026-12-05', out: '2026-12-06', nights: 1, name: '가짜짧은손님', resLast4: '0009', platform: null, state: 'out', hasPhone: false, sheetPos: null }
];
const SAME = { room: 'main-301', ci: '2026-11-28', out: '2026-12-01', nights: 3, name: '가짜장기손님', resLast4: '0001', platform: '플랫폼가', state: 'out', hasPhone: false, sheetPos: '본관 40' };
// 뒤 4자리는 같지만 플랫폼이 다른 줄 = 다른 예약(합치면 안 됨)
const OTHER = { room: 'main-302', ci: '2026-12-10', out: '2026-12-12', nights: 2, name: '가짜다른손님', resLast4: '0001', platform: '플랫폼나', state: 'out', hasPhone: false, sheetPos: null };
const FULL = {
  'main-201|2026-12-01': { room: 'main-201', ci: '2026-12-01', out: '2026-12-31', name: '가짜장기손님', resNo: 'ZZ-7000001', phone1: null, version: 1, state: 'stay', gone: false, phoneGone: false, note: '가짜 특이사항 — 엘리베이터 가까운 방 요청', noteAt: '2026-12-02T10:00:00+09:00' },
  'main-203|2026-12-05': { room: 'main-203', ci: '2026-12-05', out: '2026-12-06', name: '가짜짧은손님', resNo: 'ZZ-7000009', phone1: null, version: 1, state: 'out', gone: false, phoneGone: false, note: null }
};
function seedDocs() {
  const tasks = {}, deliv = {}, lost = {}, svc = {}, hv = {};
  const task = (id, rid, no, title, at, o) => { tasks[id] = Object.assign({ propertyId: P, kind: 'issue', detail: '', room: no, building: 'main', roomId: rid, fromDept: 'FO', toDept: 'FM', priority: '일반', by: '가짜직원', uid: 'u-x', role: 'FO', title, status: '완료', createdAt: at, updatedAt: at, doneAt: at + 600e3 }, o || {}); };
  task('t-prev', 'main-201', '201', '앞손님-전날업무', T('2026-11-30T10:00:00'));
  task('t-prev2', 'main-201', '201', '앞손님-입실날아침', T('2026-12-01T10:00:00'));
  task('t-in1', 'main-201', '201', '이손님-입실날오후', T('2026-12-01T16:00:00'));
  task('t-after', 'main-201', '201', '옮긴뒤-옛방업무', T('2026-12-21T10:00:00'));
  task('t-new1', 'main-202', '202', '이손님-새방업무', T('2026-12-22T09:00:00'));
  task('t-new2', 'main-202', '202', '이손님-퇴실날아침', T('2026-12-31T10:00:00'));
  task('t-next', 'main-202', '202', '뒤손님-퇴실뒤', T('2026-12-31T12:00:00'));
  task('t-same', 'main-301', '301', '이손님-앞방업무', T('2026-11-29T11:00:00'));
  for (let d = 2; d <= 16; d++) { const ds = '2026-12-' + String(d).padStart(2, '0');
    deliv['d' + d] = { propertyId: P, date: ds, roomId: 'main-201', b: 'main', building: '본관', no: '201', items: {}, tasks: {}, other: '생수 ' + d, method: '', at: T(ds + 'T19:00:00'), by: '가짜프론트', uid: 'u-f', role: 'FO', done: { at: T(ds + 'T19:30:00'), by: '가짜키핑', uid: 'u-h', role: 'HK' } }; }
  lost['l1'] = { propertyId: P, date: '2026-12-10', roomId: 'main-201', b: 'main', building: '본관', no: '201', item: '가짜 충전기', place: '프론트', photo: false, status: '보관', at: T('2026-12-10T13:00:00'), by: '가짜키핑', uid: 'u-h', role: 'HK', log: [] };
  svc['2026-12-20__main-201'] = { date: '2026-12-20', roomId: 'main-201', propertyId: P, updatedAt: T('2026-12-20T14:00:00'), rmChg: { at: T('2026-12-20T14:00:00'), by: '가짜프론트', uid: 'u-f', role: 'FO', to: 'main-202', why: 'retouch', live: true } };
  svc['2026-12-31__main-202'] = { date: '2026-12-31', roomId: 'main-202', propertyId: P, updatedAt: T('2026-12-31T10:30:00'), co: { at: T('2026-12-31T10:30:00'), by: '가짜프론트', uid: 'u-f', role: 'FO' } };
  hv['h1'] = { propertyId: P, dept: 'FO', date: '2026-12-12', at: T('2026-12-12T08:00:00'), by: '가짜야간', uid: 'u-n', role: 'FO', memo: { hand: '가짜 메모' }, leftTotal: 1, left: [{ label: '재실 안내 안 보낸 방', n: 1, nos: ['201'] }], other: [], rule: 3 };
  hv['h2'] = { propertyId: P, dept: 'FO', date: '2026-12-13', at: T('2026-12-13T08:00:00'), by: '가짜야간', uid: 'u-n', role: 'FO', memo: '', leftTotal: 1, left: [{ label: '다른 방', n: 1, nos: ['1201'] }], other: [], rule: 3 };   // 1201 ≠ 201(뒷자리만 같은 것은 빼야 함)
  return { tasks, deliveries: deliv, lostFound: lost, roomSvc: svc, handovers: hv };
}
const seedIn = async page => { await page.evaluate(docs => { for (const c in docs) { const cur = JSON.parse(localStorage.getItem('opsFrame:v1:' + c) || '{}'); localStorage.setItem('opsFrame:v1:' + c, JSON.stringify(Object.assign(cur, docs[c]))); } }, seedDocs()); await page.reload(); await page.waitForTimeout(900); };
const login = (page, o) => page.evaluate(([o, ROWS, FULL, SAME, OTHER]) => {
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: o.uid, name: o.name, active: true, departments: { code: o.dept } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  const C = window.__rpc = [];
  window.OPS.SB = { from: () => q, async rpc(fn, args) {
    C.push({ fn, args });
    if (fn === 'guest_search') { const rows = args.p_q ? [] : [...ROWS, SAME, OTHER]; return { data: { rows, more: false, total: rows.length, offset: 0, stale: false }, error: null }; }
    if (fn === 'guest_get') return { data: { row: FULL[args.p_room + '|' + args.p_date] || null, stale: false, coFail: 0 }, error: null };
    return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
  } };
  window.__chatQ = [];
  window.OPS.ChatData = window.OPS.ChatData || {}; window.OPS.ChatData.room = async (rid, f, t) => { window.__chatQ.push([rid, f, t]);
    const all = [{ id: 901, at: '2026-12-18T09:00:00+09:00', kind: 'user', body: '201 수건 더 부탁(가짜)', name: '가짜직원', rooms: ['main-201'] },
      { id: 902, at: '2026-12-18T09:01:00+09:00', kind: 'auto', body: '자동 글', name: '', rooms: ['main-201'] }];
    return all.filter(m => m.rooms.includes(rid) && new Date(m.at).getTime() >= f && new Date(m.at).getTime() < t); };
  window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o);
  if (window.OPS.Guest) window.OPS.Guest.clear();
}, [o, ROWS, FULL, SAME, OTHER]);
const closeDlg = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const toGuest = async page => { await go(page, 'rooms'); await closeDlg(page); await page.locator('#view [data-ak="guest"]').click(); await page.waitForTimeout(600); };
const stay = page => page.evaluate(() => { const s = document.querySelector('#dlg[open] .gstay'); const d = document.getElementById('gwBox');
  return s ? { h4: s.querySelector('h4').innerText, rows: [...s.querySelectorAll('.gstl > li')].map(li => li.innerText.replace(/\s+/g, ' ').trim()), text: s.innerText, more: (s.querySelector('[data-gsmore]') || {}).innerText || '', none: !!s.querySelector('.gsnone'), det: d ? d.innerText : '',
    hs: [...s.querySelectorAll('.gsl, [data-gsmore]')].map(x => Math.round(x.getBoundingClientRect().height)), over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    out: [...s.querySelectorAll('.gsl')].some(x => x.getBoundingClientRect().right > document.documentElement.clientWidth + 1) } : { det: d ? d.innerText : '' }; });
const expand = async (page, k) => { await closeDlg(page); await page.locator(`#view .grow[data-gx="${k}"]`).click(); await page.waitForTimeout(1200); };

(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [nm, size] of [['PC 1440', { width: 1440, height: 900 }], ['휴대폰 390', { width: 390, height: 844 }]]) {
    const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-31T13:00:00+09:00', mobile: size.width < 500 });
    await page.setViewportSize(size); await seedIn(page); await login(page, { uid: 'u-f', name: '가짜프론트', dept: 'FO' }); await closeDlg(page); await toGuest(page);
    await expand(page, 'main-201|2026-12-01'); let v = await stay(page);
    if (nm === 'PC 1440') {
      rec('① 특이사항 한 줄', /가짜 특이사항 — 엘리베이터 가까운 방 요청/.test(v.det), v.det.slice(0, 200));
      rec('① 「이 투숙 기간 기록 n건」 머리 · 경계일 안내 한 줄', /이 투숙 기간 기록 \d+건/.test(v.h4 || '') && /같은 날 퇴실 · 입실이 겹친 방은 시각으로 나눕니다/.test(v.text || ''), v.h4);
      rec(`⑥ ${nm}: 줄 · [더 보기] 44px 이상`, v.hs && v.hs.length >= 10 && v.hs.every(h => h >= 44) && v.over <= 0, JSON.stringify(v.hs && v.hs.slice(0, 6)));
      const n0 = +((v.h4 || '').match(/(\d+)건/) || [])[1];
      rec('④ 20건 + [더 보기]', v.rows.length === 20 && n0 > 20 && /더 보기/.test(v.more), `${v.rows.length} / ${n0} · ${v.more}`);
      await page.locator('#dlg [data-gsmore]').click(); await page.waitForTimeout(400); v = await stay(page);
      rec('④ [더 보기] → 전부', v.rows.length === n0 && !v.more, v.rows.length);
      const all = (v.text || '');
      rec('② 앞 손님 기록 빠짐(전날 · 입실날 15:00 전)', !/앞손님-전날업무|앞손님-입실날아침/.test(all), '');
      rec('② 입실날 15:00 뒤 기록 들어감', /이손님-입실날오후/.test(all), '');
      rec('②③ 룸체인지 뒤 옛 방 기록 빠짐 · 새 방 기록 들어감', !/옮긴뒤-옛방업무/.test(all) && /이손님-새방업무/.test(all), '');
      rec('② 퇴실날: 퇴실 처리(10:30) 전 들어감 · 뒤 손님(12:00) 빠짐', /이손님-퇴실날아침/.test(all) && !/뒤손님-퇴실뒤/.test(all), '');
      rec('③ 같은 예약번호의 다른 방 줄(301) 기록 합침 · "룸체인지 포함" 줄에 세 방', /이손님-앞방업무/.test(all) && /룸체인지 포함:.*301호.*201호.*202호/.test(all), (all.match(/룸체인지 포함:[^\n]*/) || [''])[0]);
      rec('④ 인수인계(남긴 일 호수 201) 들어감 · 1201 인수인계는 빠짐', (all.match(/인수인계/g) || []).length >= 2 && v.rows.filter(r => /인수인계/.test(r)).length <= 1, v.rows.filter(r => /인수인계/.test(r)).join(' / '));
      rec('④ 채팅: 사람 글만(자동 글 빠짐) — 글 안 호수로 찾음', /201 수건 더 부탁\(가짜\)/.test(all) && !/자동 글/.test(all) && (await page.evaluate(() => window.__chatQ.every(q => /^main-/.test(q[0])))), '');
      rec('④ 목록 줄에 손님 이름 없음', !v.rows.some(r => /가짜장기손님/.test(r)), '');
      const C = await page.evaluate(() => window.__rpc.filter(c => c.fn === 'guest_search' && c.args.p_q).map(c => c.args));
      rec('③ 펼쳐도 손님 찾기를 다시 부르지 않음(받은 목록에서 같은 예약번호 줄을 고름) · 플랫폼 다른 302호는 안 합침', C.length === 0 && !/302호/.test(all), JSON.stringify(C));
      // ⑤ 누르면 기존 창
      await page.locator('#dlg .gstay .gsl[data-open="t-in1"]').click(); await page.waitForTimeout(500);
      const dlg = await page.evaluate(() => { const d = document.getElementById('dlg'); return d && d.open ? d.innerText : ''; });
      rec('⑤ 업무 줄 → 업무 창', /이손님-입실날오후/.test(dlg), dlg.slice(0, 80)); await page.locator('#backGw').click({ timeout: 4000 }); await page.waitForTimeout(500);
      rec('⑤ [← 손님 정보로] → 같은 손님 창', /가짜장기손님/.test((await stay(page)).det), '');
      await page.locator('#dlg .gstay .gsl[data-gslost]').click(); await page.waitForTimeout(500);
      const lc = await page.evaluate(() => (document.getElementById('lostCard') || {}).innerText || '');
      rec('⑤ 분실물 줄 → 분실물 칸(그 객실 · 날짜로 거름)', /가짜 충전기/.test(lc), lc.slice(0, 120));
      await toGuest(page);
      await expand(page, 'main-203|2026-12-05'); v = await stay(page);
      rec('① 기록 0건 손님 → "이 기간 기록 없음" · 특이사항 줄 없음', v.none && /이 기간 기록 없음/.test(v.text) && !/가짜 특이사항/.test(v.det), v.text);
    } else {
      rec('⑥ 휴대폰 390: 넘침 없음 · 줄 칸 화면 안', v.over <= 0 && !v.out, JSON.stringify({ over: v.over }));
      rec(`⑥ ${nm}: 줄 · [더 보기] 44px 이상`, v.hs && v.hs.length >= 10 && v.hs.every(h => h >= 44), JSON.stringify(v.hs && v.hs.slice(0, 6)));
    }
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/gstay-' + size.width + '.png', fullPage: true });
    errs.push(...log.filter(l => /pageerror/.test(l))); await ctx.close();
  }
  rec('화면 오류 없음', !errs.length, errs.join(' / ') || '없음');
  await b.close();
  const ok = R.every(Boolean); console.log(ok ? 'ALL PASS' : 'SOME FAIL'); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
