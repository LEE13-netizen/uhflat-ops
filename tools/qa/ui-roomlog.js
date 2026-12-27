// 2026-12-27 대표 결정 553(그림대로): 보관함 「객실 기록」(하루치를 호수마다 한 줄로) + 객실 이력 「이번 투숙」의 룸체인지 잇기 — js/app.js logArch · rsSegs, web/room-stay.js
//   ① 프론트: 칸이 있고 그날 기록이 호수마다 · 합계 · 「기록 없음」과 「안 함」 구분 · 거르기 · 7일은 호수를 끝까지 · 어제로 넘기기 · 손님 정보 칸 없음
//   ② 휴대폰: 거르기가 접혀 있고 펴짐 · 「청소 기록 없음」이 보임 · 44px · 넘침 0   ③ 영어 화면에 한글이 남지 않음(사람이 쓴 글 · 이름 제외)
//   ⑥ 커맨드 센터 배치도(새 배치 541이 켜져 있으면 그 방)에서 방을 눌러 연 객실 창에도 같은 「객실 이력」 — PC · 휴대폰
//   ④ 키핑 부서장은 자기 동만 · 시설 부서장은 두 동 · 메이드 단순 화면에는 보관함이 없음   ⑤ 룸체인지한 손님: 옛 방 기록이 이어짐
// 보지 못하는 것: 실제 서버(기록이 많을 때 속도) · 실제 휴대폰 · 실제 계정. 이름 · 기록은 지어낸 것
const { open, chromium, go } = require('./ui-common.js');
const R = []; const rec = (id, ok, n) => { R.push(!!ok); console.log(`[${ok ? 'PASS' : 'FAIL'}] ${id} — ${String(n == null ? '' : n).replace(/\s+/g, ' ').slice(0, 300)}`); };
const D = '2026-12-02', Y = '2026-12-01', P = 'p1', T = s => new Date(s + ':00+09:00').getTime();
const hk = (t, o) => Object.assign({ at: T(t), by: '가짜키핑', uid: 'h1', role: 'HK' }, o), fo = (t, o) => Object.assign({ at: T(t), by: '가짜프론트', uid: 'f1', role: 'FO' }, o);
const svc = {}, S1 = (d, rid, o) => { svc[d + '__' + rid] = Object.assign({ date: d, roomId: rid, propertyId: P, updatedAt: T(d + 'T07:00') }, o); };
const each = { large: 2, small: 2, ln: 'std', lnc: { m: 'each', dev: [], cnt: [] } };
S1(D, 'main-201', { sent: fo(D + 'T06:35', { via: '문자' }), reply: fo(D + 'T06:40', { type: 'time', window: '10:00~12:00', kinds: ['정비'], items: '' }), start: hk(D + 'T07:12'), done: hk(D + 'T07:41', Object.assign({ kind: '재실청소', dirty: true }, each)), lnAdd: [hk(D + 'T07:45', { large: 1 })] });
S1(D, 'main-203', { reply: fo(D + 'T06:50', { type: 'refuse', window: '', items: '' }) });
S1(D, 'annex-1001', { done: fo(D + 'T07:50', { kind: '재실청소', small: 0, large: 0 }) });
S1(Y, 'main-201', { start: hk(Y + 'T10:00'), done: hk(Y + 'T10:30', { kind: '재실청소', large: 2, small: 2, ln: 'std', lnc: { m: 'std' } }) });
// 룸체인지: 204에 11/28부터 묵던 손님이 11/30 14:10에 205로
S1('2026-11-29', 'main-204', { start: hk('2026-11-29T10:00'), done: hk('2026-11-29T10:25', Object.assign({ kind: '재실청소' }, each)) });
S1('2026-11-30', 'main-204', { rmChg: fo('2026-11-30T14:10', { to: 'main-205', live: true, why: 'fix' }) });
S1(Y, 'main-205', { start: hk(Y + 'T11:00'), done: hk(Y + 'T11:20', Object.assign({ kind: '재실청소' }, each)) });
const dv = (rid, no, t, items, x) => Object.assign({ propertyId: P, date: D, roomId: rid, b: rid.split('-')[0], building: rid[0] === 'm' ? '본관' : '신관', no, items, tasks: {}, other: '', method: 'hang' }, fo(t), x);
const tk = (rid, no, t, title, o) => Object.assign({ propertyId: P, kind: 'repair', detail: '상세비밀XYZ', room: no, building: rid.split('-')[0], roomId: rid, fromDept: 'HK', toDept: 'FM', priority: '일반', by: '가짜키핑', uid: 'h1', role: 'HK', title, status: '접수', createdAt: T(t), updatedAt: T(t) }, o);
const DOCS = { roomSvc: svc, deliveries: { d1: dv('main-201', '201', D + 'T07:02', { water: 2 }, { done: hk(D + 'T07:15') }), d2: dv('main-206', '206', D + 'T07:30', { blanket: 1 }, { fail: hk(D + 'T07:44', { why: '여분 없음' }) }), d3: dv('main-208', '208', D + 'T07:31', { tissue: 1 }, {}) },
  tasks: { t1: tk('main-206', '206', D + 'T07:05', '가짜제목 에어컨'), t2: tk('annex-1001', '1001', Y + 'T20:00', '가짜제목 전등', { status: '완료', doneAt: T(D + 'T07:20'), updatedAt: T(D + 'T07:20') }) },
  lostFound: { l1: { propertyId: P, date: D, roomId: 'annex-1001', b: 'annex', building: '신관', no: '1001', item: '가짜물건', place: '가짜장소', photo: false, status: '보관', at: T(D + 'T07:32'), by: '가짜키핑', uid: 'h1', role: 'HK', log: [] } } };
