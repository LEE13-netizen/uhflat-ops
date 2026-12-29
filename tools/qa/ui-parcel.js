// 2026-12-27 택배 보관 장부(결정 510 · 511, DB 규칙 0106, web/parcel.js) — 화면 시험. 서버 함수는 시험 안에서 대신 답한다(이름 · 번호는 지어낸 것)
//   ① 서버에 없으면 · 공용 PIN · 키핑이면 「택배」가 없음(부르지도 않음) ② 호수 / 이름 고르기 / 직접 적기로 받기 · 손님이 둘이면 물음
//   ③ 사진: 찍으면 저장까지 한 번에 · 못 올리면 택배는 남고 다시 올리기 · 볼 때 주소마다 다른 ?x=(캐시를 거치지 않음)
//   ④ 찾아감 1번(묶음 포함) · 되돌리기 ⑤ 객실 창 · 퇴실 경고 ⑥ 이름이 localStorage에 없음 ⑦ 390 · 1440 넘침 없음 · 44px
const { open, chromium, go } = require('./ui-common.js'); const S = process.env.S;
const R = []; const rec = (id, ok, note) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(note == null ? '' : note).replace(/\s+/g, ' ').slice(0, 300)}`); };
let badImg = false, LABEL = null;
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');
const fake = (page, o) => page.evaluate(o => {
  const C = window.__rpc = [], now = Date.now(), iso = h => new Date(now - h * 36e5).toISOString();
  const mk = x => Object.assign({ by: '이가짜', uid: 'u-2', st: 'held', photo: 'ok', place: '위치 1', at: iso(3), wipeAt: null }, x);
  const D = window.__pc = { list: o.empty ? [] : [mk({ id: 'a1', room: 'annex-907', guest: 'left', out: '2026-12-01', at: iso(41) }), mk({ id: 'a2', room: 'main-1001', guest: 'today', out: '2026-12-02', place: '위치 2', at: iso(20) }),
    mk({ id: 'a3', room: 'annex-1006', guest: 'stay', out: '2026-12-09', at: iso(74), photo: 'none' }), mk({ id: 'a4', room: 'annex-1006', guest: 'stay', out: '2026-12-09', at: iso(4) }),
    mk({ id: 'a5', room: null, name: '홍가짜', phone: '01000005678', place: '냉장', at: iso(1), maybe: { gid: 'g9', room: 'main-1203', ci: '2026-12-05' } }), mk({ id: 'd1', room: 'main-1105', st: 'taken', at: iso(30), endAt: iso(20), endBy: '박가짜', endUid: 'u-9', photo: 'gone' })], fail: '', up: true };
  const find = id => D.list.find(x => x.id === id), ok = d => ({ data: JSON.parse(JSON.stringify(d)), error: null }), er = (code, message, hint) => ({ data: null, error: { code, message, hint } });
  const q = { select() { return q; }, eq() { return Promise.resolve({ data: [{ user_id: o.uid, name: o.name, active: true, departments: { code: o.dept } }] }); }, order() { return Promise.resolve({ data: [] }); }, in() { return Promise.resolve({ data: [] }); } };
  window.OPS_CONFIG = Object.assign({}, window.OPS_CONFIG, { supabaseUrl: 'https://fake.test', supabaseKey: 'k' });
  window.OPS.SB = { from: () => q, auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) }, storage: { from: b => ({ upload: async (n, f) => { C.push({ fn: 'upload', args: { b, n, type: f.type, size: f.size } }); return D.up ? { data: {}, error: null } : { data: null, error: { message: 'net' } }; } }) },
    async rpc(fn, a) {
      if (/^parcel_/.test(fn)) C.push({ fn, args: a }); if (o.off || !/^parcel_/.test(fn)) return er('PGRST202', 'Could not find the function');
      if (D.fail === fn) { D.fail = ''; throw new Error('fetch failed'); }
      if (fn === 'parcel_list') return ok({ held: D.list.filter(x => x.st === 'held'), done: D.list.filter(x => x.st !== 'held'), places: ['위치 1', '위치 2', '냉장'], late: null });
      if (fn === 'parcel_room') return ok({ who: a.p_room === 'main-1203' ? [{ k: 'out', name: '김가짜', ci: '2026-11-30', out: '2026-12-02' }, { k: 'in', name: '최가짜', ci: '2026-12-02', out: '2026-12-05' }] : [{ k: 'stay', name: '정가짜', ci: '2026-12-01', out: '2026-12-04' }], place: '위치 2' });
      if (fn === 'parcel_find') return ok(/^홍/.test(a.p_q) ? [{ gid: 'g1', room: 'main-1105', name: '홍길동(가짜)', ci: '2026-12-29', out: '2027-01-02', phone4: '5678' }] : []);
      if (fn === 'parcel_add') { const p = a.p; if (find(p.id)) return ok(find(p.id)); const r = mk({ id: p.id, room: p.room || null, now: p.gid ? 'main-1105' : null, name: p.name || null, phone: p.phone || null, place: p.place, uid: o.uid, by: o.name, photo: 'none', at: new Date(Date.now()).toISOString(), guest: p.gid ? 'coming' : p.room ? 'stay' : null, out: '2026-12-04' }); D.list.push(r); return ok(r); }
      if (fn === 'parcel_shot') return ok('SEOCHO/x-' + a.p_id + '.jpg'); if (fn === 'parcel_shot_done') { find(a.p_id).photo = 'ok'; return ok(find(a.p_id)); } if (fn === 'parcel_photo') return ok('SEOCHO/x.jpg');
      if (fn === 'parcel_end') { let n = 0; const rows = a.p_ids.map(i => { const r = find(i); if (r.st === 'held') { n++; Object.assign(r, { st: a.p_st, endAt: new Date().toISOString(), endBy: o.name, endUid: o.uid, wipeAt: new Date(Date.now() + 6e5).toISOString() }); } return r; }); return ok({ n, rows }); }
      if (fn === 'parcel_undo') { Object.assign(find(a.p_id), { st: 'held', endAt: null, endBy: null, endUid: null, wipeAt: null }); return ok(find(a.p_id)); }
      if (fn === 'parcel_link') { const r = find(a.p_id); if (a.p.unlink) Object.assign(r, { room: null, now: null, guest: null, name: a.p.name || r.name }); else Object.assign(r, { now: 'main-1203', guest: 'coming', maybe: null }); return ok(r); }
      return er('XX', 'x'); } };
  window.OPS.Auth = Object.assign({ kind: 'personal', role: 'staff', owner: false, head: false, lead: false, admin: false, allowed: [o.dept], lock() {} }, o);
  window.OPS.Parcel.clear();
}, o);
const FO = { uid: 'u-1', name: '박가짜', dept: 'FO' };
const close = page => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
const arch = async page => { await close(page); await go(page, 'rooms'); await close(page); await page.waitForTimeout(500); };
// 0106을 넣기 전 하루(화면이 먼저 나감): 객실 창 · 업무 검색 · 퇴실 경고에 택배가 있는지 — 같은 물음을 서버가 있을 때도 해서 시험이 헛돌지 않게 견준다
const spots = async page => {
  await close(page); await page.evaluate(() => { const e = document.createElement('button'); e.dataset.room = 'annex-1006'; document.body.appendChild(e); e.click(); e.remove(); }); await page.waitForTimeout(500);
  const room = await page.evaluate(() => { const d = document.getElementById('dlg'); return { open: d.open && /1006/.test(d.innerText), parcel: !!document.getElementById('pcRoom') || /택배/.test(d.innerText) }; });
  await close(page); await page.click('#findBtn'); await page.waitForTimeout(250); await page.fill('#findQ', '택배'); await page.waitForTimeout(200);
  const find = await page.locator('#findList [data-find="parcel"]').count(), box = await page.locator('#findList').count(); await close(page);
  const warn = await page.evaluate(() => window.OPS.Warn.room('annex-1006', 'co').some(x => x.k === 'parcel'));
  return { open: room.open, box, room: room.parcel, find, warn };
};
const calls = (page, fn) => page.evaluate(fn => window.__rpc.filter(c => c.fn === fn).map(c => c.args), fn);
const text = (page, s) => page.locator(s).innerText().catch(() => '');
const over = page => page.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  out: [...document.querySelectorAll('#pcCard *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > innerWidth + 1; }).length,
  small: [...document.querySelectorAll('#pcCard button, #pcCard label.btn, #pcCard input:not([type=file])')].filter(e => e.offsetParent && !e.matches('.chips button') && e.getBoundingClientRect().height < 43.5).map(e => e.innerText || e.id) }));
const contrast = page => page.evaluate(() => { const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), rgb = c => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data]; };
  const lum = c => { const f = c.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  return [...document.querySelectorAll('#pcCard *')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim())).map(e => { let b = e; while (b && rgb(getComputedStyle(b).backgroundColor)[3] < 250) b = b.parentElement; const x = lum(rgb(getComputedStyle(e).color)), y = lum(b ? rgb(getComputedStyle(b).backgroundColor) : [0, 0, 0]); return [(Math.max(x, y) + .05) / (Math.min(x, y) + .05), e.innerText.slice(0, 20)]; }).filter(z => z[0] < 4.5).map(z => z[0].toFixed(2) + ' ' + z[1]); });
(async () => {
  const b = await chromium.launch();
  { const c = await b.newPage({ viewport: { width: 560, height: 400 } }); await c.setContent('<body style="margin:0;background:#b98d5b"><div style="margin:34px;background:#fff;padding:22px;font:20px sans-serif;border:2px solid #222"><b style="font-size:26px">가짜 택배 송장</b><hr>받는 분: 홍길동(가짜)<br>가짜시 가짜구 가짜로 1<br>전화: 010-0000-0000<div style="height:70px;margin-top:16px;background:repeating-linear-gradient(90deg,#111 0 3px,#fff 3px 7px,#111 7px 12px,#fff 12px 15px)"></div>0000-0000-0000</div>'); LABEL = await c.screenshot({ type: 'jpeg' }); await c.close(); }
  for (const [nm, mobile] of [['PC 1440', false], ['휴대폰 390', true]]) for (const theme of ['light', 'dark']) {
    const { ctx, page, log } = await open(b, { role: 'fo', time: '2026-12-02T10:00:00+09:00', mobile });
    await page.evaluate(() => { localStorage.setItem('opsFrameUi:lang', 'ko'); }); await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }); await page.evaluate(t => localStorage.setItem('opsFrameUi:theme', t === 'light' ? 'day' : 'dark'), theme); await page.reload(); await page.waitForTimeout(700); await page.addStyleTag({ content: '#conn{display:none!important}' });
    await ctx.route('https://fake.test/**', r => { log.push('img ' + r.request().url()); return r.fulfill({ status: 200, contentType: 'image/jpeg', body: badImg ? Buffer.from('not an image') : LABEL, headers: { 'access-control-allow-origin': '*' } }); });
    if (theme === 'light' && !mobile) {
      await fake(page, Object.assign({ off: true }, FO)); await arch(page); rec('① 서버에 없으면(0106 전) 「택배」 칸 없음 · 목록을 한 번만 물음', !(await page.locator('[data-ak="parcel"]').count()) && (await calls(page, 'parcel_list')).length === 1, '');
      const no = await spots(page); rec('① 서버에 없으면(0106 전) 객실 창 · 업무 검색 · 퇴실 경고에도 택배 없음 · 더 묻지 않음', no.open && no.box === 1 && !no.room && !no.find && !no.warn && (await calls(page, 'parcel_list')).length === 1, JSON.stringify(no));
      await fake(page, FO); await arch(page); const yes = await spots(page); rec('① 견줌: 서버에 있으면 세 곳 모두에 나옴', yes.open && yes.room && yes.find === 1 && yes.warn, JSON.stringify(yes));
      await fake(page, Object.assign({}, FO, { kind: 'legacy' })); await arch(page); rec('① 공용 PIN: 없음 · 부르지 않음', !(await page.locator('[data-ak="parcel"]').count()) && !(await page.evaluate(() => window.__rpc.length)), '');
      await fake(page, Object.assign({}, FO, { dept: 'HK' })); await arch(page); rec('① 키핑 계정: 없음 · 부르지 않음', !(await page.locator('[data-ak="parcel"]').count()) && !(await page.evaluate(() => window.__rpc.length)), '');
    }
    await fake(page, FO); await arch(page); await page.locator('#view [data-ak="parcel"]').click(); await page.waitForTimeout(400); const T = nm + ' ' + theme;
    if (mobile) { const y = await page.evaluate(async () => { scrollTo(0, 0); [...document.querySelectorAll('[data-ak="lost"]')].pop().click(); await new Promise(r => setTimeout(r, 300)); scrollTo(0, 0); [...document.querySelectorAll('.abar [data-ak="parcel"]')].pop().click(); await new Promise(r => setTimeout(r, 500)); const q = document.getElementById('pcQ').getBoundingClientRect(), sv = [...document.querySelectorAll('.pcsave .btn')].pop().getBoundingClientRect(); return [Math.round(q.top), Math.round(sv.bottom), innerHeight]; });
      rec(`⑦ ${T} 「택배」를 누르면 받기 칸이 첫 화면에`, y[0] > 0 && y[1] < y[2], y.join(' ')); if (S) await page.screenshot({ path: `${S}/shots/parcel-open-m-${theme}.png` }); await page.evaluate(() => scrollTo(0, 0)); }
    if (S) await page.screenshot({ path: `${S}/shots/parcel-list-${mobile ? 'm' : 'pc'}-${theme}.png`, fullPage: true });
    let o = await over(page); rec(`⑦ ${T} 넘침 없음 · 누르는 칸 44px`, o.over <= 0 && !o.out && !o.small.length, JSON.stringify(o));
    const cr = await contrast(page); rec(`⑦ ${T} 글자 대비 4.5`, !cr.length, cr.join(' | '));
    await page.locator('#pcQ').fill('1203'); await page.waitForTimeout(900); let c = await text(page, '#pcCand'); const two = await page.locator('#pcCand [data-pc="cand"]').count() > 1;
    if (two) { await page.locator('#pcCand [data-pc="cand"]', { hasText: '본관 1203' }).click(); await page.waitForTimeout(300); c = await text(page, '#pcCand'); }
    rec(`② ${T} 호수 → 손님이 둘이면 누구 것인지 물음`, /누구 택배인가요/.test(c) && /오늘 나갈 손님/.test(c) && /오늘 들어올 손님/.test(c), c);
    if (S) await page.screenshot({ path: `${S}/shots/parcel-who-${mobile ? 'm' : 'pc'}-${theme}.png` });
    if (theme === 'light') {
      await page.locator('[data-pc="save"]').click(); await page.waitForTimeout(200); rec(`② ${T} 고르지 않으면 저장하지 않고 알려 줌`, !(await calls(page, 'parcel_add')).length && /어느 손님/.test(await text(page, '#pcMsg')), await text(page, '#pcMsg'));
      await page.locator('[data-pc="k"]', { hasText: '김가짜' }).click(); await page.locator('[data-pcfile="new"]').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: JPG }); await page.waitForTimeout(900);
      let A = await calls(page, 'parcel_add'), U = await calls(page, 'upload'); rec(`③ ${T} 사진을 찍으면 저장 · 올리기 · 확인까지 한 번에`, A.length === 1 && A[0].p.room === 'main-1203' && A[0].p.k === 'out' && A[0].p.place === '위치 2' && U.length === 1 && U[0].b === 'parcel-photos' && U[0].type === 'image/jpeg' && (await calls(page, 'parcel_shot_done')).length === 1 && /사진과 함께 저장/.test(await text(page, '#pcMsg')), JSON.stringify(A));
      await page.locator('#pcQ').fill('홍길'); await page.waitForTimeout(800); await page.locator('#pcCand [data-pc="cand"]').first().click(); await page.waitForTimeout(200); if (S) await page.screenshot({ path: `${S}/shots/parcel-name-${mobile ? 'm' : 'pc'}-${theme}.png` });
      await page.locator('[data-pc="save"]').click(); await page.waitForTimeout(400); A = await calls(page, 'parcel_add'); rec(`② ${T} 이름으로 앞으로 올 예약을 골라 저장`, A[1] && A[1].p.gid === 'g1' && !A[1].p.name, JSON.stringify(A[1]));
      await page.locator('#pcQ').fill('새손님가짜'); await page.waitForTimeout(800); const f = await text(page, '#pcCand'); await page.locator('#pcPhone').fill('010-0000-1234'); await page.evaluate(() => { window.__pc.fail = 'parcel_add'; });
      await page.locator('[data-pc="save"]').click(); await page.waitForTimeout(400); const m1 = await text(page, '#pcMsg'), v1 = await page.locator('#pcQ').inputValue(), v2 = await page.locator('#pcPhone').inputValue(); await page.locator('[data-pc="save"]').click(); await page.waitForTimeout(400);
      A = await calls(page, 'parcel_add'); rec(`② ${T} 목록에 없어도 적은 그대로 저장 · 끊겼다 다시 눌러도 같은 번호(두 번 저장 안 됨) · 쓴 글 남음`, /손님 목록에 없습니다/.test(f) && /다시 눌러/.test(m1) && v1 === '새손님가짜' && v2 === '010-0000-1234' && A.length === 4 && A[2].p.id === A[3].p.id && A[3].p.name === '새손님가짜' && A[3].p.phone === '010-0000-1234', JSON.stringify(A.slice(2)));
      await page.evaluate(() => { window.__pc.up = false; }); await page.locator('#pcQ').fill('사진실패가짜'); await page.waitForTimeout(700); await page.locator('[data-pcfile="new"]').setInputFiles({ name: 'a.jpg', mimeType: 'image/jpeg', buffer: JPG }); await page.waitForTimeout(700);
      const m2 = await text(page, '#pcMsg'); await page.evaluate(() => { window.__pc.up = true; }); await page.locator('[data-pc="again"]').click(); await page.waitForTimeout(500); rec(`③ ${T} 사진만 못 올리면 택배는 남고 [사진 다시 올리기] 1번`, /저장했지만 사진을 못/.test(m2) && (await calls(page, 'parcel_add')).length === 5 && !(await page.locator('[data-pc="again"]').count()), m2);
      const zv = () => page.evaluate(() => { const v = window.OPS.PhotoView, on = v.on(); v.close(); return on; }); // 605: [송장 보기] = 전체 화면 보기로 바로 열림
      await page.locator('[data-pc="show"][data-v="a1"]').click(); await page.waitForTimeout(400); const z1 = await zv(); const im = await page.locator('.pcph').count(); await page.locator('[data-pc="show"][data-v="a1"]').click(); await page.waitForTimeout(200); await page.locator('[data-pc="show"][data-v="a1"]').click(); await page.waitForTimeout(400); await zv();
      const X = log.filter(l => /^img /.test(l)).map(l => (l.match(/\?x=([\w-]+)/) || [])[1]); rec(`③ ${T} 송장 보기 → 전체 화면 보기 · 볼 때마다 다른 주소(?x=)`, z1 && im === 1 && X.length === 2 && X[0] && X[1] && X[0] !== X[1], X.join(' '));
      if (S) { await page.locator('.pcph').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${S}/shots/parcel-photo-${mobile ? 'm' : 'pc'}-${theme}.png` }); }
      badImg = true; await page.locator('[data-pc="show"][data-v="a1"]').click(); await page.waitForTimeout(200); await page.locator('[data-pc="show"][data-v="a1"]').click(); await page.waitForTimeout(500); badImg = false; rec(`③ ${T} 깨진 사진은 빈칸 대신 글`, /사진을 열 수 없습니다/.test(await text(page, '#pcCard')) && !(await page.locator('.pcph').count()), ''); await page.locator('[data-pc="show"][data-v="a1"]').click(); await page.waitForTimeout(200);
      const held = async () => +((await page.locator('#pcCard h2 .c').innerText()).match(/\d+/) || [0])[0], n0 = await held();
      await page.locator('[data-pc="end"]', { hasText: '2개 찾아감' }).click(); await page.waitForTimeout(400); let E = await calls(page, 'parcel_end'); rec(`④ ${T} 한 방 2개를 1번에 찾아감`, E.length === 1 && E[0].p_ids.length === 2 && E[0].p_st === 'taken' && /10분 뒤 지워/.test(await text(page, '#pcMsgL')) && await held() === n0 - 2, JSON.stringify(E));
      const inv = await page.locator('#pcMsgL .pcmsg').evaluate(e => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }); rec(`④ ${T} 누른 뒤 알림이 화면 안에 보임`, inv, '');
      if (S) await page.locator('#pcCard .pclist').evaluate(e => e.scrollIntoView({ block: 'start' })).then(() => page.waitForTimeout(200)).then(() => page.screenshot({ path: `${S}/shots/parcel-end-${mobile ? 'm' : 'pc'}-${theme}.png` }));
      await page.locator('[data-pc="undoall"]').click(); await page.waitForTimeout(400); rec(`④ ${T} 바로 [되돌리기]`, (await calls(page, 'parcel_undo')).length === 2 && await page.locator('[data-pc="end"]', { hasText: '2개 찾아감' }).count() === 1, '');
      rec(`④ ${T} 남이 끝낸 것에는 [되돌리기] 없음`, !(await page.locator('[data-pc="undo"][data-v="d1"]').count()), '');
      await page.locator('[data-pc="maybe"]').click(); await page.waitForTimeout(300); rec(`② ${T} 이름 같은 예약은 [이 손님 맞음]으로 이음`, ((await calls(page, 'parcel_link'))[0] || { p: {} }).p.gid === 'g9', '');
      await page.locator('[data-pc="more"][data-v="a2"]').click(); await page.locator('[data-pc="lk"][data-v="a2"]').click(); await page.locator('#pcLk').fill('다른가짜'); await page.locator('[data-pc="unlink"]').click(); await page.waitForTimeout(300); const L2 = (await calls(page, 'parcel_link'))[1]; rec(`② ${T} 잘못 이은 것 풀기`, L2 && L2.p.unlink === true && L2.p.name === '다른가짜', JSON.stringify(L2));
      await page.evaluate(() => { const e = document.createElement('button'); e.dataset.room = 'annex-1006'; document.body.appendChild(e); e.click(); e.remove(); }); await page.waitForTimeout(500); const rt = await text(page, '#pcRoom'); if (S) { await page.locator('#pcRoom').scrollIntoViewIfNeeded(); await page.screenshot({ path: `${S}/shots/parcel-room-${mobile ? 'm' : 'pc'}-${theme}.png` }); }
      rec(`⑤ ${T} 객실 창에 보관 중인 택배 · [택배 받기]`, /보관 중인 택배/.test(rt) && /2개 찾아감/.test(rt) && /택배 받기/.test(rt), rt);
      await page.locator('#pcRoom [data-pc="recv"]').click(); await page.waitForTimeout(500); rec(`⑤ ${T} [택배 받기] → 그 방이 골라진 채 택배 칸`, /신관 1006호/.test(await text(page, '#pcCand')) && !(await page.evaluate(() => document.getElementById('dlg').open)), await text(page, '#pcCand'));
      const w = await page.evaluate(() => [window.OPS.Warn.room('annex-1006', 'co'), window.OPS.Warn.room('annex-907', 'co'), window.OPS.Warn.room('annex-1006', 'start')].map(L => L.filter(x => x.k === 'parcel').map(x => x.ko).join())); rec(`⑤ ${T} 퇴실 처리 때만 "택배 보관 중" 경고`, /택배 2개를 보관 중/.test(w[0]) && !w[1] && !w[2], w.join(' | '));
      const ls = await page.evaluate(() => JSON.stringify(localStorage)); rec(`⑥ ${T} 손님 이름 · 번호가 이 기기 저장에 없음`, !/새손님가짜|홍가짜|00005678/.test(ls), '');
      o = await over(page); rec(`⑦ ${T} 일한 뒤에도 넘침 없음 · 44px`, o.over <= 0 && !o.out && !o.small.length, JSON.stringify(o));
      await page.evaluate(() => window.OPS.Parcel.clear()); rec(`⑥ ${T} 로그아웃하면 목록이 비워짐`, await page.evaluate(() => window.OPS.Parcel.count() === 0 && !window.OPS.Parcel.on()), '');
    }
    const bad = log.filter(l => /pageerror|^error/.test(l) && !/ERR_|Failed to load/.test(l)); rec(`⑦ ${T} 화면 오류 없음`, !bad.length, bad.join(' ; ')); await ctx.close();
  }
  await b.close(); const n = R.filter(x => !x).length; console.log(n ? `결과: 실패 ${n}` : '결과: ALL PASS'); process.exit(n ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