const SHEET = { 'main-201': '재실청소', 'main-203': '재실청소', 'main-206': '재실청소', 'main-207': '전체재실', 'annex-1001': '재실청소', 'annex-1002': '재실청소' };
async function start(b, o, ls) {
  const r = await open(b, o);
  await r.page.evaluate(([docs, D, sheet, ls]) => { const K = 'opsFrame:v1:', g = c => JSON.parse(localStorage.getItem(K + c) || '{}'), p = (c, v) => localStorage.setItem(K + c, JSON.stringify(v));
    p('roomSvc', docs.roomSvc); ['deliveries', 'tasks', 'lostFound'].forEach(c => p(c, docs[c])); const rd = g('roomDays'); rd[D].cleanSheet = sheet; rd[D].rooms['main-205'] = { stay: '연박' }; p('roomDays', rd);
    const si = g('stayIndex'); si.main.rooms['main-204'] = [['2026-11-28', '2026-11-30']]; si.main.rooms['main-205'] = [['2026-11-30', '2026-12-05']]; p('stayIndex', si);
    Object.entries(ls || {}).forEach(([k, v]) => localStorage.setItem('opsFrameUi:' + k, v)); }, [DOCS, D, SHEET, ls || {}]);
  await r.page.reload(); await r.page.waitForTimeout(900); const pk = r.page.locator('#lock button:visible', { hasText: { fo: '프론트', hk: '키핑', fm: '시설' }[o.role] }).first(); if (await pk.count()) { await pk.click(); await r.page.waitForTimeout(500); }
  await shut(r.page); return r;
}
const shut = async page => { await page.evaluate(() => { const d = document.getElementById('dlg'); if (d && d.open) d.close(); }); await page.waitForTimeout(150); };
const openLog = async page => { await go(page, 'rooms'); await shut(page); const c = page.locator('#view [data-ak="log"]'); if (!await c.count()) return false; await c.click(); await page.waitForTimeout(700); return true; };
const info = page => page.evaluate(() => { const C = document.getElementById('logCard'); if (!C) return null; const t = x => (x ? x.innerText : '').replace(/\s+/g, ' ').trim();
  return { rows: [...C.querySelectorAll('.rlr')].map(r => ({ no: t(r.querySelector('.rlno')), t: t(r), none: [...r.querySelectorAll('.rsn')].some(x => x.getBoundingClientRect().height > 0) })), sum: t(C.querySelector('.rlsum')), none: t(C.querySelector('.rlnone summary')), empty: t(C.querySelector('.empty')), text: C.innerText, over: document.documentElement.scrollWidth - innerWidth,
    low: [...C.querySelectorAll('button, input')].filter(x => { const h = x.getBoundingClientRect().height; return h && h < 44; }).map(x => t(x) || x.id), rlb: C.querySelectorAll('[data-rlb]').length, fix: t(C.querySelector('.bfix')) }; });
const row = (i, no) => (i.rows.find(r => r.no === no) || { t: '', none: false });
// 영어 화면에 남은 한글: 번역하지 않는 칸(data-noi18n)과 사람 글을 뺀 글자
const leftKo = (page, sel) => page.evaluate(sel => { const C = document.querySelector(sel); if (!C) return ['없음']; const out = [], w = document.createTreeWalker(C, 4); while (w.nextNode()) { const n = w.currentNode; if (/[가-힣]/.test(n.nodeValue) && !n.parentElement.closest('[data-noi18n]') && n.parentElement.getClientRects().length) out.push(n.nodeValue.trim()); }
  C.querySelectorAll('[placeholder], [aria-label]').forEach(e => { ['placeholder', 'aria-label'].forEach(a => { if (/[가-힣]/.test(e.getAttribute(a) || '') && !e.closest('[data-noi18n]')) out.push(a + ':' + e.getAttribute(a)); }); }); return [...new Set(out)]; }, sel);
const { boot, goTab } = require('./ui-slim.js');
const jobs = {
  async hero(b) {
    for (const [nm, w, h] of [['PC', 1440, 900], ['휴대폰', 390, 780]]) { const { ctx, page, log } = await boot(b, { w, h }); await goTab(page, 'center'); await shut(page); await page.evaluate(() => document.querySelector('[data-ccmode="map"]').click()); await page.waitForTimeout(500);
      if (!await page.locator('.hero').count() && w < 500) { await page.evaluate(() => { const f = document.querySelector('#view [data-ccfl]'); if (f) f.click(); }); await page.waitForTimeout(400); }   // 기존 배치의 휴대폰: 층을 먼저 펼친다
      const id = await page.evaluate(() => { const e = document.querySelector('.hero button[data-room],.hero button[data-fps]') || document.querySelector('#view .fpgeo button[data-room],#view .fpgeo button[data-fps],#view button[data-fps],#view button.fpc[data-room]'); if (!e) return ''; e.click(); return e.dataset.room || e.dataset.fps; }); await page.waitForTimeout(600);
      await page.evaluate(() => { if (!document.querySelector('#dlgBody details[data-rfold="hist"]')) { const x = [...document.querySelectorAll('#dlg [data-room], .fpsheet [data-room], [role=dialog] [data-room]')][0]; if (x) x.click(); } }); await page.waitForTimeout(600);
      await page.evaluate(() => { const d = document.querySelector('#dlgBody details[data-rfold="hist"]'); if (d && !d.open) d.querySelector('summary').click(); }); await page.waitForTimeout(700);
      const z = await page.evaluate(() => { const B = document.getElementById('rhBox'), d = document.getElementById('dlg'); return { box: !!B, id: B && B.dataset.id, v: B ? [...B.querySelectorAll('[data-rhv]')].map(x => x.textContent).join() : '', over: d.scrollWidth - d.clientWidth }; });
      rec(`⑥ 커맨드 센터 배치도 ${nm}: 방 → 객실 창 → 「객실 이력」`, !!id && z.box && z.id === id && z.over <= 0, JSON.stringify({ id, z })); rec(`⑥ 커맨드 센터 배치도 ${nm} 오류 없음`, !log.filter(x => /pageerror/.test(x)).length, log.filter(x => /pageerror/.test(x)).join('/')); await ctx.close(); }
  },
  async fo(b) {
    const { ctx, page, log } = await start(b, { role: 'fo' }); rec('① 프론트 보관함에 「객실 기록」 칸', await openLog(page)); let i = await info(page);
    const a = row(i, '본관 201'), c = row(i, '본관 203'), d = row(i, '본관 206'), e = row(i, '신관 1001'), f = row(i, '본관 208');
    rec('① 201 한 줄에 안내 · 요청 · 청소 · 센 수 · 더티룸 · 린넨 추가 · 비품', ['청소 안내 보냄', '10:00~12:00', '07:12~07:41', '직접 센 수', '더티룸', '린넨 더 넣음', '생수 2', '전달 07:15'].every(x => a.t.includes(x)), a.t);
    rec('① 거절한 방은 「안 함」, 「기록 없음」 아님', /손님이 청소 안 함 요청/.test(c.t) && !c.none, c.t);
    rec('① 청소표에 있는데 안 한 방 = 「청소 기록 없음」 + 못 드린 비품 · 하자', d.none && /못 드림 07:44/.test(d.t) && /가짜제목 에어컨/.test(d.t), d.t);
    rec('① 청소표에 없는 방(208)은 「청소 기록 없음」이 없음', /각티슈 1/.test(f.t) && !f.none, f.t);
    rec('① 프론트가 대신 누른 청소 · 전날 생겨 오늘 끝난 하자 · 분실물', /프론트가 대신 누름/.test(e.t) && /가짜제목 전등/.test(e.t) && /가짜물건/.test(e.t), e.t);
    rec('① 합계 · 청소 기록 없는 방 3실(206 · 207 · 신관 1002)', /청소 2 손님이 청소 안 함 요청 1 비품 전달 1\/3 시설 2 업무 0 분실물 1/.test(i.sum) && / 3실/.test(i.none), i.sum + ' · ' + i.none);
    rec('① 업무 상세 글은 보이지 않음', !/상세비밀/.test(i.text));
    await page.locator('[data-rlk="lost"]').click(); await page.waitForTimeout(200); i = await info(page); rec('① 종류 거르기(분실물)', i.rows.length === 1 && i.rows[0].no === '신관 1001' && !/대신 누름/.test(i.rows[0].t), JSON.stringify(i.rows)); await page.locator('[data-rlk="all"]').click();
    await page.locator('[data-rlb="annex"]').click(); await page.waitForTimeout(200); i = await info(page); rec('① 동 거르기(신관)', i.rows.length === 1 && i.rows[0].no === '1001', i.rows.map(x => x.no).join()); await page.locator('[data-rlb=""]').click();
    await page.locator('#rlq').fill('20'); await page.locator('[data-rlp="7"]').click(); await page.waitForTimeout(300); i = await info(page); rec('① 7일은 호수를 끝까지 적어야', /호수를 끝까지/.test(i.empty), i.empty);
    await page.locator('#rlq').fill('201'); await page.waitForTimeout(700); i = await info(page); rec('① 7일 · 201 = 이틀치, 어제 것은 기본값', i.rows.length === 2 && /기본값 · 세지 않음/.test(i.rows[1].t), i.rows.map(x => x.t).join(' // '));
    await page.locator('[data-rlp="1"]').click(); await page.locator('#rlq').fill(''); await page.locator('[data-rld]').first().click(); await page.waitForTimeout(500); i = await info(page); rec('① ‹ 어제', i.rows.map(x => x.no).join() === '본관 201,본관 205,신관 1001', i.rows.map(x => x.no).join());
    await page.locator('.rlno').first().click(); await page.waitForTimeout(700); rec('① 호수를 누르면 객실 창의 객실 이력', await page.evaluate(() => document.getElementById('dlg').open && !!document.querySelector('#dlgBody #rhBox')));
    // ⑤ 룸체인지
    await shut(page); await page.evaluate(() => { const x = document.createElement('i'); x.dataset.room = 'main-205'; document.getElementById('view').append(x); x.click(); }); await page.waitForTimeout(600);
    await page.evaluate(() => { const d = document.querySelector('#dlgBody details[data-rfold="hist"]'); if (d && !d.open) d.querySelector('summary').click(); }); await page.waitForTimeout(900);
    const v = page.locator('#rhBox [data-rhv="stay"]'); if (await v.count()) { await v.click(); await page.waitForTimeout(400); }
    const h = await page.evaluate(() => (document.getElementById('rhBox') || {}).innerText || ''), hh = h.replace(/\s+/g, ' ');
    rec('⑤ 룸체인지한 손님: 204 → 205를 이어 보고 옛 방 청소도 셈', /룸체인지한 손님/.test(hh) && /204.*→.*205/.test(hh) && /10:00~10:25/.test(hh) && /11:00~11:20/.test(hh) && /청소 2회/.test(hh), hh.slice(0, 280));
    rec('① 화면 오류 없음', !log.length, log.join(' / ')); await ctx.close();
  },
  async phone(b) {
    const { ctx, page, log } = await start(b, { role: 'fo', mobile: true }, { lang: 'en' }); await openLog(page); let i = await info(page);
    rec('② 휴대폰: 거르기 접힘 · 「기록 없음」 보임 · 44px · 넘침 0', !await page.locator('[data-rlk="all"]').isVisible() && await page.locator('#rlq').isVisible() && i.rows.some(r => r.none) && !i.low.length && i.over <= 0, `작은 것 ${i.low.join() || '없음'} · 넘침 ${i.over}`);
    await page.locator('.rlfb').click(); await page.waitForTimeout(200); await page.locator('[data-rlk="got"]').click(); await page.waitForTimeout(200); i = await info(page);
    rec('② 펴서 거르고, 단추에 무엇을 거르는지', i.rows.length === 3 && / · /.test(await page.locator('.rlfb').innerText()) && !i.low.length, await page.locator('.rlfb').innerText());
    await page.locator('[data-rlk="all"]').click(); await page.locator('.rlnone summary').click(); await page.waitForTimeout(400); const k = await leftKo(page, '#logCard'); rec('③ 영어: 남은 한글 없음', !k.length, k.join(' | '));
    await page.locator('#rlq').fill('20'); await page.locator('[data-rlp="7"]').click(); await page.waitForTimeout(400); const k2 = await leftKo(page, '#logCard'); rec('③ 영어: 안내 글', !k2.length, k2.join(' | '));
    await page.evaluate(() => { const x = document.createElement('i'); x.dataset.room = 'main-205'; document.getElementById('view').append(x); x.click(); }); await page.waitForTimeout(600); await page.evaluate(() => { const d = document.querySelector('#dlgBody details[data-rfold="hist"]'); if (d && !d.open) d.querySelector('summary').click(); }); await page.waitForTimeout(900);
    const k3 = await leftKo(page, '#rhBox'); rec('③ 영어: 객실 이력(룸체인지 손님)', !k3.length, k3.join(' | ')); rec('② 화면 오류 없음', !log.length, log.join(' / ')); await ctx.close();
  },
  async hk(b) {
    const { ctx, page, log } = await start(b, { role: 'hk' }, { staffTestHead: '1' });
    await page.evaluate(() => sessionStorage.setItem('ops.workB:HK', 'annex')); await page.reload(); await page.waitForTimeout(900); const pk = page.locator('#lock button:visible', { hasText: '키핑' }).first(); if (await pk.count()) { await pk.click(); await page.waitForTimeout(500); } await shut(page);
    const ok = await openLog(page), i = await info(page) || { rows: [], text: '' };
    rec('④ 키핑 부서장: 자기 동(신관)만 · 동 고르기 없음', ok && i.rows.length === 1 && i.rows[0].no === '1001' && i.rlb === 0 && i.fix === '신관' && / 1실/.test(i.none), JSON.stringify({ ok, no: i.rows.map(x => x.no), fix: i.fix, none: i.none })); rec('④ 키핑 화면 오류 없음', !log.length, log.join(' / ')); await ctx.close();
  },
  async fm(b) {
    const { ctx, page, log } = await start(b, { role: 'fm' }, { staffTestHead: '1' }); const ok = await openLog(page), i = await info(page) || { rows: [] };
    rec('④ 시설 부서장: 두 동 다', ok && ['본관 206', '신관 1001'].every(n => i.rows.some(r => r.no === n)), i.rows.map(x => x.no).join()); rec('④ 시설 화면 오류 없음', !log.length, log.join(' / ')); await ctx.close();
    const m = await start(b, { role: 'hk', mobile: true }, { fieldSimpleTest: '1' }); rec('④ 메이드 단순 화면에는 보관함이 없음', await m.page.evaluate(() => document.body.classList.contains('fsimple') && !document.querySelector('[data-ak="log"]'))); await m.ctx.close();
  } };
(async () => { const b = await chromium.launch(); await Promise.all(Object.entries(jobs).map(([k, f]) => f(b).catch(e => rec(k + ' 중단', false, e.message)))); await b.close();
  const n = R.filter(x => !x).length; console.log(`== 객실 기록: ${R.length - n}/${R.length} 통과 ==`); process.exit(n ? 1 : 0); })();
